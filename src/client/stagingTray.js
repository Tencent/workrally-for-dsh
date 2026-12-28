/** 跨页签多图创作篮：汇总片库、媒资、模板封面后一键编排送入对话。 */

export const MAX_TRAY_ITEMS = 4;

export const TRAY_MODES = [
  { id: 'multi-ref', label: '多图参考融合', labelEn: 'Multi-Ref Fusion' },
  { id: 'first-last', label: '首尾帧视频', labelEn: 'First-Last Frame' },
  { id: 'character-scene', label: '角色 × 场景合成', labelEn: 'Character + Scene' },
];

const MODE_GUIDE = {
  zh: {
    'multi-ref': '请使用 WorkRally 多图参考融合生成新画面（保持关键视觉元素、光线与构图一致）：',
    'first-last': '请使用 WorkRally 首尾帧模式生成连贯动态视频（以参考 1 为首帧、参考 2 为尾帧平滑过渡）：',
    'character-scene': '请使用 WorkRally 将主角外观与服饰自然融合到目标场景光影中：',
  },
  en: {
    'multi-ref': 'Use WorkRally multi-reference fusion to generate a cohesive image from these references:',
    'first-last': 'Use WorkRally First-Last Frame video mode to smoothly transition from Reference 1 to Reference 2:',
    'character-scene': 'Use WorkRally to blend the referenced character appearance into the target scene lighting:',
  },
};

export const buildTrayPrompt = ({ items = [], mode = 'multi-ref', note = '', lang = 'zh' } = {}) => {
  const refs = Array.isArray(items) ? items.filter(item => item && typeof item === 'object').slice(0, MAX_TRAY_ITEMS) : [];
  if (!refs.length) return '';
  const locale = lang === 'en' ? 'en' : 'zh';
  const guide = MODE_GUIDE[locale][TRAY_MODES.find(item => item.id === mode)?.id || 'multi-ref'];
  const refLines = refs.map((item, idx) => {
    const label = item.title || item.id || `Ref ${idx + 1}`;
    const extUrl = item.url && /^https?:\/\//i.test(item.url) ? ` — ${item.url}` : '';
    const attachTag = item.attachSrc ? (locale === 'en' ? ' [attached]' : ' [已附图片]') : '';
    return locale === 'en'
      ? `- Reference ${idx + 1}: ${label}${attachTag}${extUrl}`
      : `- 参考 ${idx + 1}：${label}${attachTag}${extUrl}`;
  });
  const trimmedNote = String(note || '').trim();
  const lines = [guide, '', ...refLines];
  if (trimmedNote) {
    lines.push('', locale === 'en' ? `Direction: ${trimmedNote}` : `补充创作要求：${trimmedNote}`);
  }
  return lines.join('\n');
};
