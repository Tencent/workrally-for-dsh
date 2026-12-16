import React, { useEffect, useMemo, useRef, useState } from 'react';

import { CloseIcon, SearchIcon } from './icons.js';
import { loadManjuSkill } from './store.js';

export const MANJU_CATS = [
  { id: 'all', label: '全部', labelEn: 'All' },
  { id: 'fantasy', label: '幻想', labelEn: 'Fantasy' },
  { id: 'ancient', label: '古代', labelEn: 'Ancient' },
  { id: 'modern', label: '现代', labelEn: 'Modern' },
  { id: 'genre', label: '类型片', labelEn: 'Genre' },
];

export const MANJU_ITEMS = [
  { id: 'xuanhuan-manju', title: '玄幻修仙', category: 'fantasy', tag: '幻想', summary: '东方暗黑玄幻国漫、废柴逆袭、宗门试炼与大招节奏' },
  { id: 'xihuan-manju', title: '西幻魔法', category: 'fantasy', tag: '幻想', summary: '剑与魔法、学院试炼、王国纷争与史诗奇幻视觉' },
  { id: 'xingji-manju', title: '星际机甲', category: 'fantasy', tag: '幻想', summary: '太空歌剧、机甲激战、星舰舰队与硬核科幻分镜' },
  { id: 'xitong-manju', title: '系统无限流', category: 'fantasy', tag: '幻想', summary: '副本通关、面板数值、规则博弈与高能反转' },
  { id: 'moshi-manju', title: '末日废土', category: 'fantasy', tag: '幻想', summary: '丧尸灾变、庇护所求生、资源争夺与冷峻末世质感' },
  { id: 'chuanyue-manju', title: '穿越重生', category: 'ancient', tag: '古代', summary: '现代思维降维打击、逆天改命与古今反差爽感' },
  { id: 'gongdou-manju', title: '宫斗', category: 'ancient', tag: '古代', summary: '深宫步步惊心、微表情暗战、华服礼制与权柄博弈' },
  { id: 'zhaidou-manju', title: '宅斗', category: 'ancient', tag: '古代', summary: '高门大院、嫡庶纷争、掌家算计与情绪张力' },
  { id: 'quanmou-manju', title: '权谋朝堂', category: 'ancient', tag: '古代', summary: '庙堂风云、棋局博弈、连环反杀与沉稳电影镜头' },
  { id: 'wuxia-manju', title: '武侠江湖', category: 'ancient', tag: '古代', summary: '快意恩仇、门派纷争、刀光剑影与写意动作分镜' },
  { id: 'zhongtian-manju', title: '种田经商', category: 'ancient', tag: '古代', summary: '发家致富、市井烟火、基建经营与治愈成长线' },
  { id: 'dushi-manju', title: '都市逆袭', category: 'modern', tag: '现代', summary: '底层翻盘、打脸逆袭、快节奏情绪钩子与爽点拉满' },
  { id: 'tianchong-manju', title: '总裁甜宠', category: 'modern', tag: '现代', summary: '豪门甜虐、暧昧拉扯、高甜名场面与精致光影' },
  { id: 'jiating-manju', title: '家庭伦理', category: 'modern', tag: '现代', summary: '代际冲突、婚姻危机、现实共鸣与强情绪对白' },
  { id: 'chongsheng-manju', title: '重生复仇', category: 'modern', tag: '现代', summary: '前世惨死今生归来、精准设局、手撕仇人爽剧节奏' },
  { id: 'shangzhan-manju', title: '职场商战', category: 'modern', tag: '现代', summary: '资本博弈、职场晋升、谈判交锋与都市精英氛围' },
  { id: 'niandai-manju', title: '年代文', category: 'modern', tag: '现代', summary: '七八九十年代怀旧质感、时代浪潮与小人物奋斗' },
  { id: 'yule-manju', title: '娱乐圈', category: 'modern', tag: '现代', summary: '选秀出道、塌房反转、名利场暗战与高光舞台' },
  { id: 'xiaoyuan-manju', title: '大学校园青春', category: 'modern', tag: '现代', summary: '青涩暗恋、社团群像、成长遗憾与清透光影' },
  { id: 'xuanyi-manju', title: '悬疑刑侦', category: 'genre', tag: '类型片', summary: '连环迷案、线索推理、冷峻审讯与悬疑惊悚运镜' },
  { id: 'minsu-manju', title: '民俗怪谈', category: 'genre', tag: '类型片', summary: '中式民俗诡事、禁忌规则、志怪氛围与暗色调视听' },
];

const QUICK_COMMANDS = [
  { label: '继续', text: '继续' },
  { label: '第1集手册', text: '第1集手册' },
  { label: '第1集发布包', text: '第1集发布包' },
  { label: '第2集手册', text: '第2集手册' },
  { label: '改设定…', text: '改：' },
];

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

export const ManjuWorkbench = ({ lang = 'zh', onPush, onSay }) => {
  const [cat, setCat] = useState('all');
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState('xuanhuan-manju');
  const [idea, setIdea] = useState('');
  const [episodes, setEpisodes] = useState('30');
  const [minutes, setMinutes] = useState('4');
  const [aspect, setAspect] = useState('9:16 竖屏');
  const [skillContent, setSkillContent] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadErr, setLoadErr] = useState('');
  const [showPreview, setShowPreview] = useState(false);
  const cacheRef = useRef(new Map());

  const shown = useMemo(() => {
    const kw = query.trim().toLowerCase();
    return MANJU_ITEMS.filter((item) => {
      if (cat !== 'all' && item.category !== cat) return false;
      if (!kw) return true;
      return item.title.toLowerCase().includes(kw)
        || item.id.toLowerCase().includes(kw)
        || item.summary.toLowerCase().includes(kw);
    });
  }, [cat, query]);

  const current = MANJU_ITEMS.find(item => item.id === selectedId) || MANJU_ITEMS[0];

  useEffect(() => {
    const id = current.id;
    const hit = cacheRef.current.get(id);
    if (hit) {
      setSkillContent(hit);
      setLoadErr('');
      setLoading(false);
      return undefined;
    }
    const ac = new AbortController();
    setLoading(true);
    setLoadErr('');
    loadManjuSkill(id, { signal: ac.signal })
      .then((skill) => {
        cacheRef.current.set(id, skill.content);
        setSkillContent(skill.content);
      })
      .catch((err) => {
        if (err?.name === 'AbortError') return;
        setLoadErr(err?.message || '模板读取失败');
        setSkillContent('');
      })
      .finally(() => setLoading(false));
    return () => ac.abort();
  }, [current.id]);

  const composePayload = (withIdea) => {
    if (!skillContent) return '';
    if (!withIdea) return skillContent;
    const trimmedIdea = idea.trim();
    const specBits = [];
    if (episodes && episodes !== '30') specBits.push(`总集数：${episodes}集`);
    if (minutes && minutes !== '4') specBits.push(`每集约${minutes}分钟`);
    if (aspect && aspect !== '9:16 竖屏') specBits.push(`画幅：${aspect}`);
    if (!trimmedIdea && specBits.length === 0) return skillContent;
    const lines = [
      skillContent,
      '',
      '---',
      '',
      '请直接按以上模板开工，不要只回复“模板已就绪”，立即输出阶段 1 第 1 批（立项卡 + 企划案第 1–5 项）：',
    ];
    if (trimmedIdea) lines.push(`故事点子：${trimmedIdea}`);
    if (specBits.length > 0) lines.push(`指定规格：${specBits.join('，')}`);
    return lines.join('\n');
  };

  const handlePush = (withIdea) => {
    const payload = composePayload(withIdea);
    if (!payload) {
      onSay?.(loadErr || '模板还在加载中，请稍候');
      return;
    }
    onPush?.(payload, `${current.title}漫剧模板`);
  };

  return (
    <div className="wrc-manju">
      <div className="wrc-manju-head">
        <div className="wrc-seg" role="group" aria-label="题材分类">
          {MANJU_CATS.map(item => (
            <button
              key={item.id}
              type="button"
              data-on={cat === item.id ? '1' : '0'}
              onClick={() => setCat(item.id)}
            >
              {lang === 'en' ? item.labelEn : item.label}
            </button>
          ))}
        </div>
        <div className="wrc-search-box">
          <SearchIcon />
          <input
            value={query}
            placeholder={lang === 'en' ? 'Search 21 genres…' : '搜索 21 个漫剧题材…'}
            aria-label={lang === 'en' ? 'Search 21 genres' : '搜索 21 个漫剧题材'}
            onChange={e => setQuery(e.target.value)}
          />
          {query && (
            <button type="button" className="wrc-search-clear" aria-label={lang === 'en' ? 'Clear' : '清空'} onClick={() => setQuery('')}>
              <CloseIcon />
            </button>
          )}
        </div>
        <span className="wrc-canvas-meta">
          {lang === 'en' ? `${shown.length} / 21 templates` : `共 ${shown.length} / 21 个全流程模板`}
        </span>
      </div>

      <div className="wrc-manju-body">
        <div className="wrc-manju-grid" role="listbox" aria-label="漫剧题材列表">
          {shown.map(item => (
            <button
              key={item.id}
              type="button"
              role="option"
              aria-selected={item.id === current.id}
              className="wrc-manju-card"
              data-on={item.id === current.id ? '1' : '0'}
              onClick={() => setSelectedId(item.id)}
            >
              <div className="wrc-manju-card-top">
                <strong>{item.title}</strong>
                <span className="wrc-custom-tag">{item.tag}</span>
              </div>
              <p>{item.summary}</p>
            </button>
          ))}
        </div>

        <aside className="wrc-manju-detail">
          <div className="wrc-manju-detail-top">
            <div>
              <h3>{current.title}</h3>
              <p>{current.summary}</p>
            </div>
            <span className="wrc-custom-tag">{current.id}</span>
          </div>

          <label className="wrc-manju-field">
            <span>{lang === 'en' ? 'Story Idea (optional)' : '一句故事点子（留空则仅推模板，待模型就绪后再发点子）'}</span>
            <textarea
              rows={3}
              value={idea}
              placeholder="例如：废柴外门弟子捡到一块只说真话的残碑，靠拆穿全宗秘密一路逆袭…"
              onChange={e => setIdea(e.target.value)}
            />
          </label>

          <div className="wrc-manju-specs">
            <label>
              <span>集数</span>
              <select value={episodes} onChange={e => setEpisodes(e.target.value)}>
                <option value="30">30 集（默认）</option>
                <option value="12">12 集</option>
                <option value="20">20 集</option>
                <option value="60">60 集</option>
              </select>
            </label>
            <label>
              <span>单集时长</span>
              <select value={minutes} onChange={e => setMinutes(e.target.value)}>
                <option value="4">约 4 分钟（默认）</option>
                <option value="2">约 2 分钟</option>
                <option value="3">约 3 分钟</option>
                <option value="5">约 5 分钟</option>
              </select>
            </label>
            <label>
              <span>画幅</span>
              <select value={aspect} onChange={e => setAspect(e.target.value)}>
                <option value="9:16 竖屏">9:16 竖屏</option>
                <option value="16:9 横屏">16:9 横屏</option>
                <option value="21:9 电影">21:9 电影</option>
              </select>
            </label>
          </div>

          <div className="wrc-manju-actions">
            <button
              type="button"
              className="wrc-refresh-btn wrc-btn-primary"
              disabled={loading || !skillContent}
              onClick={() => handlePush(true)}
            >
              {idea.trim() ? '推模板 + 点子到对话框' : '推到 DeepSeek 对话框'}
            </button>
            {idea.trim() && (
              <button
                type="button"
                className="wrc-refresh-btn"
                disabled={loading || !skillContent}
                onClick={() => handlePush(false)}
              >
                仅推模板
              </button>
            )}
            <button
              type="button"
              className="wrc-refresh-btn"
              disabled={loading || !skillContent}
              onClick={() => copyText(composePayload(true), () => onSay?.('已复制漫剧模板到剪贴板'))}
            >
              复制完整 SKILL
            </button>
            <button
              type="button"
              className="wrc-refresh-btn"
              onClick={() => setShowPreview(v => !v)}
            >
              {showPreview ? '收起正文' : `查看正文${skillContent ? `（${Math.round(skillContent.length / 100) / 10}k 字）` : ''}`}
            </button>
          </div>

          <div className="wrc-manju-cmds">
            <span>常用指令：</span>
            {QUICK_COMMANDS.map(cmd => (
              <button
                key={cmd.label}
                type="button"
                onClick={() => onPush?.(cmd.text, `指令「${cmd.label}」`)}
              >
                {cmd.label}
              </button>
            ))}
          </div>

          {loadErr ? <p className="wrc-custom-err">{loadErr}</p> : null}

          {showPreview && (
            <pre className="wrc-manju-preview">
              {loading ? '正在加载模板正文…' : (skillContent || '暂无正文')}
            </pre>
          )}
        </aside>
      </div>
    </div>
  );
};
