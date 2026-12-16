#!/usr/bin/env node
/**
 * 本地预览工作台：假数据驱动真实组件。
 *   npm run preview            http://127.0.0.1:4173/?s=full|empty|missing&v=pane|page&open=0&tab=ideas&ideas=error
 * 主题用 <html data-theme="dark|light"> 切换，窗口宽度直接调浏览器视口。
 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(join(ROOT, 'package.json'));
const esbuild = require('esbuild');
const less = require('less');

const lessPlugin = {
  name: 'less-text',
  setup(build) {
    build.onLoad({ filter: /\.less$/ }, async ({ path }) => ({
      contents: `export default ${JSON.stringify((await less.render(readFileSync(path, 'utf8'), { filename: path })).css)};`,
      loader: 'js',
    }));
  },
};

const bundle = async () => {
  const result = await esbuild.build({
    entryPoints: [join(ROOT, 'scripts/preview/main.js')],
    bundle: true,
    write: false,
    outfile: 'main.js',
    format: 'iife',
    platform: 'browser',
    jsx: 'transform',
    loader: { '.js': 'jsx', '.css': 'local-css' },
    alias: { '@deepseek-ai/dsh-client-ui-primitives': join(ROOT, 'scripts/preview/primitives.js') },
    plugins: [lessPlugin],
    logLevel: 'error',
    define: { 'process.env.NODE_ENV': '"development"' },
  });
  return result.outputFiles;
};

const port = Number(process.env.PORT || 4173);
createServer(async (req, res) => {
  const path = new URL(req.url, 'http://x').pathname;
  try {
    if (path === '/workrally/assets/play') {
      const file = readFileSync(join(ROOT, 'scripts/preview/sample.mp4'));
      res.writeHead(200, { 'content-type': 'video/mp4', 'content-length': file.length, 'accept-ranges': 'bytes' });
      res.end(file);
      return;
    }
    if (path === '/main.js') {
      const files = await bundle();
      res.writeHead(200, { 'content-type': 'text/javascript; charset=utf-8' });
      res.end(files.find(file => file.path.endsWith('.js')).text);
    } else if (path === '/main.css') {
      const files = await bundle();
      res.writeHead(200, { 'content-type': 'text/css; charset=utf-8' });
      res.end(files.find(file => file.path.endsWith('.css'))?.text || '');
    } else {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end(readFileSync(join(ROOT, 'scripts/preview/index.html'), 'utf8').replace('</head>', '<link rel="stylesheet" href="/main.css"></head>'));
    }
  } catch (error) {
    res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' });
    res.end(String(error?.message || error));
  }
}).listen(port, '127.0.0.1', () => console.log(`预览：http://127.0.0.1:${port}/?s=full`));
