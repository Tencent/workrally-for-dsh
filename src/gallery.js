/** 会话成果投影。仅观察明确的 WorkRally 工具，不读取会话日志或登录文件。 */
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { withUserAgent } from './account.js';
import { buildLineage } from './lineage.js';
import { isGenerationTool, isObservedTool, normalizeToolResult, workrallyTool } from './mcp.js';

const MEDIA_HOSTS = new Set(['workrally.qq.com', 'cdn.workrally.qq.com', 'zenvideo-pro.gtimg.com', 'zenvideo.gtimg.com']);
const FILE_LIMIT = 128 * 1024 * 1024;
const ASSET_KEYS = new Set(['assets', 'output_assets', 'outputAssets']);
const SOURCE_KEYS = /^(?:references?|reference_(?:assets?|images?|urls?|asset_ids?)|first_frame_(?:url|asset_id)|last_frame_(?:url|asset_id)|single_image_url|image_urls?|source_(?:url|asset_id)|init_image)$/;
const items = [];
const downloads = new Set();
let storeFile = null;
let writable = true;
let filesDir = null;
let mediaFetcher = globalThis.fetch;

/** 同目录原子替换，避免退出或中断损坏清单。 */
export const writeStore = (file, data) => {
  if (!file) return;
  mkdirSync(dirname(file), { recursive: true });
  const temporary = `${file}.${randomUUID()}.tmp`;
  try {
    writeFileSync(temporary, JSON.stringify(data), { mode: 0o600 });
    renameSync(temporary, file);
  } finally {
    if (existsSync(temporary)) unlinkSync(temporary);
  }
};

export const isAllowedGalleryMediaUrl = (value) => {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && MEDIA_HOSTS.has(url.hostname) && !url.username && !url.password
      && (!url.port || url.port === '443');
  } catch {
    return false;
  }
};

/** 任务回执里的 /s/ 短链是分享页，会过期并返回 HTML，不能当作图片或视频地址。 */
export const isShareMediaUrl = (value) => {
  try {
    const url = new URL(value);
    return url.pathname === '/s' || url.pathname.startsWith('/s/');
  } catch {
    return false;
  }
};

export const isDirectMediaUrl = value => isAllowedGalleryMediaUrl(value) && !isShareMediaUrl(value);

const safeFileName = value => typeof value === 'string' && /^[\w-][\w.-]*$/.test(value) ? value : '';
const clone = value => JSON.parse(JSON.stringify(value));
let storeMtime = 0;
export const configureGalleryStore = (file) => { storeFile = file; writable = true; };
export const resetGallery = () => { items.length = 0; };
const saveGallery = () => {
  if (!writable) return;
  writeStore(storeFile, { version: 2, items });
  try { storeMtime = statSync(storeFile).mtimeMs; } catch { /* 读不到时间时下次再判 */ }
};

/**
 * 读取 v2 清单；旧数组清单只读迁移到另一个新文件，原文件永不改写。
 * 清单损坏时本次运行不再写盘，避免覆盖用户文件。
 */
export const loadGallery = (file, legacyFile) => {
  const home = process.env.DSH_HOME || join(homedir(), '.dsh');
  storeFile = file || join(home, 'workrally-gallery-v2.json');
  items.length = 0;
  writable = true;
  const source = existsSync(storeFile) ? storeFile : legacyFile || (file ? '' : join(home, 'workrally-gallery.json'));
  if (!source || !existsSync(source)) return;
  try {
    const raw = JSON.parse(readFileSync(source, 'utf8'));
    const legacy = Array.isArray(raw);
    const entries = legacy ? raw : raw?.version === 2 ? raw.items : null;
    if (!Array.isArray(entries)) throw new Error('不支持的画廊清单版本');
    if (legacy && source === storeFile) storeFile = storeFile.replace(/(\.json)?$/, '-v2.json');
    for (const item of entries) {
      if (!item || typeof item.url !== 'string' || !/^https?:\/\//i.test(item.url)) continue;
      items.push({
        ...item,
        id: String(item.id || randomUUID()),
        mediaType: ['video', 'audio', '3d'].includes(item.mediaType) ? item.mediaType : 'image',
        sessionId: typeof item.sessionId === 'string' ? item.sessionId : '',
        file: safeFileName(item.file),
        sources: Array.isArray(item.sources) ? item.sources : [],
      });
    }
  } catch (error) {
    if (source === storeFile) writable = false;
    throw error;
  }
  try { storeMtime = statSync(storeFile).mtimeMs; } catch { storeMtime = 0; }
};

/**
 * 清单文件被外部写入（例如 Agent 用独立 MCP 客户端生成）后热加载。
 * 解析失败时保留当前内存清单，不影响正在展示的片库。
 */
export const reloadGalleryIfChanged = () => {
  if (!storeFile || !existsSync(storeFile)) return false;
  try {
    const mtime = statSync(storeFile).mtimeMs;
    if (mtime === storeMtime) return false;
    const backup = items.slice();
    const previousWritable = writable;
    try {
      loadGallery(storeFile);
    } catch {
      items.length = 0;
      items.push(...backup);
      writable = previousWritable;
      return false;
    }
    return true;
  } catch {
    return false;
  }
};

const fileSrc = item => `/workrally/file/${encodeURIComponent(item.id)}?session=${encodeURIComponent(item.sessionId || '')}`;

const publicItem = item => ({
  id: item.id,
  url: item.url,
  src: fileSrc(item),
  local: Boolean(item.file),
  mediaType: item.mediaType || 'image',
  prompt: item.prompt || '',
  toolName: item.toolName || '',
  at: item.at,
  sessionId: item.sessionId,
  ...(item.assetId ? { assetId: item.assetId } : {}),
  ...(item.taskId ? { taskId: item.taskId } : {}),
  ...(item.model ? { model: item.model } : {}),
  sources: clone(item.sources || []),
  ...(item.params ? { params: clone(item.params) } : {}),
});

export const listGallery = sessionId => typeof sessionId === 'string' && sessionId
  ? items.filter(item => item.sessionId === sessionId).map(publicItem) : [];
export const gallerySessions = () => [...new Set(items.map(item => item.sessionId).filter(Boolean))];
export const listLineage = sessionId => buildLineage(listGallery(sessionId));
export const hasGalleryUrl = (url, sessionId) => items.some(item => item.url === url && item.sessionId === sessionId);
export const sessionIdFromExec = exec => typeof exec?.agent?.session?.id === 'string' ? exec.agent.session.id : '';

/** 仅保存明确的参考字段，完整保留多参考，不把 prompt 中的 URL 当成血缘。 */
export const sourceList = (args) => {
  const sources = [];
  const add = (value) => {
    if (Array.isArray(value)) { value.forEach(add); return; }
    if (typeof value === 'string' && value) sources.push(value);
    else if (value && typeof value === 'object') sources.push(clone(value));
  };
  const walk = (node, depth = 0) => {
    if (!node || typeof node !== 'object' || depth > 12) return;
    for (const [key, value] of Object.entries(node)) {
      if (SOURCE_KEYS.test(key)) add(value);
      else if (value && typeof value === 'object') walk(value, depth + 1);
    }
  };
  walk(args);
  return [...new Map(sources.map(source => [JSON.stringify(source), source])).values()];
};

/** 只提取结构化资产容器，保留该资产所属的明确 taskId。 */
export const collectAssets = (payloads) => {
  const assets = [];
  const visit = (node, taskId = '', depth = 0) => {
    if (!node || typeof node !== 'object' || depth > 16) return;
    if (Array.isArray(node)) { node.forEach(item => visit(item, taskId, depth + 1)); return; }
    const ownTaskId = String(node.task_id || node.taskId || taskId || '');
    for (const [key, value] of Object.entries(node)) {
      if (ASSET_KEYS.has(key) && Array.isArray(value)) {
        for (const asset of value) {
          const url = asset?.url || asset?.cdn_url || asset?.asset_url;
          if (!isAllowedGalleryMediaUrl(url)) continue;
          const type = String(asset.media_type || asset.type || '').toLowerCase();
          const mediaType = /video/.test(type) || /\.(mp4|webm|mov)(?:\?|$)/i.test(url) ? 'video'
            : /audio/.test(type) ? 'audio' : /3d|model/.test(type) ? '3d' : 'image';
          assets.push({ url, mediaType, assetId: String(asset.asset_id || asset.assetId || ''), taskId: String(asset.task_id || asset.taskId || ownTaskId), title: asset.title || '' });
        }
      } else if (value && typeof value === 'object') visit(value, ownTaskId, depth + 1);
    }
  };
  payloads.forEach(payload => visit(payload));
  return [...new Map(assets.map(asset => [JSON.stringify([asset.taskId, asset.assetId, asset.url]), asset])).values()];
};

/**
 * 原生调用结果的资产入账；不发起下载、生成或其他远端请求。
 * 查询类工具的参数里没有原始提交信息，只补全缺失字段，不覆盖已有记录。
 */
export const rememberGeneration = (toolName, args, result, sessionId = '', metadata = {}) => {
  const tool = workrallyTool(toolName);
  if (!tool || !isObservedTool(tool.action) || !sessionId) return [];
  const normalized = normalizeToolResult(result);
  if (normalized.error) return [];
  const fromSubmit = isGenerationTool(tool.action);
  const recorded = [];
  for (const asset of collectAssets(normalized.payloads)) {
    const taskId = asset.taskId || metadata.taskId || '';
    const known = typeof metadata.lookup === 'function' ? metadata.lookup(tool.serverName, taskId) || {} : {};
    // 同一素材先按 assetId/URL 认领：提交回执与后续查询回执的 taskId 可能一个为空，
    // 只按 taskId 比对会把同一次生成记成两条（一条带提示词、一条只剩素材标题）。
    const sameScope = entry => entry.sessionId === sessionId
      && (!entry.serverName || entry.serverName === tool.serverName);
    let item = items.find(entry => sameScope(entry)
      && (asset.assetId ? entry.assetId === asset.assetId : entry.url === asset.url));
    if (!item && taskId) {
      item = items.find(entry => sameScope(entry) && (entry.taskId || '') === taskId && !entry.assetId);
    }
    if (!item) {
      item = { id: randomUUID(), at: new Date().toISOString(), file: '', prompt: '', model: '', sources: [], params: {} };
      items.unshift(item);
    }
    const own = fromSubmit ? { prompt: args?.prompt, model: args?.model || args?.provider, sources: sourceList(args), params: args } : {};
    const pick = key => (own[key] && (!Array.isArray(own[key]) || own[key].length) ? own[key] : null)
      ?? (known[key] && (!Array.isArray(known[key]) || known[key].length) ? known[key] : null);
    Object.assign(item, {
      url: asset.url, mediaType: asset.mediaType, assetId: asset.assetId || item.assetId || '',
      taskId: taskId || item.taskId || '',
      sessionId, serverName: tool.serverName,
      toolName: fromSubmit ? toolName : known.toolName || item.toolName || toolName,
      prompt: pick('prompt') || item.prompt || asset.title || '',
      model: pick('model') || item.model || '',
      sources: pick('sources') || item.sources,
      params: clone(pick('params') || item.params),
    });
    recorded.push(publicItem(item));
  }
  if (recorded.length) saveGallery();
  return recorded;
};

/** 任务关联到的成果，只按明确 taskId 匹配。 */
export const assetsForTask = (sessionId, serverName, taskId) => items
  .filter(item => item.sessionId === sessionId && item.taskId === taskId && (!item.serverName || item.serverName === serverName))
  .map(item => ({ id: item.id, assetId: item.assetId || '', url: item.url, src: publicItem(item).src, mediaType: item.mediaType }));

/** 内容签名决定 MIME，HTML 或冒充图片的错误页绝不缓存。 */
export const mediaFormat = (bytes) => {
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return { ext: 'png', mime: 'image/png' };
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return { ext: 'jpg', mime: 'image/jpeg' };
  if (/^GIF8[79]a$/.test(bytes.toString('ascii', 0, 6))) return { ext: 'gif', mime: 'image/gif' };
  if (bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') return { ext: 'webp', mime: 'image/webp' };
  if (bytes.length >= 12 && bytes.toString('ascii', 4, 8) === 'ftyp') return { ext: 'mp4', mime: 'video/mp4' };
  if (bytes.subarray(0, 4).equals(Buffer.from([26, 69, 223, 163]))) return { ext: 'webm', mime: 'video/webm' };
  return null;
};

export const configureGalleryFiles = (dir, fetchImpl = globalThis.fetch) => {
  filesDir = dir || null;
  mediaFetcher = fetchImpl;
  for (const item of items) if (item.file && (!filesDir || !existsSync(join(filesDir, item.file)))) item.file = '';
};

/** 限并发、限时、逐跳检查并流式限长读取。只在用户主动请求媒体时执行。 */
export const downloadGalleryMedia = async (target, signal) => {
  if (!isAllowedGalleryMediaUrl(target)) throw Object.assign(new Error('媒体地址不在允许范围内'), { status: 400 });
  if (downloads.size >= 3) throw Object.assign(new Error('媒体下载繁忙，请稍后重试'), { status: 429 });
  if (typeof mediaFetcher !== 'function') throw new Error('媒体下载不可用');
  const controller = new AbortController();
  downloads.add(controller);
  const abort = () => controller.abort();
  signal?.addEventListener('abort', abort, { once: true });
  if (signal?.aborted) abort();
  const timer = setTimeout(abort, 120000);
  let reader;
  try {
    let url = target;
    let response;
    for (let hop = 0; hop <= 4; hop += 1) {
      if (!isAllowedGalleryMediaUrl(url)) throw new Error('重定向地址不在允许范围内');
      response = await mediaFetcher(url, { headers: withUserAgent(), redirect: 'manual', signal: controller.signal });
      if (![301, 302, 303, 307, 308].includes(response.status)) break;
      const location = response.headers.get('location');
      await response.body?.cancel();
      if (!location || hop === 4) throw new Error('媒体重定向次数过多');
      url = new URL(location, url).href;
    }
    if (!response?.ok || !response.body?.getReader) throw new Error('媒体下载失败');
    reader = response.body.getReader();
    const declaredSize = Number(response.headers.get('content-length'));
    if (declaredSize > FILE_LIMIT) throw Object.assign(new Error('媒体文件超过 128 MB'), { status: 413 });
    const chunks = [];
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > FILE_LIMIT) throw Object.assign(new Error('媒体文件超过 128 MB'), { status: 413 });
      chunks.push(Buffer.from(value));
    }
    const bytes = Buffer.concat(chunks, size);
    const format = mediaFormat(bytes);
    if (!format) throw new Error('响应不是可识别的图片或视频');
    return { bytes, ...format };
  } finally {
    controller.abort();
    await reader?.cancel().catch(() => {});
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
    downloads.delete(controller);
  }
};

export const stopGalleryDownloads = () => { for (const controller of downloads) controller.abort(); };

/** 本地文件带会话号时必须匹配所属会话；文件名和内容签名均需验证。 */
export const readGalleryFile = (id, sessionId) => {
  const item = items.find(entry => entry.id === id && (!sessionId || entry.sessionId === sessionId) && entry.file);
  if (!item || !filesDir || !safeFileName(item.file)) return null;
  try {
    const path = join(filesDir, item.file);
    if (statSync(path).size > FILE_LIMIT) return null;
    const bytes = readFileSync(path);
    const format = mediaFormat(bytes);
    return format ? { bytes, mime: format.mime } : null;
  } catch {
    return null;
  }
};

const findGalleryItem = (id, sessionId) => items.find(entry => entry.id === id && (!sessionId || entry.sessionId === sessionId));

/**
 * 从 asset_detail 回执里取可下载地址。优先 download_url，跳过 /s/ 分享短链。
 * 只采纳与 assetId 对应的那一条，避免把同页其他素材的地址拿来。
 */
export const pickAssetDownloadUrl = (payloads, assetId) => {
  const want = String(assetId || '');
  const ranked = [];
  const visit = (node, matched, depth) => {
    if (!node || typeof node !== 'object' || depth > 12) return;
    if (Array.isArray(node)) {
      node.forEach(entry => visit(entry, matched, depth + 1));
      return;
    }
    const id = String(node.asset_id || node.assetId || node.id || '');
    const now = matched || Boolean(want && id === want);
    const details = node.asset_details && typeof node.asset_details === 'object' ? node.asset_details : null;
    if (now || !want) {
      const bag = details || node;
      const download = bag.download_url || bag.downloadUrl;
      const page = bag.url || bag.cdn_url || bag.asset_url;
      if (typeof download === 'string') ranked.push(download);
      if (typeof page === 'string') ranked.push(page);
    }
    for (const [key, value] of Object.entries(node)) {
      if (key === 'asset_details') continue;
      if (value && typeof value === 'object') visit(value, now, depth + 1);
    }
  };
  (Array.isArray(payloads) ? payloads : []).forEach(payload => visit(payload, false, 0));
  return ranked.find(isDirectMediaUrl) || '';
};

const storeGalleryMedia = (item, media) => {
  if (!filesDir) return false;
  mkdirSync(filesDir, { recursive: true });
  const name = safeFileName(`${item.id}.${media.ext}`);
  if (!name) return false;
  const path = join(filesDir, name);
  const temporary = `${path}.${randomUUID()}.tmp`;
  writeFileSync(temporary, media.bytes, { mode: 0o600 });
  renameSync(temporary, path);
  item.file = name;
  return true;
};

/** 用户主动打开媒体后保存本地副本；内容已通过签名校验，失败不影响展示。 */
export const saveGalleryFile = (url, media) => {
  if (!filesDir) return;
  const pending = items.filter(item => item.url === url && !item.file);
  if (!pending.length) return;
  try {
    pending.forEach(item => storeGalleryMedia(item, media));
    saveGallery();
  } catch {
    pending.forEach((item) => { item.file = ''; });
  }
};

const materializing = new Map();

/**
 * 本地没有副本时补一份。已存的签名地址先试一次；失败或只剩分享短链时，
 * 用调用方提供的解析（通常是 asset_detail）换一条新的下载地址再落盘。
 */
export const materializeGalleryFile = async (id, sessionId, resolveUrl, signal) => {
  const ready = readGalleryFile(id, sessionId);
  if (ready) return ready;
  const key = `${sessionId}\n${id}`;
  const pending = materializing.get(key);
  if (pending) return pending;
  const job = (async () => {
    const item = findGalleryItem(id, sessionId);
    if (!item || signal?.aborted) return null;
    let media = null;
    if (isDirectMediaUrl(item.url)) {
      try { media = await downloadGalleryMedia(item.url, signal); } catch { media = null; }
    }
    if (!media && item.assetId && typeof resolveUrl === 'function') {
      let fresh = '';
      try { fresh = await resolveUrl({ id: item.id, assetId: item.assetId, sessionId: item.sessionId, serverName: item.serverName || '' }); }
      catch { fresh = ''; }
      // asset_detail 返回的是新签发的 /s/ 短链；它虽然不能直接写进 <img src>，
      // 但服务端跟随 302 后就是真实 CDN 文件，可以下载并落盘。
      if (isAllowedGalleryMediaUrl(fresh) && fresh !== item.url) {
        try { media = await downloadGalleryMedia(fresh, signal); } catch { media = null; }
      }
    }
    if (!media) return null;
    try {
      if (storeGalleryMedia(item, media)) saveGallery();
    } catch {
      item.file = '';
    }
    return { bytes: media.bytes, mime: media.mime };
  })();
  materializing.set(key, job);
  try { return await job; }
  finally { materializing.delete(key); }
};
