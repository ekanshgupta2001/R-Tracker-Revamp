// Driver practice end to end (schema 7): the personal-best ghost and splits, medal
// targets, the Drills tab, the daily challenge and the coach's next step. Practice
// never touches driver.runs, driver.levels, stars, unlocks or the rating.
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import { loadSchema, readState, openSidebar } from './helpers/state.js';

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
