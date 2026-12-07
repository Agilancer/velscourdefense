// The title screen: the logo over the turning Riftgate, the squad's first four standing guard on either side, motes
// rising, and one tap to begin. That tap is the gesture the browser wants before it lets the game play sound, go full
// screen and hold the phone in landscape (where the browser allows: Android Chrome, not iOS Safari).
import { D } from '../state.js';
import { el, escapeHtml } from '../core/util.js';
import { LEVELS, actOf } from '../data/campaign.js';
import { regionOf } from '../meta/progress.js';
import { unitDef } from '../meta/power.js';
import { portrait } from './portrait.js';
import { show } from './app.js';
import { initAudio, sfx } from '../core/audio.js';

export const full = true;

export function render(root) {
  const s = D.save, n = Math.min(s.frontier, LEVELS.length), fresh = n <= 1 && !Object.keys(s.progress || {}).length;
  const where = s.frontier > LEVELS.length ? 'The campaign is won · replay any stage' : `${actOf(n).name.split(':')[0]} · ${regionOf(n).name} · Stage ${n}`;
  root.classList.add('title-screen');
  root.innerHTML = `<div class="ts-glow"></div><div class="ts-side ts-l"></div><div class="ts-side ts-r"></div><div class="ts-motes"></div><div class="ts-fog"></div>
    <div class="ts-mid"><div class="ts-logo"><img src="assets/ui/logo.webp" alt="VELSCOUR" draggable="false"><div class="logo-sub">DEFENSE</div></div>
      <div class="ts-tag">Hold the line for the Bastion Heart</div></div>
    <button class="ts-start"><span class="ts-tap"><i></i><b>${D.touch ? 'Tap' : 'Click'} to begin</b><i></i></span>
      <span class="ts-cont">${fresh ? 'A card tower defense in the world of VELSCOUR' : 'Continue · ' + escapeHtml(where)}</span></button>
    <div class="ts-foot"><span>Free to play · no purchases, ever</span></div>`;
  const motes = root.querySelector('.ts-motes');
  for (let i = 0; i < 26; i++) {
    const m = el('i');
    m.style.cssText = `left:${(4 + Math.random() * 92).toFixed(1)}%;--d:${(5 + Math.random() * 7).toFixed(1)}s;--w:${(Math.random() * 40 - 20).toFixed(0)}px;animation-delay:-${(Math.random() * 12).toFixed(1)}s;--s:${(0.5 + Math.random()).toFixed(2)}`;
    motes.appendChild(m);
  }
  guard(root, s);
  const onResize = () => { if (!root.isConnected) return removeEventListener('resize', onResize); guard(root, s); };
  addEventListener('resize', onResize);
  let gone = false;
  const go = (e) => {
    if (gone || e?.target?.closest?.('a')) return;
    gone = true; removeEventListener('keydown', key);
    initAudio(); sfx('gate_open', 0.6);
    if (D.touch) landscape();
    root.classList.add('leaving');
    setTimeout(() => show('hub'), 380);
  };
  const key = (e) => { if (!root.isConnected) return removeEventListener('keydown', key); if (e.key === 'Enter' || e.key === ' ') go(e); };
  root.addEventListener('click', go);
  addEventListener('keydown', key);
}

/** The squad's first four: the leaders large at the front, the next two a step behind and darker, all facing in. */
function guard(root, s) {
  const ids = s.squad.filter((id) => s.cards['h:' + id]?.n > 0).slice(0, 4), H = innerHeight, W = innerWidth;
  const front = Math.round(Math.min(H * 0.88, 760, W * 0.42)), back = Math.round(front * 0.8);
  const L = root.querySelector('.ts-l'), R = root.querySelector('.ts-r');
  L.innerHTML = ''; R.innerHTML = ''; root.style.setProperty('--tuck', Math.round(front * 0.26) + 'px');
  ids.forEach((id, i) => {
    const big = i < 2, h = big ? front : back, c = portrait(unitDef(id, s).look, Math.round(h * 0.62), h, { flip: i % 2 === 1, fx: true });
    c.className = big ? 'ts-front' : 'ts-back';
    (i % 2 ? R : L).appendChild(c);
  });
}

/** Full screen and held sideways, where the browser lets a page ask (a refusal changes nothing: the overlay still asks
 * the player to turn the phone). Settings can turn it off. */
export async function landscape() {
  if (D.save.settings.fullscreen === false) return;
  const de = document.documentElement;
  try { if (!document.fullscreenElement && de.requestFullscreen) await de.requestFullscreen({ navigationUI: 'hide' }); } catch { /* not allowed here */ }
  try { await screen.orientation?.lock?.('landscape'); } catch { /* iOS and desktops can't lock */ }
}
