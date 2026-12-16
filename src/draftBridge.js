/**
 * 本地 draft bridge：一个绑定在 127.0.0.1:47829 的小型 HTTP 服务，
 * 允许 WorkRally 页面把草稿和画布信息跨进程地送到当前 DSH 对话里。
 *
 * 职责边界：本模块只负责 bridge 自身的生命周期和状态；
 * 真正的「取出草稿」动作由 index.js 的 `/workrally/draft/Consume` 路由在合适时机调用。
 */
import { readNativeCanvases } from './mcp.js';

const MAX_BRIDGE_BODY = 32_768;
const DRAFT_TTL_MS = 30_000;

let queuedDraft = null;
let bridgeServer = null;
let bridgeView = null;

const bridgeHeaders = (req) => {
  const origin = String(req?.headers?.origin || '');
  const allowed = /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/i.test(origin) ? origin : 'http://127.0.0.1:8765';
  return {
    'access-control-allow-origin': allowed,
    'access-control-allow-methods': 'GET, POST, OPTIONS',
    'access-control-allow-headers': 'content-type',
    vary: 'Origin',
  };
};

const readBridgeBody = (req) => new Promise((resolve, reject) => {
  const chunks = [];
  let size = 0;
  req.on('data', (chunk) => {
    size += chunk.length;
    if (size > MAX_BRIDGE_BODY) {
      reject(Object.assign(new Error('草稿过长'), { status: 413 }));
      req.destroy();
      return;
    }
    chunks.push(chunk);
  });
  req.on('end', () => {
    try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); }
    catch { reject(Object.assign(new Error('请求不是 JSON'), { status: 400 })); }
  });
  req.on('error', reject);
});

/** Start the local draft bridge. Safe to call multiple times. */
export const startDraftBridge = async (log) => {
  if (bridgeServer) return bridgeServer;
  const { createServer } = await import('node:http');
  const server = createServer(async (req, res) => {
    const cors = bridgeHeaders(req);
    const method = (req.method || 'GET').toUpperCase();
    if (method === 'OPTIONS') {
      res.writeHead(204, cors);
      res.end();
      return;
    }
    const url = new URL(req.url || '/', 'http://127.0.0.1:47829');
    if (method === 'GET' && url.pathname === '/canvases') {
      try {
        const data = await readNativeCanvases(bridgeView);
        res.writeHead(200, { ...cors, 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
        res.end(JSON.stringify(data));
      } catch (error) {
        res.writeHead(502, { ...cors, 'content-type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: error?.message || '画布读取失败' }));
      }
      return;
    }
    if (method !== 'POST' || url.pathname !== '/draft') {
      res.writeHead(404, { ...cors, 'content-type': 'application/json; charset=utf-8' });
      res.end('{"error":"not found"}');
      return;
    }
    try {
      const body = await readBridgeBody(req);
      const text = typeof body?.text === 'string' ? body.text.trim() : '';
      if (!text) {
        res.writeHead(400, { ...cors, 'content-type': 'application/json; charset=utf-8' });
        res.end('{"error":"empty"}');
        return;
      }
      queuedDraft = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, text, at: Date.now() };
      res.writeHead(200, { ...cors, 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: true, id: queuedDraft.id }));
    } catch (error) {
      res.writeHead(error?.status || 500, { ...cors, 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: error?.message || 'failed' }));
    }
  });
  server.on('error', err => log?.('本地草稿桥端口占用', err));
  server.listen(47829, '127.0.0.1');
  bridgeServer = server;
  return server;
};

/** Stop the bridge if it is running; always safe to call. */
export const stopDraftBridge = () => {
  try { bridgeServer?.close(); } catch { /* ignore */ }
  bridgeServer = null;
};

/** Hand the bridge a fresh host view to use when serving `/canvases`. */
export const setDraftBridgeView = (view) => { bridgeView = view; };

/** Pop the queued draft if one landed within the TTL window. */
export const consumeQueuedDraft = () => {
  const item = queuedDraft && Date.now() - queuedDraft.at < DRAFT_TTL_MS ? queuedDraft : null;
  queuedDraft = null;
  return item;
};
