// ── R-Tracker v2 — Theory answer grader (rubric-based, deterministic) ────────
// Grades a written answer against the rubric attached to the lesson check in
// js/curriculum/lessons.js. No network, no model: one analysis pass over the answer
// (tokens, stems, sentences, clauses) → find each concept's accepted phrasings or
// co-occurring terms → pass when at least rubric.minConcepts concepts are present and
// no disqualifying misconception is stated.
//
// rubric-3 pipeline (in order):
//   1. too-short     fewer than minWords tokens (check.minWords, default 30) → score 0, fail
//   2. copied        ≥ 50% of the answer's 4-word shingles appear in question + lesson text
//                    + hints + labels + titles + phrases + co-occurrence terms → fail,
//                    score ≤ 30 (35–50% → 'copy-note', which does not fail)
//   3. keyword-dump  function-word ratio < 0.18, or no sentence at all and ratio < 0.25, or
//                    ≥ 80% of the answer's tokens are rubric evidence (rubricDensity) → as copied
//   4. disqualifiers a phrase that states the misconception → fail, score ≤ 40. A group
//                    marked negatable: true does not fire when a negator or 'if/unless/whether'
//                    sits up to 3 tokens before the phrase in the same clause.
//   5. concepts      a concept is present when one of its phrases occurs, or when one term
//                    from every group of one of its cooccur rules sits in one sentence within
//                    `window` tokens. negatable: true concepts drop evidence that a negator
//                    scopes over (see "Negation" below) and report 'negated:<id>'.
//   6. score         need = minConcepts; pass at hits ≥ need and no concept negated (an answer
//                    that states the opposite of a key idea fails like a misconception, ≤ 40).
//                    A pass scores 70..100, a fail 0..60 (60 × hits / need), then the caps.
//   Flags: 'too-short' | 'copied' | 'copy-note' | 'keyword-dump' | 'negated:<id>'.
//   Steps 2 and 3 run before concept scoring, so co-occurrence can never rescue a copied or
//   dumped answer.
//
// Word matching (phrase word w against answer token t), first rule that holds:
//   1. equal (a phrase word's apostrophe is optional: "doesn't" also matches "doesnt")
//   2. equal stems, when w is a base form (does not end in -ing/-ed/-ation/-ly):
//      'light' matches "lighting", 'lighting' does not match "light"
//   3. t starts with w, for w of 5+ letters ('oscillat', 'divid', 'overwrit')
//   4. wordMatch() — 1 edit at 5+ letters, 2 at 9+ — when both words share the first
//      letter, the edit is not one vowel swapped for another (stall/still), and neither
//      word contains a digit (200ms never matches 500ms). Words with digits match only
//      when equal. Single words under 5 letters need rule 1 or 2.
//   Multi-word phrases match consecutive tokens. There is no raw substring search, so
//   'ratio' never matches "duration".
//
// Negation (negatable concepts): sentences break at . ! ? and new lines; clauses also at
//   , ; : ( ) a standalone dash, and before but/so/because/since/although/though/however/
//   whereas/while/therefore/unless (not right after a negator: "not so stiff"). A negator
//   negates evidence when it is in the same clause, at most 4 tokens before it, with only
//   function words, intensifiers or light verbs between ("will not go past the target",
//   "does not depend on lighting"), or up to 8 tokens before it across a list of key ideas
//   joined by and/or/nor ("neither does the distance or the angle"); or when a denial follows
//   it in the same clause: a fixed form ("has nothing to do with", "is irrelevant", "makes no
//   difference", "isn't the cause") or a negator plus a denial verb ("doesn't matter", "never
//   change the result", "is not helpful", "won't help"), within 3 tokens or across such a
//   list. "not only", "not just", "no matter" and "no doubt" never negate, and a negation in
//   an if/unless/whether clause is only supposed. A phrase that itself contains a negator
//   stays live; a negator inside another piece of evidence is ignored; a co-occurrence match
//   is negated when any of its terms is.
//
// Rubric shape (on check):
//   rubric: {
//     minConcepts: 2,                          // concepts needed to pass (integer)
//     concepts: [ { id, title, label, hint, phrases: ['…'], negatable?,
//                   cooccur?: [ { window: 6, groups: [['…', '…'], ['…']] } ] } ],
//     disqualifiers: [ { phrases: ['…'], feedback, negatable? } ]   // optional
//   }
//   (threshold, a fraction, is read only when minConcepts is missing: need = ceil(threshold × n).)
//   graded: false  → reflection: stored for a mentor, never scored
//
// Return shape:
//   { status: 'graded' | 'reflection' | 'ungraded', grader, graderVersion, passed, score,
//     feedback, strengths[], misconceptions[], suggestion, hits[], missed[], flags[],
//     need, total, checklist: [{ id, hit, negated, via: 'phrase' | 'cooccur' | null }],
//     reasons: [{ flag, text }], debug? }   (debug only with { explain: true }; never stored)
//   or { error: true, message } for rejected input.
//
// Exposes: window.gradeTheoryAnswer(phaseId, sectionId, question, answer, opts), window.RTGrader

(function () {
  'use strict';

  var VERSION = 'rubric-3';
  var MAX_THEORY_LENGTH = 5000;
  var hasOwn = Object.prototype.hasOwnProperty;

  // ── Text normalization ────────────────────────────────────────────────────
  // Lower case, straight quotes, plain dashes, and 1,000 → 1000 (but "24, 24" stays two
  // numbers). The thousands rule runs before punctuation is stripped.
  function prenormalize(s) {
    return String(s || '')
      .toLowerCase()
      .replace(/[‘’ʼ]/g, "'")
      .replace(/[“”]/g, '"')
      .replace(/[–—]/g, '-')
      .replace(/×/g, 'x')
      .replace(/(\d),(?=\d{3}(?!\d))/g, '$1');
  }

  function normalize(s) {
    return prenormalize(s)
      .replace(/[^a-z0-9%.\/\-\s']/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  var EDGE_RE = /^[.'-]+|[.'-]+$/g;
  function tokens(s) {
    return normalize(s).split(' ').filter(Boolean).map(function (t) { return t.replace(EDGE_RE, ''); }).filter(Boolean);
  }

  function levenshtein(a, b) {
    if (a === b) return 0;
    var m = a.length, n = b.length;
    if (!m) return n;
    if (!n) return m;
    var prev = new Array(n + 1), cur = new Array(n + 1), i, j;
    for (j = 0; j <= n; j++) prev[j] = j;
    for (i = 1; i <= m; i++) {
      cur[0] = i;
      for (j = 1; j <= n; j++) {
        var cost = a.charCodeAt(i - 1) === b.charCodeAt(j - 1) ? 0 : 1;
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      }
      var tmp = prev; prev = cur; cur = tmp;
    }
    return prev[n];
  }

  // Word-level fuzzy equality: exact, or 1 edit for words ≥ 5 chars, 2 edits for words ≥ 9 chars.
  function wordMatch(a, b) {
    if (a === b) return true;
    var len = Math.min(a.length, b.length);
    if (len < 5) return false;
    var allowed = len >= 9 ? 2 : 1;
    if (Math.abs(a.length - b.length) > allowed) return false;
    return levenshtein(a, b) <= allowed;
  }

  // ── Stemming ──────────────────────────────────────────────────────────────
  // Conservative suffix stripping, only for plain words of 4+ letters: -ies/-ied → y, -ing,
  // -ed (undoubling stopp → stop, but not ll/ss/zz), -ation → -at and -ition → -it (so
  // oscillation, oscillate and oscillating meet at "oscillat"), -ly, -es after s/x/z/ch/sh,
  // -s (not -ss/-us/-is), then a final -e. Never -er, -est, -ment or -ness. A stem is never
  // shorter than 3 letters or without a vowel; when it would be, the word is kept whole.
  var IRREGULAR = { overshot: 'overshoot' };
  var VOWEL_RE = /[aeiouy]/;
  function validStem(s) { return s.length >= 3 && VOWEL_RE.test(s); }

  function stripVerb(base, word) {
    if (/([^aeiouylsz])\1$/.test(base) && validStem(base.slice(0, -1))) return base.slice(0, -1);
    if (validStem(base)) return base;
    if (VOWEL_RE.test(base) && validStem(base + 'e')) return base + 'e';   // us(ing) → use
    return word;
  }

  function stripSuffix(w) {
    var b;
    if (/ie[sd]$/.test(w)) { b = w.slice(0, -3) + 'y'; return validStem(b) ? b : w; }
    if (/ing$/.test(w)) return stripVerb(w.slice(0, -3), w);
    if (/eed$/.test(w)) return w;                                        // speed, need
    if (/ed$/.test(w)) return stripVerb(w.slice(0, -2), w);
    if (/[ai]tions$/.test(w)) { b = w.slice(0, -4); return validStem(b) ? b : w; }
    if (/[ai]tion$/.test(w)) { b = w.slice(0, -3); return validStem(b) ? b : w; }
    if (/ly$/.test(w)) { b = w.slice(0, -2); return validStem(b) ? b : w; }
    if (/(s|x|z|ch|sh)es$/.test(w)) {
      b = w.slice(0, -2);
      if (validStem(b)) return b;
      b = w.slice(0, -1);
      return validStem(b) ? b : w;
    }
    if (/s$/.test(w) && !/(ss|us|is)$/.test(w)) { b = w.slice(0, -1); return validStem(b) ? b : w; }
    return w;
  }

  function stem(w) {
    w = String(w || '');
    if (hasOwn.call(IRREGULAR, w)) return IRREGULAR[w];
    if (w.length < 4 || !/^[a-z]+$/.test(w)) return w;
    var s = stripSuffix(w);
    if (s.length > 3 && s.charAt(s.length - 1) === 'e' && validStem(s.slice(0, -1))) s = s.slice(0, -1);
    return s;
  }

  // A base form: a phrase word that may match other forms of itself through its stem. A word
  // is an inflected form only when the stemmer really removes the ending ('fly', 'thing' and
  // 'speed' are base forms; 'lighting' and 'slowly' are not).
  function isBaseForm(w) { return !(/(ing|ed|ation|ly)$/.test(w) && stem(w) !== w); }

  // ── Word lists ────────────────────────────────────────────────────────────
  var NEGATORS = [
    'not', 'no', 'never', 'without', 'nothing', 'neither', 'nor', 'none', 'cannot',
    "doesn't", "isn't", "can't", "won't", "don't", "didn't", "aren't", "wasn't", "weren't",
    "hasn't", "haven't", "shouldn't", "wouldn't", "couldn't",
    'doesnt', 'isnt', 'cant', 'wont', 'dont', 'didnt', 'arent', 'wasnt', 'werent',
    'hasnt', 'havent', 'shouldnt', 'wouldnt', 'couldnt'
  ];
  // "not only …", "no matter …": the negator does not deny what follows (nor does any negator
  // followed by "only" or "just": "doesn't just slow it down").
  var NOT_NEGATING = { not: { only: true, just: true }, no: { matter: true, doubt: true } };
  // A negated misconception is also not stated when it is only supposed ("if it's a logic bug").
  var HYPOTHETICAL = ['if', 'unless', 'whether'];
  // Denials that follow the evidence ("the battery has nothing to do with it").
  var POSTPOSED = [
    'has nothing to do with', 'have nothing to do with', 'had nothing to do with', 'nothing to do with',
    "doesn't matter", 'does not matter', "don't matter", 'do not matter', "didn't matter", 'did not matter',
    "won't matter", 'will not matter', "wouldn't matter", 'would not matter',
    'is irrelevant', 'are irrelevant', 'was irrelevant', 'irrelevant',
    'makes no difference', 'make no difference', 'made no difference',
    'has no effect', 'have no effect', 'had no effect',
    "isn't the cause", 'is not the cause', "isn't the problem", 'is not the problem', "isn't the reason", 'is not the reason',
    "wasn't the cause", 'was not the cause', "wasn't the problem", 'was not the problem',
    "won't help", 'will not help', "wouldn't help", 'would not help', "doesn't help", 'does not help',
    "won't fix", 'will not fix', "wouldn't fix", 'would not fix', "doesn't fix", 'does not fix'
  ];
  // After a negator, a denial verb denies the evidence before it ("battery and friction never
  // change the result", "telemetry is not helpful", "integral should not be touched").
  var DENIALS = ['matter', 'affect', 'help', 'helpful', 'useful', 'important', 'fix', 'cause', 'apply',
    'change the result', 'change anything', 'change where', 'change how far', 'make a difference', 'make any difference',
    'used', 'added', 'needed', 'touched'];
  // Words that may sit between a negator and what it negates ("not really the battery").
  var INTENSIFIERS = ['really', 'actually', 'even', 'quite', 'necessarily', 'exactly', 'always', 'ever', 'almost',
    'totally', 'completely', 'entirely', 'truly', 'simply', 'much', 'too', 'at', 'all', 'any', 'anything', 'something'];
  // Light verbs keep the scope too ("will not go past the target", "does not depend on lighting").
  var LIGHT_VERBS = ['go', 'goes', 'going', 'went', 'gone', 'get', 'gets', 'getting', 'got', 'be', 'being', 'been',
    'do', 'does', 'did', 'have', 'has', 'had', 'make', 'makes', 'made', 'depend', 'depends', 'depending', 'on', 'just'];
  // A negation carries across a list of key ideas joined by these ("neither the distance or the angle").
  var COORDINATORS = ['and', 'or', 'nor'];
  var CLAUSE_WORDS = ['but', 'so', 'because', 'since', 'although', 'though', 'however', 'whereas', 'while', 'therefore', 'unless'];

  // English function words. A real explanation is roughly 30–50% function words; a list of
  // pasted key phrases is well under 20%.
  var STOPWORDS = [
    'a', 'an', 'the',
    'of', 'in', 'on', 'at', 'to', 'for', 'from', 'by', 'with', 'as', 'into', 'onto', 'over', 'under', 'about',
    'between', 'through', 'after', 'before', 'during', 'against', 'up', 'down', 'out', 'off', 'past',
    'i', 'me', 'my', 'we', 'us', 'our', 'you', 'your', 'he', 'him', 'his', 'she', 'her', 'it', 'its',
    'they', 'them', 'their', 'this', 'that', 'these', 'those', "it's", "that's",
    'is', 'are', 'was', 'were', 'be', 'been', 'being', 'am', 'do', 'does', 'did', 'done', 'has', 'have', 'had',
    'can', 'will', 'would', 'should', 'could', 'may', 'might', 'must', 'shall',
    'and', 'or', 'but', 'nor', 'so', 'because', 'if', 'while', 'until', 'when', 'then', 'than', 'though',
    'like', 'also', 'only', 'just', 'very', 'more', 'most', 'each', 'every', 'all', 'some', 'any',
    'there', 'here', 'what', 'which', 'who', 'how', 'why', 'where', 'not', 'no'
  ];
  // rubricDensity() at or above this is a pasted phrase list (correct fixtures stay ≤ 0.60;
  // a dump of the rubric's own phrases: 1.00).
  var DENSITY_DUMP = 0.80;

  function setOf(list) { var o = {}; list.forEach(function (w) { o[w] = true; }); return o; }
  var STOP_SET = setOf(STOPWORDS);
  var NEG_SET = setOf(NEGATORS);
  var HYPO_SET = setOf(HYPOTHETICAL);
  var INTENS_SET = setOf(INTENSIFIERS);
  var LIGHT_SET = setOf(LIGHT_VERBS);
  var COORD_SET = setOf(COORDINATORS);
  var CLAUSE_SET = setOf(CLAUSE_WORDS);

  function stripHtml(html) {
    return String(html || '')
      .replace(/<[^>]*>/g, ' ')
      .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
      .replace(/&amp;/g, '&');
  }

  // ── One analysis pass ─────────────────────────────────────────────────────
  // tokens (identical to tokens()), stems, and for each token its sentence and clause id.
  // Raw runs of [a-z0-9%./'-] in the prenormalized text are exactly the tokens normalize()
  // leaves; the gaps between them carry the punctuation that marks the breaks.
  function analyze(text) {
    var pre = prenormalize(text);
    var re = /[a-z0-9%.\/'\-]+/g;
    var toks = [], stems = [], sent = [], clause = [];
    var s = 0, c = 0, last = 0, m, newSent = false, newClause = false;
    while ((m = re.exec(pre)) !== null) {
      var gap = pre.slice(last, m.index);
      last = m.index + m[0].length;
      if (/[!?\n\r]/.test(gap)) newSent = true;
      else if (/[,;:()\[\]{}]/.test(gap)) newClause = true;
      var t = m[0].replace(EDGE_RE, '');
      if (!t) {                                             // "..." or a standalone dash
        if (m[0].indexOf('.') !== -1) newSent = true;
        else newClause = true;
        continue;
      }
      if (CLAUSE_SET[t] && !(toks.length && NEG_SET[toks[toks.length - 1]])) newClause = true;   // but not "not so stiff"
      if (toks.length) {
        if (newSent) { s++; c++; }
        else if (newClause) c++;
      }
      newSent = false; newClause = false;
      toks.push(t);
      stems.push(stem(t));
      sent.push(s);
      clause.push(c);
      if (/\.$/.test(m[0])) newSent = true;                // "end." closes the sentence
    }
    return { tokens: toks, stems: stems, sent: sent, clause: clause };
  }

  // ── Phrase matching ───────────────────────────────────────────────────────
  var phraseCache = {};
  function compilePhrase(phrase) {
    var key = String(phrase || '');
    if (hasOwn.call(phraseCache, key)) return phraseCache[key];
    var words = tokens(key).map(function (w) {
      return { w: w, bare: w.indexOf("'") !== -1 ? w.replace(/'/g, '') : null, stem: stem(w),
               base: isBaseForm(w), digit: /\d/.test(w), neg: !!NEG_SET[w] };
    });
    phraseCache[key] = words;
    return words;
  }

  function vowelSwap(a, b) {
    if (a.length !== b.length) return false;
    var diff = -1;
    for (var i = 0; i < a.length; i++) {
      if (a.charAt(i) !== b.charAt(i)) { if (diff !== -1) return false; diff = i; }
    }
    return diff !== -1 && /[aeiou]/.test(a.charAt(diff)) && /[aeiou]/.test(b.charAt(diff));
  }

  // Does compiled phrase word p match the answer token at index k?
  function wordAt(p, A, k) {
    var t = A.tokens[k];
    if (t === p.w || (p.bare !== null && t === p.bare)) return true;
    if (p.digit || /\d/.test(t)) return false;
    if (p.base && p.stem === A.stems[k] && t.length >= 3) return true;
    if (p.w.length >= 5 && t.lastIndexOf(p.w, 0) === 0) return true;
    return t.charAt(0) === p.w.charAt(0) && !vowelSwap(p.w, t) && wordMatch(p.w, t);
  }

  // Every place the phrase occurs: [start, end) token spans.
  function findPhrase(phrase, A) {
    var pw = compilePhrase(phrase);
    var out = [];
    if (!pw.length) return out;
    var n = A.tokens.length;
    for (var i = 0; i + pw.length <= n; i++) {
      var ok = true;
      for (var j = 0; j < pw.length; j++) {
        if (!wordAt(pw[j], A, i + j)) { ok = false; break; }
      }
      if (ok) out.push([i, i + pw.length]);
    }
    return out;
  }

  function phraseHasNegator(phrase) {
    return compilePhrase(phrase).some(function (p) { return p.neg; });
  }

  // Back-compatible helpers (rubric-2 signatures).
  function phraseMatches(phrase, normAnswer, answerTokens) {
    return findPhrase(phrase, analyze(normAnswer)).length > 0;
  }
  function phraseSpans(phrase, normAnswer) {
    return findPhrase(phrase, analyze(normAnswer));
  }

  // ── Co-occurrence ─────────────────────────────────────────────────────────
  // rule = { window, groups: [[term, …], …] }: one term from every group, in one sentence,
  // not overlapping, first to last token at most `window` apart. Returns every match as an
  // array of term spans [{ span, term }] (bounded).
  var MAX_COOCCUR_MATCHES = 200;
  function cooccurMatches(rule, A) {
    var groups = (rule && rule.groups) || [];
    var win = typeof rule.window === 'number' ? rule.window : 6;
    if (!groups.length) return [];
    var hitsByGroup = groups.map(function (terms) {
      var list = [];
      (terms || []).forEach(function (term) {
        findPhrase(term, A).forEach(function (sp) { list.push({ span: sp, term: term }); });
      });
      return list;
    });
    if (hitsByGroup.some(function (l) { return !l.length; })) return [];
    var out = [];
    var pick = [];
    function overlaps(sp) {
      for (var i = 0; i < pick.length; i++) if (sp[0] < pick[i].span[1] && pick[i].span[0] < sp[1]) return true;
      return false;
    }
    function walk(g, lo, hi, sentId) {
      if (out.length >= MAX_COOCCUR_MATCHES) return;
      if (g === hitsByGroup.length) { out.push(pick.slice()); return; }
      var list = hitsByGroup[g];
      for (var i = 0; i < list.length; i++) {
        var h = list[i], sp = h.span;
        var sid = A.sent[sp[0]];
        if (A.sent[sp[1] - 1] !== sid) continue;
        if (sentId !== null && sid !== sentId) continue;
        var nlo = lo === null ? sp[0] : Math.min(lo, sp[0]);
        var nhi = hi === null ? sp[1] - 1 : Math.max(hi, sp[1] - 1);
        if (nhi - nlo > win) continue;
        if (overlaps(sp)) continue;
        pick.push(h);
        walk(g + 1, nlo, nhi, sid);
        pick.pop();
      }
    }
    walk(0, null, null, null);
    return out;
  }

  // ── Negation ──────────────────────────────────────────────────────────────
  // Where the fixed postposed denials and the denial verbs start in this answer.
  function postposedSpans(A) {
    var fixed = {}, denial = {};
    POSTPOSED.forEach(function (p) { findPhrase(p, A).forEach(function (sp) { if (!fixed[sp[0]]) fixed[sp[0]] = sp; }); });
    DENIALS.forEach(function (p) { findPhrase(p, A).forEach(function (sp) { if (!denial[sp[0]]) denial[sp[0]] = sp; }); });
    return { fixed: fixed, denial: denial };
  }
  function canSkip(t) { return !!(STOP_SET[t] || INTENS_SET[t] || LIGHT_SET[t]); }
  // A denial that is only supposed ("if the cable isn't the problem, …") is not stated.
  function hypotheticalBefore(A, k) {
    for (var j = k - 1; j >= 0 && A.clause[j] === A.clause[k]; j--) if (HYPO_SET[A.tokens[j]]) return true;
    return false;
  }

  // Is token pos inside another piece of evidence? Spans that overlap `own` are part of the
  // same statement ("doesn't pass through the control point"), not another piece.
  function inside(pos, spans, own) {
    for (var i = 0; i < spans.length; i++) {
      var sp = spans[i];
      if (own && sp[0] < own[1] && own[0] < sp[1]) continue;
      if (pos >= sp[0] && pos < sp[1]) return true;
    }
    return false;
  }

  function isNegatorAt(A, k) {
    var t = A.tokens[k];
    if (!NEG_SET[t]) return false;
    var nxt = A.tokens[k + 1];
    if (nxt === 'only' || nxt === 'just') return false;        // "doesn't just slow it down, it also …"
    return !(NOT_NEGATING[t] && nxt && NOT_NEGATING[t][nxt]);
  }

  // Concept evidence is negated by a negator before it in the same clause: at most 4 tokens
  // back with only function words, intensifiers or light verbs between, or up to 8 back across
  // a list of key ideas joined by and/or/nor ("neither does the distance or the angle"); or by a
  // denial after it (postposedNegation). A negator inside another piece of evidence is
  // ignored, and a negation inside an if/unless/whether clause is only supposed.
  // Returns { by, at, kind } or null.
  function negationOf(span, A, evidence, post) {
    var s = span[0], cl = A.clause[s], sawCoord = false;
    for (var k = s - 1; k >= 0 && s - k <= 8; k--) {
      if (A.clause[k] !== cl) break;
      if (isNegatorAt(A, k) && !inside(k, evidence, span)) {
        if (s - k > 4 && !sawCoord) break;
        if (hypotheticalBefore(A, k)) return null;
        return { by: A.tokens[k], at: k, kind: 'before' };
      }
      var t = A.tokens[k];
      if (COORD_SET[t]) { sawCoord = true; continue; }
      if (canSkip(t)) continue;
      if (sawCoord && inside(k, evidence, span)) continue;
      break;
    }
    return postposedNegation(span, A, evidence, post);
  }

  // A denial after the evidence, in the same clause: a fixed form ("has nothing to do with", "is
  // irrelevant", "makes no difference") or a negator followed by a denial verb ("doesn't
  // matter", "never change the result", "is not helpful"), starting within 3 tokens of it, or
  // further away across a list of key ideas ("battery and friction never change the result").
  function postposedNegation(span, A, evidence, post) {
    var e = span[1], cl = A.clause[e - 1], n = A.tokens.length, sawCoord = false;
    for (var k = e; k < n && k - e <= 6; k++) {
      if (A.clause[k] !== cl) break;
      if (!inside(k, evidence, span)) {
        var fx = post.fixed[k];
        if (fx) return hypotheticalBefore(A, k) ? null : { by: A.tokens.slice(fx[0], fx[1]).join(' '), at: k, kind: 'after' };
        if (isNegatorAt(A, k)) {
          for (var j = k + 1; j < n && j - k <= 3 && A.clause[j] === cl; j++) {
            var dn = post.denial[j];
            if (dn) return hypotheticalBefore(A, k) ? null : { by: A.tokens.slice(k, dn[1]).join(' '), at: k, kind: 'after' };
            if (!canSkip(A.tokens[j])) break;
          }
        }
      }
      var t = A.tokens[k];
      if (COORD_SET[t]) { sawCoord = true; continue; }
      if (canSkip(t)) continue;
      if (sawCoord && inside(k, evidence, span)) continue;
      if (k - e < 3) continue;                     // up to three words of any kind ("the battery level is irrelevant")
      break;
    }
    return null;
  }

  // Disqualifier phrases: a negator or 'if/unless/whether' ≤ 3 tokens before in the same
  // clause (any words between), or a postposed denial.
  function disqualifierNeutralised(span, A, evidence, post) {
    var s = span[0], cl = A.clause[s];
    for (var k = s - 1; k >= 0 && s - k <= 3; k--) {
      if (A.clause[k] !== cl) break;
      if ((isNegatorAt(A, k) || HYPO_SET[A.tokens[k]]) && !inside(k, evidence, span)) {
        return { by: A.tokens[k], at: k, kind: 'before' };
      }
    }
    return postposedNegation(span, A, evidence, post);
  }

  // ── Evidence for a whole rubric ───────────────────────────────────────────
  function collectEvidence(rubric, A) {
    var concepts = (rubric && rubric.concepts) || [];
    var disq = (rubric && rubric.disqualifiers) || [];
    var all = [];                                   // every evidence span, for "inside another span"
    var perConcept = concepts.map(function (c) {
      var phrases = [];
      (c.phrases || []).forEach(function (p) {
        findPhrase(p, A).forEach(function (sp) { phrases.push({ text: p, span: sp, selfNeg: phraseHasNegator(p) }); all.push(sp); });
      });
      var co = [];
      (c.cooccur || []).forEach(function (rule, ri) {
        cooccurMatches(rule, A).forEach(function (m) {
          co.push({ rule: ri, terms: m });
          m.forEach(function (h) { all.push(h.span); });
        });
      });
      return { phrases: phrases, cooccur: co };
    });
    var perDisq = disq.map(function (d) {
      var phrases = [];
      (d.phrases || []).forEach(function (p) {
        findPhrase(p, A).forEach(function (sp) { phrases.push({ text: p, span: sp, selfNeg: phraseHasNegator(p) }); });
      });
      return { phrases: phrases };
    });
    return { concepts: perConcept, disqualifiers: perDisq, spans: all };
  }

  // Fraction of the answer's tokens covered by rubric evidence: the spans of every concept and
  // disqualifier phrase that occurs, plus the term tokens (not the gaps) of every
  // co-occurrence match. Real explanations sit well under half; the rubric's phrase lists
  // pasted back sit near 1.
  function densityOf(ev, A) {
    var n = A.tokens.length;
    if (!n) return 0;
    var covered = {}, count = 0;
    function mark(sp) { for (var k = sp[0]; k < sp[1] && k < n; k++) if (!covered[k]) { covered[k] = true; count++; } }
    ev.concepts.forEach(function (c) {
      c.phrases.forEach(function (h) { mark(h.span); });
      c.cooccur.forEach(function (m) { m.terms.forEach(function (h) { mark(h.span); }); });
    });
    ev.disqualifiers.forEach(function (d) { d.phrases.forEach(function (h) { mark(h.span); }); });
    return count / n;
  }

  function rubricDensity(answer, rubric) {
    var A = analyze(answer);
    return densityOf(collectEvidence(rubric, A), A);
  }

  // ── Text statistics (copy / keyword-dump detection) ───────────────────────
  function shingleSet(toks, n) {
    var set = {};
    for (var i = 0; i + n <= toks.length; i++) set[toks.slice(i, i + n).join(' ')] = true;
    return set;
  }

  // Fraction of the subject's distinct n-word shingles that also occur in the reference.
  // Both arguments are token arrays (or strings, which are tokenized first).
  function coverage(subjectTokens, refTokens, n) {
    n = n || 4;
    var subj = typeof subjectTokens === 'string' ? tokens(subjectTokens) : (subjectTokens || []);
    var ref = typeof refTokens === 'string' ? tokens(refTokens) : (refTokens || []);
    var s = shingleSet(subj, n), r = shingleSet(ref, n);
    var total = 0, hit = 0;
    for (var k in s) {
      if (!hasOwn.call(s, k)) continue;
      total++;
      if (hasOwn.call(r, k)) hit++;
    }
    return total ? hit / total : 0;
  }

  function stopwordRatioOf(t) {
    if (!t.length) return 0;
    var n = 0;
    for (var i = 0; i < t.length; i++) if (STOP_SET[t[i]]) n++;
    return n / t.length;
  }
  function stopwordRatio(text) { return stopwordRatioOf(tokens(text)); }

  // Sentence-ish breaks: . ! ? ; : followed by whitespace or the end, plus line breaks that
  // separate two non-empty lines.
  function sentenceCount(text) {
    var s = String(text || '');
    var m = s.match(/[.!?;:](?=\s|$)/g);
    var n = m ? m.length : 0;
    var lines = s.split(/\r?\n/).filter(function (l) { return l.trim().length > 0; });
    if (lines.length > 1) n += lines.length - 1;
    return n;
  }

  // Everything a student can see and paste: question, lesson, and every rubric string.
  function copyReference(rubric, meta) {
    var parts = [meta.question || '', stripHtml(meta.learn || '')];
    ((rubric && rubric.concepts) || []).forEach(function (c) {
      parts.push(c.hint || '', c.label || '', c.title || '', (c.phrases || []).join(' '));
      (c.cooccur || []).forEach(function (rule) {
        (rule.groups || []).forEach(function (g) { parts.push((g || []).join(' ')); });
      });
    });
    ((rubric && rubric.disqualifiers) || []).forEach(function (d) { parts.push((d.phrases || []).join(' ')); });
    return parts.join(' ');
  }

  // ── Plain-English reasons for flags ───────────────────────────────────────
  // ctx (all optional): words, minWords, overlap, density, stopRatio, sentences, rubric.
  // Built at grading time with the measured numbers, and again from a stored flag list
  // (without them) when a saved answer is shown after a reload.
  function share(f) {
    if (f >= 0.9) return 'Almost all';
    if (f >= 0.7) return 'Most';
    if (f >= 0.55) return 'More than half';
    if (f >= 0.45) return 'About half';
    if (f >= 0.3) return 'About a third';
    return 'Some';
  }
  function conceptTitle(rubric, id) {
    var cs = (rubric && rubric.concepts) || [];
    for (var i = 0; i < cs.length; i++) if (cs[i].id === id) return cs[i].title || cs[i].label || id;
    return null;
  }
  function flagReason(flag, ctx) {
    ctx = ctx || {};
    flag = String(flag || '');
    var minWords = ctx.minWords || 30;
    if (flag === 'too-short') {
      return typeof ctx.words === 'number'
        ? 'Your answer has ' + ctx.words + ' word' + (ctx.words === 1 ? '' : 's') + '; this question needs at least ' + minWords + '. Explain each idea in full sentences.'
        : 'This question needs at least ' + minWords + ' words. Explain each idea in full sentences.';
    }
    if (flag === 'copied') {
      return (typeof ctx.overlap === 'number' ? share(ctx.overlap) + ' of your answer matches' : 'Your answer matches') +
        ' the lesson, the question or the hints word for word. Explain it in your own words.';
    }
    if (flag === 'copy-note') {
      return (typeof ctx.overlap === 'number' ? share(ctx.overlap) : 'Part') +
        ' of your answer matches the lesson, the question or the hints word for word. It still counts, but next time say it in your own words.';
    }
    if (flag === 'keyword-dump') {
      if (typeof ctx.density === 'number' && ctx.density >= DENSITY_DUMP) {
        return 'About ' + Math.round(ctx.density * 10) + ' in 10 of your words are key phrases from this question, with little to join them up. Write full sentences that explain how the ideas connect.';
      }
      if (typeof ctx.stopRatio === 'number' && ctx.stopRatio < 0.18) {
        return 'Your answer reads like a list of keywords: only about ' + Math.max(0, Math.round(ctx.stopRatio * 10)) + ' in 10 of its words are linking words such as “the”, “because” or “so” (an explanation usually has 3 or more). Write full sentences that explain why.';
      }
      if (ctx.sentences === 0) return 'Your answer has no full sentences. Write it out as sentences that explain why.';
      return 'Your answer reads like a list of keywords. Write full sentences that explain why.';
    }
    if (flag.indexOf('negated:') === 0) {
      var title = conceptTitle(ctx.rubric, flag.slice(8));
      return 'You wrote the opposite of ' + (title ? '“' + title + '”' : 'one of the key ideas') + '. Re-read that part of the lesson and check what you wrote.';
    }
    return '';
  }

  // ── Rubric lookup ─────────────────────────────────────────────────────────
  // Lazy: grader.js loads before lessons.js, so PHASE_LESSONS is read at grading time.
  function findSection(phaseId, sectionId) {
    var lessons = window.PHASE_LESSONS && window.PHASE_LESSONS[phaseId];
    if (!lessons) return null;
    for (var i = 0; i < lessons.length; i++) if (lessons[i].id === sectionId) return lessons[i];
    return null;
  }

  function needOf(rubric) {
    var n = ((rubric && rubric.concepts) || []).length || 1;
    var need = Number.isInteger(rubric && rubric.minConcepts)
      ? rubric.minConcepts
      : Math.ceil((typeof (rubric && rubric.threshold) === 'number' ? rubric.threshold : 0.7) * n - 1e-9);
    return Math.max(1, Math.min(n, need));
  }

  function spanText(A, sp) { return A.tokens.slice(sp[0], sp[1]).join(' '); }

  // ── Grading ───────────────────────────────────────────────────────────────
  function gradeWithRubric(answer, rubric, meta, opts) {
    meta = meta || {};
    opts = opts || {};
    rubric = rubric || {};
    answer = typeof answer === 'string' ? answer : '';
    var A = analyze(answer);
    var answerTokens = A.tokens;
    var concepts = rubric.concepts || [];
    var total = concepts.length;
    var need = needOf(rubric);
    var labelOf = function (c) { return c.label || c.id; };
    var flags = [];
    var minWords = meta.minWords || rubric.minWords || 30;
    var ctx = { words: answerTokens.length, minWords: minWords, rubric: rubric };

    function finish(r, extra) {
      r.need = need;
      r.total = total;
      r.reasons = r.flags.map(function (f) { return { flag: f, text: flagReason(f, ctx) }; });
      if (opts.explain) r.debug = extra || {};
      return r;
    }

    // 1. Too short
    if (answerTokens.length < minWords) {
      return finish({
        status: 'graded', grader: 'rubric', graderVersion: VERSION, passed: false, score: 0,
        feedback: 'Write at least ' + minWords + ' words — explain it in full sentences.',
        strengths: [], misconceptions: [], suggestion: '',
        hits: [], missed: concepts.map(function (c) { return c.id; }), flags: ['too-short'],
        checklist: concepts.map(function (c) { return { id: c.id, hit: false, negated: false, via: null }; })
      }, { words: answerTokens.length, minWords: minWords });
    }

    // 2. Copied from the question, the lesson, the hints, the labels or the rubric itself
    var c4 = coverage(answerTokens, tokens(copyReference(rubric, meta)), 4);
    var copied = c4 >= 0.50;
    if (copied) flags.push('copied');
    else if (c4 >= 0.35) flags.push('copy-note');

    // 3. Keyword dump
    var ev = collectEvidence(rubric, A);
    var ratio0 = stopwordRatioOf(answerTokens);
    var sentences = sentenceCount(answer);
    var density = densityOf(ev, A);
    var dump = ratio0 < 0.18 || (sentences === 0 && ratio0 < 0.25) || density >= DENSITY_DUMP;
    if (dump) flags.push('keyword-dump');
    ctx.overlap = c4; ctx.density = density; ctx.stopRatio = ratio0; ctx.sentences = sentences;

    var post = postposedSpans(A);
    var decisions = [];

    // 4. Disqualifiers
    var misconceptions = [];
    (rubric.disqualifiers || []).forEach(function (d, di) {
      var fired = ev.disqualifiers[di].phrases.some(function (h) {
        if (h.selfNeg || !d.negatable) return true;
        var neg = disqualifierNeutralised(h.span, A, ev.spans, post);
        if (neg) decisions.push({ disqualifier: di, phrase: h.text, span: h.span, text: spanText(A, h.span), by: neg.by, kind: neg.kind });
        return !neg;
      });
      if (fired) misconceptions.push(d.feedback || 'This contains a common misconception.');
    });

    // 5. Concepts
    var hits = [], missed = [], checklist = [];
    concepts.forEach(function (c, ci) {
      var e = ev.concepts[ci];
      var via = null, negated = false;
      var livePhrase = e.phrases.some(function (h) {
        if (h.selfNeg || !c.negatable) return true;
        var neg = negationOf(h.span, A, ev.spans, post);
        if (neg) decisions.push({ concept: c.id, phrase: h.text, span: h.span, text: spanText(A, h.span), by: neg.by, kind: neg.kind });
        return !neg;
      });
      if (livePhrase) via = 'phrase';
      else {
        var liveCo = e.cooccur.some(function (m) {
          if (!c.negatable) return true;
          return m.terms.every(function (h) {
            if (phraseHasNegator(h.term)) return true;
            var neg = negationOf(h.span, A, ev.spans, post);
            if (neg) decisions.push({ concept: c.id, term: h.term, span: h.span, text: spanText(A, h.span), by: neg.by, kind: neg.kind });
            return !neg;
          });
        });
        if (liveCo) via = 'cooccur';
      }
      if (!via && c.negatable && (e.phrases.length || e.cooccur.length)) {
        negated = true;
        flags.push('negated:' + c.id);
      }
      (via ? hits : missed).push(c);
      checklist.push({ id: c.id, hit: !!via, negated: negated, via: via });
    });

    // 6. Score and pass mark. An answer that states the opposite of a key idea cannot pass,
    // however many other ideas it names: it is capped like a misconception.
    var disqualified = misconceptions.length > 0;
    var contradicts = checklist.filter(function (c) { return c.negated; });
    var h = hits.length;
    var passed = !disqualified && !contradicts.length && !copied && !dump && h >= need;
    var score = passed
      ? (total === need ? 100 : Math.round(70 + 30 * (h - need) / (total - need)))
      : Math.round(60 * h / need);
    if (disqualified || contradicts.length) score = Math.min(score, 40);
    if (copied || dump) score = Math.min(score, 30);

    var feedback;
    if (copied) {
      feedback = 'This reads like the lesson, the question or the hints pasted back — explain it in your own words.';
    } else if (dump) {
      feedback = 'This looks like a list of keywords — write full sentences.';
    } else if (disqualified) {
      feedback = 'Not quite. ' + misconceptions[0];
    } else if (contradicts.length) {
      feedback = 'Not quite. You wrote the opposite of ' + contradicts.map(function (x) {
        var c = concepts.filter(function (k) { return k.id === x.id; })[0];
        return '‘' + labelOf(c) + '’';
      }).join(' and ') + ' — re-read the lesson and check that part of your answer.';
    } else if (passed) {
      feedback = 'Good — you explained ' + h + ' of the ' + total + ' key ideas: ' + hits.map(labelOf).join(', ') + '.';
      if (missed.length) feedback += ' You could also mention: ' + missed.map(labelOf).join(', ') + '.';
    } else {
      feedback = 'Not there yet — you explained ' + h + ' of the ' + total + ' key ideas and this question needs ' + need + '. Still missing: ' +
        missed.map(function (c) { return labelOf(c) + (c.hint ? ' — ' + c.hint : ''); }).join('; ') + '.';
    }

    var debug = null;
    if (opts.explain) {
      debug = {
        words: answerTokens.length, overlap: c4, density: density, stopRatio: ratio0, sentences: sentences,
        evidence: concepts.map(function (c, ci) {
          var e = ev.concepts[ci];
          return {
            id: c.id,
            phrases: e.phrases.map(function (x) { return { phrase: x.text, span: x.span, text: spanText(A, x.span) }; }),
            cooccur: e.cooccur.map(function (m) { return { rule: m.rule, terms: m.terms.map(function (x) { return { term: x.term, span: x.span, text: spanText(A, x.span) }; }) }; })
          };
        }),
        disqualifiers: (rubric.disqualifiers || []).map(function (d, di) {
          return ev.disqualifiers[di].phrases.map(function (x) { return { phrase: x.text, span: x.span, text: spanText(A, x.span) }; });
        }),
        negation: decisions
      };
    }

    return finish({
      status: 'graded',
      grader: 'rubric',
      graderVersion: VERSION,
      passed: passed,
      score: score,
      feedback: feedback,
      strengths: hits.map(labelOf),
      misconceptions: misconceptions,
      suggestion: missed.length && missed[0].hint && !copied && !dump ? missed[0].hint : '',
      hits: hits.map(function (c) { return c.id; }),
      missed: missed.map(function (c) { return c.id; }),
      flags: flags,
      checklist: checklist
    }, debug);
  }

  function grade(phaseId, sectionId, question, answer, opts) {
    if (typeof answer !== 'string') answer = '';
    if (answer.length > MAX_THEORY_LENGTH) {
      return { error: true, message: 'Answer is too long. Please keep it under ' + MAX_THEORY_LENGTH.toLocaleString() + ' characters.' };
    }
    var sec = findSection(phaseId, sectionId);
    var check = sec && sec.check;
    if (check && check.graded === false) {
      return {
        status: 'reflection', grader: null, graderVersion: null, passed: null, score: null,
        feedback: 'This is a reflection question — there is no single right answer. Your answer is kept in your progress file for your mentor to read.',
        strengths: [], misconceptions: [], suggestion: '', hits: [], missed: [], flags: [], reasons: []
      };
    }
    if (!check || !check.rubric) {
      return {
        status: 'ungraded', grader: null, graderVersion: null, passed: null, score: null,
        feedback: 'This question has no rubric yet. Your answer is saved in your progress file so a mentor can read it.',
        strengths: [], misconceptions: [], suggestion: '', hits: [], missed: [], flags: [], reasons: []
      };
    }
    var meta = { question: question || check.question || '', learn: sec.learn || '', minWords: check.minWords };
    // Copy detection always compares against the lesson's own question text as well.
    if (question && check.question && question !== check.question) meta.question = question + ' ' + check.question;
    return gradeWithRubric(answer, check.rubric, meta, opts);
  }

  window.gradeTheoryAnswer = grade;
  window.RTGrader = {
    VERSION: VERSION, normalize: normalize, tokens: tokens, analyze: analyze, stem: stem,
    levenshtein: levenshtein, wordMatch: wordMatch,
    findPhrase: findPhrase, phraseMatches: phraseMatches, phraseSpans: phraseSpans, cooccurMatches: cooccurMatches,
    gradeWithRubric: gradeWithRubric, grade: grade, needOf: needOf, flagReason: flagReason,
    coverage: coverage, stopwordRatio: stopwordRatio, sentenceCount: sentenceCount, stripHtml: stripHtml,
    rubricDensity: rubricDensity, copyReference: copyReference, DENSITY_DUMP: DENSITY_DUMP,
    NEGATORS: NEGATORS, STOPWORDS: STOPWORDS, POSTPOSED: POSTPOSED
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = window.RTGrader;
})();
