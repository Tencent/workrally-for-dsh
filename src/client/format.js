/** 工作台的纯展示逻辑：状态文案、参数摘要、参考素材解析。无 DOM、无网络。 */

const KIND_LABEL = { image: '图片', video: '视频', audio: '音频', '3d': '3D' };
const STATUS_LABEL = {
  submitted: '已提交',
  queued: '排队中',
  running: '生成中',
  success: '已完成',
  failed: '失败',
  cancelled: '已取消',
  unknown: '状态未知',
};
const STATUS_DOT = {
  submitted: 'ongoing',
  queued: 'ongoing',
  running: 'ongoing',
  success: 'done',
  failed: 'error',
  cancelled: 'idle',
  unknown: 'warning',
};
const PARAM_LABEL = [
  ['model', '模型'],
  ['aspect_ratio', '画幅'],
  ['resolution', '分辨率'],
  ['duration', '时长'],
  ['mode', '模式'],
  ['quality', '质量'],
  ['count', '数量'],
];
const IN_FLIGHT = new Set(['submitted', 'queued', 'running']);

export const kindLabel = type => KIND_LABEL[type] || '素材';
export const statusLabel = status => STATUS_LABEL[status] || STATUS_LABEL.unknown;
export const statusDot = status => STATUS_DOT[status] || 'warning';
export const isInFlight = task => IN_FLIGHT.has(task?.status);
/** 需要工作台关注的任务：未结束，或结束但没有成果可看（失败、取消、未知）。 */
export const needsAttention = task => Boolean(task) && (task.status !== 'success' || !(task.assets || []).length);

/** 进度只在有明确数值时显示，不编造百分比。 */
export const progressOf = (task) => {
  if (!isInFlight(task)) return null;
  const value = Number(task.progress);
  return Number.isFinite(value) && value > 0 && value <= 100 ? Math.round(value) : null;
};

export const timeLabel = (value, now = Date.now()) => {
  const time = Date.parse(value);
  if (!Number.isFinite(time)) return '';
  const seconds = Math.max(0, Math.round((now - time) / 1000));
  if (seconds < 45) return '刚刚';
  if (seconds < 3600) return `${Math.round(seconds / 60)} 分钟前`;
  const date = new Date(time);
  const pad = number => String(number).padStart(2, '0');
  const clock = `${pad(date.getHours())}:${pad(date.getMinutes())}`;
  const today = new Date(now);
  if (date.toDateString() === today.toDateString()) return `今天 ${clock}`;
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${clock}`;
};

const plain = value => (typeof value === 'string' || typeof value === 'number') && String(value).trim() !== '';

/** 只展示用户看得懂的生成参数，其余原样参数不外露。 */
export const paramRows = (item) => {
  const params = item?.params && typeof item.params === 'object' ? item.params : {};
  const rows = [];
  for (const [key, label] of PARAM_LABEL) {
    const value = key === 'model' ? item.model || params.model || params.provider : params[key];
    if (plain(value)) rows.push({ key, label, value: String(value) });
  }
  return rows;
};

const sourceUrl = source => (typeof source === 'string' ? source : source?.url || source?.asset_url || '');
const sourceAsset = source => String(typeof source === 'string' ? source
  : source?.asset_id ?? source?.assetId ?? source?.id ?? '');
const sameSession = (item, other) => other && item.id !== other.id
  && (!item.sessionId || !other.sessionId || item.sessionId === other.sessionId);

/**
 * 解析成果的参考素材：能在本会话找到的就带上对应成果，找不到的保留 URL 做缩略图。
 * @returns {{key:string, url:string, src:string, mediaType:string, itemId:string}[]}
 */
export const resolveSources = (item, items) => {
  const rows = [];
  if (!Array.isArray(item?.sources) || !item.sources.length) return rows;
  const byUrl = new Map();
  const byId = new Map();
  for (const other of items || []) {
    if (!sameSession(item, other)) continue;
    if (other.url && !byUrl.has(other.url)) byUrl.set(other.url, other);
    const id = String(other.assetId ?? '');
    if (id && !byId.has(id)) byId.set(id, other);
  }
  item.sources.forEach((source, index) => {
    const url = sourceUrl(source);
    const match = byId.get(sourceAsset(source)) || byUrl.get(url);
    if (match) {
      rows.push({ key: `${match.id}:${index}`, url: match.url, src: match.src || match.url, mediaType: match.mediaType, itemId: match.id });
    } else if (typeof url === 'string' && /^(?:https?:\/\/|\/workrally\/|data:(?:image|video)\/|blob:)/i.test(url)) {
      rows.push({ key: `${url}:${index}`, url, src: url, mediaType: /\.(mp4|webm|mov)(\?|$)/i.test(url) ? 'video' : 'image', itemId: '' });
    }
  });
  return rows;
};

/**
 * 解析以当前成果作为上游参考的所有衍生结果（下游血缘链），按生成时间正序排列。
 * @returns {{key:string, url:string, src:string, mediaType:string, itemId:string, prompt:string}[]}
 */
export const resolveDerived = (item, items) => {
  if (!item?.id) return [];
  const rows = [];
  for (const other of (items || [])) {
    if (!sameSession(item, other)) continue;
    const refs = Array.isArray(other.sources) ? other.sources : [];
    const linked = refs.some(source => (item.url && sourceUrl(source) === item.url)
      || (item.assetId != null && item.assetId !== '' && sourceAsset(source) === String(item.assetId)));
    if (!linked) continue;
    rows.push({
      key: other.id,
      url: other.url || '',
      src: other.src || other.url || '',
      mediaType: other.mediaType || 'image',
      itemId: other.id,
      prompt: other.prompt || '',
      at: Date.parse(other.at || '') || 0,
    });
  }
  rows.sort((a, b) => a.at - b.at);
  return rows.map(({ at: _at, ...rest }) => rest);
};

/** 「基于这条继续改」的草稿文字：只填入输入框，由用户决定是否发送。 */
export const revisionDraft = (item) => {
  const kind = kindLabel(item?.mediaType);
  const lines = [`基于刚才生成的这个${kind}继续修改。`];
  if (item?.prompt) lines.push('', `原提示词：${item.prompt}`);
  if (item?.mediaType !== 'image') lines.push('', `素材：${item.url}`);
  lines.push('', '修改要求：');
  return lines.join('\n');
};

const PROMPT_LEAD = '请使用 WorkRally 按以下提示词生成视频：';

/** 灵感提示词正文：去掉模板表里统一的引导句。 */
export const promptBody = (prompt = '') => (prompt.startsWith(PROMPT_LEAD) ? prompt.slice(PROMPT_LEAD.length).trim() : prompt);

/** 「去生成」的草稿：与开放平台页「复制 prompt」同一格式，标题、参考素材链接、提示词正文。 */
export const ideaDraft = (item) => {
  const references = item.images.length
    ? `Reference media:\n${item.images.map((url, index) => `- [Reference ${index + 1}](${url})`).join('\n')}`
    : '';
  return [`请用 WorkRally 生成：${item.title}`, references, promptBody(item.prompt)].filter(Boolean).join('\n\n');
};

export const filterOptions = (items) => {
  const kinds = [...new Set((items || []).map(item => item.mediaType))];
  return kinds.length > 1 ? ['all', ...kinds] : [];
};
