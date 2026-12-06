// Card faces in the style of a collectible card game: title bar with the Valor cost, an art window with Velscour's
// art (the hero in their look, the held weapon, the armor, the helmet, the relic's gem), a type line with a rarity set
// symbol, rules text, flavour, an ATK box and a collector line. Drawn on a canvas, CARD_W x CARD_H at scale 1.
import { makeCanvas, shade, rgba, mixHex, RNG, hashStr } from '../core/util.js';
import { ART, loadImage, loadAssetJSON } from '../core/assets.js';
import { KITS, RARITIES, FRAMES, CLASS_FRAME } from '../data/kits.js';
import { TYPES, CARDS } from '../data/cards.js';
import { heroCanvas, heldCanvas, heldCanvasHD, heldDesigns, gearIconCanvas, loadHeroArt, loadHeldSet, heroArtReady, loadHeroHD, loadHeldHD, loadGearHD, heroHDReady, armorCanvasHD, helmCanvas, ELEMENT_COL, HDK } from '../art/heroart.js';
import { heroBaseLook } from '../data/heroes.js';
import { loadMonsters, monsterImage } from '../art/monsterart.js';

export const CARD_W = 630, CARD_H = 880;
let gems = null;
// The faces' fonts load lazily (nothing on the page may use a weight yet): ask for each, or the canvas draws in the fallback
const FONTS = ['500 21px "Alegreya Sans"', '800 21px "Alegreya Sans"', 'italic 400 18px "Alegreya Sans"', '600 13px "Alegreya Sans"', '700 34px Cinzel', '900 26px Cinzel'];
let fontsIn = false, fontP = null;
export const cardFontsReady = () => (fontsIn ? Promise.resolve() : (fontP ??= Promise.all(FONTS.map((f) => document.fonts?.load(f))).catch(() => {}).then(() => { fontsIn = true; })));
cardFontsReady();
/** Load what a card face shows; hd: the painted high-resolution hero, weapon, armor or helmet too (not for thumbnails). */
export async function ensureCardArt(card, hd = true) {
  await cardFontsReady();
  if (card.type === 'relic') {
    if (!gems) { const [meta, img] = await Promise.all([loadAssetJSON('assets/sprites/replacements/atlas.json'), loadImage('assets/sprites/replacements/atlas.webp')]); gems = { meta, img }; }
    return;
  }
  if (card.type === 'trophy') return loadMonsters([card.monster]);
  if (!heroArtReady(card.cls)) await loadHeroArt(card.cls);
  if (card.set) await loadHeldSet(card.set);
  if (!hd) return;
  if (card.type === 'hero') await loadHeroHD(heroBaseLook(card.hero));
  else if (card.set) await loadHeldHD(card.set, card.design);
  else if (card.type === 'armor') await loadGearHD('armor', card.cls, card.armor);
  else if (card.type === 'helm') await loadGearHD('helm', card.cls, card.helm);
}
/** Whether the card's painted art is in (part of the face cache key, so a face drawn before it arrives is redrawn). */
function hdIn(card, entry) {
  if (card.type === 'hero') return heroHDReady(entry?.look || heroBaseLook(card.hero));
  if (card.set) return !!heldCanvasHD(card.set, card.design, card.finish, card.el);
  if (card.type === 'armor') return !!armorCanvasHD(card.cls, card.armor, card.finish);
  if (card.type === 'helm') return !!helmCanvas(card.cls, card.helm, card.finish, true);
  return false;
}

const rr = (x, ctx, X, Y, W, H, r) => { ctx.beginPath(); ctx.moveTo(X + r, Y); ctx.arcTo(X + W, Y, X + W, Y + H, r); ctx.arcTo(X + W, Y + H, X, Y + H, r); ctx.arcTo(X, Y + H, X, Y, r); ctx.arcTo(X, Y, X + W, Y, r); ctx.closePath(); };
const frameOf = (card) => FRAMES[card.cls ? (card.type === 'hero' ? CLASS_FRAME[card.cls] : 'artifact') : 'gold'];

// frame textures (subtle grain + scratches) per colour
const texCache = new Map();
function frameTexture(col) {
  if (texCache.has(col)) return texCache.get(col);
  const c = makeCanvas(256, 256), x = c.getContext('2d'), r = new RNG(hashStr(col));
  x.fillStyle = col; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3000; i++) { x.fillStyle = rgba(r.chance(0.5) ? '#ffffff' : '#000000', r.range(0.02, 0.08)); x.fillRect(r.int(0, 255), r.int(0, 255), r.int(1, 3), r.int(1, 3)); }
  for (let i = 0; i < 26; i++) { x.strokeStyle = rgba('#000000', r.range(0.05, 0.14)); x.lineWidth = r.range(0.5, 2); x.beginPath(); const sx = r.int(0, 255), sy = r.int(0, 255); x.moveTo(sx, sy); x.bezierCurveTo(sx + r.int(-60, 60), sy + r.int(-60, 60), sx + r.int(-60, 60), sy + r.int(-60, 60), sx + r.int(-90, 90), sy + r.int(-90, 90)); x.stroke(); }
  texCache.set(col, c);
  return c;
}

/** The rarity set symbol: a rift-diamond, black / silver / gold / violet / orange / red-gold. */
export function setSymbol(ctx, x, y, s, rarity) {
  const R = [['#202020', '#5a5a5a'], ['#9aa0aa', '#f0f4ff'], ['#9a7020', '#ffe08a'], ['#6a2aa0', '#e0a8ff'], ['#b04a10', '#ffc070'], ['#a01020', '#ffb050']][rarity];
  const g = ctx.createLinearGradient(x - s, y - s, x + s, y + s); g.addColorStop(0, R[0]); g.addColorStop(0.5, R[1]); g.addColorStop(1, R[0]);
  ctx.save(); ctx.translate(x, y);
  ctx.beginPath(); ctx.moveTo(0, -s); ctx.lineTo(s * 0.7, 0); ctx.lineTo(0, s); ctx.lineTo(-s * 0.7, 0); ctx.closePath();
  ctx.fillStyle = g; ctx.fill(); ctx.lineWidth = s * 0.14; ctx.strokeStyle = '#000'; ctx.stroke();
  ctx.beginPath(); ctx.ellipse(0, 0, s * 0.22, s * 0.5, 0, 0, Math.PI * 2); ctx.fillStyle = '#05060c'; ctx.fill();
  ctx.restore();
}

function fitText(ctx, text, maxW, size, font) {
  let s = size;
  do { ctx.font = font.replace('$', s); } while (ctx.measureText(text).width > maxW && --s > 10);
  return s;
}
function wrap(ctx, text, maxW) {
  const words = text.split(' '), lines = [];
  let cur = '';
  for (const w of words) { const t = cur ? cur + ' ' + w : w; if (ctx.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t; }
  if (cur) lines.push(cur);
  return lines;
}

/**
 * The held sprites leave a gap in the haft where the fist closes over it: find the solid ends on either side of the
 * fist (fx, fy) along the piece's line (ax, ay) and carry the narrower end's cross-section across. px: RGBA in place.
 */
function bridgeGrip(px, w, h, fx, fy, ax, ay) {
  const al = (X, Y) => (X < 0 || Y < 0 || X >= w || Y >= h ? 0 : px[((Y | 0) * w + (X | 0)) * 4 + 3]);
  const clear = (X, Y) => { for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (al(X + dx, Y + dy) > 100) return false; return true; };
  if (!clear(fx, fy)) { // the fist sits on the piece: the gap, if any, is just beside it along the line
    let d = 1;
    for (; d <= 24; d++) if (clear(fx + ax * d, fy + ay * d)) { fx += ax * d; fy += ay * d; break; } else if (clear(fx - ax * d, fy - ay * d)) { fx -= ax * d; fy -= ay * d; break; }
    if (d > 24) return false;   // the piece runs through the hand: no gap
  }
  const nx = -ay, ny = ax, S = 18, far = Math.max(60, Math.max(w, h) * 0.3);
  const run = (cx, cy, s0) => { // the solid run across the line nearest s0
    let s = null;
    for (let d = 0; d <= S && s == null; d++) for (const q of d ? [s0 + d, s0 - d] : [s0]) if (al(cx + nx * q, cy + ny * q) > 100) { s = q; break; }
    if (s == null) return null;
    let lo = s, hi = s;
    while (hi - lo < 60 && al(cx + nx * (lo - 1), cy + ny * (lo - 1)) > 60) lo--;
    while (hi - lo < 60 && al(cx + nx * (hi + 1), cy + ny * (hi + 1)) > 60) hi++;
    return [lo, hi];
  };
  const end = (sg) => {
    for (let t = 2; t < far; t++) {
      const r = run(fx + ax * t * sg, fy + ay * t * sg, 0);
      if (!r) continue;
      let m = (r[0] + r[1]) / 2, mc = null, wd = r[1] - r[0] + 1;   // its widest a little way in: a guard or a knob is no haft
      for (let k = 2; k <= 8; k += 2) { const r2 = run(fx + ax * (t + k) * sg, fy + ay * (t + k) * sg, mc ?? m); if (!r2) break; wd = Math.max(wd, r2[1] - r2[0] + 1); mc ??= (r2[0] + r2[1]) / 2; }
      m = mc ?? m;
      return { x: fx + ax * t * sg + nx * m, y: fy + ay * t * sg + ny * m, w: wd, t };
    }
    return null;
  };
  const a = end(1), b = end(-1);
  if (!a || !b || a.t + b.t > far) return false;
  const src = a.w <= b.w ? a : b, oth = src === a ? b : a;
  if (src.w > 44) return false;
  const len = Math.hypot(oth.x - src.x, oth.y - src.y), gx = (oth.x - src.x) / len, gy = (oth.y - src.y) / len, qx = -gy, qy = gx, hw = src.w / 2 + 1;
  for (let u = -2; u <= len + 2; u += 0.5) {
    const j = 3 + Math.abs(((u % 20) + 20) % 20 - 10);   // sample back and forth along a short length of the haft
    for (let s = -hw; s <= hw; s += 0.5) {
      const sx = (src.x - gx * j + qx * s) | 0, sy = (src.y - gy * j + qy * s) | 0, tx = (src.x + gx * u + qx * s) | 0, ty = (src.y + gy * u + qy * s) | 0;
      if (sx < 0 || sy < 0 || sx >= w || sy >= h || tx < 0 || ty < 0 || tx >= w || ty >= h) continue;
      const si = (sy * w + sx) * 4, ti = (ty * w + tx) * 4;
      if (px[si + 3] > px[ti + 3]) for (let c = 0; c < 4; c++) px[ti + c] = px[si + c];
    }
  }
  return true;
}
/** Specks left beyond the hand (a butt cap, a loose charm) read as debris on a card: clear any bit under 2% of the piece. */
function dropCrumbs(px, w, h) {
  const lab = new Int32Array(w * h), sizes = [0], st = [];
  let total = 0;
  for (let i = 0; i < w * h; i++) {
    if (lab[i] || px[i * 4 + 3] <= 20) continue;
    const id = sizes.length; let n = 0; lab[i] = id; st.push(i);
    while (st.length) {
      const j = st.pop(), X = j % w, Y = (j - X) / w; n++;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const x2 = X + dx, y2 = Y + dy, k = y2 * w + x2; if (x2 >= 0 && y2 >= 0 && x2 < w && y2 < h && !lab[k] && px[k * 4 + 3] > 20) { lab[k] = id; st.push(k); } }
    }
    sizes.push(n); total += n;
  }
  let hit = false;
  for (let i = 0; i < w * h; i++) if (lab[i] && sizes[lab[i]] < total * 0.02) { px[i * 4 + 3] = 0; hit = true; }
  return hit;
}
/** A held piece for its card: the 4x art with its grip closed, its principal line (u, toward the head), extents along
 * (p) and across (q) it from the centroid m, and its box. Null until the painted art is in. */
const heldArtCache = new Map();
function heldArt(card) {
  const b = heldCanvasHD(card.set, card.design, card.finish, card.el);
  if (!b) return null;
  const key = `${card.set}|${card.design}|${card.finish}|${card.el}`, hit = heldArtCache.get(key);
  if (hit && hit.src === b.img) return hit;
  const d = heldDesigns(card.set)?.[card.design], P = 8, w = b.img.width + P * 2, h = b.img.height + P * 2;
  const c = makeCanvas(w, h), x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(b.img, P, P);
  const id = x.getImageData(0, 0, w, h), px = id.data;
  let mx = 0, my = 0;
  const axis = () => { // centroid and principal axis of the solid pixels
    let n = 0, sxx = 0, syy = 0, sxy = 0; mx = my = 0;
    for (let Y = 0; Y < h; Y += 2) for (let X = 0; X < w; X += 2) if (px[(Y * w + X) * 4 + 3] > 90) { n++; mx += X; my += Y; sxx += X * X; syy += Y * Y; sxy += X * Y; }
    n = n || 1; mx /= n; my /= n;
    const th = 0.5 * Math.atan2(2 * (sxy / n - mx * my), sxx / n - mx * mx - (syy / n - my * my));
    return [Math.cos(th), Math.sin(th)];
  };
  let [ux, uy] = axis();
  const tip = d?.pts?.tip, tl = tip ? Math.hypot(tip[0], tip[1]) : 0;
  if (d?.off) { // the fist, in this canvas: the HD sprite lies (ox, oy) art px from the pixel sprite, whose corner is `off` from the fist
    const fx = (-d.off[0] - b.ox) * HDK + P, fy = (-d.off[1] - b.oy) * HDK + P;
    const br = bridgeGrip(px, w, h, fx, fy, tl > 2 ? tip[0] / tl : ux, tl > 2 ? tip[1] / tl : uy);
    if (dropCrumbs(px, w, h) || br) { x.putImageData(id, 0, 0); [ux, uy] = axis(); }
  }
  if (tl > 2 ? ux * tip[0] + uy * tip[1] < 0 : uy > 0) { ux = -ux; uy = -uy; }
  let p0 = 1e9, p1 = -1e9, q0 = 1e9, q1 = -1e9, bx0 = 1e9, by0 = 1e9, bx1 = -1e9, by1 = -1e9;
  for (let Y = 0; Y < h; Y++) for (let X = 0; X < w; X++) {
    if (px[(Y * w + X) * 4 + 3] < 40) continue;
    const dx = X - mx, dy = Y - my, p = dx * ux + dy * uy, q = -dx * uy + dy * ux;
    if (p < p0) p0 = p; if (p > p1) p1 = p; if (q < q0) q0 = q; if (q > q1) q1 = q;
    if (X < bx0) bx0 = X; if (X > bx1) bx1 = X; if (Y < by0) by0 = Y; if (Y > by1) by1 = Y;
  }
  if (bx1 < 0) return null;
  const A = { c, src: b.img, ux, uy, mx, my, p0, p1, q0, q1, bx0, by0, bx1: bx1 + 1, by1: by1 + 1 };
  if (heldArtCache.size > 64) heldArtCache.delete(heldArtCache.keys().next().value);
  heldArtCache.set(key, A);
  return A;
}

/** The art window's picture for a card, drawn into (X, Y, W, H). */
function drawArt(ctx, card, entry, X, Y, W, H) {
  const F = frameOf(card), cl = card.cls ? ART.classes[card.cls] : null, accent = card.type === 'trophy' ? '#c83028' : cl?.color || '#c8a0ff', r = new RNG(card.id);
  // backdrop: a dusk sky in the card's colour with rift light and a horizon
  const g = ctx.createLinearGradient(0, Y, 0, Y + H);
  g.addColorStop(0, shade(mixHex(accent, '#0a1030', 0.55), -0.3)); g.addColorStop(0.62, shade(mixHex(accent, '#1a1a2a', 0.65), -0.1)); g.addColorStop(1, '#07080e');
  ctx.fillStyle = g; ctx.fillRect(X, Y, W, H);
  ctx.save(); ctx.beginPath(); ctx.rect(X, Y, W, H); ctx.clip();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 9; i++) { // light rays from behind the subject
    const a = -Math.PI / 2 + (i - 4) * 0.22 + r.range(-0.05, 0.05), cx = X + W / 2, cy = Y + H * 0.42;
    ctx.fillStyle = rgba(accent, 0.07); ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a - 0.06) * H, cy + Math.sin(a - 0.06) * H); ctx.lineTo(cx + Math.cos(a + 0.06) * H, cy + Math.sin(a + 0.06) * H); ctx.fill();
  }
  const halo = ctx.createRadialGradient(X + W / 2, Y + H * 0.45, 4, X + W / 2, Y + H * 0.45, H * 0.55);
  halo.addColorStop(0, rgba(accent, 0.55)); halo.addColorStop(1, rgba(accent, 0)); ctx.fillStyle = halo; ctx.fillRect(X, Y, W, H);
  for (let i = 0; i < 60; i++) { ctx.fillStyle = rgba('#ffffff', r.range(0.1, 0.6)); ctx.fillRect(X + r.range(0, W), Y + r.range(0, H * 0.6), r.range(1, 2.5), r.range(1, 2.5)); }
  ctx.globalCompositeOperation = 'source-over';
  // ground (things that stand; the hero is cropped at the knees, held pieces float)
  if (card.type === 'trophy' || card.type === 'armor') { ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.beginPath(); ctx.ellipse(X + W / 2, Y + H * 0.93, W * 0.34, H * 0.06, 0, 0, Math.PI * 2); ctx.fill(); }
  ctx.imageSmoothingEnabled = false;
  if (card.type === 'hero') {   // a three-quarter portrait: ~1.6x the whole figure, the head near the top, cropped below
    const look = entry?.look || heroBaseLook(card.hero), img = heroCanvas(look, wantHD ? HDK : 3);
    if (wantHD && img && !img.hdArt) loadHeroHD(look).catch(() => {});
    if (img) { const s = 1.6 * (H * 0.86) / (img.feet - img.headTop * 0.75), w = img.width * s, top = img.headTop - img.height * 0.045; ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(img, X + W / 2 - w / 2, Y + H * 0.04 - top * s, w, img.height * s); }
  } else if (card.type === 'weapon' || card.type === 'offhand') {
    const eg = ctx.createRadialGradient(X + W / 2, Y + H / 2, 4, X + W / 2, Y + H / 2, Math.max(W, H) * 0.45); eg.addColorStop(0, rgba(ELEMENT_COL[card.el] || accent, 0.42)); eg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = eg; ctx.fillRect(X, Y, W, H); ctx.globalCompositeOperation = 'source-over';
    const A = heldArt(card);
    if (A) { // framed by its own shape: a long piece laid on the window's diagonal, head up and right; anything else upright
      const L = A.p1 - A.p0, D = A.q1 - A.q0;
      let rot = 0, k, cx, cy;
      if (L > D * 2.2) {
        let best = null;
        for (const phi of [0.61, 0.7, 0.79, 0.87, 0.96]) { const rw = L * Math.sin(phi) + D * Math.cos(phi), rh = L * Math.cos(phi) + D * Math.sin(phi), kk = Math.min(W * 0.82 / rw, H * 0.82 / rh); if (!best || kk > best.k * 1.04) best = { phi, k: kk }; }
        rot = best.phi - Math.atan2(A.ux, -A.uy); k = best.k;
        const pm = (A.p0 + A.p1) / 2, qm = (A.q0 + A.q1) / 2; cx = A.mx + A.ux * pm - A.uy * qm; cy = A.my + A.uy * pm + A.ux * qm;
      } else { k = Math.min(W * 0.78 / (A.bx1 - A.bx0), H * 0.78 / (A.by1 - A.by0)); cx = (A.bx0 + A.bx1) / 2; cy = (A.by0 + A.by1) / 2; }
      k = Math.min(k, 4);
      ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
      const cs = ctx.getTransform().a;   // shadows are in canvas px, untouched by the transform
      ctx.save(); ctx.translate(X + W / 2, Y + H * 0.5); ctx.rotate(rot); ctx.scale(k, k);
      ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 12 * cs; ctx.shadowOffsetY = 5 * cs;
      ctx.drawImage(A.c, -cx, -cy); ctx.restore();
    } else {
      const s = heldCanvas(card.set, card.design, card.finish, card.el, 'icon');
      if (s) { const k = Math.floor(Math.min(W * 0.75 / s.width, H * 0.78 / s.height)); ctx.drawImage(s, X + W / 2 - s.width * k / 2, Y + H * 0.48 - s.height * k / 2, s.width * k, s.height * k); }
    }
  } else if (card.type === 'armor' || card.type === 'helm') {
    const fit = card.type === 'armor' ? [W * 0.86, H * 0.92] : [W * 0.8, H * 0.8];   // the armor whole, the helm cropped to itself
    const src = gearIconCanvas(card.type === 'armor' ? 'armor' : 'helm', card.cls, card.type === 'armor' ? card.armor : card.helm, card.finish, Math.round(fit[0]), Math.round(fit[1]));
    if (src) { ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(src, X + W / 2 - src.width / 2, Y + H * 0.5 - src.height / 2); }
  } else if (card.type === 'trophy') {   // the monster itself, painted, on a blood-red ground
    const img = monsterImage(card.monster, card.rarity >= 3 ? 'elite' : 'base', 420);
    if (img) { const k = Math.min(W * 0.84 / img.width, H * 0.86 / img.height); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(img, X + W / 2 - img.width * k * img.fx, Y + H * 0.95 - img.height * k, img.width * k, img.height * k); }
  } else if (card.type === 'relic' && gems) {
    const c = gems.meta[card.gem] || gems.meta.gem_diamond;
    if (c) { const k = Math.min(W * 0.55 / c.w, H * 0.62 / c.h); ctx.imageSmoothingEnabled = true; ctx.drawImage(gems.img, c.x, c.y, c.w, c.h, X + W / 2 - c.w * k / 2, Y + H * 0.48 - c.h * k / 2, c.w * k, c.h * k); }
  }
  // vignette
  const v = ctx.createRadialGradient(X + W / 2, Y + H / 2, H * 0.3, X + W / 2, Y + H / 2, H * 0.8);
  v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.55)'); ctx.fillStyle = v; ctx.fillRect(X, Y, W, H);
  ctx.restore();
}

const cache = new Map();
let wantHD = true;   // a face big enough for the painted art (thumbnails keep the pixel art: cheaper to recolour)
/**
 * A card face. entry: the save's copy ({ lvl, stars, refine, foil }) or null for the plain card. scale 1 = 630x880.
 * stats: optional { atk, range, cost } for heroes (the unit's numbers with gear), else the card's base.
 */
export function renderCard(card, entry = null, scale = 0.5, stats = null) {
  const key = `${card.id}|${scale}|${entry ? [entry.lvl, entry.stars, entry.refine, entry.foil].join(',') : '-'}|${stats ? Math.round(stats.atk) + ',' + stats.range.toFixed(1) : ''}|${entry?.look ? Object.values(entry.look).join(',') : ''}|${hdIn(card, entry) ? 'p' : ''}${fontsIn ? 'f' : ''}`;
  if (cache.has(key)) return cache.get(key);
  wantHD = scale >= 0.45;
  const c = makeCanvas(CARD_W * scale, CARD_H * scale), ctx = c.getContext('2d');
  ctx.scale(scale, scale);
  const F = frameOf(card), rar = RARITIES[card.rarity], hero = card.type === 'hero';
  // the black border and the coloured frame
  rr(0, ctx, 0, 0, CARD_W, CARD_H, 30); ctx.fillStyle = '#0a0a0c'; ctx.fill();
  rr(0, ctx, 20, 20, CARD_W - 40, CARD_H - 40, 18); ctx.save(); ctx.clip();
  ctx.drawImage(frameTexture(F.base), 0, 0, CARD_W, CARD_H);
  const fg = ctx.createLinearGradient(0, 0, CARD_W, CARD_H); fg.addColorStop(0, 'rgba(255,255,255,0.18)'); fg.addColorStop(0.5, 'rgba(0,0,0,0)'); fg.addColorStop(1, 'rgba(0,0,0,0.35)');
  ctx.fillStyle = fg; ctx.fillRect(0, 0, CARD_W, CARD_H);
  ctx.restore();
  // rarity trim inside the frame
  ctx.strokeStyle = rar.color; ctx.lineWidth = 3; rr(0, ctx, 30, 30, CARD_W - 60, CARD_H - 60, 14); ctx.stroke();
  // the title bar
  const bar = (y, h, col) => {
    rr(0, ctx, 40, y, CARD_W - 80, h, 12);
    const g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, shade(col, 0.45)); g.addColorStop(0.5, shade(col, 0.15)); g.addColorStop(1, shade(col, -0.25));
    ctx.fillStyle = g; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#141008'; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1.5; rr(0, ctx, 44, y + 3, CARD_W - 88, h - 6, 10); ctx.stroke();
  };
  bar(42, 58, F.base);
  const cost = hero ? (stats?.cost ?? KITS[card.cls].cost + Math.max(0, card.rarity - 2) * 2) : null;
  ctx.textBaseline = 'middle';
  const nameMax = CARD_W - 120 - (cost ? 70 : 0);
  fitText(ctx, card.name, nameMax, 34, '700 $px Cinzel, serif');
  ctx.fillStyle = '#000'; ctx.fillText(card.name, 62, 73); ctx.fillStyle = shade(F.ink, 0); ctx.fillStyle = F.ink === '#e8e0f0' ? '#f4eefa' : '#120c06'; ctx.fillText(card.name, 60, 71);
  if (cost) { // the Valor cost: a blue-black rift orb
    const ox = CARD_W - 84, oy = 71, og = ctx.createRadialGradient(ox - 6, oy - 8, 2, ox, oy, 24);
    og.addColorStop(0, '#d8ecff'); og.addColorStop(0.45, '#3a6cff'); og.addColorStop(1, '#060a20');
    ctx.fillStyle = og; ctx.beginPath(); ctx.arc(ox, oy, 23, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#000'; ctx.lineWidth = 3; ctx.stroke();
    ctx.font = '900 26px Cinzel, serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.shadowColor = '#000'; ctx.shadowBlur = 4; ctx.fillText(cost, ox, oy + 2); ctx.shadowBlur = 0; ctx.textAlign = 'left';
  } else if (card.cls) { // gear: the class's colour pip
    ctx.fillStyle = ART.classes[card.cls].color; ctx.beginPath(); ctx.arc(CARD_W - 84, 71, 18, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#000'; ctx.lineWidth = 3; ctx.stroke();
  }
  // the rules text, laid out first: a hero's box is fixed, anything else's is as tall as its words and the art window
  // takes the rest (the box's bottom stays put)
  const TX = 56, TW_ = CARD_W - 112;
  let y = 0;
  const para = (bold, text, size, draw) => {
    const B = `800 ${size}px "Alegreya Sans", sans-serif`, N = `500 ${size}px "Alegreya Sans", sans-serif`;
    ctx.font = B; const bw = bold ? ctx.measureText(bold + ' ').width : 0;
    ctx.font = N;
    const lines = []; let line = '', first = true;
    for (const w of text.split(' ')) {
      const t = line ? line + ' ' + w : w;
      if (ctx.measureText(t).width > TW_ - 36 - (first ? bw : 0) && line) { lines.push([line, first]); line = w; first = false; } else line = t;
    }
    if (line) lines.push([line, first]);
    for (const [l, f] of lines) {
      if (draw) { if (f && bold) { ctx.font = B; ctx.fillText(bold, TX + 18, y); ctx.font = N; ctx.fillText(l, TX + 18 + bw, y); } else ctx.fillText(l, TX + 18, y); }
      y += size * 1.18;
    }
    y += 5;
  };
  const rules = (TY, TH_, draw) => {
    y = TY + 34; ctx.textBaseline = 'alphabetic'; ctx.fillStyle = '#1a1208';
    if (hero) { para(card.hero.trait.name + ' —', card.text, 20, draw); const sk = KITS[card.cls].skill; para(sk.name + ' —', sk.text, 19, draw); }
    else para('', card.text, 22, draw);
    if (TH_ > 1e3 || y < TY + TH_ - 50) {
      if (draw) { ctx.strokeStyle = 'rgba(40,30,10,0.35)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(TX + 60, y - 10); ctx.lineTo(TX + TW_ - 60, y - 10); ctx.stroke(); }
      ctx.font = 'italic 400 18px "Alegreya Sans", sans-serif'; ctx.fillStyle = '#3a2a14';
      for (const l of wrap(ctx, card.flavor || '', TW_ - 40)) { if (y > TY + TH_ - 14) break; if (draw) ctx.fillText(l, TX + 20, y + 8); y += 21; }
    }
    return y - TY;
  };
  const TH_ = hero ? 244 : Math.max(104, Math.min(244, Math.ceil(rules(0, 1e4, false) + 4))), TY = 790 - TH_;
  // art
  const AX = 52, AY = 108, AW = CARD_W - 104, AH = TY - 174;
  ctx.fillStyle = '#000'; ctx.fillRect(AX - 4, AY - 4, AW + 8, AH + 8);
  drawArt(ctx, card, entry, AX, AY, AW, AH);
  ctx.strokeStyle = shade(F.base, -0.5); ctx.lineWidth = 2; ctx.strokeRect(AX - 1, AY - 1, AW + 2, AH + 2);
  c.artV = [1 - (AY + AH) / CARD_H, 1 - AY / CARD_H];   // the art window in texture v (the 3D foil favours it)
  // type line
  ctx.textBaseline = 'middle';
  bar(TY - 58, 50, F.base);
  const cl = card.cls ? ART.classes[card.cls].name : 'Any hero';
  const typeLine = hero ? `Hero — ${cl} · ${KITS[card.cls].role}` : `${TYPES[card.type]} — ${cl}`;
  fitText(ctx, typeLine, CARD_W - 170, 25, '700 $px Cinzel, serif');
  ctx.fillStyle = F.ink === '#e8e0f0' ? '#f4eefa' : '#120c06'; ctx.fillText(typeLine, 60, TY - 32);
  setSymbol(ctx, CARD_W - 76, TY - 33, 17, card.rarity);
  // text box
  rr(0, ctx, TX, TY, TW_, TH_, 6);
  const tg = ctx.createLinearGradient(0, TY, 0, TY + TH_); tg.addColorStop(0, mixHex(F.base, '#f6eedc', 0.8)); tg.addColorStop(1, mixHex(F.base, '#d8ccb0', 0.72));
  ctx.fillStyle = tg; ctx.fill(); ctx.strokeStyle = '#1a140a'; ctx.lineWidth = 2; ctx.stroke();
  rules(TY, hero || TH_ >= 244 ? TH_ : 1e4, true);   // a fitted box holds all its words
  // stars and level (heroes), refine (gear)
  ctx.font = '800 20px "Alegreya Sans", sans-serif';
  if (hero) {
    const st = entry?.stars || 1;
    // five stars; awakened ones (6-10) turn crimson from the left
    const aw = Math.max(0, st - 5), gold = Math.min(5, st) - aw, sw = ctx.measureText('★').width;
    ['#e8402a', '#c08a10', 'rgba(0,0,0,0.35)'].forEach((c, k) => { ctx.fillStyle = c; const n0 = [0, aw, aw + gold][k], n = [aw, gold, 5 - aw - gold][k]; ctx.fillText('★'.repeat(n), TX + 10 + n0 * sw, TY + TH_ + 30); });
    if (entry) { ctx.fillStyle = '#f0e8d8'; ctx.fillText('Lv ' + entry.lvl, TX + 130, TY + TH_ + 30); }
    // the ATK box, bottom right
    const atk = Math.round(stats?.atk ?? KITS[card.cls].atk * RARITIES[card.rarity].mult), rng = (stats?.range ?? KITS[card.cls].range).toFixed(1);
    const bx = CARD_W - 196, by = CARD_H - 104;
    rr(0, ctx, bx, by, 150, 56, 10);
    const bg = ctx.createLinearGradient(0, by, 0, by + 56); bg.addColorStop(0, shade(F.base, 0.4)); bg.addColorStop(1, shade(F.base, -0.2));
    ctx.fillStyle = bg; ctx.fill(); ctx.strokeStyle = '#141008'; ctx.lineWidth = 3; ctx.stroke();
    ctx.textAlign = 'center'; ctx.font = '900 30px Cinzel, serif'; ctx.fillStyle = F.ink === '#e8e0f0' ? '#fff' : '#120c06';
    ctx.fillText(`${atk}/${rng}`, bx + 75, by + 39); ctx.textAlign = 'left';
  } else if (entry?.refine) { ctx.fillStyle = '#ffe08a'; ctx.fillText('+' + entry.refine, TX + 10, TY + TH_ + 30); }
  // collector line
  ctx.font = '600 13px "Alegreya Sans", sans-serif'; ctx.fillStyle = '#d8d0c0';
  const num = Object.keys(CARDS).indexOf(card.id) + 1;
  ctx.fillText(`${String(num).padStart(4, '0')} · ${rar.name[0]} · VELSCOUR DEFENSE`, 40, CARD_H - 30);
  ctx.fillText(entry?.foil ? '✦ FOIL' : '', 40, CARD_H - 48);
  ctx.textAlign = 'right'; ctx.fillText('Art: Velscour', CARD_W - (hero ? 220 : 40), CARD_H - 30); ctx.textAlign = 'left';
  if (cache.size > 220) cache.delete(cache.keys().next().value);
  cache.set(key, c);
  return c;
}

/** The back of every card: the rift, the logo and the gilded ring. */
let backC = null, logo = null;
export async function loadCardBack() { if (!logo) logo = await loadImage('assets/ui/logo.webp').catch(() => null); }
export function renderBack(scale = 1) {
  if (backC && backC.width === Math.round(CARD_W * scale)) return backC;
  const c = makeCanvas(CARD_W * scale, CARD_H * scale), ctx = c.getContext('2d');
  ctx.scale(scale, scale);
  rr(0, ctx, 0, 0, CARD_W, CARD_H, 30); ctx.fillStyle = '#05060c'; ctx.fill();
  const g = ctx.createRadialGradient(CARD_W / 2, CARD_H / 2, 10, CARD_W / 2, CARD_H / 2, CARD_H * 0.6);
  g.addColorStop(0, '#2a4cff'); g.addColorStop(0.25, '#0c1a5a'); g.addColorStop(0.6, '#060a1e'); g.addColorStop(1, '#020208');
  rr(0, ctx, 22, 22, CARD_W - 44, CARD_H - 44, 18); ctx.fillStyle = g; ctx.fill();
  ctx.save(); ctx.translate(CARD_W / 2, CARD_H / 2); ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 18; i++) { ctx.rotate(0.35); ctx.strokeStyle = `rgba(${90 + i * 6},${130 + i * 4},255,${0.22 - i * 0.008})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(0, 0, 60 + i * 13, 120 + i * 18, 0, 0, 3.6); ctx.stroke(); }
  ctx.restore();
  ctx.strokeStyle = '#c8a050'; ctx.lineWidth = 4; rr(0, ctx, 36, 36, CARD_W - 72, CARD_H - 72, 14); ctx.stroke();
  ctx.lineWidth = 1.5; rr(0, ctx, 46, 46, CARD_W - 92, CARD_H - 92, 10); ctx.stroke();
  for (const [x, y] of [[60, 60], [CARD_W - 60, 60], [60, CARD_H - 60], [CARD_W - 60, CARD_H - 60]]) { ctx.fillStyle = '#e8c070'; ctx.beginPath(); ctx.moveTo(x, y - 12); ctx.lineTo(x + 9, y); ctx.lineTo(x, y + 12); ctx.lineTo(x - 9, y); ctx.fill(); }
  if (logo) { const w = CARD_W * 0.78, h = w * logo.height / logo.width; ctx.drawImage(logo, CARD_W / 2 - w / 2, CARD_H * 0.42 - h / 2, w, h); }
  ctx.font = '900 44px Cinzel, serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#cfe0ff'; ctx.shadowColor = '#3a6cff'; ctx.shadowBlur = 18;
  ctx.fillText('D E F E N S E', CARD_W / 2, CARD_H * 0.42 + 110); ctx.shadowBlur = 0;
  ctx.font = '600 18px "Alegreya Sans", sans-serif'; ctx.fillStyle = '#8aa0d0'; ctx.fillText('A RIFT CARD', CARD_W / 2, CARD_H - 76);
  backC = c;
  return c;
}
