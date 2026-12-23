import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  unmeasurableReason, hostOf, metricsFromSamples, systemCpu, findDuplicates, duplicatesToClose,
  sleepCandidates, sortRows, groupRows, formatBytes, formatPct, insights,
} from '../lib/analyze.js';

const tab = (id, url, extra = {}) => ({ id, url, title: `T${id}`, windowId: 1, active: false, pinned: false, audible: false, discarded: false, lastAccessed: id, ...extra });
const row = (t, memory, cpu = 0) => ({ tab: t, metrics: memory == null ? undefined : { memory, cpu } });

test('which tabs can be measured', () => {
  assert.equal(unmeasurableReason(tab(1, 'https://example.com')), null);
  assert.match(unmeasurableReason(tab(1, 'chrome://settings')), /Chrome page/);
  assert.match(unmeasurableReason(tab(1, 'chrome-extension://abc/popup.html')), /Chrome page/);
  assert.match(unmeasurableReason(tab(1, 'https://chromewebstore.google.com/detail/x')), /Web Store/);
  assert.match(unmeasurableReason(tab(1, 'https://example.com', { discarded: true })), /Sleeping/);
  assert.match(unmeasurableReason(tab(1, '')), /Not loaded/);
});

test('hostOf', () => {
  assert.equal(hostOf('https://www.youtube.com/watch?v=1'), 'youtube.com');
  assert.equal(hostOf('file:///C:/a.html'), 'Local file');
  assert.equal(hostOf('not a url'), '');
});

test('metrics from two DevTools samples', () => {
  const a = { t: 0, m: { TaskDuration: 1.0, ScriptDuration: 0.5, JSHeapUsedSize: 10 }, heap: null };
  const b = { t: 1000, m: { TaskDuration: 1.25, ScriptDuration: 0.6, JSHeapUsedSize: 20, JSHeapTotalSize: 40, Nodes: 900 },
    heap: { usedSize: 20, totalSize: 40, embedderHeapUsedSize: 5, backingStorageSize: 3 } };
  const m = metricsFromSamples(a, b);
  assert.equal(m.memory, 28);
  assert.ok(Math.abs(m.cpu - 0.25) < 1e-9);
  assert.ok(Math.abs(m.scriptCpu - 0.1) < 1e-9);
  assert.equal(m.nodes, 900);
  assert.equal(metricsFromSamples(a, { ...b, heap: null }).memory, 20, 'falls back to JS heap');
  assert.equal(metricsFromSamples(a, { ...b, m: { ...b.m, TaskDuration: 9 } }).cpu, 1, 'capped at 100%');
});

test('system CPU from processor counters', () => {
  const before = { processors: [{ usage: { idle: 100, total: 200 } }, { usage: { idle: 100, total: 200 } }] };
  const after = { processors: [{ usage: { idle: 150, total: 300 } }, { usage: { idle: 190, total: 300 } }] };
  assert.ok(Math.abs(systemCpu(before, after) - 0.3) < 1e-9);
  assert.equal(systemCpu(null, after), null);
});

test('duplicates keep the active or most recent copy and never close pinned tabs', () => {
  const tabs = [
    tab(1, 'https://a.com/x#top'), tab(2, 'https://a.com/x', { active: true }), tab(3, 'https://a.com/x'),
    tab(4, 'https://b.com', { pinned: true }), tab(5, 'https://b.com'), tab(6, 'https://c.com'),
  ];
  assert.equal(findDuplicates(tabs).size, 2);
  assert.deepEqual(duplicatesToClose(tabs).sort(), [1, 3, 5]);
});

test('sleep candidates skip active, pinned, playing, sleeping and Chrome pages', () => {
  const tabs = [tab(1, 'https://a.com'), tab(2, 'https://a.com', { active: true }), tab(3, 'https://a.com', { pinned: true }),
    tab(4, 'https://a.com', { audible: true }), tab(5, 'https://a.com', { discarded: true }), tab(6, 'chrome://newtab')];
  assert.deepEqual(sleepCandidates(tabs), [1]);
});

test('sorting and grouping', () => {
  const rows = [row(tab(1, 'https://a.com'), 100, 0.5), row(tab(2, 'https://b.com', { windowId: 2 }), 300, 0), row(tab(3, 'https://a.com'), 50), row(tab(4, 'chrome://x'))];
  assert.deepEqual(sortRows(rows, 'memory').map((r) => r.tab.id), [2, 1, 3, 4]);
  assert.deepEqual(sortRows(rows, 'cpu').map((r) => r.tab.id)[0], 1);
  const bySite = groupRows(rows, 'site');
  assert.equal(bySite[0].label, 'b.com');
  assert.equal(bySite.find((g) => g.label === 'a.com').memory, 150);
  const byWin = groupRows(rows, 'window', (id) => `W${id}`);
  assert.deepEqual(byWin.map((g) => g.label), ['W2', 'W1']);
  assert.equal(groupRows(rows, 'none')[0].rows.length, 4);
});

test('formatting', () => {
  assert.equal(formatBytes(512), '512 B');
  assert.equal(formatBytes(1536), '1.5 KB');
  assert.equal(formatBytes(401.2 * 1024 * 1024), '401 MB');
  assert.equal(formatBytes(2 * 1024 ** 3), '2.0 GB');
  assert.equal(formatBytes(null), '—');
  assert.equal(formatPct(0.004), '<1%');
  assert.equal(formatPct(0.256), '26%');
  assert.equal(formatPct(null), '—');
});

test('insights name the heaviest tab', () => {
  const rows = [row(tab(1, 'https://a.com', { title: 'YouTube' }), 300 * 1024 ** 2, 0.4), row(tab(2, 'https://b.com'), 100 * 1024 ** 2)];
  const text = insights(rows, { memTotal: 100, memAvail: 5 }).join('\n');
  assert.match(text, /YouTube.*300 MB.*75%/);
  assert.match(text, /busy right now/);
  assert.match(text, /low on memory/);
});

test('extension safety rules', () => {
  const manifest = JSON.parse(readFileSync(new URL('../manifest.json', import.meta.url), 'utf8'));
  assert.ok(manifest.description.length <= 132);
  assert.equal(manifest.host_permissions, undefined);
  assert.equal(manifest.content_scripts, undefined);
  assert.match(manifest.content_security_policy.extension_pages, /connect-src 'none'/);
  for (const f of ['popup.js', 'background.js', 'lib/analyze.js']) {
    const src = readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
    assert.ok(!/innerHTML|eval\(|new Function|fetch\(|XMLHttpRequest/.test(src), `${f} uses an unsafe API`);
  }
});
