// The Bellmourn interface kit in Defense blue (assets/ui/kit/, made by tools/uikit_blue.py): icons, spell glyphs and gems
// as <img> html, the skill glyphs, and a watcher that turns the currency and menu glyphs written all over the UI
// (◉ ◆ ✧ 🎟 ⛬ ⚔ 🛡 ...) into the kit's painted icons, wherever they land (innerHTML, textContent, toasts).
export const KIT = 'assets/ui/kit/';
const img = (path, cls) => `<img class="${cls || 'ki'}" src="${KIT}${path}.webp" alt="" draggable="false">`;
export const icon = (n, cls) => img('icons/' + n, cls);
export const spell = (n, cls) => img('spells/' + n, cls);
export const good = (n, cls) => img('goods/' + n, cls);

// each kit's skill as a spell glyph from the kit (the schools keep their colours: magic is content, not chrome)
export const SKILL_GLYPH = {
  dawnbreak: 'sanctuary', volley: 'thorns', meteor: 'meteor', legion: 'spikes', whirlwind: 'blades', dive: 'comet',
  thundertotem: 'staticfield', obliterate: 'shatter', supernova: 'well', murder: 'plague', crescendo: 'empower',
  jellywall: 'aegis', eclipse: 'crescent', phalanx: 'lance', wyrmfire: 'wyrm', cannonade: 'bomb', palms: 'turn',
  knives: 'missiles', cuts: 'stormstep',
};
export const skillGlyph = (id, cls) => spell(SKILL_GLYPH[id] || 'rune', cls);
export const skillGlyphSrc = (id) => `${KIT}spells/${SKILL_GLYPH[id] || 'rune'}.webp`;

// glyph -> [folder, name, css class]; currencies keep their own class so they can be tinted or sized apart
const GLYPHS = {
  '◉': ['icons', 'gold', 'cg gold'], '◆': ['goods', 'gem_sapphire_3', 'cg shard'], '✧': ['goods', 'gem_amethyst_3', 'cg essence'],
  '🎟': ['icons', 'quest', 'cg ticket'], '⛬': ['spells', 'rune', 'cg seal'],
  '🏰': ['icons', 'home', 'cg'], '⚔': ['icons', 'role_dps', 'cg'], '🛡': ['icons', 'guard', 'cg'], '🂠': ['icons', 'book', 'cg'],
  '🎁': ['icons', 'sort', 'cg'], '⚒': ['goods', 'iron', 'cg'], '⏳': ['spells', 'stillness', 'cg'], '⚙': ['icons', 'settings', 'cg'],
  '∞': ['icons', 'rotate', 'cg'],
};
const RX = new RegExp('(' + Object.keys(GLYPHS).join('|') + ')', 'u');
const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT', 'TITLE', 'OPTION']);
function glyphNode(ch) {
  const [dir, n, cls] = GLYPHS[ch], i = document.createElement('img');
  i.className = cls; i.src = KIT + dir + '/' + n + '.webp'; i.alt = ch; i.draggable = false;
  return i;
}
function fixText(t) {
  const p = t.parentNode;
  if (!p || SKIP.has(p.nodeName) || !RX.test(t.data)) return;
  const parts = t.data.split(RX), f = document.createDocumentFragment();
  for (const s of parts) if (s) f.appendChild(GLYPHS[s] ? glyphNode(s) : document.createTextNode(s));
  p.replaceChild(f, t);
}
function sweep(n) {
  if (n.nodeType === 3) return fixText(n);
  if (n.nodeType !== 1 || SKIP.has(n.nodeName)) return;
  const w = document.createTreeWalker(n, NodeFilter.SHOW_TEXT), list = [];
  for (let t = w.nextNode(); t; t = w.nextNode()) if (RX.test(t.data)) list.push(t);
  for (const t of list) fixText(t);
}
let watching = false;
export function watchGlyphs(root = document.body) {
  if (watching) return; watching = true;
  sweep(root);
  new MutationObserver((ms) => {
    for (const m of ms) {
      if (m.type === 'characterData') fixText(m.target);
      else for (const n of m.addedNodes) sweep(n);
    }
  }).observe(root, { childList: true, subtree: true, characterData: true });
}
