// TeleOp 3D view with WebGL (project chromium-gl: SwiftShader, a software renderer).
// Every test skips itself with a message when the browser still has no WebGL, so
// `npm test` stays green on machines without it.
//
// RT_GL_CAPTURE=1 (set by `npm run test:gl`) also saves screenshots of every camera
// in both themes at 1280×720 and 390×844, a "before" set rendered with the previous
// js/teleop/view3d.js (read with `git show`, never checked out: RT_BEFORE_REF, default
// the merge-base with main), and a frame-time log, all under test-results/v2.1-3d/.
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'test-results', 'v2.1-3d');
const NO_GL = 'No WebGL in this browser even with SwiftShader: the 3D scene cannot render here (tests/teleop-3d.spec.js covers the 2D fallback).';

async function webgl(page) {
  return page.evaluate(() => { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); });
}
async function openTeleop(page) {
  await page.goto('/pages/teleop.html', { waitUntil: 'load' });
  await page.waitForFunction(() => window.RT3D && typeof cvsSize === 'number' && window.RTStore && RTStore.ready);
}
async function open3D(page) {
  await page.evaluate(() => { document.activeElement && document.activeElement.blur(); setViewMode('3d'); });
  await page.waitForFunction(() => RT3D.stats().state === 'ready' && RT3D.stats().viewMode === '3d');
  // the first frames compile the shaders (slow in software WebGL): wait until frames flow
  await page.waitForFunction(() => Object.values(RT3D.stats().frames || {}).reduce((n, f) => n + f.n, 0) >= 8, null, { timeout: 20000 });
}
const stats = (page, opts) => page.evaluate(o => RT3D.stats(o), opts || {});

test.describe('3D view (WebGL)', () => {
  test.beforeEach(async ({ page }) => {
    await openTeleop(page);
    test.skip(!(await webgl(page)), NO_GL);
  });

  test('the scene renders: field, elements, robot with instanced rollers, background = --bg', async ({ page }) => {
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    // no click: TeleOp opens in 3D, looking from behind the red alliance wall
    expect((await stats(page)).viewMode).toBe('3d');
    await open3D(page);
    const at = (await stats(page)).cameraPosition;
    expect(at.z, 'south of the field').toBeGreaterThan(72);
    expect(Math.abs(at.x), 'square on to the red wall').toBeLessThan(1);
    await expect(page.locator('.renderer3d')).toBeVisible();
    await expect(page.locator('#c')).toBeHidden();
    await expect(page.locator('#cam-toggle')).toBeVisible();
    await expect(page.locator('.view-btn[data-mode="3d"]')).toHaveAttribute('aria-pressed', 'true');
    const s = await stats(page, { pixels: true });
    expect(s.pixels.differ, 'most samples are scene, not background').toBeGreaterThan(s.pixels.samples * 0.3);
    expect(s.meshes.robot).toBeGreaterThanOrEqual(30);
    expect(s.meshes.field).toBeGreaterThanOrEqual(60);
    expect(s.instancedRollers).toBe(40);
    const bg = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--bg').trim().toLowerCase());
    expect(s.colours.background).toBe(bg);
    expect(s.colours.fog).toBe(bg);
    const box = await page.locator('.renderer3d').boundingBox();
    expect(Math.round(box.width)).toBe(await page.evaluate(() => cvsSize));
    expect(errors).toEqual([]);
  });

  test('cameras: C cycles orbit → chase → driver → orbit, V switches 2D/3D, modifiers are ignored', async ({ page }) => {
    await open3D(page);
    const pressed = cam => expect(page.locator(`.cam-btn[data-cam="${cam}"]`)).toHaveAttribute('aria-pressed', 'true');
    expect((await stats(page)).camera).toBe('orbit');
    await pressed('orbit');
    await page.keyboard.press('KeyC');
    await pressed('chase');
    // the camera moves on the next rendered frame (software WebGL can be slow to give one)
    await page.waitForFunction(() => { const s = RT3D.stats(); return s.camera === 'chase' && Math.hypot(s.cameraPosition.x - bot.x * 12, s.cameraPosition.z + bot.y * 12) < 80; }, null, { timeout: 10000 });
    let s = await stats(page);
    await page.keyboard.press('Control+KeyC');
    await page.keyboard.press('Meta+KeyC');
    expect((await stats(page)).camera).toBe('chase');
    await page.keyboard.press('KeyC');
    await pressed('driver');
    // (the chase camera also stands behind the south wall at the spawn: wait for eye height)
    await page.waitForFunction(() => RT3D.stats().cameraPosition.y > 55, null, { timeout: 10000 });
    s = await stats(page);
    expect(s.camera).toBe('driver');
    expect(s.cameraPosition.z, 'behind the south wall').toBeGreaterThan(72);
    expect(s.cameraPosition.y, 'standing eye height').toBeGreaterThan(55);
    expect(s.cameraPosition.x, 'red stands west').toBeLessThan(0);
    await page.click('#btn-blue');
    await page.waitForFunction(() => RT3D.stats().cameraPosition.x > 0, null, { timeout: 10000 });   // blue stands east
    await page.keyboard.press('KeyC');
    await pressed('orbit');
    expect((await stats(page)).camera).toBe('orbit');
    await page.keyboard.press('KeyV');
    await expect(page.locator('#c')).toBeVisible();
    await expect(page.locator('#cam-toggle')).toBeHidden();
    await page.keyboard.press('Meta+KeyV');
    await expect(page.locator('#c')).toBeVisible();
    await page.keyboard.press('KeyV');
    await expect(page.locator('.renderer3d')).toBeVisible();
    await page.click('.cam-btn[data-cam="chase"]');
    expect((await stats(page)).camera).toBe('chase');
  });

  test('wheels turn the right way: forward, strafe right, turn right', async ({ page }) => {
    await open3D(page);
    // Hold the key until some wheel has turned a full radian (however slowly software WebGL
    // draws), then compare every wheel's turn with drive.js's pattern for that key.
    const run = async key => {
      await page.keyboard.press('KeyR');
      await page.waitForTimeout(150);
      const a = (await stats(page)).wheelAngles;
      await page.keyboard.down(key);
      await page.waitForFunction(a0 => { const w = RT3D.stats().wheelAngles; return Object.keys(a0).some(k => Math.abs(w[k] - a0[k]) > 1); }, a, { timeout: 15000 });
      await page.keyboard.up(key);
      const b = (await stats(page)).wheelAngles;
      return Object.fromEntries(Object.keys(a).map(k => [k, b[k] - a[k]]));
    };
    const fwd = await run('KeyW');
    for (const k of ['fl', 'fr', 'bl', 'br']) expect(fwd[k], 'forward ' + k).toBeGreaterThan(0.5);
    const str = await run('KeyD');
    expect(str.fl).toBeGreaterThan(0.5); expect(str.br).toBeGreaterThan(0.5);
    expect(str.fr).toBeLessThan(-0.5); expect(str.bl).toBeLessThan(-0.5);
    const turn = await run('ArrowRight');
    expect(turn.fl).toBeGreaterThan(0.5); expect(turn.bl).toBeGreaterThan(0.5);
    expect(turn.fr).toBeLessThan(-0.5); expect(turn.br).toBeLessThan(-0.5);
  });

  test('a level draws its path, corridor, checkpoints and pace ghost in 3D', async ({ page }) => {
    await open3D(page);
    expect((await stats(page)).overlay).toBeNull();
    await page.evaluate(() => { switchMode('levels'); completedLevels[3] = { stars: [true, false, false], time: 1, accuracy: 1 }; startLevel(4); });
    await page.waitForFunction(() => RT3D.stats().overlay && RT3D.stats().overlay.level === 4);
    let s = await stats(page);
    expect(s.overlay.checkpoints).toBe(5);
    expect(s.overlay.states).toEqual(['done', 'target', 'pending', 'pending', 'pending']);
    expect(s.overlay.ghost).toBe(false);
    expect(s.meshes.overlay).toBeGreaterThan(15);
    await page.evaluate(() => beginAttempt());
    await page.waitForFunction(() => lvl.phase === 'attempt', null, { timeout: 10000 });
    await page.waitForFunction(() => RT3D.stats().overlay.ghost === true);
    await page.evaluate(() => { lvl.nextCp = 3; });
    await page.waitForFunction(() => RT3D.stats().overlay.states.join() === 'done,done,done,target,pending');
    await page.evaluate(() => exitToSelect());
    await page.waitForFunction(() => RT3D.stats().overlay === null);
  });

  test('the personal-best ghost runs in 3D beside the pace ghost and the toggle hides it', async ({ page }) => {
    await open3D(page);
    // a stored best for level 4 that drives north from the start, (-4,-4) → (-4,1) over 2 s
    await page.evaluate(() => {
      const q = [-80, -80, 0];
      for (let i = 1; i <= 20; i++) q.push(0, 5, 0);
      RTStore.update(s => { s.driver.traces['4'] = { v: 1, ms: 9000, rs: 18, q, cp: [3000, 5000, 7000, 9000], at: Date.now() }; });
      switchMode('levels'); completedLevels[3] = { stars: [true, false, false], time: 1, accuracy: 1 }; startLevel(4);
    });
    await page.waitForFunction(() => RT3D.stats().overlay && RT3D.stats().overlay.level === 4);
    expect((await stats(page)).overlay.pbGhost).toBe(false);
    await page.evaluate(() => beginAttempt());
    await page.waitForFunction(() => lvl.phase === 'attempt' && lvl.elapsed > 1, null, { timeout: 10000 });
    await page.waitForFunction(() => RT3D.stats().overlay.pbGhost === true);
    const s = await stats(page);
    expect(s.overlay.pbGhostOpacity).toBeGreaterThan(0);
    expect(s.overlay.ghost, 'the pace ghost still runs').toBe(true);
    await page.click('#ghost-toggle');
    await page.waitForFunction(() => RT3D.stats().overlay.pbGhost === false);
    await page.evaluate(() => exitToSelect());
    await page.waitForFunction(() => RT3D.stats().overlay === null);
  });

  test('the daily challenge draws its own variant in 3D, not the plain level', async ({ page }) => {
    await open3D(page);
    const v = await page.evaluate(() => { window.RT_DAILY_DATE = '2026-12-01'; switchMode('levels'); startDaily(); return { id: lvl.def.id, xf: lvl.def.daily.xf, path: lvl.def.path }; });
    await page.waitForFunction(() => RT3D.stats().overlay && /^daily:/.test(RT3D.stats().overlay.key));
    const s = await stats(page);
    expect(s.overlay.key).toBe('daily:2026-12-01:' + v.xf);
    expect(s.overlay.level).toBe(v.id);
    expect(s.overlay.checkpoints).toBe(v.path.length);
    // the next checkpoint projects where the variant puts it, not where the level does
    await page.evaluate(() => beginAttempt());
    await page.waitForFunction(() => lvl.phase === 'attempt', null, { timeout: 10000 });
    const cp = await page.evaluate(() => { const o = RT3D.stats(); return o.projected.nextCheckpoint; });
    expect(cp).toBeTruthy();
    await page.evaluate(() => exitToSelect());
    await page.waitForFunction(() => RT3D.stats().overlay === null);
  });

  test('a drill draws its lanes or its target in 3D, with no pace ghost', async ({ page }) => {
    await open3D(page);
    await page.evaluate(() => { switchMode('drills'); startDrill('heading-hold'); });
    await page.waitForFunction(() => RT3D.stats().overlay && RT3D.stats().overlay.level === 'heading-hold');
    let s = await stats(page);
    expect(s.overlay.checkpoints).toBe(3);
    expect(s.overlay.states).toEqual(['done', 'target', 'pending']);
    await page.evaluate(() => { exitToSelect(); startDrill('reaction'); beginAttempt(); });
    await page.waitForFunction(() => lvl.phase === 'attempt' && RT3D.stats().overlay && RT3D.stats().overlay.level === 'reaction', null, { timeout: 10000 });
    s = await stats(page);
    expect(s.overlay.checkpoints).toBe(1);
    expect(s.overlay.states).toEqual(['target']);
    expect(s.overlay.ghost).toBe(false);
    expect(s.overlay.pbGhost).toBe(false);
    // the next target rebuilds it
    await page.evaluate(() => { const d = lvl.drill, sp = DRILLS.reaction.spots[d.order[0]]; bot.x = sp.x; bot.y = sp.y; });
    await page.waitForFunction(() => lvl.drill.i === 1);
    await page.waitForFunction(() => RT3D.stats().overlay && RT3D.stats().overlay.states.join() === 'target');
    await page.evaluate(() => exitToSelect());
    await page.waitForFunction(() => RT3D.stats().overlay === null);
  });

  test('a theme change re-colours materials, lights, fog and background', async ({ page }) => {
    await open3D(page);
    const before = (await stats(page)).colours;
    await page.evaluate(() => window.toggleTheme());
    await page.waitForTimeout(200);
    const after = (await stats(page)).colours;
    const bg = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--bg').trim().toLowerCase());
    expect(after.background).toBe(bg);
    expect(after.background).not.toBe(before.background);
    expect(after.fog).toBe(bg);
    for (const k of ['keyLight', 'skyLight', 'bumper', 'ground', 'floor']) expect(after[k], k).not.toBe(before[k]);
    const token = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--sim-alliance-red').trim().toLowerCase());
    expect(after.bumper).toBe(token);
  });

  test('the frame-time ladder steps down while it helps, drops detail, and never stays on a tier that does not help', async ({ page }) => {
    test.setTimeout(180000);
    // simulated frame times from the moment 3D opens: each tier faster than the one above
    const slow = v => page.addInitScript(ms => { window.RT_3D_SIM_SLOW_MS = ms; }, v);   // before the page opens 3D
    await slow([60, 50, 40, 32, 26]);
    await openTeleop(page);
    await open3D(page);
    await page.waitForFunction(() => RT3D.stats().tier === 4, null, { timeout: 120000, polling: 500 });
    let s = await stats(page);
    expect(s.shadows).toBe('off');
    expect(s.rollers).toBe(false);
    expect(s.pixelRatio).toBe(0.75);
    expect(s.ladder.changes.map(c => c.from + '>' + c.to)).toEqual(['0>1', '1>2', '2>3', '3>4']);
    // frames no tier speeds up: it tries the tiers below, then goes back to full detail and stays
    await slow(60);
    await openTeleop(page);
    await open3D(page);
    await page.waitForFunction(() => { const c = RT3D.stats().ladder.changes; return c.length && c[c.length - 1].why === 'no-gain, back'; }, null, { timeout: 150000, polling: 500 });
    s = await stats(page);
    expect(s.tier).toBe(0);
    expect(s.shadows).toBe('soft');
  });

  test('chase view: robot and next checkpoint in frame, forward-looking at the spawn, pace ghost never in between', async ({ page }) => {
    await open3D(page);
    await page.evaluate(() => setCameraMode('chase'));
    // free drive, at the spawn by the south wall
    await page.waitForFunction(() => RT3D.stats().cameraPosition.z > 72, null, { timeout: 10000 });
    let s = await stats(page);
    expect(s.cameraPosition.y, 'high enough to look over the wall').toBeGreaterThanOrEqual(36);
    const inFrame = p => Math.abs(p.x) <= 0.9 && Math.abs(p.y) <= 0.9 && p.inFront;
    expect(inFrame(s.projected.robot), JSON.stringify(s.projected.robot)).toBe(true);
    expect(s.projected.robot.y, 'the robot sits in the lower half, the field ahead above it').toBeLessThan(0);
    // a level: its first target 8 ft ahead
    await page.evaluate(() => { switchMode('levels'); completedLevels[3] = { stars: [true, false, false], time: 1, accuracy: 1 }; startLevel(4); });
    await page.waitForFunction(() => RT3D.stats().overlay && RT3D.stats().projected.nextCheckpoint);
    await page.waitForTimeout(600);
    s = await stats(page);
    expect(inFrame(s.projected.robot), JSON.stringify(s.projected)).toBe(true);
    expect(inFrame(s.projected.nextCheckpoint), JSON.stringify(s.projected)).toBe(true);
    // during the attempt the ghost starts level with the robot: hidden in chase, shown in orbit
    await page.evaluate(() => beginAttempt());
    await page.waitForFunction(() => lvl.phase === 'attempt', null, { timeout: 10000 });
    await page.waitForTimeout(300);
    expect((await stats(page)).overlay.ghostOpacity).toBe(0);
    await page.evaluate(() => setCameraMode('orbit'));
    await page.waitForFunction(() => RT3D.stats().overlay.ghostOpacity > 0, null, { timeout: 10000 });
  });

  test('a lost WebGL context falls back to 2D and comes back on restore', async ({ page }) => {
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await open3D(page);
    const lit = (await stats(page, { pixels: true })).pixels.centre;
    await page.evaluate(() => {
      const c = document.querySelector('.renderer3d');
      window.__lose = (c.getContext('webgl2') || c.getContext('webgl')).getExtension('WEBGL_lose_context');
      window.__lose.loseContext();
    });
    await page.waitForFunction(() => RT3D.stats().contextLost === true);
    await expect(page.locator('#c')).toBeVisible();
    await expect(page.locator('.view-btn[data-mode="3d"]')).toHaveAttribute('aria-disabled', 'true');
    await expect(page.locator('#view3d-status')).toHaveText(/graphics context was lost/);
    await page.click('.view-btn[data-mode="3d"]', { force: true });   // aria-disabled: still clickable, stays 2D
    await expect(page.locator('#c')).toBeVisible();
    await page.evaluate(() => window.__lose.restoreContext());
    await page.waitForFunction(() => RT3D.stats().contextLost === false);
    await expect(page.locator('.view-btn[data-mode="3d"]')).not.toHaveAttribute('aria-disabled', 'true');
    await page.click('.view-btn[data-mode="3d"]');
    await expect(page.locator('.renderer3d')).toBeVisible();
    await page.waitForTimeout(300);
    const px = (await stats(page, { pixels: true })).pixels;
    expect(px.differ).toBeGreaterThan(10);
    // same light as before: the environment map was rendered again, the floor uploaded again
    px.centre.forEach((v, i) => expect(Math.abs(v - lit[i]), `centre ${px.centre} vs ${lit}`).toBeLessThanOrEqual(12));
    expect(errors).toEqual([]);
  });

  test('STL: a rejected file is never cached, a good one replaces the robot, a broken cache is removed', async ({ page }) => {
    await open3D(page);
    const upload = async (name, buffer) => {
      const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.evaluate(() => uploadSTL())]);
      await chooser.setFiles({ name, mimeType: 'application/octet-stream', buffer });
    };
    await upload('junk.stl', Buffer.from('this is not a robot, it is just some text long enough to look like a header ' + 'x'.repeat(200)));
    await expect(page.locator('#view3d-status')).toHaveText(/^Robot model not loaded: /);
    expect(await page.evaluate(() => sessionStorage.getItem('rt-stl-model'))).toBeNull();
    expect((await stats(page)).stl).toBe(false);

    const tri = Buffer.alloc(84 + 50);
    tri.writeUInt32LE(1, 80);
    [0, 0, 1, 0, 0, 0, 10, 0, 0, 0, 10, 0].forEach((v, i) => tri.writeFloatLE(v, 84 + i * 4));
    await upload('robot.stl', tri);
    await page.waitForFunction(() => RT3D.stats().stl === true);
    expect(await page.evaluate(() => typeof sessionStorage.getItem('rt-stl-model'))).toBe('string');
    await expect(page.locator('#stl-remove-btn')).toBeVisible();

    await page.evaluate(() => sessionStorage.setItem('rt-stl-model', btoa('not an stl at all')));
    await openTeleop(page);
    await open3D(page);
    expect((await stats(page)).stl).toBe(false);
    expect(await page.evaluate(() => sessionStorage.getItem('rt-stl-model'))).toBeNull();
  });
});

// ── Screenshots and frame times (npm run test:gl) ───────────────────────────
function beforeSource() {
  const ref = process.env.RT_BEFORE_REF || execFileSync('git', ['merge-base', 'HEAD', 'main'], { cwd: ROOT, encoding: 'utf8' }).trim();
  const src = execFileSync('git', ['show', ref + ':js/teleop/view3d.js'], { cwd: ROOT, encoding: 'utf8' });
  return /perfWarned/.test(src) && !/RTFieldModels/.test(src) ? { ref, src } : { ref, src: null };
}

const SIZES = [{ w: 1280, h: 720 }, { w: 390, h: 844 }];
const THEMES = ['light', 'dark'];

async function themedPage(browser, size, theme, setup) {
  const context = await browser.newContext({ viewport: { width: size.w, height: size.h } });
  await context.addInitScript(t => { try { localStorage.setItem('rt-theme', t); } catch (e) { /* ignore */ } }, theme);
  if (setup) await setup(context);
  const page = await context.newPage();
  return { context, page };
}

test('capture: screenshots per camera and theme, a before set, and frame times', async ({ browser }) => {
  test.skip(!process.env.RT_GL_CAPTURE, 'Screenshots and frame times are saved by `npm run test:gl` (RT_GL_CAPTURE=1).');
  test.setTimeout(600000);
  {
    const { context, page } = await themedPage(browser, SIZES[0], 'light');
    await openTeleop(page);
    const gl = await webgl(page);
    await context.close();
    test.skip(!gl, NO_GL);
  }
  fs.mkdirSync(OUT, { recursive: true });
  const shots = [];
  const field = page => page.locator('#field-wrap').boundingBox();

  // after: every camera, both themes, both sizes (detail tier 0 pinned)
  for (const size of SIZES) {
    for (const theme of THEMES) {
      const { context, page } = await themedPage(browser, size, theme);
      await openTeleop(page);
      await page.evaluate(() => { window.RT_3D_PIN_TIER = 0; });
      await open3D(page);
      for (const cam of ['orbit', 'chase', 'driver']) {
        await page.evaluate(c => setCameraMode(c), cam);
        await page.waitForTimeout(1200);
        const file = `after-${theme}-${size.w}x${size.h}-${cam}.png`;
        await page.screenshot({ path: path.join(OUT, file) });
        shots.push(file);
      }
      // chase in the open: east of the HIVE, facing north (a test moves the robot; the view never does)
      await page.evaluate(() => { bot.x = 3.6; bot.y = -2.5; bot.hdg = 0; setCameraMode('chase'); });
      await page.waitForTimeout(1200);
      const mid = `after-${theme}-${size.w}x${size.h}-chase-midfield.png`;
      await page.screenshot({ path: path.join(OUT, mid) });
      shots.push(mid);
      await page.evaluate(() => { resetRobot(); setCameraMode('orbit'); });
      if (size.w === 1280) {
        // top-down, to compare the elements' footprints with the field image
        await page.evaluate(() => { window.RT_3D_CAMERA_OVERRIDE = { position: { x: 0, y: 1100, z: 0.01 }, target: { x: 0, y: 0, z: 0 }, fov: 7.6, noFog: true }; });
        await page.waitForTimeout(800);
        let file = `after-${theme}-top-down.png`;
        await page.screenshot({ path: path.join(OUT, file), clip: await field(page) });
        shots.push(file);
        // the robot and the HIVE up close
        await page.evaluate(() => { window.RT_3D_CAMERA_OVERRIDE = { position: { x: bot.x * 12 + 26, y: 20, z: -bot.y * 12 - 24 }, target: { x: bot.x * 12, y: 5, z: -bot.y * 12 }, fov: 50 }; });
        await page.waitForTimeout(800);
        file = `after-${theme}-robot.png`;
        await page.screenshot({ path: path.join(OUT, file), clip: await field(page) });
        shots.push(file);
        await page.evaluate(() => { window.RT_3D_CAMERA_OVERRIDE = { position: { x: 62, y: 58, z: 62 }, target: { x: 0, y: 20, z: 0 }, fov: 50 }; });
        await page.waitForTimeout(800);
        file = `after-${theme}-hive.png`;
        await page.screenshot({ path: path.join(OUT, file), clip: await field(page) });
        shots.push(file);
        await page.evaluate(() => { window.RT_3D_CAMERA_OVERRIDE = { position: { x: -6, y: 34, z: -34 }, target: { x: -24, y: 14, z: -70 }, fov: 50 }; });
        await page.waitForTimeout(800);
        file = `after-${theme}-flower.png`;
        await page.screenshot({ path: path.join(OUT, file), clip: await field(page) });
        shots.push(file);
        // a level in progress: path, corridor, checkpoints, ghost
        await page.evaluate(() => {
          window.RT_3D_CAMERA_OVERRIDE = null;
          switchMode('levels');
          completedLevels[3] = { stars: [true, false, false], time: 1, accuracy: 1 };
          startLevel(4);
          beginAttempt();
          setCameraMode('orbit');
        });
        await page.waitForFunction(() => lvl.phase === 'attempt', null, { timeout: 10000 });
        await page.keyboard.down('KeyW');
        await page.waitForTimeout(900);
        await page.keyboard.up('KeyW');
        file = `after-${theme}-level4-orbit.png`;
        await page.screenshot({ path: path.join(OUT, file) });
        shots.push(file);
        await page.evaluate(() => setCameraMode('chase'));
        await page.waitForTimeout(900);
        file = `after-${theme}-level4-chase.png`;
        await page.screenshot({ path: path.join(OUT, file) });
        shots.push(file);
      }
      await context.close();
    }
  }

  // before: the previous view3d.js served in place of the new one (orbit was its only camera)
  const before = beforeSource();
  let beforeNote;
  if (before.src) {
    for (const size of SIZES) {
      for (const theme of THEMES) {
        const { context, page } = await themedPage(browser, size, theme, ctx =>
          ctx.route('**/js/teleop/view3d.js', r => r.fulfill({ status: 200, contentType: 'text/javascript', body: before.src })));
        await page.goto('/pages/teleop.html', { waitUntil: 'load' });
        await page.waitForFunction(() => typeof setViewMode === 'function' && typeof cvsSize === 'number');
        await page.evaluate(() => setViewMode('3d'));
        await page.waitForTimeout(1500);
        const file = `before-${theme}-${size.w}x${size.h}-orbit.png`;
        await page.screenshot({ path: path.join(OUT, file) });
        shots.push(file);
        await context.close();
      }
    }
    beforeNote = `before: js/teleop/view3d.js at ${before.ref} (git show; working tree untouched), served over the new one`;
  } else beforeNote = `before: skipped, ${before.ref}:js/teleop/view3d.js is already the new view`;

  // frame times: rAF intervals per detail tier, CPU throttled 4× (CDP), 1280×720, orbit camera
  const { context, page } = await themedPage(browser, SIZES[0], 'light');
  await openTeleop(page);
  await open3D(page);
  const cdp = await context.newCDPSession(page);
  // rAF intervals over `count` frames, and how many 3D frames were rendered in them
  const rendered = () => page.evaluate(() => RT3D.stats().renderedFrames);
  const measure = async n => ({ iv: await page.evaluate(count => new Promise(res => {
    const out = []; let last = 0;
    function f(ts) { if (last) out.push(ts - last); last = ts; if (out.length < count) requestAnimationFrame(f); else res(out); }
    requestAnimationFrame(f);
  }), n) });
  const pct = (a, p) => { const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.max(0, Math.ceil(p * s.length) - 1))]; };
  // Each tier twice, in opposite orders (0→4, then 4→0), so drift and noise show up as a
  // difference between the passes. Every rAF renders one 3D frame (checked: rendered/rAF).
  const rows = [];
  for (const rate of [1, 4]) {
    await cdp.send('Emulation.setCPUThrottlingRate', { rate });
    for (const order of [[0, 1, 2, 3, 4], [4, 3, 2, 1, 0]]) {
      for (const t of order) {
        await page.evaluate(tier => { window.RT_3D_PIN_TIER = tier; }, t);
        await page.waitForTimeout(800);
        const r0 = await rendered();
        const { iv } = await measure(rate === 1 ? 90 : 45);
        const r1 = await rendered();
        const s = await stats(page);
        rows.push({ rate, pass: order[0] === 0 ? 'a' : 'b', tier: t, n: iv.length, drawn: r1 - r0, p50: pct(iv, 0.5), p90: pct(iv, 0.9), pixelRatio: s.pixelRatio, shadows: s.shadows, rollers: s.rollers });
      }
    }
  }
  rows.sort((a, b) => a.rate - b.rate || a.tier - b.tier || (a.pass < b.pass ? -1 : 1));
  // the ladder left to itself under 4× throttling for 20 s, from tier 0
  await page.evaluate(() => { window.RT_3D_PIN_TIER = 0; });
  await page.waitForTimeout(800);
  await page.evaluate(() => { window.RT_3D_PIN_TIER = undefined; });
  await page.waitForTimeout(20000);
  const free = await stats(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  const renderer = await page.evaluate(() => { const c = document.createElement('canvas'); const g = c.getContext('webgl'); const d = g && g.getExtension('WEBGL_debug_renderer_info'); return d ? g.getParameter(d.UNMASKED_RENDERER_WEBGL) : 'unknown'; });
  await context.close();

  const f = v => v.toFixed(1).padStart(7);
  const log = [
    'R-Tracker TeleOp 3D — requestAnimationFrame intervals per detail tier',
    'Recorded: ' + new Date().toISOString() + ' · viewport 1280×720 · orbit camera, whole field in view · robot at rest',
    'Renderer: ' + renderer,
    'NOTE: SwiftShader renders WebGL on the CPU. These numbers are only comparable with each other',
    '(tier against tier, 1× against 4×), not with a real GPU or a school Chromebook. CDP CPU throttling',
    'slows the page\'s main thread only; SwiftShader rasterises in the GPU process, which it does not slow.',
    'Device pixel ratio here is 1, so tiers 0 and 1 render the same pixels.',
    '',
    'Intervals are between consecutive requestAnimationFrame callbacks; the app renders one 3D frame',
    'in each (drawn = 3D frames rendered over the same span, which may differ by the ones in flight).',
    '',
    'CPU   tier  pass  pixelRatio  shadows  rollers   rAF  drawn    p50 ms    p90 ms',
    ...rows.map(r => `${(r.rate + '×').padEnd(5)} ${String(r.tier).padEnd(5)} ${r.pass.padEnd(5)} ${String(r.pixelRatio).padEnd(11)} ${r.shadows.padEnd(8)} ${String(r.rollers).padEnd(8)} ${String(r.n).padStart(4)} ${String(r.drawn).padStart(6)} ${f(r.p50)}   ${f(r.p90)}`),
    '',
    'Ladder left to itself for 20 s at 4× throttling, starting from tier 0:',
    '  ended at tier ' + free.tier + '; changes: ' + (free.ladder.changes.length ? free.ladder.changes.map(c => c.from + '→' + c.to + ' (p90 ' + c.p90.toFixed(1) + ' ms)').join(', ') : 'none'),
    '',
    beforeNote,
    'Screenshots (' + shots.length + '): ' + shots.join(', '),
    ''
  ].join('\n');
  fs.writeFileSync(path.join(OUT, 'frame-times.txt'), log);
  console.log(log);
  expect(shots.length).toBeGreaterThanOrEqual(20);
});
