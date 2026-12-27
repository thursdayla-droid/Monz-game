"""着せ替え用に、体・服・髪型の切り抜きを作る。

もと：design/viella/body_*_base.png（土台）、wear/<名前>.png（土台に1つだけ着せた絵）
出力：design/viella/clothes/
  body_<f|m>.png  背景なしの体（頭は首まで。顔はキャラクター作成のものを重ねる）
  <服>.png        服だけ（透明つき・同じ大きさ）。靴は足ごと入れかえる
  <服>_keep.png   その服を着た時に、体を残す所
  cut_<髪型>.png  顔の絵の、背景を抜くための濃さ（明るい＝残す）
服を足すとき：wear/ に絵を置き、WEAR に1行足す。
"""
from collections import deque
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from viella_bare_eyes import ROOT
from viella_parts import STYLES

D = ROOT / "design/viella"
OUT = D / "clothes"
OUT.mkdir(exist_ok=True)
# 名前：（種類, 服がある高さの上, 下）
WEAR = {"f_blouse": ("top", 255, 775), "f_knit": ("top", 280, 775), "f_skirt": ("bottom", 552, 1245), "f_denim": ("bottom", 580, 1410), "f_pumps": ("shoes", 1385, 1536),
        "m_tee": ("top", 272, 772), "m_shirt": ("top", 240, 795), "m_slacks": ("bottom", 645, 1395), "m_denim": ("bottom", 632, 1395), "m_sneaker": ("shoes", 1368, 1536)}
NECK = {"f": 256, "m": 256}
load = lambda p: np.asarray(Image.open(p).convert("RGB")).astype(float)
im = lambda m: Image.fromarray((np.clip(m, 0, 1) * 255).astype("uint8"))
arr = lambda i: np.asarray(i).astype(float) / 255
F = lambda m, k, n: arr(im(m).filter({"max": ImageFilter.MaxFilter, "min": ImageFilter.MinFilter, "med": ImageFilter.MedianFilter, "blur": ImageFilter.GaussianBlur}[k](n)))


def outside(a, tol=13):
    """背景（ふちから続いている、背景と近い色の所）と、その色"""
    bg = np.median(np.concatenate([a[:, :20].reshape(-1, 3), a[:, -20:].reshape(-1, 3)]), 0)
    near = F((np.abs(a - bg).max(2) < tol).astype(float), "med", 3)
    big = Image.new("L", (a.shape[1] + 2, a.shape[0] + 2), 255)
    big.paste(im(near), (1, 1))
    ImageDraw.floodfill(big, (0, 0), 128)
    return np.asarray(big)[1:-1, 1:-1] == 128, bg


def fill(m):
    """中の穴をうめる"""
    big = Image.new("L", (m.shape[1] + 2, m.shape[0] + 2), 0)
    big.paste(im(m), (1, 1))
    ImageDraw.floodfill(big, (0, 0), 128)
    return (np.asarray(big)[1:-1, 1:-1] != 128).astype(float)


def big_parts(m, part=.2):
    """小さなごみを捨てる"""
    m = m > .5
    seen = np.zeros_like(m)
    keep = np.zeros_like(m)
    found = []
    for y, x in zip(*np.nonzero(m)):
        if seen[y, x]:
            continue
        q, c = deque([(y, x)]), []
        seen[y, x] = True
        while q:
            p = q.popleft()
            c.append(p)
            for d in ((0, 1), (1, 0), (0, -1), (-1, 0)):
                v, u = p[0] + d[0], p[1] + d[1]
                if 0 <= v < m.shape[0] and 0 <= u < m.shape[1] and m[v, u] and not seen[v, u]:
                    seen[v, u] = True
                    q.append((v, u))
        found.append(c)
    for c in found:
        if len(c) >= part * max(map(len, found)):
            keep[tuple(np.array(c).T)] = True
    return keep.astype(float)


def shadow_off(m, a, o, sil, tight):
    """服のふちに残った、肌や下着にうつった影を捨てる（外からたどり、服の線で止まる）"""
    k = a / np.maximum(o, 1)
    like = (k.min(2) > .66) & (k.max(2) < 1.04) & (np.ptp(k, 2) < tight) & (m > .5)
    m = m.copy()
    q = deque(zip(*np.nonzero((F((m < .5).astype(float), "max", 3) > .5) & like & (F(((m < .5) & (sil > .5)).astype(float), "max", 3) > .5))))
    while q:
        y, x = q.popleft()
        if m[y, x] < .5:
            continue
        m[y, x] = 0
        for d in ((0, 1), (1, 0), (0, -1), (-1, 0)):
            v, u = y + d[0], x + d[1]
            if like[v, u] and m[v, u] > .5:
                q.append((v, u))
    return m


def unmix(a, al, bg):
    k = np.maximum(al, .35)[..., None]
    return ((a - (1 - k) * bg) / k).clip(0, 255)


def save(p, rgb, al):
    Image.fromarray(np.dstack([rgb, al * 255]).round().clip(0, 255).astype("uint8"), "RGBA").save(p)


def body(g):
    a = load(D / f"body_{g}_base.png")
    out, bg = outside(a)
    al = F(F(1 - out.astype(float), "min", 3), "blur", .7)
    al[:NECK[g]] = 0
    save(OUT / f"body_{g}.png", unmix(a, al, bg), al)


def wear(n):
    kind, y0, y1 = WEAR[n]
    a = load(D / f"wear/{n}.png")
    o = load(D / f"body_{n[0]}_base.png")
    out, bg = outside(a)
    sil = 1 - out.astype(float)
    if kind == "shoes":
        m = sil.copy()
    else:
        _, bo = outside(o)
        d = np.abs((a - bg) - (o - bo)).max(2)
        m = (d > 13).astype(float) * sil
        m[:y0] = m[y1:] = 0
        m = F(F(m, "max", 5), "min", 5)
        m = F(F(fill(m) * sil, "min", 5), "max", 5) * sil
    m[:y0] = m[y1:] = 0
    if kind != "shoes":
        m = shadow_off(m, a, o + bg - bo, sil, .03 if n == "f_knit" else .09)
        if kind == "bottom":  # すその下に残った足首を捨てる（今の4つは、どれも暗い生地）
            m[y1 - 60:] *= F(F((a[y1 - 60:].mean(2) < 125).astype(float), "max", 9), "min", 9)
        m = F(F(m, "min", 5), "max", 5) * sil
    if n == "f_knit":  # すその線（弓なり）より下に残った下着を捨てる
        y, x = np.mgrid[:1536, :1024]
        m[(y > 755 - 18 * ((x - 509) / 143) ** 2) & (abs(x - 509) < 150) & (y > 700)] = 0
    m = big_parts(m)
    edge = F(F(sil, "min", 3), "blur", .7)
    al = np.minimum(np.clip((F(m, "blur", 1.4) - .4) / .3, 0, 1), edge)
    im(edge).save(OUT / f"{n}_keep.png")  # この服を着た時に、体を残す所（ほかは背景）
    rgb = unmix(a, al, bg)
    if kind == "shoes":
        al = al * np.clip((np.arange(1536.) - y0) / 12, 0, 1)[:, None]
    save(OUT / f"{n}.png", rgb, al)
    yy, xx = np.nonzero(al > .5)
    return n, xx.min(), yy.min(), xx.max(), yy.max()


def cut(n):
    src = f"hair_{n}.png" if n in STYLES else f"face_{n[0]}_base.png"
    a = load(D / src)
    if n in STYLES:
        a = np.roll(a, STYLES[n][0], 1)
    out, _ = outside(a, 14)
    al = F(1 - out.astype(float), "blur", .8)
    im(np.clip(al * 1.5 - .5, 0, 1)).save(OUT / f"cut_{n}.png")


def job(t):
    return globals()[t[0]](t[1])


if __name__ == "__main__":
    jobs = [("wear", n) for n in WEAR] + [("body", g) for g in "fm"] + [("cut", n) for n in ("f_up", "m_up", *STYLES)]
    with ProcessPoolExecutor() as ex:
        for r in ex.map(job, jobs):
            if r:
                print(*r)
