# VELSCOUR DEFENSE

A second game in the VELSCOUR universe: a free-to-play (no purchases of any kind) character tower defense with
Rift Card packs, modelled on the mobile game **Fantasica** (Silicon Studio / DeNA Mobage, 2011-2018) and drawn in
VELSCOUR's isometric pixel art. It is a game of its own, in its own repository (github.com/Agilancer/velscourdefense),
played at https://agilancer.github.io/velscourdefense/. Until December 2026 it lived in VELSCOUR's repository
(`defense/`, reached through the Riftgate in Herrington Hollow and a button on the title screen).

## Standalone, with VELSCOUR's art
- Its own page (`index.html`), stylesheet (`css/`), modules (`src/`), data (`data/`), tests (`tests/`) and tools
  (`tools/`). No build step and no dependencies; three.js (for the 3D packs) is vendored in `vendor/three/`.
- The **art and sound** are VELSCOUR's, copied into `assets/` by `node tools/import_velscour.mjs <velscour checkout>`:
  only the files the code can load (each class's armor frame and the helmets, each class's held weapon and off-hand
  sets, the monster sheets, the relic gems, the floor/prop packs of the region themes, three of its Blender props
  (`art/props3d.js` PROPS), the summon sheets the skills call up (`art/summons.js` SHEETS), the samples, songs and
  ambience beds the code names, the harpsichord keys). Never hand-edit them; re-import instead.
- The few things it needs from VELSCOUR's `src/data/` (class names and colours, the 69 palette finishes, each class's
  held-gear sets and design names, the 2,120 painted monsters, 400 of the Bard's 2,000 two-bar melodies) are
  snapshotted into `data/art_index.json` by `node tools/art_index.mjs <velscour checkout>`. The snapshot in the repo is
  from the 16-class VELSCOUR; re-running it against a newer VELSCOUR brings in its new classes (Monk, Rogue, Ninja in
  December 2026), which have no Defense heroes yet, so run the browser tests after any refresh.
- Its own save, `localStorage['velscour_defense_v1']`. GitHub Pages serves both games from agilancer.github.io, so a
  save made when Defense lived at /velscour/defense/ is still there at /velscourdefense/; VELSCOUR's
  `velscour_saves_v1` / `velscour_settings_v1` are never touched.

## The December 2026 overhaul (HD heroes, the blue kit, Act VI, packs that tear, spell effects)
- **Painted heroes.** Every hero is drawn from VELSCOUR's high-resolution painted armor (`gear/<cls>/hd/NN.webp`, 4x)
  with the Collection 06 gear, the painted helmets and the 34 high-resolution held-gear sets (`held/hd/`): 117 heroes
  in 19 classes, the Monk, Rogue and Ninja among them (`data/heroes2.js`). The baked three.js weapons are graded into
  the paintings on load (`paintMatch` in `art/heroart.js`: a third less saturation, a key light, a darker contour). On
  the field a hero is ~78 world px head to feet, stepped down once from the 4x art (`unitSprite` in `battle/render.js`).
- **The interface** wears the Bellmourn kit (from the bm repo) palette-swapped to moon-silver and sapphire
  (`tools/uikit_blue.py` -> `assets/ui/kit/`, `ui/kit.js`, `css/skin.css`): framed panels, kit buttons, spell glyphs.
- **Act VI, City State Phobos** (stages 301-360, six regions, 20 new battlefields, waves to 6,320): velscourtactics ground
  textures projected on the tiles and wrapped round the cliffs, hollowbound's Castle Velscour pieces on the field
  (`tools/import_worlds.py`, `art/terrain.js`), 590 Act VI monsters, Sable, Kaede and Ilo (docs/STORY.md).
- **Packs tear** (`cards/pack3d.js`): drag along the top seam and the strip peels off behind the finger (a Bezier
  ribbon from the hinge, bending in the shader), flops back if let go, rips free and flies; the cards spring out on
  damped springs and every tap reveals one (taps while it opens are kept). A tap alone tears it for you; foil crackle,
  crinkle and whoosh are made from noise (`foley()` in `core/audio.js`).
- **Spell effects** (`battle/spellfx.js`, after VELSCOUR's fx kit): colour-cached glow/hot/ring/streak/star sprites,
  forked tapering lightning re-jagged on 2-1-3 frame holds, fire blasts, implosions, ground slams with cracks and
  chunks, light pillars, cross flares, shock fronts, weapon smears, cuts, thrusts, flame cones, frost bursts and shadow
  dashes, on a ground layer (under the bodies) and a top layer, with an additive budget (lower on touch screens).
  A blast puts what it lays on the floor (its dark, its light, its rings) in the ground layer and only its body and core
  on top, so a crowd stands over the light instead of under it. An exposure budget keeps a barrage from burning to
  white: a big pop within 1.5 tiles and 0.3 s of another draws its hot core and star at 0.35 and its floor light at
  0.4, 0.8 as wide (a barrage's floor stays fire, not an orange saucer); hot cores are tinted (#ffe0a0 fire, #d8ccff
  arcane), pure white only for a blink (0.08 s at most); the pops' wide glows and a fire blast's floor light are drawn
  in screen, which lifts toward white and never past it. A blast going off within 0.8 tile of a hero (foes queued
  right behind his post) draws its body at 0.65, set 8 px away from him, its core at 0.35 at most; one with a hero
  standing in front of it goes in the depth pass (`depthFx`, drawn at its own x + y among the bodies), so he covers it.
  Every class's attacks and skills draw through it; big skills and boss kills get a beat of hit-stop.
- **Projectiles** (`battle/shotart.js`): sprites painted once at 4x (an arrow with crimson fletching and a steel
  broadhead, a bone lance with rune cuts, a dagger, a shuriken, a moon-blade, an iron bomb with a lit fuse, a cannonball,
  a cratered boulder of a meteor with four knobs, lava seams, a burning leading edge and a short flame tail, the Bard's
  notes), each on tapering ribbon trails of its last positions in layers (an air streak, a fire tail over a smoke wake,
  a violet spectral wisp, a comet's tail) that linger a moment after it lands; a trail is at most 110 px long (a
  meteor's 260) and starts afresh after a jump, never a straight laser across the field. Arrows and thrown blades fly a shallow arc and point along it; the boomerang loops out on one side and home on
  the other; the volley (a sheaf of three arrows a shot), meteors, cannonballs and the Supernova fall onto a
  rune-marked spot (the cannonballs lobbed from the muzzle of the Gunner's cannon); what they mark on the floor (the
  target's rings, the falling shadows) is drawn in the ground pass, under the bodies (`drawMarks`); the Witch's crows are VELSCOUR's
  ravens, flapping, with a venom-green rim so black wings read on dark ground. A weapon of an element other than the kit's own colours the shot (an enchanted bow
  looses burning, frozen or venomous arrows). Every shot leaves the weapon that fires it: an arrow the bow, a fireball,
  bone lance, crow, star or chain the top of the staff or the wand's tip, a note the lute, a bullet the muzzle, a bomb,
  shuriken or knife the hand that throws it (the Rogue's knives each hand in turn), the boomerang the hand it comes
  back to. `drawUnit` keeps where each held piece's head and tip are drawn this frame (`u._held`, from the hero's
  `heroCanvas` pieces); `heldAt`/`heldW` in shotart.js read them, and the drawn shot starts there and closes on the
  sim's path (which starts at knee height) by the time it lands, so the sim never sees it. Launch flares sit on the
  same points (their hearts tinted, not white; a fireball
  still within 0.7 tile of its caster glows at 0.45 with no white, so it never burns a hole in his robe), muzzle flashes, and an impact per kind: bone
  shatter, feathers, arrows left standing where the volley fell, a meteor's crater burning for two seconds. A meteor's
  shadow tightens and darkens under it as it falls; its blast is built on values, not a pastel ball: a soot layer set
  low and right under deep orange-red lumps, the fire laid over them in light (smaller, so the dark edge stays), a
  white core for 0.12 s, a column climbing under a flat dark cap, and burning rocks thrown out on arcs with short fire
  trails. The Supernova falls blue-violet (#7a6aff: violet in light over lava turns pink) on a 1 px rune ring, its
  motes rising from inside the area, its pop's light held to ~1.2 tiles and its hot centre to 0.15 s, a violet-black
  scorch at 0.6 of the area gone in 0.6 s. Motes shed
  in flight follow the battle's clock (none while paused).
- **Skills' set pieces** (`battle/skillart.js`): a rune circle (glyph rings round a hexagram, painted once per colour;
  the big ones a finer ring of glyphs) burns in under every cast and where it lands, then holds faint, five at most on
  the field; VELSCOUR's summons appear as spirits for the big ones (a rim of the skill's light, the body a little
  see-through, coming apart from the feet up in embers; the ones that stand on the ground are drawn among the bodies
  in depth order): Cinder the elder wyrm rises behind the Dragon Knight (drawn before him, its jaws over his shoulder,
  its eye glinting as it rears and draws breath) and breathes a stream of fire across the Wyrmfire's cone: two dozen
  flame puffs (14 px at the least) travelling jaws to ground on a bent path, growing and cooling white-yellow to deep
  red, each near one with a hot heart, smoke curling off the far end and a flat fan of fire where it lands (the jaws'
  glow and the stream's first quarter are drawn with the wyrm, so behind the knight); then the whole wyrm fades (a
  spirit with `fadeAll` goes at once, not from the feet up). A cannon stands beside the Gunner on the foe's side and a
  step nearer the camera, clear of his figure, its barrel along the aim (`gunSpot` in shotart.js): a solid gun, not a
  spirit (`solid`: its paint whole, no glow or glaze, a 1 px warm rim), kicking back with a short muzzle flash for each
  Cannonade ball lobbed from its muzzle; four phantom knights (0.65 opaque, stretched 1.12x
  along the charge, bobbing a stride, kicking dust) charge out of the Phalanx in a leaning wedge with afterimages and
  dark-gold rims, their light (glaze 0.08, aura 0.15) halved while more than 4 foes are within 1.5 tiles (their
  afterimages too, and their appear flare quartered), each hit a gold thrust streak and ring; ravens burst out of the
  Murder half a tile out from the Witch, fading in from nothing, black with a venom-green rim from their first frame
  (no flare or glow, so she never turns a green blob). A slim warm shaft
  behind the Paladin gives way to a sun with god rays over Dawnbreak; the Bard's chord fans eight notes up and away from
  his lute; ice spikes erupt and shatter under Obliterate; Shadowstar's crescent cuts and short curved dashes; the
  Supernova's blue-violet star and shock rings (the shock's far side and flanks fade first, so its ellipse never floats
  over raised or sunken ground). The skills that stay on the field are drawn whole: the storm totem rising
  under its thundercloud (one flat-bottomed mass, dark violet up to ~60% of its height so it reads as a storm when
  zoomed out, a lump lit from inside by each bolt; while it covers a hero it thins to 0.4 in 0.2 s, its bolts at full
  strength), the jelly dome, the whirlwind (a
  skirt of dust, bands of wind and steel), the dark moon over the Moonblade (in the sky, behind whoever stands in front
  of it: a thin white limb, a teal inner glow) with his great blade circling on a teal wake, the raven murder, the Monk's golden palm prints. Smoke stays dark
  and of its skill's colour, rim-lit, 0.3 at most and gone in under a second. VELSCOUR's sheets face right.
- **Hits and flashes**: a hit lays a silhouette over the foe's paint in light for 0.07 s, tinted by the hit's element
  (warm for steel and fire, ice-blue, pale green, lilac...), at most every 0.3 s per foe (zone ticks would keep it
  white), 0.45 after a quiet spell, 0.3 in a run of hits, 0.15 under the Monk's flurry, less on pale art; one blow
  hitting N foes flashes each 1/sqrt(N) of that, and a foe inside a big pop's first 0.15 s does not flash (the pop is
  its flash). A big blast lights the field round it, at most once every 1.2 s, never the whole screen. A leak closes a
  crimson ring on the floor on the foe that got through (a fine lit inner edge, a soft outer one, its centre only a
  faint crimson wash so a crowd's shadows never read as a pit, 0.4 at most) and chips the Heart.
- **Gear on the heroes** (`art/heldfx.js`, after VELSCOUR's held-item effects): Epic-or-better and refined weapons glow
  round their own painted outline in their element's colour (outside the piece only, so its paint keeps its value;
  Legendary and up pulse every 1.5 s), brighter and busier with each refine (+2 a band of light
  sweeps them, +5 an edge of light runs along the blade); Rare twinkles, Epic sheds rising motes, Legendary its
  element's effect (embers, frost glints, acid drips, shadow wisps, holy rays, arcane orbs, lightning, blood drops),
  Mythic motes circling the head and crackle along it. The relic's stone is set in the weapon's sockets (one to three
  by refine, never two close together; a long blade with its grip past the guard takes one in the crossguard's centre
  and one in the pommel, never down the blade; on the Barbarian's axes one each, in the eye: a small cut stone in a
  gold bezel with a fine dark line outside it, so it sits in the metal as a jewel, with a 1 px
  specular, its halo brightening as the glint passes) and its jewel (VELSCOUR's gem
  art, a square cut turned on its point) circles the hero at chest height on a ribbon of light, half as bright and
  smaller behind him; Epic adds a faint ring of its path, Mythic a glint ring, +3 a second jewel, +5 rays. Off-hands get
  fewer motes; touch screens half; zoomed out on a phone it draws up to 1.4x bigger, the glow baked wider and brighter
  and no mote under ~2 screen px. Battle, the title screen, the MVP portrait and the cards (one baked
  instant) all show it; `view.gearFx = false` turns it off in battle.
- **The field's props** (`art/props3d.js`, VELSCOUR's Blender props; `art/summons.js`, its summon sheets): the Bastion
  Heart is the pylon's floating crystal, tinted by its health, beating (two thumps, quicker as it weakens) over a slow
  breath, backlit, flaring on a hit, cracking with red light as it fails; the rift tears are broken standing stones round a breathing wound; the
  Heart Ward's crystals orbit the Heart on a tight 20x10 px ring 40 px up, each on a short trail of light, the War Drums and the Rally Standard stand beside it; the Necromancer's Legion
  are VELSCOUR's skeletal warriors climbing out of a lit grave. Each falls back to a drawing of its own until its art
  is in.
- **Outlines** (`art/outline.js`): every figure on the field is ringed, so it reads on any ground: foes in red
  (#ff2e2e; Settings, Enemy outline, on by default; off, a faint warm rim instead), heroes and the Necromancer's Legion
  in the Commander's colour (Settings, Hero outline: purple by default, blue, green, the hero's rarity, or none; a
  Mythic hero runs red into gold so it never reads as a foe). The silhouette is grown in two layers, a crisp line and a
  faint lip outside it, and baked once per picture, colour and width (a summon per frame of its sheet); the width is
  set from the base zoom, ~1.6 screen px on a desktop and ~1.2 on a phone, so the player's own zoom thickens it with
  the art and never re-bakes it. Spell set pieces (the wyrm, knights, cannon, ravens) keep their own rims of light.
- **The battle view** is framed by what matters: in landscape the camera fits every post (with its hero), the Heart and
  the rift tears into the clear band between the top HUD and the tray (`fit()` in `battle/render.js`); only the board's
  bare edges may run under them. A vignette, the outlines (above), life bars
  only on bosses, lieutenants and the six foes hit last (fading), damage numbers that merge per spot on the ground and
  one total for a skill that hits three or more, skill callouts in a lane with the caster's bust, a charge gem over
  each hero, the boss bar on a plate in the HUD strip, a centred tray, and a beating Heart chip and red edge when the
  Heart is low. Phones get a wave banner half the size that is gone within a second.
- **The result screen** names an MVP (the squad slot that dealt the most damage, `b.dealt` in `battle/sim.js`) and shows
  them full figure; the rewards roll up from nothing with a ticking counter and each star won stamps down with a jolt.
- **Weapons** are shaped as if forged before they are drawn: a fine bevel and a broad swell from the blurred alpha, lit
  from the upper left with a glint, grain, and crystal that burns lower and brighter at its rim (`paintMatch`).
  On cards the pieces sit on a glow of their rarity's colour with a light outline and a streak across the metal.

## What Fantasica gave it (research: 5 gameplay videos, the Fantasica wiki, Gamezebo, Siliconera)
- One fixed screen per battle, a visible road, monsters entering from rift tears and walking to what you defend.
- Heroes are **towers**: no life bars, nothing blocks, the horde walks past them; melee heroes are short-range and
  hit hard, ranged reach far, magic splashes. Most melee heroes cannot hit flyers (Fantasica's Land/Air split).
- **Unit Pts** (here *Valor*): a regenerating budget that pays to deploy, plus a per-stage **Deploy Limit**.
- Placement is **tap a post, see the range circle, confirm** (or tap a hero, then a post).
- **Call Ally** becomes the **Rift Ally**: a guest hero each stage, outside the Deploy Limit.
- Skills fire on their own; stages score by **% of the horde destroyed** ("Complete Victory!" at 100%).
- A free pack every day, published odds, a pity counter; duplicates strengthen what you have.
- Left out on purpose: paid currency, paid-only items, stamina, cooldowns sold as skips, PvP theft.

## The game
- **Campaign:** six acts, 36 regions x 10 stages, 360 stages (`data/campaign.js`, `ACTS`, `actOf`). Act I, The Riftgate
  (1-80): Herrington Outskirts, the Catacomb Breach, the Ashen Cathedral, Frostfang Pass, the Sea of Sand, the Dark
  Forest, the Siege of Ironcrown, Beyond the Riftgate. Act II, The Six Scars (81-140) and Act III, The Breach (141-200):
  the Drowned Sewers, the Glasswind Dunes, the Bone Orchard, the Hoarfrost Citadel, the Sunken Temple, the Caldera,
  the Veilscar March, the Abbey, the Mirefen, the Foundry, the Eternal Breach, the Screaming Throne. Act IV, The Descent
  (201-250): the Ashen Road, the Hollow Deeps, the Crystal Galleries, the Drowned Kingdom, the Bonefields of Morrow.
  Act V, The Demon Lord (251-300): the Gate of Teeth, the Burning Archive, the Garden of Hooks, the Last Rampart and
  Velscour's Hall, where Velscour's Shadow waits. Act VI, City State Phobos (301-360): the Rookeries, the Bone Yards,
  the Guard Tower Ring, the Cinder Quarter, the Bell Summit and the Keep of Phobos. Every 5th stage brings a lieutenant, every 10th a boss, every 8th
  (from Act II) a named warlord, and from stage 61 roaming warlords walk ordinary stages too: all painted VELSCOUR
  giants named for the art they use. Each stage opens when the one before it is won.
- **6,320 waves:** Act VI's 60 stages take waves 5,001-6,320; Act I's 80 stages share waves 1..1000 (6 to 19 a stage), Acts II-III the next 2,000 (14 to 19),
  Acts IV-V the last 2,000 (18 to 22). Every wave's horde is a little stronger than the last (`data/waves.js hpMul`,
  eased across each stage from `data/curve.js`).
- **Every monster in VELSCOUR marches:** `buildRosters()` hands out the 690 painted monsters once, in stage order, with
  a usage penalty, so all 690 appear across the 300 stages (each region still keeps its own taste: elements, undead,
  demons, families), and Act VI's 590 in its 60. The families VELSCOUR grew later (840 more: the Sand's 510, the
  Castle's 60, the Breach's 230, the Air Pirates' 40; `fam` in the art index) are added on top of the rosters of the
  regions that fit them (`enrich()` in `data/waves.js`, its own random stream): two or three a role a stage, their
  giants as captains, the rest wherever they fit with the fewest faces. Every list only grows, so the waves' sizes and
  roles, and the fitted difficulty, are unchanged; every one of the 2,120 marches. The Bestiary pack draws from the
  ones you have met.
- **40 battlefields** (`data/maps.js`), drawn as ASCII: roads, rift tears, the Heart, posts, raised posts, high ground,
  water, props. Stages 1-30 open a new one each; later stages replay them flipped, mirrored and turned (`T`, `F`, `V`
  and their mixes, `stageMapRef`), in their own region's tiles, with posts topped up to the stage's need
  (`battle/map.js`); no two of the 300 stages share a field and orientation. A higher post reaches further.
- **Battle** (`battle/sim.js`, pure, runs in Node too): 12 monster roles (grunt, runner, flyer, brute, shaman,
  juggernaut, warded, hexer, splitter, shieldbearer: 30% less damage to foes beside it, blinker: jumps down the road,
  burrower: under the ground and immune to all but poison and fire for 2 s) plus captains (painted bosses that hurry
  the horde around them), warlords, lieutenants and bosses (roars that stun heroes, summons, enrage). The Heart has
  cracks to lose; leaks cost them. Per-class attacks and 16 charge-up skills (Dawnbreak, Rain of Arrows, Meteor, Raise
  the Legion, Whirlwind, Dragon Dive, Thunder Totem, Obliterate, Supernova, Murder of Crows, Crescendo, Gelatinous Wall,
  Eclipse Rang, Phalanx Charge, Wyrmfire, Cannonade). **The Bard plays music only in Crescendo** (32 s charge).
- **Zoom:** pinch with two fingers or roll the mouse wheel to zoom (about 0.6x to 3.2x of the fitted view), drag to pan,
  double-tap or double-click empty ground to fit the field again (`BattleView.zoomBy/panBy/resetView`).
- **In-battle upgrades, gone when the battle ends:** Empower a deployed hero (battle levels 2-5) and three Bastion
  works (War Drums: Valor regeneration; Heart Ward: +5 Heart; Rally Standard: +attack for everyone).
- **Permanent upgrades** (`meta/upgrade.js`): hero levels (gold) up to a cap of 30-60 by rarity plus 10 a star;
  **ascension** to 5 stars and then **Awakening** to 10 stars, both paid in **essence** (+15% attack and +10 to the
  level cap every star; an awakened Legendary reaches level 140, a Mythic 150; awakened stars show crimson); gear
  cards (equip; refine +1..+5 with essence; spare copies salvage into essence); **trophies**; and the Bastion Works
  research (`meta/research.js`, gold).
- **Essence** comes from duplicate heroes and trophies, salvaged gear, battles, the bounty, quests, the login and the
  Modes. **Rift Seals** (`meta/seals.js`, 40 at most, one back every 30 minutes) make a battle pay in full (gold,
  shards, essence, trophy drops); without one a battle pays a seventh of its gold (first clears always pay). Play is
  never blocked, only farming is: this is what turns a day of grinding into weeks.
- **Trophies:** a card for each of the 2,120 monsters (`x:` cards). One drops now and then when you kill that monster
  in a battle fought with a Seal (bosses, warlords and captains far more often), or comes in a Bestiary pack. Each adds
  damage against its family (skeletons, knights, demons...), up to +25% a family; the Trophies tab shows the totals.
- **Bastion's Resolve:** each defeat in a row at a stage gives +4% attack there (up to +60%) until it is won, so a stage that is a wall for your particular heroes gives way in a few days.
- **Heroes:** 96 named heroes, 6 per class (`data/heroes.js` + `data/heroes2.js`): the **Bastion Sixteen** (`data/cast.js`,
  the story's cast) plus a Rare, two Epics, a Legendary and a Mythic per class, each with its own trait (all traits
  are live in the sim: auraAtk lifts heroes around them, steadfast ones are never stunned). Four start with you; the
  rest of the Sixteen join as the story reaches them (`RECRUITS`).
- **Cards** (`data/cards.js`, 5,921): 117 heroes; each class's 50 weapon and 50 off-hand designs (950 each); 1,012
  armors and 708 helmets; 64 relics (`data/relics2.js` adds 40); 2,120 monster trophies. Gear changes the hero's stats *and* looks.
- **Card faces** (`cards/cardart.js`): a collectible-card-game layout; trophies show the painted monster on a red ground.
  The rarity is named on a plate over the art's lower right corner (`rarityPlate`): the set gem and the word in Cinzel
  Decorative, a metal gradient in the rarity's colour on dark enamel; Epic and up glow, Legendary and up catch a glint,
  Mythic runs red into gold.
- **Packs in 3D** (`cards/pack3d.js`): the foil booster torn open, cards rising and flipping one by one, a foil shader;
  revealed cards are laid out in the grid that shows them biggest on the screen, and the pack, the card being revealed
  and the inspector all scale to fit a short screen. **Big pulls** (Epic, Legendary, Mythic; `CEL` in `pack3d.js`):
  face down, the card gathers light for 0.9-1.6 s (the rift dims, a rune circle wakes behind it, motes stream in, it
  trembles, its rim and the circle climb the rarities: violet, then gold, then red), then bursts face up with a lens
  flare (behind the card: its light comes round the edges, the face never blows out), shockwaves, crystal shards,
  sparks, god rays, a pillar of light (Legendary+) and embers. Once it has turned past edge-on its rarity is slammed in
  above it in Cinzel Decorative (`.p3-rar` in `css/packs.css`), its name follows under that 0.2 s later, and a
  prismatic sweep crosses its face. The rest of the pack steps back and darkens out while it shows and returns once
  the call-out has nearly faded; in its last 0.3 s the tease leaks light through the card's back. A Mythic is two-tone
  (crimson behind, gold carrying the light); afterwards the rift returns to the pack's colour. A tap in the tease skips
  to the burst, one after it ends the call-out; Reveal all gives each a ring and shards in its own colours where it
  lands. On a short screen the sealed pack and the grid fit between the hint and the buttons.
- **The Summoning Altar** (`meta/gacha.js`): Rift Summons (heroes), Armory, Nocturne Forge, Reliquary, Bastion
  Booster, **Bestiary Booster** (4 trophies from monsters you have met) and a free Daily Rift Pack. Odds on every pack.
- **Rewards** (`meta/rewards.js`): a 7-day login calendar (gold, shards, essence, Seals, packs, tickets), an hourly
  bounty (up to 12 hours), four daily quests and 71 achievements (stages to 300, waves to 5,000, Endless Siege
  records, Gauntlet wins, trophies, heroes, cards). **Red dots** (`meta/badges.js`) mark every menu with something waiting.
- **Story:** 584 dialogs. Act I has 320, 20 led by each of the Sixteen, two at the beginning and two at the end of
  every stage (`data/dialogs/part1-4.js`). Acts II-V have 264, at the start and end of every region and its key
  stages (`part5-12.js`). The bible is `docs/STORY.md`; the schedules are `docs/dialog_schedule.json` and
  `docs/dialog_schedule2.json`.
- **Landscape only.** The game is played sideways. Held upright (or in a window taller than it is wide), a
  turn-your-device overlay (`#rotate` in `index.html`, `css/landscape.css`) covers everything; nothing is drawn, a
  battle stops on its pause menu (`pauseBattle` in `ui/battle.js`) and story scenes stop auto-advancing, so turning
  the phone back finds the game where it was. The manifest asks for landscape when the game is installed, and the
  title screen's tap asks for full screen and a landscape lock (`landscape()` in `ui/title.js`; Android Chrome grants
  both, iOS Safari neither, so the overlay is what holds an iPhone; Settings has a Full screen switch).
- **The title screen** (`ui/title.js`): the logo over the turning Riftgate, the squad's first four standing guard on
  either side (the leaders large in front, the next two a step behind in shadow), motes rising, and one tap to begin.
  That tap is the gesture the browser needs before it plays sound or goes full screen.
- **Phones held sideways** (`css/landscape.css`, every screen under 500 px tall): the navigation is a rail of
  medallions down the left instead of a bar along the bottom (a sideways phone is short, not narrow), the top bar is
  40 px, the Bastion's call to battle gets the whole stage, the campaign puts its acts and regions in a column beside
  five stages across, the Altar's packs slide sideways with each pack's button always in sight, the Works are two-line
  rows, the briefing keeps Begin on screen, a card's details fit with their buttons, and the battle's three speed
  buttons become one that cycles below 760 px. `tests/iphone.js` checks every view at the sizes of an iPhone SE
  (667x375), an iPhone 14 (844x390), a Pro Max (932x430), an Android phone (800x360) and Safari with its bars
  (750x340), and the upright overlay and pause.
## Modes (side battles for currency and pulls)
`meta/modes.js`, the **Modes** tab (`ui/modes.js`). Every mode is made at the strength of your campaign frontier
(its `tier` x the frontier stage), on the battlefield of a stage just behind that strength (a different one each
day) with that stage's own terrain factor, so it stays worth playing at every point of
the game, and a Commander stuck at a wall still earns. They open as the campaign goes on.

| Mode | Kind | Opens | What it is | Pays |
|---|---|---|---|---|
| Endless Siege | endless | 6 | the horde never stops, +3.5% a wave | gold, shards, essence a wave; a Hero Ticket for every new 25-wave record |
| Horde Tide | endless | 16 | runners, flyers and blinkers, 2.2x the count | mostly shards |
| Boss Rush | endless | 31 | a giant every wave with its court | essence; trophies 3x as often |
| Shifting Rift | endless | 51 | every 5 waves a mutation that stacks (Swift, Armoured, Warded, Swarming, Hardy, Shielded, Restless, Burrowing) | everything, +15% a mutation |
| Gilded Vault | 3 a day | 11 | 8 waves | gold |
| Essence Well | 3 a day | 11 | 8 waves | essence |
| Shard Storm | 3 a day | 21 | 8 waves | shards, 10% a Hero Ticket |
| Class Trial | 2 a day | 26 | 10 waves, only today's four classes | shards and a Hero Ticket |
| Trophy Hunt | 2 a day | 41 | 10 waves of today's monster family | gold, essence, trophies 10x as often |
| The Gauntlet | 1 a week | 21 | 15 waves at 80% of your frontier's strength, two fewer heroes, no Rally Standard | a Legend Ticket, 400 shards, 300 essence |

An endless run spends one Rift Seal for full pay (a run without one is training: 15% of the pay, no tickets); the
challenges are free with their own daily and weekly entries (UTC days, ISO weeks). Endless runs end when the Heart
breaks or you end the run from the pause menu; every wave held pays. The sim grew `more` (an endless wave maker),
`noRally`, `wavesCleared` and per-group modifiers (`hpK`, `speedK`, `defK`, `res`, `shieldAll`, `blinkAll`, `burrowAll`).

## Auto-play
- **AUTO** in battle (`battle/autoplay.js`): deploys the best hero on the post where it does the most good, holding
  every road (each road's cover has diminishing returns, and short roads count as more dangerous, so a field with a
  long road and a short one gets defenders on both), saves for the first heroes, empowers the heroes doing the work,
  buys War Drums / Heart Ward / Rally Standard, and calls waves early when the field is clear.
- **Auto-campaign is gone:** auto-battle plays a battle and the Commander chooses what to play next. The Squad
  screen's auto-upgrade (`meta/autopilot.js upgradeCharacters`) equips gear, ascends and awakens the front line with
  essence, refines worn gear and levels heroes. **It never spends Soul Shards or tickets, never opens packs, never
  salvages and leaves the Bastion Works alone**; those are the Commander's.

## Difficulty (how the curve was set)
The game is fitted to a **calendar**, not to a number of battles: Rift Seals (one every 30 minutes) and essence decide
how fast a squad grows, so playing all day helps far less than playing every day.

`node tests/calibrate.mjs 0.9` lives through the calendar as a simulated dedicated Commander
(`tests/commander.mjs`: 60 battles a day, Seals by the clock, the login calendar, bounty, quests, free pack, the side
modes, packs bought with what it earns, a third of its gold on the Works, the squad upgraded by the auto-pilot). By the
end of day d it has cleared the stages `SCHEDULE` says (day 1: 40, day 3: 70, day 7: 100, day 14: 130, day 28: 165,
day 42: 195, day 56: 225, day 70: 250, day 90: 275, day 120: 300, day 150: 330, day 180: 360), farming with its Seals the rest of each day. Each
time it first reaches a stage it measures, on two seeds, the biggest horde multiplier its squad still beats solidly
(90% destroyed, auto-play), and the stage's target is 90% of their geometric mean (eased for stages 1-50: the quick
start). The targets become:
- a smooth, always rising `CURVE` (every wave stronger than the last);
- a `TERRAIN` factor per stage: each **map's** own difficulty (from every stage fought on it; the same for any squad,
  so it applies in full) times a little of the rest of the stage's quirk (mostly the calibration squad's, so only
  `^0.35` of it).

Both go to `data/curve.js`; the raw margins go to `tests/margins.json`, so `calibrate.mjs 0.9 --refit` redoes the
fit in a second without the battles (about 20 minutes otherwise).

`node tests/balance.mjs [profiles] [days]` checks it with **real battles**: a casual (20 battles a day),
dedicated (60) and grinder (all day) Commander each play every day from a fresh save. Last run (360 stages, 180 days):

| Day | 1 | 3 | 7 | 14 | 28 | 42 | 56 | 70 | 84 | 120 | 150 | end |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| calendar | 40 | 70 | 100 | 130 | 165 | 195 | 225 | 250 | 268 | 300 | 330 | 360 on day 180 |
| casual | 21 | 37 | 59 | 86 | 146 | 188 | 214 | 228 | 255 | 268 | 318 | not won by 180 |
| dedicated | 29 | 73 | 116 | 155 | 188 | 212 | 244 | 259 | 267 | 318 | 357 | **won on day 156** |
| grinder | 29 | 75 | 133 | 171 | 197 | 204 | 225 | 244 | 244 | 267 | 357 | **won on day 152** |

Nobody gets near the end in a day (21-29 of 360) or a week (59-133); the first days run fast, the acts after the
first get harder, and from about stage 200 a squad stalls for a few days at a time and has to grow (Awakening, the
Forge of Valor, trophies, better cards) to go on. Which stages stall depends on which heroes you pulled; Bastion's
Resolve (+4% a defeat, to +60%) breaks a wall in a few days. Every Commander stalled on some of the same stages
(204, 217, 244, 259, 267, 295): keeping more of each stage's measured dip in TERRAIN (exponent 0.75 below the
curve) ran the dedicated Commander far ahead of the calendar and still walled it at 295 (Eclipse Wyrm, a matchup
wall the fit already eases), so the fit keeps 0.35 both ways.

What the balancing found and fixed: a squad that maxed out by day 25 with essence piling up (fixed by Awakening to 10
stars and the Forge of Valor to level 120 as the gold sink); armour that grew with every wave so physical heroes did
5% damage late while magic did full (armour now slows after Act I); auto-battle leaving a short road unguarded (it
now holds every road); Standing Stones (four 12-tile roads) and other hard maps walling particular squads (the per-map
terrain factor); side-mode battles on a random field with another stage's terrain factor (they now use a stage's own
field).

`node tests/modes_smoke.mjs [days]` plays every mode once after a Commander's N days. At day 30 (stage 179):
the endless runs hold 35-120 waves, every challenge is won.

## Tests and tools
```bash
node tools/art_index.mjs <velscour> # snapshot of VELSCOUR's data this game uses (data/art_index.json)
node tools/import_velscour.mjs <velscour> [--dry]   # copy the VELSCOUR art and sound it loads into assets/
node tools/dialog_schedule.mjs     # who leads each dialog (Act I: 320; Acts II-V: docs/dialog_schedule2.json)
node tools/check_dialogs.mjs       # every dialog: schedule, speakers, lengths (584)
node tests/calibrate.mjs 0.9       # refit data/curve.js to the calendar (about 12 minutes); --refit: from tests/margins.json
node tests/balance.mjs             # casual, dedicated, grinder Commanders play real days (DUMP_AT=day saves a save)
node tests/modes_smoke.mjs 30      # every mode after 30 days
node tests/diag_save.mjs out/save_casual_80.json 276,277 3   # why a stage walls a dumped save: wins, leaks by road
node tests/diag_stage.mjs 289      # a maxed squad against a weak horde: a stage that can't be won at all
node tests/defense.js [mobile]     # browser: menus, stages of all five acts, three modes, wheel zoom, 3D packs, inspector
node tests/packtear.js [mobile]    # browser: a pack torn by hand (let go, regrab, rip), tap only, Reveal all; fps while tearing
node tests/spellfx.js [stage] [mobile]   # browser: one hero of every class, each skill forced and photographed, fps with all firing
node tests/gearfx.js [quick]       # browser: enchanted weapons, socket gems and relic orbits on heroes, cards and in battle; their fps cost
node tests/iphone.js [se|iphone|promax|android|safari|upright]   # browser: every view fits phones held sideways; upright is covered and pauses
node tests/maps.mjs                # every stage's map: routes from each rift to the Heart, spare posts by the road (no browser)
node tests/perf.js [stages] [landscape|promax] [throttle]   # browser: frame cost of a battle on a slowed phone + CPU profile
```
Serve the repo root first (`python -m http.server 8317`; the browser tests take `BASE_URL`, default
http://localhost:8317, and need Playwright on `NODE_PATH`). Screenshots go to `tests/out/` (git-ignored).

## Not done / worth knowing
- Monsters have one pose each (as in the main game); walking is a bob and squash. Heroes too.
- Real phones and Safari/iOS were not tried (Chromium with iPhone viewports and touch); three.js loads only for the
  pack and inspector screens. iOS Safari cannot lock the orientation or go full screen from a page: there the overlay
  is the lock, and "Add to Home Screen" gives the full-screen, landscape install.
- The difficulty was fitted to auto-play and checked with one Commander per profile; human players who place worse
  lean on Resolve, replays, the Modes or AUTO, and luckier or unluckier pulls move the dates by a few weeks.
