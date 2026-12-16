/** 工作台目录：画布、生图模型、视频模型的只读缓存。数据全部来自 WorkRally MCP，失败时返回空。 */
import { callNativeTool, normalizeToolResult } from './mcp.js';

const TTL_MS = 60_000;
const cache = { at: 0, data: null };

const payloadOf = (result) => {
  const normalized = normalizeToolResult(result);
  if (normalized.error) throw new Error(normalized.error);
  for (const payload of normalized.payloads) {
    if (payload && typeof payload === 'object') return payload;
  }
  throw new Error('WorkRally 没有返回可读结果');
};

const listUrl = (base, pattern) => (typeof base === 'string' && typeof pattern === 'string'
  ? `${base.replace(/\/$/, '')}${pattern}`
  : '');

export const mapCanvases = (payload, base, pattern) => {
  const list = Array.isArray(payload?.list) ? payload.list : [];
  return list.map((row) => {
    const project = row?.project;
    if (!project?.id) return null;
    return {
      id: String(project.id),
      title: String(project.title || '未命名画布'),
      thumb: typeof project.thumbnail_url === 'string' ? project.thumbnail_url : '',
      images: Number(project.image_count) || 0,
      videos: Number(project.video_count) || 0,
      texts: Number(project.text_count) || 0,
      updated: String(project.updated_at || ''),
      mine: Boolean(project.is_author),
      url: listUrl(base, String(pattern || '').replace(':id', project.id)),
    };
  }).filter(Boolean);
};

export const mapImageModels = (payload) => {
  const models = Array.isArray(payload?.models) ? payload.models : [];
  return models.map(model => ({
    id: String(model.model_id || ''),
    name: String(model.name || model.model_id || ''),
    recommend: Boolean(model.is_recommend),
    resolutions: Array.isArray(model.resolution_options) ? model.resolution_options : [],
    aspects: Array.isArray(model.aspect_ratios) ? model.aspect_ratios : [],
    qualities: Array.isArray(model.infer_quality_options) ? model.infer_quality_options : [],
  })).filter(model => model.id);
};

const VIDEO_MODES = [
  ['text_providers', 'Text', '单图驱动'],
  ['first_last_frame_providers', 'FirstLastFrame', '首尾帧'],
  ['subject_to_video_providers', 'SubjectToVideo', '参考主体'],
  ['video_edit_providers', 'VideoEdit', '视频编辑'],
  ['smart_edit_providers', 'SmartEdit', '智能编辑'],
];

export const mapVideoModes = (payload) => VIDEO_MODES.map(([key, mode, label]) => ({
  mode,
  label,
  models: (Array.isArray(payload?.[key]) ? payload[key] : []).map(model => ({
    id: String(model.provider || ''),
    name: String(model.label || model.provider || ''),
    recommend: Boolean(model.is_recommend),
    resolutions: Array.isArray(model.resolution_options) ? model.resolution_options : [],
    durations: Array.isArray(model.duration_options) ? model.duration_options : [],
    sound: Boolean(model.support_audio),
    draft: Boolean(model.support_draft),
    erase: Boolean(model.support_erase_subtitles),
  })).filter(model => model.id),
})).filter(group => group.models.length);

const canvasPattern = (payload) => {
  for (const rows of Object.values(payload?.modules || {})) {
    for (const entry of Array.isArray(rows) ? rows : []) {
      if (entry?.name === '无限画布编辑' && typeof entry.pattern === 'string') return entry.pattern;
      if (typeof entry?.pattern === 'string' && entry.pattern.includes(':id') && /canvas/i.test(entry.pattern)) return entry.pattern;
    }
  }
  return '';
};

export const getCatalog = async (ctx, sessionId = '') => {
  if (cache.data && Date.now() - cache.at < TTL_MS) return cache.data;
  const call = (action, args) => callNativeTool(ctx, { serverName: 'workrally', action, args, sessionId }, AbortSignal.timeout(20_000));
  const [canvasRes, imageRes, videoRes, urlRes] = await Promise.allSettled([
    call('canvas_manage', { action: 'list', page: 1, page_size: 12 }),
    call('canvas_image_model_list', {}),
    call('canvas_video_provider_config', {}),
    call('workrally_url', { action: 'list' }),
  ]);
  const canvasPayload = canvasRes.status === 'fulfilled' ? payloadOf(canvasRes.value) : null;
  const imagePayload = imageRes.status === 'fulfilled' ? payloadOf(imageRes.value) : null;
  const videoPayload = videoRes.status === 'fulfilled' ? payloadOf(videoRes.value) : null;
  const urlPayload = urlRes.status === 'fulfilled' ? payloadOf(urlRes.value) : null;
  if (!canvasPayload && !imagePayload && !videoPayload) throw new Error('WorkRally 目录暂时不可用');
  const data = {
    canvases: canvasPayload ? mapCanvases(canvasPayload, urlPayload?.base_url, canvasPattern(urlPayload)) : [],
    imageModels: imagePayload ? mapImageModels(imagePayload) : [],
    videoModes: videoPayload ? mapVideoModes(videoPayload) : [],
    at: new Date().toISOString(),
  };
  cache.at = Date.now();
  cache.data = data;
  return data;
};

export const resetCatalog = () => { cache.at = 0; cache.data = null; };
