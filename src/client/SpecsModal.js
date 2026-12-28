import React, { useEffect } from 'react';

import { CloseIcon } from './icons.js';

export const SpecsModal = ({ open, onClose, lang, t, specs }) => {
  const { enabled: specsEnabled, setEnabled: onToggleEnabled, image, video } = specs;
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const isEn = lang === 'en';

  return (
    <div
      className="wrc-asset-detail"
      role="presentation"
      onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}
    >
      <div
        className="wrc-asset-detail-card wrc-specs-dialog"
        role="dialog"
        aria-modal="true"
        aria-label={isEn ? 'Default Generation Specs' : '默认生成参数'}
      >
        <div className="wrc-asset-detail-head">
          <div className="wrc-page-head-left">
            <h2 className="wrc-asset-detail-title">{isEn ? 'Default Generation Specs' : '默认生成参数'}</h2>
            <span className="wrc-canvas-meta">
              {specsEnabled
                ? (isEn ? 'Appending to pushed prompts' : '推送时自动附加')
                : (isEn ? 'Off · clean prompts only' : '已关闭 · 推送纯净提示词')}
            </span>
          </div>
          <button type="button" className="wrc-asset-detail-close" onClick={onClose}>
            <CloseIcon />
            <span>{t('assetClose')}</span>
          </button>
        </div>

        <div className="wrc-specs-switch-row">
          <div>
            <strong>{isEn ? 'Append parameter specs when pushing prompts' : '推入对话时附带默认生图 / 视频参数'}</strong>
            <small>
              {isEn
                ? 'When turned off, templates and recipes push only clean prompt text without hidden model overrides.'
                : '关闭状态下，模版库、配方与工作流只推送纯净提示词文本，不会暗中追加模型参数。'}
            </small>
          </div>
          <div className="wrc-seg" role="group" aria-label="Enable default specs">
            <button type="button" data-on={!specsEnabled ? '1' : '0'} onClick={() => onToggleEnabled(false)}>
              {isEn ? 'Off' : '关闭'}
            </button>
            <button type="button" data-on={specsEnabled ? '1' : '0'} onClick={() => onToggleEnabled(true)}>
              {isEn ? 'On' : '开启'}
            </button>
          </div>
        </div>

        <div className="wrc-specs-grid" data-dimmed={!specsEnabled ? '1' : '0'}>
          {[image, video].map(({ kind, fields, locked, toggle }) => (
            <section className="wrc-node" key={kind}>
              <div className="wrc-node-head">
                <strong className="wrc-node-name">{t(kind + 'Node')}</strong>
                <button type="button" className="wrc-lock-btn" data-on={locked ? '1' : '0'} onClick={toggle}>
                  {t(locked ? 'locked' : 'lock')}
                </button>
              </div>
              <div className={`wrc-node-fields wrc-node-fields--${kind}`}>
                {fields.map(({ key, label, options, value, change }) => (
                  <label key={key}>
                    <span>{label}</span>
                    <select value={value} disabled={locked} onChange={e => change(e.target.value)}>
                      {options.map(row => <option key={row.value} value={row.value}>{row.label}</option>)}
                    </select>
                  </label>
                ))}
              </div>
            </section>
          ))}
        </div>

        <div className="wrc-specs-preview">
          <strong>{isEn ? 'Output Suffix Preview' : '追加文本预览'}</strong>
          {specsEnabled ? (
            <>
              <code>{image.preview}</code>
              <code>{video.preview}</code>
            </>
          ) : (
            <small>{isEn ? 'Disabled — prompts will be sent verbatim without parameter suffixes.' : '当前已关闭 — 推送时仅发送干净的提示词文本。'}</small>
          )}
        </div>
      </div>
    </div>
  );
};
