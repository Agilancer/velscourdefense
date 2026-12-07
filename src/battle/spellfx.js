// The spell effects, ported from Velscour's fxkit and spell files (src/gfx/fxkit.js, spellfx_storm.js, spellfx_fire.js,
// spellfx_melee.js there) onto this game's iso view: the canonical forked bolt (struck on a 2-1-3 frame hold, branches
// fading before the trunk, a white-hot tapering core over a dark underlay), the step-leader sky strike, the layered fire
// blast (an additive heart in a soot rim that turns to smoke), shockwave fronts, implode-novas, ground slams with cracks
// and debris, light pillars, cross flares, frost bursts, weapon smears and cuts, palm fronts, flame tongues.
// Coordinates: x, y in tiles, z in height levels (HZ px each); a few take a lift in px. Drawn in world px under the
// camera transform: drawGround() before the bodies, drawTop() after them.
import { TAU, rand } from '../core/util.js';
import { isoX, isoY, HW, HH } from '../art/terrain.js';

const ISO = HH / HW, R2PX = HW * 1.41;
const P = (x, y, z = 0, lift = 0) => [isoX(x, y), isoY(x, y, z) - lift];
const randi = (a, b) => Math.floor(rand(a, b + 1));
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const easeOut = (k) => 1 - (1 - k) * (1 - k), easeOut3 = (k) => 1 - Math.pow(1 - k, 3);
const lerp = (a, b, t) => a + (b - a) * t;
const rgb = (c) => { const n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const hex = (r, g, b) => '#' + ((1 << 24) | (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b)).toString(16).slice(1);
const mixMemo = new Map();
export function mixHex(a, b, t) {
  const k = a + b + t; let c = mixMemo.get(k);
  if (!c) { const A = rgb(a), B = rgb(b); c = hex(lerp(A[0], B[0], t), lerp(A[1], B[1], t), lerp(A[2], B[2], t)); if (mixMemo.size > 4000) mixMemo.clear(); mixMemo.set(k, c); }
  return c;
}
const deep = (col, k = 0.42) => mixHex(col, '#0a0830', k);
let host = { shake() {}, flash() {}, low: false, heroes: () => [] };
/** the renderer's hooks: screen shake, a screen flash, and whether to go light (phones) */
export function bindHost(h) { host = h; }
const N = (n) => Math.max(1, Math.round(n * (host.low ? 0.5 : 1)));

// ---------------------------------------------------------------- sprites, cached per colour
function sprites(size, paint) {
  const m = new Map();
  return (col) => {
    let c = m.get(col);
    if (!c) { c = document.createElement('canvas'); c.width = c.height = size; const [r, g, b] = rgb(col); paint(c.getContext('2d'), r, g, b); if (m.size > 96) m.delete(m.keys().next().value); m.set(col, c); }
    return c;
  };
}
const glowSprite = sprites(64, (x, r, g, b) => { const q = x.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, `rgba(${r},${g},${b},1)`); q.addColorStop(0.35, `rgba(${r},${g},${b},0.5)`); q.addColorStop(1, `rgba(${r},${g},${b},0)`); x.fillStyle = q; x.fillRect(0, 0, 64, 64); });
/** a tight, hot glow: near-solid centre falling off fast */
const hotSprite = sprites(64, (x, r, g, b) => { const q = x.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, `rgba(${r},${g},${b},1)`); q.addColorStop(0.18, `rgba(${r},${g},${b},0.95)`); q.addColorStop(0.42, `rgba(${r},${g},${b},0.32)`); q.addColorStop(1, `rgba(${r},${g},${b},0)`); x.fillStyle = q; x.fillRect(0, 0, 64, 64); });
const ringSprite = sprites(128, (x, r, g, b) => { const q = x.createRadialGradient(64, 64, 0, 64, 64, 64); q.addColorStop(0, `rgba(${r},${g},${b},0)`); q.addColorStop(0.62, `rgba(${r},${g},${b},0)`); q.addColorStop(0.84, `rgba(${r},${g},${b},0.85)`); q.addColorStop(0.9, `rgba(${r},${g},${b},1)`); q.addColorStop(1, `rgba(${r},${g},${b},0)`); x.fillStyle = q; x.fillRect(0, 0, 128, 128); });
/** an anamorphic streak, 128 x 16 */
const streakSprite = sprites(128, (x, r, g, b) => { const h = x.createLinearGradient(0, 0, 128, 0); h.addColorStop(0, `rgba(${r},${g},${b},0)`); h.addColorStop(0.5, `rgba(${r},${g},${b},1)`); h.addColorStop(1, `rgba(${r},${g},${b},0)`); x.fillStyle = h; for (let i = 0; i < 8; i++) { x.globalAlpha = Math.pow(1 - Math.abs(i - 3.5) / 4, 2.2); x.fillRect(0, 60 + i, 128, 1); } });
const starSprite = sprites(64, (x, r, g, b) => {
  const q = x.createRadialGradient(32, 32, 0, 32, 32, 14); q.addColorStop(0, `rgba(${r},${g},${b},1)`); q.addColorStop(1, `rgba(${r},${g},${b},0)`); x.fillStyle = q; x.fillRect(0, 0, 64, 64);
  x.fillStyle = `rgb(${r},${g},${b})`;
  for (const [w, h] of [[64, 2.4], [2.4, 64]]) { x.beginPath(); x.moveTo(32 - w / 2, 32); x.lineTo(32, 32 - h / 2); x.lineTo(32 + w / 2, 32); x.lineTo(32, 32 + h / 2); x.closePath(); x.fill(); }
});
// lumpy smoke puffs (four seeded masks), tinted with a lit top-left
const puffMasks = [];
function puffMask(v) {
  if (puffMasks[v]) return puffMasks[v];
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  let s = 1013 + v * 7919; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const blob = (cx, cy, r, a) => { const g = x.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, `rgba(255,255,255,${a})`); g.addColorStop(0.55, `rgba(255,255,255,${a * 0.7})`); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.beginPath(); x.arc(cx, cy, r, 0, TAU); x.fill(); };
  blob(32, 32, 26, 0.85);
  for (let i = 0; i < 9; i++) { const a = rnd() * TAU, d = 6 + rnd() * 12; blob(32 + Math.cos(a) * d, 32 + Math.sin(a) * d, 8 + rnd() * 9, 0.35 + rnd() * 0.4); }
  for (let i = 0; i < 14; i++) { const a = rnd() * TAU, d = rnd() * 18; blob(32 + Math.cos(a) * d, 32 + Math.sin(a) * d, 2 + rnd() * 4, 0.25); }
  return (puffMasks[v] = c);
}
const puffCaches = [0, 1, 2, 3].map((v) => sprites(64, (x, r, g, b) => {
  x.drawImage(puffMask(v), 0, 0); x.globalCompositeOperation = 'source-in';
  const q = x.createLinearGradient(14, 10, 50, 56); q.addColorStop(0, `rgb(${Math.min(255, r + 40)},${Math.min(255, g + 36)},${Math.min(255, b + 30)})`); q.addColorStop(1, `rgb(${r * 0.7 | 0},${g * 0.7 | 0},${b * 0.7 | 0})`);
  x.fillStyle = q; x.fillRect(0, 0, 64, 64);
}));
const puffSprite = (col, v = 0) => puffCaches[v & 3](col);
// smoke off a blast: the same lumps with a darker core and a rim lit round them (no flat grey balloons)
const smokeCaches = [0, 1, 2, 3].map((v) => sprites(64, (x, r, g, b) => {
  x.drawImage(puffMask(v), 0, 0); x.globalCompositeOperation = 'source-in';
  const q = x.createRadialGradient(28, 28, 2, 32, 32, 30), c = (k, d) => `rgb(${Math.min(255, r * k + d) | 0},${Math.min(255, g * k + d) | 0},${Math.min(255, b * k + d) | 0})`;
  q.addColorStop(0, c(0.5, 0)); q.addColorStop(0.55, c(0.8, 0)); q.addColorStop(0.85, c(1.15, 34)); q.addColorStop(1, c(1.3, 50));
  x.fillStyle = q; x.fillRect(0, 0, 64, 64);
}));
const smokeSprite = (col, v = 0) => smokeCaches[v & 3](col);
// flame tongues: a teardrop with a wavy lick, base at the bottom
const tongueCaches = [0, 1, 2].map((v) => sprites(64, (x, r, g, b) => {
  x.save(); x.scale(0.5, 1);
  const lean = [-6, 4, 9][v], waist = [13, 11, 15][v];
  x.beginPath(); x.moveTo(32, 62);
  x.bezierCurveTo(32 - waist - 8, 58, 32 - waist, 30, 32 + lean * 0.4 - 4, 18); x.quadraticCurveTo(32 + lean, 8, 32 + lean * 1.6, 1);
  x.quadraticCurveTo(32 + lean * 0.5 + 8, 20, 32 + waist, 36); x.bezierCurveTo(32 + waist + 6, 50, 32 + waist + 4, 60, 32, 62);
  const q = x.createLinearGradient(0, 64, 0, 0); q.addColorStop(0, `rgba(${r},${g},${b},1)`); q.addColorStop(0.55, `rgba(${r},${g},${b},0.85)`); q.addColorStop(1, `rgba(${r},${g},${b},0)`);
  x.fillStyle = q; x.fill(); x.restore();
}));
const tongueSprite = (col, v = 0) => tongueCaches[v % 3](col);

// ---------------------------------------------------------------- drawing helpers (world px)
let addK = 1; // many effects at once each glow a little less, so a busy fight is not white soup
const glow = (ctx, x, y, r, col, a = 1) => { if (r > 0 && a > 0) { ctx.globalAlpha = Math.min(1, a * addK); ctx.drawImage(glowSprite(col), x - r, y - r, r * 2, r * 2); } };
const hot = (ctx, x, y, r, col, a = 1) => { if (r > 0 && a > 0) { ctx.globalAlpha = Math.min(1, a * addK); ctx.drawImage(hotSprite(col), x - r, y - r, r * 2, r * 2); } };
const floorGlow = (ctx, x, y, r, col, a = 1) => { if (r > 0 && a > 0) { ctx.globalAlpha = Math.min(1, a * addK); ctx.drawImage(glowSprite(col), x - r, y - r * ISO, r * 2, r * 2 * ISO); } };
const ring = (ctx, x, y, r, col, a = 1, sq = ISO) => { if (r > 0 && a > 0) { ctx.globalAlpha = Math.min(1, a * addK); ctx.drawImage(ringSprite(col), x - r, y - r * sq, r * 2, r * 2 * sq); } };
function streak(ctx, x, y, len, thick, col, a = 1, rot = 0) {
  if (len <= 0 || a <= 0) return;
  ctx.globalAlpha = Math.min(1, a * addK);
  const T = ctx.getTransform(); ctx.translate(x, y); if (rot) ctx.rotate(rot); ctx.drawImage(streakSprite(col), -len / 2, -thick * 4, len, thick * 8); ctx.setTransform(T);
}
function star(ctx, x, y, r, col, a = 1, rot = 0) {
  if (r <= 0 || a <= 0) return;
  ctx.globalAlpha = Math.min(1, a * addK);
  const T = ctx.getTransform(); ctx.translate(x, y); if (rot) ctx.rotate(rot); ctx.drawImage(starSprite(col), -r, -r, r * 2, r * 2); ctx.setTransform(T);
}
const floorEllipse = (ctx, x, y, r, a0 = 0, a1 = TAU) => ctx.ellipse(x, y, Math.max(0.01, r), Math.max(0.01, r * ISO), 0, a0, a1);
const lumpAt = (ctx, img, x, y, r, a) => { if (r > 0.5 && a > 0.01) { ctx.globalAlpha = a; ctx.drawImage(img, x - r, y - r, r * 2, r * 2); } };

// ---------------------------------------------------------------- lightning (fxkit's canonical bolt)
function jagPts(ax, ay, bx, by, rough = 0.22, min = 9, out = null) {
  out = out || [ax, ay];
  const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy);
  if (len < min) { out.push(bx, by); return out; }
  const off = rand(-rough, rough) * len, mx = (ax + bx) / 2 - (dy / len) * off, my = (ay + by) / 2 + (dx / len) * off;
  jagPts(ax, ay, mx, my, rough, min, out);
  return jagPts(mx, my, bx, by, rough, min, out);
}
/** a trunk plus n branches peeling off it (and twigs off those): [{ p, w }] */
export function forkBolt(ax, ay, bx, by, n = 3, rough = 0.24, spread = 0.75) {
  const trunk = jagPts(ax, ay, bx, by, rough), out = [{ p: trunk, w: 1 }], segs = trunk.length / 2 - 1;
  if (segs < 3) return out;
  const L = Math.hypot(bx - ax, by - ay), base = Math.atan2(by - ay, bx - ax);
  for (let i = 0; i < n; i++) {
    const at = randi(1, Math.max(1, segs - 2)), sx = trunk[at * 2], sy = trunk[at * 2 + 1];
    const a = base + (Math.random() < 0.5 ? -1 : 1) * rand(0.35, spread), len = L * (1 - at / segs) * rand(0.25, 0.55);
    if (len < 8) continue;
    const br = jagPts(sx, sy, sx + Math.cos(a) * len, sy + Math.sin(a) * len, rough * 1.2, 7);
    out.push({ p: br, w: 0.5 });
    if (Math.random() < 0.6 && br.length > 8) {
      const j = randi(1, br.length / 2 - 2), tx = br[j * 2], ty = br[j * 2 + 1], b2 = a + (Math.random() < 0.5 ? -1 : 1) * rand(0.4, 0.9), l2 = len * rand(0.25, 0.45);
      out.push({ p: jagPts(tx, ty, tx + Math.cos(b2) * l2, ty + Math.sin(b2) * l2, rough * 1.3, 6), w: 0.28 });
    }
  }
  return out;
}
function strokeProf(ctx, p, wf, n0 = 6) {
  const n = p.length / 2 - 1, K = Math.max(1, Math.min(n0, n));
  for (let c = 0; c < K; c++) {
    const i0 = Math.floor((n * c) / K), i1 = Math.floor((n * (c + 1)) / K);
    if (i0 >= i1) continue;
    const lw = wf((c + 0.5) / K); if (lw < 0.35) continue;
    ctx.lineWidth = Math.max(0.6, lw); ctx.beginPath(); ctx.moveTo(p[i0 * 2], p[i0 * 2 + 1]);
    for (let i = i0 + 1; i <= i1; i++) ctx.lineTo(p[i * 2], p[i * 2 + 1]);
    ctx.stroke();
  }
}
const SYM = (f) => 0.8 + 0.95 * Math.pow(Math.abs(f - 0.5) * 2, 2), TIP = (f) => 1 - 0.75 * f;
/** a bolt in three passes (a wide coloured halo, the body, a white-hot core), trunk thick at both ends, branches thinning */
export function drawBolt(ctx, segs, col, a, w, halo = 1, body = deep(col)) {
  ctx.lineJoin = 'round'; ctx.lineCap = 'square';
  for (const [c, al, ww] of [[col, 0.34 * halo * addK, 4.2], [body, 0.9 * addK, 1.5], ['#ffffff', 1, 0.45]]) {
    if (al <= 0) continue;
    ctx.strokeStyle = c; ctx.globalAlpha = Math.min(1, a * al);
    for (const s of segs) { const pf = s.w < 1 ? TIP : SYM, k = w * ww * s.w; strokeProf(ctx, s.p, (f) => k * pf(f), 5); }
  }
  ctx.globalAlpha = 1;
}
function underlay(ctx, segs, w, a) { // the dark bed under an additive bolt, so it reads on a bright floor
  const op = ctx.globalCompositeOperation; ctx.globalCompositeOperation = 'source-over'; ctx.strokeStyle = '#060818'; ctx.lineJoin = 'round';
  for (const s of segs) { ctx.globalAlpha = 0.28 * a * s.w; strokeProf(ctx, s.p, (f) => w * 2.6 * s.w * SYM(f), 5); }
  ctx.globalCompositeOperation = op;
}
function coreLine(ctx, p, w, a) { ctx.strokeStyle = '#ffffff'; ctx.globalAlpha = a; ctx.lineCap = 'round'; strokeProf(ctx, p, (f) => Math.max(0.8, w * SYM(f)), 5); }
/** lightning's edge on the floor: a broken ring of crackle at R px, re-jagged each hold */
function crackle(ctx, x, y, R, a, col, t, seed = 0) {
  if (R < 3 || a <= 0) return;
  const n = Math.max(14, Math.round(R / 4)), st = Math.floor(t * 30) + seed * 13;
  ctx.lineCap = 'round';
  const run = (w) => { ctx.lineWidth = w; ctx.beginPath(); for (let i = 0; i < n; i++) { if (noise2(i * 0.31 + seed, st * 0.6) < -0.25) continue; const t0 = (i / n) * TAU, t1 = ((i + 1) / n) * TAU, r0 = R * (1 + 0.07 * noise2(i * 0.9, st * 1.7)), r1 = R * (1 + 0.07 * noise2((i + 1) * 0.9, st * 1.7)); ctx.moveTo(x + Math.cos(t0) * r0, y + Math.sin(t0) * r0 * ISO); ctx.lineTo(x + Math.cos(t1) * r1, y + Math.sin(t1) * r1 * ISO); } ctx.stroke(); };
  ctx.strokeStyle = deep(col, 0.3); ctx.globalAlpha = 0.6 * a; run(2.5);
  ctx.strokeStyle = col; ctx.globalAlpha = a; run(1);
  ctx.globalAlpha = 1;
}
// value noise
const PERM = new Uint8Array(512);
{ let s = 1337; const a = Array.from({ length: 256 }, (_, i) => i); for (let i = 255; i > 0; i--) { s = (s * 16807) % 2147483647; const j = s % (i + 1); [a[i], a[j]] = [a[j], a[i]]; } for (let i = 0; i < 512; i++) PERM[i] = a[i & 255]; }
function noise2(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, h = (i, j) => PERM[(PERM[(xi + i) & 255] + yi + j) & 511] / 127.5 - 1, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  return (h(0, 0) * (1 - u) + h(1, 0) * u) * (1 - v) + (h(0, 1) * (1 - u) + h(1, 1) * u) * v;
}

// ---------------------------------------------------------------- motes: smoke puffs, velocity-stretched sparks, tumbling shards, embers, flame tongues
const motes = [];
export function mote(p) {
  if (motes.length >= (host.low ? 260 : 520)) motes.shift();
  p.t = 0; p.vx ??= 0; p.vy ??= 0; p.vz ??= 0; p.g ??= 0; p.drag ??= 0; p.rot ??= rand(TAU); p.vr ??= 0;
  motes.push(p);
  return p;
}
const SPARKS = ['#fff8d0', '#ffc050', '#ff7a18'];
function sparks(x, y, z, n, col, force = 1, up = 1) {
  const head = mixHex(col, '#ffffff', 0.6);
  for (let i = 0; i < N(n); i++) { const a = rand(TAU), s = rand(1.2, 4.6) * force; mote({ k: 'spark', x, y, z, vx: Math.cos(a) * s, vy: Math.sin(a) * s, vz: rand(2.5, 12) * up, g: 36, drag: 1.3, life: rand(0.25, 0.6), size: rand(1.2, 1.9), col, head, floor: z - 0.05, bounce: 2 }); }
}
function puffs(x, y, z, n, col, size, o = {}) {
  for (let i = 0; i < N(n); i++) {
    const a = rand(TAU), s = (o.spread ?? 0.4) * rand(0.2, 1);
    mote({ k: 'puff', x: x + rand(-0.15, 0.15), y: y + rand(-0.15, 0.15), z: z + rand(0, 0.3), vx: Math.cos(a) * s, vy: Math.sin(a) * s, vz: rand(0.4, 1.4) * (o.up ?? 1), drag: o.drag ?? 1.5,
      life: rand(0.55, 0.8) * (o.life ?? 1), size: size * rand(0.6, 1), size1: size * rand(1.8, 2.4), col, alpha: Math.min(0.35, o.alpha ?? 0.35), v: randi(0, 3), vr: rand(-0.8, 0.8), add: !!o.add, rim: !o.add });
  }
}
function shards(x, y, z, n, cols, force = 1, o = {}) {
  for (let i = 0; i < N(n); i++) {
    const a = rand(TAU), s = rand(1, 3.2) * force, r = rand(1.6, 3.6) * (o.size || 1), pts = [];
    for (let j = 0; j < 4; j++) { const q = (j / 4) * TAU + rand(-0.4, 0.4), d = r * rand(0.5, 1.2) * (j % 2 ? 1 : (o.long || 1)); pts.push(Math.cos(q) * d, Math.sin(q) * d); }
    mote({ k: 'shard', x, y, z: z + rand(0, 0.3), vx: Math.cos(a) * s, vy: Math.sin(a) * s, vz: rand(3, 8) * (o.up ?? 1), g: 26, drag: 0.6, life: rand(0.7, 1.2) * (o.life || 1), pts, col: cols[i % cols.length], lit: o.lit || '#ffffff', vr: rand(-14, 14), floor: z, bounce: 1, add: !!o.add });
  }
}
function updateMotes(dt) {
  for (let i = motes.length - 1; i >= 0; i--) {
    const p = motes[i];
    if ((p.t += dt) >= p.life) { motes.splice(i, 1); continue; }
    if (p.drag) { const d = Math.exp(-p.drag * dt); p.vx *= d; p.vy *= d; if (p.k !== 'spark' && p.k !== 'shard') p.vz *= d; }
    p.vz -= p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.vr * dt;
    if (p.floor !== undefined && p.z < p.floor) { p.z = p.floor; if (p.bounce > 0 && p.vz < -1.5) { p.vz *= -0.35; p.vx *= 0.6; p.vy *= 0.6; p.bounce--; } else { p.vz = 0; p.vx *= 0.75; p.vy *= 0.75; p.vr *= 0.6; } }
  }
}
function drawMotes(ctx) {
  for (const p of motes) {
    const k = p.t / p.life, [x, y] = P(p.x, p.y, p.z);
    if (p.k === 'puff') {
      const s = lerp(p.size, p.size1, easeOut(k)), a = p.alpha * Math.min(1, k * 8) * (1 - k);
      ctx.globalCompositeOperation = p.add ? 'lighter' : 'source-over'; ctx.globalAlpha = a;
      const T = ctx.getTransform(); ctx.translate(x, y); ctx.rotate(p.rot); ctx.drawImage((p.rim ? smokeSprite : puffSprite)(p.col, p.v), -s, -s * (p.sq || 1), s * 2, s * 2 * (p.sq || 1)); ctx.setTransform(T);
    } else if (p.k === 'spark') { // a white head leading, a coloured tail stretched by its speed
      const [tx, ty] = P(p.x - p.vx * 0.035, p.y - p.vy * 0.035, p.z - p.vz * 0.035), a = k < 0.6 ? 1 : (1 - k) / 0.4;
      ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
      ctx.strokeStyle = p.col; ctx.globalAlpha = a * 0.8; ctx.lineWidth = p.size * 1.3; ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(x, y); ctx.stroke();
      ctx.fillStyle = k < 0.35 ? '#ffffff' : p.head; ctx.globalAlpha = a; ctx.fillRect(x - p.size * 0.6, y - p.size * 0.6, p.size * 1.2, p.size * 1.2);
    } else if (p.k === 'shard') {
      const a = Math.min(1, (1 - k) * 3), c = Math.cos(p.rot), s = Math.sin(p.rot);
      ctx.globalCompositeOperation = p.add ? 'lighter' : 'source-over'; ctx.globalAlpha = a; ctx.fillStyle = p.col;
      ctx.beginPath(); for (let j = 0; j < p.pts.length; j += 2) { const px = p.pts[j], py = p.pts[j + 1] * (0.55 + 0.45 * Math.abs(s)); ctx.lineTo(x + px * c - py * s, y + px * s + py * c); } ctx.closePath(); ctx.fill();
      ctx.strokeStyle = p.lit; ctx.globalAlpha = a * 0.55 * Math.abs(c); ctx.lineWidth = 0.8; ctx.stroke();
    } else if (p.k === 'ember') {
      ctx.globalCompositeOperation = 'lighter'; glow(ctx, x, y, p.size * (1 - k * 0.6) * 2, p.col, 1 - k); hot(ctx, x, y, p.size * 0.6, '#ffffff', (1 - k) * 0.8);
    } else if (p.k === 'tongue') { // a flame tongue licking up and cooling
      const s = lerp(p.size, p.size1, k), a = Math.min(1, k * 7) * (1 - k);
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = a * addK;
      const c = p.cols[Math.min(p.cols.length - 1, Math.floor(k * p.cols.length))];
      ctx.drawImage(tongueSprite(c, p.v), x - s * 0.5, y - s * 1.6, s, s * 2);
    }
  }
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
}

// ---------------------------------------------------------------- the effects
// depth: drawn in the renderer's depth pass at its own x + y, so a hero standing in front of it covers it (a blast on a
// foe queued right behind a hero's post must not burn over his robe)
const effects = { ground: [], top: [], depth: [] };
const add = (e, layer = 'top') => { const L = effects[layer]; if (L.length > (host.low ? 70 : 140)) L.shift(); L.push(e); return e; };
/** what a blast lays on the floor (its dark, its light, its rings), drawn in the ground layer, under the bodies */
class Under {
  constructor(of) { this.of = of; this.t = 0; }
  update(dt) { this.t += dt; return this.t < this.of.dur; }
  draw(ctx) { this.of.drawFloor(ctx); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; }
}
const under = (e) => { add(new Under(e), 'ground'); return add(e); };
// the exposure budget: the big pops of late (where, how wide, when). One going off within 1.5 tiles and 0.3 s of another
// draws its hot core and star at 0.35 (a crowd under a barrage must not burn to white), and a foe inside one in its first
// 0.15 s skips its hit flash (battle/render.js: the pop is the flash)
const pops = []; let clock = 0;
function popAt(x, y, r) {
  let dim = 1;
  for (const p of pops) if (clock - p.t < 0.3 && Math.hypot(p.x - x, p.y - y) < 1.5) { dim = 0.35; break; }
  pops.push({ x, y, r, t: clock }); if (pops.length > 32) pops.shift();
  return dim;
}
/** the hero nearest (x, y) within r tiles (front: only one standing nearer the camera), or null */
function nearHero(x, y, r, front = false) {
  let hd = r, hu = null;
  for (const u of host.heroes?.() || []) { if (front && u.x + u.y < x + y) continue; const d = Math.hypot(u.x - x, u.y - y); if (d < hd) { hd = d; hu = u; } }
  return hu;
}
export const inPop = (x, y) => pops.some((p) => clock - p.t < 0.15 && Math.hypot(p.x - x, p.y - y) < p.r);

const HOLDS = [2, 1, 3, 1, 2];
/** the canonical bolt from one point to another (levels), re-jagged on a 2-1-3 frame hold, eroding at the end */
class ForkStrike {
  constructor(x0, y0, z0, x1, y1, z1, o = {}) {
    Object.assign(this, { x0, y0, z0, x1, y1, z1, t: 0, dur: o.dur || 0.3, col: o.color || '#a8ccff', w: o.w || 3, n: o.branches ?? 3, hold: 0, hi: 0, lift0: o.lift0 ?? 18, lift1: o.lift1 ?? 14, A: o.alpha ?? 1 });
    this.body = deep(this.col); this.build();
    sparks(x1, y1, z1 + 0.6, 5, this.col, 0.8);
  }
  build() { const [ax, ay] = P(this.x0, this.y0, this.z0, this.lift0), [bx, by] = P(this.x1, this.y1, this.z1, this.lift1); this.segs = forkBolt(ax, ay, bx, by, this.n, 0.24, 0.8); this.end = [bx, by]; }
  update(dt) {
    this.t += dt;
    if ((this.hold -= dt * 60) <= 0) { this.hold = HOLDS[this.hi++ % 5]; if (this.t < this.dur * 0.7) this.build(); }
    if (this.t > this.dur * 0.75 && !this.eroded) { // the bolt breaks up into motes along its trunk
      this.eroded = true;
      for (let i = 1; i < 4; i++) { const f = i / 4; mote({ k: 'ember', x: lerp(this.x0, this.x1, f), y: lerp(this.y0, this.y1, f), z: lerp(this.z0, this.z1, f) + 1, vz: rand(0.6, 2), life: rand(0.2, 0.4), size: 2.4, col: this.col }); }
    }
    return this.t < this.dur;
  }
  draw(ctx) {
    const k = this.t / this.dur, a = (k < 0.06 ? 1 : (1 - k) * (0.75 + 0.25 * Math.sin(this.t * 90))) * this.A, branchA = Math.max(0, 1 - k * 2.2);
    underlay(ctx, [this.segs[0]], this.w, a);
    ctx.globalCompositeOperation = 'lighter';
    drawBolt(ctx, [this.segs[0]], this.col, a, this.w, 1, this.body);
    if (branchA > 0 && this.segs.length > 1) drawBolt(ctx, this.segs.slice(1), this.col, a * branchA, this.w, 0.8, this.body);
    const [ex, ey] = this.end;
    glow(ctx, ex, ey, 13, this.body, 0.6 * a);
    if (this.t < 0.04) { star(ctx, ex, ey, 12, this.col, 0.9, this.t * 3); hot(ctx, ex, ey, 6, '#ffffff', 1); }
    coreLine(ctx, this.segs[0].p, Math.max(1, Math.round(this.w * 0.5)), a * 0.95);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }
}
export const forkStrike = (x0, y0, z0, x1, y1, z1, o) => add(new ForkStrike(x0, y0, z0, x1, y1, z1, o));

/** step leaders feel their way down out of the sky, then the return stroke: a blinding forked trunk, a white disc on the
 *  floor, a crackling shock ring a beat later, sparks and smoke. color gold for holy light. */
class SkyStrike {
  constructor(x, y, z, o = {}) {
    Object.assign(this, { x, y, z, t: 0, lead: o.lead ?? 0.12, r: o.r || 1, col: o.color || '#a8ccff', w: o.w || 4, big: o.big || 1, hold: 0, hi: 0, A: o.alpha ?? 1 });
    this.dur = this.lead + 0.42; this.body = deep(this.col); this.disc = 40 * this.big;
    const [gx, gy] = P(x, y, z), top = gy - 300 * this.big, sx = gx - 50 * this.big + rand(-20, 20);
    this.g = [gx, gy]; this.top = [sx, top];
    this.leaders = [0, 1, 2].map((i) => jagPts(sx + (i - 1) * rand(10, 24), top, gx + (i - 1) * rand(10, 30), gy - rand(20, 60), 0.3, 10));
    this.build();
  }
  build() { this.segs = forkBolt(this.top[0], this.top[1], this.g[0], this.g[1], 3 + Math.round(this.big * 2), 0.26, 0.9); }
  update(dt) {
    const was = this.t; this.t += dt;
    if (was < this.lead && this.t >= this.lead) {
      sparks(this.x, this.y, this.z + 0.1, 16 * this.big, this.col, 1.1 * this.big);
      puffs(this.x, this.y, this.z, 3, '#2a2c3c', 10 * this.big, { alpha: 0.38 });
      add(new Scorch(this.x, this.y, this.z, 0.45 * this.big, '#080a1a'), 'ground');
      host.shake(3 + 3 * this.big); if (this.big >= 1.2) host.flash(this.col, 0.12, this.x, this.y, this.z);
    }
    if (this.t >= this.lead && (this.hold -= dt * 60) <= 0 && this.t < this.dur - 0.15) { this.hold = HOLDS[this.hi++ % 5]; this.build(); }
    return this.t < this.dur;
  }
  draw(ctx) {
    const [gx, gy] = this.g;
    ctx.globalCompositeOperation = 'lighter';
    if (this.t < this.lead + 0.04) {
      const f = Math.min(1, this.t / this.lead);
      for (const p of this.leaders) {
        const fl = 0.55 + 0.3 * Math.sin(this.t * 120 + p[1]), n = p.length / 2 - 1, e = Math.min(n, Math.floor(n * f * 0.9));
        drawBolt(ctx, [{ p: p.slice(0, (e + 1) * 2), w: 0.5 }], this.col, fl * 0.8, 3, 0.7, this.body);
        glow(ctx, p[e * 2], p[e * 2 + 1], 10, this.col, fl * 0.8); hot(ctx, p[e * 2], p[e * 2 + 1], 2.5, '#ffffff', fl);
      }
      floorGlow(ctx, gx, gy, 18 * this.big * f, this.body, 0.45 * f);
    }
    if (this.t >= this.lead) {
      const u = this.t - this.lead, k = u / (this.dur - this.lead), a = (u < 0.05 ? 1 : (1 - k) * (0.7 + 0.3 * Math.sin(u * 80))) * this.A, branchA = Math.max(0, 1 - k * 2.4);
      underlay(ctx, [this.segs[0]], this.w, a); ctx.globalCompositeOperation = 'lighter';
      drawBolt(ctx, [this.segs[0]], this.col, a, this.w, 0.8, this.body);
      if (branchA > 0) drawBolt(ctx, this.segs.slice(1), this.col, a * branchA, this.w, 1, this.body);
      if (u < 0.034) floorGlow(ctx, gx, gy, this.disc, '#ffffff', 0.6 * this.A);
      floorGlow(ctx, gx, gy, this.disc * 0.85, this.body, 0.5 * (1 - k));
      if (u > 0.08) { const q = Math.min(1, (u - 0.08) / 0.3); crackle(ctx, gx, gy, this.r * R2PX * (0.2 + 0.8 * easeOut(q)), 1 - q, this.col, u, 3); }
      coreLine(ctx, this.segs[0].p, Math.round(this.w * 0.55), Math.max(0, 1 - k));
      hot(ctx, gx, gy - 3, u < 0.034 ? 7 * this.big : 4, '#ffffff', 1 - k);
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }
}
export const skyStrike = (x, y, z, o) => add(new SkyStrike(x, y, z, o));

/** a cruciform impact: a long level streak, a shorter upright one, an eight-point star */
class CrossFlare {
  constructor(x, y, z, o = {}) { Object.assign(this, { x, y, z, t: 0, dur: o.dur || 0.3, s: o.s || 1, col: o.color || '#ffe08a', lift: o.lift ?? 16, rot: rand(-0.15, 0.15) }); this.body = deep(this.col, 0.3); }
  update(dt) { this.t += dt; return this.t < this.dur; }
  draw(ctx) {
    const k = this.t / this.dur, a = k < 0.1 ? k / 0.1 : 1 - (k - 0.1) / 0.9, [x, y] = P(this.x, this.y, this.z, this.lift), s = this.s * (0.7 + 0.5 * Math.sqrt(k));
    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, x, y, 12 * s, this.body, 0.5 * a);
    streak(ctx, x, y, 96 * s, 5 * s, this.body, 0.7 * a, this.rot); streak(ctx, x, y, 58 * s, 4.2 * s, this.body, 0.7 * a, this.rot + Math.PI / 2);
    streak(ctx, x, y, 110 * s, 2 * s, this.col, a, this.rot); streak(ctx, x, y, 66 * s, 1.8 * s, this.col, a, this.rot + Math.PI / 2);
    star(ctx, x, y, 15 * s, this.col, a * 0.55, Math.PI / 4 + this.rot);
    hot(ctx, x, y, 3.5 * this.s + 1, '#ffffff', Math.max(0, 1 - k * 2.5));
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }
}
export const crossFlare = (x, y, z, o) => add(new CrossFlare(x, y, z, o), o?.layer);

/** a burn on the floor, fading slowly */
class Scorch {
  constructor(x, y, z, r, col = '#100604', life = 2.6) { Object.assign(this, { x, y, z, r, col, life, t: 0 }); }
  update(dt) { this.t += dt; return this.t < this.life; }
  draw(ctx) { const [x, y] = P(this.x, this.y, this.z), a = 0.55 * Math.min(1, (1 - this.t / this.life) * 2); floorGlow(ctx, x, y, this.r * R2PX, this.col, a); ctx.globalAlpha = 1; }
}

/** a shockwave: a crisp bright leading edge (thick near, thin far) over a dark rarefied band, dust at its foot */
class Shock {
  constructor(x, y, z, r, o = {}) { Object.assign(this, { x, y, z, r, t: -(o.delay || 0), dur: o.dur || 0.5, col: o.color || '#ffd8a0', dust: o.dust !== false && !host.low, dustCol: o.dustCol || '#8a7864' }); }
  front() { return this.r * (0.1 + 0.9 * easeOut3(clamp(this.t / this.dur, 0, 1))); }
  update(dt) {
    this.t += dt;
    if (this.t >= 0 && this.dust && this.t < this.dur * 0.8 && Math.random() < dt * (20 + this.r * 14)) {
      const rr = this.front(), a = rand(TAU);
      mote({ k: 'puff', x: this.x + Math.cos(a) * rr, y: this.y + Math.sin(a) * rr, z: this.z, vx: Math.cos(a) * rand(0.5, 1.4), vy: Math.sin(a) * rand(0.5, 1.4), vz: rand(0.3, 0.8), drag: 3, life: rand(0.35, 0.6), size: rand(3, 4.5), size1: rand(7, 10), col: this.dustCol, alpha: 0.38, v: randi(0, 3), sq: 0.6 });
    }
    return this.t < this.dur;
  }
  draw(ctx) {
    if (this.t < 0) return;
    const k = this.t / this.dur, [x, y] = P(this.x, this.y, this.z), R = this.front() * R2PX, f = 1 - k, bw = 7 + this.r * 1.5;
    ctx.globalCompositeOperation = 'source-over'; ctx.strokeStyle = '#0c0604';
    for (const [w, al] of [[bw, 0.1], [bw * 0.55, 0.12], [bw * 0.25, 0.14]]) { ctx.lineWidth = w; ctx.globalAlpha = al * f * f * 1.6; ctx.beginPath(); floorEllipse(ctx, x, y, Math.max(1, R - 2 - bw * 0.5)); ctx.stroke(); }
    ctx.lineWidth = 1.5; ctx.globalAlpha = 0.5 * f * f; ctx.beginPath(); floorEllipse(ctx, x, y + 1.2, R + 1.2); ctx.stroke();
    ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = this.col; ctx.lineCap = 'round';
    // (a flat ring floats wherever the ground steps up or down: its far side and flanks go first, the near arc last)
    ctx.globalAlpha = 0.95 * f * Math.sqrt(f); ctx.lineWidth = Math.round(1 + 2.4 * f); ctx.beginPath(); floorEllipse(ctx, x, y, R, 0.15, Math.PI - 0.15); ctx.stroke();
    ctx.globalAlpha = 0.9 * f * f; ctx.lineWidth = Math.round(1 + 1.4 * f); ctx.beginPath(); floorEllipse(ctx, x, y, R, -0.15, 0.15); floorEllipse(ctx, x, y, R, Math.PI - 0.15, Math.PI + 0.15); ctx.stroke();
    ctx.globalAlpha = 0.55 * f * f * f; ctx.lineWidth = 1; ctx.beginPath(); floorEllipse(ctx, x, y, R, Math.PI + 0.15, TAU - 0.15); ctx.stroke();
    const wk = 0.08 / this.dur;   // its white edge: a blink (0.08 s), then only its colour
    if (k < wk) { ctx.strokeStyle = '#ffffff'; ctx.globalAlpha = 0.6 * (1 - k / wk); ctx.beginPath(); floorEllipse(ctx, x, y, R, 0.5, Math.PI - 0.5); ctx.stroke(); }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }
}
export const shockwave = (x, y, z, r, o) => add(new Shock(x, y, z, r, o), 'ground');

// the layered fire explosion: an additive heart wrapped in soot that swallows it as it cools and climbs, then smoke
const HEART = ['#ffe9a8', '#ffc45a', '#ff9a30', '#f06a1c', '#c8420e', '#8a2608'];
export const PAL = {
  fire: { heart: HEART, soot: '#3a1408', smoke: '#3a2c26', spark: '#ffc050', light: '#ff6a18', ring: '#ffc890', core: '#ffe0a0' },
  holy: { heart: ['#ffffff', '#fff6d0', '#ffe08a', '#ffc860', '#d09a30', '#8a6418'], soot: '#4a3410', smoke: '#7a6440', spark: '#fff0a0', light: '#ffd060', ring: '#fff0c0' },
  arcane: { heart: ['#ffffff', '#f0d0ff', '#d090ff', '#a060ff', '#6a30d0', '#3a1080'], soot: '#1a0830', smoke: '#5a4a70', spark: '#e0b0ff', light: '#a060ff', ring: '#e0c0ff', core: '#d8ccff' },
  frost: { heart: ['#ffffff', '#e0f8ff', '#90d8ff', '#40a0ff', '#2060d0', '#102870'], soot: '#0a1830', smoke: '#8aa0b8', spark: '#c0f0ff', light: '#60c0ff', ring: '#d0f4ff' },
  poison: { heart: ['#f0fff0', '#d0ffa0', '#a0e060', '#70c040', '#409020', '#205010'], soot: '#102008', smoke: '#44543a', spark: '#d0ff90', light: '#80e040', ring: '#d0ffb0' },
  shadow: { heart: ['#ffffff', '#e0d0ff', '#9a7aff', '#6a4ad0', '#3a2090', '#1a0840'], soot: '#06020c', smoke: '#3a3048', spark: '#c0a8ff', light: '#7a5aff', ring: '#c8b8ff' },
  blood: { heart: ['#fff0f0', '#ff9090', '#ff3040', '#d01020', '#8a0010', '#3a0008'], soot: '#200004', smoke: '#4a2a2a', spark: '#ff8080', light: '#ff3040', ring: '#ffb0b0' },
};
class FireBlast {
  constructor(x, y, z, r, o = {}) {
    const pal = o.pal || PAL.fire;
    Object.assign(this, { x, y, z, r, t: 0, R: r * R2PX, pal, fb: clamp(0.3 + r * 0.1, 0.34, 0.5), ring: r >= 0.6 });
    this.dur = this.fb + 0.3;
    if (o.meteor) {   // a meteor's blast: solid fire with a dark edge, a column and its smoke cap, burning rocks thrown out
      this.meteor = true; this.dur = Math.max(this.dur, 0.9);
      this.rocks = Array.from({ length: host.low ? 5 : 7 }, (_, i) => ({ a: (i / 7) * TAU + rand(-0.35, 0.35), sp: rand(1.3, 2.4), vz: rand(120, 190), life: rand(0.55, 0.8), s: rand(1.8, 2.8) }));
      // the body's billows: many small lumps (each with a defined edge) rather than a few big soft ones
      this.bill = Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * TAU + rand(-0.3, 0.3), d = i < 4 ? rand(0, 0.2) : rand(0.3, 0.62); return { dx: Math.cos(a) * d, dy: Math.sin(a) * d * 0.72, s: rand(0.26, 0.38) * (i < 4 ? 1.25 : 1), v: i & 3, up: rand(0.5, 1.5) }; }).sort((p, q) => q.dy - p.dy);
    }
    const n = clamp(Math.round(4 + r * 3), 5, 11);
    this.lumps = Array.from({ length: n }, (_, i) => { const a = (i / n) * TAU + rand(-0.4, 0.4), d = i ? rand(0.32, 0.62) : 0; return { dx: Math.cos(a) * d, dy: Math.sin(a) * d * 0.8 - (i ? rand(0, 0.15) : 0.12), s: i ? rand(0.4, 0.55) : 0.66, v: i & 3, up: rand(0.6, 1.4), hs: rand(0.85, 1.1) }; });
    sparks(x, y, z + 0.5, Math.min(22, 5 + r * 6), pal.spark, 0.8 + r * 0.3);
    if (o.scorch) add(new Scorch(x, y, z, ...o.scorch), 'ground'); else if (r >= 0.5) add(new Scorch(x, y, z, r * 0.8, pal.soot), 'ground');
    this.dim = r >= 0.6 ? popAt(x, y, r * 0.9) : 1;   // its core and flash at 0.35 if another went off right here just now
    this.fl = this.dim < 1 ? [0.4, 0.8] : [1, 1];   // and its floor light at 0.4, 0.8 as wide (a barrage's floor stays fire, not a saucer)
    // one going off within 0.8 tile of a hero (foes queued right behind his post): its body at 0.65, set 8 px away from
    // him, its core at 0.35 at most, so it never buries his head
    const hu = nearHero(x, y, 0.8);
    if (hu && !o.meteor) { const [ux, uy] = P(hu.x, hu.y, hu.z), [bx, by] = P(x, y, z), dx = bx - ux, dy = by - uy, l = Math.hypot(dx, dy); this.near = l > 0.5 ? [dx / l * 8, dy / l * 8] : [hu.face === -1 ? 8 : -8, -4]; this.dim = Math.min(this.dim, 0.35); }
    this.behind = !o.meteor && !!nearHero(x, y, 0.8, true);   // a hero stands in front of it: drawn in the depth pass, behind him
    this.core = pal.core || mixHex(pal.heart[1], pal.heart[2], 0.3);
    if (r >= 1) shards(x, y, z, Math.min(10, 3 + r * 3), ['#2a1a12', '#4a2a1a', '#1a1210'], 1 + r * 0.3, { lit: '#ff9a40' });
  }
  geo() {
    const fbk = Math.min(1, this.t / this.fb), g = easeOut3(Math.min(1, this.t / 0.08)), [x0, y0] = P(this.x, this.y, this.z), n = this.near, x = x0 + (n ? n[0] : 0), y = y0 + (n ? n[1] : 0), k = n ? 0.65 : 1;
    return { x, y, fbk, cy: y - 6 - this.R * k * (0.34 + 0.3 * easeOut(fbk)), sz: this.R * k * 0.54 * (0.45 + 0.55 * g + 0.3 * fbk) };
  }
  update(dt) {
    this.t += dt;
    if (!this.smoked && this.t > this.fb * 0.65) { // the soot becomes the smoke
      this.smoked = true;
      const { cy, y, sz } = this.geo();
      for (const L of this.lumps) { if (Math.random() < 0.35 && this.r < 1) continue; const lr = sz * L.s * 1.15; mote({ k: 'puff', x: this.x + L.dx * sz / 64, y: this.y - L.dx * sz / 64, z: this.z + (y - (cy + L.dy * sz)) / 15, vz: rand(0.6, 1.5), drag: 0.6, life: rand(0.55, 0.8), size: Math.min(20, lr * 0.85), size1: Math.min(30, lr * 1.7), col: this.pal.smoke, alpha: Math.min(0.3, this.pal.smokeA ?? 0.3), v: L.v, vr: rand(-0.4, 0.4), rim: 1 }); }
    }
    return this.t < this.dur;
  }
  // what it lays on the floor: drawn in the ground layer (fireBlast() adds an Under), so the bodies stand over it
  drawFloor(ctx) {
    const t = this.t, R = this.R, [x, y] = P(this.x, this.y, this.z), fb = this.fb, m = this.meteor;
    floorGlow(ctx, x, y, R * 1.05, '#100604', (m ? 0.6 : 0.5) * Math.max(0, 1 - t / (fb + (m ? 0.35 : 0.2))));
    ctx.globalCompositeOperation = 'lighter';
    if (m) floorGlow(ctx, x, y, R * 0.8, '#ff5a10', 0.34 * Math.max(0, 1 - t / fb));
    else { ctx.globalCompositeOperation = 'screen'; floorGlow(ctx, x, y, R * 0.95 * this.fl[1], this.pal.light, (this.pal.floorA ?? 0.45) * this.fl[0] * Math.max(0, 1 - t / fb)); ctx.globalCompositeOperation = 'lighter'; }   // (in screen: where a barrage's lights overlap they reach their colour, not white)
    const rt = (t - 0.06) / 0.26;
    if ((m || this.ring) && rt > 0 && rt < 1) ring(ctx, x, y, R * this.fl[1] * (0.35 + 0.65 * easeOut3(rt)), m ? '#ffc890' : this.pal.ring, (m ? 0.5 : 0.65) * this.fl[0] * (1 - rt) * (1 - rt));
  }
  draw(ctx) {
    if (this.meteor) return this.drawMeteor(ctx);
    const t = this.t, R = this.R, { x, fbk, cy, sz } = this.geo(), dim = this.dim;
    // the blink as it goes off: a wide glow in screen (it brightens toward white, never past it) and a white point
    if (t < 0.045) { ctx.globalCompositeOperation = 'screen'; glow(ctx, x, cy, Math.min(R * 1.4, 60), this.pal.heart[0], 0.45 * dim); ctx.globalCompositeOperation = 'lighter'; hot(ctx, x, cy, R * 0.32, '#ffffff', 0.6 * dim); }
    const fa = 1 - Math.max(0, (t - this.fb) / 0.22);
    if (fa > 0) {
      ctx.globalCompositeOperation = 'source-over';
      const sa = Math.min(0.9, 0.25 + fbk * 0.9) * fa;
      for (const L of this.lumps) lumpAt(ctx, puffSprite(this.pal.soot, L.v), x + L.dx * sz + 2, cy + L.dy * sz - L.up * fbk * R * 0.1 + 3, sz * L.s * 1.38, sa);
      ctx.globalCompositeOperation = 'lighter';
      // (its palest heart at 0.75; a pop on top of another's starts a step cooler and dimmer, so a barrage stays fire)
      const h0 = dim < 1 ? 1 : 0, ha = dim < 1 ? 0.65 : 1;
      for (const L of this.lumps) { const i = Math.min(5, h0 + Math.floor(fbk * 4.6 + (L.dx || L.dy > -0.1 ? 0.7 : 0))); lumpAt(ctx, puffSprite(this.pal.heart[i], (L.v + 1) & 3), x + L.dx * sz - 1, cy + L.dy * sz - L.up * fbk * R * 0.1 - 1.5, sz * L.s * (1.05 - 0.5 * fbk) * L.hs, (i ? 0.9 : 0.75) * ha * (1 - fbk * fbk * 0.5) * fa); }
      hot(ctx, x, cy, sz * 0.4 * (1 - fbk), this.core, 0.85 * (1 - fbk) * dim);
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }
}
// the meteor's: value structure, not a pastel ball. Under the body a soot layer set low and right, so the mass keeps a
// dark lower edge; the body's lumps solid deep orange-red, cooling to soot; the fire laid over them in light, smaller and
// set up-left, so the edge stays dark; a white-yellow core in the inner third for a beat; a column climbing 50 px under a
// flat dark cap; burning rocks thrown out on arcs, each with a short fire trail
FireBlast.prototype.drawMeteor = function (ctx) {
  const t = this.t, R = this.R, { x, fbk, cy, sz } = this.geo(), fb = this.fb;
  const fa = 1 - Math.max(0, (t - fb) / 0.3), cu = easeOut(Math.min(1, t / 0.4)), ca = fa * Math.min(1, t / 0.05);
  if (fa > 0) {
    const top = cy - sz * (0.3 + 0.9 * cu), col = [0.2, 0.36, 0.52, 0.68, 0.84, 1].map((k, i) => [x + Math.sin(i * 1.7 + t * 3) * 2.5, cy + (top - cy) * k, sz * (0.3 - k * 0.12)]);
    const body = fbk < 0.35 ? '#a82c08' : fbk < 0.7 ? '#6a200a' : '#3a1a10', B = (L) => [x + L.dx * sz, cy + L.dy * sz - L.up * fbk * R * 0.08];
    ctx.globalCompositeOperation = 'source-over';
    // soot under everything, low and right; then the column and the body solid
    for (const [cx2, cy2, r2] of col) lumpAt(ctx, puffSprite('#24100a', 2), cx2 + 2, cy2 + 3, r2 * 1.12, 0.85 * ca);
    for (const L of this.bill) { const [bx, by] = B(L); lumpAt(ctx, puffSprite('#2a0e06', L.v), bx + 2.5, by + 4, sz * L.s * 1.18 * (1 + 0.2 * fbk), 0.88 * fa); }
    for (const [cx2, cy2, r2] of col) lumpAt(ctx, puffSprite(body, 3), cx2, cy2, r2, 0.95 * ca);
    for (const L of this.bill) { const [bx, by] = B(L); lumpAt(ctx, puffSprite(Math.hypot(L.dx, L.dy) > 0.45 && fbk > 0.3 ? '#4a180a' : body, (L.v + 2) & 3), bx, by, sz * L.s * (1 + 0.2 * fbk), 0.95 * fa); }
    // the cap: a flat dark head of smoke riding the column up
    if (t > 0.07) { const k = Math.min(1, (t - 0.07) / 0.12), cw = sz * (0.5 + 0.32 * k), capY = top - sz * 0.12; ctx.globalAlpha = 0.9 * fa * k; ctx.drawImage(puffSprite('#2a1a14', 1), x - cw, capY - cw * 0.34, cw * 2, cw * 0.68); ctx.globalAlpha = 0.7 * fa * k; ctx.drawImage(puffSprite('#3a2418', 3), x - cw * 0.6, capY - cw * 0.55, cw * 1.2, cw * 0.56); }
    // the fire in light, inside the billows and set up-left (so their dark lower edges stay), hotter at the heart
    ctx.globalCompositeOperation = 'lighter';
    const fire = fbk < 0.3 ? '#ff9020' : fbk < 0.6 ? '#e85a14' : '#a8380c', fk = (1 - fbk * 0.75) * fa * addK;
    for (const L of this.bill) { const [bx, by] = B(L), d = Math.hypot(L.dx, L.dy); if (d > 0.6) continue; lumpAt(ctx, puffSprite(fire, (L.v + 1) & 3), x + (bx - x) * 0.8 - 1.5, cy + (by - cy) * 0.8 - 2.5, sz * L.s * 0.72, 0.62 * fk); }
    for (const [cx2, cy2, r2] of col.slice(0, 4)) lumpAt(ctx, puffSprite(fire, 1), cx2 - 1, cy2 - 1.5, r2 * 0.62, 0.5 * (1 - fbk) * ca * addK);
    if (fbk < 0.6) lumpAt(ctx, puffSprite('#ffc050', 0), x - 2, cy - 3, sz * 0.36, 0.55 * (1 - fbk / 0.6) * fa * addK);
    if (t < 0.12) hot(ctx, x - 1, cy - 2, sz * 0.32, t < 0.06 ? '#fff4d8' : '#ffe0a0', 0.95 * (1 - t / 0.12) * this.dim);
  }
  // the ejecta: a dark rock with a hot face, its last few places drawn as a tapering trail of fire
  ctx.lineCap = 'round';
  for (const e of this.rocks) {
    const pos = (u) => { const d = e.sp * u, [px, py] = P(this.x + Math.cos(e.a) * d, this.y + Math.sin(e.a) * d, this.z); return [px, py - Math.max(0, e.vz * u - 320 * u * u)]; };
    if (t > e.life) continue;
    const f = 1 - t / e.life, [hx, hy] = pos(t);
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 4; i++) { const [ax, ay] = pos(Math.max(0, t - i * 0.025)), [bx, by] = pos(Math.max(0, t - (i + 1) * 0.025)); ctx.strokeStyle = i < 2 ? '#ffb040' : '#ff5a10'; ctx.lineWidth = 2 * (1 - i * 0.2); ctx.globalAlpha = 0.85 * f * (1 - i / 4) * addK; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke(); }
    glow(ctx, hx, hy, 6, '#ff7a20', 0.6 * f);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = f; ctx.fillStyle = '#24120a'; ctx.beginPath(); ctx.arc(hx, hy, e.s, 0, TAU); ctx.fill();
    ctx.globalCompositeOperation = 'lighter'; hot(ctx, hx - 0.6, hy - 0.6, e.s * 0.9, '#ffc060', 0.7 * f);
  }
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
};
export function fireBlast(x, y, z, r, o = {}) { const e = new FireBlast(x, y, z, r, o); if (e.behind) { add(new Under(e), 'ground'); add(e, 'depth'); } else under(e); if (r >= 1.6) shockwave(x, y, z, r * 1.1, { delay: 0.06, color: (o.pal || PAL.fire).ring }); }

/** motes spiral in on comet paths onto a gathering core with a tilted accretion arc; then a pop, a star, rings, sparks */
const VOIDPAL = ['#ffffff', '#f0d0ff', '#c060ff', '#5a10c0'], SUNPAL = ['#ffffff', '#fff0a0', '#ff9a28', '#c03008'], NOVAPAL = ['#ffffff', '#e0dcff', '#8a78ff', '#3a24c0'];
// the pop's hot centre, tinted (pure white only for a blink)
const CORE = new Map([[VOIDPAL, '#e0b8ff'], [SUNPAL, '#ffe0a0'], [NOVAPAL, '#d8ccff']]);
export const IMPLODE = { void: VOIDPAL, sun: SUNPAL, nova: NOVAPAL, frost: ['#ffffff', '#e0f8ff', '#80d0ff', '#2060d0'], holy: ['#ffffff', '#fff6d0', '#ffd860', '#b08020'] };
CORE.set(IMPLODE.frost, '#b8e8ff').set(IMPLODE.holy, '#ffe6a0');
class Implode {
  constructor(x, y, z, r, pal, lift = 20) {
    Object.assign(this, { x, y, z, r, t: 0, dur: 0.75, pal, R: r * R2PX, popT: 0.18, dark: pal === VOIDPAL || pal === NOVAPAL, tilt: rand(-0.5, 0.5), lift, core: CORE.get(pal) || pal[1] });
    const tw = Math.random() < 0.5 ? -1 : 1;
    this.motes = Array.from({ length: N(20) }, () => ({ a: rand(TAU), d: rand(0.8, 1.7), z: rand(-14, 34), w: rand(1, 2.6), tw: tw * rand(0.9, 2), dl: rand(0, 0.06), c: Math.random() < 0.6 ? 1 : 2 }));
  }
  update(dt) {
    this.t += dt;
    if (!this.popped && this.t >= this.popT) { this.popped = true; this.dim = popAt(this.x, this.y, Math.min(this.r, 1.2)); sparks(this.x, this.y, this.z + this.lift / 15, 24, this.pal[2], 1.2 + this.r * 0.3, 0.6); host.flash(this.pal[2], 0.15, this.x, this.y, this.z); host.shake(3 + this.r * 2); }
    return this.t < this.dur;
  }
  draw(ctx) {
    const [x, y] = P(this.x, this.y, this.z), R = this.R, cy = y - this.lift;
    if (this.t < this.popT) {
      const k = this.t / this.popT, e = easeOut3(k);
      ctx.globalCompositeOperation = 'source-over'; glow(ctx, x, cy, R * (0.5 - 0.25 * e), this.dark ? '#06020a' : '#2a0c04', 0.75 * Math.min(1, k * 3));
      ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
      const pos = (m, kk) => { const d = R * m.d * (1 - kk), a = m.a + m.tw * kk * 1.4; return [x + Math.cos(a) * d, cy + Math.sin(a) * d * 0.55 - m.z * (1 - kk)]; };
      for (const m of this.motes) {
        const kk = clamp((this.t - m.dl) / (this.popT - m.dl), 0, 1); if (kk <= 0) continue;
        const h = easeOut3(kk), tl = Math.max(0, h - 0.22), [hx, hy] = pos(m, h), [mx, my] = pos(m, (h + tl) / 2), [tx, ty] = pos(m, tl);
        ctx.strokeStyle = this.pal[m.c]; ctx.globalAlpha = 0.9 * Math.min(1, kk * 3);
        ctx.lineWidth = m.w * 0.5; ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(mx, my); ctx.stroke();
        ctx.lineWidth = m.w; ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(hx, hy); ctx.stroke();
      }
      const cr = 3 + 7 * e; ctx.strokeStyle = this.pal[2]; ctx.globalAlpha = 0.85 * e; ctx.lineWidth = 1.5 + e;
      ctx.beginPath(); ctx.ellipse(x, cy, cr * 2.2, cr * 0.7, this.tilt, this.t * 9, this.t * 9 + 3.6); ctx.stroke();
      if (this.dark) { ctx.globalCompositeOperation = 'source-over'; glow(ctx, x, cy, cr * 1.6, '#020004', 0.95); ctx.globalCompositeOperation = 'lighter'; hot(ctx, x + cr * 0.6, cy - cr * 0.2, 2.5, this.pal[1], 0.8 * e); }
      else hot(ctx, x, cy, cr * 1.5, this.pal[1], 0.5 + 0.4 * e);
    } else {
      // the pop: its light held to ~1.2 tiles (a big one must not wash a crowd in colour), its glow in screen (it lifts
      // toward white and never past it), a tinted hot centre for 0.15 s and white only for a blink; rings and floor
      // light in the ground layer (drawFloor)
      const k = (this.t - this.popT) / (this.dur - this.popT), g = k < 0.15 ? k / 0.15 : 1, f = 1 - k, Rc = Math.min(R, 1.2 * R2PX), hk = (this.t - this.popT) / 0.15, dim = this.dim ?? 1;
      ctx.globalCompositeOperation = 'screen'; glow(ctx, x, cy, Rc * g, this.pal[2], 0.5 * f * f);
      ctx.globalCompositeOperation = 'lighter';
      if (hk < 1) hot(ctx, x, cy, Rc * 0.2 * g, this.core, 0.8 * (1 - hk) * dim);
      star(ctx, x, cy, Rc * 1.1 * g * (1 - k * 0.5), this.pal[2], 0.6 * f * dim, 0.2);
      if (k < 0.07) hot(ctx, x, cy, R * 0.14, '#ffffff', dim);
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }
  drawFloor(ctx) {
    if (this.t < this.popT) return;
    const [x, y] = P(this.x, this.y, this.z), R = this.R, k = (this.t - this.popT) / (this.dur - this.popT), f = 1 - k;
    ctx.globalCompositeOperation = 'lighter';
    ring(ctx, x, y, R * (0.2 + 0.8 * easeOut3(k)), this.pal[2], 0.7 * f * f); ring(ctx, x, y, R * (0.15 + 0.75 * easeOut3(k)), this.pal[1], 0.4 * f * f);
    floorGlow(ctx, x, y, Math.min(R, 1.2 * R2PX), this.pal[2], 0.15 * f);
  }
}
export function implode(x, y, z, r, pal = VOIDPAL, lift) { under(new Implode(x, y, z, r, pal, lift)); if (r >= 1.6) shockwave(x, y, z, r, { delay: 0.18, color: mixHex(pal[1], pal[2], 0.5) }); }

/** a slam's mark: a dent of tilted slabs and angular cracks racing out, tapered dark seams with a lit lip */
function taperPath(path, p, w0, w1) {
  const n = p.length / 2; if (n < 2) return;
  const L = [], R = [];
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1); let tx = p[b * 2] - p[a * 2], ty = p[b * 2 + 1] - p[a * 2 + 1];
    const d = Math.hypot(tx, ty) || 1, w = lerp(w0, w1, i / (n - 1)) / 2; tx /= d; ty /= d;
    L.push(p[i * 2] - ty * w, p[i * 2 + 1] + tx * w); R.push(p[i * 2] + ty * w, p[i * 2 + 1] - tx * w);
  }
  path.moveTo(L[0], L[1]); for (let i = 1; i < n; i++) path.lineTo(L[i * 2], L[i * 2 + 1]);
  for (let i = n - 1; i >= 0; i--) path.lineTo(R[i * 2], R[i * 2 + 1]);
  path.closePath();
}
function crackLegs(x, y, a, len, legs) {
  const out = [x, y]; let side = Math.random() < 0.5 ? -1 : 1;
  for (let i = 0; i < legs; i++) { if (i) { a += side * rand(0.3, 0.75); side = -side; } const l = (len / legs) * rand(0.6, 1.4); x += Math.cos(a) * l; y += Math.sin(a) * l * ISO; out.push(x, y); }
  return out;
}
class Cracks {
  constructor(x, y, z, r, life = 3.5, glowCol = null) {
    Object.assign(this, { x, y, z, r, life, t: 0, glowCol });
    const [cx, cy] = P(x, y, z), R = r * R2PX, nc = 6 + Math.round(r * 2.4), w = clamp(2.6 + r * 0.6, 3, 4.6);
    this.path = new Path2D(); this.lip = new Path2D(); this.lit = new Path2D(); this.shade = new Path2D();
    const seam = (pts, w0, w1) => { taperPath(this.path, pts, w0, w1); taperPath(this.lip, pts.map((v, j) => (j % 2 ? v + 1.3 : v + 0.4)), w0 * 0.35, 0.2); };
    const o = rand(TAU), K = 7, r0 = R * 0.07, r1 = R * rand(0.26, 0.32);
    for (let i = 0; i < K; i++) {
      const a0 = o + (i / K) * TAU + 0.04, a1 = o + ((i + 1) / K) * TAU - 0.04, rr = r1 * rand(0.8, 1.15), pth = i % 2 ? this.lit : this.shade;
      pth.moveTo(cx + Math.cos(a0) * r0, cy + Math.sin(a0) * r0 * ISO); pth.lineTo(cx + Math.cos(a0) * rr, cy + Math.sin(a0) * rr * ISO);
      pth.lineTo(cx + Math.cos((a0 + a1) / 2) * rr * 1.08, cy + Math.sin((a0 + a1) / 2) * rr * 1.08 * ISO); pth.lineTo(cx + Math.cos(a1) * rr, cy + Math.sin(a1) * rr * ISO);
      pth.lineTo(cx + Math.cos(a1) * r0, cy + Math.sin(a1) * r0 * ISO); pth.closePath();
      seam([cx + Math.cos(a0 - 0.04) * r0, cy + Math.sin(a0 - 0.04) * r0 * ISO, cx + Math.cos(a0 - 0.04) * rr, cy + Math.sin(a0 - 0.04) * rr * ISO], w * 0.8, w * 0.6);
    }
    for (let i = 0; i < nc; i++) {
      const a = (i / nc) * TAU + rand(-0.3, 0.3), d = R * (i % 3 === 2 ? rand(0.3, 0.5) : rand(0.6, 0.97)) - r1, legs = randi(3, 5);
      const pts = crackLegs(cx + Math.cos(a) * r1 * 0.95, cy + Math.sin(a) * r1 * 0.95 * ISO, a, d, legs);
      seam(pts, w, 0.6);
      for (let j = 1; j < legs - 1; j++) if (Math.random() < 0.45) seam(crackLegs(pts[j * 2], pts[j * 2 + 1], a + (Math.random() < 0.5 ? -1 : 1) * rand(0.5, 1), d * rand(0.18, 0.35), 2), w * 0.5, 0.4);
    }
    Object.assign(this, { cx, cy, R });
  }
  update(dt) { this.t += dt; return this.t < this.life; }
  draw(ctx) {
    const k = this.t / this.life, grow = easeOut3(Math.min(1, this.t / 0.14)), fade = Math.min(1, (1 - k) * 3);
    ctx.save();
    floorGlow(ctx, this.cx, this.cy, this.R * 0.36, '#0a0604', 0.4 * fade);
    ctx.globalAlpha = 0.3 * fade; ctx.fillStyle = '#000000'; ctx.fill(this.shade);
    ctx.globalAlpha = 0.16 * fade; ctx.fillStyle = '#fff0dc'; ctx.fill(this.lit);
    ctx.beginPath(); ctx.ellipse(this.cx, this.cy, this.R * 1.08 * grow + 2, (this.R * 1.08 * grow + 2) * ISO, 0, 0, TAU); ctx.clip();
    ctx.globalAlpha = 0.62 * fade; ctx.fillStyle = '#24160c'; ctx.fill(this.path);   // dark earth, not ink, with a warm lip
    ctx.globalAlpha = 0.4 * fade; ctx.fillStyle = '#ffd8a8'; ctx.fill(this.lip);
    if (this.t < 1) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = (this.glowCol ? 0.8 : 0.45) * (1 - this.t); ctx.fillStyle = this.glowCol || '#ff7a30'; ctx.fill(this.path); }   // embers cooling in the seams
    ctx.restore();
  }
}
/** a ground slam out to r tiles: cracks, rock chunks flung on arcs, low dust, a shock ring for big ones */
export function groundSlam(x, y, z, r, o = {}) {
  for (let i = 0; i < N(Math.min(12, 4 + r * 3)); i++) {
    const a = rand(TAU), d = r * rand(0.05, 0.3), s = r * rand(1.2, 2.4);
    mote({ k: 'puff', x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, z, vx: Math.cos(a) * s, vy: Math.sin(a) * s, vz: rand(0.6, 1.6), drag: 3, life: rand(0.8, 1.3), size: 6 + r * 1.5, size1: 14 + r * 4, col: o.dust || '#7a6a58', alpha: 0.5, v: randi(0, 3), vr: rand(-1, 1), sq: 0.7 });
  }
  shards(x, y, z, Math.min(14, 5 + r * 4), o.chunks || ['#5a4a3a', '#6a5a48', '#3a3028'], 0.9 + r * 0.4, { size: 1.1 + r * 0.15 });
  add(new Cracks(x, y, z, r * 0.95, 1.6, o.glow || null), 'ground');
  if (r >= 1.2 || o.shock) shockwave(x, y, z, r * 1.15, { color: o.ring || '#ffe0b0' });
  host.shake(Math.min(12, 2 + r * 3));
}

/** a column of light from the sky: a thin ray feels its way down, then the shaft slams, narrows and fades */
class Pillar {
  // o: dur, maxW (px: the widest it gets), core (its middle's colour) and coreA, floor (the glow at its foot)
  constructor(x, y, z, col, r = 1, o = {}) { Object.assign(this, { x, y, z, col, r, t: 0, dur: 0.9, maxW: 999, core: '#ffffff', coreA: 0.95, floor: 0.8 }, o); this.body = deep(col, 0.25); }
  update(dt) {
    const was = this.t; this.t += dt;
    if (was < 0.08 && this.t >= 0.08) { sparks(this.x, this.y, this.z + 0.1, 18, this.col, 1.2, 1.3); host.flash(this.col, 0.12, this.x, this.y, this.z); host.shake(5); }
    if (this.t > 0.08 && Math.random() < 0.6) { const a = rand(TAU), d = rand(0, this.r * 0.5); mote({ k: 'ember', x: this.x + Math.cos(a) * d, y: this.y + Math.sin(a) * d, z: this.z + rand(0, 1), vz: rand(3, 8), life: rand(0.4, 0.8), size: rand(1.5, 2.5), col: this.col }); }
    return this.t < this.dur;
  }
  draw(ctx) {
    const [x, y] = P(this.x, this.y, this.z), H = 340, W = 22 * this.r;
    ctx.globalCompositeOperation = 'lighter';
    if (this.t < 0.08) { const f = this.t / 0.08; ctx.strokeStyle = this.col; ctx.globalAlpha = 0.8; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, y - H); ctx.lineTo(x, y - H + H * f); ctx.stroke(); }
    else {
      const k = (this.t - 0.08) / (this.dur - 0.08), w = Math.min(this.maxW / 1.8, W * (1.4 - k * 1.1)), a = k < 0.1 ? 1 : 1 - (k - 0.1) / 0.9;
      for (const [ww, c, al] of [[w * 1.8, this.body, 0.35], [w, this.col, 0.75], [w * 0.3, this.core, this.coreA]]) {
        const g = ctx.createLinearGradient(0, y - H, 0, y); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.5, c); g.addColorStop(1, c);
        ctx.globalAlpha = a * al * addK; ctx.fillStyle = g; ctx.fillRect(x - ww / 2, y - H, ww, H);
      }
      floorGlow(ctx, x, y, W * 3.5, this.col, a * this.floor); ring(ctx, x, y, W * (1.5 + 3 * easeOut3(k)), this.col, a * Math.min(1, this.floor * 1.25));
      streak(ctx, x, y - 4, 140 * this.r * (1 - k * 0.5), 4, this.col, a * 0.9 * Math.min(1, this.floor * 1.25));
      hot(ctx, x, y - 6, Math.min(W * 0.9, this.maxW * 0.4), this.core, a * this.coreA);
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }
}
export function pillar(x, y, z, col, r, o) { add(new Pillar(x, y, z, col, r, o), o?.layer); }

/** a weapon smear: a tapered crescent swept past the target in the swing's tilted plane, a white edge on its leading rim */
class Smear {
  constructor(u, m, col, o = {}) {
    const [ax, ay] = P(u.x, u.y, u.z, 18), [bx, by] = P(m.x, m.y, m.z, 16);
    Object.assign(this, { ax, ay, bx, by, col, t: 0, dur: o.dur || 0.24, swing: o.swing || 0.11, r: o.r || 24, w: o.w || 10, span: o.span || 2.3, flip: o.flip ?? (Math.random() < 0.5), tilt: o.tilt ?? 0.55 });
    this.a = Math.atan2(by - ay, bx - ax); this.body = deep(col, 0.2);
  }
  update(dt) { this.t += dt; return this.t < this.dur; }
  draw(ctx) {
    const s = Math.min(1, this.t / this.swing), fade = this.t < this.swing ? 1 : 1 - (this.t - this.swing) / (this.dur - this.swing), e = easeOut3(s);
    const a0 = -this.span / 2, lead = a0 + this.span * e, tail = Math.max(a0, lead - this.span * 0.85), n = 14;
    const T = ctx.getTransform(); ctx.translate(this.bx, this.by); ctx.rotate(this.a + (this.flip ? Math.PI : 0)); ctx.scale(1, this.tilt);
    ctx.globalCompositeOperation = 'lighter';
    const arc = (r0, w, col, al) => { // a crescent from tail (thin) to lead (thick)
      ctx.beginPath();
      for (let i = 0; i <= n; i++) { const q = lerp(tail, lead, i / n); ctx.lineTo(Math.cos(q) * r0, Math.sin(q) * r0); }
      for (let i = n; i >= 0; i--) { const f = i / n, q = lerp(tail, lead, f), rr = r0 - w * (0.1 + 0.9 * f * f); ctx.lineTo(Math.cos(q) * rr, Math.sin(q) * rr); }
      ctx.closePath(); ctx.fillStyle = col; ctx.globalAlpha = al * fade * addK; ctx.fill();
    };
    arc(this.r + 3, this.w * 1.5, this.body, 0.45); arc(this.r, this.w, this.col, 0.85); arc(this.r, this.w * 0.28, '#ffffff', 0.95);
    if (s < 1) { const lx = Math.cos(lead) * this.r, ly = Math.sin(lead) * this.r; ctx.scale(1, 1 / this.tilt); hot(ctx, lx, ly * this.tilt, 6, '#ffffff', 0.9); }
    ctx.setTransform(T); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }
}
export function smear(u, m, col, o) { add(new Smear(u, m, col, o)); }
/** the contact: a bright cut across the foe, a star, sparks */
export function cut(m, col, o = {}) {
  add(new CrossFlare(m.x, m.y, m.z, { color: col, s: o.s || 0.45, dur: 0.16, lift: 16 }));
  sparks(m.x, m.y, m.z + 0.9, o.n || 6, col, o.force || 0.9, 0.6);
}
/** a lance thrust: a long streak from the tip through the line, a shock front at the end */
class Thrust {
  constructor(u, m, col, len = 1) { const [ax, ay] = P(u.x, u.y, u.z, 18), [bx, by] = P(m.x, m.y, m.z, 16); Object.assign(this, { ax, ay, bx, by, col, t: 0, dur: 0.22, len }); this.a = Math.atan2(by - ay, bx - ax); this.d = Math.hypot(bx - ax, by - ay); }
  update(dt) { this.t += dt; return this.t < this.dur; }
  draw(ctx) {
    const k = this.t / this.dur, e = easeOut3(Math.min(1, k * 2.5)), f = 1 - k, L = (this.d + 26) * this.len;
    const x = this.ax + Math.cos(this.a) * L * e * 0.5, y = this.ay + Math.sin(this.a) * L * e * 0.5;
    ctx.globalCompositeOperation = 'lighter';
    streak(ctx, x, y, L * e, 5, deep(this.col, 0.2), 0.7 * f, this.a); streak(ctx, x, y, L * e * 1.05, 1.8, this.col, f, this.a); streak(ctx, x, y, L * e * 0.8, 0.8, '#ffffff', f, this.a);
    const tx = this.ax + Math.cos(this.a) * L * e, ty = this.ay + Math.sin(this.a) * L * e;
    star(ctx, tx, ty, 10 * f + 4, this.col, f, this.a); hot(ctx, tx, ty, 4, '#ffffff', f);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }
}
export function thrust(u, m, col, len) { add(new Thrust(u, m, col, len)); }
/** a palm strike's shock front: a bulging crescent of compressed air bursting just past the foe (no farther: out on its
 *  own it read as a stray arc), gone in a quarter second */
class Front {
  constructor(u, m, col, big = 1) { const [ax, ay] = P(u.x, u.y, u.z, 16), [bx, by] = P(m.x, m.y, m.z, 14); Object.assign(this, { ax, ay, bx, by, col, t: 0, dur: 0.3, big }); this.a = Math.atan2(by - ay, bx - ax); }
  update(dt) { this.t += dt; return this.t < this.dur; }
  draw(ctx) {
    const k = this.t / this.dur, e = easeOut3(k), f = (1 - k) * (1 - k), d = 4 + 16 * e * this.big, x = this.bx + Math.cos(this.a) * d, y = this.by + Math.sin(this.a) * d * 0.7;
    const T = ctx.getTransform(); ctx.translate(x, y); ctx.rotate(this.a); ctx.scale(0.5, 1);
    ctx.globalCompositeOperation = 'lighter';
    for (const [r, w, c, al] of [[13 + 9 * e, 7, deep(this.col, 0.25), 0.5], [13 + 9 * e, 3, this.col, 0.9], [13 + 9 * e, 1, '#ffffff', 0.8]]) {
      ctx.strokeStyle = c; ctx.lineWidth = w * f + 0.5; ctx.globalAlpha = al * f * addK; ctx.beginPath(); ctx.arc(0, 0, r * this.big, -1.1, 1.1); ctx.stroke();
    }
    ctx.setTransform(T);
    if (k < 0.2) { hot(ctx, this.bx, this.by, 12 * this.big, '#ffffff', 1 - k / 0.2); star(ctx, this.bx, this.by, 18 * this.big, this.col, 1 - k / 0.2); }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }
}
export function palmFront(u, m, col, big) { add(new Front(u, m, col, big)); }
/** a frost burst: ice shards flung, crystal spikes rising from the floor, a rime ring, cold mist */
class Crystals {
  constructor(x, y, z, r) {
    Object.assign(this, { x, y, z, r, t: 0, dur: 1.6 });
    this.spikes = Array.from({ length: N(Math.round(7 + r * 5)) }, () => { const a = rand(TAU), d = Math.sqrt(Math.random()) * r * 0.85; return { x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, h: rand(10, 24) * (1 - d / r * 0.5), w: rand(3, 6), lean: rand(-0.4, 0.4), dl: d / r * 0.12 }; });
    this.spikes.sort((a, b) => a.x + a.y - b.x - b.y);
  }
  update(dt) { this.t += dt; if (!this.broke && this.t > 1.1) { this.broke = true; for (const s of this.spikes.slice(0, 6)) shards(s.x, s.y, this.z, 2, ['#e8faff', '#a8e0ff'], 0.5, { size: 0.8, add: true }); } return this.t < this.dur; }
  draw(ctx) {
    for (const s of this.spikes) {
      const g = easeOut3(clamp((this.t - s.dl) / 0.12, 0, 1)), f = this.t > 1.1 ? 1 - (this.t - 1.1) / 0.5 : 1; if (g <= 0 || f <= 0) continue;
      const [x, y] = P(s.x, s.y, this.z), h = s.h * g, tx = x + s.lean * h;
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 0.85 * f;
      ctx.fillStyle = '#6ab8e8'; ctx.beginPath(); ctx.moveTo(x - s.w, y); ctx.lineTo(tx, y - h); ctx.lineTo(x, y + 1); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#d8f6ff'; ctx.beginPath(); ctx.moveTo(x, y + 1); ctx.lineTo(tx, y - h); ctx.lineTo(x + s.w, y); ctx.closePath(); ctx.fill();
      ctx.globalCompositeOperation = 'lighter'; hot(ctx, tx, y - h, 3, '#ffffff', 0.6 * f);
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }
}
export function frostBurst(x, y, z, r) {
  add(new Crystals(x, y, z, r));
  shards(x, y, z + 0.3, Math.round(10 + r * 6), ['#e8faff', '#b8ecff', '#7ac8ff'], 1.2 + r * 0.4, { long: 1.8, add: true, lit: '#ffffff' });
  puffs(x, y, z, Math.round(4 + r * 3), '#cfefff', 9 + r * 2, { alpha: 0.4, spread: r * 1.4, add: true });
  shockwave(x, y, z, r * 1.2, { color: '#d0f4ff', dustCol: '#c8e8ff' });
  implode(x, y, z, r * 0.6, IMPLODE.frost, 14);
}
/** a cone of flame tongues licking out from (u) toward an angle */
export function flameCone(x, y, z, ang, r, n = 18, pal = HEART) {
  for (let i = 0; i < N(n); i++) {
    const a = ang + rand(-0.5, 0.5), s = rand(2.5, 5.5) * r / 2;
    mote({ k: 'tongue', x, y, z: z + 0.6, vx: Math.cos(a) * s, vy: Math.sin(a) * s, vz: rand(0.2, 1.4), drag: 1.6, life: rand(0.35, 0.6) * Math.max(1, r / 2), size: rand(5, 8), size1: rand(14, 22), cols: pal, v: randi(0, 2) });
  }
}
/** the Ninja's dash: a dark streak along the path with after-images, gone in a breath */
class ShadowDash {
  // the Ninja's dash from foe to foe: a short curved comet (a tile at most) running along a bowed path, never a beam
  constructor(pts, col) { this.pts = pts.map(([x, y, z]) => P(x, y, z, 14)); Object.assign(this, { col, t: 0, dur: 0.25 + pts.length * 0.11 }); this.dc = deep(col, 0.3); }
  update(dt) { this.t += dt; return this.t < this.dur; }
  draw(ctx) {
    const n = this.pts.length - 1, f = Math.min(1, this.t / (this.dur - 0.2)) * n * 1.25, fade = 1 - this.t / this.dur * 0.5;
    ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
    for (let i = 0; i < n; i++) {
      const k = f - i * 1.25; if (k <= 0) break;
      const [ax, ay] = this.pts[i], [bx, by] = this.pts[i + 1], len = Math.hypot(bx - ax, by - ay) || 1, sg = i % 2 ? 0.22 : -0.22;
      const cx = (ax + bx) / 2 - (by - ay) * sg, cy = (ay + by) / 2 + (bx - ax) * sg, Q = (u) => { const v = 1 - u; return [v * v * ax + 2 * v * u * cx + u * u * bx, v * v * ay + 2 * v * u * cy + u * u * by]; };
      const u1 = Math.min(1, k), u0 = clamp(k - Math.min(1, 60 / len), 0, 1);
      if (u0 < 1) {
        let [px, py] = Q(u0);
        for (let j = 1; j <= 6; j++) {   // tapering from the head back
          const [qx, qy] = Q(u0 + (u1 - u0) * j / 6), w = j / 6;
          for (const [lw, c, a] of [[8, this.dc, 0.4], [3.2, this.col, 0.85], [1.1, '#ffffff', 1]]) { ctx.strokeStyle = c; ctx.lineWidth = lw * w; ctx.globalAlpha = a * w * fade * addK; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(qx, qy); ctx.stroke(); }
          px = qx; py = qy;
        }
      }
      if (k >= 1) { const al = Math.max(0, 1 - (k - 1) * 1.2) * fade; star(ctx, bx, by, 14, this.col, al, i); hot(ctx, bx, by, 4.5, '#ffffff', al); }
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }
}
export function shadowDash(pts, col) { add(new ShadowDash(pts, col)); }
/** a big kill: the body bursts in its colour, a dark ring, shards */
export function bigKill(m, col) {
  implode(m.x, m.y, m.z, m.boss ? 2.2 : 1.3, m.boss ? VOIDPAL : SUNPAL, 22);
  groundSlam(m.x, m.y, m.z, m.boss ? 1.8 : 1.1, { chunks: ['#3a1010', '#5a1a1a', '#2a0808'], dust: '#5a3030', glow: col });
}
export { sparks, puffs, shards };

// ---------------------------------------------------------------- the frame
export function update(dt) {
  clock += dt; while (pops.length && clock - pops[0].t > 0.4) pops.shift();
  addK =Math.max(0.6, Math.min(1, 1.1 - 0.012 * (effects.top.length + effects.ground.length + effects.depth.length))) * (host.low ? 0.85 : 1);
  for (const L of [effects.ground, effects.top, effects.depth]) for (let i = L.length - 1; i >= 0; i--) if (!L[i].update(dt)) L.splice(i, 1);
  updateMotes(dt);
}
export function drawGround(ctx) { for (const e of effects.ground) e.draw(ctx); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; }
export function drawTop(ctx) { for (const e of effects.top) e.draw(ctx); drawMotes(ctx); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; }
export function clear() { effects.ground.length = 0; effects.top.length = 0; effects.depth.length = 0; motes.length = 0; pops.length = 0; }
export const count = () => effects.ground.length + effects.top.length + effects.depth.length + motes.length;
/** the effects drawn among the bodies (render.js puts each at its x + y in the depth pass) */
export const depthFx = () => effects.depth;
// the kit's brushes and layers, for battle/shotart.js (projectiles) and battle/skillart.js (the skills' set pieces)
export const K = { glow, hot, floorGlow, ring, streak, star, add, under, popAt, nearHero, mote, glowSprite, hotSprite, ringSprite, puffSprite, tongueSprite, P, N, deep, ISO, R2PX, floorEllipse, Scorch, Cracks,
  get low() { return host.low; }, get addK() { return addK; }, shake: (a) => host.shake(a), flash: (c, d, x, y, z) => host.flash(c, d, x, y, z), easeOut, easeOut3, lerp, clamp };
