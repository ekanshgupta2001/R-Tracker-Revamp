// RTStore's storage-quota chain (node --test): js/schema.js + js/store.js in a Node vm
// over a fake sessionStorage with a byte budget. When rt-state no longer fits, save()
// gives things up in this order, stopping as soon as the state fits again:
//   1. the cached 3D robot model (rt-stl-model)
//   2. the personal-best traces (driver.traces)
//   3. practice history: drills down to the newest 50, daily days to the newest 30
//   4. older history (coach reports, runs, attempts, reviews)
// and if nothing fits, keeps the state in memory and reports 'quota'.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

function fakeStorage(budget) {
  const data = new Map();
  const used = (skip) => [...data].reduce((n, [k, v]) => n + (k === skip ? 0 : k.length + v.length), 0);
  return {
    budget,
    data,
    getItem: k => (data.has(k) ? data.get(k) : null),
    removeItem: k => { data.delete(k); },
    setItem(k, v) {
      v = String(v);
      if (used(k) + k.length + v.length > this.budget) { const e = new Error('quota'); e.name = 'QuotaExceededError'; throw e; }
      data.set(k, v);
    }
  };
}

function loadStore(storage) {
  const sb = { console: { warn() {}, info() {}, error: console.error, log() {} }, JSON, Date, Math };
  sb.window = sb;
  sb.sessionStorage = storage;
  sb.addEventListener = () => {};
  vm.createContext(sb);
  vm.runInContext(read('js/schema.js'), sb, { filename: 'js/schema.js' });
  vm.runInContext(read('js/store.js'), sb, { filename: 'js/store.js' });
  return sb.RTStore;
}

// Practice data and history big enough that each step frees a known amount.
function fill(s) {
  const q = [0, 0, 0];
  for (let i = 1; i < 300; i++) q.push(i % 2 ? 11 : -11, i % 2 ? -12 : 12, 3);
  for (let id = 1; id <= 12; id++) s.driver.traces[id] = { v: 1, ms: 29900, rs: 18, q: q.slice(), cp: [1000], at: id };
  for (let i = 0; i < 150; i++) s.driver.drills.push({ drillId: 'reaction', score: 70, metrics: { seed: i, reachMs: 1800, reactMs: 320, reached: 6, targets: 6, collisions: 0, defaultPhysics: true }, sessionId: 's_1', timestamp: i });
  for (let i = 0; i < 60; i++) s.driver.daily.push({ date: '2026-01-' + String(1 + (i % 28)).padStart(2, '0'), levelId: 1 + (i % 12), variant: { xf: 'rot180', startHdg: 0 }, attempts: 3, best: { timeMs: 4000, pathAccuracy: 90, collisions: 0 }, lastPlayed: i });
  for (let i = 0; i < 400; i++) s.driver.runs.push({ levelId: 1 + (i % 12), sessionId: 's_' + (i % 9), completed: true, timeMs: 3000, pathAccuracy: 90, collisions: 0, atSpeedFraction: 0.5, styleMetrics: { smoothness: 70, stability: 70, strafe: null, turn: 60, turnOvershootDeg: 9.5, recovery: 70, sufficient: true }, physics: { maxSpd: 6.5, turnRate: 380, accel: 20, braking: 20, inputDelay: 80 }, rated: true, timestamp: i });
  for (let i = 0; i < 12; i++) s.driver.coachReports.push({ overallScore: 70, generatedAt: i, overallSummary: 'x'.repeat(400) });
}
const size = s => 'rt-state'.length + JSON.stringify(s).length;

// Sizes of the state after each step of the chain, computed on plain copies.
function stepSizes() {
  const S = (() => { const sb = { window: {} }; sb.window = sb; vm.runInNewContext(read('js/schema.js'), sb); return sb.RTSchema; })();
  const s = JSON.parse(JSON.stringify(S.createEmptyState()));
  fill(s);
  const full = size(s);
  s.driver.traces = {};
  const noTraces = size(s);
  s.driver.drills.splice(0, s.driver.drills.length - 50);
  s.driver.daily.splice(0, s.driver.daily.length - 30);
  const practiceTrimmed = size(s);
  s.driver.runs.splice(0, s.driver.runs.length - 200);
  s.driver.coachReports.splice(0, s.driver.coachReports.length - 3);
  const historyTrimmed = size(s);
  return { full, noTraces, practiceTrimmed, historyTrimmed };
}
const SZ = stepSizes();

function run(budget, withStl) {
  const storage = fakeStorage(1e9);
  const store = loadStore(storage);
  if (withStl) storage.setItem('rt-stl-model', 'x'.repeat(withStl));
  storage.budget = budget;
  store.update(fill);
  const s = JSON.parse(JSON.stringify(store.get()));
  return { s, storage, err: store.lastSaveError, saved: storage.getItem('rt-state') !== null && JSON.parse(storage.getItem('rt-state')).driver.runs.length > 0 };
}

test('the step sizes make every branch of the chain reachable', () => {
  assert.ok(SZ.full > SZ.noTraces && SZ.noTraces > SZ.practiceTrimmed && SZ.practiceTrimmed > SZ.historyTrimmed, JSON.stringify(SZ));
});

test('1. the cached 3D model goes first; nothing in the state is touched', () => {
  const r = run(SZ.full + 2000, 50000);
  assert.equal(r.err, null);
  assert.equal(r.storage.getItem('rt-stl-model'), null);
  assert.equal(Object.keys(r.s.driver.traces).length, 12);
  assert.equal(r.s.driver.drills.length, 150);
  assert.equal(r.s.driver.runs.length, 400);
});

test('2. then the personal-best traces, and only them', () => {
  const r = run(SZ.noTraces + 500, 50000);
  assert.equal(r.err, null);
  assert.equal(r.storage.getItem('rt-stl-model'), null);
  assert.deepEqual(r.s.driver.traces, {});
  assert.equal(r.s.driver.drills.length, 150);
  assert.equal(r.s.driver.daily.length, 60);
  assert.equal(r.s.driver.runs.length, 400);
  assert.equal(r.s.driver.coachReports.length, 12);
  assert.ok(r.saved);
});

test('3. then drills to the newest 50 and daily days to the newest 30, before any history', () => {
  const r = run(SZ.practiceTrimmed + 500, 0);
  assert.equal(r.err, null);
  assert.deepEqual(r.s.driver.traces, {});
  assert.equal(r.s.driver.drills.length, 50);
  assert.equal(r.s.driver.drills[0].timestamp, 100, 'the newest are kept');
  assert.equal(r.s.driver.daily.length, 30);
  assert.equal(r.s.driver.daily[29].lastPlayed, 59);
  assert.equal(r.s.driver.runs.length, 400, 'runs are untouched');
  assert.equal(r.s.driver.coachReports.length, 12);
  assert.ok(r.saved);
});

test('4. then the older history; 5. past that the state stays in memory only', () => {
  const r = run(SZ.historyTrimmed + 500, 0);
  assert.equal(r.err, null);
  assert.equal(r.s.driver.runs.length, 200);
  assert.equal(r.s.driver.coachReports.length, 3);
  assert.equal(r.s.driver.drills.length, 50);
  const none = run(2000, 0);
  assert.equal(none.err, 'quota');
  assert.equal(none.storage.getItem('rt-state') !== null && JSON.parse(none.storage.getItem('rt-state')).driver.runs.length > 0, false);
  assert.equal(none.s.driver.runs.length, 200, 'kept in memory');
});
