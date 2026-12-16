import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const DEFAULT_DIR = existsSync(join(HERE, 'manju-skills'))
  ? join(HERE, 'manju-skills')
  : join(HERE, '..', 'assets', 'manju-skills');

export const MANJU_REPO = 'https://github.com/zhanghao123vip/ai-manju-skills';

export const MANJU_CATEGORIES = [
  { id: 'all', label: '全部', labelEn: 'All' },
  { id: 'fantasy', label: '幻想', labelEn: 'Fantasy' },
  { id: 'ancient', label: '古代', labelEn: 'Ancient' },
  { id: 'modern', label: '现代', labelEn: 'Modern' },
  { id: 'genre', label: '类型片', labelEn: 'Genre' },
];

export const MANJU_SKILLS = [
  { id: 'xuanhuan-manju', title: '玄幻修仙', category: 'fantasy', tag: '幻想', summary: '东方暗黑玄幻国漫、废柴逆袭、宗门试炼与大招节奏' },
  { id: 'xihuan-manju', title: '西幻魔法', category: 'fantasy', tag: '幻想', summary: '剑与魔法、学院试炼、王国纷争与史诗奇幻视觉' },
  { id: 'xingji-manju', title: '星际机甲', category: 'fantasy', tag: '幻想', summary: '太空歌剧、机甲激战、星舰舰队与硬核科幻分镜' },
  { id: 'xitong-manju', title: '系统无限流', category: 'fantasy', tag: '幻想', summary: '副本通关、面板数值、规则博弈与高能反转' },
  { id: 'moshi-manju', title: '末日废土', category: 'fantasy', tag: '幻想', summary: '丧尸灾变、庇护所求生、资源争夺与冷峻末世质感' },
  { id: 'chuanyue-manju', title: '穿越重生', category: 'ancient', tag: '古代', summary: '现代思维降维打击、逆天改命与古今反差爽感' },
  { id: 'gongdou-manju', title: '宫斗', category: 'ancient', tag: '古代', summary: '深宫步步惊心、微表情暗战、华服礼制与权柄博弈' },
  { id: 'zhaidou-manju', title: '宅斗', category: 'ancient', tag: '古代', summary: '高门大院、嫡庶纷争、掌家算计与情绪张力' },
  { id: 'quanmou-manju', title: '权谋朝堂', category: 'ancient', tag: '古代', summary: '庙堂风云、棋局博弈、连环反杀与沉稳电影镜头' },
  { id: 'wuxia-manju', title: '武侠江湖', category: 'ancient', tag: '古代', summary: '快意恩仇、门派纷争、刀光剑影与写意动作分镜' },
  { id: 'zhongtian-manju', title: '种田经商', category: 'ancient', tag: '古代', summary: '发家致富、市井烟火、基建经营与治愈成长线' },
  { id: 'dushi-manju', title: '都市逆袭', category: 'modern', tag: '现代', summary: '底层翻盘、打脸逆袭、快节奏情绪钩子与爽点拉满' },
  { id: 'tianchong-manju', title: '总裁甜宠', category: 'modern', tag: '现代', summary: '豪门甜虐、暧昧拉扯、高甜名场面与精致光影' },
  { id: 'jiating-manju', title: '家庭伦理', category: 'modern', tag: '现代', summary: '代际冲突、婚姻危机、现实共鸣与强情绪对白' },
  { id: 'chongsheng-manju', title: '重生复仇', category: 'modern', tag: '现代', summary: '前世惨死今生归来、精准设局、手撕仇人爽剧节奏' },
  { id: 'shangzhan-manju', title: '职场商战', category: 'modern', tag: '现代', summary: '资本博弈、职场晋升、谈判交锋与都市精英氛围' },
  { id: 'niandai-manju', title: '年代文', category: 'modern', tag: '现代', summary: '七八九十年代怀旧质感、时代浪潮与小人物奋斗' },
  { id: 'yule-manju', title: '娱乐圈', category: 'modern', tag: '现代', summary: '选秀出道、塌房反转、名利场暗战与高光舞台' },
  { id: 'xiaoyuan-manju', title: '大学校园青春', category: 'modern', tag: '现代', summary: '青涩暗恋、社团群像、成长遗憾与清透日系/国漫光影' },
  { id: 'xuanyi-manju', title: '悬疑刑侦', category: 'genre', tag: '类型片', summary: '连环迷案、线索推理、冷峻审讯与悬疑惊悚运镜' },
  { id: 'minsu-manju', title: '民俗怪谈', category: 'genre', tag: '类型片', summary: '中式民俗诡事、禁忌规则、志怪氛围与暗色调视听' },
];

const BY_ID = new Map(MANJU_SKILLS.map(item => [item.id, item]));
const cache = new Map();

const stripFrontmatter = (markdown) => String(markdown || '').replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n*/, '').trim();

export const listManjuSkills = () => MANJU_SKILLS;

export const readManjuSkill = (id, baseDir = DEFAULT_DIR) => {
  const meta = BY_ID.get(String(id || '').trim());
  if (!meta) return null;
  const key = `${baseDir}::${meta.id}`;
  if (cache.has(key)) return cache.get(key);
  const file = join(baseDir, meta.id, 'SKILL.md');
  if (!existsSync(file)) return null;
  const raw = readFileSync(file, 'utf8');
  const content = stripFrontmatter(raw);
  const result = {
    ...meta,
    raw,
    content,
    chars: content.length,
    repoUrl: `${MANJU_REPO}/blob/main/skills/${meta.id}/SKILL.md`,
  };
  cache.set(key, result);
  return result;
};
