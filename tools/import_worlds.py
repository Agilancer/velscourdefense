"""Battlefield art from the sister repos: painted textures and standing props for the terrain (src/art/terrain.js).

  python tools/import_worlds.py --vt <velscourtactics assets/tex folder> --hb <hollowbound env_13_Castle_Velscour.webp>

--vt  velscourtactics' seamless colour textures (assets/tex/*_c.webp, crypt/ too): each is scaled to 128 px tall, whole
      (so it still tiles), and packed into assets/tiles/tex/tex.webp + tex.json { name: [x, y, w, h] }. The terrain
      projects them onto the iso diamonds as grounds ('tex:<name>') and wraps cliff faces in them (cliffTex).
--hb  hollowbound's Castle Velscour sheet (assets/env/new/sheets/env_13_Castle_Velscour.webp): the standing pieces
      (candelabrum, throne, gothic arch, buttress, tower, balustrade) are cut by their alpha into
      assets/tiles/hb_castle/props.webp + props.json [{ name, x, y, w, h, ox, oy, k }], pivot at the foot.
Needs Pillow, numpy and scipy (py -3.12).
"""
import argparse
import json
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = Path(__file__).resolve().parent.parent
TEX = ['ashlar', 'block', 'cata_block', 'cata_wall', 'cata_wall3', 'cata_rubble', 'cata_earth', 'cata_bones', 'cata_floor',
       'cata_floor4', 'stone', 'granite_1', 'basalt_1', 'rubble', 'snowrock_1', 'snow_1', 'frost_1', 'skulls', 'skulls2', 'niches',
       'limestone_1', 'ash_1', 'dirt_1', 'dirt_2', 'dirt_3', 'fen_1', 'moss_1', 'pinefloor_1', 'road_1', 'rust_1', 'flags', 'grass_2']
# hollowbound pieces: name, a point inside it on the 1536x1024 sheet, world px wide when standing on the field
HB = [('candelabrum', (170, 130), 30), ('throne', (466, 140), 52), ('gothic_arch', (372, 760), 70), ('buttress', (770, 670), 54),
      ('tower', (1076, 680), 64), ('balustrade', (767, 400), 76)]


def pack(items, width=2048, pad=2):
    """Shelf-pack [(name, img)] -> atlas, {name: [x, y, w, h]}."""
    x = y = row = 0
    pos = {}
    for n, im in items:
        if x + im.width > width:
            x, y, row = 0, y + row + pad, 0
        pos[n] = [x, y, im.width, im.height]
        x += im.width + pad
        row = max(row, im.height)
    atlas = Image.new('RGBA', (width, y + row), (0, 0, 0, 0))
    for n, im in items:
        atlas.paste(im, tuple(pos[n][:2]))
    return atlas, pos


def textures(src):
    src = Path(src)
    items = []
    for n in TEX:
        f = next((p for p in [src / f'{n}_c.webp', src / 'crypt' / f'{n}_c.webp'] if p.exists()), None)
        if not f:
            print('  missing', n)
            continue
        im = Image.open(f).convert('RGB')
        h = 128
        w = max(64, round(im.width * h / im.height))
        items.append((n, im.resize((w, h), Image.LANCZOS).convert('RGBA')))
    atlas, pos = pack(items)
    out = ROOT / 'assets' / 'tiles' / 'tex'
    out.mkdir(parents=True, exist_ok=True)
    atlas.convert('RGB').save(out / 'tex.webp', 'WEBP', quality=88, method=6)
    (out / 'tex.json').write_text(json.dumps({'note': 'velscourtactics textures by tools/import_worlds.py. Do not edit.', 'tex': pos}, indent=0))
    print(f'{len(items)} textures -> {out}')


def props(sheet):
    im = Image.open(sheet).convert('RGBA')
    a = np.asarray(im)[..., 3] > 20
    lab, _ = ndimage.label(ndimage.binary_dilation(a, iterations=3))
    boxes = ndimage.find_objects(lab)
    items, meta = [], {}
    for name, (px, py), wide in HB:
        i = lab[py, px]
        if not i:
            print('  nothing at', name)
            continue
        s = boxes[i - 1]
        piece = np.asarray(im)[s].copy()
        piece[..., 3] = np.where(lab[s] == i, piece[..., 3], 0)
        p = Image.fromarray(piece, 'RGBA')
        k = wide / p.width
        # keep twice the world size so it stays crisp on a zoomed-in field
        scale = min(1.0, 2 * wide / p.width)
        p = p.resize((max(1, round(p.width * scale)), max(1, round(p.height * scale))), Image.LANCZOS)
        items.append((name, p))
        meta[name] = k / scale
    atlas, pos = pack(items, width=1024)
    out = ROOT / 'assets' / 'tiles' / 'hb_castle'
    out.mkdir(parents=True, exist_ok=True)
    atlas.save(out / 'props.webp', 'WEBP', quality=90, method=6)
    rows = [{'name': n, 'x': x, 'y': y, 'w': w, 'h': h, 'ox': -w // 2, 'oy': -h + max(2, h // 40), 'k': round(meta[n], 4)} for n, (x, y, w, h) in pos.items()]
    (out / 'props.json').write_text(json.dumps({'note': 'hollowbound Castle Velscour pieces by tools/import_worlds.py. Do not edit.', 'props': rows}, indent=0))
    print(f'{len(rows)} props -> {out}')


if __name__ == '__main__':
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--vt')
    ap.add_argument('--hb')
    a = ap.parse_args()
    if a.vt:
        textures(a.vt)
    if a.hb:
        props(a.hb)
