import assert from 'node:assert/strict';
import test from 'node:test';
import { attachBatchToSession } from '../src/client/place.js';

const items = [
  { src: '/workrally/file/a?session=s', prompt: '首帧' },
  { src: '/workrally/assets/file?id=b', prompt: '尾帧' },
];
const image = () => new Response(new Blob(['png'], { type: 'image/png' }));

function setup() {
  const events = [];
  const input = {
    addAttachments(ids) { events.push(['attach', ids]); return true; },
    focus() { events.push(['focus']); },
  };
  const host = {
    sessions: { binding: id => id === 's' ? { ctx: input } : null },
    conversation: {
      input: { for: ctx => ctx },
      createDrafts(id, files) {
        events.push(['create', id, files.map(file => file.name)]);
        return files.map(file => ({ id: file.name }));
      },
      releaseDraftAttachments(drafts) { events.push(['release', drafts.map(d => d.id)]); },
    },
  };
  const attach = (fetchImpl = image, signal) => attachBatchToSession(host, 's', items, { fetchImpl, signal });
  return { host, input, events, attach };
}

test('第二张读取失败时没有残留，重试按选择顺序一次挂载整批', async () => {
  const { attach, events } = setup();
  await assert.rejects(attach(url => url === items[1].src ? new Response(null, { status: 413 }) : image()), /文件太大/);
  assert.deepEqual(events, []);
  await attach();
  const names = ['首帧.png', '尾帧.png'];
  assert.deepEqual(events, [['create', 's', names], ['attach', names], ['focus']]);
});

test('仅链接时不需要附件绑定，下载期间输入框关闭时不创建临时附件', async () => {
  const { host, attach, events } = setup();
  await attachBatchToSession({}, '', []);
  await assert.rejects(attach(() => {
    host.sessions.binding = () => null;
    return image();
  }), /输入框/);
  assert.deepEqual(events, []);
});

test('宿主拒收或抛错时释放整批，不聚焦', async () => {
  for (const reject of [() => false, async () => { throw new Error('closed'); }]) {
    const { input, attach, events } = setup();
    input.addAttachments = reject;
    await assert.rejects(attach(), /输入框正忙|closed/);
    const names = ['首帧.png', '尾帧.png'];
    assert.deepEqual(events, [['create', 's', names], ['release', names]]);
  }
});

test('宿主只返回部分临时附件时拒绝提交并释放', async () => {
  const { host, attach, events } = setup();
  host.conversation.createDrafts = () => [{ id: 'a' }];
  await assert.rejects(attach(), /输入框正忙/);
  assert.deepEqual(events, [['release', ['a']]]);
});

test('请求携带取消信号，取消后即使下载完成也不再读取下一张或写入', async () => {
  const { attach, events } = setup();
  const request = new AbortController();
  let reads = 0;
  const load = (_url, { signal }) => {
    assert.equal(signal, request.signal);
    reads++;
    request.abort();
    return image();
  };
  await assert.rejects(attach(load, request.signal), { name: 'AbortError' });
  await assert.rejects(attach(load, request.signal), { name: 'AbortError' });
  assert.equal(reads, 1);
  assert.deepEqual(events, []);
});

test('宿主已接收附件后取消，不抢新会话焦点，也不释放宿主附件', async () => {
  const { input, attach, events } = setup();
  const request = new AbortController();
  input.addAttachments = async () => { request.abort(); return true; };
  await assert.rejects(attach(image, request.signal), { name: 'AbortError' });
  assert.deepEqual(events, [['create', 's', ['首帧.png', '尾帧.png']]]);
});
