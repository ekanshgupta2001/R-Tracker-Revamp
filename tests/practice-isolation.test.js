// Practice never feeds the rating (node --test): js/teleop/persist.js's practice writers
// (drills, the daily challenge, personal-best traces) run against the real RTStore (memory
// backend) seeded with rated runs. Hundreds of drill and daily results later, driver.runs,
// driver.levels and stats.overallRating are exactly as they were, rate(runs) gives the same
// answer, and the practice lists sit at their caps in their own collections.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

function load() {
  const sb = { console: { warn() {}, info() {}, log() {}, error: console.error }, __RT_BACKEND: 'memory', addEventListener() {} };
  sb.window = sb;
  vm.createContext(sb);
  vm.runInContext('const FIELD_FT = 12;', sb);
  for (const f of ['js/schema.js', 'js/store.js', 'js/level-table.js', 'js/driver-rating.js', 'js/teleop/robot.js', 'js/teleop/levels.js', 'js/teleop/persist.js']) {
    vm.runInContext(read(f), sb, { filename: f });
  }
  return sb;
}
const plain = v => JSON.parse(JSON.stringify(v));

// The expert fixture set, as stored runs (par multiples resolved against the table).
function storedRuns(sb) {
  const sets = JSON.parse(read('tests/fixtures/driver-runs.json')).sets;
  let ts = 1_700_000_000_000;
  return sets.expert.map(r => {
    const out = Object.assign({}, r, { timeMs: Math.round(sb.RT_LEVEL_TABLE.get(r.levelId).parTimeMs * r.parMultiple), timestamp: (ts += 60_000), rated: true });
    delete out.parMultiple;
    return out;
  });
}

test('hundreds of drill and daily results leave runs, levels, the rating and rate(runs) unchanged', () => {
  const sb = load();
  const runs = storedRuns(sb);
  sb.RTStore.update(s => {
    s.driver.runs = runs;
    s.driver.levels['1'] = { bestStars: 3, rating: 'gold', bestTime: 1.6, bestAccuracy: 98, attempts: 3, completions: 3, firstCompletedAt: 1, lastPlayed: 2 };
    s.driver.stats.overallRating = 93;
  });
  const before = plain(sb.RTStore.get().driver);
  const rating = plain(sb.RTDriverRating.rate(before.runs, sb.RT_LEVEL_TABLE));
  assert.ok(rating.ratedLevels > 0);

  const ids = sb.RTSchema.DRILL_IDS;
  for (let i = 0; i < 450; i++) {
    sb.recordDrillResult(ids[i % 3], i % 101, { seed: i, reachMs: 1500, reactMs: 300, reached: 6, targets: 6, collisions: i % 2, defaultPhysics: i % 7 !== 0 });
  }
  for (let d = 0; d < 120; d++) {
    const date = new Date(2026, 0, 1 + d);
    const key = date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0');
    const ch = { date: key, levelId: 1 + (d % 12), xf: ['rot180', 'mirror-x', 'mirror-y'][d % 3], startHdg: [0, 90, 180, -90][d % 4], timeLimit: 20 };
    sb.recordDailyResult(ch, { completed: d % 4 !== 0, timeMs: 5000 + d, pathAccuracy: 90, collisions: 0 });
    sb.recordDailyResult(ch, { completed: true, timeMs: 4000, pathAccuracy: 97, collisions: 0 });
  }
  const after = plain(sb.RTStore.get().driver);
  assert.deepEqual(after.runs, before.runs, 'driver.runs');
  assert.deepEqual(after.levels, before.levels, 'driver.levels');
  assert.equal(after.stats.overallRating, 93);
  assert.deepEqual(plain(sb.RTDriverRating.rate(after.runs, sb.RT_LEVEL_TABLE)), rating, 'rate(runs)');
  // practice lives in its own collections, capped
  assert.equal(after.drills.length, sb.RTSchema.LIMITS.drills);
  assert.equal(after.daily.length, sb.RTSchema.LIMITS.daily);
  assert.ok(after.drills.every(d => sb.RTSchema.isDrillResult(d)));
  assert.ok(after.daily.every(d => sb.RTSchema.isDailyEntry(d)));
  // the day's best is the higher medal, then the faster time
  const last = after.daily[after.daily.length - 1];
  assert.equal(last.attempts, 2);
  assert.deepEqual(last.best, { timeMs: 4000, pathAccuracy: 97, collisions: 0 });
  // the best per drill counts only default-physics results
  assert.equal(sb.drillBest('precision-park'), Math.max(...after.drills.filter(d => d.drillId === 'precision-park' && d.metrics.defaultPhysics).map(d => d.score)));
});

test('a personal-best trace is kept only when faster, and never touches the runs', () => {
  const sb = load();
  sb.RTStore.update(s => { s.driver.runs = storedRuns(sb); });
  const runs = plain(sb.RTStore.get().driver.runs);
  const t = ms => ({ v: 1, ms, rs: 18, q: [-80, -80, 0, 0, 5, 0], cp: [ms], at: 1 });
  assert.equal(sb.recordTrace(1, t(2000)), true);
  assert.equal(sb.recordTrace(1, t(2500)), false, 'slower: kept the faster one');
  assert.equal(sb.recordTrace(1, t(1800)), true);
  assert.equal(sb.recordTrace(1, { v: 1, ms: 1, q: [] }), false, 'malformed');
  assert.equal(sb.getTrace(1).ms, 1800);
  assert.deepEqual(plain(sb.RTStore.get().driver.runs), runs);
});
