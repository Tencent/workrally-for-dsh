import { withUserAgent } from './account.js';

export const readText = value => typeof value === 'string' ? value.trim() : '';

const CDN = 'https://zenvideo.gtimg.com';
export const mediaReader = (...extraOrigins) => {
  const allowed = new Set([CDN, ...extraOrigins]);
  return function read(value) {
    if (value && typeof value === 'object') return read(value.url || value.path || value.src);
    const text = readText(value);
    if (!text) return '';
    try {
      const href = text.startsWith('//') ? 'https:' + text
        : /^https?:\/\//i.test(text) ? text : CDN + '/' + text.replace(/^\/+/, '');
      const url = new URL(href);
      return allowed.has(url.origin) && !url.username && !url.password ? url.href : '';
    } catch {
      return '';
    }
  };
};

// 每代缓存独立持有进行中的请求。刷新后，旧响应只交给原调用方。
export function cachedRead(load, ttl = 600_000) {
  let state = {};
  const read = async (...args) => {
    const slot = state;
    if (Date.now() < slot.expires) return slot.data;
    slot.pending ??= load(...args).then(data => {
      slot.data = data;
      slot.expires = Date.now() + ttl;
      return data;
    }).catch(error => {
      if (slot.data !== undefined) return slot.data;
      throw error;
    }).finally(() => { slot.pending = null; });
    return slot.pending;
  };
  return { read, reset: () => { state = {}; } };
}

export const templateFeed = (source, label, parse) => cachedRead(async (fetchImpl = fetch) => {
  const response = await fetchImpl(source, {
    headers: withUserAgent(), redirect: 'error', signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`${label}读取失败（${response.status}）`);
  const data = await response.json();
  if (data?.code !== 200 || !Array.isArray(data.data)) throw new Error(`${label}读取失败`);
  return parse(data.data);
});
