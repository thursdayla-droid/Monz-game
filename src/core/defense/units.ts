/**
 * MONZ DEFENSE の モンスター(置く 側)の 数字(2026-12-09 企画者の 企画書「冒険とは 別に タワーディフェンス 専用の ステータス」)。
 * 役わりは 企画書の 表どおり。数字は ぜんぶ【仮】(遊びながら 決める)。
 * kind = 冒険の 敵の 種類(捕まえた モンスター)。
 */
export type DefAttack =
  /** 単体 */
  | 'single'
  /** 円形範囲(当たった 所の まわり) */
  | 'circle'
  /** 扇形(前の 敵たち) */
  | 'fan'
  /** 直線貫通 */
  | 'line'
  /** 全方向(範囲の 中の 全部) */
  | 'nova'
  /** 連鎖(となりの 敵へ とぶ) */
  | 'chain'
  /** 味方の 強化(自分は 攻撃しない) */
  | 'buff';

export interface DefUnit {
  /** 画面の 名前 */
  name: string;
  /** 置く ポイント */
  cost: number;
  /** 1回の 攻撃力 */
  atk: number;
  /** 攻撃の 間(秒) */
  every: number;
  /** 攻撃範囲(マス) */
  range: number;
  attack: DefAttack;
  /** 円形・連鎖の 広さ(マス)/ 連鎖の 回数 */
  area?: number;
  chain?: number;
  /** 毒(持続ダメージ): 1秒の ダメージ と 秒 */
  dot?: { dps: number; sec: number };
  /** 足を おそく: 速さに かける 数 と 秒 */
  slow?: { mul: number; sec: number };
  /** 止める(麻痺): 秒 と 当たる 確率(0〜1) */
  stun?: { sec: number; p: number };
  /** 防御を 無視する 割合(0〜1) */
  pierce?: number;
  /** 飛ぶ 敵に ×何倍 */
  antiAir?: number;
  /** 味方の 攻撃力を ×何倍(範囲の 中) */
  buff?: number;
  /** ひとこと(画面に 出す 特ちょう) */
  note: string;
}

/** 企画書の 表(17種類)。白い鳥 = DUCKY と 読んだ【仮】 */
export const DEF_UNITS: Readonly<Record<string, DefUnit>> = {
  slime: { name: '紫スライム', cost: 40, atk: 12, every: 0.9, range: 1.6, attack: 'single', note: '安い 近距離' },
  ratz: { name: 'ネズミ', cost: 60, atk: 5, every: 0.35, range: 2.0, attack: 'single', note: '速い 単体' },
  pige: { name: 'ハト', cost: 70, atk: 12, every: 1.1, range: 3.4, attack: 'single', antiAir: 2, note: '遠距離・飛ぶ 敵に 強い' },
  batz: { name: 'コウモリ', cost: 80, atk: 8, every: 1.3, range: 2.2, attack: 'circle', area: 1.2, note: '超音波で 範囲' },
  ghost: { name: '幽霊', cost: 80, atk: 13, every: 1.2, range: 2.8, attack: 'single', pierce: 0.5, note: '防御を 半分 無視' },
  spider: { name: 'クモ', cost: 70, atk: 4, every: 1.0, range: 2.6, attack: 'single', slow: { mul: 0.5, sec: 2 }, note: '足を おそく' },
  mimic: { name: 'ゴミ箱ミミック', cost: 110, atk: 45, every: 2.2, range: 1.5, attack: 'single', note: '強い かみつき・おそい' },
  shroom: { name: '毒キノコ', cost: 90, atk: 3, every: 1.6, range: 2.0, attack: 'nova', dot: { dps: 5, sec: 3 }, note: '毒の 霧で 範囲' },
  skele: { name: 'ガイコツ', cost: 90, atk: 14, every: 1.1, range: 1.9, attack: 'fan', note: '骨の 剣で 扇形' },
  ducky: { name: '白い鳥', cost: 100, atk: 18, every: 1.5, range: 4.6, attack: 'single', note: 'とても 遠くまで' },
  fugu: { name: 'フグ丸', cost: 100, atk: 9, every: 1.4, range: 1.8, attack: 'nova', note: 'まわり 全部に トゲ' },
  kani: { name: 'カニ侍', cost: 110, atk: 12, every: 1.2, range: 1.8, attack: 'single', stun: { sec: 0.8, p: 1 }, note: '当てた 敵を 止める' },
  kurage: { name: '毒クラゲ', cost: 120, atk: 10, every: 1.4, range: 2.6, attack: 'chain', chain: 3, area: 1.8, stun: { sec: 0.4, p: 0.35 }, note: '連鎖の 電撃・しびれ' },
  tako: { name: 'タコ忍者', cost: 110, atk: 6, every: 0.25, range: 2.6, attack: 'single', note: '手裏剣を 連射' },
  utsubo: { name: 'ウツボ', cost: 110, atk: 20, every: 1.5, range: 3.2, attack: 'line', note: 'まっすぐ つらぬく' },
  same: { name: 'サメ浪人', cost: 160, atk: 30, every: 1.4, range: 2.0, attack: 'circle', area: 1.4, note: '強い 範囲の 斬撃' },
  shinju: { name: '真珠姫', cost: 130, atk: 0, every: 1, range: 2.2, attack: 'buff', buff: 1.3, note: 'まわりの 味方を 強く' },
};

export const isDefUnit = (k: string): boolean => k in DEF_UNITS;

/** バトル中の 強化(Lv.1〜5) */
export const DEF_MAX_LV = 5;
/** Lv が 1 上がる ごとの 攻撃力・範囲 */
export const lvAtk = (lv: number) => 1.25 ** (lv - 1);
export const lvRange = (lv: number) => 1.05 ** (lv - 1);
/** 次の Lv に する ポイント【仮】 */
export const upgradeCost = (kind: string, lv: number) => Math.round(DEF_UNITS[kind].cost * lv * 0.6);
/** 編成できる 数 */
export const TEAM_MAX = 6;
