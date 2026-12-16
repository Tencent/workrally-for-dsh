/**
 * 把同一会话里的生成结果按明确引用关系串成谱系。
 * 引用只认提交参数里的参考字段（地址、素材编号或带 url/asset_id 的对象），不扫描提示词。
 * 一条链是从根到叶子的路径：先有的图，接到后来引用它的图或视频。
 */

const referenceKeys = (source) => {
  if (typeof source === 'string') return [source];
  if (!source || typeof source !== 'object') return [];
  return [source.url, source.asset_id, source.assetId, source.id].filter(value => typeof value === 'string' && value);
};

function timeOf(item) {
  const value = Date.parse(item?.at || '');
  return Number.isNaN(value) ? 0 : value;
}

export function buildLineage(items) {
  const groups = new Map();
  for (const item of items) {
    if (!item?.sessionId || !item.url) continue;
    if (!groups.has(item.sessionId)) groups.set(item.sessionId, []);
    groups.get(item.sessionId).push(item);
  }
  const sessions = [];
  for (const [sessionId, group] of groups) {
    sessions.push({
      sessionId,
      updatedAt: group.reduce((latest, item) => Math.max(latest, timeOf(item)), 0),
      chains: chainsOf(group),
    });
  }
  sessions.sort((a, b) => b.updatedAt - a.updatedAt);
  return { sessions };
}

function chainsOf(group) {
  const byKey = new Map();
  for (const item of group) {
    for (const key of [item.url, item.assetId]) if (key && !byKey.has(key)) byKey.set(key, item);
  }
  const children = new Map(group.map(item => [item.id, []]));
  const hasParent = new Set();
  for (const item of group) {
    const sources = Array.isArray(item.sources) ? item.sources : [];
    const parent = sources.flatMap(referenceKeys).map(key => byKey.get(key)).find(found => found && found.id !== item.id && timeOf(found) <= timeOf(item));
    if (!parent) continue;
    children.get(parent.id).push(item);
    hasParent.add(item.id);
  }
  for (const list of children.values()) list.sort((a, b) => timeOf(a) - timeOf(b));
  const roots = group.filter(item => !hasParent.has(item.id)).sort((a, b) => timeOf(b) - timeOf(a));
  const chains = [];
  const walk = (node, prefix, seen) => {
    if (seen.has(node.id)) {
      chains.push(prefix);
      return;
    }
    const nextSeen = new Set(seen);
    nextSeen.add(node.id);
    const next = children.get(node.id) || [];
    if (next.length === 0) {
      chains.push(prefix);
      return;
    }
    for (const child of next) walk(child, [...prefix, child], nextSeen);
  };
  const start = roots.length > 0 ? roots : group;
  for (const root of start) walk(root, [root], new Set());
  return chains;
}
