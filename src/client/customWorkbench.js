/** 自定义工作台：管理开源工具、远程/本地 Web 服务与沙箱开源组件。 */

export const CUSTOM_STORAGE_KEY = 'wr-custom-workbench-v1';

export const CUSTOM_CATEGORIES = [
  { id: 'all', label: '全部', labelEn: 'All' },
  { id: 'board', label: '画板图表', labelEn: 'Boards' },
  { id: '3d', label: '3D / 渲染', labelEn: '3D' },
  { id: 'design', label: '图像设计', labelEn: 'Design' },
  { id: 'workflow', label: 'AI / 本地服务', labelEn: 'AI & Local' },
  { id: 'component', label: '代码组件', labelEn: 'Components' },
];

const ASPECT_SNIPPET = `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><style>
body{margin:0;padding:18px;font-family:system-ui,sans-serif;background:#111;color:#f3efe6;display:grid;gap:14px}
.row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
button,input{background:#1b1814;color:#f3efe6;border:1px solid rgba(255,255,255,.16);border-radius:8px;padding:6px 12px;font-size:13px}
button{cursor:pointer}button.on{background:#dff25a;color:#14120e;border-color:#dff25a}
.stage{display:grid;place-items:center;min-height:260px;background:#0b0a09;border:1px solid rgba(255,255,255,.1);border-radius:12px;padding:16px}
.frame{position:relative;border:2px solid #dff25a;background:linear-gradient(135deg,rgba(223,242,90,.08),rgba(56,189,248,.08));display:grid;place-items:center}
.safe{position:absolute;inset:10%;border:1px dashed rgba(255,255,255,.4);pointer-events:none}
.thirds::before,.thirds::after{content:"";position:absolute;inset:0;pointer-events:none}
.thirds::before{border-left:1px solid rgba(255,255,255,.16);border-right:1px solid rgba(255,255,255,.16);left:33.33%;right:33.33%}
.thirds::after{border-top:1px solid rgba(255,255,255,.16);border-bottom:1px solid rgba(255,255,255,.16);top:33.33%;bottom:33.33%}
.meta{font-size:12px;color:#9b9489}
</style></head><body>
<div class="row" id="presets"></div>
<div class="row"><label>宽度 <input id="w" type="number" value="1920" min="256" max="8192" step="16"></label><span class="meta" id="info"></span></div>
<div class="stage"><div class="frame thirds" id="box"><div class="safe"></div><strong id="label">16:9</strong></div></div>
<script>
const ratios=[["21:9",21,9],["16:9",16,9],["4:3",4,3],["1:1",1,1],["3:4",3,4],["9:16",9,16]];
let cur=ratios[1];
const p=document.getElementById("presets"),w=document.getElementById("w"),box=document.getElementById("box"),lbl=document.getElementById("label"),info=document.getElementById("info");
function draw(){
  const width=Math.max(256,Number(w.value)||1920),height=Math.round(width*cur[2]/cur[1]);
  const scale=Math.min(360/cur[1],210/cur[2]);
  box.style.width=Math.round(cur[1]*scale)+"px";box.style.height=Math.round(cur[2]*scale)+"px";
  lbl.textContent=cur[0];info.textContent=width+" × "+height+" px · 安全框 80%";
  [...p.children].forEach((b,i)=>b.className=ratios[i]===cur?"on":"");
}
ratios.forEach(r=>{const b=document.createElement("button");b.textContent=r[0];b.onclick=()=>{cur=r;draw();};p.appendChild(b);});
w.oninput=draw;draw();
</script></body></html>`;

export const OPENSOURCE_CATALOG = [
  {
    id: 'easy-writing',
    name: '易创 · AI 网文写作台',
    category: 'workflow',
    kind: 'builtin',
    url: 'http://127.0.0.1:6789/',
    repo: 'https://github.com/yilujian/easy-writing',
    tag: 'AGPL-3.0 · 写作',
    desc: '开源本地 AI 网文写作软件：AI 工作流建书、逐章写作续写、划词润色、竞品拆书、起名简介、小说转分镜及本地 6789 编辑器嵌入。',
    descEn: 'Open-source local-first AI novel writing workbench: book creation, chapter drafting, breakdown & local editor.',
  },
  {
    id: 'openmotion',
    name: 'OpenMotion · AI 视频与动效工作台',
    category: 'workflow',
    kind: 'builtin',
    url: 'http://127.0.0.1:4173/',
    repo: 'https://github.com/nexu-io/openmotion',
    tag: 'Apache-2.0 · Studio',
    desc: '开源 Claude Motion / CapCut 替代：支持参考片复刻、Motion.md 镜头编排、6 大视频工作流与本地 Studio 时间轴预览导出 MP4。',
    descEn: 'Open-source Claude Motion & CapCut alternative: reference recreation, Motion.md, 6 workflows & Studio timeline.',
  },
  {
    id: 'ai-manju-skills',
    name: 'AI 漫剧 · 21 题材全流程',
    category: 'workflow',
    kind: 'builtin',
    url: 'https://github.com/zhanghao123vip/ai-manju-skills',
    repo: 'https://github.com/zhanghao123vip/ai-manju-skills',
    tag: '21 Skills · MIT',
    desc: '21 个题材全流程漫剧模板：一句点子生成企划案、资产库、分集剧本、导演手册与发布包，一键推入对话框。',
    descEn: '21-genre AI comic drama skill suite: pitch, assets, scripts, shotboards & publish kit.',
  },
  {
    id: 'paipiange-nvzhuang',
    name: '拍片哥女装 · AI 服装图集',
    category: 'design',
    kind: 'builtin',
    url: 'https://paipiange.github.io/nvzhuang/',
    repo: 'https://github.com/paipiange/nvzhuang',
    tag: 'WorkRally 原生 UI · MIT',
    desc: '2727 套写实/二次元 AI 服装 + 1499 位 AI 模特，原生适配 WorkRally 六套皮肤与一键换装推图。',
    descEn: '2727 realistic & anime outfits + 1499 AI models in native WorkRally UI.',
  },
  {
    id: 'excalidraw',
    name: 'Excalidraw',
    category: 'board',
    kind: 'embed',
    url: 'https://excalidraw.com/',
    repo: 'https://github.com/excalidraw/excalidraw',
    tag: 'MIT',
    desc: '开源手绘白板与分镜草图工具，支持多人协作与导出。',
    descEn: 'Open-source virtual whiteboard for sketching and storyboarding.',
  },
  {
    id: 'threejs-editor',
    name: 'Three.js Editor',
    category: '3d',
    kind: 'embed',
    url: 'https://threejs.org/editor/',
    repo: 'https://github.com/mrdoob/three.js',
    tag: 'MIT',
    desc: '开源网页 3D 场景编辑器，可摆模型、布光、调相机与导出 glTF。',
    descEn: 'Browser 3D scene editor for staging, lighting, cameras and glTF.',
  },
  {
    id: 'mermaid-live',
    name: 'Mermaid Live',
    category: 'board',
    kind: 'embed',
    url: 'https://mermaid.live/',
    repo: 'https://github.com/mermaid-js/mermaid-live-editor',
    tag: 'MIT',
    desc: '开源文本流程图、叙事结构与时间线可视化编辑器。',
    descEn: 'Text-driven flowcharts, timelines and architecture diagrams.',
  },
  {
    id: 'tldraw',
    name: 'tldraw',
    category: 'board',
    kind: 'embed',
    url: 'https://www.tldraw.com/',
    repo: 'https://github.com/tldraw/tldraw',
    tag: 'Open Source',
    desc: '轻量无限画布组件，适合快速贴图、标注与脑暴。',
    descEn: 'Infinite canvas SDK and collaborative drawing workspace.',
  },
  {
    id: 'drawio',
    name: 'Draw.io',
    category: 'board',
    kind: 'embed',
    url: 'https://embed.diagrams.net/?ui=dark',
    repo: 'https://github.com/jgraph/drawio',
    tag: 'Apache-2.0',
    desc: '开源流程图与分镜结构图编辑器，原生支持内嵌暗色模式。',
    descEn: 'Open-source diagramming app with built-in dark embed mode.',
  },
  {
    id: 'photopea',
    name: 'Photopea',
    category: 'design',
    kind: 'embed',
    url: 'https://www.photopea.com/',
    repo: 'https://github.com/photopea/photopea',
    tag: 'Web PSD',
    desc: '浏览器端图层修图与 PSD/SVG/Sketch 编辑器，开箱即用。',
    descEn: 'Browser raster & vector image editor supporting PSD and SVG.',
  },
  {
    id: 'penpot',
    name: 'Penpot',
    category: 'design',
    kind: 'external',
    url: 'https://design.penpot.app/',
    repo: 'https://github.com/penpot/penpot',
    tag: 'MPL-2.0',
    desc: '开源 UI / 海报排版设计工具（建议浏览器新窗口打开）。',
    descEn: 'Open-source UI and layout design platform.',
  },
  {
    id: 'blender-cloud',
    name: '云端 Blender',
    category: '3d',
    kind: 'embed',
    url: 'http://127.0.0.1:3000/',
    repo: 'https://github.com/linuxserver/docker-blender',
    tag: 'KasmVNC',
    desc: '填入你的云端/本地 docker-blender 地址，直接在面板内嵌操作 Blender。',
    descEn: 'Embed your cloud or local KasmVNC Blender container directly.',
  },
  {
    id: 'moke-3d',
    name: 'Moke 3D 预演',
    category: '3d',
    kind: 'embed',
    url: 'http://127.0.0.1:5180/',
    repo: 'https://github.com/mrdoob/three.js',
    tag: 'Local',
    desc: '接入本地 CozyClay / Moke 3D 镜头预演工作台（默认 5180 端口）。',
    descEn: 'Connect local CozyClay / Moke 3D previs studio on port 5180.',
  },
  {
    id: 'comfyui',
    name: 'ComfyUI',
    category: 'workflow',
    kind: 'embed',
    url: 'http://127.0.0.1:8188/',
    repo: 'https://github.com/comfyanonymous/ComfyUI',
    tag: 'GPL-3.0',
    desc: '开源节点式 AI 生成工作流，填入本地或云端地址即可直接操作。',
    descEn: 'Open-source node-based diffusion workflow UI (local or cloud).',
  },
  {
    id: 'aspect-frame-widget',
    name: '画幅与安全框计算器',
    category: 'component',
    kind: 'snippet',
    url: '',
    repo: '',
    tag: 'HTML 组件',
    desc: '内置开源沙箱组件示例：切换 21:9 / 16:9 / 9:16 预览三分线与像素尺寸。',
    descEn: 'Built-in sandboxed HTML component for aspect ratios & safe frames.',
    code: ASPECT_SNIPPET,
  },
];

export const DEFAULT_CUSTOM_IDS = ['easy-writing', 'openmotion', 'ai-manju-skills', 'paipiange-nvzhuang', 'excalidraw', 'threejs-editor', 'aspect-frame-widget'];

const VALID_KINDS = new Set(['embed', 'external', 'snippet', 'builtin']);
const VALID_CATS = new Set(CUSTOM_CATEGORIES.filter(c => c.id !== 'all').map(c => c.id));

/** 只允许 http / https 地址，拒绝 javascript: / data: / file: 等危险协议。 */
export const safeToolUrl = (value) => {
  const raw = String(value || '').trim();
  if (!raw) return '';
  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return '';
    return url.toString();
  } catch {
    return '';
  }
};

export const normalizeCustomTool = (raw) => {
  if (!raw || typeof raw !== 'object') return null;
  const name = String(raw.name || '').trim().slice(0, 60);
  if (!name) return null;
  const kind = VALID_KINDS.has(raw.kind) ? raw.kind : 'embed';
  const category = VALID_CATS.has(raw.category) ? raw.category : 'workflow';
  const url = kind === 'snippet' ? '' : safeToolUrl(raw.url);
  const code = kind === 'snippet' ? String(raw.code || '').trim().slice(0, 80_000) : '';
  if (kind === 'snippet' && !code) return null;
  if (kind !== 'snippet' && !url) return null;
  const id = String(raw.id || '').trim().replace(/[^\w-]/g, '').slice(0, 60) || `tool-${Date.now().toString(36)}`;
  return {
    id,
    name,
    category,
    kind,
    url,
    code,
    repo: safeToolUrl(raw.repo),
    tag: String(raw.tag || '').trim().slice(0, 24),
    desc: String(raw.desc || '').trim().slice(0, 200),
    descEn: String(raw.descEn || '').trim().slice(0, 200),
  };
};

export const defaultCustomTools = () => DEFAULT_CUSTOM_IDS
  .map(id => OPENSOURCE_CATALOG.find(item => item.id === id))
  .map(normalizeCustomTool)
  .filter(Boolean);

export const loadCustomTools = (rawJson) => {
  if (!rawJson || typeof rawJson !== 'string') return defaultCustomTools();
  try {
    const parsed = JSON.parse(rawJson);
    if (!Array.isArray(parsed)) return defaultCustomTools();
    const list = [];
    const seen = new Set();
    for (const row of parsed) {
      const item = normalizeCustomTool(row);
      if (item && !seen.has(item.id)) {
        seen.add(item.id);
        list.push(item);
      }
    }
    return list;
  } catch {
    return defaultCustomTools();
  }
};

export const addCatalogTool = (tools, catalogId) => {
  const tpl = OPENSOURCE_CATALOG.find(item => item.id === catalogId);
  if (!tpl) return tools;
  const next = normalizeCustomTool(tpl);
  if (!next) return tools;
  if (tools.some(item => item.id === next.id)) return tools;
  return [...tools, next];
};

export const upsertCustomTool = (tools, draft) => {
  const next = normalizeCustomTool(draft);
  if (!next) return null;
  const exists = tools.some(item => item.id === next.id);
  return {
    item: next,
    list: exists ? tools.map(row => (row.id === next.id ? next : row)) : [next, ...tools],
  };
};

export const removeCustomTool = (tools, id) => tools.filter(item => item.id !== id);

export const moveCustomTool = (tools, id, delta) => {
  const index = tools.findIndex(item => item.id === id);
  const target = index + delta;
  if (index < 0 || target < 0 || target >= tools.length) return tools;
  const copy = [...tools];
  const [moved] = copy.splice(index, 1);
  copy.splice(target, 0, moved);
  return copy;
};
