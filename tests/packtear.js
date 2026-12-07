// The pack tear, by hand: drag along the seam (the strip peels and curls behind the pointer), let go half way (it flops),
// grab it again and rip it off; the strip flies, the cards slide out, every card is revealed. Then a tap-only pack and
// a "Reveal all" pack. Frame time is measured while tearing. Screenshots in tests/out/tear_*.png.
// Serve the repo root first (python -m http.server 8317), then:
//   NODE_PATH=<global node_modules> node tests/packtear.js [mobile]
const path = require('path'), fs = require('fs');
const { chromium } = require('playwright');
const BASE = process.env.BASE_URL || 'http://localhost:8317';
const OUT = path.join(__dirname, 'out');
fs.mkdirSync(OUT, { recursive: true });
const mobile = process.argv.includes('mobile');

(async () => {
  const args = (process.env.CHROMIUM_ARGS || '--use-angle=d3d11 --enable-gpu --ignore-gpu-blocklist').split(' ').filter(Boolean);
  const browser = await chromium.launch({ args });
  const ctx = await browser.newContext(mobile ? { viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1600, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push('[console] ' + m.text()); });
  page.on('pageerror', (e) => errors.push('[pageerror] ' + e.message));
  const pre = mobile ? 'm_' : '';
  const shot = (n) => page.screenshot({ path: path.join(OUT, `tear_${pre}${n}.png`) });
  const fail = (m) => { errors.push(m); console.log('FAIL', m); };
  await page.goto(BASE + '/index.html');
  await page.waitForFunction(() => window.VDEF && !document.getElementById('loading'), null, { timeout: 30000 });
  await page.waitForTimeout(800);
  const open = (id) => page.evaluate(async (id) => {
    document.querySelector('.modal-bg')?.remove(); window.VDEF.D.save.shards = 50000;
    const g = await import('/src/meta/gacha.js'), p = await import('/src/cards/pack3d.js');
    const pack = g.PACK_BY_ID[id], res = g.openPack(window.VDEF.D.save, pack, false);
    window.__n = res.length; window.__pack = p.openPack3D(pack, res);
  }, id);
  const seam = async () => { await page.waitForFunction(() => { const s = document.querySelector('.p3-swipe'); return s && s.getBoundingClientRect().width > 40; }, null, { timeout: 20000 }); await page.waitForTimeout(1200); return page.evaluate(() => { const r = document.querySelector('.p3-swipe').getBoundingClientRect(); return { x: r.left, y: r.top + 3, w: r.width }; }); };
  const fps = () => page.evaluate(() => new Promise((r) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 1000) requestAnimationFrame(f); else r(n); }; requestAnimationFrame(f); }));
  const doneBtn = () => page.waitForSelector('#pack3d .btn.green', { timeout: 30000 });
  // a tap during an Epic or better's call-out hurries it rather than revealing the next card: tap on until all are out
  const tapUntilDone = async (c, max = 10) => { for (let i = 0; i < max && !(await page.$('#pack3d .btn.green')); i++) { await page.mouse.click(c[0], c[1]); await page.waitForTimeout(1300); } };

  // 1. by hand, with a let-go half way
  await open('armory');
  const s = await seam(); await shot('1_sealed');
  await page.mouse.move(s.x + 4, s.y); await page.mouse.down();
  for (let i = 1; i <= 14; i++) { await page.mouse.move(s.x + 4 + i * s.w * 0.035, s.y - i * 6); await page.waitForTimeout(40); }
  await shot('2_peeling');
  const f = await fps(); console.log('fps while held:', f); if (f < 20) fail('slow tear: ' + f + ' fps');
  await page.mouse.up(); await page.waitForTimeout(700); await shot('3_flopped');
  const st = await page.evaluate(() => document.querySelector('.p3-hint').textContent);
  await page.mouse.move(s.x + s.w * 0.3, s.y - 20); await page.mouse.down();
  for (let i = 1; i <= 16; i++) { await page.mouse.move(s.x + s.w * (0.3 + i * 0.06), s.y - 20 - i * 14); await page.waitForTimeout(35); if (i === 8) await shot('4_ripping'); }
  await page.mouse.up(); await page.waitForTimeout(250); await shot('5_free');
  await page.waitForTimeout(500); await shot('6_sliding');
  await page.waitForTimeout(1000); await shot('7_stack');
  const n = await page.evaluate(() => window.__n);
  const c = mobile ? [422, 290] : [800, 700];   // (the phone is held sideways: 844x390)
  for (let i = 0; i < n; i++) { await page.mouse.click(c[0], c[1]); await page.waitForTimeout(i === 0 ? 520 : 1250); if (i === 0) { await shot('8_reveal'); await page.waitForTimeout(800); } }
  await tapUntilDone(c); await doneBtn(); await page.waitForTimeout(900); await shot('9_all');
  await page.click('#pack3d .btn.green'); await page.waitForTimeout(400);
  console.log('by hand: ok', st ? '(hint left: ' + st + ')' : '');
  // 2. a tap tears it for you; taps made while it opens are kept
  await open('bestiary'); await seam();
  for (let i = 0; i < 12; i++) { await page.mouse.click(c[0], c[1]); await page.waitForTimeout(i ? 700 : 300); if (i === 0) await shot('a_tap_tearing'); }
  await tapUntilDone(c); await doneBtn(); await page.waitForTimeout(800); await shot('b_tap_done');
  await page.click('#pack3d .btn.green'); await page.waitForTimeout(400);
  console.log('tap only: ok');
  // 3. Reveal all
  await open('armory'); await seam();
  await page.click('#pack3d [data-k=skip]'); await doneBtn(); await page.waitForTimeout(900); await shot('c_skip');
  await page.click('#pack3d .btn.green');
  console.log('reveal all: ok');
  await browser.close();
  if (errors.length) { console.log('ERRORS\n' + errors.join('\n')); process.exit(1); }
  console.log('PACK TEAR OK');
})();
