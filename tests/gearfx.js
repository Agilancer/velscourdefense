// The gear on the heroes (art/heldfx.js): weapons of every rarity and element, enchanted +0..+5, and relics of several
// rarities whose jewel turns round the hero. Twelve decorated heroes take the field and are photographed zoomed in,
// then a hero card face and the title screen with them; the frame rate is measured with all twelve on the field.
// Fails on page errors, a hero whose gear layer never drew, or under 24 fps (the frame rate without the layer is shown).
// Serve the repo root first (python -m http.server 8317), then:
//   NODE_PATH=<global node_modules> node tests/gearfx.js [mobile] [quick]
const path = require('path'), fs = require('fs');
const { chromium } = require('playwright');
const BASE = process.env.BASE_URL || 'http://localhost:8317';
const OUT = path.join(__dirname, 'out');
fs.mkdirSync(OUT, { recursive: true });
const mobile = process.argv.includes('mobile'), quick = process.argv.includes('quick');   // quick: no battle

(async () => {
  const args = (process.env.CHROMIUM_ARGS || '--use-angle=d3d11 --enable-gpu --ignore-gpu-blocklist').split(' ').filter(Boolean);
  const browser = await chromium.launch({ args });
  const ctx = await browser.newContext(mobile ? { viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1600, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push('[console] ' + m.text()); });
  page.on('pageerror', (e) => errors.push('[pageerror] ' + e.message + ' ' + (e.stack || '').split('\n').slice(1, 3).join(' | ')));
  const pre = mobile ? 'm_' : '';
  const shot = (n, clip) => page.screenshot({ path: path.join(OUT, `gear_${pre}${n}.png`), clip });
  const fps = (ms = 2500) => page.evaluate((ms) => new Promise((r) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < ms) requestAnimationFrame(f); else r(n * 1000 / ms); }; requestAnimationFrame(f); }), ms);
  await page.goto(BASE + '/index.html');
  await page.waitForFunction(() => window.VDEF && !document.getElementById('loading'), null, { timeout: 30000 });
  await page.waitForTimeout(600);

  // twelve heroes of twelve classes: weapon rarities 0..5 twice over (elements as the designs have them), enchants
  // +0..+5, an off-hand where the class has one, and relics Common to Mythic at refines 0..5
  const kit = await page.evaluate(async () => {
    document.querySelector('.modal-bg')?.remove();
    const H = await import('/src/data/heroes.js'), { CARDS } = await import('/src/data/cards.js'), s = window.VDEF.D.save;
    const classes = [...new Set(H.HEROES.map((x) => x.cls))].slice(0, 12), all = Object.values(CARDS);
    const relics = all.filter((c) => c.type === 'relic'), out = [];
    classes.forEach((cls, i) => {
      const hero = H.HEROES.filter((y) => y.cls === cls).sort((a, b) => b.rarity - a.rarity)[0], want = i % 6, ref = (i * 5 + 1) % 6;
      const ws = all.filter((c) => c.type === 'weapon' && c.cls === cls), os = all.filter((c) => c.type === 'offhand' && c.cls === cls);
      const pick = (L, r) => L.filter((c) => c.rarity === r).sort((a, b) => (a.el ? 0 : 1) - (b.el ? 0 : 1))[i >> 1 & 1] || L.filter((c) => c.rarity <= r).sort((a, b) => b.rarity - a.rarity)[0];
      const w = pick(ws, want), o = os.length ? pick(os, Math.min(5, want + 1) % 6) : null;
      const rr = (i + 2) % 6, rel = relics.filter((c) => c.rarity === rr)[i % 3] || relics.filter((c) => c.rarity === rr)[0];
      const equip = {};
      for (const [slot, g, r] of [['weapon', w, ref], ['offhand', o, (ref + 2) % 6], ['relic', rel, (i * 2) % 6]]) if (g) { equip[slot] = g.id; s.cards[g.id] = { ...(s.cards[g.id] || {}), n: 1, refine: r }; }
      s.cards['h:' + hero.id] = { ...(s.cards['h:' + hero.id] || {}), n: 1, lvl: 30, stars: 3, equip };
      out.push({ hero: hero.id, cls, weapon: w && `${w.name} (r${w.rarity} ${w.el || '-'} +${ref})`, offhand: o && `${o.name} (r${o.rarity})`, relic: rel && `${rel.name} ${rel.gem} (r${rel.rarity} +${(i * 2) % 6})` });
    });
    s.squad = out.map((x) => x.hero);
    s.settings.skipDialogs = true; s.frontier = Math.max(s.frontier, 140);
    return out;
  });
  for (const k of kit) console.log(k.cls.padEnd(16), (k.weapon || '').padEnd(40), (k.offhand || '').padEnd(28), k.relic);

  // a hero card face with its gear painted in, and the same hero's live portrait
  await page.evaluate(async () => {
    const { CARDS } = await import('/src/data/cards.js'), { ensureCardArt, renderCard } = await import('/src/cards/cardart.js'), { unitDef } = await import('/src/meta/power.js');
    const s = window.VDEF.D.save, box = document.createElement('div');
    box.id = 'gearcards'; box.style.cssText = 'position:fixed;left:0;top:0;z-index:99999;background:#0b0b12;display:flex;gap:6px;padding:6px;flex-wrap:wrap';
    for (const id of s.squad.slice(0, 6)) {
      const card = CARDS['h:' + id], d = unitDef(id, s), e = { ...s.cards['h:' + id], look: d.look };
      await ensureCardArt(card, true, e);
      const c = renderCard(card, e, 0.5, d), cc = document.createElement('canvas'); cc.width = c.width; cc.height = c.height;
      cc.style.width = (c.width / devicePixelRatio) + 'px'; cc.getContext('2d').drawImage(c, 0, 0); box.appendChild(cc);
    }
    document.body.appendChild(box);
  });
  await page.waitForTimeout(400);
  await shot('cards');
  await page.evaluate(() => document.getElementById('gearcards').remove());

  // a lineup: the twelve drawn exactly as the field draws them (world px, UNIT_H tall), at the default zoom and close
  await page.evaluate(async () => {
    const HA = await import('/src/art/heroart.js'), { drawHeroFx, loadGemArt } = await import('/src/art/heldfx.js'), { unitDef } = await import('/src/meta/power.js');
    const s = window.VDEF.D.save, looks = s.squad.map((id) => unitDef(id, s).look);
    await loadGemArt();
    await Promise.all(looks.map((L) => HA.loadHeroArt(L.cls).catch(() => {})));
    await Promise.all(looks.map((L) => HA.loadHeroHD(L).catch(() => {})));
    const dpr = devicePixelRatio, W = innerWidth, H = innerHeight, cv = document.createElement('canvas');
    cv.id = 'lineup'; cv.width = W * dpr; cv.height = H * dpr; cv.style.cssText = `position:fixed;inset:0;width:${W}px;height:${H}px;z-index:99999`;
    document.body.appendChild(cv);
    const ctx = cv.getContext('2d'), t0 = performance.now(), all = looks.map((_, i) => i);
    window.__rows = [[1.1, all, 0.27], [2.3, all.slice(0, 6), 0.62], [2.3, all.slice(6), 0.97]];
    const frame = () => {
      if (!cv.isConnected) return;
      const t = (performance.now() - t0) / 1000 + 3;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      const g = ctx.createLinearGradient(0, 0, 0, cv.height); g.addColorStop(0, '#1b1512'); g.addColorStop(1, '#2a1d17'); ctx.fillStyle = g; ctx.fillRect(0, 0, cv.width, cv.height);
      for (const [Z0, ids, fy] of window.__rows) {
        const Z = Z0 * Math.min(1, H / 900);   // a phone: the same rows, smaller
        const n = ids.length, gap = W / n;
        for (let i = 0; i < n; i++) {
          const L = looks[ids[i]], img = HA.heroCanvas(L, HA.HDK); if (!img) continue;
          ctx.setTransform(dpr * Z, 0, 0, dpr * Z, (gap * (i + 0.5)) * dpr, (fy * H - 6) * dpr);
          ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.beginPath(); ctx.ellipse(0, 0, 19, 8, 0, 0, 7); ctx.fill();
          const sc = 78 / (img.feet - img.headTop), w = img.width * sc, h = img.height * sc, ak = w / HA.FRAME_W;
          const map = (ax, ay) => [-w / 2 + ax * ak, -img.feet * sc + ay * h / HA.FRAME_H], fxo = { size: 2.1, gemSize: 12.5, quality: 1, seed: ids[i] * 7, dpr: dpr * Z };
          if (i % 2) ctx.scale(-1, 1);
          if (L.gem) drawHeroFx(ctx, img, L, t, map, ak, 'back', fxo);
          ctx.drawImage(img, -w / 2, -img.feet * sc, w, h);
          drawHeroFx(ctx, img, L, t, map, ak, 'front', fxo);
        }
      }
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  });
  await page.waitForTimeout(900);
  await shot('lineup');
  await page.waitForTimeout(700);
  await shot('lineup_b');
  // the closest zoom (3.2), the fanciest four, a strip of instants
  await page.evaluate(() => { window.__rows = [[3.2, [3, 4, 5, 9], 0.9]]; });
  for (let i = 0; i < 6; i++) { await page.waitForTimeout(160); await shot('lineup_close_' + i); }
  await page.evaluate(() => document.getElementById('lineup').remove());

  // the title screen: the squad's first four, gear live
  await page.evaluate(() => window.VDEF.show('title'));
  await page.waitForTimeout(1800);
  await shot('title');

  // the battle: everyone deployed, then the camera close on them
  if (!quick) {
  await page.evaluate(async () => { window.VDEF.show('hub'); const b = await import('/src/ui/battle.js'); b.playStage(140, { auto: true }); });
  await page.waitForFunction(() => { const c = window.VDEF.ctl(); return c && !c.paused; }, null, { timeout: 30000 });
  await page.evaluate(() => { const c = window.VDEF.ctl(); c.speed = 3; c.b.deployLimit = 12; window.__pump = setInterval(() => { const c = window.VDEF.ctl(); if (!c) return; c.b.valor = Math.max(c.b.valor, 400); c.b.heart = Math.max(c.b.heart, 30); }, 200); });
  await page.waitForFunction(() => { const c = window.VDEF.ctl(); return c && c.b.units.filter((u) => !u.def.ally).length >= c.b.squad.filter((d) => !d.ally).length; }, null, { timeout: 60000 }).catch(() => console.log('the squad not all deployed'));
  // a squad holds ten: the last of the twelve join it here, on free posts
  await page.evaluate(async () => {
    const c = window.VDEF.ctl(), b = c.b, s = window.VDEF.D.save, { unitDef } = await import('/src/meta/power.js'), HA = await import('/src/art/heroart.js');
    for (const id of s.squad) {
      if (b.squad.some((d) => d.id === id)) continue;
      const d = unitDef(id, s); await HA.loadHeroArt(d.cls); await HA.loadHeroHD(d.look).catch(() => {});
      b.squad.push(d); b.cooldown.push(0);
      const p = b.map.posts.find((q) => b.postFree(q.id));
      if (p) { b.valor = Math.max(b.valor, 999); b.deployLimit = 99; b.deploy(b.squad.length - 1, p.id); }
    }
    c.speed = 1;
  });
  await page.waitForTimeout(1200);
  const n = await page.evaluate(() => window.VDEF.ctl().b.units.length);
  console.log(n, 'heroes on the field, zoom', await page.evaluate(() => window.VDEF.ctl().view.zoom.toFixed(2)));
  await shot('field');
  const f1 = await fps();
  await page.evaluate(() => { window.VDEF.ctl().view.gearFx = false; });
  const f0 = await fps();
  await page.evaluate(() => { window.VDEF.ctl().view.gearFx = true; });
  console.log(`${n} decorated heroes: ${f1.toFixed(1)} fps (${f0.toFixed(1)} with the gear layer off)`);
  if (f1 < 24) errors.push(`slow: ${f1.toFixed(1)} fps with ${n} decorated heroes`);

  // every hero has gear pieces cached on its sprite (the layer drew)
  const bare = await page.evaluate(async () => {
    const c = window.VDEF.ctl(), { heroCanvas } = await import('/src/art/heroart.js');
    return c.b.units.filter((u) => !(heroCanvas(u.def.look, 4)?.pieces?.length)).map((u) => u.def.cls);
  });
  if (bare.length) errors.push('no gear pieces on: ' + bare.join(', '));

  // close-ups: pairs of heroes at zoom 1.6 and 2.6 (the closest a player gets with a pinch)
  const us = await page.evaluate(() => { const c = window.VDEF.ctl(); return c.b.units.map((u) => ({ id: u.id, cls: u.def.cls })); });
  for (const [k, zi] of [[0, 1.6], [3, 2.6], [6, 2.6], [9, 2.6]]) {
    const u = us[k]; if (!u) continue;
    const r = await page.evaluate(({ id, zi }) => {
      const c = window.VDEF.ctl(), v = c.view, u = c.b.units.find((x) => x.id === id);
      v.resetView();
      const [x, y] = v.toScreen(u.x, u.y, u.z);
      v.zoomBy(zi, x, y - 40 * v.zoom);
      const [X, Y] = v.toScreen(u.x, u.y, u.z);
      return { X, Y, z: v.zoom };
    }, { id: u.id, zi });
    await page.waitForTimeout(500);
    const vw = page.viewportSize(), w = Math.min(vw.width, 150 * r.z * 2.4), h = Math.min(vw.height, 130 * r.z);
    const clip = { x: Math.max(0, Math.min(vw.width - w, r.X - w / 2)), y: Math.max(0, Math.min(vw.height - h, r.Y - h * 0.8)), width: w, height: h };
    await shot(`close_${k}_${u.cls}`, clip);
    await page.waitForTimeout(350);
    await shot(`close_${k}_${u.cls}_b`, clip);
  }
  await page.evaluate(() => window.VDEF.ctl().view.resetView());
  const f2 = await fps(); console.log(`after close-ups: ${f2.toFixed(1)} fps`);

  // the victory MVP portrait: win the stage and look at the result screen
  await page.evaluate(() => { clearInterval(window.__pump); const c = window.VDEF.ctl(); for (const m of c.b.monsters) m.hp = 0; c.b.heart = Math.max(c.b.heart, 30); c.speed = 3; });
  await page.waitForFunction(() => document.querySelector('.result, .victory, .mvp, .results'), null, { timeout: 90000 }).catch(() => {});
  await page.waitForTimeout(1500);
  await shot('result');

  }
  console.log(errors.length ? 'ERRORS:\n' + errors.join('\n') : 'no errors');
  await browser.close();
  process.exit(errors.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
