import assert from 'node:assert/strict';
import { test, beforeEach } from 'node:test';
import { listTasks, observeToolResult, refreshTasks, resetDesk, stopDesk } from '../src/desk.js';
import { listGallery, resetGallery } from '../src/gallery.js';
import { normalizeToolResult } from '../src/mcp.js';

const get = 'mcp__workrally__canvas_get_task';
const observe = (result, id = 's', name = 'mcp__workrally__canvas_generate_image') =>
  observeToolResult({ name, arguments: {}, agent: { session: { id } } }, result);
const host = read => ({ tools: {
  getAll: () => [{ name: get }],
  execute: async ({ calls: [call] }) => {
    assert.equal(call.name, get);
    const result = await read(JSON.parse(call.arguments).task_id);
    return { results: [{ callId: call.id, result }] };
  },
} });
beforeEach(() => { resetDesk(); resetGallery(); });

test('轮换查询超过 30 条的任务，并发刷新共享同一批请求', async () => {
  const ids = Array.from({ length: 61 }, (_, i) => String(i));
  observe({ task_ids: ids });
  const seen = [];
  const ctx = host(id => {
    seen.push(id);
    return { task_id: id, status: 'running', progress: 0.75 };
  });
  const first = refreshTasks(ctx, 's');
  assert.equal(first, refreshTasks(ctx, 's'));
  await first;
  assert.equal(seen.length, 30);
  await refreshTasks(ctx, 's');
  await refreshTasks(ctx, 's');
  assert.deepEqual(new Set(seen), new Set(ids));
  assert.ok(listTasks('s').every(row => row.progress === 75));
});

test('超出容量时只回收已结束记录，同时移除查找索引', () => {
  const ids = Array.from({ length: 304 }, (_, i) => String(i));
  observe({ task_ids: ids });
  assert.equal(listTasks('s').length, 304);
  observe({ tasks: ids.slice(0, 5).map(task_id => ({ task_id, status: 'success' })) }, 's', get);
  assert.deepEqual(listTasks('s').map(row => row.taskId), ids.slice(4).reverse());
  observe({ task_ids: [0] });
  assert.equal(listTasks('s')[0].taskId, '0');
  assert.equal(listTasks('s').length, 300);
  observe({ task_ids: [0] }, 'other');
  observe({ task_ids: [0] }, 's', 'mcp__workrally1__canvas_generate_video');
  assert.equal(listTasks('other').length, 1);
  assert.equal(listTasks('s').length, 301);
});

test('旧宿主忽略 abort 并在重载后返回，不能污染新会话记录', async () => {
  const started = Promise.withResolvers();
  const delayed = Promise.withResolvers();
  observe({ task_id: 't' });
  const job = refreshTasks(host(() => { started.resolve(); return delayed.promise; }), 's');
  await started.promise;
  stopDesk();
  resetDesk();
  observe({ task_id: 't' });
  delayed.resolve({ task_id: 't', status: 'success', assets: [{ url: 'https://cdn.workrally.qq.com/old.png' }] });
  await job;
  assert.deepEqual(listGallery('s'), []);
  assert.equal(listTasks('s')[0].status, 'submitted');
});

test('兼容 JSON 代码围栏和缩进，忽略过大文本', () => {
  const content = ['```JSON\n {"id": 0}\n  ```', ' '.repeat(20000) + '{"ok":true}', '{"x":"' + 'x'.repeat(1000000) + '"}'];
  assert.deepEqual(normalizeToolResult({ content: content.map(text => ({ type: 'text', text })) }).payloads,
    [{ id: 0 }, { ok: true }]);
});
