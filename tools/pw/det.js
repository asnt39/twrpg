const { chromium } = require('playwright');
const fs = require('fs'); const path = require('path');
const VENDOR = process.env.THREE_DIR || 'vendor/three';
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message + '\n' + e.stack));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push('console ' + m.text()); });
  await page.route(/cdn\.jsdelivr\.net\/npm\/three@0\.187\.0\/(.*)/, async (route) => {
    const rel = route.request().url().replace(/.*three@0\.187\.0\//, '');
    const file = path.join(VENDOR, rel);
    return fs.existsSync(file) ? route.fulfill({ body: fs.readFileSync(file), contentType: 'application/javascript' }) : route.fulfill({ status: 404, body: 'nf' });
  });
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await page.goto('http://localhost:8765/index.html?boss3d=1&dyn=0&skip=1');
  await page.waitForFunction(() => window.__BOSS3D__ && window.__BOSS3D__.mode === 'fight', null, { timeout: 30000 }); await page.evaluate(() => window.__BOSS3D__.setPaused(true));
  const adv = (s) => page.evaluate((s) => window.__BOSS3D__.advance(s), s);
  const st = () => page.evaluate(() => { const B = window.__BOSS3D__; const g = B.game; return { mode: B.mode, p: g.player.state, php: Math.round(g.player.hp), b: g.boss.state, bhp: Math.round(g.boss.hp), post: Math.round(g.boss.posture), dist: +Math.hypot(g.player.pos.x - g.boss.pos.x, g.player.pos.z - g.boss.pos.z).toFixed(1) }; });
  const shot = async (n) => { await page.waitForTimeout(150); await page.screenshot({ path: n + '.png' }); };
  // keep the boss passive while staging
  await page.evaluate(() => { const g = window.__BOSS3D__.game; g.boss.idleFor = 99; g.boss.pos.set(0, 0, 2.5); g.player.pos.set(0, 0, -1.2); });
  await adv(0.5);
  // parry
  await page.keyboard.press('KeyL');
  await adv(0.05);
  const out = await page.evaluate(() => { const g = window.__BOSS3D__.game; return g.resolveBossHit({ dmg: 26, parry: true, posture: 20, from: g.boss.pos.clone(), source: 'blade' }); });
  console.log('parry ->', out);
  await adv(0.12);
  await shot('d_parry');
  await adv(1.0);
  // light combo
  await page.keyboard.press('KeyJ'); await adv(0.2); await shot('d_light1a');
  await adv(0.15); await shot('d_light1b');
  await page.keyboard.press('KeyJ'); await adv(0.35); await shot('d_light2');
  await page.keyboard.press('KeyJ'); await adv(0.4); await shot('d_light3');
  await adv(0.8);
  console.log('after combo', JSON.stringify(await st()));
  await page.keyboard.press('KeyK'); await adv(0.6); await shot('d_heavy_a'); await adv(0.12); await shot('d_heavy_b');
  await adv(1.0);
  console.log('after heavy', JSON.stringify(await st()));
  // roll
  await page.keyboard.down('KeyA'); await page.keyboard.press('Space'); await adv(0.25); await page.keyboard.up('KeyA'); await shot('d_roll'); await adv(0.8);
  // stagger + riposte
  await page.evaluate(() => { const g = window.__BOSS3D__.game; g.boss.addPosture(200); });
  await adv(0.05); await shot('d_stagger0');
  await adv(0.6); await shot('d_stagger');
  await page.evaluate(() => { const g = window.__BOSS3D__.game; const b = g.boss; g.player.pos.set(b.pos.x + Math.sin(b.yaw) * 2.4, 0, b.pos.z + Math.cos(b.yaw) * 2.4); });
  await page.keyboard.press('KeyJ'); await adv(0.34); await shot('d_rip1');
  await adv(0.7); await shot('d_rip2');
  console.log('riposte', JSON.stringify(await st()));
  await adv(2.5);
  console.log('after rip', JSON.stringify(await st()));
  // boss attacks showcase
  for (const name of ['combo', 'thrust', 'leap', 'wave', 'rune']) {
    await page.evaluate((n) => { const g = window.__BOSS3D__.game; g.player.hp = 100; g.player.pos.set(0, 0, -1.5); g.boss.pos.set(0, 0, name === 'combo' ? 2.5 : 6); g.boss._startAttack(n); }, name);
    const marks = { combo: [1.0, 1.15, 1.85, 2.5], thrust: [0.7, 1.12], leap: [0.9, 1.5, 1.75], wave: [0.62, 1.2], rune: [0.8, 1.6] }[name];
    let t = 0;
    for (const m of marks) { await adv(m - t); t = m; await shot(`b_${name}_${m}`); }
    await adv(3.2 - t);
    console.log(name, JSON.stringify(await st()));
  }
  // phase 2
  await page.evaluate(() => { const b = window.__BOSS3D__.game.boss; b.idleFor = 0; b.takeHit(b.hp - 600, 0); });
  await adv(1.0); await shot('d_roar'); await adv(2.5); await shot('d_phase2');
  console.log('phase2', JSON.stringify(await st()));
  // death
  await page.evaluate(() => { const g = window.__BOSS3D__.game; g.player.hp = 1; g.resolveBossHit({ dmg: 50, parry: false, knock: true, from: g.boss.pos.clone(), source: 'rune' }); });
  await adv(2.5); await shot('d_dead');
  await page.keyboard.press('Enter'); await adv(1.5);
  console.log('retry', JSON.stringify(await st()));
  await shot('d_retry');
  await page.evaluate(() => window.__BOSS3D__.killBoss());
  await adv(2.0); await shot('v1'); await adv(2.0); await shot('v2'); await adv(2.5); await shot('v3'); await adv(3.5); await shot('v4');
  console.log('victory', JSON.stringify(await st()));
  console.log(errors.slice(0, 20).join('\n'));
  await browser.close();
})();
