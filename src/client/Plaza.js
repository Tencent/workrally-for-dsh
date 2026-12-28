import { useCallback, useEffect, useMemo, useState } from 'react';
import { loadPlaza } from './store.js';

export const usePlaza = () => {
  const [state, setState] = useState({ collections: [], loading: true, error: '' });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    // 刷新全部时保留当前合集，避免货架先被清空再重填。
    setState(previous => ({ collections: previous.collections, loading: true, error: '' }));
    loadPlaza({ signal: controller.signal })
      .then((collections) => {
        if (controller.signal.aborted) return;
        setState({ collections, loading: false, error: '' });
      })
      .catch((error) => {
        if (error?.name !== 'AbortError') setState(previous => ({ collections: previous.collections, loading: false, error: error?.message || '读取失败' }));
      });
    return () => controller.abort();
  }, [attempt]);
  const refresh = useCallback(() => setAttempt(count => count + 1), []);
  return useMemo(() => ({ ...state, retry: refresh, refresh }), [state, refresh]);
};
