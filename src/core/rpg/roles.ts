/**
 * 擬人化RPG の ロールと 技(2026-11-27 企画者「ロール 独自の 専用技」「技は あんまり 被せたくない」「1キャラずつ 完成させる」)。
 * キャラごとに「ロールの 専用技」＋「その MONZ らしい 技(似た 技は 強い ほうだけ)」を 覚える。お世話・MONZ RUMBLE の 技は 変えない。
 * Phaser に 依存しない。
 */
import { addTechRows, type TechRow } from '../battle3d/techTable';

export type Role = '剣士' | '拳闘士' | '弓矢' | '魔法使い' | '僧侶' | 'ネクロマンサー';

/** 種族の ロール(2026-11-26 企画者 OK・CROWNIE は 剣士。2026-11-27 BUNK・GRIT は 拳闘士) */
export const ROLE_OF: Record<string, Role> = {
  zipp: '剣士',
  riot: '剣士',
  crownie: '剣士',
  bunk: '拳闘士',
  grit: '拳闘士',
  snek: '弓矢',
  vybe: '弓矢',
  klak: '魔法使い',
  mofu: '僧侶',
  shellz: '僧侶',
  puni: 'ネクロマンサー',
};

/**
 * えらべる ロール(2026-12-05 企画者「冒険は 最初に 好きな ロールに 決められる。各キャラの ロールに 名前。選んだ ロールの 武器・スキルを 覚える」
 * 「ロールの 名前 OK」「ゲームマスターは クラウニーのみで 出さなくて 良い」)。
 * ロール = 各キャラの 戦い方(sp = もとの キャラ。武器・技・強みは その キャラと 同じ)。強みの 文は【仮】
 */
export const ROLE_PICKS: { sp: string; name: string; desc: string }[] = [
  { sp: 'zipp', name: '雷光剣士', desc: '雷を まとった 剣で すばやく 斬る' },
  { sp: 'riot', name: '炎牙剣士', desc: '炎の 重い 一撃。ピンチで 強く なる' },
  { sp: 'bunk', name: '拳闘士', desc: '拳の 連打と 気弾で 戦う' },
  { sp: 'grit', name: '鉄拳闘士', desc: '大きい 拳。固く なって 自分を 回復' },
  { sp: 'snek', name: '毒影の狩人', desc: '毒の 矢・罠・影で ねらう' },
  { sp: 'vybe', name: '雷鳴の射手', desc: '動き ながら 撃つ 雷の 弓' },
  { sp: 'klak', name: '魔導士', desc: 'まとめて 当てる 魔法と 大きな 一撃' },
  { sp: 'mofu', name: '花の僧侶', desc: '回復と 守り。眠らせて 安全に' },
  { sp: 'shellz', name: '氷水の僧侶', desc: '氷の 魔法と 回復' },
  { sp: 'puni', name: 'ネクロマンサー', desc: '手下を 呼んで 呪いで 戦う' },
];
/**
 * 冒険で 見せる 技の 名前(2026-12-05 企画者「技の 名前 変えようか」「技の 名前 変更 OK」)。キャラの 名前が 入った 技だけ。
 * 中身・お世話・MONZ RUMBLE の 名前は そのまま(見せる 時だけ)
 */
export const ADV_TECH_NAME: Record<string, string> = { バンクバッシュ: '鉄拳バッシュ', グリットプレス: '岩盤プレス', グリットタイタン: '鋼の巨人', ヴァイガルドライブ: '雷鳴ドライブ', ライオファング: '獅子の牙' };
export const advTechName = (n: string): string => ADV_TECH_NAME[n] ?? n;
export const rolePickName = (sp: string): string => ROLE_PICKS.find((r) => r.sp === sp)?.name ?? (ROLE_OF[sp] ?? '');

/** 擬人化RPG だけの 技(企画者 OK 2026-11-27)。数字は 型と 強さから 計算【仮】 */
const RPG_ROWS: TechRow[] = [
  // BUNK(拳闘士)の 専用技
  { species: 'bunk_rpg', name: 'ジャブジャブ', type: '連続攻撃', element: '無', strength: '弱', level: 1, condition: 'なし', effect: 'なし', memo: '左右の パンチで 拳の 気弾を 2発 飛ばす。遠くの 敵にも 届く' },
  // 2026-11-27 企画者「スウェイなんとかって 技 分かりにくすぎる」→ アッパーカットに 替えた
  { species: 'bunk_rpg', name: 'アッパーカット', type: '連続攻撃', element: '無', strength: '中', level: 15, condition: 'なし', effect: 'ふらつき', memo: '下から 打ち上げる 一発。敵を 浮かせて しばらく 動けなく する' },
  { species: 'bunk_rpg', name: 'ブロウクラッシュ', type: 'ビーム', element: '無', strength: '強', level: 30, condition: 'なし', effect: 'ふらつき', memo: '地面を なぐり、前へ 一直線に 衝撃が 走る' },
  { species: 'bunk_rpg', name: '闘魂チャージ', type: '強化', element: '無', strength: '中', level: 45, condition: 'なし', effect: 'なし', memo: '気合を ためて 攻撃と 速さが 上がる。ふつうの 攻撃の 3段めで 衝撃波が 出る' },
  { species: 'bunk_rpg', name: 'ラッシュ・ザ・キング', type: '連続攻撃', element: '無', strength: '大技', level: 60, condition: 'なし', effect: 'ふらつき', memo: 'こぶしの 連打、最後に 大きな アッパー' },
  // ZIPP(剣士)の 技(2026-11-28 企画者「スキルは 剣士ぽく」→ 同じ日「拳闘士と 技が 一緒すぎる(見た目・動き・中身)」→ 剣士だけの 動き方に 作り直し)【案】
  { species: 'zipp_rpg', name: '一閃', type: '連続攻撃', element: '雷', strength: '弱', level: 1, condition: 'なし', effect: 'なし', memo: '剣を 大きく 振って、前の 広い 範囲を まとめて 斬る' },
  { species: 'zipp_rpg', name: '雷光斬り', type: '突進', element: '雷', strength: '弱', level: 1, condition: 'なし', effect: 'なし', memo: '敵の 間を 一瞬で 走りぬけ、通った 敵を ぜんぶ 斬る' },
  { species: 'zipp_rpg', name: '瞬歩斬り', type: '突進', element: '雷', strength: '中', level: 5, condition: 'なし', effect: 'なし', memo: 'ねらった 敵の 前まで 一瞬で 踏みこんで、そのまま 斬る' },
  { species: 'zipp_rpg', name: '飛燕三連', type: '連射', element: '雷', strength: '中', level: 10, condition: 'なし', effect: 'まひ', memo: '剣を 振って、三日月の 斬撃を 3つ 飛ばす' },
  { species: 'zipp_rpg', name: '疾風突き', type: 'ビーム', element: '雷', strength: '中', level: 15, condition: 'なし', effect: 'なし', memo: '一歩 踏みこんで まっすぐ 突く。並んだ 敵を つらぬいて 遠くへ 飛ばす' },
  { species: 'zipp_rpg', name: '残影連斬', type: '連続攻撃', element: '雷', strength: '中', level: 20, condition: 'なし', effect: 'なし', memo: 'ねらった 敵の まわりに 残像が 出て、4回 斬りつける' },
  { species: 'zipp_rpg', name: '雷鳴落とし', type: '落下', element: '雷', strength: '中', level: 25, condition: 'なし', effect: 'まひ', memo: '跳び上がって 剣を 地面に 突き立て、雷を 落とす' },
  { species: 'zipp_rpg', name: '十字斬り', type: '連続攻撃', element: '雷', strength: '強', level: 30, condition: 'なし', effect: '防御ダウン', memo: 'はなれた 敵の 場所に X の 字の 斬撃を 刻む。当たると 守りが 下がる' },
  { species: 'zipp_rpg', name: '居合・雷切', type: '連続攻撃', element: '雷', strength: '強', level: 40, condition: 'なし', effect: 'まひ', memo: '剣を 構えて ためて、一瞬で 大きく 斬りはらう。とても 強い 一撃' },
  { species: 'zipp_rpg', name: '剣気解放', type: '強化', element: '雷', strength: '中', level: 45, condition: 'なし', effect: 'なし', memo: 'しばらく 攻撃が 上がり、ふつうの 攻撃でも 小さな 斬撃が 飛ぶ' },
  { species: 'zipp_rpg', name: '天裂き', type: '連射', element: '雷', strength: '大技', level: 60, condition: 'なし', effect: 'まひ', memo: '剣を 振り下ろして、敵を つらぬいて 進む 巨大な 斬撃を 飛ばす' },
  { species: 'zipp_rpg', name: '千雷一刀', type: '火柱', element: '雷', strength: '大技', level: 70, condition: 'なし', effect: 'まひ', memo: '剣を 天に かかげて 雷を 呼び、まわりの 敵 1体ずつに 近い 順で 雷を 落とす' },
  // SNEK(弓矢)の 専用技(2026-11-28 企画者「他の キャラの 技とか ロールの 動き 確認」→ SNEK から・今までと 同じ 形)【案】
  { species: 'snek_rpg', name: 'ダブルショット', type: '連射', element: '闇', strength: '弱', level: 1, condition: 'なし', effect: 'なし', memo: '矢を 2本 いっしょに 撃つ' },
  { species: 'snek_rpg', name: 'アローレイン', type: '火柱', element: '闇', strength: '中', level: 20, condition: 'なし', effect: 'どく', memo: 'ねらった 所に 毒の 矢を 雨の ように ふらせる' },
  { species: 'snek_rpg', name: 'チャージショット', type: 'ビーム', element: '闇', strength: '強', level: 30, condition: 'なし', effect: 'なし', memo: 'ボタンを 押して いる 間 弓を 引きしぼる。はなすと 敵を つらぬく 大きな 矢' },
  { species: 'snek_rpg', name: '鷹の目', type: '強化', element: '無', strength: '中', level: 45, condition: 'なし', effect: 'なし', memo: 'しばらく 攻撃と 攻撃の 速さが 上がり、ふつうの 矢が 敵を つらぬく' },
  { species: 'snek_rpg', name: '千本矢', type: '連射', element: '闇', strength: '大技', level: 60, condition: 'なし', effect: 'どく', memo: '前に 広く 9本の 毒矢を いっきに 放つ' },
  // KLAK(魔法使い)の 専用技(2026-11-29 企画者「次は KLAK の 魔法使い」)【案】。強み = まとめて 当てる・少し 遅れて 大きな 一撃
  { species: 'klak_rpg', name: 'マジックミサイル', type: '連射', element: '光', strength: '弱', level: 1, condition: 'なし', effect: 'なし', memo: '近くの 敵を 追いかける 光の 玉を 3つ 撃つ' },
  // 2026-11-29 企画者「ラグナロク みたいに、その場が 少しの あいだ 燃えてる 範囲技 ほしい」
  { species: 'klak_rpg', name: 'ファイアフィールド', type: '設置', element: '炎', strength: '中', level: 10, condition: 'なし', effect: 'やけど', memo: 'ねらった 所を しばらく 燃やす。中に いる 敵に 何度も 当たり、やけどに する' },
  { species: 'klak_rpg', name: 'メテオ', type: '火柱', element: '光', strength: '強', level: 15, condition: 'なし', effect: 'ふらつき', memo: 'ねらった 所に 予告の 輪。少し あとに 光の 隕石が 落ちる' },
  { species: 'klak_rpg', name: 'マナバースト', type: '回転', element: '光', strength: '強', level: 30, condition: 'なし', effect: 'なし', memo: 'ボタンを 押して いる 間 魔力を ためる。はなすと まわりに 大爆発' },
  { species: 'klak_rpg', name: '魔力解放', type: '強化', element: '光', strength: '中', level: 45, condition: 'なし', effect: 'なし', memo: 'しばらく 攻撃が 上がり、技の 待ち時間が 短く なる。ふつうの 魔法の 玉も 大きく なる' },
  // MOFU(僧侶)の 専用技(2026-11-29 企画者「次は 僧侶 作って いこう」)【案】。強み = 回復と 守りで たおれない・聖なる 光で まとめて
  { species: 'mofu_rpg', name: 'ホーリーライト', type: '弾', element: '光', strength: '弱', level: 1, condition: 'なし', effect: 'なし', memo: '聖なる 光の 玉を 撃つ。当たると 自分が 少し 回復' },
  { species: 'mofu_rpg', name: 'ブレッシング', type: '強化', element: '光', strength: '中', level: 20, condition: 'なし', effect: 'なし', memo: '味方 ぜんいんに、しばらく 攻撃が 上がり 受ける ダメージが 減る 加護' },
  // 2026-11-29 企画者「地面を 十字架で 緑の エリア。そこに いる 仲間や 自分は 回復。敵は 回復 できない」「だいぶ レベルを 上げると 仲間を 生き返らせる 技」
  { species: 'mofu_rpg', name: 'サンクチュアリ', type: '設置', element: '光', strength: '中', level: 30, condition: 'なし', effect: 'なし', memo: 'ねらった 所に 緑の 十字架の 陣。十字の 上に いる 仲間と 自分は 回復し 続ける（敵は 回復 しない）' },
  { species: 'mofu_rpg', name: 'リザレクション', type: '回復', element: '光', strength: '大技', level: 50, condition: 'なし', effect: 'なし', memo: 'いちばん 近い 倒れた 仲間を 生き返らせる（方向を きめると その 方向の 仲間）。自分には 使えない' },
  { species: 'mofu_rpg', name: 'マグヌス', type: '設置', element: '光', strength: '強', level: 40, condition: 'なし', effect: 'なし', memo: 'ねらった 所に 聖なる 十字の 陣。しばらく 中の 敵に 何度も 当たる' },
  // PUNI(ネクロマンサー)の 専用技(2026-11-30 企画者「ネクロマンサーの プニ 作って いこう」)【案】。強み = 手下(ちびぷに)を 呼んで いっしょに 戦う・呪いで 弱らせる
  // 2026-11-30 企画者「カースは ゴーレムの 影の 手下を 1体 召喚」「ねむりぷに玉は やめて ドラゴンの 影の 手下」
  { species: 'puni_rpg', name: 'カース', type: '強化', element: '闇', strength: '中', level: 20, condition: 'なし', effect: 'なし', memo: '体力を 使って ゴーレムの 影を 呼ぶ。かたくて 敵を 引きつける 盾' },
  { species: 'puni_rpg', name: 'サモン・シャドウドラゴン', type: '強化', element: '闇', strength: '大技', level: 70, condition: 'なし', effect: 'なし', memo: '体力を 使って ドラゴンの 影を 呼ぶ。遠くから 炎の 玉を 吐く' },
  { species: 'puni_rpg', name: 'サモン・ぷにキング', type: '強化', element: '闇', strength: '大技', level: 60, condition: 'なし', effect: 'なし', memo: '体力を 使って 大きな 王さま ぷにを 呼ぶ。しばらく いっしょに 戦う' },
  // SHELLZ(僧侶)の 専用技(2026-11-30 企画者「魔法と 僧侶の ハーフ。魔法の 氷の 範囲 攻撃と いやしの 回復と リザレクション」)【案】
  { species: 'shellz_rpg', name: 'フロストボール', type: '弾', element: '水', strength: '弱', level: 1, condition: 'なし', effect: '遅くする', memo: '氷の 玉を 撃つ。当たると はじけて、まわりの 敵の 足を 遅く する' },
  { species: 'shellz_rpg', name: 'アイスフィールド', type: '設置', element: '水', strength: '中', level: 15, condition: 'なし', effect: '遅くする', memo: 'ねらった 所を 凍らせる。しばらく 中の 敵に 当たり 続け、足を 遅く する' },
  { species: 'shellz_rpg', name: 'ブリザード', type: '設置', element: '水', strength: '強', level: 30, condition: 'なし', effect: '遅くする', memo: 'ねらった 所に 大きな 吹雪。しばらく 中の 敵に 何度も 当たり、足を 遅く する' },
  { species: 'shellz_rpg', name: 'アブソリュートゼロ', type: '設置', element: '水', strength: '大技', level: 70, condition: 'なし', effect: 'ふらつき', memo: 'まわりを 一気に 凍らせる。敵を 氷づけに して しばらく 動けなく する（ボスは 凍らない）' },
  // VYBE(弓矢)の 専用技(2026-11-30 企画者「スライド しながら 矢を 撃ったり、雷系の 技を 入れよう」)【案】
  { species: 'vybe_rpg', name: 'スライドショット', type: '連射', element: '雷', strength: '弱', level: 1, condition: 'なし', effect: 'まひ', memo: '横へ すべり ながら 雷の 矢を 2本 撃つ（使う たびに 左右 交互）' },
  { species: 'vybe_rpg', name: '電光スライド', type: '突進', element: '雷', strength: '中', level: 25, condition: 'なし', effect: 'まひ', memo: '雷を まとって 前へ すべりぬけ、通った 敵を ぜんぶ しびれさせる' },
  // GRIT(拳闘士)の 専用技(2026-11-30 企画者「自分のみ 体力 回復の スキル」)【案】
  { species: 'grit_rpg', name: '巨拳三連弾', type: '連射', element: '無', strength: '大技', level: 70, condition: 'なし', effect: 'ふらつき', memo: 'でかい 拳を 3発 続けて 飛ばす。敵を つらぬいて ふき飛ばす' },
  { species: 'grit_rpg', name: 'ど根性', type: '回復', element: '無', strength: '中', level: 25, condition: 'なし', effect: 'なし', memo: '歯を くいしばって、自分の 体力を 回復（自分 だけ）' },
  // RIOT(剣士)の 専用技(2026-11-30 企画者「次は RIOT 作ろう」)【案】。強み = 炎の 重い 一撃・ピンチに 強い(HP 半分 以下で 怒り)
  { species: 'riot_rpg', name: '炎の大振り', type: '連続攻撃', element: '炎', strength: '弱', level: 1, condition: 'なし', effect: 'やけど', memo: '炎を まとった 剣を 大きく 振って、前の 敵を まとめて 斬る。やけど' },
  // CROWNIE の オリジナル技(2026-11-30 企画者「悪魔 じゃなくて 影の 鎧を 着た 影の 剣士」←「オリジナル技の 悪魔の 手下を 出そう。ネクロマンサーと 同じく 体力を 使って 召喚。ドラゴンと 同じ 強さ ぐらい」)。名前・レベル【仮】
  { species: 'crownie_rpg', name: 'サモン・シャドウナイト', type: '強化', element: '闇', strength: '大技', level: 60, condition: 'なし', effect: 'なし', memo: '体力を 使って 影の 鎧を 着た 影の 剣士を 呼ぶ。影の 剣で まわりの 敵を まとめて なぎはらう' },
  // 2026-11-30 企画者「サモン ぷにキング やめて 自己回復に。癒しの 綿毛 みたいな 感じ」(名前【仮】)
  // お守りの スキル(2026-12-02 企画者「お守りは 装備 して いると スキル 1つ 使える。技セットに 出る。外すと 使えない」)。名前【仮】
  { species: 'charm_rpg', name: '黒鉄の守り', type: '守り', element: '無', strength: '弱', level: 1, condition: 'なし', effect: 'なし', memo: 'しばらく 受ける ダメージが ほんの 少し 減る（黒鉄のメダルを つけて いる 間だけ）' },
  { species: 'charm_rpg', name: '王者のいやし', type: '回復', element: '光', strength: '中', level: 1, condition: 'なし', effect: 'なし', memo: 'いやしのしずくと 同じ。緑の 光の 玉を 3つ 出して 回復（王者の首飾りを つけて いる 間だけ）' },
  { species: 'charm_rpg', name: '紅蓮の火球', type: '弾', element: '炎', strength: '中', level: 1, condition: 'なし', effect: 'やけど', memo: '火の玉を 飛ばす。壁か 敵に 当たると、そこが 少しの 間 燃える（紅蓮の宝珠を つけて いる 間だけ）' },
  { species: 'charm_rpg', name: '黒影の気', type: '強化', element: '闇', strength: '中', level: 1, condition: 'なし', effect: 'なし', memo: '10秒 ほど 攻撃力と 攻撃の 速さが 上がる（黒影の数珠を つけて いる 間だけ）' },
  // 2026-12-04 企画者「リンクベリーを ゲットすると プレイヤーは 特別な スキルを ゲット。ソウルシード。ずっと スキル セット 可能」
  { species: 'skill_rpg', name: 'ソウルシード', type: '強化', element: '無', strength: '中', level: 1, condition: 'なし', effect: 'なし', memo: '手下に した 雑魚を 呼び出す。もう一度 使うと もどす（体力は ステージが 変わるまで そのまま。倒れたら 次の ステージまで 出せない）' },
  { species: 'puni_rpg', name: 'ぷにぷに再生', type: '回復', element: '闇', strength: '中', level: 60, condition: 'なし', effect: 'なし', memo: '回復の 玉を 出して 自分を 回復' },
];
addTechRows(RPG_ROWS);

/** 種族ごとに 覚える 技と レベル(専用技 ＋ しぼった その MONZ の 技) */
export const RPG_LEARN: Record<string, [string, number][]> = {
  bunk: [
    ['ジャブジャブ', 1],
    ['バンクバッシュ', 1],
    ['ドスンパクト', 10],
    ['アッパーカット', 15],
    ['跳ねつき連撃', 20],
    ['瞬速スピン', 25],
    ['ブロウクラッシュ', 30],
    ['剛力クラッシュ', 40],
    ['闘魂チャージ', 45],
    ['ラッシュ・ザ・キング', 60],
    ['煉獄崩拳', 70],
  ],
  // 2026-11-27 Claude の 案【案】: 剣士の 専用技 5 ＋ しぼった ZIPP の 技 6
  zipp: [
    ['一閃', 1],
    ['雷光斬り', 1],
    ['瞬歩斬り', 5],
    ['飛燕三連', 10],
    ['疾風突き', 15],
    ['残影連斬', 20],
    ['雷鳴落とし', 25],
    ['十字斬り', 30],
    ['居合・雷切', 40],
    ['剣気解放', 45],
    ['天裂き', 60],
    ['千雷一刀', 70],
  ],
  // 2026-11-28 Claude の 案【案】: 弓矢の 専用技 5 ＋ しぼった SNEK の 技 5
  snek: [
    ['毒牙', 1],
    ['ダブルショット', 1],
    ['影すべり', 10],
    ['毒のしずく', 15],
    ['アローレイン', 20],
    ['見切りの影', 25],
    ['チャージショット', 30],
    ['とぐろの罠', 40],
    ['鷹の目', 45],
    ['千本矢', 60],
    ['蛇行黒閃', 70],
  ],
  // 2026-11-29 Claude の 案【案】: 魔法使いの 専用技 4 ＋ しぼった KLAK の 技 6
  klak: [
    ['カチンショット', 1],
    ['マジックミサイル', 1],
    ['ファイアフィールド', 10],
    ['メテオ', 15],
    ['照準ライン', 20],
    ['十字ワイヤー', 25],
    ['マナバースト', 30],
    ['時限ボム', 35],
    ['装甲砕き音波', 40],
    ['魔力解放', 45],
    ['終端狙撃陣', 70],
  ],
  // 2026-11-30 Claude の 案【案】: ネクロマンサーの 専用技 2 ＋ しぼった PUNI の 技 8
  // 2026-11-30 企画者「シェルズは 魔法と 僧侶の ハーフ」【案】
  shellz: [
    ['水玉ショット', 1],
    ['フロストボール', 1],
    ['潮の壁', 5],
    ['いやしのしずく', 10],
    ['アイスフィールド', 15],
    ['間欠泉', 20],
    ['ブリザード', 30],
    ['水の鎧', 40],
    ['リザレクション', 50],
    ['大瀑布砲', 60],
    ['アブソリュートゼロ', 70],
  ],
  // 2026-11-30 企画者「ヴァイブ 作ろう。スライド しながら 矢を 撃ったり、雷系の 技を 入れよう」【案】
  vybe: [
    ['スライドショット', 1],
    ['ダブルショット', 1],
    ['影すべり', 5],
    ['雷紋', 10],
    ['連鎖いなずま', 15],
    ['電気のリズム', 20],
    ['電光スライド', 25],
    ['チャージショット', 30],
    ['雷撃ダイブ', 40],
    ['ヴァイガルドライブ', 60],
    ['光狼のキバ', 70],
  ],
  // 2026-11-30 企画者「グリットは 拳闘士の スキルも ありつつ、自分の 防御 上げて 固く する スキル、自分のみ 体力 回復の スキル、パンチ系の スキルは バンクより 遅いけど 大きい 拳で 強く」【案】
  grit: [
    ['ドスンヘッド', 1],
    ['ジャブジャブ', 1],
    ['頑固ガード', 5],
    ['アッパーカット', 10],
    ['押し出し', 15],
    ['剛力クラッシュ', 20],
    ['ど根性', 25],
    ['グリットプレス', 30],
    ['岩鉄ボディ', 40],
    ['ラッシュ・ザ・キング', 50],
    ['グリットタイタン', 60],
    // 2026-11-30 企画者「煉獄崩拳は やめよう。でかい 拳を 3発 連続で 飛ばそう」(名前【仮】)
    ['巨拳三連弾', 70],
  ],
  // 2026-11-30 Claude の 案【案】: 剣士の 専用技 1 ＋ 剣で 使える RIOT の 技 10(炎と 重い 一撃・ZIPP の 雷・速さと ちがう 強み)
  riot: [
    ['炎の大振り', 1],
    ['火花', 1],
    ['噛みつきダイブ', 10],
    ['炎環走り', 15],
    ['獣性ブースト', 20],
    ['牙王クラッシュ', 25],
    ['ライオファング', 30],
    ['爆炎ブレス', 35],
    ['爆走牙', 50],
    ['轟炎牙王', 60],
    ['王者の爪', 70],
  ],
  // 2026-11-30 企画者「クラウニーの 技は 拳闘士から 剛力クラッシュ・バンクバッシュ・闘魂チャージ・煉獄崩拳、剣士から 瞬歩斬り・残影連斬・居合・雷切・天裂き・千雷一刀」(覚える レベルは 元の まま)
  crownie: [
    // 2026-11-30 企画者「追加で 弓矢から アローレイン・見切りの影・チャージショット・千本矢」
    ['バンクバッシュ', 1],
    ['瞬歩斬り', 5],
    ['残影連斬', 20],
    ['アローレイン', 20],
    ['見切りの影', 25],
    ['チャージショット', 30],
    ['剛力クラッシュ', 40],
    ['居合・雷切', 40],
    ['闘魂チャージ', 45],
    ['天裂き', 60],
    ['千本矢', 60],
    ['煉獄崩拳', 70],
    ['千雷一刀', 70],
    // 2026-11-30 企画者「追加で 魔法から ファイアフィールド・照準ライン・終端狙撃陣、僧侶から いやしのしずく・リザレクション。オリジナル技の 悪魔の 手下」
    ['ファイアフィールド', 10],
    ['いやしのしずく', 10],
    ['照準ライン', 20],
    ['リザレクション', 50],
    ['サモン・シャドウナイト', 60],
    ['終端狙撃陣', 70],
  ],
  puni: [
    ['ぽよん玉', 1],
    ['ぷに分裂弾', 1],
    ['ぷるんガード', 10],
    ['ぽよぽよ連弾', 15],
    ['カース', 20],
    ['ぷにトラップ', 25],
    ['ぷに触手ドレイン', 45],
    ['超弾性チャージ', 50],
    ['ぷにぷに再生', 60],
    ['サモン・シャドウドラゴン', 70],
  ],
  // 2026-11-29 Claude の 案【案】: 僧侶の 専用技 3 ＋ しぼった MOFU の 技 7
  mofu: [
    ['ホーリーライト', 1],
    ['わたげだま', 1],
    ['もふガード', 5],
    ['いやしのしずく', 10],
    ['ブレッシング', 20],
    ['ねむりの綿雨', 25],
    ['サンクチュアリ', 30],
    ['マグヌス', 40],
    ['花嵐のゆりかご', 50],
    // 2026-11-30 企画者「リザレクションは 50 レベルで 覚えよう」(80 → 50)
    ['リザレクション', 50],
    ['生命樹の抱擁', 60],
    ['千花天幕', 70],
  ],
};

/** 擬人化の 3D モデル(企画者の Tripo・軽くした もの) */
// snek・klak は 3D が まだ ない ので ZIPP・BUNK の 体を 借りる【仮】(2026-11-28 企画者「今 できて いるの 仮で 使って」)
export const RPG_MODEL: Record<string, string> = { bunk: 'assets/rpg/bunk_rpg.glb', zipp: 'assets/rpg/zipp_rpg.glb', snek: 'assets/rpg/snek_rpg.glb', klak: 'assets/rpg/klak_rpg.glb', mofu: 'assets/rpg/mofu_rpg.glb', puni: 'assets/rpg/puni_rpg.glb', riot: 'assets/rpg/riot_rpg.glb', grit: 'assets/rpg/grit_rpg.glb', vybe: 'assets/rpg/vybe_rpg.glb', shellz: 'assets/rpg/shellz_rpg.glb', crownie: 'assets/rpg/crownie_rpg.glb' };
/** 擬人化の モデルが ある 種族(試作で 切りかえる 順) */
export const RPG_SPECIES = Object.keys(RPG_MODEL);

/** 擬人化での 説明(MONZ の 技を 擬人化で 使う ときの 中身) */
/** パンチ系の 技(GRIT は 1発ずつ 遅いけど 大きい 拳で 強い。2026-11-30 企画者) */
export const PUNCH_TECHS = new Set(['巨拳三連弾', 'ジャブジャブ', 'アッパーカット', '跳ねつき連撃', '瞬速スピン', '剛力クラッシュ', 'ブロウクラッシュ', 'ラッシュ・ザ・キング', '煉獄崩拳']);
const RPG_DESC: Record<string, string> = {
  // SHELLZ(僧侶)
  水玉ショット: '水の 玉を 撃つ。当たると はじけて まわりにも',
  潮の壁: '前に 水の 柱を 立てる。敵や 敵の 弾が 当たると はじけて 消える（ぶつかった 敵は ダメージを 受けて 押し返される）',
  間欠泉: 'ねらった 敵の 足もとから 水の 柱が ふき上がる',
  水の鎧: '厚い 水の 鎧で、長い あいだ 受ける ダメージを 大きく 減らす',
  大瀑布砲: '極太の 水流を 前へ。並んだ 敵を まとめて ふき飛ばす',
  // VYBE(弓矢)
  雷紋: '雷の 矢を 1本。当たると しびれさせる',
  連鎖いなずま: '雷の 矢が 当たると、まわりの 敵へ いなずまが 次々 とびうつる',
  電気のリズム: 'しばらく 足が 速く なり、攻撃の 速さも 少し 上がる',
  雷撃ダイブ: '高く 跳んで、いなずまに なって 敵の 上へ 落ちる',
  ヴァイガルドライブ: 'ねらった 所に いなずまの 雨を 降らせる',
  光狼のキバ: '光の 狼の 矢を はなつ。敵を 追いかけて つらぬき、まわりへ いなずまが とびうつる',
  // GRIT(拳闘士)
  ドスンヘッド: '低く ふみこみ、ひたいを ぶつける。敵を ふき飛ばす',
  押し出し: '肩で ぶつかり、敵を 遠くまで 押しとばす',
  頑固ガード: 'ふんばって、しばらく 受ける ダメージを 減らす',
  岩鉄ボディ: '体を 岩の ように 固めて、長い あいだ 受ける ダメージを 大きく 減らす',
  グリットプレス: '太い 腕を 広げて クルクル 回り、まわりの 敵を 3回 なぎはらう',
  グリットタイタン: '大岩の ように 跳び、胸から 地面へ 激突。まわりに 大きな 衝撃',
  // RIOT(剣士)
  火花: '剣先から 炎の 玉を 山なりに 飛ばす。遠くの 敵にも 届く',
  噛みつきダイブ: 'ねらった 敵の 前まで 跳びこんで、炎の 剣で 斬りつける',
  炎環走り: 'ねらった 所に 炎の 輪。しばらく 燃えて、中の 敵に 当たり 続ける',
  獣性ブースト: 'ほえて、しばらく 攻撃が 上がる',
  牙王クラッシュ: '少し 身を 引いて、肩から 速い 体当たり。敵を ふき飛ばす',
  ライオファング: '下から 炎の 剣で 切り上げる。敵を 浮かせて しばらく 動けなく する',
  爆炎ブレス: '大きな 火の玉を 吐く。当たると 大爆発',
  爆走牙: '炎を 引いて 走りぬけ、通った 敵を ぜんぶ 斬る',
  轟炎牙王: '炎の 獣を まとって 跳び、落ちた 所で 大爆発',
  王者の爪: '炎の 剣で 巨大な 炎の 斬撃を 3発 連続で 放つ。敵を つらぬいて やけど',
  バンクバッシュ: '肩から 体当たり。ぶつかった 敵を 大きく ふき飛ばす',
  ドスンパクト: '跳び上がって 地面を 踏みつけ、まわりの 敵を ふらつかせる',
  跳ねつき連撃: '前へ 跳ねながら 3回 なぐる。1回ごとに 前へ 進む',
  瞬速スピン: '雷を まとって 回りながら フックを 2回。まわりの 敵 ぜんぶに 当たる',
  剛力クラッシュ: 'ボタンを 押して いる 間 力を ためる。はなすと 重い ストレート。ためきると 炎の 衝撃波が 前へ 飛ぶ',
  煉獄崩拳: '地面を なぐって、ねらった 所に 炎の 柱を 立てる',
  // SNEK(弓矢)
  毒牙: '毒を ぬった 矢を 1本 撃つ。当たると どくに なる ことが ある',
  影すべり: '後ろへ すべって 下がり ながら 矢を 3本 撃つ',
  毒のしずく: '毒の 矢を 地面に 撃ちこみ、しばらく 毒の 場を つくる',
  見切りの影: '影に なって 向いて いる 方へ すばやく 移動 する。移動 中は 攻撃を うけない',
  とぐろの罠: '足もとに 罠を しかける。ふんだ 敵と まわりの 敵を しばらく 動けなく する（ボスには 効かない）。次に 使える までが 長い',
  // PUNI(ネクロマンサー)
  ぽよん玉: 'ぷにの 玉を 投げる。当たると はじけて まわりにも',
  ぷに分裂弾: '体力を 使って 狼の 影を 呼ぶ。すばやく 近くの 敵に かみつく',
  ぷるんガード: '体を 広げた 膜で、しばらく 受ける ダメージを 減らす',
  ぽよぽよ連弾: '敵を 追いかける ぷに玉を 3つ',
  ぷにトラップ: 'ねらった 所に 大きな 水の かたまりを 落として、ぷにぷにの 水たまりを 作る。ふんだ 敵は 足が 遅く なる',
  ぷにぷに再生: '回復の 玉を 4つ 出す。その 場で はなすと 自分を 回復。方向を きめて 投げると その 方向の 手下を 回復（手下が いない 時は その 先に しばらく 漂う）',
  ぷに触手ドレイン: '触手を のばして 前の 敵から 力を 吸う',
  超弾性チャージ: 'しばらく 自分と 手下の 攻撃が 上がる',
  万象ねむりぷに玉: '大きな ねむりの ぷに玉。はじけた まわりの 敵を 眠らせる（ボスには 効かない）',
  // MOFU(僧侶)
  わたげだま: 'ふわふわの 綿毛の 玉を 撃つ。当たると はじけて まわりにも',
  もふガード: '毛を ふくらませて しばらく 受ける ダメージを 減らす',
  いやしのしずく: '緑の 光の 玉を 3つ 出す。その 場で はなすと 自分を 回復。方向を きめて 投げると その 方向の いちばん 近い 仲間へ（仲間が 遠い 時は その 先に しばらく 漂い、ふれた 人が 回復）',
  ねむりの綿雨: 'ねらった 敵 1体の 上に 小さな 雲。綿毛の 雨で 眠らせる（ボスには 効かない）',
  // 2026-11-30 企画者「説明は 距離と 威力 増加で いい。いちいち 2倍 とか 書かないで」
  花嵐のゆりかご: '花びらの 渦を まとい、しばらく 通常攻撃の 威力と 速さが 増加',
  生命樹の抱擁: 'いやしのしずくの 強い 版。大きな 緑の 光の 玉を 5つ 出して 大きく 回復（その 場で はなす = 自分・投げる = 仲間へ／その 先に 漂う）',
  千花天幕: '自分の まわりに 花の 陣。しばらく 中に いると 回復し 続け、中の 敵には 少しずつ ダメージ',
  // KLAK(魔法使い)
  カチンショット: 'はさみを 打ち鳴らして 大きな 音の 玉を 撃つ。当たると はじけて まわりの 敵にも',
  照準ライン: '照準を 合わせて、まっすぐ 前へ 魔法の 玉を 3発 続けて 撃つ',
  十字ワイヤー: '光る ワイヤーを はり、上に いる 敵を 遅く する',
  時限ボム: '前に 爆弾を 置く。少し あとに 大きく 爆発',
  装甲砕き音波: 'はさみを 高速で 鳴らす 音波。まわりの 敵の 守りを 下げる',
  終端狙撃陣: 'ねらった 所に 雷の 嵐を 呼ぶ。しばらく 雷が 次々 落ちて、中の 敵 ぜんぶに 何度も 当たる',
  蛇行黒閃: '大きな 闇の 矢を 放つ。蛇の ように くねり ながら 進み、通った 敵を ぜんぶ つらぬく',
};
/** 技の 説明(擬人化RPG の 専用技は ここ・ほかは 技の 表の メモ) */
export const rpgTechDesc = (name: string): string | null => RPG_DESC[name] ?? RPG_ROWS.find((r) => r.name === name)?.memo ?? null;

/** その レベルで 覚えている 技(覚える 順) */
export const rpgLearned = (species: string, level: number): string[] => (RPG_LEARN[species] ?? []).filter(([, l]) => level >= l).map(([n]) => n);

/** 技ごとの 特別な 動き【仮】: combo = 連打の 回数・finale = 最後の 一発の 倍・counter = 構えて 反撃・haste = 速さの 倍 */
/** 剣士の 技の 動き方(拳闘士と ちがう 中身): arc 広く 斬る・through 走りぬけ・thrust 突き・flurry ねらった 敵に 連続・xcut はなれた 所に X・iai ため斬り・wave つらぬく 斬撃・storm まわり 全部に 落雷 */
/** 弓矢の 動き方: arrow1 矢 1本・volley 何本も 扇に・backstep 下がり ながら 撃つ・rain 矢の 雨・charged 引きしぼって 大きな 矢 */
export type SwordMove = 'tackle' | 'stomp' | 'upper' | 'hopcombo' | 'spinhook' | 'heavy' | 'jabs' | 'arc' | 'dashcut' | 'through' | 'thrust' | 'flurry' | 'xcut' | 'iai' | 'wave' | 'storm' | 'arrow1' | 'volley' | 'backstep' | 'rain' | 'charged' | 'trap' | 'snake' | 'orb' | 'missile' | 'meteor' | 'burst' | 'bomb' | 'lockon' | 'shadowstep' | 'firefield' | 'triple' | 'wire' | 'holy' | 'magnus' | 'flowerfield' | 'healorb' | 'sanctuary' | 'revive' | 'sleepcloud' | 'cradle' | 'poisonfield' | 'waterfield' | 'fireball' | 'kingclaw' | 'lariat' | 'fist3' | 'slideshot' | 'chainbolt' | 'thunderrain' | 'lightwolf' | 'tidewall' | 'frostorb' | 'icefield' | 'blizzard' | 'abszero' | 'summon' | 'curse' | 'sleeporb' | 'soulseed';
export const RPG_SPECIAL: Record<string, { combo?: number; finale?: number; counter?: boolean; haste?: number; shots?: number; move?: SwordMove; windup?: number; swordWave?: boolean; fistShock?: boolean; charge?: boolean; hawk?: boolean; cd?: number; mana?: boolean; bless?: boolean; healK?: number; minion?: 'wolf' | 'golem' | 'dragon' | 'king' | 'knight'; selfOnly?: boolean; guard?: { time: number; cut: number }; rooted?: boolean; noAtk?: boolean; aspd?: number; time?: number; ignite?: boolean }> = {
  // 拳闘士(BUNK)の 技(2026-11-28 企画者「まずは 拳闘士 直して いこう」→ 剣士と 同じく 技ごとに ちがう 中身・動き・見た目)【案】
  ジャブジャブ: { move: 'jabs', windup: 0.08 },
  バンクバッシュ: { move: 'tackle' },
  ドスンパクト: { move: 'stomp', windup: 0.35 },
  アッパーカット: { move: 'upper', windup: 0.25 },
  跳ねつき連撃: { move: 'hopcombo' },
  瞬速スピン: { move: 'spinhook' },
  剛力クラッシュ: { move: 'heavy', windup: 0.15, charge: true, rooted: true },
  闘魂チャージ: { haste: 1.25, fistShock: true },
  'ラッシュ・ザ・キング': { combo: 6, finale: 2.5 },
  一閃: { move: 'arc', windup: 0.12 },
  雷光斬り: { move: 'through' },
  瞬歩斬り: { move: 'dashcut' },
  飛燕三連: { shots: 3 },
  疾風突き: { move: 'thrust', windup: 0.2 },
  残影連斬: { move: 'flurry', combo: 4 },
  十字斬り: { move: 'xcut', windup: 0.3 },
  '居合・雷切': { move: 'iai', windup: 0.7 },
  剣気解放: { swordWave: true },
  天裂き: { move: 'wave', windup: 0.45 },
  千雷一刀: { move: 'storm', windup: 0.6 },
  // 弓矢(SNEK)【案】
  毒牙: { move: 'arrow1', windup: 0.12 },
  ダブルショット: { move: 'volley', shots: 2, windup: 0.1 },
  影すべり: { move: 'backstep', windup: 0.05 },
  アローレイン: { move: 'rain', windup: 0.3 },
  // 2026-11-29 企画者「見切りの影は 移動 スキルに」
  見切りの影: { move: 'shadowstep', windup: 0.02, cd: 4 },
  チャージショット: { move: 'charged', windup: 0.12, charge: true },
  // 2026-11-29 企画者「クールタイム 長い けど トラップの スキル ほしい。ボスには 効かない けど 雑魚 一定時間 止められる」
  とぐろの罠: { move: 'trap', windup: 0.2, cd: 20 },
  毒のしずく: { move: 'poisonfield', windup: 0.3 },
  ぷにトラップ: { move: 'waterfield', windup: 0.3 },
  // ネクロマンサー(PUNI)【案】
  ぽよん玉: { move: 'orb', windup: 0.15 },
  // 2026-12-04 企画者「リンクベリーを ゲットすると 特別な スキル ソウルシード。もう一度 使うと 仲間を 回収」(待ち時間は 技の 中で 決める)
  ソウルシード: { move: 'soulseed', windup: 0.2, cd: 1.5 },
  ぷに分裂弾: { move: 'summon', minion: 'wolf', windup: 0.3, cd: 12 },
  ぽよぽよ連弾: { move: 'missile', shots: 3, windup: 0.15 },
  カース: { move: 'summon', minion: 'golem', windup: 0.4, cd: 25 },
  'サモン・シャドウドラゴン': { move: 'summon', minion: 'dragon', windup: 0.6, cd: 35 },
  'サモン・シャドウナイト': { move: 'summon', minion: 'knight', windup: 0.6, cd: 35 },
  // SHELLZ(僧侶)【案】: 氷の 範囲 魔法・回復・リザレクション
  水玉ショット: { move: 'orb', windup: 0.15 },
  フロストボール: { move: 'frostorb', windup: 0.15 },
  // 2026-11-30 企画者「潮の壁は 水の 柱を 前に 出して 相手が 当たったら 消える 技」
  潮の壁: { move: 'tidewall', windup: 0.15 },
  アイスフィールド: { move: 'icefield', windup: 0.25 },
  ブリザード: { move: 'blizzard', windup: 0.4 },
  水の鎧: { guard: { time: 8, cut: 0.6 } },
  アブソリュートゼロ: { move: 'abszero', windup: 0.5, cd: 30 },
  // VYBE(弓矢)【案】: すべり ながら 撃つ・雷
  スライドショット: { move: 'slideshot', windup: 0.05 },
  雷紋: { move: 'arrow1', windup: 0.12 },
  連鎖いなずま: { move: 'chainbolt', windup: 0.15 },
  // 2026-11-30 企画者「電気のリズムを 移動 スピード 上げて。攻撃 スピード そこまで 上げなくて 良い。威力は 上げないで」
  電気のリズム: { haste: 1.45, aspd: 0.85, noAtk: true },
  電光スライド: { move: 'through', windup: 0.1 },
  ヴァイガルドライブ: { move: 'thunderrain', windup: 0.35 },
  光狼のキバ: { move: 'lightwolf', windup: 0.35 },
  // GRIT(拳闘士)【案】: 固く なる・自分を 回復
  ドスンヘッド: { move: 'tackle', windup: 0.2 },
  押し出し: { move: 'tackle', windup: 0.25 },
  // 2026-11-30 企画者「グリットプレスは ラリアット みたいに クルクル 回って、3回 ぐらいの 範囲 攻撃に」
  // 2026-11-30 企画者「グリットプレス 出してる 間は 動ける ように」→ 回り ながら ふつうに 歩ける(跳ばない)
  グリットプレス: { move: 'lariat', windup: 0.2 },
  巨拳三連弾: { move: 'fist3', windup: 0.3 },
  頑固ガード: { guard: { time: 5, cut: 0.4 } },
  // 2026-11-30 企画者「剛力クラッシュ・ど根性・グリットプレス・岩鉄ボディは その場で 発動して 良い。移動 しなくて いい」→ rooted = 技の 間は 動かない
  岩鉄ボディ: { guard: { time: 8, cut: 0.65 }, rooted: true },
  ど根性: { healK: 0.35, cd: 25, rooted: true },
  // RIOT(剣士)【案】: 炎の 重い 一撃
  炎の大振り: { move: 'arc', windup: 0.22 },
  噛みつきダイブ: { move: 'dashcut', windup: 0.2 },
  炎環走り: { move: 'firefield', windup: 0.25 },
  牙王クラッシュ: { move: 'tackle', windup: 0.25 },
  ライオファング: { move: 'upper', windup: 0.25 },
  爆炎ブレス: { move: 'fireball', windup: 0.3 },
  爆走牙: { move: 'through', windup: 0.2 },
  王者の爪: { move: 'kingclaw', windup: 0.35 },
  'サモン・ぷにキング': { move: 'summon', minion: 'king', windup: 0.6, cd: 40 },
  // お守りの スキル(2026-12-02 企画者)【仮】: 黒鉄 = ほんの 少し 守り・王者 = いやしのしずくと 同じ・紅蓮 = 当たった 所が 燃える 火の玉・黒影 = 10秒 攻撃と 速さ
  黒鉄の守り: { guard: { time: 10, cut: 0.15 }, cd: 20 },
  王者のいやし: { move: 'healorb', healK: 0.15, shots: 3, windup: 0.2 },
  紅蓮の火球: { move: 'fireball', windup: 0.2, ignite: true, cd: 8 },
  黒影の気: { aspd: 0.75, time: 10, cd: 25 },
  ぷにぷに再生: { move: 'healorb', healK: 0.35, shots: 4, windup: 0.3, cd: 20 },
  万象ねむりぷに玉: { move: 'sleeporb', windup: 0.4 },
  鷹の目: { hawk: true },
  千本矢: { move: 'volley', shots: 9, windup: 0.35 },
  蛇行黒閃: { move: 'snake', windup: 0.35 },
  // 僧侶(MOFU)【案】
  ホーリーライト: { move: 'holy', windup: 0.12 },
  わたげだま: { move: 'orb', windup: 0.15 },
  ブレッシング: { bless: true },
  マグヌス: { move: 'magnus', windup: 0.4 },
  いやしのしずく: { move: 'healorb', healK: 0.15, shots: 3, windup: 0.2 },
  サンクチュアリ: { move: 'sanctuary', windup: 0.35 },
  ねむりの綿雨: { move: 'sleepcloud', windup: 0.25 },
  花嵐のゆりかご: { move: 'cradle', windup: 0.3 },
  リザレクション: { move: 'revive', windup: 0.6, cd: 90 },
  // 2026-11-30 企画者「生命樹の抱擁は いやしと 一緒で 強化版」「いやしは 回復 少し」
  生命樹の抱擁: { move: 'healorb', healK: 0.6, shots: 5, windup: 0.45 },
  千花天幕: { move: 'flowerfield', windup: 0.4 },
  // 魔法使い(KLAK)【案】
  カチンショット: { move: 'orb', windup: 0.15 },
  マジックミサイル: { move: 'missile', shots: 3, windup: 0.15 },
  ファイアフィールド: { move: 'firefield', windup: 0.3 },
  メテオ: { move: 'meteor', windup: 0.35 },
  照準ライン: { move: 'triple', windup: 0.15 },
  十字ワイヤー: { move: 'wire', windup: 0.3 },
  マナバースト: { move: 'burst', windup: 0.15, charge: true },
  時限ボム: { move: 'bomb', windup: 0.15 },
  魔力解放: { mana: true },
  終端狙撃陣: { move: 'lockon', windup: 0.5 },
};

/** ロールの 初めの 武器(2026-11-28 企画者「ロールに よって 武器だけは 初期の 装備」)。3D は 武器の ファイル(まだ ない 武器は なし) */
export const START_WEAPON: Record<Role, string> = {
  剣士: 'ストリートソード',
  拳闘士: 'レザーグローブ',
  弓矢: 'ショートボウ',
  魔法使い: 'ウッドスタッフ',
  僧侶: 'ウッドスタッフ',
  ネクロマンサー: 'ウッドスタッフ',
};
/**
 * ロールの 武器(弱い 順)。2026-11-28 企画者「ステージ10 までは 下位の 武器しか 落ちない。剣士で いうと ストリートソードと 鉄骨ブレードの 2種類」
 * → 1〜10階で 落ちるのは はじめの 2つ・11階から 5つ ぜんぶ【仮】
 */
const STAFFS = ['ウッドスタッフ', 'ランタンロッド', 'クリスタルロッド', '時計塔の杖', 'ほうき星の杖'];
export const WEAPON_LIST: Record<Role, string[]> = {
  剣士: ['ストリートソード', '鉄骨ブレード', 'ネオンレイピア', 'ムーンエッジ', '雷刃'],
  // 2026-11-28 企画者「一緒の 感じ やめよう」→ 武器ごとに 雰囲気を 変えた 名前で 決定(「良いね」)
  拳闘士: ['レザーグローブ', 'スパイクナックル', 'ボクサーラップ', 'ブルドッグガントレット', 'キングフィスト'],
  弓矢: ['ショートボウ', 'ハンターボウ', 'ツインアロー', 'ファルコンボウ', '流星弓'],
  魔法使い: STAFFS,
  僧侶: STAFFS,
  ネクロマンサー: STAFFS,
};
/**
 * ガチャ だけで 出る 特別な 武器(2026-11-28 企画者「炎と 闇の 武器・各ロールに 作る・ガチャで しか 出ない・確率は 低い・ランクも ある・強くて カッコいい」)。
 * 名前は【仮】。弓矢・杖は まだ【未確定】(ロールが 動く ように なってから)。敵や 置き物からは 落ちない
 */
export const GACHA_WEAPONS: Record<Role, string[]> = {
  剣士: ['紅蓮剣', '黒影刃'],
  拳闘士: ['爆炎ナックル', '冥王の拳'],
  弓矢: ['火竜弓', '冥府の弓'],
  魔法使い: ['業火の杖', '深淵の杖'],
  僧侶: ['業火の杖', '深淵の杖'],
  ネクロマンサー: ['業火の杖', '深淵の杖'],
};
/** ガチャで 特別な 武器が 出る 確率【仮】(ガチャの 画面は まだ ない) */
export const GACHA_WEAPON_RATE = 0.01;
/** グローブ(拳闘士の 武器)か */
/** 全部の 武器を 持てる キャラ(2026-11-30 企画者「クラウニーは 全ての 武器が 持てる」) */
export const ANY_WEAPON = new Set(['crownie']);
/** 全部の 武器(ロールの 武器を ならべた もの。杖は 1回 だけ) */
export const ALL_WEAPONS: string[] = [...new Set([...WEAPON_LIST.剣士, ...WEAPON_LIST.拳闘士, ...WEAPON_LIST.弓矢, ...STAFFS])];
/** ガチャの 武器 ぜんぶ */
export const ALL_GACHA: string[] = [...new Set(Object.values(GACHA_WEAPONS).flat())];
/** 武器の 種類 → 通常攻撃の ロール(剣 = 剣士・グローブ = 拳闘士・弓 = 弓矢・杖 = 魔法使い) */
export const weaponRole = (name: string): Role => (isGlove(name) ? '拳闘士' : isBow(name) ? '弓矢' : isStaff(name) ? '魔法使い' : '剣士');
export const isGlove = (name: string): boolean => WEAPON_LIST.拳闘士.includes(name) || GACHA_WEAPONS.拳闘士.includes(name);
/** 弓(弓矢の 武器)か */
export const isBow = (name: string): boolean => WEAPON_LIST.弓矢.includes(name) || GACHA_WEAPONS.弓矢.includes(name);
/** 杖(魔法使い・僧侶・ネクロマンサーの 武器)か */
export const isStaff = (name: string): boolean => WEAPON_LIST.魔法使い.includes(name) || GACHA_WEAPONS.魔法使い.includes(name);
/** ガチャの 武器か */
export const isGachaWeapon = (name: string): boolean => Object.values(GACHA_WEAPONS).some((l) => l.includes(name));
/** 下位の 武器の 数・下位 だけが 落ちる 階 */
// 2026-12-02 企画者「1〜10階で 落とす 装備は 武器・防具・お守り 全部 下位 1種類」2 → 1
// 2026-12-02 企画者「11〜20階は 下位 1種類の C〜A と 下位 2種目の D〜B」→ midFloor
export const WEAPON_LOW = { count: 1, untilFloor: 10, midFloor: 20, w3Floor: 30, w4Floor: 40, w5Floor: 50 };
export const WEAPON_MODEL: Record<string, string> = { ストリートソード: 'assets/rpg/gear/w_sword1.glb', 鉄骨ブレード: 'assets/rpg/gear/w_sword2.glb', ネオンレイピア: 'assets/rpg/gear/w_sword3.glb', ムーンエッジ: 'assets/rpg/gear/w_sword4.glb', 雷刃: 'assets/rpg/gear/w_sword5.glb', 紅蓮剣: 'assets/rpg/gear/w_sword6.glb', 黒影刃: 'assets/rpg/gear/w_sword7.glb', ショートボウ: 'assets/rpg/gear/w_bow1.glb', ハンターボウ: 'assets/rpg/gear/w_bow2.glb', ツインアロー: 'assets/rpg/gear/w_bow3.glb', ファルコンボウ: 'assets/rpg/gear/w_bow4.glb', 流星弓: 'assets/rpg/gear/w_bow5.glb', 火竜弓: 'assets/rpg/gear/w_bow6.glb', 冥府の弓: 'assets/rpg/gear/w_bow7.glb', ウッドスタッフ: 'assets/rpg/gear/w_staff1.glb', ランタンロッド: 'assets/rpg/gear/w_staff2.glb', クリスタルロッド: 'assets/rpg/gear/w_staff3.glb', 時計塔の杖: 'assets/rpg/gear/w_staff4.glb', ほうき星の杖: 'assets/rpg/gear/w_staff5.glb', 業火の杖: 'assets/rpg/gear/w_staff6.glb', 深淵の杖: 'assets/rpg/gear/w_staff7.glb' };
/**
 * 頭の 装備(2026-12-01 企画者「頭と 体は 7種類ずつ。顔まで 覆う。1番 下の 頭は 強盗マスク」→ 2026-12-01「目出し帽」)。名前は【仮】・3D が ある 物だけ 頭に かぶる
 * HEAD_LIST = 弱い 順(さいごの 2つは ガチャ だけ)
 */
/** 首まで すっぽり おおう 頭(中に 黒い 裏地を 入れる。2026-12-05 企画者「穴から 中が 見えちゃうの よくない」「他の 装備も 頭が 黒く 変」→ 目出し帽 だけ) */
export const HEAD_LINING = new Set(['目出し帽']);
export const HEAD_LIST = ['目出し帽', '鎖のずきん', '騎士のかぶと', '黒鉄のかぶと', '王者のかぶと', '紅蓮のかぶと', '黒影のかぶと'];
export const HEAD_MODEL: Record<string, string> = { 目出し帽: 'assets/rpg/gear/h1_mask.glb', 鎖のずきん: 'assets/rpg/gear/h2_chain.glb', 騎士のかぶと: 'assets/rpg/gear/h3_knight.glb', 王者のかぶと: 'assets/rpg/gear/h5_king.glb', 黒鉄のかぶと: 'assets/rpg/gear/h4_kurogane.glb', 黒影のかぶと: 'assets/rpg/gear/h7_kokuei.glb', 紅蓮のかぶと: 'assets/rpg/gear/h6_guren.glb' };
/** 背中が あいて いる 体の 装備(胸の 板を 背中へ うつして ふさぐ)。2026-12-02 企画者「騎士の 鎧 背中 出ちゃってる から 補正して」 */
// 2026-12-02 企画者「黒影の鎧 背景みたいな もやもや いらない。エフェクトで 黒い もや 出して」→ 3D の もやは けずり、体の まわりに 黒い もやの 光を 出す
export const BODY_MIST: Record<string, number> = { 黒影の鎧: 0x06050a };
export const BODY_BACKFILL: Record<string, boolean> = { 騎士の鎧: true, 黒鉄の鎧: true };
/** かぶとを 下げる 量(頭の 高さの 何倍)。後ろが 短くて 首が 見える かぶと 用【仮】 */
export const HEAD_DROP: Record<string, number> = { 黒鉄のかぶと: 0.2, 紅蓮のかぶと: 0.2 };
/** 体の 装備(首から 下・足と 靴まで。2026-12-01 企画者「1番 下は パーカーセットアップ」→ 2026-12-02「セットアップ」)。名前は【仮】 */
/** 2026-12-02 お守り(絵 だけ・体には 出さない)。名前は【仮】。弱い 順・さいごの 2つは ガチャ だけ */
/** お守りで 使える スキル(つけて いる 間だけ 技セットに 出る・2026-12-02 企画者) */
export const CHARM_SKILL: Record<string, string> = { 黒鉄のメダル: '黒鉄の守り', 王者の首飾り: '王者のいやし', 紅蓮の宝珠: '紅蓮の火球', 黒影の数珠: '黒影の気' };
export const isCharmSkill = (name: string): boolean => Object.values(CHARM_SKILL).includes(name);
export const CHARM_LIST = ['路地のお守り', '鎖のチャーム', '騎士の紋章', '黒鉄のメダル', '王者の首飾り', '紅蓮の宝珠', '黒影の数珠'];
export const BODY_LIST = ['セットアップ', '鎖かたびら', '騎士の鎧', '黒鉄の鎧', '王者の鎧', '紅蓮の鎧', '黒影の鎧']; // 2026-12-02 企画者「黒影の鎧」(冥王の鎧 から)
export const BODY_MODEL: Record<string, string> = { セットアップ: 'assets/rpg/gear/b1_setup.glb', 黒影の鎧: 'assets/rpg/gear/b7_kokuei.glb', 鎖かたびら: 'assets/rpg/gear/b2_chain.glb', 騎士の鎧: 'assets/rpg/gear/b3_knight.glb', 黒鉄の鎧: 'assets/rpg/gear/b4_kurogane.glb', 王者の鎧: 'assets/rpg/gear/b5_king.glb', 紅蓮の鎧: 'assets/rpg/gear/b6_guren.glb' };
/** グローブの 3D(右手 1つ。左手は 左右 反対に して 付ける。2026-12-01 企画者の Tripo) */
export const GLOVE_MODEL: Record<string, string> = { レザーグローブ: 'assets/rpg/gear/w_glove1.glb', スパイクナックル: 'assets/rpg/gear/w_glove2.glb', ボクサーラップ: 'assets/rpg/gear/w_glove3.glb', ブルドッグガントレット: 'assets/rpg/gear/w_glove4.glb', キングフィスト: 'assets/rpg/gear/w_glove5.glb', 爆炎ナックル: 'assets/rpg/gear/w_glove6.glb', 冥王の拳: 'assets/rpg/gear/w_glove7.glb' };
/** 3D の 武器の 手に 持つ 長さの 倍(ふつう 1)。鉄骨ブレードは 大きな 剣 */
export const WEAPON_MODEL_LEN: Record<string, number> = { 鉄骨ブレード: 1.25, ハンターボウ: 1.15 };
/** 装備の 絵(企画者の 絵。名前 → 絵) */
export const GEAR_ICON: Record<string, string> = { ストリートソード: 'assets/rpg/gear/w_sword1.webp', 鉄骨ブレード: 'assets/rpg/gear/w_sword2.webp', ネオンレイピア: 'assets/rpg/gear/w_sword3.webp', ムーンエッジ: 'assets/rpg/gear/w_sword4.webp', 雷刃: 'assets/rpg/gear/w_sword5.webp', 紅蓮剣: 'assets/rpg/gear/w_sword6.webp', 黒影刃: 'assets/rpg/gear/w_sword7.webp', ショートボウ: 'assets/rpg/gear/w_bow1.webp', ハンターボウ: 'assets/rpg/gear/w_bow2.webp', ツインアロー: 'assets/rpg/gear/w_bow3.webp', ファルコンボウ: 'assets/rpg/gear/w_bow4.webp', 流星弓: 'assets/rpg/gear/w_bow5.webp', 火竜弓: 'assets/rpg/gear/w_bow6.webp', 冥府の弓: 'assets/rpg/gear/w_bow7.webp', ウッドスタッフ: 'assets/rpg/gear/w_staff1.webp', ランタンロッド: 'assets/rpg/gear/w_staff2.webp', クリスタルロッド: 'assets/rpg/gear/w_staff3.webp', 時計塔の杖: 'assets/rpg/gear/w_staff4.webp', ほうき星の杖: 'assets/rpg/gear/w_staff5.webp', 業火の杖: 'assets/rpg/gear/w_staff6.webp', 深淵の杖: 'assets/rpg/gear/w_staff7.webp', レザーグローブ: 'assets/rpg/gear/w_glove1.webp', スパイクナックル: 'assets/rpg/gear/w_glove2.webp', ボクサーラップ: 'assets/rpg/gear/w_glove3.webp', ブルドッグガントレット: 'assets/rpg/gear/w_glove4.webp', キングフィスト: 'assets/rpg/gear/w_glove5.webp', 爆炎ナックル: 'assets/rpg/gear/w_glove6.webp', 冥王の拳: 'assets/rpg/gear/w_glove7.webp', 目出し帽: 'assets/rpg/gear/h1_mask.webp', 鎖のずきん: 'assets/rpg/gear/h2_chain.webp', 騎士のかぶと: 'assets/rpg/gear/h3_knight.webp', 王者のかぶと: 'assets/rpg/gear/h5_king.webp', 黒鉄のかぶと: 'assets/rpg/gear/h4_kurogane.webp', 黒影のかぶと: 'assets/rpg/gear/h7_kokuei.webp', 紅蓮のかぶと: 'assets/rpg/gear/h6_guren.webp', 黒影の鎧: 'assets/rpg/gear/b7_kokuei.webp', 鎖かたびら: 'assets/rpg/gear/b2_chain.webp', 騎士の鎧: 'assets/rpg/gear/b3_knight.webp', 路地のお守り: 'assets/rpg/gear/c1_alley.webp', 鎖のチャーム: 'assets/rpg/gear/c2_chain.webp', 騎士の紋章: 'assets/rpg/gear/c3_knight.webp', 黒鉄のメダル: 'assets/rpg/gear/c4_kurogane.webp', 王者の首飾り: 'assets/rpg/gear/c5_king.webp', 紅蓮の宝珠: 'assets/rpg/gear/c6_guren.webp', 黒影の数珠: 'assets/rpg/gear/c7_kokuei.webp', 黒鉄の鎧: 'assets/rpg/gear/b4_kurogane.webp', 王者の鎧: 'assets/rpg/gear/b5_king.webp', 紅蓮の鎧: 'assets/rpg/gear/b6_guren.webp', セットアップ: 'assets/rpg/gear/b1_setup.webp' };
/** 武器ごとの 通常攻撃の 範囲の ちがい(ロールの ふつうに 足す)【仮】。ストリートソード・レザーグローブ = ふつう */
export const WEAPON_REACH: Record<string, { range: number; arc: number }> = {
  ストリートソード: { range: 0, arc: 0 },
  鉄骨ブレード: { range: 0.4, arc: 0.15 },
  ネオンレイピア: { range: 0.6, arc: -0.25 },
  ムーンエッジ: { range: 0, arc: 0.5 },
  雷刃: { range: 0.1, arc: 0.05 },
  レザーグローブ: { range: 0, arc: 0 },
  // 拳闘士(ボクサー = 連打が 速い は【未実装】)
  スパイクナックル: { range: 0, arc: 0.05 },
  ボクサーラップ: { range: -0.1, arc: 0 },
  ブルドッグガントレット: { range: 0.1, arc: 0.45 },
  キングフィスト: { range: 0.35, arc: 0.1 },
  紅蓮剣: { range: 0.4, arc: 0.2 },
  黒影刃: { range: 0.45, arc: 0.1 },
  爆炎ナックル: { range: 0.3, arc: 0.2 },
  冥王の拳: { range: 0.35, arc: 0.15 },
  // 杖(クリスタル = ためが 速い・弓の 特徴は ロールが 動くように なってから【未実装】)
  // 弓(2026-11-29 企画者「ショートボウは 射程 今より 短く・ハンターボウで 今の 射程 ぐらい」)
  ショートボウ: { range: -2, arc: 0 },
  ハンターボウ: { range: 0, arc: 0 },
  ツインアロー: { range: -1, arc: 0 },
  ウッドスタッフ: { range: 0, arc: 0 },
  ランタンロッド: { range: 1.5, arc: 0 },
  ファルコンボウ: { range: 0.5, arc: 0 },
  流星弓: { range: 1, arc: 0 },
  火竜弓: { range: 1, arc: 0 },
  業火の杖: { range: 1, arc: 0 },
  深淵の杖: { range: 1, arc: 0 },
  冥府の弓: { range: 1, arc: 0 },
  クリスタルロッド: { range: 0, arc: 0 },
  時計塔の杖: { range: 0, arc: 0.45 },
  ほうき星の杖: { range: 0.15, arc: 0.1 },
};
/** 武器ごとの 攻撃の 上がり方の 倍(ふつう = 1)【仮】。スパイクナックル = 一発が 重い */
export const WEAPON_POWER: Record<string, number> = { 業火の杖: 1.7, 深淵の杖: 1.6, 火竜弓: 1.7, 冥府の弓: 1.6, 流星弓: 1.2, スパイクナックル: 1.5, キングフィスト: 1.3, ほうき星の杖: 1.4, 鉄骨ブレード: 1.1, 紅蓮剣: 1.7, 黒影刃: 1.6, 爆炎ナックル: 1.7, 冥王の拳: 1.6 };
/**
 * 武器ごとの 通常攻撃の 打ち方(2026-11-28 企画者 OK)。ランクでは 変わらない【仮】
 * cool = 次を 打てる までの 倍・hits = 何段 まで 続くか(ふつう 3)・knock = 敵を 押す 強さ・last = さいごの 一撃・color = 光の 色
 */
export interface WeaponStyle {
  thrust?: boolean;
  /** 弓: 矢を 左右 ななめに 2本(まっすぐは 飛ばない) */
  twin?: boolean;
  /** 弓: 矢の 速さの 倍・いつも つらぬく */
  arrowSpeed?: number;
  pierceAll?: boolean;
  /** 杖: はじける 広さの 倍・ためる 速さの 倍(大きい ほど 速い) */
  splashMul?: number;
  chargeMul?: number;
  /** 杖の 玉の 飛び方(2026-11-29 企画者「種類ごとに 飛び方も 変える」): home 少し 追いかける・split はじけると 3つに 割れる・echo 少し あとに もう一度 はじける・pierce 敵を つらぬく */
  orb?: 'home' | 'split' | 'echo' | 'pierce';
  cool?: number;
  hits?: number;
  knock?: number;
  last?: 'slam' | 'pierce' | 'spin' | 'bolt' | 'bleed' | 'upper' | 'quake' | 'wave' | 'flamewave' | 'shadow' | 'eruption' | 'abyss';
  /** 1発ごとの おまけ: burn = やけど・blast = 小さな 爆発・curse = 守りが 下がる(2026-11-30 企画者「ガチャ 武器も HP 吸収は やめよう」→ 吸収は なくした) */
  every?: 'burn' | 'blast' | 'curse';
  /** 弓の 3発め: firearrow = 炎の 大きな 矢(先で 爆発)・shadowarrow = 追いかける 闇の 矢 3本 */
  bowLast?: 'firearrow' | 'shadowarrow' | 'comet';
  /** 杖の 3発め: fireorb = 炎の 大きな 玉(大爆発)・voidorb = 闇の 玉(まわりを 引きこむ) */
  staffLast?: 'fireorb' | 'voidorb';
  color: number;
}
export const WEAPON_STYLE: Record<string, WeaponStyle> = {
  ストリートソード: { color: 0xfff0d8 },
  鉄骨ブレード: { cool: 1.25, knock: 3, last: 'slam', color: 0xff9a3a },
  // 2026-11-28 企画者「1発め 2発めも 切れなくて 良い。真っ直ぐ だけ」→ ぜんぶ 突き(細く 長く まっすぐ)
  ネオンレイピア: { thrust: true, cool: 0.8, last: 'pierce', color: 0xff4ae8 }, // 色は 企画者の 絵(ネオンの ピンク・2026-11-28)
  ムーンエッジ: { last: 'spin', color: 0xc8d8ff },
  雷刃: { last: 'bolt', color: 0xffe24a },
  レザーグローブ: { color: 0xfff0d8 },
  スパイクナックル: { cool: 1.15, last: 'bleed', color: 0xff4a4a },
  ボクサーラップ: { cool: 0.7, hits: 4, last: 'upper', color: 0xa8ff5a },
  ブルドッグガントレット: { knock: 6, last: 'quake', color: 0xb8b8c8 },
  キングフィスト: { last: 'wave', color: 0xffd23a },
  // 2026-11-29 企画者「ツインボウは 通常攻撃が 二手に 斜めに 出そう。真っ直ぐは 当たらない」
  ツインアロー: { twin: true, color: 0xfff2d0 },
  // 弓・杖の 強み(2026-11-29 企画者「次は 武器の 強み 作って いこう」)【仮】
  ファルコンボウ: { arrowSpeed: 1.7, cool: 0.8, color: 0x8ad8ff },
  流星弓: { pierceAll: true, bowLast: 'comet', color: 0xffe08a },
  ランタンロッド: { orb: 'home', color: 0xffb060 },
  クリスタルロッド: { orb: 'split', chargeMul: 1.8, color: 0x9ae8ff },
  時計塔の杖: { orb: 'echo', splashMul: 1.3, cool: 1.15, color: 0xd8c08a },
  ほうき星の杖: { orb: 'pierce', splashMul: 1.2, color: 0xffe24a },
  // ガチャの 弓(炎・闇)【仮】(2026-11-29 企画者「ガチャ 専用の 炎と 闇の 弓も 作ろう」)
  火竜弓: { every: 'burn', bowLast: 'firearrow', color: 0xff5a1a },
  冥府の弓: { every: 'curse', bowLast: 'shadowarrow', color: 0xa05aff },
  // ガチャの 杖(炎・闇)【仮】(2026-11-29 企画者 OK。魔法使い・僧侶・ネクロマンサー 共通)
  業火の杖: { every: 'burn', staffLast: 'fireorb', splashMul: 1.2, color: 0xff5a1a },
  深淵の杖: { every: 'curse', staffLast: 'voidorb', color: 0x9a4aff },
  // ガチャの 武器(炎・闇)【仮】
  紅蓮剣: { every: 'burn', last: 'flamewave', color: 0xff5a1a },
  黒影刃: { every: 'curse', cool: 0.9, last: 'shadow', color: 0xa05aff },
  爆炎ナックル: { every: 'blast', last: 'eruption', color: 0xff6a1a },
  冥王の拳: { every: 'curse', knock: 2, last: 'abyss', color: 0x9a4aff },
};
/** ためる 技か(押して いる 間 ためる) */
export const isChargeTech = (name: string): boolean => !!RPG_SPECIAL[name]?.charge;

/**
 * 技が 魔法か(2026-12-02 企画者「打撃と 魔法の スキルは 分けて ある？」→ 職で 分ける 案に「そうしよう」)。
 * 魔法 = 魔法使い・僧侶・ネクロマンサーの 技。剣士・拳闘士・弓矢の 技は 属性が あっても 打撃。
 * いろいろな 職の 技を 覚える キャラ(CROWNIE)は その 技が もともと どの 職の 技かで きめる
 */
const MAGIC_ROLES = new Set<Role>(['魔法使い', '僧侶', 'ネクロマンサー']);
let techRoleMap: Map<string, Role> | null = null;
export function techIsMagic(name: string): boolean {
  if (name === '紅蓮の火球') return true;
  if (!techRoleMap) {
    techRoleMap = new Map();
    // CROWNIE は さいご(ほかの キャラが 先に もって いる 技は その キャラの 職)
    const order = Object.keys(RPG_LEARN).sort((a, b) => (a === 'crownie' ? 1 : 0) - (b === 'crownie' ? 1 : 0));
    for (const sp of order) for (const [n] of RPG_LEARN[sp]) if (!techRoleMap.has(n)) techRoleMap.set(n, ROLE_OF[sp]);
  }
  const r = techRoleMap.get(name);
  return !!r && MAGIC_ROLES.has(r);
}
