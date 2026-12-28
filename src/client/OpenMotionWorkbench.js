import React, { useState } from 'react';

import { copyText } from './clipboard.js';
import { ModeGrid, QuickCommands, useSkill } from './WorkbenchControls.js';
import { LocalWorkbench } from './LocalWorkbench.js';
import {
  buildOpenMotionPrompt,
  OPENMOTION_INSTALL_PROMPT,
  OPENMOTION_MODES,
  OPENMOTION_QUICK_CMDS,
  OPENMOTION_REPO_URL,
  OPENMOTION_SITE_URL,
} from './openmotionHelpers.js';
import { loadOpenMotionSkill, probeOpenMotionStatus } from './store.js';

const editor = {
  key: 'wr-openmotion-port-v1', defaultPort: 4173, probe: probeOpenMotionStatus,
  title: 'OpenMotion Studio', workspace: 'workrally-openmotion',
  name: ' OpenMotion Studio', service: ' OpenMotion Studio', portLabel: 'OpenMotion 端口',
  label: 'OpenMotion 视图切换', labelEn: 'OpenMotion View',
  compose: '6 大视频工作流 & Motion.md', composeEn: 'Workflows & Motion.md',
  tab: 'Studio 时间轴预览', tabEn: 'Studio Timeline',
  checking: '正在探测本地 Studio…', online: 'Studio 在线', offline: '本地 Studio 未启动',
  heading: '本地 OpenMotion Studio 尚未启动',
  site: OPENMOTION_SITE_URL, siteLabel: '访问 OpenMotion 官网', repo: OPENMOTION_REPO_URL,
  description: url => (<>
    OpenMotion（开源 Claude Motion / CapCut 替代）在本地 <code>{url}</code> 运行可视化时间轴与 MP4 渲染服务。
    点击下方按钮可直接让 DeepSeek Agent 自动安装并接入，或手动启动后点「探测连接」。
  </>),
  instructions: `# 手动源码启动本地 Studio（Node.js 22.18+）
git clone https://github.com/nexu-io/openmotion.git
cd openmotion && npm install && npm run start`,
};

export const OpenMotionWorkbench = ({ lang = 'zh', onPush, onSay }) => {
  const [modeId, setModeId] = useState('openmotion-recreate');
  const [refUrl, setRefUrl] = useState('');
  const [brand, setBrand] = useState('');
  const [brief, setBrief] = useState('');
  const [ratio, setRatio] = useState('16:9 横屏');
  const [duration, setDuration] = useState('30s');
  const [style, setStyle] = useState('高能社媒节奏');
  const [includeSkill, setIncludeSkill] = useState(true);
  const [showSkill, setShowSkill] = useState(false);
  const currentMode = OPENMOTION_MODES.find(m => m.id === modeId) || OPENMOTION_MODES[0];

  const { skillContent, loading: skillLoading, loadErr } = useSkill(modeId, loadOpenMotionSkill);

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
    <LocalWorkbench editor={editor} lang={lang} onSay={onSay}
      install={(
        <button type="button" className="wrc-refresh-btn wrc-btn-primary"
          onClick={() => onPush?.(OPENMOTION_INSTALL_PROMPT, '安装并连接 OpenMotion')}>
          一键推到对话自动安装 OpenMotion
        </button>
      )}>
      <div className="wrc-manju-body">
        <ModeGrid items={OPENMOTION_MODES} current={currentMode} onSelect={setModeId} label="OpenMotion 创作模式" lang={lang} />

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
              disabled={includeSkill && skillLoading}
              onClick={handlePush}
            >
              推到 DeepSeek 对话框
            </button>
            <button
              type="button"
              className="wrc-refresh-btn"
              disabled={includeSkill && skillLoading}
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
              {!includeSkill ? '仅发简报' : skillLoading ? '正在加载 SKILL…' : loadErr ? 'SKILL 不可用' : '已附官方 SKILL'}
            </button>
            <button
              type="button"
              className="wrc-refresh-btn"
              onClick={() => setShowSkill(v => !v)}
            >
              {showSkill ? '收起官方 SKILL' : `查看 SKILL${skillContent ? `（${Math.round(skillContent.length / 100) / 10}k 字）` : ''}`}
            </button>
          </div>

          <QuickCommands commands={OPENMOTION_QUICK_CMDS} prefix="OpenMotion" onPush={onPush} />

          {loadErr && <p className="wrc-custom-err">{loadErr}，仅发送简报</p>}
          {showSkill && (
            <pre className="wrc-manju-preview">
              {skillLoading ? '正在加载 OpenMotion 官方 SKILL…' : (skillContent || '暂无正文')}
            </pre>
          )}
        </aside>
      </div>
    </LocalWorkbench>
  );
};
