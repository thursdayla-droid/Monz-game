"""元の顔の絵から、目の上の太い線と目じりのはねを消して、すっぴんの目にする。

元の絵 design/viella/face_f_base.png は変えない。design/viella/face_f_bare.png を作る。
消した所は、すぐ上のまぶたの色でうめて、目のきわに細い茶色の線だけ残す。
"""
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
S = 8  # なめらかに塗るための倍率
X0, Y0, X1, Y1 = 296, 515, 476, 600
# 左の目（右は左右反転して同じ処理）。TOP＝元の線の上のふち、EDGE＝目のきわ
TOP = [(300,566),(312,564),(320,560),(330,555),(345,547),(360,539),(375,534.5),(392,532),(410,534),(425,539),(440,549),(450,562),(460,579)]
EDGE = [(336,565),(340,561.5),(350,554.5),(360,549.5),(372,545.5),(384,543),(396,542.5),(410,544.5),(423,549.5),(432,555),(440,561.5),(450,572.5),(457,580)]


def curve(p, x):
    """点を通るなめらかな線の高さ"""
    px, py = np.array(p, float).T
    m = np.gradient(py, px)
    i = np.clip(np.searchsorted(px, x) - 1, 0, len(px) - 2)
    h = px[i + 1] - px[i]
    t = np.clip((x - px[i]) / h, 0, 1)
    return ((2*t**3 - 3*t**2 + 1) * py[i] + (t**3 - 2*t**2 + t) * h * m[i]
            + (-2*t**3 + 3*t**2) * py[i + 1] + (t**3 - t**2) * h * m[i + 1])


def mask(poly):
    im = Image.new("L", ((X1 - X0) * S, (Y1 - Y0) * S))
    ImageDraw.Draw(im).polygon([((x - X0) * S, (y - Y0) * S) for x, y in poly], fill=255)
    return im


def small(im, blur):
    im = im.filter(ImageFilter.GaussianBlur(blur * S)).resize((X1 - X0, Y1 - Y0), Image.BOX)
    return np.asarray(im).astype(float)[..., None] / 255


def bare(img):
    a = np.asarray(img).astype(float)
    crop = a[Y0:Y1, X0:X1].copy()
    xs = np.arange(X0, X1)
    top = curve(TOP, np.clip(xs, 300, 460))
    # 線のすぐ上と、目じりではすぐ下の肌の色
    pick = lambda ys: np.array([a[int(round(y)) - 1:int(round(y)) + 2, x].mean(0) for x, y in zip(xs, ys)])
    k = np.hanning(17); k /= k.sum()
    flat = lambda c: np.stack([np.convolve(np.pad(c[:, i], 8, "edge"), k, "valid") for i in range(3)], 1)
    # すぐ上は二重の線があるので、その近くでいちばん明るい肌の色を使う
    def bright(x, y):
        c = a[int(y) - 14:int(y), x]
        return c[np.argsort(c.sum(1))[-4:]].mean(0)
    up = flat(np.array([bright(x, y) for x, y in zip(xs, top)]))
    low = flat(pick(np.full(len(xs), 573.0)))
    yy = np.arange(Y0, Y1)[:, None]
    t = np.clip((yy - top[None]) / 10, 0, 1)[..., None]
    side = np.clip((342 - xs) / 10, 0, 1)[None, :, None]
    fill = up[None] * (1 - t * side) + low[None] * t * side
    fill = fill * (1 - .05 * t * (1 - side))  # 目のきわは少しだけ暗く
    # 消す範囲：元の線の上のふち〜目のきわ
    ex = np.linspace(336, 457, 200)
    tx = np.linspace(300, 460, 240)
    band = [(x, y - .8 - 3 * np.exp(-((x - 344) / 16) ** 2)) for x, y in zip(tx, curve(TOP, tx))] + [(460, 582)] + \
           [(x, y) for x, y in zip(ex, curve(EDGE, ex))][::-1] + [(330, 568.5), (318, 570.5), (300, 570)]
    m = small(mask(band), .5)
    crop = crop * (1 - m) + fill * m
    # 目のきわの細い線
    u = (ex - 336) / 121
    w = 3.0 * np.minimum(1, np.minimum(u * 5 + .25, (1 - u) * 4 + .3))
    y = curve(EDGE, ex)
    line = [(p, q - r) for p, q, r in zip(ex, y, w)] + [(p, q + .6) for p, q in zip(ex, y)][::-1]
    lm = small(mask(line), .4) * .82
    crop = crop * (1 - lm) + np.array([92, 60, 50.]) * lm
    a[Y0:Y1, X0:X1] = crop
    return Image.fromarray(a.clip(0, 255).round().astype("uint8"))


im = Image.open(ROOT / "design/viella/face_f_base.png").convert("RGB")
flip = lambda i: i.transpose(Image.FLIP_LEFT_RIGHT)
bare(flip(bare(flip(im)))).save(ROOT / "design/viella/face_f_bare.png")
