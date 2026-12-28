import React, { useEffect, useMemo, useRef, useState } from 'react';

import { CloseIcon, SearchIcon } from './icons.js';

export const CommandPalette = ({ open, onClose, lang = 'zh', commands = [] }) => {
  const [query, setQuery] = useState('');
  const [cursor, setCursor] = useState(0);
  const inputRef = useRef(null);
  const listRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    setQuery('');
    setCursor(0);
    const id = window.requestAnimationFrame(() => inputRef.current?.focus?.());
    return () => window.cancelAnimationFrame(id);
  }, [open]);

  const matched = useMemo(() => {
    const kw = query.trim().toLowerCase();
    const filtered = !kw
      ? commands
      : commands.filter((cmd) => {
        const hay = `${cmd.title || ''} ${cmd.sub || ''} ${cmd.group || ''} ${cmd.keywords || ''}`.toLowerCase();
        return hay.includes(kw);
      });
    return filtered.slice(0, 32);
  }, [commands, query]);

  useEffect(() => {
    setCursor(prev => (matched.length === 0 ? 0 : Math.min(prev, matched.length - 1)));
  }, [matched.length]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => {
      if (event.isComposing || event.defaultPrevented) return;
      if (event.target !== inputRef.current && (event.key !== 'Escape' || !listRef.current?.parentElement.contains(event.target))) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      } else if (event.key === 'ArrowDown') {
        event.preventDefault();
        setCursor(c => (matched.length ? (c + 1) % matched.length : 0));
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        setCursor(c => (matched.length ? (c - 1 + matched.length) % matched.length : 0));
      } else if (event.key === 'Enter' && matched[cursor]) {
        event.preventDefault();
        const picked = matched[cursor];
        onClose();
        picked.onRun?.();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, matched, cursor, onClose]);

  useEffect(() => {
    listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [cursor, open, query]);

  if (!open) return null;

  const grouped = [];
  const seenGroup = new Map();
  matched.forEach((item, index) => {
    const groupKey = item.group || '';
    if (!seenGroup.has(groupKey)) {
      const bucket = { group: groupKey, items: [] };
      seenGroup.set(groupKey, bucket);
      grouped.push(bucket);
    }
    seenGroup.get(groupKey).items.push({ ...item, flatIndex: index });
  });

  return (
    <div
      className="wrc-cmd-backdrop"
      role="presentation"
      onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}
    >
      <div
        className="wrc-cmd-dialog"
        role="dialog"
        aria-modal="true"
        aria-label={lang === 'en' ? 'Command Palette' : '全局命令面板'}
      >
        <div className="wrc-cmd-head">
          <SearchIcon />
          <input
            ref={inputRef}
            value={query}
            placeholder={lang === 'en' ? 'Search views, canvases, templates, media, recipes, actions…' : '搜索视图、画布、模版、媒资、配方或快捷操作…'}
            aria-label={lang === 'en' ? 'Command search' : '搜索命令'}
            onChange={(e) => { setQuery(e.target.value); setCursor(0); }}
          />
          {query ? (
            <button type="button" aria-label={lang === 'en' ? 'Clear' : '清空'} className="wrc-search-clear" style={{ position: 'static' }} onClick={() => { setQuery(''); inputRef.current?.focus(); }}>
              <CloseIcon />
            </button>
          ) : null}
          <kbd className="wrc-cmd-esc">Esc</kbd>
        </div>

        <div ref={listRef} className="wrc-cmd-list" role="listbox">
          {matched.length === 0 ? (
            <p className="wrc-cmd-empty">{lang === 'en' ? 'No matching commands or assets' : '没有匹配的跳转目标或操作'}</p>
          ) : grouped.map(section => (
            <div key={section.group} className="wrc-cmd-section">
              {section.group ? <div className="wrc-cmd-group">{section.group}</div> : null}
              {section.items.map(item => (
                <button
                  key={item.id}
                  type="button"
                  role="option"
                  aria-selected={item.flatIndex === cursor}
                  className="wrc-cmd-item"
                  data-active={item.flatIndex === cursor ? '1' : '0'}
                  onMouseEnter={() => setCursor(item.flatIndex)}
                  onClick={() => { onClose(); item.onRun?.(); }}
                >
                  <span className="wrc-cmd-item-main">
                    <strong>{item.title}</strong>
                    {item.sub ? <small>{item.sub}</small> : null}
                  </span>
                  {item.badge ? <span className="wrc-custom-tag">{item.badge}</span> : null}
                </button>
              ))}
            </div>
          ))}
        </div>

        <div className="wrc-cmd-foot">
          <span>{lang === 'en' ? '↑↓ Navigate · ↵ Run · Esc Close' : '↑↓ 选择 · ↵ 执行 · Esc 关闭'}</span>
          <span>{matched.length} {lang === 'en' ? 'items' : '项'}</span>
        </div>
      </div>
    </div>
  );
};
