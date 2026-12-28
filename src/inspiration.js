/**
 * 灵感：与 WorkRally 开放平台页（/open-api）同一张无极视频模板表（正式环境）。
 * 宿主端读取并缓存，只保留启用的行；媒体只接受 zenvideo CDN 的 https 地址。
 */
import { mediaReader, readText, templateFeed } from './feed.js';

const SOURCE = 'https://api.wuji.qq.com/x/api/wuji_cache/object?appid=grail_zenanimate'
  + '&schemaid=rally_mcp_video_template_prod&schemakey=de90224bfae248c1bed95aa60bd18301&size=total';
const readMediaUrl = mediaReader();
const isEnabled = value => value === 1 || value === true || value === '1';

/** 只保留启用且带标题、分类、提示词的行，按创建时间从早到晚。 */
export const parseInspiration = (rows) => {
  if (!Array.isArray(rows)) return [];
  return rows
    .filter(row => row && typeof row === 'object' && isEnabled(row.enable))
    .map(row => ({
      id: readText(row._id),
      title: readText(row.title),
      category: readText(row.category),
      description: readText(row.description),
      prompt: readText(row.prompt),
      images: [readMediaUrl(row.material_image), readMediaUrl(row.material_image_2)].filter(Boolean),
      video: readMediaUrl(row.result_video),
      createdAt: Number(row._ctime) || 0,
    }))
    .filter(item => item.id && item.title && item.category && item.prompt)
    .sort((a, b) => a.createdAt - b.createdAt)
    .map(({ createdAt: _createdAt, ...item }) => item);
};

export const { read: listInspiration, reset: resetInspiration } = templateFeed(SOURCE, '灵感', parseInspiration);
