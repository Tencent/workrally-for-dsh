import { Button, Pill, StateDot } from '@deepseek-ai/dsh-client-ui-primitives';
import React, { useEffect, useRef, useState } from 'react';

import { ideaDraft, promptBody } from './format.js';
import { BackIcon, CopyIcon, InsertIcon, PlayIcon } from './icons.js';
import { loadInspiration } from './store.js';

let remembered = null;

/** 首次切到「灵感」时读取一次；同一窗口内切换标签不重复请求。 */
export const useInspiration = (enabled) => {
  const [state, setState] = useState(() => ({ items: remembered || [], loading: !remembered, error: '' }));
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!enabled || remembered) return undefined;
    const controller = new AbortController();
    setState(previous => ({ items: previous.items, loading: true, error: '' }));
    loadInspiration({ signal: controller.signal })
      .then((items) => {
        remembered = items;
        setState({ items, loading: false, error: '' });
      })
      .catch((error) => {
        if (error?.name !== 'AbortError') setState(previous => ({ items: previous.items, loading: false, error: error?.message || '读取失败' }));
      });
    return () => controller.abort();
  }, [enabled, attempt]);
  return { ...state, retry: () => setAttempt(count => count + 1), refresh: () => { remembered = null; setAttempt(count => count + 1); } };
};

/** 悬停或聚焦时播放成片，平时停在首帧，避免一屏视频同时解码。 */
const IdeaCard = ({ item, onOpen }) => {
  const video = useRef(null);
  const play = () => { video.current?.play?.()?.catch?.(() => {}); };
  const pause = () => { video.current?.pause?.(); };
  return (
    <button
      type="button"
      className="wr-card wr-idea"
      title={item.description || item.title}
      onClick={() => onOpen(item.id)}
      onMouseEnter={play}
      onMouseLeave={pause}
      onFocus={play}
      onBlur={pause}
    >
      <span className="wr-card__media wr-idea__media">
        {item.video
          ? <video ref={video} src={`${item.video}#t=0.5`} muted loop playsInline preload="metadata" tabIndex={-1} />
          : item.images[0] && <img src={item.images[0]} alt="" loading="lazy" decoding="async" draggable={false} />}
        {item.video && <span className="wr-card__badge"><PlayIcon width={12} height={12} /></span>}
      </span>
      <p className="wr-card__prompt wr-idea__title">{item.title}</p>
      <p className="wr-card__caption">{item.category}</p>
    </button>
  );
};

/** 灵感列表：按分类筛选的模板网格。 */
export const IdeaList = ({ state, category, onCategory, onOpen }) => {
  const { items, loading, error, retry } = state;
  if (loading) return <p className="wr-note wr-note--quiet" role="status">正在读取灵感…</p>;
  if (error) {
    return (
      <div className="wr-note" role="status">
        <span className="wr-note__dot"><StateDot state="error" /></span>
        <span className="wr-note__text">{error}</span>
        <Button variant="ghost" size="sm" className="wr-note__action" onClick={retry}>重试</Button>
      </div>
    );
  }
  if (!items.length) {
    return (
      <div className="wr-empty">
        <p className="wr-empty__title">还没有灵感</p>
        <p className="wr-empty__text">模板上新后会出现在这里。</p>
      </div>
    );
  }
  const categories = [...new Set(items.map(item => item.category))];
  const shown = category === 'all' ? items : items.filter(item => item.category === category);
  return (
    <section className="wr-section">
      <div className="wr-section__head">
        <h3 className="wr-section__title">精选模板<span className="wr-section__count">{shown.length}</span></h3>
        {categories.length > 1 && (
          <div className="wr-section__tools" role="group" aria-label="按分类筛选">
            {['all', ...categories].map(name => (
              <Pill key={name} active={category === name} onClick={() => onCategory(name)}>
                {name === 'all' ? '全部' : name}
              </Pill>
            ))}
          </div>
        )}
      </div>
      <div className="wr-grid wr-grid--ideas">
        {shown.map(item => <IdeaCard key={item.id} item={item} onOpen={onOpen} />)}
      </div>
    </section>
  );
};

/**
 * 灵感详情：成片、简介、参考素材与提示词。
 * 「去生成」只把提示词写进输入框，由用户确认后再发送。
 */
export const IdeaDetail = ({ item, canPlace, onBack, onDraft }) => {
  const [result, setResult] = useState(null);
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  useEffect(() => setResult(null), [item.id]);

  const run = (label, work) => {
    const report = (text, tone) => {
      setResult({ text, tone });
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setResult(null), 4000);
    };
    Promise.resolve().then(work).then(() => report(label, 'ok')).catch(error => report(error?.message || '操作失败', 'error'));
  };
  const draft = ideaDraft(item);

  return (
    <>
      <div className="wr-head">
        <Button variant="ghost" size="sm" icon={<BackIcon />} onClick={onBack} aria-label="返回">返回</Button>
        <div className="wr-head__text">
          <p className="wr-head__sub">灵感 · {item.category}</p>
        </div>
      </div>
      <div className="wr-body">
        <div className="wr-detail">
          <div className="wr-detail__stage">
            {item.video
              ? <video key={item.id} src={item.video} controls autoPlay muted loop playsInline />
              : item.images[0] && <img src={item.images[0]} alt={item.title} />}
          </div>
          <div className="wr-detail__aside">
            <section className="wr-block">
              <h3 className="wr-idea-title">{item.title}</h3>
              {item.description && <p className="wr-idea-desc">{item.description}</p>}
            </section>
            {item.images.length > 0 && (
              <section className="wr-block">
                <h3 className="wr-block__label">参考素材</h3>
                <div className="wr-sources">
                  {item.images.map(src => (
                    <span key={src} className="wr-sources__item" data-link="false"><img src={src} alt="" loading="lazy" /></span>
                  ))}
                </div>
              </section>
            )}
            <section className="wr-block">
              <h3 className="wr-block__label">提示词</h3>
              <p className="wr-block__prompt">{promptBody(item.prompt)}</p>
            </section>
            <div className="wr-actions">
              <Button variant="primary" size="sm" icon={<InsertIcon />} disabled={!canPlace} onClick={() => run('已填入输入框', () => onDraft(draft))}>
                去生成
              </Button>
              <Button variant="ghost" size="sm" icon={<CopyIcon />} onClick={() => run('提示词已复制', () => navigator.clipboard.writeText(draft))}>
                复制提示词
              </Button>
              <p className="wr-actions__hint">
                {canPlace
                  ? '提示词和参考素材链接会填进输入框，发送后开始生成；生成会消耗 WorkRally 积分。'
                  : '请先打开一个对话，才能把灵感放进输入框。'}
              </p>
              {result && <p className="wr-actions__result" role="status" data-tone={result.tone}>{result.text}</p>}
            </div>
          </div>
        </div>
      </div>
    </>
  );
};
