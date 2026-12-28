import assert from 'node:assert/strict';
import test from 'node:test';

import { attachToSession, mediaTypeFromBytes } from '../src/client/place.js';
import { buildTrayPrompt } from '../src/client/stagingTray.js';
import {
  consumePendingDraft, emptyStudio, loadAssets, loadPlaza, loadStudio, probeOpenMotionStatus,
  refreshHostCaches, refreshStudio,
} from '../src/client/store.js';

test('工作台仅读取时合并同会话在途请求，完成、失败或刷新后重新读取', async () => {
  let calls = 0;
  const options = { fetchImpl: async () => Response.json({ items: [++calls] }) };
  const batch = await Promise.all(Array.from({ length: 100 }, () => loadStudio('a', options)));
  assert.equal(calls, 1);
  assert.ok(batch.every(studio => studio.items[0] === 1));
  await Promise.all([loadStudio('a', options), loadStudio('b', options)]);
  assert.equal(calls, 3);
  await Promise.all([refreshStudio('a', options), refreshStudio('a', options)]);
  await Promise.all([consumePendingDraft(options), consumePendingDraft(options)]);
  assert.equal(calls, 7);
  const bad = { fetchImpl: async () => { calls++; return new Response('bad'); } };
  await assert.rejects(loadStudio('a', bad));
  await assert.rejects(loadStudio('a', bad));
  assert.equal(calls, 9);
  assert.throws(() => emptyStudio().items.push({}));
});

test('刷新期间旧请求晚到，不覆盖同路径的新在途请求', async () => {
  const first = Promise.withResolvers();
  const next = Promise.withResolvers();
  const responses = [first.promise, Response.json({}), next.promise];
  const options = { fetchImpl: () => responses.shift() };
  const old = loadPlaza(options);
  await refreshHostCaches(options);
  const fresh = loadPlaza(options);
  first.resolve(Response.json({ collections: [1] }));
  assert.deepEqual(await old, [1]);
  const joined = loadPlaza(options);
  next.resolve(Response.json({ collections: [2] }));
  assert.deepEqual(await Promise.all([fresh, joined]), [[2], [2]]);
  await assert.rejects(refreshHostCaches({ fetchImpl: async () => new Response('', { status: 404 }) }), { status: 404 });
});

test('各面板取消信号独立，JSON 读取期间取消不能被当作空结果', async () => {
  const first = new AbortController();
  const second = new AbortController();
  const fetchImpl = async (_, { signal }) => ({
    ok: true,
    json: async () => {
      if (signal === first.signal) first.abort();
      return { items: [1], assets: [1] };
    },
  });
  const one = loadStudio('s', { signal: first.signal, fetchImpl });
  const two = loadStudio('s', { signal: second.signal, fetchImpl });
  await assert.rejects(one, { name: 'AbortError' });
  assert.deepEqual((await two).items, [1]);
  await assert.rejects(loadAssets({ signal: first.signal, fetchImpl }), { name: 'AbortError' });
  await assert.rejects(probeOpenMotionStatus(4173, { signal: first.signal, fetchImpl }), { name: 'AbortError' });
});

test('OpenMotion 仅使用本地服务地址，失败回落到宿主，保留查询参数', async () => {
  const local = await probeOpenMotionStatus(4173, {
    fetchImpl: async () => Response.json({ studioUrl: 'http://127.0.0.1:4180/studio?q=1' }),
  });
  assert.equal(local.studioUrl, 'http://127.0.0.1:4180/studio/?q=1');
  const fallback = await probeOpenMotionStatus(4173, {
    fetchImpl: async path => path === '/openmotion-dsh/status'
      ? Response.json({ studioUrl: 'http://127.0.0.1:4173@example.org/' })
      : Response.json({ online: false }),
  });
  assert.equal(fallback.online, false);
});

test('附件下载限宿主媒体路由，输入框拒收或抛错都要释放临时附件', async () => {
  let released = 0;
  let requested = 0;
  const input = { addAttachments: () => false };
  const host = {
    sessions: { binding: () => ({}) },
    conversation: {
      input: { for: () => input },
      createDrafts: () => [{ id: 'id' }],
      releaseDraftAttachments: () => { released++; },
    },
  };
  const attach = src => attachToSession(host, 's', { src }, async () => {
    requested++;
    return new Response(new Blob(['png'], { type: 'image/png' }));
  });
  await assert.rejects(attach('//example.org/workrally/file/a'), /文件地址/);
  await assert.rejects(attach('/workrally/file/../draft/Consume'), /文件地址/);
  assert.equal(requested, 0);
  await assert.rejects(attach('/workrally/file/a?session=s'), /输入框正忙/);
  input.addAttachments = async () => { throw new Error('closed'); };
  await assert.rejects(attach('/workrally/assets/file?id=a'), /closed/);
  assert.equal(released, 2);
  assert.equal(mediaTypeFromBytes(new TextEncoder().encode('RIFF1234WAVE')), '');
  assert.equal(mediaTypeFromBytes(new TextEncoder().encode('RIFF1234WEBP')), 'image/webp');
});

test('创作篮容忍空条目并回落到默认模式', () => {
  assert.equal(buildTrayPrompt({ items: [null, { title: 'test' }], mode: 'constructor' }),
    buildTrayPrompt({ items: [{ title: 'test' }] }));
});
