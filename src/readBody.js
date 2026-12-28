/** 限制缓存字节数。超限后继续丢弃数据，给调用方机会发送 413 响应。 */
export const readBody = (req, limit = 4096, message = '内容过长') => new Promise((resolve, reject) => {
  const chunks = [];
  let size = 0;
  const fail = (status, text) => reject(Object.assign(new Error(text), { status }));
  req.on('data', chunk => {
    if (size > limit) return;
    const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += bytes.length;
    if (size > limit) fail(413, message);
    else chunks.push(bytes);
  });
  req.on('end', () => {
    if (size > limit) return;
    try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); }
    catch { fail(400, '请求不是 JSON'); }
  });
  req.on('aborted', () => fail(400, '请求已中断'));
  req.on('error', reject);
});
