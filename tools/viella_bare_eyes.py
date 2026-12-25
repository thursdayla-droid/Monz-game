"""元の顔の絵から、目の上の太い線と目じりのはねを消して、すっぴんの目にする。

元の絵 design/viella/face_f_base.png は変えない。design/viella/face_f_bare.png を作る。
消した所は、すぐ上のまぶたの色でうめて、目のきわに細い茶色の線だけ残す。
眉は、元の毛の流れのまま別の絵（brow_f.png。白いほど濃い）に取り出し、下の肌をうめる。
"""
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
S = 8  # なめらかに塗るための倍率
X0, Y0, X1, Y1 = 296, 505, 476, 600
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


# 男性の目
TOP_M = [(306,545),(322,542),(332,538),(342,532),(355,526.5),(370,522.5),(392,520),(410,521.5),(425,526.5),(440,537),(450,548),(460,560)]
EDGE_M = [(340,544),(346,541),(356,535.5),(366,532),(378,530),(398,529),(412,530.5),(422,533),(432,538),(442,545),(450,553),(457,560)]


def bare(img, TOP=TOP, EDGE=EDGE, low_y=573.0):
    e0 = EDGE[0][0]
    b = low_y - 573  # 目の高さの差
    a = np.asarray(img).astype(float)
    crop = a[Y0:Y1, X0:X1].copy()
    xs = np.arange(X0, X1)
    top = curve(TOP, np.clip(xs, TOP[0][0], 460))
    # 線のすぐ上と、目じりではすぐ下の肌の色
    pick = lambda ys: np.array([a[int(round(y)) - 1:int(round(y)) + 2, x].mean(0) for x, y in zip(xs, ys)])
    k = np.hanning(17); k /= k.sum()
    flat = lambda c: np.stack([np.convolve(np.pad(c[:, i], 8, "edge"), k, "valid") for i in range(3)], 1)
    # すぐ上は二重の線があるので、その近くでいちばん明るい肌の色を使う
    def bright(x, y):
        c = a[int(y) - 14:int(y), x]
        return c[np.argsort(c.sum(1))[-4:]].mean(0)
    up = flat(np.array([bright(x, y) for x, y in zip(xs, top)]))
    low = flat(pick(np.full(len(xs), low_y)))
    yy = np.arange(Y0, Y1)[:, None]
    t = np.clip((yy - top[None]) / 10, 0, 1)[..., None]
    side = np.clip((e0 + 6 - xs) / 10, 0, 1)[None, :, None]
    fill = up[None] * (1 - t * side) + low[None] * t * side
    fill = fill * (1 - .05 * t * (1 - side))  # 目のきわは少しだけ暗く
    # 消す範囲：元の線の上のふち〜目のきわ
    ex = np.linspace(e0, 457, 200)
    tx = np.linspace(TOP[0][0], 460, 240)
    band = [(x, y - .8 - 3 * np.exp(-((x - 344) / 16) ** 2)) for x, y in zip(tx, curve(TOP, tx))] + [(460, 582 + b)] + \
           [(x, y) for x, y in zip(ex, curve(EDGE, ex))][::-1] + [(e0 - 6, 568.5 + b), (e0 - 18, 570.5 + b), (TOP[0][0], 570 + b)]
    m = small(mask(band), .5)
    crop = crop * (1 - m) + fill * m
    # 目のきわの細い線
    u = (ex - e0) / (457 - e0)
    w = 3.0 * np.minimum(1, np.minimum(u * 5 + .25, (1 - u) * 4 + .3))
    y = curve(EDGE, ex)
    line = [(p, q - r) for p, q, r in zip(ex, y, w)] + [(p, q + .6) for p, q in zip(ex, y)][::-1]
    lm = small(mask(line), .4) * .82
    crop = crop * (1 - lm) + np.array([92, 60, 50.]) * lm
    a[Y0:Y1, X0:X1] = crop
    return Image.fromarray(a.clip(0, 255).round().astype("uint8"))


flip = lambda i: i.transpose(Image.FLIP_LEFT_RIGHT)
BROW = (286, 466, 738, 530)  # makeup.html の BROW と同じ
SHAPE = [(293,517),(293,505),(312,489),(335,479),(380,474),(430,476),(470,485),(486,512),(480,524),(440,518),(400,509),(350,504),(312,512)]


BROW_M = (286, 460, 738, 524)
SHAPE_M = [(298,503),(299,490),(318,477),(345,466),(395,471),(445,478),(470,484),(487,510),(481,521),(440,514),(400,505.5),(350,499),(312,502)]


def brows(img, BROW=BROW, SHAPE=SHAPE):
    """眉を取り出す。戻り値は（眉のない顔、眉の濃さ、眉の色）"""
    a = np.asarray(img).astype(float)
    x0, y0, x1, y1 = BROW
    c = a[y0:y1, x0:x1]
    m = Image.new("L", (x1 - x0, y1 - y0))
    for poly in (SHAPE, [(1024 - x, y) for x, y in SHAPE]):
        ImageDraw.Draw(m).polygon([(x - x0, y - y0) for x, y in poly], fill=255)
    area = np.asarray(m) > 0
    lum = c @ [.299, .587, .114]
    dark = Image.fromarray(((lum < 205) & area).astype("uint8") * 255).filter(ImageFilter.MaxFilter(7))
    hole = (np.asarray(dark) > 0) & area
    # まわりの肌の色を、なめらかに中へ広げる
    bg = c.copy()
    bg[hole] = c[~hole & area].mean(0)
    for _ in range(1500):
        q = np.pad(bg, ((1, 1), (1, 1), (0, 0)), "edge")
        bg[hole] = ((q[:-2, 1:-1] + q[2:, 1:-1] + q[1:-1, :-2] + q[1:-1, 2:]) / 4)[hole]
    lb = bg @ [.299, .587, .114]
    tone = c[hole & (lum < np.percentile(lum[hole], 6))].mean(0)
    al = np.clip((lb - lum - 3) / (lb - tone @ [.299, .587, .114] - 3), 0, 1) * hole
    out = a.copy()
    out[y0:y1, x0:x1] = bg
    return Image.fromarray(out.clip(0, 255).round().astype("uint8")), Image.fromarray((al * 255).astype("uint8")), tone


if __name__ == "__main__":
    for g, eye, brow in (("f", {}, {}), ("m", dict(TOP=TOP_M, EDGE=EDGE_M, low_y=551.0), dict(BROW=BROW_M, SHAPE=SHAPE_M))):
        im = Image.open(ROOT / f"design/viella/face_{g}_base.png").convert("RGB")
        face = bare(flip(bare(flip(im), **eye)), **eye)
        face, hair, tone = brows(face, **brow)
        face.save(ROOT / f"design/viella/face_{g}_bare.png")
        hair.save(ROOT / f"design/viella/brow_{g}.png")
        print(g, "眉の色 #%02x%02x%02x" % tuple(int(v) for v in tone))
