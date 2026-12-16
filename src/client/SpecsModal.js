import React, { useEffect } from 'react';

import { CloseIcon } from './icons.js';

export const SpecsModal = ({
  open,
  onClose,
  lang = 'zh',
  t,
  modelDisplayName,
  QUALITY_EN,
  MODE_EN,
  specsEnabled,
  onToggleEnabled,
  imgLocked,
  onToggleImgLock,
  vidLocked,
  onToggleVidLock,
  imageModels,
  currentImgModel,
  imgModelId,
  onChangeImgModel,
  imgResVal,
  imgAspectVal,
  imgQualityVal,
  imgCountVal,
  imageCounts,
  onPatchImgBag,
  videoModes,
  currentVidMode,
  modeModels,
  currentVidModel,
  vidModeKey,
  onChangeVidMode,
  onChangeVidModel,
  vidResRows,
  vidResVal,
  vidDurVal,
  vidAspectVal,
  vidSoundVal,
  vidCountVal,
  vidDraftVal,
  vidEraseVal,
  videoAspects,
  videoCounts,
  onPatchVidBag,
  imgPreview,
  vidPreview,
}) => {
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
          <section className="wrc-node">
            <div className="wrc-node-head">
              <strong className="wrc-node-name">{t('imageNode')}</strong>
              <button
                type="button"
                className="wrc-lock-btn"
                data-on={imgLocked ? '1' : '0'}
                onClick={onToggleImgLock}
              >
                {imgLocked ? t('locked') : t('lock')}
              </button>
            </div>
            <div className="wrc-node-fields wrc-node-fields--image">
              <label>
                <span>{t('fieldModel')}</span>
                <select value={currentImgModel?.id || imgModelId} disabled={imgLocked} onChange={e => onChangeImgModel(e.target.value)}>
                  {imageModels.map(m => (
                    <option key={m.id} value={m.id}>{modelDisplayName(m.name, lang)}</option>
                  ))}
                </select>
              </label>
              <label>
                <span>{t('fieldRes')}</span>
                <select value={imgResVal} disabled={imgLocked} onChange={e => onPatchImgBag({ resolution: e.target.value })}>
                  {(currentImgModel?.resolutions || []).map(r => (
                    <option key={r.value} value={String(r.value)}>{r.label}</option>
                  ))}
                </select>
              </label>
              <label>
                <span>{t('fieldAspect')}</span>
                <select value={imgAspectVal} disabled={imgLocked} onChange={e => onPatchImgBag({ aspect: e.target.value })}>
                  {(currentImgModel?.aspects || []).map(a => (
                    <option key={a} value={a}>{a}</option>
                  ))}
                </select>
              </label>
              <label>
                <span>{t('fieldQuality')}</span>
                <select value={imgQualityVal} disabled={imgLocked} onChange={e => onPatchImgBag({ quality: e.target.value })}>
                  {(currentImgModel?.qualities || []).map((q) => {
                    const v = typeof q === 'object' ? q.value : q;
                    const label = isEn ? (QUALITY_EN[v] || q.label || v) : (q.label || v);
                    return <option key={v} value={String(v)}>{label}</option>;
                  })}
                </select>
              </label>
              <label>
                <span>{t('fieldImgCount')}</span>
                <select value={imgCountVal} disabled={imgLocked} onChange={e => onPatchImgBag({ count: e.target.value })}>
                  {imageCounts.map(c => (
                    <option key={c} value={String(c)}>{c}</option>
                  ))}
                </select>
              </label>
            </div>
          </section>

          <section className="wrc-node">
            <div className="wrc-node-head">
              <strong className="wrc-node-name">{t('videoNode')}</strong>
              <button
                type="button"
                className="wrc-lock-btn"
                data-on={vidLocked ? '1' : '0'}
                onClick={onToggleVidLock}
              >
                {vidLocked ? t('locked') : t('lock')}
              </button>
            </div>
            <div className="wrc-node-fields wrc-node-fields--video">
              <label>
                <span>{t('fieldMode')}</span>
                <select value={currentVidMode?.mode || vidModeKey} disabled={vidLocked} onChange={e => onChangeVidMode(e.target.value)}>
                  {videoModes.map(m => (
                    <option key={m.mode} value={m.mode}>{isEn ? (MODE_EN[m.mode] || m.label) : m.label}</option>
                  ))}
                </select>
              </label>
              <label>
                <span>{t('fieldModel')}</span>
                <select value={currentVidModel?.id || ''} disabled={vidLocked} onChange={e => onChangeVidModel(e.target.value)}>
                  {modeModels.map(m => (
                    <option key={m.id} value={m.id}>{modelDisplayName(m.name, lang)}</option>
                  ))}
                </select>
              </label>
              <label>
                <span>{t('fieldRes')}</span>
                <select value={vidResVal} disabled={vidLocked} onChange={e => onPatchVidBag({ resolution: e.target.value })}>
                  {vidResRows.map(r => (
                    <option key={r.value} value={String(r.value)}>{r.label}</option>
                  ))}
                </select>
              </label>
              <label>
                <span>{t('fieldDuration')}</span>
                <select value={vidDurVal} disabled={vidLocked} onChange={e => onPatchVidBag({ duration: e.target.value })}>
                  {(currentVidModel?.durations || []).map(d => (
                    <option key={d} value={String(d)}>{t('secUnit')(d)}</option>
                  ))}
                </select>
              </label>
              <label>
                <span>{t('fieldAspect')}</span>
                <select value={vidAspectVal} disabled={vidLocked} onChange={e => onPatchVidBag({ aspect: e.target.value })}>
                  {videoAspects.map(a => (
                    <option key={a} value={a}>{a}</option>
                  ))}
                </select>
              </label>
              <label>
                <span>{t('fieldVidCount')}</span>
                <select value={vidCountVal} disabled={vidLocked} onChange={e => onPatchVidBag({ count: e.target.value })}>
                  {videoCounts.map(c => (
                    <option key={c} value={String(c)}>{c}</option>
                  ))}
                </select>
              </label>
              {currentVidModel?.sound && (
                <label>
                  <span>{t('fieldSound')}</span>
                  <select value={vidSoundVal} disabled={vidLocked} onChange={e => onPatchVidBag({ sound: e.target.value })}>
                    <option value="1">{t('soundOn')}</option>
                    <option value="0">{t('soundOff')}</option>
                  </select>
                </label>
              )}
              {currentVidModel?.draft && (
                <label>
                  <span>{t('fieldDraft')}</span>
                  <select value={vidDraftVal} disabled={vidLocked} onChange={e => onPatchVidBag({ draft: e.target.value })}>
                    <option value="0">{t('draftFinal')}</option>
                    <option value="1">{t('draftSample')}</option>
                  </select>
                </label>
              )}
              {currentVidModel?.erase && (
                <label>
                  <span>{t('fieldErase')}</span>
                  <select value={vidEraseVal} disabled={vidLocked} onChange={e => onPatchVidBag({ erase: e.target.value })}>
                    <option value="0">{t('eraseKeep')}</option>
                    <option value="1">{t('eraseRemove')}</option>
                  </select>
                </label>
              )}
            </div>
          </section>
        </div>

        <div className="wrc-specs-preview">
          <strong>{isEn ? 'Output Suffix Preview' : '追加文本预览'}</strong>
          {specsEnabled ? (
            <>
              <code>{imgPreview}</code>
              <code>{vidPreview}</code>
            </>
          ) : (
            <small>{isEn ? 'Disabled — prompts will be sent verbatim without parameter suffixes.' : '当前已关闭 — 推送时仅发送干净的提示词文本。'}</small>
          )}
        </div>
      </div>
    </div>
  );
};
