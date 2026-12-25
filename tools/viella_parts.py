"""キャラクター作成用に、髪・肌・瞳の範囲と、前髪を取り出す。

出力（design/viella/parts/）
  <名前>.png       すっぴん・眉なしの絵
  <名前>_mask.png  赤＝髪、緑＝肌、青＝瞳（色変えに使う）
  f_long_bangs.png 前髪（透明つき。BANGS の範囲）
先に tools/viella_bare_eyes.py を動かしておく。
"""
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from viella_bare_eyes import ROOT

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


def masks(a, iris, ymax, extra=()):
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
    for x, y, r in iris:
        eye = np.maximum(eye, ramp(np.hypot(xx - x, yy - y), r + 1, r - .5) * ramp(lum, 185, 150))
    skin = skin * (1 - hair) * (1 - eye)
    face = grow(poly(FACE), 9)
    skin[:515] *= face[:515]  # ヘアバンドの影は肌にしない
    return hair, skin, eye


def save(name, a, m):
    Image.fromarray(a.clip(0, 255).round().astype("uint8")).save(OUT / f"{name}.png")
    Image.fromarray((np.stack(m, 2).clip(0, 1) * 255).round().astype("uint8")).save(OUT / f"{name}_mask.png")


IF = [(397.5, 559, 30), (628.5, 559, 30)]
IM = [(399.5, 541, 25.5), (626, 541, 25.5)]
f = load("face_f_bare.png")
mf = masks(f, IF, 1010)
save("f_up", f, mf)
m = load("face_m_bare.png")
save("m_up", m, masks(m, IM, 800))

# 女性ロング：顔の中はすっぴんの絵、外は髪型の絵。前髪は別の1枚に
h = np.roll(load("hair_f_long.png"), 1, 1)
o = load("face_f_base.png")
under = blur(grow((mf[0] > .1).astype(float), 5), 1)[..., None]  # まとめ髪の所は、下が肌だとみなす
under[620:] = 0
o = o * (1 - under) + np.array([250, 214, 195.]) * under
inside = blur(shrink(poly(FACE) * (1 - grow((mf[0] > .15).astype(float), 5)), 5), 1.5)
pic = h * (1 - inside[..., None]) + f * inside[..., None]
al = ramp((L(o) - L(h)) / np.maximum(L(o) - 78, 40), .05, .92)
x0, y0, x1, y1 = 286, 466, 738, 530
brow = np.zeros_like(al)
brow[y0:y1, x0:x1] = arr(Image.open(D / "brow_f.png"))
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
zone[524:, 318:708] = 0
zone[545:584, 300:726] = 0
zone[640:] = 0
al = inside * al / np.maximum(1 - (1 - inside) * al, .02)  # ふちで、外の絵とぴったりつながる濃さ
al = al * blur(zone, 3)
t = np.array([100, 64, 52.])
col = np.where(raw[..., None] > .5, (h - (1 - raw[..., None]) * o) / np.maximum(raw[..., None], .5), t).clip(20, 190)
bx = BANGS
Image.fromarray(np.dstack([col, al * 255]).round().astype("uint8")[bx[1]:bx[3], bx[0]:bx[2]], "RGBA").save(OUT / "f_long_bangs.png")
side = [(178,1120),(350,1000),(345,1300),(330,1490),(230,1440),(180,1290)]
save("f_long", pic, masks(pic, IF, 1490, [side, [(1026 - x, y) for x, y in side]]))
