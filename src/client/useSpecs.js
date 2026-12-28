import { useMemo, useState } from 'react';
import { DEFAULT_ACCOUNT_MODELS } from './studioData.js';
import { readStorage, writeStorage } from './storage.js';

const imageModels = DEFAULT_ACCOUNT_MODELS.image || [];
const videoModes = DEFAULT_ACCOUNT_MODELS.videoModes || [];
const imageCounts = DEFAULT_ACCOUNT_MODELS.imageCounts || [1, 2, 3, 4];
const videoCounts = DEFAULT_ACCOUNT_MODELS.videoCounts || [1, 2, 3, 4];
const videoAspects = DEFAULT_ACCOUNT_MODELS.videoAspects || ['21:9', '16:9', '4:3', '1:1', '3:4', '9:16'];
const QUALITY_EN = { low: 'Low', medium: 'Medium', high: 'High', xhigh: 'High Pro', max: 'Max' };
const MODE_EN = {
  Text: 'Image / Text',
  FirstLastFrame: 'First-Last Frame',
  SubjectToVideo: 'Subject Ref',
  VideoEdit: 'Video Edit',
  SmartEdit: 'Smart Edit',
  ExtendVideo: 'Extend Video',
};

const modelDisplayName = (name, lang) => {
  const raw = String(name || '');
  if (lang !== 'en') return raw;
  return raw
    .replace(/季宝/g, 'Jibao ')
    .replace(/贝宝/g, 'Beibao ')
    .replace(/美宝/g, 'Meibao ')
    .replace(/-极速版/g, ' Turbo')
    .replace(/-样片/g, ' Draft')
    .replace(/\s+/g, ' ')
    .trim();
};

function load(kind) {
  let bag;
  try { bag = JSON.parse(readStorage(`wr-${kind}-node`, '{}')); } catch { /* 使用默认值 */ }
  return {
    bag: bag && typeof bag === 'object' && !Array.isArray(bag) ? bag : {},
    model: readStorage('wr-model-' + kind),
    locked: readStorage('wr-lock-' + kind) === '1',
  };
}

// 表单、预览和写入对话共享同一份选项，模型切换时仅选择当前可用的参数。
function section(kind, state, update, lang, t, say, enable) {
  const en = lang === 'en';
  const video = kind === 'video';
  const { bag, locked } = state;
  const fields = [];
  const change = (key, value) => {
    if (key === 'model') {
      writeStorage('wr-model-' + kind, value);
      update({ ...state, model: value });
    } else {
      const next = { ...bag, [key]: value };
      writeStorage(`wr-${kind}-node`, JSON.stringify(next));
      update({ ...state, bag: next });
    }
  };
  const field = (key, label, rows, prefer, describe, forced) => {
    const options = (rows || []).map(row => ({
      value: String(row.value ?? row),
      label: describe ? describe(row) : row.label ?? row,
    }));
    const saved = forced ?? (key === 'model' ? state.model : bag[key]);
    const find = value => options.find(row => row.value === String(value));
    const selected = find(saved) || find(prefer) || options[0] || { value: '', label: '' };
    fields.push({ key, label: t(label), options, value: selected.value, change: value => change(key, value) });
    return selected;
  };
  const mode = video && field('mode', 'fieldMode', videoModes.map(row => ({
    value: row.mode, label: en ? MODE_EN[row.mode] || row.label : row.label,
  })), 'Text');
  const models = video ? videoModes.find(row => row.mode === mode.value)?.models || [] : imageModels;
  const model = field('model', 'fieldModel', models.map(row => ({
    value: row.id, label: modelDisplayName(row.name, lang),
  })), models.find(row => row.recommend)?.id);
  const selected = models.find(row => row.id === model.value);
  const draft = video && selected?.draft && String(bag.draft) === '1';
  const resolutions = selected?.resolutions || [];
  const res = field('resolution', 'fieldRes', draft && !resolutions.some(r => String(r.value) === '1')
    ? [{ value: 1, label: '480p' }, ...resolutions] : resolutions, video ? 4 : 5, undefined, draft ? '1' : undefined);
  const duration = video && field('duration', 'fieldDuration', selected?.durations, 8, t('secUnit'));
  const aspect = field('aspect', 'fieldAspect', video ? videoAspects : selected?.aspects, '16:9');
  const quality = !video && field('quality', 'fieldQuality', selected?.qualities, 'high', row => {
    const value = row.value ?? row;
    return (en && QUALITY_EN[value]) || row.label || value;
  });
  const count = field('count', video ? 'fieldVidCount' : 'fieldImgCount', video ? videoCounts : imageCounts, 1).value;
  const sound = video && selected?.sound && field('sound', 'fieldSound', [1, 0], 1, n => t(n ? 'soundOn' : 'soundOff'));
  const sample = video && selected?.draft && field('draft', 'fieldDraft', [0, 1], 0, n => t(n ? 'draftSample' : 'draftFinal'));
  const erase = video && selected?.erase && field('erase', 'fieldErase', [0, 1], 0, n => t(n ? 'eraseRemove' : 'eraseKeep'));
  const prefix = video
    ? (en ? '[Video Spec] ' : '【当前视频参数】')
    : (en ? '[Image Spec] ' : '【当前图片参数】');
  const lockPrefix = video
    ? (en ? '[Locked Video Spec] ' : '【已锁定视频参数】')
    : (en ? '[Locked Image Spec] ' : '【已锁定图片参数】');
  const pair = (zh, english, value) => value && `${en ? english : zh} ${value}`;
  const parts = [
    pair('模式', 'Mode', mode?.label), pair('模型', 'Model', model.label),
    pair('分辨率', 'Res', res.label),
    pair('时长', 'Length', duration?.label), pair('比例', 'Ratio', aspect.label),
    pair('质量', 'Quality', quality?.label), pair('音效', 'Audio', sound?.label),
    video ? `${count} ${en ? (count === '1' ? 'clip' : 'clips') : '条'}` : `${count} ${en ? 'img' : '张'}`,
    sample?.label, pair('字幕', 'Subtitles', erase?.label),
  ];
  const preview = selected ? (locked ? lockPrefix : prefix) + parts.filter(Boolean).join(' · ') : '';
  const toggle = () => {
    writeStorage('wr-lock-' + kind, locked ? '0' : '1');
    update({ ...state, locked: !locked });
    if (!locked) enable(true);
    say(t(locked ? 'toastUnlocked' : video ? 'toastVidLocked' : 'toastImgLocked'));
  };
  return { kind, fields, locked, toggle, preview };
}

export function useSpecs(lang, t, say) {
  const [enabled, setEnabled] = useState(() => readStorage('wr-specs-enabled') === '1');
  const [img, setImg] = useState(() => load('image'));
  const [vid, setVid] = useState(() => load('video'));
  return useMemo(() => {
    const enable = value => {
      writeStorage('wr-specs-enabled', value ? '1' : '0');
      setEnabled(value);
    };
    const image = section('image', img, setImg, lang, t, say, enable);
    const video = section('video', vid, setVid, lang, t, say, enable);
    const buildSpecLine = kind => enabled && (kind === 'image' || kind === 'video')
      ? (kind === 'image' ? image : video).preview : '';
    return { enabled, setEnabled: enable, image, video, buildSpecLine };
  }, [enabled, img, vid, lang, t, say]);
}
