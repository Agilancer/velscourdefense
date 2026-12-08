// The skills' set pieces, laid over battle/spellfx.js's blasts: a rune circle burning into the ground where each one is
// cast (painted once per colour: a double ring of glyphs round a hexagram, laid flat on the iso floor and turning),
// VELSCOUR's summoned allies called up as apparitions (Cinder the elder wyrm over the Dragon Knight, a cannon beside the
// Gunner, phantom knights charging out of the Lancer's lance, the storm totem), a sun with god rays over the Paladin,
// ice spikes erupting under the Death Knight's foe. And the skills that stay on the field (zones) drawn whole: the
// totem under its thundercloud, the jelly dome, the whirlwind's ribbons, the eclipse blade, the raven murder.
// skill(e, R) runs on the sim's 'skill' event; drawZone(ctx, z, t, b) for each zone, under the camera transform.
import { TAU, rand, randi, chance, clamp, rgba, makeCanvas, RNG } from '../core/util.js';
import { isoX, isoY, HZ } from '../art/terrain.js';
import { drawSummon } from '../art/summons.js';
import { K, sparks, puffs, shards, crossFlare, forkStrike, mixHex } from './spellfx.js';
import { drawCrow, RANG, put, ribbon, gunSpot, heldW } from './shotart.js';

const P = (x, y, z = 0, lift = 0) => [isoX(x, y), isoY(x, y, z) - lift];
const ease = (k) => 1 - (1 - k) ** 3, back = (k) => 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2;
const env = (t, dur, a = 0.12, b = 0.3) => Math.min(1, t / a, (dur - t) / (dur * b));

// ---------------------------------------------------------------- the rune circle
const runes = new Map();
// fine: for the big circles (lines half as heavy, the outer rings and the glyph band only, no star to alias)
function runeTex(col, fine) {
  const key = fine ? col + '/f' : col;
  let c = runes.get(key);
  if (c) return c;
  c = makeCanvas(256, 256);
  const x = c.getContext('2d'), rng = new RNG('runes'), lit = mixHex(col, '#ffffff', 0.55), lw = fine ? 0.6 : 1;
  x.translate(128, 128); x.lineCap = 'round'; x.lineJoin = 'round';
  x.shadowColor = col; x.shadowBlur = 6;
  const ring = (r, w, s = lit) => { x.strokeStyle = s; x.lineWidth = w * lw; x.beginPath(); x.arc(0, 0, r, 0, TAU); x.stroke(); };
  ring(121, 3.2); ring(113, 1.2, col); ring(86, 1.6);
  if (!fine) { ring(46, 1.4, col); ring(40, 0.8); }
  // glyphs between the outer rings: each a few strokes in a little box, standing on the circle
  x.strokeStyle = lit; x.lineWidth = 1.4 * lw;
  for (let i = 0; i < 28; i++) {
    x.save(); x.rotate(i / 28 * TAU); x.translate(0, -99.5);
    x.beginPath();
    for (let s = 0; s < 3; s++) { const ax = rng.range(-4, 4), ay = rng.range(-6, 6); x.moveTo(ax, ay); rng.next() < 0.5 ? x.lineTo(rng.range(-4, 4), rng.range(-6, 6)) : x.arc(ax, ay, rng.range(1.5, 3), 0, rng.range(2, 6)); }
    x.stroke(); x.restore();
  }
  if (!fine) {   // a hexagram in the middle ring, ticks round the inner one
    x.strokeStyle = lit; x.lineWidth = 1.5;
    for (const o of [0, Math.PI]) { x.beginPath(); for (let i = 0; i <= 3; i++) { const a = o + i * TAU / 3 - Math.PI / 2; x.lineTo(Math.cos(a) * 86, Math.sin(a) * 86); } x.stroke(); }
    x.lineWidth = 1;
    for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; x.beginPath(); x.moveTo(Math.cos(a) * 46, Math.sin(a) * 46); x.lineTo(Math.cos(a) * (i % 2 ? 52 : 58), Math.sin(a) * (i % 2 ? 52 : 58)); x.stroke(); }
  }
  x.fillStyle = lit; for (let i = 0; i < 6; i++) { const a = i / 6 * TAU - Math.PI / 2; x.beginPath(); x.arc(Math.cos(a) * 86, Math.sin(a) * 86, 3 * lw, 0, TAU); x.fill(); }
  runes.set(key, c);
  return c;
}
/** the rune texture flat on the floor at screen (x, y), radius R px, turned a */
function runeAt(ctx, x, y, R, col, a, alpha, rot = 0) {
  if (alpha <= 0.01 || R < 1) return;
  const T = ctx.getTransform(); ctx.translate(x, y); ctx.scale(1, K.ISO); ctx.rotate(rot);
  ctx.globalAlpha = Math.min(1, alpha * K.addK); ctx.drawImage(runeTex(col, R > 64), -R, -R, R * 2, R * 2);
  ctx.setTransform(T);
}
// a rune burns in bright for a beat, then holds faint while the spell plays out; five at most on the field
const lit = [];
class Rune {
  constructor(x, y, z, r, col, o = {}) { Object.assign(this, { x, y, z, r, col, t: -(o.delay || 0), dur: o.dur || 1.3, spin: o.spin ?? 1.2, rot: rand(TAU), peak: o.peak ?? 0.62, hold: o.hold ?? 0.3, inner: o.inner ?? true, end: Infinity }); }
  update(dt) { this.t += dt; return this.t < Math.min(this.dur, this.end + 0.15); }
  draw(ctx) {
    if (this.t < 0) return;
    const k = this.t / this.dur, [x, y] = P(this.x, this.y, this.z), R = this.r * K.R2PX * (0.35 + 0.65 * back(Math.min(1, this.t / 0.22)));
    const s = this.hold + (this.peak - this.hold) * clamp(1 - (this.t - 0.15) / 0.2, 0, 1);
    const a = s * Math.min(1, this.t / 0.08) * (k > 0.65 ? (1 - k) / 0.35 : 1) * clamp((this.end + 0.15 - this.t) / 0.15, 0, 1);
    if (a <= 0.01) return;
    const rot = this.rot + this.t * this.spin;
    ctx.globalCompositeOperation = 'lighter';
    K.floorGlow(ctx, x, y, R * 1.05, this.col, 0.5 * a);
    runeAt(ctx, x, y, R, this.col, 0, a, rot);
    if (this.inner) runeAt(ctx, x, y, R * 0.55, this.col, 0, a * 0.7, -rot * 1.8);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }
}
export function rune(x, y, z, r, col, o) {
  for (let i = lit.length - 1; i >= 0; i--) if (lit[i].t >= Math.min(lit[i].dur, lit[i].end)) lit.splice(i, 1);
  if (lit.length >= 5) { const old = lit.shift(); old.end = Math.max(0, old.t); }   // the oldest fades out fast
  const n = new Rune(x, y, z, r, col, o);
  lit.push(n);
  return K.add(n, 'ground');
}

// ---------------------------------------------------------------- apparitions: VELSCOUR's summons called up as spirits
const W = (x, y, z, dx, h) => ({ x: x + dx / 64, y: y - dx / 64, z: z + h / HZ });   // dx px right of (x, y, z), h px up
const RIM = [[-1, 0], [1, 0], [0, -1], [0, 1]];
class Apparition {
  // o: h px, dur, state (u: one frame of it), flip (VELSCOUR's sheets face right), col (its spirit light), lift px, vx vy
  // (tiles/s), beats [s] (its 'atk' frame, onBeat), ghost (fainter), trail (afterimages and speed lines), enter (rises in,
  // growing), pop (lands with a punch), kick (px of recoil on a beat), burst (motes of this colour as it goes), body (its
  // sprite's alpha), glaze (its light laid over the paint), aura (its glow, x), rim (the rim's colour), lean (radians
  // forward), fade (s: coming apart), fadeAll (the whole body fades as it comes apart, no wipe), rear ([t, dur]: it rears
  // up before it strikes), stride (a charge: bobs, stretched along its run, kicking dust), alpha, stand (among the bodies),
  // crowd (its light halved while more than 4 foes are within 1.5 tiles: a charge into a pack must not glaze it; its glaze to
  // 0.04 then), rimW / rimA (the rim's width, px, and strength), flare (the white flare as it appears, 0.42), solid (a thing,
  // not a spirit: no glow, no floor light, no glaze), fadeIn (s: from nothing)
  constructor(id, x, y, z, o) { Object.assign(this, { id, x, y, z, t: -(o.delay || 0), h: 60, dur: 1.2, state: 'idle', atk: 'attack', lift: 0, vx: 0, vy: 0, col: '#ffffff', ghost: 0, beats: [], bi: 0, hitT: 9, kick: 0 }, o); this.lit = mixHex(this.col, '#ffffff', 0.45); }
  get out() { const D = this.fade || Math.min(0.35, this.dur * 0.35); return clamp((this.t - (this.dur - D)) / D, 0, 1); }
  update(dt) {
    this.t += dt;
    if (this.t >= 0) { this.x += this.vx * dt; this.y += this.vy * dt; }
    if (this.bi < this.beats.length && this.t >= this.beats[this.bi]) { this.bi++; this.hitT = 0; this.onBeat?.(this); }
    this.hitT += dt;
    if (this.crowd && B && (this._ck = (this._ck ?? 0) - dt) <= 0) { this._ck = 0.1; let n = 0; for (const m of B.monsters) if ((m.x - this.x) ** 2 + (m.y - this.y) ** 2 < 2.25) n++; this.dimK = n > 4 ? 0.5 : 1; }
    const out = this.out;
    if (out > 0) {   // it comes apart from the feet up in embers of its own light
      if (Math.random() < dt * (K.low ? 12 : 30) * this.h / 60) K.mote({ k: 'ember', ...W(this.x, this.y, this.z, rand(-0.3, 0.3) * this.h, this.lift + this.h * out), vz: rand(0.8, 2), vx: rand(-0.3, 0.3), vy: rand(-0.3, 0.3), life: rand(0.4, 0.8), size: rand(1.2, 2.2), col: chance(0.5) ? this.lit : this.col });
      if (this.burst && !this.burst_) { this.burst_ = true; sparks(this.x, this.y, this.z + this.h * 0.5 / HZ, 8, this.burst, 1, 0.8); if (this.stride) K.add(new Thrust(this.x, this.y, this.z, this.vx, this.vy, this.h)); }
    } else if (this.stride && this.t >= 0 && (this.vx || this.vy) && (this._dk = (this._dk ?? 0) - dt) <= 0) {   // dust kicked up at its heels
      this._dk = 0.1; puffs(this.x - this.vx * 0.04, this.y - this.vy * 0.04, this.z, 1, '#8a7864', 5, { alpha: 0.3, spread: 0.15, up: 0.4 });
    }
    return this.t < this.dur;
  }
  draw(ctx) {
    if (this.t < 0) return;
    const out = this.out, a = Math.min(1, this.t / (this.fadeIn ?? 0.12)) * (1 - out * (this.fadeAll ? 1 : 0.3)) * (this.alpha ?? 1), en = this.enter ? ease(Math.min(1, this.t / 0.25)) : 1;
    const rb = this.rear ? Math.sin(Math.PI * clamp((this.t - this.rear[0]) / this.rear[1], 0, 1)) : 0;   // it rears back before it strikes
    const run = this.stride && (this.vx || this.vy) ? Math.abs(Math.sin(this.t * 7 * Math.PI)) : 0;   // a charge's stride: bob and stretch
    const h = this.h * (this.enter ? 0.85 + 0.15 * en : 1) * (this.pop ? 1 + 0.15 * Math.max(0, 1 - this.t / 0.12) : 1) * (1 + 0.03 * rb);
    const fx = this.flip ? -1 : 1, kick = this.kick * Math.max(0, 1 - this.hitT / 0.12);
    const [x0, y] = P(this.x, this.y, this.z, this.lift + (this.lift ? Math.sin(this.t * 3) * 3 : 0) - (1 - en) * 20 + 6 * rb + 3 * run), x = x0 - fx * kick;
    const st = this.hitT < 0.12 && this.beats.length ? this.atk : this.t < 0.3 && this.rise ? 'summoned' : this.state;
    const o = { state: st, u: st === 'summoned' ? this.t / 0.3 : st === this.state ? this.u : undefined, t: this.t, fps: 8, flip: this.flip, cut: this.fadeAll ? 0 : out, lean: this.lean, sx: this.stride ? 1.12 : 1 }, dk = this.dimK ?? 1, aura = (this.aura ?? 1) * dk;
    ctx.globalCompositeOperation = 'lighter';
    if (!this.solid) { K.glow(ctx, x, y - h * 0.5, h * 0.8, this.col, 0.28 * a * aura); if (!this.lift) K.floorGlow(ctx, x, y, h * 0.45, this.col, 0.35 * a * aura); }
    if (this.trail && (this.vx || this.vy) && out < 1) {   // afterimages along its charge, speed lines behind it
      const sx = (this.vx - this.vy) * 32, sy = (this.vx + this.vy) * 16, ang = Math.atan2(sy, sx) + Math.PI;
      // (in the rim's darker gold, not its pale light: three pale copies read as a cream knight)
      [0.12, 0.07, 0.035].forEach((g, i) => { const [tx, ty] = P(this.x - this.vx * 0.05 * (i + 1), this.y - this.vy * 0.05 * (i + 1), this.z, this.lift); drawSummon(ctx, this.id, tx, ty, h, { ...o, tint: this.rim || this.col, alpha: g * a * dk }); });
      for (let i = 0; i < 3; i++) { const l = h * (0.7 + (i % 2) * 0.3); K.streak(ctx, x + Math.cos(ang) * (h * 0.25 + l / 2), y - h * (0.3 + i * 0.2) + Math.sin(ang) * (h * 0.25 + l / 2), l, 1.1, this.lit, 0.5 * a, ang); }
    }
    // a rim of its light, the body a little see-through, the light laid over it, and a white flare as it appears
    const rw = this.rimW ?? 1.5;
    for (const [ox, oy] of RIM) drawSummon(ctx, this.id, x + ox * rw, y + oy * rw, h, { ...o, tint: this.rim || this.col, alpha: (this.rimA ?? (this.ghost ? 0.45 : 0.3)) * a * (this.solid ? a : 1) * dk * dk });   // (a solid one's rim fades in after its body)
    // (in a crowd a see-through body at 0.8: its rim, four copies in light under it, showed through as a cream wash)
    ctx.globalCompositeOperation = 'source-over';
    if (!drawSummon(ctx, this.id, x, y, h, { ...o, alpha: (dk < 1 ? Math.max(0.8, this.body ?? 0.8) : this.body ?? 0.8) * a })) return;
    ctx.globalCompositeOperation = 'lighter';
    const gz = this.solid ? 0 : (this.glaze ?? (this.ghost ? 0.2 : 0.12)) * (dk < 1 ? 0.5 : 1);   // (a crowd: 0.04 for the knights)
    if (gz > 0) drawSummon(ctx, this.id, x, y, h, { ...o, tint: this.lit, alpha: gz * a * dk });
    const fl = Math.max(0, 1 - this.t / 0.1) * (this.flare ?? 0.42) * dk * dk;   // (in a crowd a quarter: it read as a cream knight)
    if (fl > 0.02) drawSummon(ctx, this.id, x, y, h, { ...o, tint: '#ffffff', alpha: fl });
    if (out > 0 && out < 1) K.glow(ctx, x, y - h * out, h * 0.35, this.lit, 0.5 * a);   // the line where it comes apart
    this.after?.(ctx, x, y, h, a);
    ctx.globalCompositeOperation = 'source-over';
  }
}
/** a phantom knight's blow as its charge ends: a gold thrust streaking on along its run, a ring on the floor, a hot point */
class Thrust {
  constructor(x, y, z, vx, vy, h) { Object.assign(this, { x, y, z, h, t: 0, dur: 0.28, ang: Math.atan2((vx + vy) * 16, (vx - vy) * 32) }); }
  update(dt) { this.t += dt; return this.t < this.dur; }
  draw(ctx) {
    const k = this.t / this.dur, f = 1 - k, [x, y] = P(this.x, this.y, this.z), cy = y - this.h * 0.45, c = Math.cos(this.ang), sn = Math.sin(this.ang), d = 10 + 26 * ease(k);
    ctx.globalCompositeOperation = 'lighter';
    K.streak(ctx, x + c * d, cy + sn * d, 34 + 20 * k, 1.6, '#ffe0a0', 0.85 * f, this.ang); K.streak(ctx, x + c * d, cy + sn * d, 18, 0.8, '#ffffff', 0.7 * f, this.ang);
    K.ring(ctx, x + c * 8, y + sn * 4, 8 + 22 * ease(k), '#ffd870', 0.6 * f * f);
    if (k < 0.3) K.hot(ctx, x + c * 12, cy + sn * 12, 6, '#fff4d0', 1 - k / 0.3);
    ctx.globalCompositeOperation = 'source-over';
  }
}
// one that stands on the ground (the cannon, the knights) is drawn among the bodies, in depth order (battle/render.js)
const stand = [];
const appear = (id, x, y, z, o) => { const a = new Apparition(id, x, y, z, o); if (o.stand) { if (stand.length > 24) stand.shift(); stand.push(a); } else K.add(a); return a; };
export const standing = () => stand;
export function updateSkills(dt) { for (let i = stand.length - 1; i >= 0; i--) if (!stand[i].update(dt)) stand.splice(i, 1); }
export function clearSkills() { stand.length = 0; lit.length = 0; }

// ---------------------------------------------------------------- Cinder's breath: a stream of fire from the wyrm's jaws
// pouring along a bent path onto the foes: two dozen flame puffs travelling jaws to ground, growing as they go and
// cooling white-yellow to orange to deep red, re-dealt every few frames so it flickers; a thin white-hot core for the
// first third over a faint underlay; dark smoke curling off its far end; a flat fan of fire splashing out where it lands
const hr = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
class Breath {
  constructor(wyrm, u, ang, r) { Object.assign(this, { wyrm, u, ang, r, t: -0.2, dur: 1 }); }
  update(dt) {
    this.t += dt;
    if (this.t > 0 && this.t < this.dur - 0.25 && Math.random() < dt * (K.low ? 18 : 40)) {
      const a = this.aim + rand(-0.2, 0.2), d = this.r * rand(0.45, 1);
      K.mote({ k: 'tongue', x: this.u.x + Math.cos(a) * d, y: this.u.y + Math.sin(a) * d, z: this.u.z, vx: Math.cos(a) * 1.2, vy: Math.sin(a) * 1.2, vz: rand(0.3, 1), drag: 2, life: rand(0.35, 0.6), size: rand(4, 6), size1: rand(10, 16), cols: ['#ffe9a8', '#ffc45a', '#ff9a30', '#f06a1c', '#c8420e', '#8a2608'], v: (rand(3) | 0) });
    }
    return this.t < this.dur;
  }
  get aim() { return this.ang + Math.sin(clamp(this.t / (this.dur - 0.2), 0, 1) * Math.PI * 1.5 - Math.PI * 0.75) * 0.4; }
  // the jaws sit behind the knight: the wyrm draws the jaw glow and the stream's first quarter right after its own body,
  // in depth order (root), and the rest pours on in the top layer (draw)
  root(ctx) { this.paint(ctx, true); }
  draw(ctx) { this.paint(ctx, false); }
  paint(ctx, root) {
    const w = this.wyrm, t = this.t, Q = 0.25;
    if (t < 0 || !w.mouth) return;
    const k = t / this.dur, a = Math.min(1, t / 0.08) * (k > 0.75 ? (1 - k) / 0.25 : 1), [mx, my] = w.mouth, aim = this.aim, reach = Math.min(1, t / 0.12);
    const [ex0, ey0] = P(this.u.x + Math.cos(aim) * this.r * 0.85, this.u.y + Math.sin(aim) * this.r * 0.85, this.u.z, 6);
    const ex = mx + (ex0 - mx) * reach, ey = my + (ey0 - my) * reach;   // the stream reaches the ground in its first beat
    // the path leaves the jaws forward (the way the wyrm faces, never straight down), then bends down onto the ground
    const fx = w.flip ? -1 : 1, cx = mx + fx * Math.max(60, Math.abs(ex - mx) * 0.8) * reach, cy = my + (ey - my) * 0.18;
    const at = (q) => { const p = 1 - q; return [p * p * mx + 2 * p * q * cx + q * q * ex, p * p * my + 2 * p * q * cy + q * q * ey]; };
    const tan = (q) => { const p = 1 - q, dx = 2 * p * (cx - mx) + 2 * q * (ex - cx), dy = 2 * p * (cy - my) + 2 * q * (ey - cy), l = Math.hypot(dx, dy) || 1; return [dx / l, dy / l]; };
    const pts = []; for (let i = 0; i <= 16; i++) pts.push(...at(i / 16));
    ctx.globalCompositeOperation = 'lighter';
    const cut = (n) => root ? [0, 4] : [4, n - 1];   // (point 4 of the 16 steps: Q)
    wedge(ctx, pts, 3, 26, '#c8380c', 0.2 * a, t + 1.3, 0.5, ...cut(17));   // a faint underlay: the puffs break its edge up
    wedge(ctx, pts.slice(0, 14), 1.5, 6, '#ffe6a0', 0.5 * a, t + 2.1, 0.2, ...cut(7));   // the white-hot core, the first third only
    // the stream: each puff runs jaws to ground (q), re-dealt (size, spin, offset) each time round and jittered every
    // 3 frames, so it flickers and pours instead of sitting still
    const N = K.low ? 15 : 22, fr = Math.floor(t * 20);
    for (let i = 0; i < N; i++) {
      const g = i / N + t * 2.4, q = g % 1, gen = Math.floor(g) * 31 + i, r1 = hr(gen, 1), r2 = hr(gen, 2);
      if (root !== q < Q) continue;
      const [px, py] = at(q), [tx, ty] = tan(q), j = (hr(fr, i) - 0.5) * 2 * (3 + 8 * q), sz = Math.max(14, (8 + 30 * q) * (0.7 + 0.6 * r1));
      const col = q < 0.18 ? '#ffd890' : q < 0.4 ? '#ffb030' : q < 0.65 ? '#ff6a18' : '#d03008';
      const al = a * (0.7 + 0.3 * hr(fr, i + 50)) * Math.min(1, q / 0.06) * (q > 0.9 ? (1 - q) / 0.1 : 1) * (q < 0.2 ? 0.85 : 0.78);
      if (al <= 0.01) continue;
      const T = ctx.getTransform(); ctx.translate(px - ty * j, py + tx * j); ctx.rotate(r2 * TAU + t * (r1 - 0.5) * 6);
      // the puffs in screen (where they pile up, over each other or a hero the stream passes over, they near their own
      // colour and never burn to white); their small hearts in light
      ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = Math.min(1, al * K.addK); ctx.drawImage(K.puffSprite(col, gen & 3), -sz / 2, -sz / 2, sz, sz); ctx.setTransform(T);
      ctx.globalCompositeOperation = 'lighter';
      if (q < 0.6) K.hot(ctx, px - ty * j, py + tx * j, sz * 0.28, q < 0.3 ? '#ffe0a0' : '#ffd080', 0.45 * al);   // each puff's hot heart
    }
    if (root) { K.glow(ctx, mx, my, 18, '#ffb040', 0.6 * a); K.hot(ctx, mx, my, 4, '#ffe8b0', a); ctx.globalAlpha = 1; return; }
    // where it lands: a flat fan of fire splashing out sideways along the ground, tongues licking up out of it
    const gx = -Math.sin(aim), gy = Math.cos(aim), sxp = (gx - gy) * 32, syp = (gx + gy) * 16, sl = Math.hypot(sxp, syp) || 1;
    const fwx = (Math.cos(aim) - Math.sin(aim)) * 32, fwy = (Math.cos(aim) + Math.sin(aim)) * 16, fwl = Math.hypot(fwx, fwy) || 1;
    if (reach >= 1) {
      for (let j = 0; j < 8; j++) {
        const side = j / 7 * 2 - 1, u = (t * 2.2 + hr(j, 3)) % 1, d = side * (10 + 34 * u), fw = 4 + 14 * u;
        const x = ex + sxp / sl * d + fwx / fwl * fw, y = ey + syp / sl * d + fwy / fwl * fw, s = 12 + 16 * u;
        ctx.globalAlpha = Math.min(1, a * 0.6 * (1 - u) * K.addK); ctx.drawImage(K.puffSprite(u < 0.3 ? '#ffc040' : u < 0.6 ? '#ff7a20' : '#b8300a', j & 3), x - s / 2, y - s * 0.22, s, s * 0.44);
      }
      for (let j = 0; j < 4; j++) {
        const side = (j / 3 * 2 - 1) * 0.85, x = ex + sxp / sl * side * 24, y = ey + syp / sl * side * 24, fl = 0.7 + 0.3 * Math.sin(t * 31 + j * 2), s = 11 + 4 * (j % 2);
        ctx.globalAlpha = Math.min(1, 0.6 * a * K.addK); ctx.drawImage(K.tongueSprite(j % 2 ? '#ff9a30' : '#ffc860', j % 3), x - s / 2, y - s * 1.5 * fl, s, s * 1.5 * fl);
      }
    }
    K.floorGlow(ctx, ex, ey, 52, '#ff6a18', 0.4 * a * reach);
    // dark smoke curling up off the far end (drawn over the fire, so its end has a dark edge)
    ctx.globalCompositeOperation = 'source-over';
    for (let i = 0; i < 6; i++) {
      const g = i / 6 + t * 1.6 + 0.37, u = g % 1, gen = Math.floor(g) * 13 + i, [px, py] = at(0.8 + u * 0.2), s = 20 + 14 * hr(gen, 4);
      ctx.globalAlpha = 0.22 * a * reach * Math.sin(u * Math.PI); ctx.drawImage(K.puffSprite('#2a1410', gen & 3), px - s / 2 + (hr(gen, 9) - 0.5) * 22, py - s / 2 - 8 - u * 22, s, s);
    }
    ctx.globalAlpha = 1;
  }
}
/** a jet widening from w0 to w1 px along pts (world px pairs), bright at its root, flickering, fading at its far end;
 *  i0..i1: only that stretch of it (the same widths and colours as drawn whole) */
function wedge(ctx, pts, w0, w1, col, a, t, flick, i0 = 0, i1 = pts.length / 2 - 1) {
  const n = pts.length / 2, L = [], R = [];
  for (let i = 0; i < n; i++) {
    const i0 = Math.max(0, i - 1), i1 = Math.min(n - 1, i + 1);
    let dx = pts[i1 * 2] - pts[i0 * 2], dy = pts[i1 * 2 + 1] - pts[i0 * 2 + 1]; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
    const f = i / (n - 1), ww = (w0 + (w1 - w0) * Math.pow(f, 0.8)) / 2 * (1 + flick * Math.sin(f * 13 - t * 29));
    L.push(pts[i * 2] - dy * ww, pts[i * 2 + 1] + dx * ww); R.push(pts[i * 2] + dy * ww, pts[i * 2 + 1] - dx * ww);
  }
  ctx.beginPath(); ctx.moveTo(L[i0 * 2], L[i0 * 2 + 1]);
  for (let i = i0 + 1; i <= i1; i++) ctx.lineTo(L[i * 2], L[i * 2 + 1]);
  for (let i = i1; i >= i0; i--) ctx.lineTo(R[i * 2], R[i * 2 + 1]);
  ctx.closePath();
  const g = ctx.createLinearGradient(pts[0], pts[1], pts[n * 2 - 2], pts[n * 2 - 1]), A = a * K.addK;
  g.addColorStop(0, rgba(col, A)); g.addColorStop(0.7, rgba(col, A * 0.8)); g.addColorStop(1, rgba(col, 0));
  ctx.globalAlpha = 1; ctx.fillStyle = g; ctx.fill();
}

// ---------------------------------------------------------------- the Paladin's sun
class Sun {
  constructor(x, y, z) { Object.assign(this, { x, y, z, t: 0, dur: 1.5 }); }
  update(dt) {
    this.t += dt;
    if (this.t < 1 && Math.random() < dt * 40) { const a = rand(TAU), d = rand(0.2, 1.9); K.mote({ k: 'ember', x: this.x + Math.cos(a) * d, y: this.y + Math.sin(a) * d, z: this.z, vz: rand(1.5, 3.5), life: rand(0.6, 1.1), size: rand(1.4, 2.4), col: chance(0.5) ? '#fff2b0' : '#90ffb0' }); }
    return this.t < this.dur;
  }
  draw(ctx) {
    const a = env(this.t, this.dur, 0.15, 0.4), [gx, gy] = P(this.x, this.y, this.z), sy = gy - 104 - 10 * ease(Math.min(1, this.t / 0.5)), R = 18 + 6 * Math.sin(this.t * 8);
    ctx.globalCompositeOperation = 'lighter';
    // god rays: wedges of light from the sun to the ground, swinging slowly
    for (let i = 0; i < 5; i++) {
      const q = (i - 2) * 0.17 + Math.sin(this.t * 1.3 + i) * 0.05, w = 7 + (i % 2) * 5, ex = gx + Math.tan(q) * (gy - sy);
      const g = ctx.createLinearGradient(gx, sy, gx, gy); g.addColorStop(0, `rgba(255,236,160,${0.3 * a * K.addK})`); g.addColorStop(0.6, `rgba(255,236,160,${0.08 * a * K.addK})`); g.addColorStop(1, 'rgba(255,236,160,0)');
      ctx.globalAlpha = 1; ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(gx - 3, sy); ctx.lineTo(gx + 3, sy); ctx.lineTo(ex + w * 2.5, gy + 6); ctx.lineTo(ex - w * 2.5, gy + 6); ctx.closePath(); ctx.fill();
    }
    for (let i = 0; i < 12; i++) K.streak(ctx, gx, sy, (60 + 30 * ((i * 5) % 3)) * a, 1.2, '#ffe080', 0.55 * a, i * TAU / 12 + this.t * 0.6);
    K.glow(ctx, gx, sy, R * 3.2, '#ffb040', 0.6 * a); K.glow(ctx, gx, sy, R * 1.8, '#ffe9a0', 0.9 * a);
    K.star(ctx, gx, sy, R * 2.6, '#ffffff', 0.8 * a, this.t * 0.5); K.hot(ctx, gx, sy, R * 0.7, '#ffffff', a);
    K.floorGlow(ctx, gx, gy, 90, '#ffe080', 0.35 * a);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }
}

// ---------------------------------------------------------------- the Death Knight's ice spikes
const SPIKE = (() => { let c = null; return () => c || (c = (() => {
  const w = 18, h = 52, cv = makeCanvas(w * 4, h * 4), x = cv.getContext('2d'); x.scale(4, 4);
  const g = x.createLinearGradient(0, 0, w, 0); g.addColorStop(0, '#ffffff'); g.addColorStop(0.45, '#bfefff'); g.addColorStop(0.55, '#6ac0f0'); g.addColorStop(1, '#2a5a9a');
  x.fillStyle = g; x.beginPath(); x.moveTo(w * 0.52, 0); x.lineTo(w * 0.95, h * 0.78); x.lineTo(w * 0.6, h); x.lineTo(w * 0.1, h * 0.92); x.lineTo(w * 0.05, h * 0.7); x.closePath(); x.fill();
  x.strokeStyle = 'rgba(255,255,255,0.9)'; x.lineWidth = 0.6; x.beginPath(); x.moveTo(w * 0.52, 0); x.lineTo(w * 0.48, h * 0.95); x.stroke();
  x.strokeStyle = 'rgba(20,60,120,0.6)'; x.beginPath(); x.moveTo(w * 0.52, 0); x.lineTo(w * 0.95, h * 0.78); x.lineTo(w * 0.6, h); x.lineTo(w * 0.1, h * 0.92); x.lineTo(w * 0.05, h * 0.7); x.closePath(); x.stroke();
  cv.w = w; cv.h = h; return cv; })()); })();
class Spikes {
  constructor(x, y, z, r) {
    Object.assign(this, { x, y, z, t: 0, dur: 1.1, broke: false });
    this.s = [];
    for (let i = 0; i < 11; i++) { const a = i / 11 * TAU + rand(-0.2, 0.2), d = i ? r * rand(0.35, 1) : 0; this.s.push({ x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, d: d / r * 0.12 + rand(0, 0.04), s: i ? rand(0.55, 0.95) : 1.4, lean: Math.cos(a) * 0.35 * (d / r), f: chance(0.5) }); }
    this.s.sort((p, q) => p.x + p.y - q.x - q.y);
  }
  update(dt) {
    this.t += dt;
    if (!this.broke && this.t > this.dur * 0.78) { this.broke = true; for (const p of this.s) shards(p.x, p.y, this.z + 0.6 * p.s, 3, ['#ffffff', '#bfefff', '#6ac0f0'], 0.9, { add: true, size: 0.8, long: 1.8 }); }
    return this.t < this.dur;
  }
  draw(ctx) {
    const end = this.t > this.dur * 0.78 ? 1 - (this.t - this.dur * 0.78) / (this.dur * 0.22) : 1;
    ctx.globalCompositeOperation = 'lighter'; const [cx, cy] = P(this.x, this.y, this.z); K.floorGlow(ctx, cx, cy, 70, '#6ad0ff', 0.5 * end);
    ctx.globalCompositeOperation = 'source-over';
    const sp = SPIKE();
    for (const p of this.s) {
      const k = clamp((this.t - p.d) / 0.1, 0, 1);
      if (k <= 0) continue;
      const [x, y] = P(p.x, p.y, this.z), h = sp.h * p.s * back(k) * end, w = sp.w * p.s;
      const T = ctx.getTransform(); ctx.translate(x, y + 2); ctx.rotate(p.lean); if (p.f) ctx.scale(-1, 1);
      ctx.globalAlpha = Math.min(1, end * 1.5); ctx.drawImage(sp, -w / 2, -h, w, h); ctx.setTransform(T);
    }
    ctx.globalCompositeOperation = 'lighter';
    for (const p of this.s) if (this.t - p.d < 0.2 && this.t > p.d) { const [x, y] = P(p.x, p.y, this.z, 20 * p.s); K.hot(ctx, x, y, 10 * p.s, '#e0f8ff', 1 - (this.t - p.d) / 0.2); }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }
}

// ---------------------------------------------------------------- a cast: the sim's 'skill' event
const COL = { dawnbreak: '#ffd860', volley: '#b8f080', meteor: '#ff6a20', supernova: '#7a6aff', legion: '#60e080', whirlwind: '#ffb070', dive: '#6ab0ff', thundertotem: '#ffe86a',
  obliterate: '#7ad8ff', murder: '#7ad040', crescendo: '#ff8ab0', jellywall: '#4ab8ff', eclipse: '#7af0d0', phalanx: '#fff0b0', wyrmfire: '#ff7a2a', cannonade: '#ff9a40', palms: '#ffd890', knives: '#ff4050', cuts: '#9a8aff' };
let B = null;   // the battle, for the apparitions that look round them (crowd)
export function skill(e, R) {
  const u = e.u, w = e.where || u, col = COL[e.id] || '#ffffff', b = R.b;
  B = b;
  // a rune circle under the caster as the skill leaves them, a second where it lands
  rune(u.x, u.y, u.z, 0.75, col, { dur: 1, spin: 2 });
  switch (e.id) {
    case 'dawnbreak': rune(w.x, w.y, w.z, 1.9, col, { dur: 1.6, spin: 0.8 }); K.add(new Sun(w.x, w.y, w.z)); break;
    case 'volley': { rune(w.x, w.y, w.z, 1.3, col, { dur: 2.1, spin: 0.6, delay: 0.05 }); const g = heldW(u, 'arrow'); crossFlare(g ? g.x : u.x, g ? g.y : u.y, g ? g.z : u.z, { color: '#e8ffd0', s: 0.9, lift: g ? 0 : 40 }); break; }   // the release, at the bow
    case 'meteor': rune(w.x, w.y, w.z, 1.7, col, { dur: 1.3, spin: 1.6 }); break;
    case 'supernova': rune(w.x, w.y, w.z, 2.3, col, { dur: 1.5, spin: -1.4, peak: 0.38, hold: 0.16 }); break;   // blue-violet and held down: violet in light over lava turns pink
    case 'dive': rune(w.x, w.y, w.z, 1.3, col, { dur: 0.9, spin: 2.4 }); break;
    case 'thundertotem': case 'jellywall': rune(w.x, w.y, w.z, e.id === 'jellywall' ? 1.2 : 2, col, { dur: 1.2 }); break;
    case 'obliterate': rune(w.x, w.y, w.z, 1.8, col, { dur: 1.3, spin: -1 }); K.add(new Spikes(w.x, w.y, w.z, 1.5)); break;
    case 'murder': {
      // the flock bursts out of her: each raven starts half a tile out along its flight, fades in from nothing, black with
      // a venom-green rim from its first frame (as the murder's ravens are), no flare or glow: she never turns a green blob
      rune(w.x, w.y, w.z, 2.4, '#4a8a20', { dur: 1.4, spin: 0.7 });
      for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; appear('raven', u.x + Math.cos(a) * 0.5, u.y + Math.sin(a) * 0.5, u.z, { h: 24, dur: 0.7, state: 'fly', lift: 40, vx: Math.cos(a) * 3.5, vy: Math.sin(a) * 3.5, flip: Math.cos(a) - Math.sin(a) < 0, col: '#7ad040', solid: true, body: 1, rimW: 1.2, rimA: 0.5, flare: 0, fadeIn: 0.1 }); }
      break;
    }
    case 'crescendo': { const r = Math.min(2.2, w.r || 3); rune(w.x, w.y, w.z, r, col, { dur: 1.6, spin: 0.9, inner: false }); rune(w.x, w.y, w.z, r * 0.55, '#ffe080', { dur: 1.4, spin: -1.5, delay: 0.1, inner: false }); break; }
    case 'eclipse': rune(w.x, w.y, w.z, 2, col, { dur: 1.3 }); break;
    case 'palms': rune(w.x, w.y, w.z, 1.6, col, { dur: 2.6, spin: 0.5 }); break;
    case 'knives': rune(w.x, w.y, w.z, 1.2, col, { dur: 0.9, spin: 3 }); break;
    case 'cuts': rune(w.x, w.y, w.z, 0.9, col, { dur: 1.2, spin: 3 }); break;
    case 'legion': for (const s of b.summons) if (s.u === u && !s._rune) { s._rune = true; rune(s.x, s.y, s.z, 0.65, col, { dur: 1.1, spin: 2 }); } break;
    case 'phalanx': {
      // four phantom knights charge out of the Lancer's lance toward the foe: white-gold spirits with afterimages, bursting
      // into gold motes as they strike
      rune(w.x, w.y, w.z, 1.7, col, { dur: 1.2 });
      const dx = w.x - u.x, dy = w.y - u.y, l = Math.hypot(dx, dy) || 1, nx = dx / l, ny = dy / l, flip = (dx - dy) < 0;
      ['kn_lance', 'kn_squire', 'kn_flame', 'kn_frost'].forEach((id, i) => {   // a wedge: the middle two lead, 0.6 tiles apart
        const side = (i - 1.5) * 0.6, fwd = 0.12 - Math.abs(i - 1.5) * 0.16;
        appear(id, u.x - ny * side + nx * (fwd - 0.3), u.y + nx * side + ny * (fwd - 0.3), u.z, { h: 64, dur: 0.8, delay: [0.08, 0, 0.04, 0.12][i], vx: nx * l * 1.25, vy: ny * l * 1.25, flip, col: '#ffd870', rim: '#c8a040', ghost: 1, aura: 0.15, body: 0.65, glaze: 0.08, lean: 0.17, stride: true, state: 'idle', stand: true, trail: true, pop: true, burst: '#ffe8a0', crowd: true });
      });
      break;
    }
    case 'wyrmfire': {
      // Cinder, the elder wyrm, rises behind the Dragon Knight and breathes a sheet of fire across the cone
      rune(u.x, u.y, u.z, 1.4, col, { dur: 1.5, spin: 1.4 });
      // it stands behind him (drawn before him), its jaws just over his shoulder, the paint at 0.88 and its light faint;
      // its eye glints and its jaws glow as it draws breath
      const ax = Math.cos(w.ang), ay = Math.sin(w.ang), fx = (ax - ay) < 0 ? -1 : 1, sx = fx * 0.36;
      let br = null;
      const wy = appear('elderwyrm', u.x - 0.55 - sx, u.y - 0.55 + sx, u.z, { h: 110, dur: 1.25, fade: 0.45, fadeAll: true, rear: [0.08, 0.16], lift: 6, state: 'idle', u: 0, atk: 'idle', flip: fx < 0, col: '#ff7a2a', enter: true, pop: true, body: 0.88, glaze: 0.08, aura: 0.35, stand: true,
        after(ctx, x, y, h, al) {
          this.mouth = [x + fx * 0.38 * h, y - 0.69 * h];
          const g = clamp(1 - Math.abs(this.t - 0.22) / 0.2, 0, 1);
          if (g > 0) { K.star(ctx, x + fx * 0.27 * h, y - 0.725 * h, 9, '#ffe9a0', 0.9 * g * al, 0.3); K.hot(ctx, x + fx * 0.27 * h, y - 0.725 * h, 2.5, '#ffffff', g * al); K.glow(ctx, this.mouth[0], this.mouth[1], 16, '#ff8a30', 0.7 * g * al); }
          br?.root(ctx);   // the jaws' glow and the stream's first quarter, behind the knight
          ctx.globalCompositeOperation = 'lighter';
        } });
      br = K.add(new Breath(wy, u, w.ang, 3.4));
      break;
    }
    case 'cannonade': {
      // a cannon hauled up beside the Gunner, on the foe's side and a step nearer the camera, clear of him (shotart.js
      // gunSpot), kicking back and flashing at the muzzle for each ball, the balls lobbed from its muzzle
      const n = b.shots.filter((s) => s.kind === 'cannon' && s.u === u).length || 5, H = 60, { x: cx, y: cy, side, muzzle: mz } = gunSpot(u, w, H);
      u._gun = { ...mz, side, until: performance.now() + (n * 0.22 + 1) * 1000 };
      appear('turret', cx, cy, u.z, { h: H, stand: true, dur: n * 0.22 + 0.75, flip: side < 0, col: '#ff9a40', pop: true, kick: 3, solid: true, body: 1, rim: '#ffb060', rimW: 1, rimA: 0.35, flare: 0, beats: Array.from({ length: n }, (_, i) => 0.02 + i * 0.22),
        onBeat: (a) => { puffs(u._gun.x, u._gun.y, u._gun.z - 0.4, 2, '#4a3a30', 7, { alpha: 0.3, up: 0.8 }); sparks(u._gun.x, u._gun.y, u._gun.z, 4, '#ffc060', 0.8, 0.4); K.shake(2); },
        after(ctx, x, y, h, al) { if (this.hitT < 0.09 && this.bi) muzzle(ctx, x + side * 0.6 * h, y - 0.7 * h, side, 1 - this.hitT / 0.09, al); } });
      break;
    }
  }
}
/** a cannon's muzzle flash: a cone of fire out of the barrel, a white-hot core */
function muzzle(ctx, x, y, side, k, a) {
  const T = ctx.getTransform(); ctx.translate(x, y); ctx.scale(side, 1); ctx.rotate(-0.28);
  const L = 26 * (0.7 + 0.3 * k), g = ctx.createRadialGradient(0, 0, 0, 0, 0, L);
  g.addColorStop(0, `rgba(255,250,220,${a * K.addK})`); g.addColorStop(0.35, `rgba(255,190,80,${0.9 * a * K.addK})`); g.addColorStop(1, 'rgba(255,90,20,0)');
  ctx.globalAlpha = k; ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, -3); ctx.quadraticCurveTo(L * 0.5, -6, L, 0); ctx.quadraticCurveTo(L * 0.5, 6, 0, 3); ctx.closePath(); ctx.fill();
  ctx.setTransform(T); K.glow(ctx, x, y, 18, '#ff9a40', 0.8 * k * a); K.hot(ctx, x, y, 5, '#ffffff', k * a);
}

// ---------------------------------------------------------------- the zones
export const ZONES = new Set(['totem', 'jelly', 'whirl', 'eclipse', 'crows', 'palms']);
// a palm print of light, flat on the floor (the Monk's flurry)
const PALM = (() => { let c = null; return () => c || (c = (() => {
  const cv = makeCanvas(96, 96), x = cv.getContext('2d'); x.translate(48, 52); x.scale(2, 2);
  x.shadowColor = '#ffb040'; x.shadowBlur = 8; x.fillStyle = '#ffe6b0';
  x.beginPath(); x.ellipse(0, 4, 9, 10, 0, 0, TAU); x.fill();
  for (const [fx, fy, l, a] of [[-6.5, -6, 7, -0.25], [-2.2, -8, 9, -0.08], [2.2, -8, 9.5, 0.06], [6.4, -6, 8, 0.22]]) { x.save(); x.translate(fx, fy); x.rotate(a); x.beginPath(); x.ellipse(0, -l / 2, 2.1, l / 2 + 1.5, 0, 0, TAU); x.fill(); x.restore(); }
  x.save(); x.translate(-9, 4); x.rotate(-0.9); x.beginPath(); x.ellipse(0, -4, 2.4, 6, 0, 0, TAU); x.fill(); x.restore();
  x.shadowBlur = 0; x.globalCompositeOperation = 'destination-out'; x.strokeStyle = 'rgba(0,0,0,0.35)'; x.lineWidth = 0.8;
  x.beginPath(); x.moveTo(-7, 1); x.quadraticCurveTo(0, -2, 7, 2); x.moveTo(-6, 6); x.quadraticCurveTo(0, 3, 6, 7); x.stroke();
  return cv; })()); })();
/** an elliptical arc as a ribbon thinning from its head (a1) to its tail (a0), on the iso floor at lift px */
function arcRibbon(ctx, x, y, rx, ry, a0, a1, w, col, alpha) {
  const n = 16, pts = [];
  for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; pts.push(x + Math.cos(a) * rx, y + Math.sin(a) * ry); }
  ribbon(ctx, pts, w, col, alpha, { taper: 1.1, mid: 0.6, midA: 0.5 });
}
/**
 * The Monk's flurry: golden palm prints flaring on the floor round him, a tapering shaft of light off each, a gold ring.
 * Drawn before the bodies (from drawSky), so the foes queued in it stand over the light instead of glazing cream in it.
 */
function palmsFloor(ctx, z, t) {
  z._T ??= z.t;
  const age = z._T - z.t, fade = Math.min(1, z.t * 2, age * 4), [x, y] = P(z.x, z.y, z.z), R = z.r * K.R2PX;
  const run = z._lp !== z.t; z._lp = z.t;   // the battle's clock moved since the last frame (nothing is spawned while paused)
  ctx.globalCompositeOperation = 'lighter';
  K.floorGlow(ctx, x, y, R, '#ffc860', 0.16 * fade);
  runeAt(ctx, x, y, R, '#ffd890', 0, 0.18 * fade, t * 0.4);
  z._p ??= []; z._pt ??= t; if (t - z._pt > 0.4) z._pt = t - 0.4;
  if (!run) z._pt = t;
  while (z._pt < t) { z._pt += K.low ? 0.13 : 0.08; const a = rand(TAU), d = Math.sqrt(Math.random()) * z.r * 0.9; z._p.push({ x: z.x + Math.cos(a) * d, y: z.y + Math.sin(a) * d, t0: z._pt, rot: rand(-0.5, 0.5) }); }
  for (let i = z._p.length - 1; i >= 0; i--) {
    const p = z._p[i], k = (t - p.t0) / 0.42;
    if (k >= 1) { z._p.splice(i, 1); continue; }
    if (k < 0) continue;
    const [px, py] = P(p.x, p.y, z.z), f = (1 - k) * fade, s = 0.75 + 0.45 * ease(Math.min(1, k * 3)), hh = 34 + 18 * ease(Math.min(1, k * 2));
    const g = ctx.createLinearGradient(px, py - hh, px, py); g.addColorStop(0, 'rgba(255,216,144,0)'); g.addColorStop(0.7, `rgba(255,216,144,${0.3 * f * K.addK})`); g.addColorStop(1, `rgba(255,226,170,${0.5 * f * K.addK})`);
    ctx.globalAlpha = 1; ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(px - 8 * s, py); ctx.quadraticCurveTo(px - 3, py - hh * 0.5, px, py - hh); ctx.quadraticCurveTo(px + 3, py - hh * 0.5, px + 8 * s, py); ctx.closePath(); ctx.fill();
    const T = ctx.getTransform(); ctx.translate(px, py); ctx.scale(1, K.ISO); ctx.rotate(p.rot); ctx.globalAlpha = Math.min(1, f * 1.4 * K.addK); ctx.drawImage(PALM(), -13 * s, -13 * s, 26 * s, 26 * s); ctx.setTransform(T);
    if (k < 0.15) K.hot(ctx, px, py - 2, 6, '#ffe0a0', (1 - k / 0.15) * fade);
  }
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
}
/**
 * What hangs in the sky, drawn before the bodies so the heroes in front of it hide it: the Moonblade's dark moon over his
 * head, a deep teal disc lit at its limb, a crescent of white on one side, a corona of long streaks, the diamond-ring flare
 * as it forms.
 */
export function drawSky(ctx, b, t) {
  for (const z of b.zones) {
    if (z.kind === 'palms') { palmsFloor(ctx, z, t); continue; }
    if (z.kind !== 'eclipse') continue;
    z._T ??= z.t;
    const age = z._T - z.t, F = Math.min(1, z.t * 2, age * 4) * 0.85, [x, y] = P(z.x, z.y, z.z);
    const mx = x, my = y - 106, r = 12, form = Math.max(0, 1 - age / 0.3);
    ctx.globalCompositeOperation = 'lighter';
    K.glow(ctx, mx, my, 62, '#1a8a70', 0.45 * F); K.glow(ctx, mx, my, 30, '#7af0d0', 0.55 * F);
    for (let i = 0; i < 12; i++) K.streak(ctx, mx, my, 2 * (40 + 30 * ((i * 7) % 3) / 2), 2, i % 2 ? '#7af0d0' : '#e0fff8', 0.8 * F, i * TAU / 12 + t * 0.25);   // the corona
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = F;
    const dg = ctx.createRadialGradient(mx - 3, my - 3, 1, mx, my, r); dg.addColorStop(0, '#0c2a28'); dg.addColorStop(0.8, '#03100f'); dg.addColorStop(1, '#1a6a5a');
    ctx.fillStyle = dg; ctx.beginPath(); ctx.arc(mx, my, r, 0, TAU); ctx.fill();
    ctx.globalCompositeOperation = 'lighter';
    K.glow(ctx, mx + 2, my - 2, r * 0.95, '#1a8a70', 0.4 * F);   // a faint teal light inside, as if through the moon's edge
    ctx.strokeStyle = '#bff8ea'; ctx.lineWidth = 1.6; ctx.globalAlpha = 0.7 * F * K.addK; ctx.beginPath(); ctx.arc(mx, my, r, 0, TAU); ctx.stroke();
    // the lit limb: a crescent, thick on the sun's side and tapering away round the disc
    ctx.globalAlpha = F; ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(mx, my, r + 1.8, -2.7, 0.55); ctx.arc(mx - 3.2, my + 3.2, r - 0.4, 0.75, -2.9, true); ctx.closePath(); ctx.fill();
    K.glow(ctx, mx + 6, my - 6, r * 1.4, '#e0fff8', 0.55 * F);
    K.star(ctx, mx + 9, my - 8, 16 + 14 * form, '#ffffff', (0.5 + 0.5 * form) * F, t * 0.3); K.hot(ctx, mx + 9, my - 8, 3 + 3 * form, '#ffffff', F);   // the diamond ring
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  }
}
export function drawZone(ctx, z, t, b) {
  z._T ??= z.t;
  const age = z._T - z.t, fade = Math.min(1, z.t * 2, age * 4), [x, y] = P(z.x, z.y, z.z), R = z.r * K.R2PX;
  const run = z._lt !== z.t; z._lt = z.t;   // the battle's clock moved since the last frame (nothing is spawned while paused)
  const op = ctx.globalCompositeOperation;
  switch (z.kind) {
    case 'totem': {
      // VELSCOUR's storm totem rises out of the ground under a thundercloud; the cloud's bolts fork down onto foes
      const rise = clamp(age / 0.4, 0, 1), cy = y - 96;
      ctx.globalCompositeOperation = 'lighter';
      runeAt(ctx, x, y, R, '#ffe86a', 0, 0.28 * fade, t * 0.3);
      K.floorGlow(ctx, x, y, R * 0.8, '#9ad8ff', (0.2 + 0.1 * Math.sin(t * 17)) * fade);
      ctx.globalCompositeOperation = 'source-over';
      const zap = z._zapT !== undefined && t - z._zapT < 0.1;
      if (!drawSummon(ctx, 'totem_thunder', x, y + 2, 62, { state: rise < 1 ? 'summoned' : zap ? 'attack' : 'idle', u: rise < 1 ? rise : undefined, alpha: fade })) {
        ctx.globalAlpha = fade; ctx.fillStyle = '#5a3a1e'; ctx.fillRect(x - 5, y - 46, 10, 46); ctx.fillStyle = '#5ac8a0'; ctx.fillRect(x - 8, y - 50, 16, 10);
      }
      // the cloud: one flat-bottomed mass, a dozen lumps of mixed size over a wide flat base, dark violet under, slate
      // over, the lumps turning slowly; each bolt lights one lump from inside
      z._cl ??= Array.from({ length: 12 }, (_, i) => { const u = (i + 0.5) / 12 * 2 - 1, edge = Math.abs(u); return { dx: u * 36 + rand(-3, 3), dy: -(1 - edge * edge) * 10 - rand(0, 4), s: 8 + (1 - edge) * 11 + rand(0, 3), v: i & 3, ph: rand(TAU) }; }).sort((p, q) => q.dy - p.dy);
      // a cloud over a hero (a totem set just in front of a post floats it across his legs and dais) thins to 0.4 in 0.2 s
      // while it covers him, so he stays readable under it; the bolts keep their strength
      let over = false;
      for (const u of b.units) { const hx = isoX(u.x, u.y), hy = isoY(u.x, u.y, u.z); if (hx + 24 > x - 50 && hx - 24 < x + 50 && hy + 14 > cy - 26 && hy - 86 < cy + 10) { over = true; break; } }
      const ct = over ? 0.4 : 1, cdt = clamp(t - (z._ct ?? t), 0, 0.1); z._ct = t;
      z._ca = z._ca === undefined ? ct : z._ca + clamp(ct - z._ca, -cdt / 0.2 * 0.6, cdt / 0.2 * 0.6);
      const cf = fade * z._ca;   // the cloud's alpha
      ctx.globalAlpha = 0.9 * cf; ctx.drawImage(K.puffSprite('#1e1630', 0), x - 46, cy - 6, 92, 16);   // the flat base
      // (the dark underside reaches ~60% of the way up, so a zoomed-out phone still reads a storm cloud, not a grey one)
      const at = (L) => [x + L.dx + Math.sin(t * 0.7 + L.ph) * 2, cy + L.dy + Math.cos(t * 0.9 + L.ph) * 1.2];
      for (const L of z._cl) { const [px, py] = at(L); ctx.globalAlpha = 0.92 * cf; ctx.drawImage(K.puffSprite('#221a34', L.v), px - L.s, py - L.s * 0.6, L.s * 2, L.s * 1.3); }
      for (const L of z._cl) { const [px, py] = at(L); ctx.globalAlpha = 0.7 * cf; ctx.drawImage(K.puffSprite('#3a3050', (L.v + 2) & 3), px - L.s * 0.88, py - L.s * 0.85, L.s * 1.76, L.s * 0.9); }
      for (const L of z._cl) { const [px, py] = at(L); ctx.globalAlpha = 0.78 * cf; ctx.drawImage(K.puffSprite('#5a5870', (L.v + 1) & 3), px - L.s * 0.78, py - L.s * 1.02, L.s * 1.56, L.s * 0.7); }
      ctx.globalCompositeOperation = 'lighter';
      K.glow(ctx, x + Math.sin(t * 3) * 22, cy - 4, 20, '#8ab0ff', (0.08 + 0.16 * Math.max(0, Math.sin(t * 11))) * cf);
      const zk = z._zapT !== undefined ? 1 - (t - z._zapT) / 0.16 : 0;
      if (zk > 0) { const L = z._cl[z._zi | 0] || z._cl[0]; K.glow(ctx, x + L.dx, cy + L.dy - L.s * 0.3, L.s * 2.2, '#c8e0ff', 0.6 * zk * fade); K.hot(ctx, x + L.dx, cy + L.dy - L.s * 0.3, L.s * 0.5, '#ffffff', 0.5 * zk * fade); }
      ctx.globalCompositeOperation = 'source-over';
      if (run && !(t < z.nextZap) && rise >= 1) {
        z.nextZap = t + rand(0.14, 0.28);
        const foes = b.monsters.filter((m) => (m.x - z.x) ** 2 + (m.y - z.y) ** 2 < z.r * z.r);
        if (foes.length) { const m = foes[Math.floor(rand(foes.length))]; z._zapT = t; z._zi = randi(0, 11); forkStrike(z.x, z.y, z.z, m.x, m.y, m.z, { color: '#a8d0ff', w: 3, dur: 0.2, branches: 2, lift0: 96, lift1: 16, alpha: 0.8 }); }
      }
      break;
    }
    case 'jelly': {
      // a quivering dome of slime: a dark rim, a bright fresnel edge, the light caught in its top, bubbles rising
      const wob = Math.sin(t * 6), rx = 36 * (1 + wob * 0.04), ry = 30 * (1 - wob * 0.05), cy = y - 4;
      ctx.globalCompositeOperation = 'lighter'; K.floorGlow(ctx, x, y, 52, '#4ab8ff', 0.4 * fade);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = fade;
      const g = ctx.createRadialGradient(x - 8, cy - ry * 0.75, 2, x, cy - ry * 0.35, rx * 1.1); g.addColorStop(0, 'rgba(220,250,255,0.55)'); g.addColorStop(0.5, 'rgba(70,170,255,0.32)'); g.addColorStop(0.85, 'rgba(40,120,230,0.5)'); g.addColorStop(1, 'rgba(160,230,255,0.85)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, cy, rx, ry * 0.42, 0, 0, Math.PI); ctx.ellipse(x, cy, rx, ry, 0, Math.PI, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(200,245,255,0.8)'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.ellipse(x, cy, rx, ry, 0, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.beginPath(); ctx.ellipse(x - rx * 0.38, cy - ry * 0.62, 8, 3.5, -0.5, 0, TAU); ctx.fill();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 5; i++) { const k = (t * 0.6 + i / 5) % 1, bx = x + Math.sin(i * 2.4) * rx * 0.55, by = cy - k * ry * 0.85; K.ring(ctx, bx, by, 2 + i % 2, '#c8f0ff', (1 - k) * 0.8 * fade, 1); }
      break;
    }
    case 'whirl': {
      // a hurricane round the Barbarian: a skirt of dust turning at his feet, four bands of wind and steel climbing round
      // him, the axe's edge glinting at the head of the fastest
      ctx.globalCompositeOperation = 'source-over';
      for (let i = 0; i < 7; i++) {
        const a = -t * 9 + i * TAU / 7, px = x + Math.cos(a) * R * 0.62, py = y + Math.sin(a) * R * 0.62 * K.ISO - 4, s = 13 + (i % 3) * 3;
        ctx.globalAlpha = 0.32 * fade; ctx.drawImage(K.puffSprite('#8a7458', i), px - s, py - s * 0.6, s * 2, s * 1.2);
      }
      ctx.globalCompositeOperation = 'lighter';
      K.floorGlow(ctx, x, y, R * 0.9, '#ff9a50', 0.22 * fade);
      for (let i = 0; i < 4; i++) {
        const a = t * (15 - i * 1.5) + i * 1.6, rr = R * (0.5 + i * 0.1), lift = 6 + i * 12;
        if (i % 2) for (let j = 0; j < 3; j++) arcRibbon(ctx, x, y - lift - (j - 1) * 3, rr * (1 + (j - 1) * 0.05), rr * K.ISO * (1 + (j - 1) * 0.05), a - 2.1 + j * 0.25, a - j * 0.12, 1.8 - j * 0.3, j === 1 ? '#ffffff' : '#ffe0c0', (0.75 - i * 0.1) * fade);   // the white bands: 3 thin strands of wind
        else arcRibbon(ctx, x, y - lift, rr, rr * K.ISO, a - 2.4, a, 7 - i, '#ffb070', (0.85 - i * 0.1) * fade);
        if (i === 1) { const hx = x + Math.cos(a) * rr, hy = y - lift + Math.sin(a) * rr * K.ISO; K.star(ctx, hx, hy, 12, '#ffffff', 0.9 * fade, t * 9); K.hot(ctx, hx, hy, 3, '#ffffff', fade); }
      }
      ctx.globalCompositeOperation = 'source-over';
      if (run && Math.random() < 0.3) puffs(z.u.x + rand(-0.8, 0.8), z.u.y + rand(-0.8, 0.8), z.z, 1, '#8a7a64', 6, { alpha: 0.35, spread: 1.2 });
      break;
    }
    case 'eclipse': {
      // the great moon-blade circling him on a teal wake (its dark moon is in the sky: drawSky)
      const [rx, ry] = P(z.x + Math.cos(z.ang) * z.r, z.y + Math.sin(z.ang) * z.r, z.z + 1);
      ctx.globalCompositeOperation = 'lighter';
      z._tr ??= [];
      z._tr.push(rx, ry); if (z._tr.length > 20) z._tr.splice(0, 2);
      ribbon(ctx, z._tr, 9, '#1a8a70', 0.45 * fade, { taper: 1.1 }); ribbon(ctx, z._tr, 3.6, '#7af0d0', 0.8 * fade, { taper: 1.4 });
      K.glow(ctx, rx, ry, 30, '#3ac8a0', 0.5 * fade);
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = fade; put(ctx, RANG(), rx, ry, t * 18, 1.6, 0.6);
      break;
    }
    case 'palms': break;   // drawn under the bodies (drawSky: palmsFloor)
    case 'crows': {
      // the murder: ravens wheeling over the foes at different heights and speeds, a poison haze under them
      ctx.globalCompositeOperation = 'lighter'; K.floorGlow(ctx, x, y, R, '#4a8a20', 0.22 * fade); ctx.globalCompositeOperation = 'source-over';
      for (let i = 0; i < 9; i++) {
        const sp = 1.6 + (i % 3) * 0.5, a = t * sp + i * 0.7, r = z.r * (0.35 + 0.6 * ((i * 37) % 10) / 10);
        const [cx, cy] = P(z.x + Math.cos(a) * r, z.y + Math.sin(a) * r, z.z + 1.8 + Math.sin(t * 3 + i) * 0.6);
        drawCrow(ctx, cx, cy, a + Math.PI / 2, t + i * 0.37, 22 + (i % 3) * 3, fade);
      }
      if (run && Math.random() < 0.25) puffs(z.x + rand(-z.r, z.r) * 0.6, z.y + rand(-z.r, z.r) * 0.6, z.z, 1, '#5a8a30', 8, { alpha: 0.25, add: true, spread: 0.5 });
      break;
    }
  }
  ctx.globalCompositeOperation = op; ctx.globalAlpha = 1;
}
