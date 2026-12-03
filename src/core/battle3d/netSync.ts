import type { AnimeBattle, AnimeEvent, AnimeMon } from './anime';

/**
 * MONZ RUMBLE の オンライン対戦(2026-12-03 企画者)。部屋を 作った人(ホスト)の スマホが 試合を 計算し、
 * 今の ようすを 相手へ 送る。相手の 画面では 自分が いつも 0番(左の カード・カメラ)なので、0 と 1 を 入れかえて 使う。
 */
export type NetSnap = Record<string, unknown> & { f: Record<string, unknown>[]; ev?: AnimeEvent[] };

/** 0/1 を 入れかえる 名前(どちらの 側か を あらわす もの) */
const SIDE_KEYS = new Set(['side', 'owner', 'target', 'caught', 'winner']);
/** 試合中に 変わらない もの(送らない) */
const STATIC_KEYS = new Set(['name', 'species', 'stats', 'instinct', 'prof', 'jab', 'techs']);
const ARRAYS = ['shots', 'beams', 'quakes', 'roars', 'fields', 'pillars', 'traps', 'tethers'] as const;

/** 0 と 1 を 入れかえた 写し(元は 変えない) */
export function swapSides<T>(o: T): T {
  if (Array.isArray(o)) return o.map((v) => swapSides(v)) as T;
  if (!o || typeof o !== 'object') return o;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(o as Record<string, unknown>)) out[k] = SIDE_KEYS.has(k) && (v === 0 || v === 1) ? 1 - v : swapSides(v);
  return out as T;
}

const round = (_k: string, v: unknown) => (typeof v === 'number' && !Number.isInteger(v) ? Math.round(v * 1000) / 1000 : v);

/** 今の ようす(送る 形。小数は 3けたまで) */
export function snapOf(b: AnimeBattle, ev: AnimeEvent[] = []): NetSnap {
  const mon = (m: AnimeMon) => Object.fromEntries(Object.entries(m).filter(([k]) => !STATIC_KEYS.has(k)));
  const s: Record<string, unknown> = { t: b.t, winner: b.winner, koAt: b.koAt, seq: b.seq, f: b.f.map(mon) };
  for (const k of ARRAYS) s[k] = b[k];
  if (ev.length) s.ev = ev;
  return JSON.parse(JSON.stringify(s, round)) as NetSnap;
}

/** 受けとった ようすを 自分の 試合に 入れる(swap: 相手の 画面 = 0 と 1 を 入れかえる)。入れた 出来事を 返す */
export function applySnap(b: AnimeBattle, raw: NetSnap, swap: boolean): AnimeEvent[] {
  const s = swap ? swapSides(raw) : raw;
  const fs = swap ? [s.f[1], s.f[0]] : s.f;
  b.t = s.t as number;
  b.winner = s.winner as AnimeBattle['winner'];
  b.koAt = s.koAt as number | null;
  b.seq = s.seq as number;
  b.f.forEach((m, i) => Object.assign(m, fs[i]));
  for (const k of ARRAYS) (b as unknown as Record<string, unknown>)[k] = (s[k] as unknown[]) ?? [];
  return (s.ev as AnimeEvent[]) ?? [];
}
