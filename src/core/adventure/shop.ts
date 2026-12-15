/**
 * 冒険の 街の 装備屋と ガチャ(2026-11-30 企画者)。Phaser に 依存しない。
 * - 装備屋: 武器・防具・道具を MONZ コインで 買う。いつも D ランク。10階の ボスを 倒すと 下位 2種目が 増える(shopStock)
 * - ガチャ: 武器 と 装備(頭・体・お守り)。課金の ジェム だけで 回す。A・S は ガチャか ドロップ だけ
 * 値段・確率は【仮】
 */
import type { Rng } from '../rng';
import type { AdvItem, GearSlot, Rank, UseKind } from './sim';
import { BODY_LIST, CHARM_LIST, GACHA_WEAPONS, HEAD_LIST, WEAPON_LIST } from '../rpg/roles';

/** 店の 品物 */
export type ShopItem =
  | { kind: 'weapon'; name: string; price: number }
  | { kind: 'armor'; slot: Exclude<GearSlot, 'weapon'>; price: number; name?: string }
  | { kind: 'use'; use: UseKind; price: number; gem?: boolean };

export const SHOP = {
  /** 武器の 値段(下から 1・2・3・4番め)【仮】 */
  weaponPrice: [150, 300, 600, 1200],
  /** 防具の 値段(頭・体・お守り)【仮】 */
  armorPrice: 200,
  /** 下から 3番目の 頭・体(騎士の かぶと・騎士の 鎧)。2026-12-04 企画者「騎士セットは 2,000 ずつ」 */
  armorPrice3: 2000,
  /** 下から 4番目の 頭・体(黒鉄の かぶと・黒鉄の 鎧)【仮】(2026-12-07 ワールド3 クリアで 店に 出る) */
  armorPrice4: 4000,
  /** 2026-12-01 強く なる アイテム 4種【仮】。よみがえりの葉は ジェム(leafGem) */
  usePrice: { berry: 20, potion: 60, kit: 150, candy: 80, cookie: 80, drink: 80, gum: 80, leaf: 0, link: 100, job: 0 } as Record<UseKind, number>,
  /** よみがえりの葉 1こ の ジェム【仮】(2026-12-01 企画者「有料ジェムで」) */
  /** 2026-12-05 企画者「よみがえりの葉は ショップで ジェムで 常に 買える。100ジェム」 */
  leafGem: 100,
  /** 職業変更手形(2026-12-05 企画者「1000 ジェム」) */
  jobGem: 1000,
  /** 倒れた 時の その場で 復活(ジェム)【仮】(2026-12-01 企画者「復活(有料ジェム)」) */
  reviveGem: 50,
  /** 持ち物・倉庫の 枠を 10 ふやす ジェム(2026-12-03 企画者「持ち物の 枠 10 増やすのに 100ジェム・倉庫も 100ジェム」) */
  bagGem: 100,
  boxGem: 100,
  /** 買える 武器の 数: はじめ 2・Lv30 で 3・Lv50 で 4(いちばん 上の 武器は 店に ない) */
  weaponCount: (level: number) => (level >= 50 ? 4 : level >= 30 ? 3 : 2),
  /** 店の ランクの 出やすさ(D・C・B)。Lv が 上がると 少し 良く なる【仮】 */
  rankOdds: (level: number): [number, number, number] => (level >= 50 ? [40, 40, 20] : level >= 30 ? [50, 35, 15] : [60, 32, 8]),
  /** ガチャ 1回の ジェム【仮】 */
  gachaCost: 100,
  /** ガチャの ランクの 出やすさ(D・C・B・A・S)【仮】 */
  gachaOdds: [30, 30, 25, 11, 4],
  /** ガチャ だけの 物が 出る 割合(2026-12-02 企画者「紅蓮と 黒影は 出にくく。3%ずつ ぐらい」)【仮】 */
  gachaFire: 0.03,
  gachaDark: 0.03,
  /** 10連(2026-12-02 企画者)。ジェムは 10回 ぶん【仮】 */
  gachaTen: 10,
  /** 売る 値段(2026-12-01 企画者「装備屋で いらない 装備や アイテムを 売れる ように」)【仮】: 装備は ランクで・道具は 買う 値段の 半分 */
  sellGear: { D: 40, C: 80, B: 150, A: 300, S: 600 } as Record<Rank, number>,
  sellUseRate: 0.5,
};

/** 1つ 売った 時の コイン */
export function sellPrice(it: AdvItem): number {
  if (it.kind === 'gear') return SHOP.sellGear[it.rank];
  // ジェムで 買う 物は 売れない
  if (it.use === 'leaf' || it.use === 'job') return 0;
  return Math.floor(SHOP.usePrice[it.use ?? 'berry'] * SHOP.sellUseRate);
}

const ARMOR: Exclude<GearSlot, 'weapon'>[] = ['head', 'armor', 'charm'];

/**
 * 店の 品ぞろえ。weapons = その キャラが 持てる 武器(ロールの 順。全部 持てる キャラは 全ロール)。
 * opened = 10階の ボスを 倒した か
 * - 倒す まで(2026-12-02 企画者「下位 1種の 武器だけ・装備は 目出し帽と セットアップ・アイテムは 木の実だけ」)
 * - 倒したら(2026-12-02 企画者「武器・装備は 下位 2種目の ランクD・アイテムは ポーションと ちからのあめ を 増やす」)
 * お守り・ほかの アイテム・よみがえりの葉は まだ 売らない【仮】。level は 今は 使わない
 */
/**
 * opened = 10 の ボスを 倒した・opened2 = 20 の ボスを 倒した(2026-12-04 企画者「ステージ 20 クリアしたら 街の アイテムショップも 更新。
 * 武器、装備は 下位 3種類の ランク D、ドリンク とかも 出して。救急箱は まだ 出さないで」)
 */
/** opened3 = 30 の ボスを 倒した(2026-12-07 企画者「ワールド3 クリアしたら ショップも 更新。下位 4個めまで。ランク D」) */
/** soul = ソウルシードを おぼえた(リンクベリーを 一度 拾った)。2026-12-15 企画者「ソウルシード ゲットしたら、装備屋で 買える ように」→ リンクベリーを 売る */
export function shopStock(_level: number, weapons: string[], opened = true, opened2 = false, opened3 = false, soul = false): ShopItem[] {
  const n = opened3 ? 4 : opened2 ? 3 : opened ? 2 : 1;
  const armorPrice = (i: number) => (i >= 3 ? SHOP.armorPrice4 : i >= 2 ? SHOP.armorPrice3 : SHOP.armorPrice);
  const lists = Object.values(WEAPON_LIST).filter((l) => l.some((w) => weapons.includes(w)));
  const seen = new Set<string>();
  const out: ShopItem[] = [];
  for (const l of lists)
    for (const [i, w] of l.slice(0, n).entries())
      if (!seen.has(w)) {
        seen.add(w);
        out.push({ kind: 'weapon', name: w, price: SHOP.weaponPrice[i] });
      }
  for (const [i, h] of HEAD_LIST.slice(0, n).entries()) out.push({ kind: 'armor', slot: 'head', price: armorPrice(i), name: h });
  for (const [i, h] of BODY_LIST.slice(0, n).entries()) out.push({ kind: 'armor', slot: 'armor', price: armorPrice(i), name: h });
  out.push({ kind: 'use', use: 'berry', price: SHOP.usePrice.berry });
  if (opened) for (const u of ['potion', 'candy'] as const) out.push({ kind: 'use', use: u, price: SHOP.usePrice[u] });
  if (opened2) for (const u of ['cookie', 'drink', 'gum'] as const) out.push({ kind: 'use', use: u, price: SHOP.usePrice[u] });
  if (soul) out.push({ kind: 'use', use: 'link', price: SHOP.usePrice.link });
  // よみがえりの葉: いつでも ジェムで(2026-12-05 企画者)
  out.push({ kind: 'use', use: 'leaf', price: SHOP.leafGem, gem: true });
  // 職業変更手形: いつでも 1000 ジェム(2026-12-05 企画者)
  out.push({ kind: 'use', use: 'job', price: SHOP.jobGem, gem: true });
  return out;
}

/**
 * 海底の 商人の 露店(2026-12-04 企画者「露天を 出して、リンクベリーと 装備を 買える」)。
 * リンクベリー ＋ 装備 3つ(武器・頭・体。ランク C か B。その ロールの 下から 2〜3番めの 武器)。値段は【仮】
 */
export const STALL_PRICE = { C: 500, B: 1200 } as Record<Rank, number>;
export type StallItem = { item: AdvItem; price: number };
export function stallStock(rng: Rng, weapons: string[]): StallItem[] {
  const rank = (): Rank => (rng() < 0.7 ? 'C' : 'B');
  const one = <T,>(l: readonly T[]): T => l[Math.floor(rng() * l.length)];
  // 2026-12-04 企画者「商人、きのみと ポーションも 売ろう」(値段は 街の 店と 同じ)
  const out: StallItem[] = (['link', 'berry', 'potion'] as const).map((use) => ({ item: { kind: 'herb', use }, price: SHOP.usePrice[use] }));
  const lists = Object.values(WEAPON_LIST).filter((l) => l.some((w) => weapons.includes(w)));
  if (lists.length) {
    const r = rank();
    out.push({ item: { kind: 'gear', slot: 'weapon', rank: r, name: one(one(lists).slice(1, 3)) }, price: STALL_PRICE[r] });
  }
  for (const slot of ['head', 'armor'] as const) {
    const r = rank();
    out.push({ item: { kind: 'gear', slot, rank: r, name: one((slot === 'head' ? HEAD_LIST : BODY_LIST).slice(1, 3)) }, price: STALL_PRICE[r] });
  }
  return out;
}

const pick = <T,>(rng: Rng, list: readonly T[], weights: readonly number[]): T => {
  const sum = weights.reduce((a, b) => a + b, 0);
  let r = rng() * sum;
  for (let i = 0; i < list.length; i++) {
    r -= weights[i];
    if (r < 0) return list[i];
  }
  return list[list.length - 1];
};

/** 店で 買った 物(2026-12-02 企画者「ショップに 売ってる 装備は D ランク」→ いつも D) */
export function buyItem(_rng: Rng, _level: number, it: ShopItem): AdvItem {
  if (it.kind === 'use') return { kind: 'herb', use: it.use };
  const rank: Rank = 'D';
  if (it.kind === 'weapon') return { kind: 'gear', slot: 'weapon', rank, name: it.name };
  return { kind: 'gear', slot: it.slot, rank, ...(it.name ? { name: it.name } : {}) };
}

/**
 * ガチャ 1回。weapon = 武器ガチャ・gear = 装備ガチャ(頭・体・お守り)。
 * 2026-12-02 企画者「7種類は ダメで 下から 3番目から 7番目の 武器・装備が 出る」→ 下の 2つは 出ない。
 * 6番目 = 紅蓮(gachaFire)・7番目 = 黒影(gachaDark)【仮】、のこりは 3〜5番目
 */
export function gachaPull(rng: Rng, kind: 'weapon' | 'gear', weapons: string[], special: string[]): AdvItem {
  const rank = pick<Rank>(rng, ['D', 'C', 'B', 'A', 'S'], SHOP.gachaOdds);
  const one = <T,>(l: readonly T[]): T => l[Math.floor(rng() * l.length)];
  if (kind === 'gear') {
    const slot = one(ARMOR);
    const list = slot === 'head' ? HEAD_LIST : slot === 'armor' ? BODY_LIST : CHARM_LIST;
    const r = rng();
    return { kind: 'gear', slot, rank, name: r < SHOP.gachaFire ? list[5] : r < SHOP.gachaFire + SHOP.gachaDark ? list[6] : one(list.slice(2, 5)) };
  }
  const low = new Set(Object.values(WEAPON_LIST).flatMap((l) => l.slice(0, 2)));
  const r = rng();
  const fire = special.filter((w) => Object.values(GACHA_WEAPONS).some((l) => l[0] === w));
  const dark = special.filter((w) => Object.values(GACHA_WEAPONS).some((l) => l[1] === w));
  const pool = r < SHOP.gachaFire && fire.length ? fire : r >= SHOP.gachaFire && r < SHOP.gachaFire + SHOP.gachaDark && dark.length ? dark : weapons.filter((w) => !low.has(w));
  return { kind: 'gear', slot: 'weapon', rank, name: one(pool.length ? pool : weapons) };
}

/** 10連(2026-12-02 企画者「10連で B 以上を 必ず 出そう」): B 以上が 1つも ない 時は 最後の 1つを B・A・S(同じ 割合)に */
export function gachaPullMany(rng: Rng, kind: 'weapon' | 'gear', weapons: string[], special: string[], n: number): AdvItem[] {
  const out = Array.from({ length: n }, () => gachaPull(rng, kind, weapons, special));
  const good = (x: AdvItem) => x.kind === 'gear' && ['B', 'A', 'S'].includes(x.rank);
  if (n >= SHOP.gachaTen && !out.some(good)) {
    const last = out[n - 1];
    if (last.kind === 'gear') last.rank = pick<Rank>(rng, ['B', 'A', 'S'], SHOP.gachaOdds.slice(2));
  }
  return out;
}
