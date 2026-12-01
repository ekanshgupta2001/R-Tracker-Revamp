// ── R-Tracker TeleOp — personal-best traces (the ghost and the splits) ─────
// A level run is recorded as the robot's pose every 100 ms of level time. The
// fastest completed, rated run of each level is kept in driver.traces
// (js/schema.js, schema 7) and replayed as a translucent ghost in 2D and 3D,
// with a split at every checkpoint against that run.
//
// DOM-free and allocation-free per frame: the Recorder writes into arrays sized
// once, and poseAt() writes into an object the caller owns. tests/ghost.test.js
// runs it in a Node vm.
//
// Stored trace: { v: 1, ms, rs, q, cp, at }
//   ms  run time (ms); rs  robot size (in) the run was driven with
//   q   integers, three per sample: the first sample absolute — x and y in 0.05 ft
//       steps (the 12 ft field is ±120), heading in whole degrees — then deltas, the
//       heading delta wrapped to [−180, 180)
//   cp  the run's time (ms) at each checkpoint, ascending
//   at  when it was set (epoch ms)
//
// Exposes: window.RTGhost
(function (root) {
  'use strict';

  var SAMPLE_MS = 100;
  var MAX_SAMPLES = 300;           // = RTSchema.LIMITS.tracePoints: 30 s, the longest limit is 29 s
  var POS_STEP = 0.05;             // ft per step

  // Degrees to [−180, 180).
  function wrap180(a) { return ((a + 180) % 360 + 360) % 360 - 180; }

  // Records a run into preallocated arrays: one sample at every multiple of 100 ms,
  // interpolated between the frames either side of it (heading the short way round).
  function Recorder(max) {
    this.max = max || MAX_SAMPLES;
    this.x = new Float64Array(this.max);
    this.y = new Float64Array(this.max);
    this.h = new Float64Array(this.max);
    this.reset();
  }
  Recorder.prototype.reset = function () {
    this.n = 0;
    this.nextT = 0;
    this.pt = -1; this.px = 0; this.py = 0; this.ph = 0;
  };
  // tMs: level time of this frame; call once per frame, in order.
  Recorder.prototype.sample = function (tMs, x, y, h) {
    if (this.pt < 0) { this.pt = tMs; this.px = x; this.py = y; this.ph = h; }
    while (this.n < this.max && this.nextT <= tMs) {
      var span = tMs - this.pt;
      var f = span > 0 ? Math.max(0, Math.min(1, (this.nextT - this.pt) / span)) : 1;
      this.x[this.n] = this.px + (x - this.px) * f;
      this.y[this.n] = this.py + (y - this.py) * f;
      this.h[this.n] = wrap180(this.ph + wrap180(h - this.ph) * f);
      this.n++;
      this.nextT += SAMPLE_MS;
    }
    this.pt = tMs; this.px = x; this.py = y; this.ph = h;
  };

  // Samples (parallel arrays, the first n used) → the stored integer list.
  function encode(xs, ys, hs, n) {
    var q = [];
    var px = 0, py = 0, ph = 0;
    for (var i = 0; i < n; i++) {
      var qx = Math.round(xs[i] / POS_STEP), qy = Math.round(ys[i] / POS_STEP), qh = wrap180(Math.round(hs[i]));
      if (i === 0) q.push(qx, qy, qh);
      else q.push(qx - px, qy - py, wrap180(qh - ph));
      px = qx; py = qy; ph = qh;
    }
    // no negative zeros in the file
    for (var k = 0; k < q.length; k++) if (q[k] === 0) q[k] = 0;
    return q;
  }

  // A trace for storage from a recorder at the end of a run.
  function toTrace(rec, ms, robotSize, cpTimes, at) {
    return {
      v: 1,
      ms: Math.round(ms),
      rs: Math.round(robotSize),
      q: encode(rec.x, rec.y, rec.h, rec.n),
      cp: (cpTimes || []).map(function (t) { return Math.round(t); }),
      at: at
    };
  }

  // Stored trace → { n, x, y, h, ms, rs, cp } with positions in ft. Null when malformed.
  function decode(trace) {
    if (!trace || !Array.isArray(trace.q) || trace.q.length < 3 || trace.q.length % 3 !== 0) return null;
    var n = trace.q.length / 3;
    var out = { n: n, x: new Float64Array(n), y: new Float64Array(n), h: new Float64Array(n), ms: trace.ms, rs: trace.rs, cp: (trace.cp || []).slice() };
    var qx = 0, qy = 0, qh = 0;
    for (var i = 0; i < n; i++) {
      var a = trace.q[3 * i], b = trace.q[3 * i + 1], c = trace.q[3 * i + 2];
      if (i === 0) { qx = a; qy = b; qh = wrap180(c); }
      else { qx += a; qy += b; qh = wrap180(qh + c); }
      out.x[i] = qx * POS_STEP; out.y[i] = qy * POS_STEP; out.h[i] = qh;
    }
    return out;
  }

  // The decoded run's pose at level time tMs, written into `out` ({ x, y, h }).
  // Before the start it is the start; past the last sample it holds the last.
  function poseAt(dec, tMs, out) {
    var o = out || { x: 0, y: 0, h: 0 };
    if (!dec || !dec.n) return null;
    var t = Math.max(0, tMs) / SAMPLE_MS;
    var i = Math.floor(t);
    if (i >= dec.n - 1) { o.x = dec.x[dec.n - 1]; o.y = dec.y[dec.n - 1]; o.h = dec.h[dec.n - 1]; return o; }
    var f = t - i;
    o.x = dec.x[i] + (dec.x[i + 1] - dec.x[i]) * f;
    o.y = dec.y[i] + (dec.y[i + 1] - dec.y[i]) * f;
    o.h = wrap180(dec.h[i] + wrap180(dec.h[i + 1] - dec.h[i]) * f);
    return o;
  }

  // A split against the best run: deltaMs > 0 is behind. Rounded to a tenth of a second;
  // shown with a real minus sign. 'even' under 0.05 s either way.
  function split(deltaMs) {
    var tenths = Math.round(deltaMs / 100);
    var cls = tenths > 0 ? 'behind' : tenths < 0 ? 'ahead' : 'even';
    var abs = (Math.abs(tenths) / 10).toFixed(1);
    return {
      cls: cls,
      text: (tenths > 0 ? '+' : tenths < 0 ? '−' : '±') + abs + ' s',
      words: tenths === 0 ? 'level with your best' : abs + ' seconds ' + (tenths > 0 ? 'behind' : 'ahead of') + ' your best'
    };
  }

  root.RTGhost = {
    SAMPLE_MS: SAMPLE_MS, MAX_SAMPLES: MAX_SAMPLES, POS_STEP: POS_STEP,
    Recorder: Recorder, encode: encode, toTrace: toTrace, decode: decode, poseAt: poseAt,
    split: split, wrap180: wrap180
  };
})(typeof window !== 'undefined' ? window : globalThis);
