// Personal-best traces (node --test): js/teleop/ghost.js in a Node vm. A run is sampled
// every 100 ms of level time into preallocated arrays, stored as delta-quantised integers
// (0.05 ft, whole degrees, wrapped heading deltas, ≤ 300 samples), decoded, and replayed
// with poseAt() (heading interpolated the short way round). Splits read "+0.8 s" behind and
// "−0.3 s" ahead. Every trace the recorder makes passes the schema's import check.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const sb = { console };
sb.window = sb;
vm.createContext(sb);
for (const f of ['js/schema.js', 'js/teleop/ghost.js']) vm.runInContext(read(f), sb, { filename: f });
const G = sb.RTGhost, S = sb.RTSchema;
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b} (±${tol})`);
const angDiff = (a, b) => Math.abs(G.wrap180(a - b));

test('wrap180 maps any angle to [−180, 180)', () => {
  for (const [a, w] of [[0, 0], [180, -180], [-180, -180], [190, -170], [-190, 170], [540, -180], [359, -1], [-721, -1]]) assert.equal(G.wrap180(a), w, String(a));
});

test('the recorder samples every 100 ms of level time, interpolating between frames', () => {
  const rec = new G.Recorder();
  const arrays = [rec.x, rec.y, rec.h];
  assert.equal(rec.x.length, 300);
  rec.sample(0, 0, 0, 0);
  rec.sample(60, 0.6, 0, 6);       // nothing at 60 ms
  rec.sample(150, 1.5, 0, 15);     // the 100 ms sample, interpolated: x 1.0, h 10
  rec.sample(420, 4.2, 1, 42);     // 200, 300, 400
  assert.equal(rec.n, 5);
  near(rec.x[1], 1.0, 1e-9, 'x at 100');
  near(rec.h[1], 10, 1e-9, 'h at 100');
  near(rec.x[4], 4.0, 1e-9, 'x at 400');
  // heading crosses ±180 the short way: 170 → −170 passes through 180, not 0
  rec.reset();
  rec.sample(0, 0, 0, 170);
  rec.sample(200, 0, 0, -170);
  near(angDiff(rec.h[1], 180), 0, 1e-9, 'h at 100 ms');
  // reset keeps the same arrays (no per-run or per-frame allocation)
  assert.deepEqual([rec.x, rec.y, rec.h], arrays);
  // capped at 300 samples, whatever the length of the run
  rec.reset();
  for (let t = 0; t <= 40000; t += 16) rec.sample(t, 0, 0, 0);
  assert.equal(rec.n, 300);
});

test('encode → decode round-trips within the quantisation (0.025 ft, 0.5°), heading wraps included', () => {
  const rec = new G.Recorder();
  let t = 0, seed = 7;
  const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const truth = [];
  while (t <= 12000) {
    const x = -4 + 8 * (t / 12000), y = 3 * Math.sin(t / 1500), h = G.wrap180(t * 0.07);
    rec.sample(t, x, y, h);
    t += 8 + Math.floor(rnd() * 30);
  }
  for (let i = 0; i < rec.n; i++) truth.push([rec.x[i], rec.y[i], rec.h[i]]);
  const trace = G.toTrace(rec, 12000, 18, [3000, 7000.4], 1_700_000_000_000);
  assert.equal(trace.q.length, rec.n * 3);
  assert.ok(trace.q.every(Number.isInteger));
  assert.ok(trace.q.every(v => !Object.is(v, -0)), 'no negative zeros');
  assert.deepEqual([...trace.cp], [3000, 7000]);
  assert.equal(S.isTrace(trace), true, 'the schema accepts what the recorder makes');
  const dec = G.decode(JSON.parse(JSON.stringify(trace)));
  assert.equal(dec.n, rec.n);
  for (let i = 0; i < dec.n; i++) {
    near(dec.x[i], truth[i][0], 0.025 + 1e-9, 'x ' + i);
    near(dec.y[i], truth[i][1], 0.025 + 1e-9, 'y ' + i);
    assert.ok(angDiff(dec.h[i], truth[i][2]) <= 0.5 + 1e-9, 'h ' + i);
  }
  assert.equal(G.decode({ q: [1, 2] }), null);
  assert.equal(G.decode(null), null);
});

test('poseAt interpolates (heading the short way), clamps at both ends and writes into the given object', () => {
  const dec = G.decode({ v: 1, ms: 300, rs: 18, q: [0, 0, 170, 20, 0, 20, 20, 10, 0], cp: [], at: 1 });   // x 0, 1, 2; y 0, 0, 0.5; h 170, −170, −170
  const out = { x: 9, y: 9, h: 9 };
  assert.equal(G.poseAt(dec, 50, out), out);
  near(out.x, 0.5, 1e-9, 'x');
  near(angDiff(out.h, 180), 0, 1e-9, 'heading through 180');
  G.poseAt(dec, 150, out);
  near(out.x, 1.5, 1e-9, 'x'); near(out.y, 0.25, 1e-9, 'y');
  G.poseAt(dec, -50, out);
  near(out.x, 0, 1e-9, 'before the start');
  G.poseAt(dec, 9999, out);
  assert.deepEqual([out.x, out.y, out.h], [2, 0.5, -170]);
  assert.equal(G.poseAt(null, 0, out), null);
});

test('a realistic run replays within 0.05 ft of where the robot was, and 12 traces fit the budget', () => {
  // Level 1 "Straight Shot" at a constant 4.5 ft/s, uneven frame times.
  const rec = new G.Recorder();
  let t = 0, i = 0;
  const pos = ms => ({ x: -4, y: -4 + 4.5 * ms / 1000, h: 0 });
  while (true) {
    const p = pos(t);
    rec.sample(t, p.x, p.y, p.h);
    if (p.y >= 4) break;
    t += [16, 17, 33, 8, 16][i++ % 5];
  }
  const trace = G.toTrace(rec, t, 18, [t], 1);
  const dec = G.decode(trace);
  const o = { x: 0, y: 0, h: 0 };
  for (let ms = 0; ms <= t - 100; ms += 37) {
    G.poseAt(dec, ms, o);
    near(o.y, pos(ms).y, 0.05, 'y at ' + ms);
    near(o.x, -4, 0.025 + 1e-9, 'x at ' + ms);
  }
  // A 29 s weaving run is still only a few KB: 12 of them fit the 48 KB budget.
  const long = new G.Recorder();
  for (let ms = 0; ms <= 29000; ms += 16) long.sample(ms, 4.5 * Math.sin(ms / 2100), 4.5 * Math.cos(ms / 1700), G.wrap180(ms / 9));
  const lt = G.toTrace(long, 29000, 18, [5000, 9000, 15000, 22000], 1);
  assert.equal(S.isTrace(lt), true);
  const bytes = JSON.stringify(lt).length;
  assert.ok(bytes * 12 < S.LIMITS.traceBytes, '12 × ' + bytes + ' bytes');
});

test('splits: "+0.8 s" behind, "−0.3 s" ahead (a real minus sign), level within 0.05 s', () => {
  assert.deepEqual({ ...G.split(800) }, { cls: 'behind', text: '+0.8 s', words: '0.8 seconds behind your best' });
  assert.deepEqual({ ...G.split(-300) }, { cls: 'ahead', text: '−0.3 s', words: '0.3 seconds ahead of your best' });
  assert.equal(G.split(-1260).text, '−1.3 s');
  assert.equal(G.split(40).cls, 'even');
  assert.equal(G.split(-49).text, '±0.0 s');
  assert.equal(G.split(0).words, 'level with your best');
});
