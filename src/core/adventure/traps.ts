import { mulberry32 } from '../rng';
import { CELL, DOOR, FLOOR, cellToWorld, type Floor, type Room } from './dungeon';

/**
 * 2026-12-18 ワールド5 の しかけ(2026-12-15 企画者が 選んだ「C 罠」「D 鉄格子の 扉」。企画者「ワールド５の残り作っちゃおうか」)
 * - spike = 床から 出る トゲ(2×2 マス。ときどき 先が 出て 予告 → 出る → ひっこむ)
 * - blade = ゆれる 大きな 刃(天井から さがった 振り子。axis の 向きに 行ったり 来たり)
 * - cage  = 天井から 落ちる 鉄の 檻(床に うすい 影。ふむと 少しして 落ちる。中に いると とじこめ)
 * - gate  = 鉄格子の 扉(わき道の 入り口。同じ 部屋の 壁の レバーを 引くと 開く。わき道の 奥に 宝箱)
 * 数字は ぜんぶ【仮】
 */
export const TRAP = {
  /** トゲ: 予告(先っぽ)・出て いる 秒・ダメージ(最大 HP の 割合)・半分の はば */
  spike: { warn: 0.7, up: 1.0, dmg: 0.15, half: CELL },
  /** 刃: ふれ はば(左右)・当たる 長さ(半分)・はば(半分)・ダメージ・ふっとび・同じ 刃に 当たらない 秒・低い 所(sin が これ より 小さい 間だけ 当たる) */
  blade: { amp: CELL * 2.6, len: 1.0, wide: 0.35, dmg: 0.2, knock: 9, again: 0.8, low: 0.8 },
  /** 檻: ふむ 広さ・予告 秒・とじこめる 広さ・とじこめ 秒・ダメージ・上がる 秒・つぎに 使える まで(上がって から) */
  cage: { r: 1.1, warn: 0.6, hold: 1.2, stuck: 2.2, dmg: 0.1, rise: 0.8, rest: 4 },
  /** レバーに さわる 広さ */
  lever: 1.5,
};

export type Trap =
  | { kind: 'spike'; x: number; z: number; every: number; phase: number }
  | { kind: 'blade'; x: number; z: number; axis: 'x' | 'z'; period: number; phase: number }
  | { kind: 'cage'; x: number; z: number };

/** 鉄格子の 扉。cells = 扉の マス(しまって いる 間は 通れない)・side = わき道の 番号・lx/lz = レバー(壁ぎわの 床)・ldir = 壁の 向き */
export interface Gate {
  cells: number[];
  x: number;
  z: number;
  horiz: boolean;
  side: number;
  lx: number;
  lz: number;
  ldir: 'n' | 's' | 'w' | 'e';
}

/** トゲの 今(0 = ひっこむ・1 = 予告・2 = 出て いる) */
export function spikeState(t: Trap & { kind: 'spike' }, now: number): 0 | 1 | 2 {
  const k = (((now + t.phase) % t.every) + t.every) % t.every;
  if (k < TRAP.spike.warn) return 1;
  if (k < TRAP.spike.warn + TRAP.spike.up) return 2;
  return 0;
}
/** トゲが 何回め か(同じ 回に 2回 当たらない ため) */
export const spikeRound = (t: Trap & { kind: 'spike' }, now: number): number => Math.floor((now + t.phase) / t.every);

/** 刃の 今(-1〜1。0 = いちばん 下) */
export const bladeSwing = (t: Trap & { kind: 'blade' }, now: number): number => Math.sin(((now + t.phase) / t.period) * Math.PI * 2);
/** 刃の 床の 上の 場所 */
export function bladePos(t: Trap & { kind: 'blade' }, now: number): { x: number; z: number; sw: number } {
  const sw = bladeSwing(t, now);
  const d = sw * TRAP.blade.amp;
  return t.axis === 'x' ? { x: t.x + d, z: t.z, sw } : { x: t.x, z: t.z + d, sw };
}

/**
 * 罠と 鉄格子の 扉を 置く(ワールド5。べつの 乱数なので 部屋・敵は 変わらない)。
 * 罠は はじまり・ボス・ワープの 部屋には 置かない。拷問部屋(terrace)は トゲ 2つ と 刃。ほかの 部屋は 6割で 1つ【仮】
 * 鉄格子は わき道 1つ(モンスター部屋・はじまり・ボス・ワープの 部屋から の 道は なし)
 */
export function makeW5Traps(f: Floor, seed: number, bossRoom: number): { traps: Trap[]; gate: Gate | null } {
  const rng = mulberry32((seed ^ 0x2545f491) >>> 0);
  const { w, tiles } = f;
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= f.h ? -1 : tiles[y * w + x]);
  const doorCells = [...f.doors.flatMap((d) => d.cells), ...f.sides.flatMap((sd) => sd.door)];
  const nearDoor = (x: number, y: number) => doorCells.some((c) => Math.abs((c % w) - x) <= 2 && Math.abs(Math.floor(c / w) - y) <= 2);
  const traps: Trap[] = [];
  const far = (x: number, z: number) => traps.every((t) => Math.hypot(t.x - x, t.z - z) > CELL * 3.5) && Math.hypot(f.start.x - x, f.start.z - z) > CELL * 3;
  /** 部屋の 内がわ(はしから 2マス)の 床の マスを ばらばらに */
  const cellsIn = (r: Room) => {
    const out: [number, number][] = [];
    for (let y = r.y + 2; y < r.y + r.h - 2; y++) for (let x = r.x + 2; x < r.x + r.w - 2; x++) out.push([x, y]);
    for (let k = out.length - 1; k > 0; k--) {
      const j = Math.floor(rng() * (k + 1));
      [out[k], out[j]] = [out[j], out[k]];
    }
    return out;
  };
  const free = (x: number, y: number) => at(x, y) === FLOOR && !nearDoor(x, y);
  const put = (r: Room, kind: Trap['kind']): boolean => {
    for (const [x, y] of cellsIn(r)) {
      if (kind === 'spike') {
        // 2×2(x,y が 左上)
        if (![[0, 0], [1, 0], [0, 1], [1, 1]].every(([dx, dy]) => free(x + dx, y + dy) && x + dx < r.x + r.w - 2 && y + dy < r.y + r.h - 2)) continue;
        const px = (x + 1) * CELL;
        const pz = (y + 1) * CELL;
        if (!far(px, pz)) continue;
        traps.push({ kind, x: px, z: pz, every: 3 + rng() * 0.8, phase: rng() * 3 });
        return true;
      }
      if (kind === 'blade') {
        // ふれる 線(前後 3マス)が ぜんぶ 床
        // 画面で 見やすい ように いつも 左右に ゆれる
        const axis: 'x' | 'z' = 'x';
        const line = [-3, -2, -1, 0, 1, 2, 3].map((d) => (axis === 'x' ? [x + d, y] : [x, y + d]));
        if (!line.every(([lx, ly]) => free(lx, ly) && lx >= r.x + 1 && lx < r.x + r.w - 1 && ly >= r.y + 1 && ly < r.y + r.h - 1)) continue;
        const p = cellToWorld(x, y);
        if (!far(p.x, p.z)) continue;
        traps.push({ kind, x: p.x, z: p.z, axis, period: 2.4 + rng() * 0.6, phase: rng() * 3 });
        return true;
      }
      if (!free(x, y)) continue;
      const p = cellToWorld(x, y);
      if (!far(p.x, p.z)) continue;
      traps.push({ kind, x: p.x, z: p.z });
      return true;
    }
    return false;
  };
  const halls = f.castle?.halls ?? [];
  const last = f.rooms.length - 1;
  f.rooms.forEach((r, k) => {
    if (k === 0 || k === last || k === bossRoom) return;
    if (halls[k]?.kind === 'terrace') {
      put(r, 'blade');
      put(r, 'spike');
      put(r, 'spike');
      return;
    }
    if (rng() >= 0.6) return;
    const kinds: Trap['kind'][] = ['spike', 'blade', 'cage'];
    put(r, kinds[Math.floor(rng() * kinds.length)]);
  });
  // 檻は どの 階にも 1つは(置ける 部屋が あれば)
  if (!traps.some((t) => t.kind === 'cage')) {
    for (let k = 1; k < last; k++) if (k !== bossRoom && put(f.rooms[k], 'cage')) break;
  }
  return { traps, gate: makeGate(f, rng, bossRoom) };
}

function makeGate(f: Floor, rng: () => number, bossRoom: number): Gate | null {
  const last = f.rooms.length - 1;
  const all = f.sides.map((sd, k) => ({ sd, k })).filter(({ sd }) => !sd.house && sd.from !== last && sd.from !== bossRoom && sd.door.length >= 2);
  // はじまりの 部屋から の わき道は ほかに ない 時 だけ
  const cand = all.some(({ sd }) => sd.from !== 0) ? all.filter(({ sd }) => sd.from !== 0) : all;
  // ばらばらの 順に ためして、レバーが 置ける 最初の わき道
  for (let i = cand.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [cand[i], cand[j]] = [cand[j], cand[i]];
  }
  for (const { sd, k } of cand) {
    const g = gateFor(f, rng, sd, k);
    if (g) return g;
  }
  return null;
}

function gateFor(f: Floor, rng: () => number, sd: Floor['sides'][number], k: number): Gate | null {
  const { w, tiles } = f;
  const r = f.rooms[sd.from];
  const xs = sd.door.map((c) => c % w);
  const ys = sd.door.map((c) => Math.floor(c / w));
  const horiz = ys[0] !== ys[1];
  const gx = ((Math.min(...xs) + Math.max(...xs) + 1) / 2) * CELL;
  const gz = ((Math.min(...ys) + Math.max(...ys) + 1) / 2) * CELL;
  // レバー: つながる 部屋の 壁ぎわ(北・南・西・東)で、扉から いちばん 遠い 床
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= f.h ? -1 : tiles[y * w + x]);
  let best: { x: number; z: number; d: number; dir: Gate['ldir'] } | null = null;
  const consider = (x: number, y: number, ox: number, oy: number, dir: Gate['ldir']) => {
    if (at(x, y) !== FLOOR || at(x + ox, y + oy) !== 0) return;
    const p = cellToWorld(x, y);
    const d = Math.hypot(p.x - gx, p.z - gz) + rng() * CELL;
    if (!best || d > best.d) best = { x: p.x, z: p.z, d, dir };
  };
  // 部屋の 中の 床で、となりが 壁(まわりの 壁・中の 鉄格子 など)
  for (let y = r.y; y < r.y + r.h; y++)
    for (let x = r.x; x < r.x + r.w; x++) {
      consider(x, y, 0, -1, 'n');
      consider(x, y, 0, 1, 's');
      consider(x, y, -1, 0, 'w');
      consider(x, y, 1, 0, 'e');
    }
  // 壁が ない 部屋(まわりが 穴): 床に 立てる
  if (!best)
    for (let y = r.y + 1; y < r.y + r.h - 1; y++)
      for (let x = r.x + 1; x < r.x + r.w - 1; x++) {
        if (at(x, y) !== FLOOR || [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => at(x + dx, y + dy) !== FLOOR)) continue;
        const p = cellToWorld(x, y);
        const d = Math.hypot(p.x - gx, p.z - gz) + rng() * CELL;
        if (!best || d > (best as { d: number }).d) best = { x: p.x, z: p.z, d, dir: 'n' };
      }
  if (!best) return null;
  const b = best as { x: number; z: number; dir: Gate['ldir'] };
  for (const c of sd.door) tiles[c] = DOOR;
  return { cells: [...sd.door], x: gx, z: gz, horiz, side: k, lx: b.x, lz: b.z, ldir: b.dir };
}
