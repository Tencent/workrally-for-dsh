/** 随包创作技能：目录只给摘要，正文与参考资料由 DSH 的技能加载器按需读取。 */
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const PROVIDER = 'dsh-workrally-skills';
const BUNDLED_RANK = 600;
const SKILLS_ROOT = fileURLToPath(new URL('./skills/', import.meta.url)).replace(/\/$/, '');

const bodyOf = text => text.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, '').trim();

const readIndex = async (signal) => {
  const entries = JSON.parse(await readFile(`${SKILLS_ROOT}/index.json`, { encoding: 'utf8', signal }));
  if (!Array.isArray(entries)) throw new Error('技能索引格式不正确');
  return entries.filter(entry => entry && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(entry.name) && typeof entry.description === 'string');
};

/**
 * 在 apply 阶段同步注册提供方；目录读取放进 list，随包文件缺失只影响技能，不拖垮插件。
 * @param {object} ctx 已注入 skills 服务的 Cordis 上下文
 * @returns {() => void} 取消注册
 */
export const registerWorkrallySkills = (ctx) => {
  if (typeof ctx?.skills?.registerProvider !== 'function') return () => {};
  return ctx.skills.registerProvider(() => ({
    name: PROVIDER,
    async list(options) {
      const entries = await readIndex(options?.signal);
      return entries.map(entry => ({
        name: entry.name,
        description: entry.description,
        invocation: { modelInvocable: true, userInvocable: true },
        provider: PROVIDER,
        source: 'bundled',
        rank: BUNDLED_RANK,
        resourceBase: { kind: 'directory', path: `${SKILLS_ROOT}/${entry.name}` },
        locator: `${SKILLS_ROOT}/${entry.name}/SKILL.md`,
      }));
    },
    async get(candidate, options) {
      const { rank: _rank, locator, ...summary } = candidate;
      if (typeof locator !== 'string' || !locator.startsWith(`${SKILLS_ROOT}/`)) return undefined;
      try {
        return { ...summary, content: bodyOf(await readFile(locator, { encoding: 'utf8', signal: options?.signal })) };
      } catch (error) {
        if (error?.code === 'ENOENT') return undefined;
        throw error;
      }
    },
  }));
};
