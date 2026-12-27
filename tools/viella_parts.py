"""キャラクター作成用に、髪・肌・瞳の範囲と、前髪を取り出す。

出力（design/viella/parts/）
  <名前>.png       すっぴん・眉なしの絵
  <名前>_mask.png  赤＝髪、緑＝肌、青＝瞳（色変えに使う）
  <名前>_bangs.png 前髪（透明つき。BANGS の範囲）
先に tools/viella_bare_eyes.py を動かしておく。
"""
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from viella_bare_eyes import EDGE, EDGE_M, ROOT

D = ROOT / "design/viella"
OUT = D / "parts"
OUT.mkdir(exist_ok=True)
BANGS = (240, 270, 790, 640)
FACE = [(262,560),(275,470),(320,390),(380,320),(450,270),(537,262),(610,275),(680,340),(735,430),(765,560),
        (740,690),(705,775),(645,858),(575,914),(517,930),(460,914),(385,850),(325,775),(290,690)]
load = lambda p: np.asarray(Image.open(D / p).convert("RGB")).astype(float)
L = lambda a: a @ [.299, .587, .114]
ramp = lambda v, a, b: np.clip((v - a) / (b - a), 0, 1)
img = lambda m: Image.fromarray((np.clip(m, 0, 1) * 255).astype("uint8"))
arr = lambda i: np.asarray(i).astype(float) / 255
grow = lambda m, n: arr(img(m).filter(ImageFilter.MaxFilter(n)))
shrink = lambda m, n: arr(img(m).filter(ImageFilter.MinFilter(n)))
blur = lambda m, n: arr(img(m).filter(ImageFilter.GaussianBlur(n)))


def poly(p):
    i = Image.new("L", (1024, 1536))
    ImageDraw.Draw(i).polygon(p, fill=255)
    return arr(i)


def masks(a, iris, ymax, extra=(), band=False):
    lum = L(a)
    dark = ramp(lum, 172, 118)
    red, green = a[..., 0] - a[..., 2], a[..., 0] - a[..., 1]
    skin = ramp(red, 28, 44) * ramp(green, 18, 29) * ramp(lum, 40, 90)
    inner = poly([(300,520),(724,520),(735,640),(700,775),(575,910),(517,926),(460,910),(330,775),(292,640)])
    core = grow(shrink((lum < 142).astype(float), 7), 7)
    near = grow(core, 13)
    fly = 1 - grow((skin * (lum > 170) > .5).astype(float), 7)  # 肌から離れた細い毛
    ok = np.maximum(near, fly)
    for p in extra:
        ok = np.maximum(ok, poly(p))
    ok[ymax:] = 0
    hair = dark * ok * (1 - inner)
    eye = np.zeros_like(lum)
    yy, xx = np.mgrid[:1536, :1024]
    ax = lambda x: np.arange(1024.) if x < 512 else 1024 - np.arange(1024.)
    for x, y, r, edge, low in iris:
        eye = np.maximum(eye, ramp(np.hypot(xx - x, yy - y), r + 1, r - .5) * ramp(lum, 185, 150)
                         * ramp(yy - np.interp(ax(x), *np.array(edge).T)[None], .2, 1.6) * ramp(yy, low + 1, low))  # まぶたの線は入れない
    skin = skin * (1 - hair) * (1 - eye)
    nose = np.zeros_like(lum)
    nose[655:725, 498:535] = 1  # 鼻先の光も肌の色といっしょに変える
    skin = np.maximum(skin, blur(nose, 2) * ramp(lum, 200, 225))
    if band:
        skin[:515] *= grow(poly(FACE), 9)[:515]  # ヘアバンドの影は肌にしない
    return hair, skin, eye


def save(name, a, m):
    Image.fromarray(a.clip(0, 255).round().astype("uint8")).save(OUT / f"{name}.png")
    Image.fromarray((np.stack(m, 2).clip(0, 1) * 255).round().astype("uint8")).save(OUT / f"{name}_mask.png")


IF = [(397.5, 559, 30, EDGE, 588.5), (628.5, 559, 30, EDGE, 588.5)]
IM = [(399.5, 541, 25.5, EDGE_M, 563.5), (626, 541, 25.5, EDGE_M, 563.5)]
FACE_M = [(262,560),(275,470),(320,390),(380,320),(450,270),(537,262),(610,275),(680,340),(735,430),(765,560),
          (738,690),(722,770),(690,832),(585,922),(520,928),(450,922),(340,832),(304,770),(288,690)]
WHO = {"f": dict(face=FACE, iris=IF, ymax=1010, brow=(286, 466, 738, 530), eyes=[(524, 1536, 318, 708), (545, 584, 300, 726)]),
       "m": dict(face=FACE_M, iris=IM, ymax=800, brow=(286, 460, 738, 524), eyes=[(511, 1536, 320, 706)])}
mirror = lambda p: [p, [(1026 - x, y) for x, y in p]]
# 名前：（横のずれの直し, 髪がある下のはし, 肩にかかる髪の範囲）
STYLES = {"f_long": (1, 1490, mirror([(178,1120),(350,1000),(345,1300),(330,1490),(230,1440),(180,1290)])),
          "f_bob": (0, 910, []),
          "f_short": (0, 870, []),
          "f_wave": (0, 1430, mirror([(62,1000),(300,1000),(355,1200),(345,1330),(250,1425),(130,1425),(95,1330),(140,1290),(62,1165)])),
          "m_center": (0, 800, []), "m_mash": (1, 800, []), "m_short": (0, 800, [])}


def style(name):
    """顔の中はすっぴんの絵、外は髪型の絵。顔にかかる髪は別の1枚に"""
    w = WHO[name[0]]
    dx, ymax, extra = STYLES[name]
    f, mf = BASE[name[0]]
    h = np.roll(load(f"hair_{name}.png"), dx, 1)
    o = load(f"face_{name[0]}_base.png")
    # 額の肌の色を元の顔にそろえる（髪は変えない。下へ向かって弱める）
    a, b = o[380:470, 420:610], h[380:470, 420:610]
    ok = (L(a) > 200) & (L(b) > 200)
    if ok.sum() > 800:
        gain = np.median(a[ok], 0) / np.median(b[ok], 0)
        print(name, "肌の色の直し", gain.round(3))
        bare_skin = ramp(L(h), 170, 205) * ramp(h[..., 0] - h[..., 2], 28, 44) * ramp(h[..., 0] - h[..., 1], 18, 29)
        bare_skin *= 1 - ramp(np.arange(1536.), 560, 760)[:, None]
        h = h * (1 + (gain - 1) * bare_skin[..., None])
    under = blur(grow((mf[0] > .1).astype(float), 5), 1)[..., None]  # まとめ髪の所は、下が肌だとみなす
    under[620:] = 0
    o = o * (1 - under) + np.array([250, 214, 195.]) * under
    inside = blur(shrink(poly(w["face"]) * (1 - grow((mf[0] > .15).astype(float), 5)), 5), 1.5)
    pic = h * (1 - inside[..., None]) + f * inside[..., None]
    al = ramp((L(o) - L(h)) / np.maximum(L(o) - 78, 40), .05, .92)
    x0, y0, x1, y1 = w["brow"]
    brow = np.zeros_like(al)
    brow[y0:y1, x0:x1] = arr(Image.open(D / f"brow_{name[0]}.png").convert("L"))
    hole = grow((brow > .08).astype(float), 5) > 0
    src = al.copy()
    raw = al.copy()
    raw[hole] = 0
    xs = np.arange(1024)
    for y, x in zip(*np.nonzero(hole)):  # 眉と重なった毛は、毛の流れにそって上と下からつなぐ
        k = (x - 515) * .0026
        ends = []
        for d in (-1, 1):
            n = 1
            while hole[y + d * n, int(round(x + k * d * n))]:
                n += 1
            ends.append((n, np.interp(x + k * d * n, xs, src[y + d * n])))
        (n0, a0), (n1, a1) = ends
        al[y, x] = (a0 * n1 + a1 * n0) / (n0 + n1)
    zone = np.ones_like(al)
    for a, b, c, d in w["eyes"]:
        zone[a:b, c:d] = 0
    zone[640:] = 0
    full = al
    al = inside * al / np.maximum(1 - (1 - inside) * al, .02)  # ふちで、外の絵とぴったりつながる濃さ
    al = al * blur(zone, 3)
    t = np.array([100, 64, 52.])
    col = np.where(raw[..., None] > .5, (h - (1 - raw[..., None]) * o) / np.maximum(raw[..., None], .5), t)
    col = np.where((hole & (full > .6))[..., None], h, col).clip(20, 190)
    bx = BANGS
    Image.fromarray(np.dstack([col, al * 255]).round().astype("uint8")[bx[1]:bx[3], bx[0]:bx[2]], "RGBA").save(OUT / f"{name}_bangs.png")
    save(name, pic, masks(pic, w["iris"], ymax, extra))


BASE = {}
for g in "fm":
    a = load(f"face_{g}_bare.png")
    BASE[g] = a, masks(a, WHO[g]["iris"], WHO[g]["ymax"], band=True)
    save(g + "_up", *BASE[g])

if __name__ == "__main__":
    from concurrent.futures import ProcessPoolExecutor
    with ProcessPoolExecutor() as ex:
        list(ex.map(style, STYLES))
