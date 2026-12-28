import assert from 'node:assert/strict';
import test from 'node:test';
import { setImmediate } from 'node:timers/promises';
import { copyText } from '../src/client/clipboard.js';
import { loadUntilCleanup, localUrl, normalizePort } from '../src/client/workbenchRequests.js';

test('切换模板或探测端口后，迟到的成功和失败回调都不能覆盖新结果', async () => {
  const events = [];
  const requests = new Map();
  const load = (key, { signal }) => {
    const task = Promise.withResolvers();
    requests.set(key, { ...task, signal });
    return task.promise;
  };
  const start = key => loadUntilCleanup(load, key, result => events.push(result), err => events.push(err.message));
  const closeA = start('A');
  closeA();
  const closeB = start('B');
  closeB();
  start('C');
  assert.ok(requests.get('A').signal.aborted);
  requests.get('C').resolve('C');
  await setImmediate();
  requests.get('B').reject(new Error('B'));
  requests.get('A').resolve('A');
  await setImmediate();
  assert.deepEqual(events, ['C']);
});

test('本地编辑器端口与地址校验，保留已有本地服务路径', () => {
  for (const port of ['1024', '65526']) assert.equal(normalizePort(port, 4173), Number(port));
  for (const port of ['', '1023', '65527', '4173.1']) assert.equal(normalizePort(port, 4173), 4173);
  const studio = 'http://127.0.0.1:4173/studio/';
  assert.equal(localUrl(studio, 4173), studio);
  for (const invalid of ['invalid', 'http://127.0.0.1:4173@example.com/', 'https://example.com/']) {
    assert.equal(localUrl(invalid, 4173), 'http://127.0.0.1:4173/');
  }
});

test('桌面环境没有 Clipboard API 或写入被拒时降级复制，失败不误报成功', async t => {
  const original = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
  t.after(() => {
    if (original) Object.defineProperty(navigator, 'clipboard', original);
    else delete navigator.clipboard;
    delete globalThis.document;
  });
  let removed = 0;
  let done = 0;
  const area = { style: {}, select() {}, remove() { removed++; } };
  globalThis.document = {
    createElement: () => area, body: { appendChild() {} }, execCommand: () => true,
  };
  Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });
  assert.equal(await copyText('草稿', () => done++), true);
  assert.equal(area.value, '草稿');
  Object.defineProperty(navigator, 'clipboard', { value: { async writeText() { throw new Error('拒绝写入'); } } });
  document.execCommand = () => false;
  assert.equal(await copyText('草稿', () => done++), false);
  assert.equal(removed, 2);
  assert.equal(done, 1);
});
