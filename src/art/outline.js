// Outlines round the figures on the field: the sprite's silhouette grown P px and filled with a colour (a crisp ring and
// a faint lip outside it), the sprite over it, baked once per picture, colour and width. The battle outlines foes in red
// and heroes and their summons in the Commander's colour (Settings: purple, blue, green or the hero's rarity).
import { makeCanvas } from '../core/util.js';
import { RARITIES } from '../data/kits.js';

export const FOE_LINE = '#ff2e2e';
const HERO_LINE = { purple: '#b45cff', blue: '#3d9bff', green: '#3fe07a' };
// a Mythic hero runs from red into gold (its pull's colours), so it never reads as a foe's red
const RARITY_LINE = RARITIES.map((r) => r.id === 5 ? '#ff3a4a>#ffc040' : r.color);
/** the outline colour for a hero of this rarity under the Commander's setting, or null (off) */
export function heroLine(setting, rarity) {
  if (setting === 'off') return null;
  if (setting === 'rarity') return RARITY_LINE[rarity | 0] || RARITY_LINE[0];
  return HERO_LINE[setting] || HERO_LINE.purple;
}
/** the outline's width in picture px for a picture drawn k world px per picture px at base zoom z: ~1.6 screen px on
 *  a desktop, ~1.2 on a zoomed-out phone (the player's own zoom thickens it with the art, and never re-bakes it) */
export const lineP = (k, z) => Math.max(1, Math.min(12, Math.round((z < 0.8 ? 1.2 : 1.6) / Math.max(0.01, k * z))));

const cache = new WeakMap();   // picture -> Map(key -> canvas)
let tmp = null;
/**
 * img (or its frame fr = [sx, sy, sw, sh]) with its outline in col ('#rrggbb', or 'a>b' for a gradient top to bottom):
 * a canvas P px bigger on each side, its .P and .fx set.
 */
export function outlined(img, col, P, fr = null) {
  let m = cache.get(img);
  if (!m) cache.set(img, (m = new Map()));
  const key = col + '|' + P + (fr ? '|' + fr.join(',') : '');
  let c = m.get(key);
  if (c) return c;
  if (m.size > 96) m.clear();
  const [sx, sy, sw, sh] = fr || [0, 0, img.width, img.height], W = sw + P * 2, H = sh + P * 2;
  c = makeCanvas(W, H);
  const x = c.getContext('2d');
  if (!tmp) tmp = makeCanvas(W, H);
  if (tmp.width < W || tmp.height < H) { tmp.width = Math.max(tmp.width, W); tmp.height = Math.max(tmp.height, H); }
  const t = tmp.getContext('2d'), [c0, c1] = col.split('>');
  const fill = () => { if (!c1) return c0; const g = t.createLinearGradient(0, 0, 0, H); g.addColorStop(0, c0); g.addColorStop(1, c1); return g; };
  // the silhouette grown R px (rings of copies at R and R/2, so thin parts fill in), in the colour, laid on at alpha a
  const layer = (R, a) => {
    t.globalCompositeOperation = 'source-over'; t.clearRect(0, 0, W, H);
    for (const [r, n] of [[R, 16], [R * 0.5, 8]]) for (let i = 0; i < n; i++) { const q = (i + (n === 8 ? 0.5 : 0)) / n * Math.PI * 2; t.drawImage(img, sx, sy, sw, sh, P + Math.cos(q) * r, P + Math.sin(q) * r, sw, sh); }
    t.globalCompositeOperation = 'source-in'; t.fillStyle = fill(); t.fillRect(0, 0, W, H);
    x.globalAlpha = a; x.drawImage(tmp, 0, 0, W, H, 0, 0, W, H);
  };
  layer(P, 0.3);                       // the lip: soft, outside
  layer(Math.max(1, P - 0.75), 0.95);  // the line
  x.globalAlpha = 1; x.drawImage(img, sx, sy, sw, sh, P, P, sw, sh);
  c.P = P; c.fx = img.fx;
  m.set(key, c);
  return c;
}
