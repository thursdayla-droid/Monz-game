"""全身の土台に、キャラクター作成の顔と髪がつながるかの確認（着せ替えの下調べ）。
使い方: python3 tools/viella_body_test.py 出力先.png
"""
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from viella_bare_eyes import ROOT

D = ROOT / "design/viella"
# 倍率, 顔の絵の(512, 目の高さ)が来る所, つなぐ高さ（全身の絵の座標）, 肩にかかる髪か
FIT = {"f": (.2665, 512, 153, 559, 266, 284), "m": (.2475, 510, 161, 541, 262, 282)}


def cut(im):
    """背景を抜く（ふちから続いている、背景と近い色）"""
    a = np.asarray(im.convert("RGB")).astype(float)
    bg = np.median(np.concatenate([a[:40].reshape(-1, 3), a[:, :20].reshape(-1, 3)]), 0)
    near = Image.fromarray(((np.abs(a - bg).max(2) < 14) * 255).astype("uint8")).filter(ImageFilter.MedianFilter(3))
    w, h = near.size
    big = Image.new("L", (w + 2, h + 2), 255)
    big.paste(near, (1, 1))
    ImageDraw.floodfill(big, (0, 0), 128)
    al = Image.fromarray(((np.asarray(big)[1:-1, 1:-1] != 128) * 255).astype("uint8"))
    return a, np.asarray(al.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(.8))) / 255., bg


def person(g, hair):
    b, ba, bg = cut(Image.open(D / f"body_{g}_base.png"))
    s, cx, ey, fy, t0, t1 = FIT[g]
    p = Image.open(D / f"parts/{g}_{hair}.png").convert("RGB")
    br = Image.open(D / f"brow_{g}.png").convert("L")
    p.paste((110, 73, 62), (286, 466 if g == "f" else 460), br)
    bf = D / f"parts/{g}_{hair}_bangs.png"
    if bf.exists():
        i = Image.open(bf)
        p.paste(i, (240, 270), i)
    h, ha, _ = cut(p)
    hm = np.asarray(Image.open(D / f"parts/{g}_{hair}_mask.png").convert("RGB"))[..., 0] / 255.
    W, H = 1024, 1536
    # 全身の絵の座標 → 顔の絵の座標
    aff = (1 / s, 0, 512 - cx / s, 0, 1 / s, fy - ey / s)
    lay = np.dstack([h * ha[..., None], ha * 255, hm * 255])
    red = [Image.fromarray(lay[..., k].astype("float32")).resize((int(W * s), int(H * s)), Image.LANCZOS) for k in range(5)]
    x0, y0 = cx - 512 * s, ey - fy * s
    out = [np.asarray(c.transform((W, H), Image.AFFINE, (1, 0, -x0, 0, 1, -y0), Image.BICUBIC)).clip(0, 255) for c in red]
    hp, hal, hh = np.dstack(out[:3]), out[3] / 255, out[4] / 255
    yy = np.arange(H)[:, None]
    down = np.clip((yy - t0) / (t1 - t0), 0, 1)
    w = np.maximum(hal * (1 - down), hh)  # 首から上は顔の絵、下は体。髪は体の上
    body = ba * down
    hp = hp / np.maximum(hal, .02)[..., None]
    # 体の肌の色を、顔の首の色に合わせる
    al = w + body * (1 - w)
    rgb = hp * w[..., None] + b * (body * (1 - w))[..., None]
    return rgb + bg * (1 - al)[..., None]


if __name__ == "__main__":
    sh = Image.new("RGB", (2700, 1500))
    for k, (g, h) in enumerate([("f", "long"), ("f", "wave"), ("f", "short"), ("m", "center"), ("m", "short")]):
        a = Image.fromarray(person(g, h).clip(0, 255).astype("uint8"))
        sh.paste(a.resize((540, 810)), (540 * k, 0))
        sh.paste(a.crop((332, 10, 692, 470)).resize((540, 690)), (540 * k, 810))
    sh.save(sys.argv[1])
