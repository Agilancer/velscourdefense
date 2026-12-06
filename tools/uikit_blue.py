"""The Bellmourn interface kit, palette-swapped into VELSCOUR DEFENSE's blue.

The kit (github.com/Agilancer/bm, assets/ui/kit/: hand-painted frames, buttons, bars, tabs, slots, icons and spell
glyphs in blackened iron, bronze-gold and garnets) is recoloured piece by piece, keeping every brush stroke and its
shading: luminance is kept and only the colour moves.
  - bronze-gold   -> moon-silver with a cold blue cast        (the frames' filigree, rims, studs)
  - garnet        -> sapphire                                 (the cabochons, the red rims)
  - warm glow     -> rift-blue glow                           (a pressed button's lit centre)
  - iron, leather -> blue-black, slate                         (grounds, backs)
  - parchment     -> pale silver-blue vellum (paper, stick_nub)
The spell glyphs keep their schools' colours (magic is content, not chrome) and are copied as they are; so are the
gems (they become the currencies) and the coin. Life and foe bars stay red.

  python tools/uikit_blue.py <bm checkout or its assets/ui/kit folder>
writes assets/ui/kit/ (webp) and assets/ui/kit/manifest.json.  Needs Pillow and numpy.
"""
import json
import shutil
import sys
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'assets' / 'ui' / 'kit'

# ramps: luminance 0..1 -> colour, as stops
SILVER = [(0.0, '#04070e'), (0.18, '#101b33'), (0.38, '#2c4570'), (0.58, '#6687bd'), (0.78, '#b5cdf3'), (1.0, '#f4f8ff')]
SAPPHIRE = [(0.0, '#01030c'), (0.2, '#06134a'), (0.42, '#1c43c8'), (0.62, '#3f7bff'), (0.82, '#9cc6ff'), (1.0, '#f0f7ff')]
GLOW = [(0.0, '#02040c'), (0.25, '#0c2470'), (0.5, '#2a62ff'), (0.72, '#7fb4ff'), (0.9, '#d4e8ff'), (1.0, '#ffffff')]
VELLUM = [(0.0, '#0a0f1a'), (0.35, '#4c5a72'), (0.6, '#98a8c2'), (0.8, '#cfdae9'), (1.0, '#f2f6fc')]
IRON = [(0.0, '#010204'), (0.12, '#070b14'), (0.3, '#141d30'), (0.5, '#2a3854'), (0.75, '#5a6c8e'), (1.0, '#c8d4ea')]


def ramp(stops, lum):
    xs = np.array([s[0] for s in stops])
    cols = np.array([[int(s[1][i:i + 2], 16) for i in (1, 3, 5)] for s in stops], dtype=np.float32) / 255
    return np.stack([np.interp(lum, xs, cols[:, c]) for c in range(3)], -1)


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def recolor(img, mode='metal'):
    a = np.asarray(img.convert('RGBA')).astype(np.float32) / 255
    rgb, al = a[..., :3], a[..., 3:]
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    mx, mn = rgb.max(-1), rgb.min(-1)
    d = mx - mn
    s = np.where(mx > 0, d / np.maximum(mx, 1e-6), 0)
    h = np.zeros_like(mx)
    m = d > 1e-6
    rr, gg, bb = r[m], g[m], b[m]
    dm, mxm = d[m], mx[m]
    h[m] = np.where(mxm == rr, ((gg - bb) / dm) % 6, np.where(mxm == gg, (bb - rr) / dm + 2, (rr - gg) / dm + 4)) * 60
    lum = 0.299 * r + 0.587 * g + 0.114 * b
    if mode == 'vellum':
        out = ramp(VELLUM, np.clip(lum * 1.02, 0, 1))
        return Image.fromarray(np.concatenate([out, al], -1).__mul__(255).clip(0, 255).astype(np.uint8), 'RGBA')
    warm = smooth(0.0, 1.0, np.clip(1 - np.abs(h - 38) / 34, 0, 1) * 1.6)            # bronze, gold, orange
    red = smooth(0.0, 1.0, np.clip(1 - np.minimum(np.abs(h - 0), np.abs(h - 360)) / 22, 0, 1) * 1.6)
    sat = smooth(0.18, 0.5, s)
    hot = smooth(0.62, 0.9, mx) * smooth(0.45, 0.8, s)                                   # a lit, saturated centre
    w_gold = warm * sat * (1 - hot)
    w_glow = warm * hot
    w_red = red * smooth(0.3, 0.6, s) * (1 - warm)
    w_iron = np.clip(1 - w_gold - w_glow - w_red, 0, 1)
    L = np.clip(lum, 0, 1)
    # gold reads by its value, not its luminance (keeps the highlights' sparkle)
    out = (ramp(SILVER, np.clip(mx * 0.92, 0, 1)) * w_gold[..., None] + ramp(GLOW, np.clip(mx, 0, 1)) * w_glow[..., None]
           + ramp(SAPPHIRE, np.clip(mx * 0.95, 0, 1)) * w_red[..., None] + ramp(IRON, np.clip(L * 1.08, 0, 1)) * w_iron[..., None])
    return Image.fromarray((np.concatenate([out, al], -1) * 255).clip(0, 255).astype(np.uint8), 'RGBA')


# what each piece becomes; anything not listed is copied as it is
KEEP = {'bar_life', 'bar_foe', 'bar_mana'}
VELLUM_PIECES = {'paper', 'stick_nub'}
ICONS_CHROME = {'book', 'centre', 'close', 'guard', 'home', 'howto', 'journal', 'load', 'locked', 'map', 'menu', 'minus', 'open',
                'plus', 'quest', 'quest_busy', 'quest_offer', 'quest_ready', 'resume', 'rotate', 'save', 'settings', 'shut', 'sort',
                'pack', 'cast', 'staff', 'take', 'talk', 'view1', 'view3', 'role_tank', 'role_dps', 'role_heal', 'jump', 'dodge', 'sprint'}


def chrome(key):
    return key in ICONS_CHROME or key.startswith('slot_')


def main():
    if len(sys.argv) < 2:
        print(__doc__)
        sys.exit(1)
    src = Path(sys.argv[1])
    if (src / 'assets' / 'ui' / 'kit').is_dir():
        src = src / 'assets' / 'ui' / 'kit'
    man = json.loads((src / 'manifest.json').read_text())
    OUT.mkdir(parents=True, exist_ok=True)
    out = {'version': 1, 'note': 'Bellmourn interface kit (Agilancer/bm), palette-swapped by tools/uikit_blue.py. Do not edit.', 'pieces': {}, 'icons': {}, 'spells': {}, 'goods': {}}
    n = 0
    for group in ('pieces', 'icons', 'spells', 'goods'):
        for key, rel in man.get(group, {}).items():
            f = src / rel
            if not f.exists():
                continue
            dst = OUT / rel
            dst.parent.mkdir(parents=True, exist_ok=True)
            if f.suffix == '.png' and key == 'app_icon':
                continue
            im = Image.open(f)
            if group == 'pieces' and key not in KEEP:
                im = recolor(im, 'vellum' if key in VELLUM_PIECES else 'metal')
            elif group == 'icons' and chrome(key):
                im = recolor(im)
            dst = dst.with_suffix('.webp')
            im.save(dst, 'WEBP', quality=90, method=6)
            out[group][key] = str(dst.relative_to(OUT)).replace('\\', '/')
            n += 1
    (OUT / 'manifest.json').write_text(json.dumps(out, indent=1))
    print(f'{n} pieces -> {OUT}')


if __name__ == '__main__':
    main()
