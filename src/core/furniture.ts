/**
 * 家具とアイテムの一覧表。Phaserに依存しない。
 * 企画者決定(2026-10-21):
 * - 家具は STREET・POP・CYBER の3シリーズ × 種類(ベッド・ソファ・テーブル・カーペット・照明・おもちゃ。2026-10-22 テレビ・植物を追加)
 * - シリーズと部屋は関係ない(どの部屋にも、どのシリーズの家具も置ける)。だから部屋の情報は持たせない
 * - 同じ家具を2つ以上買える。家具どうしは重ねて置けない。MONZの通り道はふさげない
 * - 照明は床に置くスタンド。照明ではMONZは何もしない
 * - 買った家具・引越し券は「アイテムボックス」に入る(タブは「家具」「その他」)
 * 家具を増やすときは、FURNITURE_KINDS / FURNITURE_SERIES に足すか、FURNITURE に1行足す。
 */

/**
 * vip: VIPの家具。企画者決定(2026-10-22): VIPルームを開放すると(はじめてVIPルームに引っ越すと。確定)ショップで買えるようになる。
 * それまではショップに出さない(VIPルームの存在を知らせないため)
 */
export const FURNITURE_SERIES = ['street', 'pop', 'cyber', 'vip'] as const;
export type FurnitureSeries = (typeof FURNITURE_SERIES)[number];
export const SERIES_LABELS: Record<FurnitureSeries, string> = { street: 'STREET', pop: 'POP', cyber: 'CYBER', vip: 'VIP' };
/** 【仮】VIPの家具の値段の倍率 */
const VIP_PRICE = 2;

export const FURNITURE_KINDS = ['bed', 'sofa', 'table', 'carpet', 'tv', 'light', 'plant', 'toy'] as const;
export type FurnitureKind = (typeof FURNITURE_KINDS)[number];

interface KindRule {
  name: string;
  /** 【仮】値段(コイン)。企画者の仮の値段(2026-10-21) */
  price: number;
  /**
   * 【仮】部屋に置いたときの大きさ: 手前(MONZがいちばん大きく見える所)での横幅(画面のpx)。奥に置くほど小さく見える
   */
  width: number;
  /**
   * 【仮】床の上で占める奥行き(横幅に対する割合)。重なりの判定とMONZがよける範囲に使う。
   * 企画者の指示(2026-10-22): 家具どうしを近くに置けるように、前より浅くした(絵の下の方だけが床にのっている見え方)
   */
  depth: number;
  /** MONZがその上を歩けるか(カーペットは歩ける。ほかの家具とは重ねられない) */
  walkable: boolean;
}

export const KIND_RULES: Record<FurnitureKind, KindRule> = {
  bed: { name: 'ベッド', price: 500, width: 460, depth: 0.2, walkable: false },
  sofa: { name: 'ソファ', price: 400, width: 440, depth: 0.2, walkable: false },
  table: { name: 'テーブル', price: 250, width: 300, depth: 0.26, walkable: false },
  carpet: { name: 'カーペット', price: 200, width: 420, depth: 0.35, walkable: true },
  // テレビ・植物: 企画者の追加(2026-10-22)。値段は【仮】。今は置くだけ(MONZは何もしない)
  tv: { name: 'テレビ', price: 400, width: 340, depth: 0.16, walkable: false },
  light: { name: '照明', price: 300, width: 150, depth: 0.35, walkable: false },
  plant: { name: '植物', price: 150, width: 200, depth: 0.22, walkable: false },
  toy: { name: 'おもちゃ', price: 150, width: 180, depth: 0.18, walkable: false },
};

export interface FurnitureDef {
  id: string;
  series: FurnitureSeries;
  kind: FurnitureKind;
  /** 画面に出す名前(例: STREET ベッド) */
  name: string;
  price: number;
  /** 絵(public/ からの場所)。横向きの絵があるときは side も */
  file: string;
  side?: string;
  /** ショップには出さない(ふくびきで当たる家具。アイテムボックスには出る) */
  prize?: boolean;
}

/** ゆうきロボ(2026-11-17 企画者) */
export const YUKIROBO = 'cyber_yukirobo';
/** ゆうきロボを 部屋に 置いた 時の かくし 効果: ごはん・なでる 1回ごとに 足す 経験値 */
export const YUKIROBO_EXP = 10;
/** 黄金のスロット台(2026-12-08 企画者): ROYAL JACKPOT の ショップの 3個目。サイバーの 家具。かくし 効果は【未確定】(あとで 決める) */
export const GOLD_SLOT = 'cyber_goldslot';
/** ダイヤモンドキャット(2026-11-19 企画者): MONZ CARD の ロイヤルストレートフラッシュの 景品。ストリートの 家具 */
export const DIAMOND_CAT = 'street_diamondcat';
/** 部屋に 置いて おくと 毎日 0時に 入る 経験値 */
export const DIAMOND_CAT_EXP = 1000;

export const furnitureId = (series: FurnitureSeries, kind: FurnitureKind) => `${series}_${kind}`;

/**
 * 買うと、中の どれか1つが当たる家具(ショップでは中身を見せない)。
 * 企画者決定(2026-10-22): VIPのおもちゃは「金マッチョ」。中身は謎にして、買うと2つの像のどちらかが当たる。確率は半々
 */
export const MYSTERY_ITEMS: Record<string, readonly string[]> = { vip_toy: ['vip_toy_a', 'vip_toy_b'] };
/**
 * 種類の大きさ(KIND_RULES の width)にかける倍率。絵の形がほかと大きくちがう家具だけ【仮】。
 * 金マッチョの2つは、高さがそろうようにする(細長い像は横はばをせまく)
 */
// ゆうきロボ: 2026-11-17 企画者「少し 小さめで」→ 1.15 から 0.85 に
export const ITEM_WIDTH_SCALE: Record<string, number> = { vip_toy_a: (1140 / 640) / (1331 / 471), cyber_yukirobo: 0.85, street_diamondcat: 0.85 };
export const itemWidthScale = (id: string): number => ITEM_WIDTH_SCALE[id] ?? 1;
/** 家具の名前を、シリーズ＋種類の名前から変えるもの */
const SPECIAL_NAMES: Record<string, string> = { vip_toy: '金マッチョ' };
/** 値段を 決めて ある 家具(2026-11-21 企画者「金マッチョ 300 コイン だから 10,000 に」) */
const SPECIAL_PRICES: Record<string, number> = { vip_toy: 10000 };

const BASE_FURNITURE: FurnitureDef[] = FURNITURE_SERIES.flatMap((series) =>
  FURNITURE_KINDS.map((kind) => {
    const id = furnitureId(series, kind);
    return {
      id,
      series,
      kind,
      name: SPECIAL_NAMES[id] ?? `${SERIES_LABELS[series]} ${KIND_RULES[kind].name}`,
      price: SPECIAL_PRICES[id] ?? KIND_RULES[kind].price * (series === 'vip' ? VIP_PRICE : 1),
      file: `assets/furniture/${series}_${kind}.webp`,
    };
  }),
);

export const FURNITURE: FurnitureDef[] = [
  ...BASE_FURNITURE,
  // 当たりの家具(名前・種類・値段は、ふくびきの家具と同じ)
  ...Object.entries(MYSTERY_ITEMS).flatMap(([box, prizes]) => {
    const b = BASE_FURNITURE.find((f) => f.id === box)!;
    return prizes.map((id) => ({ ...b, id, file: `assets/furniture/${id}.webp`, prize: true }));
  }),
  // 2026-11-17 企画者「ゆうきロボ」: ROYAL JACKPOT の ショップで 5,000,000 ロイヤルコインと 交換 → サイバーの 家具。ショップ(MONZ コイン)には 出さない
  // 部屋に 置くと、ごはん・なでる 1回ごとに 経験値 +10(かくし 効果。YUKIROBO_EXP)
  { id: YUKIROBO, series: 'cyber', kind: 'toy', name: 'ゆうきロボ', price: 0, file: `assets/furniture/${YUKIROBO}.webp`, prize: true },
  // 2026-11-19 企画者「ダイヤモンドキャット」: MONZ CARD の ロイヤルストレートフラッシュで もらえる → アイテム(家具)に 入る。ストリートの 家具。
  // 部屋に 置いて おくと 毎日 0時に 経験値 +1,000(DIAMOND_CAT_EXP)。絵は 企画者(同日。元は design/furniture/street_diamondcat.png)
  { id: DIAMOND_CAT, series: 'street', kind: 'toy', name: 'ダイヤモンドキャット', price: 0, file: `assets/furniture/${DIAMOND_CAT}.webp`, prize: true },
  // 2026-12-08 企画者「黄金のスロット」: ROYAL JACKPOT の ショップで 1,000,000 RC(何個でも)→ サイバーの 家具。部屋に 飾る。
  // 絵は 企画者(2026-12-08。元は design/furniture/cyber_goldslot_original.png)。かくし 効果は【未確定】
  { id: GOLD_SLOT, series: 'cyber', kind: 'toy', name: '黄金のスロット', price: 0, file: `assets/furniture/${GOLD_SLOT}.webp`, prize: true },
];

/** ふくびきの家具を買ったときに当たる家具を選ぶ(r: 0以上1未満の乱数)。ふくびきでなければ、そのまま */
export function drawPrize(id: string, r: number): string {
  const prizes = MYSTERY_ITEMS[id];
  return prizes ? prizes[Math.min(prizes.length - 1, Math.floor(r * prizes.length))] : id;
}

/**
 * 企画者の絵が届いている家具(design/furniture/ → make_furniture.py で切り抜き)。届いていない家具は【仮】の見た目。
 * 企画者決定(2026-10-21): 家具の絵は斜め横向き。反転で逆向きにも使う
 */
export const FURNITURE_ART_READY: readonly string[] = ['street_bed', 'street_sofa', 'street_table', 'street_carpet', 'street_tv', 'street_light', 'street_plant', 'street_toy', 'pop_bed', 'pop_sofa', 'pop_table', 'pop_tv', 'pop_carpet', 'pop_light', 'pop_plant', 'pop_toy', 'cyber_bed', 'cyber_sofa', 'cyber_table', 'cyber_tv', 'cyber_carpet', 'cyber_light', 'cyber_plant', 'cyber_toy', 'vip_bed', 'vip_sofa', 'vip_table', 'vip_tv', 'vip_carpet', 'vip_light', 'vip_plant', 'vip_toy_a', 'vip_toy_b', 'cyber_yukirobo', 'street_diamondcat', 'cyber_goldslot'];
export const furnitureKey = (id: string) => `furniture:${id}`;

/**
 * 縦向き(頭が奥・足が手前)の絵がある家具(design/furniture/<名前>_turn.png)。
 * 企画者の指示(2026-10-21): 左右の壁ぎわにも置きたい。ななめの絵はやめて、縦向きの絵をタイルの線に合わせてかたむけて使う
 */
/**
 * 縦向きの絵がある家具と、その絵の「縦 ÷ 横」(大きさと床の上で占める広さを決めるのに使う)。
 * 縦向きの絵は、反転(向き ボタン)で逆向きにもなる
 */
export const FURNITURE_TURN_ART: Record<string, number> = { street_bed: 773 / 640, street_sofa: 1379 / 640, street_table: 827 / 640, street_carpet: 769 / 640, street_tv: 1405 / 339, pop_bed: 806 / 640, pop_sofa: 1198 / 640, pop_table: 783 / 640, pop_carpet: 653 / 640, pop_tv: 1407 / 375, cyber_bed: 844 / 640, cyber_sofa: 1188 / 640, cyber_table: 701 / 640, cyber_tv: 1417 / 393, cyber_carpet: 648 / 640, vip_bed: 802 / 640, vip_sofa: 1150 / 640, vip_table: 861 / 640, vip_tv: 1405 / 410, vip_carpet: 651 / 640 };
/**
 * 縦向きの絵の上下の長さの倍率と、そのうち床にのっている割合(テレビは画面が上にのびているので、床の部分は下の方だけ)【仮】
 */
export const FURNITURE_TURN_LONG: Record<string, number> = { street_tv: 1.5, pop_tv: 1.5, cyber_tv: 1.5, vip_tv: 1.5 };
/** 床の線に合わせてかたむけない家具(上にのびた画面などが ななめに見えるため。企画者の指示 2026-10-22) */
export const NO_SHEAR_KINDS: readonly FurnitureKind[] = ['tv', 'light', 'plant'];
/** 種類にかかわらず、かたむけない家具(POPのおもちゃはぬいぐるみ、CYBERはロボットの犬、VIPは金の像なので、まっすぐ立てる) */
export const NO_SHEAR_ITEMS: readonly string[] = ['pop_toy', 'cyber_toy', 'vip_toy_a', 'vip_toy_b', 'cyber_yukirobo', 'street_diamondcat', 'cyber_goldslot'];
export const FURNITURE_TURN_FLOOR: Record<string, number> = { street_tv: 0.42, pop_tv: 0.42, cyber_tv: 0.42, vip_tv: 0.42 };
export const FURNITURE_TURN_ART_READY: readonly string[] = Object.keys(FURNITURE_TURN_ART);
/** 縦向きのとき、左右のはばだけを広げる倍率(企画者の指示 2026-10-22: ソファは若干広く)【仮】 */
export const FURNITURE_TURN_WIDE: Record<string, number> = { street_sofa: 1.15, pop_sofa: 1.15, cyber_sofa: 1.15, vip_sofa: 1.15 };
export const furnitureTurnKey = (id: string) => `furniture:${id}:turn`;
export const furnitureTurnFile = (id: string) => `assets/furniture/${id}_turn.webp`;

const BY_ID = new Map(FURNITURE.map((f) => [f.id, f]));
export const furniture = (id: string): FurnitureDef | undefined => BY_ID.get(id);
export const isFurniture = (id: string): boolean => BY_ID.has(id);

/** 家具以外のアイテム(アイテムボックスの「その他」) */
export interface OtherItemDef {
  id: string;
  name: string;
  price: number;
  /** ショップの説明。企画者決定: 引越し券は「好きな部屋へ1回引っ越せる」だけ(4つめの部屋のことは書かない) */
  text: string;
  /** MONZ コインの ショップには 出さない(ROYAL JACKPOT の ショップで 交換する 物。2026-11-17 スクラッチ) */
  hidden?: boolean;
}

export const MOVE_TICKET = 'move_ticket';
export const COLA_GUMMY = 'cola_gummy';
/** 幻のコーラグミで 上がる ステータス(ぜんぶ) */
export const COLA_GUMMY_UP = 2;

export const OTHER_ITEMS: OtherItemDef[] = [
  // 【仮】値段 10,000コイン
  { id: MOVE_TICKET, name: '引越し券', price: 10000, text: '好きな部屋へ1回引っ越せる' },
  // 2026-11-17 企画者「スクラッチ」: ROYAL JACKPOT の ショップで 1枚 100,000 RC。アイテムから 使って 削る(src/core/scratch.ts)
  { id: 'scratch_coin', name: 'コインスクラッチ', price: 0, text: '3つ けずって 2つ そろえば 当たり', hidden: true },
  { id: 'scratch_exp', name: 'EXPスクラッチ', price: 0, text: '3つ けずって 2つ そろえば 当たり', hidden: true },
  // 2026-12-08 企画者「幻のコーラグミ」: ROYAL JACKPOT で 1回だけ 交換できる。使うと ステータスが ぜんぶ 2 上がる(1回で なくなる)
  { id: COLA_GUMMY, name: '幻のコーラグミ', price: 0, text: 'ステータスが ぜんぶ 2 上がる', hidden: true },
];

/** 買えるもの(家具・その他)の値段。知らない番号なら undefined */
export function itemPrice(id: string): number | undefined {
  return furniture(id)?.price ?? OTHER_ITEMS.find((i) => i.id === id)?.price;
}
