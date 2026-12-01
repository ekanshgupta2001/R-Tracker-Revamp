// ── R-Tracker v2 — RTSchema ───────────────────────────────────────────────────
// The single source of truth for what the app stores. If a field is not produced
// by createEmptyState()/createEmptyPhase(), it is not stored. Bump SCHEMA_VERSION
// and add a MIGRATIONS entry whenever the shape changes.
//
// meta carries three UI flags alongside the bookkeeping: firstRunDismissed (the home
// page's welcome panel), exportReminderDismissed (the ✕ on the unsaved-progress
// banner, cleared again by every export/import) and teleopAlliance ('red' | 'blue':
// the TeleOp 3D view's bumper colour and driver-station side). fillDefaults()
// supplies each when missing and validateImport() resets a bad teleopAlliance, so
// adding one is not a schema bump.
//
// Schema versions: 1 = v1 export shape; 2 = per-run driver records (driver.runs);
// 3 = path-planner headings in Pedro's convention; 4 = curriculum phases carry
// checkedWith (the code-check grader version that last passed the deliverable);
// 5 = path-planner coordinates on Pedro's 141.5 in field (they were on 144 in);
// 6 = graded theory answers carry checkedWith (the rubric version, e.g. 'rubric-3'),
// check (the latest attempt's key ideas: { v, need, hits, missed, negated, flags }) and
// bestCheck (the same, from the attempt that set bestScore);
// 7 = TeleOp driver practice: driver.traces (the personal-best pose trace per level,
// delta-quantised, js/teleop/ghost.js), driver.drills (drill results) and driver.daily
// (the daily challenge's best per local date). Drills and daily runs are practice:
// they never enter driver.runs, driver.levels, stars, unlocks or the rating.
//
// Import rule (every schema version): a phase marked 'verified' must carry its proof —
// a passing code-check review from a known grader version (phase0: a passing quiz
// record) — or validateImport() downgrades it to 'in_progress' with a warning.
//
// Loaded non-deferred in <head> before js/store.js on every page.
// Exposes: window.RTSchema

(function () {
  'use strict';

  var SCHEMA_VERSION = 7;
  var APP_VERSION = '2.1.0';

  var PHASE_IDS = [
    'phase0', 'phase1', 'phase2', 'phase3', 'phase4', 'phase5',
    'advanced_command', 'advanced_strategy', 'capstone'
  ];
  var VALID_STATUSES = ['locked', 'not_started', 'in_progress', 'submitted', 'verified'];
  var RESULT_STATUSES = ['ungraded', 'graded', 'reflection'];
  var ATTEMPT_KINDS = ['mc', 'theory', 'code'];
  var TELEOP_ALLIANCES = ['red', 'blue'];

  var LIMITS = {
    coachReports: 20,
    sessions: 500,
    runs: 600,            // per-run level records (driver.runs); ~50 per level
    attempts: 5000,
    reviewsPerPhase: 10,
    theoryHistoryPerSection: 10,
    codeMaxLen: 50000,
    theoryMaxLen: 5000,
    notesMaxLen: 5000,
    nameMaxLen: 100,
    pathsMax: 50,
    strategiesMax: 50,
    levelCount: 12,
    importMaxBytes: 4 * 1024 * 1024,
    // Driver practice (schema 7). A trace holds one pose every 100 ms of level time, so 300
    // points cover 30 s (the longest time limit is 29 s); all traces together stay under
    // traceBytes as JSON (the oldest `at` is evicted first).
    tracePoints: 300,
    traceBytes: 48 * 1024,
    drills: 200,          // drill results (driver.drills), newest last
    daily: 60             // daily-challenge days (driver.daily), newest last
  };

  // Driver practice ids (schema 7): js/teleop/drills.js DRILLS and js/teleop/daily.js.
  var DRILL_IDS = ['precision-park', 'heading-hold', 'reaction'];
  var DAILY_TRANSFORMS = ['none', 'rot180', 'mirror-x', 'mirror-y'];
  var DAILY_HEADINGS = [0, 90, 180, -90];
  var TRACE_POS_MAX = 120;   // |x|, |y| in 0.05 ft steps: the 12 ft field is ±120
  var DATE_KEY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

  // Theory answers (schema 6): rubric versions, concept ids and grader flags as stored.
  var RUBRIC_VERSION_RE = /^rubric-\d+$/;
  var CONCEPT_ID_RE = /^[a-z0-9-]{1,40}$/;
  var THEORY_FLAG_RE = /^(too-short|copied|copy-note|keyword-dump|negated:[a-z0-9-]{1,40})$/;

  // ── Small validators ──────────────────────────────────────────────────────
  function isInt(n) { return typeof n === 'number' && isFinite(n) && Math.floor(n) === n; }
  function isScore(n) { return typeof n === 'number' && isFinite(n) && n >= 0 && n <= 100; }
  function isStars(n) { return isInt(n) && n >= 0 && n <= 3; }
  function isPlainObject(o) { return !!o && typeof o === 'object' && !Array.isArray(o); }
  // Style diagnostics are null until enough of a session was driven at speed.
  function isScoreOrNull(n) { return n === null || isScore(n); }
  function isFraction(n) { return typeof n === 'number' && isFinite(n) && n >= 0 && n <= 1; }
  function isIdList(a, re) {
    return Array.isArray(a) && a.length <= 12 && a.every(function (x) { return typeof x === 'string' && re.test(x); });
  }
  // A stored theory check: { v: 'rubric-N', need: 1–12, hits/missed/negated: concept ids, flags }.
  function isTheoryCheck(c) {
    return isPlainObject(c) && typeof c.v === 'string' && RUBRIC_VERSION_RE.test(c.v) &&
      isInt(c.need) && c.need >= 1 && c.need <= 12 &&
      isIdList(c.hits, CONCEPT_ID_RE) && isIdList(c.missed, CONCEPT_ID_RE) && isIdList(c.negated, CONCEPT_ID_RE) &&
      isIdList(c.flags, THEORY_FLAG_RE);
  }

  // ── Driver practice (schema 7) ────────────────────────────────────────────
  // A personal-best trace (js/teleop/ghost.js): { v: 1, ms, rs, q, cp, at }. q is the pose
  // every 100 ms as integer triples: the first absolute (x, y in 0.05 ft steps, heading in
  // whole degrees), then deltas (heading deltas wrapped to ±180); every decoded position must
  // stay on the field. cp: the run's time at each checkpoint, ascending, never past ms.
  function isTrace(t) {
    if (!isPlainObject(t) || t.v !== 1) return false;
    if (!isInt(t.ms) || t.ms < 1 || t.ms > LIMITS.tracePoints * 100) return false;
    if (!isInt(t.rs) || t.rs < 12 || t.rs > 24) return false;
    if (typeof t.at !== 'number' || !isFinite(t.at) || t.at <= 0) return false;
    var q = t.q;
    if (!Array.isArray(q) || q.length < 3 || q.length % 3 !== 0 || q.length > LIMITS.tracePoints * 3) return false;
    var x = 0, y = 0;
    for (var i = 0; i < q.length; i += 3) {
      if (!isInt(q[i]) || !isInt(q[i + 1]) || !isInt(q[i + 2])) return false;
      if (q[i + 2] < -180 || q[i + 2] > 180) return false;
      x += q[i]; y += q[i + 1];
      if (Math.abs(x) > TRACE_POS_MAX || Math.abs(y) > TRACE_POS_MAX) return false;
    }
    if (!Array.isArray(t.cp) || t.cp.length > LIMITS.levelCount) return false;
    for (var k = 0; k < t.cp.length; k++) {
      if (!isInt(t.cp[k]) || t.cp[k] < 0 || t.cp[k] > t.ms) return false;
      if (k > 0 && t.cp[k] <= t.cp[k - 1]) return false;
    }
    return true;
  }
  function traceBytes(traces) { try { return JSON.stringify(traces || {}).length; } catch (e) { return Infinity; } }
  // Evict the oldest traces (by `at`) until all of them fit LIMITS.traceBytes. `keep` (a level
  // id) is never evicted. Returns the evicted ids.
  function fitTraces(traces, keep) {
    var out = [];
    if (!isPlainObject(traces)) return out;
    while (traceBytes(traces) > LIMITS.traceBytes) {
      var oldest = null;
      Object.keys(traces).forEach(function (id) {
        if (id === String(keep)) return;
        var at = isPlainObject(traces[id]) ? Number(traces[id].at) || 0 : 0;
        if (oldest === null || at < oldest.at) oldest = { id: id, at: at };
      });
      if (!oldest) break;
      delete traces[oldest.id];
      out.push(oldest.id);
    }
    return out;
  }
  // A drill result: { drillId, score 0–100, metrics (≤ 16 flat numbers / booleans / null),
  // sessionId, timestamp }.
  function isDrillResult(d) {
    if (!isPlainObject(d) || DRILL_IDS.indexOf(d.drillId) === -1) return false;
    if (!isInt(d.score) || d.score < 0 || d.score > 100) return false;
    if (!isPlainObject(d.metrics)) return false;
    var keys = Object.keys(d.metrics);
    if (keys.length > 16) return false;
    for (var i = 0; i < keys.length; i++) {
      var v = d.metrics[keys[i]];
      if (!(v === null || typeof v === 'boolean' || (typeof v === 'number' && isFinite(v)))) return false;
    }
    if (d.sessionId !== undefined && (typeof d.sessionId !== 'string' || d.sessionId.length > 40)) return false;
    return typeof d.timestamp === 'number' && isFinite(d.timestamp);
  }
  // A local calendar date 'YYYY-MM-DD' that exists.
  function isDateKey(s) {
    var m = typeof s === 'string' && DATE_KEY_RE.exec(s);
    if (!m) return false;
    var y = +m[1], mo = +m[2], d = +m[3];
    var dt = new Date(y, mo - 1, d);
    return dt.getFullYear() === y && dt.getMonth() === mo - 1 && dt.getDate() === d;
  }
  // A daily-challenge day: { date, levelId, variant: { xf, startHdg }, attempts, best, lastPlayed }.
  function isDailyEntry(e) {
    if (!isPlainObject(e) || !isDateKey(e.date)) return false;
    if (!isInt(e.levelId) || e.levelId < 1 || e.levelId > LIMITS.levelCount) return false;
    if (!isPlainObject(e.variant) || DAILY_TRANSFORMS.indexOf(e.variant.xf) === -1 || DAILY_HEADINGS.indexOf(e.variant.startHdg) === -1) return false;
    if (!isInt(e.attempts) || e.attempts < 0) return false;
    if (e.best !== null) {
      var b = e.best;
      if (!isPlainObject(b) || !isInt(b.timeMs) || b.timeMs < 1 || !isScore(b.pathAccuracy) || !isInt(b.collisions) || b.collisions < 0) return false;
    }
    return e.lastPlayed === null || (typeof e.lastPlayed === 'number' && isFinite(e.lastPlayed));
  }

  // A stored code-check review that proves a verified phase: graded, passed, score >= 75,
  // from a known structural grader version ("structural-N/rules-M").
  function isPassingReview(r) {
    return !!r && isPlainObject(r) && isPlainObject(r.result) &&
      r.result.status === 'graded' && r.result.passed === true &&
      isScore(r.result.score) && r.result.score >= 75 &&
      typeof r.result.graderVersion === 'string' &&
      /^structural-\d+\/rules-\d+$/.test(r.result.graderVersion);
  }

  // The newest review whose result passed (reviews are stored newest last), or null.
  function latestPassingReview(ph) {
    if (!isPlainObject(ph) || !Array.isArray(ph.reviews)) return null;
    for (var i = ph.reviews.length - 1; i >= 0; i--) {
      var r = ph.reviews[i];
      if (isPlainObject(r) && isPlainObject(r.result) && r.result.passed === true) return r;
    }
    return null;
  }

  // ── Empty shapes ──────────────────────────────────────────────────────────
  function createEmptyPhase(phaseId) {
    if (phaseId === 'phase0') {
      return {
        status: 'not_started',
        quizAnswers: {},
        score: 0,
        passed: false,
        attempts: 0,
        lastAttempt: null,
        verifiedAt: null,
        verifiedBy: null
      };
    }
    return {
      status: 'locked',
      startedAt: null,
      submittedAt: null,
      verifiedAt: null,
      verifiedBy: null,
      checklist: [],
      notes: '',
      lessonProgress: [],
      submittedCode: '',
      lastScore: null,
      lastStatus: null,
      bestScore: 0,
      mentorFlag: false,
      reviews: [],
      theoryAnswers: {},
      checkedWith: null     // graderVersion of the latest passing code check (schema 4)
    };
  }

  // overallRating/grade come from js/driver-rating.js (level runs against par).
  // smoothness … recovery are style diagnostics sampled at speed; null = not enough
  // time at speed to score them. levelScore = mean best path accuracy of rated levels.
  function createEmptyStats() {
    return {
      overallRating: 0,
      grade: 'F',
      smoothness: null,
      stability: null,
      strafe: null,
      turn: null,
      levelScore: 0,
      recovery: null,
      turnOvershootDeg: null,
      atSpeedFraction: 0,
      ratedLevels: 0,
      totalPracticeMs: 0,
      levelsCompleted: 0,
      totalDistanceFt: 0,
      lastUpdated: null
    };
  }

  function createEmptyState() {
    var now = Date.now();
    return {
      schemaVersion: SCHEMA_VERSION,
      meta: {
        app: 'r-tracker',
        appVersion: APP_VERSION,
        createdAt: now,
        updatedAt: now,
        lastExportedAt: null,
        dirtySinceExport: false,
        firstRunDismissed: false,        // home page welcome panel closed with "Start fresh"
        exportReminderDismissed: false,  // unsaved-progress banner closed; reset on export/import
        teleopAlliance: 'red'            // TeleOp 3D view: bumper colour and driver-station side
      },
      profile: { displayName: '' },
      driver: {
        levels: {},          // "<levelId>": { bestStars, rating, bestTime, bestAccuracy, attempts, completions, firstCompletedAt, lastPlayed }
        stats: createEmptyStats(),
        coachReports: [],    // newest last
        sessions: [],        // newest last
        runs: [],            // newest last (v2): { levelId, sessionId, completed, timeMs, pathAccuracy, collisions, atSpeedFraction, styleMetrics, physics, rated, timestamp }
        // Driver practice (v7). Never read by the rating (js/driver-rating.js reads runs only).
        traces: {},          // "<levelId>": { v: 1, ms, rs, q: [ints], cp: [ms per checkpoint], at } — the fastest rated run's pose trace
        drills: [],          // newest last: { drillId, score, metrics, sessionId, timestamp }
        daily: []            // newest last, one per local date: { date, levelId, variant: { xf, startHdg }, attempts, best: { timeMs, pathAccuracy, collisions } | null, lastPlayed }
      },
      curriculum: {
        // Sparse: a phase entry is created lazily with createEmptyPhase() the first time it is touched.
        phases: { phase0: createEmptyPhase('phase0') },
        attempts: []         // { ts, phaseId, sectionId, kind, graded, correct, score, attempt }
      },
      paths: [],             // { id, name, waypoints, segments, pathSettings, createdAt, updatedAt }
      strategies: [],        // { id, name, annotations, notes, createdAt, updatedAt }
      bkt: { paramsVersion: null, mastery: {}, updatedAt: null },
      grading: { rubricVersion: null, codeCheckVersion: null }
    };
  }

  // ── Defaults / migration ──────────────────────────────────────────────────
  // Shallow-merge each known object level so an older export missing a key still loads.
  function fillDefaults(state) {
    var empty = createEmptyState();
    var out = state;
    Object.keys(empty).forEach(function (k) {
      if (out[k] === undefined) out[k] = empty[k];
    });
    ['meta', 'profile', 'driver', 'curriculum', 'bkt', 'grading'].forEach(function (k) {
      if (!isPlainObject(out[k])) out[k] = empty[k];
      Object.keys(empty[k]).forEach(function (sub) {
        if (out[k][sub] === undefined) out[k][sub] = empty[k][sub];
      });
    });
    if (!isPlainObject(out.driver.levels)) out.driver.levels = {};
    if (!isPlainObject(out.driver.stats)) out.driver.stats = createEmptyStats();
    Object.keys(empty.driver.stats).forEach(function (f) {
      if (out.driver.stats[f] === undefined) out.driver.stats[f] = empty.driver.stats[f];
    });
    if (!Array.isArray(out.driver.coachReports)) out.driver.coachReports = [];
    if (!Array.isArray(out.driver.sessions)) out.driver.sessions = [];
    if (!Array.isArray(out.driver.runs)) out.driver.runs = [];
    if (!isPlainObject(out.driver.traces)) out.driver.traces = {};
    if (!Array.isArray(out.driver.drills)) out.driver.drills = [];
    if (!Array.isArray(out.driver.daily)) out.driver.daily = [];
    if (!isPlainObject(out.curriculum.phases)) out.curriculum.phases = {};
    if (!out.curriculum.phases.phase0) out.curriculum.phases.phase0 = createEmptyPhase('phase0');
    if (!Array.isArray(out.curriculum.attempts)) out.curriculum.attempts = [];
    if (!Array.isArray(out.paths)) out.paths = [];
    if (!Array.isArray(out.strategies)) out.strategies = [];
    out.meta.app = 'r-tracker';
    return out;
  }

  // True when the state holds anything a student would mind losing: a level result,
  // a run, a personal-best trace, a drill or daily-challenge result, a session or coach
  // report, a graded attempt, a saved path or strategy, or a curriculum phase that has
  // been started. The unsaved-progress banner and the home page's welcome panel both
  // key off this.
  function hasProgress(s) {
    if (!isPlainObject(s)) return false;
    var d = isPlainObject(s.driver) ? s.driver : {};
    var c = isPlainObject(s.curriculum) ? s.curriculum : {};
    if (Object.keys(d.levels || {}).length) return true;
    if ((d.runs || []).length || (d.sessions || []).length || (d.coachReports || []).length) return true;
    if (isPlainObject(d.traces) && Object.keys(d.traces).length) return true;
    if ((Array.isArray(d.drills) && d.drills.length) || (Array.isArray(d.daily) && d.daily.length)) return true;
    if ((c.attempts || []).length) return true;
    if ((s.paths || []).length || (s.strategies || []).length) return true;
    var phases = isPlainObject(c.phases) ? c.phases : {};
    return Object.keys(phases).some(function (pid) {
      var ph = phases[pid];
      return !!(ph && ph.status && ph.status !== 'locked' && ph.status !== 'not_started');
    });
  }

  // MIGRATIONS[n] upgrades a state from version n-1 to n. (Additive meta flags such
  // as exportReminderDismissed need no entry: fillDefaults() supplies them.)
  var MIGRATIONS = {
    // v2: the driver rating moved from a style average to per-run level records.
    // Adds driver.runs (empty: v1 kept no per-run history) and the new stats fields.
    // Nothing is removed — v1 aggregates (driver.levels, driver.stats, coachReports,
    // sessions) stay as they were. The old style numbers were sampled at any speed,
    // so they are cleared to null (not enough at-speed data) rather than trusted.
    2: function (s) {
      if (!isPlainObject(s.driver)) s.driver = {};
      if (!Array.isArray(s.driver.runs)) s.driver.runs = [];
      if (isPlainObject(s.driver.stats)) {
        var st = s.driver.stats;
        ['smoothness', 'stability', 'strafe', 'turn', 'recovery'].forEach(function (k) { st[k] = null; });
        st.turnOvershootDeg = null;
        st.atSpeedFraction = 0;
        st.ratedLevels = 0;
        // No runs to rate yet: a v1 rating was a style average and no longer means anything.
        st.overallRating = 0;
        st.grade = 'F';
      }
      return s;
    },
    // v3: path planner headings changed convention. v1/v2 stored compass degrees
    // (0 = +y/up, clockwise); v3 stores Pedro Pathing's (0 = +x, counter-clockwise)
    // so the number a student types is the number Pedro gets. h_new = 90 - h_old,
    // wrapped to (-180, 180]. Paths come from imported files: only a finite number
    // is rewritten, a missing or odd heading is left exactly as it was.
    3: function (s) {
      if (!Array.isArray(s.paths)) return s;
      s.paths.forEach(function (p) {
        if (!isPlainObject(p) || !Array.isArray(p.waypoints)) return;
        p.waypoints.forEach(function (wp) {
          if (!isPlainObject(wp) || typeof wp.heading !== 'number' || !isFinite(wp.heading)) return;
          var h = ((90 - wp.heading + 180) % 360 + 360) % 360 - 180;   // [-180, 180)
          if (h === -180) h = 180;                                      // (-180, 180]
          wp.heading = Math.round(h * 10) / 10;                         // keep one decimal
        });
      });
      return s;
    },
    // v4: every curriculum phase records which code-check grader version last passed
    // its deliverable (checkedWith), so the page can say "checked with an earlier
    // rubric" after the rules change. Stamped from the newest passing review; null
    // when there is none. Nothing else changes.
    4: function (s) {
      if (!isPlainObject(s.curriculum) || !isPlainObject(s.curriculum.phases)) return s;
      Object.keys(s.curriculum.phases).forEach(function (pid) {
        var ph = s.curriculum.phases[pid];
        if (!isPlainObject(ph) || pid === 'phase0') return;
        var r = latestPassingReview(ph);
        var gv = r && r.result.graderVersion;
        ph.checkedWith = typeof gv === 'string' ? gv : null;
      });
      return s;
    },
    // v5: the path planner's field is Pedro Pathing's 141.5 × 141.5 in (the six tiles
    // wall to wall, which is what the field image shows); before, the same image was
    // 144 in. Every saved waypoint and control point is scaled by 141.5 / 144 so it
    // stays on the same spot of the field, rounded to 0.01 and kept on the field.
    // Headings, waits, actions and the robot size do not change. Only finite numbers
    // are rewritten, as in v3.
    5: function (s) {
      if (!Array.isArray(s.paths)) return s;
      var k = 141.5 / 144;
      function scale(pt) {
        if (!isPlainObject(pt)) return;
        ['x', 'y'].forEach(function (axis) {
          var v = pt[axis];
          if (typeof v !== 'number' || !isFinite(v)) return;
          pt[axis] = Math.min(141.5, Math.max(0, Math.round(v * k * 100) / 100));
        });
      }
      s.paths.forEach(function (p) {
        if (!isPlainObject(p)) return;
        if (Array.isArray(p.waypoints)) p.waypoints.forEach(scale);
        if (Array.isArray(p.segments)) p.segments.forEach(function (seg) {
          if (isPlainObject(seg) && Array.isArray(seg.cps)) seg.cps.forEach(scale);
        });
      });
      return s;
    },
    // v6: graded theory answers record the rubric version that checked them (checkedWith)
    // and the key ideas found (check / bestCheck). Answers graded before v6 were checked by
    // rubric-2 and stored no key ideas, so they are stamped 'rubric-2'; the page then says
    // "Checked with an earlier rubric". Nothing is revoked or regraded.
    6: function (s) {
      if (!isPlainObject(s.curriculum) || !isPlainObject(s.curriculum.phases)) return s;
      Object.keys(s.curriculum.phases).forEach(function (pid) {
        var ph = s.curriculum.phases[pid];
        if (!isPlainObject(ph) || !isPlainObject(ph.theoryAnswers)) return;
        Object.keys(ph.theoryAnswers).forEach(function (sid) {
          var ta = ph.theoryAnswers[sid];
          if (isPlainObject(ta) && ta.status === 'graded' && ta.checkedWith === undefined) ta.checkedWith = 'rubric-2';
        });
      });
      return s;
    },
    // v7: driver practice. Adds driver.traces (personal-best pose traces), driver.drills and
    // driver.daily, all empty: nothing before v7 recorded them. Runs, levels, stars and the
    // rating are untouched (practice never feeds them).
    7: function (s) {
      if (!isPlainObject(s.driver)) s.driver = {};
      if (!isPlainObject(s.driver.traces)) s.driver.traces = {};
      if (!Array.isArray(s.driver.drills)) s.driver.drills = [];
      if (!Array.isArray(s.driver.daily)) s.driver.daily = [];
      return s;
    }
  };

  function migrate(state) {
    if (!isPlainObject(state)) throw new Error('State is not an object');
    var v = isInt(state.schemaVersion) ? state.schemaVersion : 1;
    if (v > SCHEMA_VERSION) {
      throw new Error('This file was made by a newer version of R-Tracker (schema ' + v + '). Update the app to open it.');
    }
    while (v < SCHEMA_VERSION) {
      var step = MIGRATIONS[v + 1];
      if (typeof step !== 'function') throw new Error('Missing migration to schema ' + (v + 1));
      state = step(state);
      v++;
      state.schemaVersion = v;
    }
    state.schemaVersion = SCHEMA_VERSION;
    return fillDefaults(state);
  }

  // ── Import validation ─────────────────────────────────────────────────────
  // Driver practice (schema 7). Practice data is never worth refusing a file over: a
  // malformed trace, drill result or daily day is dropped with a warning, an oversize
  // list is trimmed (newest kept) and the traces are fitted to LIMITS.traceBytes.
  function validatePractice(driver, warnings) {
    if (driver.traces !== undefined) {
      if (!isPlainObject(driver.traces)) { warnings.push('driver.traces is invalid — cleared.'); driver.traces = {}; }
      else {
        Object.keys(driver.traces).forEach(function (id) {
          var n = parseInt(id, 10);
          if (!(n >= 1 && n <= LIMITS.levelCount) || String(n) !== id) {
            warnings.push('driver.traces has an invalid level id "' + String(id).slice(0, 20) + '" — dropped.');
            delete driver.traces[id];
          } else if (!isTrace(driver.traces[id])) {
            warnings.push('driver.traces.' + id + ' is malformed — dropped.');
            delete driver.traces[id];
          }
        });
        var evicted = fitTraces(driver.traces);
        if (evicted.length) warnings.push('driver.traces over ' + Math.round(LIMITS.traceBytes / 1024) + ' KB — oldest dropped (level ' + evicted.join(', ') + ').');
      }
    }
    [['drills', isDrillResult, LIMITS.drills, 'drill result'], ['daily', isDailyEntry, LIMITS.daily, 'daily-challenge day']].forEach(function (spec) {
      var key = spec[0], ok = spec[1], cap = spec[2], noun = spec[3];
      if (driver[key] === undefined) return;
      if (!Array.isArray(driver[key])) { warnings.push('driver.' + key + ' is invalid — cleared.'); driver[key] = []; return; }
      var kept = driver[key].filter(ok);
      if (kept.length !== driver[key].length) warnings.push((driver[key].length - kept.length) + ' invalid ' + noun + (driver[key].length - kept.length === 1 ? '' : 's') + ' dropped.');
      if (key === 'daily') {
        // one entry per date: the last one in the file wins
        var seen = {};
        for (var i = kept.length - 1; i >= 0; i--) {
          if (seen[kept[i].date]) { kept.splice(i, 1); continue; }
          seen[kept[i].date] = true;
        }
      }
      if (kept.length > cap) { warnings.push(key + ' trimmed to ' + cap); kept = kept.slice(-cap); }
      driver[key] = kept;
    });
  }

  // Returns { ok, errors[], warnings[] }. Does NOT sanitize strings: every render
  // path escapes user strings, and imported JSON is treated as untrusted there.
  function validateImport(obj, serializedLength) {
    var errors = [];
    var warnings = [];
    function err(m) { errors.push(m); }

    if (typeof serializedLength === 'number' && serializedLength > LIMITS.importMaxBytes) {
      err('File is too large (' + Math.round(serializedLength / 1024) + ' KB; limit ' + Math.round(LIMITS.importMaxBytes / 1024) + ' KB).');
    }
    if (!isPlainObject(obj)) { err('Not a progress file (expected a JSON object).'); return { ok: false, errors: errors, warnings: warnings }; }
    if (!isPlainObject(obj.meta) || obj.meta.app !== 'r-tracker') err('Not an R-Tracker progress file (missing meta.app).');
    else if (obj.meta.teleopAlliance !== undefined && TELEOP_ALLIANCES.indexOf(obj.meta.teleopAlliance) === -1) {
      warnings.push('meta.teleopAlliance is invalid — reset to red.');
      obj.meta.teleopAlliance = 'red';
    }
    if (!isInt(obj.schemaVersion) || obj.schemaVersion < 1) err('Missing or invalid schemaVersion.');
    else if (obj.schemaVersion > SCHEMA_VERSION) err('File was made by a newer version of R-Tracker (schema ' + obj.schemaVersion + ').');

    var known = ['schemaVersion', 'meta', 'profile', 'driver', 'curriculum', 'paths', 'strategies', 'bkt', 'grading'];
    Object.keys(obj).forEach(function (k) {
      if (known.indexOf(k) === -1) { warnings.push('Unknown top-level key "' + k + '" ignored.'); delete obj[k]; }
    });

    if (obj.profile !== undefined) {
      if (!isPlainObject(obj.profile)) err('profile must be an object.');
      else if (obj.profile.displayName !== undefined && (typeof obj.profile.displayName !== 'string' || obj.profile.displayName.length > LIMITS.nameMaxLen)) err('profile.displayName is invalid.');
    }

    if (obj.driver !== undefined) {
      if (!isPlainObject(obj.driver)) err('driver must be an object.');
      else {
        if (obj.driver.levels !== undefined) {
          if (!isPlainObject(obj.driver.levels)) err('driver.levels must be an object.');
          else Object.keys(obj.driver.levels).forEach(function (id) {
            var n = parseInt(id, 10);
            var lv = obj.driver.levels[id];
            if (!(n >= 1 && n <= LIMITS.levelCount) || String(n) !== id) { err('driver.levels has an invalid level id "' + id + '".'); return; }
            if (!isPlainObject(lv)) { err('driver.levels.' + id + ' must be an object.'); return; }
            if (lv.bestStars !== undefined && !isStars(lv.bestStars)) err('driver.levels.' + id + '.bestStars out of range.');
            if (lv.bestAccuracy !== undefined && !isScore(lv.bestAccuracy)) err('driver.levels.' + id + '.bestAccuracy out of range.');
            if (lv.bestTime !== undefined && !(typeof lv.bestTime === 'number' && lv.bestTime >= 0)) err('driver.levels.' + id + '.bestTime invalid.');
            if (lv.attempts !== undefined && !(isInt(lv.attempts) && lv.attempts >= 0)) err('driver.levels.' + id + '.attempts invalid.');
          });
        }
        if (obj.driver.stats !== undefined) {
          if (!isPlainObject(obj.driver.stats)) err('driver.stats must be an object.');
          else {
            ['overallRating', 'levelScore'].forEach(function (f) {
              if (obj.driver.stats[f] !== undefined && !isScore(obj.driver.stats[f])) err('driver.stats.' + f + ' out of range.');
            });
            ['smoothness', 'stability', 'strafe', 'turn', 'recovery'].forEach(function (f) {
              if (obj.driver.stats[f] !== undefined && !isScoreOrNull(obj.driver.stats[f])) err('driver.stats.' + f + ' out of range.');
            });
            var st = obj.driver.stats;
            if (st.turnOvershootDeg !== undefined && st.turnOvershootDeg !== null && !(typeof st.turnOvershootDeg === 'number' && st.turnOvershootDeg >= 0)) err('driver.stats.turnOvershootDeg invalid.');
            if (st.atSpeedFraction !== undefined && !isFraction(st.atSpeedFraction)) err('driver.stats.atSpeedFraction out of range.');
          }
        }
        if (obj.driver.runs !== undefined) {
          if (!Array.isArray(obj.driver.runs)) err('driver.runs must be an array.');
          else {
            if (obj.driver.runs.length > LIMITS.runs) { warnings.push('runs trimmed to ' + LIMITS.runs); obj.driver.runs = obj.driver.runs.slice(-LIMITS.runs); }
            for (var ri = 0; ri < obj.driver.runs.length; ri++) {
              var run = obj.driver.runs[ri];
              if (!isPlainObject(run)) { err('driver.runs[' + ri + '] is invalid.'); break; }
              if (!(isInt(run.levelId) && run.levelId >= 1 && run.levelId <= LIMITS.levelCount)) { err('driver.runs[' + ri + '].levelId invalid.'); break; }
              if (typeof run.completed !== 'boolean') { err('driver.runs[' + ri + '].completed must be a boolean.'); break; }
              if (!(typeof run.timeMs === 'number' && run.timeMs >= 0)) { err('driver.runs[' + ri + '].timeMs invalid.'); break; }
              if (run.pathAccuracy !== undefined && !isScore(run.pathAccuracy)) { err('driver.runs[' + ri + '].pathAccuracy out of range.'); break; }
              if (run.collisions !== undefined && !(isInt(run.collisions) && run.collisions >= 0)) { err('driver.runs[' + ri + '].collisions invalid.'); break; }
              if (run.atSpeedFraction !== undefined && !isFraction(run.atSpeedFraction)) { err('driver.runs[' + ri + '].atSpeedFraction out of range.'); break; }
              if (run.styleMetrics !== undefined && run.styleMetrics !== null && !isPlainObject(run.styleMetrics)) { err('driver.runs[' + ri + '].styleMetrics invalid.'); break; }
              if (run.sessionId !== undefined && (typeof run.sessionId !== 'string' || run.sessionId.length > 40)) { err('driver.runs[' + ri + '].sessionId invalid.'); break; }
            }
          }
        }
        if (obj.driver.coachReports !== undefined && !Array.isArray(obj.driver.coachReports)) err('driver.coachReports must be an array.');
        if (Array.isArray(obj.driver.coachReports) && obj.driver.coachReports.length > LIMITS.coachReports) { warnings.push('coachReports trimmed to ' + LIMITS.coachReports); obj.driver.coachReports = obj.driver.coachReports.slice(-LIMITS.coachReports); }
        if (obj.driver.sessions !== undefined && !Array.isArray(obj.driver.sessions)) err('driver.sessions must be an array.');
        if (Array.isArray(obj.driver.sessions) && obj.driver.sessions.length > LIMITS.sessions) { warnings.push('sessions trimmed to ' + LIMITS.sessions); obj.driver.sessions = obj.driver.sessions.slice(-LIMITS.sessions); }
        validatePractice(obj.driver, warnings);
      }
    }

    if (obj.curriculum !== undefined) {
      if (!isPlainObject(obj.curriculum)) err('curriculum must be an object.');
      else {
        if (obj.curriculum.phases !== undefined) {
          if (!isPlainObject(obj.curriculum.phases)) err('curriculum.phases must be an object.');
          else Object.keys(obj.curriculum.phases).forEach(function (pid) {
            var ph = obj.curriculum.phases[pid];
            if (PHASE_IDS.indexOf(pid) === -1) { warnings.push('Unknown phase "' + pid + '" ignored.'); delete obj.curriculum.phases[pid]; return; }
            if (!isPlainObject(ph)) { err('curriculum.phases.' + pid + ' must be an object.'); return; }
            if (ph.status !== undefined && VALID_STATUSES.indexOf(ph.status) === -1) err('curriculum.phases.' + pid + '.status is invalid.');
            if (ph.submittedCode !== undefined && (typeof ph.submittedCode !== 'string' || ph.submittedCode.length > LIMITS.codeMaxLen)) err('curriculum.phases.' + pid + '.submittedCode is invalid.');
            if (ph.notes !== undefined && (typeof ph.notes !== 'string' || ph.notes.length > LIMITS.notesMaxLen)) err('curriculum.phases.' + pid + '.notes is invalid.');
            if (ph.bestScore !== undefined && !isScore(ph.bestScore)) err('curriculum.phases.' + pid + '.bestScore out of range.');
            if (ph.score !== undefined && !isScore(ph.score)) err('curriculum.phases.' + pid + '.score out of range.');
            if (ph.lessonProgress !== undefined && !Array.isArray(ph.lessonProgress)) err('curriculum.phases.' + pid + '.lessonProgress must be an array.');
            if (ph.checklist !== undefined && !Array.isArray(ph.checklist)) err('curriculum.phases.' + pid + '.checklist must be an array.');
            if (ph.reviews !== undefined) {
              if (!Array.isArray(ph.reviews)) err('curriculum.phases.' + pid + '.reviews must be an array.');
              else {
                if (ph.reviews.length > LIMITS.reviewsPerPhase) { warnings.push(pid + ' reviews trimmed'); ph.reviews = ph.reviews.slice(-LIMITS.reviewsPerPhase); }
                var keptReviews = ph.reviews.filter(function (r) {
                  return isPlainObject(r) && isPlainObject(r.result) &&
                    RESULT_STATUSES.indexOf(r.result.status) !== -1 &&
                    (r.result.score === null || r.result.score === undefined || isScore(r.result.score));
                });
                if (keptReviews.length !== ph.reviews.length) {
                  warnings.push(pid + ': ' + (ph.reviews.length - keptReviews.length) + ' invalid code-check review(s) dropped.');
                  ph.reviews = keptReviews;
                }
              }
            }
            if (ph.checkedWith !== undefined && ph.checkedWith !== null && typeof ph.checkedWith !== 'string') {
              warnings.push(pid + ': checkedWith is invalid — cleared.');
              ph.checkedWith = null;
            }
            if (ph.quizAnswers !== undefined) {
              if (!isPlainObject(ph.quizAnswers)) { warnings.push(pid + ': quizAnswers is invalid — cleared.'); ph.quizAnswers = {}; }
              else Object.keys(ph.quizAnswers).forEach(function (qk) {
                var qv = ph.quizAnswers[qk];
                if (typeof qv === 'boolean' || (isInt(qv) && qv >= 0 && qv <= 3)) return;
                warnings.push(pid + ': quiz answer "' + qk + '" is invalid — dropped.');
                delete ph.quizAnswers[qk];
              });
            }
            // A verified phase must carry its proof (every schema version, no legacy exemption).
            if (ph.status === 'verified') {
              var proven = pid === 'phase0'
                ? (ph.passed === true && isScore(ph.score) && ph.score >= 80)
                : (Array.isArray(ph.reviews) && ph.reviews.some(isPassingReview));
              if (!proven) {
                ph.status = 'in_progress';
                ph.verifiedAt = null;
                ph.verifiedBy = null;
                warnings.push(pid + (pid === 'phase0'
                  ? ': marked verified without a passing quiz — set to in progress.'
                  : ': marked verified without a passing code check — set to in progress.'));
              }
            }
            if (ph.theoryAnswers !== undefined) {
              if (!isPlainObject(ph.theoryAnswers)) err('curriculum.phases.' + pid + '.theoryAnswers must be an object.');
              else Object.keys(ph.theoryAnswers).forEach(function (sid) {
                var ta = ph.theoryAnswers[sid];
                if (!isPlainObject(ta)) { err('theoryAnswers.' + sid + ' must be an object.'); return; }
                if (ta.answer !== undefined && (typeof ta.answer !== 'string' || ta.answer.length > LIMITS.theoryMaxLen)) err('theoryAnswers.' + sid + '.answer is invalid.');
                if (ta.status !== undefined && RESULT_STATUSES.indexOf(ta.status) === -1) err('theoryAnswers.' + sid + '.status is invalid.');
                if (ta.score !== undefined && ta.score !== null && !isScore(ta.score)) err('theoryAnswers.' + sid + '.score out of range.');
                if (ta.bestScore !== undefined && ta.bestScore !== null && !isScore(ta.bestScore)) err('theoryAnswers.' + sid + '.bestScore out of range.');
                if (ta.checkedWith !== undefined && !(typeof ta.checkedWith === 'string' && RUBRIC_VERSION_RE.test(ta.checkedWith))) {
                  warnings.push(pid + '/' + sid + ': checkedWith is invalid — cleared.');
                  delete ta.checkedWith;
                }
                ['check', 'bestCheck'].forEach(function (k) {
                  if (ta[k] !== undefined && !isTheoryCheck(ta[k])) {
                    warnings.push(pid + '/' + sid + ': ' + k + ' is invalid — dropped.');
                    delete ta[k];
                  }
                });
                if (Array.isArray(ta.history) && ta.history.length > LIMITS.theoryHistoryPerSection) ta.history = ta.history.slice(-LIMITS.theoryHistoryPerSection);
              });
            }
          });
        }
        if (obj.curriculum.attempts !== undefined) {
          if (!Array.isArray(obj.curriculum.attempts)) err('curriculum.attempts must be an array.');
          else {
            if (obj.curriculum.attempts.length > LIMITS.attempts) { warnings.push('attempts trimmed to ' + LIMITS.attempts); obj.curriculum.attempts = obj.curriculum.attempts.slice(-LIMITS.attempts); }
            for (var i = 0; i < obj.curriculum.attempts.length; i++) {
              var a = obj.curriculum.attempts[i];
              if (!isPlainObject(a) || typeof a.kind !== 'string') { err('curriculum.attempts[' + i + '] is invalid.'); break; }
            }
          }
        }
      }
    }

    ['paths', 'strategies'].forEach(function (k) {
      if (obj[k] === undefined) return;
      if (!Array.isArray(obj[k])) { err(k + ' must be an array.'); return; }
      var cap = k === 'paths' ? LIMITS.pathsMax : LIMITS.strategiesMax;
      if (obj[k].length > cap) { warnings.push(k + ' trimmed to ' + cap); obj[k] = obj[k].slice(-cap); }
      for (var j = 0; j < obj[k].length; j++) {
        var it = obj[k][j];
        if (!isPlainObject(it) || typeof it.name !== 'string' || it.name.length > LIMITS.nameMaxLen) { err(k + '[' + j + '] is invalid.'); break; }
      }
    });

    if (obj.bkt !== undefined && !isPlainObject(obj.bkt)) err('bkt must be an object.');
    if (obj.grading !== undefined && !isPlainObject(obj.grading)) err('grading must be an object.');

    return { ok: errors.length === 0, errors: errors, warnings: warnings };
  }

  window.RTSchema = {
    SCHEMA_VERSION: SCHEMA_VERSION,
    APP_VERSION: APP_VERSION,
    PHASE_IDS: PHASE_IDS,
    VALID_STATUSES: VALID_STATUSES,
    RESULT_STATUSES: RESULT_STATUSES,
    ATTEMPT_KINDS: ATTEMPT_KINDS,
    LIMITS: LIMITS,
    DRILL_IDS: DRILL_IDS,
    DAILY_TRANSFORMS: DAILY_TRANSFORMS,
    DAILY_HEADINGS: DAILY_HEADINGS,
    isScore: isScore,
    isStars: isStars,
    isPassingReview: isPassingReview,
    isTheoryCheck: isTheoryCheck,
    isTrace: isTrace,
    isDrillResult: isDrillResult,
    isDailyEntry: isDailyEntry,
    isDateKey: isDateKey,
    fitTraces: fitTraces,
    traceBytes: traceBytes,
    createEmptyState: createEmptyState,
    createEmptyPhase: createEmptyPhase,
    createEmptyStats: createEmptyStats,
    hasProgress: hasProgress,
    migrate: migrate,
    validateImport: validateImport
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = window.RTSchema;
})();
