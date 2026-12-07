// Card faces in the style of a collectible card game: title bar with the Valor cost, an art window with Velscour's
// art (the hero in their look, the held weapon, the armor, the helmet, the relic's gem), a type line with a rarity set
// symbol, rules text, flavour, an ATK box and a collector line. Drawn on a canvas, CARD_W x CARD_H at scale 1.
import { makeCanvas, shade, rgba, mixHex, RNG, hashStr } from '../core/util.js';
import { ART, loadImage, loadAssetJSON } from '../core/assets.js';
import { KITS, RARITIES, FRAMES, CLASS_FRAME } from '../data/kits.js';
import { TYPES, CARDS } from '../data/cards.js';
import { heroCanvas, heldCanvas, heldCanvasHD, heldDesigns, gearIconCanvas, loadHeroArt, loadHeldSet, heroArtReady, loadHeroHD, loadHeldHD, loadGearHD, heroHDReady, armorCanvasHD, helmCanvas, ELEMENT_COL, HDK, FRAME_W } from '../art/heroart.js';
import { heroBaseLook } from '../data/heroes.js';
import { drawHeroFx, loadGemArt, gemArtReady } from '../art/heldfx.js';
import { loadMonsters, monsterImage } from '../art/monsterart.js';

export const CARD_W = 630, CARD_H = 880;
let gems = null;
// The faces' fonts load lazily (nothing on the page may use a weight yet): ask for each, or the canvas draws in the fallback
const FONTS = ['500 21px "Alegreya Sans"', '800 21px "Alegreya Sans"', 'italic 400 18px "Alegreya Sans"', '600 13px "Alegreya Sans"', '700 34px Cinzel', '900 26px Cinzel', '900 30px "Cinzel Decorative"'];
let fontsIn = false, fontP = null;
export const cardFontsReady = () => (fontsIn ? Promise.resolve() : (fontP ??= Promise.all(FONTS.map((f) => document.fonts?.load(f))).catch(() => {}).then(() => { fontsIn = true; })));
cardFontsReady();
/** Load what a card face shows; hd: the painted high-resolution hero, weapon, armor or helmet too (not for thumbnails). */
export async function ensureCardArt(card, hd = true, entry = null) {   // entry: a hero's save copy, whose look (gear) is painted too
  await cardFontsReady();
  if (card.type === 'relic') {
    if (!gems) { const [meta, img] = await Promise.all([loadAssetJSON('assets/sprites/replacements/atlas.json'), loadImage('assets/sprites/replacements/atlas.webp')]); gems = { meta, img }; }
    return;
  }
  if (card.type === 'trophy') return loadMonsters([card.monster]);
  if (!heroArtReady(card.cls)) await loadHeroArt(card.cls);
  if (card.set) await loadHeldSet(card.set);
  if (entry?.look?.gem) await loadGemArt();   // the relic's jewel turns round the hero (art/heldfx.js)
  if (!hd) return;
  if (card.type === 'hero') await Promise.all([loadHeroHD(heroBaseLook(card.hero)), entry?.look && loadHeroHD(entry.look)]);
  else if (card.set) { await loadHeldHD(card.set, card.design); await loadHeldMask(card.set, card.design); }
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

// Each rarity's metal and word colours: [rim dark, rim light, word top, word middle, word bottom]
const PLATE = [
  ['#3a3a3a', '#9a9a96', '#f4f4ee', '#b8b8b0', '#6a6a64'],
  ['#24502a', '#b8e8b0', '#eaffe4', '#7ad06a', '#2e7a2a'],
  ['#1e3a70', '#b8d8ff', '#eef6ff', '#5aa0ff', '#1e4ab0'],
  ['#4a1a78', '#e8c0ff', '#fbefff', '#c070ff', '#6a20b0'],
  ['#7a4010', '#ffe8a0', '#fffbe0', '#ffc040', '#c85a10'],
  ['#7a0a18', '#ffd890', '#fff4c8', '#ff6a3a', '#b01030'],
];
/**
 * The rarity plate: a dark enamel nameplate in the rarity's metal, its set gem at the left and its name in Cinzel
 * Decorative (a swash initial, small capitals after), a metal gradient in the rarity's colour with a dark edge; Epic and
 * up glow, Legendary and up catch a glint, Mythic runs red into gold. Right-aligned at (xr, cy).
 */
export function rarityPlate(ctx, xr, cy, rarity, size = 30) {
  const P = PLATE[rarity], word = RARITIES[rarity].name, h = Math.round(size * 1.4), font = '900 $px "Cinzel Decorative", Cinzel, serif';
  // the swash initial, except an L (its swash reads as a bracket at this size): Cinzel's plain capital for that
  const fs = fitText(ctx, word, size * 6.4, size, font, Math.round(size * 0.6)), F = font.replace('$', fs), FI = word[0] === 'L' ? `900 ${fs}px Cinzel, serif` : F;
  ctx.font = FI; const iw = ctx.measureText(word[0]).width; ctx.font = F; const tw = iw + ctx.measureText(word.slice(1)).width, gem = h * 0.3;
  const say = (fn) => { ctx.font = FI; fn(word[0], tx); ctx.font = F; fn(word.slice(1), tx + iw); };
  const w = tw + gem * 2 + h * 0.95, x0 = xr - w, y0 = cy - h / 2, cut = h * 0.42;
  const shape = (i) => { ctx.beginPath(); ctx.moveTo(x0 + cut + i, y0 + i); ctx.lineTo(xr - cut - i, y0 + i); ctx.lineTo(xr - i, cy); ctx.lineTo(xr - cut - i, y0 + h - i); ctx.lineTo(x0 + cut + i, y0 + h - i); ctx.lineTo(x0 + i, cy); ctx.closePath(); };
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = size * 0.35; ctx.shadowOffsetY = size * 0.1;
  shape(0); ctx.fillStyle = '#050308'; ctx.fill(); ctx.shadowColor = 'transparent';
  // the metal rim, lit from the top
  const mg = ctx.createLinearGradient(0, y0, 0, y0 + h); mg.addColorStop(0, P[1]); mg.addColorStop(0.5, P[0]); mg.addColorStop(0.62, shade(P[0], -0.35)); mg.addColorStop(1, P[1]);
  shape(size * 0.08); ctx.fillStyle = mg; ctx.fill();
  // the enamel, a little of the rarity's colour in the black
  const eg = ctx.createLinearGradient(0, y0, 0, y0 + h); eg.addColorStop(0, mixHex('#07060c', P[3], 0.28)); eg.addColorStop(0.55, '#08070e'); eg.addColorStop(1, mixHex('#07060c', P[3], 0.16));
  shape(size * 0.17); ctx.fillStyle = eg; ctx.fill();
  shape(size * 0.2); ctx.strokeStyle = rgba(P[1], 0.22); ctx.lineWidth = 1; ctx.stroke();
  setSymbol(ctx, x0 + cut * 0.55 + gem * 0.9, cy, gem, rarity);
  // the word
  const tx = x0 + cut * 0.55 + gem * 1.9 + (w - tw - gem * 1.9 - cut * 1.1) / 2, ty = cy + fs * 0.06;
  ctx.font = font.replace('$', fs); ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.lineJoin = 'round';
  const wg = ctx.createLinearGradient(0, cy - fs * 0.5, 0, cy + fs * 0.45);
  if (rarity === 5) { wg.addColorStop(0, '#fff4c8'); wg.addColorStop(0.38, '#ffc040'); wg.addColorStop(0.62, '#ff4a3a'); wg.addColorStop(1, '#9a0a28'); }
  else { wg.addColorStop(0, P[2]); wg.addColorStop(0.48, P[3]); wg.addColorStop(1, P[4]); }
  if (rarity >= 3) { ctx.shadowColor = P[3]; ctx.shadowBlur = size * (0.35 + (rarity - 3) * 0.12); }
  ctx.lineWidth = Math.max(2, fs * 0.16); ctx.strokeStyle = '#040206'; say((t, x) => ctx.strokeText(t, x, ty));
  ctx.shadowColor = 'transparent'; ctx.fillStyle = wg; say((t, x) => ctx.fillText(t, x, ty));
  // a fine lit edge along the letters' tops
  ctx.save(); ctx.beginPath(); ctx.rect(tx - 4, cy - fs, tw + 8, fs * 0.62); ctx.clip();
  ctx.lineWidth = Math.max(0.8, fs * 0.045); ctx.strokeStyle = rgba('#ffffff', rarity >= 3 ? 0.55 : 0.35); say((t, x) => ctx.strokeText(t, x, ty)); ctx.restore();
  if (rarity >= 4) { // a glint on the initial and one on the last letter
    for (const [gx, gy, k] of [[tx + fs * 0.32, cy - fs * 0.34, 1], [tx + tw - fs * 0.12, cy + fs * 0.12, 0.7]]) {
      ctx.globalCompositeOperation = 'lighter'; const r = fs * 0.55 * k, sg = ctx.createRadialGradient(gx, gy, 0, gx, gy, r * 0.5);
      sg.addColorStop(0, 'rgba(255,255,255,0.9)'); sg.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = sg; ctx.fillRect(gx - r, gy - r, r * 2, r * 2);
      ctx.fillStyle = 'rgba(255,250,230,0.85)'; ctx.beginPath(); ctx.moveTo(gx - r, gy); ctx.lineTo(gx, gy - r * 0.07); ctx.lineTo(gx + r, gy); ctx.lineTo(gx, gy + r * 0.07); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(gx, gy - r * 0.7); ctx.lineTo(gx + r * 0.06, gy); ctx.lineTo(gx, gy + r * 0.7); ctx.lineTo(gx - r * 0.06, gy); ctx.closePath(); ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
    }
  }
  ctx.restore();
  return w;
}

function fitText(ctx, text, maxW, size, font, min = 10) {
  for (let s = size; ; s--) { ctx.font = font.replace('$', s); if (s <= min || ctx.measureText(text).width <= maxW) return s; }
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
  const thru = [];   // what already runs past the fist (a bow's string) is no end of the gap
  for (let q = -S; q <= S; q++) if (al(fx + nx * q, fy + ny * q) > 100) thru.push(q);
  const run = (cx, cy, s0, t = 0) => { // the solid run across the line nearest s0
    let s = null;
    const skip = (q) => thru.some((p) => Math.abs(q - p) <= 2 + t * 0.15);
    for (let d = 0; d <= S && s == null; d++) for (const q of d ? [s0 + d, s0 - d] : [s0]) if (al(cx + nx * q, cy + ny * q) > 100 && !skip(q)) { s = q; break; }
    if (s == null) return null;
    let lo = s, hi = s;
    while (hi - lo < 60 && al(cx + nx * (lo - 1), cy + ny * (lo - 1)) > 60) lo--;
    while (hi - lo < 60 && al(cx + nx * (hi + 1), cy + ny * (hi + 1)) > 60) hi++;
    return [lo, hi];
  };
  const end = (sg) => {
    for (let t = 2; t < far; t++) {
      const r = run(fx + ax * t * sg, fy + ay * t * sg, 0, t);
      if (!r) continue;
      let m = (r[0] + r[1]) / 2, mc = null, wd = r[1] - r[0] + 1;   // its widest a little way in: a guard or a knob is no haft
      for (let k = 2; k <= 8; k += 2) { const r2 = run(fx + ax * (t + k) * sg, fy + ay * (t + k) * sg, mc ?? m, t + k); if (!r2) break; wd = Math.max(wd, r2[1] - r2[0] + 1); mc ??= (r2[0] + r2[1]) / 2; }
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
/** The bakes are dark on a card: lift them (1 - (1 - L)^1.9 keeps black black, so the outline holds) at their own hue. */
function liftHeld(px, n) {
  for (let i = 0; i < n; i++) {
    const o = i * 4;
    if (!px[o + 3]) continue;
    const L = (px[o] * 0.299 + px[o + 1] * 0.587 + px[o + 2] * 0.114) / 255, f = (1 - Math.pow(1 - L, 1.9)) / (L + 1e-3);
    for (let c = 0; c < 3; c++) px[o + c] = Math.min(255, px[o + c] * f);
  }
}
// the 4x pieces' region masks (metal 1, trim 2, leather 3, glow 4: grey = code * 40), for the glint on metal
let heldIdx = null, heldIdxP = null;
const maskImgs = new Map(), heldMaskPath = (set, i) => { const r = ART.held[set]?.designs[i]?.[1]; return r == null ? null : `assets/sprites/held/hd/${set}_${r}.png`; };
async function loadHeldMask(set, i) {
  heldIdxP ??= loadAssetJSON('assets/sprites/held/hd/index.json').then((j) => (heldIdx = j)).catch(() => (heldIdx = { sets: {} }));
  await heldIdxP;
  const p = heldMaskPath(set, i);
  if (p && heldIdx.sets[set]?.[i] && !maskImgs.has(p)) maskImgs.set(p, await loadImage(p).catch(() => null));
}
/**
 * A tome read as a toy: the fist bites a notch out of its spine, and the head of its page block is the cover's colour.
 * Close the bite (the left hull of the cover's rows bridges it; each bitten row is refilled from the nearest whole row,
 * outline first) and turn the page block to paper, keeping its lines. px: RGBA in place; codes: region codes or null.
 */
function bookify(px, w, h, codes, fy) {
  const al = (i) => px[i * 4 + 3], lum = (i) => (px[i * 4] * 0.299 + px[i * 4 + 1] * 0.587 + px[i * 4 + 2] * 0.114) / 255;
  const xl = new Float64Array(h).fill(-1), wid = new Int32Array(h);
  for (let Y = 0; Y < h; Y++) for (let X = 0; X < w; X++) if (al(Y * w + X) > 100) { if (xl[Y] < 0) xl[Y] = X; wid[Y]++; }
  const wmax = Math.max(...wid);
  let ya = -1, yb = -1;   // the cover: the wide rows round the fist (a ribbon below is no spine), from the lip above the bite
  for (let Y = Math.max(0, Math.round(fy)); Y < h && wid[Y] >= wmax * 0.5; Y++) yb = Y;
  for (let Y = Math.max(0, Math.round(fy)); Y >= 0 && wid[Y] >= wmax * 0.5; Y--) if (ya < 0 || xl[Y] <= xl[ya]) ya = Y;
  const solid = [...wid.keys()].filter((Y) => wid[Y]);
  if (!solid.length) return;
  const whole = ya < 0 || yb - ya < 8;   // the fist is off the cover: no bite to close
  if (whole) { ya = solid[0]; yb = solid[solid.length - 1]; }
  const hull = [];
  for (let Y = ya; Y <= yb; Y++) {
    if (xl[Y] < 0) continue;
    const p = [xl[Y], Y];
    while (hull.length >= 2) { const a = hull[hull.length - 2], b = hull[hull.length - 1]; if (a[0] + (p[0] - a[0]) * (b[1] - a[1]) / (p[1] - a[1]) <= b[0]) hull.pop(); else break; }
    hull.push(p);
  }
  const edge = new Float64Array(h).fill(-1);
  for (let j = 1; j < hull.length; j++) { const a = hull[j - 1], b = hull[j]; for (let Y = a[1]; Y <= b[1]; Y++) edge[Y] = a[0] + (b[0] - a[0]) * (Y - a[1]) / (b[1] - a[1]); }
  const bit = (Y) => xl[Y] >= 0 && edge[Y] >= 0 && xl[Y] - edge[Y] > 1.5;
  const src = new Uint8ClampedArray(px);
  for (let Y = ya; Y <= yb; Y++) {
    if (whole || !bit(Y)) continue;
    let r = -1;
    for (let d = 1; d < h && r < 0; d++) for (const q of [Y + d, Y - d]) if (q >= ya && q <= yb && !bit(q) && xl[q] >= 0) { r = q; break; }
    if (r < 0) continue;
    const e = Math.round(edge[Y]), n = Math.round(xl[Y] - edge[Y]) + 3;
    for (let k = 0; k <= n; k++) {
      const tx = e + k, sx = xl[r] + k;
      if (tx < 0 || tx >= w || sx >= w) continue;
      for (let c = 0; c < 4; c++) px[(Y * w + tx) * 4 + c] = src[(r * w + sx) * 4 + c];
    }
  }
  // the page block: down each column from the top, the light run before the cover proper begins
  const Ls = [];
  for (let Y = Math.round(ya + (yb - ya) * 0.35); Y <= ya + (yb - ya) * 0.75; Y++) for (let X = 0; X < w; X++) { const i = Y * w + X; if (al(i) > 200 && (!codes || codes[i] === 3 || codes[i] === 0)) Ls.push(lum(i)); }
  if (!Ls.length) return;
  Ls.sort((a, b) => a - b);
  const Lc = Ls[Ls.length >> 1], deep = Math.round((yb - ya) * 0.3), top = new Int32Array(w).fill(-1), runs = [];
  for (let X = 0; X < w; X++) {
    for (let Y = 0; Y < h; Y++) if (al(Y * w + X) > 100) { top[X] = Y; break; }
    if (top[X] < 0) continue;
    let end = top[X], gap = 0;   // the light run down from the top (a page line or two of shade inside it is no end)
    for (let Y = top[X]; Y < Math.min(h, top[X] + deep) && al(Y * w + X) > 100; Y++) if (lum(Y * w + X) > Lc + 0.08) { end = Y + 1; gap = 0; } else if (++gap > 2) break;
    runs.push([X, end - top[X]]);
  }
  const mid = runs.filter(([X]) => X > runs[0][0] + (runs.at(-1)[0] - runs[0][0]) * 0.25 && X < runs[0][0] + (runs.at(-1)[0] - runs[0][0]) * 0.75).map((r) => r[1]).sort((a, b) => a - b);
  const T = Math.max(3, Math.min(Math.round((yb - ya) * 0.16), mid[mid.length >> 1] || 0));   // the block's thickness: one band along the whole top
  for (let X = 0; X < w; X++) for (let Y = top[X]; top[X] >= 0 && Y < top[X] + T && Y < h; Y++) {
    const i = Y * w + X, L = lum(i);
    if (al(i) < 100 || L < 0.16 || (codes && (codes[i] === 1 || codes[i] === 2 || codes[i] === 4))) continue;
    const t = 0.34 + 0.6 * Math.min(1, (L - 0.16) / 0.66);
    px[i * 4] = 250 * t; px[i * 4 + 1] = 238 * t; px[i * 4 + 2] = 210 * t;
  }
}
/** Film grain: a fixed noise overlaid at 20% (one value a pixel, the same on every channel). d: RGBA in place. */
function grain(d, w, h) {
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const o = (y * w + x) * 4;
    if (!d[o + 3]) continue;
    let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); n ^= n >>> 16;
    const g = 0.5 + (((n & 0xffff) + (n >>> 16 & 0xffff)) / 131070 - 0.5) * 0.7;   // two uniforms: a soft, mostly mid-grey grain
    for (let c = 0; c < 3; c++) { const v = d[o + c] / 255, ov = v < 0.5 ? 2 * v * g : 1 - 2 * (1 - v) * (1 - g); d[o + c] = (v + (ov - v) * 0.2) * 255; }
  }
}
/**
 * The 2D material pass that makes a baked piece sit with the painted heroes rather than read as clip art: colour held to
 * a painter's range (HSL saturation cut to 60% and at most 45%, steel only tinted, no pastels: a light colour may carry
 * less; glowing parts keep up to 70%), black ink turned dark umber, and a bevel lit from the top left out of the blurred alpha (a fine edge plus a
 * broad swell), worked out for the angle the piece is laid at (rot) so the light stays top left on the card. Grain is
 * added here when the piece is drawn at about this size, else by enlarge(). Cached per piece and angle.
 */
const UMBER = [42, 26, 16], matCache = new Map();
function material(A, rot, grainIt) {
  const mk = `${A.key}|${A.mask}|${rot.toFixed(2)}|${grainIt ? 1 : 0}`;
  let M = matCache.get(mk);
  if (M) return M;
  const w = A.c.width, h = A.c.height, N = w * h, id = A.c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h), px = id.data, codes = A.codes;
  const blur = (src, r) => { // three box passes each way, near enough a gaussian of sigma ~r
    let a = src, b = new Float32Array(N);
    for (let p = 0; p < 3; p++) {
      for (let y = 0; y < h; y++) { let s = 0; const row = y * w; for (let x = -r; x <= r; x++) s += a[row + Math.min(w - 1, Math.max(0, x))]; for (let x = 0; x < w; x++) { b[row + x] = s / (2 * r + 1); s += a[row + Math.min(w - 1, x + r + 1)] - a[row + Math.max(0, x - r)]; } }
      const t = new Float32Array(N);
      for (let x = 0; x < w; x++) { let s = 0; for (let y = -r; y <= r; y++) s += b[Math.min(h - 1, Math.max(0, y)) * w + x]; for (let y = 0; y < h; y++) { t[y * w + x] = s / (2 * r + 1); s += b[Math.min(h - 1, y + r + 1) * w + x] - b[Math.max(0, y - r) * w + x]; } }
      a = t;
    }
    return a;
  };
  const al = new Float32Array(N);
  for (let i = 0; i < N; i++) al[i] = px[i * 4 + 3] / 255;
  const thick = Math.min(A.q1 - A.q0, A.p1 - A.p0), b1 = blur(al, 1), b2 = blur(al, Math.max(2, Math.min(6, Math.round(thick * 0.12))));
  const gx = (X, Y, a) => a[Y * w + Math.min(w - 1, X + 1)] - a[Y * w + Math.max(0, X - 1)], gy = (X, Y, a) => a[Math.min(h - 1, Y + 1) * w + X] - a[Math.max(0, Y - 1) * w + X];
  const lx = -0.6, ly = -0.8, cr = Math.cos(rot), sr = Math.sin(rot), px_ = cr * lx + sr * ly, py_ = -sr * lx + cr * ly;   // the light, in the piece's own frame
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, o = i * 4;
    if (px[o + 3] < 8) continue;
    let r = px[o] / 255, g = px[o + 1] / 255, b = px[o + 2] / 255;
    const code = codes ? codes[i] : 0, mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, C = mx - mn, sat = C / Math.max(1e-3, 1 - Math.abs(2 * l - 1));
    let cap = code === 4 ? 0.7 : code === 1 ? 0.1 : Math.min(0.45, sat * 0.6);   // the finishes' candy colours come down to earth
    if (code !== 4 && l > 0.6) cap = Math.min(cap, 0.45 - (l - 0.6) * 0.9);
    if (sat > cap) { const k = Math.max(0, cap) / sat; r = l + (r - l) * k; g = l + (g - l) * k; b = l + (b - l) * k; }
    const L = r * 0.299 + g * 0.587 + b * 0.114;
    if (L < 0.22) { const t = Math.min(1, (0.22 - L) / 0.1); r += (UMBER[0] / 255 - r) * t; g += (UMBER[1] / 255 - g) * t; b += (UMBER[2] / 255 - b) * t; }
    const sh = Math.max(-0.6, Math.min(0.6, -(gx(x, y, b1) * px_ + gy(x, y, b1) * py_) * 1.0 - (gx(x, y, b2) * px_ + gy(x, y, b2) * py_) * 1.7));
    if (sh > 0) { r += (1 - r) * sh * 0.7; g += (0.97 - g) * sh * 0.7; b += (0.9 - b) * sh * 0.7; } else { r *= 1 + sh * 0.85; g *= 1 + sh * 0.85; b *= 1 + sh * 0.8; }
    px[o] = r * 255; px[o + 1] = g * 255; px[o + 2] = b * 255;
  }
  if (grainIt) grain(px, w, h);
  const c = makeCanvas(w, h); c.getContext('2d').putImageData(id, 0, 0);
  if (matCache.size >= 16) matCache.delete(matCache.keys().next().value);
  matCache.set(mk, (M = { c, sil: A.sil, tints: A.tints }));
  return M;
}
/**
 * A small piece enlarged f times for a card: colour by a Mitchell cubic (premultiplied, so the outline doesn't fringe),
 * a hard silhouette as a clean edge (its bilinear alpha steepened to ~1 px) rather than stair steps, then a light unsharp
 * mask (0.6 at 1 px). The canvas's own smoothing turns a 56 px buckler at 4x into a blur.
 */
function enlarge(src, f, grainIt = false) {
  const sw = src.width, sh = src.height, dw = Math.max(1, Math.round(sw * f)), dh = Math.max(1, Math.round(sh * f));
  const sp = src.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, sw, sh).data, a = new Float32Array(sw * sh * 4);
  for (let i = 0; i < sw * sh * 4; i += 4) { const k = sp[i + 3] / 255; a[i] = sp[i] * k; a[i + 1] = sp[i + 1] * k; a[i + 2] = sp[i + 2] * k; a[i + 3] = sp[i + 3]; }
  const taps = (n, m) => { // four source indices and weights for each of m outputs along a line of n
    const I = new Int32Array(m * 4), Wt = new Float32Array(m * 4);
    for (let o = 0; o < m; o++) {
      const c = (o + 0.5) * n / m - 0.5, b = Math.floor(c);
      let sum = 0;
      for (let k = 0; k < 4; k++) { const x = Math.abs(c - (b - 1 + k)), wt = x < 1 ? (7 * x * x * x - 12 * x * x + 16 / 3) / 6 : x < 2 ? (-7 / 3 * x * x * x + 12 * x * x - 20 * x + 32 / 3) / 6 : 0; I[o * 4 + k] = Math.min(n - 1, Math.max(0, b - 1 + k)); Wt[o * 4 + k] = wt; sum += wt; }
      for (let k = 0; k < 4; k++) Wt[o * 4 + k] /= sum;
    }
    return [I, Wt];
  };
  const [IX, WX] = taps(sw, dw), [IY, WY] = taps(sh, dh), t = new Float32Array(dw * sh * 4), P = new Float32Array(dw * dh * 4);
  for (let y = 0; y < sh; y++) for (let x = 0; x < dw; x++) for (let k = 0; k < 4; k++) { const s = (y * sw + IX[x * 4 + k]) * 4, wt = WX[x * 4 + k], o = (y * dw + x) * 4; t[o] += a[s] * wt; t[o + 1] += a[s + 1] * wt; t[o + 2] += a[s + 2] * wt; t[o + 3] += a[s + 3] * wt; }
  for (let y = 0; y < dh; y++) for (let k = 0; k < 4; k++) { const sr = IY[y * 4 + k] * dw * 4, wt = WY[y * 4 + k], orow = y * dw * 4; for (let x = 0; x < dw * 4; x++) P[orow + x] += t[sr + x] * wt; }
  const B = new Float32Array(P.length), out = new ImageData(dw, dh), d = out.data, row = dw * 4, sa = (X, Y) => sp[(Math.min(sh - 1, Math.max(0, Y)) * sw + Math.min(sw - 1, Math.max(0, X))) * 4 + 3];
  for (let y = 0; y < dh; y++) for (let x = 0; x < dw; x++) { const o = (y * dw + x) * 4, l = x ? o - 4 : o, r = x < dw - 1 ? o + 4 : o; for (let c = 0; c < 4; c++) B[o + c] = (P[l + c] + 2 * P[o + c] + P[r + c]) * 0.25; }
  for (let y = 0; y < dh; y++) for (let x = 0; x < dw; x++) {
    const o = (y * dw + x) * 4, u = y ? o - row : o, v = y < dh - 1 ? o + row : o, q = [0, 0, 0, 0];
    for (let c = 0; c < 4; c++) q[c] = P[o + c] + 0.6 * (P[o + c] - (B[u + c] + 2 * B[o + c] + B[v + c]) * 0.25);
    const fx = (x + 0.5) / f - 0.5, fy = (y + 0.5) / f - 0.5, X0 = Math.floor(fx), Y0 = Math.floor(fy), tx = fx - X0, ty = fy - Y0;
    const a00 = sa(X0, Y0), a10 = sa(X0 + 1, Y0), a01 = sa(X0, Y0 + 1), a11 = sa(X0 + 1, Y0 + 1), lo = Math.min(a00, a10, a01, a11), hi = Math.max(a00, a10, a01, a11);
    let al = Math.min(255, q[3]);
    if (hi - lo > 200) { const ab = (a00 * (1 - tx) + a10 * tx) * (1 - ty) + (a01 * (1 - tx) + a11 * tx) * ty; al = Math.min(255, Math.max(0, (ab - 127.5) * f / 1.25 + 127.5)); }
    if (al < 1) continue;
    if (q[3] > 48) { const k = 255 / q[3]; d[o] = q[0] * k; d[o + 1] = q[1] * k; d[o + 2] = q[2] * k; } else { // the rim of the new edge: the solid neighbours' colour (a clear pixel's black would bead the outline)
      let r = 0, g = 0, b = 0, ws = 0;
      for (const [X, Y, wt] of [[X0, Y0, (1 - tx) * (1 - ty)], [X0 + 1, Y0, tx * (1 - ty)], [X0, Y0 + 1, (1 - tx) * ty], [X0 + 1, Y0 + 1, tx * ty]]) { const n = (Math.min(sh - 1, Math.max(0, Y)) * sw + Math.min(sw - 1, Math.max(0, X))) * 4, wa = (wt + 0.02) * sp[n + 3]; r += sp[n] * wa; g += sp[n + 1] * wa; b += sp[n + 2] * wa; ws += wa; }
      if (ws > 0) { d[o] = r / ws; d[o + 1] = g / ws; d[o + 2] = b / ws; }
    }
    d[o + 3] = al;
  }
  // the ink line: magnified, a 1 px outline wobbles along the old pixel steps; where the art has one, lay it again as an
  // even band inside the new edge (chamfer distance to the outside), in the darkest colour of the pixels under it
  const N = dw * dh, dist = new Float32Array(N), r = f * 1.1;
  for (let i = 0; i < N; i++) dist[i] = d[i * 4 + 3] >= 128 ? 1e6 : 0;
  for (let y = 0; y < dh; y++) for (let x = 0; x < dw; x++) { const i = y * dw + x; if (!dist[i]) continue; let m = dist[i]; if (x) m = Math.min(m, dist[i - 1] + 1); if (y) { m = Math.min(m, dist[i - dw] + 1); if (x) m = Math.min(m, dist[i - dw - 1] + 1.414); if (x < dw - 1) m = Math.min(m, dist[i - dw + 1] + 1.414); } dist[i] = m; }
  for (let y = dh - 1; y >= 0; y--) for (let x = dw - 1; x >= 0; x--) { const i = y * dw + x; if (!dist[i]) continue; let m = dist[i]; if (x < dw - 1) m = Math.min(m, dist[i + 1] + 1); if (y < dh - 1) { m = Math.min(m, dist[i + dw] + 1); if (x < dw - 1) m = Math.min(m, dist[i + dw + 1] + 1.414); if (x) m = Math.min(m, dist[i + dw - 1] + 1.414); } dist[i] = m; }
  for (let y = 0; y < dh; y++) for (let x = 0; x < dw; x++) {
    const i = y * dw + x, t = Math.min(1, r + 0.5 - dist[i]);
    if (!dist[i] || t <= 0) continue;
    const X0 = Math.floor((x + 0.5) / f - 0.5), Y0 = Math.floor((y + 0.5) / f - 0.5);
    let best = -1, bl = 0.3;
    for (const [X, Y] of [[X0, Y0], [X0 + 1, Y0], [X0, Y0 + 1], [X0 + 1, Y0 + 1]]) { if (X < 0 || Y < 0 || X >= sw || Y >= sh) continue; const n = (Y * sw + X) * 4; if (sp[n + 3] < 128) continue; const L = (sp[n] * 0.299 + sp[n + 1] * 0.587 + sp[n + 2] * 0.114) / 255; if (L < bl) { bl = L; best = n; } }
    if (best < 0) continue;
    const o = i * 4;
    for (let c = 0; c < 3; c++) d[o + c] += (sp[best + c] - d[o + c]) * t;
  }
  if (grainIt) grain(d, dw, dh);
  const c = makeCanvas(dw, dh); c.getContext('2d').putImageData(out, 0, 0);
  const sil = makeCanvas(dw, dh), sx = sil.getContext('2d');
  sx.drawImage(c, 0, 0); sx.globalCompositeOperation = 'source-in'; sx.fillStyle = '#fff'; sx.fillRect(0, 0, dw, dh);
  return { c, sil, tints: {} };
}
/** A held piece for its card: the 4x art with its grip closed and lifted, its silhouette (sil, white) and metal (shine,
 * white, brighter where lit), its principal line (u, toward the head), extents along (p) and across (q) it from the
 * centroid m, and its box. Null until the painted art is in. */
const heldArtCache = new Map(), bigCache = new Map();   // bigCache: the few pieces enlarged for the faces being drawn
function heldArt(card) {
  const b = heldCanvasHD(card.set, card.design, card.finish, card.el);
  if (!b) return null;
  const key = `${card.set}|${card.design}|${card.finish}|${card.el}`, hit = heldArtCache.get(key);
  if (hit && hit.src === b.img && (hit.mask || !maskImgs.get(heldMaskPath(card.set, card.design)))) return hit;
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
  const mi = maskImgs.get(heldMaskPath(card.set, card.design)), mr = heldIdx?.sets[card.set]?.[card.design];
  let codes = null;   // the region code of each pixel, when the mask is in
  if (mi && mr) {
    const m = makeCanvas(w, h).getContext('2d', { willReadFrequently: true });
    m.drawImage(mi, mr[0], mr[1], mr[2], mr[3], P, P, mr[2], mr[3]);
    const md = m.getImageData(0, 0, w, h).data; codes = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) codes[i] = md[i * 4 + 3] ? Math.round(md[i * 4] / 40) : 0;
  }
  const tip = d?.pts?.tip, tl = tip ? Math.hypot(tip[0], tip[1]) : 0;
  if (d?.off) { // the fist, in this canvas: the HD sprite lies (ox, oy) art px from the pixel sprite, whose corner is `off` from the fist
    const fx = (-d.off[0] - b.ox) * HDK + P, fy = (-d.off[1] - b.oy) * HDK + P;
    if (card.set === 'tomes') bookify(px, w, h, codes, fy);
    else {
      const br = bridgeGrip(px, w, h, fx, fy, tl > 2 ? tip[0] / tl : ux, tl > 2 ? tip[1] / tl : uy);
      if (dropCrumbs(px, w, h) || br) [ux, uy] = axis();
    }
  }
  liftHeld(px, w * h); x.putImageData(id, 0, 0);
  const sil = makeCanvas(w, h), sx = sil.getContext('2d');
  sx.drawImage(c, 0, 0); sx.globalCompositeOperation = 'source-in'; sx.fillStyle = '#fff'; sx.fillRect(0, 0, w, h);
  let shine = null;
  if (codes) {
    const sc = makeCanvas(w, h), s2 = sc.getContext('2d'), md = s2.createImageData(w, h), m = md.data;
    let any = false;
    for (let i = 0; i < w * h; i++) {
      const o = i * 4;
      if ((codes[i] === 1 || codes[i] === 2) && px[o + 3] > 40) { const L = (px[o] * 0.299 + px[o + 1] * 0.587 + px[o + 2] * 0.114) / 255; m[o] = m[o + 1] = m[o + 2] = 255; m[o + 3] = Math.min(255, px[o + 3] * (0.3 + L)); any = true; }
    }
    if (any) { s2.putImageData(md, 0, 0); shine = sc; }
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
  const A = { key, c, sil, shine, codes, mask: !!mi, tints: {}, src: b.img, ux, uy, mx, my, p0, p1, q0, q1, bx0, by0, bx1: bx1 + 1, by1: by1 + 1 };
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
    if (wantHD && img && (!img.hdArt || img.stopgap)) loadHeroHD(look).catch(() => {});
    if (img) {
      const s = 1.6 * (H * 0.86) / (img.feet - img.headTop * 0.75), w = img.width * s, top = img.headTop - img.height * 0.045, x0 = X + W / 2 - w / 2, y0 = Y + H * 0.04 - top * s;
      // one instant of the weapon's enchant and the relic's jewel (art/heldfx.js): its back half behind the hero
      const ak = img.width / FRAME_W * s, map = (ax, ay) => [x0 + ax * ak, y0 + ay * ak], fxt = 1.37 + (hashStr(card.id) % 100) / 37;
      const fxo = { size: 1.25, gemSize: 10, seed: hashStr(card.id) % 97, dpr: ctx.getTransform().a, phase: 0.12 };   // the jewel out at the side, never over the chest or face
      if (img.pieces && look.gem) drawHeroFx(ctx, img, look, fxt, map, ak, 'back', fxo);
      ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(img, x0, y0, w, img.height * s);
      if (img.pieces) drawHeroFx(ctx, img, look, fxt, map, ak, 'front', fxo);
    }
  } else if (card.type === 'weapon' || card.type === 'offhand') {
    const rc = RARITIES[card.rarity]?.color || accent;
    ctx.globalCompositeOperation = 'lighter';   // a backlight in the rarity's colour, the element's glow at its heart
    for (const [col, a, rr] of [[rc, 0.5, 0.52], [ELEMENT_COL[card.el] || accent, 0.3, 0.3]]) { const eg = ctx.createRadialGradient(X + W / 2, Y + H / 2, 4, X + W / 2, Y + H / 2, Math.max(W, H) * rr); eg.addColorStop(0, rgba(col, a)); eg.addColorStop(1, rgba(col, 0)); ctx.fillStyle = eg; ctx.fillRect(X, Y, W, H); }
    ctx.globalCompositeOperation = 'source-over';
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
      const T = ctx.getTransform(), cs = T.a, place = (c2) => { c2.translate(X + W / 2, Y + H * 0.5); c2.rotate(rot); c2.scale(k, k); };
      // enlarged to the canvas's own pixels with a sharp kernel (and sharpened) instead of smeared up by drawImage
      const f = k * cs, big = f > 1.15, fk = big ? Math.round(f * 50) / 50 : 1;
      const M = material(A, rot, !big);
      let S = M;
      if (big) { const bk = `${A.key}|${A.mask}|${rot.toFixed(2)}@${fk}`; S = bigCache.get(bk); if (!S) { if (bigCache.size >= 6) bigCache.delete(bigCache.keys().next().value); bigCache.set(bk, (S = enlarge(M.c, fk, true))); } }
      const rim = (S.tints[rc] ??= (() => { const t = makeCanvas(S.sil.width, S.sil.height), x = t.getContext('2d'); x.drawImage(S.sil, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = mixHex(rc, '#ffffff', 0.6); x.fillRect(0, 0, t.width, t.height); return t; })());
      ctx.save(); place(ctx); ctx.scale(1 / fk, 1 / fk);
      const ax = -cx * fk, ay = -cy * fk, ro = 2.2 / k * fk;
      ctx.shadowColor = rgba(rc, 0.95); ctx.shadowBlur = 28 * cs; ctx.drawImage(S.sil, ax, ay);   // shadows are in canvas px: a glow hugging the shape
      ctx.shadowBlur = 9 * cs; ctx.drawImage(S.sil, ax, ay);
      ctx.shadowColor = 'rgba(0,0,0,0)'; ctx.shadowBlur = 0;
      for (let i = 0; i < 8; i++) ctx.drawImage(rim, ax + Math.cos(i * Math.PI / 4) * ro, ay + Math.sin(i * Math.PI / 4) * ro);   // a thin light rim
      ctx.drawImage(S.c, ax, ay); ctx.restore();
      if (A.shine) { // metal catches the light: a streak across it (laid out in canvas px, so it falls the same on every piece)
        const ox = Math.floor(T.a * X + T.e), oy = Math.floor(T.d * Y + T.f), tw = Math.ceil(T.a * W), th = Math.ceil(T.d * H), tc = makeCanvas(tw, th), tx = tc.getContext('2d');
        tx.setTransform(T.a, T.b, T.c, T.d, T.e - ox, T.f - oy); place(tx); tx.imageSmoothingEnabled = true; tx.drawImage(A.shine, -cx, -cy);
        tx.setTransform(1, 0, 0, 1, 0, 0); tx.globalCompositeOperation = 'source-in';
        const sg = tx.createLinearGradient(0, 0, tw, tw * 0.45);
        for (const [s0, a] of [[0, 0.12], [0.45, 0.12], [0.49, 0.5], [0.51, 0.12], [0.58, 0.12], [0.645, 0.9], [0.7, 0.12], [1, 0.12]]) sg.addColorStop(s0, `rgba(255,250,236,${a})`);
        tx.fillStyle = sg; tx.fillRect(0, 0, tw, th);
        ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(tc, ox, oy); ctx.restore();
      }
    } else {
      const s = heldCanvas(card.set, card.design, card.finish, card.el, 'icon');
      if (s) { const k = Math.floor(Math.min(W * 0.75 / s.width, H * 0.78 / s.height)); ctx.drawImage(s, X + W / 2 - s.width * k / 2, Y + H * 0.48 - s.height * k / 2, s.width * k, s.height * k); }
    }
  } else if (card.type === 'armor' || card.type === 'helm') {
    const fit = card.type === 'armor' ? [W * 0.86, H * 0.92] : [W * 0.8, H * 0.8];   // the armor whole, the helm cropped to itself
    const cs = ctx.getTransform().a, src = gearIconCanvas(card.type === 'armor' ? 'armor' : 'helm', card.cls, card.type === 'armor' ? card.armor : card.helm, card.finish, Math.round(fit[0] * cs), Math.round(fit[1] * cs));   // at the canvas's own pixels
    if (src) { const sw = src.width / cs, sh = src.height / cs; ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(src, X + W / 2 - sw / 2, Y + H * 0.5 - sh / 2, sw, sh); }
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
let cachePx = 0;   // the faces' pixels held: the 3D faces are drawn up to 2x
let wantHD = true;   // a face big enough for the painted art (thumbnails keep the pixel art: cheaper to recolour)
/**
 * A card face. entry: the save's copy ({ lvl, stars, refine, foil }) or null for the plain card. scale 1 = 630x880.
 * stats: optional { atk, range, cost } for heroes (the unit's numbers with gear), else the card's base.
 */
export function renderCard(card, entry = null, scale = 0.5, stats = null) {
  const key = `${card.id}|${scale}|${entry ? [entry.lvl, entry.stars, entry.refine, entry.foil].join(',') : '-'}|${stats ? Math.round(stats.atk) + ',' + stats.range.toFixed(1) : ''}|${entry?.look ? Object.values(entry.look).join(',') : ''}|${hdIn(card, entry) ? 'p' : ''}${fontsIn ? 'f' : ''}${entry?.look?.gem && gemArtReady() ? 'g' : ''}`;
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
  const nameMax = CARD_W - 120 - (cost || card.cls ? 60 : 0);   // clear of the cost orb or the class pip
  fitText(ctx, card.name, nameMax, 34, '700 $px Cinzel, serif', 26);   // down to 75%, and only then an ellipsis
  let name = card.name;
  if (ctx.measureText(name).width > nameMax) { while (name.length > 1 && ctx.measureText(name + '…').width > nameMax) name = name.slice(0, -1).trimEnd(); name += '…'; }
  ctx.fillStyle = '#000'; ctx.fillText(name, 62, 73); ctx.fillStyle = F.ink === '#e8e0f0' ? '#f4eefa' : '#120c06'; ctx.fillText(name, 60, 71);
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
  fitText(ctx, typeLine, CARD_W - 124, 25, '700 $px Cinzel, serif');
  ctx.fillStyle = F.ink === '#e8e0f0' ? '#f4eefa' : '#120c06'; ctx.fillText(typeLine, 60, TY - 32);
  // the rarity, by name: a plate bolted over the art's lower right corner, just clear of the type line's letters
  rarityPlate(ctx, AX + AW - 6, TY - 74, card.rarity, 33);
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
  while (cache.size && (cache.size > 220 || cachePx > 2.4e7)) { const [k0, v0] = cache.entries().next().value; cachePx -= v0.width * v0.height; cache.delete(k0); }
  cache.set(key, c); cachePx += c.width * c.height;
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
