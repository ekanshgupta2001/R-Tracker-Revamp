// ── R-Tracker TeleOp — 3D models (field elements, robot, level overlay) ────────
// Everything with a shape that the 3D view (js/teleop/view3d.js) draws: the robot,
// the HIVE and the four FLOWERS, the perimeter, the tiles and tape, and a level's path. DOM-free: the
// specs are numbers in inches, the builders take THREE and a palette and read no
// DOM or CSS, and the helpers are pure, so tests/field-models.test.js runs all of
// it in a Node vm with the vendored three.js.
//
// Units are inches. World: +x east, +y up, +z south, origin at the field centre on
// the tiles; a 2D point (x, y) in feet is (x·12, 0, −y·12). Robot frame: +x right,
// +y up, −z forward; the robot group turns by rotation.y = −heading (heading in
// degrees clockwise from north, as in js/teleop/drive.js).
//
// Colours: every material belongs to a role (ROLES), each role is a CSS token in
// css/global.css. makePalette() turns token colours (sRGB, as parseCssColor gives
// them) into materials in linear space for the renderer's sRGB output, and
// palette.update() re-colours them in place on a theme change.
//
// Exposes window.RTFieldModels.
(function (root) {
  'use strict';

  var FT = 12;            // inches per foot
  var FIELD_IN = 144;
  var HALF_IN = FIELD_IN / 2;

  // ── Colour roles → CSS tokens ─────────────────────────────────────────────
  var ROLES = {
    field: '--sim-field',                 // tint over the painted tiles (white = as painted)
    wall: '--sim-wall',                   // clear polycarbonate panels
    wallFrame: '--sim-wall-frame',        // perimeter top and bottom rails
    post: '--sim-post',                   // perimeter corner posts
    frame: '--sim-frame',                 // HIVE frame, tubes, FLOWER uprights: bare aluminium
    casting: '--sim-casting',             // black moulded parts
    steel: '--sim-steel',                 // bolts, axles
    arm: '--sim-arm',                     // HIVE pivot plates
    rod: '--sim-rod',                     // the rods at the CELL's shoulders
    sign: '--sim-sign', letterInk: '--sim-letter-ink',
    hiveAccent: '--sim-hive-accent',      // the sign's honeycomb
    hiveCellRed: '--sim-hive-cell-red',
    hiveCellBlue: '--sim-hive-cell-blue',
    cellSkin: '--sim-cell-skin',          // the CELL's clear sheets
    tagWhite: '--sim-tag-white', tagBlack: '--sim-tag-black',
    flower: '--sim-flower',               // FLOWER top ring
    flowerBase: '--sim-flower-base',      // middle and bottom rings, wall bracket
    stem: '--sim-stem', backstop: '--sim-backstop',
    pollen: '--sim-pollen', pollenHole: '--sim-pollen-hole',
    nectarRed: '--sim-nectar-red', nectarRedHole: '--sim-nectar-red-hole',
    nectarBlue: '--sim-nectar-blue', nectarBlueHole: '--sim-nectar-blue-hole',
    tapeRed: '--sim-tape-red', tapeBlue: '--sim-tape-blue',
    ground: '--sim-ground',               // the floor outside the field
    wheel: '--sim-wheel',                 // wheel hubs and side plates
    roller: '--sim-roller',               // mecanum rollers, plain tyres
    hub: '--sim-hub',                     // camera body
    robotPlate: '--sim-robot-plate', print: '--sim-print', channel: '--sim-channel', sprocket: '--sim-sprocket', bracket: '--sim-bracket',
    motor: '--sim-motor', flywheel: '--sim-flywheel',
    plateText: '--sim-plate-text',
    allianceRed: '--sim-alliance-red',    // the robot's number plates
    allianceBlue: '--sim-alliance-blue',
    stl: '--sim-stl',                     // an uploaded robot model
    path: '--sim-path',                   // level overlay
    corridor: '--sim-corridor',
    cpPending: '--sim-checkpoint',
    cpTarget: '--sim-checkpoint-target',
    cpDone: '--sim-checkpoint-done',
    ghost: '--sim-ghost',                 // the pace ghost (par pace along the path)
    ghostPb: '--sim-ghost-pb'             // the personal-best ghost (js/teleop/ghost.js)
  };
  var LIGHT_TOKENS = { key: '--sim-light-key', sky: '--sim-light-sky', ground: '--sim-light-ground', ambient: '--sim-light-ambient' };
  // Sim tokens used outside the 3D scene: the checkpoint split chip on the level HUD (css/teleop.css).
  var RESERVED_TOKENS = ['--sim-split-ahead', '--sim-split-behind'];

  // Surface per role. view3d.js lights the scene with a small environment map, which is what
  // the metal parts reflect.
  var SURFACES = {
    field: { roughness: 0.95 },
    wall: { roughness: 0.12, metalness: 0.05 },
    wallFrame: { roughness: 0.45, metalness: 0.25 },
    post: { roughness: 0.45, metalness: 0.25 },
    frame: { roughness: 0.4, metalness: 0.4 },
    casting: { roughness: 0.62 },
    steel: { roughness: 0.3, metalness: 0.85 },
    arm: { roughness: 0.4, metalness: 0.4 },
    rod: { roughness: 0.4, metalness: 0.5 },
    sign: { roughness: 0.45 }, letterInk: { roughness: 0.5 },
    hiveAccent: { roughness: 0.45 },
    hiveCellRed: { roughness: 0.42 },
    hiveCellBlue: { roughness: 0.42 },
    cellSkin: { roughness: 0.08, side: 'double' },
    tagWhite: { roughness: 0.7, side: 'double' }, tagBlack: { roughness: 0.7, side: 'double' },
    flower: { roughness: 0.45 }, flowerBase: { roughness: 0.6 }, stem: { roughness: 0.32 }, backstop: { roughness: 0.45 },
    pollen: { roughness: 0.42 }, pollenHole: { roughness: 1 },
    nectarRed: { roughness: 0.42 }, nectarRedHole: { roughness: 1 },
    nectarBlue: { roughness: 0.42 }, nectarBlueHole: { roughness: 1 },
    tapeRed: { roughness: 0.85, offset: 1 }, tapeBlue: { roughness: 0.85, offset: 1 },
    ground: { roughness: 1 },
    robotPlate: { roughness: 0.42, metalness: 0.15 }, print: { roughness: 0.6 }, channel: { roughness: 0.42, metalness: 0.35 }, sprocket: { roughness: 0.4, metalness: 0.3 }, bracket: { roughness: 0.5 },
    motor: { roughness: 0.35, metalness: 0.4 }, flywheel: { roughness: 0.75 }, plateText: { roughness: 0.5 },
    wheel: { roughness: 0.5, metalness: 0.2 },
    roller: { roughness: 0.85 },
    hub: { roughness: 0.6, metalness: 0.1 },
    allianceRed: { roughness: 0.6 },
    allianceBlue: { roughness: 0.6 },
    stl: { roughness: 0.5, metalness: 0.2 },
    // Overlay: unlit, drawn over the tiles. Stencil keeps overlapping corridor (or
    // path) pieces from stacking their alpha where segments meet.
    path: { basic: true, stencil: 2, offset: 2 },
    corridor: { basic: true, stencil: 1, offset: 1 },
    cpPending: { basic: true, offset: 3, side: 'double' },
    cpTarget: { basic: true, offset: 3, side: 'double' },
    cpDone: { basic: true, offset: 3, side: 'double' },
    ghost: { basic: true },
    ghostPb: { basic: true }
  };

  // ── Colours ───────────────────────────────────────────────────────────────
  // A CSS colour as the browser gives a custom property back: hex (#rgb, #rgba,
  // #rrggbb, #rrggbbaa) or rgb()/rgba() with commas or spaces (and "/ alpha").
  // Returns { r, g, b, a } with r, g, b in 0..1 (sRGB) and a in 0..1, or null.
  function parseCssColor(input) {
    if (typeof input !== 'string') return null;
    var s = input.trim().toLowerCase();
    if (!s) return null;
    if (s === 'transparent') return { r: 0, g: 0, b: 0, a: 0 };
    if (s.charAt(0) === '#') {
      var h = s.slice(1);
      if (!/^[0-9a-f]+$/.test(h) || [3, 4, 6, 8].indexOf(h.length) === -1) return null;
      if (h.length <= 4) h = h.split('').map(function (c) { return c + c; }).join('');
      var byte = function (i) { return parseInt(h.slice(i, i + 2), 16) / 255; };
      return { r: byte(0), g: byte(2), b: byte(4), a: h.length === 8 ? byte(6) : 1 };
    }
    var m = /^rgba?\((.*)\)$/.exec(s);
    if (!m) return null;
    var body = m[1].trim(), alpha = '1', comps;
    var slash = body.split('/');
    if (slash.length > 2) return null;
    if (slash.length === 2) {
      comps = slash[0].trim().split(/[\s,]+/);
      alpha = slash[1].trim();
    } else {
      comps = body.split(/\s*,\s*|\s+/);
      if (comps.length === 4) alpha = comps.pop();
    }
    if (comps.length !== 3) return null;
    function channel(c) {
      if (!/^-?[\d.]+%?$/.test(c)) return NaN;
      var v = parseFloat(c);
      return /%$/.test(c) ? v / 100 : v / 255;
    }
    function unit(v) { return Math.max(0, Math.min(1, v)); }
    var rgb = comps.map(channel);
    var a = /^-?[\d.]+%$/.test(alpha) ? parseFloat(alpha) / 100 : (/^-?[\d.]+$/.test(alpha) ? parseFloat(alpha) : NaN);
    if (rgb.some(isNaN) || isNaN(a)) return null;
    return { r: unit(rgb[0]), g: unit(rgb[1]), b: unit(rgb[2]), a: unit(a) };
  }

  var NEUTRAL = { r: 0.5, g: 0.5, b: 0.5, a: 1 };   // a role whose token is missing

  // Materials by role, coloured from token colours. Builders ask palette.material(role);
  // update(colours) re-colours every material made so far (a theme change), so meshes
  // never need rebuilding. Colours are converted sRGB → linear: the renderer writes
  // sRGB (outputEncoding), so a material shows exactly its token under white light.
  function makePalette(THREE, colours) {
    var mats = {};
    var cols = colours || {};
    function colourOf(role) { return cols[role] || NEUTRAL; }
    function paint(m, c) {
      m.color.setRGB(c.r, c.g, c.b);
      if (m.color.convertSRGBToLinear) m.color.convertSRGBToLinear();
      m.userData.baseOpacity = c.a;
      var see = c.a < 1 || !!m.userData.alwaysTransparent;
      if (m.transparent !== see) { m.transparent = see; m.needsUpdate = true; }
      m.opacity = c.a;
      m.depthWrite = !see;
    }
    function create(role) {
      var sf = SURFACES[role] || {};
      var side = sf.side === 'double' ? THREE.DoubleSide : THREE.FrontSide;
      var m = sf.basic ? new THREE.MeshBasicMaterial({ side: side })
                       : new THREE.MeshStandardMaterial({ side: side, roughness: sf.roughness === undefined ? 0.6 : sf.roughness, metalness: sf.metalness || 0 });
      if (sf.stencil) {
        m.stencilWrite = true;
        m.stencilRef = sf.stencil;
        m.stencilFunc = THREE.NotEqualStencilFunc;
        m.stencilZPass = THREE.ReplaceStencilOp;
      }
      if (sf.offset) {
        m.polygonOffset = true;
        m.polygonOffsetFactor = -sf.offset;
        m.polygonOffsetUnits = -sf.offset * 2;
      }
      if (sf.basic) m.userData.alwaysTransparent = true;   // overlays always blend over the tiles
      m.userData.role = role;
      paint(m, colourOf(role));
      return m;
    }
    return {
      material: function (role) {
        if (!mats[role]) mats[role] = create(role);
        return mats[role];
      },
      colour: function (role) { return colourOf(role); },
      update: function (colours2) {
        cols = colours2 || {};
        Object.keys(mats).forEach(function (r) { paint(mats[r], colourOf(r)); });
      },
      materials: function () { return Object.keys(mats).map(function (r) { return mats[r]; }); },
      dispose: function () { Object.keys(mats).forEach(function (r) { mats[r].dispose(); }); mats = {}; }
    };
  }

  // ── Small geometry helpers ────────────────────────────────────────────────
  function boxMesh(THREE, palette, role, min, max) {
    var g = new THREE.BoxGeometry(max[0] - min[0], max[1] - min[1], max[2] - min[2]);
    var m = new THREE.Mesh(g, palette.material(role));
    m.position.set((min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2);
    return m;
  }
  // An object's world-space box. three r128's Box3.setFromObject ignores InstancedMesh
  // instance matrices; this one includes every instance. visibleOnly skips hidden parts.
  function objectBox(THREE, rootObj, visibleOnly) {
    rootObj.updateMatrixWorld(true);
    var box = new THREE.Box3(), m = new THREE.Matrix4(), v = new THREE.Vector3();
    function shown(o) { for (var p = o; p; p = p.parent) { if (!p.visible) return false; if (p === rootObj) break; } return true; }
    function addVertices(geo, matrix) {
      var pos = geo.attributes && geo.attributes.position;
      if (!pos) return;
      for (var k = 0; k < pos.count; k++) box.expandByPoint(v.fromBufferAttribute(pos, k).applyMatrix4(matrix));
    }
    rootObj.traverse(function (o) {
      if (!o.isMesh || !o.geometry) return;
      if (visibleOnly && !shown(o)) return;
      if (o.isInstancedMesh) {
        for (var i = 0; i < o.count; i++) {
          o.getMatrixAt(i, m);
          m.premultiply(o.matrixWorld);
          addVertices(o.geometry, m);
        }
      } else addVertices(o.geometry, o.matrixWorld);
    });
    return box;
  }

  // ── Parts kit ─────────────────────────────────────────────────────────────
  // Collects geometry by colour role and emits ONE merged mesh per role, so a detailed
  // element costs a handful of draw calls. Everything is placed with a matrix.
  function makeKit(THREE, palette) {
    var bins = {};
    var kit = {
      add: function (role, geo, matrix) {
        if (matrix) geo.applyMatrix4(matrix);
        (bins[role] || (bins[role] = [])).push(geo);
      },
      box: function (role, min, max, matrix) {
        var g = new THREE.BoxGeometry(max[0] - min[0], max[1] - min[1], max[2] - min[2]);
        g.translate((min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2);
        kit.add(role, g, matrix);
      },
      // a square tube (w along `side`, h across it) from point a to point b
      tube: function (role, a, b, w, h, side, matrix) {
        var A = new THREE.Vector3(a[0], a[1], a[2]), B = new THREE.Vector3(b[0], b[1], b[2]);
        var dir = B.clone().sub(A), len = dir.length();
        var ez = dir.normalize();
        var ex = new THREE.Vector3(side[0], side[1], side[2]);
        ex.addScaledVector(ez, -ex.dot(ez)).normalize();
        var ey = new THREE.Vector3().crossVectors(ez, ex);
        var m = new THREE.Matrix4().makeBasis(ex, ey, ez).setPosition(A.add(B).multiplyScalar(0.5));
        var g = new THREE.BoxGeometry(w, h, len);
        g.applyMatrix4(m);
        kit.add(role, g, matrix);
      },
      // a round bar from a to b
      rod: function (role, a, b, r0, r1, seg, matrix) {
        var A = new THREE.Vector3(a[0], a[1], a[2]), B = new THREE.Vector3(b[0], b[1], b[2]);
        var d = B.clone().sub(A), len = d.length();
        var g = new THREE.CylinderGeometry(r1, r0, len, seg || 16);
        g.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(
          new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())));
        g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
        kit.add(role, g, matrix);
      },
      // an outline (Shape in x/y) extruded `depth` along +z
      plate: function (role, shape, depth, matrix) {
        kit.add(role, new THREE.ExtrudeGeometry(shape, { depth: depth, bevelEnabled: false, steps: 1, curveSegments: 10 }), matrix);
      },
      build: function (name) {
        var g = new THREE.Group();
        g.name = name || '';
        Object.keys(bins).forEach(function (role) {
          var m = new THREE.Mesh(mergeGeometries(THREE, bins[role]), palette.material(role));
          m.name = role;
          g.add(m);
        });
        return g;
      }
    };
    return kit;
  }

  function mergeGeometries(THREE, list) {
    var nv = 0, ni = 0;
    list.forEach(function (g) { nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; });
    var pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), idx = new Uint32Array(ni), v = 0, k = 0;
    list.forEach(function (g) {
      var n = g.attributes.position.count, i;
      pos.set(g.attributes.position.array, v * 3);
      nor.set(g.attributes.normal.array, v * 3);
      if (g.index) for (i = 0; i < g.index.count; i++) idx[k++] = g.index.array[i] + v;
      else for (i = 0; i < n; i++) idx[k++] = i + v;
      v += n;
      g.dispose();
    });
    var out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    out.setIndex(new THREE.BufferAttribute(idx, 1));
    return out;
  }

  // A closed outline with rounded corners. pts: [x, y, radius].
  function roundedPath(THREE, Ctor, pts) {
    var p = new Ctor(), n = pts.length;
    pts.forEach(function (c, i) {
      var a = pts[(i + n - 1) % n], b = pts[(i + 1) % n], r = c[2] || 0;
      var la = Math.hypot(a[0] - c[0], a[1] - c[1]), lb = Math.hypot(b[0] - c[0], b[1] - c[1]);
      var s = [c[0] + (a[0] - c[0]) * r / la, c[1] + (a[1] - c[1]) * r / la];
      var e = [c[0] + (b[0] - c[0]) * r / lb, c[1] + (b[1] - c[1]) * r / lb];
      if (i === 0) p.moveTo(s[0], s[1]); else p.lineTo(s[0], s[1]);
      if (r > 0) p.quadraticCurveTo(c[0], c[1], e[0], e[1]);
    });
    p.closePath();
    return p;
  }

  // Plain block lettering drawn as strokes (glyph box 0.7 × 1), for the frame's sign and
  // the robot's number plates. Our own letters: not the game's or FIRST's logo artwork.
  var GLYPHS = {
    B: { w: 0.66, s: [[[0, 0], [0, 1], [0.48, 1], [0.64, 0.86], [0.64, 0.66], [0.48, 0.52], [0, 0.52]], [[0.48, 0.52], [0.66, 0.38], [0.66, 0.14], [0.5, 0], [0, 0]]] },
    I: { w: 0, s: [[[0, 0], [0, 1]]] },
    O: { w: 0.68, s: [[[0.18, 0], [0, 0.18], [0, 0.82], [0.18, 1], [0.5, 1], [0.68, 0.82], [0.68, 0.18], [0.5, 0], [0.18, 0]]] },
    U: { w: 0.66, s: [[[0, 1], [0, 0.18], [0.18, 0], [0.48, 0], [0.66, 0.18], [0.66, 1]]] },
    Z: { w: 0.62, s: [[[0, 1], [0.62, 1], [0, 0], [0.62, 0]]] },
    0: { w: 0.6, s: [[[0.16, 0], [0, 0.18], [0, 0.82], [0.16, 1], [0.44, 1], [0.6, 0.82], [0.6, 0.18], [0.44, 0], [0.16, 0]]] },
    2: { w: 0.6, s: [[[0, 0.82], [0.16, 1], [0.44, 1], [0.6, 0.84], [0.6, 0.64], [0, 0], [0.6, 0]]] },
    5: { w: 0.6, s: [[[0.58, 1], [0.03, 1], [0, 0.56], [0.42, 0.6], [0.6, 0.44], [0.6, 0.16], [0.44, 0], [0.16, 0], [0, 0.14]]] },
    7: { w: 0.6, s: [[[0, 1], [0.6, 1], [0.22, 0]]] }
  };
  // Text centred on the origin of the x/y plane, facing +z.
  function letters(THREE, kit, role, text, height, weight, matrix) {
    var gap = weight + 0.14, total = 0, r = weight / 2;
    var chars = text.split('').map(function (c) { return GLYPHS[c]; }).filter(Boolean);
    chars.forEach(function (g, i) { total += g.w + (i ? gap : 0); });
    var x = -total / 2;
    function put(g) { g.scale(height, height, 1); kit.add(role, g, matrix); }
    chars.forEach(function (g) {
      g.s.forEach(function (line) {
        line.forEach(function (p, i) {
          var c = new THREE.CircleGeometry(r, 10);
          c.translate(x + p[0], p[1] - 0.5, 0);
          put(c);
          if (!i) return;
          var q = line[i - 1], dx = p[0] - q[0], dy = p[1] - q[1];
          var b = new THREE.PlaneGeometry(Math.hypot(dx, dy), weight);
          b.rotateZ(Math.atan2(dy, dx));
          b.translate(x + (p[0] + q[0]) / 2, (p[1] + q[1]) / 2 - 0.5, 0);
          put(b);
        });
      });
      x += g.w + gap;
    });
  }

  // ── Field elements ────────────────────────────────────────────────────────
  // A collision zone (js/teleop/robot.js: feet from the centre, +y north, height in
  // inches) as a world box in inches.
  function zoneBox(zone) {
    return {
      minX: (zone.x - zone.w / 2) * FT, maxX: (zone.x + zone.w / 2) * FT,
      minY: 0, maxY: zone.height || 6,
      minZ: -(zone.y + zone.h / 2) * FT, maxZ: -(zone.y - zone.h / 2) * FT
    };
  }

  // Sources for every number below: BIOBUZZ Competition Manual §9 (Figures 9-1 to 9-17),
  // the Event Field Setup Guide (§8 tape, §9 hives, §11 staging) and the Initial Field
  // Element Assembly Guide. "fig" = scaled off a dimensioned figure, ± 0.3 in.
  // Which way round: the audience is EAST (+x), the red alliance area SOUTH, blue NORTH.
  var HIVE = {
    baseX: 38.95, baseZ: 49.46,        // frame depth × width at the tiles (Fig 9-8)
    pivotY: 43.95,                     // pivot axis above the tiles (Fig 9-8)
    pivotZ: 12.75,                     // HIVE centre to centre 25.5 (Fig 9-10)
    tilt: 30,                          // degrees, either way (Fig 9-10)
    reach: 42.91 / 2, gap: 18.84 / 2,  // CELL outer and inner faces from the pivot (Fig 9-9)
    cell: { w: 20, peak: 14, shoulder: 7.61, floor: -1.6, rib: 0.6, ribDepth: 0.9 },   // Fig 9-11; floor and rib: fig
    tube: 1.0, apexY: 42.2, apexX: 0.9, apexZ: 13.3,
    sign: { y: 36.8, h: 6.2, top: 28.4, bottom: 31.4 },     // fig
    overall: 66.2
  };
  // 36h11 tag bits, one byte per row (6 data bits inside a black border; 1 = white).
  var TAGS = {
    30: '3640623a284e', 31: '2c782a4e5c68', 32: '0e4c18045e04', 33: '44583e202254',
    34: '524a7e44184c', 35: '2a000656302c', 36: '7a74024c406c', 37: '163a045e6e6c',
    38: '1c72646c0462', 39: '562c50385672', 40: '4876305c7c6a', 41: '5c64081a487a',
    42: '6e5c2a204a16', 43: '501868283c36', 44: '14441c56584e', 45: '266c3e685a3e'
  };
  // First tag id of each CELL: [audience side (+x), scoring side (−x)] (manual §9.10)
  var TAG_IDS = { red: [34, 30], blue: [38, 42] };

  var FLOWER = {
    top: 21.5, backstop: 1.25,         // top ring, backstop above it (Fig 9-12)
    ringT: 0.43, holeBottom: 2.79 / 2, holeTop: 2.0,
    retrieval: 3.55,                   // open height above the bottom ring
    halfOut: 2.4, halfAlong: 2.98, corner: 2.3,   // ring outline: 2.40 to the flat; the rest fig
    pipeR: 0.53, pipeOut: 1.7, pipeAlong: 1.95,   // fig (pipes stand clear of the 4 in bore)
    wallGap: 0.35
  };
  var BALL = { pollen: 2.8 / 2, nectar: 3.6 / 2 };

  // What the chase camera must keep clear of: the zone, except that the HIVE's CELLS reach
  // further out and higher than its footprint. `under`: the height at which the camera
  // passes below it, as the robot does (the CELLS start 20 in up).
  function cameraBox(zone) {
    var b = zoneBox(zone);
    if (/^HIVE/i.test(zone.name)) return { minX: b.minX - 5, maxX: b.maxX + 5, minY: 0, maxY: HIVE.overall, minZ: b.minZ, maxZ: b.maxZ, under: 17 };
    return b;
  }

  function wallSide(zone) {
    var e = 0.05;
    if (Math.abs(zone.y + zone.h / 2 - FIELD_IN / FT / 2) < e) return 'north';
    if (Math.abs(zone.y - zone.h / 2 + FIELD_IN / FT / 2) < e) return 'south';
    if (Math.abs(zone.x + zone.w / 2 - FIELD_IN / FT / 2) < e) return 'east';
    if (Math.abs(zone.x - zone.w / 2 + FIELD_IN / FT / 2) < e) return 'west';
    return null;
  }

  function elementSpec(zone) {
    var box = zoneBox(zone);
    var kind = /^HIVE/i.test(zone.name) ? 'hive' : /^FLOWER/i.test(zone.name) ? 'flower' : 'block';
    var spec = { kind: kind, name: zone.name, box: box, height: box.maxY,
                 width: box.maxX - box.minX, depth: box.maxZ - box.minZ,
                 centre: { x: (box.minX + box.maxX) / 2, z: (box.minZ + box.maxZ) / 2 } };
    if (kind === 'flower') {
      var side = wallSide(zone);
      spec.wall = side;
      var ns = side === 'north' || side === 'south';
      spec.along = ns ? spec.width : spec.depth;     // along the wall
      spec.out = ns ? spec.depth : spec.width;       // out from the wall
    }
    return spec;
  }

  // A perforated practice ball: the shell plus dark round holes lying on it.
  var HOLES = (function () {
    var out = [], n = 26, ga = Math.PI * (3 - Math.sqrt(5));
    for (var i = 0; i < n; i++) {
      var y = 1 - (i + 0.5) * 2 / n, r = Math.sqrt(1 - y * y);
      out.push([Math.cos(i * ga) * r, y, Math.sin(i * ga) * r]);
    }
    return out;
  })();
  function ball(THREE, kit, role, x, y, z, r, spin, matrix) {
    var place = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(spin, spin * 1.7, spin * 0.6)).setPosition(x, y, z);
    if (matrix) place.premultiply(matrix);
    kit.add(role, new THREE.SphereGeometry(r, 28, 20), place);
    var q = new THREE.Quaternion(), zAxis = new THREE.Vector3(0, 0, 1), hr = r * 0.17;
    HOLES.forEach(function (h) {
      var n = new THREE.Vector3(h[0], h[1], h[2]);
      var c = new THREE.CircleGeometry(hr, 10);
      c.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(q.setFromUnitVectors(zAxis, n)).setPosition(n.multiplyScalar(r * 1.0015)));
      kit.add(role + 'Hole', c, place);
    });
  }

  // The CELL's inside outline (w across, v up from the pivot), grown by `o`.
  function cellOutline(o) {
    var C = HIVE.cell, hw = C.w / 2, y0 = C.floor, sh = y0 + C.shoulder, pk = y0 + C.peak;
    var slope = (pk - sh) / hw, lift = o * Math.sqrt(1 + slope * slope);
    var shO = pk + lift - (hw + o) * slope;
    return [[-hw - o, y0 - o, 1.5 + o], [hw + o, y0 - o, 1.5 + o], [hw + o, shO, 1.1 + o], [0, pk + lift, 1.1 + o], [-hw - o, shO, 1.1 + o]];
  }

  function buildHive(THREE, palette, spec) {
    var H = HIVE, C = H.cell, t = H.tube, kit = makeKit(THREE, palette);
    var fx = H.baseX / 2, fz = H.baseZ / 2;

    // Frame: a foot bar and two legs on each side, black corner castings, a top bar.
    [-1, 1].forEach(function (sz) {
      var zf = sz * (fz - 0.55);
      kit.box('frame', [-fx + 0.9, 0.05, zf - 0.13], [fx - 0.9, 2.1, zf + 0.13]);
      kit.box('frame', [-fx + 0.9, 0.05, Math.min(zf, zf - sz * 1.4)], [fx - 0.9, 0.2, Math.max(zf, zf - sz * 1.4)]);
      [-1, 1].forEach(function (sx) {
        var foot = [sx * (fx - 0.75), 0.6, sz * (fz - 0.9)], apex = [sx * H.apexX, H.apexY, sz * H.apexZ];
        kit.tube('frame', foot, apex, t, t, [0, 0, 1]);
        var k = 0.055, f2 = [foot[0] + (apex[0] - foot[0]) * k, foot[1] + (apex[1] - foot[1]) * k, foot[2] + (apex[2] - foot[2]) * k];
        kit.tube('casting', [foot[0], 0.05, foot[2]], f2, t + 0.42, t + 0.42, [0, 0, 1]);
        var a2 = [apex[0] + (foot[0] - apex[0]) * 0.07, apex[1] + (foot[1] - apex[1]) * 0.07, apex[2] + (foot[2] - apex[2]) * 0.07];
        kit.tube('casting', a2, apex, t + 0.36, t + 0.36, [0, 0, 1]);
      });
      // axle holder: two ears rising round the pivot
      var ear = new THREE.Shape();
      ear.moveTo(-1.7, 0); ear.lineTo(1.7, 0); ear.lineTo(0.95, 3.0); ear.lineTo(0.45, 3.6); ear.lineTo(-0.45, 3.6); ear.lineTo(-0.95, 3.0); ear.closePath();
      [-1.5, 1.05].forEach(function (dz) {
        kit.plate('casting', ear, 0.45, new THREE.Matrix4().makeTranslation(0, H.pivotY - 2.75, sz * H.pivotZ + dz));
      });
      kit.box('casting', [-1.5, H.pivotY - 3.3, sz * H.pivotZ - 1.5], [1.5, H.pivotY - 1.9, sz * H.pivotZ + 1.5]);
      kit.rod('steel', [0, H.pivotY, sz * H.pivotZ - 1.75], [0, H.pivotY, sz * H.pivotZ + 1.75], 0.3, 0.3, 12);
    });
    kit.box('frame', [-t / 2, H.pivotY - 3.1, -H.pivotZ + 1.4], [t / 2, H.pivotY - 2.1, H.pivotZ - 1.4]);

    // The sign on each slope of the frame.
    var rise = H.apexY - 0.6, run = fx - 0.75 - H.apexX, slen = Math.hypot(rise, run);
    [-1, 1].forEach(function (s) {
      var S = H.sign, sn = run / slen, cs = rise / slen;
      var cx = H.apexX + (H.apexY - S.y) * run / rise + 0.72;
      var ex = new THREE.Vector3(0, 0, -s), ey = new THREE.Vector3(-s * sn, cs, 0), ez = new THREE.Vector3().crossVectors(ex, ey);
      var M = new THREE.Matrix4().makeBasis(ex, ey, ez).setPosition(s * cx, S.y, 0);
      function at(d) { return M.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, d)); }
      var hb = S.bottom / 2, ht = S.top / 2, hh = S.h / 2;
      var panel = roundedPath(THREE, THREE.Shape, [[-hb, -hh, 0.5], [hb, -hh, 0.5], [ht, hh, 0.5], [-ht, hh, 0.5]]);
      kit.plate('sign', panel, 0.12, at(0));
      // honeycomb ends
      var R = 1.02, dx = R * Math.sqrt(3), dy = R * 1.5;
      [-1, 1].forEach(function (e) {
        var comb = new THREE.Shape();
        comb.moveTo(e * hb, -hh + 0.05); comb.lineTo(e * ht, hh - 0.05); comb.lineTo(e * (ht - 3.1), hh - 0.05); comb.lineTo(e * (ht - 3.1), -hh + 0.05); comb.closePath();
        kit.add('letterInk', new THREE.ShapeGeometry(comb), at(0.135));
        for (var row = -2; row <= 2; row++) for (var col = -1; col <= 3; col++) {
          var x = ht - 3.0 + 0.8 + col * dx + (row % 2 ? dx / 2 : 0), y = row * dy;
          var edge = ht + (hb - ht) * (hh - y) / (2 * hh);
          if (x + 0.8 > edge || x < ht - 2.4 || Math.abs(y) + R > hh + 0.15) continue;
          var hex = new THREE.CircleGeometry(R * 0.86, 6);
          hex.rotateZ(Math.PI / 6);
          hex.translate(e * x, y, 0);
          kit.add('hiveAccent', hex, at(0.15));
        }
      });
      letters(THREE, kit, 'letterInk', 'BIOBUZZ', 2.9, 0.24, at(0.14));
      [[-hb + 0.7, -hh + 0.6], [hb - 0.7, -hh + 0.6], [ht - 0.6, hh - 0.6], [-ht + 0.6, hh - 0.6]].forEach(function (p) {
        kit.rod('steel', [p[0], p[1], 0.1], [p[0], p[1], 0.32], 0.24, 0.2, 10, at(0));
      });
    });

    // The two HIVES. Local axes: u along the arm (world +x before tipping), v up, w = world z.
    [{ team: 'red', sz: 1, up: 1 }, { team: 'blue', sz: -1, up: -1 }].forEach(function (hv) {
      var rib = hv.team === 'red' ? 'hiveCellRed' : 'hiveCellBlue';
      var M = new THREE.Matrix4().makeRotationZ(hv.up * H.tilt * Math.PI / 180);
      M.setPosition(0, H.pivotY, hv.sz * H.pivotZ);
      // pivot plates: two bent flat bars either side of the tubes
      var top = [[-1.5, 0.55], [1.5, 0.55], [4.6, -1.65], [7.2, -1.65], [7.2, -2.75], [4.2, -2.75], [1.1, -0.6], [-1.1, -0.6], [-4.2, -2.75], [-7.2, -2.75], [-7.2, -1.65], [-4.6, -1.65]];
      var plate = roundedPath(THREE, THREE.Shape, top.map(function (p) { return [p[0], p[1], 0.3]; }));
      [-0.68, 0.56].forEach(function (dz) { kit.plate('arm', plate, 0.12, M.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, dz))); });
      [-1, 1].forEach(function (s) {
        [2.6, 3.6].forEach(function (u) { kit.box('casting', [s * u - 0.35, -1.9 + (3.6 - u) * 0.75, -0.55], [s * u + 0.35, -0.6 + (3.6 - u) * 0.75, 0.55], M); });
        [[5.2, -2.2], [6.6, -2.2], [1.9, -0.35]].forEach(function (p) { kit.rod('steel', [s * p[0], p[1], -0.86], [s * p[0], p[1], 0.86], 0.2, 0.2, 8, M); });
        // the CELL's base tube
        kit.box('frame', [Math.min(s * 4.9, s * (H.reach - 0.1)), -2.7, -0.5], [Math.max(s * 4.9, s * (H.reach - 0.1)), -1.7, 0.5], M);

        // two coloured ribs, the mounting boss under each
        var shape = roundedPath(THREE, THREE.Shape, cellOutline(C.rib));
        shape.holes.push(roundedPath(THREE, THREE.Path, cellOutline(0).slice().reverse()));
        var boss = roundedPath(THREE, THREE.Shape, [[-1.5, -3.2, 0.3], [1.5, -3.2, 0.3], [4.6, C.floor - 0.35, 0.1], [-4.6, C.floor - 0.35, 0.1]]);
        // shape x → w (world z), y → v, extrusion → −u: a rotation about v
        var turn = new THREE.Matrix4().makeRotationY(-Math.PI / 2);
        [H.gap, H.reach - C.ribDepth].forEach(function (u0) {
          var u1 = u0 + C.ribDepth, start = Math.max(s * u0, s * u1);
          var m = M.clone().multiply(new THREE.Matrix4().makeTranslation(start, 0, 0)).multiply(turn);
          kit.plate(rib, shape, C.ribDepth, m);
          kit.plate(rib, boss, C.ribDepth, m);
        });
        // clear skins: wrapped round the ribs, and a flat one closing the pivot end
        var pts = roundedPath(THREE, THREE.Shape, cellOutline(0.08)).getPoints(8);
        var uA = s * (H.gap + 0.1), uB = s * (H.reach - 0.1);
        var strip = new THREE.BufferGeometry(), P = [], I = [];
        pts.forEach(function (p, i) {
          P.push(uA, p.y, p.x, uB, p.y, p.x);
          if (i) { var b = i * 2; I.push(b - 2, b - 1, b, b - 1, b + 1, b); }
        });
        strip.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3));
        strip.setIndex(I);
        strip.computeVertexNormals();
        kit.add('cellSkin', strip, M);
        kit.add('cellSkin', new THREE.ShapeGeometry(roundedPath(THREE, THREE.Shape, cellOutline(0)), 6),
          M.clone().multiply(new THREE.Matrix4().makeTranslation(s * (H.gap + 0.45), 0, 0)).multiply(turn));
        // the rods at the shoulders, with their cable ties
        [-1, 1].forEach(function (q) {
          var w = q * (C.w / 2 - 0.15), v = C.floor + C.shoulder - 0.1;
          kit.rod('rod', [s * (H.gap + 0.5), v, w], [s * (H.reach - 0.5), v, w], 0.24, 0.24, 8, M);
          [3.2, 6, 8.8].forEach(function (d) { kit.rod(rib, [s * (H.gap + d - 0.09), v, w], [s * (H.gap + d + 0.09), v, w], 0.36, 0.36, 10, M); });
        });
        // AprilTag cluster under the floor, facing the tiles, colour strip toward the pivot
        var ids = TAG_IDS[hv.team][s > 0 ? 0 : 1];
        var sx = new THREE.Vector3(0, 0, -s), sy = new THREE.Vector3(s, 0, 0), sn2 = new THREE.Vector3(0, -1, 0);
        var St = M.clone().multiply(new THREE.Matrix4().makeBasis(sx, sy, sn2).setPosition(s * (H.gap + 4.0), C.floor - 0.11, 0));
        function quad(role, x0, y0, x1, y1, lift) {
          var g = new THREE.PlaneGeometry(x1 - x0, y1 - y0);
          g.translate((x0 + x1) / 2, (y0 + y1) / 2, lift);
          kit.add(role, g, St);
        }
        quad('tagWhite', -8.5, -2.1, 8.5, 2.55, 0);
        quad(rib, -8.5, -2.6, 8.5, -2.1, 0);
        [-6.55, -2.8, 2.8, 6.55].forEach(function (cx, k) {
          var hex = TAGS[ids + k], c = 3.25 / 8, x0 = cx - 1.625, yTop = 0.25 + 1.625;
          for (var r = 0; r < 8; r++) {
            var bits = r === 0 || r === 7 ? 0 : parseInt(hex.substr((r - 1) * 2, 2), 16), from = -1;
            for (var j = 0; j <= 8; j++) {
              var black = j < 8 && !((bits >> (7 - j)) & 1);
              if (black && from < 0) from = j;
              if (!black && from >= 0) { quad('tagBlack', x0 + from * c, yTop - (r + 1) * c, x0 + j * c, yTop - r * c, 0.02); from = -1; }
            }
          }
        });
        // three NECTAR start in the raised CELL, against its back and its outer side wall
        if (s === hv.up) {
          for (var n = 0; n < 3; n++) {
            var rr = BALL.nectar;
            ball(THREE, kit, hv.team === 'red' ? 'nectarRed' : 'nectarBlue',
              s * (H.gap + 0.55 + rr), C.floor + rr + 0.05, hv.sz * (C.w / 2 - 0.25 - rr - n * (2 * rr + 0.05)), rr, n * 1.3 + 0.4, M);
          }
        }
      });
    });
    var g = kit.build('hive');
    g.position.set(spec.centre.x, 0, spec.centre.z);
    return g;
  }

  function buildFlower(THREE, palette, spec) {
    var F = FLOWER, kit = makeKit(THREE, palette);
    // local axes: x along the wall, z out from it; the bore's centre is `c` from the wall
    var c = F.wallGap + F.halfOut;
    var flat = new THREE.Matrix4().makeRotationX(-Math.PI / 2);   // shape (x, y) → (x, up, −y)
    function ring(role, holeR, y, t) {
      var o = F.halfOut, a = F.halfAlong, k = F.corner;
      var sh = roundedPath(THREE, THREE.Shape, [[-k, -o, 0.4], [k, -o, 0.4], [a, 0, 0.4], [k, o, 0.4], [-k, o, 0.4], [-a, 0, 0.4]]);
      var h = new THREE.Path();
      h.absarc(0, 0, holeR, 0, Math.PI * 2, true);
      sh.holes.push(h);
      kit.add(role, new THREE.ExtrudeGeometry(sh, { depth: t, bevelEnabled: false, curveSegments: 28 }), new THREE.Matrix4().makeTranslation(0, y, c).multiply(flat));
    }
    var mid = F.ringT + F.retrieval;
    ring('flowerBase', F.holeBottom, 0, F.ringT);
    ring('flowerBase', F.holeTop, mid, 0.32);
    ring('flower', F.holeTop, F.top - 0.34, 0.34);
    [-1, 1].forEach(function (sx) {
      [-1, 1].forEach(function (sz) {
        var x = sx * F.pipeAlong, z = c + sz * F.pipeOut;
        kit.rod('stem', [x, mid + 0.3, z], [x, F.top - 0.3, z], F.pipeR, F.pipeR, 20);
        kit.rod('flowerBase', [x, mid + 0.3, z], [x, mid + 1.35, z], F.pipeR + 0.17, F.pipeR + 0.13, 20);
        kit.rod('flower', [x, F.top - 1.35, z], [x, F.top - 0.3, z], F.pipeR + 0.1, F.pipeR + 0.17, 20);
      });
      // square uprights on the wall side only: the front stays open for the robot
      kit.box('frame', [sx * 1.9 - 0.5, F.ringT, 0.2 + F.wallGap], [sx * 1.9 + 0.5, mid, 1.15 + F.wallGap]);
      kit.rod('frame', [sx * 2.35, F.top, c - 0.75], [sx * 2.35, F.top + 1.05, c - 0.75], 0.17, 0.17, 10);
    });
    // backstop: a bent purple strip round the wall side
    var bs = [[-2.35, -0.75], [-0.95, -2.2], [0.95, -2.2], [2.35, -0.75]];
    for (var i = 0; i < 3; i++) {
      kit.tube('backstop', [bs[i][0], F.top + F.backstop - 0.12, c + bs[i][1]], [bs[i + 1][0], F.top + F.backstop - 0.12, c + bs[i + 1][1]], 0.5, 0.24, [0, 1, 0].map(function (v, k) { return k === 1 ? 0 : (k === 0 ? -(bs[i + 1][1] - bs[i][1]) : (bs[i + 1][0] - bs[i][0])); }));
    }
    bs.forEach(function (p) { kit.rod('backstop', [p[0], F.top + F.backstop - 0.24, c + p[1]], [p[0], F.top + F.backstop, c + p[1]], 0.25, 0.25, 12); });
    // the bracket that hooks over the wall
    kit.box('flowerBase', [-2.6, PERIMETER.height, -1.25], [2.6, PERIMETER.height + 0.3, c - F.pipeOut + 0.2]);
    [-1, 1].forEach(function (sx) { kit.rod('flowerBase', [sx * F.pipeAlong, PERIMETER.height - 0.2, c - F.pipeOut], [sx * F.pipeAlong, PERIMETER.height + 0.5, c - F.pipeOut], F.pipeR + 0.2, F.pipeR + 0.2, 16); });
    // four POLLEN stacked in the column, zig-zagging as they settle
    var r = BALL.pollen, dy = Math.sqrt(4 * r * r - 0.9 * 0.9), off = [0, 0.4, -0.45, 0.4];
    for (var n = 0; n < 4; n++) ball(THREE, kit, 'pollen', off[n], r + n * dy, c + off[(n + 1) % 4] * 0.4, r, n * 1.1 + spec.centre.x);

    var g = kit.build('flower');
    var b = spec.box;
    g.rotation.y = { north: 0, south: Math.PI, east: -Math.PI / 2, west: Math.PI / 2 }[spec.wall] || 0;
    var pos = {
      north: [spec.centre.x, b.minZ], south: [spec.centre.x, b.maxZ],
      east: [b.maxX, spec.centre.z], west: [b.minX, spec.centre.z]
    }[spec.wall] || [spec.centre.x, spec.centre.z];
    g.position.set(pos[0], 0, pos[1]);
    return g;
  }

  // One collision zone as a game element (plain merged meshes: no InstancedMesh).
  function buildElement(THREE, palette, zone) {
    var spec = elementSpec(zone);
    var g = spec.kind === 'hive' ? buildHive(THREE, palette, spec)
          : spec.kind === 'flower' && spec.wall ? buildFlower(THREE, palette, spec)
          : (function () {
              var grp = new THREE.Group();
              grp.add(boxMesh(THREE, palette, 'frame', [spec.box.minX, 0, spec.box.minZ], [spec.box.maxX, spec.height, spec.box.maxZ]));
              return grp;
            })();
    g.name = zone.name;
    g.userData.zone = zone;
    g.userData.kind = spec.kind;
    return finish(g);
  }
  // Clear sheets let the light through; everything else casts and receives shadows.
  function finish(g) {
    g.traverse(function (o) {
      if (!o.isMesh) return;
      var clear = o.name === 'cellSkin' || o.name === 'wall';
      o.castShadow = !clear;
      o.receiveShadow = !clear;
      if (clear) o.renderOrder = 2;
    });
    return g;
  }

  // ── Floor markings, staged balls, trays ───────────────────────────────────
  // Tape: LOADING ZONES 23 × 11 in, GARDENS 23 × 2 in, ALLIANCE AREAS 97 × 54 in outside
  // the walls (manual §9.4, setup guide §8). Balls: setup guide §11.
  var TAPE_Y = 0.04;
  function buildMarkings(THREE, palette) {
    var kit = makeKit(THREE, palette), a = HALF_IN, floor = -TILE.thick;
    function strip(role, x0, z0, x1, z1, y) {
      var g = new THREE.PlaneGeometry(Math.abs(x1 - x0), Math.abs(z1 - z0));
      g.rotateX(-Math.PI / 2);
      g.translate((x0 + x1) / 2, y, (z0 + z1) / 2);
      kit.add(role, g);
    }
    // one alliance, drawn for red (south wall, z = +a) and turned half round for blue
    [{ role: 'tapeRed', nectar: 'nectarRed', s: 1 }, { role: 'tapeBlue', nectar: 'nectarBlue', s: -1 }].forEach(function (t) {
      var s = t.s;
      function S(x0, z0, x1, z1, y) { strip(t.role, s * x0, s * z0, s * x1, s * z1, y === undefined ? TAPE_Y : y); }
      // loading zone: second tile from the scoring-side corner, 11 in out of the wall
      S(-47.5, a, -46.5, a - 11); S(-25.5, a, -24.5, a - 11); S(-47.5, a - 11, -24.5, a - 10);
      // garden: along the audience wall in this alliance's corner
      S(a - 2, a - 0.5, a, a - 23.5);
      // alliance area outside the wall
      S(-49, a + 3, -47, a + 57, floor + 0.05); S(47, a + 3, 49, a + 57, floor + 0.05); S(-49, a + 55, 49, a + 57, floor + 0.05);
      var r = BALL.pollen, i;
      for (i = 0; i < 4; i++) ball(THREE, kit, 'pollen', s * (a - r - 0.05), r + 0.05, s * (a - r - 0.05 - i * (2 * r + 0.04)), r, i * 0.9 + s);
      // scoring element tray on the floor by the wall: 5 NECTAR and 8 POLLEN
      var cx = s * 0, cz = s * (a + 9), w = 10.5, d = 5.2, y0 = floor;
      kit.box('casting', [cx - w, y0, cz - d], [cx + w, y0 + 0.2, cz + d]);
      [[-w, -d, w, -d + 0.2], [-w, d - 0.2, w, d], [-w, -d, -w + 0.2, d], [w - 0.2, -d, w, d]].forEach(function (b) {
        kit.box('casting', [cx + b[0], y0, cz + b[1]], [cx + b[2], y0 + 3, cz + b[3]]);
      });
      var n = BALL.nectar;
      for (i = 0; i < 5; i++) ball(THREE, kit, t.nectar, cx - 7.6 + i * 3.8, y0 + n + 0.2, cz + s * 2.6, n, i + 0.3);
      for (i = 0; i < 8; i++) ball(THREE, kit, 'pollen', cx - 8.2 + (i % 6) * 2.95 + (i > 5 ? 4.4 : 0), y0 + r + 0.2 + (i > 5 ? 2.3 : 0), cz - s * (i > 5 ? 2.1 : 3.2), r, i * 0.7);
    });
    return finish(kit.build('markings'));
  }

  // ── Tiles ─────────────────────────────────────────────────────────────────
  // 36 grey foam tiles, 24 × 24 × 0.59 in, interlocking. Drawn into a 2D context (view3d.js
  // makes the texture) so the 3D floor is the bare field and not a picture of the game.
  var TILE = { size: 24, thick: 0.59, tab: 1.0, teeth: 8 };
  // colours: { tile, seam, light } as CSS strings. Deterministic: same floor every time.
  function paintTiles(ctx, px, colours) {
    var k = px / FIELD_IN, seed = 7;
    function rnd() { seed = (seed * 1103515245 + 12345) & 2147483647; return seed / 2147483647; }
    ctx.fillStyle = colours.tile;
    ctx.fillRect(0, 0, px, px);
    for (var r = 0; r < 6; r++) for (var c = 0; c < 6; c++) {
      ctx.globalAlpha = 0.02 + rnd() * 0.05;                       // tiles never match exactly
      ctx.fillStyle = rnd() < 0.5 ? colours.seam : colours.light;
      ctx.fillRect(c * 24 * k, r * 24 * k, 24 * k, 24 * k);
    }
    var n = Math.round(px * px / 60);
    for (var i = 0; i < n; i++) {                                  // the foam's fine grain
      ctx.globalAlpha = 0.02 + rnd() * 0.05;
      ctx.fillStyle = rnd() < 0.55 ? colours.seam : colours.light;
      var s = 1 + rnd();
      ctx.fillRect(rnd() * px, rnd() * px, s, s);
    }
    // the interlocking edge: dovetail tabs, alternating sides
    function seam(vertical, at, off, width, colour, alpha) {
      ctx.globalAlpha = alpha; ctx.strokeStyle = colour; ctx.lineWidth = width * k; ctx.lineJoin = 'round';
      ctx.beginPath();
      var step = TILE.size / TILE.teeth, h = TILE.tab / 2, total = FIELD_IN / step;
      function P(u, v, first) { var x = (vertical ? at + v : u) * k + off, y = (vertical ? u : at + v) * k + off; if (first) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
      for (var j = 0; j < total; j++) {
        var u = j * step, side = j % 2 ? h : -h, f = 0.22;
        P(u + f, side, j === 0);
        P(u + step - f, side);
        P(u + step + (f * 0.6), side); P(u + step - (f * 0.6), -side);
      }
      ctx.stroke();
    }
    for (var g = 1; g < 6; g++) [true, false].forEach(function (v) {
      seam(v, g * 24, k * 0.09, 0.12, colours.light, 0.35);
      seam(v, g * 24, 0, 0.15, colours.seam, 0.85);
    });
    ctx.globalAlpha = 1;
  }

  // ── Perimeter ─────────────────────────────────────────────────────────────
  // The AndyMark-style wall: black rails top and bottom, clear panels between them, posts
  // at the corners and where the two halves of each side pin together. Everything sits
  // outside the 144 in square, so the inner faces are the field edge.
  var PERIMETER = { height: 12, rail: 1.25, railDepth: 1.0, panel: 0.2, post: 1.5 };

  function perimeterSpec() {
    return { inner: HALF_IN, height: PERIMETER.height, rail: PERIMETER.rail, panel: PERIMETER.panel, post: PERIMETER.post, outer: HALF_IN + PERIMETER.post };
  }

  function buildPerimeter(THREE, palette) {
    var P = PERIMETER, g = new THREE.Group(), H = P.height, a = HALF_IN, low = -TILE.thick;
    g.name = 'perimeter';
    // one side, built along x at z = -a (north), then turned for the others
    function side(name, rotY) {
      var kit = makeKit(THREE, palette);
      kit.box('wallFrame', [-a, low, -a - P.railDepth], [a, P.rail, -a]);
      kit.box('wallFrame', [-a, H - P.rail, -a - P.railDepth], [a, H, -a]);
      kit.box('post', [-0.14, P.rail, -a - 0.7], [0.14, H - P.rail, -a - 0.05]);
      [-1, 1].forEach(function (s) {
        [P.rail - 0.6, H - 0.6].forEach(function (y) {
          kit.box('post', [s * 2.2 - 1.6, y - 0.42, -a - P.railDepth - 0.14], [s * 2.2 + 1.6, y + 0.42, -a - P.railDepth]);
          kit.rod('steel', [s * 2.2, y, -a - 1.0], [s * 2.2, y, -a + 0.1], 0.14, 0.14, 8);
        });
        kit.box('post', [s * 36 - 0.1, P.rail, -a - 0.6], [s * 36 + 0.1, H - P.rail, -a - P.panel]);
      });
      kit.box('wall', [-a, P.rail, -a - P.panel - 0.2], [a, H - P.rail, -a - 0.2]);
      var s = finish(kit.build(name));
      s.userData.side = name;
      s.rotation.y = rotY;
      return s;
    }
    g.add(side('north', 0));
    g.add(side('east', -Math.PI / 2));
    g.add(side('south', Math.PI));
    g.add(side('west', Math.PI / 2));
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (c) {
      var x0 = c[0] < 0 ? -a - P.post : a, z0 = c[1] < 0 ? -a - P.post : a;
      var post = boxMesh(THREE, palette, 'post', [x0, low, z0], [x0 + P.post, H + 0.15, z0 + P.post]);
      post.userData.side = 'corner';
      post.castShadow = true;
      g.add(post);
    });
    return g;
  }

  // ── Robot ─────────────────────────────────────────────────────────────────
  var ROBOT = {
    baseSize: 18, height: 13.6,
    wheelRadius: 96 / 25.4 / 2,   // 1.89 in
    wheelHalfWidth: 0.75,         // rollers included
    rollers: 10,
    rollerLen: 1.75, rollerMaxR: 0.42, rollerEndR: 0.26,
    track: 6.85, wheelBase: 6.8   // wheel centres from the robot's centre at 18 in (CAD)
  };
  var WHEEL_IDS = ['fl', 'fr', 'bl', 'br'];

  function robotSpec(sizeIn) {
    var S = Math.max(8, Math.min(36, sizeIn || ROBOT.baseSize));
    var k = S / ROBOT.baseSize, half = S / 2, R = ROBOT.wheelRadius;
    var wx = ROBOT.track * k, wz = ROBOT.wheelBase * k;
    var wheels = WHEEL_IDS.map(function (id) {
      // Contact-roller axis: FL and BR along (right, forward) = (1, 1), FR and BL along (1, −1).
      // Seen from above, the top rollers then form an X — the layout drive.js's wheel powers assume.
      return { id: id, x: id.charAt(1) === 'r' ? wx : -wx, y: R, z: id.charAt(0) === 'f' ? -wz : wz, hand: (id === 'fl' || id === 'br') ? 1 : -1 };
    });
    var parts = [   // the solid outlines; buildSuperstructure draws the detail
      { name: 'pod-left', role: 'robotPlate', min: [-8.25 * k, 0, -half], max: [-5.2 * k, 4.3 * k, half] },
      { name: 'pod-right', role: 'robotPlate', min: [5.2 * k, 0, -half], max: [8.25 * k, 4.3 * k, half] },
      { name: 'launcher', role: 'robotPlate', min: [-2.7 * k, 7.4 * k, -1.6 * k], max: [1.44 * k, 12.9 * k, 8.85 * k] }
    ];
    return {
      size: S, scale: k, height: ROBOT.height,
      footprint: { minX: -half, maxX: half, minZ: -half, maxZ: half },
      wheel: { radius: R, halfWidth: ROBOT.wheelHalfWidth, rollers: ROBOT.rollers, rollerCentre: R - ROBOT.rollerMaxR },
      wheels: wheels, parts: parts
    };
  }

  // The direction of a wheel's contact roller in the robot's ground plane, as
  // { right, forward } (unit). Derived from the spec's handedness; the unit test
  // re-derives it from the built mesh's instance matrices.
  function contactRollerAxis(wheel) {
    var s = Math.SQRT1_2;
    return { right: wheel.hand * s, forward: s };
  }

  function rollerGeometry(THREE) {
    var L = ROBOT.rollerLen, rM = ROBOT.rollerMaxR, rE = ROBOT.rollerEndR, pts = [];
    pts.push(new THREE.Vector2(0, -L / 2));
    for (var i = 0; i <= 8; i++) {
      var t = -1 + i / 4;
      var r = rM * Math.sqrt(1 - (1 - (rE / rM) * (rE / rM)) * t * t);
      pts.push(new THREE.Vector2(r, t * L / 2));
    }
    pts.push(new THREE.Vector2(0, L / 2));
    return new THREE.LatheGeometry(pts, 14);
  }

  // Team 25702's own robot, modelled from its CAD views at 18 in long (scale taken from the
  // goBILDA channel's 8 mm hole pitch: 18.0 × 16.5 in, about 13.6 in tall) and scaled with
  // the footprint. Front is −z, the robot's right is +x, inches from the tiles.
  //   Drive pods: two trussed plates a side with the mecanum wheels between them.
  //   Front: a pivoting intake roller over a funnel. Middle: kicker wheels over a printed
  //   trough, chained on the left. Back: a sloped launcher (four top wheels, two lower) on
  //   an upright channel, with the camera at its front. Intake motor above the left pod.
  // The number plates are ours: the CAD has none, and they carry the alliance colour.
  var TEAM = '25702';
  function buildSuperstructure(THREE, palette, k) {
    var kit = makeKit(THREE, palette);
    // a plate standing fore-and-aft: outline and holes in (z, y), thickness t about x
    function sidePlate(role, pts, x, t, holes) {
      function flip(ps) { return ps.map(function (p) { return [-p[0], p[1], p[2] === undefined ? 0.1 : p[2]]; }); }
      var sh = roundedPath(THREE, THREE.Shape, flip(pts));
      (holes || []).forEach(function (h) {
        if (h.length === 3 && typeof h[0] === 'number') { var c = new THREE.Path(); c.absarc(-h[0], h[1], h[2], 0, Math.PI * 2, true); sh.holes.push(c); }
        else sh.holes.push(roundedPath(THREE, THREE.Path, flip(h)));
      });
      kit.plate(role, sh, t, new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(x - t / 2, 0, 0));
    }
    // goBILDA-pattern channel: len along local x, 1.89 wide along local y, flanges toward −z
    function channel(len, m, flange) {
      var hw = 0.945, sh = roundedPath(THREE, THREE.Shape, [[-len / 2, -hw, 0], [len / 2, -hw, 0], [len / 2, hw, 0], [-len / 2, hw, 0]]);
      function hole(x, y, r) { var c = new THREE.Path(); c.absarc(x, y, r, 0, Math.PI * 2, true); sh.holes.push(c); }
      var n = Math.floor((len - 0.5) / 0.945);
      for (var i = 0; i < n; i++) {
        var x = (i - (n - 1) / 2) * 0.945;
        hole(x, 0, 0.27);
        [-0.63, 0.63].forEach(function (y) { hole(x, y, 0.1); hole(x + 0.315, y, 0.08); hole(x - 0.315, y, 0.08); });
        if (i) hole(x - 0.4725, 0, 0.1);
      }
      kit.add('channel', new THREE.ExtrudeGeometry(sh, { depth: 0.1, bevelEnabled: false, curveSegments: 5 }), m);
      [-hw, hw - 0.1].forEach(function (y) { kit.box('channel', [-len / 2, y, -(flange || 0.9)], [len / 2, y + 0.1, 0], m); });
    }
    // a gearmotor from a (output end) toward unit direction d
    function motor(a, d, len) {
      [['casting', 0, 0.3], ['steel', 0.3, 0.36], ['motor', 0.36, 0.66], ['steel', 0.66, 0.82], ['casting', 0.82, 1]].forEach(function (s) {
        kit.rod(s[0], [0, 1, 2].map(function (i) { return a[i] + d[i] * len * s[1]; }), [0, 1, 2].map(function (i) { return a[i] + d[i] * len * s[2]; }), 0.715, 0.715, 24);
      });
    }
    function shaft(x0, x1, y, z) { kit.rod('steel', [x0, y, z], [x1, y, z], 0.16, 0.16, 6); }
    // a soft wheel on an x axle: tyre with a dark open hub
    function wheel(x0, x1, y, z, r) {
      kit.rod('flywheel', [x0, y, z], [x1, y, z], r, r, 30);
      [[x0, -1], [x1, 1]].forEach(function (e) {
        kit.rod('casting', [e[0], y, z], [e[0] + e[1] * 0.015, y, z], r * 0.68, r * 0.68, 24);
        kit.rod('channel', [e[0], y, z], [e[0] + e[1] * 0.04, y, z], r * 0.26, r * 0.26, 14);
        for (var i = 0; i < 6; i++) {
          var a = i * Math.PI / 3;
          kit.tube('channel', [e[0] + e[1] * 0.02, y, z], [e[0] + e[1] * 0.02, y + Math.cos(a) * r * 0.68, z + Math.sin(a) * r * 0.68], 0.03, 0.1, [1, 0, 0]);
        }
      });
    }
    function sprocket(x, y, z, r) {
      var sh = new THREE.Shape(), n = 16;
      for (var i = 0; i < n * 2; i++) {
        var a = i * Math.PI / n, q = i % 2 ? r * 0.88 : r;
        if (i) sh.lineTo(Math.cos(a) * q, Math.sin(a) * q); else sh.moveTo(q, 0);
      }
      sh.closePath();
      kit.plate('sprocket', sh, 0.09, new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(x - 0.045, y, z));
      kit.rod('sprocket', [x - 0.3, y, z], [x, y, z], r * 0.52, r * 0.52, 18);
    }

    // ── Drive pods ──
    var half = [
      [[-8.6, 1.05], [-8.6, 3.35], [-7.55, 2.2]],
      [[-8.2, 3.95], [-5.35, 3.95], [-6.4, 2.7], [-7.15, 2.7]],
      [[-8.2, 0.75], [-7.15, 1.35], [-6.4, 1.35], [-5.35, 0.75]],
      [[-5.0, 1.0], [-6.05, 2.05], [-5.0, 3.6]],
      [[-4.6, 3.95], [-2.65, 3.95], [-3.0, 2.95], [-4.6, 2.55]],
      [[-4.6, 0.75], [-4.6, 2.15], [-3.05, 2.5], [-3.6, 0.75]],
      [[-3.2, 0.75], [-2.6, 2.4], [-0.5, 0.75]],
      [[-2.25, 3.95], [-0.4, 3.95], [-0.4, 1.3], [-2.25, 2.75]]
    ];
    var truss = half.concat(half.map(function (h) { return h.map(function (p) { return [-p[0], p[1]]; }).reverse(); }));
    truss.push([-6.8, 1.89, 0.26], [6.8, 1.89, 0.26]);
    var rail = [[-9, 0.4, 0.2], [9, 0.4, 0.2], [9, 4.3, 0.2], [-9, 4.3, 0.2]];
    [-1, 1].forEach(function (s) {
      sidePlate('robotPlate', rail, s * 8.05, 0.4, truss);
      sidePlate('robotPlate', rail, s * 5.4, 0.4, truss);
      // the splice where each long plate is two halves
      kit.box('casting', [s * 8.05 - 0.206, 0.4, -0.02], [s * 8.05 + 0.206, 4.3, 0.02]);
      // the braced panel standing on the inner plate at the back
      sidePlate('robotPlate', [[2.6, 4.2, 0.1], [8.85, 4.2, 0.1], [8.85, 8.2, 0.25], [2.6, 8.2, 0.25]], s * 5.4, 0.4, [
        [[3.4, 7.75], [8.0, 7.75], [5.72, 6.4]], [[3.4, 4.65], [5.72, 6.0], [8.0, 4.65]],
        [[3.05, 4.95], [3.05, 7.45], [5.3, 6.2]], [[8.4, 4.95], [6.15, 6.2], [8.4, 7.45]]]);
      // the rounded lug that carries the intake's pivot
      sidePlate('robotPlate', [[-8.7, 4.2, 0.1], [-8.6, 6.0, 0.7], [-7.9, 6.9, 0.6], [-6.7, 6.9, 0.6], [-5.6, 5.6, 0.6], [-4.4, 4.2, 0.1]], s * 5.4, 0.4,
        [[-7.25, 6.0, 0.3], [[-8.2, 4.55], [-8.1, 5.3], [-7.2, 4.55]], [[-6.7, 4.55], [-6.4, 5.4], [-5.5, 4.55]]]);
      [8.74, 4.87, 0.8, -0.78, -4.87, -8.74].forEach(function (z) {
        [0.75, 3.95].forEach(function (y) { if (Math.abs(z) > 1 || y > 2) kit.rod('steel', [s * 5.6, y, z], [s * 7.85, y, z], 0.125, 0.125, 12); });
      });
      [[-8.7, 0.7], [-8.7, 4.0], [8.7, 0.7], [8.7, 4.0], [-4.8, 4.1], [4.8, 4.1], [0.5, 4.1], [-4.8, 0.6], [4.8, 0.6]].forEach(function (p) {
        kit.rod('casting', [s * 8.25, p[1], p[0]], [s * 8.33, p[1], p[0]], 0.13, 0.11, 10);
      });
      shaft(s * 5.0, s * 8.2, 1.89, 6.8); shaft(s * 5.0, s * 8.2, 1.89, -6.8);
      // drive motors, two a side, either side of the cross channel
      [1.72, -1.72].forEach(function (z) { motor([s * 5.15, 1.9, z], [-s, 0, 0], 4.5); shaft(s * 5.2, s * 6.1, 1.9, z); });
      // small perforated bracket and upright channel beside the trough
      sidePlate('robotPlate', [[-4.7, 4.2], [-2.4, 4.2], [-2.4, 6.4, 0.15], [-4.7, 6.4, 0.15]], s * 4.75, 0.2, (function () {
        var h = []; for (var i = 0; i < 6; i++) for (var j = 0; j < 6; j++) h.push([-4.45 + i * 0.36, 4.5 + j * 0.33, 0.085]); return h;
      })());
      channel(4.7, new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(s * 3.95, 4.0, -0.6));
      kit.box('robotPlate', [s * 4.55 - 0.15, 4.2, -2.2], [s * 4.55 + 0.15, 6.3, -1.75]);
    });
    // cross channel between the pods, the back channel, and the upright that holds the launcher
    channel(10.35, new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(0, 0.55, 0), 0.7);
    channel(10.35, new THREE.Matrix4().setPosition(0, 1.75, 8.85));
    channel(11.0, new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(-0.14, 8.1, 8.96), 0.45);

    // ── Trough: funnel mouth, floor rising to the back, printed side walls ──
    var FL = 1.55;
    function sheet(pts) {                      // a flat quad with a little thickness, both faces
      var g = new THREE.BufferGeometry(), P = [];
      [[0, 1, 2], [0, 2, 3], [2, 1, 0], [3, 2, 0]].forEach(function (t) { t.forEach(function (i) { P.push(pts[i][0], pts[i][1], pts[i][2]); }); });
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3));
      g.computeVertexNormals();
      kit.add('print', g);
    }
    kit.box('print', [-2.2, FL - 0.2, -5.4], [2.3, FL, 6.0]);
    sheet([[-5.1, 0.55, -7.35], [5.1, 0.55, -7.35], [2.3, FL, -5.4], [-2.2, FL, -5.4]]);
    [[1, 5.1, 2.3], [-1, 5.1, 2.2]].forEach(function (c) {
      var s = c[0];
      sheet([[s * c[1], 0.55, -7.35], [s * c[1], 3.6, -7.35], [s * (c[2] + 0.45), 4.6, -5.5], [s * (c[2] + 0.45), 1.3, -5.5]]);
      sheet([[s * (c[2] + 0.45), 1.3, -5.5], [s * (c[2] + 0.45), 4.6, -5.5], [s * c[2], 4.9, -4.7], [s * c[2], 1.4, -4.7]]);
      sidePlate('print', [[-4.8, FL - 0.2, 0], [8.0, FL - 0.2, 0], [8.0, 7.5, 0.2], [0.35, 7.5, 0.2], [0.35, 6.7, 0.05], [-1.3, 6.7, 0.1], [-1.3, 5.4, 0.1], [-2.0, 5.4, 0.1], [-2.0, 6.5, 0.15], [-3.8, 6.5, 0.15], [-3.8, 5.0, 0.2], [-4.8, 4.9, 0.1]], s * c[2], 0.2);
    });
    // the floor curling up at the back, to feed the launcher
    var prev = null;
    for (var i = 0; i <= 8; i++) {
      var a = i / 8 * Math.PI / 2, p = [0.05, FL - 0.1 + (1 - Math.cos(a)) * 2.4, 5.9 + Math.sin(a) * 2.2];
      if (prev) kit.tube('print', prev, p, 4.3, 0.14, [1, 0, 0]);
      prev = p;
    }
    kit.box('print', [-2.1, 3.8, 8.0], [2.2, 7.4, 8.14]);

    // kicker wheels over the trough, with the chain side on the left
    [[-2.96, 5.75, 1.4, [[0.26, 1.23], [-1.3, -0.33]]], [0.58, 5.8, 1.35, [[0.2, 1.17], [-1.32, -0.37]]], [3.16, 5.4, 1.2, [[0.66, 1.23], [-0.17, 0.48], [-0.94, -0.28]]],
     [7.0, 4.0, 0.95, [[0.7, 1.4], [-1.4, -0.7]]], [7.0, 6.1, 0.95, [[0.7, 1.4], [-1.4, -0.7]]]].forEach(function (r) {
      shaft(-3.15, 3.45, r[1], r[0]);
      r[3].forEach(function (w) { wheel(w[0], w[1], r[1], r[0], r[2]); });
      sprocket(-2.75, r[1], r[0], 0.72);
      [2.45, -2.35].forEach(function (x) { kit.rod('casting', [x - 0.06, r[1], r[0]], [x + 0.06, r[1], r[0]], 0.34, 0.34, 18); });
    });

    // ── Launcher ──
    var LX = [1.33, -2.59], cx = -0.63;
    LX.forEach(function (x) {
      sidePlate('robotPlate', [[8.8, 7.4, 0.15], [8.85, 9.75, 0.2], [7.3, 12.9, 0.2], [4.4, 12.7, 0.3], [-1.6, 9.6, 0.15], [-1.0, 7.5, 0.2]], x, 0.22, [
        [[7.0, 12.55], [4.75, 12.42], [4.5, 11.95], [4.95, 12.05], [6.9, 12.2]],
        [[4.95, 10.9], [4.1, 11.75], [3.75, 11.55], [4.25, 9.85], [5.0, 9.85]],
        [[3.35, 11.35], [1.35, 10.3], [1.6, 10.05], [3.7, 10.05]],
        [[7.1, 10.2], [5.4, 10.2], [5.4, 8.9], [6.6, 8.6]],
        [[4.9, 9.4], [4.0, 9.4], [4.2, 7.95], [6.2, 7.95]],
        [[1.15, 9.75], [0.75, 9.75], [0.85, 8.0], [1.35, 8.0]]]);
      [[5.97, 11.6], [2.39, 8.75], [7.64, 8.6], [-0.17, 8.55]].forEach(function (p) {
        var o = x > 0 ? 1 : -1;
        kit.rod('casting', [x + o * 0.11, p[1], p[0]], [x + o * 0.4, p[1], p[0]], 0.38, 0.38, 18);
      });
    });
    [[-2.07, -1.45], [-1.36, -0.74], [-0.65, -0.03], [0.09, 0.7]].forEach(function (w) { wheel(w[0], w[1], 11.6, 5.97, 0.95); });
    [[-1.78, -0.83], [-0.5, 0.44]].forEach(function (w) { wheel(w[0], w[1], 8.75, 2.39, 1.42); });
    shaft(-2.95, 2.75, 11.6, 5.97); shaft(-2.95, 2.75, 8.75, 2.39);
    motor([1.2, 8.6, 7.64], [-1, 0, 0], 4.1); motor([1.2, 8.55, -0.17], [-1, 0, 0], 4.1);
    // the curved guide the ball rides up, behind and between the wheels
    prev = null;
    for (i = 0; i <= 10; i++) {
      var t = i / 10, q = [cx, 7.7 + t * 4.4, 5.1 + 1.95 * Math.sin(t * 1.75)];
      if (prev) kit.tube('channel', prev, q, 3.6, 0.1, [1, 0, 0]);
      prev = q;
    }
    kit.box('bracket', [-2.5, 7.5, 8.55], [1.25, 9.3, 8.7]);
    [[7.2, 7.45], [0.7, 7.5]].forEach(function (p) {
      kit.box('robotPlate', [1.3, 7.52, p[0] - 0.7], [2.4, 7.72, p[0] + 0.7]);
      kit.box('robotPlate', [-2.6, 7.52, p[0] - 0.7], [-2.1, 7.72, p[0] + 0.7]);
    });
    // camera, tipped back to see the CELL tags
    var cam = new THREE.Matrix4().makeRotationX(0.45).setPosition(-0.72, 8.95, -1.75);
    var body = roundedPath(THREE, THREE.Shape, [[-1.45, -0.95, 0.2], [1.45, -0.95, 0.2], [1.45, 0.95, 0.2], [-1.45, 0.95, 0.2]]);
    kit.plate('hub', body, 0.45, cam);
    [[0.3, 'casting', 0.05], [0.2, 'steel', 0.07], [0.13, 'hub', 0.09]].forEach(function (c) { kit.rod(c[1], [0, 0, 0], [0, 0, -c[2]], c[0], c[0], 20, cam); });
    [-2.4, 1.1].forEach(function (x) { kit.box('print', [x - 0.12, 8.5, -1.5], [x + 0.12, 9.3, -0.8]); });

    // ── Intake: pivot shaft, two arms, the roller with its star wheels, belt on the left ──
    shaft(-6.4, 5.85, 6.0, -7.25);
    [4.6, -4.35].forEach(function (x) {
      sidePlate('channel', [[-9.05, 2.6, 0.2], [-8.3, 2.55, 0.2], [-6.85, 6.2, 0.25], [-7.55, 6.45, 0.25]], x, 0.2, [[-7.25, 5.95, 0.17], [-7.62, 5.1, 0.24], [-7.95, 4.3, 0.24], [-8.3, 3.55, 0.2]]);
    });
    shaft(-5.0, 5.2, 3.0, -8.7);
    kit.rod('flywheel', [-3.35, 3.0, -8.7], [1.05, 3.0, -8.7], 0.31, 0.31, 20);
    kit.rod('flywheel', [1.7, 3.0, -8.7], [2.85, 3.0, -8.7], 0.31, 0.31, 20);
    kit.rod('flywheel', [3.6, 3.0, -8.7], [4.25, 3.0, -8.7], 0.31, 0.31, 20);
    [3.05, 1.27, -3.95].forEach(function (x) {
      kit.rod('casting', [x - 0.17, 3.0, -8.7], [x + 0.17, 3.0, -8.7], 0.45, 0.45, 18);
      for (var i = 0; i < 6; i++) {
        var a = i * Math.PI / 3 + 0.25, c = Math.cos(a), d = Math.sin(a);
        kit.tube('casting', [x, 3 + c * 0.35, -8.7 + d * 0.35], [x, 3 + c * 0.8, -8.7 + d * 0.8], 0.34, 0.26, [1, 0, 0]);
        kit.tube('casting', [x, 3 + c * 0.72, -8.7 + d * 0.72], [x, 3 + c * 0.93, -8.7 + d * 0.93], 0.34, 0.46, [1, 0, 0]);
      }
    });
    kit.rod('casting', [-4.8, 6.0, -7.25], [-4.5, 6.0, -7.25], 0.55, 0.55, 20);
    kit.rod('casting', [-4.8, 3.0, -8.7], [-4.5, 3.0, -8.7], 0.55, 0.55, 20);
    [-1, 1].forEach(function (o) { kit.tube('casting', [-4.65, 6 + o * 0.22, -7.25 - o * 0.5], [-4.65, 3 + o * 0.22, -8.7 - o * 0.5], 0.3, 0.09, [1, 0, 0]); });
    // the intake motor, lying fore-and-aft above the left pod in its U bracket
    motor([-6.75, 5.35, -5.9], [0, 0, 1], 4.7);
    kit.rod('steel', [-6.75, 5.35, -6.7], [-6.75, 5.35, -5.9], 0.16, 0.16, 6);
    channel(3.6, new THREE.Matrix4().makeRotationY(-Math.PI / 2).setPosition(-7.6, 5.25, -3.7), 0.7);
    kit.box('channel', [-7.6, 4.3, -5.5], [-5.6, 4.42, -1.9]);

    // a POLLEN under the first kicker and one on its way back
    ball(THREE, kit, 'pollen', 0.05, FL + BALL.pollen, -3.35, BALL.pollen, 0.7);
    ball(THREE, kit, 'pollen', 0.05, FL + BALL.pollen, 2.5, BALL.pollen, 1.9);

    // number plates on the braced panels, the number facing out
    var plates = makeKit(THREE, palette);
    [-1, 1].forEach(function (s) {
      var M = new THREE.Matrix4().makeRotationY(s * Math.PI / 2).setPosition(s * 5.62, 6.3, 5.72);
      plates.plate('allianceRed', roundedPath(THREE, THREE.Shape, [[-2.75, -1.0, 0.25], [2.75, -1.0, 0.25], [2.75, 1.0, 0.25], [-2.75, 1.0, 0.25]]), 0.12, M);
      letters(THREE, kit, 'plateText', TEAM, 1.2, 0.2, M.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, 0.135)));
    });
    var g = finish(kit.build('superstructure')), p = finish(plates.build('number-plates'));
    g.scale.setScalar(k); p.scale.setScalar(k);
    // axles stay at wheel height at every size, and the pods' lower edge above the tiles
    g.position.y = p.position.y = Math.max(ROBOT.wheelRadius * (1 - k), 0.05 - 0.4 * k);
    return { group: g, plates: p };
  }

  // The robot at a given size (cfg.robotSz, inches). The chassis layout scales with
  // the size (so the 3D footprint matches the 2D robot) while the wheels keep their real
  // size and stay on the tiles. Returns a model:
  //   group           robot frame (add it to an object that carries the pose)
  //   setWheelAngles({fl, fr, bl, br})  radians rolled forward
  //   setRollers(bool)  mecanum rollers (true) or plain wheels (the low-detail tier)
  //   setAlliance('red'|'blue')
  function buildRobot(THREE, palette, sizeIn, alliance) {
    var spec = robotSpec(sizeIn);
    var group = new THREE.Group();
    group.name = 'robot';
    var bumper = null;
    function paintPlates(a) {
      var m = palette.material(a === 'blue' ? 'allianceBlue' : 'allianceRed');
      bumper.traverse(function (o) { if (o.isMesh) o.material = m; });
    }
    var top = buildSuperstructure(THREE, palette, spec.scale);
    group.add(top.group);
    group.add(top.plates);
    bumper = top.plates;

    // wheels: hub and side plates per wheel (they spin), one InstancedMesh for all 40 rollers
    var R = spec.wheel.radius, N = spec.wheel.rollers, Rc = spec.wheel.rollerCentre;
    var wheelGroups = {}, plain = [];
    var hubGeo = new THREE.CylinderGeometry(0.75, 0.75, 1.1, 12); hubGeo.rotateZ(Math.PI / 2);
    var sideGeo = new THREE.CylinderGeometry(1.25, 1.25, 0.12, 32); sideGeo.rotateZ(Math.PI / 2);
    var plainGeo = new THREE.CylinderGeometry(R, R, 2 * ROBOT.wheelHalfWidth - 0.2, 24); plainGeo.rotateZ(Math.PI / 2);
    spec.wheels.forEach(function (w) {
      var wg = new THREE.Group();
      wg.name = 'wheel-' + w.id;
      wg.position.set(w.x, w.y, w.z);
      wg.add(new THREE.Mesh(hubGeo, palette.material('wheel')));
      [-0.62, 0.62].forEach(function (dx) {
        var sp = new THREE.Mesh(sideGeo, palette.material('wheel'));
        sp.position.x = dx;
        wg.add(sp);
      });
      // the side plates' bolts and the axle end
      var fk = makeKit(THREE, palette);
      [-1, 1].forEach(function (d) {
        for (var b = 0; b < 5; b++) { var ba = b * Math.PI * 0.4; fk.rod('steel', [d * 0.66, Math.cos(ba) * 0.86, Math.sin(ba) * 0.86], [d * 0.76, Math.cos(ba) * 0.86, Math.sin(ba) * 0.86], 0.13, 0.13, 6); }
        fk.rod('casting', [d * 0.66, 0, 0], [d * 0.72, 0, 0], 0.66, 0.66, 20);
        fk.rod('steel', [d * 0.7, 0, 0], [d * 0.8, 0, 0], 0.2, 0.2, 6);
      });
      wg.userData.face = fk.build('wheel-face');
      var pw = new THREE.Mesh(plainGeo, palette.material('roller'));
      pw.name = 'plain-wheel';
      pw.visible = false;
      wg.add(pw);
      plain.push(pw);
      wheelGroups[w.id] = wg;
      if (wg.userData.face) wg.add(wg.userData.face);
      group.add(wg);
    });
    var rollers = new THREE.InstancedMesh(rollerGeometry(THREE), palette.material('roller'), 4 * N);
    rollers.name = 'rollers';
    group.add(rollers);
    // Per wheel: T(wheel centre) and B = T(bottom roller centre) · R(roller axis). Roller j
    // of a wheel rolled forward by `a` is T · Rx(−a + j·2π/N) · B (forward = top moving −z).
    var T = [], B = [];
    var up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion();
    spec.wheels.forEach(function (w, i) {
      T[i] = new THREE.Matrix4().makeTranslation(w.x, w.y, w.z);
      q.setFromUnitVectors(up, new THREE.Vector3(w.hand, 0, -1).normalize());
      B[i] = new THREE.Matrix4().makeTranslation(0, -Rc, 0).multiply(new THREE.Matrix4().makeRotationFromQuaternion(q));
    });
    var mR = new THREE.Matrix4(), mOut = new THREE.Matrix4();
    var angles = { fl: 0, fr: 0, bl: 0, br: 0 };
    function setWheelAngles(a) {
      spec.wheels.forEach(function (w, i) {
        var ang = a && typeof a[w.id] === 'number' ? a[w.id] : 0;
        angles[w.id] = ang;
        wheelGroups[w.id].rotation.x = -ang;
        for (var j = 0; j < N; j++) {
          mR.makeRotationX(-ang + j * 2 * Math.PI / N);
          mOut.multiplyMatrices(T[i], mR).multiply(B[i]);
          rollers.setMatrixAt(i * N + j, mOut);
        }
      });
      rollers.instanceMatrix.needsUpdate = true;
    }
    if (alliance === 'blue') paintPlates('blue');
    setWheelAngles(angles);
    group.traverse(function (o) { if (o.isMesh) o.castShadow = o.receiveShadow = true; });

    var model = {
      group: group, spec: spec, size: spec.size, rollers: rollers, wheels: wheelGroups, bumper: bumper,
      rollersShown: true,
      setWheelAngles: setWheelAngles,
      wheelAngles: function () { return { fl: angles.fl, fr: angles.fr, bl: angles.bl, br: angles.br }; },
      setRollers: function (on) {
        model.rollersShown = !!on;
        rollers.visible = !!on;
        WHEEL_IDS.forEach(function (id) {
          wheelGroups[id].children.forEach(function (c) { c.visible = c.name === 'plain-wheel' ? !on : !!on; });
        });
      },
      setAlliance: function (a) {
        paintPlates(a);
      },
      meshCount: function () { var n = 0; group.traverse(function (o) { if (o.isMesh) n++; }); return n; },
      dispose: function () {
        var seen = [];
        group.traverse(function (o) { if (o.geometry && seen.indexOf(o.geometry) === -1) { seen.push(o.geometry); o.geometry.dispose(); } });
        if (rollers.dispose) rollers.dispose();
      }
    };
    return model;
  }

  // ── Wheel motion ──────────────────────────────────────────────────────────
  // Per-wheel angular velocity (rad/s, + = rolling forward) from the robot's real
  // state: the inverse of drive.js's mecanum kinematics. drive.js turns wheel powers
  // into body speed as fwd·maxSpd, str·maxSpd·STRAFE_EFF and rot·turnRate, so the
  // powers that produce (vFwd, vStr, actualOmega) are recovered here and a power of 1
  // turns the wheel at maxSpd at its rim (the strafe loss is roller slip).
  function wheelSpeeds(bot, cfg, strafeEff) {
    var maxSpd = cfg && cfg.maxSpd > 0 ? cfg.maxSpd : 1;
    var turn = cfg && cfg.turnRate > 0 ? cfg.turnRate : 1;
    var eff = strafeEff > 0 ? strafeEff : 1;
    var fwd = (bot && bot.vFwd || 0) / maxSpd;
    var str = (bot && bot.vStr || 0) / (maxSpd * eff);
    var rot = (bot && bot.actualOmega || 0) / turn;
    var k = maxSpd * FT / ROBOT.wheelRadius;
    return { fl: (fwd + str + rot) * k, fr: (fwd - str - rot) * k, bl: (fwd - str + rot) * k, br: (fwd + str - rot) * k };
  }
  // How far to turn a drawn wheel this frame. At full speed a wheel turns ~40 rad/s,
  // about one roller pitch per 60 Hz frame, which strobes (the wagon-wheel effect);
  // the step is capped below half a pitch and keeps its direction.
  function wheelStep(omega, dt, rollers) {
    var d = (omega || 0) * (dt || 0);
    var cap = 0.45 * 2 * Math.PI / (rollers || ROBOT.rollers);
    return Math.max(-cap, Math.min(cap, d));
  }

  // ── Cameras ───────────────────────────────────────────────────────────────
  function wrapPi(a) { return Math.atan2(Math.sin(a), Math.cos(a)); }
  function ease(dt, tau) { return dt > 0 ? 1 - Math.exp(-dt / tau) : 1; }

  // Chase: behind and above the robot, following its heading with a short lag. From
  // 52 in back and 40 in up, looking at the tiles 40 in ahead (56° view), the whole robot,
  // the next checkpoint and more than two tiles ahead are in view, and the launcher only
  // hides the tiles right in front of the robot. Near a wall the camera
  // may stand outside the field (up to `outside` in from the centre): from 40 in up it
  // looks over the 12 in wall, so the view stays a forward one. Over a field element
  // (`obstacles`: world boxes, cameraBox(zone)) it rises clear of the element's top; a box with `under` it
  // instead passes below, from the moment the box comes between the robot and the camera.
  // pose { x, z } inches, hdg degrees; prev = the state this returned last frame.
  var CHASE = { back: 52, up: 40, ahead: 40, lookY: 0, posTau: 0.10, hdgTau: 0.22, yTau: 0.25, fov: 56, outside: HALF_IN + 46, margin: 6, clear: 12 };
  function chasePose(pose, prev, dt, obstacles) {
    var h = (pose.hdg || 0) * Math.PI / 180, st;
    var smooth = !!prev && dt > 0;
    if (!smooth) st = { x: pose.x, z: pose.z, h: h };
    else {
      var kp = ease(dt, CHASE.posTau), kh = ease(dt, CHASE.hdgTau);
      st = { x: prev.x + (pose.x - prev.x) * kp, z: prev.z + (pose.z - prev.z) * kp, h: wrapPi(prev.h + wrapPi(h - prev.h) * kh) };
    }
    var fx = Math.sin(st.h), fz = -Math.cos(st.h);   // heading 0 = north = −z, 90 = east = +x
    var lim = CHASE.outside;
    var px = Math.max(-lim, Math.min(lim, st.x - fx * CHASE.back));
    var pz = Math.max(-lim, Math.min(lim, st.z - fz * CHASE.back));
    var y = CHASE.up, m = CHASE.margin;
    // does the line from the robot to the camera cross the box (in plan)?
    function between(b) {
      var t0 = 0, t1 = 1;
      return [[pose.x, px - pose.x, b.minX, b.maxX], [pose.z, pz - pose.z, b.minZ, b.maxZ]].every(function (q) {
        if (Math.abs(q[1]) < 1e-9) return q[0] > q[2] && q[0] < q[3];
        var u = (q[2] - q[0]) / q[1], v = (q[3] - q[0]) / q[1];
        t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v));
        return t0 < t1;
      });
    }
    (obstacles || []).forEach(function (b) {
      if (b.under) { if (between(b)) y = Math.min(y, b.under); }
      else if (px > b.minX - m && px < b.maxX + m && pz > b.minZ - m && pz < b.maxZ + m) y = Math.max(y, b.maxY + CHASE.clear);
    });
    st.y = smooth && typeof prev.y === 'number' ? prev.y + (y - prev.y) * ease(dt, CHASE.yTau) : y;
    return {
      state: st, fov: CHASE.fov,
      position: { x: px, y: st.y, z: pz },
      target: { x: pose.x + fx * CHASE.ahead, y: CHASE.lookY, z: pose.z + fz * CHASE.ahead }
    };
  }

  // Driver stations: both alliances stand behind the SOUTH wall, so field-centric
  // "up the stick" is up the screen; red on the west half (its loading zone), blue on
  // the east. Eye height of a standing student; the head follows the robot.
  var DRIVER_STATIONS = {
    red:  { x: -36, z: HALF_IN + 26, eye: 62 },
    blue: { x:  36, z: HALF_IN + 26, eye: 62 }
  };
  var DRIVER = { follow: 0.5, tau: 0.35, fov: 60 };
  function driverStationPose(alliance, pose, prev, dt) {
    var stn = DRIVER_STATIONS[alliance] || DRIVER_STATIONS.red;
    var tx = pose ? pose.x * DRIVER.follow : 0, tz = pose ? pose.z * DRIVER.follow : 0, st;
    if (!prev || !(dt > 0)) st = { x: tx, z: tz };
    else { var k = ease(dt, DRIVER.tau); st = { x: prev.x + (tx - prev.x) * k, z: prev.z + (tz - prev.z) * k }; }
    return { state: st, fov: DRIVER.fov, position: { x: stn.x, y: stn.eye, z: stn.z }, target: { x: st.x, y: 0, z: st.z } };
  }

  // ── Level overlay ─────────────────────────────────────────────────────────
  // A level (js/teleop/levels.js LEVELS entry) in inches: the path, the accuracy
  // corridor (half width = tol ft) and the checkpoints (capture radius cpRadiusFt).
  function levelOverlaySpec(def, tol, cpRadiusFt) {
    var path = (def && def.path) || [];
    var pts = path.map(function (p) { return { x: p.x * FT, z: -p.y * FT, h: p.h }; });
    var segs = [];
    for (var i = 0; i < pts.length - 1; i++) {
      var a = pts[i], b = pts[i + 1];
      segs.push({ x1: a.x, z1: a.z, x2: b.x, z2: b.z, len: Math.hypot(b.x - a.x, b.z - a.z) });
    }
    var r = (cpRadiusFt > 0 ? cpRadiusFt : 0.5) * FT;
    return {
      id: def && def.id, points: pts, segments: segs,
      corridorHalf: (tol > 0 ? tol : 1 / 3) * FT,
      checkpoints: pts.map(function (p, k) { return { x: p.x, z: p.z, r: r, label: k === 0 ? 'S' : String(k) }; })
    };
  }

  // Everything is a flat decal just above the tiles except the current target's slim
  // pillar and the halo on it, which never hide what stands behind them.
  var OVERLAY_Y = { corridor: 0.08, path: 0.16, cp: 0.24 };
  var PATH_HALF = 0.4;
  var TARGET = { pillarR: 0.35, height: 16, halo: [0.45, 0.62] };
  var GHOST = { height: 6, near: 36, far: 60, ahead: [9, 27], nose: 0.2 };

  // How visible the pace ghost should be (0..1). It fades out as the camera gets close
  // (near → far inches), and in the chase view it shows only once it is clearly ahead
  // of the robot (ahead[0] → ahead[1] inches along the heading): level with or behind
  // the robot it would sit between the chase camera and the robot.
  // ghost / robot: { x, z } (robot also hdg), cam: { x, y, z } — all inches.
  function ghostFade(ghost, cam, robot, chase) {
    var f = 1;
    if (cam) {
      var d = Math.hypot(ghost.x - cam.x, GHOST.height / 2 - cam.y, ghost.z - cam.z);
      f = Math.max(0, Math.min(1, (d - GHOST.near) / (GHOST.far - GHOST.near)));
    }
    if (chase && robot) {
      var h = (robot.hdg || 0) * Math.PI / 180;
      var ahead = (ghost.x - robot.x) * Math.sin(h) - (ghost.z - robot.z) * Math.cos(h);
      f *= Math.max(0, Math.min(1, (ahead - GHOST.ahead[0]) / (GHOST.ahead[1] - GHOST.ahead[0])));
    }
    return f;
  }

  function ribbon(THREE, material, spec, half, y) {
    var g = new THREE.Group();
    spec.segments.forEach(function (s) {
      if (!(s.len > 0)) return;
      var m = new THREE.Mesh(new THREE.PlaneGeometry(half * 2, s.len), material);
      m.rotation.order = 'YXZ';
      m.rotation.y = Math.atan2(s.x2 - s.x1, s.z2 - s.z1);
      m.rotation.x = -Math.PI / 2;
      m.position.set((s.x1 + s.x2) / 2, y, (s.z1 + s.z2) / 2);
      g.add(m);
    });
    spec.points.forEach(function (p) {
      var c = new THREE.Mesh(new THREE.CircleGeometry(half, 20), material);
      c.rotation.x = -Math.PI / 2;
      c.position.set(p.x, y, p.z);
      g.add(c);
    });
    return g;
  }

  // The level's path, corridor, checkpoints, pace ghost and personal-best ghost. Returns:
  //   group; setProgress(nextCp) — done < nextCp, target = nextCp, pending after;
  //   pulse(seconds) — the target breathes; setGhost({x, z, hdg} | null, sizeIn, fade);
  //   setPbGhost(same) — the best run's ghost: --sim-ghost-pb, a taller band on its front
  //   edge so its heading reads (the pace ghost has no heading of its own to show)
  function buildLevelOverlay(THREE, palette, spec, robotSizeIn) {
    var group = new THREE.Group();
    group.name = 'level-overlay';
    var corridor = ribbon(THREE, palette.material('corridor'), spec, spec.corridorHalf, OVERLAY_Y.corridor);
    corridor.renderOrder = 3;
    group.add(corridor);
    var path = ribbon(THREE, palette.material('path'), spec, PATH_HALF, OVERLAY_Y.path);
    path.renderOrder = 4;
    group.add(path);
    var cps = spec.checkpoints.map(function (cp) {
      var g = new THREE.Group();
      g.position.set(cp.x, 0, cp.z);
      var disc = new THREE.Mesh(new THREE.CircleGeometry(cp.r, 32), palette.material('cpPending'));
      disc.rotation.x = -Math.PI / 2;
      disc.position.y = OVERLAY_Y.cp;
      var ring = new THREE.Mesh(new THREE.RingGeometry(cp.r * 0.82, cp.r, 40), palette.material('cpPending'));
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = OVERLAY_Y.cp + 0.04;
      // the target: its floor ring, a slim pillar and a halo ring on top (no fill, see-through)
      var beacon = new THREE.Group();
      var pillar = new THREE.Mesh(new THREE.CylinderGeometry(TARGET.pillarR, TARGET.pillarR, TARGET.height, 8), palette.material('cpTarget'));
      pillar.position.y = TARGET.height / 2;
      var halo = new THREE.Mesh(new THREE.RingGeometry(cp.r * TARGET.halo[0], cp.r * TARGET.halo[1], 40), palette.material('cpTarget'));
      halo.rotation.x = -Math.PI / 2;
      halo.position.y = TARGET.height;
      beacon.add(pillar); beacon.add(halo);
      beacon.visible = false;
      g.add(disc); g.add(ring); g.add(beacon);
      g.renderOrder = 5;
      group.add(g);
      return { group: g, disc: disc, ring: ring, beacon: beacon, halo: halo, state: 'pending' };
    });
    var ghostGeo = new THREE.BoxGeometry(1, 1, 1);
    ghostGeo.translate(0, 0.5, 0);
    var ghost = new THREE.Mesh(ghostGeo, palette.material('ghost'));
    ghost.name = 'ghost';
    ghost.visible = false;
    ghost.renderOrder = 6;
    group.add(ghost);
    var pbGhost = new THREE.Group();
    pbGhost.name = 'ghost-pb';
    var pbBody = new THREE.Mesh(ghostGeo, palette.material('ghostPb'));
    var noseGeo = new THREE.BoxGeometry(1, 1, 1);
    noseGeo.translate(0, 0.5, 0);
    var pbNose = new THREE.Mesh(noseGeo, palette.material('ghostPb'));
    pbNose.name = 'ghost-pb-nose';
    pbGhost.add(pbBody);
    pbGhost.add(pbNose);
    pbGhost.visible = false;
    pbGhost.renderOrder = 6;
    group.add(pbGhost);
    group.traverse(function (o) { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });

    // fade (0..1, ghostFade()): opacity is the role's token alpha × fade; hidden near 0
    function placeGhost(obj, role, pose, sizeIn, fade) {
      var f = fade === undefined ? 1 : fade;
      var m = palette.material(role);
      var base = m.userData.baseOpacity === undefined ? 1 : m.userData.baseOpacity;
      if (!pose || f < 0.03) { obj.visible = false; m.opacity = base; return null; }
      obj.visible = true;
      m.opacity = base * f;
      obj.position.set(pose.x, 0.3, pose.z);
      obj.rotation.y = -(pose.hdg || 0) * Math.PI / 180;
      return sizeIn || ROBOT.baseSize;
    }

    function setProgress(nextCp) {
      cps.forEach(function (c, i) {
        var st = i < nextCp ? 'done' : i === nextCp ? 'target' : 'pending';
        if (st === c.state) return;
        c.state = st;
        var m = palette.material(st === 'done' ? 'cpDone' : st === 'target' ? 'cpTarget' : 'cpPending');
        c.disc.material = m;
        c.ring.material = m;
        c.disc.visible = st !== 'target';      // the target is an open ring: the tiles show through
        c.beacon.visible = st === 'target';
      });
    }
    setProgress(1);
    return {
      group: group, spec: spec, checkpoints: cps, ghost: ghost,
      setProgress: setProgress,
      states: function () { return cps.map(function (c) { return c.state; }); },
      pulse: function (t) {
        var m = palette.material('cpTarget');
        var base = m.userData.baseOpacity === undefined ? 1 : m.userData.baseOpacity;
        var k = 0.5 + 0.5 * Math.sin(t * 5.5);
        m.opacity = base * (0.6 + 0.4 * k);
        cps.forEach(function (c) { if (c.state === 'target') c.halo.scale.setScalar(0.9 + 0.2 * k); });
      },
      // fade (0..1, ghostFade()): the ghost's opacity is its token alpha × fade; hidden near 0
      setGhost: function (pose, sizeIn, fade) {
        var s = placeGhost(ghost, 'ghost', pose, sizeIn, fade);
        if (s) ghost.scale.set(s, GHOST.height, s);
      },
      ghostOpacity: function () { return ghost.visible ? palette.material('ghost').opacity : 0; },
      pbGhost: pbGhost,
      setPbGhost: function (pose, sizeIn, fade) {
        var s = placeGhost(pbGhost, 'ghostPb', pose, sizeIn, fade);
        if (!s) return;
        pbBody.scale.set(s, GHOST.height, s);
        pbNose.scale.set(s, GHOST.height + 1.5, s * GHOST.nose);    // robot frame: −z is forward
        pbNose.position.set(0, 0, -s / 2 + s * GHOST.nose / 2);
      },
      pbGhostOpacity: function () { return pbGhost.visible ? palette.material('ghostPb').opacity : 0; },
      meshCount: function () { var n = 0; group.traverse(function (o) { if (o.isMesh) n++; }); return n; },
      dispose: function () {
        var seen = [];
        group.traverse(function (o) { if (o.geometry && seen.indexOf(o.geometry) === -1) { seen.push(o.geometry); o.geometry.dispose(); } });
      }
    };
  }

  // ── STL ───────────────────────────────────────────────────────────────────
  var STL_MAX_FACES = 100000, STL_WARN_FACES = 50000;
  // Parse and check an uploaded STL (ArrayBuffer) with the vendored STLLoader.
  // Returns { ok, geometry, faces, warn } or { ok: false, reason, message }.
  function parseSTL(THREE, buffer) {
    function no(reason, message) { return { ok: false, reason: reason, message: message }; }
    if (!buffer || !(buffer.byteLength > 0)) return no('empty', 'The file is empty.');
    if (!THREE || typeof THREE.STLLoader !== 'function') return no('loader', 'The STL reader did not load.');
    var geometry;
    try { geometry = new THREE.STLLoader().parse(buffer); }
    catch (e) { return no('corrupt', 'That file is not a readable STL model.'); }
    var pos = geometry && geometry.attributes && geometry.attributes.position;
    var faces = pos ? Math.floor(pos.count / 3) : 0;
    if (!faces) { if (geometry && geometry.dispose) geometry.dispose(); return no('empty', 'That STL file has no triangles.'); }
    if (faces > STL_MAX_FACES) { geometry.dispose(); return no('too-many-faces', 'That model has ' + faces + ' triangles; the limit is 100,000. Simplify it and try again.'); }
    var arr = pos.array;
    for (var i = 0; i < arr.length; i++) {
      if (!isFinite(arr[i])) { geometry.dispose(); return no('corrupt', 'That STL file has broken coordinates.'); }
    }
    geometry.computeBoundingBox();
    var bb = geometry.boundingBox;
    var maxDim = Math.max(bb.max.x - bb.min.x, bb.max.y - bb.min.y, bb.max.z - bb.min.z);
    if (!(maxDim > 0) || !isFinite(maxDim)) { geometry.dispose(); return no('empty', 'That STL model has no size.'); }
    return { ok: true, geometry: geometry, faces: faces, warn: faces > STL_WARN_FACES };
  }

  // Scale an accepted STL geometry so its largest side is sizeIn, centred, on the tiles.
  function fitSTL(THREE, geometry, sizeIn) {
    geometry.computeBoundingBox();
    var size = new THREE.Vector3();
    geometry.boundingBox.getSize(size);
    var maxDim = Math.max(size.x, size.y, size.z);
    if (maxDim > 0) { var s = sizeIn / maxDim; geometry.scale(s, s, s); }
    geometry.computeBoundingBox();
    var c = new THREE.Vector3();
    geometry.boundingBox.getCenter(c);
    geometry.translate(-c.x, -geometry.boundingBox.min.y, -c.z);
    if (!geometry.attributes.normal) geometry.computeVertexNormals();
    return geometry;
  }

  // ── Frame-time ladder ─────────────────────────────────────────────────────
  // Detail tiers, best first. view3d.js applies them; the ladder only picks one.
  var TIERS = [
    { pixelRatio: 'device', shadows: 'soft', shadowMap: 2048, rollers: true },   // 0: up to 2× device pixels, PCF soft shadows
    { pixelRatio: 1, shadows: 'soft', shadowMap: 1024, rollers: true },          // 1: one pixel per CSS pixel, smaller map
    { pixelRatio: 1, shadows: 'basic', shadowMap: 512, rollers: true },          // 2: hard shadows, smaller map again
    { pixelRatio: 1, shadows: 'off', shadowMap: 0, rollers: false },             // 3: no shadows, plain wheels
    { pixelRatio: 0.75, shadows: 'off', shadowMap: 0, rollers: false }           // 4: fewer pixels
  ];
  function tierSettings(tier, devicePixelRatio) {
    var t = TIERS[Math.max(0, Math.min(TIERS.length - 1, tier | 0))];
    return { pixelRatio: t.pixelRatio === 'device' ? Math.min(devicePixelRatio || 1, 2) : t.pixelRatio, shadows: t.shadows, shadowMap: t.shadowMap, rollers: t.rollers };
  }

  function percentile(values, p) {
    if (!values || !values.length) return NaN;
    var s = values.slice().sort(function (a, b) { return a - b; });
    var i = Math.min(s.length - 1, Math.max(0, Math.ceil(p * s.length) - 1));
    return s[i];
  }

  // A pure state machine over requestAnimationFrame intervals (ms). Intervals are
  // collected in windows; a window is slow when its p90 is above slowMs and fast when
  // it is below fastMs. Sustained slow windows step down one tier, a long run of fast
  // windows steps up one. A step up that turns slow again within `probation` windows
  // pins that tier as out of reach for good, and every later step up needs twice as
  // many fast windows as the one before, so the ladder never flips back and forth.
  // Every step down is a trial: unless the next `trialWindows` windows are at least
  // minGain (10%) faster than the slow windows that caused it, the ladder tries the
  // next tier down against the same baseline (two tiers can render alike, e.g. tiers
  // 0 and 1 on a 1× screen); if no lower tier helps, it goes back to where it started
  // and never steps below it again. So it never settles on a tier that is no faster,
  // or even slower, than the one above it.
  // Intervals over maxIntervalMs (a stall, a background tab) are ignored, and
  // skip(n) drops the next n samples (after entering 3D, a resize, a tier change).
  function PerfLadder(opts) {
    if (!(this instanceof PerfLadder)) return new PerfLadder(opts);
    var o = opts || {};
    this.maxTier = o.maxTier === undefined ? TIERS.length - 1 : o.maxTier;
    this.windowSize = o.windowSize || 30;
    this.slowMs = o.slowMs || 25;
    this.fastMs = o.fastMs || 18;
    this.downAfter = o.downAfter || 2;
    this.upAfter = o.upAfter || 10;
    this.probation = o.probation || 20;
    this.maxIntervalMs = o.maxIntervalMs || 100;
    this.settleFrames = o.settleFrames === undefined ? 20 : o.settleFrames;
    this.trialWindows = o.trialWindows || 2;
    this.minGain = o.minGain === undefined ? 0.1 : o.minGain;
    this.lowest = this.maxTier;
    this.reset(o.tier || 0);
  }
  PerfLadder.prototype.reset = function (tier) {
    this.tier = tier || 0;
    this.floor = 0;              // the best tier still allowed
    this.buf = [];
    this.slow = 0; this.fast = 0;
    this.need = this.upAfter;
    this.sinceUp = Infinity;
    this.skipLeft = this.settleFrames;
    this.windows = 0;
    this.changes = [];
    this.recent = [];            // the last few windows' p90
    this.trial = null;           // { from, before, after[] } while a step down is being judged
    this.maxTier = this.lowest;
  };
  PerfLadder.prototype.skip = function (n) {
    this.skipLeft = Math.max(this.skipLeft, n === undefined ? this.settleFrames : n);
    this.buf.length = 0;
  };
  PerfLadder.prototype.sample = function (ms) {
    if (this.skipLeft > 0) { this.skipLeft--; return null; }
    if (!(ms > 0) || ms > this.maxIntervalMs) return null;
    this.buf.push(ms);
    if (this.buf.length < this.windowSize) return null;
    var p90 = percentile(this.buf, 0.9);
    this.buf.length = 0;
    this.windows++;
    this.sinceUp++;
    if (p90 > this.slowMs) { this.slow++; this.fast = 0; }
    else if (p90 < this.fastMs) { this.fast++; this.slow = 0; }
    else { this.slow = 0; this.fast = 0; }
    this.recent.push(p90);
    if (this.recent.length > this.downAfter) this.recent.shift();
    var from = this.tier, why;
    var mean = function (a) { return a.reduce(function (x, y) { return x + y; }, 0) / a.length; };
    if (this.trial) {
      this.trial.after.push(p90);
      if (this.trial.after.length < this.trialWindows) return { tier: this.tier, changed: false, p90: p90 };
      var gain = 1 - mean(this.trial.after) / this.trial.before;
      if (gain >= this.minGain) { this.trial = null; return { tier: this.tier, changed: false, p90: p90 }; }
      if (this.tier < this.maxTier) {     // no faster here: try one further down, same baseline
        this.trial.after = [];
        this.tier++;
        why = 'no-gain, deeper';
      } else {                            // nothing below helps: back, and stay at or above it
        this.tier = this.trial.from;
        this.maxTier = this.trial.from;
        this.trial = null;
        why = 'no-gain, back';
      }
    } else if (this.slow >= this.downAfter && this.tier < this.maxTier) {
      if (this.sinceUp <= this.probation) this.floor = Math.max(this.floor, this.tier + 1);
      if (this.sinceUp !== Infinity) this.need *= 2;
      this.trial = { from: this.tier, before: mean(this.recent), after: [] };
      this.tier++;
      why = 'slow';
    } else if (this.fast >= this.need && this.tier > this.floor) {
      this.tier--;
      this.sinceUp = 0;
      why = 'fast';
    } else {
      return { tier: this.tier, changed: false, p90: p90 };
    }
    this.slow = 0; this.fast = 0;
    this.recent.length = 0;
    this.skipLeft = this.settleFrames;
    this.changes.push({ from: from, to: this.tier, p90: p90, window: this.windows, why: why });
    return { tier: this.tier, changed: true, from: from, p90: p90, why: why };
  };

  var api = {
    FT: FT, FIELD_IN: FIELD_IN, HALF_IN: HALF_IN,
    ROLES: ROLES, LIGHT_TOKENS: LIGHT_TOKENS, RESERVED_TOKENS: RESERVED_TOKENS,
    HIVE: HIVE, FLOWER: FLOWER, BALL: BALL, TILE: TILE, TAGS: TAGS, TAG_IDS: TAG_IDS, PERIMETER: PERIMETER, ROBOT: ROBOT, WHEEL_IDS: WHEEL_IDS,
    CHASE: CHASE, DRIVER_STATIONS: DRIVER_STATIONS, TIERS: TIERS,
    parseCssColor: parseCssColor, makePalette: makePalette,
    zoneBox: zoneBox, elementSpec: elementSpec, perimeterSpec: perimeterSpec, robotSpec: robotSpec,
    levelOverlaySpec: levelOverlaySpec, contactRollerAxis: contactRollerAxis,
    buildElement: buildElement, buildMarkings: buildMarkings, paintTiles: paintTiles, cameraBox: cameraBox, buildPerimeter: buildPerimeter, buildRobot: buildRobot, buildLevelOverlay: buildLevelOverlay,
    objectBox: objectBox,
    wheelSpeeds: wheelSpeeds, wheelStep: wheelStep,
    chasePose: chasePose, driverStationPose: driverStationPose, ghostFade: ghostFade, GHOST: GHOST, TARGET: TARGET,
    parseSTL: parseSTL, fitSTL: fitSTL, STL_MAX_FACES: STL_MAX_FACES,
    tierSettings: tierSettings, percentile: percentile, PerfLadder: PerfLadder
  };
  root.RTFieldModels = api;
})(typeof window !== 'undefined' ? window : globalThis);
