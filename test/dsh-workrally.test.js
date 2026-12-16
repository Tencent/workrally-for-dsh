import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, utimesSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import { assetsForTask, configureGalleryFiles, configureGalleryStore, downloadGalleryMedia, listGallery, listLineage, loadGallery, pickAssetDownloadUrl, reloadGalleryIfChanged, resetGallery } from '../lib/gallery.js';
import { registerWorkrallySkills } from '../lib/skills.js';
import { getStudio, listTasks, loadDesk, observeToolResult, refreshTasks, resetDesk, stopDesk } from '../lib/desk.js';
import { buildMcpHeaders, createAccount, extractRemoteCallbackUrl, hasHostDesktop, MCP_USER_AGENT, normalizeCallbackPort, normalizeCallbackUrl, normalizeOpenMode, withUserAgent } from '../lib/account.js';
import { createStudioHandler, isAllowedGalleryMediaUrl } from '../lib/index.js';
import { listInspiration, parseInspiration, resetInspiration } from '../lib/inspiration.js';
import { configureAssetFetcher, configureMcp, downloadAssetFile, normalizeCanvasAssets, parseCreatedCanvas, promptForAsset, resolveAssetPlaybackUrl } from '../lib/mcp.js';
import { parseCollections, listCollections, resetCollections } from '../lib/plaza.js';

test('模板合集：移除代码搓片，保留其他合集及其模板', () => {
  const items = [{ title: '示例模板', template_id: 'sample' }];
  const rows = [
    { id: '3zsszfod4t', title: 'Code to Video', items },
    { id: 'renamed-id', title: '代码搓片', items: JSON.stringify(items) },
    { id: '5119ng2kh2', title: 'BGM 精选', items },
    { id: 'r829gm00ps', title: '艺术风格', items },
  ];
  const visible = parseCollections(rows);
  assert.deepEqual(visible.map(row => row.id), ['5119ng2kh2', 'r829gm00ps']);
  assert.ok(visible.every(row => row.count === 1 && row.items[0].id === 'sample'));
});

const CDN = 'https://cdn.workrally.qq.com';
const exec = (name, args, sessionId = 'session-a') => ({ name, arguments: args, agent: { session: { id: sessionId } } });
const ok = structuredContent => ({ isError: false, value: { content: [], structuredContent }, content: [] });
const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);

const freshStores = () => {
  const root = mkdtempSync(join(tmpdir(), 'wr-host-'));
  configureMcp({});
  configureGalleryStore(join(root, 'gallery.json'));
  resetGallery();
  configureGalleryFiles(null, null);
  resetDesk();
  loadDesk(join(root, 'tasks.json'));
  return root;
};

const fakeRes = () => ({
  status: 0,
  headers: {},
  body: Buffer.alloc(0),
  headersSent: false,
  writeHead(status, headers) { this.status = status; this.headers = headers; this.headersSent = true; },
  end(body) { this.body = Buffer.from(body || ''); },
  json() { return JSON.parse(this.body.toString('utf8')); },
});

const request = async (ctx, method, path, body, headers = {}) => {
  const res = fakeRes();
  const req = {
    method,
    url: path,
    headers: { 'content-type': 'application/json', ...headers },
    destroy() {},
    on(event, fn) {
      if (event === 'data' && body !== undefined) fn(Buffer.from(JSON.stringify(body)));
      if (event === 'end') queueMicrotask(fn);
    },
  };
  await createStudioHandler(ctx)(req, res);
  return res;
};

const admittedCtx = extra => ({ connection: { admit: () => ({ peer: {} }) }, ...extra });

test('随包技能：目录给摘要、正文按需读取，主流程技能已拆成路由加分章', async () => {
  const providers = [];
  registerWorkrallySkills({ skills: { registerProvider: (create) => { providers.push(create({})); return () => {}; } } });
  const provider = providers[0];
  assert.match(provider.name, /^[a-z]+(?:-[a-z]+)*$/);
  assert.notEqual(provider.name, 'runtime');
  const candidates = await provider.list({});
  const names = candidates.map(candidate => candidate.name);
  assert.ok(names.includes('workrally-brand-film-pipeline') && names.includes('workrally-asset-qc'));
  assert.ok(candidates.every(candidate => candidate.provider === provider.name && candidate.source === 'bundled'));
  const pipeline = candidates.find(candidate => candidate.name === 'workrally-brand-film-pipeline');
  const definition = await provider.get(pipeline, {});
  assert.ok(definition.content.length < 20000, '路由正文应保持精简');
  assert.match(definition.content, /references\/sections\/0g\.md/);
  assert.doesNotMatch(definition.content, /^---/);
  const section = readFileSync(join(pipeline.resourceBase.path, 'references/sections/0g.md'), 'utf8');
  assert.match(section, /^## 0G\./);
  assert.equal(await provider.get({ ...pipeline, locator: '/etc/passwd' }, {}), undefined);
});

test('随包技能：已删除不存在的 artboard_id 参数，COS 上传不再带 Content-Type', () => {
  const dir = join(import.meta.dirname, '../lib/skills');
  const pipeline = readFileSync(join(dir, 'workrally-brand-film-pipeline/references/sections/step-4.md'), 'utf8');
  assert.doesNotMatch(pipeline, /artboard_id=/);
  const script = readFileSync(join(dir, 'workrally-ref-image-cos-upload/scripts/cos_put.py'), 'utf8');
  assert.doesNotMatch(script, /f"Content-Type: \{content_type\}"/);
});

test('随包英文短剧：保持索引和旧链接，仅随包分发自研替代说明', () => {
  const bundled = join(import.meta.dirname, '../lib/skills');
  const relative = 'short-drama-script-authoring/references/source/references/formats/english-short-drama.md';
  const reference = readFileSync(join(bundled, relative), 'utf8');
  assert.match(reference, /^# English short drama — WorkRally fallback\n/);
  assert.match(reference, /Do not fetch the excluded reference/);
  assert.notEqual(reference, readFileSync(join(import.meta.dirname, '../skills', relative), 'utf8'));
  const index = JSON.parse(readFileSync(join(bundled, 'index.json'), 'utf8'));
  assert.ok(index.some(item => item.name === 'short-drama-script-authoring'));
});

test('原生提交被动入账：保存多个任务编号和完整参考，不靠提示词里的网址', () => {
  freshStores();
  observeToolResult(exec('mcp__workrally1__canvas_generate_image', {
    prompt: '橘猫 https://example.com/ignored.png',
    model: 'img-a',
    reference_asset_ids: ['asset-1', 'asset-2'],
    reference_urls: [`${CDN}/ref-a.png`, `${CDN}/ref-b.png`],
  }), ok({ task_ids: ['t1', 't2'] }));
  const tasks = listTasks('session-a');
  assert.deepEqual(tasks.map(task => task.taskId).sort(), ['t1', 't2']);
  assert.equal(tasks[0].status, 'submitted');
  assert.equal(tasks[0].prompt.startsWith('橘猫'), true);
  assert.equal(tasks[0].model, 'img-a');
  assert.equal(listTasks('session-b').length, 0);
  observeToolResult(exec('mcp__workrally1__canvas_generate_image', { prompt: '橘猫', model: 'img-a' }), ok({ task_ids: ['t1'] }));
  assert.equal(listTasks('session-a').length, 2);
});

test('查询结果关联原提交记录并产出成果，成果继承提示词、参考和参数', () => {
  freshStores();
  observeToolResult(exec('mcp__workrally__canvas_generate_video', {
    prompt: '猫跑起来',
    model: 'vid-a',
    first_frame_url: `${CDN}/cat.png`,
    duration: 5,
  }), ok({ task_ids: ['v1'] }));
  observeToolResult(exec('mcp__workrally__canvas_get_task', { task_id: 'v1' }), ok({
    task_id: 'v1',
    status: 'running',
    progress: 40,
  }));
  assert.equal(listTasks('session-a')[0].status, 'running');
  assert.equal(listTasks('session-a')[0].progress, 40);
  observeToolResult(exec('mcp__workrally__canvas_get_task', { task_id: 'v1' }), ok({
    task_id: 'v1',
    state: 4,
    assets: [{ type: 'video', asset_id: 'asset-v', url: `${CDN}/cat.mp4` }],
  }));
  const [task] = listTasks('session-a');
  assert.equal(task.status, 'success');
  assert.equal(task.progress, 100);
  assert.equal(task.assets[0].assetId, 'asset-v');
  const [item] = listGallery('session-a');
  assert.equal(item.taskId, 'v1');
  assert.equal(item.prompt, '猫跑起来');
  assert.equal(item.model, 'vid-a');
  assert.deepEqual(item.sources, [`${CDN}/cat.png`]);
  assert.equal(item.params.duration, 5);
  assert.equal(listGallery('session-b').length, 0);
});

test('只观察明确命名空间；bash、错误结果、仅文本业务错误都不入账', () => {
  freshStores();
  const asset = { assets: [{ type: 'image', url: `${CDN}/x.png` }], task_ids: ['x'] };
  observeToolResult(exec('bash', { command: 'gen' }), { isError: false, content: [{ type: 'text', text: JSON.stringify(asset) }] });
  observeToolResult(exec('mcp__other__canvas_generate_image', { prompt: 'a' }), ok(asset));
  observeToolResult(exec('mcp__workrally__asset_search', { q: 'a' }), ok(asset));
  observeToolResult(exec('mcp__workrally__canvas_generate_image', { prompt: 'a' }), {
    isError: true,
    error: { message: '失败' },
    content: [{ type: 'text', text: JSON.stringify(asset) }],
  });
  observeToolResult(exec('mcp__workrally__canvas_generate_image', { prompt: 'a' }), {
    isError: false,
    value: { content: [{ type: 'text', text: `❌ 积分不足 ${JSON.stringify(asset)}` }] },
  });
  assert.equal(listTasks('session-a').length, 0);
  assert.equal(listGallery('session-a').length, 0);
});

test('文本里的结构化 JSON 可入账，普通网址不会被当成成果', () => {
  freshStores();
  observeToolResult(exec('mcp__workrally__canvas_generate_image', { prompt: '猫' }), {
    isError: false,
    value: { content: [{ type: 'text', text: JSON.stringify({ task_id: 'j1', assets: [{ type: 'image', url: `${CDN}/j.png` }] }) }] },
  });
  observeToolResult(exec('mcp__workrally__canvas_show_image', {}), {
    isError: false,
    value: { content: [{ type: 'text', text: `see ${CDN}/loose.png` }] },
  });
  assert.deepEqual(listGallery('session-a').map(item => item.url), [`${CDN}/j.png`]);
  assert.equal(listTasks('session-a')[0].status, 'success');
});

test('任务写盘后重启仍保留运行中的任务，不会直接判失败', () => {
  const root = freshStores();
  observeToolResult(exec('mcp__workrally__canvas_generate_image', { prompt: '猫', model: 'img-a' }), ok({ task_ids: ['r1'] }));
  observeToolResult(exec('mcp__workrally__canvas_get_task', { task_id: 'r1' }), ok({ task_id: 'r1', status: 'running', progress: 10 }));
  const saved = JSON.parse(readFileSync(join(root, 'tasks.json'), 'utf8'));
  assert.equal(saved.version, 1);
  resetDesk();
  loadDesk(join(root, 'tasks.json'));
  const [task] = listTasks('session-a');
  assert.equal(task.taskId, 'r1');
  assert.equal(task.status, 'running');
  assert.equal(task.prompt, '猫');
});

test('未来版本的任务清单不会被覆盖', () => {
  const root = freshStores();
  const file = join(root, 'future.json');
  writeFileSync(file, JSON.stringify({ version: 9, tasks: [] }));
  assert.throws(() => loadDesk(file));
  observeToolResult(exec('mcp__workrally__canvas_generate_image', { prompt: '猫' }), ok({ task_ids: ['f1'] }));
  assert.equal(JSON.parse(readFileSync(file, 'utf8')).version, 9);
});

test('旧画廊只读迁移：原文件不被改写，旧会话成果仍可见', () => {
  const root = freshStores();
  const legacy = join(root, 'workrally-gallery.json');
  const text = JSON.stringify([{ id: 'old', url: `${CDN}/old.png`, mediaType: 'image', prompt: '旧图', toolName: 'x', at: '2026-01-01T00:00:00.000Z', sessionId: 'session-old' }]);
  writeFileSync(legacy, text);
  loadGallery(join(root, 'gallery-v2.json'), legacy);
  assert.equal(listGallery('session-old')[0].prompt, '旧图');
  observeToolResult(exec('mcp__workrally__canvas_generate_image', { prompt: '新' }, 'session-old'), ok({ task_id: 'n1', assets: [{ type: 'image', url: `${CDN}/new.png` }] }));
  assert.equal(readFileSync(legacy, 'utf8'), text);
  assert.equal(JSON.parse(readFileSync(join(root, 'gallery-v2.json'), 'utf8')).version, 2);
});

test('片库清单被外部写入后热加载，不重启也能看到新成果', () => {
  const root = freshStores();
  const file = join(root, 'gallery-v2.json');
  loadGallery(file);
  assert.equal(listGallery('session-ext').length, 0);
  writeFileSync(file, JSON.stringify({ version: 2, items: [
    { id: 'ext-1', url: `${CDN}/ext.png`, mediaType: 'image', sessionId: 'session-ext', at: '2026-11-12T00:00:00.000Z' },
    { id: 'ext-2', url: `${CDN}/ext.mp4`, mediaType: 'video', sessionId: 'session-ext', at: '2026-11-12T00:00:01.000Z' },
  ] }));
  const later = new Date(Date.now() + 2000);
  utimesSync(file, later, later);
  assert.equal(reloadGalleryIfChanged(), true);
  assert.deepEqual(listGallery('session-ext').map(item => item.mediaType), ['image', 'video']);
  writeFileSync(file, '{broken');
  const broken = new Date(Date.now() + 4000);
  utimesSync(file, broken, broken);
  assert.equal(reloadGalleryIfChanged(), false);
  assert.equal(listGallery('session-ext').length, 2);
});

test('同一素材的提交与查询回执只记一条，提示词与 taskId 不被覆盖', () => {
  freshStores();
  const payload = { task_ids: ['t1'], task_id: 't1', assets: [{ type: 'image', asset_id: 'A', url: `${CDN}/a.png`, title: '猫.png' }] };
  observeToolResult(exec('mcp__workrally__canvas_generate_image', { prompt: '猫', model: 'img-a' }), ok(payload));
  observeToolResult(exec('mcp__workrally__canvas_get_task', { task_id: 't1' }), ok({ task_ids: ['t1'], assets: [{ type: 'image', asset_id: 'A', url: `${CDN}/a.png`, title: '猫.png' }] }));
  const rows = listGallery('session-a').filter(item => item.assetId === 'A');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].prompt, '猫');
  assert.equal(rows[0].taskId, 't1');
});

test('引用关系只认明确的参考字段，多参考完整保存', () => {
  freshStores();
  observeToolResult(exec('mcp__workrally__canvas_generate_image', { prompt: '猫' }), ok({ task_id: 'a', assets: [{ type: 'image', asset_id: 'A', url: `${CDN}/a.png` }] }));
  observeToolResult(exec('mcp__workrally__canvas_generate_video', { prompt: '跑', reference_asset_ids: ['A', 'Z'] }), ok({ task_id: 'b', assets: [{ type: 'video', asset_id: 'B', url: `${CDN}/b.mp4` }] }));
  observeToolResult(exec('mcp__workrally__canvas_generate_image', { prompt: `参考 ${CDN}/a.png` }), ok({ task_id: 'c', assets: [{ type: 'image', asset_id: 'C', url: `${CDN}/c.png` }] }));
  const chains = listLineage('session-a').sessions[0].chains;
  assert.equal(chains.some(chain => chain.map(node => node.assetId).join() === 'A,B'), true);
  assert.equal(chains.some(chain => chain.some(node => node.assetId === 'C') && chain.length > 1), false);
  assert.deepEqual(listGallery('session-a').find(item => item.assetId === 'B').sources, ['A', 'Z']);
});

test('用户刷新只读取已记录任务，不提交任何生成', async () => {
  freshStores();
  observeToolResult(exec('mcp__workrally__canvas_generate_image', { prompt: '猫', model: 'img-a' }), ok({ task_ids: ['p1', 'p2'] }));
  const executed = [];
  const ctx = {
    agents: { get: () => undefined },
    tools: {
      definitions: async () => [{ name: 'mcp__workrally__canvas_get_task' }, { name: 'mcp__workrally__canvas_generate_image' }],
      execute: async ({ calls }) => {
        executed.push(calls[0]);
        const args = JSON.parse(calls[0].arguments);
        const done = args.task_id === 'p1';
        return { results: [{ callId: calls[0].id, result: ok(done
          ? { task_id: 'p1', status: 'success', assets: [{ type: 'image', url: `${CDN}/p1.png` }] }
          : { task_id: 'p2', status: 'running', progress: 55 }) }] };
      },
    },
  };
  await refreshTasks(ctx, 'session-a');
  assert.deepEqual(executed.map(call => call.name), ['mcp__workrally__canvas_get_task', 'mcp__workrally__canvas_get_task']);
  assert.equal(executed.every(call => Object.keys(JSON.parse(call.arguments)).join() === 'task_id'), true);
  const byId = Object.fromEntries(listTasks('session-a').map(task => [task.taskId, task]));
  assert.equal(byId.p1.status, 'success');
  assert.equal(byId.p1.assets.length, 1);
  assert.equal(byId.p2.status, 'running');
  assert.equal(byId.p2.progress, 55);
  assert.equal(listGallery('session-a')[0].prompt, '猫');
});

test('刷新失败保留真实错误，运行中的任务不会被判失败', async () => {
  freshStores();
  observeToolResult(exec('mcp__workrally__canvas_generate_image', { prompt: '猫' }), ok({ task_ids: ['e1'] }));
  const ctx = { tools: { definitions: async () => [] } };
  await refreshTasks(ctx, 'session-a');
  assert.match(listTasks('session-a')[0].refreshError, /没有可用的 WorkRally 工具/);
  assert.equal(listTasks('session-a')[0].status, 'submitted');
  const textError = { tools: {
    definitions: async () => [{ name: 'mcp__workrally__canvas_get_task' }],
    execute: async ({ calls }) => ({ results: [{ callId: calls[0].id, result: { isError: false, value: { content: [{ type: 'text', text: '❌ 任务不存在' }] } } }] }),
  } };
  await refreshTasks(textError, 'session-a');
  assert.match(listTasks('session-a')[0].refreshError, /任务不存在/);
  assert.equal(listTasks('session-a')[0].status, 'submitted');
});

test('卸载会取消进行中的刷新', async () => {
  freshStores();
  observeToolResult(exec('mcp__workrally__canvas_generate_image', { prompt: '猫' }), ok({ task_ids: ['s1'] }));
  const ctx = { tools: {
    definitions: async () => [{ name: 'mcp__workrally__canvas_get_task' }],
    execute: ({ signal }) => new Promise((_resolve, reject) => {
      signal.addEventListener('abort', () => reject(new Error('aborted')), { once: true });
    }),
  } };
  const pending = refreshTasks(ctx, 'session-a');
  await new Promise(resolve => setTimeout(resolve, 10));
  stopDesk();
  await pending;
  assert.equal(listTasks('session-a')[0].status, 'submitted');
});

test('studio 接口：先过宿主准入，GET 不发远端请求，session 为空不返回成果', async () => {
  freshStores();
  observeToolResult(exec('mcp__workrally__canvas_generate_image', { prompt: '猫' }), ok({ task_id: 'g1', assets: [{ type: 'image', url: `${CDN}/g.png` }] }));
  let calls = 0;
  const ctx = admittedCtx({
    account: { status: () => ({ status: 'connected', message: '已连接 WorkRally。' }) },
    sessions: { get: async id => ({ title: `标题 ${id}` }) },
    tools: { definitions: async () => { calls += 1; return [{ name: 'mcp__workrally__canvas_get_task' }]; }, execute: async () => { throw new Error('GET 不应执行工具'); } },
  });
  const denied = await request({ connection: { admit: () => ({ rejection: 403 }) } }, 'GET', '/workrally/studio?session=session-a');
  assert.equal(denied.status, 403);
  const missing = await request({}, 'GET', '/workrally/studio?session=session-a');
  assert.equal(missing.status, 503);
  const res = await request(ctx, 'GET', '/workrally/studio?session=session-a');
  assert.equal(res.status, 200);
  const data = res.json();
  assert.equal(data.items.length, 1);
  assert.equal(data.tasks[0].status, 'success');
  assert.equal(data.tasks[0].assets[0].url, `${CDN}/g.png`);
  assert.deepEqual(data.connection, { status: 'connected', serverNames: ['workrally'], toolCount: 1, message: '已连接 WorkRally。' });
  assert.deepEqual(data.sessions, [{ id: 'session-a', title: '标题 session-a' }]);
  const empty = (await request(ctx, 'GET', '/workrally/studio')).json();
  assert.deepEqual([empty.items, empty.tasks], [[], []]);
  assert.equal((await request(ctx, 'GET', '/workrally/studio?session=bad%20id')).status, 400);
  assert.equal(calls >= 2, true);
});

test('DSH 0.3：宿主拒绝或未返回 peer 时不调用业务接口', async () => {
  let logins = 0;
  for (const [result, status] of [
    [{ rejection: 401 }, 401],
    [{ rejection: 403 }, 403],
    [{ rejection: 503 }, 503],
    [undefined, 503],
    [{}, 503],
  ]) {
    const ctx = {
      connection: { admit: () => result },
      account: { login() { logins += 1; } },
    };
    const res = await request(ctx, 'POST', '/workrally/account/login', {});
    assert.equal(res.status, status);
  }
  assert.equal(logins, 0);
  const missing = await request({ account: { login() { logins += 1; } } }, 'POST', '/workrally/account/login', {});
  assert.equal(missing.status, 503);
  assert.equal(logins, 0);
});

test('DSH 0.3：admit 放行后通过 getAll 发现工具、刷新任务并反映断连', async () => {
  freshStores();
  observeToolResult(exec('mcp__workrally__canvas_generate_image', { prompt: '猫' }), ok({ task_ids: ['rc1'] }));
  const name = 'mcp__workrally__canvas_get_task';
  const ctx = {
    connection: {
      admit({ headers }) {
        assert.equal(headers['content-type'], 'application/json');
        return { peer: {} };
      },
    },
    tools: {
      entries: [{ name }, { name: 'mcp__other__canvas_get_task' }],
      getAll() { return this.entries; },
      execute({ calls }) {
        assert.deepEqual(calls.map(call => call.name), [name]);
        return { results: [{ callId: calls[0].id, result: ok({ task_id: 'rc1', status: 'queued' }) }] };
      },
    },
  };
  const res = await request(ctx, 'POST', '/workrally/studio/refresh', { sessionId: 'session-a' });
  assert.equal(res.status, 200);
  assert.equal(res.json().tasks[0].status, 'queued');
  assert.equal(res.json().connection.toolCount, 1);
  ctx.tools.entries = [];
  assert.equal((await request(ctx, 'GET', '/workrally/studio')).json().connection.toolCount, 0);
});

test('refresh 接口只接受 JSON 与合法会话，并返回同一快照', async () => {
  freshStores();
  observeToolResult(exec('mcp__workrally__canvas_generate_image', { prompt: '猫' }), ok({ task_ids: ['h1'] }));
  const ctx = admittedCtx({
    tools: {
      definitions: async () => [{ name: 'mcp__workrally__canvas_get_task' }],
      execute: async ({ calls }) => ({ results: [{ callId: calls[0].id, result: ok({ task_id: 'h1', status: 'queued' }) }] }),
    },
  });
  assert.equal((await request(ctx, 'POST', '/workrally/studio/refresh', {}, { 'content-type': 'text/plain' })).status, 415);
  assert.equal((await request(ctx, 'POST', '/workrally/studio/refresh', {})).status, 400);
  const res = await request(ctx, 'POST', '/workrally/studio/refresh', { sessionId: 'session-a' });
  assert.equal(res.status, 200);
  assert.deepEqual(Object.keys(res.json()).sort(), ['connection', 'items', 'sessions', 'tasks']);
  assert.equal(res.json().tasks[0].status, 'queued');
});

test('刷新全部：宿主先过准入并清掉模板缓存，随后重新读取', async () => {
  freshStores();
  resetCollections();
  let reads = 0;
  const fetchImpl = async () => {
    reads += 1;
    return { ok: true, status: 200, json: async () => ({ code: 200, data: [{ id: 'c1', title: '合集', items: '[]' }] }) };
  };
  await listCollections(fetchImpl);
  await listCollections(fetchImpl);
  assert.equal(reads, 1, '缓存期内不重复请求远端');
  const denied = await request({ connection: { admit: () => ({ rejection: 403 }) } }, 'POST', '/workrally/refresh', {});
  assert.equal(denied.status, 403);
  const res = await request(admittedCtx({}), 'POST', '/workrally/refresh', {});
  assert.equal(res.status, 200);
  assert.equal(res.json().ok, true);
  await listCollections(fetchImpl);
  assert.equal(reads, 2, '刷新接口清缓存后必须重新读取远端');
  resetCollections();
});

test('画布媒资只收录创作素材，封面用海报，并记下所属画布', () => {
  const parsed = normalizeCanvasAssets([{
    page_info: { page: 1, total: 3 },
    assets: [
      { id: 'a1', type: 'image', title: '舞台', created_at: '2026-11-14T09:10:11Z', prompt: ' 雨夜街道 ', asset_details: { url: 'https://workrally.qq.com/s/abc', material_canvas_project: 'canvas-1', width: '1024', height: '704', size: '193088' } },
      { id: 'v1', type: 'video', title: '成片', asset_details: { url: 'https://workrally.qq.com/s/vid', poster: 'https://zenvideo-pro.gtimg.com/p.jpg', material_canvas_project: 'canvas-1' } },
      { id: '', type: 'image', title: '空' },
    ],
  }]);
  assert.equal(parsed.total, 3);
  assert.equal(parsed.assets.length, 2);
  assert.equal(parsed.assets[0].canvasId, 'canvas-1');
  assert.equal(parsed.assets[0].src, 'https://workrally.qq.com/s/abc');
  assert.equal(parsed.assets[0].width, 1024);
  assert.equal(parsed.assets[0].height, 704);
  assert.equal(parsed.assets[0].bytes, 193088);
  assert.equal(parsed.assets[0].prompt, '雨夜街道');
  assert.equal(promptForAsset({
    nodes: [
      { data: { asset: { id: 'other' }, params: { prompt: '别的' } } },
      { data: { asset: { id: 'a1' }, params: { prompt: '舞台全貌' } } },
    ],
  }, 'a1'), '舞台全貌');
  assert.equal(promptForAsset({
    nodes: [
      { data: { asset: { id: 'a1' }, task: { taskId: 'task-1' }, params: { model: 'x' } } },
      { data: { task: { taskId: 'task-1' }, params: { positive_prompt: '同一任务的提示词' } } },
    ],
  }, 'a1'), '同一任务的提示词');
  assert.equal(parsed.assets[1].src, 'https://zenvideo-pro.gtimg.com/p.jpg');
});

test('媒资接口只查画布渠道，并按画布编号过滤', async () => {
  freshStores();
  const calls = [];
  const ctx = admittedCtx({
    tools: {
      definitions: async () => [{ name: 'mcp__workrally__asset_search' }],
      execute: async ({ calls: batch }) => {
        calls.push(JSON.parse(batch[0].arguments));
        return {
          results: [{
            callId: batch[0].id,
            result: ok({
              assets: [{ id: 'a1', type: 'image', title: '图', asset_details: { url: 'https://workrally.qq.com/s/a', material_canvas_project: 'cv1' } }],
              page_info: { page: 2, total: 9 },
            }),
          }],
        };
      },
    },
  });
  const res = await request(ctx, 'GET', '/workrally/assets?page=2&type=image&canvas=cv1&q=%E8%88%9E%E5%8F%B0');
  assert.equal(res.status, 200);
  assert.deepEqual(calls[0].channel, ['toolbox_canvas']);
  assert.deepEqual(calls[0].artifact_type, [0]);
  assert.deepEqual(calls[0].material_type, ['image']);
  assert.deepEqual(calls[0].canvas_project_id, ['cv1']);
  assert.equal(calls[0].page, 2);
  assert.equal(calls[0].keyword, '舞台');
  assert.equal(res.json().assets[0].canvasId, 'cv1');
  assert.equal(res.json().total, 9);
  const ignored = await request(ctx, 'GET', '/workrally/assets?type=html&canvas=../x');
  assert.equal(ignored.status, 200);
  assert.equal(calls[1].material_type, undefined);
  assert.equal(calls[1].canvas_project_id, undefined);
});

test('媒资下载按素材 ID 取文件，拒绝跳到站外', async () => {
  freshStores();
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0, 0]);
  configureAssetFetcher(async (url) => {
    if (String(url).endsWith('/s/file')) return new Response(null, { status: 302, headers: { location: 'https://zenvideo-pro.gtimg.com/a.jpg' } });
    if (String(url).includes('zenvideo-pro.gtimg.com')) return new Response(jpeg, { status: 200, headers: { 'content-type': 'image/jpeg' } });
    return new Response('<html>', { status: 200, headers: { 'content-type': 'text/html' } });
  });
  const ctx = admittedCtx({
    tools: {
      definitions: async () => [{ name: 'mcp__workrally__asset_detail' }],
      execute: async ({ calls }) => {
        assert.deepEqual(JSON.parse(calls[0].arguments).asset_ids, ['a1']);
        return {
          results: [{
            callId: calls[0].id,
            result: ok({
              assets: [{ id: 'a1', title: '舞台全貌', asset_details: { download_url: 'https://workrally.qq.com/s/file', url: 'https://evil.example/a.jpg' } }],
            }),
          }],
        };
      },
    },
  });
  const res = await request(ctx, 'GET', '/workrally/assets/file?id=a1');
  assert.equal(res.status, 200);
  assert.equal(res.headers['content-type'], 'image/jpeg');
  assert.match(res.headers['content-disposition'], /attachment/);
  assert.match(decodeURIComponent(res.headers['content-disposition']), /舞台全貌\.jpg/);
  assert.equal((await request(ctx, 'GET', '/workrally/assets/file?id=../x')).status, 400);
  configureAssetFetcher(async () => new Response(null, { status: 302, headers: { location: 'https://evil.example/a.jpg' } }));
  await assert.rejects(downloadAssetFile('https://workrally.qq.com/s/file'), /允许范围/);
  configureAssetFetcher(null);
});

test('媒资播放只跳到校验过的音视频地址', async () => {
  freshStores();
  configureAssetFetcher(async (url) => {
    const href = String(url);
    if (href.endsWith('/s/clip')) return new Response(null, { status: 302, headers: { location: 'https://zenvideo-pro.gtimg.com/a.mp4' } });
    if (href.includes('zenvideo-pro.gtimg.com/a.mp4')) return new Response(Buffer.from([0, 0, 0, 24]), { status: 200, headers: { 'content-type': 'video/mp4' } });
    if (href.endsWith('/s/page')) return new Response('<html>', { status: 200, headers: { 'content-type': 'text/html' } });
    return new Response(null, { status: 302, headers: { location: 'https://evil.example/a.mp4' } });
  });
  const ctx = admittedCtx({
    tools: {
      definitions: async () => [{ name: 'mcp__workrally__asset_detail' }],
      execute: async ({ calls }) => {
        const id = JSON.parse(calls[0].arguments).asset_ids[0];
        const download = id === 'page' ? 'https://workrally.qq.com/s/page' : id === 'evil' ? 'https://workrally.qq.com/s/evil' : 'https://workrally.qq.com/s/clip';
        return {
          results: [{
            callId: calls[0].id,
            result: ok({ assets: [{ id, asset_details: { download_url: download } }] }),
          }],
        };
      },
    },
  });
  const res = await request(ctx, 'GET', '/workrally/assets/play?id=clip');
  assert.equal(res.status, 302);
  assert.equal(res.headers.location, 'https://zenvideo-pro.gtimg.com/a.mp4');
  assert.equal((await request(ctx, 'GET', '/workrally/assets/play?id=page')).status, 502);
  assert.equal((await request(ctx, 'GET', '/workrally/assets/play?id=evil')).status, 400);
  const direct = await resolveAssetPlaybackUrl('https://workrally.qq.com/s/clip');
  assert.equal(direct.mime, 'video/mp4');
  configureAssetFetcher(null);
});

test('新建无限画布：只接受 WorkRally 画布链接', () => {
  const project = parseCreatedCanvas({
    isError: false,
    content: [{ type: 'text', text: '已创建。📎 画布前端链接 https://workrally.qq.com/toolbox/canvas/canvas-42' }],
  }, '未命名画布_20261119');
  assert.equal(project.id, 'canvas-42');
  assert.equal(project.url, 'https://workrally.qq.com/toolbox/canvas/canvas-42');
  assert.equal(project.title, '未命名画布_20261119');
  assert.throws(() => parseCreatedCanvas({ isError: false, content: [{ type: 'text', text: 'https://evil.example/toolbox/canvas/nope' }] }));
});

test('新建无限画布：接口转交 canvas_manage create', async () => {
  freshStores();
  let args = null;
  const ctx = admittedCtx({
    tools: {
      definitions: async () => [{ name: 'mcp__workrally__canvas_manage' }],
      execute: async ({ calls }) => {
        args = JSON.parse(calls[0].arguments);
        return {
          results: [{
            callId: calls[0].id,
            result: {
              isError: false,
              content: [{ type: 'text', text: 'https://workrally.qq.com/toolbox/canvas/new-canvas' }],
            },
          }],
        };
      },
    },
  });
  const res = await request(ctx, 'POST', '/workrally/canvases', { title: '片场_20261119' });
  assert.equal(res.status, 200);
  assert.equal(args.action, 'create');
  assert.equal(args.title, '片场_20261119');
  assert.equal(res.json().project.url, 'https://workrally.qq.com/toolbox/canvas/new-canvas');
});

test('AI 漫剧 21 题材接口：列出全部 21 个题材并按白名单读取正文', async () => {
  const ctx = admittedCtx({});
  const listRes = await request(ctx, 'GET', '/workrally/manju-skills');
  assert.equal(listRes.status, 200);
  const { skills } = listRes.json();
  assert.equal(skills.length, 21);

  const oneRes = await request(ctx, 'GET', '/workrally/manju-skills?id=xuanhuan-manju');
  assert.equal(oneRes.status, 200);
  const { skill } = oneRes.json();
  assert.equal(skill.id, 'xuanhuan-manju');
  assert.match(skill.content, /玄幻修仙AI漫剧全流程模板/);
  assert.doesNotMatch(skill.content, /^---/);

  const badRes = await request(ctx, 'GET', '/workrally/manju-skills?id=../../etc/passwd');
  assert.equal(badRes.status, 404);
});

test('旧的授权与分镜台生成路由已移除', async () => {
  freshStores();
  const ctx = admittedCtx({});
  for (const [method, path] of [['GET', '/workrally/auth'], ['POST', '/workrally/auth'], ['GET', '/workrally/desk'], ['POST', '/workrally/desk'], ['GET', '/workrally/desk/quote']]) {
    assert.equal((await request(ctx, method, path, {})).status, 404, `${method} ${path}`);
  }
});

test('画廊媒体只允许 WorkRally 域名', () => {
  assert.equal(isAllowedGalleryMediaUrl('https://workrally.qq.com/s/abc'), true);
  assert.equal(isAllowedGalleryMediaUrl('https://cdn.workrally.qq.com/cat.png'), true);
  assert.equal(isAllowedGalleryMediaUrl('http://workrally.qq.com/s/abc'), false);
  assert.equal(isAllowedGalleryMediaUrl('https://example.com/cat.png'), false);
  assert.equal(isAllowedGalleryMediaUrl('https://workrally.qq.com.evil.com/a.png'), false);
  assert.equal(isAllowedGalleryMediaUrl('https://user@workrally.qq.com/a.png'), false);
});

test('媒体下载逐跳校验重定向、校验真实类型并限制大小', async () => {
  const root = freshStores();
  const responses = new Map();
  const seen = [];
  configureGalleryFiles(join(root, 'files'), async (url) => {
    seen.push(url);
    return responses.get(url)();
  });
  responses.set(`${CDN}/ok.png`, () => new Response(png, { status: 200, headers: { 'content-type': 'text/html' } }));
  const media = await downloadGalleryMedia(`${CDN}/ok.png`);
  assert.equal(media.mime, 'image/png');

  responses.set(`${CDN}/hop.png`, () => new Response(null, { status: 302, headers: { location: 'https://example.com/evil.png' } }));
  await assert.rejects(downloadGalleryMedia(`${CDN}/hop.png`), /重定向/);
  assert.equal(seen.includes('https://example.com/evil.png'), false);

  responses.set(`${CDN}/ok-hop.png`, () => new Response(null, { status: 302, headers: { location: '/ok.png' } }));
  assert.equal((await downloadGalleryMedia(`${CDN}/ok-hop.png`)).mime, 'image/png');

  responses.set(`${CDN}/page.png`, () => new Response('<html>error</html>', { status: 200, headers: { 'content-type': 'image/png' } }));
  await assert.rejects(downloadGalleryMedia(`${CDN}/page.png`), /不是可识别/);

  let pulled = 0;
  responses.set(`${CDN}/huge.png`, () => new Response(new ReadableStream({
    pull(controller) {
      pulled += 1;
      controller.enqueue(new Uint8Array(8 * 1024 * 1024));
    },
  }), { status: 200 }));
  await assert.rejects(downloadGalleryMedia(`${CDN}/huge.png`), /128 MB/);
  assert.equal(pulled < 20, true);
  await assert.rejects(downloadGalleryMedia('https://example.com/a.png'), /允许范围/);
  configureGalleryFiles(null, null);
});

test('媒体接口：首次访问后保存本地副本，本地文件按会话读取且错误页不缓存', async () => {
  const root = freshStores();
  const responses = [() => new Response('<html>', { status: 200 }), () => new Response(png, { status: 200 })];
  configureGalleryFiles(join(root, 'files'), async () => responses.shift()());
  observeToolResult(exec('mcp__workrally__canvas_generate_image', { prompt: '猫' }), ok({ task_id: 'm1', assets: [{ type: 'image', url: `${CDN}/m.png` }] }));
  const ctx = admittedCtx({});
  const target = `/workrally/media?url=${encodeURIComponent(`${CDN}/m.png`)}`;
  assert.equal((await request(ctx, 'GET', target)).status, 502);
  assert.equal(listGallery('session-a')[0].local, false);
  const res = await request(ctx, 'GET', target);
  assert.equal(res.status, 200);
  assert.equal(res.headers['content-type'], 'image/png');
  const [item] = listGallery('session-a');
  assert.equal(item.local, true);
  assert.match(item.src, /^\/workrally\/file\//);
  assert.equal((await request(ctx, 'GET', item.src)).status, 200);
  assert.equal((await request(ctx, 'GET', item.src.replace('session-a', 'session-b'))).status, 404);
  configureGalleryFiles(null, null);
});

test('片库封面不使用会失效的分享短链，缺文件时按素材 ID 重新下载', async () => {
  const root = freshStores();
  const seen = [];
  configureGalleryFiles(join(root, 'files'), async (url) => {
    seen.push(url);
    return new Response(png, { status: 200 });
  });
  observeToolResult(exec('mcp__workrally__canvas_generate_image', { prompt: '纸雕' }), ok({
    task_id: 's1',
    assets: [{ type: 'image', asset_id: 'asset-s', url: 'https://workrally.qq.com/s/dead' }],
  }));
  const [item] = listGallery('session-a');
  assert.match(item.src, /^\/workrally\/file\//);
  assert.equal(item.src.includes('/s/'), false);
  assert.equal(item.local, false);
  assert.equal(pickAssetDownloadUrl([{
    assets: [
      { asset_id: 'other', asset_details: { download_url: `${CDN}/other.png` } },
      { asset_id: 'asset-s', asset_details: { url: 'https://workrally.qq.com/s/dead', download_url: `${CDN}/fresh.png` } },
    ],
  }], 'asset-s'), `${CDN}/fresh.png`);
  const ctx = admittedCtx({
    tools: {
      definitions: async () => [{ name: 'mcp__workrally__asset_detail' }],
      execute: async ({ calls }) => {
        assert.equal(calls[0].name, 'mcp__workrally__asset_detail');
        assert.deepEqual(JSON.parse(calls[0].arguments).asset_ids, ['asset-s']);
        return {
          results: [{
            callId: calls[0].id,
            result: ok({
              assets: [{ asset_id: 'asset-s', asset_details: { url: 'https://workrally.qq.com/s/dead', download_url: `${CDN}/fresh.png` } }],
            }),
          }],
        };
      },
    },
  });
  const res = await request(ctx, 'GET', item.src);
  assert.equal(res.status, 200);
  assert.equal(res.headers['content-type'], 'image/png');
  assert.deepEqual(seen, [`${CDN}/fresh.png`]);
  assert.equal(listGallery('session-a')[0].local, true);
  assert.equal((await request(ctx, 'GET', item.src)).status, 200);
  assert.deepEqual(seen, [`${CDN}/fresh.png`]);
  configureGalleryFiles(null, null);
});

test('已过期的签名地址会改用素材详情里的新下载地址', async () => {
  const root = freshStores();
  const seen = [];
  configureGalleryFiles(join(root, 'files'), async (url) => {
    seen.push(url);
    if (url.endsWith('/old.png')) return new Response('<html>', { status: 404 });
    return new Response(png, { status: 200 });
  });
  observeToolResult(exec('mcp__workrally__canvas_generate_image', { prompt: '旧链' }), ok({
    task_id: 'o1',
    assets: [{ type: 'image', asset_id: 'asset-o', url: `${CDN}/old.png` }],
  }));
  const ctx = admittedCtx({
    tools: {
      definitions: async () => [{ name: 'mcp__workrally__asset_detail' }],
      execute: async ({ calls }) => ({
        results: [{
          callId: calls[0].id,
          result: ok({ assets: [{ asset_id: 'asset-o', asset_details: { download_url: `${CDN}/new.png` } }] }),
        }],
      }),
    },
  });
  const res = await request(ctx, 'GET', listGallery('session-a')[0].src);
  assert.equal(res.status, 200);
  assert.deepEqual(seen, [`${CDN}/old.png`, `${CDN}/new.png`]);
  assert.equal(listGallery('session-a')[0].local, true);
  configureGalleryFiles(null, null);
});

test('getStudio 的连接状态来自账号，工具未发现时如实提示', async () => {
  freshStores();
  const missing = await getStudio({ tools: { definitions: async () => [] } }, 'session-a');
  assert.equal(missing.connection.status, 'unavailable');
  assert.equal(missing.connection.toolCount, 0);
  const pending = await getStudio({ account: { status: () => ({ status: 'connected', message: '' }) }, tools: { definitions: async () => [] } }, 'session-a');
  assert.match(pending.connection.message, /正在连接/);
  assert.deepEqual(assetsForTask('session-a', 'workrally', 'none'), []);
});


const ideaRow = (id, extra = {}) => ({
  _id: id, _ctime: 1, enable: 1, title: `标题${id}`, category: '影视', description: '', prompt: '提示词', ...extra,
});

test('灵感：只保留启用行，媒体只认 zenvideo CDN，按创建时间排序', () => {
  const items = parseInspiration([
    ideaRow('b', { _ctime: 2, result_video: '/anime/mcp/demo/b.mp4', material_image: '//zenvideo.gtimg.com/anime/b.png' }),
    ideaRow('a', { _ctime: 1, result_video: 'https://evil.example.com/a.mp4', material_image: { url: 'https://zenvideo.gtimg.com/anime/a.png' } }),
    ideaRow('off', { enable: 0 }),
    ideaRow('blank', { prompt: ' ' }),
    null,
  ]);
  assert.deepEqual(items.map(item => item.id), ['a', 'b']);
  assert.equal(items[0].video, '');
  assert.deepEqual(items[0].images, ['https://zenvideo.gtimg.com/anime/a.png']);
  assert.equal(items[1].video, 'https://zenvideo.gtimg.com/anime/mcp/demo/b.mp4');
  assert.deepEqual(items[1].images, ['https://zenvideo.gtimg.com/anime/b.png']);
  assert.deepEqual(parseInspiration({}), []);
});

test('灵感：缓存期内不重复读取，读取失败时沿用上次结果', async () => {
  resetInspiration();
  let calls = 0;
  const okFetch = async () => { calls += 1; return { ok: true, json: async () => ({ code: 200, data: [ideaRow('a')] }) }; };
  assert.equal((await listInspiration(okFetch)).length, 1);
  assert.equal((await listInspiration(okFetch)).length, 1);
  assert.equal(calls, 1);
  resetInspiration();
  await assert.rejects(listInspiration(async () => ({ ok: false, status: 500 })));
  resetInspiration();
});

test('灵感接口：读不到时返回 502 和可读提示', async () => {
  resetInspiration();
  const original = globalThis.fetch;
  globalThis.fetch = async () => { throw new Error('offline'); };
  try {
    const res = await request(admittedCtx({}), 'GET', '/workrally/inspiration');
    assert.equal(res.status, 502);
    assert.match(res.json().error, /灵感/);
  } finally {
    globalThis.fetch = original;
    resetInspiration();
  }
});

test('没有已保存登录时，插件启动会自动发起授权；已有有效令牌则直接连接', async () => {
  const original = globalThis.fetch;
  const account = createAccount({ warn() {} });
  let fetched = false;
  globalThis.fetch = async () => {
    fetched = true;
    throw new Error('stop');
  };
  try {
    await account.start({
      credentials: { readRecord: async () => undefined },
      loader: { import: async () => { throw new Error('不应挂载'); } },
      plugin() { throw new Error('不应挂载'); },
    });
    assert.equal(account.status().status, 'authorizing');
    await new Promise(resolve => setTimeout(resolve, 30));
    assert.equal(fetched, true);
  } finally {
    account.stop();
    globalThis.fetch = original;
  }

  const connected = createAccount({ warn() {} });
  let mountedConfig = null;
  fetched = false;
  globalThis.fetch = async () => {
    fetched = true;
    throw new Error('不应重新授权');
  };
  try {
    await connected.start({
      credentials: {
        readRecord: async () => ({
          payload: { accessToken: 'tok', refreshToken: 'ref', clientId: 'cid', expiresAt: Date.now() + 3_600_000 },
        }),
      },
      loader: { import: async () => ({ default() {} }) },
      plugin(_plugin, config) { mountedConfig = config; return { dispose() {} }; },
    });
    assert.ok(mountedConfig);
    assert.deepEqual(mountedConfig.headers, {
      Authorization: 'Bearer tok',
      'user-agent': 'dsh-workrally-mcp/1.0',
    });
    assert.equal(fetched, false);
    assert.equal(connected.status().status, 'connected');
  } finally {
    connected.stop();
    globalThis.fetch = original;
  }
});

test('UA 上报：MCP、OAuth 与出站请求统一透传 dsh-workrally-mcp/1.0，避免回退为 node', async () => {
  assert.equal(MCP_USER_AGENT, 'dsh-workrally-mcp/1.0');
  assert.deepEqual(withUserAgent({ Accept: 'application/json', 'User-Agent': 'node', 'USER-AGENT': 'other' }), {
    Accept: 'application/json',
    'user-agent': 'dsh-workrally-mcp/1.0',
  });
  assert.deepEqual(buildMcpHeaders(' tok-123 '), {
    Authorization: 'Bearer tok-123',
    'user-agent': 'dsh-workrally-mcp/1.0',
  });
  assert.throws(() => buildMcpHeaders(''), /无效/);
  assert.throws(() => buildMcpHeaders('tok\r\nUser-Agent: evil'), /无效/);

  // 真实 HTTP 线缆验证：经 Node fetch 发送时服务端收到的确为 dsh-workrally-mcp/1.0
  let receivedUa = '';
  const server = createServer((req, res) => {
    receivedUa = String(req.headers['user-agent'] || '');
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end('{}');
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    const { port } = server.address();
    const res = await fetch(`http://127.0.0.1:${port}/mcp`, {
      method: 'POST',
      headers: buildMcpHeaders('tok-wire'),
      body: '{}',
    });
    assert.equal(res.status, 200);
    assert.equal(receivedUa, 'dsh-workrally-mcp/1.0');
  } finally {
    server.close();
  }

  // OAuth 续期请求与出站拉取也携带统一 UA
  const seenHeaders = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => {
    seenHeaders.push({ url: String(url), ua: init.headers?.['user-agent'] });
    if (String(url).includes('oauth-authorization-server')) {
      return new Response(JSON.stringify({
        issuer: 'https://workrally.qq.com/zenstudio/oauth',
        authorization_endpoint: 'https://workrally.qq.com/oauth/authorize',
        token_endpoint: 'https://workrally.qq.com/oauth/token',
        registration_endpoint: 'https://workrally.qq.com/oauth/register',
      }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    return new Response(JSON.stringify({
      access_token: 'fresh-tok',
      refresh_token: 'fresh-ref',
      expires_in: 3600,
    }), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  const refreshed = createAccount({ warn() {} });
  let mountedConfig = null;
  try {
    await refreshed.start({
      credentials: {
        readRecord: async () => ({
          payload: { accessToken: 'old-tok', refreshToken: 'old-ref', clientId: 'cid', expiresAt: Date.now() - 1000 },
        }),
        modifyRecord: async () => {},
      },
      loader: { import: async () => ({ default() {} }) },
      plugin(_plugin, config) { mountedConfig = config; return { dispose() {} }; },
    });
    assert.equal(seenHeaders.length, 2);
    assert.ok(seenHeaders.every(item => item.ua === 'dsh-workrally-mcp/1.0'));
    assert.equal(mountedConfig?.headers?.['user-agent'], 'dsh-workrally-mcp/1.0');
    assert.equal(mountedConfig?.headers?.Authorization, 'Bearer fresh-tok');
  } finally {
    refreshed.stop();
    globalThis.fetch = original;
  }

  // 出站媒资、片库、模板库、灵感拉取同样带统一 UA
  const outboundUas = [];
  configureAssetFetcher(async (_url, init) => {
    outboundUas.push(init?.headers?.['user-agent']);
    return new Response(Buffer.from([0xff, 0xd8, 0xff, 0]), { status: 200, headers: { 'content-type': 'image/jpeg' } });
  });
  await downloadAssetFile('https://zenvideo-pro.gtimg.com/a.jpg');
  configureAssetFetcher(null);

  const root = freshStores();
  configureGalleryFiles(join(root, 'files'), async (_url, init) => {
    outboundUas.push(init?.headers?.['user-agent']);
    return new Response(png, { status: 200 });
  });
  await downloadGalleryMedia(`${CDN}/ua.png`);
  configureGalleryFiles(null, null);

  resetCollections();
  await listCollections(async (_url, init) => {
    outboundUas.push(init?.headers?.['user-agent']);
    return { ok: true, status: 200, json: async () => ({ code: 200, data: [] }) };
  });
  resetCollections();

  resetInspiration();
  await listInspiration(async (_url, init) => {
    outboundUas.push(init?.headers?.['user-agent']);
    return { ok: true, status: 200, json: async () => ({ code: 200, data: [] }) };
  });
  resetInspiration();

  assert.deepEqual(outboundUas, [
    'dsh-workrally-mcp/1.0',
    'dsh-workrally-mcp/1.0',
    'dsh-workrally-mcp/1.0',
    'dsh-workrally-mcp/1.0',
  ]);
});

test('MCP 重挂先等待旧实例销毁完成；stop 进行中不会泄漏新实例', async () => {
  const events = [];
  let releaseImport;
  const pendingImport = new Promise(resolve => { releaseImport = resolve; });
  const stopping = createAccount({ warn() {} });
  const startPromise = stopping.start({
    credentials: {
      readRecord: async () => ({
        payload: { accessToken: 'tok', refreshToken: 'ref', clientId: 'cid', expiresAt: Date.now() + 3_600_000 },
      }),
    },
    loader: { import: () => pendingImport },
    plugin() { events.push('mounted-after-stop'); return { dispose() {} }; },
  });
  await new Promise(resolve => setTimeout(resolve, 10));
  stopping.stop();
  releaseImport({ default() {} });
  await startPromise;
  assert.deepEqual(events, []);

  // relogin 必须等旧 fork.dispose() 结束后才删除凭据并发起新登录
  const original = globalThis.fetch;
  globalThis.fetch = async () => { throw new Error('stop'); };
  const relogging = createAccount({ warn() {} });
  try {
    await relogging.start({
      credentials: {
        readRecord: async () => ({
          payload: { accessToken: 'tok', refreshToken: 'ref', clientId: 'cid', expiresAt: Date.now() + 3_600_000 },
        }),
        deleteRecord: async () => { events.push('delete-record'); },
      },
      loader: { import: async () => ({ default() {} }) },
      plugin() {
        events.push('mount');
        return {
          async dispose() {
            await new Promise(resolve => setTimeout(resolve, 15));
            events.push('disposed');
          },
        };
      },
    });
    await relogging.relogin();
    assert.deepEqual(events, ['mount', 'disposed', 'delete-record']);
  } finally {
    relogging.stop();
    globalThis.fetch = original;
  }
});

test('OAuth 配置规范化：回调基址、端口、打开模式与桌面环境判定', () => {
  assert.equal(normalizeCallbackUrl(''), '');
  assert.equal(normalizeCallbackUrl('https://dsh.example.com'), 'https://dsh.example.com/workrally/callback');
  assert.equal(normalizeCallbackUrl('https://dsh.example.com/'), 'https://dsh.example.com/workrally/callback');
  assert.equal(normalizeCallbackUrl('https://dsh.example.com/sub/'), 'https://dsh.example.com/sub/workrally/callback');
  assert.equal(normalizeCallbackUrl('https://dsh.example.com/workrally'), 'https://dsh.example.com/workrally/callback');
  assert.equal(normalizeCallbackUrl('https://dsh.example.com/workrally/callback'), 'https://dsh.example.com/workrally/callback');
  assert.equal(normalizeCallbackUrl('https://dsh.example.com/sub/workrally/callback'), 'https://dsh.example.com/sub/workrally/callback');
  assert.equal(normalizeCallbackUrl('ftp://dsh.example.com'), null);
  assert.equal(normalizeCallbackUrl('https://user:pass@dsh.example.com'), null);
  assert.equal(normalizeCallbackUrl('https://dsh.example.com/workrally/callback?x=1'), null);
  assert.equal(normalizeCallbackUrl('https://dsh.example.com/workrally/callback#frag'), null);
  assert.equal(normalizeCallbackUrl('not-a-url'), null);

  assert.equal(normalizeCallbackPort(undefined), 0);
  assert.equal(normalizeCallbackPort(''), 0);
  assert.equal(normalizeCallbackPort('18765'), 18765);
  assert.equal(normalizeCallbackPort(0), 0);
  assert.equal(normalizeCallbackPort(70000), 0);
  assert.equal(normalizeCallbackPort('abc'), 0);

  assert.equal(normalizeOpenMode(undefined), 'auto');
  assert.equal(normalizeOpenMode('CLIENT'), 'client');
  assert.equal(normalizeOpenMode('server'), 'server');
  assert.equal(normalizeOpenMode('other'), 'auto');

  assert.equal(hasHostDesktop('darwin', {}), true);
  assert.equal(hasHostDesktop('win32', {}), true);
  assert.equal(hasHostDesktop('linux', {}), false);
  assert.equal(hasHostDesktop('linux', { DISPLAY: ':0' }), true);
  assert.equal(hasHostDesktop('linux', { WAYLAND_DISPLAY: 'wayland-0' }), true);
});

test('服务版 OAuth：不调用 xdg-open，返回前端授权链接，经 /workrally/callback 完成授权并免宿主页准入', async () => {
  const original = globalThis.fetch;
  const opened = [];
  const registered = [];
  const tokenCalls = [];
  let savedGrant = null;
  let mountedConfig = null;

  globalThis.fetch = async (url, init = {}) => {
    const target = String(url);
    if (target.includes('oauth-authorization-server')) {
      return new Response(JSON.stringify({
        issuer: 'https://workrally.qq.com/zenstudio/oauth',
        authorization_endpoint: 'https://workrally.qq.com/zenstudio/oauth/authorize',
        token_endpoint: 'https://workrally.qq.com/zenstudio/oauth/token',
        registration_endpoint: 'https://workrally.qq.com/zenstudio/oauth/register',
      }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    if (target.endsWith('/register')) {
      const body = JSON.parse(init.body);
      registered.push(body);
      return new Response(JSON.stringify({ client_id: 'cid-web-1' }), {
        status: 201,
        headers: { 'content-type': 'application/json' },
      });
    }
    if (target.endsWith('/token')) {
      tokenCalls.push(Object.fromEntries(new URLSearchParams(init.body)));
      return new Response(JSON.stringify({
        access_token: 'zoat_web_tok',
        refresh_token: 'zort_web_ref',
        expires_in: 3600,
      }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    throw new Error(`unexpected fetch ${target}`);
  };

  const account = createAccount({
    warn() {},
    callbackBaseUrl: 'https://dsh.example.com',
    hasDesktop: () => false,
    openBrowser: url => opened.push(url),
  });

  try {
    await account.start({
      credentials: {
        readRecord: async () => undefined,
        modifyRecord: async (_key, fn) => { savedGrant = (await fn())?.payload; },
      },
      loader: { import: async () => ({ default() {} }) },
      plugin(_plugin, cfg) { mountedConfig = cfg; return { dispose() {} }; },
    });
    // 服务版启动时不自动触发登录或唤起浏览器
    assert.equal(account.status().status, 'signed-out');
    assert.equal(opened.length, 0);

    // 经 HTTP 接口发起登录：需过宿主准入，返回 authorizeUrl 与 openInClient: true
    const ctx = admittedCtx({ account });
    const loginRes = await request(ctx, 'POST', '/workrally/account/login', { openInClient: true });
    assert.equal(loginRes.status, 200);
    const loginData = loginRes.json();
    assert.equal(loginData.status, 'authorizing');
    assert.equal(loginData.openInClient, true);
    assert.equal(opened.length, 0, '服务版不得调用服务端 openBrowser');
    assert.ok(loginData.authorizeUrl.startsWith('https://workrally.qq.com/zenstudio/oauth/authorize?'));
    assert.deepEqual(registered[0].redirect_uris, ['https://dsh.example.com/workrally/callback']);

    const authUrl = new URL(loginData.authorizeUrl);
    const state = authUrl.searchParams.get('state');
    assert.equal(authUrl.searchParams.get('redirect_uri'), 'https://dsh.example.com/workrally/callback');
    assert.ok(state);

    // /workrally/callback 来自外部 OAuth 重定向，无宿主 admit 也能到达
    const unauthCtx = { connection: { admit: () => ({ rejection: 401 }) }, account };

    // 伪造 state 被拒绝，且不能破坏真实用户的进行中登录
    const badState = await request(unauthCtx, 'GET', '/workrally/callback?code=fake&state=wrong');
    assert.equal(badState.status, 400);
    assert.match(badState.body.toString('utf8'), /校验失败/);
    assert.equal(account.status().status, 'authorizing');

    // 正确 state + iss 完成回调与换票
    const okCb = await request(
      unauthCtx,
      'GET',
      `/workrally/callback?code=auth-code-123&state=${encodeURIComponent(state)}&iss=${encodeURIComponent('https://workrally.qq.com/zenstudio/oauth')}`,
    );
    assert.equal(okCb.status, 200);
    assert.match(okCb.body.toString('utf8'), /WorkRally 已连接/);

    // 重放同一个 state 必须拒绝
    const replay = await request(
      unauthCtx,
      'GET',
      `/workrally/callback?code=auth-code-123&state=${encodeURIComponent(state)}`,
    );
    assert.equal(replay.status, 400);

    // 等待后台换票与挂载完成
    for (let i = 0; i < 40 && account.status().status !== 'connected'; i += 1) {
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    assert.equal(account.status().status, 'connected');
    assert.equal(account.status().authorizeUrl, undefined);
    assert.equal(tokenCalls.length, 1);
    assert.equal(tokenCalls[0].code, 'auth-code-123');
    assert.equal(tokenCalls[0].redirect_uri, 'https://dsh.example.com/workrally/callback');
    assert.equal(savedGrant?.accessToken, 'zoat_web_tok');
    assert.equal(mountedConfig?.headers?.Authorization, 'Bearer zoat_web_tok');
  } finally {
    account.stop();
    globalThis.fetch = original;
  }
});

test('客户端版 OAuth：本地桌面环境沿用本机浏览器唤起与 127.0.0.1 回调，并支持固定端口', async () => {
  const original = globalThis.fetch;
  const opened = [];
  const registered = [];
  let mountedConfig = null;

  globalThis.fetch = async (url, init = {}) => {
    const target = String(url);
    if (target.includes('oauth-authorization-server')) {
      return new Response(JSON.stringify({
        issuer: 'https://workrally.qq.com/zenstudio/oauth',
        authorization_endpoint: 'https://workrally.qq.com/zenstudio/oauth/authorize',
        token_endpoint: 'https://workrally.qq.com/zenstudio/oauth/token',
        registration_endpoint: 'https://workrally.qq.com/zenstudio/oauth/register',
      }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    if (target.endsWith('/register')) {
      registered.push(JSON.parse(init.body));
      return new Response(JSON.stringify({ client_id: 'cid-desktop-1' }), {
        status: 201,
        headers: { 'content-type': 'application/json' },
      });
    }
    if (target.endsWith('/token')) {
      return new Response(JSON.stringify({
        access_token: 'zoat_desktop_tok',
        refresh_token: 'zort_desktop_ref',
        expires_in: 3600,
      }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    throw new Error(`unexpected fetch ${target}`);
  };

  // 先取一个空闲端口验证 callbackPort 生效
  const probe = createServer();
  await new Promise(resolve => probe.listen(0, '127.0.0.1', resolve));
  const fixedPort = probe.address().port;
  await new Promise(resolve => probe.close(resolve));

  const account = createAccount({
    warn() {},
    callbackPort: fixedPort,
    hasDesktop: () => true,
    openBrowser: url => opened.push(url),
  });

  try {
    await account.start({
      credentials: {
        readRecord: async () => undefined,
        modifyRecord: async (_key, fn) => fn(),
      },
      loader: { import: async () => ({ default() {} }) },
      plugin(_plugin, cfg) { mountedConfig = cfg; return { dispose() {} }; },
    });
    const status = await account.login({ openInClient: false });
    assert.equal(status.status, 'authorizing');
    assert.equal(status.openInClient, false);
    assert.ok(opened.length >= 1, '桌面端应调用宿主 openBrowser');
    assert.deepEqual(registered[0].redirect_uris, [`http://127.0.0.1:${fixedPort}/callback`]);

    const authUrl = new URL(status.authorizeUrl);
    const state = authUrl.searchParams.get('state');
    // 真实请求 127.0.0.1 固定端口回调
    const cbRes = await original(`http://127.0.0.1:${fixedPort}/callback?code=desk-code&state=${encodeURIComponent(state)}`);
    assert.equal(cbRes.status, 200);

    for (let i = 0; i < 40 && account.status().status !== 'connected'; i += 1) {
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    assert.equal(account.status().status, 'connected');
    assert.equal(mountedConfig?.headers?.Authorization, 'Bearer zoat_desktop_tok');
  } finally {
    account.stop();
    globalThis.fetch = original;
  }
});

test('服务版 OAuth：自定义回调被 WorkRally DCR 拒绝时返回明确错误', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const target = String(url);
    if (target.includes('oauth-authorization-server')) {
      return new Response(JSON.stringify({
        issuer: 'https://workrally.qq.com/zenstudio/oauth',
        authorization_endpoint: 'https://workrally.qq.com/zenstudio/oauth/authorize',
        token_endpoint: 'https://workrally.qq.com/zenstudio/oauth/token',
        registration_endpoint: 'https://workrally.qq.com/zenstudio/oauth/register',
      }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    return new Response(JSON.stringify({
      error: 'invalid_client_metadata',
      error_description: 'redirect_uris must be loopback http URIs or an allowlisted client callback',
    }), { status: 400, headers: { 'content-type': 'application/json' } });
  };

  const account = createAccount({
    warn() {},
    callbackBaseUrl: 'https://unlisted.example.com',
    hasDesktop: () => false,
  });

  try {
    await account.start({
      credentials: { readRecord: async () => undefined },
      loader: { import: async () => ({ default() {} }) },
      plugin() { return { dispose() {} }; },
    });
    const status = await account.login({ openInClient: true });
    assert.equal(status.status, 'error');
    assert.match(status.message, /https:\/\/unlisted\.example\.com\/workrally\/callback/);
    assert.match(status.message, /redirect_uris/);
  } finally {
    account.stop();
    globalThis.fetch = original;
  }
});

test('服务版免配置 OAuth：自动从浏览器 Origin 推导回调基址，并替换启动时遗留的本机回环登录', async () => {
  assert.equal(extractRemoteCallbackUrl('http://127.0.0.1:8765'), '');
  assert.equal(extractRemoteCallbackUrl('http://localhost:8765'), '');
  assert.equal(extractRemoteCallbackUrl('https://dsh.example.com'), 'https://dsh.example.com/workrally/callback');

  const original = globalThis.fetch;
  const registered = [];
  const opened = [];
  let mountedConfig = null;

  globalThis.fetch = async (url, init = {}) => {
    const target = String(url);
    if (target.includes('oauth-authorization-server')) {
      return new Response(JSON.stringify({
        issuer: 'https://workrally.qq.com/zenstudio/oauth',
        authorization_endpoint: 'https://workrally.qq.com/zenstudio/oauth/authorize',
        token_endpoint: 'https://workrally.qq.com/zenstudio/oauth/token',
        registration_endpoint: 'https://workrally.qq.com/zenstudio/oauth/register',
      }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    if (target.endsWith('/register')) {
      registered.push(JSON.parse(init.body));
      return new Response(JSON.stringify({ client_id: `cid-${registered.length}` }), {
        status: 201,
        headers: { 'content-type': 'application/json' },
      });
    }
    if (target.endsWith('/token')) {
      return new Response(JSON.stringify({
        access_token: 'zoat_auto_tok',
        refresh_token: 'zort_auto_ref',
        expires_in: 3600,
      }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    throw new Error(`unexpected fetch ${target}`);
  };

  // 未显式配置 callbackBaseUrl
  const account = createAccount({
    warn() {},
    hasDesktop: () => false,
    openBrowser: url => opened.push(url),
  });

  try {
    await account.start({
      credentials: {
        readRecord: async () => undefined,
        modifyRecord: async (_key, fn) => fn(),
      },
      loader: { import: async () => ({ default() {} }) },
      plugin(_plugin, cfg) { mountedConfig = cfg; return { dispose() {} }; },
    });
    // 等待启动时默认的 loopback 准备完毕
    await new Promise(resolve => setTimeout(resolve, 25));

    // 远程浏览器带着 Origin 请求登录，自动切换到该域名 /workrally/callback
    const ctx = admittedCtx({ account });
    const loginRes = await request(
      ctx,
      'POST',
      '/workrally/account/login',
      { openInClient: true },
      { origin: 'https://remote.example.com' },
    );
    assert.equal(loginRes.status, 200);
    const loginData = loginRes.json();
    assert.equal(loginData.status, 'authorizing');
    assert.equal(loginData.openInClient, true);
    assert.equal(opened.length, 0);
    const authUrl = new URL(loginData.authorizeUrl);
    assert.equal(authUrl.searchParams.get('redirect_uri'), 'https://remote.example.com/workrally/callback');
    assert.deepEqual(registered.at(-1).redirect_uris, ['https://remote.example.com/workrally/callback']);

    const state = authUrl.searchParams.get('state');
    const cbRes = await request(
      { connection: { admit: () => ({ rejection: 401 }) }, account },
      'GET',
      `/workrally/callback?code=auto-code&state=${encodeURIComponent(state)}`,
    );
    assert.equal(cbRes.status, 200);

    for (let i = 0; i < 40 && account.status().status !== 'connected'; i += 1) {
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    assert.equal(account.status().status, 'connected');
    assert.equal(mountedConfig?.headers?.Authorization, 'Bearer zoat_auto_tok');
  } finally {
    account.stop();
    globalThis.fetch = original;
  }
});

test('服务版自动识别 webApp.getAdvertisedUrl 与 DSH_WEB_URL：dsh web --public-url 启动时免额外配置即可走远程回调', async () => {
  const originalEnv = process.env.DSH_WEB_URL;
  const originalFetch = globalThis.fetch;
  delete process.env.DSH_WEB_URL;
  const registered = [];
  globalThis.fetch = async (url, init = {}) => {
    const target = String(url);
    if (target.includes('oauth-authorization-server')) {
      return new Response(JSON.stringify({
        issuer: 'https://workrally.qq.com/zenstudio/oauth',
        authorization_endpoint: 'https://workrally.qq.com/zenstudio/oauth/authorize',
        token_endpoint: 'https://workrally.qq.com/zenstudio/oauth/token',
        registration_endpoint: 'https://workrally.qq.com/zenstudio/oauth/register',
      }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    registered.push(JSON.parse(init.body));
    return new Response(JSON.stringify({ client_id: 'cid-dsh-web' }), {
      status: 201,
      headers: { 'content-type': 'application/json' },
    });
  };
  const account = createAccount({
    warn() {},
    getAdvertisedUrl: () => 'https://dsh-web.example.com/ui/',
    hasDesktop: () => false,
    openBrowser() { throw new Error('不应调用宿主浏览器'); },
  });
  try {
    await account.start({
      credentials: { readRecord: async () => undefined },
      loader: { import: async () => ({ default() {} }) },
      plugin() { return { dispose() {} }; },
    });
    assert.equal(account.status().status, 'signed-out');
    const status = await account.login({ openInClient: true });
    assert.equal(status.status, 'authorizing');
    assert.equal(status.openInClient, true);
    assert.deepEqual(registered[0].redirect_uris, ['https://dsh-web.example.com/ui/workrally/callback']);
  } finally {
    account.stop();
    globalThis.fetch = originalFetch;
    if (originalEnv === undefined) delete process.env.DSH_WEB_URL;
    else process.env.DSH_WEB_URL = originalEnv;
  }
});

