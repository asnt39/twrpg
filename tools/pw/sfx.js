const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const VENDOR = process.env.THREE_DIR || 'vendor/three';
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'warning' || m.type() === 'error') errors.push('console: ' + m.text()); });
  const fetched = []; page.on('response', (r) => { if (r.url().includes('/audio/boss/')) fetched.push(r.status() + ' ' + r.url().replace(/.*audio\/boss\//, '')); });
  await page.route(/cdn\.jsdelivr\.net\/npm\/three@0\.187\.0\/(.*)/, (route) => { const f = path.join(VENDOR, route.request().url().replace(/.*three@0\.187\.0\//, '')); return fs.existsSync(f) ? route.fulfill({ body: fs.readFileSync(f), contentType: 'application/javascript' }) : route.fulfill({ status: 404, body: 'nf' }); });
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await page.goto('http://localhost:8765/index.html?boss3d=1&view=1&dyn=0');
  await page.waitForFunction(() => window.__BOSS3D__ && window.__BOSS3D__.mode === 'view', null, { timeout: 90000 });
  await page.evaluate(() => { localStorage.clear(); window.__BOSS3D__.setPaused(true); });
  const adv = (s) => page.evaluate((s) => window.__BOSS3D__.advance(s), s);
  await adv(0.3);
  const btns = () => page.evaluate(() => window.__BOSS3D__.viewer.buttons.map((b) => ({ l: b.label, d: !!b.deco, x: b.x, y: b.y, w: b.w, h: b.h })));
  await page.screenshot({ path: 'sfx_panel0.png' });
  // test shipped SFX + BGM buttons
  for (const l of ['영웅 베기', '영웅 강타', '마왕 베기', '패링 재생', '착지 재생', '1페이즈', '2페이즈', '정지']) {
    const b = (await btns()).find((q) => q.l === l);
    if (!b) throw new Error('missing button: ' + l);
    await page.mouse.click(b.x + b.w / 2, b.y + b.h / 2);
    await page.waitForTimeout(250);
    await adv(0.05);
  }
  await page.screenshot({ path: 'sfx_panel1.png' });
  // decode every shipped SFX file
  const dec = await page.evaluate(async () => {
    const { sfx } = await import('/src/boss3d/audio3d.js');
    const bad = []; let ok = 0;
    for (const e of Object.keys(sfx.sel)) {
      const list = Array.isArray(sfx.sel[e]) ? sfx.sel[e] : [sfx.sel[e]];
      for (const f of list.filter(Boolean)) {
        const b = await sfx._load(f);
        if (b instanceof AudioBuffer) ok++; else bad.push(f);
      }
    }
    return { ok, bad, state: sfx.ctx && sfx.ctx.state, sel: sfx.sel, bgmPhase: sfx._bgmPhase };
  });
  console.log(JSON.stringify(dec));
  console.log('fetched', fetched.length, fetched.filter((f) => !f.startsWith('200') && !f.startsWith('206')));
  console.log('errors', errors);
  await browser.close();
})();
