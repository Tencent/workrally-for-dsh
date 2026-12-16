/**
 * 灵感：与 WorkRally 开放平台页（/open-api）同一张无极视频模板表（正式环境）。
 * 宿主端读取并缓存，只保留启用的行；媒体只接受 zenvideo CDN 的 https 地址。
 */
import { withUserAgent } from './account.js';

const SOURCE = 'https://api.wuji.qq.com/x/api/wuji_cache/object?appid=grail_zenanimate'
  + '&schemaid=rally_mcp_video_template_prod&schemakey=de90224bfae248c1bed95aa60bd18301&size=total';
const CDN = 'https://zenvideo.gtimg.com';
const TTL_MS = 10 * 60_000;
const TIMEOUT_MS = 10_000;

let cache = null;
let loading = null;

const readText = value => (typeof value === 'string' ? value.trim() : '');

/** 无极 COS 字段可能是完整地址、协议相对地址或 /anime/mcp/demo/... 路径。 */
const readMediaUrl = (value) => {
  if (value && typeof value === 'object') return readMediaUrl(value.url || value.path || value.src);
  const text = readText(value);
  if (!text) return '';
  let href = text;
  if (text.startsWith('//')) href = `https:${text}`;
  else if (!/^https?:\/\//i.test(text)) href = `${CDN}/${text.replace(/^\/+/, '')}`;
  try {
    const url = new URL(href);
    return url.origin === CDN && !url.username && !url.password ? url.href : '';
  } catch {
    return '';
  }
};

const isEnabled = value => value === 1 || value === true || value === '1';

/** 只保留启用且带标题、分类、提示词的行，按创建时间从早到晚。 */
export const parseInspiration = (rows) => {
  if (!Array.isArray(rows)) return [];
  return rows
    .filter(row => row && typeof row === 'object' && isEnabled(row.enable))
    .map(row => ({
      id: readText(row._id),
      title: readText(row.title),
      category: readText(row.category),
      description: readText(row.description),
      prompt: readText(row.prompt),
      images: [readMediaUrl(row.material_image), readMediaUrl(row.material_image_2)].filter(Boolean),
      video: readMediaUrl(row.result_video),
      createdAt: Number(row._ctime) || 0,
    }))
    .filter(item => item.id && item.title && item.category && item.prompt)
    .sort((a, b) => a.createdAt - b.createdAt)
    .map(({ createdAt: _createdAt, ...item }) => item);
};

const fetchInspiration = async (fetchImpl) => {
  const response = await fetchImpl(SOURCE, { headers: withUserAgent(), redirect: 'error', signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!response.ok) throw new Error(`灵感读取失败（${response.status}）`);
  const data = await response.json();
  if (data?.code !== 200) throw new Error('灵感读取失败');
  return parseInspiration(data.data);
};

/**
 * 返回灵感列表；缓存过期后重新读取，读取失败时沿用上一次的结果。
 * @returns {Promise<Array<object>>}
 */
export const listInspiration = async (fetchImpl = fetch) => {
  if (cache && Date.now() - cache.at < TTL_MS) return cache.items;
  loading ??= fetchInspiration(fetchImpl)
    .then((items) => {
      cache = { items, at: Date.now() };
      return items;
    })
    .catch((error) => {
      if (cache) return cache.items;
      throw error;
    })
    .finally(() => { loading = null; });
  return loading;
};

export const resetInspiration = () => {
  cache = null;
  loading = null;
};
