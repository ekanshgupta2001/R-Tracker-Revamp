// Daily challenge (node --test): js/teleop/daily.js in a Node vm with the real LEVELS and
// COLLISION_ZONES. The key is the LOCAL date; the same key always draws the same challenge
// and different keys vary; rot180 maps the field elements onto themselves; and 400
// consecutive days all draw a path that passes the level clearance rule — checked here
// with an independent copy of the rule in tests/driver-rating.test.js.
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
for (const f of ['js/teleop/robot.js', 'js/teleop/levels.js', 'js/teleop/daily.js']) vm.runInContext(read(f), sb, { filename: f });
const D = sb.window.RTDaily;
const { LEVELS, COLLISION_ZONES: ZONES, LVL_ACC_TOL: TOL, LVL_CP_RADIUS } = vm.runInContext('({ LEVELS, COLLISION_ZONES, LVL_ACC_TOL, LVL_CP_RADIUS })', sb);
const OPTS = { tol: TOL, reach: LVL_CP_RADIUS + 0.5 };
const plain = v => JSON.parse(JSON.stringify(v));

// The rule from tests/driver-rating.test.js, as a predicate.
function passesClearance(p) {
  const HALF = 18 / 24, WALL = 6 - HALF, REACH = LVL_CP_RADIUS + 0.5;
  const clearance = (px, py, z) => Math.max(Math.max(0, z.x - z.w / 2 - px, px - (z.x + z.w / 2)), Math.max(0, z.y - z.h / 2 - py, py - (z.y + z.h / 2))) - HALF;
  if (!p.every(q => Math.abs(q.x) <= WALL && Math.abs(q.y) <= WALL)) return false;
  for (const z of ZONES) {
    if (clearance(p[0].x, p[0].y, z) < TOL) return false;
    for (let i = 0; i < p.length - 1; i++) {
      for (let k = 0; k <= 400; k++) {
        const t = k / 400, x = p[i].x + t * (p[i + 1].x - p[i].x), y = p[i].y + t * (p[i + 1].y - p[i].y);
        const c = clearance(x, y, z);
        if (c >= TOL) continue;
        const docking = p.some((cp, j) => j > 0 && Math.hypot(x - cp.x, y - cp.y) <= REACH);
        if (!(docking && c > 0)) return false;
      }
    }
  }
  return true;
}
function days(n, from = new Date(2026, 0, 1, 12)) {
  const out = [];
  for (let i = 0; i < n; i++) out.push(D.dateKey(new Date(from.getFullYear(), from.getMonth(), from.getDate() + i, 12)));
  return out;
}

test('the key is the local calendar date, never UTC', () => {
  assert.equal(D.dateKey(new Date(2026, 11, 1, 0, 5)), '2026-12-01');
  assert.equal(D.dateKey(new Date(2026, 11, 1, 23, 55)), '2026-12-01');
  assert.equal(D.dateKey(new Date(2027, 0, 9, 12)), '2027-01-09');
  assert.doesNotMatch(read('js/teleop/daily.js').replace(/\/\/.*$/gm, ''), /toISOString|getUTC/, 'no UTC date in the code');
  assert.equal(D.isKey('2026-02-29'), false);
  assert.equal(D.isKey('2028-02-29'), true);
  sb.window.RT_DAILY_DATE = '2026-07-04';
  assert.equal(D.todayKey(), '2026-07-04');
  sb.window.RT_DAILY_DATE = 'not a date';
  assert.equal(D.todayKey(), D.dateKey(new Date()));
  delete sb.window.RT_DAILY_DATE;
  assert.equal(D.keyDate('2026-12-01').getDate(), 1);
});

test('FNV-1a and mulberry32 are the standard functions', () => {
  assert.equal(D.fnv1a(''), 2166136261);
  assert.equal(D.fnv1a('a'), 0xe40c292c);
  assert.equal(D.fnv1a('foobar'), 0xbf9cf968);
  const r = D.mulberry32(1);
  const v = [r(), r(), r()];
  assert.ok(v.every(x => x >= 0 && x < 1));
  assert.deepEqual(v, [D.mulberry32(1)(), ...(() => { const q = D.mulberry32(1); q(); return [q(), q()]; })()]);
});

test('rot180 maps the field elements onto themselves; the mirrors do not', () => {
  const key = z => `${z.x.toFixed(3)},${z.y.toFixed(3)},${z.w},${z.h}`;
  const set = zs => zs.map(key).sort();
  assert.deepEqual(set(ZONES.map(z => plain(D.transformZone(z, 'rot180')))), set(ZONES));
  assert.notDeepEqual(set(ZONES.map(z => plain(D.transformZone(z, 'mirror-x')))), set(ZONES));
  assert.notDeepEqual(set(ZONES.map(z => plain(D.transformZone(z, 'mirror-y')))), set(ZONES));
  // so a rotated level is as clear as the level itself
  for (const def of LEVELS) assert.equal(passesClearance(plain(D.transformPath(def.path, 'rot180'))), true, 'level ' + def.id);
});

test('transforms move points and headings consistently (h clockwise from north)', () => {
  const p = { x: 1, y: 2, h: 30 };
  assert.deepEqual(plain(D.transformPoint(p, 'rot180')), { x: -1, y: -2, h: -150 });
  assert.deepEqual(plain(D.transformPoint(p, 'mirror-x')), { x: -1, y: 2, h: -30 });
  assert.deepEqual(plain(D.transformPoint(p, 'mirror-y')), { x: 1, y: -2, h: 150 });
  // a segment's heading still points along the transformed segment
  for (const xf of D.TRANSFORMS) {
    for (const def of LEVELS) {
      const t = D.transformPath(def.path, xf);
      for (let i = 0; i < t.length - 1; i++) {
        const dir = Math.atan2(t[i + 1].x - t[i].x, t[i + 1].y - t[i].y) * 180 / Math.PI;
        const orig = Math.atan2(def.path[i + 1].x - def.path[i].x, def.path[i + 1].y - def.path[i].y) * 180 / Math.PI;
        const off = d => ((d + 180) % 360 + 360) % 360 - 180;
        assert.ok(Math.abs(off((dir - t[i].h) - (orig - def.path[i].h) * (xf === 'rot180' ? 1 : -1))) < 1e-6, `${xf} level ${def.id} seg ${i}`);
      }
    }
  }
});

test('400 consecutive days: every challenge is a real level, a known transform and heading, and its path is clear', () => {
  const keys = days(400);
  const seen = { level: new Set(), xf: new Set(), hdg: new Set() };
  for (const k of keys) {
    const ch = plain(D.challenge(k, LEVELS, ZONES, OPTS));
    assert.equal(ch.date, k);
    assert.ok(ch.levelId >= 1 && ch.levelId <= 12);
    assert.ok(D.TRANSFORMS.includes(ch.xf), ch.xf);
    assert.ok([0, 90, 180, -90].includes(ch.startHdg));
    const def = LEVELS.find(l => l.id === ch.levelId);
    assert.equal(ch.timeLimit, def.timeLimit);
    assert.deepEqual(ch.path, plain(D.transformPath(def.path, ch.xf)));
    assert.equal(passesClearance(ch.path), true, `${k}: level ${ch.levelId} ${ch.xf}`);
    seen.level.add(ch.levelId); seen.xf.add(ch.xf); seen.hdg.add(ch.startHdg);
  }
  assert.equal(seen.level.size, 12, 'every level comes up');
  assert.ok(seen.xf.size >= 2, 'more than one transform: ' + [...seen.xf]);
  assert.equal(seen.hdg.size, 4);
});

test('the mirrors are drawn only when the mirrored path passes the rule', () => {
  let mirrored = 0;
  for (const def of LEVELS) {
    const allowed = plain(D.allowedTransforms(def, ZONES, OPTS));
    assert.ok(allowed.includes('rot180'));
    for (const xf of ['mirror-x', 'mirror-y']) assert.equal(allowed.includes(xf), passesClearance(plain(D.transformPath(def.path, xf))), `level ${def.id} ${xf}`);
    mirrored += allowed.length - 1;
  }
  assert.ok(mirrored > 0, 'some levels can be mirrored');
  assert.ok(mirrored < 24, 'and some cannot: the check does something');
});

test('the same key gives the same challenge; different keys vary', () => {
  const a = plain(D.challenge('2026-12-01', LEVELS, ZONES, OPTS));
  for (let i = 0; i < 5; i++) assert.deepEqual(plain(D.challenge('2026-12-01', LEVELS, ZONES, OPTS)), a);
  const keys = days(30, new Date(2026, 11, 1, 12));
  const sig = keys.map(k => { const c = D.challenge(k, LEVELS, ZONES, OPTS); return c.levelId + c.xf + c.startHdg; });
  assert.ok(new Set(sig).size >= 20, new Set(sig).size + ' distinct challenges in 30 days');
  let same = 0;
  for (let i = 1; i < sig.length; i++) if (sig[i] === sig[i - 1]) same++;
  assert.ok(same <= 2, same + ' days repeat the day before');
  assert.match(D.describe(a), /^Level \d+ · .+ · (rotated 180°|mirrored (left to right|top to bottom)) · start facing (north|east|south|west)$/);
});
