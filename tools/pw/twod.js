const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push('console ' + m.text()); });
  page.on('request', (r) => { if (/three|boss3d/.test(r.url())) errors.push('UNEXPECTED REQ ' + r.url()); });
  await page.goto('http://localhost:8765/index.html');
  await page.waitForTimeout(3000);
  await page.screenshot({ path: 'twod.png' });
  console.log(JSON.stringify(await page.evaluate(() => ({ rpg: !!window.__RPG__, boss: !!window.__BOSS3D__, gameVisible: getComputedStyle(document.getElementById('game')).display }))));
  console.log(errors.join('\n') || 'no errors');
  await browser.close();
})();
