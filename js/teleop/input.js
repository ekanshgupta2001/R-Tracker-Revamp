// ── R-Tracker TeleOp — Input Handling ────────────────────────────────────

let inp = { lx: 0, ly: 0, rx: 0 };
let keys = {};
let gpIdx = null;
let inputBuffer = [];
let inputTime = 0;

function setDrive(t) {
  drivetrain = t;
  document.getElementById('btn-mec').classList.toggle('active', t === 'mecanum');
  document.getElementById('btn-tank').classList.toggle('active', t === 'tank');
}

function setMode(m) {
  driveMode = m;
  document.getElementById('btn-fc').classList.toggle('active', m === 'field');
  document.getElementById('btn-rc').classList.toggle('active', m === 'robot');
}

function resetRobot() {
  bot.x = SPAWN.x; bot.y = SPAWN.y; bot.hdg = SPAWN.hdg;   // the loading zone (drive.js)
  bot.vx = 0; bot.vy = 0;
  bot.actualVx = 0; bot.actualVy = 0; bot.actualOmega = 0;
  bot.vFwd = 0; bot.vStr = 0;   // robot-frame state (drive.js)
  inputBuffer = [];
  if (typeof reset3DCamera === 'function') reset3DCamera();
}

window.addEventListener('gamepadconnected', e => {
  gpIdx = e.gamepad.index;
  const el = document.getElementById('gpstatus');
  // Icon is ours; the gamepad id is device text, so it goes in as a text node.
  el.innerHTML = (window.RT_ICONS && window.rtIcon) ? window.rtIcon('gamepad') : '';
  el.appendChild(document.createTextNode(e.gamepad.id.length > 22 ? e.gamepad.id.slice(0, 22) + '…' : e.gamepad.id));
  el.className = 'gpok';
});

window.addEventListener('gamepaddisconnected', e => {
  if (e.gamepad.index === gpIdx) {
    gpIdx = null;
    const el = document.getElementById('gpstatus');
    el.textContent = 'No Gamepad'; el.className = 'gpoff';
  }
});

document.addEventListener('keydown', e => {
  // A dialog (the Driver Report) owns the keyboard while it is open (js/sidebar.js).
  if (window.rtDialog && rtDialog.isOpen()) return;
  // Typing in a field (the STL name, a slider's value) is not driving.
  const tag = e.target && e.target.tagName;
  if (tag === 'INPUT' && e.target.type !== 'range' || tag === 'TEXTAREA' || tag === 'SELECT') return;
  // The ready card (a level, the daily challenge or a drill): Enter or Space begins the
  // attempt; nothing else fires under it.
  if (isRunMode() && lvl.phase === 'ready') {
    if (e.code === 'Escape') { exitToSelect(); return; }
    const onOtherButton = tag === 'BUTTON' && e.target.id !== 'ready-begin';   // e.g. "Levels" on the card
    if (!onOtherButton && (e.code === 'Enter' || e.code === 'Space' || e.code === 'NumpadEnter')) { e.preventDefault(); beginAttempt(); return; }
    if (onOtherButton) return;
  }
  keys[e.code] = true;
  if (e.code === 'KeyR') resetRobot();
  if (e.code === 'KeyG') debugCollisions = !debugCollisions;
  if (appMode === 'freedrive') {
    if (e.code === 'KeyF') setMode(driveMode === 'field' ? 'robot' : 'field');
    if (e.code === 'KeyT') setDrive(drivetrain === 'mecanum' ? 'tank' : 'mecanum');
    if (e.code === 'Space') { tmr.running ? timerPause() : timerStart(); e.preventDefault(); }
  }
  if (e.code === 'KeyH') toggleMiniStats();
  if (e.code === 'KeyP') togglePanel();
  // The 3D view (js/teleop/view3d.js): V switches 2D / 3D, C cycles the camera. Never with
  // Ctrl/Cmd/Alt held (copy, paste) or while focus is in a form field, and not on key repeat.
  if ((e.code === 'KeyV' || e.code === 'KeyC') && !e.ctrlKey && !e.metaKey && !e.altKey && !e.repeat &&
      tag !== 'INPUT' && !(e.target && e.target.isContentEditable)) {
    if (e.code === 'KeyV' && typeof toggleViewMode === 'function') toggleViewMode();
    if (e.code === 'KeyC' && typeof cycleCameraMode === 'function') cycleCameraMode();
  }
  if (e.code === 'KeyL') switchMode(appMode === 'levels' ? 'freedrive' : 'levels');
  // Esc leaves a run for its list (levels or drills), and the list for Free Drive.
  if (e.code === 'Escape' && isRunMode()) {
    if (lvl.phase !== 'select') exitToSelect(); else switchMode('freedrive');
  }
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
});

document.addEventListener('keyup', e => { keys[e.code] = false; });
