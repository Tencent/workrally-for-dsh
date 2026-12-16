/** OpenMotion 创作工作台客户端辅助：6 大制作模式定义、安装指令与 Motion.md 提示词拼装。 */

export const OPENMOTION_REPO_URL = 'https://github.com/nexu-io/openmotion';
export const OPENMOTION_SITE_URL = 'https://open-design.ai/zh/motion/';

export const OPENMOTION_INSTALL_PROMPT =
  '阅读 https://github.com/nexu-io/openmotion/blob/main/docs/install.md，按照指南在当前 Agent 中安装并连接 OpenMotion，完成后告诉我本地 Studio 地址与可用模板。';

export const OPENMOTION_MODES = [
  {
    id: 'openmotion-recreate',
    title: '参考片复刻',
    titleEn: 'Recreate Reference',
    tag: '复刻',
    summary: '粘贴参考视频链接或本地路径，按自有品牌视觉与文案 1:1 重建可编辑工程并导出 MP4。',
    briefHint: '描述要替换的品牌名、核心卖点文案、配音风格或想保留的节奏…',
    needsRef: true,
  },
  {
    id: 'openmotion-director',
    title: '原创动效导演',
    titleEn: 'Original Director',
    tag: '原创',
    summary: '从零策划品牌宣传片、产品发布动效与 Motion.md 分镜时间轴，配齐画面、字幕与配乐。',
    briefHint: '描述影片主题、目标受众、核心信息点与高潮画面（如：新款耳机 30s 产品发布动效）…',
    needsRef: false,
  },
  {
    id: 'openmotion-template-to-video',
    title: '模板改编出片',
    titleEn: 'Template to Video',
    tag: '模板',
    summary: '打开 OpenMotion 模板库挑选风格模板，保留原有动效与转场，快速替换文案与素材出片。',
    briefHint: '描述你想做的视频类型（如：口播动效字幕、SaaS 产品介绍、电商新品速览）与替换文案…',
    needsRef: false,
  },
  {
    id: 'openmotion-video-to-template',
    title: '视频沉淀为模板',
    titleEn: 'Video to Template',
    tag: '模板化',
    summary: '将优秀参考片拆解为可复用 HyperFrames 参数化模板，便于团队批量套用。',
    briefHint: '说明哪些文案槽位、配色、Logo、产品图需要参数化可替换…',
    needsRef: true,
  },
  {
    id: 'openmotion-production',
    title: '时间轴精修与导出 MP4',
    titleEn: 'Edit & Export MP4',
    tag: '精修',
    summary: '在已有 OpenMotion 工程上调整镜头时长、动效节奏、字幕配音并渲染高质量 MP4。',
    briefHint: '列出具体修改项（如：第 2 镜缩短 0.5 秒、标题字号加大、换轻快电子配乐并导出 1080p MP4）…',
    needsRef: false,
  },
  {
    id: 'openmotion-media',
    title: '单素材生成（图/视/音）',
    titleEn: 'Media Assets',
    tag: '素材',
    summary: '为时间轴补充单张主视觉图、AI 视频镜头、旁白配音或 BGM，并接入当前工程。',
    briefHint: '说明素材类型（图像/视频/配音/音乐）、风格、时长与在时间轴中的用途…',
    needsRef: false,
  },
];

export const OPENMOTION_QUICK_CMDS = [
  { label: '一键安装并连接 OpenMotion', text: OPENMOTION_INSTALL_PROMPT },
  { label: '检查当前工程状态', text: '请调用 openmotion_get_project 检查当前 OpenMotion 工程与本地 Studio 状态，并汇报下一步建议。' },
  { label: '推荐 3 个模板', text: '请用 OpenMotion 打开本地模板库，根据品牌宣传 / 产品发布场景推荐 3 个可直接改编的动效模板。' },
  { label: '导出 1080p MP4', text: '请检查当前 OpenMotion 工程的时间轴与音画同步，并渲染导出 1080p MP4 成片。' },
];

export const buildOpenMotionPrompt = ({
  modeId = 'openmotion-recreate',
  refUrl = '',
  brand = '',
  brief = '',
  ratio = '16:9 横屏',
  duration = '30s',
  style = '高能社媒节奏',
  skillContent = '',
  includeSkill = false,
} = {}) => {
  const mode = OPENMOTION_MODES.find(m => m.id === modeId) || OPENMOTION_MODES[0];
  const lines = [
    `请使用 OpenMotion（工作流 Skill：\`${mode.id}\` · ${mode.title}）执行本次视频制作任务：`,
  ];
  if (refUrl.trim()) lines.push(`- 参考视频链接/路径：${refUrl.trim()}`);
  if (brand.trim()) lines.push(`- 品牌/产品信息：${brand.trim()}`);
  if (brief.trim()) lines.push(`- 创意简报与修改要求：${brief.trim()}`);
  lines.push(`- 规格设定：画幅 ${ratio} ｜ 目标时长 ${duration} ｜ 视觉与节奏 ${style}`);
  lines.push('');
  lines.push('执行要求：');
  lines.push('1. 先检查当前宿主是否已连接 OpenMotion MCP 与本地 Studio；若尚未安装，按 `https://github.com/nexu-io/openmotion/blob/main/docs/install.md` 引导完成连接。');
  lines.push('2. 先输出结构化 `Motion.md` 镜头拆解（镜头顺序、时长、动效转场、字幕与素材需求），再在 OpenMotion Studio 中构建可编辑工程。');
  lines.push('3. 完成后给出本地 Studio 预览地址（默认 `http://127.0.0.1:4173/`）与可进一步微调的节点。');

  if (includeSkill && skillContent.trim()) {
    lines.push('', '---', '', `以下是随包附带的 OpenMotion 官方 \`${mode.id}\` 规范正文：`, '', skillContent.trim());
  }
  return lines.join('\n');
};
