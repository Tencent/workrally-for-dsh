#!/usr/bin/env node
/**
 * 发布前检查，由 prepublishOnly 在构建和测试之后执行，任何一项不通过都会拦下 npm publish。
 *   1. 校验发布白名单、第三方许可文件，并排除未获授权的内容
 *   2. exports / main 指向的文件都在清单里
 *   3. 随包技能与仓内 skills/ 快照一一对应
 *   4. 产物里没有本机路径、令牌、私钥
 *   5. 版本号是合法 semver，且 npmjs 上还没有这个版本
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ENGLISH_DRAMA_FALLBACK, ENGLISH_DRAMA_REFERENCE } from './skills.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SKILLS_SOURCE = join(ROOT, 'skills');
const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
const registry = pkg.publishConfig?.registry;

const ALLOWED = [/^package\.json$/, /^README(?:\.[A-Za-z-]+)?\.md$/, /^LICENSE$/, /^THIRD_PARTY_NOTICES\.md$/, /^cordis\.patch\.yml$/, /^lib\//, /^types\//];
const REQUIRED = [
  'package.json', 'README.md', 'LICENSE', 'THIRD_PARTY_NOTICES.md', 'cordis.patch.yml',
  'lib/index.js', 'lib/client.js', 'lib/skills/index.json',
  'types/index.d.ts',
  'lib/manju-skills/LICENSE', 'lib/nvzhuang/LICENSE', 'lib/openmotion-skills/LICENSE',
  'lib/skills/short-drama-script-authoring/references/source/LICENSE',
  `lib/skills/${ENGLISH_DRAMA_REFERENCE}`,
];
const EXCLUDED = [
  /^lib\/easy-writing-skills\//,
  /^lib\/skills\/agency-ad-preproduction\/references\/(?:source\/|source-manifest\.json$)/,
  /(?:^|\/)_user_meta\.json(?:\.txt)?$/,
];
const PRIVATE_CONTENT = [
  [/\b(?:[\w-]+\.)*woa\.com\b/i, '内网域名'],
  [/\/Users\/(?!\.{3}\/)[^/\s'"`]+\//, '本机用户目录'],
  [/tai_pat_[A-Za-z0-9]/, '太湖令牌'],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, '私钥'],
  [/"(?:access|refresh)Token"\s*:\s*"[^"]{8,}"/, '登录令牌'],
];
const TEXT = /\.(?:js|mjs|json|md|ya?ml|txt|py|sh)$/;

const failures = [];
const fail = message => failures.push(message);

const packed = JSON.parse(execFileSync('npm', ['pack', '--dry-run', '--json', '--ignore-scripts'], { cwd: ROOT, encoding: 'utf8' }))[0];
const files = packed.files.map(file => file.path);

for (const file of files) {
  if (!ALLOWED.some(rule => rule.test(file)) || EXCLUDED.some(rule => rule.test(file))) fail(`发布清单里不应出现：${file}`);
  if (file.endsWith('.map')) fail(`发布清单里不应有 sourcemap：${file}`);
}
for (const file of REQUIRED) if (!files.includes(file)) fail(`发布清单缺少：${file}`);
const englishDramaFallback = `lib/skills/${ENGLISH_DRAMA_REFERENCE}`;
if (files.includes(englishDramaFallback) && readFileSync(join(ROOT, englishDramaFallback), 'utf8') !== ENGLISH_DRAMA_FALLBACK) {
  fail('英文短剧参考必须是自研替代说明，不可随包分发上游副本');
}

/** `exports` 条目可能是字符串或条件映射对象；全部展平成相对路径集合。 */
const flattenExports = (value) => {
  if (typeof value === 'string') return [value];
  if (value && typeof value === 'object') return Object.values(value).flatMap(flattenExports);
  return [];
};
const targets = [pkg.main, ...flattenExports(pkg.exports)].map(target => target.replace(/^\.\//, ''));
for (const target of new Set(targets)) if (!files.includes(target)) fail(`exports 指向的文件不在清单里：${target}`);

const sourceSkills = readdirSync(SKILLS_SOURCE).filter(name => existsSync(join(SKILLS_SOURCE, name, 'SKILL.md'))).sort();
const packedSkills = JSON.parse(readFileSync(join(ROOT, 'lib/skills/index.json'), 'utf8')).map(skill => skill.name).sort();
if (sourceSkills.join() !== packedSkills.join()) fail(`随包技能与 skills/ 快照不一致：源 ${sourceSkills.join(', ')}；包 ${packedSkills.join(', ')}`);

for (const file of files.filter(name => TEXT.test(name))) {
  const text = readFileSync(join(ROOT, file), 'utf8');
  for (const [pattern, label] of PRIVATE_CONTENT) if (pattern.test(text)) fail(`${file} 含有${label}`);
}

if (!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(pkg.version)) fail(`版本号不是合法 semver：${pkg.version}`);
if (!registry) fail('package.json 缺少 publishConfig.registry');
if (registry && !process.argv.includes('--offline')) {
  try {
    const published = execFileSync('npm', ['view', `${pkg.name}@${pkg.version}`, 'version', '--registry', registry], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
    if (published) fail(`${pkg.name}@${pkg.version} 已经发布过，请先升版本`);
  } catch (error) {
    if (!/E404|404/.test(String(error.stderr))) fail(`查询 ${registry} 失败：${String(error.stderr).trim().split('\n')[0]}`);
  }
}

if (failures.length) {
  console.error(`✗ 发布前检查未通过（${failures.length} 项）：`);
  for (const message of failures) console.error(`  - ${message}`);
  process.exitCode = 1;
} else {
  console.log(`✓ 发布前检查通过：${pkg.name}@${pkg.version}，${files.length} 个文件，${Math.round(packed.size / 1024)} KB`);
}
