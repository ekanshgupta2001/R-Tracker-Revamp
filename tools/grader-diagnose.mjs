#!/usr/bin/env node
// Dev-only. Runs the theory grader (js/grader.js, with the rubrics in js/curriculum/lessons.js)
// over labelled fixture files and prints, per sample: label, pass, hits/need, 4-gram copy
// overlap, rubric density, stopword ratio, sentence count, flags, negated evidence, and a
// marker where the grader disagrees with the label or with the sample's expect.hit/missed.
// Ends with a summary: correct samples passing, partial (and incorrect) samples failing,
// concept-level agreement with expect, and every correct sample that carries a flag.
//
//   node tools/grader-diagnose.mjs                                  # all four theory fixtures
//   node tools/grader-diagnose.mjs tests/fixtures/theory-paraphrases.json
//   node tools/grader-diagnose.mjs --section theory-bezier --id bez-c3 --only-bad --evidence
//
// Options: --section <id>   only that lesson section (repeatable)
//          --id <id>        only that sample id (repeatable; theory-samples.json rows are
//                           numbered #0, #1, … by position)
//          --only-bad       print only samples that disagree (the summary still counts all)
//          --evidence       also print every phrase / co-occurrence match and negation
// Never runs in the app; nothing is written.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = f => fs.readFileSync(path.resolve(ROOT, f), 'utf8');   // absolute paths pass through

const sandbox = { window: {}, console };
sandbox.window.window = sandbox.window;
vm.createContext(sandbox);
for (const f of ['js/curriculum/lessons.js', 'js/grader.js']) vm.runInContext(read(f), sandbox, { filename: f });
const win = sandbox.window;
const G = win.RTGrader;

const args = process.argv.slice(2);
const files = [], sections = [], ids = [];
let onlyBad = false, evidence = false;
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === '--section') sections.push(args[++i]);
  else if (a === '--id') ids.push(args[++i]);
  else if (a === '--only-bad') onlyBad = true;
  else if (a === '--evidence') evidence = true;
  else if (a === '-h' || a === '--help') { console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1, 19).join('\n').replace(/^\/\/ ?/gm, '')); process.exit(0); }
  else files.push(a);
}
if (!files.length) files.push('tests/fixtures/theory-samples.json', 'tests/fixtures/theory-paraphrases.json', 'tests/fixtures/theory-misconceptions.json', 'tests/fixtures/theory-heldout.json');

function phaseOf(sectionId) {
  for (const pid of Object.keys(win.PHASE_LESSONS)) if (win.PHASE_LESSONS[pid].some(s => s.id === sectionId)) return pid;
  return null;
}
const f2 = x => (typeof x === 'number' ? x.toFixed(2) : '  - ');

for (const file of files) {
  const samples = JSON.parse(read(file)).samples;
  const tot = { correct: 0, correctPass: 0, partial: 0, partialFail: 0, incorrect: 0, incorrectFail: 0, conceptAgree: 0, conceptTotal: 0 };
  const perSection = {};
  const flaggedCorrect = [];
  const bad = [];
  console.log(`\n== ${file} (${samples.length} samples)`);
  samples.forEach((s, idx) => {
    const id = s.id || '#' + idx;
    if (sections.length && !sections.includes(s.sectionId)) return;
    if (ids.length && !ids.includes(id)) return;
    const pid = phaseOf(s.sectionId);
    const r = win.gradeTheoryAnswer(pid, s.sectionId, '', s.answer, { explain: true });
    if (r.status !== 'graded') return;
    const ps = perSection[s.sectionId] || (perSection[s.sectionId] = { correct: 0, correctPass: 0, partial: 0, partialFail: 0 });
    const marks = [];
    if (s.label === 'correct') {
      tot.correct++; ps.correct++;
      if (r.passed) { tot.correctPass++; ps.correctPass++; } else marks.push('FAIL(correct)');
      if (r.flags.length) { flaggedCorrect.push(`${id} ${r.flags.join(',')}`); marks.push('FLAGGED'); }
    } else if (s.label === 'partial') {
      tot.partial++; ps.partial++;
      if (!r.passed) { tot.partialFail++; ps.partialFail++; } else marks.push('PASS(partial)');
    } else {
      tot.incorrect++;
      if (!r.passed) tot.incorrectFail++; else marks.push('PASS(incorrect)');
    }
    if (s.expect) {
      const hit = new Set(r.hits);
      for (const c of s.expect.hit) { tot.conceptTotal++; if (hit.has(c)) tot.conceptAgree++; else marks.push('miss:' + c); }
      for (const c of s.expect.missed) { tot.conceptTotal++; if (!hit.has(c)) tot.conceptAgree++; else marks.push('extra:' + c); }
    }
    if (r.misconceptions.length && s.label === 'correct') marks.push('DQ');
    if (marks.length) bad.push(id);
    if (onlyBad && !marks.length) return;
    const d = r.debug;
    const neg = (d.negation || []).map(n => `${n.concept || 'dq' + n.disqualifier}:"${n.text}"<${n.by}>`).join(' ');
    console.log(`${marks.length ? '!!' : '  '} ${id.padEnd(12)} ${s.sectionId.replace('theory-', '').padEnd(21)} ${s.label.padEnd(9)} ${r.passed ? 'PASS' : 'fail'} ${String(r.hits.length).padStart(1)}/${r.need} ` +
      `ovl ${f2(d.overlap)} dens ${f2(d.density)} stop ${f2(d.stopRatio)} sent ${d.sentences ?? '-'} ` +
      `hits=[${r.hits.join(',')}] flags=[${r.flags.join(',')}]${neg ? ' neg: ' + neg : ''}${marks.length ? '  <-- ' + marks.join(' ') : ''}`);
    if (r.misconceptions.length) console.log('      DQ: ' + r.misconceptions.join(' | ').slice(0, 120));
    if (evidence && d.evidence) {
      for (const e of d.evidence) {
        const ph = e.phrases.map(x => `'${x.phrase}'@${x.span[0]}`).join(' ');
        const co = e.cooccur.map(m => '{' + m.terms.map(x => `'${x.term}'@${x.span[0]}`).join('+') + '}').join(' ');
        console.log(`      ${e.id.padEnd(22)} ${ph}${co ? ' co: ' + co : ''}`);
      }
      (d.disqualifiers || []).forEach((list, i) => { if (list.length) console.log(`      dq${i}: ` + list.map(x => `'${x.phrase}'@${x.span[0]}`).join(' ')); });
    }
  });
  const pct = (a, b) => (b ? (100 * a / b).toFixed(1) + '%' : '-');
  console.log('-- summary');
  if (tot.correct) console.log(`correct passing:    ${tot.correctPass}/${tot.correct} (${pct(tot.correctPass, tot.correct)})`);
  if (tot.partial) console.log(`partial failing:    ${tot.partialFail}/${tot.partial} (${pct(tot.partialFail, tot.partial)})`);
  if (tot.incorrect) console.log(`incorrect failing:  ${tot.incorrectFail}/${tot.incorrect} (${pct(tot.incorrectFail, tot.incorrect)})`);
  if (tot.conceptTotal) console.log(`concept agreement:  ${tot.conceptAgree}/${tot.conceptTotal} (${pct(tot.conceptAgree, tot.conceptTotal)})`);
  for (const [sec, p] of Object.entries(perSection)) {
    console.log(`  ${sec.replace('theory-', '').padEnd(24)} correct ${p.correctPass}/${p.correct}` + (p.partial ? `  partial failing ${p.partialFail}/${p.partial}` : ''));
  }
  console.log(`flagged correct:    ${flaggedCorrect.length ? flaggedCorrect.join('; ') : 'none'}`);
  console.log(`disagreeing:        ${bad.length ? bad.join(' ') : 'none'}`);
}
