/** 易创（yilujian/easy-writing）本机编辑器探测。 */
export const EASY_WRITING_DEFAULT_PORT = 6789;

export const normalizeEasyWritingPort = (raw) => {
  const num = Number(raw);
  if (!Number.isInteger(num) || num < 1024 || num > 65526) return EASY_WRITING_DEFAULT_PORT;
  return num;
};

/** 仅探测本机 loopback（默认 6789 端口）的易创 Web 写作台，不访问任何外部主机。 */
export const probeEasyWritingLocal = async (rawPort = EASY_WRITING_DEFAULT_PORT, fetchImpl = fetch) => {
  const port = normalizeEasyWritingPort(rawPort);
  const url = `http://127.0.0.1:${port}/`;
  try {
    const response = await fetchImpl(url, { redirect: 'error', signal: AbortSignal.timeout(1200) });
    if (!response?.ok) {
      return { online: false, port, url, reason: `HTTP ${response?.status || 0}` };
    }
    const html = await response.text().catch(() => '');
    const looksLikeEasyWriting = /easy-writing|易创|vite/i.test(html) || html.includes('id="app"');
    if (looksLikeEasyWriting) {
      return { online: true, port, url };
    }
    return { online: false, port, url, reason: '端口已被其他本地服务占用' };
  } catch {
    return { online: false, port, url, reason: '本地易创 Web 服务未启动' };
  }
};
