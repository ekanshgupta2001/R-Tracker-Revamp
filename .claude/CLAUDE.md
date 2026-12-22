# CLAUDE.md — R-Tracker v2 (Zero-Data Rebuild)

You are working on the `v2` branch of R-Tracker. Your job is to convert the v1 app, step by step, into a
version that handles **no student data outside the student's own browser**. Read `PROJECT.md` for what
we're building and `PLAN.md` for the order of work. Do not skip phases in `PLAN.md`; each one ends with
a verification gate that must pass before you continue.

The frozen v1 reference lives at the git tag `v1-final` (and on `main` until v2 is merged). Read it with
`git show v1-final:<path>`; **never commit to `main` or move the tag.**

## Project overview

R-Tracker is a browser-based FTC (FIRST Tech Challenge) training platform for Team 25702 Rundle Robotics
Castle: 2D/3D driver-practice simulator, autonomous path planner, match strategy planner, a programming
curriculum with theory and code checkpoints, and a progress report. v1 used Firebase Auth + Firestore and
the Gemini API. v2 is the same product as a **static site**: no accounts, no database, no AI API, no
server. Progress lives in the browser tab (`sessionStorage`) and in a `.json` file the student exports.

- **Live (v1):** https://r-tracker.netlify.app — keeps deploying from `main` until v2 is merged.
- **GitHub:** github.com/ekanshgupta2001/R-Tracker

## Your three jobs

1. **Revitalize** — strip out the parts that no longer apply (Firebase Auth, Firestore, Cloud/Netlify
   Functions, Gemini) and rebuild the affected features (progress, report, theory grading, code checks)
   on a client-only architecture. Keep everything that already works and doesn't touch data (Three.js
   teleop practice, path planner, strategy planner, curriculum content, UI/animations).
2. **Debug** — every phase leaves the app in a runnable state. A half-migrated feature is hidden behind a
   flag or removed from navigation, never shipped broken. Playwright tests are updated alongside the
   code, not after.
3. **Audit** — before marking any phase complete, prove that no student data can be transmitted,
   persisted server-side, or displayed to anyone other than the student who produced it. Proof means
   grep results and a passing test, not a sentence saying "I checked."

## Hard constraints (never violate, never ask for exceptions)

- **No network requests carrying user-generated content.** No `fetch`/`XMLHttpRequest`/WebSocket calls
  that send anything a student typed, scored, or did. The only network activity is same-origin GETs of
  static files. Cross-origin requests are blocked by the Content-Security-Policy in `netlify.toml`, the
  `<meta http-equiv>` copy on every page, and `tests/serve.js`.
- **No authentication of any kind.** No Firebase Auth, no OAuth, no email/password, no "enter your name"
  that is stored anywhere but the local state / export file.
- **No server-side storage.** No Firestore, no Realtime DB, no Supabase, no analytics, no error reporting
  services, no leaderboards that leave the device.
- **No external AI APIs.** No Gemini, no OpenAI, no Anthropic, nothing. Grading and reports are
  deterministic client-side logic (see `PROJECT.md`).
- **No localStorage for student data.** The school rejected localStorage. Student state goes through
  `RTStore` (sessionStorage backend, swappable to memory). The only localStorage key allowed is
  `rt-theme` (UI preference). The only other browser storage keys are `rt-state`, `rt-stl-model`, and
  `rt-nav` in sessionStorage — all documented in `AUDIT.md`.
- **No third-party scripts loaded at runtime.** Three.js and fonts are vendored under `vendor/` and
  `assets/fonts/`. Before adding any dependency, confirm it makes zero outbound requests at runtime;
  vendor it, read it, record its hash and license in `vendor/README.md` and `AUDIT.md`.
- **Never execute student code.** The code checker is regex/string matching only: no `eval`,
  `new Function`, workers, iframes, or uploads.

## Definition of "student data" for this project

Treat all of the following as student data — anything in this list must only ever exist in the
student's browser (memory, sessionStorage) or in a file the student explicitly exports:

- identity: name, email, team name, team number, any ID that could map back to a person
- activity: practice runs, driver stats, times, scores, streaks, attempts
- answers: theory answers, code submissions, reflections, quiz responses
- derived: BKT mastery estimates, reports, rankings, anything computed from the above
- device/session: timestamps of use, IP, user agent — do not collect even if "harmless"

If you are unsure whether something is student data, it is.

## Verification gates (run at the end of every phase)

```bash
# Exclusions are --exclude-dir flags, not `grep -v '^./vendor/'`: some greps (ugrep) print paths without `./`.
# 1. No banned services referenced anywhere in the codebase (quote the globs — zsh expands them otherwise)
grep -rniE "firebase|firestore|gemini|generativelanguage|googleapis|cloudfunctions|onAuthStateChanged|signIn|apiKey" \
  --include='*.js' --include='*.html' --include='*.json' --include='*.toml' --include='*.css' \
  --exclude-dir=node_modules --exclude-dir=vendor --exclude-dir=Docs-master --exclude-dir=dist --exclude-dir=test-results --exclude-dir=playwright-report .

# 2. No outbound calls in application code (review every hit by hand; each must be annotated in AUDIT.md)
grep -rnE "fetch\(|XMLHttpRequest|WebSocket|navigator\.sendBeacon|new Image\(" \
  --include='*.js' \
  --exclude-dir=node_modules --exclude-dir=vendor --exclude-dir=Docs-master --exclude-dir=dist --exclude-dir=test-results --exclude-dir=playwright-report .

# 3. No leftovers from v1's auth/Firestore layer
grep -rnE "rtUser|rtDb|rtAuth|initAuth|serverTimestamp|netlify/functions|rtUserRole|rtUserTeamId" \
  --include='*.js' --include='*.html' \
  --exclude-dir=node_modules --exclude-dir=vendor --exclude-dir=Docs-master --exclude-dir=dist --exclude-dir=test-results --exclude-dir=playwright-report .

# 4. No student-code execution
grep -rnE "\beval\(|new Function|new Worker|importScripts" --include='*.js' --include='*.html' \
  --exclude-dir=node_modules --exclude-dir=vendor --exclude-dir=Docs-master --exclude-dir=dist --exclude-dir=test-results --exclude-dir=playwright-report .

# 5. Tests (self-contained: playwright.config.js starts tests/serve.js)
npm test
npm run test:unit
```

Gate 1 must return nothing. Gate 2 hits must each be annotated in `AUDIT.md` with why they are safe
(e.g. "loads the local field image from `assets/`"). `tests/network-audit.spec.js` intercepts all
network requests during a full student session and asserts every one is a same-origin GET with no
query string and no body.

## Tech stack (v2)

- **Frontend:** Vanilla HTML/CSS/JavaScript. No framework, no bundler, no build step.
- **Scripts:** plain `<script src>` files that expose globals from IIFEs (`window.RTStore`,
  `window.renderLessons`, …). **Not** ES modules — the whole codebase uses classic scripts and `var`.
- **3D:** Three.js r128 vendored at `vendor/three/`; TeleOp's models and helpers in `js/teleop/field-models.js`
  (`window.RTFieldModels`, DOM-free, unit-tested in a Node vm), the view in `js/teleop/view3d.js`.
- **Motion (Home only):** GSAP 3.15 + SplitText vendored at `vendor/gsap/` (GreenSock Standard
  "No Charge" licence; hashes and the no-network check in `vendor/README.md`), driven by
  `js/home-motion.js`: entrance choreography, word-by-word headline, pointer parallax of the sky
  layers (`--px/--py` → `translate`), CTA magnetic pull. `html.rt-intro` hides content until the
  first frame (≤ 2.5 s); `data-intro="done"` marks the end (tests wait on it); reduced motion or no
  GSAP = static page.
- **State:** `js/schema.js` (`RTSchema`: shape, versions, migration, import validation) and
  `js/store.js` (`RTStore`: load/get/update/save/clear/export/import; backends: sessionStorage, memory).
- **Grading:** `js/grader.js` (rubric grader for theory), `js/code-check.js` (structural code checker),
  `js/bkt.js` (Bayesian Knowledge Tracing), `js/report.js` + `js/report-templates.js` + `js/charts.js`.
- **Driver rating:** `js/level-table.js` (par time, difficulty weight and focus per level) and
  `js/driver-rating.js` (pure functions: run score, windowed difficulty-weighted rating, grade).
- **Hosting:** any static host. `netlify.toml` has no build command and no functions.
- **Testing:** Playwright (`tests/*.spec.js`: project `chromium`; `tests/*.gl.spec.js`: project `chromium-gl`
  with software WebGL) + Node's built-in test runner
  (`tests/*.test.js`) for grader fixtures.

## Project structure

```
R-Tracker/
├── index.html                  # Home: top bar (Import, day/night), greeting or first-visit welcome, TeleOp card (next level + real route), curriculum card, tool panes
├── pages/
│   ├── teleop.html             # TeleOp driver practice (2D canvas + Three.js 3D view)
│   ├── curriculum.html         # Programming curriculum (phases, quiz, deliverables)
│   ├── pathplanner.html        # Autonomous path planner
│   ├── strategy.html           # Match strategy planner
│   ├── report.html             # Progress report
│   └── about.html              # About + privacy statement
├── js/
│   ├── schema.js               # RTSchema — state shape, LIMITS, migrate, validateImport
│   ├── store.js                # RTStore — the only persistence layer
│   ├── grader.js               # gradeTheoryAnswer() — rubric-3 (stems, co-occurrence, clause-aware negation, copy / dump flags)
│   ├── java-structure.js       # RTJavaStructure — tolerant Java tokenizer + block/statement parser (never executes)
│   ├── code-check.js           # checkCode(), getPhaseRequirements() — structural-2 engine (gates → criteria → forbidden)
│   ├── bkt.js / report.js / report-templates.js / charts.js   (Phase 3)
│   ├── level-table.js          # per-level par time, difficulty weight, focus (rating input)
│   ├── driver-rating.js        # RTDriverRating — run score, windowed rating, grade (pure)
│   ├── sidebar.js              # Sidebar nav, theme toggle, Export/Import progress
│   ├── curriculum/
│   │   ├── lessons.js          # Lesson content (Phases 1-5, Advanced, Capstone) + renderer
│   │   ├── code-rules.js       # rules-4: per-phase gates / weighted criteria / forbidden rules (functions over the parse model)
│   │   └── phase5-kit.js       # RT_PHASE5_KIT — the "Debug Under Pressure" program with 5 seeded, checkable bugs
│   ├── teleop/                 # field, robot, drive, timer, input, touch (on-screen sticks), metrics, ghost (personal-best traces), levels, daily (daily challenge), drills, modes (the three tabs), persist, coach, field-models (3D shapes), view3d, ui
│   ├── pathplanner/            # canvas, waypoints, animation, codegen, ui
│   ├── strategy.js
│   └── utils/validators.js     # sanitizeHTML/sanitizeCode, isScore/isStars, validatePhasePatch
├── css/                        # global, fonts, sidebar, home, teleop, curriculum, pathplanner, strategy, report, about
├── vendor/three/               # three.min.js, STLLoader.js, OrbitControls.js (r128) + README with hashes
├── assets/                     # biobuzz.webp field image (2026–27), sky/ (baked sky layers), fonts/, favicon.svg
├── tools/sky-art.mjs           # source of the night sky and stars (and the unused older range): SVG (sky, stars, mist) + renderRange() (ray-marched real terrain, lakes, volumetric clouds; canvas)
├── tools/fetch-dem.mjs         # DEV-ONLY: downloads the elevation tiles into tools/dem/ (git-ignored PNGs; README there has source + attribution)
├── tools/bake-sky.mjs          # bakes tools/sky-art.mjs into assets/sky/*.webp (dev only, never at runtime)
├── tools/grader-diagnose.mjs    # DEV-ONLY: per-sample theory-grader diagnostics over the fixtures (overlap, density, negation, agreement)
├── tests/
│   ├── serve.js                # zero-dependency static server used by playwright.config.js
│   ├── helpers/state.js        # seed/read state, quiz helpers
│   ├── *.spec.js               # Playwright: smoke, network-audit, persistence, report, curriculum, teleop-rating, teleop-3d, responsive
│   ├── *.gl.spec.js            # Playwright, project chromium-gl (SwiftShader WebGL): teleop-3d.gl
│   ├── *.test.js               # node --test: grader / code-check / driver-rating fixtures
│   └── fixtures/               # theory-samples.json, theory-paraphrases/-misconceptions/-heldout.json, driver-runs.json, code-samples/
├── playwright.config.js
├── netlify.toml                # static publish + security headers incl. CSP
├── AUDIT.md                    # running log of every data flow and why it is safe
├── PROJECT.md / PLAN.md        # what and in which order
└── README.md
```

## Key conventions

### JavaScript
- Vanilla JS only. `var`/`function` declarations, IIFEs, globals on `window`. No frameworks, no build
  tools, no ES modules in page scripts (test files under `tests/` are ESM because `package.json` has
  `"type": "module"`).
- All state reads go through `RTStore.get()`; all writes through `RTStore.update(function (s) { … })`.
  Update functions must be trivial (assignments only) — there is no rollback if they throw.
- Timestamps are epoch milliseconds (`Date.now()`).
- **Every user-provided or imported string placed in `innerHTML` MUST be escaped** with `esc()`,
  `sanitizeHTML()`, or `escSidebar()`. Imported `.json` files are untrusted input.
- DOM manipulation via `document.createElement()` and `innerHTML`.

### CSS
- **"Summit Atmosphere" (every page).** Mount Rundle over Vermilion Lakes, Banff, by day and by moonlight:
  a finished path-traced render of the real mountain (Copernicus GLO-30 terrain; forest, rock and snow
  placed from Sentinel-2; required attribution on the About page). Its source is not in this repo; the
  files are `assets/sky/rundle-{day-sky,day-land,night-land}.webp`. `night-sky` and `stars-a/b` come from
  `tools/sky-art.mjs` via `node tools/bake-sky.mjs` (the older Bernese Alps layers there still bake when
  named, but no page uses them). `#rt-atmosphere` in `css/global.css` paints it at `z-index: -1` (every page has
  `<div id="rt-atmosphere" aria-hidden="true">` with the same nine `<i class="atm …">` layers) behind
  liquid-glass surfaces. The day sun is baked in, out of frame on the right; the moon is CSS at board
  (1375, 115) (`--s` = the `cover` scale). Only `opacity`/`transform` of the layers ever animate and nothing
  moves at rest. Only the showing theme's rasters load; `sidebar.js` adds `rt-sky-both` when the page
  is idle. `toggleTheme()` adds `rt-sunset` / `rt-sunrise` for ~1.9 s (dusk band behind the ridge, night
  fades in, moon rises, stars; sunrise mirrors it; the glass follows 0.45 s in over 0.5 s); under reduced
  motion it only crossfades. Forest and lake are dark, so day glass is dense (≈ 0.80) and any text placed
  directly on the scene is light in both themes. Home is a left column of two `--lg-*` liquid-glass cards
  (next level, current phase) with three tool panes beside the second; Mount Rundle keeps the right side.
  The menu button reads "Menu" there. Home's
  "Continue Level N" links to `pages/teleop.html#level-N` (a hash, never sent); TeleOp opens that level if
  it is unlocked and clears the hash (`js/teleop/ui.js`). Home sizes everything from one fluid unit,
  `--u: clamp(12px, min(1.17vw, 1.86vh), 23px)` on `.home-content` (phones: `clamp(13px, 3.9vw, 16px)`),
  so the whole page fits the window from 1280×720 up (a test checks it); small text floors at 12 px.
  On a first visit the greeting is a welcome with the slim first-run bar under it (and no Import button). Gold `#e8b04b` is the action accent (`--gold`: primary buttons, active nav/tabs/tools,
  progress); burgundy `#800020` stays as the logo mark and as alpenglow in the horizon haze. Tokens live
  in `css/global.css`: surfaces `--glass` / `--glass-nav` / `--glass-tool` (three blurred levels) and
  `--glass-inset` (the flat fill for rows and cards nested inside a blurred surface), `--glass-work` (the
  more opaque sheet for tool panels people read and type in: TeleOp's panel, control bar, tabs and folded
  column, the Path Planner control sheet, Strategy's toolbar and notes); `--glass-border`,
  `--glass-highlight`, `--glass-shadow`; text `--text` / `--text-secondary` / `--text-muted` /
  `--text-faint` (every placeholder uses `--text-faint`; all three greys must stay ≥ 4.5:1 on glass, and a test
  in `tests/responsive.spec.js` checks it), and `--text-on-sky` + `--on-sky-shadow` for anything placed directly on the sky; accent
  text `--gold-text` / `--burgundy-text` (darkened on light glass); status `--good` / `--warn` / `--bad` /
  `--info` with `-soft` fills; `--medal-*`; `--chart-*`; `--sim-*` (every colour of the TeleOp 3D view: lights,
  tiles, tape, walls, HIVE, FLOWERS, robot, alliance number plates, level overlay; `--sim-ghost-pb` is the personal-best ghost in
  2D and 3D, `--sim-split-ahead` / `--sim-split-behind` the split chip on the level HUD — the same light values in
  both themes because the HUD chips are dark in both); `--code-bg` / `--code-text` (code surfaces are
  navy in both themes). Primitives: `.rt-glass*`, `.rt-sheet`, `.rt-button-primary|secondary|ghost`,
  `.rt-input`, `.rt-pill*`, `.rt-modal(-backdrop)`, `.rt-code`, `.rt-stat`, `.rt-card-icon`, `.rt-label`,
  `.is-good|warn|bad|info`. No glows, no gradient text, no emoji — icons are inline SVG from
  `window.RT_ICONS` (`js/sidebar.js`): static markup uses `<span class="rt-icon" data-rt-icon="save">`
  (hydrated on load), scripts use `rtIcon('save')`.
- **Blur budget.** `backdrop-filter` costs a re-blur on every frame of the theme crossfade, so a page
  blurs only its top-level sheets (sidebar, topbar, side panels), a bounded number of cards and one modal.
  Everything repeated inside them (list rows, level cards, quiz options, code lines) is a flat
  `--glass-inset` / `--glass-tool` fill. Nothing between `<body>` and a canvas gets `backdrop-filter` or
  `overflow: hidden` (the TeleOp 3D view walks those ancestors).
- **Every screen size.** One set of breakpoints: **900 px** (the sidebar switches from pushing the page
  to overlaying it with a backdrop, and every page stacks: TeleOp, Path Planner, Strategy and the
  Curriculum put their side column under the main view) and **600 px** (phone details: icon-only
  topbar actions, no topbar "← Home" — the hamburger is the way home, tighter padding, tables scroll
  sideways); landscape phones (`max-height: 500px` and landscape) keep TeleOp, Path Planner and Strategy
  side by side (TeleOp's folded control column goes two buttons a row there). Locked-height pages use `100dvh` (with a `100vh` line before it) so mobile toolbars never
  hide the bottom. Canvases size themselves in CSS pixels and draw at `devicePixelRatio` (≤ 2): TeleOp
  `cvsSize` (`field.js`), Path Planner `cvsSz` (`canvas.js`), Strategy `W`, charts `prepare()`. The
  sidebar fires `rt-layoutchange` on `window` after it opens or closes (the window did not resize);
  canvas pages re-measure on it. `tests/responsive.spec.js` checks every page at 360×740, 390×844,
  844×390, 768×1024, 1024×768 and 1280×720.
- **Page transition: the sky stays, the content glides.** No overlay. Each page's content wrapper
  (`.main-wrap`, `.curr-wrap`, TeleOp's `#app`) is `view-transition-name: rt-page` only while navigating (`html.rt-vt`, set at `pagereveal` by the head
  boot script; at rest the name would leave the cards no sky to blur); with cross-document
  View Transitions (`@view-transition { navigation: auto }`, Chrome/Edge 126+, Safari 18.2+) the root
  (sky, sidebar, topbar) swaps instantly and only the content animates — the leaving wrapper is renamed
  `rt-page-out` at `pageswap` (`js/sidebar.js`) and fades out lifting 6 px (180 ms), the new one rises
  10 px with a 4 px blur clearing (340 ms). Without View Transitions `js/sidebar.js` plays the same
  keyframes (`rtLeave` / `rtArrive`) through `html.rt-leaving` (160 ms before it navigates) and
  `html.rt-arriving` (added by each page's `<head>` boot script). Reduced motion: neither; instant.
- **Theme.** `light` on `<html>` is light glass and is the default a student lands on; removing the class
  gives dark glass. The boot script in every page's `<head>` adds it unless `localStorage['rt-theme']`
  is `'dark'`. Every stylesheet spells the dark variant `html:not(.light)`, and the page stylesheets
  carry no theme blocks at all: they read tokens, and the tokens flip in `global.css`. **A new colour
  goes in as a token with both values, never as a hex in a page stylesheet.** Canvas-drawn colour (charts,
  the 3D scene) is read from the tokens with `getComputedStyle` and re-drawn on the `rt-themechange`
  event that `toggleTheme()` dispatches on `window`.
- Keep the `prefers-reduced-motion` media query support.
- Font: Geist (Vercel, OFL), self-hosted via `css/fonts.css` (variable woff2 in `assets/fonts/`), with Inter then a system fallback.
  TeleOp readouts use `font-variant-numeric: tabular-nums`; only code surfaces use a monospace stack.

### Storage (`RTStore`)
- One constant, `RT_STORAGE_BACKEND` in `js/store.js`, selects `'session'` or `'memory'`. Tests can
  override it by setting `window.__RT_BACKEND` before scripts run.
- `schema.js` is the single source of truth for what is stored. If a field is not in
  `createEmptyState()`, it is not stored. Bump `SCHEMA_VERSION` and add a migration when the shape changes.
- Export produces `rtracker-progress-YYYY-MM-DD.json`; import validates with `RTSchema.validateImport`
  and confirms before overwriting.
- Schema 3 (2026-09-22): path-planner waypoint headings are Pedro's convention (0 = +x,
  counter-clockwise); migration 3 maps older files' compass headings through `90 − h`.
- Schema 4 (2026-09-24): non-phase0 phases carry `checkedWith` (the code-check `graderVersion` that
  last passed). **Import rule, every schema version, no legacy exemption:** a phase marked `verified`
  must carry a passing review (`result.status === 'graded' && passed && score >= 75` from a
  `structural-N/rules-M` grader; phase0: `passed && score >= 80`) or `validateImport` downgrades it
  to `in_progress` with a warning (the sidebar shows the warnings after import). `reviews[]` is
  capped at 10 but the newest passing review is never evicted.
- Schema 5 (2026-09-26): path-planner coordinates are on Pedro's 141.5 × 141.5 in field (the field
  image is the six tiles wall to wall); migration 5 scales older waypoints and control points by
  141.5 / 144 so each stays on the same spot of the image.
- Schema 7 (2026-12-01): driver practice. `driver.traces` (`"<levelId>": { v: 1, ms, rs, q, cp, at }`: the
  fastest completed, rated run's pose every 100 ms as delta-quantised integers — x/y in 0.05 ft steps,
  heading in whole degrees with wrapped deltas, ≤ `LIMITS.tracePoints` 300 samples —, its time at each
  checkpoint and the robot size; all traces ≤ `LIMITS.traceBytes` 48 KB as JSON, oldest `at` evicted),
  `driver.drills` (`{ drillId, score 0–100, metrics, sessionId, timestamp }`, cap 200) and `driver.daily`
  (one per local date: `{ date, levelId, variant: { xf, startHdg }, attempts, best: { timeMs, pathAccuracy,
  collisions } | null, lastPlayed }`, cap 60). Migration 7 adds them empty. Import drops a malformed trace,
  drill result or day with a warning (trace keys 1–12, integers in range, `q.length % 3 === 0`, positions on
  the field, `cp` ascending and ≤ `ms`; known drill ids, transforms `rot180`/`mirror-x`/`mirror-y`, headings
  0/90/180/−90, real calendar dates, one entry per date), trims the lists and fits the traces.
  `hasProgress` counts them. `RTStore.save()`'s quota chain: STL cache → traces → drills to 50 and daily to
  30 → the older history (`tests/store-quota.test.js`). **Practice never feeds the rating:** drill and daily
  results live only in their own collections, never in `driver.runs`, `driver.levels`, `completedLevels`,
  stars, unlocks or `stats.overallRating` (`tests/practice-isolation.test.js`).
- `meta.teleopAlliance` (`'red'` | `'blue'`, default red): the TeleOp 3D view's number-plate colour and
  driver-station side, written with `RTStore.update(fn, { silent: true })` (not an unsaved change). A meta
  UI flag, like `firstRunDismissed`: no schema bump; `fillDefaults` supplies it and `validateImport`
  resets anything else to red with a warning.
- Schema 6 (2026-11-29): graded `theoryAnswers[sid]` carry `checkedWith` (`rubric-N`), `check`
  (`{ v, need, hits[], missed[], negated[], flags[] }` of the latest attempt) and `bestCheck` (the
  same, from the attempt that set `bestScore`; a failed attempt never replaces it on a passed answer).
  Migration 6 stamps `checkedWith: 'rubric-2'` on older graded answers. Import clears a bad
  `checkedWith` and drops a malformed `check`/`bestCheck` with a warning (ids `/^[a-z0-9-]{1,40}$/`,
  ≤ 12 per list, `need` 1–12, known flags only); `bestScore` is range-checked like `score`.

### Path planner
- `js/pathplanner/codegen.js` emits a Pedro Pathing 3 class: `PoseFactory.degrees()`, one `Path`
  method per segment (`line()`/`curve()` + `.linear()`), `fullPath()` joining them, and an Ivy
  `routine(Follower follower)`: `sequential(follow(follower, pathN()), …)` with each waypoint's action
  (`instant(() -> { /* TODO … */ })`, a slot for the team's mechanism code) and wait (`waitMs`) where the
  robot reaches it. The class never constructs a `Follower`. Headings are stored and drawn in Pedro's
  convention (`canvas.js`, `ui.js`); a node test (`tests/pathplanner-codegen.test.js`) pins the emitted text.
- The field is `FIELD_IN = 141.5` (`canvas.js`, Pedro's field: origin bottom-left, y up), drawn on
  tile and half-tile lines; every clamp goes through `clampField()`. Strategy and TeleOp keep their
  12 ft model (they export no coordinates).

### Curriculum
- Phase 0: Java quiz (10 MC, 80% to pass, unlocks Phase 1). Phases 1–2: code lessons with MC checks.
  Phases 3–5: theory sections first (written answers, rubric-graded), then code sections. Advanced 1–2:
  reference modules. Capstone: project brief with rubric.
- Theory (`js/grader.js`, `rubric-3`): each `written_answer` check carries a `rubric` and `minWords`
  (30/40), or `graded: false` ("Reflection — share with your mentor"). A rubric has an integer
  `minConcepts` (3-concept questions pass at 2 of 3, `theory-noise` at 3 of 3, 4-concept at 3 of 4;
  `threshold` is only a fallback), concepts `{ id, title (2–5 word checklist item), label, hint,
  phrases, cooccur?, negatable? }` and `disqualifiers` `{ phrases, feedback, negatable? }`. One pass,
  `RTGrader.analyze()`, gives tokens (identical to `tokens()`), stems, sentence and clause ids, and
  `findPhrase()` both matches and locates. A phrase word matches a token when equal (apostrophe
  optional), when the stems are equal and the word is a base form (`light` ↔ "lighting", not the
  reverse; conservative stemmer, never -er/-est/-ment/-ness), when the token starts with a 5+ letter
  word (`oscillat`), or within `wordMatch` (same first letter, no vowel-for-vowel swap); words with
  digits match only exactly; no raw substring search. A `cooccur` rule matches one term from each group
  in one sentence within `window` tokens. Before concepts are scored the answer is rejected (score ≤ 30,
  `flags[]`) when it is too short, when its 4-gram overlap with question + `learn` + hints + labels +
  titles + phrases + co-occurrence terms is ≥ 0.50 (`copied`; 0.35–0.50 only adds `copy-note`), or when
  its stopword ratio is < 0.18 or ≥ 80% of its tokens are rubric evidence (`keyword-dump`), so
  co-occurrence never rescues a pasted answer. Negation (`negatable` concepts) is clause-aware: a
  negator ≤ 4 tokens before the evidence in the same clause with only function words, intensifiers
  or light verbs between ("will not go past the target", "does not depend on lighting"), or ≤ 8
  across a list of key ideas joined by and/or/nor ("neither does the distance or the angle"); or a
  denial after it: a fixed form ("has nothing to do with", "is irrelevant") or a negator plus a
  denial verb ("doesn't matter", "never change the result", "is not helpful"). "not only / not just
  / doesn't just / no matter / no doubt" never negate, and a denial inside an if/unless/whether clause
  is only supposed. **An answer with a negated concept cannot pass** (score ≤ 40, "You wrote the
  opposite of …"), however many other ideas it names; concepts whose words are routinely denied in a
  correct answer are therefore not `negatable` (hsv `rgb-absolute`: "hue does not depend on
  brightness"; closed-loop `variation`: "with closed-loop the battery doesn't matter") and their
  misconceptions are disqualifier phrases instead (role swaps such as "RGB is the more stable",
  "open-loop is the more reliable"). Every disqualifier group is `negatable` and does not fire after a
  negator or "if/unless/whether" ≤ 3 tokens before it; universal claims ("works in every room",
  "always gives the same") are disqualifiers. A pass scores 70–100, a fail 0–60.
  Results carry `need`, `total`, `checklist[{ id, hit, negated, via }]` and `reasons[{ flag, text }]`
  from `RTGrader.flagReason()`; `{ explain: true }` adds a `debug` object that is never stored. The
  card shows "2 of 3 key ideas", a reason line per flag and a tick/cross checklist with hints, never
  a score; after a reload it is rebuilt from the stored `check` (a passed answer: `bestCheck`), and an
  answer checked by an earlier rubric keeps its verdict with a quiet note. Calibrated with
  `node tools/grader-diagnose.mjs` on four fixtures: `theory-samples.json` (87 samples: 48 graded
  originals + 4 reflections, then 35 attacks), the frozen `theory-paraphrases.json` (109 synthetic
  answers written blind to the matcher: 72 correct, 37 partial), the frozen
  `theory-misconceptions.json` (36 answers a mentor would mark wrong — the opposite stated, a classic
  misconception, or fluent and off-topic with a key noun — written blind and seeded with five
  reviewer probes; 28/36 failed before the rules above, all 36 must fail) and `theory-heldout.json`
  (72 answers written blind, then used to remove three loose rules, so a regression set with floors:
  correct ≥ 90% passing, partials ≥ 85% failing). Now: originals 48/48, all 35 attacks fail,
  paraphrases 72/72 correct passing and 37/37 partials failing (concept agreement 354/355),
  misconceptions 36/36 failing, held-out 48/48 and 23/24; correct answers reach at most 0.25 overlap /
  0.48 density. Never edit a fixture to fit the grader. Resubmitting a passed answer logs `graded: false` (no BKT credit); 10 s cooldown
  (`RT_THEORY_COOLDOWN_MS` override).
- Code (`js/code-check.js` `structural-2` + `js/curriculum/code-rules.js` `rules-4`):
  `checkCode(phaseId, code, { references, kit })` parses the submission with `RTJavaStructure`
  (`js/java-structure.js`: tokens → block tree → statements → flat indexes of types/fields/methods/
  calls/assigns/conds, name-based reachability from the OpMode entry methods, bounded `flowsTo`
  dataflow, 5-gram shingle `coverage`; never throws, never executes) and runs **gates** (`parses`,
  `opmode-present` — CRITICAL in every phase —, `declared-identifiers`, `lesson-copy` at ≥ 0.85 of
  the phase's lesson snippets; `kit-similarity` for phase5), then weighted **criteria** with partial
  credit (`credit` 0..1, `evidence: [{line, text}]`, weights sum to 100; only live code — reachable
  and not under `if (false)` — earns credit; hardware must be used, values must flow to `setPower`,
  poses must be distinct, calls must sit in the loop/init bodies the rule names), then **forbidden**
  rules. Returns `{ status, passed, score, summary, strengths, issues, requirements_met[{id,
  requirement, met, credit, explanation, evidence, hint}], next_steps, gates[], graderVersion }`.
  Auto-verify needs `status === 'graded' && passed && score >= 75` and no CRITICAL gate. The page's
  "Checked automatically" list is generated from `getPhaseRequirements(pid)`; only the mentor
  checklist is hand-written. `RTCodeCheck.H` holds the shared helpers rules are written against.
- Phase 5 is checked against the shipped program `RT_PHASE5_KIT` (lesson section
  `debug-under-pressure`, "Load into the deliverable editor"): five seeded bugs (double
  `follower.update()`, inverted `isBusy()`, kP = 50, a guard that can never pass, no
  `telemetry.update()`), each a 15-point criterion with `fixed` / `changed` (deleted instead of
  fixed, 0.5) / `broken` states, plus 25 points of bug notes; the submission must keep ≥ 0.50 of the
  program's 5-gram shingles. Auto-verify therefore needs 4 of 5 bugs. Mentors may still substitute
  their own program via mentor review.
- MC checks: options are shuffled per render (`RTLessons.mcOrder`, seeded by phase/section/attempt),
  a wrong click locks the check for 20 s (`RT_MC_LOCK_MS`) and re-shuffles. Phase 0 quiz: questions
  and options shuffled per attempt (`rtQuizOrder`), nothing revealed until a pass, 60 s retry wait
  (`RT_QUIZ_RETRY_WAIT_MS`), no re-logging on reload; the static key is balanced across A–D.
- A phase verified under an older `graderVersion` keeps its status; the deliverable card shows
  "Checked with an earlier rubric" until a re-check passes (`checkedWith`). Nothing is revoked.
- A `submitted` deliverable (submit for mentor review) unlocks the next phase but is never shown as
  "verified".
- Every graded check appends to `curriculum.attempts`; BKT reads only `graded: true` events.
- **Code lessons and the checker target Pedro Pathing 3 and Ivy** (Phase 4, Phase 5, Advanced 1,
  Capstone): `PoseFactory.degrees()` + `p.of(x, y, deg)`, `Paths.line/curve/path`, chained
  `.linear/.constant/.tangent`, `Constants.create(hardwareMap)`, `follower.pose().x()`, and for
  following/commands `Command.build()`, `Scheduler.reset()/execute()`, `sequential/parallel/race`,
  `instant/waitMs`, `.requiring()`, `PedroCommands.follow(follower, path)` and
  `PedroCommands.hold(follower[, pose])` (Ivy 1.1.1: an instant command, done at once, while the
  follower keeps holding; `hold(follower)` reads the pose when the command is built). `rules-4`
  accepts `hold` like `follow` (DSL whitelist, `KEY_CALL`) but never as the student's own command
  and never as a followed path: `follow-path`, `sequential` and the Capstone `routine` still need
  `follow()`. The docs document no
  non-Ivy way to follow a path, so Phase 4 teaches the three Ivy lines it needs. The Pedro 2 /
  FTCLib names (`pathBuilder`, `BezierLine`, `setLinearHeadingInterpolation`, `followPath`,
  `SubsystemBase`, `SequentialCommandGroup`, …) are flagged by the checker as legacy and guarded
  against in `tests/lessons-api.test.js`. Reference: `Docs-master/content/docs/{pathing,ivy}` (a
  committed copy of the pedropathing.com source, github.com/Pedro-Pathing/Docs at `a9dccd3`,
  2026-09-12; the swerve pages there are stale 2.x content). The live-docs and Maven comparison of
  2026-11-29 is `docs/curriculum-audit-2026-11.md`.

### TeleOp
- 2D canvas: 144x144 inch FTC field (BIOBUZZ 2026–27). The four FLOWERS and the HIVE's bars are
  solid in both modes (`COLLISION_ZONES` in `js/teleop/robot.js`); hitting one at speed counts as a
  collision like a wall. The robot drives UNDER the HIVE, in from the east or west: `solids` on its zone
  (two foot bars, four leaning legs as stepped boxes; checked against the mesh) is what `drive.js` hits, while
  the full footprint stays the rule level paths, daily transforms and par tools keep clear of. The reaction
  drill's reference route may go under it (`hiveBoxes`). 3D view: Three.js, the view the page opens in
  (`setViewMode('3d')` in `ui.js`; 2D without WebGL, the choice is not remembered), replaces the 2D canvas
  in-place (same parent container); see the 3D bullet below.
  Input: Gamepad API + keyboard (WASD + arrows), listeners on `document`, and on touch screens two
  on-screen sticks (`js/teleop/touch.js`: left = drive/strafe, right = turn; shown by `html.rt-touch`,
  hidden while a gamepad is connected) that write `touchInp`, which `updateBot()` reads between the
  gamepad and the keyboard through the same deadzone and latency buffer — so touch runs are rated like
  any other. `#app` is a grid: the mode tabs (Free Drive, Levels, Drills) over the field, the control bar
  and mini stats under it, the sticks either side, and the mode's panel on the right behind a
  handle joined to its edge (`#panel-toggle`, key `P`, `togglePanel()` in `ui.js`; not remembered, and picking
  a mode unfolds it). Folding the panel turns the tabs, controls, mini stats and sticks into one column on the
  right (`#ctrl-col`, which is `display: contents` while the panel is open), joined to the handle, and the
  field takes the room. ≤ 900 px portrait everything stacks and stays stacked when folded: tabs, field,
  sticks, the control bar as one scrolling row, the handle as a tab on the sheet's top edge, then the panel as
  a sheet that scrolls (the field leaves it `SHEET_MIN` px; `resize()` reads the resolved grid rows when
  `--stacked` is 1, else it sizes to `#field-container`'s grid cell). Picking a level (the list, Next,
  Home's `#level-N`) calls `startLevel()`: the robot waits on the start behind `#ready-card` (the goal
  and the controls for the input in use; `lvl.phase === 'ready'`, frozen, untimed) until Begin attempt
  (Enter / Space); Retry calls `startCountdown()` and skips the card. 12 levels across
  4 tiers with star ratings, all routed in the ring around the frame (a unit test checks the clearances).
- **Modes and runs (`js/teleop/modes.js`, TeleOp only).** `MODES` maps each mode to its tab, its panel
  (`#sidebar-teleop`, `#levels-sidebar`, `#drills-sidebar`) and what entering it does; `switchMode()` is
  data-driven. `RUN_MODES` = levels and drills; `isRunMode()` is true in them: the ready card, the countdown
  with the robot frozen, Esc back to the list. F / T / Space stay Free Drive only; L toggles Free Drive ↔
  Levels. The run on the field is `lvl` (`js/teleop/levels.js`, which Home also loads, so it stays
  declarations with no side effects and no name may collide with `index.html`'s inline script); `lvl.kind`
  is `'level'`, `'daily'` (`lvl.def` is the day's variant) or `'drill'` (state in `lvl.drill`), all set up by
  `resetRun()`. Hashes `#level-N`, `#drill-<id>` and `#daily` open their mode with the ready card, on load and
  on `hashchange` (`openFromHash()` in `ui.js`, which closes the Driver Report first), then are dropped.
- **Personal best (`js/teleop/ghost.js`, DOM-free).** Every level attempt is sampled every 100 ms of level
  time into preallocated arrays (no per-frame allocation); a completed, rated run (default physics, as
  `isRated()` reads it) faster than the stored one replaces `driver.traces[id]`. The best run replays as a
  gold ghost (`--sim-ghost-pb`, a denser band on its front edge so the heading reads) in 2D and in 3D
  (`buildLevelOverlay`'s `setPbGhost`, the same `ghostFade` rules as the pace ghost); `#ghost-toggle` hides it
  for the page (not stored). At each checkpoint the split against the best run ("+0.8 s" behind, "−0.3 s"
  ahead) shows on the HUD's bottom row and in the attempt panel, and a polite live region (`#split-live`)
  speaks at most one split every 2.5 s.
- **Medal targets.** `medalTargets(def)` and `starsFor(accuracy, timeFraction)` (levels.js) are the only star
  rule: gold ≥ 95% on the line and ≤ 0.50 × the limit (par pace), silver ≥ 85% and ≤ 0.65 ×, bronze any finish
  (`tests/medals.test.js` checks it against the old inline thresholds on a grid). The ready card lists all
  three with the accuracy each needs (times rounded down to a tenth, never a promise the rule does not keep);
  the HUD's medal chip lights the best one still reachable as the clock runs.
- **Drills (`js/teleop/drills.js`).** Precision park (stop fully inside a box at a set heading; the box leaves
  12, 8, then 4 in to spare; score from centring, heading and time), heading hold (strafe two lanes holding
  ±5°, turning at the corner; score from the share of moving time in tolerance and lane deviation) and
  reaction (six of eight targets in an order drawn from a seeded mulberry32; the seed is shown, editable and
  re-rollable, Retry repeats it; score from the time to reach each against a route round the HIVE; the
  reaction is read off the RAW input — the newest `inputBuffer` entry — before the 80 ms latency). Pure,
  unit-tested scorers and geometry (`tests/drills.test.js`: every start, box, lane and target clear of
  `COLLISION_ZONES` and the walls, every target reachable). Each has a ready card, HUD, result card and a best
  (over default-physics results). Results go to `driver.drills` only: **never rated.**
- **Daily challenge (`js/teleop/daily.js`, `window.RTDaily`, DOM-free).** The key is the LOCAL date
  (`getFullYear/getMonth/getDate`, never `toISOString`); FNV-1a of `'rt-daily-v1|' + key` seeds mulberry32,
  which draws the level (1–12, whatever is unlocked), a transform — `rot180` always (the elements map onto
  themselves), a mirror only when the mirrored path passes the level clearance rule — and the start heading
  (0/90/180/−90). "Today's challenge" sits at the top of the Levels panel. A daily run is a level run with
  `lvl.kind === 'daily'`: medals and the 3D overlay follow the variant, but it never calls
  `recordLevelAttempt`, never changes stars or unlocks and never shows a rating change; the day's best (higher
  medal, then faster) goes to `driver.daily`. Test hook `window.RT_DAILY_DATE`.
- **Physics (`js/teleop/drive.js`) models a real 435 RPM mecanum drivetrain.** Defaults: 6.5 ft/s,
  strafe at 80% of forward, 380 °/s spin (190 °/s while driving flat out, because the wheel-power
  normalisation shares the motors), 20 ft/s² traction cap, 20 ft/s² BRAKE-mode braking, 0.2 s
  first-order motor lag, 80 ms latency; every number is derived in the file header. Wheel powers are
  normalised exactly as an FTC TeleOp does and the body velocity comes from those powers, so turning
  while driving slows the robot and a full-stick diagonal is ~35% slower. Velocity is integrated in
  the robot frame (`bot.vFwd/vStr`, co-rotating with the heading because rolling wheels do not slip
  sideways) and rotated to the field frame (`bot.actualVx/Vy`) for position and metrics. The slider defaults in
  `pages/teleop.html` are the source of truth (`cfgUpdate()` runs before the first frame) and must stay
  on their step grids; `RT_LEVEL_TABLE.DEFAULT_PHYSICS` must equal them. Par times come from
  `tools/estimate-pars.mjs` (an ideal full-stick driver through the real `updateBot`, × 1.2) and each
  level's `timeLimit` is 2 × par, so gold (≤ 50% of the limit) means par pace. Re-run the tool and
  update both `js/level-table.js` and the `LEVELS` limits in `js/teleop/levels.js` whenever the
  physics change; a unit test checks the two files agree.
- **3D view (`js/teleop/view3d.js` + `js/teleop/field-models.js`).** Read-only: it never writes `bot`,
  `inp`, `cfg`, `lvl` or physics. Inches, +x east, +y up, +z south (`x = bot.x·12`, `z = −bot.y·12`,
  `rotation.y = −hdg·π/180`). `field-models.js` is DOM-free: specs (`robotSpec`, `elementSpec(zone)`,
  `perimeterSpec`, `levelOverlaySpec`), builders that take `THREE` and a palette (`buildRobot`,
  `buildElement`, `buildMarkings`, `buildPerimeter`, `buildLevelOverlay`), and pure helpers (`wheelSpeeds` — the inverse
  of drive.js's mecanum kinematics, `wheelStep` — capped so wheels never strobe, `chasePose`,
  `driverStationPose`, `parseCssColor`, `parseSTL`, `PerfLadder`). Shapes come from Ekansh's
  own model page (2026-12-21; dimensions from the BIOBUZZ manual §9 figures and the field setup guide,
  noted in the file). `makeKit()` merges everything of one colour role into one mesh, so an element is
  5–20 meshes; no `InstancedMesh` in field elements. `buildElement`: the HIVE (A-frame, block-letter sign
  that is not the game's artwork, two hives tipped ±30°, clear skins, real 36h11 tag bits, staged NECTAR)
  and the FLOWERS (rings, stems, backstop, four POLLEN). Below robot height each stays inside its
  `COLLISION_ZONES` box (a unit test); the HIVE's cells overhang it by 5 in at 20+ in up, so the chase
  camera's obstacles are `cameraBox(zone)`, not `zoneBox` (`under`: it follows the robot below the cells). `buildMarkings`: loading zones, gardens, alliance
  areas, staged balls and trays, where the field image has them; balls are scenery and never collide.
  The floor is bare foam tiles, painted by `paintTiles` into a 2048 px canvas from `--sim-tile*`
  (repainted on a theme change, or when 3D is next shown), tinted by `--sim-field` so the white level path
  stays readable; the field image is 2D only. Robot: Team 25702's own, from its CAD: 18 × 16.5 × 13.6 in, scaled
  with `cfg.robotSz`; trussed drive pods, intake, kicker wheels, launcher (the only tall part; a unit test
  checks the chase view's sight lines over it); the number plates on its sides carry the alliance colour
  (`model.bumper`). Four 96 mm mecanum wheels whose 40 rollers are one `InstancedMesh`
  (a unit test checks from the mesh that drive.js's forward / strafe / turn patterns move the robot
  that way; top rollers form an X). Walls 12 in, clear polycarbonate between black rails, corner
  posts. `buildEnvironment()` (view3d.js) renders a small grey room into `scene.environment` for the metal;
  it lives only on the GPU, so it is rebuilt after a lost context. Every colour is a `--sim-*` token read by `tokenColor()` and re-applied on `rt-themechange`
  (materials via the palette, lights / fog / background via `bind()`); no hex in either file (a test
  checks). Output is sRGB (`renderer.outputEncoding`, field texture `encoding`): material and light
  colours are converted to linear, background and fog take the token as is (r128 clears without
  encoding and fogs after the encode), so the background is exactly `--bg`. Cameras: orbit (the default; starts behind the red wall, south, whole field in frame), chase
  (52 in back, 40 in up, looking 40 in ahead: the whole robot, the next checkpoint and two tiles ahead
  in frame; by a wall it stands outside the field and looks over it; it passes under the HIVE and rises over a FLOWER),
  driver station (both alliances behind the SOUTH wall — field-centric stays "up is up" — red west,
  blue east, `DRIVER_STATIONS`); **C** cycles them and **V** switches 2D / 3D (never with Ctrl/Cmd/Alt
  or in a form field); the camera buttons (`#cam-toggle`) show only in 3D. Detail: `PerfLadder` over
  rAF-interval p90 windows (stalls > 100 ms ignored, settles after entering 3D / resizes / tier changes)
  steps tier 0 (pixel ratio ≤ 2, PCF soft shadows 2048) → 1 (ratio 1, map 1024) → 2 (basic shadows 512, shaders
  recompiled, map disposed) → 3 (no shadows, plain wheels) → 4 (ratio 0.75). Every step down is a
  trial: unless the next windows are ≥ 10% faster it tries the next tier against the same baseline,
  and if none helps it goes back and never steps below that tier again, so it never settles on a tier
  slower than the one above; a step up that turns slow again pins that tier out of reach, so it never
  oscillates. No WebGL (or a lost context): `init3D()`
  fails cleanly, the page stays 2D, the 3D button gets `aria-disabled` and `#view3d-status`
  (`role="status"`) says why. Levels draw their path and corridor (flat decals just above the tiles),
  checkpoints (pending / done discs; the target is an open ring with a slim pillar and a halo) and the
  pace ghost, which fades near the camera and in the chase view shows only once it is clearly ahead of
  the robot (`ghostFade`), so nothing translucent sits between the chase camera and the robot. The STL model is cached in `rt-stl-model` only once accepted; a cache that fails to
  restore is removed. Test hooks: `__RT_NO_WEBGL`, `RT_3D_SIM_SLOW_MS`, `RT_3D_PIN_TIER`,
  `RT_3D_CAMERA_OVERRIDE` (`RT_3D_SIM_SLOW_MS` takes a number or one per tier); `RT3D.stats()` is a
  read-only summary (incl. where the robot and the next checkpoint project on screen). `switchMode()` and the touch sticks
  re-lay out through `relayout()` (ui.js), so the 3D canvas follows them.
- The driver coach is rule-based (`js/teleop/coach.js`), not an LLM. Reports persist to
  `driver.coachReports`. The report ends with ONE linked next step, `coachNextStep(report or scores,
  unlocked)` → `{ text, href }`, from the weakest reading under 75: stability → heading hold, turn precision,
  smoothness or collisions → precision park, recovery → reaction, strafe → Level 2 (a strafing level), a weak
  level group → its slowest open level; no reading → the furthest level open; nothing weak → `#daily`. It is
  shown, not stored (`tests/coach-next.test.js`).
- **Driver rating measures outcomes, not style.** Every level attempt appends a run record to
  `driver.runs` (`levelId, sessionId, completed, timeMs, pathAccuracy, collisions, atSpeedFraction,
  styleMetrics, physics, rated, timestamp`). `js/driver-rating.js` scores a run from time against par
  (`js/level-table.js`; par = 70, 1.5× par = 100, 0.5× par = 20), times `(pathAccuracy/100)^0.5`, minus
  5 per wall hit; a failed run is 0. The Overall Rating is the difficulty-weighted mean of each level's
  best 3 run scores over the last 5 sessions (`window.RT_RATING_SESSIONS` overrides), over levels with
  at least one completed run. Grades: S 95, A 85, B 75, C 65, D 50. Every run stores the physics it
  was driven at; a run is rated only if that matches `RT_LEVEL_TABLE.DEFAULT_PHYSICS` at rating time,
  so runs at moved sliders, or from an older physics model, stay stored but drop out of the rating.
  Par times are `simulated` (see the physics bullet below); replace with measured times when possible.
  With no rated level (`ratedLevels === 0`) every surface says "Not rated yet" and shows "—", never F or
  0 / 100 (TeleOp's Driver Report, the Report page, `report-templates.js`).
- **Style metrics are diagnostics.** Smoothness, stability, strafe, turn precision and recovery are
  sampled only at ≥ 60% of max speed and weighted by speed/max (`js/teleop/metrics.js`). Under 20% of
  moving time at speed they read "insufficient data" (`null` in `driver.stats`). Turn precision is
  overshoot: degrees the driver corrects back within 1.2 s of releasing a ≥ 60% turn, capped at the
  coast (0° → 100, 30°+ → 0). They appear under "Why" on the Report Card and never feed the rating.
  Wall hits are detected in `metrics.js` from the boundary clamp (impact ≥ 1.5 ft/s, once per contact,
  excused within reach of a checkpoint). `drive.js`, `robot.js`, `input.js`, `view3d.js` and the level
  paths were not changed for this.

## Testing
- `npm test` runs Playwright; `playwright.config.js` starts `tests/serve.js` on `http://127.0.0.1:5501` (its own port, so VS Code Live Server on 5500 never interferes).
  `npm run serve` starts the same server for manual use. `npm run test:unit` runs fixture tests.
- Two Playwright projects: `chromium` (every `*.spec.js` but `*.gl.spec.js`, headless, often without
  WebGL; `teleop-3d.spec.js` forces the fallback with `__RT_NO_WEBGL` and also checks whatever the
  browser does by itself) and `chromium-gl` (`*.gl.spec.js` only, launched
  with `--use-angle=swiftshader --enable-unsafe-swiftshader --ignore-gpu-blocklist`; each test skips
  with a message if WebGL is still missing). `npm test` runs both. `npm run test:gl` runs `chromium-gl`
  alone with `RT_GL_CAPTURE=1`, which also saves screenshots (every camera, both themes, 1280×720 and
  390×844, plus a "before" set rendered from the previous `view3d.js` via `git show`, `RT_BEFORE_REF`)
  and `frame-times.txt` (rAF p50/p90 per tier at 1× and 4× CDP CPU throttling; SwiftShader timings are
  only comparable with each other) under `test-results/v2.1-3d/`. Playwright's own artefacts go to
  `test-results/playwright/`, which it clears on every run.
- Grading regression sets, all under `tests/`: `java-structure.test.js` (parser incl. fuzz and a
  50 KB timing budget), `code-check.test.js` (every phase's good/bad/stuffed/deadcode/partial/renamed
  fixture in `fixtures/code-samples/` plus `labels.json` agreement ≥ 90%, lesson-snippet paste flagged,
  the never-executes source scan), `phase5-kit.test.js` (one-bug-fixed matrix must be diagonal),
  `grader.test.js` (theory fixtures + attacks + the paraphrase set, matcher and negation cases),
  `schema-import.test.js` (verified-without-proof downgrade, schema 6 theory fields, schema 7 practice), `quiz.spec.js`,
  and the MC-lock / hint-paste / restored-card cases in `curriculum.spec.js`. To run
  Playwright specs concurrently with `npm test`, use a scratch config that re-exports
  `playwright.config.js` with another port, an absolute `webServer.command` and `cwd`.
- Driver practice: `ghost.test.js`, `medals.test.js`, `drills.test.js`, `daily.test.js` (400 consecutive days
  clear), `coach-next.test.js`, `practice-isolation.test.js`, `store-quota.test.js`, and `practice.spec.js`
  (ghost + splits, medal targets at 360 px, every drill scripted, the daily challenge pinned with
  `RT_DAILY_DATE`, the coach link, export → import of all three collections).
- Tests navigate with `page.goto`, never by clicking sidebar links (the page transition can delay
  navigation; `tests/responsive.spec.js` is the one place that clicks links, to test the transition). Wait on app globals with `waitForFunction`, never on `networkidle`.

## Working style
- Small, reviewable diffs. One phase per branch/commit set, tagged on completion (`v2-phase-N`).
- When you remove a feature, remove its navigation entry, its page, its tests, and its CSS. No dead
  links, no orphan files.
- When something in the old codebase is unclear, read `git show v1-final:<path>`. The full history of
  how it works is in Ekansh's head and the old chat logs, not in comments — ask before guessing at intent.
- Update `AUDIT.md` as part of every phase, not at the end.
- Do not "improve" features outside the current phase's scope. Log ideas in `PLAN.md` under *Deferred*.

## Common gotchas
- **Unsaved page work.** A page whose work lives only on the page until the student saves it (Strategy's
  board, the Path Planner's path) sets `window.rtUnsaved = () => 'message' | ''`; the link handler in
  `js/sidebar.js` confirms before leaving and `store.js`'s `beforeunload` prompts on reload / close.
  "Save in tab" means `RTStore` (this tab); "Export to file" is the only thing that outlives the tab —
  keep the two words distinct in any new UI.
- **Dialogs** go through `window.rtDialog.open(backdrop, { labelledBy, focus, onClose })` / `.close()`
  (`js/sidebar.js`): role, `aria-modal`, focus in, Tab trapped, Esc, focus returned. The backdrop's CSS
  keeps it `visibility: hidden` while closed (delayed so the fade still plays). The closed sidebar is
  `inert`. `tests/responsive.spec.js` checks every page at every size for duplicate ids, unnamed
  buttons, unlabelled fields and exposed closed dialogs.
- **The export banner** is fixed to the bottom; while it shows, `--rt-notice-h` on `<html>` is its
  height and `body` pads by it (`css/global.css`), so locked-height pages size their wrapper from the
  body's content box (`height: calc(100% - 48px)`, TeleOp's `#app` 100%) and never sit under it.
- The page transition (`js/sidebar.js`) watches every `<a>` click — new navigation must use `<a href>`
  tags. It sets sessionStorage `rt-nav` (so `store.js`'s `beforeunload` does not prompt) and, only in
  browsers without View Transitions, delays navigation 160 ms; it skips modified clicks, other origins,
  `target` links, same-page hashes, links with a `download` attribute and `blob:` hrefs (used by Export).
- `store.js` and `schema.js` are loaded non-deferred in `<head>` so every later script can call
  `RTStore.get()` synchronously. Keep that order.
- The 3D view uses `overflow: visible` on canvas ancestors — don't add `overflow: hidden` to parents.
- `sessionStorage` (≈5 MB) is shared by `rt-state` and the STL cache; `RTStore.save()` has a quota
  fallback chain. Don't add large blobs to state.
- `beforeunload` prompts only when state is dirty **and** `rt-nav` is not set (in-app navigation sets it).

## What "done" looks like

A static site that can be deployed to any static host, that a school IT admin can verify in ten minutes
by opening DevTools → Network, using the app for a full session, and seeing zero requests that contain
student input. Everything a student does lives in their browser tab or in a `.json` file they chose to
download.
