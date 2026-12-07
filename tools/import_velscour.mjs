// Copies the VELSCOUR art and sound this game uses from a checkout of the main game (github.com/Agilancer/velscour)
// into this repo's assets/, so the game runs on its own. Only what the code can load is copied:
//   ui        the icon and the logo
//   gear      each class's Grim Nocturne armor frame + mask and its 512x768 high-res frames (hd/NN.webp), the
//             enclosed helmets and the martial classes' helmets, each with its high-res atlas  (src/art/heroart.js)
//   held      the held-gear index and each class's weapon and off-hand sets, and their 4x renderings (held/hd/)
//   enemies   enemies.json and the sheets the art index's 690 monsters are cut from       (src/art/monsterart.js)
//   gems      the replacements atlas (relic gems)                                         (src/cards/cardart.js)
//   props3d   the Blender-built props the field uses: the Heart's crystal, rift tears, ward crystals, totems
//             (props3d.json and each prop named in src/art/props3d.js PROPS)
//   summons   the summoned allies' sheets (pets/catalog.json and each sheet in src/art/summons.js SHEETS): the
//             Necromancer's skeletons, the Totem Master's storm totem, ravens, dragons, the Works' banner and drum
//   tiles     the floor/prop packs of every region theme                                  (src/art/terrain.js THEMES)
//   audio     every sample, music and ambience bed named in src/, the harpsichord keys    (src/core/audio.js)
// Run tools/art_index.mjs first when the main game has new classes, finishes, held designs or monsters.
//   node tools/import_velscour.mjs <velscour checkout> [--dry]      (--dry lists what would be copied)
import { readFileSync, readdirSync, existsSync, mkdirSync, copyFileSync, statSync } from 'fs';
import { dirname, join, resolve } from 'path';
import { fileURLToPath } from 'url';

const here = dirname(fileURLToPath(import.meta.url)), root = resolve(here, '..');
const src = process.argv[2], dry = process.argv.includes('--dry');
if (!src || !existsSync(join(src, 'assets'))) { console.error('usage: node tools/import_velscour.mjs <velscour checkout> [--dry]'); process.exit(1); }
const vel = resolve(src), A = (p) => join(vel, p), json = (p) => JSON.parse(readFileSync(A(p), 'utf8'));
const art = JSON.parse(readFileSync(join(root, 'data/art_index.json'), 'utf8'));
const files = new Set(), missing = [];
const want = (p) => (existsSync(A(p)) ? files.add(p) : missing.push(p));

// ui
want('assets/ui/logo.webp');  // the icon is Defense's own: assets/icon/ (tools/make_icon.py)
// gear: armor frames per class, the helmets
for (const cls of Object.keys(art.classes)) {
  for (const f of ['gear.json', 'armor.webp', 'armor_mask.png']) want(`assets/sprites/gear/${cls}/${f}`);
  for (let i = 1; i <= art.gear[cls].armor; i++) want(`assets/sprites/gear/${cls}/hd/${String(i).padStart(2, '0')}.webp`);
}
for (const d of ['helmets', 'helmets_martial']) for (const f of ['index.json', 'atlas.webp', 'atlas_hd.webp', 'placements.json']) want(`assets/sprites/gear/${d}/${f}`);
// held gear: the index (fists) and every set a class or a card uses
want('assets/sprites/held/index.json');
const sets = new Set([...Object.values(art.classes).flatMap((c) => [c.weapon, c.offhand]), ...Object.keys(art.held)].filter(Boolean));
want('assets/sprites/held/hd/index.json');
const hdIndex = json('assets/sprites/held/hd/index.json');
for (const s of sets) {
  want(`assets/sprites/held/${s}.json`); want(`assets/sprites/held/${s}.webp`);
  if (hdIndex.sets[s]) for (const r of new Set(art.held[s].designs.map((d) => d[1]))) { want(`assets/sprites/held/hd/${s}_${r}.webp`); want(`assets/sprites/held/hd/${s}_${r}.png`); }
}
// monsters: the sheets the art index cuts them from
const enemies = json('assets/sprites/enemies/enemies.json');
want('assets/sprites/enemies/enemies.json');
for (const sh of new Set(art.monsters.map((m) => m.sheet))) enemies[sh] ? want('assets/sprites/enemies/' + enemies[sh].file) : missing.push('enemies.json sheet ' + sh);
// relic gems
want('assets/sprites/replacements/atlas.json'); want('assets/sprites/replacements/atlas.webp');
// 3D props and summons (their modules name what the field draws)
const { PROPS } = await import('../src/art/props3d.js'), { SHEETS: PET_SHEETS } = await import('../src/art/summons.js');
want('assets/sprites/props3d.json');
for (const id of PROPS) want(`assets/sprites/props3d/${id}.webp`);
want('assets/sprites/pets/catalog.json');
for (const sh of PET_SHEETS) want(`assets/sprites/pets/${sh}.webp`);
// tiles: every region theme's pack
const { THEMES } = await import('../src/art/terrain.js');
for (const T of Object.values(THEMES)) {
  if (T.town) for (const f of ['town.json', 'ground.webp', 'objects.webp']) want('assets/tiles/town/' + f);
  else if (T.sand) for (const f of ['pack.json', 'floor.webp', 'scatter.webp', 'tree.webp']) want('assets/tiles/sea_of_sand/' + f);
  else {
    for (const f of ['pack.json', 'floors.webp', 'scatter.webp']) want(`assets/tiles/${T.pack}/${f}`);
    for (const e of T.packs || []) for (const f of ['pack.json', 'floors.webp']) want(`assets/tiles/${e}/${f}`);
    if (T.scatter) for (const f of ['pack.json', 'scatter.webp']) want(`assets/tiles/${T.scatter}/${f}`);
    if (T.trees) for (const f of ['trees.json', 'trees.webp']) want(`assets/tiles/${T.pack}/${f}`);
  }
}
// sound: any string literal or object key in src/ that names a sample (and its _1.._n variants), a song or an
// ambience bed (keys: audio.js VARIANTS preloads samples no sfx() call names, like torch_impact)
const words = new Set();
const walk = (d) => {
  for (const e of readdirSync(d)) {
    const p = join(d, e);
    if (statSync(p).isDirectory()) walk(p);
    else if (p.endsWith('.js')) for (const m of readFileSync(p, 'utf8').matchAll(/['`]([a-z][a-z0-9_]*)['`]|\b([a-z][a-z0-9_]*)\s*:/g)) words.add(m[1] || m[2]);
  }
};
walk(join(root, 'src'));
const VAR = /^(.*?)(?:_\d+)?\.mp3$/;
for (const dir of ['assets/audio/sfx', 'assets/audio/music', 'assets/audio/amb']) {
  for (const f of readdirSync(A(dir))) { const m = f.match(VAR); if (m && (words.has(m[1]) || words.has(f.slice(0, -4)))) files.add(`${dir}/${f}`); }
}
for (let k = 36; k <= 96; k++) want(`assets/audio/inst/harpsichord/held/${k}.mp3`);

// copy
let bytes = 0;
for (const p of [...files].sort()) {
  bytes += statSync(A(p)).size;
  if (dry) { console.log(p); continue; }
  mkdirSync(dirname(join(root, p)), { recursive: true });
  copyFileSync(A(p), join(root, p));
}
console.log(`${dry ? 'would copy' : 'copied'} ${files.size} files, ${(bytes / 1048576).toFixed(1)} MB, from ${vel}`);
if (missing.length) { console.log(`MISSING in the checkout (${missing.length}):\n  ` + missing.join('\n  ')); process.exitCode = 1; }
