// VELSCOUR's summoned allies (assets/sprites/pets/: catalog.json and its sheets), which Defense's skills and Works call
// onto the field: the Necromancer's skeletons climbing out of the ground, the Totem Master's storm totem, the Carrion
// Witch's ravens, Cinder the dragon over the Dragon Knight, the Gunner's cannon, the Lancer's phantom knights, and the
// Bastion's war drum and standard by the Heart. A sheet is a grid: one creature a row, its frames along it (cellW x
// cellH, feet at row `floor`), each state a list of frames ('summoned' rises out of nothing, 'attack' strikes).
// SHEETS is what tools/import_velscour.mjs copies.
import { loadAssetJSON, loadImage } from '../core/assets.js';
import { makeCanvas } from '../core/util.js';
import { outlined, lineP } from './outline.js';

export const SHEETS = ['skeletal_warriors', 'totems_spirit', 'companions_winged', 'companions_dragons', 'banners', 'bard_artillery', 'lancer_knights_i'];

let cat = null, catP = null;
const sheets = new Map();
/** Fetch the catalog and the sheets these ids live on (or every sheet). */
export async function loadSummons(ids) {
  cat ??= await (catP ??= loadAssetJSON('assets/sprites/pets/catalog.json').catch(() => ({})));
  const need = new Set((ids || Object.keys(cat)).map((id) => cat[id]?.sheet).filter((s) => s && SHEETS.includes(s)));
  await Promise.all([...need].map(async (s) => { if (!sheets.has(s)) { sheets.set(s, null); try { sheets.set(s, await loadImage(`assets/sprites/pets/${s}.webp`)); } catch { /* the caller draws its own */ } } }));
}
export const summonMeta = (id) => cat?.[id] || null;
/**
 * Draw summon `id` with its feet at (x, y), world px, h px tall at rest. o: state ('idle', 'summoned', 'fly',
 * 'attack', 'active'...), u 0..1 through that state's frames (or t seconds and fps to loop it), flip, lean, sx, alpha, tint (a
 * colour: the frame's silhouette filled with it), cut (0..1: the part from the feet up left out, as it dissolves).
 * Returns false until its sheet is in.
 */
export function drawSummon(ctx, id, x, y, h, o = {}) {
  const m = cat?.[id], img = m && sheets.get(m.sheet);
  if (!img) return false;
  const fr = m.states[o.state || 'idle'] || m.states.idle || [0];
  const i = o.u !== undefined ? Math.min(fr.length - 1, Math.floor(o.u * fr.length)) : Math.floor((o.t || 0) * (o.fps || 8)) % fr.length;
  const f = fr[i], k = h / m.restH, dx = -m.cellW * k / 2, dy = -m.floor * k, dw = m.cellW * k, dh = m.cellH * k;
  ctx.save();
  ctx.translate(x, y); if (o.flip) ctx.scale(-1, 1); if (o.lean) ctx.rotate(o.lean);   // lean: forward, about the feet
  if (o.sx && o.sx !== 1) ctx.scale(o.sx, 1 - (o.sx - 1) * 0.35);   // sx: stretched along a charge, a little squat
  if (o.cut > 0) { ctx.beginPath(); ctx.rect(dx - 8, dy - 8, dw + 16, -h * o.cut - dy + 8); ctx.clip(); }   // gone from the feet up
  ctx.globalAlpha = o.alpha ?? 1;
  if (o.tint) ctx.drawImage(tinted(m, img, f, o.tint), dx, dy, dw, dh);
  else if (o.outline) { // o.outline: { col, z (base zoom) }, the frame ringed in its master's colour (outline.js)
    const c = outlined(img, o.outline.col, lineP(k, o.outline.z), [f * m.cellW, m.row * m.cellH, m.cellW, m.cellH]);
    ctx.drawImage(c, dx - c.P * k, dy - c.P * k, c.width * k, c.height * k);
  } else ctx.drawImage(img, f * m.cellW, m.row * m.cellH, m.cellW, m.cellH, dx, dy, dw, dh);
  ctx.restore();
  return true;
}
// a frame filled flat with one colour (o.tint): a spirit's light laid over it, its rim, afterimages
const tints = new Map();
function tinted(m, img, f, col) {
  const key = `${m.sheet}:${m.row}:${f}:${col}`;
  let c = tints.get(key);
  if (!c) {
    if (tints.size > 200) tints.clear();
    c = makeCanvas(m.cellW, m.cellH); const x = c.getContext('2d');
    x.drawImage(img, f * m.cellW, m.row * m.cellH, m.cellW, m.cellH, 0, 0, m.cellW, m.cellH);
    x.globalCompositeOperation = 'source-atop'; x.fillStyle = col; x.fillRect(0, 0, m.cellW, m.cellH);
    tints.set(key, c);
  }
  return c;
}
/** A summon's frame as its own canvas region, for silhouettes and glows: [img, sx, sy, w, h, floor] or null. */
export function summonCell(id, state = 'idle', u = 0) {
  const m = cat?.[id], img = m && sheets.get(m.sheet);
  if (!img) return null;
  const fr = m.states[state] || m.states.idle || [0], f = fr[Math.min(fr.length - 1, Math.floor(u * fr.length))];
  return [img, f * m.cellW, m.row * m.cellH, m.cellW, m.cellH, m.floor, m.restH];
}
