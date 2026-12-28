import { withUserAgent } from './account.js';

const hosts = new Set(['workrally.qq.com', 'cdn.workrally.qq.com', 'zenvideo-pro.gtimg.com', 'zenvideo.gtimg.com']);
export const isMediaUrl = value => {
  const url = typeof value === 'string' && URL.parse(value);
  return Boolean(url && url.protocol === 'https:' && hosts.has(url.hostname) && !url.username && !url.password && !url.port);
};

export const firstId = (...ids) => String(ids.find(id => (typeof id === 'string' && id) || Number.isFinite(id)) ?? '');

// 子节点有自己的 ID 时重新判断归属，不能继承上层素材的匹配结果。
export function assetUrl(payloads, assetId, accepts = isMediaUrl) {
  const want = firstId(assetId);
  const visit = (node, matched, depth) => {
    if (!node || typeof node !== 'object' || depth > 12) return '';
    const id = firstId(node.asset_id, node.assetId, node.id);
    const current = id ? id === want : matched;
    if (current || !want) {
      const bag = node.asset_details || node;
      const found = [bag.download_url, bag.downloadUrl, bag.url, bag.cdn_url, bag.asset_url].find(accepts);
      if (found) return found;
    }
    for (const [key, value] of Object.entries(node)) {
      if (key === 'asset_details' || !value || typeof value !== 'object') continue;
      const found = visit(value, current, depth + 1);
      if (found) return found;
    }
    return '';
  };
  for (const entry of Array.isArray(payloads) ? payloads : []) {
    const found = visit(entry, false, 0);
    if (found) return found;
  }
  return '';
}

export async function followMedia(url, fetchImpl, signal) {
  for (let hop = 0; ; hop++) {
    signal?.throwIfAborted();
    if (!isMediaUrl(url)) throw Object.assign(new Error('下载或重定向地址不在允许范围内'), { status: 400 });
    const response = await fetchImpl(url, { headers: withUserAgent(), redirect: 'manual', signal });
    if (![301, 302, 303, 307, 308].includes(response.status)) return { url, response };
    const location = response.headers.get('location');
    await response.body?.cancel();
    if (!location || hop === 4) throw new Error('下载重定向次数过多');
    url = new URL(location, url).href;
  }
}

// 只在拼接最终 Buffer 时复制一次。即使没有 Content-Length 也执行字节上限。
export async function readMedia(response, limit) {
  if (!response?.ok || !response.body?.getReader) {
    await response?.body?.cancel?.();
    throw new Error('媒体下载失败');
  }
  const reader = response.body.getReader();
  const chunks = [];
  let size = 0;
  const check = n => {
    if (n > limit) throw Object.assign(new Error(`媒体文件超过 ${limit / 1024 / 1024} MB`), { status: 413 });
  };
  try {
    check(Number(response.headers.get('content-length')));
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      check(size);
      chunks.push(value);
    }
    return Buffer.concat(chunks, size);
  } finally {
    await reader.cancel().catch(() => {});
  }
}
