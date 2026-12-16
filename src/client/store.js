/** 与宿主端 /workrally 的通信。GET 只读本地台账；POST refresh 只查询已记录任务；login 只发起浏览器授权。 */

const EMPTY = Object.freeze({ items: [], tasks: [], sessions: [], connection: null });

const parse = async (response) => {
  if (!response?.ok) throw new Error(response?.status === 401 || response?.status === 403 ? '宿主拒绝了请求' : `读取失败（${response?.status || '网络'}）`);
  const data = await response.json();
  return {
    items: Array.isArray(data?.items) ? data.items : [],
    tasks: Array.isArray(data?.tasks) ? data.tasks : [],
    sessions: Array.isArray(data?.sessions) ? data.sessions : [],
    connection: data?.connection && typeof data.connection === 'object' ? data.connection : null,
  };
};

export const emptyStudio = () => EMPTY;

/** 未打开对话时也读取一次，以便展示 WorkRally 登录状态。 */
export const loadStudio = async (sessionId, { fetchImpl = fetch, signal } = {}) => parse(
  await fetchImpl(`/workrally/studio?session=${encodeURIComponent(sessionId || '')}`, { signal }),
);

/** 灵感模板：宿主端读取并缓存，这里只取列表。 */
export const loadInspiration = async ({ fetchImpl = fetch, signal } = {}) => {
  const response = await fetchImpl('/workrally/inspiration', { signal });
  const data = await response.json().catch(() => null);
  if (!response?.ok) throw new Error(data?.error || `读取失败（${response?.status || '网络'}）`);
  return Array.isArray(data?.items) ? data.items : [];
};

/** 首页模版库合集：宿主端读取并缓存，每个合集自带模板列表与提示词。 */
export const loadPlaza = async ({ fetchImpl = fetch, signal } = {}) => {
  const response = await fetchImpl('/workrally/plaza', { signal });
  const data = await response.json().catch(() => null);
  if (!response?.ok) throw new Error(data?.error || `读取失败（${response?.status || '网络'}）`);
  return Array.isArray(data?.collections) ? data.collections : [];
};

/** 实时拉取当前登录账号的身份、项目分组、积分额度与最新无限画布项目列表。 */
export const loadCanvases = async ({ fetchImpl = fetch, signal } = {}) => {
  const response = await fetchImpl(`/workrally/canvases?_t=${Date.now()}`, { signal });
  const data = await response.json().catch(() => null);
  if (!response?.ok) throw new Error(data?.error || `读取失败（${response?.status || '网络'}）`);
  return {
    manager: typeof data?.manager === 'string' && data.manager ? data.manager : 'https://workrally.qq.com/toolbox/canvas-manager',
    account: data?.account || null,
    quota: data?.quota || null,
    groups: Array.isArray(data?.groups) ? data.groups : [],
    projects: Array.isArray(data?.projects) ? data.projects : [],
    total: Number(data?.total) || (Array.isArray(data?.projects) ? data.projects.length : 0),
  };
};

/** 新建一块无限画布。返回的 project.url 只用于在创作台内打开。 */
export const createCanvas = async ({ title = '', fetchImpl = fetch } = {}) => {
  const response = await fetchImpl('/workrally/canvases', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ title }),
  });
  const data = await response.json().catch(() => null);
  if (!response?.ok || !data?.project?.id || !data?.project?.url) {
    throw new Error(data?.error || `新建画布失败（${response?.status || '网络'}）`);
  }
  return data.project;
};

/** 当前账号在无限画布里生成的媒资。canvasId 为空时跨全部画布。 */
export const loadAssets = async ({ page = 1, type = '', canvasId = '', keyword = '', fetchImpl = fetch, signal } = {}) => {
  const params = new URLSearchParams({ page: String(page), _t: String(Date.now()) });
  if (type) params.set('type', type);
  if (canvasId) params.set('canvas', canvasId);
  if (keyword) params.set('q', keyword);
  const response = await fetchImpl(`/workrally/assets?${params}`, { signal });
  const data = await response.json().catch(() => null);
  if (!response?.ok) throw new Error(data?.error || `读取失败（${response?.status || '网络'}）`);
  return {
    assets: Array.isArray(data?.assets) ? data.assets : [],
    total: Number(data?.total) || 0,
    page: Number(data?.page) || page,
  };
};

/** 详情里补读提示词。读不到时返回空字符串，不打断已经打开的图片。 */
export const loadAssetPrompt = async ({ id = '', canvasId = '', fetchImpl = fetch, signal } = {}) => {
  const params = new URLSearchParams({ id, canvas: canvasId });
  const response = await fetchImpl(`/workrally/assets/prompt?${params}`, { signal });
  const data = await response.json().catch(() => null);
  return typeof data?.prompt === 'string' ? data.prompt : '';
};

/** 让宿主丢掉模板/灵感缓存，随后各视图重新读取；不触发任何生成。 */
export const refreshHostCaches = async ({ fetchImpl = fetch } = {}) => {
  const response = await fetchImpl('/workrally/refresh', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: '{}',
  });
  if (!response?.ok) {
    const error = new Error(`刷新失败（${response?.status || '网络'}）`);
    error.status = response?.status || 0;
    throw error;
  }
  return response.json().catch(() => ({}));
};

export const reloginAccount = async ({ openInClient, fetchImpl = fetch } = {}) => {
  const payload = typeof openInClient === 'boolean' ? { openInClient } : {};
  const response = await fetchImpl('/workrally/account/relogin', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!response?.ok) throw new Error(response?.status === 503 ? 'DSH 凭据服务尚未就绪' : `切换账号发起失败（${response?.status || '网络'}）`);
  return response.json();
};

export const consumePendingDraft = async ({ fetchImpl = fetch } = {}) => {
  const response = await fetchImpl('/workrally/draft/Consume');
  if (!response?.ok) return null;
  const data = await response.json().catch(() => null);
  return data?.draft && typeof data.draft.text === 'string' ? data.draft : null;
};

export const loginAccount = async ({ openInClient, fetchImpl = fetch } = {}) => {
  const payload = typeof openInClient === 'boolean' ? { openInClient } : {};
  const response = await fetchImpl('/workrally/account/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!response?.ok) throw new Error(response?.status === 503 ? 'DSH 凭据服务尚未就绪' : `登录发起失败（${response?.status || '网络'}）`);
  return response.json();
};

export const refreshStudio = async (sessionId, { fetchImpl = fetch, signal } = {}) => {
  if (!sessionId) return EMPTY;
  return parse(await fetchImpl('/workrally/studio/refresh', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ sessionId }),
    signal,
  }));
};

export const loadManjuSkill = async (id, { fetchImpl = fetch, signal } = {}) => {
  const response = await fetchImpl(`/workrally/manju-skills?id=${encodeURIComponent(id || '')}`, { signal });
  const data = await response.json().catch(() => null);
  if (!response?.ok || !data?.skill?.content) {
    throw new Error(data?.error || `模板读取失败（${response?.status || '网络'}）`);
  }
  return data.skill;
};

export const loadNvzhuang = async (lib = 'real', { fetchImpl = fetch, signal } = {}) => {
  const response = await fetchImpl(`/workrally/nvzhuang?lib=${encodeURIComponent(lib)}`, { signal });
  const data = await response.json().catch(() => null);
  if (!response?.ok || !Array.isArray(data?.items)) {
    throw new Error(data?.error || `服装图库读取失败（${response?.status || '网络'}）`);
  }
  return data;
};

export const probeOpenMotionStatus = async (port = 4173, { fetchImpl = fetch, signal } = {}) => {
  try {
    const pluginRes = await fetchImpl('/openmotion-dsh/status', { signal });
    if (pluginRes?.ok) {
      const info = await pluginRes.json().catch(() => null);
      if (typeof info?.studioUrl === 'string' && info.studioUrl.startsWith('http://127.0.0.1:')) {
        const parsed = new URL(info.studioUrl);
        return {
          online: true,
          port: Number(parsed.port) || Number(port) || 4173,
          studioUrl: info.studioUrl.endsWith('/') ? info.studioUrl : `${info.studioUrl}/`,
          ffmpeg: true,
          ready: true,
          toolsCount: Array.isArray(info.tools) ? info.tools.length : 0,
        };
      }
    }
  } catch { /* 未装 openmotion-dsh 插件时回落本机端口探测 */ }
  const response = await fetchImpl(`/workrally/openmotion/status?port=${encodeURIComponent(String(port))}`, { signal });
  const data = await response.json().catch(() => null);
  if (!response?.ok || !data) {
    return { online: false, port: Number(port) || 4173, studioUrl: `http://127.0.0.1:${Number(port) || 4173}/`, reason: '探测失败' };
  }
  return data;
};

export const loadOpenMotionSkill = async (id, { fetchImpl = fetch, signal } = {}) => {
  const response = await fetchImpl(`/workrally/openmotion/skills?id=${encodeURIComponent(id || '')}`, { signal });
  const data = await response.json().catch(() => null);
  if (!response?.ok || !data?.skill?.content) {
    throw new Error(data?.error || `OpenMotion 规范读取失败（${response?.status || '网络'}）`);
  }
  return data.skill;
};

export const probeEasyWritingStatus = async (port = 6789, { fetchImpl = fetch, signal } = {}) => {
  const response = await fetchImpl(`/workrally/easy-writing/status?port=${encodeURIComponent(String(port))}`, { signal });
  const data = await response.json().catch(() => null);
  if (!response?.ok || !data) {
    return { online: false, port: Number(port) || 6789, url: `http://127.0.0.1:${Number(port) || 6789}/`, reason: '探测失败' };
  }
  return data;
};
