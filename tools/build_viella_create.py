"""Viella キャラクター作成のページを作るとメイク（絵と viella/makeup_in.html を viella/create.html に埋め込む）。

先に tools/viella_bare_eyes.py → tools/viella_parts.py。
使い方: python3 tools/build_viella_create.py 出力先.html
"""
import base64, io, json, sys
from PIL import Image
from viella_bare_eyes import ROOT
from viella_clothes import WEAR
from viella_parts import STYLES

D = ROOT / "design/viella"


def uri(im, fmt, **kw):
    b = io.BytesIO()
    im.save(b, fmt, **kw)
    return f"data:image/{fmt.lower()};base64," + base64.b64encode(b.getvalue()).decode()


src = {}
for n in ("f_up", "m_up", *STYLES):
    src[n] = uri(Image.open(D / f"parts/{n}.png").convert("RGB"), "JPEG", quality=92, subsampling=0)
    src[n + "_mask"] = uri(Image.open(D / f"parts/{n}_mask.png"), "PNG", optimize=True)
for n in STYLES:
    src[n + "_bangs"] = uri(Image.open(D / f"parts/{n}_bangs.png"), "PNG", optimize=True)
for g in "fm":
    a = Image.open(D / f"brow_{g}.png").convert("L")
    i = Image.new("RGBA", a.size)
    i.putalpha(a)
    src[g + "_brow"] = uri(i, "PNG", optimize=True)
C = D / "clothes"
wear = {}
for n in ("body_f", "body_m", *WEAR):
    i = Image.open(C / f"{n}.png")
    b = i.getchannel("A").getbbox()
    wear[n] = [*b, uri(i.crop(b), "WEBP", quality=90, method=6)]
    if n in WEAR:
        k = Image.open(C / f"{n}_keep.png").convert("L")
        a = Image.new("RGBA", k.size)
        a.putalpha(k)
        wear[n].append(uri(a, "WEBP", lossless=True))
for n in ("f_up", "m_up", *STYLES):
    k = Image.open(C / f"cut_{n}.png").convert("L")
    src[n + "_cut"] = uri(k, "PNG", optimize=True)
html = (ROOT / "viella/create.html").read_text().replace("%%MAKEUP%%", (ROOT / "viella/makeup_in.html").read_text()).replace("%%DRESS%%", (ROOT / "viella/dress_in.html").read_text().replace("%%WEAR%%", json.dumps(wear))).replace("%%SRC%%", json.dumps(src))
open(sys.argv[1], "w").write(html)
print(sys.argv[1], len(html) // 1024, "KB")
