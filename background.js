// Service worker: measures every tab in this profile through Chrome's DevTools protocol.
// It attaches to each tab for about a second, reads performance counters, then detaches.
import { unmeasurableReason, metricsFromSamples, systemCpu } from './lib/analyze.js';

const SAMPLE_MS = 1000;
let running = null;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const send = (tabId, method, params) => chrome.debugger.sendCommand({ tabId }, method, params);

function friendly(err) {
  const msg = String(err?.message || err);
  if (/another debugger/i.test(msg)) return 'Another debugger (DevTools or an extension) is attached';
  if (/file:/i.test(msg) || /Cannot access/i.test(msg)) return 'Chrome does not allow access to this page';
  if (/No tab with given id|detached|closed/i.test(msg)) return 'Tab closed or reloaded while measuring';
  return 'Could not be measured';
}

async function sample(tabId) {
  const [perf, heap] = await Promise.all([
    send(tabId, 'Performance.getMetrics'),
    send(tabId, 'Runtime.getHeapUsage').catch(() => null),
  ]);
  return { m: Object.fromEntries(perf.metrics.map((x) => [x.name, x.value])), heap, t: performance.now() };
}

async function measureAll() {
  const [tabs, windows] = await Promise.all([chrome.tabs.query({}), chrome.windows.getAll()]);
  const results = new Map();
  const attached = [];
  const cpuBefore = await chrome.system.cpu.getInfo().catch(() => null);

  await Promise.all(tabs.map(async (tab) => {
    const reason = unmeasurableReason(tab);
    if (reason) { results.set(tab.id, { reason }); return; }
    try {
      await chrome.debugger.attach({ tabId: tab.id }, '1.3');
      attached.push(tab.id);
      await send(tab.id, 'Performance.enable');
    } catch (e) {
      results.set(tab.id, { reason: friendly(e) });
    }
  }));

  try {
    const first = new Map();
    await Promise.all(attached.map(async (id) => {
      try { first.set(id, await sample(id)); } catch (e) { results.set(id, { reason: friendly(e) }); }
    }));
    await sleep(SAMPLE_MS);
    await Promise.all(attached.map(async (id) => {
      const a = first.get(id);
      if (!a) return;
      try { results.set(id, { metrics: metricsFromSamples(a, await sample(id)) }); } catch (e) { results.set(id, { reason: friendly(e) }); }
    }));
  } finally {
    // Always detach, so the "debugging this browser" bar goes away.
    await Promise.all(attached.map((id) => chrome.debugger.detach({ tabId: id }).catch(() => {})));
  }

  const [mem, cpuAfter] = await Promise.all([
    chrome.system.memory.getInfo().catch(() => null),
    chrome.system.cpu.getInfo().catch(() => null),
  ]);

  const snapshot = {
    at: Date.now(),
    windows: windows.map((w) => ({ id: w.id, focused: w.focused, incognito: w.incognito, type: w.type })),
    rows: tabs.map((tab) => ({
      tab: {
        id: tab.id, windowId: tab.windowId, index: tab.index, title: tab.title, url: tab.url || tab.pendingUrl || '',
        active: tab.active, pinned: tab.pinned, audible: tab.audible, discarded: tab.discarded,
        lastAccessed: tab.lastAccessed, incognito: tab.incognito, status: tab.status,
      },
      ...(results.get(tab.id) || { reason: 'Could not be measured' }),
    })),
    system: {
      memTotal: mem?.capacity ?? null,
      memAvail: mem?.availableCapacity ?? null,
      cpu: systemCpu(cpuBefore, cpuAfter),
      cpuModel: cpuAfter?.modelName ?? null,
      cores: cpuAfter?.numOfProcessors ?? null,
    },
  };
  await chrome.storage.session.set({ snapshot });
  return snapshot;
}

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (sender.id !== chrome.runtime.id || msg?.type !== 'measure') return false;
  running ||= measureAll().finally(() => { running = null; });
  running.then((s) => reply({ ok: true, snapshot: s }), (e) => reply({ ok: false, error: String(e?.message || e) }));
  return true;
});
