# Curriculum audit: Pedro Pathing and Ivy, November 2026

Checked on 2026-11-29 against the live pedropathing.com docs and the published Maven artifacts.

**The claim was that the curriculum is a couple of versions out of date. It is not.** Every API the
lessons, the Phase 5 program, the code checker and the path planner use is still in the live docs and
in the current releases (Pedro Pathing 3.0.2, Ivy 1.1.1). The only version the lessons pin, Ivy
`com.pedropathing.ivy:pedro:1.1.1`, is still the newest. Pedro did ship 3.0.1 and 3.0.2, and the
tuning library went from 1.0.0 to 1.0.3, after our docs copy was taken. That is probably where the
claim came from. The lessons pin neither, and neither release renamed or removed anything we teach.

The docs copy in `Docs-master/` matches upstream commit `a9dccd3` of 2026-09-12. Since then
upstream changed 7 files in the Pedro Pathing docs (one of them a new page) and 3 images, and
nothing in the Ivy docs. One change was approved in advance and is done on this branch: a `hold()`
example in Advanced 1, with code-checker support (`rules-4`). The rest are small changes that need
your sign-off. Only one of them fixes something a lesson says that is no longer true (row 24, the
Maven repository sentence):

| Delta | Size | Proposed action |
|---|---|---|
| Row 13: docs now recommend the automated **Odometry Test** after localizer tuning | 1 sentence | Mention it in `tuning-process` step 2 |
| Row 24: `repo.dairy.foundation` no longer hosts Pedro or Ivy; Maven Central does | 1 sentence | Reword the "Installing Ivy" parenthesis |
| Row 27: Pedro 3.0.1 fixed how `mirrorX`/`mirrorY` turn headings | 1 sentence | Capstone brief: "use Pedro 3.0.1 or newer" |
| Row 6: new docs page on per-path constants (`path.with(...)`) | optional | Leave out, or add one sentence |
| Row 25: the checker does not know 5 documented Ivy helpers (a gap from before the snapshot, not an upstream change) | small code change | Add them to the checker's name list (`rules-5`) |
| Row 31: `Docs-master/` is 15 commits behind (10 that change files) | copy files | Refresh the copy to `9889608` |

**Decision (Ekansh, 2026-11-30):** rows 13, 24, 27 and 6 are applied in `js/curriculum/lessons.js`.
Row 25 (five more Ivy names in the checker) and row 31 (refreshing `Docs-master/`) are not applied.

## Lesson by lesson

"Live docs" means `content/docs/{pathing,ivy}` at upstream `9889608` (2026-11-09). Where the docs are
silent, the Pedro 3.0.2 and Ivy 1.1.1 source jars from Maven Central settled the question (read, not
run).

| lesson section | API/version in lesson | API/version in live docs | action |
|---|---|---|---|
| 1. Phase 4 `pedro-pathing` | Inches, origin bottom-left, +x right, +y up, heading 0 = +x, counter-clockwise | Same (`reference/coordinates.mdx` text unchanged). The diagram was redrawn for BIOBUZZ on 2026-10-24: a 141.5 × 141.5 in field, centre (70.75, 70.75) | none. The path planner already uses 141.5 in (schema 5) |
| 2. Phase 4 `pedro-pathing` | `PoseFactory.degrees()`, `p.of(x, y, heading)` | Same (`pose-creation.mdx`, `reference/posefactory.mdx` unchanged); `degrees()` still in 3.0.2 | none |
| 3. Phase 4 `pedro-pathing` | `line(a, b)`, `curve(a, control…, b)`, `through()`, `path(p1, p2)` from static `Paths` | Same (`path-creation.mdx` unchanged) | none |
| 4. Phase 4 `pedro-pathing` | `.linear(a, b)`, `.constant(pose)`, `.tangent()` (default), `.facingPoint(pose)` | Same (`reference/interpolation.mdx` unchanged) | none |
| 5. Phase 4 `pedro-pathing` | `Constants.create(hardwareMap)` returns the `Follower` (drivetrain + localizer + Foresight) | Same | none |
| 6. Phase 4 `pedro-pathing` / `tuning-process` | Not taught: per-path constant overrides | New page `guide/modifiers.mdx` (2026-10-02): `path.with(Constants.foresightConfig.maxPathSpeed.at(0.8), …)` overrides constants for one path. The API itself already existed in 3.0.0 | Optional: one sentence plus a one-line example ("slow one path down without retuning"). Not needed for any deliverable |
| 7. Phase 4 `follower-rules` | `Scheduler.reset()` in `init()`, `schedule(follow(follower, path))` in `start()`, `Scheduler.execute()` next to `follower.update()` in `loop()` | Same (`path-following.mdx`, `auto-usage.mdx`) | none |
| 8. Phase 4 `follower-rules` | `follow()` finishes on its own when the follower stops tracking the path | Same wording (`ivy/pedro-commands.mdx`: when `follower.following()` becomes false). Ivy 1.1.1 source: `setDone(follower::atParametricEnd)`, which is true once the robot reaches the end of the path or stops following it | none |
| 9. Phase 4 `follower-rules` | Rules 1–6: `update()` once per loop, `execute()` once, `reset()` in init, `setPose()` before START, no `manual()` while following, always chain an interpolation | Same | none |
| 10. Phase 4 `follower-rules` | Telemetry: `follower.pose().x()/.y()/.heading()`, `follower.mode()` | Same (`follow-state.mdx` unchanged: FOLLOW / HOLD / MANUAL / IDLE) | none |
| 11. Phase 4 `follower-rules` | Example poses `startPose`, `scorePose` | `auto-usage.mdx` renamed its example poses `startToScore` → `scorePose` and `park` → `parkPose` (2026-09-18/20) so they no longer clash with the path methods' names | none. The lessons already use `scorePose` |
| 12. Phase 4 `tuning-process` | AutoTune at `http://192.168.43.1:10158`; order Drivetrain → Localization → Foresight → Tests | Same. The tuning page now embeds a tuning video (2026-10-23) | none |
| 13. Phase 4 `tuning-process` (step 2 and the MC check) | "Run the Localization Test: driving forward must increase x, strafing left must increase y"; MC answer "run the Localization Test" | `tuning/test.mdx` (2026-11-09) adds the **Odometry Test**, which drives forward, left and counter-clockwise by itself, as the recommended quick check after tuning the localizer. The Localization Test stays, for inspecting one movement or diagnosing a failed Odometry Test. The test has been in the Quickstart since 2026-09-12 | **Proposed:** in step 2, "run the Odometry Test; if it fails, use the Localization Test to see which move is wrong". The MC check stays correct as written |
| 14. Phase 4 `tuning-process` | Line Test (48 in out and back), then Curved Test | Same (also Hold, Pose, Driving and Interpolation tests) | none |
| 15. Phase 4 `tuning-process` | `Constants.java`: `MecanumConfig` names and directions, `PinpointConfig` name, offsets and directions, `ForesightConfig`, `create()` | Same. The docs also set `c.manualBrakeMode.set(true)`, which was already there in our copy and is the default. The only change since then is a missing code fence fixed on 2026-09-18 | none |
| 16. Phase 4 static copy (`pages/curriculum.html` ~L381–413) and deliverables (~L463–521) | "Pedro Pathing 3 feeds that pose to its follower, which drives `line()` and `curve()` paths…"; "Constants.java tuned with AutoTune"; A1 "rebuild it as Ivy commands" | Consistent | none |
| 17. Not taught (Phase 1–2 TeleOps drive the motors directly) | — | `teleop-usage.mdx` adds `ManualDrive.driveOrHold(follower, …)` (2026-09-19; Pedro 3.0.1+): holds position when the sticks are released | none. Rule 5 in `follower-rules` ("never call `follower.manual()` while a path runs") is still right |
| 18. Advanced 1 "Commands" | `start()/execute()/done()/end(endCondition)`; `Command.build()` with `setStart/setExecute/setDone/setEnd`; `.requiring()` | Same (no Ivy page changed; checked against the Ivy 1.1.1 source) | none |
| 19. Advanced 1 "Scheduler" | Static `schedule()`, `Scheduler.execute()`, `Scheduler.reset()`, `cmd.cancel()` | Same | none |
| 20. Advanced 1 "Composition" | `sequential/parallel/race/deadline`, `.then()/.with()`, `instant/waitMs/waitUntil/infinite`, `.until()/.unless()`, no timeout decorator | Same | none |
| 21. Advanced 1 "Requirements and Priorities" | InterruptedBehavior `END/SUSPEND`, BlockedBehavior `CANCEL/QUEUE`, ConflictBehavior `OVERRIDE/QUEUE/CANCEL` | Same | none |
| 22. Advanced 1 "Pedro Commands" | `hold()` mentioned in prose only, and the checker did not know the name | Docs unchanged: `hold(follower)` / `hold(follower, pose)`. Ivy 1.1.1 source: `hold(follower, pose)` is `instant(() -> follower.hold(pose))`, so it finishes at once and the follower keeps holding until it gets a new path or manual input. `hold(follower)` reads the pose when the command is built | **Done on this branch (approved):** code example and corrected prose; checker `rules-4` accepts `hold` and never counts it as a followed path |
| 23. Advanced 1 "Installing Ivy" | `implementation 'com.pedropathing.ivy:pedro:1.1.1'` | Same (`ivy/index.mdx`); 1.1.1 is the latest on Maven Central (2026-09-10) | none |
| 24. Advanced 1 "Installing Ivy" | "(the `repo.dairy.foundation` repository is already there for Pedro)" | The docs' install page still says to add `https://repo.dairy.foundation/releases/`, but that repository returns 404 for everything under `com/pedropathing` (checked 2026-11-29). Pedro and Ivy come from **Maven Central**, which the Quickstart's `build.dependencies.gradle` lists first (`mavenCentral()`) | **Proposed:** "Pedro and Ivy are published on Maven Central (`mavenCentral()` is already in the Quickstart's `build.dependencies.gradle`)" |
| 25. Advanced 1 deliverable checker (`js/curriculum/code-rules.js` `DSL`) | Known Ivy/Pedro names: `line, curve, through, path, follow, hold, schedule, sequential, parallel, race, deadline, instant, waitMs, waitUntil, infinite, conditional, lazy` | The (unchanged) Ivy docs also document `branch`, `match`, `repeat`, `loop`, `onInterrupt` | **Proposed (`rules-5`):** add them. Without a wildcard static import a student who uses one is told it is undeclared, the same bug `hold` had. This gap predates the snapshot |
| 26. Phase 5 kit (`js/curriculum/phase5-kit.js`) | Imports `PoseFactory`, `Follower`, `Scheduler`, `Pose`, `Path`, `Paths.*`, `PedroCommands.follow`; one seeded bug is an inverted `isBusy()` | All present in 3.0.2 / Ivy 1.1.1. Pedro 3.0.2 made `isBusy()` false in IDLE and MANUAL mode; that does not change it while following, which is where the kit uses it. Docs still say `!follower.isBusy()` means "finished" | none |
| 27. Capstone brief and checker (`capAlliance`) | "Alliance mirroring — one codebase for both sides (a mirrored PoseFactory)"; credits `mirrorX/mirrorY` | `posefactory.mdx` unchanged, but Pedro **3.0.1** changed the heading math: `mirrorX` now turns heading θ into 180° − θ and `mirrorY` into −θ. 3.0.0 used −θ and θ, which is wrong for a reflection. 3.0.1 also adds `rotateAround` and `mirrorAroundPoint` | **Proposed:** one line in the Capstone brief: "Use Pedro 3.0.1 or newer (the Quickstart ships 3.0.2); 3.0.0 mirrored headings incorrectly." No checker change |
| 28. Code checker legacy lists (`LEGACY_PEDRO`, `LEGACY_COMMANDS`) | Pedro 2 / FTCLib names | Between 3.0.0 and 3.0.2 no public name the lessons use was renamed or removed (source diff of `core` and `revhub`) | none |
| 29. Path planner (`js/pathplanner/codegen.js`) | `PoseFactory.degrees()`, `line/curve(...).linear(a, b)`, `path(...)`, `routine(Follower)` = `sequential(follow(...), instant(...), waitMs(...))`; imports `Paths.*`, `Commands.*`, `Groups.*`, `PedroCommands.*`, `PoseFactory`, `Follower`, `Command`, `Pose`, `Path`; 141.5 in field | All present in 3.0.2 / Ivy 1.1.1; the docs diagram now shows the same 141.5 in field | none |
| 30. Versions (all lessons) | Pedro and tuning versions not pinned; Ivy 1.1.1 | Docs install snippet: `com.pedropathing:revhub:<latest release>` = 3.0.2 and `com.pedropathing:tuning:1.0.0` (stale in the docs; the Quickstart and Maven have 1.0.3) | none. Optional: when row 24 is edited, name the versions the curriculum was checked against (revhub 3.0.2, tuning 1.0.3, Ivy 1.1.1) |
| 31. Reference copy (`Docs-master/`) | Upstream `a9dccd3` (2026-09-12) | Upstream `9889608` (2026-11-09): 7 content files and 3 images differ (listed below) | **Proposed:** copy `content/` and the three `public/docs/fieldcoordinates*.png` from `9889608`. No lesson depends on the changed pages |

## What was compared

### Docs repository

- Upstream: <https://github.com/Pedro-Pathing/Docs>, branch `master`. `Docs-master/` names it in
  `app/layout.config.tsx` (`githubUrl`), and its `CNAME` is `pedropathing.com`. Checked by content:
  `Docs-master/content` is byte-identical to upstream `a9dccd3` ("Ivy implementation fix",
  2026-09-12 20:21 −0500), and every file outside `content/` and `public/` is identical to the live
  `HEAD`. R-Tracker committed the copy on 2026-09-22 (`5176abc`).
- Live `HEAD`: `9889608` (2026-11-09, merge of PR #98), shallow-cloned on 2026-11-29.
- Commits after `a9dccd3` that touch `content/` or `public/` (merge commits `1a42c08`, `bcb29b9`,
  `9bc47c1` and `9889608` change nothing themselves):

| Commit | Date | Change | File |
|---|---|---|---|
| `8e3d7bd` | 2026-09-18 | add missing end of code block (#88) | `pathing/tuning/constants.mdx` |
| `b21029d` | 2026-09-18 | rename `startToScore` pose to `scorePose` (#86) | `pathing/guide/auto-usage.mdx` |
| `2815fdc` | 2026-09-18 | "update to ivy 1.1.1" (#85); empty, the docs already said 1.1.1 | — |
| `0c3cd18` | 2026-09-19 | add `driveOrHold()` documentation (#90) | `pathing/guide/teleop-usage.mdx` |
| `4fe8475` | 2026-09-20 | fix syntax in complete auto example (`park` → `parkPose`) | `pathing/guide/auto-usage.mdx` |
| `dfd7b81`, `ddba176` | 2026-10-02 | new "Modifying Constants" page | `pathing/guide/modifiers.mdx`, `pathing/guide/meta.json` |
| `886d68c` | 2026-10-23 | embed tuning video | `pathing/tuning/index.mdx` |
| `73babd7`, `edce0da` | 2026-10-24 | BIOBUZZ coordinate diagrams | `public/docs/fieldcoordinates{,-light,-dark}.png` |
| `bb49208` | 2026-11-09 | Odometry Test | `pathing/tuning/test.mdx` |

- `content/docs/ivy`: no changes.

### Maven

`repo.dairy.foundation/releases/com/pedropathing/…/maven-metadata.xml` returned **404 for every
artifact**. That repository's index (`/api/maven/details/releases/com`) lists only `acmerobotics`,
`bylazar` and `qualcomm`. The same metadata files on Maven Central (`repo1.maven.org/maven2`):

| Artifact | Latest | Versions (upload date) | Where it matters |
|---|---|---|---|
| `com.pedropathing.ivy:pedro` | **1.1.1** | 1.0.1 (07-10), 1.1.0 (09-10), 1.1.1 (09-10) | The version the lessons pin; current |
| `com.pedropathing.ivy:core` | 1.1.1 | 1.0.1, 1.1.0, 1.1.1 | Pulled in by `ivy:pedro` |
| `com.pedropathing:revhub` | **3.0.2** | 3.0.0 (09-10), 3.0.1 (09-18), 3.0.2 (10-16) | Docs install page and Quickstart |
| `com.pedropathing:core` | 3.0.2 | 2.0.2 … 2.1.2, 3.0.0 (09-10), 3.0.1 (09-18), 3.0.2 (10-16) | Pulled in by `revhub` |
| `com.pedropathing:tuning` | **1.0.3** | 1.0.0 (09-10), 1.0.1 (09-18), 1.0.2 (10-06), 1.0.3-beta.1 (10-09), 1.0.3 (10-30) | Docs install page says 1.0.0; Quickstart 1.0.3 |
| `com.pedropathing:ftc` | 2.1.2 | 2.0.2 … 2.1.2 (last 2026-05-07) | Pedro 2 only; not used |
| `com.pedropathing:telemetry` | 1.0.0 | 1.0.0 (2025-09-27) | Not used |
| `com.pedropathing.ivy:ivy` | 1.0.0 | 0.0.1, 1.0.0 (2026-04-09) | Ivy before the core/pedro split; not used |

The latest GitHub release of Pedro-Pathing/PedroPathing, which the docs' install snippet reads, is
`v3.0.2` (2026-10-16). Release notes:
- 3.0.1 (2026-09-18): path-completion fix, Pinpoint IMU calibration delay, `PoseFactory` with
  explicit angle units and more mirroring options, `driveOrHold()`.
- 3.0.2 (2026-10-16): controller, integral, piecewise-heading, OctoQuad and FusionLocalizer fixes;
  vector/matrix/twist/velocity API.

The Quickstart (`Pedro-Pathing/Quickstart`, `master` on 2026-11-29) pins `com.pedropathing:revhub:3.0.2`
and `com.pedropathing:tuning:1.0.3`, with `mavenCentral()` and `repo.dairy.foundation` as
repositories.
