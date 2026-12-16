/**
 * 模版库：与 WorkRally 首页「作品广场 / 模板合集」同一张无极表（正式环境），
 * 解析出每个合集的模板列表与可直接推入对话输入框的提示词。
 */
import { withUserAgent } from './account.js';

const COLLECTION_SOURCE = 'https://api.wuji.qq.com/x/api/wuji_cache/object?appid=grail_zenanimate'
  + '&schemaid=template_collection_prod&schemakey=ba178851cc6142d590308199c6de395a&size=total';
const ALLOWED_ORIGINS = new Set(['https://zenvideo.gtimg.com', 'https://zenvideo-pro.gtimg.com']);
const TTL_MS = 10 * 60_000;
const TIMEOUT_MS = 10_000;

let cache = null;
let loading = null;

const readText = value => (typeof value === 'string' ? value.trim() : '');

const parseJson = (value) => {
  if (!value) return null;
  if (typeof value === 'object') return value;
  if (typeof value === 'string' && value.trim()) {
    try { return JSON.parse(value); } catch { return null; }
  }
  return null;
};

const readMediaUrl = (value) => {
  if (value && typeof value === 'object') return readMediaUrl(value.url || value.path || value.src);
  const text = readText(value);
  if (!text) return '';
  let href = text;
  if (text.startsWith('//')) href = `https:${text}`;
  else if (!/^https?:\/\//i.test(text)) href = `https://zenvideo.gtimg.com/${text.replace(/^\/+/, '')}`;
  try {
    const url = new URL(href);
    return ALLOWED_ORIGINS.has(url.origin) && !url.username && !url.password ? url.href : '';
  } catch {
    return '';
  }
};

const buildPrompt = (item, collectionTitle) => {
  const title = readText(item.title);
  const desc = readText(item.description);
  if (item.type === 'code2video') {
    const prefill = parseJson(item.input_prefill) || {};
    const promptObj = prefill.prompt;
    const promptText = readText(typeof promptObj === 'object' ? promptObj?.text : promptObj)
      || readText(item.prompt)
      || desc;
    const meta = [];
    const duration = prefill.duration || item.duration;
    const aspect = readText(prefill.aspect_ratio || item.aspect_ratio);
    if (duration) meta.push(`时长 ${duration}s`);
    if (aspect) meta.push(`画幅 ${aspect}`);
    const head = `请使用 WorkRally 代码搓片生成：${title}${meta.length ? `（${meta.join(' · ')}）` : ''}`;
    return [head, promptText].filter(Boolean).join('\n\n');
  }
  const ref = parseJson(item.reference_materials);
  const materials = Array.isArray(ref?.materials) ? ref.materials : [];
  const parts = [];
  for (const m of materials) {
    if (!m || typeof m !== 'object') continue;
    const text = readText(m.text);
    if (text && text !== '即可获取同款提示词') parts.push(text);
  }
  const category = readText(item.category);
  if (collectionTitle === 'BGM 精选' || category === 'BGM') {
    const body = parts.join('\n\n') || desc;
    return [ `请使用 WorkRally 生成音乐：${title}`, body ].filter(Boolean).join('\n\n');
  }
  if (collectionTitle === '角色库精选' || category === '角色') {
    const cover = readMediaUrl(item.cover_url);
    return [
      `请使用 WorkRally 生成角色设定图：${title}`,
      desc,
      cover ? `参考图：${cover}` : '',
    ].filter(Boolean).join('\n\n');
  }
  if (parts.length) return `请使用 WorkRally 按「${title}」模板生成：\n\n${parts.join('\n\n')}`;
  if (desc) return `请使用 WorkRally 按「${title}」模板生成：\n\n${desc}`;
  return `请使用 WorkRally 生成：${title}`;
};

export const parseCollections = (rows) => {
  if (!Array.isArray(rows)) return [];
  const out = [];
  for (const raw of rows) {
    if (!raw || typeof raw !== 'object') continue;
    const id = readText(raw.id || raw._id);
    const title = readText(raw.title);
    // This collection is intentionally excluded from the DSH plugin.
    if (id === '3zsszfod4t' || title === '代码搓片') continue;
    const desc = readText(raw.desc);
    const rawItems = parseJson(raw.items);
    const list = Array.isArray(rawItems) ? rawItems : [];
    if (!id || !title || !list.length) continue;
    const items = [];
    list.forEach((entry, index) => {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return;
      const itemTitle = readText(entry.title);
      if (!itemTitle) return;
      const itemId = readText(entry.template_id || entry.id || entry.style) || `${id}-${index}`;
      const cover = readMediaUrl(entry.cover_url);
      const video = readMediaUrl(entry.video_url);
      const itemDesc = readText(entry.description);
      const category = readText(entry.category) || (entry.type === 'code2video' ? '代码搓片' : title);
      items.push({
        id: itemId,
        title: itemTitle,
        category,
        description: itemDesc,
        cover,
        video,
        prompt: buildPrompt(entry, title),
      });
    });
    if (!items.length) continue;
    out.push({
      id,
      title,
      desc,
      count: items.length,
      covers: items.map(item => item.cover).filter(Boolean).slice(0, 3),
      items,
    });
  }
  return out;
};

const fetchCollections = async (fetchImpl) => {
  const response = await fetchImpl(COLLECTION_SOURCE, { headers: withUserAgent(), redirect: 'error', signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!response.ok) throw new Error(`模版库读取失败（${response.status}）`);
  const data = await response.json();
  if (data?.code !== 200) throw new Error('模版库读取失败');
  return parseCollections(data.data);
};

export const listCollections = async (fetchImpl = fetch) => {
  if (cache && Date.now() - cache.at < TTL_MS) return cache.collections;
  loading ??= fetchCollections(fetchImpl)
    .then((collections) => {
      cache = { collections, at: Date.now() };
      return collections;
    })
    .catch((error) => {
      if (cache) return cache.collections;
      throw error;
    })
    .finally(() => { loading = null; });
  return loading;
};

export const resetCollections = () => {
  cache = null;
  loading = null;
};
