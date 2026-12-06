// The Bastion (Fantasica's "My Page"): the squad before the Riftgate, the next stage, Rift Seals, auto-battle, the Works
// and quick rewards.
import { D, save } from '../state.js';
import { el, escapeHtml, fmt, timeLeft } from '../core/util.js';
import { LEVELS } from '../data/campaign.js';
import { regionOf } from '../meta/progress.js';
import { show, toast, refresh, switchEl } from './app.js';
import { portrait } from './portrait.js';
import { unitDef } from '../meta/power.js';
import { playStage } from './battle.js';
import { seals, nextSeal, SEAL_MAX } from '../meta/seals.js';
import { actOf } from '../data/campaign.js';
import { loginReady, claimLogin, hourlyReady, claimHourly, HOURLY_CAP, LOGIN } from '../meta/rewards.js';
import { sfx, playMusic } from '../core/audio.js';
import { initAudio } from '../core/audio.js';
import { badges } from '../meta/badges.js';

export function render(root) {
  const s = D.save, n = Math.min(s.frontier, LEVELS.length), L = LEVELS[n - 1], R = regionOf(n), done = s.frontier > LEVELS.length;
  playMusic('hymn_of_the_abyss', 0.5);
  root.innerHTML = `<div class="hub">
    <div class="hub-stage"><div class="hub-logo"><img src="assets/ui/logo.webp" alt="VELSCOUR"><div class="logo-sub">DEFENSE</div></div>
      <div class="hub-floor"></div><div class="hub-heroes" title="Your squad"></div>
      <div class="hub-cta"><button class="btn cta" data-k="go"><span class="cta-main">${done ? 'Campaign' : `Battle · Stage ${n}`}</span><span class="cta-sub">${escapeHtml(done ? 'Replay any stage for more stars' : L.name)}</span></button></div></div>
    <div class="hub-side">
      <div class="panel next-card">
        <div class="dim cinzel nc-where">${done ? 'The campaign is won' : `<span class="nc-act">${escapeHtml(actOf(n).name)} · </span>${escapeHtml(R.name)} · Stage ${n}`}</div>
        <div class="stage-name">${escapeHtml(done ? 'Hold the Riftgate' : L.name)}</div>
        <div class="waves">${done ? 'Replay any stage for more stars' : `Waves ${L.wave0 + 1}-${L.wave0 + L.waves}`} · best wave ${s.stats.bestWave}</div>
        <button class="btn" data-k="map">Campaign map ▸</button>
      </div>
      <div class="panel">
        <div class="toggle"><span>Auto-battle<br><small class="dim">deploys, empowers, builds</small></span><span data-k="ab"></span></div>
        <div class="toggle"><span>Rift Seals <b data-k="seals"></b><br><small class="dim" data-k="sealnext"></small></span></div>
      </div>
      <div class="mini-rewards">
        <button class="btn" data-k="modes">∞<span><b>Modes</b><small>endless &amp; challenges</small></span></button>
        <button class="btn ${badges(s).works ? 'dot' : ''}" data-k="works">⚒<span><b>Works</b><small>permanent upgrades</small></span></button>
        <button class="btn ${loginReady(s) ? 'dot' : ''}" data-k="login">🎁<span><b>Daily</b><small>${loginReady(s) ? LOGIN[s.daily.day % 7].label : 'claimed today'}</small></span></button>
        <button class="btn ${hourlyReady(s).hours >= 1 ? 'dot' : ''}" data-k="hourly">⏳<span><b>Bounty</b><small data-k="hb"></small></span></button>
      </div>
    </div></div>`;
  lineUp(root, s);
  const onResize = () => { if (!root.isConnected) return removeEventListener('resize', onResize); lineUp(root, s); };
  addEventListener('resize', onResize);
  const hb = root.querySelector('[data-k=hb]'), upd = () => { const h = hourlyReady(s); hb.textContent = h.hours >= HOURLY_CAP ? 'full!' : `${fmt(h.gold)}◉ ${h.shards}◆`; };
  upd();
  root.querySelector('[data-k=go]').onclick = () => { initAudio(); sfx('gate_open', 0.6); if (done) show('campaign'); else playStage(n); };
  root.querySelector('[data-k=map]').onclick = () => { sfx('door_open', 0.4); show('campaign'); };
  root.querySelector('.hub-heroes').onclick = () => { sfx('door_open', 0.4); show('squad'); };
  root.querySelector('[data-k=ab]').appendChild(switchEl(s.settings.autoBattle, (v) => { s.settings.autoBattle = v; save(); }));
  const sl = () => { const k = seals(s); root.querySelector('[data-k=seals]').textContent = `${k}/${SEAL_MAX}`; root.querySelector('[data-k=sealnext]').textContent = k >= SEAL_MAX ? 'full: every battle pays in full' : `next in ${timeLeft(nextSeal(s))} · a battle without one pays a seventh`; };
  sl(); const st = setInterval(() => root.isConnected ? sl() : clearInterval(st), 1000);
  root.querySelector('[data-k=modes]').onclick = () => { sfx('door_open', 0.4); show('modes'); };
  root.querySelector('[data-k=works]').onclick = () => { sfx('door_open', 0.4); show('works'); };
  root.querySelector('[data-k=login]').onclick = () => { const r = claimLogin(s); if (r) { sfx('chest_open', 0.7); toast(`Day ${s.daily.day}: ${r.label}`); save(); refresh(); } else show('rewards'); };
  root.querySelector('[data-k=hourly]').onclick = () => { const r = claimHourly(s); if (r) { sfx('chest_open', 0.6); toast(`Bounty: +${fmt(r.gold)} gold, +${r.shards} shards`); save(); refresh(); } else toast('The bounty is still gathering'); };
}

/** The squad before the rift, as large as the stage allows between the logo and the call to battle; the outer heroes
 * stand a step back, everyone turned towards the middle. */
function lineUp(root, s) {
  const stage = root.querySelector('.hub-stage'), box = root.querySelector('.hub-heroes'), ids = s.squad.filter((id) => s.cards['h:' + id]?.n > 0).slice(0, 7);
  if (!stage || !ids.length) return;
  const r = stage.getBoundingClientRect(), logo = root.querySelector('.hub-logo').getBoundingClientRect(), cta = root.querySelector('.hub-cta').getBoundingClientRect();
  // a logo tucked in the corner (short screens) leaves the middle free to the top
  const bottom = r.bottom - cta.top + 2, top = logo.right < r.left + r.width * 0.3 ? 6 : logo.bottom - r.top - (r.height > 420 ? 26 : 8), n = ids.length;
  const H = Math.round(Math.max(90, Math.min(r.height - bottom - top, 560, r.width * 0.94 / (n * 0.4 + 0.16))));
  box.style.bottom = bottom + 'px'; box.innerHTML = '';
  root.querySelector('.hub-floor').style.bottom = Math.round(bottom - 50) + 'px';
  const mid = (n - 1) / 2;
  ids.forEach((id, i) => {
    const d = Math.abs(i - mid), k = 1 - Math.min(0.24, d * 0.07), h = Math.round(H * k), c = portrait(unitDef(id, s).look, Math.round(h * 0.55), h, { flip: i > mid });
    c.style.margin = `0 ${-Math.round(H * 0.075)}px ${Math.round(d * H * 0.035)}px`; c.style.zIndex = 10 - Math.ceil(d);
    box.appendChild(c);
  });
}
