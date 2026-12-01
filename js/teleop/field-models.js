// ── R-Tracker TeleOp — 3D models (field elements, robot, level overlay) ────────
// Everything with a shape that the 3D view (js/teleop/view3d.js) draws: the robot,
// the HIVE and the four FLOWERS, the perimeter and a level's path. DOM-free: the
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
    field: '--sim-field',                 // tint over the field picture (white = as drawn)
    wall: '--sim-wall',                   // clear polycarbonate panels
    wallFrame: '--sim-wall-frame',        // perimeter top and bottom rails
    post: '--sim-post',                   // perimeter corner posts
    hive: '--sim-hive',                   // HIVE frame (grey in the field image)
    hiveAccent: '--sim-hive-accent',      // the yellow bars beside the HIVE spine
    hiveCellRed: '--sim-hive-cell-red',
    hiveCellBlue: '--sim-hive-cell-blue',
    hiveCellInner: '--sim-hive-cell-inner',
    flower: '--sim-flower',
    flowerCentre: '--sim-flower-centre',
    chassis: '--sim-chassis',             // aluminium channel
    plate: '--sim-plate',                 // deck plate
    wheel: '--sim-wheel',                 // wheel hubs and side plates
    roller: '--sim-roller',               // mecanum rollers, plain tyres
    hub: '--sim-hub',                     // REV Control Hub
    battery: '--sim-battery',
    allianceRed: '--sim-alliance-red',    // front bumper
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

  // Surface per role. No environment map, so metalness stays low (it would only darken).
  var SURFACES = {
    field: { roughness: 0.95 },
    wall: { roughness: 0.12, metalness: 0.05 },
    wallFrame: { roughness: 0.45, metalness: 0.25 },
    post: { roughness: 0.45, metalness: 0.25 },
    hive: { roughness: 0.5, metalness: 0.25 },
    hiveAccent: { roughness: 0.6 },
    hiveCellRed: { roughness: 0.55, side: 'double' },
    hiveCellBlue: { roughness: 0.55, side: 'double' },
    hiveCellInner: { roughness: 0.7, side: 'double' },
    flower: { roughness: 0.55 },
    flowerCentre: { roughness: 0.8 },
    chassis: { roughness: 0.38, metalness: 0.3 },
    plate: { roughness: 0.7, metalness: 0.1 },
    wheel: { roughness: 0.5, metalness: 0.2 },
    roller: { roughness: 0.85 },
    hub: { roughness: 0.6, metalness: 0.1 },
    battery: { roughness: 0.75 },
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
  // A cylinder whose axis runs along x (default along y).
  function cylX(THREE, palette, role, radius, length, segments) {
    var g = new THREE.CylinderGeometry(radius, radius, length, segments || 16);
    g.rotateZ(Math.PI / 2);
    return new THREE.Mesh(g, palette.material(role));
  }
  // A flat outline (points in plan: [x, z]) extruded upward from y0 to y1, with optional holes.
  function prism(THREE, palette, role, outline, holes, y0, y1) {
    function shapeOf(pts, Ctor) {
      var sh = new Ctor();
      // Shape coordinates are (x, −z): rotateX(−π/2) below maps the shape's y to −z and the extrusion to +y.
      sh.moveTo(pts[0][0], -pts[0][1]);
      for (var i = 1; i < pts.length; i++) sh.lineTo(pts[i][0], -pts[i][1]);
      sh.closePath();
      return sh;
    }
    var shape = shapeOf(outline, THREE.Shape);
    (holes || []).forEach(function (h) {
      if (h.circle) {
        var p = new THREE.Path();
        p.absarc(h.circle[0], -h.circle[1], h.circle[2], 0, Math.PI * 2, true);
        shape.holes.push(p);
      } else shape.holes.push(shapeOf(h, THREE.Path));
    });
    var g = new THREE.ExtrudeGeometry(shape, { depth: y1 - y0, bevelEnabled: false, steps: 1, curveSegments: 20 });
    g.rotateX(-Math.PI / 2);
    g.translate(0, y0, 0);
    return new THREE.Mesh(g, palette.material(role));
  }
  function shadows(obj, cast) {
    obj.traverse(function (o) { if (o.isMesh) { o.castShadow = !!cast; o.receiveShadow = false; } });
    return obj;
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

  // HIVE: only the recorded numbers (robot.js, Competition Manual §9: a 38.95 × 49.46 in
  // base, 44 in tall, cells hung from pivots 43.95 in up, above robot height) and what
  // the top-down field image (assets/biobuzz.webp, 1 px ≈ 0.115 in) shows: two end
  // rails and a spine on the floor with braces from the corners, a post at each pivot,
  // a pivot bar across the frame at each post, yellow bars beside the spine, and four
  // pentagonal cells on each pivot bar (blue on the north bar pointing east, red on the
  // south bar pointing west, light grey inside). In the image the cells overhang the
  // base by ~6 in east or west; here they stay inside it, so the model's box is the
  // collision zone (the overhang is not a recorded number).
  var HIVE = {
    member: 1.5,          // frame tube, square
    pivotY: 43.95,        // pivot height (top of the pivot bar)
    pivotR: 0.75,
    pivotZ: 12.5,         // pivot bars ±12.5 in from the centre, read off the image
    accentX: 2.9,         // yellow bars ±2.9 in from the spine (image)
    accentW: 2.0,
    // The cells' depth is not recorded, only that they hang above robot height (14 in):
    // drawn 16 in deep from the pivot, so the low cameras see the field under them.
    cellBottom: 27.95,
    cellW: 8, cellLen: 20, cellPoint: 2.3, cellWall: 0.5,
    cellX: [2.5, 11]      // inner edges of the two cells on each side of the spine
  };

  // FLOWER: robot.js gives 10 in along the wall × 6 in out, top ring 21.5 in up, 22 in
  // tall. The image shows a yellow hexagon against the wall with a dark round centre
  // and a yellow cross in it. Model: a post from the tiles, the hexagonal ring on top
  // (cut by the wall, so it stays inside the 6 in), the dark centre and the cross.
  var FLOWER = { ring: 21.5, post: 2.0, holeR: 1.6, holeV: 2.4 };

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

  function buildHive(THREE, palette, spec) {
    var g = new THREE.Group();
    var W = spec.width, L = spec.depth, H = spec.height, t = HIVE.member;
    var hw = W / 2, hl = L / 2;
    function add(m) { g.add(m); return m; }
    // floor frame: end rails, spine, corner braces, yellow bars
    add(boxMesh(THREE, palette, 'hive', [-hw, 0, -hl], [hw, t, -hl + t]));
    add(boxMesh(THREE, palette, 'hive', [-hw, 0, hl - t], [hw, t, hl]));
    add(boxMesh(THREE, palette, 'hive', [-t / 2, 0, -hl + t], [t / 2, t, hl - t]));
    [-1, 1].forEach(function (sz) {
      var pz = sz * HIVE.pivotZ;
      [-1, 1].forEach(function (sx) {
        var ax = sx * (hw - 1.2), az = sz * (hl - t);
        var dx = -ax, dz = pz - az, len = Math.hypot(dx, dz);
        var b = new THREE.Mesh(new THREE.BoxGeometry(1.0, t * 0.8, len), palette.material('hive'));
        b.position.set(ax + dx / 2, t * 0.4, az + dz / 2);
        b.rotation.y = Math.atan2(dx, dz);
        add(b);
      });
      // post at the pivot, from the tiles to the top
      add(boxMesh(THREE, palette, 'hive', [-t / 2 - 0.25, 0, pz - t / 2 - 0.25], [t / 2 + 0.25, H, pz + t / 2 + 0.25]));
      // pivot bar across the frame, its top at the pivot height
      var bar = cylX(THREE, palette, 'hive', HIVE.pivotR, W, 16);
      bar.position.set(0, HIVE.pivotY - HIVE.pivotR, pz);
      add(bar);
    });
    [-1, 1].forEach(function (sx) {
      var cx = sx * HIVE.accentX;
      add(boxMesh(THREE, palette, 'hiveAccent', [cx - HIVE.accentW / 2, 0, -HIVE.pivotZ], [cx + HIVE.accentW / 2, 2.0, HIVE.pivotZ]));
    });
    // cells: open pentagonal bins hung on the pivot bars, the bar running through their tops
    var w = HIVE.cellW, len = HIVE.cellLen, p = HIVE.cellPoint, wall = HIVE.cellWall;
    function pentagon(x0, x1, z0, z1, dir, pt) {
      // dir +1: the point faces +x (east); -1: faces -x (west)
      var zc = (z0 + z1) / 2;
      if (dir > 0) return [[x0, z0], [x1 - pt, z0], [x1, zc], [x1 - pt, z1], [x0, z1]];
      return [[x1, z0], [x1, z1], [x0 + pt, z1], [x0, zc], [x0 + pt, z0]];
    }
    [{ sz: -1, role: 'hiveCellBlue', dir: 1 }, { sz: 1, role: 'hiveCellRed', dir: -1 }].forEach(function (half) {
      var zc = half.sz * HIVE.pivotZ, z0 = zc - len / 2, z1 = zc + len / 2;
      [-1, 1].forEach(function (sx) {
        HIVE.cellX.forEach(function (inner) {
          var a = sx * inner, b = sx * (inner + w);
          var x0 = Math.min(a, b), x1 = Math.max(a, b);
          var outer = pentagon(x0, x1, z0, z1, half.dir, p);
          var innerPts = pentagon(x0 + wall, x1 - wall, z0 + wall, z1 - wall, half.dir, p * (w - 2 * wall) / w);
          // the hole runs the other way round for three's triangulator
          var hole = innerPts.slice().reverse();
          add(prism(THREE, palette, half.role, outer, [hole], HIVE.cellBottom, HIVE.pivotY));
          add(prism(THREE, palette, 'hiveCellInner', innerPts, null, HIVE.cellBottom, HIVE.cellBottom + 0.4));
        });
      });
    });
    g.position.set(spec.centre.x, 0, spec.centre.z);
    return g;
  }

  function buildFlower(THREE, palette, spec) {
    var g = new THREE.Group();
    var half = spec.along / 2, out = spec.out, H = spec.height;
    // regular hexagon, vertex to vertex = the length along the wall, its far flat 'out' from the wall
    var c = out - Math.sqrt(3) / 2 * half;          // centre, measured out from the wall
    var hx = half, hy = Math.sqrt(3) / 2 * half;
    var cut = c < hy ? half - (half / 2) * (c / hy) : half / 2;   // where the wall cuts the two near edges
    // local plan: x along the wall, z out from the wall (+z into the field)
    var hex = c < hy
      ? [[-cut, 0], [cut, 0], [hx, c], [half / 2, c + hy], [-half / 2, c + hy], [-hx, c]]
      : [[-half / 2, c - hy], [half / 2, c - hy], [hx, c], [half / 2, c + hy], [-half / 2, c + hy], [-hx, c]];
    var ringTop = H, ringBottom = Math.min(FLOWER.ring, H - 0.25);
    var hole = { circle: [0, FLOWER.holeV, FLOWER.holeR] };
    g.add(prism(THREE, palette, 'flower', hex, [hole], ringBottom, ringTop));
    // the post, against the wall, up to the ring
    g.add(boxMesh(THREE, palette, 'hive', [-FLOWER.post / 2, 0, 0], [FLOWER.post / 2, ringBottom, FLOWER.post]));
    // dark centre and the yellow cross on it
    var disc = new THREE.Mesh(new THREE.CylinderGeometry(FLOWER.holeR, FLOWER.holeR, 0.4, 24), palette.material('flowerCentre'));
    disc.position.set(0, ringBottom + 0.1, FLOWER.holeV);
    g.add(disc);
    var arm = FLOWER.holeR * 1.3, armW = FLOWER.holeR * 0.42;
    g.add(boxMesh(THREE, palette, 'flower', [-arm / 2, ringBottom + 0.3, FLOWER.holeV - armW / 2], [arm / 2, ringBottom + 0.45, FLOWER.holeV + armW / 2]));
    g.add(boxMesh(THREE, palette, 'flower', [-armW / 2, ringBottom + 0.3, FLOWER.holeV - arm / 2], [armW / 2, ringBottom + 0.45, FLOWER.holeV + arm / 2]));
    // turn the local "out" (+z) to face into the field from its wall
    var rot = { north: 0, south: Math.PI, east: -Math.PI / 2, west: Math.PI / 2 }[spec.wall] || 0;
    var b = spec.box;
    var pos = {
      north: [spec.centre.x, b.minZ], south: [spec.centre.x, b.maxZ],
      east: [b.maxX, spec.centre.z], west: [b.minX, spec.centre.z]
    }[spec.wall] || [spec.centre.x, spec.centre.z];
    g.rotation.y = rot;
    g.position.set(pos[0], 0, pos[1]);
    return g;
  }

  // One collision zone as a solid, opaque game element (plain meshes only: no
  // InstancedMesh, so a bounding box of the group is the element's real extent).
  function buildElement(THREE, palette, zone) {
    var spec = elementSpec(zone);
    var g = spec.kind === 'hive' ? buildHive(THREE, palette, spec)
          : spec.kind === 'flower' && spec.wall ? buildFlower(THREE, palette, spec)
          : (function () {
              var grp = new THREE.Group();
              grp.add(boxMesh(THREE, palette, 'hive', [spec.box.minX, 0, spec.box.minZ], [spec.box.maxX, spec.height, spec.box.maxZ]));
              return grp;
            })();
    g.name = zone.name;
    g.userData.zone = zone;
    g.userData.kind = spec.kind;
    return shadows(g, true);
  }

  // ── Perimeter ─────────────────────────────────────────────────────────────
  // 12 in walls on the field edge: aluminium bottom and top rails, a clear
  // polycarbonate panel between them, a post at each corner. Everything sits
  // outside the 144 in square, so the inner faces are the field edge.
  var PERIMETER = { height: 12, rail: 1.0, railDepth: 1.0, panel: 0.25, post: 2.0 };

  function perimeterSpec() {
    return { inner: HALF_IN, height: PERIMETER.height, rail: PERIMETER.rail, panel: PERIMETER.panel, post: PERIMETER.post, outer: HALF_IN + PERIMETER.post };
  }

  function buildPerimeter(THREE, palette) {
    var P = PERIMETER, g = new THREE.Group(), H = P.height, a = HALF_IN;
    g.name = 'perimeter';
    // one side, built along x at z = -a (north), then turned for the others
    function side(name, rotY) {
      var s = new THREE.Group();
      s.name = name;
      s.userData.side = name;
      s.add(boxMesh(THREE, palette, 'wallFrame', [-a, 0, -a - P.railDepth], [a, P.rail, -a]));
      s.add(boxMesh(THREE, palette, 'wallFrame', [-a, H - P.rail, -a - P.railDepth], [a, H, -a]));
      var panel = boxMesh(THREE, palette, 'wall', [-a, P.rail, -a - P.panel], [a, H - P.rail, -a]);
      panel.renderOrder = 2;
      s.add(panel);
      s.rotation.y = rotY;
      return s;
    }
    g.add(side('north', 0));
    g.add(side('east', -Math.PI / 2));
    g.add(side('south', Math.PI));
    g.add(side('west', Math.PI / 2));
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (c) {
      var x0 = c[0] < 0 ? -a - P.post : a, z0 = c[1] < 0 ? -a - P.post : a;
      var post = boxMesh(THREE, palette, 'post', [x0, 0, z0], [x0 + P.post, H, z0 + P.post]);
      post.userData.side = 'corner';
      g.add(post);
    });
    g.traverse(function (o) { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
    return g;
  }

  // ── Robot ─────────────────────────────────────────────────────────────────
  // A typical 18 in mecanum robot (the drivetrain drive.js models): two aluminium
  // U-channel side rails and two cross members, a deck plate, a REV Control Hub and
  // a battery on the deck, two slim uprights on the back edge (about 14 in tall; seen
  // from the chase camera they stand beside the deck, never in the view ahead), a
  // front bumper in the alliance colour, and four 96 mm mecanum wheels.
  var ROBOT = {
    baseSize: 18, height: 14,
    wheelRadius: 96 / 25.4 / 2,   // 1.89 in
    wheelHalfWidth: 0.85,         // rollers included
    rollers: 10,
    rollerLen: 1.9, rollerMaxR: 0.42, rollerEndR: 0.2,
    sideGap: 0.1,                 // wheel face to the footprint edge
    wheelBase: 6.25,              // wheel centre fore/aft at 18 in (12.5 in wheelbase)
    channel: 1.5, wallT: 0.12,    // U-channel section and wall thickness
    upright: 1.0,                 // the two rear uprights, 1 in square tube
    channelY: 1.05,               // bottom of the channels
    plateT: 0.25,
    bumperDepth: 0.75, bumperY: [0.9, 3.9],
    hub: [4.1, 1.0, 5.6],         // REV Control Hub, x × y × z
    battery: [3.1, 1.7, 5.7]      // 12 V slim battery
  };
  var WHEEL_IDS = ['fl', 'fr', 'bl', 'br'];

  function robotSpec(sizeIn) {
    var S = Math.max(8, Math.min(36, sizeIn || ROBOT.baseSize));
    var k = S / ROBOT.baseSize, half = S / 2, R = ROBOT.wheelRadius, C = ROBOT.channel;
    var wx = half - ROBOT.sideGap - ROBOT.wheelHalfWidth;
    var wz = Math.min(ROBOT.wheelBase * k, half - R - 0.6);
    var railX = wx - ROBOT.wheelHalfWidth - 0.15 - C / 2;        // side rail centre, inboard of the wheel
    var front = -half + ROBOT.bumperDepth, rear = half;
    var y0 = ROBOT.channelY, y1 = y0 + C, deck = y1 + ROBOT.plateT;
    var deckX = railX + C / 2;
    var wheels = WHEEL_IDS.map(function (id) {
      // Contact-roller axis: FL and BR along (right, forward) = (1, 1), FR and BL along (1, −1).
      // Seen from above, the top rollers then form an X — the layout drive.js's wheel powers assume.
      return { id: id, x: id.charAt(1) === 'r' ? wx : -wx, y: R, z: id.charAt(0) === 'f' ? -wz : wz, hand: (id === 'fl' || id === 'br') ? 1 : -1 };
    });
    // hub and battery side by side on the deck, clear of the uprights at the back
    var hz = Math.min(half * 0.12, half - 6.7);
    var U = ROBOT.upright;
    var parts = [
      { name: 'rail-left', role: 'chassis', channel: 'z', min: [-railX - C / 2, y0, front], max: [-railX + C / 2, y1, rear] },
      { name: 'rail-right', role: 'chassis', channel: 'z', min: [railX - C / 2, y0, front], max: [railX + C / 2, y1, rear] },
      { name: 'cross-front', role: 'chassis', channel: 'x', min: [-railX + C / 2, y0, front], max: [railX - C / 2, y1, front + C] },
      { name: 'cross-rear', role: 'chassis', channel: 'x', min: [-railX + C / 2, y0, rear - C], max: [railX - C / 2, y1, rear] },
      { name: 'plate', role: 'plate', min: [-deckX, y1, front], max: [deckX, deck, rear - 0.01] },
      { name: 'control-hub', role: 'hub', min: [deckX - 0.3 - ROBOT.hub[0], deck, hz - ROBOT.hub[2] / 2], max: [deckX - 0.3, deck + ROBOT.hub[1], hz + ROBOT.hub[2] / 2] },
      { name: 'battery', role: 'battery', min: [-deckX + 0.3, deck, hz - ROBOT.battery[2] / 2], max: [-deckX + 0.3 + ROBOT.battery[0], deck + ROBOT.battery[1], hz + ROBOT.battery[2] / 2] },
      { name: 'upright-left', role: 'chassis', min: [-railX - U / 2, deck, rear - U - 0.2], max: [-railX + U / 2, ROBOT.height, rear - 0.2] },
      { name: 'upright-right', role: 'chassis', min: [railX - U / 2, deck, rear - U - 0.2], max: [railX + U / 2, ROBOT.height, rear - 0.2] },
      { name: 'bumper', role: 'alliance', min: [-half + ROBOT.sideGap, ROBOT.bumperY[0], -half], max: [half - ROBOT.sideGap, ROBOT.bumperY[1], front] }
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

  // A U-channel (open side down) along x or z: top web and two walls.
  function channelMesh(THREE, palette, role, min, max, along) {
    var g = new THREE.Group(), t = ROBOT.wallT;
    g.add(boxMesh(THREE, palette, role, [min[0], max[1] - t, min[2]], [max[0], max[1], max[2]]));
    if (along === 'z') {
      g.add(boxMesh(THREE, palette, role, [min[0], min[1], min[2]], [min[0] + t, max[1] - t, max[2]]));
      g.add(boxMesh(THREE, palette, role, [max[0] - t, min[1], min[2]], [max[0], max[1] - t, max[2]]));
    } else {
      g.add(boxMesh(THREE, palette, role, [min[0], min[1], min[2]], [max[0], max[1] - t, min[2] + t]));
      g.add(boxMesh(THREE, palette, role, [min[0], min[1], max[2] - t], [max[0], max[1] - t, max[2]]));
    }
    return g;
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
    return new THREE.LatheGeometry(pts, 8);
  }

  // The robot at a given size (cfg.robotSz, inches). The chassis layout scales with
  // the size in x and z (so the 3D footprint matches the 2D robot) while the wheels,
  // channels, hub and battery keep their real sizes. Returns a model:
  //   group           robot frame (add it to an object that carries the pose)
  //   setWheelAngles({fl, fr, bl, br})  radians rolled forward
  //   setRollers(bool)  mecanum rollers (true) or plain wheels (the low-detail tier)
  //   setAlliance('red'|'blue')
  function buildRobot(THREE, palette, sizeIn, alliance) {
    var spec = robotSpec(sizeIn);
    var group = new THREE.Group();
    group.name = 'robot';
    var bumper = null;
    spec.parts.forEach(function (p) {
      var role = p.role === 'alliance' ? (alliance === 'blue' ? 'allianceBlue' : 'allianceRed') : p.role;
      var obj = p.channel ? channelMesh(THREE, palette, role, p.min, p.max, p.channel) : boxMesh(THREE, palette, role, p.min, p.max);
      obj.name = p.name;
      if (p.role === 'alliance') bumper = obj;
      group.add(obj);
    });

    // wheels: hub and side plates per wheel (they spin), one InstancedMesh for all 40 rollers
    var R = spec.wheel.radius, N = spec.wheel.rollers, Rc = spec.wheel.rollerCentre;
    var wheelGroups = {}, plain = [];
    var hubGeo = new THREE.CylinderGeometry(0.75, 0.75, 1.1, 12); hubGeo.rotateZ(Math.PI / 2);
    var sideGeo = new THREE.CylinderGeometry(1.25, 1.25, 0.12, 20); sideGeo.rotateZ(Math.PI / 2);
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
      var pw = new THREE.Mesh(plainGeo, palette.material('roller'));
      pw.name = 'plain-wheel';
      pw.visible = false;
      wg.add(pw);
      plain.push(pw);
      wheelGroups[w.id] = wg;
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
    setWheelAngles(angles);
    shadows(group, true);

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
        var m = palette.material(a === 'blue' ? 'allianceBlue' : 'allianceRed');
        if (bumper) bumper.traverse(function (o) { if (o.isMesh) o.material = m; });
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
  // the next checkpoint and more than two tiles ahead are in view, and the slim rear
  // uprights only hide the tiles right beside the robot's nose. Near a wall the camera
  // may stand outside the field (up to `outside` in from the centre): from 40 in up it
  // looks over the 12 in wall, so the view stays a forward one. Over a field element
  // (`obstacles`: world boxes, e.g. zoneBox(zone)) it rises clear of the element's top.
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
    (obstacles || []).forEach(function (b) {
      if (px > b.minX - m && px < b.maxX + m && pz > b.minZ - m && pz < b.maxZ + m) y = Math.max(y, b.maxY + CHASE.clear);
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
    { pixelRatio: 'device', shadows: 'soft', shadowMap: 1024, rollers: true },   // 0: up to 2× device pixels, PCF soft shadows
    { pixelRatio: 1, shadows: 'soft', shadowMap: 1024, rollers: true },          // 1
    { pixelRatio: 1, shadows: 'basic', shadowMap: 512, rollers: true },          // 2: hard shadows, smaller map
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
    HIVE: HIVE, FLOWER: FLOWER, PERIMETER: PERIMETER, ROBOT: ROBOT, WHEEL_IDS: WHEEL_IDS,
    CHASE: CHASE, DRIVER_STATIONS: DRIVER_STATIONS, TIERS: TIERS,
    parseCssColor: parseCssColor, makePalette: makePalette,
    zoneBox: zoneBox, elementSpec: elementSpec, perimeterSpec: perimeterSpec, robotSpec: robotSpec,
    levelOverlaySpec: levelOverlaySpec, contactRollerAxis: contactRollerAxis,
    buildElement: buildElement, buildPerimeter: buildPerimeter, buildRobot: buildRobot, buildLevelOverlay: buildLevelOverlay,
    objectBox: objectBox,
    wheelSpeeds: wheelSpeeds, wheelStep: wheelStep,
    chasePose: chasePose, driverStationPose: driverStationPose, ghostFade: ghostFade, GHOST: GHOST, TARGET: TARGET,
    parseSTL: parseSTL, fitSTL: fitSTL, STL_MAX_FACES: STL_MAX_FACES,
    tierSettings: tierSettings, percentile: percentile, PerfLadder: PerfLadder
  };
  root.RTFieldModels = api;
})(typeof window !== 'undefined' ? window : globalThis);
