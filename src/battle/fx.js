// What the battle looks like in motion: particles, floating numbers, and how each class's shots, slashes and skills
// are drawn. Reads the sim's shots/zones every frame and turns its events into bursts.
import { TAU, rand, chance, rgba, shade, clamp, makeCanvas } from '../core/util.js';
import { isoX, isoY, HZ } from '../art/terrain.js';
import { ELEMENT_COL } from '../art/heroart.js';
import { sfx, playJingle } from '../core/audio.js';
import * as SF from './spellfx.js';
import * as SA from './shotart.js';
import * as SK from './skillart.js';

const LOW = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;   // phones: half the motes

export const parts = [], texts = [], rings = [], flashes = [];
const P_MAX = 900;
const glows = new Map();
export function glow(col) {
  let c = glows.get(col);
  if (c) return c;
  c = makeCanvas(64, 64); const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, rgba(col, 1)); g.addColorStop(0.35, rgba(col, 0.5)); g.addColorStop(1, rgba(col, 0));
  x.fillStyle = g; x.fillRect(0, 0, 64, 64); glows.set(col, c);
  return c;
}
const EL = (el) => ELEMENT_COL[el] || '#ffffff';
/** p: { x, y, z (levels), vx, vy (tiles/s), vz (levels/s), g, life, size, size1, color, add, kind } */
export function spawn(p) {
  if (parts.length >= P_MAX) parts.shift();
  p.t = -(p.delay || 0); p.size1 ??= p.size;   // delay: it waits (unseen) that long p.g ??= 0; p.vx ??= 0; p.vy ??= 0; p.vz ??= 0;
  parts.push(p);
}
export function burst(x, y, z, col, n = 10, sp = 2, o = {}) {
  for (let i = 0; i < n; i++) {
    const a = rand(TAU), s = rand(0.3, 1) * sp;
    spawn({ x, y, z, vx: Math.cos(a) * s, vy: Math.sin(a) * s, vz: rand(0.5, 3) * (o.up ?? 1), g: o.g ?? 6, life: rand(0.3, 0.7) * (o.life ?? 1), size: o.size ?? rand(1.5, 3), size1: 0.3, color: col, add: o.add ?? true, kind: o.kind });
  }
}
export function ring(x, y, z, r0, r1, dur, col, w = 3) { rings.push({ x, y, z, r0, r1, dur, col, w, t: 0 }); }
export function float(x, y, z, text, col, size = 13) { if (texts.length > 70) texts.shift(); texts.push({ x, y, z, text, col, size, t: 0, dx: 0 }); }
// Damage numbers. One attacker's blows landing on three foes or more in a frame (an area skill, a cleave, a chain)
// show as one total over the middle of them, half again as big; every other hit falls in a 64x40 px cell of the field,
// where hits within 0.3s add up into one number (it pops again as it grows). A packed crowd shows a few numbers, never
// a ladder. Big hits (against the foe's life) are bigger.
const fmtN = (v) => v >= 1e6 ? (v / 1e6).toFixed(v >= 1e7 ? 0 : 1) + 'M' : v >= 1e4 ? (v / 1e3).toFixed(v >= 1e5 ? 0 : 1) + 'k' : String(Math.round(v));
const cellOf = (x, y, z) => { const [px, py] = P(x, y, z); return Math.floor(px / 64) + ',' + Math.floor(py / 40); };
function pushNum(o) { if (texts.length > 24) { const i = texts.findIndex((q) => q.v !== undefined); texts.splice(i < 0 ? 0 : i, 1); } texts.push(o); }
function dmgNum(m, d, col) {
  const cell = cellOf(m.x, m.y, m.z + 2.2), big = Math.min(1, d / Math.max(1, m.maxHp) * 2.5);
  const f = texts.find((o) => o.cell === cell && o.col === col && o.a < 0.3);
  if (f) { f.v += d; f.text = fmtN(f.v); f.t = Math.min(f.t, 0.05); f.size = Math.min(22, Math.max(f.size, 11 + big * 9) + 0.5); return; }
  pushNum({ x: m.x, y: m.y, z: m.z + 2.2, cell, v: d, text: fmtN(d), col, size: 11 + big * 9, t: 0, a: 0, dx: rand(-0.3, 0.3) });
}
function aoeNum(u, d, x, y, z, col) {
  const f = texts.find((o) => o.aoe === u && o.a < 0.6);
  if (f) { f.v += d; f.text = fmtN(f.v); f.t = Math.min(f.t, 0.05); f.size = Math.min(30, f.size + 0.7); return; }
  pushNum({ x, y, z: z + 2.8, aoe: u, v: d, text: fmtN(d), col, size: 21, t: 0, a: 0, dx: 0 });
}

// a big blast lights the field round it (battle/render.js draws it), one every 1.2 s at most
let sinceFlash = 9;
export function updateFx(dt) {
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i];
    p.t += dt;
    if (p.t >= p.life) { parts.splice(i, 1); continue; }
    if (p.t < 0) continue;
    p.vz -= p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    if (p.floor !== undefined && p.z < p.floor) { p.z = p.floor; p.vz *= -0.3; p.vx *= 0.6; p.vy *= 0.6; }
  }
  for (let i = rings.length - 1; i >= 0; i--) if ((rings[i].t += dt) >= rings[i].dur) rings.splice(i, 1);
  for (let i = texts.length - 1; i >= 0; i--) { texts[i].a = (texts[i].a || 0) + dt; if ((texts[i].t += dt) >= 1) texts.splice(i, 1); }
  for (let i = flashes.length - 1; i >= 0; i--) if ((flashes[i].t += dt) >= flashes[i].dur) flashes.splice(i, 1);
  sinceFlash += dt;
  SF.update(dt); SA.updateShots(dt); SK.updateSkills(dt);
}

// ------------------------------------------------------------------ the sim's events become bursts and sounds
export function handleEvents(b, R) {
  SF.bindHost({ shake: (a) => R.shake(a), flash: (col, dur, x, y, z) => { if (!R.settings.noFlash && x !== undefined && sinceFlash > 1.2) { sinceFlash = 0; flashes.push({ kind: 'flash', col, x, y, z, t: 0, dur: Math.max(0.2, dur * 1.5) }); } }, low: LOW, heroes: () => b.units });
  const hits = new Map(), per = new Map();   // per: the foes each source hit this frame (render.js dims a crowd's flashes)
  let palms = null;
  for (const e of b.events) {
    switch (e.type) {
      case 'hit': {
        const m = e.m, col = EL(e.el);
        m._fe = e.el;   // the hit flash takes the blow's element (render.js)
        let l = per.get(e.u || 0); if (!l) per.set(e.u || 0, (l = [])); l.push(m);
        palms ??= new Set(b.zones.filter((z) => z.kind === 'palms').map((z) => z.u));
        m._fz = palms.has(e.u) ? 0.15 : 0;   // the Monk's flurry ticks eight times a second: a faint flash, or the queue glazes
        if (chance(0.7)) burst(m.x, m.y, m.z + 0.9, col, 4, 1.4, { size: 2 });
        m.barT = 1.5;
        if (R.settings.numbers && e.d >= 1) { let g = hits.get(e.u || 0); if (!g) hits.set(e.u || 0, (g = { foes: new Set(), list: [] })); g.foes.add(m); g.list.push(e); }
        break;
      }
      case 'kill': {
        const m = e.m;
        burst(m.x, m.y, m.z + 0.8, m.boss ? '#ff4030' : '#8a1010', m.boss ? 60 : 14, m.boss ? 4 : 2.2, { add: false, size: 2.5, g: 9 });
        burst(m.x, m.y, m.z + 0.8, '#ffd070', m.boss ? 30 : 4, 1.2, { size: 1.6 });
        R.corpse(m);
        if (m.boss || m.lt) { R.shake(m.boss ? 14 : 7); R.hitStop?.(m.boss ? 0.14 : 0.06); sfx('rock_meteor_swarm', 0.9); SF.bigKill(m, m.boss ? '#ff4030' : '#ff9040'); }
        else if (m.elite) SF.implode(m.x, m.y, m.z, 0.8, SF.IMPLODE.sun, 18);
        else if (chance(0.25)) sfx('sword_impact_hit', 0.25);
        break;
      }
      case 'leak': {   // a crimson band closes on the foe that got through; shards of the Heart's crystal fly
        SF.K.add(new Drain(e.m.x, e.m.y, e.m.z), 'ground');
        const hp = b.map.heart; SF.shards(hp[0] + 0.5, hp[1] + 0.5, b.map.H(hp[0], hp[1]) + 2.6, 6, ['#ffffff', '#ff5060', '#a01020'], 1.1, { add: true, size: 0.8 });
        R.shake(6); R.heartHit(); sfx('sword_blocked', 0.7);
        break;
      }
      case 'deploy': {
        const u = e.u;
        ring(u.x, u.y, u.z, 0.1, 1.2, 0.5, u.def.kit ? EL(u.def.kit.el) : '#fff', 4); SF.pillar(u.x, u.y, u.z, u.def.kit ? EL(u.def.kit.el) : '#9ad0ff', 0.55);
        for (let i = 0; i < 18; i++) spawn({ x: u.x + rand(-0.3, 0.3), y: u.y + rand(-0.3, 0.3), z: u.z, vz: rand(2, 6), life: rand(0.5, 0.9), size: rand(1.5, 3), size1: 0, color: '#9ad0ff', add: true });
        sfx('gate_open', 0.35);
        break;
      }
      case 'empower': ring(e.u.x, e.u.y, e.u.z, 0.2, 1, 0.6, '#ffd060', 3); SF.crossFlare(e.u.x, e.u.y, e.u.z, { s: 0.9, lift: 30 }); burst(e.u.x, e.u.y, e.u.z + 1, '#ffe080', 16, 1.6, { up: 2 }); sfx('firebuff', 0.5); break;
      case 'retreat': burst(e.u.x, e.u.y, e.u.z + 0.8, '#9ad0ff', 14, 1.5); break;
      case 'wave': R.banner(e.boss ? 'BOSS WAVE' : e.lt ? 'LIEUTENANT' : b.more ? `WAVE ${e.i + 1}` : `WAVE ${e.i + 1} / ${b.waves.length}`, e.boss || e.lt ? '#ff4a30' : '#9ad0ff'); if (e.boss || e.lt) sfx('portcullis_gate', 0.8); break;
      case 'attack': attackFx(e.u, e.m); break;
      case 'melee': meleeFx(e.u, e.m, e.fx); break;
      case 'breath': breathFx(e.u, e.m, e.r, 1); break;
      case 'land': SF.groundSlam(e.x, e.y, e.z, Math.max(0.7, e.r), { ring: '#9ad0ff', glow: '#6aa8ff' }); SF.crossFlare(e.x, e.y, e.z, { color: '#9ad0ff', s: 0.8, lift: 8 }); R.shake(3); sfx('sword_impact_hit', 0.5); break;
      case 'impact': impactFx(e); break;
      case 'skill': skillFx(e, R); break;
      case 'roar': case 'hex': for (const u of e.units) { ring(u.x, u.y, u.z + 1, 0.1, 0.6, 0.5, '#c060ff', 2); float(u.x, u.y, u.z + 2.6, 'STUNNED', '#d080ff', 11); } if (e.type === 'roar') { SF.shockwave(e.m.x, e.m.y, e.m.z, 3, { color: '#ff6030' }); R.shake(5); } else SF.implode(e.m.x, e.m.y, e.m.z, 1, SF.IMPLODE.void, 30); break;
      case 'heal': ring(e.m.x, e.m.y, e.m.z, 0.2, 1.8, 0.6, '#60ff90', 2); break;
      case 'summon': ring(e.m.x, e.m.y, e.m.z, 0.5, 2.5, 0.8, '#ff2040', 4); SF.implode(e.m.x, e.m.y, e.m.z, 1.4, SF.IMPLODE.void, 24); break;
      case 'enrage': float(e.m.x, e.m.y, e.m.z + 4, 'ENRAGED!', '#ff3020', 18); R.shake(10); SF.fireBlast(e.m.x, e.m.y, e.m.z, 1.8, { pal: SF.PAL.blood }); break;
      case 'raise': burst(e.x, e.y, e.z + 0.3, '#80ff9a', 18, 1.4, { up: 2 }); ring(e.x, e.y, e.z, 0.1, 0.8, 0.5, '#80ff9a', 3); break;
      case 'unraise': burst(e.x, e.y, e.z + 0.5, '#d8e8d0', 10, 1.2, { add: false }); break;
      case 'crit': float(e.m.x, e.m.y, e.m.z + 2.8, 'CRIT', '#ffcc30', 12); SF.cut(e.m, '#ffd040', { s: 0.6, n: 8 }); break;
      case 'palmend': SF.implode(e.x, e.y, e.z, e.r + 0.6, SF.IMPLODE.holy, 18); SF.groundSlam(e.x, e.y, e.z, e.r + 0.2, { ring: '#ffe0a0', glow: '#ffd060' }); sfx('rock_wall', 0.8); break;
      case 'crows': for (const m of e.ts.slice(0, 6)) spawn({ x: m.x + rand(-0.4, 0.4), y: m.y + rand(-0.4, 0.4), z: m.z + rand(1, 2), vx: rand(-2, 2), vy: rand(-2, 2), vz: rand(-1, 1), life: 0.5, size: 3, size1: 2, color: '#1a1418', add: false, kind: 'crow' }); break;
    }
  }
  for (const l of per.values()) for (const m of l) m._fn = l.length;
  for (const [u, g] of hits) {
    if (g.foes.size >= 3) {
      let x = 0, y = 0, z = 0, d = 0;
      for (const m of g.foes) { x += m.x; y += m.y; z = Math.max(z, m.z); }
      for (const e of g.list) d += e.d;
      aoeNum(u, d, x / g.foes.size, y / g.foes.size, z, SF.mixHex(EL(g.list[0].el), '#ffffff', 0.35));
    } else for (const e of g.list) dmgNum(e.m, e.d, e.u?.def?.kit?.dmg === 'magic' ? '#c8a8ff' : '#ffe8c0');
  }
  b.events.length = 0;
}

const SND = { arrow: 'bow_attack', bullet: 'torch_attack_strike', fireball: 'fireball', bonespear: 'ice_throw', crow: 'wave_attack', note: null, starfall: 'spell_impact',
  boomerang: 'wave_attack', chain: 'spell_impact', hammer: 'sword_attack', cleave: 'sword_attack', frostslash: 'ice_throw', slimeslam: 'waterspray', thrust: 'sword_attack', breath: 'firespray', leap: 'sword_attack' };
function attackFx(u, m) {
  const fx = u.def.kit.fx, s = SND[fx];
  if (s && chance(fx === 'bullet' ? 0.35 : 0.8)) sfx(s, fx === 'bullet' ? 0.22 : 0.32);
  SA.launch(u, m);
}
function meleeFx(u, m, fx) {
  const col = fx === 'frostslash' ? '#9ae6ff' : fx === 'hammer' ? '#ffe080' : fx === 'slimeslam' ? '#4ab8ff' : fx === 'skeleton' ? '#d0ffd8' : fx === 'thrust' ? '#fff6c0' : fx === 'palm' ? '#ffd890' : fx === 'stab' ? '#ff4a5a' : '#ff9060';
  switch (fx) { // Velscour's melee language: a smear in the swing's plane, a cut and sparks at the contact
    case 'thrust': SF.thrust(u, m, col, 1.15); SF.cut(m, col, { s: 0.4 }); break;
    case 'palm': SF.palmFront(u, m, col, 1); SF.cut(m, col, { s: 0.5, n: 5 }); sfx('sword_blocked', 0.25); break;
    case 'stab': SF.smear(u, m, col, { r: 16, w: 6, span: 1.6, dur: 0.16, swing: 0.07 }); SF.smear(u, m, '#ffd0d8', { r: 13, w: 3, span: 1.4, dur: 0.2, swing: 0.1, flip: true }); SF.sparks(m.x, m.y, m.z + 0.8, 5, '#ff3040', 0.8, 0.4); break;
    case 'slimeslam': SF.shockwave(m.x, m.y, m.z, 0.7, { color: '#8ad8ff', dust: false, dur: 0.35 }); break;
    case 'hammer': SF.smear(u, m, col, { r: 26, w: 11, span: 2.2 }); SF.cut(m, col, { s: 0.55 }); SF.shockwave(m.x, m.y, m.z, 0.65, { color: '#ffe8a0', dur: 0.3, dust: false }); break;
    case 'cleave': SF.smear(u, m, col, { r: 32, w: 13, span: 2.9, dur: 0.28 }); SF.cut(m, '#ffb070', { s: 0.5, n: 8, force: 1.2 }); break;
    case 'frostslash': SF.smear(u, m, col, { r: 26, w: 10, span: 2.4 }); SF.shards(m.x, m.y, m.z + 0.6, 4, ['#e8faff', '#a8e0ff'], 0.8, { long: 1.6, add: true, size: 0.7 }); break;
    default: SF.smear(u, m, col, { r: 20, w: 8 }); SF.cut(m, col, { s: 0.4 });
  }
  burst(m.x, m.y, m.z + 0.8, col, fx === 'cleave' ? 6 : 3, 2);
  if (fx === 'slimeslam') for (let i = 0; i < 8; i++) spawn({ x: m.x, y: m.y, z: m.z + 0.5, vx: rand(-1.5, 1.5), vy: rand(-1.5, 1.5), vz: rand(2, 4), g: 10, life: 0.5, size: 3, size1: 1, color: '#4ab8ff', add: false, floor: m.z });
}
function breathFx(u, m, r, k) {
  const a = Math.atan2(m.y - u.y, m.x - u.x);
  SF.flameCone(u.x, u.y, u.z, a, r, 10 * k);
  for (let i = 0; i < 10 * k; i++) {
    const aa = a + rand(-0.55, 0.55), sp = rand(3, 6) * r / 2;
    spawn({ x: u.x, y: u.y, z: u.z + 1, vx: Math.cos(aa) * sp, vy: Math.sin(aa) * sp, vz: rand(-0.2, 0.8), life: rand(0.3, 0.5) * r / 1.7, size: rand(3, 5), size1: rand(7, 11), color: chance(0.5) ? '#ff7a2a' : '#ffd040', add: true });
  }
}
const IMPACT_SND = { fireball: ['fireball', 0.3], bomb: ['fireball', 0.35], cannon: ['fireball', 0.45], meteor: ['rock_meteor_swarm', 1], supernova: ['spell_impact', 1], cut: ['sword_attack', 0.4] };
function impactFx(e) {
  SA.impact(e);
  const snd = IMPACT_SND[e.s.kind];
  if (snd) sfx(snd[0], snd[1]);
}
// the blows that earn a beat of hit-stop
const BIG = new Set(['meteor', 'supernova', 'dawnbreak', 'obliterate', 'phalanx', 'cannonade', 'cuts', 'crescendo', 'wyrmfire', 'dive']);
function skillFx(e, R) {
  const w = e.where || e.u, u = e.u;
  R.skillName(u, e.id);
  SK.skill(e, R);
  if (BIG.has(e.id)) R.hitStop?.(0.075);
  switch (e.id) {
    case 'dawnbreak':   // a slim warm shaft behind the Paladin (he stands in it), gone into the sun's rays by 0.3 s
      SF.pillar(w.x, w.y, w.z, '#ffd870', 0.9, { dur: 0.32, maxW: 28, core: '#fff0c0', coreA: 0.7, floor: 0.35, layer: 'ground' }); SF.shockwave(w.x, w.y, w.z, 2.4, { color: '#ffe080', delay: 0.08 }); burst(w.x, w.y, w.z + 1, '#fff0b0', 20, 3, { up: 2 }); sfx('firebuff', 1); break;
    case 'whirlwind': SF.shockwave(u.x, u.y, u.z, 1.5, { color: '#ffb070' }); sfx('wave_attack', 0.8); break;
    case 'obliterate': SF.frostBurst(w.x, w.y, w.z, 1.8); sfx('ice_freeze', 1); R.shake(8); break;
    case 'phalanx': SF.groundSlam(w.x, w.y, w.z, 1.7, { ring: '#fff6c0', glow: '#fff0b0' }); SF.crossFlare(w.x, w.y, w.z, { s: 1.1, color: '#fff6c0' }); sfx('sword_parry', 1); R.shake(6); break;
    case 'wyrmfire': sfx('firespray', 1); R.shake(5); break;   // Cinder breathes it (battle/skillart.js)
    case 'crescendo': {
      // the chord rings out of the lute: notes fan up and away from the Bard (never piled on him), growing as they go
      SF.shockwave(u.x, u.y, u.z, 3.2, { color: '#ff8ab0', dur: 0.8 }); SF.shockwave(u.x, u.y, u.z, 2.4, { color: '#ffe0f0', delay: 0.15, dust: false });
      SF.crossFlare(u.x, u.y, u.z, { color: '#ff8ab0', s: 0.8, dur: 0.4, lift: 20, layer: 'ground' });
      for (let i = 0; i < 8; i++) { const a = (i + rand(-0.25, 0.25)) / 8 * TAU, sp = rand(1.8, 2.6); spawn({ x: u.x + Math.cos(a) * 0.45, y: u.y + Math.sin(a) * 0.45, z: u.z + 1.3, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: rand(1.6, 2.6), g: 0, life: rand(0.75, 1.05), delay: (i % 2) * 0.1, size: 7, size1: 12, color: i % 2 ? '#ff8ab0' : '#ffe080', add: true, kind: 'note', glyph: i % 3 ? '♪' : '♫' }); }
      playJingle(); // the only time the Bard plays music
      break;
    }
    case 'legion': SF.implode(u.x, u.y, u.z, 1.2, ['#ffffff', '#d0ffd8', '#60e080', '#106030'], 20); sfx('rock_wall', 0.7); break;
    case 'thundertotem': SF.skyStrike(w.x, w.y, w.z, { big: 1.3, r: 1.8, alpha: 0.6 }); sfx('spell_impact', 0.8); break;
    case 'jellywall': SF.shockwave(w.x, w.y, w.z, 1.4, { color: '#8ad8ff', dustCol: '#4a7aa0' }); sfx('waterspray', 0.9); break;
    case 'murder': SF.puffs(u.x, u.y, u.z, 6, '#1a1418', 12, { alpha: 0.3, spread: 1.6 }); sfx('wave_attack', 0.9); break;
    case 'eclipse': SF.implode(u.x, u.y, u.z, 1.3, ['#ffffff', '#e0fcff', '#7af0d0', '#1a6a60'], 24); sfx('wave_attack', 0.9); break;
    case 'volley': sfx('bow_attack', 1); break;
    case 'dive': sfx('sword_attack', 1); break;
    case 'meteor': sfx('rock_meteor_throw', 1); break;
    case 'supernova': sfx('ice_barrage', 0.8); break;
    case 'cannonade': sfx('torch_attack_strike', 1); break;
    case 'palms': SF.implode(u.x, u.y, u.z, 1.1, SF.IMPLODE.holy, 18); sfx('firebuff', 0.6); break;
    case 'knives': SF.crossFlare(u.x, u.y, u.z, { color: '#ff4050', s: 0.9, dur: 0.3, lift: 22 }); sfx('sword_attack', 0.7); break;
    case 'cuts': if (u.vanish) SF.shadowDash([[u.x, u.y, u.z], ...u.vanish.path], '#9a8aff'); SF.puffs(u.x, u.y, u.z, 4, '#3a2468', 9, { alpha: 0.3 }); sfx('wave_attack', 0.8); break;
  }
}

/** a leak: a crimson band on the floor closing in on the foe that reached the Heart: a ring, its inner edge crisp, its
 *  outer edge soft, its centre clear (the foe and the Heart stay readable), at most 0.4 */
class Drain {
  constructor(x, y, z) { Object.assign(this, { x, y, z, t: 0, dur: 0.55 }); }
  update(dt) { this.t += dt; return this.t < this.dur; }
  draw(ctx) {
    const k = this.t / this.dur, [x, y] = P(this.x, this.y, this.z), R = (1.5 - 1.05 * SF.K.easeOut(k)) * SF.K.R2PX, a = Math.min(1, this.t / 0.06) * (1 - k * k) * SF.K.addK;
    ctx.globalCompositeOperation = 'lighter';
    const T = ctx.getTransform(); ctx.translate(x, y); ctx.scale(1, SF.K.ISO);
    const g = ctx.createRadialGradient(0, 0, R * 0.62, 0, 0, R * 1.25);
    g.addColorStop(0, 'rgba(255,40,60,0)'); g.addColorStop(0.12, `rgba(255,50,64,${0.4 * a})`); g.addColorStop(0.32, `rgba(230,30,50,${0.22 * a})`); g.addColorStop(0.62, `rgba(200,20,40,${0.07 * a})`); g.addColorStop(1, 'rgba(200,20,40,0)');
    ctx.globalAlpha = 1; ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, R * 1.25, 0, TAU); ctx.arc(0, 0, R * 0.62, 0, TAU, true); ctx.fill();
    // inside: a faint crimson wash (the crowd's shadows there must not read as a pit) and a fine lit line on the inner edge
    ctx.fillStyle = `rgba(255,60,70,${0.07 * a})`; ctx.beginPath(); ctx.arc(0, 0, R * 0.62, 0, TAU); ctx.fill();
    ctx.strokeStyle = `rgba(255,150,150,${0.45 * a})`; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(0, 0, R * 0.63, 0, TAU); ctx.stroke(); ctx.setTransform(T);
    ctx.globalCompositeOperation = 'source-over';
  }
}

// ------------------------------------------------------------------ drawing (world px, camera transform applied)
const P = (x, y, z) => [isoX(x, y), isoY(x, y, z)];
export const drawShots = SA.drawShots, drawMarks = SA.drawMarks;
/** Boomerangs, lightning, leaps' lance trails, zones (totems, jelly walls, whirlwinds, eclipse rangs). */
export function drawOverlays(ctx, b, t) {
  for (const s of b.shots) {
    if (s.t < 0) continue;
    if (s.kind === 'bolt') {
      // (the first link leaves the top of the Totem Master's staff; the next leap foe to foe)
      const from = s.from || s.u, tip = !s.from && SA.heldAt(s.u, 'chain'), [x0, y0] = tip || P(from.x, from.y, (from.z || 0) + 1.3), [x1, y1] = P(s.m.x, s.m.y, s.m.z + 0.9), hold = Math.floor(t * 24);
      if (!s.segs || s.hold !== hold && hold % 3 !== 1) { s.segs = SF.forkBolt(x0, y0, x1, y1, 2, 0.26, 0.8); s.hold = hold; }
      if (!s.sparked) { s.sparked = true; SF.sparks(s.m.x, s.m.y, s.m.z + 0.9, 4, '#ffe86a', 0.8, 0.6); }
      ctx.globalCompositeOperation = 'lighter'; SF.drawBolt(ctx, s.segs, '#ffe86a', 0.95, 2.6);
      // its glare on the foe, small and faint when a hero stands just in front of him (it must not light the hero's chest)
      const hf = s._hf ??= !!SF.K.nearHero(s.m.x, s.m.y, 0.8, true), gs = hf ? 18 : 28;
      ctx.globalAlpha = hf ? 0.45 : 1; ctx.drawImage(glow('#ffe86a'), x1 - gs / 2, y1 - gs / 2, gs, gs); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    }
  }
  for (const z of b.zones) {
    if (SK.ZONES.has(z.kind)) { SK.drawZone(ctx, z, t, b); continue; }
    const [x, y] = P(z.x, z.y, z.z), fade = Math.min(1, z.t * 2);
    ctx.globalAlpha = fade;
    switch (z.kind) {
    }
    ctx.globalAlpha = 1;
  }
  // melee slashes, thrusts and sky pillars
  for (const f of flashes) {
    const k = f.t / f.dur;
    if (f.kind === 'flash') continue;
    if (f.kind === 'pillar') {
      const [x, y] = P(f.x, f.y, f.z);
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 1 - k;
      const g = ctx.createLinearGradient(0, y - 300, 0, y); g.addColorStop(0, rgba(f.col, 0)); g.addColorStop(1, rgba(f.col, 0.9));
      ctx.fillStyle = g; ctx.fillRect(x - 22 * (1 - k * 0.5), y - 300, 44 * (1 - k * 0.5), 300);
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      continue;
    }
    const [x0, y0] = P(f.x, f.y, f.z + 1), [x1, y1] = P(f.tx, f.ty, f.tz + 0.9), a = Math.atan2(y1 - y0, x1 - x0);
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 1 - k;
    if (f.kind === 'thrust') {
      ctx.strokeStyle = f.col; ctx.lineWidth = 4 * (1 - k) + 1; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0 + (x1 - x0) * (0.6 + k * 0.6), y0 + (y1 - y0) * (0.6 + k * 0.6)); ctx.stroke();
    } else {
      ctx.translate(x1, y1); ctx.rotate(a + (f.flip ? Math.PI : 0)); ctx.scale(1, 0.55);
      const r = f.big ? 30 : 22, s0 = -1.6 + k * 0.6, s1 = s0 + 2.4;
      ctx.strokeStyle = f.col; ctx.lineWidth = (f.big ? 7 : 5) * (1 - k) + 1;
      ctx.beginPath(); ctx.arc(0, 0, r, s0, s1); ctx.stroke();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(0, 0, r, s0 + 0.3, s1 - 0.3); ctx.stroke();
    }
    ctx.restore();
  }
  // rings on the ground
  for (const r of rings) {
    const k = r.t / r.dur, rr = r.r0 + (r.r1 - r.r0) * (1 - (1 - k) * (1 - k)), [x, y] = P(r.x, r.y, r.z);
    ctx.globalAlpha = 1 - k; ctx.strokeStyle = r.col; ctx.lineWidth = r.w * (1 - k) + 0.5;
    ctx.beginPath(); ctx.ellipse(x, y, rr * 45, rr * 22.6, 0, 0, TAU); ctx.stroke();
  }
  ctx.globalAlpha = 1;
}
export function drawParticles(ctx) {
  for (const p of parts) {
    if (!p.life || p.t < 0) continue;
    const k = p.t / p.life, s = p.size + (p.size1 - p.size) * k, [x, y] = P(p.x, p.y, p.z), a = 1 - k * k;
    if (p.kind === 'note') { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = a * 0.6; ctx.drawImage(glow(p.color), x - s, y - s, s * 2, s * 2); ctx.globalCompositeOperation = 'source-over'; SA.drawNote(ctx, x, y, p.glyph, s * 1.3, a); continue; }
    if (p.kind === 'crow') { SA.drawCrow(ctx, x, y, Math.atan2(p.vy, p.vx), p.t + p.life, 13, a); continue; }
    if (p.add) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = a; ctx.drawImage(glow(p.color), x - s * 2, y - s * 2, s * 4, s * 4); ctx.globalCompositeOperation = 'source-over'; }
    else { ctx.globalAlpha = a; ctx.fillStyle = p.color; ctx.fillRect(x - s / 2, y - s / 2, s, s); }
  }
  ctx.globalAlpha = 1;
}
// Labels never sit on one another: oldest first, each keeps its place and a newer one that would overlap a label
// still showing is lifted a line at a time (the lift only grows, so nothing jitters).
const placed = [];
export function drawTexts(ctx, minY = -Infinity) {
  ctx.textAlign = 'center';
  placed.length = 0;
  for (const f of texts) {
    const e = 1 - (1 - f.t) * (1 - f.t), [x, yr] = P(f.x + f.dx * f.t, f.y - f.dx * f.t, f.z + e * 1.2);
    const sz = Math.round(f.size * (1 + 0.55 * Math.max(0, 1 - f.t / 0.12))), hw = f.text.length * f.size * 0.29 + 3, hh = f.size * 0.55 + 1;
    let lift = f.lift || 0;
    const y0 = Math.max(yr, minY + hh * 2 + lift);   // never up into the HUD, however high it is lifted
    for (let k = 0; k < 6; k++) {
      const y = y0 - lift;
      if (!placed.some((q) => Math.abs(q.x - x) < q.hw + hw && Math.abs(q.y - y) < q.hh + hh)) break;
      lift += f.size + 2;
    }
    f.lift = lift;
    const y = y0 - lift;
    placed.push({ x, y, hw, hh });
    ctx.globalAlpha = Math.min(1, (1 - f.t) * 2.5);
    ctx.font = `bold ${sz}px "Alegreya Sans", sans-serif`;
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.8)'; ctx.strokeText(f.text, x, y); ctx.fillStyle = f.col; ctx.fillText(f.text, x, y);
  }
  ctx.globalAlpha = 1;
}
export function clearFx() { parts.length = 0; texts.length = 0; rings.length = 0; flashes.length = 0; SF.clear(); SA.clearShots(); SK.clearSkills(); }
export { shade };
