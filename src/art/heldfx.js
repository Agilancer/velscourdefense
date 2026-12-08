// Effects on what a hero holds and wears, after VELSCOUR's src/gfx/heldfx.js (ported, none of its modules imported):
// by the weapon's rarity a twinkle (Rare), rising motes (Epic), the element's own effect (Legendary: embers, frost,
// crackling lightning, drips and bubbles, blood beading and falling, shadow wisps, holy rays, orbiting arcana) and at
// Mythic motes circling the head and a crackle along the blade. Stateless: every particle is a function of the time and
// a seed, so nothing is stepped per frame and a card can bake one instant.
// Defense adds three things of its own:
//  - the enchant: an Epic or better piece, or any refined one, glows round its own painted shape in its element's
//    colour (the piece's picture grown and softened, baked once), breathing; from +2 (or Legendary) a band of light
//    sweeps it grip to tip now and then;
//  - refining (+1..+5) makes all of it brighter and busier, lifts the piece a tier at +3 (an Epic weapon at +3 carries
//    a Legendary's element effect) and at +5 runs an edge of light along the blade;
//  - the relic: the equipped relic's gem (its art from the replacements atlas) is set in the pieces' sockets, a dark
//    setting under each (refining fills more), and turns round the hero at chest height on a ribbon of light that sheds
//    sparkles; an Epic relic draws a faint ring of its path, a Mythic one wears a glint ring, +3 adds a second jewel.
// Points are frame art px (heroart.js FRAME_W x FRAME_H); map(x, y) turns them into canvas px, s is canvas px per art px,
// opts.size scales the particles (small views want them bigger than the art).
import { makeCanvas } from '../core/util.js';
import { loadAssetJSON, loadImage } from '../core/assets.js';
import { FRAME_W } from './heroart.js';

const COL = {
  holy: [255, 216, 96], fire: [255, 106, 32], cold: [122, 208, 255], light: [170, 190, 255], poison: [138, 255, 80],
  shadow: [160, 112, 255], arcane: [74, 168, 255], acid: [80, 255, 144], blood: [192, 24, 48], astral: [200, 210, 255], phys: [255, 216, 160],
};
export const fxColor = (e) => COL[e] || COL.arcane;
const lighten = (c, k) => [c[0] + (255 - c[0]) * k | 0, c[1] + (255 - c[1]) * k | 0, c[2] + (255 - c[2]) * k | 0];
const darken = (c, k) => [c[0] * (1 - k) | 0, c[1] * (1 - k) | 0, c[2] * (1 - k) | 0];
/** A stable pseudo-random number in [0, 1) for integers a, b. */
const hr = (a, b = 0) => { let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x632be5ab, 0xc2b2ae35); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; return (h >>> 0) / 4294967296; };
const lerp = (p, q, u) => [p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u];

const sprites = new Map();
/** A soft round glow in colour c (a pale core fading out), 32 px, cached. */
const ckey = (c) => (c[0] << 16) | (c[1] << 8) | c[2];   // (whole numbers: no string per particle)
function glowSprite(c) {
  const key = ckey(c);
  let s = sprites.get(key);
  if (s) return s;
  s = makeCanvas(32, 32);
  const x = s.getContext('2d'), g = x.createRadialGradient(16, 16, 0, 16, 16, 16), p = lighten(c, 0.55);
  g.addColorStop(0, `rgba(${p},1)`); g.addColorStop(0.3, `rgba(${c},0.75)`); g.addColorStop(1, `rgba(${c},0)`);
  x.fillStyle = g; x.fillRect(0, 0, 32, 32);
  if (sprites.size > 96) sprites.delete(sprites.keys().next().value);
  sprites.set(key, s);
  return s;
}
/** A four-point glint: two thin tapering spikes and a soft core, 64 px, cached per colour. */
const glints = new Map();
function glintSprite(c) {
  const key = ckey(c);
  let s = glints.get(key);
  if (s) return s;
  s = makeCanvas(64, 64);
  const x = s.getContext('2d'), w = lighten(c, 0.7);
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 12); g.addColorStop(0, `rgba(${w},1)`); g.addColorStop(1, `rgba(${c},0)`);
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  x.fillStyle = `rgb(${w})`;
  for (const [a, b] of [[32, 1.6], [1.6, 32]]) { x.beginPath(); x.moveTo(32 - a, 32); x.lineTo(32, 32 - b); x.lineTo(32 + a, 32); x.lineTo(32, 32 + b); x.closePath(); x.fill(); }
  if (glints.size > 48) glints.delete(glints.keys().next().value);
  glints.set(key, s);
  return s;
}
/** A cut stone set in a socket, 32 px, cached per colour: a dark bezel, the stone lit from the top left, a white specular. */
const stones = new Map();
function stoneSprite(c) {
  const key = ckey(c);
  let s = stones.get(key);
  if (s) return s;
  s = makeCanvas(32, 32);
  const x = s.getContext('2d');
  x.fillStyle = '#120c10'; x.beginPath(); x.arc(16, 16, 15, 0, 6.29); x.fill();   // the bezel
  x.strokeStyle = 'rgba(200,170,120,0.55)'; x.lineWidth = 1.5; x.beginPath(); x.arc(16, 16, 14, 3.3, 5.6); x.stroke();   // its lit lip
  const g = x.createRadialGradient(12, 11, 1, 16, 16, 12); g.addColorStop(0, `rgb(${lighten(c, 0.6)})`); g.addColorStop(0.45, `rgb(${c})`); g.addColorStop(1, `rgb(${darken(c, 0.55)})`);
  x.fillStyle = g; x.beginPath(); x.arc(16, 16, 11.5, 0, 6.29); x.fill();
  x.strokeStyle = `rgba(${lighten(c, 0.3)},0.5)`; x.lineWidth = 1; x.beginPath();   // facets
  for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + 0.3; x.moveTo(16 + Math.cos(a) * 5, 16 + Math.sin(a) * 5); x.lineTo(16 + Math.cos(a) * 11, 16 + Math.sin(a) * 11); }
  x.stroke(); x.beginPath(); for (let i = 0; i <= 6; i++) { const a = i * Math.PI / 3 + 0.3; x.lineTo(16 + Math.cos(a) * 5, 16 + Math.sin(a) * 5); } x.stroke();
  x.fillStyle = '#ffffff'; x.globalAlpha = 0.95; x.beginPath(); x.arc(11.5, 10.5, 2.6, 0, 6.29); x.fill();   // the specular
  if (stones.size > 48) stones.delete(stones.keys().next().value);
  stones.set(key, s);
  return s;
}
function dot(ctx, x, y, r, c, a) {
  if (a <= 0.02 || r <= 0.05) return;
  ctx.globalAlpha = Math.min(1, a); ctx.drawImage(glowSprite(c), x - r, y - r, r * 2, r * 2);
}
function star(ctx, x, y, r, c, a) {
  if (a <= 0.02 || r <= 0.1) return;
  ctx.globalAlpha = Math.min(1, a); ctx.drawImage(glintSprite(c), x - r * 1.6, y - r * 1.6, r * 3.2, r * 3.2);
}

// ------------------------------------------------------------------ the enchant: the piece's own shape lit
// A piece's picture (heroart.js pieces[].art: img, and x, y, w, h in frame art px) baked once per colour into an outer
// glow (its silhouette grown and softened, the piece itself mostly knocked out so its painting stays crisp) and a strip
// of SH frames of a band of light sweeping it from grip to tip. Kept per picture (a WeakMap: gone with the hero canvas).
const AK = 2, AP = 6, APW = 11, SH = 8;   // bake px per art px, padding in art px (the wide glow's), sweep frames
const bakes = new WeakMap();
function silhouette(art, W, H, col, ap = AP) {
  const c = makeCanvas(W, H), x = c.getContext('2d');
  x.drawImage(art.img, ap * AK, ap * AK, art.w * AK, art.h * AK);
  x.globalCompositeOperation = 'source-in'; x.fillStyle = col; x.fillRect(0, 0, W, H);
  return c;
}
function bakeOf(art, c, dir, wide) {
  let m = bakes.get(art.img);
  if (!m) bakes.set(art.img, (m = new Map()));
  const key = c.join(',') + (wide ? 'w' : '');
  let b = m.get(key);
  if (b) return b;
  const ap = wide ? APW : AP, W = Math.ceil((art.w + ap * 2) * AK), H = Math.ceil((art.h + ap * 2) * AK), sil = silhouette(art, W, H, '#fff', ap);
  // the glow: rings of the silhouette at a quarter size, smoothed back up (a soft blur with no canvas filter: Safari)
  const q = 4, sw = Math.ceil(W / q), sh = Math.ceil(H / q), sm = makeCanvas(sw, sh), mx = sm.getContext('2d');
  for (const [r, al] of wide ? [[1.4, 0.6], [4.2, 0.45], [7.6, 0.26]] : [[0.8, 0.55], [2.2, 0.4], [3.8, 0.22]]) for (let i = 0; i < 8; i++) { const an = i * Math.PI / 4 + r; mx.globalAlpha = al; mx.drawImage(sil, Math.cos(an) * r * AK / q, Math.sin(an) * r * AK / q, sw, sh); }
  const glow = makeCanvas(W, H), gx = glow.getContext('2d');
  gx.imageSmoothingQuality = 'high'; gx.drawImage(sm, 0, 0, W, H); gx.drawImage(sm, 0, 0, W, H);
  gx.globalCompositeOperation = 'destination-out'; gx.globalAlpha = 1; gx.drawImage(sil, 0, 0); gx.drawImage(sil, 0, 0);   // outside the piece only: its paint keeps its value
  gx.globalAlpha = 1; gx.globalCompositeOperation = 'source-in'; gx.fillStyle = `rgb(${c})`; gx.fillRect(0, 0, W, H);
  // the sweep: the piece in a pale tint, masked to a band crossing it along dir (grip to tip), SH frames in a row
  const sweep = makeCanvas(W * SH, H), wx = sweep.getContext('2d'), lit = silhouette(art, W, H, `rgb(${lighten(c, 0.6)})`, ap);
  const [dx, dy] = dir, cx = W / 2, cy = H / 2, half = (Math.abs(dx) * W + Math.abs(dy) * H) / 2, bw = half * 0.42;
  for (let f = 0; f < SH; f++) {
    const fr = makeCanvas(W, H), fx = fr.getContext('2d'), u = -1.15 + 2.3 * f / (SH - 1), px = cx + dx * half * u, py = cy + dy * half * u;
    const g = fx.createLinearGradient(px - dx * bw, py - dy * bw, px + dx * bw, py + dy * bw);
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    fx.drawImage(lit, 0, 0); fx.globalCompositeOperation = 'destination-in'; fx.fillStyle = g; fx.fillRect(0, 0, W, H);
    wx.drawImage(fr, f * W, 0);
  }
  b = { glow, sweep, W, H, ap };
  if (m.size > 6) m.delete(m.keys().next().value);
  m.set(key, b);
  return b;
}

/**
 * One held piece's effects. h: { rarity, element, gems: [[r, g, b]], gem (the relic's atlas name), refine, art (its
 * picture), pts: { head: [x, y, r], tip: [x, y] | null, line: [[x, y], [x, y]] | null, orbit: [x, y, r] | null,
 * slots: [[x, y]] } } in art px; t seconds. opts: fx false =
 * the gems only, steady; seed varies hero to hero; size scales the particles; quality <1 thins them out.
 */
export function drawHeldFx(ctx, h, t, map, s, opts = {}) {
  if (!h || !h.pts) return;
  const P = h.pts, c = fxColor(h.element), ref = h.refine | 0, R = Math.min(5, (h.rarity | 0) + (ref >= 3 ? 1 : 0)), sd = (opts.seed | 0) + 7;
  // scr: screen px per canvas px (a zoomed-out phone): below ~0.75 screen px per art px the glow is baked wider and
  // brighter and no mote is smaller than ~2 screen px, so the gear still reads on a 60 px hero
  const scr = opts.scr || 0, small = scr > 0 && s * scr < 0.75;
  const q = (opts.quality ?? 1) * (1 + ref * 0.08), z = Math.max(s * (opts.size ?? 1) * (1 + ref * 0.05), scr ? 1.8 / scr : 0), br = 1 + ref * 0.1;   // enchanted: brighter, busier
  const M = (p) => map(p[0], p[1]);
  const op = ctx.globalCompositeOperation;
  ctx.globalCompositeOperation = 'lighter';
  const fx = opts.fx !== false, A = h.art, head = P.head, hrad = Math.min(7, Math.max(2, head[2] || 4));
  const line = P.line || [[head[0], head[1] + hrad], P.tip || [head[0], head[1] - hrad]];
  // the enchant: the piece's own shape glowing in its element (Epic and up, or refined), breathing, and now and then a
  // band of light sweeping it grip to tip (refined +2, or Legendary)
  // (the glow lies outside the piece's own pixels, so its paint keeps its value; Legendary and up pulse slowly, 1.5 s)
  const aura = R >= 3 || ref > 0 ? Math.min(small ? 0.62 : 0.5, ([0.04, 0.12, 0.15, 0.2, 0.26, 0.32][R] + ref * 0.055) * (small ? 1.35 : 1)) : 0;
  if (A && aura > 0) {
    const L = Math.hypot(line[1][0] - line[0][0], line[1][1] - line[0][1]) || 1, B = bakeOf(A, c, [(line[1][0] - line[0][0]) / L, (line[1][1] - line[0][1]) / L], small);
    const [x0, y0] = map(A.x - B.ap, A.y - B.ap), [x1, y1] = map(A.x - B.ap + B.W / AK, A.y - B.ap + B.H / AK);
    ctx.globalAlpha = Math.min(1, aura * (!fx ? 0.9 : R >= 4 ? 0.62 + 0.38 * Math.sin(t * 4.19 + sd) : 0.82 + 0.18 * Math.sin(t * 2.3 + sd)));
    ctx.drawImage(B.glow, x0, y0, x1 - x0, y1 - y0);
    if (fx && (ref >= 2 || R >= 4)) {
      const per = 2.8 - Math.min(1, ref * 0.15), u = ((t + hr(sd, 77) * per) / per) % 1, dur = 0.55 / per;
      if (u < dur) { ctx.globalAlpha = Math.min(1, 0.32 + ref * 0.06) * Math.sin(u / dur * Math.PI); ctx.drawImage(B.sweep, Math.floor(u / dur * SH) * B.W, 0, B.W, B.H, x0, y0, x1 - x0, y1 - y0); }
    }
  }
  // gems: the relic's stone set in the piece's sockets, one to a socket and never two close together: a small cut stone
  // (~5 art px) in a dark bezel with a white specular, a faint halo of its colour, a glint crossing it now and then
  // (on a long blade only at its grip end, the guard and next to it: a stone on the blade's face reads as a rivet); a
  // 1 screen-px white specular, the halo brightening with each glint
  const gr = Math.max(s * 2.4, scr ? 1.6 / scr : 0), used = [], px1 = scr ? 1 / scr : Math.max(0.5, s * 0.5);
  const LL = Math.hypot(line[1][0] - line[0][0], line[1][1] - line[0][1]), long = LL > 40;
  // a long blade with its grip past the guard (a slot behind the blade's base: the pommel): one stone in the crossguard's
  // centre, one in the pommel, never down the blade (they read as rivets); other long pieces: near the grip end only
  const dl = [(line[1][0] - line[0][0]) / (LL || 1), (line[1][1] - line[0][1]) / (LL || 1)], pr = (p) => (p[0] - line[0][0]) * dl[0] + (p[1] - line[0][1]) * dl[1];
  const hilt = long ? P.slots.filter((p) => pr(p) < -2).sort((a, b) => pr(a) - pr(b)) : [];
  const slots = hilt.length ? [[line[0][0] - dl[0] * Math.min(5, LL * 0.12), line[0][1] - dl[1] * Math.min(5, LL * 0.12)], hilt[0]]
    : long ? P.slots.filter((p) => Math.hypot(p[0] - line[0][0], p[1] - line[0][1]) < LL * 0.35).sort((a, b) => Math.hypot(a[0] - line[0][0], a[1] - line[0][1]) - Math.hypot(b[0] - line[0][0], b[1] - line[0][1])) : P.slots;
  (h.gems || []).forEach((gc, i) => {
    const sp = slots.find((p) => !used.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 7)); if (!sp) return;
    used.push(sp);
    const [x, y] = M(sp), pulse = fx ? 0.78 + 0.22 * Math.sin(t * 3 + i * 1.7) : 0.9, per = 2.4 + i * 0.7, u = ((t + hr(sd, i + 31) * per) / per) % 1, gl = fx && u < 0.14 ? Math.sin(u / 0.14 * Math.PI) : 0;
    dot(ctx, x, y, gr * 2, gc, 0.3 * pulse + 0.45 * gl);
    ctx.globalCompositeOperation = op; ctx.globalAlpha = 1; ctx.drawImage(stoneSprite(gc), x - gr, y - gr, gr * 2, gr * 2);
    // its setting: a gold bezel round the stone with a fine dark line outside it, so it sits in the metal as a jewel (a
    // black ring alone read as a rivet or an eye)
    const br0 = gr * 0.72 + px1 * 0.6;
    ctx.strokeStyle = '#140c08'; ctx.lineWidth = px1 * 0.8; ctx.globalAlpha = 0.9; ctx.beginPath(); ctx.arc(x, y, br0 + px1 * 0.95, 0, 6.29); ctx.stroke();
    ctx.strokeStyle = '#d8b050'; ctx.lineWidth = px1 * 1.2; ctx.globalAlpha = 0.95; ctx.beginPath(); ctx.arc(x, y, br0, 0, 6.29); ctx.stroke();
    ctx.fillStyle = '#ffffff'; ctx.globalAlpha = 0.95; ctx.fillRect(x - gr * 0.42 - px1 / 2, y - gr * 0.46 - px1 / 2, px1, px1);
    ctx.globalCompositeOperation = 'lighter';
    if (gl > 0) star(ctx, x - gr * 0.3, y - gr * 0.35, gr * 1.6 * gl, lighten(gc, 0.4), 0.95);
  });
  if (!fx || R < 2) { ctx.globalCompositeOperation = op; ctx.globalAlpha = 1; return; }
  const [hx, hy] = M(head);
  // Rare+: a twinkle now and then on the tip or along the piece
  for (let i = 0; i < (R >= 4 ? 2 : 1); i++) {
    const per = 2.6 + i, k = (t + hr(sd, i) * per) / per, u = k % 1;
    if (u < 0.16) { const p = hr(sd + Math.floor(k), i) < 0.5 ? (P.tip || head) : lerp(line[0], line[1], hr(sd + Math.floor(k), i + 9)); const [x, y] = M(p); star(ctx, x, y, z * (1.5 + R * 0.2) * Math.sin(u / 0.16 * Math.PI), c, 0.85); }
  }
  if (R < 3) { ctx.globalCompositeOperation = op; ctx.globalAlpha = 1; return; }
  // Epic+: motes rising off the piece (and a soft pulse round its head where its picture is missing)
  if (!A) dot(ctx, hx, hy, s * hrad * (1.15 + 0.12 * Math.sin(t * 2.4)) * (opts.size ?? 1) * 0.7, c, (R >= 5 ? 0.3 : 0.22) * br);
  const motes = Math.round((R >= 5 ? 6 : R >= 4 ? 5 : 4) * q);
  for (let i = 0; i < motes; i++) {
    const life = 1.4 + hr(sd, i) * 0.8, k = t / life + hr(sd, i + 40), u = k % 1, cyc = Math.floor(k);
    const [x, y] = M(lerp(line[0], line[1], hr(cyc, i + sd)));
    dot(ctx, x + Math.sin(u * 6 + i) * z * 1.2, y - u * z * 9, z * (0.8 + R * 0.1), c, (1 - u) * 0.65 * br);
  }
  // +5: a running edge of light along the blade
  if (ref >= 5) {
    const a = M(line[0]), b = M(line[1]), u = (t * 0.7) % 1;
    for (let i = 0; i < 4; i++) { const v = (u + i / 4) % 1, [x, y] = lerp(a, b, v); dot(ctx, x, y, z * 1.4, lighten(c, 0.25), 0.4 * Math.sin(v * Math.PI)); }
  }
  if (R < 4) { ctx.globalCompositeOperation = op; ctx.globalAlpha = 1; return; }
  // Legendary+: the element's own effect
  const E = h.element, n = Math.round((R >= 5 ? 7 : 5) * q);
  if (E === 'fire') for (let i = 0; i < n; i++) { // embers and little flames climbing off the edge
    const life = 0.7 + hr(sd, i + 3) * 0.5, k = t / life + hr(sd, i + 60), u = k % 1, [x, y] = M(lerp(line[0], line[1], hr(Math.floor(k), i + 7)));
    dot(ctx, x + Math.sin(t * 7 + i) * z * 0.8, y - u * z * 8, z * (1.5 - u), u < 0.35 ? [255, 210, 110] : c, (1 - u) * 0.75);
  }
  if (E === 'blood') for (let i = 0; i < Math.ceil(n * 0.6); i++) { // dark drops beading on the edge and falling, a wet glint on each
    const life = 1 + hr(sd, i + 3) * 0.6, k = t / life + hr(sd, i + 60), u = k % 1, [x, y0] = M(lerp(line[0], line[1], hr(Math.floor(k), i + 7))), y = y0 + u * u * z * 10;
    ctx.globalCompositeOperation = op; ctx.globalAlpha = Math.min(1, (1 - u) * 1.6) * 0.85; ctx.fillStyle = '#6e0712';
    ctx.beginPath(); ctx.ellipse(x, y, z * 0.55, z * (0.55 + u * 0.7), 0, 0, 6.29); ctx.fill();
    ctx.globalCompositeOperation = 'lighter'; dot(ctx, x - z * 0.15, y - z * 0.2, z * 0.55, c, (1 - u) * 0.55);
  }
  if (E === 'cold' || E === 'astral') for (let i = 0; i < n; i++) { // frost motes drifting down, glinting
    const life = 1.6 + hr(sd, i) * 0.8, k = t / life + hr(sd, i + 80), u = k % 1, [x, y] = M(lerp(line[0], line[1], hr(Math.floor(k), i + 5)));
    star(ctx, x + Math.sin(u * 5 + i) * z * 2.2, y + u * z * 6, z * 0.9 * (1 - u * 0.5), c, (1 - u) * 0.75);
  }
  if (E === 'poison' || E === 'acid') for (let i = 0; i < Math.ceil(n / 2); i++) { // drips off the head, bubbles rising
    const life = 1.1 + hr(sd, i) * 0.5, k = t / life + hr(sd, i + 20), u = k % 1, [x, y] = M([head[0] + (hr(Math.floor(k), i) - 0.5) * hrad, head[1] + hrad * 0.5]);
    dot(ctx, x, y + u * u * z * 11, z * 1.1, c, (1 - u) * 0.7);
    const [bx, by] = M(lerp(line[0], line[1], hr(Math.floor(k), i + 3))); dot(ctx, bx + Math.sin(u * 8) * z, by - u * z * 6, z * 0.8 * (1 + u), lighten(c, 0.3), (1 - u) * 0.45);
  }
  if (E === 'shadow') for (let i = 0; i < n; i++) { // dark wisps curling up
    const life = 1.6 + hr(sd, i) * 0.6, k = t / life + hr(sd, i + 30), u = k % 1, [x, y] = M(lerp(line[0], line[1], hr(Math.floor(k), i + 1)));
    dot(ctx, x + Math.sin(u * 4 + i) * z * 3, y - u * z * 8, z * (1.4 + u * 1.5), c, (1 - u) * 0.42);
  }
  if (E === 'holy') { // slow rays from the head
    ctx.globalAlpha = 0.32; ctx.strokeStyle = `rgb(${c})`; ctx.lineWidth = Math.max(0.6, z * 0.7);
    for (let i = 0; i < 4; i++) { const a = t * 0.6 + i * Math.PI / 2, L = s * hrad * (opts.size ?? 1) * 0.9 * (1.5 + 0.3 * Math.sin(t * 2 + i)); ctx.beginPath(); ctx.moveTo(hx + Math.cos(a) * L * 0.3, hy + Math.sin(a) * L * 0.3); ctx.lineTo(hx + Math.cos(a) * L, hy + Math.sin(a) * L); ctx.stroke(); }
  }
  if (E === 'arcane') for (let i = 0; i < 4; i++) { const a = t * 2.2 + i * Math.PI / 2, rr = s * hrad * 0.9 * (opts.size ?? 1) * 0.7; dot(ctx, hx + Math.cos(a) * rr, hy + Math.sin(a) * rr * 0.5, z * 1.1, c, 0.7); }
  if (E === 'light' || R >= 5) { // lightning crackling along the piece, flickering
    const fr = Math.floor(t * 14);
    if (hr(fr, sd) < (E === 'light' ? 0.6 : 0.25)) {
      const a = M(line[0]), b = M(line[1]), seg = 7;
      ctx.globalAlpha = 0.8; ctx.strokeStyle = `rgb(${lighten(c, 0.45)})`; ctx.lineWidth = Math.max(0.6, z * 0.4); ctx.beginPath(); ctx.moveTo(a[0], a[1]);
      for (let i = 1; i < seg; i++) { const u = i / seg; ctx.lineTo(a[0] + (b[0] - a[0]) * u + (hr(fr, i + sd) - 0.5) * z * 4, a[1] + (b[1] - a[1]) * u + (hr(fr + 99, i) - 0.5) * z * 4); }
      ctx.lineTo(b[0], b[1]); ctx.stroke();
    }
  }
  // Mythic: motes orbiting the head (or its orbit) with short trails (the main hand's only)
  if (R >= 5 && !opts.second) {
    const o = P.orbit || head, [ox, oy] = M(o), rr = s * Math.min(9, o[2] || hrad) * 1.1 * Math.max(1, (opts.size ?? 1) * 0.6);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
      const a = t * 2.6 + i * Math.PI * 2 / 3 - j * 0.2;
      dot(ctx, ox + Math.cos(a) * rr, oy + Math.sin(a) * rr * 0.45, z * (1 - j * 0.22), j ? c : lighten(c, 0.4), 0.62 - j * 0.17);
    }
  }
  ctx.globalCompositeOperation = op; ctx.globalAlpha = 1;
}

// ------------------------------------------------------------------ the relic's gem
let atlas = null, atlasP = null;
const gemCols = new Map(), gemSmall = new Map();
/** Fetch the relic art (the replacements atlas). */
export function loadGemArt() {
  return (atlasP ??= Promise.all([loadAssetJSON('assets/sprites/replacements/atlas.json'), loadImage('assets/sprites/replacements/atlas.webp')])
    .then(([meta, img]) => { atlas = { meta, img }; }).catch(() => { atlas = { meta: {}, img: null }; }));
}
export const gemArtReady = () => !!atlas?.img;
const NAMED = { ruby: [255, 60, 80], sapphire: [70, 130, 255], topaz: [255, 200, 70], emerald: [60, 230, 120], amethyst: [190, 100, 255], diamond: [220, 240, 255],
  onyx: [150, 120, 200], opal: [255, 190, 230], jade: [110, 220, 150], bloodstone: [230, 40, 60], moonstone: [200, 220, 255], sunstone: [255, 150, 50], prism: [210, 170, 255],
  twinsoul: [255, 120, 220], splitter: [140, 230, 255], orbit: [130, 160, 255], novacore: [255, 120, 60], chainlink: [255, 220, 120], titan: [255, 170, 80], seeker: [120, 255, 220], ring: [255, 214, 120], orb: [170, 140, 255] };
/** The colour a relic's gem glows: the saturated pixels of its art averaged (once), or a colour by its name. */
export function gemColor(name) {
  let c = gemCols.get(name);
  if (c) return c;
  const nm = Object.keys(NAMED).find((k) => (name || '').includes(k));
  c = NAMED[nm] || [200, 220, 255];
  const cell = atlas?.meta[name];
  if (cell && atlas.img) {
    const w = 24, h = Math.max(1, Math.round(24 * cell.h / cell.w)), cv = makeCanvas(w, h), x = cv.getContext('2d', { willReadFrequently: true });
    x.drawImage(atlas.img, cell.x, cell.y, cell.w, cell.h, 0, 0, w, h);
    const d = x.getImageData(0, 0, w, h).data;
    let r = 0, g = 0, b = 0, n = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 160) continue;
      const mx = Math.max(d[i], d[i + 1], d[i + 2]), mn = Math.min(d[i], d[i + 1], d[i + 2]), sat = mx ? (mx - mn) / mx : 0;
      if (sat < 0.35 || mx < 70) continue;
      const wgt = sat * mx; r += d[i] * wgt; g += d[i + 1] * wgt; b += d[i + 2] * wgt; n += wgt;
    }
    if (n > 0) { const m = Math.max(r, g, b) / n; c = [r / n, g / n, b / n].map((v) => Math.min(255, Math.round(v / m * 255))); }   // at full brightness: it glows
    gemCols.set(name, c);
  }
  return c;
}
/** Whether a gem's art is a square cut (it fills its box): those are turned 45 degrees, so no jewel reads as a die. */
const squares = new Map();
function isSquare(name) {
  let q = squares.get(name);
  if (q !== undefined) return q;
  const cell = atlas?.meta[name];
  if (!cell || !atlas.img) return false;
  const w = 24, h = Math.max(1, Math.round(24 * cell.h / cell.w)), cv = makeCanvas(w, h), x = cv.getContext('2d', { willReadFrequently: true });
  x.drawImage(atlas.img, cell.x, cell.y, cell.w, cell.h, 0, 0, w, h);
  const d = x.getImageData(0, 0, w, h).data;
  let n = 0, x0 = w, x1 = 0, y0 = h, y1 = 0;
  for (let i = 0; i < w * h; i++) if (d[i * 4 + 3] > 128) { n++; const px = i % w, py = (i / w) | 0; x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py); }
  q = n > 0 && n / ((x1 - x0 + 1) * (y1 - y0 + 1)) > 0.8;
  squares.set(name, q);
  return q;
}
/** The gem's art stepped down to `px` tall (crisp at small sizes), cached. */
function gemImage(name, px) {
  const key = name + '|' + px;
  let c = gemSmall.get(key);
  if (c) return c;
  const cell = atlas?.meta[name];
  if (!cell || !atlas.img) return null;
  let src = atlas.img, sx = cell.x, sy = cell.y, sw = cell.w, sh = cell.h;
  while (sh / 2 >= px) { // halves: no shimmer from one big step down
    const h = makeCanvas(Math.ceil(sw / 2), Math.ceil(sh / 2)), x = h.getContext('2d');
    x.imageSmoothingQuality = 'high'; x.drawImage(src, sx, sy, sw, sh, 0, 0, h.width, h.height);
    src = h; sx = 0; sy = 0; sw = h.width; sh = h.height;
  }
  c = makeCanvas(Math.max(1, Math.round(sw * px / sh)), px);
  const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(src, sx, sy, sw, sh, 0, 0, c.width, c.height);
  if (gemSmall.size > 64) gemSmall.delete(gemSmall.keys().next().value);
  gemSmall.set(key, c);
  return c;
}

/**
 * The relic's jewel turning round the hero at chest height: { name, rarity, refine }. (cx, cy) is the orbit's centre and
 * rx its half-width in canvas px, gs the jewel's height. pass 'back' draws the half behind the hero (before it), 'front'
 * the half in front, 'both' all of it. A ribbon of light trails it and sparkles fall off the ribbon; an Epic relic draws a
 * faint ring of its path, a Mythic one wears a glint ring, a refined one (+3) a second jewel and at +5 rays.
 * opts.phase fixes its angle (a card's one instant: 0.12 is out at the right side, in front).
 */
export function drawRelicOrbit(ctx, gem, t, cx, cy, rx, gs, pass = 'both', opts = {}) {
  if (!gem?.name) return;
  const col = gemColor(gem.name), pale = lighten(col, 0.5), R = gem.rarity | 0, ref = gem.refine | 0, sd = (opts.seed | 0) + 3, ry = rx * 0.3;
  const speed = 1.1 + R * 0.08, op = ctx.globalCompositeOperation, fx = opts.fx !== false;
  const inPass = (a) => pass === 'both' || (Math.sin(a) > 0) === (pass === 'front');   // the near half is the front
  const bob = (a0) => Math.sin(t * 2.1 + a0) * gs * 0.1, P = (a, a0) => [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry + bob(a0)];
  ctx.globalCompositeOperation = 'lighter';
  // a faint ring of its path (Epic and up), its own half in each pass
  if (R >= 3) {
    ctx.globalAlpha = 0.05 + R * 0.012; ctx.strokeStyle = `rgb(${col})`; ctx.lineWidth = Math.max(0.5, gs * 0.06);
    const [s0, s1] = pass === 'front' ? [0, Math.PI] : pass === 'back' ? [Math.PI, Math.PI * 2] : [0, Math.PI * 2];
    ctx.beginPath(); ctx.ellipse(cx, cy + bob(0), rx, ry, 0, s0, s1); ctx.stroke();
  }
  const jewels = [{ a0: 0, k: 1 }];
  if (ref >= 3) jewels.push({ a0: Math.PI, k: 0.62 });   // a refined relic: a second, smaller jewel opposite
  for (const J of jewels) {
    const a = (opts.phase ?? t * speed + hr(sd) * 6.28) + J.a0, [x, y] = P(a, J.a0);   // phase: a still picture's, in front
    const near = (1 + Math.sin(a)) / 2, depth = 0.5 + 0.5 * near, size = gs * J.k * (0.85 + 0.15 * near);   // behind: 0.85x, at half
    // its trail: a ribbon of light along the path behind it, tapering, each piece in the pass its half belongs to
    const tn = R >= 3 ? 11 : R >= 1 ? 8 : 6, span = 0.75 + R * 0.13 + ref * 0.05;
    ctx.strokeStyle = `rgb(${col})`; ctx.lineCap = 'butt';
    for (let j = 0; j < tn; j++) {
      const b0 = a - span * j / tn, b1 = a - span * (j + 1) / tn, f = 1 - j / tn, m = (b0 + b1) / 2;
      if (!inPass(m)) continue;
      const [p0, q0] = P(b0, J.a0), [p1, q1] = P(b1, J.a0), d = 0.75 + 0.25 * Math.sin(m);
      ctx.globalAlpha = 0.5 * f * f * d; ctx.lineWidth = gs * J.k * d * 0.36 * f;
      ctx.beginPath(); ctx.moveTo(p0, q0); ctx.lineTo(p1, q1); ctx.stroke();
      if (j === 0) { ctx.globalAlpha = 0.6 * d; ctx.strokeStyle = `rgb(${pale})`; ctx.lineWidth *= 0.4; ctx.stroke(); ctx.strokeStyle = `rgb(${col})`; }   // a hot core
    }
    // sparkles shed along the trail, drifting up and winking out (Uncommon and up)
    if (fx && R >= 1) for (let i = 0; i < (R >= 4 ? 6 : R >= 2 ? 4 : 2); i++) {
      const life = 0.8 + hr(sd, i) * 0.6, k = t / life + hr(sd + 5, i), u = k % 1, b = a - span * (0.15 + u * 0.8);
      if (!inPass(b)) continue;
      const [px, py] = P(b, J.a0), r = gs * 0.22 * (1 - u * 0.6) * (0.75 + 0.25 * Math.sin(b));
      if (R >= 3) star(ctx, px + Math.sin(u * 7 + i) * gs * 0.12, py - u * gs * 0.9, r, pale, (1 - u) * 0.8);
      else dot(ctx, px, py - u * gs * 0.9, r * 0.7, pale, (1 - u) * 0.6);
    }
    if (!inPass(a)) continue;
    dot(ctx, x, y, size * 1.25, col, 0.42 * depth);   // its halo, ~2.5x its radius
    // the jewel itself, its art (a square cut turned on its point), then lit from within
    ctx.globalCompositeOperation = op;
    const img = gemImage(gem.name, Math.max(8, Math.min(96, Math.ceil(size * (opts.dpr || 2))))), sq = img && isSquare(gem.name), k = sq ? 0.8 : 1;
    const w = img ? size * k * img.width / img.height : size, hh = size * k, T = sq && ctx.getTransform();
    if (sq) { ctx.translate(x, y); ctx.rotate(Math.PI / 4); ctx.translate(-x, -y); }
    if (img) { ctx.globalAlpha = depth; ctx.drawImage(img, x - w / 2, y - hh / 2, w, hh); }
    ctx.globalCompositeOperation = 'lighter';
    if (img) { ctx.globalAlpha = (0.22 + 0.1 * Math.sin(t * 3.1 + J.a0)) * depth; ctx.drawImage(img, x - w / 2, y - hh / 2, w, hh); }
    else dot(ctx, x, y, size * 0.5, pale, depth);
    if (sq) ctx.setTransform(T);
    dot(ctx, x - size * 0.16, y - size * 0.2, size * 0.2, [255, 255, 255], 0.7 * depth);   // a facet catching the light
    // a four-point glint pulsing on it, a ring at Mythic, rays at +5
    if (fx) star(ctx, x + size * 0.18, y - size * 0.22, size * (0.32 + 0.22 * Math.sin(t * 4.2 + J.a0)), pale, 0.8 * depth);
    if (R >= 5) { ctx.globalAlpha = 0.5 * depth; ctx.strokeStyle = `rgb(${pale})`; ctx.lineWidth = Math.max(0.6, size * 0.06); ctx.beginPath(); ctx.ellipse(x, y, size * 0.95, size * 0.32, Math.sin(t * 1.3) * 0.4, 0, Math.PI * 2); ctx.stroke(); }
    if (ref >= 5) { ctx.globalAlpha = 0.28 * depth; ctx.strokeStyle = `rgb(${lighten(col, 0.6)})`; ctx.lineWidth = Math.max(0.5, size * 0.05); for (let i = 0; i < 6; i++) { const q = t * 0.8 + i * Math.PI / 3, L = size * (0.95 + 0.25 * Math.sin(t * 3 + i)); ctx.beginPath(); ctx.moveTo(x + Math.cos(q) * size * 0.6, y + Math.sin(q) * size * 0.6); ctx.lineTo(x + Math.cos(q) * L, y + Math.sin(q) * L); ctx.stroke(); } }
  }
  ctx.globalCompositeOperation = op; ctx.globalAlpha = 1;
}

/** A piece held behind the body shows the gems on its hilt and guard only (those on its blade would float over the hero). */
function hiltOnly(pc) {
  const L = pc.pts.line;
  if (!L || !pc.behindN) return { ...pc, gems: [] };
  const n = Math.hypot(L[1][0] - L[0][0], L[1][1] - L[0][1]) || 1, front = (p) => ((p[0] - L[0][0]) * (L[1][0] - L[0][0]) + (p[1] - L[0][1]) * (L[1][1] - L[0][1])) / n <= pc.behindN;
  const slots = pc.pts.slots.filter(front);
  return { ...pc, rarity: 0, refine: 0, art: null, gems: slots.length ? pc.gems : [], pts: { ...pc.pts, slots } };
}

/**
 * Everything a hero carries, drawn over (pass 'front') or under (pass 'back') its picture `img` (heroart.js heroCanvas,
 * whose .pieces are the held pieces in frame art px) in look L. map turns frame art px into canvas px, s is canvas px
 * per art px. opts: size (particles), quality, seed, gemSize (the relic jewel, art px), fx false (steady gems only).
 */
export function drawHeroFx(ctx, img, L, t, map, s, pass = 'front', opts = {}) {
  if (!img || !L) return;
  if (!atlas) loadGemArt();
  const gem = L.gem ? { name: L.gem, rarity: L.gemR | 0, refine: L.gemRef | 0 } : null, gc = gem && gemColor(gem.name);
  if (pass !== 'back') {
    (img.pieces || []).forEach((pc, i) => {
      // +2 and +4 set one more; an axe (the Barbarian's two) takes one, in its eye, where its head meets the haft
      const nGem = gc ? Math.min(pc.pts.slots.length, L.cls === 'barbarian' ? 1 : 1 + ((gem.refine | 0) >> 1)) : 0;
      let h = { rarity: pc.rarity, element: L.element || pc.element, refine: pc.slot === 'weapon' ? L.wRef | 0 : L.oRef | 0, pts: pc.pts, art: pc.art, gem: gem?.name, gems: Array.from({ length: nGem }, () => gc), behindN: pc.behindN };
      if (pc.behind) h = hiltOnly(h);
      const second = pc.slot !== 'weapon' && img.pieces.some((p) => p.slot === 'weapon');   // the off-hand: fewer motes
      drawHeldFx(ctx, h, t, map, s, { ...opts, seed: (opts.seed | 0) + i * 13 + 1, second, quality: (opts.quality ?? 1) * (second ? 0.6 : 1) });
    });
  }
  if (gem && opts.orbit !== false) {
    const hk = img.width / FRAME_W, head = img.headTop / hk, feet = img.feet / hk, [cx, cy] = map(64, head + (feet - head) * 0.42), [ex] = map(64 + 32, 0);
    const gs = s * (opts.gemSize ?? 12) * 0.62 * (1 + (gem.rarity | 0) * 0.05);   // ~6-7 px on a 78 px hero
    drawRelicOrbit(ctx, gem, t, cx, cy, Math.abs(ex - cx), gs, pass === 'back' ? 'back' : opts.orbitPass || 'front', opts);
  }
}
