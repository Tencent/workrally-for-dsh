/**
 * WorkRally 账号与原生 MCP 连接。
 * 授权码 + PKCE + 动态注册，凭据只存在 DSH 凭据存储（ctx.credentials 记录）里；
 * 拿到 token 后在本插件作用域内挂载一个 dsh-mcp-client，插件卸载时连接与工具一并撤销。
 */
import { spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { createServer } from 'node:http';

export const MCP_URL = 'https://workrally.qq.com/zenstudio/api/mcp';
export const SERVER_NAME = 'workrally';
export const MCP_USER_AGENT = 'dsh-workrally-mcp/1.0';
const ISSUER = 'https://workrally.qq.com/zenstudio/oauth';
const METADATA_URL = 'https://workrally.qq.com/.well-known/oauth-authorization-server';
const RECORD_KEY = 'dsh-workrally/workrally';
const MCP_CLIENT = '@deepseek-ai/dsh-mcp-client';
const LOGIN_TIMEOUT_MS = 5 * 60_000;
const REFRESH_SKEW_MS = 5 * 60_000;
const RETRY_MS = 60_000;
const HTTP_TIMEOUT_MS = 15_000;
const MAX_TIMER_MS = 2_147_000_000;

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

const callbackPage = (ok, text) => `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>WorkRally</title>
<style>body{font:14px/1.6 -apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif;display:grid;place-items:center;min-height:100vh;margin:0;color:#1a1a1a;background:#fafafa}
@media (prefers-color-scheme:dark){body{color:#e8e8e8;background:#141414}}main{max-width:360px;padding:24px;text-align:center}h1{font-size:16px;font-weight:600;margin:0 0 8px}p{margin:0;opacity:.6}</style>
</head><body><main><h1>${ok ? 'WorkRally 已连接' : 'WorkRally 登录未完成'}</h1><p>${escapeHtml(text)}</p></main></body></html>`;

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

/** 在 127.0.0.1 随机端口等待一次授权回调。 */
const listenForCallback = state => new Promise((resolve, reject) => {
  let settle;
  const result = new Promise((done, fail) => { settle = { done, fail }; });
  const server = createServer((req, res) => {
    const url = new URL(req.url || '/', 'http://127.0.0.1');
    if (url.pathname !== '/callback') {
      res.writeHead(404).end();
      return;
    }
    const finish = (error, code) => {
      res.writeHead(error ? 400 : 200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      res.end(callbackPage(!error, error ? error.message : '可以关闭此页面，回到 DeepSeek Harness。'));
      if (error) settle.fail(error);
      else settle.done(code);
    };
    if (url.searchParams.get('state') !== state) {
      finish(new Error('授权回调校验失败，请重新登录'));
      return;
    }
    const iss = url.searchParams.get('iss');
    if (iss && iss !== ISSUER) {
      finish(new Error('授权回调来源不匹配，请重新登录'));
      return;
    }
    const failure = url.searchParams.get('error');
    if (failure) {
      finish(new Error(url.searchParams.get('error_description') || (failure === 'access_denied' ? '已取消授权' : `授权失败：${failure}`)));
      return;
    }
    const code = url.searchParams.get('code');
    if (!code) finish(new Error('授权回调缺少授权码'));
    else finish(null, code);
  });
  server.on('error', reject);
  server.listen(0, '127.0.0.1', () => {
    resolve({ port: server.address().port, result, close: () => server.close() });
  });
});

/**
 * 创建 WorkRally 账号连接。start 在凭据与插件加载服务就绪后调用，
 * 之后的 MCP 挂载都落在该作用域内，作用域释放即断开。
 * @param {{ warn: (message: string, error?: unknown) => void }} options
 */
export const createAccount = ({ warn }) => {
  let scope = null;
  let phase = 'unavailable';
  let failure = '';
  let authorizeUrl = '';
  let fork = null;
  let timer = null;
  let login = null;
  let mountSeq = 0;

  const set = (next, message = '') => {
    phase = next;
    failure = message;
    if (next !== 'authorizing') authorizeUrl = '';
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

  const runLogin = async () => {
    const meta = await readMetadata();
    const state = b64url(randomBytes(16));
    const verifier = b64url(randomBytes(32));
    const callback = await listenForCallback(state);
    let loginTimer = null;
    try {
      const redirectUri = `http://127.0.0.1:${callback.port}/callback`;
      const client = await request(meta.registration_endpoint, {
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
      if (typeof client?.client_id !== 'string' || !client.client_id) throw new Error('WorkRally 没有返回客户端信息');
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
      openBrowser(authorizeUrl);
      const code = await Promise.race([
        callback.result,
        new Promise((_, reject) => {
          loginTimer = setTimeout(() => reject(new Error('登录等待超时，请重新登录')), LOGIN_TIMEOUT_MS);
          loginTimer.unref?.();
        }),
      ]);
      const tokens = await postForm(meta.token_endpoint, {
        grant_type: 'authorization_code',
        code,
        redirect_uri: redirectUri,
        client_id: client.client_id,
        code_verifier: verifier,
        resource: MCP_URL,
      });
      if (!scope) return;
      await accept({ clientId: client.client_id }, tokens);
    } finally {
      clearTimeout(loginTimer);
      callback.close();
    }
  };

  return {
    /** 凭据与加载服务就绪：恢复已保存的登录；没有登录记录时直接打开浏览器授权。 */
    async start(serviceCtx) {
      scope = serviceCtx;
      set('signed-out');
      const grant = await readGrant();
      if (!scope) return;
      const accessToken = cleanToken(grant?.accessToken);
      if (!accessToken && (!grant?.refreshToken || !grant?.clientId)) {
        this.login();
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
        // 临时失败已经排了重试；令牌被拒绝时状态是 expired，下面补一次登录。
      }
      if (scope && (phase === 'signed-out' || phase === 'expired')) this.login();
    },

    /** 发起或复用一次浏览器登录，立即返回当前状态。 */
    login() {
      if (!scope) return this.status();
      if (login) {
        if (authorizeUrl) openBrowser(authorizeUrl);
        return this.status();
      }
      set('authorizing');
      login = runLogin()
        .catch((error) => {
          if (!scope) return;
          warn('WorkRally 登录失败', error);
          set('error', error?.message || '登录失败，请重试');
        })
        .finally(() => { login = null; });
      return this.status();
    },

    /** 切换或重新绑定 WorkRally 账号：卸载旧令牌并立即拉起浏览器授权。 */
    async relogin() {
      if (!scope) return this.status();
      clearTimeout(timer);
      timer = null;
      await unmount();
      if (!scope) return this.status();
      try {
        await scope.credentials.deleteRecord?.(RECORD_KEY);
      } catch {
        // ignore if deleteRecord unsupported; login overwrites on completion
      }
      if (!scope) return this.status();
      set('signed-out');
      return this.login();
    },

    status() {
      return {
        status: phase,
        message: phase === 'error' ? failure : MESSAGES[phase] || '',
      };
    },

    stop() {
      clearTimeout(timer);
      timer = null;
      mountSeq += 1;
      fork = null;
      scope = null;
      set('unavailable');
    },
  };
};
