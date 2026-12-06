// The squad: up to 10 heroes you can deploy in battle (in tray order). Auto-pick builds a balanced, strong one.
import { D, save } from '../state.js';
import { el, escapeHtml, fmt } from '../core/util.js';
import { CARDS } from '../data/cards.js';
import { KITS } from '../data/kits.js';
import { unitDef, ownedHeroes } from '../meta/power.js';
import { heroDot } from '../meta/badges.js';
import { SQUAD_MAX } from '../meta/progress.js';
import { pickSquad, upgradeCharacters } from '../meta/autopilot.js';
import { show, toast, refresh } from './app.js';
import { cardView, bigScale } from './cardview.js';
import { sfx } from '../core/audio.js';

export function render(root) {
  const s = D.save, inSq = s.squad.filter((id) => s.cards['h:' + id]?.n > 0), scale = bigScale();
  root.innerHTML = `<div class="sq-head"><div><b class="cinzel sq-title">Squad ${inSq.length}/${SQUAD_MAX}</b>
    <div class="dim" style="font-size:13px">Tap to add or remove. The tray in battle follows this order. Heroes are towers: short-range fighters hit hard beside the road, the rest reach far.</div></div>
    <div class="row"><button class="btn" data-k="auto">Auto-pick</button><button class="btn green" data-k="up">Auto-upgrade squad</button></div></div>
    <div class="cards big" data-k="sq"></div><h3 class="cinzel sec-h" data-k="bh">Bench</h3><div class="cards big" data-k="bench"></div>`;
  const sq = root.querySelector('[data-k=sq]'), bench = root.querySelector('[data-k=bench]');
  const tile = (id, slot) => {
    const d = unitDef(id, s), c = CARDS['h:' + id], t = el('div', 'sq-tile');
    t.appendChild(cardView(c, { entry: { ...s.cards['h:' + id], look: d.look }, stats: d, scale, dot: heroDot(s, id), onClick: () => {
      if (slot) s.squad = s.squad.filter((x) => x !== id);
      else if (s.squad.length < SQUAD_MAX) s.squad.push(id); else { toast(`The squad is full (${SQUAD_MAX})`); return; }
      sfx('lock_unlock', 0.4); save(); refresh();
    } }));
    t.insertAdjacentHTML('beforeend', `<div class="sq-cap">${slot ? `<span class="sq-n">${slot}</span>` : ''}<span class="sq-pw">⚔ ${fmt(d.power)}</span><span class="dim">${KITS[c.cls].range > 2 ? 'Reach' : 'Melee'}</span></div>`);
    const info = el('button', 'btn ghost sq-info', 'ⓘ'); info.title = 'Hero sheet';
    info.onclick = (e) => { e.stopPropagation(); show('hero', { id }); };
    t.querySelector('.sq-cap').appendChild(info);
    return t;
  };
  inSq.forEach((id, i) => sq.appendChild(tile(id, i + 1)));
  const rest = ownedHeroes(s).filter((id) => !s.squad.includes(id)).sort((a, b) => unitDef(b, s).power - unitDef(a, s).power);
  // the open places, framed, so the squad shows what it is missing
  for (let i = inSq.length; i < SQUAD_MAX; i++) {
    const e = el('div', 'sq-tile'), slot = el('div', 'sq-empty', `<span class="sq-n">${i + 1}</span><span class="plus">+</span><small>${rest.length ? 'Tap a hero on the bench' : 'Open slot'}</small>`);
    slot.onclick = () => { if (rest.length) root.querySelector('[data-k=bh]').scrollIntoView({ behavior: 'smooth', block: 'start' }); else toast('Every hero you own is in the squad: Rift Summons bring more'); };
    e.appendChild(slot); sq.appendChild(e);
  }
  for (const id of rest) bench.appendChild(tile(id, 0));
  if (!rest.length) bench.outerHTML = '<p class="dim bench-empty">Every hero you own is in the squad. More come from the story and from Rift Summons.</p>';
  root.querySelector('[data-k=auto]').onclick = () => { pickSquad(s); save(); toast('Squad picked'); refresh(); };
  root.querySelector('[data-k=up]').onclick = () => { const log = upgradeCharacters(s); save(); toast(log.length ? log.slice(0, 4).join(', ') : 'Nothing to upgrade right now'); refresh(); };
}
