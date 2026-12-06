// VELSCOUR DEFENSE on phones held sideways (it is played in landscape only), touch: the title screen, every menu, a
// briefing, the hero sheet, a gear card, trophies, the Modes, a battle (pinch zoom), a result, a 3D pack and the card
// inspector, at the sizes of an iPhone SE, an iPhone 14, an iPhone Pro Max, an Android phone and Safari with its bars.
// Each view is checked for anything wider or taller than the screen that can't be scrolled to; shots in tests/out/.
// 'upright' holds a phone upright: the turn-your-device overlay must cover everything, and a battle must stop on its
// pause menu and still be there when the phone is turned back.
// Serve the repo root first (python -m http.server 8317), then:
//   NODE_PATH=<global node_modules> node tests/iphone.js [se|iphone|promax|android|safari|upright ...]
const path = require('path'), fs = require('fs');
const { chromium } = require('playwright');
const BASE = process.env.BASE_URL || 'http://localhost:8317';
const OUT = path.join(__dirname, 'out');
fs.mkdirSync(OUT, { recursive: true });
const want = process.argv.slice(2);
const SIZES = { se: { width: 667, height: 375 }, iphone: { width: 844, height: 390 }, promax: { width: 932, height: 430 }, android: { width: 800, height: 360 }, safari: { width: 750, height: 340 } };
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';

// anything off-screen in a container that doesn't scroll is a layout bug
const overflow = () => {
  const W = innerWidth, H = innerHeight, bad = [];
  const scrolls = (e) => { for (let p = e.parentElement; p; p = p.parentElement) { const s = getComputedStyle(p); if (/(auto|scroll)/.test(s.overflowX + s.overflowY) && (p.scrollWidth > p.clientWidth + 1 || p.scrollHeight > p.clientHeight + 1)) return true; } return false; };
  for (const e of document.querySelectorAll('#ui *, #pack3d *, #dlg *')) {
    let r = e.getBoundingClientRect();
    if (!r.width || !r.height || getComputedStyle(e).visibility === 'hidden') continue;
    // what an ancestor clips (overflow hidden) is not on screen: measure the visible part
    let [l, t, rt, bt] = [r.left, r.top, r.right, r.bottom];
    for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) { if (getComputedStyle(p).overflow === 'visible') continue; const q = p.getBoundingClientRect(); l = Math.max(l, q.left); t = Math.max(t, q.top); rt = Math.min(rt, q.right); bt = Math.min(bt, q.bottom); }
    if (rt - l < 1 || bt - t < 1) continue;
    r = { left: l, top: t, right: rt, bottom: bt, width: rt - l, height: bt - t };
    if ((r.right > W + 2 || r.left < -2 || r.bottom > H + 2 || r.top < -2) && !scrolls(e)) bad.push(`${e.tagName.toLowerCase()}.${String(e.className).split(' ')[0]} ${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}x${Math.round(r.height)}`);
  }
  if (document.documentElement.scrollWidth > W + 1) bad.push('page scrolls sideways: ' + document.documentElement.scrollWidth);
  return bad.slice(0, 8);
};

(async () => {
  const browser = await chromium.launch({ args: (process.env.CHROMIUM_ARGS || '').split(' ').filter(Boolean) });
  let problems = 0;
  const boot = async (vp) => {
    const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 3, isMobile: true, hasTouch: true, userAgent: UA });
    const page = await ctx.newPage(), errors = [];
    page.on('pageerror', (e) => errors.push('[pageerror] ' + e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push('[console] ' + m.text()); });
    await page.addInitScript(() => { try { localStorage.removeItem('velscour_defense_v1'); } catch { /* */ } });
    await page.goto(BASE + '/index.html');
    await page.waitForFunction(() => window.VDEF && !document.getElementById('loading'), null, { timeout: 30000 });
    return { ctx, page, errors };
  };
  for (const [name, vp] of Object.entries(SIZES)) {
    if (want.length && !want.includes(name)) continue;
    const { ctx, page, errors } = await boot(vp);
    const shot = (n) => page.screenshot({ path: path.join(OUT, `iphone_${name}_${n}.png`) });
    const check = async (n, wait = 700) => {
      await page.waitForTimeout(wait); await shot(n);
      const bad = await page.evaluate(overflow);
      console.log(bad.length ? 'FIT ' : 'ok  ', name, n, bad.length ? '\n       ' + bad.join('\n       ') : '');
      problems += bad.length ? 1 : 0;
    };
    await check('title', 1600);
    await page.click('.ts-start'); await page.waitForSelector('.hub', { timeout: 5000 });
    // a Commander some weeks in: stage 60, gold and shards, a few packs of cards
    await page.evaluate(async () => {
      const { D } = window.VDEF, g = await import('/src/meta/gacha.js');
      Object.assign(D.save, { frontier: 60, gold: 250000, shards: 20000, essence: 3000 });
      for (const id of ['heroes', 'heroes', 'armory', 'forge', 'reliquary', 'bestiary', 'bestiary']) g.openPack(D.save, g.PACK_BY_ID[id], id === 'heroes');
    });
    for (const s of ['hub', 'campaign', 'squad', 'summon', 'modes', 'works', 'rewards', 'settings']) {
      await page.evaluate((s) => window.VDEF.show(s), s); await check(s, s === 'summon' ? 1500 : 800);
    }
    await page.evaluate(() => window.VDEF.show('collection')); await check('cards', 1800);
    await page.click('.tabs .tab:nth-child(7)'); await check('trophies', 1800);
    await page.evaluate(() => window.VDEF.show('hero', { id: 'corwin' })); await check('hero_sheet', 1500);
    await page.evaluate(() => { const s = document.querySelector('.screen'); s.scrollTop = s.scrollHeight; }); await check('hero_sheet_bottom', 400);
    await page.click('.card-slot'); await check('gear_picker', 1500);
    await page.evaluate(() => document.querySelector('.modal-bg')?.remove());
    await page.evaluate(() => window.VDEF.show('collection')); await page.waitForTimeout(400);
    await page.click('.tabs .tab:nth-child(2)'); await page.waitForTimeout(900);
    await page.click('.cards .cardv'); await check('gear_card', 1200);
    await page.evaluate(() => document.querySelector('.modal-bg')?.remove());
    await page.evaluate(async () => { const c = await import('/src/ui/campaign.js'); window.VDEF.show('campaign'); await c.brief(50); }); await check('briefing', 1400);
    // the briefing's Begin is on screen without scrolling
    const go = await page.evaluate(() => { const r = document.querySelector('.modal [data-k=go]').getBoundingClientRect(); return r.bottom <= innerHeight && r.right <= innerWidth; });
    if (!go) { console.log('FAIL', name, 'briefing: Begin is off screen'); problems++; }
    await page.evaluate(() => document.querySelector('.modal-bg')?.remove());
    // a battle: the HUD, a pinch, the pause menu, the result
    await page.evaluate(async () => { window.VDEF.D.save.settings.autoBattle = true; const b = await import('/src/ui/battle.js'); b.playMode('siege'); });
    await page.waitForSelector('.bhud-top', { timeout: 30000 });
    await page.evaluate(() => { const c = window.VDEF.ctl(); c.speed = 3; });
    await check('battle', 6000);
    const z = await page.evaluate(() => { const v = window.VDEF.ctl().view, z0 = v.zoom; v.zoomBy(1.8, innerWidth / 2, innerHeight / 2); return [z0, v.zoom]; });
    await check('battle_zoomed', 600);
    console.log('      zoom', z.map((v) => v.toFixed(2)).join(' -> '));
    await page.evaluate(() => window.VDEF.ctl().view.resetView());
    await page.click('[data-k=pause]'); await check('pause', 500);
    await page.click('.modal .btn.red');
    await page.waitForSelector('.result', { timeout: 20000 }); await check('result', 600);
    await page.evaluate(async () => { const b = await import('/src/ui/battle.js'); b.leaveBattle(); window.VDEF.show('hub'); });
    // the 3D pack and the inspector
    await page.evaluate(async () => {
      const g = await import('/src/meta/gacha.js'), p = await import('/src/cards/pack3d.js');
      const pack = g.PACK_BY_ID.armory; p.openPack3D(pack, g.openPack(window.VDEF.D.save, pack, false));
    });
    await page.waitForSelector('#pack3d canvas', { timeout: 30000 }); await check('pack', 1800);
    for (let i = 0; i < 3; i++) { await page.mouse.click(vp.width / 2, vp.height * 0.45); await page.waitForTimeout(2200); }
    await check('pack_reveal', 300);
    await page.click('#pack3d [data-k=skip]');
    await page.waitForSelector('#pack3d .btn.green', { timeout: 30000 }); await check('pack_all', 1200);
    await page.click('#pack3d .btn.green'); await page.waitForTimeout(400);
    await page.evaluate(async () => { const p = await import('/src/cards/pack3d.js'), c = await import('/src/data/cards.js'); p.inspectCard(c.CARDS['h:varric'], { lvl: 40, stars: 3, foil: true }); });
    await page.waitForSelector('#pack3d canvas', { timeout: 30000 }); await check('inspect', 2200);
    await page.click('#pack3d [data-k=close]');
    console.log(errors.length ? errors.slice(0, 10).join('\n') : `${name}: no errors`);
    problems += errors.length;
    await ctx.close();
  }
  if (!want.length || want.includes('upright')) {
    // held upright: the overlay covers everything; turned sideways it goes; a battle turned upright stops on its pause menu
    const { ctx, page, errors } = await boot({ width: 390, height: 844 });
    const covered = () => page.evaluate(() => { const r = document.getElementById('rotate'), b = r.getBoundingClientRect(), s = getComputedStyle(r);
      return s.display !== 'none' && b.left <= 0 && b.top <= 0 && b.right >= innerWidth && b.bottom >= innerHeight && document.elementFromPoint(innerWidth / 2, innerHeight / 2)?.closest('#rotate') !== null; });
    const say = (ok, what) => { console.log(ok ? 'ok  ' : 'FAIL', 'upright', what); if (!ok) problems++; };
    await page.waitForTimeout(800); await page.screenshot({ path: path.join(OUT, 'iphone_upright.png') });
    say(await covered(), 'the turn-your-device overlay covers the title');
    await page.setViewportSize(SIZES.iphone); await page.waitForTimeout(600);
    say(!(await covered()), 'turned sideways, the overlay is gone');
    await page.click('.ts-start'); await page.waitForSelector('.hub', { timeout: 5000 });
    // the tap asked for full screen (a phone's browser grants it): leave it, or the window can't be turned again here
    say(await page.evaluate(() => !!document.fullscreenElement), 'the title tap went full screen');
    await page.evaluate(() => document.exitFullscreen()); await page.waitForTimeout(300);
    await page.evaluate(async () => { Object.assign(window.VDEF.D.save, { frontier: 60 }); const b = await import('/src/ui/battle.js'); b.playMode('siege'); });
    await page.waitForSelector('.bhud-top', { timeout: 30000 }); await page.waitForTimeout(1500);
    const t0 = await page.evaluate(() => window.VDEF.ctl().b.t);
    await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(1500);
    say(await covered(), 'mid-battle, upright: the overlay covers the battle');
    const st = await page.evaluate(() => ({ paused: window.VDEF.ctl().paused, menu: !!document.querySelector('.modal h2'), t: window.VDEF.ctl().b.t }));
    say(st.paused && st.menu, 'the battle stopped on its pause menu');
    await page.waitForTimeout(1000);
    say((await page.evaluate(() => window.VDEF.ctl().b.t)) === st.t, `no battle time passes while upright (${t0.toFixed(1)}s before)`);
    await page.setViewportSize(SIZES.iphone); await page.waitForTimeout(600);
    say(await page.evaluate(() => window.VDEF.ctl().paused && !!document.querySelector('.modal h2')), 'turned back, the pause menu waits');
    await page.screenshot({ path: path.join(OUT, 'iphone_upright_back.png') });
    console.log(errors.length ? errors.slice(0, 10).join('\n') : 'upright: no errors');
    problems += errors.length;
    await ctx.close();
  }
  process.exitCode = problems ? 1 : 0;
  await browser.close();
})();
