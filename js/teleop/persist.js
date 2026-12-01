// ── R-Tracker TeleOp — local persistence (replaces the v1 cloud helpers) ──
// Everything here reads/writes RTStore only. Nothing leaves the browser.
// Globals used from other teleop modules: completedLevels, driverMetrics,
// computeScores(), computeOverallRating(), gradeFromRating(), renderLevelsSidebar().

var _rtSessionId = 's_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
var _rtSessionStartTs = Date.now();
var _rtLastFlushTs = Date.now();
var _rtSessionLevelsAttempted = 0;
var _rtSessionLevelsCompleted = 0;

// Rebuild the in-memory completedLevels map from stored best results.
function hydrateCompletedLevels() {
  var levels = RTStore.get().driver.levels || {};
  Object.keys(levels).forEach(function (id) {
    var d = levels[id];
    var n = parseInt(id, 10);
    if (isNaN(n) || !d || !d.bestStars) return;
    var s = d.bestStars;
    completedLevels[n] = {
      stars: [s >= 1, s >= 2, s >= 3],
      time: d.bestTime || 0,
      accuracy: (d.bestAccuracy || 0) / 100
    };
  });
  renderLevelsSidebar();
}

// Record one finished level run. r = { success, stars, time, accuracy, run }.
// `run` is the per-run record from levels.js (buildRunRecord); it is appended to
// driver.runs, which is what the rating reads. The per-level aggregate is kept too.
function recordLevelAttempt(levelId, r) {
  _rtSessionLevelsAttempted++;
  if (r && r.success) _rtSessionLevelsCompleted++;
  var runRecord = null;
  if (r && r.run) {
    runRecord = Object.assign({}, r.run, { sessionId: _rtSessionId, timestamp: Date.now() });
  }
  RTStore.update(function (s) {
    var key = String(levelId);
    if (runRecord) {
      if (!Array.isArray(s.driver.runs)) s.driver.runs = [];
      s.driver.runs.push(runRecord);
      var runCap = RTSchema.LIMITS.runs;
      if (s.driver.runs.length > runCap) s.driver.runs.splice(0, s.driver.runs.length - runCap);
    }
    var lv = s.driver.levels[key] || {
      bestStars: 0, rating: null, bestTime: 0, bestAccuracy: 0,
      attempts: 0, completions: 0, firstCompletedAt: null, lastPlayed: null
    };
    var now = Date.now();
    lv.attempts += 1;
    lv.lastPlayed = now;
    if (r && r.success) {
      lv.completions += 1;
      if (!lv.firstCompletedAt) lv.firstCompletedAt = now;
      var stars = r.stars || 1;
      var time = parseFloat((r.time || 0).toFixed(2));
      var betterStars = stars > lv.bestStars;
      var sameStarsFaster = stars === lv.bestStars && lv.bestTime > 0 && time < lv.bestTime;
      if (betterStars || sameStarsFaster) {
        lv.bestStars = stars;
        lv.rating = stars === 3 ? 'gold' : stars === 2 ? 'silver' : 'bronze';
        lv.bestTime = time;
        lv.bestAccuracy = Math.round((r.accuracy || 0) * 100);
      }
    }
    s.driver.levels[key] = lv;
  });
}

// ── Personal-best traces (driver.traces, schema 7) ─────────────────────────
// The stored best run of a level (js/teleop/ghost.js shape), or null.
function getTrace(levelId) {
  var t = (RTStore.get().driver.traces || {})[String(levelId)];
  return RTSchema.isTrace(t) ? t : null;
}

// Keep `trace` as the level's best when there is none yet or it is faster. levels.js
// only offers completed, rated runs. All traces together stay under LIMITS.traceBytes
// (the oldest `at` goes first, never this one). Returns true when it was kept.
function recordTrace(levelId, trace) {
  var key = String(levelId);
  var prev = getTrace(levelId);
  if (!RTSchema.isTrace(trace) || (prev && trace.ms >= prev.ms)) return false;
  RTStore.update(function (s) {
    if (!s.driver.traces || typeof s.driver.traces !== 'object') s.driver.traces = {};
    s.driver.traces[key] = trace;
    RTSchema.fitTraces(s.driver.traces, key);
  });
  return true;
}

// ── Drills (driver.drills, schema 7) ───────────────────────────────────────
// Practice only: a drill result is appended here and nowhere else — never to
// driver.runs, driver.levels, the stars, the unlocks or the rating.
function recordDrillResult(drillId, score, metrics) {
  var entry = { drillId: drillId, score: score, metrics: metrics, sessionId: _rtSessionId, timestamp: Date.now() };
  RTStore.update(function (s) {
    if (!Array.isArray(s.driver.drills)) s.driver.drills = [];
    s.driver.drills.push(entry);
    var cap = RTSchema.LIMITS.drills;
    if (s.driver.drills.length > cap) s.driver.drills.splice(0, s.driver.drills.length - cap);
  });
  return entry;
}

// { best, runs } for one drill: best over the results driven at the default physics
// (null before there is one), runs over all of them.
function drillStats(drillId) {
  var best = null, runs = 0;
  (RTStore.get().driver.drills || []).forEach(function (d) {
    if (!d || d.drillId !== drillId) return;
    runs++;
    if (d.metrics && d.metrics.defaultPhysics === false) return;
    if (best === null || d.score > best) best = d.score;
  });
  return { best: best, runs: runs };
}
function drillBest(drillId) { return drillStats(drillId).best; }

// ── The daily challenge (driver.daily, schema 7) ───────────────────────────
// One entry per local date. Practice only, like the drills: never runs, levels, stars,
// unlocks or the rating.
function getDaily(date) {
  var list = RTStore.get().driver.daily || [];
  for (var i = list.length - 1; i >= 0; i--) if (list[i] && list[i].date === date) return list[i];
  return null;
}

// Count an attempt at challenge `ch` (js/teleop/daily.js) and keep the day's best: the
// higher medal, then the faster time. r = { completed, timeMs, pathAccuracy, collisions }.
// Returns a copy of the day's entry.
function recordDailyResult(ch, r) {
  var out = null;
  var rank = function (b) { return starsFor(b.pathAccuracy / 100, b.timeMs / 1000 / ch.timeLimit); };
  RTStore.update(function (s) {
    if (!Array.isArray(s.driver.daily)) s.driver.daily = [];
    var list = s.driver.daily, e = null;
    for (var i = list.length - 1; i >= 0; i--) if (list[i] && list[i].date === ch.date) { e = list[i]; break; }
    // a different draw for the same date (an older version of the app): start the day again
    if (e && (e.levelId !== ch.levelId || !e.variant || e.variant.xf !== ch.xf || e.variant.startHdg !== ch.startHdg)) {
      list.splice(list.indexOf(e), 1);
      e = null;
    }
    if (!e) {
      e = { date: ch.date, levelId: ch.levelId, variant: { xf: ch.xf, startHdg: ch.startHdg }, attempts: 0, best: null, lastPlayed: null };
      list.push(e);
    }
    e.attempts += 1;
    e.lastPlayed = Date.now();
    if (r.completed) {
      var b = { timeMs: Math.max(1, Math.round(r.timeMs)), pathAccuracy: Math.round(r.pathAccuracy), collisions: r.collisions || 0 };
      if (!e.best || rank(b) > rank(e.best) || (rank(b) === rank(e.best) && b.timeMs < e.best.timeMs)) e.best = b;
    }
    var cap = RTSchema.LIMITS.daily;
    if (list.length > cap) list.splice(0, list.length - cap);
    out = JSON.parse(JSON.stringify(e));
  });
  return out;
}

// Write the current rating + style diagnostics + cumulative practice time + this
// session's summary. The rating comes from the stored runs (js/driver-rating.js);
// the style numbers are only written when this session had enough time at speed,
// so a short or slow session never wipes a real reading with "insufficient data".
function flushDriverStats(opts) {
  // On pagehide, only record something if the student actually drove.
  if (opts && opts.onlyIfActive && (driverMetrics.totalInputs || 0) < 10) return;
  var scores = computeScores();
  var rr = currentRating();
  var rating = rr.rating;
  var now = Date.now();
  var elapsed = Math.max(0, now - _rtLastFlushTs);
  _rtLastFlushTs = now;
  var levelCount = Object.keys(completedLevels).length;
  var distanceFt = Math.round(driverMetrics.totalDistance || 0);
  var sessionMs = now - _rtSessionStartTs;
  var writeScores = true;
  var r0 = function (v) { return (v === null || v === undefined) ? null : Math.round(v); };

  RTStore.update(function (s) {
    var st = s.driver.stats;
    if (writeScores) {
      st.overallRating = rating;
      st.grade = rr.grade;
      st.levelScore = rr.accuracyMean;
      st.ratedLevels = rr.ratedLevels;
      if (scores.sufficient) {
        st.smoothness = r0(scores.smoothness);
        st.stability = r0(scores.stability);
        st.strafe = r0(scores.strafe);
        st.turn = r0(scores.turn);
        st.recovery = r0(scores.recovery);
        st.turnOvershootDeg = scores.turnOvershootDeg === null ? null : Math.round(scores.turnOvershootDeg * 10) / 10;
        st.atSpeedFraction = Math.round(scores.atSpeedFraction * 100) / 100;
      }
      st.totalDistanceFt = distanceFt;
      st.lastUpdated = now;
    }
    st.totalPracticeMs = (st.totalPracticeMs || 0) + elapsed;
    st.levelsCompleted = Math.max(st.levelsCompleted || 0, levelCount);

    if (sessionMs >= 30000) {
      var sess = null;
      for (var i = s.driver.sessions.length - 1; i >= 0; i--) {
        if (s.driver.sessions[i].id === _rtSessionId) { sess = s.driver.sessions[i]; break; }
      }
      if (!sess) {
        sess = { id: _rtSessionId, startedAt: _rtSessionStartTs, endedAt: now, durationMs: 0, levelsAttempted: 0, levelsCompleted: 0, distanceFt: 0, ratingAtEnd: null };
        s.driver.sessions.push(sess);
        var cap = RTSchema.LIMITS.sessions;
        if (s.driver.sessions.length > cap) s.driver.sessions.splice(0, s.driver.sessions.length - cap);
      }
      sess.endedAt = now;
      sess.durationMs = sessionMs;
      sess.levelsAttempted = _rtSessionLevelsAttempted;
      sess.levelsCompleted = _rtSessionLevelsCompleted;
      sess.distanceFt = distanceFt;
      if (writeScores) sess.ratingAtEnd = rating;
    }
  });
}

// Coach reports (generated locally by coach.js). Newest last, capped.
function saveCoachReport(report) {
  RTStore.update(function (s) {
    var entry = Object.assign({}, report, {
      comparisonToLast: null,
      generatedAt: Date.now(),
      metricsSnapshot: {
        totalDistance: Math.round(driverMetrics.totalDistance || 0),
        totalInputs: driverMetrics.totalInputs || 0,
        levelsCompleted: driverMetrics.levelsCompleted || 0,
        collisions: (driverMetrics.style && driverMetrics.style.collisions) || 0,
        sessionMs: Math.round(performance.now() - driverMetrics.sessionStart)
      }
    });
    delete entry.nextStep;              // the linked next step is shown on the page, not kept
    s.driver.coachReports.push(entry);
    var cap = RTSchema.LIMITS.coachReports;
    if (s.driver.coachReports.length > cap) s.driver.coachReports.splice(0, s.driver.coachReports.length - cap);
  });
}

// The report before the most recent one (for the session comparison), or null.
function getPreviousCoachReport() {
  var reports = RTStore.get().driver.coachReports || [];
  return reports.length >= 2 ? reports[reports.length - 2] : null;
}

// Keep practice time honest even if the student never opens the report.
window.addEventListener('pagehide', function () {
  try { flushDriverStats({ onlyIfActive: true }); } catch (e) { /* never block unload */ }
});
