/** OpenMotion（nexu-io/openmotion）宿主适配：随包 7 套官方 Skill 读取 + 本地 Studio（127.0.0.1:4173）健康探测。 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const DEFAULT_DIR = existsSync(join(HERE, 'openmotion-skills'))
  ? join(HERE, 'openmotion-skills')
  : join(HERE, '..', 'assets', 'openmotion-skills');

export const OPENMOTION_REPO = 'https://github.com/nexu-io/openmotion';
export const OPENMOTION_DEFAULT_PORT = 4173;

export const OPENMOTION_SKILLS = [
  {
    id: 'openmotion-recreate',
    title: '参考片复刻',
    titleEn: 'Recreate Reference',
    tag: '核心',
    summary: '粘贴参考视频链接或本地路径，用自有品牌视觉与文案 1:1 重建可编辑 OpenMotion 工程。',
  },
  {
    id: 'openmotion-director',
    title: '原创动效导演',
    titleEn: 'Original Director',
    tag: '原创',
    summary: '从零策划品牌短片、产品演示、动效解说与 Motion.md 镜头结构，配画面、字幕与配乐。',
  },
  {
    id: 'openmotion-template-to-video',
    title: '模板改编出片',
    titleEn: 'Template to Video',
    tag: '模板',
    summary: '浏览并套用 OpenMotion 可编辑动效模板，保留节奏动效并替换为自己的文案与素材。',
  },
  {
    id: 'openmotion-video-to-template',
    title: '视频转可复用模板',
    titleEn: 'Video to Template',
    tag: '沉淀',
    summary: '把参考视频拆解重构为参数化 HyperFrames 模板，输出完整工程与复用指南。',
  },
  {
    id: 'openmotion-production',
    title: '时间轴精修与导出 MP4',
    titleEn: 'Edit & Export MP4',
    tag: '交付',
    summary: '对已有 OpenMotion 工程做镜头微调、素材/配音替换、Studio 预览排查与 MP4 渲染交付。',
  },
  {
    id: 'openmotion-media',
    title: '单素材生成（图/视/音）',
    titleEn: 'Media Assets',
    tag: '素材',
    summary: '单独生成或补齐镜头图像、视频片段、旁白语音与配乐素材，无缝回填时间轴。',
  },
  {
    id: 'openmotion',
    title: 'OpenMotion 总控与安装引导',
    titleEn: 'Setup & Router',
    tag: '入口',
    summary: '连接或安装本地 OpenMotion Studio + MCP 服务，检测环境与组件就绪状态。',
  },
];

const BY_ID = new Map(OPENMOTION_SKILLS.map(item => [item.id, item]));
const skillCache = new Map();

const stripFrontmatter = (markdown) => String(markdown || '').replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n*/, '').trim();

export const normalizeOpenMotionPort = (raw) => {
  const num = Number(raw);
  if (!Number.isInteger(num) || num < 1024 || num > 65526) return OPENMOTION_DEFAULT_PORT;
  return num;
};

export const listOpenMotionSkills = () => OPENMOTION_SKILLS;

export const readOpenMotionSkill = (id, baseDir = DEFAULT_DIR) => {
  const meta = BY_ID.get(String(id || '').trim());
  if (!meta) return null;
  const key = `${baseDir}::${meta.id}`;
  if (skillCache.has(key)) return skillCache.get(key);
  const file = join(baseDir, meta.id, 'SKILL.md');
  if (!existsSync(file)) return null;
  const raw = readFileSync(file, 'utf8');
  const content = stripFrontmatter(raw);
  const result = {
    ...meta,
    raw,
    content,
    chars: content.length,
    repoUrl: `${OPENMOTION_REPO}/blob/main/skills/${meta.id}/SKILL.md`,
  };
  skillCache.set(key, result);
  return result;
};

/** 仅向本机 loopback 探测 OpenMotion Studio 健康接口，拒绝任何非本机主机。 */
export const probeOpenMotionStudio = async (rawPort = OPENMOTION_DEFAULT_PORT, fetchImpl = fetch) => {
  const port = normalizeOpenMotionPort(rawPort);
  const studioUrl = `http://127.0.0.1:${port}/`;
  try {
    const response = await fetchImpl(`http://127.0.0.1:${port}/api/health`, {
      redirect: 'error', signal: AbortSignal.timeout(1200),
    });
    if (!response?.ok) {
      return { online: false, port, studioUrl, reason: `HTTP ${response?.status || 0}` };
    }
    const health = await response.json().catch(() => null);
    if (health && health.service === 'motion-preview') {
      const target = URL.parse(health.studioUrl);
      const local = target?.protocol === 'http:' && target.hostname === '127.0.0.1'
        && target.port && !target.username && !target.password;
      return {
        online: true,
        port,
        studioUrl: local ? target.href : studioUrl,
        version: String(health.version || ''),
        ffmpeg: Boolean(health.ffmpeg),
        ready: Boolean(health.ready),
        dataDirectory: String(health.dataDirectory || ''),
      };
    }
    return { online: false, port, studioUrl, reason: '端口已被其他本地服务占用' };
  } catch {
    return { online: false, port, studioUrl, reason: '本地 Studio 未启动' };
  }
};
