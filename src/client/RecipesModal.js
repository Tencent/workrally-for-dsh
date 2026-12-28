import React, { useEffect, useMemo, useState } from 'react';

import { BookmarkIcon, CloseIcon, CopyIcon, InsertIcon, PlusIcon, SearchIcon, TrashIcon, WorkflowIcon } from './icons.js';

export const RecipesModal = ({
  open,
  onClose,
  lang = 'zh',
  recipes = [],
  workflows = [],
  onUpsert,
  onRemove,
  onPush,
  canPlace = true,
  onCopy,
  onInsertToWorkflow,
}) => {
  const [query, setQuery] = useState('');
  const [activeTag, setActiveTag] = useState('');
  const [adding, setAdding] = useState(false);
  const [targetWfId, setTargetWfId] = useState('');
  const [draft, setDraft] = useState({ title: '', tags: '', modality: 'image', prompt: '' });

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (workflows.length > 0 && !workflows.some(w => w.id === targetWfId)) {
      setTargetWfId(workflows[0].id);
    }
  }, [workflows, targetWfId]);

  const allTags = useMemo(() => {
    const seen = new Set();
    const out = [];
    for (const r of recipes) {
      for (const tag of (r.tags || [])) {
        if (tag && !seen.has(tag)) {
          seen.add(tag);
          out.push(tag);
        }
      }
    }
    return out;
  }, [recipes]);

  const shown = useMemo(() => {
    const kw = query.trim().toLowerCase();
    return recipes.filter((item) => {
      if (activeTag && !(item.tags || []).includes(activeTag)) return false;
      if (!kw) return true;
      const hay = `${item.title || ''} ${item.prompt || ''} ${(item.tags || []).join(' ')}`.toLowerCase();
      return hay.includes(kw);
    });
  }, [recipes, activeTag, query]);

  if (!open) return null;

  const submitDraft = (event) => {
    event.preventDefault();
    if (!draft.prompt.trim()) return;
    onUpsert?.(draft);
    setDraft({ title: '', tags: '', modality: 'image', prompt: '' });
    setAdding(false);
  };

  return (
    <div
      className="wrc-asset-detail"
      role="presentation"
      onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}
    >
      <div
        className="wrc-asset-detail-card wrc-recipes-dialog"
        role="dialog"
        aria-modal="true"
        aria-label={lang === 'en' ? 'Prompt Recipes' : '个人提示词配方收藏夹'}
      >
        <div className="wrc-asset-detail-head">
          <div className="wrc-page-head-left">
            <h2 className="wrc-asset-detail-title">{lang === 'en' ? 'Prompt Recipes' : '提示词配方收藏夹'}</h2>
            <span className="wrc-canvas-meta">{recipes.length}</span>
          </div>
          <div className="wrc-page-head-right">
            <button type="button" className="wrc-refresh-btn wrc-btn-primary" onClick={() => setAdding(v => !v)}>
              <PlusIcon />
              <span>{adding ? (lang === 'en' ? 'Cancel' : '收起') : (lang === 'en' ? 'New Recipe' : '新建配方')}</span>
            </button>
            <button type="button" className="wrc-asset-detail-close" onClick={onClose}>
              <CloseIcon />
              <span>{lang === 'en' ? 'Close' : '关闭'}</span>
            </button>
          </div>
        </div>

        {adding && (
          <form className="wrc-recipe-form" onSubmit={submitDraft}>
            <div className="wrc-custom-form-grid">
              <label>
                <span>{lang === 'en' ? 'Title' : '配方标题'}</span>
                <input
                  value={draft.title}
                  placeholder={lang === 'en' ? 'e.g. Moody neon portrait' : '如：王家卫港风霓虹人像'}
                  onChange={e => setDraft(prev => ({ ...prev, title: e.target.value }))}
                />
              </label>
              <label>
                <span>{lang === 'en' ? 'Tags (comma-separated)' : '标签（逗号/空格分隔）'}</span>
                <input
                  value={draft.tags}
                  placeholder={lang === 'en' ? 'portrait, 35mm, warm' : '人像, 胶片, 暖光'}
                  onChange={e => setDraft(prev => ({ ...prev, tags: e.target.value }))}
                />
              </label>
              <label>
                <span>{lang === 'en' ? 'Type' : '适用类型'}</span>
                <select value={draft.modality} onChange={e => setDraft(prev => ({ ...prev, modality: e.target.value }))}>
                  <option value="image">{lang === 'en' ? 'Image' : '生图'}</option>
                  <option value="video">{lang === 'en' ? 'Video' : '视频'}</option>
                  <option value="">{lang === 'en' ? 'General' : '通用'}</option>
                </select>
              </label>
              <label className="wrc-custom-wide">
                <span>{lang === 'en' ? 'Prompt' : '提示词正文'}</span>
                <textarea
                  rows={3}
                  value={draft.prompt}
                  placeholder={lang === 'en' ? 'Paste or write your reusable prompt…' : '填写或粘贴常用提示词公式…'}
                  onChange={e => setDraft(prev => ({ ...prev, prompt: e.target.value }))}
                />
              </label>
            </div>
            <div className="wrc-custom-form-actions">
              <button type="submit" className="wrc-refresh-btn wrc-btn-primary">
                {lang === 'en' ? 'Save Recipe' : '保存配方'}
              </button>
            </div>
          </form>
        )}

        <div className="wrc-recipes-toolbar">
          <div className="wrc-search-box">
            <SearchIcon />
            <input
              value={query}
              placeholder={lang === 'en' ? 'Search saved recipes…' : '搜索配方标题、关键词或标签'}
              onChange={e => setQuery(e.target.value)}
            />
            {query && (
              <button type="button" className="wrc-search-clear" onClick={() => setQuery('')}>
                <CloseIcon />
              </button>
            )}
          </div>
          {allTags.length > 0 && (
            <div className="wrc-recipe-tags">
              <button
                type="button"
                className="wrc-costume-chip"
                data-on={!activeTag ? '1' : '0'}
                onClick={() => setActiveTag('')}
              >
                {lang === 'en' ? 'All' : '全部'}
              </button>
              {allTags.map(tag => (
                <button
                  key={tag}
                  type="button"
                  className="wrc-costume-chip"
                  data-on={activeTag === tag ? '1' : '0'}
                  onClick={() => setActiveTag(cur => (cur === tag ? '' : tag))}
                >
                  {tag}
                </button>
              ))}
            </div>
          )}
          {workflows.length > 0 && (
            <label className="wrc-recipe-wf-target">
              <span>{lang === 'en' ? 'Target workflow' : '插入到'}</span>
              <select value={targetWfId} onChange={e => setTargetWfId(e.target.value)}>
                {workflows.map(wf => (
                  <option key={wf.id} value={wf.id}>{wf.name}</option>
                ))}
              </select>
            </label>
          )}
        </div>

        {shown.length === 0 ? (
          <div className="wrc-empty-card" style={{ margin: '18px auto' }}>
            <span className="wrc-empty-card__icon"><BookmarkIcon /></span>
            <h3>{recipes.length === 0 ? (lang === 'en' ? 'No saved recipes yet' : '还没有收藏提示词配方') : (lang === 'en' ? 'No matching recipes' : '没有匹配的配方')}</h3>
            <p>
              {recipes.length === 0
                ? (lang === 'en' ? 'Bookmark any prompt from Templates, Library shots, Media items, or create one above.' : '可以在模板库、片库或媒资详情里点「收藏配方」，或点击上方「新建配方」沉淀常用提示词。')
                : (lang === 'en' ? 'Try clearing the search filter.' : '试试切换标签或清空搜索词。')}
            </p>
          </div>
        ) : (
          <div className="wrc-recipe-list">
            {shown.map(recipe => (
              <article key={recipe.id} className="wrc-recipe-card">
                <div className="wrc-recipe-card-head">
                  {recipe.thumb ? <img className="wrc-recipe-thumb" src={recipe.thumb} alt="" loading="lazy" /> : null}
                  <div className="wrc-recipe-title-wrap">
                    <strong>{recipe.title}</strong>
                    <div className="wrc-meta-chips" style={{ marginTop: 4 }}>
                      {recipe.modality ? <span className="wrc-meta-chip">{recipe.modality}</span> : null}
                      {(recipe.tags || []).map(tag => (
                        <span key={tag} className="wrc-meta-chip">{tag}</span>
                      ))}
                    </div>
                  </div>
                </div>
                <p className="wrc-recipe-prompt">{recipe.prompt}</p>
                <div className="wrc-recipe-ops">
                  <button
                    type="button"
                    className="wrc-refresh-btn wrc-btn-primary"
                    onClick={() => { if (onPush?.(recipe)) onClose(); }}
                  >
                    <InsertIcon />
                    <span>{canPlace ? (lang === 'en' ? 'Add to draft' : '写入草稿') : (lang === 'en' ? 'Copy prompt' : '复制提示词')}</span>
                  </button>
                  <button type="button" className="wrc-refresh-btn" onClick={() => onCopy?.(recipe.prompt)}>
                    <CopyIcon />
                    <span>{lang === 'en' ? 'Copy' : '复制'}</span>
                  </button>
                  {workflows.length > 0 && (
                    <button
                      type="button"
                      className="wrc-refresh-btn"
                      onClick={() => onInsertToWorkflow?.(recipe, targetWfId || workflows[0].id)}
                    >
                      <WorkflowIcon />
                      <span>{lang === 'en' ? 'Add to Workflow' : '插入工作流'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    className="wrc-refresh-btn wrc-btn-danger"
                    style={{ marginLeft: 'auto' }}
                    onClick={() => onRemove?.(recipe.id)}
                  >
                    <TrashIcon />
                    <span>{lang === 'en' ? 'Delete' : '删除'}</span>
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
