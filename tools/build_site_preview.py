"""公式サイトの 確認用ページ(1ファイル・絵は 埋めこみ)。2026-12-08
python3 -I tools/build_site_preview.py OUT.html"""
import base64, re, sys
from pathlib import Path
S = Path(__file__).resolve().parent.parent / 'site'
css = (S / 'style.css').read_text()
def body(name):
    h = (S / f'{name}.html').read_text()
    m = re.search(r'<body>(.*)</body>', h, re.S)
    return m.group(1)
def img(m):
    p = S / m.group(1)
    return 'src="data:image/webp;base64,' + base64.b64encode(p.read_bytes()).decode() + '"'
pages = ['index'] + sorted(x.stem for x in S.glob('*.html') if x.stem != 'index')
parts = []
for n in pages:
    b = body(n)
    b = re.sub(r'src="(img/[^"]+)"', img, b)
    b = re.sub(r'href="([a-z0-9-]+)\.html"', r'href="#p-\1"', b)
    b = b.replace('href="./#', 'href="#').replace('href="./"', 'href="#p-index"').replace('href="play/"', 'href="https://thursdayla-droid.github.io/Monz-game/"')
    parts.append(f'<div class="pg" id="p-{n}">{b}</div>')
html = f'''<!DOCTYPE html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>MONZ 公式サイト</title>
<meta name="claude:search" content="ブラウザで遊べるモンスター育成ゲーム MONZ の公式サイトの確認用ページ。キャラクター紹介、遊び方・攻略、よくある質問、お知らせのページを切りかえて見られます。">
<meta name="claude:viewport-fit-sides" content="cover">
<link href="https://fonts.googleapis.com/css2?family=Dela+Gothic+One&display=swap" rel="stylesheet">
<style>{css}
.pg{{display:none}}.pg.on{{display:block}}
.pvbar{{background:#ffd23a;color:#16101c;font-size:13px;text-align:center;padding:4px 8px}}</style>
<div class="pvbar">確認用（「今すぐ遊ぶ」は今のゲームが開きます）</div>
{''.join(parts)}
<script>{{
const show=()=>{{const h=location.hash;let id='p-index';if(/^#p-/.test(h))id=h.slice(1);
document.querySelectorAll('.pg').forEach(p=>p.classList.toggle('on',p.id===id));
if(/^#p-/.test(h)||!h)scrollTo(0,0);else{{const t=document.getElementById(h.slice(1));t&&t.scrollIntoView();}}}};
addEventListener('hashchange',show);show();
}}</script>
'''
Path(sys.argv[1]).write_text(html, encoding='utf-8')
print(len(html))
