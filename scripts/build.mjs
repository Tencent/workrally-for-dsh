#!/usr/bin/env node
/**
 * 构建 dsh-workrally：
 *   lib/*.js        宿主端（src 去掉 client 后原样拷贝）
 *   lib/skills/     随包创作技能（来源仓内 skills/ 快照，主流程技能拆成路由 + 分章）
 *   lib/client.js   Web 客户端，打成 DSH ModuleLoader 经典脚本，Less 编进同一文件
 * 只使用本目录 node_modules 里的 esbuild / less，缺依赖就明确报错，不去邻近目录借。
 *   --check  构建后在沙箱里加载 client.js，验证导出契约。
 */
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

import { buildSkills } from './skills.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'src');
const LIB = join(ROOT, 'lib');
const SKILLS_SOURCE = join(ROOT, 'skills');
const CLIENT_ID = 'dsh-workrally';
const HOST_PROVIDED = ['react', 'react/jsx-runtime', 'react-dom', /^@deepseek-ai\/dsh-client-/];

const require = createRequire(join(ROOT, 'package.json'));
const load = (name) => {
  try {
    return require(name);
  } catch {
    throw new Error(`缺少依赖 ${name}，请先在 ${ROOT} 执行 npm install`);
  }
};

/** 把 .less 编成 CSS 字符串模块：import css from './x.less'。 */
const lessPlugin = (less) => ({
  name: 'less-text',
  setup(build) {
    build.onLoad({ filter: /\.less$/ }, async ({ path }) => {
      const source = readFileSync(path, 'utf8');
      const result = await less.render(source, { filename: path, compress: true });
      return {
        contents: `export default ${JSON.stringify(result.css)};`,
        loader: 'js',
        watchFiles: [path, ...result.imports],
      };
    });
  },
});

export const buildClient = async (outfile = join(LIB, 'client.js')) => {
  const esbuild = load('esbuild');
  const less = load('less');
  await esbuild.build({
    entryPoints: [join(SRC, 'client/index.js')],
    outfile,
    bundle: true,
    format: 'cjs',
    platform: 'browser',
    target: 'es2022',
    jsx: 'transform',
    loader: { '.js': 'jsx' },
    external: ['react', 'react/jsx-runtime', 'react-dom', '@deepseek-ai/dsh-client-ui-*'],
    plugins: [lessPlugin(less)],
    legalComments: 'none',
    charset: 'utf8',
    minify: true,
    logLevel: 'warning',
    banner: {
      js: `window.__ModuleLoader__.load({id:${JSON.stringify(CLIENT_ID)},factory:function(require){var module={exports:{}};var exports=module.exports;`,
    },
    footer: { js: 'return module.exports;}});' },
  });
};

/** 在沙箱里按 DSH 的加载方式执行 client.js，确认导出 name / inject / apply。 */
export const checkClient = (file = join(LIB, 'client.js')) => {
  let loaded;
  const requires = [];
  const stub = new Proxy(() => stub, { get: (_, key) => (key === '__esModule' ? false : stub), apply: () => stub });
  const sandbox = {
    window: { __ModuleLoader__: { load: entry => { loaded = entry; } } },
    document: { head: { appendChild() {} }, createElement: () => ({ setAttribute() {}, appendChild() {}, style: {} }), getElementById: () => null, createTextNode: () => ({}) },
    console,
  };
  vm.runInNewContext(readFileSync(file, 'utf8'), sandbox, { filename: file });
  if (!loaded || loaded.id !== CLIENT_ID) throw new Error('client.js 没有按 ModuleLoader 约定注册');
  const exported = loaded.factory((id) => {
    requires.push(id);
    if (!HOST_PROVIDED.some(rule => (rule instanceof RegExp ? rule.test(id) : rule === id))) {
      throw new Error(`client.js 依赖了宿主未提供的模块：${id}`);
    }
    return id === 'react' ? load(id) : stub;
  });
  if (exported.name !== CLIENT_ID) throw new Error(`导出 name 应为 ${CLIENT_ID}，实际为 ${exported.name}`);
  if (!Array.isArray(exported.inject)) throw new Error('导出 inject 必须是数组');
  if (typeof exported.apply !== 'function') throw new Error('导出 apply 必须是函数');
  return { requires: [...new Set(requires)], inject: exported.inject };
};

export const build = async ({ check = false } = {}) => {
  rmSync(LIB, { recursive: true, force: true });
  mkdirSync(LIB, { recursive: true });
  cpSync(SRC, LIB, {
    recursive: true,
    filter: source => !/(^|\/)client(\/|$)/.test(source.slice(SRC.length)) && !source.endsWith('.less'),
  });
  const skills = buildSkills(SKILLS_SOURCE, join(LIB, 'skills'));
  const manjuSource = join(ROOT, 'assets', 'manju-skills');
  if (existsSync(manjuSource)) {
    cpSync(manjuSource, join(LIB, 'manju-skills'), { recursive: true });
  }
  const nvzhuangSource = join(ROOT, 'assets', 'nvzhuang');
  if (existsSync(nvzhuangSource)) {
    cpSync(nvzhuangSource, join(LIB, 'nvzhuang'), { recursive: true });
  }
  const openmotionSource = join(ROOT, 'assets', 'openmotion-skills');
  if (existsSync(openmotionSource)) {
    cpSync(openmotionSource, join(LIB, 'openmotion-skills'), { recursive: true });
  }
  await buildClient();
  const summary = check ? checkClient() : null;
  console.log(`✓ dsh-workrally 构建完成（${skills.length} 个技能）`);
  if (summary) console.log(`✓ client.js 契约通过，依赖：${summary.requires.join(', ') || '无'}`);
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  build({ check: process.argv.includes('--check') }).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
