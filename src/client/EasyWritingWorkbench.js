import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { copyText } from './clipboard.js';
import { ModeGrid, QuickCommands } from './WorkbenchControls.js';
import { LocalWorkbench } from './LocalWorkbench.js';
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

const DRAFT_KEY = 'wr-easy-writing-draft-v1';

const editor = {
  key: 'wr-easy-writing-port-v1', defaultPort: 6789, probe: probeEasyWritingStatus,
  title: '易创 Easy Writing', workspace: 'workrally-easy-writing',
  name: '易创写作台', service: '易创 Web 服务', portLabel: '易创本地端口',
  label: '易创视图切换', labelEn: 'Easy Writing View',
  compose: 'AI 写作台 & 建书工作流', composeEn: 'AI Writing Studio',
  tab: '本地易创编辑器', tabEn: 'Local Editor (:6789)',
  checking: '正在探测本地易创…', online: '易创 Web 在线', offline: '本地写作台未启动',
  heading: '本地易创（easy-writing）Web 编辑器尚未启动',
  site: EASY_WRITING_RELEASES_URL, siteLabel: '下载桌面版 Releases', repo: EASY_WRITING_REPO_URL,
  description: url => (<>
    易创是纯本地开源网文写作软件（TipTap 3 富文本 + 卷章树 + 角色关系图 + 码字统计 + 拆书）。
    在本地运行 <code>pnpm dev</code>（默认 <code>{url}</code>）后即可直接嵌入此工作台操作，也可下载 Tauri 桌面客户端。
  </>),
  instructions: `# 本地启动易创 Web 写作台（端口 6789）
git clone https://github.com/yilujian/easy-writing.git
cd easy-writing && pnpm install && pnpm dev`,
};

const defaults = {
  modeId: 'book-creation', bookTitle: '', platform: '番茄小说', genre: '', targetWords: '2500 字', setting: '', draft: '',
};

const readSavedDraft = () => {
  const result = { ...defaults };
  try {
    const raw = JSON.parse(window.localStorage.getItem(DRAFT_KEY));
    for (const key of Object.keys(result)) {
      if (typeof raw?.[key] === 'string') result[key] = raw[key] || defaults[key];
    }
  } catch { /* 本地存储不可用或内容损坏 */ }
  return result;
};

export const EasyWritingWorkbench = ({ lang = 'zh', onPush, onSay }) => {
  const [fields, setFields] = useState(readSavedDraft);
  const { modeId, bookTitle, platform, genre, targetWords, setting, draft } = fields;
  const setModeId = useCallback(modeId => setFields(prev => ({ ...prev, modeId })), []);
  const update = key => ({ target: { value } }) => setFields(prev => ({ ...prev, [key]: value }));
  const currentMode = EASY_WRITING_MODES.find(m => m.id === modeId) || EASY_WRITING_MODES[0];
  const draftWords = useMemo(() => countWritingWords(draft), [draft]);

  // 暂存只写已修改的草稿。切走工作台或关闭页面时立即提交最后 200ms 的改动。
  const saved = useRef(fields);
  const pending = useRef(null);
  const flush = useCallback(() => {
    if (!pending.current) return;
    try {
      window.localStorage.setItem(DRAFT_KEY, JSON.stringify(pending.current));
      saved.current = pending.current;
      pending.current = null;
    } catch { /* 存储空间不足或被禁用 */ }
  }, []);
  useEffect(() => {
    window.addEventListener('pagehide', flush);
    return () => {
      window.removeEventListener('pagehide', flush);
      flush();
    };
  }, [flush]);
  useEffect(() => {
    if (saved.current === fields) return;
    pending.current = fields;
    const timer = window.setTimeout(flush, 200);
    return () => window.clearTimeout(timer);
  }, [fields, flush]);

  const compose = () => buildEasyWritingPrompt(fields);

  const handlePush = () => {
    const text = compose();
    if (!text) return;
    onPush?.(text, `易创 · ${currentMode.title}`);
  };

  return (
    <LocalWorkbench editor={editor} lang={lang} onSay={onSay}>
      <div className="wrc-manju-body">
        <ModeGrid items={EASY_WRITING_MODES} current={currentMode} onSelect={setModeId} label="易创 AI 写作模式" lang={lang} />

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
                onChange={update('bookTitle')}
              />
            </label>
            <label>
              <span>目标平台</span>
              <select value={platform} onChange={update('platform')}>
                {EASY_WRITING_PLATFORMS.map(p => <option key={p} value={p}>{p}</option>)}
              </select>
            </label>
            <label>
              <span>目标字数</span>
              <select value={targetWords} onChange={update('targetWords')}>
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
              onChange={update('genre')}
            />
            <textarea
              rows={2}
              value={setting}
              placeholder="可粘贴主角人设、世界观规则、已有卷纲或关系图要点…"
              onChange={update('setting')}
            />
          </label>

          <label className="wrc-manju-field">
            <span>本轮创作需求 / 正文草稿 / 拆书样章</span>
            <textarea
              rows={5}
              value={draft}
              placeholder={currentMode.draftHint}
              onChange={update('draft')}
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

          <QuickCommands commands={EASY_WRITING_QUICK_CMDS} prefix="易创" onPush={onPush} />

        </aside>
      </div>
    </LocalWorkbench>
  );
};
