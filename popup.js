import {
  sortRows, groupRows, formatBytes, formatPct, hostOf, insights,
  duplicatesToClose, sleepCandidates, findDuplicates,
} from './lib/analyze.js';

const $ = (id) => document.getElementById(id);
const isFull = new URLSearchParams(location.search).has('full');
document.body.classList.toggle('full', isFull);

const state = { snap: null, selected: new Set(), expanded: new Set(), measuring: false };

function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style') Object.assign(el.style, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of children.flat()) if (c != null && c !== false) el.append(c instanceof Node ? c : String(c));
  return el;
}

let toastTimer;
function toast(msg) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
}

const favicon = (url) => `/_favicon/?pageUrl=${encodeURIComponent(url || 'about:blank')}&size=32`;

async function measure() {
  if (state.measuring) return;
  state.measuring = true;
  const btn = $('btn-refresh');
  btn.disabled = true;
  btn.textContent = 'Measuring…';
  try {
    const res = await chrome.runtime.sendMessage({ type: 'measure' });
    if (!res?.ok) throw new Error(res?.error || 'Measurement failed');
    state.snap = res.snapshot;
    render();
  } catch (e) {
    toast(`Could not measure: ${e.message}`);
  } finally {
    state.measuring = false;
    btn.disabled = false;
    btn.textContent = '⟳ Refresh';
  }
}

function windowLabeler() {
  const ids = state.snap.windows.filter((w) => w.type === 'normal' || w.type === 'popup').map((w) => w.id);
  return (id) => {
    const w = state.snap.windows.find((x) => x.id === id);
    const n = ids.indexOf(id) + 1;
    return `Window ${n || '?'}${w?.focused ? ' (current)' : ''}${w?.incognito ? ' · Incognito' : ''}`;
  };
}

function visibleRows() {
  const q = $('q').value.trim().toLowerCase();
  const hide = $('hide-sleeping').checked;
  return state.snap.rows.filter((r) =>
    (!hide || !r.tab.discarded)
    && (!q || `${r.tab.title} ${r.tab.url}`.toLowerCase().includes(q)));
}

function render() {
  const s = state.snap;
  if (!s) return;
  const sys = s.system;
  if (sys.memTotal) {
    const used = sys.memTotal - sys.memAvail;
    const f = used / sys.memTotal;
    $('sys-mem').textContent = `${formatBytes(used)} of ${formatBytes(sys.memTotal)} (${Math.round(f * 100)}%)`;
    setFill('sys-mem-fill', f);
  }
  $('sys-cpu').textContent = sys.cpu == null ? '—' : `${formatPct(sys.cpu)}${sys.cores ? ` · ${sys.cores} cores` : ''}`;
  setFill('sys-cpu-fill', sys.cpu ?? 0);

  const measured = s.rows.filter((r) => r.metrics);
  const total = measured.reduce((a, r) => a + r.metrics.memory, 0);
  const sleeping = s.rows.filter((r) => r.tab.discarded).length;
  const other = s.rows.length - measured.length - sleeping;
  const windows = new Set(s.rows.map((r) => r.tab.windowId)).size;
  $('summary').textContent = `${s.rows.length} tabs in ${windows} ${windows === 1 ? 'window' : 'windows'} · measured tabs use ${formatBytes(total)}`
    + `${sleeping ? ` · ${sleeping} sleeping` : ''}${other ? ` · ${other} not measurable` : ''}`;
  $('updated').textContent = `Updated ${new Date(s.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`;

  $('insights').replaceChildren(...insights(s.rows, sys).map((t) => h('li', {}, t)));

  const dupCount = duplicatesToClose(s.rows.map((r) => r.tab)).length;
  $('btn-dups').textContent = `Close duplicates (${dupCount})`;
  $('btn-dups').disabled = !dupCount;
  const sleepable = sleepCandidates(s.rows.map((r) => r.tab)).length;
  $('btn-sleep-all').textContent = `💤 Sleep background tabs (${sleepable})`;
  $('btn-sleep-all').disabled = !sleepable;

  const maxMem = Math.max(1, ...measured.map((r) => r.metrics.memory));
  const dups = findDuplicates(s.rows.map((r) => r.tab));
  const dupIds = new Set([...dups.values()].flat());
  const rows = sortRows(visibleRows(), $('sort').value);
  const groups = groupRows(rows, $('group').value, windowLabeler());
  const list = $('list');
  list.replaceChildren();
  if (!rows.length) list.append(h('div', { class: 'empty' }, 'No tabs match.'));
  for (const g of groups) {
    if (g.label != null) {
      list.append(h('div', { class: 'group-head' },
        h('span', {}, g.label, h('span', { class: 'muted' }, ` · ${g.rows.length} ${g.rows.length === 1 ? 'tab' : 'tabs'}`)),
        h('span', { class: 'r' }, formatBytes(g.memory)),
        h('span', { class: 'r' }, formatPct(g.cpu)), h('span')));
    }
    for (const r of g.rows) list.append(...rowEls(r, maxMem, dupIds.has(r.tab.id)));
  }
  renderBulk();
}

function setFill(id, f) {
  const el = $(id);
  el.style.width = `${Math.min(100, f * 100).toFixed(1)}%`;
  el.className = f > 0.85 ? 'hot' : f > 0.65 ? 'warm' : '';
}

function rowEls(r, maxMem, isDup) {
  const t = r.tab;
  const m = r.metrics;
  const sel = state.selected.has(t.id);
  const open = state.expanded.has(t.id);
  const badges = [
    t.active && h('span', { class: 'badge' }, 'current'),
    t.pinned && h('span', { class: 'badge' }, 'pinned'),
    t.audible && h('span', { class: 'badge' }, '🔊 playing'),
    t.discarded && h('span', { class: 'badge sleep' }, '💤 sleeping'),
    isDup && h('span', { class: 'badge warn' }, 'duplicate'),
  ];
  const memF = m ? m.memory / maxMem : 0;
  const row = h('div', { class: `row${sel ? ' selected' : ''}${t.discarded ? ' dim' : ''}` },
    h('input', {
      type: 'checkbox', 'aria-label': `Select ${t.title}`, checked: sel,
      onchange: (e) => { e.target.checked ? state.selected.add(t.id) : state.selected.delete(t.id); render(); },
    }),
    h('button', {
      class: 'tab-cell', type: 'button', title: 'Show details', 'aria-expanded': String(open),
      onclick: () => { open ? state.expanded.delete(t.id) : state.expanded.add(t.id); render(); },
    },
    h('img', { src: favicon(t.url), width: 16, height: 16, alt: '' }),
    h('span', { class: 'tab-text' },
      h('span', { class: 'tab-title' }, t.title || t.url || 'Untitled'),
      h('span', { class: 'tab-sub' }, hostOf(t.url) || t.url, ...badges))),
    h('div', { class: 'mem r' },
      m ? [h('span', {}, formatBytes(m.memory)), h('div', { class: 'mini-bar' }, h('div', { class: memF > 0.66 ? 'hot' : memF > 0.33 ? 'warm' : '', style: { width: `${Math.max(2, memF * 100).toFixed(1)}%` } }))]
        : h('span', { class: 'muted', title: r.reason }, t.discarded ? '~0' : '—')),
    h('span', { class: `r cpu${m && m.cpu >= 0.5 ? ' hot' : m && m.cpu >= 0.15 ? ' warm' : ''}` }, m ? formatPct(m.cpu) : '—'),
    h('span', { class: 'actions' },
      h('button', { class: 'icon-btn small', type: 'button', title: 'Go to tab', 'aria-label': 'Go to tab', onclick: () => focusTab(t) }, '↗'),
      h('button', { class: 'icon-btn small', type: 'button', title: t.active ? 'The current tab can\'t sleep' : 'Sleep: free its memory, reloads when clicked', 'aria-label': 'Sleep tab', disabled: t.active || t.discarded, onclick: () => sleepTabs([t.id]) }, '💤'),
      h('button', { class: 'icon-btn small danger', type: 'button', title: 'Close tab', 'aria-label': 'Close tab', onclick: () => closeTabs([t.id]) }, '✕')));
  if (!open) return [row];
  return [row, details(r)];
}

function details(r) {
  const m = r.metrics;
  const t = r.tab;
  const item = (k, v) => [h('dt', {}, k), h('dd', {}, v ?? '—')];
  const num = (v) => (v == null ? '—' : Math.round(v).toLocaleString());
  const items = m ? [
    ...item('Total measured memory', formatBytes(m.memory)),
    ...item('JavaScript heap (used / reserved)', `${formatBytes(m.jsHeapUsed)} / ${formatBytes(m.jsHeapTotal)}`),
    ...item('Page (DOM) memory', formatBytes(m.embedderHeap)),
    ...item('Buffers and arrays', formatBytes(m.backingStorage)),
    ...item('CPU now (main thread)', formatPct(m.cpu)),
    ...item('Running scripts', formatPct(m.scriptCpu)),
    ...item('CPU of its whole process', m.processCpu == null ? '—' : `${formatPct(m.processCpu)} (may be shared with other tabs of the same site)`),
    ...item('CPU time since opened', m.cpuTimeTotal == null ? '—' : `${m.cpuTimeTotal.toFixed(1)} s`),
    ...item('Page elements (DOM nodes)', num(m.nodes)),
    ...item('Frames / documents', `${num(m.frames)} / ${num(m.documents)}`),
    ...item('Event listeners', num(m.listeners)),
  ] : [...item('Status', r.reason)];
  items.push(...item('Last used', t.lastAccessed ? new Date(t.lastAccessed).toLocaleString() : '—'));
  items.push(...item('Address', h('span', { class: 'url' }, t.url)));
  return h('dl', { class: 'details' }, items);
}

function renderBulk() {
  const n = state.selected.size;
  $('bulk').hidden = !n;
  $('bulk-count').textContent = `${n} selected`;
}

async function focusTab(t) {
  await chrome.tabs.update(t.id, { active: true });
  await chrome.windows.update(t.windowId, { focused: true });
}

async function sleepTabs(ids) {
  let n = 0;
  for (const id of ids) {
    const row = state.snap.rows.find((r) => r.tab.id === id);
    if (!row || row.tab.active || row.tab.discarded) continue;
    try {
      const nt = await chrome.tabs.discard(id);
      if (nt) {
        n++;
        row.tab = { ...row.tab, id: nt.id, discarded: true };
        delete row.metrics;
        row.reason = 'Sleeping (uses almost no memory)';
      }
    } catch { /* tab may have closed */ }
  }
  state.selected.clear();
  render();
  toast(n ? `${n} ${n === 1 ? 'tab is' : 'tabs are'} now sleeping. They reload when you click them.` : 'Nothing to put to sleep.');
}

async function closeTabs(ids) {
  if (!ids.length) return;
  if (ids.length > 1 && !confirm(`Close ${ids.length} tabs?`)) return;
  await chrome.tabs.remove(ids).catch(() => {});
  const gone = new Set(ids);
  state.snap.rows = state.snap.rows.filter((r) => !gone.has(r.tab.id));
  for (const id of ids) state.selected.delete(id);
  render();
  toast(`Closed ${ids.length} ${ids.length === 1 ? 'tab' : 'tabs'}. Press Ctrl+Shift+T in Chrome to reopen.`);
}

$('btn-refresh').addEventListener('click', measure);
$('btn-expand').addEventListener('click', () => {
  chrome.tabs.create({ url: chrome.runtime.getURL('popup.html?full=1') });
  window.close();
});
for (const id of ['q', 'sort', 'group', 'hide-sleeping']) $(id).addEventListener('input', render);
$('btn-sleep-all').addEventListener('click', () => sleepTabs(sleepCandidates(state.snap.rows.map((r) => r.tab))));
$('btn-dups').addEventListener('click', () => closeTabs(duplicatesToClose(state.snap.rows.map((r) => r.tab))));
$('bulk-sleep').addEventListener('click', () => sleepTabs([...state.selected]));
$('bulk-close').addEventListener('click', () => closeTabs([...state.selected]));
$('bulk-clear').addEventListener('click', () => { state.selected.clear(); render(); });
$('btn-expand').hidden = isFull;

// Show the last measurement instantly, then measure fresh.
const { snapshot } = await chrome.storage.session.get('snapshot');
if (snapshot) { state.snap = snapshot; render(); }
measure();
