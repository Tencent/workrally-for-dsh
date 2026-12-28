/** 拍片哥女装（paipiange/nvzhuang）数据读取与解析：优先读取随包本地 JSON，图片走多 CDN 自动兜底。 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cachedRead } from './feed.js';
import { withUserAgent } from './account.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const BUNDLED_DIR = existsSync(join(HERE, 'nvzhuang'))
  ? join(HERE, 'nvzhuang')
  : join(HERE, '..', 'assets', 'nvzhuang');

const ASSET_CDNS = [
  'https://gcore.jsdelivr.net/gh/paipiange/nvzhuang@main/assets/',
  'https://ghfast.top/https://raw.githubusercontent.com/paipiange/nvzhuang/main/assets/',
  'https://paipiange.github.io/nvzhuang/assets/',
];

const DATA_MIRRORS = [
  'https://gcore.jsdelivr.net/gh/paipiange/nvzhuang@main/',
  'https://ghfast.top/https://raw.githubusercontent.com/paipiange/nvzhuang/main/',
  'https://paipiange.github.io/nvzhuang/',
];

const TTL_MS = 30 * 60 * 1000;

const SOURCES = {
  real: { file: 'data.js', local: 'real.json', varName: 'D' },
  anime: { file: 'data-anime.js', local: 'anime.json', varName: 'D_ANIME' },
  portrait: { file: 'data-portrait.js', local: 'portrait.json', varName: 'D_PORTRAIT' },
};

const CAT_LABELS = {
  春: { label: '春装', labelEn: 'Spring' },
  夏: { label: '夏装', labelEn: 'Summer' },
  秋: { label: '秋装', labelEn: 'Autumn' },
  冬: { label: '冬装', labelEn: 'Winter' },
  ランジェリー: { label: '内衣家居', labelEn: 'Lingerie' },
  パーティ: { label: '礼服派对', labelEn: 'Party' },
  水着: { label: '泳装', labelEn: 'Swimwear' },
  セクシー: { label: '性感风', labelEn: 'Glam' },
  短发: { label: '短发', labelEn: 'Short Hair' },
  中发: { label: '中发', labelEn: 'Medium Hair' },
  中长发: { label: '中长发', labelEn: 'Mid-Long' },
  长发: { label: '长发', labelEn: 'Long Hair' },
};

const buildAssetUrls = (path) => {
  const raw = String(path || '').trim();
  if (!raw) return [];
  if (raw.startsWith('https://') || raw.startsWith('http://')) return [raw];
  const clean = raw.replace(/^\/+/, '');
  return ASSET_CDNS.map(prefix => `${prefix}${clean}`);
};

/** 从 `const D = [...];` 形式的静态 JS 文件里安全提取 JSON 数组（不执行任意代码）。 */
export const extractDatasetArray = (jsText, varName) => {
  const text = String(jsText || '');
  const marker = new RegExp(`(?:const|let|var)\\s+${varName}\\s*=\\s*`);
  const match = marker.exec(text);
  if (!match) return [];
  const start = text.indexOf('[', match.index + match[0].length);
  if (start < 0) return [];
  let end = text.lastIndexOf(']');
  while (end > start) {
    const slice = text.slice(start, end + 1);
    try {
      const parsed = JSON.parse(slice);
      if (Array.isArray(parsed)) return parsed;
    } catch {
      // 若文件尾部还有别的数据结构，向前找上一个 `]`。
    }
    end = text.lastIndexOf(']', end - 1);
  }
  return [];
};

export const normalizeNvzhuangItems = (rows, lib = 'real') => {
  if (!Array.isArray(rows)) return [];
  return rows
    .filter(row => row && typeof row === 'object' && row.id)
    .map((row) => {
      const cat = String(row['カテゴリ'] || row.cat || '').trim();
      const mapped = CAT_LABELS[cat] || { label: cat || '其他', labelEn: cat || 'Other' };
      const thumbUrls = buildAssetUrls(row['サムネ'] || row.thumb || '');
      const imageUrls = buildAssetUrls(row['画像'] || row.image || '');
      const rawFull = String(row['原寸'] || row.full || '').trim();
      const fullUrls = rawFull && !rawFull.startsWith('png/') ? buildAssetUrls(rawFull) : [];
      const thumb = thumbUrls[0] || '';
      const image = imageUrls[0] || thumb;
      const full = fullUrls[0] || image;
      return {
        id: String(row.id),
        lib,
        cat,
        catLabel: mapped.label,
        catLabelEn: mapped.labelEn,
        keywords: String(row['キーワード'] || row.keywords || '').trim(),
        thumb,
        thumbFallbacks: thumbUrls.slice(1),
        image,
        imageFallbacks: (imageUrls.length ? imageUrls : thumbUrls).slice(1),
        full,
        sec: String(row.sec || ''),
        secZh: String(row.secZh || ''),
      };
    });
};

const summarize = (key, items) => {
  const catCounts = new Map();
  for (const item of items) {
    if (!item.cat) continue;
    const prev = catCounts.get(item.cat);
    if (prev) prev.count += 1;
    else catCounts.set(item.cat, { id: item.cat, label: item.catLabel, labelEn: item.catLabelEn, count: 1 });
  }
  return {
    lib: key,
    total: items.length,
    categories: [...catCounts.values()],
    items,
  };
};

const readBundledRows = (localName) => {
  const file = join(BUNDLED_DIR, localName);
  if (!existsSync(file)) return null;
  try {
    const parsed = JSON.parse(readFileSync(file, 'utf8'));
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : null;
  } catch {
    return null;
  }
};

const loadLibrary = async (key, fetchImpl) => {
  const { file, local, varName } = SOURCES[key];

  // 默认优先读取随包 JSON（零网络延迟，不受 GitHub Pages 连通性影响）。
  if (!fetchImpl) {
    const localRows = readBundledRows(local);
    if (localRows) {
      const data = summarize(key, normalizeNvzhuangItems(localRows, key));
      return data;
    }
  }

  const doFetch = fetchImpl || fetch;
  const urls = fetchImpl ? [`${DATA_MIRRORS[0]}${file}`] : DATA_MIRRORS.map(base => `${base}${file}`);
  let lastError = null;
  for (const url of urls) {
    try {
      const response = await doFetch(url, {
        headers: withUserAgent({ accept: 'application/javascript, text/plain, */*' }),
        signal: AbortSignal.timeout(15_000),
      });
      if (!response?.ok) {
        lastError = new Error(`服装图库读取失败（${response?.status || '网络'}）`);
        continue;
      }
      const text = await response.text();
      const items = normalizeNvzhuangItems(extractDatasetArray(text, varName), key);
      if (items.length === 0) {
        lastError = new Error('服装图库返回空数据');
        continue;
      }
      const data = summarize(key, items);
      return data;
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError || new Error('服装图库读取失败');
};

const libraries = new Map(Object.keys(SOURCES).map(key => [
  key, cachedRead(fetchImpl => loadLibrary(key, fetchImpl), TTL_MS),
]));
export const resetNvzhuangCache = () => libraries.forEach(entry => entry.reset());
export const loadNvzhuangLibrary = (lib, fetchImpl) =>
  (libraries.get(lib) || libraries.get('real')).read(fetchImpl);
