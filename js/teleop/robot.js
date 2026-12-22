// ── R-Tracker TeleOp — Robot Drawing ─────────────────────────────────────

// BIOBUZZ (2026-27) field elements the robot can hit. Feet from the field centre,
// +y north; x/y is the centre, w/h the footprint, `height` inches for the 3D view.
// Dimensions from the Competition Manual §9 (nominal, ±1 in); the flowers sit on
// the perimeter wall at tile seams 2 and 4, read off the field image. Tape zones
// (loading zones, gardens) are not obstacles. Solid in Free Drive and in Levels;
// hitting one at speed counts as a collision (js/teleop/metrics.js).
//
// `solids`: the parts of an element the robot really hits, when that is less than its
// footprint. A robot fits under the HIVE between its two side frames (in from the east or
// the west; the foot bars close the north and south), so only the bars are solid. The
// footprint itself is still what level paths and daily challenges keep clear of.
const COLLISION_ZONES = [
  { name: 'HIVE frame',     x: 0,     y: 0,     w: 3.25, h: 4.12, height: 44, solids: hiveSolids() },  // 38.95 × 49.46 in base; the cells overhang above robot height (pivots 43.95 in up)
  { name: 'FLOWER (north)', x: -2,    y: 5.75,  w: 0.83, h: 0.5,  height: 22 },  // 10 in along the wall × 6 in out; top ring 21.5 in up
  { name: 'FLOWER (east)',  x: 5.75,  y: 2,     w: 0.5,  h: 0.83, height: 22 },
  { name: 'FLOWER (south)', x: 2,     y: -5.75, w: 0.83, h: 0.5,  height: 22 },
  { name: 'FLOWER (west)',  x: -5.75, y: -2,    w: 0.5,  h: 0.83, height: 22 },
];

// The HIVE frame below robot height, as boxes: on each side a foot bar along x, and two
// legs leaning in from its ends (from 18.73, 23.83 in at the tiles toward 0.9, 13.3 at
// 42.2 in up; js/teleop/field-models.js buildHive), each leg as three steps up to 15 in.
function hiveSolids() {
  const box = (x0, x1, y0, y1) => ({ x: (x0 + x1) / 24, y: (y0 + y1) / 24, w: (x1 - x0) / 12, h: (y1 - y0) / 12 });
  const out = [], half = 0.5, steps = 3, top = (15 - 0.6) / (42.2 - 0.6);
  const legX = f => 18.73 - f * (18.73 - 0.9), legY = f => 23.83 - f * (23.83 - 13.3);
  for (const side of [1, -1]) {
    const span = (x0, x1, y0, y1) => out.push(side > 0 ? box(x0, x1, y0, y1) : box(x0, x1, -y1, -y0));
    span(-19.5, 19.5, 22.8, 24.72);
    for (let i = 0; i < steps; i++) {
      const a = top * i / steps, b = top * (i + 1) / steps;
      const x0 = legX(b) - half, x1 = legX(a) + half, y0 = legY(b) - half, y1 = legY(a) + half;
      span(x0, x1, y0, y1);
      span(-x1, -x0, y0, y1);
    }
  }
  return out;
}

let debugCollisions = false;

function drawDebugCollisions() {
  if (!debugCollisions) return;
  const s = cvsSize / FIELD_FT;
  for (const z of COLLISION_ZONES.flatMap(q => q.solids || [q])) {
    const cx = (z.x + FIELD_FT / 2) * s;
    const cy = (-z.y + FIELD_FT / 2) * s;
    const w = z.w * s;
    const h = z.h * s;
    ctx.fillStyle = 'rgba(255, 60, 60, 0.25)';
    ctx.fillRect(cx - w / 2, cy - h / 2, w, h);
    ctx.strokeStyle = 'rgba(255, 60, 60, 0.7)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(cx - w / 2, cy - h / 2, w, h);
  }
}

function drawRobot() {
  const pos = fieldToCvs(bot.x, bot.y);
  const s = cvsSize / FIELD_FT;
  const r = (cfg.robotSz / 24) * s;

  ctx.save();
  ctx.translate(pos.x, pos.y);
  ctx.rotate(bot.hdg * Math.PI / 180);

  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillRect(-r + 3, -r + 3, r * 2, r * 2);

  ctx.fillStyle = '#b0b8c8';
  ctx.fillRect(-r, -r, r * 2, r * 2);

  ctx.fillStyle = '#4a9eff';
  ctx.fillRect(-r, -r, r * 2, r * 0.28);

  ctx.fillStyle = '#1a1a2e';
  ctx.font = `bold ${r * 0.6}px Courier New`;
  ctx.textAlign = 'center';
  ctx.fillText('FTC', 0, r * 0.35);

  const wW = r * 0.25, wH = r * 0.55;
  const wx = r * 0.82, wy = r * 0.55;
  const wColor = '#222';
  const wHighlight = drivetrain === 'mecanum' ? '#6a6a8a' : '#4a4a6a';

  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sy]) => {
    ctx.save();
    ctx.translate(sx * wx, sy * wy);
    if (drivetrain === 'mecanum') ctx.rotate(Math.PI / 4 * sx);
    ctx.fillStyle = wColor;
    ctx.fillRect(-wW / 2, -wH / 2, wW, wH);
    ctx.fillStyle = wHighlight;
    ctx.fillRect(-wW / 2 + 1, -wH / 2 + 2, wW - 2, 3);
    ctx.restore();
  });

  ctx.strokeStyle = '#778899';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(-r, -r, r * 2, r * 2);

  ctx.beginPath();
  ctx.moveTo(0, -r + r * 0.28);
  ctx.lineTo(-r * 0.18, -r + r * 0.50);
  ctx.lineTo(r * 0.18, -r + r * 0.50);
  ctx.closePath();
  ctx.fillStyle = '#fff';
  ctx.fill();

  ctx.restore();
}
