// Heroes in Velscour's Grim Nocturne gear, composed for Defense: an armor frame (assets/sprites/gear/<cls>/), an
// enclosed helmet (gear/helmets/, or gear/helmets_martial/ for the Monk, Rogue and Ninja), palette finishes (the art
// index's palettes) and the held weapon and off-hand (assets/sprites/held/) laid in the armor's fists. The recolour is
// the main game's (src/core/gearart.js recolorPx, src/gfx/heldart.js recolor), ported so this page imports none of
// its modules.
// High resolution: at hd 4 a hero is drawn from VELSCOUR's painted 512x768 frames (gear/<cls>/hd/NN.webp), the helmet
// atlases' smooth twins (atlas_hd.webp) and the held gear's 4x renderings (held/hd/<set>_<rarity>.webp + region mask),
// once loadHeroHD(look) has fetched them; until then (and at hd 2-3) the pixel art, enlarged.
import { clamp, hexToRgb, makeCanvas } from '../core/util.js';
import { ART, loadImage, loadAssetJSON, pixelsOf } from '../core/assets.js';

export const FRAME_W = 128, FRAME_H = 192, HDK = 4;
const gear = {};          // cls -> { meta, armor: bytes, aw, mask: bytes }
const helmSet = {};       // dir -> { meta, img, placements } once loaded
const helmP = {};         // dir -> its load
let heldIndex = null;
const heldSets = {};      // set -> { meta, img }

export const ELEMENT_COL = { phys: '#e8e0d0', fire: '#ff7a2a', cold: '#7ad8ff', light: '#ffe86a', poison: '#8ae04a', arcane: '#c87aff',
  holy: '#ffe9a0', shadow: '#9a5aff', blood: '#ff3040', acid: '#4ab8ff' };

/** The helmet set a class wears: the martial classes have their own atlas. */
export const helmDir = (cls) => (ART.martial?.includes(cls) ? 'helmets_martial' : 'helmets');
/** The helmet designs a class can wear: [id, rarity, set, skip, titles] (the Wizard has no Collection 06 helms). */
export const helmList = (cls) => (helmDir(cls) === 'helmets_martial' ? ART.helmsMartial : ART.helms).filter((h) => !(h[3] || []).includes(cls));

function loadHelmSet(dir) {
  return (helmP[dir] ??= Promise.all([loadAssetJSON(`assets/sprites/gear/${dir}/index.json`), loadImage(`assets/sprites/gear/${dir}/atlas.webp`),
    loadAssetJSON(`assets/sprites/gear/${dir}/placements.json`).catch(() => ({}))]).then(([meta, img, placements]) => (helmSet[dir] = { meta, img, placements })));
}

export async function loadHeroArt(cls) {
  const jobs = [loadHelmSet(helmDir(cls))];
  if (!gear[cls]) jobs.push((async () => {
    const [meta, armor, mask] = await Promise.all([loadAssetJSON(`assets/sprites/gear/${cls}/gear.json`),
      loadImage(`assets/sprites/gear/${cls}/armor.webp`), loadImage(`assets/sprites/gear/${cls}/armor_mask.png`)]);
    const md = pixelsOf(mask), m = new Uint8Array(md.length / 4);
    for (let i = 0; i < m.length; i++) m[i] = md[i * 4] > 127 ? 1 : 0;
    gear[cls] = { meta, armor: pixelsOf(armor), aw: armor.width, mask: m };
  })());
  jobs.push((async () => {
    if (!heldIndex) heldIndex = await loadAssetJSON('assets/sprites/held/index.json');
    const c = ART.classes[cls];
    await Promise.all([c.weapon, c.offhand].filter(Boolean).map(loadHeldSet));
  })());
  await Promise.all(jobs);
}
export async function loadHeldSet(set) {
  if (heldSets[set]) return heldSets[set];
  const [meta, img] = await Promise.all([loadAssetJSON(`assets/sprites/held/${set}.json`), loadImage(`assets/sprites/held/${set}.webp`)]);
  return (heldSets[set] = { meta, img, px: null });
}
export const heroArtReady = (cls) => !!(gear[cls] && helmSet[helmDir(cls)] && heldIndex);
export const heldDesigns = (set) => heldSets[set]?.meta.designs || null;
export const gearMeta = (cls) => gear[cls]?.meta || null;
export const helmDesigns = (cls = 'paladin') => helmSet[helmDir(cls)]?.meta.designs || [];

// ------------------------------------------------------------------ the high-resolution art
const hdImgs = new Map();   // path -> { img, p, failed }
function hdImage(path) {
  let e = hdImgs.get(path);
  if (!e) {
    e = { img: null, failed: false };
    e.p = loadImage(path).then((i) => (e.img = i)).catch(() => { e.failed = true; });
    hdImgs.set(path, e);
  }
  return e;
}
const hdArmorPath = (cls, id) => `assets/sprites/gear/${cls}/hd/${String(id).padStart(2, '0')}.webp`;
const hdHelmPath = (cls) => `assets/sprites/gear/${helmDir(cls)}/atlas_hd.webp`;
let heldHD = null, heldHDP = null;
const heldHDPaths = (set, i) => {
  const r = ART.held[set]?.designs[i]?.[1];
  return r == null || !heldHD?.sets[set]?.[i] ? null : [`assets/sprites/held/hd/${set}_${r}.webp`, `assets/sprites/held/hd/${set}_${r}.png`];
};
/** Fetch everything a look needs at hd 4 (the pixel art first). Resolves when it has (or has failed: then pixels). */
export async function loadHeroHD(L) {
  await loadHeroArt(L.cls);
  heldHDP ??= loadAssetJSON('assets/sprites/held/hd/index.json').then((j) => (heldHD = j)).catch(() => (heldHD = { sets: {} }));
  await heldHDP;
  const meta = gear[L.cls].meta, jobs = [hdImage(hdArmorPath(L.cls, clamp(L.armor | 0, 1, meta.armor.n))).p];
  if (L.helm > 0) jobs.push(hdImage(hdHelmPath(L.cls)).p);
  const cl = ART.classes[L.cls];
  for (const [set, i] of [[cl.weapon, L.weapon], [cl.offhand, L.offhand]]) {
    const p = set && i >= 0 && heldHDPaths(set, i);
    if (p) jobs.push(...p.map((q) => hdImage(q).p));
  }
  await Promise.all(jobs);
}
/** Whether a look can be drawn at hd 4 from the painted art right now. */
export const heroHDReady = (L) => {
  if (!gear[L.cls] || !hdImgs.get(hdArmorPath(L.cls, clamp(L.armor | 0, 1, gear[L.cls].meta.armor.n)))?.img) return false;
  const cl = ART.classes[L.cls];   // the held pieces' paintings too, or a pixel weapon would stand in for them
  for (const [set, i] of [[cl.weapon, L.weapon], [cl.offhand, L.offhand]]) { const p = set && i >= 0 && heldHDPaths(set, i); if (p && !p.every((q) => hdImgs.get(q)?.img)) return false; }
  return true;
};

// ------------------------------------------------------------------ finishes
const lutCache = new Map();
function luts(pi) {
  let L = lutCache.get(pi);
  if (L) return L;
  L = {};
  for (const [m, stops] of Object.entries(ART.palettes[pi].ramps)) {
    const rgb = stops.map(hexToRgb), n = rgb.length - 1, t = new Float32Array(256 * 3);
    for (let i = 0; i < 256; i++) {
      const u = (i / 255) * n, j = Math.min(n - 1, Math.floor(u)), f = u - j;
      for (let c = 0; c < 3; c++) t[i * 3 + c] = (rgb[j][c] * (1 - f) + rgb[j + 1][c] * f) / 255;
    }
    L[m] = t;
  }
  lutCache.set(pi, L);
  return L;
}
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function recolorPx(d, i, L, k) {
  const r = d[i] / 255, g = d[i + 1] / 255, b = d[i + 2] / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), dd = mx - mn, s = mx > 0 ? dd / mx : 0;
  let h = 0;
  if (dd > 1e-6) h = mx === r ? (((g - b) / dd) % 6 + 6) % 6 * 60 : mx === g ? ((b - r) / dd + 2) * 60 : ((r - g) / dd + 4) * 60;
  const lum = r * 0.299 + g * 0.587 + b * 0.114, warm = h >= 12 && h <= 62 ? 1 : 0;
  let wT = ss(0.35, 0.55, s) * ss(0.42, 0.62, mx) * warm, wL = ss(0.25, 0.45, s) * (1 - ss(0.42, 0.62, mx)) * warm;
  const wN = (1 - ss(0.2, 0.42, s)) * (1 - wT) * (1 - wL), rest = Math.max(0, 1 - wT - wN - wL), bright = ss(0.42, 0.62, mx);
  const wC = rest * (1 - warm);
  wT += rest * warm * bright; wL += rest * warm * (1 - bright);
  const li = Math.round(clamp((lum - 0.02) * 1.2, 0, 1) * 255) * 3;
  let nr = 0, ng = 0, nb = 0;
  for (const [t, w] of [[L.metal, wN], [L.cloth, wC], [L.trim, wT], [L.leather, wL]]) {
    if (w <= 0) continue;
    nr += t[li] * w; ng += t[li + 1] * w; nb += t[li + 2] * w;
  }
  const f = (lum + 0.01) / (nr * 0.299 + ng * 0.587 + nb * 0.114 + 0.01);
  d[i] = (r * (1 - k) + Math.min(1, nr * f) * k) * 255;
  d[i + 1] = (g * (1 - k) + Math.min(1, ng * f) * k) * 255;
  d[i + 2] = (b * (1 - k) + Math.min(1, nb * f) * k) * 255;
}
const toCanvas = (px, w, h) => { const c = makeCanvas(w, h); c.getContext('2d').putImageData(new ImageData(px, w, h), 0, 0); return c; };
const cellPixels = (img, sx, sy, w, h) => { const x = makeCanvas(w, h).getContext('2d', { willReadFrequently: true }); x.drawImage(img, sx, sy, w, h, 0, 0, w, h); return x.getImageData(0, 0, w, h); };
const lru = (m, n, key, v) => { if (m.size >= n) m.delete(m.keys().next().value); m.set(key, v); return v; };

/** One armor frame (1-based id) recoloured by finish pi, as a 128x192 canvas. */
const armorCache = new Map();
export function armorCanvas(cls, id, pi) {
  const G = gear[cls];
  if (!G) return null;
  const key = cls + '|' + id + '|' + pi;
  let c = armorCache.get(key);
  if (c) return c;
  const { meta } = G, [fw, fh] = meta.frame;
  id = clamp(id | 0, 1, meta.armor.n);
  const sx = ((id - 1) % meta.cols) * fw, sy = Math.floor((id - 1) / meta.cols) * fh, out = new Uint8ClampedArray(fw * fh * 4);
  const pal = ART.palettes[pi] || ART.palettes[0], L = pal.k ? luts(pi) : null;
  for (let y = 0; y < fh; y++) for (let x = 0; x < fw; x++) {
    const si = (sy + y) * G.aw + sx + x, o = (y * fw + x) * 4;
    if (!G.armor[si * 4 + 3]) continue;
    out[o] = G.armor[si * 4]; out[o + 1] = G.armor[si * 4 + 1]; out[o + 2] = G.armor[si * 4 + 2]; out[o + 3] = 255;
    if (L && !G.mask[si]) recolorPx(out, o, L, pal.k);
  }
  return lru(armorCache, 96, key, toCanvas(out, fw, fh));
}
/** The painted 512x768 armor frame recoloured by finish pi (the skin mask is the pixel art's, smoothed up), or null. */
const hdArmorCache = new Map();
export function armorCanvasHD(cls, id, pi) {
  const G = gear[cls];
  if (!G) return null;
  id = clamp(id | 0, 1, G.meta.armor.n);
  const img = hdImgs.get(hdArmorPath(cls, id))?.img;
  if (!img) return null;
  const key = cls + '|' + id + '|' + pi;
  let c = hdArmorCache.get(key);
  if (c) return c;
  const [fw, fh] = G.meta.frame, w = fw * HDK, h = fh * HDK, pal = ART.palettes[pi] || ART.palettes[0];
  c = makeCanvas(w, h);
  const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(img, 0, 0, w, h);
  if (pal.k) {
    const im = x.getImageData(0, 0, w, h), d = im.data, L = luts(pi), ox = ((id - 1) % G.meta.cols) * fw, oy = Math.floor((id - 1) / G.meta.cols) * fh;
    const m = (u, v) => G.mask[(oy + clamp(v, 0, fh - 1)) * G.aw + ox + clamp(u, 0, fw - 1)];
    for (let y = 0; y < h; y++) {
      const v = (y + 0.5) / HDK - 0.5, v0 = Math.floor(v), fv = v - v0;
      for (let xx = 0; xx < w; xx++) {
        const o = (y * w + xx) * 4;
        if (!d[o + 3]) continue;
        const u = (xx + 0.5) / HDK - 0.5, u0 = Math.floor(u), fu = u - u0;
        const skin = (m(u0, v0) * (1 - fu) + m(u0 + 1, v0) * fu) * (1 - fv) + (m(u0, v0 + 1) * (1 - fu) + m(u0 + 1, v0 + 1) * fu) * fv;
        if (skin < 0.99) recolorPx(d, o, L, pal.k * (1 - skin));
      }
    }
    x.putImageData(im, 0, 0);
  }
  return lru(hdArmorCache, 40, key, c);
}

/** A helmet cell (160x160) for this class, recoloured, plus its opaque box (from the pixel art, so both sizes sit alike). */
const helmCache = new Map(), helmBoxes = new Map();
export function helmCanvas(cls, id, pi, hd = false) {
  const S = helmSet[helmDir(cls)];
  if (!S) return null;
  const img = hd ? hdImgs.get(hdHelmPath(cls))?.img : S.img;
  if (!img) return null;
  const key = cls + '|' + id + '|' + pi + (hd ? '|hd' : '');
  let r = helmCache.get(key);
  if (r) return r;
  const [cw, ch] = S.meta.frame, ci = S.meta.classes.indexOf(cls), col = ci < 0 ? Math.max(0, S.meta.classes.indexOf('barbarian')) : ci;
  const im = cellPixels(img, col * cw, (id - 1) * ch, cw, ch), d = im.data, pal = ART.palettes[pi] || ART.palettes[0], L = pal.k ? luts(pi) : null;
  let box = helmBoxes.get(cls + '|' + id);
  if (!box && !hd) {
    let x0 = cw, y0 = ch, x1 = 0, y1 = 0;
    for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) if (d[(y * cw + x) * 4 + 3] > 24) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x + 1); y1 = Math.max(y1, y + 1); }
    helmBoxes.set(cls + '|' + id, (box = x1 > x0 ? [x0, y0, x1, y1] : [0, 0, cw, ch]));
  }
  if (!box) box = helmCanvas(cls, id, 0)?.box || [0, 0, cw, ch];
  if (L) for (let o = 0; o < d.length; o += 4) if (d[o + 3]) recolorPx(d, o, L, pal.k);
  const c = makeCanvas(cw, ch);
  c.getContext('2d').putImageData(im, 0, 0);
  return lru(helmCache, 64, key, (r = { img: c, box }));
}

// ------------------------------------------------------------------ held gear
const MAT = { 1: 'metal', 2: 'trim', 3: 'leather' };
/** Recolour held-gear pixels by their region mask (grey = code * 40): metal/trim/leather by finish, code 4 glows in el. */
function recolorHeld(px, mask, n, pi, el, elDefault) {
  const ec = hexToRgb(ELEMENT_COL[el || elDefault] || '#ffffff'), pal = ART.palettes[pi], L = pi && pal?.k ? luts(pi) : null, k = pi ? pal.k : 0;
  for (let i = 0; i < n; i++) {
    const o = i * 4;
    if (!px[o + 3] || !mask[o + 3]) continue;
    const code = Math.round(mask[o] / 40), r = px[o] / 255, g = px[o + 1] / 255, b = px[o + 2] / 255, lum = r * 0.299 + g * 0.587 + b * 0.114;
    if (code === 4) {
      const s = Math.min(1.35, lum * 1.7), wh = Math.max(0, lum - 0.72) * 2.4;
      px[o] = Math.min(255, ec[0] * s * (1 - wh) + 255 * wh); px[o + 1] = Math.min(255, ec[1] * s * (1 - wh) + 255 * wh); px[o + 2] = Math.min(255, ec[2] * s * (1 - wh) + 255 * wh);
    } else if (L && MAT[code]) {
      const t = L[MAT[code]] || L.metal, li = Math.round(lum * 255) * 3, nr = t[li], ng = t[li + 1], nb = t[li + 2];
      const f = (lum + 0.01) / (nr * 0.299 + ng * 0.587 + nb * 0.114 + 0.01);
      px[o] = (r * (1 - k) + Math.min(1, nr * f) * k) * 255; px[o + 1] = (g * (1 - k) + Math.min(1, ng * f) * k) * 255; px[o + 2] = (b * (1 - k) + Math.min(1, nb * f) * k) * 255;
    }
  }
}
const heldCache = new Map();
/** A held piece's sprite ('held') or icon ('icon') cell, recoloured by finish pi and glowing in element el. */
export function heldCanvas(set, i, pi, el, kind = 'held') {
  const S = heldSets[set], d = S?.meta.designs[i];
  if (!d) return null;
  const key = `${set}|${i}|${pi}|${el}|${kind}`;
  let c = heldCache.get(key);
  if (c) return c;
  const [x, y, w, h] = kind === 'held' ? d.held : d.icon, mr = kind === 'held' ? d.mask : d.iconMask;
  const im = cellPixels(S.img, x, y, w, h), mask = cellPixels(S.img, mr[0], mr[1], w, h).data;
  recolorHeld(im.data, mask, w * h, pi, el, d.element);
  c = makeCanvas(w, h); c.getContext('2d').putImageData(im, 0, 0);
  return lru(heldCache, 256, key, c);
}
// The baked three.js pieces are cel-flat and loud beside the painted heroes: grade them into the painting. Colours lose a
// third of their saturation and the silhouette is shaped as if forged: a fine bevel round the edge and a broad swell across
// wide faces (the slopes of the alpha blurred small and large, lit from the upper left), a glint where the bevel faces the
// light, a key light across the piece, grain to break the flat fills, and a dark painted contour. Glowing crystal (mask
// code 4) keeps its hue but burns lower, brighter at its rim than its core.
const blurA = (A, w, h, R) => {   // a box blur by running sums, rows then columns
  const T = new Float32Array(w * h), O = new Float32Array(w * h), k = 1 / (2 * R + 1);
  for (let y = 0; y < h; y++) { let s = 0; const o = y * w; for (let x = -R; x < w + R; x++) { if (x + R < w && x + R >= 0) s += A[o + x + R]; if (x >= 0) T[o + x] = s * k; if (x - R >= 0) s -= A[o + x - R]; } }
  for (let x = 0; x < w; x++) { let s = 0; for (let y = -R; y < h + R; y++) { if (y + R < h && y + R >= 0) s += T[(y + R) * w + x]; if (y >= 0) O[y * w + x] = s * k; if (y - R >= 0) s -= T[(y - R) * w + x]; } }
  return O;
};
// In the plain finish (pi 0) metal is steel and leather/wood brown, whatever the bake's tint; a bow that is mostly
// crystal becomes wood with the glow left on its rim (an enchanted bow, not a neon tube).
const WOOD0 = [59, 38, 20], WOOD1 = [167, 123, 79];
function paintMatch(d, w, h, mask, set = '', pi = 0) {
  const n = w * h, A = new Float32Array(n);
  let on = 0, lit4 = 0;
  for (let i = 0; i < n; i++) { A[i] = d[i * 4 + 3] / 255; if (d[i * 4 + 3]) { on++; if (mask[i * 4 + 3] && Math.round(mask[i * 4] / 40) === 4) lit4++; } }
  const woody = /bows/.test(set) && lit4 > on * 0.3;
  const F = blurA(A, w, h, 3), W = blurA(A, w, h, Math.max(6, Math.round(Math.min(w, h) / 14)));
  const at = (M, x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : M[y * w + x]);
  const slope = (M, x, y, s) => Math.max(-1, Math.min(1, ((at(M, x - 1, y) - at(M, x + 1, y)) * -0.6 + (at(M, x, y - 1) - at(M, x, y + 1)) * -0.8) * s));
  const a = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : d[(y * w + x) * 4 + 3]);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) {
    if (!d[i + 3]) continue;
    const code = mask[i + 3] ? Math.round(mask[i] / 40) : 0, edge = a(x - 2, y) && a(x + 2, y) && a(x, y - 2) && a(x, y + 2) ? 1 : 0.62;
    if (woody && code === 4 && edge === 1) {   // the bow's limb: wood graded by the bake's light
      const t = Math.min(1, (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) / 255 * 0.72 + 0.04);
      for (let c = 0; c < 3; c++) d[i + c] = WOOD0[c] + (WOOD1[c] - WOOD0[c]) * t;
    } else if (!pi && code === 3) {
      const t = (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) / 255;
      for (let c = 0; c < 3; c++) d[i + c] = d[i + c] * 0.45 + (WOOD0[c] + (WOOD1[c] - WOOD0[c]) * t) * 0.55;
    }
    const glow = code === 4 && !(woody && edge === 1), r = d[i], g = d[i + 1], b = d[i + 2], l = r * 0.3 + g * 0.59 + b * 0.11;
    const k = glow ? 0.08 : !pi && code === 1 ? 0.88 : 0.44, lit = 1.1 - 0.34 * ((x / w) * 0.45 + (y / h) * 0.55);
    const fine = slope(F, x, y, 2.4), broad = slope(W, x, y, 9), core = W[y * w + x];
    const grain = 1 + ((((x * 73856093) ^ (y * 19349663)) >>> 0) % 997 / 997 - 0.5) * 0.08;
    const f = (glow ? 0.5 + (1 - core) * 0.45 + fine * 0.15 : lit * (1 + fine * 0.42 + broad * 0.3) * (1.04 - core * 0.1)) * edge * grain;
    const sp = glow ? 0 : (Math.max(0, fine - 0.3) * 130 + Math.max(0, broad - 0.55) * 60) * edge;   // the glint on the lit bevel
    d[i] = Math.min(255, (r + (l - r) * k) * f + sp); d[i + 1] = Math.min(255, (g + (l - g) * k) * f + sp); d[i + 2] = Math.min(255, (b + (l - b) * k) * f * 1.02 + sp);
    if (!glow) {   // no pastel lavender or mint: saturation at most 45% (and less the lighter it is)
      const mx = Math.max(d[i], d[i + 1], d[i + 2]), mn = Math.min(d[i], d[i + 1], d[i + 2]), sat = mx ? (mx - mn) / mx : 0, cap = 0.45 - mx / 255 * 0.15;
      if (sat > cap) { const ll = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11, t = 1 - cap / sat; for (let c = 0; c < 3; c++) d[i + c] += (ll - d[i + c]) * t; }
    }
  }
}
/** The same piece's 4x rendering, recoloured: { img, ox, oy } (where it lies from the pixel sprite's corner, art px), or null. */
const heldHDCache = new Map();
export function heldCanvasHD(set, i, pi, el) {
  const paths = heldHDPaths(set, i), art = paths && hdImgs.get(paths[0])?.img, mimg = paths && hdImgs.get(paths[1])?.img;
  if (!art || !mimg) return null;
  const key = `${set}|${i}|${pi}|${el}`;
  let b = heldHDCache.get(key);
  if (b) return b;
  const [x, y, w, h, ox, oy] = heldHD.sets[set][i], im = cellPixels(art, x, y, w, h), mask = cellPixels(mimg, x, y, w, h).data;
  recolorHeld(im.data, mask, w * h, pi, el, ART.held[set].designs[i][2]);
  paintMatch(im.data, w, h, mask, set, pi);
  const c = makeCanvas(w, h); c.getContext('2d').putImageData(im, 0, 0);
  return lru(heldHDCache, 48, key, (b = { img: c, ox, oy }));
}
/** Fetch a held piece's 4x rendering (a weapon or off-hand card). */
export async function loadHeldHD(set, i) {
  heldHDP ??= loadAssetJSON('assets/sprites/held/hd/index.json').then((j) => (heldHD = j)).catch(() => (heldHD = { sets: {} }));
  await Promise.all([heldHDP, loadHeldSet(set)]);
  const p = heldHDPaths(set, i);
  if (p) await Promise.all(p.map((q) => hdImage(q).p));
}

/**
 * A hero in a look: { cls, armor 1-n, armorFin, helm 0-n (0 bare), helmFin, weapon design 0-49 | -1, weaponFin,
 * offhand design | -1, offFin, element }. Returns a canvas FRAME_W*hd x FRAME_H*hd (feet at row meta.feet*hd);
 * at hd 4 it is the painted art once loadHeroHD(look) has run (c.hdArt marks it).
 */
const heroCache = new Map();
export const lookKey = (L) => [L.cls, L.armor, L.armorFin, L.helm, L.helmFin, L.weapon, L.weaponFin, L.offhand, L.offFin, L.element].join('|');
export function heroCanvas(L, hd = 2) {
  const G = gear[L.cls], H = helmSet[helmDir(L.cls)];
  if (!G || !H || !heldIndex) return null;
  const big = hd === HDK ? armorCanvasHD(L.cls, L.armor, L.armorFin) : null;
  const key = lookKey(L) + '@' + hd + (big ? 'p' : '');
  let c = heroCache.get(key);
  if (c) return c;
  const { meta } = G;
  c = makeCanvas(FRAME_W * hd, FRAME_H * hd);
  const x = c.getContext('2d');
  // the held pieces in the armor's fists (the main hand wins a hand both want); a piece held behind the body (the
  // Rogue's second dagger) goes under the hero
  const cl = ART.classes[L.cls], fists = heldIndex.fists[L.cls]?.[clamp(L.armor | 0, 1, meta.armor.n) - 1], pieces = [];
  for (const [set, i, fin, slot] of [[cl.offhand, L.offhand, L.offFin, 'offhand'], [cl.weapon, L.weapon, L.weaponFin, 'weapon']]) {
    if (!set || i < 0 || !heldSets[set] || !fists) continue;
    const S = heldSets[set], d = S.meta.designs[i], F = fists[S.meta.hand];
    if (!d || !F) continue;
    pieces.push({ set, i, fin, d, hand: S.meta.hand, fist: F, slot, x: F[0] + d.off[0], y: F[1] + d.off[1], shadow: S.meta.shadow, behind: !!S.meta.behind, behindN: +S.meta.behind || 0 });
  }
  if (pieces.length === 2 && pieces[0].hand === pieces[1].hand) pieces.shift();
  // a painted hero whose weapon's painting has not landed yet borrows the pixel piece (smoothed) and is not kept, so
  // the next call draws the painted one: a cached pixel sword on a painting would stay for good
  let stopgap = false;
  const sprite = (p) => {
    const b = big && heldCanvasHD(p.set, p.i, p.fin, L.element);
    if (big && !b) stopgap = true;
    return b ? { s: b.img, x0: p.x + b.ox, y0: p.y + b.oy, q: HDK } : { s: heldCanvas(p.set, p.i, p.fin, L.element, 'held'), x0: p.x, y0: p.y, q: 1 };
  };
  const put = (S, dx = 0, dy = 0, img = S.s) => { x.imageSmoothingEnabled = (S.q > 1 && S.q !== hd) || (!!big && S.q === 1); x.imageSmoothingQuality = 'high'; x.drawImage(img, (S.x0 + dx) * hd, (S.y0 + dy) * hd, img.width * hd / S.q, img.height * hd / S.q); };
  for (const p of pieces) if (p.behind) { const S = (p.S = sprite(p)); if (S.s) put(S); }
  if (big) x.drawImage(big, 0, 0);
  else { x.imageSmoothingEnabled = false; x.drawImage(armorCanvas(L.cls, L.armor, L.armorFin), 0, 0, FRAME_W * hd, FRAME_H * hd); }
  if (L.helm > 0) {
    const h = helmCanvas(L.cls, L.helm, L.helmFin, !!big) || helmCanvas(L.cls, L.helm, L.helmFin), f = H.meta.fit, [cw] = H.meta.frame;
    const pl = { x: f.xAnchor - cw * f.scaleX / 2, y: meta.headTop + f.baselineOffset - (f.sourceBaseline || 0) * f.scaleY, scaleX: f.scaleX, scaleY: f.scaleY, rotation: 0,
      ...H.placements?.classes?.[L.cls]?.[String(L.helm)] };
    const [hdx, hdy] = meta.armor.head?.[L.armor - 1] || [0, 0];
    const [x0, y0, x1, y1] = h.box, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    x.save();
    x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
    x.scale(hd, hd);
    x.translate(pl.x + cx * pl.scaleX + hdx, pl.y + cy * pl.scaleY + hdy);
    x.rotate((pl.rotation || 0) * Math.PI / 180);
    x.scale(pl.scaleX, pl.scaleY);
    x.drawImage(h.img, -cx, -cy);
    x.restore();
  }
  for (const p of pieces) {
    if (p.behind) continue;
    const S = (p.S = sprite(p));
    if (!S.s) continue;
    if (p.shadow) { // a contact shadow: the piece's silhouette, offset, darkening only the hero under it
      const t = makeCanvas(S.s.width, S.s.height), tx = t.getContext('2d');
      tx.drawImage(S.s, 0, 0); tx.globalCompositeOperation = 'source-in'; tx.fillStyle = '#0c0806'; tx.fillRect(0, 0, t.width, t.height);
      x.globalAlpha = p.shadow[2]; x.globalCompositeOperation = 'source-atop';
      put(S, p.shadow[0], p.shadow[1], t);
      x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
    }
    put(S);
  }
  c.feet = meta.feet * hd; c.headTop = meta.headTop * hd; c.hd = hd; c.hdArt = !!big;
  c.pts = pieces.map((p) => ({ set: p.set, x: p.x, y: p.y, pts: p.d.pts, rarity: p.d.rarity }));
  // the pieces' effect points in frame art px (fist-relative in the set's data), for the weapon and gem effects (heldfx.js)
  c.pieces = pieces.map((p) => {
    const f = p.fist, P = p.d.pts || {}, pt = (q) => q && [f[0] + q[0], f[1] + q[1], q[2]];
    const S = p.S?.s && p.S, art = S && { img: S.s, x: S.x0, y: S.y0, w: S.s.width / S.q, h: S.s.height / S.q };   // its picture, for the enchant's glow
    return { slot: p.slot, rarity: p.d.rarity | 0, element: p.d.element, behind: p.behind, behindN: p.behindN, art,
      pts: { head: pt(P.head) || [f[0], f[1], 4], tip: pt(P.tip), line: P.line && [pt(P.line[0]), pt(P.line[1])], orbit: pt(P.orbit), slots: (P.slots || []).map(pt) } };
  });
  if (stopgap) { c.stopgap = true; return c; }
  return lru(heroCache, big ? 40 : 64, key, c);
}

/** An armor piece cropped to its box, or a helmet cell cropped, fitted in a w x h canvas (from the painted art when loaded). */
export function gearIconCanvas(kind, cls, id, pi, w, h = w) {
  let src, box;
  if (kind === 'armor') {
    const big = armorCanvasHD(cls, id, pi);
    src = big || armorCanvas(cls, id, pi); box = gear[cls]?.meta.armor.box[id - 1];
    if (big && box) box = box.map((v) => v * HDK);
  } else { const r = helmCanvas(cls, id, pi, true) || helmCanvas(cls, id, pi); src = r?.img; box = r?.box; }
  if (!src || !box) return null;
  const [x0, y0, x1, y1] = box, bw = x1 - x0, bh = y1 - y0, k = Math.min(w / bw, h / bh) * 0.94;
  const c = makeCanvas(w, h), x = c.getContext('2d');
  x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
  x.drawImage(src, x0, y0, bw, bh, (w - bw * k) / 2, (h - bh * k) / 2, bw * k, bh * k);
  return c;
}
/** Fetch the painted art a gear card shows (its armor frame or its class's helmet atlas). */
export async function loadGearHD(kind, cls, id) {
  await loadHeroArt(cls);
  await (kind === 'armor' ? hdImage(hdArmorPath(cls, clamp(id | 0, 1, gear[cls].meta.armor.n))).p : hdImage(hdHelmPath(cls)).p);
}
