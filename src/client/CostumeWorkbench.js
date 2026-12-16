import React, { useEffect, useMemo, useRef, useState } from 'react';

import { buildTryonPrompt, filterCostumeItems } from './costumeHelpers.js';
import { CloseIcon, SearchIcon } from './icons.js';
import { loadNvzhuang } from './store.js';

const PAGE_SIZE = 24;

const LIBS = [
  { id: 'real', label: '写实服装', labelEn: 'Realistic', countHint: 1407 },
  { id: 'anime', label: '二次元动漫', labelEn: 'Anime', countHint: 1320 },
  { id: 'portrait', label: 'AI 模特库', labelEn: 'AI Models', countHint: 1499 },
];

const PORTRAIT_SECS = [
  { id: '', label: '全部视角', labelEn: 'All Views' },
  { id: 'face', label: '脸部特写', labelEn: 'Face Close-up' },
  { id: 'styling', label: '全身造型', labelEn: 'Full Styling' },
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

const FallbackImg = ({ src, fallbacks = [], alt = '', loading }) => {
  const candidates = useMemo(
    () => [src, ...(Array.isArray(fallbacks) ? fallbacks : [])].filter(Boolean),
    [src, fallbacks],
  );
  const [idx, setIdx] = useState(0);
  useEffect(() => { setIdx(0); }, [src]);
  const current = candidates[idx] || '';
  if (!current) return null;
  return (
    <img
      src={current}
      alt={alt}
      loading={loading}
      referrerPolicy="no-referrer"
      onError={() => {
        if (idx + 1 < candidates.length) setIdx(i => i + 1);
      }}
    />
  );
};

export const CostumeWorkbench = ({ lang = 'zh', onPush, onSay }) => {
  const [lib, setLib] = useState('real');
  const [cat, setCat] = useState('');
  const [sec, setSec] = useState('');
  const [queryDraft, setQueryDraft] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [reloadSeq, setReloadSeq] = useState(0);
  const [data, setData] = useState({ lib: 'real', total: 0, categories: [], items: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [pickedOutfit, setPickedOutfit] = useState(null);
  const [pickedModel, setPickedModel] = useState(null);
  const [sceneNote, setSceneNote] = useState('');
  const [inspectItem, setInspectItem] = useState(null);
  const cacheRef = useRef(new Map());

  useEffect(() => {
    const cached = cacheRef.current.get(lib);
    if (cached && cached.items?.length > 0) {
      setData(cached);
      setLoading(false);
      setError('');
      return undefined;
    }
    const ac = new AbortController();
    setLoading(true);
    setError('');
    loadNvzhuang(lib, { signal: ac.signal })
      .then((res) => {
        if (ac.signal.aborted) return;
        if (res.items?.length > 0) cacheRef.current.set(lib, res);
        setData(res);
        setLoading(false);
      })
      .catch((err) => {
        if (ac.signal.aborted || err?.name === 'AbortError') return;
        setError(err?.message || '服装图库加载失败');
        setLoading(false);
      });
    return () => ac.abort();
  }, [lib, reloadSeq]);

  useEffect(() => {
    if (!inspectItem) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setInspectItem(null); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [inspectItem]);

  const filtered = useMemo(
    () => filterCostumeItems(data.items, { cat, sec: lib === 'portrait' ? sec : '', query }),
    [data.items, cat, sec, lib, query],
  );
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = useMemo(
    () => filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filtered, safePage],
  );

  const switchLib = (nextLib) => {
    setLib(nextLib);
    setCat('');
    setSec('');
    setPage(1);
  };

  const pickItem = (item) => {
    if (item.lib === 'portrait') {
      setPickedModel(prev => (prev?.id === item.id ? null : item));
      onSay?.(lang === 'en' ? `Selected model ${item.id}` : `已选模特 ${item.id}`);
    } else {
      setPickedOutfit(prev => (prev?.id === item.id ? null : item));
      onSay?.(lang === 'en' ? `Selected outfit ${item.id}` : `已选服装 ${item.id}`);
    }
  };

  const pushSingle = (item) => {
    const prompt = item.lib === 'portrait'
      ? buildTryonPrompt({ model: item, scene: sceneNote })
      : buildTryonPrompt({ outfit: item, model: pickedModel, scene: sceneNote });
    if (prompt) onPush?.(prompt, `${item.catLabel} ${item.id}`);
  };

  const pushPairing = () => {
    const prompt = buildTryonPrompt({ outfit: pickedOutfit, model: pickedModel, scene: sceneNote });
    if (!prompt) return;
    const label = pickedOutfit && pickedModel
      ? `AI 换装 ${pickedOutfit.id} × ${pickedModel.id}`
      : (pickedOutfit ? `服装 ${pickedOutfit.id}` : `模特 ${pickedModel.id}`);
    onPush?.(prompt, label);
  };

  return (
    <div className="wrc-costume">
      <div className="wrc-costume-bar">
        <div className="wrc-seg" role="group" aria-label={lang === 'en' ? 'Library' : '图库切换'}>
          {LIBS.map(row => (
            <button
              key={row.id}
              type="button"
              data-on={lib === row.id ? '1' : '0'}
              onClick={() => switchLib(row.id)}
            >
              {lang === 'en' ? row.labelEn : row.label}
              <em className="wrc-costume-cnt">{cacheRef.current.get(row.id)?.total ?? row.countHint}</em>
            </button>
          ))}
        </div>

        <form
          className="wrc-asset-search"
          onSubmit={(e) => {
            e.preventDefault();
            setQuery(queryDraft.trim());
            setPage(1);
          }}
        >
          <div className="wrc-search-box">
            <SearchIcon />
            <input
              value={queryDraft}
              placeholder={lang === 'en' ? 'Search dress, denim, floral, black…' : '搜中文/英文：连衣裙、牛仔、碎花、黑色…'}
              aria-label={lang === 'en' ? 'Search outfits or models' : '搜索服装或模特'}
              onChange={(e) => {
                const val = e.target.value;
                setQueryDraft(val);
                if (!val.trim()) { setQuery(''); setPage(1); }
              }}
            />
            {queryDraft && (
              <button
                type="button"
                className="wrc-search-clear"
                aria-label={lang === 'en' ? 'Clear' : '清空'}
                onClick={() => { setQueryDraft(''); setQuery(''); setPage(1); }}
              >
                <CloseIcon />
              </button>
            )}
          </div>
          <button type="submit">{lang === 'en' ? 'Search' : '检索'}</button>
        </form>

        <nav className="wrc-pager">
          <button type="button" disabled={safePage <= 1} onClick={() => setPage(p => Math.max(1, p - 1))}>
            {lang === 'en' ? 'Prev' : '上一页'}
          </button>
          <span className="wrc-canvas-meta">{safePage} / {totalPages} · {filtered.length}</span>
          <button type="button" disabled={safePage >= totalPages} onClick={() => setPage(p => Math.min(totalPages, p + 1))}>
            {lang === 'en' ? 'Next' : '下一页'}
          </button>
        </nav>
      </div>

      <div className="wrc-costume-cats">
        <button
          type="button"
          className="wrc-costume-chip"
          data-on={cat === '' ? '1' : '0'}
          onClick={() => { setCat(''); setPage(1); }}
        >
          {lang === 'en' ? 'All' : '全部'} <span>{data.total || 0}</span>
        </button>
        {(data.categories || []).map(c => (
          <button
            key={c.id}
            type="button"
            className="wrc-costume-chip"
            data-on={cat === c.id ? '1' : '0'}
            onClick={() => { setCat(c.id); setPage(1); }}
          >
            {lang === 'en' ? c.labelEn : c.label} <span>{c.count}</span>
          </button>
        ))}
        {lib === 'portrait' && (
          <div className="wrc-seg wrc-costume-sec" role="group">
            {PORTRAIT_SECS.map(row => (
              <button
                key={row.id || 'all'}
                type="button"
                data-on={sec === row.id ? '1' : '0'}
                onClick={() => { setSec(row.id); setPage(1); }}
              >
                {lang === 'en' ? row.labelEn : row.label}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="wrc-costume-stage">
        {loading && <p className="wrc-canvas-empty">{lang === 'en' ? 'Loading costume library…' : '正在同步拍片哥图库数据…'}</p>}
        {!loading && error && (
          <div className="wrc-canvas-empty">
            <p className="wrc-custom-err" style={{ marginBottom: 10 }}>{error}</p>
            <button type="button" className="wrc-download" onClick={() => setReloadSeq(n => n + 1)}>
              {lang === 'en' ? 'Retry' : '重试加载'}
            </button>
          </div>
        )}
        {!loading && !error && pageItems.length === 0 && (
          <p className="wrc-canvas-empty">{lang === 'en' ? 'No matching items' : '没有匹配的服装或模特，换个关键词试试。'}</p>
        )}

        {!loading && !error && pageItems.length > 0 && (
          <div className="wrc-costume-grid">
            {pageItems.map((item) => {
              const isPicked = item.lib === 'portrait'
                ? pickedModel?.id === item.id
                : pickedOutfit?.id === item.id;
              return (
                <article key={`${item.lib}-${item.id}`} className="wrc-costume-card" data-on={isPicked ? '1' : '0'}>
                  <button
                    type="button"
                    className="wrc-costume-thumb"
                    title={lang === 'en' ? 'Click to inspect' : '点击查看大图'}
                    onClick={() => setInspectItem(item)}
                  >
                    <FallbackImg src={item.thumb} fallbacks={item.thumbFallbacks} alt={item.id} loading="lazy" />
                    <span className="wrc-costume-badge">{lang === 'en' ? item.catLabelEn : item.catLabel}</span>
                    {isPicked && <span className="wrc-costume-picked">{item.lib === 'portrait' ? '已选模特' : '已选服装'}</span>}
                  </button>
                  <div className="wrc-costume-meta">
                    <div className="wrc-costume-meta-top">
                      <strong>{item.id}</strong>
                      {item.secZh ? <small>{item.secZh}</small> : null}
                    </div>
                    <p title={item.keywords}>{item.keywords || item.catLabel}</p>
                    <div className="wrc-costume-card-ops">
                      <button
                        type="button"
                        className="wrc-costume-op"
                        data-on={isPicked ? '1' : '0'}
                        onClick={() => pickItem(item)}
                      >
                        {item.lib === 'portrait'
                          ? (isPicked ? '取消模特' : '选为模特')
                          : (isPicked ? '取消服装' : '选为服装')}
                      </button>
                      <button
                        type="button"
                        className="wrc-costume-op wrc-costume-op--go"
                        onClick={() => pushSingle(item)}
                      >
                        {lang === 'en' ? 'Push' : '推到对话'}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {(pickedOutfit || pickedModel) && (
        <div className="wrc-dock wrc-costume-dock">
          <div className="wrc-costume-pair">
            <div className="wrc-costume-slot" data-filled={pickedOutfit ? '1' : '0'}>
              {pickedOutfit ? (
                <>
                  <FallbackImg src={pickedOutfit.thumb} fallbacks={pickedOutfit.thumbFallbacks} alt={pickedOutfit.id} />
                  <span>{pickedOutfit.id}</span>
                  <button type="button" onClick={() => setPickedOutfit(null)} aria-label="清除服装">×</button>
                </>
              ) : (
                <em>未选服装</em>
              )}
            </div>
            <span className="wrc-costume-x">×</span>
            <div className="wrc-costume-slot" data-filled={pickedModel ? '1' : '0'}>
              {pickedModel ? (
                <>
                  <FallbackImg src={pickedModel.thumb} fallbacks={pickedModel.thumbFallbacks} alt={pickedModel.id} />
                  <span>{pickedModel.id}</span>
                  <button type="button" onClick={() => setPickedModel(null)} aria-label="清除模特">×</button>
                </>
              ) : (
                <em>可选模特</em>
              )}
            </div>
          </div>
          <input
            className="wrc-costume-scene"
            value={sceneNote}
            placeholder={lang === 'en' ? 'Scene / lighting note (optional)…' : '补充场景/光影（如：东京夜景、35mm胶片、棚拍柔光）…'}
            onChange={e => setSceneNote(e.target.value)}
          />
          <button type="button" className="wrc-act wrc-act--primary" onClick={pushPairing}>
            {pickedOutfit && pickedModel ? '一键换装推到对话' : '推到 WorkRally 对话'}
          </button>
        </div>
      )}

      {inspectItem && (
        <div
          className="wrc-asset-detail"
          role="presentation"
          onMouseDown={(e) => { if (e.target === e.currentTarget) setInspectItem(null); }}
        >
          <div className="wrc-asset-detail-card" role="dialog" aria-modal="true" aria-label={inspectItem.id}>
            <button type="button" className="wrc-asset-detail-close" onClick={() => setInspectItem(null)}>
              {lang === 'en' ? 'Close' : '关闭'}
            </button>
            <div className="wrc-asset-detail-stage">
              <FallbackImg src={inspectItem.image} fallbacks={inspectItem.imageFallbacks} alt={inspectItem.id} />
            </div>
            <h2 className="wrc-asset-detail-title">
              {inspectItem.id} · {lang === 'en' ? inspectItem.catLabelEn : inspectItem.catLabel}
              {inspectItem.secZh ? ` · ${inspectItem.secZh}` : ''}
            </h2>
            <section className="wrc-asset-prompt">
              <header>
                <h3>{lang === 'en' ? 'Keywords / Prompt' : '服装与造型关键词'}</h3>
                {inspectItem.keywords && (
                  <button
                    type="button"
                    onClick={() => copyText(inspectItem.keywords, () => onSay?.('已复制关键词'))}
                  >
                    {lang === 'en' ? 'Copy' : '复制'}
                  </button>
                )}
              </header>
              <p>{inspectItem.keywords || '无关键词'}</p>
            </section>
            <div className="wrc-asset-detail-actions">
              <button
                type="button"
                className="wrc-act wrc-act--primary"
                onClick={() => { pushSingle(inspectItem); setInspectItem(null); }}
              >
                {lang === 'en' ? 'Push to Chat' : '推到 WorkRally 对话'}
              </button>
              <button
                type="button"
                className="wrc-download"
                onClick={() => pickItem(inspectItem)}
              >
                {inspectItem.lib === 'portrait' ? '加入换装模特位' : '加入换装服装位'}
              </button>
              <a className="wrc-download" href={inspectItem.full} target="_blank" rel="noopener noreferrer">
                {lang === 'en' ? 'Open Full Image' : '查看高清原图'}
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
