// VELSCOUR's summoned allies (assets/sprites/pets/: catalog.json and its sheets), which Defense's skills and Works call
// onto the field: the Necromancer's skeletons climbing out of the ground, the Totem Master's storm totem, the Carrion
// Witch's ravens, Cinder the dragon over the Dragon Knight, the Gunner's cannon, the Lancer's phantom knights, and the
// Bastion's war drum and standard by the Heart. A sheet is a grid: one creature a row, its frames along it (cellW x
// cellH, feet at row `floor`), each state a list of frames ('summoned' rises out of nothing, 'attack' strikes).
// SHEETS is what tools/import_velscour.mjs copies.
import { loadAssetJSON, loadImage } from '../core/assets.js';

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
 * 'attack', 'active'...), u 0..1 through that state's frames (or t seconds and fps to loop it), flip, alpha.
 * Returns false until its sheet is in.
 */
export function drawSummon(ctx, id, x, y, h, o = {}) {
  const m = cat?.[id], img = m && sheets.get(m.sheet);
  if (!img) return false;
  const fr = m.states[o.state || 'idle'] || m.states.idle || [0];
  const i = o.u !== undefined ? Math.min(fr.length - 1, Math.floor(o.u * fr.length)) : Math.floor((o.t || 0) * (o.fps || 8)) % fr.length;
  const f = fr[i], k = h / m.restH, sx = f * m.cellW, sy = m.row * m.cellH;
  const T = ctx.getTransform();
  ctx.translate(x, y); if (o.flip) ctx.scale(-1, 1);
  ctx.globalAlpha = o.alpha ?? 1;
  ctx.drawImage(img, sx, sy, m.cellW, m.cellH, -m.cellW * k / 2, -m.floor * k, m.cellW * k, m.cellH * k);
  ctx.setTransform(T); ctx.globalAlpha = 1;
  return true;
}
/** A summon's frame as its own canvas region, for silhouettes and glows: [img, sx, sy, w, h, floor] or null. */
export function summonCell(id, state = 'idle', u = 0) {
  const m = cat?.[id], img = m && sheets.get(m.sheet);
  if (!img) return null;
  const fr = m.states[state] || m.states.idle || [0], f = fr[Math.min(fr.length - 1, Math.floor(u * fr.length))];
  return [img, f * m.cellW, m.row * m.cellH, m.cellW, m.cellH, m.floor, m.restH];
}
