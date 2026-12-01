// Schema 4–7 + import validation (node --test). A 'verified' phase in an imported file must
// carry its proof — a passing code-check review from a known grader version (phase0: a
// passing quiz record) — or it is set back to in progress with a warning, for every
// schema version. Migration 4 stamps checkedWith from the newest passing review.
// Schema 6: graded theory answers carry checkedWith ('rubric-N'), check and bestCheck;
// migration 6 stamps 'rubric-2' on older graded answers; bad values are dropped with a warning.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadSchema } from './helpers/state.js';

const S = loadSchema();

function review(graderVersion, extra = {}) {
  return { ts: 1, code: '// x', result: Object.assign({ status: 'graded', grader: 'structural', graderVersion, passed: true, score: 82, summary: '', strengths: [], issues: [], requirements_met: [], next_steps: [], structural: true }, extra) };
}

function stateWith(schemaVersion, phases) {
  const s = S.createEmptyState();
  s.schemaVersion = schemaVersion;
  Object.assign(s.curriculum.phases, phases);
  return JSON.parse(JSON.stringify(s));
}

function verifiedPhase(id, extra = {}) {
  return Object.assign(S.createEmptyPhase(id), { status: 'verified', verifiedAt: 5, verifiedBy: 'auto', bestScore: 90 }, extra);
}

test('schema version is 7 and non-phase0 phases carry checkedWith', () => {
  assert.equal(S.SCHEMA_VERSION, 7);
  assert.equal(S.createEmptyPhase('phase1').checkedWith, null);
  assert.equal('checkedWith' in S.createEmptyPhase('phase0'), false);
});

for (const v of [3, 4]) {
  test(`a hand-edited verified phase without reviews is set to in progress (schema ${v})`, () => {
    const obj = stateWith(v, { phase1: verifiedPhase('phase1') });
    const r = S.validateImport(obj);
    assert.equal(r.ok, true, r.errors.join(' '));
    const ph = obj.curriculum.phases.phase1;
    assert.equal(ph.status, 'in_progress');
    assert.equal(ph.verifiedAt, null);
    assert.equal(ph.verifiedBy, null);
    assert.ok(r.warnings.includes('phase1: marked verified without a passing code check — set to in progress.'), r.warnings.join(' | '));
  });
}

test('a failing or unknown-version review is not proof', () => {
  const obj = stateWith(4, {
    phase1: verifiedPhase('phase1', { reviews: [review('structural-1/rules-2', { passed: false, score: 50 })] }),
    phase2: verifiedPhase('phase2', { reviews: [review('pattern-1')] }),
    phase3: verifiedPhase('phase3', { reviews: [review('structural-1/rules-2', { score: 70 })] })
  });
  const r = S.validateImport(obj);
  assert.equal(r.ok, true);
  for (const pid of ['phase1', 'phase2', 'phase3']) assert.equal(obj.curriculum.phases[pid].status, 'in_progress', pid);
});

test('a verified phase with a passing structural-1/rules-2 review is kept', () => {
  const obj = stateWith(3, { phase1: verifiedPhase('phase1', { reviews: [review('structural-1/rules-2')] }) });
  const r = S.validateImport(obj);
  assert.equal(r.ok, true);
  assert.equal(obj.curriculum.phases.phase1.status, 'verified');
  assert.equal(r.warnings.length, 0, r.warnings.join(' | '));
});

test('phase0 verified needs a passing quiz record', () => {
  const bad = stateWith(4, { phase0: Object.assign(S.createEmptyPhase('phase0'), { status: 'verified', passed: true, score: 60, verifiedAt: 5, verifiedBy: 'auto' }) });
  const r = S.validateImport(bad);
  assert.equal(r.ok, true);
  assert.equal(bad.curriculum.phases.phase0.status, 'in_progress');
  assert.equal(bad.curriculum.phases.phase0.verifiedAt, null);
  assert.ok(r.warnings.some(w => w.startsWith('phase0: marked verified')), r.warnings.join(' | '));

  const notPassed = stateWith(4, { phase0: Object.assign(S.createEmptyPhase('phase0'), { status: 'verified', passed: false, score: 90 }) });
  S.validateImport(notPassed);
  assert.equal(notPassed.curriculum.phases.phase0.status, 'in_progress');

  const good = stateWith(4, { phase0: Object.assign(S.createEmptyPhase('phase0'), { status: 'verified', passed: true, score: 90 }) });
  const rg = S.validateImport(good);
  assert.equal(good.curriculum.phases.phase0.status, 'verified');
  assert.equal(rg.warnings.length, 0);
});

test('quizAnswers accept booleans and option indices 0–3; anything else is dropped with a warning', () => {
  const obj = stateWith(4, { phase0: Object.assign(S.createEmptyPhase('phase0'), { status: 'in_progress', quizAnswers: { q0: true, q1: false, q2: 3, q3: 0, q4: 7, q5: 'b', q6: 1.5 } }) });
  const r = S.validateImport(obj);
  assert.equal(r.ok, true);
  assert.deepEqual(obj.curriculum.phases.phase0.quizAnswers, { q0: true, q1: false, q2: 3, q3: 0 });
  assert.equal(r.warnings.filter(w => /quiz answer/.test(w)).length, 3, r.warnings.join(' | '));
});

test('a review whose result is not an object (or has a bad status/score) is dropped with a warning', () => {
  const obj = stateWith(4, { phase1: Object.assign(S.createEmptyPhase('phase1'), { status: 'in_progress', reviews: [
    { ts: 1, code: 'x', result: 'passed' },
    { ts: 2, code: 'x', result: { status: 'excellent', score: 80 } },
    { ts: 3, code: 'x', result: { status: 'graded', score: 400 } },
    'not a review',
    review('structural-1/rules-2', { passed: false, score: 40 }),
    { ts: 4, code: 'x', result: { status: 'reflection', score: null } }
  ] }) });
  const r = S.validateImport(obj);
  assert.equal(r.ok, true);
  assert.equal(obj.curriculum.phases.phase1.reviews.length, 2);
  assert.ok(r.warnings.some(w => /phase1: 4 invalid code-check review/.test(w)), r.warnings.join(' | '));
});

test('checkedWith must be a string or null', () => {
  const obj = stateWith(4, { phase1: Object.assign(S.createEmptyPhase('phase1'), { status: 'in_progress', checkedWith: 42 }) });
  const r = S.validateImport(obj);
  assert.equal(r.ok, true);
  assert.equal(obj.curriculum.phases.phase1.checkedWith, null);
  assert.ok(r.warnings.some(w => /checkedWith/.test(w)));
});

test('migration 4 stamps checkedWith from the newest passing review', () => {
  const obj = stateWith(3, {
    phase1: verifiedPhase('phase1', { reviews: [review('structural-1/rules-1'), review('structural-1/rules-2'), review('structural-2/rules-3', { passed: false, score: 30 })] }),
    phase2: Object.assign(S.createEmptyPhase('phase2'), { status: 'in_progress', reviews: [review('structural-1/rules-2', { passed: false, score: 30 })] }),
    phase3: Object.assign(S.createEmptyPhase('phase3'), { status: 'in_progress', reviews: 'garbage' }),
    phase4: 'not an object'
  });
  delete obj.curriculum.phases.phase1.checkedWith;
  const out = S.migrate(obj);
  assert.equal(out.schemaVersion, S.SCHEMA_VERSION);
  assert.equal(out.curriculum.phases.phase1.checkedWith, 'structural-1/rules-2');
  assert.equal(out.curriculum.phases.phase2.checkedWith, null);
  assert.equal(out.curriculum.phases.phase3.checkedWith, null);
  assert.equal(out.curriculum.phases.phase4, 'not an object');
  assert.equal('checkedWith' in out.curriculum.phases.phase0, false);
});

test('isPassingReview matches the documented rule', () => {
  assert.equal(S.isPassingReview(review('structural-2/rules-3')), true);
  assert.equal(S.isPassingReview(review('structural-2/rules-3', { score: 74 })), false);
  assert.equal(S.isPassingReview(review('structural-2/rules-3', { status: 'reflection' })), false);
  assert.equal(S.isPassingReview(review('structural-2')), false);
  assert.equal(S.isPassingReview(review(null)), false);
  assert.equal(S.isPassingReview(null), false);
  assert.equal(S.isPassingReview({ result: 'x' }), false);
});

test('migration 5 moves saved paths onto Pedro\'s 141.5 in field without moving them on the image', () => {
  const obj = JSON.parse(JSON.stringify(S.createEmptyState()));
  obj.schemaVersion = 4;
  obj.paths = [{
    id: 'p_1', name: 'Auto', createdAt: 1, updatedAt: 1, pathSettings: { speed: 1 },
    waypoints: [
      { x: 144, y: 72, heading: 90, waitMs: 500, action: 'Intake' },
      { x: 0, y: 36, heading: -45, waitMs: 0, action: 'None' },
      { x: 'left', y: 12 },
    ],
    segments: [{ cps: [{ x: 72, y: 144 }] }, { cps: 'garbage' }],
  }, 'not a path'];
  const out = S.migrate(obj);
  assert.equal(out.schemaVersion, S.SCHEMA_VERSION);
  const [a, b, c] = out.paths[0].waypoints;
  assert.deepEqual([a.x, a.y, a.heading, a.waitMs, a.action], [141.5, 70.75, 90, 500, 'Intake']);
  assert.deepEqual([b.x, b.y, b.heading], [0, 35.38, -45]);
  assert.deepEqual([c.x, c.y], ['left', 11.79]);
  assert.deepEqual(out.paths[0].segments[0].cps[0], { x: 70.75, y: 141.5 });
  assert.equal(out.paths[0].segments[1].cps, 'garbage');
  assert.equal(out.paths[1], 'not a path');
});

// ── Schema 6: theory answers ─────────────────────────────────────────────────
const CHECK = { v: 'rubric-3', need: 2, hits: ['lighting', 'distance-angle'], missed: ['threshold-depends'], negated: [], flags: [] };
function theoryEntry(extra = {}) {
  return Object.assign({ answer: 'An answer.', status: 'graded', score: 70, passed: true, bestScore: 70, feedback: 'Good.', attempts: 1, lastAttempt: 5, history: [] }, extra);
}
function stateWithTheory(schemaVersion, answers) {
  const ph = Object.assign(S.createEmptyPhase('phase3'), { status: 'in_progress', theoryAnswers: answers });
  return stateWith(schemaVersion, { phase3: ph });
}

test('migration 6 stamps rubric-2 on graded theory answers that lack checkedWith', () => {
  const obj = stateWithTheory(5, {
    'theory-sensor-physics': theoryEntry(),
    'theory-hsv-physics': theoryEntry({ passed: false, score: 40 }),
    'theory-triage': theoryEntry({ status: 'reflection', score: null, passed: false }),
    'theory-noise': theoryEntry({ checkedWith: 'rubric-3', check: CHECK }),
    'theory-closed-loop-thinking': 'garbage'
  });
  obj.curriculum.phases.phase4 = 'not an object';
  const out = S.migrate(obj);
  assert.equal(out.schemaVersion, S.SCHEMA_VERSION);
  const ta = out.curriculum.phases.phase3.theoryAnswers;
  assert.equal(ta['theory-sensor-physics'].checkedWith, 'rubric-2');
  assert.equal(ta['theory-hsv-physics'].checkedWith, 'rubric-2');
  assert.equal('checkedWith' in ta['theory-triage'], false);          // reflections are never graded
  assert.equal(ta['theory-noise'].checkedWith, 'rubric-3');            // never overwritten
  assert.equal(ta['theory-closed-loop-thinking'], 'garbage');
  // Nothing is revoked or rescored
  assert.equal(ta['theory-sensor-physics'].passed, true);
  assert.equal(ta['theory-sensor-physics'].score, 70);
  assert.equal('check' in ta['theory-sensor-physics'], false);
});

test('theory checkedWith, check and bestCheck: valid values are kept, bad ones dropped with a warning', () => {
  const good = stateWithTheory(6, { 'theory-sensor-physics': theoryEntry({ checkedWith: 'rubric-3', check: CHECK, bestCheck: Object.assign({}, CHECK, { flags: ['copy-note', 'negated:threshold-depends'] }) }) });
  const rg = S.validateImport(good);
  assert.equal(rg.ok, true, rg.errors.join(' '));
  assert.equal(rg.warnings.length, 0, rg.warnings.join(' | '));
  assert.deepEqual(good.curriculum.phases.phase3.theoryAnswers['theory-sensor-physics'].check, CHECK);

  const bad = [
    ['checkedWith', 'structural-2/rules-4'], ['checkedWith', 'rubric-'], ['checkedWith', 3], ['checkedWith', null],
    ['check', 'passed'], ['check', Object.assign({}, CHECK, { need: 0 })], ['check', Object.assign({}, CHECK, { need: 13 })],
    ['check', Object.assign({}, CHECK, { need: 1.5 })], ['check', Object.assign({}, CHECK, { v: 'rubric-x' })],
    ['check', Object.assign({}, CHECK, { hits: ['Lighting'] })], ['check', Object.assign({}, CHECK, { missed: 'lighting' })],
    ['check', Object.assign({}, CHECK, { hits: Array.from({ length: 13 }, (_, i) => 'c' + i) })],
    ['check', Object.assign({}, CHECK, { negated: ['<script>'] })], ['check', Object.assign({}, CHECK, { flags: ['passed'] })],
    ['check', Object.assign({}, CHECK, { flags: ['negated:' + 'x'.repeat(41)] })], ['bestCheck', Object.assign({}, CHECK, { flags: [42] })]
  ];
  for (const [key, value] of bad) {
    const obj = stateWithTheory(6, { 'theory-sensor-physics': theoryEntry({ checkedWith: 'rubric-3', check: CHECK, bestCheck: CHECK, [key]: value }) });
    const r = S.validateImport(obj);
    assert.equal(r.ok, true, key + ' ' + JSON.stringify(value) + ': ' + r.errors.join(' '));
    const ta = obj.curriculum.phases.phase3.theoryAnswers['theory-sensor-physics'];
    assert.equal(key in ta, false, key + ' ' + JSON.stringify(value) + ' kept');
    assert.ok(r.warnings.some(w => w.startsWith('phase3/theory-sensor-physics: ' + key + ' is invalid')), r.warnings.join(' | '));
    assert.equal(ta.passed, true);                                          // the answer itself survives
  }
});

test('theory bestScore is validated like score', () => {
  for (const v of [101, -1, 'high']) {
    const r = S.validateImport(stateWithTheory(6, { 'theory-sensor-physics': theoryEntry({ bestScore: v }) }));
    assert.equal(r.ok, false, String(v));
    assert.ok(r.errors.some(e => /bestScore out of range/.test(e)));
  }
  assert.equal(S.validateImport(stateWithTheory(6, { 'theory-sensor-physics': theoryEntry({ bestScore: null }) })).ok, true);
});

test('export → import round trip keeps the schema 6 theory fields', () => {
  const s = stateWithTheory(6, {
    'theory-sensor-physics': theoryEntry({ checkedWith: 'rubric-3', check: CHECK, bestCheck: CHECK }),
    'theory-hsv-physics': theoryEntry({ passed: false, score: 30, bestScore: 30, checkedWith: 'rubric-3',
      check: { v: 'rubric-3', need: 2, hits: [], missed: ['rgb-absolute', 'hue-ratio', 'lighting-effect'], negated: ['hue-ratio'], flags: ['copied', 'negated:hue-ratio'] } })
  });
  const text = JSON.stringify(s, null, 2);
  const parsed = JSON.parse(text);
  const r = S.validateImport(parsed, text.length);
  assert.equal(r.ok, true, r.errors.join(' '));
  assert.equal(r.warnings.length, 0, r.warnings.join(' | '));
  const out = S.migrate(parsed);
  assert.deepEqual(out.curriculum.phases.phase3.theoryAnswers, s.curriculum.phases.phase3.theoryAnswers);
  assert.equal(S.isTheoryCheck(CHECK), true);
  assert.equal(S.isTheoryCheck(null), false);
});

// meta.teleopAlliance (TeleOp 3D view: bumper colour, driver-station side) is a UI flag:
// a default, no schema bump, and an invalid imported value is reset with a warning.
test('meta.teleopAlliance defaults to red, survives a round trip, and an invalid value is reset', () => {
  assert.equal(S.createEmptyState().meta.teleopAlliance, 'red');
  const old = S.createEmptyState();
  delete old.meta.teleopAlliance;
  assert.equal(S.migrate(JSON.parse(JSON.stringify(old))).meta.teleopAlliance, 'red', 'filled in for an older file');
  const blue = S.createEmptyState();
  blue.meta.teleopAlliance = 'blue';
  const parsed = JSON.parse(JSON.stringify(blue));
  const ok = S.validateImport(parsed);
  assert.equal(ok.ok, true);
  assert.equal(ok.warnings.length, 0, ok.warnings.join(' | '));
  assert.equal(S.migrate(parsed).meta.teleopAlliance, 'blue');
  for (const bad of ['green', '', 1, null, { red: true }]) {
    const s = S.createEmptyState();
    s.meta.teleopAlliance = bad;
    const obj = JSON.parse(JSON.stringify(s));
    const r = S.validateImport(obj);
    assert.equal(r.ok, true, String(bad));
    assert.equal(obj.meta.teleopAlliance, 'red', String(bad));
    assert.ok(r.warnings.includes('meta.teleopAlliance is invalid — reset to red.'), r.warnings.join(' | '));
  }
});

// ── Schema 7: driver practice (traces, drills, daily) ───────────────────────────
// A small valid trace: start (-4, -4) facing north, then three 100 ms steps up the field.
const TRACE = { v: 1, ms: 350, rs: 18, q: [-80, -80, 0, 0, 2, 0, 0, 3, 0, 1, 3, -2], cp: [300], at: 1_700_000_000_000 };
const DRILL = { drillId: 'precision-park', score: 82, metrics: { rounds: 3, posErrIn: 2.4, hdgErrDeg: 3.1, timeMs: 9100, collisions: 0, defaultPhysics: true }, sessionId: 's_1', timestamp: 1_700_000_100_000 };
const DAY = { date: '2026-12-01', levelId: 7, variant: { xf: 'rot180', startHdg: 90 }, attempts: 2, best: { timeMs: 8400, pathAccuracy: 93, collisions: 0 }, lastPlayed: 1_700_000_200_000 };
const clone = v => JSON.parse(JSON.stringify(v));
function practiceState(driver) {
  const s = clone(S.createEmptyState());
  Object.assign(s.driver, clone(driver));
  return s;
}

test('schema 7: empty practice collections, limits, and the ids the app uses', () => {
  const s = S.createEmptyState();
  assert.deepEqual(clone(s.driver.traces), {});
  assert.deepEqual(clone(s.driver.drills), []);
  assert.deepEqual(clone(s.driver.daily), []);
  assert.equal(S.LIMITS.tracePoints, 300);
  assert.equal(S.LIMITS.traceBytes, 48 * 1024);
  assert.equal(S.LIMITS.drills, 200);
  assert.equal(S.LIMITS.daily, 60);
  assert.deepEqual(clone(S.DRILL_IDS), ['precision-park', 'heading-hold', 'reaction']);
  assert.deepEqual(clone(S.DAILY_TRANSFORMS), ['rot180', 'mirror-x', 'mirror-y']);
  assert.deepEqual(clone(S.DAILY_HEADINGS), [0, 90, 180, -90]);
  assert.equal(S.hasProgress(s), false);
  for (const d of [{ traces: { 1: TRACE } }, { drills: [DRILL] }, { daily: [DAY] }]) assert.equal(S.hasProgress(practiceState(d)), true, Object.keys(d)[0]);
});

test('migration 7 adds the practice collections and leaves runs, levels and the rating alone', () => {
  const obj = clone(S.createEmptyState());
  obj.schemaVersion = 6;
  delete obj.driver.traces; delete obj.driver.drills; delete obj.driver.daily;
  obj.driver.levels['1'] = { bestStars: 3, rating: 'gold', bestTime: 1.6, bestAccuracy: 97, attempts: 2, completions: 2, firstCompletedAt: 1, lastPlayed: 2 };
  obj.driver.runs.push({ levelId: 1, sessionId: 's_1', completed: true, timeMs: 1600, pathAccuracy: 97, collisions: 0, rated: true, timestamp: 2 });
  obj.driver.stats.overallRating = 74;
  const before = clone(obj.driver);
  const out = S.migrate(obj);
  assert.equal(out.schemaVersion, S.SCHEMA_VERSION);
  assert.deepEqual(clone(out.driver.traces), {});
  assert.deepEqual(clone(out.driver.drills), []);
  assert.deepEqual(clone(out.driver.daily), []);
  assert.deepEqual(clone(out.driver.levels), before.levels);
  assert.deepEqual(clone(out.driver.runs), before.runs);
  assert.equal(out.driver.stats.overallRating, 74);
  // a file with odd practice values still migrates to the right types
  const odd = clone(S.createEmptyState());
  odd.schemaVersion = 6;
  odd.driver.traces = []; odd.driver.drills = 'x'; odd.driver.daily = {};
  const o2 = S.migrate(odd);
  assert.deepEqual([Array.isArray(o2.driver.traces), Array.isArray(o2.driver.drills), Array.isArray(o2.driver.daily)], [false, true, true]);
});

test('schema 7 import: a malformed trace is dropped with a warning; a valid one is kept as is', () => {
  const ok = practiceState({ traces: { 1: TRACE, 12: Object.assign({}, TRACE, { cp: [] }) } });
  const r = S.validateImport(ok);
  assert.equal(r.ok, true, r.errors.join(' '));
  assert.equal(r.warnings.length, 0, r.warnings.join(' | '));
  assert.deepEqual(ok.driver.traces['1'], TRACE);
  const bad = {
    '0': TRACE, '13': TRACE, '01': TRACE, 'abc': TRACE,
    '2': Object.assign({}, TRACE, { v: 2 }),
    '3': Object.assign({}, TRACE, { q: TRACE.q.slice(0, 4) }),                           // not whole triples
    '4': Object.assign({}, TRACE, { q: [-80, -80, 0, 0.5, 2, 0] }),                       // not an integer
    '5': Object.assign({}, TRACE, { q: [-80, -80, 0, 0, -41, 0] }),                       // walks off the field (y -121)
    '6': Object.assign({}, TRACE, { q: [-80, -80, 0, 0, 2, 181] }),                       // heading delta out of range
    '7': Object.assign({}, TRACE, { cp: [300, 200] }),                                     // not ascending
    '8': Object.assign({}, TRACE, { cp: [400] }),                                          // after the end of the run
    '9': Object.assign({}, TRACE, { ms: 0 }),
    '10': Object.assign({}, TRACE, { rs: 30 }),
    '11': Object.assign({}, TRACE, { at: 'yesterday' })
  };
  const obj = practiceState({ traces: Object.assign({ 12: TRACE }, bad) });
  const rb = S.validateImport(obj);
  assert.equal(rb.ok, true, rb.errors.join(' '));
  assert.deepEqual(Object.keys(obj.driver.traces), ['12']);
  assert.equal(rb.warnings.length, Object.keys(bad).length, rb.warnings.join(' | '));
  assert.ok(rb.warnings.includes('driver.traces has an invalid level id "13" — dropped.'));
  assert.ok(rb.warnings.includes('driver.traces.7 is malformed — dropped.'));
  // not an object at all
  const notObj = practiceState({ traces: [TRACE] });
  const rn = S.validateImport(notObj);
  assert.equal(rn.ok, true);
  assert.deepEqual(clone(notObj.driver.traces), {});
  assert.ok(rn.warnings.includes('driver.traces is invalid — cleared.'));
});

test('schema 7: traces over 48 KB lose the oldest first', () => {
  // Real traces stay well under the limit (300 points of one- or two-digit deltas ≈ 3 KB
  // each, 12 levels ≈ 38 KB); these zig-zag with three-digit deltas (≈ 4.5 KB each).
  const q = [0, 0, 0];
  for (let i = 1; i < 300; i++) q.push(i % 2 ? 110 : -110, i % 2 ? -110 : 110, i % 2 ? 150 : -150);
  const big = at => ({ v: 1, ms: 29900, rs: 18, q: q.slice(), cp: [1000, 2000], at });
  const traces = {};
  for (let id = 1; id <= 12; id++) traces[id] = big(1000 + (id * 7) % 12);   // ages out of order
  const total = S.traceBytes(traces);
  assert.ok(total > S.LIMITS.traceBytes, 'the test needs more than 48 KB: ' + total);
  const obj = practiceState({ traces });
  const r = S.validateImport(obj);
  assert.equal(r.ok, true);
  assert.ok(S.traceBytes(obj.driver.traces) <= S.LIMITS.traceBytes);
  const keptAges = Object.values(obj.driver.traces).map(t => t.at);
  const droppedAges = Object.keys(traces).filter(id => !obj.driver.traces[id]).map(id => traces[id].at);
  assert.ok(droppedAges.length > 0);
  assert.ok(Math.max(...droppedAges) < Math.min(...keptAges), 'only older traces were dropped');
  assert.ok(r.warnings.some(w => /driver\.traces over 48 KB — oldest dropped/.test(w)), r.warnings.join(' | '));
  // fitTraces never evicts the one it is told to keep
  const t2 = clone(traces);
  S.fitTraces(t2, '1');
  assert.ok(t2['1'], 'kept');
});

test('schema 7 import: drill results and daily days are validated, de-duplicated and capped', () => {
  const badDrills = [
    Object.assign({}, DRILL, { drillId: 'donuts' }), Object.assign({}, DRILL, { score: 101 }), Object.assign({}, DRILL, { score: 50.5 }),
    Object.assign({}, DRILL, { metrics: { a: 'text' } }), Object.assign({}, DRILL, { metrics: { a: { nested: 1 } } }),
    Object.assign({}, DRILL, { metrics: Object.fromEntries(Array.from({ length: 17 }, (_, i) => ['k' + i, i])) }),
    Object.assign({}, DRILL, { sessionId: 'x'.repeat(41) }), Object.assign({}, DRILL, { timestamp: null }), 'not a result'
  ];
  const badDays = [
    Object.assign({}, DAY, { date: '2026-02-30' }), Object.assign({}, DAY, { date: '1 Dec 2026' }), Object.assign({}, DAY, { levelId: 13 }),
    Object.assign({}, DAY, { variant: { xf: 'spin', startHdg: 0 } }), Object.assign({}, DAY, { variant: { xf: 'none', startHdg: 0 } }),
    Object.assign({}, DAY, { variant: { xf: 'rot180', startHdg: 45 } }),
    Object.assign({}, DAY, { attempts: -1 }), Object.assign({}, DAY, { best: { timeMs: 0, pathAccuracy: 90, collisions: 0 } }),
    Object.assign({}, DAY, { best: { timeMs: 900, pathAccuracy: 120, collisions: 0 } }), Object.assign({}, DAY, { lastPlayed: 'today' })
  ];
  const obj = practiceState({
    drills: [DRILL, ...badDrills, Object.assign({}, DRILL, { drillId: 'reaction', metrics: { seed: 4821, reactMs: null } })],
    daily: [DAY, ...badDays, Object.assign({}, DAY, { date: '2026-11-30', best: null }), Object.assign({}, DAY, { attempts: 5 })]
  });
  const r = S.validateImport(obj);
  assert.equal(r.ok, true, r.errors.join(' '));
  assert.equal(obj.driver.drills.length, 2);
  assert.ok(r.warnings.includes(badDrills.length + ' invalid drill results dropped.'), r.warnings.join(' | '));
  assert.ok(r.warnings.includes(badDays.length + ' invalid daily-challenge days dropped.'), r.warnings.join(' | '));
  assert.deepEqual(obj.driver.daily.map(d => [d.date, d.attempts]), [['2026-11-30', 2], ['2026-12-01', 5]], 'one day per date, the last one wins');
  // caps keep the newest
  const many = practiceState({
    drills: Array.from({ length: 230 }, (_, i) => Object.assign({}, DRILL, { timestamp: i })),
    daily: Array.from({ length: 70 }, (_, i) => Object.assign({}, DAY, { date: new Date(2026, 0, 1 + i).getFullYear() + '-' + String(new Date(2026, 0, 1 + i).getMonth() + 1).padStart(2, '0') + '-' + String(new Date(2026, 0, 1 + i).getDate()).padStart(2, '0') }))
  });
  const rm = S.validateImport(many);
  assert.equal(rm.ok, true);
  assert.equal(many.driver.drills.length, 200);
  assert.equal(many.driver.drills[0].timestamp, 30);
  assert.equal(many.driver.daily.length, 60);
  assert.equal(many.driver.daily[59].date, '2026-03-11');
  assert.ok(rm.warnings.includes('drills trimmed to 200') && rm.warnings.includes('daily trimmed to 60'), rm.warnings.join(' | '));
  for (const k of ['drills', 'daily']) {
    const o = practiceState({ [k]: { not: 'a list' } });
    const ro = S.validateImport(o);
    assert.equal(ro.ok, true);
    assert.deepEqual(clone(o.driver[k]), []);
    assert.ok(ro.warnings.includes('driver.' + k + ' is invalid — cleared.'));
  }
});

test('schema 7: export → import round-trips every practice field', () => {
  const s = practiceState({ traces: { 1: TRACE, 4: Object.assign({}, TRACE, { at: 1_700_000_000_500, cp: [100, 200, 300] }) }, drills: [DRILL, Object.assign({}, DRILL, { drillId: 'heading-hold', score: 64 })], daily: [Object.assign({}, DAY, { date: '2026-11-30', best: null }), DAY] });
  const text = JSON.stringify(s, null, 2);
  const parsed = JSON.parse(text);
  const r = S.validateImport(parsed, text.length);
  assert.equal(r.ok, true, r.errors.join(' '));
  assert.equal(r.warnings.length, 0, r.warnings.join(' | '));
  const out = S.migrate(parsed);
  for (const k of ['traces', 'drills', 'daily']) assert.deepEqual(clone(out.driver[k]), clone(s.driver[k]), k);
});
