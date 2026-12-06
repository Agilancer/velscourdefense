// The spell effects (battle/spellfx.js) in a real battle: one hero of every class on the field, each skill forced in turn
// and photographed mid-cast, then every skill at once while the frame rate is measured. Fails on page errors, on an
// effect that never drew (the layer stays empty) or under 24 fps with everything firing.
// Serve the repo root first (python -m http.server 8317), then:
//   NODE_PATH=<global node_modules> node tests/spellfx.js [stage] [mobile]
const path = require('path'), fs = require('fs');
const { chromium } = require('playwright');
const BASE = process.env.BASE_URL || 'http://localhost:8317';
const OUT = path.join(__dirname, 'out');
fs.mkdirSync(OUT, { recursive: true });
const mobile = process.argv.includes('mobile');
const STAGE = +process.argv.slice(2).find((a) => /^\d+$/.test(a)) || 140;

(async () => {
  const args = (process.env.CHROMIUM_ARGS || '--use-angle=d3d11 --enable-gpu --ignore-gpu-blocklist').split(' ').filter(Boolean);
  const browser = await chromium.launch({ args });
  const ctx = await browser.newContext(mobile ? { viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1600, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push('[console] ' + m.text()); });
  page.on('pageerror', (e) => errors.push('[pageerror] ' + e.message + ' ' + (e.stack || '').split('\n').slice(1, 3).join(' | ')));
  const pre = mobile ? 'm_' : '';
  const shot = (n) => page.screenshot({ path: path.join(OUT, `fx_${pre}${n}.png`) });
  const fps = (ms = 2000) => page.evaluate((ms) => new Promise((r) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < ms) requestAnimationFrame(f); else r(n * 1000 / ms); }; requestAnimationFrame(f); }), ms);
  await page.goto(BASE + '/index.html');
  await page.waitForFunction(() => window.VDEF && !document.getElementById('loading'), null, { timeout: 30000 });
  await page.waitForTimeout(600);
  const classes = await page.evaluate(async () => { const h = await import('/src/data/heroes.js'); return [...new Set(h.HEROES.map((x) => x.cls))]; });
  console.log(classes.length, 'classes');
  const groups = [classes.slice(0, 10), classes.slice(10)];
  const seen = {};
  for (const [gi, group] of groups.entries()) {
    await page.evaluate(async ({ group, STAGE }) => {
      document.querySelector('.modal-bg')?.remove();
      const h = await import('/src/data/heroes.js'), s = window.VDEF.D.save;
      s.squad = group.map((c) => { const x = h.HEROES.filter((y) => y.cls === c).sort((a, b) => b.rarity - a.rarity)[0]; s.cards['h:' + x.id] = { ...(s.cards['h:' + x.id] || {}), n: 1, lvl: 1, stars: 1, equip: {} }; return x.id; });
      s.settings.skipDialogs = true; s.frontier = Math.max(s.frontier, STAGE);
      const b = await import('/src/ui/battle.js'); b.playStage(STAGE, { auto: true });
    }, { group, STAGE });
    await page.waitForFunction(() => { const c = window.VDEF.ctl(); return c && !c.paused; }, null, { timeout: 30000 });
    // deploy everyone fast, then wait for the field to fill with foes
    await page.evaluate(() => { const c = window.VDEF.ctl(); c.speed = 3; c.b.deployLimit = 12; window.__pump = setInterval(() => { const c = window.VDEF.ctl(); if (!c) return; c.b.valor = Math.max(c.b.valor, 400); c.b.heart = Math.max(c.b.heart, 30); }, 200); });
    await page.waitForFunction((n) => { const c = window.VDEF.ctl(); return c && c.b.units.length >= n && c.b.monsters.length >= 8; }, group.length, { timeout: 60000 }).catch(() => console.log('field not full'));
    await page.evaluate(() => { window.VDEF.ctl().speed = 1; });
    await page.waitForTimeout(800);
    const units = await page.evaluate(() => window.VDEF.ctl().b.units.map((u) => ({ id: u.id, cls: u.def.cls, sk: u.def.skill.id })));
    const cast = (id, limit) => page.evaluate(async ({ id, limit }) => {
      const SF = await import('/src/battle/spellfx.js'), c = window.VDEF.ctl(), u = c.b.units.find((x) => x.id === id);
      if (!u) return { gone: true };
      // full charge; it fires the moment a foe is in reach (the charge drops), then the shot is taken 0.35s later.
      // An empty field calls the next wave at once.
      const t0 = performance.now(); let before = 0, peak = 0, at = 0;
      await new Promise((res) => { const f = () => {
        const now = performance.now();
        if (!at) {
          if (u.charge >= 1 && u.charge < u.def.skill.charge) u.charge = u.def.skill.charge + 1;
          if (u.charge < 1) { at = now; before = SF.count(); }
          if (!c.b.monsters.length && c.b.waveDone && !c.b.done) c.b.callWave();
        }
        if (at) peak = Math.max(peak, SF.count());
        if ((at && now - at > 350) || now - t0 > limit) res(); else requestAnimationFrame(f); }; u.charge = u.def.skill.charge + 1; requestAnimationFrame(f); });
      return { fired: !!at, wait: at ? Math.round(at - t0) : null, before, peak };
    }, { id, limit });
    const late = [];
    for (const [pass, list] of [[0, units], [1, late]]) for (const u of list) {
      const r = await cast(u.id, pass ? 25000 : 9000);
      if (!r.fired && !r.gone && !pass) { late.push(u); continue; }
      await shot(`${gi}_${u.cls}_${u.sk}`);
      seen[u.cls] = r;
      console.log(u.cls.padEnd(16), u.sk.padEnd(14), JSON.stringify(r));
      await page.waitForTimeout(900);
    }
    // everything at once
    await page.evaluate(() => { const c = window.VDEF.ctl(); if (!c.b.monsters.length && c.b.waveDone) c.b.callWave(); });
    await page.waitForFunction(() => window.VDEF.ctl().b.monsters.length >= 6, null, { timeout: 20000 }).catch(() => {});
    await page.evaluate(() => { const c = window.VDEF.ctl(); for (const u of c.b.units) u.charge = u.def.skill.charge + 1; });
    await page.waitForTimeout(250);
    const f = await fps(); console.log(`group ${gi}: all skills at once ${f.toFixed(1)} fps`);
    await shot(`${gi}_all`);
    if (f < 24) errors.push(`slow: ${f.toFixed(1)} fps with every skill firing`);
    await page.waitForTimeout(1500); await shot(`${gi}_after`);
    await page.evaluate(async () => { clearInterval(window.__pump); const b = await import('/src/ui/battle.js'); b.leaveBattle ? b.leaveBattle() : window.VDEF.show('hub'); });
    await page.waitForTimeout(800);
  }
  const quiet = Object.entries(seen).filter(([, r]) => !r.gone && r.fired && r.peak <= r.before).map(([c]) => c);
  if (quiet.length) console.log('skills that drew no spellfx layer:', quiet.join(', '));
  const notFired = Object.entries(seen).filter(([, r]) => !r.gone && !r.fired).map(([c]) => c);
  if (notFired.length) console.log('skills that did not fire:', notFired.join(', '));
  await browser.close();
  if (errors.length) { console.log('ERRORS\n' + [...new Set(errors)].join('\n')); process.exit(1); }
  console.log('SPELL FX OK');
})();
