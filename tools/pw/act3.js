const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const VENDOR = process.env.THREE_DIR || 'vendor/three';
const mode = process.argv[2] || 'ok'; // ok | fail | replay | tap
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  const errs = []; page.on('pageerror', e => errs.push('PE ' + e.message));
  await page.route(/cdn\.jsdelivr\.net\/npm\/three@0\.187\.0\/(.*)/, (route) => {
    if (mode === 'fail') return route.abort();
    const f = path.join(VENDOR, route.request().url().replace(/.*three@0\.187\.0\//, '')); return fs.existsSync(f) ? route.fulfill({ body: fs.readFileSync(f), contentType: 'application/javascript' }) : route.fulfill({ status: 404, body: 'nf' }); });
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await page.goto('http://localhost:8765/index.html');
  await page.waitForFunction(() => window.__RPG__);
  await page.evaluate(() => { const g = window.__RPG__.game; g.state.scene = 'ending'; g.state.flags.act2Cleared = true; });
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'act3_ending.png' });
  const st = () => page.evaluate(() => ({ scene: window.__RPG__.game.state.scene, gameDisp: document.getElementById('game').style.display, boss: !!document.getElementById('boss3d'), b3: window.__BOSS3D__ ? window.__BOSS3D__.mode : null }));
  if (mode === 'replay') { await page.keyboard.press('Escape'); await page.waitForTimeout(300); console.log('after esc', JSON.stringify(await st())); }
  else if (mode === 'tap') {
    const vp = await page.evaluate(() => window.__RPG__.getViewport());
    const bx = vp.x + (24 + 79) * vp.scale, by = vp.y + 160 * vp.scale;
    await page.mouse.click(bx, by); await page.waitForTimeout(3000); console.log('after tap', JSON.stringify(await st()));
  } else {
    await page.keyboard.press('KeyZ'); await page.waitForTimeout(mode === 'fail' ? 2500 : 6000);
    console.log('after Z', JSON.stringify(await st()));
    if (mode === 'ok') { await page.keyboard.press('KeyZ'); await page.waitForTimeout(500); console.log('2D stayed parked', JSON.stringify(await st())); await page.screenshot({ path: 'act3_boss.png' }); }
    else await page.screenshot({ path: 'act3_fail.png' });
  }
  console.log('errors', JSON.stringify(errs));
  await browser.close();
})();
