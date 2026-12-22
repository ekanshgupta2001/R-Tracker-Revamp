// ── R-Tracker TeleOp — 3D View ─────────────────────────────────────────────────
// Read-only visualisation: mirrors the 2D simulation in three.js r128. Never writes
// to bot, inp, cfg, lvl or any physics or game state. Its own state is the camera,
// the detail tier, and the alliance preference (meta.teleopAlliance, a UI flag kept
// in rt-state; js/schema.js).
//
// Shapes come from js/teleop/field-models.js (RTFieldModels). Every colour is a
// --sim-* token in css/global.css (plus --bg for the background and fog), read by
// tokenColor() and re-applied on rt-themechange: materials through the palette,
// lights, fog and background through bind(). The renderer writes sRGB: material and
// light colours are converted to linear, while the background (a clear colour) and
// the fog (mixed in after the sRGB encode in r128's shaders) take the token's sRGB
// value as it is, so the background matches the page's --bg exactly. The floor is the
// bare foam tiles, painted into a canvas texture from the --sim-tile* tokens; metal and
// clear parts reflect a small grey environment map built at start-up.
//
// Cameras: orbit (drag to look around), chase (behind the robot) and driver
// station (behind the south wall, on the alliance's side). C cycles them and V
// switches 2D / 3D (js/teleop/input.js). A frame-time ladder (RTFieldModels.PerfLadder)
// over requestAnimationFrame intervals picks a detail tier: pixel ratio, shadow
// quality, mecanum rollers or plain wheels. Without WebGL, or after a lost context,
// the 2D field stays, the 3D button is aria-disabled and a status line says why.
//
// Test hooks (never set by the app):
//   window.__RT_NO_WEBGL = true            behave as if WebGL were unavailable
//   window.RT_3D_SIM_SLOW_MS = n | [n0..n4]  feed the ladder n ms per frame (or per tier) instead of the real interval
//   window.RT_3D_PIN_TIER = n              hold detail tier n (frame-time measurements)
//   window.RT_3D_CAMERA_OVERRIDE = { position, target, fov, noFog }   a fixed camera (screenshots)
// window.RT3D.stats() returns a read-only summary for tests.

(function () {
  'use strict';

  var FM = window.RTFieldModels;
  var FT = 12;
  var CAM_MODES = ['orbit', 'chase', 'driver'];
  // Orbit starts behind the red alliance wall (south), where red's drivers stand, high enough
  // to show the whole field; "up the stick" is then up the screen.
  var ORBIT_HOME = { position: { x: 0, y: 140, z: 195 }, target: { x: 0, y: 10, z: 0 }, fov: 48 };
  var LIGHT = { ambient: 0.04, hemi: 0.3, key: 0.7 };   // the environment map gives the rest
  var FLOOR_PX = 2048;                                  // the painted tile floor's texture
  var KEY_LIGHT_AT = [70, 160, 95];
  var SETTLE = { enter: 30, resize: 10 };
  var MSG = {
    noWebgl: '3D view unavailable: WebGL is turned off in this browser. Showing the 2D field.',
    noThree: '3D view unavailable: the 3D library did not load. Showing the 2D field.',
    failed: '3D view unavailable: the graphics card could not start it. Showing the 2D field.',
    lost: '3D view stopped: the graphics context was lost. Showing the 2D field.',
    back: '3D view is available again.'
  };

  var state = 'idle';            // 'idle' → 'ready' | 'unavailable'
  var unavailableMsg = '';
  var contextLost = false;
  var scene = null, camera = null, renderer = null, controls = null, palette = null, fog = null;
  var lights = {}, fieldGroup = null, envTarget = null, obstacles = [];
  var floorCanvas = null, floorTex = null, floorColours = '';
  var robotRoot = null, robotModel = null, stlMesh = null, stlBaseSize = 18;
  var overlay = null, overlayKey = '';
  var viewMode = '2d', camMode = 'orbit', orbitSaved = null, lastTarget = null;
  var chaseState = null, driverState = null;
  var ladder = null, tier = 0, lastTs = 0;
  var frames = {};
  var renderedFrames = 0;
  var wheelAngles = { fl: 0, fr: 0, bl: 0, br: 0 };
  var bindings = [];
  var statusTimer = null;

  window.view3dMode = '2d';

  // ── Tokens ───────────────────────────────────────────────────────────────
  function tokenColor(name) {
    var v = '';
    try { v = getComputedStyle(document.documentElement).getPropertyValue(name); } catch (e) { /* no styles */ }
    return FM ? FM.parseCssColor(v) : null;
  }
  function paletteColours() {
    var out = {};
    Object.keys(FM.ROLES).forEach(function (role) {
      var c = tokenColor(FM.ROLES[role]);
      if (c) out[role] = c;
    });
    return out;
  }
  // A colour that is not a material (light, fog, background): re-applied on every theme change.
  function bind(token, apply) {
    var b = { token: token, apply: apply };
    bindings.push(b);
    applyBinding(b);
  }
  function applyBinding(b) {
    var c = tokenColor(b.token);
    if (c) b.apply(c);
  }
  function toLinear(color, c) { color.setRGB(c.r, c.g, c.b).convertSRGBToLinear(); }
  function asIs(color, c) { color.setRGB(c.r, c.g, c.b); }
  function applyTheme() {
    if (!palette) return;
    palette.update(paletteColours());
    bindings.forEach(applyBinding);
    if (viewMode === '3d') paintFloor();   // otherwise show3D() repaints it when it is next seen
  }
  window.addEventListener('rt-themechange', applyTheme);

  // ── Status line and the 3D button ────────────────────────────────────────
  function showStatus(msg, ms) {
    var el = document.getElementById('view3d-status');
    if (!el) return;
    el.textContent = msg;
    clearTimeout(statusTimer);
    if (ms) statusTimer = setTimeout(function () { if (el.textContent === msg) el.textContent = ''; }, ms);
  }
  function button3d() { return document.querySelector('.view-btn[data-mode="3d"]'); }
  function setButtonDisabled(why) {
    var b = button3d();
    if (!b) return;
    if (why) { b.setAttribute('aria-disabled', 'true'); b.title = why; }
    else { b.removeAttribute('aria-disabled'); b.removeAttribute('title'); }
  }
  function markUnavailable(msg) {
    state = 'unavailable';
    unavailableMsg = msg;
    setButtonDisabled(msg.replace(/ Showing the 2D field\.$/, ''));
    show2D();
    showStatus(msg, 9000);
  }

  // ── Alliance preference (meta.teleopAlliance in rt-state) ───────────────
  function readAlliance() {
    try {
      var a = window.RTStore && RTStore.get().meta.teleopAlliance;
      return a === 'blue' ? 'blue' : 'red';
    } catch (e) { return 'red'; }
  }
  var alliance = readAlliance();
  function syncAllianceButtons() {
    ['red', 'blue'].forEach(function (a) {
      var b = document.getElementById('btn-' + a);
      if (b) b.classList.toggle('active', alliance === a);
    });
  }
  function useAlliance(a) {
    alliance = a;
    syncAllianceButtons();
    if (robotModel) robotModel.setAlliance(a);
    driverState = null;
  }
  window.setAlliance = function (a) {
    a = a === 'blue' ? 'blue' : 'red';
    try { if (window.RTStore) RTStore.update(function (s) { s.meta.teleopAlliance = a; }, { silent: true }); } catch (e) { /* storage full: still applies to this page */ }
    useAlliance(a);
  };
  if (window.RTStore && RTStore.onChange) RTStore.onChange(function () { var a = readAlliance(); if (a !== alliance) useAlliance(a); });
  syncAllianceButtons();

  // ── Start-up ─────────────────────────────────────────────────────────────
  function webglContext(canvas) {
    var attrs = { alpha: false, depth: true, stencil: true, antialias: true, premultipliedAlpha: true,
                  preserveDrawingBuffer: false, powerPreference: 'default', failIfMajorPerformanceCaveat: false };
    var names = ['webgl2', 'webgl', 'experimental-webgl'];
    for (var i = 0; i < names.length; i++) {
      try { var gl = canvas.getContext(names[i], attrs); if (gl) return gl; } catch (e) { /* try the next */ }
    }
    return null;
  }

  // True once the renderer and scene exist. On failure the page stays in 2D.
  function init3D() {
    if (state === 'ready') return true;
    if (state === 'unavailable') return false;
    if (window.__RT_NO_WEBGL === true) { markUnavailable(MSG.noWebgl); return false; }
    if (typeof THREE === 'undefined' || !FM || !THREE.WebGLRenderer) { markUnavailable(MSG.noThree); return false; }
    var canvas = document.createElement('canvas');
    var gl = webglContext(canvas);
    if (!gl) { markUnavailable(MSG.noWebgl); return false; }
    try {
      renderer = new THREE.WebGLRenderer({ canvas: canvas, context: gl, antialias: true });
      buildScene();
    } catch (e) {
      console.warn('[3D] could not start:', e && e.message);
      teardown();
      markUnavailable(MSG.failed);
      return false;
    }
    state = 'ready';
    return true;
  }

  function teardown() {
    if (renderer) {
      try { if (renderer.domElement.parentElement) renderer.domElement.parentElement.removeChild(renderer.domElement); renderer.dispose(); } catch (e) { /* already gone */ }
    }
    if (controls && controls.dispose) controls.dispose();
    if (envTarget) { envTarget.dispose(); envTarget = null; }
    if (floorTex) floorTex.dispose();
    floorCanvas = floorTex = null;
    floorColours = '';
    renderer = scene = camera = controls = palette = null;
    robotModel = stlMesh = overlay = null;
    bindings = [];
  }

  function buildScene() {
    var c2d = document.getElementById('c');
    var el = renderer.domElement;
    el.className = 'renderer3d';
    el.setAttribute('role', 'img');
    el.setAttribute('aria-label', '3D view of the field and the robot');
    el.style.display = 'none';
    c2d.parentElement.insertBefore(el, c2d.nextSibling);
    el.addEventListener('webglcontextlost', onContextLost, false);
    el.addEventListener('webglcontextrestored', onContextRestored, false);

    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    scene = new THREE.Scene();
    scene.background = new THREE.Color();
    fog = new THREE.Fog(new THREE.Color(), 460, 1200);
    scene.fog = fog;
    bind('--bg', function (c) { asIs(scene.background, c); asIs(fog.color, c); });

    camera = new THREE.PerspectiveCamera(ORBIT_HOME.fov, 1, 1, 3000);
    palette = FM.makePalette(THREE, paletteColours());

    buildEnvironment();

    // lights
    lights.ambient = new THREE.AmbientLight(new THREE.Color(), LIGHT.ambient);
    lights.hemi = new THREE.HemisphereLight(new THREE.Color(), new THREE.Color(), LIGHT.hemi);
    lights.key = new THREE.DirectionalLight(new THREE.Color(), LIGHT.key);
    lights.key.position.set(KEY_LIGHT_AT[0], KEY_LIGHT_AT[1], KEY_LIGHT_AT[2]);
    lights.key.castShadow = true;
    var sc = lights.key.shadow.camera;
    sc.left = -95; sc.right = 95; sc.top = 95; sc.bottom = -95; sc.near = 40; sc.far = 420;
    lights.key.shadow.mapSize.set(2048, 2048);
    lights.key.shadow.bias = -0.0005;
    lights.key.shadow.normalBias = 0.1;
    lights.key.shadow.radius = 2;
    scene.add(lights.ambient, lights.hemi, lights.key);
    bind(FM.LIGHT_TOKENS.ambient, function (c) { toLinear(lights.ambient.color, c); });
    bind(FM.LIGHT_TOKENS.sky, function (c) { toLinear(lights.hemi.color, c); });
    bind(FM.LIGHT_TOKENS.ground, function (c) { toLinear(lights.hemi.groundColor, c); });
    bind(FM.LIGHT_TOKENS.key, function (c) { toLinear(lights.key.color, c); });

    buildField();

    robotRoot = new THREE.Group();
    robotRoot.name = 'robot-root';
    scene.add(robotRoot);
    buildRobotModel();

    controls = new THREE.OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 20;
    controls.maxDistance = 320;
    controls.maxPolarAngle = Math.PI / 2 - 0.05;
    controls.enabled = false;
    applyPose(ORBIT_HOME);

    ladder = new FM.PerfLadder();
    applyTier(0);
    loadSavedSTL();
  }

  // What the metal and clear parts reflect: a plain room with light panels, rendered once
  // into a small environment map. Grey levels only, so it carries no colour of its own.
  function buildEnvironment() {
    var room = new THREE.Scene(), geo = new THREE.BoxGeometry(1, 1, 1), used = [];
    function slab(level, x, y, z, sx, sy, sz) {
      var m = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
      m.color.setScalar(level);
      used.push(m);
      var b = new THREE.Mesh(geo, m);
      b.position.set(x, y, z);
      b.scale.set(sx, sy, sz);
      room.add(b);
    }
    slab(0.24, 0, 0, 0, 40, 24, 40);                                              // the room
    slab(0.12, 0, -10, 0, 38, 1, 38);                                             // its floor
    [-9, 0, 9].forEach(function (x) { slab(3, x, 11, 0, 3, 0.4, 26); });          // ceiling lights
    slab(1.5, -19, 3, 4, 0.4, 9, 14);                                             // a window
    slab(0.9, 8, 2, 19, 16, 8, 0.4);
    var pm = new THREE.PMREMGenerator(renderer);
    if (envTarget) envTarget.dispose();
    envTarget = pm.fromScene(room, 0.03);
    scene.environment = envTarget.texture;
    pm.dispose();
    geo.dispose();
    used.forEach(function (m) { m.dispose(); });
  }

  // The foam tiles, painted from the --sim-tile* tokens; repainted only when they change.
  function paintFloor() {
    if (!floorTex) return;
    var css = getComputedStyle(document.documentElement);
    var c = { tile: css.getPropertyValue('--sim-tile').trim(), seam: css.getPropertyValue('--sim-tile-seam').trim(), light: css.getPropertyValue('--sim-tile-light').trim() };
    var key = [c.tile, c.seam, c.light].join('|');
    if (key === floorColours) return;
    floorColours = key;
    FM.paintTiles(floorCanvas.getContext('2d'), FLOOR_PX, c);
    floorTex.needsUpdate = true;
  }

  // The tiles, tape and staged balls, the perimeter, the field elements and the floor around.
  function buildField() {
    fieldGroup = new THREE.Group();
    fieldGroup.name = 'field';
    function flat(name, geometry, role, y) {
      var m = new THREE.Mesh(geometry, palette.material(role));
      m.rotation.x = -Math.PI / 2;
      m.position.y = y;
      m.receiveShadow = true;
      m.name = name;
      fieldGroup.add(m);
    }
    floorCanvas = document.createElement('canvas');
    floorCanvas.width = floorCanvas.height = FLOOR_PX;
    floorTex = new THREE.Texture(floorCanvas);
    floorTex.encoding = THREE.sRGBEncoding;
    floorTex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    palette.material('field').map = floorTex;
    paintFloor();
    flat('tiles', new THREE.PlaneGeometry(FM.FIELD_IN, FM.FIELD_IN), 'field', 0);
    flat('ground', new THREE.CircleGeometry(1400, 48), 'ground', -FM.TILE.thick);
    fieldGroup.add(FM.buildPerimeter(THREE, palette), FM.buildMarkings(THREE, palette));
    if (typeof COLLISION_ZONES !== 'undefined') {
      COLLISION_ZONES.forEach(function (z) { fieldGroup.add(FM.buildElement(THREE, palette, z)); });
      obstacles = COLLISION_ZONES.map(FM.cameraBox);   // the chase camera rises over these, or passes under
    }
    scene.add(fieldGroup);
  }

  function robotSize() { return (typeof cfg !== 'undefined' && cfg.robotSz > 0) ? cfg.robotSz : 18; }

  function buildRobotModel() {
    if (robotModel) { robotRoot.remove(robotModel.group); robotModel.dispose(); }
    robotModel = FM.buildRobot(THREE, palette, robotSize(), alliance);
    robotModel.setRollers(FM.tierSettings(tier).rollers);
    robotModel.setWheelAngles(wheelAngles);
    robotModel.group.visible = !stlMesh;
    robotRoot.add(robotModel.group);
  }

  function syncRobotSize() {
    var s = robotSize();
    if (robotModel && robotModel.size !== s) buildRobotModel();
    if (stlMesh) stlMesh.scale.setScalar(s / stlBaseSize);
  }

  // ── Detail tiers ─────────────────────────────────────────────────────────
  function applyTier(n) {
    tier = n;
    var t = FM.tierSettings(n, window.devicePixelRatio || 1);
    renderer.setPixelRatio(t.pixelRatio);
    var on = t.shadows !== 'off';
    var type = t.shadows === 'basic' ? THREE.BasicShadowMap : THREE.PCFSoftShadowMap;
    var sh = lights.key.shadow;
    var changed = renderer.shadowMap.enabled !== on || (on && (renderer.shadowMap.type !== type || sh.mapSize.x !== t.shadowMap));
    renderer.shadowMap.enabled = on;
    renderer.shadowMap.type = type;
    lights.key.castShadow = on;
    if (on) sh.mapSize.set(t.shadowMap, t.shadowMap);
    if (changed) {
      // r128 compiles the shadow type into each material's shader and sizes the map once:
      // drop the map and recompile so the new settings take effect.
      if (sh.map) { sh.map.dispose(); sh.map = null; }
      palette.materials().forEach(function (m) { m.needsUpdate = true; });
      scene.traverse(function (o) { if (o.material) [].concat(o.material).forEach(function (m) { m.needsUpdate = true; }); });
    }
    if (robotModel) robotModel.setRollers(t.rollers);
    resize3D();
  }

  function record(interval) {
    var a = frames[tier] || (frames[tier] = []);
    a.push(interval);
    if (a.length > 600) a.shift();
  }

  function feedLadder(interval) {
    var pin = window.RT_3D_PIN_TIER;
    if (typeof pin === 'number' && pin >= 0 && pin < FM.TIERS.length) {
      if (pin !== tier) { applyTier(pin); ladder.reset(pin); }
      return;
    }
    var sim = window.RT_3D_SIM_SLOW_MS;
    if (Array.isArray(sim)) sim = sim[tier];
    var r = ladder.sample(typeof sim === 'number' && sim > 0 ? sim : interval);
    if (r && r.changed) applyTier(r.tier);
  }

  // ── Size ─────────────────────────────────────────────────────────────────
  function resize3D() {
    if (!renderer) return;
    var s = (typeof cvsSize === 'number' && cvsSize > 0) ? cvsSize : 0;   // the 2D field's size in CSS px (field.js)
    if (!s) {
      var wrap = document.getElementById('field-wrap');
      s = wrap ? Math.min(wrap.clientWidth, wrap.clientHeight) : 0;
    }
    if (!s || s < 1) return;
    renderer.setSize(s, s, false);
    renderer.domElement.style.width = s + 'px';
    renderer.domElement.style.height = s + 'px';
    camera.aspect = 1;
    camera.updateProjectionMatrix();
    if (ladder) ladder.skip(SETTLE.resize);
  }
  window.resize3DView = function () { if (state === 'ready') resize3D(); };

  // ── Cameras ──────────────────────────────────────────────────────────────
  function applyPose(p) {
    camera.position.set(p.position.x, p.position.y, p.position.z);
    camera.lookAt(p.target.x, p.target.y, p.target.z);
    lastTarget = { x: p.target.x, y: p.target.y, z: p.target.z };
    if (p.fov && camera.fov !== p.fov) { camera.fov = p.fov; camera.updateProjectionMatrix(); }
  }
  function orbitHome() {
    if (!camera) return;
    applyPose(ORBIT_HOME);
    if (controls) { controls.target.set(ORBIT_HOME.target.x, ORBIT_HOME.target.y, ORBIT_HOME.target.z); controls.update(); }
  }
  function syncCameraButtons() {
    document.querySelectorAll('.cam-btn').forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-cam') === camMode); });
    var group = document.getElementById('cam-toggle');
    if (group) group.hidden = viewMode !== '3d';
  }
  window.setCameraMode = function (m) {
    if (CAM_MODES.indexOf(m) === -1) return;
    if (camera && camMode === 'orbit' && m !== 'orbit' && controls) {
      orbitSaved = { position: camera.position.clone(), target: controls.target.clone() };
    }
    camMode = m;
    chaseState = driverState = null;
    if (camera && m === 'orbit') {
      if (orbitSaved) {
        applyPose({ position: orbitSaved.position, target: orbitSaved.target, fov: ORBIT_HOME.fov });
        controls.target.copy(orbitSaved.target);
        controls.update();
      } else orbitHome();
    }
    if (controls) controls.enabled = viewMode === '3d' && m === 'orbit';
    syncCameraButtons();
  };
  window.cycleCameraMode = function () {
    if (viewMode !== '3d') return;
    window.setCameraMode(CAM_MODES[(CAM_MODES.indexOf(camMode) + 1) % CAM_MODES.length]);
  };

  function updateCamera(dt) {
    var ov = window.RT_3D_CAMERA_OVERRIDE;
    var wantFog = !(ov && ov.noFog);
    if ((scene.fog === fog) !== wantFog) scene.fog = wantFog ? fog : null;
    if (ov && ov.position && ov.target) {
      if (controls) controls.enabled = false;
      applyPose({ position: ov.position, target: ov.target, fov: ov.fov || camera.fov });
      return;
    }
    if (camMode === 'orbit') {
      if (controls) { controls.enabled = viewMode === '3d'; controls.update(); lastTarget = { x: controls.target.x, y: controls.target.y, z: controls.target.z }; }
      if (camera.fov !== ORBIT_HOME.fov) { camera.fov = ORBIT_HOME.fov; camera.updateProjectionMatrix(); }
      return;
    }
    var pose = { x: bot.x * FT, z: -bot.y * FT, hdg: bot.hdg };
    if (camMode === 'chase') {
      var c = FM.chasePose(pose, chaseState, dt, obstacles);
      chaseState = c.state;
      applyPose(c);
    } else {
      var d = FM.driverStationPose(alliance, pose, driverState, dt);
      driverState = d.state;
      applyPose(d);
    }
  }

  // ── Level overlay ────────────────────────────────────────────────────────
  // Reads levels.js / drills.js state only (isRunMode, lvl, getLevelDef, drillOverlayDef,
  // posAtT, ghostHeadingAtT, pbGhostPose — the personal-best ghost's pose this frame, or
  // null). A definition's overlayKey (the daily variant, a drill's round or target) or
  // its level id names the overlay; a new name rebuilds it.
  function updateOverlay(now) {
    var on = typeof isRunMode === 'function' && isRunMode() && typeof lvl !== 'undefined' &&
             lvl.phase !== 'select' && lvl.id !== null && typeof getLevelDef === 'function';
    var def = on ? (getLevelDef() || (typeof drillOverlayDef === 'function' ? drillOverlayDef() : null)) : null;
    var key = def ? String(def.overlayKey || def.id) : '';
    if (key !== overlayKey) {
      if (overlay) { scene.remove(overlay.group); overlay.dispose(); overlay = null; }
      overlayKey = key;
      if (def) {
        var tol = def.tol !== undefined ? def.tol : typeof LVL_ACC_TOL === 'number' ? LVL_ACC_TOL : undefined;
        var cpr = def.cpRadius !== undefined ? def.cpRadius : typeof LVL_CP_RADIUS === 'number' ? LVL_CP_RADIUS : undefined;
        overlay = FM.buildLevelOverlay(THREE, palette, FM.levelOverlaySpec(def, tol, cpr));
        scene.add(overlay.group);
      }
    }
    if (!overlay) return;
    overlay.setProgress(def.progress !== undefined ? def.progress : lvl.nextCp);
    overlay.pulse(now / 1000);
    var robotPose = { x: bot.x * FT, z: -bot.y * FT, hdg: bot.hdg };
    var chase = camMode === 'chase' && !window.RT_3D_CAMERA_OVERRIDE;
    if (lvl.phase === 'attempt' && !def.drill && typeof posAtT === 'function') {
      var gp = posAtT(def.path, lvl.ghostT);
      var gh = typeof ghostHeadingAtT === 'function' ? ghostHeadingAtT(def.path, lvl.ghostT) : 0;
      var g = { x: gp.x * FT, z: -gp.y * FT, hdg: gh };
      // never translucent between the camera and the robot (field-models.js ghostFade)
      overlay.setGhost(g, robotSize(), FM.ghostFade(g, camera.position, robotPose, chase));
    } else overlay.setGhost(null);
    // the personal-best ghost: the same fading rules, at the size the best run was driven
    var pb = typeof pbGhostPose === 'function' ? pbGhostPose() : null;
    if (pb) {
      var pg = { x: pb.x * FT, z: -pb.y * FT, hdg: pb.h };
      overlay.setPbGhost(pg, pb.rs, FM.ghostFade(pg, camera.position, robotPose, chase));
    } else overlay.setPbGhost(null);
  }

  // ── 2D / 3D ──────────────────────────────────────────────────────────────
  function syncViewButtons(mode) {
    document.querySelectorAll('.view-btn').forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-mode') === mode); });
  }

  function show2D() {
    var c2d = document.getElementById('c');
    if (c2d) {
      c2d.style.display = 'block';
      var fieldWrap = c2d.parentElement;
      fieldWrap.style.border = '';
      fieldWrap.style.outline = '';
      fieldWrap.style.boxShadow = '';
      for (var el = fieldWrap; el && el !== document.body; el = el.parentElement) {
        if (el.dataset.origOverflow !== undefined) {
          el.style.overflow = el.dataset.origOverflow;
          delete el.dataset.origOverflow;
        }
      }
    }
    if (renderer) renderer.domElement.style.display = 'none';
    if (controls) controls.enabled = false;
    viewMode = '2d';
    window.view3dMode = '2d';
    syncViewButtons('2d');
    syncCameraButtons();
  }

  function show3D() {
    var c2d = document.getElementById('c');
    var fieldWrap = c2d.parentElement;
    c2d.style.display = 'none';
    fieldWrap.style.border = 'none';
    fieldWrap.style.outline = 'none';
    fieldWrap.style.boxShadow = 'none';
    // overflow: visible on every ancestor so nothing clips the canvas (css/teleop.css header)
    for (var el = fieldWrap; el && el !== document.body; el = el.parentElement) {
      if (getComputedStyle(el).overflow !== 'visible') {
        el.dataset.origOverflow = el.style.overflow;
        el.style.overflow = 'visible';
      }
    }
    viewMode = '3d';
    window.view3dMode = '3d';
    paintFloor();
    resize3D();
    renderer.domElement.style.display = 'block';
    chaseState = driverState = null;
    if (camMode === 'orbit') orbitHome();
    if (controls) controls.enabled = camMode === 'orbit';
    lastTs = 0;
    if (ladder) ladder.skip(SETTLE.enter);
    syncViewButtons('3d');
    syncCameraButtons();
  }

  // Returns true when the requested view is showing.
  window.setViewMode = function (mode) {
    mode = mode === '2d' ? '2d' : '3d';
    if (mode === '3d') {
      if (contextLost) { showStatus(MSG.lost, 9000); return false; }
      if (!init3D()) { showStatus(unavailableMsg, 9000); return false; }
    }
    if (mode === viewMode) return true;
    if (mode === '2d') show2D(); else show3D();
    return true;
  };
  window.toggleViewMode = function () { return window.setViewMode(viewMode === '3d' ? '2d' : '3d'); };

  // Double-click on the 3D button puts the orbit camera back.
  document.addEventListener('dblclick', function (e) {
    var b = e.target.closest && e.target.closest('.view-btn[data-mode="3d"]');
    if (b && viewMode === '3d' && camMode === 'orbit') orbitHome();
  });

  // Reset [R] (js/teleop/input.js): the orbit camera goes home, the others snap.
  window.reset3DCamera = function () {
    if (state !== 'ready' || viewMode !== '3d') return;
    chaseState = driverState = null;
    if (camMode === 'orbit') orbitHome();
  };

  // ── Context loss ─────────────────────────────────────────────────────────
  function onContextLost(e) {
    e.preventDefault();          // let the browser restore it
    contextLost = true;
    setButtonDisabled('3D view paused: the graphics context was lost');
    if (viewMode === '3d') show2D();
    showStatus(MSG.lost, 9000);
  }
  function onContextRestored() {
    contextLost = false;
    // three re-creates its GL state on restore; textures re-upload on the next draw, but the
    // environment map only ever lived on the graphics card, so it is rendered again
    if (floorTex) floorTex.needsUpdate = true;
    if (state === 'ready') buildEnvironment();
    if (lights.key && lights.key.shadow.map) { lights.key.shadow.map.dispose(); lights.key.shadow.map = null; }
    if (state === 'ready') setButtonDisabled(null);
    showStatus(MSG.back, 5000);
  }

  // ── Per frame (called from ui.js's loop with the rAF timestamp) ─────────
  window.update3DView = function (ts) {
    if (viewMode !== '3d' || state !== 'ready' || contextLost) return;
    var now = typeof ts === 'number' ? ts : performance.now();
    var interval = lastTs ? now - lastTs : 0;
    var dt = lastTs ? Math.min(0.1, interval / 1000) : 0;
    lastTs = now;
    if (interval > 0) { record(interval); feedLadder(interval); }

    syncRobotSize();
    robotRoot.position.set(bot.x * FT, 0, -bot.y * FT);
    robotRoot.rotation.y = -bot.hdg * Math.PI / 180;
    var w = FM.wheelSpeeds(bot, cfg, typeof STRAFE_EFF === 'number' ? STRAFE_EFF : 1);
    FM.WHEEL_IDS.forEach(function (id) { wheelAngles[id] += FM.wheelStep(w[id], dt); });
    if (robotModel && robotModel.group.visible) robotModel.setWheelAngles(wheelAngles);

    updateCamera(dt);
    updateOverlay(now);
    renderer.render(scene, camera);
    renderedFrames++;
  };

  // ── STL robot model ──────────────────────────────────────────────────────
  // Cached for this tab only (sessionStorage rt-stl-model; not student data, not
  // exported, AUDIT.md), and only once the model has been accepted.
  var STL_KEY = 'rt-stl-model';
  var STL_MAX_BYTES = 10 * 1024 * 1024, STL_MAX_CACHE = 2500000;

  window.uploadSTL = function () {
    var input = document.createElement('input');
    input.type = 'file';
    input.accept = '.stl';
    input.onchange = function (e) {
      var file = e.target.files && e.target.files[0];
      if (!file) return;
      if (file.size > STL_MAX_BYTES) { showStatus('STL file must be under 10 MB. Simplify the model and try again.', 9000); return; }
      var reader = new FileReader();
      reader.onload = function (evt) {
        var buf = evt.target.result;
        if (!init3D()) { showStatus(unavailableMsg, 9000); return; }
        var r = applySTL(buf);
        if (!r.ok) { showStatus('Robot model not loaded: ' + r.message, 9000); return; }
        cacheSTL(buf);
        if (r.warn) showStatus('This model has ' + r.faces.toLocaleString() + ' triangles; the 3D view may slow down.', 9000);
      };
      reader.readAsArrayBuffer(file);
    };
    input.click();
  };

  function cacheSTL(buf) {
    try {
      var bytes = new Uint8Array(buf), bin = '';
      for (var i = 0; i < bytes.length; i += 32768) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 32768));
      var b64 = btoa(bin);
      if (b64.length <= STL_MAX_CACHE) sessionStorage.setItem(STL_KEY, b64);
      else console.info('STL not cached for this tab: model is too large. It stays loaded until you reload.');
    } catch (err) {
      console.warn('Could not cache STL:', err.message);
    }
  }
  function forgetSTL() { try { sessionStorage.removeItem(STL_KEY); } catch (e) { /* ignore */ } }

  // { ok, faces, warn } or { ok: false, message }. Nothing changes on a rejected file.
  function applySTL(buffer) {
    var r = FM.parseSTL(THREE, buffer);
    if (!r.ok) return r;
    var geometry = FM.fitSTL(THREE, r.geometry, stlBaseSize);
    if (stlMesh) { robotRoot.remove(stlMesh); stlMesh.geometry.dispose(); }
    stlMesh = new THREE.Mesh(geometry, palette.material('stl'));
    stlMesh.name = 'stl-robot';
    stlMesh.castShadow = true;
    stlMesh.scale.setScalar(robotSize() / stlBaseSize);
    robotRoot.add(stlMesh);
    if (robotModel) robotModel.group.visible = false;
    var btn = document.getElementById('stl-remove-btn');
    if (btn) btn.style.display = 'inline-block';
    return r;
  }

  window.removeSTL = function () {
    if (stlMesh) {
      robotRoot.remove(stlMesh);
      stlMesh.geometry.dispose();
      stlMesh = null;
    }
    if (robotModel) robotModel.group.visible = true;
    forgetSTL();
    var btn = document.getElementById('stl-remove-btn');
    if (btn) btn.style.display = 'none';
  };

  function loadSavedSTL() {
    var b64 = null;
    try { b64 = sessionStorage.getItem(STL_KEY); } catch (e) { return; }
    if (!b64) return;
    var r;
    try {
      var raw = atob(b64);
      var view = new Uint8Array(raw.length);
      for (var i = 0; i < raw.length; i++) view[i] = raw.charCodeAt(i);
      r = applySTL(view.buffer);
    } catch (e) {
      r = { ok: false, message: e.message };
    }
    if (!r.ok) {
      forgetSTL();
      console.warn('Saved STL could not be restored and was removed:', r.message);
    }
  }

  // ── Read-only summary for tests ──────────────────────────────────────────
  function hexOf(color, fromLinear) {
    var c = color.clone();
    if (fromLinear) c.convertLinearToSRGB();
    return '#' + c.getHexString();
  }
  function meshCount(obj) { var n = 0; if (obj) obj.traverse(function (o) { if (o.isMesh) n++; }); return n; }
  function rounded(v) { return { x: Math.round(v.x * 10) / 10, y: Math.round(v.y * 10) / 10, z: Math.round(v.z * 10) / 10 }; }
  function samplePixels() {
    renderer.render(scene, camera);
    var gl = renderer.getContext();
    var w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(4);
    var bg = [scene.background.r, scene.background.g, scene.background.b].map(function (v) { return Math.round(v * 255); });
    var differ = 0, n = 0;
    for (var i = 1; i <= 8; i++) {
      for (var j = 1; j <= 8; j++) {
        gl.readPixels(Math.floor(w * i / 9), Math.floor(h * j / 9), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        n++;
        if (Math.abs(px[0] - bg[0]) + Math.abs(px[1] - bg[1]) + Math.abs(px[2] - bg[2]) > 24) differ++;
      }
    }
    gl.readPixels(w >> 1, h >> 1, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    return { samples: n, differ: differ, centre: [px[0], px[1], px[2]], background: bg };
  }

  window.RT3D = Object.freeze({
    stats: function (opts) {
      var out = {
        state: state, contextLost: contextLost, viewMode: viewMode, camera: camMode,
        alliance: alliance, tier: tier, unavailable: state === 'unavailable' ? unavailableMsg : null
      };
      if (state !== 'ready') return out;
      var mat = function (role) { return hexOf(palette.material(role).color, true); };
      out.pixelRatio = renderer.getPixelRatio();
      out.shadows = renderer.shadowMap.enabled ? (renderer.shadowMap.type === THREE.BasicShadowMap ? 'basic' : 'soft') : 'off';
      out.shadowMapSize = renderer.shadowMap.enabled ? lights.key.shadow.mapSize.x : 0;
      out.rollers = !!(robotModel && robotModel.rollersShown);
      out.robotSize = robotModel ? robotModel.size : null;
      out.stl = !!stlMesh;
      out.meshes = { robot: robotModel ? robotModel.meshCount() : 0, field: meshCount(fieldGroup), overlay: overlay ? overlay.meshCount() : 0, scene: meshCount(scene) };
      out.instancedRollers = robotModel ? robotModel.rollers.count : 0;
      out.wheelAngles = { fl: wheelAngles.fl, fr: wheelAngles.fr, bl: wheelAngles.bl, br: wheelAngles.br };
      out.colours = {
        background: hexOf(scene.background, false), fog: hexOf(fog.color, false),
        frame: mat('frame'), hiveCellRed: mat('hiveCellRed'), hiveCellBlue: mat('hiveCellBlue'),
        flower: mat('flower'), wall: mat('wall'), ground: mat('ground'), floor: floorColours, path: mat('path'),
        bumper: robotModel && robotModel.bumper ? hexOf(robotModel.bumper.children.length ? robotModel.bumper.children[0].material.color : robotModel.bumper.material.color, true) : null,
        keyLight: hexOf(lights.key.color, true), skyLight: hexOf(lights.hemi.color, true)
      };
      out.cameraPosition = rounded(camera.position);
      out.cameraTarget = lastTarget ? rounded(lastTarget) : null;
      out.fov = camera.fov;
      out.overlay = overlay ? { level: overlay.spec.id, key: overlayKey, checkpoints: overlay.checkpoints.length, states: overlay.states(), ghost: overlay.ghost.visible, ghostOpacity: overlay.ghostOpacity(),
        pbGhost: overlay.pbGhost.visible, pbGhostOpacity: overlay.pbGhostOpacity() } : null;
      // where the robot and the next checkpoint fall in the view (normalised device coords, −1..1)
      camera.updateMatrixWorld();
      var ndc = function (x, y, z) { var v = new THREE.Vector3(x, y, z).project(camera); return { x: Math.round(v.x * 1000) / 1000, y: Math.round(v.y * 1000) / 1000, inFront: v.z < 1 }; };
      out.projected = { robot: ndc(bot.x * FT, 7, -bot.y * FT) };
      if (overlay && typeof lvl !== 'undefined' && lvl.nextCp < overlay.spec.checkpoints.length) {
        var cp = overlay.spec.checkpoints[lvl.nextCp];
        out.projected.nextCheckpoint = ndc(cp.x, 0, cp.z);
      }
      out.frames = {};
      Object.keys(frames).forEach(function (k) {
        var a = frames[k];
        out.frames[k] = { n: a.length, p50: FM.percentile(a, 0.5), p90: FM.percentile(a, 0.9) };
      });
      out.renderedFrames = renderedFrames;
      out.ladder = { changes: ladder.changes.slice(), floor: ladder.floor, lowest: ladder.maxTier, pinned: typeof window.RT_3D_PIN_TIER === 'number' };
      if (opts && opts.pixels) out.pixels = samplePixels();
      return out;
    }
  });
})();
