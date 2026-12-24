"""Viella メイク試作のページを作る。

すっぴんの目にした絵（design/viella/face_f_bare.png。tools/viella_bare_eyes.py で元の絵から作る）を軽くした絵と「肌の範囲」の絵を
viella/makeup.html に埋め込んで 1つのページにする。
使い方: python3 tools/build_viella.py 出力先.html
"""
import base64, io, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
BOX = (240, 290, 790, 960)  # makeup.html の X,Y,W,H と同じ
FACE = [(262,560),(275,470),(320,390),(380,320),(450,285),(537,280),(610,290),(680,340),(735,430),(765,560),
        (740,690),(705,775),(645,858),(575,914),(517,930),(460,914),(385,850),(325,775),(290,690)]


def uri(im, fmt, mime, **kw):
    b = io.BytesIO()
    im.save(b, fmt, **kw)
    return f"data:{mime};base64," + base64.b64encode(b.getvalue()).decode()


im = Image.open(ROOT / "design/viella/face_f_bare.png").convert("RGB")
a = np.asarray(im).astype(float)
# 明るい所＝肌。髪・眉・目の線は暗いので外れる
lum = a @ [0.299, 0.587, 0.114]
skin = np.clip((lum - 150) / 35, 0, 1) * 255
poly = Image.new("L", im.size)
ImageDraw.Draw(poly).polygon(FACE, fill=255)
poly = poly.filter(ImageFilter.GaussianBlur(3))
m = Image.fromarray((skin * np.asarray(poly) / 255).astype("uint8")).filter(ImageFilter.GaussianBlur(0.8)).crop(BOX)
mask = Image.new("RGBA", m.size)
mask.putalpha(m)
html = (ROOT / "viella/makeup.html").read_text()
html = html.replace("%%FACE%%", uri(im, "JPEG", "image/jpeg", quality=93, subsampling=0))
hair = Image.open(ROOT / "design/viella/brow_f.png").convert("L")
brow = Image.new("RGBA", hair.size)
brow.putalpha(hair)
html = html.replace("%%BROW%%", uri(brow, "PNG", "image/png", optimize=True))
html = html.replace("%%SKIN%%", uri(mask, "PNG", "image/png", optimize=True))
Path(sys.argv[1]).write_text(html)
print(sys.argv[1], len(html) // 1024, "KB")
