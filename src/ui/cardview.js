// A card in the DOM: its face (rendered lazily when it scrolls into view), a foil sheen and a tilt that follows the pointer.
import { el, escapeHtml } from '../core/util.js';
import { renderCard, ensureCardArt } from '../cards/cardart.js';
import { RARITIES } from '../data/kits.js';
import { ART } from '../core/assets.js';
import { heroBaseLook } from '../data/heroes.js';
import { portrait } from './portrait.js';
import { KIT } from './kit.js';

const LOCK = `<img class="lk-lock" src="${KIT}icons/locked.webp" alt="" draggable="false">`;

let io = null;
const pending = new WeakMap();
function observer() {
  if (io) return io;
  io = new IntersectionObserver((ents) => { for (const e of ents) if (e.isIntersecting) { io.unobserve(e.target); pending.get(e.target)?.(); } }, { rootMargin: '200px' });
  return io;
}
/** opts: { entry, stats, scale, owned, onClick, count, isNew, dot, selected } */
export function cardView(card, opts = {}) {
  const v = el('div', 'cardv' + (opts.entry?.foil || card.rarity >= 4 ? ' foil' : '') + (opts.owned === false ? ' unowned' : '') + (opts.dot ? ' dot' : ''));
  const inner = el('div', 'inner');
  v.appendChild(inner);
  inner.innerHTML = '<div class="shine"></div><div class="glare"></div>' + (opts.owned === false ? LOCK : '');
  const paint = async () => {
    await ensureCardArt(card, (opts.scale || 0.34) >= 0.45, opts.entry).catch(() => {});
    const c = renderCard(card, opts.entry, opts.scale || 0.34, opts.stats);
    const img = el('canvas'); img.width = c.width; img.height = c.height; img.getContext('2d').drawImage(c, 0, 0);
    inner.prepend(img);
  };
  pending.set(v, paint); observer().observe(v);
  if (opts.count > 1) v.insertAdjacentHTML('beforeend', `<span class="count">×${opts.count}</span>`);
  if (opts.isNew) v.insertAdjacentHTML('beforeend', '<span class="newtag">NEW</span>');
  if (opts.selected) v.insertAdjacentHTML('beforeend', '<span class="sel"></span>');
  tilt(v, inner);
  if (opts.onClick) v.onclick = opts.onClick;
  return v;
}
export function tilt(v, inner, max = 14) {
  v.addEventListener('pointermove', (e) => {
    const r = v.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    inner.style.transform = `rotateY(${(x - 0.5) * max * 2}deg) rotateX(${(0.5 - y) * max * 2}deg) scale(1.04)`;
    v.style.setProperty('--mx', (x * 100).toFixed(1) + '%'); v.style.setProperty('--my', (y * 100).toFixed(1) + '%');
  });
  v.addEventListener('pointerleave', () => { inner.style.transform = ''; });
}
/** A hero not recruited yet: a dark frame with their silhouette, a lock, the name and rarity dimmed. */
export function lockedView(card, opts = {}) {
  const v = el('div', 'cardv locked');
  v.style.setProperty('--rc', RARITIES[card.rarity].color);
  v.innerHTML = `<div class="inner"><div class="lk-art"></div>${LOCK}<div class="lk-plate"><b>${escapeHtml(card.name)}</b>
    <small>${RARITIES[card.rarity].name} ${escapeHtml(card.cls ? ART.classes[card.cls].name : '')}</small></div></div>`;
  pending.set(v, () => {
    const box = v.querySelector('.lk-art'), r = box.getBoundingClientRect();
    box.appendChild(portrait(heroBaseLook(card.hero), Math.max(40, Math.round(r.width)), Math.max(60, Math.round(r.height)), { silhouette: true }));
  });
  observer().observe(v);
  if (opts.onClick) v.onclick = opts.onClick;
  return v;
}
/** The face scale for the big grids (cells clamp(140px, 12.5vw, 210px) wide): the painted art from ~180 device px. */
export const bigScale = () => (Math.min(210, Math.max(140, innerWidth * 0.125)) * Math.min(2, devicePixelRatio || 1) >= 180 ? 0.5 : 0.34);
