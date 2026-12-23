"""公式サイト(site/)の 文章ページを 作る。2026-12-08
python3 tools/site_pages.py  → site/terms.html privacy.html contact.html operator.html
運営者名・メールは ここで 直す(【仮】企画者が 決めたら 入れかえる)"""
from pathlib import Path

OPERATOR = 'Shinji.K'           # 2026-12-23 企画者「足そう。自分が 好きな ゲームを 1人で 作った」
MAIL = 'contact@monzgame.com'   # 2026-12-08 Cloudflare の メール転送で 作った
SITE = 'https://monzgame.com/'
DATE = '2026年12月8日'
# 2026-12-08 Google AdSense（審査用の コードは HEAD に）

HEAD = '''<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>{title}｜MONZ（モンズ）公式サイト</title>
<meta name="theme-color" content="#1b1024">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Dela+Gothic+One&display=swap" rel="stylesheet">
<link rel="stylesheet" href="style.css">
<meta name="google-adsense-account" content="ca-pub-5517123498330823">
<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-5517123498330823" crossorigin="anonymous"></script>
</head>
<body>
<header class="top"><div class="in">
  <a class="logo" href="./">MONZ</a>
  <nav><a href="characters.html">キャラクター</a><a href="guide.html">遊び方・攻略</a><a class="opt" href="news.html">お知らせ</a></nav>
  <a class="play" href="play/">今すぐ遊ぶ</a>
</div></header>
<main class="band"><div class="in doc">
'''
FOOT = '''</div></main>
<footer><div class="in">
  <nav><a href="./">トップ</a><a href="characters.html">キャラクター</a><a href="guide.html">遊び方・攻略</a><a href="faq.html">よくある質問</a><a href="news.html">お知らせ</a><a href="terms.html">利用規約</a><a href="privacy.html">プライバシーポリシー</a><a href="contact.html">お問い合わせ</a><a href="operator.html">運営者情報</a></nav>
  <small>© 2026 MONZ</small>
</div></footer>
</body>
</html>
'''

PAGES = {
    'terms': ('利用規約', f'''<h1>利用規約</h1>
<p class="date">制定日：{DATE}</p>
<p>この利用規約（以下「本規約」）は、{OPERATOR}（以下「運営者」）が提供するゲーム「MONZ」および公式サイト（以下あわせて「本サービス」）の利用条件を定めるものです。本サービスを利用した方は、本規約に同意したものとみなします。</p>
<h2>第1条（利用料金）</h2>
<p>本サービスは無料で利用できます。本サービスには広告が表示されます。将来、有料の内容を提供する場合は、その内容と料金を事前に本サービス上で案内します。</p>
<h2>第2条（未成年の方の利用）</h2>
<p>未成年の方は、保護者の同意を得たうえで本サービスを利用してください。</p>
<h2>第3条（データの保存）</h2>
<ul>
<li>ゲームのデータは、主に利用者の端末（ブラウザ）の中に保存されます。ブラウザのデータを消した場合、端末を変えた場合、別のブラウザやホーム画面のアプリで開いた場合などは、データが引き継がれないことがあります。</li>
<li>データを別の端末などへ移すときは、ゲーム内の「設定」→「データの引っ越し」を使ってください。引っ越しのコードは作成から30日で使えなくなります。</li>
<li>運営者は、データの消失について責任を負いません。ただし、運営者の故意または重大な過失による場合はこの限りではありません。</li>
</ul>
<h2>第4条（禁止事項）</h2>
<p>利用者は、次の行為をしてはいけません。</p>
<ul>
<li>法令または公序良俗に反する行為</li>
<li>本サービスのプログラムやデータを改ざんする行為、不正なツールを使う行為</li>
<li>本サービスのサーバーやネットワークに過度な負担をかける行為</li>
<li>他の利用者になりすます行為、他の利用者に迷惑をかける行為</li>
<li>フレンドの名前などに、他人を傷つける言葉や個人情報を使う行為</li>
<li>本サービスの絵・音楽・文章などを、許可なく複製・販売・配布する行為</li>
<li>広告を不正にクリックする行為、または他人にクリックさせる行為</li>
<li>その他、運営者が不適切と判断する行為</li>
</ul>
<h2>第5条（利用の停止）</h2>
<p>運営者は、利用者が本規約に違反した場合、事前の通知なく、フレンド機能などの利用を制限することがあります。</p>
<h2>第6条（知的財産権）</h2>
<p>本サービスに含まれるキャラクター、絵、音楽、文章、プログラムなどの権利は、運営者または正当な権利者に帰属します。</p>
<h2>第7条（サービスの変更・中断・終了）</h2>
<p>運営者は、本サービスの内容を変更し、または提供を中断・終了することがあります。重要な変更や終了は、できるかぎり事前に本サービス上でお知らせします。</p>
<h2>第8条（免責）</h2>
<p>運営者は、本サービスに不具合がないこと、すべての端末で動くことを保証しません。本サービスの利用により利用者に生じた損害について、運営者の故意または重大な過失による場合を除き、責任を負いません。</p>
<h2>第9条（規約の変更）</h2>
<p>運営者は、必要に応じて本規約を変更できます。変更後の規約は、本サイトに掲載した時点から効力を持ちます。</p>
<h2>第10条（準拠法・管轄）</h2>
<p>本規約は日本法に従って解釈します。本サービスに関して争いが生じた場合は、運営者の所在地を管轄する裁判所を第一審の専属的合意管轄裁判所とします。</p>
'''),
    'privacy': ('プライバシーポリシー', f'''<h1>プライバシーポリシー</h1>
<p class="date">制定日：{DATE}</p>
<p>{OPERATOR}（以下「運営者」）は、ゲーム「MONZ」および公式サイト（以下「本サービス」）における利用者の情報を、以下のとおり取り扱います。</p>
<h2>1. 取得する情報と使い道</h2>
<ul>
<li><b>端末の中に保存する情報</b>：ゲームの進み具合、設定などは、利用者の端末（ブラウザのローカルストレージ）に保存します。運営者のサーバーには送りません（下の場合を除く）。</li>
<li><b>フレンド・ランキング・オンラインプレイ</b>：フレンド番号、利用者が付けた名前、ミニゲームの記録、フレンドの一覧、オンラインで遊ぶときのゲーム内の動きを、運営者のサーバーに保存・送信します。フレンド機能・ランキング・協力プレイのためだけに使います。</li>
<li><b>データの引っ越し</b>：「データの引っ越し」を使うと、ゲームのデータをサーバーに預けます。預けたデータは30日で自動的に消えます。</li>
<li><b>アクセスの記録</b>：本サービスは Cloudflare, Inc. のサービスを使って配信しています。表示や不正防止のため、IPアドレス、ブラウザの種類、アクセス日時などが記録されることがあります。</li>
</ul>
<p>本サービスでは、氏名、住所、電話番号、メールアドレスなどの登録は求めません。お問い合わせでメールをいただいた場合は、そのメールアドレスと内容を、返信のためだけに使います。</p>
<h2>2. 広告について</h2>
<p>本サービスは、第三者配信の広告サービス「Google AdSense」を利用しています（利用する場合を含みます）。Google などの広告配信事業者は、利用者の興味に合わせた広告を表示するため、Cookie を使って、本サービスや他のサイトへのアクセス情報を使用することがあります。</p>
<ul>
<li>Google による広告での Cookie の使い方：<a href="https://policies.google.com/technologies/ads?hl=ja">https://policies.google.com/technologies/ads</a></li>
<li>パーソナライズ広告は <a href="https://adssettings.google.com/">広告設定</a> から無効にできます。また、<a href="https://www.aboutads.info/">www.aboutads.info</a> で第三者配信事業者の Cookie を無効にできます。</li>
</ul>
<p>ゲーム内で「広告を見て」もらえる特典は、広告を見るかどうかを利用者が選べます。</p>
<h2>3. 第三者への提供</h2>
<p>運営者は、法令にもとづく場合を除き、取得した情報を本人の同意なく第三者に提供しません。フレンドの名前とミニゲームの記録は、フレンドになった相手に表示されます。</p>
<h2>4. 外部サービス</h2>
<p>本サービスは、配信とサーバーに Cloudflare、文字の表示に Google Fonts、広告に Google AdSense を利用しています。各サービスの情報の扱いは、それぞれの会社のプライバシーポリシーに従います。</p>
<h2>5. 子どもの利用</h2>
<p>本サービスは、子どもの方にも遊んでもらえるように作っています。13歳未満の方は、保護者の方といっしょに本ポリシーを読んでから利用してください。</p>
<h2>6. 情報の削除</h2>
<p>端末の中のデータは、ブラウザのサイトデータを消すと削除されます。サーバーにあるフレンド・ランキングの情報の削除を希望する場合は、フレンド番号を添えてお問い合わせください。</p>
<h2>7. 改定</h2>
<p>本ポリシーは、必要に応じて改定します。改定後の内容は本サイトに掲載した時点から効力を持ちます。</p>
<h2>8. お問い合わせ</h2>
<p>本ポリシーについてのお問い合わせは、<a href="contact.html">お問い合わせページ</a>からお願いします。</p>
'''),
    'contact': ('お問い合わせ', f'''<h1>お問い合わせ</h1>
<p>MONZ についてのご意見・不具合のご報告・その他のお問い合わせは、下のメールアドレスまでお送りください。</p>
<p><span class="mail">{MAIL}</span></p>
<h2>不具合のご報告のとき</h2>
<p>次のことを書いていただけると、早く調べられます。</p>
<ul>
<li>使っている端末とブラウザ（例：iPhone 15・Safari）</li>
<li>どの画面で、何をしたときに起きたか</li>
<li>画面の写真（スクリーンショット）</li>
<li>フレンド番号（ゲーム内のフレンド画面にある8けたの番号）</li>
</ul>
<h2>ご注意</h2>
<ul>
<li>お返事には数日かかることがあります。内容によってはお返事できないこともあります。</li>
<li>端末の中に保存されたデータを、運営者が直したり戻したりすることはできません。</li>
</ul>
'''),
    'operator': ('運営者情報', f'''<h1>運営者情報</h1>
<dl class="kv">
<dt>サービス名</dt><dd>MONZ（モンズ）</dd>
<dt>運営者</dt><dd>{OPERATOR}</dd>
<dt>サイト</dt><dd><a href="{SITE}">{SITE}</a></dd>
<dt>お問い合わせ</dt><dd>{MAIL}（<a href="contact.html">お問い合わせページ</a>）</dd>
<dt>内容</dt><dd>ブラウザゲーム「MONZ」の企画・開発・運営</dd>
</dl>
<h2>作った人</h2>
<p><b>Shinji.K</b>（企画・キャラクターの絵・開発）</p>
<p>自分が好きなゲームを、1人で作りました。お世話をして相棒を育てる楽しさ、ダンジョンを冒険するわくわく、フレンドと遊ぶにぎやかさ。好きなものを全部つめこんだのが MONZ です。</p>
<p>キャラクターはすべて自分で考えて描いています。ストリートの落書きのような、にぎやかでちょっと不思議なモンスターたちと、毎日を楽しんでもらえたらうれしいです。</p>
<p>MONZ はこれからも少しずつ大きくしていきます。新しいワールドや遊びの追加は<a href="news.html">お知らせ</a>で紹介します。感想や不具合は<a href="contact.html">お問い合わせ</a>から気軽に送ってください。</p>
<p style="margin-top:1.5em"><a href="terms.html">利用規約</a>・<a href="privacy.html">プライバシーポリシー</a></p>
'''),
}

if __name__ == '__main__':
    out = Path(__file__).resolve().parent.parent / 'site'
    for name, (title, body) in PAGES.items():
        (out / f'{name}.html').write_text(HEAD.format(title=title) + body + FOOT, encoding='utf-8')
        print('wrote', name)
