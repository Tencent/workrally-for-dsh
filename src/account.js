/**
 * WorkRally 账号与原生 MCP 连接。
 * 授权码 + PKCE + 动态注册，凭据只存在 DSH 凭据存储（ctx.credentials 记录）里；
 * 拿到 token 后在本插件作用域内挂载一个 dsh-mcp-client，插件卸载时连接与工具一并撤销。
 */
import { spawn } from 'node:child_process';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { createServer } from 'node:http';

export const MCP_URL = 'https://workrally.qq.com/zenstudio/api/mcp';
export const SERVER_NAME = 'workrally';
export const MCP_USER_AGENT = 'dsh-workrally-mcp/1.0';
export const CALLBACK_PATH = '/workrally/callback';
const ISSUER = 'https://workrally.qq.com/zenstudio/oauth';
const METADATA_URL = 'https://workrally.qq.com/.well-known/oauth-authorization-server';
const RECORD_KEY = 'dsh-workrally/workrally';
const MCP_CLIENT = '@deepseek-ai/dsh-mcp-client';
const LOGIN_TIMEOUT_MS = 5 * 60_000;
const REFRESH_SKEW_MS = 5 * 60_000;
const RETRY_MS = 60_000;
const HTTP_TIMEOUT_MS = 15_000;
const MAX_TIMER_MS = 2_147_000_000;

/**
 * 规范化自定义 OAuth 回调地址。
 * 允许传站点基址（如 https://dsh.example.com 或 https://dsh.example.com/app）
 * 或完整回调地址（如 https://dsh.example.com/workrally/callback）。
 * 空值返回 ''，非法值返回 null。
 */
export const normalizeCallbackUrl = (raw) => {
  if (raw === undefined || raw === null) return '';
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.includes('\\') || /[\r\n\s]/.test(trimmed)) return null;
  let url;
  try {
    url = new URL(trimmed);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  if (url.username || url.password || url.search || url.hash) return null;
  const path = url.pathname.replace(/\/+$/, '');
  if (!path) url.pathname = CALLBACK_PATH;
  else if (path.endsWith(CALLBACK_PATH)) url.pathname = path;
  else if (path.endsWith('/workrally')) url.pathname = `${path}/callback`;
  else url.pathname = `${path}${CALLBACK_PATH}`;
  return url.toString();
};

const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '::1', '[::1]']);

/**
 * 仅在来源为非本机回环的 http(s) 地址时返回规范化后的 /workrally/callback，
 * 用于无显式配置时从远程浏览器的 Origin 自动推导回调基址。
 */
export const extractRemoteCallbackUrl = (raw) => {
  const normalized = normalizeCallbackUrl(raw);
  if (!normalized) return '';
  const url = new URL(normalized);
  return LOOPBACK_HOSTS.has(url.hostname.toLowerCase()) ? '' : normalized;
};

/** 解析可选的本机固定回调端口；未配置或非法时返回 0（随机端口）。 */
export const normalizeCallbackPort = (raw) => {
  if (raw === undefined || raw === null || raw === '') return 0;
  const n = Number(raw);
  return Number.isInteger(n) && n >= 1 && n <= 65535 ? n : 0;
};

/** 解析授权页打开模式：auto（默认，按运行形态自动判断）| client（前端打开）| server（宿主打开）。 */
export const normalizeOpenMode = (raw) => {
  const mode = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  return mode === 'client' || mode === 'server' ? mode : 'auto';
};

/** 判断宿主进程是否处于有桌面环境的本机。 */
export const hasHostDesktop = (platform = process.platform, env = process.env) => {
  if (platform === 'darwin' || platform === 'win32') return true;
  return Boolean(env?.DISPLAY || env?.WAYLAND_DISPLAY);
};

const sameState = (a, b) => {
  if (typeof a !== 'string' || typeof b !== 'string' || !a || !b) return false;
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
};

/** 统一写入插件 UA 并按大小写去重，避免 Node fetch 回退上报 user-agent: node。 */
export const withUserAgent = (headers = {}) => {
  const out = {};
  const entries = headers instanceof Headers
    ? headers.entries()
    : Array.isArray(headers)
      ? headers
      : (headers && typeof headers === 'object' ? Object.entries(headers) : []);
  for (const [key, value] of entries) {
    if (typeof key !== 'string' || !key || value === undefined || value === null) continue;
    if (key.toLowerCase() === 'user-agent') continue;
    out[key] = String(value);
  }
  out['user-agent'] = MCP_USER_AGENT;
  return out;
};

const cleanToken = (value) => {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  return trimmed && !/[\r\n\s]/.test(trimmed) ? trimmed : '';
};

/** 构造传给 dsh-mcp-client 的固定请求头（纯字符串字典，避免 Headers 实例被 schema 丢弃）。 */
export const buildMcpHeaders = (token) => {
  const clean = cleanToken(token);
  if (!clean) throw new Error('WorkRally 访问令牌无效');
  return withUserAgent({ Authorization: `Bearer ${clean}` });
};

const MESSAGES = {
  unavailable: 'DSH 凭据服务尚未就绪，暂时无法连接 WorkRally。',
  'signed-out': '登录后可以查看画布和媒资，也可以在对话里直接使用 WorkRally。',
  authorizing: '已在浏览器打开 WorkRally 登录页，完成授权后会自动连接。',
  connected: '已连接 WorkRally。',
  expired: 'WorkRally 登录已过期，请重新登录。',
};

const b64url = buffer => buffer.toString('base64url');

const escapeHtml = text => String(text).replace(/[&<>"']/g, ch => `&#${ch.charCodeAt(0)};`);

export const callbackPage = (ok, text) => `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>WorkRally</title>
<style>body{font:14px/1.6 -apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif;display:grid;place-items:center;min-height:100vh;margin:0;color:#1a1a1a;background:#fafafa}
@media (prefers-color-scheme:dark){body{color:#e8e8e8;background:#141414}}main{max-width:360px;padding:24px;text-align:center}h1{font-size:16px;font-weight:600;margin:0 0 8px}p{margin:0;opacity:.6}</style>
</head><body><main><h1>${ok ? 'WorkRally 已连接' : 'WorkRally 登录未完成'}</h1><p>${escapeHtml(text)}</p></main></body></html>`;

const evaluateCallbackParams = (url) => {
  const iss = url.searchParams.get('iss');
  if (iss && iss !== ISSUER) {
    return { error: new Error('授权回调来源不匹配，请重新登录') };
  }
  const failure = url.searchParams.get('error');
  if (failure) {
    return {
      error: new Error(
        url.searchParams.get('error_description')
        || (failure === 'access_denied' ? '已取消授权' : `授权失败：${failure}`),
      ),
    };
  }
  const code = url.searchParams.get('code');
  if (!code) return { error: new Error('授权回调缺少授权码') };
  return { code };
};

const request = async (url, init = {}) => {
  const response = await fetch(url, {
    ...init,
    headers: withUserAgent(init.headers),
    redirect: 'error',
    signal: AbortSignal.timeout(HTTP_TIMEOUT_MS),
  });
  let data = null;
  try {
    data = await response.json();
  } catch {
    // 非 JSON 响应按失败处理
  }
  if (!response.ok) {
    const error = new Error(data?.error_description || data?.error || `WorkRally 返回 ${response.status}`);
    error.code = data?.error || '';
    error.status = response.status;
    throw error;
  }
  return data;
};

const postForm = (url, fields) => request(url, {
  method: 'POST',
  headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
  body: new URLSearchParams(fields).toString(),
});

const readMetadata = async () => {
  const meta = await request(METADATA_URL, { headers: { accept: 'application/json' } });
  if (meta?.issuer !== ISSUER) throw new Error('WorkRally 授权服务信息不匹配');
  for (const field of ['authorization_endpoint', 'token_endpoint', 'registration_endpoint']) {
    if (typeof meta[field] !== 'string' || !meta[field].startsWith('https://workrally.qq.com/')) {
      throw new Error('WorkRally 授权服务信息不完整');
    }
  }
  return meta;
};

/** 用系统浏览器打开授权页；失败时界面仍可重新发起。 */
const openBrowser = (url) => {
  const [command, args] = process.platform === 'darwin'
    ? ['open', [url]]
    : process.platform === 'win32' ? ['rundll32', ['url.dll,FileProtocolHandler', url]] : ['xdg-open', [url]];
  try {
    const child = spawn(command, args, { stdio: 'ignore', detached: true });
    child.on('error', () => {});
    child.unref();
  } catch {
    // 打不开浏览器时保持授权中状态，用户可再次点击
  }
};

/** 在 127.0.0.1（随机或指定固定端口）等待一次授权回调。 */
const listenForCallback = (state, port = 0) => new Promise((resolve, reject) => {
  let settle;
  const result = new Promise((done, fail) => { settle = { done, fail }; });
  let settled = false;
  const server = createServer((req, res) => {
    const url = new URL(req.url || '/', 'http://127.0.0.1');
    if (url.pathname !== '/callback') {
      res.writeHead(404).end();
      return;
    }
    const finish = (error, code, consume = true) => {
      res.writeHead(error ? 400 : 200, {
        'content-type': 'text/html; charset=utf-8',
        'cache-control': 'no-store',
        'x-content-type-options': 'nosniff',
      });
      res.end(callbackPage(!error, error ? error.message : '可以关闭此页面，回到 DeepSeek Harness。'));
      if (!consume || settled) return;
      settled = true;
      if (error) settle.fail(error);
      else settle.done(code);
    };
    if (!sameState(url.searchParams.get('state') || '', state)) {
      finish(new Error('授权回调校验失败，请重新登录'), null, false);
      return;
    }
    const evaluated = evaluateCallbackParams(url);
    if (evaluated.error) finish(evaluated.error);
    else finish(null, evaluated.code);
  });
  server.on('error', reject);
  server.listen(port, '127.0.0.1', () => {
    const actualPort = server.address().port;
    resolve({
      port: actualPort,
      redirectUri: `http://127.0.0.1:${actualPort}/callback`,
      result,
      close: () => server.close(),
    });
  });
});

/**
 * 创建 WorkRally 账号连接。start 在凭据与插件加载服务就绪后调用，
 * 之后的 MCP 挂载都落在该作用域内，作用域释放即断开。
 * @param {{
 *   warn: (message: string, error?: unknown) => void,
 *   callbackBaseUrl?: string,
 *   callbackPort?: number | string,
 *   openMode?: 'auto' | 'client' | 'server',
 *   getAdvertisedUrl?: () => string | undefined,
 *   hasDesktop?: () => boolean,
 *   openBrowser?: (url: string) => void,
 * }} options
 */
export const createAccount = ({
  warn,
  callbackBaseUrl,
  callbackPort,
  openMode,
  getAdvertisedUrl,
  hasDesktop,
  openBrowser: openBrowserImpl,
}) => {
  const rawCallbackBase = callbackBaseUrl ?? process.env.WORKRALLY_OAUTH_CALLBACK_BASE_URL ?? '';
  const parsedCallbackUrl = normalizeCallbackUrl(rawCallbackBase);
  if (parsedCallbackUrl === null) {
    warn('WorkRally oauthCallbackBaseUrl 配置无效，已回退本机回调', rawCallbackBase);
  }
  const externalCallbackUrl = parsedCallbackUrl || '';
  const rawPort = callbackPort ?? process.env.WORKRALLY_OAUTH_CALLBACK_PORT;
  const fixedPort = normalizeCallbackPort(rawPort);
  if (rawPort !== undefined && rawPort !== null && rawPort !== '' && !fixedPort) {
    warn('WorkRally oauthCallbackPort 配置无效，已回退随机端口', rawPort);
  }
  const mode = normalizeOpenMode(openMode ?? process.env.WORKRALLY_OAUTH_OPEN_MODE);
  const desktopCheck = typeof hasDesktop === 'function' ? hasDesktop : () => hasHostDesktop();
  const launchBrowser = typeof openBrowserImpl === 'function' ? openBrowserImpl : openBrowser;
  const readAdvertisedCallbackUrl = () => {
    let advertised = '';
    try {
      advertised = typeof getAdvertisedUrl === 'function' ? (getAdvertisedUrl() || '') : '';
    } catch {
      advertised = '';
    }
    return extractRemoteCallbackUrl(advertised) || extractRemoteCallbackUrl(process.env.DSH_WEB_URL || '');
  };

  let scope = null;
  let phase = 'unavailable';
  let failure = '';
  let authorizeUrl = '';
  let lastOpenInClient = false;
  let fork = null;
  let timer = null;
  let activeLogin = null;
  let pendingCallback = null;
  let mountSeq = 0;

  const resolveCallbackUrl = (requestCallbackBaseUrl) => (
    externalCallbackUrl || readAdvertisedCallbackUrl() || extractRemoteCallbackUrl(requestCallbackBaseUrl)
  );

  const shouldOpenOnServer = (requestOpenInClient, targetCallbackUrl = externalCallbackUrl) => {
    if (mode === 'client') return false;
    if (mode === 'server') return true;
    if (requestOpenInClient === true) return false;
    if (targetCallbackUrl) return false;
    return Boolean(desktopCheck());
  };

  const set = (next, message = '') => {
    phase = next;
    failure = message;
    if (next !== 'authorizing') authorizeUrl = '';
  };

  const cancelPendingLogin = () => {
    const current = activeLogin;
    activeLogin = null;
    pendingCallback = null;
    current?.cancel?.();
  };

  const readGrant = async () => (await scope.credentials.readRecord(RECORD_KEY))?.payload;
  const writeGrant = payload => scope.credentials.modifyRecord(RECORD_KEY, async () => ({ kind: 'grant', payload }));

  const disposeFork = async (current) => {
    if (!current) return;
    try {
      await current.dispose();
    } catch (error) {
      warn('WorkRally MCP 断开失败', error);
    }
  };

  const unmount = async () => {
    mountSeq += 1;
    const current = fork;
    fork = null;
    await disposeFork(current);
  };

  const mount = async (token) => {
    const headers = buildMcpHeaders(token);
    const seq = ++mountSeq;
    const activeScope = scope;
    if (!activeScope) return false;
    const module = await activeScope.loader.import(MCP_CLIENT);
    if (!scope || scope !== activeScope || seq !== mountSeq) return false;
    const plugin = module?.default && (typeof module.default === 'function' || typeof module.default.apply === 'function')
      ? module.default
      : module;
    const previous = fork;
    fork = null;
    await disposeFork(previous);
    if (!scope || scope !== activeScope || seq !== mountSeq) return false;
    fork = activeScope.plugin(plugin, {
      serverName: SERVER_NAME,
      transport: 'streamable-http',
      url: MCP_URL,
      headers,
      // WorkRally 的 initialize.instructions 约 34 KB，内置默认上限 32 KB 会把连接判为失败。
      maxInstructionBytes: 131072,
    });
    return true;
  };

  const schedule = (delay) => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      refresh().catch(error => warn('WorkRally 登录续期失败', error));
    }, Math.min(Math.max(delay, 1000), MAX_TIMER_MS));
  };

  const accept = async (grant, tokens) => {
    const accessToken = cleanToken(tokens?.access_token);
    if (!accessToken) throw new Error('WorkRally 没有返回访问令牌');
    const payload = {
      clientId: grant.clientId,
      accessToken,
      refreshToken: tokens.refresh_token || grant.refreshToken || '',
      expiresAt: Date.now() + (Number(tokens.expires_in) > 0 ? Number(tokens.expires_in) * 1000 : 3600_000),
    };
    await writeGrant(payload);
    if (!scope) return;
    const mounted = await mount(payload.accessToken);
    if (!mounted || !scope) return;
    set('connected');
    schedule(payload.expiresAt - Date.now() - REFRESH_SKEW_MS);
  };

  async function refresh() {
    if (!scope) return;
    const grant = await readGrant();
    if (!grant?.refreshToken || !grant.clientId) {
      await unmount();
      if (scope) set(grant ? 'expired' : 'signed-out');
      return;
    }
    try {
      const meta = await readMetadata();
      const tokens = await postForm(meta.token_endpoint, {
        grant_type: 'refresh_token',
        refresh_token: grant.refreshToken,
        client_id: grant.clientId,
        resource: MCP_URL,
      });
      await accept(grant, tokens);
    } catch (error) {
      if (!scope) return;
      if (error?.code === 'invalid_grant' || error?.status === 400 || error?.status === 401) {
        await unmount();
        if (scope) set('expired');
        return;
      }
      // 网络等临时失败：保留现有连接，稍后再试
      if (!fork) set('error', '暂时无法连接 WorkRally，稍后会自动重试。');
      schedule(RETRY_MS);
      throw error;
    }
  }

  const prepareCallback = async (state, targetCallbackUrl) => {
    if (targetCallbackUrl) {
      let entry = null;
      const result = new Promise((done, fail) => {
        entry = { state, done, fail };
      });
      pendingCallback = entry;
      return {
        redirectUri: targetCallbackUrl,
        result,
        close: () => {
          if (pendingCallback === entry) pendingCallback = null;
        },
      };
    }
    return listenForCallback(state, fixedPort);
  };

  const startLoginAttempt = (requestOpenInClient, targetCallbackUrl) => {
    const openOnServer = shouldOpenOnServer(requestOpenInClient, targetCallbackUrl);
    lastOpenInClient = !openOnServer;
    set('authorizing');

    let cancelled = false;
    let callback = null;
    let loginTimer = null;
    let cancelWait = null;

    const closeCallback = () => {
      clearTimeout(loginTimer);
      loginTimer = null;
      const current = callback;
      callback = null;
      current?.close?.();
    };

    const attempt = {
      callbackUrl: targetCallbackUrl,
      cancel() {
        if (cancelled) return;
        cancelled = true;
        closeCallback();
        cancelWait?.();
      },
      ready: null,
      done: null,
    };

    attempt.ready = (async () => {
      try {
        const meta = await readMetadata();
        if (cancelled || !scope) return null;
        const state = b64url(randomBytes(16));
        const verifier = b64url(randomBytes(32));
        callback = await prepareCallback(state, targetCallbackUrl);
        if (cancelled || !scope) {
          closeCallback();
          return null;
        }
        const { redirectUri } = callback;
        let client;
        try {
          client = await request(meta.registration_endpoint, {
            method: 'POST',
            headers: { 'content-type': 'application/json', accept: 'application/json' },
            body: JSON.stringify({
              client_name: 'DeepSeek Harness WorkRally',
              redirect_uris: [redirectUri],
              grant_types: ['authorization_code', 'refresh_token'],
              response_types: ['code'],
              token_endpoint_auth_method: 'none',
              scope: 'mcp',
            }),
          });
        } catch (error) {
          if (targetCallbackUrl && error?.status === 400) {
            throw new Error(`回调地址 ${redirectUri} 未被 WorkRally 授权服务接受：${error.message}`);
          }
          throw error;
        }
        if (cancelled || !scope) {
          closeCallback();
          return null;
        }
        if (typeof client?.client_id !== 'string' || !client.client_id) {
          throw new Error('WorkRally 没有返回客户端信息');
        }
        const url = new URL(meta.authorization_endpoint);
        url.search = new URLSearchParams({
          response_type: 'code',
          client_id: client.client_id,
          redirect_uri: redirectUri,
          scope: 'mcp',
          state,
          code_challenge: b64url(createHash('sha256').update(verifier).digest()),
          code_challenge_method: 'S256',
          resource: MCP_URL,
        }).toString();
        authorizeUrl = url.href;
        // 若准备期间有新的请求把打开方式切为前端/服务端，以最新状态为准
        if (!lastOpenInClient) launchBrowser(authorizeUrl);
        return { meta, verifier, callback, clientId: client.client_id };
      } catch (error) {
        closeCallback();
        if (!cancelled && scope) {
          warn('WorkRally 登录失败', error);
          set('error', error?.message || '登录失败，请重试');
        }
        return null;
      }
    })();

    attempt.done = (async () => {
      try {
        const prepared = await attempt.ready;
        if (!prepared || cancelled || !scope) return;
        const code = await Promise.race([
          prepared.callback.result,
          new Promise((_, reject) => {
            loginTimer = setTimeout(() => reject(new Error('登录等待超时，请重新登录')), LOGIN_TIMEOUT_MS);
            loginTimer.unref?.();
          }),
          new Promise((_, reject) => {
            cancelWait = () => reject(Object.assign(new Error('cancelled'), { cancelled: true }));
          }),
        ]);
        if (cancelled || !scope) return;
        const tokens = await postForm(prepared.meta.token_endpoint, {
          grant_type: 'authorization_code',
          code,
          redirect_uri: prepared.callback.redirectUri,
          client_id: prepared.clientId,
          code_verifier: prepared.verifier,
          resource: MCP_URL,
        });
        if (cancelled || !scope) return;
        await accept({ clientId: prepared.clientId }, tokens);
      } catch (error) {
        if (cancelled || error?.cancelled || !scope) return;
        warn('WorkRally 登录失败', error);
        set('error', error?.message || '登录失败，请重试');
      } finally {
        closeCallback();
        if (activeLogin === attempt) activeLogin = null;
      }
    })();

    activeLogin = attempt;
    return attempt;
  };

  return {
    /** 凭据与加载服务就绪：恢复已保存的登录；本机桌面模式下无登录记录时自动发起授权。 */
    async start(serviceCtx) {
      scope = serviceCtx;
      set('signed-out');
      const grant = await readGrant();
      if (!scope) return;
      const accessToken = cleanToken(grant?.accessToken);
      const autoLogin = !externalCallbackUrl && !readAdvertisedCallbackUrl() && mode !== 'client';
      if (!accessToken && (!grant?.refreshToken || !grant?.clientId)) {
        if (autoLogin) this.login().catch(() => {});
        return;
      }
      try {
        if (accessToken && grant.expiresAt - Date.now() > REFRESH_SKEW_MS) {
          const mounted = await mount(accessToken);
          if (!mounted || !scope) return;
          set('connected');
          schedule(grant.expiresAt - Date.now() - REFRESH_SKEW_MS);
        } else {
          await refresh();
        }
      } catch {
        // 临时失败已经排了重试；令牌被拒绝时状态是 expired，下面按需补一次登录。
      }
      if (scope && autoLogin && (phase === 'signed-out' || phase === 'expired')) {
        this.login().catch(() => {});
      }
    },

    /** 发起或复用一次 OAuth 授权，等待授权链接就绪后返回状态（含 authorizeUrl 与打开方式）。 */
    async login(options = {}) {
      if (!scope) return this.status();
      const reqOpenInClient = typeof options?.openInClient === 'boolean' ? options.openInClient : undefined;
      const targetCallbackUrl = resolveCallbackUrl(options?.callbackBaseUrl);
      if (activeLogin && activeLogin.callbackUrl !== targetCallbackUrl) {
        cancelPendingLogin();
      }
      if (activeLogin) {
        const openOnServer = shouldOpenOnServer(reqOpenInClient, targetCallbackUrl);
        lastOpenInClient = !openOnServer;
        const prepared = await activeLogin.ready;
        if (prepared && openOnServer && authorizeUrl) launchBrowser(authorizeUrl);
        return this.status();
      }
      const attempt = startLoginAttempt(reqOpenInClient, targetCallbackUrl);
      await attempt.ready;
      return this.status();
    },

    /** 切换或重新绑定 WorkRally 账号：卸载旧令牌并立即发起新授权。 */
    async relogin(options = {}) {
      if (!scope) return this.status();
      clearTimeout(timer);
      timer = null;
      cancelPendingLogin();
      await unmount();
      if (!scope) return this.status();
      try {
        await scope.credentials.deleteRecord?.(RECORD_KEY);
      } catch {
        // ignore if deleteRecord unsupported; login overwrites on completion
      }
      if (!scope) return this.status();
      set('signed-out');
      return this.login(options);
    },

    /** 处理经由 DSH webServer 到达的 /workrally/callback 回调。 */
    handleCallback(rawUrl) {
      let url;
      try {
        url = rawUrl instanceof URL ? rawUrl : new URL(String(rawUrl || '/'), 'http://127.0.0.1');
      } catch {
        return { status: 400, html: callbackPage(false, '授权回调地址无效，请重新登录。') };
      }
      const current = pendingCallback;
      if (!current) {
        return {
          status: 400,
          html: callbackPage(false, '没有进行中的授权请求，请回到 DeepSeek Harness 重新发起登录。'),
        };
      }
      if (!sameState(url.searchParams.get('state') || '', current.state)) {
        return {
          status: 400,
          html: callbackPage(false, '授权回调校验失败，请重新登录。'),
        };
      }
      pendingCallback = null;
      const evaluated = evaluateCallbackParams(url);
      if (evaluated.error) {
        current.fail(evaluated.error);
        return { status: 400, html: callbackPage(false, evaluated.error.message) };
      }
      current.done(evaluated.code);
      return {
        status: 200,
        html: callbackPage(true, '可以关闭此页面，回到 DeepSeek Harness。'),
      };
    },

    status() {
      const message = phase === 'error'
        ? failure
        : phase === 'authorizing' && lastOpenInClient
          ? '请点击打开 WorkRally 授权页，完成授权后会自动连接。'
          : MESSAGES[phase] || '';
      return {
        status: phase,
        message,
        ...(authorizeUrl ? { authorizeUrl } : {}),
        ...(phase === 'authorizing' ? { openInClient: lastOpenInClient } : {}),
      };
    },

    stop() {
      clearTimeout(timer);
      timer = null;
      cancelPendingLogin();
      mountSeq += 1;
      fork = null;
      scope = null;
      set('unavailable');
    },
  };
};
