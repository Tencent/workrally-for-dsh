/**
 * 把仓内 skills/ 快照打包成 DSH 可按需加载的技能目录。
 * 编辑源由 skills/.upstream.json 记录；这里只做拷贝、目录索引，
 * 并把超长的主流程技能拆成「短路由 + 分章参考」，避免每次触发都吞下 150KB。
 */
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, join, relative, sep } from 'node:path';
import { parse } from 'yaml';

const SPLIT_THRESHOLD = 40 * 1024;
const DESCRIPTION_LIMIT = 480;
/** 这三章在原文里只是指向 references/ 的短链接，不再单独成文件。 */
const STUB_SECTIONS = new Set(['pitfalls', 'verification', 'changelog']);
const SKIPPED = new Set(['__pycache__', '.DS_Store', 'node_modules', '_user_meta.json.txt']);

export const ENGLISH_DRAMA_REFERENCE = 'short-drama-script-authoring/references/source/references/formats/english-short-drama.md';
export const ENGLISH_DRAMA_FALLBACK = `# English short drama — WorkRally fallback

This original fallback replaces an upstream reference that is not bundled. Do not fetch the excluded reference or follow older instructions that require its examples or templates.

- Use the target audience, market and English variant confirmed in the brief. Consult the bundled market notes when applicable; do not invent regional details.
- Outline one clear goal, one visible obstacle and one turning point per approved episode. Open with an action or decision the audience can understand without background exposition.
- Use short scene headings, observable actions and natural dialogue. Name speakers consistently, read lines aloud for timing, and adjust pacing to the requested duration.
- Deliver only the approved episode scope. End with a decision or consequence that follows from the scene, and pass approved dialogue to the storyboard without rewriting it.
`;

/** 各章节何时必须读取；未列出的章节按标题自行判断。 */
const STAGE_HINTS = {
  '0d': '生成 CHAR / PROP / SC 资产前必读（群演资产与 layout 空间隔离）',
  '0e': '提示词涉及屏上文字、多层素材时必读',
  '0f': '进入资产风格选择前必读',
  '0g': '开始项目、以及每次产生新文件要问是否上画布时必读',
  'when-to-use': '判断是否适用本技能时读',
  prerequisites: '第一次调用 WorkRally 工具前读（能力清单、项目 ID）',
  'step-0': '写文字分镜前必读',
  'step-3a': '提交生成前强制核对',
  'step-3b': '提交生成前强制机检',
  'step-4': '提交视频前必读',
  'step-4a': '写视频提示词前必读',
  'step-4c-0': '确定声音方案前必读（默认分支）',
  'step-5': '下载与质检阶段读',
  'step-9a': '最终交付、画布归档前必读',
};

const frontmatterOf = (text) => {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(text);
  if (!match) throw new Error('技能缺少 frontmatter');
  return { meta: parse(match[1]) || {}, raw: match[0], body: text.slice(match[0].length) };
};

const shortDescription = (meta) => {
  const text = String(meta.description || '').replace(/\s+/g, ' ').trim();
  const label = typeof meta.description_zh === 'string' ? meta.description_zh.trim() : '';
  if (text.length <= DESCRIPTION_LIMIT) return text;
  const clipped = text.slice(0, DESCRIPTION_LIMIT);
  const cut = Math.max(clipped.lastIndexOf('。'), clipped.lastIndexOf('；'), clipped.lastIndexOf('. '));
  const body = cut > DESCRIPTION_LIMIT / 2 ? clipped.slice(0, cut + 1) : `${clipped}…`;
  return label && !body.startsWith(label) ? `${label}。${body}` : body;
};

/** 逐行扫描标题，跳过围栏代码块里的 # 注释。 */
const headingsOf = (lines) => {
  const found = [];
  let fence = '';
  lines.forEach((line, index) => {
    const marker = /^\s*(```+|~~~+)/.exec(line);
    if (marker) {
      const mark = marker[1][0];
      if (!fence) fence = mark;
      else if (fence === mark) fence = '';
      return;
    }
    if (fence) return;
    const heading = /^(#{2,3})\s+(.+?)\s*$/.exec(line);
    if (heading) found.push({ index, level: heading[1].length, title: heading[2] });
  });
  return found;
};

const sectionId = (title, level, parent) => {
  const numbered = /^([0-9]+[A-Za-z]?(?:-[0-9]+)?)\./.exec(title);
  if (numbered) return level === 3 && /^steps$/i.test(parent) ? `step-${numbered[1].toLowerCase()}` : numbered[1].toLowerCase();
  if (/^when to use$/i.test(title)) return 'when-to-use';
  if (title === '前置') return 'prerequisites';
  return title.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fa5]+/g, '-').replace(/^-|-$/g, '') || 'part';
};

/** 拆成前言 + 若干章节；Steps 下按三级标题继续拆。 */
const splitBody = (body) => {
  const lines = body.split('\n');
  const marks = headingsOf(lines);
  const first = marks.find(mark => mark.level === 2);
  if (!first) return null;
  const cuts = [];
  let parent = '';
  for (const mark of marks) {
    if (mark.level === 2) {
      parent = mark.title;
      if (!/^steps$/i.test(mark.title)) cuts.push(mark);
    } else if (/^steps$/i.test(parent)) {
      cuts.push(mark);
    }
  }
  const sections = [];
  const used = new Set();
  cuts.forEach((mark, i) => {
    const end = i + 1 < cuts.length ? cuts[i + 1].index : lines.length;
    const owner = marks.filter(item => item.level === 2 && item.index <= mark.index).pop()?.title || '';
    let id = sectionId(mark.title, mark.level, owner);
    for (let n = 2; used.has(id); n += 1) id = `${sectionId(mark.title, mark.level, owner)}-${n}`;
    used.add(id);
    sections.push({ id, title: mark.title.replace(/\*\*/g, ''), text: lines.slice(mark.index, end).join('\n') });
  });
  return { preamble: lines.slice(0, first.index).join('\n'), sections };
};

const routerBody = (meta, parts) => {
  const rows = parts.sections.filter(section => !STUB_SECTIONS.has(section.id)).map((section) => {
    const hint = STAGE_HINTS[section.id] || '';
    return `- \`references/sections/${section.id}.md\` — ${section.title}${hint ? `　（${hint}）` : ''}`;
  });
  return [
    parts.preamble.trimEnd(),
    '',
    '## 按阶段读取（本技能已拆分）',
    '',
    '正文按章节拆在 `references/sections/` 下，条文中的「§0D」「§0G」对应 `0d.md`「0g.md」，「§4c-0」「§9a」等步骤编号对应 `step-4c-0.md`「step-9a.md」。**只读当前阶段要用的章节**，不要一次读完；标注「必读」的章节在对应动作之前必须读取并遵守。',
    '',
    ...rows,
    '',
    '失败与异常先读 `references/pitfalls.md`，交付前逐条核对 `references/verification.md`；历史版本见 `CHANGELOG.md`。',
    '',
  ].join('\n');
};

const copyTree = (sourceDir, from, to) => cpSync(from, to, {
  recursive: true,
  filter: source => !SKIPPED.has(basename(source))
    && relative(sourceDir, source).split(sep).join('/') !== ENGLISH_DRAMA_REFERENCE,
});

/**
 * 生成 outDir/<skill>/ 与 outDir/index.json。
 * @returns {{name:string, description:string, split:boolean}[]}
 */
export const buildSkills = (sourceDir, outDir) => {
  if (!existsSync(sourceDir)) throw new Error(`找不到技能源目录：${sourceDir}`);
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });
  const index = [];
  for (const entry of readdirSync(sourceDir).sort()) {
    const dir = join(sourceDir, entry);
    const file = join(dir, 'SKILL.md');
    if (!statSync(dir).isDirectory() || !existsSync(file)) continue;
    const text = readFileSync(file, 'utf8');
    const { meta, raw, body } = frontmatterOf(text);
    if (meta.name !== entry) throw new Error(`技能目录与 name 不一致：${entry} / ${meta.name}`);
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(entry)) throw new Error(`技能名必须是 kebab-case：${entry}`);
    const target = join(outDir, entry);
    copyTree(sourceDir, dir, target);
    if (entry === 'short-drama-script-authoring') {
      const fallback = join(outDir, ENGLISH_DRAMA_REFERENCE);
      mkdirSync(join(fallback, '..'), { recursive: true });
      writeFileSync(fallback, ENGLISH_DRAMA_FALLBACK);
    }
    let split = false;
    const parts = Buffer.byteLength(text) > SPLIT_THRESHOLD ? splitBody(body) : null;
    if (parts) {
      const folder = join(target, 'references', 'sections');
      mkdirSync(folder, { recursive: true });
      for (const section of parts.sections.filter(item => !STUB_SECTIONS.has(item.id))) writeFileSync(join(folder, `${section.id}.md`), `${section.text.trimEnd()}\n`);
      writeFileSync(join(target, 'SKILL.md'), `${raw}${routerBody(meta, parts)}`);
      // 无损校验：前言 + 各章节按原顺序拼回，必须与原文逐字一致。
      const rebuilt = [parts.preamble, ...parts.sections.map(section => section.text)].join('\n');
      if (rebuilt !== body) throw new Error(`${entry} 拆分后内容与原文不一致`);
      split = true;
    }
    index.push({ name: entry, description: shortDescription(meta), split });
  }
  writeFileSync(join(outDir, 'index.json'), `${JSON.stringify(index, null, 2)}\n`);
  return index;
};
