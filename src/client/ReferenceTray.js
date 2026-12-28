import React, { useLayoutEffect, useRef, useState } from 'react';
import { CloseIcon, CopyIcon, ImageIcon, InsertIcon } from './icons.js';
import { appendDraft, attachBatchToSession } from './place.js';
import { buildTrayPrompt, MAX_TRAY_ITEMS, TRAY_MODES } from './stagingTray.js';

const initial = { items: [], note: '', mode: 'multi-ref', busy: false, attached: false, error: '' };

export function useReferenceTray({ host, sid, connected, lang, say, onPlaced, copyPrompt, current }) {
  const [state, setState] = useState(initial);
  const pending = useRef(null);
  const { items, mode, note, attached } = state;
  const en = lang === 'en';
  const reset = () => {
    pending.current?.abort();
    pending.current = null;
    setState(initial);
  };
  useLayoutEffect(() => {
    reset();
    return () => pending.current?.abort();
  }, [sid]);
  useLayoutEffect(() => {
    if (connected === false) reset();
  }, [connected]);

  const update = patch => setState(prev => ({ ...prev, error: '', ...patch }));
  const toggle = entry => {
    if (!entry?.id || pending.current) return;
    if (attached) {
      say(en ? 'Retry the text or clear the tray first.' : '请先重试写入文字，或清空创作篮。');
      return;
    }
    if (items.some(row => row.id === entry.id)) {
      const next = items.filter(row => row.id !== entry.id);
      if (next.length) update({ items: next });
      else reset();
    } else if (items.length >= MAX_TRAY_ITEMS) {
      say(en ? `Up to ${MAX_TRAY_ITEMS} references` : `创作篮最多支持 ${MAX_TRAY_ITEMS} 张参考图`);
    } else {
      update({ items: [...items, entry] });
    }
  };
  const pair = mode === 'first-last';
  const invalid = pair && items.length !== 2;
  const submit = async () => {
    if (!items.length || invalid || pending.current || !current()) return;
    // 复制到剪贴板时只有文字和链接，不声称已附图。
    const refs = sid ? items : items.map(row => ({ ...row, attachSrc: '' }));
    const prompt = buildTrayPrompt({ items: refs, mode, note, lang });
    if (!sid) { copyPrompt(prompt); return; }
    const request = new AbortController();
    pending.current = request;
    update({ busy: true });
    let ready = attached;
    try {
      const files = items.filter(row => row.attachSrc).map(row => ({
        src: row.attachSrc, url: row.url, prompt: row.title || row.id, mediaType: 'image',
      }));
      if (!ready && files.length) {
        await attachBatchToSession(host, sid, files, { signal: request.signal, isCurrent: current });
        ready = true;
      }
      if (request.signal.aborted) return;
      if (!current()) { reset(); return; }
      appendDraft(host, sid, prompt);
    } catch (err) {
      if (!request.signal.aborted) {
        pending.current = null;
        update({ busy: false, attached: ready, error: ready
          ? (en ? 'Images attached. Retry the text only.' : '图片已附上，请重试写入文字。')
          : (err?.message || (en ? 'Could not attach images' : '添加图片失败')) });
      }
      return;
    }
    pending.current = null;
    setState(initial);
    say(en ? 'References added to draft' : '参考图已写入草稿');
    onPlaced?.();
  };
  return { state, update, reset, toggle, submit, invalid, pair, en, hasSession: Boolean(sid) };
}

export function ReferenceTray({ tray, transferring }) {
  const { state, update, reset, toggle, submit, invalid, pair, en, hasSession } = tray;
  const { items, note, mode, busy, error, attached } = state;
  if (!items.length) return null;
  const noteLabel = en ? 'Direction (optional)' : '补充画面或动作要求（选填）';
  const hint = invalid ? (en ? 'Select exactly two images for the first and last frame.' : '首尾帧需要恰好 2 张图，请调整参考图数量。') : '';
  return (
    <section className="wrc-tray" aria-label={en ? 'Reference tray' : '多图创作篮'} aria-busy={busy}>
      <div className="wrc-tray-top">
        <strong>{en ? 'References' : '创作篮'} <small>{items.length}/{MAX_TRAY_ITEMS}</small></strong>
        <div className="wrc-tray-thumbs">
          {items.map((item, i) => (
            <div key={item.id} className="wrc-tray-thumb" title={item.title}>
              <span className="wrc-tray-idx">{pair && i < 2 ? (en ? ['First', 'Last'] : ['首帧', '尾帧'])[i] : i + 1}</span>
              {item.thumb ? <img src={item.thumb} alt={item.title} /> : <ImageIcon />}
              <button type="button" className="wrc-tray-remove" disabled={busy || attached}
                aria-label={(en ? 'Remove reference ' : '移除参考图 ') + (i + 1)} onClick={() => toggle(item)}><CloseIcon /></button>
            </div>
          ))}
        </div>
        <select aria-label={en ? 'Composition mode' : '组合模式'} value={mode} disabled={busy || attached} onChange={e => update({ mode: e.target.value })}>
          {TRAY_MODES.map(m => <option key={m.id} value={m.id}>{en ? m.labelEn : m.label}</option>)}
        </select>
        {pair && !invalid && <button className="wrc-refresh-btn wrc-swap" type="button" disabled={busy || attached}
          onClick={() => update({ items: [items[1], items[0]] })}>{en ? 'Swap frames' : '交换首尾帧'}</button>}
        <button type="button" className="wrc-refresh-btn wrc-tray-clear" disabled={busy} onClick={reset}>{en ? 'Clear' : '清空'}</button>
      </div>
      <div className="wrc-tray-ops">
        <input className="wrc-tray-note" aria-label={noteLabel} placeholder={noteLabel} value={note}
          disabled={busy} onChange={e => update({ note: e.target.value })} />
        <button type="button" className="wrc-refresh-btn wrc-btn-primary wrc-tray-submit" disabled={busy || invalid || transferring} onClick={submit}>
          {hasSession ? <InsertIcon /> : <CopyIcon />}
          <span>{busy ? (en ? 'Adding…' : '写入中…') : attached ? (en ? 'Retry text' : '重试写入文字')
            : hasSession ? (en ? 'Add to draft' : '写入草稿') : (en ? 'Copy text' : '仅复制文字')}</span>
        </button>
      </div>
      {(error || hint) && <p role="status" data-error={Boolean(error)}>{error || hint}</p>}
    </section>
  );
}
