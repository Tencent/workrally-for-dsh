import { Button } from '@deepseek-ai/dsh-client-ui-primitives';
import React, { useEffect, useRef, useState } from 'react';

import { kindLabel, paramRows, resolveDerived, resolveSources, revisionDraft, timeLabel } from './format.js';
import { BackIcon, BookmarkFilledIcon, BookmarkIcon, CopyIcon, EditIcon, InsertIcon, LayersIcon, PlayIcon } from './icons.js';

const copyFallback = (text) => {
  const area = document.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.style.position = 'fixed';
  area.style.left = '-9999px';
  document.body.appendChild(area);
  area.select();
  try { document.execCommand('copy'); } finally { area.remove(); }
};

const Stage = ({ item }) => {
  if (item.mediaType === 'video') return <video src={item.src} controls playsInline preload="metadata" />;
  if (item.mediaType === 'audio') return <audio src={item.src} controls preload="metadata" />;
  return <img src={item.src} alt={item.prompt || '生成结果'} />;
};

const SourceThumb = ({ source, onOpen }) => {
  const inner = source.mediaType === 'video'
    ? <video src={source.src} muted preload="metadata" playsInline />
    : <img src={source.src} alt="" loading="lazy" />;
  if (!source.itemId) return <span className="wr-sources__item" data-link="false">{inner}</span>;
  return (
    <button type="button" className="wr-sources__item" data-link="true" title="查看这个参考素材" onClick={() => onOpen(source.itemId)}>
      {inner}
    </button>
  );
};

/**
 * 成果详情：大图预览 + 提示词、参数、参考素材；操作只写入当前会话的输入框，不发送、不生成。
 */
export const Detail = ({
  item,
  items,
  canPlace,
  onBack,
  onOpen,
  onAttach,
  onDraft,
  onSaveRecipe,
  isSavedRecipe = false,
  onToggleTray,
  inTray = false,
}) => {
  const [result, setResult] = useState(null);
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  useEffect(() => setResult(null), [item.id]);
  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape') onBack?.();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onBack]);

  const report = (text, tone = 'ok') => {
    setResult({ text, tone });
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setResult(null), 4000);
  };
  const run = (label, work) => {
    Promise.resolve().then(work).then(() => report(label)).catch((error) => report(error?.message || '操作失败', 'error'));
  };
  const copy = () => run('提示词已复制', () => {
    if (navigator.clipboard?.writeText) {
      return navigator.clipboard.writeText(item.prompt).catch(() => copyFallback(item.prompt));
    }
    copyFallback(item.prompt);
    return undefined;
  });

  const params = paramRows(item);
  const sources = resolveSources(item, items);
  const derived = resolveDerived(item, items);
  const meta = [kindLabel(item.mediaType), timeLabel(item.at)].filter(Boolean).join(' · ');

  return (
    <>
      <div className="wr-head">
        <Button variant="ghost" size="sm" icon={<BackIcon />} onClick={onBack} aria-label="返回">返回</Button>
        <div className="wr-head__text">
          <p className="wr-head__sub">{meta}</p>
        </div>
      </div>
      <div className="wr-body">
        <div className="wr-detail">
          <div className="wr-detail__stage"><Stage item={item} /></div>
          <div className="wr-detail__aside">
            {item.prompt && (
              <section className="wr-block">
                <h3 className="wr-block__label">提示词</h3>
                <p className="wr-block__prompt">{item.prompt}</p>
              </section>
            )}
            {params.length > 0 && (
              <section className="wr-block">
                <h3 className="wr-block__label">参数</h3>
                <dl className="wr-params">
                  {params.map(row => (
                    <React.Fragment key={row.key}>
                      <dt>{row.label}</dt>
                      <dd>{row.value}</dd>
                    </React.Fragment>
                  ))}
                </dl>
              </section>
            )}
            {sources.length > 0 && (
              <section className="wr-block">
                <h3 className="wr-block__label">参考素材（上游 · {sources.length}）</h3>
                <div className="wr-sources">
                  {sources.map(source => <SourceThumb key={source.key} source={source} onOpen={onOpen} />)}
                </div>
              </section>
            )}
            {derived.length > 0 && (
              <section className="wr-block">
                <h3 className="wr-block__label">由此衍生（下游 · {derived.length}）</h3>
                <div className="wr-sources">
                  {derived.map(child => (
                    <button
                      key={child.key}
                      type="button"
                      className="wr-sources__item"
                      data-link="true"
                      title={child.prompt || '查看衍生作品'}
                      onClick={() => onOpen(child.itemId)}
                    >
                      {child.mediaType === 'video' ? (
                        <>
                          {child.src
                            ? <video src={child.src} muted preload="metadata" playsInline />
                            : <span className="wr-sources__glyph">视频</span>}
                          <span className="wr-sources__badge"><PlayIcon width={10} height={10} /></span>
                        </>
                      ) : (
                        <img src={child.src} alt="" loading="lazy" />
                      )}
                    </button>
                  ))}
                </div>
              </section>
            )}
            <div className="wr-actions">
              {item.mediaType === 'image' && (
                <Button variant="primary" size="sm" icon={<InsertIcon />} disabled={!canPlace} onClick={() => run('已放进输入框', () => onAttach(item))}>放进对话</Button>
              )}
              {item.mediaType === 'video' && (
                <Button variant="primary" size="sm" icon={<InsertIcon />} disabled={!canPlace} onClick={() => run('已放进输入框', () => onDraft(item, item.url || item.prompt || '', false))}>放进对话</Button>
              )}
              <Button variant="outline" size="sm" icon={<EditIcon />} disabled={!canPlace} onClick={() => run('已填入输入框', () => onDraft(item, revisionDraft(item), item.mediaType === 'image'))}>基于此继续改</Button>
              {onToggleTray && item.mediaType === 'image' && (
                <Button variant={inTray ? 'primary' : 'outline'} size="sm" icon={<LayersIcon />} onClick={() => onToggleTray(item)}>
                  {inTray ? '已在创作篮' : '+ 创作篮'}
                </Button>
              )}
              {item.prompt && <Button variant="ghost" size="sm" icon={<CopyIcon />} onClick={copy}>复制提示词</Button>}
              {onSaveRecipe && item.prompt && (
                <Button
                  variant="ghost"
                  size="sm"
                  icon={isSavedRecipe ? <BookmarkFilledIcon /> : <BookmarkIcon />}
                  onClick={() => run('已收藏到配方库', () => onSaveRecipe(item))}
                >
                  {isSavedRecipe ? '已收藏' : '收藏配方'}
                </Button>
              )}
              <p className="wr-actions__hint">{canPlace ? '内容只会放进输入框，不会自动发送，也不会触发生成。' : '请先打开一个对话，才能把内容放进输入框。'}</p>
              {result && <p className="wr-actions__result" role="status" data-tone={result.tone}>{result.text}</p>}
            </div>
          </div>
        </div>
      </div>
    </>
  );
};
