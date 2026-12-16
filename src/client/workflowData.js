/** 工作流模块数据模型：预设影视/漫剧流水线、节点增删改排、进度与提示词编译。 */

export const WORKFLOW_STORAGE_KEY = 'wr-workflows-v1';

export const STEP_KINDS = [
  { id: 'plan', label: '策划 / 剧本', labelEn: 'Plan & Script' },
  { id: 'asset', label: '资产 / 定妆', labelEn: 'Assets' },
  { id: 'image', label: '分镜 / 生图', labelEn: 'Image' },
  { id: 'video', label: '动态 / 生视频', labelEn: 'Video' },
  { id: 'audio', label: '配音 / 剪辑', labelEn: 'Audio & Edit' },
  { id: 'review', label: '质检 / 交付', labelEn: 'QC & Export' },
];

export const STEP_STATUSES = [
  { id: 'todo', label: '待执行', labelEn: 'Todo' },
  { id: 'running', label: '进行中', labelEn: 'Running' },
  { id: 'done', label: '已完成', labelEn: 'Done' },
  { id: 'skip', label: '跳过', labelEn: 'Skip' },
];

export const STEP_LINKS = [
  { id: '', label: '仅在对话执行', labelEn: 'Chat only' },
  { id: 'tool:ai-manju-skills', label: 'AI 漫剧 21 题材工坊', labelEn: 'AI Manju 21 Skills' },
  { id: 'tool:paipiange-nvzhuang', label: '拍片哥女装图集', labelEn: 'Costume Gallery' },
  { id: 'view:canvases', label: '画布工程', labelEn: 'Canvas Projects' },
  { id: 'view:assets', label: '我的媒资', labelEn: 'My Media' },
  { id: 'view:plaza', label: '模版库', labelEn: 'Templates' },
  { id: 'web:/cloud', label: '官网资产库', labelEn: 'Web Assets' },
  { id: 'web:/project', label: '官网项目页', labelEn: 'Web Projects' },
];

const VALID_KINDS = new Set(STEP_KINDS.map(item => item.id));
const VALID_STATUSES = new Set(STEP_STATUSES.map(item => item.id));
const VALID_LINKS = new Set(STEP_LINKS.map(item => item.id));

export const DEFAULT_WORKFLOWS = [
  {
    id: 'wf-brand-film',
    name: '品牌短片全流程',
    tag: '影视短片',
    desc: '从创意简报、角色场景定妆到分镜关键帧与动态成片的标准 6 步工作流。',
    topic: '',
    steps: [
      {
        id: 's1',
        title: '创意简报与视听定位',
        kind: 'plan',
        status: 'todo',
        link: '',
        note: '',
        prompt: '请围绕主题「{{topic}}」输出品牌短片立项简报：核心主张、受众、30-60秒三幕节奏表、美术色调与镜头质感规范。',
      },
      {
        id: 's2',
        title: '角色与主场景视觉锚点',
        kind: 'asset',
        status: 'todo',
        link: 'web:/cloud',
        note: '',
        prompt: '基于上一步立项简报，为「{{topic}}」设计主角外观档案与 2 个核心空景设定，并给出可直接用于 WorkRally 生图的英文/中文视觉锚点提示词。',
      },
      {
        id: 's3',
        title: '生成角色定妆与场景参考图',
        kind: 'image',
        status: 'todo',
        link: 'view:canvases',
        note: '',
        prompt: '请调用 WorkRally 生图工具，按已确认的角色与场景视觉锚点，为「{{topic}}」生成 1 张角色定妆图和 1 张核心空景图（16:9，电影级光影）。',
      },
      {
        id: 's4',
        title: '分镜脚本与关键帧出图',
        kind: 'image',
        status: 'todo',
        link: 'view:canvases',
        note: '',
        prompt: '将「{{topic}}」拆成 6 个连贯电影镜头（含景别、运镜、时长与情绪节拍），并引用已确认的角色/场景参考图生成首帧关键帧。',
      },
      {
        id: 's5',
        title: '首尾帧图生视频成片',
        kind: 'video',
        status: 'todo',
        link: 'view:assets',
        note: '',
        prompt: '使用上一步确认的分镜关键帧，调用 WorkRally 视频生成工具为「{{topic}}」逐镜生成动态片段，保持光影、机位运动和人物外观一致。',
      },
      {
        id: 's6',
        title: '成片质检与交付清单',
        kind: 'review',
        status: 'todo',
        link: 'view:library',
        note: '',
        prompt: '对「{{topic}}」已生成的图片和视频做一致性与穿帮质检，列出需返修的镜头修改建议，并整理成可交付的镜头表与成片清单。',
      },
    ],
  },
  {
    id: 'wf-ai-manju',
    name: 'AI 漫剧单集流水线',
    tag: '漫剧生产',
    desc: '衔接「AI 漫剧 21 题材工坊」与 WorkRally 画布，从点子跑通整集资产、剧本、导演手册与发布包。',
    topic: '',
    steps: [
      {
        id: 'm1',
        title: '选择题材模板并完成立项卡',
        kind: 'plan',
        status: 'todo',
        link: 'tool:ai-manju-skills',
        note: '',
        prompt: '围绕故事点子「{{topic}}」，按 AI 漫剧全流程模板输出立项卡与企划案第 1 批（故事梗概、核心人物、世界观与 30 集大纲节奏）。',
      },
      {
        id: 'm2',
        title: '全季人物 / 场景 / 道具资产库',
        kind: 'asset',
        status: 'todo',
        link: 'view:canvases',
        note: '',
        prompt: '为漫剧「{{topic}}」输出第 1 集必备的人物、道具、场景与特效出图提示词，并在 WorkRally 画布生成统一画风的参考资产图。',
      },
      {
        id: 'm3',
        title: '第 1 集分场剧本与逐字对白',
        kind: 'plan',
        status: 'todo',
        link: '',
        note: '',
        prompt: '为漫剧「{{topic}}」撰写第 1 集完整分场剧本与逐字对白（约 4 分钟，9:16 竖屏节奏，开头 5 秒强情绪钩子，结尾留悬念）。',
      },
      {
        id: 'm4',
        title: '第 1 集导演手册（分镜 + 视频词）',
        kind: 'image',
        status: 'todo',
        link: 'view:canvases',
        note: '',
        prompt: '输出漫剧「{{topic}}」第 1 集导演手册：逐镜列出景别、运镜、分镜图提示词与分时段视频提示词，优先产出前 8 镜。',
      },
      {
        id: 'm5',
        title: '批量生成分镜图与动态片段',
        kind: 'video',
        status: 'todo',
        link: 'view:assets',
        note: '',
        prompt: '按「{{topic}}」第 1 集导演手册，引用已锁定的人物/场景资产 ID 在 WorkRally 批量生成分镜静帧与动态视频。',
      },
      {
        id: 'm6',
        title: '封面海报与平台发布包',
        kind: 'review',
        status: 'todo',
        link: '',
        note: '',
        prompt: '为漫剧「{{topic}}」第 1 集输出竖版封面提示词、片尾下集预告脚本、标题备选与多平台发布文案标签。',
      },
    ],
  },
  {
    id: 'wf-costume-tryon',
    name: 'AI 服装换装与时尚短片',
    tag: '服装 / 电商',
    desc: '配合「拍片哥女装图集」挑款式与模特，批量换装出图并生成动态展示短片。',
    topic: '',
    steps: [
      {
        id: 'c1',
        title: '挑选服装款式与目标模特',
        kind: 'asset',
        status: 'todo',
        link: 'tool:paipiange-nvzhuang',
        note: '',
        prompt: '本次换装拍摄主题为「{{topic}}」。请整理服装版型、面料质感、配色细节与模特人像特征要求，确保后续生图五官和衣料高度还原。',
      },
      {
        id: 'c2',
        title: '生成高精度换装定妆照',
        kind: 'image',
        status: 'todo',
        link: 'view:canvases',
        note: '',
        prompt: '为「{{topic}}」编写 3 组不同机位（全身正面、半身特写、侧身回眸）的服装换装生图提示词，并调用 WorkRally 出图。',
      },
      {
        id: 'c3',
        title: '生成动态走秀 / 展示视频',
        kind: 'video',
        status: 'todo',
        link: 'view:assets',
        note: '',
        prompt: '基于上一步确认的「{{topic}}」换装定妆照，生成 5-8 秒柔光慢动作展示视频，突出面料垂坠感与自然转身动作。',
      },
      {
        id: 'c4',
        title: '选片与电商主图文案',
        kind: 'review',
        status: 'todo',
        link: 'view:library',
        note: '',
        prompt: '从「{{topic}}」产出的成片中挑选最佳画面，输出主图排版卖点与短视频种草文案。',
      },
    ],
  },
  {
    id: 'wf-shot-remake',
    name: '镜头拆解与风格重制',
    tag: '导演拉片',
    desc: '把一段参考视频或文字名场面拆解成精确的构图、光影与运镜参数，再用新风格重制。',
    topic: '',
    steps: [
      {
        id: 'r1',
        title: '拉片拆解景别、光影与节奏',
        kind: 'plan',
        status: 'todo',
        link: '',
        prompt: '请把「{{topic}}」拆解成逐镜拉片表：景别、机位高度、镜头焦段、主光/轮廓光方向、情绪转折点与秒数。',
      },
      {
        id: 'r2',
        title: '风格转译与关键帧重绘',
        kind: 'image',
        status: 'todo',
        link: 'view:plaza',
        note: '',
        prompt: '保持「{{topic}}」的构图与调度骨架，将视觉风格转译为电影级新美学，生成 4 张核心关键帧提示词并出图。',
      },
      {
        id: 'r3',
        title: '运镜复刻视频生成',
        kind: 'video',
        status: 'todo',
        link: 'view:canvases',
        note: '',
        prompt: '按照拆解的运镜轨迹，把「{{topic}}」重绘关键帧生成连续动态视频，并给出剪辑转场与音效配乐建议。',
      },
    ],
  },
];

const safeAssetPath = (value) => {
  const raw = String(value || '').trim();
  if (!raw) return '';
  if (raw.startsWith('/workrally/') || /^data:image\//i.test(raw)) return raw.slice(0, 2000);
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return parsed.toString().slice(0, 600);
  } catch { /* ignore */ }
  return '';
};

export const normalizeStepAsset = (raw) => {
  if (!raw || typeof raw !== 'object') return null;
  const id = String(raw.id || raw.assetId || '').trim().replace(/[^\w.:-]/g, '').slice(0, 80);
  const title = String(raw.title || raw.name || '').trim().slice(0, 80);
  const url = safeAssetPath(raw.url || raw.src);
  const thumb = safeAssetPath(raw.thumb || raw.src || raw.url);
  if (!id && !title && !url && !thumb) return null;
  return {
    id: id || title || url,
    title: title || id || '参考素材',
    thumb,
    url,
    mediaType: ['image', 'video', 'audio'].includes(raw.mediaType) ? raw.mediaType : 'image',
    source: raw.source === 'assets' ? 'assets' : 'library',
  };
};

export const normalizeStep = (raw, index = 0) => {
  if (!raw || typeof raw !== 'object') return null;
  const title = String(raw.title || '').trim().slice(0, 60);
  if (!title) return null;
  const id = String(raw.id || '').trim().replace(/[^\w-]/g, '').slice(0, 48) || `step-${Date.now().toString(36)}-${index}`;
  const assets = Array.isArray(raw.assets)
    ? raw.assets.map(normalizeStepAsset).filter(Boolean).slice(0, 6)
    : [];
  return {
    id,
    title,
    kind: VALID_KINDS.has(raw.kind) ? raw.kind : 'plan',
    status: VALID_STATUSES.has(raw.status) ? raw.status : 'todo',
    link: VALID_LINKS.has(raw.link) ? raw.link : '',
    prompt: String(raw.prompt || '').trim().slice(0, 4000),
    note: String(raw.note || '').trim().slice(0, 600),
    ...(assets.length > 0 ? { assets } : {}),
  };
};

export const normalizeWorkflow = (raw, index = 0) => {
  if (!raw || typeof raw !== 'object') return null;
  const name = String(raw.name || '').trim().slice(0, 60);
  if (!name) return null;
  const id = String(raw.id || '').trim().replace(/[^\w-]/g, '').slice(0, 48) || `wf-${Date.now().toString(36)}-${index}`;
  const rawSteps = Array.isArray(raw.steps) ? raw.steps : [];
  const steps = [];
  const seen = new Set();
  rawSteps.forEach((step, idx) => {
    const normalized = normalizeStep(step, idx);
    if (normalized && !seen.has(normalized.id)) {
      seen.add(normalized.id);
      steps.push(normalized);
    }
  });
  return {
    id,
    name,
    tag: String(raw.tag || '').trim().slice(0, 24),
    desc: String(raw.desc || '').trim().slice(0, 200),
    topic: String(raw.topic || '').trim().slice(0, 300),
    steps,
  };
};

export const defaultWorkflows = () => DEFAULT_WORKFLOWS.map((wf, idx) => normalizeWorkflow(wf, idx)).filter(Boolean);

export const loadWorkflows = (rawJson) => {
  if (!rawJson || typeof rawJson !== 'string') return defaultWorkflows();
  try {
    const parsed = JSON.parse(rawJson);
    if (!Array.isArray(parsed)) return defaultWorkflows();
    const list = [];
    const seen = new Set();
    parsed.forEach((row, idx) => {
      const wf = normalizeWorkflow(row, idx);
      if (wf && !seen.has(wf.id)) {
        seen.add(wf.id);
        list.push(wf);
      }
    });
    return list.length > 0 ? list : defaultWorkflows();
  } catch {
    return defaultWorkflows();
  }
};

export const createBlankWorkflow = (name = '新建创作工作流') => normalizeWorkflow({
  id: `wf-${Date.now().toString(36)}`,
  name: String(name || '新建创作工作流').trim() || '新建创作工作流',
  tag: '自定义',
  desc: '按你的制作习惯自由编排节点、提示词与关联工具。',
  topic: '',
  steps: [
    {
      id: `s1-${Date.now().toString(36)}`,
      title: '创意与大纲设定',
      kind: 'plan',
      status: 'todo',
      link: '',
      note: '',
      prompt: '请围绕主题「{{topic}}」整理核心创意、视觉风格与分步制作计划。',
    },
    {
      id: `s2-${Date.now().toString(36)}`,
      title: '关键帧生图',
      kind: 'image',
      status: 'todo',
      link: 'view:canvases',
      note: '',
      prompt: '基于上一步方案，为「{{topic}}」生成关键帧画面提示词并调用 WorkRally 出图。',
    },
    {
      id: `s3-${Date.now().toString(36)}`,
      title: '动态视频生成',
      kind: 'video',
      status: 'todo',
      link: 'view:assets',
      note: '',
      prompt: '使用已确认的关键帧，为「{{topic}}」生成动态视频片段。',
    },
  ],
});

export const cloneWorkflow = (wf) => {
  if (!wf) return null;
  const stamp = Date.now().toString(36);
  return normalizeWorkflow({
    ...wf,
    id: `wf-${stamp}`,
    name: `${wf.name}（副本）`.slice(0, 60),
    steps: (wf.steps || []).map((step, idx) => ({
      ...step,
      id: `s${idx + 1}-${stamp}`,
      status: 'todo',
    })),
  });
};

export const moveWorkflowStep = (wf, stepId, delta) => {
  if (!wf || !Array.isArray(wf.steps)) return wf;
  const idx = wf.steps.findIndex(item => item.id === stepId);
  const target = idx + delta;
  if (idx < 0 || target < 0 || target >= wf.steps.length) return wf;
  const steps = [...wf.steps];
  const [moved] = steps.splice(idx, 1);
  steps.splice(target, 0, moved);
  return { ...wf, steps };
};

export const workflowProgress = (wf) => {
  const steps = Array.isArray(wf?.steps) ? wf.steps : [];
  const total = steps.length;
  const done = steps.filter(s => s.status === 'done' || s.status === 'skip').length;
  const running = steps.filter(s => s.status === 'running').length;
  return { total, done, running, pct: total > 0 ? Math.round((done / total) * 100) : 0 };
};

/** 从文本解析导入的工作流 JSON（支持单个工作流对象或工作流数组）。 */
export const parseImportedWorkflows = (rawText) => {
  const source = String(rawText || '').trim();
  if (!source) return { workflows: [], error: '请先粘贴工作流 JSON 或选择 .json 文件' };
  let parsed;
  try {
    parsed = JSON.parse(source);
  } catch {
    return { workflows: [], error: 'JSON 格式有误，请检查括号与引号是否完整' };
  }
  const rows = Array.isArray(parsed) ? parsed : [parsed];
  const stamp = Date.now().toString(36);
  const workflows = [];
  rows.forEach((row, idx) => {
    const wf = normalizeWorkflow(row, idx);
    if (!wf || wf.steps.length === 0) return;
    workflows.push({
      ...wf,
      id: `wf-imp-${stamp}-${idx}`,
      steps: wf.steps.map((step, sIdx) => ({ ...step, id: `s${sIdx + 1}-${stamp}-${idx}` })),
    });
  });
  if (workflows.length === 0) {
    return { workflows: [], error: '未识别到有效的工作流结构（需包含 name 与至少 1 个 steps 节点）' };
  }
  return { workflows, error: '' };
};

const formatStepAssets = (assets = []) => assets
  .map(asset => `${asset.title}${asset.url ? ` (${asset.url})` : ''}`)
  .join('、');

/** 编译单个节点的执行提示词，替换 {{topic}} 并自动附带前置节点记录的产出备注与关联素材。 */
export const compileStepPrompt = (wf, stepId) => {
  if (!wf || !Array.isArray(wf.steps)) return '';
  const idx = wf.steps.findIndex(item => item.id === stepId);
  if (idx < 0) return '';
  const step = wf.steps[idx];
  const topic = wf.topic?.trim() || wf.name;
  const body = (step.prompt || `请执行工作流「${wf.name}」步骤：${step.title}`)
    .replace(/\{\{\s*topic\s*\}\}/gi, topic);
  const upstreamNotes = wf.steps
    .slice(0, idx)
    .filter(prev => (prev.note && prev.note.trim()) || (Array.isArray(prev.assets) && prev.assets.length > 0))
    .map((prev, i) => {
      const parts = [];
      if (prev.note && prev.note.trim()) parts.push(prev.note.trim());
      if (Array.isArray(prev.assets) && prev.assets.length > 0) parts.push(`关联素材：${formatStepAssets(prev.assets)}`);
      return `- 步骤 ${i + 1}「${prev.title}」产出：${parts.join('；')}`;
    });
  const lines = [
    `【工作流：${wf.name} · 步骤 ${idx + 1}/${wf.steps.length}：${step.title}】`,
    body,
  ];
  if (Array.isArray(step.assets) && step.assets.length > 0) {
    lines.push('', `本步参考素材：${formatStepAssets(step.assets)}`);
  }
  if (upstreamNotes.length > 0) {
    lines.push('', '前序步骤产出参考：', ...upstreamNotes);
  }
  return lines.join('\n');
};

/** 编译整条工作流为一次性可执行编排指令。 */
export const compileFullWorkflowPrompt = (wf) => {
  if (!wf || !Array.isArray(wf.steps) || wf.steps.length === 0) return '';
  const topic = wf.topic?.trim() || '（待补充项目主题）';
  const lines = [
    `【启动工作流：${wf.name}】`,
    `项目主题 / 故事点子：${topic}`,
    '',
    '请按以下节点顺序逐步推进（每完成一步先汇报产出并确认后再进入下一步）：',
  ];
  wf.steps.forEach((step, idx) => {
    const prompt = (step.prompt || step.title).replace(/\{\{\s*topic\s*\}\}/gi, topic);
    const statusTag = step.status === 'done' ? ' [已完成]' : step.status === 'skip' ? ' [跳过]' : '';
    lines.push(`${idx + 1}. **${step.title}**${statusTag}：${prompt}`);
    if (step.note?.trim()) lines.push(`   - 已有产出记录：${step.note.trim()}`);
    if (Array.isArray(step.assets) && step.assets.length > 0) {
      lines.push(`   - 关联参考素材：${formatStepAssets(step.assets)}`);
    }
  });
  return lines.join('\n');
};
