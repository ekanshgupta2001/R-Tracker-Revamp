// ── R-Tracker TeleOp — Levels ─────────────────────────────────────────────

const LVL_CP_RADIUS = 0.5;
const LVL_ACC_TOL   = 1 / 3;

// Level paths on the BIOBUZZ field (feet from the centre, +y north; h = heading of
// the outgoing segment, clockwise from north). The HIVE frame fills the centre and
// four FLOWERS sit on the walls (COLLISION_ZONES in js/teleop/robot.js), so every
// path runs in the ring around the frame: straight legs at ±4.25 clear the flowers
// by 6 in, inner laps at x ±3.25 / y ±3.5 clear the frame by the accuracy corridor,
// and "dock" checkpoints stop 4 in short of a flower (a bump there is excused).
// Themes: (-3,-4.4) is the red LOADING ZONE park, (±4.25,∓4.25) the GARDEN corners,
// (±3.25,-1) the red launch spots beside the frame. A unit test checks the
// clearances; timeLimit comes from tools/estimate-pars.mjs (js/level-table.js).
const LEVELS = [
  // Tier 1: Beginner
  { id:1,  tier:'Beginner',     name:'Straight Shot',  timeLimit:4,  path:[{x:-4,y:-4,h:0},{x:-4,y:4,h:0}] },
  { id:2,  tier:'Beginner',     name:'Side Step',      timeLimit:4,  path:[{x:-3,y:-4,h:90},{x:3,y:-4,h:90}] },
  { id:3,  tier:'Beginner',     name:'L-Shape',        timeLimit:9,  path:[{x:-4,y:-4,h:0},{x:-4,y:3.5,h:90},{x:4,y:3.5,h:90}] },
  // Tier 2: Intermediate
  { id:4,  tier:'Intermediate', name:'The Square',     timeLimit:20, path:[{x:-4,y:-4,h:0},{x:-4,y:4,h:90},{x:4,y:4,h:180},{x:4,y:-4,h:-90},{x:-4,y:-4,h:-90}] },
  { id:5,  tier:'Intermediate', name:'Zigzag',         timeLimit:9,  path:[{x:-5,y:-5,h:49},{x:-3,y:-3.25,h:131},{x:-1,y:-5,h:49},{x:1,y:-3.25,h:113},{x:4.5,y:-4.75,h:113}] },
  { id:6,  tier:'Intermediate', name:'Garden Run',     timeLimit:16, path:[{x:4.25,y:-4.25,h:-90},{x:-4.25,y:-4.25,h:0},{x:-4.25,y:4.25,h:90},{x:4.25,y:4.25,h:90}] },
  // Tier 3: Advanced
  { id:7,  tier:'Advanced',     name:'Pollen Run',     timeLimit:17, path:[{x:-3,y:-4.4,h:87},{x:4.25,y:-4,h:1},{x:4.4,y:2,h:-179},{x:4.25,y:-4,h:-93},{x:-3,y:-4.4,h:-93}] },
  { id:8,  tier:'Advanced',     name:'Flower Dock',    timeLimit:12, path:[{x:-4.25,y:0.5,h:-177},{x:-4.4,y:-2,h:176},{x:-4.25,y:-4.25,h:91},{x:2,y:-4.4,h:86},{x:4.25,y:-4.25,h:1},{x:4.4,y:2,h:1}] },
  { id:9,  tier:'Advanced',     name:'Spiral In',      timeLimit:29, path:[{x:-4.25,y:-4.25,h:0},{x:-4.25,y:4.25,h:90},{x:4.25,y:4.25,h:180},{x:4.25,y:-3.5,h:-90},{x:-3.25,y:-3.5,h:0},{x:-3.25,y:3.5,h:90},{x:3.25,y:3.5,h:180},{x:3.25,y:-3.5,h:180}] },
  // Tier 4: Expert
  { id:10, tier:'Expert',       name:'Speed Demon',    timeLimit:29, path:[{x:-4.25,y:-4.25,h:90},{x:4.25,y:-4.25,h:0},{x:4.25,y:4.25,h:-90},{x:-4.25,y:4.25,h:180},{x:-4.25,y:-4.25,h:90},{x:4.25,y:-4.25,h:0},{x:4.25,y:4.25,h:0}] },
  { id:11, tier:'Expert',       name:'Flower Circuit', timeLimit:21, path:[{x:-4.25,y:-4.25,h:-4},{x:-4.4,y:-2,h:1},{x:-4.25,y:4.25,h:86},{x:-2,y:4.4,h:91},{x:4.25,y:4.25,h:176},{x:4.4,y:2,h:-179},{x:4.25,y:-4.25,h:-94},{x:2,y:-4.4,h:-89},{x:-4.25,y:-4.25,h:-89}] },
  { id:12, tier:'Expert',       name:'The Gauntlet',   timeLimit:26, path:[{x:-3,y:-4.4,h:-4},{x:-3.25,y:-1,h:-131},{x:-4.4,y:-2,h:1},{x:-4.25,y:4.25,h:86},{x:-2,y:4.4,h:91},{x:4.25,y:4.25,h:176},{x:4.4,y:2,h:-159},{x:3.25,y:-1,h:180},{x:3.25,y:-4,h:-108},{x:2,y:-4.4,h:-90},{x:-3,y:-4.4,h:-90}] },
];

// ── Medal targets ─────────────────────────────────────────────────────────
// A completed run earns one medal (1–3 stars): gold needs 95% on the line and at most
// half the time limit (the limit is 2 × par, so gold is par pace: js/level-table.js),
// silver 85% and 65% of the limit, bronze any finish. starsFor() is the rule
// finishLevel() applies and medalTargets() what the ready card and the HUD show, so
// what is shown is what is scored.
const LEVEL_MEDALS = [
  { medal: 'gold',   label: 'Gold',   stars: 3, timeFrac: 0.50, accuracy: 0.95 },
  { medal: 'silver', label: 'Silver', stars: 2, timeFrac: 0.65, accuracy: 0.85 },
  { medal: 'bronze', label: 'Bronze', stars: 1, timeFrac: 1,    accuracy: 0 },
];

// Stars (1–3) for a completed run: accuracy 0–1, timeFraction = time / limit.
function starsFor(accuracy, timeFraction) {
  for (let i = 0; i < LEVEL_MEDALS.length - 1; i++) {
    const m = LEVEL_MEDALS[i];
    if (accuracy >= m.accuracy && timeFraction <= m.timeFrac) return m.stars;
  }
  return 1;
}

// The three targets for a level definition, best first. timeS is the exact threshold;
// shownS is it rounded down to a tenth (what the card and HUD print, never a promise
// the run does not keep).
function medalTargets(def) {
  return LEVEL_MEDALS.map(m => {
    const timeS = def.timeLimit * m.timeFrac;
    return { medal: m.medal, label: m.label, stars: m.stars, timeS: timeS, shownS: Math.floor(timeS * 10 + 1e-9) / 10, accuracy: m.accuracy };
  });
}

// 'freedrive' | 'levels' | 'drills' (js/teleop/modes.js switches it; isRunMode() is
// true for the two whose runs use `lvl`).
let appMode = 'freedrive';
let completedLevels = {};
// The run on the field: a level, the daily challenge or a drill (kind), and its phase:
// select → ready (the card; robot frozen, untimed) → countdown → attempt → result | fail.
let lvl = {
  phase: 'select',
  kind: 'level',   // 'level' | 'daily' (def is the day's variant) | 'drill' (js/teleop/drills.js; state in drill)
  id: null,        // level id, or the drill id
  def: null,       // the daily challenge's level definition
  drill: null,
  countdownVal: 3,
  countdownTs: 0,
  elapsed: 0,
  nextCp: 1,
  cpCooldown: 0,
  accInside: 0,
  accFrames: 0,
  ghostT: 0,
  style: null,     // this attempt's style accumulator (metrics.js newStyleAcc)
  physics: null,   // the physics the attempt was driven at
  pb: null,        // the level's personal best: { dec (RTGhost.decode), ms, rs, cp } or null
  cpTimes: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],   // this attempt's time (ms) at each checkpoint
  split: null,     // the latest split against the best run: { cp, cls, text }
  medalIdx: -2,    // the medal the HUD highlights (index into medalTargets; -1 = none left)
};

// ── Personal best: the ghost and the splits (js/teleop/ghost.js) ──────────
// The recorder is made on first use (this file is also loaded by Home, which has no
// RTGhost); the pose object is reused every frame.
let pbRecorder = null;
let pbGhostOn = true;                    // the ghost toggle; the splits show either way
const _pbPose = { x: 0, y: 0, h: 0, rs: 18 };
const _simColours = { cls: null, values: {} };
const SPLIT_ANNOUNCE_GAP_MS = 2500;      // screen readers hear at most one split per gap
const _splitSay = { last: -1e9, timer: null, text: '' };

// ── Angle Helpers ─────────────────────────────────────────────────────────
function normAngle(a) { return ((a + 180) % 360 + 360) % 360 - 180; }
function lerpAngle(a, b, t) { return a + normAngle(b - a) * t; }

function ghostHeadingAtT(path, t) {
  const { lens, total } = pathSegLengths(path);
  let dist = Math.max(0, Math.min(1, t)) * total;
  for (let i = 0; i < path.length - 1; i++) {
    if (dist <= lens[i] + 1e-9) {
      const frac = lens[i] > 0 ? dist / lens[i] : 0;
      return lerpAngle(path[i].h, path[i + 1].h, frac);
    }
    dist -= lens[i];
  }
  return path[path.length - 1].h;
}

// ── Path Helpers ──────────────────────────────────────────────────────────
function pathSegLengths(path) {
  const lens = [];
  let total = 0;
  for (let i = 0; i < path.length - 1; i++) {
    const d = Math.hypot(path[i+1].x - path[i].x, path[i+1].y - path[i].y);
    lens.push(d); total += d;
  }
  return { lens, total };
}

function posAtT(path, t) {
  const { lens, total } = pathSegLengths(path);
  let dist = Math.max(0, Math.min(1, t)) * total;
  for (let i = 0; i < path.length - 1; i++) {
    if (dist <= lens[i] + 1e-9) {
      const frac = lens[i] > 0 ? dist / lens[i] : 0;
      return {
        x: path[i].x + frac * (path[i+1].x - path[i].x),
        y: path[i].y + frac * (path[i+1].y - path[i].y),
      };
    }
    dist -= lens[i];
  }
  return path[path.length - 1];
}

function nearestPointOnSeg(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function distToPath(rx, ry, path) {
  let min = Infinity;
  for (let i = 0; i < path.length - 1; i++) {
    const d = nearestPointOnSeg(rx, ry, path[i].x, path[i].y, path[i+1].x, path[i+1].y);
    if (d < min) min = d;
  }
  return min;
}

// ── Level Drawing ─────────────────────────────────────────────────────────
function drawLevelOverlay() {
  if (!isRunMode()) return;
  if (lvl.phase === 'select') return;
  if (lvl.kind === 'drill') { drawDrillOverlay(); return; }
  const def = getLevelDef();
  if (!def) return;
  const path = def.path;
  const s = cvsSize / FIELD_FT;
  const corridorPx = LVL_ACC_TOL * s;

  function ftx(fx) { return (fx + FIELD_FT / 2) * s; }
  function fty(fy) { return (-fy + FIELD_FT / 2) * s; }

  ctx.save();

  ctx.beginPath();
  ctx.moveTo(ftx(path[0].x), fty(path[0].y));
  for (let i = 1; i < path.length; i++) ctx.lineTo(ftx(path[i].x), fty(path[i].y));
  ctx.strokeStyle = 'rgba(255,255,255,0.10)';
  ctx.lineWidth = corridorPx * 2;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(ftx(path[0].x), fty(path[0].y));
  for (let i = 1; i < path.length; i++) ctx.lineTo(ftx(path[i].x), fty(path[i].y));
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(ftx(path[0].x), fty(path[0].y));
  for (let i = 1; i < path.length; i++) ctx.lineTo(ftx(path[i].x), fty(path[i].y));
  ctx.strokeStyle = 'rgba(255,255,255,0.30)';
  ctx.lineWidth = 1;
  ctx.setLineDash([7, 7]);
  ctx.stroke();
  ctx.setLineDash([]);

  const cpR = Math.max(7, corridorPx * 0.75);
  const pulse = 0.65 + 0.35 * Math.sin(Date.now() / 180);

  for (let i = 0; i < path.length; i++) {
    const cx = ftx(path[i].x), cy = fty(path[i].y);
    const isDone   = i < lvl.nextCp;
    const isTarget = i === lvl.nextCp;

    ctx.beginPath();
    ctx.arc(cx, cy, cpR, 0, Math.PI * 2);

    if (isDone) {
      ctx.fillStyle = 'rgba(74,200,100,0.75)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(74,255,120,0.95)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    } else if (isTarget) {
      ctx.save();
      ctx.shadowColor = '#c73e5a';
      ctx.shadowBlur = 10 + 8 * pulse;
      ctx.beginPath();
      ctx.arc(cx, cy, cpR + 2, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(199,62,90,${0.6 * pulse})`;
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.restore();
      ctx.beginPath();
      ctx.arc(cx, cy, cpR, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,0.90)';
      ctx.fill();
      ctx.strokeStyle = '#c73e5a';
      ctx.lineWidth = 2;
      ctx.stroke();
    } else {
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    const label = i === 0 ? 'S' : String(i);
    ctx.fillStyle = isDone ? '#0a1a0a' : isTarget ? '#1a0005' : 'rgba(200,200,210,0.85)';
    ctx.font = `bold ${Math.max(8, cpR * 0.85)}px Courier New`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, cx, cy);
  }

  if (lvl.phase === 'attempt') {
    const gp = posAtT(path, lvl.ghostT);
    const gx = ftx(gp.x), gy = fty(gp.y);
    const r = (cfg.robotSz / 24) * s;
    ctx.save();
    ctx.globalAlpha = 0.30;
    ctx.translate(gx, gy);
    ctx.fillStyle = '#4a9eff';
    ctx.fillRect(-r, -r, r * 2, r * 2);
    ctx.strokeStyle = '#88ccff';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(-r, -r, r * 2, r * 2);
    ctx.restore();
  }

  drawPbGhost2D(s, ftx, fty);

  if (lvl.phase === 'attempt' && lvl.nextCp < path.length) {
    const target = path[lvl.nextCp];
    const dx = target.x - bot.x, dy = target.y - bot.y;
    const dist = Math.hypot(dx, dy);
    const hideRadius = 20 / 12;

    if (dist > hideRadius) {
      const bx = ftx(bot.x), by = fty(bot.y);
      const tx2 = ftx(target.x), ty2 = fty(target.y);
      const cdx = tx2 - bx, cdy = ty2 - by;
      const clen = Math.hypot(cdx, cdy);
      const ux = cdx / clen, uy = cdy / clen;
      const robotPx = (cfg.robotSz / 24) * s;
      const startX = bx + ux * (robotPx + 2);
      const startY = by + uy * (robotPx + 2);
      const endX   = bx + ux * Math.min(clen * 0.55, 60);
      const endY   = by + uy * Math.min(clen * 0.55, 60);

      ctx.save();
      ctx.strokeStyle = 'rgba(160,50,60,0.65)';
      ctx.lineWidth = 1.5; ctx.lineCap = 'round';
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(startX, startY); ctx.lineTo(endX, endY);
      ctx.stroke();
      ctx.setLineDash([]);
      const aw = 5;
      ctx.fillStyle = 'rgba(160,50,60,0.65)';
      ctx.beginPath();
      ctx.moveTo(endX + ux * aw, endY + uy * aw);
      ctx.lineTo(endX - uy * aw * 0.55, endY + ux * aw * 0.55);
      ctx.lineTo(endX + uy * aw * 0.55, endY - ux * aw * 0.55);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }

  ctx.restore();
}

// The personal-best ghost's pose at this moment of the attempt (written into a reused
// object, with the robot size the best run was driven at), or null when there is no
// best run for this level, the toggle hides it, or no attempt is running. The 3D view
// reads it too (js/teleop/view3d.js).
function pbGhostPose() {
  if (!pbGhostOn || !lvl.pb || lvl.phase !== 'attempt' || typeof RTGhost === 'undefined') return null;
  if (!RTGhost.poseAt(lvl.pb.dec, lvl.elapsed * 1000, _pbPose)) return null;
  _pbPose.rs = lvl.pb.rs;
  return _pbPose;
}

// A --sim-* token's colour for the 2D canvas, re-read only when the theme class on
// <html> changes.
function simColour(name) {
  const root = document.documentElement;
  if (_simColours.cls !== root.className) { _simColours.cls = root.className; _simColours.values = {}; }
  if (!(name in _simColours.values)) _simColours.values[name] = getComputedStyle(root).getPropertyValue(name).trim();
  return _simColours.values[name];
}

// 2D: a translucent square turned to the best run's heading, with a denser band on
// its front edge — gold where the pace ghost is a plain blue square.
function drawPbGhost2D(s, ftx, fty) {
  const p = pbGhostPose();
  const colour = p && simColour('--sim-ghost-pb');
  if (!colour) return;
  const r = (p.rs / 24) * s;
  ctx.save();
  ctx.translate(ftx(p.x), fty(p.y));
  ctx.rotate(p.h * Math.PI / 180);
  ctx.fillStyle = colour;
  ctx.strokeStyle = colour;
  ctx.fillRect(-r, -r, r * 2, r * 2);
  ctx.fillRect(-r, -r, r * 2, r * 0.32);
  ctx.lineWidth = 1.5;
  ctx.strokeRect(-r, -r, r * 2, r * 2);
  ctx.restore();
}

// The stored best run for a level, decoded once when the attempt is prepared.
function loadPersonalBest(id) {
  if (typeof RTGhost === 'undefined' || typeof getTrace !== 'function') return null;
  const t = getTrace(id);
  const dec = t ? RTGhost.decode(t) : null;
  return dec ? { dec: dec, ms: t.ms, rs: t.rs, cp: t.cp.slice() } : null;
}

// A split at checkpoint `cp` against the best run: on the HUD chip, in the attempt panel,
// and for screen readers through a polite live region that speaks at most one split per
// SPLIT_ANNOUNCE_GAP_MS (a newer split replaces one still waiting).
function showSplit(cp, deltaMs) {
  const sp = RTGhost.split(deltaMs);
  lvl.split = { cp: cp, cls: sp.cls, text: sp.text };
  const chip = document.getElementById('hud-split');
  if (chip) {
    chip.textContent = 'CP ' + cp + ' ' + sp.text;
    chip.className = 'hud-chip split-chip split-' + sp.cls;
    chip.hidden = false;
  }
  renderPbRows();
  announceSplit('Checkpoint ' + cp + ': ' + sp.words + '.');
}

function announceSplit(text) {
  _splitSay.text = text;
  if (_splitSay.timer) return;
  const wait = Math.max(0, _splitSay.last + SPLIT_ANNOUNCE_GAP_MS - performance.now());
  _splitSay.timer = setTimeout(() => {
    _splitSay.timer = null;
    _splitSay.last = performance.now();
    const el = document.getElementById('split-live');
    if (el) el.textContent = _splitSay.text;
  }, wait);
}

function hideSplit() {
  lvl.split = null;
  const chip = document.getElementById('hud-split');
  if (chip) chip.hidden = true;
}

function togglePbGhost() {
  pbGhostOn = !pbGhostOn;
  renderLevelsSidebar();
}

// After a completed run: keep its trace when it is rated (default physics) and faster
// than the stored best. Returns what the result card says about it.
function savePersonalBest(run) {
  const prevMs = lvl.pb ? lvl.pb.ms : null;
  const out = { prevMs: prevMs, newBest: false, rated: false };
  if (!run.completed || typeof RTGhost === 'undefined' || !pbRecorder) return out;
  // rated as js/driver-rating.js isRated() reads it: flagged at record time and at the defaults
  out.rated = run.rated !== false && RT_LEVEL_TABLE.isDefaultPhysics(run.physics);
  if (!out.rated || (prevMs !== null && run.timeMs >= prevMs)) return out;
  const ncp = Math.max(0, lvl.nextCp - 1);
  const trace = RTGhost.toTrace(pbRecorder, run.timeMs, cfg.robotSz, lvl.cpTimes.slice(0, ncp), Date.now());
  out.newBest = recordTrace(lvl.id, trace);
  return out;
}

// ── Level Logic ───────────────────────────────────────────────────────────
// The definition the run drives: a LEVELS entry, the daily variant, or null for a drill.
function getLevelDef() {
  if (lvl.kind === 'daily') return lvl.def;
  if (lvl.kind === 'drill') return null;
  return LEVELS.find(l => l.id === lvl.id) || null;
}
function isLevelUnlocked(id) { return id === 1 || !!completedLevels[id - 1]; }

// What every run (level, daily challenge, drill) starts from: the robot on its start
// (facing startHdg, else north), the clock at zero, fresh per-run accumulators and the
// physics it is driven at, no card and no countdown showing.
function resetRun(kind, id, start, startHdg) {
  lvl.kind = kind; lvl.id = id;
  lvl.def = null; lvl.drill = null; lvl.pb = null;
  lvl.countdownVal = 3; lvl.elapsed = 0;
  lvl.nextCp = 1; lvl.cpCooldown = 0.4;
  lvl.accInside = 0; lvl.accFrames = 0; lvl.ghostT = 0;
  resetRobot();
  bot.x = start.x; bot.y = start.y;
  if (typeof startHdg === 'number') bot.hdg = startHdg;
  driverMetrics.pendingReactionTs = null;
  // Per-run diagnostics (sampled once the attempt starts) and the physics the run
  // was driven at: par times assume the defaults, so a run at other settings is
  // stored but not rated (js/level-table.js).
  lvl.style = newStyleAcc();
  lvl.physics = { maxSpd: cfg.maxSpd, turnRate: cfg.turnRate, accel: cfg.accel, braking: cfg.braking, inputDelay: cfg.inputDelay };
  hideSplit();
  hideCards();
  document.getElementById('countdown-overlay').classList.remove('visible');
  if (_cdTimeout) { clearTimeout(_cdTimeout); _cdTimeout = null; }
}

// A level starts in two steps. startLevel() (the level list, Next, Home's
// #level-N link) puts the robot on the start and shows the ready card: the goal
// and the controls for the input in use; nothing is timed until Begin attempt.
// startCountdown() (Retry, and Begin) goes straight to 3-2-1.
function prepareLevel(id) {
  if (!isLevelUnlocked(id)) return false;
  const def = LEVELS.find(l => l.id === id);
  if (!def) return false;
  resetRun('level', id, def.path[0]);
  prevRatingBeforeLevel = computeOverallRating();
  // The best run to race, and this run's trace from the start pose (the robot waits there).
  lvl.pb = loadPersonalBest(id);
  if (typeof RTGhost !== 'undefined') {
    if (!pbRecorder) pbRecorder = new RTGhost.Recorder();
    pbRecorder.reset();
    pbRecorder.sample(0, bot.x, bot.y, bot.hdg);
  }
  return true;
}

function startCountdown(id) {
  if (!prepareLevel(id)) return;
  runCountdown();
}

// The HUD's medal chip for this run: built once, then renderMedalHud() moves the
// highlight to the best medal still reachable as the clock runs.
function buildMedalHud(def) {
  const el = document.getElementById('hud-medals');
  if (!el) return;
  el.innerHTML = medalTargets(def).map(t =>
    `<span class="hm hm-${t.medal}"><i class="hm-dot" aria-hidden="true"></i><b class="hm-name">${t.label}</b>` +
    `${t.shownS.toFixed(t.medal === 'bronze' ? 0 : 1)}s<span class="hm-acc">${t.accuracy ? ' · ' + Math.round(t.accuracy * 100) + '%' : ''}</span></span>`).join('');
  el.hidden = false;
  lvl.medalIdx = -2;
  renderMedalHud(def);
}

function renderMedalHud(def) {
  const el = document.getElementById('hud-medals');
  if (!el || el.hidden) return;
  const targets = medalTargets(def);
  let idx = targets.findIndex(t => lvl.elapsed <= t.shownS);
  if (idx === lvl.medalIdx) return;
  lvl.medalIdx = idx;
  Array.prototype.forEach.call(el.children, (c, i) => {
    c.classList.toggle('on', i === idx);
    c.classList.toggle('gone', idx === -1 || i < idx);
  });
}

function runCountdown() {
  lvl.phase = 'countdown';
  const def = getLevelDef();
  if (def) buildMedalHud(def);
  else document.getElementById('hud-medals').hidden = true;      // drills score, they have no medals
  document.getElementById('level-hud').style.display = 'block';
  showCountdown(3);
  renderRunSidebar();
}

// The panel of the mode the run belongs to.
function renderRunSidebar() {
  if (lvl.kind === 'drill' || appMode === 'drills') { if (typeof renderDrillsSidebar === 'function') renderDrillsSidebar(); }
  else renderLevelsSidebar();
}

function startLevel(id) {
  if (!prepareLevel(id)) return;
  lvl.phase = 'ready';
  document.getElementById('level-hud').style.display = 'none';
  showReadyCard(getLevelDef());
  renderLevelsSidebar();
}

function beginAttempt() {
  if (!isRunMode() || lvl.phase !== 'ready') return;
  hideCards();
  runCountdown();
}

// The controls line follows the input the student is using: a connected gamepad,
// the on-screen sticks (html.rt-touch, js/teleop/touch.js), else the keyboard.
function readyControlsHTML(noun) {
  const cls = document.documentElement.classList;
  const rows = cls.contains('rt-gamepad')
    ? [['Left stick', 'drive and strafe'], ['Right stick', 'turn']]
    : cls.contains('rt-touch')
      ? [['Left stick', 'drive and strafe'], ['Right stick', 'turn left / right']]
      : [['W / S', 'forward / back'], ['A / D', 'strafe left / right'], ['← / →', 'turn left / right'], ['Esc', 'leave the ' + (noun || 'level')]];
  return rows.map(r => `<div class="ready-key"><b>${r[0]}</b><span>${r[1]}</span></div>`).join('');
}

// The medal row on the ready card: each medal's time and the accuracy it needs.
function readyMedalsHTML(def) {
  const icon = (window.RT_ICONS && window.RT_ICONS.medal) || '';
  return medalTargets(def).map(t =>
    `<div class="rm rm-${t.medal}" role="listitem"><span class="rm-icon" aria-hidden="true">${icon}</span>` +
    `<b class="rm-name">${t.label}</b><span class="rm-time">${t.medal === 'bronze' ? 'finish in ' + t.shownS.toFixed(0) : '≤ ' + t.shownS.toFixed(1)} s</span>` +
    `<span class="rm-acc">${t.accuracy ? Math.round(t.accuracy * 100) + '% on the line' : 'any line'}</span></div>`).join('');
}

function showReadyCard(def) {
  const cps = def.path.length - 1;
  const ch = def.daily;
  document.getElementById('ready-level').textContent = ch ? `Today's challenge · ${dailyDateLabel(ch.date)}` : `Level ${def.id} · ${def.tier}`;
  document.getElementById('ready-title').textContent = def.name;
  document.getElementById('ready-goal').textContent = (ch
    ? `Level ${def.id}, ${RTDaily.XF_WORDS[ch.xf]}, starting facing ${RTDaily.HDG_WORDS[ch.startHdg]}. `
    : '') +
    `Drive through ${cps} checkpoint${cps === 1 ? '' : 's'} in order within ${def.timeLimit}s and stay on the dotted line. ` +
    `The clock starts after the countdown.` + (ch ? ' Practice only: never rated, no stars.' : '');
  const medals = document.getElementById('ready-medals');
  medals.innerHTML = readyMedalsHTML(def);
  medals.hidden = false;
  const pb = document.getElementById('ready-pb');
  if (ch) {
    const day = getDaily(ch.date);
    pb.textContent = day && day.best ? `Today's best: ${(day.best.timeMs / 1000).toFixed(2)}s over ${day.attempts} attempt${day.attempts === 1 ? '' : 's'}.` : '';
  } else {
    pb.textContent = lvl.pb ? `Your best: ${(lvl.pb.ms / 1000).toFixed(2)}s. Its ghost drives with you.` : '';
  }
  pb.hidden = !pb.textContent;
  openReadyCard('level');
}

// The list buttons on the cards go back to the run's list: "Levels" or "Drills".
function setListButtons(label) {
  ['ready-list-btn', 'rc-list-btn', 'fail-list-btn'].forEach(id => {
    const el = document.querySelector('#' + id + ' .lb-text');
    if (el) el.textContent = label;
  });
}

// Show the ready card (its text already set) and put focus on Begin attempt.
function openReadyCard(noun) {
  document.getElementById('ready-controls').innerHTML = readyControlsHTML(noun);
  setListButtons(noun === 'drill' ? 'Drills' : 'Levels');
  const card = document.getElementById('ready-card');
  card.style.display = 'block';
  requestAnimationFrame(() => {
    card.classList.add('show');
    const begin = document.getElementById('ready-begin');
    if (begin && (!window.rtDialog || !rtDialog.isOpen())) begin.focus({ preventScroll: true });
  });
}

let _cdTimeout = null;
function showCountdown(n) {
  const el  = document.getElementById('countdown-overlay');
  const txt = document.getElementById('countdown-text');
  el.classList.add('visible');
  txt.className = '';
  txt.textContent = n > 0 ? String(n) : 'GO!';
  txt.classList.toggle('go', n === 0);
  void txt.offsetWidth;
  txt.classList.add('pop');
  if (_cdTimeout) clearTimeout(_cdTimeout);
  if (n > 0) {
    _cdTimeout = setTimeout(() => showCountdown(n - 1), 900);
  } else {
    _cdTimeout = setTimeout(() => {
      el.classList.remove('visible');
      lvl.phase = 'attempt';
      lvl.countdownTs = performance.now();
    }, 700);
  }
}

function updateLevel(dt) {
  if (!isRunMode()) return;
  if (lvl.phase !== 'attempt') return;
  if (lvl.kind === 'drill') { updateDrill(dt); return; }
  const def = getLevelDef();
  if (!def) return;

  lvl.elapsed += dt;
  lvl.ghostT = Math.min(1, lvl.elapsed / def.timeLimit);
  const tMs = lvl.elapsed * 1000;
  if (pbRecorder && lvl.kind === 'level') pbRecorder.sample(tMs, bot.x, bot.y, bot.hdg);

  const dist = distToPath(bot.x, bot.y, def.path);
  if (dist < LVL_ACC_TOL) lvl.accInside++;
  lvl.accFrames++;

  lvl.cpCooldown = Math.max(0, lvl.cpCooldown - dt);
  if (lvl.cpCooldown <= 0 && lvl.nextCp < def.path.length) {
    const cp = def.path[lvl.nextCp];
    const cpDist = Math.hypot(bot.x - cp.x, bot.y - cp.y);
    if (cpDist < LVL_CP_RADIUS) {
      if (driverMetrics.pendingReactionTs !== null) {
        recordReaction(performance.now() - driverMetrics.pendingReactionTs);
      }
      driverMetrics.pendingReactionTs = performance.now();
      const hitIdx = lvl.nextCp;
      lvl.nextCp++;
      lvl.cpCooldown = 0.3;
      lvl.cpTimes[hitIdx - 1] = Math.round(tMs);
      if (lvl.pb && lvl.pb.cp.length >= hitIdx) showSplit(hitIdx, tMs - lvl.pb.cp[hitIdx - 1]);
      if (lvl.nextCp >= def.path.length) {
        console.log(`[Level ${lvl.id}] Waypoint ${hitIdx} hit (dist: ${cpDist.toFixed(3)}ft). ALL WAYPOINTS COMPLETE → LEVEL PASSED`);
        finishLevel(true); return;
      }
      console.log(`[Level ${lvl.id}] Waypoint ${hitIdx} hit (dist: ${cpDist.toFixed(3)}ft). Next target: waypoint ${lvl.nextCp}`);
    }
  }

  if (lvl.elapsed >= def.timeLimit) finishLevel(false);
}

// The run record the rating reads (js/driver-rating.js). Built from this attempt's
// own accumulator, so the session totals never leak into it.
function buildRunRecord(success, avgAcc) {
  flushTurnTracker();
  const st = styleScores(lvl.style || newStyleAcc());
  const r0 = v => (v === null || v === undefined) ? null : Math.round(v);
  const physics = lvl.physics || { maxSpd: cfg.maxSpd, turnRate: cfg.turnRate, accel: cfg.accel, braking: cfg.braking, inputDelay: cfg.inputDelay };
  return {
    levelId: lvl.id,
    completed: !!success,
    timeMs: Math.round(lvl.elapsed * 1000),
    pathAccuracy: Math.round(avgAcc * 100),
    collisions: st.collisions,
    atSpeedFraction: Math.round(st.atSpeedFraction * 100) / 100,
    styleMetrics: {
      smoothness: r0(st.smoothness), stability: r0(st.stability), strafe: r0(st.strafe),
      turn: r0(st.turn), turnOvershootDeg: st.turnOvershootDeg === null ? null : Math.round(st.turnOvershootDeg * 10) / 10,
      recovery: r0(st.recovery), sufficient: st.sufficient
    },
    physics: physics,
    rated: RT_LEVEL_TABLE.isDefaultPhysics(physics)
  };
}

function finishLevel(success) {
  const def = getLevelDef();
  const avgAcc = lvl.accFrames > 0 ? lvl.accInside / lvl.accFrames : 0;
  const timeFrac = lvl.elapsed / def.timeLimit;
  const run = buildRunRecord(success, avgAcc);

  console.log(`[Level ${lvl.id}] Finished: ${success ? 'PASSED' : 'FAILED (time out)'}. Waypoints hit: ${Math.max(0, lvl.nextCp - 1)}/${def.path.length - 1}. Accuracy: ${Math.round(avgAcc * 100)}%. Time: ${lvl.elapsed.toFixed(1)}s / ${def.timeLimit}s. Collisions: ${run.collisions}`);

  // The daily challenge is practice: its own record (driver.daily), never recordLevelAttempt,
  // never stars, unlocks or a rating change.
  if (lvl.kind === 'daily') { finishDaily(success, avgAcc, run, def); return; }

  if (!success) {
    recordLevelAttempt(lvl.id, { success: false, run });
    lvl.phase = 'fail';
    showFailCard(def, avgAcc);
  } else {
    const starCount = starsFor(avgAcc, timeFrac);
    const stars = [starCount >= 1, starCount >= 2, starCount >= 3];

    const prev = completedLevels[lvl.id];
    if (!prev || starCount > prev.stars.filter(Boolean).length) {
      completedLevels[lvl.id] = { stars, time: lvl.elapsed, accuracy: avgAcc };
    }

    driverMetrics.pathAccuracyHistory.push(avgAcc);
    driverMetrics.levelsCompleted++;

    recordLevelAttempt(lvl.id, { success: true, stars: starCount, time: lvl.elapsed, accuracy: avgAcc, run });
    const pbInfo = savePersonalBest(run);

    lvl.phase = 'result';
    showResultCard(stars, avgAcc, lvl.elapsed, def, run, pbInfo);
  }
  lvl.style = null;

  document.getElementById('level-hud').style.display = 'none';
  renderLevelsSidebar();
}

function showResultCard(stars, acc, time, def, run, pbInfo) {
  const starCount = stars.filter(Boolean).length;
  const medals     = ['', 'bronze', 'silver', 'gold'];
  const medalLabel = ['', 'Bronze!', 'Silver!', 'Gold!'];

  const card = document.getElementById('result-card');
  card.className = medals[starCount];
  document.getElementById('rc-stars').hidden = false;
  setListButtons('Levels');
  // One medal icon; the card's bronze/silver/gold class colours it (css/teleop.css).
  document.getElementById('rc-medal').innerHTML = starCount && window.RT_ICONS ? window.RT_ICONS.medal : '';
  document.getElementById('rc-title').textContent = medalLabel[starCount];
  document.getElementById('rc-level').textContent = `Level ${def.id} — ${def.name}`;
  // Time vs par and this run's score (js/driver-rating.js). All numbers are ours.
  const tbl = RT_LEVEL_TABLE.get(def.id);
  const parS = tbl ? (tbl.parTimeMs / 1000).toFixed(1) : null;
  const runScore = (run && tbl) ? Math.round(RTDriverRating.runScore(run, tbl.parTimeMs)) : null;
  let statsHtml = `<b>${time.toFixed(1)}s</b> of ${def.timeLimit}s` + (parS ? ` (par ${parS}s)` : '') +
    ` &nbsp;|&nbsp; Accuracy <b>${Math.round(acc * 100)}%</b>`;
  if (runScore !== null) {
    statsHtml += `<br>Run score <b>${runScore}</b>`;
    if (run.collisions > 0) statsHtml += ` &nbsp;|&nbsp; Collisions <b>${run.collisions}</b>`;
    if (run.rated === false) statsHtml += `<br><span class="rc-unrated">Custom physics settings: stored, not rated</span>`;
  }
  if (pbInfo && pbInfo.rated) {
    const ms = Math.round(time * 1000);
    if (pbInfo.prevMs === null) statsHtml += `<br><span class="rc-pb">Personal best saved: its ghost races you next time</span>`;
    else {
      const sp = RTGhost.split(ms - pbInfo.prevMs);
      statsHtml += `<br>vs best run <span class="rc-split split-${sp.cls}">${sp.text}</span>` +
        (pbInfo.newBest ? ` &nbsp;<span class="rc-pb">New personal best</span>` : ` (best ${(pbInfo.prevMs / 1000).toFixed(2)}s)`);
    }
  }
  document.getElementById('rc-stats').innerHTML = statsHtml;

  ['rc-s1','rc-s2','rc-s3'].forEach((id, i) => {
    document.getElementById(id).className = 'rc-star' + (stars[i] ? ' lit' : '');
  });

  const newRating = computeOverallRating();
  const deltaEl = document.getElementById('rc-delta');
  if (prevRatingBeforeLevel !== null) {
    const delta = newRating - prevRatingBeforeLevel;
    if (delta > 0)
      deltaEl.innerHTML = `Rating: <span class="delta-up">&#9650; +${delta} pts</span> &rarr; ${gradeFromRating(newRating)} (${newRating})`;
    else if (delta < 0)
      deltaEl.innerHTML = `Rating: <span class="delta-dn">&#9660; ${delta} pts</span> &rarr; ${gradeFromRating(newRating)} (${newRating})`;
    else
      deltaEl.innerHTML = `Rating: ${gradeFromRating(newRating)} (${newRating}) &mdash; no change`;
  } else {
    deltaEl.textContent = '';
  }

  const nextId  = def.id + 1;
  const nextBtn = document.getElementById('rc-next-btn');
  nextBtn.style.display = LEVELS.some(l => l.id === nextId) ? '' : 'none';

  card.style.display = 'block';
  requestAnimationFrame(() => card.classList.add('show'));
}

function showFailCard(def, avgAcc) {
  setListButtons('Levels');
  const cpDone  = Math.max(0, lvl.nextCp - 1);
  const cpTotal = def.path.length - 1;
  document.getElementById('fail-level').textContent =
    `Level ${def.id} — ${def.name}  ·  ${cpDone}/${cpTotal} checkpoints  ·  ${Math.round((avgAcc||0)*100)}% acc`;
  const card = document.getElementById('fail-card');
  card.style.display = 'block';
  requestAnimationFrame(() => card.classList.add('show'));
}

function hideCards() {
  ['result-card','fail-card','ready-card'].forEach(id => {
    const el = document.getElementById(id);
    el.classList.remove('show');
    el.style.display = 'none';
  });
}

function retryLevel() {
  hideCards();
  if (lvl.kind === 'drill') { retryDrill(); return; }
  if (lvl.kind === 'daily') { prepareDaily(lvl.def.daily); runCountdown(); return; }   // the same day's variant
  if (lvl.id) startCountdown(lvl.id);
}
// Back to the list: nothing on the field, nothing timed.
function exitToSelect() {
  hideCards();
  const wasDrill = lvl.kind === 'drill';
  lvl.phase = 'select'; lvl.id = null; lvl.style = null;
  lvl.kind = 'level'; lvl.def = null; lvl.drill = null; lvl.pb = null;
  document.getElementById('level-hud').style.display = 'none';
  document.getElementById('countdown-overlay').classList.remove('visible');
  if (_cdTimeout) { clearTimeout(_cdTimeout); _cdTimeout = null; }
  renderLevelsSidebar();
  if ((wasDrill || appMode === 'drills') && typeof renderDrillsSidebar === 'function') renderDrillsSidebar();
}
function nextLevel() {
  const nextId = lvl.id + 1;
  hideCards();
  if (isLevelUnlocked(nextId)) startLevel(nextId); else exitToSelect();
}

function renderLevelsSidebar() {
  const ap  = document.getElementById('attempt-panel');
  const def = getLevelDef();
  if (lvl.phase !== 'select' && def) {
    ap.style.display = 'flex';
    document.getElementById('ap-name').textContent  = (def.daily ? 'Today · ' : '') + `Level ${def.id} — ${def.name}`;
    document.getElementById('ap-limit').textContent = def.timeLimit + 's';
    document.getElementById('ap-cp').textContent    = `${Math.max(0,lvl.nextCp-1)}/${def.path.length-1}`;
    const acc = lvl.accFrames > 0 ? Math.round(lvl.accInside / lvl.accFrames * 100) : 100;
    document.getElementById('ap-acc').textContent  = acc + '%';
    document.getElementById('ap-time').textContent = lvl.elapsed.toFixed(1) + 's';
    renderPbRows();
  } else {
    ap.style.display = 'none';
  }
  renderDailyCard();

  const container = document.getElementById('lvl-list');
  const tiers = [...new Set(LEVELS.map(l => l.tier))];
  let html = '';
  for (const tier of tiers) {
    html += `<div class="tier-header">${tier}</div>`;
    for (const ld of LEVELS.filter(l => l.tier === tier)) {
      const unlocked = isLevelUnlocked(ld.id);
      const comp = completedLevels[ld.id];
      const isActive = lvl.kind === 'level' && lvl.id === ld.id;
      const cls = ['lvl-card', !unlocked ? 'locked' : '', isActive ? 'active-lvl' : ''].filter(Boolean).join(' ');
      const stars = comp ? comp.stars : [false, false, false];
      const starsHtml = stars.map(s => `<span class="lvl-star${s?' lit':''}">&#9733;</span>`).join('');
      html += `<button type="button" class="${cls}"${unlocked ? ` onclick="startLevel(${ld.id})"` : ' disabled'} aria-label="Level ${ld.id}: ${ld.name}${comp ? `, ${stars.filter(Boolean).length} of 3 stars` : ''}${unlocked ? '' : ', locked'}">
        <span class="lvl-num" aria-hidden="true">${ld.id}</span>
        <span class="lvl-info" aria-hidden="true">
          <span class="lvl-name">${ld.name}</span>
          <span class="lvl-meta">${ld.timeLimit}s limit &middot; ${ld.path.length-1} CP</span>
          ${comp ? `<span class="lvl-stars">${starsHtml}</span>` : ''}
        </span>
        ${unlocked ? '' : '<span class="lvl-lock-icon" aria-hidden="true">' + ((window.RT_ICONS && window.RT_ICONS.lock) || '') + '</span>'}
      </button>`;
    }
  }
  container.innerHTML = html;
}

// ── The daily challenge (js/teleop/daily.js) ──────────────────────────────
// Today's level, transform and start heading, drawn from the local date. A daily run is
// a level run with lvl.kind === 'daily' and lvl.def the variant; its result goes to
// driver.daily only (persist.js recordDailyResult).
function todaysChallenge() {
  return RTDaily.challenge(RTDaily.todayKey(), LEVELS, COLLISION_ZONES, { tol: LVL_ACC_TOL, reach: LVL_CP_RADIUS + 0.5 });
}
function dailyDef(ch) {
  return { id: ch.levelId, tier: ch.tier, name: ch.name, timeLimit: ch.timeLimit, path: ch.path, overlayKey: 'daily:' + ch.date + ':' + ch.xf, daily: ch };
}
function dailyDateLabel(key) {
  return RTDaily.keyDate(key).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
}
function prepareDaily(ch) {
  const def = dailyDef(ch);
  resetRun('daily', ch.levelId, def.path[0], ch.startHdg);
  lvl.def = def;
}
function startDaily() {
  if (typeof RTDaily === 'undefined') return;
  prepareDaily(todaysChallenge());
  lvl.phase = 'ready';
  document.getElementById('level-hud').style.display = 'none';
  showReadyCard(lvl.def);
  renderLevelsSidebar();
}

function finishDaily(success, avgAcc, run, def) {
  const ch = def.daily;
  const before = getDaily(ch.date);
  const prevBest = before && before.best ? before.best : null;
  const day = recordDailyResult(ch, { completed: success, timeMs: run.timeMs, pathAccuracy: run.pathAccuracy, collisions: run.collisions });
  lvl.style = null;
  document.getElementById('level-hud').style.display = 'none';
  if (!success) { lvl.phase = 'fail'; showFailCard(def, avgAcc); }
  else { lvl.phase = 'result'; showDailyResult(def, run, avgAcc, prevBest, day); }
  renderLevelsSidebar();
}

function showDailyResult(def, run, acc, prevBest, day) {
  const starCount = starsFor(acc, lvl.elapsed / def.timeLimit);
  const medals = ['', 'bronze', 'silver', 'gold'], label = ['', 'Bronze!', 'Silver!', 'Gold!'];
  const card = document.getElementById('result-card');
  card.className = medals[starCount];
  document.getElementById('rc-medal').innerHTML = window.RT_ICONS ? window.RT_ICONS.medal : '';
  document.getElementById('rc-title').textContent = label[starCount];
  document.getElementById('rc-level').textContent = `Today's challenge — Level ${def.id} ${def.name}, ${RTDaily.XF_WORDS[def.daily.xf]}`;
  document.getElementById('rc-stars').hidden = true;
  let html = `<b>${lvl.elapsed.toFixed(1)}s</b> of ${def.timeLimit}s &nbsp;|&nbsp; Accuracy <b>${Math.round(acc * 100)}%</b>`;
  if (run.collisions > 0) html += ` &nbsp;|&nbsp; Collisions <b>${run.collisions}</b>`;
  if (day && day.best) {
    const improved = !prevBest || day.best.timeMs !== prevBest.timeMs || day.best.pathAccuracy !== prevBest.pathAccuracy;
    html += `<br>Today's best <b>${(day.best.timeMs / 1000).toFixed(2)}s</b> · ${day.attempts} attempt${day.attempts === 1 ? '' : 's'}` +
      (improved && prevBest ? ` &nbsp;<span class="rc-pb">New best today</span>` : '');
  }
  document.getElementById('rc-stats').innerHTML = html;
  document.getElementById('rc-delta').textContent = 'Daily challenge: practice only, never rated. A new one tomorrow.';
  setListButtons('Levels');
  document.getElementById('rc-next-btn').style.display = 'none';
  card.style.display = 'block';
  requestAnimationFrame(() => card.classList.add('show'));
}

// The "Today's challenge" card at the top of the Levels panel.
function renderDailyCard() {
  const el = document.getElementById('daily-card');
  if (!el || typeof RTDaily === 'undefined') return;
  const ch = todaysChallenge();
  el.setAttribute('data-date', ch.date);
  document.getElementById('daily-date').textContent = dailyDateLabel(ch.date);
  document.getElementById('daily-what').textContent = RTDaily.describe(ch);
  const day = getDaily(ch.date);
  document.getElementById('daily-best').textContent = !day ? 'Not played yet today.'
    : day.best ? `Today's best ${(day.best.timeMs / 1000).toFixed(2)}s · ${day.best.pathAccuracy}% on the line · ${day.attempts} attempt${day.attempts === 1 ? '' : 's'}`
      : `${day.attempts} attempt${day.attempts === 1 ? '' : 's'}, not finished yet.`;
  el.classList.toggle('active-daily', lvl.kind === 'daily' && lvl.phase !== 'select');
}

// The attempt panel's best-run row, latest split and ghost toggle (only with a best run).
function renderPbRows() {
  const has = !!lvl.pb;
  const show = (id, on) => { const el = document.getElementById(id); if (el) el.hidden = !on; };
  show('ap-best-row', has);
  show('ap-split-row', has);
  show('ghost-toggle', has);
  if (!has) return;
  document.getElementById('ap-best').textContent = (lvl.pb.ms / 1000).toFixed(2) + 's';
  const sv = document.getElementById('ap-split');
  sv.textContent = lvl.split ? 'CP ' + lvl.split.cp + ' ' + lvl.split.text : '—';
  sv.className = 'ap-val' + (lvl.split ? ' ap-split-' + lvl.split.cls : '');
  const btn = document.getElementById('ghost-toggle');
  btn.setAttribute('aria-pressed', String(pbGhostOn));
  btn.querySelector('.gt-state').textContent = pbGhostOn ? 'On' : 'Off';
}

function renderLevelsHud() {
  if (!isRunMode() || lvl.phase !== 'attempt') return;
  if (lvl.kind === 'drill') { renderDrillHud(); return; }
  const def = getLevelDef();
  const timeLeft = def ? def.timeLimit - lvl.elapsed : 0;
  document.getElementById('hud-timer').textContent =
    (timeLeft < 10 ? timeLeft.toFixed(1) : Math.ceil(timeLeft)) + 's';
  document.getElementById('hud-cp').textContent =
    `${Math.max(0, lvl.nextCp - 1)}/${def ? def.path.length - 1 : 0}`;
  const acc = lvl.accFrames > 0 ? Math.round(lvl.accInside / lvl.accFrames * 100) : 100;
  document.getElementById('hud-acc').textContent = acc + '%';
  if (def) renderMedalHud(def);
  if (def) {
    document.getElementById('ap-time').textContent = lvl.elapsed.toFixed(1) + 's';
    document.getElementById('ap-cp').textContent   = `${Math.max(0, lvl.nextCp - 1)}/${def.path.length - 1}`;
    document.getElementById('ap-acc').textContent  = acc + '%';
  }
}
