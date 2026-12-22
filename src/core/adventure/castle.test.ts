import { describe, expect, it } from 'vitest';
import { CELL, CRUMB, DOOR, FLOOR, PIT, WALL, cellToWorld, generateCastle } from './dungeon';
import { CASTLE, gearItem, isCastle, newAdventure, stepAdventure, type AdvState } from './sim';
import { BODY_LIST, HEAD_LIST, WEAPON_LIST } from '../rpg/roles';

const ST = { hp: 50, power: 50, tough: 50, speed: 50, tech: 50 };
const idle = { mx: 0, mz: 0, attack: false };
const run = (s: AdvState, sec: number) => {
  for (let t = 0; t < sec; t += 1 / 30) stepAdventure(s, idle, 1 / 30);
};
/** 敵を 消す(しかけだけ 見る) */
const calm = (s: AdvState) => {
  s.mobs = [];
  s.floor.castle!.rocks = [];
  s.rockNext = [];
};

describe('天空の城(ワールド4)', () => {
  it('崩れる 床を 通らなくても はじまりから ワープまで 行ける(2026-12-07 進めなかった)', () => {
    for (let st = 31; st <= 40; st++) {
      const f = generateCastle(st, st === 35 || st === 40);
      const s0 = Math.floor(f.start.z / CELL) * f.w + Math.floor(f.start.x / CELL);
      const ex = Math.floor(f.exit.z / CELL) * f.w + Math.floor(f.exit.x / CELL);
      const seen = new Set([s0]);
      const q = [s0];
      for (let i = 0; i < q.length; i++)
        for (const d of [1, -1, f.w, -f.w]) {
          const n = q[i] + d;
          const t = f.tiles[n];
          if (!seen.has(n) && (t === FLOOR || t === DOOR)) (seen.add(n), q.push(n));
        }
      expect(seen.has(ex), `stage ${st}`).toBe(true);
    }
  });
  it('ステージ 31〜40 が 天空の城', () => {
    expect(isCastle(30)).toBe(false);
    expect(isCastle(31)).toBe(true);
    expect(isCastle(40)).toBe(true);
  });
  it('ステージごとに いつも 同じ 形・穴が ある・近道の 扉が ある', () => {
    for (let st = 31; st <= 40; st++) {
      const a = generateCastle(st, st % 5 === 0);
      const b = generateCastle(st, st % 5 === 0);
      expect(Array.from(a.tiles)).toEqual(Array.from(b.tiles));
      expect(Array.from(a.tiles).filter((t) => t === PIT).length).toBeGreaterThan(100);
      expect(a.castle?.shortcut).toBeTruthy();
      expect(a.castle!.crumbs.length).toBeGreaterThan(0);
    }
  });
  it('入る たびに 同じ 形(種が ちがっても)', () => {
    const a = newAdventure(1, ST, 33);
    const b = newAdventure(999, ST, 33);
    expect(Array.from(a.floor.tiles)).toEqual(Array.from(b.floor.tiles));
    expect(a.mobs.map((m) => [m.mobKind, m.x, m.z])).toEqual(b.mobs.map((m) => [m.mobKind, m.x, m.z]));
  });
  it('はじまりから 出口と 扉まで 歩いて 行ける(扉は 開けた と みなす)', () => {
    for (let st = 31; st <= 40; st++) {
      const f = generateCastle(st, st % 5 === 0);
      const seen = new Uint8Array(f.w * f.h);
      const s0 = Math.floor(f.start.z / CELL) * f.w + Math.floor(f.start.x / CELL);
      const q = [s0];
      seen[s0] = 1;
      while (q.length) {
        const c = q.pop()!;
        for (const d of [1, -1, f.w, -f.w]) {
          const n = c + d;
          if (n >= 0 && n < seen.length && !seen[n] && [FLOOR, DOOR, CRUMB].includes(f.tiles[n])) (seen[n] = 1), q.push(n);
        }
      }
      expect(seen[Math.floor(f.exit.z / CELL) * f.w + Math.floor(f.exit.x / CELL)]).toBe(1);
      for (const d of f.doors) for (const c of d.cells) expect(seen[c]).toBe(1);
    }
  });
  it('穴に 落ちると 最初の 部屋で 倒れる', () => {
    const s = newAdventure(5, ST, 31);
    calm(s);
    const f = s.floor;
    const pit = Array.from(f.tiles).findIndex((t) => t === PIT);
    const w = cellToWorld(pit % f.w, Math.floor(pit / f.w));
    s.player.x = w.x;
    s.player.z = w.z;
    run(s, 0.1);
    expect(s.fall).toBeTruthy();
    expect(s.player.hp).toBeGreaterThan(0);
    run(s, CASTLE.fall + 0.1);
    expect(s.player.hp).toBe(0);
    expect(s.player.act).toBe('dead');
    expect([s.player.x, s.player.z]).toEqual([f.start.x, f.start.z]);
    expect(s.downAt).not.toBeUndefined();
  });
  it('崩れる 床: 乗ると 穴に なり、少しすると もどる', () => {
    const s = newAdventure(5, ST, 32);
    calm(s);
    const f = s.floor;
    const c = f.castle!.crumbs[0];
    const w = cellToWorld(c % f.w, Math.floor(c / f.w));
    s.player.x = w.x;
    s.player.z = w.z;
    run(s, 0.1);
    expect(f.tiles[c]).toBe(CRUMB);
    // 立ち去る
    s.player.x = f.start.x;
    s.player.z = f.start.z;
    run(s, CASTLE.crumb);
    expect(f.tiles[c]).toBe(PIT);
    run(s, CASTLE.back + 0.1);
    expect(f.tiles[c]).toBe(CRUMB);
  });
  it('近道の 扉: 奥の 部屋の 中から 近づくと 開く', () => {
    const s = newAdventure(5, ST, 34);
    calm(s);
    const sc = s.floor.castle!.shortcut!;
    expect(s.floor.tiles[sc.cells[0]]).toBe(DOOR);
    const r = s.floor.rooms[sc.room];
    // 扉の そばの 部屋の 中の マス
    let best = { x: 0, z: 0, d: 99 };
    for (let y = r.y; y < r.y + r.h; y++)
      for (let x = r.x; x < r.x + r.w; x++) {
        if (s.floor.tiles[y * s.floor.w + x] !== FLOOR) continue;
        const c = cellToWorld(x, y);
        const d = Math.hypot(c.x - sc.x, c.z - sc.z);
        if (d < best.d) best = { ...c, d };
      }
    s.player.x = best.x;
    s.player.z = best.z;
    run(s, 0.1);
    expect(s.shortcutOpen).toBe(true);
    expect(s.floor.tiles[sc.cells[0]]).toBe(FLOOR);
  });
  it('転がる 岩に 当たると ダメージと ふっとび', () => {
    const s = newAdventure(5, ST, 31);
    s.mobs = [];
    const l = s.floor.castle!.rocks[0];
    s.rockNext = s.floor.castle!.rocks.map(() => 999);
    s.rockNext[0] = 0;
    // 岩の 通り道の ふつうの 床に 立つ(崩れる 床は さける)
    for (let k = 0.5; k < 0.95; k += 0.05) {
      const x = l.ax + (l.bx - l.ax) * k;
      const z = l.az + (l.bz - l.az) * k;
      s.player.x = x;
      s.player.z = z;
      if (s.floor.tiles[Math.floor(z / CELL) * s.floor.w + Math.floor(x / CELL)] === FLOOR) break;
    }
    const hp = s.player.hp;
    let hit = false;
    for (let t = 0; t < 4 && !hit; t += 1 / 30) {
      stepAdventure(s, idle, 1 / 30);
      hit = s.player.hp < hp;
    }
    expect(hit).toBe(true);
    expect(s.shove).toBeTruthy();
  });
  it('落とす 装備は 下位 4種・B〜S(2026-12-15)', () => {
    const s = newAdventure(7, ST, 33);
    const low4 = new Set([...Object.values(WEAPON_LIST).flatMap((l) => l.slice(0, 4)), ...HEAD_LIST.slice(0, 4), ...BODY_LIST.slice(0, 4)]);
    const ranks = new Set<string>();
    const names = new Set<string>();
    for (let k = 0; k < 600; k++) {
      const it = gearItem(s, (['D', 'C', 'B', 'A', 'S'] as const)[k % 5]);
      if (it.kind !== 'gear') continue;
      ranks.add(it.rank);
      if (it.slot !== 'charm' && it.name) names.add(it.name);
    }
    expect([...ranks].sort()).toEqual(['A', 'B', 'S']);
    for (const n of names) expect(low4.has(n)).toBe(true);
    expect([...names].some((n) => n === '黒鉄の鎧' || n === '黒鉄のかぶと' || Object.values(WEAPON_LIST).some((l) => l[3] === n))).toBe(true);
  });
});

describe('転がる 岩(2026-12-15 企画者「穴が ある ところまで 転がるか、壁に 当たって 砕けて なくなる」)', () => {
  it('岩は 穴に 落ちるか 壁で 砕ける まで 転がる(すぐ 消えない)', () => {
    let drops = 0;
    let breaks = 0;
    for (let st = 31; st <= 40; st++) {
      const s = newAdventure(7, ST, st);
      if (!s.floor.castle!.rocks.length) continue;
      s.mobs = [];
      // 自分は 遠くで 無敵(岩だけ 見る)
      s.player.hp = s.player.maxHp = 1e9;
      s.dodgeUntil = 1e9;
      const seen = new Map<number, { d: number; drop: boolean }>();
      for (let t = 0; t < 12; t += 1 / 30) {
        stepAdventure(s, idle, 1 / 30);
        for (const r of s.rocks ?? []) seen.set(r.id, { d: r.d, drop: r.drop !== undefined });
        for (const e of s.events) if (e.kind === 'rockBreak') breaks++;
      }
      // 最後まで のこって いる 岩(まだ 転がって いる)は 見ない
      for (const r of s.rocks ?? []) seen.delete(r.id);
      for (const v of seen.values()) {
        if (v.drop) drops++;
        expect(v.d, `stage ${st}`).toBeGreaterThan(2);
      }
    }
    expect(drops).toBeGreaterThan(0);
    expect(breaks).toBeGreaterThan(0);
  });
});

describe('転がる 岩は はば 1マスの 橋には ない(2026-12-22)', () => {
  it('31〜50: 岩の 道は どこも よける はばが ある', () => {
    for (let lv = 31; lv <= 50; lv++) {
      const f = generateCastle(lv, lv % 5 === 0);
      for (const l of f.castle!.rocks) {
        const horiz = Math.abs(l.bx - l.ax) > Math.abs(l.bz - l.az);
        const x = (l.ax + l.bx) / 2;
        const z = (l.az + l.bz) / 2;
        let w = 0;
        for (let d = -3; d <= 3; d++) {
          const cx = Math.floor((horiz ? x : x + d * CELL) / CELL);
          const cy = Math.floor((horiz ? z + d * CELL : z) / CELL);
          const t = f.tiles[cy * f.w + cx];
          if (t !== PIT && t !== WALL) w++;
        }
        expect(w).toBeGreaterThanOrEqual(2);
      }
    }
    expect(generateCastle(32).castle!.rocks.length).toBe(0);
  });
});
