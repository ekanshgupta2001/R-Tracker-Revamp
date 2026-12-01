// ── R-Tracker TeleOp — the daily challenge ─────────────────────────────────
// One level a day, the same for everyone on the same local date and different the
// next day, with no network and no account: the date key ('YYYY-MM-DD' from the
// device's LOCAL calendar — never toISOString(), which is UTC and would roll over at
// the wrong hour) is hashed with FNV-1a ('rt-daily-v1|' + key) into a mulberry32
// seed, which draws
//   • the level, 1–12, playable whatever is unlocked,
//   • a transform of its path: rot180 (−x, −y, h + 180) is always allowed — the HIVE
//     and the four FLOWERS map onto themselves under it — and the two mirrors only
//     when the mirrored path passes the same clearance rule every level path passes
//     (tests/driver-rating.test.js: on the field, a clear spawn, and every point of
//     every segment clear of every element by the accuracy corridor unless within
//     reach of a checkpoint, and never in contact),
//   • the heading the robot starts at: 0, 90, 180 or −90.
// Daily runs are practice: js/teleop/levels.js runs them with lvl.kind === 'daily'
// and keeps the day's best in driver.daily (never in runs, levels, stars, unlocks or
// the rating).
//
// DOM-free; tests/daily.test.js runs it in a Node vm. Test hook: window.RT_DAILY_DATE
// ('YYYY-MM-DD') stands in for today.
// Exposes: window.RTDaily
(function (root) {
  'use strict';

  var KEY_PREFIX = 'rt-daily-v1|';
  var TRANSFORMS = ['rot180', 'mirror-x', 'mirror-y'];
  var ALWAYS = { rot180: true };                // field elements are symmetric under these
  var HEADINGS = [0, 90, 180, -90];
  var XF_WORDS = { rot180: 'rotated 180°', 'mirror-x': 'mirrored left to right', 'mirror-y': 'mirrored top to bottom' };
  var HDG_WORDS = { 0: 'north', 90: 'east', 180: 'south', '-90': 'west' };
  var DEFAULTS = { halfRobot: 18 / 24, fieldHalf: 6, tol: 1 / 3, reach: 1, samples: 400 };

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  // The local calendar date of a Date.
  function dateKey(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function isKey(s) {
    var m = typeof s === 'string' && /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (!m) return false;
    var d = new Date(+m[1], +m[2] - 1, +m[3]);
    return dateKey(d) === s;
  }
  function todayKey() {
    var o = root.RT_DAILY_DATE;
    if (isKey(o)) return o;
    return dateKey(new Date());
  }
  // 'YYYY-MM-DD' → the local Date at noon that day (for formatting and stepping days).
  function keyDate(key) { var p = key.split('-'); return new Date(+p[0], +p[1] - 1, +p[2], 12); }

  // FNV-1a, 32-bit (offset basis 2166136261, prime 16777619).
  function fnv1a(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }
  // mulberry32: a small seeded PRNG, uniform in [0, 1).
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 1831565813) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function wrap180(a) { var w = ((a + 180) % 360 + 360) % 360 - 180; return w === -180 ? 180 : w + 0; }
  // A path point (feet, +y north, h clockwise from north) under a transform.
  function transformPoint(p, xf) {
    if (xf === 'rot180') return { x: -p.x + 0, y: -p.y + 0, h: wrap180(p.h + 180) };
    if (xf === 'mirror-x') return { x: -p.x + 0, y: p.y, h: wrap180(-p.h) };
    if (xf === 'mirror-y') return { x: p.x, y: -p.y + 0, h: wrap180(180 - p.h) };
    return { x: p.x, y: p.y, h: p.h };
  }
  function transformPath(path, xf) { return path.map(function (p) { return transformPoint(p, xf); }); }
  function transformZone(z, xf) {
    var c = transformPoint({ x: z.x, y: z.y, h: 0 }, xf);
    return { name: z.name, x: c.x, y: c.y, w: z.w, h: z.h };
  }

  // The level-path clearance rule (see the header). zones: COLLISION_ZONES.
  function pathClear(path, zones, opts) {
    var o = opts || {};
    var half = o.halfRobot || DEFAULTS.halfRobot, wall = (o.fieldHalf || DEFAULTS.fieldHalf) - half;
    var tol = o.tol || DEFAULTS.tol, reach = o.reach || DEFAULTS.reach, n = o.samples || DEFAULTS.samples;
    function clearance(px, py, z) {
      var gx = Math.max(0, z.x - z.w / 2 - px, px - (z.x + z.w / 2));
      var gy = Math.max(0, z.y - z.h / 2 - py, py - (z.y + z.h / 2));
      return Math.max(gx, gy) - half;
    }
    for (var i = 0; i < path.length; i++) if (Math.abs(path[i].x) > wall + 1e-9 || Math.abs(path[i].y) > wall + 1e-9) return false;
    for (var zi = 0; zi < zones.length; zi++) {
      var z = zones[zi];
      if (clearance(path[0].x, path[0].y, z) < tol) return false;
      for (var s = 0; s < path.length - 1; s++) {
        var a = path[s], b = path[s + 1];
        for (var k = 0; k <= n; k++) {
          var t = k / n, x = a.x + t * (b.x - a.x), y = a.y + t * (b.y - a.y);
          var c = clearance(x, y, z);
          if (c >= tol) continue;
          var docking = false;
          for (var j = 1; j < path.length && !docking; j++) docking = Math.hypot(x - path[j].x, y - path[j].y) <= reach;
          if (!(docking && c > 0)) return false;
        }
      }
    }
    return true;
  }

  // The transforms allowed for a level: rot180, plus each mirror whose path is clear.
  function allowedTransforms(def, zones, opts) {
    return TRANSFORMS.filter(function (xf) { return ALWAYS[xf] || pathClear(transformPath(def.path, xf), zones, opts); });
  }

  // The challenge for a date key: { date, levelId, xf, startHdg, name, tier, timeLimit, path }.
  // levels: LEVELS (js/teleop/levels.js); zones: COLLISION_ZONES (js/teleop/robot.js).
  function challenge(key, levels, zones, opts) {
    var rng = mulberry32(fnv1a(KEY_PREFIX + key));
    var def = levels[Math.floor(rng() * levels.length)];
    var xfs = allowedTransforms(def, zones, opts);
    var xf = xfs[Math.floor(rng() * xfs.length)];
    var startHdg = HEADINGS[Math.floor(rng() * HEADINGS.length)];
    return { date: key, levelId: def.id, xf: xf, startHdg: startHdg, name: def.name, tier: def.tier, timeLimit: def.timeLimit, path: transformPath(def.path, xf) };
  }

  // "Level 7 · Pollen Run · rotated 180° · start facing east"
  function describe(ch) {
    return 'Level ' + ch.levelId + ' · ' + ch.name + ' · ' + XF_WORDS[ch.xf] + ' · start facing ' + HDG_WORDS[ch.startHdg];
  }

  root.RTDaily = {
    KEY_PREFIX: KEY_PREFIX, TRANSFORMS: TRANSFORMS, HEADINGS: HEADINGS, XF_WORDS: XF_WORDS, HDG_WORDS: HDG_WORDS,
    dateKey: dateKey, isKey: isKey, todayKey: todayKey, keyDate: keyDate,
    fnv1a: fnv1a, mulberry32: mulberry32,
    transformPoint: transformPoint, transformPath: transformPath, transformZone: transformZone,
    pathClear: pathClear, allowedTransforms: allowedTransforms, challenge: challenge, describe: describe
  };
})(typeof window !== 'undefined' ? window : globalThis);
