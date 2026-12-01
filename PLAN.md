# R-Tracker plan

## v2.1

Four workstreams, in order, one branch each, merged into the `v2.1` integration branch after review.
The rules in `.claude/CLAUDE.md` apply throughout (hard constraints, gates 1–5, token-only colours,
tests alongside code).

Decisions (Ekansh, 2026-11-29):

| Question | Answer |
|---|---|
| Pass mark for 3-concept theory questions | 2 of 3 (`theory-noise` stays 3 of 3; 4-concept questions stay 3 of 4) |
| Real answers that got a wrong flag | None available; the grader is tuned on synthetic fixtures only |
| HIVE / FLOWER 3D geometry | Simple opaque shapes from the dimensions in `robot.js`; no guessed detail |

### 1. Curriculum — `v2.1-curriculum`

- Diff the live Pedro Pathing docs against `Docs-master/content`; check Maven for current versions.
- `docs/curriculum-audit-2026-11.md`: lesson section | in lesson | in live docs | action.
- `hold()` gets an example in Advanced 1 and credit in the code checker (`rules-4`).
- Every confirmed delta lands together in lessons, `phase5-kit.js`, `code-rules.js`, `codegen.js`,
  their tests and fixtures, and the `Docs-master` copy.

### 2. Theory grader — `v2.1-grader` (`rubric-3`)

- `threshold` → integer `minConcepts`; a short `title` per concept.
- Stem matching, word-start matching, per-concept co-occurrence groups, clause-aware negation.
- `tests/fixtures/theory-paraphrases.json`: ≥ 6 correct and ≥ 3 partial answers per rubric, written
  before the matcher changes. Target ≥ 90% of correct paraphrases passing; originals 48/48; all 35
  attacks fail; no correct sample flagged.
- Result card: "2 of 3 key ideas" checklist with a plain-English line per flag; no `NN/100`.
- Schema v6: `theoryAnswers[*].checkedWith`, `check`, `bestCheck`.
- `tools/grader-diagnose.mjs`.

### 3. TeleOp 3D — `v2.1-3d`

- `js/teleop/field-models.js`: specs and mesh builders shared by the view and a bounding-box unit test.
- Mecanum robot from primitives (spinning wheels, alliance bumper), modelled HIVE / FLOWERS, 12 in walls.
- Orbit, chase and driver-station cameras.
- Colours from `--sim-*` tokens, redrawn on `rt-themechange`; sRGB output.
- A frame-time ladder that drops detail; 2D fallback when WebGL is unavailable.
- Level path and checkpoints drawn in 3D.

### 4. Driver practice — `v2.1-practice`

1. Personal-best ghost and checkpoint splits (`driver.traces`).
2. Medal target times on the ready card and HUD.
3. Drills tab: precision park, heading hold, reaction (`driver.drills`, never rated).
4. Daily challenge seeded from the local date (`driver.daily`, never rated).
5. Coach report ends with one linked next step.

Schema v7. The Overall Rating maths and its fixtures do not change.

## Deferred

- Online leaderboards, anything shared between devices, accounts — banned by `.claude/CLAUDE.md`.
- Detailed HIVE / FLOWER models, pending the Game Manual's element drawings or photos.
- Frame-time numbers from a real school Chromebook (headless runs use a software renderer, so their
  timings are only comparable with each other).
- The hex colours that already exist in page stylesheets (for example the `syn-*` colours in
  `css/curriculum.css`).
- Code checker: five documented Ivy helpers it does not know (`branch`, `match`, `repeat`, `loop`,
  `onInterrupt`); a student using one without a wildcard import is told it is undeclared. Would be
  `rules-5` (audit row 25; not applied, Ekansh's choice 2026-11-30).
- Refreshing `Docs-master/` to upstream `9889608` (audit row 31; not applied).
- Drill scoring has only been checked through its unit-tested scorers and scripted input. It needs a
  person driving each drill before the scores mean much.
- Coach panel: once the "no data yet" panel has shown, rendering the coach again on the same page
  fails, because that panel replaces the section markup (older bug, found in v2.1, not fixed).
- At 390 px the export banner covers the Driver Report's Reset / Close buttons while state is unsaved
  (older, found in v2.1).
- 3D: the chase view at the spawn has the south wall's top rail crossing just behind the robot; the
  robot model is a bare chassis; a 3D precision-park target is drawn as a ring, not a square.
