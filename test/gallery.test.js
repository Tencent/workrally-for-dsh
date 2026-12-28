import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, renameSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import {
  assetsForTask, collectAssets, configureGalleryStore, listGallery, loadGallery, pickAssetDownloadUrl, reloadGalleryIfChanged,
  rememberGeneration, resetGallery,
} from '../src/gallery.js';
import { buildLineage } from '../src/lineage.js';

const url = id => 'https://cdn.workrally.qq.com/' + id;
const record = (assets, session = 's', server = 'workrally') => rememberGeneration(
  'mcp__' + server + '__canvas_generate_image', { prompt: '图' },
  { value: { structuredContent: { task_id: 't', assets } } }, session,
);
const lookup = () => assetsForTask('s', 'workrally', 't');

test('同一任务多张无编号成果保留次序，后补编号、会话隔离、重置都更新查询结果', () => {
  configureGalleryStore(null);
  resetGallery();
  record([{ url: url(1) }, { url: url(2) }]);
  assert.deepEqual(lookup().map(item => item.url), [url(2), url(1)]);
  record([{ url: url(1), asset_id: 'A' }]);
  record([{ url: url(3), asset_id: 'A' }], 'other');
  record([{ url: url(4), asset_id: 'A' }], 's', 'workrally1');
  assert.deepEqual(lookup().map(item => item.assetId), ['', 'A']);
  lookup()[0].url = 'changed';
  assert.equal(lookup()[0].url, url(2));
  assert.equal(listGallery('s').length, 3);
  resetGallery();
  assert.deepEqual(lookup(), []);
});

test('清单外部原子替换即便时间戳相同也刷新，损坏时保留快照且不覆盖原文件', t => {
  const dir = mkdtempSync(join(tmpdir(), 'wr-index-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'gallery.json');
  function replace(id) {
    writeFileSync(file + '.tmp', JSON.stringify({ version: 2, items: [{ id, sessionId: 's', taskId: 't', url: url(id) }] }));
    utimesSync(file + '.tmp', 100, 100);
    renameSync(file + '.tmp', file);
  }
  replace('a');
  loadGallery(file);
  assert.equal(lookup()[0].id, 'a');
  replace('b');
  assert.equal(reloadGalleryIfChanged(), true);
  assert.equal(lookup()[0].id, 'b');
  writeFileSync(file, '{broken');
  assert.equal(reloadGalleryIfChanged(), false);
  assert.equal(lookup()[0].id, 'b');
  record([{ url: url(3) }]);
  assert.equal(readFileSync(file, 'utf8'), '{broken');
  replace('c');
  assert.equal(reloadGalleryIfChanged(), true);
  assert.equal(lookup()[0].id, 'c');
});

test('深谱系不溢栈，同时存在普通根和环时保留所有成果及旁支', () => {
  const row = (id, ref) => ({ id, sessionId: 's', url: url(id), sources: [url(ref)] });
  const rows = Array.from({ length: 20000 }, (_, i) => row(i, i - 1));
  const { chains } = buildLineage([...rows, row('c', 'a'), row('a', 'b'), row('b', 'a')]).sessions[0];
  assert.deepEqual(chains[0], rows);
  assert.deepEqual(chains.slice(1).map(chain => chain.map(item => item.id)), [['a', 'c'], ['a', 'b']]);
});

test('数字零编号和任务继承有效，详情里嵌套的其他素材不串用', () => {
  const assets = [{ asset_id: 0, task_id: '', url: url(1) }];
  const [asset] = collectAssets([{ task_id: 0, assets }]);
  assert.equal(asset.taskId, '0');
  assert.equal(asset.assetId, '0');
  assert.equal(pickAssetDownloadUrl([{ asset_id: 0, assets: [{ asset_id: 1, url: url(2) }] }], 0), '');
});

test('详情和谱系按字符串编号或数字零双向关联，跳过未知编号和其他会话', async () => {
  const { resolveDerived, resolveSources } = await import('../src/client/format.js');
  const a = { id: 'a', sessionId: 's', url: url(1), assetId: 'A' };
  const b = { id: 'b', sessionId: 's', url: url(2), assetId: '0' };
  const c = { id: 'c', sessionId: 's', url: url(3), sources: ['A', { asset_id: 0 }, 'unknown'] };
  const other = { ...a, sessionId: 'other', id: 'x' };
  const items = [other, a, b, c];
  assert.deepEqual(resolveSources(c, items).map(row => row.itemId), ['a', 'b']);
  assert.deepEqual(resolveDerived(a, items).map(row => row.itemId), ['c']);
  assert.deepEqual(resolveDerived(b, items).map(row => row.itemId), ['c']);
  assert.deepEqual(resolveDerived(other, items), []);
  assert.deepEqual(buildLineage([b, c]).sessions[0].chains, [[b, c]]);
});
