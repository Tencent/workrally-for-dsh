// React effect 的清理函数同时取消请求和回调，兼容不支持取消的宿主。
export const loadUntilCleanup = (load, key, accept, fail) => {
  const ac = new AbortController();
  load(key, { signal: ac.signal })
    .then(value => { if (!ac.signal.aborted) accept(value); })
    .catch(error => { if (!ac.signal.aborted) fail(error); });
  return () => ac.abort();
};

export const normalizePort = (raw, fallback) => {
  const port = Number(raw);
  return Number.isInteger(port) && port >= 1024 && port <= 65526 ? port : fallback;
};

export const localUrl = (value, port) => {
  if (value) {
    try {
      const url = new URL(value);
      if (url.protocol === 'http:' && url.hostname === '127.0.0.1' && !url.username && !url.password) return url.href;
    } catch { /* 回落到本地端口 */ }
  }
  return `http://127.0.0.1:${port}/`;
};
