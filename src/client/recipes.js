/** 个人提示词配方收藏夹：跨模板、片库、媒资复用并一键填入工作流。 */

export const RECIPES_STORAGE_KEY = 'wr-prompt-recipes-v1';

const VALID_MODALITIES = new Set(['image', 'video', 'audio', '']);

const safeThumb = (value) => {
  const raw = String(value || '').trim();
  if (!raw) return '';
  if (raw.startsWith('/workrally/') || /^data:image\//i.test(raw) || /^https?:\/\//i.test(raw)) {
    return raw.slice(0, 2000);
  }
  return '';
};

const normalizeTags = (rawTags) => {
  const source = Array.isArray(rawTags)
    ? rawTags
    : String(rawTags || '').split(/[,，、\s]+/);
  const seen = new Set();
  const tags = [];
  for (const row of source) {
    const clean = String(row || '').trim().slice(0, 24);
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      tags.push(clean);
      if (tags.length >= 6) break;
    }
  }
  return tags;
};

export const normalizeRecipe = (raw) => {
  if (!raw || typeof raw !== 'object') return null;
  const prompt = String(raw.prompt || '').trim().slice(0, 6000);
  if (!prompt) return null;
  const id = String(raw.id || '').trim().replace(/[^\w-]/g, '').slice(0, 60)
    || `rcp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const fallbackTitle = prompt.replace(/\s+/g, ' ').slice(0, 28);
  return {
    id,
    title: String(raw.title || fallbackTitle).trim().slice(0, 60) || fallbackTitle,
    prompt,
    tags: normalizeTags(raw.tags),
    modality: VALID_MODALITIES.has(raw.modality) ? raw.modality : '',
    thumb: safeThumb(raw.thumb),
    createdAt: Number(raw.createdAt) || Date.now(),
  };
};

export const loadRecipes = (rawJson) => {
  if (!rawJson || typeof rawJson !== 'string') return [];
  try {
    const parsed = JSON.parse(rawJson);
    if (!Array.isArray(parsed)) return [];
    const list = [];
    const seen = new Set();
    for (const row of parsed) {
      const item = normalizeRecipe(row);
      if (item && !seen.has(item.id)) {
        seen.add(item.id);
        list.push(item);
      }
    }
    return list;
  } catch {
    return [];
  }
};

export const hasRecipeByPrompt = (list, prompt) => {
  const target = String(prompt || '').trim();
  if (!target) return false;
  return (list || []).some(item => item.prompt === target);
};

export const upsertRecipe = (list, draft) => {
  const next = normalizeRecipe(draft);
  if (!next) return null;
  const byId = (list || []).findIndex(item => item.id === next.id);
  if (byId >= 0) {
    return {
      item: next,
      updated: true,
      list: list.map((item, idx) => (idx === byId ? next : item)),
    };
  }
  const byPrompt = (list || []).findIndex(item => item.prompt === next.prompt);
  if (byPrompt >= 0) {
    const merged = { ...list[byPrompt], ...next, id: list[byPrompt].id };
    return {
      item: merged,
      updated: true,
      list: list.map((item, idx) => (idx === byPrompt ? merged : item)),
    };
  }
  return {
    item: next,
    updated: false,
    list: [next, ...(list || [])],
  };
};

export const removeRecipe = (list, id) => (list || []).filter(item => item.id !== id);
