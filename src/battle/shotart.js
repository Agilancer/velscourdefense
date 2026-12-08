// What every shot looks like in flight and how it lands: forged sprites (arrows with fletching and a steel broadhead,
// bone lances, daggers, shuriken, moon-blades, iron bombs, a cratered meteor), each laid on a tapering ribbon trail of
// its last positions (an air streak, a fire tail with a smoke wake, a violet spectral wisp, a comet's tail) that fades
// out on its own when the shot is gone. Arrows and thrown blades fly a shallow arc and point along it; falling shots
// (the volley, meteors, cannonballs, falling stars) drop out of the sky onto a marked spot. The Carrion Witch's crows are
// VELSCOUR's ravens, flapping. A weapon of a hero's element other than plain steel gives the shot its colour: an
// enchanted bow looses burning, frozen or venomous arrows.
// Drawn in world px under the camera transform, after the bodies (battle/render.js calls drawShots, then impact()
// through fx.js when the sim reports a hit on the ground).
import { TAU, rand, chance, clamp, rgba, makeCanvas } from '../core/util.js';
import { isoX, isoY, HZ } from '../art/terrain.js';
import { ELEMENT_COL } from '../art/heroart.js';
import { drawSummon } from '../art/summons.js';
import { K, sparks, puffs, shards, mixHex, fireBlast, groundSlam, crossFlare, shockwave, implode, IMPLODE, PAL } from './spellfx.js';

const P = (x, y, z = 0, lift = 0) => [isoX(x, y), isoY(x, y, z) - lift];
const EL = (el) => ELEMENT_COL[el] || '#ffffff';
const lerp = (a, b, t) => a + (b - a) * t;
/** the world point drawn dx px right of (x, y, z) and h px above it */
const W = (x, y, z, dx, h) => ({ x: x + dx / 64, y: y - dx / 64, z: z + h / HZ });
// where a hero's shot leaves him, read off the pieces in his hands as he was drawn (render.js keeps u._held, world px):
// a spell from the top of the staff or the wand's tip, an arrow from the bow's grip, a bullet from the muzzle, a note
// from the lute, a bomb, a star or a knife from the hand that throws it. (The sim's own start, knee-high at his middle,
// still decides where the shot is; the art draws it from here and closes the gap by the time it lands.)
const FROM = { arrow: ['weapon', 'head'], fireball: ['weapon', 'tip'], bonespear: ['weapon', 'tip'], crow: ['weapon', 'tip'], starfall: ['weapon', 'tip'],
  chain: ['weapon', 'tip'], note: ['weapon', 'head'], bullet: ['weapon', 'tip'], bomb: ['offhand', 'head'], shuriken: ['offhand', 'head'], rang: ['weapon', 'head'],
  boomerang: ['weapon', 'head'], knife: ['weapon', 'head'] };
/** the world px point a hero's shot of this kind leaves from (alt: the other hand), or null (not drawn yet: the sim's start) */
export function heldAt(u, kind, alt = false) {
  const H = u?._held, f = FROM[kind];
  if (!H || !f) return null;
  const other = f[0] === 'weapon' ? 'offhand' : 'weapon', q = (alt ? H[other] || H[f[0]] : H[f[0]] || H[other]);
  return q ? q[f[1]] : null;
}
/** a world point (tile coords) whose projection is the screen point p, in the plane of hero u */
const atW = (u, p) => W(u.x, u.y, u.z, p[0] - isoX(u.x, u.y), isoY(u.x, u.y, u.z) - p[1]);
/** heldAt as a world point (tile coords, its z lifted), for effects placed in the world: null before he is drawn */
export const heldW = (u, kind) => { const p = heldAt(u, kind); return p && atW(u, p); };
const Z0 = [0, 0];
// the gap (world px) from where the sim starts a shot to the piece it leaves from, kept from its first frame
function originOf(s, ax, ay) {
  const alt = s.kind === 'knife' && !!((s.u._kn = (s.u._kn | 0) + 1) & 1);   // the Rogue's knives leave each hand in turn
  const p = heldAt(s.u, s.kind, alt);
  return p && Math.abs(p[0] - ax) + Math.abs(p[1] - ay) < 160 ? [p[0] - ax, p[1] - ay] : Z0;
}

// ---------------------------------------------------------------- sprites, painted once at 4x their size in the world
const SS = 4, made = new Map();
function sprite(id, w, h, paint) {
  let c = made.get(id);
  if (c) return c;
  c = makeCanvas(Math.ceil(w * SS), Math.ceil(h * SS));
  const x = c.getContext('2d'); x.scale(SS, SS); x.translate(w / 2, h / 2); paint(x);
  c.w = w; c.h = h; made.set(id, c);
  return c;
}
/** a sprite centred at (x, y), turned a, scaled s */
function put(ctx, spr, x, y, a = 0, s = 1, sy = 1) {
  const T = ctx.getTransform(); ctx.translate(x, y); if (a) ctx.rotate(a); if (s !== 1 || sy !== 1) ctx.scale(s, s * sy);
  ctx.drawImage(spr, -spr.w / 2, -spr.h / 2, spr.w, spr.h); ctx.setTransform(T);
}
const lin = (x, x0, y0, x1, y1, stops) => { const g = x.createLinearGradient(x0, y0, x1, y1); stops.forEach(([o, c]) => g.addColorStop(o, c)); return g; };
const STEEL = [[0, '#ffffff'], [0.42, '#c8d0dc'], [0.56, '#6a7484'], [1, '#2a303c']];

const ARROW = () => sprite('arrow', 27, 8, (x) => {
  x.fillStyle = lin(x, 0, -0.8, 0, 0.8, [[0, '#f0d4a0'], [0.5, '#a87444'], [1, '#4a2c12']]); x.fillRect(-11.5, -0.65, 18.5, 1.3);
  for (const s of [-1, 1]) {   // fletching: two crimson vanes with a cream cock feather stripe
    x.fillStyle = s < 0 ? '#c8302c' : '#8a1a1c'; x.beginPath(); x.moveTo(-13, 0); x.lineTo(-7.6, 0); x.quadraticCurveTo(-9.4, s * 2.4, -10.6, s * 3.4); x.lineTo(-13.4, s * 3.2); x.closePath(); x.fill();
    x.fillStyle = 'rgba(255,240,210,0.85)'; x.beginPath(); x.moveTo(-11.3, s * 0.3); x.lineTo(-10.5, s * 0.3); x.lineTo(-11.7, s * 3.2); x.lineTo(-12.3, s * 3.2); x.closePath(); x.fill();
  }
  x.fillStyle = '#20140a'; x.fillRect(-13.5, -0.9, 1.3, 1.8);
  x.fillStyle = '#3a3a40'; x.fillRect(5.6, -0.95, 1.6, 1.9);   // the socket
  x.fillStyle = lin(x, 0, -2.6, 0, 2.6, STEEL); x.beginPath(); x.moveTo(13.3, 0); x.lineTo(6.8, -2.6); x.lineTo(8, 0); x.lineTo(6.8, 2.6); x.closePath(); x.fill();
  x.strokeStyle = 'rgba(8,8,14,0.75)'; x.lineWidth = 0.35; x.stroke();
  x.strokeStyle = 'rgba(255,255,255,0.9)'; x.lineWidth = 0.3; x.beginPath(); x.moveTo(13, -0.1); x.lineTo(7.4, -2.2); x.stroke();
});
const BONE = () => sprite('bone', 34, 10, (x) => {
  // a lance of fused bone: knuckled shaft tapering to a cruel point, a barb, violet rune-cuts along it
  x.fillStyle = 'rgba(20,6,34,0.9)'; x.beginPath(); x.moveTo(16.6, 0); x.lineTo(4, -2.8); x.lineTo(-15.5, -2.2); x.lineTo(-16.6, 0); x.lineTo(-15.5, 2.2); x.lineTo(4, 2.8); x.closePath(); x.fill();
  x.fillStyle = lin(x, 0, -2.4, 0, 2.4, [[0, '#fffaf0'], [0.45, '#e0d2b4'], [0.75, '#a89070'], [1, '#5a4836']]);
  x.beginPath(); x.moveTo(16, 0); x.lineTo(4, -2.2); x.lineTo(-15, -1.6); x.lineTo(-15.8, 0); x.lineTo(-15, 1.6); x.lineTo(4, 2.2); x.closePath(); x.fill();
  for (const k of [-11, -6, -1]) { x.fillStyle = '#efe4cc'; x.beginPath(); x.ellipse(k, 0, 1.6, 2.6, 0, 0, TAU); x.fill(); x.strokeStyle = 'rgba(60,40,30,0.6)'; x.lineWidth = 0.35; x.stroke(); }
  x.fillStyle = '#f4ead4'; x.beginPath(); x.moveTo(6, -1.8); x.lineTo(2.6, -4.4); x.lineTo(4.2, -1.6); x.closePath(); x.fill();
  x.strokeStyle = '#c890ff'; x.lineWidth = 0.45; for (const k of [-13, -8.5, -3.5, 1.5]) { x.beginPath(); x.moveTo(k, -0.9); x.lineTo(k + 1.2, 0); x.lineTo(k, 0.9); x.stroke(); }
});
const KNIFE = () => sprite('knife', 18, 6, (x) => {
  x.fillStyle = lin(x, 0, -1.6, 0, 1.6, STEEL); x.beginPath(); x.moveTo(8.6, 0); x.lineTo(0.4, -1.6); x.lineTo(0.4, 1.6); x.closePath(); x.fill();
  x.strokeStyle = 'rgba(255,255,255,0.75)'; x.lineWidth = 0.3; x.beginPath(); x.moveTo(1, -0.2); x.lineTo(7.6, -0.1); x.stroke();
  x.fillStyle = '#d8b050'; x.fillRect(-0.6, -2.3, 1.2, 4.6);
  x.fillStyle = '#7a1018'; x.fillRect(-5.6, -0.9, 5, 1.8); x.fillStyle = '#c03040'; for (let i = 0; i < 4; i++) x.fillRect(-5.2 + i * 1.2, -0.9, 0.5, 1.8);
  x.fillStyle = '#d8b050'; x.beginPath(); x.arc(-6.3, 0, 1, 0, TAU); x.fill();
});
const SHURIKEN = () => sprite('shuriken', 16, 16, (x) => {
  x.beginPath();
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; x.lineTo(Math.cos(a) * 7.6, Math.sin(a) * 7.6); x.quadraticCurveTo(Math.cos(a + 0.5) * 2.4, Math.sin(a + 0.5) * 2.4, Math.cos(a + Math.PI / 4) * 1.7, Math.sin(a + Math.PI / 4) * 1.7); x.quadraticCurveTo(Math.cos(a + 1.1) * 2.4, Math.sin(a + 1.1) * 2.4, Math.cos(a + Math.PI / 2) * 7.6, Math.sin(a + Math.PI / 2) * 7.6); }
  x.closePath();
  const g = x.createRadialGradient(-2, -2, 0, 0, 0, 8); g.addColorStop(0, '#ffffff'); g.addColorStop(0.35, '#c8d0e0'); g.addColorStop(0.8, '#5a6070'); g.addColorStop(1, '#2a2e3a');
  x.fillStyle = g; x.fill(); x.strokeStyle = 'rgba(10,8,20,0.8)'; x.lineWidth = 0.4; x.stroke();
  x.fillStyle = '#1a1424'; x.beginPath(); x.arc(0, 0, 1.2, 0, TAU); x.fill();
  x.strokeStyle = '#b8a8ff'; x.lineWidth = 0.35; x.beginPath(); x.arc(0, 0, 2.4, 0, TAU); x.stroke();
});
const RANG = () => sprite('rang', 24, 24, (x) => {
  // a crescent moon-blade: a sharp outer edge, a teal-lit inner rim, a wrapped grip at the elbow
  x.beginPath(); x.arc(0, 0, 10.5, -2.2, 2.2); x.arc(3.4, 0, 8.2, 1.95, -1.95, true); x.closePath();
  const g = x.createLinearGradient(-10, -8, 8, 8); g.addColorStop(0, '#ffffff'); g.addColorStop(0.35, '#d8e8f0'); g.addColorStop(0.7, '#6a8090'); g.addColorStop(1, '#2a3440');
  x.fillStyle = g; x.fill(); x.strokeStyle = 'rgba(6,14,20,0.85)'; x.lineWidth = 0.5; x.stroke();
  x.strokeStyle = '#7af0d0'; x.lineWidth = 0.8; x.beginPath(); x.arc(3.4, 0, 8.4, 2.05, -2.05, true); x.stroke();
  x.fillStyle = '#3a2a1a'; x.save(); x.rotate(Math.PI); x.fillRect(9, -1.6, 2.4, 3.2); x.restore();
  x.fillStyle = '#c8a050'; x.fillRect(-11.6, -0.4, 2.6, 0.8);
});
const BALL = (big) => sprite(big ? 'cannonball' : 'bomb', big ? 13 : 12, big ? 13 : 12, (x) => {
  const r = big ? 5.6 : 4.4, g = x.createRadialGradient(-r * 0.35, -r * 0.4, 0, 0, 0, r); g.addColorStop(0, '#9aa0a8'); g.addColorStop(0.25, '#4a4e56'); g.addColorStop(0.8, '#16181c'); g.addColorStop(1, '#060708');
  x.fillStyle = g; x.beginPath(); x.arc(0, big ? 0 : 0.8, r, 0, TAU); x.fill();
  x.strokeStyle = 'rgba(160,170,190,0.35)'; x.lineWidth = 0.5; x.beginPath(); x.ellipse(0, big ? 0 : 0.8, r, r * 0.32, 0, 0, Math.PI); x.stroke();
  x.fillStyle = 'rgba(255,255,255,0.8)'; x.beginPath(); x.ellipse(-r * 0.4, -r * 0.35 + (big ? 0 : 0.8), r * 0.22, r * 0.14, -0.6, 0, TAU); x.fill();
  if (!big) { x.fillStyle = '#6a5a40'; x.fillRect(-1.1, -4.6, 2.2, 1.6); x.strokeStyle = '#c8a878'; x.lineWidth = 0.6; x.beginPath(); x.moveTo(0, -4.6); x.quadraticCurveTo(1.6, -5.6, 2.2, -5.4); x.stroke(); }
});
const ROCK = () => sprite('meteor', 34, 34, (x) => {
  // a boulder, not a cut gem: four big knobs and a dent break its outline, smoothed (never a polygon), no outline stroke
  const N = 28, bump = (a, c, w, h) => h * Math.exp(-(((a - c + Math.PI * 3) % TAU - Math.PI) ** 2) / (w * w));
  const pts = []; for (let i = 0; i < N; i++) { const a = i / N * TAU, r = 10.6 + bump(a, 0.4, 0.42, 2.6) + bump(a, 1.9, 0.5, 2.1) + bump(a, 3.3, 0.38, 3) + bump(a, 4.7, 0.55, 2.4) - bump(a, 2.6, 0.25, 1.6) + 0.5 * Math.sin(i * 3.7); pts.push([Math.cos(a) * r, Math.sin(a) * r]); }
  const path = () => { x.beginPath(); pts.forEach(([px, py], i) => { const [qx, qy] = pts[(i + 1) % N]; if (!i) x.moveTo((px + qx) / 2, (py + qy) / 2); else x.quadraticCurveTo(px, py, (px + qx) / 2, (py + qy) / 2); }); x.quadraticCurveTo(pts[0][0], pts[0][1], (pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2); x.closePath(); };
  path();
  const g = x.createRadialGradient(-5, -5, 1, 0, 0, 15); g.addColorStop(0, '#8a6a58'); g.addColorStop(0.45, '#3a2620'); g.addColorStop(1, '#120a08');
  x.fillStyle = g; x.fill();
  x.save(); x.clip();
  for (const [cx, cy, r] of [[-4, 3, 3], [5, -2, 2.4], [2, 7, 2], [-7, -5, 1.8]]) { x.fillStyle = 'rgba(0,0,0,0.45)'; x.beginPath(); x.arc(cx, cy, r, 0, TAU); x.fill(); x.fillStyle = 'rgba(255,200,160,0.18)'; x.beginPath(); x.arc(cx - 0.6, cy - 0.6, r * 0.7, Math.PI, Math.PI * 1.6); x.lineTo(cx, cy); x.fill(); }
  x.strokeStyle = '#ff9a30'; x.lineWidth = 0.9; x.lineCap = 'round';   // lava seams
  for (const s of [[[-9, 2], [-3, 0], [1, 4], [7, 3]], [[-2, -9], [0, -4], [5, -3]], [[2, 4], [3, 10]]]) { x.beginPath(); s.forEach(([px, py], i) => (i ? x.lineTo(px, py) : x.moveTo(px, py))); x.stroke(); }
  x.strokeStyle = '#ffe0a0'; x.lineWidth = 0.35; x.beginPath(); x.moveTo(-9, 2); x.lineTo(-3, 0); x.lineTo(1, 4); x.stroke();
  x.restore();
});
const GLYPH = (g) => sprite('note' + g, 16, 18, (x) => {
  x.font = 'bold 15px serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.lineWidth = 2.6; x.strokeStyle = 'rgba(40,0,20,0.9)'; x.strokeText(g, 0, 0.5);
  const gr = x.createLinearGradient(0, -7, 0, 7); gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.5, '#ffd0e4'); gr.addColorStop(1, '#ff7aa8');
  x.fillStyle = gr; x.fillText(g, 0, 0.5);
});

// ---------------------------------------------------------------- trails
/** a tapering ribbon along a trail (world px pairs, oldest first), its colour fading to nothing at the tail */
function ribbon(ctx, tr, w, col, a, o = {}) {
  const n = tr.length / 2;
  if (n < 2 || a <= 0.01) return;
  const L = new Array(n * 2), R = new Array(n * 2), wave = o.wave || 0, t = o.t || 0;
  for (let i = 0; i < n; i++) {
    const i0 = Math.max(0, i - 1), i1 = Math.min(n - 1, i + 1);
    let dx = tr[i1 * 2] - tr[i0 * 2], dy = tr[i1 * 2 + 1] - tr[i0 * 2 + 1];
    const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
    const f = i / (n - 1), ww = w * Math.pow(f, o.taper ?? 0.9) * (o.flick ? 1 + o.flick * Math.sin(f * 11 + t * 23) : 1);
    const off = wave ? Math.sin(f * wave + t * (o.speed || 12)) * (o.amp || 3) * (1 - f * 0.6) : 0;
    const cx = tr[i * 2] - dy * off, cy = tr[i * 2 + 1] + dx * off;
    L[i * 2] = cx - dy * ww; L[i * 2 + 1] = cy + dx * ww; R[i * 2] = cx + dy * ww; R[i * 2 + 1] = cy - dx * ww;
  }
  ctx.beginPath(); ctx.moveTo(L[0], L[1]);
  for (let i = 1; i < n; i++) ctx.lineTo(L[i * 2], L[i * 2 + 1]);
  for (let i = n - 1; i >= 0; i--) ctx.lineTo(R[i * 2], R[i * 2 + 1]);
  ctx.closePath();
  const g = ctx.createLinearGradient(tr[0], tr[1], tr[n * 2 - 2], tr[n * 2 - 1]), A = a * (o.add === false ? 1 : K.addK);
  g.addColorStop(0, rgba(col, 0)); g.addColorStop(o.mid ?? 0.55, rgba(col, A * (o.midA ?? 0.45))); g.addColorStop(1, rgba(col, A));
  ctx.globalAlpha = 1; ctx.fillStyle = g; ctx.fill();
}
const TRAIL = { arrow: 9, bullet: 7, fireball: 11, bomb: 12, bonespear: 14, crow: 8, note: 14, starfall: 18, shuriken: 9, knife: 9, cannon: 16, meteor: 13, rang: 10, arrowrain: 6, leap: 16, supernova: 0 };
// a trail is at most 110 world px long (a meteor's 260: its burning wake is the point), trimmed from its tail; a jump of
// more than 70 px in one frame (a slow phone frame, a shot re-aimed) starts it afresh, never a straight laser across the field
const TRAIL_MAX = { meteor: 260 };
function track(s, x, y) {
  const tr = s._tr || (s._tr = []), n = TRAIL[s.kind] || 8, l = tr.length;
  if (l && Math.hypot(tr[l - 2] - x, tr[l - 1] - y) > 70 && s.kind !== 'meteor') tr.length = 0;
  if (!tr.length || Math.abs(tr[tr.length - 2] - x) + Math.abs(tr[tr.length - 1] - y) > 0.5) {
    tr.push(x, y); if (tr.length > n * 2) tr.splice(0, 2);
    const max = TRAIL_MAX[s.kind] || 110;
    let len = 0;
    for (let i = tr.length - 2; i >= 2; i -= 2) { len += Math.hypot(tr[i] - tr[i - 2], tr[i + 1] - tr[i - 1]); if (len > max) { tr.splice(0, i - 2); break; } }
  }
  return tr;
}
// a shot's trail lingers a moment after it lands
const ghosts = [];
function ghost(s) {
  if (!s._tr || s._tr.length < 4 || !s._look) return;
  if (ghosts.length > 40) ghosts.shift();
  ghosts.push({ tr: s._tr, look: s._look, t: 0, dur: s.kind === 'meteor' || s.kind === 'starfall' ? 0.3 : 0.14 });
}

// ---------------------------------------------------------------- how each kind is drawn
// a shot's colour: its hero's weapon element when that is not plain steel (an enchanted bow looses fire), else the kit's
const ench = new WeakMap();
function enchantOf(u) {
  if (!u?.def) return null;
  let e = ench.get(u.def);
  if (e === undefined) { const el = u.def.look?.element; e = el && el !== 'phys' && el !== u.def.kit?.el ? EL(el) : null; ench.set(u.def, e); }
  return e;
}
function flightOf(s) {
  // where a straight shot is (world px) with its arc lift, and its screen heading; it leaves from the piece in the hand
  // (o, the gap to the sim's start, closing as it flies: a straight line from the tip to the foe)
  const e = clamp(s.t / s.dur, 0, 1), tx = s.tx ?? s.m.x, ty = s.ty ?? s.m.y, tz = s.tz ?? s.m.z;
  let [ax, ay] = P(s.sx, s.sy, s.sz);
  const o = (s._o ??= s.u ? originOf(s, ax, ay) : Z0), r = 1 - e;
  ax += o[0]; ay += o[1];
  const [bx, by] = P(tx, ty, tz), d = Math.hypot(bx - ax, by - ay);
  const H = s.kind === 'arrow' ? Math.min(44, 6 + d * 0.16) : s.kind === 'knife' || s.kind === 'shuriken' ? Math.min(14, d * 0.05) : 0;
  const [x, y] = P(s.x, s.y, s.z), lift = H * Math.sin(e * Math.PI);
  return { x: x + o[0] * r, y: y + o[1] * r - lift, a: Math.atan2(by - ay - H * Math.PI * Math.cos(e * Math.PI), bx - ax), e, d, ox: o[0] * r, oy: o[1] * r };
}
let live = new Set();
let lastLive = new Set();
export function drawShots(ctx, b, t) {
  live.clear();
  const op = ctx.globalCompositeOperation;
  for (const s of b.shots) {
    if (s.kind === 'cut' && s.t >= 0) { slash(ctx, s); continue; }
    if (s.t < 0 || s.kind === 'bolt' || s.kind === 'cut' || s.kind === 'rang') continue;
    live.add(s);
    switch (s.kind) {
      case 'arrowrain': case 'meteor': case 'supernova': case 'cannon': fallen(ctx, s, t); break;
      case 'leap': leapTrail(ctx, s, t); break;
      default: flying(ctx, s, t);
    }
    ctx.globalCompositeOperation = op; ctx.globalAlpha = 1;
  }
  for (const s of b.shots) if (s.kind === 'rang' && s.t >= 0) { live.add(s); rang(ctx, s, t); ctx.globalCompositeOperation = op; ctx.globalAlpha = 1; }
  for (const s of lastLive) if (!live.has(s)) ghost(s);
  [lastLive, live] = [new Set(live), lastLive];
  EM = 0;
  // trails of the shots that landed, fading
  ctx.globalCompositeOperation = 'lighter';
  for (let i = ghosts.length - 1; i >= 0; i--) {
    const g = ghosts[i], f = 1 - g.t / g.dur;
    if (f <= 0) { ghosts.splice(i, 1); continue; }
    for (const [w, col, a, o] of g.look) ribbon(ctx, g.tr, w, col, a * f, o);
  }
  ctx.globalCompositeOperation = op; ctx.globalAlpha = 1;
}
/**
 * What the falling shots mark on the floor (the target's rings, the shadows of what is coming down), drawn in the ground
 * pass before the bodies: a mark on a foe queued behind a hero's post lies under him, never across his chest.
 */
export function drawMarks(ctx, b, t) {
  const op = ctx.globalCompositeOperation;
  for (const s of b.shots) {
    if (s.t < 0) continue;
    const k = clamp(s.t / s.dur, 0, 1), [gx, gy] = P(s.x, s.y, s.z);
    switch (s.kind) {
      case 'arrowrain':
        for (const [dx, dy, dk] of SHEAF) { const f = Math.pow(clamp(k + dk, 0, 1), 1.25); if (f < 1) shadowAt(ctx, gx + dx, gy + dy, 2 + 3 * f, 0.22 * f); }
        break;
      case 'cannon': {
        const u = s.u, g = s._g || (s._g = muzzleOf(u, s)), [ux] = P(g.x, g.y, g.z), [, fy] = P(g.x, g.y, u.z);
        target(ctx, gx, gy, (s.splash || 1) * K.R2PX, '#ff7a30', k, t);
        shadowAt(ctx, lerp(ux, gx, k), lerp(fy, gy, k), 4 + 5 * k, 0.3);
        break;
      }
      case 'meteor': {   // its shadow tightening and darkening as it comes (1.4R to 0.5R), the rune ring, its light growing
        const f = k * k * 0.55 + k * 0.45, SR = (s.splash || 1.6) * K.R2PX;
        ctx.globalCompositeOperation = 'source-over'; K.floorGlow(ctx, gx, gy, SR * (1.4 - 0.9 * f), '#0a0302', 0.15 + 0.35 * f);
        target(ctx, gx, gy, SR, '#ff5a18', k, t);
        ctx.globalCompositeOperation = 'lighter'; K.floorGlow(ctx, gx, gy, SR * (0.4 + 0.8 * f), '#ff6a18', 0.15 + 0.4 * f);
        break;
      }
      case 'supernova': {
        const R = (s.splash || 2.2) * K.R2PX;
        ctx.globalCompositeOperation = 'source-over'; K.floorGlow(ctx, gx, gy, R * 1.1, '#06020c', 0.35 * k);
        target(ctx, gx, gy, R, '#7a6aff', k, t, true);   // blue-violet and thin: violet in light over lava turns pink
        break;
      }
    }
    ctx.globalCompositeOperation = op; ctx.globalAlpha = 1;
  }
}
// motes shed in flight are spawned while drawing, but at the rate of the battle's clock: none while it is paused,
// as many at 30 fps as at 120
let EM = 0;
const em = (p) => Math.random() < p * EM;
export function updateShots(dt) { for (const g of ghosts) g.t += dt; EM = Math.min(3, EM + dt * 60); }
export function clearShots() { ghosts.length = 0; lastLive.clear(); live.clear(); }

function flying(ctx, s, t) {
  const { x, y, a, e, ox, oy } = flightOf(s), tr = track(s, x, y), col = enchantOf(s.u), k = s.kind, at = (dz = 0) => W(s.x, s.y, s.z + dz, ox, -oy);   // at: where it is drawn, for what it sheds
  ctx.globalCompositeOperation = 'lighter';
  switch (k) {
    case 'arrow': {
      s._look = [[col ? 2.6 : 1.3, col || '#f4f0e8', col ? 0.75 : 0.42, { taper: 1.2 }]];
      if (col) s._look.unshift([6, col, 0.3, { taper: 1 }]);
      for (const l of s._look) ribbon(ctx, tr, ...l);
      if (col) { K.glow(ctx, x, y, 9, col, 0.6); if (em(0.5)) K.mote({ k: 'ember', ...W(s.x, s.y, s.z, ox, P(s.x, s.y, s.z)[1] - y), vz: rand(-0.5, 0.5), life: 0.3, size: 1.6, col }); }
      ctx.globalCompositeOperation = 'source-over'; put(ctx, ARROW(), x, y, a, 0.92);
      if (col) { ctx.globalCompositeOperation = 'lighter'; K.hot(ctx, x + Math.cos(a) * 10, y + Math.sin(a) * 10, 3.2, '#ffffff', 0.8); }
      break;
    }
    case 'bullet': {
      s._look = [[3.4, '#ff8a28', 0.5, { taper: 1.4 }], [1.2, '#fff2c0', 0.95, { taper: 1.6 }]];
      for (const l of s._look) ribbon(ctx, tr, ...l);
      K.streak(ctx, x - Math.cos(a) * 6, y - Math.sin(a) * 6, 20, 1.1, '#ffd080', 1, a);
      K.glow(ctx, x, y, 7, '#ff9a40', 0.8); K.hot(ctx, x, y, 2.6, '#ffffff', 1);
      break;
    }
    case 'fireball': {
      // a roiling ball: a white-hot core, tongues streaming back from it, a long fire tail over a smoke wake, embers shed
      s._look = [[8, '#c8320c', 0.45, { taper: 0.8, flick: 0.25, t }], [4.6, '#ff8a20', 0.8, { taper: 1, flick: 0.2, t }], [1.8, '#ffe8a0', 0.95, { taper: 1.3 }]];
      if (em(0.55)) K.mote({ k: 'puff', ...at(0.1), vz: rand(0.4, 1), drag: 1.2, life: rand(0.5, 0.8), size: 3, size1: 7, col: '#3a2a24', alpha: 0.35, v: (rand(4) | 0) });
      for (const l of s._look) ribbon(ctx, tr, ...l);
      if (em(0.6)) K.mote({ k: 'spark', ...at(), vx: rand(-1.2, 1.2), vy: rand(-1.2, 1.2), vz: rand(0.5, 3), g: 6, drag: 1.4, life: rand(0.25, 0.5), size: 1.3, col: '#ff9a30', head: '#ffe0a0' });
      // still in the caster's hand (within 0.7 tile of him): its glow and hot heart at 0.45 and no white, so it never
      // burns a hole in his robe as it leaves
      const lk = s.u ? 0.45 + 0.55 * clamp(Math.hypot(s.x - s.u.x, s.y - s.u.y) / 0.7, 0, 1) : 1;
      { const [fx, fy] = P(s.x, s.y, s.z - 1.1 * (1 - e) - 0.7 * e); K.floorGlow(ctx, fx + ox, fy, 16, '#ff6a18', 0.35); }
      K.glow(ctx, x, y, 24, '#ff6a18', 0.75 * lk);
      const back = a + Math.PI;
      for (let i = 0; i < 3; i++) {   // tongues licking back along the flight
        const fl = 0.75 + 0.25 * Math.sin(t * 31 + i * 2.3), ang = back + (i - 1) * 0.42 + Math.sin(t * 17 + i) * 0.12;
        const T = ctx.getTransform(); ctx.translate(x, y); ctx.rotate(ang + Math.PI / 2); ctx.globalAlpha = 0.85 * K.addK;
        ctx.drawImage(K.tongueSprite(i === 1 ? '#ffb040' : '#ff6a1c', i), -5, -18 * fl, 10, 22 * fl); ctx.setTransform(T);
      }
      for (let i = 0; i < 4; i++) { const q = t * 13 + i * 1.57; K.hot(ctx, x + Math.cos(q) * 3.4, y + Math.sin(q) * 2.6, 8.5 * (0.7 + 0.3 * lk), i % 2 ? '#ff7a20' : '#ffb040', 0.9 * lk); }   // a roiling ball (smaller and fainter at the hand)
      K.hot(ctx, x, y, 11, '#ffc860', 0.85 * lk); K.hot(ctx, x, y, 5.5, lk < 1 ? '#ffe0a0' : '#ffffff', lk);
      break;
    }
    case 'bomb': {
      const [gx, gy] = P(s.x, s.y, s.sz - 1.1 + (s.tz - 0.7 - s.sz + 1.1) * e);
      shadowAt(ctx, gx + ox, gy, 7);
      s._look = [[2.4, '#a8a098', 0.22, { taper: 1, add: false }]];
      if (em(0.5)) K.mote({ k: 'puff', ...at(), vz: 0.6, drag: 1, life: 0.6, size: 2, size1: 5, col: '#8a8078', alpha: 0.3, v: (rand(4) | 0) });
      ctx.globalCompositeOperation = 'source-over'; put(ctx, BALL(false), x, y, t * 9);
      fuse(ctx, x + Math.cos(t * 9 - Math.PI / 2) * 5.5, y + Math.sin(t * 9 - Math.PI / 2) * 5.5, t);
      break;
    }
    case 'bonespear': {
      s._look = [[6.5, '#6a30c0', 0.55, { taper: 0.8, wave: 7, amp: 2.6, t }], [3.2, '#c090ff', 0.7, { taper: 1, wave: 7, amp: -2.2, t }], [1.1, '#f4ecff', 0.9, { taper: 1.4 }]];
      for (const l of s._look) ribbon(ctx, tr, ...l);
      if (em(0.5)) K.mote({ k: 'ember', ...W(s.x + rand(-0.1, 0.1), s.y + rand(-0.1, 0.1), s.z + rand(-0.2, 0.2), ox, -oy), vz: rand(0.2, 1.2), life: rand(0.3, 0.6), size: 1.8, col: '#9a60ff' });
      K.glow(ctx, x, y, 14, '#5a20b0', 0.5);
      ctx.globalCompositeOperation = 'source-over'; put(ctx, BONE(), x, y, a, 0.95);
      ctx.globalCompositeOperation = 'lighter'; K.hot(ctx, x + Math.cos(a) * 14, y + Math.sin(a) * 14, 3.5, '#e0c0ff', 0.8);
      break;
    }
    case 'crow': {
      // one of VELSCOUR's ravens, flapping, with a venom-green wake
      const flap = Math.sin(t * 22 + s.sx * 7), yy = y - 4 + flap * 1.2;
      s._look = [[3.6, '#7ad040', 0.35, { taper: 1, wave: 5, amp: 2, t }]];
      ribbon(ctx, tr, ...s._look[0]);
      if (em(0.4)) K.mote({ k: 'puff', ...at(), vz: 0.3, drag: 2, life: 0.5, size: 2, size1: 5, col: '#7ad040', alpha: 0.35, add: true, v: (rand(4) | 0) });
      ctx.globalCompositeOperation = 'source-over';
      drawCrow(ctx, x, yy, a, t + s.sx);
      ctx.globalCompositeOperation = 'lighter'; K.glow(ctx, x, yy, 12, '#7ad040', 0.35);
      break;
    }
    case 'note': {
      const bob = Math.sin(t * 9 + s.sx * 3) * 3, gy = y + bob;
      s._look = [[3.2, '#ff6a9a', 0.5, { taper: 0.8, wave: 9, amp: 3.5, t, speed: 8 }], [1, '#ffe0ec', 0.8, { taper: 1, wave: 9, amp: 3.5, t, speed: 8 }]];
      for (const l of s._look) ribbon(ctx, tr, ...l);
      if (em(0.35)) K.mote({ k: 'ember', ...at(0.3), vz: rand(0.3, 1.2), life: 0.5, size: 1.4, col: chance(0.5) ? '#ffe080' : '#ff8ab0' });
      K.glow(ctx, x, gy, 18, '#ff5a8a', 0.6);
      ctx.globalCompositeOperation = 'source-over'; put(ctx, GLYPH(Math.floor(t * 3 + s.sx) % 2 ? '♪' : '♫'), x, gy, Math.sin(t * 5) * 0.25, 1.6);
      break;
    }
    case 'starfall': starfall(ctx, s, t); break;
    case 'shuriken': {
      s._look = [[3, '#8a7aff', 0.4, { taper: 1.2 }], [0.8, '#e8e4ff', 0.7, { taper: 1.5 }]];
      for (const l of s._look) ribbon(ctx, tr, ...l);
      K.glow(ctx, x, y, 16, '#7a6aff', 0.5);
      ctx.fillStyle = 'rgba(220,214,255,0.35)'; ctx.globalAlpha = K.addK; ctx.beginPath(); ctx.ellipse(x, y, 8, 8 * 0.6, 0, 0, TAU); ctx.fill();   // the blur of its spin
      ctx.globalCompositeOperation = 'source-over';
      const n = tr.length / 2;   // two ghosts behind it
      for (let i = 1; i <= 2 && n > i; i++) { ctx.globalAlpha = 0.28 / i; put(ctx, SHURIKEN(), tr[(n - 1 - i) * 2], tr[(n - 1 - i) * 2 + 1], t * 30 - i * 0.7, 1.15, 0.6); }
      ctx.globalAlpha = 1; put(ctx, SHURIKEN(), x, y, t * 30, 1.2, 0.6);
      ctx.globalCompositeOperation = 'lighter'; K.hot(ctx, x, y, 3, '#ffffff', 0.7);
      break;
    }
    case 'knife': {
      s._look = [[4.2, '#c01828', 0.5, { taper: 1 }], [1.2, '#ffc0c8', 0.85, { taper: 1.4 }]];
      for (const l of s._look) ribbon(ctx, tr, ...l);
      ctx.globalCompositeOperation = 'source-over'; put(ctx, KNIFE(), x, y, a, 1.05);
      ctx.globalCompositeOperation = 'lighter'; K.hot(ctx, x + Math.cos(a) * 7, y + Math.sin(a) * 7, 2.4, '#ffffff', 0.9);
      break;
    }
    default: K.glow(ctx, x, y, 10, EL(s.el), 0.8); K.hot(ctx, x, y, 3, '#ffffff', 1);
  }
}
// the Shadowstar's cuts: an X of two crescent blades across each foe as she passes, thick in the middle and sharp at the
// tips, a white edge on each, a violet mist behind it
function slash(ctx, s) {
  const k = clamp(s.t / 0.2, 0, 1), [x, y] = P(s.m.x, s.m.y, s.m.z, 22), f = 1 - k, r = 21 + 11 * K.easeOut3(k);
  ctx.globalCompositeOperation = 'lighter';
  K.glow(ctx, x, y, 32, '#5a3aff', 0.55 * f);
  for (const [a, d] of [[-0.6, 1], [0.6 + Math.PI, -1]]) {
    const T = ctx.getTransform(); ctx.translate(x, y); ctx.rotate(a); ctx.scale(1, 0.4);
    const a0 = -1.2 * d, a1 = a0 + 2.4 * d * Math.min(1, k * 3);
    crescent(ctx, r, a0, a1, 9 * f + 2, '#9a8aff', f * K.addK);
    crescent(ctx, r + 1.5, a0 + 0.15 * d, a1 - 0.15 * d, 2.2, '#ffffff', f);
    ctx.setTransform(T);
  }
  if (k < 0.3) K.hot(ctx, x, y, 8, '#ffffff', 1 - k / 0.3);
  ctx.globalAlpha = 1;
}
/** a blade of light along a circle of radius r from angle a0 to a1, w px thick at its middle, sharp at both ends */
function crescent(ctx, r, a0, a1, w, col, a) {
  if (Math.abs(a1 - a0) < 0.05 || a <= 0.01) return;
  const n = 14; ctx.beginPath();
  for (let i = 0; i <= n; i++) { const q = i / n, ang = a0 + (a1 - a0) * q, rr = r + w * Math.sin(q * Math.PI) * 0.6; ctx.lineTo(Math.cos(ang) * rr, Math.sin(ang) * rr); }
  for (let i = n; i >= 0; i--) { const q = i / n, ang = a0 + (a1 - a0) * q, rr = r - w * Math.sin(q * Math.PI) * 0.4; ctx.lineTo(Math.cos(ang) * rr, Math.sin(ang) * rr); }
  ctx.closePath(); ctx.globalAlpha = Math.min(1, a); ctx.fillStyle = col; ctx.fill();
}
function shadowAt(ctx, x, y, r, a = 0.35) { const op = ctx.globalCompositeOperation; ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = a; ctx.fillStyle = '#000'; ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.45, 0, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; ctx.globalCompositeOperation = op; }
function fuse(ctx, x, y, t) {
  ctx.globalCompositeOperation = 'lighter';
  const f = 0.7 + 0.3 * Math.sin(t * 53);
  K.glow(ctx, x, y, 7 * f, '#ff9a30', 0.9); K.star(ctx, x, y, 6 * f, '#ffd080', 0.9, t * 7); K.hot(ctx, x, y, 1.8, '#ffffff', 1);
}
/** a raven in flight at (x, y), heading a, h px tall (the Witch's crows, her Murder's flock) */
export function drawCrow(ctx, x, y, a, t, h = 22, alpha = 1) {
  // (fading in or out, the rim goes as alpha cubed: under a half-faded black body a full rim read as a pale green bird)
  const flip = Math.cos(a) < 0, o = { state: 'fly', t, fps: 14, flip, tint: '#7ad040', alpha: 0.5 * alpha * alpha * alpha }, op = ctx.globalCompositeOperation;   // VELSCOUR's sheets face right
  ctx.globalCompositeOperation = 'lighter';   // a rim of venom green, so black wings read on dark ground
  for (const [ox, oy] of [[-1.2, 0], [1.2, 0], [0, -1.2], [0, 1.2]]) drawSummon(ctx, 'raven', x + ox, y + h * 0.5 + oy, h, o);
  ctx.globalCompositeOperation = op;
  if (!drawSummon(ctx, 'raven', x, y + h * 0.5, h, { state: 'fly', t, fps: 14, flip, alpha })) { ctx.globalAlpha = alpha; put(ctx, crowSprite(), x, y, 0, flip ? -1.4 : 1.4); ctx.globalAlpha = 1; }
}
const crowSprite = () => sprite('crow', 14, 8, (x) => { x.fillStyle = '#141014'; x.beginPath(); x.moveTo(-6, 0); x.lineTo(0, -3.5); x.lineTo(3, 0); x.lineTo(0, 1.2); x.closePath(); x.fill(); x.beginPath(); x.ellipse(1, 0, 4, 2, 0, 0, TAU); x.fill(); x.fillStyle = '#9ac84a'; x.fillRect(3, -1, 1.5, 1.5); });

// the Astronomer's star: it drops out of the sky onto its mark on a long comet tail, turning and throwing glitter
function starfall(ctx, s, t) {
  const e = clamp(s.t / s.dur, 0, 1), f = e * e * (0.6 + 0.4 * e), tx = s.tx ?? s.m.x, ty = s.ty ?? s.m.y, tz = s.tz ?? s.m.z;
  const [gx, gy] = P(tx, ty, tz - 0.6), x = gx + 70 * (1 - f), y = gy - 230 * (1 - f), tr = track(s, x, y);
  s._look = [[9, '#5a3ad0', 0.35, { taper: 0.7 }], [4.5, '#b09aff', 0.75, { taper: 0.9 }], [1.4, '#ffffff', 0.95, { taper: 1.3 }]];
  ctx.globalCompositeOperation = 'lighter';
  K.floorGlow(ctx, gx, gy, 10 + 16 * f, '#8a6aff', 0.25 + 0.35 * f);
  K.ring(ctx, gx, gy, 22 * (1 - f) + 8, '#c8b8ff', 0.5 * f);
  for (const l of s._look) ribbon(ctx, tr, ...l);
  if (em(0.7)) K.mote({ k: 'ember', ...W(tx, ty, tz - 0.6, x - gx, gy - y), vx: rand(-0.6, 0.6), vy: rand(-0.6, 0.6), vz: rand(-1, 0.5), life: rand(0.3, 0.7), size: rand(1, 2), col: chance(0.5) ? '#ffffff' : '#c8b0ff' });
  K.glow(ctx, x, y, 20, '#7a5aff', 0.6); K.star(ctx, x, y, 15, '#e0d8ff', 0.95, t * 4); K.star(ctx, x, y, 9, '#ffffff', 0.8, -t * 3 + 0.4); K.hot(ctx, x, y, 4, '#ffffff', 1);
}
const SHEAF = [[0, 0, 0], [-11, 5, -0.12], [10, 4, 0.08]];
// shots that fall from the sky onto a spot: the volley's arrows, meteors, the Gunner's cannonballs, the Supernova
function fallen(ctx, s, t) {
  const k = clamp(s.t / s.dur, 0, 1), [gx, gy] = P(s.x, s.y, s.z);
  switch (s.kind) {
    case 'arrowrain': {
      // a sheaf of three arrows to each shot, dropping steeply on white streaks
      const a = Math.atan2(190, 56), tr = track(s, gx - 56 * (1 - Math.pow(k, 1.25)), gy - 8 - 190 * (1 - Math.pow(k, 1.25)));
      s._look = [[1.6, '#f4f0e0', 0.55, { taper: 1.2 }]];
      ctx.globalCompositeOperation = 'lighter'; ribbon(ctx, tr, ...s._look[0]);
      for (const [dx, dy, dk] of SHEAF) {
        const f = Math.pow(clamp(k + dk, 0, 1), 1.25), x = gx + dx - 56 * (1 - f), y = gy + dy - 8 - 190 * (1 - f);
        if (f >= 1) continue;
        ctx.globalCompositeOperation = 'lighter'; K.streak(ctx, x - Math.cos(a) * 16, y - Math.sin(a) * 16, 22, 1, '#ffffff', 0.6, a);
        ctx.globalCompositeOperation = 'source-over'; put(ctx, ARROW(), x, y, a, 1);
      }
      break;
    }
    case 'cannon': {
      // a cannonball lobbed from the Gunner's emplacement on a high arc, smoking, its mark burning on the ground
      const u = s.u, g = s._g || (s._g = muzzleOf(u, s)), [ux, uy] = P(g.x, g.y, g.z), [, fy] = P(g.x, g.y, u.z), x = lerp(ux, gx, k), H = 90 + Math.hypot(gx - ux, gy - uy) * 0.35, y = lerp(uy, gy - 4, k) - H * 4 * k * (1 - k);
      const tr = track(s, x, y); s._look = [[4, '#c8c0b8', 0.2, { taper: 0.8, add: false }]];
      ctx.globalCompositeOperation = 'source-over'; ribbon(ctx, tr, ...s._look[0]);
      if (em(0.7)) K.mote({ k: 'puff', ...W(lerp(g.x, s.x, k), lerp(g.y, s.y, k), lerp(u.z, s.z, k), 0, lerp(fy, gy, k) - y), vz: 0.4, drag: 1.5, life: 0.7, size: 2.5, size1: 6, col: '#8a8078', alpha: 0.3, v: (rand(4) | 0) });
      put(ctx, BALL(true), x, y, t * 6);
      ctx.globalCompositeOperation = 'lighter'; K.glow(ctx, x, y, 8, '#ff9a40', 0.35);
      break;
    }
    case 'meteor': {
      // a burning boulder out of a torn sky: a ribbon of fire twice its width, a smoke wake, embers, its light growing
      // on the ground and a rune ring marking where it will fall
      const f = k * k * 0.55 + k * 0.45, x = gx + 130 * (1 - f), y = gy - 14 - 300 * (1 - f), tr = track(s, x, y), a = Math.atan2(300, -130);
      s._look = [[22, '#8a1a04', 0.35, { taper: 1.5, flick: 0.3, t, mid: 0.7, midA: 0.25 }], [14, '#ff5a10', 0.6, { taper: 1.7, flick: 0.3, t, mid: 0.7, midA: 0.3 }], [8, '#ffb040', 0.9, { taper: 2 }], [3, '#fff4d0', 1, { taper: 2.4 }]];
      // (its shadow, the rune ring and its light on the mark: drawMarks, in the ground pass)
      ctx.globalCompositeOperation = 'lighter';
      if (em(K.low ? 0.5 : 1)) {
        K.mote({ k: 'puff', ...W(s.x, s.y, s.z, x - gx, gy - y), vx: rand(-0.3, 0.3), vy: rand(-0.3, 0.3), vz: rand(0.2, 0.8), drag: 1.2, life: rand(0.8, 1.3), size: 7, size1: 16, col: '#2a1a14', alpha: 0.4, v: (rand(4) | 0) });
        K.mote({ k: 'spark', ...W(s.x, s.y, s.z, x - gx, gy - y), vx: rand(-2, 2), vy: rand(-2, 2), vz: rand(-1, 3), g: 4, drag: 1, life: rand(0.3, 0.6), size: 1.8, col: '#ff9a30', head: '#ffe0a0' });
      }
      for (const l of s._look) ribbon(ctx, tr, ...l);
      K.glow(ctx, x, y, 44, '#ff5a10', 0.55); K.glow(ctx, x, y, 24, '#ffb040', 0.7);
      // a short tail of flame licking back off it (under the rock), the rock, then its leading edge burning: a hot rim on
      // the side it falls toward (down and left), so it reads as a boulder ploughing through the air, not a gem
      const bx = -Math.cos(a), by = -Math.sin(a);
      for (let i = 0; i < 4; i++) { const l = 26 + 10 * Math.sin(t * 23 + i * 1.7), off = 10 + i * 3, ox = x + bx * off + by * (i - 1.5) * 5, oy = y + by * off - bx * (i - 1.5) * 5; ctx.globalAlpha = 0.65 * K.addK; const T = ctx.getTransform(); ctx.translate(ox, oy); ctx.rotate(Math.atan2(bx, -by)); ctx.drawImage(K.tongueSprite(i % 2 ? '#ff7a20' : '#ffb040', i % 3), -6, -l, 12, l); ctx.setTransform(T); }   // (a tongue's tip is its top)
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; put(ctx, ROCK(), x, y, t * 2.6, 1.7);
      ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
      for (const [w, col, al] of [[5, '#ff7a20', 0.55], [2.2, '#ffd890', 0.9]]) { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.globalAlpha = al * K.addK; ctx.beginPath(); ctx.arc(x, y, 19, a - 1.05, a + 1.05); ctx.stroke(); }
      K.hot(ctx, x + Math.cos(a) * 15, y + Math.sin(a) * 15, 9, '#ffd080', 0.6);
      break;
    }
    case 'supernova': supernova(ctx, s, t, gx, gy, k); break;
  }
}
/**
 * Where the Gunner's cannon stands: beside him on the foe's side and a step nearer the camera, its carriage clear of his
 * figure (its back 25 px from his middle), its barrel along the aim (VELSCOUR's sheet faces right: flipped for a foe on
 * the left). So nothing it fires crosses him. H: the cannon's height, px.
 */
export function gunSpot(u, w, H = 60) {
  const sx = w && w !== u ? (w.x - u.x) - (w.y - u.y) : 0, side = sx > 0.05 ? 1 : sx < -0.05 ? -1 : (u.face || 1);
  const px = side * (0.4 * H + 24), py = 12;   // screen px from his feet
  const x = u.x + (px / 32 + py / 16) / 2, y = u.y + (py / 16 - px / 32) / 2;
  return { x, y, side, muzzle: W(x, y, u.z, side * 0.6 * H, 0.7 * H) };
}
/** where the Gunner's cannon is firing from: the gun its Cannonade hauled up (battle/skillart.js), else where it would be */
function muzzleOf(u, s) {
  const g = u._gun;
  return g && g.until > performance.now() ? g : gunSpot(u, s).muzzle;
}
/** a marked spot: a ring of runes turning and closing in as the blow nears, a pulsing centre */
function target(ctx, x, y, R, col, k, t, fine = false) {   // fine: thin 1 px rings at 0.3 and a faint centre (a wide mark)
  ctx.globalCompositeOperation = 'lighter';
  const r = R * (1.25 - 0.3 * k), a = fine ? 0.3 : 0.35 + 0.45 * k;
  if (fine) { ctx.strokeStyle = col; ctx.lineWidth = 1; for (const [rr, al] of [[r, a], [r * 0.62, a * 0.6]]) { ctx.globalAlpha = al * K.addK; ctx.beginPath(); ctx.ellipse(x, y, rr * 0.92, rr * 0.92 * K.ISO, 0, 0, TAU); ctx.stroke(); } }
  else { K.ring(ctx, x, y, r, col, a); K.ring(ctx, x, y, r * 0.62, col, a * 0.6); }
  ctx.strokeStyle = col; ctx.lineWidth = fine ? 1 : 1.2; ctx.globalAlpha = a * K.addK;
  for (let i = 0; i < 8; i++) { const q = t * 1.6 + i * TAU / 8; ctx.beginPath(); ctx.moveTo(x + Math.cos(q) * r * 0.7, y + Math.sin(q) * r * 0.7 * K.ISO); ctx.lineTo(x + Math.cos(q + 0.18) * r * 0.86, y + Math.sin(q + 0.18) * r * 0.86 * K.ISO); ctx.stroke(); }
  K.floorGlow(ctx, x, y, r * 0.3, col, (fine ? 0.12 + 0.03 * Math.sin(t * 14) : 0.2 + 0.1 * Math.sin(t * 14)) * k);
  ctx.globalAlpha = 1;
}
// the Supernova: a star kindles over the crowd and swallows the light around it, an accretion disc whirling faster and
// tighter as motes stream in, then it falls in on itself (the impact: an implosion and an arcane blast)
function supernova(ctx, s, t, gx, gy, k) {
  const R = (s.splash || 2.2) * K.R2PX, cy = gy - 74 - 30 * (1 - k), core = 10 + 22 * k, spin = t * (3 + k * 9);
  ctx.globalCompositeOperation = 'source-over';
  K.glow(ctx, gx, cy, core * 3.4, '#05010a', 0.7 * Math.min(1, k * 2));   // the dark it drinks
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 3; i++) {   // the disc: three tilted arcs, thinning as they tighten
    const rr = core * (2.6 - i * 0.45) * (1.3 - 0.3 * k);
    ctx.strokeStyle = i ? '#9a88ff' : '#e4e0ff'; ctx.lineWidth = (2.4 - i * 0.7) * (0.6 + k * 0.5); ctx.globalAlpha = (0.5 + 0.4 * k) * K.addK * (i ? 0.7 : 0.8);
    ctx.beginPath(); ctx.ellipse(gx, cy, rr, rr * 0.3, -0.25, spin + i * 2.1, spin + i * 2.1 + 3.4); ctx.stroke();
  }
  // motes stream in from over the area (never from its sides, across the heroes in front), up and into the star
  if (em(0.9)) { const a = rand(TAU), d = R * rand(0.2, 0.7); K.mote({ k: 'spark', x: s.x + Math.cos(a) * d / 45, y: s.y + Math.sin(a) * d / 45, z: s.z + rand(0.6, 2.4), vx: -Math.cos(a) * d / 45 * 4, vy: -Math.sin(a) * d / 45 * 4, vz: rand(2, 4), g: 0, drag: 0.4, life: rand(0.2, 0.35), size: 1.3, col: '#a898ff', head: '#ffffff' }); }
  K.glow(ctx, gx, cy, core * 2.2, '#6a50ff', 0.5 + 0.3 * k); K.star(ctx, gx, cy, core * 2.4, '#d8d4ff', 0.55 + 0.3 * k, spin * 0.2);
  K.hot(ctx, gx, cy, core * 0.7, '#e0d8ff', 0.9);   // tinted: it burns for the whole fall
  ctx.globalCompositeOperation = 'source-over'; K.glow(ctx, gx, cy, core * 0.45, '#020004', 0.9 * k);   // the hole at its heart
}
// the Dragoon's leap: a lance of blue light drawn along his arc, embers off its edge
function leapTrail(ctx, s, t) {
  const u = s.u, L = u.leap;
  if (!L) return;
  const k = L.t / L.dur, f = k < 0.5 ? k * 2 : 2 - k * 2, [x0, y0] = P(u.x, u.y, u.z), [tx, ty] = P(L.x, L.y, u.z);
  const lift = Math.sin(f * Math.PI / 2) * (L.big ? 90 : 46) * (1 - f * 0.3), x = x0 + (tx - x0) * f, y = y0 + (ty - y0) * f - lift - 40;
  const tr = track(s, x, y);
  s._look = [[L.big ? 11 : 7, '#2a6aff', 0.4, { taper: 0.8 }], [L.big ? 5 : 3.4, '#9ad0ff', 0.8, { taper: 1 }], [1.4, '#ffffff', 0.9, { taper: 1.3 }]];
  ctx.globalCompositeOperation = 'lighter';
  for (const l of s._look) ribbon(ctx, tr, ...l);
  if (L.big && em(0.6)) K.mote({ k: 'ember', x: u.x + (L.x - u.x) * f, y: u.y + (L.y - u.y) * f, z: u.z + (lift + 40) / HZ, vz: rand(-1, 1), life: 0.4, size: 2, col: '#ff9a40' });
}
function rang(ctx, s, t) {
  // it swings out on one side and comes home on the other: a crescent loop
  // (it leaves the hand that holds the blade and comes back to it: the gap to the sim's path, at the hand, closes out there)
  const u = s.u, k = clamp(s.t / s.dur, 0, 1), dx = s.ex - u.x, dy = s.ey - u.y, l = Math.hypot(dx, dy) || 1, off = Math.sin(k * TAU) * 0.5;
  const hp = heldAt(u, 'rang'), [hx, hy] = P(u.x, u.y, u.z + 1), g = 1 - Math.sin(k * Math.PI);
  let [x, y] = P(s.x - dy / l * off, s.y + dx / l * off, u.z + 1);
  if (hp) { x += (hp[0] - hx) * g; y += (hp[1] - hy) * g; }
  const tr = track(s, x, y);
  s._look = [[7, '#1a8a70', 0.35, { taper: 1.4 }], [2.8, '#7af0d0', 0.75, { taper: 1.4 }], [0.9, '#ffffff', 0.8, { taper: 1.6 }]];
  ctx.globalCompositeOperation = 'lighter';
  for (const l of s._look) ribbon(ctx, tr, ...l);
  K.glow(ctx, x, y, 14, '#3ac8a0', 0.45);
  ctx.globalCompositeOperation = 'source-over';
  const n = tr.length / 2;
  for (let i = 2; i <= 4 && n > i; i += 2) { ctx.globalAlpha = 0.22; put(ctx, RANG(), tr[(n - 1 - i) * 2], tr[(n - 1 - i) * 2 + 1], t * 22 - i * 0.5, 1.1, 0.6); }
  ctx.globalAlpha = 1; put(ctx, RANG(), x, y, t * 22, 1.15, 0.6);
}

// ---------------------------------------------------------------- launches and landings
/** the moment a shot leaves the hand: a muzzle flash and smoke, a flare at the staff, feathers off the witch */
export function launch(u, m) {
  // where the shot leaves: the staff's top, the bow, the muzzle (heldAt); before the hero has been drawn, his chest
  const fx = u.def.kit.fx, side = u.face || 1, col = enchantOf(u), p = heldAt(u, fx === 'boomerang' ? 'rang' : fx);
  const w = p ? atW(u, p) : null, hx = w ? w.x : u.x + side * 0.22, hy = w ? w.y : u.y - side * 0.22, z = w ? w.z : u.z, L = (lift) => w ? 0 : lift;
  switch (fx) {
    case 'bullet':
      crossFlare(w ? hx : hx + (m.x - u.x) * 0.1, w ? hy : hy + (m.y - u.y) * 0.1, z, { color: '#ffc060', s: 0.32, dur: 0.08, lift: L(34) });
      if (chance(0.5)) puffs(hx, hy, w ? z + 0.2 : z + 2.1, 1, '#8a8078', 4, { alpha: 0.3, up: 0.5 });
      break;
    case 'arrow': if (col) K.add(new Flick(hx, hy, z, col, L(30))); break;
    case 'fireball': K.add(new Flick(hx, hy, z, '#ff8a30', L(40), 1.2)); break;
    case 'bonespear': K.add(new Flick(hx, hy, z, '#a070ff', L(40))); break;
    case 'starfall': K.add(new Flick(hx, hy, z, '#c8b8ff', L(50), 1.3)); break;
    case 'note': K.add(new Flick(hx, hy, z, '#ff8ab0', L(32))); break;
    case 'chain': if (w) K.add(new Flick(hx, hy, z, '#ffe86a', 0, 0.8)); break;
    case 'crow': shards(hx, hy, w ? z : z + 2.2, 3, ['#1a1418', '#2a2430'], 0.5, { size: 0.8, up: 0.4 }); break;
  }
}
/** a flare at a hero's hand as a spell leaves it */
class Flick {
  constructor(x, y, z, col, lift, s = 1) { Object.assign(this, { x, y, z, col, lift, s, t: 0, dur: 0.2 }); }
  update(dt) { this.t += dt; return this.t < this.dur; }
  draw(ctx) {
    const k = this.t / this.dur, [x, y] = P(this.x, this.y, this.z, this.lift), f = 1 - k;
    ctx.globalCompositeOperation = 'lighter';
    // (its heart tinted, not white: it sits on the hero's own figure for its 0.2 s)
    K.glow(ctx, x, y, 10 * this.s * (0.6 + k), this.col, 0.5 * f); K.star(ctx, x, y, 10 * this.s * (0.5 + k), this.col, 0.8 * f, k * 2); K.hot(ctx, x, y, 3 * this.s, mixHex(this.col, '#ffffff', 0.55), f);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }
}
/** an arrow left standing in the ground where the volley fell, for a breath */
class Stuck {
  constructor(x, y, z) { Object.assign(this, { x, y, z, t: 0, dur: 0.9, a: Math.atan2(190, 56) + rand(-0.15, 0.15) }); }
  update(dt) { this.t += dt; return this.t < this.dur; }
  draw(ctx) {
    const [x, y] = P(this.x, this.y, this.z), f = Math.min(1, (1 - this.t / this.dur) * 3);
    ctx.globalAlpha = f; put(ctx, ARROW(), x - Math.cos(this.a) * 7, y - Math.sin(this.a) * 7, this.a, 0.9); ctx.globalAlpha = 1;
  }
}
/** where a shot hits: e = the sim's impact event { s, x, y, z, r } */
export function impact(e) {
  const s = e.s, col = enchantOf(s.u);
  switch (s.kind) {
    case 'arrow':
      crossFlare(e.x, e.y, e.z - 0.7, { color: col || '#fff4d8', s: 0.32, dur: 0.12, lift: 14 });
      sparks(e.x, e.y, e.z + 0.2, 3, col || '#ffe8c0', 0.6, 0.5);
      if (col) K.add(new Pop(e.x, e.y, e.z - 0.2, col, 0.6));
      break;
    case 'arrowrain':
      puffs(e.x, e.y, e.z, 2, '#8a7a64', 5, { alpha: 0.35, spread: 0.8 });
      sparks(e.x, e.y, e.z + 0.1, 3, '#fff0c0', 0.6, 0.4);
      for (const [dx, dy] of SHEAF) K.add(new Stuck(e.x + (dx / 32 + dy / 16) / 2, e.y + (dy / 16 - dx / 32) / 2, e.z), 'ground');
      break;
    case 'bullet': sparks(e.x, e.y, e.z - 0.2, 4, '#ffc060', 0.8, 0.5); crossFlare(e.x, e.y, e.z - 0.7, { color: '#ffd080', s: 0.26, dur: 0.08, lift: 14 }); break;
    case 'fireball': fireBlast(e.x, e.y, e.z - 0.7, (e.r || 0.8) * 0.8); break;
    case 'bomb': fireBlast(e.x, e.y, e.z - 0.7, (e.r || 1) * 0.95); groundSlam(e.x, e.y, e.z - 0.7, 0.6, { chunks: ['#2a2420', '#3a3028', '#141210'] }); break;
    case 'cannon': fireBlast(e.x, e.y, e.z, (e.r || 1.1) * 0.95); groundSlam(e.x, e.y, e.z, 0.8, { chunks: ['#2a2420', '#3a3028', '#141210'], glow: '#ff7020' }); break;
    case 'bonespear':
      shards(e.x, e.y, e.z - 0.2, 5, ['#f4ead4', '#d8c8a8', '#a89070'], 0.8, { size: 0.7, lit: '#ffffff' });
      K.add(new Pop(e.x, e.y, e.z - 0.2, '#a070ff', 0.8));
      break;
    case 'crow':
      shards(e.x, e.y, e.z - 0.2, 4, ['#141014', '#241c28', '#0a080c'], 0.7, { size: 0.9, long: 2 });
      puffs(e.x, e.y, e.z - 0.4, 2, '#7ad040', 6, { alpha: 0.4, add: true, spread: 0.5 });
      break;
    case 'note': K.add(new Pop(e.x, e.y, e.z - 0.2, '#ff8ab0', 0.9, true)); break;
    case 'starfall':
      crossFlare(e.x, e.y, e.z - 0.7, { color: '#c8a8ff', s: 0.75, lift: 8 }); shockwave(e.x, e.y, e.z - 0.7, (e.r || 1) * 0.9, { color: '#d8c0ff', dur: 0.35, dust: false });
      sparks(e.x, e.y, e.z - 0.5, 10, '#c8b0ff', 1.1); shards(e.x, e.y, e.z - 0.6, 4, ['#ffffff', '#d8c8ff', '#9a80ff'], 0.8, { size: 0.6, add: true });
      K.add(new K.Scorch(e.x, e.y, e.z - 0.7, 0.4, '#1a0a3a', 1.4), 'ground');
      break;
    case 'knife': crossFlare(e.x, e.y, e.z - 1, { color: '#ff4050', s: 0.42, dur: 0.14, lift: 14 }); sparks(e.x, e.y, e.z - 0.4, 4, '#ff3040', 0.8, 0.4); break;
    case 'shuriken': sparks(e.x, e.y, e.z - 0.3, 5, '#c8d8ff', 0.8, 0.5); crossFlare(e.x, e.y, e.z - 0.7, { color: '#b0a0ff', s: 0.34, dur: 0.12, lift: 14 }); break;
    case 'meteor':
      fireBlast(e.x, e.y, e.z, e.r + 0.5, { meteor: true }); groundSlam(e.x, e.y, e.z, e.r + 0.3, { glow: '#ff7020', chunks: ['#2a1a12', '#4a2a1a', '#6a3a1a'] });
      K.add(new Embers(e.x, e.y, e.z, e.r), 'ground');
      break;
    case 'supernova':
      // (the scorch it leaves: violet-black, 0.6 of the area, gone in 0.6 s)
      K.under(new Nova(e.x, e.y, e.z, e.r || 2.2));   // first: its star is the one at full strength (spellfx.js popAt)
      implode(e.x, e.y, e.z, e.r + 0.5, IMPLODE.nova, 24); fireBlast(e.x, e.y, e.z, e.r * 0.5, { pal: NOVA, scorch: [(e.r || 2.2) * 0.6, 0.6, '#120822'] });
      shards(e.x, e.y, e.z + 0.5, 8, ['#b8b0ff', '#a898ff', '#8a78ff'], 1.4, { add: true, size: 0.8 });
      break;
    case 'cut': crossFlare(e.x, e.y, e.z, { color: '#9a8aff', s: 0.9, dur: 0.22 }); sparks(e.x, e.y, e.z + 0.9, 8, '#b8a8ff', 1.1); puffs(e.x, e.y, e.z + 0.4, 2, '#3a2468', 8, { alpha: 0.45 }); break;
    default: sparks(e.x, e.y, e.z + 0.5, 5, EL(s.el), 0.9);
  }
}
const NOVA = { ...PAL.arcane, heart: ['#b4a8ff', '#a898ff', '#8a78ff', '#6a5aff', '#4a3ad0', '#24188a'], spark: '#c8c0ff', light: '#6a5aff', ring: '#d8d0ff', smoke: '#2e2a5a', smokeA: 0.25, floorA: 0.15, core: '#d8ccff' };
/** the Supernova's burst: a white-violet star for a blink, two thin shock rings running out to the edge, embers falling */
class Nova {
  constructor(x, y, z, r) {
    Object.assign(this, { x, y, z, r, t: 0, dur: 0.6, dim: K.popAt(x, y, Math.min(r, 1.2)) });
    for (let i = 0; i < (K.low ? 10 : 18); i++) { const a = rand(TAU), d = rand(0, r); K.mote({ k: 'spark', x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, z: z + rand(2, 4), vx: Math.cos(a) * 0.5, vy: Math.sin(a) * 0.5, vz: rand(-1, 0.5), g: 3, drag: 0.8, life: rand(0.6, 1.1), size: rand(1.2, 2), col: chance(0.5) ? '#a898ff' : '#c8c0ff', head: '#e4e0ff' }); }
  }
  update(dt) { this.t += dt; return this.t < this.dur; }
  // the star in the air (screen for the wide glow: it lifts toward white, never past it); the rings on the floor, in the
  // ground layer under the bodies
  draw(ctx) {
    if (this.t >= 0.14) return;
    const [x, cy] = P(this.x, this.y, this.z, 50), f = 1 - this.t / 0.14, dim = this.dim;
    ctx.globalCompositeOperation = 'screen'; K.glow(ctx, x, cy, 44, '#7a6aff', 0.6 * f);
    ctx.globalCompositeOperation = 'lighter'; K.hot(ctx, x, cy, 18 * (0.6 + 0.4 * f), '#d8ccff', 0.8 * f * dim); K.star(ctx, x, cy, 56, '#d8d4ff', 0.7 * f * dim, this.t * 4);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }
  drawFloor(ctx) {
    const [x, y] = P(this.x, this.y, this.z), R = this.r * K.R2PX;
    ctx.globalCompositeOperation = 'lighter';
    for (const d of [0, 0.1]) {
      const k = (this.t - d) / 0.3;
      if (k <= 0 || k >= 1) continue;
      const r = R * K.easeOut3(k), f = 1 - k;
      ctx.strokeStyle = d ? '#c8c0ff' : '#8a78ff'; ctx.lineWidth = 1.6 * f + 0.6; ctx.globalAlpha = 0.8 * f * K.addK;
      ctx.beginPath(); ctx.ellipse(x, y, r, r * K.ISO, 0, 0, TAU); ctx.stroke();
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }
}
/** a small ring of colour where a spell lands, with glitter (notes: a pink chime) */
class Pop {
  // (on a foe right behind a hero it is half the size and strength: a hit's pop must not ring the hero's chest)
  constructor(x, y, z, col, s = 1, chime = false) { const hb = K.nearHero(x, y, 0.8, true) ? 0.5 : 1; Object.assign(this, { x, y, z, col, s: s * hb, hb, chime, t: 0, dur: 0.32 }); sparks(x, y, z + 0.6, chime ? 6 : 4, col, 0.7 * s, 0.6); }
  update(dt) { this.t += dt; return this.t < this.dur; }
  draw(ctx) {
    const k = this.t / this.dur, f = 1 - k, [x, y] = P(this.x, this.y, this.z, 14);
    ctx.globalCompositeOperation = 'lighter';
    K.glow(ctx, x, y, 16 * this.s, this.col, 0.6 * f * this.hb);
    ctx.strokeStyle = this.col; ctx.lineWidth = 2 * f + 0.5; ctx.globalAlpha = f * K.addK * this.hb; ctx.beginPath(); ctx.ellipse(x, y, (5 + 16 * K.easeOut3(k)) * this.s, (5 + 16 * K.easeOut3(k)) * this.s * (this.chime ? 1 : 0.6), 0, 0, TAU); ctx.stroke();
    if (this.chime) { ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(x, y, (3 + 10 * K.easeOut3(k)) * this.s, (3 + 10 * K.easeOut3(k)) * this.s, 0, 0, TAU); ctx.stroke(); }
    K.hot(ctx, x, y, 4 * this.s, '#ffffff', f * this.hb);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }
}
/** a meteor's crater: the ground glowing, little flames licking up from it, cooling over two seconds */
class Embers {
  constructor(x, y, z, r) { Object.assign(this, { x, y, z, r, t: 0, dur: 2.4 }); }
  update(dt) {
    this.t += dt;
    if (Math.random() < dt * (K.low ? 10 : 22) * (1 - this.t / this.dur)) {
      const a = rand(TAU), d = Math.sqrt(Math.random()) * this.r * 0.8;
      K.mote({ k: 'tongue', x: this.x + Math.cos(a) * d, y: this.y + Math.sin(a) * d, z: this.z, vz: 0.4, drag: 2, life: rand(0.4, 0.7), size: rand(3, 5), size1: rand(8, 12), cols: ['#ffe9a8', '#ffc45a', '#ff9a30', '#f06a1c', '#c8420e', '#8a2608'], v: (rand(3) | 0) });
    }
    return this.t < this.dur;
  }
  draw(ctx) {
    const [x, y] = P(this.x, this.y, this.z), f = 1 - this.t / this.dur;
    ctx.globalCompositeOperation = 'source-over'; K.floorGlow(ctx, x, y, this.r * K.R2PX * 0.9, '#0a0402', 0.55 * Math.min(1, f * 2));
    ctx.globalCompositeOperation = 'lighter'; K.floorGlow(ctx, x, y, this.r * K.R2PX * 0.75, '#ff4a10', 0.45 * f * (0.8 + 0.2 * Math.sin(this.t * 9)));
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }
}
/** one of the Bard's notes, size px tall, drawn from the painted glyphs */
export function drawNote(ctx, x, y, glyph, size, alpha) { ctx.globalAlpha = alpha; put(ctx, GLYPH(glyph === '♫' ? '♫' : '♪'), x, y, Math.sin(x * 0.1) * 0.2, size / 15); ctx.globalAlpha = 1; }
export { ribbon, track, put, ARROW, KNIFE, SHURIKEN, RANG, target };
