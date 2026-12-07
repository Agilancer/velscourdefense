# VELSCOUR DEFENSE: notes for Claude sessions

A Fantasica-style card tower defense in the VELSCOUR universe, played in the browser on **PC and mobile, in landscape
only** (held upright, a turn-your-device overlay covers it and a battle pauses). Plain
JavaScript ES modules and Canvas 2D, **no build step and no dependencies**. GitHub Pages serves it straight from
`main` at https://agilancer.github.io/velscourdefense/.

**Read [`docs/DEFENSE.md`](docs/DEFENSE.md) first**: the design, every system, how the difficulty was fitted, and
every test and tool. The story bible is [`docs/STORY.md`](docs/STORY.md).

It moved out of the VELSCOUR repo (github.com/Agilancer/velscour, where it was `defense/`) in December 2026 and is a
game of its own now. It never imports VELSCOUR code; it uses VELSCOUR's art and sound, copied into `assets/`.

## Run it
```bash
python -m http.server 8317          # from the repo root; ES modules need http, not file://
# open http://localhost:8317
```
Debug hook in the browser console: `window.VDEF` (`VDEF.D.save` is the save, `VDEF.show(view)` opens a view,
`VDEF.ctl` is the battle controller). The game opens on the title screen (`ui/title.js`); `VDEF.show('hub')` skips it. From
`page.evaluate` you can `await import('/src/...')` any module and get the instances the game is using.

## Test it
Serve the repo root first. The browser tests take `BASE_URL` (default http://localhost:8317) and need Playwright on
`NODE_PATH`; they launch Chromium with a GPU (`CHROMIUM_ARGS` to change that).
```bash
node tests/defense.js [mobile]       # menus, stages of all five acts on auto, modes, wheel zoom, 3D packs, inspector
node tests/iphone.js [se|iphone|promax|android|safari|upright]   # every view fits phones held sideways; upright is covered
node tests/packtear.js [mobile]      # a pack torn by hand, by a tap, and Reveal all; fps while tearing
node tests/spellfx.js [stage] [mobile]   # every class's skill forced and photographed; fps with all of them firing
node tests/gearfx.js [quick]         # weapon enchants, socket gems, relic orbits on heroes, cards and in battle
node tests/perf.js [stages] [landscape|promax] # battle frame cost on a slowed phone-sized screen + CPU profile
node tests/maps.mjs                  # the 300 stage maps: routes, spare posts by the road (no browser)
node tests/modes_smoke.mjs [days]    # endless and challenge modes after N days (no browser)
node tests/balance.mjs [profiles] [days]   # casual/dedicated/grinder Commanders play real days (no browser, slow)
node tests/calibrate.mjs 0.9 [--refit]     # refit src/data/curve.js to the calendar (~10 min; --refit from margins.json)
node tools/check_dialogs.mjs         # the 584 dialogs: schedule, speakers, lengths
```
Screenshots go to `tests/out/` (git-ignored). Look at them: layout bugs don't throw.

## Conventions
- ES modules, 2-space indent, single quotes, dense code, short comments only where something is non-obvious.
- Paths stay **relative** (`assets/...`, `src/main.js`, never `/assets/...`): the site is served from the
  `/velscourdefense/` subpath on GitHub Pages. The `/src/...` imports inside `tests/` are fine (a local server at the root).
- `assets/` is a copy of VELSCOUR's art: never hand-edit it. `node tools/import_velscour.mjs <velscour checkout>`
  copies exactly the files the code loads (it reads `data/art_index.json`, the region themes in `src/art/terrain.js`
  and the sound names in `src/`); `node tools/art_index.mjs <velscour checkout>` refreshes the snapshot of VELSCOUR's
  data. A newer VELSCOUR has classes Defense has no heroes for (Monk, Rogue, Ninja), so run `defense.js` and
  `iphone.js` after any refresh.
- Battle art: `battle/spellfx.js` is the effects kit (its brushes exported as `K`), `battle/shotart.js` draws the
  projectiles, `battle/skillart.js` the skills' set pieces and lasting zones; `art/props3d.js` (VELSCOUR's Blender
  props: the Heart's pylon, rift tears, ward crystals) and `art/summons.js` (its summon sheets: skeletons, ravens, the
  wyrm, the cannon, knights, the totem, drum and banner; they face right) each draw nothing until loaded, so every
  caller keeps a fallback; `art/heldfx.js` draws the heroes' gear (weapon enchants, socket gems, the relic's orbit).
  The sim never sees any of it: art changes don't move the difficulty fit. Nothing may spawn while the battle is
  paused (gate on the battle's clock), and nothing may tint the whole screen.
- The icon is Defense's own, not VELSCOUR's: the Bastion Heart on a battlemented shield over crossed swords, painted
  by `python tools/make_icon.py` into `assets/icon/` (favicons, 192/512, Apple touch, maskable; `manifest.webmanifest`).
- The save is `localStorage['velscour_defense_v1']` (keep the key: players' saves from when Defense lived at
  /velscour/defense/ are on the same origin). If you change its shape, extend `migrate()` in `src/state.js`.
- Difficulty is fitted by a headless sim, not by hand: after battle or economy changes run `calibrate.mjs 0.9` and
  then `balance.mjs`. The user wants weeks to months to finish, a fast start, and cards that fit on an iPhone.
- Landscape only: layouts for short screens go in `css/landscape.css` under `@media (max-height: 500px)`; nothing is
  laid out for an upright phone (the overlay covers it). Check 667x375 and 750x340 (Safari with bars) as the hardest.
