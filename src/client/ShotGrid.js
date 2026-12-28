import React from 'react';
import { InsertIcon, LayersIcon, PlayIcon } from './icons.js';

export function ShotGrid({ shots, tray, onOpen, onPlace, placing, lang }) {
  const en = lang === 'en';
  return (
    <div className="wrc-shot-grid">
      {shots.map(shot => {
        const image = shot.mediaType === 'image';
        const id = 'shot:' + shot.id;
        const title = shot.prompt || shot.id;
        const inTray = tray.state.items.some(row => row.id === id);
        const action = image ? (en ? 'Attach image' : '添加图片') : (en ? 'Add to draft' : '写入草稿');
        const trayAction = inTray ? (en ? 'Remove from tray' : '移出创作篮') : (en ? 'Add to tray' : '加入创作篮');
        return (
          <article className="wrc-tile" key={id} title={shot.prompt || ''}>
            <button type="button" className="wrc-tile-open" onClick={() => onOpen(shot.id)}>
              {image ? <img src={shot.src} alt="" loading="lazy" /> : (
                <>
                  <video src={shot.src} poster={shot.poster || undefined} muted loop playsInline preload={shot.poster ? 'none' : 'metadata'}
                    onMouseEnter={e => e.currentTarget.play?.()?.catch?.(() => {})} onMouseLeave={e => e.currentTarget.pause?.()} />
                  <span className="wrc-media-badge"><PlayIcon /></span>
                </>
              )}
              <span className="name">{title}</span>
            </button>
            {image && (
              <button type="button" className="wrc-tile-tray" data-on={inTray ? '1' : '0'} aria-pressed={inTray}
                title={trayAction} aria-label={trayAction} disabled={tray.state.busy || tray.state.attached}
                onClick={() => tray.toggle({ id, title, thumb: shot.src, url: shot.url, attachSrc: shot.src, mediaType: 'image' })}>
                <LayersIcon /><span>{inTray ? (en ? 'Added' : '已选') : (en ? 'Tray' : '创作篮')}</span>
              </button>
            )}
            <button type="button" className="wrc-tile-quick" title={action} aria-label={action}
              disabled={Boolean(placing)} onClick={() => onPlace(shot)}>
              <InsertIcon /><span>{placing === shot.id ? '…' : action}</span>
            </button>
          </article>
        );
      })}
    </div>
  );
}
