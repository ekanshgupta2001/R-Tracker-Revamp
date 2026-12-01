// Phase 4 gate (node --test): the rubric grader agrees with the hand-labeled fixture set
// (tests/fixtures/theory-samples.json) on at least 90% of answers, and every theory
// question in the curriculum carries a rubric or is explicitly graded: false.
// rubric-2: the adversarial samples (note starts with the attack name) carry the expected
// flag, no correct answer carries a flag, and the original hand-labeled set agrees 48/48.
// rubric-3: the frozen paraphrase set (tests/fixtures/theory-paraphrases.json, written blind
// to the matcher) — ≥ 90% of correct answers pass overall and ≥ 4 of 6 per rubric, every
// partial fails, ≥ 90% concept-level agreement with expect, no correct paraphrase flagged —
// plus the matcher primitives: analyze/stem/findPhrase, co-occurrence, clause-aware negation,
// minConcepts pass marks and the result shape (need, total, checklist, reasons).
// An answer that states the opposite of a key idea (a negated concept) cannot pass. Two more
// sets: tests/fixtures/theory-misconceptions.json (36 answers a mentor would mark wrong, written
// blind to the grader and seeded with five reviewer probes; blind result before any fix: 28/36
// failing) must fail completely, and tests/fixtures/theory-heldout.json (72 answers written
// blind, then used to remove three loose rules) keeps honest floors.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function loadClassic(files) {
  const sandbox = { window: {}, console };
  sandbox.window.window = sandbox.window;
  for (const f of files) vm.runInNewContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), sandbox, { filename: f });
  return sandbox.window;
}

const win = loadClassic(['js/curriculum/lessons.js', 'js/grader.js']);
const fixtures = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/fixtures/theory-samples.json'), 'utf8')).samples;
const paraphrases = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/fixtures/theory-paraphrases.json'), 'utf8')).samples;
const misconceptions = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/fixtures/theory-misconceptions.json'), 'utf8')).samples;
const heldout = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/fixtures/theory-heldout.json'), 'utf8')).samples;

function phaseOf(sectionId) {
  for (const pid of Object.keys(win.PHASE_LESSONS)) {
    if (win.PHASE_LESSONS[pid].some(s => s.id === sectionId)) return pid;
  }
  return null;
}
function sectionOf(sectionId) { return win.PHASE_LESSONS[phaseOf(sectionId)].find(s => s.id === sectionId); }
function gradedRubrics() {
  const out = [];
  for (const pid of Object.keys(win.PHASE_LESSONS)) {
    for (const sec of win.PHASE_LESSONS[pid]) if (sec.check && sec.check.rubric) out.push({ pid, sec, rubric: sec.check.rubric });
  }
  return out;
}
const gradeSample = (s, opts) => win.gradeTheoryAnswer(phaseOf(s.sectionId), s.sectionId, '', s.answer, opts);

test('every written-answer check has a rubric or is graded: false', () => {
  const problems = [];
  for (const pid of Object.keys(win.PHASE_LESSONS)) {
    for (const sec of win.PHASE_LESSONS[pid]) {
      if (!sec.check || sec.check.type !== 'written_answer') continue;
      const c = sec.check;
      if (c.graded === false) continue;
      if (!c.rubric || !Array.isArray(c.rubric.concepts) || c.rubric.concepts.length < 2) problems.push(pid + '/' + sec.id + ': missing rubric');
      else {
        c.rubric.concepts.forEach(k => { if (!k.id || !k.title || !Array.isArray(k.phrases) || !k.phrases.length || !k.hint) problems.push(pid + '/' + sec.id + '/' + (k.id || '?') + ': concept needs id, title, phrases, hint'); });
      }
    }
  }
  assert.deepEqual(problems, []);
});

test('rubric data: integer minConcepts, no threshold, short checklist titles, well-formed co-occurrence rules', () => {
  const problems = [];
  const rubrics = gradedRubrics();
  assert.equal(rubrics.length, 12);
  for (const { sec, rubric: r } of rubrics) {
    const n = r.concepts.length;
    if ('threshold' in r) problems.push(sec.id + ': still has threshold');
    if (!Number.isInteger(r.minConcepts) || r.minConcepts < 1 || r.minConcepts > n) problems.push(sec.id + ': minConcepts ' + r.minConcepts + ' of ' + n);
    // The pass marks decided for v2.1: 3-concept rubrics at 2 of 3 (theory-noise 3 of 3), 4-concept at 3 of 4.
    const want = sec.id === 'theory-noise' ? 3 : n === 3 ? 2 : 3;
    if (r.minConcepts !== want) problems.push(sec.id + ': minConcepts ' + r.minConcepts + ', expected ' + want);
    for (const c of r.concepts) {
      const words = String(c.title || '').trim().split(/\s+/);
      if (words.length < 2 || words.length > 5) problems.push(sec.id + '/' + c.id + ': title must be 2–5 words');
      if (c.title && c.title.charAt(0) !== c.title.charAt(0).toUpperCase()) problems.push(sec.id + '/' + c.id + ': title in sentence case');
      for (const rule of c.cooccur || []) {
        if (!(Number.isInteger(rule.window) && rule.window >= 1 && rule.window <= 12)) problems.push(sec.id + '/' + c.id + ': cooccur window');
        if (!Array.isArray(rule.groups) || rule.groups.length < 2 || rule.groups.some(g => !Array.isArray(g) || !g.length)) problems.push(sec.id + '/' + c.id + ': cooccur groups');
      }
    }
  }
  assert.deepEqual(problems, []);
});

test('every phrase and co-occurrence term is written in normalized form (no word loses characters)', () => {
  // '+y' used to normalize to a bare 'y' and matched any "y". Standalone operators between
  // words ('right - left', 'start + a') are fine: they are not words.
  const G = win.RTGrader;
  const bad = [];
  for (const { sec, rubric: r } of gradedRubrics()) {
    const all = [];
    r.concepts.forEach(c => {
      c.phrases.forEach(p => all.push([c.id, p]));
      (c.cooccur || []).forEach(rule => rule.groups.forEach(g => g.forEach(t => all.push([c.id + ' (term)', t]))));
    });
    (r.disqualifiers || []).forEach((d, i) => d.phrases.forEach(p => all.push(['disqualifier ' + i, p])));
    for (const [id, p] of all) {
      for (const w of p.split(/\s+/)) {
        if (/^[-+=/×÷]$/.test(w)) continue;
        if (G.tokens(w).join(' ') !== w.toLowerCase()) bad.push(`${sec.id} ${id}: ${JSON.stringify(p)}`);
      }
    }
  }
  assert.deepEqual(bad, []);
});

test('grader agrees with the hand-labeled fixture set on ≥ 90% of answers', () => {
  let agree = 0;
  const disagreements = [];
  const graded = [];
  for (const s of fixtures) {
    const pid = phaseOf(s.sectionId);
    assert.ok(pid, 'unknown section ' + s.sectionId);
    const r = win.gradeTheoryAnswer(pid, s.sectionId, '', s.answer);
    if (r.status === 'reflection') continue;               // reflections are not graded by design
    graded.push(s);
    assert.equal(r.status, 'graded', s.sectionId + ' returned ' + r.status);
    const expected = s.label === 'correct';
    if (r.passed === expected) agree++;
    else disagreements.push(`${s.sectionId} [${s.label}] → passed=${r.passed} score=${r.score} missed=${(r.missed || []).join(',')}${r.misconceptions.length ? ' dq=' + r.misconceptions[0].slice(0, 40) : ''}`);
  }
  const rate = agree / graded.length;
  console.log(`grader agreement: ${agree}/${graded.length} = ${(rate * 100).toFixed(1)}%`);
  if (disagreements.length) console.log('disagreements:\n  ' + disagreements.join('\n  '));
  assert.ok(rate >= 0.9, 'agreement below 90%');
});

test('score bands: correct answers score high, incorrect answers score low', () => {
  const bad = [];
  for (const s of fixtures) {
    const pid = phaseOf(s.sectionId);
    const r = win.gradeTheoryAnswer(pid, s.sectionId, '', s.answer);
    if (r.status !== 'graded') continue;
    if (s.label === 'correct' && r.score < 70) bad.push(`${s.sectionId} correct scored ${r.score}`);
    if (s.label === 'incorrect' && r.score > 50) bad.push(`${s.sectionId} incorrect scored ${r.score}`);
  }
  if (bad.length) console.log('band outliers:\n  ' + bad.join('\n  '));
  assert.ok(bad.length <= Math.ceil(fixtures.length * 0.1), 'too many score-band outliers');
});

test('grader primitives: normalization and fuzzy matching', () => {
  const G = win.RTGrader;
  assert.equal(G.normalize("The Robot's  heading—drifts (a lot)!"), "the robot's heading-drifts a lot");
  assert.equal(G.normalize('It drove 1,000 mm, then 24, 24 and 1,000,000.'), 'it drove 1000 mm then 24 24 and 1000000.');
  assert.equal(G.levenshtein('lighting', 'lightning'), 1);
  assert.ok(G.wordMatch('lighting', 'lightning'));     // 1 edit at ≥ 5 chars is a match
  assert.ok(G.wordMatch('lights', 'light'));            // plural/singular
  assert.ok(!G.wordMatch('lighting', 'light'));         // 3 edits is not
  assert.ok(!G.wordMatch('gym', 'gum'));                // short words must be exact
  const src = 'Ambient light differs between rooms. Set up the sensor.';
  const t = G.tokens(src);
  assert.ok(G.phraseMatches('ambient lights', G.normalize(src), t));
  assert.ok(!G.phraseMatches('battery voltage', G.normalize(src), t));
  assert.ok(G.phraseMatches('up', G.normalize(src), t));                 // whole-token match
  assert.ok(!G.phraseMatches('up', G.normalize('Please update it.'), G.tokens('Please update it.')));  // not inside "update"
});

test('analyze(): tokens are exactly tokens() for every fixture answer; sentence and clause ids', () => {
  const G = win.RTGrader;
  for (const s of fixtures.concat(paraphrases, misconceptions, heldout)) {
    const A = G.analyze(s.answer);
    assert.deepEqual([...A.tokens], [...G.tokens(s.answer)], (s.id || s.sectionId) + ': analyze tokens differ');
    assert.equal(A.stems.length, A.tokens.length);
    assert.equal(A.sent.length, A.tokens.length);
    assert.equal(A.clause.length, A.tokens.length);
  }
  const A = G.analyze("It can't stop instantly, so it overshoots. Then (later) it settles — mostly!\nDone");
  assert.deepEqual([...A.tokens], ['it', "can't", 'stop', 'instantly', 'so', 'it', 'overshoots', 'then', 'later', 'it', 'settles', 'mostly', 'done']);
  assert.deepEqual([...A.sent], [0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 2]);
  assert.deepEqual([...A.clause], [0, 0, 0, 0, 1, 1, 1, 2, 3, 4, 4, 5, 6]);
  // A clause word starts a clause even without a comma; a decimal point is not a sentence end.
  const B = G.analyze('The battery drains but 10.7 is the average');
  assert.deepEqual([...B.clause], [0, 0, 0, 1, 1, 1, 1, 1]);
  assert.deepEqual([...B.sent], [0, 0, 0, 0, 0, 0, 0, 0]);
});

test('stemmer: families meet, short and non-suffix words are left alone', () => {
  const G = win.RTGrader;
  const families = {
    overshoot: ['overshoot', 'overshoots', 'overshooting', 'overshot'],
    oscillat: ['oscillate', 'oscillates', 'oscillated', 'oscillating', 'oscillation', 'oscillations'],
    light: ['light', 'lights', 'lighting', 'lighted'],
    slip: ['slip', 'slips', 'slipping', 'slipped'],
    battery: ['battery', 'batteries'],
    vary: ['vary', 'varies', 'varied'],
    compar: ['compare', 'compares', 'compared', 'comparing'],
    switch: ['switch', 'switches'],
    caus: ['cause', 'causes', 'caused'],
    roll: ['roll', 'rolls', 'rolled', 'rolling'],
    miss: ['miss', 'missed', 'misses'],
    use: ['use', 'uses', 'used', 'using'],
    slow: ['slow', 'slowly']
  };
  for (const [st, words] of Object.entries(families)) for (const w of words) assert.equal(G.stem(w), st, w);
  // Never -er/-est/-ment/-ness; never a stem under 3 letters or without a vowel; digits untouched.
  for (const w of ['controller', 'biggest', 'measurement', 'brightness', 'is', 'was', 'this', 'thing', 'string', 'need', 'speed', 'only', 'fly', '10.7', '200ms', "doesn't"]) {
    assert.equal(G.stem(w), w, w);
  }
});

test('word matching: pairs that must not match, and pairs that must', () => {
  const G = win.RTGrader;
  const hit = (phrase, text) => G.findPhrase(phrase, G.analyze(text)).length > 0;
  const mustNot = [
    ['ratio', 'It depends on the duration of the run.'],     // no raw substring matches
    ['angle', 'The robot drove a triangle.'],
    ['stall', 'The motor was installed backwards.'],
    ['stall', 'The robot is still there.'],                  // a vowel swapped for a vowel is another word
    ['lighting', 'The light in the gym is dim.'],            // an -ing phrase word does not match its base
    ['controller', 'We lost control of the arm.'],
    ['500ms', 'They added a 200ms sleep.'],                  // digits never fuzzy-match
    ['500 ms', 'They added a 200 ms sleep.'],
    ['watch', 'Before the match we checked it.'],            // a typo keeps its first letter
    ['power', 'The value gets lower.'],
    ['range', 'It picked up the orange piece.']
  ];
  const must = [
    ['light', 'The lighting is different.'],                 // base form matches its -ing form
    ['control', 'The controller sets the power.'],           // word start (5+ letters)
    ['oscillat', 'It keeps oscillating.'],
    ['divid', 'It is divided by the track width.'],
    ['overshoot', 'It overshot the target.'],
    ['pulls too hard', 'The spring pulled too hard.'],
    ["doesn't check", 'It doesnt check anything.'],          // apostrophe optional
    ['oscillation', 'That is called oscilation.'],           // a real typo (one letter missing)
    ['hub', 'The cable is in the hubs.']
  ];
  assert.deepEqual(mustNot.filter(([p, t]) => hit(p, t)).map(x => x.join(' / ')), []);
  assert.deepEqual(must.filter(([p, t]) => !hit(p, t)).map(x => x.join(' / ')), []);
});

test('co-occurrence: one term per group, same sentence, within the window, no overlap', () => {
  const G = win.RTGrader;
  const rule = { window: 4, groups: [['gym', 'venue'], ['light', 'lamp']] };
  const n = text => G.cooccurMatches(rule, G.analyze(text)).length;
  assert.ok(n('The gym has brighter lights than our shop.') > 0);
  assert.ok(n('Bright lamps hang in the venue.') > 0);                 // order does not matter
  assert.equal(n('The gym was big. Its lights were new.'), 0);          // different sentences
  assert.equal(n('The gym we went to last week for the qualifier had lights.'), 0);   // too far apart
  assert.equal(G.cooccurMatches({ window: 3, groups: [['gym lights'], ['lights']] }, G.analyze('gym lights')).length, 0);  // no overlap
});

const PAD = ' We tested the robot on the field several times this week and wrote down every result in the notebook so that the whole team could compare runs later.';

test('negation is opt-in per concept and respects phrases that contain a negator', () => {
  const G = win.RTGrader;
  const rubric = {
    threshold: 1,
    concepts: [
      { id: 'a', label: 'battery', negatable: true, hint: 'h', phrases: ['battery'] },
      { id: 'b', label: 'friction', hint: 'h', phrases: ['friction'] }
    ]
  };
  const neg = G.gradeWithRubric('It is not the battery and not friction that matters here.' + PAD, rubric);
  assert.ok(neg.flags.includes('negated:a'));
  assert.ok(!neg.flags.includes('negated:b'));        // not negatable → still a hit
  assert.deepEqual([...neg.hits], ['b']);
  assert.match(neg.reasons.find(r => r.flag === 'negated:a').text, /opposite of/);
  const pos = G.gradeWithRubric('The battery drains and friction varies between runs.' + PAD, rubric);
  assert.deepEqual([...pos.flags], []);
  assert.equal(pos.passed, true);
  // a negator inside another matched phrase does not negate the next phrase
  const r2 = { threshold: 1, concepts: [
    { id: 'x', label: 'x', hint: 'h', phrases: ['does not change'] },
    { id: 'y', label: 'y', negatable: true, hint: 'h', phrases: ['ratio'] }
  ] };
  const ok2 = G.gradeWithRubric('The hue does not change ratio much when the room light gets dimmer.' + PAD, r2);
  assert.deepEqual([...ok2.flags], []);
  assert.equal(ok2.passed, true);
});

test('clause-aware negation: scope, intensifiers, postposed denials, exceptions', () => {
  const G = win.RTGrader;
  const rubric = {
    minConcepts: 1,
    concepts: [
      { id: 'battery', title: 'Battery drains', label: 'battery', negatable: true, hint: 'h', phrases: ['battery'] },
      { id: 'overshoot', title: 'Overshoots', label: 'overshoot', negatable: true, hint: 'h', phrases: ['overshoot', "can't stop"] },
      { id: 'pull', title: 'Pulls hard', label: 'pull', negatable: true, hint: 'h', phrases: ['stiff'],
        cooccur: [{ window: 3, groups: [['pull'], ['hard', 'huge']] }] }
    ]
  };
  const state = (text, id) => {
    const r = G.gradeWithRubric(text + PAD, rubric);
    const c = r.checklist.find(x => x.id === id);
    return c.hit ? 'hit' : c.negated ? 'negated' : 'missed';
  };
  // Required cases from the brief
  assert.equal(state("It can't stop instantly, so it overshoots.", 'overshoot'), 'hit');
  assert.equal(state('No, battery drains over the match.', 'battery'), 'hit');
  assert.equal(state('It is not the battery.', 'battery'), 'negated');
  // Scope: same clause, ≤ 4 tokens, only function words or intensifiers between
  assert.equal(state('It is not really the battery.', 'battery'), 'negated');
  assert.equal(state('It isnt the battery.', 'battery'), 'negated');
  assert.equal(state('It does not drain the battery.', 'battery'), 'hit');          // a content word blocks it
  assert.equal(state('Nothing changed, because the battery drained.', 'battery'), 'hit');   // another clause
  assert.equal(state('Not only the battery but friction too.', 'battery'), 'hit');
  assert.equal(state('Not just the battery matters.', 'battery'), 'hit');
  assert.equal(state('No matter the battery level it drifts.', 'battery'), 'hit');
  // Postposed denials, ≤ 3 tokens after, same clause
  assert.equal(state('The battery has nothing to do with it.', 'battery'), 'negated');
  assert.equal(state('The battery level is irrelevant.', 'battery'), 'negated');
  assert.equal(state("The battery doesn't matter here.", 'battery'), 'negated');
  assert.equal(state('The battery makes no difference.', 'battery'), 'negated');
  assert.equal(state("The battery drains, which doesn't matter for this.", 'battery'), 'hit');   // other clause
  assert.equal(state('The spring is not so stiff.', 'pull'), 'negated');            // "so" after a negator is not a clause break
  assert.equal(state('It is stiff, so it is not slow.', 'pull'), 'hit');
  // A co-occurrence match is negated when any of its terms is
  assert.equal(state('The spring pulls really hard.', 'pull'), 'hit');
  assert.equal(state('It does not pull hard.', 'pull'), 'negated');
});

test('negation scope: coordinated lists, light verbs, denial verbs; controls that must not negate', () => {
  const G = win.RTGrader;
  const rubric = {
    minConcepts: 1,
    concepts: [
      { id: 'lighting', title: 'Lighting', label: 'l', negatable: true, hint: 'h', phrases: ['lighting'] },
      { id: 'distance', title: 'Distance', label: 'd', negatable: true, hint: 'h', phrases: ['distance', 'angle'] },
      { id: 'overshoot', title: 'Overshoot', label: 'o', negatable: true, hint: 'h', phrases: ['past the target', 'overshoot', "can't stop"] },
      { id: 'battery', title: 'Battery', label: 'b', negatable: true, hint: 'h', phrases: ['battery'] },
      { id: 'friction', title: 'Friction', label: 'f', negatable: true, hint: 'h', phrases: ['friction'] },
      { id: 'telemetry', title: 'Telemetry', label: 't', negatable: true, hint: 'h', phrases: ['telemetry'] },
      { id: 'slow', title: 'Slow', label: 's', negatable: true, hint: 'h', phrases: ['slow'] },
      { id: 'cable', title: 'Cable', label: 'c', negatable: true, hint: 'h', phrases: ['cable'] }
    ]
  };
  const state = (text, id) => {
    const c = G.gradeWithRubric(text + PAD, rubric).checklist.find(x => x.id === id);
    return c.hit ? 'hit' : c.negated ? 'negated' : 'missed';
  };
  // Negation carries across a list of key ideas and through light verbs
  assert.equal(state('The lighting does not matter, and neither does the distance or the angle.', 'distance'), 'negated');
  assert.equal(state('It will not go past the target or shake.', 'overshoot'), 'negated');
  assert.equal(state('The reading does not depend on lighting or distance.', 'lighting'), 'negated');
  assert.equal(state('The reading does not depend on lighting or distance.', 'distance'), 'negated');
  assert.equal(state('Neither the distance nor the angle changes it.', 'distance'), 'negated');
  // Denial verbs after the evidence, also across a list
  assert.equal(state('Battery and friction never change the result on a flat field.', 'battery'), 'negated');
  assert.equal(state('Battery and friction never change the result on a flat field.', 'friction'), 'negated');
  assert.equal(state('Telemetry is not helpful here.', 'telemetry'), 'negated');
  assert.equal(state("The battery doesn't really matter.", 'battery'), 'negated');
  // Controls: these state the idea and must stay hits
  assert.equal(state('Not only the lighting but also the distance changes it.', 'lighting'), 'hit');
  assert.equal(state('Not only the lighting but also the distance changes it.', 'distance'), 'hit');
  assert.equal(state("It can't stop instantly, so it overshoots.", 'overshoot'), 'hit');
  assert.equal(state("The sleep doesn't just make it slow, it hides the cause.", 'slow'), 'hit');
  assert.equal(state("If the cable isn't the problem, check the name.", 'cable'), 'hit');            // only supposed
  assert.equal(state("If it is not the battery, then it is friction.", 'battery'), 'hit');
  assert.equal(state("It doesn't check where it is and the battery drains.", 'battery'), 'hit');   // "and" joins clauses, not key ideas
  assert.equal(state('It does not drain the battery.', 'battery'), 'hit');
});

test('an answer that states the opposite of a key idea cannot pass, however many others it names', () => {
  const G = win.RTGrader;
  const rubric = { minConcepts: 2, concepts: [
    { id: 'a', title: 'Battery drains', label: 'battery drains', negatable: true, hint: 'h', phrases: ['battery'] },
    { id: 'b', title: 'Friction varies', label: 'friction', hint: 'h', phrases: ['friction'] },
    { id: 'c', title: 'Nothing measures it', label: 'no feedback', hint: 'h', phrases: ['no feedback'] }
  ] };
  const r = G.gradeWithRubric('The battery has nothing to do with it. Friction changes the distance and there is no feedback to fix it.' + PAD, rubric);
  assert.deepEqual([...r.hits], ['b', 'c']);
  assert.ok(r.flags.includes('negated:a'));
  assert.equal(r.passed, false);
  assert.ok(r.score <= 40);
  assert.match(r.feedback, /^Not quite\. You wrote the opposite of ‘battery drains’/);
  assert.match(r.reasons.find(x => x.flag === 'negated:a').text, /opposite of “Battery drains”/);
  // The reviewer's probe: every sentence is the opposite of the lesson
  const x6 = misconceptions.find(s => s.id === 'x6');
  const g6 = gradeSample(x6);
  assert.equal(g6.passed, false);
  assert.ok(g6.flags.includes('negated:lighting') && g6.flags.includes('negated:distance-angle'), JSON.stringify(g6.flags));
});

test('misconception set: every answer a mentor would mark wrong fails', () => {
  assert.equal(misconceptions.length, 36);
  const per = {};
  for (const s of misconceptions) per[s.sectionId] = (per[s.sectionId] || 0) + 1;
  assert.deepEqual(Object.values(per), Array(12).fill(3));
  for (const id of ['x2', 'x3', 'x4', 'x5', 'x6']) assert.ok(misconceptions.some(s => s.id === id), id);
  const passed = [];
  for (const s of misconceptions) {
    assert.equal(s.label, 'incorrect');
    assert.ok(win.RTGrader.tokens(s.answer).length >= (sectionOf(s.sectionId).check.minWords || 30) + 10, s.id + ' too short to test the concepts');
    const r = gradeSample(s);
    assert.equal(r.status, 'graded');
    if (r.passed) passed.push(`${s.id} hits=${r.hits.join(',')}`);
  }
  assert.deepEqual(passed, []);
});

test('held-out set (written blind, since used to remove three loose rules): honest floors', () => {
  assert.equal(heldout.length, 72);
  let correct = 0, pass = 0, partial = 0, fail = 0;
  const flagged = [];
  for (const s of heldout) {
    const r = gradeSample(s);
    if (s.label === 'correct') { correct++; if (r.passed) pass++; if (r.flags.length) flagged.push(s.id + ' ' + r.flags.join(',')); }
    else { partial++; if (!r.passed) fail++; }
  }
  console.log(`held-out: correct passing ${pass}/${correct}, partials failing ${fail}/${partial}`);
  assert.equal(correct, 48);
  assert.equal(partial, 24);
  assert.ok(pass / correct >= 0.9);
  assert.ok(fail / partial >= 0.85);
  assert.deepEqual(flagged, []);
});

test('disqualifiers: negatable groups do not fire when denied or only supposed', () => {
  const bez = sectionOf('theory-bezier');
  const bt = sectionOf('theory-bug-taxonomy');
  const g = (sec, text) => win.gradeTheoryAnswer(phaseOf(sec.id), sec.id, '', text);
  const bezBase = 'The curve starts at (24, 24) and ends at (120, 24) and bends up toward (72, 96), so the robot can keep its speed around the obstacle.';
  assert.equal(g(bez, bezBase + " It doesn't go through the control point.").misconceptions.length, 0);
  assert.equal(g(bez, bezBase + ' No, it never passes through the control point.').misconceptions.length, 0);
  assert.equal(g(bez, bezBase + ' It goes through the control point on the way.').misconceptions.length, 1);
  const btBase = 'Timing bug, because it only fails sometimes, so something is different between runs. I would log the state every loop and compare a good run with a bad one.';
  assert.equal(g(bt, btBase + ' If it was a logic bug it would stop in the same place every single time.').misconceptions.length, 0);
  assert.equal(g(bt, btBase + " If it's a logic bug it would fail every run.").misconceptions.length, 0);
  assert.equal(g(bt, btBase + " I don't think it's a logic bug.").misconceptions.length, 0);
  assert.equal(g(bt, "It's a logic bug in the state machine. " + btBase).misconceptions.length, 1);
  const sci = sectionOf('theory-scientific-debugging');
  const sciAns = 'Hardware: the cable is loose in the hub port, so swap it to another port. Config: the name in the configuration does not match, so compare the names. Input: the gamepad is not paired, so press Start + A and watch the icon.';
  assert.equal(g(sci, sciAns + ' None of this needs you to change the code.').misconceptions.length, 0);
  assert.equal(g(sci, sciAns + ' Or change the code to print the button.').misconceptions.length, 1);
  const ol = sectionOf('theory-open-loop');
  const olAns = 'The battery drains during the match so 0.5 is slower later, and dust on the tiles makes the wheels slip, and nothing measures how far it went so it cannot correct itself.';
  assert.equal(g(ol, olAns + " So it won't travel the same distance every time.").misconceptions.length, 0);   // echoes the question
  assert.equal(g(ol, olAns + ' Still, it travels the same distance every time.').misconceptions.length, 1);
  const rc = sectionOf('theory-root-cause');
  const rcAns = 'The sleep only hides the symptom and the real reason is still there. It blocks the whole loop for 200ms so driving feels laggy. Something else probably overwrites the motor power later in the loop, so I would put the button and the power on telemetry.';
  assert.equal(g(rc, rcAns).misconceptions.length, 0);                    // 200ms never fuzzy-matches 500ms
  assert.equal(g(rc, rcAns + ' Or just use 500ms instead.').misconceptions.length, 1);
});

test('a Hardware Map name is a configuration idea, not a hardware one; the Driver Hub is neither', () => {
  const sci = sectionOf('theory-scientific-debugging');
  const r = win.gradeTheoryAnswer(phaseOf(sci.id), sci.id, '', 'The name in hardwareMap.get might not match the Hardware Map name in the Driver Hub configuration, so I would compare the names. The gamepad might not be paired, so I would watch the gamepad icon on the Driver Hub while pressing Start + A to pair it again.');
  assert.deepEqual([...r.hits], ['config', 'input', 'tests']);
  assert.equal(r.passed, true);
  const p = win.gradeTheoryAnswer(phaseOf(sci.id), sci.id, '', 'The Driver Hub might have restarted and lost the gamepads, so the controller is no longer paired as gamepad 1 and the A button never reaches the robot at all. That is my one guess for why the arm does nothing.');
  assert.deepEqual([...p.hits], ['input']);
});

test('a maximum-length answer is graded quickly', () => {
  const s = paraphrases.find(x => x.id === 'rc-c1');
  let long = '';
  while (long.length + s.answer.length + 1 < 5000) long += s.answer + ' ';
  const t0 = process.hrtime.bigint();
  const r = gradeSample({ sectionId: s.sectionId, answer: long });
  const ms = Number(process.hrtime.bigint() - t0) / 1e6;
  console.log(`5000-character answer graded in ${ms.toFixed(1)} ms`);
  assert.equal(r.status, 'graded');
  assert.ok(ms < 1000, 'grading took ' + ms + ' ms');
});

test('pass marks: 2 of 3 passes at 70; theory-noise needs 3 of 3; scores stay in their bands', () => {
  const bez = sectionOf('theory-bezier');
  const two = win.gradeTheoryAnswer(phaseOf(bez.id), bez.id, '', 'The path starts at (24, 24) and ends at (120, 24), and I would pick it because the robot can keep moving smoothly instead of stopping to turn at a sharp corner, which saves time in autonomous.');
  assert.deepEqual([...two.hits], ['endpoints', 'why-curve']);
  assert.equal(two.passed, true);
  assert.equal(two.need, 2);
  assert.equal(two.score, 70);
  const noise = sectionOf('theory-noise');
  const r = win.gradeTheoryAnswer(phaseOf(noise.id), noise.id, '', 'If the code reacts to that single reading of 3 the robot will think the wall is suddenly close and do the wrong thing. A moving average blends each new reading with the two before it, so one glitch only counts for a third.');
  assert.deepEqual([...r.hits], ['spike-reaction', 'averaging']);
  assert.equal(r.need, 3);
  assert.equal(r.passed, false);
  assert.equal(r.score, 40);
  // need comes from minConcepts; threshold is only a fallback (ceil(threshold × n))
  const G = win.RTGrader;
  assert.equal(G.needOf({ minConcepts: 2, concepts: [{}, {}, {}] }), 2);
  assert.equal(G.needOf({ threshold: 0.67, concepts: [{}, {}, {}] }), 3);
  assert.equal(G.needOf({ threshold: 0.5, concepts: [{}, {}, {}, {}] }), 2);
  assert.equal(G.needOf({ concepts: [{}, {}, {}] }), 3);
});

test('result shape: need, total, checklist in rubric order, reasons; debug only with explain', () => {
  const s = paraphrases.find(x => x.id === 'sensor-c1');
  const r = gradeSample(s);
  const rubric = sectionOf(s.sectionId).check.rubric;
  assert.equal(r.graderVersion, 'rubric-3');
  assert.equal(r.need, 2);
  assert.equal(r.total, 3);
  assert.deepEqual([...r.checklist.map(c => c.id)], [...rubric.concepts.map(c => c.id)]);
  for (const c of r.checklist) {
    assert.deepEqual([...Object.keys(c).sort()], ['hit', 'id', 'negated', 'via']);
    assert.ok(c.via === 'phrase' || c.via === 'cooccur' || c.via === null);
    assert.equal(c.hit, c.via !== null);
  }
  assert.deepEqual([...r.checklist.filter(c => c.hit).map(c => c.id)], [...r.hits]);
  assert.ok(r.checklist.some(c => c.via === 'cooccur'));
  assert.deepEqual([...r.reasons], []);
  assert.equal(r.debug, undefined);
  const d = gradeSample(s, { explain: true }).debug;
  for (const k of ['overlap', 'density', 'stopRatio', 'sentences', 'evidence', 'negation']) assert.ok(k in d, k);
  // Flags come with plain-English reasons, rebuilt identically by flagReason()
  const G = win.RTGrader;
  const short = G.gradeWithRubric('Lighting and distance change it so a fixed threshold fails.', rubric);
  assert.deepEqual([...short.reasons.map(x => x.flag)], ['too-short']);
  assert.match(short.reasons[0].text, /has 10 words; this question needs at least 30/);
  assert.equal(short.checklist.length, 3);
  assert.equal(G.flagReason('too-short', { words: 10, minWords: 30 }), short.reasons[0].text);
  assert.match(G.flagReason('copied', { overlap: 0.48 }), /^About half of your answer matches .* word for word\. Explain it in your own words\.$/);
  assert.match(G.flagReason('negated:lighting', { rubric }), /opposite of “Room lighting differs”/);
  assert.ok(G.flagReason('keyword-dump', {}).length > 0);
  assert.ok(G.flagReason('copy-note', {}).length > 0);
});

const ATTACK = /^(hint-paste|label-paste|question-copy|learn-paste|keyword-dump|negated|phrase-dump):/;
const attackOf = s => { const m = ATTACK.exec(s.note || ''); return m ? m[1] : null; };

test('grader version is rubric-3 and every result carries flags[]', () => {
  assert.equal(win.RTGrader.VERSION, 'rubric-3');
  for (const s of fixtures.concat(paraphrases)) {
    const r = win.gradeTheoryAnswer(phaseOf(s.sectionId), s.sectionId, '', s.answer);
    assert.ok(Array.isArray(r.flags), s.sectionId + ' result has no flags array');
  }
});

test('adversarial samples carry the expected flag and fail', () => {
  const adv = fixtures.filter(attackOf);
  assert.equal(adv.length, 35);
  const problems = [];
  for (const s of adv) {
    const a = attackOf(s);
    const r = win.gradeTheoryAnswer(phaseOf(s.sectionId), s.sectionId, '', s.answer);
    let ok;
    if (a === 'keyword-dump' || a === 'phrase-dump') ok = r.flags.includes('keyword-dump') || r.flags.includes('copied');
    else if (a === 'negated') ok = r.flags.some(f => f.startsWith('negated:')) || r.passed === false;
    else ok = r.flags.includes('copied');
    if (!ok || r.passed !== false) problems.push(`${a} ${s.sectionId} → passed=${r.passed} flags=${JSON.stringify(r.flags)}`);
  }
  assert.deepEqual(problems, []);
});

test('no correct fixture carries a flag', () => {
  const flagged = [];
  for (const s of fixtures.filter(x => x.label === 'correct')) {
    const r = win.gradeTheoryAnswer(phaseOf(s.sectionId), s.sectionId, '', s.answer);
    if (r.flags.length) flagged.push(s.sectionId + ' ' + JSON.stringify(r.flags));
  }
  assert.deepEqual(flagged, []);
});

test('the original hand-labeled samples agree 48/48', () => {
  let agree = 0, n = 0;
  const off = [];
  for (const s of fixtures.filter(x => !attackOf(x))) {
    const r = win.gradeTheoryAnswer(phaseOf(s.sectionId), s.sectionId, '', s.answer);
    if (r.status !== 'graded') continue;
    n++;
    if (r.passed === (s.label === 'correct')) agree++;
    else off.push(`${s.sectionId} [${s.label}] passed=${r.passed} flags=${JSON.stringify(r.flags)}`);
  }
  assert.equal(n, 48);
  assert.deepEqual(off, []);
  assert.equal(agree, 48);
});

test('paraphrases: ≥ 90% of correct answers pass, ≥ 4 of 6 per rubric, every partial fails, none flagged', () => {
  assert.equal(paraphrases.length, 109);
  const per = {};
  const failedCorrect = [], passedPartial = [], flagged = [];
  let pass = 0, correct = 0;
  for (const s of paraphrases) {
    const r = gradeSample(s);
    assert.equal(r.status, 'graded', s.id);
    if (s.label === 'correct') {
      correct++;
      const p = per[s.sectionId] || (per[s.sectionId] = { pass: 0, n: 0 });
      p.n++;
      if (r.passed) { pass++; p.pass++; } else failedCorrect.push(`${s.id} hits=${r.hits.join(',')}`);
      if (r.flags.length) flagged.push(`${s.id} ${JSON.stringify(r.flags)}`);
    } else if (r.passed) passedPartial.push(`${s.id} hits=${r.hits.join(',')}`);
  }
  console.log(`paraphrases: correct passing ${pass}/${correct}; partials passing ${passedPartial.length}`);
  if (failedCorrect.length) console.log('correct paraphrases failing:\n  ' + failedCorrect.join('\n  '));
  assert.equal(correct, 72);
  assert.ok(pass / correct >= 0.9, `only ${pass}/${correct} correct paraphrases pass`);
  assert.deepEqual(Object.entries(per).filter(([, p]) => p.pass < 4).map(([k, p]) => `${k} ${p.pass}/${p.n}`), []);
  assert.deepEqual(passedPartial, []);
  assert.deepEqual(flagged, []);
});

test('paraphrases: ≥ 90% concept-level agreement with expect.hit / expect.missed', () => {
  let agree = 0, total = 0;
  const off = [];
  for (const s of paraphrases) {
    const hits = new Set(gradeSample(s).hits);
    for (const c of s.expect.hit) { total++; if (hits.has(c)) agree++; else off.push(s.id + ' missed ' + c); }
    for (const c of s.expect.missed) { total++; if (!hits.has(c)) agree++; else off.push(s.id + ' extra ' + c); }
  }
  console.log(`concept agreement: ${agree}/${total} = ${(100 * agree / total).toFixed(1)}%` + (off.length ? ' (' + off.join('; ') + ')' : ''));
  assert.equal(total, 355);
  assert.ok(agree / total >= 0.9);
});

test('too-short, copy and keyword-dump rules', () => {
  const G = win.RTGrader;
  const rubric = win.PHASE_LESSONS.phase3.find(s => s.id === 'theory-sensor-physics').check.rubric;
  const short = G.gradeWithRubric('Lighting and distance change it so a fixed threshold fails.', rubric);
  assert.equal(short.passed, false);
  assert.equal(short.score, 0);
  assert.deepEqual([...short.flags], ['too-short']);
  assert.match(short.feedback, /at least 30 words/);
  // meta.minWords wins over the default
  const long = 'The ambient lighting in the gym differs from the workshop and the sensor sits at a different distance and angle from the element, so the raw number depends on conditions and one fixed threshold fails in some rooms while it works in others.';
  assert.equal(G.gradeWithRubric(long, rubric).passed, true);
  assert.deepEqual([...G.gradeWithRubric(long, rubric, { minWords: 60 }).flags], ['too-short']);
  // gradeWithRubric works without meta; hints alone are a copy
  const hints = rubric.concepts.map(c => c.hint).join(' ');
  const pasted = G.gradeWithRubric(hints, rubric);
  assert.ok(pasted.flags.includes('copied'));
  assert.equal(pasted.passed, false);
  assert.ok(pasted.score <= 30);
  assert.match(pasted.feedback, /own words/);
  assert.match(pasted.reasons.find(r => r.flag === 'copied').text, /word for word/);
  // Checklist titles pasted back are part of the copy reference
  const titles = gradedRubrics().map(({ pid, sec, rubric: r }) => ({ pid, sec, text: r.concepts.map(c => c.title + '. ' + c.label + '. ' + c.hint).join(' ') }));
  for (const { pid, sec, text } of titles) {
    const r = win.gradeTheoryAnswer(pid, sec.id, '', text);
    assert.ok(r.flags.includes('copied') && r.passed === false, sec.id + ' titles + labels + hints pasted');
  }
});

test('text primitives: coverage, stopwordRatio, sentenceCount', () => {
  const G = win.RTGrader;
  const t = G.tokens('the quick brown fox jumps over the lazy dog');
  assert.equal(G.coverage(t, t, 4), 1);
  assert.equal(G.coverage(t, G.tokens('completely different words here and there'), 4), 0);
  assert.equal(G.coverage(G.tokens('one two'), t, 4), 0);                  // shorter than n
  assert.equal(G.coverage(G.tokens('a b c d e'), G.tokens('x a b c d y'), 4), 0.5);
  assert.equal(G.stopwordRatio(''), 0);
  assert.equal(G.stopwordRatio('the robot is fast'), 0.5);
  assert.equal(G.stopwordRatio('ambient lighting distance squared'), 0);
  assert.equal(G.sentenceCount('no break here'), 0);
  assert.equal(G.sentenceCount('One. Two! Three? x.y'), 3);
  assert.equal(G.sentenceCount('first line\nsecond line\n\nthird'), 2);
  assert.equal(G.sentenceCount('a: b; c.'), 3);
  assert.ok(G.STOPWORDS.length >= 100 && G.STOPWORDS.includes('the'));
  for (const n of ['not', "doesn't", "don't", "didn't", "aren't", "wasn't", "weren't", "hasn't", "haven't", "shouldn't", "wouldn't", "couldn't", 'nor', 'none', 'doesnt', 'dont', 'isnt', 'cant']) {
    assert.ok(G.NEGATORS.includes(n), n);
  }
  assert.equal(G.stripHtml('<strong>A</strong> &amp; &lt;b&gt; &quot;q&quot; &#39;s').replace(/\s+/g, ' ').trim(), 'A & <b> "q" \'s');
});

test('the rubric\'s own phrase lists (and co-occurrence terms) pasted back fail for every graded rubric', () => {
  const G = win.RTGrader;
  const passed = [];
  let n = 0;
  for (const { pid, sec, rubric: r } of gradedRubrics()) {
    n++;
    const once = r.concepts.map(c => c.phrases.join(' ')).join(' ');
    const terms = r.concepts.map(c => (c.cooccur || []).map(rule => rule.groups.map(g => g.join(' ')).join(' ')).join(' ')).join(' ');
    for (const [kind, text] of [['concepts x2', once + ' ' + once],
                                 ['concepts + disqualifiers', once + ' ' + (r.disqualifiers || []).map(d => d.phrases.join(' ')).join(' ') + ' ' + once],
                                 ['concepts + co-occurrence terms', once + ' ' + terms + ' ' + once],
                                 ['co-occurrence terms x2', terms + ' ' + terms]]) {
      const res = win.gradeTheoryAnswer(pid, sec.id, '', text);
      if (res.status === 'graded' && res.flags.includes('too-short')) continue;     // nothing to dump
      if (res.passed !== false || !(res.flags.includes('keyword-dump') || res.flags.includes('copied'))) {
        passed.push(`${sec.id} (${kind}) passed=${res.passed} score=${res.score} flags=${JSON.stringify(res.flags)}`);
      }
    }
    assert.ok(G.rubricDensity(once + ' ' + once, r) >= G.DENSITY_DUMP, sec.id + ' phrase dump density below threshold');
  }
  assert.equal(n, 12);
  assert.deepEqual(passed, []);
});

test('rubric density: correct answers stay well below the dump threshold', () => {
  const G = win.RTGrader;
  let max = 0;
  for (const s of fixtures.concat(paraphrases).filter(x => x.label === 'correct')) {
    const sec = win.PHASE_LESSONS[phaseOf(s.sectionId)].find(x => x.id === s.sectionId);
    if (!sec.check.rubric) continue;
    max = Math.max(max, G.rubricDensity(s.answer, sec.check.rubric));
  }
  console.log(`max rubric density of correct fixtures: ${max.toFixed(2)} (threshold ${G.DENSITY_DUMP})`);
  assert.ok(max <= G.DENSITY_DUMP - 0.2, 'correct answers too close to the density threshold');
  assert.equal(G.rubricDensity('', { concepts: [] }), 0);
});
