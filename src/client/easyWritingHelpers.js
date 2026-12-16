/** 易创（easy-writing）WorkRally 工作台客户端辅助：6 大网文创作模式、码字统计与提示词拼装。 */

export const EASY_WRITING_REPO_URL = 'https://github.com/yilujian/easy-writing';
export const EASY_WRITING_RELEASES_URL = 'https://github.com/yilujian/easy-writing/releases';

export const EASY_WRITING_PLATFORMS = [
  '番茄小说',
  '起点中文网',
  '七猫免费小说',
  '晋江文学城',
  '短剧 / AI 漫剧',
];

export const EASY_WRITING_MODES = [
  {
    id: 'book-creation',
    title: 'AI 工作流建书策划',
    titleEn: 'Book Creation Flow',
    tag: '建书',
    summary: '从一句灵感推进到题材定位、核心看点、人物设定、世界观、卷纲与黄金三章章纲。',
    draftHint: '写下你的故事点子、主角金手指或想写的核心冲突（例：外卖员捡到只显示 24 小时后热搜的旧手机…）',
  },
  {
    id: 'novel-writing',
    title: '逐章正文写作 & 续写',
    titleEn: 'Chapter Writing',
    tag: '正文',
    summary: '结合大纲、角色设定与前文剧情，按网文节奏续写高质量正文或整拍扩写。',
    draftHint: '粘贴本章章纲、前文末尾段落或本场核心爽点/转折，AI 将按设定连贯输出正文…',
  },
  {
    id: 'polish-expand',
    title: '划词润色 / 扩写 / 纠错',
    titleEn: 'Polish & Expand',
    tag: '精修',
    summary: '保留人物所知与原有事实，针对指定段落去 AI 味、增强画面感与对话张力，或做逻辑纠错。',
    draftHint: '粘贴需要润色、扩写细节或纠错的原文段落，并说明希望保留与强化的方向…',
  },
  {
    id: 'breakdown',
    title: '竞品拆书 & 黄金三章深析',
    titleEn: 'Competitor Breakdown',
    tag: '拆书',
    summary: '导入竞品样章，逐章拆解开篇钩子、信息释放节奏、爽点密度、人物动机与可借鉴套路。',
    draftHint: '粘贴 1–3 章竞品小说文本或故事梗概，生成黄金三章深析与节奏复盘报告…',
  },
  {
    id: 'title-intro',
    title: '取名器 & 平台简介生成',
    titleEn: 'Title, Names & Blurb',
    tag: '起名',
    summary: '按番茄/起点/七猫/晋江平台调性批量生成高点击书名、黄金简介，以及人名/地名/功法名。',
    draftHint: '填入故事核心设定、主角身份与目标读者，批量输出书名、简介和角色/势力命名候选…',
  },
  {
    id: 'script-bridge',
    title: '小说 → 剧本 → WorkRally 分镜',
    titleEn: 'Novel to Storyboard',
    tag: '联动',
    summary: '将易创写好的网文章节转为短剧/漫剧场次剧本，并拆出景别、运镜、对白与画面提示词。',
    draftHint: '粘贴小说章节正文，自动拆分为可直接在 WorkRally 生图/生视频的场次剧本与分镜提示词…',
  },
];

export const EASY_WRITING_QUICK_CMDS = [
  { label: '生成黄金三章细纲', text: '基于当前小说设定，请输出「黄金前三章」逐章细纲（每章包含：开篇钩子、核心冲突、爽点/反转、章末悬念）。' },
  { label: '去 AI 味润色重写', text: '请把上一版正文按一线网文作者口吻重写一遍：删掉空泛心理总结与翻译腔，用具体动作、微表情和短句对话推动节奏。' },
  { label: '批量出 10 个书名+简介', text: '请结合当前故事看点，按目标平台高点击规律输出 10 个差异化书名 + 3 版不同风格的黄金简介。' },
  { label: '角色五件套档案', text: '请补全主角与核心配角的参考资料五件套：人物小传、关系图谱、核心动机、成长弧光与专属口癖。' },
  { label: '拆成 WorkRally 分镜', text: '请把当前章节改编为 8–12 个电影感分镜镜头，每个镜头给出景别、机位运镜、角色表演、对白以及可直接生图/生视频的画面提示词。' },
];

export const countWritingWords = (text) => {
  const s = String(text || '').trim();
  if (!s) return 0;
  const cjk = (s.match(/[\u4e00-\u9fff\u3400-\u4dbf]/g) || []).length;
  const latin = (s.replace(/[\u4e00-\u9fff\u3400-\u4dbf]/g, ' ').match(/[A-Za-z0-9_'-]+/g) || []).length;
  return cjk + latin;
};

export const buildEasyWritingPrompt = ({
  modeId = 'book-creation',
  bookTitle = '',
  platform = '番茄小说',
  genre = '',
  targetWords = '2500 字',
  setting = '',
  draft = '',
} = {}) => {
  const mode = EASY_WRITING_MODES.find(m => m.id === modeId) || EASY_WRITING_MODES[0];
  const lines = [
    `请使用 WorkRally 写作模式【${mode.title}】协助完成本次创作：`,
  ];
  if (bookTitle.trim()) lines.push(`- 作品名：${bookTitle.trim()}`);
  lines.push(`- 目标平台：${platform}${genre.trim() ? ` ｜ 题材标签：${genre.trim()}` : ''} ｜ 目标字数/体量：${targetWords}`);
  if (setting.trim()) {
    lines.push('', '### 已有设定 / 角色 / 大纲参考', setting.trim());
  }
  if (draft.trim()) {
    lines.push('', '### 本轮创作需求 / 原文草稿', draft.trim());
  }
  lines.push('', '### 输出要求');
  if (mode.id === 'book-creation') {
    lines.push('1. 先给出 2–3 个有差异化的故事方向与核心看点，避免空泛标签堆砌。');
    lines.push('2. 随后输出：暂定书名、平台简介、主角与核心配角设定、世界观规则与前三章章纲。');
  } else if (mode.id === 'novel-writing') {
    lines.push('1. 严格遵循已有设定与人物视角，保持网文阅读节奏与短段排版，结尾留钩子。');
    lines.push('2. 禁用空泛 AI 总结腔，用具体动作、场景细节与对话推进情节。');
  } else if (mode.id === 'polish-expand') {
    lines.push('1. 仅按要求修改/扩写指定内容，保留原有事实、人物所知和未揭晓线索。');
    lines.push('2. 先给改后成稿，再用 3 条简要说明改动点。');
  } else if (mode.id === 'breakdown') {
    lines.push('1. 逐章拆解开篇钩子、信息释放节奏、爽点/情绪转折与人物动机。');
    lines.push('2. 总结「黄金三章深析」与可直接复用的结构公式。');
  } else if (mode.id === 'title-intro') {
    lines.push('1. 结合目标平台读者习惯，输出 8–10 个有辨识度的书名候选 + 3 版差异化简介。');
    lines.push('2. 如需取名（人名/地名/功法/势力），按气质分组并附简短寓意。');
  } else if (mode.id === 'script-bridge') {
    lines.push('1. 先转为标准短剧/漫剧场次剧本（场景、动作、情绪与对白）。');
    lines.push('2. 再拆出结构化分镜表：镜号、景别、机位运镜、时长、主体表演与可直接用于 WorkRally 生图/生视频的画面提示词。');
  }

  return lines.join('\n');
};
