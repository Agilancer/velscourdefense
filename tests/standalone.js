// The game on its own: nothing it loads may come from outside this repo, and every file it can ask for must be here.
// 1. The page, styles and modules never point above the repo root (no '../assets', '../vendor', '../index.html').
// 2. In the browser the game's own loaders fetch everything they can ever ask for: all 16 classes' armor frames and
//    the helmets, every held set, every monster sheet (all 2,120 trophies), every region theme's floors and props, every
//    sample, song and ambience bed, every harpsichord key; then all 117 heroes are drawn and all 5,921 card faces.
//    Any 404, failed load, page error or request to another host (Google Fonts aside) fails it.
// Serve the repo root first (python -m http.server 8317), then:
//   NODE_PATH=<global node_modules> node tests/standalone.js
// BASE_URL may be a subpath, e.g. BASE_URL=https://agilancer.github.io/velscourdefense for the live site.
const path = require('path'), fs = require('fs');
const { chromium } = require('playwright');
const BASE = process.env.BASE_URL || 'http://localhost:8317';
const ROOT = path.join(__dirname, '..');
const problems = [];
fs.mkdirSync(path.join(__dirname, 'out'), { recursive: true });

// 1. static: no path climbs out of the repo
const walk = (d) => fs.readdirSync(d).flatMap((e) => { const p = path.join(d, e); return fs.statSync(p).isDirectory() ? walk(p) : [p]; });
for (const f of [path.join(ROOT, 'index.html'), ...walk(path.join(ROOT, 'css')), ...walk(path.join(ROOT, 'src'))]) {
  const rel = path.relative(ROOT, f).replace(/\\/g, '/'), depth = rel.split('/').length - 1;
  fs.readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
    for (const m of line.matchAll(/(?:\.\.\/)+/g)) if (m[0].length / 3 > depth) problems.push(`${rel}:${i + 1} climbs out of the repo: ${line.trim().slice(0, 120)}`);
    if (/["'`(]\/(assets|vendor|src)\//.test(line)) problems.push(`${rel}:${i + 1} absolute path (breaks under /velscourdefense/): ${line.trim().slice(0, 120)}`);
  });
}

(async () => {
  const args = (process.env.CHROMIUM_ARGS || '--use-angle=d3d11 --enable-gpu --ignore-gpu-blocklist').split(' ').filter(Boolean);
  const browser = await chromium.launch({ args });
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
  const origin = new URL(BASE).origin, external = new Set();
  let requests = 0;
  page.on('pageerror', (e) => problems.push('[pageerror] ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') problems.push('[console] ' + m.text()); });
  page.on('request', (r) => { requests++; const u = new URL(r.url()); if (u.origin !== origin && !/^(data|blob):/.test(r.url()) && !/fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)) external.add(r.url()); });
  page.on('response', (r) => { if (r.status() >= 400) problems.push(`[http ${r.status()}] ${r.url()}`); });
  page.on('requestfailed', (r) => problems.push(`[failed] ${r.url()} ${r.failure()?.errorText}`));

  await page.addInitScript(() => { try { localStorage.removeItem('velscour_defense_v1'); } catch { /* */ } });
  await page.goto(BASE + '/index.html');
  await page.waitForFunction(() => window.VDEF && !document.getElementById('loading'), null, { timeout: 30000 });

  const r = await page.evaluate(async () => {
    const out = { fails: [] }, catchTo = (what) => (e) => out.fails.push(what + ': ' + (e?.message || e));
    const imp = (p) => import(new URL(p, location.href).href);   // page-relative: also works under /velscourdefense/
    const { ART, assetURL } = await imp('src/core/assets.js');
    const hero = await imp('src/art/heroart.js'), mon = await imp('src/art/monsterart.js'), ter = await imp('src/art/terrain.js');
    const audio = await imp('src/core/audio.js'), cards = await imp('src/data/cards.js'), art = await imp('src/cards/cardart.js');
    const { HEROES, heroBaseLook } = await imp('src/data/heroes.js');
    const classes = Object.keys(ART.classes), sets = [...new Set([...Object.values(ART.classes).flatMap((c) => [c.weapon, c.offhand]), ...Object.keys(ART.held)].filter(Boolean))];
    await Promise.all(classes.map((c) => hero.loadHeroArt(c).catch(catchTo('hero art ' + c))));
    await Promise.all(sets.map((s) => hero.loadHeldSet(s).catch(catchTo('held set ' + s))));
    await mon.loadMonsters(ART.monsters.map((m) => m.id)).catch(catchTo('monster sheets'));
    out.monstersMissing = ART.monsters.filter((m) => !mon.monsterImage(m.id)).map((m) => m.id);
    for (const id of Object.keys(ter.THEMES)) await ter.loadTheme(id).catch(catchTo('theme ' + id));
    // sound: the samples a battle warms, then every song, ambience bed and harpsichord key, as the game fetches them
    audio.initAudio(); audio.preloadSfx();
    const songs = ['assets/audio/music/hymn_of_the_abyss.mp3', ...new Set(Object.values(ter.THEMES).map((t) => `assets/audio/amb/${t.amb}.mp3`))];
    for (let k = 36; k <= 96; k++) songs.push(`assets/audio/inst/harpsichord/held/${k}.mp3`);
    await Promise.all(songs.map((p) => fetch(assetURL(p)).then((x) => { if (!x.ok) out.fails.push('sound ' + p + ' ' + x.status); return x.arrayBuffer(); })));
    // draw every hero and every card face
    for (const h of HEROES) { try { const c = hero.heroCanvas(heroBaseLook(h)); if (!c || !c.width) out.fails.push('hero canvas ' + h.id); } catch (e) { catchTo('hero ' + h.id)(e); } }
    let drawn = 0;
    for (const card of Object.values(cards.CARDS)) {
      try { await art.ensureCardArt(card); const c = art.renderCard(card, null, 0.25); if (c && c.width) drawn++; else out.fails.push('card ' + card.id); } catch (e) { catchTo('card ' + card.id)(e); }
    }
    Object.assign(out, { classes: classes.length, sets: sets.length, monsters: ART.monsters.length, themes: Object.keys(ter.THEMES).length, sounds: songs.length, heroes: HEROES.length, cards: Object.keys(cards.CARDS).length, drawn });
    return out;
  });
  await page.waitForTimeout(4000);   // the warmed samples finish loading
  await page.screenshot({ path: path.join(__dirname, 'out', 'standalone_hub.png') }).catch(() => {});
  problems.push(...r.fails);
  if (r.monstersMissing.length) problems.push(`${r.monstersMissing.length} monsters have no image: ${r.monstersMissing.slice(0, 10).join(', ')}`);
  for (const u of external) problems.push('[outside the repo] ' + u);
  console.log(`loaded: ${r.classes} classes' gear, ${r.sets} held sets, ${r.monsters} monsters, ${r.themes} region themes, ${r.sounds} songs/beds/keys + the battle samples; drew ${r.heroes} heroes and ${r.drawn}/${r.cards} cards; ${requests} requests`);
  console.log(problems.length ? `FAIL (${problems.length}):\n  ` + [...new Set(problems)].slice(0, 60).join('\n  ') : 'ok: the game runs entirely from this repo');
  await browser.close();
  process.exit(problems.length ? 1 : 0);
})();
