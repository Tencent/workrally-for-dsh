/** 仅同一会话、明确参考字段、时间不晚于当前项的素材可成为父节点。 */
function parentOf(item, byKey, times) {
  for (const source of Array.isArray(item.sources) ? item.sources : []) {
    const keys = typeof source === 'string' ? [source] : [source?.url, source?.asset_url, source?.asset_id, source?.assetId, source?.id];
    for (const key of keys) {
      const parent = byKey.get(String(key ?? ''));
      if (parent && parent !== item && times.get(parent) <= times.get(item)) return parent;
    }
  }
}

export function buildLineage(items) {
  const groups = Map.groupBy(items.filter(item => item?.sessionId && item.url), item => item.sessionId);
  const sessions = [];
  for (const [sessionId, group] of groups) {
    const times = new Map();
    const byKey = new Map();
    let updatedAt = 0;
    for (const item of group) {
      const time = Date.parse(item.at || '') || 0;
      times.set(item, time);
      updatedAt = Math.max(updatedAt, time);
      for (const key of [item.url, item.assetId]) {
        const id = String(key ?? '');
        if (id && !byKey.has(id)) byKey.set(id, item);
      }
    }
    sessions.push({ sessionId, updatedAt, chains: chainsOf(group, times, byKey) });
  }
  return { sessions: sessions.sort((a, b) => b.updatedAt - a.updatedAt) };
}

function chainsOf(group, times, byKey) {
  const parents = new Map();
  const roots = [];
  for (const item of group) {
    const parent = parentOf(item, byKey, times);
    if (parent) parents.set(item, parent);
    else roots.push(item);
  }
  // 同时间或缺失时间的引用可能成环。每个环仅断开一条边，保留旁支和其它独立树。
  const visited = new Map();
  for (const item of group) {
    let node = item;
    while (node && !visited.has(node)) {
      visited.set(node, item);
      node = parents.get(node);
    }
    if (node && visited.get(node) === item) {
      parents.delete(node);
      roots.push(node);
    }
  }
  const children = Map.groupBy(parents.keys(), item => parents.get(item));
  const byTime = (a, b) => times.get(a) - times.get(b);
  const stack = roots.sort((a, b) => byTime(b, a)).reverse().map(item => ({ item, depth: 0 }));
  const chains = [];
  const path = [];
  // 单条可复用路径，只在叶节点复制。避免深链递归溢栈和逐层复制前缀。
  while (stack.length) {
    const { item, depth } = stack.pop();
    path[depth] = item;
    const next = children.get(item);
    if (!next) chains.push(path.slice(0, depth + 1));
    else for (const child of next.sort(byTime).reverse()) stack.push({ item: child, depth: depth + 1 });
  }
  return chains;
}
