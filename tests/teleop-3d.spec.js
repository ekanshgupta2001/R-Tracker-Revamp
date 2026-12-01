// TeleOp 3D view, in the default (headless, usually WebGL-less) browser: the 2D
// fallback when WebGL is missing (forced with window.__RT_NO_WEBGL, and whatever this
// browser does by itself), the V / C keys, the camera buttons' visibility, and the
// alliance preference (meta.teleopAlliance in rt-state). The rendered scene itself is
// tested in tests/teleop-3d.gl.spec.js (project chromium-gl, software WebGL).
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import { loadSchema, readState, openSidebar } from './helpers/state.js';

async function openTeleop(page) {
  await page.goto('/pages/teleop.html', { waitUntil: 'load' });
  await page.waitForFunction(() => window.RT3D && typeof cvsSize === 'number' && window.RTStore && RTStore.ready);
}

async function expectFallback(page, errors) {
  await expect(page.locator('#c')).toBeVisible();
  await expect(page.locator('.view-btn[data-mode="3d"]')).toHaveAttribute('aria-disabled', 'true');
  await expect(page.locator('.view-btn[data-mode="2d"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#view3d-status')).toHaveText(/^3D view unavailable: .+ Showing the 2D field\.$/);
  await expect(page.locator('#view3d-status')).toHaveAttribute('role', 'status');
  await expect(page.locator('#cam-toggle')).toBeHidden();
  const s = await page.evaluate(() => ({ mode: window.view3dMode, stats: RT3D.stats(), canvases: document.querySelectorAll('.renderer3d').length }));
  expect(s.mode).toBe('2d');
  expect(s.stats.state).toBe('unavailable');
  expect(s.canvases).toBe(0);
  expect(errors).toEqual([]);
}

test('no WebGL (forced): the 2D field stays, the 3D button says why, repeated clicks are safe', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => { window.__RT_NO_WEBGL = true; });
  await openTeleop(page);
  await expect(page.locator('.view-btn[data-mode="3d"]')).not.toHaveAttribute('aria-disabled', 'true');   // nothing is tried before a click
  await page.click('.view-btn[data-mode="3d"]');
  await expectFallback(page, errors);
  // aria-disabled keeps it focusable and clickable (Playwright calls it "not enabled", hence force)
  await page.click('.view-btn[data-mode="3d"]', { force: true });
  await page.keyboard.press('KeyV');
  expect(await page.evaluate(() => setViewMode('3d'))).toBe(false);
  await expectFallback(page, errors);
  // the 2D simulation carries on
  const y0 = await page.evaluate(() => bot.y);
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(500);
  await page.keyboard.up('KeyW');
  expect(await page.evaluate(() => bot.y)).toBeGreaterThan(y0 + 0.3);
});

test('3D in this browser as it is: it either opens or falls back cleanly', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await openTeleop(page);
  const hasGL = await page.evaluate(() => { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); });
  test.info().annotations.push({ type: 'webgl', description: hasGL ? 'available: the 3D view opens' : 'unavailable: the 2D fallback is tested' });
  await page.click('.view-btn[data-mode="3d"]');
  if (!hasGL) {
    await expectFallback(page, errors);
    await page.click('.view-btn[data-mode="3d"]', { force: true });
    await expectFallback(page, errors);
    return;
  }
  await page.waitForFunction(() => RT3D.stats().state === 'ready');
  await expect(page.locator('.renderer3d')).toBeVisible();
  await expect(page.locator('#c')).toBeHidden();
  await expect(page.locator('#cam-toggle')).toBeVisible();
  await page.click('.view-btn[data-mode="2d"]');
  await expect(page.locator('#c')).toBeVisible();
  await expect(page.locator('#cam-toggle')).toBeHidden();
  expect(errors).toEqual([]);
});

test('V and C reach the 3D view; Ctrl/Cmd/Alt + V/C and keys typed into a field do not', async ({ page }) => {
  await openTeleop(page);
  await page.evaluate(() => {
    window.__keys3d = [];
    window.toggleViewMode = () => window.__keys3d.push('V');
    window.cycleCameraMode = () => window.__keys3d.push('C');
    document.activeElement && document.activeElement.blur();
  });
  await page.keyboard.press('KeyV');
  await page.keyboard.press('KeyC');
  for (const k of ['Control+KeyC', 'Control+KeyV', 'Meta+KeyC', 'Meta+KeyV', 'Alt+KeyC', 'Alt+KeyV']) await page.keyboard.press(k);
  await page.focus('#s-ms');                 // a slider in the panel
  await page.keyboard.press('KeyV');
  await page.keyboard.press('KeyC');
  expect(await page.evaluate(() => window.__keys3d)).toEqual(['V', 'C']);
  // both keys are in the help list
  const help = await page.locator('.kbd-panel').textContent();
  expect(help).toMatch(/V\s*— Switch 2D \/ 3D view/);
  expect(help).toMatch(/C\s*— 3D camera: orbit, chase, driver/);
});

test('the camera buttons are hidden in 2D and carry pressed states', async ({ page }) => {
  await openTeleop(page);
  await expect(page.locator('#cam-toggle')).toBeHidden();
  await expect(page.locator('.cam-btn')).toHaveCount(3);
  await expect(page.locator('.cam-btn[data-cam="orbit"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.cam-btn[data-cam="chase"]')).toHaveAttribute('aria-pressed', 'false');
  // C in 2D does nothing
  await page.keyboard.press('KeyC');
  expect(await page.evaluate(() => RT3D.stats().camera)).toBe('orbit');
  await expect(page.locator('#cam-toggle')).toBeHidden();
});

test('the alliance preference lives in rt-state: it survives a reload and an export → import', async ({ page }) => {
  await openTeleop(page);
  await expect(page.locator('#btn-red')).toHaveAttribute('aria-pressed', 'true');
  await page.click('#btn-blue');
  await expect(page.locator('#btn-blue')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#btn-red')).toHaveAttribute('aria-pressed', 'false');
  let s = await readState(page);
  expect(s.meta.teleopAlliance).toBe('blue');
  expect(s.schemaVersion).toBe(loadSchema().SCHEMA_VERSION);
  expect(s.meta.dirtySinceExport, 'a UI preference is not an unsaved change').toBe(false);
  expect(await page.evaluate(() => Object.keys(sessionStorage).sort())).toEqual(['rt-state']);

  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => window.RT3D && window.RTStore && RTStore.ready);
  await expect(page.locator('#btn-blue')).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(() => RT3D.stats().alliance)).toBe('blue');

  await openSidebar(page);
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#sb-export-btn')]);
  const text = fs.readFileSync(await dl.path(), 'utf8');
  expect(JSON.parse(text).meta.teleopAlliance).toBe('blue');
  await page.evaluate(() => RTStore.clear());
  expect((await readState(page)).meta.teleopAlliance).toBe('red');
  await expect(page.locator('#btn-red')).toHaveAttribute('aria-pressed', 'true');

  page.on('dialog', d => d.accept());
  const reloaded = page.waitForEvent('load');
  await page.setInputFiles('#sb-import-file', { name: dl.suggestedFilename(), mimeType: 'application/json', buffer: Buffer.from(text) });
  await reloaded;
  await page.waitForFunction(() => window.RT3D && window.RTStore && RTStore.ready);
  expect((await readState(page)).meta.teleopAlliance).toBe('blue');
  await expect(page.locator('#btn-blue')).toHaveAttribute('aria-pressed', 'true');
});

test('an imported file with an invalid alliance is reset to red, with a note', async ({ page }) => {
  await openTeleop(page);
  await page.click('#btn-blue');
  const S = loadSchema();
  const bad = S.createEmptyState();
  bad.meta.teleopAlliance = 'purple';
  const dialogs = [];
  page.on('dialog', d => { dialogs.push(d.message()); d.accept(); });
  await openSidebar(page);
  const reloaded = page.waitForEvent('load');
  await page.setInputFiles('#sb-import-file', { name: 'edited.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(bad)) });
  await reloaded;
  await page.waitForFunction(() => window.RT3D && window.RTStore && RTStore.ready);
  expect((await readState(page)).meta.teleopAlliance).toBe('red');
  expect(await page.evaluate(() => RT3D.stats().alliance)).toBe('red');
  await expect(page.locator('#btn-red')).toHaveAttribute('aria-pressed', 'true');
  expect(dialogs.some(m => /meta\.teleopAlliance is invalid — reset to red\./.test(m)), dialogs.join(' | ')).toBe(true);
});
