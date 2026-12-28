import { useCallback, useEffect, useRef, useState } from 'react';
import { emptyStudio, loadStudio, refreshHostCaches, refreshStudio } from './store.js';

const POLL_MS = 4000;
const blank = { studio: emptyStudio(), error: '', busy: '' };

// 每个会话只允许一个快照请求。手动刷新抢占轮询，切换会话后旧请求失效。
export function useStudio(sid) {
  const [state, setState] = useState(blank);
  const active = useRef(null);
  const read = useCallback(async (mode = '') => {
    if (active.current && (!mode || active.current.mode)) return false;
    active.current?.abort();
    const controller = new AbortController();
    const { signal } = controller;
    active.current = { mode, abort: () => controller.abort() };
    if (mode) setState(prev => ({ ...prev, busy: mode, error: '' }));
    let error = '';
    try {
      if (mode === 'all') {
        try { await refreshHostCaches({ signal }); }
        catch (err) {
          // 兼容尚未提供缓存刷新路由的宿主。
          if (![404, 405].includes(err.status)) error = err.message || '刷新失败';
        }
      }
      if (signal.aborted) return false;
      const load = mode && sid ? refreshStudio : loadStudio;
      const studio = await load(sid, { signal });
      if (signal.aborted) return false;
      setState({ sid, studio, error, busy: '' });
      return { studio, error };
    } catch (err) {
      if (signal.aborted) return false;
      error ||= err?.message || '读取失败';
      setState(prev => ({ ...prev, sid, busy: '', error }));
      return { error };
    } finally {
      if (!signal.aborted) active.current = null;
    }
  }, [sid]);

  const cancel = useCallback(() => {
    active.current?.abort();
    active.current = null;
  }, []);
  useEffect(() => {
    setState(blank);
    read();
    const timer = window.setInterval(() => { if (!document.hidden) read(); }, POLL_MS);
    return () => {
      cancel();
      window.clearInterval(timer);
    };
  }, [cancel, read]);
  const applyConnection = useCallback(connection => {
    cancel();
    setState(prev => ({ ...prev, sid, busy: '', studio: { ...prev.studio, connection } }));
  }, [cancel, sid]);
  return { ...(state.sid === sid ? state : blank), read, applyConnection };
}
