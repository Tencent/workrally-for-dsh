/** WorkRally 原生工具适配。连接由本插件随包注册，执行交给 DSH 的工具服务。 */
import { randomUUID } from 'node:crypto';
import { withUserAgent } from './account.js';

let serverNames = new Set(['workrally', 'workrally1']);

/** 只接受显式登记的 MCP 命名空间，不从工具描述推断身份。 */
export const configureMcp = (options = {}) => {
  const configured = Array.isArray(options.serverNames) ? options.serverNames : [];
  serverNames = new Set(['workrally', 'workrally1', ...configured].filter(
    name => typeof name === 'string' && /^[A-Za-z0-9_-]+$/.test(name),
  ));
};

export const workrallyTool = (name) => {
  if (typeof name !== 'string') return null;
  const match = /^mcp__(.+?)__(\w+)$/.exec(name);
  return match && serverNames.has(match[1]) ? { serverName: match[1], action: match[2] } : null;
};

export const isGenerationTool = action => /^(?:canvas|shotlist)_(?:generate|upscale)_(?:image|video|audio|3d)$/.test(action);
export const isResultTool = action => ['canvas_get_task', 'shotlist_get_result'].includes(action);
export const isObservedTool = action => isGenerationTool(action) || isResultTool(action)
  || ['canvas_show_image', 'canvas_show_video'].includes(action);

const textParts = value => (Array.isArray(value?.content) ? value.content : [])
  .filter(part => part?.type === 'text' && typeof part.text === 'string').map(part => part.text);

/** 兼容 DSH 冻结结果、MCP structuredContent 和仅文本的业务错误。 */
export const normalizeToolResult = (result) => {
  const value = result?.value ?? result;
  const texts = [...new Set([...textParts(result), ...textParts(value)])];
  const businessError = texts.find(text => text.trimStart().startsWith('❌'));
  const error = result?.isError || value?.isError || businessError
    ? String(result?.error?.message || value?.error?.message || businessError || texts.join('\n') || 'WorkRally 工具失败')
    : '';
  if (error) return { payloads: [], error };
  const payloads = [];
  if (value?.structuredContent && typeof value.structuredContent === 'object') payloads.push(value.structuredContent);
  if (value && typeof value === 'object' && !value.content && !value.structuredContent) payloads.push(value);
  for (const text of texts) {
    const raw = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
    if (raw.length > 1000000) continue;
    try {
      const data = JSON.parse(raw);
      if (data && typeof data === 'object') payloads.push(data);
    } catch {
      // 不从自由文本或日志中的任意 URL 猜测成果。
    }
  }
  return { payloads, error: '' };
};

/** DSH 0.3 改用 getAll；每次读取当前注册表，以便登录或断开后及时更新。 */
const listTools = async (tools) => {
  const definitions = typeof tools?.getAll === 'function' ? await tools.getAll() : await tools?.definitions?.();
  return Array.isArray(definitions) ? definitions : [];
};

/** 按 DSH 的 ToolExecution API 执行已登记的固定只读查询。 */
export const readNativeTask = async (ctx, { serverName, taskId, sessionId, action = 'canvas_get_task' }, signal) => {
  if (!serverNames.has(serverName) || !isResultTool(action) || !taskId) throw new Error('没有可刷新的 WorkRally 任务');
  const agent = ctx?.agents?.get?.(sessionId);
  const definitions = await listTools(ctx?.tools);
  const name = `mcp__${serverName}__${action}`;
  if (!definitions.some(tool => tool?.name === name)) {
    throw new Error('当前没有可用的 WorkRally 工具，请先在工作台登录 WorkRally');
  }
  if (typeof ctx?.tools?.execute !== 'function') throw new Error('DSH 原生工具执行服务不可用');
  const id = randomUUID();
  const response = await ctx.tools.execute({
    calls: [{ type: 'tool-call', id, name, arguments: JSON.stringify({ task_id: taskId }) }],
    signal,
    ...(agent ? { agent } : {}),
  });
  const result = response?.results?.find(entry => entry.callId === id)?.result;
  if (!result) throw new Error('DSH 原生工具没有返回任务结果');
  return result;
};

/** 执行任意已登记的只读 WorkRally 工具，返回 DSH 原始结果。 */
export const callNativeTool = async (ctx, { serverName, action, args = {}, sessionId }, signal) => {
  if (!serverNames.has(serverName) || typeof action !== 'string' || !action) throw new Error('没有可用的 WorkRally 工具');
  const agent = ctx?.agents?.get?.(sessionId);
  const definitions = await listTools(ctx?.tools);
  const name = `mcp__${serverName}__${action}`;
  if (!definitions.some(tool => tool?.name === name)) {
    throw new Error('当前没有可用的 WorkRally 工具，请先在工作台登录 WorkRally');
  }
  if (typeof ctx?.tools?.execute !== 'function') throw new Error('DSH 原生工具执行服务不可用');
  const id = randomUUID();
  const response = await ctx.tools.execute({
    calls: [{ type: 'tool-call', id, name, arguments: JSON.stringify(args) }],
    signal,
    ...(agent ? { agent } : {}),
  });
  const result = response?.results?.find(entry => entry.callId === id)?.result;
  if (!result) throw new Error('DSH 原生工具没有返回结果');
  return result;
};

/** 账号状态由本插件的登录连接给出；toolCount 说明 DSH 已发现多少个 WorkRally 工具。 */
export const getConnection = async (ctx) => {
  const account = ctx?.account?.status?.() ?? { status: 'unavailable', message: '暂时无法读取 WorkRally 连接状态。' };
  try {
    const definitions = await listTools(ctx?.tools);
    const names = definitions.map(tool => workrallyTool(tool?.name)).filter(Boolean);
    const toolCount = names.length;
    const message = account.status === 'connected' && !toolCount ? '已登录，正在连接 WorkRally 工具…' : account.message;
    return { ...account, message, serverNames: [...new Set(names.map(tool => tool.serverName))], toolCount };
  } catch {
    return { ...account, serverNames: [], toolCount: 0 };
  }
};

const CANVAS_PAGE = /https:\/\/workrally\.qq\.com\/toolbox\/canvas\/([\w-]{1,80})/;

/** 从新建画布的工具回执里取出编号和前端链接。链接必须落在 WorkRally 画布页。 */
export const parseCreatedCanvas = (result, fallbackTitle = '') => {
  const normalized = normalizeToolResult(result);
  if (normalized.error) throw new Error(normalized.error);
  const value = result?.value ?? result;
  const texts = [...textParts(result), ...textParts(value)];
  let id = '';
  let url = '';
  let title = String(fallbackTitle || '').trim().slice(0, 80);
  const takeUrl = (raw) => {
    const match = String(raw).match(CANVAS_PAGE);
    if (!match) return;
    url = match[0];
    if (!id) id = match[1];
  };
  const visit = (node, depth) => {
    if (!node || typeof node !== 'object' || depth > 8) return;
    if (Array.isArray(node)) {
      node.forEach(entry => visit(entry, depth + 1));
      return;
    }
    for (const [key, val] of Object.entries(node)) {
      if (typeof val === 'string') {
        takeUrl(val);
        if (!id && /^(?:canvas_?)?id$/i.test(key) && /^[\w-]{4,80}$/.test(val)) id = val;
        if (!title && key === 'title' && val.trim()) title = val.trim().slice(0, 80);
      } else if (val && typeof val === 'object') visit(val, depth + 1);
    }
  };
  normalized.payloads.forEach(payload => visit(payload, 0));
  texts.forEach(takeUrl);
  if (!id) throw new Error('新建画布没有返回编号');
  if (!url) url = `https://workrally.qq.com/toolbox/canvas/${encodeURIComponent(id)}`;
  const today = new Date().toISOString().slice(0, 10);
  return {
    id,
    title: title || '未命名画布',
    url,
    updated: today,
    updatedAt: today,
    images: 0,
    videos: 0,
    texts: 0,
    thumb: '',
    mine: true,
    groupId: '',
    groupName: '',
  };
};

/** 在当前登录账号下新建一块无限画布，并返回可在面板内打开的链接。 */
export const createNativeCanvas = async (ctx, title, signal) => {
  const defs = await listTools(ctx?.tools);
  const manageDef = defs.map(tool => workrallyTool(tool?.name)).find(item => item?.action === 'canvas_manage');
  if (!manageDef) throw new Error('尚未连接 WorkRally 账号，请先点击登录绑定你的账号');
  if (typeof ctx?.tools?.execute !== 'function') throw new Error('DSH 原生工具执行服务不可用');
  const name = String(title || '').trim().slice(0, 80) || `未命名画布_${new Date().toISOString().slice(0, 10).replace(/-/g, '')}`;
  const id = randomUUID();
  const response = await ctx.tools.execute({
    calls: [{
      type: 'tool-call',
      id,
      name: `mcp__${manageDef.serverName}__canvas_manage`,
      arguments: JSON.stringify({ action: 'create', title: name }),
    }],
    signal: signal || AbortSignal.timeout(20_000),
  });
  const result = response?.results?.find(entry => entry.callId === id)?.result;
  if (!result) throw new Error('新建画布没有返回结果');
  return parseCreatedCanvas(result, name);
};

/** 通过已挂载的 WorkRally MCP 实时读取当前登录账号身份、项目分组与全量无限画布列表。 */
export const readNativeCanvases = async (ctx, signal) => {
  const defs = await listTools(ctx?.tools);
  const manageDef = defs.map(tool => workrallyTool(tool?.name)).find(item => item?.action === 'canvas_manage');
  if (!manageDef) throw new Error('尚未连接 WorkRally 账号，请先点击登录绑定你的账号');
  if (typeof ctx?.tools?.execute !== 'function') throw new Error('DSH 原生工具执行服务不可用');

  const server = manageDef.serverName;
  const hasTool = action => defs.some(tool => tool?.name === `mcp__${server}__${action}`);
  const timeoutSig = () => (signal ? AbortSignal.any([signal, AbortSignal.timeout(20_000)]) : AbortSignal.timeout(20_000));

  const listCallId = randomUUID();
  const urlCallId = randomUUID();
  const whoCallId = randomUUID();
  const projCallId = randomUUID();

  const calls = [
    {
      type: 'tool-call',
      id: listCallId,
      name: `mcp__${server}__canvas_manage`,
      arguments: JSON.stringify({ action: 'list', page: 1, page_size: 100 }),
    },
  ];
  if (hasTool('workrally_url')) {
    calls.push({
      type: 'tool-call',
      id: urlCallId,
      name: `mcp__${server}__workrally_url`,
      arguments: JSON.stringify({ action: 'build', query: '无限画布管理' }),
    });
  }
  if (hasTool('who_am_i')) {
    calls.push({
      type: 'tool-call',
      id: whoCallId,
      name: `mcp__${server}__who_am_i`,
      arguments: '{}',
    });
  }
  if (hasTool('project_list')) {
    calls.push({
      type: 'tool-call',
      id: projCallId,
      name: `mcp__${server}__project_list`,
      arguments: JSON.stringify({ page: 1, page_size: 100 }),
    });
  }

  const response = await ctx.tools.execute({ calls, signal: timeoutSig() });
  const getPayloads = (callId) => {
    const res = response?.results?.find(entry => entry.callId === callId)?.result;
    return res ? normalizeToolResult(res) : { payloads: [], error: 'missing' };
  };

  const normalized = getPayloads(listCallId);
  if (normalized.error) throw new Error(normalized.error);

  let manager = 'https://workrally.qq.com/toolbox/canvas-manager';
  if (hasTool('workrally_url')) {
    const urlNorm = getPayloads(urlCallId);
    const built = urlNorm.payloads.find(p => typeof p?.url === 'string' && p.url.startsWith('https://'))?.url;
    if (built) manager = built;
  }
  const editorPrefix = manager.replace(/\/canvas-manager\/?$/, '/canvas/');

  let account = null;
  if (hasTool('who_am_i')) {
    const whoNorm = getPayloads(whoCallId);
    const info = whoNorm.payloads[0]?.userInfo || whoNorm.payloads[0];
    if (info) {
      const uid = info.profile?.uid || info.corp?.self?.id || '';
      const nickname = info.profile?.nickname || info.corp?.self?.name || '';
      const corpName = info.corp?.name || '';
      if (uid || nickname) account = { uid, nickname, corpName, isEnterprise: Boolean(whoNorm.payloads[0]?.isEnterprise || corpName) };
    }
  }

  let quota = null;
  if (account?.uid && account.isEnterprise && hasTool('corp_member_quota_list')) {
    try {
      const qId = randomUUID();
      const qRes = await ctx.tools.execute({
        calls: [{
          type: 'tool-call',
          id: qId,
          name: `mcp__${server}__corp_member_quota_list`,
          arguments: JSON.stringify({ page: 1, page_size: 100 }),
        }],
        signal: timeoutSig(),
      });
      const qNorm = normalizeToolResult(qRes?.results?.[0]?.result);
      const members = qNorm.payloads.find(p => Array.isArray(p?.members))?.members || [];
      const me = members.find(m => m.user_id === account.uid);
      if (me) quota = { spent: Number(me.usage) || 0, remaining: Number(me.remaining) || 0, quota: Number(me.quota) || 0, unlimited: Boolean(me.unlimited) };
    } catch {
      // ignore optional quota lookup error
    }
  }

  const projectGroups = [];
  if (hasTool('project_list')) {
    const projNorm = getPayloads(projCallId);
    const pList = projNorm.payloads.find(p => Array.isArray(p?.project_list))?.project_list || [];
    for (const gp of pList) {
      if (gp?.project_id && gp?.project_name) {
        projectGroups.push({ id: String(gp.project_id), name: String(gp.project_name) });
      }
    }
  }
  const groupNameMap = new Map(projectGroups.map(g => [g.id, g.name]));

  const payload = normalized.payloads.find(p => Array.isArray(p?.list)) || normalized.payloads[0] || {};
  const rawItems = [...(Array.isArray(payload.list) ? payload.list : [])];
  const totalCount = Number(payload?.page_info?.total) || rawItems.length;

  // 若总画布数超过 100，继续翻页拉齐该账号下的全部画布
  for (let page = 2; rawItems.length < totalCount && page <= 5; page++) {
    const nextId = randomUUID();
    const nextRes = await ctx.tools.execute({
      calls: [{
        type: 'tool-call',
        id: nextId,
        name: `mcp__${server}__canvas_manage`,
        arguments: JSON.stringify({ action: 'list', page, page_size: 100 }),
      }],
      signal: timeoutSig(),
    });
    const nextNorm = normalizeToolResult(nextRes?.results?.[0]?.result);
    const more = nextNorm.payloads.find(p => Array.isArray(p?.list))?.list || [];
    if (!more.length) break;
    rawItems.push(...more);
  }

  const projects = rawItems
    .map((entry) => {
      const p = entry?.project || entry;
      const id = typeof p?.id === 'string' ? p.id.trim() : '';
      const title = typeof p?.title === 'string' ? p.title.trim() : '';
      if (!id || !title) return null;
      const updatedRaw = typeof p.updated_at === 'string' ? p.updated_at : (typeof p.created_at === 'string' ? p.created_at : '');
      const groupId = typeof p.project_id === 'string' ? p.project_id.trim() : '';
      return {
        id,
        title,
        url: `${editorPrefix}${encodeURIComponent(id)}`,
        updated: updatedRaw.slice(0, 10),
        updatedAt: updatedRaw,
        images: Number(p.image_count) || 0,
        videos: Number(p.video_count) || 0,
        texts: Number(p.text_count) || 0,
        thumb: typeof p.thumbnail_url === 'string' ? p.thumbnail_url.trim() : '',
        mine: Boolean(p.is_author),
        groupId,
        groupName: groupNameMap.get(groupId) || '',
      };
    })
    .filter(Boolean);

  return {
    manager,
    account,
    quota,
    groups: projectGroups,
    total: projects.length,
    projects,
  };
};

const ASSET_TYPES = new Set(['image', 'video', 'audio', '3d']);

const clipPrompt = (value) => (typeof value === 'string' ? value.trim().slice(0, 4000) : '');

const promptText = (node) => {
  if (!node || typeof node !== 'object') return '';
  const params = node.data?.params && typeof node.data.params === 'object'
    ? node.data.params
    : (node.params && typeof node.params === 'object' ? node.params : {});
  return clipPrompt(params.prompt)
    || clipPrompt(params.positive_prompt)
    || clipPrompt(params.positivePrompt)
    || clipPrompt(params.user_prompt)
    || clipPrompt(params.text)
    || clipPrompt(node.data?.prompt)
    || clipPrompt(node.prompt);
};

const taskIdOf = (node) => String(node?.data?.task?.taskId || node?.data?.task?.task_id || node?.task?.taskId || node?.taskId || '');

/** 在画布草稿里按素材编号取出对应节点的提示词。节点本身没有时，再用同一个任务编号上的提示词。 */
export const promptForAsset = (root, assetId) => {
  const want = String(assetId || '');
  if (!want || !root || typeof root !== 'object') return '';
  let found = '';
  let taskId = '';
  const byTask = new Map();
  const visit = (node, depth) => {
    if (!node || typeof node !== 'object' || depth > 12) return;
    if (Array.isArray(node)) {
      node.forEach(entry => visit(entry, depth + 1));
      return;
    }
    const prompt = promptText(node);
    const tid = taskIdOf(node);
    if (prompt && tid && !byTask.has(tid)) byTask.set(tid, prompt);
    const asset = node.data?.asset && typeof node.data.asset === 'object' ? node.data.asset : node.asset;
    const id = String(asset?.id || asset?.asset_id || node.asset_id || '');
    if (id === want) {
      if (!found) found = prompt;
      if (!taskId) taskId = tid;
    }
    Object.values(node).forEach(value => { if (value && typeof value === 'object') visit(value, depth + 1); });
  };
  visit(root, 0);
  return found || (taskId ? byTask.get(taskId) || '' : '');
};

const parseDraftTree = (value) => {
  if (!value || typeof value !== 'object') return null;
  const raw = typeof value.draft === 'string' ? value.draft : '';
  if (!raw || raw.length > 2_000_000) return null;
  try {
    const outer = JSON.parse(raw);
    const content = typeof outer?.content === 'string' ? JSON.parse(outer.content) : outer?.content;
    return content && typeof content === 'object' ? content : (outer && typeof outer === 'object' ? outer : null);
  } catch {
    return null;
  }
};
const CANVAS_ASSET_ID = /^[\w-]{1,80}$/;
const ASSET_FILE_HOSTS = new Set(['workrally.qq.com', 'cdn.workrally.qq.com', 'zenvideo.gtimg.com', 'zenvideo-pro.gtimg.com']);
const ASSET_FILE_LIMIT = 200 * 1024 * 1024;
let assetFetcher = globalThis.fetch;

export const configureAssetFetcher = (fetchImpl) => { assetFetcher = fetchImpl || globalThis.fetch; };

export const isAssetFileUrl = (value) => {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && ASSET_FILE_HOSTS.has(url.hostname) && !url.username && !url.password
      && (!url.port || url.port === '443');
  } catch {
    return false;
  }
};

/** 下载地址优先。短链可以做第一跳，最终文件必须落在 WorkRally 或腾讯视频 CDN。 */
export const pickAssetFileUrl = (payloads, assetId) => {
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
      if (typeof bag.download_url === 'string') ranked.push(bag.download_url);
      if (typeof bag.downloadUrl === 'string') ranked.push(bag.downloadUrl);
      if (typeof bag.url === 'string') ranked.push(bag.url);
    }
    for (const [key, value] of Object.entries(node)) {
      if (key === 'asset_details') continue;
      if (value && typeof value === 'object') visit(value, now, depth + 1);
    }
  };
  (Array.isArray(payloads) ? payloads : []).forEach(payload => visit(payload, false, 0));
  return ranked.find(isAssetFileUrl) || '';
};

/** 把 asset_search 回执收成画布媒资卡片。封面优先用海报，图片才回退到会跳转的短链。 */
export const normalizeCanvasAssets = (payloads) => {
  const payload = (Array.isArray(payloads) ? payloads : []).find(item => Array.isArray(item?.assets)) || {};
  const assets = [];
  for (const asset of payload.assets) {
    if (!asset || typeof asset.id !== 'string' || !asset.id) continue;
    const details = asset.asset_details && typeof asset.asset_details === 'object' ? asset.asset_details : {};
    const type = ASSET_TYPES.has(asset.type) ? asset.type : 'image';
    const poster = typeof details.poster === 'string' && details.poster.startsWith('https://') ? details.poster : '';
    const pageUrl = typeof details.url === 'string' && details.url.startsWith('https://') ? details.url : '';
    const count = (value) => {
      const n = Number(value);
      return Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
    };
    assets.push({
      id: asset.id,
      title: typeof asset.title === 'string' ? asset.title : '',
      type,
      canvasId: typeof details.material_canvas_project === 'string' ? details.material_canvas_project : '',
      poster,
      src: poster || (type === 'image' ? pageUrl : ''),
      width: count(details.width),
      height: count(details.height),
      bytes: count(details.size),
      prompt: clipPrompt(asset.prompt) || clipPrompt(details.prompt) || clipPrompt(details.positive_prompt),
      created: typeof asset.created_at === 'string' ? asset.created_at.slice(0, 10) : '',
      createdAt: typeof asset.created_at === 'string' ? asset.created_at : '',
    });
  }
  return {
    assets,
    total: Number(payload.page_info?.total) || assets.length,
    page: Number(payload.page_info?.page) || 1,
  };
};

/** 只读当前账号在无限画布里生成并入库的媒资，可按画布收窄。 */
export const readNativeAssets = async (ctx, { page = 1, materialType = '', canvasId = '', keyword = '' } = {}, signal) => {
  const defs = await listTools(ctx?.tools);
  const searchDef = defs.map(tool => workrallyTool(tool?.name)).find(item => item?.action === 'asset_search');
  if (!searchDef) throw new Error('尚未连接 WorkRally 账号，请先点击登录绑定你的账号');
  if (typeof ctx?.tools?.execute !== 'function') throw new Error('DSH 原生工具执行服务不可用');
  const args = {
    channel: ['toolbox_canvas'],
    artifact_type: [0],
    sort_field: 1,
    sort_order: 1,
    page: Math.min(500, Math.max(1, Number(page) || 1)),
    page_size: 24,
  };
  if (ASSET_TYPES.has(materialType)) args.material_type = [materialType];
  if (CANVAS_ASSET_ID.test(canvasId)) args.canvas_project_id = [canvasId];
  const query = String(keyword || '').trim().slice(0, 80);
  if (query) args.keyword = query;
  const id = randomUUID();
  const response = await ctx.tools.execute({
    calls: [{
      type: 'tool-call',
      id,
      name: `mcp__${searchDef.serverName}__asset_search`,
      arguments: JSON.stringify(args),
    }],
    signal: signal || AbortSignal.timeout(20_000),
  });
  const result = response?.results?.find(entry => entry.callId === id)?.result;
  if (!result) throw new Error('媒资读取失败');
  const normalized = normalizeToolResult(result);
  if (normalized.error) throw new Error(normalized.error);
  return normalizeCanvasAssets(normalized.payloads);
};

/** 打开详情时补提示词：先看素材本身，再按画布草稿里同一素材编号查找。 */
export const readAssetPrompt = async (ctx, assetId, canvasId, signal) => {
  if (!CANVAS_ASSET_ID.test(assetId)) return '';
  const defs = await listTools(ctx?.tools);
  const detailDef = defs.map(tool => workrallyTool(tool?.name)).find(item => item?.action === 'asset_detail');
  const manageDef = defs.map(tool => workrallyTool(tool?.name)).find(item => item?.action === 'canvas_manage');
  if (typeof ctx?.tools?.execute !== 'function') return '';
  const detailId = randomUUID();
  const canvasCallId = randomUUID();
  const calls = [];
  if (detailDef) {
    calls.push({
      type: 'tool-call',
      id: detailId,
      name: `mcp__${detailDef.serverName}__asset_detail`,
      arguments: JSON.stringify({ asset_ids: [assetId] }),
    });
  }
  if (manageDef && CANVAS_ASSET_ID.test(canvasId)) {
    calls.push({
      type: 'tool-call',
      id: canvasCallId,
      name: `mcp__${manageDef.serverName}__canvas_manage`,
      arguments: JSON.stringify({ action: 'get', canvas_id: canvasId }),
    });
  }
  if (!calls.length) return '';
  const response = await ctx.tools.execute({ calls, signal: signal || AbortSignal.timeout(20_000) });
  const payloadsOf = (callId) => {
    const result = response?.results?.find(entry => entry.callId === callId)?.result;
    return result ? normalizeToolResult(result).payloads : [];
  };
  const fromAsset = payloadsOf(detailId).flatMap((payload) => {
    const assets = Array.isArray(payload?.assets) ? payload.assets : [payload];
    return assets
      .filter(asset => String(asset?.id || asset?.asset_id || '') === assetId)
      .map(asset => clipPrompt(asset?.prompt) || clipPrompt(asset?.asset_details?.prompt) || clipPrompt(asset?.asset_details?.positive_prompt));
  }).find(Boolean);
  if (fromAsset) return fromAsset;
  const drafts = [];
  const collect = (node, depth) => {
    if (!node || typeof node !== 'object' || depth > 6) return;
    if (typeof node.draft === 'string') drafts.push(node);
    Object.values(node).forEach(value => { if (value && typeof value === 'object') collect(value, depth + 1); });
  };
  payloadsOf(canvasCallId).forEach(payload => collect(payload, 0));
  for (const draft of drafts) {
    const prompt = promptForAsset(parseDraftTree(draft), assetId);
    if (prompt) return prompt;
  }
  return '';
};

const assetTitle = (payloads, assetId) => {
  const found = [];
  const visit = (node, depth) => {
    if (!node || typeof node !== 'object' || depth > 12) return;
    if (Array.isArray(node)) { node.forEach(entry => visit(entry, depth + 1)); return; }
    if (String(node.id || node.asset_id || '') === assetId && typeof node.title === 'string') found.push(node.title);
    Object.values(node).forEach(value => { if (value && typeof value === 'object') visit(value, depth + 1); });
  };
  payloads.forEach(payload => visit(payload, 0));
  return found.find(title => title.trim()) || '';
};

/** 按素材 ID 向当前账号取下载地址和文件名，不接收调用方传入的任意网址。 */
export const readAssetDownloadTarget = async (ctx, assetId, signal) => {
  if (!CANVAS_ASSET_ID.test(assetId)) throw Object.assign(new Error('素材编号无效'), { status: 400 });
  const defs = await listTools(ctx?.tools);
  const detailDef = defs.map(tool => workrallyTool(tool?.name)).find(item => item?.action === 'asset_detail');
  if (!detailDef) throw new Error('尚未连接 WorkRally 账号，请先点击登录绑定你的账号');
  if (typeof ctx?.tools?.execute !== 'function') throw new Error('DSH 原生工具执行服务不可用');
  const id = randomUUID();
  const response = await ctx.tools.execute({
    calls: [{
      type: 'tool-call',
      id,
      name: `mcp__${detailDef.serverName}__asset_detail`,
      arguments: JSON.stringify({ asset_ids: [assetId] }),
    }],
    signal: signal || AbortSignal.timeout(20_000),
  });
  const result = response?.results?.find(entry => entry.callId === id)?.result;
  if (!result) throw new Error('媒资读取失败');
  const normalized = normalizeToolResult(result);
  if (normalized.error) throw new Error(normalized.error);
  const url = pickAssetFileUrl(normalized.payloads, assetId);
  if (!url) throw Object.assign(new Error('没有可下载的文件'), { status: 404 });
  return { url, title: assetTitle(normalized.payloads, assetId) };
};

/** 跟随短链，每跳都必须落在允许的域名上。最终响应留给调用方读取或取消。 */
const followAssetUrl = async (startUrl, signal) => {
  if (!isAssetFileUrl(startUrl)) throw Object.assign(new Error('下载地址不在允许范围内'), { status: 400 });
  if (typeof assetFetcher !== 'function') throw new Error('下载不可用');
  let url = startUrl;
  let response;
  for (let hop = 0; hop <= 4; hop += 1) {
    if (!isAssetFileUrl(url)) throw Object.assign(new Error('下载地址不在允许范围内'), { status: 400 });
    response = await assetFetcher(url, { headers: withUserAgent(), redirect: 'manual', signal });
    if (![301, 302, 303, 307, 308].includes(response.status)) break;
    const location = response.headers.get('location');
    await response.body?.cancel();
    if (!location || hop === 4) throw new Error('下载重定向次数过多');
    url = new URL(location, url).href;
  }
  return { url, response };
};

/** 解析出可直接播放的音视频地址，不把文件读进内存。 */
export const resolveAssetPlaybackUrl = async (startUrl, signal) => {
  const { url, response } = await followAssetUrl(startUrl, signal);
  const mime = String(response?.headers?.get('content-type') || '').split(';')[0].trim().toLowerCase();
  await response?.body?.cancel?.();
  if (!response?.ok || !/^(video|audio)\//.test(mime)) throw new Error('响应不是可播放的音视频');
  return { url, mime };
};

/** 跟随短链跳转，只接受图片、视频、音频，并限制 200 MB。 */
export const downloadAssetFile = async (startUrl, signal) => {
  const { response } = await followAssetUrl(startUrl, signal);
  const mime = String(response?.headers?.get('content-type') || '').split(';')[0].trim().toLowerCase();
  if (!response?.ok || !/^(image|video|audio)\//.test(mime) || !response.body?.getReader) {
    await response?.body?.cancel?.();
    throw new Error('响应不是可下载的媒体文件');
  }
  const declared = Number(response.headers.get('content-length'));
  if (declared > ASSET_FILE_LIMIT) {
    await response.body.cancel();
    throw Object.assign(new Error('文件超过 200 MB'), { status: 413 });
  }
  const reader = response.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > ASSET_FILE_LIMIT) throw Object.assign(new Error('文件超过 200 MB'), { status: 413 });
      chunks.push(Buffer.from(value));
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
  return { bytes: Buffer.concat(chunks, size), mime };
};
