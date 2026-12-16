import { Button, StateDot } from '@deepseek-ai/dsh-client-ui-primitives';
import React, { useEffect, useRef, useState } from 'react';

import { BackIcon, CopyIcon, InsertIcon, PlayIcon } from './icons.js';
import { loadPlaza } from './store.js';

let rememberedPlaza = null;

export const usePlaza = (enabled) => {
  const [state, setState] = useState(() => ({ collections: rememberedPlaza || [], loading: !rememberedPlaza, error: '' }));
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!enabled || rememberedPlaza) return undefined;
    const controller = new AbortController();
    // 刷新全部时保留当前合集，避免货架先被清空再重填。
    setState(previous => ({ collections: previous.collections, loading: true, error: '' }));
    loadPlaza({ signal: controller.signal })
      .then((collections) => {
        rememberedPlaza = collections;
        setState({ collections, loading: false, error: '' });
      })
      .catch((error) => {
        if (error?.name !== 'AbortError') setState(previous => ({ collections: previous.collections, loading: false, error: error?.message || '读取失败' }));
      });
    return () => controller.abort();
  }, [enabled, attempt]);
  return { ...state, retry: () => setAttempt(count => count + 1), refresh: () => { rememberedPlaza = null; setAttempt(count => count + 1); } };
};

const PlazaItemCard = ({ item, canPlace, onOpen, onPush }) => {
  const video = useRef(null);
  const [pushed, setPushed] = useState(false);
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const play = () => { video.current?.play?.()?.catch?.(() => {}); };
  const pause = () => { video.current?.pause?.(); };
  const push = (event) => {
    event.stopPropagation();
    Promise.resolve()
      .then(() => onPush(item.prompt || item.description || item.title))
      .then(() => {
        setPushed(true);
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => setPushed(false), 1800);
      })
      .catch(() => {});
  };
  return (
    <div className="wr-plaza-item" onMouseEnter={play} onMouseLeave={pause}>
      <button type="button" className="wr-card wr-idea wr-plaza-item__pick" onClick={() => onOpen(item)}>
        <span className="wr-card__media wr-idea__media">
          {item.video
            ? <video ref={video} src={`${item.video}#t=0.5`} poster={item.cover || ''} muted loop playsInline preload="metadata" tabIndex={-1} />
            : item.cover
              ? <img src={item.cover} alt="" loading="lazy" decoding="async" draggable={false} />
              : <span className="wr-card__glyph">{item.category}</span>}
          {item.video && <span className="wr-card__badge"><PlayIcon width={12} height={12} /></span>}
        </span>
        <p className="wr-card__prompt wr-idea__title">{item.title}</p>
        <p className="wr-card__caption">{item.category}</p>
      </button>
      <Button variant="outline" size="sm" icon={<InsertIcon />} disabled={!canPlace} onClick={push}>
        {pushed ? '已推到对话框' : '推到对话框'}
      </Button>
    </div>
  );
};

export const PlazaSection = ({ state, activeCollectionId, onSelectCollection, canPlace, onOpenItem, onPushDraft }) => {
  const { collections, loading, error, retry } = state;
  const rowRef = useRef(null);
  if (loading) return <p className="wr-note wr-note--quiet" role="status">正在读取模版库…</p>;
  if (error) {
    return (
      <div className="wr-note" role="status">
        <span className="wr-note__dot"><StateDot state="error" /></span>
        <span className="wr-note__text">{error}</span>
        <Button variant="ghost" size="sm" className="wr-note__action" onClick={retry}>重试</Button>
      </div>
    );
  }
  if (!collections.length) return null;
  const activeCollection = collections.find(col => col.id === activeCollectionId);

  return (
    <section className="wr-section">
      <div className="wr-section__head">
        <h3 className="wr-section__title">模版库<span className="wr-section__count">{collections.length}</span></h3>
        <div className="wr-section__tools">
          <button
            type="button"
            className="wr-plaza-arrow"
            onClick={() => { if (rowRef.current) rowRef.current.scrollLeft += 240; }}
            aria-label="更多合集"
            title="向右查看更多合集"
          >
            ›
          </button>
        </div>
      </div>
      <div className="wr-plaza-row" ref={rowRef}>
        {collections.map((col) => {
          const on = col.id === activeCollectionId;
          return (
            <button
              key={col.id}
              type="button"
              className="wr-plaza-card"
              data-active={on}
              aria-expanded={on}
              onClick={() => onSelectCollection(on ? '' : col.id)}
            >
              <span className="wr-plaza-card__count">{col.count}</span>
              <span className="wr-plaza-card__copy">
                <span className="wr-plaza-card__title">{col.title}</span>
                {col.desc && <span className="wr-plaza-card__desc">{col.desc}</span>}
              </span>
              {col.covers?.length > 0 && (
                <span className="wr-plaza-card__fan">
                  {col.covers.slice(0, 3).map(src => <img key={src} src={src} alt="" loading="lazy" decoding="async" draggable={false} />)}
                </span>
              )}
            </button>
          );
        })}
      </div>
      {activeCollection && (
        <div className="wr-plaza-shelf">
          <div className="wr-section__head">
            <h4 className="wr-section__title">
              {activeCollection.title}
              <span className="wr-section__count">{activeCollection.items.length}</span>
            </h4>
            <div className="wr-section__tools">
              <Button variant="ghost" size="sm" onClick={() => onSelectCollection('')}>收起</Button>
            </div>
          </div>
          <div className="wr-grid wr-grid--ideas">
            {activeCollection.items.map(item => (
              <PlazaItemCard
                key={item.id}
                item={item}
                canPlace={canPlace}
                onOpen={picked => onOpenItem({ ...picked, collectionTitle: activeCollection.title })}
                onPush={onPushDraft}
              />
            ))}
          </div>
        </div>
      )}
    </section>
  );
};

export const PlazaItemDetail = ({ item, canPlace, onBack, onDraft }) => {
  const [result, setResult] = useState(null);
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  useEffect(() => setResult(null), [item.id]);

  const run = (label, work) => {
    const report = (text, tone) => {
      setResult({ text, tone });
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setResult(null), 3500);
    };
    Promise.resolve().then(work).then(() => report(label, 'ok')).catch(err => report(err?.message || '操作失败', 'error'));
  };
  const draft = item.prompt || item.description || item.title;

  return (
    <>
      <div className="wr-head">
        <Button variant="ghost" size="sm" icon={<BackIcon />} onClick={onBack} aria-label="返回">返回</Button>
        <div className="wr-head__text">
          <p className="wr-head__sub">模版库 · {item.collectionTitle || item.category}</p>
        </div>
      </div>
      <div className="wr-body">
        <div className="wr-detail">
          {(item.video || item.cover) && (
            <div className="wr-detail__stage">
              {item.video
                ? <video key={item.id} src={item.video} poster={item.cover || ''} controls autoPlay muted loop playsInline />
                : <img src={item.cover} alt={item.title} />}
            </div>
          )}
          <div className="wr-detail__aside">
            <section className="wr-block">
              <h3 className="wr-idea-title">{item.title}</h3>
              {item.description && <p className="wr-idea-desc">{item.description}</p>}
            </section>
            <section className="wr-block">
              <h3 className="wr-block__label">模板提示词</h3>
              <p className="wr-block__prompt">{draft}</p>
            </section>
            <div className="wr-actions">
              <Button variant="primary" size="sm" icon={<InsertIcon />} disabled={!canPlace} onClick={() => run('已推到对话框', () => onDraft(draft))}>
                推到对话框
              </Button>
              <Button variant="ghost" size="sm" icon={<CopyIcon />} onClick={() => run('提示词已复制', () => navigator.clipboard.writeText(draft))}>
                复制提示词
              </Button>
              <p className="wr-actions__hint">
                {canPlace
                  ? '提示词只会写入当前会话输入框，不会自动发送。'
                  : '请先打开一个对话，才能把模版推到输入框。'}
              </p>
              {result && <p className="wr-actions__result" role="status" data-tone={result.tone}>{result.text}</p>}
            </div>
          </div>
        </div>
      </div>
    </>
  );
};
