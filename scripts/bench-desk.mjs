/** Run against any checkout, without invoking DSH or reading its stores. */
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = resolve(process.argv[2] || '.');
const { configureDesk, listTasks, observeToolResult, resetDesk } = await import(pathToFileURL(join(root, 'src/desk.js')));
const folder = mkdtempSync(join(tmpdir(), 'workrally-bench-'));
const ids = Array.from({ length: 300 }, (_, i) => String(i));
const query = { tasks: ids.map(task_id => ({ task_id, progress: 42, status: 'running' })) };
const exec = (id, action, args) => ({
  agent: { session: { id } }, name: 'mcp__workrally__canvas_' + action, arguments: args,
});
const read = exec('session-0', 'get_task', { task_ids: ids });
try {
  for (const persist of [false, true]) {
    resetDesk();
    if (persist) configureDesk({ file: join(folder, 'tasks.json') });
    for (let i = 0; i < 5; i++) {
      observeToolResult(exec('session-' + i, 'generate_image', { prompt: 'city', model: 'test' }), { task_ids: ids });
    }
    for (const size of [1, 30, 300]) {
      const payload = { tasks: query.tasks.slice(0, size) };
      const times = [];
      for (let i = 0; i < 12; i++) {
        payload.tasks[0].progress = 40 + i;
        const start = performance.now();
        observeToolResult(read, payload);
        if (i >= 3) times.push(performance.now() - start);
        const rows = listTasks('session-0');
        assert.equal(rows.length, ids.length);
        assert.equal(rows.at(-1).progress, 40 + i);
        assert.equal(rows.filter(t => t.status === 'running').length, size);
        assert.equal(listTasks('session-1').at(-1).status, 'submitted');
      }
      console.log(persist ? 'disk' : 'memory', size, 'median ms:', times.sort((a, b) => a - b)[4].toFixed(4));
    }
  }
} finally {
  rmSync(folder, { recursive: true, force: true });
}
