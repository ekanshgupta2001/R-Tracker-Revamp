// Medal targets (node --test): starsFor() in js/teleop/levels.js gives exactly the stars
// the inline thresholds in finishLevel() gave before it (3 = accuracy ≥ 0.95 and time ≤
// 0.50 × limit; 2 = ≥ 0.85 and ≤ 0.65; else 1) on a dense grid and on every boundary, and
// medalTargets() shows the same thresholds: gold is par pace on every level.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const sb = { window: {}, console };
sb.window.window = sb.window;
vm.createContext(sb);
vm.runInContext('const FIELD_FT = 12; let inp = {}, keys = {}, gpIdx = null, inputBuffer = [], inputTime = 0;', sb);
vm.runInContext(read('js/level-table.js'), sb, { filename: 'js/level-table.js' });
vm.runInContext(read('js/teleop/levels.js'), sb, { filename: 'js/teleop/levels.js' });
const { starsFor, medalTargets, LEVELS } = vm.runInContext('({ starsFor, medalTargets, LEVELS })', sb);
const TABLE = sb.window.RT_LEVEL_TABLE;

// The rule as finishLevel() wrote it before medal targets existed.
function oldStars(avgAcc, timeFrac) {
  let starCount;
  if      (avgAcc >= 0.95 && timeFrac <= 0.50) starCount = 3;
  else if (avgAcc >= 0.85 && timeFrac <= 0.65) starCount = 2;
  else                                          starCount = 1;
  return starCount;
}

test('starsFor matches the old thresholds on a dense grid and on every boundary', () => {
  const accs = [], fracs = [];
  for (let i = 0; i <= 400; i++) { accs.push(i / 400); fracs.push(i / 400 * 1.2); }
  const eps = [0, 1e-12, -1e-12, 1e-9, -1e-9];
  for (const b of [0.85, 0.95]) for (const e of eps) accs.push(b + e);
  for (const b of [0.5, 0.65, 1]) for (const e of eps) fracs.push(b + e);
  // real runs: accuracy is inside / frames, the fraction is elapsed / limit
  for (const def of LEVELS) for (let ms = 100; ms <= def.timeLimit * 1000; ms += 50) fracs.push((ms / 1000) / def.timeLimit);
  accs.push(171 / 180, 153 / 180, 19 / 20, 17 / 20);
  let n = 0;
  for (const a of accs) for (const f of fracs) { assert.equal(starsFor(a, f), oldStars(a, f), `acc ${a} frac ${f}`); n++; }
  assert.ok(n > 150000, n + ' cases');
});

test('medalTargets: gold ≤ half the limit (par pace) at 95%, silver ≤ 0.65 at 85%, bronze any finish', () => {
  for (const def of LEVELS) {
    const [g, s, b] = medalTargets(def);
    assert.deepEqual([g.medal, s.medal, b.medal], ['gold', 'silver', 'bronze']);
    assert.deepEqual([g.stars, s.stars, b.stars], [3, 2, 1]);
    assert.equal(g.timeS, def.timeLimit * 0.5);
    assert.equal(s.timeS, def.timeLimit * 0.65);
    assert.equal(b.timeS, def.timeLimit);
    assert.deepEqual([g.accuracy, s.accuracy, b.accuracy], [0.95, 0.85, 0]);
    // gold is par pace: the limit is 2 × par rounded up to a second
    assert.ok(g.timeS * 1000 >= TABLE.get(def.id).parTimeMs, `level ${def.id}: gold ${g.timeS}s vs par ${TABLE.get(def.id).parTimeMs}ms`);
    // what is printed never promises more than the rule keeps: a run at the shown time earns that medal
    for (const t of [g, s, b]) {
      assert.ok(t.shownS <= t.timeS + 1e-9 && t.timeS - t.shownS < 0.1, `level ${def.id} ${t.medal}: shown ${t.shownS} exact ${t.timeS}`);
      assert.equal(starsFor(t.accuracy || 0.5, t.shownS / def.timeLimit), t.stars, `level ${def.id} ${t.medal} at the shown time`);
    }
  }
  // e.g. level 3 (9 s): gold 4.5 s, silver 5.85 s shown as 5.8, bronze 9 s
  const l3 = medalTargets(LEVELS[2]);
  assert.deepEqual([...l3.map(t => t.shownS)], [4.5, 5.8, 9]);
});
