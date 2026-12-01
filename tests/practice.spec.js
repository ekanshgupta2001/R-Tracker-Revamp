// Driver practice end to end (schema 7): the personal-best ghost and splits, medal
// targets, the Drills tab, the daily challenge and the coach's next step. Practice
// never touches driver.runs, driver.levels, stars, unlocks or the rating.
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { loadSchema, readState, openSidebar } from './helpers/state.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const S = loadSchema();

async function openTeleop(page, errors, hash = '') {
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('dialog', d => d.accept());
  await page.goto('/pages/teleop.html' + hash, { waitUntil: 'load' });
  await page.waitForFunction(() => window.RTStore && RTStore.ready && typeof startCountdown === 'function' && window.RTGhost && window.RT_LEVEL_TABLE);
}

// Level 1 "Straight Shot": W drives up the west lane from (-4,-4) to (-4,4).
async function driveLevel1(page, viaRetry) {
  if (viaRetry) await page.locator('#result-card button', { hasText: 'Retry' }).click();
  else {
    await page.click('#tab-levels');
    await page.locator('#lvl-list .lvl-card').first().click();
    await page.click('#ready-begin');
  }
  await page.waitForFunction(() => lvl.phase === 'attempt', null, { timeout: 10000 });
  await page.keyboard.down('KeyW');
  await page.waitForFunction(() => lvl.phase === 'result' || lvl.phase === 'fail', null, { timeout: 8000 });
  await page.keyboard.up('KeyW');
  return page.evaluate(() => lvl.phase);
}

test('personal best: a level run stores its trace; the next run races its ghost and shows the split', async ({ page }) => {
  test.setTimeout(60000);
  const errors = [];
  await openTeleop(page, errors);
  expect(await driveLevel1(page, false)).toBe('result');
  let s = await readState(page);
  const run = s.driver.runs[0];
  const trace = s.driver.traces['1'];
  expect(S.isTrace(trace), JSON.stringify(trace)).toBe(true);
  expect(trace.ms).toBe(run.timeMs);
  expect(trace.rs).toBe(18);
  expect(trace.cp.length).toBe(1);
  expect(trace.q.length / 3).toBeGreaterThanOrEqual(Math.floor(run.timeMs / 100));
  await expect(page.locator('#rc-stats')).toContainText('Personal best saved');

  // the second run: the ghost toggle is offered, the ghost runs, the split comes at the finish
  await page.locator('#result-card button', { hasText: 'Retry' }).click();
  await page.waitForFunction(() => lvl.phase === 'attempt', null, { timeout: 10000 });
  await expect(page.locator('#ghost-toggle')).toBeVisible();
  await expect(page.locator('#ghost-toggle')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#ap-best')).toHaveText((trace.ms / 1000).toFixed(2) + 's');
  expect(await page.evaluate(() => { const p = pbGhostPose(); return p && [p.x, p.rs]; })).toEqual([-4, 18]);
  await page.keyboard.down('KeyW');
  await page.waitForFunction(() => lvl.phase === 'result', null, { timeout: 8000 });
  await page.keyboard.up('KeyW');
  await expect(page.locator('#hud-split')).toHaveText(/^CP 1 [+−±]\d\.\d s$/);
  await expect(page.locator('#split-live')).toHaveText(/^Checkpoint 1: .*(behind|ahead of|level with) your best\.$/);
  await expect(page.locator('#rc-stats')).toContainText('vs best run');
  s = await readState(page);
  expect(s.driver.runs.length).toBe(2);
  expect(s.driver.traces['1'].ms).toBe(Math.min(trace.ms, s.driver.runs[1].timeMs));
  expect(errors).toEqual([]);
});

test('splits mid-level: the HUD chip and the attempt panel show it; the toggle hides the ghost, not the splits', async ({ page }) => {
  const errors = [];
  await openTeleop(page, errors);
  // Level 3 "L-Shape" (start, (-4,3.5), (4,3.5)) with a stored best that reached checkpoint 1 at 1.5 s
  await page.evaluate(() => {
    RTStore.update(s => { s.driver.traces['3'] = { v: 1, ms: 4200, rs: 18, q: [-80, -80, 0, 0, 30, 0, 0, 30, 0], cp: [1500, 4200], at: Date.now() }; });
    switchMode('levels');
    completedLevels[2] = { stars: [true, false, false], time: 1, accuracy: 1 };
    startLevel(3);
  });
  await page.click('#ready-begin');
  await page.waitForFunction(() => lvl.phase === 'attempt', null, { timeout: 10000 });
  await expect(page.locator('#hud-split')).toBeHidden();
  await page.waitForFunction(() => lvl.elapsed > 0.2);
  await page.evaluate(() => { bot.x = -4; bot.y = 3.5; });           // reach checkpoint 1
  await page.waitForFunction(() => lvl.nextCp === 2);
  const t = await page.evaluate(() => lvl.cpTimes[0]);
  const want = await page.evaluate(ms => RTGhost.split(ms - 1500).text, t);
  await expect(page.locator('#hud-split')).toBeVisible();
  await expect(page.locator('#hud-split')).toHaveText('CP 1 ' + want);
  await expect(page.locator('#hud-split')).toHaveClass(/split-ahead/);
  await expect(page.locator('#ap-split')).toHaveText('CP 1 ' + want);
  await expect(page.locator('#split-live')).toContainText('Checkpoint 1:');
  // the chip is readable at a glance: inside the field, on the bottom edge
  const field = await page.locator('#c').boundingBox(), chip = await page.locator('#hud-split').boundingBox();
  expect(chip.x + chip.width).toBeLessThanOrEqual(field.x + field.width);
  expect(chip.y + chip.height).toBeLessThanOrEqual(field.y + field.height);
  expect(await page.evaluate(() => !!pbGhostPose())).toBe(true);
  await page.click('#ghost-toggle');
  await expect(page.locator('#ghost-toggle')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('#ghost-toggle .gt-state')).toHaveText('Off');
  expect(await page.evaluate(() => pbGhostPose())).toBeNull();
  await expect(page.locator('#hud-split')).toBeVisible();
  await page.click('#ghost-toggle');
  expect(await page.evaluate(() => !!pbGhostPose())).toBe(true);
  expect(errors).toEqual([]);
});

test('medal targets: the ready card lists all three with the accuracy each needs; the HUD lights the best one still reachable', async ({ page }) => {
  const errors = [];
  await page.setViewportSize({ width: 360, height: 740 });
  await openTeleop(page, errors);
  await page.click('#tab-levels');
  await page.locator('#lvl-list .lvl-card').first().click();          // level 1: 4 s limit
  const rm = page.locator('#ready-medals .rm');
  await expect(rm).toHaveCount(3);
  await expect(rm.nth(0)).toHaveText(/Gold\s*≤ 2\.0 s\s*95% on the line/);
  await expect(rm.nth(1)).toHaveText(/Silver\s*≤ 2\.6 s\s*85% on the line/);
  await expect(rm.nth(2)).toHaveText(/Bronze\s*finish in 4 s\s*any line/);
  await expect(page.locator('#ready-medals')).toHaveAttribute('role', 'list');
  await page.click('#ready-begin');
  await page.waitForFunction(() => lvl.phase === 'attempt', null, { timeout: 10000 });
  const hm = page.locator('#hud-medals .hm');
  await expect(page.locator('#hud-medals')).toBeVisible();
  await expect(hm.nth(0)).toHaveClass(/\bon\b/);
  await expect(hm.nth(0)).toContainText('Gold');
  await expect(hm.nth(0)).toContainText('95%');
  // readable at 360 px: the medal chip and the split chip stay on the field and apart
  await page.evaluate(() => { const c = document.getElementById('hud-split'); c.textContent = 'CP 1 −0.3 s'; c.className = 'hud-chip split-chip split-ahead'; c.hidden = false; });
  const field = await page.locator('#c').boundingBox(), m = await page.locator('#hud-medals').boundingBox(), sp = await page.locator('#hud-split').boundingBox();
  expect(m.x).toBeGreaterThanOrEqual(field.x);
  expect(sp.x + sp.width).toBeLessThanOrEqual(field.x + field.width);
  expect(m.x + m.width, 'medal chip and split chip do not overlap').toBeLessThanOrEqual(sp.x);
  expect(await page.locator('#hud-medals').evaluate(el => getComputedStyle(el).fontSize)).toBe('12px');
  await page.waitForFunction(() => lvl.elapsed > 2.05);
  await expect(hm.nth(1)).toHaveClass(/\bon\b/);
  await expect(hm.nth(0)).toHaveClass(/\bgone\b/);
  await page.waitForFunction(() => lvl.elapsed > 2.65);
  await expect(hm.nth(2)).toHaveClass(/\bon\b/);
  await expect(hm.nth(1)).toHaveClass(/\bgone\b/);
  expect(errors).toEqual([]);
});

// Put the robot somewhere, stopped (a perfect driver, scripted).
async function place(page, x, y, hdg) {
  await page.evaluate(([x, y, hdg]) => {
    bot.x = x; bot.y = y; if (hdg !== null) bot.hdg = hdg;
    bot.vx = bot.vy = bot.actualVx = bot.actualVy = bot.actualOmega = bot.vFwd = bot.vStr = 0;
    inputBuffer.length = 0;
  }, [x, y, hdg === undefined ? null : hdg]);
}
async function beginDrill(page, n) {
  await page.locator('#drill-list .drill-card').nth(n).click();
  await expect(page.locator('#ready-card')).toBeVisible();
  await expect(page.locator('#ready-level')).toHaveText('Drill · practice, never rated');
  await expect(page.locator('#ready-medals')).toBeHidden();
  await expect(page.locator('#ready-list-btn')).toHaveText('Drills');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => lvl.phase === 'attempt' && lvl.kind === 'drill', null, { timeout: 10000 });
}

test('drills: each one starts, completes with scripted input and stores a result, never a run, a star or a rating', async ({ page }) => {
  test.setTimeout(90000);
  const errors = [];
  await openTeleop(page, errors);
  const before = await readState(page);
  await page.click('#tab-drills');
  await expect(page.locator('#tab-drills')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#drills-sidebar')).toBeVisible();
  await expect(page.locator('#levels-sidebar')).toBeHidden();
  await expect(page.locator('#drill-list .drill-card')).toHaveCount(3);
  await expect(page.locator('#drill-list')).toContainText('No result yet');

  // Precision park: stop in each box at its heading
  await beginDrill(page, 0);
  await expect(page.locator('#hud-cp')).toHaveText('Round 1/3');
  for (let r = 0; r < 3; r++) {
    const b = await page.evaluate(() => parkBox(DRILLS['precision-park'], lvl.drill));
    await place(page, b.x + 0.05, b.y - 0.03, b.h + 2);
    await page.waitForFunction(n => lvl.phase === 'result' || lvl.drill.round > n, r, { timeout: 5000 });
  }
  await page.waitForFunction(() => lvl.phase === 'result');
  await expect(page.locator('#rc-title')).toHaveText(/^Score \d+$/);
  await expect(page.locator('#rc-stats')).toContainText('Parked 3/3');
  await expect(page.locator('#rc-delta')).toHaveText('Practice: drills never change your rating, stars or unlocks.');
  await expect(page.locator('#rc-stars')).toBeHidden();
  await expect(page.locator('#rc-next-btn')).toBeHidden();
  await page.locator('#result-card button', { hasText: 'Drills' }).click();

  // Heading hold: strafe right along the first lane (D), turn to face east, strafe up the second (W)
  await beginDrill(page, 1);
  await page.keyboard.down('KeyD');
  await page.waitForFunction(() => lvl.drill.leg === 1, null, { timeout: 8000 });
  await page.keyboard.up('KeyD');
  await place(page, 4, -4.25, 90);
  await page.keyboard.down('KeyW');
  await page.waitForFunction(() => lvl.phase === 'result', null, { timeout: 8000 });
  await page.keyboard.up('KeyW');
  await expect(page.locator('#rc-stats')).toContainText('Heading within ±5°');
  await page.locator('#result-card button', { hasText: 'Drills' }).click();

  // Reaction: for each target, push the stick toward it (the raw input is the reaction), then arrive
  await page.fill('#drill-seed-input', '4821');
  await page.locator('#drill-seed-input').press('Tab');
  await beginDrill(page, 2);
  expect(await page.evaluate(() => lvl.drill.seed)).toBe(4821);    // the seed typed in the panel
  const order = await page.evaluate(() => lvl.drill.order.slice());
  expect(order).toEqual(await page.evaluate(() => reactionOrder(4821, DRILLS.reaction)));
  for (let i = 0; i < 6; i++) {
    const t = await page.evaluate(() => { const d = lvl.drill, sp = DRILLS.reaction.spots[d.order[d.i]]; return { x: sp.x, y: sp.y }; });
    const key = Math.abs(t.x - (await page.evaluate(() => bot.x))) > Math.abs(t.y - (await page.evaluate(() => bot.y)))
      ? (t.x > await page.evaluate(() => bot.x) ? 'KeyD' : 'KeyA') : (t.y > await page.evaluate(() => bot.y) ? 'KeyW' : 'KeyS');
    await page.keyboard.down(key);
    await page.waitForFunction(() => lvl.drill.reactAt >= 0, null, { timeout: 3000 });
    await page.keyboard.up(key);
    await place(page, t.x, t.y);
    await page.waitForFunction(n => lvl.phase === 'result' || lvl.drill.i > n, i, { timeout: 5000 });
  }
  await expect(page.locator('#rc-stats')).toContainText('Reached 6/6');
  await expect(page.locator('#rc-stats')).toContainText('Seed 4821');

  const s = await readState(page);
  expect(s.driver.drills.map(d => d.drillId)).toEqual(['precision-park', 'heading-hold', 'reaction']);
  for (const d of s.driver.drills) {
    expect(S.isDrillResult(d), JSON.stringify(d)).toBe(true);
    expect(d.metrics.defaultPhysics).toBe(true);
    expect(d.sessionId).toMatch(/^s_/);
  }
  expect(s.driver.drills[2].metrics.seed).toBe(4821);
  expect(s.driver.drills[2].metrics.reactMs).not.toBeNull();
  expect(s.driver.drills[0].metrics.rounds).toBe(3);
  expect(s.driver.drills[1].metrics.completed).toBe(true);
  // practice never touches the rated record
  expect(s.driver.runs).toEqual(before.driver.runs);
  expect(s.driver.levels).toEqual(before.driver.levels);
  expect(s.driver.stats.overallRating).toBe(before.driver.stats.overallRating);
  expect(await page.evaluate(() => Object.keys(completedLevels).length)).toBe(0);
  await page.locator('#result-card button', { hasText: 'Drills' }).click();
  await expect(page.locator('#drill-list .drill-card').first()).toContainText(/Best \d+ · 1 run/);
  // Esc on the list goes back to Free Drive; L toggles Free Drive and Levels
  await page.keyboard.press('Escape');
  expect(await page.evaluate(() => appMode)).toBe('freedrive');
  await page.keyboard.press('KeyL');
  expect(await page.evaluate(() => appMode)).toBe('levels');
  await page.keyboard.press('KeyL');
  expect(await page.evaluate(() => appMode)).toBe('freedrive');
  expect(errors).toEqual([]);
});

// The daily challenge for a date, computed here in Node from the same files the page loads.
function challengeFor(date) {
  const sb = { window: {}, console };
  sb.window.window = sb.window;
  vm.createContext(sb);
  vm.runInContext('const FIELD_FT = 12;', sb);
  for (const f of ['js/teleop/robot.js', 'js/teleop/levels.js', 'js/teleop/daily.js']) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), sb);
  const { LEVELS, COLLISION_ZONES, LVL_ACC_TOL, LVL_CP_RADIUS } = vm.runInContext('({ LEVELS, COLLISION_ZONES, LVL_ACC_TOL, LVL_CP_RADIUS })', sb);
  const D = sb.window.RTDaily;
  const ch = D.challenge(date, LEVELS, COLLISION_ZONES, { tol: LVL_ACC_TOL, reach: LVL_CP_RADIUS + 0.5 });
  return JSON.parse(JSON.stringify({ ...ch, text: D.describe(ch) }));
}
async function openOn(browser, date) {
  const context = await browser.newContext();
  await context.addInitScript(d => { window.RT_DAILY_DATE = d; }, date);
  const page = await context.newPage();
  const errors = [];
  await openTeleop(page, errors);
  return { context, page, errors };
}

test('daily challenge: the same on every reload for a fixed date, different on another, and its best is stored without a rating', async ({ browser }) => {
  test.setTimeout(60000);
  const a = challengeFor('2026-12-01'), b = challengeFor('2026-12-02');
  expect(a.text).not.toBe(b.text);
  const { context, page, errors } = await openOn(browser, '2026-12-01');
  await page.click('#tab-levels');
  await expect(page.locator('#daily-card')).toHaveAttribute('data-date', '2026-12-01');
  await expect(page.locator('#daily-what')).toHaveText(a.text);
  await expect(page.locator('#daily-best')).toHaveText('Not played yet today.');
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => typeof startDaily === 'function' && window.RTDaily);
  await page.click('#tab-levels');
  await expect(page.locator('#daily-what')).toHaveText(a.text);

  // play it: the robot starts on the variant's first point, at the drawn heading
  const before = await readState(page);
  await page.click('#daily-play');
  await expect(page.locator('#ready-level')).toContainText("Today's challenge");
  await expect(page.locator('#ready-medals .rm')).toHaveCount(3);
  const start = await page.evaluate(() => ({ x: bot.x, y: bot.y, hdg: bot.hdg, kind: lvl.kind, path: lvl.def.path }));
  expect(start.kind).toBe('daily');
  expect(start.path).toEqual(a.path);
  expect([start.x, start.y]).toEqual([a.path[0].x, a.path[0].y]);
  expect(((start.hdg - a.startHdg) % 360 + 360) % 360).toBe(0);
  await page.click('#ready-begin');
  await page.waitForFunction(() => lvl.phase === 'attempt', null, { timeout: 10000 });
  await expect(page.locator('#hud-medals')).toBeVisible();
  for (let i = 1; i < a.path.length; i++) {           // a perfect driver: checkpoint to checkpoint
    await page.waitForTimeout(450);
    await page.evaluate(([x, y]) => { bot.x = x; bot.y = y; }, [a.path[i].x, a.path[i].y]);
    await page.waitForFunction(n => lvl.nextCp > n || lvl.phase !== 'attempt', i, { timeout: 4000 });
  }
  await page.waitForFunction(() => lvl.phase === 'result');
  await expect(page.locator('#rc-delta')).toHaveText('Daily challenge: practice only, never rated. A new one tomorrow.');
  await expect(page.locator('#rc-delta')).not.toContainText('Rating');
  await expect(page.locator('#rc-stars')).toBeHidden();
  await expect(page.locator('#rc-next-btn')).toBeHidden();
  let s = await readState(page);
  expect(s.driver.daily.length).toBe(1);
  const day = s.driver.daily[0];
  expect(S.isDailyEntry(day), JSON.stringify(day)).toBe(true);
  expect(day).toMatchObject({ date: '2026-12-01', levelId: a.levelId, variant: { xf: a.xf, startHdg: a.startHdg }, attempts: 1 });
  expect(day.best.timeMs).toBeGreaterThan(0);
  const best = day.best;
  // a second, failed attempt counts but keeps the best
  await page.locator('#result-card button', { hasText: 'Retry' }).click();
  await page.waitForFunction(() => lvl.phase === 'attempt' && lvl.kind === 'daily', null, { timeout: 10000 });
  await page.evaluate(() => finishLevel(false));
  s = await readState(page);
  expect(s.driver.daily[0].attempts).toBe(2);
  expect(s.driver.daily[0].best).toEqual(best);
  await page.locator('#fail-card button', { hasText: 'Levels' }).click();
  await expect(page.locator('#daily-best')).toContainText("Today's best");
  // never a run, a level result, a star, an unlock or a rating change
  expect(s.driver.runs).toEqual(before.driver.runs);
  expect(s.driver.levels).toEqual(before.driver.levels);
  expect(s.driver.stats.overallRating).toBe(before.driver.stats.overallRating);
  expect(await page.evaluate(() => Object.keys(completedLevels).length)).toBe(0);
  expect(errors).toEqual([]);
  await context.close();

  // another date draws another challenge
  const other = await openOn(browser, '2026-12-02');
  await other.page.click('#tab-levels');
  await expect(other.page.locator('#daily-what')).toHaveText(b.text);
  await other.page.click('#daily-play');
  expect(await other.page.evaluate(() => lvl.def.path)).toEqual(b.path);
  expect(other.errors).toEqual([]);
  await other.context.close();
});

test('the coach report ends with one linked next step that opens the drill; #drill-, #level- and #daily hashes open their mode', async ({ page }) => {
  const errors = [];
  await openTeleop(page, errors);
  // rated runs well inside par on levels 1–2, and a session whose heading wanders at speed
  await page.evaluate(() => {
    const phys = { ...RT_LEVEL_TABLE.DEFAULT_PHYSICS };
    RTStore.update(s => {
      [1, 2].forEach((id, i) => s.driver.runs.push({ levelId: id, sessionId: 's_seed', completed: true, timeMs: Math.round(RT_LEVEL_TABLE.get(id).parTimeMs * 0.75), pathAccuracy: 100, collisions: 0, atSpeedFraction: 0.8, styleMetrics: {}, physics: phys, rated: true, timestamp: Date.now() - 1000 + i }));
    });
    completedLevels[1] = { stars: [true, true, true], time: 1, accuracy: 1 };
    driverMetrics.totalInputs = 50;
    driverMetrics.style = Object.assign(newStyleAcc(), { movingMs: 10000, atSpeedMs: 8000, stabW: 100, stabGood: 40, jerkW: 100, jerkSum: 2, heavyW: 0 });
  });
  await page.evaluate(() => openDriverReport());
  await page.click('#tab-coach');
  const link = page.locator('#coach-next');
  await expect(link).toHaveAttribute('href', '#drill-heading-hold');
  await expect(link).toContainText('Next: the Heading hold drill');
  await expect(link).toContainText('stability 40%');
  expect(await page.locator('#an-coach-panel .coach-next').count(), 'one suggestion').toBe(1);
  // the next step is shown, never stored
  const stored = (await readState(page)).driver.coachReports.slice(-1)[0];
  expect(stored && 'nextStep' in stored).toBe(false);
  await link.click();
  await expect(page.locator('#analytics-backdrop')).not.toHaveClass(/open/);
  await page.waitForFunction(() => appMode === 'drills' && lvl.kind === 'drill' && lvl.id === 'heading-hold' && lvl.phase === 'ready');
  await expect(page.locator('#ready-title')).toHaveText('Heading hold');
  await expect(page.locator('#ready-begin')).toBeFocused();
  expect(await page.evaluate(() => location.hash)).toBe('');

  // the other hashes, on load and on hashchange
  await page.evaluate(() => { location.hash = '#daily'; });
  await page.waitForFunction(() => appMode === 'levels' && lvl.kind === 'daily' && lvl.phase === 'ready');
  await page.evaluate(() => { location.hash = '#level-2'; });
  await page.waitForFunction(() => appMode === 'levels' && lvl.kind === 'level' && lvl.id === 2);
  await page.evaluate(() => { location.hash = '#drill-reaction'; });
  await page.waitForFunction(() => appMode === 'drills' && lvl.id === 'reaction');
  await page.evaluate(() => { location.hash = '#drill-nonsense'; });
  await page.waitForTimeout(200);
  expect(await page.evaluate(() => [appMode, lvl.id, location.hash])).toEqual(['drills', 'reaction', '']);
  // arriving with a hash (rt-nav: an in-app hop, so the unsaved-progress prompt stays quiet)
  const hop = async url => { await page.evaluate(() => sessionStorage.setItem('rt-nav', '1')); await page.goto(url, { waitUntil: 'load' }); };
  await hop('/');
  await hop('/pages/teleop.html#drill-precision-park');
  await page.waitForFunction(() => typeof lvl !== 'undefined' && lvl.id === 'precision-park' && lvl.phase === 'ready');
  expect(await page.evaluate(() => [appMode, location.hash])).toEqual(['drills', '']);
  await hop('/');
  await hop('/pages/teleop.html#daily');
  await page.waitForFunction(() => typeof lvl !== 'undefined' && lvl.kind === 'daily' && lvl.phase === 'ready');
  expect(errors).toEqual([]);
});

test('export → clear → import restores the personal-best traces, drill results and daily days', async ({ page }) => {
  const errors = [];
  await openTeleop(page, errors);
  await page.evaluate(() => {
    RTStore.update(s => {
      s.driver.traces['1'] = { v: 1, ms: 1650, rs: 18, q: [-80, -80, 0, 0, 7, 0, 0, 7, 1], cp: [1650], at: Date.now() };
      s.driver.traces['4'] = { v: 1, ms: 9100, rs: 20, q: [-80, -80, 0, 0, 9, -3], cp: [2500, 4800, 7000, 9100], at: Date.now() - 5 };
      s.driver.drills.push({ drillId: 'reaction', score: 71, metrics: { seed: 4821, reached: 6, targets: 6, reachMs: 1900, reactMs: 310, collisions: 0, defaultPhysics: true }, sessionId: 's_x', timestamp: Date.now() });
      s.driver.daily.push({ date: '2026-12-01', levelId: 7, variant: { xf: 'rot180', startHdg: 90 }, attempts: 3, best: { timeMs: 8400, pathAccuracy: 93, collisions: 0 }, lastPlayed: Date.now() });
    });
  });
  const before = await readState(page);
  await openSidebar(page);
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#sb-export-btn')]);
  const text = fs.readFileSync(await dl.path(), 'utf8');
  const file = JSON.parse(text);
  expect(file.schemaVersion).toBe(S.SCHEMA_VERSION);
  expect(file.driver.traces).toEqual(before.driver.traces);
  await page.evaluate(() => RTStore.clear());
  const cleared = await readState(page);
  expect([Object.keys(cleared.driver.traces).length, cleared.driver.drills.length, cleared.driver.daily.length]).toEqual([0, 0, 0]);
  const reloaded = page.waitForEvent('load');
  await page.setInputFiles('#sb-import-file', { name: dl.suggestedFilename(), mimeType: 'application/json', buffer: Buffer.from(text) });
  await reloaded;
  await page.waitForFunction(() => window.RTStore && RTStore.ready && RTStore.get().driver.drills.length === 1);
  const after = await readState(page);
  for (const k of ['traces', 'drills', 'daily']) expect(after.driver[k], k).toEqual(before.driver[k]);
  // and the page uses them: the level 1 ghost is back
  await page.evaluate(() => { switchMode('levels'); startLevel(1); });
  await expect(page.locator('#ready-pb')).toHaveText('Your best: 1.65s. Its ghost drives with you.');
  expect(errors).toEqual([]);
});
