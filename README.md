# VELSCOUR DEFENSE

A free-to-play card tower defense in the VELSCOUR universe, drawn in VELSCOUR's isometric pixel art. Sixteen heroes
hold the Bastion against Velscour's horde across 300 stages in five acts, with Rift Card packs (no purchases of any
kind), side modes, a story of 584 dialogs, and a layout that fits phones held either way.

**Play:** https://agilancer.github.io/velscourdefense/

It is plain JavaScript ES modules and Canvas 2D, with no build step and no dependencies (three.js for the 3D card
packs is vendored in `vendor/three/`). GitHub Pages serves it straight from `main`.

## Run it locally
```bash
python -m http.server 8317     # from the repo root; ES modules need http, not file://
# open http://localhost:8317
```

## Where things are
- `index.html`, `css/defense.css`, `src/` (the game), `data/art_index.json` (the VELSCOUR data it uses)
- `assets/`: VELSCOUR's art and sound, copied by `node tools/import_velscour.mjs <velscour checkout>`
- `docs/DEFENSE.md`: the design, the systems, the difficulty fitting, every test and tool
- `docs/STORY.md`: the cast and the story
- `tests/`: browser tests (Playwright, Chromium) and headless balance/mode/map checks

VELSCOUR, the action RPG this game comes from: https://github.com/Agilancer/velscour
