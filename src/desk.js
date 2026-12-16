/**
 * 创作任务台账。只被动记录原生 DSH 会话中的 WorkRally 提交，
 * 并按用户的主动刷新读取已记录任务；从不提交生成，也不自动重试。
 */
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { assetsForTask, gallerySessions, listGallery, reloadGalleryIfChanged, rememberGeneration, sessionIdFromExec, sourceList, writeStore } from './gallery.js';
import { getConnection, isGenerationTool, isResultTool, normalizeToolResult, readNativeTask, workrallyTool } from './mcp.js';

const TERMINAL = new Set(['success', 'failed', 'cancelled']);
const STATUSES = new Set(['submitted', 'queued', 'running', 'success', 'failed', 'cancelled', 'unknown']);
const MAX_PER_SESSION = 300;
const MAX_TASKS = 1500;
const REFRESH_LIMIT = 30;
const REFRESH_TIMEOUT_MS = 20000;
const tasks = [];
const refreshing = new Map();
const controllers = new Set();
let storeFile = null;
let writable = true;

const clone = value => JSON.parse(JSON.stringify(value ?? null));
const keyOf = (sessionId, serverName, taskId) => `${sessionId}\u0000${serverName}\u0000${taskId}`;
const recordKey = task => keyOf(task.sessionId, task.serverName, task.taskId);
const defaultStoreFile = () => join(process.env.DSH_HOME || join(homedir(), '.dsh'), 'workrally-tasks-v1.json');
const saveTasks = () => { if (writable) writeStore(storeFile, { version: 1, tasks }); };
const shortError = value => String(value instanceof Error ? value.message : value || '').replace(/\s+/g, ' ').trim().slice(0, 300);
const findTask = (sessionId, serverName, taskId) => tasks.find(task => recordKey(task) === keyOf(sessionId, serverName, taskId));

export const configureDesk = (options = {}) => {
  if (options.file) storeFile = options.file;
  writable = true;
};

export const resetDesk = () => {
  tasks.length = 0;
  refreshing.clear();
};

/** 重启后保留运行中的任务；损坏或未来版本的清单只读，不覆盖。 */
export const loadDesk = (file) => {
  storeFile = file || storeFile || defaultStoreFile();
  tasks.length = 0;
  writable = true;
  if (!existsSync(storeFile)) return;
  try {
    const raw = JSON.parse(readFileSync(storeFile, 'utf8'));
    if (raw?.version !== 1 || !Array.isArray(raw.tasks)) throw new Error('不支持的任务清单版本');
    const seen = new Set();
    for (const task of raw.tasks) {
      if (typeof task?.taskId !== 'string' || typeof task.sessionId !== 'string' || typeof task.serverName !== 'string') continue;
      const key = recordKey(task);
      if (seen.has(key)) continue;
      seen.add(key);
      tasks.push({
        ...task,
        id: String(task.id || randomUUID()),
        status: STATUSES.has(task.status) ? task.status : 'unknown',
        progress: Number.isFinite(task.progress) ? task.progress : 0,
        error: typeof task.error === 'string' ? task.error : '',
        sources: Array.isArray(task.sources) ? task.sources : [],
      });
    }
  } catch (error) {
    writable = false;
    throw error;
  }
};

const mapStatus = (node) => {
  const text = String(node?.status ?? node?.state_name ?? '').toLowerCase();
  const state = Number(node?.state);
  if (/^(success|succeeded|completed|complete|done|finished)$/.test(text) || state === 4) return 'success';
  if (/^(failed|failure|error|timeout)$/.test(text) || state === 5) return 'failed';
  if (/^(cancelled|canceled)$/.test(text) || state === 6) return 'cancelled';
  if (/^(running|processing|in_progress|generating)$/.test(text) || state === 2) return 'running';
  if (/^(queued|queueing|pending|waiting)$/.test(text) || state === 1 || state === 3) return 'queued';
  if (text === 'submitted') return 'submitted';
  return '';
};

const progressOf = (node) => {
  const value = Number(node?.progress ?? node?.percent);
  if (!Number.isFinite(value)) return null;
  const percent = value > 0 && value < 1 ? value * 100 : value;
  return Math.round(Math.min(100, Math.max(0, percent)));
};

const idOf = value => (typeof value === 'string' || typeof value === 'number' ? String(value) : '');

/** 从提交或查询结果里取任务节点；只认明确的任务字段。 */
const taskNodes = (payloads) => {
  const nodes = [];
  for (const payload of payloads) {
    for (const entry of Array.isArray(payload?.task_ids) ? payload.task_ids : []) {
      if (entry && typeof entry === 'object') nodes.push({ id: idOf(entry.task_id ?? entry.taskId ?? entry.id), node: entry });
      else nodes.push({ id: idOf(entry), node: {} });
    }
    const own = idOf(payload?.task_id ?? payload?.taskId);
    if (own) nodes.push({ id: own, node: payload });
    for (const list of [payload?.tasks, payload?.task]) {
      for (const entry of Array.isArray(list) ? list : list ? [list] : []) {
        const id = idOf(entry?.task_id ?? entry?.taskId ?? entry?.id);
        if (id) nodes.push({ id, node: entry });
      }
    }
  }
  return [...new Map(nodes.filter(entry => entry.id).map(entry => [entry.id, entry])).values()];
};

const mediaTypeOfTool = (action) => {
  if (/video/.test(action)) return 'video';
  if (/audio/.test(action)) return 'audio';
  if (/3d/.test(action)) return '3d';
  return 'image';
};

const parseArgs = (value) => {
  if (value && typeof value === 'object') return value;
  try {
    const parsed = JSON.parse(String(value || '{}'));
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
};

/** 只清理已结束的旧任务，运行中的任务永不被容量限制丢弃。 */
const prune = (sessionId) => {
  const drop = task => tasks.splice(tasks.indexOf(task), 1);
  const own = tasks.filter(task => task.sessionId === sessionId);
  if (own.length > MAX_PER_SESSION) own.filter(task => TERMINAL.has(task.status)).slice(MAX_PER_SESSION - own.length).forEach(drop);
  if (tasks.length > MAX_TASKS) tasks.filter(task => TERMINAL.has(task.status)).slice(MAX_TASKS - tasks.length).forEach(drop);
};

const applyNode = (task, node, now) => {
  const next = mapStatus(node);
  if (next && !(TERMINAL.has(task.status) && !TERMINAL.has(next))) task.status = next;
  const progress = progressOf(node);
  if (progress !== null && !TERMINAL.has(task.status)) task.progress = progress;
  if (task.status === 'success') task.progress = 100;
  if (task.status === 'failed' || task.status === 'cancelled') {
    const message = node?.error ?? node?.error_message ?? node?.message ?? node?.fail_reason;
    if (typeof message === 'string' && message) task.error = shortError(message);
  } else task.error = '';
  task.updatedAt = now;
  delete task.refreshError;
};

/** 已有成果说明任务已完成，即使响应没带状态字段。 */
const settleWithAssets = (task, now) => {
  if (TERMINAL.has(task.status) || !assetsForTask(task.sessionId, task.serverName, task.taskId).length) return;
  task.status = 'success';
  task.progress = 100;
  task.error = '';
  task.updatedAt = now;
};

const lookupMeta = sessionId => (serverName, taskId) => {
  const task = findTask(sessionId, serverName, taskId);
  return task ? { toolName: task.toolName, prompt: task.prompt, model: task.model, sources: task.sources, params: task.params } : {};
};

/**
 * tools/result 最终观察入口。只处理明确命名空间下的 WorkRally 生成与查询，
 * 错误结果不入账。永远不会抛出，避免影响工具结果。
 */
export const observeToolResult = (exec, result) => {
  try {
    const sessionId = sessionIdFromExec(exec);
    const tool = workrallyTool(exec?.name);
    if (!sessionId || !tool) return;
    const submit = isGenerationTool(tool.action);
    const query = isResultTool(tool.action);
    if (!submit && !query && !/^canvas_show_/.test(tool.action)) return;
    const normalized = normalizeToolResult(result);
    if (normalized.error) return;
    const args = parseArgs(exec.arguments);
    const now = new Date().toISOString();
    const touched = new Set();
    if (submit || query) {
      const argIds = [args.task_id, args.taskId, ...(Array.isArray(args.task_ids) ? args.task_ids : [])].map(idOf).filter(Boolean);
      for (const { id, node } of taskNodes(normalized.payloads)) {
        if (query && !argIds.includes(id) && !findTask(sessionId, tool.serverName, id)) continue;
        let task = findTask(sessionId, tool.serverName, id);
        if (!task) {
          task = {
            id: randomUUID(), taskId: id, serverName: tool.serverName, sessionId, toolName: exec.name,
            prompt: submit && typeof args.prompt === 'string' ? args.prompt : '',
            mediaType: mediaTypeOfTool(tool.action), status: submit ? 'submitted' : 'unknown', progress: 0, error: '',
            model: submit ? String(args.model || args.provider || '') : '', at: now, updatedAt: now,
            sources: submit ? sourceList(args) : [], params: submit ? clone(args) : {},
          };
          tasks.unshift(task);
        }
        applyNode(task, node, now);
        touched.add(task);
      }
      prune(sessionId);
    }
    for (const { taskId } of rememberGeneration(exec.name, args, result, sessionId, { lookup: lookupMeta(sessionId) })) {
      const task = taskId && findTask(sessionId, tool.serverName, taskId);
      if (task) touched.add(task);
    }
    for (const task of touched) settleWithAssets(task, now);
    if (touched.size) saveTasks();
  } catch {
    // 台账失败不能影响原生工具结果。
  }
};

const publicTask = task => ({
  id: task.id,
  taskId: task.taskId,
  sessionId: task.sessionId,
  toolName: task.toolName,
  prompt: task.prompt,
  mediaType: task.mediaType,
  status: task.status,
  progress: task.progress,
  error: task.error,
  model: task.model,
  at: task.at,
  updatedAt: task.updatedAt,
  assets: assetsForTask(task.sessionId, task.serverName, task.taskId),
  serverName: task.serverName,
  ...(task.refreshError ? { refreshError: task.refreshError } : {}),
});

export const listTasks = sessionId => typeof sessionId === 'string' && sessionId
  ? tasks.filter(task => task.sessionId === sessionId).map(publicTask) : [];

const refreshOne = async (ctx, task, signal) => {
  const request = { serverName: task.serverName, taskId: task.taskId, sessionId: task.sessionId };
  try {
    const result = await readNativeTask(ctx, request, AbortSignal.any([signal, AbortSignal.timeout(REFRESH_TIMEOUT_MS)]));
    const normalized = normalizeToolResult(result);
    if (normalized.error) {
      task.refreshError = shortError(normalized.error);
      return;
    }
    const now = new Date().toISOString();
    for (const { id, node } of taskNodes(normalized.payloads)) {
      if (id === task.taskId) applyNode(task, node, now);
    }
    rememberGeneration(`mcp__${task.serverName}__canvas_get_task`, { task_id: task.taskId }, result, task.sessionId, {
      taskId: task.taskId,
      lookup: lookupMeta(task.sessionId),
    });
    settleWithAssets(task, now);
  } catch (error) {
    if (signal.aborted) throw error;
    task.refreshError = shortError(error) || '刷新失败';
  }
};

/**
 * 用户主动刷新：只读取所选会话已记录且未结束的 canvas 任务。
 * 同一会话的并发请求复用同一次刷新；插件卸载时取消。
 */
export const refreshTasks = (ctx, sessionId) => {
  const running = refreshing.get(sessionId);
  if (running) return running;
  const controller = new AbortController();
  controllers.add(controller);
  const queue = tasks
    .filter(task => task.sessionId === sessionId && !TERMINAL.has(task.status) && /__canvas_/.test(task.toolName))
    .slice(0, REFRESH_LIMIT);
  const workers = Array.from({ length: Math.min(2, queue.length) }, async () => {
    while (queue.length && !controller.signal.aborted) await refreshOne(ctx, queue.shift(), controller.signal);
  });
  const job = Promise.all(workers).then(() => undefined, (error) => {
    if (!controller.signal.aborted) throw error;
  }).finally(() => {
    saveTasks();
    controllers.delete(controller);
    refreshing.delete(sessionId);
  });
  refreshing.set(sessionId, job);
  return job;
};

export const stopDesk = () => {
  for (const controller of controllers) controller.abort();
};

/** 返回已有记录的会话元数据；标题只在 DSH 会话服务可读时补充。 */
const listSessions = async (ctx) => {
  const ids = [...new Set([...tasks.map(task => task.sessionId), ...gallerySessions()])].filter(Boolean).slice(0, 100);
  return Promise.all(ids.map(async (id) => {
    try {
      const title = (await ctx?.sessions?.get?.(id))?.title;
      return typeof title === 'string' && title ? { id, title: title.slice(0, 120) } : { id };
    } catch {
      return { id };
    }
  }));
};

/** GET 与 POST refresh 共用的快照；这里不发起任何远端请求。 */
export const getStudio = async (ctx, sessionId = '') => {
  reloadGalleryIfChanged();
  return {
    items: listGallery(sessionId),
    tasks: listTasks(sessionId),
    connection: await getConnection(ctx),
    sessions: await listSessions(ctx),
  };
};
