/**
 * 冒険の ダンジョン(1階ぶん)を 自動で 作る(2026-11-07 企画者「入るたびに変わる」)。Phaser・Three に 依存しない。
 * 部屋を 重ならないように 置き、となりの 部屋どうしを 通路で つなぐ。同じ 種なら 同じ 形。
 * 1マス = CELL(世界の 長さ)。【仮】大きさ・部屋の数
 */
import { mulberry32 } from '../rng';

export const CELL = 2;
export const WALL = 0;
export const FLOOR = 1;

export interface Room {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** 部屋と 部屋の 間の 扉(2026-11-24 企画者「ギミックと 敵を 倒して 進む」)。部屋 i → i+1 の 通路の 入り口 */
export const DOOR = 2;
/** 置き物(ゴミ箱など)の マス。歩けない(2026-11-25 企画者の 絵) */
export const PROP = 3;
/** 2026-12-07 ワールド4(天空の城): 空の 穴。敵は 入れない・自分は 落ちる。弾は 上を 飛ぶ */
export const PIT = 4;
/** 2026-12-07 崩れる 床(乗ると 少しして 穴に なり、少しすると もどる) */
export const CRUMB = 5;

/** 路地裏の 置き物(2026-11-25 企画者の 絵 ④〜⑩)。lamp は 街灯 */
export type PropKind = 'trash' | 'dumpster' | 'boxes' | 'bags' | 'drum' | 'crate' | 'lamp' | 'tree' | 'flower' | 'bench';
/** ワールド2(広場)の 置き物(こわせない) */
export const FIELD_PROPS: PropKind[] = ['tree', 'flower', 'bench'];
export interface FloorProp {
  kind: PropKind;
  /** マス */
  cx: number;
  cy: number;
}
/** 床の 模様(⑫水たまり・⑬マンホール)。歩ける。x,z は 世界の 座標・rot は 向き */
export interface FloorDecal {
  kind: 'puddle' | 'manhole';
  x: number;
  z: number;
  rot: number;
  size: number;
}
/** 壁の ネオン看板(⑪)。北の 壁(カメラから 見える 面)の 床がわ。x,z は 壁の 面の 場所 */
export interface FloorSign {
  x: number;
  z: number;
}
export interface FloorDoor {
  /** 扉の マス(tiles の 番号) */
  cells: number[];
  /** 扉の まん中(世界の 座標)・通路の 向き(true = 横へ のびる 通路) */
  x: number;
  z: number;
  horiz: boolean;
}

export interface Floor {
  w: number;
  h: number;
  /** tiles[y * w + x]: WALL / FLOOR / DOOR(しまって いる 扉) */
  tiles: Uint8Array;
  /** 部屋(はじまり → ワープの 順に 一本道) */
  rooms: Room[];
  /** doors[i] = 部屋 i から 部屋 i+1 への 扉 */
  doors: FloorDoor[];
  /** はじまりの 場所(1つめの 部屋の まん中)・出口(ワープ。さいごの 部屋)。世界の 座標 */
  start: { x: number; z: number };
  exit: { x: number; z: number };
  /** 置き物・床の 模様・ネオン看板(見た目。置き物は 歩けない) */
  props: FloorProp[];
  decals: FloorDecal[];
  signs: FloorSign[];
  /** わき道の 部屋(行き止まり。2026-11-27 企画者「一本道は やめよう。行き止まり・すごい 広い 部屋・モンスター部屋」) */
  sides: SideRoom[];
  /** 2026-12-07 ワールド4(天空の城)の しかけ */
  castle?: CastleInfo;
}

/** 転がる 岩の 通り道(a → b。世界の 座標) */
export interface RockLane {
  ax: number;
  az: number;
  bx: number;
  bz: number;
  /** 何秒ごとに 転がるか・最初の ずれ */
  every: number;
  phase: number;
}
/** 天空の城の しかけ。shortcut = 近道の 扉(room の 中から 開ける。cells は しまって いる 扉の マス)・crumbs = 崩れる 床の マス */
export interface CastleInfo {
  shortcut: { cells: number[]; room: number; x: number; z: number } | null;
  rocks: RockLane[];
  crumbs: number[];
  /** 2026-12-14 部屋の 種類(床の 絵)。部屋の 外(橋)は ふくまない */
  halls?: CastleHall[];
  /** じゅうたん・階段の 帯(床の 上に はる 絵。vertical = たてに のびる) */
  strips?: CastleStrip[];
  /** 2026-12-14 置き物(企画者の 絵)。cells = 歩けない マス(壁 あつかい。絵で 見せる)。窓・ステンドグラスは 北の 壁に はる(cells なし) */
  deco?: CastleDeco[];
}
export interface CastleDeco {
  kind: 'pillar' | 'shelf' | 'knight' | 'throne' | 'window' | 'glass';
  /** 世界の 座標(置き物は 足もとの まん中・窓は 壁の 面) */
  x: number;
  z: number;
  cells: number[];
}

/**
 * 2026-12-14 企画者「天空の城の 中を イメージして 部屋に よって 変えよう。階段とか 道みたいに」
 * 大広間・回廊・階段の間・塔の らせん階段・礼拝堂・書庫・空中テラス・宝物庫・王座の間(ボスの 部屋)
 */
export type CastleRoomKind = 'hall' | 'gallery' | 'stairs' | 'spiral' | 'chapel' | 'library' | 'terrace' | 'treasure' | 'throne';
export interface CastleHall extends Room {
  kind: CastleRoomKind;
}
export interface CastleStrip extends Room {
  kind: 'carpet' | 'stairs';
  vertical: boolean;
}

/** わき道の 部屋。from = つながる 一本道の 部屋・door = 部屋の 入り口の マス(モンスター部屋で しめる)・big = 広い 部屋・house = モンスター部屋 */
export interface SideRoom {
  room: Room;
  from: number;
  door: number[];
  big: boolean;
  house: boolean;
}

export interface FloorOptions {
  /** 部屋の 数(はじまり・ワープ ふくむ) */
  rooms?: number;
  /** 階(わき道・広い 部屋・モンスター部屋は 階が 進むほど ふえる) */
  level?: number;
  /** 2026-12-07 天空の城: ます目の 大きさ・通路の 列・部屋の 大きさ(最小・最大)・わき道 なし(今は 使って いない) */
  slot?: number;
  lane?: number;
  size?: [number, number];
  noSides?: boolean;
}

const center = (r: Room) => ({ cx: Math.floor(r.x + r.w / 2), cy: Math.floor(r.y + r.h / 2) });
/** マスの まん中の 世界の 座標 */
export const cellToWorld = (cx: number, cy: number) => ({ x: (cx + 0.5) * CELL, z: (cy + 0.5) * CELL });

/** 部屋を 置く ます目(4×4)・1つの 大きさ(マス) */
const GRID = 4;
// 2026-11-24 企画者「もっと 部屋 広い 感じ」→ ます目 12 → 16・部屋 6〜9 → 9〜13 マス
const SLOT0 = 16;
/** 通路の 位置(ます目の 中の 列・行。はば 2) */
const LANE0 = 7;

/**
 * 1階を 作る(2026-11-24 作り直し)。4×4 の ます目に 部屋を 一本道で ならべ、となりどうしを まっすぐの 通路で つなぐ。
 * 部屋 i → i+1 の 通路の 入り口に 扉(しかけを 解くと ひらく)。輪に しない(扉を 通らないと 先へ 行けない)
 */
export function generateFloor(seed: number, opt: FloorOptions = {}): Floor {
  const SLOT = opt.slot ?? SLOT0;
  const LANE = opt.lane ?? LANE0;
  const [szMin, szMax] = opt.size ?? [9, 13];
  const rng = mulberry32(seed);
  const want = Math.max(3, Math.min(10, opt.rooms ?? 7));
  const ri = (a: number, b: number) => a + Math.floor(rng() * (b - a + 1));
  // ます目の 道(重ならない 一本道)
  let path: [number, number][] = [];
  for (let tries = 0; tries < 500 && path.length < want; tries++) {
    path = [[ri(0, GRID - 1), ri(0, GRID - 1)]];
    while (path.length < want) {
      const [cx, cy] = path[path.length - 1];
      const next = ([[1, 0], [-1, 0], [0, 1], [0, -1]] as const)
        .map(([dx, dy]) => [cx + dx, cy + dy] as [number, number])
        .filter(([x, y]) => x >= 0 && y >= 0 && x < GRID && y < GRID && !path.some(([px, py]) => px === x && py === y));
      if (!next.length) break;
      path.push(next[Math.floor(rng() * next.length)]);
    }
  }
  const w = GRID * SLOT + 1;
  const h = GRID * SLOT + 1;
  const tiles = new Uint8Array(w * h);
  const dig = (x: number, y: number, v = FLOOR) => {
    if (x > 0 && y > 0 && x < w - 1 && y < h - 1) tiles[y * w + x] = v;
  };
  // 部屋: 通路の 線(LANE, LANE+1)を かならず ふくむ
  const rooms: Room[] = path.map(([gx, gy]) => {
    const rw = ri(szMin, szMax);
    const rh = ri(szMin, szMax);
    const ox = gx * SLOT;
    const oy = gy * SLOT;
    const x = ri(Math.max(ox + 1, ox + LANE + 2 - rw), Math.min(ox + LANE, ox + SLOT - 1 - rw));
    const y = ri(Math.max(oy + 1, oy + LANE + 2 - rh), Math.min(oy + LANE, oy + SLOT - 1 - rh));
    return { x, y, w: rw, h: rh };
  });
  for (const r of rooms) for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) dig(x, y);
  // 通路と 扉
  const doors: FloorDoor[] = [];
  for (let i = 1; i < rooms.length; i++) {
    const a = rooms[i - 1];
    const b = rooms[i];
    const [ax, ay] = path[i - 1];
    const [bx, by] = path[i];
    const cells: number[] = [];
    if (ay === by) {
      // 横の 通路
      const y0 = ay * SLOT + LANE;
      const goR = bx > ax;
      const x0 = goR ? a.x + a.w : b.x + b.w;
      const x1 = goR ? b.x - 1 : a.x - 1;
      for (let x = x0; x <= x1; x++) for (const y of [y0, y0 + 1]) dig(x, y);
      const dx = goR ? x0 : x1;
      cells.push(y0 * w + dx, (y0 + 1) * w + dx);
      const c = cellToWorld(dx, y0);
      doors.push({ cells, x: c.x, z: c.z + CELL / 2, horiz: true });
    } else {
      // たての 通路
      const x0c = ax * SLOT + LANE;
      const goD = by > ay;
      const y0 = goD ? a.y + a.h : b.y + b.h;
      const y1 = goD ? b.y - 1 : a.y - 1;
      for (let y = y0; y <= y1; y++) for (const x of [x0c, x0c + 1]) dig(x, y);
      const dy = goD ? y0 : y1;
      cells.push(dy * w + x0c, dy * w + x0c + 1);
      const c = cellToWorld(x0c, dy);
      doors.push({ cells, x: c.x + CELL / 2, z: c.z, horiz: false });
    }
  }
  const sides = opt.noSides ? [] : addSides(tiles, w, path, rooms, seed, opt.level ?? 1, SLOT, LANE);
  const s = center(rooms[0]);
  const e = center(rooms[rooms.length - 1]);
  const f: Floor = { w, h, tiles, rooms, doors, start: cellToWorld(s.cx, s.cy), exit: cellToWorld(e.cx, e.cy), props: [], decals: [], signs: [], sides };
  decorate(f, seed);
  return f;
}

/**
 * わき道の 部屋を 足す(一本道の 部屋の となりの 空いた ます目へ。行き止まり)。部屋の 形は べつの 乱数(一本道は 変わらない)。
 * 数: 1階 1つ・2階ごとに 1つ ふえる(4つまで)。広い 部屋(となり 2ます ぶん): 2階から 半分・5階から かならず。
 * モンスター部屋: 3階から 半分・6階から 7割【仮】
 */
function addSides(tiles: Uint8Array, w: number, path: [number, number][], rooms: Room[], seed: number, level: number, SLOT = SLOT0, LANE = LANE0): SideRoom[] {
  const rng = mulberry32((seed ^ 0x2c1b3c6d) >>> 0);
  const ri = (a: number, b: number) => a + Math.floor(rng() * (b - a + 1));
  const used = new Set(path.map(([x, y]) => `${x},${y}`));
  const free = (x: number, y: number) => x >= 0 && y >= 0 && x < GRID && y < GRID && !used.has(`${x},${y}`);
  const dig = (x: number, y: number) => {
    if (x > 0 && y > 0 && x < w - 1 && y < w - 1) tiles[y * w + x] = FLOOR;
  };
  const want = Math.min(4, 1 + Math.floor((level - 1) / 2));
  const bigOk = level >= 5 || (level >= 2 && rng() < 0.5);
  const houseOk = level >= 6 ? rng() < 0.7 : level >= 3 && rng() < 0.5;
  const out: SideRoom[] = [];
  // 一本道の 部屋(はじまりと ワープの 部屋 以外を 先に)の となりの 空き
  const order = path.map((_, i) => i).filter((i) => i > 0 && i < path.length - 1);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  order.push(0);
  for (const pi of order) {
    if (out.length >= want) break;
    const [px, py] = path[pi];
    const dirs = ([[1, 0], [-1, 0], [0, 1], [0, -1]] as const).filter(([dx, dy]) => free(px + dx, py + dy));
    if (!dirs.length) continue;
    const [dx, dy] = dirs[Math.floor(rng() * dirs.length)];
    const gx = px + dx;
    const gy = py + dy;
    // 広い 部屋: さらに 同じ 向きか 横の ます目も 空いて いれば 2ます ぶん
    let g2: [number, number] | null = null;
    if (bigOk && !out.some((o) => o.big)) {
      const cand = ([[dx, dy], [dy, dx], [-dy, -dx]] as const).map(([ex, ey]) => [gx + ex, gy + ey] as [number, number]).filter(([x, y]) => free(x, y));
      if (cand.length) g2 = cand[0];
    }
    used.add(`${gx},${gy}`);
    if (g2) used.add(`${g2[0]},${g2[1]}`);
    const slotRect = (sx: number, sy: number): Room => {
      const rw = ri(8, 11);
      const rh = ri(8, 11);
      const ox = sx * SLOT;
      const oy = sy * SLOT;
      const x = ri(Math.max(ox + 1, ox + LANE + 2 - rw), Math.min(ox + LANE, ox + SLOT - 1 - rw));
      const y = ri(Math.max(oy + 1, oy + LANE + 2 - rh), Math.min(oy + LANE, oy + SLOT - 1 - rh));
      return { x, y, w: rw, h: rh };
    };
    let room: Room;
    if (g2) {
      // 2ます ぶんの 広い 部屋(両方の 通路の 線を ふくむ)
      const x0 = Math.min(gx, g2[0]) * SLOT;
      const y0 = Math.min(gy, g2[1]) * SLOT;
      const x1 = (Math.max(gx, g2[0]) + 1) * SLOT;
      const y1 = (Math.max(gy, g2[1]) + 1) * SLOT;
      const m = () => ri(2, 3);
      const wide = gx !== g2[0];
      const rx = wide ? x0 + m() : x0 + ri(1, 3);
      const ry = wide ? y0 + ri(1, 3) : y0 + m();
      const rx1 = wide ? x1 - m() : x0 + SLOT - ri(1, 3);
      const ry1 = wide ? y0 + SLOT - ri(1, 3) : y1 - m();
      room = { x: rx, y: ry, w: rx1 - rx, h: ry1 - ry };
    } else room = slotRect(gx, gy);
    for (let y = room.y; y < room.y + room.h; y++) for (let x = room.x; x < room.x + room.w; x++) dig(x, y);
    // 通路(一本道の 部屋 → わき道の 部屋)。部屋がわの 入り口の マスを 覚える
    const a = rooms[pi];
    const door: number[] = [];
    if (dy === 0) {
      const y0 = py * SLOT + LANE;
      const goR = dx > 0;
      const xa = goR ? a.x + a.w : room.x + room.w;
      const xb = goR ? room.x - 1 : a.x - 1;
      for (let x = xa; x <= xb; x++) for (const y of [y0, y0 + 1]) dig(x, y);
      const ex = goR ? xb : xa;
      door.push(y0 * w + ex, (y0 + 1) * w + ex);
    } else {
      const x0 = px * SLOT + LANE;
      const goD = dy > 0;
      const ya = goD ? a.y + a.h : room.y + room.h;
      const yb = goD ? room.y - 1 : a.y - 1;
      for (let y = ya; y <= yb; y++) for (const x of [x0, x0 + 1]) dig(x, y);
      const ey = goD ? yb : ya;
      door.push(ey * w + x0, ey * w + x0 + 1);
    }
    out.push({ room, from: pi, door, big: !!g2, house: false });
  }
  // モンスター部屋(はじまりの 部屋 から つながる 部屋 以外。広い 部屋が あれば そこ)
  if (houseOk) {
    const c = out.filter((o) => o.from !== 0);
    const pick = c.find((o) => o.big) ?? c[Math.floor(rng() * c.length)];
    if (pick) pick.house = true;
  }
  return out;
}

const PROP_KINDS: PropKind[] = ['trash', 'dumpster', 'boxes', 'bags', 'drum', 'crate'];

/**
 * 置き物を 並べる(2026-11-25 企画者「部屋の すみや 壁ぎわに」)。部屋の 形は 変えない(べつの 乱数)。
 * 置き物は 部屋の ふちの マス(北・西・東。南は 手前の 壁で かくれるので 置かない)。通路の 入り口の まわりは あける。
 * 敵・しかけは 部屋の ふちより 内がわに 出るので 重ならない。【仮】数
 */
function decorate(f: Floor, seed: number): void {
  const rng = mulberry32((seed ^ 0x5bd1e995) >>> 0);
  const ri = (a: number, b: number) => a + Math.floor(rng() * (b - a + 1));
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= f.w || y >= f.h ? WALL : f.tiles[y * f.w + x]);
  [...f.rooms, ...f.sides.map((sd) => sd.room)].forEach((r) => {
    // 通路の 入り口(部屋の ふちで、外が 壁でない マス)
    const open: [number, number][] = [];
    for (let y = r.y; y < r.y + r.h; y++)
      for (let x = r.x; x < r.x + r.w; x++) {
        const inR = (xx: number, yy: number) => xx >= r.x && xx < r.x + r.w && yy >= r.y && yy < r.y + r.h;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]])
          if (!inR(x + dx, y + dy) && at(x + dx, y + dy) !== WALL) open.push([x, y]);
      }
    const nearOpen = (x: number, y: number) => open.some(([ox, oy]) => Math.abs(ox - x) <= 2 && Math.abs(oy - y) <= 2);
    const north: [number, number][] = [];
    const sides: [number, number][] = [];
    for (let x = r.x; x < r.x + r.w; x++) if (!nearOpen(x, r.y)) north.push([x, r.y]);
    for (let y = r.y + 1; y < r.y + r.h - 1; y++) {
      if (!nearOpen(r.x, y)) sides.push([r.x, y]);
      if (!nearOpen(r.x + r.w - 1, y)) sides.push([r.x + r.w - 1, y]);
    }
    const take = (list: [number, number][]) => (list.length ? list.splice(Math.floor(rng() * list.length), 1)[0] : null);
    const put = (kind: PropKind, c: [number, number] | null) => {
      if (!c || at(c[0], c[1]) !== FLOOR) return;
      f.tiles[c[1] * f.w + c[0]] = PROP;
      f.props.push({ kind, cx: c[0], cy: c[1] });
    };
    // 街灯は 北の 壁ぎわに 1本(半分の 部屋)
    if (rng() < 0.5) put('lamp', take(north));
    const n = ri(2, 4);
    for (let k = 0; k < n; k++) {
      const kind = PROP_KINDS[Math.floor(rng() * PROP_KINDS.length)];
      put(kind, take(rng() < 0.5 ? north : sides) ?? take(north) ?? take(sides));
    }
    // ネオン看板は 北の 壁に 1つ(半分の 部屋)。置き物の 上は さける
    if (rng() < 0.5 && north.length) {
      const c = north[Math.floor(rng() * north.length)];
      const w = cellToWorld(c[0], c[1]);
      f.signs.push({ x: w.x, z: r.y * CELL });
    }
    // 床の 模様: 水たまり 0〜2・マンホール 0〜1(部屋の 内がわ。まん中は あける)
    const mid = center(r);
    const spot = () => {
      for (let t = 0; t < 10; t++) {
        const x = ri(r.x + 1, r.x + r.w - 2);
        const y = ri(r.y + 1, r.y + r.h - 2);
        if (Math.abs(x - mid.cx) <= 1 && Math.abs(y - mid.cy) <= 1) continue;
        const w = cellToWorld(x, y);
        if (f.decals.some((d) => Math.hypot(d.x - w.x, d.z - w.z) < CELL * 2)) continue;
        return w;
      }
      return null;
    };
    const np = ri(0, 2);
    for (let k = 0; k < np; k++) {
      const w = spot();
      if (w) f.decals.push({ kind: 'puddle', x: w.x + (rng() - 0.5), z: w.z + (rng() - 0.5), rot: (rng() - 0.5) * 0.6, size: 2.2 + rng() * 1.2 });
    }
    if (rng() < 0.5) {
      const w = spot();
      if (w) f.decals.push({ kind: 'manhole', x: w.x, z: w.z, rot: rng() * Math.PI * 2, size: 1.7 });
    }
  });
}

/** ワールド2 の 広場 1つの 大きさ(マス・生けがき ふくむ) */
const FIELD_SLOT = 13;

/**
 * ワールド2(明るい 広場)の 地図(2026-12-02 企画者「マップも ダンジョンじゃなくて 開放的に」)。
 * 部屋と 通路 では なく、横に 長い 1枚の 原っぱ。生けがき(かべ)で 5つの ゾーンに ゆるく 分け、すき間(はば 3)が 扉。
 * ゾーンの 中は 木・花だん・ベンチを まばらに 置く(入口と 出口を むすぶ 道の まわりは あける)【仮】
 */
export function generateField(seed: number, want = 10): Floor {
  // 2026-12-02 企画者「ずっと 右に 進むのは 単調。ワールド1 みたいに 行き止まり・モンスターハウス・上下に 進んで 迷路 要素」
  // → 5×5 の ます目に 広場を 一本道(上下左右に 曲がる)で ならべる。となりの 空いた ます目に わき道の 広場(行き止まり)・モンスターハウス。
  //   広場どうしは 生けがき 1列で 区切り、すき間(はば 3)が 門【仮】
  const rng = mulberry32(seed ^ 0x5eed2);
  const ri = (a: number, b: number) => a + Math.floor(rng() * (b - a + 1));
  const G = 5;
  const S = FIELD_SLOT;
  let path: [number, number][] = [];
  for (let tries = 0; tries < 800 && path.length < want; tries++) {
    path = [[0, ri(0, G - 1)]];
    while (path.length < want) {
      const [cx, cy] = path[path.length - 1];
      const next = ([[1, 0], [-1, 0], [0, 1], [0, -1]] as const)
        .map(([dx, dy]) => [cx + dx, cy + dy] as [number, number])
        .filter(([x, y]) => x >= 0 && y >= 0 && x < G && y < G && !path.some(([px, py]) => px === x && py === y));
      if (!next.length) break;
      path.push(next[Math.floor(rng() * next.length)]);
    }
  }
  const w = G * S + 1;
  const h = G * S + 1;
  const tiles = new Uint8Array(w * h);
  const slotRoom = (gx: number, gy: number): Room => ({ x: gx * S + 1, y: gy * S + 1, w: S - 1, h: S - 1 });
  const dig = (r: Room) => {
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) tiles[y * w + x] = FLOOR;
  };
  // 2つの ます目の 間の 生けがきに すき間(はば 3)。門の マスと 場所
  const gap = (a: [number, number], b: [number, number]): FloorDoor => {
    const cells: number[] = [];
    if (a[1] === b[1]) {
      const bx = Math.max(a[0], b[0]) * S;
      const y0 = a[1] * S + ri(3, S - 5);
      for (let y = y0; y < y0 + 3; y++) {
        tiles[y * w + bx] = FLOOR;
        cells.push(y * w + bx);
      }
      const c = cellToWorld(bx, y0 + 1);
      return { cells, x: c.x, z: c.z, horiz: true };
    }
    const by = Math.max(a[1], b[1]) * S;
    const x0 = a[0] * S + ri(3, S - 5);
    for (let x = x0; x < x0 + 3; x++) {
      tiles[by * w + x] = FLOOR;
      cells.push(by * w + x);
    }
    const c = cellToWorld(x0 + 1, by);
    return { cells, x: c.x, z: c.z, horiz: false };
  };
  const rooms = path.map(([gx, gy]) => slotRoom(gx, gy));
  rooms.forEach(dig);
  const doors: FloorDoor[] = [];
  for (let i = 1; i < path.length; i++) doors.push(gap(path[i - 1], path[i]));
  // わき道の 広場(行き止まり)2〜3・その うち 1つは モンスターハウス【仮】
  const used = new Set(path.map(([x, y]) => `${x},${y}`));
  const sides: SideRoom[] = [];
  const order = path.map((_, i) => i).filter((i) => i > 0 && i < path.length - 1).sort(() => rng() - 0.5);
  const wantSides = ri(2, 3);
  for (const pi of order) {
    if (sides.length >= wantSides) break;
    const [px, py] = path[pi];
    const dirs = ([[1, 0], [-1, 0], [0, 1], [0, -1]] as const).filter(([dx, dy]) => {
      const x = px + dx;
      const y = py + dy;
      return x >= 0 && y >= 0 && x < G && y < G && !used.has(`${x},${y}`);
    });
    if (!dirs.length) continue;
    const [dx, dy] = dirs[Math.floor(rng() * dirs.length)];
    const g: [number, number] = [px + dx, py + dy];
    used.add(`${g[0]},${g[1]}`);
    const room = slotRoom(g[0], g[1]);
    dig(room);
    const d = gap(path[pi], g);
    sides.push({ room, from: pi, door: d.cells, big: true, house: false });
  }
  if (sides.length) sides[Math.floor(rng() * sides.length)].house = rng() < 0.75;
  const sc = cellToWorld(rooms[0].x + 3, rooms[0].y + Math.floor(rooms[0].h / 2));
  const last = rooms[rooms.length - 1];
  const exit = cellToWorld(last.x + Math.floor(last.w / 2), last.y + Math.floor(last.h / 2));
  const f: Floor = { w, h, tiles, rooms, doors, start: sc, exit, props: [], decals: [], signs: [], sides };
  // 置き物: 門と 門を むすぶ 道・広場の まん中から はなれた 所に まばらに。木は かたまりで
  const keep: [number, number][] = [];
  const line = (ax: number, ay: number, bx: number, by: number) => {
    for (let k = 0; k <= 16; k++) keep.push([ax + ((bx - ax) * k) / 16, ay + ((by - ay) * k) / 16]);
  };
  const cellOf = (x: number, z: number): [number, number] => [x / CELL - 0.5, z / CELL - 0.5];
  const all = [...rooms, ...sides.map((x) => x.room)];
  for (const r of all) {
    const c: [number, number] = [r.x + r.w / 2, r.y + r.h / 2];
    keep.push(c);
    for (const d of [...doors, ...sides.map((sd) => ({ ...cellToWorld(sd.door[1] % w, Math.floor(sd.door[1] / w)) }))]) {
      const [dx, dz] = cellOf(d.x, d.z);
      if (dx >= r.x - 1 && dx <= r.x + r.w && dz >= r.y - 1 && dz <= r.y + r.h) line(c[0], c[1], dx, dz);
    }
  }
  line(...cellOf(sc.x, sc.z), rooms[0].x + rooms[0].w / 2, rooms[0].y + rooms[0].h / 2);
  const near = (x: number, y: number, r: number) => keep.some(([px, py]) => Math.hypot(px - x, py - y) < r);
  const put = (x: number, y: number, kind: PropKind) => {
    if (x < 1 || y < 1 || x > w - 2 || y > h - 2) return;
    const i = y * w + x;
    if (tiles[i] !== FLOOR || near(x, y, 2.6)) return;
    if (tiles[i - 1] === WALL && tiles[i + 1] === WALL) return;
    if (tiles[i - w] === WALL && tiles[i + w] === WALL) return;
    tiles[i] = PROP;
    f.props.push({ kind, cx: x, cy: y });
  };
  for (const r of all) {
    for (let k = ri(1, 2); k > 0; k--) {
      const cx = ri(r.x + 1, r.x + r.w - 2);
      const cy = ri(r.y + 1, r.y + r.h - 2);
      for (let t = ri(2, 5); t > 0; t--) put(cx + ri(-2, 2), cy + ri(-2, 2), 'tree');
    }
    for (let k = ri(1, 3); k > 0; k--) put(ri(r.x + 1, r.x + r.w - 2), ri(r.y + 1, r.y + r.h - 2), 'flower');
    for (let k = ri(0, 2); k > 0; k--) put(ri(r.x + 1, r.x + r.w - 2), ri(r.y + 1, r.y + r.h - 2), 'bench');
  }
  return f;
}

/** 扉を しめる / ひらく */
export function setDoor(f: Floor, i: number, closed: boolean): void {
  for (const c of f.doors[i]?.cells ?? []) f.tiles[c] = closed ? DOOR : FLOOR;
}

/** 世界の 場所 → どの 部屋か(部屋の 外は -1) */
export function roomAt(f: Floor, x: number, z: number): number {
  const cx = Math.floor(x / CELL);
  const cy = Math.floor(z / CELL);
  return f.rooms.findIndex((r) => cx >= r.x && cx < r.x + r.w && cy >= r.y && cy < r.y + r.h);
}

export const tileAt = (f: Floor, x: number, z: number): number => {
  const cx = Math.floor(x / CELL);
  const cy = Math.floor(z / CELL);
  if (cx < 0 || cy < 0 || cx >= f.w || cy >= f.h) return WALL;
  return f.tiles[cy * f.w + cx];
};

/** その 世界の 場所が 歩ける 床か(崩れる 床も。空の 穴は ちがう) */
export function walkable(f: Floor, x: number, z: number): boolean {
  const t = tileAt(f, x, z);
  return t === FLOOR || t === CRUMB;
}

/** 壁・扉・置き物で ない(空の 穴も 通る。弾・見通し・自分の 動き) */
export function passable(f: Floor, x: number, z: number): boolean {
  const t = tileAt(f, x, z);
  return t === FLOOR || t === CRUMB || t === PIT;
}

/** その 場所が 空の 穴か */
export const isPit = (f: Floor, x: number, z: number): boolean => tileAt(f, x, z) === PIT;

/** 丸い 体(半径 r)が 壁に 重ならないか */
export function fits(f: Floor, x: number, z: number, r: number): boolean {
  return walkable(f, x - r, z - r) && walkable(f, x + r, z - r) && walkable(f, x - r, z + r) && walkable(f, x + r, z + r);
}

/** 自分の 体: 壁には 重ならない(空の 穴の 上へは 出られる → 落ちる) */
export function fitsOpen(f: Floor, x: number, z: number, r: number): boolean {
  return passable(f, x - r, z - r) && passable(f, x + r, z - r) && passable(f, x - r, z + r) && passable(f, x + r, z + r);
}

/** 2点の 間が 壁で さえぎられていないか(見えるか。空の 穴の 向こうは 見える) */
export function lineOfSight(f: Floor, ax: number, az: number, bx: number, bz: number): boolean {
  const d = Math.hypot(bx - ax, bz - az);
  const n = Math.ceil(d / (CELL * 0.4));
  for (let i = 1; i < n; i++) if (!passable(f, ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n)) return false;
  return true;
}

/** ワールド4 の 城の 形を 決める 種(ステージごとに いつも 同じ。2026-12-07 企画者「ステージごとに 決まった 形」) */
export const castleSeed = (stage: number): number => (0x5ca71e00 + stage * 7919) >>> 0;

/**
 * 2026-12-07 ワールド4「天空の城」(企画者「迷路の 感じは 飽きて きた。城を 攻略。天空 なので 落ちる 穴を 結構 作る」)。
 * 部屋と つなぎ方は ふつうの 階と 同じ 作り方(同じ 種なら 同じ 形)で、
 * - 部屋の まわり 以外は ぜんぶ 空(通路は 空に かかる 橋。半分は はば 1 の 細い 橋)
 * - 部屋の 中に 空の 穴(はじまり・ボス・ワープの 部屋 以外)。扉・出口へ かならず 歩いて 行ける
 * - 崩れる 床(橋の 上と 穴の そば)・転がる 岩の 通り道(長い 橋)・近道の 扉(奥の 部屋 → はじまりの 部屋。奥から 開ける)
 * 置き物・床の 模様は なし(絵が 来るまで 仮の 石の 城)【仮】数・大きさ
 */
export function generateCastle(stage: number, boss = false): Floor {
  // 近道が かけられる 形に なるまで 種を ずらす(いつも 同じ 結果)
  let f: Floor | null = null;
  for (let v = 0; v < 8; v++) {
    f = castleTry((castleSeed(stage) + v * 104729) >>> 0, boss);
    if (f.castle?.shortcut) break;
  }
  return f!;
}

function castleTry(seed: number, boss: boolean): Floor {
  // 2026-12-07 企画者「一本道じゃ なくても いい！基本 一本道」→ わき道 2つ(階 3 あつかい)【仮】
  const f = generateFloor(seed, { level: 3, rooms: 8, slot: 26, lane: 12, size: [14, 18] });
  const rng = mulberry32((seed ^ 0x1f2e3d4c) >>> 0);
  const ri = (a: number, b: number) => a + Math.floor(rng() * (b - a + 1));
  const { w, h, tiles } = f;
  const idx = (x: number, y: number) => y * w + x;
  const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h;
  // 置き物・模様は 外す(路地裏の 物なので)
  for (const p of f.props) tiles[idx(p.cx, p.cy)] = FLOOR;
  f.props = [];
  f.decals = [];
  f.signs = [];
  // 部屋の マス(一本道・わき道)
  const allRooms = [...f.rooms, ...f.sides.map((sd) => sd.room)];
  const roomOf = new Int16Array(w * h).fill(-1);
  allRooms.forEach((r, k) => {
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) roomOf[idx(x, y)] = k;
  });
  const nearRoom = (x: number, y: number) => {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (inside(x + dx, y + dy) && roomOf[idx(x + dx, y + dy)] >= 0) return true;
    return false;
  };
  // 部屋の まわりの 壁 だけ のこして、ほかは 空
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (tiles[idx(x, y)] === WALL && !nearRoom(x, y)) tiles[idx(x, y)] = PIT;
  // 半分の 部屋は 手前(南)の 壁を なくす(空が 見える 見晴らし)
  allRooms.forEach((r, k) => {
    if (k === 0 || rng() < 0.5) return;
    const y = r.y + r.h;
    for (let x = r.x - 1; x <= r.x + r.w; x++) if (inside(x, y) && tiles[idx(x, y)] === WALL) tiles[idx(x, y)] = PIT;
  });
  // 扉の マス(しかけの 扉・わき道の 入り口)と 通路
  const doorCells = new Set<number>([...f.doors.flatMap((d) => d.cells), ...f.sides.flatMap((sd) => sd.door)]);
  const corridor = (i: number) => tiles[i] === FLOOR && roomOf[i] < 0;
  // 細い 橋: 通路を 一つずつ たどって、半分は 片がわの 列を 空に(扉の マスと 部屋の 入り口 そばは のこす)
  const seen = new Set<number>();
  const bridges: number[][] = [];
  for (let i = 0; i < w * h; i++) {
    if (!corridor(i) || seen.has(i)) continue;
    const part: number[] = [];
    const q = [i];
    seen.add(i);
    while (q.length) {
      const c = q.pop()!;
      part.push(c);
      const cx = c % w;
      const cy = Math.floor(c / w);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const n = idx(cx + dx, cy + dy);
        if (inside(cx + dx, cy + dy) && corridor(n) && !seen.has(n)) (seen.add(n), q.push(n));
      }
    }
    bridges.push(part);
  }
  // 2026-12-07 企画者「橋 一マスの とこは 全然 いい！」→ 細い 橋は のこす
  for (const part of bridges) {
    if (part.length < 6 || rng() < 0.5) continue;
    const xs = part.map((c) => c % w);
    const ys = part.map((c) => Math.floor(c / w));
    const horiz = Math.max(...xs) - Math.min(...xs) > Math.max(...ys) - Math.min(...ys);
    const drop = horiz ? (rng() < 0.5 ? Math.min(...ys) : Math.max(...ys)) : rng() < 0.5 ? Math.min(...xs) : Math.max(...xs);
    for (const c of part) {
      const cx = c % w;
      const cy = Math.floor(c / w);
      if ((horiz ? cy : cx) !== drop || doorCells.has(c) || nearRoom(cx, cy)) continue;
      tiles[c] = PIT;
    }
  }
  // 歩いて 行けるか(扉は 開いて いる と みなす)
  const reach = (solidOnly = false): Uint8Array => {
    const r = new Uint8Array(w * h);
    const s0 = idx(Math.floor(f.start.x / CELL), Math.floor(f.start.z / CELL));
    const q = [s0];
    r[s0] = 1;
    while (q.length) {
      const c = q.pop()!;
      const cx = c % w;
      const cy = Math.floor(c / w);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (!inside(cx + dx, cy + dy)) continue;
        const n = idx(cx + dx, cy + dy);
        const t = tiles[n];
        if (!r[n] && (t === FLOOR || t === DOOR || (t === CRUMB && !solidOnly))) (r[n] = 1), q.push(n);
      }
    }
    return r;
  };
  const exitC = idx(Math.floor(f.exit.x / CELL), Math.floor(f.exit.z / CELL));
  const mustReach = [exitC, ...doorCells];
  const ok = (solidOnly = false) => {
    const r = reach(solidOnly);
    return mustReach.every((c) => r[c]);
  };
  // 2026-12-07 企画者「迷路みたいなのやめて一本道でいいよ！もう少し広く複雑に」
  // → 部屋の 中を 型で 作る(はじまり・ボス・ワープの 部屋 以外)【仮】
  //   浮島(穴の 上の 足場を 細い 橋で つなぐ)・回廊(まわりの 通路と まん中の 大穴、十字の 橋)・柱と 溝・穴の 格子
  const bossRoom = boss ? f.rooms.length - 2 : -1;
  const roomCrumbs: number[] = [];
  const D4 = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
  let lastKind = '';
  // 2026-12-14 部屋の 種類(はじまり = 大広間・ワープ = 礼拝堂・ボス = 王座の間・わき道 = 宝物庫/書庫/大広間)【仮】
  const pool: CastleRoomKind[] = ['gallery', 'stairs', 'spiral', 'library', 'terrace', 'chapel', 'hall'];
  for (let t = pool.length - 1; t > 0; t--) {
    const j = Math.floor(rng() * (t + 1));
    [pool[t], pool[j]] = [pool[j], pool[t]];
  }
  const themes: CastleRoomKind[] = allRooms.map((_, k) => {
    if (k === 0) return 'hall';
    if (k === bossRoom) return 'throne';
    if (k === f.rooms.length - 1) return 'chapel';
    if (k >= f.rooms.length) {
      const sd = f.sides[k - f.rooms.length];
      return sd.house ? 'library' : sd.big ? 'hall' : 'treasure';
    }
    return pool[(k - 1) % pool.length];
  });
  const strips: CastleStrip[] = [];
  const deco: CastleDeco[] = [];
  /** 部屋の 長い 向きに まん中の じゅうたん(はば 2) */
  const carpet = (r: Room) => {
    const vert = r.h >= r.w;
    strips.push(vert ? { kind: 'carpet', vertical: true, x: r.x + (r.w >> 1) - 1, y: r.y, w: 2, h: r.h } : { kind: 'carpet', vertical: false, x: r.x, y: r.y + (r.h >> 1) - 1, w: r.w, h: 2 });
  };
  allRooms.forEach((r, k) => {
    if (k === 0 || themes[k] === 'throne') carpet(r);
  });
  allRooms.forEach((r, k) => {
    if (k === 0 || k === f.rooms.length - 1 || k === bossRoom) return;
    const theme = themes[k];
    if (theme === 'treasure') return;
    const inR = (x: number, y: number) => x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h;
    // 入り口(通路と となりの 部屋の ふちの マス)
    const ports: [number, number][] = [];
    for (let y = r.y; y < r.y + r.h; y++)
      for (let x = r.x; x < r.x + r.w; x++) {
        if (x > r.x && y > r.y && x < r.x + r.w - 1 && y < r.y + r.h - 1) continue;
        if (D4.some(([dx, dy]) => !inR(x + dx, y + dy) && inside(x + dx, y + dy) && tiles[idx(x + dx, y + dy)] !== WALL && tiles[idx(x + dx, y + dy)] !== PIT)) ports.push([x, y]);
      }
    if (ports.length < 2) return;
    const safe = (x: number, y: number) => ports.some(([px, py]) => Math.abs(px - x) <= 2 && Math.abs(py - y) <= 2);
    const save = tiles.slice();
    const restore = () => tiles.set(save);
    const setR = (x: number, y: number, v: number) => {
      if (inR(x, y)) tiles[idx(x, y)] = v;
    };
    const myCrumbs: number[] = [];
    // L字の 道(はば wd)
    const lane = (ax: number, ay: number, bx: number, by: number, wd: number, xFirst: boolean, v = FLOOR) => {
      const out: number[] = [];
      const put = (x: number, y: number) => {
        for (let oy = 0; oy < wd; oy++) for (let ox = 0; ox < wd; ox++) if (inR(x + ox, y + oy) && tiles[idx(x + ox, y + oy)] === PIT) (setR(x + ox, y + oy, v), out.push(idx(x + ox, y + oy)));
      };
      const mx = xFirst ? bx : ax;
      for (let x = Math.min(ax, mx); x <= Math.max(ax, mx); x++) put(x, ay);
      for (let y = Math.min(ay, by); y <= Math.max(ay, by); y++) put(mx, y);
      for (let x = Math.min(mx, bx); x <= Math.max(mx, bx); x++) put(x, by);
      return out;
    };
    // 2026-12-14 部屋の 種類ごとの 形。だめなら 前の 型 → 穴の 格子
    const byTheme: Record<CastleRoomKind, string[]> = {
      hall: ['hall', 'pillars'],
      gallery: ['ring', 'pillars'],
      stairs: ['stairs', 'stairs', 'grid'],
      spiral: ['spiral', 'spiral', 'spiral', 'ring'],
      chapel: ['chapel', 'plain'],
      library: ['library', 'library', 'plain'],
      terrace: ['islands', 'islands', 'grid'],
      treasure: ['plain'],
      throne: ['plain'],
    };
    const kinds = [...byTheme[theme]];
    if (kinds[0] === lastKind && kinds[0] !== 'spiral' && kinds[0] !== 'stairs') kinds.push(kinds.shift()!);
    kinds.push('grid');
    const vert = r.h >= r.w;
    // 長い 向き(along)・横(across)で マスを 書く
    const AL = vert ? r.h : r.w;
    const AC = vert ? r.w : r.h;
    const at = (a: number, c: number): [number, number] => (vert ? [r.x + c, r.y + a] : [r.x + a, r.y + c]);
    const myStrips: CastleStrip[] = [];
    const myDeco: CastleDeco[] = [];
    /** 置き物(歩けない マス)。マスは 壁 あつかい */
    const addDeco = (kind: CastleDeco['kind'], cells: [number, number][]) => {
      for (const [x, y] of cells) setR(x, y, WALL);
      const xs = cells.map(([x]) => x);
      const ys = cells.map(([, y]) => y);
      myDeco.push({ kind, x: ((Math.min(...xs) + Math.max(...xs) + 1) / 2) * CELL, z: ((Math.min(...ys) + Math.max(...ys) + 1) / 2) * CELL, cells: cells.map(([x, y]) => idx(x, y)) });
    };
    /** 2マス 四方の 柱(企画者の 柱の 絵) */
    const column = (a: number, c: number) => {
      const cells: [number, number][] = [at(a, c), at(a + 1, c), at(a, c + 1), at(a + 1, c + 1)];
      if (cells.some(([x, y]) => safe(x, y) || !inR(x, y) || tiles[idx(x, y)] !== FLOOR)) return;
      addDeco('pillar', cells);
    };
    let done = false;
    for (const kind of kinds) {
      myCrumbs.length = 0;
      myStrips.length = 0;
      myDeco.length = 0;
      if (kind === 'plain') {
        // そのまま(穴なし)
      } else if (kind === 'hall' || kind === 'chapel') {
        // 大広間: 柱の 列(2列)・まん中に じゅうたん・小さな 穴 1〜2こ。礼拝堂: 壁ぎわの 柱・じゅうたん・穴なし
        const c1 = kind === 'hall' ? 2 + ri(0, 1) : 1;
        const c2 = AC - c1 - 2;
        for (let a = 2 + ri(0, 1); a + 1 < AL - 2; a += 4) (column(a, c1), column(a, c2));
        if (kind === 'hall') {
          const n = ri(1, 2);
          for (let t = 0, put = 0; t < 30 && put < n; t++) {
            const a = ri(2, AL - 4);
            const c = rng() < 0.5 ? ri(c1 + 2, (AC >> 1) - 3) : ri((AC >> 1) + 2, c2 - 2);
            const cells: [number, number][] = [at(a, c), at(a + 1, c), at(a, c + 1), at(a + 1, c + 1)];
            if (cells.some(([x, y]) => safe(x, y) || !inR(x, y) || tiles[idx(x, y)] !== FLOOR)) continue;
            for (const [x, y] of cells) setR(x, y, PIT);
            put++;
          }
        }
        const [x0, y0] = at(0, (AC >> 1) - 1);
        myStrips.push(vert ? { kind: 'carpet', vertical: true, x: x0, y: y0, w: 2, h: r.h } : { kind: 'carpet', vertical: false, x: x0, y: y0, w: r.w, h: 2 });
      } else if (kind === 'stairs') {
        // 階段の間: 部屋 ぜんぶが 大きな 階段。とちゅうに 横の 溝(はば 1〜2)が 1〜2本、すき間(3マス)を 通る
        const n = ri(1, 2);
        const used: number[] = [];
        for (let q = 0; q < n; q++) {
          const a0 = ri(3, AL - 5);
          if (used.some((u) => Math.abs(u - a0) < 4)) continue;
          used.push(a0);
          const th = ri(1, 2);
          const gap = ri(1, AC - 4);
          for (let c = 0; c < AC; c++) {
            if (c >= gap && c < gap + 3) continue;
            for (let d = 0; d < th; d++) {
              const [x, y] = at(a0 + d, c);
              if (!safe(x, y) && tiles[idx(x, y)] === FLOOR) setR(x, y, PIT);
            }
          }
        }
        myStrips.push({ kind: 'stairs', vertical: vert, x: r.x, y: r.y, w: r.w, h: r.h });
      } else if (kind === 'spiral') {
        // 塔の らせん階段: まわりを 回る 細い 階段(はば 2)と 内がわの 輪。あいだと まん中は 空。
        // 外の 輪の 2か所を 切って、内の 輪を 通って 回り こむ【仮】
        if (r.w < 12 || r.h < 12) continue;
        for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) if (!safe(x, y)) setR(x, y, PIT);
        const ring = (m: number) => {
          const x0 = r.x + m;
          const y0 = r.y + m;
          const x1 = r.x + r.w - 1 - m;
          const y1 = r.y + r.h - 1 - m;
          for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (x - x0 < 2 || x1 - x < 2 || y - y0 < 2 || y1 - y < 2) setR(x, y, FLOOR);
          myStrips.push(
            { kind: 'stairs', vertical: false, x: x0, y: y0, w: x1 - x0 + 1, h: 2 },
            { kind: 'stairs', vertical: false, x: x0, y: y1 - 1, w: x1 - x0 + 1, h: 2 },
            { kind: 'stairs', vertical: true, x: x0, y: y0 + 2, w: 2, h: y1 - y0 - 3 },
            { kind: 'stairs', vertical: true, x: x1 - 1, y: y0 + 2, w: 2, h: y1 - y0 - 3 },
          );
        };
        ring(0);
        ring(4);
        // 輪と 輪を つなぐ 短い 橋(2本。向かい あう 辺の まん中)
        const mid = AL >> 1;
        for (const c of [2, 3, AC - 4, AC - 3])
          for (const a of [mid - 1, mid]) {
            const [x, y] = at(a, c);
            setR(x, y, FLOOR);
          }
        // 外の 輪を 切る(入り口の そば 以外。2マス)
        const outer: [number, number][] = [];
        for (let y = r.y; y < r.y + r.h; y++)
          for (let x = r.x; x < r.x + r.w; x++) if ((x - r.x === 0 || r.x + r.w - 1 - x === 0 || y - r.y === 0 || r.y + r.h - 1 - y === 0) && !safe(x, y)) outer.push([x, y]);
        for (let q = 0; q < 2 && outer.length; q++) {
          const [x, y] = outer[ri(0, outer.length - 1)];
          // 輪の はば(2)ごと 切る
          const top = y - r.y < 2;
          const bot = r.y + r.h - 1 - y < 2;
          for (let o = 0; o < 2; o++)
            for (let d = 0; d < 2; d++) {
              const cx = top || bot ? x + o : x === r.x ? r.x + d : r.x + r.w - 1 - d;
              const cy = top ? r.y + d : bot ? r.y + r.h - 1 - d : y + o;
              if (inR(cx, cy) && !safe(cx, cy)) setR(cx, cy, PIT);
            }
        }
        // 崩れる 床: 内の 輪の 1か所
        const inner = [];
        for (let y = r.y + 4; y < r.y + r.h - 4; y++) for (let x = r.x + 4; x < r.x + r.w - 4; x++) if (tiles[idx(x, y)] === FLOOR && !safe(x, y)) inner.push(idx(x, y));
        if (inner.length > 10) myCrumbs.push(inner[ri(0, inner.length - 1)]);
        // まわりの 壁も なくす(塔の 外は 空)
        for (let y = r.y - 1; y <= r.y + r.h; y++)
          for (let x = r.x - 1; x <= r.x + r.w; x++) if (!inR(x, y) && inside(x, y) && tiles[idx(x, y)] === WALL) tiles[idx(x, y)] = PIT;
      } else if (kind === 'library') {
        // 書庫: 横に ならぶ 本だな(はば 1。絵は 2マスで 1つ)の 列。本だなの 間(はば 2)が 道。両はしと まん中に すき間
        const len = r.w - 6;
        const midGap = r.x + 3 + ri(Math.floor(len / 3), Math.floor((len * 2) / 3));
        for (let y = r.y + 2 + ri(0, 1); y < r.y + r.h - 2; y += 3)
          for (let x = r.x + 3; x + 1 < r.x + r.w - 3; x += 2) {
            if (x === midGap || x + 1 === midGap || x === midGap + 1) continue;
            const cells: [number, number][] = [[x, y], [x + 1, y]];
            if (cells.some(([cx, cy]) => safe(cx, cy) || tiles[idx(cx, cy)] !== FLOOR)) continue;
            addDeco('shelf', cells);
          }
      } else if (kind === 'islands') {
        for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) if (!safe(x, y)) setR(x, y, PIT);
        // 浮島 2〜3こ(3〜5マス 四方)
        const isl: [number, number][] = [];
        const n = ri(2, 3);
        for (let t = 0; t < 30 && isl.length < n; t++) {
          const s = ri(3, 5);
          const x0 = ri(r.x + 2, r.x + r.w - 2 - s);
          const y0 = ri(r.y + 2, r.y + r.h - 2 - s);
          const c: [number, number] = [x0 + (s >> 1), y0 + (s >> 1)];
          if (isl.some(([ix, iy]) => Math.abs(ix - c[0]) + Math.abs(iy - c[1]) < 6)) continue;
          for (let y = y0; y < y0 + s; y++) for (let x = x0; x < x0 + s; x++) setR(x, y, FLOOR);
          isl.push(c);
        }
        // 入り口 → 浮島(近い 順) → つぎの 入り口
        const order: [number, number][] = [ports[0]];
        const left = [...isl];
        while (left.length) {
          const [lx, ly] = order[order.length - 1];
          left.sort((p, q) => Math.abs(p[0] - lx) + Math.abs(p[1] - ly) - (Math.abs(q[0] - lx) + Math.abs(q[1] - ly)));
          order.push(left.shift()!);
        }
        const far = ports.reduce((b, p) => (Math.abs(p[0] - ports[0][0]) + Math.abs(p[1] - ports[0][1]) > Math.abs(b[0] - ports[0][0]) + Math.abs(b[1] - ports[0][1]) ? p : b));
        order.push(far);
        for (let i = 1; i < order.length; i++) {
          const cells = lane(order[i - 1][0], order[i - 1][1], order[i][0], order[i][1], 2, rng() < 0.5);
          // 1本は 崩れる 橋(まん中 2〜3マス)
          if (!myCrumbs.length && cells.length >= 4 && rng() < 0.6) myCrumbs.push(...cells.slice(Math.floor(cells.length / 2) - 1, Math.floor(cells.length / 2) + 1));
        }
        // まわりの 壁も なくして 空に 浮かせる
        for (let y = r.y - 1; y <= r.y + r.h; y++)
          for (let x = r.x - 1; x <= r.x + r.w; x++) if (!inR(x, y) && inside(x, y) && tiles[idx(x, y)] === WALL) tiles[idx(x, y)] = PIT;
      } else if (kind === 'ring') {
        const m = 2;
        if (r.w < 9 || r.h < 9) continue;
        for (let y = r.y + m; y < r.y + r.h - m; y++) for (let x = r.x + m; x < r.x + r.w - m; x++) if (!safe(x, y)) setR(x, y, PIT);
        const cx = r.x + (r.w >> 1);
        const cy = r.y + (r.h >> 1);
        const a = lane(r.x + m, cy, r.x + r.w - m - 1, cy, 2, true);
        const b2 = lane(cx, r.y + m, cx, r.y + r.h - m - 1, 2, false);
        const mid = [...a, ...b2].filter((c) => Math.abs((c % w) - cx) + Math.abs(Math.floor(c / w) - cy) === 2);
        myCrumbs.push(...mid.slice(0, 2));
        // まん中の 足場
        for (let y = cy - 1; y <= cy + 2; y++) for (let x = cx - 1; x <= cx + 2; x++) setR(x, y, FLOOR);
        // 回廊の すみに 騎士の 像
        for (const [x, y] of [[r.x, r.y], [r.x + r.w - 1, r.y], [r.x, r.y + r.h - 1], [r.x + r.w - 1, r.y + r.h - 1]] as [number, number][])
          if (!safe(x, y) && tiles[idx(x, y)] === FLOOR) addDeco('knight', [[x, y]]);
      } else if (kind === 'pillars') {
        const ox = ri(0, 1);
        const oy = ri(0, 1);
        for (let y = r.y + 2 + oy; y + 1 < r.y + r.h - 2; y += 4)
          for (let x = r.x + 2 + ox; x + 1 < r.x + r.w - 2; x += 4)
            if (![0, 1].some((a) => [0, 1].some((b) => safe(x + a, y + b))))
              addDeco(
                'pillar',
                ([[0, 0], [1, 0], [0, 1], [1, 1]] as [number, number][]).map(([dx, dy]) => [x + dx, y + dy]),
              );
        // 溝(はば 2)を 1〜2本。とちゅうに すき間
        const nn = ri(1, 2);
        for (let q = 0; q < nn; q++) {
          const hz = rng() < 0.5;
          const at = hz ? ri(r.y + 3, r.y + r.h - 5) : ri(r.x + 3, r.x + r.w - 5);
          const len = hz ? r.w : r.h;
          const gap = ri(2, len - 4);
          for (let i = 0; i < len; i++) {
            if (i === gap || i === gap + 1) continue;
            for (let d = 0; d < 2; d++) {
              const x = hz ? r.x + i : at + d;
              const y = hz ? at + d : r.y + i;
              if (!safe(x, y) && tiles[idx(x, y)] === FLOOR) setR(x, y, PIT);
            }
          }
        }
      } else {
        const ox = ri(1, 3);
        const oy = ri(1, 3);
        for (let y = r.y + oy; y + 1 < r.y + r.h - 1; y += 4)
          for (let x = r.x + ox; x + 1 < r.x + r.w - 1; x += 4) {
            if ([0, 1].some((a) => [0, 1].some((b) => safe(x + a, y + b)))) continue;
            for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) setR(x + dx, y + dy, PIT);
          }
      }
      for (const c of myCrumbs) tiles[c] = CRUMB;
      if (ok()) {
        lastKind = kind;
        for (const c of myCrumbs) tiles[c] = FLOOR;
        roomCrumbs.push(...myCrumbs);
        strips.push(...myStrips);
        deco.push(...myDeco);
        done = true;
        break;
      }
      restore();
    }
    if (!done) restore();
  });
  // 行けなく なった 床(穴に かこまれた 島)は 空に
  {
    const r = reach();
    for (let i = 0; i < w * h; i++) if (tiles[i] === FLOOR && !r[i]) tiles[i] = PIT;
  }
  // 崩れる 床: 太い 橋の 上(2〜3マス)と 部屋の 穴の ふち【仮】
  const crumbs: number[] = [];
  for (const part of bridges) {
    if (rng() < 0.45) continue;
    // はじまりの 部屋に つながる 橋は 崩さない
    if (part.some((c) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => roomOf[idx((c % w) + dx, Math.floor(c / w) + dy)] === 0))) continue;
    const cand = part.filter((c) => tiles[c] === FLOOR && !doorCells.has(c) && !nearRoom(c % w, Math.floor(c / w)));
    if (cand.length < 4) continue;
    const mid = cand[Math.floor(cand.length / 2)];
    const mx = mid % w;
    const my = Math.floor(mid / w);
    for (const c of cand) if (Math.abs((c % w) - mx) + Math.abs(Math.floor(c / w) - my) <= 1) crumbs.push(c);
  }
  allRooms.forEach((r, k) => {
    if (k === 0 || k === f.rooms.length - 1 || k === bossRoom || rng() < 0.5) return;
    for (let t = 0; t < 20; t++) {
      const x = ri(r.x + 1, r.x + r.w - 2);
      const y = ri(r.y + 1, r.y + r.h - 2);
      const c = idx(x, y);
      const pitNear = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => tiles[idx(x + dx, y + dy)] === PIT);
      if (tiles[c] !== FLOOR || !pitNear || [...doorCells].some((d) => Math.abs((d % w) - x) <= 2 && Math.abs(Math.floor(d / w) - y) <= 2)) continue;
      for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
        const e = idx(x + dx, y + dy);
        if (tiles[e] === FLOOR && !crumbs.includes(e)) crumbs.push(e);
      }
      break;
    }
  });
  for (const c of roomCrumbs) if (tiles[c] === FLOOR && !crumbs.includes(c)) crumbs.push(c);
  for (const c of crumbs) tiles[c] = CRUMB;
  // 2026-12-07 企画者「進む 道が なかったのは まずい」→ 崩れる 床を 通らなくても 先へ 行ける 道を かならず のこす。
  // ふさいで しまう 崩れる 床は ふつうの 床に もどす(崩れる 床を いちばん 少なく 通る 道の 上だけ)
  if (!ok(true)) {
    const cost = new Int32Array(w * h).fill(1 << 30);
    const prev = new Int32Array(w * h).fill(-1);
    const s0 = idx(Math.floor(f.start.x / CELL), Math.floor(f.start.z / CELL));
    cost[s0] = 0;
    const dq: number[] = [s0];
    let head = 0;
    // 0-1 の はば 優先(崩れる 床 = 1・ほか = 0)。かんたんに 何回か 回す
    while (head < dq.length) {
      const c = dq[head++];
      const cx = c % w;
      const cy = Math.floor(c / w);
      for (const [dx, dy] of D4) {
        if (!inside(cx + dx, cy + dy)) continue;
        const n = idx(cx + dx, cy + dy);
        const t = tiles[n];
        if (t !== FLOOR && t !== DOOR && t !== CRUMB) continue;
        const nc = cost[c] + (t === CRUMB ? 1 : 0);
        if (nc < cost[n]) (cost[n] = nc), (prev[n] = c), dq.push(n);
      }
    }
    for (const g of mustReach) for (let c = g; c >= 0 && c !== s0; c = prev[c]) if (tiles[c] === CRUMB) tiles[c] = FLOOR;
  }
  {
    const keep = crumbs.filter((c) => tiles[c] === CRUMB);
    crumbs.length = 0;
    crumbs.push(...keep);
  }
  // 転がる 岩: 長い 橋(8マス 以上)の 1〜2本。はじまりの 部屋の となりの 橋は なし【仮】
  const rocks: RockLane[] = [];
  const longB = bridges
    .map((part) => {
      const xs = part.map((c) => c % w);
      const ys = part.map((c) => Math.floor(c / w));
      const horiz = Math.max(...xs) - Math.min(...xs) > Math.max(...ys) - Math.min(...ys);
      const len = horiz ? Math.max(...xs) - Math.min(...xs) + 1 : Math.max(...ys) - Math.min(...ys) + 1;
      return { part, xs, ys, horiz, len };
    })
    .filter((b) => b.len >= 7 && !b.part.some((c) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => roomOf[idx((c % w) + dx, Math.floor(c / w) + dy)] === 0)));
  for (let k = longB.length - 1; k > 0; k--) {
    const j = Math.floor(rng() * (k + 1));
    [longB[k], longB[j]] = [longB[j], longB[k]];
  }
  for (const b of longB.slice(0, ri(1, 2))) {
    // 岩は 橋の まん中の 線を 転がる(細い 橋は のこった 列)
    const live = b.part.filter((c) => tiles[c] !== PIT);
    const lx = live.map((c) => c % w);
    const ly = live.map((c) => Math.floor(c / w));
    // 細い 橋は のこった 列の まん中(はば 2 なら 2列の さかい)
    const line = (vs: number[]) => {
      const lo = Math.min(...vs);
      const hi = Math.max(...vs);
      if (hi === lo) return lo + 0.5;
      const nLo = vs.filter((v) => v === lo).length;
      const nHi = vs.filter((v) => v === hi).length;
      return nLo > nHi * 1.5 ? lo + 0.5 : nHi > nLo * 1.5 ? hi + 0.5 : (lo + hi + 1) / 2;
    };
    const cx = line(lx);
    const cy = line(ly);
    const flip = rng() < 0.5;
    const a = b.horiz ? { x: Math.min(...lx) * CELL, z: cy * CELL } : { x: cx * CELL, z: Math.min(...ly) * CELL };
    const e = b.horiz ? { x: (Math.max(...lx) + 1) * CELL, z: cy * CELL } : { x: cx * CELL, z: (Math.max(...ly) + 1) * CELL };
    const [p, q] = flip ? [e, a] : [a, e];
    const every = 3 + rng() * 1.5;
    const phase = rng() * 3;
    // 2026-12-22 企画者「ステージ32で、一本道で岩が転がってきて通れなくて詰む」→ はば 1マスの 橋(よける 場所が ない)には 岩を 転がさない
    // (乱数の 使い方は 前と 同じ = ほかの 形は 変わらない)
    const perLine = new Map<number, number>();
    for (const c of live) {
      const k = b.horiz ? c % w : Math.floor(c / w);
      perLine.set(k, (perLine.get(k) ?? 0) + 1);
    }
    const thin = [...perLine.values()].filter((n) => n < 2).length;
    if (thin * 2 >= perLine.size) continue;
    rocks.push({ ax: p.x, az: p.z, bx: q.x, bz: q.z, every, phase });
  }
  // 近道の 扉: 奥の 部屋(ワープ・ボスの 部屋の 前まで)から はじまりの 部屋(だめなら 2つめの 部屋)へ、空に かかる 細い 橋を かける。扉は 奥の 部屋の がわ
  const shortcut = makeShortcut(f, roomOf, boss);
  // 2026-12-14 たての 橋は 階段(部屋と 部屋を 階段で つなぐ)。のこった マスの はんい
  for (const part of bridges) {
    const live = part.filter((c) => tiles[c] !== PIT);
    if (live.length < 3) continue;
    const xs = live.map((c) => c % w);
    const ys = live.map((c) => Math.floor(c / w));
    const x0 = Math.min(...xs);
    const y0 = Math.min(...ys);
    const bw = Math.max(...xs) - x0 + 1;
    const bh = Math.max(...ys) - y0 + 1;
    if (bh > bw) strips.unshift({ kind: 'stairs', vertical: true, x: x0, y: y0, w: bw, h: bh });
  }
  const halls: CastleHall[] = allRooms.map((r, k) => ({ kind: themes[k], x: r.x, y: r.y, w: r.w, h: r.h }));
  // 王座(ボスの 部屋の 北の 壁ぎわ まん中。2マス)。入り口を ふさぐ ときは 置かない
  if (bossRoom >= 0) {
    const r = f.rooms[bossRoom];
    const cx = r.x + (r.w >> 1) - 1;
    const cells = [idx(cx, r.y), idx(cx + 1, r.y)];
    const open = (x: number, y: number) => inside(x, y) && tiles[idx(x, y)] !== WALL && tiles[idx(x, y)] !== PIT;
    if (cells.every((c) => tiles[c] === FLOOR) && ![cx - 1, cx, cx + 1, cx + 2].some((x) => open(x, r.y - 1))) {
      for (const c of cells) tiles[c] = WALL;
      if (ok(true)) deco.push({ kind: 'throne', x: (cx + 1) * CELL, z: (r.y + 0.5) * CELL, cells });
      else for (const c of cells) tiles[c] = FLOOR;
    }
  }
  // 窓(礼拝堂は ステンドグラス): 部屋の 北の 壁の 面に 4マスごと
  allRooms.forEach((r, k) => {
    const kind = themes[k] === 'chapel' ? 'glass' : 'window';
    for (let x = r.x + 2; x < r.x + r.w - 2; x += 4) {
      const y = r.y - 1;
      if (!inside(x, y) || tiles[idx(x, y)] !== WALL || tiles[idx(x, r.y)] === PIT) continue;
      if (tiles[idx(x - 1, y)] !== WALL || tiles[idx(x + 1, y)] !== WALL) continue;
      deco.push({ kind, x: (x + 0.5) * CELL, z: r.y * CELL, cells: [] });
    }
  });
  f.castle = { shortcut, rocks, crumbs, halls, strips, deco };
  return f;
}

/** 近道の 橋を さがして かける(見つからなければ null) */
function makeShortcut(f: Floor, roomOf: Int16Array, boss: boolean): CastleInfo['shortcut'] {
  const { w, h, tiles } = f;
  const idx = (x: number, y: number) => y * w + x;
  const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h;
  const last = f.rooms.length - (boss ? 3 : 2);
  for (const t of [0, 1])
  for (let k = last; k >= t + 3; k--) {
    // 通って よい マス: 空(となりに ほかの 床が ない)・部屋 k か はじまりの 部屋の まわりの 壁
    const ringOf = (x: number, y: number): number => {
      let who = -2;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          if (!inside(x + dx, y + dy)) continue;
          const tt = tiles[idx(x + dx, y + dy)];
          const r = roomOf[idx(x + dx, y + dy)];
          if (tt === WALL || tt === PIT) continue;
          const o = r === t || r === k ? r : -1;
          if (who === -2) who = o;
          else if (who !== o) return -1;
        }
      return who;
    };
    const okCell = (x: number, y: number) => {
      const tt = tiles[idx(x, y)];
      if (tt !== PIT && tt !== WALL) return false;
      const r = ringOf(x, y);
      return r === -2 || ((r === t || r === k) && tt === WALL);
    };
    const touches = (x: number, y: number, room: number) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => inside(x + dx, y + dy) && roomOf[idx(x + dx, y + dy)] === room && tiles[idx(x + dx, y + dy)] === FLOOR);
    const prev = new Int32Array(w * h).fill(-1);
    const q: number[] = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (tiles[idx(x, y)] === WALL && okCell(x, y) && touches(x, y, k)) (prev[idx(x, y)] = idx(x, y)), q.push(idx(x, y));
    let goal = -1;
    for (let qi = 0; qi < q.length && goal < 0; qi++) {
      const c = q[qi];
      const cx = c % w;
      const cy = Math.floor(c / w);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (!inside(nx, ny) || prev[idx(nx, ny)] >= 0 || !okCell(nx, ny)) continue;
        prev[idx(nx, ny)] = c;
        if (tiles[idx(nx, ny)] === WALL && touches(nx, ny, t)) {
          goal = idx(nx, ny);
          break;
        }
        q.push(idx(nx, ny));
      }
    }
    if (goal < 0) continue;
    const path: number[] = [];
    for (let c = goal; ; c = prev[c]) {
      path.push(c);
      if (prev[c] === c) break;
    }
    if (path.length > 26) continue;
    for (const c of path) tiles[c] = FLOOR;
    // 扉 = 部屋 k の 壁の マス(path の さいご)
    const d = path[path.length - 1];
    tiles[d] = DOOR;
    const c = cellToWorld(d % w, Math.floor(d / w));
    return { cells: [d], room: k, x: c.x, z: c.z };
  }
  return null;
}

/** 街・アジト・装備屋(2026-11-30 企画者「ドラクエの 街 みたいな 感じ」)。歩ける 場所 */
export type PlaceKind = 'town' | 'hideout' | 'shop';
/** 近づくと ボタンが 出る 場所(入る・話す・回す) */
export interface PlaceSpot {
  id: 'shop' | 'hideout' | 'gachaW' | 'gachaG' | 'npc' | 'clerk' | 'out' | 'box' | 'farmer' | 'rumor';
  x: number;
  z: number;
  r: number;
}
/** 街・アジト・装備屋の 地図。建物は 壁の かたまり・ガチャの 機械と カウンターは 置き物(歩けない) */
/** opts.ranch = 街に 牧場を 出す(ワールド3 に 行った あと。2026-12-04 企画者「ワールド3 行ったら 街の 右下に 牧場」) */
export function placeFloor(kind: PlaceKind, opts: { ranch?: boolean; rumor?: boolean } = {}): { floor: Floor; spots: PlaceSpot[] } {
  const W = kind === 'town' ? 20 : kind === 'hideout' ? 9 : 12;
  const H = kind === 'town' ? 16 : kind === 'hideout' ? 16 : 11;
  const tiles = new Uint8Array(W * H);
  const set = (x0: number, y0: number, x1: number, y1: number, t: number) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) tiles[y * W + x] = t;
  };
  const C = (cx: number, cy: number) => cellToWorld(cx, cy);
  const spots: PlaceSpot[] = [];
  let start = C(Math.floor(W / 2), H - 3);
  if (kind === 'town') {
    // 広場。北に 装備屋(左)と アジト(右)。2つの 間に ガチャの 機械 2台
    set(1, 1, W - 2, H - 2, FLOOR);
    set(1, 1, 6, 5, WALL);
    // 2026-12-05 企画者「アジトと 装備屋は 位置 合わせて」(絵の 下の はしを そろえた)→ アジトも 装備屋と 同じ 行まで
    set(12, 1, 18, 5, WALL);
    tiles[4 * W + 8] = PROP;
    tiles[4 * W + 10] = PROP;
    // 井戸(広場の 左)と 花だん(右)。歩けない
    tiles[10 * W + 4] = PROP;
    tiles[10 * W + 15] = PROP;
    // 倉庫の 箱(2026-12-01 企画者「街で いらない アイテムを 入れられる 箱」)。
    // 2026-12-01 企画者「倉庫の 位置 邪魔。分かりやすくて 邪魔に ならない ところ」→ 広場の 左はし(装備屋の 下・木の 前)。右から 開ける
    tiles[7 * W + 1] = PROP;
    // 2026-12-01 企画者「倉庫 下からも 開けれる ように」→ 右と 下の 2か所
    spots.push({ id: 'box', ...C(2.3, 7), r: 1.2 }, { id: 'box', ...C(1, 8.3), r: 1.2 });
    spots.push({ id: 'shop', ...C(3.5, 6), r: 1.6 }, { id: 'hideout', ...C(15, 6), r: 1.6 }, { id: 'gachaW', ...C(8, 5.2), r: 1.2 }, { id: 'gachaG', ...C(10, 5.2), r: 1.2 });
    // 牧場(右下・さくの 中は 入れない)と その 前(左)に 農家の おじさん。2026-12-04 企画者「牧場の 前に 農家の おじさん」
    if (opts.ranch) {
      set(15, 11, 18, 14, PROP);
      tiles[12 * W + 13] = PROP;
      spots.push({ id: 'farmer', ...C(13, 13.3), r: 1.6 }, { id: 'farmer', ...C(12, 12), r: 1.4 });
    }
    // うわさ好きの 女の人(左下。2026-12-09 企画者「ワールド3 クリアしたら 街の 左下に 女の人」)→ MONZ DEFENSE
    if (opts.rumor) {
      tiles[13 * W + 3] = PROP;
      spots.push({ id: 'rumor', ...C(4.3, 13), r: 1.5 }, { id: 'rumor', ...C(3, 11.8), r: 1.3 });
    }
    start = C(9.5, 11);
  } else if (kind === 'hideout') {
    // 短い 通路。いちばん 奥(北)に 襖、その 前に 人
    set(3, 1, 5, H - 2, FLOOR);
    // 出口: 手前の 壁に あいた 入口(外の 光が 入る)
    set(4, H - 1, 4, H - 1, FLOOR);
    spots.push({ id: 'npc', ...C(4, 3.2), r: 1.8 }, { id: 'out', ...C(4, H - 1.6), r: 1.4 });
    start = C(4, H - 4);
  } else {
    // 装備屋: 部屋の まん中に カウンター(その うしろに 店の 人)
    set(1, 1, W - 2, H - 2, FLOOR);
    set(3, 3, 8, 3, PROP);
    set(5, H - 1, 6, H - 1, FLOOR);
    spots.push({ id: 'clerk', ...C(5.5, 4.6), r: 1.8 }, { id: 'out', ...C(5.5, H - 1.6), r: 1.4 });
    start = C(5.5, H - 4);
  }
  const room: Room = { x: 1, y: 1, w: W - 2, h: H - 2 };
  return { floor: { w: W, h: H, tiles, rooms: [room], doors: [], start, exit: { x: -999, z: -999 }, props: [], decals: [], signs: [], sides: [] }, spots };
}
