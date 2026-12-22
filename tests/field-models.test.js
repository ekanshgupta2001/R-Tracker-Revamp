// TeleOp 3D models (node --test): js/teleop/field-models.js in a Node vm with the
// vendored three.js r128, STLLoader and the real COLLISION_ZONES / LEVELS. The field
// elements must stand on their collision zones, the robot must fit the 2D robot's
// size, its rollers must make the mecanum kinematics drive.js assumes, the
// wheel speeds must invert drive.js, and the frame-time ladder must settle.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

function load() {
  const sb = { console, TextDecoder };
  sb.window = sb;
  vm.createContext(sb);
  for (const f of ['vendor/three/three.min.js', 'vendor/three/STLLoader.js', 'js/teleop/robot.js', 'js/teleop/levels.js', 'js/teleop/field-models.js']) {
    vm.runInContext(read(f), sb, { filename: f });
  }
  return {
    THREE: sb.THREE, FM: sb.RTFieldModels,
    ZONES: vm.runInContext('COLLISION_ZONES', sb),
    LEVELS: vm.runInContext('LEVELS', sb),
    TOL: vm.runInContext('LVL_ACC_TOL', sb),
    CP_R: vm.runInContext('LVL_CP_RADIUS', sb)
  };
}
const { THREE, FM, ZONES, LEVELS, TOL, CP_R } = load();
const palette = () => FM.makePalette(THREE, {});
const plain = v => JSON.parse(JSON.stringify(v));   // objects made inside the vm have another realm's prototypes
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a.toFixed(3)} vs ${b.toFixed(3)} (±${tol})`);

// ── Field elements ──────────────────────────────────────────────────────────
// The boxes of an element's meshes, by colour role (one merged mesh per role).
function roleBoxes(g) {
  g.updateMatrixWorld(true);
  const out = {};
  g.traverse(o => { if (o.isMesh) out[o.material.userData.role] = new THREE.Box3().setFromObject(o); });
  return out;
}
// The box of the part of an object below `y`: what a robot could run into.
function lowBox(g, y) {
  g.updateMatrixWorld(true);
  const b = new THREE.Box3(), v = new THREE.Vector3();
  g.traverse(o => {
    if (!o.isMesh) return;
    const pos = o.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld); if (v.y <= y) b.expandByPoint(v); }
  });
  return b;
}

test('below robot height every field element stays inside its collision zone and fills it', () => {
  assert.equal(ZONES.length, 5);
  for (const z of ZONES) {
    const g = FM.buildElement(THREE, palette(), z);
    const zone = FM.zoneBox(z), low = lowBox(g, FM.ROBOT.height + 0.5);
    const wall = FM.elementSpec(z).wall;
    // inside: nothing a robot could touch stands outside the zone (a FLOWER's bracket hooks over its wall, off the field)
    if (wall !== 'west') assert.ok(low.min.x >= zone.minX - 0.5, z.name + ' west: ' + low.min.x);
    if (wall !== 'east') assert.ok(low.max.x <= zone.maxX + 0.5, z.name + ' east: ' + low.max.x);
    if (wall !== 'north') assert.ok(low.min.z >= zone.minZ - 0.5, z.name + ' north: ' + low.min.z);
    if (wall !== 'south') assert.ok(low.max.z <= zone.maxZ + 0.5, z.name + ' south: ' + low.max.z);
    // fills it: the robot never stops well short of what is drawn (the FLOWER's rings are narrower than its 10 × 6 in zone)
    const slack = FM.elementSpec(z).kind === 'hive' ? 0.5 : 2.1;
    const gaps = [low.min.x - zone.minX, zone.maxX - low.max.x, low.min.z - zone.minZ, zone.maxZ - low.max.z];
    for (const d of gaps) assert.ok(d <= slack, z.name + ' leaves ' + d.toFixed(2) + ' in of its zone empty');
    near(low.min.y, 0, 0.5, z.name + ' stands on the tiles');
    let instanced = 0, meshes = 0;
    g.traverse(o => { if (o.isInstancedMesh) instanced++; if (o.isMesh) meshes++; });
    assert.equal(instanced, 0, z.name + ' uses no InstancedMesh');
    assert.ok(meshes >= 5 && meshes <= 20, z.name + ' is one merged mesh per colour: ' + meshes);
  }
});

test('the HIVE\'s solids are its bars: every bar below robot height is inside one, and none stands in open air', () => {
  const hive = ZONES.find(z => /HIVE/.test(z.name));
  const boxes = plain(hive.solids).map(b => ({ x0: (b.x - b.w / 2) * 12, x1: (b.x + b.w / 2) * 12, z0: (-b.y - b.h / 2) * 12, z1: (-b.y + b.h / 2) * 12 }));
  assert.equal(boxes.length, 14);
  const g = FM.buildElement(THREE, palette(), hive);
  g.updateMatrixWorld(true);
  // points on every triangle edge below 13.6 in (a leg's own vertices are only at its ends)
  const pts = [], a = new THREE.Vector3(), b = new THREE.Vector3();
  g.traverse(o => {
    if (!o.isMesh) return;
    const pos = o.geometry.attributes.position, ix = o.geometry.index;
    for (let t = 0; t < ix.count; t += 3) for (let e = 0; e < 3; e++) {
      a.fromBufferAttribute(pos, ix.getX(t + e)); b.fromBufferAttribute(pos, ix.getX(t + (e + 1) % 3));
      if (Math.min(a.y, b.y) > FM.ROBOT.height) continue;
      for (let k = 0; k <= 60; k++) { const p = a.clone().lerp(b, k / 60); if (p.y <= FM.ROBOT.height) pts.push(p); }
    }
  });
  const inside = (p, q, m) => p.x >= q.x0 - m && p.x <= q.x1 + m && p.z >= q.z0 - m && p.z <= q.z1 + m;
  for (const p of pts) assert.ok(boxes.some(q => inside(p, q, 0.5)), `bar at ${p.x.toFixed(1)}, ${p.z.toFixed(1)} (${p.y.toFixed(1)} up) is not solid`);
  for (const q of boxes) assert.ok(pts.some(p => inside(p, q, 0)), 'a solid with no bar in it');
});

test('the HIVE: cells well above robot height, 66.2 in tall, tipped opposite ways, red south and blue north', () => {
  const hive = ZONES.find(z => /HIVE/.test(z.name));
  assert.equal(FM.elementSpec(hive).kind, 'hive');
  assert.equal(FM.HIVE.pivotY, 43.95);
  const g = FM.buildElement(THREE, palette(), hive);
  const r = roleBoxes(g);
  for (const role of ['frame', 'casting', 'sign', 'hiveAccent', 'hiveCellRed', 'hiveCellBlue', 'cellSkin', 'tagWhite', 'tagBlack', 'nectarRed', 'nectarBlue']) assert.ok(r[role], 'HIVE uses ' + role);
  for (const role of ['hiveCellRed', 'hiveCellBlue', 'cellSkin', 'tagWhite', 'nectarRed', 'nectarBlue']) assert.ok(r[role].min.y > FM.ROBOT.height + 6, role + ' clears the robot: ' + r[role].min.y.toFixed(1));
  near(new THREE.Box3().setFromObject(g).max.y, FM.HIVE.overall, 1, 'overall height');
  assert.ok(r.hiveCellRed.min.z > 0 && r.hiveCellBlue.max.z < 0, 'red south, blue north');
  assert.ok(r.nectarRed.min.x > 0 && r.nectarBlue.max.x < 0, 'the raised cells are on opposite sides');
  for (const role of ['cellSkin']) g.traverse(o => { if (o.isMesh && o.name === role) assert.equal(o.castShadow, false, 'clear sheets cast no shadow'); });
});

test('the chase camera is told about the cells that overhang the HIVE\'s zone', () => {
  for (const z of ZONES) {
    const b = new THREE.Box3().setFromObject(FM.buildElement(THREE, palette(), z)), c = FM.cameraBox(z);
    assert.ok(c.maxY >= b.max.y - 1, z.name + ' height');
    if (!/HIVE/.test(z.name)) continue;
    assert.ok(c.minX <= b.min.x + 0.5 && c.maxX >= b.max.x - 0.5, 'covers the overhang');
  }
});

test('each AprilTag is 8 × 8 with a black border, and the sixteen tags differ', () => {
  const ids = [].concat(FM.TAG_IDS.red, FM.TAG_IDS.blue).flatMap(n => [n, n + 1, n + 2, n + 3]);
  assert.deepEqual(plain(ids).sort(), Object.keys(FM.TAGS).map(Number).sort());
  for (const v of Object.values(FM.TAGS)) {
    assert.match(v, /^[0-9a-f]{12}$/);
    for (let i = 0; i < 12; i += 2) assert.equal(parseInt(v.slice(i, i + 2), 16) & 0x81, 0, 'side borders are black');
  }
  assert.equal(new Set(Object.values(FM.TAGS)).size, 16);
});

test('markings: loading zones and gardens are flat tape, under the level overlay, a half turn apart; nothing staged blocks a start', () => {
  const g = FM.buildMarkings(THREE, palette());
  const r = roleBoxes(g);
  near(r.tapeRed.min.x, -r.tapeBlue.max.x, 1e-3, 'half turn x'); near(r.tapeRed.max.z, -r.tapeBlue.min.z, 1e-3, 'half turn z');
  assert.ok(r.tapeRed.max.y <= 0.05, 'tape lies on the tiles, below the corridor decal');
  assert.ok(r.tapeRed.max.z > 72 + 50, 'the alliance area is outside the wall');
  // balls on the field: only the gardens' corners, out of the way of every level's path
  const pos = g.children.find(c => c.name === 'pollen').geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    if (Math.abs(z) < 72) assert.ok(Math.abs(x) > 72 - 3 && Math.abs(z) > 72 - 12, `ball at ${x.toFixed(1)}, ${z.toFixed(1)}`);
  }
});

test('paintTiles draws the same floor every time, covers it, and leaves the context opaque', () => {
  const run = () => {
    const log = [];
    const ctx = new Proxy({}, { get: (t, k) => k in t ? t[k] : (...a) => log.push([k, ...a.map(n => Math.round(n * 1000) / 1000)]), set: (t, k, v) => { t[k] = v; return true; } });
    FM.paintTiles(ctx, 256, { tile: 'a', seam: 'b', light: 'c' });
    return { log, alpha: ctx.globalAlpha };
  };
  const a = run(), b = run();
  assert.deepEqual(a.log, b.log);
  assert.deepEqual(a.log[0], ['fillRect', 0, 0, 256, 256]);
  assert.equal(a.alpha, 1);
  assert.equal(a.log.filter(l => l[0] === 'stroke').length, 20, 'five seams each way, a dark and a light line');
});

test('each FLOWER stands against its own wall', () => {
  for (const z of ZONES.filter(z => /FLOWER/.test(z.name))) {
    const spec = FM.elementSpec(z);
    const wall = /\((\w+)\)/.exec(z.name)[1];
    assert.equal(spec.wall, wall, z.name);
    near(spec.along, 10, 0.1, z.name + ' along the wall');
    near(spec.out, 6, 0.1, z.name + ' out from the wall');
  }
});

test('the perimeter is 12 in tall with its inner faces on the field edge', () => {
  const p = FM.buildPerimeter(THREE, palette());
  p.updateMatrixWorld(true);
  const all = new THREE.Box3().setFromObject(p);
  near(all.min.y, -FM.TILE.thick, 1e-6, 'the walls stand on the floor under the tiles');
  near(all.max.y, 12, 0.2, 'perimeter top');
  assert.equal(FM.perimeterSpec().height, 12);
  const sides = { north: ['max', 'z', -72], south: ['min', 'z', 72], east: ['min', 'x', 72], west: ['max', 'x', -72] };
  for (const [name, [end, axis, edge]] of Object.entries(sides)) {
    const s = p.children.find(c => c.userData.side === name);
    assert.ok(s, name + ' wall');
    const b = new THREE.Box3().setFromObject(s);
    near(b[end][axis], edge, 0.11, name + ' inner face');   // the bolt tips show 0.1 in
    near(b.max.y, 12, 1e-6, name + ' height above the tiles');
    let panes = 0;
    s.traverse(o => { if (o.isMesh && o.material.userData.role === 'wall') panes++; });
    assert.equal(panes, 1, name + ' has a polycarbonate panel');
  }
  const corners = p.children.filter(c => c.userData.side === 'corner');
  assert.equal(corners.length, 4);
});

// ── Robot ───────────────────────────────────────────────────────────────────
test('the robot is 18 in long, 13.6 in tall at that size, stays in its footprint and scales with cfg.robotSz', () => {
  for (const size of [12, 18, 24]) {
    const r = FM.buildRobot(THREE, palette(), size, 'red');
    const b = FM.objectBox(THREE, r.group, true);
    const k = size / 18;
    near(b.min.x, -8.33 * k, 0.1, size + ' in: left');          // 16.5 in wide over the pods
    near(b.max.x, 8.33 * k, 0.1, size + ' in: right');
    near(b.min.z, -size / 2, 0.9, size + ' in: front');         // the intake's star wheels reach just past the pods
    near(b.max.z, size / 2, 0.5, size + ' in: back');
    near(b.min.y, 0, 0.05, size + ' in: wheels on the tiles');
    near(b.max.y, 1.89 + (13.6 - 1.89) * k, 0.2, size + ' in: height');
    assert.equal(r.rollers.isInstancedMesh, true);
    assert.equal(r.rollers.count, 4 * FM.ROBOT.rollers, 'all rollers in one InstancedMesh');
  }
});

test('the number plates, one each side, carry the alliance colour', () => {
  const pal = palette();
  const r = FM.buildRobot(THREE, pal, 18, 'red');
  const b = FM.objectBox(THREE, r.bumper);
  near(b.min.x, -b.max.x, 1e-6, 'one on each side');
  assert.ok(b.max.x > 5 && b.min.y > 4.3, 'on the panels above the wheels');
  const mats = () => { const m = []; r.bumper.traverse(o => { if (o.isMesh) m.push(o.material); }); return m; };
  assert.ok(mats().length && mats().every(m => m === pal.material('allianceRed')));
  r.setAlliance('blue');
  assert.ok(mats().every(m => m === pal.material('allianceBlue')));
  assert.equal(FM.buildRobot(THREE, pal, 18, 'blue').bumper.children[0].material, pal.material('allianceBlue'), 'built blue');
});

test('wheels sit between the plates of their drive pod, at every size', () => {
  for (const size of [12, 18, 24]) {
    const r = FM.buildRobot(THREE, palette(), size, 'red'), k = size / 18;
    for (const w of r.spec.wheels) {
      const pod = r.spec.parts.find(p => p.name === (w.x < 0 ? 'pod-left' : 'pod-right'));
      assert.ok(w.z > pod.min[2] && w.z < pod.max[2], w.id + ' along its pod');
      const inner = Math.min(Math.abs(pod.min[0]), Math.abs(pod.max[0])), outer = Math.max(Math.abs(pod.min[0]), Math.abs(pod.max[0]));
      near(Math.abs(w.x), (inner + outer) / 2, 0.2 * k, w.id + ' centred in its pod');
      if (size >= 18) assert.ok(Math.abs(w.x) - 0.875 > inner + 0.3 && Math.abs(w.x) + 0.875 < outer - 0.3, w.id + ' clears both plates');
    }
  }
});

// The contact roller of each wheel, read from the built InstancedMesh: the roller whose
// centre is lowest; its axis is the instance matrix applied to the lathe axis (+y).
function contactAxes(model) {
  const m = new THREE.Matrix4(), c = new THREE.Vector3(), a = new THREE.Vector3(), o = new THREE.Vector3();
  const N = FM.ROBOT.rollers;
  return model.spec.wheels.map((w, i) => {
    let best = null;
    for (let j = 0; j < N; j++) {
      model.rollers.getMatrixAt(i * N + j, m);
      c.set(0, 0, 0).applyMatrix4(m);
      if (!best || c.y < best.y) {
        o.set(0, 0, 0).applyMatrix4(m);
        a.set(0, 1, 0).applyMatrix4(m).sub(o).normalize();
        best = { y: c.y, right: a.x, forward: -a.z };
      }
    }
    const len = Math.hypot(best.right, best.forward);
    return { id: w.id, x: w.x, y: -w.z, ax: best.right / len, ay: best.forward / len };   // robot frame: x right, y forward
  });
}

// Robot body velocity (vx right, vy forward, w counter-clockwise) that wheel rim speeds s
// produce, given each contact roller's axis: the roller transmits force only along its
// axis, so a·(v_wheel − s·forward) = 0 at each wheel. Least squares over the four wheels.
function bodyVelocity(axes, s) {
  const rows = axes.map(k => [k.ax, k.ay, k.ay * k.x - k.ax * k.y]);
  const rhs = axes.map((k, i) => s[k.id] * k.ay);
  const A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], b = [0, 0, 0];
  rows.forEach((r, i) => { for (let p = 0; p < 3; p++) { b[p] += r[p] * rhs[i]; for (let q = 0; q < 3; q++) A[p][q] += r[p] * r[q]; } });
  // Gaussian elimination
  for (let p = 0; p < 3; p++) {
    let piv = p;
    for (let q = p + 1; q < 3; q++) if (Math.abs(A[q][p]) > Math.abs(A[piv][p])) piv = q;
    [A[p], A[piv]] = [A[piv], A[p]]; [b[p], b[piv]] = [b[piv], b[p]];
    for (let q = p + 1; q < 3; q++) { const f = A[q][p] / A[p][p]; for (let k = p; k < 3; k++) A[q][k] -= f * A[p][k]; b[q] -= f * b[p]; }
  }
  const x = [0, 0, 0];
  for (let p = 2; p >= 0; p--) { let s2 = b[p]; for (let k = p + 1; k < 3; k++) s2 -= A[p][k] * x[k]; x[p] = s2 / A[p][p]; }
  return { vx: x[0], vy: x[1], w: x[2] };
}

test('mecanum rollers: drive.js wheel patterns give pure forward, strafe and turn (from the mesh)', () => {
  for (const angle of [0, 0.3, 1.7]) {
    const r = FM.buildRobot(THREE, palette(), 18, 'red');
    r.setWheelAngles({ fl: angle, fr: angle, bl: angle, br: angle });
    const axes = contactAxes(r);
    for (const k of axes) {
      const spec = FM.contactRollerAxis(r.spec.wheels.find(w => w.id === k.id));
      assert.ok(Math.sign(k.ax * k.ay) === Math.sign(spec.right * spec.forward), k.id + ' contact roller leans the way the spec says');
    }
    // drive.js: fl = F + S + R, fr = F − S − R, bl = F − S + R, br = F + S − R (S right, R clockwise)
    const fwd = bodyVelocity(axes, { fl: 1, fr: 1, bl: 1, br: 1 });
    assert.ok(fwd.vy > 0.9 && Math.abs(fwd.vx) < 1e-6 && Math.abs(fwd.w) < 1e-6, 'all forward → forward: ' + JSON.stringify(fwd));
    const str = bodyVelocity(axes, { fl: 1, fr: -1, bl: -1, br: 1 });
    assert.ok(str.vx > 0.9 && Math.abs(str.vy) < 1e-6 && Math.abs(str.w) < 1e-6, 'strafe pattern → right: ' + JSON.stringify(str));
    const turn = bodyVelocity(axes, { fl: 1, fr: -1, bl: 1, br: -1 });
    assert.ok(turn.w < -0.01 && Math.abs(turn.vx) < 1e-6 && Math.abs(turn.vy) < 1e-6, 'turn pattern → clockwise: ' + JSON.stringify(turn));
  }
});

test('seen from above, the top rollers form an X', () => {
  const r = FM.buildRobot(THREE, palette(), 18, 'red');
  const m = new THREE.Matrix4(), c = new THREE.Vector3(), o = new THREE.Vector3(), a = new THREE.Vector3();
  const N = FM.ROBOT.rollers;
  const lean = {};
  r.spec.wheels.forEach((w, i) => {
    let top = null;
    for (let j = 0; j < N; j++) {
      r.rollers.getMatrixAt(i * N + j, m);
      c.set(0, 0, 0).applyMatrix4(m);
      if (!top || c.y > top.y) { o.set(0, 0, 0).applyMatrix4(m); a.set(0, 1, 0).applyMatrix4(m).sub(o); top = { y: c.y, right: a.x, forward: -a.z }; }
    }
    lean[w.id] = Math.sign(top.right * top.forward);   // +1 "/", −1 "\" in a top view (forward up the page)
  });
  // X: front-left "\", front-right "/", back-left "/", back-right "\"
  assert.deepEqual(lean, { fl: -1, fr: 1, bl: 1, br: -1 });
});

test('wheelSpeeds inverts drive.js: sign and magnitude for forward, strafe and turn', () => {
  const cfg = { maxSpd: 6.5, turnRate: 380 };
  const k = 6.5 * 12 / FM.ROBOT.wheelRadius;          // rad/s at full power
  near(FM.ROBOT.wheelRadius, 1.89, 0.005, '96 mm wheel radius');
  const f = FM.wheelSpeeds({ vFwd: 6.5, vStr: 0, actualOmega: 0 }, cfg, 0.8);
  for (const id of ['fl', 'fr', 'bl', 'br']) near(f[id], k, 1e-9, 'forward ' + id);
  const s = FM.wheelSpeeds({ vFwd: 0, vStr: 0.8 * 6.5, actualOmega: 0 }, cfg, 0.8);
  near(s.fl, k, 1e-9, 'strafe fl'); near(s.fr, -k, 1e-9, 'strafe fr'); near(s.bl, -k, 1e-9, 'strafe bl'); near(s.br, k, 1e-9, 'strafe br');
  const t = FM.wheelSpeeds({ vFwd: 0, vStr: 0, actualOmega: 380 }, cfg, 0.8);
  near(t.fl, k, 1e-9, 'turn fl'); near(t.fr, -k, 1e-9, 'turn fr'); near(t.bl, k, 1e-9, 'turn bl'); near(t.br, -k, 1e-9, 'turn br');
  const half = FM.wheelSpeeds({ vFwd: 3.25, vStr: 0, actualOmega: 190 }, cfg, 0.8);   // full forward + full spin, normalised
  near(half.fl, k, 1e-9, 'drive + spin fl at full power'); near(half.fr, 0, 1e-9, 'drive + spin fr stopped');
  const zero = FM.wheelSpeeds({ vFwd: 0, vStr: 0, actualOmega: 0 }, cfg, 0.8);
  for (const id of ['fl', 'fr', 'bl', 'br']) assert.equal(zero[id], 0);
});

test('wheelStep caps the drawn rotation below half a roller pitch and keeps the direction', () => {
  const cap = 0.45 * 2 * Math.PI / FM.ROBOT.rollers;
  near(FM.wheelStep(41, 1 / 60), cap, 1e-12, 'full speed forward is capped');
  near(FM.wheelStep(-41, 1 / 60), -cap, 1e-12, 'full speed backward is capped');
  near(FM.wheelStep(3, 1 / 60), 0.05, 1e-12, 'slow speed is exact');
  assert.equal(FM.wheelStep(0, 1 / 60), 0);
});

// ── Cameras ─────────────────────────────────────────────────────────────────
test('chase camera sits behind and above the robot and follows its heading', () => {
  const p = FM.chasePose({ x: 0, z: 0, hdg: 0 }, null, 0);
  assert.ok(p.position.z > 30 && Math.abs(p.position.x) < 1e-9 && p.position.y > 15, 'behind (south of) a robot facing north');
  assert.ok(p.target.z < 0, 'looking ahead');
  const e = FM.chasePose({ x: 0, z: 0, hdg: 90 }, null, 0);
  assert.ok(e.position.x < -30, 'behind (west of) a robot facing east');
  // smoothing: one short frame moves only part of the way, many frames converge
  let st = FM.chasePose({ x: 0, z: 0, hdg: 0 }, null, 0).state;
  const step = FM.chasePose({ x: 0, z: 0, hdg: 90 }, st, 1 / 60);
  assert.ok(step.state.h > 0 && step.state.h < Math.PI / 2 * 0.2, 'turns gradually');
  for (let i = 0; i < 300; i++) st = FM.chasePose({ x: 0, z: 0, hdg: 90 }, st, 1 / 60).state;
  near(st.h, Math.PI / 2, 1e-3, 'settles on the heading');
  // at the spawn by the south wall it stands outside the field, high enough to look over
  // the 12 in wall at the robot and ahead: a forward view, not a top-down one
  const sp = FM.chasePose({ x: -42, z: 54, hdg: 0 }, null, 0);
  assert.ok(sp.position.z > 72 && sp.position.z <= FM.CHASE.outside, 'behind the wall: ' + JSON.stringify(sp.position));
  const pitch = Math.atan2(sp.position.y - sp.target.y, Math.hypot(sp.position.x - sp.target.x, sp.position.z - sp.target.z)) * 180 / Math.PI;
  assert.ok(pitch < 30, 'looks forward, pitch ' + pitch.toFixed(1) + '°');
  const overWall = sp.position.y * (72 - 54) / (sp.position.z - 54);   // sight line to the robot's centre, at the wall
  assert.ok(overWall > 12, 'sees the robot over the wall: ' + overWall.toFixed(1));
  // over a field element it rises clear of its top
  const hive = ZONES.find(z => /HIVE/.test(z.name));
  const over = FM.chasePose({ x: 0, z: -40, hdg: 0 }, null, 0, [FM.zoneBox(hive)]);
  assert.ok(over.position.y >= hive.height + FM.CHASE.clear - 1e-9, 'above the HIVE: ' + over.position.y);
  assert.equal(FM.chasePose({ x: -48, z: 40, hdg: 0 }, null, 0, [FM.zoneBox(hive)]).position.y, FM.CHASE.up, 'not raised elsewhere');
});

test('chase camera follows the robot under the HIVE, below the cells, and only then', () => {
  const zone = ZONES.find(z => /HIVE/.test(z.name)), box = FM.cameraBox(zone), at = p => FM.chasePose(p, null, 0, [box]).position.y;
  const r = roleBoxes(FM.buildElement(THREE, palette(), zone));
  const lowest = Math.min(...['hiveCellRed', 'hiveCellBlue', 'cellSkin', 'sign'].map(k => r[k].min.y));
  assert.ok(box.under > 12.2 && box.under < lowest - 2, `${box.under} is above the walls and below the cells (${lowest.toFixed(1)})`);
  for (const x of [0, 24, 40]) assert.equal(at({ x, z: 0, hdg: 90 }), box.under, 'driving out east at x ' + x);
  assert.equal(at({ x: 60, z: 0, hdg: 90 }) , box.under, 'camera still beneath');
  for (const p of [{ x: -48, z: 40, hdg: 0 }, { x: 39, z: 0, hdg: 0 }, { x: -40, z: 0, hdg: 90 }]) assert.equal(at(p), FM.CHASE.up, 'usual height at ' + JSON.stringify(p));
  // at full speed (78 in/s) it is down before it reaches the cells, with its smoothing
  let st = FM.chasePose({ x: -60, z: 0, hdg: 90 }, null, 0, [box]).state;
  for (let x = -60; x < 90; x += 78 / 60) {
    const c = FM.chasePose({ x, z: 0, hdg: 90 }, st, 1 / 60, [box]);
    st = c.state;
    if (c.position.x > box.minX && c.position.x < box.maxX) assert.ok(c.position.y < lowest - 0.5, `at x ${c.position.x.toFixed(0)}: ${c.position.y.toFixed(1)}`);
  }
});

// Sight lines from the chase camera, in the robot's frame (x right, z forward = −z world).
function sightHeightAt(cam, point, zAt) {
  // height of the segment camera → point where it crosses robot-frame z = zAt (z is "behind" positive here)
  const t = (zAt - point.z) / (cam.z - point.z);
  return point.y + t * (cam.y - point.y);
}

test('chase framing: the whole robot, two tiles ahead and the next checkpoint are in view; the launcher hides nothing a tile ahead', () => {
  const spec = FM.robotSpec(18);
  const p = FM.chasePose({ x: 0, z: 0, hdg: 0 }, null, 0);
  const cam = new THREE.PerspectiveCamera(p.fov, 1, 1, 3000);       // the 3D canvas is square at every size
  cam.position.set(p.position.x, p.position.y, p.position.z);
  cam.lookAt(p.target.x, p.target.y, p.target.z);
  cam.updateMatrixWorld();
  const inView = (x, y, z, m = 0.95) => { const v = new THREE.Vector3(x, y, z).project(cam); return Math.abs(v.x) <= m && Math.abs(v.y) <= m && v.z < 1; };
  for (const [x, z] of [[-9, -9], [9, -9], [-9, 9], [9, 9]]) {
    assert.ok(inView(x, 0, z), `robot corner ${x},${z} on the tiles`);
    assert.ok(inView(x, 14, z), `robot corner ${x},${z} at the top`);
  }
  assert.ok(inView(0, 0, -48 - 9), 'two tiles ahead of the bumper');
  assert.ok(inView(0, 0, -96) && inView(0, FM.TARGET.height, -96), 'a checkpoint 8 ft ahead, pillar and halo');
  // the launcher is the only tall part; the ground from a tile ahead of the robot is never behind it
  const top = spec.parts.find(q => q.name === 'launcher');
  const camLocal = { y: p.position.y, z: p.position.z };              // robot at the origin facing −z
  const shape = [[-1.6, 9.6], [4.4, 12.95], [7.3, 13.6], [8.85, 13.6]];   // its sloped top, z and height
  for (const ahead of [33, 48, 96]) {
    for (const [z, y] of shape) {
      const h = sightHeightAt(camLocal, { y: 0, z: -ahead }, z);
      assert.ok(h > y, `ground ${ahead} in ahead clears the launcher at z ${z} (${h.toFixed(1)} > ${y})`);
    }
  }
  assert.ok(top.max[0] - top.min[0] < 4.5, 'a narrow launcher');
  assert.ok(spec.parts.every(q => q.max[1] <= FM.ROBOT.height), 'nothing taller than the robot');
});

test('driver stations stand behind the south wall at eye height, red west and blue east', () => {
  const r = FM.driverStationPose('red', { x: 0, z: 0 }, null, 0);
  const b = FM.driverStationPose('blue', { x: 0, z: 0 }, null, 0);
  assert.ok(r.position.z > 72 && b.position.z > 72, 'south of the field');
  assert.ok(r.position.y > 55 && r.position.y < 70, 'standing eye height');
  assert.ok(r.position.x < 0 && b.position.x > 0, 'red west, blue east');
  assert.equal(FM.driverStationPose('green', { x: 0, z: 0 }, null, 0).position.x, r.position.x, 'unknown alliance → red');
});

// ── Colours ─────────────────────────────────────────────────────────────────
test('parseCssColor reads hex and rgb()/rgba() in the forms tokens use', () => {
  const c = (s) => { const v = FM.parseCssColor(s); return v && [v.r, v.g, v.b, v.a].map(n => Math.round(n * 1000) / 1000); };
  assert.deepEqual(c('#fff'), [1, 1, 1, 1]);
  assert.deepEqual(c(' #800020 '), [0.502, 0, 0.125, 1]);
  assert.deepEqual(c('#ffffff80'), [1, 1, 1, 0.502]);
  assert.deepEqual(c('#f008'), [1, 0, 0, 0.533]);
  assert.deepEqual(c('rgba(128, 0, 32, 0.14)'), [0.502, 0, 0.125, 0.14]);
  assert.deepEqual(c('rgb(255,0,0)'), [1, 0, 0, 1]);
  assert.deepEqual(c('rgb(255 0 0 / 50%)'), [1, 0, 0, 0.5]);
  assert.deepEqual(c('rgb(100%, 50%, 0%)'), [1, 0.5, 0, 1]);
  assert.deepEqual(c('transparent'), [0, 0, 0, 0]);
  for (const bad of ['', 'red', '#12', '#ggg', 'rgb(1,2)', 'rgba(a,b,c,d)', 'hsl(0, 0%, 0%)', null, undefined, 42]) {
    assert.equal(FM.parseCssColor(bad), null, String(bad));
  }
});

function tokenBlock(css, selector) {
  const i = css.indexOf(selector + ' {');
  assert.ok(i !== -1, selector + ' block');
  return css.slice(i, css.indexOf('\n}', i));
}

test('every --sim-* token exists in both themes and parses as a colour', () => {
  const css = read('css/global.css');
  const light = tokenBlock(css, ':root'), dark = tokenBlock(css, 'html:not(.light)');
  const names = block => new Map([...block.matchAll(/(--sim-[a-z-]+):\s*([^;]+);/g)].map(m => [m[1], m[2].trim()]));
  const L = names(light), D = names(dark);
  const wanted = [...Object.values(FM.ROLES), ...Object.values(FM.LIGHT_TOKENS), ...FM.RESERVED_TOKENS,
    '--sim-tile', '--sim-tile-seam', '--sim-tile-light'];   // painted by view3d.js paintFloor()
  const required = ['--sim-wall', '--sim-post', '--sim-frame', '--sim-hive-cell-red', '--sim-hive-cell-blue', '--sim-cell-skin', '--sim-flower', '--sim-stem',
    '--sim-pollen', '--sim-nectar-red', '--sim-nectar-blue', '--sim-tape-red', '--sim-tape-blue', '--sim-ground', '--sim-robot-plate', '--sim-wheel', '--sim-roller', '--sim-hub', '--sim-alliance-red', '--sim-alliance-blue',
    '--sim-path', '--sim-corridor', '--sim-checkpoint', '--sim-checkpoint-target', '--sim-ghost', '--sim-ghost-pb', '--sim-split-ahead', '--sim-split-behind'];
  for (const t of required) assert.ok(wanted.includes(t), t + ' is used or reserved');
  for (const t of wanted) {
    assert.ok(L.has(t), t + ' in :root');
    assert.ok(D.has(t), t + ' in html:not(.light)');
    assert.ok(FM.parseCssColor(L.get(t)), t + ' (light) parses: ' + L.get(t));
    assert.ok(FM.parseCssColor(D.get(t)), t + ' (dark) parses: ' + D.get(t));
  }
  assert.deepEqual([...L.keys()].sort(), [...D.keys()].sort(), 'the same --sim-* tokens in both themes');
  assert.deepEqual([...L.keys()].filter(t => !wanted.includes(t)), [], 'no token is left over');
  // view3d.js asks for exactly these (plus --bg)
  const v3d = read('js/teleop/view3d.js');
  for (const m of v3d.matchAll(/'(--[a-z-]+)'/g)) assert.ok(m[1] === '--bg' || L.has(m[1]), m[1] + ' is a token');
});

test('no hex colour literals in the 3D view or its models', () => {
  for (const f of ['js/teleop/view3d.js', 'js/teleop/field-models.js']) {
    const src = read(f);
    assert.deepEqual(src.match(/#[0-9a-fA-F]{3,8}\b/g), null, f + ': #hex');
    assert.deepEqual(src.match(/\b0x[0-9a-fA-F]+\b/g), null, f + ': 0x literal');
  }
});

test('the palette shows a token exactly: sRGB in, linear material colour, transparency from alpha', () => {
  const pal = FM.makePalette(THREE, { frame: { r: 0.5, g: 0.25, b: 1, a: 1 }, wall: { r: 1, g: 1, b: 1, a: 0.2 } });
  const m = pal.material('frame');
  const back = m.color.clone().convertLinearToSRGB();
  near(back.r, 0.5, 1e-4, 'r'); near(back.g, 0.25, 1e-4, 'g'); near(back.b, 1, 1e-4, 'b');
  assert.ok(m.color.r < 0.5, 'stored linear');
  assert.equal(m.transparent, false);
  const w = pal.material('wall');
  assert.equal(w.transparent, true); near(w.opacity, 0.2, 1e-9, 'wall opacity'); assert.equal(w.depthWrite, false);
  pal.update({ frame: { r: 0, g: 0, b: 0, a: 1 } });
  assert.equal(pal.material('frame'), m, 'same material, re-coloured');
  assert.equal(m.color.r, 0);
});

// ── Level overlay ───────────────────────────────────────────────────────────
test('levelOverlaySpec puts a level in 3D inches (x = ft·12, z = −y·12)', () => {
  const s = FM.levelOverlaySpec(LEVELS[0], TOL, CP_R);
  assert.deepEqual(plain(s.points.map(p => [p.x, p.z])), [[-48, 48], [-48, -48]]);
  near(s.corridorHalf, 4, 1e-9, 'corridor half width');
  assert.equal(s.segments.length, 1);
  near(s.segments[0].len, 96, 1e-9, 'segment length');
  assert.deepEqual(plain(s.checkpoints.map(c => c.label)), ['S', '1']);
  near(s.checkpoints[0].r, 6, 1e-9, 'capture radius');
  for (const def of LEVELS) {
    const sp = FM.levelOverlaySpec(def, TOL, CP_R);
    assert.equal(sp.checkpoints.length, def.path.length);
    def.path.forEach((p, i) => { assert.equal(sp.points[i].x, p.x * 12); assert.equal(sp.points[i].z, -p.y * 12); });
    const o = FM.buildLevelOverlay(THREE, palette(), sp);
    o.setProgress(2);
    const st = o.states();
    assert.equal(st[0], 'done'); assert.equal(st[1], 'done');
    if (st.length > 2) assert.equal(st[2], 'target');
    if (st.length > 3) assert.equal(st[3], 'pending');
    o.setGhost({ x: 10, z: -20, hdg: 90 }, 18);
    assert.equal(o.ghost.visible, true);
    o.setGhost(null);
    assert.equal(o.ghost.visible, false);
  }
});

test('the corridor and path are flat decals just above the tiles, the corridor faint', () => {
  const pal = palette();
  const o = FM.buildLevelOverlay(THREE, pal, FM.levelOverlaySpec(LEVELS[3], TOL, CP_R));
  o.group.updateMatrixWorld(true);
  const [corridor, path] = o.group.children;
  for (const [name, g] of [['corridor', corridor], ['path', path]]) {
    const b = new THREE.Box3().setFromObject(g);
    assert.ok(b.max.y - b.min.y < 1e-6, name + ' has no volume');
    assert.ok(b.min.y > 0 && b.max.y < 0.5, name + ' sits just above the tiles: ' + b.min.y);
  }
  const css = read('css/global.css');
  for (const sel of [':root', 'html:not(.light)']) {
    const block = css.slice(css.indexOf(sel + ' {'), css.indexOf('\n}', css.indexOf(sel + ' {')));
    const a = FM.parseCssColor(/--sim-corridor:\s*([^;]+);/.exec(block)[1]).a;
    assert.ok(a <= 0.2, sel + ' corridor alpha ' + a);
  }
});

test('the target checkpoint is an open ring with a slim pillar and a halo, nothing solid', () => {
  const o = FM.buildLevelOverlay(THREE, palette(), FM.levelOverlaySpec(LEVELS[3], TOL, CP_R));
  o.setProgress(1);
  const t = o.checkpoints[1];
  assert.equal(t.state, 'target');
  assert.equal(t.disc.visible, false, 'no filled disc on the target');
  assert.equal(t.beacon.visible, true);
  t.group.updateMatrixWorld(true);
  const pillar = t.beacon.children.find(c => c.geometry.type === 'CylinderGeometry');
  const pb = new THREE.Box3().setFromObject(pillar);
  assert.ok(pb.max.x - pb.min.x <= 1, 'slim pillar: ' + (pb.max.x - pb.min.x));
  const halo = t.beacon.children.find(c => c.geometry.type === 'RingGeometry');
  const hb = new THREE.Box3().setFromObject(halo);
  assert.ok(hb.max.y - hb.min.y < 1e-6, 'the halo is a flat ring');
  t.group.traverse(m => { if (m.isMesh && m.visible) assert.ok(m.material.transparent, 'see-through: ' + m.geometry.type); });
  assert.equal(o.checkpoints[2].disc.visible, true, 'pending checkpoints keep their disc');
});

test('the pace ghost fades near the camera and, in the chase view, unless clearly ahead of the robot', () => {
  const robot = { x: 0, z: 0, hdg: 0 };
  const cam = { x: 0, y: 40, z: 52 };                               // a chase camera behind a robot facing north
  assert.equal(FM.ghostFade({ x: 0, z: 20 }, cam, robot, true), 0, 'behind the robot: hidden');
  assert.equal(FM.ghostFade({ x: 0, z: 0 }, cam, robot, true), 0, 'level with the robot: hidden');
  assert.equal(FM.ghostFade({ x: 0, z: -40 }, cam, robot, true), 1, 'well ahead: shown');
  const mid = FM.ghostFade({ x: 0, z: -18 }, cam, robot, true);
  assert.ok(mid > 0 && mid < 1, 'fades in between: ' + mid);
  assert.equal(FM.ghostFade({ x: 0, z: 20 }, { x: 150, y: 90, z: 0 }, robot, false), 1, 'orbit view: shown wherever it is');
  assert.equal(FM.ghostFade({ x: 0, z: 0 }, { x: 0, y: 10, z: 10 }, robot, false), 0, 'a camera right on top of it: hidden');
  const o = FM.buildLevelOverlay(THREE, palette(), FM.levelOverlaySpec(LEVELS[3], TOL, CP_R));
  o.setGhost({ x: 0, z: 0, hdg: 0 }, 18, 0);
  assert.equal(o.ghost.visible, false);
  o.setGhost({ x: 0, z: 0, hdg: 0 }, 18, 0.5);
  assert.equal(o.ghost.visible, true);
  near(o.ghostOpacity(), 0.5 * o.ghost.material.userData.baseOpacity, 1e-9, 'half its token alpha');
});

test('the personal-best ghost is its own colour (--sim-ghost-pb), shows its heading and fades like the pace ghost', () => {
  assert.equal(FM.ROLES.ghostPb, '--sim-ghost-pb');
  const o = FM.buildLevelOverlay(THREE, palette(), FM.levelOverlaySpec(LEVELS[3], TOL, CP_R));
  assert.equal(o.pbGhost.visible, false);
  const [body, nose] = o.pbGhost.children;
  assert.notEqual(body.material, o.ghost.material, 'not the pace ghost\'s material');
  assert.equal(body.material.userData.role, 'ghostPb');
  o.setPbGhost({ x: 24, z: -36, hdg: 90 }, 18, 1);
  assert.equal(o.pbGhost.visible, true);
  o.pbGhost.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(body), n = new THREE.Box3().setFromObject(nose);
  near(b.max.x - b.min.x, 18, 1e-6, 'robot-sized body');
  near((b.min.x + b.max.x) / 2, 24, 1e-6, 'centred on the pose');
  // heading 90 (east): the nose band sits on the +x edge and stands above the body
  assert.ok(n.min.x > 24, 'the nose is on the east half');
  near(n.max.x, b.max.x, 1e-6, 'on the front edge');
  assert.ok(n.max.y > b.max.y, 'the nose is taller');
  o.setPbGhost({ x: 0, z: 0, hdg: 0 }, 18, 0.02);
  assert.equal(o.pbGhost.visible, false, 'faded out');
  o.setPbGhost({ x: 0, z: 0, hdg: 0 }, 18, 0.5);
  near(o.pbGhostOpacity(), 0.5 * body.material.userData.baseOpacity, 1e-9, 'half its token alpha');
  o.setPbGhost(null);
  assert.equal(o.pbGhost.visible, false);
  assert.equal(o.group.children.indexOf(o.pbGhost), o.group.children.length - 1, 'added last: corridor and path stay first');
});

// ── STL ─────────────────────────────────────────────────────────────────────
function binarySTL(faces, fill) {
  const buf = new ArrayBuffer(84 + faces * 50);
  const dv = new DataView(buf);
  dv.setUint32(80, faces, true);
  for (let f = 0; f < faces; f++) {
    const o = 84 + f * 50;
    const v = fill ? fill(f) : [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0];
    v.forEach((x, k) => dv.setFloat32(o + k * 4, x, true));
  }
  return buf;
}

test('STL validation: a good model loads, garbage / empty / too many faces / NaN are refused', () => {
  const ok = FM.parseSTL(THREE, binarySTL(2));
  assert.equal(ok.ok, true); assert.equal(ok.faces, 2); assert.equal(ok.warn, false);
  const fitted = FM.fitSTL(THREE, ok.geometry, 18);
  fitted.computeBoundingBox();
  near(Math.max(fitted.boundingBox.max.x - fitted.boundingBox.min.x, fitted.boundingBox.max.y - fitted.boundingBox.min.y, fitted.boundingBox.max.z - fitted.boundingBox.min.z), 18, 1e-4, 'fitted to the robot size');
  near(fitted.boundingBox.min.y, 0, 1e-6, 'sits on the tiles');
  const ascii = new TextEncoder().encode('solid t\nfacet normal 0 0 1\nouter loop\nvertex 0 0 0\nvertex 1 0 0\nvertex 0 1 0\nendloop\nendfacet\nendsolid t\n').buffer;
  assert.equal(FM.parseSTL(THREE, ascii).ok, true, 'ASCII STL');
  let seed = 7;
  const garbage = new Uint8Array(500).map(() => (seed = (seed * 1103515245 + 12345) & 255));
  assert.equal(FM.parseSTL(THREE, garbage.buffer).ok, false, 'random bytes');
  assert.equal(FM.parseSTL(THREE, new Uint8Array(10).buffer).ok, false, 'too short to be an STL');
  assert.equal(FM.parseSTL(THREE, new ArrayBuffer(0)).ok, false, 'empty file');
  assert.equal(FM.parseSTL(THREE, binarySTL(0)).reason, 'empty', 'zero faces');
  assert.equal(FM.parseSTL(THREE, new TextEncoder().encode('solid ' + 'x'.repeat(100) + '\nendsolid x\n').buffer).reason, 'empty', 'ASCII with no facets');
  assert.equal(FM.parseSTL(THREE, binarySTL(100001)).reason, 'too-many-faces');
  assert.equal(FM.parseSTL(THREE, binarySTL(60000)).warn, true, 'over 50k faces warns');
  assert.equal(FM.parseSTL(THREE, binarySTL(1, () => [0, 0, 1, NaN, 0, 0, 1, 0, 0, 0, 1, 0])).reason, 'corrupt', 'NaN coordinates');
  assert.equal(FM.parseSTL(THREE, binarySTL(1, () => [0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0])).reason, 'empty', 'a model with no size');
});

// ── Frame-time ladder ───────────────────────────────────────────────────────
// Feed the ladder `frames` intervals from f(tier); return the tier path it takes.
function drive(ladder, frames, f) {
  const path = [ladder.tier];   // a plain array of this realm
  for (let i = 0; i < frames; i++) {
    const r = ladder.sample(f(ladder.tier, i));
    if (r && r.changed) path.push(r.tier);
  }
  return path;
}

test('PerfLadder steps down while each step makes frames faster', () => {
  const l = new FM.PerfLadder();
  const ms = [60, 50, 40, 32, 26];
  assert.deepEqual(drive(l, 20000, t => ms[t]), [0, 1, 2, 3, 4]);
  assert.equal(l.tier, 4);
  assert.ok(l.changes.every(c => c.why === 'slow'), JSON.stringify(l.changes));
});

test('PerfLadder never settles on a tier slower than the one above it', () => {
  // the lowest tier is slower here than the one above (as tier 4 can be under software WebGL)
  const l = new FM.PerfLadder();
  const ms = [60, 50, 40, 32, 45];
  assert.deepEqual(drive(l, 20000, t => ms[t]), [0, 1, 2, 3, 4, 3]);
  assert.equal(l.tier, 3);
  assert.equal(l.changes.at(-1).why, 'no-gain, back');
  assert.deepEqual(drive(l, 20000, t => ms[t]), [3], 'and does not try tier 4 again');
  // frames that no tier speeds up: it tries every tier, then goes back to full detail
  const m = new FM.PerfLadder();
  assert.deepEqual(drive(m, 20000, () => 40), [0, 1, 2, 3, 4, 0]);
  assert.equal(m.tier, 0);
  assert.deepEqual(drive(m, 20000, () => 40), [0], 'and stays there');
  // two tiers that render alike (0 and 1 on a 1× screen): it looks past the first
  const k = new FM.PerfLadder();
  const same = [40, 40, 24, 20, 18];
  assert.deepEqual(drive(k, 20000, t => same[t]), [0, 1, 2]);
  assert.equal(k.changes[1].why, 'no-gain, deeper');
});

test('PerfLadder stays at the top on fast frames and ignores stalls over 100 ms', () => {
  const l = new FM.PerfLadder();
  assert.deepEqual(drive(l, 5000, (t, i) => (i % 7 === 0 ? 250 : 16.7)), [0]);
});

test('PerfLadder steps back up, cautiously, when frames are fast again', () => {
  const l = new FM.PerfLadder({ tier: 3 });
  let firstUp = null;
  const path = [3];
  for (let i = 0; i < 20000; i++) {
    const r = l.sample(12);
    if (r && r.changed) { path.push(r.tier); if (firstUp === null) firstUp = i; }
  }
  assert.deepEqual(path, [3, 2, 1, 0]);
  assert.ok(firstUp >= l.settleFrames + l.windowSize * l.upAfter - 1, 'waits ' + l.upAfter + ' fast windows first: ' + firstUp);
});

test('PerfLadder does not oscillate when one tier is just too heavy', () => {
  // tiers 0 and 1 are slow on this machine, 2 and below are fast
  const l = new FM.PerfLadder();
  const path = drive(l, 60000, t => (t < 2 ? 30 : 12));
  assert.ok(path.length <= 5, 'few changes: ' + path.join(' → '));
  assert.deepEqual(path.slice(0, 3), [0, 1, 2]);
  assert.equal(l.tier, 2, 'settles on tier 2');
  assert.ok(l.floor >= 2, 'tier 1 is pinned as out of reach');
  // and a later, long fast stretch does not try tier 1 again
  assert.deepEqual(drive(l, 60000, t => (t < 2 ? 30 : 12)), [2]);
});

test('PerfLadder: a borderline machine (p90 between the thresholds) never changes tier', () => {
  const l = new FM.PerfLadder();
  assert.deepEqual(drive(l, 20000, () => 21), [0]);
});

test('PerfLadder.skip drops samples (entering 3D, resizes)', () => {
  const l = new FM.PerfLadder({ settleFrames: 0 });
  l.skip(1000);
  assert.deepEqual(drive(l, 999, () => 60), [0]);
  assert.deepEqual(drive(l, 200, () => 60).slice(0, 2), [0, 1]);
});

test('tier settings: device pixels (≤ 2) and soft shadows at 0, then down to 0.75× with no shadows', () => {
  assert.deepEqual(plain(FM.tierSettings(0, 3)), { pixelRatio: 2, shadows: 'soft', shadowMap: 2048, rollers: true });
  assert.deepEqual(plain(FM.tierSettings(0, 1)), { pixelRatio: 1, shadows: 'soft', shadowMap: 2048, rollers: true });
  assert.equal(FM.tierSettings(1, 2).pixelRatio, 1);
  assert.deepEqual(plain(FM.tierSettings(2, 2)), { pixelRatio: 1, shadows: 'basic', shadowMap: 512, rollers: true });
  assert.deepEqual(plain(FM.tierSettings(3, 2)), { pixelRatio: 1, shadows: 'off', shadowMap: 0, rollers: false });
  assert.deepEqual(plain(FM.tierSettings(4, 2)), { pixelRatio: 0.75, shadows: 'off', shadowMap: 0, rollers: false });
});
