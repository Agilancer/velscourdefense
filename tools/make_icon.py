"""The VELSCOUR DEFENSE icon: the Bastion Heart (the sapphire the heroes hold the line for) set in a crenellated steel
shield over two crossed swords, in the blue kit's navy and silver, framed like the kit's map frame (sapphire studs).
Painted procedurally at 2048 px (height fields lit from the upper left, grain, scratches, bloom) and written to
assets/icon/: favicons (ico + 16/32/48 png), 192/512 app icons, the Apple touch icon and a maskable 512.
Run: python tools/make_icon.py [--preview out.png]   (needs pillow numpy scipy)"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as ndi

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'assets' / 'icon'
S = 2048
rng = np.random.default_rng(1360)
L = np.array([-0.55, -0.65, 0.52]); L /= np.linalg.norm(L)
HV = L + np.array([0, 0, 1.0]); HV /= np.linalg.norm(HV)
X, Y = np.meshgrid(np.arange(S, dtype=np.float32) + 0.5, np.arange(S, dtype=np.float32) + 0.5)

STEEL = [(0, (10, 14, 24)), (.25, (34, 44, 64)), (.5, (84, 100, 128)), (.7, (148, 164, 190)), (.86, (208, 220, 236)), (1, (248, 251, 255))]
BLADE = [(0, (14, 20, 34)), (.3, (52, 66, 92)), (.55, (118, 136, 166)), (.78, (196, 210, 230)), (1, (252, 254, 255))]
ENAMEL = [(0, (2, 5, 14)), (.4, (9, 20, 50)), (.7, (20, 44, 98)), (1, (54, 96, 172))]
GEM = [(0, (2, 6, 30)), (.3, (10, 34, 118)), (.6, (34, 106, 228)), (.82, (118, 194, 255)), (1, (238, 248, 255))]
GRIP = [(0, (10, 8, 10)), (.5, (44, 34, 34)), (1, (108, 86, 74))]

def ramp(t, stops):
  t = np.clip(t, 0, 1); ps = np.array([p for p, _ in stops], np.float32); cs = np.array([c for _, c in stops], np.float32)
  return np.stack([np.interp(t, ps, cs[:, i]) for i in range(3)], -1).astype(np.float32)

def light(h, k=1.0):
  gy, gx = np.gradient(h * k)
  n = np.dstack([-gx, -gy, np.ones_like(h)]); n /= np.linalg.norm(n, axis=2, keepdims=True)
  return np.clip(n @ L, 0, 1), np.clip(n @ HV, 0, 1)

def lowfreq(n, sigma):  # smooth noise in -1..1
  z = ndi.gaussian_filter(rng.standard_normal((S // n, S // n)).astype(np.float32), sigma)
  z = np.asarray(Image.fromarray(z / (np.abs(z).max() + 1e-6)).resize((S, S), Image.BICUBIC), np.float32)
  return z

GRAIN = ndi.gaussian_filter(rng.standard_normal((S, S)).astype(np.float32), 1.1)
PATINA = lowfreq(16, 2.5)
_scr = Image.new('L', (S, S), 0); _d = ImageDraw.Draw(_scr)
for _ in range(420):
  x, y, a, l = rng.uniform(0, S), rng.uniform(0, S), rng.uniform(0, np.pi), rng.uniform(14, 90)
  _d.line([(x, y), (x + np.cos(a) * l, y + np.sin(a) * l)], fill=int(rng.uniform(90, 255)), width=2)
SCRATCH = np.asarray(_scr.filter(ImageFilter.GaussianBlur(0.8)), np.float32) / 255

def metal(h, stops=STEEL, k=1.0, base=0.0, grain=0.04, spec=0.6, sp=36):
  lam, hs = light(h, k)
  t = 0.08 + 0.82 * lam + base + GRAIN * grain + PATINA * 0.05 - SCRATCH * 0.09
  return ramp(t, stops) + (hs ** sp * 255 * spec)[..., None]

class Canvas:
  def __init__(s): s.C = np.zeros((S, S, 3), np.float32); s.A = np.zeros((S, S), np.float32)
  def over(s, rgb, a):
    a = np.clip(a, 0, 1); s.C = rgb * a[..., None] + s.C * (1 - a[..., None]); s.A = a + s.A * (1 - a)
  def shade(s, a, k): s.C *= (1 - np.clip(a, 0, 1) * k)[..., None]
  def screen(s, rgb):  # rgb 0..255 light
    s.C = 255 - (255 - s.C) * (1 - np.clip(rgb, 0, 255) / 255)

def soft(d): return np.clip(d + 0.5, 0, 1)  # inside distance -> antialiased coverage
def tube(d, r): return r * np.sqrt(1 - (1 - np.clip(d / r, 0, 1)) ** 2)  # round profile across a band of width r

def compose(frame=True, swords=True, cs=1.0, rays=True):
  P = lambda x, y: ((0.5 + (x - 0.5) * cs) * S, (0.5 + (y - 0.5) * cs) * S)
  q = lambda v: v * S * cs
  cv = Canvas()
  # the ground: night navy, a cold mist, light breaking from the Heart
  cx, cy = P(0.5, 0.53)
  r = np.hypot(X - S / 2, Y - S * 0.47) / S
  bg = ramp(1 - r / 0.78, [(0, (2, 4, 10)), (.45, (6, 12, 30)), (.8, (16, 32, 72)), (1, (30, 58, 120))])
  bg += (lowfreq(8, 3.0) * 9)[..., None] * np.array([0.6, 0.8, 1.2], np.float32)
  cv.over(bg, np.ones((S, S), np.float32))
  if rays:
    th = np.arctan2(Y - cy, X - cx); rr = np.hypot(X - cx, Y - cy) / S
    ray = (0.5 + 0.5 * np.cos(th * 14)) ** 8 * np.exp(-rr / 0.3) * 0.75 * (rr > 0.02)
    cv.screen(ray[..., None] * np.array([40, 90, 190], np.float32))
  # two crossed swords behind the shield
  def sword(p0, p1):
    p0 = np.array(P(*p0)); p1 = np.array(P(*p1)); d = p1 - p0; ln = np.linalg.norm(d); d /= ln; n = np.array([-d[1], d[0]])
    s = (X - p0[0]) * d[0] + (Y - p0[1]) * d[1]; u = (X - p0[0]) * n[0] + (Y - p0[1]) * n[1]; au = np.abs(u)
    b0, tip = q(0.13), q(0.1)
    w = np.interp(s, [b0, ln - tip, ln], [q(0.026), q(0.02), 0]).astype(np.float32)
    bd = np.minimum(w - au, s - b0); ba = soft(bd) * (s < ln)
    hb = np.clip(w - au, 0, None) * 0.55
    ful = soft(q(0.0055) - au) * soft(np.minimum(s - b0 - q(0.03), ln - q(0.24) - s))
    hb -= ndi.gaussian_filter(ful, 2) * 7
    cv.shade(ndi.gaussian_filter(ba, 14) * (1 - ba), 0.55)
    cv.over(metal(hb, BLADE, spec=0.9, sp=60, base=0.04), ba)
    gm, gr = (q(0.03) + q(0.1)) / 2, q(0.0135)  # grip capsule
    gd = gr - np.sqrt(au ** 2 + np.maximum(0, np.abs(s - gm) - (q(0.1) - q(0.03)) / 2) ** 2)
    wrap = 0.5 + 0.5 * np.sin((s + u * 0.9) / (q(0.0075)))
    lam, _ = light(tube(gd, gr), 1.0)
    cv.over(ramp(0.1 + 0.75 * lam - 0.22 * (wrap > 0.82) + GRAIN * 0.05, GRIP), soft(gd))
    pr = q(0.026); pd = pr - np.sqrt(s ** 2 + u ** 2)
    cv.over(metal(tube(pd, pr), STEEL, spec=0.8), soft(pd))
    sd = q(0.01) - np.sqrt(s ** 2 + u ** 2)
    lam, hs = light(tube(sd, q(0.01)), 1.0)
    cv.over(ramp(0.15 + 0.8 * lam, GEM) + (hs ** 50 * 255)[..., None], soft(sd))
    kr, kw = q(0.016), q(0.058)  # cross-guard capsule, its arms swept toward the blade
    sc = q(0.115) + (au / kw) ** 2 * q(0.007)
    kd = kr - np.sqrt((s - sc) ** 2 + np.maximum(0, au - kw) ** 2)
    cv.shade(ndi.gaussian_filter(soft(kd), 6) * (1 - soft(kd)) * (s > sc), 0.5)
    cv.over(metal(tube(kd, kr), STEEL, spec=0.8), soft(kd))
    return ba
  if swords:
    sword((0.17, 0.84), (0.88, 0.12)); sword((0.83, 0.84), (0.12, 0.12))
  # the shield: a heater with a battlement for a top edge, steel rim, navy enamel field
  x0, x1, yt, yb = 0.27, 0.73, 0.235, 0.29
  wdt = x1 - x0; pts = []
  for a, b in [(0, .17), (.275, .445), (.555, .725), (.83, 1)]:
    pts += [(x0 + a * wdt, yb), (x0 + a * wdt, yt), (x0 + b * wdt, yt), (x0 + b * wdt, yb)]
  pts = pts[1:-1]
  pts.append((x1, 0.52))
  bez = lambda p0, c, p1, t: ((1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * c[0] + t * t * p1[0], (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * c[1] + t * t * p1[1])
  pts += [bez((x1, 0.52), (x1, 0.74), (0.5, 0.875), t) for t in np.linspace(0, 1, 60)[1:]]
  pts += [bez((0.5, 0.875), (x0, 0.74), (x0, 0.52), t) for t in np.linspace(0, 1, 60)[1:]]
  im = Image.new('L', (S, S), 0); ImageDraw.Draw(im).polygon([P(*p) for p in pts], fill=255)
  sm = np.asarray(im, np.float32) / 255; d = ndi.distance_transform_edt(sm > 0.5).astype(np.float32)
  sa = np.clip(d, 0, 1)
  sh = np.roll(np.roll(ndi.gaussian_filter(sa, q(0.018)), int(q(0.014)), 0), int(q(0.008)), 1)
  cv.shade(sh * (1 - sa), 0.72)
  rw = q(0.03)
  dome = ndi.gaussian_filter((d > rw).astype(np.float32), q(0.06)) * q(0.018)
  hf = np.where(d < rw, tube(rw - np.abs(d - rw / 2) * 2 + rw * 0.0, rw) * 0.5 + tube(d, rw) * 0.5, dome - q(0.004))
  groove = soft(q(0.004) - np.abs(d - rw - q(0.016)))
  hf = hf - ndi.gaussian_filter(groove, 1.5) * q(0.004)
  rim = soft(rw - d) * sa
  field_l, field_s = light(hf, 1.0)
  field = ramp(0.12 + 0.78 * field_l + GRAIN * 0.03 + PATINA * 0.06, ENAMEL) + (field_s ** 30 * 60)[..., None]
  rimrgb = metal(hf, STEEL, spec=0.75)
  cv.over(field * (1 - rim[..., None]) + rimrgb * rim[..., None], sa)
  # rivets round the rim
  rv = []
  for t in (0.33, 0.45):
    rv += [P(x0 + 0.015, t), P(x1 - 0.015, t)]
  for t in (0.3, 0.62):
    for p0, c, p1 in [((x1, 0.52), (x1, 0.74), (0.5, 0.875)), ((x0, 0.52), (x0, 0.74), (0.5, 0.875))]:
      bx, by = bez(p0, c, p1, t); e = 1e-3; bx2, by2 = bez(p0, c, p1, t + e); tx, ty = bx2 - bx, by2 - by; nl = np.hypot(tx, ty)
      nx, ny = ty / nl, -tx / nl
      if (0.5 - bx) * nx + (0.6 - by) * ny < 0: nx, ny = -nx, -ny
      rv.append(P(bx + nx * 0.016, by + ny * 0.016))
  for x, y in rv:
    rd = q(0.009) - np.hypot(X - x, Y - y); ra = soft(rd)
    cv.shade(ndi.gaussian_filter(ra, 3) * (1 - ra), 0.4)
    cv.over(metal(tube(rd, q(0.009)), STEEL, spec=1.0, sp=50, base=0.05), ra)
  # the Bastion Heart: a faceted sapphire in a steel bezel
  ht, hb, hw = q(0.165), q(0.155), q(0.088)
  O = [(cx, cy - ht), (cx + hw, cy), (cx, cy + hb), (cx - hw, cy)]
  def rhomb(k, dy=0.0): return [(cx + (x - cx) * k, cy + dy + (y - cy) * k) for x, y in O]
  def pmask(pp):
    m = Image.new('L', (S, S), 0); ImageDraw.Draw(m).polygon(pp, fill=255); return np.asarray(m, np.float32) / 255
  bz = pmask(rhomb(1.2)); bd = ndi.distance_transform_edt(bz > 0.5).astype(np.float32)
  cv.shade(ndi.gaussian_filter(bz, q(0.012)) * (1 - bz), 0.6)
  cv.over(metal(tube(np.minimum(bd, q(0.03)), q(0.03)), STEEL, spec=0.9, base=0.03), np.clip(bd, 0, 1))
  T = rhomb(0.42, -q(0.012))
  lab = Image.new('L', (S, S), 0); dr = ImageDraw.Draw(lab); bright = {}
  for i in range(4):
    a, b, ta, tb = O[i], O[(i + 1) % 4], T[i], T[(i + 1) % 4]
    mo, mt = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2), ((ta[0] + tb[0]) / 2, (ta[1] + tb[1]) / 2)
    ex, ey = b[0] - a[0], b[1] - a[1]; nx, ny = ey, -ex; nl = np.hypot(nx, ny); nx, ny = nx / nl, ny / nl
    if (mo[0] - cx) * nx + (mo[1] - cy) * ny < 0: nx, ny = -nx, -ny
    nn = np.array([nx * 0.75, ny * 0.75, 0.66]); nn /= np.linalg.norm(nn); base = float(nn @ L)
    for j, quad in enumerate([(a, mo, mt, ta), (mo, b, tb, mt)]):
      v = 1 + i * 2 + j; dr.polygon(quad, fill=v); bright[v] = base + (0.08 if j == 0 else -0.06)
  dr.polygon(T, fill=10); bright[10] = 0.5
  lab = np.asarray(lab, np.uint8); gm = pmask(O)
  b = np.zeros((S, S), np.float32)
  for v, br in bright.items(): b[lab == v] = br
  b = ndi.gaussian_filter(b, 1.0)
  inner = np.exp(-(((X - (cx + q(0.02))) / q(0.05)) ** 2 + ((Y - (cy + q(0.06))) / q(0.07)) ** 2))  # light let through, low right
  gem = ramp(0.16 + 0.78 * np.clip(b, 0, 1.2) + inner * 0.35 + GRAIN * 0.02, GEM)
  edges = Image.new('L', (S, S), 0); de = ImageDraw.Draw(edges)
  for i in range(4):
    de.line([O[i], O[(i + 1) % 4]], fill=150, width=int(q(0.003)) + 1); de.line([O[i], T[i]], fill=200, width=int(q(0.0025)) + 1)
    de.line([T[i], T[(i + 1) % 4]], fill=230, width=int(q(0.0025)) + 1)
    mo = ((O[i][0] + O[(i + 1) % 4][0]) / 2, (O[i][1] + O[(i + 1) % 4][1]) / 2); mt = ((T[i][0] + T[(i + 1) % 4][0]) / 2, (T[i][1] + T[(i + 1) % 4][1]) / 2)
    de.line([mo, mt], fill=110, width=int(q(0.002)) + 1)
  ed = ndi.gaussian_filter(np.asarray(edges, np.float32) / 255, 1.2)
  gem = gem + (ed * 150)[..., None] * np.array([0.8, 0.92, 1.0], np.float32)
  cv.over(gem, gm)
  # bloom and a glint
  glow = ndi.gaussian_filter(gm, q(0.05)) * 1.1 + ndi.gaussian_filter(gm, q(0.16)) * 0.55
  cv.screen(glow[..., None] * np.array([60, 140, 255], np.float32))
  gx, gy = cx - q(0.032), cy - q(0.07)
  star = np.exp(-((X - gx) / q(0.085)) ** 2 - ((Y - gy) / q(0.0035)) ** 2) + np.exp(-((X - gx) / q(0.0035)) ** 2 - ((Y - gy) / q(0.075)) ** 2)
  star += np.exp(-(((X - gx) ** 2 + (Y - gy) ** 2) / q(0.011) ** 2)) * 1.4
  cv.screen(np.clip(star, 0, 1)[..., None] * np.array([235, 245, 255], np.float32))
  # the frame: a steel rounded square with a sapphire stud at each corner (the kit's map frame), corners cut clear
  if frame:
    R, fw, hh = 0.19 * S, 0.034 * S, S / 2
    kx, ky = np.abs(X - hh) - (hh - R), np.abs(Y - hh) - (hh - R)
    sdist = np.hypot(np.maximum(kx, 0), np.maximum(ky, 0)) + np.minimum(np.maximum(kx, ky), 0) - R
    ins = -sdist
    fa = soft(fw - ins) * soft(ins)
    cv.shade(ndi.gaussian_filter(fa, 10) * (1 - fa) * (ins > fw), 0.6)
    cv.over(metal(tube(fw / 2 - np.abs(ins - fw / 2), fw / 2) * 1.6, STEEL, spec=0.8), fa)
    for sx in (-1, 1):
      for sy in (-1, 1):
        ox, oy = hh + sx * (hh - R) + sx * (R - fw / 2) * 0.7071, hh + sy * (hh - R) + sy * (R - fw / 2) * 0.7071
        rr = np.hypot(X - ox, Y - oy); br = 0.036 * S; gr = 0.026 * S
        bd2 = br - rr; cv.shade(ndi.gaussian_filter(soft(bd2), 8) * (1 - soft(bd2)), 0.5)
        cv.over(metal(tube(bd2, br - gr) , STEEL, spec=0.9), soft(bd2))
        g2 = gr - rr; lam, hs = light(tube(g2, gr) * 1.2, 1.0)
        cv.over(ramp(0.1 + 0.85 * lam, GEM) + (hs ** 60 * 255)[..., None], soft(g2))
        cv.screen(ndi.gaussian_filter(soft(g2), 12)[..., None] * np.array([20, 50, 120], np.float32))
    cv.A = cv.A * soft(ins)
  rgb = np.clip(cv.C, 0, 255).astype(np.uint8); a = (np.clip(cv.A, 0, 1) * 255).astype(np.uint8)
  return Image.fromarray(np.dstack([rgb, a]), 'RGBA')

def small(im, n):
  out = im.resize((n, n), Image.LANCZOS)
  return out.filter(ImageFilter.UnsharpMask(radius=0.6, percent=70, threshold=1)) if n <= 64 else out

if __name__ == '__main__':
  OUT.mkdir(parents=True, exist_ok=True)
  full = compose(frame=True, swords=True, cs=1.0)
  tiny = compose(frame=True, swords=False, cs=1.22, rays=False)  # 16-48 px: the shield and the Heart, bigger
  touch = compose(frame=False, swords=True, cs=0.92)   # iOS rounds the corners itself
  mask = compose(frame=False, swords=True, cs=0.76)    # Android keeps the middle 80%
  for n in (512, 192): small(full, n).save(OUT / f'icon-{n}.png', optimize=True)
  small(touch, 180).convert('RGB').save(OUT / 'apple-touch-icon.png', optimize=True)
  small(mask, 512).convert('RGB').save(OUT / 'icon-maskable-512.png', optimize=True)
  for n in (16, 32, 48): small(tiny, n).save(OUT / f'favicon-{n}.png', optimize=True)
  small(tiny, 256).save(OUT / 'favicon.ico', sizes=[(16, 16), (32, 32), (48, 48)])
  if '--preview' in sys.argv:
    dst = Path(sys.argv[sys.argv.index('--preview') + 1])
    sheet = Image.new('RGBA', (1180, 560), (230, 230, 234, 255)); sheet.paste((34, 36, 42, 255), (0, 280, 1180, 560))
    sheet.alpha_composite(small(full, 512), (10, 24)); x = 540
    for im, n in [(touch, 180), (mask, 180)]: sheet.alpha_composite(small(im, n), (x, 40)); x += 200
    x = 540
    for n in (48, 32, 16):
      for yy in (200, 330): sheet.alpha_composite(small(tiny, n), (x, yy))
      x += 70
    x = 760
    for n in (48, 32, 16): sheet.alpha_composite(small(full, n), (x, 440)); x += 70
    sheet.save(dst)
  print('wrote', ', '.join(sorted(p.name for p in OUT.iterdir())))
