// The battlefield on one screen (Fantasica's fixed view) in Velscour's isometric style: the map is a floating
// diorama of tile columns, heroes on their posts, the horde on the road, the rift tears and the Bastion Heart.
import { TAU, clamp, rgba, rand, makeCanvas, drawFiltered } from '../core/util.js';
import { isoX, isoY, HW, HH, HZ, TW, dressMap, loadTheme, THEMES } from '../art/terrain.js';
import { heroCanvas, heroHDReady, loadHeroHD, ELEMENT_COL, HDK, lookKey, FRAME_W, FRAME_H } from '../art/heroart.js';
import { drawHeroFx } from '../art/heldfx.js';
import { monsterImage } from '../art/monsterart.js';
import { ART } from '../core/assets.js';
import { D } from '../state.js';
import * as FX from './fx.js';
import * as SF from './spellfx.js';
import { drawProp3D, preloadProps3D, prop3DPoint } from '../art/props3d.js';
import { loadSummons, drawSummon } from '../art/summons.js';
import { outlined, heroLine, lineP, FOE_LINE } from '../art/outline.js';
import { standing, drawSky } from './skillart.js';

// a hit's flash, by the blow's element
const FLASH = { phys: '#ffd0a0', fire: '#ffc890', cold: '#a8e4ff', light: '#fff0b0', poison: '#d0ffa0', arcane: '#d0b8ff', holy: '#fff0c0', shadow: '#c8b0ff', blood: '#ffb0a0', acid: '#b0e8ff' };
// how much less a pale picture flashes white (its mean lightness, measured once)
const pale = new WeakMap();
function paleK(img) {
  let k = pale.get(img);
  if (k !== undefined) return k;
  k = 1;
  try {
    const c = document.createElement('canvas'); c.width = c.height = 16; const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(img, 0, 0, 16, 16); const d = x.getImageData(0, 0, 16, 16).data; let L = 0, n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 128) { L += (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) / 255; n++; }
    if (n) k = 1 - 0.55 * clamp((L / n - 0.4) / 0.35, 0, 1);
  } catch { /* a tainted canvas: flash as usual */ }
  pale.set(img, k);
  return k;
}
// a stunned hero, greyed once per picture (a canvas filter every frame is a slow path, and missing in some browsers)
const grey = new WeakMap();
function stunned(img) {
  let c = grey.get(img);
  if (!c) { c = makeCanvas(img.width, img.height); drawFiltered(c.getContext('2d'), 'grayscale(0.7) brightness(0.8)', img, 0, 0); grey.set(img, c); }
  return c;
}

// A hero on the field: the painted 4x art (or the pixel art until it loads) stepped down by halves to about twice its
// on-screen size once, so it neither shimmers nor costs a 512x768 draw a frame.
const unitCache = new Map(), UNIT_H = 78;   // a hero head to feet on the field, in world px (a tile is 64 wide)

// a monster's warm rim: the picture dilated by 2px in a pale amber under the picture, so foes read on the darkest ground
const rims = new WeakMap();
function rimmed(img) {
  let c = rims.get(img);
  if (c) return c;
  const P = 2, x = (c = makeCanvas(img.width + P * 2, img.height + P * 2)).getContext('2d');
  for (const [dx, dy] of [[-P, 0], [P, 0], [0, -P], [0, P], [-1.4, -1.4], [1.4, -1.4], [-1.4, 1.4], [1.4, 1.4]]) x.drawImage(img, P + dx, P + dy);
  x.globalCompositeOperation = 'source-in'; x.fillStyle = 'rgba(255,214,160,0.55)'; x.fillRect(0, 0, c.width, c.height);
  x.globalCompositeOperation = 'source-over'; x.drawImage(img, P, P);
  c.fx = img.fx; c.P = P;
  rims.set(img, c);
  return c;
}
function unitSprite(look) {
  // kept per look and per whether all its paintings are in (armour and weapons): a stand-in is drawn again once they land
  const ready = heroHDReady(look), key = lookKey(look) + (ready ? 'p' : '');
  let c = unitCache.get(key);
  if (c) return c;
  const big = heroCanvas(look, HDK);
  if (!big) return null;
  if (!ready) loadHeroHD(look).catch(() => {});
  let src = big;
  const want = big.width * 150 / (big.feet - big.headTop);   // the width at which head to feet is ~150 px
  while (src.width / 2 >= want) {
    const h = makeCanvas(Math.ceil(src.width / 2), Math.ceil(src.height / 2)), hx = h.getContext('2d');
    hx.imageSmoothingEnabled = true; hx.imageSmoothingQuality = 'high'; hx.drawImage(src, 0, 0, h.width, h.height);
    h.k = (src.k || 1) * 0.5; src = h;
  }
  c = src === big ? big : src;
  const k = src.k || 1;
  c.feet = big.feet * k; c.headTop = big.headTop * k; c.hdArt = big.hdArt;
  if (unitCache.size > 60) unitCache.delete(unitCache.keys().next().value);
  unitCache.set(key, c);
  return c;
}

export class BattleView {
  constructor(canvas) {
    this.cv = canvas; this.ctx = canvas.getContext('2d');
    this.zoom = 1; this.cx = 0; this.cy = 0; this.shakeA = 0; this.sx = 0; this.sy = 0;
    this.corpses = []; this.sel = null; this.hoverPost = null; this.deployPreview = null; this.settings = { get numbers() { return D.save?.settings.numbers !== false; } };
    this.bannerT = 0; this.heartFlash = 0; this.time = 0;
    this.margins = { top: 64, bottom: 120, left: 8, right: 8 };
    this.onBanner = null; this.onSkill = null;
  }
  async setup(b, themeId) {
    this.b = b; this.themeId = themeId; this.theme = THEMES[themeId];
    const [tex] = await Promise.all([loadTheme(themeId), Promise.race([preloadProps3D(), new Promise((r) => setTimeout(r, 2500))])]);
    // the squad's summoned allies (the Necromancer's skeletons, the Witch's ravens...), fetched as the battle opens
    loadSummons([...new Set(b.squad.flatMap((d) => SUMMONS[d.cls] || []))]).catch(() => {});
    this.dress = dressMap(b.map, themeId, tex);
    this.fit();
    FX.clearFx(); this.corpses.length = 0;
    this.sky = null;
  }
  fit() {
    const [x0, y0, x1, y1] = this.dress.bounds, portrait = D.H > D.W * 1.1, map = this.b.map;
    const m = this.margins = portrait ? { top: 92, bottom: 128, left: 4, right: 4 } : D.H < 500 ? { top: 40, bottom: 88, left: 6, right: 6 } : { top: 58, bottom: 148, left: 10, right: 10 };
    const W = D.W - m.left - m.right, H = D.H - m.top - m.bottom, fitW = W / (x1 - x0), fitH = H / (y1 - y0);
    // what must never sit under the HUD or the tray: every post with its hero, the Heart and the rift tears
    let kx0 = Infinity, kx1 = -Infinity, ky0 = Infinity, ky1 = -Infinity;
    const keep = (x, y, z, up, down) => { const px = isoX(x, y), py = isoY(x, y, z); kx0 = Math.min(kx0, px - 34); kx1 = Math.max(kx1, px + 34); ky0 = Math.min(ky0, py - up); ky1 = Math.max(ky1, py + down); };
    for (const p of map.posts) keep(p.x + 0.5, p.y + 0.5, map.H(p.x, p.y), UNIT_H + 18, 16);
    keep(map.heart[0] + 0.5, map.heart[1] + 0.5, map.H(map.heart[0], map.heart[1]), 84, 26);
    for (const [sx, sy] of map.spawns) keep(sx + 0.5, sy + 0.5, map.H(sx, sy), 76, 22);
    // the field as wide as the screen (upright phones: up to half as wide again), the bare edges of the board free to run
    // under the HUD or off the side, the things that matter inside the clear band between them
    this.baseZoom = portrait ? Math.min(fitW * 1.45, H / (ky1 - ky0), (D.W - 8) / (kx1 - kx0)) : Math.min(fitW * 1.02, H / (ky1 - ky0), (D.W - 12) / (kx1 - kx0));
    this.minZoom = Math.min(1, fitW * 0.97 / this.baseZoom);   // pinched all the way out, the whole field shows
    this.userZoom = Math.max(this.minZoom, this.userZoom ?? 1); this.panX ??= 0; this.panY ??= 0;
    this.mcx = (kx0 + kx1) / 2; this.mcy = (ky0 + ky1) / 2; this.mw = x1 - x0; this.mh = y1 - y0;
    this.ox = m.left + W / 2; this.oy = m.top + H / 2; this.vw = W; this.vh = H;
    this.applyView();
    this.sky = null;
  }
  /** Zoom (pinch, wheel) and pan (drag) on top of the fitted view; the field never leaves the screen. */
  applyView() {
    this.zoom = this.baseZoom * this.userZoom;
    const sx = Math.max(0, (this.mw * this.zoom - this.vw) / 2 / this.zoom + 40 / this.zoom), sy = Math.max(0, (this.mh * this.zoom - this.vh) / 2 / this.zoom + 40 / this.zoom);
    this.panX = clamp(this.panX, -sx, sx); this.panY = clamp(this.panY, -sy, sy);
    this.cx = this.mcx + this.panX; this.cy = this.mcy + this.panY;
  }
  zoomBy(f, sx = this.ox, sy = this.oy) {
    const wx = (sx - this.ox) / this.zoom + this.cx, wy = (sy - this.oy) / this.zoom + this.cy;   // keep the point under the fingers still
    this.userZoom = clamp(this.userZoom * f, this.minZoom, 3.2);
    this.zoom = this.baseZoom * this.userZoom;
    this.panX = wx - (sx - this.ox) / this.zoom - this.mcx; this.panY = wy - (sy - this.oy) / this.zoom - this.mcy;
    this.applyView();
  }
  panBy(dx, dy) { this.panX -= dx / this.zoom; this.panY -= dy / this.zoom; this.applyView(); }
  resetView() { this.userZoom = 1; this.panX = 0; this.panY = 0; this.applyView(); }
  // world <-> screen (CSS px)
  toScreen(x, y, z = 0) { return [(isoX(x, y) - this.cx) * this.zoom + this.ox, (isoY(x, y, z) - this.cy) * this.zoom + this.oy]; }
  postAt(sx, sy) {
    let best = null, bd = Math.max(26, 30 * this.zoom);   // a finger's width at least, however small the post is drawn
    for (const p of this.b.map.posts) { const [x, y] = this.toScreen(p.x + 0.5, p.y + 0.5, p.h); const d = Math.hypot(sx - x, (sy - y + 12 * this.zoom) * 0.8); if (d < bd) { bd = d; best = p; } }
    return best;
  }
  unitAt(sx, sy) {
    for (const u of this.b.units) { const [x, y] = this.toScreen(u.x, u.y, u.z); if (Math.abs(sx - x) < 28 * this.zoom && sy < y + 8 * this.zoom && sy > y - 88 * this.zoom) return u; }
    return null;
  }
  shake(a) { this.shakeA = Math.max(this.shakeA, a); }
  /** A beat of stillness on a big blow: the battle (not the effects) holds for s seconds. */
  hitStop(s) { this.stopT = Math.max(this.stopT || 0, s); }
  heartHit() { this.heartFlash = 0.6; }
  banner(text, col) { this.onBanner?.(text, col); }
  skillName(u, id) { this.onSkill?.(u, id); }
  corpse(m) { const img = monsterImage(m.art, m.elite ? 'elite-corpse' : 'corpse'); if (img) this.corpses.push({ img, x: m.x, y: m.y, z: m.z, h: this.mH(m), face: m.face, t: 0, air: m.air }); if (this.corpses.length > 40) this.corpses.shift(); }
  mH(m) { return (ART.byId[m.art]?.h || 50) * (m.R.h || 1) * (m.boss ? 1.85 : m.lt ? 1.45 : m.elite ? 1.12 : 1) * (m.child ? 0.7 : 1) * 0.92; }

  update(dt) {
    this.time += dt;
    FX.handleEvents(this.b, this);
    FX.updateFx(dt);
    for (const u of this.b.units) if (u.leap) { u.leap.t += dt; if (u.leap.t >= u.leap.dur) u.leap = null; }
    for (let i = this.corpses.length - 1; i >= 0; i--) if ((this.corpses[i].t += dt) > 1.6) this.corpses.splice(i, 1);
    for (const m of this.b.monsters) {
      if (m.barT > 0) m.barT -= dt;
      if (m.burnT > 0 && Math.random() < 0.4) FX.spawn({ x: m.x + rand(-0.2, 0.2), y: m.y + rand(-0.2, 0.2), z: m.z + rand(0.3, 1.2), vz: 1.6, life: 0.4, size: 3, size1: 0.5, color: '#ff7a2a', add: true });
      if (m.poison.length && Math.random() < 0.25) FX.spawn({ x: m.x + rand(-0.2, 0.2), y: m.y + rand(-0.2, 0.2), z: m.z + rand(0.5, 1.4), vz: 0.8, life: 0.6, size: 2, size1: 3, color: '#8ae04a', add: true });
    }
    // ambient particles (the region's weather) and the rift tears' sparks
    const amb = this.theme.ambient, b = this.b;
    if (Math.random() < 0.5) {
      const x = rand(0, b.map.w), y = rand(0, b.map.h), z = b.map.H(x | 0, y | 0);
      const A = { firefly: ['#d8ff80', 0.5, 2.6], dust: ['#a89880', 0, 3], ember: ['#ff9040', 1.2, 2], snow: ['#ffffff', -1.4, 3.5], sand: ['#e8c890', 0, 2], spore: ['#a0ff90', 0.4, 3], riftmote: ['#6a90ff', 0.9, 2.5] }[amb];
      if (A) FX.spawn({ x, y, z: z + rand(0.5, 4), vx: amb === 'sand' ? 2.5 : rand(-0.3, 0.3), vy: amb === 'sand' ? -1 : rand(-0.3, 0.3), vz: A[1], life: A[2], size: amb === 'snow' ? 1.6 : 1.4, size1: 0.6, color: A[0], add: amb !== 'snow' && amb !== 'sand' && amb !== 'dust' });
    }
    for (const [sx, sy] of b.map.spawns) if (Math.random() < 0.6) FX.spawn({ x: sx + 0.5 + rand(-0.3, 0.3), y: sy + 0.5 + rand(-0.3, 0.3), z: b.map.H(sx, sy) + rand(0.2, 2.2), vx: rand(-0.4, 0.4), vy: rand(-0.4, 0.4), vz: rand(-0.2, 0.6), life: rand(0.6, 1.2), size: rand(1.5, 3), size1: 0, color: Math.random() < 0.5 ? '#3a6cff' : '#9ab8ff', add: true });
    if (this.shakeA > 0) { this.shakeA = Math.max(0, this.shakeA - dt * 30); this.sx = rand(-1, 1) * this.shakeA; this.sy = rand(-1, 1) * this.shakeA; } else this.sx = this.sy = 0;
    if (this.heartFlash > 0) this.heartFlash -= dt;
  }

  draw() {
    const { ctx, b } = this, dpr = D.dpr, t = this.time;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.drawSky(ctx);
    ctx.setTransform(dpr * this.zoom, 0, 0, dpr * this.zoom, dpr * (this.ox - this.cx * this.zoom + this.sx), dpr * (this.oy - this.cy * this.zoom + this.sy));
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'medium';
    const cols = this.dress.cols;
    for (const c of cols) ctx.drawImage(c.img, isoX(c.x + 0.5, c.y + 0.5) + c.ox, isoY(c.x + 0.5, c.y + 0.5, c.h) + c.oy);
    // water shimmer and the posts' daises
    for (const c of cols) if (c.water) { const [x, y] = [isoX(c.x + 0.5, c.y + 0.5), isoY(c.x + 0.5, c.y + 0.5, c.h)]; ctx.strokeStyle = 'rgba(200,240,255,0.25)'; ctx.lineWidth = 1; ctx.beginPath(); const o = Math.sin(t * 2 + c.x + c.y * 1.3) * 6; ctx.moveTo(x - 14 + o, y - 2); ctx.lineTo(x - 2 + o, y - 2); ctx.stroke(); }
    for (const p of b.map.posts) this.drawPost(ctx, p, t);
    SF.drawGround(ctx);   // scorches, cracks, shock fronts: under the bodies
    drawSky(ctx, b, t);   // the eclipse's dark moon (behind whoever stands in front of it), the Monk's palm prints (under the foes)
    FX.drawMarks(ctx, b, t);   // where the falling shots will land (target rings, shadows): under the bodies, never on a hero's chest
    // the depth pass: sprites in front-to-back order with raised columns cutting in front of what stands behind them
    const list = [];
    for (const c of cols) if (c.occl) list.push([c.key, 0, c]);
    for (const pr of this.dress.props) list.push([pr.x + pr.y, 1, pr]);
    for (const co of this.corpses) list.push([co.x + co.y - 0.2, 2, co]);
    for (const m of b.monsters) list.push([m.x + m.y + (m.air ? 0.3 : 0), 3, m]);
    for (const s of b.summons) list.push([s.x + s.y, 4, s]);
    for (const u of b.units) list.push([u.x + u.y + 0.05, 5, u]);
    for (const a of standing()) if (a.t >= 0) list.push([a.x + a.y + 0.02, 8, a]);   // a skill's cannon, its phantom knights
    for (const e of SF.depthFx()) list.push([e.x + e.y + 0.03, 9, e]);   // a blast on a foe behind a hero: the hero covers it
    for (const sp of b.map.spawns) list.push([sp[0] + sp[1] + 1, 6, sp]);
    list.push([b.map.heart[0] + b.map.heart[1] + 1, 7, b.map.heart]);
    list.sort((a, c) => a[0] - c[0]);
    for (const [, k, o] of list) {
      if (k === 0) ctx.drawImage(o.img, isoX(o.x + 0.5, o.y + 0.5) + o.ox, isoY(o.x + 0.5, o.y + 0.5, o.h) + o.oy);
      else if (k === 1) this.drawProp(ctx, o);
      else if (k === 2) this.drawCorpse(ctx, o);
      else if (k === 3) this.drawMonster(ctx, o, t);
      else if (k === 4) this.drawSummon(ctx, o, t);
      else if (k === 5) this.drawUnit(ctx, o, t);
      else if (k === 6) this.drawRift(ctx, o, t);
      else if (k === 8) o.draw(ctx);
      else if (k === 9) { o.draw(ctx); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; }
      else this.drawHeart(ctx, o, t);
    }
    FX.drawOverlays(ctx, b, t);
    FX.drawShots(ctx, b, t);
    FX.drawParticles(ctx);
    SF.drawTop(ctx);
    // bars over everything: the big foes always, the rest only for a moment after they are hit, six at most
    const hurt = [];
    for (const m of b.monsters) if (m.boss || m.lt) this.drawBar(ctx, m, 1); else if (m.barT > 0 && m.hp < m.maxHp) hurt.push(m);
    if (hurt.length > 6) hurt.sort((p, q) => q.barT - p.barT).length = 6;
    for (const m of hurt) this.drawBar(ctx, m, Math.min(1, m.barT / 0.4));
    ctx.globalAlpha = 1;
    if (this.sel) this.drawRange(ctx, this.sel.post, this.sel.def, '#9ad0ff');
    if (this.deployPreview) this.drawRange(ctx, this.deployPreview.post, this.deployPreview.def, '#ffd060');
    // a big blast lights the field round it for a moment
    for (const f of FX.flashes) if (f.kind === 'flash') {
      const r = D.H * 0.5 * dpr / ctx.getTransform().d, k = f.t / f.dur;
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.12 * (k < 0.15 ? k / 0.15 : (1 - k) / 0.85);
      ctx.drawImage(FX.glow(f.col), isoX(f.x, f.y) - r, isoY(f.x, f.y, f.z) - 20 - r, r * 2, r * 2);
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    }
    const T = ctx.getTransform();   // labels stay below the top HUD (world y of its lower edge)
    FX.drawTexts(ctx, ((this.margins.top + 6) * dpr - T.f) / T.d);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.drawImage(this.vignette(), 0, 0, D.W, D.H);
    const low = b.heart / b.heartMax;
    if (low < 0.3 && b.heart > 0 && !b.done) { ctx.globalAlpha = (0.3 - low) / 0.3 * 0.5 + 0.25 * Math.max(0, Math.sin(t * 5.2)) ** 6; ctx.drawImage(this.vignette('#a00010'), 0, 0, D.W, D.H); ctx.globalAlpha = 1; }
    if (this.heartFlash > 0) { ctx.globalAlpha = this.heartFlash * 0.5; const g = ctx.createRadialGradient(D.W / 2, D.H / 2, D.H * 0.3, D.W / 2, D.H / 2, D.H); g.addColorStop(0, 'rgba(255,0,0,0)'); g.addColorStop(1, 'rgba(255,0,0,0.9)'); ctx.fillStyle = g; ctx.fillRect(0, 0, D.W, D.H); }
    ctx.globalAlpha = 1;
  }
  /** A soft dark (or coloured) edge round the screen, drawn once per size. */
  vignette(col = '#000') {
    this.vig ??= {};
    let v = this.vig[col];
    if (!v || v.w !== D.W || v.h !== D.H) {
      const c = makeCanvas(Math.ceil(D.W / 2), Math.ceil(D.H / 2)), x = c.getContext('2d'), r = Math.hypot(c.width, c.height) / 2;
      const g = x.createRadialGradient(c.width / 2, c.height / 2, r * 0.45, c.width / 2, c.height / 2, r);
      g.addColorStop(0, rgba(col, 0)); g.addColorStop(0.7, rgba(col, col === '#000' ? 0.16 : 0.45)); g.addColorStop(1, rgba(col, col === '#000' ? 0.42 : 0.9));
      x.fillStyle = g; x.fillRect(0, 0, c.width, c.height);
      v = this.vig[col] = { c, w: D.W, h: D.H };
    }
    return v.c;
  }
  drawSky(ctx) {
    if (!this.sky || this.sky.w !== D.W || this.sky.h !== D.H) {
      const c = makeCanvas(D.W * D.dpr, D.H * D.dpr), x = c.getContext('2d'), [a, bcol] = this.theme.sky;
      x.scale(D.dpr, D.dpr);
      const g = x.createRadialGradient(D.W / 2, D.H * 0.45, 30, D.W / 2, D.H * 0.5, Math.max(D.W, D.H) * 0.75);
      g.addColorStop(0, a); g.addColorStop(1, bcol); x.fillStyle = g; x.fillRect(0, 0, D.W, D.H);
      for (let i = 0; i < 120; i++) { x.fillStyle = `rgba(200,210,255,${Math.random() * 0.35})`; x.fillRect(Math.random() * D.W, Math.random() * D.H, 1, 1); }
      this.sky = { c, w: D.W, h: D.H };
    }
    ctx.drawImage(this.sky.c, 0, 0, D.W, D.H);
  }
  drawPost(ctx, p, t) {
    const x = isoX(p.x + 0.5, p.y + 0.5), y = isoY(p.x + 0.5, p.y + 0.5, p.h), free = this.b.postFree(p.id);
    ctx.fillStyle = 'rgba(10,14,24,0.35)'; ctx.beginPath(); ctx.ellipse(x, y, 25, 12.5, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = p.raised ? 'rgba(255,214,120,0.75)' : 'rgba(170,200,255,0.65)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.ellipse(x, y, 22, 11, 0, 0, TAU); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(x, y, 15, 7.5, 0, t * 0.6, t * 0.6 + 4.6); ctx.stroke();
    for (let i = 0; i < 4; i++) { const a = t * 0.6 + i * Math.PI / 2; ctx.fillStyle = ctx.strokeStyle; ctx.fillRect(x + Math.cos(a) * 22 - 1.5, y + Math.sin(a) * 11 - 1.5, 3, 3); }
    if (free && this.highlight) { // deploy mode: free posts pulse
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.45 + Math.sin(t * 6) * 0.25;
      ctx.drawImage(FX.glow(this.highlight === p ? '#ffe080' : '#6aa8ff'), x - 30, y - 22, 60, 36);
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    }
  }
  drawProp(ctx, pr) {
    const s = pr.src, x = isoX(pr.x, pr.y), y = isoY(pr.x, pr.y, pr.z), k = pr.k;
    ctx.save(); ctx.translate(x, y); if (pr.flip) ctx.scale(-1, 1);
    ctx.drawImage(s.img, s.x, s.y, s.w, s.h, s.ox * k, s.oy * k, s.w * k, s.h * k);
    ctx.restore();
  }
  drawCorpse(ctx, c) {
    const x = isoX(c.x, c.y), y = isoY(c.x, c.y, c.z), h = c.h, w = h * c.img.width / c.img.height, k = Math.min(1, c.t / 0.25);
    ctx.save(); ctx.globalAlpha = Math.max(0, 1 - Math.max(0, c.t - 0.8) / 0.8) * 0.85;
    ctx.translate(x, y - 2); ctx.scale(c.face < 0 ? -1 : 1, 1); ctx.rotate(-Math.PI / 2 * 0.85 * k); ctx.scale(1, 1 - 0.38 * k);
    ctx.drawImage(c.img, -w / 2, -h, w, h);   // (darkened when it was cut: monsterImage's corpse looks)
    ctx.restore();
  }
  drawMonster(ctx, m, t) {
    // a hit flashes it: a silhouette in the blow's colour (warm for fire and steel, cyan for cold, violet for arcane...)
    // over the paint for 0.07 s, at most one every 0.3 s (zones tick far faster); 0.45 after a quiet spell, 0.3 in a run
    // of hits (a zone ticking), 0.15 under the Monk's flurry, less on pale art (it would clip to white), and over a
    // crowd 1/sqrt(N) of that for one blow hitting N; none inside a big pop's first 0.15 s (the pop is the flash)
    if (m.hitT > (m._ph ?? 0) && t - (m._fs ?? -9) > 0.3) {
      m._fk = (m._fz ? Math.min(m._fz, 0.45) : t - (m._fs ?? -9) < 0.5 ? 0.3 : 0.45) / Math.sqrt(Math.max(1, m._fn || 1)) * (SF.inPop(m.x, m.y) ? 0 : 1);
      m._fs = t; m._fc = FLASH[m._fe] || FLASH.phys;
    }
    m._ph = m.hitT;
    const img = monsterImage(m.art, m.elite ? 'elite' : 'base'), fl = Math.max(0, 1 - (t - (m._fs ?? -9)) / 0.07) * (m._fk ?? 0.45) * (img ? paleK(img) : 1);
    const fly = m.air ? 1.3 + Math.sin(m.anim * 4) * 0.15 : 0;
    const x = isoX(m.x, m.y), gy = isoY(m.x, m.y, m.z), y = gy - fly * HZ, h = this.mH(m);
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse(x, gy, h * 0.24, h * 0.09, 0, 0, TAU); ctx.fill();
    if (!img) { ctx.fillStyle = '#802020'; ctx.fillRect(x - 6, y - h * 0.6, 12, h * 0.6); return; }
    const w = h * img.width / img.height, walking = !m.stun && !m.held;
    const bob = walking ? Math.abs(Math.sin(m.anim * 9)) * 2 : 0, sq = walking ? 1 + Math.sin(m.anim * 18) * 0.03 : 1;
    ctx.save(); ctx.translate(x, y - bob); ctx.scale(m.face < 0 ? -1 : 1, 1);
    if (m.boss || m.lt || m.elite) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.5 + Math.sin(t * 5) * 0.2; ctx.drawImage(FX.glow(m.boss ? '#ff2020' : m.lt ? '#ff8020' : '#c02040'), -w * 0.7, -h * 1.1, w * 1.4, h * 1.25); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; }
    // outlined in red (Settings; on unless the Commander turns it off), else a faint warm rim that lifts it off dark ground
    const k = w / img.width, rim = D.save?.settings.foeOutline !== false ? outlined(img, FOE_LINE, lineP(k, this.baseZoom)) : rimmed(img);
    if (rim) ctx.drawImage(rim, -w * img.fx - rim.P * k, -h * sq - rim.P * k * sq, rim.width * k, rim.height * k * sq);
    else ctx.drawImage(img, -w * img.fx, -h * sq, w, h * sq);
    const fim = fl > 0 && monsterImage(m.art, 'flash:' + (m._fc || FLASH.phys));
    if (fim) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = fl; ctx.drawImage(fim, -w * img.fx, -h * sq, w, h * sq); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; }
    if (m.slowT > 0 && m.slow > 0.05) { ctx.globalCompositeOperation = 'source-atop'; }
    ctx.restore();
    if (m.slowT > 0 && m.slow > 0.05) { ctx.globalAlpha = 0.35; ctx.drawImage(FX.glow('#7ad8ff'), x - w * 0.5, y - h, w, h); ctx.globalAlpha = 1; }
    if (m.stun > 0) this.stars(ctx, x, y - h - 6, t);
  }
  drawBar(ctx, m, a = 1) {
    ctx.globalAlpha = a;
    const h = this.mH(m), x = isoX(m.x, m.y), y = isoY(m.x, m.y, m.z) - h - (m.air ? 22 : 6), w = m.boss ? 60 : m.lt ? 44 : 26, f = clamp(m.hp / m.maxHp, 0, 1);
    ctx.fillStyle = 'rgba(0,0,0,0.7)'; ctx.fillRect(x - w / 2 - 1, y - 1, w + 2, m.boss ? 6 : 4);
    ctx.fillStyle = m.boss ? '#ff3020' : m.lt ? '#ff8a20' : m.elite ? '#ff5060' : '#e04030'; ctx.fillRect(x - w / 2, y, w * f, m.boss ? 4 : 2);
  }
  drawSummon(ctx, s, t) {
    // the Necromancer's Legion: VELSCOUR's skeletal warriors clawing up out of a green-lit grave, then standing guard
    s._t0 ??= t; s._kind ??= LEGION[(s.u.id * 7 + this.b.summons.indexOf(s)) % 4];
    const age = t - s._t0, x = isoX(s.x, s.y), y = isoY(s.x, s.y, s.z), h = 54, rise = clamp(age / 0.55, 0, 1), fade = Math.min(1, s.t * 2);
    ctx.globalCompositeOperation = 'lighter';
    SF.K.floorGlow(ctx, x, y, 22 + 10 * (1 - rise), '#60e080', (0.25 + 0.5 * (1 - rise)) * fade);
    ctx.globalCompositeOperation = 'source-over';
    const flip = s.foe ? isoX(s.foe.x, s.foe.y) < x : s.face < 0;   // VELSCOUR's sheets face right
    if (rise < 1) { ctx.save(); ctx.beginPath(); ctx.rect(x - 60, y - 120, 120, 120 + 3); ctx.clip(); }
    const line = heroLine(D.save?.settings.heroOutline, s.u.def.rarity), ol = line && { col: line, z: this.baseZoom };   // outlined like their Necromancer
    const ok = drawSummon(ctx, s._kind, x, y + h * (1 - K3(rise)) * 0.9, h, rise < 1 ? { state: 'summoned', u: rise, flip, alpha: fade, outline: ol } : { state: s.foe && (t * 2.2 + s.u.id) % 1 < 0.25 ? 'cheer' : 'idle', flip, alpha: fade, outline: ol });
    if (rise < 1) ctx.restore();
    if (!ok) {
      const art = this.b.waves[0]?.groups[0]?.art, img = art && monsterImage(art, 'ghost'), hh = 40;
      ctx.globalAlpha = fade;
      if (img) { const w = hh * img.width / img.height; ctx.save(); ctx.translate(x, y); ctx.scale(-1, 1); ctx.drawImage(img, -w * img.fx, -hh, w, hh); ctx.restore(); }
    }
    if (rise < 1 && Math.random() < 0.5) SF.puffs(s.x, s.y, s.z, 1, '#4a4038', 6, { alpha: 0.4, spread: 0.6 });
    ctx.globalAlpha = fade;
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(x - 12, y - h - 8, 24, 3); ctx.fillStyle = '#80ff9a'; ctx.fillRect(x - 12, y - h - 8, 24 * clamp(s.hp / s.maxHp, 0, 1), 3);
    ctx.globalAlpha = 1;
  }
  drawUnit(ctx, u, t) {
    const img = unitSprite(u.def.look);
    let x = isoX(u.x, u.y), y = isoY(u.x, u.y, u.z), lift = 0;
    if (u.leap) { // the Dragoon's leap: up, over to the foe, back to the post
      const k = u.leap.t / u.leap.dur, f = k < 0.5 ? k * 2 : 2 - k * 2, tx = isoX(u.leap.x, u.leap.y), ty = isoY(u.leap.x, u.leap.y, u.z);
      x += (tx - x) * f; y += (ty - y) * f; lift = Math.sin(f * Math.PI / 2) * (u.leap.big ? 90 : 46) * (1 - f * 0.3);
      if (u.leap.t !== u.leap._st && Math.random() < 0.7) u.leap._st = u.leap.t, FX.spawn({ x: u.x + (u.leap.x - u.x) * f, y: u.y + (u.leap.y - u.y) * f, z: u.z + lift / HZ + 1, life: 0.3, size: 3, size1: 0, color: '#9ad0ff', add: true });
    }
    ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.beginPath(); ctx.ellipse(x, y, 19, 8, 0, 0, TAU); ctx.fill();
    const el = ELEMENT_COL[u.def.kit.el] || '#fff';
    if (!u.vanish && (u.lvl > 1 || u.cast > 0 || u.buffs.length)) { // empowered heroes glow brighter (a cast in his element's light, never a white column)
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = Math.min(0.6, 0.12 * u.lvl + (u.cast > 0 ? 0.35 : 0) + (u.buffs.length ? 0.2 : 0));
      ctx.drawImage(FX.glow(u.buffs.some((b) => b.song) && !(u.cast > 0) ? '#ff8ab0' : el), x - 40, y - 102 - lift, 80, 118); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    }
    if (!img) return;
    const s = UNIT_H / (img.feet - img.headTop), w = img.width * s, h = img.height * s;
    const atk = u.anim < 0.16 ? Math.sin(u.anim / 0.16 * Math.PI) : 0, breathe = Math.sin(t * 2.4 + u.id) * 0.012;
    ctx.save(); ctx.translate(x + atk * 4 * u.face, y - lift); ctx.scale(u.face < 0 ? -1 : 1, 1); ctx.scale(1 - breathe, 1 + breathe);
    // the weapon's enchant and the relic's jewel (art/heldfx.js), in the sprite's own frame: art px -> world px
    const look = u.def.look, gearFx = this.gearFx !== false && !u.vanish && (look.gem || look.wRef || look.weapon >= 0 || look.offhand >= 0);
    img.pieces ??= heroCanvas(look, HDK)?.pieces || null;
    const ak = w / FRAME_W, map = (ax, ay) => [-w / 2 + ax * ak, -img.feet * s + ay * h / FRAME_H], zk = Math.min(1.4, Math.max(1, 0.85 / this.zoom));   // zoomed out (a phone): a little bigger
    // where its held pieces' tips and middles are on the field (world px): the shots it looses leave from them (shotart.js)
    if (img.pieces) {
      const X = x + atk * 4 * u.face, Y = y - lift, f = (u.face < 0 ? -1 : 1) * (1 - breathe), H = (u._held ??= {});
      for (const pc of img.pieces) {
        const q = (H[pc.slot] ??= { tip: [0, 0], head: [0, 0] });
        for (const k of ['tip', 'head']) { const p = pc.pts[k] || pc.pts.head, [lx, ly] = map(p[0], p[1]); q[k][0] = X + f * lx; q[k][1] = Y + (1 + breathe) * ly; }
      }
    }
    this.fxLow ??= typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;   // a touch screen: half the motes
    const fxo = { size: 2.1 * zk, gemSize: 12.5 * zk, quality: this.fxLow ? 0.5 : 1, seed: u.id * 7, dpr: D.dpr * this.zoom, scr: this.zoom };
    if (gearFx && img.pieces && look.gem) drawHeroFx(ctx, img, look, t, map, ak, 'back', fxo);
    if (u.vanish) ctx.globalAlpha = 0.15;   // the Ninja is out along his dash
    // outlined in the Commander's colour (Settings: purple, blue, green, the hero's rarity, or none)
    const pic = u.stun > 0 ? stunned(img) : img, line = heroLine(D.save?.settings.heroOutline, u.def.rarity);
    if (line) { const o = outlined(pic, line, lineP(s, this.baseZoom)); ctx.drawImage(o, -w / 2 - o.P * s, -img.feet * s - o.P * s, o.width * s, o.height * s); }
    else ctx.drawImage(pic, -w / 2, -img.feet * s, w, h);
    if (gearFx && img.pieces) drawHeroFx(ctx, img, look, t, map, ak, 'front', fxo);
    ctx.restore();
    // empower pips, the skill charge ring and stars when stunned
    for (let i = 1; i < u.lvl; i++) { ctx.fillStyle = '#ffd060'; ctx.beginPath(); ctx.arc(x - (u.lvl - 2) * 4 + (i - 1) * 8, y + 7, 2.4, 0, TAU); ctx.fill(); }
    const ch = clamp(u.charge / u.def.skill.charge, 0, 1);
    // the skill charge: a small gem over the shoulder that fills with the hero's element and flares when ready
    const gx = x + 20, gy = y - UNIT_H + 4 - lift;
    if (ch >= 1) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.55 + 0.35 * Math.sin(t * 6 + u.id); ctx.drawImage(FX.glow(el), gx - 13, gy - 13, 26, 26); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; }
    ctx.fillStyle = 'rgba(6,10,22,0.75)'; ctx.beginPath(); ctx.arc(gx, gy, 5.5, 0, TAU); ctx.fill();
    if (ch > 0) { ctx.fillStyle = ch >= 1 ? '#ffffff' : rgba(el, 0.85); ctx.beginPath(); ctx.moveTo(gx, gy); ctx.arc(gx, gy, ch >= 1 ? 3 : 4.2, -Math.PI / 2, -Math.PI / 2 + ch * TAU); ctx.fill(); }
    ctx.strokeStyle = ch >= 1 ? el : 'rgba(170,195,240,0.55)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(gx, gy, 5.5, 0, TAU); ctx.stroke();
    if (u.stun > 0) this.stars(ctx, x, y - UNIT_H - 8, t);
    if (u.def.ally) { ctx.fillStyle = '#ffd060'; ctx.font = 'bold 9px "Alegreya Sans", sans-serif'; ctx.textAlign = 'center'; ctx.fillText('ALLY', x, y + 18); }
  }
  stars(ctx, x, y, t) { for (let i = 0; i < 3; i++) { const a = t * 5 + i * 2.1; ctx.fillStyle = '#ffe680'; ctx.beginPath(); ctx.arc(x + Math.cos(a) * 9, y + Math.sin(a) * 3, 2, 0, TAU); ctx.fill(); } }
  drawRift(ctx, sp, t) {
    const z = this.b.map.H(sp[0], sp[1]), x = isoX(sp[0] + 0.5, sp[1] + 0.5), y = isoY(sp[0] + 0.5, sp[1] + 0.5, z);
    const k = sp[0] * 1.7 + sp[1], pulse = 0.5 + 0.5 * Math.sin(t * 2.3 + k);
    // VELSCOUR's rift tear: broken standing stones round a wound in the air, lit from inside, breathing
    ctx.globalCompositeOperation = 'lighter';
    SF.K.floorGlow(ctx, x, y, 44, '#2a4cff', 0.35 + 0.2 * pulse);
    ctx.globalCompositeOperation = 'source-over';
    if (drawProp3D(ctx, 'rift_tear', x, y + 4, { t, lit: 1.15 + 0.45 * pulse, color: '#5a8aff', scale: 1.05 })) {
      const [gx, gy] = prop3DPoint('rift_tear', 'gem', 1.05) || [0, -37];
      ctx.globalCompositeOperation = 'lighter';
      SF.K.glow(ctx, x + gx, y + 4 + gy, 30 + 6 * pulse, '#3a5cff', 0.45);
      SF.K.hot(ctx, x + gx, y + 4 + gy, 6 + 3 * pulse, '#c8d8ff', 0.5);
      ctx.strokeStyle = '#9ab8ff'; ctx.lineWidth = 1;   // the tear's lips turning
      for (let i = 0; i < 2; i++) { ctx.globalAlpha = 0.35; ctx.beginPath(); ctx.ellipse(x + gx, y + 4 + gy, 11 - i * 3, 22 - i * 5, 0, t * (2 + i) + k, t * (2 + i) + k + 2.2); ctx.stroke(); }
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      return;
    }
    ctx.save(); ctx.translate(x, y - 30);
    ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(FX.glow('#2a4cff'), -40, -50, 80, 100); ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#04040c'; ctx.beginPath(); ctx.ellipse(0, 0, 13, 29, 0, 0, TAU); ctx.fill();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 5; i++) { ctx.strokeStyle = i % 2 ? 'rgba(80,120,255,0.8)' : 'rgba(170,200,255,0.7)'; ctx.lineWidth = 2 - i * 0.25; ctx.beginPath(); ctx.ellipse(0, 0, 15 - i * 2.2, 31 - i * 4.5, 0, t * (2 + i * 0.7), t * (2 + i * 0.7) + 4); ctx.stroke(); }
    ctx.restore();
  }
  drawHeart(ctx, hp, t) {
    const b = this.b, z = b.map.H(hp[0], hp[1]), x = isoX(hp[0] + 0.5, hp[1] + 0.5), y = isoY(hp[0] + 0.5, hp[1] + 0.5, z);
    const f = clamp(b.heart / b.heartMax, 0, 1), col = f > 0.5 ? '#6ab8ff' : f > 0.25 ? '#ffb040' : '#ff3030';
    // a heartbeat: two thumps, quicker as the Heart weakens; a hit flares it white
    const per = 0.6 + 0.7 * f, ph = (t % per) / per, beat = Math.exp(-((ph * 14) ** 2)) + 0.55 * Math.exp(-(((ph - 0.2) * 14) ** 2));
    const hit = Math.max(0, this.heartFlash / 0.6), S = 1.08;
    // the Bastion's works stand round it: Heart Ward crystals circling it, the war drum and the rally standard at its sides
    const W = b.works, back = [], front = [];
    for (let i = 0; i < W.ward; i++) { const a = t * 0.9 + i * TAU / Math.max(1, W.ward); (Math.sin(a) < 0 ? back : front).push(a); }
    // (a tight orbit high round the crystal, clear of the drum and the standard; a faint trail of its light behind it; dim:
    // the Heart outshines them)
    const ward = (a) => {
      ctx.globalCompositeOperation = 'lighter';
      for (let j = 1; j <= 6; j++) { const b = a - j * 0.16; SF.K.glow(ctx, x + Math.cos(b) * 20, y + Math.sin(b) * 10 - 40 - 6, 3.2 - j * 0.3, '#8ac8ff', 0.3 * (1 - j / 7)); }
      ctx.globalCompositeOperation = 'source-over';
      drawProp3D(ctx, 'ward_crystal', x + Math.cos(a) * 20, y + Math.sin(a) * 10 - 40, { t: t + a, lit: 0.62 + 0.25 * beat, color: '#6ab0e0', scale: 0.34, bob: Math.sin(t * 2 + a) * 2 });
    };
    if ((W.drums || W.rally) && !this.worksArt) this.worksArt = loadSummons(['drum', 'kingbanner']).catch(() => {});
    // (a shade over them, so the crystal stays the brightest thing there)
    if (W.drums) { const o = { state: (t * 2.5) % 1 < 0.2 ? 'active' : 'idle' }; if (drawSummon(ctx, 'drum', x - 36, y + 2, 36, o)) drawSummon(ctx, 'drum', x - 36, y + 2, 36, { ...o, tint: '#0a0c18', alpha: 0.3 }); }
    if (W.rally && drawSummon(ctx, 'kingbanner', x + 33, y + 2, 44 + 4 * W.rally)) drawSummon(ctx, 'kingbanner', x + 33, y + 2, 44 + 4 * W.rally, { tint: '#0a0c18', alpha: 0.3 });
    back.forEach(ward);
    ctx.globalCompositeOperation = 'lighter';
    const slow = 0.5 + 0.5 * Math.sin(t * Math.PI);   // a slow two-second breath under the beat
    SF.K.floorGlow(ctx, x, y, 46 + 8 * beat + 4 * slow, col, 0.24 + 0.12 * slow + 0.2 * beat + 0.4 * hit);
    SF.K.glow(ctx, x, y - 46, 66, '#3a6ab0', 0.48);   // a cool backlight, so the dark frame stands off the dark ground
    const sh = ctx.createLinearGradient(0, y - 150, 0, y - 20); sh.addColorStop(0, rgba(col, 0)); sh.addColorStop(1, rgba(col, (0.1 + 0.06 * slow) * SF.K.addK));
    ctx.fillStyle = sh; ctx.fillRect(x - 7, y - 150, 14, 130);   // a faint shaft of light going up
    ctx.globalCompositeOperation = 'source-over';
    if (drawProp3D(ctx, 'pylon', x, y + 3, { t, lit: 1.1 + 0.5 * beat + hit, color: col, scale: S, flash: hit * 0.8, spinScale: 1 + 0.06 * beat })) {
      const [gx, gy] = prop3DPoint('pylon', 'gem', S) || [0, -50], cx = x + gx, cy = y + 3 + gy;
      ctx.globalCompositeOperation = 'lighter';
      SF.K.glow(ctx, cx, cy, 34 + 10 * beat + 20 * hit, col, 0.4 + 0.25 * beat);
      SF.K.star(ctx, cx, cy - 4, 12 + 8 * beat, '#ffffff', 0.12 + 0.22 * beat + hit, t * 0.4);
      // motes of light drifting up into the crystal
      if (Math.random() < 0.35) { const a = rand(TAU); SF.K.mote({ k: 'ember', x: hp[0] + 0.5 + Math.cos(a) * 0.55, y: hp[1] + 0.5 + Math.sin(a) * 0.55, z, vz: rand(1.2, 2.2), vx: -Math.cos(a) * 0.4, vy: -Math.sin(a) * 0.4, life: rand(0.8, 1.3), size: rand(1, 1.8), col: Math.random() < 0.5 ? '#ffffff' : col }); }
      ctx.globalCompositeOperation = 'source-over';
      this.heartCracks(ctx, cx, cy, f, t);
      front.forEach(ward);
      return;
    }
    front.forEach(ward);
    const bob = Math.sin(t * 2) * 3;
    ctx.fillStyle = '#3a3a44'; ctx.beginPath(); ctx.moveTo(x - 18, y - 4); ctx.lineTo(x, y + 5); ctx.lineTo(x + 18, y - 4); ctx.lineTo(x + 18, y - 14); ctx.lineTo(x, y - 5); ctx.lineTo(x - 18, y - 14); ctx.fill();
    ctx.fillStyle = '#5a5a66'; ctx.beginPath(); ctx.moveTo(x - 18, y - 14); ctx.lineTo(x, y - 23); ctx.lineTo(x + 18, y - 14); ctx.lineTo(x, y - 5); ctx.fill();
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.7 + Math.sin(t * 3) * 0.2; ctx.drawImage(FX.glow(col), x - 40, y - 96 + bob, 80, 90); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    const cy = y - 52 + bob;
    const g = ctx.createLinearGradient(x - 12, cy - 26, x + 12, cy + 26); g.addColorStop(0, '#ffffff'); g.addColorStop(0.4, col); g.addColorStop(1, '#101830');
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x, cy - 28); ctx.lineTo(x + 13, cy); ctx.lineTo(x, cy + 24); ctx.lineTo(x - 13, cy); ctx.closePath(); ctx.fill();
    this.heartCracks(ctx, x, cy, f, t);
  }
  /** cracks across the Heart's crystal as it is hurt, glowing red at their roots, sparks spitting from them when it is low */
  heartCracks(ctx, x, cy, f, t) {
    const n = Math.floor((1 - f) * 7);
    if (!n) return;
    ctx.lineCap = 'round';
    for (let i = 0; i < n; i++) {
      const a = i * 2.4 + 0.3, p = [[x + Math.cos(a) * 1.5, cy + Math.sin(a) * 3], [x + Math.cos(a) * 5, cy + Math.sin(a) * 9], [x + Math.cos(a + 0.5) * 7, cy + Math.sin(a + 0.5) * 13]];
      ctx.strokeStyle = 'rgba(10,0,4,0.9)'; ctx.lineWidth = 1.3; ctx.beginPath(); p.forEach(([px, py], j) => (j ? ctx.lineTo(px, py) : ctx.moveTo(px, py))); ctx.stroke();
      ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = f > 0.25 ? '#ff9a50' : '#ff3030'; ctx.lineWidth = 0.6; ctx.globalAlpha = 0.5 + 0.4 * Math.sin(t * 6 + i);
      ctx.beginPath(); ctx.moveTo(p[0][0], p[0][1]); ctx.lineTo(p[1][0], p[1][1]); ctx.stroke(); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    }
    if (f < 0.3 && Math.random() < 0.08) { const hp = this.b.map.heart; SF.sparks(hp[0] + 0.5, hp[1] + 0.5, this.b.map.H(hp[0], hp[1]) + 3.2, 3, '#ff5030', 0.6, 0.5); }
  }
  drawRange(ctx, p, d, col) {
    const x = isoX(p.x + 0.5, p.y + 0.5), y = isoY(p.x + 0.5, p.y + 0.5, p.h), r = d.range + (this.sel && this.sel.def === d ? 0.1 * (this.sel.lvl - 1) : 0);
    ctx.fillStyle = rgba(col, 0.1); ctx.strokeStyle = rgba(col, 0.75); ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.ellipse(x, y, r * HW * 1.414, r * HH * 1.414, 0, 0, TAU); ctx.fill(); ctx.stroke();
  }
}
const K3 = (k) => 1 - (1 - k) ** 3;
const LEGION = ['skeleton', 'reaver', 'spearman', 'berserker'];
// the summoned allies each class calls onto the field (VELSCOUR's sprites: assets/sprites/pets/)
const SUMMONS = { necromancer: LEGION, totem_master: ['totem_thunder'], carrion_witch: ['raven'], dragon_knight: ['elderwyrm'], gunner: ['turret'], lancer: ['kn_lance', 'kn_squire', 'kn_flame', 'kn_frost'] };
export { TW };
