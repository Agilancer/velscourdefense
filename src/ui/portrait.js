// Hero pictures for the menus: Velscour's composed hero (heroart.js) cropped and fitted into a canvas.
import { makeCanvas } from '../core/util.js';
import { heroCanvas, loadHeroArt, heroArtReady, loadHeroHD, heroHDReady, HDK, FRAME_W } from '../art/heroart.js';
import { drawHeroFx, loadGemArt } from '../art/heldfx.js';
import { heroBaseLook, HERO_BY_ID } from '../data/heroes.js';

/** A canvas showing the hero in `look`, cropped head to feet, w x h CSS px (drawn at 2x). Fills in once art loads, and
 * again in the painted high-resolution art. opts: { flip, bust, silhouette, fx } (a silhouette is a dark cut-out of the
 * pixel art: no painted art is fetched for it; fx: live, the weapon's enchant and the relic's jewel turning, ~30 fps
 * while the canvas is on the page). */
export function portrait(look, w, h, opts = {}) {
  const c = makeCanvas(w * 2, h * 2);
  c.style.width = w + 'px'; c.style.height = h + 'px';
  const paint = (t = null) => {
    const img = heroCanvas(look, opts.silhouette ? 2 : HDK);
    if (!img) return;
    const x = c.getContext('2d'), top = img.headTop - 14 * img.hd, foot = img.feet + 4 * img.hd, srcH = (opts.bust ? (foot - top) * 0.55 : foot - top);
    const k = Math.min(c.height / srcH, c.width / (img.width * 0.42)), dw = img.width * k;
    x.setTransform(1, 0, 0, 1, 0, 0); // painted again when the HD art lands: never stack the flip
    x.clearRect(0, 0, c.width, c.height);
    x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
    if (opts.flip) { x.translate(c.width, 0); x.scale(-1, 1); }
    const x0 = c.width / 2 - dw / 2, y0 = (opts.bust ? 0 : c.height - foot * k) - (opts.bust ? top * k : 0), ak = img.width / FRAME_W * k;
    const fxo = { size: 1.45, gemSize: 11, seed: 5, dpr: 1 };
    const map = (ax, ay) => [x0 + ax * ak, y0 + ay * ak];
    if (t !== null && img.pieces && look.gem) drawHeroFx(x, img, look, t, map, ak, 'back', fxo);
    x.drawImage(img, x0, y0, dw, img.height * k);
    if (t !== null && img.pieces) drawHeroFx(x, img, look, t, map, ak, 'front', fxo);
    if (opts.silhouette) {
      x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-in';
      const g = x.createLinearGradient(0, 0, 0, c.height); g.addColorStop(0, '#24345a'); g.addColorStop(0.6, '#111a32'); g.addColorStop(1, '#070b16');
      x.fillStyle = g; x.fillRect(0, 0, c.width, c.height); x.globalCompositeOperation = 'source-over';
    }
    return img;
  };
  if (heroArtReady(look.cls)) paint(); else loadHeroArt(look.cls).then(() => paint()).catch(() => {});
  if (!opts.silhouette && !heroHDReady(look)) loadHeroHD(look).then(() => paint()).catch(() => {});
  if (opts.fx && !opts.silhouette) live(c, (t) => paint(t), look);
  return c;
}
/** Repaint a portrait with its gear effects about 30 times a second while it is on the page (and stop for good once it
 * has left it, if it never arrives, or once its painted art is in and nothing on it moves: plain gear). */
function live(c, paint, look) {
  if (look.gem) loadGemArt();
  const t0 = performance.now(), still = !look.gem && !look.wRef && !look.oRef;
  let last = 0, seen = false;
  const tick = (now) => {
    if (c.isConnected) seen = true;
    else if (seen || now - t0 > 6000) return;
    if (now - last >= 32 && c.isConnected) {
      last = now;
      const img = paint((now - t0) / 1000);
      if (still && img?.hdArt && !img.stopgap && !img.pieces?.some((p) => p.rarity >= 2)) return;
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
export const heroPortrait = (id, w, h, opts) => portrait(heroBaseLook(HERO_BY_ID[id]), w, h, opts);
export async function preloadClasses(classes) { await Promise.all([...new Set(classes)].map((c) => loadHeroArt(c).catch(() => {}))); }
