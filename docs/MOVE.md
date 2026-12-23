# 新しい 住所（独自ドメイン）への 引っ越し

2026-12-08 企画者「正式リリースと 収益化に 向けて 独自ドメインを 入れたい。今の ゲームは 作り直さない。友だちの データ（育成・レベル・コイン・アイテム・装備）を 消さない。確認が 終わるまで 今の URL は 残す。確認後に 古い URL から 新しい URL へ 自動で 送る」

## 今の しくみ（調べた 結果）
| もの | 今 | 住所を かえると |
|---|---|---|
| ゲーム本体 | GitHub Pages（thursdayla-droid.github.io/Monz-game/） | Cloudflare Pages にも 同じ ものを 置く（ソースは GitHub の まま） |
| 保存データ | すべて スマホの 中（localStorage の `monz:` で 始まる もの） | **住所ごとに 別**。何も しないと 新しい 住所では 最初から → 引っ越しの しくみで 運ぶ |
| ログイン・アカウント | なし | 影響 なし |
| データベース | なし（フレンド・ランキングは フレンド番号で サーバーに ある） | フレンド番号は `monz:friends` に あるので 引っ越しで いっしょに 運ばれる |
| オンラインの 受付 | Cloudflare Workers（monz-online…workers.dev） | どの 住所からも 使える（変更 なし） |
| ホーム画面の アイコン | Safari と 保存場所が 別 | 自動では 運べない → 手で コード |

## 引っ越しの しくみ（src/net/move.ts・src/core/move.ts・server/worker.js の /move）
- 古い 住所で `monz:` の 保存を ぜんぶ まとめて 受付に 預ける → 8文字の コード（30日で 消える）
- 新しい 住所を `?move=コード` で 開くと 受け取って 書きこむ
  - 新しい 住所に データが なければ そのまま
  - ある 時は 両方の Lv・コイン・ジェムを 見せて どちらで 遊ぶか えらぶ
  - 書きこむ 前の データは `monz:premove:<時刻>` に 予備として 残す（3つまで）
- 古い 住所の データは **消さない**（`monz:movedOut` の 印だけ。もう 一度 開いても 新しい 住所の データを 上書き しない）
- 手で:「設定」→「データの 引っ越し」→ コードを 作る／入れる（ホーム画面の アイコン・べつの スマホ 用）
- 自動で 送るのは `MOVE.redirect` が true の 時だけ（**今は false**。企画者の 確認が 終わってから true に して main に 公開）
- 通信が だめな 時は「もう一度」／「今は ここで 遊ぶ」。データは 消えない

## 手順
1. 【企画者】Cloudflare で .com を 取る（年 千数百円ほど。買う前に 値段を 確認）
2. 【Claude】`.github/workflows/cf-pages.yml` で Cloudflare Pages（無料）に 自動で 置く（main → 本番、作業ブランチ → 試しの 住所）
3. 【企画者】Cloudflare の Pages「monz」→ カスタムドメイン に 取った .com を つなぐ（HTTPS は 自動）
4. 【Claude】`MOVE.home` に 新しい 住所を 入れる（redirect は false の まま）→ 公開
5. 【企画者・友だち】新しい 住所で 遊べるか・手で コード 引っ越しが できるか 確認
6. ~~【企画者が OK】`MOVE.redirect = true` → 古い 住所から 自動で 新しい 住所へ~~（2026-12-08 使わない ことに した）
7. GitHub Pages は 残す（友だちが そのまま 遊ぶ。main を 公開すると 両方 新しく なる）

## 決めた こと
- 2026-12-08 企画者「今 遊んでる 友達は そのまま 引っ越さないで できない？」→ はい。今の 住所（GitHub Pages）は 残し、両方に 同じ ゲームを 置く。古い 住所から 自動で 送る しくみは 使わない（`MOVE.redirect` は false の まま）。移りたい 人だけ「データの 引っ越し」の コードで。【未確定】今の 住所での 広告の ボタン（本物の 広告は 新しい 住所だけの 見こみ）

## 公式サイト（2026-12-08）
- 企画者「ドメインは monzgame.com（エックスサーバーで 買って Cloudflare に つなぐ）」「ホームページも 作れる？」→ 作る
- `site/`：トップ（紹介）・利用規約・プライバシーポリシー・お問い合わせ・運営者情報。文章ページは `python3 tools/site_pages.py` で 作る（運営者名・メールは そこ）
- Cloudflare Pages では トップが 公式サイト、ゲームは `monzgame.com/play/`。GitHub Pages は ゲームだけ（今の まま）
- 確認用ページ：https://claude.ai/artifact/SVkifttAzLF8aU9pEXhNTn（`python3 -I tools/build_site_preview.py OUT.html`）
- 【仮】運営者名「MONZ 運営」
- 2026-12-08 お問い合わせの メール contact@monzgame.com を Cloudflare の メール転送で 作った（受け取るだけ。転送先は 企画者が 決めた アドレス）。利用規約・プライバシーポリシーは 公開前に 企画者が 読む

## 今の ようす
- 2026-12-08 Google AdSense に monzgame.com で 申しこみ。サイトの 全ページに AdSense の コード・`site/ads.txt` を 入れた（ゲーム〔/play/〕には まだ 入れない。広告は 審査の あと H5 Games Ads で）
- 2026-12-08 monzgame.com を Cloudflare に 入れた（エックスサーバーで ネームサーバーを 書きかえ）。Pages「monz」に monzgame.com・www.monzgame.com を つないだ（2つとも アクティブ）。中身は main を 公開すると 入る
- 2026-12-08 Cloudflare Pages の「monz」を 作った。本番 https://monz.pages.dev （main を 公開した 時に 置かれる）・試し https://test.monz.pages.dev （作業ブランチ）
- 受付の /move は 置いた（オンラインの 受付と 同じ 所）
- 引っ越しの ボタンは まだ main に 出して いない（企画者の「公開」待ち）

【未確定】ドメイン名・リダイレクトを 入れる 日・GitHub Pages を いつまで 残すか
- 2026-12-22 AdSense の 審査は「有用性の 低い コンテンツ」で 通らなかった → 読みもの ページを 足した（キャラクター `characters.html`・`chara-*.html` 10体・遊び方・攻略 `guide*.html`・`faq.html`・`news.html`・`sitemap.xml`・`robots.txt`。作るのは `python3 tools/site_content.py`）。企画者「クラウニーは ハテナ。シルエットだけ」→ CROWNIE は「？？？」の 黒い シルエット（`site/img/c_secret.webp`）。前の 絵 `c_crownie.webp` は `unused/site/` に 移した。進化した 姿の 名前・絵は 出さない（育ててのお楽しみ）。ページを 足して 公開した あと、しばらく 待ってから 再審査を たのむ
- 2026-12-23 読みもの ページを 1500字 以上に（企画者「お願い」。本文は `tools/site_text/`）。ミニゲームは 1つ 1ページ（`mini-*.html`）
- 2026-12-23 運営者を「Shinji.K」に。運営者情報に「作った人」（企画者「自分が 好きな ゲームを 1人で 作った」）を足した
