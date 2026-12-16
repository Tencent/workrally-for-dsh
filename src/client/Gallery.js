import { Pill } from '@deepseek-ai/dsh-client-ui-primitives';
import React from 'react';

import { filterOptions, kindLabel, timeLabel } from './format.js';
import { AudioIcon, PlayIcon } from './icons.js';

const Thumb = ({ item }) => {
  if (item.mediaType === 'video') {
    return (
      <>
        <video src={item.src} muted preload="metadata" playsInline tabIndex={-1} />
        <span className="wr-card__badge"><PlayIcon width={12} height={12} /></span>
      </>
    );
  }
  if (item.mediaType === 'audio') return <span className="wr-card__glyph"><AudioIcon width={22} height={22} /></span>;
  return <img src={item.src} alt="" loading="lazy" decoding="async" draggable={false} />;
};

export const MediaCard = ({ item, onOpen }) => (
  <button type="button" className="wr-card" onClick={() => onOpen(item.id)} title={item.prompt || undefined}>
    <span className="wr-card__media"><Thumb item={item} /></span>
    <p className="wr-card__prompt">{item.prompt || kindLabel(item.mediaType)}</p>
    <p className="wr-card__caption">{[kindLabel(item.mediaType), timeLabel(item.at)].filter(Boolean).join(' · ')}</p>
  </button>
);

export const Filters = ({ items, value, onChange }) => {
  const options = filterOptions(items);
  if (!options.length) return null;
  return (
    <div className="wr-section__tools" role="group" aria-label="按类型筛选">
      {options.map(option => (
        <Pill key={option} active={value === option} onClick={() => onChange(option)}>
          {option === 'all' ? '全部' : kindLabel(option)}
        </Pill>
      ))}
    </div>
  );
};

export const Gallery = ({ items, onOpen }) => (
  <div className="wr-grid">
    {items.map(item => <MediaCard key={item.id} item={item} onOpen={onOpen} />)}
  </div>
);
