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
  /** 道で 足止め する(近距離。2026-12-09 企画者「道で 足止め」): 道に 出る 数・1体の HP・やられて から もどる 秒 */
  block?: { n: number; hp: number; respawn: number };
  /** 道に 出ないで 置いた 台から 撃つ(遠距離。2026-12-10 企画者「遠距離で 攻撃できる モンスターが あっても いい」)。どれに するかは【仮】 */
  perch?: boolean;
  /** 投げる(山なりに 飛んで、落ちた 所の まわりに 当たる。空の 敵には 当たらない): 飛ぶ 秒。2026-12-10 企画者「爆弾とか、なんか 投げても いい」【仮】 */
  lob?: number;
  /** ひとこと(画面に 出す 特ちょう) */
  note: string;
  /*
   * ワールド4(天空の城)の 10体だけの 動き(2026-12-15 企画者「ワールド3 の モンスター より 強い？ちゃんと 差別化 してね」「攻撃も 他と 被らない？」→ ほかと かぶらない 動き)。数字は【仮】
   */
  /** 当てた 敵を うしろへ 押し返す(マス。ボスは 3割) */
  push?: number;
  /** 当たった 敵を ねらった 敵の 所へ 引きよせる(マス。ボスは 3割) */
  gather?: number;
  /** 敵の かたさを 下げる(防御から 引く 割合 と 秒。0 より 下は ダメージ アップ) */
  shred?: { v: number; sec: number };
  /** いちばん 体力の 多い 敵を ねらう */
  strongest?: boolean;
  /** 落雷(投げる と 同じく おくれて 落ちる・空の 敵にも 当たる) */
  bolt?: boolean;
  /** 範囲の 外でも 先頭の 敵へ 急降下 */
  dive?: boolean;
  /** 飛ぶ 敵を 地面に おろす 秒(おりた 敵は 道で 止められる) */
  ground?: number;
  /** 道の 敵を まとめて 突く(ねらった 敵の うしろ 何マス まで) */
  charge?: number;
  /** たたかれた 時 やり返す(敵の 攻撃の 何倍) */
  counter?: number;
  /** やられた 時 破裂(攻撃力の 何倍・広さ・押す マス) */
  burst?: { k: number; area: number; push: number };
}

/** 企画書の 表(17種類)。白い鳥 = DUCKY と 読んだ【仮】 */
export const DEF_UNITS: Readonly<Record<string, DefUnit>> = {
  slime: { name: '紫スライム', cost: 50, atk: 5, every: 1.0, range: 1.8, attack: 'single', block: { n: 2, hp: 50, respawn: 8 }, note: '安い・道で 足止め' },
  ratz: { name: 'ネズミ', cost: 60, atk: 5, every: 0.35, range: 2.0, attack: 'single', note: '速い 単体' },
  pige: { name: 'ハト', cost: 70, atk: 12, every: 1.1, range: 3.4, attack: 'single', antiAir: 2, perch: true, note: '遠距離・飛ぶ 敵に 強い' },
  batz: { name: 'コウモリ', cost: 80, atk: 8, every: 1.3, range: 2.2, attack: 'circle', area: 1.2, note: '超音波で 範囲' },
  ghost: { name: '幽霊', cost: 80, atk: 13, every: 1.2, range: 2.8, attack: 'single', pierce: 0.5, perch: true, note: '防御を 半分 無視' },
  spider: { name: 'クモ', cost: 70, atk: 4, every: 1.1, range: 3.0, attack: 'circle', area: 0.9, lob: 0.6, slow: { mul: 0.5, sec: 2 }, perch: true, note: '糸の 玉を 投げて 足を おそく' },
  mimic: { name: 'ゴミ箱ミミック', cost: 110, atk: 32, every: 1.8, range: 1.7, attack: 'single', block: { n: 1, hp: 220, respawn: 10 }, note: '強い かみつき・かたい 足止め' },
  shroom: { name: '毒キノコ', cost: 90, atk: 3, every: 1.6, range: 2.8, attack: 'circle', area: 1.1, lob: 0.7, dot: { dps: 5, sec: 3 }, perch: true, note: '毒の 玉を 投げて 範囲' },
  skele: { name: 'ガイコツ', cost: 90, atk: 9, every: 1.1, range: 1.9, attack: 'fan', area: 0.9, block: { n: 2, hp: 80, respawn: 9 }, note: '骨の 剣で まとめて 斬る・足止め' },
  ducky: { name: '白い鳥', cost: 100, atk: 16, every: 1.8, range: 4.6, attack: 'circle', area: 1.2, lob: 0.9, perch: true, note: '爆弾を とても 遠くまで' },
  fugu: { name: 'フグ丸', cost: 100, atk: 9, every: 1.4, range: 1.8, attack: 'nova', note: 'まわり 全部に トゲ' },
  kani: { name: 'カニ侍', cost: 110, atk: 9, every: 1.2, range: 1.8, attack: 'single', stun: { sec: 0.8, p: 0.5 }, block: { n: 2, hp: 110, respawn: 9 }, note: 'ハサミで 止める・足止め' },
  kurage: { name: '毒クラゲ', cost: 120, atk: 10, every: 1.4, range: 2.6, attack: 'chain', chain: 3, area: 1.8, stun: { sec: 0.4, p: 0.35 }, note: '連鎖の 電撃・しびれ' },
  tako: { name: 'タコ忍者', cost: 110, atk: 6, every: 0.25, range: 2.8, attack: 'single', perch: true, note: '手裏剣を 投げて 連射' },
  utsubo: { name: 'ウツボ', cost: 110, atk: 20, every: 1.5, range: 3.2, attack: 'line', perch: true, note: 'まっすぐ つらぬく' },
  same: { name: 'サメ浪人', cost: 160, atk: 22, every: 1.3, range: 2.0, attack: 'circle', area: 1.0, block: { n: 2, hp: 150, respawn: 10 }, note: '強い 範囲の 斬撃・足止め' },
  // ワールド4(2026-12-15 企画者「その案で 作って」)。ワールド3 より 攻撃 約 1.5倍・値段 約 1.3倍【仮】
  tsumuji: { name: 'ツムジ', cost: 130, atk: 12, every: 1.5, range: 3.2, attack: 'circle', area: 1.3, gather: 0.7, perch: true, note: '竜巻で 敵を 1か所に 集める' },
  rappa: { name: 'ラッパドリ', cost: 120, atk: 16, every: 1.0, range: 3.4, attack: 'single', shred: { v: 0.35, sec: 4 }, perch: true, note: '音符を 貼って 敵の かたさを 下げる' },
  kaminari: { name: 'カミナリダマ', cost: 170, atk: 110, every: 3.2, range: 5.2, attack: 'single', area: 0.7, strongest: true, bolt: true, lob: 0.6, perch: true, note: 'いちばん 強い 敵に 特大の 落雷' },
  zenmai: { name: 'ゼンマイドリ', cost: 130, atk: 26, every: 1.4, range: 3.0, attack: 'single', dive: true, antiAir: 1.5, perch: true, note: '範囲の 外でも 先頭の 敵へ 急降下' },
  hata: { name: 'ハタオバケ', cost: 140, atk: 14, every: 1.3, range: 3.6, attack: 'single', ground: 4, perch: true, note: '飛ぶ 敵を 地面に 引きずりおろす' },
  kumowata: { name: 'クモワタ', cost: 120, atk: 14, every: 1.2, range: 1.9, attack: 'single', push: 0.7, block: { n: 2, hp: 160, respawn: 9 }, note: 'ぶつかった 敵を 押し返す・足止め' },
  karappo: { name: 'カラッポ兵', cost: 130, atk: 18, every: 1.3, range: 2.0, attack: 'single', charge: 1.4, push: 0.3, block: { n: 2, hp: 140, respawn: 9 }, note: '突進して 道の 敵を まとめて 突く・足止め' },
  tatemon: { name: 'タテモン', cost: 140, atk: 8, every: 1.4, range: 1.8, attack: 'single', counter: 1.5, block: { n: 1, hp: 450, respawn: 12 }, note: 'とても かたい・たたかれると やり返す' },
  fusen: { name: 'フーセンブタ', cost: 110, atk: 14, every: 1.1, range: 1.8, attack: 'single', burst: { k: 5, area: 1.4, push: 1.0 }, block: { n: 1, hp: 90, respawn: 4 }, note: 'やられると 破裂して 敵を ふっとばす' },
  kujira: { name: 'クモクジラ', cost: 230, atk: 32, every: 1.6, range: 2.2, attack: 'circle', area: 1.3, push: 0.5, block: { n: 1, hp: 520, respawn: 14 }, note: '雲の 潮ふきで まとめて 押し流す' },
  shinju: { name: '真珠姫', cost: 130, atk: 0, every: 1, range: 2.2, attack: 'buff', buff: 1.3, note: 'まわりの 味方を 強く' },
};

export const isDefUnit = (k: string): boolean => k in DEF_UNITS;

/**
 * Lv.3 で 進化(2つから 選ぶ。2026-12-09 企画者「Lv.3 で 進化」)。名前・中身は【仮】。
 * a = 力を のばす(攻撃力・足止めの HP)・b = 得意な ことを のばす(種類ごと)
 */
export const BRANCHES: Readonly<Record<string, readonly [a: string, b: string]>> = {
  slime: ['メガスライム', 'ぷるぷる軍団'],
  ratz: ['かじり大将', 'チューチュー部隊'],
  pige: ['ハト番長', 'スナイパーバト'],
  batz: ['ソニック隊長', 'エコーの王'],
  ghost: ['怨霊', 'すりぬけ霊'],
  spider: ['毒グモ', '大網グモ'],
  mimic: ['大口ミミック', '鉄の箱'],
  shroom: ['猛毒キノコ', '胞子の森'],
  skele: ['骨の騎士', '骨の軍団'],
  ducky: ['大砲アヒル', '遠目の鳥'],
  fugu: ['トゲ大将', 'ふくれ玉'],
  kani: ['鬼バサミ', '鉄壁カニ'],
  kurage: ['雷クラゲ', '大群クラゲ'],
  tako: ['八刀流', '影分身'],
  utsubo: ['大ウツボ', '貫き槍'],
  same: ['大太刀', '人斬り鮫'],
  shinju: ['女王の真珠', '歌う姫'],
  tsumuji: ['大竜巻', '旋風の目'],
  rappa: ['大音響', 'ファンファーレ'],
  kaminari: ['落雷玉', '雷雲'],
  zenmai: ['鋼の翼', '早巻き'],
  hata: ['大旗', '巻きつき軍団'],
  kumowata: ['入道雲', 'わたあめ隊'],
  karappo: ['空の騎士', '槍ぶすま'],
  tatemon: ['鉄の門', 'はね返し盾'],
  fusen: ['大玉ブタ', '花火ブタ'],
  kujira: ['嵐クジラ', '天空の母艦'],
};
/** 進化の 説明(画面に 出す) */
export function branchNote(kind: string, b: 'a' | 'b'): string {
  const u = DEF_UNITS[kind];
  if (b === 'a') return u.attack === 'buff' ? '味方を もっと 強く' : u.block ? '攻撃と 体力 アップ' : '攻撃力 大アップ';
  if (u.gather) return 'もっと 広く 引きよせる';
  if (u.shred) return 'かたさを もっと 下げる';
  if (u.bolt) return '落雷が 広がる';
  if (u.dive) return '急降下が 速く なる';
  if (u.ground) return 'おろす 時間 アップ・2体に';
  if (u.counter) return 'やり返しが 2倍';
  if (u.burst) return '破裂が 大きく なる';
  if (u.block) return '足止めが 1体 ふえる';
  if (u.attack === 'buff') return '強くする 範囲が 広がる';
  if (u.slow) return 'もっと おそく 長く';
  if (u.dot) return '毒が 2倍';
  if (u.stun) return '止める 時間 アップ';
  if (u.attack === 'chain') return '連鎖 +2';
  if (u.attack === 'circle' || u.attack === 'nova') return '範囲が 広がる';
  if (u.attack === 'line') return '防御を 無視して つらぬく';
  if (u.pierce) return '防御を 全部 無視';
  if (u.antiAir) return '飛ぶ 敵に 3倍';
  return '射程と 速さ アップ';
}
/** 進化を 入れた 数字 */
export function unitWithBranch(kind: string, b: 'a' | 'b' | undefined): DefUnit {
  const u = DEF_UNITS[kind];
  if (!b) return u;
  if (b === 'a') {
    if (u.attack === 'buff') return { ...u, buff: (u.buff ?? 1) + 0.2 };
    return { ...u, atk: u.atk * 1.6, ...(u.block ? { block: { ...u.block, hp: Math.round(u.block.hp * 1.4) } } : {}) };
  }
  if (u.gather) return { ...u, gather: u.gather * 1.6, area: (u.area ?? 1) * 1.35 };
  if (u.shred) return { ...u, shred: { v: u.shred.v + 0.25, sec: u.shred.sec + 2 } };
  if (u.bolt) return { ...u, area: (u.area ?? 1) * 2 };
  if (u.dive) return { ...u, every: u.every * 0.6 };
  if (u.ground) return { ...u, ground: u.ground * 1.6, chain: 1 };
  if (u.counter) return { ...u, counter: u.counter * 2 };
  if (u.burst) return { ...u, burst: { k: u.burst.k * 1.5, area: u.burst.area * 1.35, push: u.burst.push * 1.3 } };
  if (u.block) return { ...u, block: { ...u.block, n: u.block.n + 1 } };
  if (u.attack === 'buff') return { ...u, range: u.range * 1.4 };
  if (u.slow) return { ...u, slow: { mul: 0.3, sec: u.slow.sec + 1.5 } };
  if (u.dot) return { ...u, dot: { dps: u.dot.dps * 2, sec: u.dot.sec } };
  if (u.stun) return { ...u, stun: { sec: u.stun.sec * 1.6, p: Math.min(1, u.stun.p + 0.2) } };
  if (u.attack === 'chain') return { ...u, chain: (u.chain ?? 2) + 2 };
  if (u.attack === 'circle' || u.attack === 'nova') return { ...u, range: u.range * 1.25, area: (u.area ?? 1) * 1.4 };
  if (u.attack === 'line') return { ...u, pierce: 1 };
  if (u.pierce) return { ...u, pierce: 1, atk: u.atk * 1.2 };
  if (u.antiAir) return { ...u, antiAir: 3 };
  return { ...u, range: u.range * 1.25, every: u.every * 0.8 };
}
/** 進化を 選ぶ Lv */
export const BRANCH_LV = 3;

/** バトル中の 強化(Lv.1〜5) */
export const DEF_MAX_LV = 5;
/** Lv が 1 上がる ごとの 攻撃力・範囲 */
export const lvAtk = (lv: number) => 1.25 ** (lv - 1);
// 2026-12-11 企画者「レベルアップ したら 攻撃 できる 範囲が 広がる ように」→ 1.05 → 1.1(Lv5 で 約 1.46倍)【仮】
export const lvRange = (lv: number) => 1.1 ** (lv - 1);
/** 次の Lv に する ポイント【仮】 */
export const upgradeCost = (kind: string, lv: number) => Math.round(DEF_UNITS[kind].cost * lv * 0.6);
/** 編成できる 数 */
export const TEAM_MAX = 6;
