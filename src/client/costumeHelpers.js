/** 拍片哥女装中英检索映射与 WorkRally 换装生图提示词拼装。 */

const ZH_TO_EN = [
  ['连衣裙', 'dress'],
  ['百褶裙', 'pleated'],
  ['牛仔裙', 'denim skirt'],
  ['半身裙', 'mini skirt'],
  ['短裙', 'mini skirt'],
  ['长裙', 'long skirt'],
  ['裙子', 'skirt'],
  ['裙', 'skirt'],
  ['衬衫', 'blouse'],
  ['衬衣', 'shirt'],
  ['针织', 'knit'],
  ['毛衣', 'sweater'],
  ['开衫', 'cardigan'],
  ['吊带', 'camisole'],
  ['背心', 'vest'],
  ['外套', 'coat'],
  ['夹克', 'jacket'],
  ['西装', 'blazer'],
  ['风衣', 'trench'],
  ['牛仔', 'denim'],
  ['卫衣', 'hoodie'],
  ['短裤', 'shorts'],
  ['长裤', 'pants'],
  ['裤', 'pants'],
  ['蕾丝', 'lace'],
  ['荷叶边', 'frill'],
  ['碎花', 'floral'],
  ['格子', 'plaid'],
  ['条纹', 'stripe'],
  ['丝带', 'ribbon'],
  ['蝴蝶结', 'ribbon'],
  ['礼服', 'dress'],
  ['派对', 'party'],
  ['泳装', 'swim'],
  ['比基尼', 'bikini'],
  ['内衣', 'lingerie'],
  ['丝袜', 'tights'],
  ['袜子', 'socks'],
  ['长靴', 'boots'],
  ['靴子', 'boots'],
  ['运动鞋', 'sneakers'],
  ['高跟鞋', 'heels'],
  ['黑色', 'black'],
  ['黑', 'black'],
  ['白色', 'white'],
  ['白', 'white'],
  ['米色', 'beige'],
  ['象牙白', 'ivory'],
  ['粉色', 'pink'],
  ['粉', 'pink'],
  ['红色', 'red'],
  ['红', 'red'],
  ['蓝色', 'blue'],
  ['蓝', 'blue'],
  ['黄色', 'yellow'],
  ['黄', 'yellow'],
  ['绿色', 'green'],
  ['绿', 'green'],
  ['紫色', 'purple'],
  ['紫', 'purple'],
  ['棕色', 'brown'],
  ['灰色', 'gray'],
];

export const expandCostumeQuery = (raw) => {
  const q = String(raw || '').trim().toLowerCase();
  if (!q) return [];
  const tokens = q.split(/\s+/).filter(Boolean);
  return tokens.map((tok) => {
    const alts = [tok];
    for (const [zh, en] of ZH_TO_EN) {
      if (tok.includes(zh)) alts.push(en);
    }
    return alts;
  });
};

export const filterCostumeItems = (items, { cat = '', sec = '', query = '' } = {}) => {
  const rows = Array.isArray(items) ? items : [];
  const groups = expandCostumeQuery(query);
  return rows.filter((item) => {
    if (cat && item.cat !== cat) return false;
    if (sec && item.sec !== sec) return false;
    if (groups.length === 0) return true;
    const hay = `${item.id} ${item.cat} ${item.catLabel} ${item.catLabelEn} ${item.secZh} ${item.keywords}`.toLowerCase();
    return groups.every(alts => alts.some(term => hay.includes(term)));
  });
};

export const buildTryonPrompt = ({ outfit = null, model = null, scene = '' } = {}) => {
  const extra = String(scene || '').trim();
  const refs = [];
  if (model?.image) refs.push(`- 人物模特参考（${model.id} · ${model.catLabel}）：${model.full || model.image}`);
  if (outfit?.image) refs.push(`- 目标服装参考（${outfit.id} · ${outfit.lib === 'anime' ? '二次元动漫' : '写实真人'} · ${outfit.catLabel}）：${outfit.image}`);

  const lines = [];
  if (outfit && model) {
    const styleNote = outfit.lib === 'anime'
      ? '二次元动漫插画级质感，精准还原模特五官神态并完整迁移参考服装款式'
      : '电影级写实人像摄影质感，精准保留模特五官、发型与肤色，自然贴合参考服装的版型、剪裁与面料垂坠感';
    lines.push('请使用 WorkRally 生图工具完成 AI 虚拟换装：');
    lines.push('', 'Reference media:', ...refs);
    lines.push('', `换装要求：${styleNote}。`);
    if (outfit.keywords) lines.push(`服装关键词：${outfit.keywords}`);
  } else if (outfit) {
    lines.push(`请使用 WorkRally 生图工具，参考以下${outfit.lib === 'anime' ? '二次元动漫' : '写实'}服装图创作人物穿搭定妆照：`);
    lines.push('', 'Reference media:', ...refs);
    if (outfit.keywords) lines.push('', `服装特征：${outfit.keywords}`);
  } else if (model) {
    lines.push('请使用 WorkRally 生图工具，参考以下人物模特形象生成角色定妆照：');
    lines.push('', 'Reference media:', ...refs);
    if (model.keywords) lines.push('', `人物特征：${model.keywords}`);
  } else {
    return '';
  }
  if (extra) lines.push(`场景与风格补充：${extra}`);
  lines.push('输出比例：2:3 竖版高清人像，光影统一、细节清晰无穿帮。');
  return lines.join('\n');
};
