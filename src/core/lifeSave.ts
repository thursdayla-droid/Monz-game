/**
 * プレイヤーのデータの保存(コイン・持ち物・場所と、育てているMONZごとのレベル・経験値・ステータス・お腹などの様子)。
 * 最初の質問の保存(save.ts)とは別にして、今までのデータを壊さない。Phaserに依存しない。保存できない環境でも止まらない。
 * - 版(version)を持ち、古い形のデータは新しい形に引き継ぐ(1 → 2 → 3 → 4)。引き継ぎは版が上がるので、2回かかることはない
 * - 保存するたびに、1つ前の正しいデータを予備(backup)に残す。読めなかったら予備から戻す
 * 【仮】コインの最初の枚数(0)。コインはレベルが上がったとき・ミニゲームでもらえる(企画者決定)。
 */
import { ALL_PLACES, SECRET_PLACE, type HomePlace } from './home';
import { COLA_GUMMY, COLA_GUMMY_UP, DIAMOND_CAT, DIAMOND_CAT_EXP, drawPrize, furniture, isFurniture, itemPrice, MOVE_TICKET, MYSTERY_ITEMS, OTHER_ITEMS, YUKIROBO, YUKIROBO_EXP } from './furniture';
import { AD_GACHA_PER_DAY, AD_GEMS, AD_REVIVE_PER_DAY, adLeft } from './adReward';
import { catchUp, dayKey, expToNext, levelUpCoins, newNeeds, NEEDS_RULES, stepNeeds, isNight, type Needs } from './needs';
import type { KeyValueStore } from './save';
import { isSpecies, RENAMED_SPECIES, type SpeciesId } from './species';
import type { CpuLevel } from './mythclash/cpu';
import { battleReward, TOWER_FLOORS, towerReward } from './mythclash/modes';
import { addCards, deckOwned, fixCollection, newCollection, openPacks, PACK_PRICE, type MythCollection } from './mythclash/packs';
import type { Rng } from './rng';
import { rumbleReward } from './rumble';
import { growTechs, hasTechTable, learnAt, pickType, setEquip, TYPE_KEYS, type TechState } from './battle3d/techLearn';
import { renameTech } from './battle3d/techTable';
import { evolvedName, formNow, formOf, nextEvolution, type EvoState } from './evolution';
import { instinctFor } from './autobattle/engine';
import { addStats, autoGrowthAt, currentStats, FREE_POINTS_PER_LEVEL, levelUpRng, LOVE_RULES, rollAutoGrowth, STAT_KEYS, STAT_MAX, zeroStats, type StatBlock, type StatKey } from './stats';

/** 最大レベル(2026-11-07 企画者) */
export const MAX_LEVEL = 100;
export const LIFE_KEY = 'monz:life';
export const LIFE_BACKUP_KEY = 'monz:life:backup';
export const LIFE_VERSION = 4;
/** 同じ報酬を2回渡さないために覚えておく、最近の報酬の番号の数 */
const CLAIMED_KEEP = 200;

/** 育てているMONZ1匹ぶん */
export interface MonzData {
  /** この1匹の番号(同じ種類を2匹持っても区別できる) */
  uid: string;
  species: SpeciesId;
  /** プレイヤーがつけた名前(生まれたときにつける)。なければ種類の名前 */
  name?: string;
  level: number;
  /** 今のレベルでたまった経験値 */
  exp: number;
  /** 今日お世話でもらった経験値(お世話の1日の上限のため)。expPetToday はそのうち、なでるでもらったぶん */
  expDay: string;
  expToday: number;
  expPetToday: number;
  /** まだ振り分けていない自由ポイント */
  statPoints: number;
  /** レベルアップの自動成長の合計 / 自由に振り分けた合計(src/core/stats.ts) */
  auto: StatBlock;
  alloc: StatBlock;
  /** 育ち方の 型(自由ポイントで 決まる。2026-11-07 企画者)。無い = まだ 決まっていない */
  growType?: StatKey;
  /** 愛(お世話で育つ)。loveDay の日に、ごはん・なでるで増やした量 */
  love: number;
  loveDay: string;
  loveFeedToday: number;
  lovePetToday: number;
  /** これまでのお世話の回数(将来の性格の変化に使う) */
  careCount: { feed: number; pet: number };
  /** お腹・眠さ・機嫌(画面には数字を出さない) */
  needs: Needs;
  bornAt: number;
  /** 3Dバトルの技(覚えた技・装備している技。Ver.44 2026-11-01)。古いデータにはないので、読むときにレベルから入れる */
  techs?: TechState;
  /**
   * 今の 形態(1〜3)。進化の 場面を 見た 時に 上がる(2026-12-07 企画者「進化 見れなかった」)。
   * 古い 保存は 1(Lv.30 を こえて いても 進化の 場面を 1回 見られる)
   */
  form?: 1 | 2 | 3;
  /** まだ 見せて いない 覚えた 技(ミニゲームなどで レベルが 上がった 時。お世話画面で まとめて 出す) */
  newTechs?: string[];
}

/**
 * 持ち物(アイテムボックス)。アイテムの番号だけを保存する(src/core/furniture.ts)。
 * owned: 持っている物を1個ずつ(同じ家具を2つ買えば2つ並ぶ。引越し券も同じ)。
 * placed: 部屋に置いてある家具(owned のうちのいくつか)。置いていない家具はアイテムボックスの中。
 */
export interface Inventory {
  owned: string[];
  placed: PlacedItem[];
}

/** 部屋に置いた家具1つ。x, y は足元(床に接する所)の位置で、部屋の絵の座標。flip: 左右反転。turn: 奥向き(左右の壁ぞいに置く向き) */
export interface PlacedItem {
  uid: string;
  item: string;
  x: number;
  y: number;
  flip: boolean;
  turn?: boolean;
  /** カーペットの大きさ(0 小・1 中・2 大) */
  size?: number;
}

export interface LifeData {
  version: number;
  coins: number;
  /**
   * coins の うち お金で 買った ぶん(2026-11-12 企画者「コインは 売る 予定」)。0 〜 coins。
   * 使う 時は 買った ぶんから 先に へる。ロイヤルコイン(スロット)に 交換 できるのは coins − paidCoins(ゲームで 増やした ぶん)だけ。
   * 古い データには ない → 0(今 ある コインは 全部 ゲームで 増やした もの)
   */
  paidCoins: number;
  /** 今お世話画面にいるMONZ */
  activeMonz: string;
  monz: MonzData[];
  inventory: Inventory;
  /** お世話部屋(生まれた後に選ぶ。引越し券で変えられる) */
  place?: HomePlace;
  /** 4つめの部屋を見つけたか(引越し券を買うと見つかる。一度見つけたら、次の引越しでも出る) */
  secretRoom?: boolean;
  /** VIPルームを開放したか(はじめてVIPルームに引っ越したとき)。開放するとショップでVIPの家具が買える(企画者決定 2026-10-22) */
  vipOpen?: boolean;
  /** 最後に様子を進めた時刻(ミリ秒)。閉じていた時間に合わせて変化させる */
  lastSeen: number;
  /** 最近もらった報酬の番号(同じ報酬を2回もらわないため) */
  claimed: string[];
  /** ミニゲームごとの自分の最高記録(将来のランキング用にも) */
  records: Record<string, MinigameRecord>;
  /** MYTHCLASH の持っているカード(はじめてパックを買ったときにできる。古いデータには無い = 0枚) */
  mythclash?: MythCollection;
  /** MONZ RUMBLE のストーリーモード: クリアした いちばん先のマス(2026-11-03。古いデータには無い = 0) */
  /** cpuWon: バトルモードで 勝ったことのある CPU の強さ(CPU_LEVELS の id。2026-11-07 ごほうびの 2回目からを 分けるため) */
  rumble?: { cleared: number; cpuWon?: number[] };
  /** ダイヤモンドキャットを 部屋に 置いて 数え はじめた 日(または 最後に 経験値を 入れた 日)。置いて いない 時は 無い(2026-11-19) */
  catDay?: string;
  /** 冒険の 持ち物の 枠(2026-11-28 企画者「20 だけど 課金で 10ずつ 増やせて 100 まで」)。古い データには 無い = 20。買う 画面は まだ【未確定】 */
  advBag?: number;
  /** 擬人化の 冒険の 記録(2026-11-30 企画者「はじめの ストーリー・街・アジト・装備屋・ガチャ」)。古い データには 無い */
  adv?: AdvSave;
}

/** 冒険の 記録: はじめの ストーリーを 見たか・倒した ボスの いちばん 上の 階・ジェム(課金)・持ち物(キャラごと) */
export interface AdvSave {
  intro?: boolean;
  /** 2026-12-17 冒険の エンディングを 見た(ステージ50 クリア。はじめの 1回 だけ 出す) */
  ending?: boolean;
  /** はじめて 街に ついた 時の 案内を 見たか(2026-12-02) */
  tour?: boolean;
  reach?: number;
  gems?: number;
  /** 広告で ジェムを もらった 日(dayKey)と その日の 回数(2026-12-07)。古い データには 無い */
  adDay?: string;
  adN?: number;
  /** 広告で ガチャを 無料で 回した 日(dayKey・2026-12-07) */
  adGachaDay?: string;
  /** 広告で 復活した 日(dayKey・2026-12-08) */
  adReviveDay?: string;
  /** キャラごとの 持ち物・装備・すぐ 使う 枠(形は 冒険の まま。冒険の 中で たしかめる) */
  inv?: Record<string, { bag: unknown[]; gear: Record<string, unknown>; quick: unknown[]; techs?: string[]; /** えらんだ ロール(もとの キャラ。2026-12-05。ない = その キャラの ロール) */ role?: string }>;
  /** 街の 倉庫(2026-12-01 企画者「街で いらない アイテムを 入れられる 箱」)。みんなで 1つ【仮】 */
  box?: unknown[];
  /** 倉庫の 枠(30〜100。課金で 10ずつ) */
  boxMax?: number;
  /** CROWNIE の 人に ジェムを 渡したか(1回 だけ。2026-12-02 企画者) */
  crownGift?: boolean;
  /** もう もらった みんなへの プレゼント(名前。1回 ずつ。2026-12-05〜) */
  gifts?: string[];
  /** リンクベリーを 手に 入れた(スキル ソウルシードを ずっと セット できる。2026-12-04 企画者) */
  soul?: boolean;
  /** 手下に した 雑魚(1体 だけ。新しく 手下に すると 入れかわる・2026-12-04 企画者「ずっと 残る」)。kind = 敵の 種類 */
  pet?: PetSave;
  /** 牧場に あずけた 手下(2026-12-06 企画者「100体まで 保管」。前は 3体) */
  ranch?: PetSave[];
  /** モンスター図鑑: 捕まえた ことの ある 雑魚の 種類(2026-12-06 企画者「捕まえた やつが 分かる ように」) */
  dex?: string[];
  /** MONZ DEFENSE(2026-12-09): 編成(最大 6種類)と クリアした 回数。古い データには ない */
  /** 2026-12-13 ワールド3 の 亀と 話した(1回 だけの できごと) */
  turtle?: boolean;
  def?: { team?: string[]; clears?: number; /** 女の人の 話を 1回 聞いた(2回目から 短い 話) */ met?: boolean; /** ステージごとの クリア回数(2026-12-12。ない 時は clears が 路地裏) */ stages?: Record<string, number> };
}
/** 手下 1体(lv・exp = 手下の レベルと 経験値。2026-12-04 企画者「モンスターも レベル 上がる ように」。古い データは Lv1) */
export interface PetSave {
  kind: string;
  rare?: boolean;
  lv?: number;
  exp?: number;
}
/** 装備の 名前を 変えた 時の 読みかえ(古い 名前 → 新しい 名前) */
const GEAR_RENAME: Record<string, string> = { 強盗マスク: '目出し帽', 冥王の鎧: '黒影の鎧', パーカーセットアップ: 'セットアップ' }; // 2026-12-01 企画者「強盗マスクの 名前を 目出し帽に」・2026-12-02「パーカーセットアップを セットアップに」
function renameGear(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(renameGear);
  if (v && typeof v === 'object') {
    const o = { ...(v as Record<string, unknown>) };
    if (typeof o.name === 'string' && GEAR_RENAME[o.name]) o.name = GEAR_RENAME[o.name];
    for (const k of Object.keys(o)) if (o[k] && typeof o[k] === 'object') o[k] = renameGear(o[k]);
    return o;
  }
  return v;
}
function fixAdv(raw: unknown): AdvSave {
  const d = (raw ?? {}) as Record<string, unknown>;
  const n = (v: unknown) => (typeof v === 'number' && isFinite(v) ? Math.max(0, Math.floor(v)) : undefined);
  const inv: AdvSave['inv'] = {};
  if (d.inv && typeof d.inv === 'object')
    for (const [k, v] of Object.entries(d.inv as Record<string, unknown>)) {
      const o = v as { bag?: unknown; gear?: unknown; quick?: unknown; techs?: unknown; role?: unknown };
      // techs = 自分で セットした 技(2026-12-01 企画者「セッティング したら 勝手に 変更 しないで」)
      if (o && typeof o === 'object') inv[k] = { bag: Array.isArray(o.bag) ? (renameGear(o.bag) as unknown[]) : [], gear: o.gear && typeof o.gear === 'object' ? (renameGear(o.gear) as Record<string, unknown>) : {}, quick: Array.isArray(o.quick) ? o.quick : [], ...(Array.isArray(o.techs) ? { techs: o.techs.map((t) => (typeof t === 'string' ? t : '')).slice(0, 4) } : {}), ...(typeof o.role === 'string' && o.role ? { role: o.role } : {}) };
    }
  return { ...(d.intro === true ? { intro: true } : {}), ...(d.tour === true ? { tour: true } : {}), ...(n(d.reach) ? { reach: n(d.reach) } : {}), ...(n(d.gems) ? { gems: n(d.gems) } : {}), ...(typeof d.adDay === 'string' ? { adDay: d.adDay } : {}), ...(n(d.adN) ? { adN: n(d.adN) } : {}), ...(typeof d.adGachaDay === 'string' ? { adGachaDay: d.adGachaDay } : {}), ...(typeof d.adReviveDay === 'string' ? { adReviveDay: d.adReviveDay } : {}), inv, ...(Array.isArray(d.box) ? { box: renameGear(d.box) as unknown[] } : {}), ...(n(d.boxMax) ? { boxMax: n(d.boxMax) } : {}), ...(d.crownGift === true ? { crownGift: true } : {}), ...(Array.isArray(d.gifts) ? { gifts: d.gifts.filter((x): x is string => typeof x === 'string') } : {}), ...(d.soul === true ? { soul: true } : {}), ...(d.turtle === true ? { turtle: true } : {}), ...(fixPet(d.pet) ? { pet: fixPet(d.pet)! } : {}), ...(Array.isArray(d.ranch) && d.ranch.some(fixPet) ? { ranch: d.ranch.map(fixPet).filter((x): x is PetSave => !!x).slice(0, 100) } : {}), ...(Array.isArray(d.dex) ? { dex: d.dex.filter((x): x is string => typeof x === 'string') } : {}), ...(d.def && typeof d.def === 'object' ? { def: fixDef(d.def as Record<string, unknown>) } : {}) };
}
function fixDef(o: Record<string, unknown>): NonNullable<AdvSave['def']> {
  const team = Array.isArray(o.team) ? o.team.filter((x): x is string => typeof x === 'string').slice(0, 6) : undefined;
  const clears = typeof o.clears === 'number' && isFinite(o.clears) ? Math.max(0, Math.floor(o.clears)) : 0;
  const st = o.stages && typeof o.stages === 'object' ? Object.fromEntries(Object.entries(o.stages as Record<string, unknown>).filter(([, v]) => typeof v === 'number' && isFinite(v) && v > 0).map(([k, v]) => [k, Math.floor(v as number)])) : {};
  return { ...(team ? { team } : {}), ...(clears ? { clears } : {}), ...(o.met === true ? { met: true } : {}), ...(Object.keys(st).length ? { stages: st } : {}) };
}
function fixPet(v: unknown): AdvSave['pet'] | null {
  const o = v as { kind?: unknown; rare?: unknown; lv?: unknown; exp?: unknown } | null;
  if (!o || typeof o !== 'object' || typeof o.kind !== 'string' || !o.kind) return null;
  const n = (x: unknown) => (typeof x === 'number' && isFinite(x) ? Math.max(0, Math.floor(x)) : 0);
  return { kind: o.kind.slice(0, 20), ...(o.rare === true ? { rare: true } : {}), ...(n(o.lv) > 1 ? { lv: Math.min(30, n(o.lv)) } : {}), ...(n(o.exp) ? { exp: n(o.exp) } : {}) };
}

/** dayKey どうしの 日数(0時を こえた 回数) */
function daysBetween(a: string, b: string): number {
  const d = (k: string) => {
    const [y, m, dd] = k.split('-').map(Number);
    return new Date(y, m - 1, dd).getTime();
  };
  return Math.round((d(b) - d(a)) / 86_400_000);
}

function fixRumble(r: { cleared?: unknown; cpuWon?: unknown }): { cleared: number; cpuWon?: number[] } {
  const cleared = Math.max(0, Math.min(99, Math.floor(num(r.cleared, 0))));
  const won = Array.isArray(r.cpuWon) ? [...new Set(r.cpuWon.filter((v): v is number => Number.isInteger(v) && v >= 1 && v <= 9))] : [];
  return won.length ? { cleared, cpuWon: won } : { cleared };
}

export interface MinigameRecord {
  /** いちばん多く出した枚数・走った距離など(ゲームごとのスコア) */
  bestScore: number;
  /** いちばん進んだラウンドなど */
  bestRound: number;
  plays: number;
}

export const newMonz = (species: SpeciesId, uid: string, now = Date.now()): MonzData => ({
  uid,
  species,
  level: 1,
  exp: 0,
  expDay: dayKey(new Date(now)),
  expToday: 0,
  expPetToday: 0,
  statPoints: 0,
  auto: zeroStats(),
  alloc: zeroStats(),
  love: LOVE_RULES.initial,
  loveDay: dayKey(new Date(now)),
  loveFeedToday: 0,
  lovePetToday: 0,
  careCount: { feed: 0, pet: 0 },
  needs: newNeeds(),
  bornAt: now,
});

/** 生まれた 時の コイン(2026-11-08 企画者「テストだから 最初 産まれたら 10000コイン スタート」)【仮：テスト用。出す 前に もどす】 */
export const START_COINS = 10000;

export const newLife = (now = Date.now(), species: SpeciesId = 'bunk'): LifeData => ({
  version: LIFE_VERSION,
  coins: 0,
  paidCoins: 0,
  activeMonz: 'm1',
  monz: [newMonz(species, 'm1', now)],
  inventory: { owned: [], placed: [] },
  lastSeen: now,
  claimed: [],
  records: {},
});

const defaultStore = (): KeyValueStore | null => {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
};

const num = (v: unknown, fallback: number, min = 0) => (Number.isFinite(Number(v)) ? Math.max(min, Number(v)) : fallback);

/**
 * 技の記録をそろえる(Ver.44)。ない・こわれているときは、今のレベルとステータスから入れる(古いデータもそのまま読める)。
 * 技の表がまだない種族は undefined(バトルでは前の試作の技を使う)
 */
function fixTechs(m: MonzData): TechState | undefined {
  if (!hasTechTable(m.species)) return undefined;
  const stats = currentStats(m);
  const ok = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === 'string');
  const t = m.techs;
  if (t && ok(t.learned) && ok(t.equipped) && t.learned.length) {
    // 名前を かえた技(2026-11-05)は 今の名前に
    const learned = [...new Set(t.learned.map(renameTech))];
    const equipped = t.equipped.map(renameTech);
    return { learned, equipped: equipped.filter((n) => learned.includes(n)), ...(t.manual ? { manual: true } : {}) };
  }
  return growTechs(m.species, m.level, stats, undefined, instinctFor(m.species, stats), m.growType ?? null, formNow(m)).state;
}

/** 保存されていたデータを、今の形にそろえる(古い版の引き継ぎ・足りない項目の補い・おかしな値の直し)。直せなければ null */
export function migrateLife(raw: unknown, now = Date.now()): LifeData | null {
  if (!raw || typeof raw !== 'object') return null;
  const d = raw as Record<string, unknown>;
  const base = newLife(now);
  if (d.version === 1) {
    // 版1: MONZ1匹ぶんのレベル・経験値・様子が、データのいちばん上にあった
    const level = Math.min(MAX_LEVEL, num(d.level, 1, 1));
    const m = { ...base.monz[0], level, exp: num(d.exp, 0), expDay: String(d.expDay ?? base.monz[0].expDay), expToday: num(d.expToday, 0), needs: { ...newNeeds(), ...(d.needs as object) } };
    const items = Array.isArray(d.items) ? (d.items as unknown[]).map(String) : [];
    return migrateLife({ ...base, coins: d.coins, monz: [m], inventory: { owned: items, placed: [] }, place: d.place, lastSeen: d.lastSeen, version: 2 }, now);
  }
  if (d.version === 2 || d.version === 3) {
    // 版2・版3 → 版4: ステータスを整数にした(企画者決定 2026-10-20)。
    // Lv.N なら、自動成長はランダム3×(N−1)(MONZの番号とレベルから決まるので、何度やっても同じ)、
    // 自由ポイントは (N−1) を未使用として入れ直す(版3で0.1ずつ振り分けていたぶんも、いったんポイントに戻す)。
    // 足すのではなく「レベルから決まる値」をそのまま入れ、版も上がるので、2回かかることはない。愛・名前などはそのまま。
    const monz4 = (Array.isArray(d.monz) ? (d.monz as Record<string, unknown>[]) : []).map((m) => {
      const level = Math.min(MAX_LEVEL, Math.floor(num(m?.level, 1, 1)));
      const species = String(m?.species);
      if (!isSpecies(species) || typeof m?.uid !== 'string') return m;
      const { stats: _old, ...rest } = m;
      return { ...rest, auto: autoGrowthAt(species, m.uid, level), alloc: zeroStats(), statPoints: (level - 1) * FREE_POINTS_PER_LEVEL };
    });
    return migrateLife({ ...d, monz: monz4, version: 4 }, now);
  }
  if (d.version !== 4) return null;
  const block = (v: unknown): StatBlock => Object.fromEntries(STAT_KEYS.map((k) => [k, Math.round(num((v as StatBlock | undefined)?.[k], 0))])) as StatBlock;
  const monz = (Array.isArray(d.monz) ? (d.monz as Partial<MonzData>[]) : [])
    // 前の入れ物の名前(monz6〜monz10)は、今の種族の名前にする(2026-11-02)
    .map((m) => (m && typeof m.species === 'string' && RENAMED_SPECIES[m.species] ? { ...m, species: RENAMED_SPECIES[m.species] } : m))
    .filter((m) => m && typeof m.uid === 'string' && isSpecies(String(m.species)))
    .map((m) => {
      const fresh = newMonz(m.species as SpeciesId, m.uid as string, now);
      return {
        ...fresh,
        ...m,
        level: Math.min(MAX_LEVEL, Math.floor(num(m.level, 1, 1))),
        exp: num(m.exp, 0),
        statPoints: Math.round(num(m.statPoints, 0)),
        auto: block(m.auto),
        alloc: block(m.alloc),
        ...(() => {
          const g = pickType(block(m.alloc), TYPE_KEYS.includes(m.growType as StatKey) ? (m.growType as StatKey) : null);
          return g ? { growType: g } : { growType: undefined };
        })(),
        love: Math.min(LOVE_RULES.max, num(m.love, LOVE_RULES.initial)),
        careCount: { ...fresh.careCount, ...m.careCount },
        needs: { ...newNeeds(), ...m.needs },
        // 形態: 古い 保存は 1(進化の 場面を まだ 見て いない)。レベルより 上には しない
        form: Math.min(formNow(m as EvoState), formOf(Math.min(MAX_LEVEL, Math.floor(num(m.level, 1, 1))))) as 1 | 2 | 3,
        // もう 進化して いて 名前が 前の 形態の まま なら 進化した 名前に(2026-12-07 企画者)
        ...(() => {
          const f = Math.min(formNow(m as EvoState), formOf(Math.min(MAX_LEVEL, Math.floor(num(m.level, 1, 1)))));
          const nm = f > 1 ? evolvedName(String(m.species), m.name, f) : m.name;
          return nm !== undefined ? { name: nm } : {};
        })(),
        newTechs: Array.isArray(m.newTechs) ? m.newTechs.filter((x): x is string => typeof x === 'string').map(renameTech).slice(-20) : undefined,
      };
    })
    .map((m) => ({ ...m, techs: fixTechs(m as MonzData) }));
  if (!monz.length) return null;
  const inv = (d.inventory ?? {}) as Partial<Inventory>;
  return {
    version: LIFE_VERSION,
    coins: Math.floor(num(d.coins, 0)),
    paidCoins: Math.min(Math.floor(num(d.coins, 0)), Math.max(0, Math.floor(num(d.paidCoins, 0)))),
    activeMonz: monz.some((m) => m.uid === d.activeMonz) ? String(d.activeMonz) : monz[0].uid,
    monz,
    inventory: fixInventory(inv),
    place: (ALL_PLACES as readonly string[]).includes(String(d.place)) ? (d.place as HomePlace) : undefined,
    ...(d.vipOpen === true ? { vipOpen: true } : {}),
    ...(d.secretRoom === true ? { secretRoom: true } : {}),
    lastSeen: num(d.lastSeen, now),
    claimed: Array.isArray(d.claimed) ? (d.claimed as unknown[]).map(String).slice(-CLAIMED_KEEP) : [],
    records: d.records && typeof d.records === 'object' ? (d.records as Record<string, MinigameRecord>) : {},
    ...(d.mythclash ? { mythclash: fixCollection(d.mythclash) } : {}),
    ...(d.rumble && typeof d.rumble === 'object' ? { rumble: fixRumble(d.rumble as { cleared?: unknown; cpuWon?: unknown }) } : {}),
    ...(typeof d.catDay === 'string' && /^\d+-\d+-\d+$/.test(d.catDay) ? { catDay: d.catDay } : {}),
    ...(typeof d.advBag === 'number' ? { advBag: Math.floor(d.advBag) } : {}),
    ...(d.adv && typeof d.adv === 'object' ? { adv: fixAdv(d.adv) } : {}),
  };
}

/** 持ち物をそろえる。置いてある家具は、持っている数より多くならないようにする(おかしなデータは捨てる) */
function fixInventory(inv: Partial<Inventory>): Inventory {
  // 前に買った ふくびきの家具(中身が決まる前の金マッチョ)は、1つめの当たりにする(2026-10-22)
  const opened = (id: string) => (MYSTERY_ITEMS[id] ? MYSTERY_ITEMS[id][0] : id);
  const owned = Array.isArray(inv.owned) ? inv.owned.map(String).map(opened) : [];
  const left = new Map<string, number>();
  for (const id of owned) left.set(id, (left.get(id) ?? 0) + 1);
  const placed: PlacedItem[] = [];
  const uids = new Set<string>();
  for (const [i, raw] of (Array.isArray(inv.placed) ? inv.placed : []).entries()) {
    const p = (raw ?? {}) as Partial<PlacedItem>;
    const item = opened(String(p.item));
    if (!(left.get(item) ?? 0) || !Number.isFinite(Number(p.x)) || !Number.isFinite(Number(p.y))) continue;
    left.set(item, left.get(item)! - 1);
    let uid = typeof p.uid === 'string' && p.uid ? p.uid : `p${i + 1}`;
    while (uids.has(uid)) uid += '_';
    uids.add(uid);
    placed.push({ uid, item, x: Number(p.x), y: Number(p.y), flip: p.flip === true, ...(p.turn === true ? { turn: true } : {}), ...(p.size === 1 || p.size === 2 ? { size: p.size } : {}) });
  }
  return { owned, placed };
}

const readKey = (store: KeyValueStore | null, key: string): LifeData | null => {
  try {
    const raw = store?.getItem(key);
    return raw ? migrateLife(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
};

/** 読み込む。保存が壊れていたら予備から戻す。どちらもなければ新しく始める */
export function loadLife(store = defaultStore()): LifeData {
  return readKey(store, LIFE_KEY) ?? readKey(store, LIFE_BACKUP_KEY) ?? newLife();
}

export function clearLife(store = defaultStore()): void {
  try {
    store?.removeItem(LIFE_KEY);
    store?.removeItem(LIFE_BACKUP_KEY);
  } catch {
    /* 消せなくても続ける */
  }
}

/** 保存する。保存できたら true(保存できない環境では false。止まらない) */
export function saveLife(data: LifeData, store = defaultStore()): boolean {
  try {
    // 今保存されている正しいデータを予備に残してから、新しいデータを保存する
    const current = store?.getItem(LIFE_KEY);
    if (current && readKey(store, LIFE_KEY)) store?.setItem(LIFE_BACKUP_KEY, current);
    if (!store) return false;
    store.setItem(LIFE_KEY, JSON.stringify(data));
    return true;
  } catch {
    /* 保存できなくても続ける */
    return false;
  }
}

export type LifeEvent =
  | { type: 'coins'; coins: number; delta: number }
  | { type: 'levelUp'; level: number; coins: number; gain: StatBlock; learned?: string[] }
  /** 経験値が増えた(お世話画面のゲージをすぐ動かすため。企画者 2026-10-28) */
  | { type: 'exp'; exp: number; level: number };

/** ミニゲームなどからの報酬。runId は1回のプレイごとの番号(同じ番号の報酬は2回もらえない) */
export interface Reward {
  runId: string;
  /** どこからの報酬か(ミニゲームの id など) */
  source: string;
  coins: number;
  exp: number;
}

/**
 * プレイヤーのデータをまとめて持つ(コイン・持ち物と、今のMONZのレベル・経験値・お腹などの様子)。
 * 変わるたびに保存して知らせる。お世話画面・ショップ・ミニゲームから同じ窓口で使う。
 */
export class LifeRecord {
  private listeners: ((e: LifeEvent) => void)[] = [];

  constructor(
    private data: LifeData,
    private readonly store: KeyValueStore | null = defaultStore(),
  ) {}

  get snapshot(): Readonly<LifeData> {
    return this.data;
  }

  /** 3Dバトルの技の装備を自分で決める(試合前のセッティング。2026-11-02) */
  setTechs(equipped: string[]): void {
    const t = this.monz.techs;
    if (!t) return;
    this.update({}, { techs: { learned: t.learned, equipped: setEquip(t.learned, equipped, this.monz.level), manual: true } });
  }

  /** MONZ RUMBLE のストーリーで、そのマスをクリアした(先のマスなら記録をのばす) */
  clearStage(no: number): void {
    const now = this.data.rumble?.cleared ?? 0;
    if (no > now) this.update({ rumble: { ...this.data.rumble, cleared: no } });
  }

  /**
   * MONZ RUMBLE で 勝った: ごほうび(経験値・コイン)を もらい、記録する(2026-11-07 企画者)。
   * story: n = ステージの番号 / free: n = CPU の★の数、cpuId = CPU_LEVELS の id。2回目からは 2割
   */
  rumbleWin(kind: 'story' | 'free', n: number, cpuId = 0, now = Date.now()): { exp: number; coins: number; first: boolean } {
    const r = this.data.rumble ?? { cleared: 0 };
    const first = kind === 'story' ? n > r.cleared : !(r.cpuWon ?? []).includes(cpuId);
    const got = rumbleReward(kind, n, first);
    if (kind === 'story') this.clearStage(n);
    else if (first) this.update({ rumble: { ...r, cpuWon: [...(r.cpuWon ?? []), cpuId] } });
    this.add(got.coins);
    this.gainExp(got.exp, now, 'other');
    return { ...got, first };
  }

  /** 今のMONZの種族を変える(生まれたとき・確認用)。技は その種族の表から作り直す(表がなければ無し) */
  setSpecies(species: SpeciesId): void {
    if (this.monz.species === species) return;
    const m = { ...this.monz, species } as MonzData;
    this.update({}, { species, techs: fixTechs({ ...m, techs: undefined }) });
  }

  /** 今のMONZの名前を決める(生まれたとき) */
  setName(name: string): void {
    this.update({}, { name });
  }

  /** 今お世話しているMONZ */
  get monz(): Readonly<MonzData> {
    return this.data.monz.find((m) => m.uid === this.data.activeMonz) ?? this.data.monz[0];
  }

  get coins(): number {
    return this.data.coins;
  }

  get level(): number {
    return this.monz.level;
  }

  get needs(): Needs {
    return this.monz.needs;
  }

  /** なでるのゲージがMAXか(MAXのときは、なでても経験値が入らない) */
  get touchFull(): boolean {
    return (this.needs.touch ?? 0) >= NEEDS_RULES.gaugeMax;
  }

  /** 次のレベルまでの進み具合(0〜1) */
  get expRate(): number {
    if (this.monz.level >= MAX_LEVEL) return 1;
    return Math.min(1, this.monz.exp / expToNext(this.monz.level));
  }

  on(fn: (e: LifeEvent) => void): () => void {
    this.listeners.push(fn);
    return () => (this.listeners = this.listeners.filter((f) => f !== fn));
  }

  private emit(e: LifeEvent): void {
    this.listeners.forEach((f) => f(e));
  }

  /** データを変えて保存する(save=false なら保存はあとで) */
  private update(patch: Partial<LifeData>, monzPatch?: Partial<MonzData>, save = true): boolean {
    const uid = this.monz.uid;
    // コインが へったら 買った ぶん(paidCoins)から 先に へらす。いつも 0 〜 coins に おさめる
    if (patch.coins !== undefined && patch.paidCoins === undefined) {
      const spent = Math.max(0, this.data.coins - patch.coins);
      patch = { ...patch, paidCoins: Math.min(patch.coins, Math.max(0, (this.data.paidCoins ?? 0) - spent)) };
    }
    this.data = { ...this.data, ...patch, monz: monzPatch ? this.data.monz.map((m) => (m.uid === uid ? { ...m, ...monzPatch } : m)) : (patch.monz ?? this.data.monz) };
    return save ? saveLife(this.data, this.store) : true;
  }

  /** 冒険の 記録 */
  get adv(): Readonly<AdvSave> {
    return this.data.adv ?? {};
  }
  /** 冒険の 記録を 変える(足りない ところは そのまま) */
  /** 冒険の 持ち物の 枠(20〜100) */
  setAdvBag(n: number): void {
    this.update({ advBag: Math.floor(n) });
  }
  setAdv(patch: Partial<AdvSave>): void {
    this.update({ adv: { ...(this.data.adv ?? {}), ...patch } });
  }
  /** 今日 あと 何回 広告で ジェムを もらえるか */
  adLeft(now = Date.now()): number {
    return adLeft(dayKey(new Date(now)), this.data.adv?.adDay, this.data.adv?.adN);
  }

  /** 広告を 見終わった → ジェムを 足す(今日の 回数が 残って いなければ 足さずに false) */
  claimAdGems(now = Date.now()): boolean {
    if (this.adLeft(now) <= 0) return false;
    const day = dayKey(new Date(now));
    const a = this.data.adv;
    this.setAdv({ gems: (a?.gems ?? 0) + AD_GEMS, adDay: day, adN: (a?.adDay === day ? a?.adN ?? 0 : 0) + 1 });
    return true;
  }

  /** 今日 広告で ガチャを 無料で 回せる 回数 */
  adGachaLeft(now = Date.now()): number {
    return this.data.adv?.adGachaDay === dayKey(new Date(now)) ? 0 : AD_GACHA_PER_DAY;
  }

  /** 広告で 無料ガチャを 使った */
  useAdGacha(now = Date.now()): boolean {
    if (this.adGachaLeft(now) <= 0) return false;
    this.setAdv({ adGachaDay: dayKey(new Date(now)) });
    return true;
  }

  /** 今日 広告で 復活 できる 回数(ひとりの 時) */
  adReviveLeft(now = Date.now()): number {
    return this.data.adv?.adReviveDay === dayKey(new Date(now)) ? 0 : AD_REVIVE_PER_DAY;
  }

  /** 広告で 復活した */
  useAdRevive(now = Date.now()): boolean {
    if (this.adReviveLeft(now) <= 0) return false;
    this.setAdv({ adReviveDay: dayKey(new Date(now)) });
    return true;
  }

  /** ジェム(課金)を 使う。足りなければ 使わずに false */
  spendGems(n: number): boolean {
    const g = this.data.adv?.gems ?? 0;
    if (n > g) return false;
    this.setAdv({ gems: g - Math.floor(n) });
    return true;
  }

  add(n: number): void {
    if (!n) return;
    this.update({ coins: this.data.coins + Math.floor(n) });
    this.emit({ type: 'coins', coins: this.data.coins, delta: Math.floor(n) });
  }

  /** 足りなければ使わずに false を返す */
  spend(n: number): boolean {
    if (n > this.data.coins) return false;
    this.add(-n);
    return true;
  }

  /** お金で 買った MONZ コイン(2026-11-12〜。お金で 売る 時に 使う) */
  get paidCoins(): number {
    return Math.min(this.data.coins, this.data.paidCoins ?? 0);
  }

  /** ゲームで 増やした MONZ コイン(ロイヤルコインに 交換 できる ぶん) */
  get earnedCoins(): number {
    return this.data.coins - this.paidCoins;
  }

  /** お金で 買った コインを 足す(ストアの 買い物が 終わった 時に よぶ) */
  addPaid(n: number): void {
    const v = Math.floor(n);
    if (!(v > 0)) return;
    this.update({ coins: this.data.coins + v, paidCoins: this.paidCoins + v });
    this.emit({ type: 'coins', coins: this.data.coins, delta: v });
  }

  /**
   * ゲームで 増やした コインだけ 使う(ロイヤルコインへの 交換)。買った ぶんは へらさない。足りなければ false
   */
  spendEarned(n: number): boolean {
    const v = Math.floor(n);
    if (!(v > 0) || v > this.earnedCoins) return false;
    this.update({ coins: this.data.coins - v, paidCoins: this.paidCoins });
    this.emit({ type: 'coins', coins: this.data.coins, delta: -v });
    return true;
  }

  /**
   * MONZ SLOT の 1回転(2026-11-10 企画者「MONZ コインを 使いたい」)。BET を はらって 当たりを もらうのを 1回の 保存で する
   * (回っている 間に アプリを 閉じても、結果が 引き直しに ならない・コインが 消えない)。コインが 足りなければ false。
   * MONZ コインを お金で 買える ように する 時は、買った コインを ここで 使えない ように 分ける(docs/SLOT.md)
   */
  slotSpin(bet: number, win: number): boolean {
    const b = Math.floor(bet);
    const w = Math.max(0, Math.floor(win));
    if (!(b > 0) || b > this.data.coins) return false;
    this.update({ coins: this.data.coins - b + w });
    this.emit({ type: 'coins', coins: this.data.coins, delta: w - b });
    return true;
  }

  /**
   * ミニゲームなどの報酬を受け取る。同じ runId の報酬は2回もらえない(false を返す)。
   * 企画者決定(2026-10-20): ミニゲームのコイン・経験値に1日の上限はない(お世話の上限とは別)。
   */
  grant(reward: Reward, now = Date.now()): boolean {
    if (this.data.claimed.includes(reward.runId)) return false;
    this.update({ claimed: [...this.data.claimed, reward.runId].slice(-CLAIMED_KEEP) });
    if (reward.coins) this.add(reward.coins);
    if (reward.exp) this.gainExp(reward.exp, now, 'other');
    return true;
  }

  // ---------------- アイテム(家具・引越し券) ----------------

  /** 持っている数(置いてある家具もふくむ) */
  owns(id: string): number {
    return this.data.inventory.owned.filter((o) => o === id).length;
  }

  /** アイテムボックスに入っている数(持っている数 − 部屋に置いてある数) */
  inBox(id: string): number {
    return this.owns(id) - this.data.inventory.placed.filter((p) => p.item === id).length;
  }

  /** さいごに買って手に入れた物(ふくびきの家具なら、当たった家具) */
  lastBought?: string;

  /**
   * ショップで買う。コインが足りない・知らない番号なら買わずに false。
   * ふくびきの家具(金マッチョ)は、当たった家具がアイテムボックスに入る(lastBought)。rand: 当たりを選ぶ乱数
   */
  buy(id: string, rand: () => number = Math.random): boolean {
    return this.buyMany(id, 1, rand) !== null;
  }

  /**
   * まとめて買う(企画者決定 2026-10-26: 家具もふくめて、まとめて買える)。手に入れた物の一覧を返す(買えなければ null)。
   * ふくびきの家具は1つずつ当たりを選ぶ。コインと持ち物は1回で変える
   */
  buyMany(id: string, count: number, rand: () => number = Math.random): string[] | null {
    const price = itemPrice(id);
    const n = Math.floor(count);
    // VIPの家具は、VIPルームを開放してから。当たりの家具はショップでは買えない
    if (furniture(id)?.series === 'vip' && !this.data.vipOpen) return null;
    if (furniture(id)?.prize) return null;
    if (OTHER_ITEMS.find((o) => o.id === id)?.hidden) return null;
    if (price === undefined || !(n >= 1) || price * n > this.data.coins) return null;
    const inv = this.data.inventory;
    const got = Array.from({ length: n }, () => drawPrize(id, rand()));
    this.lastBought = got[got.length - 1];
    // 引越し券を買うと、4つめの部屋が見つかる(それまでは存在を知らせない)
    this.update({ coins: this.data.coins - price * n, inventory: { ...inv, owned: [...inv.owned, ...got] }, ...(id === MOVE_TICKET ? { secretRoom: true } : {}) });
    this.emit({ type: 'coins', coins: this.data.coins, delta: -price * n });
    return got;
  }

  /** ほかの ゲームで 交換した 物を アイテムボックスに 入れる(コインは 使わない。2026-11-17 ゆうきロボ) */
  receiveItem(id: string): void {
    const inv = this.data.inventory;
    this.update({ inventory: { ...inv, owned: [...inv.owned, id] } });
  }

  /** 持ち物を 1つ 使う(スクラッチ など。2026-11-17)。持って いなければ false */
  useItem(id: string): boolean {
    const inv = this.data.inventory;
    const i = inv.owned.lastIndexOf(id);
    if (i < 0 || this.inBox(id) <= 0) return false;
    this.update({ inventory: { ...inv, owned: inv.owned.filter((_, k) => k !== i) } });
    return true;
  }

  /** ゆうきロボを 部屋に 置いて いるか(かくし 効果) */
  private get yukiroboPlaced(): boolean {
    return this.data.inventory.placed.some((p) => p.item === YUKIROBO);
  }

  // ---------------- MYTHCLASH のカードパック ----------------

  get mythclash(): MythCollection {
    return this.data.mythclash ?? newCollection();
  }

  /** デッキを覚える(企画者 2026-10-26: バトルの前にデッキ編成)。持っていないカード・同じカードがあれば覚えない */
  setMythDeck(deck: number[]): boolean {
    const col = this.mythclash;
    if (!deckOwned(col, deck)) return false;
    return this.update({ mythclash: { ...col, deck: [...deck] } });
  }

  /**
   * MYTHCLASH のストーリーモードで階をクリアした(企画者 2026-10-27)。はじめてなら多く、クリアずみの階は2割。
   * コインと、お世話しているMONZの経験値。同じ runId では2回もらえない(null)
   */
  mythTowerClear(floor: number, runId: string, now = Date.now()): { first: boolean; coins: number; exp: number } | null {
    if (!(floor >= 1 && floor <= TOWER_FLOORS) || this.data.claimed.includes(runId)) return null;
    const col = this.mythclash;
    const first = floor > (col.towerCleared ?? 0);
    const r = towerReward(floor, first);
    if (first) this.update({ mythclash: { ...col, towerCleared: floor } });
    this.grant({ runId, source: 'mythclash', ...r }, now);
    return { first, ...r };
  }

  /** BLOOD TOWER の相手を倒した(企画者 2026-10-28: 倒した相手は、階の画面で使うカードを見せる)。id は t<階>-<戦い> */
  mythTowerBeat(opponentId: string): boolean {
    const col = this.mythclash;
    if (col.towerBeaten?.includes(opponentId)) return true;
    return this.update({ mythclash: { ...col, towerBeaten: [...(col.towerBeaten ?? []), opponentId] } });
  }

  /**
   * 特別なカードを手に入れる(BLOOD TOWER 10階のボスを倒したとき: No.101 Mr.CLASH。企画者 2026-10-28)。
   * 1枚だけ(もう持っていたら何もしないで false)。パックの数は増やさない
   */
  mythGetSpecialCard(id: number): boolean {
    const col = this.mythclash;
    if ((col.owned[id] ?? 0) > 0) return false;
    return this.update({ mythclash: { ...col, owned: { ...col.owned, [id]: 1 } } });
  }

  /**
   * MYTHCLASH のバトルモードで勝った(企画者 2026-10-27: 負けは0なので呼ばない)。同じ runId では2回もらえない(null)。
   * CPUの強さごとに、はじめての勝利は全部、2回目からは2割(企画者 2026-10-31)
   */
  mythBattleWin(level: CpuLevel, runId: string, now = Date.now()): { first: boolean; coins: number; exp: number } | null {
    if (this.data.claimed.includes(runId)) return null;
    const col = this.mythclash;
    const first = !col.battleWon?.includes(level);
    const { coins, exp } = battleReward(level, first);
    if (first) this.update({ mythclash: { ...col, battleWon: [...(col.battleWon ?? []), level] } });
    return this.grant({ runId, source: 'mythclash', coins, exp }, now) ? { first, coins, exp } : null;
  }

  /**
   * カードパックを買って開ける(1パック1枚)。コインと持っているカードを1回の保存でいっしょに変える。
   * - purchaseId: 買うボタンを出すたびに作る番号。同じ番号では2回買えない(二重の購入を防ぐ)
   * - 保存に失敗したら、元にもどして null(コインもカードも変わらない)
   * 返すもの: 出たカード(順番どおり)と、はじめて手に入れたカード
   */
  buyPacks(count: number, purchaseId: string, rng: Rng): { cards: number[]; newIds: number[] } | null {
    const n = Math.floor(count);
    const cost = PACK_PRICE * n;
    if (!(n >= 1) || cost > this.data.coins || this.data.claimed.includes(purchaseId)) return null;
    const before = this.data;
    const col = this.mythclash;
    const cards = openPacks(n, rng);
    const newIds = [...new Set(cards)].filter((id) => !col.owned[id]);
    const ok = this.update({ coins: before.coins - cost, mythclash: addCards(col, cards), claimed: [...before.claimed, purchaseId].slice(-CLAIMED_KEEP) });
    if (!ok) {
      this.data = before;
      return null;
    }
    this.emit({ type: 'coins', coins: this.data.coins, delta: -cost });
    return { cards, newIds };
  }

  /** アイテムボックスの家具を部屋に置く。置いた家具の番号(なければ null)。置ける場所かどうかは画面の側で確かめる */
  placeItem(id: string, x: number, y: number, flip = false): string | null {
    if (!isFurniture(id) || this.inBox(id) <= 0) return null;
    const inv = this.data.inventory;
    const used = new Set(inv.placed.map((p) => p.uid));
    let n = inv.placed.length + 1;
    while (used.has(`p${n}`)) n++;
    const uid = `p${n}`;
    this.update({ inventory: { ...inv, placed: [...inv.placed, { uid, item: id, x, y, flip }] } });
    return uid;
  }

  /** 置いてある家具を動かす・向きを変える */
  movePlaced(uid: string, x: number, y: number, flip?: boolean, turn?: boolean): void {
    const inv = this.data.inventory;
    const t = turn ?? false;
    this.update({ inventory: { ...inv, placed: inv.placed.map((p) => (p.uid === uid ? { uid, item: p.item, x, y, flip: flip ?? p.flip, ...((turn === undefined ? p.turn : t) ? { turn: true } : {}), ...(p.size ? { size: p.size } : {}) } : p)) } });
  }

  /** カーペットの大きさを変える(0 小・1 中・2 大) */
  resizePlaced(uid: string, size: number): void {
    const inv = this.data.inventory;
    this.update({ inventory: { ...inv, placed: inv.placed.map((p) => (p.uid === uid ? { ...p, size } : p)) } });
  }

  /** 置いてある家具をしまう(アイテムボックスにもどす) */
  storePlaced(uid: string): void {
    const inv = this.data.inventory;
    this.update({ inventory: { ...inv, placed: inv.placed.filter((p) => p.uid !== uid) } });
  }

  /**
   * 引越し券を1枚使って引っ越す。券がない・今の部屋と同じなら false。
   * 企画者決定(2026-10-21): 使った券はなくなる。置いてある家具はすべてアイテムボックスにもどる(新しい部屋で置き直し)。
   * MONZのレベル・ステータス・お世話の様子・コイン・持ち物はそのまま。
   */
  moveTo(place: HomePlace): boolean {
    const inv = this.data.inventory;
    const i = inv.owned.indexOf(MOVE_TICKET);
    if (i < 0 || place === this.data.place) return false;
    // 4つめの部屋は、見つけてから(引越し券を買ってから)でないと引っ越せない
    if (place === SECRET_PLACE && !this.data.secretRoom) return false;
    this.update({ place, inventory: { owned: inv.owned.filter((_, k) => k !== i), placed: [] }, ...(place === SECRET_PLACE ? { vipOpen: true } : {}) });
    return true;
  }

  /** 4つめの部屋を見つけた(引越し券を買ったとき) */
  findSecretRoom(): void {
    if (!this.data.secretRoom) this.update({ secretRoom: true });
  }

  /** ミニゲームの記録を残す。新記録なら true */
  record(game: string, score: number, round: number): boolean {
    const old = this.data.records[game] ?? { bestScore: 0, bestRound: 0, plays: 0 };
    const best = score > old.bestScore;
    this.update({ records: { ...this.data.records, [game]: { bestScore: Math.max(old.bestScore, score), bestRound: Math.max(old.bestRound, round), plays: old.plays + 1 } } });
    return best;
  }

  /** 閉じていた間の変化をまとめて進める(画面を開いたとき) */
  catchUp(now = Date.now()): void {
    this.update({ lastSeen: now }, { needs: catchUp(this.needs, this.data.lastSeen, now) });
    this.applyNeglect();
    this.diamondCat(now);
  }

  /**
   * ダイヤモンドキャット(2026-11-19 企画者「置いて おくと 1日の 0時に 経験値 1000 が 毎日 入る」)。
   * 置いた 日は 数え はじめるだけ。0時を こえる たびに +1,000(閉じて いた 間の 日数ぶんも)。しまうと 数え なおし。
   * 経験値は その時 お世話して いる MONZ に 入る。入った 量を 返す
   */
  diamondCat(now = Date.now()): number {
    const placed = this.data.inventory.placed.some((p) => p.item === DIAMOND_CAT);
    const today = dayKey(new Date(now));
    if (!placed) {
      if (this.data.catDay !== undefined) this.update({ catDay: undefined });
      return 0;
    }
    const from = this.data.catDay;
    if (from === today) return 0;
    const days = from ? daysBetween(from, today) : 0;
    this.update({ catDay: today });
    if (days <= 0) return 0;
    const amount = DIAMOND_CAT_EXP * days;
    this.gainExp(amount, now, 'other');
    this.catGain += amount;
    return amount;
  }

  /** ダイヤモンドキャットから 入った 経験値(画面で 演出する ため。読むと 0 に もどる) */
  private catGain = 0;
  takeCatExp(): number {
    const n = this.catGain;
    this.catGain = 0;
    return n;
  }

  /** 【テスト用】時間を hours 時間進めたことにする */
  advance(hours: number, now = Date.now()): void {
    this.update({ lastSeen: now }, { needs: catchUp(this.needs, now - hours * 3600 * 1000, now) });
    this.applyNeglect();
  }

  /** 画面を開いている間、少しずつ進める。保存はたまに(save: true のとき)だけ */
  tick(seconds: number, now = Date.now(), save = false): void {
    this.update({ lastSeen: now }, { needs: stepNeeds(this.needs, seconds, isNight(new Date(now))) }, save);
    this.applyNeglect(save);
    this.diamondCat(now);
  }

  /** お腹・なでるのゲージが 0 のまま続いた時間のぶん、愛をへらす(企画者決定 2026-10-21。0 より下にはならない) */
  private applyNeglect(save = true): void {
    const n = this.needs;
    const per = LOVE_RULES.neglectSec;
    const kf = Math.floor((n.zeroFullSec ?? 0) / per);
    const kt = Math.floor((n.zeroTouchSec ?? 0) / per);
    if (kf + kt === 0) return;
    const love = Math.max(0, Math.round((this.monz.love - LOVE_RULES.neglect * (kf + kt)) * 10) / 10);
    this.update({}, { love, needs: { ...n, zeroFullSec: (n.zeroFullSec ?? 0) - kf * per, zeroTouchSec: (n.zeroTouchSec ?? 0) - kt * per } }, save);
  }

  /** 眠らせる・起こす */
  setAsleep(asleep: boolean): void {
    if (this.needs.asleep !== asleep) this.update({}, { needs: { ...this.needs, asleep } });
  }

  feed(now = Date.now()): void {
    const n = this.needs;
    // お腹 いっぱい(ゲージ MAX)なら 食べない(画面でも 食べずに 怒る)。経験値・愛も ふえない
    if (n.full >= NEEDS_RULES.gaugeMax) return;
    // 愛が増えるのは、ごはんを2目もり ぜんぶ食べられるとき(ゲージ 8 以下)だけ(企画者決定 2026-10-21)
    if (n.full <= LOVE_RULES.feedAtMost + 1e-9) this.gainLove('feed', now);
    const m = this.monz;
    this.update({}, { needs: { ...this.needs, zeroFullSec: 0, full: Math.min(1, n.full + NEEDS_RULES.feedFull), mood: Math.min(1, n.mood + NEEDS_RULES.feedMood) }, careCount: { ...m.careCount, feed: m.careCount.feed + 1 } });
    const got = this.gainExp(NEEDS_RULES.feedExp, now, 'feed');
    // ゆうきロボの かくし 効果。2026-11-17 企画者「ごはんの +10 は 食べられなかったら 入れないで」
    // → ごはんの 経験値が 入った 時だけ(1日の 上限で 入らなかった 時・お腹 いっぱいで 食べなかった 時は なし)
    if (got > 0 && this.yukiroboPlaced) this.gainExp(YUKIROBO_EXP, now, 'other');
  }

  pet(happy: boolean, now = Date.now()): void {
    const n = this.needs;
    // なでると愛 +0.2。なでるのゲージが 9 以下のときだけ(企画者決定 2026-10-21)
    if ((n.touch ?? 0) <= LOVE_RULES.petAtMost + 1e-9) this.gainLove('pet', now);
    const m = this.monz;
    this.update({}, { needs: { ...this.needs, touch: Math.min(1, (n.touch ?? 0) + NEEDS_RULES.petTouch), zeroTouchSec: 0, mood: Math.min(1, n.mood + (happy ? NEEDS_RULES.petMood : NEEDS_RULES.petMood / 3)) }, careCount: { ...m.careCount, pet: m.careCount.pet + 1 } });
    // 経験値は、なでるのゲージがMAXでなかったときだけ(企画者決定 2026-10-21)
    if ((n.touch ?? 0) < NEEDS_RULES.gaugeMax) {
      this.gainExp(NEEDS_RULES.petExp, now, 'pet');
      if (this.yukiroboPlaced) this.gainExp(YUKIROBO_EXP, now, 'other');
    }
  }

  /** 愛を増やす(最大値まで)。loveFeedToday・lovePetToday は記録だけ(上限には使わない) */
  private gainLove(kind: 'feed' | 'pet', now: number): void {
    const m = this.monz;
    const today = dayKey(new Date(now));
    const fed = m.loveDay === today ? m.loveFeedToday : 0;
    const petted = m.loveDay === today ? m.lovePetToday : 0;
    const want = kind === 'feed' ? LOVE_RULES.feed : LOVE_RULES.pet;
    const got = Math.max(0, Math.min(want, LOVE_RULES.max - m.love));
    const love = Math.round((m.love + got) * 10) / 10;
    this.update({}, { love, loveDay: today, loveFeedToday: fed + (kind === 'feed' ? got : 0), lovePetToday: petted + (kind === 'pet' ? got : 0) });
  }

  /**
   * 自由ポイントを1つ振り分ける。振り直しはできない(企画者決定)。愛には振れない。最大(150)の能力にも振れない。
   * ポイントが足りなければ false。
   */
  /** 次に 進化する 形態(しなければ 0) */
  get pendingEvolution(): 0 | 2 | 3 {
    return nextEvolution(this.monz);
  }

  /** 進化する(形態を 1つ 上げて、進化の 技を 覚える)。覚えた 技を かえす */
  evolve(): string[] {
    const m = this.monz;
    const to = nextEvolution(m);
    if (!to) return [];
    let techs = m.techs;
    let newly: string[] = [];
    if (techs && hasTechTable(m.species)) {
      const learned = learnAt(m.species, m.level, currentStats(m), techs.learned, m.growType ?? null, to);
      newly = learned.filter((n) => !techs!.learned.includes(n));
      techs = { ...techs, learned, equipped: techs.equipped.length ? setEquip(learned, techs.equipped, m.level) : techs.equipped };
    }
    this.update({}, { form: to, techs, name: evolvedName(m.species, m.name, to) });
    return newly;
  }

  /** 確認用: 進化を もう一度 見る(Lv.30 未満なら Lv.30 に して、1つ 前の 形態に もどす) */
  devRewindEvolution(): void {
    const m = this.monz;
    const level = Math.max(m.level, 30);
    this.update({}, { level, exp: 0, form: (formOf(level) - 1) as 1 | 2 });
  }

  /** まだ 見せて いない 覚えた 技を もらう(けす) */
  takeNewTechs(): string[] {
    const t = this.monz.newTechs ?? [];
    if (t.length) this.update({}, { newTechs: undefined });
    return t;
  }

  /**
   * 幻のコーラグミを 食べる(2026-12-08 企画者): 今の キャラの ステータスが ぜんぶ 2 上がる(上限 150 まで)。1つ なくなる。
   * 自由振り分けの 型は 変えない ように 自動成長の ほうに 足す。上がった ぶんを 返す(持って いなければ null)
   */
  useColaGummy(): StatBlock | null {
    const m = this.monz;
    const now = currentStats(m);
    if (this.inBox(COLA_GUMMY) <= 0) return null;
    const up = zeroStats();
    for (const k of STAT_KEYS) up[k] = Math.max(0, Math.min(COLA_GUMMY_UP, STAT_MAX - now[k]));
    if (!this.useItem(COLA_GUMMY)) return null;
    const auto = addStats(m.auto, up);
    let techs = m.techs;
    // ステータスで 覚える 技が あれば 覚える
    if (techs && hasTechTable(m.species)) {
      const learned = learnAt(m.species, m.level, currentStats({ ...m, auto }), techs.learned, m.growType ?? null, formNow(m));
      techs = { ...techs, learned };
    }
    this.update({}, { auto, techs });
    return up;
  }

  allocate(stat: StatKey): boolean {
    const m = this.monz;
    if (m.statPoints < 1 || !STAT_KEYS.includes(stat) || currentStats(m)[stat] >= STAT_MAX) return false;
    const alloc = { ...m.alloc, [stat]: m.alloc[stat] + 1 };
    const growType = pickType(alloc, m.growType) ?? undefined;
    // 型が 決まった・変わった時は、その場で 型の 技を 覚える(Lv.25 から。Lv.100 で もう 上がらなくても 覚えられるように)。装備は 変えない
    let techs = m.techs;
    if (techs && growType && growType !== m.growType && hasTechTable(m.species)) {
      const learned = learnAt(m.species, m.level, currentStats({ ...m, alloc }), techs.learned, growType, formNow(m));
      techs = { ...techs, learned };
    }
    this.update({}, { statPoints: m.statPoints - 1, alloc, growType, techs });
    return true;
  }

  /**
   * 経験値をためる。たまったらレベルが上がって、コインとステータスポイントがもらえる。
   * kind: お世話(feed・pet)は1日の上限あり(なでるぶんは、さらに少ない上限)。ミニゲームなど(other)は上限なし。
   */
  private gainExp(amount: number, now: number, kind: 'feed' | 'pet' | 'other'): number {
    const m = this.monz;
    const today = dayKey(new Date(now));
    const used = m.expDay === today ? m.expToday : 0;
    const usedPet = m.expDay === today ? (m.expPetToday ?? 0) : 0;
    // 1日の上限があるのは、ごはんの経験値だけ(なでるはゲージで決まる。ミニゲームは上限なし)
    const care = kind === 'feed';
    const room = care ? NEEDS_RULES.dailyExpCap - used : Infinity;
    const got = Math.max(0, Math.min(amount, room));
    let { level, exp, statPoints, auto } = m;
    // 2026-11-07 企画者「最大レベルは 100」: 100 になったら 経験値は たまらない
    if (level >= MAX_LEVEL) {
      if (exp !== 0 || level > MAX_LEVEL) this.update({}, { level: MAX_LEVEL, exp: 0 });
      return 0;
    }
    let techs = m.techs;
    exp += got;
    const ups: number[] = [];
    const gains: StatBlock[] = [];
    const learnedAt: string[][] = [];
    while (level < MAX_LEVEL && exp >= expToNext(level)) {
      exp -= expToNext(level);
      level++;
      // 自動成長(ランダムに合計+3。得意な能力ほど入りやすい)と、自由ポイント+1
      const gain = rollAutoGrowth(m.species, levelUpRng(m.uid, level), currentStats({ ...m, auto }));
      auto = addStats(auto, gain);
      gains.push(gain);
      statPoints += FREE_POINTS_PER_LEVEL;
      ups.push(level);
      // 成長イベント: 技を覚える・装備を見直す(Ver.44)。育て方はこの時のステータスで見る
      if (hasTechTable(m.species)) {
        const stats = currentStats({ ...m, auto });
        const g = growTechs(m.species, level, stats, techs, instinctFor(m.species, stats), m.growType ?? null, formNow(m));
        // 2026-11-07 企画者「技は MONZ が勝手にセットするんじゃなくて プレイヤーが決めよう」→ 覚えるだけ。そうびは 変えない(はじめての 技だけは 1つめの 枠に 入れる)
        techs = techs && techs.equipped.length ? { learned: g.state.learned, equipped: setEquip(g.state.learned, techs.equipped, level), manual: true } : g.state;
        learnedAt.push(g.newly);
      } else learnedAt.push([]);
    }
    if (level >= MAX_LEVEL) exp = 0;
    // 覚えた 技は お世話画面で 見せるまで のこす(見せたら takeNewTechs で けす)
    const fresh = learnedAt.flat();
    const newTechs = fresh.length ? [...(m.newTechs ?? []), ...fresh].slice(-20) : m.newTechs;
    this.update({}, { level, exp, statPoints, auto, techs, newTechs, expDay: today, expToday: care ? used + got : used, expPetToday: kind === 'pet' ? usedPet + got : usedPet });
    if (got > 0) this.emit({ type: 'exp', exp, level });
    for (const [i, lv] of ups.entries()) {
      const coins = levelUpCoins(lv);
      this.emit({ type: 'levelUp', level: lv, coins, gain: gains[i], learned: learnedAt[i] });
      this.add(coins);
    }
    return got;
  }
}
