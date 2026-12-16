/**
 * Front-end and workbench tests.
 *
 * These exercise the React client bundle and the helper modules under
 * `src/client/`. They have no shared HTTP mocks with the backend tests and
 * can run in isolation.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import vm from 'node:vm';

import { ideaDraft, paramRows, needsAttention, progressOf, resolveSources, revisionDraft } from '../src/client/format.js';
import { addCatalogTool, defaultCustomTools, loadCustomTools, moveCustomTool, removeCustomTool, safeToolUrl, upsertCustomTool } from '../src/client/customWorkbench.js';
import { buildTryonPrompt, filterCostumeItems } from '../src/client/costumeHelpers.js';
import { buildEasyWritingPrompt, countWritingWords, EASY_WRITING_MODES } from '../src/client/easyWritingHelpers.js';
import { buildOpenMotionPrompt, OPENMOTION_MODES } from '../src/client/openmotionHelpers.js';
import { cloneWorkflow, compileFullWorkflowPrompt, compileStepPrompt, createBlankWorkflow, defaultWorkflows, loadWorkflows, moveWorkflowStep, workflowProgress } from '../src/client/workflowData.js';
import { hasDesktopBrowser, openAuthorizeUrl, resolveWebCommand, safeWorkrallyUrl, shouldNavigateInPlace } from '../src/client/webHome.js';
import { loginAccount, reloginAccount } from '../src/client/store.js';
import { normalizeEasyWritingPort, probeEasyWritingLocal } from '../lib/easyWriting.js';
import { extractDatasetArray, loadNvzhuangLibrary, normalizeNvzhuangItems, resetNvzhuangCache } from '../lib/nvzhuang.js';
import { listOpenMotionSkills, normalizeOpenMotionPort, probeOpenMotionStudio, readOpenMotionSkill } from '../lib/openmotion.js';
import { appendDraft, attachToSession } from '../src/client/place.js';

/** Load the built `lib/client.js` bundle in a DOM-less sandbox for contract checks. */
const loadBuiltClient = (stubs = {}) => {
  let entry;
  const cache = createRequire(import.meta.url);
  const proxy = new Proxy(() => proxy, { get: (_, key) => (key === '__esModule' ? false : proxy), apply: () => proxy });
  const styles = [];
  const sandbox = {
    window: { __ModuleLoader__: { load: (value) => { entry = value; } } },
    document: {
      head: { appendChild: node => styles.push(node) },
      getElementById: () => null,
      createElement: () => ({ remove() {} }),
    },
  };
  vm.runInNewContext(readFileSync(new URL('../lib/client.js', import.meta.url), 'utf8'), sandbox);
  const exported = entry.factory(id => (id === 'react' ? cache('react') : stubs[id] || proxy));
  return { exported, styles };
};

test('客户端：入口、右侧栏标签与主面板都注册，且只注入一次样式', () => {
  const { exported, styles } = loadBuiltClient();
  const registered = [];
  const owner = {
    get(name) {
      return name === 'sidebarRightTabs' ? { register(definition) { registered.push(definition); return () => {}; } } : undefined;
    },
    effect(fn) { return fn(); },
    slots: { inject(_name, fn) { fn(); }, register(entry) { registered.push(entry); return () => {}; } },
  };
  exported.apply({
    on() {},
    slots: { inject(_name, fn) { fn(); }, register(entry) { registered.push(entry); return () => {}; } },
    inject(_names, callback) { callback(owner); },
  });
  assert.deepEqual([...exported.inject], ['slots', 'conversation']);
  assert.equal(styles.length, 1);
  assert.ok(registered.some(entry => entry.id === 'dsh-workrally/studio' && entry.kind === 'dsh-workrally-studio'));
  assert.ok(registered.some(entry => entry.name === 'sidebar.right.pane.tab' && entry.key === 'dsh-workrally/studio'));
  assert.ok(registered.some(entry => entry.name === 'sidebar.panellist' && entry.id === 'dsh-workrally'));
  assert.ok(registered.some(entry => entry.name === 'main' && entry.key === 'dsh-workrally'));
});

test('放进对话：经 sessions.binding 与 input.for 挂附件，不发送', async () => {
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0]);
  const calls = [];
  const input = {
    addAttachments(ids) { calls.push(['attach', ids]); return true; },
    setDraft(text) { calls.push(['draft', text]); },
    focus() { calls.push(['focus']); },
    state: { getSnapshot: () => ({ draft: '已有内容' }) },
  };
  const host = {
    sessions: { binding: id => (id === 's1' ? { ctx: { id } } : undefined) },
    conversation: {
      createDrafts(sessionId, files) {
        assert.equal(sessionId, 's1');
        assert.equal(files[0].type, 'image/png');
        return [{ id: 'd1' }];
      },
      input: { for: ctx => (ctx.id === 's1' ? input : undefined) },
    },
  };
  await attachToSession(host, 's1', { url: 'https://workrally.qq.com/s/abc', prompt: '橘猫' }, async (requestUrl) => {
    assert.equal(requestUrl, `/workrally/media?url=${encodeURIComponent('https://workrally.qq.com/s/abc')}`);
    return { ok: true, blob: async () => new Blob([png], { type: 'application/octet-stream' }) };
  });
  appendDraft(host, 's1', '继续改');
  assert.deepEqual(calls, [['attach', ['d1']], ['focus'], ['draft', '已有内容\n\n继续改'], ['focus']]);
  assert.throws(() => appendDraft(host, 'missing', 'x'), /输入框/);
});

test('展示逻辑：参数摘要只取可读字段，参考素材优先对应本会话成果', () => {
  const item = { id: 'a', model: 'img-1', params: { aspect_ratio: '16:9', resolution: '2K', secret: 'x', count: 1 }, sources: ['https://cdn.workrally.qq.com/1.png', { asset_id: 'z9' }, 'https://cdn.workrally.qq.com/2.png'] };
  assert.deepEqual(paramRows(item).map(row => row.label), ['模型', '画幅', '分辨率', '数量']);
  const items = [item, { id: 'b', url: 'https://cdn.workrally.qq.com/1.png', src: '/workrally/file/b', mediaType: 'image' }, { id: 'c', assetId: 'z9', url: 'https://cdn.workrally.qq.com/9.png', mediaType: 'image' }];
  const sources = resolveSources(item, items);
  assert.deepEqual(sources.map(source => source.itemId), ['b', 'c', '']);
  assert.equal(progressOf({ status: 'success', progress: 100 }), null);
  assert.equal(progressOf({ status: 'running', progress: 41.6 }), 42);
  assert.equal(needsAttention({ status: 'success', assets: [{ id: 'a' }] }), false);
  assert.equal(needsAttention({ status: 'success', assets: [] }), true);
  assert.match(revisionDraft({ mediaType: 'video', url: 'https://x', prompt: '海边' }), /素材：https:\/\/x/);
});

test('网页主页：文字只打开 WorkRally 官网页面', () => {
  const canvases = [{ id: 'cv1', title: '雨夜街道', url: 'https://workrally.qq.com/toolbox/canvas/cv1' }];
  assert.equal(resolveWebCommand('打开资产库', canvases).url, 'https://workrally.qq.com/cloud');
  assert.equal(resolveWebCommand('打开自动剪辑'), null);
  assert.equal(resolveWebCommand('打开画布 雨夜', canvases).url, 'https://workrally.qq.com/toolbox/canvas/cv1');
  assert.equal(resolveWebCommand('https://workrally.qq.com/project').label, '项目');
  assert.equal(resolveWebCommand('https://evil.example/project'), null);
  assert.equal(safeWorkrallyUrl('https://workrally.qq.com.evil/project'), '');
  assert.equal(resolveWebCommand('随便写一句'), null);
});

test('桌面端 WebView 桥检测与站内跳转策略', () => {
  assert.equal(hasDesktopBrowser(null), false);
  assert.equal(hasDesktopBrowser({}), false);
  assert.equal(hasDesktopBrowser({ dshDesktop: { browser: { acquire() {}, release() {} } } }), true);
  assert.equal(shouldNavigateInPlace('https://workrally.qq.com/project'), true);
  assert.equal(shouldNavigateInPlace('https://open.weixin.qq.com/connect/qrconnect'), true);
  assert.equal(shouldNavigateInPlace('https://excalidraw.com/room', 'https://excalidraw.com/'), true);
  assert.equal(shouldNavigateInPlace('https://doc.weixin.qq.com/forms/123', 'https://workrally.qq.com/'), false);
  assert.equal(shouldNavigateInPlace('https://github.com/excalidraw/excalidraw', 'https://workrally.qq.com/'), false);
  assert.equal(shouldNavigateInPlace('javascript:alert(1)', 'https://workrally.qq.com/'), false);
});

test('自定义工作台：校验地址、添加开源组件与增删排序', () => {
  assert.equal(safeToolUrl('https://excalidraw.com'), 'https://excalidraw.com/');
  assert.equal(safeToolUrl('http://127.0.0.1:3000'), 'http://127.0.0.1:3000/');
  assert.equal(safeToolUrl('javascript:alert(1)'), '');
  assert.equal(safeToolUrl('data:text/html,<script>1</script>'), '');

  const init = defaultCustomTools();
  assert.ok(init.length >= 7);
  assert.equal(init[0].id, 'easy-writing');
  assert.equal(init[0].kind, 'builtin');
  assert.equal(init[0].repo, 'https://github.com/yilujian/easy-writing');
  assert.equal(init[1].id, 'openmotion');
  assert.equal(init[1].kind, 'builtin');
  assert.equal(init[1].repo, 'https://github.com/nexu-io/openmotion');
  assert.equal(init[2].id, 'ai-manju-skills');
  assert.equal(init[2].kind, 'builtin');
  assert.equal(init[2].repo, 'https://github.com/zhanghao123vip/ai-manju-skills');
  assert.equal(init[3].id, 'paipiange-nvzhuang');
  assert.equal(init[3].url, 'https://paipiange.github.io/nvzhuang/');
  assert.equal(init[3].repo, 'https://github.com/paipiange/nvzhuang');
  const withComfy = addCatalogTool(init, 'comfyui');
  assert.equal(withComfy.length, init.length + 1);
  assert.equal(addCatalogTool(withComfy, 'comfyui').length, withComfy.length);

  const created = upsertCustomTool(withComfy, {
    name: '我的开源工具',
    kind: 'embed',
    category: '3d',
    url: 'https://threejs.org/editor/',
  });
  assert.ok(created);
  assert.equal(created.list[0].name, '我的开源工具');

  const bad = upsertCustomTool(created.list, { name: '坏工具', kind: 'embed', url: 'javascript:void(0)' });
  assert.equal(bad, null);

  const snippet = upsertCustomTool(created.list, {
    name: '沙箱组件',
    kind: 'snippet',
    category: 'component',
    code: '<h1>Hi</h1>',
  });
  assert.ok(snippet);
  assert.equal(snippet.item.kind, 'snippet');

  const moved = moveCustomTool(snippet.list, snippet.item.id, 1);
  assert.equal(moved[1].id, snippet.item.id);
  const restored = loadCustomTools(JSON.stringify(moved));
  assert.equal(restored.length, moved.length);
  assert.equal(removeCustomTool(restored, snippet.item.id).length, moved.length - 1);
});

test('工作流模块：预设模板、节点排序、进度计算与上下游提示词编译', () => {
  const defaults = defaultWorkflows();
  assert.equal(defaults.length, 4);
  assert.equal(defaults[0].id, 'wf-brand-film');
  assert.equal(defaults[1].id, 'wf-ai-manju');

  const blank = createBlankWorkflow('赛博短片流');
  assert.equal(blank.name, '赛博短片流');
  assert.equal(blank.steps.length, 3);

  const moved = moveWorkflowStep(blank, blank.steps[0].id, 1);
  assert.equal(moved.steps[1].id, blank.steps[0].id);

  const withContext = {
    ...blank,
    topic: '霓虹茶馆',
    steps: blank.steps.map((step, idx) => (idx === 0 ? { ...step, status: 'done', note: '已确认主角阿茗三视图' } : step)),
  };
  assert.deepEqual(workflowProgress(withContext), { total: 3, done: 1, running: 0, pct: 33 });

  const stepPrompt = compileStepPrompt(withContext, withContext.steps[1].id);
  assert.match(stepPrompt, /霓虹茶馆/);
  assert.match(stepPrompt, /已确认主角阿茗三视图/);

  const fullPrompt = compileFullWorkflowPrompt(withContext);
  assert.match(fullPrompt, /启动工作流：赛博短片流/);
  assert.match(fullPrompt, /\[已完成\]/);

  const cloned = cloneWorkflow(withContext);
  assert.equal(cloned.steps.every(s => s.status === 'todo'), true);
  assert.equal(loadWorkflows(JSON.stringify([withContext])).length, 1);
});

test('拍片哥女装 WorkRally 原生适配器：本地随包全量数据、多 CDN 兜底、中英检索与换装提示词拼装', async () => {
  const sampleJs = 'const META={"total":2}; const D=[{"id":"SPR-0001","カテゴリ":"春","キーワード":"ivory frill knit denim mini skirt","サムネ":"thumbs/SPR-0001.webp","画像":"img/SPR-0001.webp","原寸":"png/SPR-0001.png"},{"id":"WIN-0002","カテゴリ":"冬","キーワード":"black wool coat boots","サムネ":"thumbs/WIN-0002.webp","画像":"img/WIN-0002.webp","原寸":"png/WIN-0002.png"}];';
  const raw = extractDatasetArray(sampleJs, 'D');
  assert.equal(raw.length, 2);

  const items = normalizeNvzhuangItems(raw, 'real');
  assert.equal(items[0].catLabel, '春装');
  assert.match(items[0].thumb, /assets\/thumbs\/SPR-0001\.webp$/);
  assert.match(items[0].image, /assets\/img\/SPR-0001\.webp$/);
  assert.ok(Array.isArray(items[0].thumbFallbacks) && items[0].thumbFallbacks.length >= 2);
  assert.match(items[0].full, /assets\/img\/SPR-0001\.webp$/);

  assert.deepEqual(filterCostumeItems(items, { query: '牛仔裙' }).map(i => i.id), ['SPR-0001']);
  assert.deepEqual(filterCostumeItems(items, { query: '黑色 外套' }).map(i => i.id), ['WIN-0002']);
  assert.deepEqual(filterCostumeItems(items, { cat: '冬' }).map(i => i.id), ['WIN-0002']);

  const model = {
    id: 'm01',
    lib: 'portrait',
    catLabel: '短发',
    image: 'https://gcore.jsdelivr.net/gh/paipiange/nvzhuang@main/assets/portrait/thumbs/m01.webp',
    full: 'https://ai-portrait-gallery.pages.dev/img/full/m01.png',
  };
  const prompt = buildTryonPrompt({ outfit: items[0], model, scene: '东京夜景 35mm 胶片' });
  assert.match(prompt, /SPR-0001/);
  assert.match(prompt, /m01/);
  assert.match(prompt, /东京夜景 35mm 胶片/);

  resetNvzhuangCache();
  const remoteLoaded = await loadNvzhuangLibrary('real', async () => ({ ok: true, status: 200, text: async () => sampleJs }));
  assert.equal(remoteLoaded.total, 2);
  assert.equal(remoteLoaded.categories.length, 2);

  resetNvzhuangCache();
  const realLib = await loadNvzhuangLibrary('real');
  const animeLib = await loadNvzhuangLibrary('anime');
  const portraitLib = await loadNvzhuangLibrary('portrait');
  assert.equal(realLib.total, 1407);
  assert.equal(animeLib.total, 1320);
  assert.equal(portraitLib.total, 1499);
  assert.ok(realLib.categories.length >= 8);
  assert.ok(portraitLib.categories.length >= 4);
  resetNvzhuangCache();
});

test('OpenMotion 工作台：7 套随包官方 SKILL、本机端口探测与 Motion.md 提示词拼装', async () => {
  const skills = listOpenMotionSkills();
  assert.equal(skills.length, 7);
  for (const item of skills) {
    const loaded = readOpenMotionSkill(item.id);
    assert.ok(loaded && loaded.content.length > 500, `缺少 ${item.id} 正文`);
  }
  assert.equal(readOpenMotionSkill('../etc/passwd'), null);

  assert.equal(normalizeOpenMotionPort('4173'), 4173);
  assert.equal(normalizeOpenMotionPort('80'), 4173);
  assert.equal(normalizeOpenMotionPort('99999'), 4173);

  const online = await probeOpenMotionStudio(4173, async () => ({
    ok: true,
    status: 200,
    json: async () => ({ service: 'motion-preview', version: '0.0.1', ffmpeg: true, ready: true, dataDirectory: '/tmp/om' }),
  }));
  assert.equal(online.online, true);
  assert.equal(online.ffmpeg, true);
  assert.equal(online.studioUrl, 'http://127.0.0.1:4173/');

  const offline = await probeOpenMotionStudio(4173, async () => { throw new Error('ECONNREFUSED'); });
  assert.equal(offline.online, false);

  assert.equal(OPENMOTION_MODES.length, 6);
  const prompt = buildOpenMotionPrompt({
    modeId: 'openmotion-recreate',
    refUrl: 'https://example.com/demo.mp4',
    brand: 'WorkRally',
    brief: '替换为 WorkRally 暗黑电影感品牌视觉',
    ratio: '16:9 横屏',
    duration: '30s',
    includeSkill: true,
    skillContent: '# OpenMotion Recreate',
  });
  assert.match(prompt, /openmotion-recreate/);
  assert.match(prompt, /https:\/\/example\.com\/demo\.mp4/);
  assert.match(prompt, /Motion\.md/);
  assert.match(prompt, /# OpenMotion Recreate/);
});

test('易创工作台：仅连接本机，保留码字统计与自有写作提示词', async () => {
  assert.equal(normalizeEasyWritingPort('6789'), 6789);
  assert.equal(normalizeEasyWritingPort('22'), 6789);

  const online = await probeEasyWritingLocal(6789, async (url, options) => {
    assert.equal(url, 'http://127.0.0.1:6789/');
    assert.equal(options.redirect, 'error');
    return { ok: true, status: 200, text: async () => '<!doctype html><title>易创 easy-writing</title><div id="app"></div>' };
  });
  assert.equal(online.online, true);
  assert.equal(online.url, 'http://127.0.0.1:6789/');

  const offline = await probeEasyWritingLocal(6789, async () => { throw new Error('ECONNREFUSED'); });
  assert.equal(offline.online, false);

  assert.equal(countWritingWords('主角推开铁门，hello world 2026'), 9);
  assert.equal(EASY_WRITING_MODES.length, 6);

  const prompt = buildEasyWritingPrompt({
    modeId: 'script-bridge',
    bookTitle: '长安夜雨',
    platform: '番茄小说',
    genre: '悬疑古风',
    setting: '主角是失忆仵作',
    draft: '雨夜里铜镜突然映出第二张脸。',
  });
  assert.match(prompt, /WorkRally 写作模式/);
  assert.match(prompt, /长安夜雨/);
  assert.match(prompt, /结构化分镜表/);
  assert.doesNotMatch(prompt, /官方写作方法参考/);
});

test('主面板：我的媒资页签排在画布后面', () => {
  const workbench = readFileSync(new URL('../src/client/Workbench.js', import.meta.url), 'utf8');
  const nav = workbench.slice(workbench.indexOf('role="tablist"'), workbench.indexOf('wrc-nav-links'));
  assert.ok(nav.indexOf("setView('canvases')") < nav.indexOf("setView('assets')"));
  assert.ok(nav.indexOf("setView('web')") < nav.indexOf("setView('plaza')"));
  assert.equal(nav.indexOf("setView('edit')"), -1);
  assert.doesNotMatch(workbench, /tabEdit:/);
  assert.match(workbench, /tabWeb: '主页'/);
  assert.match(workbench, /tabWorkflow: '工作流'/);
  assert.match(workbench, /tabCustom: '工作台'/);
  assert.ok(nav.indexOf("setView('assets')") < nav.indexOf("setView('workflow')"));
  assert.ok(nav.indexOf("setView('workflow')") < nav.indexOf("setView('custom')"));
  assert.match(workbench, /label: '深色'/);
  assert.match(workbench, /label: '浅色'/);
  assert.doesNotMatch(workbench, /midnight|film|amethyst|sakura/);
  assert.equal(nav.indexOf("setView('board')"), -1);
  assert.match(workbench, /tabCanvases: '画布工程'/);
  assert.doesNotMatch(workbench, /tabBoard:/);
  assert.match(workbench, /loadAssets/);
  assert.match(workbench, /wrc-canvas-pick/);
  assert.match(workbench, /pointerdown/);
  assert.match(workbench, /onDoubleClick=\{\(\) => setAssetOpen\(item\)\}/);
  assert.match(workbench, /wrc-asset-detail/);
  assert.match(workbench, /wrc-asset-prompt/);
  assert.match(workbench, /wrc-asset-prompt-line/);
  assert.match(workbench, /<video/);
  assert.match(workbench, /\/workrally\/assets\/play\?id=/);
  assert.match(workbench, /wrc-asset-search/);
  assert.match(workbench, /wrc-page-input/);
  assert.match(workbench, /wrc-download/);
  assert.match(workbench, /\/workrally\/assets\/file\?id=/);
  assert.match(workbench, /material_canvas_project|canvasId/);
  assert.match(workbench, /wrc-canvas-editor/);
  assert.match(workbench, /createCanvas/);
  assert.match(workbench, /newCanvas/);
});

test('主面板：刷新全部入口紧挨 WorkRally logo，并走宿主缓存刷新接口', () => {
  const workbench = readFileSync(new URL('../src/client/Workbench.js', import.meta.url), 'utf8');
  const store = readFileSync(new URL('../src/client/store.js', import.meta.url), 'utf8');
  const brand = workbench.indexOf('className="wrc-brand"');
  const button = workbench.indexOf('wrc-refresh-all');
  assert.ok(brand > 0 && button > brand, '按钮必须排在 logo 之后');
  assert.ok(button - brand < 600, '按钮应与 logo 同处左侧分组');
  assert.match(workbench, /plaza\.refresh\(\)/);
  assert.match(workbench, /refreshCanvases\(false\)/);
  assert.match(store, /'\/workrally\/refresh'/);
});

test('灵感草稿：与开放平台页复制格式一致，去掉统一引导句，只生成文字', () => {
  const draft = ideaDraft({
    title: '游乐园定格',
    images: ['https://zenvideo.gtimg.com/a.png', 'https://zenvideo.gtimg.com/b.png'],
    prompt: '请使用 WorkRally 按以下提示词生成视频：镜头一',
  });
  assert.equal(draft, '请用 WorkRally 生成：游乐园定格\n\nReference media:\n- [Reference 1](https://zenvideo.gtimg.com/a.png)\n- [Reference 2](https://zenvideo.gtimg.com/b.png)\n\n镜头一');
  assert.equal(ideaDraft({ title: 'T', images: [], prompt: 'P' }), '请用 WorkRally 生成：T\n\nP');
});

test('前端授权打开：只允许 WorkRally HTTPS 链接，透传 openInClient 并处理弹窗拦截', async () => {
  const opened = [];
  const win = {
    open(url, target, features) {
      opened.push({ url, target, features });
      return { closed: false };
    },
  };
  assert.equal(openAuthorizeUrl('https://workrally.qq.com/zenstudio/oauth/authorize?state=1', win), true);
  assert.equal(opened.length, 1);
  assert.equal(opened[0].target, '_blank');
  assert.equal(opened[0].features, 'noopener,noreferrer');

  assert.equal(openAuthorizeUrl('https://evil.example.com/oauth', win), false);
  assert.equal(openAuthorizeUrl('http://workrally.qq.com/oauth', win), false);
  assert.equal(openAuthorizeUrl('javascript:alert(1)', win), false);
  assert.equal(opened.length, 1);

  assert.equal(openAuthorizeUrl('https://workrally.qq.com/oauth', { open: () => null }), false);

  const requests = [];
  const mockFetch = async (url, init) => {
    requests.push({ url, body: JSON.parse(init.body) });
    return { ok: true, status: 200, json: async () => ({ status: 'authorizing', openInClient: true, authorizeUrl: 'https://workrally.qq.com/oauth' }) };
  };
  await loginAccount({ openInClient: true, fetchImpl: mockFetch });
  await reloginAccount({ openInClient: false, fetchImpl: mockFetch });
  assert.deepEqual(requests, [
    { url: '/workrally/account/login', body: { openInClient: true } },
    { url: '/workrally/account/relogin', body: { openInClient: false } },
  ]);
});
