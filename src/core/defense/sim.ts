/**
 * MONZ DEFENSE の 計算(2026-12-09 企画者の 企画書)。画面(Phaser・DOM)には 依存しない。乱数は 種から(mulberry32)。
 * 地図は マス(1マス = 1)。敵は 道(折れ線)の 上を 進む。数字は ぜんぶ【仮】。
 * 2026-12-09 企画者「つまらなすぎる。キングダムラッシュ みたいに」→ 道で 足止め・必殺技・早く 呼ぶと ボーナス・Lv.3 で 進化 を 足した
 */
import { mulberry32, type Rng } from '../rng';
import { BRANCH_LV, DEF_MAX_LV, DEF_UNITS, lvAtk, lvRange, unitWithBranch, upgradeCost, type DefUnit } from './units';

export interface Pt {
  x: number;
  y: number;
}

/** ステージ(路地裏・下水道) */
export interface DefMap {
  id: string;
  name: string;
  w: number;
  h: number;
  /** 道(折れ線。さいごが 拠点) */
  path: Pt[];
  /** ほかの 入口からの 道(2026-12-12 下水道「道が 何本か」。さいごは 同じ 拠点) */
  paths?: Pt[][];
  /** 敵の 体力の 倍率(ステージの むずかしさ)【仮】 */
  hpMul?: number;
  /** モンスターを 置ける 場所(マスの まん中) */
  slots: Pt[];
  /** 2本の 道の 間に ある 場所(slots の 番号。反対がわの 道も ねらえる) */
  twin?: number[];
  /** 地面の 一枚絵(2026-12-23 下水道。企画者の 絵。道・入口・拠点も 絵に 入って いる) */
  bg?: string;
}

/** なめらかな 道(Catmull-Rom で 点を 細かく とる) */
function smooth(ctrl: Pt[], step = 0.5): Pt[] {
  const out: Pt[] = [ctrl[0]];
  for (let i = 0; i < ctrl.length - 1; i++) {
    const p0 = ctrl[Math.max(0, i - 1)];
    const p1 = ctrl[i];
    const p2 = ctrl[i + 1];
    const p3 = ctrl[Math.min(ctrl.length - 1, i + 2)];
    const n = Math.max(1, Math.ceil(Math.hypot(p2.x - p1.x, p2.y - p1.y) / step));
    for (let k = 1; k <= n; k++) {
      const t = k / n;
      const t2 = t * t;
      const t3 = t2 * t;
      const f = (a: number, b: number, c2: number, d: number) => 0.5 * (2 * b + (-a + c2) * t + (2 * a - 5 * b + 4 * c2 - d) * t2 + (-a + 3 * b - 3 * c2 + d) * t3);
      out.push({ x: f(p0.x, p1.x, p2.x, p3.x), y: f(p0.y, p1.y, p2.y, p3.y) });
    }
  }
  return out;
}
/** ステージの 道 ぜんぶ(0 = ふつうの 道) */
export const mapPaths = (m: DefMap): Pt[][] => [m.path, ...(m.paths ?? [])];
/** 点から 道(折れ線)までの 近さ */
function distToPath(path: Pt[], p: Pt): number {
  let bd = Infinity;
  for (let i = 0; i < path.length - 1; i++) {
    const a = path[i];
    const b = path[i + 1];
    const L2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2 || 1;
    const f = Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / L2));
    bd = Math.min(bd, Math.hypot(p.x - a.x - (b.x - a.x) * f, p.y - a.y - (b.y - a.y) * f));
  }
  return bd;
}
/** 置ける 場所: 道の 両がわに じゅんばんに(道から 少し はなれた 空き地) */
function autoSlots(path: Pt[], w: number, h: number, others: Pt[][] = [], have: Pt[] = [], pad = 0.9): Pt[] {
  const out: Pt[] = [];
  const near = (q: Pt) => Math.min(distToPath(path, q), ...others.map((o) => distToPath(o, q)));
  let acc = 0;
  let side = 1;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1];
    const b = path[i];
    const L = Math.hypot(b.x - a.x, b.y - a.y);
    acc += L;
    if (acc < 2.2 || !L) continue;
    const nx = -(b.y - a.y) / L;
    const ny = (b.x - a.x) / L;
    for (const sd of [side, -side]) {
      const q = { x: b.x + nx * 1.75 * sd, y: b.y + ny * 1.75 * sd };
      if (q.x < pad || q.y < pad || q.x > w - pad || q.y > h - pad) continue;
      if (near(q) < 1.45 || [...have, ...out].some((o) => Math.hypot(o.x - q.x, o.y - q.y) < 2.1)) continue;
      out.push(q);
      acc = 0;
      side = -sd;
      break;
    }
  }
  return out;
}
/**
 * 2本の 道の 間の 場所(2026-12-11 企画者「配置したら 反対側の 道も 攻撃できる ポイントも あって いいな」)。
 * 道の ちがう 所(道なりに 6マス 以上 はなれた 所)の 両方に 近い 場所。ここに 置くと 射程が のびる(TWIN_RANGE)。
 * 近くに もう 置き場が あれば それを 使い、なければ 足す。数は 6つまで【仮】
 */
function twinSlots(path: Pt[], have: Pt[], w: number, h: number, others: Pt[][] = [], pad = 1): { add: Pt[]; mark: number[] } {
  const cum = [0];
  for (let i = 1; i < path.length; i++) cum.push(cum[i - 1] + Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y));
  // ほかの 入口の 道で、ふつうの 道と 重なって いない 所(合流の 前)
  const apart = others.flatMap((o) => o.filter((p) => distToPath(path, p) > 1.5));
  const cand: { q: Pt; sc: number }[] = [];
  for (let y = pad; y <= h - pad; y += 0.25) {
    for (let x = pad; x <= w - pad; x += 0.25) {
      const q = { x, y };
      if (distToPath(path, q) < 1.45 || others.some((o) => distToPath(o, q) < 1.45)) continue;
      const d = path.map((p) => Math.hypot(p.x - x, p.y - y));
      let i1 = 0;
      for (let i = 1; i < d.length; i++) if (d[i] < d[i1]) i1 = i;
      let d2 = Infinity;
      for (let i = 0; i < d.length; i++) if (Math.abs(cum[i] - cum[i1]) >= 6) d2 = Math.min(d2, d[i]);
      // ほかの 道(合流の 前)も「もう 1本の 道」
      const dA = apart.length ? Math.min(...apart.map((p) => Math.hypot(p.x - x, p.y - y))) : Infinity;
      const sc = Math.min(Math.max(d[i1], d2), Math.max(d[i1], dA));
      if (sc <= 3.3) cand.push({ q, sc });
    }
  }
  cand.sort((a, b) => a.sc - b.sc);
  const add: Pt[] = [];
  const mark: number[] = [];
  const used: Pt[] = [];
  for (const c of cand) {
    if (used.length >= 6) break;
    if (used.some((o) => Math.hypot(o.x - c.q.x, o.y - c.q.y) < 3)) continue;
    const near = have.findIndex((o) => Math.hypot(o.x - c.q.x, o.y - c.q.y) < 0.9);
    if (near >= 0) {
      if (mark.includes(near)) continue;
      mark.push(near);
      used.push(have[near]);
    } else if (![...have, ...add].some((o) => Math.hypot(o.x - c.q.x, o.y - c.q.y) < 2.4)) {
      add.push(c.q);
      used.push(c.q);
    }
  }
  return { add, mark };
}
/** 2本の 道の 間の 場所の 射程の のび【仮】 */
// 2026-12-11 企画者「2つの 道に 当たる ように できる 場所が ないと 1面 クリア するの 難しすぎる」→ 1.3 → 1.5・場所を 6つまで【仮】
export const TWIN_RANGE = 1.5;

/**
 * 路地裏(2026-12-10 企画者「少し スクロール する 感じでも 良いから」→ 画面より 大きい 地図・くねくね 道)。
 * 28×15 マス。左上から 入って 右下の 拠点へ
 */
const ALLEY_PATH = smooth([
  { x: -1, y: 2.6 },
  { x: 5.5, y: 2.6 },
  { x: 9.5, y: 4.2 },
  { x: 10.5, y: 7.6 },
  { x: 7.5, y: 10.4 },
  { x: 9, y: 13 },
  { x: 14.5, y: 12.8 },
  { x: 17, y: 9.6 },
  { x: 16, y: 5.8 },
  { x: 18.5, y: 3 },
  { x: 23.5, y: 3.4 },
  { x: 25.2, y: 7.4 },
  { x: 23, y: 11 },
  { x: 26.6, y: 12.8 },
]);
const ALLEY_BASE = autoSlots(ALLEY_PATH, 28, 15);
const ALLEY_TWIN = twinSlots(ALLEY_PATH, ALLEY_BASE, 28, 15);
export const ALLEY_MAP: DefMap = {
  id: 'alley',
  name: '路地裏',
  w: 28,
  h: 15,
  path: ALLEY_PATH,
  // 2本の 道の 間の 場所は うしろに 足す(前の 番号は そのまま)
  slots: [...ALLEY_BASE, ...ALLEY_TWIN.add],
  twin: [...ALLEY_TWIN.mark, ...ALLEY_TWIN.add.map((_, i) => ALLEY_BASE.length + i)],
};

/**
 * 下水道(2026-12-12 企画者「路地裏を クリア したら 行ける ように」。企画書「下水道（道が 何本か）」)。
 * 左の 上と 下の 2つの 入口から 来て、まん中で 合流して 右の 拠点へ。地図の 形・数字は【仮】
 */
// 2026-12-23 企画者の 地図の 絵(design/defense/sewer_map.png・1672×941)に 道を 合わせた。1マス = 絵の 59.7px
const SEWER_W = 28;
const SEWER_H = 15.76;
const SEWER_PATH = smooth([
  { x: -1, y: 2.55 },
  { x: 2, y: 2.55 },
  { x: 4.5, y: 2.65 },
  { x: 7, y: 3.4 },
  { x: 9, y: 5.0 },
  { x: 10.6, y: 6.7 },
  { x: 11.6, y: 7.45 },
  { x: 13.5, y: 7.5 },
  { x: 15.0, y: 8.4 },
  { x: 16.3, y: 10.6 },
  { x: 17.7, y: 12.0 },
  { x: 19.6, y: 12.45 },
  { x: 21.2, y: 11.8 },
  { x: 22.0, y: 10.0 },
  { x: 21.6, y: 7.9 },
  { x: 20.6, y: 6.0 },
  { x: 20.5, y: 4.0 },
  { x: 21.8, y: 2.8 },
  { x: 23.8, y: 2.6 },
  { x: 25.6, y: 3.6 },
  { x: 26.4, y: 5.2 },
  { x: 26.5, y: 7.0 },
  { x: 26.2, y: 8.1 },
]);
/** 下の 入口の 道: 合流(11.6, 7.45)までを 作って、あとは 上の 道と 同じ 点 */
const SEWER_JOIN = SEWER_PATH.reduce((bi, p, i) => (Math.hypot(p.x - 11.6, p.y - 7.45) < Math.hypot(SEWER_PATH[bi].x - 11.6, SEWER_PATH[bi].y - 7.45) ? i : bi), 0);
const SEWER_PATH2 = (() => {
  const J = SEWER_PATH[SEWER_JOIN];
  // 合流の 先の 点も 入れて なめらかに つなぐ(合流の 点で 切る)
  const P = smooth([{ x: -1, y: 12.45 }, { x: 2, y: 12.45 }, { x: 4.5, y: 12.35 }, { x: 7, y: 11.6 }, { x: 9.3, y: 10.0 }, { x: 10.7, y: 8.6 }, J, SEWER_PATH[Math.min(SEWER_PATH.length - 1, SEWER_JOIN + 3)]]);
  const j = P.findIndex((p) => p.x === J.x && p.y === J.y);
  return [...P.slice(0, j), ...SEWER_PATH.slice(SEWER_JOIN)];
})();
// 置き場は 上下の 壁・パイプに かからない ように(はしから 1.6マス)
const SEWER_PAD = 1.6;
const SEWER_BASE = autoSlots(SEWER_PATH, SEWER_W, SEWER_H, [SEWER_PATH2], [], SEWER_PAD);
const SEWER_ALL = [...SEWER_BASE, ...autoSlots(SEWER_PATH2.filter((p) => distToPath(SEWER_PATH, p) > 0.5), SEWER_W, SEWER_H, [SEWER_PATH], SEWER_BASE, SEWER_PAD)];
const SEWER_TWIN = twinSlots(SEWER_PATH, SEWER_ALL, SEWER_W, SEWER_H, [SEWER_PATH2], SEWER_PAD);
export const SEWER_MAP: DefMap = {
  id: 'sewer',
  name: '下水道',
  w: SEWER_W,
  h: SEWER_H,
  path: SEWER_PATH,
  paths: [SEWER_PATH2],
  hpMul: 1.2,
  slots: [...SEWER_ALL, ...SEWER_TWIN.add],
  twin: [...SEWER_TWIN.mark, ...SEWER_TWIN.add.map((_, i) => SEWER_ALL.length + i)],
  bg: 'assets/adventure/def_sewer.webp',
};

/**
 * 敵(冒険の 路地裏の 雑魚とボス)。hp・速さ(マス/秒)・防御(0〜1 の へらす 割合)・飛ぶ(足止め されない)・
 * 倒した ポイント・拠点へ 入った 時の ダメージ・足止めの 相手への 攻撃(atk / every 秒)
 */
export interface DefFoe {
  hp: number;
  speed: number;
  armor: number;
  fly?: boolean;
  pts: number;
  leak: number;
  atk: number;
  every: number;
  boss?: boolean;
}
const ALLEY_FOES: Readonly<Record<string, DefFoe>> = {
  mudimp: { hp: 30, speed: 1.0, armor: 0, pts: 5, leak: 1, atk: 4, every: 1.0 },
  boar: { hp: 20, speed: 1.8, armor: 0, pts: 5, leak: 1, atk: 3, every: 0.6 },
  crow: { hp: 26, speed: 1.3, armor: 0, fly: true, pts: 6, leak: 1, atk: 0, every: 1 },
  hornet: { hp: 22, speed: 1.6, armor: 0, fly: true, pts: 6, leak: 1, atk: 0, every: 1 },
  gargoyle: { hp: 40, speed: 1.0, armor: 0.2, fly: true, pts: 8, leak: 1, atk: 0, every: 1 },
  gator: { hp: 45, speed: 1.2, armor: 0.1, pts: 8, leak: 1, atk: 6, every: 1.0 },
  rhino: { hp: 60, speed: 1.0, armor: 0.3, pts: 10, leak: 1, atk: 8, every: 1.0 },
  gorilla: { hp: 90, speed: 0.8, armor: 0.3, pts: 12, leak: 2, atk: 14, every: 1.2 },
  junk: { hp: 180, speed: 0.6, armor: 0.5, pts: 20, leak: 2, atk: 22, every: 1.4 },
  oni: { hp: 1200, speed: 0.42, armor: 0.4, pts: 100, leak: 10, atk: 60, every: 1.5, boss: true },
};
/** 下水道の 敵 ← 路地裏の 同じ 役わりの 敵(ドブガエル=泥の小鬼 … ヘドロ大王=赤鬼魔人) */
export const SEWER_OF: Readonly<Record<string, string>> = {
  mudimp: 'frog',
  boar: 'weasel',
  crow: 'fly',
  hornet: 'mosquito',
  gargoyle: 'manhole',
  gator: 'snakeplumber',
  rhino: 'armadillo',
  gorilla: 'catfish',
  junk: 'centipede',
  oni: 'sludge',
};
// 2026-12-23 下水道の 敵(企画者の 絵 10体)。強さは 路地裏の 同じ 役わりの 敵と 同じ【仮】
export const DEF_FOES: Readonly<Record<string, DefFoe>> = {
  ...ALLEY_FOES,
  ...Object.fromEntries(Object.entries(SEWER_OF).map(([k, v]) => [v, { ...ALLEY_FOES[k] }])),
};

/** WAVE の 中身: [敵, 数, 間(秒)]。グループは じゅんばんに 出る */
export type WaveDef = [kind: string, n: number, gap: number, lane?: number][];
export const ALLEY_WAVES: readonly WaveDef[] = [
  [['mudimp', 8, 1.0]],
  [['mudimp', 6, 0.9], ['boar', 6, 0.7]],
  [['boar', 8, 0.6], ['crow', 6, 0.9]],
  [['gator', 6, 1.0], ['mudimp', 10, 0.6]],
  [['hornet', 8, 0.7], ['gargoyle', 5, 1.0]],
  [['rhino', 8, 0.9], ['boar', 10, 0.5]],
  [['gorilla', 5, 1.4], ['gator', 8, 0.8]],
  [['junk', 4, 2.0], ['gargoyle', 6, 0.9], ['hornet', 8, 0.6]],
  [['junk', 6, 1.6], ['rhino', 10, 0.7], ['gorilla', 4, 1.2]],
  // さいごは ボス(企画書「最終 WAVE には ボス」)。赤鬼魔人(2026-12-11 企画者の 絵)
  // 2026-12-11 敵は 企画者が 描いた 10体: 泥の小鬼・暴れイノシシ・カラス小僧・ハチの兵隊・石のガーゴイル・ワニの盗賊・サイの騎士・ゴリラ番長・鉄くずの巨人・赤鬼魔人。強さは 前の 敵の 数字を そのまま【仮】
  [['mudimp', 10, 0.5], ['oni', 1, 2.0], ['rhino', 8, 0.9]],
];
/** 下水道の WAVE(2つの 入口から 交代で 来る)【仮】。2026-12-23 敵は 下水道の 10体に */
export const SEWER_WAVES: readonly WaveDef[] = [
  [['frog', 10, 0.8]],
  [['weasel', 8, 0.6], ['frog', 8, 0.7]],
  [['fly', 8, 0.8], ['snakeplumber', 6, 0.9]],
  [['armadillo', 8, 0.9], ['mosquito', 8, 0.6]],
  [['snakeplumber', 10, 0.7], ['manhole', 6, 0.9]],
  [['catfish', 6, 1.2], ['weasel', 12, 0.4]],
  [['centipede', 4, 1.8], ['armadillo', 10, 0.7]],
  [['manhole', 8, 0.8], ['catfish', 6, 1.0], ['mosquito', 10, 0.5]],
  [['centipede', 8, 1.3], ['armadillo', 12, 0.6], ['catfish', 6, 1.0]],
  [['frog', 12, 0.4], ['sludge', 1, 2.0], ['centipede', 4, 1.5], ['armadillo', 10, 0.7]],
];
/** ステージの 一覧(じゅんばん = 解放の じゅん) */
export const DEF_STAGES: readonly { map: DefMap; waves: readonly WaveDef[] }[] = [
  { map: ALLEY_MAP, waves: ALLEY_WAVES },
  { map: SEWER_MAP, waves: SEWER_WAVES },
];
/** WAVE が 進むと 敵の HP が ふえる */
export const waveHp = (wave: number) => 1 + 0.12 * (wave - 1);

export const START_POINTS = 150;
export const WAVE_BONUS = 30;
export const BASE_HP = 20;
/** 次の WAVE まで(秒。はじめの WAVE は ボタンを 押すまで 待つ) */
export const WAVE_GAP = 14;
/** 早く 呼んだ 時の ボーナス: のこりの 秒 × これ。WAVE の 途中で 呼ぶ 時は EARLY_MID */
export const EARLY_PER_SEC = 2;
export const EARLY_MID = 15;

/** 必殺技(2026-12-09 企画者「必殺技ボタン」)。名前・数字は【仮】 */
export const DEF_SKILLS = [
  { id: 'thunder', name: 'カミナリおとし', cd: 40, first: 8, note: 'えらんだ 所に 大きな カミナリ' },
  { id: 'help', name: 'おたすけスライム', cd: 22, first: 0, note: '道に スライムを 2体 よぶ(しばらく 足止め)' },
] as const;
export const THUNDER_R = 1.5;
export const thunderDmg = (wave: number) => 60 + 12 * wave;

export interface Tower {
  id: number;
  kind: string;
  slot: number;
  lv: number;
  /** Lv.3 で えらんだ 進化 */
  branch?: 'a' | 'b';
  /** 使った ポイント(売る 時に 半分 もどる) */
  spent: number;
  cool: number;
  /** 足止めの 集合場所(道の 上) */
  rally?: Pt;
  /** 2本の 道の 間の 場所に 置いた(射程が のびる) */
  twin?: boolean;
}
/** 足止めの 兵(近距離の モンスターが 道に 出す・必殺技の おたすけ) */
export interface Soldier {
  id: number;
  /** 出した モンスター(0 = 必殺技) */
  tower: number;
  kind: string;
  x: number;
  y: number;
  /** 待つ 場所 */
  hx: number;
  hy: number;
  hp: number;
  maxHp: number;
  /** やられて もどる までの 秒(0 = 動いて いる) */
  deadT: number;
  /** 戦って いる 敵 */
  foe: number;
  cool: number;
  /** おたすけ: のこりの 秒 */
  life?: number;
}
export interface Foe {
  id: number;
  kind: string;
  hp: number;
  maxHp: number;
  /** 道の 上の 進んだ 長さ */
  d: number;
  /** 通る 道(mapPaths の 番号。なし = 0) */
  lane?: number;
  slowMul: number;
  slowT: number;
  stunT: number;
  dotDps: number;
  dotT: number;
  /** 止めて いる 兵(0 = いない) */
  block: number;
  cool: number;
  /** かたさを 下げられて いる(ラッパドリ): 引く 割合 と のこり 秒 */
  shred?: number;
  shredT?: number;
  /** 地面に おろされて いる のこり 秒(ハタオバケ) */
  groundT?: number;
  /** 棺おけに とじこめられて いる のこり 秒(カンオケ。動かない・ねらわれない) */
  sealT?: number;
  /** 攻撃を 弱く されて いる(カセゴーレム): へらす 割合 と のこり 秒 */
  weak?: number;
  weakT?: number;
  /** 影を ぬいとめられて いる(カゲボウシ) */
  bindT?: number;
}
/** 今 飛んで いるか(おろされて いる 間は 飛ばない) */
export const flyNow = (f: Foe): boolean => !!DEF_FOES[f.kind]?.fly && !((f.groundT ?? 0) > 0);
export type DefEvent =
  | { kind: 'shot'; tower: number; unit: string; attack: DefUnit['attack']; from: Pt; to: Pt; hits: Pt[] }
  | { kind: 'melee'; at: Pt; unit: string; by: number }
  /** 敵が 兵を たたいた */
  | { kind: 'foeHit'; foe: number; at: Pt }
  | { kind: 'kill'; foe: string; at: Pt; pts: number }
  | { kind: 'leak'; foe: string; dmg: number }
  | { kind: 'wave'; wave: number; bonus: number }
  | { kind: 'waveClear'; wave: number; bonus: number }
  | { kind: 'thunder'; at: Pt }
  /** 投げた 物が 落ちた */
  | { kind: 'boom'; unit: string; at: Pt; hits: Pt[]; area: number }
  /** タテモンの やり返し */
  | { kind: 'counter'; unit: string; at: Pt; to: Pt }
  /** フーセンブタの 破裂 */
  | { kind: 'burst'; unit: string; at: Pt; area: number }
  /** 飛ぶ 敵が 地面に おろされた */
  | { kind: 'grounded'; at: Pt }
  /** ワールド5: 影しばり・棺おけ・一撃・回復・はね返し */
  | { kind: 'bind'; at: Pt }
  | { kind: 'seal'; at: Pt }
  | { kind: 'execute'; at: Pt }
  | { kind: 'heal'; at: Pt }
  | { kind: 'mirror'; at: Pt; from: Pt; to: Pt }
  | { kind: 'help'; at: Pt }
  | { kind: 'soldierDown'; at: Pt }
  | { kind: 'won' }
  | { kind: 'lost' };

export interface DefState {
  map: DefMap;
  waves: readonly WaveDef[];
  team: string[];
  points: number;
  baseHp: number;
  /** 今の WAVE(0 = まだ 始めて いない) */
  wave: number;
  phase: 'ready' | 'wave' | 'won' | 'lost';
  /** 次の WAVE までの 秒(ready の 時。Infinity = ボタン 待ち) */
  wait: number;
  towers: Tower[];
  soldiers: Soldier[];
  foes: Foe[];
  /** これから 出す 敵 [種類, 出る までの 秒, WAVE] */
  queue: { kind: string; at: number; wave: number; lane?: number }[];
  /** 必殺技の のこり 秒 */
  skillCd: number[];
  /** これから 落ちる カミナリ */
  strikes: { x: number; y: number; t: number }[];
  /** 燃えて いる 道(ロウソクマン) */
  fires: { x: number; y: number; r: number; dps: number; t: number; lane: number; d: number }[];
  /** 投げて 飛んで いる 物 */
  lobs: { x: number; y: number; t: number; unit: string; u: DefUnit; dmg: number; lane?: number; d?: number }[];
  t: number;
  nextId: number;
  rng: Rng;
  events: DefEvent[];
  kills: number;
  /** 道の 長さ(区間ごとの 足し算) */
  segLen: number[];
  /** 区間の はじめまでの 長さ */
  cum: number[];
  total: number;
  /** 道ごとの 長さ(0 は 上と 同じ) */
  lanes: { segLen: number[]; cum: number[]; total: number }[];
}
function laneOf(P: Pt[]): { segLen: number[]; cum: number[]; total: number } {
  const segLen = P.slice(1).map((p, i) => Math.hypot(p.x - P[i].x, p.y - P[i].y));
  return { segLen, cum: segLen.reduce<number[]>((a, _l, i) => (a.push(i ? a[i - 1] + segLen[i - 1] : 0), a), []), total: segLen.reduce((a, b) => a + b, 0) };
}
/** 敵の 道の のこり(拠点まで) */
export const foeLeft = (s: DefState, f: Foe) => s.lanes[f.lane ?? 0].total - f.d;

export function newDefense(team: string[], seed = 1, map: DefMap = ALLEY_MAP, waves: readonly WaveDef[] = ALLEY_WAVES): DefState {
  const lanes = mapPaths(map).map(laneOf);
  return {
    map,
    waves,
    team: team.filter((k) => DEF_UNITS[k]).slice(0, 6),
    points: START_POINTS,
    baseHp: BASE_HP,
    wave: 0,
    phase: 'ready',
    wait: Infinity,
    towers: [],
    soldiers: [],
    foes: [],
    queue: [],
    skillCd: DEF_SKILLS.map((k) => k.first),
    strikes: [],
    fires: [],
    lobs: [],
    t: 0,
    nextId: 1,
    rng: mulberry32(seed),
    events: [],
    kills: 0,
    ...lanes[0],
    lanes,
  };
}

const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);

/** 道の 上の 場所 */
export function pathAt(s: DefState, d: number, lane = 0): Pt {
  const P = mapPaths(s.map)[lane] ?? s.map.path;
  const L0 = s.lanes?.[lane] ?? s;
  const v = Math.max(0, d);
  // 区間を 二分探索で さがす(道の 点が 多いので)
  let lo = 0;
  let hi = L0.cum.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (L0.cum[mid] <= v) lo = mid;
    else hi = mid - 1;
  }
  const L = L0.segLen[lo];
  const f = L ? Math.min(1, (v - L0.cum[lo]) / L) : 0;
  return { x: P[lo].x + (P[lo + 1].x - P[lo].x) * f, y: P[lo].y + (P[lo + 1].y - P[lo].y) * f };
}
/** 道の 上で いちばん 近い 点 */
export function nearestOnPath(s: DefState, p: Pt): Pt {
  let best = s.map.path[0];
  let bd = Infinity;
  for (const P of mapPaths(s.map)) for (let i = 0; i < P.length - 1; i++) {
    const a = P[i];
    const b = P[i + 1];
    const L2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2 || 1;
    const f = Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / L2));
    const q = { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
    const d = dist(p, q);
    if (d < bd) {
      bd = d;
      best = q;
    }
  }
  // 地図の 外(入口)には 出さない
  return { x: Math.max(0.3, Math.min(s.map.w - 0.3, best.x)), y: Math.max(0.3, Math.min(s.map.h - 0.3, best.y)) };
}
export const foePos = (s: DefState, f: Foe) => pathAt(s, f.d, f.lane ?? 0);
export const slotPos = (s: DefState, slot: number) => s.map.slots[slot];
/** 進化を 入れた 数字 */
export const unitOf = (t: Tower) => unitWithBranch(t.kind, t.branch);
export const towerRange = (t: Tower) => unitOf(t).range * lvRange(t.lv) * (t.twin ? TWIN_RANGE : 1);

/**
 * 道に 出る 数・体力(2026-12-10 企画者「ちゃんと 配置したら、全部 道に 出るように」)。
 * 近距離(block の ある 種類)は 敵へ 向かって いって 止める。遠距離は 道に 立って 撃つ(ぶつかった 敵は 止める)。数字は【仮】
 */
export function guardOf(u: DefUnit): { n: number; hp: number; respawn: number; melee: boolean } {
  if (u.block) return { ...u.block, melee: true };
  return { n: 1, hp: Math.round(30 + u.cost * 0.4), respawn: 8, melee: false };
}
/** 置いた 場所から 集合場所を 動かせる 広さ */
export const RALLY_R = 2.6;
/** 兵の 体力(Lv で ふえる) */
const soldierHp = (t: Tower) => Math.round(guardOf(unitOf(t)).hp * (1 + 0.2 * (t.lv - 1)));
/** 置いた モンスターの 今の 場所(道に いる 兵。いなければ 集合場所) */
export function towerPos(s: DefState, t: Tower): Pt | null {
  const m = s.soldiers.find((x) => x.tower === t.id && x.deadT <= 0);
  return m ? { x: m.x, y: m.y } : null;
}

/** 兵の 数と 体力を そろえる(置いた・強化 した 時) */
function syncSoldiers(s: DefState, t: Tower): void {
  const b = guardOf(unitOf(t));
  // 台から 撃つ 種類は 置いた 場所に 立つ(道に 出ない)
  if (!t.rally) t.rally = unitOf(t).perch ? slotPos(s, t.slot) : nearestOnPath(s, slotPos(s, t.slot));
  const mine = s.soldiers.filter((x) => x.tower === t.id);
  const hp = soldierHp(t);
  for (const m of mine) {
    if (m.deadT <= 0) m.hp += hp - m.maxHp;
    m.maxHp = hp;
  }
  for (let i = mine.length; i < b.n; i++) {
    const p = slotPos(s, t.slot);
    s.soldiers.push({ id: s.nextId++, tower: t.id, kind: t.kind, x: p.x, y: p.y, hx: 0, hy: 0, hp, maxHp: hp, deadT: 0, foe: 0, cool: 0 });
  }
  homes(s, t);
}
/** 集合場所の まわりに ならべる */
function homes(s: DefState, t: Tower): void {
  const mine = s.soldiers.filter((x) => x.tower === t.id);
  const r = t.rally!;
  mine.forEach((m, i) => {
    const a = (i / mine.length) * Math.PI * 2 + 0.6;
    const k = mine.length > 1 ? 0.32 : 0;
    m.hx = r.x + Math.cos(a) * k;
    m.hy = r.y + Math.sin(a) * k;
  });
}

/** 置く(ポイントが 足りない・編成に いない・場所が うまって いる 時は null) */
export function place(s: DefState, kind: string, slot: number): Tower | null {
  const u = DEF_UNITS[kind];
  if (!u || !s.team.includes(kind) || s.phase === 'won' || s.phase === 'lost') return null;
  if (slot < 0 || slot >= s.map.slots.length || s.towers.some((t) => t.slot === slot) || s.points < u.cost) return null;
  s.points -= u.cost;
  const t: Tower = { id: s.nextId++, kind, slot, lv: 1, spent: u.cost, cool: 0, ...(s.map.twin?.includes(slot) ? { twin: true } : {}) };
  s.towers.push(t);
  syncSoldiers(s, t);
  return t;
}

/** 次の Lv が 進化(えらぶ) か */
export const needsBranch = (t: Tower) => t.lv === BRANCH_LV - 1;

/** バトル中の 強化(Lv.1〜5。Lv.3 に する 時は 進化を えらぶ。バトルが 終わると もどる) */
export function upgrade(s: DefState, towerId: number, branch?: 'a' | 'b'): boolean {
  const t = s.towers.find((x) => x.id === towerId);
  if (!t || t.lv >= DEF_MAX_LV) return false;
  if (needsBranch(t) && !branch) return false;
  const cost = upgradeCost(t.kind, t.lv);
  if (s.points < cost) return false;
  s.points -= cost;
  t.spent += cost;
  t.lv++;
  if (needsBranch({ ...t, lv: t.lv - 1 })) t.branch = branch;
  syncSoldiers(s, t);
  return true;
}

/** 売る(使った ポイントの 半分 もどる) */
export function sell(s: DefState, towerId: number): boolean {
  const i = s.towers.findIndex((x) => x.id === towerId);
  if (i < 0) return false;
  s.points += Math.floor(s.towers[i].spent / 2);
  s.towers.splice(i, 1);
  const gone = new Set(s.soldiers.filter((x) => x.tower === towerId).map((x) => x.id));
  s.soldiers = s.soldiers.filter((x) => !gone.has(x.id));
  for (const f of s.foes) if (gone.has(f.block)) f.block = 0;
  return true;
}

/** 足止めの 集合場所を 変える(範囲の 中の 道の 上) */
export function setRally(s: DefState, towerId: number, p: Pt): boolean {
  const t = s.towers.find((x) => x.id === towerId);
  if (!t || unitOf(t).perch) return false;
  const q = nearestOnPath(s, p);
  if (dist(q, slotPos(s, t.slot)) > RALLY_R || dist(q, p) > 1.2) return false;
  t.rally = q;
  homes(s, t);
  for (const m of s.soldiers) if (m.tower === t.id) releaseFoe(s, m);
  return true;
}

function releaseFoe(s: DefState, m: Soldier): void {
  for (const f of s.foes) if (f.block === m.id) f.block = 0;
  m.foe = 0;
}

function pushWave(s: DefState): void {
  s.wave++;
  let at = 0;
  const nl = s.lanes.length;
  let k = 0;
  for (const [kind, n, gap, lane] of s.waves[s.wave - 1]) {
    for (let i = 0; i < n; i++) {
      // 道が 何本か ある 時: 決めて いなければ 交代で(ボスは 0 の 道)
      const ln = lane ?? (DEF_FOES[kind]?.boss ? 0 : k++ % nl);
      s.queue.push({ kind, at, wave: s.wave, ...(ln ? { lane: ln } : {}) });
      at += gap;
    }
    at += 1.5;
  }
}

/** いま 次の WAVE を 呼べるか(はじめ・あいだ・敵が 出きった あと) */
export function canCall(s: DefState): boolean {
  if (s.wave >= s.waves.length) return false;
  return s.phase === 'ready' || (s.phase === 'wave' && !s.queue.length);
}
/** 早く 呼んだ 時の ボーナス(今 呼んだら) */
export function earlyBonus(s: DefState): number {
  if (!canCall(s) || s.wave === 0) return 0;
  if (s.phase === 'ready') return Number.isFinite(s.wait) ? Math.ceil(Math.max(0, s.wait)) * EARLY_PER_SEC : 0;
  return EARLY_MID;
}

/** 次の WAVE を 呼ぶ(早く 呼ぶと ボーナス。2026-12-09 企画者「早く 呼ぶと ボーナス」)。呼べなければ -1・呼べたら ボーナス */
export function startWave(s: DefState): number {
  if (!canCall(s)) return -1;
  const bonus = earlyBonus(s);
  s.points += bonus;
  pushWave(s);
  s.phase = 'wave';
  s.wait = Infinity;
  s.events.push({ kind: 'wave', wave: s.wave, bonus });
  return bonus;
}

/** 必殺技を 使う(待ち 時間が ある 時は false) */
export function useSkill(s: DefState, i: number, at: Pt): boolean {
  const k = DEF_SKILLS[i];
  if (!k || s.skillCd[i] > 0 || s.phase === 'won' || s.phase === 'lost') return false;
  if (k.id === 'thunder') {
    s.strikes.push({ x: at.x, y: at.y, t: 0.45 });
  } else {
    const q = nearestOnPath(s, at);
    if (dist(q, at) > 1.5) return false;
    for (let n = 0; n < 2; n++) {
      const hx = q.x + (n ? 0.25 : -0.25);
      s.soldiers.push({ id: s.nextId++, tower: 0, kind: 'slime', x: hx, y: q.y - 1.5, hx, hy: q.y, hp: 90, maxHp: 90, deadT: 0, foe: 0, cool: 0, life: 15 });
    }
    s.events.push({ kind: 'help', at: q });
  }
  s.skillCd[i] = k.cd;
  return true;
}

/** 真珠姫 などの 強化(いちばん 強い 1つ。重ならない) */
function buffAt(s: DefState, p: Pt, self?: Tower): number {
  let m = 1;
  for (const o of s.towers) {
    const u = unitOf(o);
    if (o === self || u.attack !== 'buff' || !u.buff) continue;
    const q = towerPos(s, o);
    if (q && dist(p, q) <= towerRange(o)) m = Math.max(m, u.buff + 0.05 * (o.lv - 1));
  }
  return m;
}

function hurt(s: DefState, f: Foe, u: DefUnit, dmg: number): void {
  const spec = DEF_FOES[f.kind];
  // 棺おけの 中は 当たらない
  if ((f.sealT ?? 0) > 0) return;
  let v = dmg * (flyNow(f) && u.antiAir ? u.antiAir : 1);
  // クサリ番犬: 拠点に 近い ほど 強く
  if (u.nearBase) {
    const L = s.lanes[f.lane ?? 0].total || 1;
    v *= 1 + u.nearBase * Math.max(0, Math.min(1, f.d / L));
  }
  const armor = (f.shredT ?? 0) > 0 ? Math.max(-0.3, spec.armor - (f.shred ?? 0)) : spec.armor;
  v *= 1 - (armor > 0 ? armor * (1 - (u.pierce ?? 0)) : armor);
  f.hp -= v;
  if (u.shred) {
    f.shred = Math.max((f.shredT ?? 0) > 0 ? f.shred ?? 0 : 0, u.shred.v);
    f.shredT = Math.max(f.shredT ?? 0, u.shred.sec);
  }
  if (u.ground && spec.fly) {
    if (!((f.groundT ?? 0) > 0)) s.events.push({ kind: 'grounded', at: foePos(s, f) });
    f.groundT = Math.max(f.groundT ?? 0, u.ground * (spec.boss ? 0.4 : 1));
  }
  if (u.push) pushBack(f, u.push);
  if (u.slow) {
    f.slowMul = Math.min(f.slowT > 0 ? f.slowMul : 1, u.slow.mul);
    f.slowT = Math.max(f.slowT, u.slow.sec);
  }
  if (u.stun && !spec.boss && s.rng() < u.stun.p) f.stunT = Math.max(f.stunT, u.stun.sec);
  if (u.stun && spec.boss && s.rng() < u.stun.p * 0.3) f.stunT = Math.max(f.stunT, u.stun.sec * 0.5); // ボスは 止まりにくい
  if (u.dot) {
    f.dotDps = Math.max(f.dotT > 0 ? f.dotDps : 0, u.dot.dps);
    f.dotT = Math.max(f.dotT, u.dot.sec);
  }
  // ワールド5
  if (u.bind && f.hp > 0) {
    const sec = u.bind * (spec.boss ? 0.35 : 1);
    if (!((f.bindT ?? 0) > 0)) s.events.push({ kind: 'bind', at: foePos(s, f) });
    f.bindT = Math.max(f.bindT ?? 0, sec);
    f.stunT = Math.max(f.stunT, sec);
  }
  if (u.weaken) {
    f.weak = Math.max((f.weakT ?? 0) > 0 ? f.weak ?? 0 : 0, u.weaken.v);
    f.weakT = Math.max(f.weakT ?? 0, u.weaken.sec);
  }
  if (u.execute && !spec.boss && f.hp > 0 && f.hp < f.maxHp * u.execute) {
    f.hp = 0;
    s.events.push({ kind: 'execute', at: foePos(s, f) });
  }
  if (u.seal && !spec.boss && f.hp > 0 && s.rng() < u.seal.p) {
    f.sealT = u.seal.sec;
    s.events.push({ kind: 'seal', at: foePos(s, f) });
  }
}
/** 棺おけの 中・ねらえない */
const hidden = (f: Foe) => (f.sealT ?? 0) > 0;
/** 置いた 金のカギの ⭐ の ふえ方(いちばん 大きい 1つ) */
function bountyOf(s: DefState): number {
  let b = 0;
  for (const t of s.towers) b = Math.max(b, unitOf(t).bounty ?? 0);
  return b;
}
/** ミラーゴースト: p から 撃った 弾を はね返す(いちばん 強い 1つ) */
function mirrorAt(s: DefState, p: Pt, self: Tower): number {
  let m = 0;
  for (const o of s.towers) {
    const u = unitOf(o);
    if (o === self || !u.mirror) continue;
    const q = towerPos(s, o);
    if (q && dist(p, q) <= towerRange(o)) m = Math.max(m, u.mirror + 0.05 * (o.lv - 1));
  }
  return m;
}

/** うしろへ 押し返す(ボスは 3割) */
function pushBack(f: Foe, m: number): void {
  f.d = Math.max(0, f.d - m * (DEF_FOES[f.kind].boss ? 0.3 : 1));
}

/** 遠くから 攻撃する モンスター */
function fire(s: DefState, t: Tower): boolean {
  const u = unitOf(t);
  if (u.attack === 'buff' || u.block) return false;
  // 道に いる 兵から 撃つ(やられて いる 間は 撃てない)
  const p = towerPos(s, t);
  if (!p) return false;
  const R = towerRange(t);
  // 投げる 種類は 地面の 敵 だけ ねらう(空の 敵には 当たらない ため)
  // 急降下(ゼンマイドリ)は 範囲の 外の 敵も ねらう
  // ナベマジョ: 範囲の 中の 仲間の 兵を 回復(敵が いなくても)
  let healed = false;
  if (u.heal) {
    for (const m of s.soldiers) {
      if (m.deadT > 0 || m.hp >= m.maxHp || dist(m, p) > R) continue;
      m.hp = Math.min(m.maxHp, m.hp + u.heal * lvAtk(t.lv));
      s.events.push({ kind: 'heal', at: { x: m.x, y: m.y } });
      healed = true;
    }
  }
  const near = s.foes.filter((f) => f.hp > 0 && !hidden(f) && (u.dive || dist(foePos(s, f), p) <= R) && !(u.lob && !u.bolt && flyNow(f)));
  if (!near.length) return healed;
  // いちばん 進んで いる 敵を ねらう(落雷は いちばん 体力の 多い 敵・ハタオバケは 飛ぶ 敵 から)
  const pool = u.ground && near.some((f) => flyNow(f)) ? near.filter((f) => flyNow(f)) : near;
  const target = u.strongest ? pool.reduce((a, b) => (b.hp > a.hp ? b : a)) : pool.reduce((a, b) => (foeLeft(s, b) < foeLeft(s, a) ? b : a));
  const tp = foePos(s, target);
  const dmg = u.atk * lvAtk(t.lv) * buffAt(s, p, t);
  if (u.lob) {
    // 投げる: 落ちる 時に 敵が いる 所を ねらう(止まって いる 敵は その 場所)
    const spec = DEF_FOES[target.kind];
    const still = target.block || target.stunT > 0;
    const at = still ? tp : pathAt(s, Math.min(s.lanes[target.lane ?? 0].total, target.d + spec.speed * (target.slowT > 0 ? target.slowMul : 1) * u.lob), target.lane ?? 0);
    s.lobs.push({ x: at.x, y: at.y, t: u.lob, unit: t.kind, u, dmg, lane: target.lane ?? 0, d: target.d });
    s.events.push({ kind: 'shot', tower: t.id, unit: t.kind, attack: u.attack, from: p, to: { x: at.x, y: at.y }, hits: [] });
    return true;
  }
  let hit: Foe[] = [target];
  // ハタオバケの 進化(巻きつき軍団): もう 1体
  if (u.ground && u.chain) {
    const more = pool.filter((f) => f !== target).sort((a, b) => foeLeft(s, a) - foeLeft(s, b))[0];
    if (more) hit.push(more);
  }
  if (u.attack === 'nova') hit = near;
  else if (u.attack === 'circle') hit = s.foes.filter((f) => f.hp > 0 && dist(foePos(s, f), tp) <= (u.area ?? 1));
  else if (u.attack === 'fan') {
    const a0 = Math.atan2(tp.y - p.y, tp.x - p.x);
    hit = near.filter((f) => {
      const q = foePos(s, f);
      const da = Math.abs(((Math.atan2(q.y - p.y, q.x - p.x) - a0 + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
      return da <= Math.PI / 4;
    });
  } else if (u.attack === 'line') {
    const dx = tp.x - p.x;
    const dy = tp.y - p.y;
    const L = Math.hypot(dx, dy) || 1;
    const far = R * 1.6;
    hit = s.foes.filter((f) => {
      if (f.hp <= 0) return false;
      const q = foePos(s, f);
      const along = ((q.x - p.x) * dx + (q.y - p.y) * dy) / L;
      const side = Math.abs((q.x - p.x) * dy - (q.y - p.y) * dx) / L;
      return along >= 0 && along <= far && side <= 0.45;
    });
  } else if (u.attack === 'chain') {
    hit = [target];
    let cur = target;
    for (let i = 0; i < (u.chain ?? 2); i++) {
      const cp = foePos(s, cur);
      const nx = s.foes.filter((f) => f.hp > 0 && !hit.includes(f) && dist(foePos(s, f), cp) <= (u.area ?? 1.5));
      if (!nx.length) break;
      cur = nx.reduce((a, b) => (dist(foePos(s, a), cp) <= dist(foePos(s, b), cp) ? a : b));
      hit.push(cur);
    }
  }
  if (u.attack !== 'single' || u.ground) hit = hit.filter((f) => !hidden(f));
  const pts = hit.map((f) => foePos(s, f));
  hit.forEach((f, i) => hurt(s, f, u, u.attack === 'chain' ? dmg * 0.8 ** i : dmg));
  // ミラーゴースト: 近くで 撃った 弾が はね返って もう 1体にも
  const mk = mirrorAt(s, p, t);
  if (mk > 0) {
    const used = new Set(hit);
    const extra = s.foes.filter((f) => f.hp > 0 && !hidden(f) && !used.has(f) && dist(foePos(s, f), tp) <= 2.6).sort((a, b) => dist(foePos(s, a), tp) - dist(foePos(s, b), tp))[0];
    if (extra) {
      const ep = foePos(s, extra);
      hurt(s, extra, { ...u, push: undefined, gather: undefined, seal: undefined }, dmg * mk);
      s.events.push({ kind: 'mirror', at: tp, from: tp, to: ep });
    }
  }
  // ツムジ: 当たった 敵を ねらった 敵の 所へ 引きよせる(同じ 道だけ)
  if (u.gather) {
    for (const f of hit) {
      if (f === target || (f.lane ?? 0) !== (target.lane ?? 0)) continue;
      const g = u.gather * (DEF_FOES[f.kind].boss ? 0.3 : 1);
      f.d += Math.max(-g, Math.min(g, target.d - f.d));
    }
  }
  s.events.push({ kind: 'shot', tower: t.id, unit: t.kind, attack: u.attack, from: p, to: tp, hits: pts });
  return true;
}

/** 兵(足止め)の 動き */
function stepSoldiers(s: DefState, dt: number): void {
  const towerOf = new Map(s.towers.map((t) => [t.id, t]));
  for (const m of s.soldiers) {
    if (m.life !== undefined) m.life -= dt;
    if (m.deadT > 0) {
      m.deadT -= dt;
      if (m.deadT <= 0) {
        m.hp = m.maxHp;
        m.x = m.hx;
        m.y = m.hy;
      }
      continue;
    }
    const t = towerOf.get(m.tower);
    const u = t ? unitOf(t) : DEF_UNITS.slime;
    const lvl = t ? t.lv : 1;
    let foe = m.foe ? s.foes.find((f) => f.id === m.foe && f.hp > 0) : undefined;
    if (!guardOf(u).melee) {
      // 遠距離: 集合場所に 立つ。ぶつかった 敵は 止める(たたかない。撃つ のは fire)
      if (!foe || dist(foePos(s, foe), m) > 0.6) {
        if (foe && foe.block === m.id) foe.block = 0;
        foe = undefined;
        m.foe = 0;
        const hit = s.foes.find((f) => f.hp > 0 && !hidden(f) && !f.block && !flyNow(f) && dist(foePos(s, f), m) <= 0.45);
        if (hit) {
          hit.block = m.id;
          m.foe = hit.id;
        }
      }
      const d = dist({ x: m.hx, y: m.hy }, m);
      if (d > 0.02) {
        const k = Math.min(1, (2.6 * dt) / d);
        m.x += (m.hx - m.x) * k;
        m.y += (m.hy - m.y) * k;
      }
      continue;
    }
    // 集合場所から 遠く 行かない
    if (foe && dist(foePos(s, foe), { x: m.hx, y: m.hy }) > 1.6) foe = undefined;
    if (!foe) {
      m.foe = 0;
      const home = { x: m.hx, y: m.hy };
      const cand = s.foes.filter((f) => f.hp > 0 && !hidden(f) && !flyNow(f) && dist(foePos(s, f), home) <= 1.3);
      if (cand.length) {
        const free = cand.filter((f) => !f.block);
        foe = (free.length ? free : cand).reduce((a, b) => (foeLeft(s, b) < foeLeft(s, a) ? b : a));
        m.foe = foe.id;
        if (!foe.block) foe.block = m.id;
      }
    }
    const goal = foe ? foePos(s, foe) : { x: m.hx, y: m.hy };
    const d = dist(goal, m);
    const stop = foe ? 0.38 : 0.02;
    if (d > stop) {
      const k = Math.min(1, (2.6 * dt) / d);
      m.x += (goal.x - m.x) * k;
      m.y += (goal.y - m.y) * k;
    }
    m.cool -= dt;
    if (foe && d < 0.55 && m.cool <= 0) {
      m.cool = u.every;
      const dmg = u.atk * lvAtk(lvl) * buffAt(s, m);
      // カラッポ兵: ねらった 敵と その うしろ(同じ 道)を まとめて 突く
      const targets = u.charge
        ? s.foes.filter((f) => f.hp > 0 && !flyNow(f) && (f.lane ?? 0) === (foe!.lane ?? 0) && f.d <= foe!.d + 0.2 && f.d >= foe!.d - u.charge!)
        : u.attack === 'circle' || u.attack === 'fan' ? s.foes.filter((f) => f.hp > 0 && !flyNow(f) && dist(foePos(s, f), goal) <= (u.area ?? 0.9)) : [foe];
      for (const f of targets) hurt(s, f, u, dmg);
      s.events.push({ kind: 'melee', at: goal, unit: m.kind, by: m.id });
    }
  }
  // おたすけの 時間ぎれ
  for (const m of s.soldiers) if (m.life !== undefined && m.life <= 0) releaseFoe(s, m);
  s.soldiers = s.soldiers.filter((m) => m.life === undefined || m.life > 0);
}

/** dt 秒 進める */
export function stepDefense(s: DefState, dt: number): void {
  if (s.phase === 'won' || s.phase === 'lost') return;
  s.t += dt;
  s.skillCd = s.skillCd.map((v) => Math.max(0, v - dt));
  if (s.phase === 'ready' && s.wait !== Infinity) {
    s.wait -= dt;
    if (s.wait <= 0) {
      s.wait = 0;
      startWave(s);
    }
  }
  // 敵を 出す
  for (const q of s.queue) q.at -= dt;
  while (s.queue.length && s.queue[0].at <= 0) {
    const q = s.queue.shift()!;
    const spec = DEF_FOES[q.kind];
    const hp = Math.round(spec.hp * waveHp(q.wave) * (s.map.hpMul ?? 1));
    s.foes.push({ id: s.nextId++, kind: q.kind, hp, maxHp: hp, d: 0, slowMul: 1, slowT: 0, stunT: 0, dotDps: 0, dotT: 0, block: 0, cool: 0, ...(q.lane ? { lane: q.lane } : {}) });
  }
  // カミナリ
  for (const k of s.strikes) {
    k.t -= dt;
    if (k.t <= 0) {
      const dmg = thunderDmg(Math.max(1, s.wave));
      for (const f of s.foes) {
        if (f.hp > 0 && dist(foePos(s, f), k) <= THUNDER_R) f.hp -= dmg * (1 - DEF_FOES[f.kind].armor * 0.5);
      }
      s.events.push({ kind: 'thunder', at: { x: k.x, y: k.y } });
    }
  }
  s.strikes = s.strikes.filter((k) => k.t > 0);
  // 投げた 物が 落ちる(空の 敵には 当たらない)
  for (const b of s.lobs) {
    b.t -= dt;
    if (b.t <= 0) {
      const area = b.u.area ?? 1;
      const hit = s.foes.filter((f) => f.hp > 0 && (b.u.bolt || !flyNow(f)) && dist(foePos(s, f), b) <= area);
      for (const f of hit) hurt(s, f, b.u, b.dmg);
      s.events.push({ kind: 'boom', unit: b.unit, at: { x: b.x, y: b.y }, hits: hit.map((f) => foePos(s, f)), area });
      // ロウソクマン: 落ちた 道が 燃える
      if (b.u.fire) s.fires.push({ x: b.x, y: b.y, r: b.u.fire.r, dps: b.u.fire.dps * (b.dmg / b.u.atk), t: b.u.fire.sec, lane: b.lane ?? 0, d: b.d ?? 0 });
    }
  }
  s.lobs = s.lobs.filter((b) => b.t > 0);
  // 燃えて いる 道: 上を 通る 地面の 敵が 痛い
  for (const fz of s.fires) {
    fz.t -= dt;
    for (const f of s.foes) if (f.hp > 0 && !hidden(f) && !flyNow(f) && dist(foePos(s, f), fz) <= fz.r) f.hp -= fz.dps * dt * (1 - Math.max(0, DEF_FOES[f.kind].armor) * 0.5);
  }
  s.fires = s.fires.filter((fz) => fz.t > 0);
  stepSoldiers(s, dt);
  const soldierById = new Map(s.soldiers.map((m) => [m.id, m]));
  // 敵が 進む・毒・足止めの 兵と 戦う
  for (const f of s.foes) {
    const spec = DEF_FOES[f.kind];
    if (f.dotT > 0) {
      f.hp -= f.dotDps * dt;
      f.dotT -= dt;
    }
    if (f.slowT > 0) f.slowT -= dt;
    if ((f.shredT ?? 0) > 0) f.shredT! -= dt;
    if ((f.groundT ?? 0) > 0) f.groundT! -= dt;
    if ((f.weakT ?? 0) > 0) f.weakT! -= dt;
    if ((f.bindT ?? 0) > 0) f.bindT! -= dt;
    if ((f.sealT ?? 0) > 0) {
      // 棺おけの 中: 動かない
      f.sealT! -= dt;
      if (f.block) f.block = 0;
      continue;
    }
    f.cool -= dt;
    const m = f.block ? soldierById.get(f.block) : undefined;
    if (f.block && (!m || m.deadT > 0 || m.foe !== f.id)) f.block = 0;
    if (f.stunT > 0) {
      f.stunT -= dt;
      continue;
    }
    if (m && f.block && dist(m, foePos(s, f)) < 0.6) {
      // 止められて いる: 兵を たたく
      if (f.cool <= 0 && spec.atk > 0) {
        f.cool = spec.every;
        m.hp -= spec.atk * waveHp(s.wave) * ((f.weakT ?? 0) > 0 ? 1 - (f.weak ?? 0) : 1);
        s.events.push({ kind: 'foeHit', foe: f.id, at: { x: m.x, y: m.y } });
        const t = s.towers.find((x) => x.id === m.tower);
        const tu = t ? unitOf(t) : undefined;
        // タテモン: たたかれた 分を やり返す
        if (tu?.counter) {
          f.hp -= spec.atk * waveHp(s.wave) * tu.counter * lvAtk(t!.lv);
          s.events.push({ kind: 'counter', unit: t!.kind, at: { x: m.x, y: m.y }, to: foePos(s, f) });
        }
        if (m.hp <= 0) {
          // フーセンブタ: やられると 破裂して まわりの 敵に ダメージ・ふっとばす
          if (tu?.burst) {
            const b = tu.burst;
            const dmg = tu.atk * lvAtk(t!.lv) * b.k;
            for (const o of s.foes) {
              if (o.hp > 0 && !flyNow(o) && dist(foePos(s, o), m) <= b.area) {
                o.hp -= dmg * (1 - DEF_FOES[o.kind].armor);
                pushBack(o, b.push);
              }
            }
            s.events.push({ kind: 'burst', unit: t!.kind, at: { x: m.x, y: m.y }, area: b.area });
          }
          m.deadT = m.life !== undefined ? 0.001 : (t ? unitOf(t).block?.respawn : 8) ?? 8;
          if (m.life !== undefined) m.life = 0;
          s.events.push({ kind: 'soldierDown', at: { x: m.x, y: m.y } });
          releaseFoe(s, m);
        }
      }
      continue;
    }
    f.d += spec.speed * (f.slowT > 0 ? f.slowMul : 1) * dt;
  }
  s.soldiers = s.soldiers.filter((m) => m.life === undefined || m.life > 0);
  // モンスターの 攻撃
  for (const t of s.towers) {
    t.cool -= dt;
    if (t.cool <= 0 && fire(s, t)) t.cool = unitOf(t).every;
  }
  // 倒れた・拠点に 入った
  for (const f of s.foes) {
    const spec = DEF_FOES[f.kind];
    if (f.hp <= 0) {
      // 金のカギ: 置いて いる 間 ⭐ が ふえる
      const pts = Math.round(spec.pts * (1 + bountyOf(s)));
      s.points += pts;
      s.kills++;
      s.events.push({ kind: 'kill', foe: f.kind, at: foePos(s, f), pts });
    } else if (foeLeft(s, f) <= 0) {
      s.baseHp = Math.max(0, s.baseHp - spec.leak);
      s.events.push({ kind: 'leak', foe: f.kind, dmg: spec.leak });
    }
  }
  const gone = new Set(s.foes.filter((f) => f.hp <= 0 || foeLeft(s, f) <= 0).map((f) => f.id));
  if (gone.size) {
    s.foes = s.foes.filter((f) => !gone.has(f.id));
    for (const m of s.soldiers) if (gone.has(m.foe)) m.foe = 0;
  }
  if (s.baseHp <= 0) {
    s.phase = 'lost';
    s.events.push({ kind: 'lost' });
    return;
  }
  if (s.phase === 'wave' && !s.queue.length && !s.foes.length) {
    s.points += WAVE_BONUS;
    s.events.push({ kind: 'waveClear', wave: s.wave, bonus: WAVE_BONUS });
    if (s.wave >= s.waves.length) {
      s.phase = 'won';
      s.events.push({ kind: 'won' });
    } else {
      s.phase = 'ready';
      s.wait = WAVE_GAP;
    }
  }
}

/** クリアの ごほうび(冒険の コイン。はじめて 3,000・2回め から 500)【仮】 */
export const defReward = (clearsBefore: number) => (clearsBefore > 0 ? 500 : 3000);
