// Pure helpers for TabScope: no browser APIs, so they can be unit-tested in Node.

const BLOCKED_SCHEMES = /^(chrome|edge|brave|opera|vivaldi|about|devtools|chrome-extension|chrome-untrusted|chrome-search|view-source|extension):/i;
const WEB_STORE = /^https:\/\/(chrome\.google\.com\/webstore|chromewebstore\.google\.com)(\/|$)/i;

/** Why a tab can't be measured, or null if it can. */
export function unmeasurableReason(tab) {
  if (tab.discarded) return 'Sleeping (uses almost no memory)';
  const url = tab.url || tab.pendingUrl || '';
  if (!url) return 'Not loaded yet';
  if (WEB_STORE.test(url)) return 'Chrome blocks extensions on the Web Store';
  if (BLOCKED_SCHEMES.test(url)) return 'Chrome page: can\'t be measured';
  return null;
}

export function hostOf(url) {
  try {
    const u = new URL(url);
    if (u.protocol === 'file:') return 'Local file';
    return u.hostname.replace(/^www\./, '') || u.protocol.replace(':', '');
  } catch {
    return '';
  }
}

/**
 * Turn two DevTools samples into tab metrics.
 * a, b: { m: {MetricName: value}, heap: Runtime.getHeapUsage result | null, t: ms }
 */
export function metricsFromSamples(a, b) {
  const dt = Math.max(0.05, (b.t - a.t) / 1000);
  const delta = (k) => Math.max(0, (b.m[k] ?? 0) - (a.m[k] ?? 0));
  const h = b.heap;
  const memory = h && Number.isFinite(h.usedSize)
    ? h.usedSize + (h.embedderHeapUsedSize || 0) + (h.backingStorageSize || 0)
    : b.m.JSHeapUsedSize ?? 0;
  return {
    memory,
    jsHeapUsed: b.m.JSHeapUsedSize ?? h?.usedSize ?? null,
    jsHeapTotal: b.m.JSHeapTotalSize ?? h?.totalSize ?? null,
    embedderHeap: h?.embedderHeapUsedSize ?? null,
    backingStorage: h?.backingStorageSize ?? null,
    nodes: b.m.Nodes ?? null,
    documents: b.m.Documents ?? null,
    frames: b.m.Frames ?? null,
    listeners: b.m.JSEventListeners ?? null,
    layouts: b.m.LayoutCount ?? null,
    cpu: Math.min(1, delta('TaskDuration') / dt),
    scriptCpu: Math.min(1, delta('ScriptDuration') / dt),
    processCpu: b.m.ProcessTime == null ? null : delta('ProcessTime') / dt, // whole renderer process; can exceed 100% on several cores
    cpuTimeTotal: b.m.TaskDuration ?? null,
  };
}

/** Overall CPU use (0..1) from two chrome.system.cpu.getInfo() results. */
export function systemCpu(before, after) {
  if (!before?.processors || !after?.processors) return null;
  let idle = 0;
  let total = 0;
  after.processors.forEach((p, i) => {
    const q = before.processors[i];
    if (!q) return;
    idle += p.usage.idle - q.usage.idle;
    total += p.usage.total - q.usage.total;
  });
  return total > 0 ? Math.min(1, Math.max(0, 1 - idle / total)) : null;
}

/** URLs that are open more than once (ignoring #fragments). Returns Map<url, tabIds[]>. */
export function findDuplicates(tabs) {
  const map = new Map();
  for (const t of tabs) {
    if (!t.url || /^chrome/i.test(t.url)) continue;
    const key = t.url.split('#')[0];
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(t.id);
  }
  for (const [k, ids] of map) if (ids.length < 2) map.delete(k);
  return map;
}

/** Tab ids to close so only one copy of each duplicate remains (keeps the active or most recently used one). */
export function duplicatesToClose(tabs) {
  const byId = new Map(tabs.map((t) => [t.id, t]));
  const close = [];
  for (const ids of findDuplicates(tabs).values()) {
    const sorted = ids.map((id) => byId.get(id)).sort((a, b) =>
      (b.active - a.active) || (b.pinned - a.pinned) || ((b.lastAccessed || 0) - (a.lastAccessed || 0)));
    close.push(...sorted.slice(1).filter((t) => !t.pinned).map((t) => t.id));
  }
  return close;
}

/** Background tabs that are safe to put to sleep. */
export function sleepCandidates(tabs) {
  return tabs.filter((t) => !t.active && !t.discarded && !t.audible && !t.pinned && /^(https?|file):/i.test(t.url || '')).map((t) => t.id);
}

const memOf = (r) => r.metrics?.memory ?? -1;
const cpuOf = (r) => r.metrics?.cpu ?? -1;

export const SORTS = {
  memory: (a, b) => memOf(b) - memOf(a) || cpuOf(b) - cpuOf(a),
  cpu: (a, b) => cpuOf(b) - cpuOf(a) || memOf(b) - memOf(a),
  recent: (a, b) => (b.tab.lastAccessed || 0) - (a.tab.lastAccessed || 0),
  title: (a, b) => (a.tab.title || '').localeCompare(b.tab.title || ''),
};

export function sortRows(rows, key = 'memory') {
  return [...rows].sort(SORTS[key] || SORTS.memory);
}

/** Group rows by 'window' or 'site'. Groups are sorted by total memory. */
export function groupRows(rows, by, windowLabel = (id, i) => `Window ${i + 1}`) {
  if (by === 'none') return [{ key: 'all', label: null, rows, memory: sum(rows, memOf), cpu: sum(rows, cpuOf) }];
  const order = [];
  const map = new Map();
  for (const r of rows) {
    const key = by === 'window' ? r.tab.windowId : hostOf(r.tab.url) || 'Other';
    if (!map.has(key)) { map.set(key, []); order.push(key); }
    map.get(key).push(r);
  }
  const groups = order.map((key, i) => {
    const rs = map.get(key);
    return { key, label: by === 'window' ? windowLabel(key, i) : key, rows: rs, memory: sum(rs, memOf), cpu: sum(rs, cpuOf) };
  });
  return groups.sort((a, b) => b.memory - a.memory);
}

function sum(rows, f) {
  return rows.reduce((s, r) => s + Math.max(0, f(r)), 0);
}

export function formatBytes(bytes) {
  if (bytes == null || bytes < 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let v = bytes / 1024;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) { v /= 1024; i++; }
  return `${v >= 100 ? Math.round(v) : v.toFixed(1)} ${units[i]}`;
}

export function formatPct(f) {
  if (f == null || f < 0) return '—';
  const p = f * 100;
  if (p > 0 && p < 1) return '<1%';
  return `${Math.round(p)}%`;
}

/** Short plain-language observations about the current measurement. */
export function insights(rows, system) {
  const out = [];
  const measured = rows.filter((r) => r.metrics);
  const total = sum(measured, memOf);
  if (measured.length) {
    const top = sortRows(measured, 'memory')[0];
    const share = total ? top.metrics.memory / total : 0;
    out.push(`“${top.tab.title || hostOf(top.tab.url)}” uses the most memory: ${formatBytes(top.metrics.memory)} (${Math.round(share * 100)}% of measured tabs).`);
    const busy = measured.filter((r) => r.metrics.cpu >= 0.15).sort(SORTS.cpu);
    if (busy.length) out.push(`${busy.length === 1 ? 'One tab is' : `${busy.length} tabs are`} busy right now. The busiest is “${busy[0].tab.title || hostOf(busy[0].tab.url)}” at ${formatPct(busy[0].metrics.cpu)} of a CPU core.`);
  }
  const sleepable = sleepCandidates(rows.map((r) => r.tab)).length;
  if (sleepable >= 3) out.push(`${sleepable} background tabs could be put to sleep to free memory. They reload when you click them.`);
  const dups = duplicatesToClose(rows.map((r) => r.tab)).length;
  if (dups) out.push(`${dups} duplicate ${dups === 1 ? 'tab is' : 'tabs are'} open.`);
  if (system?.memTotal && system.memAvail != null && 1 - system.memAvail / system.memTotal > 0.85) {
    out.push('Your computer is low on memory. Sleeping or closing heavy tabs will help.');
  }
  return out;
}
