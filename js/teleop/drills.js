// ── R-Tracker TeleOp — Drills ─────────────────────────────────────────────
// Three short exercises in the Drills tab, beside Free Drive and Levels:
//   precision park — stop fully inside a box at a set heading; the box shrinks each round
//   heading hold   — strafe down a lane holding the heading within ±5°, turn, strafe on
//   reaction       — targets one at a time in a seeded order; reaction is read off the
//                    RAW input (drive.js pushes it into inputBuffer before the 80 ms latency)
// A drill uses the level machinery's phases (lvl: ready card → countdown with the robot
// frozen → attempt → result) with lvl.kind === 'drill' and keeps its own state in
// lvl.drill. Results go to driver.drills (js/teleop/persist.js recordDrillResult) and
// never to driver.runs, driver.levels, stars, unlocks or the rating.
//
// The scorers and the geometry are pure (tests/drills.test.js runs them in a Node vm);
// the rest of the file draws and runs a drill. TeleOp only.

// Feet from the field centre, +y north, headings clockwise from north (as levels.js).
// Every start, box, lane and target is checked against COLLISION_ZONES and the walls
// by tests/drills.test.js.
const DRILLS = {
  'precision-park': {
    id: 'precision-park', type: 'park', name: 'Precision park', icon: 'square',
    blurb: 'Stop fully inside the box, facing the arrow. The box shrinks each round.',
    start: { x: -3.5, y: -4.5, h: 0 },
    // box side = robot side + margin (ft); h = the heading to park at
    rounds: [{ x: -3.5, y: 3.5, h: 0, margin: 1 }, { x: 3.5, y: 3.5, h: 90, margin: 8 / 12 }, { x: 3, y: -3.5, h: 180, margin: 4 / 12 }],
    roundLimit: 12,      // s per round
    settleMs: 500,       // stopped inside the box this long = parked
    stopSpeed: 0.25,     // ft/s
    stopSpin: 8,         // °/s
  },
  'heading-hold': {
    id: 'heading-hold', type: 'heading', name: 'Heading hold', icon: 'arrowRight',
    blurb: 'Strafe down the lane holding your heading within ±5°, turn at the corner, strafe up the next.',
    start: { x: -4.25, y: -4.25, h: 0 },
    legs: [{ x1: -4.25, y1: -4.25, x2: 4, y2: -4.25, h: 0 }, { x1: 4, y1: -4.25, x2: 4, y2: 4.25, h: 90 }],
    tolDeg: 5, laneHalf: 0.5, timeLimit: 25,
    minSpeed: 0.5,       // ft/s: standing still (turning at the corner) is not scored
    endSlack: 0.25,      // a lane is done when the robot crosses its end line, less this
  },
  'reaction': {
    id: 'reaction', type: 'reaction', name: 'Reaction', icon: 'zap',
    blurb: 'Targets appear one at a time: get to each one as fast as you can.',
    start: { x: 0, y: -4.25, h: 0 },
    spots: [{ x: -4.25, y: -4.25 }, { x: -4.25, y: 0 }, { x: -4.25, y: 4.25 }, { x: 0, y: 4.25 }, { x: 4.25, y: 4.25 }, { x: 4.25, y: 0 }, { x: 4.25, y: -4.25 }, { x: -3.25, y: -1 }],
    count: 6, reach: 0.5, timeLimit: 40,
    reactMin: 0.3,       // a raw input this strong…
    reactCos: 0.5,       // …within 60° of the target is the reaction
    refSpeed: 6.5,       // ft/s and…
    refOverheadMs: 600,  // …ms (reaction, latency, spin-up): the reference time to a target
    slackMs: 3000,       // a target scores 100 at the reference time, 0 this much later
  },
};
const DRILL_ORDER = ['precision-park', 'heading-hold', 'reaction'];
// The HIVE's side frames grown by a robot half-width and a little air: shortest routes go
// round them or between them, under the HIVE.
const DRILL_HIVE_MARGIN = 0.1;

// ── Pure helpers (unit-tested) ─────────────────────────────────────────────
function drillWrap180(a) { return ((a + 180) % 360 + 360) % 360 - 180; }

// The order the reaction targets appear in: a seeded shuffle of the spots, first `count`
// (mulberry32 from js/teleop/daily.js, so a run with the same seed draws the same order).
function reactionOrder(seed, def) {
  const rng = RTDaily.mulberry32(seed);
  const idx = def.spots.map((_, i) => i);
  for (let i = idx.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const t = idx[i]; idx[i] = idx[j]; idx[j] = t;
  }
  return idx.slice(0, def.count);
}

// True when a square robot (side `side` ft, turned `hdg` degrees) centred at (x, y) lies
// wholly inside the axis-aligned box { x, y, side }.
function parkInside(x, y, hdg, side, box) {
  const h = hdg * Math.PI / 180;
  const ext = side / 2 * (Math.abs(Math.cos(h)) + Math.abs(Math.sin(h)));
  return Math.abs(x - box.x) + ext <= box.side / 2 + 1e-9 && Math.abs(y - box.y) + ext <= box.side / 2 + 1e-9;
}

// The direction the driver is asking for, in the field frame, from a RAW input sample
// (drive.js step 1: field-centric mecanum moves along the stick; robot-centric and tank
// turn it by the heading; tank cannot strafe).
function rawFieldDir(lx, ly, hdgDeg, mode, train) {
  const fwd = -ly, str = train === 'tank' ? 0 : lx;
  if (train !== 'tank' && mode === 'field') return { x: str, y: fwd };
  const h = hdgDeg * Math.PI / 180, s = Math.sin(h), c = Math.cos(h);
  return { x: fwd * s + str * c, y: fwd * c - str * s };
}

// The HIVE's two side frames (its solids north and south of the centre) as boxes grown by
// half a robot and a margin. The way between them is open.
function hiveBoxes(zones, halfRobot) {
  const z = zones.find(q => /HIVE/.test(q.name)) || zones[0];
  const g = halfRobot + DRILL_HIVE_MARGIN;
  return [1, -1].map(side => {
    const own = (z.solids || [z]).filter(b => b.y * side > 0 || !z.solids);
    return {
      x0: Math.min(...own.map(b => b.x - b.w / 2)) - g, x1: Math.max(...own.map(b => b.x + b.w / 2)) + g,
      y0: Math.min(...own.map(b => b.y - b.h / 2)) - g, y1: Math.max(...own.map(b => b.y + b.h / 2)) + g
    };
  });
}

// True when the segment a→b passes through the box's interior (touching its edge is fine).
function segHitsBox(a, b, bx) {
  const e = 1e-7;
  const dx = b.x - a.x, dy = b.y - a.y;
  const p = [-dx, dx, -dy, dy];
  const q = [a.x - (bx.x0 + e), (bx.x1 - e) - a.x, a.y - (bx.y0 + e), (bx.y1 - e) - a.y];
  let t0 = 0, t1 = 1;
  for (let i = 0; i < 4; i++) {
    if (p[i] === 0) { if (q[i] < 0) return false; continue; }
    const r = q[i] / p[i];
    if (p[i] < 0) { if (r > t1) return false; if (r > t0) t0 = r; }
    else { if (r < t0) return false; if (r < t1) t1 = r; }
  }
  return t1 - t0 > 1e-9;
}

// The shortest route from a to b that keeps out of the boxes: straight, or by way of their
// corners (Dijkstra over the few points that see each other). Returns the points (a … b).
function routeAround(a, b, boxes) {
  const clear = (p, q) => !boxes.some(bx => segHitsBox(p, q, bx));
  if (clear(a, b)) return [a, b];
  const pts = [a, b];
  for (const bx of boxes) pts.push({ x: bx.x0, y: bx.y0 }, { x: bx.x1, y: bx.y0 }, { x: bx.x1, y: bx.y1 }, { x: bx.x0, y: bx.y1 });
  const dist = pts.map((_, i) => i ? Infinity : 0), from = [], done = [];
  for (;;) {
    let u = -1;
    pts.forEach((_, i) => { if (!done[i] && dist[i] < Infinity && (u < 0 || dist[i] < dist[u])) u = i; });
    if (u < 0) return [a, b];   // a start inside a grown box: straight is the honest estimate
    if (u === 1) break;
    done[u] = true;
    pts.forEach((p, i) => {
      const d = dist[u] + Math.hypot(p.x - pts[u].x, p.y - pts[u].y);
      if (!done[i] && d < dist[i] && clear(pts[u], p)) { dist[i] = d; from[i] = u; }
    });
  }
  const route = [];
  for (let i = 1; i !== undefined; i = from[i]) route.unshift(pts[i]);
  return route;
}
function routeLength(r) { let n = 0; for (let i = 1; i < r.length; i++) n += Math.hypot(r[i].x - r[i - 1].x, r[i].y - r[i - 1].y); return n; }

// The time a quick driver needs to reach a reaction target from `from`: the overhead
// (reaction, input latency, spin-up) plus the route round or under the HIVE at full speed.
function refReachMs(from, spot, def, boxes) {
  const d = Math.max(0, routeLength(routeAround(from, spot, boxes)) - def.reach);
  return Math.round(def.refOverheadMs + 1000 * d / def.refSpeed);
}

const clamp01 = v => Math.max(0, Math.min(1, v));
const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
const round1 = v => v === null ? null : Math.round(v * 10) / 10;

// Precision park. rounds: [{ parked, posErrIn, hdgErrDeg, timeMs }] (missing rounds score 0).
// A parked round: 40% centring (0 at 6 in off), 30% heading (0 at 20° off), 30% time
// (full at 2 s, 0 at the round limit).
function scorePark(rounds, def) {
  const per = def.rounds.map((_, i) => {
    const r = rounds[i];
    if (!r || !r.parked) return 0;
    const pos = clamp01(1 - r.posErrIn / 6), hdg = clamp01(1 - r.hdgErrDeg / 20);
    const time = clamp01(1 - (r.timeMs / 1000 - 2) / (def.roundLimit - 2));
    return 100 * (0.4 * pos + 0.3 * hdg + 0.3 * time);
  });
  const parked = rounds.filter(r => r && r.parked);
  return {
    score: Math.round(mean(per)),
    roundScores: per.map(Math.round),
    metrics: {
      rounds: parked.length, of: def.rounds.length,
      posErrIn: round1(mean(parked.map(r => r.posErrIn))),
      hdgErrDeg: round1(mean(parked.map(r => r.hdgErrDeg))),
      timeMs: Math.round(rounds.reduce((n, r) => n + (r ? r.timeMs : 0), 0))
    }
  };
}

// Heading hold. acc: { movingMs, inTolMs, devSum (ft·ms while moving), progress 0..1,
// completed, timeMs }. 70% the share of moving time within ±tolDeg, 30% the lane (0 at
// 6 in off the line on average); an unfinished run is scaled by how far it got.
function scoreHeading(acc, def) {
  const inTol = acc.movingMs > 0 ? acc.inTolMs / acc.movingMs : 0;
  const devIn = acc.movingMs > 0 ? 12 * acc.devSum / acc.movingMs : null;
  const lane = devIn === null ? 0 : clamp01(1 - devIn / (def.laneHalf * 12));
  const base = 100 * (0.7 * inTol + 0.3 * lane);
  return {
    score: Math.round(base * (acc.completed ? 1 : clamp01(acc.progress))),
    metrics: { inTolPct: Math.round(inTol * 100), laneDevIn: round1(devIn), progressPct: Math.round(clamp01(acc.progress) * 100), completed: !!acc.completed, timeMs: Math.round(acc.timeMs) }
  };
}

// Reaction. targets: [{ reachMs, reactMs | null, refMs }] for the targets reached; each
// scores 100 at or under its reference time, 0 at slackMs over; unreached ones score 0.
function scoreReaction(targets, def, seed) {
  const per = targets.map(t => 100 * clamp01(1 - (t.reachMs - t.refMs) / def.slackMs));
  const reacts = targets.map(t => t.reactMs).filter(v => typeof v === 'number');
  const sum = per.reduce((x, y) => x + y, 0);
  const reach = mean(targets.map(t => t.reachMs));
  const react = mean(reacts);
  return {
    score: Math.round(sum / def.count),
    metrics: { seed: seed, reached: targets.length, targets: def.count, reachMs: reach === null ? null : Math.round(reach), reactMs: react === null ? null : Math.round(react) }
  };
}

// ── Running a drill ────────────────────────────────────────────────────────
// The seed the next reaction run draws its order from (shown and editable in the panel;
// Retry repeats the seed of the run it retries).
let drillSeed = 1 + Math.floor(Math.random() * 9999);

function drillDef(id) { return Object.prototype.hasOwnProperty.call(DRILLS, id) ? DRILLS[id] : null; }

function newDrillRun(def, seed) {
  if (def.type === 'park') return { round: 0, roundStart: 0, held: 0, inside: false, rounds: [] };
  if (def.type === 'heading') return { leg: 0, along: 0, movingMs: 0, inTolMs: 0, devSum: 0, inTol: true };
  return { seed: seed, order: reactionOrder(seed, def), i: 0, shownAt: 0, refMs: 0, reactAt: -1, lastReactMs: null, started: false, targets: [] };
}

function prepareDrill(id, seed) {
  const def = drillDef(id);
  if (!def) return false;
  resetRun('drill', id, def.start, def.start.h);
  lvl.drill = newDrillRun(def, seed === undefined ? drillSeed : seed);
  return true;
}

function startDrill(id) {
  if (!prepareDrill(id)) return;
  lvl.phase = 'ready';
  document.getElementById('level-hud').style.display = 'none';
  showDrillReadyCard(drillDef(id));
  renderDrillsSidebar();
}

function retryDrill() {
  const seed = lvl.drill && lvl.drill.seed;
  if (prepareDrill(lvl.id, seed)) runCountdown();
}

function drillGoal(def, d) {
  if (def.type === 'park') {
    const m = def.rounds.map(r => Math.round(r.margin * 12));
    return `Drive into the gold box and stop fully inside it, facing the arrow; hold still for half a second to park. ` +
      `${def.rounds.length} rounds of ${def.roundLimit} s; the box leaves ${m[0]} in to spare, then ${m.slice(1).join(', then ')}.`;
  }
  if (def.type === 'heading') {
    return `Strafe along the lane keeping your heading within ±${def.tolDeg}° of north, turn to face east at the corner, ` +
      `then strafe up the second lane. Scored on the share of moving time in tolerance and how close you stay to the line. ${def.timeLimit} s.`;
  }
  return `${def.count} targets appear one at a time: drive to each as soon as it shows. Seed ${d.seed} — the same seed gives the same order. ` +
    `Reaction is read from your stick or keys, before the robot's ${cfg.inputDelay} ms delay.`;
}

function showDrillReadyCard(def) {
  document.getElementById('ready-level').textContent = 'Drill · practice, never rated';
  document.getElementById('ready-title').textContent = def.name;
  document.getElementById('ready-goal').textContent = drillGoal(def, lvl.drill);
  document.getElementById('ready-medals').hidden = true;
  const best = drillBest(def.id);
  const pb = document.getElementById('ready-pb');
  pb.textContent = best === null ? '' : `Your best: ${best} / 100.`;
  pb.hidden = best === null;
  openReadyCard('drill');
}

// Per frame during the attempt (updateLevel hands drills here).
function updateDrill(dt) {
  const def = drillDef(lvl.id), d = lvl.drill;
  if (!def || !d) return;
  lvl.elapsed += dt;
  if (def.type === 'park') updatePark(def, d, dt);
  else if (def.type === 'heading') updateHeading(def, d, dt);
  else updateReaction(def, d);
}

function parkBox(def, d) {
  const r = def.rounds[Math.min(d.round, def.rounds.length - 1)];
  return { x: r.x, y: r.y, h: r.h, side: cfg.robotSz / 12 + r.margin };
}

function updatePark(def, d, dt) {
  const box = parkBox(def, d);
  const t = lvl.elapsed - d.roundStart;
  d.inside = parkInside(bot.x, bot.y, bot.hdg, cfg.robotSz / 12, box);
  const stopped = Math.hypot(bot.actualVx, bot.actualVy) < def.stopSpeed && Math.abs(bot.actualOmega) < def.stopSpin;
  d.held = d.inside && stopped ? d.held + dt * 1000 : 0;
  if (d.held >= def.settleMs) {
    endParkRound(def, d, { parked: true, posErrIn: Math.hypot(bot.x - box.x, bot.y - box.y) * 12, hdgErrDeg: Math.abs(drillWrap180(bot.hdg - box.h)), timeMs: t * 1000 });
  } else if (t >= def.roundLimit) {
    endParkRound(def, d, { parked: false, posErrIn: null, hdgErrDeg: null, timeMs: def.roundLimit * 1000 });
  }
}

function endParkRound(def, d, result) {
  d.rounds.push(result);
  d.round++;
  d.roundStart = lvl.elapsed;
  d.held = 0;
  if (d.round >= def.rounds.length) finishDrill(true);
  else renderDrillsSidebar();
}

function updateHeading(def, d, dt) {
  const leg = def.legs[d.leg];
  const lx = leg.x2 - leg.x1, ly = leg.y2 - leg.y1, len = Math.hypot(lx, ly);
  const ux = lx / len, uy = ly / len, rx = bot.x - leg.x1, ry = bot.y - leg.y1;
  d.along = rx * ux + ry * uy;
  const dev = Math.abs(rx * uy - ry * ux);
  d.inTol = Math.abs(drillWrap180(bot.hdg - leg.h)) <= def.tolDeg;
  if (Math.hypot(bot.actualVx, bot.actualVy) >= def.minSpeed) {
    const ms = dt * 1000;
    d.movingMs += ms;
    if (d.inTol) d.inTolMs += ms;
    d.devSum += Math.min(dev, 1) * ms;      // one long excursion counts as a foot off, no more
  }
  if (d.along >= len - def.endSlack) {
    d.leg++;
    d.along = 0;
    if (d.leg >= def.legs.length) { finishDrill(true); return; }
    renderDrillsSidebar();
  } else if (lvl.elapsed >= def.timeLimit) finishDrill(false);
}

function headingProgress(def, d) {
  const lens = def.legs.map(l => Math.hypot(l.x2 - l.x1, l.y2 - l.y1));
  const total = lens.reduce((x, y) => x + y, 0);
  let done = 0;
  for (let i = 0; i < Math.min(d.leg, lens.length); i++) done += lens[i];
  if (d.leg < lens.length) done += Math.max(0, Math.min(lens[d.leg], d.along));
  return done / total;
}

function spawnReactionTarget(def, d) {
  d.shownAt = lvl.elapsed;
  d.reactAt = -1;
  d.refMs = refReachMs({ x: bot.x, y: bot.y }, def.spots[d.order[d.i]], def, hiveBoxes(COLLISION_ZONES, cfg.robotSz / 24));
}

function updateReaction(def, d) {
  if (!d.started) { d.started = true; spawnReactionTarget(def, d); }
  const spot = def.spots[d.order[d.i]];
  const tx = spot.x - bot.x, ty = spot.y - bot.y, dist = Math.hypot(tx, ty);
  // The reaction: the first RAW input (this frame's, before the latency buffer delays it)
  // that asks for motion toward the target.
  if (d.reactAt < 0 && inputBuffer.length && dist > 0) {
    const raw = inputBuffer[inputBuffer.length - 1];
    const v = rawFieldDir(raw.lx, raw.ly, bot.hdg, driveMode, drivetrain);
    const m = Math.hypot(v.x, v.y);
    if (m >= def.reactMin && (v.x * tx + v.y * ty) / (m * dist) >= def.reactCos) d.reactAt = lvl.elapsed;
  }
  if (dist <= def.reach) {
    const reactMs = d.reactAt >= 0 ? Math.round((d.reactAt - d.shownAt) * 1000) : null;
    d.targets.push({ reachMs: Math.round((lvl.elapsed - d.shownAt) * 1000), reactMs: reactMs, refMs: d.refMs });
    d.lastReactMs = reactMs;
    d.i++;
    if (d.i >= def.count) { finishDrill(true); return; }
    spawnReactionTarget(def, d);
    renderDrillsSidebar();
  } else if (lvl.elapsed >= def.timeLimit) finishDrill(false);
}

// { score, metrics } for the drill as it stands.
function drillResult(def, d, completed) {
  if (def.type === 'park') return scorePark(d.rounds, def);
  if (def.type === 'heading') {
    return scoreHeading({ movingMs: d.movingMs, inTolMs: d.inTolMs, devSum: d.devSum, progress: headingProgress(def, d), completed: completed, timeMs: lvl.elapsed * 1000 }, def);
  }
  return scoreReaction(d.targets, def, d.seed);
}

function finishDrill(completed) {
  const def = drillDef(lvl.id), d = lvl.drill;
  const res = drillResult(def, d, completed);
  res.metrics.collisions = lvl.style ? lvl.style.collisions : 0;
  res.metrics.defaultPhysics = RT_LEVEL_TABLE.isDefaultPhysics(lvl.physics);
  const prevBest = drillBest(def.id);
  recordDrillResult(def.id, res.score, res.metrics);       // driver.drills only (persist.js)
  lvl.phase = 'result';
  lvl.style = null;
  document.getElementById('level-hud').style.display = 'none';
  showDrillResult(def, res, prevBest);
  renderDrillsSidebar();
}

function drillStatsHTML(def, m) {
  const s = ms => (ms / 1000).toFixed(1) + 's';
  let html;
  if (def.type === 'park') {
    html = `Parked <b>${m.rounds}/${m.of}</b>` + (m.rounds ? ` &nbsp;|&nbsp; Off centre <b>${m.posErrIn} in</b> &nbsp;|&nbsp; Heading off <b>${m.hdgErrDeg}°</b>` : '') +
      `<br>Time <b>${s(m.timeMs)}</b>`;
  } else if (def.type === 'heading') {
    html = `Heading within ±${def.tolDeg}° <b>${m.inTolPct}%</b> of the time &nbsp;|&nbsp; Off the line <b>${m.laneDevIn === null ? '—' : m.laneDevIn + ' in'}</b>` +
      `<br>${m.completed ? 'Time <b>' + s(m.timeMs) + '</b>' : 'Time ran out at <b>' + m.progressPct + '%</b> of the course'}`;
  } else {
    html = `Reached <b>${m.reached}/${m.targets}</b>` + (m.reachMs === null ? '' : ` &nbsp;|&nbsp; <b>${s(m.reachMs)}</b> a target`) +
      (m.reactMs === null ? '' : ` &nbsp;|&nbsp; Reaction <b>${m.reactMs} ms</b>`) +
      `<br>Seed <b>${m.seed}</b>: Retry repeats the same order`;
  }
  if (m.collisions > 0) html += ` &nbsp;|&nbsp; Collisions <b>${m.collisions}</b>`;
  if (!m.defaultPhysics) html += `<br><span class="rc-unrated">Custom physics settings: kept, not counted for your best</span>`;
  return html;
}

function showDrillResult(def, res, prevBest) {
  const card = document.getElementById('result-card');
  card.className = 'drill';
  document.getElementById('rc-medal').innerHTML = (window.RT_ICONS && window.RT_ICONS[def.icon]) || '';
  document.getElementById('rc-title').textContent = 'Score ' + res.score;
  document.getElementById('rc-level').textContent = def.name + ' · drill';
  document.getElementById('rc-stars').hidden = true;
  let best = '';
  if (res.metrics.defaultPhysics) {
    best = prevBest === null ? `<br><span class="rc-pb">First result: this is your best to beat</span>`
      : res.score > prevBest ? `<br><span class="rc-pb">New personal best</span> (was ${prevBest})` : `<br>Your best: <b>${prevBest}</b>`;
  }
  document.getElementById('rc-stats').innerHTML = drillStatsHTML(def, res.metrics) + best;
  document.getElementById('rc-delta').textContent = 'Practice: drills never change your rating, stars or unlocks.';
  setListButtons('Drills');
  document.getElementById('rc-next-btn').style.display = 'none';
  card.style.display = 'block';
  requestAnimationFrame(() => card.classList.add('show'));
}

// ── HUD, panel, field drawing ──────────────────────────────────────────────
function renderDrillHud() {
  const def = drillDef(lvl.id), d = lvl.drill;
  if (!def || !d) return;
  const left = (def.type === 'park' ? def.roundLimit - (lvl.elapsed - d.roundStart) : def.timeLimit - lvl.elapsed);
  document.getElementById('hud-timer').textContent = (left < 10 ? Math.max(0, left).toFixed(1) : Math.ceil(left)) + 's';
  let prog, info;
  if (def.type === 'park') {
    prog = `Round ${Math.min(d.round + 1, def.rounds.length)}/${def.rounds.length}`;
    info = d.held > 0 ? 'Hold…' : d.inside ? 'Inside' : 'Outside';
  } else if (def.type === 'heading') {
    prog = `Lane ${Math.min(d.leg + 1, def.legs.length)}/${def.legs.length}`;
    info = `±${def.tolDeg}° ` + (d.movingMs > 0 ? Math.round(100 * d.inTolMs / d.movingMs) + '%' : '—');
  } else {
    prog = `Target ${Math.min(d.i + 1, def.count)}/${def.count}`;
    info = d.lastReactMs === null ? 'React —' : 'React ' + (d.lastReactMs / 1000).toFixed(2) + 's';
  }
  document.getElementById('hud-cp').textContent = prog;
  document.getElementById('hud-acc').textContent = info;
}

function renderDrillsSidebar() {
  const panel = document.getElementById('drills-sidebar');
  if (!panel) return;
  const active = lvl.kind === 'drill' && lvl.phase !== 'select' ? drillDef(lvl.id) : null;
  const ap = document.getElementById('drill-attempt');
  ap.hidden = !active;
  if (active) {
    const d = lvl.drill;
    document.getElementById('dp-name').textContent = active.name;
    document.getElementById('dp-progress').textContent = active.type === 'park' ? `Round ${Math.min(d.round + 1, active.rounds.length)} of ${active.rounds.length}`
      : active.type === 'heading' ? `Lane ${Math.min(d.leg + 1, active.legs.length)} of ${active.legs.length}` : `Target ${Math.min(d.i + 1, active.count)} of ${active.count} · seed ${d.seed}`;
    const best = drillBest(active.id);
    document.getElementById('dp-best').textContent = best === null ? '—' : best + ' / 100';
  }
  document.getElementById('drill-list').innerHTML = DRILL_ORDER.map(id => {
    const def = DRILLS[id], st = drillStats(id);
    const icon = (window.RT_ICONS && window.RT_ICONS[def.icon]) || '';
    const cls = ['lvl-card', 'drill-card', active && active.id === id ? 'active-lvl' : ''].filter(Boolean).join(' ');
    const bestTxt = st.best === null ? 'No result yet' : `Best ${st.best} · ${st.runs} run${st.runs === 1 ? '' : 's'}`;
    return `<button type="button" class="${cls}" data-drill="${id}" onclick="startDrill('${id}')" aria-label="${def.name} drill: ${bestTxt}">` +
      `<span class="lvl-num drill-icon" aria-hidden="true">${icon}</span>` +
      `<span class="lvl-info" aria-hidden="true"><span class="lvl-name">${def.name}</span><span class="lvl-meta">${def.blurb}</span>` +
      `<span class="drill-best">${bestTxt}</span></span></button>`;
  }).join('');
  const seed = document.getElementById('drill-seed-input');
  if (seed && document.activeElement !== seed) seed.value = String(drillSeed);
}

function setDrillSeed(v) {
  const n = Math.floor(Number(v));
  if (n >= 1 && n <= 9999) drillSeed = n;
  renderDrillsSidebar();
}
function rerollDrillSeed() {
  drillSeed = 1 + Math.floor(Math.random() * 9999);
  renderDrillsSidebar();
}

// 2D: the drill's box / lanes / target, in --sim-* colours (levels.js simColour).
function drawDrillOverlay() {
  const def = drillDef(lvl.id), d = lvl.drill;
  if (!def || !d || lvl.phase === 'select') return;
  const s = cvsSize / FIELD_FT;
  const fx = x => (x + FIELD_FT / 2) * s, fy = y => (-y + FIELD_FT / 2) * s;
  const target = simColour('--sim-checkpoint-target'), done = simColour('--sim-checkpoint-done');
  const fill = simColour('--sim-corridor'), line = simColour('--sim-path');
  const arrow = (x, y, hdg, len) => {
    const h = hdg * Math.PI / 180, ex = x + Math.sin(h) * len, ey = y - Math.cos(h) * len;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(ex, ey); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(ex, ey);
    ctx.lineTo(ex - Math.sin(h - 0.5) * len * 0.35, ey + Math.cos(h - 0.5) * len * 0.35);
    ctx.lineTo(ex - Math.sin(h + 0.5) * len * 0.35, ey + Math.cos(h + 0.5) * len * 0.35);
    ctx.closePath(); ctx.fill();
  };
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  if (def.type === 'park') {
    const b = parkBox(def, d), half = b.side / 2 * s;
    ctx.fillStyle = d.held > 0 ? done : fill;
    ctx.fillRect(fx(b.x) - half, fy(b.y) - half, half * 2, half * 2);
    ctx.strokeStyle = d.inside ? done : target;
    ctx.lineWidth = 2.5;
    ctx.strokeRect(fx(b.x) - half, fy(b.y) - half, half * 2, half * 2);
    ctx.strokeStyle = target; ctx.fillStyle = target; ctx.lineWidth = 2.5;
    arrow(fx(b.x), fy(b.y), b.h, half * 0.8);
  } else if (def.type === 'heading') {
    def.legs.forEach((l, i) => {
      ctx.strokeStyle = fill; ctx.lineWidth = def.laneHalf * 2 * s;
      ctx.beginPath(); ctx.moveTo(fx(l.x1), fy(l.y1)); ctx.lineTo(fx(l.x2), fy(l.y2)); ctx.stroke();
      ctx.strokeStyle = i < d.leg ? done : line; ctx.lineWidth = 1.5; ctx.setLineDash([7, 7]);
      ctx.beginPath(); ctx.moveTo(fx(l.x1), fy(l.y1)); ctx.lineTo(fx(l.x2), fy(l.y2)); ctx.stroke();
      ctx.setLineDash([]);
    });
    const cur = def.legs[Math.min(d.leg, def.legs.length - 1)];
    ctx.strokeStyle = target; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(fx(cur.x2), fy(cur.y2), Math.max(7, def.laneHalf * s), 0, Math.PI * 2); ctx.stroke();
    // the heading to hold, and the ±tolerance wedge, from the robot's centre
    const rx = fx(bot.x), ry = fy(bot.y), len = (cfg.robotSz / 12) * s * 1.2;
    ctx.strokeStyle = d.inTol ? done : target; ctx.fillStyle = ctx.strokeStyle; ctx.lineWidth = 2;
    [-def.tolDeg, def.tolDeg].forEach(o => {
      const h = (cur.h + o) * Math.PI / 180;
      ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx + Math.sin(h) * len, ry - Math.cos(h) * len); ctx.stroke();
    });
  } else if (d.started && d.i < def.count) {
    const sp = def.spots[d.order[d.i]];
    const pulse = 0.5 + 0.5 * Math.sin(Date.now() / 160);
    const cx = fx(sp.x), cy = fy(sp.y), r = def.reach * s;
    ctx.fillStyle = target;                                   // the reach circle, solid
    ctx.globalAlpha = 0.35;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = target; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
    ctx.globalAlpha = 1 - pulse * 0.7;                        // a halo that breathes, so a new target is seen at once
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(cx, cy, r * (1.5 + 0.5 * pulse), 0, Math.PI * 2); ctx.stroke();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

// 3D: the drill as a level-shaped overlay for js/teleop/view3d.js (a target ring for the
// box or the reaction target, the lanes as a corridor). overlayKey changes when the
// geometry does, so the view rebuilds it.
function drillOverlayDef() {
  const def = lvl.kind === 'drill' ? drillDef(lvl.id) : null, d = lvl.drill;
  if (!def || !d) return null;
  if (def.type === 'park') {
    const b = parkBox(def, d);
    return { id: def.id, drill: true, overlayKey: 'drill:park:' + d.round + ':' + cfg.robotSz, path: [{ x: b.x, y: b.y, h: b.h }], cpRadius: b.side / 2, progress: 0 };
  }
  if (def.type === 'heading') {
    const p = [{ x: def.legs[0].x1, y: def.legs[0].y1, h: def.legs[0].h }].concat(def.legs.map(l => ({ x: l.x2, y: l.y2, h: l.h })));
    return { id: def.id, drill: true, overlayKey: 'drill:heading', path: p, tol: def.laneHalf, cpRadius: def.laneHalf, progress: d.leg + 1 };
  }
  if (!d.started || d.i >= def.count) return null;
  const sp = def.spots[d.order[d.i]];
  return { id: def.id, drill: true, overlayKey: 'drill:reaction:' + d.i, path: [{ x: sp.x, y: sp.y, h: 0 }], cpRadius: def.reach, progress: 0 };
}
