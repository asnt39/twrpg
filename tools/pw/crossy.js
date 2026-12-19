// Boss victory -> teleport -> portal -> warp -> road crossing -> 완드래곤 cutscene -> heal (potion fails, pig works) -> VN.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const VENDOR = process.env.THREE_DIR || 'vendor/three';
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = []; page.on('pageerror', (e) => errors.push('PE ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/404|ERR_FAILED|net::/.test(m.text())) errors.push('CE ' + m.text()); });
  await page.route(/cdn\.jsdelivr\.net\/npm\/three@0\.187\.0\/(.*)/, (route) => { const f = path.join(VENDOR, route.request().url().replace(/.*three@0\.187\.0\//, '')); return fs.existsSync(f) ? route.fulfill({ body: fs.readFileSync(f), contentType: 'application/javascript' }) : route.fulfill({ status: 404, body: 'nf' }); });
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await page.goto('http://localhost:8765/index.html?boss3d=1&dyn=0&skip=1');
  await page.waitForFunction(() => window.__BOSS3D__ && window.__BOSS3D__.mode === 'fight', null, { timeout: 120000 });
  await page.evaluate(() => { const a = window.__BOSS3D__; a.setPaused(true); a.killBoss(); });
  const bm = () => page.evaluate(() => window.__BOSS3D__ ? { mode: window.__BOSS3D__.mode, portal: +window.__BOSS3D__.portal.open.toFixed(2) } : null);
  for (const [sec, name] of [[1.6, 'cr_teleport'], [1.0, 'cr_banner'], [2.0, 'cr_portal'], [1.6, 'cr_aftermath']]) {
    await page.evaluate((s) => window.__BOSS3D__.advance(s), sec);
    await page.screenshot({ path: name + '.png' });
    console.log(name, JSON.stringify(await bm()));
  }
  await page.evaluate(() => { const a = window.__BOSS3D__; a.player.pos.set(0, 0, -11.2); a.advance(0.8); });
  console.log('warp', JSON.stringify(await bm()));
  await page.evaluate(() => window.__BOSS3D__ && window.__BOSS3D__.setPaused(false));
  await page.waitForFunction(() => window.__CROSSY__, null, { timeout: 60000 });
  console.log('handoff', JSON.stringify(await page.evaluate(() => ({ boss3d: !!window.__BOSS3D__, host: !!document.getElementById('boss3d') }))));
  await page.evaluate(() => { window.__vnReady = 0; window.addEventListener('twrpg:vn-ready', () => window.__vnReady++); window.__CROSSY__.setPaused(true); });
  const C = (f, a) => page.evaluate(f, a);
  const adv = (s) => C((s) => window.__CROSSY__.advance(s), s);
  const step = (s) => C((s) => window.__CROSSY__.step(s), s);
  const st = () => C(() => { const c = window.__CROSSY__; return { phase: c.phase, hero: [c.hero.c, c.hero.r], dlg: c.ui.dialog && c.ui.dialog.text.slice(0, Math.floor(c.ui.dialog.shown)), log: c.ui.log && c.ui.log.text, items: c.ui.items && c.ui.items.list.map((i) => i.name + (i.tag ? '/' + i.tag : '')).join(',') }; });
  await step(1.2); await adv(0.01); await page.screenshot({ path: 'cr_road.png' });
  // Hop onto the shoulder from the last lane (cleared). Up = forward (top-right on screen).
  await C(() => { const c = window.__CROSSY__; c.warpTo(0, c.SHOULDER_ROW - 1); for (const l of c.traffic.lanes) l.cars.length = 0; c.press('dir', 'up'); });
  await step(0.4); console.log('A', JSON.stringify(await st()));
  await step(1.2); console.log('B', JSON.stringify(await st()));
  await adv(0.01); await page.screenshot({ path: 'cr_s1_line1.png' });
  const confirm = async () => { await C(() => window.__CROSSY__.press('confirm')); await step(0.15); };
  await confirm(); await confirm(); await step(0.4); console.log('C', JSON.stringify(await st()));
  await confirm(); await confirm(); await step(0.75); console.log('D', JSON.stringify(await st()));
  await adv(0.01); await page.screenshot({ path: 'cr_s2_truck.png' });
  await step(0.1); await adv(0.05); await page.screenshot({ path: 'cr_s3_impact.png' });
  await step(1.2); await adv(0.01); await page.screenshot({ path: 'cr_s4_log.png' }); console.log('F', JSON.stringify(await st()));
  // Right after the death log: ERR flash, then the dating-sim tint.
  await step(2.5); await adv(0.01); await page.screenshot({ path: 'cr_s5_err.png' }); console.log('G', JSON.stringify(await C(() => ({ err: window.__CROSSY__.ui.err, vn: window.__CROSSY__.ui.vn }))));
  await step(1.6); await adv(0.01); await page.screenshot({ path: 'cr_s5b_vn.png' }); console.log('G2', JSON.stringify(await st()));
  await confirm(); await confirm(); await step(0.4);
  await confirm(); await confirm(); await step(0.4); // inner monologue about the voxel Oropham
  console.log('H', JSON.stringify(await st()));
  await adv(0.3); await page.screenshot({ path: 'cr_s6_items.png' });
  // Potion first: fails, back to the list.
  await confirm(); await step(0.6); console.log('I', JSON.stringify(await st()));
  await confirm(); await confirm(); await step(0.5); console.log('J', JSON.stringify(await st()));
  await confirm(); await confirm(); await step(0.5); console.log('K', JSON.stringify(await st()));
  // Pick the pig.
  const idx = await C(() => window.__CROSSY__.ui.items.list.findIndex((i) => i.id === 'village_pig'));
  for (let i = 0; i < idx; i++) { await C(() => window.__CROSSY__.press('dir', 'down')); await step(0.05); }
  await confirm(); await step(0.5); console.log('L', JSON.stringify(await st()));
  await confirm(); await confirm(); await step(1.0);
  await adv(0.01); await page.screenshot({ path: 'cr_s8_wake.png' }); console.log('M', JSON.stringify(await st()));
  await step(1.2); console.log('N', JSON.stringify(await st())); await adv(0.01); await page.screenshot({ path: 'cr_s9_line.png' });
  await confirm(); await confirm(); await step(0.3);
  console.log('O', JSON.stringify(await st()));
  await step(0.6);
  await page.evaluate(() => window.__CROSSY__ && window.__CROSSY__.setPaused(false));
  await page.waitForFunction(() => window.__VN__, null, { timeout: 20000 });
  await page.evaluate(() => localStorage.setItem('twrpg.save.v1', '{"probe":1}'));
  await page.waitForTimeout(2600);
  await page.screenshot({ path: 'cr_s10_vn.png' }); await page.waitForTimeout(0);
  console.log('VN', JSON.stringify(await C(() => ({ crossyGone: !document.getElementById('crossy'), art: window.__VN__.hasIllustration, st: window.__VN__.state.phase }))));
  for (let k = 0; k < 4; k++) { await page.keyboard.press('Enter'); await page.waitForTimeout(300); } // monologue x2, Oropham x2
  await page.waitForTimeout(2600);
  await page.screenshot({ path: 'cr_s11_cutoff.png' });
  console.log('CUT', JSON.stringify(await C(() => ({ ready: window.__vnReady, phase: window.__VN__.state.phase, btn: window.__VN__.layout.btn }))));
  // Click the button (mouse) -> fresh 2D title.
  const btn = await C(() => window.__VN__.layout.btn);
  await Promise.all([page.waitForNavigation({ timeout: 20000 }), page.mouse.click(btn.x + btn.w / 2, btn.y + btn.h / 2)]);
  await page.waitForFunction(() => window.__RPG__, null, { timeout: 20000 });
  await page.waitForTimeout(500);
  console.log('TITLE', JSON.stringify(await page.evaluate(() => ({ url: location.search, scene: window.__RPG__.game.state.scene, save: localStorage.getItem('twrpg.save.v1') }))));
  await page.screenshot({ path: 'cr_s12_title.png' });
  console.log('errors', JSON.stringify(errors));
  await browser.close();
})();
