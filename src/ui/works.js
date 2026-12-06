// The Bastion Works: permanent upgrades to every battle, bought with gold (the Commander's own choice: auto-play only
// upgrades heroes).
import { D, save } from '../state.js';
import { el, fmt } from '../core/util.js';
import { RESEARCH, researchCost, buyResearch } from '../meta/research.js';
import { toast, refresh } from './app.js';
import { sfx } from '../core/audio.js';

export function render(root) {
  const s = D.save;
  root.innerHTML = `<div class="dim wk-intro">Permanent. In battle, Valor buys Empowers and the War Drums, Heart Ward and Rally Standard, and those end with the battle.</div><div class="cards wks" data-k="g"></div>`;
  const g = root.querySelector('[data-k=g]');
  for (const [k, r] of Object.entries(RESEARCH)) {
    const lvl = s.research[k] || 0, c = researchCost(k, lvl), max = lvl >= r.max, can = !max && s.gold >= c;
    const box = el('div', 'panel');
    box.className = 'panel wk';
    box.innerHTML = `<div class="row wk-head"><b class="cinzel">${r.icon} ${r.name}</b><span class="dim">${lvl}/${r.max}</span></div>
      <div class="dim wk-desc">${r.text} per level</div><div class="quest wk-bar"><div class="prog"><div class="pbar"><i style="width:${lvl / r.max * 100}%"></i></div></div></div>`;
    const b = el('button', 'btn wk-btn ' + (can ? 'green dot' : ''), max ? 'Complete' : `Build · ${fmt(c)}◉`);
    b.disabled = !can;
    b.onclick = () => { if (buyResearch(s, k)) { sfx('rock_wall', 0.5); toast(`${r.name} ${lvl + 1}`); save(); refresh(); } };
    box.appendChild(b);
    g.appendChild(box);
  }
}
