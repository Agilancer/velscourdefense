// The skills' set pieces, laid over battle/spellfx.js's blasts: a rune circle burning into the ground where each one is
// cast (painted once per colour: a double ring of glyphs round a hexagram, laid flat on the iso floor and turning),
// VELSCOUR's summoned allies called up as apparitions (Cinder the elder wyrm over the Dragon Knight, a cannon beside the
// Gunner, phantom knights charging out of the Lancer's lance, the storm totem), a sun with god rays over the Paladin,
// ice spikes erupting under the Death Knight's foe. And the skills that stay on the field (zones) drawn whole: the
// totem under its thundercloud, the jelly dome, the whirlwind's ribbons, the eclipse blade, the raven murder.
// skill(e, R) runs on the sim's 'skill' event; drawZone(ctx, z, t, b) for each zone, under the camera transform.
import { TAU, rand, chance, clamp, makeCanvas, RNG } from '../core/util.js';
import { isoX, isoY, HZ } from '../art/terrain.js';
import { drawSummon } from '../art/summons.js';
import { K, sparks, puffs, shards, crossFlare, forkStrike, mixHex } from './spellfx.js';
import { drawCrow, RANG, put, ribbon } from './shotart.js';

const P = (x, y, z = 0, lift = 0) => [isoX(x, y), isoY(x, y, z) - lift];
const ease = (k) => 1 - (1 - k) ** 3, back = (k) => 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2;
const env = (t, dur, a = 0.12, b = 0.3) => Math.min(1, t / a, (dur - t) / (dur * b));

// ---------------------------------------------------------------- the rune circle
const runes = new Map();
function runeTex(col) {
  let c = runes.get(col);
  if (c) return c;
  c = makeCanvas(256, 256);
  const x = c.getContext('2d'), rng = new RNG('runes'), lit = mixHex(col, '#ffffff', 0.55);
  x.translate(128, 128); x.lineCap = 'round'; x.lineJoin = 'round';
  x.shadowColor = col; x.shadowBlur = 6;
  const ring = (r, w, s = lit) => { x.strokeStyle = s; x.lineWidth = w; x.beginPath(); x.arc(0, 0, r, 0, TAU); x.stroke(); };
  ring(121, 3.2); ring(113, 1.2, col); ring(86, 1.6); ring(46, 1.4, col); ring(40, 0.8);
  // glyphs between the outer rings: each a few strokes in a little box, standing on the circle
  x.strokeStyle = lit; x.lineWidth = 1.4;
  for (let i = 0; i < 28; i++) {
    x.save(); x.rotate(i / 28 * TAU); x.translate(0, -99.5);
    x.beginPath();
    for (let s = 0; s < 3; s++) { const ax = rng.range(-4, 4), ay = rng.range(-6, 6); x.moveTo(ax, ay); rng.next() < 0.5 ? x.lineTo(rng.range(-4, 4), rng.range(-6, 6)) : x.arc(ax, ay, rng.range(1.5, 3), 0, rng.range(2, 6)); }
    x.stroke(); x.restore();
  }
  // a hexagram in the middle ring, ticks round the inner one
  x.strokeStyle = lit; x.lineWidth = 1.5;
  for (const o of [0, Math.PI]) { x.beginPath(); for (let i = 0; i <= 3; i++) { const a = o + i * TAU / 3 - Math.PI / 2; x.lineTo(Math.cos(a) * 86, Math.sin(a) * 86); } x.stroke(); }
  x.lineWidth = 1;
  for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; x.beginPath(); x.moveTo(Math.cos(a) * 46, Math.sin(a) * 46); x.lineTo(Math.cos(a) * (i % 2 ? 52 : 58), Math.sin(a) * (i % 2 ? 52 : 58)); x.stroke(); }
  x.fillStyle = lit; for (let i = 0; i < 6; i++) { const a = i / 6 * TAU - Math.PI / 2; x.beginPath(); x.arc(Math.cos(a) * 86, Math.sin(a) * 86, 3, 0, TAU); x.fill(); }
  runes.set(col, c);
  return c;
}
/** the rune texture flat on the floor at screen (x, y), radius R px, turned a */
function runeAt(ctx, x, y, R, col, a, alpha, rot = 0) {
  if (alpha <= 0.01 || R < 1) return;
  const T = ctx.getTransform(); ctx.translate(x, y); ctx.scale(1, K.ISO); ctx.rotate(rot);
  ctx.globalAlpha = Math.min(1, alpha * K.addK); ctx.drawImage(runeTex(col), -R, -R, R * 2, R * 2);
  ctx.setTransform(T);
}
class Rune {
  constructor(x, y, z, r, col, o = {}) { Object.assign(this, { x, y, z, r, col, t: -(o.delay || 0), dur: o.dur || 1.3, spin: o.spin ?? 1.2, rot: rand(TAU) }); }
  update(dt) { this.t += dt; return this.t < this.dur; }
  draw(ctx) {
    if (this.t < 0) return;
    const k = this.t / this.dur, [x, y] = P(this.x, this.y, this.z), R = this.r * K.R2PX * (0.35 + 0.65 * back(Math.min(1, this.t / 0.22)));
    const a = Math.min(1, this.t / 0.08) * (k > 0.65 ? (1 - k) / 0.35 : 1), flare = Math.max(0, 1 - this.t / 0.25);
    ctx.globalCompositeOperation = 'lighter';
    K.floorGlow(ctx, x, y, R * 1.1, this.col, 0.35 * a + 0.4 * flare);
    runeAt(ctx, x, y, R, this.col, 0, a * 0.95, this.rot + this.t * this.spin);
    runeAt(ctx, x, y, R * 0.55, this.col, 0, a * 0.7, -this.rot - this.t * this.spin * 1.8);
    if (flare > 0) runeAt(ctx, x, y, R * (1 + 0.3 * (1 - flare)), '#ffffff', 0, flare * 0.6, this.rot);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }
}
export const rune = (x, y, z, r, col, o) => K.add(new Rune(x, y, z, r, col, o), 'ground');

// ---------------------------------------------------------------- apparitions: VELSCOUR's summons called up for a moment
class Apparition {
  // o: h px, dur, state, flip, col (its aura), lift px, vx vy (tiles/s), beats [s] (an 'attack' frame and onBeat), ghost
  constructor(id, x, y, z, o) { Object.assign(this, { id, x, y, z, t: -(o.delay || 0), h: 60, dur: 1.2, state: 'idle', lift: 0, vx: 0, vy: 0, col: '#ffffff', ghost: 0, beats: [], bi: 0, hitT: 9 }, o); }
  update(dt) {
    this.t += dt;
    if (this.t >= 0) { this.x += this.vx * dt; this.y += this.vy * dt; }
    if (this.bi < this.beats.length && this.t >= this.beats[this.bi]) { this.bi++; this.hitT = 0; this.onBeat?.(this); }
    this.hitT += dt;
    return this.t < this.dur;
  }
  draw(ctx) {
    if (this.t < 0) return;
    const a = env(this.t, this.dur, 0.14, 0.28), [x, y] = P(this.x, this.y, this.z, this.lift + Math.sin(this.t * 3) * (this.lift ? 3 : 0));
    const st = this.hitT < 0.12 ? 'attack' : this.t < 0.3 && this.rise ? 'summoned' : this.state, u = st === 'summoned' ? this.t / 0.3 : undefined;
    ctx.globalCompositeOperation = 'lighter';
    K.glow(ctx, x, y - this.h * 0.5, this.h * 0.85, this.col, 0.35 * a);
    if (!this.lift) K.floorGlow(ctx, x, y, this.h * 0.5, this.col, 0.4 * a);
    ctx.globalCompositeOperation = 'source-over';
    const o = { state: st, u, t: this.t, fps: 8, flip: this.flip, alpha: a * (1 - this.ghost * 0.45) };
    if (!drawSummon(ctx, this.id, x, y, this.h, o)) return;
    // a second pass in light: a ghost's whole body, else a white flare as it appears
    const g = this.ghost ? 0.45 * a : Math.max(0, 1 - this.t / 0.2) * 0.8;
    if (g > 0.02) { ctx.globalCompositeOperation = 'lighter'; drawSummon(ctx, this.id, x, y, this.h, { ...o, alpha: g }); ctx.globalCompositeOperation = 'source-over'; }
  }
}
// one that stands on the ground (the cannon, the knights) is drawn among the bodies, in depth order (battle/render.js)
const stand = [];
const appear = (id, x, y, z, o) => { const a = new Apparition(id, x, y, z, o); if (o.stand) { if (stand.length > 24) stand.shift(); stand.push(a); } else K.add(a); return a; };
export const standing = () => stand;
export function updateSkills(dt) { for (let i = stand.length - 1; i >= 0; i--) if (!stand[i].update(dt)) stand.splice(i, 1); }
export function clearSkills() { stand.length = 0; }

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
      const g = ctx.createLinearGradient(gx, sy, gx, gy); g.addColorStop(0, `rgba(255,236,160,${0.4 * a * K.addK})`); g.addColorStop(1, 'rgba(255,236,160,0)');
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
const COL = { dawnbreak: '#ffd860', volley: '#b8f080', meteor: '#ff6a20', supernova: '#b070ff', legion: '#60e080', whirlwind: '#ffb070', dive: '#6ab0ff', thundertotem: '#ffe86a',
  obliterate: '#7ad8ff', murder: '#7ad040', crescendo: '#ff8ab0', jellywall: '#4ab8ff', eclipse: '#7af0d0', phalanx: '#fff0b0', wyrmfire: '#ff7a2a', cannonade: '#ff9a40', palms: '#ffd890', knives: '#ff4050', cuts: '#9a8aff' };
export function skill(e, R) {
  const u = e.u, w = e.where || u, col = COL[e.id] || '#ffffff', b = R.b;
  // a rune circle under the caster as the skill leaves them, a second where it lands
  rune(u.x, u.y, u.z, 0.75, col, { dur: 1, spin: 2 });
  switch (e.id) {
    case 'dawnbreak': rune(w.x, w.y, w.z, 1.9, col, { dur: 1.6, spin: 0.8 }); K.add(new Sun(w.x, w.y, w.z)); break;
    case 'volley': rune(w.x, w.y, w.z, 1.3, col, { dur: 2.1, spin: 0.6, delay: 0.05 }); crossFlare(u.x, u.y, u.z, { color: '#e8ffd0', s: 0.9, lift: 40 }); break;
    case 'meteor': rune(w.x, w.y, w.z, 1.7, col, { dur: 1.3, spin: 1.6 }); break;
    case 'supernova': rune(w.x, w.y, w.z, 2.3, col, { dur: 1.5, spin: -1.4 }); break;
    case 'dive': rune(w.x, w.y, w.z, 1.3, col, { dur: 0.9, spin: 2.4 }); break;
    case 'thundertotem': case 'jellywall': rune(w.x, w.y, w.z, e.id === 'jellywall' ? 1.2 : 2, col, { dur: 1.2 }); break;
    case 'obliterate': rune(w.x, w.y, w.z, 1.8, col, { dur: 1.3, spin: -1 }); K.add(new Spikes(w.x, w.y, w.z, 1.5)); break;
    case 'murder': rune(w.x, w.y, w.z, 2.6, '#4a8a20', { dur: 1.4, spin: 0.7 }); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; appear('raven', u.x, u.y, u.z, { h: 22, dur: 0.7, state: 'fly', lift: 40, vx: Math.cos(a) * 3.5, vy: Math.sin(a) * 3.5, flip: Math.cos(a) - Math.sin(a) > 0, col: '#7ad040' }); } break;
    case 'crescendo': rune(w.x, w.y, w.z, w.r || 3, col, { dur: 1.6, spin: 0.9 }); rune(w.x, w.y, w.z, (w.r || 3) * 0.6, '#ffe080', { dur: 1.4, spin: -1.5, delay: 0.1 }); break;
    case 'eclipse': rune(w.x, w.y, w.z, 2, col, { dur: 1.3 }); break;
    case 'palms': rune(w.x, w.y, w.z, 1.6, col, { dur: 2.6, spin: 0.5 }); break;
    case 'knives': rune(w.x, w.y, w.z, 1.2, col, { dur: 0.9, spin: 3 }); break;
    case 'cuts': rune(w.x, w.y, w.z, 0.9, col, { dur: 1.2, spin: 3 }); break;
    case 'legion': for (const s of b.summons) if (s.u === u && !s._rune) { s._rune = true; rune(s.x, s.y, s.z, 0.65, col, { dur: 1.1, spin: 2 }); } break;
    case 'phalanx': {
      // four phantom knights charge out of the Lancer's lance toward the foe, golden and translucent
      rune(w.x, w.y, w.z, 1.7, col, { dur: 1.2 });
      const dx = w.x - u.x, dy = w.y - u.y, l = Math.hypot(dx, dy) || 1, nx = dx / l, ny = dy / l, flip = (dx - dy) > 0;   // the summon sheets face left
      ['kn_lance', 'kn_squire', 'kn_flame', 'kn_frost'].forEach((id, i) => {
        const side = (i - 1.5) * 0.45;
        appear(id, u.x - ny * side - nx * 0.3, u.y + nx * side - ny * 0.3, u.z, { h: 62, dur: 0.75, delay: i * 0.05, vx: nx * l * 1.3, vy: ny * l * 1.3, flip, col: '#ffe8a0', ghost: 1, state: 'idle', stand: true });
      });
      break;
    }
    case 'wyrmfire': {
      // Cinder, the elder wyrm, rears over the Dragon Knight and breathes along the cone
      rune(u.x, u.y, u.z, 1.4, col, { dur: 1.5, spin: 1.4 });
      const ax = Math.cos(w.ang), ay = Math.sin(w.ang);
      appear('elderwyrm', u.x - ax * 0.5, u.y - ay * 0.5, u.z, { h: 96, dur: 1.5, lift: 34, state: 'fly', flip: (ax - ay) > 0, col: '#ff7a2a', beats: [0.2, 0.45, 0.7, 0.95] });
      break;
    }
    case 'cannonade': {
      // a cannon hauled up beside the Gunner, firing once for each ball (the shots leave from its muzzle)
      const n = b.shots.filter((s) => s.kind === 'cannon' && s.u === u).length || 5, side = u.face || 1;
      appear('turret', u.x + side * 0.45 - 0.25, u.y - side * 0.45 - 0.25, u.z, { h: 48, stand: true, dur: n * 0.22 + 0.7, flip: side > 0, col: '#ff9a40', rise: true, beats: Array.from({ length: n }, (_, i) => 0.02 + i * 0.22),
        onBeat: (a) => { crossFlare(a.x + side * 0.35, a.y - side * 0.35, a.z, { color: '#ffc060', s: 0.7, dur: 0.12, lift: 30 }); puffs(a.x + side * 0.3, a.y - side * 0.3, a.z + 2, 2, '#8a8078', 7, { alpha: 0.4, up: 0.8 }); K.shake(2); } });
      break;
    }
  }
}

// ---------------------------------------------------------------- the zones
export const ZONES = new Set(['totem', 'jelly', 'whirl', 'eclipse', 'crows']);
/** an elliptical arc as a ribbon thinning from its head (a1) to its tail (a0), on the iso floor at lift px */
function arcRibbon(ctx, x, y, rx, ry, a0, a1, w, col, alpha) {
  const n = 16, pts = [];
  for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; pts.push(x + Math.cos(a) * rx, y + Math.sin(a) * ry); }
  ribbon(ctx, pts, w, col, alpha, { taper: 1.1, mid: 0.6, midA: 0.5 });
}
export function drawZone(ctx, z, t, b) {
  z._T ??= z.t;
  const age = z._T - z.t, fade = Math.min(1, z.t * 2, age * 4), [x, y] = P(z.x, z.y, z.z), R = z.r * K.R2PX;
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
      // the cloud: dark lumps with light moving inside them
      for (let i = 0; i < 5; i++) {
        const px = x + (i - 2) * 13 + Math.sin(t * 0.8 + i) * 3, py = cy + Math.abs(i - 2) * 3 + Math.cos(t + i * 2) * 2, s = 16 - Math.abs(i - 2) * 2;
        ctx.globalAlpha = 0.85 * fade; ctx.drawImage(K.puffSprite('#3a4050', i), px - s, py - s * 0.7, s * 2, s * 1.4);
      }
      ctx.globalCompositeOperation = 'lighter';
      K.glow(ctx, x + Math.sin(t * 7) * 18, cy, 26, '#9ad8ff', (0.15 + 0.35 * Math.max(0, Math.sin(t * 23))) * fade);
      if (zap) K.glow(ctx, x, cy, 50, '#e0f0ff', 0.6 * fade);
      ctx.globalCompositeOperation = 'source-over';
      if (!(t < z.nextZap) && rise >= 1) {
        z.nextZap = t + rand(0.14, 0.28);
        const foes = b.monsters.filter((m) => (m.x - z.x) ** 2 + (m.y - z.y) ** 2 < z.r * z.r);
        if (foes.length) { const m = foes[Math.floor(rand(foes.length))]; z._zapT = t; forkStrike(z.x, z.y, z.z, m.x, m.y, m.z, { color: '#c8e8ff', w: 3.6, dur: 0.22, branches: 2, lift0: 96, lift1: 16 }); }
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
      // a hurricane round the Barbarian: three ribbons of wind and steel at different heights, dust kicked up at its foot
      ctx.globalCompositeOperation = 'lighter';
      K.floorGlow(ctx, x, y, R * 0.9, '#ff9a50', 0.25 * fade);
      for (let i = 0; i < 3; i++) {
        const a = t * 15 + i * 2.1, rr = R * (0.55 + i * 0.12), lift = 10 + i * 14;
        arcRibbon(ctx, x, y - lift, rr, rr * K.ISO, a - 2.2, a, 6 - i, i === 1 ? '#ffffff' : '#ffb070', 0.85 * fade);
      }
      ctx.globalCompositeOperation = 'source-over';
      if (Math.random() < 0.3) puffs(z.u.x + rand(-0.8, 0.8), z.u.y + rand(-0.8, 0.8), z.z, 1, '#8a7a64', 6, { alpha: 0.35, spread: 1.2 });
      break;
    }
    case 'eclipse': {
      // a black sun over the Moonblade with a white corona, and the great moon-blade circling him on a teal wake
      const [rx, ry] = P(z.x + Math.cos(z.ang) * z.r, z.y + Math.sin(z.ang) * z.r, z.z + 1), mx = x, my = y - 132;
      ctx.globalCompositeOperation = 'lighter';
      K.glow(ctx, mx, my, 70, '#1a8a70', 0.5 * fade); K.glow(ctx, mx, my, 36, '#7af0d0', 0.6 * fade);
      for (let i = 0; i < 10; i++) K.streak(ctx, mx, my, 54 + 22 * ((i * 7) % 3), 1, i % 2 ? '#7af0d0' : '#e0fff8', 0.5 * fade, i * TAU / 10 + t * 0.25);   // the corona
      K.ring(ctx, mx, my, 18 + Math.sin(t * 5), '#e0fff8', 0.95 * fade, 1); K.star(ctx, mx + 13, my - 9, 20, '#ffffff', 0.8 * fade, t * 0.3);   // the diamond ring
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = fade;
      const dg = ctx.createRadialGradient(mx - 4, my - 4, 2, mx, my, 15.5); dg.addColorStop(0, '#0a1a1c'); dg.addColorStop(0.85, '#020606'); dg.addColorStop(1, '#0e3a34');
      ctx.fillStyle = dg; ctx.beginPath(); ctx.arc(mx, my, 15.5, 0, TAU); ctx.fill();
      z._tr ??= [];
      z._tr.push(rx, ry); if (z._tr.length > 28) z._tr.splice(0, 2);
      ctx.globalCompositeOperation = 'lighter';
      ribbon(ctx, z._tr, 9, '#1a8a70', 0.5 * fade, { taper: 0.7 }); ribbon(ctx, z._tr, 4, '#7af0d0', 0.85 * fade, { taper: 1 });
      K.glow(ctx, rx, ry, 30, '#3ac8a0', 0.5 * fade);
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = fade; put(ctx, RANG(), rx, ry, t * 18, 1.7, 0.6);
      break;
    }
    case 'crows': {
      // the murder: ravens wheeling over the foes at different heights and speeds, a poison haze under them
      ctx.globalCompositeOperation = 'lighter'; K.floorGlow(ctx, x, y, R, '#4a8a20', 0.22 * fade); ctx.globalCompositeOperation = 'source-over';
      for (let i = 0; i < 9; i++) {
        const sp = 1.6 + (i % 3) * 0.5, a = t * sp + i * 0.7, r = z.r * (0.35 + 0.6 * ((i * 37) % 10) / 10);
        const [cx, cy] = P(z.x + Math.cos(a) * r, z.y + Math.sin(a) * r, z.z + 1.8 + Math.sin(t * 3 + i) * 0.6);
        drawCrow(ctx, cx, cy, a + Math.PI / 2, t + i * 0.37, 17 + (i % 3) * 3, fade);
      }
      if (Math.random() < 0.25) puffs(z.x + rand(-z.r, z.r) * 0.6, z.y + rand(-z.r, z.r) * 0.6, z.z, 1, '#5a8a30', 8, { alpha: 0.25, add: true, spread: 0.5 });
      break;
    }
  }
  ctx.globalCompositeOperation = op; ctx.globalAlpha = 1;
}
