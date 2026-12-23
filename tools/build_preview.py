"""確認用ページ(1つのHTMLに絵と曲を埋め込んだもの)を作る。企画者がiPhoneで遊んで確かめるためのページ。
使い方: rm -rf dist && npm run build && python3 -I tools/build_preview.py <出力先.html>
- 出力先のファイルがすでにあれば、その中の古いゲームを差しかえる(なければ下の HTML のひな形から作る)
- iPhone で開けるように 15MB より小さくする(15MB をこえると開けなかった 2026-10-21)。圧縮は確認用ページだけ(ゲーム本体の素材はそのまま)
- 新しい素材のフォルダを足したら、下の paths にも足す
- 確認用ページは2つ(企画者 2026-10-29「ミスクラッシュの確認用は分けて良い」。カードが100枚以上になっても15MBに収まるように):
  ・ゲームの確認用ページ: python3 -I tools/build_preview.py <出力先.html>
    MYTHCLASH のカードの絵だけ入れない(カードはプログラムの絵になる)。ほかは全部
  ・MYTHCLASH の確認用ページ: python3 -I tools/build_preview.py <出力先.html> --myth
    MYTHCLASH の絵・曲・効果音だけ。MYTHCLASH のタイトルから始まる(もどるの代わりに確認用のボタン)
"""
import base64, hashlib, struct, glob, io, json, os, subprocess, sys, tempfile
from PIL import Image
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
out = sys.argv[1]
MYTH = '--myth' in sys.argv[2:]
# 2026-11-08: 麻雀RPG の 確認用ページ(--mahjong)。牌の 絵と 音だけ。TAP TO START → 対局
MJ = '--mahjong' in sys.argv[2:]
# 2026-11-10: MONZ SLOT の 確認用ページ(--slot)。絵は ない(図柄は プログラムの 仮の 絵)。曲は main と 効果音だけ
SLOT = '--slot' in sys.argv[2:]
# 3Dオートバトルの確認用ページ(2026-11-01)。絵は入れない(仮の人形なので)。曲はバトルの1曲だけ
# 2026-11-05: STREET KING(ストーリー)の 確認用ページ(--story)。10種族の 第1形態の モデル + 一枚絵
STORY = '--story' in sys.argv[2:]
# 2026-11-24 9つめ: 冒険(--adv)。10種族の 第1形態の モデル + 敵の 絵。開くと 冒険から(STREET KING の ページが 15MB に 入らなくなったため)
RPG = '--rpg' in sys.argv[2:]
# 2026-12-01 11こめ: 装備確認(--gear)。冒険の ページに 入りきらない 頭・体の 3D。剣・弓・杖の 3D は 入れない
GEARP = '--gear' in sys.argv[2:]
# 2026-12-02 12こめ: はじめの 話(--intro)。キャラが 起きる 一枚絵 ぜんぶ。冒険の ページに 入りきらない(冒険の ページは BUNK だけ)。装備の 3D は 入れない
# 2026-12-18 企画者の エンディングの 一枚絵 5枚(ending_1〜5)と エンディングの 曲も この ページに 入れる(冒険・ワールド5 の ページには 入りきらない)
INTRO = '--intro' in sys.argv[2:]
# 2026-12-14 13こめ: ワールド4(--w4)。冒険の ページ + 雷の大ワシの 3D。15MB に 入れる ため ほかの ワールドの ボスの 3D は 入れない
W4P = '--w4' in sys.argv[2:]
# 2026-12-15 14こめ: ワールド5(--w5)。冒険の ページ + 鏡の魔女・魔王(2つ)の 3D。ほかの ワールドの ボスの 3D は 入れない
W5P = '--w5' in sys.argv[2:]
RPG = RPG or GEARP or INTRO or W4P or W5P
ADV = '--adv' in sys.argv[2:] or RPG
B3D = '--b3d' in sys.argv[2:] or '--b3d2' in sys.argv[2:] or STORY or ADV
# 2026-11-04: 10体の3Dモデルは 1ページ(15MB)に入らないので、新しい5体(RIOT など)は 2つめのページ(--b3d2)。相手の BUNK の3体は 両方に入れる
B3D2 = '--b3d2' in sys.argv[2:]
# 2026-11-15 8つめ: お世話の 姿(全種族の 姿・気持ちの 絵)。ゲームの ページに 入りきらないので、ミニゲームの 絵・曲を 外した ページ
CARE = '--care' in sys.argv[2:]
NEW5 = ('riot', 'rioter', 'riotrax', 'grit', 'gritter', 'gritbull', 'snek', 'sneker', 'snekxus', 'vybe', 'vyga', 'vygard', 'shellz', 'sheld', 'sheldozer')
if not os.path.exists(out):
    open(out, 'w').write('<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>' + ('STREET KING 確認用' if STORY else 'はじめの話・エンディング 確認用' if INTRO else 'ワールド4 確認用' if W4P else 'ワールド5 確認用' if W5P else '装備確認' if GEARP else '擬人化RPG 試作' if RPG else '冒険 確認用' if ADV else '3Dバトル 確認用2' if B3D2 else '3Dバトル 確認用' if B3D else 'MYTHCLASH 確認用' if MYTH else 'ROYAL JACKPOT 確認用' if SLOT else 'お世話 確認用' if CARE else 'MONZ') + '</title>'
                         '<style>html,body{margin:0;height:100%;background:#1b1024;overflow:hidden;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;touch-action:none}#game{width:100%;height:100%}</style></head>'
                         '<body><div id="boot" style="color:#fff;font:20px sans-serif;text-align:center;padding-top:40vh">よみこみ中…</div><div id="game"></div>\n<script type="module"></script></body></html>')
js = open(glob.glob(root + '/dist/assets/index-*.js')[0]).read()
assert '</script' not in js
pub = root + '/public/'
myth_paths = sorted(os.path.relpath(f, pub) for f in glob.glob(pub + 'assets/mythclash/*.webp') + glob.glob(pub + 'assets/mythclash/opponents/*.webp'))
card_paths = sorted(os.path.relpath(f, pub) for f in glob.glob(pub + 'assets/mythclash/cards/*.webp'))
if B3D:
    # 企画者の BUNK の3Dモデル(軽くしたもの)
    paths = sorted(os.path.relpath(f, pub) for f in glob.glob(pub + 'assets/battle3d/*.glb') + glob.glob(pub + 'assets/battle3d/*.webp'))
    is_new = lambda p: os.path.basename(p)[:-4] in NEW5
    is_bunk = lambda p: os.path.basename(p).startswith('bunk') or p.endswith('.webp')
    FORM1 = ('bunk', 'mofu', 'zipp', 'puni', 'klak', 'riot', 'snek', 'grit', 'vybe', 'shellz', 'crownor')
    if STORY or ADV:
        # 1〜2章(第1形態)の 10体 + 一枚絵。3章から(第2・最終形態)の モデルは 入らないので 仮の人形
        paths = [p for p in paths if p.endswith('.webp') or os.path.basename(p)[:-4] in FORM1]
        if STORY:
            paths += sorted(os.path.relpath(f, pub) for f in glob.glob(pub + 'assets/story/*.webp'))
            # 2026-11-25 冒険の 床・壁の 絵は 15MB に 入らないので 冒険の ページだけ(ここでは 前の 仮の 絵)
        else:
            # 2026-11-24 冒険の 敵の 絵(SLIME など)は 冒険の ページだけ
            paths += sorted(os.path.relpath(f, pub) for f in glob.glob(pub + 'assets/adventure/*.webp'))
            # 2026-11-26 擬人化RPG の 試作(--rpg): 企画者の BUNK 擬人化 モデル
            # 2026-11-28 企画者「冒険は モンズは 全部 擬人化」→ 冒険の ページも 擬人化(--adv と --rpg は 同じ 中身)
            if True:
                # 擬人化RPG の ページは 擬人化の モデルだけ(MONZ の 3D モデルは 入れない。15MB に 入れるため)
                paths = [p for p in paths if not p.endswith('.glb')]
                paths += sorted(os.path.relpath(f, pub) for f in glob.glob(pub + 'assets/rpg/*.glb') + glob.glob(pub + 'assets/rpg/gear/*.glb') + glob.glob(pub + 'assets/rpg/gear/*.webp') + glob.glob(pub + 'assets/rpg/fx/fx_circle_*.webp'))  # 2026-11-28 技の 演出は 魔法陣 以外 光(絵は 使わない)
                # 2026-12-01 15MB に 入らない ので 頭・体の 3D は 分ける。冒険の ページ = 前から ある 3つ だけ・装備確認 = 頭・体 ぜんぶ(剣・弓・杖の 3D は なし)
                core = ('h1_mask.glb', 'b1_setup.glb', 'h2_chain.glb')
                wear = lambda q: os.path.basename(q)[:1] in ('h', 'b') and q.startswith('assets/rpg/gear/') and q.endswith('.glb')
                # はじめの 話の 起きる 絵: 冒険の ページは BUNK だけ・はじめの 話の ページは ぜんぶ
                # 2026-12-02 ボスの 3D で 15MB を こえた → 冒険の ページには はじめの 話の 一枚絵を 入れない(はじめの話の ページで 見る)
                if not INTRO:
                    paths = [q for q in paths if not os.path.basename(q).startswith(('intro_', 'ending_'))]
                if INTRO:
                    paths = [q for q in paths if not (q.startswith('assets/rpg/gear/') and q.endswith('.glb'))]
                elif GEARP:
                    paths = [q for q in paths if not (q.startswith('assets/rpg/gear/w_') and q.endswith('.glb') and 'glove' not in q)]
                else:
                    paths = [q for q in paths if not wear(q) or os.path.basename(q) in core]
                # 2026-12-14 雷の大ワシの 3D は ワールド4 の ページだけ(冒険の ページは 絵)。ワールド4 の ページには ほかの ボスの 3D を 入れない
                W5B = ('assets/rpg/boss_kagami.glb', 'assets/rpg/boss_maou.glb', 'assets/rpg/boss_maou2.glb', 'assets/rpg/maou_sword.glb', 'assets/rpg/kagami_staff.glb')
                if W4P:
                    paths = [q for q in paths if not (q.startswith('assets/rpg/boss_') and 'raiwashi' not in q) and q not in ('assets/rpg/maou_sword.glb', 'assets/rpg/kagami_staff.glb')]
                elif W5P:
                    # 2026-12-15 ワールド5 の ページは 鏡の魔女・魔王(2つ)の 3D だけ
                    paths = [q for q in paths if not q.startswith(('assets/rpg/boss_', 'assets/rpg/maou_sword', 'assets/rpg/kagami_staff')) or q in W5B]
                else:
                    paths = [q for q in paths if q != 'assets/rpg/boss_raiwashi.glb' and q not in W5B]
    else:
        paths = [p for p in paths if (is_new(p) or is_bunk(p) or p.endswith(('crownie.glb', 'crownix.glb')))] if B3D2 else [p for p in paths if not is_new(p)]
        # 2026-11-06 CROWNOR は 15MB に 入らないので STREET KING の ページ(--story)だけ
        paths = [p for p in paths if not p.endswith('crownor.glb')]
        # 2026-11-09 CROWNIE(第1形態)の モデルは 2つめの ページ(--b3d2)だけ
        if not B3D2:
            paths = [p for p in paths if not p.endswith(('crownie.glb', 'crownix.glb'))]
        else:
            # 15MB に 入れるため、このページの BUNKLORD(相手の BUNK の 最終形態)は はずす(BUNKER で 代わり)
            # 2026-11-10 CROWNIX も 入れるので BUNKER(相手の BUNK の 第2形態)も はずす(このページでは 相手の BUNK の 第2・第3形態は 仮の 人形)
            paths = [p for p in paths if not p.endswith(('bunklord.glb', 'bunker.glb'))]
elif MYTH:
    paths = myth_paths + card_paths
elif SLOT:
    # 2026-11-10 企画者の 図柄の 絵
    paths = sorted(os.path.relpath(f, pub) for f in glob.glob(pub + 'assets/slot/**/*.webp', recursive=True) + glob.glob(pub + 'assets/scratch/*.webp') + glob.glob(pub + 'assets/furniture/cyber_yukirobo.webp'))
elif MJ:
    paths = sorted(os.path.relpath(f, pub) for f in glob.glob(pub + 'assets/mahjong/*.webp'))
    # 左右の キャラ(勇者 ZIPP・ボス RIOT・子分 SNEK／GRIT【仮】)
    paths += sorted(os.path.relpath(f, pub) for f in glob.glob(pub + 'assets/mahjong/chars/*.webp') + glob.glob(pub + 'assets/mahjong/bg/*.webp') + glob.glob(pub + 'assets/mahjong/story/*.webp'))
else:
    paths = ['assets/title/title_v2.webp', 'assets/bunk/reference/bunk_hires_cutout.png', 'assets/bunk/reference/bunk_down_cutout.png']
    for d in ['parts', 'down', 'faces']:
        paths += sorted(os.path.relpath(f, pub) for f in glob.glob(pub + f'assets/bunk/{d}/*.png'))
    paths += sorted(os.path.relpath(f, pub) for f in glob.glob(pub + 'assets/birth/*.webp') + glob.glob(pub + 'assets/home/*.webp') + glob.glob(pub + 'assets/home/icons/*.webp') + glob.glob(pub + 'assets/home/rooms/*.webp') + glob.glob(pub + 'assets/furniture/*.webp') + glob.glob(pub + 'assets/bunk/poses/*.webp') + glob.glob(pub + 'assets/minigame/*.webp') + glob.glob(pub + 'assets/mofu/*.webp') + glob.glob(pub + 'assets/mofu/parts/*.webp') + glob.glob(pub + 'assets/scratch/*.webp') + glob.glob(pub + 'assets/slot/sym_*.webp'))
    # 2026-11-15 お世話の 姿の 絵(BUNK 以外)は お世話の ページ(--care)だけ。そのページには ミニゲームの 絵を 入れない
    # (15MB に 入れるため MYTHCLASH の 絵は MYTHCLASH の ページ(--myth)だけに)
    if CARE:
        # 2026-12-04 RIOTER の 姿で 15MB を こえた → スクラッチ・スロットの 絵も 外す(お世話の 確認には いらない)
        paths = [p for p in paths if not p.startswith(('assets/minigame/', 'assets/scratch/', 'assets/slot/'))]
        paths += sorted(os.path.relpath(f, pub) for f in glob.glob(pub + 'assets/poses/*/*.webp'))
# 2026-12-07 ゲームの ページが 15MB を こえた → 今は 使って いない 古い ミニゲームの 絵(_v2・_v3 に 入れかわった 物)は 入れない(ファイルは 残す)
paths = [p for p in paths if p not in ('assets/minigame/card_title.webp', 'assets/minigame/card_bg.webp', 'assets/minigame/slugger_bg.webp', 'assets/minigame/select.webp')]
# 2026-12-15 ワールド5 の 敵の 絵で 冒険の ページが 15MB を こえた → 3Dバトルの 技えらびの 背景(冒険では 使わない)は 冒険の ページに 入れない
if ADV:
    paths = [p for p in paths if p != 'assets/battle3d/sel_tech.webp']
assets = {}
def lighter_glb(raw: bytes, ratio: float = 0.5) -> bytes:
    """形(三角)を 半分に へらした GLB(一度 作った 物は とっておく)。できない 時は 元の まま"""
    cache = os.path.join(tempfile.gettempdir(), 'monz_preview_glb')
    os.makedirs(cache, exist_ok=True)
    key = hashlib.sha1(raw).hexdigest() + ('' if ratio == 0.5 else f'_{ratio}')
    out = os.path.join(cache, key + '.glb')
    if os.path.exists(out):
        return open(out, 'rb').read()
    src = os.path.join(cache, key + '_in.glb')
    mid = os.path.join(cache, key + '_mid.glb')
    open(src, 'wb').write(raw)
    try:
        subprocess.run(['npx', '-y', '@gltf-transform/cli@4', 'simplify', src, mid, '--ratio', str(ratio), '--error', '0.004'], check=True, capture_output=True, timeout=300)
        subprocess.run(['npx', '-y', '@gltf-transform/cli@4', 'meshopt', mid, out], check=True, capture_output=True, timeout=300)
        res = open(out, 'rb').read()
        return res if len(res) < len(raw) else raw
    except Exception:
        return raw


for p in paths:
    if p.endswith('.glb'):
        # 2026-11-01: モデルの中の絵(テクスチャ)を data: にする。GLB の中の絵は blob で読まれ、iPhone のアプリで止められるため
        raw = open(pub + p, 'rb').read()
        # 2026-12-01 擬人化の キャラと 装備の 3D が 増えて 15MB を こえる → 確認用ページ だけ 形を 半分に へらす(ゲーム本体は そのまま)
        if (ADV or RPG) and p.startswith('assets/rpg/'):
            # 2026-12-01 装備(武器・頭・体)は 小さく 見える ので もっと へらす(15MB に 入れる ため)
            # 2026-12-02 ボスの 3D は 冒険の ページ では 形を 0.25 に
            # 2026-12-04 ワールド3 の ボス 3D(3体)で 15MB を こえた → ボスは 形 0.25・色の 絵 384
            # 2026-12-15 ワールド5 の ボス(3つ)は 形が 細かい ので 0.15
            raw = lighter_glb(raw, 0.12 if p.startswith('assets/rpg/gear/') else 0.5 if p in ('assets/rpg/boss_maou.glb', 'assets/rpg/boss_maou2.glb', 'assets/rpg/boss_kagami.glb') else 0.25 if p in ('assets/rpg/maou_sword.glb', 'assets/rpg/kagami_staff.glb') else 0.15 if p.startswith(('assets/rpg/boss_kagami', 'assets/rpg/boss_maou')) else 0.25 if p.startswith('assets/rpg/boss_') else 0.5)
        jlen = struct.unpack('<I', raw[12:16])[0]
        gj = json.loads(raw[20:20 + jlen])
        blen = struct.unpack('<I', raw[20 + jlen:24 + jlen])[0]
        binc = raw[28 + jlen:28 + jlen + blen]
        # 2026-12-01 擬人化の モデルが 増えて 15MB を こえる → 確認用ページだけ 色 以外の 絵(でこぼこ・つや)を 小さく する
        base_imgs = {gj['textures'][m['pbrMetallicRoughness']['baseColorTexture']['index']].get('source', gj['textures'][m['pbrMetallicRoughness']['baseColorTexture']['index']].get('extensions', {}).get('EXT_texture_webp', {}).get('source')) for m in gj.get('materials', []) if 'baseColorTexture' in m.get('pbrMetallicRoughness', {})}
        for ii, im in enumerate(gj.get('images', [])):
            if 'bufferView' in im:
                bv = gj['bufferViews'][im.pop('bufferView')]
                data = binc[bv.get('byteOffset', 0):bv.get('byteOffset', 0) + bv['byteLength']]
                # 2026-11-03: 15体のモデルで上限(15MB)をこえるので、確認用ページだけ モデルの絵を 512 にする(ゲーム本体はそのまま)
                try:
                    pim = Image.open(io.BytesIO(data))
                    # 2026-11-04: 2つめのページ(新しい5体)は 15体 + BUNK で 上限をこえるので 400 に
                    lim = 400 if B3D2 else 512
                    if (ADV or RPG) and p.startswith('assets/rpg/') and ii not in base_imgs:
                        lim = 256
                    # 2026-12-01 装備の 3D(武器・頭・体)は 小さく 見える ので 確認用ページは 色の 絵も 256
                    if (ADV or RPG) and p.startswith('assets/rpg/gear/'):
                        # 2026-12-02 ボスの 3D で 15MB を こえた → 128
                        lim = 128
                    if (ADV or RPG) and p.startswith('assets/rpg/boss_'):
                        # 2026-12-04 冒険の 曲(3つ)を 入れる ため 256
                        lim = min(lim, 256)
                    if max(pim.size) > lim:
                        pim.thumbnail((lim, lim), Image.LANCZOS)
                        bb = io.BytesIO()
                        # 2026-11-24 STREET KING の ページが 冒険の しかけで 15MB を こえた → 74
                        # 2026-12-02 黒鉄の鎧で 冒険の ページが 15MB を こえた → 装備の 色の 絵は 70
                        # 2026-12-05 街の 絵(9枚)で 15MB を こえた → 冒険の ページの キャラの 色の 絵は 74
                        pim.save(bb, 'WEBP', quality=70 if B3D2 or ((ADV or RPG) and p.startswith(('assets/rpg/gear/', 'assets/rpg/boss_'))) else 74 if STORY or ADV or RPG else 82, method=6)
                        data = bb.getvalue()
                        im['mimeType'] = 'image/webp'
                except Exception:
                    pass
                im['uri'] = f"data:{im.pop('mimeType', 'image/webp')};base64," + base64.b64encode(data).decode()
        # 2026-12-01 絵を data: に 移したあとも 元の 絵が 中に 残って 二重に なっていた → 使う 部分だけ 詰めなおす
        used_bvs = set()
        for key in ('accessors',):
            for a in gj.get(key, []):
                if 'bufferView' in a: used_bvs.add(a['bufferView'])
                for sp in ('indices', 'values'):
                    if sp in a.get('sparse', {}): used_bvs.add(a['sparse'][sp]['bufferView'])
        for i, bv in enumerate(gj['bufferViews']):
            if bv.get('extensions', {}).get('EXT_meshopt_compression'): used_bvs.add(i)
        regions = []  # (holder dict, buffer index)
        for i in sorted(used_bvs):
            bv = gj['bufferViews'][i]
            mo = bv.get('extensions', {}).get('EXT_meshopt_compression')
            if mo and mo.get('buffer', 0) == 0: regions.append(mo)
            if bv.get('buffer', 0) == 0 and not (mo and gj['buffers'][bv['buffer']].get('extensions', {}).get('EXT_meshopt_compression', {}).get('fallback')): regions.append(bv)
        if all(h.get('buffer', 0) == 0 for h in regions):
            nb = bytearray()
            for h in regions:
                off = h.get('byteOffset', 0); ln = h['byteLength']
                nb += b'\0' * ((4 - len(nb) % 4) % 4)
                chunk = binc[off:off + ln]
                h['byteOffset'] = len(nb); nb += chunk
            nb += b'\0' * ((4 - len(nb) % 4) % 4)
            binc = bytes(nb); gj['buffers'][0]['byteLength'] = len(binc)
        gjs = json.dumps(gj, separators=(',', ':')).encode()
        gjs += b' ' * ((4 - len(gjs) % 4) % 4)
        body = struct.pack('<I4s', len(gjs), b'JSON') + gjs + struct.pack('<I4s', len(binc), b'BIN\x00') + binc
        out_glb = struct.pack('<4sII', b'glTF', 2, 12 + len(body)) + body
        assets[p] = 'data:model/gltf-binary;base64,' + base64.b64encode(out_glb).decode()
        continue
    if p.endswith('.webp'):
        # 確認用ページの上限のため、大きい背景だけ少し圧縮しなおす(ゲーム本体はそのまま)
        data = open(pub + p, 'rb').read()
        if p.startswith('assets/mythclash/cards/'):
            # 企画者のカードの絵(最大100枚)は、確認用ページでは 300×417 に小さくする(大きく見たときに少しぼける。ゲーム本体はそのまま)
            bb = io.BytesIO()
            Image.open(pub + p).resize((300, 417), Image.LANCZOS).save(bb, 'WEBP', quality=72, method=6)
            data = bb.getvalue()
        elif p.startswith('assets/story/') and Image.open(pub + p).width > 1100:
            # (2026-11-07 ボタン・カーソルなど 小さい絵は そのまま)
            # 2026-11-05 STREET KING の 一枚絵(30枚まで 増える): 確認用ページでは 横1024 に(画面いっぱいに 出すのは 同じ。少し ぼける。ゲーム本体は そのまま)
            bb = io.BytesIO()
            im = Image.open(pub + p)
            im.resize((1024, round(im.height * 1024 / im.width)), Image.LANCZOS).save(bb, "WEBP", quality=28, method=6)
            data = bb.getvalue()
        elif p.startswith('assets/slot/jackpot/'):
            # 2026-11-17 大当たりの 絵(液晶に 出す): 確認用ページでは 横 800 に(15MB に 入れるため。ゲーム本体は そのまま)
            bb = io.BytesIO()
            im = Image.open(pub + p)
            # 2026-11-20 CROWN RUSH の マスの 絵で スロットの ページが こえた → スロットの ページは 34
            im.resize((800, round(im.height * 800 / im.width)), Image.LANCZOS).save(bb, 'WEBP', quality=34 if SLOT else 40, method=6)
            data = bb.getvalue()
        elif SLOT and p.startswith('assets/slot/reach/'):
            # 2026-11-17 リーチの 絵が ふえて 15MB を こえた: スロットの 確認用ページでは 横 800 に(ゲーム本体は そのまま)
            bb = io.BytesIO()
            im = Image.open(pub + p)
            if im.width > 800:
                im = im.resize((800, round(im.height * 800 / im.width)), Image.LANCZOS)
            # 2026-11-20 CROWN RUSH の 絵で また こえた → 33
            # 2026-11-21 ナンパリーチの 絵で こえた → 横 720・25
            if im.width > 720: im = im.resize((720, round(im.height * 720 / im.width)), Image.LANCZOS)
            im.convert('RGB').save(bb, 'WEBP', quality=25, method=6)
            data = bb.getvalue()
        elif p.startswith('assets/scratch/board_'):
            # スクラッチの 板: 確認用ページでは 横 300 に
            bb = io.BytesIO()
            im = Image.open(pub + p)
            im.thumbnail((300, 520))
            im.save(bb, 'WEBP', quality=45, method=6)
            data = bb.getvalue()
        elif p.startswith('assets/scratch/') or (not SLOT and p.startswith('assets/slot/sym_')):
            # 2026-11-17 スクラッチの 券・マーク: 確認用ページでは 小さく(ゲーム本体は そのまま)
            bb = io.BytesIO()
            im = Image.open(pub + p)
            im.thumbnail((128, 128))
            im.save(bb, 'WEBP', quality=45, method=6)
            data = bb.getvalue()
        elif p.startswith('assets/poses/'):
            # 2026-11-15 お世話の 姿の 絵(10種族×6枚): 確認用ページでは 高さ 260 に(画面では 小さく 出すので 見た目の 大きさは 同じ。ゲーム本体は そのまま)
            bb = io.BytesIO()
            im = Image.open(pub + p)
            # 2026-11-22 姿が ふえて 15MB を こえた → 34・高さ 220
            # 2026-12-04 RIOTER の 姿で また こえた → 30・高さ 200
            # 2026-12-05 GRITTER の 姿で また こえた → 28・高さ 176
            # 2026-12-05 GRITBULL の 姿で また こえた → 26・高さ 160
            # 2026-12-06 VYGA・VYGARD の 姿で また こえた → 24・高さ 150
            im.resize((round(im.width * 150 / im.height), 150), Image.LANCZOS).save(bb, 'WEBP', quality=24, method=6)
            data = bb.getvalue()
        elif ADV and p.startswith(('assets/adventure/prop_', 'assets/adventure/gim_')):
            # 2026-12-15 ワールド5 の 置き物の 絵で 冒険の ページが 15MB を こえた → 路地裏の 置き物・しかけの 絵は 確認用ページ だけ 256・quality 50(画面での 大きさは 同じ。ゲーム本体は そのまま)
            bb = io.BytesIO()
            im = Image.open(pub + p)
            im.thumbnail((256, 256), Image.LANCZOS)
            im.save(bb, 'WEBP', quality=50, method=6)
            data = bb.getvalue()
        elif ADV and p.startswith('assets/battle3d/cutin_'):
            # 2026-12-15 ワールド5 の 床・壁の 絵で 冒険の ページが 15MB を こえた → 技の 一枚絵(小さい)は 確認用ページ だけ quality 45(大きさは そのまま)
            bb = io.BytesIO()
            Image.open(pub + p).save(bb, 'WEBP', quality=45, method=6)
            data = bb.getvalue()
        elif p == 'assets/adventure/world_map.webp' or p.startswith(('assets/adventure/intro_', 'assets/adventure/ending_')):
            # 2026-12-02 ワールドマップ・はじめの 話の 一枚絵(画面 いっぱい)は あまり 圧縮 しない。起きる 絵(キャラごと)は 枚数が 多いので 少し 軽く
            bb = io.BytesIO()
            im = Image.open(pub + p)
            if p.startswith('assets/adventure/intro_wake_'):
                im.thumbnail((1100, 1100), Image.LANCZOS)
            else:
                # 2026-12-05 街の 絵で こえた → 1400 → 1100
                im.thumbnail((1100, 1100), Image.LANCZOS)
            # 2026-12-02 ワールド2 の 絵で 15MB を こえた → 62 → 50
            # 2026-12-23 下水道で 15MB を こえた → 40 → 35
            im.save(bb, 'WEBP', quality=44 if p.startswith('assets/adventure/intro_wake_') else 35, method=6)
            data = bb.getvalue()
        # 2026-12-23 ディフェンスの 地図の 一枚絵(下水道)で 15MB を こえた → 確認用ページ だけ 1000・quality 38(ゲーム本体は そのまま)
        elif (ADV or RPG) and p.startswith('assets/adventure/def_'):
            bb = io.BytesIO()
            im = Image.open(pub + p)
            im.thumbnail((1000, 1000), Image.LANCZOS)
            im.save(bb, 'WEBP', quality=38, method=6)
            data = bb.getvalue()
        # 2026-12-02 ワールド2 の 敵の 絵も 同じく 軽く
        elif (ADV or RPG) and (p.startswith(('assets/adventure/shot_', 'assets/adventure/fx_')) or p in ('assets/adventure/mob_kingslime.webp', 'assets/adventure/mob_troll.webp', 'assets/adventure/foe_oni.webp', 'assets/adventure/mob_raiwashi.webp', 'assets/adventure/mob_garg_r.webp', 'assets/adventure/mob_garg_b.webp')):
            # 2026-12-04 ワールド3 の 絵で 15MB を こえた → 確認用ページ だけ 弾・攻撃の 絵は 128・路地裏の ボスの 絵は 256(ゲーム本体は そのまま)
            bb = io.BytesIO()
            im = Image.open(pub + p)
            im.thumbnail((256, 256) if 'mob_' in p else (128, 128), Image.LANCZOS)
            im.save(bb, 'WEBP', quality=50, method=6)
            data = bb.getvalue()
        elif (ADV or RPG) and (p.startswith(('assets/adventure/w2_', 'assets/adventure/w3_', 'assets/adventure/w4_', 'assets/adventure/w5_', 'assets/adventure/foe_')) or p in tuple(f'assets/adventure/mob_{n}.webp' for n in ('slime', 'ratz', 'pige', 'batz', 'ghost', 'spider', 'mimic', 'shroom', 'skele', 'golem', 'acorn', 'ducky', 'beez', 'statue', 'armorbug', 'bubble', 'pixie', 'fugu', 'kani', 'kurage', 'tako', 'utsubo', 'hotate', 'ebi', 'umibozu', 'tatsu', 'same', 'goldfugu', 'shinju', 'kame', 'kame_angry', 'kumowata', 'tsumuji', 'karappo', 'rappa', 'kaminari', 'tatemon', 'fusen', 'zenmai', 'hata', 'kujira', 'kageboshi', 'rosoku', 'kanoke', 'kusari', 'kasegolem', 'mirror', 'nabe', 'kamakiri', 'karakasa', 'kinkagi'))):
            # 2026-12-02 ワールド2 の 床・生けがき・置き物の 絵: 確認用ページ だけ 256・quality 60(ゲーム本体は そのまま)
            bb = io.BytesIO()
            im = Image.open(pub + p)
            # 2026-12-23 下水道の 敵 10体で 15MB を こえた → ディフェンスの 敵(foe_)は 128(画面では 小さく 出す)
            im.thumbnail((128, 128) if 'foe_' in p else (176, 176), Image.LANCZOS)
            # 2026-12-23 下水道の 敵 10体で 15MB を こえた → 40 → 36
            im.save(bb, 'WEBP', quality=36, method=6)
            data = bb.getvalue()
        elif (ADV or RPG) and (p.startswith('assets/rpg/gear/') or p.startswith('assets/adventure/item_')):
            # 2026-12-02 装備・アイテムの アイコン(約 60枚)で 冒険の ページが 15MB ぎりぎり → 確認用ページ だけ 160・quality 70(画面では 小さく 出すので 見た目の 大きさは 同じ。ゲーム本体は そのまま)
            bb = io.BytesIO()
            im = Image.open(pub + p)
            # 2026-12-02 ワールド2 で 15MB を こえた → 144・60
            im.thumbnail((128, 128), Image.LANCZOS)
            im.save(bb, 'WEBP', quality=55, method=6)
            data = bb.getvalue()
        elif (ADV or RPG) and p.startswith('assets/adventure/stamp_'):
            # 2026-12-05 スタンプの 絵(8枚)で 15MB を こえた → 確認用ページ だけ 320×160・quality 60(頭の 上に 小さく 出すので 見た目の 大きさは 同じ。ゲーム本体は そのまま)
            bb = io.BytesIO()
            Image.open(pub + p).resize((320, 160), Image.LANCZOS).save(bb, 'WEBP', quality=60, method=6)
            data = bb.getvalue()
        elif (ADV or RPG) and p.startswith('assets/adventure/town_cap'):
            # 2026-12-05 ガチャの 機械の 絵で 15MB を こえた → 確認用ページ だけ カプセルは 200・quality 60(画面での 大きさは 同じ)
            bb = io.BytesIO()
            im = Image.open(pub + p)
            im.thumbnail((200, 200), Image.LANCZOS)
            im.save(bb, 'WEBP', quality=60, method=6)
            data = bb.getvalue()
        elif (ADV or RPG) and p.startswith('assets/adventure/town_'):
            # 2026-12-05 街の 装備屋の 絵で 15MB を こえた → 確認用ページ だけ 560・quality 30(画面での 大きさは 同じ。ゲーム本体は そのまま)
            # 2026-12-05 街の 絵(9枚)で また こえた → 400
            bb = io.BytesIO()
            im = Image.open(pub + p)
            im.thumbnail((400, 400), Image.LANCZOS)
            im.save(bb, 'WEBP', quality=30, method=6)
            data = bb.getvalue()
        elif p.startswith('assets/mythclash/opponents/'):
            # 対戦相手の顔(33人分)は、確認用ページでは 160×160 に小さくする(画面では丸く小さく出すので見た目はほぼ同じ)
            bb = io.BytesIO()
            Image.open(pub + p).resize((160, 160), Image.LANCZOS).save(bb, 'WEBP', quality=62 if MYTH else 52, method=6)
            data = bb.getvalue()
        # 2026-10-27: 対戦相手の顔の分をあけるため、少し小さい絵も圧縮しなおす。
        # 2026-10-28: MYTHCLASH の絵をまたページに入れた(別ファイルは iPhone のアプリで読めなかった。企画者「戻そう」)ので、30KBより大きい絵を quality 42 に(カード・顔は 52、タイトルの絵は 72)
        # 2026-11-01: 3Dバトルの道具(Three.js)でプログラムが大きくなったので、ゲームの確認用ページは quality 38 に(15MB 未満にするため)
        # 2026-10-29: MYTHCLASH の確認用ページは分けたので、MYTHCLASH の絵は 60KBより大きいものを quality 55 に(前のとおり)
        elif len(data) > (60_000 if MYTH else 30_000):
            bb = io.BytesIO()
            # 2026-11-03: MOFU の絵を足して15MBをこえたので、ゲームの確認用ページは quality 34 に
            # 2026-11-19: MONZ CARD の ジョーカーの 絵と 役の 表で 15MB を こえたので 32 に
            Image.open(pub + p).save(bb, 'WEBP', quality=55 if MYTH else 32, method=6)
            data = bb.getvalue()
        assets[p] = 'data:image/webp;base64,' + base64.b64encode(data).decode()
        continue
    b = io.BytesIO()
    # 確認用ページの大きさの上限のため、タイトルの絵と比較用の参考画像は少しだけ圧縮する(BUNKのパーツは劣化させない)
    lossy = p.startswith('assets/title/') or p.startswith('assets/bunk/reference/')
    # 2026-10-21: iPhone でページが開かなくなったので、確認用ページだけ BUNK のパーツ・顔も ほぼ劣化のない圧縮にする(ゲーム本体はそのまま)
    soft = p.startswith('assets/bunk/parts/') or p.startswith('assets/bunk/down/') or p.startswith('assets/bunk/faces/')
    if soft:
        Image.open(pub + p).convert('RGBA').save(b, 'WEBP', quality=92, alpha_quality=100, method=6)
    elif lossy:
        Image.open(pub + p).convert('RGBA').save(b, 'WEBP', quality=72 if p.startswith('assets/title/') else 78, method=6)
    else:
        Image.open(pub + p).convert('RGBA').save(b, 'WEBP', lossless=True, quality=100, method=4)
    assets[p] = 'data:image/webp;base64,' + base64.b64encode(b.getvalue()).decode()
# まだ画面で使っていない曲は、確認用ページに入れない(ページの大きさの上限 16MB のため)。使う画面ができたら外す
BGM_NOT_YET: set[str] = set()
for p in sorted(os.path.relpath(f, pub) for f in glob.glob(pub + 'assets/bgm/*.mp3') + glob.glob(pub + 'assets/se/**/*.mp3', recursive=True)):
    # MYTHCLASH の確認用ページには、MYTHCLASH の曲と効果音だけ
    if MJ and not (p.startswith('assets/se/') or p.endswith('mahjong.mp3')):
        continue
    if SLOT and not (p.startswith('assets/se/') or p.endswith(('/slot.mp3', '/slot_bonus.mp3', '/slot_jackpot.mp3', '/slot_jackpot2.mp3'))):
        continue
    # 2026-11-15 ゲームの ページは 15MB に 入れるため、べつの 確認用ページが ある 遊び(麻雀・スロット・MYTHCLASH)の 曲は 入れない
    if not (MJ or SLOT or MYTH or B3D) and p.startswith('assets/bgm/') and any(k in p for k in ('mahjong', 'slot', 'mythclash') + (('dash', 'slugger', 'card', 'battle') if CARE else ())):
        continue
    # 2026-12-07 ゲームの ページは 15MB に 入れるため 冒険の 曲を 入れない(冒険は 冒険の ページで 見る)
    if not (B3D or MJ or SLOT or MYTH) and p.startswith('assets/bgm/adventure'):
        continue
    # 2026-12-04 冒険の ページは 15MB に 入れるため、冒険で 使わない 曲は 入れない
    # 2026-12-04 冒険の 曲が 2つに なり 15MB を こえるので、冒険で まだ 使わない 戦いの 曲(ステージ21〜)も 外す。ワールド3 の ボス 3D で タイトルの 曲(main。冒険から 始まる ページでは 流れない)も 外す
    # 2026-12-04 ワールド3 の 曲を 入れるため、お世話画面の 曲(home。冒険から 始まる ページでは ほぼ 流れない)も 外す
    if ADV and p.startswith('assets/bgm/') and (p in ('assets/bgm/battle.mp3', 'assets/bgm/main.mp3', 'assets/bgm/home.mp3') or any(k in p for k in ('dash', 'slugger', 'card', 'ending', 'battle2', 'battle3', 'mythclash'))):
        continue
    # 2026-12-04 冒険の 曲(3つ)を 入れる ため、冒険で 鳴らない 効果音(麻雀・MYTHCLASH・3Dバトル。回復と 打撃の 音 だけ 残す)は 入れない
    if ADV and p.startswith(('assets/se/mahjong/', 'assets/se/mythclash/', 'assets/se/battle3d/')) and p not in ('assets/se/mythclash/heal.mp3', 'assets/se/battle3d/punch_hit.mp3'):
        continue
    if p in BGM_NOT_YET or (MYTH and 'mythclash' not in p) or (B3D and 'battle' not in p and not (STORY and 'ending' in p) and not (ADV and 'adventure' in p) and not p.startswith('assets/se/')) or (B3D and not STORY and p.endswith(('battle2.mp3', 'battle3.mp3'))):
        continue
    # 確認用ページの大きさの上限(16MB)のため、曲は軽く(モノラル20kbps・2026-10-26 に28k→24k→20kと下げた。22kHzでは実際は16kbpsになる)して埋め込む。ゲーム本体は元の音質のまま
    # 2026-11-04: 戦闘BGM が増えて ゲームのページが 15MB をこえたので、ゲームのページだけ 16k
    import subprocess, tempfile
    tmp = tempfile.mktemp(suffix='.mp3')
    # 2026-11-07: STREET KING のページが 15MB をこえたので、エンディング曲だけ 12k
    # 2026-12-04 冒険の ページは 曲が 3つ(ワールド 1〜3)に なり 15MB に 入らない ので 8k(ゲーム本体は 元の 音質)
    # 効果音は短いので、確認用ページでも音質をあまり落とさない(48kbps)
    # 2026-11-09: 麻雀クエストの ページは 軽いので 曲も 64kbps(企画者の 対戦BGM)
    se = p.startswith('assets/se/')
    # 2026-12-17 冒険の エンディングの 曲は ワールド5 と はじめの話(エンディングも)の ページ だけ(冒険・擬人化RPG の ページは 15MB に 入らない)
    if ADV and not (W5P or INTRO) and p == 'assets/bgm/adventure_end.mp3':
        continue
    # 2026-12-16 ワールド5 の ページは 15MB に 入れるため、ワールド2・3 の 曲(ステージ 11〜30)は 入れない
    if W5P and p in ('assets/bgm/adventure2.mp3', 'assets/bgm/adventure3.mp3'):
        continue
    # 2026-12-16 ワールド4 の 曲が 来て 冒険の ページが 15MB を こえる → 冒険の ページの 冒険の 曲は 前の 70 秒だけ(さいごは 小さく。ゲーム本体は 1曲 ぜんぶ。2026-12-16 ワールド5 の 曲で 100 → 70)
    cut = ['-t', '70', '-af', 'afade=t=out:st=67:d=3'] if ADV and p.startswith('assets/bgm/adventure') else []
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', pub + p, *cut, '-c:a', 'libmp3lame', '-ac', '1', '-ar', '32000' if se or MJ or SLOT else '12000' if ADV else ('16000' if (STORY and 'ending' in p) else '22050' if (B3D or MYTH) else '16000'), '-b:a', '48k' if se else ('8k' if ADV else '64k' if MJ else '32k' if SLOT else '12k' if (STORY and 'ending' in p) else '20k' if (B3D or MYTH) else '12k'), tmp], check=True)
    assets[p] = 'data:audio/mpeg;base64,' + base64.b64encode(open(tmp, 'rb').read()).decode()
    os.remove(tmp)
jsons = {p: json.load(open(pub + p)) for p in ['assets/bunk/parts/parts.json', 'assets/bunk/down/parts.json', 'assets/bunk/faces/faces.json']}
html = open(out).read()
start = html.index('<script>window.__MONZ_ASSETS') if '__MONZ_ASSETS' in html else html.index('<script type="module">')
# MYTHCLASH の確認用ページは MYTHCLASH のタイトルから。ゲームの確認用ページはカードの絵を読みにいかない(入れていないので)
flags = "window.__MONZ_START = 'Adventure'; window.__MONZ_NO_CARD_ART = true; window.__MONZ_RPG = true;" if ADV else "window.__MONZ_START = 'SlotTitle'; window.__MONZ_NO_CARD_ART = true;" if SLOT else "window.__MONZ_START = 'MahjongQuest'; window.__MONZ_NO_CARD_ART = true;" if MJ else "window.__MONZ_START = 'RumbleMode'; window.__MONZ_NO_CARD_ART = true;" if B3D else "window.__MONZ_START = 'MythTitle';" if MYTH else 'window.__MONZ_NO_CARD_ART = true;'
html = html[:start] + '<script>window.__MONZ_ASSETS = ' + json.dumps(assets) + ';\nwindow.__MONZ_JSON = ' + json.dumps(jsons) + ';\n' + flags + '</script>\n' + \
    '<script type="module">\ndocument.getElementById(\'boot\')?.remove();\n' + js + '\n</script>\n'
open(out, 'w').write(html)
print(round(len(html) / 1e6, 2), 'MB', len(assets), 'images')
