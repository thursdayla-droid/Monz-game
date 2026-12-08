/**
 * データの 引っ越し(2026-12-08 企画者「独自ドメインへ 移る。育成データ・レベル・コイン・アイテム・装備・アカウントが 消えない ように」)。
 * MONZ の 保存は ぜんぶ その サイトの localStorage(名前が 'monz:' で 始まる もの)。サイトの 住所が かわると 新しい 住所からは 読めない。
 * → 古い 住所で ぜんぶを 1つに まとめ(pack)、新しい 住所で 書きこむ(applyMove)。書きこむ 前に 今の データを 予備に 残す(消さない)。
 * Phaser に 依存しない(テスト用)。
 */
import { migrateLife, LIFE_KEY, LIFE_BACKUP_KEY } from './lifeSave';
import type { KeyValueStore } from './save';

export type ListStore = KeyValueStore & { readonly length: number; key(i: number): string | null };

export type MovePack = { v: 1; from: string; at: number; data: Record<string, string> };

const PREFIX = 'monz:';
/** 引っ越しの 前の データの 予備(新しい 住所で 上書きする 前の もの)。3つ まで */
export const PREMOVE_PREFIX = 'monz:premove:';
export const PREMOVE_MAX = 3;
/** 引っ越しで 書きこんだ 印(同じ コードを 2回 入れない) */
export const MOVED_KEY = 'monz:moved';
/** 運ばない もの(予備・その 場 だけの もの) */
const SKIP = (k: string) => k.startsWith(PREMOVE_PREFIX) || k === MOVED_KEY || k === 'monz:reloaded' || k === 'monz:mahjong:playing';

/** 今の MONZ の 保存を ぜんぶ 集める */
export function collect(store: ListStore): Record<string, string> {
  const out: Record<string, string> = {};
  for (let i = 0; i < store.length; i++) {
    const k = store.key(i);
    if (!k || !k.startsWith(PREFIX) || SKIP(k)) continue;
    const v = store.getItem(k);
    if (v != null) out[k] = v;
  }
  return out;
}

export function makePack(store: ListStore, from: string, now = Date.now()): MovePack {
  return { v: 1, from, at: now, data: collect(store) };
}

/** 届いた 物が 正しい 形か */
export function isPack(x: unknown): x is MovePack {
  const p = x as MovePack;
  return !!p && p.v === 1 && typeof p.at === 'number' && !!p.data && typeof p.data === 'object' && Object.entries(p.data).every(([k, v]) => k.startsWith(PREFIX) && typeof v === 'string');
}

/** 見せる ための まとめ(どちらの データか 選ぶ 時) */
export type MoveSummary = { name: string; species: string; level: number; coins: number; gems: number; friendId: string; saved: number };
export function summarize(data: Record<string, string>): MoveSummary | null {
  let life: unknown = null;
  try {
    life = JSON.parse(data[LIFE_KEY] ?? data[LIFE_BACKUP_KEY] ?? 'null');
  } catch {
    life = null;
  }
  const d = life ? migrateLife(life) : null;
  if (!d) return null;
  const m = d.monz.find((x) => x.uid === d.activeMonz) ?? d.monz[0];
  let friendId = '';
  try {
    friendId = String(JSON.parse(data['monz:friends'] ?? 'null')?.id ?? '');
  } catch {
    friendId = '';
  }
  return { name: m?.name ?? '', species: m?.species ?? '', level: m?.level ?? 1, coins: d.coins, gems: d.adv?.gems ?? 0, friendId, saved: d.lastSeen };
}

/** 今の 住所に もう 育てた データが あるか */
export const hasSave = (store: ListStore): boolean => !!summarize(collect(store));

/**
 * 引っ越しの データを 書きこむ。今の データは 先に 予備(monz:premove:<時刻>)へ 残す。
 * pack の 中に お世話の データが 無い(こわれて いる) 時は 何も しない(false)。
 */
export function applyMove(store: ListStore, pack: MovePack, code = '', now = Date.now()): boolean {
  if (!isPack(pack) || !summarize(pack.data)) return false;
  const cur = collect(store);
  if (Object.keys(cur).length) {
    store.setItem(PREMOVE_PREFIX + now, JSON.stringify({ v: 1, from: 'here', at: now, data: cur } satisfies MovePack));
    // 古い 予備は 3つ まで
    const old: string[] = [];
    for (let i = 0; i < store.length; i++) {
      const k = store.key(i);
      if (k?.startsWith(PREMOVE_PREFIX)) old.push(k);
    }
    old.sort((a, b) => Number(a.slice(PREMOVE_PREFIX.length)) - Number(b.slice(PREMOVE_PREFIX.length)));
    while (old.length > PREMOVE_MAX) store.removeItem(old.shift()!);
  }
  for (const k of Object.keys(cur)) if (!(k in pack.data)) store.removeItem(k);
  for (const [k, v] of Object.entries(pack.data)) store.setItem(k, v);
  store.setItem(MOVED_KEY, JSON.stringify({ code, from: pack.from, at: now }));
  return true;
}

/** この コードは もう 書きこんだか */
export function movedWith(store: KeyValueStore, code: string): boolean {
  try {
    return !!code && JSON.parse(store.getItem(MOVED_KEY) ?? 'null')?.code === code;
  } catch {
    return false;
  }
}

/** 引っ越しの コード(8文字。まちがえ やすい 字は 使わない) */
export const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const isMoveCode = (s: string): boolean => new RegExp(`^[${CODE_CHARS}]{8}$`).test(s);
export const cleanCode = (s: string): string => s.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
