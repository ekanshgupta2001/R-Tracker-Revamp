// The coach's next step (node --test): coachNextStep() in js/teleop/coach.js picks ONE
// concrete thing to do next from the weakest measured metric — stability → the heading
// hold drill, turn precision or collisions → precision park, recovery → reaction, strafe →
// a strafing level, a weak level group → that group's slowest level — and falls back
// sensibly when there is not enough data (the next level) or nothing is weak (today's
// challenge). Every link is a hash TeleOp opens (#level-N, #drill-<id>, #daily).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const sb = { console };
sb.window = sb;
vm.createContext(sb);
vm.runInContext('const FIELD_FT = 12;', sb);
for (const f of ['js/level-table.js', 'js/teleop/levels.js', 'js/teleop/daily.js', 'js/teleop/drills.js', 'js/teleop/coach.js']) {
  vm.runInContext(read(f), sb, { filename: f });
}
const next = (input, unlocked) => JSON.parse(JSON.stringify(sb.coachNextStep(input, unlocked)));
const HREF = /^#(level-\d{1,2}|drill-(precision-park|heading-hold|reaction)|daily)$/;
const upTo = n => id => id <= n;
const good = { smoothness: 88, stability: 90, strafe: 86, turn: 84, recovery: 91 };
const withScores = (over, extra = {}) => Object.assign({ scores: Object.assign({}, good, over), weakGroup: null, collisions: 0, ratedLevels: 3 }, extra);

test('the weakest style metric picks the drill that trains it', () => {
  for (const [metric, href] of [['stability', '#drill-heading-hold'], ['turn', '#drill-precision-park'], ['recovery', '#drill-reaction'], ['smoothness', '#drill-precision-park']]) {
    const r = next(withScores({ [metric]: 48 }), upTo(12));
    assert.equal(r.href, href, metric);
    assert.match(r.text, /^Next: /);
    assert.match(r.text, /48%/, metric + ' names the reading');
  }
  // the lowest one wins
  assert.equal(next(withScores({ stability: 60, recovery: 52 }), upTo(12)).href, '#drill-reaction');
});

test('strafe points at a strafing level (Side Step) when it is open, else the strafing drill', () => {
  const r = next(withScores({ strafe: 50 }), upTo(12));
  assert.equal(r.href, '#level-2');
  assert.match(r.text, /Level 2 Side Step/);
  assert.equal(next(withScores({ strafe: 50 }), upTo(1)).href, '#drill-heading-hold');
});

test('collisions in the rated runs point at precision park', () => {
  const r = next(withScores({}, { collisions: 3 }), upTo(12));
  assert.equal(r.href, '#drill-precision-park');
  assert.match(r.text, /3 collisions/);
});

test('a weak level group points at its slowest level, and beats a milder style weakness', () => {
  const wg = { focus: 'corners', label: 'cornering', levelIds: [3, 4, 7], meanScore: 41, meanParRatio: 0.71, slowestId: 7 };
  const r = next(withScores({ turn: 66 }, { weakGroup: wg }), upTo(12));
  assert.equal(r.href, '#level-7');
  assert.match(r.text, /Level 7 Pollen Run/);
  assert.match(r.text, /71% of par pace/);
  // a weaker style metric still comes first
  assert.equal(next(withScores({ stability: 30 }, { weakGroup: wg }), upTo(12)).href, '#drill-heading-hold');
});

test('not enough data: the next level to open; nothing weak: today\'s challenge', () => {
  const none = next({ scores: { smoothness: null, stability: null, strafe: null, turn: null, recovery: null }, weakGroup: null, collisions: 0, ratedLevels: 0 }, upTo(1));
  assert.equal(none.href, '#level-1');
  assert.match(none.text, /Not enough/);
  assert.equal(next({}, upTo(4)).href, '#level-4', 'the furthest level open');
  assert.equal(next(null, upTo(1)).href, '#level-1');
  const strong = next(withScores({}), upTo(12));
  assert.equal(strong.href, '#daily');
});

test('a report or bare scores give the same step, always one link TeleOp can open', () => {
  assert.deepEqual(next(withScores({ stability: 40 })), next({ smoothness: 88, stability: 40, strafe: 86, turn: 84, recovery: 91 }));
  const inputs = [withScores({ stability: 40 }), withScores({ turn: 10 }), withScores({}, { collisions: 1 }), {}, withScores({ strafe: 0 }), withScores({})];
  for (const i of inputs) {
    for (const u of [upTo(1), upTo(6), upTo(12), undefined]) {
      const r = next(i, u);
      assert.deepEqual(Object.keys(r).sort(), ['href', 'text']);
      assert.match(r.href, HREF);
      assert.ok(r.text.length > 20 && r.text.length < 220, r.text);
    }
  }
});
