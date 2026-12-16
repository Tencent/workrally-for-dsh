import React, { useCallback, useEffect, useRef, useState } from 'react';

import { DesktopWebFrame } from './DesktopWebFrame.js';
import {
  buildOpenMotionPrompt,
  OPENMOTION_INSTALL_PROMPT,
  OPENMOTION_MODES,
  OPENMOTION_QUICK_CMDS,
  OPENMOTION_REPO_URL,
  OPENMOTION_SITE_URL,
} from './openmotionHelpers.js';
import { loadOpenMotionSkill, probeOpenMotionStatus } from './store.js';

const PORT_STORAGE_KEY = 'wr-openmotion-port-v1';

const readSavedPort = () => {
  try {
    const raw = window.localStorage.getItem(PORT_STORAGE_KEY);
    const n = Number(raw);
    if (Number.isInteger(n) && n >= 1024 && n <= 65526) return String(n);
  } catch { /* ignore */ }
  return '4173';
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

export const OpenMotionWorkbench = ({ lang = 'zh', onPush, onSay }) => {
  const [tab, setTab] = useState('compose'); // 'compose' | 'studio'
  const [modeId, setModeId] = useState('openmotion-recreate');
  const [refUrl, setRefUrl] = useState('');
  const [brand, setBrand] = useState('');
  const [brief, setBrief] = useState('');
  const [ratio, setRatio] = useState('16:9 横屏');
  const [duration, setDuration] = useState('30s');
  const [style, setStyle] = useState('高能社媒节奏');
  const [includeSkill, setIncludeSkill] = useState(true);
  const [showSkill, setShowSkill] = useState(false);
  const [skillContent, setSkillContent] = useState('');
  const [skillLoading, setSkillLoading] = useState(false);
  const [portDraft, setPortDraft] = useState(readSavedPort);
  const [studioStatus, setStudioStatus] = useState({
    checking: true,
    online: false,
    port: Number(readSavedPort()) || 4173,
    studioUrl: `http://127.0.0.1:${Number(readSavedPort()) || 4173}/`,
    version: '',
    ffmpeg: false,
    reason: '',
  });
  const [forceEmbed, setForceEmbed] = useState(false);
  const [frameToken, setFrameToken] = useState(0);
  const skillCacheRef = useRef(new Map());

  const currentMode = OPENMOTION_MODES.find(m => m.id === modeId) || OPENMOTION_MODES[0];

  const checkStudio = useCallback((rawPort, quiet = false) => {
    const num = Number(rawPort);
    const port = Number.isInteger(num) && num >= 1024 && num <= 65526 ? num : 4173;
    try { window.localStorage.setItem(PORT_STORAGE_KEY, String(port)); } catch { /* ignore */ }
    setStudioStatus(prev => ({ ...prev, checking: true, port }));
    probeOpenMotionStatus(port)
      .then((res) => {
        setStudioStatus({
          checking: false,
          online: Boolean(res.online),
          port: res.port || port,
          studioUrl: res.studioUrl || `http://127.0.0.1:${port}/`,
          version: res.version || '',
          ffmpeg: Boolean(res.ffmpeg),
          reason: res.reason || '',
        });
        if (!quiet) {
          onSay?.(res.online
            ? `已连接本地 OpenMotion Studio（:${res.port || port}）`
            : (res.reason || `本地 :${port} 未检测到 OpenMotion Studio`));
        }
      })
      .catch(() => {
        setStudioStatus(prev => ({ ...prev, checking: false, online: false, reason: '探测失败' }));
      });
  }, [onSay]);

  useEffect(() => {
    checkStudio(portDraft, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const hit = skillCacheRef.current.get(modeId);
    if (hit) {
      setSkillContent(hit);
      setSkillLoading(false);
      return undefined;
    }
    const ac = new AbortController();
    setSkillLoading(true);
    loadOpenMotionSkill(modeId, { signal: ac.signal })
      .then((skill) => {
        if (ac.signal.aborted) return;
        skillCacheRef.current.set(modeId, skill.content);
        setSkillContent(skill.content);
        setSkillLoading(false);
      })
      .catch(() => {
        if (ac.signal.aborted) return;
        setSkillContent('');
        setSkillLoading(false);
      });
    return () => ac.abort();
  }, [modeId]);

  const compose = (withSkill = includeSkill) => buildOpenMotionPrompt({
    modeId,
    refUrl,
    brand,
    brief,
    ratio,
    duration,
    style,
    skillContent,
    includeSkill: withSkill,
  });

  const handlePush = () => {
    const text = compose(includeSkill);
    if (!text) return;
    onPush?.(text, `OpenMotion · ${currentMode.title}`);
  };

  return (
    <div className="wrc-manju wrc-om">
      <div className="wrc-manju-head">
        <div className="wrc-seg" role="group" aria-label={lang === 'en' ? 'OpenMotion View' : 'OpenMotion 视图切换'}>
          <button type="button" data-on={tab === 'compose' ? '1' : '0'} onClick={() => setTab('compose')}>
            {lang === 'en' ? 'Workflows & Motion.md' : '6 大视频工作流 & Motion.md'}
          </button>
          <button type="button" data-on={tab === 'studio' ? '1' : '0'} onClick={() => setTab('studio')}>
            {lang === 'en' ? 'Studio Timeline' : 'Studio 时间轴预览'}
          </button>
        </div>

        <div className="wrc-om-status" data-online={studioStatus.online ? '1' : '0'}>
          <i className="wrc-om-dot" aria-hidden="true" />
          <span>
            {studioStatus.checking
              ? '正在探测本地 Studio…'
              : studioStatus.online
                ? `Studio 在线 · :${studioStatus.port}${studioStatus.ffmpeg ? ' · FFmpeg 就绪' : ''}`
                : `本地 Studio 未启动 · :${studioStatus.port}`}
          </span>
          <input
            className="wrc-om-port"
            type="number"
            min="1024"
            max="65526"
            value={portDraft}
            aria-label="OpenMotion 端口"
            onChange={e => setPortDraft(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') checkStudio(portDraft, false); }}
          />
          <button type="button" className="wrc-refresh-btn" onClick={() => checkStudio(portDraft, false)}>
            {lang === 'en' ? 'Probe' : '探测连接'}
          </button>
        </div>
      </div>

      {tab === 'compose' ? (
        <div className="wrc-manju-body">
          <div className="wrc-manju-grid" role="listbox" aria-label="OpenMotion 创作模式">
            {OPENMOTION_MODES.map(item => (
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
              <span className="wrc-custom-tag">{currentMode.id}</span>
            </div>

            <label className="wrc-manju-field">
              <span>{currentMode.needsRef ? '参考视频链接或本地路径（支持社媒链接 / 本地 MP4）' : '参考视频链接或素材路径（选填）'}</span>
              <input
                className="wrc-om-input"
                value={refUrl}
                placeholder="例如：https://... 或 /Users/.../reference.mp4"
                onChange={e => setRefUrl(e.target.value)}
              />
            </label>

            <label className="wrc-manju-field">
              <span>品牌 / 产品视觉规范（选填）</span>
              <input
                className="wrc-om-input"
                value={brand}
                placeholder="例如：品牌名、主色 #DFF25A、目标受众、核心 Slogan…"
                onChange={e => setBrand(e.target.value)}
              />
            </label>

            <label className="wrc-manju-field">
              <span>创意简报 / 镜头要求</span>
              <textarea
                rows={3}
                value={brief}
                placeholder={currentMode.briefHint}
                onChange={e => setBrief(e.target.value)}
              />
            </label>

            <div className="wrc-manju-specs">
              <label>
                <span>画幅</span>
                <select value={ratio} onChange={e => setRatio(e.target.value)}>
                  <option value="16:9 横屏">16:9 横屏</option>
                  <option value="9:16 竖屏">9:16 竖屏</option>
                  <option value="1:1 方形">1:1 方形</option>
                  <option value="21:9 电影">21:9 电影</option>
                </select>
              </label>
              <label>
                <span>目标时长</span>
                <select value={duration} onChange={e => setDuration(e.target.value)}>
                  <option value="15s">15 秒</option>
                  <option value="30s">30 秒</option>
                  <option value="60s">60 秒</option>
                  <option value="90s">90 秒</option>
                </select>
              </label>
              <label>
                <span>节奏风格</span>
                <select value={style} onChange={e => setStyle(e.target.value)}>
                  <option value="高能社媒节奏">高能社媒节奏</option>
                  <option value="极简苹果发布会风">极简苹果发布会风</option>
                  <option value="杂志排版动效">杂志排版动效</option>
                  <option value="赛博霓虹科技感">赛博霓虹科技感</option>
                  <option value="电影叙事预告片">电影叙事预告片</option>
                </select>
              </label>
            </div>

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
                onClick={() => copyText(compose(includeSkill), () => onSay?.('已复制 OpenMotion 任务提示词'))}
              >
                复制提示词
              </button>
              <button
                type="button"
                className="wrc-refresh-btn"
                onClick={() => setIncludeSkill(v => !v)}
                data-on={includeSkill ? '1' : '0'}
              >
                {includeSkill ? '已附官方 SKILL' : '仅发简报'}
              </button>
              <button
                type="button"
                className="wrc-refresh-btn"
                onClick={() => setShowSkill(v => !v)}
              >
                {showSkill ? '收起官方 SKILL' : `查看 SKILL${skillContent ? `（${Math.round(skillContent.length / 100) / 10}k 字）` : ''}`}
              </button>
            </div>

            <div className="wrc-manju-cmds">
              <span>快捷指令：</span>
              {OPENMOTION_QUICK_CMDS.map(cmd => (
                <button
                  key={cmd.label}
                  type="button"
                  onClick={() => onPush?.(cmd.text, `OpenMotion · ${cmd.label}`)}
                >
                  {cmd.label}
                </button>
              ))}
            </div>

            {showSkill && (
              <pre className="wrc-manju-preview">
                {skillLoading ? '正在加载 OpenMotion 官方 SKILL…' : (skillContent || '暂无正文')}
              </pre>
            )}
          </aside>
        </div>
      ) : (
        <div className="wrc-om-studio-wrap">
          {studioStatus.online || forceEmbed ? (
            <DesktopWebFrame
              key={`${studioStatus.studioUrl}-${frameToken}`}
              title="OpenMotion Studio"
              url={studioStatus.studioUrl}
              workspace="workrally-openmotion"
              navToken={frameToken}
            />
          ) : (
            <div className="wrc-om-offline">
              <h3>本地 OpenMotion Studio 尚未启动</h3>
              <p>
                OpenMotion（开源 Claude Motion / CapCut 替代）在本地 <code>{studioStatus.studioUrl}</code> 运行可视化时间轴与 MP4 渲染服务。
                点击下方按钮可直接让 DeepSeek Agent 自动安装并接入，或手动启动后点「探测连接」。
              </p>
              <div className="wrc-om-offline-acts">
                <button
                  type="button"
                  className="wrc-refresh-btn wrc-btn-primary"
                  onClick={() => onPush?.(OPENMOTION_INSTALL_PROMPT, '安装并连接 OpenMotion')}
                >
                  一键推到对话自动安装 OpenMotion
                </button>
                <button
                  type="button"
                  className="wrc-refresh-btn"
                  onClick={() => checkStudio(portDraft, false)}
                >
                  重新探测 :{studioStatus.port}
                </button>
                <button
                  type="button"
                  className="wrc-refresh-btn"
                  onClick={() => { setForceEmbed(true); setFrameToken(n => n + 1); }}
                >
                  直接打开 {studioStatus.studioUrl}
                </button>
                <a className="wrc-download" href={OPENMOTION_SITE_URL} target="_blank" rel="noopener noreferrer">
                  访问 OpenMotion 官网
                </a>
                <a className="wrc-download" href={OPENMOTION_REPO_URL} target="_blank" rel="noopener noreferrer">
                  GitHub 源码
                </a>
              </div>
              <pre className="wrc-om-code">{`# 手动源码启动本地 Studio（Node.js 22.18+）
git clone https://github.com/nexu-io/openmotion.git
cd openmotion && npm install && npm run start`}</pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
