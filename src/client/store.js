/** 工作台的宿主通信。只合并同一读取方正在进行的只读请求，不缓存结果。 */
const EMPTY_LIST = Object.freeze([]);
const EMPTY = Object.freeze({ items: EMPTY_LIST, tasks: EMPTY_LIST, sessions: EMPTY_LIST, connection: null });
const list = value => Array.isArray(value) ? value : [];
export const emptyStudio = () => EMPTY;

let pending = new WeakMap();

const request = async (url, { fetchImpl = fetch, signal } = {}, label = '读取失败', body) => {
  signal?.throwIfAborted();
  const init = body === undefined ? { signal } : {
    signal, method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
  };
  const response = await fetchImpl(url, init);
  let data;
  try { data = await response?.json?.(); }
  catch (error) {
    if (error?.name === 'AbortError') throw error;
  }
  // 在响应头到达后取消时，json() 也可能中断，不能把中断当成空列表。
  signal?.throwIfAborted();
  if (response?.ok && data && typeof data === 'object' && !Array.isArray(data)) return data;
  if (response?.ok && url === '/workrally/refresh') return {};
  const status = response?.status || 0;
  let message = data?.error || `${label}（${status || '网络'}）`;
  if (status === 401 || status === 403) message = '宿主拒绝了请求';
  if (status === 503 && url.startsWith('/workrally/account/')) message = 'DSH 凭据服务尚未就绪';
  throw Object.assign(new Error(message), { status });
};

// signal 相同才共享，一处关闭面板不会中断另一处。写入后丢弃旧读取入口。
const read = (url, options = {}, label) => {
  const { fetchImpl = fetch, signal } = options;
  const owner = signal || fetchImpl;
  let requests = pending.get(owner);
  if (!requests) pending.set(owner, requests = new Map());
  const current = requests.get(url);
  if (current?.fetchImpl === fetchImpl && !signal?.aborted) return current.promise;
  const promise = request(url, options, label).finally(() => {
    if (requests.get(url)?.promise === promise) requests.delete(url);
  });
  requests.set(url, { fetchImpl, promise });
  return promise;
};

const post = async (url, options, label, body) => {
  const data = await request(url, options, label, body);
  pending = new WeakMap();
  return data;
};

const studio = ({ items, tasks, sessions, connection }) => ({
  items: list(items), tasks: list(tasks), sessions: list(sessions),
  connection: connection && typeof connection === 'object' && !Array.isArray(connection) ? connection : null,
});

export const loadStudio = async (sessionId, options) =>
  studio(await read(`/workrally/studio?session=${encodeURIComponent(sessionId || '')}`, options));

export const refreshStudio = async (sessionId, options) =>
  sessionId ? studio(await post('/workrally/studio/refresh', options, '读取失败', { sessionId })) : EMPTY;

export const loadInspiration = async options => list((await read('/workrally/inspiration', options)).items);
export const loadPlaza = async options => list((await read('/workrally/plaza', options)).collections);
export const refreshHostCaches = options => post('/workrally/refresh', options, '刷新失败', {});

const authorize = (action, label) => ({ openInClient, ...options } = {}) =>
  post(`/workrally/account/${action}`, options, label, typeof openInClient === 'boolean' ? { openInClient } : {});
export const loginAccount = authorize('login', '登录发起失败');
export const reloginAccount = authorize('relogin', '切换账号发起失败');

export const loadCanvases = async options => {
  const data = await request(`/workrally/canvases?_t=${Date.now()}`, options);
  const projects = list(data.projects);
  return {
    manager: typeof data.manager === 'string' && data.manager ? data.manager : 'https://workrally.qq.com/toolbox/canvas-manager',
    account: data.account || null,
    quota: data.quota || null,
    groups: list(data.groups),
    projects,
    total: Number(data.total) || projects.length,
  };
};

export const createCanvas = async ({ title = '', ...options } = {}) => {
  const data = await post('/workrally/canvases', options, '新建画布失败', { title });
  if (!data.project?.id || !data.project.url) throw new Error(data.error || '新建画布失败');
  return data.project;
};

export const loadAssets = async ({ page = 1, type = '', canvasId = '', keyword = '', ...options } = {}) => {
  const params = new URLSearchParams({ page: String(page), _t: String(Date.now()) });
  if (type) params.set('type', type);
  if (canvasId) params.set('canvas', canvasId);
  if (keyword) params.set('q', keyword);
  const data = await request(`/workrally/assets?${params}`, options);
  return { assets: list(data.assets), total: Number(data.total) || 0, page: Number(data.page) || page };
};

// 补充信息读取失败可降级，取消请求则直接结束。
const optional = async (url, options) => {
  try { return await request(url, options); }
  catch (error) {
    if (error?.name === 'AbortError' || options?.signal?.aborted) throw error;
    return null;
  }
};

export const loadAssetPrompt = async ({ id = '', canvasId = '', ...options } = {}) => {
  const data = await optional(`/workrally/assets/prompt?${new URLSearchParams({ id, canvas: canvasId })}`, options);
  return typeof data?.prompt === 'string' ? data.prompt : '';
};

// Consume 会从队列取走一条草稿，不能合并。
export const consumePendingDraft = async options => {
  const data = await optional('/workrally/draft/Consume', options);
  return typeof data?.draft?.text === 'string' ? data.draft : null;
};

const skillReader = (path, label) => async (id, options) => {
  const data = await read(`/workrally/${path}?id=${encodeURIComponent(id || '')}`, options, label);
  if (!data.skill?.content) throw new Error(data.error || label);
  return data.skill;
};

export const loadManjuSkill = skillReader('manju-skills', '模板读取失败');
export const loadOpenMotionSkill = skillReader('openmotion/skills', 'OpenMotion 规范读取失败');

export const loadNvzhuang = async (lib = 'real', options) => {
  const data = await read(`/workrally/nvzhuang?lib=${encodeURIComponent(lib)}`, options, '服装图库读取失败');
  if (!Array.isArray(data.items)) throw new Error(data.error || '服装图库读取失败');
  return data;
};

const probe = async (app, rawPort, fallback, key, options) => {
  const num = Number(rawPort);
  const port = Number.isInteger(num) && num >= 1024 && num <= 65526 ? num : fallback;
  return await optional(`/workrally/${app}/status?port=${port}`, options)
    || { online: false, port, [key]: `http://127.0.0.1:${port}/`, reason: '探测失败' };
};

export const probeEasyWritingStatus = (port, options) => probe('easy-writing', port, 6789, 'url', options);

export const probeOpenMotionStatus = async (port, options) => {
  const info = await optional('/openmotion-dsh/status', options);
  if (typeof info?.studioUrl === 'string' && URL.canParse(info.studioUrl)) {
    const url = new URL(info.studioUrl);
    if (url.protocol === 'http:' && url.hostname === '127.0.0.1' && url.port && !url.username && !url.password) {
      if (!url.pathname.endsWith('/')) url.pathname += '/';
      return {
        online: true, port: Number(url.port), studioUrl: url.href,
        ffmpeg: true, ready: true, toolsCount: list(info.tools).length,
      };
    }
  }
  return probe('openmotion', port, 4173, 'studioUrl', options);
};
