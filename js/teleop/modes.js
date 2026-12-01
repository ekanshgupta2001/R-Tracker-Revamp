// ── R-Tracker TeleOp — modes (Free Drive, Levels, Drills) ──────────────────
// One table drives the mode tabs: each mode's tab, its panel and what entering it
// does. Levels and Drills are run modes: a run waits on the ready card, counts down
// with the robot frozen, then is timed (js/teleop/levels.js `lvl`, whose kind says
// whether it is a level, the daily challenge or a drill). Free Drive keeps its own
// keys (F, T, Space) and the match timer.
//
// TeleOp only: js/teleop/levels.js, which declares `appMode`, is also loaded by Home,
// so nothing here may live there.

const MODES = {
  freedrive: { tab: 'tab-freedrive', panel: 'sidebar-teleop', enter: null },
  levels:    { tab: 'tab-levels',    panel: 'levels-sidebar', enter: () => renderLevelsSidebar() },
  drills:    { tab: 'tab-drills',    panel: 'drills-sidebar', enter: () => renderDrillsSidebar() },
};
const RUN_MODES = ['levels', 'drills'];

// True in a mode whose runs use the ready card / countdown / attempt machinery.
function isRunMode(mode) { return RUN_MODES.indexOf(mode === undefined ? appMode : mode) !== -1; }

function switchMode(mode) {
  if (!MODES[mode]) return;
  if (typeof togglePanel === 'function') togglePanel(true);   // picking a mode brings a folded panel back (ui.js)
  if (appMode === mode) return;
  exitToSelect();                                             // whatever was on the field stops
  appMode = mode;
  Object.keys(MODES).forEach(k => {
    const m = MODES[k];
    document.getElementById(m.tab).classList.toggle('active', k === mode);
    document.getElementById(m.panel).style.display = k === mode ? 'flex' : 'none';
  });
  if (MODES[mode].enter) MODES[mode].enter();
  if (typeof relayout === 'function') relayout(); else resize();   // the 2D field and the 3D view (ui.js)
}
