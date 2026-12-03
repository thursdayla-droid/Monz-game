import type { SpeciesId } from './species';

import { mulberry32, type Rng } from './rng';

/**
 * ステータス(企画者仕様 Ver.1 → 2026-10-20 変更: 小数をやめて整数にする)。Phaserに依存しない。
 * 通常ステータス5種(HP・パワー・タフネス・スピード・テクニック)と、愛。
 */
export const STAT_KEYS = ['hp', 'power', 'tough', 'speed', 'tech'] as const;
export type StatKey = (typeof STAT_KEYS)[number];
export type StatBlock = Record<StatKey, number>;

export const STAT_LABELS: Record<StatKey, string> = {
  hp: 'HP',
  power: 'パワー',
  tough: 'タフネス',
  speed: 'スピード',
  tech: 'テクニック',
};

/** 企画者決定(2026-10-20): レベルが1上がるごとに、自動でランダムに合計3、自由に振り分けるポイント1 */
export const AUTO_GROWTH_PER_LEVEL = 3;
export const FREE_POINTS_PER_LEVEL = 1;
/** 企画者決定(2026-10-20): 通常ステータスの最大は150(ゲージも150でいっぱい) */
export const STAT_MAX = 150;

export const zeroStats = (): StatBlock => ({ hp: 0, power: 0, tough: 0, speed: 0, tech: 0 });

/**
 * キャラクターごとの初期ステータスと、自動成長の「入りやすさ」。
 * 自動成長の3ポイントは、1ポイントずつランダムに、入りやすさの割合で入る(得意な能力ほど伸びやすい)。
 * 【仮】BUNKは企画者の仮の設定(2026-10-20)。入りやすさは、以前の成長率(0.6・0.9・0.8・0.3・0.4)の割合のまま。
 */
export const SPECIES_STATS: Partial<Record<SpeciesId, { base: StatBlock; weight: StatBlock }>> = {
  bunk: {
    base: { hp: 10, power: 8, tough: 8, speed: 4, tech: 5 },
    weight: { hp: 6, power: 9, tough: 8, speed: 3, tech: 4 },
  },
  // 2026-11-03 企画者「はじめのステータスと育ちやすさは考えてください」→ Claude の案【仮】。
  // BUNK と同じく、はじめの合計35・入りやすさの合計30。得意なものを高く、苦手なものを低く(docs/TECHS_ALL_DRAFT.md の種族の性格に合わせた)
  /** MOFU: 回復・守り。HPが高く、ねばる */
  mofu: { base: { hp: 12, power: 5, tough: 8, speed: 4, tech: 6 }, weight: { hp: 9, power: 3, tough: 8, speed: 4, tech: 6 } },
  /** ZIPP: 速さ。いちばん速いが、打たれ弱い */
  zipp: { base: { hp: 8, power: 6, tough: 5, speed: 10, tech: 6 }, weight: { hp: 5, power: 5, tough: 4, speed: 9, tech: 7 } },
  /** PUNI: 弾力・吸収。HPがいちばん高い */
  puni: { base: { hp: 13, power: 6, tough: 6, speed: 5, tech: 5 }, weight: { hp: 10, power: 5, tough: 5, speed: 4, tech: 6 } },
  /** KLAK: 罠・ねらい。テクニックが高く、かたさも少しある */
  klak: { base: { hp: 8, power: 7, tough: 7, speed: 5, tech: 8 }, weight: { hp: 5, power: 6, tough: 6, speed: 5, tech: 8 } },
  /** RIOT: 暴れる力。パワーがいちばん高いが、かたさは低い */
  riot: { base: { hp: 8, power: 10, tough: 5, speed: 7, tech: 5 }, weight: { hp: 5, power: 10, tough: 4, speed: 7, tech: 4 } },
  /** SNEK: 速さ・毒。速くて、テクニック(追加効果)も高い */
  snek: { base: { hp: 7, power: 7, tough: 6, speed: 8, tech: 7 }, weight: { hp: 5, power: 6, tough: 4, speed: 8, tech: 7 } },
  /** GRIT: 重い守り。かたくてHPも高いが、とても遅い */
  grit: { base: { hp: 11, power: 7, tough: 11, speed: 2, tech: 4 }, weight: { hp: 7, power: 7, tough: 10, speed: 2, tech: 4 } },
  /** VYBE: 雷・妨害。テクニックが高く、速さもある */
  vybe: { base: { hp: 7, power: 7, tough: 6, speed: 7, tech: 8 }, weight: { hp: 5, power: 6, tough: 5, speed: 6, tech: 8 } },
  /** SHELLZ: 甲羅。いちばんかたいが、遅い */
  shellz: { base: { hp: 10, power: 6, tough: 12, speed: 3, tech: 4 }, weight: { hp: 7, power: 5, tough: 11, speed: 2, tech: 5 } },
};

/** 決まっていないMONZは、5種に同じだけ(仮) */
const FALLBACK = { base: { hp: 6, power: 6, tough: 6, speed: 6, tech: 6 }, weight: { hp: 1, power: 1, tough: 1, speed: 1, tech: 1 } };

/** CROWNIE は BUNK と 同じ 性能(2026-11-06 企画者「バンクの技と性能をほぼ一緒で」) */
export const speciesStats = (species: SpeciesId) => SPECIES_STATS[species === 'crownie' ? 'bunk' : species] ?? FALLBACK;

export const addStats = (a: StatBlock, b: StatBlock): StatBlock => Object.fromEntries(STAT_KEYS.map((k) => [k, a[k] + b[k]])) as StatBlock;

/**
 * レベルアップ1回ぶんの自動成長(合計3を、入りやすさの割合でランダムに)。
 * now: 今のステータス。最大(150)の能力には入らず、ほかに回る(全部最大なら増えない)。
 */
export function rollAutoGrowth(species: SpeciesId, rng: Rng, now?: StatBlock): StatBlock {
  const w = speciesStats(species).weight;
  const out = zeroStats();
  for (let i = 0; i < AUTO_GROWTH_PER_LEVEL; i++) {
    const room = (k: StatKey) => (now ? now[k] + out[k] < STAT_MAX : true);
    const total = STAT_KEYS.reduce((s, k) => s + (room(k) ? w[k] : 0), 0);
    const r0 = rng();
    if (total <= 0) continue;
    let r = r0 * total;
    const k = STAT_KEYS.find((key) => room(key) && (r -= w[key]) < 0) ?? STAT_KEYS.filter(room).pop()!;
    out[k]++;
  }
  return out;
}

/** そのMONZの、そのレベルに上がったときの乱数(MONZの番号とレベルから決まる。同じなら同じ結果になる) */
export function levelUpRng(uid: string, level: number): Rng {
  let h = 2166136261;
  for (const c of `${uid}:${level}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return mulberry32(h >>> 0);
}

/** Lv.level までの自動成長の合計(Lv.2〜Lv.level に上がったぶん) */
export function autoGrowthAt(species: SpeciesId, uid: string, level: number): StatBlock {
  let sum = zeroStats();
  const base = speciesStats(species).base;
  for (let lv = 2; lv <= level; lv++) sum = addStats(sum, rollAutoGrowth(species, levelUpRng(uid, lv), addStats(base, sum)));
  return sum;
}

/**
 * 愛【確定】: レベルでは上がらず、お世話で育つ。自由ポイントは振り分けられない。
 * 企画者決定(2026-10-21「あまり簡単に上げたくない」): ごはん1回で +0.5。
 * お腹のゲージ(見えない。10目もり、1時間に1へる、ごはんで2もどる)が 8 以下のとき(2目もり ぜんぶ食べられるとき)だけ増える。
 * なでると +0.2(2026-10-21 変更)。なでるのゲージが 9 以下(1目もり もどせるとき)だけ。1日の上限はない(ゲージが上限のかわり)。画面には整数(切り捨て)で出す。
 * へる(企画者決定 2026-10-21): お腹のゲージが 0 のまま2時間で −0.1。なでるのゲージが 0 のまま2時間でも −0.1(両方なら −0.2)。0 より下にはならない。
 */
export const LOVE_RULES = {
  // 企画者決定(2026-10-22): 愛は0から(前は20)
  initial: 0,
  max: 100,
  feed: 0.5,
  pet: 0.2,
  /** このなでるのゲージ以下のときだけ、なでると愛が増える(0.9 = 9/10) */
  petAtMost: 0.9,
  /** このお腹のぐあい以下のときのごはんだけ、愛が増える(full: 1=満腹。0.8 = ゲージ 8/10) */
  feedAtMost: 0.8,
  /** ゲージが 0 のまま、この秒数たつごとに neglect だけへる */
  neglectSec: 7200,
  neglect: 0.1,
} as const;

/** 画面に出す愛(0.5 きざみで持っているのを、整数に切り捨てて出す) */
export const shownLove = (love: number): number => Math.floor(love + 1e-9);

/** 育てたステータスの元データ(セーブデータに入っている分け方) */
export interface StatSource {
  species: SpeciesId;
  auto: StatBlock;
  alloc: StatBlock;
  love: number;
}

/** 今のステータス = 初期値 + 自動成長 + 自由振り分け(保存はせず、使うたびに計算する) */
export const currentStats = (m: StatSource): StatBlock => addStats(addStats(speciesStats(m.species).base, m.auto), m.alloc);

/** ゲームモード【確定】: CPUバトル・ソロ冒険はそのまま。オンライン対戦・MOBAは補正(方法は未確定)。協力ダンジョンは未定 */
export type GameMode = 'cpuBattle' | 'adventure' | 'online' | 'moba' | 'coop';

/**
 * そのモードで使う強さ。元データは変えない(毎回ここで計算する)。
 * 【未確定】オンライン・MOBA・協力ダンジョンの補正方法が決まったら、ここに入れる。今は補正なし。
 */
export function statsForMode(m: StatSource, _mode: GameMode): { stats: StatBlock; love: number } {
  return { stats: currentStats(m), love: m.love };
}

/**
 * 愛の特殊能力(踏みとどまる・復活する)の判定。1回の試合・冒険につき uses 回まで。
 * 【未確定】確率の式は企画者が決める(chance に渡す)。rng は試合ごとの種から作った乱数(あとで再現できる)。
 */
export function tryLoveSave(love: number, used: number, rng: () => number, chance: (love: number) => number, uses = 1): boolean {
  if (used >= uses) return false;
  return rng() < Math.max(0, Math.min(1, chance(love)));
}

/** オンライン対戦の レベル(2026-12-03 企画者「レベルは 同じに そろえる」)【仮：Lv.50】 */
export const ONLINE_LEVEL = 50;

/**
 * オンライン対戦の 強さ: 2人とも Lv.50 に そろえる【仮】。自動成長は その MONZ の Lv.50 までの ぶん、
 * 自由ポイント(49)は 今の 振り分けの 割合の まま(まだ 振って いなければ 5つに 同じだけ)
 */
export function onlineStats(m: StatSource & { uid: string }, level = ONLINE_LEVEL): StatBlock {
  const free = (level - 1) * FREE_POINTS_PER_LEVEL;
  const total = STAT_KEYS.reduce((n, k) => n + Math.max(0, m.alloc[k]), 0);
  const share = (k: StatKey) => (total > 0 ? Math.max(0, m.alloc[k]) / total : 1 / STAT_KEYS.length);
  // 割合で 分けて、はしたは 大きい 順に 1つずつ
  const raw = STAT_KEYS.map((k) => ({ k, v: free * share(k) }));
  const alloc = zeroStats();
  for (const r of raw) alloc[r.k] = Math.floor(r.v);
  let left = free - STAT_KEYS.reduce((n, k) => n + alloc[k], 0);
  for (const r of [...raw].sort((a, b) => (b.v % 1) - (a.v % 1))) if (left-- > 0) alloc[r.k]++;
  const out = addStats(addStats(speciesStats(m.species).base, autoGrowthAt(m.species, m.uid, level)), alloc);
  for (const k of STAT_KEYS) out[k] = Math.min(STAT_MAX, out[k]);
  return out;
}
