// 本地预览：用假数据驱动真实的 Workbench，不连接任何服务。
import React from 'react';
import { createRoot } from 'react-dom/client';

import { Workbench } from '../../src/client/Workbench.js';
import css from '../../src/client/styles.less';

const svg = (a, b, c, mark) => `data:image/svg+xml;utf8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 480"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="640" height="480" fill="url(#g)"/><circle cx="460" cy="150" r="64" fill="${c}" opacity=".85"/><path d="M0 380 Q160 300 300 360 T640 330 V480 H0Z" fill="#000" opacity=".28"/>${mark}</svg>`,
)}`;
const SCENES = [
  svg('#2b3a55', '#c97b63', '#f6d6a8', ''),
  svg('#1f3b36', '#7aa88c', '#e8f0d0', ''),
  svg('#3a2f4f', '#d28aa6', '#ffe9c7', ''),
  svg('#17202c', '#4b6a8a', '#cfe3f5', ''),
  svg('#4a3a2a', '#d8a45a', '#fff1cf', ''),
];
const minutesAgo = minutes => new Date(Date.now() - minutes * 60000).toISOString();
const asset = (n, type = 'image') => ({ id: `a${n}`, assetId: `asset-${n}`, url: `https://cdn.workrally.qq.com/${n}.png`, src: SCENES[n % SCENES.length], mediaType: type });

const items = [
  { ...asset(0), prompt: '黄昏海边的复古咖啡车，暖色逆光，胶片质感，人物背影，浅景深', toolName: 'canvas_generate_image', at: minutesAgo(3), sessionId: 's1', model: 'GPT-Image-2', sources: [], params: { aspect_ratio: '16:9', resolution: '2K', count: 1 } },
  { ...asset(1), prompt: '同一辆咖啡车，清晨薄雾，冷色调', toolName: 'canvas_generate_image', at: minutesAgo(12), sessionId: 's1', model: 'GPT-Image-2', sources: ['https://cdn.workrally.qq.com/0.png'], params: { aspect_ratio: '16:9', resolution: '2K' } },
  { ...asset(2, 'video'), src: '', prompt: '镜头缓慢推近咖啡车，海风吹动遮阳棚，蒸汽升起', toolName: 'canvas_generate_video', at: minutesAgo(26), sessionId: 's1', model: 'Seedance 2.5', sources: ['https://cdn.workrally.qq.com/0.png', 'https://cdn.workrally.qq.com/1.png'], params: { aspect_ratio: '16:9', resolution: '1080p', duration: '5s' } },
  { ...asset(3), prompt: '产品特写：玻璃杯里的冰美式，水珠', toolName: 'canvas_generate_image', at: minutesAgo(90), sessionId: 's1', model: 'GPT-Image-2', sources: [], params: { aspect_ratio: '1:1' } },
  { ...asset(4), prompt: '', toolName: 'canvas_generate_image', at: minutesAgo(60 * 30), sessionId: 's1', sources: [], params: {} },
];
const tasks = [
  { id: 't1', taskId: 'task-1', sessionId: 's1', toolName: 'canvas_generate_video', prompt: '夜晚霓虹下的咖啡车，雨天地面反光，镜头横移', mediaType: 'video', status: 'running', progress: 62, error: '', model: 'Seedance 2.5', at: minutesAgo(2), updatedAt: minutesAgo(0), assets: [] },
  { id: 't2', taskId: 'task-2', sessionId: 's1', toolName: 'canvas_generate_image', prompt: '咖啡车菜单黑板特写', mediaType: 'image', status: 'queued', progress: 0, error: '', model: 'GPT-Image-2', at: minutesAgo(4), updatedAt: minutesAgo(1), assets: [] },
  { id: 't3', taskId: 'task-3', sessionId: 's1', toolName: 'canvas_generate_image', prompt: '店主肖像，侧光', mediaType: 'image', status: 'failed', progress: 0, error: '内容审核未通过：请调整描述后重试。', model: 'GPT-Image-2', at: minutesAgo(40), updatedAt: minutesAgo(38), assets: [] },
  { id: 't4', taskId: 'task-4', sessionId: 's1', toolName: 'canvas_generate_video', prompt: '收摊延时', mediaType: 'video', status: 'unknown', progress: 0, error: '', model: '', at: minutesAgo(200), updatedAt: minutesAgo(190), assets: [] },
  ...items.slice(0, 2).map((item, index) => ({ id: `ok${index}`, taskId: `ok-${index}`, sessionId: 's1', toolName: item.toolName, prompt: item.prompt, mediaType: 'image', status: 'success', progress: 100, error: '', model: item.model, at: item.at, updatedAt: item.at, assets: [asset(index)] })),
];

const params = new URLSearchParams(location.search);
const scenario = params.get('s') || 'full';
const studio = {
  full: { items, tasks, sessions: [{ id: 's1', title: '咖啡车品牌片 · 概念探索' }], connection: { status: 'connected', serverNames: ['workrally'], toolCount: 55, message: '已连接 WorkRally。' } },
  empty: { items: [], tasks: [], sessions: [{ id: 's1', title: '新对话' }], connection: { status: 'connected', serverNames: ['workrally'], toolCount: 55, message: '已连接 WorkRally。' } },
  missing: { items: [], tasks: [], sessions: [{ id: 's1' }], connection: { status: 'signed-out', serverNames: [], toolCount: 0, message: '登录 WorkRally 后，对话里即可直接使用 WorkRally 工具。' } },
}[scenario];

const demo = name => `https://zenvideo.gtimg.com/anime/mcp/demo/${name}`;
const idea = (id, title, category, description, video, images = []) => ({
  id,
  title,
  category,
  description,
  video: demo(video),
  images: images.map(demo),
  prompt: `请使用 WorkRally 按以下提示词生成视频：${description}\n\n镜头一：……\n镜头二：……`,
});
const ideas = [
  idea('i1', '神殿剑斗', '影视', '30 秒神殿近身剑斗，招式连续不跳切。', 'x265-08-duel.mp4'),
  idea('i2', '游乐园定格', '影视', '约 24 秒欧洲电影感游乐园短片，主角让时间暂停。', 'x265-07-park.mp4', ['1e224fe6_gKQe_qgfUtXVWn3vpeFojq4G_VrgF-qB.png', '1e224fe6_1tZbdt7qVguTriE2r7_kpgUrFRxeHOYp.png']),
  idea('i3', '铠甲小猫战巨龙', '爆款', '穿板甲的姜色小猫持巨剑迎战熔岩巨龙。', 'x265-01-kitten.mp4', ['1e224fe6_2rtQ5aQ9NUrn7dBymWxVLGmrbcRphPan.png']),
  idea('i4', '银白长发 · SHE WANTED IT', '爆款', '同一条 Y2K 广告，角色换成银白长发日系少女。', 'x265-02-silver.mp4'),
  idea('i5', '墨烟动态标题', '宣发', '15 秒一镜到底的黑墨烟雾标题动画。', 'x265-04-ink.mp4'),
  idea('i6', 'LUMI 柠檬汽水', '宣发', '15 秒柠檬汽水主题的动态标题短片。', 'x265-05-lumi.mp4'),
];

window.__dshDraft = '';
const inputChannel = {
  state: { getSnapshot: () => ({ draft: window.__dshDraft }) },
  setDraft: (next) => { window.__dshDraft = String(next ?? ''); },
  addAttachments: () => true,
  focus: () => {},
};

const demoCollections = [
  {
    id: '3zsszfod4t',
    title: '代码搓片',
    desc: 'From Code to Video',
    count: 2,
    covers: ideas.slice(0, 3).map(x => x.images[0]).filter(Boolean),
    items: [
      { id: 'c1', title: '垂直峡谷', category: '代码搓片', description: '赛博雨夜穿越机俯冲', video: ideas[0].video, prompt: '请使用 WorkRally 代码搓片生成：垂直峡谷\n\n赛博朋克雨夜霓虹峡谷一镜到底 FPV 穿越机' },
      { id: 'c2', title: '墨烟动态标题', category: '代码搓片', description: '15 秒一镜到底黑墨烟雾标题动画', video: ideas[4].video, prompt: '请使用 WorkRally 代码搓片生成：墨烟动态标题\n\n黑墨在宣纸质感空间舒展凝成标题' },
    ],
  },
  {
    id: 'r829gm00ps',
    title: '画风精选',
    desc: '灵感枯竭？全球画风灵感一次看全',
    count: 1,
    covers: ideas[1].images,
    items: [
      { id: 's1', title: '敦煌壁画', category: '画风灵感', description: '莫高窟盛唐壁画重彩风格', cover: ideas[1].images[0], prompt: '请使用 WorkRally 按「敦煌壁画」模板生成：\n\n以「敦煌壁画」风格创作一幅飞天伎乐手持琵琶凌空回旋画面。' },
    ],
  },
];

window.fetch = async (url) => {
  if (String(url).startsWith('/workrally/plaza')) {
    return { ok: true, status: 200, json: async () => ({ collections: demoCollections }) };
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
          title: '舞台全貌',
          type: 'image',
          canvasId: 'canvas-1',
          poster: '',
          src: SCENES[0],
          width: 1024,
          height: 704,
          bytes: 193088,
          created: '2026-11-14',
          createdAt: '2026-11-14T09:10:11Z',
          prompt: '舞台居中，奖杯通体蓝宝石，背景留白。',
        }, {
          id: 'asset-video',
          title: '奖杯镜头',
          type: 'video',
          canvasId: 'canvas-1',
          poster: SCENES[1],
          src: SCENES[1],
          width: 1280,
          height: 720,
          bytes: 29804181,
          created: '2026-11-14',
          createdAt: '2026-11-14T09:23:44Z',
          prompt: '镜头缓慢推近奖杯。',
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
        account: scenario === 'missing' ? null : { uid: 'u1', nickname: 'moke', corpName: 'StudioCreative' },
        quota: scenario === 'missing' ? null : { spent: 0, remaining: 10000, quota: 10000, unlimited: false },
        groups: [{ id: 'p1', name: '默认项目' }],
        projects: scenario === 'missing' ? [] : [{
          id: 'canvas-1',
          title: '奖杯舞台',
          url: 'https://workrally.qq.com/toolbox/canvas/canvas-1',
          updated: '2026-11-14',
          images: 1,
          videos: 0,
          texts: 0,
          thumb: '',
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
  const body = String(url).startsWith('/workrally/studio') ? studio : studio.connection;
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
      window.__dshAttachedFiles.push(...files.map(f => ({ name: f.name, type: f.type, size: f.size })));
      return files.map((_, i) => ({ id: `d${window.__dshAttachedFiles.length + i}` }));
    },
  },
  sessions: { binding: () => ({ ctx: {} }) },
};
const variant = params.get('v') === 'page' ? 'page' : 'pane';
createRoot(document.getElementById('root')).render(
  <Workbench sessionId="s1" variant={variant} host={host} />,
);
if (params.get('tab') === 'ideas') setTimeout(() => document.querySelectorAll('[role="tab"]')[1]?.click(), 50);
if (params.get('open')) setTimeout(() => document.querySelectorAll('.wr-card')[Number(params.get('open'))]?.click(), 150);
