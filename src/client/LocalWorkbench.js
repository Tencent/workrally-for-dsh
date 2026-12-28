import React, { useEffect, useState } from 'react';
import { DesktopWebFrame } from './DesktopWebFrame.js';
import { loadUntilCleanup, localUrl, normalizePort } from './workbenchRequests.js';

const savedPort = ({ key, defaultPort }) => {
  try { return normalizePort(window.localStorage.getItem(key), defaultPort); }
  catch { return defaultPort; }
};

export const LocalWorkbench = ({ editor, lang, onSay, install, children }) => {
  const [local, setLocal] = useState(false);
  const [request, setRequest] = useState(() => ({ port: savedPort(editor) }));
  const [draft, setDraft] = useState(String(request.port));
  const [result, setResult] = useState(null);
  const [forcedUrl, setForcedUrl] = useState('');
  const checking = result?.request !== request;
  const status = result?.request.port === request.port ? result.status : {};
  const port = normalizePort(status.port, request.port);
  const url = localUrl(status.studioUrl || status.url, port);
  const check = () => {
    const port = normalizePort(draft, editor.defaultPort);
    setDraft(String(port));
    try { window.localStorage.setItem(editor.key, String(port)); } catch { /* 本次仍可探测 */ }
    setRequest({ port, notify: onSay });
  };

  useEffect(() => {
    const finish = status => {
      setResult({ request, status });
      request.notify?.(status.online
        ? `已连接本地${editor.name}（:${status.port || request.port}）`
        : status.reason || `本地 :${request.port} 未检测到${editor.service}`);
    };
    return loadUntilCleanup(editor.probe, request.port, finish, () => finish({ online: false, reason: '探测失败' }));
  }, [request, editor]);

  const en = lang === 'en';
  return (
    <div className="wrc-manju wrc-om">
      <div className="wrc-manju-head">
        <div className="wrc-seg" role="group" aria-label={en ? editor.labelEn : editor.label}>
          <button type="button" data-on={local ? '0' : '1'} onClick={() => setLocal(false)}>
            {en ? editor.composeEn : editor.compose}
          </button>
          <button type="button" data-on={local ? '1' : '0'} onClick={() => setLocal(true)}>
            {en ? editor.tabEn : editor.tab}
          </button>
        </div>
        <div className="wrc-om-status" data-online={status.online ? '1' : '0'}>
          <i className="wrc-om-dot" aria-hidden="true" />
          <span>{checking ? editor.checking : status.online
            ? `${editor.online} · :${port}${status.ffmpeg ? ' · FFmpeg 就绪' : ''}`
            : `${editor.offline} · :${port}`}</span>
          <input className="wrc-om-port" type="number" min="1024" max="65526" value={draft}
            aria-label={editor.portLabel} onChange={e => setDraft(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') check(); }} />
          <button type="button" className="wrc-refresh-btn" onClick={check}>{en ? 'Probe' : '探测连接'}</button>
        </div>
      </div>
      {!local ? children : (
        <div className="wrc-om-studio-wrap">
          {status.online || forcedUrl === url ? (
            <DesktopWebFrame key={url} title={editor.title} url={url} workspace={editor.workspace} />
          ) : (
            <div className="wrc-om-offline">
              <h3>{editor.heading}</h3>
              <p>{editor.description(url)}</p>
              <div className="wrc-om-offline-acts">
                {install}
                <button type="button" className={install ? 'wrc-refresh-btn' : 'wrc-refresh-btn wrc-btn-primary'} onClick={check}>
                  重新探测 :{port}
                </button>
                <button type="button" className="wrc-refresh-btn" onClick={() => setForcedUrl(url)}>
                  直接打开 {url}
                </button>
                <a className="wrc-download" href={editor.site} target="_blank" rel="noopener noreferrer">{editor.siteLabel}</a>
                <a className="wrc-download" href={editor.repo} target="_blank" rel="noopener noreferrer">GitHub 源码</a>
              </div>
              <pre className="wrc-om-code">{editor.instructions}</pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
