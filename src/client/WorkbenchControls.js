import React, { memo, useEffect, useState } from 'react';
import { loadUntilCleanup } from './workbenchRequests.js';

// 只让当前模式的正文参与拼装，切换模式后第一次渲染也不能拿到旧正文。
export const useSkill = (id, load) => {
  const [cache, setCache] = useState(() => new Map());
  const [failure, setFailure] = useState(null);
  const skillContent = cache.get(id) || '';
  const loadErr = failure?.id === id ? failure.message : '';
  useEffect(() => {
    setFailure(null);
    if (skillContent) return;
    return loadUntilCleanup(load, id, ({ content }) => {
      if (typeof content !== 'string' || !content.trim()) throw new Error('模板正文为空');
      setCache(prev => new Map(prev).set(id, content));
    }, err => setFailure({ id, message: err?.message || '模板读取失败' }));
  }, [id, load, skillContent]);
  return { skillContent, loadErr, loading: !skillContent && !loadErr };
};

export const ModeGrid = memo(function ModeGrid({ items, current, onSelect, label, lang }) {
  return (
    <div className="wrc-manju-grid" role="listbox" aria-label={label}>
      {items.map(item => (
        <button
          key={item.id}
          type="button"
          role="option"
          aria-selected={item.id === current.id}
          className="wrc-manju-card"
          data-on={item.id === current.id ? '1' : '0'}
          onClick={() => onSelect(item.id)}
        >
          <div className="wrc-manju-card-top">
            <strong>{lang === 'en' ? item.titleEn : item.title}</strong>
            <span className="wrc-custom-tag">{item.tag}</span>
          </div>
          <p>{item.summary}</p>
        </button>
      ))}
    </div>
  );
});

export const QuickCommands = memo(function QuickCommands({ commands, prefix, onPush }) {
  return (
    <div className="wrc-manju-cmds">
      <span>{prefix ? '快捷指令：' : '常用指令：'}</span>
      {commands.map(({ label, text }) => (
        <button key={label} type="button" onClick={() => onPush?.(text, prefix ? `${prefix} · ${label}` : `指令「${label}」`)}>
          {label}
        </button>
      ))}
    </div>
  );
});
