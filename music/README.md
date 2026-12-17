# 曲の受け取り口

企画者が用意した曲（mp3 / m4a / wav。ゲームではどの端末でも鳴るよう mp3 にそろえる）をここに置く。
Claude Code が、音量をそろえてから `public/assets/bgm/` に入れ、`src/audio/bgmFiles.ts` に登録する。

| 使う場面 | ファイル | ゲーム用 |
| --- | --- | --- |
| タイトル・質問・誕生（メイン） | main_California_Sunset_Groove.m4a | public/assets/bgm/main.mp3 |
| お世話画面（ホーム） | home_Smooth_Minimal_Groove.m4a | public/assets/bgm/home.mp3 |
| MONZ CARD | card_Ten-Second_Timer.m4a | public/assets/bgm/card.mp3 |
| DASH MONZ | dash.m4a | public/assets/bgm/dash.mp3 |
| MONZ SLUGGER | slugger_Diamond_Glory.m4a | public/assets/bgm/slugger.mp3 |
| MYTHCLASH | mythclash_Shadowy_Contour.m4a | public/assets/bgm/mythclash.mp3 |
| MYTHCLASH パック開封 | mythclash_pack.m4a | public/assets/bgm/mythclash_pack.mp3 |
| バトル（MONZ RUMBLE） | battle_Combat_Pulse.m4a | public/assets/bgm/battle.mp3 |
| STREET KING 11〜20戦目のバトル（2026-11-07） | battle2_ch3-4.m4a | public/assets/bgm/battle2.mp3 |
| STREET KING 21〜31戦目のバトル（2026-11-07） | battle3_ch5-6.m4a | public/assets/bgm/battle3.mp3 |
| STREET KING エンディング（2026-11-07） | ending.m4a | public/assets/bgm/ending.mp3 |
| 麻雀クエスト 対戦（2026-11-09） | mahjong_battle.m4a | public/assets/bgm/mahjong.mp3 |
| ROYAL JACKPOT（2026-11-12） | slot.m4a | public/assets/bgm/slot.mp3 |
| ROYAL JACKPOT フリーゲーム・宝箱ボーナス（2026-11-12） | slot_bonus.m4a | public/assets/bgm/slot_bonus.mp3 |
| ROYAL JACKPOT 7の 大当たり（2026-11-17） | slot_jackpot.m4a | public/assets/bgm/slot_jackpot.mp3 |
| 冒険（街・アジト・お店・ステージ 1〜10。2026-12-04） | adventure.m4a | public/assets/bgm/adventure.mp3 |
| 冒険（ステージ 11〜20。2026-12-04） | adventure2.m4a | public/assets/bgm/adventure2.mp3 |
| 冒険 ワールド3（ステージ 21〜30。2026-12-04） | adventure3.m4a | public/assets/bgm/adventure3.mp3 |
| 冒険 ワールド4（ステージ 31〜40。2026-12-16） | adventure4.m4a | public/assets/bgm/adventure4.mp3 |
| 冒険 ワールド5（ステージ 41〜50。2026-12-16） | adventure5.m4a | public/assets/bgm/adventure5.mp3 |
| 冒険の エンディング（2026-12-17） | adventure_end.m4a | public/assets/bgm/adventure_end.mp3 |
| ROYAL JACKPOT 7の 大当たり 2曲め（2026-11-17。2曲から ランダム） | slot_jackpot2.m4a | public/assets/bgm/slot_jackpot2.mp3 |

- 歌・ラップなし（インスト）。
- アプリで公開してよい（商用利用できる）曲だけを使う。

## 効果音（2026-10-26〜）
企画者の効果音は `music/se/`（受け取ったまま）。ゲーム用は音の大きさをそろえて（-15 LUFS）`public/assets/se/` に入れ、`src/audio/seFiles.ts` に登録する。

| 使う場面 | ファイル | ゲームの中の名前 |
| --- | --- | --- |
| MYTHCLASH 通常攻撃 | se/mythclash/attack.mp3 | mcSlash |
| MYTHCLASH 必殺技 | se/mythclash/special.mp3 | mcSpecial |
| MYTHCLASH 攻撃を防御で受けた（防御成功） | se/mythclash/guard_success.mp3 | mcGuardOk |
| MYTHCLASH 毒 | se/mythclash/poison.mp3 | mcPoison |
| MYTHCLASH 回復 | se/mythclash/heal.mp3 | mcHeal |
| MYTHCLASH 雷の魔法 | se/mythclash/magic_thunder.mp3 | mcThunder |
| MYTHCLASH 自然の魔法 | se/mythclash/magic_nature.mp3 | mcNature |
| MYTHCLASH 炎の魔法 | se/mythclash/magic_fire.mp3 | mcFire |
| MYTHCLASH 光の魔法 | se/mythclash/magic_light.mp3 | mcLight |
| MYTHCLASH 闇の魔法 | se/mythclash/magic_dark.mp3 | mcDark |
| MYTHCLASH HP吸収の魔法 | se/mythclash/drain.mp3 | mcDrain |
| MYTHCLASH 魔法防御成功 | se/mythclash/magic_guard_success.mp3 | mcMagicGuardOk |
| MYTHCLASH ステータス上昇（強化・バリア） | se/mythclash/buff.mp3 | mcBuff |
| MYTHCLASH 水の魔法 | se/mythclash/magic_water.mp3 | mcWater |
| MYTHCLASH カウンター成功（必殺と同じ音） | se/mythclash/special.mp3 | mcCounter |
| MYTHCLASH 必殺技のカットイン | se/mythclash/cutin.mp3 | mcCutin |
| MYTHCLASH 火傷 | se/mythclash/burn.mp3 | mcBurn |
| MYTHCLASH 無の魔法 | se/mythclash/magic_none.mp3 | mcMagic |
| MYTHCLASH 攻撃など行動を選んだとき | se/mythclash/select.mp3 | mcSelect |
