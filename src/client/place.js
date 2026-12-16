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
  if (head[0] === 0x52 && head[1] === 0x49 && head[8] === 0x57 && head[9] === 0x45) return 'image/webp';
  return fallback;
};

const EXTENSIONS = { 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif', 'video/mp4': 'mp4', 'video/webm': 'webm' };
const extensionFor = type => EXTENSIONS[type] || 'png';

const fileName = (item, type) => {
  const base = String(item?.prompt || '').trim().replace(/\.[a-z0-9]{2,4}$/i, '').slice(0, 40) || 'workrally';
  return `${base}.${extensionFor(type)}`;
};

const fileType = async (blob, item) => {
  const declared = String(blob.type || '').toLowerCase();
  if (IMAGE_TYPES.has(declared) || declared.startsWith('video/')) return declared;
  const sniffed = mediaTypeFromBytes(new Uint8Array(await blob.slice(0, 16).arrayBuffer()));
  if (sniffed) return sniffed;
  if (item?.mediaType === 'video') return 'video/mp4';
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
  input.focus?.();
};

/** 把成果文件挂到输入框附件；媒体通过本机代理读取，白名单与大小限制在宿主端。 */
export const attachToSession = async (host, sessionId, item, fetchImpl = fetch) => {
  const input = sessionInput(host, sessionId);
  if (typeof host.conversation.createDrafts !== 'function' || typeof input.addAttachments !== 'function') {
    throw new Error('当前客户端不能把文件放进会话');
  }
  const requestUrl = typeof item?.src === 'string' && item.src.startsWith('/')
    ? item.src
    : `/workrally/media?url=${encodeURIComponent(item.url)}`;
  const response = await fetchImpl(requestUrl);
  if (!response?.ok) throw new Error(response?.status === 413 ? '文件太大，加不进会话' : '文件读取失败');
  const blob = await response.blob();
  const type = await fileType(blob, item);
  const file = new File([blob], fileName(item, type), { type });
  const drafts = host.conversation.createDrafts(sessionId, [file]);
  if (!input.addAttachments(drafts.map(draft => draft.id))) {
    host.conversation.releaseDraftAttachments?.(drafts);
    throw new Error('输入框正忙，稍后再试');
  }
  input.focus?.();
};
