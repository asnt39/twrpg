const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const VENDOR = process.env.THREE_DIR || 'vendor/three';
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = []; page.on('pageerror', (e) => errors.push('PE ' + e.message));
  await page.route(/cdn\.jsdelivr\.net\/npm\/three@0\.187\.0\/(.*)/, (route) => { const f = path.join(VENDOR, route.request().url().replace(/.*three@0\.187\.0\//, '')); return fs.existsSync(f) ? route.fulfill({ body: fs.readFileSync(f), contentType: 'application/javascript' }) : route.fulfill({ status: 404, body: 'nf' }); });
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await page.goto('http://localhost:8765/index.html?boss3d=1&dyn=0&skip=1');
  await page.waitForFunction(() => window.__BOSS3D__ && window.__BOSS3D__.mode === 'fight', null, { timeout: 30000 });
  await page.evaluate(() => { window.__hook = 0; window.addEventListener('twrpg:genre-mismatch', () => window.__hook++); window.__BOSS3D__.setPaused(true); });
  const adv = (s) => page.evaluate((s) => window.__BOSS3D__.advance(s), s);
  const st = () => page.evaluate(() => { const B = window.__BOSS3D__, g = B.game; return { mode: B.mode, p: g.player.state, atk: g.player.atkName, php: Math.round(g.player.hp), b: g.boss.state, bhp: Math.round(g.boss.hp) }; });
  await page.evaluate(() => { const g = window.__BOSS3D__.game; g.boss.idleFor = 99; g.boss.pos.set(0, 0, 2.5); g.player.pos.set(0, 0, -1.2); });
  await adv(0.5);
  console.log('start', JSON.stringify(await st()));
  // lock on for the shot
  await page.keyboard.press('KeyQ'); await adv(0.6);
  await page.screenshot({ path: 'nf_lock.png' });
  // heavy cooldown
  await page.keyboard.press('KeyK'); await adv(0.1); console.log('heavy1', JSON.stringify(await st()));
  await adv(1.3); console.log('after heavy1', JSON.stringify(await st()));
  await page.keyboard.press('KeyK'); await adv(0.1); console.log('heavy2 @1.5s (expect no heavy)', JSON.stringify(await st()));
  await adv(0.5); await page.keyboard.press('KeyK'); await adv(0.1); console.log('heavy3 @2.1s (expect heavy)', JSON.stringify(await st()));
  await adv(1.4);
  // light still free during cooldown
  await page.keyboard.press('KeyK'); await adv(0.05); await page.keyboard.press('KeyJ'); await adv(0.1); console.log('light in heavy cd', JSON.stringify(await st()));
  await adv(1.0);
  // deathblow ignores the heavy cooldown
  await page.keyboard.press('KeyK'); await adv(0.1); await adv(1.2);
  await page.evaluate(() => { const g = window.__BOSS3D__.game; g.boss.addPosture(500); }); await adv(0.6);
  await page.evaluate(() => { const g = window.__BOSS3D__.game; const b = g.boss; g.player.pos.set(b.pos.x + Math.sin(b.yaw) * 2.4, 0, b.pos.z + Math.cos(b.yaw) * 2.4); });
  await page.keyboard.press('KeyK'); await adv(0.1); console.log('heavy on broken king in cd (expect riposte)', JSON.stringify(await st()));
  await adv(3);
  // boss dead -> immune
  await page.evaluate(() => window.__BOSS3D__.killBoss()); await adv(0.3);
  const r = await page.evaluate(() => { const g = window.__BOSS3D__.game; const before = g.player.hp; const out = g.resolveBossHit({ dmg: 999, parry: false, knock: true, from: g.boss.pos.clone(), source: 'rune' }); return { out, before, after: g.player.hp }; });
  console.log('hit after death', JSON.stringify(r));
  await adv(2.8); const u1 = await page.evaluate(() => { const ui = window.__BOSS3D__.ui; return { banner: ui.banner && ui.banner.text, sub: ui.banner && ui.banner.sub, card: !!ui.endCard, hook: window.__hook }; }); console.log('victory 3s', JSON.stringify(u1));
  await page.screenshot({ path: 'nf_v3.png' });
  await adv(4); const u2 = await page.evaluate(() => { const ui = window.__BOSS3D__.ui; return { banner: ui.banner && ui.banner.text, sub: ui.banner && ui.banner.sub, card: !!ui.endCard, hook: window.__hook }; }); console.log('victory 7s', JSON.stringify(u2));
  await page.screenshot({ path: 'nf_v7.png' });
  await page.keyboard.press('KeyJ'); await adv(2.0); console.log('no retry after victory (expect aftermath)', JSON.stringify(await st()));
  console.log('errors', JSON.stringify(errors));
  await browser.close();
})();
