// ── R-Tracker TeleOp — UI & Main Loop ────────────────────────────────────

function setDot(id, x, y) {
  const el = document.getElementById(id);
  el.style.left = `${(x + 1) / 2 * 100}%`;
  el.style.top  = `${(y + 1) / 2 * 100}%`;
}

function setBar(bid, vid, v) {
  document.getElementById(vid).textContent = v.toFixed(2);
  const b = document.getElementById(bid);
  const pct = Math.abs(v) * 50;
  b.style.width = pct + '%';
  b.style.left  = v >= 0 ? '50%' : `${50 - pct}%`;
  b.style.background = v > 0.05 ? (v > 0.6 ? 'var(--good)' : 'var(--info)') : v < -0.05 ? 'var(--bad)' : 'var(--glass-border-strong)';
}

function renderUI() {
  setDot('dl', inp.lx, inp.ly);
  setDot('dr', inp.rx, 0);
  setBar('b-fl', 'v-fl', mtr.fl);
  setBar('b-fr', 'v-fr', mtr.fr);
  setBar('b-bl', 'v-bl', mtr.bl);
  setBar('b-br', 'v-br', mtr.br);
  document.getElementById('t-x').textContent  = bot.x.toFixed(2) + ' ft';
  document.getElementById('t-y').textContent  = bot.y.toFixed(2) + ' ft';
  document.getElementById('t-h').textContent  = bot.hdg.toFixed(1) + '°';
  const spd = Math.hypot(bot.vx, bot.vy);
  document.getElementById('t-s').textContent  = spd.toFixed(2) + ' ft/s';
  document.getElementById('t-dt').textContent = drivetrain === 'mecanum' ? 'Mecanum' : 'Tank';
  document.getElementById('t-dm').textContent = driveMode === 'field' ? 'Field-Centric' : 'Robot-Centric';
  renderTimer();
}

// ── Main Loop ─────────────────────────────────────────────────────────────
let lastT = 0;
function loop(ts) {
  const dt = Math.min((ts - lastT) / 1000, 0.05);
  lastT = ts;

  if (appMode === 'freedrive') tickTimer(ts);

  // a run (level, daily, drill) holds the robot on its start until GO
  const robotFrozen = isRunMode() && (lvl.phase === 'countdown' || lvl.phase === 'ready');
  const prevBotX = bot.x, prevBotY = bot.y;
  if (!robotFrozen) updateBot(dt);
  updateMetrics(dt, prevBotX, prevBotY);

  if (isRunMode()) updateLevel(dt);
  renderMiniStats();

  drawField();
  drawDebugCollisions();
  drawLevelOverlay();
  drawRobot();

  if (typeof update3DView === 'function') update3DView(ts);

  if (appMode === 'freedrive') renderUI();
  else                         renderLevelsHud();

  requestAnimationFrame(loop);
}

// ── Init ──────────────────────────────────────────────────────────────────
function relayout() {
  resize();
  if (typeof resize3DView === 'function') resize3DView();
}
// The Free Drive / Levels panel folds away behind the handle on its edge
// (#panel-toggle, P) so the field can take its room. Not remembered: every visit opens with the panel showing.
function togglePanel(show) {
  const app = document.getElementById('app');
  const btn = document.getElementById('panel-toggle');
  const open = typeof show === 'boolean' ? show : app.classList.contains('panel-collapsed');
  if (open !== app.classList.contains('panel-collapsed')) return;
  app.classList.toggle('panel-collapsed', !open);
  app.classList.toggle('panel-opening', open);          // css/teleop.css panelIn
  if (open) setTimeout(() => app.classList.remove('panel-opening'), 200);
  if (btn) {
    const lbl = (open ? 'Hide' : 'Show') + ' panel (P)';
    btn.setAttribute('aria-expanded', String(open));
    btn.setAttribute('aria-label', lbl);
    btn.title = lbl;
    const txt = btn.querySelector('.ph-lbl');
    if (txt) txt.textContent = (open ? 'Hide' : 'Show') + ' panel';
  }
  relayout();
}

window.addEventListener('resize', relayout);
window.addEventListener('rt-layoutchange', relayout);   // sidebar opened / closed
resize();
cfgUpdate();
renderLevelsSidebar();
setViewMode('3d');   // the page opens in 3D; without WebGL it stays 2D and #view3d-status says why
requestAnimationFrame(loop);

hydrateCompletedLevels();

// Links into TeleOp are hashes, so nothing about them is ever sent to the server:
//   #level-N     Home's "Continue Level N" and the coach: that level, if it is unlocked
//   #drill-<id>  the coach's next step: that drill (js/teleop/drills.js)
//   #daily       today's challenge (js/teleop/daily.js)
// Each opens its mode with the ready card showing, then the hash is dropped so a reload
// does not restart it. Read on load and on hashchange (a link inside the page, e.g. the
// Driver Report's next step, which closes the report first).
function openFromHash() {
  var h = window.location.hash || '';
  var lv = /^#level-(\d{1,2})$/.exec(h), dr = /^#drill-([a-z-]{1,30})$/.exec(h);
  if (!lv && !dr && h !== '#daily') return;
  try { history.replaceState(null, '', window.location.pathname); } catch (e) {}
  var report = document.getElementById('analytics-backdrop');
  if (report && report.classList.contains('open')) closeDriverReport();
  if (lv) {
    var id = parseInt(lv[1], 10);
    if (!LEVELS.some(function (l) { return l.id === id; }) || !isLevelUnlocked(id)) return;
    switchMode('levels');
    startLevel(id);                                  // the ready card first (levels.js)
  } else if (dr) {
    if (!drillDef(dr[1])) return;
    switchMode('drills');
    startDrill(dr[1]);
  } else {
    switchMode('levels');
    startDaily();
  }
}
openFromHash();
window.addEventListener('hashchange', openFromHash);

// Toggle buttons tell assistive tech their state: aria-pressed mirrors .active
// wherever a script flips it (setDrive, setMode, setViewMode, setCameraMode,
// setAlliance, switchMode, the report tabs).
(function syncPressedStates() {
  const els = document.querySelectorAll('#mode-tabs .mode-tab, #btn-mec, #btn-tank, #btn-fc, #btn-rc, .view-btn, .cam-btn, #btn-red, #btn-blue, .an-tab');
  const sync = el => el.setAttribute('aria-pressed', String(el.classList.contains('active')));
  els.forEach(sync);
  const mo = new MutationObserver(recs => recs.forEach(r => sync(r.target)));
  els.forEach(el => mo.observe(el, { attributes: true, attributeFilter: ['class'] }));
})();
