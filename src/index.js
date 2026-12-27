/**
 * dsh-workrally 宿主。
 * 随插件注册 WorkRally MCP（登录一次，之后自动续期），
 * 工作台展示原生 DSH 会话产生的 WorkRally 任务与成果；这里不提交生成。
 */
import { homedir } from 'node:os';
import { join } from 'node:path';
import { CALLBACK_PATH, callbackPage, createAccount } from './account.js';
import { getStudio, loadDesk, observeToolResult, refreshTasks, stopDesk } from './desk.js';
import {
  configureGalleryFiles,
  downloadGalleryMedia,
  isAllowedGalleryMediaUrl,
  listGallery,
  listLineage,
  loadGallery,
  materializeGalleryFile,
  pickAssetDownloadUrl,
  readGalleryFile,
  saveGalleryFile,
  stopGalleryDownloads,
} from './gallery.js';
import { listInspiration, resetInspiration } from './inspiration.js';
import { probeEasyWritingLocal } from './easyWriting.js';
import { listManjuSkills, MANJU_CATEGORIES, readManjuSkill } from './manjuSkills.js';
import { loadNvzhuangLibrary, resetNvzhuangCache } from './nvzhuang.js';
import { listOpenMotionSkills, probeOpenMotionStudio, readOpenMotionSkill } from './openmotion.js';
import { callNativeTool, configureMcp, createNativeCanvas, downloadAssetFile, normalizeToolResult, readAssetDownloadTarget, readAssetPrompt, readNativeAssets, readNativeCanvases, resolveAssetPlaybackUrl } from './mcp.js';
import { consumeQueuedDraft, setDraftBridgeView, startDraftBridge, stopDraftBridge } from './draftBridge.js';
import { listCollections, resetCollections } from './plaza.js';
import { registerWorkrallySkills } from './skills.js';

export const name = 'dsh-workrally';
/**
 * 路由直接用到的宿主服务。
 * connection.admit() 会读取 connection.authentication，
 * Cordis 按调用方上下文解析；这里不注入的话，准入抛错，所有接口都会变成 HTTP 500。
 * DSH 0.4 起推荐写成 connection:authentication，运行时仍接受点号，0.3 也只认点号，所以保留点号。
 */
export const inject = ['webServer', 'connection', 'connection.authentication'];

const SESSION_ID = /^[\w.:-]{1,128}$/;

const sendJson = (res, status, data) => {
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  });
  res.end(JSON.stringify(data));
};

/** Cordis 上下文只允许读取已声明的服务；未声明的一律经 ctx.get 读取，不可用时返回 undefined。 */
const service = (ctx, key) => {
  try {
    return typeof ctx?.get === 'function' ? ctx.get(key) : ctx?.[key];
  } catch {
    return undefined;
  }
};

const warn = (ctx, message, error) => {
  try {
    const logger = service(ctx, 'logger');
    const log = typeof logger === 'function' ? logger('dsh-workrally') : logger;
    log?.warn?.(message, error);
  } catch {
    // 日志不可用时静默
  }
};

/** 交给路由、台账与工具适配层的宿主视图，避免它们直接触碰 Cordis 代理。 */
const hostView = (ctx, account) => ({
  get connection() { return service(ctx, 'connection'); },
  get tools() { return service(ctx, 'tools'); },
  get agents() { return service(ctx, 'agents'); },
  get sessions() { return service(ctx, 'sessions'); },
  account,
});

const readBody = req => new Promise((resolve, reject) => {
  const chunks = [];
  let size = 0;
  let settled = false;
  const finish = (error, value) => {
    if (settled) return;
    settled = true;
    if (error) reject(error);
    else resolve(value);
  };
  req.on('data', (chunk) => {
    size += chunk.length;
    if (size > 4096) {
      finish(Object.assign(new Error('内容过长'), { status: 413 }));
      req.destroy();
      return;
    }
    chunks.push(chunk);
  });
  req.on('end', () => {
    try {
      finish(null, JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'));
    } catch {
      finish(Object.assign(new Error('请求不是 JSON'), { status: 400 }));
    }
  });
  req.on('error', error => finish(error));
});

/** 本机宿主准入。DSH 0.3 的 admit 返回 { peer } 或 { rejection }，空结果不算放行。 */
const admit = async (ctx, req) => {
  const connection = ctx?.connection;
  if (typeof connection?.admit !== 'function') return { status: 503, error: 'host connection unavailable' };
  const result = await connection.admit({ headers: req.headers });
  if (result?.rejection != null) {
    const status = [401, 403, 503].includes(result.rejection) ? result.rejection : 403;
    return { status, error: 'forbidden' };
  }
  return result?.peer ? null : { status: 503, error: 'host connection unavailable' };
};

/** 空串表示未指定会话；非法值返回 null。 */
const sessionParam = (value) => {
  const id = typeof value === 'string' ? value : '';
  return !id || SESSION_ID.test(id) ? id : null;
};

/** 分享短链过期后，用素材 ID 向当前登录账号重取可下载地址。 */
const resolveAssetMediaUrl = async (ctx, record) => {
  const serverName = /^[A-Za-z0-9_-]+$/.test(record?.serverName || '') ? record.serverName : 'workrally';
  if (!record?.assetId) return '';
  const result = await callNativeTool(ctx, {
    serverName,
    action: 'asset_detail',
    args: { asset_ids: [record.assetId] },
    sessionId: record.sessionId || '',
  }, AbortSignal.timeout(20_000));
  return pickAssetDownloadUrl(normalizeToolResult(result).payloads, record.assetId);
};

const sendMedia = (res, file, cache) => {
  res.writeHead(200, {
    'content-type': file.mime,
    'content-length': file.bytes.length,
    'cache-control': cache,
    'x-content-type-options': 'nosniff',
  });
  res.end(file.bytes);
};

const proxyMedia = async (res, target) => {
  const controller = new AbortController();
  res.on?.('close', () => controller.abort());
  try {
    const media = await downloadGalleryMedia(target, controller.signal);
    saveGalleryFile(target, media);
    sendMedia(res, media, 'private, max-age=300');
  } catch (error) {
    if (!res.headersSent) sendJson(res, error?.status || 502, { error: error?.status ? error.message : '媒体读取失败，请稍后重试' });
  }
};

/** 路由处理器。OAuth 回调依赖一次性 state + PKCE 自行验签，其余路由先过宿主准入再按会话过滤数据。 */
export const createStudioHandler = ctx => async (req, res) => {
  const url = new URL(req.url || '/', 'http://127.0.0.1');
  const method = (req.method || 'GET').toUpperCase();
  if (method === 'GET' && url.pathname === CALLBACK_PATH) {
    const outcome = typeof ctx.account?.handleCallback === 'function'
      ? ctx.account.handleCallback(url)
      : { status: 503, html: callbackPage(false, 'WorkRally 登录服务尚未就绪，请返回重试。') };
    res.writeHead(outcome.status, {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
    });
    res.end(outcome.html);
    return;
  }
  const rejected = await admit(ctx, req);
  if (rejected) {
    sendJson(res, rejected.status, { error: rejected.error });
    return;
  }
  const isJson = String(req.headers?.['content-type'] || '').toLowerCase().startsWith('application/json');
  const loginOptionsFrom = (body) => {
    const options = {};
    if (typeof body?.openInClient === 'boolean') options.openInClient = body.openInClient;
    const rawOrigin = typeof req.headers?.origin === 'string' && req.headers.origin.trim()
      ? req.headers.origin.trim()
      : (typeof body?.callbackBaseUrl === 'string' ? body.callbackBaseUrl.trim() : '');
    if (rawOrigin) options.callbackBaseUrl = rawOrigin;
    return options;
  };
  if (method === 'POST' && url.pathname === '/workrally/account/login') {
    if (!isJson) {
      sendJson(res, 415, { error: 'json required' });
      return;
    }
    if (!ctx.account) {
      sendJson(res, 503, { error: 'account unavailable' });
      return;
    }
    const body = await readBody(req);
    sendJson(res, 200, await ctx.account.login(loginOptionsFrom(body)));
    return;
  }
  if (method === 'POST' && url.pathname === '/workrally/account/relogin') {
    if (!isJson) {
      sendJson(res, 415, { error: 'json required' });
      return;
    }
    if (!ctx.account) {
      sendJson(res, 503, { error: 'account unavailable' });
      return;
    }
    const body = await readBody(req);
    sendJson(res, 200, await ctx.account.relogin(loginOptionsFrom(body)));
    return;
  }
  if (method === 'POST' && url.pathname === '/workrally/canvases') {
    if (!isJson) {
      sendJson(res, 415, { error: 'json required' });
      return;
    }
    const body = await readBody(req);
    const title = typeof body?.title === 'string' ? body.title : '';
    try {
      sendJson(res, 200, { project: await createNativeCanvas(ctx, title) });
    } catch (error) {
      sendJson(res, 502, { error: error?.message || '新建画布失败，请稍后重试' });
    }
    return;
  }
  if (method === 'POST' && url.pathname === '/workrally/refresh') {
    // Workbench 的「刷新全部」：先丢掉宿主端模板/灵感缓存，客户端随后
    // 重新读取任务、画布与合集，避免拿到 10 分钟内的旧数据。
    resetCollections();
    resetInspiration();
    resetNvzhuangCache();
    sendJson(res, 200, { ok: true, at: Date.now() });
    return;
  }
  if (method === 'POST' && url.pathname === '/workrally/studio/refresh') {
    if (!isJson) {
      sendJson(res, 415, { error: 'json required' });
      return;
    }
    const body = await readBody(req);
    const session = sessionParam(body?.sessionId);
    if (!session) {
      sendJson(res, 400, { error: 'invalid session' });
      return;
    }
    await refreshTasks(ctx, session);
    sendJson(res, 200, await getStudio(ctx, session));
    return;
  }
  if (method !== 'GET') {
    sendJson(res, 404, { error: 'not found' });
    return;
  }
  if (url.pathname === '/workrally/media') {
    await proxyMedia(res, url.searchParams.get('url') || '');
    return;
  }
  if (url.pathname === '/workrally/inspiration') {
    try {
      sendJson(res, 200, { items: await listInspiration() });
    } catch {
      sendJson(res, 502, { error: '灵感暂时读取不到，请稍后重试' });
    }
    return;
  }
  if (url.pathname === '/workrally/plaza') {
    try {
      sendJson(res, 200, { collections: await listCollections() });
    } catch {
      sendJson(res, 502, { error: '模版库暂时读取不到，请稍后重试' });
    }
    return;
  }
  if (url.pathname === '/workrally/manju-skills') {
    const id = url.searchParams.get('id') || '';
    if (!id) {
      sendJson(res, 200, { categories: MANJU_CATEGORIES, skills: listManjuSkills() });
      return;
    }
    const skill = readManjuSkill(id);
    if (!skill) {
      sendJson(res, 404, { error: '未找到对应的漫剧题材模板' });
      return;
    }
    sendJson(res, 200, { skill });
    return;
  }
  if (url.pathname === '/workrally/nvzhuang') {
    const lib = url.searchParams.get('lib') || 'real';
    try {
      sendJson(res, 200, await loadNvzhuangLibrary(lib));
    } catch (error) {
      sendJson(res, 502, { error: error?.message || '服装图库暂时读取不到，请稍后重试' });
    }
    return;
  }
  if (url.pathname === '/workrally/openmotion/status') {
    const port = url.searchParams.get('port') || '4173';
    sendJson(res, 200, await probeOpenMotionStudio(port));
    return;
  }
  if (url.pathname === '/workrally/openmotion/skills') {
    const id = url.searchParams.get('id') || '';
    if (!id) {
      sendJson(res, 200, { skills: listOpenMotionSkills() });
      return;
    }
    const skill = readOpenMotionSkill(id);
    if (!skill) {
      sendJson(res, 404, { error: '未找到对应的 OpenMotion Skill 规范' });
      return;
    }
    sendJson(res, 200, { skill });
    return;
  }
  if (url.pathname === '/workrally/easy-writing/status') {
    const port = url.searchParams.get('port') || '6789';
    sendJson(res, 200, await probeEasyWritingLocal(port));
    return;
  }
  if (url.pathname === '/workrally/canvases') {
    try {
      sendJson(res, 200, await readNativeCanvases(ctx));
    } catch (error) {
      sendJson(res, 502, { error: error?.message || '画布列表暂时读取不到，请稍后重试' });
    }
    return;
  }
  if (url.pathname === '/workrally/assets') {
    try {
      sendJson(res, 200, await readNativeAssets(ctx, {
        page: url.searchParams.get('page') || 1,
        materialType: url.searchParams.get('type') || '',
        canvasId: url.searchParams.get('canvas') || '',
        keyword: url.searchParams.get('q') || '',
      }));
    } catch (error) {
      sendJson(res, 502, { error: error?.message || '媒资暂时读取不到，请稍后重试' });
    }
    return;
  }
  if (url.pathname === '/workrally/assets/prompt') {
    try {
      const prompt = await readAssetPrompt(ctx, url.searchParams.get('id') || '', url.searchParams.get('canvas') || '');
      sendJson(res, 200, { prompt });
    } catch {
      sendJson(res, 200, { prompt: '' });
    }
    return;
  }
  if (url.pathname === '/workrally/assets/play') {
    try {
      const target = await readAssetDownloadTarget(ctx, url.searchParams.get('id') || '');
      const media = await resolveAssetPlaybackUrl(target.url);
      res.writeHead(302, {
        location: media.url,
        'cache-control': 'private, no-store',
        'referrer-policy': 'no-referrer',
      });
      res.end();
    } catch (error) {
      if (!res.headersSent) sendJson(res, error?.status || 502, { error: error?.status ? error.message : '视频暂时播放不了，请稍后重试' });
    }
    return;
  }
  if (url.pathname === '/workrally/assets/file') {
    try {
      const target = await readAssetDownloadTarget(ctx, url.searchParams.get('id') || '');
      const file = await downloadAssetFile(target.url);
      const ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov', 'audio/wav': 'wav', 'audio/wave': 'wav', 'audio/mpeg': 'mp3', 'audio/mp4': 'm4a' }[file.mime] || 'bin';
      const base = String(target.title || url.searchParams.get('id') || 'workrally').replace(/[\\/:*?"<>|\r\n]+/g, ' ').trim().slice(0, 80) || 'workrally';
      const filename = `${base}.${ext}`;
      res.writeHead(200, {
        'content-type': file.mime,
        'content-length': file.bytes.length,
        'content-disposition': `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`,
        'cache-control': 'private, no-store',
        'x-content-type-options': 'nosniff',
      });
      res.end(file.bytes);
    } catch (error) {
      if (!res.headersSent) sendJson(res, error?.status || 502, { error: error?.status ? error.message : '下载失败，请稍后重试' });
    }
    return;
  }
  if (url.pathname === '/workrally/draft/Consume') {
    sendJson(res, 200, { draft: consumeQueuedDraft() });
    return;
  }
  if (url.pathname.startsWith('/workrally/file/')) {
    let id = '';
    try {
      id = decodeURIComponent(url.pathname.slice('/workrally/file/'.length));
    } catch {
      // 按不存在处理
    }
    const session = url.searchParams.get('session') || '';
    const cached = readGalleryFile(id, session);
    if (cached) {
      sendMedia(res, cached, 'private, max-age=86400');
      return;
    }
    try {
      const file = await materializeGalleryFile(id, session, record => resolveAssetMediaUrl(ctx, record));
      if (!file) {
        sendJson(res, 404, { error: 'not found' });
        return;
      }
      sendMedia(res, file, 'private, max-age=86400');
    } catch (error) {
      if (!res.headersSent) sendJson(res, error?.status || 502, { error: error?.status ? error.message : '媒体读取失败，请稍后重试' });
    }
    return;
  }
  const session = sessionParam(url.searchParams.get('session') || '');
  if (session === null) {
    sendJson(res, 400, { error: 'invalid session' });
    return;
  }
  if (url.pathname === '/workrally/studio') sendJson(res, 200, await getStudio(ctx, session));
  else if (url.pathname === '/workrally/gallery') sendJson(res, 200, { items: listGallery(session) });
  else if (url.pathname === '/workrally/lineage') sendJson(res, 200, listLineage(session));
  else sendJson(res, 404, { error: 'not found' });
};

/** 路由内部失败时不暴露细节，也不让异常逃出 webServer。 */
const guarded = (view, log) => {
  const handler = createStudioHandler(view);
  return (req, res) => {
    handler(req, res).catch((error) => {
      log('工作台请求失败', error);
      if (!res.headersSent) sendJson(res, error?.status || 500, { error: error?.status ? error.message : 'internal error' });
    });
  };
};

export const apply = (ctx, config = {}) => {
  const home = process.env.DSH_HOME || join(homedir(), '.dsh');
  const log = (message, error) => warn(ctx, message, error);
  configureMcp({ serverNames: config?.serverNames });
  const loaders = [
    ['任务清单', () => loadDesk(join(home, 'workrally-tasks-v1.json'))],
    ['成果清单', () => loadGallery(join(home, 'workrally-gallery-v2.json'), join(home, 'workrally-gallery.json'))],
  ];
  for (const [label, load] of loaders) {
    try {
      load();
    } catch (error) {
      log(`${label}无法读取，本次运行不会改写它`, error);
    }
  }
  configureGalleryFiles(join(home, 'workrally-gallery-files'));

  const account = createAccount({
    warn: log,
    callbackBaseUrl: config?.oauthCallbackBaseUrl,
    callbackPort: config?.oauthCallbackPort,
    openMode: config?.oauthOpenMode,
    getAdvertisedUrl: () => service(ctx, 'webApp')?.getAdvertisedUrl?.(),
  });
  const view = hostView(ctx, account);
  setDraftBridgeView(view);
  startDraftBridge(log).catch(() => {});
  ctx.effect(() => () => {
    account.stop();
    stopDesk();
    stopGalleryDownloads();
    stopDraftBridge();
    setDraftBridgeView(null);
  }, 'dsh-workrally.stop');
  ctx.effect(() => ctx.on('tools/result', observeToolResult), 'dsh-workrally.observe');
  const routeHandler = guarded(view, log);
  // OAuth 重定向从外部授权站顶层跳转到 /workrally/callback，浏览器会带 sec-fetch-site: cross-site。
  // 在不放宽 Host 可信校验的前提下，仅对 GET /workrally/callback 的匿名顶层导航放行。
  ctx.effect(() => ctx.on('webserver/authorize', (request, policy) => {
    if (policy !== 'anonymous' || request?.transport !== 'http') return undefined;
    if (String(request?.method || '').toUpperCase() !== 'GET') return undefined;
    if (request?.url?.pathname !== CALLBACK_PATH) return undefined;
    const headers = request?.headers || {};
    if (headers['sec-fetch-site'] !== 'cross-site') return undefined;
    if (headers.origin !== undefined) return undefined;
    const fetchMode = headers['sec-fetch-mode'];
    if (fetchMode !== undefined && fetchMode !== 'navigate') return undefined;
    const connection = service(ctx, 'connection');
    if (typeof connection?.admit !== 'function') return undefined;
    const hostCheck = connection.admit({ headers: { host: headers.host } });
    if (hostCheck?.rejection === 403) return undefined;
    return { kind: 'allow' };
  }, { prepend: true }), 'dsh-workrally.callback-authorize');
  ctx.effect(
    () => ctx.webServer.register({ kind: 'exact', path: CALLBACK_PATH, auth: 'anonymous', handler: routeHandler }),
    'dsh-workrally.callback-route',
  );
  ctx.effect(
    () => ctx.webServer.register({ kind: 'prefix', path: '/workrally', handler: routeHandler }),
    'dsh-workrally.route',
  );

  // 凭据与插件加载服务就绪后恢复登录并挂载 MCP；作用域释放时连接随之撤销。
  ctx.inject(['credentials', 'loader'], (accountCtx) => {
    account.start(accountCtx).catch(error => log('WorkRally 连接恢复失败', error));
    accountCtx.effect(() => () => account.stop(), 'dsh-workrally.account');
  });
  // 技能提供方必须在 apply 阶段同步注册，生命周期跟随 skills 作用域。
  ctx.inject(['skills'], (skillCtx) => {
    registerWorkrallySkills(skillCtx);
  });
};

export default { name, inject, apply };
export { isAllowedGalleryMediaUrl };
export { listGallery, rememberGeneration, resetGallery } from './gallery.js';
export { getStudio, observeToolResult, refreshTasks, resetDesk } from './desk.js';
