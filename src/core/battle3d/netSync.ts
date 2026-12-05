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
  // 2026-12-05 企画者「招待されてる 側 重すぎて カクカク」→ 同じ 弾・場は 前の 入れものに 入れなおす
  // (毎回 新しく すると 見た目を 1秒に 15回 作りなおして 重い)
  for (const k of ARRAYS) {
    const rec = b as unknown as Record<string, Record<string, unknown>[]>;
    rec[k] = reuse(rec[k] ?? [], ((s[k] as Record<string, unknown>[]) ?? []));
  }
  return (s.ev as AnimeEvent[]) ?? [];
}

/** 弾・場の 見分け(id が あれば id・なければ 持ち主・技・終わる 時刻) */
const objKey = (o: Record<string, unknown>): string =>
  typeof o.id === 'number' ? `#${o.id}` : `${o.owner}|${o.tech}|${o.until ?? ''}|${o.at ?? ''}|${o.g ?? ''}`;

function reuse(old: Record<string, unknown>[], next: Record<string, unknown>[]): Record<string, unknown>[] {
  const pool = new Map<string, Record<string, unknown>[]>();
  for (const o of old) {
    const key = objKey(o);
    const l = pool.get(key);
    if (l) l.push(o);
    else pool.set(key, [o]);
  }
  return next.map((n) => {
    const o = pool.get(objKey(n))?.shift();
    if (!o) return n;
    for (const k of Object.keys(o)) if (!(k in n)) delete o[k];
    return Object.assign(o, n);
  });
}

// ---------------- 入った 側(ゲスト)の 合わせ方 ----------------
/** やられ中など(この 間は ホストの ようすを そのまま 使う) */
const HIT_ACTS = new Set(['hurt', 'down', 'air', 'ko', 'ghost', 'victory']);
export const isHitAct = (k: string): boolean => HIT_ACTS.has(k);
/** 動きの 見分け(技は 技の 名前と 段) */
export const actKey = (a: AnimeMon['act']): string => (a.k === 'tech' ? `tech:${a.id}:${a.step ?? 0}` : a.k);
/** ゲストが おぼえて おく もの(cmdAt: さいごに 技を 出した 時刻・done/doneAt: さいごに 終わった 自分の 動き) */
export type GuestMem = { cmdAt: number; done: string; doneAt: number; cx: number; cz: number };
export const newGuestMem = (): GuestMem => ({ cmdAt: -1e9, done: '', doneAt: -1e9, cx: 0, cz: 0 });

/**
 * ゲスト: ホストの ようすを 入れる。ホストの ようすは 少し 前の もの なので
 * - 自分の ボタン(ガード・ため・スティック)は 上書き しない
 * - 自分の 場所は 自分の 画面が 正しい(ホストが こちらに 合わせる)。ずれが 大きい 時・やられ中は ホストに 合わせる
 * - 自分が 先に 始めた 技・先に 終わった 技は 巻きもどさない(カクカク の もと)
 * - 相手の 場所は いきなり 飛ばさず 半分ずつ 合わせる
 * now: 今の 時刻(ミリ秒)
 */
export function guestApply(b: AnimeBattle, raw: NetSnap, mem: GuestMem, now: number): AnimeEvent[] {
  const me = b.f[0];
  const foe = b.f[1];
  const keep = { x: me.x, z: me.z, face: me.face, guardHold: me.guardHold, hold: me.hold, pad: me.pad, act: me.act, cooldown: { ...me.cooldown } };
  const keepFoe = { x: foe.x, z: foe.z };
  const ev = applySnap(b, raw, true);
  me.guardHold = keep.guardHold;
  me.hold = keep.hold;
  me.pad = keep.pad;
  const hit = isHitAct(me.act.k);
  if (!hit) {
    const sk = actKey(me.act);
    const lk = actKey(keep.act);
    const st = (me.act as { t?: number }).t ?? 0;
    const lt = (keep.act as { t?: number }).t ?? 0;
    const mine =
      // 技を 出した ばかりで ホストに まだ 届いて いない
      (me.act.k === 'free' && keep.act.k !== 'free' && now - mem.cmdAt < 450) ||
      // 同じ 動きを 自分の 方が 先に 進めて いる
      (sk === lk && me.act.k !== 'free' && lt >= st) ||
      // 自分の 画面では もう 終わった 動き
      (keep.act.k === 'free' && sk === mem.done && now - mem.doneAt < 600);
    if (mine) {
      me.act = keep.act;
      me.cooldown = keep.cooldown;
    }
    // ホストの 自分は 行き帰りの ぶん 後ろ → 少しでも 合わせると 引きもどされる(ずれが 大きい 時だけ ホストへ)
    if (Math.hypot(me.x - keep.x, me.z - keep.z) < 2.5) {
      me.x = keep.x;
      me.z = keep.z;
      me.face = keep.face;
    }
  }
  // 相手の ずれは 毎こま 少しずつ なおす(guestTrack)
  if (!isHitAct(foe.act.k) && Math.hypot(foe.x - keepFoe.x, foe.z - keepFoe.z) < 1.5) {
    mem.cx = foe.x - keepFoe.x;
    mem.cz = foe.z - keepFoe.z;
    foe.x = keepFoe.x;
    foe.z = keepFoe.z;
  } else mem.cx = mem.cz = 0;
  return ev;
}

/** ゲスト: 毎こま。相手の ずれを 少し なおす・自分の 動きが 終わったら おぼえる(prev: 動かす 前の 見分け) */
export function guestTrack(b: AnimeBattle, mem: GuestMem, prev: string, now: number, dt: number): void {
  if (mem.cx || mem.cz) {
    if (isHitAct(b.f[1].act.k)) mem.cx = mem.cz = 0;
    const k = Math.min(1, dt * 12);
    b.f[1].x += mem.cx * k;
    b.f[1].z += mem.cz * k;
    mem.cx *= 1 - k;
    mem.cz *= 1 - k;
  }
  if (prev !== 'free' && b.f[0].act.k === 'free') {
    mem.done = prev;
    mem.doneAt = now;
  }
}
