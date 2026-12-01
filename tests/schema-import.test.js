// Schema 4–6 + import validation (node --test). A 'verified' phase in an imported file must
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

test('schema version is 6 and non-phase0 phases carry checkedWith', () => {
  assert.equal(S.SCHEMA_VERSION, 6);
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
  assert.equal(S.SCHEMA_VERSION, 6);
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
