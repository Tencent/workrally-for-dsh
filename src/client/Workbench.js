import { Button, StateDot } from '@deepseek-ai/dsh-client-ui-primitives';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { CostumeWorkbench } from './CostumeWorkbench.js';
import { CommandPalette } from './CommandPalette.js';
import { Detail } from './Detail.js';
import { DesktopWebFrame } from './DesktopWebFrame.js';
import { EasyWritingWorkbench } from './EasyWritingWorkbench.js';
import { ManjuWorkbench } from './ManjuWorkbench.js';
import { OpenMotionWorkbench } from './OpenMotionWorkbench.js';
import { RecipesModal } from './RecipesModal.js';
import { SpecsModal } from './SpecsModal.js';
import { WorkflowView } from './WorkflowView.js';
import { loadWorkflows, WORKFLOW_STORAGE_KEY } from './workflowData.js';
import { hasRecipeByPrompt, loadRecipes, RECIPES_STORAGE_KEY, removeRecipe, upsertRecipe } from './recipes.js';
import { buildTrayPrompt, MAX_TRAY_ITEMS, TRAY_MODES } from './stagingTray.js';
import { needsAttention, revisionDraft } from './format.js';
import {
  AudioIcon,
  BackIcon,
  BookmarkFilledIcon,
  BookmarkIcon,
  CanvasIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CloseIcon,
  CommandIcon,
  CopyIcon,
  DownloadIcon,
  ExternalIcon,
  FilmIcon,
  GlobeIcon,
  GridIcon,
  ImageIcon,
  InsertIcon,
  LayersIcon,
  MediaIcon,
  PaperclipIcon,
  PlayIcon,
  PlusIcon,
  RefreshIcon,
  SearchIcon,
  SlidersIcon,
  SparklesIcon,
  WorkflowIcon,
} from './icons.js';
import { appendDraft, attachToSession } from './place.js';
import { usePlaza } from './Plaza.js';
import { createCanvas, emptyStudio, loadAssetPrompt, loadAssets, loadCanvases, loadStudio, loginAccount, refreshHostCaches, refreshStudio, reloginAccount } from './store.js';
import { DEFAULT_ACCOUNT_MODELS, DEFAULT_CANVASES, LOGO_DARK, LOGO_LIGHT } from './studioData.js';
import { hasInFlight, TaskList } from './TaskList.js';
import {
  addCatalogTool,
  CUSTOM_CATEGORIES,
  CUSTOM_STORAGE_KEY,
  defaultCustomTools,
  loadCustomTools,
  moveCustomTool,
  OPENSOURCE_CATALOG,
  removeCustomTool,
  upsertCustomTool,
} from './customWorkbench.js';
import { hasDesktopBrowser, openAuthorizeUrl, resolveWebCommand, safeWorkrallyUrl, WEB_HOME, WEB_PAGES } from './webHome.js';

const POLL_MS = 4000;
const SESSION_WATCH_MS = 1500;
const PLAZA_PAGE = 8;
const LOGIN_STATES = new Set(['signed-out', 'authorizing', 'expired', 'error']);
const byTimeDesc = (a, b) => String(b.at || '').localeCompare(String(a.at || ''));

/** 只允许在面板里打开 WorkRally 自己的无限画布页。 */
const safeCanvasUrl = (value, id = '') => {
  const raw = typeof value === 'string' ? value.trim() : '';
  if (raw) {
    try {
      const url = new URL(raw);
      if (url.protocol === 'https:' && url.hostname === 'workrally.qq.com' && url.pathname.startsWith('/toolbox/canvas/')) {
        return url.toString();
      }
    } catch {
      // 非法地址走编号拼接。
    }
  }
  return /^[\w-]{1,80}$/.test(id) ? `https://workrally.qq.com/toolbox/canvas/${encodeURIComponent(id)}` : '';
};

const SKINS = [
  { id: 'dark', label: '深色', labelEn: 'Dark', swatch: '#0d0d0e', light: false },
  { id: 'light', label: '浅色', labelEn: 'Light', swatch: '#fafafa', light: true },
];
const SKIN_IDS = new Set(SKINS.map(s => s.id));
const LIGHT_SKINS = new Set(SKINS.filter(s => s.light).map(s => s.id));

const I18N = {
  zh: {
    spent: '已消耗',
    cap: '使用上限',
    capHint: '管理员设置的使用上限，不是剩余积分',
    generated: '生成',
    night: '夜',
    day: '日',
    imageNode: '图片',
    videoNode: '视频',
    lock: '锁定',
    locked: '已锁定',
    expandSpec: '参数',
    foldSpec: '收起',
    fieldModel: '模型',
    fieldRes: '分辨率',
    fieldAspect: '比例',
    fieldQuality: '质量',
    fieldImgCount: '张数',
    fieldMode: '模式',
    fieldDuration: '秒数',
    fieldSound: '音效',
    fieldVidCount: '条数',
    fieldDraft: '成片',
    fieldErase: '字幕',
    tabPlaza: '模版库',
    tabLibrary: '片库',
    tabCanvases: '画布工程',
    tabAssets: '我的媒资',
    tabWorkflow: '工作流',
    tabCustom: '工作台',
    tabWeb: '主页',
    customTitle: '自定义工作台',
    customSummary: n => `已装 ${n} 个组件 / 工具`,
    customAddBtn: '+ 添加组件 / 工具',
    customCatalogBtn: '开源组件库',
    customReset: '恢复默认',
    customBack: '返回工作台',
    customReload: '刷新',
    customEdit: '编辑',
    customRemove: '移除',
    customOpen: '打开',
    customAdded: '已添加',
    customAdd: '添加',
    customEmpty: '工作台还是空的。从下方开源组件库一键添加，或填入自己的工具地址 / 代码组件。',
    customFormTitle: '添加自定义组件 / 工具',
    customFormEdit: '编辑组件 / 工具',
    customName: '名称',
    customNamePh: '例如：云端 Blender、ComfyUI、自写小工具',
    customKind: '模式',
    customKindEmbed: '面板内嵌（网页 / 本地服务）',
    customKindExternal: '浏览器新窗口',
    customKindSnippet: '开源 HTML 组件（沙箱运行）',
    customCat: '分类',
    customUrl: '地址 URL',
    customUrlPh: 'https://... 或 http://127.0.0.1:3000',
    customRepo: '开源仓库（可选）',
    customRepoPh: 'https://github.com/...',
    customDesc: '简介（可选）',
    customDescPh: '一句话说明用途',
    customCode: 'HTML / CSS / JS 组件代码',
    customCodePh: '<!doctype html>...',
    customSave: '保存到工作台',
    customCancel: '取消',
    customInvalid: '请填写名称和有效的 http(s) 地址（或组件代码）',
    toastCustomAdded: '已添加到工作台',
    toastCustomRemoved: '已从工作台移除',
    toastCustomSaved: '已保存工作台配置',
    webPlaceholder: '用文字控制网页，例如：打开资产库、打开画布 片名',
    webGo: '打开',
    webBack: '后退',
    webForward: '前进',
    webReload: '刷新',
    webMiss: '没有对应页面。可试：首页、项目、资产库、我的媒资、场次、画布管理，或「打开画布 名称」。',
    openHome: '打开首页',
    allProjects: '全部项目',
    connectAccount: '连接账号',
    switchAccount: '切换账号',
    ownerAll: '全部',
    ownerMine: '我创建的',
    ownerShared: '共享',
    allGroups: '全部项目组',
    refreshCanvases: '刷新画布',
    refreshingCanvases: '刷新中…',
    newCanvas: '新建无限画布',
    creatingCanvas: '创建中…',
    canvasBack: '返回列表',
    canvasBrowser: '在浏览器打开',
    canvasEmpty: '还没有画布。新建一块无限画布，会直接在这里打开。',
    toastCanvasCreated: '已新建无限画布',
    toastCanvasCreateError: '新建画布失败，请确认已登录 WorkRally',
    canvasSummary: n => `共 ${n} 个画布工程`,
    toastCanvasSynced: (n, added) => (added > 0 ? `已刷新 · 新增 ${added} 个画布（共 ${n} 个）` : `画布已同步最新（共 ${n} 个）`),
    toastCanvasError: '画布刷新失败，请确认已登录 WorkRally',
    toastSwitchStarted: '已在浏览器打开 WorkRally 登录页，请确认要绑定的账号',
    toastSwitchBlocked: '请点击上方「前往授权」打开 WorkRally 登录页',
    refreshTasks: '刷新进度',
    refreshing: '查询中',
    refreshAll: '刷新全部',
    refreshingAll: '刷新中…',
    refreshAllHint: '重新读取任务进度、画布、媒资和模板合集',
    assetSummary: n => `共 ${n} 个媒资`,
    allCanvases: '全部画布',
    canvasFilter: '输入画布名称',
    canvasFilterEmpty: '没有匹配的画布',
    assetAll: '全部',
    assetImage: '图片',
    assetVideo: '视频',
    assetAudio: '音频',
    assetEmpty: '还没有画布生成的素材',
    assetSearch: '搜索素材名称',
    assetSearchBtn: '搜索',
    assetPageLabel: '页码',
    download: '下载',
    assetInspect: '双击查看',
    assetClose: '关闭',
    assetMetaType: '类型',
    assetMetaSize: '尺寸',
    assetMetaBytes: '大小',
    assetMetaCreated: '创建时间',
    assetMetaCanvas: '所属画布',
    assetOpenCanvas: '打开画布',
    assetPrompt: '提示词',
    assetCopy: '复制',
    assetCopied: '已复制',
    assetNoPrompt: '没有提示词',
    assetKindAudio: '音频',
    assetKindModel: '3D',
    toastAllRefreshed: '已刷新全部内容',
    collapse: '收起',
    expandCollections: n => `展开全部 ${n} ▾`,
    collapseCollections: '收起合集 ▴',
    prevPage: '上一页',
    nextPage: '下一页',
    pushToDialog: '推到对话框',
    revise: '基于此继续改',
    place: '放进对话',
    foldersTitle: '素材目录',
    folderAll: '全部素材',
    folderImage: '图片',
    folderVideo: '成片',
    soundOn: '开启',
    soundOff: '关闭',
    draftFinal: '成片',
    draftSample: '样片',
    eraseKeep: '保留',
    eraseRemove: '抹除',
    secUnit: n => `${n} 秒`,
    shelfHint: n => `${n} 个模板 · 点击卡片预览，点「推到对话框」直接写入软件对话框`,
    toastImgLocked: '图片节点已锁定',
    toastVidLocked: '视频节点已锁定',
    toastUnlocked: '已解除锁定',
    toastPushed: '已推送到 DeepSeek 对话框 · ',
    toastRevised: '已推入修改意见 · ',
    toastNoSession: '请先在左侧打开或新建一个会话',
    canvasImg: n => `${n} 图`,
    canvasVid: n => `${n} 视频`,
    canvasTxt: n => `${n} 文本`,
    canvasShared: '共享',
    plazaSearch: '搜索模板名称、提示词或分类',
    plazaSearchHit: (n, q) => `「${q}」共匹配 ${n} 个模板`,
    plazaEmptySearch: '没有匹配的模板，换个关键词试试',
    plazaLoading: '正在加载模版库…',
    plazaRetry: '重试加载',
    plazaPreview: '详情预览',
    libSearch: '搜索提示词或模型',
    libTasksTitle: '进行中的任务',
    libShotsTitle: '生成成果',
    libEmptyTitle: '这个对话还没有生成记录',
    libEmptyDesc: '去模版库挑一个视频/画面灵感，或在对话里直接让 Agent 调用 WorkRally 开始创作。',
    libEmptySearchTitle: '没有匹配的生成成果',
    libEmptySearchDesc: '当前筛选或搜索下没有结果，可以切换左侧分类或清除关键词。',
    libGoPlaza: '逛逛模版库',
    libGoCanvases: '打开画布工程',
    clearFilter: '清除筛选',
    canvasSearch: '搜索画布名称',
    canvasSearchEmpty: '没有匹配的画布工程，试试清除搜索或切换筛选条件',
    canvasLoading: '正在同步画布工程…',
    customEmptyTitle: '工作台还没有添加工具',
    customEmptyDesc: '可以接入自定义网页服务、本地工具端口或恢复预设开源创作工具。',
    customCatEmpty: '当前分类下还没有工具',
    customShowAll: '查看全部',
    assetLoading: '正在读取媒资…',
    assetPreview: '预览',
    assetPushPrompt: '推提示词到对话',
    assetPrev: '上一项',
    assetNext: '下一项',
    clear: '清空',
    navExplore: '探索',
    navStudio: '创作资产',
    navTools: '效率编排',
    settingsLabel: '偏好与账号',
    plazaCollectionsCount: n => `${n} 个合集`,
    pageIndicator: (p, total) => `第 ${p} / ${total} 页`,
  },
  en: {
    spent: 'Spent',
    cap: 'Usage cap',
    capHint: 'Usage limit set by an administrator, not remaining credits',
    generated: 'Shots',
    night: 'Night',
    day: 'Day',
    imageNode: 'Image',
    videoNode: 'Video',
    lock: 'Lock',
    locked: 'Locked',
    expandSpec: 'Specs',
    foldSpec: 'Hide',
    fieldModel: 'Model',
    fieldRes: 'Res',
    fieldAspect: 'Ratio',
    fieldQuality: 'Quality',
    fieldImgCount: 'Count',
    fieldMode: 'Mode',
    fieldDuration: 'Length',
    fieldSound: 'Audio',
    fieldVidCount: 'Clips',
    fieldDraft: 'Output',
    fieldErase: 'Subtitles',
    tabPlaza: 'Templates',
    tabLibrary: 'Library',
    tabCanvases: 'Canvas projects',
    tabAssets: 'My Media',
    tabWorkflow: 'Workflows',
    tabCustom: 'Workbench',
    tabWeb: 'Home',
    customTitle: 'Custom Workbench',
    customSummary: n => `${n} tools & components`,
    customAddBtn: '+ Add Tool / Component',
    customCatalogBtn: 'Open-Source Catalog',
    customReset: 'Reset Defaults',
    customBack: 'Back to Workbench',
    customReload: 'Reload',
    customEdit: 'Edit',
    customRemove: 'Remove',
    customOpen: 'Open',
    customAdded: 'Added',
    customAdd: 'Add',
    customEmpty: 'Your workbench is empty. Pick from the open-source catalog or add a custom URL / HTML component.',
    customFormTitle: 'Add Custom Tool / Component',
    customFormEdit: 'Edit Tool / Component',
    customName: 'Name',
    customNamePh: 'e.g. Cloud Blender, ComfyUI, Custom Widget',
    customKind: 'Mode',
    customKindEmbed: 'Embedded Panel (Web / Localhost)',
    customKindExternal: 'Open in Browser',
    customKindSnippet: 'Sandboxed HTML Component',
    customCat: 'Category',
    customUrl: 'URL',
    customUrlPh: 'https://... or http://127.0.0.1:3000',
    customRepo: 'Repository (optional)',
    customRepoPh: 'https://github.com/...',
    customDesc: 'Description (optional)',
    customDescPh: 'Short note about what it does',
    customCode: 'HTML / CSS / JS Component Source',
    customCodePh: '<!doctype html>...',
    customSave: 'Save to Workbench',
    customCancel: 'Cancel',
    customInvalid: 'Enter a name and a valid http(s) URL (or component HTML)',
    toastCustomAdded: 'Added to workbench',
    toastCustomRemoved: 'Removed from workbench',
    toastCustomSaved: 'Workbench tool saved',
    webPlaceholder: 'Control the site with text, e.g. open assets, or open canvas plus a title',
    webGo: 'Open',
    webBack: 'Back',
    webForward: 'Forward',
    webReload: 'Reload',
    webMiss: 'No matching page. Try: home, projects, assets, media, shots, canvases, or a canvas title.',
    openHome: 'Homepage',
    allProjects: 'All Projects',
    connectAccount: 'Connect Account',
    switchAccount: 'Switch Account',
    ownerAll: 'All',
    ownerMine: 'Created by Me',
    ownerShared: 'Shared',
    allGroups: 'All Project Groups',
    refreshCanvases: 'Refresh',
    refreshingCanvases: 'Refreshing…',
    newCanvas: 'New infinite canvas',
    creatingCanvas: 'Creating…',
    canvasBack: 'Back to list',
    canvasBrowser: 'Open in browser',
    canvasEmpty: 'No canvases yet. Create one and it opens here.',
    toastCanvasCreated: 'Infinite canvas created',
    toastCanvasCreateError: 'Could not create a canvas. Sign in to WorkRally first',
    canvasSummary: n => `${n} canvas projects`,
    toastCanvasSynced: (n, added) => (added > 0 ? `Refreshed · +${added} new (${n} total)` : `Canvases up to date (${n})`),
    toastCanvasError: 'Failed to refresh canvases',
    toastSwitchStarted: 'Opened WorkRally login in your browser',
    toastSwitchBlocked: 'Click "Open Login Page" above to authorize WorkRally',
    refreshTasks: 'Refresh',
    refreshing: 'Checking…',
    refreshAll: 'Refresh all',
    refreshingAll: 'Refreshing…',
    refreshAllHint: 'Reload tasks, canvases, media and template collections',
    assetSummary: n => `${n} assets`,
    allCanvases: 'All canvases',
    canvasFilter: 'Type a canvas name',
    canvasFilterEmpty: 'No matching canvas',
    assetAll: 'All',
    assetImage: 'Images',
    assetVideo: 'Videos',
    assetAudio: 'Audio',
    assetEmpty: 'No media generated on canvases yet',
    assetSearch: 'Search by name',
    assetSearchBtn: 'Search',
    assetPageLabel: 'Page',
    download: 'Download',
    assetInspect: 'Double-click to view',
    assetClose: 'Close',
    assetMetaType: 'Type',
    assetMetaSize: 'Size',
    assetMetaBytes: 'File',
    assetMetaCreated: 'Created',
    assetMetaCanvas: 'Canvas',
    assetOpenCanvas: 'Open canvas',
    assetPrompt: 'Prompt',
    assetCopy: 'Copy',
    assetCopied: 'Copied',
    assetNoPrompt: 'No prompt',
    assetKindAudio: 'Audio',
    assetKindModel: '3D',
    toastAllRefreshed: 'Everything is refreshed',
    collapse: 'Collapse',
    expandCollections: n => `Show All ${n} ▾`,
    collapseCollections: 'Show Less ▴',
    prevPage: 'Prev',
    nextPage: 'Next',
    pushToDialog: 'Push to Chat',
    revise: 'Revise from This',
    place: 'Add to Chat',
    foldersTitle: 'Folders',
    folderAll: 'All Shots',
    folderImage: 'Images',
    folderVideo: 'Renders',
    soundOn: 'On',
    soundOff: 'Off',
    draftFinal: 'Final',
    draftSample: 'Draft',
    eraseKeep: 'Keep',
    eraseRemove: 'Erase',
    secUnit: n => `${n}s`,
    shelfHint: n => `${n} templates · Click to preview, or Push to Chat directly`,
    toastImgLocked: 'Image node locked',
    toastVidLocked: 'Video node locked',
    toastUnlocked: 'Node unlocked',
    toastPushed: 'Pushed to DeepSeek chat · ',
    toastRevised: 'Revision pushed to chat · ',
    toastNoSession: 'Open or create a chat session first',
    canvasImg: n => `${n} img`,
    canvasVid: n => `${n} vid`,
    canvasTxt: n => `${n} txt`,
    canvasShared: 'Shared',
    plazaSearch: 'Search templates or prompts',
    plazaSearchHit: (n, q) => `${n} templates matching "${q}"`,
    plazaEmptySearch: 'No templates match your search',
    plazaLoading: 'Loading templates…',
    plazaRetry: 'Retry',
    plazaPreview: 'Preview',
    libSearch: 'Search prompts or models',
    libTasksTitle: 'Active Tasks',
    libShotsTitle: 'Generated Shots',
    libEmptyTitle: 'No shots in this chat yet',
    libEmptyDesc: 'Pick a template to spark an idea, or ask the agent to generate images and videos with WorkRally.',
    libEmptySearchTitle: 'No matching shots',
    libEmptySearchDesc: 'Try switching folders or clearing the search filter.',
    libGoPlaza: 'Browse Templates',
    libGoCanvases: 'Open Canvases',
    clearFilter: 'Clear filter',
    canvasSearch: 'Search canvases',
    canvasSearchEmpty: 'No matching canvas projects. Try clearing filters.',
    canvasLoading: 'Syncing canvas projects…',
    customEmptyTitle: 'Your workbench is empty',
    customEmptyDesc: 'Add a web tool URL, local server, or restore the preset open-source creative tools.',
    customCatEmpty: 'No tools in this category',
    customShowAll: 'Show all',
    assetLoading: 'Loading media…',
    assetPreview: 'Preview',
    assetPushPrompt: 'Push Prompt to Chat',
    assetPrev: 'Previous',
    assetNext: 'Next',
    clear: 'Clear',
    navExplore: 'Explore',
    navStudio: 'Studio',
    navTools: 'Tools',
    settingsLabel: 'Preferences & Account',
    plazaCollectionsCount: n => `${n} collections`,
    pageIndicator: (p, total) => `Page ${p} / ${total}`,
  },
};

const QUALITY_EN = { low: 'Low', medium: 'Medium', high: 'High', xhigh: 'High Pro', max: 'Max' };
const MODE_EN = {
  Text: 'Image / Text',
  FirstLastFrame: 'First-Last Frame',
  SubjectToVideo: 'Subject Ref',
  VideoEdit: 'Video Edit',
  SmartEdit: 'Smart Edit',
  ExtendVideo: 'Extend Video',
};
const COLLECTION_EN = {
  '3zsszfod4t': { title: 'Code to Video', desc: 'From Code to Video' },
  '5119ng2kh2': { title: 'BGM Picks', desc: 'Curated scores across genres' },
  'r829gm00ps': { title: 'Art Styles', desc: 'Global visual styles in one place' },
  '7xp0yl41ha': { title: 'World Attire', desc: '66 traditional & ethnic outfit try-ons' },
  'qqtbz9lahh': { title: 'Characters', desc: 'Ready-to-shoot multi-genre cast' },
  'x8vrbnrx72': { title: 'Motion Shorts', desc: 'Travel, lifestyle & action cuts' },
  'ptqw2h2uq0': { title: 'Commercial', desc: 'Product macros & e-commerce shots' },
  'j5wj964g2q': { title: 'Editorial Portrait', desc: 'Fashion & magazine portraits' },
  'ree805q25e': { title: 'Lifestyle Mood', desc: 'Natural light & everyday stories' },
  'hqlp94g8me': { title: 'Trend Posters', desc: 'Neon, Y2K & graphic layouts' },
  '8b46mkvjkt': { title: 'Cute & Illustrated', desc: 'Stickers, doodles & mascots' },
  'jn653gxa1k': { title: 'Fantasy Worlds', desc: 'Sci-fi, mythic & epic scenes' },
};

const readStorage = (key, fallback = '') => {
  try { return window.localStorage.getItem(key) ?? fallback; } catch { return fallback; }
};
const writeStorage = (key, val) => {
  try { window.localStorage.setItem(key, val); } catch { /* ignore */ }
};
const readBag = (key) => {
  try { return JSON.parse(readStorage(key, '{}')) || {}; } catch { return {}; }
};

const chooseVal = (rows, saved, prefer) => {
  const vals = rows.map(r => String(typeof r === 'object' ? r.value : r));
  if (saved != null && vals.includes(String(saved))) return String(saved);
  if (prefer != null && vals.includes(String(prefer))) return String(prefer);
  return vals[0] || '';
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

const itemModality = (item) => {
  if (!item) return '';
  if (item.mediaType === 'image' || item.mediaType === 'video') return item.mediaType;
  const desc = item.description || item.desc || '';
  const cat = item.category || '';
  if (cat === 'BGM' || item.collectionTitle === 'BGM 精选' || desc.includes('【音频模板')) return 'audio';
  if (item.video || cat === '视频' || cat === '代码搓片' || desc.includes('【视频模板')) return 'video';
  return 'image';
};

const cleanTemplatePrompt = (raw, modality) => {
  let out = String(raw || '').trim();
  if (modality === 'image' || modality === 'video') {
    out = out.replace(/\n*【\*\*调用模型[\s\S]*?\*\*】/g, '').trim();
    out = out.replace(/^(请使用 WorkRally [^\n（(]+?)[（(]时长[^）)\n]*[）)]/m, '$1');
  }
  return out;
};

const AccountCard = ({ connection, onConnection }) => {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [popupBlocked, setPopupBlocked] = useState(false);
  useEffect(() => {
    if (connection?.status === 'connected') {
      setError('');
      setPopupBlocked(false);
    }
  }, [connection?.status]);
  if (!connection || !LOGIN_STATES.has(connection.status)) return null;
  const authorizing = connection.status === 'authorizing';
  const clientOpen = Boolean(connection.openInClient);
  const authUrl = authorizing && clientOpen ? safeWorkrallyUrl(connection.authorizeUrl) : '';
  const login = () => {
    setPending(true);
    setError('');
    setPopupBlocked(false);
    const openInClient = !hasDesktopBrowser();
    loginAccount({ openInClient })
      .then((next) => {
        if (next && typeof next === 'object') onConnection?.(next);
        if (next?.status === 'error') {
          setError(next.message || '登录发起失败');
          return;
        }
        const url = safeWorkrallyUrl(next?.authorizeUrl);
        if (next?.openInClient && url && !openAuthorizeUrl(url)) {
          setPopupBlocked(true);
        }
      })
      .catch(err => setError(err?.message || '登录发起失败'))
      .finally(() => setPending(false));
  };
  const copyAuthUrl = () => {
    if (!authUrl || !navigator?.clipboard?.writeText) return;
    navigator.clipboard.writeText(authUrl).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }).catch(() => {});
  };
  const desc = error
    || (popupBlocked ? '浏览器拦截了弹窗，请点击「前往授权」或复制链接在浏览器中打开。' : connection.message);
  return (
    <div className="wrc-banner-pad">
      <div className="wr-account" role="status">
        <div className="wr-account__text">
          <p className="wr-account__title">{authorizing ? '等待浏览器授权' : '登录 WorkRally'}</p>
          <p className="wr-account__desc">{desc}</p>
        </div>
        <div className="wr-account__actions">
          {authorizing && authUrl ? (
            <>
              <a
                className="wr-account__link"
                href={authUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setPopupBlocked(false)}
              >
                前往授权
              </a>
              <Button variant="outline" size="sm" onClick={copyAuthUrl}>
                {copied ? '已复制' : '复制链接'}
              </Button>
            </>
          ) : null}
          {!(authorizing && authUrl && clientOpen) ? (
            <Button variant={authorizing ? 'outline' : 'primary'} size="sm" disabled={pending} onClick={login}>
              {authorizing ? '重新打开登录页' : connection.status === 'signed-out' ? '登录' : '重新登录'}
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
};

const useSessionId = (sessionId, getSession) => {
  const [current, setCurrent] = useState(() => sessionId || getSession?.() || '');
  useEffect(() => {
    if (sessionId) {
      setCurrent(sessionId);
      return undefined;
    }
    if (typeof getSession !== 'function') return undefined;
    const sync = () => setCurrent(getSession() || '');
    sync();
    const timer = window.setInterval(sync, SESSION_WATCH_MS);
    return () => window.clearInterval(timer);
  }, [sessionId, getSession]);
  return current;
};

const useStudio = (sid) => {
  const [state, setState] = useState({ studio: emptyStudio(), loaded: false, error: '' });
  useEffect(() => {
    setState({ studio: emptyStudio(), loaded: false, error: '' });
    let stopped = false;
    const controller = new AbortController();
    const tick = () => {
      loadStudio(sid, { signal: controller.signal })
        .then(studio => !stopped && setState({ studio, loaded: true, error: '' }))
        .catch((error) => {
          if (stopped || error?.name === 'AbortError') return;
          setState(prev => ({ ...prev, loaded: true, error: error?.message || '读取失败' }));
        });
    };
    tick();
    const timer = window.setInterval(() => { if (!document.hidden) tick(); }, POLL_MS);
    return () => {
      stopped = true;
      controller.abort();
      window.clearInterval(timer);
    };
  }, [sid]);
  const apply = useCallback(studio => setState({ studio, loaded: true, error: '' }), []);
  const applyConnection = useCallback((connection) => {
    setState(prev => ({
      ...prev,
      studio: {
        ...prev.studio,
        connection: { ...(prev.studio.connection || {}), ...connection },
      },
    }));
  }, []);
  return { ...state, apply, applyConnection };
};

export const Workbench = ({ sessionId, getSession, host, variant = 'pane', onPlaced }) => {
  const sid = useSessionId(sessionId, getSession);
  const { studio, error, apply, applyConnection } = useStudio(sid);
  const plaza = usePlaza(true);

  const [lang, setLang] = useState(() => (readStorage('wr-lang') === 'en' ? 'en' : 'zh'));
  const [theme, setTheme] = useState(() => {
    const saved = readStorage('wr-theme', 'dark');
    return SKIN_IDS.has(saved) ? saved : 'dark';
  });
  const [view, setView] = useState(() => {
    const v = readStorage('wr-active-view', 'plaza');
    if (v === 'board') return 'canvases';
    if (v === 'edit') return 'web';
    return ['plaza', 'library', 'canvases', 'assets', 'workflow', 'custom', 'web'].includes(v) ? v : 'plaza';
  });

  const imageModels = DEFAULT_ACCOUNT_MODELS.image || [];
  const videoModes = DEFAULT_ACCOUNT_MODELS.videoModes || [];
  const imageCounts = DEFAULT_ACCOUNT_MODELS.imageCounts || [1, 2, 3, 4];
  const videoCounts = DEFAULT_ACCOUNT_MODELS.videoCounts || [1, 2, 3, 4];
  const videoAspects = DEFAULT_ACCOUNT_MODELS.videoAspects || ['21:9', '16:9', '4:3', '1:1', '3:4', '9:16'];
  const [canvasProjects, setCanvasProjects] = useState(() => DEFAULT_CANVASES.projects || []);
  const [canvasManager, setCanvasManager] = useState(() => DEFAULT_CANVASES.manager || 'https://workrally.qq.com/toolbox/canvas-manager');
  const [canvasAccount, setCanvasAccount] = useState(null);
  const [canvasGroups, setCanvasGroups] = useState([]);
  const [canvasOwnerFilter, setCanvasOwnerFilter] = useState(() => readStorage('wr-canvas-owner', 'all'));
  const [canvasGroupFilter, setCanvasGroupFilter] = useState(() => readStorage('wr-canvas-group', ''));
  const [canvasQuery, setCanvasQuery] = useState('');
  const [canvasRefreshing, setCanvasRefreshing] = useState(false);
  const [canvasCreating, setCanvasCreating] = useState(false);
  const [canvasFrame, setCanvasFrame] = useState(null);
  const [webUrl, setWebUrl] = useState(() => safeWorkrallyUrl(readStorage('wr-web-url')) || WEB_HOME);
  const [webNavToken, setWebNavToken] = useState(0);
  const [webMounted, setWebMounted] = useState(() => view === 'web');
  const [webNavState, setWebNavState] = useState({ canGoBack: false, canGoForward: false });
  const webActionsRef = useRef(null);
  const [webText, setWebText] = useState('');
  const [webHint, setWebHint] = useState('');
  const [workflows, setWorkflows] = useState(() => loadWorkflows(readStorage(WORKFLOW_STORAGE_KEY)));
  const [customTools, setCustomTools] = useState(() => {
    let loaded = loadCustomTools(readStorage(CUSTOM_STORAGE_KEY));
    let changed = false;
    if (readStorage('wr-custom-seed-nvzhuang-v1') !== '1') {
      writeStorage('wr-custom-seed-nvzhuang-v1', '1');
      if (!loaded.some(item => item.id === 'paipiange-nvzhuang')) {
        loaded = addCatalogTool([], 'paipiange-nvzhuang').concat(loaded);
        changed = true;
      }
    }
    if (readStorage('wr-custom-seed-manju-v1') !== '1') {
      writeStorage('wr-custom-seed-manju-v1', '1');
      if (!loaded.some(item => item.id === 'ai-manju-skills')) {
        loaded = addCatalogTool([], 'ai-manju-skills').concat(loaded);
        changed = true;
      }
    }
    if (readStorage('wr-custom-seed-openmotion-v1') !== '1') {
      writeStorage('wr-custom-seed-openmotion-v1', '1');
      if (!loaded.some(item => item.id === 'openmotion')) {
        loaded = addCatalogTool([], 'openmotion').concat(loaded);
        changed = true;
      }
    }
    if (readStorage('wr-custom-seed-easy-writing-v1') !== '1') {
      writeStorage('wr-custom-seed-easy-writing-v1', '1');
      if (!loaded.some(item => item.id === 'easy-writing')) {
        loaded = addCatalogTool([], 'easy-writing').concat(loaded);
        changed = true;
      }
    }
    if (loaded.some(item => item.id === 'paipiange-nvzhuang' && item.kind !== 'builtin')) {
      const fresh = OPENSOURCE_CATALOG.find(item => item.id === 'paipiange-nvzhuang');
      if (fresh) {
        loaded = loaded.map(item => (item.id === 'paipiange-nvzhuang' ? { ...item, ...fresh } : item));
        changed = true;
      }
    }
    if (changed) writeStorage(CUSTOM_STORAGE_KEY, JSON.stringify(loaded));
    return loaded;
  });
  const [customCat, setCustomCat] = useState('all');
  const [customActiveId, setCustomActiveId] = useState('');
  const [customReloadKey, setCustomReloadKey] = useState(0);
  const [customPanelMode, setCustomPanelMode] = useState('none'); // 'none' | 'catalog' | 'form'
  const [customDraft, setCustomDraft] = useState({
    id: '',
    name: '',
    kind: 'embed',
    category: 'workflow',
    url: '',
    repo: '',
    tag: '',
    desc: '',
    code: '',
  });
  const [customFormErr, setCustomFormErr] = useState('');
  const autoSyncedCanvases = useRef(false);
  const [assetItems, setAssetItems] = useState([]);
  const [assetTotal, setAssetTotal] = useState(0);
  const [assetPage, setAssetPage] = useState(1);
  const [assetPageDraft, setAssetPageDraft] = useState('1');
  const [assetQuery, setAssetQuery] = useState('');
  const [assetQueryDraft, setAssetQueryDraft] = useState('');
  const [assetType, setAssetType] = useState('all');
  const [assetCanvas, setAssetCanvas] = useState('');
  const [canvasMenuOpen, setCanvasMenuOpen] = useState(false);
  const [canvasMenuQuery, setCanvasMenuQuery] = useState('');
  const canvasMenuRef = useRef(null);
  const [groupMenuOpen, setGroupMenuOpen] = useState(false);
  const groupMenuRef = useRef(null);
  const [assetReload, setAssetReload] = useState(0);
  const [assetLoading, setAssetLoading] = useState(false);
  const [assetError, setAssetError] = useState('');
  const [assetOpen, setAssetOpen] = useState(null);
  const [promptCopied, setPromptCopied] = useState(false);

  const [imgLocked, setImgLocked] = useState(() => readStorage('wr-lock-image') === '1');
  const [vidLocked, setVidLocked] = useState(() => readStorage('wr-lock-video') === '1');
  const [imgFolded, setImgFolded] = useState(() => readStorage('wr-fold-image', variant === 'pane' ? '1' : '0') === '1');
  const [vidFolded, setVidFolded] = useState(() => readStorage('wr-fold-video', variant === 'pane' ? '1' : '0') === '1');

  const [imgModelId, setImgModelId] = useState(() => {
    const saved = readStorage('wr-model-image');
    return (imageModels.find(m => m.id === saved) || imageModels.find(m => m.recommend) || imageModels[0])?.id || '';
  });
  const [imgBag, setImgBag] = useState(() => readBag('wr-image-node'));

  const [vidModeKey, setVidModeKey] = useState(() => readBag('wr-video-node').mode || 'Text');
  const [vidModelId, setVidModelId] = useState(() => readStorage('wr-model-video'));
  const [vidBag, setVidBag] = useState(() => readBag('wr-video-node'));

  const [plazaColId, setPlazaColId] = useState('');
  const [plazaPage, setPlazaPage] = useState(0);
  const [plazaItemId, setPlazaItemId] = useState('');
  const [plazaQuery, setPlazaQuery] = useState('');
  const [plazaDetailItem, setPlazaDetailItem] = useState(null);
  const [plazaPromptCopied, setPlazaPromptCopied] = useState(false);
  const plazaAutoPickedRef = useRef(false);
  const [plazaExpanded, setPlazaExpanded] = useState(() => readStorage('wr-plaza-expanded') === '1');
  const [prefsMenuOpen, setPrefsMenuOpen] = useState(false);
  const prefsMenuRef = useRef(null);
  const prefsToggleRef = useRef(null);
  const [specsEnabled, setSpecsEnabled] = useState(() => readStorage('wr-specs-enabled', '0') === '1');
  const [specsOpen, setSpecsOpen] = useState(false);
  const [recipes, setRecipes] = useState(() => loadRecipes(readStorage(RECIPES_STORAGE_KEY)));
  const [recipesOpen, setRecipesOpen] = useState(false);
  const [trayItems, setTrayItems] = useState([]);
  const [trayMode, setTrayMode] = useState('multi-ref');
  const [trayNote, setTrayNote] = useState('');
  const [trayPushing, setTrayPushing] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [attachingAssetId, setAttachingAssetId] = useState('');
  const [externalWfId, setExternalWfId] = useState('');
  const [folder, setFolder] = useState('all');
  const [shotQuery, setShotQuery] = useState('');
  const [selectedShotId, setSelectedShotId] = useState('');
  const [detailShotId, setDetailShotId] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [refreshingAll, setRefreshingAll] = useState(false);
  const [refreshError, setRefreshError] = useState('');
  const [toast, setToast] = useState('');
  const toastTimer = useRef(0);

  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  useEffect(() => {
    if (view === 'web') setWebMounted(true);
  }, [view]);

  const say = useCallback((msg) => {
    setToast(msg);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(''), 1800);
  }, []);

  const t = useCallback(key => I18N[lang]?.[key] ?? I18N.zh[key] ?? key, [lang]);

  const refreshCanvases = useCallback((manual = true) => {
    setCanvasRefreshing(true);
    loadCanvases()
      .then((data) => {
        if (data.manager) setCanvasManager(data.manager);
        if (data.account) setCanvasAccount(data.account);
        setCanvasGroups(Array.isArray(data.groups) ? data.groups : []);
        setCanvasProjects((prev) => {
          const prevIds = new Set(prev.map(p => p.id));
          const next = Array.isArray(data.projects) ? data.projects : [];
          const added = prevIds.size ? next.filter(p => !prevIds.has(p.id)).length : 0;
          if (manual) say(t('toastCanvasSynced')(next.length, added));
          return next;
        });
      })
      .catch(() => {
        if (manual) say(t('toastCanvasError'));
      })
      .finally(() => setCanvasRefreshing(false));
  }, [say, t]);

  const openCanvas = useCallback((project) => {
    const url = safeCanvasUrl(project?.url, project?.id);
    if (!url) return;
    setCanvasFrame({ id: project.id || '', title: project.title || t('tabCanvases'), url });
    setView('canvases');
    writeStorage('wr-active-view', 'canvases');
    setAssetOpen(null);
  }, [t]);

  const makeCanvas = useCallback(() => {
    if (canvasCreating) return;
    setCanvasCreating(true);
    const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    createCanvas({ title: `未命名画布_${stamp}` })
      .then((project) => {
        const url = safeCanvasUrl(project.url, project.id);
        const next = url ? { ...project, url } : project;
        setCanvasProjects(prev => [next, ...prev.filter(row => row.id !== next.id)]);
        openCanvas(next);
        say(t('toastCanvasCreated'));
      })
      .catch((error) => say(error?.message || t('toastCanvasCreateError')))
      .finally(() => setCanvasCreating(false));
  }, [canvasCreating, openCanvas, say, t]);

  useEffect(() => {
    if (studio.connection?.status !== 'connected') {
      autoSyncedCanvases.current = false;
      return;
    }
    if (autoSyncedCanvases.current) return;
    autoSyncedCanvases.current = true;
    refreshCanvases(false);
  }, [studio.connection?.status, refreshCanvases]);

  useEffect(() => {
    if (studio.connection?.status !== 'connected') {
      setAssetLoading(false);
      return undefined;
    }
    const controller = new AbortController();
    setAssetLoading(true);
    loadAssets({
      page: assetPage,
      type: assetType === 'all' ? '' : assetType,
      canvasId: assetCanvas,
      keyword: assetQuery,
      signal: controller.signal,
    })
      .then((data) => {
        setAssetItems(data.assets);
        setAssetTotal(data.total);
        setAssetError('');
      })
      .catch((error) => {
        if (error?.name === 'AbortError') return;
        setAssetError(error?.message || '媒资读取失败');
      })
      .finally(() => {
        if (!controller.signal.aborted) setAssetLoading(false);
      });
    return () => controller.abort();
  }, [studio.connection?.status, assetPage, assetType, assetCanvas, assetQuery, assetReload]);

  useEffect(() => { setAssetPageDraft(String(assetPage)); }, [assetPage]);

  useEffect(() => {
    const onCmdKey = (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setPrefsMenuOpen(false);
        setCmdOpen(open => !open);
      }
    };
    window.addEventListener('keydown', onCmdKey);
    return () => window.removeEventListener('keydown', onCmdKey);
  }, []);

  useEffect(() => {
    if (!canvasMenuOpen && !groupMenuOpen && !prefsMenuOpen) return undefined;
    const close = (event) => {
      if (canvasMenuOpen && !canvasMenuRef.current?.contains(event.target)) setCanvasMenuOpen(false);
      if (groupMenuOpen && !groupMenuRef.current?.contains(event.target)) setGroupMenuOpen(false);
      if (
        prefsMenuOpen
        && !prefsMenuRef.current?.contains(event.target)
        && !prefsToggleRef.current?.contains(event.target)
      ) {
        setPrefsMenuOpen(false);
      }
    };
    const onKey = (event) => {
      if (event.key === 'Escape') {
        setCanvasMenuOpen(false);
        setGroupMenuOpen(false);
        setPrefsMenuOpen(false);
      }
    };
    window.addEventListener('pointerdown', close, true);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', close, true);
      window.removeEventListener('keydown', onKey);
    };
  }, [canvasMenuOpen, groupMenuOpen, prefsMenuOpen]);

  useEffect(() => {
    if (!assetOpen) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') {
        setAssetOpen(null);
      } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        const idx = assetItems.findIndex(item => item.id === assetOpen.id);
        if (idx < 0) return;
        const nextIdx = event.key === 'ArrowLeft' ? idx - 1 : idx + 1;
        if (nextIdx >= 0 && nextIdx < assetItems.length) {
          event.preventDefault();
          setAssetOpen(assetItems[nextIdx]);
        }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [assetOpen, assetItems]);

  useEffect(() => {
    if (!plazaDetailItem) return undefined;
    setPlazaPromptCopied(false);
    const onKey = (event) => {
      if (event.key === 'Escape') setPlazaDetailItem(null);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [plazaDetailItem]);

  useEffect(() => {
    setPromptCopied(false);
    if (!assetOpen?.id || assetOpen.prompt || !assetOpen.canvasId) return undefined;
    const id = assetOpen.id;
    const controller = new AbortController();
    loadAssetPrompt({ id, canvasId: assetOpen.canvasId, signal: controller.signal })
      .then((prompt) => {
        if (!prompt) return;
        setAssetOpen(current => (current && current.id === id ? { ...current, prompt } : current));
      })
      .catch(() => {});
    return () => controller.abort();
  }, [assetOpen]);

  // Derived Image Model Options
  const currentImgModel = useMemo(
    () => imageModels.find(m => m.id === imgModelId) || imageModels[0],
    [imageModels, imgModelId],
  );
  const imgResVal = chooseVal(currentImgModel?.resolutions || [], imgBag.resolution, 5);
  const imgAspectVal = chooseVal(currentImgModel?.aspects || [], imgBag.aspect, '16:9');
  const imgQualityVal = chooseVal(currentImgModel?.qualities || [], imgBag.quality, 'high');
  const imgCountVal = chooseVal(imageCounts, imgBag.count, 1);

  // Derived Video Model Options
  const currentVidMode = useMemo(
    () => videoModes.find(m => m.mode === vidModeKey) || videoModes[0],
    [videoModes, vidModeKey],
  );
  const modeModels = currentVidMode?.models || [];
  const currentVidModel = useMemo(
    () => modeModels.find(m => m.id === vidModelId) || modeModels.find(m => m.recommend) || modeModels[0],
    [modeModels, vidModelId],
  );
  const vidDraftVal = currentVidModel?.draft ? chooseVal(['0', '1'], vidBag.draft, '0') : '';
  const vidResRows = useMemo(() => {
    const base = currentVidModel?.resolutions || [];
    if (vidDraftVal === '1' && !base.some(r => String(r.value) === '1')) {
      return [{ value: 1, label: '480p' }, ...base];
    }
    return base;
  }, [currentVidModel, vidDraftVal]);
  const vidResVal = vidDraftVal === '1' ? '1' : chooseVal(vidResRows, vidBag.resolution, 4);
  const vidDurVal = chooseVal(currentVidModel?.durations || [], vidBag.duration, 8);
  const vidAspectVal = chooseVal(videoAspects, vidBag.aspect, '16:9');
  const vidSoundVal = currentVidModel?.sound ? chooseVal(['1', '0'], vidBag.sound, '1') : '';
  const vidCountVal = chooseVal(videoCounts, vidBag.count, 1);
  const vidEraseVal = currentVidModel?.erase ? chooseVal(['0', '1'], vidBag.erase, '0') : '';

  const imgResLabel = (currentImgModel?.resolutions || []).find(r => String(r.value) === imgResVal)?.label || '';
  const imgQualityLabel = useMemo(() => {
    const q = (currentImgModel?.qualities || []).find(r => String(typeof r === 'object' ? r.value : r) === imgQualityVal);
    if (!q) return '';
    const v = typeof q === 'object' ? q.value : q;
    return lang === 'en' ? (QUALITY_EN[v] || q.label || v) : (q.label || v);
  }, [currentImgModel, imgQualityVal, lang]);

  const vidModeLabel = lang === 'en' ? (MODE_EN[currentVidMode?.mode] || currentVidMode?.label || '') : (currentVidMode?.label || '');
  const vidResLabel = vidResRows.find(r => String(r.value) === vidResVal)?.label || '';
  const vidDurLabel = vidDurVal ? t('secUnit')(vidDurVal) : '';

  const buildSpecLine = useCallback((modality, force = false) => {
    if (!force && !specsEnabled) return '';
    if (modality === 'image' && currentImgModel) {
      const mName = modelDisplayName(currentImgModel.name, lang);
      if (lang === 'en') {
        const parts = [
          `Model ${mName}`,
          imgResLabel ? `Res ${imgResLabel}` : '',
          imgAspectVal ? `Ratio ${imgAspectVal}` : '',
          imgQualityLabel ? `Quality ${imgQualityLabel}` : '',
          `${imgCountVal} img`,
        ].filter(Boolean);
        return `${imgLocked ? '[Locked Image Spec] ' : '[Image Spec] '}${parts.join(' · ')}`;
      }
      const parts = [
        `模型 ${mName}`,
        imgResLabel ? `分辨率 ${imgResLabel}` : '',
        imgAspectVal ? `比例 ${imgAspectVal}` : '',
        imgQualityLabel ? `质量 ${imgQualityLabel}` : '',
        `${imgCountVal} 张`,
      ].filter(Boolean);
      return `${imgLocked ? '【已锁定图片参数】' : '【当前图片参数】'}${parts.join(' · ')}`;
    }
    if (modality === 'video' && currentVidModel) {
      const mName = modelDisplayName(currentVidModel.name, lang);
      if (lang === 'en') {
        const parts = [
          vidModeLabel ? `Mode ${vidModeLabel}` : '',
          `Model ${mName}`,
          vidResLabel ? `Res ${vidResLabel}` : '',
          vidDurLabel ? `Length ${vidDurLabel}` : '',
          vidAspectVal ? `Ratio ${vidAspectVal}` : '',
          vidSoundVal ? `Audio ${vidSoundVal === '1' ? t('soundOn') : t('soundOff')}` : '',
          `${vidCountVal} clip${vidCountVal === '1' ? '' : 's'}`,
          vidDraftVal ? (vidDraftVal === '1' ? t('draftSample') : t('draftFinal')) : '',
          vidEraseVal ? `Subtitles ${vidEraseVal === '1' ? t('eraseRemove') : t('eraseKeep')}` : '',
        ].filter(Boolean);
        return `${vidLocked ? '[Locked Video Spec] ' : '[Video Spec] '}${parts.join(' · ')}`;
      }
      const parts = [
        vidModeLabel ? `模式 ${vidModeLabel}` : '',
        `模型 ${mName}`,
        vidResLabel ? `分辨率 ${vidResLabel}` : '',
        vidDurLabel ? `时长 ${vidDurLabel}` : '',
        vidAspectVal ? `比例 ${vidAspectVal}` : '',
        vidSoundVal ? `音效 ${vidSoundVal === '1' ? t('soundOn') : t('soundOff')}` : '',
        `${vidCountVal} 条`,
        vidDraftVal ? (vidDraftVal === '1' ? t('draftSample') : t('draftFinal')) : '',
        vidEraseVal ? `字幕 ${vidEraseVal === '1' ? t('eraseRemove') : t('eraseKeep')}` : '',
      ].filter(Boolean);
      return `${vidLocked ? '【已锁定视频参数】' : '【当前视频参数】'}${parts.join(' · ')}`;
    }
    return '';
  }, [
    currentImgModel, currentVidModel, imgAspectVal, imgCountVal, imgLocked, imgQualityLabel, imgResLabel,
    lang, specsEnabled, t, vidAspectVal, vidCountVal, vidDraftVal, vidDurLabel, vidEraseVal, vidLocked, vidModeLabel, vidResLabel, vidSoundVal,
  ]);

  // Direct native push into DeepSeek Harness conversation input!
  const pushPromptToDeepSeek = useCallback((rawText, title, mode = 'place', modality = '') => {
    const clean = cleanTemplatePrompt(rawText, modality);
    if (!clean) return;
    const specLine = buildSpecLine(modality);
    const body = specLine ? `${clean}\n\n${specLine}` : clean;
    const payload = mode === 'revise'
      ? (lang === 'en'
        ? `Revise based on "${title}":\n\n${body}\n\nRevision notes:`
        : `基于「${title}」继续修改：\n\n${body}\n\n修改要求：`)
      : body;
    if (!sid) {
      navigator.clipboard?.writeText?.(payload).catch(() => {});
      say(t('toastNoSession'));
      return;
    }
    try {
      appendDraft(host, sid, payload);
      say((mode === 'revise' ? t('toastRevised') : t('toastPushed')) + title);
      onPlaced?.();
    } catch (err) {
      say(err?.message || '写入失败');
    }
  }, [buildSpecLine, host, lang, onPlaced, say, sid, t]);

  const copyClipboard = useCallback((text, onDone) => {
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
  }, []);

  // Studio shots (only items with real src)
  const allShots = useMemo(
    () => [...studio.items].filter(it => it && it.src && (it.mediaType === 'image' || it.mediaType === 'video')).sort(byTimeDesc),
    [studio.items],
  );
  const shownShots = useMemo(() => {
    const byFolder = folder === 'all' ? allShots : allShots.filter(it => it.mediaType === folder);
    const kw = shotQuery.trim().toLowerCase();
    if (!kw) return byFolder;
    return byFolder.filter(it =>
      String(it.prompt || '').toLowerCase().includes(kw)
      || String(it.model || '').toLowerCase().includes(kw)
      || String(it.id || '').toLowerCase().includes(kw));
  }, [allShots, folder, shotQuery]);
  const tasks = useMemo(() => studio.tasks.filter(needsAttention).sort(byTimeDesc), [studio.tasks]);
  const waiting = tasks.some(task => task.status === 'unknown') || hasInFlight(tasks);
  const detailShot = studio.items.find(it => it.id === detailShotId);

  // Also exclude cached responses from hosts that have not reloaded yet.
  const plazaCollections = useMemo(() => (plaza.collections || [])
    .filter(col => col.id !== '3zsszfod4t' && col.title !== '代码搓片'), [plaza.collections]);

  useEffect(() => {
    if (plazaAutoPickedRef.current || plazaCollections.length === 0) return;
    plazaAutoPickedRef.current = true;
    if (!plazaColId) setPlazaColId(plazaCollections[0].id);
  }, [plazaCollections, plazaColId]);

  const plazaSearchItems = useMemo(() => {
    const kw = plazaQuery.trim().toLowerCase();
    if (!kw) return [];
    const hits = [];
    for (const col of plazaCollections) {
      const colName = lang === 'en' && COLLECTION_EN[col.id] ? COLLECTION_EN[col.id].title : col.title;
      for (const item of (col.items || [])) {
        const hay = `${item.title || ''} ${item.description || ''} ${item.prompt || ''} ${item.category || ''} ${colName || ''}`.toLowerCase();
        if (hay.includes(kw)) {
          hits.push({ ...item, collectionId: col.id, collectionTitle: colName || col.title });
        }
      }
    }
    return hits;
  }, [lang, plazaCollections, plazaQuery]);

  const activeCol = plazaCollections.find(c => c.id === plazaColId) || plazaCollections[0];
  const selectedShot = allShots.find(it => it.id === selectedShotId);

  const fmt = new Intl.NumberFormat(lang === 'en' ? 'en-US' : 'zh-CN');
  const webPath = (() => {
    try { return new URL(webUrl).pathname.replace(/\/$/, '') || '/'; } catch { return '/'; }
  })();
  const activeCustomTool = customTools.find(item => item.id === customActiveId) || null;
  const shownCustomTools = customCat === 'all'
    ? customTools
    : customTools.filter(item => item.category === customCat);
  const shownCatalog = customCat === 'all'
    ? OPENSOURCE_CATALOG
    : OPENSOURCE_CATALOG.filter(item => item.category === customCat);
  const customInstalledIds = new Set(customTools.map(item => item.id));

  const persistCustom = (nextList) => {
    setCustomTools(nextList);
    writeStorage(CUSTOM_STORAGE_KEY, JSON.stringify(nextList));
  };

  const persistWorkflows = (nextList) => {
    setWorkflows(nextList);
    writeStorage(WORKFLOW_STORAGE_KEY, JSON.stringify(nextList));
  };

  const jumpFromWorkflow = (link) => {
    const raw = String(link || '');
    if (!raw) return;
    if (raw.startsWith('tool:')) {
      const toolId = raw.slice(5);
      let list = customTools;
      if (!list.some(item => item.id === toolId)) {
        list = addCatalogTool(list, toolId);
        persistCustom(list);
      }
      setView('custom');
      writeStorage('wr-active-view', 'custom');
      setCustomPanelMode('none');
      setCustomActiveId(toolId);
      return;
    }
    if (raw.startsWith('view:')) {
      const targetView = raw.slice(5);
      if (['plaza', 'library', 'canvases', 'assets', 'custom', 'web'].includes(targetView)) {
        if (targetView === 'canvases') setCanvasFrame(null);
        setView(targetView);
        writeStorage('wr-active-view', targetView);
      }
      return;
    }
    if (raw.startsWith('web:')) {
      const path = raw.slice(4);
      const nextUrl = safeWorkrallyUrl(`https://workrally.qq.com${path.startsWith('/') ? path : `/${path}`}`);
      if (nextUrl) {
        setWebUrl(nextUrl);
        setWebNavToken(n => n + 1);
        writeStorage('wr-web-url', nextUrl);
        setView('web');
        writeStorage('wr-active-view', 'web');
      }
    }
  };

  const launchCustomTool = (tool) => {
    if (!tool) return;
    if (tool.kind === 'external' && tool.url) {
      window.open(tool.url, '_blank', 'noopener,noreferrer');
      return;
    }
    setCustomActiveId(tool.id);
    setCustomPanelMode('none');
  };

  const openCustomEditor = (tool = null) => {
    setCustomFormErr('');
    if (tool) {
      setCustomDraft({
        id: tool.id,
        name: tool.name,
        kind: tool.kind,
        category: tool.category,
        url: tool.url || '',
        repo: tool.repo || '',
        tag: tool.tag || '',
        desc: tool.desc || '',
        code: tool.code || '',
      });
    } else {
      setCustomDraft({
        id: '',
        name: '',
        kind: 'embed',
        category: 'workflow',
        url: '',
        repo: '',
        tag: '',
        desc: '',
        code: '',
      });
    }
    setCustomActiveId('');
    setCustomPanelMode('form');
  };
  const accountText = canvasAccount
    ? (canvasAccount.corpName ? `${canvasAccount.nickname || canvasAccount.uid}（${canvasAccount.corpName}）` : (canvasAccount.nickname || canvasAccount.uid))
    : '';
  const shownCanvases = canvasProjects.filter((p) => {
    if (canvasOwnerFilter === 'mine' && !p.mine) return false;
    if (canvasOwnerFilter === 'shared' && p.mine) return false;
    if (canvasGroupFilter && p.groupId !== canvasGroupFilter) return false;
    const kw = canvasQuery.trim().toLowerCase();
    if (kw) {
      const hay = `${p.title || ''} ${p.groupName || ''} ${p.id || ''}`.toLowerCase();
      if (!hay.includes(kw)) return false;
    }
    return true;
  });
  const canvasById = new Map(canvasProjects.map(project => [project.id, project]));
  const assetPages = Math.max(1, Math.ceil(assetTotal / 24));
  const commitAssetPage = () => {
    const next = Math.min(assetPages, Math.max(1, Number.parseInt(assetPageDraft, 10) || 1));
    setAssetPage(next);
    setAssetPageDraft(String(next));
  };
  const commitAssetSearch = () => {
    const next = assetQueryDraft.trim().slice(0, 80);
    setAssetQueryDraft(next);
    setAssetQuery(next);
    setAssetPage(1);
  };
  const assetKind = (type) => {
    if (type === 'image') return t('assetImage');
    if (type === 'video') return t('assetVideo');
    if (type === 'audio') return t('assetKindAudio');
    if (type === '3d') return t('assetKindModel');
    return '';
  };
  const formatBytes = (value) => {
    const bytes = Number(value);
    if (!Number.isFinite(bytes) || bytes <= 0) return '';
    if (bytes < 1024) return `${Math.round(bytes)} B`;
    if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
    const mb = bytes / (1024 * 1024);
    return `${mb >= 10 ? Math.round(mb) : mb.toFixed(1)} MB`;
  };
  const assetWhen = (item) => {
    const raw = item?.createdAt || item?.created || '';
    const date = new Date(raw);
    if (Number.isNaN(date.getTime())) return item?.created || '';
    const pad = (n) => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
  };
  const switchWorkrallyAccount = () => {
    const openInClient = !hasDesktopBrowser();
    reloginAccount({ openInClient })
      .then((next) => {
        autoSyncedCanvases.current = false;
        if (next && typeof next === 'object') applyConnection(next);
        if (next?.status === 'error') {
          say(next.message || t('toastCanvasError'));
          return;
        }
        const url = safeWorkrallyUrl(next?.authorizeUrl);
        if (next?.openInClient && url) {
          const opened = openAuthorizeUrl(url);
          say(opened ? t('toastSwitchStarted') : t('toastSwitchBlocked'));
        } else {
          say(t('toastSwitchStarted'));
        }
      })
      .catch(err => say(err?.message || t('toastCanvasError')));
  };
  const imgSummary = [modelDisplayName(currentImgModel?.name, lang), imgResLabel, imgAspectVal].filter(Boolean).join(' · ');
  const vidSummary = [modelDisplayName(currentVidModel?.name, lang), vidResLabel, vidDurLabel, vidAspectVal].filter(Boolean).join(' · ');

  const colTitle = col => (lang === 'en' && COLLECTION_EN[col.id] ? COLLECTION_EN[col.id].title : col.title);
  const colDesc = col => (lang === 'en' && COLLECTION_EN[col.id] ? COLLECTION_EN[col.id].desc : (col.desc || ''));

  const dockTarget = selectedShot
    ? {
      kind: 'shot',
      shot: selectedShot,
      title: selectedShot.prompt || (selectedShot.mediaType === 'video' ? t('folderVideo') : t('folderImage')),
      sub: selectedShot.url || '',
    }
    : null;

  const refresh = () => {
    setRefreshing(true);
    setRefreshError('');
    refreshStudio(sid)
      .then(next => apply(next))
      .catch(err => setRefreshError(err?.message || '刷新失败'))
      .finally(() => setRefreshing(false));
  };

  // 「刷新全部」：先清宿主缓存，再重读任务进度、画布额度与模板合集。
  const refreshAll = async () => {
    if (refreshingAll) return;
    setRefreshingAll(true);
    setRefreshError('');
    let failed = '';
    try { await refreshHostCaches(); }
    catch (err) {
      // 旧宿主没有这个路由时只影响模板缓存，任务与画布仍然刷新。
      if (err?.status !== 404 && err?.status !== 405) failed = err?.message || '刷新失败';
    }
    try { apply(await refreshStudio(sid)); }
    catch (err) { failed = failed || err?.message || '刷新失败'; }
    plaza.refresh();
    refreshCanvases(false);
    setAssetReload(count => count + 1);
    setRefreshingAll(false);
    if (failed) setRefreshError(failed);
    else say(t('toastAllRefreshed'));
  };

  const colItems = activeCol?.items || [];
  const totalPages = Math.max(1, Math.ceil(colItems.length / PLAZA_PAGE));
  const safePage = Math.min(plazaPage, totalPages - 1);
  const sliceItems = colItems.slice(safePage * PLAZA_PAGE, safePage * PLAZA_PAGE + PLAZA_PAGE);
  const pageNums = [];
  const pStart = Math.max(0, Math.min(safePage - 2, totalPages - 5));
  const pEnd = Math.min(totalPages, pStart + 5);
  for (let i = pStart; i < pEnd; i++) pageNums.push(i);

  const toggleSpecsEnabled = useCallback((next) => {
    const val = Boolean(next);
    setSpecsEnabled(val);
    writeStorage('wr-specs-enabled', val ? '1' : '0');
  }, []);

  const patchImgBag = useCallback((patch) => {
    setImgBag((prev) => {
      const next = { ...prev, ...patch };
      writeStorage('wr-image-node', JSON.stringify(next));
      return next;
    });
  }, []);

  const patchVidBag = useCallback((patch) => {
    setVidBag((prev) => {
      const next = { ...prev, ...patch };
      writeStorage('wr-video-node', JSON.stringify(next));
      return next;
    });
  }, []);

  const toggleImgLock = useCallback(() => {
    setImgLocked((prev) => {
      const next = !prev;
      writeStorage('wr-lock-image', next ? '1' : '0');
      if (next) toggleSpecsEnabled(true);
      say(next ? t('toastImgLocked') : t('toastUnlocked'));
      return next;
    });
  }, [say, t, toggleSpecsEnabled]);

  const toggleVidLock = useCallback(() => {
    setVidLocked((prev) => {
      const next = !prev;
      writeStorage('wr-lock-video', next ? '1' : '0');
      if (next) toggleSpecsEnabled(true);
      say(next ? t('toastVidLocked') : t('toastUnlocked'));
      return next;
    });
  }, [say, t, toggleSpecsEnabled]);

  const changeImgModel = useCallback((id) => {
    setImgModelId(id);
    writeStorage('wr-model-image', id);
  }, []);

  const changeVidMode = useCallback((mode) => {
    setVidModeKey(mode);
    patchVidBag({ mode });
  }, [patchVidBag]);

  const changeVidModel = useCallback((id) => {
    setVidModelId(id);
    writeStorage('wr-model-video', id);
  }, []);

  const persistRecipes = useCallback((nextList) => {
    setRecipes(nextList);
    writeStorage(RECIPES_STORAGE_KEY, JSON.stringify(nextList));
  }, []);

  const saveRecipeDraft = useCallback((draft) => {
    const res = upsertRecipe(recipes, draft);
    if (!res) return;
    persistRecipes(res.list);
    say(lang === 'en' ? (res.updated ? 'Recipe updated' : 'Saved to Recipes') : (res.updated ? '已更新配方' : '已收藏到配方库'));
  }, [lang, persistRecipes, recipes, say]);

  const deleteRecipeItem = useCallback((id) => {
    persistRecipes(removeRecipe(recipes, id));
    say(lang === 'en' ? 'Recipe removed' : '已删除配方');
  }, [lang, persistRecipes, recipes, say]);

  const insertRecipeToWorkflow = useCallback((recipe, wfId) => {
    if (!recipe || workflows.length === 0) return;
    const target = workflows.find(w => w.id === wfId) || workflows[0];
    if (!target) return;
    const newStep = {
      id: `rcp-${Date.now().toString(36)}`,
      title: recipe.title,
      kind: recipe.modality === 'video' ? 'video' : 'image',
      status: 'todo',
      link: '',
      note: '',
      prompt: recipe.prompt,
    };
    const nextList = workflows.map(w => (w.id === target.id ? { ...w, steps: [...w.steps, newStep] } : w));
    persistWorkflows(nextList);
    setExternalWfId(target.id);
    setView('workflow');
    writeStorage('wr-active-view', 'workflow');
    setRecipesOpen(false);
    say(lang === 'en' ? `Added to "${target.name}"` : `已插入工作流「${target.name}」`);
  }, [lang, persistWorkflows, say, workflows]);

  const toggleTrayItem = useCallback((entry) => {
    if (!entry?.id) return;
    setTrayItems((prev) => {
      if (prev.some(row => row.id === entry.id)) {
        say(lang === 'en' ? 'Removed from Staging Tray' : '已移出创作篮');
        return prev.filter(row => row.id !== entry.id);
      }
      if (prev.length >= MAX_TRAY_ITEMS) {
        say(lang === 'en' ? `Max ${MAX_TRAY_ITEMS} references` : `创作篮最多支持 ${MAX_TRAY_ITEMS} 项`);
        return prev;
      }
      say(lang === 'en' ? 'Added to Staging Tray' : '已加入创作篮');
      return [...prev, entry];
    });
  }, [lang, say]);

  const pushTrayToChat = useCallback(async () => {
    if (trayPushing || trayItems.length === 0) return;
    const promptText = buildTrayPrompt({ items: trayItems, mode: trayMode, note: trayNote, lang });
    if (!sid) {
      copyClipboard(promptText, () => {});
      say(t('toastNoSession'));
      return;
    }
    setTrayPushing(true);
    try {
      for (const item of trayItems) {
        if (item.attachSrc) {
          await attachToSession(host, sid, {
            src: item.attachSrc,
            url: item.url || '',
            prompt: item.title || item.id,
            mediaType: 'image',
          });
        }
      }
      appendDraft(host, sid, promptText);
      say(lang === 'en' ? `Pushed ${trayItems.length} references to chat` : `已打包 ${trayItems.length} 个参考送入对话`);
      setTrayItems([]);
      setTrayNote('');
      onPlaced?.();
    } catch (err) {
      say(err?.message || (lang === 'en' ? 'Push failed' : '送入对话失败'));
    } finally {
      setTrayPushing(false);
    }
  }, [copyClipboard, host, lang, onPlaced, say, sid, t, trayItems, trayMode, trayNote, trayPushing]);

  const attachMediaAsset = useCallback(async (item) => {
    if (!item?.id || attachingAssetId) return;
    if (!sid) {
      say(t('toastNoSession'));
      return;
    }
    setAttachingAssetId(item.id);
    try {
      await attachToSession(host, sid, {
        src: `/workrally/assets/file?id=${encodeURIComponent(item.id)}`,
        url: item.src || '',
        prompt: item.title || item.id,
        mediaType: 'image',
      });
      say(t('toastPushed') + (item.title || item.id));
      onPlaced?.();
    } catch (err) {
      say(err?.message || (lang === 'en' ? 'Failed to attach image' : '图片挂载失败'));
    } finally {
      setAttachingAssetId('');
    }
  }, [attachingAssetId, host, lang, onPlaced, say, sid, t]);

  const availableWorkflowAssets = useMemo(() => {
    const out = [];
    for (const shot of allShots) {
      out.push({
        id: `lib-${shot.id}`,
        title: shot.prompt || shot.id,
        thumb: shot.src || '',
        url: shot.url || shot.src || '',
        mediaType: shot.mediaType || 'image',
        source: 'library',
      });
    }
    for (const item of assetItems) {
      out.push({
        id: `media-${item.id}`,
        title: item.title || item.id,
        thumb: item.src || '',
        url: `/workrally/assets/file?id=${encodeURIComponent(item.id)}`,
        mediaType: item.type || 'image',
        source: 'assets',
      });
    }
    return out;
  }, [allShots, assetItems]);

  const paletteCommands = useMemo(() => {
    const isEn = lang === 'en';
    const cmds = [];
    const grpAction = isEn ? 'Quick Actions' : '快捷操作';
    const grpView = isEn ? 'Navigate' : '切换视图';
    const grpRecipe = isEn ? 'Recipes' : '配方收藏夹';
    const grpCanvas = isEn ? 'Canvases' : '画布工程';
    const grpWorkflow = isEn ? 'Workflows' : '工作流';
    const grpPlaza = isEn ? 'Templates' : '模版库';
    const grpMedia = isEn ? 'Media Assets' : '我的媒资';

    cmds.push(
      { id: 'act-new-canvas', group: grpAction, title: t('newCanvas'), sub: t('tabCanvases'), keywords: 'canvas create 新建画布', onRun: makeCanvas },
      { id: 'act-recipes', group: grpAction, title: isEn ? 'Open Prompt Recipes' : '打开提示词配方收藏夹', sub: `${recipes.length}`, keywords: 'recipe bookmark 配方 收藏', onRun: () => setRecipesOpen(true) },
      { id: 'act-specs', group: grpAction, title: isEn ? 'Default Generation Specs' : '默认生成参数设置', sub: specsEnabled ? (isEn ? 'On' : '已开启') : (isEn ? 'Off' : '已关闭'), keywords: 'specs model ratio 参数 模型 比例', onRun: () => setSpecsOpen(true) },
      { id: 'act-refresh', group: grpAction, title: t('refreshAll'), sub: t('refreshAllHint'), keywords: 'refresh sync 刷新', onRun: refreshAll },
      {
        id: 'act-theme',
        group: grpAction,
        title: theme === 'dark' ? (isEn ? 'Switch to Light Theme' : '切换到浅色主题') : (isEn ? 'Switch to Dark Theme' : '切换到深色主题'),
        sub: theme === 'dark' ? 'Dark → Light' : 'Light → Dark',
        keywords: 'theme dark light 主题 深色 浅色',
        onRun: () => {
          const next = theme === 'dark' ? 'light' : 'dark';
          setTheme(next);
          writeStorage('wr-theme', next);
        },
      },
      {
        id: 'act-lang',
        group: grpAction,
        title: lang === 'zh' ? 'Switch Language to English' : '切换界面语言为中文',
        sub: lang === 'zh' ? '中 → EN' : 'EN → 中',
        keywords: 'language zh en 语言 中文 英文',
        onRun: () => {
          const next = lang === 'zh' ? 'en' : 'zh';
          setLang(next);
          writeStorage('wr-lang', next);
        },
      },
    );

    const viewRows = [
      ['web', t('tabWeb'), 'home web 主页'],
      ['plaza', t('tabPlaza'), 'templates ideas 模版 灵感'],
      ['library', t('tabLibrary'), 'shots gallery 片库 成果'],
      ['canvases', t('tabCanvases'), 'canvas board 画布'],
      ['assets', t('tabAssets'), 'media assets 媒资'],
      ['workflow', t('tabWorkflow'), 'workflow pipeline 工作流'],
      ['custom', t('tabCustom'), 'tools workbench 工作台'],
    ];
    for (const [id, title, kw] of viewRows) {
      cmds.push({
        id: `view-${id}`,
        group: grpView,
        title,
        sub: id,
        keywords: kw,
        badge: view === id ? (isEn ? 'Current' : '当前') : '',
        onRun: () => {
          if (id === 'canvases') setCanvasFrame(null);
          setView(id);
          writeStorage('wr-active-view', id);
        },
      });
    }

    for (const r of recipes.slice(0, 12)) {
      cmds.push({
        id: `rcp-${r.id}`,
        group: grpRecipe,
        title: r.title,
        sub: r.prompt.slice(0, 80),
        keywords: (r.tags || []).join(' '),
        badge: isEn ? 'Push' : '推入',
        onRun: () => pushPromptToDeepSeek(r.prompt, r.title, 'place', r.modality || ''),
      });
    }

    for (const c of canvasProjects.slice(0, 15)) {
      cmds.push({
        id: `cvs-${c.id}`,
        group: grpCanvas,
        title: c.title,
        sub: [c.groupName, c.updated].filter(Boolean).join(' · '),
        keywords: `${c.groupName || ''} ${c.id}`,
        onRun: () => openCanvas(c),
      });
    }

    for (const wf of workflows.slice(0, 12)) {
      cmds.push({
        id: `wf-${wf.id}`,
        group: grpWorkflow,
        title: wf.name,
        sub: wf.desc || `${wf.steps.length} steps`,
        keywords: `${wf.tag || ''} ${wf.topic || ''}`,
        onRun: () => {
          setExternalWfId(wf.id);
          setView('workflow');
          writeStorage('wr-active-view', 'workflow');
        },
      });
    }

    for (const col of plazaCollections) {
      for (const item of (col.items || []).slice(0, 8)) {
        cmds.push({
          id: `tpl-${col.id}-${item.id}`,
          group: grpPlaza,
          title: item.title,
          sub: `${colTitle(col)} · ${item.description || ''}`,
          keywords: `${item.category || ''} ${item.prompt || ''}`,
          onRun: () => {
            setPlazaColId(col.id);
            setView('plaza');
            writeStorage('wr-active-view', 'plaza');
            setPlazaDetailItem({ ...item, collectionTitle: colTitle(col) });
          },
        });
      }
    }

    for (const item of assetItems.slice(0, 12)) {
      cmds.push({
        id: `ast-${item.id}`,
        group: grpMedia,
        title: item.title || item.id,
        sub: item.prompt || assetKind(item.type),
        keywords: `${item.prompt || ''} ${item.type}`,
        onRun: () => {
          setView('assets');
          writeStorage('wr-active-view', 'assets');
          setAssetOpen(item);
        },
      });
    }

    return cmds;
  }, [
    assetItems, assetKind, canvasProjects, colTitle, lang, makeCanvas, openCanvas,
    plazaCollections, pushPromptToDeepSeek, recipes, refreshAll, specsEnabled, t, theme, view, workflows,
  ]);

  if (detailShot) {
    return (
      <div className="wrc" data-theme={theme} style={{ display: 'block' }}>
        <div className={`wr${variant === 'page' ? ' wr--page' : ''}`}>
          <Detail
            item={detailShot}
            items={studio.items}
            canPlace={Boolean(sid)}
            onBack={() => setDetailShotId('')}
            onOpen={setDetailShotId}
            onAttach={async (item) => {
              await attachToSession(host, sid, item);
              onPlaced?.();
            }}
            onDraft={async (item, text, withFile) => {
              if (withFile) await attachToSession(host, sid, item);
              appendDraft(host, sid, text);
              onPlaced?.();
            }}
            onSaveRecipe={(item) => saveRecipeDraft({
              title: (item.prompt || '').slice(0, 28) || '片库配方',
              prompt: item.prompt,
              tags: [item.model || '', item.mediaType === 'video' ? '视频' : '生图'].filter(Boolean),
              modality: item.mediaType === 'video' ? 'video' : 'image',
              thumb: item.src || '',
            })}
            isSavedRecipe={hasRecipeByPrompt(recipes, detailShot.prompt)}
            onToggleTray={(item) => toggleTrayItem({
              id: `shot:${item.id}`,
              title: item.prompt || item.id,
              thumb: item.src || '',
              url: item.url || '',
              attachSrc: item.src || '',
              mediaType: item.mediaType || 'image',
            })}
            inTray={trayItems.some(row => row.id === `shot:${detailShot.id}`)}
          />
        </div>
        {toast && <div className="wrc-toast" role="status">{toast}</div>}
      </div>
    );
  }

  return (
    <div className="wrc" data-theme={theme}>
      <div className="wrc-shell">
      <aside className="wrc-shell-nav">
        <div className="wrc-brand-row">
          <div className="wrc-brand-group">
            <a className="wrc-brand" href="https://workrally.qq.com" target="_blank" rel="noopener noreferrer" aria-label="WorkRally">
              <img src={LIGHT_SKINS.has(theme) ? LOGO_LIGHT : LOGO_DARK} alt="WorkRally" />
            </a>
            <button
              type="button"
              className="wrc-refresh-btn wrc-refresh-all"
              data-busy={refreshingAll ? '1' : '0'}
              disabled={refreshingAll}
              title={t('refreshAllHint')}
              aria-label={t('refreshAll')}
              onClick={refreshAll}
            >
              <RefreshIcon />
              <span>{refreshingAll ? t('refreshingAll') : t('refreshAll')}</span>
            </button>
          </div>
          <div className="wrc-narrow-ops">
            <div className="wrc-stat"><b>{allShots.length}</b><i>{t('generated')}</i></div>
            <button
              type="button"
              className="wrc-icon-btn"
              aria-label={lang === 'en' ? 'Search / Commands (Cmd+K)' : '快捷搜索与命令 (⌘K)'}
              title={lang === 'en' ? 'Search / Commands (Cmd+K)' : '快捷搜索与命令 (⌘K)'}
              onClick={() => setCmdOpen(true)}
            >
              <SearchIcon />
            </button>
            <button
              ref={prefsToggleRef}
              type="button"
              className="wrc-icon-btn wrc-prefs-toggle"
              aria-expanded={prefsMenuOpen}
              aria-label={t('settingsLabel')}
              title={t('settingsLabel')}
              onClick={() => setPrefsMenuOpen(v => !v)}
            >
              {accountText ? <i className="wrc-account-dot wrc-prefs-toggle-dot" aria-hidden="true" /> : null}
              <SlidersIcon />
            </button>
          </div>
        </div>

        <div className="wrc-cmd-row">
          <button type="button" className="wrc-cmd-trigger" onClick={() => setCmdOpen(true)}>
            <SearchIcon />
            <span>{lang === 'en' ? 'Search or jump…' : '搜索或跳转…'}</span>
            <kbd>⌘K</kbd>
          </button>
        </div>

        <nav className="wrc-nav" role="tablist">
          <span className="wrc-nav-group-label">{t('navExplore')}</span>
          <button
            type="button"
            className="wrc-tab"
            role="tab"
            data-on={view === 'web' ? '1' : '0'}
            onClick={() => { setView('web'); writeStorage('wr-active-view', 'web'); }}
          >
            <GlobeIcon />
            <span>{t('tabWeb')}</span>
          </button>
          <button
            type="button"
            className="wrc-tab"
            role="tab"
            data-on={view === 'plaza' ? '1' : '0'}
            onClick={() => { setView('plaza'); writeStorage('wr-active-view', 'plaza'); }}
          >
            <SparklesIcon />
            <span>{t('tabPlaza')}</span>
            <b>{plazaCollections.length}</b>
          </button>

          <span className="wrc-nav-group-label">{t('navStudio')}</span>
          <button
            type="button"
            className="wrc-tab"
            role="tab"
            data-on={view === 'library' ? '1' : '0'}
            onClick={() => { setView('library'); writeStorage('wr-active-view', 'library'); }}
          >
            <FilmIcon />
            <span>{t('tabLibrary')}</span>
            {waiting && <i className="wrc-tab-pulse" aria-hidden="true" />}
            <b>{allShots.length}</b>
          </button>
          <button
            type="button"
            className="wrc-tab"
            role="tab"
            data-on={view === 'canvases' ? '1' : '0'}
            onClick={() => { setCanvasFrame(null); setView('canvases'); writeStorage('wr-active-view', 'canvases'); }}
          >
            <CanvasIcon />
            <span>{t('tabCanvases')}</span>
            <b>{shownCanvases.length}</b>
          </button>
          <button
            type="button"
            className="wrc-tab"
            role="tab"
            data-on={view === 'assets' ? '1' : '0'}
            onClick={() => { setView('assets'); writeStorage('wr-active-view', 'assets'); }}
          >
            <MediaIcon />
            <span>{t('tabAssets')}</span>
            <b>{assetTotal}</b>
          </button>

          <span className="wrc-nav-group-label">{t('navTools')}</span>
          <button
            type="button"
            className="wrc-tab"
            role="tab"
            data-on={view === 'workflow' ? '1' : '0'}
            onClick={() => { setView('workflow'); writeStorage('wr-active-view', 'workflow'); }}
          >
            <WorkflowIcon />
            <span>{t('tabWorkflow')}</span>
            <b>{workflows.length}</b>
          </button>
          <button
            type="button"
            className="wrc-tab"
            role="tab"
            data-on={view === 'custom' ? '1' : '0'}
            onClick={() => { setView('custom'); writeStorage('wr-active-view', 'custom'); }}
          >
            <GridIcon />
            <span>{t('tabCustom')}</span>
            <b>{customTools.length}</b>
          </button>

          <div className="wrc-nav-links">
            {waiting && (
              <button type="button" disabled={refreshing} onClick={refresh}>
                <RefreshIcon />
                <span>{refreshing ? t('refreshing') : t('refreshTasks')}</span>
              </button>
            )}
            {view === 'plaza' && (
              <a href="https://workrally.qq.com/" target="_blank" rel="noopener noreferrer">
                <span>{t('openHome')}</span>
                <ExternalIcon />
              </a>
            )}
            {view === 'canvases' && (
              <a href={canvasManager} target="_blank" rel="noopener noreferrer">
                <span>{t('allProjects')}</span>
                <ExternalIcon />
              </a>
            )}
          </div>
        </nav>

        <div className="wrc-rail-foot" ref={prefsMenuRef} data-open={prefsMenuOpen ? '1' : '0'}>
          <div className="wrc-rail-tools">
            <button
              type="button"
              className="wrc-rail-tool-btn"
              data-on={specsEnabled ? '1' : '0'}
              onClick={() => { setPrefsMenuOpen(false); setSpecsOpen(true); }}
            >
              <SlidersIcon />
              <span>{lang === 'en' ? 'Specs' : '默认参数'}</span>
              {specsEnabled && <i className="wrc-account-dot" aria-hidden="true" />}
            </button>
            <button
              type="button"
              className="wrc-rail-tool-btn"
              onClick={() => { setPrefsMenuOpen(false); setRecipesOpen(true); }}
            >
              <BookmarkIcon />
              <span>{lang === 'en' ? 'Recipes' : '配方库'}</span>
              {recipes.length > 0 && <b>{recipes.length}</b>}
            </button>
          </div>
          <div className="wrc-rail-stat">
            <span>{t('generated')}</span>
            <b>{allShots.length}</b>
          </div>
          <div className="wrc-rail-account">
            {accountText ? (
              <span className="wrc-account-pill" title={accountText}>
                <i className="wrc-account-dot" aria-hidden="true" />
                <strong>{accountText}</strong>
              </span>
            ) : null}
            <button
              type="button"
              className="wrc-refresh-btn wrc-top-switch-btn"
              onClick={() => {
                setPrefsMenuOpen(false);
                switchWorkrallyAccount();
              }}
            >
              {accountText ? t('switchAccount') : t('connectAccount')}
            </button>
          </div>
          <div className="wrc-rail-controls">
            <div className="wrc-seg" role="group" aria-label="Language">
              <button type="button" data-on={lang === 'zh' ? '1' : '0'} onClick={() => { setLang('zh'); writeStorage('wr-lang', 'zh'); }}>中</button>
              <button type="button" data-on={lang === 'en' ? '1' : '0'} onClick={() => { setLang('en'); writeStorage('wr-lang', 'en'); }}>EN</button>
            </div>
            <div className="wrc-seg wrc-skins" role="group" aria-label="Theme">
              {SKINS.map(skin => (
                <button
                  key={skin.id}
                  type="button"
                  data-theme={skin.id}
                  data-on={theme === skin.id ? '1' : '0'}
                  title={lang === 'en' ? skin.labelEn : skin.label}
                  onClick={() => { setTheme(skin.id); writeStorage('wr-theme', skin.id); }}
                >
                  <i className="wrc-skin-dot" style={{ '--swatch': skin.swatch }} aria-hidden="true" />
                  <span>{lang === 'en' ? skin.labelEn : skin.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </aside>

      <div className="wrc-main">
      <div className="wrc-stage">
        <AccountCard connection={studio.connection} onConnection={applyConnection} />
        {(error || refreshError) && (
          <div className="wrc-banner-pad">
            <div className="wr-note" role="status">
              <span className="wr-note__dot"><StateDot state="error" /></span>
              <span className="wr-note__text">{error || refreshError}</span>
            </div>
          </div>
        )}

        {view === 'workflow' && (
          <WorkflowView
            workflows={workflows}
            onChangeWorkflows={persistWorkflows}
            lang={lang}
            onSay={say}
            onJump={jumpFromWorkflow}
            onPush={(text, label) => pushPromptToDeepSeek(text, label, 'place', '')}
            availableAssets={availableWorkflowAssets}
            recipes={recipes}
            externalActiveId={externalWfId}
            onConsumeExternalActive={() => setExternalWfId('')}
          />
        )}

        {view === 'custom' && activeCustomTool && (
          <section className="wrc-panel wrc-web" role="tabpanel" aria-label={activeCustomTool.name}>
            <div className="wrc-canvas-editor-bar">
              <button type="button" onClick={() => setCustomActiveId('')}>{t('customBack')}</button>
              <strong>{activeCustomTool.name}{activeCustomTool.tag ? ` · ${activeCustomTool.tag}` : ''}</strong>
              <button type="button" onClick={() => setCustomReloadKey(k => k + 1)}>{t('customReload')}</button>
              {activeCustomTool.kind !== 'builtin' && (
                <button type="button" onClick={() => openCustomEditor(activeCustomTool)}>{t('customEdit')}</button>
              )}
              {activeCustomTool.url ? (
                <a href={activeCustomTool.url} target="_blank" rel="noopener noreferrer">{t('canvasBrowser')}</a>
              ) : null}
            </div>
            {customTools.length > 1 && (
              <div className="wrc-web-picks">
                {customTools.map(item => (
                  <button
                    key={item.id}
                    type="button"
                    data-on={item.id === activeCustomTool.id ? '1' : '0'}
                    onClick={() => launchCustomTool(item)}
                  >
                    {item.name}
                  </button>
                ))}
              </div>
            )}
            {activeCustomTool.kind === 'builtin' && activeCustomTool.id === 'easy-writing' ? (
              <EasyWritingWorkbench
                key={customReloadKey}
                lang={lang}
                onSay={say}
                onPush={(text, label) => pushPromptToDeepSeek(text, label, 'place', '')}
              />
            ) : activeCustomTool.kind === 'builtin' && activeCustomTool.id === 'openmotion' ? (
              <OpenMotionWorkbench
                key={customReloadKey}
                lang={lang}
                onSay={say}
                onPush={(text, label) => pushPromptToDeepSeek(text, label, 'place', 'video')}
              />
            ) : activeCustomTool.kind === 'builtin' && activeCustomTool.id === 'ai-manju-skills' ? (
              <ManjuWorkbench
                key={customReloadKey}
                lang={lang}
                onSay={say}
                onPush={(text, label) => pushPromptToDeepSeek(text, label, 'place', '')}
              />
            ) : activeCustomTool.kind === 'builtin' && activeCustomTool.id === 'paipiange-nvzhuang' ? (
              <CostumeWorkbench
                key={customReloadKey}
                lang={lang}
                onSay={say}
                onPush={(text, label) => pushPromptToDeepSeek(text, label, 'place', 'image')}
              />
            ) : activeCustomTool.kind === 'snippet' ? (
              <iframe
                key={`${activeCustomTool.id}-${customReloadKey}`}
                title={activeCustomTool.name}
                sandbox="allow-scripts"
                srcDoc={activeCustomTool.code}
              />
            ) : (
              <DesktopWebFrame
                key={activeCustomTool.id}
                title={activeCustomTool.name}
                url={activeCustomTool.url}
                workspace="workrally-custom"
                navToken={customReloadKey}
              />
            )}
          </section>
        )}

        {view === 'custom' && !activeCustomTool && (
          <section className="wrc-panel wrc-custom" role="tabpanel" aria-label={t('customTitle')}>
            <header className="wrc-page-head">
              <div className="wrc-page-head-left">
                <h2 className="wrc-page-title">{t('customTitle')}</h2>
                <span className="wrc-canvas-meta">{t('customSummary')(customTools.length)}</span>
              </div>
              <div className="wrc-page-head-right">
                <button
                  type="button"
                  className="wrc-refresh-btn"
                  data-on={customPanelMode === 'catalog' ? '1' : '0'}
                  onClick={() => setCustomPanelMode(m => (m === 'catalog' ? 'none' : 'catalog'))}
                >
                  <span>{t('customCatalogBtn')}</span>
                </button>
                <button
                  type="button"
                  className="wrc-refresh-btn wrc-btn-primary"
                  onClick={() => openCustomEditor(null)}
                >
                  <span>{t('customAddBtn')}</span>
                </button>
                <button
                  type="button"
                  className="wrc-refresh-btn"
                  onClick={() => {
                    persistCustom(defaultCustomTools());
                    say(t('toastCustomSaved'));
                  }}
                >
                  <span>{t('customReset')}</span>
                </button>
              </div>
            </header>

            <div className="wrc-filter-bar">
              <div className="wrc-filter-bar-left">
                <div className="wrc-seg" role="group" aria-label={t('customCat')}>
                  {CUSTOM_CATEGORIES.map(cat => (
                    <button
                      key={cat.id}
                      type="button"
                      data-on={customCat === cat.id ? '1' : '0'}
                      onClick={() => setCustomCat(cat.id)}
                    >
                      {lang === 'en' ? cat.labelEn : cat.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {customPanelMode === 'form' && (
              <form
                className="wrc-custom-form"
                onSubmit={(event) => {
                  event.preventDefault();
                  const saved = upsertCustomTool(customTools, customDraft);
                  if (!saved) {
                    setCustomFormErr(t('customInvalid'));
                    return;
                  }
                  persistCustom(saved.list);
                  setCustomPanelMode('none');
                  setCustomFormErr('');
                  say(t('toastCustomSaved'));
                }}
              >
                <div className="wrc-custom-form-head">
                  <strong>{customDraft.id ? t('customFormEdit') : t('customFormTitle')}</strong>
                  <button type="button" onClick={() => setCustomPanelMode('none')}>{t('customCancel')}</button>
                </div>
                <div className="wrc-custom-form-grid">
                  <label>
                    <span>{t('customName')}</span>
                    <input
                      value={customDraft.name}
                      placeholder={t('customNamePh')}
                      onChange={e => setCustomDraft(prev => ({ ...prev, name: e.target.value }))}
                    />
                  </label>
                  <label>
                    <span>{t('customKind')}</span>
                    <select
                      value={customDraft.kind}
                      onChange={e => setCustomDraft(prev => ({ ...prev, kind: e.target.value }))}
                    >
                      <option value="embed">{t('customKindEmbed')}</option>
                      <option value="external">{t('customKindExternal')}</option>
                      <option value="snippet">{t('customKindSnippet')}</option>
                    </select>
                  </label>
                  <label>
                    <span>{t('customCat')}</span>
                    <select
                      value={customDraft.category}
                      onChange={e => setCustomDraft(prev => ({ ...prev, category: e.target.value }))}
                    >
                      {CUSTOM_CATEGORIES.filter(c => c.id !== 'all').map(cat => (
                        <option key={cat.id} value={cat.id}>{lang === 'en' ? cat.labelEn : cat.label}</option>
                      ))}
                    </select>
                  </label>
                  {customDraft.kind !== 'snippet' && (
                    <label className="wrc-custom-wide">
                      <span>{t('customUrl')}</span>
                      <input
                        value={customDraft.url}
                        placeholder={t('customUrlPh')}
                        onChange={e => setCustomDraft(prev => ({ ...prev, url: e.target.value }))}
                      />
                    </label>
                  )}
                  <label>
                    <span>{t('customRepo')}</span>
                    <input
                      value={customDraft.repo}
                      placeholder={t('customRepoPh')}
                      onChange={e => setCustomDraft(prev => ({ ...prev, repo: e.target.value }))}
                    />
                  </label>
                  <label>
                    <span>{t('customDesc')}</span>
                    <input
                      value={customDraft.desc}
                      placeholder={t('customDescPh')}
                      onChange={e => setCustomDraft(prev => ({ ...prev, desc: e.target.value }))}
                    />
                  </label>
                  {customDraft.kind === 'snippet' && (
                    <label className="wrc-custom-wide">
                      <span>{t('customCode')}</span>
                      <textarea
                        rows={7}
                        value={customDraft.code}
                        placeholder={t('customCodePh')}
                        onChange={e => setCustomDraft(prev => ({ ...prev, code: e.target.value }))}
                      />
                    </label>
                  )}
                </div>
                {customFormErr ? <p className="wrc-custom-err">{customFormErr}</p> : null}
                <div className="wrc-custom-form-actions">
                  <button type="submit" className="wrc-refresh-btn wrc-btn-primary">{t('customSave')}</button>
                  <button type="button" className="wrc-refresh-btn" onClick={() => setCustomPanelMode('none')}>{t('customCancel')}</button>
                </div>
              </form>
            )}

            {customPanelMode === 'catalog' && (
              <div className="wrc-custom-catalog">
                <div className="wrc-custom-catalog-head">
                  <strong>{t('customCatalogBtn')}</strong>
                  <button type="button" onClick={() => setCustomPanelMode('none')}>{t('collapse')}</button>
                </div>
                <div className="wrc-custom-grid">
                  {shownCatalog.map((item) => {
                    const added = customInstalledIds.has(item.id);
                    return (
                      <div key={item.id} className="wrc-custom-card wrc-custom-card--cat">
                        <div className="wrc-custom-card-top">
                          <strong>{item.name}</strong>
                          {item.tag ? <span className="wrc-custom-tag">{item.tag}</span> : null}
                        </div>
                        <p>{lang === 'en' ? (item.descEn || item.desc) : item.desc}</p>
                        <div className="wrc-custom-card-foot">
                          {item.repo ? <a href={item.repo} target="_blank" rel="noopener noreferrer">GitHub</a> : <span />}
                          <button
                            type="button"
                            className="wrc-refresh-btn"
                            disabled={added}
                            onClick={() => {
                              persistCustom(addCatalogTool(customTools, item.id));
                              say(t('toastCustomAdded'));
                            }}
                          >
                            {added ? t('customAdded') : `+ ${t('customAdd')}`}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {shownCustomTools.length === 0 ? (
              <div className="wrc-empty-card">
                <span className="wrc-empty-card__icon"><GridIcon /></span>
                <h3>{customTools.length === 0 ? t('customEmptyTitle') : t('customCatEmpty')}</h3>
                <p>{customTools.length === 0 ? t('customEmptyDesc') : t('customEmpty')}</p>
                <div className="wrc-empty-card__acts">
                  {customTools.length === 0 ? (
                    <>
                      <button type="button" className="wrc-refresh-btn wrc-btn-primary" onClick={() => openCustomEditor(null)}>
                        <PlusIcon />
                        <span>{t('customAddBtn').replace(/^\+\s*/, '')}</span>
                      </button>
                      <button
                        type="button"
                        className="wrc-refresh-btn"
                        onClick={() => {
                          persistCustom(defaultCustomTools());
                          say(t('toastCustomSaved'));
                        }}
                      >
                        <span>{t('customReset')}</span>
                      </button>
                    </>
                  ) : (
                    <button type="button" className="wrc-refresh-btn" onClick={() => setCustomCat('all')}>
                      <span>{t('customShowAll')}</span>
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="wrc-custom-grid">
                {shownCustomTools.map((tool) => (
                  <div key={tool.id} className="wrc-custom-card">
                    <button
                      type="button"
                      className="wrc-custom-card-main"
                      onClick={() => launchCustomTool(tool)}
                    >
                      <div className="wrc-custom-card-top">
                        <strong>{tool.name}</strong>
                        <span className="wrc-custom-tag">
                          {tool.tag || (tool.kind === 'snippet' ? 'HTML' : tool.kind === 'external' ? 'Web' : 'Embed')}
                        </span>
                      </div>
                      <p>{(lang === 'en' ? (tool.descEn || tool.desc) : tool.desc) || tool.url}</p>
                      {tool.url ? <small>{tool.url}</small> : null}
                    </button>
                    <div className="wrc-custom-card-foot">
                      <div className="wrc-custom-ops">
                        <button type="button" onClick={() => launchCustomTool(tool)}>{t('customOpen')}</button>
                        {tool.kind !== 'builtin' && (
                          <button type="button" onClick={() => openCustomEditor(tool)}>{t('customEdit')}</button>
                        )}
                        <button
                          type="button"
                          title="←"
                          onClick={() => persistCustom(moveCustomTool(customTools, tool.id, -1))}
                        >
                          ←
                        </button>
                        <button
                          type="button"
                          title="→"
                          onClick={() => persistCustom(moveCustomTool(customTools, tool.id, 1))}
                        >
                          →
                        </button>
                        <button
                          type="button"
                          className="wrc-btn-danger"
                          onClick={() => {
                            persistCustom(removeCustomTool(customTools, tool.id));
                            say(t('toastCustomRemoved'));
                          }}
                        >
                          {t('customRemove')}
                        </button>
                      </div>
                      {tool.repo ? <a href={tool.repo} target="_blank" rel="noopener noreferrer">GitHub</a> : null}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {webMounted && (
          <section
            className="wrc-panel wrc-web"
            role="tabpanel"
            aria-label={t('tabWeb')}
            aria-hidden={view !== 'web'}
            data-hidden={view !== 'web' ? '1' : '0'}
          >
            <form
              className="wrc-web-bar"
              onSubmit={(event) => {
                event.preventDefault();
                const hit = resolveWebCommand(webText, canvasProjects);
                if (!hit) {
                  setWebHint(t('webMiss'));
                  return;
                }
                setWebUrl(hit.url);
                setWebNavToken(n => n + 1);
                setWebHint('');
                setWebText('');
                writeStorage('wr-web-url', hit.url);
              }}
            >
              <div className="wrc-web-nav-group">
                <button
                  type="button"
                  className="wrc-web-nav-btn"
                  title={t('webBack')}
                  aria-label={t('webBack')}
                  disabled={!webNavState.canGoBack}
                  onClick={() => webActionsRef.current?.goBack?.()}
                >
                  <ChevronLeftIcon />
                </button>
                <button
                  type="button"
                  className="wrc-web-nav-btn"
                  title={t('webForward')}
                  aria-label={t('webForward')}
                  disabled={!webNavState.canGoForward}
                  onClick={() => webActionsRef.current?.goForward?.()}
                >
                  <ChevronRightIcon />
                </button>
                <button
                  type="button"
                  className="wrc-web-nav-btn"
                  title={t('webReload')}
                  aria-label={t('webReload')}
                  onClick={() => {
                    if (webActionsRef.current?.reload) webActionsRef.current.reload();
                    else setWebNavToken(n => n + 1);
                  }}
                >
                  <RefreshIcon />
                </button>
              </div>
              <div className="wrc-web-input-wrap">
                <input
                  value={webText}
                  placeholder={t('webPlaceholder')}
                  aria-label={t('webPlaceholder')}
                  onChange={(event) => setWebText(event.target.value)}
                />
                {webText && (
                  <button
                    type="button"
                    className="wrc-search-clear"
                    aria-label={t('clear')}
                    onClick={() => { setWebText(''); setWebHint(''); }}
                  >
                    <CloseIcon />
                  </button>
                )}
              </div>
              <button type="submit">{t('webGo')}</button>
              <a href={webUrl} target="_blank" rel="noopener noreferrer">
                <span>{t('canvasBrowser')}</span>
                <ExternalIcon />
              </a>
            </form>
            <div className="wrc-web-picks">
              {WEB_PAGES.map(page => (
                <button
                  key={page.id}
                  type="button"
                  data-on={webPath === page.path ? '1' : '0'}
                  onClick={() => {
                    const url = `https://workrally.qq.com${page.path === '/' ? '/' : page.path}`;
                    setWebUrl(url);
                    setWebNavToken(n => n + 1);
                    setWebHint('');
                    writeStorage('wr-web-url', url);
                  }}
                >
                  {lang === 'en' ? page.labelEn : page.label}
                </button>
              ))}
            </div>
            {webHint ? <p className="wrc-canvas-empty">{webHint}</p> : null}
            <DesktopWebFrame
              title="WorkRally"
              url={webUrl}
              workspace="workrally-web"
              navToken={webNavToken}
              actionsRef={webActionsRef}
              onNavState={setWebNavState}
              onNavigate={(nextUrl) => {
                const safe = safeWorkrallyUrl(nextUrl);
                if (safe) {
                  setWebUrl(safe);
                  writeStorage('wr-web-url', safe);
                }
              }}
            />
          </section>
        )}

        {view === 'plaza' && (
          <>
          <section className="wrc-panel" role="tabpanel" aria-label={t('tabPlaza')}>
            <header className="wrc-page-head">
              <div className="wrc-page-head-left">
                <h2 className="wrc-page-title">{t('tabPlaza')}</h2>
                <span className="wrc-canvas-meta">
                  {plazaQuery.trim()
                    ? t('plazaSearchHit')(plazaSearchItems.length, plazaQuery.trim())
                    : t('plazaCollectionsCount')(plazaCollections.length)}
                </span>
              </div>
              <div className="wrc-page-head-right">
                <div className="wrc-search-box">
                  <SearchIcon />
                  <input
                    value={plazaQuery}
                    placeholder={t('plazaSearch')}
                    aria-label={t('plazaSearch')}
                    onChange={e => setPlazaQuery(e.target.value)}
                  />
                  {plazaQuery && (
                    <button
                      type="button"
                      className="wrc-search-clear"
                      aria-label={t('clear')}
                      onClick={() => setPlazaQuery('')}
                    >
                      <CloseIcon />
                    </button>
                  )}
                </div>
              </div>
            </header>

            {plaza.error && (
              <div className="wrc-banner-pad" style={{ paddingBottom: 10 }}>
                <div className="wr-note" role="status">
                  <span className="wr-note__dot"><StateDot state="error" /></span>
                  <span className="wr-note__text">{plaza.error}</span>
                  <button type="button" className="wrc-refresh-btn" style={{ marginLeft: 'auto' }} onClick={plaza.retry}>
                    {t('plazaRetry')}
                  </button>
                </div>
              </div>
            )}

            {plaza.loading && plazaCollections.length === 0 ? (
              <div className="wrc-skeleton-grid" aria-label={t('plazaLoading')}>
                {[0, 1, 2, 3, 4, 5].map(n => <div key={n} className="wrc-skeleton" />)}
              </div>
            ) : plazaQuery.trim() ? (
              <div className="wrc-shelf" style={{ borderTop: 0 }}>
                {plazaSearchItems.length === 0 ? (
                  <div className="wrc-empty-card">
                    <span className="wrc-empty-card__icon"><SparklesIcon /></span>
                    <h3>{t('plazaEmptySearch')}</h3>
                    <div className="wrc-empty-card__acts">
                      <button type="button" className="wrc-refresh-btn" onClick={() => setPlazaQuery('')}>
                        {t('clearFilter')}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="wrc-items">
                    {plazaSearchItems.map((item) => {
                      const sub = (item.description || item.prompt || '').replace(/\s+/g, ' ').trim();
                      return (
                        <article key={`${item.collectionId}-${item.id}`} className="wrc-item" data-on={item.id === plazaItemId ? '1' : '0'}>
                          <button
                            type="button"
                            className="wrc-item-pick"
                            onClick={() => {
                              setPlazaItemId(item.id);
                              setSelectedShotId('');
                              setPlazaDetailItem(item);
                            }}
                          >
                            <span className="wrc-item-media">
                              {item.video ? (
                                <>
                                  <video
                                    src={`${item.video}#t=0.4`}
                                    poster={item.cover || ''}
                                    muted
                                    loop
                                    playsInline
                                    preload="metadata"
                                    onMouseEnter={e => e.currentTarget.play?.()?.catch?.(() => {})}
                                    onMouseLeave={e => e.currentTarget.pause?.()}
                                  />
                                  <span className="wrc-media-badge"><PlayIcon /></span>
                                </>
                              ) : item.cover
                                ? <img src={item.cover} alt="" loading="lazy" />
                                : <span className="wrc-item-glyph">{item.category || item.collectionTitle}</span>}
                            </span>
                            <strong>{item.title}</strong>
                            <small>{sub}</small>
                          </button>
                          <div className="wrc-item-foot">
                            <button
                              type="button"
                              className="wrc-use"
                              onClick={() => {
                                setPlazaItemId(item.id);
                                setSelectedShotId('');
                                pushPromptToDeepSeek(
                                  item.prompt || item.description || item.title,
                                  item.title,
                                  'place',
                                  itemModality(item),
                                );
                              }}
                            >
                              {t('pushToDialog')}
                            </button>
                            {item.cover && (
                              <button
                                type="button"
                                className="wrc-icon-btn wrc-item-tray-btn"
                                data-on={trayItems.some(row => row.id === `plaza:${item.id}`) ? '1' : '0'}
                                title={lang === 'en' ? 'Add cover to Staging Tray' : '加入多图创作篮'}
                                aria-label={lang === 'en' ? 'Add cover to Staging Tray' : '加入多图创作篮'}
                                onClick={() => toggleTrayItem({
                                  id: `plaza:${item.id}`,
                                  title: item.title,
                                  thumb: item.cover,
                                  url: item.cover,
                                  attachSrc: '',
                                  mediaType: 'image',
                                })}
                              >
                                <LayersIcon />
                              </button>
                            )}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : (
              <>
                {plazaCollections.length > 0 && (
                  <div className="wrc-plaza-strip" data-open={plazaExpanded ? '1' : '0'}>
                    {plazaCollections.map((col) => {
                      const on = activeCol?.id === col.id;
                      const thumb = col.covers?.[0];
                      return (
                        <button
                          key={col.id}
                          type="button"
                          className="wrc-plaza-pill"
                          data-on={on ? '1' : '0'}
                          data-has-thumb={thumb ? '1' : '0'}
                          aria-pressed={on}
                          onClick={() => { setPlazaColId(col.id); setPlazaPage(0); }}
                        >
                          {thumb ? <img src={thumb} alt="" loading="lazy" /> : null}
                          <span>{colTitle(col)}</span>
                          <b className="wrc-plaza-pill-cnt">{col.count}</b>
                        </button>
                      );
                    })}
                    {plazaCollections.length > 4 && (
                      <button
                        type="button"
                        className="wrc-plaza-toggle"
                        aria-expanded={plazaExpanded}
                        onClick={() => {
                          const next = !plazaExpanded;
                          setPlazaExpanded(next);
                          writeStorage('wr-plaza-expanded', next ? '1' : '0');
                        }}
                      >
                        {plazaExpanded ? t('collapseCollections') : t('expandCollections')(plazaCollections.length)}
                      </button>
                    )}
                  </div>
                )}

                {activeCol && (
                  <div className="wrc-shelf">
                    <div className="wrc-shelf-head">
                      <strong>{colTitle(activeCol)}</strong>
                      <span>{colDesc(activeCol) || t('shelfHint')(colItems.length)}</span>
                      <span className="wrc-shelf-count">{colItems.length}</span>
                    </div>

                    <div className="wrc-items">
                      {sliceItems.map((item) => {
                        const sub = (item.description || item.prompt || '').replace(/\s+/g, ' ').trim();
                        return (
                          <article key={item.id} className="wrc-item" data-on={item.id === plazaItemId ? '1' : '0'}>
                            <button
                              type="button"
                              className="wrc-item-pick"
                              onClick={() => {
                                setPlazaItemId(item.id);
                                setSelectedShotId('');
                                setPlazaDetailItem({ ...item, collectionTitle: colTitle(activeCol) });
                              }}
                            >
                              <span className="wrc-item-media">
                                {item.video
                                  ? (
                                    <>
                                      <video
                                        src={`${item.video}#t=0.4`}
                                        poster={item.cover || ''}
                                        muted
                                        loop
                                        playsInline
                                        preload="metadata"
                                        onMouseEnter={e => e.currentTarget.play?.()?.catch?.(() => {})}
                                        onMouseLeave={e => e.currentTarget.pause?.()}
                                      />
                                      <span className="wrc-media-badge"><PlayIcon /></span>
                                    </>
                                  )
                                  : item.cover
                                    ? <img src={item.cover} alt="" loading="lazy" />
                                    : <span className="wrc-item-glyph">{item.category || colTitle(activeCol)}</span>}
                              </span>
                              <strong>{item.title}</strong>
                              <small>{sub}</small>
                            </button>
                            <div className="wrc-item-foot">
                              <button
                                type="button"
                                className="wrc-use"
                                onClick={() => {
                                  setPlazaItemId(item.id);
                                  setSelectedShotId('');
                                  pushPromptToDeepSeek(
                                    item.prompt || item.description || item.title,
                                    item.title,
                                    'place',
                                    itemModality({ ...item, collectionTitle: activeCol.title }),
                                  );
                                }}
                              >
                                {t('pushToDialog')}
                              </button>
                              {item.cover && (
                                <button
                                  type="button"
                                  className="wrc-icon-btn wrc-item-tray-btn"
                                  data-on={trayItems.some(row => row.id === `plaza:${item.id}`) ? '1' : '0'}
                                  title={lang === 'en' ? 'Add cover to Staging Tray' : '加入多图创作篮'}
                                  aria-label={lang === 'en' ? 'Add cover to Staging Tray' : '加入多图创作篮'}
                                  onClick={() => toggleTrayItem({
                                    id: `plaza:${item.id}`,
                                    title: item.title,
                                    thumb: item.cover,
                                    url: item.cover,
                                    attachSrc: '',
                                    mediaType: 'image',
                                  })}
                                >
                                  <LayersIcon />
                                </button>
                              )}
                            </div>
                          </article>
                        );
                      })}
                    </div>

                    {totalPages > 1 && (
                      <div className="wrc-pager-footer">
                        <nav className="wrc-pager">
                          <button type="button" disabled={safePage === 0} onClick={() => setPlazaPage(Math.max(0, safePage - 1))}>{t('prevPage')}</button>
                          {pageNums.map(idx => (
                            <button key={idx} type="button" data-on={idx === safePage ? '1' : '0'} onClick={() => setPlazaPage(idx)}>
                              {idx + 1}
                            </button>
                          ))}
                          <button type="button" disabled={safePage >= totalPages - 1} onClick={() => setPlazaPage(Math.min(totalPages - 1, safePage + 1))}>{t('nextPage')}</button>
                        </nav>
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </section>

          {plazaDetailItem && (
            <div
              className="wrc-asset-detail"
              role="presentation"
              onMouseDown={(event) => { if (event.target === event.currentTarget) setPlazaDetailItem(null); }}
            >
              <div className="wrc-asset-detail-card" role="dialog" aria-modal="true" aria-label={plazaDetailItem.title}>
                <div className="wrc-asset-detail-head">
                  <span className="wrc-canvas-meta">{plazaDetailItem.collectionTitle || plazaDetailItem.category || t('tabPlaza')}</span>
                  <button type="button" className="wrc-asset-detail-close" onClick={() => setPlazaDetailItem(null)}>
                    <CloseIcon />
                    <span>{t('assetClose')}</span>
                  </button>
                </div>
                <div className="wrc-asset-detail-body">
                  {(plazaDetailItem.video || plazaDetailItem.cover) ? (
                    <div className="wrc-asset-detail-stage">
                      {plazaDetailItem.video ? (
                        <video
                          key={plazaDetailItem.id}
                          src={plazaDetailItem.video}
                          poster={plazaDetailItem.cover || undefined}
                          controls
                          autoPlay
                          muted
                          loop
                          playsInline
                        />
                      ) : (
                        <img src={plazaDetailItem.cover} alt={plazaDetailItem.title} />
                      )}
                    </div>
                  ) : null}
                  <div className="wrc-asset-detail-side">
                    <h2 className="wrc-asset-detail-title">{plazaDetailItem.title}</h2>
                    {plazaDetailItem.description ? (
                      <p className="wrc-asset-detail-sub">{plazaDetailItem.description}</p>
                    ) : null}
                    <section className="wrc-asset-prompt">
                      <header>
                        <h3>{t('assetPrompt')}</h3>
                        <button
                          type="button"
                          onClick={() => copyClipboard(
                            cleanTemplatePrompt(plazaDetailItem.prompt || plazaDetailItem.description || plazaDetailItem.title, itemModality(plazaDetailItem)),
                            () => setPlazaPromptCopied(true),
                          )}
                        >
                          <CopyIcon />
                          <span>{plazaPromptCopied ? t('assetCopied') : t('assetCopy')}</span>
                        </button>
                      </header>
                      <p>{cleanTemplatePrompt(plazaDetailItem.prompt || plazaDetailItem.description || plazaDetailItem.title, itemModality(plazaDetailItem)) || t('assetNoPrompt')}</p>
                    </section>
                    <div className="wrc-asset-detail-actions">
                      <button
                        type="button"
                        className="wrc-act wrc-act--primary"
                        onClick={() => {
                          pushPromptToDeepSeek(
                            plazaDetailItem.prompt || plazaDetailItem.description || plazaDetailItem.title,
                            plazaDetailItem.title,
                            'place',
                            itemModality(plazaDetailItem),
                          );
                          setPlazaDetailItem(null);
                        }}
                      >
                        {t('pushToDialog')}
                      </button>
                      <button
                        type="button"
                        className="wrc-act"
                        onClick={() => {
                          pushPromptToDeepSeek(
                            plazaDetailItem.prompt || plazaDetailItem.description || plazaDetailItem.title,
                            plazaDetailItem.title,
                            'revise',
                            itemModality(plazaDetailItem),
                          );
                          setPlazaDetailItem(null);
                        }}
                      >
                        {t('revise')}
                      </button>
                      {plazaDetailItem.cover && (
                        <button
                          type="button"
                          className="wrc-download"
                          data-on={trayItems.some(row => row.id === `plaza:${plazaDetailItem.id}`) ? '1' : '0'}
                          onClick={() => toggleTrayItem({
                            id: `plaza:${plazaDetailItem.id}`,
                            title: plazaDetailItem.title,
                            thumb: plazaDetailItem.cover,
                            url: plazaDetailItem.cover,
                            attachSrc: '',
                            mediaType: 'image',
                          })}
                        >
                          <LayersIcon />
                          <span>
                            {trayItems.some(row => row.id === `plaza:${plazaDetailItem.id}`)
                              ? (lang === 'en' ? 'In Tray' : '已在创作篮')
                              : (lang === 'en' ? '+ Tray' : '+ 创作篮')}
                          </span>
                        </button>
                      )}
                      {(() => {
                        const cleanBody = cleanTemplatePrompt(
                          plazaDetailItem.prompt || plazaDetailItem.description || plazaDetailItem.title,
                          itemModality(plazaDetailItem),
                        );
                        const saved = hasRecipeByPrompt(recipes, cleanBody);
                        return cleanBody ? (
                          <button
                            type="button"
                            className="wrc-download"
                            onClick={() => saveRecipeDraft({
                              title: plazaDetailItem.title,
                              prompt: cleanBody,
                              tags: [plazaDetailItem.collectionTitle || '', plazaDetailItem.category || ''].filter(Boolean),
                              modality: itemModality(plazaDetailItem),
                              thumb: plazaDetailItem.cover || '',
                            })}
                          >
                            {saved ? <BookmarkFilledIcon /> : <BookmarkIcon />}
                            <span>{saved ? (lang === 'en' ? 'Saved' : '已收藏') : (lang === 'en' ? 'Save Recipe' : '收藏配方')}</span>
                          </button>
                        ) : null;
                      })()}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
          </>
        )}

        {view === 'library' && (
          <section className="wrc-panel wrc-lib-panel" role="tabpanel" aria-label={t('tabLibrary')}>
            <header className="wrc-page-head">
              <div className="wrc-page-head-left">
                <h2 className="wrc-page-title">{t('tabLibrary')}</h2>
                <span className="wrc-canvas-meta">{shownShots.length} / {allShots.length}</span>
              </div>
              <div className="wrc-page-head-right">
                {(waiting || tasks.length > 0) && (
                  <button type="button" className="wrc-refresh-btn" disabled={refreshing} data-busy={refreshing ? '1' : '0'} onClick={refresh}>
                    <RefreshIcon />
                    <span>{refreshing ? t('refreshing') : t('refreshTasks')}</span>
                  </button>
                )}
              </div>
            </header>

            <div className="wrc-filter-bar">
              <div className="wrc-filter-bar-left">
                <div className="wrc-seg" role="group" aria-label={t('foldersTitle')}>
                  {[
                    ['all', 'folderAll', allShots.length],
                    ['image', 'folderImage', allShots.filter(s => s.mediaType === 'image').length],
                    ['video', 'folderVideo', allShots.filter(s => s.mediaType === 'video').length],
                  ].map(([id, key, cnt]) => (
                    <button
                      key={id}
                      type="button"
                      data-on={folder === id ? '1' : '0'}
                      onClick={() => setFolder(id)}
                    >
                      {t(key)} ({cnt})
                    </button>
                  ))}
                </div>
              </div>
              <div className="wrc-filter-bar-right">
                <div className="wrc-search-box">
                  <SearchIcon />
                  <input
                    value={shotQuery}
                    placeholder={t('libSearch')}
                    aria-label={t('libSearch')}
                    onChange={e => setShotQuery(e.target.value)}
                  />
                  {shotQuery && (
                    <button type="button" className="wrc-search-clear" aria-label={t('clear')} onClick={() => setShotQuery('')}>
                      <CloseIcon />
                    </button>
                  )}
                </div>
              </div>
            </div>

            {tasks.length > 0 && (
              <div className="wrc-lib-tasks-box">
                <div className="wrc-lib-section-head">
                  <h4>{t('libTasksTitle')} · {tasks.length}</h4>
                </div>
                <TaskList tasks={tasks} />
              </div>
            )}

            {tasks.length === 0 && shownShots.length === 0 ? (
              <div className="wrc-empty-card">
                <span className="wrc-empty-card__icon"><FilmIcon /></span>
                <h3>{allShots.length > 0 ? t('libEmptySearchTitle') : t('libEmptyTitle')}</h3>
                <p>{allShots.length > 0 ? t('libEmptySearchDesc') : t('libEmptyDesc')}</p>
                <div className="wrc-empty-card__acts">
                  {allShots.length > 0 ? (
                    <button type="button" className="wrc-refresh-btn" onClick={() => { setFolder('all'); setShotQuery(''); }}>
                      {t('clearFilter')}
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="wrc-refresh-btn wrc-btn-primary"
                        onClick={() => { setView('plaza'); writeStorage('wr-active-view', 'plaza'); }}
                      >
                        <SparklesIcon />
                        <span>{t('libGoPlaza')}</span>
                      </button>
                      <button
                        type="button"
                        className="wrc-refresh-btn"
                        onClick={() => { setCanvasFrame(null); setView('canvases'); writeStorage('wr-active-view', 'canvases'); }}
                      >
                        <CanvasIcon />
                        <span>{t('libGoCanvases')}</span>
                      </button>
                    </>
                  )}
                </div>
              </div>
            ) : null}

            {shownShots.length > 0 && (
              <div>
                {tasks.length > 0 && (
                  <div className="wrc-lib-section-head wrc-lib-section-head--shots">
                    <h4>{t('libShotsTitle')} · {shownShots.length}</h4>
                  </div>
                )}
                <div className="wrc-shot-grid">
                  {shownShots.map(shot => (
                    <div
                      key={shot.id}
                      role="button"
                      tabIndex={0}
                      className="wrc-tile"
                      data-on={shot.id === selectedShotId ? '1' : '0'}
                      title={shot.prompt || ''}
                      onClick={() => { setPlazaItemId(''); setSelectedShotId(''); setDetailShotId(shot.id); }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setPlazaItemId('');
                          setSelectedShotId('');
                          setDetailShotId(shot.id);
                        }
                      }}
                    >
                      {shot.mediaType === 'video' ? (
                        <>
                          <video
                            src={shot.src}
                            muted
                            loop
                            playsInline
                            preload="metadata"
                            onMouseEnter={e => e.currentTarget.play?.()?.catch?.(() => {})}
                            onMouseLeave={e => e.currentTarget.pause?.()}
                          />
                          <span className="wrc-media-badge"><PlayIcon /></span>
                        </>
                      ) : (
                        <img src={shot.src} alt="" loading="lazy" />
                      )}
                      {shot.mediaType === 'image' && (() => {
                        const inTray = trayItems.some(row => row.id === `shot:${shot.id}`);
                        return (
                          <button
                            type="button"
                            className="wrc-tile-tray"
                            data-on={inTray ? '1' : '0'}
                            title={lang === 'en' ? 'Toggle in Staging Tray' : '加入/移出多图创作篮'}
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleTrayItem({
                                id: `shot:${shot.id}`,
                                title: shot.prompt || shot.id,
                                thumb: shot.src || '',
                                url: shot.url || '',
                                attachSrc: shot.src || '',
                                mediaType: 'image',
                              });
                            }}
                          >
                            <LayersIcon />
                            <span>{inTray ? (lang === 'en' ? 'In Tray' : '已选') : (lang === 'en' ? '+ Tray' : '+ 篮')}</span>
                          </button>
                        );
                      })()}
                      <button
                        type="button"
                        className="wrc-tile-quick"
                        title={t('place')}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (!sid) { say(t('toastNoSession')); return; }
                          if (shot.mediaType === 'image') {
                            attachToSession(host, sid, shot)
                              .then(() => { say(t('toastPushed') + (shot.prompt || shot.id)); onPlaced?.(); })
                              .catch(err => say(err?.message || '写入失败'));
                          } else {
                            appendDraft(host, sid, shot.url || shot.prompt || '');
                            say(t('toastPushed') + (shot.prompt || shot.id));
                            onPlaced?.();
                          }
                        }}
                      >
                        <InsertIcon />
                        <span>{t('place')}</span>
                      </button>
                      <span className="name">{shot.prompt || shot.id}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        {view === 'canvases' && canvasFrame && (
          <section className="wrc-panel wrc-canvas-editor" role="tabpanel" aria-label={canvasFrame.title}>
            <div className="wrc-canvas-editor-bar">
              <button type="button" onClick={() => setCanvasFrame(null)}>
                <BackIcon />
                <span>{t('canvasBack')}</span>
              </button>
              <strong>{canvasFrame.title}</strong>
              <a href={canvasFrame.url} target="_blank" rel="noopener noreferrer">
                <span>{t('canvasBrowser')}</span>
                <ExternalIcon />
              </a>
            </div>
            <DesktopWebFrame title={canvasFrame.title} url={canvasFrame.url} workspace="workrally-web" />
          </section>
        )}

        {view === 'canvases' && !canvasFrame && (
          <section className="wrc-panel" role="tabpanel" aria-label={t('tabCanvases')}>
            <header className="wrc-page-head">
              <div className="wrc-page-head-left">
                <h2 className="wrc-page-title">{t('tabCanvases')}</h2>
                <span className="wrc-canvas-meta">{t('canvasSummary')(shownCanvases.length, accountText)}</span>
              </div>
              <div className="wrc-page-head-right">
                <button
                  type="button"
                  className="wrc-refresh-btn wrc-btn-primary"
                  disabled={canvasCreating}
                  data-busy={canvasCreating ? '1' : '0'}
                  onClick={makeCanvas}
                >
                  <PlusIcon />
                  <span>{canvasCreating ? t('creatingCanvas') : t('newCanvas')}</span>
                </button>
                <button
                  type="button"
                  className="wrc-refresh-btn"
                  disabled={canvasRefreshing}
                  data-busy={canvasRefreshing ? '1' : '0'}
                  onClick={() => refreshCanvases(true)}
                >
                  <RefreshIcon />
                  <span>{canvasRefreshing ? t('refreshingCanvases') : t('refreshCanvases')}</span>
                </button>
              </div>
            </header>

            <div className="wrc-filter-bar">
              <div className="wrc-filter-bar-left">
                <div className="wrc-search-box">
                  <SearchIcon />
                  <input
                    value={canvasQuery}
                    placeholder={t('canvasSearch')}
                    aria-label={t('canvasSearch')}
                    onChange={e => setCanvasQuery(e.target.value)}
                  />
                  {canvasQuery && (
                    <button type="button" className="wrc-search-clear" aria-label={t('clear')} onClick={() => setCanvasQuery('')}>
                      <CloseIcon />
                    </button>
                  )}
                </div>
                {canvasGroups.length > 0 && (
                  <div className="wrc-canvas-pick" ref={groupMenuRef} data-open={groupMenuOpen ? '1' : '0'}>
                    <button
                      type="button"
                      className="wrc-filter-select wrc-group-pick-btn"
                      aria-expanded={groupMenuOpen}
                      aria-haspopup="listbox"
                      onClick={() => setGroupMenuOpen(open => !open)}
                    >
                      {(canvasGroups.find(g => g.id === canvasGroupFilter)?.name) || t('allGroups')}
                    </button>
                    {groupMenuOpen && (
                      <div className="wrc-canvas-menu" role="listbox">
                        <div className="wrc-canvas-menu-list" style={{ marginTop: 0 }}>
                          <button
                            type="button"
                            role="option"
                            data-on={canvasGroupFilter ? '0' : '1'}
                            onMouseDown={(e) => {
                              e.preventDefault();
                              setCanvasGroupFilter('');
                              writeStorage('wr-canvas-group', '');
                              setGroupMenuOpen(false);
                            }}
                          >
                            {t('allGroups')}
                          </button>
                          {canvasGroups.map(g => (
                            <button
                              key={g.id}
                              type="button"
                              role="option"
                              data-on={g.id === canvasGroupFilter ? '1' : '0'}
                              onMouseDown={(e) => {
                                e.preventDefault();
                                setCanvasGroupFilter(g.id);
                                writeStorage('wr-canvas-group', g.id);
                                setGroupMenuOpen(false);
                              }}
                            >
                              {g.name}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
              <div className="wrc-filter-bar-right">
                <div className="wrc-seg" role="group">
                  {[['all', 'ownerAll'], ['mine', 'ownerMine'], ['shared', 'ownerShared']].map(([key, labelKey]) => (
                    <button
                      key={key}
                      type="button"
                      data-on={canvasOwnerFilter === key ? '1' : '0'}
                      onClick={() => { setCanvasOwnerFilter(key); writeStorage('wr-canvas-owner', key); }}
                    >
                      {t(labelKey)}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            {canvasRefreshing && shownCanvases.length === 0 ? (
              <div className="wrc-skeleton-grid" aria-label={t('canvasLoading')}>
                {[0, 1, 2, 3].map(n => <div key={n} className="wrc-skeleton" />)}
              </div>
            ) : shownCanvases.length === 0 ? (
              <div className="wrc-empty-card">
                <span className="wrc-empty-card__icon"><CanvasIcon /></span>
                <h3>{canvasProjects.length > 0 ? t('canvasSearchEmpty') : t('canvasEmpty')}</h3>
                <div className="wrc-empty-card__acts">
                  {canvasProjects.length > 0 ? (
                    <button
                      type="button"
                      className="wrc-refresh-btn"
                      onClick={() => {
                        setCanvasQuery('');
                        setCanvasOwnerFilter('all');
                        setCanvasGroupFilter('');
                        writeStorage('wr-canvas-owner', 'all');
                        writeStorage('wr-canvas-group', '');
                      }}
                    >
                      {t('clearFilter')}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="wrc-refresh-btn wrc-btn-primary"
                      disabled={canvasCreating}
                      onClick={makeCanvas}
                    >
                      <PlusIcon />
                      <span>{canvasCreating ? t('creatingCanvas') : t('newCanvas')}</span>
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="wrc-canvas-grid">
                {shownCanvases.map((project) => {
                  const counts = [];
                  if (project.images) counts.push(t('canvasImg')(project.images));
                  if (project.videos) counts.push(t('canvasVid')(project.videos));
                  if (project.texts) counts.push(t('canvasTxt')(project.texts));
                  const subBits = [project.groupName, project.updated].filter(Boolean);
                  const href = safeCanvasUrl(project.url, project.id);
                  return (
                    <a
                      key={project.id}
                      className="wrc-canvas-card"
                      href={href || project.url}
                      title={project.title}
                      onClick={(event) => {
                        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
                        event.preventDefault();
                        openCanvas(project);
                      }}
                    >
                      <div className="shot">
                        {project.thumb ? (
                          <img src={project.thumb} alt="" loading="lazy" />
                        ) : (
                          <div className="wrc-canvas-placeholder">
                            <CanvasIcon />
                            <span>{project.groupName || t('tabCanvases')}</span>
                          </div>
                        )}
                      </div>
                      <strong>{project.title}</strong>
                      {subBits.length > 0 ? <small>{subBits.join(' · ')}</small> : null}
                      {(counts.length > 0 || !project.mine) && (
                        <div className="wrc-meta-chips">
                          {counts.map(label => <span key={label} className="wrc-meta-chip">{label}</span>)}
                          {!project.mine && <span className="wrc-meta-chip wrc-meta-chip--accent">{t('canvasShared')}</span>}
                        </div>
                      )}
                    </a>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {view === 'assets' && (
          <>
          <section className="wrc-panel" role="tabpanel" aria-label={t('tabAssets')}>
            <header className="wrc-page-head">
              <div className="wrc-page-head-left">
                <h2 className="wrc-page-title">{t('tabAssets')}</h2>
                <span className="wrc-canvas-meta">{t('assetSummary')(assetTotal)}</span>
              </div>
              <div className="wrc-page-head-right">
                {assetPages > 1 && (
                  <span className="wrc-canvas-meta">{t('pageIndicator')(assetPage, assetPages)}</span>
                )}
              </div>
            </header>

            <div className="wrc-filter-bar">
              <div className="wrc-filter-bar-left">
                <form className="wrc-asset-search" onSubmit={(e) => { e.preventDefault(); commitAssetSearch(); }}>
                  <div className="wrc-search-box">
                    <SearchIcon />
                    <input
                      value={assetQueryDraft}
                      placeholder={t('assetSearch')}
                      maxLength={80}
                      aria-label={t('assetSearch')}
                      onChange={(e) => setAssetQueryDraft(e.target.value)}
                    />
                    {(assetQueryDraft || assetQuery) && (
                      <button
                        type="button"
                        className="wrc-search-clear"
                        aria-label={t('clear')}
                        onClick={() => {
                          setAssetQueryDraft('');
                          setAssetQuery('');
                          setAssetPage(1);
                        }}
                      >
                        <CloseIcon />
                      </button>
                    )}
                  </div>
                  <button type="submit">{t('assetSearchBtn')}</button>
                </form>
                <div className="wrc-canvas-pick" ref={canvasMenuRef} data-open={canvasMenuOpen ? '1' : '0'}>
                  <button
                    type="button"
                    className="wrc-filter-select wrc-canvas-pick-btn"
                    aria-expanded={canvasMenuOpen}
                    aria-haspopup="listbox"
                    onClick={() => {
                      setCanvasMenuOpen(open => !open);
                      setCanvasMenuQuery('');
                    }}
                  >
                    {(canvasProjects.find(project => project.id === assetCanvas)?.title) || t('allCanvases')}
                  </button>
                  {canvasMenuOpen && (
                    <div className="wrc-canvas-menu" role="listbox">
                      <input
                        autoFocus
                        value={canvasMenuQuery}
                        placeholder={t('canvasFilter')}
                        aria-label={t('canvasFilter')}
                        onChange={(e) => setCanvasMenuQuery(e.target.value)}
                      />
                      <div className="wrc-canvas-menu-list">
                        <button
                          type="button"
                          role="option"
                          data-on={assetCanvas ? '0' : '1'}
                          onMouseDown={(e) => {
                            e.preventDefault();
                            setAssetCanvas('');
                            setAssetPage(1);
                            setCanvasMenuOpen(false);
                          }}
                        >
                          {t('allCanvases')}
                        </button>
                        {canvasProjects.filter((project) => {
                          const query = canvasMenuQuery.trim().toLowerCase();
                          return !query || project.title.toLowerCase().includes(query);
                        }).map(project => (
                          <button
                            key={project.id}
                            type="button"
                            role="option"
                            data-on={project.id === assetCanvas ? '1' : '0'}
                            onMouseDown={(e) => {
                              e.preventDefault();
                              setAssetCanvas(project.id);
                              setAssetPage(1);
                              setCanvasMenuOpen(false);
                            }}
                          >
                            {project.title}
                          </button>
                        ))}
                        {canvasMenuQuery.trim() && !canvasProjects.some(project => project.title.toLowerCase().includes(canvasMenuQuery.trim().toLowerCase())) && (
                          <p>{t('canvasFilterEmpty')}</p>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
              <div className="wrc-filter-bar-right">
                <div className="wrc-seg" role="group">
                  {[['all', 'assetAll'], ['image', 'assetImage'], ['video', 'assetVideo'], ['audio', 'assetAudio']].map(([key, labelKey]) => (
                    <button
                      key={key}
                      type="button"
                      data-on={assetType === key ? '1' : '0'}
                      onClick={() => { setAssetType(key); setAssetPage(1); }}
                    >
                      {t(labelKey)}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            {assetError && (
              <div className="wrc-banner-pad" style={{ paddingBottom: 10 }}>
                <div className="wr-note" role="status">
                  <span className="wr-note__dot"><StateDot state="error" /></span>
                  <span className="wr-note__text">{assetError}</span>
                </div>
              </div>
            )}
            {assetLoading && assetItems.length === 0 ? (
              <div className="wrc-skeleton-grid" aria-label={t('assetLoading')}>
                {[0, 1, 2, 3, 4, 5].map(n => <div key={n} className="wrc-skeleton" />)}
              </div>
            ) : !assetError && assetItems.length === 0 ? (
              <div className="wrc-empty-card">
                <span className="wrc-empty-card__icon"><MediaIcon /></span>
                <h3>{t('assetEmpty')}</h3>
                {(assetQuery || assetType !== 'all' || assetCanvas) ? (
                  <div className="wrc-empty-card__acts">
                    <button
                      type="button"
                      className="wrc-refresh-btn"
                      onClick={() => {
                        setAssetQueryDraft('');
                        setAssetQuery('');
                        setAssetType('all');
                        setAssetCanvas('');
                        setAssetPage(1);
                      }}
                    >
                      {t('clearFilter')}
                    </button>
                  </div>
                ) : null}
              </div>
            ) : (
              <>
                <div className="wrc-canvas-grid" style={assetLoading ? { opacity: 0.6, transition: 'opacity 140ms ease' } : undefined}>
                  {assetItems.map((item) => {
                    const canvas = canvasById.get(item.canvasId);
                    const href = item.canvasId ? safeCanvasUrl(canvas?.url, item.canvasId) : '';
                    const bits = [canvas?.title || '', item.created].filter(Boolean);
                    const caption = (
                      <>
                        <strong>{item.title || item.id}</strong>
                        <small>{bits.join(' · ')}</small>
                      </>
                    );
                    return (
                      <article key={item.id} className="wrc-canvas-card">
                        <button
                          type="button"
                          className="shot"
                          title={t('assetInspect')}
                          onClick={() => setAssetOpen(item)}
                          onDoubleClick={() => setAssetOpen(item)}
                        >
                          {item.src ? (
                            <img src={item.src} alt="" loading="lazy" />
                          ) : (
                            <span className="wrc-asset-kind">
                              {item.type === 'audio' ? <AudioIcon /> : <ImageIcon />}
                              <span>{assetKind(item.type)}</span>
                            </span>
                          )}
                          {(item.type === 'video' || item.type === 'audio') && (
                            <span className="wrc-media-badge">
                              {item.type === 'video' ? <PlayIcon /> : <AudioIcon />}
                              <span>{assetKind(item.type)}</span>
                            </span>
                          )}
                        </button>
                        {href
                          ? (
                            <a
                              className="wrc-asset-open"
                              href={href}
                              title={canvas?.title || item.title}
                              onClick={(event) => {
                                if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
                                event.preventDefault();
                                openCanvas({ id: item.canvasId, title: canvas?.title || item.title, url: href });
                              }}
                            >
                              {caption}
                            </a>
                          )
                          : caption}
                        {item.prompt ? <p className="wrc-asset-prompt-line" title={item.prompt}>{item.prompt}</p> : null}
                        <div className="wrc-asset-foot">
                          {item.type === 'image' && (
                            <button
                              type="button"
                              className="wrc-download"
                              disabled={attachingAssetId === item.id}
                              onClick={() => attachMediaAsset(item)}
                            >
                              <PaperclipIcon />
                              <span>{attachingAssetId === item.id ? (lang === 'en' ? 'Attaching…' : '挂载中…') : (lang === 'en' ? 'Attach' : '附图片')}</span>
                            </button>
                          )}
                          {item.type === 'image' && (() => {
                            const inTray = trayItems.some(row => row.id === `asset:${item.id}`);
                            return (
                              <button
                                type="button"
                                className="wrc-download"
                                data-on={inTray ? '1' : '0'}
                                onClick={() => toggleTrayItem({
                                  id: `asset:${item.id}`,
                                  title: item.title || item.id,
                                  thumb: item.src || '',
                                  url: '',
                                  attachSrc: `/workrally/assets/file?id=${encodeURIComponent(item.id)}`,
                                  mediaType: 'image',
                                })}
                              >
                                <LayersIcon />
                                <span>{inTray ? (lang === 'en' ? 'In Tray' : '已选') : (lang === 'en' ? '+ Tray' : '+ 篮')}</span>
                              </button>
                            );
                          })()}
                          <a className="wrc-download" href={`/workrally/assets/file?id=${encodeURIComponent(item.id)}`}>
                            <DownloadIcon />
                            <span>{t('download')}</span>
                          </a>
                          {item.prompt ? (
                            <button
                              type="button"
                              className="wrc-download"
                              onClick={() => pushPromptToDeepSeek(item.prompt, item.title || item.id, 'place', item.type === 'video' ? 'video' : 'image')}
                            >
                              <InsertIcon />
                              <span>{t('place')}</span>
                            </button>
                          ) : null}
                        </div>
                      </article>
                    );
                  })}
                </div>
                {!assetError && (assetItems.length > 0 || assetPage > 1) && (
                  <div className="wrc-pager-footer">
                    <nav className="wrc-pager">
                      <button type="button" disabled={assetPage <= 1} onClick={() => setAssetPage(page => Math.max(1, page - 1))}>{t('prevPage')}</button>
                      <input
                        className="wrc-page-input"
                        inputMode="numeric"
                        aria-label={t('assetPageLabel')}
                        value={assetPageDraft}
                        onChange={(e) => setAssetPageDraft(e.target.value.replace(/\D/g, '').slice(0, 4))}
                        onBlur={commitAssetPage}
                        onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
                      />
                      <span className="wrc-page-total">/ {assetPages}</span>
                      <button type="button" disabled={assetPage >= assetPages} onClick={() => setAssetPage(page => Math.min(assetPages, page + 1))}>{t('nextPage')}</button>
                    </nav>
                  </div>
                )}
              </>
            )}
          </section>
          {assetOpen && (() => {
              const activeIdx = assetItems.findIndex(row => row.id === assetOpen.id);
              const hasPrev = activeIdx > 0;
              const hasNext = activeIdx >= 0 && activeIdx < assetItems.length - 1;
              return (
              <div
                className="wrc-asset-detail"
                role="presentation"
                onMouseDown={(event) => { if (event.target === event.currentTarget) setAssetOpen(null); }}
              >
                <div className="wrc-asset-detail-card" role="dialog" aria-modal="true" aria-label={assetOpen.title || assetOpen.id}>
                  <div className="wrc-asset-detail-head">
                    <div className="wrc-asset-detail-nav">
                      <button
                        type="button"
                        className="wrc-icon-btn"
                        aria-label={t('assetPrev')}
                        title={t('assetPrev')}
                        disabled={!hasPrev}
                        onClick={() => hasPrev && setAssetOpen(assetItems[activeIdx - 1])}
                      >
                        <ChevronLeftIcon />
                      </button>
                      <button
                        type="button"
                        className="wrc-icon-btn"
                        aria-label={t('assetNext')}
                        title={t('assetNext')}
                        disabled={!hasNext}
                        onClick={() => hasNext && setAssetOpen(assetItems[activeIdx + 1])}
                      >
                        <ChevronRightIcon />
                      </button>
                      {activeIdx >= 0 && <span>{activeIdx + 1} / {assetItems.length}</span>}
                    </div>
                    <button type="button" className="wrc-asset-detail-close" onClick={() => setAssetOpen(null)}>
                      <CloseIcon />
                      <span>{t('assetClose')}</span>
                    </button>
                  </div>
                  <div className="wrc-asset-detail-body">
                    <div className="wrc-asset-detail-stage">
                      {assetOpen.type === 'video' ? (
                        <video
                          key={assetOpen.id}
                          src={`/workrally/assets/play?id=${encodeURIComponent(assetOpen.id)}`}
                          poster={assetOpen.poster || assetOpen.src || undefined}
                          controls
                          autoPlay
                          playsInline
                          preload="metadata"
                        />
                      ) : assetOpen.type === 'audio' ? (
                        <audio
                          key={assetOpen.id}
                          src={`/workrally/assets/play?id=${encodeURIComponent(assetOpen.id)}`}
                          controls
                          autoPlay
                          preload="metadata"
                        />
                      ) : assetOpen.src ? (
                        <img src={assetOpen.src} alt={assetOpen.title || ''} />
                      ) : (
                        <span className="wrc-asset-kind">{assetKind(assetOpen.type)}</span>
                      )}
                    </div>
                    <div className="wrc-asset-detail-side">
                      <h2 className="wrc-asset-detail-title">{assetOpen.title || assetOpen.id}</h2>
                      <section className="wrc-asset-prompt">
                        <header>
                          <h3>{t('assetPrompt')}</h3>
                          {assetOpen.prompt && (
                            <button
                              type="button"
                              onClick={() => copyClipboard(assetOpen.prompt, () => setPromptCopied(true))}
                            >
                              <CopyIcon />
                              <span>{promptCopied ? t('assetCopied') : t('assetCopy')}</span>
                            </button>
                          )}
                        </header>
                        <p>{assetOpen.prompt || t('assetNoPrompt')}</p>
                      </section>
                      <dl className="wrc-asset-detail-meta">
                        <dt>{t('assetMetaType')}</dt>
                        <dd>{assetKind(assetOpen.type) || assetOpen.type}</dd>
                        {assetOpen.width > 0 && assetOpen.height > 0 && (
                          <>
                            <dt>{t('assetMetaSize')}</dt>
                            <dd>{assetOpen.width} × {assetOpen.height}</dd>
                          </>
                        )}
                        {formatBytes(assetOpen.bytes) && (
                          <>
                            <dt>{t('assetMetaBytes')}</dt>
                            <dd>{formatBytes(assetOpen.bytes)}</dd>
                          </>
                        )}
                        {assetWhen(assetOpen) && (
                          <>
                            <dt>{t('assetMetaCreated')}</dt>
                            <dd>{assetWhen(assetOpen)}</dd>
                          </>
                        )}
                        {(canvasById.get(assetOpen.canvasId)?.title) && (
                          <>
                            <dt>{t('assetMetaCanvas')}</dt>
                            <dd>{canvasById.get(assetOpen.canvasId).title}</dd>
                          </>
                        )}
                      </dl>
                      <div className="wrc-asset-detail-actions">
                        {assetOpen.type === 'image' && (
                          <button
                            type="button"
                            className="wrc-act wrc-act--primary"
                            disabled={attachingAssetId === assetOpen.id}
                            onClick={() => {
                              attachMediaAsset(assetOpen);
                              setAssetOpen(null);
                            }}
                          >
                            <PaperclipIcon />
                            <span>{lang === 'en' ? 'Attach Image to Chat' : '附图片到对话'}</span>
                          </button>
                        )}
                        {assetOpen.prompt && (
                          <button
                            type="button"
                            className={`wrc-act${assetOpen.type !== 'image' ? ' wrc-act--primary' : ''}`}
                            onClick={() => {
                              pushPromptToDeepSeek(assetOpen.prompt, assetOpen.title || assetOpen.id, 'place', assetOpen.type === 'video' ? 'video' : 'image');
                              setAssetOpen(null);
                            }}
                          >
                            {t('assetPushPrompt')}
                          </button>
                        )}
                        {assetOpen.type === 'image' && (() => {
                          const inTray = trayItems.some(row => row.id === `asset:${assetOpen.id}`);
                          return (
                            <button
                              type="button"
                              className="wrc-download"
                              data-on={inTray ? '1' : '0'}
                              onClick={() => toggleTrayItem({
                                id: `asset:${assetOpen.id}`,
                                title: assetOpen.title || assetOpen.id,
                                thumb: assetOpen.src || '',
                                url: '',
                                attachSrc: `/workrally/assets/file?id=${encodeURIComponent(assetOpen.id)}`,
                                mediaType: 'image',
                              })}
                            >
                              <LayersIcon />
                              <span>{inTray ? (lang === 'en' ? 'In Tray' : '已在创作篮') : (lang === 'en' ? '+ Tray' : '+ 创作篮')}</span>
                            </button>
                          );
                        })()}
                        {assetOpen.prompt && (() => {
                          const saved = hasRecipeByPrompt(recipes, assetOpen.prompt);
                          return (
                            <button
                              type="button"
                              className="wrc-download"
                              onClick={() => saveRecipeDraft({
                                title: assetOpen.title || assetOpen.prompt.slice(0, 28),
                                prompt: assetOpen.prompt,
                                tags: [assetKind(assetOpen.type), canvasById.get(assetOpen.canvasId)?.title || ''].filter(Boolean),
                                modality: assetOpen.type === 'video' ? 'video' : 'image',
                                thumb: assetOpen.src || '',
                              })}
                            >
                              {saved ? <BookmarkFilledIcon /> : <BookmarkIcon />}
                              <span>{saved ? (lang === 'en' ? 'Saved' : '已收藏') : (lang === 'en' ? 'Save Recipe' : '收藏配方')}</span>
                            </button>
                          );
                        })()}
                        <a className="wrc-download" href={`/workrally/assets/file?id=${encodeURIComponent(assetOpen.id)}`}>
                          <DownloadIcon />
                          <span>{t('download')}</span>
                        </a>
                        {assetOpen.canvasId && safeCanvasUrl(canvasById.get(assetOpen.canvasId)?.url, assetOpen.canvasId) && (
                          <button
                            type="button"
                            className="wrc-download"
                            onClick={() => openCanvas({
                              id: assetOpen.canvasId,
                              title: canvasById.get(assetOpen.canvasId)?.title || assetOpen.title,
                              url: safeCanvasUrl(canvasById.get(assetOpen.canvasId)?.url, assetOpen.canvasId),
                            })}
                          >
                            <ExternalIcon />
                            <span>{t('assetOpenCanvas')}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
              );
            })()}
          </>
        )}
      </div>

      {trayItems.length > 0 && (
        <div className="wrc-tray" role="region" aria-label={lang === 'en' ? 'Multi-Image Staging Tray' : '多图创作篮'}>
          <div className="wrc-tray-top">
            <div className="wrc-tray-thumbs">
              {trayItems.map((item, idx) => (
                <div key={item.id} className="wrc-tray-thumb" title={item.title}>
                  <span className="wrc-tray-idx">{idx + 1}</span>
                  {item.thumb ? <img src={item.thumb} alt="" /> : <ImageIcon />}
                  <button
                    type="button"
                    className="wrc-tray-remove"
                    aria-label={lang === 'en' ? 'Remove reference' : '移除参考图'}
                    onClick={() => setTrayItems(prev => prev.filter(row => row.id !== item.id))}
                  >
                    ×
                  </button>
                </div>
              ))}
              <span className="wrc-canvas-meta">{trayItems.length} / {MAX_TRAY_ITEMS}</span>
            </div>
            <div className="wrc-tray-ops">
              <div className="wrc-seg" role="group" aria-label={lang === 'en' ? 'Composition Mode' : '组合模式'}>
                {TRAY_MODES.map(m => (
                  <button
                    key={m.id}
                    type="button"
                    data-on={trayMode === m.id ? '1' : '0'}
                    onClick={() => setTrayMode(m.id)}
                  >
                    {lang === 'en' ? m.labelEn : m.label}
                  </button>
                ))}
              </div>
              <input
                className="wrc-tray-note"
                value={trayNote}
                placeholder={lang === 'en' ? 'Optional scene or motion note…' : '补充融合/动作要求（选填）…'}
                onChange={e => setTrayNote(e.target.value)}
              />
              <button type="button" className="wrc-refresh-btn" onClick={() => setTrayItems([])}>
                {t('clear')}
              </button>
              <button
                type="button"
                className="wrc-refresh-btn wrc-btn-primary"
                disabled={trayPushing}
                onClick={pushTrayToChat}
              >
                <InsertIcon />
                <span>{trayPushing ? (lang === 'en' ? 'Pushing…' : '送入中…') : (lang === 'en' ? 'Push Bundle' : '打包推入对话')}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {dockTarget && (
        <div className="wrc-dock">
          <div className="who">
            <strong>{dockTarget.title}</strong>
            <em>{dockTarget.sub}</em>
          </div>
          <button
            type="button"
            className="wrc-act"
            onClick={() => {
              if (dockTarget.kind === 'shot') {
                if (!sid) { say(t('toastNoSession')); return; }
                appendDraft(host, sid, revisionDraft(dockTarget.shot));
                say(t('toastRevised') + dockTarget.title);
                onPlaced?.();
              } else {
                pushPromptToDeepSeek(
                  dockTarget.item.prompt || dockTarget.item.description || dockTarget.item.title,
                  dockTarget.item.title,
                  'revise',
                  itemModality(dockTarget.item),
                );
              }
            }}
          >
            {t('revise')}
          </button>
          <button
            type="button"
            className="wrc-act wrc-act--primary"
            onClick={() => {
              if (dockTarget.kind === 'shot') {
                if (!sid) { say(t('toastNoSession')); return; }
                if (dockTarget.shot.mediaType === 'image') {
                  attachToSession(host, sid, dockTarget.shot)
                    .then(() => { say(t('toastPushed') + dockTarget.title); onPlaced?.(); })
                    .catch(err => say(err?.message || '写入失败'));
                } else {
                  appendDraft(host, sid, dockTarget.shot.url || dockTarget.shot.prompt || '');
                  say(t('toastPushed') + dockTarget.title);
                  onPlaced?.();
                }
              } else {
                pushPromptToDeepSeek(
                  dockTarget.item.prompt || dockTarget.item.description || dockTarget.item.title,
                  dockTarget.item.title,
                  'place',
                  itemModality(dockTarget.item),
                );
              }
            }}
          >
            {t('place')}
          </button>
        </div>
      )}
      </div>
      </div>

      <CommandPalette
        open={cmdOpen}
        onClose={() => setCmdOpen(false)}
        lang={lang}
        commands={paletteCommands}
      />

      <RecipesModal
        open={recipesOpen}
        onClose={() => setRecipesOpen(false)}
        lang={lang}
        recipes={recipes}
        workflows={workflows}
        onUpsert={saveRecipeDraft}
        onRemove={deleteRecipeItem}
        onPush={(recipe) => pushPromptToDeepSeek(recipe.prompt, recipe.title, 'place', recipe.modality || '')}
        onCopy={(text) => copyClipboard(text, () => say(t('assetCopied')))}
        onInsertToWorkflow={insertRecipeToWorkflow}
      />

      <SpecsModal
        open={specsOpen}
        onClose={() => setSpecsOpen(false)}
        lang={lang}
        t={t}
        modelDisplayName={modelDisplayName}
        QUALITY_EN={QUALITY_EN}
        MODE_EN={MODE_EN}
        specsEnabled={specsEnabled}
        onToggleEnabled={toggleSpecsEnabled}
        imgLocked={imgLocked}
        onToggleImgLock={toggleImgLock}
        vidLocked={vidLocked}
        onToggleVidLock={toggleVidLock}
        imageModels={imageModels}
        currentImgModel={currentImgModel}
        imgModelId={imgModelId}
        onChangeImgModel={changeImgModel}
        imgResVal={imgResVal}
        imgAspectVal={imgAspectVal}
        imgQualityVal={imgQualityVal}
        imgCountVal={imgCountVal}
        imageCounts={imageCounts}
        onPatchImgBag={patchImgBag}
        videoModes={videoModes}
        currentVidMode={currentVidMode}
        modeModels={modeModels}
        currentVidModel={currentVidModel}
        vidModeKey={vidModeKey}
        onChangeVidMode={changeVidMode}
        onChangeVidModel={changeVidModel}
        vidResRows={vidResRows}
        vidResVal={vidResVal}
        vidDurVal={vidDurVal}
        vidAspectVal={vidAspectVal}
        vidSoundVal={vidSoundVal}
        vidCountVal={vidCountVal}
        vidDraftVal={vidDraftVal}
        vidEraseVal={vidEraseVal}
        videoAspects={videoAspects}
        videoCounts={videoCounts}
        onPatchVidBag={patchVidBag}
        imgPreview={buildSpecLine('image', true)}
        vidPreview={buildSpecLine('video', true)}
      />

      {toast && <div className="wrc-toast" role="status">{toast}</div>}
    </div>
  );
};
