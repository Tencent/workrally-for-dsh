export const readStorage = (key, fallback = '') => {
  try { return window.localStorage.getItem(key) ?? fallback; } catch { return fallback; }
};
export const writeStorage = (key, val) => {
  try { window.localStorage.setItem(key, val); } catch { /* ignore */ }
};
