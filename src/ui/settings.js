// Settings: sound, story scenes, damage numbers, the outlines on the field, full screen and the save.
import { D, save, resetSave } from '../state.js';
import { el } from '../core/util.js';
import { applyVolumes, sfx } from '../core/audio.js';

const HERO_LINES = [['purple', 'Purple'], ['blue', 'Blue'], ['green', 'Green'], ['rarity', 'Rarity'], ['off', 'None']];
import { modal, show, switchEl } from './app.js';
import { landscape } from './title.js';

export function render(root) {
  const s = D.save.settings;
  root.innerHTML = `<div class="panel settings-panel" style="max-width:560px">
    <div class="toggle"><span>Sound effects</span><input type="range" min="0" max="1" step="0.05" value="${s.sfx}" data-k="sfx"></div>
    <div class="toggle"><span>Music & ambience</span><input type="range" min="0" max="1" step="0.05" value="${s.music}" data-k="music"></div>
    <div class="toggle"><span>Skip story scenes</span><span data-k="skip"></span></div>
    <div class="toggle"><span>Damage numbers</span><span data-k="nums"></span></div>
    <div class="toggle"><span>Hero outline<br><small class="dim">round your heroes and their summons on the field</small></span><span class="swatches" data-k="hline"></span></div>
    <div class="toggle"><span>Enemy outline <small class="dim">(red)</small></span><span data-k="fline"></span></div>
    ${document.documentElement.requestFullscreen ? '<div class="toggle"><span>Full screen<br><small class="dim">phones open full screen and held sideways when the game starts</small></span><span data-k="fs"></span></div>' : ''}
    <div class="row" style="margin-top:12px"><button class="btn red" data-k="reset">Reset Defense save</button></div>
    <p class="dim" style="font-size:12px">VELSCOUR DEFENSE keeps its save in this browser (it never touches a VELSCOUR hero's save). No purchases exist in this game.</p></div>`;
  for (const k of ['sfx', 'music']) root.querySelector(`[data-k=${k}]`).oninput = (e) => { s[k] = +e.target.value; applyVolumes(); save(); };
  root.querySelector('[data-k=skip]').appendChild(switchEl(s.skipDialogs, (v) => { s.skipDialogs = v; save(); }));
  root.querySelector('[data-k=nums]').appendChild(switchEl(s.numbers !== false, (v) => { s.numbers = v; save(); }));
  // the hero outline: purple (the default), blue, green, each hero's rarity, or none
  const hl = root.querySelector('[data-k=hline]');
  for (const [k, name] of HERO_LINES) {
    const b = el('button', 'swatch sw-' + k + (s.heroOutline === k ? ' on' : ''));
    b.title = name; b.setAttribute('aria-label', name + ' outline'); b.innerHTML = `<i></i><span>${name}</span>`;
    b.onclick = () => { s.heroOutline = k; save(); hl.querySelectorAll('.swatch').forEach((x) => x.classList.toggle('on', x === b)); sfx('lock_unlock', 0.3); };
    hl.appendChild(b);
  }
  root.querySelector('[data-k=fline]').appendChild(switchEl(s.foeOutline !== false, (v) => { s.foeOutline = v; save(); }));
  root.querySelector('[data-k=fs]')?.appendChild(switchEl(!!document.fullscreenElement, (v) => {
    s.fullscreen = v; save();
    if (v) landscape(); else if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  }));
  root.querySelector('[data-k=reset]').onclick = () => modal('<h2>Reset VELSCOUR DEFENSE?</h2><p>Every card, stage and reward here starts over.</p>',
    [{ label: 'Cancel', cls: 'ghost' }, { label: 'Reset', cls: 'red', fn: () => { resetSave(); show('hub'); } }]);
}
