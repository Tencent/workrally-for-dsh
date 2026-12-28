// node scripts/bench-gallery.mjs [path/to/another/checkout] — 单进程、合成数据、无网络。
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const src = pathToFileURL(resolve(process.argv[2] || '.', 'src') + '/');
const { loadGallery } = await import(new URL('gallery.js', src));
const { loadDesk, listTasks, getStudio } = await import(new URL('desk.js', src));
const { buildLineage } = await import(new URL('lineage.js', src));

async function measure(label, operation, check) {
  const times = [];
  for (let i = 0; i < 12; i++) {
    const start = performance.now();
    const result = await operation();
    if (i >= 3) times.push(performance.now() - start);
    check(result);
  }
  console.log(label, 'median ms', times.sort((a, b) => a - b)[4].toFixed(3));
}

const root = mkdtempSync(join(tmpdir(), 'wr-bench-'));
try {
  const tasks = Array.from({ length: 300 }, (_, i) => ({
    id: String(i), taskId: String(i), sessionId: 's0', serverName: 'workrally', status: 'success',
  }));
  const items = Array.from({ length: 30000 }, (_, i) => ({
    ...tasks[i % tasks.length], id: String(i), sessionId: 's' + Math.floor(i / 300),
    url: 'https://cdn.workrally.qq.com/' + i + '.png',
  }));
  writeFileSync(join(root, 'gallery.json'), JSON.stringify({ version: 2, items }));
  writeFileSync(join(root, 'tasks.json'), JSON.stringify({ version: 1, tasks }));
  loadDesk(join(root, 'tasks.json'));
  const check = rows => {
    assert.equal(rows.length, tasks.length);
    assert.ok(rows.every((task, i) => task.assets.length === 1 && task.assets[0].url === items[i].url));
  };
  const cold = performance.now();
  loadGallery(join(root, 'gallery.json'));
  const first = await getStudio({}, 's0');
  console.log('loadGallery + first getStudio (offline) ms', (performance.now() - cold).toFixed(3));
  check(first.tasks);
  await measure('listTasks (300 tasks, 30k assets)', () => listTasks('s0'), check);
  await measure('getStudio (same store, offline)', () => getStudio({}, 's0'), result => {
    check(result.tasks);
    assert.equal(result.items.length, 300);
  });
  const chain = items.slice(0, 2000).map((item, i) => ({
    ...item, sessionId: 's0', sources: i ? [items[i - 1].url] : [],
  }));
  await measure('buildLineage (2k chain)', () => buildLineage(chain), result => {
    assert.deepEqual(result.sessions[0].chains, [chain]);
  });
} finally {
  rmSync(root, { recursive: true, force: true });
}
