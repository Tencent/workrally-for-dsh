import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import test from 'node:test';
import { cachedRead } from '../src/feed.js';
import { readBody } from '../src/readBody.js';
import { probeOpenMotionStudio } from '../src/openmotion.js';

test('缓存失效时旧响应不覆盖新数据，也不解除新一轮请求合并', async () => {
  const pending = [];
  const cache = cachedRead(() => {
    const task = Promise.withResolvers();
    pending.push(task);
    return task.promise;
  });
  const stale = cache.read();
  cache.reset();
  const current = cache.read();
  pending[0].resolve('old');
  assert.equal(await stale, 'old');
  const shared = cache.read();
  assert.equal(pending.length, 2);
  pending[1].resolve('new');
  assert.deepEqual(await Promise.all([current, shared, cache.read()]), ['new', 'new', 'new']);
  cache.reset();
  const slow = cache.read();
  cache.reset();
  const fast = cache.read();
  pending[3].resolve('fresh');
  await fast;
  pending[2].resolve('late');
  await slow;
  assert.equal(await cache.read(), 'fresh');
});

test('缓存过期后上游暂时离线使用上次结果，手动清空后不再沿用', async () => {
  const cache = cachedRead(async value => {
    if (!value) throw new Error('offline');
    return value;
  }, 0);
  await cache.read('one');
  assert.equal(await cache.read(), 'one');
  cache.reset();
  await assert.rejects(cache.read(), /offline/);
  assert.equal(await cache.read('two'), 'two');
});

test('JSON 流按字节限制大小，支持跨块 UTF-8，拒绝不完整内容', async () => {
  const bytes = Buffer.from('{"name":"画布"}');
  assert.deepEqual(await readBody(Readable.from([bytes.subarray(0, 10), bytes.subarray(10)]), bytes.length), { name: '画布' });
  await assert.rejects(readBody(Readable.from([bytes]), bytes.length - 1), { status: 413 });
  await assert.rejects(readBody(Readable.from(['{'])), { status: 400 });
  assert.deepEqual(await readBody(Readable.from([])), {});
});

test('OpenMotion 健康检查不跟随重定向，仅使用本机工作台地址', async () => {
  const probe = async studioUrl => probeOpenMotionStudio(4173, async (url, init) => {
    assert.equal(init.redirect, 'error');
    assert.equal(url, 'http://127.0.0.1:4173/api/health');
    return { ok: true, json: async () => ({ service: 'motion-preview', studioUrl }) };
  });
  const local = 'http://127.0.0.1:4180/studio/';
  assert.equal((await probe(local)).studioUrl, local);
  assert.equal((await probe('https://example.org/')).studioUrl, 'http://127.0.0.1:4173/');
});

test('画布超过五页仍可读全，重复页及时停止，后续请求失败不会冒充完整列表', async () => {
  const { readNativeCanvases } = await import('../src/mcp.js');
  const pages = [];
  const host = getPage => ({ tools: {
    getAll: () => [{ name: 'mcp__workrally__canvas_manage' }],
    execute: async ({ calls: [call] }) => {
      const { page } = JSON.parse(call.arguments);
      pages.push(page);
      return { results: [{ callId: call.id, result: getPage(page) }] };
    },
  } });
  const rows = Array.from({ length: 501 }, (_, i) => ({ id: String(i), title: '画布 ' + i }));
  const full = await readNativeCanvases(host(page => ({
    page_info: { total: rows.length }, list: rows.slice((page - 1) * 100, page * 100),
  })));
  assert.equal(full.total, 501);
  assert.equal(full.projects.at(-1).id, '500');
  assert.deepEqual(pages, [1, 2, 3, 4, 5, 6]);
  pages.length = 0;
  const first = { list: rows.slice(0, 2), page_info: { total: 501 } };
  assert.equal((await readNativeCanvases(host(() => first))).total, 2);
  assert.deepEqual(pages, [1, 2]);
  await assert.rejects(readNativeCanvases(host(page => page === 1 ? first : { isError: true })));
});

test('媒资选择时子项编号独立，空搜索结果可展示，流式读取失败释放 reader', async () => {
  const { normalizeCanvasAssets, pickAssetFileUrl } = await import('../src/mcp.js');
  const { readMedia } = await import('../src/media.js');
  const url = 'https://cdn.workrally.qq.com/example.png';
  const item = { asset_id: 0, children: [{ asset_id: 1, url }] };
  assert.equal(pickAssetFileUrl([item], 0), '');
  assert.equal(pickAssetFileUrl([item], 1), url);
  assert.deepEqual(normalizeCanvasAssets([]), { assets: [], total: 0, page: 1 });
  let cancelled = false;
  const body = new ReadableStream({
    start(controller) { controller.enqueue(new Uint8Array(65)); },
    cancel() { cancelled = true; },
  });
  await assert.rejects(readMedia(new Response(body), 64), { status: 413 });
  assert.equal(cancelled, true);
});
