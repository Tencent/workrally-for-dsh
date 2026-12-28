import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import React from 'react';
import { act, create } from 'react-test-renderer';

// 运行发布包里的真实 React 组件，替换 DSH 插槽、定时器和 HTTP 边界。
async function mount(t, load, saved = {}, { host = {}, variant = 'page', navigator, byId = {} } = {}) {
  const intervals = new Map();
  const storage = new Map(Object.entries({ 'wr-active-view': 'library', ...saved }));
  let entry, Panel, tree;
  const window = Object.assign(new EventTarget(), {
    __ModuleLoader__: { load(value) { entry = value; } },
    setInterval(fn, ms) { intervals.set(ms, fn); return ms; },
    clearInterval(ms) { intervals.delete(ms); },
    setTimeout() {}, clearTimeout() {},
    localStorage: { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value) },
  });
  const document = Object.assign(new EventTarget(), { getElementById: () => true });
  const calls = [];
  const fetch = async (url, init) => {
    calls.push(url);
    const result = await load(url, init);
    return result instanceof Response ? result : { ok: true, json: async () => result || {} };
  };
  vm.runInNewContext(readFileSync(new URL('../lib/client.js', import.meta.url), 'utf8'), {
    window, document, fetch, URL, URLSearchParams, AbortController, console, File, navigator,
  });
  const plugin = entry.factory(id => id === 'react' ? React : { Button: 'button', StateDot: 'span' });
  plugin.apply({
    slots: {
      inject(name, cb) { cb(); },
      register(slot, component) { if (slot.name === 'main') Panel = component; },
    },
    inject() {}, on() {},
    get: name => name === 'sessions' ? { getSnapshot: () => ({ byId }) } : undefined,
  });
  const panel = id => React.createElement(Panel, { sessionId: id, variant, host });
  await act(async () => { tree = create(panel('one')); });
  t.after(async () => { await act(async () => tree.unmount()); });
  return {
    calls, storage,
    bridge: () => intervals.get(800)(),
    find: cls => tree.root.findAll(node => node.props.className?.split(' ').includes(cls)),
    change: (node, value) => act(async () => node.props.onChange({ target: { value } })),
    tab: i => act(async () => tree.root.findAllByProps({ role: 'tab' })[i].props.onClick()),
    nodes: type => tree.root.findAllByType(type),
    tabs: () => tree.root.findAllByProps({ role: 'tab' }),
    titles: () => tree.root.findAllByProps({ className: 'wrc-tile' }).map(node => node.props.title),
    click: (className, i = 0) => act(async () => { tree.root.findAll(node => node.props.className?.split(' ').includes(className))[i].props.onClick(); }),
    switchTo: id => act(async () => { tree.update(panel(id)); }),
    poll: () => intervals.get(4000)(),
  };
}

const snapshot = id => ({ items: [{ id, mediaType: 'image', src: '/image', prompt: id }] });

test('真实面板切换所有主标签，中文默认页和模板卡片均可渲染', async t => {
  const app = await mount(t, url => url.includes('/plaza') ? {
    collections: [{ id: 'c', title: '示例', items: [{ title: '模板', id: 't', prompt: '画一个圆' }] }],
  } : snapshot('one'));
  assert.deepEqual(app.titles(), ['one']);
  assert.equal(app.tabs().length, 7);
  for (let i = 0; i < 7; i++) {
    await act(async () => { app.tabs()[i].props.onClick(); });
    assert.equal(app.tabs()[i].props['data-on'], '1');
    if (i === 1) {
      await app.click('wrc-item-pick');
      await app.click('wrc-asset-detail-close');
    }
  }
});

test('轮询合并，手动刷新抢占慢请求，切换会话后忽略旧刷新结果', async t => {
  const delayed = Promise.withResolvers();
  const manual = Promise.withResolvers();
  let reads = 0;
  const app = await mount(t, url => {
    if (url.endsWith('session=one')) return reads++ ? delayed.promise : snapshot('one');
    if (url.endsWith('session=two')) return snapshot('two');
    if (url.endsWith('/studio/refresh')) return manual.promise;
  });
  await act(async () => { app.poll(); app.poll(); });
  assert.equal(reads, 2);
  await app.click('wrc-refresh-all');
  assert.ok(app.calls.includes('/workrally/studio/refresh'));
  await app.switchTo('two');
  assert.deepEqual(app.titles(), ['two']);
  await act(async () => {
    manual.resolve(snapshot('old manual'));
    delayed.resolve(snapshot('old poll'));
  });
  assert.deepEqual(app.titles(), ['two']);
});

test('没有会话时刷新仍可获取连接状态，不发起空会话任务刷新', async t => {
  const app = await mount(t, () => ({}));
  await app.switchTo('');
  await app.click('wrc-refresh-all');
  assert.equal(app.calls.filter(url => url.endsWith('studio?session=')).length, 2);
  assert.ok(!app.calls.includes('/workrally/studio/refresh'));
});

test('默认参数锁定启用后保存选项，预览与下拉值一致，旧模式不存在时回退', async t => {
  const app = await mount(t, () => ({}), { 'wr-video-node': '{"mode":"obsolete"}', 'wr-image-node': 'bad' });
  await app.click('wrc-rail-tool-btn');
  assert.equal(app.nodes('select')[5].props.value, 'Text');
  const aspect = app.nodes('select')[2];
  const ratio = aspect.findAllByType('option').at(-1).props.value;
  await act(async () => { aspect.props.onChange({ target: { value: ratio } }); });
  await app.click('wrc-lock-btn');
  assert.ok(app.nodes('select').slice(0, 5).every(select => select.props.disabled));
  assert.equal(app.storage.get('wr-lock-image'), '1');
  assert.equal(app.storage.get('wr-specs-enabled'), '1');
  assert.equal(JSON.parse(app.storage.get('wr-image-node')).aspect, ratio);
  assert.ok(app.nodes('code')[0].children.join('').includes('比例 ' + ratio));
  await app.click('wrc-lock-btn');
  assert.equal(app.nodes('select')[0].props.disabled, false);
});

function chat(draft = '') {
  const received = [];
  const input = {
    state: { getSnapshot: () => ({ draft }) },
    setDraft(value) { draft = value; },
    addAttachments(ids) { received.push([...ids]); return true; },
  };
  const host = {
    sessions: { binding: () => ({ ctx: input }) },
    conversation: {
      input: { for: ctx => ctx },
      createDrafts: (sid, files) => files.map(file => ({ id: sid + '/' + file.name })),
    },
  };
  return { host, input, received, read: () => draft };
}
const library = {
  connection: { status: 'connected' },
  items: ['A', 'B', 'C'].map(id => ({ id, prompt: id, mediaType: 'image', src: '/workrally/file/' + id })),
};
const loadLibrary = url => url.includes('/file/') ? new Response(new Blob(['x'], { type: 'image/png' })) : library;

test('右栏首次落在片库，与主面板分别记忆，空筛选可清除且任务仍可展开', async t => {
  const tasks = ['running', 'queued', 'unknown', 'failed'].map((status, id) => ({ id, status, error: status === 'failed' ? 'failed' : '' }));
  const app = await mount(t, () => ({ ...library, tasks }), { 'wr-active-view': 'assets' }, { variant: 'pane' });
  assert.equal(app.tabs()[2].props['aria-selected'], true);
  assert.equal(app.find('wr-task').length, 2);
  assert.equal(app.find('wr-task__error')[0].children[0], 'failed');
  await app.click('wr-task-all');
  assert.equal(app.find('wr-task').length, 4);
  await app.click('wr-task-toggle');
  assert.equal(app.find('wr-task').length, 0);
  await app.change(app.nodes('input').find(n => n.props.placeholder === '搜索提示词或模型'), 'none');
  assert.equal(app.titles().length, 0);
  await act(async () => app.nodes('button').find(n => n.children[0] === '清除筛选').props.onClick());
  assert.equal(app.titles().length, 3);
  await app.tab(1);
  assert.equal(app.storage.get('wr-active-view-pane'), 'plaza');
  assert.equal(app.storage.get('wr-active-view'), 'assets');
});

test('快速创作在页面间保留输入，追加原草稿并按类型应用参数，分镜不带模型参数', async t => {
  const channel = chat('原文');
  const app = await mount(t, () => ({}), { 'wr-active-view': 'plaza', 'wr-specs-enabled': '1' }, channel);
  const field = () => app.nodes('textarea')[0];
  assert.ok(app.find('wrc-compose-submit')[0].props.disabled);
  await app.change(field(), '雪地列车');
  await app.tab(2);
  await app.tab(1);
  assert.equal(field().props.value, '雪地列车');
  await app.click('wrc-compose-submit');
  assert.match(channel.read(), /^原文\n\n请用 WorkRally 生成图片：\n雪地列车\n\n【当前图片参数】/);
  assert.equal(field().props.value, '');
  await act(async () => app.find('wrc-compose-modes')[0].findAllByType('button')[2].props.onClick());
  await app.click('wrc-example');
  await app.click('wrc-compose-submit');
  const storyboard = channel.read().split('请写一份分镜脚本')[1];
  assert.match(storyboard, /末班列车/);
  assert.doesNotMatch(storyboard, /参数】/);
  await app.change(field(), '私有创意');
  await app.switchTo('two');
  assert.equal(field().props.value, '');
});

test('模板编辑失败保留原地重试，成功使用修改后的正文，重开仍显示原模板', async t => {
  const channel = chat();
  const load = () => ({ collections: [{ id: 't', title: '旅行', items: [{ id: 's', title: '海上', prompt: '原版' }] }] });
  const app = await mount(t, load, { 'wr-active-view': 'plaza' }, channel);
  await app.click('wrc-item-pick');
  const editor = () => app.find('wrc-template-editor')[0];
  assert.equal(editor().props.value, '原版');
  await app.change(editor(), '改成山间');
  const write = channel.input.setDraft;
  channel.input.setDraft = () => { throw new Error('忙'); };
  await app.click('wrc-act--primary');
  assert.equal(editor().props.value, '改成山间');
  channel.input.setDraft = write;
  await app.click('wrc-act--primary');
  assert.equal(channel.read(), '改成山间');
  await app.click('wrc-item-pick');
  assert.equal(editor().props.value, '原版');
});

test('首尾帧限定两张，交换顺序后一次挂载，写入文字失败后重试不重复挂图', async t => {
  const channel = chat();
  const app = await mount(t, loadLibrary, {}, channel);
  const locked = () => app.find('wrc-tray-submit')[0].props.disabled;
  await app.click('wrc-tile-tray', 0);
  await app.change(app.nodes('select')[0], 'first-last');
  assert.equal(locked(), true);
  await app.click('wrc-tile-tray', 1);
  assert.equal(locked(), false);
  await app.click('wrc-tile-tray', 2);
  assert.equal(locked(), true);
  await app.click('wrc-tray-remove', 2);
  await app.click('wrc-swap');
  await app.change(app.find('wrc-tray-note')[0], '慢推');
  const write = channel.input.setDraft;
  channel.input.setDraft = () => { throw new Error('忙'); };
  await act(() => app.find('wrc-tray-submit')[0].props.onClick());
  assert.deepEqual(channel.received, [['one/B.png', 'one/A.png']]);
  assert.ok(app.find('wrc-tray-remove')[0].props.disabled);
  channel.input.setDraft = write;
  await act(() => app.find('wrc-tray-submit')[0].props.onClick());
  assert.equal(channel.received.length, 1);
  assert.match(channel.read(), /参考 1：B.*\n- 参考 2：A[\s\S]*慢推/);
  assert.equal(app.find('wrc-tray').length, 0);
});

test('切换会话取消创作篮交付并重置备注和模式，旧下载返回不影响新会话', async t => {
  const delayed = Promise.withResolvers();
  const channel = chat();
  const app = await mount(t, url => url.includes('/file/') ? delayed.promise : library, {}, channel);
  await app.click('wrc-tile-tray', 0);
  await app.click('wrc-tile-tray', 1);
  await app.change(app.nodes('select')[0], 'first-last');
  await app.change(app.find('wrc-tray-note')[0], 'A 的注释');
  await app.click('wrc-tray-submit');
  assert.ok(app.find('wrc-tray-submit')[0].props.disabled);
  await app.switchTo('two');
  assert.equal(app.find('wrc-tray').length, 0);
  await app.click('wrc-tile-tray', 2);
  await act(async () => delayed.resolve(loadLibrary('/file/A')));
  assert.equal(app.find('wrc-tray-thumb').length, 1);
  assert.equal(app.find('wrc-tray-note')[0].props.value, '');
  assert.equal(app.nodes('select')[0].props.value, 'multi-ref');
  assert.equal(channel.read(), '');
  assert.deepEqual(channel.received, []);
});

test('无会话时复制保留正文，历史会话和不唯一的主视图不会消费桥接草稿', async t => {
  let copied;
  const byId = { a: { id: 'a', retainedBy: { sidebar: 1 } }, b: { id: 'b' } };
  const app = await mount(t, () => ({}), { 'wr-active-view': 'plaza' }, {
    navigator: { clipboard: { writeText(text) { copied = text; } } }, byId,
  });
  await app.switchTo('');
  await app.change(app.nodes('textarea')[0], '夜光列车');
  await app.click('wrc-compose-submit');
  assert.match(copied, /夜光列车/);
  assert.equal(app.nodes('textarea')[0].props.value, '夜光列车');
  const before = app.calls.length;
  app.bridge();
  byId.a.retainedBy.mainView = 1;
  byId.b.retainedBy = { mainView: 1 };
  app.bridge();
  assert.equal(app.calls.length, before);
  delete byId.a.retainedBy.mainView;
  app.bridge();
  assert.equal(app.calls.length, before + 1);
});

test('工作流写入被拒时维持待办，成功后才修改步骤进度', async t => {
  const channel = chat();
  const app = await mount(t, () => ({}), { 'wr-active-view': 'workflow' }, channel);
  const execute = () => act(async () => app.nodes('button').find(node => node.children[0] === '写入此步').props.onClick());
  const write = channel.input.setDraft;
  channel.input.setDraft = () => { throw new Error('未就绪'); };
  const before = [...app.storage];
  await execute();
  assert.deepEqual([...app.storage], before);
  channel.input.setDraft = write;
  await execute();
  assert.ok(channel.read());
  assert.ok([...app.storage.values()].some(value => value.includes('"status":"running"')));
});
