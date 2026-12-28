/** 把一句文字解析成 WorkRally 官网里的一个页面。只接受 workrally.qq.com。 */

export const WEB_HOME = 'https://workrally.qq.com/';

export const WEB_PAGES = [
  { id: 'home', label: '首页', labelEn: 'Home', keys: ['首页', '主页', 'home', 'homepage'], path: '/' },
  { id: 'project', label: '项目', labelEn: 'Projects', keys: ['项目', '项目管理', '项目页', 'project', 'projects'], path: '/project' },
  { id: 'cloud', label: '资产库', labelEn: 'Assets', keys: ['资产库', '资产', '云资产', 'cloud'], path: '/cloud' },
  { id: 'resources', label: '我的媒资', labelEn: 'My Media', keys: ['我的媒资', '媒资', 'resources'], path: '/resources' },
  { id: 'shot', label: '场次', labelEn: 'Shots', keys: ['场次', '场次管理', 'shot', 'shots'], path: '/shot' },
  { id: 'canvas', label: '画布管理', labelEn: 'Canvases', keys: ['画布管理', '画布工程', '无限画布管理', 'canvas-manager', 'canvas manager'], path: '/toolbox/canvas-manager' },
  { id: 'api', label: '开放接口', labelEn: 'API', keys: ['开放接口', '接口配置', '龙虾', 'open-api', 'openapi'], path: '/open-api' },
];

const LEAD = /^(?:请)?(?:帮我)?(?:打开|进入|前往|去|跳到|跳转|转到|open|go to|goto)\s*/i;

export const safeWorkrallyUrl = (value) => {
  try {
    const url = new URL(String(value || '').trim());
    if (url.protocol !== 'https:' || url.hostname !== 'workrally.qq.com' || url.port || url.username || url.password) return '';
    return url.toString();
  } catch {
    return '';
  }
};

const pageUrl = (path) => safeWorkrallyUrl(path === '/' ? WEB_HOME : `https://workrally.qq.com${path}`);

const labelForPath = (pathname) => {
  const path = pathname.replace(/\/$/, '') || '/';
  const page = WEB_PAGES.find(item => item.path === path);
  if (page) return page.label;
  if (path.startsWith('/toolbox/canvas/')) return '画布';
  if (path.startsWith('/cloud/')) return '资产库';
  return 'WorkRally';
};

const matchCanvas = (query, canvases) => {
  const q = String(query || '').trim().toLowerCase();
  if (q.length < 2) return null;
  const rows = Array.isArray(canvases) ? canvases : [];
  const exact = rows.find(row => String(row?.title || '').toLowerCase() === q || String(row?.id || '').toLowerCase() === q);
  const hit = exact || rows.find(row => String(row?.title || '').toLowerCase().includes(q));
  if (!hit) return null;
  const url = safeWorkrallyUrl(hit.url) || (hit.id ? pageUrl(`/toolbox/canvas/${encodeURIComponent(hit.id)}`) : '');
  return url ? { url, label: String(hit.title || '画布') } : null;
};

/** @returns {{ url: string, label: string } | null} */
export const resolveWebCommand = (text, canvases = []) => {
  const raw = String(text || '').trim();
  if (!raw) return null;
  const direct = safeWorkrallyUrl(raw);
  if (direct) {
    const path = new URL(direct).pathname;
    return { url: direct, label: labelForPath(path) };
  }
  let rest = raw.replace(LEAD, '').trim();
  if (!rest) return null;
  if (rest.startsWith('/')) {
    const url = pageUrl(rest.split(/[?#]/)[0]);
    if (!url) return null;
    return { url, label: labelForPath(new URL(url).pathname) };
  }
  const canvasCmd = rest.match(/^(?:无限)?画布(?:工程)?\s+(.+)$/i);
  if (canvasCmd) return matchCanvas(canvasCmd[1], canvases);
  const folded = rest.toLowerCase();
  const page = WEB_PAGES.find(item => item.keys.some(key => folded === key.toLowerCase()));
  if (page) return { url: pageUrl(page.path), label: page.label };
  return matchCanvas(rest, canvases);
};

export const hasDesktopBrowser = (win = typeof window !== 'undefined' ? window : null) => {
  const browser = win?.dshDesktop?.browser;
  return Boolean(browser && typeof browser.acquire === 'function' && typeof browser.release === 'function');
};

/** 仅允许在用户浏览器新标签页打开 workrally.qq.com 的 HTTPS 授权链接。 */
export const openAuthorizeUrl = (value, win = typeof window !== 'undefined' ? window : null) => {
  const url = safeWorkrallyUrl(value);
  if (!url || typeof win?.open !== 'function') return false;
  try {
    return Boolean(win.open(url, '_blank', 'noopener,noreferrer'));
  } catch {
    return false;
  }
};

const AUTH_HOSTS = new Set([
  'open.weixin.qq.com',
  'login.work.weixin.qq.com',
  'work.weixin.qq.com',
  'graph.qq.com',
  'passport.qq.com',
  'ssl.ptlogin2.qq.com',
  'xui.ptlogin2.qq.com',
]);

export const shouldNavigateInPlace = (nextUrl, currentUrl = '') => {
  try {
    const next = new URL(nextUrl);
    if (next.protocol !== 'https:' && next.protocol !== 'http:') return false;
    if (next.hostname === 'workrally.qq.com' || next.hostname.endsWith('.workrally.qq.com')) return true;
    if (AUTH_HOSTS.has(next.hostname)) return true;
    if (currentUrl) {
      const cur = new URL(currentUrl);
      if (next.origin === cur.origin) return true;
    }
    return false;
  } catch {
    return false;
  }
};
