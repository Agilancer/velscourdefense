// VELSCOUR's Blender-built props (its docs/PROPS_3D.md: built in code, rendered from the game's camera in Cycles,
// assets/sprites/props3d/<id>.webp + the index props3d.json), ported from its src/gfx/props3d.js. Each prop has a base
// (unlit, with its ground shadow), its glow (only its own light, added with 'lighter'; white in a tinted prop, coloured
// here), and may have a broken state and a floating part that turns (spin frames). drawProp3D returns false until the
// index and the image have loaded; every caller keeps a drawing of its own as the fallback.
// PROPS is what the field draws (tools/import_velscour.mjs copies exactly these): the Heart is the pylon's crystal,
// the rifts are rift tears, the Heart Ward's crystals orbit it, the Thunder Totem is the blackwood totem.
import { clamp, makeCanvas } from '../core/util.js';
import { loadAssetJSON, loadImage } from '../core/assets.js';

export const PROPS = ['pylon', 'rift_tear', 'ward_crystal', 'corrupt_totem', 'heart_shard'];

let index = null, indexP = null;
const imgs = new Map(), tints = new Map();
function loadIndex() { return (indexP ||= loadAssetJSON('assets/sprites/props3d.json').then((j) => { index = j; }).catch(() => { index = {}; })); }
function ready(id) {
  if (!index) { loadIndex(); return null; }
  if (!index[id]) return null;
  const im = imgs.get(id);
  if (!im) { imgs.set(id, 'loading'); loadImage(`assets/sprites/props3d/${id}.webp`).then((i) => imgs.set(id, i)).catch(() => imgs.set(id, 'failed')); return null; }
  return typeof im === 'string' ? null : im;
}
/** Fetch the index and the props (a battle's, before it is shown). */
export async function preloadProps3D(ids = PROPS) {
  await loadIndex();
  await Promise.all(ids.filter((id) => index[id]).map((id) => { ready(id); return loadImage(`assets/sprites/props3d/${id}.webp`).then((i) => imgs.set(id, i)).catch(() => {}); }));
}
export const prop3DMeta = (id) => index && index[id];
/** A named effect point of a prop ('gem', 'top', 'beam'), in world px from its foot at scale 1, or null. */
export function prop3DPoint(id, name, scale = 1) {
  const p = index?.[id]?.points[name];
  if (!p) return null;
  const q = Array.isArray(p[0]) ? p[0] : p;
  return [q[0] * scale, q[1] * scale];
}
function tintOf(id, img, col) {
  const k = id + col;
  let c = tints.get(k);
  if (!c) {
    c = makeCanvas(img.width, img.height);
    const x = c.getContext('2d');
    x.drawImage(img, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = col; x.fillRect(0, 0, img.width, img.height);
    if (tints.size > 24) tints.delete(tints.keys().next().value);
    tints.set(k, c);
  }
  return c;
}
const layer = (ctx, img, r, X, Y, k) => ctx.drawImage(img, r[0], r[1], r[2], r[3], X, Y, r[2] * k, r[3] * k);

/**
 * Draw prop `id` with its foot at (x, y), world px. o: t (seconds, for the spin and bob), lit 0..2 (its glow), color
 * (a tinted prop's glow), broken 0..1, scale, alpha, flip, spin 0..1 (else by time), bob px, flash 0..1 (white),
 * noSpin, spinScale (the floating part bigger or smaller), base false (the glow only: a second pass of light).
 */
export function drawProp3D(ctx, id, x, y, o = {}) {
  const img = ready(id);
  if (!img) return false;
  const m = index[id], scale = o.scale ?? 1, k = scale / m.S, [ax, ay] = m.anchor, t = o.t || 0;
  const lit = clamp(o.lit ?? 1, 0, 2), brk = clamp(o.broken || 0, 0, 1), alpha = o.alpha ?? 1;
  const col = o.color || (m.tint ? '#ffffff' : null);
  const T = ctx.getTransform(), op = ctx.globalCompositeOperation;
  if (o.flip) { ctx.translate(x, y); ctx.scale(-1, 1); x = 0; y = 0; }
  const X = x - ax * k, Y = y - ay * k, R = m.rects, gimg = col && col !== '#ffffff' ? tintOf(id, img, col) : img;
  if (o.base !== false) {
    ctx.globalAlpha = alpha * (1 - brk);
    if (brk < 1) layer(ctx, img, R.base, X, Y, k);
    if (o.flash > 0) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = alpha * o.flash * 0.6; layer(ctx, img, R.base, X, Y, k); ctx.globalCompositeOperation = op; }
  }
  let f = 0, sy = 0, SX = 0, SY = 0, sw = 0, sh = 0, ks = k;
  if (m.spin && brk < 1 && !o.noSpin) {
    const sp = m.spin, n = sp.base.length, ss = o.spinScale ?? 1, [sax, say] = sp.anchor;
    f = Math.floor((((o.spin ?? t * 0.22) % 1) + 1) % 1 * n) % n;
    sy = -(o.bob ?? Math.sin(t * 1.6 + x * 0.01) * 2.2) + (o.sink || 0);
    [sw, sh] = sp.size; ks = k * ss;
    const cx = x - sax * k + sw * k / 2, cy = y - say * k + sh * k / 2;   // it grows round its middle
    SX = cx - sw * ks / 2; SY = cy - sh * ks / 2 + sy;
    if (o.base !== false) {
      ctx.globalAlpha = alpha * (1 - brk);
      ctx.drawImage(img, sp.base[f][0], sp.base[f][1], sw, sh, SX, SY, sw * ks, sh * ks);
      if (o.flash > 0) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = alpha * o.flash * 0.6; ctx.drawImage(img, sp.base[f][0], sp.base[f][1], sw, sh, SX, SY, sw * ks, sh * ks); ctx.globalCompositeOperation = op; }
    }
  }
  if (brk > 0 && R.broken && o.base !== false) { ctx.globalAlpha = alpha * brk; layer(ctx, img, R.broken, X, Y, k); }
  ctx.globalCompositeOperation = 'lighter';
  const g = lit * alpha * (1 - brk);
  if (g > 0.01) {
    ctx.globalAlpha = Math.min(1, g); layer(ctx, gimg, R.glow, X, Y, k);
    if (g > 1) { ctx.globalAlpha = g - 1; layer(ctx, gimg, R.glow, X, Y, k); }
    if (m.tint && col !== '#ffffff') { ctx.globalAlpha = Math.min(1, g) * 0.22; layer(ctx, img, R.glow, X, Y, k); }
    if (sw) {
      const sp = m.spin;
      ctx.globalAlpha = Math.min(1, g); ctx.drawImage(gimg, sp.glow[f][0], sp.glow[f][1], sw, sh, SX, SY, sw * ks, sh * ks);
      if (g > 1) { ctx.globalAlpha = g - 1; ctx.drawImage(gimg, sp.glow[f][0], sp.glow[f][1], sw, sh, SX, SY, sw * ks, sh * ks); }
      if (m.tint && col !== '#ffffff') { ctx.globalAlpha = Math.min(1, g) * 0.3; ctx.drawImage(img, sp.glow[f][0], sp.glow[f][1], sw, sh, SX, SY, sw * ks, sh * ks); }
    }
  }
  if (brk > 0 && R.brokenglow && lit > 0.01) { ctx.globalAlpha = lit * alpha * brk; layer(ctx, gimg, R.brokenglow, X, Y, k); }
  ctx.globalCompositeOperation = op; ctx.globalAlpha = 1; ctx.setTransform(T);
  return true;
}
