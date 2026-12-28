// 本地预览：用假数据驱动真实的 Workbench，不连接任何服务。
import React from 'react';
import { createRoot } from 'react-dom/client';

import { Workbench } from '../../src/client/Workbench.js';
import css from '../../src/client/styles.less';
import { beacon, coast, dunes, fuji, night, orbit } from './art.js';

const sample = '/workrally/assets/play?id=asset-video';
const SCENES = [fuji, coast, dunes, night, beacon];
const minutesAgo = minutes => new Date(Date.now() - minutes * 60000).toISOString();
const asset = (n, type = 'image') => ({ id: `a${n}`, assetId: `asset-${n}`, url: `/workrally/file/a${n}`, src: SCENES[n % SCENES.length], mediaType: type });

const items = [
  { ...asset(0), prompt: '落日映红富士山，湖畔的五重塔藏在绯色花枝下', toolName: 'canvas_generate_image', at: minutesAgo(3), sessionId: 's1', model: 'GPT-Image-2', sources: [], params: { aspect_ratio: '16:9', resolution: '2K', count: 1 } },
  { ...asset(1), prompt: '沿海列车驶过夏日港湾，车窗掠过碧色海面', toolName: 'canvas_generate_image', at: minutesAgo(12), sessionId: 's1', model: 'GPT-Image-2', sources: ['/workrally/file/a0'], params: { aspect_ratio: '16:9', resolution: '2K' } },
  { ...asset(2, 'video'), src: '', url: '', prompt: '从山间的落日转场到沿海列车', toolName: 'canvas_generate_video', at: minutesAgo(26), sessionId: 's1', model: 'Seedance 2.5', sources: ['/workrally/file/a0', '/workrally/file/a1'], params: { aspect_ratio: '16:9', resolution: '1080p', duration: '5s' } },
  { ...asset(3), prompt: '雨夜里撑伞的行人，青色和粉色霓虹灯在街道上交织', toolName: 'canvas_generate_image', at: minutesAgo(90), sessionId: 's1', model: 'GPT-Image-2', sources: [], params: { aspect_ratio: '1:1' } },
  { ...asset(4), prompt: '', toolName: 'canvas_generate_image', at: minutesAgo(60 * 30), sessionId: 's1', sources: [], params: {} },
  { ...asset(5, 'video'), src: sample, poster: orbit, url: sample, prompt: '深蓝转场 · 本地视频样片', toolName: 'canvas_generate_video', at: minutesAgo(60 * 31), sessionId: 's1', sources: [], params: { duration: '1s' } },
];
const tasks = [
  { id: 't1', taskId: 'task-1', sessionId: 's1', toolName: 'canvas_generate_video', prompt: '夜晚的霓虹街道，雨天地面反光，镜头横移', mediaType: 'video', status: 'running', progress: 62, error: '', model: 'Seedance 2.5', at: minutesAgo(2), updatedAt: minutesAgo(0), assets: [] },
  { id: 't2', taskId: 'task-2', sessionId: 's1', toolName: 'canvas_generate_image', prompt: '白色灯塔的玻璃窗特写', mediaType: 'image', status: 'queued', progress: 0, error: '', model: 'GPT-Image-2', at: minutesAgo(4), updatedAt: minutesAgo(1), assets: [] },
  { id: 't3', taskId: 'task-3', sessionId: 's1', toolName: 'canvas_generate_image', prompt: '旅人肖像，侧光', mediaType: 'image', status: 'failed', progress: 0, error: '内容审核未通过：请调整描述后重试。', model: 'GPT-Image-2', at: minutesAgo(40), updatedAt: minutesAgo(38), assets: [] },
  { id: 't4', taskId: 'task-4', sessionId: 's1', toolName: 'canvas_generate_video', prompt: '日落延时', mediaType: 'video', status: 'unknown', progress: 0, error: '', model: '', at: minutesAgo(200), updatedAt: minutesAgo(190), assets: [] },
  ...items.slice(0, 2).map((item, index) => ({ id: `ok${index}`, taskId: `ok-${index}`, sessionId: 's1', toolName: item.toolName, prompt: item.prompt, mediaType: 'image', status: 'success', progress: 100, error: '', model: item.model, at: item.at, updatedAt: item.at, assets: [asset(index)] })),
];

const params = new URLSearchParams(location.search);
const sessionId = params.get('session') === 'none' ? '' : 's1';
const scenario = ['empty', 'missing'].includes(params.get('s')) ? params.get('s') : 'full';
const studio = {
  full: { items, tasks, sessions: [{ id: 's1', title: '光影旅行 · 概念探索' }], connection: { status: 'connected', serverNames: ['workrally'], toolCount: 55, message: '已连接 WorkRally。' } },
  empty: { items: [], tasks: [], sessions: [{ id: 's1', title: '新对话' }], connection: { status: 'connected', serverNames: ['workrally'], toolCount: 55, message: '已连接 WorkRally。' } },
  missing: { items: [], tasks: [], sessions: [{ id: 's1' }], connection: { status: 'signed-out', serverNames: [], toolCount: 0, message: '登录 WorkRally 后，对话里即可直接使用 WorkRally 工具。' } },
}[scenario];

const template = (id, title, cover, description, video = '') => ({
  id, title, cover, description, video, images: [cover],
  category: video ? '视频' : '图片',
  prompt: `请使用 WorkRally 生成${video ? '视频' : '图片'}，主题为「${title}」。${description}`,
});
const collection = (id, title, desc, items) => ({
  id, title, desc, count: items.length, items, covers: items.map(item => item.cover),
});
const demoCollections = [
  collection('travel', '光影旅行', '用电影构图记录四段旅程', [
    template('fuji', '富士暮樱', fuji, '绯色樱花掩映塔尖，雪峰与落日倒映在静谧的湖面。'),
    template('coast', '海岸列车', coast, '一列金黄电车穿过夏日海岸，远处的白帆在碧波中起伏。'),
    template('beacon', '北海灯塔', beacon, '红白相间的灯塔立在礁石上，夕阳将海面染成金色。'),
    template('night', '霓虹雨巷', night, '蓝紫色雨夜，红伞下的行人走入霓虹铺满的街道。'),
  ]),
  collection('r829gm00ps', '画风精选', '用几何色块构建幻想风景', [
    template('dunes', '沙海之上', dunes, '复古丝网版画，红白热气球飘过起伏的金沙丘。'),
    template('orbit', '星环彼岸', orbit, '科幻平面插画，一条发亮的河流通向粉色的环状行星。'),
  ]),
  collection('x8vrbnrx72', '动态短片', '本地视频播放测试', [
    template('transition', '深蓝转场', orbit, '从星环夜景淡出至纯蓝色，停留一秒作为转场。', sample),
  ]),
];
const ideas = demoCollections.flatMap(row => row.items);

window.__dshDraft = '';
const inputChannel = {
  state: { getSnapshot: () => ({ draft: window.__dshDraft }) },
  setDraft: (next) => { window.__dshDraft = String(next ?? ''); },
  addAttachments: () => true,
  focus: () => {},
};

window.fetch = async (url) => {
  if (String(url).startsWith('/workrally/plaza')) {
    if (params.get('ideas') === 'error') return { ok: false, status: 502, json: async () => ({ error: '模板暂时读取不到，请稍后重试' }) };
    return { ok: true, status: 200, json: async () => ({ collections: params.get('ideas') === 'empty' ? [] : demoCollections }) };
  }
  if (String(url).startsWith('/workrally/assets/file')) {
    const pngBytes = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
      0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
    ]);
    return { ok: true, status: 200, blob: async () => new Blob([pngBytes], { type: 'image/png' }) };
  }
  if (String(url).startsWith('/workrally/assets')) {
    return {
      ok: true,
      status: 200,
      json: async () => ({
        assets: [{
          id: 'asset-1',
          title: '富士山日落',
          type: 'image',
          canvasId: 'canvas-1',
          poster: '',
          src: SCENES[0],
          width: 1024,
          height: 704,
          bytes: 193088,
          created: '2026-11-14',
          createdAt: '2026-11-14T09:10:11Z',
          prompt: '落霞映照山巅，五重塔剪影与粉色花朵构成前景。',
        }, {
          id: 'asset-video',
          title: '深蓝转场',
          type: 'video',
          canvasId: 'canvas-1',
          poster: orbit,
          src: sample,
          width: 1280,
          height: 720,
          bytes: 29804181,
          created: '2026-11-14',
          createdAt: '2026-11-14T09:23:44Z',
          prompt: '以深蓝色一秒空镜作为转场。',
        }],
        total: 2,
        page: 1,
      }),
    };
  }
  if (String(url).startsWith('/workrally/canvases')) {
    return {
      ok: true,
      status: 200,
      json: async () => ({
        connected: scenario !== 'missing',
        manager: 'https://workrally.qq.com/toolbox/canvas-manager',
        account: scenario === 'missing' ? null : { uid: 'u1', nickname: 'Demo', corpName: 'StudioCreative' },
        quota: scenario === 'missing' ? null : { spent: 0, remaining: 10000, quota: 10000, unlimited: false },
        groups: [{ id: 'p1', name: '默认项目' }],
        projects: scenario === 'missing' ? [] : [{
          id: 'canvas-1',
          title: '光影旅行',
          url: 'https://workrally.qq.com/toolbox/canvas/canvas-1',
          updated: '2026-11-14',
          images: 1,
          videos: 0,
          texts: 0,
          thumb: fuji,
          mine: true,
          groupId: 'p1',
          groupName: '默认项目',
        }],
      }),
    };
  }
  if (String(url).startsWith('/workrally/inspiration')) {
    if (params.get('ideas') === 'error') return { ok: false, status: 502, json: async () => ({ error: '灵感暂时读取不到，请稍后重试' }) };
    return { ok: true, status: 200, json: async () => ({ items: ideas }) };
  }
  if (String(url).startsWith('/workrally/account/login')) {
    studio.connection = {
      ...studio.connection,
      status: 'authorizing',
      message: '请点击打开 WorkRally 授权页，完成授权后会自动连接。',
      authorizeUrl: 'https://workrally.qq.com/zenstudio/oauth/authorize?state=preview',
      openInClient: true,
    };
  }
  const snapshot = sessionId ? studio : { ...studio, items: [], tasks: [] };
  const body = String(url).startsWith('/workrally/studio') ? snapshot : studio.connection;
  return { ok: true, status: 200, json: async () => body, blob: async () => new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47])]) };
};

const style = document.createElement('style');
style.textContent = css;
document.head.appendChild(style);

window.__dshAttachedFiles = [];
const host = {
  conversation: {
    input: { for: () => inputChannel },
    createDrafts: (_sid, files) => {
      const offset = window.__dshAttachedFiles.length;
      window.__dshAttachedFiles.push(...files.map(f => ({ name: f.name, type: f.type, size: f.size })));
      return files.map((_, i) => ({ id: `d${offset + i + 1}` }));
    },
  },
  sessions: { binding: () => ({ ctx: {} }) },
};
const variant = params.get('v') === 'pane' ? 'pane' : 'page';
const root = document.getElementById('root');
const tabs = ['web', 'plaza', 'library', 'canvases', 'assets', 'workflow', 'custom'];
const tab = params.has('open') ? 'library' : params.get('tab');
if (tab === 'ideas' || tabs.includes(tab)) {
  window.localStorage.setItem(variant === 'pane' ? 'wr-active-view-pane' : 'wr-active-view', tab === 'ideas' ? 'plaza' : tab);
}
if (sessionId && params.has('open')) {
  const index = Number(params.get('open'));
  if (Number.isInteger(index) && index >= 0 && index < studio.items.filter(item => item.src).length) {
    const observer = new MutationObserver(() => {
      const shot = root.querySelectorAll('.wrc-tile-open')[index];
      if (!shot) return;
      observer.disconnect();
      shot.click();
    });
    observer.observe(root, { childList: true, subtree: true });
  }
}
createRoot(root).render(<Workbench sessionId={sessionId} variant={variant} host={host} />);
