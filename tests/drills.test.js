// Drills (node --test): js/teleop/drills.js in a Node vm with the real COLLISION_ZONES and
// level constants. Every start, box, lane and target sits on the field and clear of the
// field elements, every target can be reached round the HIVE without touching anything,
// the scorers behave at their anchors, the reaction order is a seeded permutation, and the
// reaction is read off the raw input before the simulated latency.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
function load() {
  const sb = { window: {}, console };
  sb.window.window = sb.window;
  vm.createContext(sb);
  vm.runInContext('const FIELD_FT = 12; let inp = {}, keys = {}, gpIdx = null, inputBuffer = [], inputTime = 0;' +
    "let bot = { x: 0, y: 0, hdg: 0, actualVx: 0, actualVy: 0, actualOmega: 0 }; let cfg = { robotSz: 18, inputDelay: 80 }; let driveMode = 'field', drivetrain = 'mecanum';", sb);
  for (const f of ['js/teleop/robot.js', 'js/teleop/levels.js', 'js/teleop/daily.js']) vm.runInContext(read(f), sb, { filename: f });
  vm.runInContext('var RTDaily = window.RTDaily;', sb);     // in a page, window is the global object
  vm.runInContext(read('js/teleop/drills.js'), sb, { filename: 'js/teleop/drills.js' });
  return { sb, g: vm.runInContext('({ DRILLS, DRILL_ORDER, COLLISION_ZONES, LVL_ACC_TOL, LVL_CP_RADIUS, parkInside, scorePark, scoreHeading, scoreReaction, reactionOrder, mulberry32: window.RTDaily.mulberry32, rawFieldDir, routeAround, routeLength, hiveBoxes, segHitsBox, refReachMs, newDrillRun, updateReaction })', sb) };
}
const { sb, g } = load();
const { DRILLS, COLLISION_ZONES: ZONES, LVL_ACC_TOL: TOL } = g;
const plain = v => JSON.parse(JSON.stringify(v));
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b} (±${tol})`);

// The level-path rule (tests/driver-rating.test.js): how far the robot centre can move
// toward a zone before its edge touches it.
function clearance(px, py, z, halfRobot) {
  const gapX = Math.max(0, z.x - z.w / 2 - px, px - (z.x + z.w / 2));
  const gapY = Math.max(0, z.y - z.h / 2 - py, py - (z.y + z.h / 2));
  return Math.max(gapX, gapY) - halfRobot;
}
function minClearance(a, b, halfRobot) {
  let min = Infinity;
  for (const z of ZONES.flatMap(q => q.solids || [q])) for (let k = 0; k <= 200; k++) {
    const t = k / 200;
    min = Math.min(min, clearance(a.x + t * (b.x - a.x), a.y + t * (b.y - a.y), z, halfRobot));
  }
  return min;
}
const WALL = halfRobot => 6 - halfRobot;

test('three drills, in tab order, each with a start on the field clear of the elements', () => {
  assert.deepEqual(plain(g.DRILL_ORDER), ['precision-park', 'heading-hold', 'reaction']);
  for (const id of g.DRILL_ORDER) {
    const d = DRILLS[id];
    assert.equal(d.id, id);
    assert.ok(d.name && d.blurb && d.icon, id);
    for (const z of ZONES) assert.ok(clearance(d.start.x, d.start.y, z, 0.75) >= TOL, `${id} start clears ${z.name}`);
    assert.ok(Math.abs(d.start.x) <= WALL(0.75) && Math.abs(d.start.y) <= WALL(0.75), id + ' start inside the walls');
  }
});

test('precision park: every box is on the field and clear of the elements for any robot size, and the route there touches nothing', () => {
  const def = DRILLS['precision-park'];
  const margins = def.rounds.map(r => r.margin);
  for (let i = 1; i < margins.length; i++) assert.ok(margins[i] < margins[i - 1], 'the box shrinks each round');
  for (const sizeIn of [12, 18, 24]) {
    const half = sizeIn / 24;
    for (const r of def.rounds) {
      const side = sizeIn / 12 + r.margin;
      assert.ok(Math.abs(r.x) + side / 2 <= 6 && Math.abs(r.y) + side / 2 <= 6, `box at (${r.x},${r.y}) inside the field for ${sizeIn} in`);
      // anywhere a robot can park in the box, it is clear of every element
      for (const z of ZONES) {
        const gapX = Math.max(0, z.x - z.w / 2 - (r.x + side / 2), (r.x - side / 2) - (z.x + z.w / 2));
        const gapY = Math.max(0, z.y - z.h / 2 - (r.y + side / 2), (r.y - side / 2) - (z.y + z.h / 2));
        assert.ok(Math.max(gapX, gapY) > 0, `box at (${r.x},${r.y}) for ${sizeIn} in overlaps ${z.name}`);
      }
      assert.ok(Math.abs(r.x) <= WALL(half) && Math.abs(r.y) <= WALL(half), 'the centre is inside the wall clamp');
    }
  }
  const bx = g.hiveBoxes(ZONES, 0.75);
  let from = def.start;
  for (const r of def.rounds) {
    const route = g.routeAround(from, r, bx);
    for (let i = 1; i < route.length; i++) assert.ok(minClearance(route[i - 1], route[i], 0.75) > 0, `route to (${r.x},${r.y}) touches an element`);
    from = r;
  }
});

test('heading hold: both lanes clear the elements by the level corridor rule and stay inside the walls', () => {
  const def = DRILLS['heading-hold'];
  assert.equal(def.tolDeg, 5);
  assert.deepEqual([def.start.x, def.start.y], [def.legs[0].x1, def.legs[0].y1]);
  for (let i = 0; i < def.legs.length; i++) {
    const l = def.legs[i];
    if (i) assert.deepEqual([l.x1, l.y1], [def.legs[i - 1].x2, def.legs[i - 1].y2], 'lanes join');
    for (const p of [{ x: l.x1, y: l.y1 }, { x: l.x2, y: l.y2 }]) assert.ok(Math.abs(p.x) <= WALL(0.75) && Math.abs(p.y) <= WALL(0.75));
    assert.ok(minClearance({ x: l.x1, y: l.y1 }, { x: l.x2, y: l.y2 }, 0.75) >= TOL, `lane ${i} clears every element by the corridor`);
    // the robot is strafing: the lane runs across the heading it must hold
    const dir = Math.atan2(l.x2 - l.x1, l.y2 - l.y1) * 180 / Math.PI;
    near(Math.abs(((dir - l.h + 180) % 360 + 360) % 360 - 180), 90, 1e-9, `lane ${i} is a strafe`);
  }
});

test('reaction: every target is clear and reachable from the start and from every other target without touching anything', () => {
  const def = DRILLS.reaction;
  const bx = g.hiveBoxes(ZONES, 0.75);
  for (const s of def.spots) {
    assert.ok(Math.abs(s.x) <= WALL(0.75) && Math.abs(s.y) <= WALL(0.75));
    for (const z of ZONES) assert.ok(clearance(s.x, s.y, z, 0.75) >= TOL, `spot (${s.x},${s.y}) clears ${z.name}`);
    assert.ok(Math.hypot(s.x - def.start.x, s.y - def.start.y) > 3 * def.reach, 'no target starts within reach');
  }
  for (const a of [def.start, ...def.spots]) for (const b of def.spots) {
    if (a === b) continue;
    const route = g.routeAround(a, b, bx);
    const len = g.routeLength(route);
    assert.ok(isFinite(len) && len >= Math.hypot(b.x - a.x, b.y - a.y) - 1e-9);
    for (let i = 1; i < route.length; i++) {
      assert.equal(bx.some(b => g.segHitsBox(route[i - 1], route[i], b)), false, 'the route stays out of the grown side frames');
      assert.ok(minClearance(route[i - 1], route[i], 0.75) > 0, `route (${a.x},${a.y}) → (${b.x},${b.y}) touches an element`);
    }
    const ref = g.refReachMs(a, b, def, bx);
    assert.ok(ref >= def.refOverheadMs && ref < 4000, 'reference time ' + ref);
  }
  // the foot bars close the HIVE's north and south; east to west the way under it is open
  assert.deepEqual(plain(g.routeAround({ x: -4.25, y: 0 }, { x: 4.25, y: 0 }, bx)), [{ x: -4.25, y: 0 }, { x: 4.25, y: 0 }]);
  const across = g.routeAround({ x: 0, y: -4.25 }, { x: 0, y: 4.25 }, bx);
  assert.ok(across.length > 2 && g.routeLength(across) > 8.5);
});

test('the reaction order is a seeded permutation: same seed, same order; seeds differ', () => {
  const def = DRILLS.reaction;
  const a = plain(g.reactionOrder(4821, def)), b = plain(g.reactionOrder(4821, def));
  assert.deepEqual(a, b);
  assert.equal(a.length, def.count);
  assert.equal(new Set(a).size, def.count);
  assert.ok(a.every(i => i >= 0 && i < def.spots.length));
  const orders = new Set();
  for (let seed = 1; seed <= 60; seed++) orders.add(plain(g.reactionOrder(seed, def)).join(','));
  assert.ok(orders.size >= 50, orders.size + ' distinct orders over 60 seeds');
  const r = g.mulberry32(7), r2 = g.mulberry32(7);
  for (let i = 0; i < 100; i++) { const v = r(); assert.ok(v >= 0 && v < 1); assert.equal(v, r2()); }
});

test('parkInside: the turned robot must fit wholly inside the box', () => {
  const box = { x: 0, y: 0, side: 1.5 + 4 / 12 };
  assert.equal(g.parkInside(0, 0, 0, 1.5, box), true);
  assert.equal(g.parkInside(0.16, 0, 0, 1.5, box), true);
  assert.equal(g.parkInside(0.17, 0, 0, 1.5, box), false);
  assert.equal(g.parkInside(0, 0, 9, 1.5, box), true);         // 18 in turned 9° spans 20.6 in of the 22
  assert.equal(g.parkInside(0, 0, 16, 1.5, box), false);       // turned 16° it spans 22.3 in
  assert.equal(g.parkInside(0, 0, 45, 1.5, { x: 0, y: 0, side: 2.5 }), true);
  assert.equal(g.parkInside(0, 0, 180, 1.5, box), true);       // the box does not care which way round
});

test('scorePark: centring, heading and time per round; a round not parked scores 0', () => {
  const def = DRILLS['precision-park'];
  const perfect = { parked: true, posErrIn: 0, hdgErrDeg: 0, timeMs: 2000 };
  assert.equal(g.scorePark([perfect, perfect, perfect], def).score, 100);
  const r = g.scorePark([perfect, { parked: true, posErrIn: 3, hdgErrDeg: 10, timeMs: 7000 }, { parked: false, timeMs: 12000 }], def);
  assert.deepEqual(plain(r.roundScores), [100, 50, 0]);          // 0.4·0.5 + 0.3·0.5 + 0.3·0.5
  assert.equal(r.score, 50);
  assert.equal(r.metrics.rounds, 2);
  assert.equal(r.metrics.posErrIn, 1.5);
  assert.equal(r.metrics.timeMs, 21000);
  assert.equal(g.scorePark([], def).score, 0);
  assert.equal(g.scorePark([{ parked: true, posErrIn: 12, hdgErrDeg: 40, timeMs: 30000 }], def).score, 0);
});

test('scoreHeading: share of moving time within ±5° (70%) and the lane (30%); unfinished runs scale by progress', () => {
  const def = DRILLS['heading-hold'];
  assert.equal(g.scoreHeading({ movingMs: 4000, inTolMs: 4000, devSum: 0, progress: 1, completed: true, timeMs: 5000 }, def).score, 100);
  const half = g.scoreHeading({ movingMs: 4000, inTolMs: 2000, devSum: 4000 * 0.25, progress: 1, completed: true, timeMs: 5000 }, def);
  assert.equal(half.score, 50);                                  // 0.7·0.5 + 0.3·(1 − 3/6)
  assert.equal(half.metrics.inTolPct, 50);
  assert.equal(half.metrics.laneDevIn, 3);
  assert.equal(g.scoreHeading({ movingMs: 4000, inTolMs: 4000, devSum: 0, progress: 0.4, completed: false, timeMs: 25000 }, def).score, 40);
  assert.equal(g.scoreHeading({ movingMs: 0, inTolMs: 0, devSum: 0, progress: 0, completed: false, timeMs: 25000 }, def).score, 0);
});

test('scoreReaction: each target 100 at its reference time, 0 three seconds later; unreached targets count 0', () => {
  const def = DRILLS.reaction;
  const at = ref => ({ reachMs: ref, reactMs: 250, refMs: ref });
  assert.equal(g.scoreReaction(Array.from({ length: 6 }, () => at(1500)), def, 9).score, 100);
  const r = g.scoreReaction([{ reachMs: 3000, reactMs: 300, refMs: 1500 }, { reachMs: 1000, reactMs: null, refMs: 1500 }], def, 9);
  assert.equal(r.score, Math.round((50 + 100) / 6));
  assert.deepEqual(plain(r.metrics), { seed: 9, reached: 2, targets: 6, reachMs: 2000, reactMs: 300 });
  assert.equal(g.scoreReaction([], def, 9).metrics.reactMs, null);
});

test('rawFieldDir: field-centric follows the stick; robot-centric and tank turn with the heading', () => {
  const d = (lx, ly, h, mode, train) => { const v = g.rawFieldDir(lx, ly, h, mode, train); return [Math.round(v.x * 1e6) / 1e6 + 0, Math.round(v.y * 1e6) / 1e6 + 0]; };
  assert.deepEqual(d(0, -1, 90, 'field', 'mecanum'), [0, 1]);     // W is north whatever the heading
  assert.deepEqual(d(1, 0, 135, 'field', 'mecanum'), [1, 0]);     // D is east
  assert.deepEqual(d(0, -1, 90, 'robot', 'mecanum'), [1, 0]);     // facing east, forward is east
  assert.deepEqual(d(1, 0, 0, 'robot', 'mecanum'), [1, 0]);       // facing north, strafe right is east
  assert.deepEqual(d(1, 0, 0, 'field', 'tank'), [0, 0]);          // tank cannot strafe
  assert.deepEqual(d(0, -1, -90, 'field', 'tank'), [-1, 0]);      // tank drives where it faces
});

test('reaction is read off the raw input, before the 80 ms latency delays it', () => {
  const def = DRILLS.reaction;
  vm.runInContext(`lvl.kind = 'drill'; lvl.id = 'reaction'; lvl.elapsed = 1.0; lvl.drill = newDrillRun(DRILLS.reaction, 3);
    bot.x = 0; bot.y = -4.25; bot.hdg = 0; inputBuffer.length = 0; inp.lx = 0; inp.ly = 0;`, sb);
  vm.runInContext('updateReaction(DRILLS.reaction, lvl.drill)', sb);               // the first target appears at 1.0 s
  const first = vm.runInContext('DRILLS.reaction.spots[lvl.drill.order[0]]', sb);
  // 30 ms later the driver pushes the stick toward it; drive.js has buffered it, the robot
  // (inp, 80 ms behind) has not seen it yet
  const dir = { x: first.x - 0, y: first.y + 4.25 }, m = Math.hypot(dir.x, dir.y);
  vm.runInContext(`lvl.elapsed = 1.03; inputBuffer.push({ time: 1030, lx: ${dir.x / m}, ly: ${-dir.y / m}, rx: 0 });`, sb);
  vm.runInContext('updateReaction(DRILLS.reaction, lvl.drill)', sb);
  assert.equal(vm.runInContext('inp.lx', sb), 0, 'the delayed input has not moved');
  near(vm.runInContext('lvl.drill.reactAt', sb), 1.03, 1e-9, 'reaction stamped on the raw input');
  // a push away from the target does not count
  vm.runInContext(`lvl.drill.reactAt = -1; lvl.elapsed = 1.05; inputBuffer.push({ time: 1050, lx: ${-dir.x / m}, ly: ${dir.y / m}, rx: 0 });`, sb);
  vm.runInContext('updateReaction(DRILLS.reaction, lvl.drill)', sb);
  assert.equal(vm.runInContext('lvl.drill.reactAt', sb), -1);
  assert.equal(def.count, 6);
});
