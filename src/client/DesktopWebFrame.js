import React, { useEffect, useRef, useState } from 'react';

import { hasDesktopBrowser, shouldNavigateInPlace } from './webHome.js';

const DEFAULT_WORKSPACE = 'workrally-web';

/**
 * 在 DeepSeek Harness 桌面端使用官方 `<webview>` 租约桥加载页面，
 * 使目标站点作为第一方顶层文档运行（解决跨域 iframe 下 SameSite=Lax Cookie 无法写入导致切换企业/登录失效的问题）；
 * 在普通浏览器或测试环境自动回退为标准 `<iframe>`。
 */
export const DesktopWebFrame = ({
  url,
  title = 'Web',
  workspace = DEFAULT_WORKSPACE,
  navToken = 0,
  className = '',
  onNavigate,
  onNavState,
  actionsRef,
}) => {
  const useWebview = hasDesktopBrowser();
  const hostRef = useRef(null);
  const webviewRef = useRef(null);
  const readyRef = useRef(false);
  const pendingUrlRef = useRef(url);
  const observedUrlRef = useRef('');
  const lastNavTokenRef = useRef(navToken);
  const titleRef = useRef(title);
  const onNavigateRef = useRef(onNavigate);
  const onNavStateRef = useRef(onNavState);
  const [fallbackIframe, setFallbackIframe] = useState(false);

  titleRef.current = title;
  onNavigateRef.current = onNavigate;
  onNavStateRef.current = onNavState;

  useEffect(() => {
    if (!actionsRef) return undefined;
    actionsRef.current = {
      reload: () => {
        const el = webviewRef.current;
        if (el && readyRef.current) {
          try { el.reload(); } catch { /* ignore */ }
        }
      },
      goBack: () => {
        const el = webviewRef.current;
        if (el && readyRef.current && el.canGoBack?.()) {
          try { el.goBack(); } catch { /* ignore */ }
        }
      },
      goForward: () => {
        const el = webviewRef.current;
        if (el && readyRef.current && el.canGoForward?.()) {
          try { el.goForward(); } catch { /* ignore */ }
        }
      },
      loadURL: (nextUrl) => {
        if (!nextUrl) return;
        pendingUrlRef.current = nextUrl;
        const el = webviewRef.current;
        if (el && readyRef.current) {
          el.loadURL(nextUrl).catch(() => {});
        }
      },
    };
    return () => {
      if (actionsRef.current) actionsRef.current = null;
    };
  }, [actionsRef]);

  useEffect(() => {
    if (!useWebview || fallbackIframe) return undefined;
    const bridge = window.dshDesktop.browser;
    const host = hostRef.current;
    if (!host) return undefined;

    let disposed = false;
    let leaseId = '';
    let element = null;
    let unsubscribeOpen = null;
    const ac = new AbortController();
    const { signal } = ac;

    const emitNavState = () => {
      if (!element || !readyRef.current || disposed) return;
      try {
        onNavStateRef.current?.({
          canGoBack: Boolean(element.canGoBack?.()),
          canGoForward: Boolean(element.canGoForward?.()),
        });
      } catch { /* ignore */ }
    };

    const observeUrl = () => {
      if (!element || !readyRef.current || disposed) return;
      try {
        const current = element.getURL?.() || '';
        if (current && !current.startsWith('about:blank')) {
          observedUrlRef.current = current;
          onNavigateRef.current?.(current);
        }
      } catch { /* ignore */ }
      emitNavState();
    };

    bridge.acquire(workspace)
      .then((reservation) => {
        if (disposed || !reservation?.lease || !reservation?.partition) {
          if (reservation?.lease) bridge.release(reservation.lease).catch(() => {});
          return;
        }
        leaseId = reservation.lease;
        const el = document.createElement('webview');
        el.className = 'wrc-webview';
        el.dataset.sidebarBrowserFrame = 'webview';
        el.setAttribute('name', reservation.lease);
        el.setAttribute('partition', reservation.partition);
        el.setAttribute('allowpopups', '');
        el.setAttribute('aria-label', titleRef.current);
        el.setAttribute('src', `about:blank#${reservation.lease}`);

        if (typeof bridge.onOpenRequested === 'function') {
          unsubscribeOpen = bridge.onOpenRequested(reservation.lease, (nextUrl) => {
            if (disposed || webviewRef.current !== el) return;
            if (shouldNavigateInPlace(nextUrl, observedUrlRef.current || pendingUrlRef.current)) {
              pendingUrlRef.current = nextUrl;
              if (readyRef.current) el.loadURL(nextUrl).catch(() => {});
            } else {
              window.open(nextUrl, '_blank', 'noopener,noreferrer');
            }
          });
        }

        let initialLoaded = false;
        el.addEventListener('dom-ready', () => {
          if (disposed) return;
          readyRef.current = true;
          if (!initialLoaded) {
            initialLoaded = true;
            const target = pendingUrlRef.current;
            if (target) {
              el.loadURL(target).catch(() => {});
            }
          } else {
            observeUrl();
          }
        }, { signal });

        el.addEventListener('did-navigate', observeUrl, { signal });
        el.addEventListener('did-navigate-in-page', (event) => {
          if (event?.isMainFrame !== false) observeUrl();
        }, { signal });
        el.addEventListener('did-stop-loading', emitNavState, { signal });

        element = el;
        webviewRef.current = el;
        host.replaceChildren(el);
      })
      .catch(() => {
        if (!disposed) setFallbackIframe(true);
      });

    return () => {
      disposed = true;
      readyRef.current = false;
      ac.abort();
      unsubscribeOpen?.();
      if (element) {
        element.remove();
        if (webviewRef.current === element) webviewRef.current = null;
      }
      if (leaseId) {
        bridge.release(leaseId).catch(() => {});
      }
    };
  }, [useWebview, fallbackIframe, workspace]);

  useEffect(() => {
    webviewRef.current?.setAttribute?.('aria-label', title);
  }, [title]);

  useEffect(() => {
    const forced = navToken !== lastNavTokenRef.current;
    lastNavTokenRef.current = navToken;
    pendingUrlRef.current = url;
    if (!useWebview || fallbackIframe) return;
    const el = webviewRef.current;
    if (!el || !readyRef.current || !url) return;
    if (!forced && observedUrlRef.current === url) return;
    el.loadURL(url).catch(() => {});
  }, [url, navToken, useWebview, fallbackIframe]);

  if (!useWebview || fallbackIframe) {
    return <iframe key={navToken} className={className} title={title} src={url} />;
  }

  return <div ref={hostRef} className={`wrc-webview-host${className ? ` ${className}` : ''}`} />;
};
