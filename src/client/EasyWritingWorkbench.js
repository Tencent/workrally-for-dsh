import React, { useCallback, useEffect, useMemo, useState } from 'react';

import { DesktopWebFrame } from './DesktopWebFrame.js';
import {
  buildEasyWritingPrompt,
  countWritingWords,
  EASY_WRITING_MODES,
  EASY_WRITING_PLATFORMS,
  EASY_WRITING_QUICK_CMDS,
  EASY_WRITING_RELEASES_URL,
  EASY_WRITING_REPO_URL,
} from './easyWritingHelpers.js';
import { probeEasyWritingStatus } from './store.js';

const PORT_KEY = 'wr-easy-writing-port-v1';
const DRAFT_KEY = 'wr-easy-writing-draft-v1';

const readSavedPort = () => {
  try {
    const raw = window.localStorage.getItem(PORT_KEY);
    const n = Number(raw);
    if (Number.isInteger(n) && n >= 1024 && n <= 65526) return String(n);
  } catch { /* ignore */ }
  return '6789';
};

const readSavedDraft = () => {
  try {
    const raw = JSON.parse(window.localStorage.getItem(DRAFT_KEY) || 'null');
    if (raw && typeof raw === 'object') return raw;
  } catch { /* ignore */ }
  return {};
};

const copyText = (text, onDone) => {
  if (!text) return;
  navigator.clipboard?.writeText?.(text).then(onDone).catch(() => {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.left = '-9999px';
    document.body.appendChild(area);
    area.select();
    try { if (document.execCommand('copy')) onDone?.(); } catch { /* ignore */ }
    area.remove();
  });
};

export const EasyWritingWorkbench = ({ lang = 'zh', onPush, onSay }) => {
  const saved = useMemo(readSavedDraft, []);
  const [tab, setTab] = useState('write'); // 'write' | 'local'
  const [modeId, setModeId] = useState(saved.modeId || 'book-creation');
  const [bookTitle, setBookTitle] = useState(saved.bookTitle || '');
  const [platform, setPlatform] = useState(saved.platform || '番茄小说');
  const [genre, setGenre] = useState(saved.genre || '');
  const [targetWords, setTargetWords] = useState(saved.targetWords || '2500 字');
  const [setting, setSetting] = useState(saved.setting || '');
  const [draft, setDraft] = useState(saved.draft || '');
  const [portDraft, setPortDraft] = useState(readSavedPort);
  const [localStatus, setLocalStatus] = useState({
    checking: true,
    online: false,
    port: Number(readSavedPort()) || 6789,
    url: `http://127.0.0.1:${Number(readSavedPort()) || 6789}/`,
    reason: '',
  });
  const [forceEmbed, setForceEmbed] = useState(false);
  const [frameToken, setFrameToken] = useState(0);

  const currentMode = EASY_WRITING_MODES.find(m => m.id === modeId) || EASY_WRITING_MODES[0];
  const draftWords = useMemo(() => countWritingWords(draft), [draft]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        window.localStorage.setItem(DRAFT_KEY, JSON.stringify({
          modeId,
          bookTitle,
          platform,
          genre,
          targetWords,
          setting,
          draft,
        }));
      } catch { /* ignore */ }
    }, 200);
    return () => window.clearTimeout(timer);
  }, [modeId, bookTitle, platform, genre, targetWords, setting, draft]);

  const checkLocal = useCallback((rawPort, quiet = false) => {
    const num = Number(rawPort);
    const port = Number.isInteger(num) && num >= 1024 && num <= 65526 ? num : 6789;
    try { window.localStorage.setItem(PORT_KEY, String(port)); } catch { /* ignore */ }
    setLocalStatus(prev => ({ ...prev, checking: true, port }));
    probeEasyWritingStatus(port)
      .then((res) => {
        setLocalStatus({
          checking: false,
          online: Boolean(res.online),
          port: res.port || port,
          url: res.url || `http://127.0.0.1:${port}/`,
          reason: res.reason || '',
        });
        if (!quiet) {
          onSay?.(res.online
            ? `已连接本地易创写作台（:${res.port || port}）`
            : (res.reason || `本地 :${port} 未检测到易创 Web 服务`));
        }
      })
      .catch(() => {
        setLocalStatus(prev => ({ ...prev, checking: false, online: false, reason: '探测失败' }));
      });
  }, [onSay]);

  useEffect(() => {
    checkLocal(portDraft, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const compose = () => buildEasyWritingPrompt({
    modeId,
    bookTitle,
    platform,
    genre,
    targetWords,
    setting,
    draft,
  });

  const handlePush = () => {
    const text = compose();
    if (!text) return;
    onPush?.(text, `易创 · ${currentMode.title}`);
  };

  return (
    <div className="wrc-manju wrc-om">
      <div className="wrc-manju-head">
        <div className="wrc-seg" role="group" aria-label={lang === 'en' ? 'Easy Writing View' : '易创视图切换'}>
          <button type="button" data-on={tab === 'write' ? '1' : '0'} onClick={() => setTab('write')}>
            {lang === 'en' ? 'AI Writing Studio' : 'AI 写作台 & 建书工作流'}
          </button>
          <button type="button" data-on={tab === 'local' ? '1' : '0'} onClick={() => setTab('local')}>
            {lang === 'en' ? 'Local Editor (:6789)' : '本地易创编辑器'}
          </button>
        </div>

        <div className="wrc-om-status" data-online={localStatus.online ? '1' : '0'}>
          <i className="wrc-om-dot" aria-hidden="true" />
          <span>
            {localStatus.checking
              ? '正在探测本地易创…'
              : localStatus.online
                ? `易创 Web 在线 · :${localStatus.port}`
                : `本地写作台未启动 · :${localStatus.port}`}
          </span>
          <input
            className="wrc-om-port"
            type="number"
            min="1024"
            max="65526"
            value={portDraft}
            aria-label="易创本地端口"
            onChange={e => setPortDraft(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') checkLocal(portDraft, false); }}
          />
          <button type="button" className="wrc-refresh-btn" onClick={() => checkLocal(portDraft, false)}>
            {lang === 'en' ? 'Probe' : '探测连接'}
          </button>
        </div>
      </div>

      {tab === 'write' ? (
        <div className="wrc-manju-body">
          <div className="wrc-manju-grid" role="listbox" aria-label="易创 AI 写作模式">
            {EASY_WRITING_MODES.map(item => (
              <button
                key={item.id}
                type="button"
                role="option"
                aria-selected={item.id === currentMode.id}
                className="wrc-manju-card"
                data-on={item.id === currentMode.id ? '1' : '0'}
                onClick={() => setModeId(item.id)}
              >
                <div className="wrc-manju-card-top">
                  <strong>{lang === 'en' ? item.titleEn : item.title}</strong>
                  <span className="wrc-custom-tag">{item.tag}</span>
                </div>
                <p>{item.summary}</p>
              </button>
            ))}
          </div>

          <aside className="wrc-manju-detail">
            <div className="wrc-manju-detail-top">
              <div>
                <h3>{lang === 'en' ? currentMode.titleEn : currentMode.title}</h3>
                <p>{currentMode.summary}</p>
              </div>
              <span className="wrc-custom-tag">草稿 {draftWords} 字 · 自动本地暂存</span>
            </div>

            <div className="wrc-manju-specs">
              <label>
                <span>作品名（选填）</span>
                <input
                  className="wrc-om-input"
                  value={bookTitle}
                  placeholder="如：我在赛博长安送外卖"
                  onChange={e => setBookTitle(e.target.value)}
                />
              </label>
              <label>
                <span>目标平台</span>
                <select value={platform} onChange={e => setPlatform(e.target.value)}>
                  {EASY_WRITING_PLATFORMS.map(p => <option key={p} value={p}>{p}</option>)}
                </select>
              </label>
              <label>
                <span>目标字数</span>
                <select value={targetWords} onChange={e => setTargetWords(e.target.value)}>
                  <option value="1500 字">1500 字</option>
                  <option value="2500 字">2500 字（单章）</option>
                  <option value="4000 字">4000 字（大章）</option>
                  <option value="完整方案">完整大纲 / 拆书报告</option>
                </select>
              </label>
            </div>

            <label className="wrc-manju-field">
              <span>题材与核心设定 / 角色五件套（选填，持续复用）</span>
              <input
                className="wrc-om-input"
                value={genre}
                placeholder="题材标签（如：都市脑洞 / 悬疑刑侦 / 玄幻修仙 / 规则怪谈）"
                onChange={e => setGenre(e.target.value)}
              />
              <textarea
                rows={2}
                value={setting}
                placeholder="可粘贴主角人设、世界观规则、已有卷纲或关系图要点…"
                onChange={e => setSetting(e.target.value)}
              />
            </label>

            <label className="wrc-manju-field">
              <span>本轮创作需求 / 正文草稿 / 拆书样章</span>
              <textarea
                rows={5}
                value={draft}
                placeholder={currentMode.draftHint}
                onChange={e => setDraft(e.target.value)}
              />
            </label>

            <div className="wrc-manju-actions">
              <button
                type="button"
                className="wrc-refresh-btn wrc-btn-primary"
                onClick={handlePush}
              >
                推到 DeepSeek 对话框
              </button>
              <button
                type="button"
                className="wrc-refresh-btn"
                onClick={() => copyText(compose(), () => onSay?.('已复制 WorkRally 写作提示词'))}
              >
                复制提示词
              </button>
            </div>

            <div className="wrc-manju-cmds">
              <span>快捷指令：</span>
              {EASY_WRITING_QUICK_CMDS.map(cmd => (
                <button
                  key={cmd.label}
                  type="button"
                  onClick={() => onPush?.(cmd.text, `易创 · ${cmd.label}`)}
                >
                  {cmd.label}
                </button>
              ))}
            </div>

          </aside>
        </div>
      ) : (
        <div className="wrc-om-studio-wrap">
          {localStatus.online || forceEmbed ? (
            <DesktopWebFrame
              key={`${localStatus.url}-${frameToken}`}
              title="易创 Easy Writing"
              url={localStatus.url}
              workspace="workrally-easy-writing"
              navToken={frameToken}
            />
          ) : (
            <div className="wrc-om-offline">
              <h3>本地易创（easy-writing）Web 编辑器尚未启动</h3>
              <p>
                易创是纯本地开源网文写作软件（TipTap 3 富文本 + 卷章树 + 角色关系图 + 码字统计 + 拆书）。
                在本地运行 <code>pnpm dev</code>（默认 <code>{localStatus.url}</code>）后即可直接嵌入此工作台操作，也可下载 Tauri 桌面客户端。
              </p>
              <div className="wrc-om-offline-acts">
                <button
                  type="button"
                  className="wrc-refresh-btn wrc-btn-primary"
                  onClick={() => checkLocal(portDraft, false)}
                >
                  重新探测 :{localStatus.port}
                </button>
                <button
                  type="button"
                  className="wrc-refresh-btn"
                  onClick={() => { setForceEmbed(true); setFrameToken(n => n + 1); }}
                >
                  直接打开 {localStatus.url}
                </button>
                <a className="wrc-download" href={EASY_WRITING_RELEASES_URL} target="_blank" rel="noopener noreferrer">
                  下载桌面版 Releases
                </a>
                <a className="wrc-download" href={EASY_WRITING_REPO_URL} target="_blank" rel="noopener noreferrer">
                  GitHub 源码
                </a>
              </div>
              <pre className="wrc-om-code">{`# 本地启动易创 Web 写作台（端口 6789）
git clone https://github.com/yilujian/easy-writing.git
cd easy-writing && pnpm install && pnpm dev`}</pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
