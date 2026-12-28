/**
 * 把工作台里的成果交给当前会话的输入框：附件、草稿文字。
 * 只通过 DSH 公开的会话输入通道写入，永远不替用户发送。
 */

const IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);

export const mediaTypeFromBytes = (bytes, fallback = '') => {
  const head = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
  if (head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e && head[3] === 0x47) return 'image/png';
  if (head[0] === 0xff && head[1] === 0xd8) return 'image/jpeg';
  if (head[0] === 0x47 && head[1] === 0x49 && head[2] === 0x46) return 'image/gif';
  if (head[0] === 0x52 && head[1] === 0x49 && head[2] === 0x46 && head[3] === 0x46
    && head[8] === 0x57 && head[9] === 0x45 && head[10] === 0x42 && head[11] === 0x50) return 'image/webp';
  return fallback;
};

const EXTENSIONS = { 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif', 'video/mp4': 'mp4', 'video/webm': 'webm' };
const extensionFor = type => EXTENSIONS[type] || (type.startsWith('video/') ? 'mp4' : 'png');

const fileName = (item, type) => {
  const base = String(item?.prompt || '').replace(/[\\/:*?"<>|]/g, '_').trim().replace(/\.[a-z0-9]{2,4}$/i, '').slice(0, 40) || 'workrally';
  return `${base}.${extensionFor(type)}`;
};

const fileType = async (blob, item) => {
  if (!blob.size) throw new Error('文件为空');
  const declared = String(blob.type || '').split(';')[0].trim().toLowerCase();
  if (IMAGE_TYPES.has(declared) || declared.startsWith('video/')) return declared;
  const sniffed = mediaTypeFromBytes(new Uint8Array(await blob.slice(0, 16).arrayBuffer()));
  if (sniffed) return sniffed;
  if (item?.mediaType === 'video' && (!declared || declared === 'application/octet-stream')) return 'video/mp4';
  throw new Error('这种文件加不进会话');
};

/** 会话输入通道：sessions.binding(id) → conversation.input.for(binding.ctx)。 */
export const sessionInput = ({ conversation, sessions }, sessionId) => {
  if (!sessionId) throw new Error('没有当前会话');
  const binding = sessions?.binding?.(sessionId);
  const input = binding && conversation?.input?.for?.(binding.ctx);
  if (!input) throw new Error('当前会话还没有可用的输入框');
  return input;
};

const draftOf = input => String(input.state?.getSnapshot?.()?.draft ?? '');

/** 追加草稿文字并聚焦输入框；已有草稿时另起一段。 */
export const appendDraft = (host, sessionId, text) => {
  const input = sessionInput(host, sessionId);
  const current = draftOf(input);
  input.setDraft(current.trim() ? `${current.replace(/\s+$/, '')}\n\n${text}` : text);
  try { input.focus?.(); } catch { /* 文字已写入，聚焦失败无需重试。 */ }
};

/** 媒体通过本机代理读取，白名单与大小限制在宿主端。 */
const readAttachment = async (item, fetchImpl, signal) => {
  let requestUrl;
  if (typeof item?.src === 'string' && item.src.startsWith('/')) {
    const base = 'https://localhost';
    const url = new URL(item.src, base);
    if (url.origin !== base || !/^\/workrally\/(?:file\/[^/]+|assets\/file|media)$/.test(url.pathname)) {
      throw new Error('文件地址无效');
    }
    requestUrl = url.pathname + url.search;
  } else {
    if (!item?.url) throw new Error('文件地址无效');
    requestUrl = `/workrally/media?url=${encodeURIComponent(item.url)}`;
  }
  const response = await fetchImpl(requestUrl, { signal });
  if (!response?.ok) throw new Error(response?.status === 413 ? '文件太大，加不进会话' : '文件读取失败');
  const blob = await response.blob();
  const type = await fileType(blob, item);
  return new File([blob], fileName(item, type), { type });
};

const attachmentInput = (host, sessionId) => {
  const input = sessionInput(host, sessionId);
  if (typeof host.conversation.createDrafts !== 'function' || typeof input.addAttachments !== 'function') {
    throw new Error('当前客户端不能把文件放进会话');
  }
  return input;
};

/** 整批读取成功才挂载，避免后续文件失败导致重试时重复添加前面的附件。 */
export async function attachBatchToSession(host, sessionId, items, { signal, fetchImpl = fetch, isCurrent } = {}) {
  signal?.throwIfAborted();
  if (!items.length) return;
  attachmentInput(host, sessionId);
  const files = [];
  for (const item of items) {
    files.push(await readAttachment(item, fetchImpl, signal));
    signal?.throwIfAborted();
  }
  // 文件下载期间输入框可能关闭，重新获取原会话的绑定。
  if (isCurrent && !isCurrent()) throw new Error('会话已切换，请重试');
  const input = attachmentInput(host, sessionId);
  const { conversation } = host;
  const drafts = conversation.createDrafts(sessionId, files);
  try {
    signal?.throwIfAborted();
    const ids = drafts?.map(draft => draft?.id) || [];
    if (ids.length !== files.length || ids.some(id => id == null || id === '') || new Set(ids).size !== files.length
      || !await input.addAttachments(ids)) {
      throw new Error('输入框正忙，稍后再试');
    }
  } catch (error) {
    if (drafts?.length) conversation.releaseDraftAttachments?.(drafts);
    throw error;
  }
  // 宿主已接管附件。此时取消不能再释放附件，也不应抢走新会话的焦点。
  signal?.throwIfAborted();
  if (isCurrent && !isCurrent()) return;
  try { input.focus?.(); } catch { /* 已挂载，不因聚焦失败触发重试。 */ }
}

export const attachToSession = (host, sessionId, item, fetchImpl = fetch) =>
  attachBatchToSession(host, sessionId, [item], { fetchImpl });
