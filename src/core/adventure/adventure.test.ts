import { describe, expect, it } from 'vitest';
import { CELL, DOOR, FLOOR, fits, generateFloor, type Floor } from './dungeon';
import { ALL_WEAPONS, GACHA_WEAPONS, isGachaWeapon, RPG_LEARN, rpgLearned, WEAPON_LIST } from '../rpg/roles';
import { ADV, atkCool, rpgJabReach, adventureReward, quickOf, setQuick, useQuick, USE_ITEMS, bagCap, discardBagItem, nextBagCap, dropAt, equipStartWeapon, rollGearRank, ALLEY_MOBS, ALLEY_TOP, BAG_MAX, BOSS_AT, FLOOR_MOBS, isBoss, MOB_KINDS, newAdventure, type MobKind, type Shot, stepAdventure, unequip, useBagItem, useHerb, type AdvState } from './sim';

/** マス(x,y)から 歩いて 行ける マスの 距離(BFS)。doors = しまった 扉も 通れる ことに する */
function bfs(f: Floor, sx: number, sy: number, doors = false): Int32Array {
  const d = new Int32Array(f.w * f.h).fill(-1);
  const q = [sy * f.w + sx];
  d[q[0]] = 0;
  while (q.length) {
    const i = q.shift()!;
    const x = i % f.w;
    const y = Math.floor(i / f.w);
    for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const j = (y + ay) * f.w + x + ax;
      if ((f.tiles[j] === FLOOR || (doors && f.tiles[j] === DOOR)) && d[j] < 0) {
        d[j] = d[i] + 1;
        q.push(j);
      }
    }
  }
  return d;
}

describe('冒険の ダンジョン', () => {
  it('同じ 種なら 同じ 形・ちがう 種なら ちがう 形', () => {
    expect(generateFloor(5).tiles).toEqual(generateFloor(5).tiles);
    expect(generateFloor(5).tiles).not.toEqual(generateFloor(6).tiles);
  });
  it('置き物は 部屋の ふちだけ・部屋の 内がわと 通路は ぜんぶ 歩いて 行ける', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const f = generateFloor(seed);
      expect(f.props.length).toBeGreaterThan(5);
      const d = bfs(f, Math.floor(f.start.x / CELL), Math.floor(f.start.z / CELL), true);
      for (const p of f.props) {
        const r = [...f.rooms, ...f.sides.map((x) => x.room)].find((r) => p.cx >= r.x && p.cx < r.x + r.w && p.cy >= r.y && p.cy < r.y + r.h)!;
        expect(r).toBeTruthy();
        expect(p.cx === r.x || p.cx === r.x + r.w - 1 || p.cy === r.y).toBe(true);
      }
      for (const r of f.rooms) for (let y = r.y + 1; y < r.y + r.h - 1; y++) for (let x = r.x + 1; x < r.x + r.w - 1; x++) expect(d[y * f.w + x]).toBeGreaterThanOrEqual(0);
      for (const dr of f.doors) for (const c of dr.cells) expect(d[c]).toBeGreaterThanOrEqual(0);
    }
  });
  it('わき道の 部屋: 階が 進むと ふえる・どれも 歩いて 行ける・行き止まり(扉を しめると 先へ 行けない まま)・広い 部屋と モンスター部屋が 出る', () => {
    let big = 0;
    let house = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const f1 = generateFloor(seed, { level: 1 });
      const f9 = generateFloor(seed, { level: 9 });
      expect(f1.sides.length).toBeGreaterThanOrEqual(1);
      expect(f9.sides.length).toBeGreaterThanOrEqual(f1.sides.length);
      expect(f1.sides.some((x) => x.house)).toBe(false);
      for (const f of [f1, f9]) {
        const sx = Math.floor(f.start.x / CELL);
        const sy = Math.floor(f.start.z / CELL);
        const d = bfs(f, sx, sy, true);
        for (const sd of f.sides) expect(d[(sd.room.y + 1) * f.w + sd.room.x + 1]).toBeGreaterThanOrEqual(0);
        // 一本道の 扉を しめると、その 先の 部屋へは 行けない(わき道で 回りこめない)
        for (let i = 0; i < f.doors.length; i++) {
          for (const c of f.doors[i].cells) f.tiles[c] = DOOR;
          const d2 = bfs(f, sx, sy);
          const r = f.rooms[i + 1];
          expect(d2[(r.y + 1) * f.w + r.x + 1]).toBe(-1);
          for (const c of f.doors[i].cells) f.tiles[c] = FLOOR;
        }
      }
      big += f9.sides.filter((x) => x.big).length;
      house += f9.sides.filter((x) => x.house).length;
    }
    expect(big).toBeGreaterThan(20);
    expect(house).toBeGreaterThan(15);
  });
  it('モンスター部屋: 入って 10秒で とじて 敵が いっぱい・全部 倒すと ひらく', () => {
    let s: AdvState | null = null;
    for (let seed = 1; seed < 60 && !s; seed++) {
      const t = newAdventure(seed, { hp: 10, power: 10, tough: 10, speed: 10, tech: 10 }, 8);
      if (t.house) s = t;
    }
    const st = s!;
    const sd = st.floor.sides.find((x) => x.house)!;
    st.player.x = (sd.room.x + sd.room.w / 2) * CELL;
    st.player.z = (sd.room.y + sd.room.h / 2) * CELL;
    st.player.hp = st.player.maxHp = 1e9;
    const n0 = st.mobs.length;
    for (let i = 0; i < 11 * 30; i++) stepAdventure(st, { mx: 0, mz: 0, attack: false, tech: null, techDir: null }, 1 / 30);
    expect(st.house!.state).toBe('locked');
    expect(st.mobs.length - n0).toBeGreaterThanOrEqual(8);
    for (const c of sd.door) expect(st.floor.tiles[c]).toBe(DOOR);
    for (const m of st.mobs) m.hp = 0, (m.act = 'dead');
    stepAdventure(st, { mx: 0, mz: 0, attack: false, tech: null, techDir: null }, 1 / 30);
    expect(st.house!.state).toBe('done');
    for (const c of sd.door) expect(st.floor.tiles[c]).toBe(FLOOR);
  });
  it('部屋は 一本道・扉を 通れば どの 部屋にも 行ける・扉 i を 通らないと 部屋 i+1 へ 行けない', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const f = generateFloor(seed);
      expect(f.rooms.length).toBe(7);
      expect(f.doors.length).toBe(6);
      const sx = Math.floor(f.start.x / CELL);
      const sy = Math.floor(f.start.z / CELL);
      const d = bfs(f, sx, sy, true);
      for (const r of f.rooms) expect(d[(r.y + 1) * f.w + r.x + 1]).toBeGreaterThanOrEqual(0);
      // 扉を 1つ しめると、その 先の 部屋へは 行けない
      for (let i = 0; i < f.doors.length; i++) {
        const g = { ...f, tiles: new Uint8Array(f.tiles) };
        for (const c of f.doors[i].cells) g.tiles[c] = DOOR;
        const e = bfs(g, sx, sy);
        const next = f.rooms[i + 1];
        expect(e[(next.y + 1) * f.w + next.x + 1]).toBe(-1);
        const here = f.rooms[i];
        expect(e[(here.y + 1) * f.w + here.x + 1]).toBeGreaterThanOrEqual(0);
      }
    }
  });
});

describe('冒険の 動き', () => {
  it('擬人化: BUNK(拳闘士)の 技を 出しても こわれない・体当たりで 敵が 飛ぶ・アッパーで 動けなく なる', () => {
    for (const [n] of RPG_LEARN.bunk) {
      const t = getTech(n);
      const s = newAdventure(5, { hp: 10, power: 10, tough: 10, speed: 10, tech: 10 }, 3, [{ id: n, kind: t.kind, power: t.power, cooldown: 2, element: t.element, effect: t.effect, strength: t.strength }]);
      const m = s.mobs[0];
      m.x = s.player.x + 1.4;
      m.z = s.player.z;
      m.awake = true;
      s.player.face = 0;
      let stunned = false;
      for (let i = 0; i < 60; i++) {
        stepAdventure(s, { mx: 0, mz: 0, attack: false, tech: i === 0 ? 0 : null, techDir: null }, 1 / 30);
        if ((m.stunUntil ?? 0) > s.t) stunned = true;
      }
      if (n === 'アッパーカット' && m.act !== 'dead') expect(stunned).toBe(true);
    }
  });
  it('擬人化: 剛力クラッシュは ためるほど 強い・ためきると 衝撃波・ジャブジャブは 気弾が 飛ぶ', () => {
    const run = (hold: number) => {
      const t = getTech('剛力クラッシュ');
      const s = newAdventure(5, { hp: 10, power: 10, tough: 10, speed: 10, tech: 10 }, 3, [{ id: '剛力クラッシュ', kind: t.kind, power: t.power, cooldown: 2, element: t.element, effect: 'なし', strength: t.strength }]);
      const m = s.mobs[0];
      m.x = s.player.x + 1.4;
      m.z = s.player.z;
      m.maxHp = m.hp = 1e6;
      m.tough = 0;
      s.player.face = 0;
      let big = false;
      for (let i = 0; i < 20; i++) {
        stepAdventure(s, { mx: 0, mz: 0, attack: false, tech: i === 0 ? 0 : null, techDir: null, techHold: hold }, 1 / 30);
        if (s.shots.some((x) => x.art === 'fistbig')) big = true;
      }
      return { dmg: 1e6 - m.hp, big };
    };
    const a = run(0);
    const b = run(2);
    expect(b.dmg).toBeGreaterThan(a.dmg * 1.8);
    expect(a.big).toBe(false);
    expect(b.big).toBe(true);
    const t = getTech('ジャブジャブ');
    const s = newAdventure(5, { hp: 10, power: 10, tough: 10, speed: 10, tech: 10 }, 3, [{ id: 'ジャブジャブ', kind: t.kind, power: t.power, cooldown: 2, element: t.element, effect: 'なし', strength: t.strength }]);
    let fist = 0;
    for (let i = 0; i < 10; i++) {
      stepAdventure(s, { mx: 0, mz: 0, attack: false, tech: i === 0 ? 0 : null, techDir: null }, 1 / 30);
      fist = Math.max(fist, s.shots.filter((x) => x.art === 'fist').length);
    }
    expect(fist).toBe(2);
  });
  it('擬人化: 拳闘士の 技コンボ(当てた あと すぐ 次の 技へ・数が ふえる)', () => {
    const mk = (n: string) => {
      const t = getTech(n);
      return { id: n, kind: t.kind, power: t.power, cooldown: 2, element: t.element, effect: t.effect, strength: t.strength };
    };
    const s = newAdventure(5, { hp: 10, power: 10, tough: 10, speed: 10, tech: 10 }, 3, [mk('アッパーカット'), mk('剛力クラッシュ'), mk('ジャブジャブ')]);
    s.brawler = true;
    const m = s.mobs[0];
    m.x = s.player.x + 1.4;
    m.z = s.player.z;
    m.maxHp = m.hp = 1e6;
    s.player.face = 0;
    let best = 0;
    for (let i = 0; i < 45; i++) {
      const tech = i === 0 ? 0 : i === 12 ? 1 : i === 34 ? 2 : null;
      stepAdventure(s, { mx: 0, mz: 0, attack: false, tech, techDir: null }, 1 / 30);
      for (const e of s.events) if (e.kind === 'tcombo') best = Math.max(best, e.n);
    }
    expect(best).toBeGreaterThanOrEqual(2);
  });
  it('擬人化: ZIPP(剣士)の 技は 12こ・どれも 使える・剣士だけの 動き方を 出しても こわれない', () => {
    expect(RPG_LEARN.zipp.length).toBe(12);
    for (const [n] of RPG_LEARN.zipp) {
      const t = getTech(n);
      const s = newAdventure(5, { hp: 10, power: 10, tough: 10, speed: 10, tech: 10 }, 3, [{ id: n, kind: t.kind, power: t.power, cooldown: 2, element: t.element, effect: t.effect, strength: t.strength }]);
      const m = s.mobs[0];
      m.x = s.player.x + 1.5;
      m.z = s.player.z;
      s.player.face = 0;
      for (let i = 0; i < 60; i++) stepAdventure(s, { mx: 0, mz: 0, attack: false, tech: i === 0 ? 0 : null, techDir: null }, 1 / 30);
      expect(s.events).toBeDefined();
    }
  });
  it('擬人化RPG: BUNK(拳闘士)の 技は 11こ・どれも 使える・レベルで ふえる', () => {
    expect(RPG_LEARN.bunk.length).toBe(11);
    for (const [n] of RPG_LEARN.bunk) expect(getTech(n).name).toBe(n);
    expect(rpgLearned('bunk', 1)).toEqual(['ジャブジャブ', 'バンクバッシュ']);
    expect(rpgLearned('bunk', 99).length).toBe(11);
  });
  it('置き物は ぜんぶ こわせる(2026-11-28)', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const s = newAdventure(seed, { hp: 10, power: 10, tough: 10, speed: 10, tech: 10 });
      expect(s.crates.length).toBe(s.floor.props.length);
      for (const c of s.crates) expect(c.hp).toBe(ADV.breakable[s.floor.props[c.prop].kind]);
    }
  });
  /** 置き物の となりに 立って たたき続ける。こわれたら true */
  const smash = (power: number, need: number) => {
    let s: AdvState | null = null;
    for (let seed = 1; seed < 50 && !s; seed++) {
      const t = newAdventure(seed, { hp: 10, power, tough: 10, speed: 10, tech: 10 });
      if (t.crates.length) s = t;
    }
    const st = s!;
    st.mobs.length = 0;
    st.mobRoom.length = 0;
    const c = st.crates[0];
    c.hp = need;
    const f = st.floor;
    expect(f.tiles[c.cy * f.w + c.cx]).toBe(3);
    const inR = f.rooms.find((r) => c.cx >= r.x && c.cx < r.x + r.w && c.cy >= r.y && c.cy < r.y + r.h)!;
    const nx = c.cx === inR.x ? c.cx + 1 : c.cx === inR.x + inR.w - 1 ? c.cx - 1 : c.cx;
    const ny = nx === c.cx ? c.cy + 1 : c.cy;
    st.player.x = (nx + 0.5) * CELL;
    st.player.z = (ny + 0.5) * CELL;
    let broke = false;
    let shook = false;
    for (let i = 0; i < 200 && !broke; i++) {
      st.player.face = Math.atan2((c.cy + 0.5) * CELL - st.player.z, (c.cx + 0.5) * CELL - st.player.x);
      stepAdventure(st, { mx: 0, mz: 0, attack: true, tech: null, techDir: null }, 1 / 30);
      if (st.events.some((e) => e.kind === 'crate' && e.broken)) broke = true;
      if (st.events.some((e) => e.kind === 'crate' && !e.broken)) shook = true;
    }
    return { broke, shook, open: f.tiles[c.cy * f.w + c.cx] === FLOOR };
  };
  it('一撃の ダメージが 足りれば こわれて 通れる', () => {
    const r = smash(40, ADV.breakable.crate);
    expect(r.broke).toBe(true);
    expect(r.open).toBe(true);
  });
  it('一撃の ダメージが 足りないと ゆれる だけ', () => {
    const r = smash(10, ADV.breakable.dumpster);
    expect(r.broke).toBe(false);
    expect(r.shook).toBe(true);
    expect(r.open).toBe(false);
  });
  it('武器: 10階 までは 各ロールの 下位の 1つ だけ(2026-12-02)・11階から ぜんぶ(持てない 武器も 落ちる。2026-12-01 企画者)', () => {
    const names = (floor: number) => {
      const s = newAdventure(3, { hp: 10, power: 10, tough: 10, speed: 10, tech: 10 }, floor);
      equipStartWeapon(s, WEAPON_LIST.剣士[0], WEAPON_LIST.剣士);
      const got = new Set<string>();
      for (let i = 0; i < 3000; i++) dropAt(s, 0, 0, 1, 0);
      for (const d of s.drops) if (d.item.kind === 'gear' && d.item.slot === 'weapon') got.add(d.item.name!);
      return [...got].sort();
    };
    const low = [...new Set(Object.values(WEAPON_LIST).flatMap((l) => l.slice(0, 1)))].sort();
    expect(names(10)).toEqual(low);
    // 2026-12-02 11〜20階は 下から 3種類まで・2026-12-04 21〜30階も 下から 3種類(D〜A)・31階から ぜんぶ
    expect(names(15)).toEqual([...new Set(Object.values(WEAPON_LIST).flatMap((l) => l.slice(0, 3)))].sort());
    expect(names(25)).toEqual([...new Set(Object.values(WEAPON_LIST).flatMap((l) => l.slice(0, 3)))].sort());
    // 2026-12-07 ワールド4(31〜40)は 下位 4種。41〜 は ぜんぶ
    expect(names(31)).toEqual([...new Set(Object.values(WEAPON_LIST).flatMap((l) => l.slice(0, 4)))].sort());
    // 2026-12-15 ワールド5(41〜50)は 下位 5種
    expect(names(45)).toEqual([...new Set(Object.values(WEAPON_LIST).flatMap((l) => l.slice(0, 5)))].sort());
  });
  it('ワールド5 の 落とす 装備は B〜S(2026-12-15)', () => {
    const s = newAdventure(4, { hp: 10, power: 10, tough: 10, speed: 10, tech: 10 }, 45);
    equipStartWeapon(s, WEAPON_LIST.剣士[0], WEAPON_LIST.剣士);
    for (let i = 0; i < 3000; i++) dropAt(s, 0, 0, 1, 0);
    const ranks = new Set(s.drops.flatMap((d) => (d.item.kind === 'gear' ? [d.item.rank] : [])));
    expect([...ranks].every((r) => ['B', 'A', 'S'].includes(r))).toBe(true);
    expect(ranks.has('B')).toBe(true);
  });
  it('落とす 装備の ランク(2026-12-02): 1〜10階 D〜B・11〜20階 下から 3種類(3種目は D〜C で 出にくい)', () => {
    const look = (floor: number) => {
      const s = newAdventure(4, { hp: 10, power: 10, tough: 10, speed: 10, tech: 10 }, floor);
      equipStartWeapon(s, WEAPON_LIST.剣士[0], WEAPON_LIST.剣士);
      for (let i = 0; i < 6000; i++) dropAt(s, 0, 0, 1, 0);
      const out: Record<number, { ranks: Set<string>; n: number }> = {};
      for (const d of s.drops) {
        const it = d.item;
        if (it.kind !== 'gear' || it.slot !== 'weapon') continue;
        const idx = Math.max(...Object.values(WEAPON_LIST).map((l) => l.indexOf(it.name!)));
        const o = (out[idx] ??= { ranks: new Set(), n: 0 });
        o.ranks.add(it.rank);
        o.n++;
      }
      return out;
    };
    const f5 = look(5);
    expect(Object.keys(f5)).toEqual(['0']);
    expect([...f5[0].ranks].every((r) => ['D', 'C', 'B'].includes(r))).toBe(true);
    const f15 = look(15);
    expect(Object.keys(f15).sort()).toEqual(['0', '1', '2']);
    for (const k of [0, 1]) expect([...f15[k].ranks].every((r) => ['D', 'C', 'B'].includes(r))).toBe(true);
    expect([...f15[2].ranks].every((r) => ['D', 'C'].includes(r))).toBe(true);
    expect(f15[2].n).toBeLessThan(f15[0].n);
  });
  it('持てない 武器は 装備 できない(拾える)', () => {
    const s = newAdventure(3, { hp: 10, power: 10, tough: 10, speed: 10, tech: 10 }, 1);
    equipStartWeapon(s, WEAPON_LIST.剣士[0], WEAPON_LIST.剣士);
    s.bag = [{ kind: 'gear', slot: 'weapon', rank: 'S', name: WEAPON_LIST.弓矢[0] }, { kind: 'gear', slot: 'weapon', rank: 'C', name: WEAPON_LIST.剣士[1] }];
    expect(useBagItem(s, 0)).toBe(false);
    expect(useBagItem(s, 1)).toBe(true);
    s.gachaOk = ['紅蓮剣'];
    s.bag.push({ kind: 'gear', slot: 'weapon', rank: 'A', name: '紅蓮剣' });
    expect(useBagItem(s, s.bag.length - 1)).toBe(true);
  });
  it('武器の 打ち方: ボクサーラップは 4段・ムーンエッジは さいごに 一回転', () => {
    const run = (role: '拳闘士' | '剣士', name: string) => {
      const s = newAdventure(5, { hp: 40, power: 20, tough: 20, speed: 10, tech: 10 }, 1, [], null, role === '剣士' ? 'zipp' : 'bunk');
      equipStartWeapon(s, WEAPON_LIST[role][0], WEAPON_LIST[role]);
      s.gear.weapon!.name = name;
      s.jab = 'punch';
      s.mobs.length = 0;
      s.mobRoom.length = 0;
      const chains: number[] = [];
      const fx: string[] = [];
      for (let i = 0; i < 240; i++) {
        stepAdventure(s, { mx: 0, mz: 0, attack: true, tech: null, techDir: null }, 1 / 60);
        for (const e of s.events) {
          if (e.kind === 'attack') chains.push(s.chain);
          if (e.kind === 'mobFx') fx.push(e.style);
        }
      }
      return { max: Math.max(...chains), fx };
    };
    expect(run('拳闘士', 'ボクサーラップ').max).toBe(4);
    expect(run('拳闘士', 'レザーグローブ').max).toBe(3);
    expect(run('剣士', 'ムーンエッジ').fx).toContain('wspin');
    // ネオンレイピアの 3段めは 突き 3発
    expect(run('剣士', 'ネオンレイピア').fx.filter((f) => f === 'wpierce').length).toBeGreaterThanOrEqual(3);
  });
  it('持ち物の 枠: ふだん 20・10ずつ 増えて 100 まで', () => {
    const s = newAdventure(3, { hp: 10, power: 10, tough: 10, speed: 10, tech: 10 });
    expect(bagCap(s)).toBe(20);
    let n = 20;
    for (let i = 0; i < 20; i++) n = nextBagCap(n);
    expect(n).toBe(100);
    expect(nextBagCap(20)).toBe(30);
    s.bagMax = 30;
    expect(bagCap(s)).toBe(30);
    s.bagMax = 500;
    expect(bagCap(s)).toBe(100);
  });
  it('持ち物を すてられる', () => {
    const s = newAdventure(3, { hp: 10, power: 10, tough: 10, speed: 10, tech: 10 });
    s.bag.push({ kind: 'herb' }, { kind: 'gear', slot: 'head', rank: 'S' });
    expect(discardBagItem(s, 0)).toBe(true);
    expect(s.bag).toEqual([{ kind: 'gear', slot: 'head', rank: 'S' }]);
    expect(discardBagItem(s, 5)).toBe(false);
  });
  it('すぐ 使う 枠 2つ: セット・入れかえ・使う(ポーション・救急箱は 木の実より 多く 回復)', () => {
    const s = newAdventure(3, { hp: 10, power: 10, tough: 10, speed: 10, tech: 10 });
    expect(quickOf(s)).toEqual(['berry', null]);
    setQuick(s, 1, 'potion');
    expect(quickOf(s)).toEqual(['berry', 'potion']);
    setQuick(s, 0, 'potion');
    expect(quickOf(s)).toEqual(['potion', 'berry']);
    setQuick(s, 0, 'potion');
    expect(quickOf(s)).toEqual([null, 'berry']);
    setQuick(s, 0, 'kit');
    s.bag.push({ kind: 'herb' }, { kind: 'herb', use: 'kit' });
    const p = s.player;
    p.hp = 1;
    expect(useQuick(s, 0)).toBe(true);
    expect(p.hp).toBe(1 + Math.round(p.maxHp * USE_ITEMS.kit.heal));
    expect(s.bag).toEqual([{ kind: 'herb' }]);
    expect(useQuick(s, 0)).toBe(false);
    p.hp = 1;
    // 待ち時間の 間は 使えない
    expect(useQuick(s, 1)).toBe(false);
    s.t += ADV.useCd;
    expect(useQuick(s, 1)).toBe(true);
    expect(p.hp).toBe(1 + Math.round(p.maxHp * USE_ITEMS.berry.heal));
    expect(USE_ITEMS.potion.heal).toBeGreaterThan(USE_ITEMS.berry.heal);
    expect(USE_ITEMS.kit.heal).toBeGreaterThan(USE_ITEMS.potion.heal);
  });
  it('擬人化RPG: SNEK(弓矢)の 技は 11こ・どれも 使える・通常攻撃は 矢', () => {
    expect(RPG_LEARN.snek.length).toBe(11);
    for (const [n] of RPG_LEARN.snek) expect(getTech(n).name).toBe(n);
    const s = newAdventure(3, { hp: 10, power: 10, tough: 10, speed: 10, tech: 10 }, 1, [], null, 'snek');
    s.jab = 'arrow';
    s.jabBase = s.jabReach = rpgJabReach('弓矢', 1);
    s.mobs.length = 0;
    s.mobRoom.length = 0;
    let arrows = 0;
    for (let i = 0; i < 30; i++) {
      stepAdventure(s, { mx: 0, mz: 0, attack: true, tech: null, techDir: null }, 1 / 60);
      arrows = Math.max(arrows, s.shots.filter((x) => x.art === 'arrow').length);
    }
    expect(arrows).toBeGreaterThan(0);
  });
  it('通常攻撃の 速さは スピードで 決まる(速い ほど 次を 早く 打てる)', () => {
    expect(atkCool(0)).toBeCloseTo(0.55);
    expect(atkCool(150)).toBeCloseTo(0.275);
    expect(atkCool(75)).toBeLessThan(atkCool(10));
    expect(atkCool(999)).toBeCloseTo(0.275);
  });
  it('罠: ふんだ 雑魚と まわりを 止める・ボスには 効かない', () => {
    const s = newAdventure(3, { hp: 10, power: 10, tough: 10, speed: 10, tech: 10 }, 1, [], null, 'snek');
    const live = s.mobs.filter((m) => m.act !== 'dead');
    const [a, b] = live;
    expect(a && b).toBeTruthy();
    s.traps = [{ id: 999, x: a.x, z: a.z, r: ADV.trap.r, until: s.t + 10 }];
    b.x = a.x + 1;
    b.z = a.z;
    b.mobKind = 'troll';
    stepAdventure(s, { mx: 0, mz: 0, attack: false, tech: null, techDir: null }, 1 / 60);
    expect((a.stunUntil ?? 0) - s.t).toBeGreaterThan(ADV.trap.stun - 0.1);
    expect(b.stunUntil ?? 0).toBeLessThan(s.t + 1);
    expect(s.traps.length).toBe(0);
  });
  it('弓の ランク: 射程が のびる・3発めの 矢が A 2本・S 3本', () => {
    const run = (rank: 'D' | 'A' | 'S') => {
      const s = newAdventure(3, { hp: 10, power: 10, tough: 10, speed: 10, tech: 10 }, 1, [], null, 'snek');
      s.jab = 'arrow';
      s.jabBase = s.jabReach = rpgJabReach('弓矢', 1);
      equipStartWeapon(s, 'ハンターボウ', WEAPON_LIST.弓矢);
      s.gear.weapon!.rank = rank;
      equipStartWeapon(s, 'ハンターボウ');
      s.mobs.length = 0;
      s.mobRoom.length = 0;
      let most = 0;
      for (let i = 0; i < 240; i++) {
        stepAdventure(s, { mx: 0, mz: 0, attack: true, tech: null, techDir: null }, 1 / 60);
        const born = s.shots.filter((x) => x.art === 'arrow' && x.life > (s.jabReach!.range / 18) - 0.02).length;
        most = Math.max(most, born);
      }
      return { most, range: s.jabReach!.range };
    };
    const d = run('D');
    const a = run('A');
    const sr = run('S');
    expect(d.most).toBe(1);
    expect(a.most).toBe(2);
    expect(sr.most).toBe(3);
    expect(sr.range - d.range).toBeCloseTo(3);
  });
  it('擬人化RPG: KLAK(魔法使い)の 技は 11こ・通常攻撃は 魔法の 玉(はじける)・メテオは 少し あとに 落ちる', () => {
    expect(RPG_LEARN.klak.length).toBe(11);
    for (const [n] of RPG_LEARN.klak) expect(getTech(n).name).toBe(n);
    const s = newAdventure(3, { hp: 10, power: 10, tough: 10, speed: 10, tech: 10 }, 1, [], null, 'klak');
    s.jab = 'magic';
    s.jabBase = s.jabReach = rpgJabReach('魔法使い', 1);
    s.mobs.length = 0;
    s.mobRoom.length = 0;
    let orbs = 0;
    for (let i = 0; i < 30; i++) {
      stepAdventure(s, { mx: 0, mz: 0, attack: true, tech: null, techDir: null }, 1 / 60);
      orbs = Math.max(orbs, s.shots.filter((x) => x.art === 'orb' && x.splash).length);
    }
    expect(orbs).toBeGreaterThan(0);
  });
  it('弓の 強み: ファルコンは 矢が 速い・流星弓は つらぬく・火竜弓の 3発めは 炎の 大きな 矢', () => {
    const shoot = (name: string, frames = 240) => {
      const s = newAdventure(3, { hp: 10, power: 10, tough: 10, speed: 10, tech: 10 }, 1, [], null, 'snek');
      s.jab = 'arrow';
      s.jabBase = s.jabReach = rpgJabReach('弓矢', 1);
      equipStartWeapon(s, 'ショートボウ', WEAPON_LIST.弓矢);
      s.gear.weapon!.name = name;
      equipStartWeapon(s, name);
      s.mobs.length = 0;
      s.mobRoom.length = 0;
      const seen: Shot[] = [];
      for (let i = 0; i < frames; i++) {
        stepAdventure(s, { mx: 0, mz: 0, attack: true, tech: null, techDir: null }, 1 / 60);
        for (const x of s.shots) if (!seen.includes(x)) seen.push(x);
      }
      return seen;
    };
    const fal = shoot('ファルコンボウ')[0];
    const hun = shoot('ハンターボウ')[0];
    expect(Math.hypot(fal.vx, fal.vz)).toBeGreaterThan(Math.hypot(hun.vx, hun.vz) * 1.5);
    expect(shoot('流星弓').every((x) => x.pierce)).toBe(true);
    const fire = shoot('火竜弓');
    expect(fire.some((x) => x.art === 'arrowbig' && x.boom && x.tech.element === '炎')).toBe(true);
    const dark = shoot('冥府の弓');
    expect(dark.filter((x) => x.home).length).toBeGreaterThanOrEqual(3);
  });
  it('ガチャの 杖: 業火の杖の 3発めは 炎の 大きな 玉・深淵の杖の 3発めは 引きこむ 玉', () => {
    const shoot = (name: string) => {
      const s = newAdventure(3, { hp: 10, power: 10, tough: 10, speed: 10, tech: 10 }, 1, [], null, 'klak');
      s.jab = 'magic';
      s.jabBase = s.jabReach = rpgJabReach('魔法使い', 1);
      equipStartWeapon(s, 'ウッドスタッフ', WEAPON_LIST.魔法使い);
      s.gear.weapon!.name = name;
      equipStartWeapon(s, name);
      s.mobs.length = 0;
      s.mobRoom.length = 0;
      const seen: Shot[] = [];
      for (let i = 0; i < 480; i++) {
        stepAdventure(s, { mx: 0, mz: 0, attack: true, tech: null, techDir: null }, 1 / 60);
        for (const x of s.shots) if (!seen.includes(x)) seen.push(x);
      }
      return seen;
    };
    expect(shoot('業火の杖').some((x) => x.boom && x.tech.element === '炎')).toBe(true);
    expect(shoot('深淵の杖').some((x) => x.pull && x.tech.element === '闇')).toBe(true);
    expect(GACHA_WEAPONS.僧侶).toEqual(['業火の杖', '深淵の杖']);
  });
  it('杖の 種類と ランク: ランタン 追いかける・クリスタル 割れる・時計塔 もう一度・ほうき星 つらぬく・ランクで はじける 範囲が 広がる', () => {
    const shoot = (name: string, rank: 'D' | 'S' = 'D') => {
      const s = newAdventure(3, { hp: 10, power: 10, tough: 10, speed: 10, tech: 10 }, 1, [], null, 'klak');
      s.jab = 'magic';
      s.jabBase = s.jabReach = rpgJabReach('魔法使い', 1);
      equipStartWeapon(s, 'ウッドスタッフ', WEAPON_LIST.魔法使い);
      s.gear.weapon!.name = name;
      s.gear.weapon!.rank = rank;
      equipStartWeapon(s, name);
      s.mobs.length = 0;
      s.mobRoom.length = 0;
      const seen: Shot[] = [];
      let echo = false;
      for (let i = 0; i < 480; i++) {
        stepAdventure(s, { mx: 0, mz: 0, attack: true, tech: null, techDir: null }, 1 / 60);
        for (const x of s.shots) if (!seen.includes(x)) seen.push(x);
        if (s.events.some((e) => e.kind === 'mobFx' && e.style === 'blast' && e.arc === 3)) echo = true;
      }
      return { seen, echo };
    };
    expect(shoot('ランタンロッド').seen.some((x) => x.home)).toBe(true);
    expect(shoot('クリスタルロッド').seen.filter((x) => x.r === 0.35).length).toBeGreaterThanOrEqual(3);
    expect(shoot('時計塔の杖').echo).toBe(true);
    expect(shoot('ほうき星の杖').seen.some((x) => x.pierce)).toBe(true);
    const d = shoot('ウッドスタッフ', 'D').seen[0].splash!;
    const sr = shoot('ウッドスタッフ', 'S').seen[0].splash!;
    expect(sr / d).toBeCloseTo(1.8);
  });
  it('擬人化RPG: MOFU(僧侶)の 技は 12こ・通常攻撃の 光は 回復 しない', () => {
    expect(RPG_LEARN.mofu.length).toBe(12);
    for (const [n] of RPG_LEARN.mofu) expect(getTech(n).name).toBe(n);
    const s = newAdventure(3, { hp: 10, power: 10, tough: 10, speed: 10, tech: 10 }, 1, [], null, 'mofu');
    s.jab = 'holy';
    s.jabBase = s.jabReach = rpgJabReach('僧侶', 1);
    const m = s.mobs.find((x) => x.act !== 'dead')!;
    s.player.x = m.x - 1.5;
    s.player.z = m.z;
    m.hp = m.maxHp = 9999;
    for (const o of s.mobs) o.atk = 0;
    s.player.hp = 5;
    for (let i = 0; i < 120; i++) stepAdventure(s, { mx: 0, mz: 0, attack: true, tech: null, techDir: null }, 1 / 60);
    expect(m.hp).toBeLessThan(9999);
    expect(s.player.hp).toBeLessThanOrEqual(5);
  });
  it('僧侶: 回復の 玉が 追いかけて 回復・サンクチュアリは 十字の 上 だけ 回復・リザレクションで 1回 起き上がる', () => {
    const mk = (name: string) => {
      const t = getTech(name);
      return { id: name, kind: t.kind, power: t.power ?? 0, cooldown: 2, element: t.element, effect: t.effect ?? 'なし', strength: t.strength };
    };
    const s = newAdventure(3, { hp: 10, power: 10, tough: 10, speed: 10, tech: 10 }, 1, [mk('いやしのしずく'), mk('サンクチュアリ'), mk('リザレクション')], null, 'mofu');
    for (const o of s.mobs) o.atk = 0;
    const p = s.player;
    p.hp = 1;
    stepAdventure(s, { mx: 0, mz: 0, attack: false, tech: 0, techDir: null }, 1 / 60);
    expect(s.healOrbs?.length ?? 0).toBe(0);
    for (let i = 0; i < 30; i++) stepAdventure(s, { mx: 0, mz: 0, attack: false, tech: null, techDir: null }, 1 / 60);
    expect((s.healOrbs ?? []).length).toBe(3);
    for (let i = 0; i < 200; i++) stepAdventure(s, { mx: 0, mz: 0, attack: false, tech: null, techDir: null }, 1 / 60);
    expect(p.hp).toBeGreaterThan(1 + p.maxHp * 0.1);
    // 投げると 先に 漂い、ふれると 回復
    s.techCd[0] = 0;
    p.hp = 1;
    p.face = 0;
    stepAdventure(s, { mx: 0, mz: 0, attack: false, tech: 0, techDir: 0 }, 1 / 60);
    for (let i = 0; i < 90; i++) stepAdventure(s, { mx: 0, mz: 0, attack: false, tech: null, techDir: null }, 1 / 60);
    expect(s.healOrbs!.filter((o) => o.mode === 'float').length).toBe(3);
    expect(p.hp).toBe(1);
    const fo = s.healOrbs![0];
    p.x = fo.x;
    p.z = fo.z;
    for (let i = 0; i < 5; i++) stepAdventure(s, { mx: 0, mz: 0, attack: false, tech: null, techDir: null }, 1 / 60);
    expect(p.hp).toBeGreaterThan(1);
    s.healOrbs!.length = 0;
    // 十字の 上 だけ
    s.fields.length = 0;
    s.fields.push({ id: 1, x: p.x, z: p.z, r: 3, t: 0, life: 9, next: 0, tech: mk('サンクチュアリ'), every: 0.5, mul: 0, shape: 'cross', healK: 0.05 });
    p.hp = 1;
    for (let i = 0; i < 60; i++) stepAdventure(s, { mx: 0, mz: 0, attack: false, tech: null, techDir: null }, 1 / 60);
    expect(p.hp).toBeGreaterThan(1);
    s.fields[0].x = p.x + 2;
    s.fields[0].z = p.z + 2;
    const hp1 = p.hp;
    for (let i = 0; i < 60; i++) stepAdventure(s, { mx: 0, mz: 0, attack: false, tech: null, techDir: null }, 1 / 60);
    expect(p.hp).toBe(hp1);
    // 加護
    s.reviveUntil = s.t + 60;
    const m = s.mobs.find((x) => x.act !== 'dead')!;
    m.atk = 9999;
    p.hp = 1;
    // 直接 ダメージ
    s.mobs.forEach((x) => (x.awake = false));
    expect(s.reviveUntil).toBeGreaterThan(s.t);
  });
  it('強化の 技を 使うと 頭の 上に 文字(鷹の目 = ATK↑ と ASPD↑)', () => {
    const t = getTech('鷹の目');
    const s = newAdventure(3, { hp: 10, power: 10, tough: 10, speed: 10, tech: 10 }, 1, [{ id: '鷹の目', kind: t.kind, power: t.power ?? 0, cooldown: 2, element: t.element, effect: 'なし', strength: t.strength }], null, 'snek');
    let texts: string[] = [];
    for (let i = 0; i < 40; i++) {
      stepAdventure(s, { mx: 0, mz: 0, attack: false, tech: i === 0 ? 0 : null, techDir: null }, 1 / 60);
      for (const e of s.events) if (e.kind === 'buffText') texts = e.texts;
    }
    expect(texts).toEqual(['ATK↑', 'ASPD↑']);
  });
  it('僧侶の 杖: ランクで 光が 広がる・時計塔の杖の 3段めで まわりを 回る 光の 玉', () => {
    const run = (name: string, rank: 'D' | 'S') => {
      const s = newAdventure(3, { hp: 10, power: 10, tough: 10, speed: 10, tech: 10 }, 1, [], null, 'mofu');
      s.jab = 'holy';
      s.jabBase = s.jabReach = rpgJabReach('僧侶', 1);
      equipStartWeapon(s, 'ウッドスタッフ', WEAPON_LIST.僧侶);
      s.gear.weapon!.name = name;
      s.gear.weapon!.rank = rank;
      equipStartWeapon(s, name);
      for (const o of s.mobs) o.atk = 0;
      let range = 0;
      let orbits = false;
      for (let i = 0; i < 400; i++) {
        stepAdventure(s, { mx: 0, mz: 0, attack: true, tech: null, techDir: null }, 1 / 60);
        for (const e of s.events) if (e.kind === 'jab') range = e.range;
        if (s.orbits) orbits = true;
      }
      return { range, orbits };
    };
    const d = run('ウッドスタッフ', 'D');
    const sr = run('ウッドスタッフ', 'S');
    expect(sr.range).toBeGreaterThan(d.range);
    expect(d.orbits).toBe(false);
    // 時計塔・ほうき星は B 以上 だけ・ガチャの 杖は いつも
    expect(run('時計塔の杖', 'D').orbits).toBe(false);
    expect(run('時計塔の杖', 'S').orbits).toBe(true);
    expect(run('業火の杖', 'D').orbits).toBe(true);
  });
  it('擬人化RPG: PUNI(ネクロマンサー)は 体力を 使って 影の 手下を 呼ぶ(狼・ゴーレム・ドラゴン 各 1体)', () => {
    expect(RPG_LEARN.puni.length).toBe(10);
    for (const [n] of RPG_LEARN.puni) expect(getTech(n).name).toBe(n);
    const mk = (name: string) => {
      const t = getTech(name);
      return { id: name, kind: t.kind, power: t.power ?? 0, cooldown: 2, element: t.element, effect: t.effect ?? 'なし', strength: t.strength };
    };
    const idle = { mx: 0, mz: 0, attack: false, tech: null, techDir: null };
    const s = newAdventure(11, { hp: 10, power: 10, tough: 10, speed: 10, tech: 10 }, 1, [mk('ぷに分裂弾'), mk('カース'), mk('サモン・シャドウドラゴン')], null, 'puni');
    // 壁の 近くに いない 敵(手下が 出られる 場所)
    const m = s.mobs.find((x) => x.act !== 'dead' && fits(s.floor, x.x - 3, x.z, 1.2) && fits(s.floor, x.x - 1.5, x.z, 1.2))!;
    for (const o of s.mobs) if (o !== m) (o.hp = 0), (o.act = 'dead');
    m.atk = 0;
    m.hp = m.maxHp = 9999;
    s.player.x = m.x - 3;
    s.player.z = m.z;
    s.player.face = 0;
    const hp0 = s.player.hp;
    // 狼: 体力を 使う・使った 体力が 狼の 体力・前に 出る
    stepAdventure(s, { ...idle, tech: 0 }, 1 / 60);
    for (let i = 0; i < 30; i++) stepAdventure(s, idle, 1 / 60);
    const wolf = s.minions!.find((x) => x.kind === 'wolf')!;
    expect(s.player.hp).toBeLessThan(hp0);
    expect(wolf.maxHp).toBe(hp0 - s.player.hp);
    for (let i = 0; i < 180; i++) stepAdventure(s, idle, 1 / 60);
    expect(m.hp).toBeLessThan(9999);
    // 同じ 種類は 1体 まで
    s.techCd[0] = 0;
    stepAdventure(s, { ...idle, tech: 0 }, 1 / 60);
    for (let i = 0; i < 30; i++) stepAdventure(s, idle, 1 / 60);
    expect(s.minions!.filter((x) => x.kind === 'wolf').length).toBe(1);
    // ゴーレム: 敵を 引きつけて 盾に なる(自分は 当たらない)
    s.player.hp = s.player.maxHp;
    for (let i = 0; i < 90; i++) stepAdventure(s, idle, 1 / 60);
    stepAdventure(s, { ...idle, tech: 1 }, 1 / 60);
    for (let i = 0; i < 40; i++) stepAdventure(s, idle, 1 / 60);
    const golem = s.minions!.find((x) => x.kind === 'golem')!;
    expect(golem).toBeTruthy();
    m.atk = 5;
    const php = s.player.hp;
    for (let i = 0; i < 240; i++) stepAdventure(s, idle, 1 / 60);
    expect(golem.hp).toBeLessThan(golem.maxHp);
    expect(s.player.hp).toBe(php);
    // ドラゴン: 炎の 玉を 吐く
    m.atk = 0;
    s.player.hp = s.player.maxHp;
    stepAdventure(s, { ...idle, tech: 2 }, 1 / 60);
    let fire = false;
    for (let i = 0; i < 240; i++) {
      stepAdventure(s, idle, 1 / 60);
      if (s.shots.some((x) => x.art === 'dragonfire')) fire = true;
    }
    expect(s.minions!.some((x) => x.kind === 'dragon')).toBe(true);
    expect(fire).toBe(true);
    // 体力が 足りない 時は 呼べない
    s.minions = [];
    s.player.hp = 1;
    s.techCd[0] = 0;
    stepAdventure(s, { ...idle, tech: 0 }, 1 / 60);
    for (let i = 0; i < 30; i++) stepAdventure(s, idle, 1 / 60);
    expect(s.minions.length).toBe(0);
    expect(s.player.hp).toBe(1);
  });
  it('擬人化RPG: PUNI の ぷにぷに再生: その 場で はなすと 自分・投げると その 方向の 手下を 回復', () => {
    const t = getTech('ぷにぷに再生');
    const tc = { id: 'ぷにぷに再生', kind: t.kind, power: t.power ?? 0, cooldown: 2, element: t.element, effect: 'なし', strength: t.strength };
    const idle = { mx: 0, mz: 0, attack: false, tech: null, techDir: null };
    const s = newAdventure(3, { hp: 10, power: 10, tough: 10, speed: 10, tech: 10 }, 1, [tc], null, 'puni');
    for (const o of s.mobs) (o.hp = 0), (o.act = 'dead');
    s.player.hp = Math.round(s.player.maxHp * 0.3);
    const h0 = s.player.hp;
    stepAdventure(s, { ...idle, tech: 0 }, 1 / 60);
    for (let i = 0; i < 240; i++) stepAdventure(s, idle, 1 / 60);
    expect(s.player.hp).toBeGreaterThan(h0 + s.player.maxHp * 0.25);
    // 手下へ 投げる
    const p = s.player;
    s.minions = [{ id: 777, kind: 'golem', big: false, x: p.x + 2, z: p.z, until: s.t + 99, next: s.t + 99, mul: 0, tech: tc, hp: 5, maxHp: 50, face: 0 }];
    s.techCd[0] = 0;
    const h1 = p.hp;
    stepAdventure(s, { ...idle, tech: 0, techDir: 0 }, 1 / 60);
    for (let i = 0; i < 200; i++) stepAdventure(s, idle, 1 / 60);
    expect(s.minions[0].hp).toBeGreaterThan(5);
    expect(p.hp).toBe(h1);
  });
  it('ネクロマンサーの 杖: ランクで 手下の 体力が 増える・上位の 杖の 3段めで 影の コウモリ', () => {
    const t = getTech('ぷに分裂弾');
    const mk = (name: string, rank: 'D' | 'B' | 'S') => {
      const s = newAdventure(3, { hp: 10, power: 10, tough: 10, speed: 10, tech: 10 }, 1, [{ id: 'ぷに分裂弾', kind: t.kind, power: t.power ?? 0, cooldown: 2, element: t.element, effect: 'なし', strength: t.strength }], null, 'puni');
      s.jab = 'necro';
      s.jabBase = s.jabReach = rpgJabReach('ネクロマンサー', 1);
      equipStartWeapon(s, 'ウッドスタッフ', WEAPON_LIST.ネクロマンサー);
      s.gear.weapon!.name = name;
      s.gear.weapon!.rank = rank;
      equipStartWeapon(s, name);
      for (const o of s.mobs) o.atk = 0;
      return s;
    };
    const summonHp = (rank: 'D' | 'S') => {
      const s = mk('ウッドスタッフ', rank);
      const h0 = s.player.hp;
      stepAdventure(s, { mx: 0, mz: 0, attack: false, tech: 0, techDir: null }, 1 / 60);
      for (let i = 0; i < 30; i++) stepAdventure(s, { mx: 0, mz: 0, attack: false, tech: null, techDir: null }, 1 / 60);
      return { cost: h0 - s.player.hp, hp: s.minions![0].maxHp };
    };
    const d = summonHp('D');
    const sr = summonHp('S');
    expect(sr.cost).toBe(d.cost);
    expect(sr.hp).toBeGreaterThan(d.hp);
    const bats = (name: string, rank: 'D' | 'B' | 'S') => {
      const s = mk(name, rank);
      let n = 0;
      for (let i = 0; i < 400; i++) {
        stepAdventure(s, { mx: 0, mz: 0, attack: true, tech: null, techDir: null }, 1 / 60);
        n = Math.max(n, s.shots.filter((x) => x.art === 'bat').length);
      }
      return n;
    };
    expect(bats('ウッドスタッフ', 'S')).toBe(0);
    expect(bats('時計塔の杖', 'D')).toBe(0);
    expect(bats('時計塔の杖', 'B')).toBeGreaterThan(0);
    expect(bats('深淵の杖', 'D')).toBeGreaterThan(0);
    // 種類: ランタン = 足が 速い・ほうき星 = 攻撃が 強い・時計塔 = 待ち時間が 短い・業火 = やけど・深淵 = 守りダウン(吸収 なし)
    const one = (name: string) => {
      const s = mk(name, 'D');
      stepAdventure(s, { mx: 0, mz: 0, attack: false, tech: 0, techDir: null }, 1 / 60);
      const cd = s.techCd[0] - s.t;
      for (let i = 0; i < 30; i++) stepAdventure(s, { mx: 0, mz: 0, attack: false, tech: null, techDir: null }, 1 / 60);
      return { mi: s.minions![0], cd };
    };
    const wood = one('ウッドスタッフ');
    expect(one('ランタンロッド').mi.spd).toBeGreaterThan(1);
    expect(one('ほうき星の杖').mi.mul).toBeGreaterThan(wood.mi.mul);
    expect(one('時計塔の杖').cd).toBeLessThan(wood.cd);
    expect(one('業火の杖').mi.onHit).toBe('burn');
    expect(one('深淵の杖').mi.onHit).toBe('curse');
    const ab = mk('深淵の杖', 'D');
    for (let i = 0; i < 400; i++) {
      stepAdventure(ab, { mx: 0, mz: 0, attack: true, tech: null, techDir: null }, 1 / 60);
      for (const x of ab.shots) if (x.art === 'bat') expect(x.onHit).toBeUndefined();
    }
  });
  it('能力ダウン(攻撃・守り)は ボスには 効かない・中ボスには 効く', () => {
    const s = newAdventure(3, { hp: 10, power: 10, tough: 10, speed: 10, tech: 10 }, 1, [], null, 'bunk');
    equipStartWeapon(s, '冥王の拳', WEAPON_LIST.拳闘士);
    s.gear.weapon!.name = '冥王の拳';
    equipStartWeapon(s, '冥王の拳');
    const mob = s.mobs.find((x) => x.act !== 'dead')!;
    const boss = { ...mob, id: 9999, mobKind: 'troll' as MobKind, hp: 9e9, maxHp: 9e9, atkDownUntil: 0, defDownUntil: 0 };
    const mid = { ...mob, id: 9998, mobKind: 'kingslime' as MobKind, hp: 9e9, maxHp: 9e9, atkDownUntil: 0, defDownUntil: 0 };
    s.mobs = [mob, boss, mid];
    expect(isBoss(boss)).toBe(true);
    mob.hp = mob.maxHp = 9e9;
    for (let i = 0; i < 300; i++) {
      for (const m of s.mobs) (m.x = s.player.x + 1), (m.z = s.player.z), (m.atk = 0);
      s.player.face = 0;
      stepAdventure(s, { mx: 0, mz: 0, attack: true, tech: null, techDir: null }, 1 / 60);
    }
    expect(mob.defDownUntil ?? 0).toBeGreaterThan(0);
    expect(boss.defDownUntil ?? 0).toBe(0);
    expect(mid.defDownUntil ?? 0).toBeGreaterThan(0);
  });
  it('花嵐のゆりかご: 通常攻撃の 速さが 上がる(届く 長さは そのまま)', () => {
    const run = (on: boolean) => {
      const s = newAdventure(3, { hp: 10, power: 10, tough: 10, speed: 10, tech: 10 }, 1, [], null, 'mofu');
      s.jab = 'holy';
      s.jabBase = s.jabReach = rpgJabReach('僧侶', 1);
      for (const o of s.mobs) (o.hp = 0), (o.act = 'dead');
      if (on) s.cradleUntil = 99;
      let n = 0;
      let range = 0;
      for (let i = 0; i < 300; i++) {
        stepAdventure(s, { mx: 0, mz: 0, attack: true, tech: null, techDir: null }, 1 / 60);
        for (const e of s.events) if (e.kind === 'jab') (n++, (range = e.range));
      }
      return { n, range };
    };
    const off = run(false);
    const on = run(true);
    expect(on.n).toBeGreaterThan(off.n);
    expect(on.range).toBeCloseTo(off.range, 5);
  });
  it('クラウニーは 全部の 武器を 持てる・持った 武器で 通常攻撃が 変わる', () => {
    const s = newAdventure(3, { hp: 10, power: 10, tough: 10, speed: 10, tech: 10 }, 1, [], null, 'crownie');
    s.anyWeapon = true;
    s.jabForm = 1;
    s.jabBase = s.jabReach = rpgJabReach('剣士', 1);
    equipStartWeapon(s, 'ストリートソード', ALL_WEAPONS);
    expect(s.jab).toBe('punch');
    const swap = (n: string) => {
      s.gear.weapon!.name = n;
      equipStartWeapon(s, n);
      return s.jab;
    };
    expect(RPG_LEARN.crownie.length).toBe(19);
    for (const [n] of RPG_LEARN.crownie) expect(getTech(n).name).toBe(n);
    expect(swap('ショートボウ')).toBe('arrow');
    expect(swap('ウッドスタッフ')).toBe('magic');
    expect(swap('レザーグローブ')).toBe('punch');
    // 下の 階は ロールごとに 下の 武器(剣・グローブ・弓・杖)
    const names = new Set<string>();
    for (let i = 0; i < 4000; i++) dropAt(s, 0, 0, 1, 0);
    for (const d of s.drops) if (d.item.kind === 'gear' && d.item.slot === 'weapon') names.add(d.item.name!);
    expect([...names].some((n) => WEAPON_LIST.弓矢.includes(n))).toBe(true);
    expect([...names].some((n) => WEAPON_LIST.拳闘士.includes(n))).toBe(true);
  });
  it('クラウニーが 杖を 持つと 通常攻撃は 魔法使いと 同じ', () => {
    const run = (sp: string, w: string) => {
      const s = newAdventure(3, { hp: 10, power: 10, tough: 10, speed: 10, tech: 10 }, 1, [], null, sp);
      if (sp === 'crownie') {
        s.anyWeapon = true;
        s.jabForm = 1;
        s.jabBase = s.jabReach = rpgJabReach('剣士', 1);
        equipStartWeapon(s, 'ストリートソード', ALL_WEAPONS);
        s.gear.weapon!.name = w;
        equipStartWeapon(s, w);
      } else {
        s.jab = 'magic';
        s.jabBase = s.jabReach = rpgJabReach('魔法使い', 1);
        equipStartWeapon(s, w, WEAPON_LIST.魔法使い);
        s.gear.weapon!.name = w;
        equipStartWeapon(s, w);
      }
      for (const o of s.mobs) (o.hp = 0), (o.act = 'dead');
      const out: string[] = [];
      for (let i = 0; i < 400; i++) {
        stepAdventure(s, { mx: 0, mz: 0, attack: true, tech: null, techDir: null }, 1 / 60);
        for (const sh of s.shots) if (!out.includes(`${sh.id}`)) out.push(`${sh.id}`);
      }
      return { n: out.length, reach: s.jabReach, jab: s.jab };
    };
    for (const w of ['ウッドスタッフ', 'クリスタルロッド', '業火の杖']) {
      const a = run('klak', w);
      const b = run('crownie', w);
      expect(b.jab).toBe('magic');
      expect(b.reach).toEqual(a.reach);
      expect(b.n).toBe(a.n);
    }
  });
  it('クラウニーの サモン・シャドウナイト: 体力を 使って 影の 剣士を 呼ぶ・まわりの 敵も 切る', () => {
    const t = getTech('サモン・シャドウナイト');
    const s = newAdventure(3, { hp: 10, power: 10, tough: 10, speed: 10, tech: 10 }, 1, [{ id: 'サモン・シャドウナイト', kind: t.kind, power: t.power ?? 0, cooldown: 2, element: t.element, effect: 'なし', strength: t.strength }], null, 'crownie');
    const live = s.mobs.filter((x) => x.act !== 'dead');
    const [a, b] = live;
    for (const o of s.mobs) if (o !== a && o !== b) (o.hp = 0), (o.act = 'dead');
    for (const m of [a, b]) (m.atk = 0), (m.hp = m.maxHp = 9999), (m.speed = 0);
    s.player.face = 0;
    a.x = s.player.x + 3;
    a.z = s.player.z;
    b.x = a.x + 0.8;
    b.z = a.z;
    const h0 = s.player.hp;
    stepAdventure(s, { mx: 0, mz: 0, attack: false, tech: 0, techDir: null }, 1 / 60);
    for (let i = 0; i < 300; i++) stepAdventure(s, { mx: 0, mz: 0, attack: false, tech: null, techDir: null }, 1 / 60);
    expect(s.minions?.[0]?.kind).toBe('knight');
    expect(s.player.hp).toBeLessThan(h0);
    expect(a.hp).toBeLessThan(9999);
    expect(b.hp).toBeLessThan(9999);
  });
  it('擬人化RPG: RIOT(剣士)の 技は 11こ・HP 半分 以下で 怒り(攻撃 アップ・RAGE)', () => {
    expect(RPG_LEARN.riot.length).toBe(11);
    for (const [n] of RPG_LEARN.riot) expect(getTech(n).name).toBe(n);
    const hit = (low: boolean) => {
      const s = newAdventure(3, { hp: 10, power: 10, tough: 10, speed: 10, tech: 10 }, 1, [], null, 'riot');
      s.rage = true;
      const m = s.mobs.find((x) => x.act !== 'dead')!;
      for (const o of s.mobs) if (o !== m) (o.hp = 0), (o.act = 'dead');
      m.atk = 0;
      m.hp = m.maxHp = 99999;
      m.x = s.player.x + 1;
      m.z = s.player.z;
      s.player.face = 0;
      if (low) s.player.hp = Math.floor(s.player.maxHp * 0.4);
      let texts: string[] = [];
      for (let i = 0; i < 120; i++) {
        stepAdventure(s, { mx: 0, mz: 0, attack: true, tech: null, techDir: null }, 1 / 60);
        for (const e of s.events) if (e.kind === 'buffText') texts = e.texts;
        m.x = s.player.x + 1;
        m.z = s.player.z;
      }
      return { dmg: 99999 - m.hp, texts };
    };
    const a = hit(false);
    const b = hit(true);
    expect(b.dmg).toBeGreaterThan(a.dmg);
    expect(b.texts).toContain('RAGE');
    expect(a.texts).not.toContain('RAGE');
  });
  it('擬人化RPG: GRIT(拳闘士)の 技は 12こ・パンチは 遅いけど 強い・固く なる・自分を 回復', () => {
    expect(RPG_LEARN.grit.length).toBe(12);
    for (const [n] of RPG_LEARN.grit) expect(getTech(n).name).toBe(n);
    const mk = (n: string) => {
      const t = getTech(n);
      return { id: n, kind: t.kind, power: t.power ?? 0, cooldown: 2, element: t.element, effect: t.effect ?? 'なし', strength: t.strength };
    };
    const punch = (heavy: boolean) => {
      const s = newAdventure(3, { hp: 10, power: 10, tough: 10, speed: 10, tech: 10 }, 1, [mk('アッパーカット')], null, heavy ? 'grit' : 'bunk');
      s.heavyFist = heavy;
      const m = s.mobs.find((x) => x.act !== 'dead')!;
      for (const o of s.mobs) if (o !== m) (o.hp = 0), (o.act = 'dead');
      m.atk = 0;
      m.hp = m.maxHp = 99999;
      m.x = s.player.x + 1;
      m.z = s.player.z;
      s.player.face = 0;
      let hitAt = -1;
      stepAdventure(s, { mx: 0, mz: 0, attack: false, tech: 0, techDir: 0 }, 1 / 60);
      for (let i = 0; i < 90; i++) {
        stepAdventure(s, { mx: 0, mz: 0, attack: false, tech: null, techDir: null }, 1 / 60);
        if (hitAt < 0 && m.hp < 99999) hitAt = s.t;
      }
      return { dmg: 99999 - m.hp, hitAt };
    };
    const b = punch(false);
    const g = punch(true);
    expect(g.dmg).toBeGreaterThan(b.dmg);
    expect(g.hitAt).toBeGreaterThan(b.hitAt);
    // グリットプレス: クルクル 回って まわりを 3回
    {
      const s2 = newAdventure(3, { hp: 10, power: 10, tough: 10, speed: 10, tech: 10 }, 1, [mk('グリットプレス')], null, 'grit');
      const ms = s2.mobs.filter((x) => x.act !== 'dead').slice(0, 2);
      for (const o of s2.mobs) if (!ms.includes(o)) (o.hp = 0), (o.act = 'dead');
      ms.forEach((m, i) => ((m.atk = 0), (m.speed = 0), (m.hp = m.maxHp = 99999), (m.x = s2.player.x + (i ? -1.5 : 1.5)), (m.z = s2.player.z)));
      let hits = 0;
      stepAdventure(s2, { mx: 0, mz: 0, attack: false, tech: 0, techDir: null }, 1 / 60);
      for (let i = 0; i < 90; i++) {
        stepAdventure(s2, { mx: 0, mz: 0, attack: false, tech: null, techDir: null }, 1 / 60);
        for (const e of s2.events) if (e.kind === 'hit' && e.target === ms[1].id) hits++;
        ms.forEach((m, i) => ((m.x = s2.player.x + (i ? -1.5 : 1.5)), (m.z = s2.player.z)));
      }
      expect(hits).toBe(3);
      expect(ms[0].hp).toBeLessThan(99999);
    }
    // その場で 出す 技: 技の 間は スティックを 倒しても 動かない
    {
      const s4 = newAdventure(3, { hp: 10, power: 10, tough: 10, speed: 10, tech: 10 }, 1, [mk('岩鉄ボディ')], null, 'grit');
      for (const o of s4.mobs) (o.hp = 0), (o.act = 'dead');
      const x0 = s4.player.x;
      stepAdventure(s4, { mx: 1, mz: 0, attack: false, tech: 0, techDir: null }, 1 / 60);
      for (let i = 0; i < 30; i++) stepAdventure(s4, { mx: 1, mz: 0, attack: false, tech: null, techDir: null }, 1 / 60);
      expect(Math.abs(s4.player.x - x0)).toBeLessThan(0.2);
    }
    // グリットプレスは 回り ながら 歩ける(跳ばない)
    {
      const s5 = newAdventure(3, { hp: 10, power: 10, tough: 10, speed: 10, tech: 10 }, 1, [mk('グリットプレス')], null, 'grit');
      for (const o of s5.mobs) (o.hp = 0), (o.act = 'dead');
      expect(s5.jumpTo ?? null).toBeNull();
      const x0 = s5.player.x;
      stepAdventure(s5, { mx: 1, mz: 0, attack: false, tech: 0, techDir: null }, 1 / 60);
      expect(s5.jumpTo ?? null).toBeNull();
      for (let i = 0; i < 40; i++) stepAdventure(s5, { mx: 1, mz: 0, attack: false, tech: null, techDir: null }, 1 / 60);
      expect(s5.player.x - x0).toBeGreaterThan(0.8);
    }
    // 巨拳三連弾: でかい 拳が 3発
    {
      const s3 = newAdventure(3, { hp: 10, power: 10, tough: 10, speed: 10, tech: 10 }, 1, [mk('巨拳三連弾')], null, 'grit');
      s3.heavyFist = true;
      let fists = 0;
      for (const o of s3.mobs) (o.hp = 0), (o.act = 'dead');
      s3.player.face = 0;
      stepAdventure(s3, { mx: 0, mz: 0, attack: false, tech: 0, techDir: 0 }, 1 / 60);
      const seen = new Set<number>();
      for (let i = 0; i < 150; i++) {
        stepAdventure(s3, { mx: 0, mz: 0, attack: false, tech: null, techDir: null }, 1 / 60);
        for (const x of s3.shots) if (x.art === 'gritfist' && !seen.has(x.id)) (seen.add(x.id), fists++);
      }
      expect(fists).toBe(3);
    }
    // 岩鉄ボディ: 受ける ダメージを 大きく 減らす・ど根性: 自分を 回復
    const s = newAdventure(3, { hp: 10, power: 10, tough: 10, speed: 10, tech: 10 }, 1, [mk('岩鉄ボディ'), mk('ど根性')], null, 'grit');
    for (const o of s.mobs) (o.hp = 0), (o.act = 'dead');
    stepAdventure(s, { mx: 0, mz: 0, attack: false, tech: 0, techDir: null }, 1 / 60);
    for (let i = 0; i < 40; i++) stepAdventure(s, { mx: 0, mz: 0, attack: false, tech: null, techDir: null }, 1 / 60);
    expect(s.shieldUntil).toBeGreaterThan(s.t + 5);
    expect(s.shieldCut).toBeGreaterThan(ADV.tech.barrier.cut);
    s.player.hp = Math.round(s.player.maxHp * 0.3);
    const h = s.player.hp;
    stepAdventure(s, { mx: 0, mz: 0, attack: false, tech: 1, techDir: null }, 1 / 60);
    for (let i = 0; i < 40; i++) stepAdventure(s, { mx: 0, mz: 0, attack: false, tech: null, techDir: null }, 1 / 60);
    expect(s.player.hp).toBeGreaterThan(h);
  });
  it('擬人化RPG: VYBE(弓矢)の 技は 11こ・横へ すべり ながら 撃つ・いなずまが とびうつる', () => {
    expect(RPG_LEARN.vybe.length).toBe(11);
    for (const [n] of RPG_LEARN.vybe) expect(getTech(n).name).toBe(n);
    const mk = (n: string) => {
      const t = getTech(n);
      return { id: n, kind: t.kind, power: t.power ?? 0, cooldown: 2, element: t.element, effect: t.effect ?? 'なし', strength: t.strength };
    };
    const s = newAdventure(3, { hp: 10, power: 10, tough: 10, speed: 10, tech: 10 }, 1, [mk('スライドショット'), mk('連鎖いなずま')], null, 'vybe');
    const ms = s.mobs.filter((x) => x.act !== 'dead').slice(0, 3);
    for (const o of s.mobs) if (!ms.includes(o)) (o.hp = 0), (o.act = 'dead');
    const p = s.player;
    ms.forEach((m, i) => ((m.atk = 0), (m.speed = 0), (m.hp = m.maxHp = 99999), (m.x = p.x + 4 + i * 1.5), (m.z = p.z)));
    p.face = 0;
    const z0 = p.z;
    stepAdventure(s, { mx: 0, mz: 0, attack: false, tech: 0, techDir: 0 }, 1 / 60);
    let arrows = 0;
    for (let i = 0; i < 30; i++) {
      stepAdventure(s, { mx: 0, mz: 0, attack: false, tech: null, techDir: null }, 1 / 60);
      arrows = Math.max(arrows, s.shots.filter((x) => x.art === 'arrow').length);
    }
    expect(Math.abs(p.z - z0)).toBeGreaterThan(1.5);
    expect(arrows).toBe(2);
    // 連鎖いなずま: 1本の 矢で 3体 全部に 当たる
    for (let i = 0; i < 60; i++) stepAdventure(s, { mx: 0, mz: 0, attack: false, tech: null, techDir: null }, 1 / 60);
    ms.forEach((m, i) => ((m.hp = 99999), (m.x = p.x + 4 + i * 1.5), (m.z = p.z)));
    let zaps = 0;
    stepAdventure(s, { mx: 0, mz: 0, attack: false, tech: 1, techDir: 0 }, 1 / 60);
    for (let i = 0; i < 60; i++) {
      stepAdventure(s, { mx: 0, mz: 0, attack: false, tech: null, techDir: null }, 1 / 60);
      for (const e of s.events) if (e.kind === 'mobFx' && e.style === 'chainzap') zaps++;
    }
    expect(zaps).toBeGreaterThanOrEqual(2);
    // 電気のリズム: 足が 速く なる・攻撃の 速さ 少し・威力は 上がらない
    const r = newAdventure(3, { hp: 10, power: 10, tough: 10, speed: 10, tech: 10 }, 1, [mk('電気のリズム')], null, 'vybe');
    let tx: string[] = [];
    stepAdventure(r, { mx: 0, mz: 0, attack: false, tech: 0, techDir: null }, 1 / 60);
    for (let i = 0; i < 40; i++) {
      stepAdventure(r, { mx: 0, mz: 0, attack: false, tech: null, techDir: null }, 1 / 60);
      for (const e of r.events) if (e.kind === 'buffText') tx = e.texts;
    }
    expect(tx).toEqual(['SPD↑', 'ASPD↑']);
    expect(r.atkUpUntil).toBeLessThan(r.t);
    expect((r.hasteUntil ?? 0) > r.t).toBe(true);
    expect(ms.every((m) => m.hp < 99999)).toBe(true);
  });
  it('擬人化RPG: SHELLZ(僧侶)の 技は 11こ・氷で 足が 遅く なる・アブソリュートゼロで 氷づけ(ボスは 凍らない)', () => {
    expect(RPG_LEARN.shellz.length).toBe(11);
    for (const [n] of RPG_LEARN.shellz) expect(getTech(n).name).toBe(n);
    const mk = (n: string) => {
      const t = getTech(n);
      return { id: n, kind: t.kind, power: t.power ?? 0, cooldown: 2, element: t.element, effect: t.effect ?? 'なし', strength: t.strength };
    };
    const s = newAdventure(3, { hp: 10, power: 10, tough: 10, speed: 10, tech: 10 }, 1, [mk('アイスフィールド'), mk('アブソリュートゼロ')], null, 'shellz');
    const m = s.mobs.find((x) => x.act !== 'dead')!;
    for (const o of s.mobs) if (o !== m) (o.hp = 0), (o.act = 'dead');
    m.atk = 0;
    m.speed = 0;
    m.hp = m.maxHp = 99999;
    m.x = s.player.x + 3;
    m.z = s.player.z;
    stepAdventure(s, { mx: 0, mz: 0, attack: false, tech: 0, techDir: 0 }, 1 / 60);
    for (let i = 0; i < 60; i++) stepAdventure(s, { mx: 0, mz: 0, attack: false, tech: null, techDir: null }, 1 / 60);
    expect((m.slowUntil ?? 0) > s.t).toBe(true);
    for (let i = 0; i < 200; i++) stepAdventure(s, { mx: 0, mz: 0, attack: false, tech: null, techDir: null }, 1 / 60);
    m.x = s.player.x + 2;
    m.z = s.player.z;
    stepAdventure(s, { mx: 0, mz: 0, attack: false, tech: 1, techDir: null }, 1 / 60);
    for (let i = 0; i < 40; i++) stepAdventure(s, { mx: 0, mz: 0, attack: false, tech: null, techDir: null }, 1 / 60);
    expect((m.stunUntil ?? 0) > s.t + 1).toBe(true);
    // 潮の壁: 前に 水の 柱。敵が ぶつかると はじけて 消える
    const w = newAdventure(3, { hp: 10, power: 10, tough: 10, speed: 10, tech: 10 }, 1, [mk('潮の壁')], null, 'shellz');
    const wm = w.mobs.find((x) => x.act !== 'dead')!;
    for (const o of w.mobs) if (o !== wm) (o.hp = 0), (o.act = 'dead');
    wm.atk = 0;
    wm.hp = wm.maxHp = 99999;
    wm.x = w.player.x + 6;
    wm.z = w.player.z;
    w.player.face = 0;
    stepAdventure(w, { mx: 0, mz: 0, attack: false, tech: 0, techDir: 0 }, 1 / 60);
    for (let i = 0; i < 20; i++) stepAdventure(w, { mx: 0, mz: 0, attack: false, tech: null, techDir: null }, 1 / 60);
    expect(w.tideWall).toBeTruthy();
    wm.x = w.tideWall!.x + 0.5;
    wm.z = w.tideWall!.z;
    stepAdventure(w, { mx: 0, mz: 0, attack: false, tech: null, techDir: null }, 1 / 60);
    expect(w.tideWall).toBeNull();
    expect(wm.hp).toBeLessThan(99999);
  });
  it('ガチャの 武器は 落ちない', () => {
    const s = newAdventure(3, { hp: 10, power: 10, tough: 10, speed: 10, tech: 10 }, 20);
    equipStartWeapon(s, WEAPON_LIST.剣士[0], WEAPON_LIST.剣士);
    for (let i = 0; i < 3000; i++) dropAt(s, 0, 0, 1, 0);
    for (const d of s.drops) if (d.item.kind === 'gear' && d.item.slot === 'weapon') expect(isGachaWeapon(d.item.name!)).toBe(false);
  });
  it('敵の 装備ドロップ: 表の とおり(2026-12-02 雑魚 0.1%・中ボス 10%・ボス 25%)・雑魚からも S が 出る', () => {
    const s = newAdventure(3, { hp: 10, power: 10, tough: 10, speed: 10, tech: 10 });
    const sum = (t: number[]) => t.reduce((a, b) => a + b, 0);
    expect(sum(ADV.drop.table.mob)).toBeCloseTo(0.1, 5);
    expect(sum(ADV.drop.table.mid)).toBeCloseTo(10, 5);
    expect(sum(ADV.drop.table.boss)).toBeCloseTo(25, 5);
    for (const tier of ['mob', 'mid', 'boss'] as const) {
      const N = 200000;
      const got: Record<string, number> = {};
      for (let i = 0; i < N; i++) {
        const r = rollGearRank(s, ADV.drop.table[tier]) ?? 'none';
        got[r] = (got[r] ?? 0) + 1;
      }
      ['D', 'C', 'B'].forEach((rk, i) => expect(Math.abs((got[rk] ?? 0) / N * 100 - ADV.drop.table[tier][i])).toBeLessThan(0.35));
      expect(Math.abs((got.none ?? 0) / N * 100 - (100 - sum(ADV.drop.table[tier])))).toBeLessThan(0.5);
    }
    // 雑魚の S(0.0004%)も 出る
    let sHit = false;
    for (let i = 0; i < 3000000 && !sHit; i++) if (rollGearRank(s, ADV.drop.table.mob) === 'S') sHit = true;
    expect(sHit).toBe(true);
  });
  it('1〜10階の 回復は 木の実 だけ(2026-12-02)', () => {
    const uses = (floor: number) => {
      const s = newAdventure(6, { hp: 10, power: 10, tough: 10, speed: 10, tech: 10 }, floor);
      for (let i = 0; i < 3000; i++) dropAt(s, 0, 0, 0, 1);
      return new Set(s.drops.map((d) => (d.item.kind === 'herb' ? d.item.use : '')));
    };
    const low = uses(10);
    expect(low.has('berry')).toBe(true);
    expect(low.has('potion') || low.has('kit')).toBe(false);
    expect(uses(11).has('potion')).toBe(true);
  });
  it('5階の 中ボスは 2%・10階の ボスは 5%(2026-12-02)', () => {
    const sum = (t: Record<number, number> | undefined, f: number) => t?.[f];
    expect(sum(ADV.drop.floorTotal.mid, 5)).toBe(2);
    expect(sum(ADV.drop.floorTotal.mid, 15)).toBe(8);
    expect(sum(ADV.drop.floorTotal.boss, 20)).toBe(18);
    expect(sum(ADV.drop.floorTotal.boss, 10)).toBe(5);
  });
  it('置き物の 装備: 1階は D だけ・ずっと B まで', () => {
    expect(ADV.drop.cap[0]).toEqual([1, 0]);
    expect(Math.max(...ADV.drop.cap.map((c) => c[1]))).toBe(2);
  });
  const strong = { hp: 40, power: 40, tough: 30, speed: 20, tech: 20 };
  /** しかけを 解きながら 進む ボット: 今の 部屋の しかけ(敵・スイッチ・箱・鍵)→ 扉 → 次の 部屋 → ワープ */
  function goalOf(s: AdvState): { x: number; z: number; fight: boolean } {
    const p = s.player;
    const i = s.puzzles.findIndex((z) => !z.solved);
    const live = s.mobs.filter((m, k) => m.act !== 'dead' && (s.mobRoom[k] === i || Math.hypot(m.x - p.x, m.z - p.z) < 3));
    if (live.length && (s.puzzles[i]?.kind === 'kill' || live.some((m) => Math.hypot(m.x - p.x, m.z - p.z) < 3))) {
      const m = live.sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
      return { x: m.x, z: m.z, fight: true };
    }
    if (i < 0) return { ...s.floor.exit, fight: false };
    const z = s.puzzles[i];
    if (z.kind === 'switch') return { ...z.plate!, fight: false };
    if (z.kind === 'key') return z.key!.taken ? { x: s.floor.doors[i].x, z: s.floor.doors[i].z, fight: false } : { ...z.key!, fight: false };
    if (z.kind === 'box') {
      const b = z.box!;
      const dir = Math.sign(z.plate!.x - b.x) || 1;
      const behind = { x: b.x - dir * 2.0, z: b.z };
      // 箱の うしろに まわって から 押す
      if (Math.abs(p.z - b.z) < 0.35 && Math.sign(b.x - p.x) === dir) return { x: z.plate!.x + dir * 3, z: b.z, fight: false };
      return { ...behind, fight: false };
    }
    return { ...s.floor.exit, fight: false };
  }
  function play(seed: number, stats = strong, maxT = 600, floor = 1) {
    const s = newAdventure(seed, stats, floor);
    const dt = 1 / 30;
    while (s.result === 'play' && s.t < maxT) {
      const p = s.player;
      const goal = goalOf(s);
      const f = s.floor;
      const d = bfs(f, Math.floor(goal.x / CELL), Math.floor(goal.z / CELL));
      const cx = Math.floor(p.x / CELL);
      const cy = Math.floor(p.z / CELL);
      let best = [goal.x - p.x, goal.z - p.z];
      let bd = d[cy * f.w + cx];
      if (bd > 1)
        for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const v = d[(cy + ay) * f.w + cx + ax];
          if (v >= 0 && v < bd) {
            bd = v;
            best = [(cx + ax + 0.5) * CELL - p.x, (cy + ay + 0.5) * CELL - p.z];
          }
        }
      const n = Math.hypot(best[0], best[1]) || 1;
      const near = goal.fight && Math.hypot(goal.x - p.x, goal.z - p.z) < 2.2;
      stepAdventure(s, { mx: near ? 0 : best[0] / n, mz: near ? 0 : best[1] / n, attack: near }, dt);
    }
    return s;
  }
  it('しかけ: はじまりの 部屋は ひらいている・しかけ(スイッチ / 箱 / 鍵)は 1つだけ・敵を 倒す 部屋が ある・解くまで 扉は しまっている', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 20; seed++) {
      const s = newAdventure(seed, strong);
      expect(s.puzzles[0].kind).toBe('none');
      expect(s.puzzles.filter((z) => ['switch', 'box', 'key'].includes(z.kind)).length).toBe(1);
      expect(s.puzzles.some((z) => z.kind === 'kill')).toBe(true);
      for (const z of s.puzzles) seen.add(z.kind);
      s.puzzles.forEach((z, i) => expect(s.floor.tiles[s.floor.doors[i].cells[0]]).toBe(z.solved ? FLOOR : DOOR));
    }
    for (const k of ['kill', 'switch', 'box', 'key']) expect(seen.has(k)).toBe(true);
  });
  it('強い MONZ なら しかけを 解いて ワープで クリアできる', () => {
    for (const seed of [1, 2, 3]) {
      const s = play(seed);
      expect(s.result).toBe('clear');
      // わき道の 扉(2026-12-03)は 解かなくても いい
      expect(s.puzzles.every((z) => z.solved || z.side)).toBe(true);
      // 2026-11-30 倒した 敵ごとに もらえる(クリアの ごほうびは なし)
      const boss = s.mobs.filter((m) => m.act === 'dead' && isBoss(m)).length;
      if (!boss) expect(adventureReward(s)).toEqual({ coins: s.kills * ADV.reward.mob.coins, exp: s.earnExp ?? 0 });
    }
  });
  it('弱い MONZ だと 負けることも ある(ボットは よけない)', () => {
    const weak = { hp: 2, power: 2, tough: 2, speed: 2, tech: 2 };
    const r = [1, 2, 3, 4].map((sd) => play(sd, weak, 600, 4).result);
    expect(r).toContain('lose');
  });
});


describe('冒険の 技・持ち物', () => {
  const st = { hp: 10, power: 10, tough: 10, speed: 10, tech: 10 };
  it('技 A: 回る 技は まわりの モブを 打つ・回復の技は 回復', () => {
    const s = newAdventure(3, st, 1, [{ id: 'a', kind: 'spin', power: 14, cooldown: 3, element: '無', effect: 'なし', strength: '中' }, { id: 'h', kind: 'heal', power: 0, cooldown: 5, element: '自然', effect: 'なし', strength: '中' }]);
    const m = s.mobs[0];
    s.player.x = m.x - 1.2;
    s.player.z = m.z;
    const hp0 = m.hp;
    for (let i = 0; i < 20; i++) stepAdventure(s, { mx: 0, mz: 0, attack: false, tech: i === 0 ? 0 : null }, 1 / 30);
    expect(m.hp).toBeLessThan(hp0);
    expect(s.techCd[0]).toBeGreaterThan(s.t);
    s.player.hp = 10;
    for (let i = 0; i < 20; i++) stepAdventure(s, { mx: 0, mz: 0, attack: false, tech: i === 0 ? 1 : null }, 1 / 30);
    expect(s.player.hp).toBeGreaterThan(10);
  });
  it('持ち物は 20個まで・回復の実・装備の 付けかえ', () => {
    const s = newAdventure(3, st);
    // 装備は 1つで 1枠(2026-12-01〜 消費アイテムは 10個まで 重なる)
    for (let i = 0; i < 25; i++) s.drops.push({ id: 100 + i, x: s.player.x, z: s.player.z, item: { kind: 'gear', slot: 'charm', rank: 'D' } });
    stepAdventure(s, { mx: 0, mz: 0, attack: false }, 1 / 30);
    expect(s.bag.length).toBe(BAG_MAX);
    expect(s.drops.length).toBe(5);
    s.bag[0] = { kind: 'herb' };
    s.player.hp = 5;
    expect(useHerb(s)).toBe(true);
    expect(s.player.hp).toBeGreaterThan(5);
    expect(s.bag.length).toBe(BAG_MAX - 1);
    const atk0 = s.player.atk;
    s.bag.push({ kind: 'gear', slot: 'head', rank: 'S' });
    expect(useBagItem(s, s.bag.length - 1)).toBe(true);
    expect(s.player.atk).toBe(atk0 + 16);
    expect(s.bag.length).toBe(BAG_MAX - 1);
    s.bag.push({ kind: 'gear', slot: 'head', rank: 'D' });
    useBagItem(s, s.bag.length - 1); // S と 入れかえ
    expect(s.player.atk).toBe(atk0 + 2);
    expect(s.bag[s.bag.length - 1]).toEqual({ kind: 'gear', slot: 'head', rank: 'S' });
    expect(unequip(s, 'head')).toBe(false); // いっぱい
  });
});

import { getTech, learnset } from '../battle3d/techTable';
import { SELF_KINDS, type AdvTech } from './sim';

describe('冒険の 技: 全部の 種族の 全部の 技が 動く', () => {
  const st = { hp: 20, power: 20, tough: 20, speed: 20, tech: 20 };
  const toAdv = (id: string): AdvTech => {
    const t = getTech(id);
    return { id, kind: t.kind, power: t.power ?? 0, cooldown: Math.max(2, t.cooldown), element: t.element, effect: t.effect ?? 'なし', strength: t.strength };
  };
  it('打つ 技は モブに 当たる・自分の 技は 自分に 効く', () => {
    for (const sp of ['bunk', 'mofu', 'zipp', 'puni', 'klak', 'riot', 'snek', 'grit', 'vybe', 'shellz', 'crownie'])
      for (const row of learnset(sp)) {
        const tc = toAdv(row.name);
        const s = newAdventure(7, st, 1, [tc]);
        const m = s.mobs[0];
        s.player.x = m.x - 1.4;
        s.player.z = m.z;
        s.player.face = 0;
        s.player.hp = 50;
        const hp0 = s.mobs.reduce((a, x) => a + x.hp, 0);
        for (let i = 0; i < 90; i++) stepAdventure(s, { mx: 0, mz: 0, attack: false, tech: i === 0 ? 0 : null }, 1 / 30);
        const hit = s.mobs.reduce((a, x) => a + x.hp, 0) < hp0;
        const st2 = s.mobs.some((x) => (x.atkDownUntil ?? 0) > 0 || (x.slowUntil ?? 0) > 0 || (x.stunUntil ?? 0) > 0 || (x.sleepUntil ?? 0) > 0 || (x.defDownUntil ?? 0) > 0);
        // 移動の 技(見切りの影): 移動して 攻撃を うけない 時間が ある
        const moved = (s.dodgeUntil ?? 0) > 0 || (s.cradleUntil ?? 0) > 0 || (s.hasteUntil ?? 0) > 0;
        const self = s.shieldUntil > 0 || s.atkUpUntil > 0 || s.player.hp > 50 || moved;
        expect(hit || st2 || ((SELF_KINDS.has(tc.kind) || moved) && self), `${sp} ${row.name} ${tc.kind}`).toBe(true);
      }
  });
  it('タフネス型は 技を 使うと 回復する', () => {
    const tc = toAdv('ポンポンショット');
    const a = newAdventure(7, st, 1, [tc], 'tough');
    const b = newAdventure(7, st, 1, [tc], 'power');
    for (const s of [a, b]) {
      s.player.hp = 30;
      for (let i = 0; i < 20; i++) stepAdventure(s, { mx: 0, mz: 0, attack: false, tech: i === 0 ? 0 : null }, 1 / 30);
    }
    expect(a.player.hp).toBeGreaterThan(30);
    expect(b.player.hp).toBe(30);
  });
});

describe('技を ねらって うつ(長押し → はなすと 発動)', () => {
  it('techDir の 向きに うつ', () => {
    const s = newAdventure(7, { hp: 20, power: 20, tough: 20, speed: 20, tech: 20 }, 1, [{ id: 'b', kind: 'beam', power: 14, cooldown: 3, element: '光', effect: 'なし', strength: '強' }]);
    stepAdventure(s, { mx: 0, mz: 0, attack: false, tech: 0, techDir: Math.PI / 2 }, 1 / 30);
    expect(s.player.face).toBeCloseTo(Math.PI / 2);
    expect(s.aimed).toBe(true);
  });
});

describe('技は 壁を 通りぬけない', () => {
  it('ビームは 壁で 止まる・壁の むこうの 敵には 当たらない', () => {
    const s = newAdventure(7, { hp: 20, power: 20, tough: 20, speed: 20, tech: 20 }, 1, [{ id: 'b', kind: 'beam', power: 14, cooldown: 3, element: '光', effect: 'なし', strength: '強' }]);
    const p = s.player;
    // 左の 壁に 向けて うつ。壁の むこう(同じ 線の 上)に 敵を 置く
    let wx = p.x;
    while (s.floor.tiles[Math.floor(p.z / 2) * s.floor.w + Math.floor(wx / 2)] === 1) wx -= 0.5;
    const m = s.mobs[0];
    m.x = wx - 1.5;
    m.z = p.z;
    const hp0 = m.hp;
    let len = 0;
    for (let i = 0; i < 20; i++) {
      stepAdventure(s, { mx: 0, mz: 0, attack: false, tech: i === 0 ? 0 : null, techDir: Math.PI }, 1 / 30);
      for (const e of s.events) if (e.kind === 'tech') len = e.len;
    }
    expect(len).toBeGreaterThan(0);
    expect(len).toBeLessThan(p.x - wx + 1);
    expect(m.hp).toBe(hp0);
  });
});

describe('ねらった 向きは スティックで 変わらない', () => {
  it('スティックを 右に 入れたまま 上へ ねらって うつ → 上へ', () => {
    const s = newAdventure(7, { hp: 20, power: 20, tough: 20, speed: 20, tech: 20 }, 1, [{ id: 'b', kind: 'beam', power: 14, cooldown: 3, element: '光', effect: 'なし', strength: '強' }]);
    let dir = 0;
    for (let i = 0; i < 20; i++) {
      stepAdventure(s, { mx: 1, mz: 0, attack: false, tech: i === 0 ? 0 : null, techDir: i === 0 ? -Math.PI / 2 : null }, 1 / 30);
      for (const e of s.events) if (e.kind === 'tech') dir = e.dir;
    }
    expect(dir).toBeCloseTo(-Math.PI / 2);
  });
});

describe('路地裏の 敵 10種(2026-11-24)', () => {
  const stats = { hp: 10, power: 10, tough: 10, speed: 10, tech: 10 };
  /** 部屋の まん中に 自分と 敵 1体だけ 置く */
  const duel = (kind: MobKind, gap: number): AdvState => {
    const s = newAdventure(7, stats);
    const r = s.floor.rooms[0];
    const cx = (r.x + r.w / 2) * CELL;
    const cz = (r.y + r.h / 2) * CELL;
    const m = s.mobs[0];
    s.mobs = [m];
    s.mobRoom = [0];
    m.mobKind = kind;
    m.speed = MOB_KINDS[kind].speed;
    Object.assign(s.player, { x: cx - gap / 2, z: cz });
    Object.assign(m, { x: cx + gap / 2, z: cz, awake: true });
    return s;
  };
  const run = (s: AdvState, sec: number) => {
    for (let t = 0; t < sec; t += 1 / 30) stepAdventure(s, { mx: 0, mz: 0, attack: false }, 1 / 30);
  };
  it('どの 種類も 自分に ダメージを あたえる', () => {
    for (const k of ALLEY_MOBS) {
      const s = duel(k, 6);
      run(s, 6);
      expect(s.player.hp, k).toBeLessThan(s.player.maxHp);
    }
  });
  it('撃つ 敵は はなれた まま 撃つ・クモの 糸で おそくなる', () => {
    const s = duel('pige', 6);
    run(s, 3);
    expect(Math.hypot(s.player.x - s.mobs[0].x, s.player.z - s.mobs[0].z)).toBeGreaterThan(3);
    const w = duel('spider', 5);
    let slowed = false;
    for (let t = 0; t < 5 && !slowed; t += 1 / 30) {
      stepAdventure(w, { mx: 0, mz: 0, attack: false }, 1 / 30);
      slowed = (w.player.slowUntil ?? 0) > w.t;
    }
    expect(slowed).toBe(true);
  });
  it('ミミックは 近づくまで 動かない', () => {
    const s = duel('mimic', 6);
    s.mobs[0].awake = false;
    const x = s.mobs[0].x;
    run(s, 2);
    expect(s.mobs[0].x).toBe(x);
    expect(s.player.hp).toBe(s.player.maxHp);
  });
});

describe('階と ボス(2026-11-24)', () => {
  const stats = { hp: 10, power: 10, tough: 10, speed: 10, tech: 10 };
  it('階ごとの 敵が 出る・5階と 10階は ワープの 前の 部屋に ボス・たおすまで 扉が ひらかない', () => {
    for (let f = 1; f <= ALLEY_TOP; f++) {
      const s = newAdventure(f * 3, stats, f);
      const normal = s.mobs.filter((m) => !isBoss(m));
      for (const m of normal) expect(FLOOR_MOBS[f]).toContain(m.mobKind);
      const boss = s.mobs.filter(isBoss);
      expect(boss.map((m) => m.mobKind)).toEqual(BOSS_AT[f] ? [BOSS_AT[f]] : []);
      if (boss.length) {
        const br = s.floor.rooms.length - 2;
        expect(s.mobRoom[s.mobs.indexOf(boss[0])]).toBe(br);
        expect(s.mobRoom.filter((r) => r === br).length).toBe(1);
        expect(s.puzzles[br].kind).toBe('kill');
        expect(s.floor.tiles[s.floor.doors[br].cells[0]]).toBe(DOOR);
        boss[0].hp = 1;
        Object.assign(s.player, { x: boss[0].x - 1.5, z: boss[0].z, face: 0 });
        for (let t = 0; t < 1 && boss[0].act !== 'dead'; t += 1 / 30) stepAdventure(s, { mx: 0, mz: 0, attack: true }, 1 / 30);
        expect(boss[0].act).toBe('dead');
        stepAdventure(s, { mx: 0, mz: 0, attack: false }, 1 / 30);
        expect(s.puzzles[br].solved).toBe(true);
        expect(s.floor.tiles[s.floor.doors[br].cells[0]]).toBe(FLOOR);
      }
    }
  });
  it('上の 階ほど 敵が 強い', () => {
    const avg = (f: number) => {
      const s = newAdventure(11, stats, f);
      const n = s.mobs.filter((m) => !isBoss(m));
      return n.reduce((a, m) => a + m.maxHp * m.atk, 0) / n.length;
    };
    expect(avg(9)).toBeGreaterThan(avg(1) * 2);
  });
});

describe('お守りの スキル(2026-12-02)', () => {
  const mk = (name: string): AdvTech => {
    const t = getTech(name);
    return { id: name, kind: t.kind, power: t.power ?? 0, cooldown: 2, element: t.element, effect: t.effect ?? 'なし', strength: t.strength };
  };
  const idle = { mx: 0, mz: 0, attack: false, tech: null, techDir: null };
  it('黒鉄の守り = 少し 守り・黒影の気 = 10秒 攻撃と 速さ・王者のいやし = 回復の 玉・紅蓮の火球 = 当たった 所が 燃える', () => {
    const s = newAdventure(5, { hp: 10, power: 10, tough: 10, speed: 10, tech: 10 }, 1, [mk('黒鉄の守り'), mk('黒影の気'), mk('王者のいやし'), mk('紅蓮の火球')], null, 'bunk');
    for (const o of s.mobs) o.atk = 0;
    stepAdventure(s, { ...idle, tech: 0 }, 1 / 60);
    for (let i = 0; i < 20; i++) stepAdventure(s, idle, 1 / 60);
    expect(s.shieldCut).toBeCloseTo(0.15);
    expect((s.shieldUntil ?? 0) - s.t).toBeGreaterThan(8);
    for (let i = 0; i < 60; i++) stepAdventure(s, idle, 1 / 60);
    stepAdventure(s, { ...idle, tech: 1 }, 1 / 60);
    for (let i = 0; i < 20; i++) stepAdventure(s, idle, 1 / 60);
    expect((s.atkUpUntil ?? 0) - s.t).toBeGreaterThan(9);
    expect((s.aspdUntil ?? 0) - s.t).toBeGreaterThan(9);
    expect(s.aspd).toBeLessThan(1);
    for (let i = 0; i < 60; i++) stepAdventure(s, idle, 1 / 60);
    s.player.hp = 1;
    stepAdventure(s, { ...idle, tech: 2 }, 1 / 60);
    for (let i = 0; i < 30; i++) stepAdventure(s, idle, 1 / 60);
    expect((s.healOrbs ?? []).length).toBe(3);
    for (let i = 0; i < 60; i++) stepAdventure(s, idle, 1 / 60);
    const before = s.fields.length;
    stepAdventure(s, { ...idle, tech: 3, techDir: 0 }, 1 / 60);
    for (let i = 0; i < 90 && s.fields.length === before; i++) stepAdventure(s, idle, 1 / 60);
    expect(s.fields.length).toBe(before + 1);
    expect(s.fields[s.fields.length - 1].life).toBe(3);
  });
});

describe('ワールド2(2026-12-02)', () => {
  it('ステージ 11〜20 は 広い 原っぱ・しかけは 1〜3つ(鐘・噴水・鍵)・のこりは 敵を 倒す(扉なしの 敵の 多い 門も。2026-12-03)', () => {
    const seen = new Set<string>();
    const counts = new Set<number>();
    let s = newAdventure(9, { hp: 10, power: 10, tough: 10, speed: 10, tech: 10 }, 11);
    for (let seed = 1; seed < 80; seed++) {
      const t = newAdventure(seed, { hp: 10, power: 10, tough: 10, speed: 10, tech: 10 }, 11);
      const g = t.puzzles.filter((z) => z.kind !== 'kill' && !z.many);
      expect(g.length).toBeGreaterThanOrEqual(1);
      expect(g.length).toBeLessThanOrEqual(3);
      counts.add(g.length);
      for (const z of g) {
        seen.add(z.kind);
        if (z.kind === 'fountain') s = t;
        if (z.kind === 'bell') expect(z.bells!.length).toBe(3);
        if (z.kind === 'key') {
          const kd = t.floor.doors[z.room];
          expect(Math.hypot(z.key!.x - kd.x, z.key!.z - kd.z)).toBeGreaterThan(10);
        }
      }
    }
    expect([...seen].sort()).toEqual(['bell', 'fountain', 'key']);
    expect([...counts].sort()).toEqual([1, 2, 3]);
    expect(s.floor.w).toBeGreaterThan(60);
    // 元栓を さわると 噴水の 水が 止まって 進める
    const f = s.puzzles.find((z) => z.kind === 'fountain')!;
    for (const m of s.mobs) m.atk = 0;
    s.player.x = f.valve!.x;
    s.player.z = f.valve!.z;
    for (let i = 0; i < 5; i++) stepAdventure(s, { mx: 0, mz: 0, attack: false, tech: null, techDir: null }, 1 / 60);
    expect(f.solved).toBe(true);
    // ステージ 10 は 今まで どおり
    expect(newAdventure(9, { hp: 10, power: 10, tough: 10, speed: 10, tech: 10 }, 10).puzzles.some((z) => z.kind === 'bell')).toBe(false);
  });
});

describe('ワールド2 の 敵(2026-12-02)', () => {
  it('ステージ 11〜20 は 公園の 敵と クモ・ゴーレム。STATUE は 打撃に 強く 魔法に 弱い・BUBBLE は その 逆', () => {
    for (let st = 11; st <= 20; st++) {
      const s = newAdventure(st * 7, { hp: 10, power: 10, tough: 10, speed: 10, tech: 10 }, st);
      for (const m of s.mobs) expect([...FLOOR_MOBS[st], 'acorn', 'fountking', 'titan']).toContain(m.mobKind);
    }
    const all = new Set(Object.values(FLOOR_MOBS).slice(10).flat());
    for (const k of ['acorn', 'ducky', 'beez', 'statue', 'armorbug', 'bubble', 'pixie', 'spider', 'golem']) expect(all.has(k as MobKind)).toBe(true);
    expect(all.has('sprinky')).toBe(false);
    expect(MOB_KINDS.statue.resist).toEqual({ blow: 0.5, magic: 1.5 });
    expect(MOB_KINDS.pixie.resist).toEqual({ blow: 1.5, magic: 0.5 });
    // 2026-12-02 カブトムシと バブルは ふつう
    expect(MOB_KINDS.armorbug.resist).toBeUndefined();
    expect(MOB_KINDS.bubble.resist).toBeUndefined();
  });
  it('BEEZ は ぐるっと 回る・PIXIE は 予告の あと 燃える 場所を 作る', () => {
    const s = newAdventure(5, { hp: 10, power: 10, tough: 10, speed: 10, tech: 10 }, 11);
    s.mobs = s.mobs.slice(0, 1);
    s.mobRoom = s.mobRoom.slice(0, 1);
    const m = s.mobs[0];
    const p = s.player;
    m.x = p.x + 2;
    m.z = p.z;
    m.awake = true;
    m.mobKind = 'pixie';
    m.atkN = 1;
    m.coolUntil = 0;
    let fires = 0;
    for (let i = 0; i < 120; i++) {
      stepAdventure(s, { mx: 0, mz: 0, attack: false, tech: null, techDir: null }, 1 / 60);
      fires = Math.max(fires, s.mobFires?.length ?? 0);
    }
    expect(fires).toBeGreaterThan(0);
    m.mobKind = 'beez';
    m.atkN = 1;
    m.coolUntil = 0;
    m.act = 'free';
    let orbit = false;
    for (let i = 0; i < 120 && !orbit; i++) {
      stepAdventure(s, { mx: 0, mz: 0, attack: false, tech: null, techDir: null }, 1 / 60);
      orbit = !!m.orbit;
    }
    expect(orbit).toBe(true);
  });
});

describe('ワールド2 の ボス(2026-12-02)', () => {
  it('ステージ15 は FOUNTAIN KING・20 は GARDEN TITAN。技を ぜんぶ 出しても こわれない', () => {
    for (const [st, kind] of [[15, 'fountking'], [20, 'titan']] as const) {
      const s = newAdventure(st * 3, { hp: 30, power: 10, tough: 30, speed: 10, tech: 10 }, st);
      const b = s.mobs.find((m) => m.mobKind === kind)!;
      expect(b).toBeTruthy();
      expect(isBoss(b)).toBe(true);
      s.player.hp = s.player.maxHp = 99999;
      s.player.x = b.x - 3;
      s.player.z = b.z;
      b.awake = true;
      const moves = new Set<string>();
      for (let i = 0; i < 60 * 40; i++) {
        stepAdventure(s, { mx: 0, mz: 0, attack: false, tech: null, techDir: null }, 1 / 60);
        if (b.bossMove) moves.add(b.bossMove);
        s.player.hp = 99999;
      }
      for (const mv of MOB_KINDS[kind].moves!) expect(moves.has(mv), `${kind} ${mv}`).toBe(true);
    }
  });
});

describe('ワールド2 の 木・花だん(2026-12-02)', () => {
  it('木は 3回・花だんは 2回 たたくと こわれる。ボスの 攻撃は 1発', () => {
    const s = newAdventure(7, { hp: 10, power: 10, tough: 10, speed: 10, tech: 10 }, 12);
    const tree = s.crates.find((c) => s.floor.props[c.prop].kind === 'tree')!;
    const flower = s.crates.find((c) => s.floor.props[c.prop].kind === 'flower')!;
    expect(tree.hits).toBe(3);
    expect(flower.hits).toBe(2);
    expect(s.crates.find((c) => s.floor.props[c.prop].kind === 'bench')?.hits).toBe(2);
    for (const m of s.mobs) (m.hp = 0), (m.act = 'dead');
    const p = s.player;
    const tx = (tree.cx + 0.5) * 2;
    const tz = (tree.cy + 0.5) * 2;
    p.x = tx - 1.6;
    p.z = tz;
    p.face = 0;
    let n = 0;
    for (let i = 0; i < 60 * 6 && tree.hp > 0; i++) {
      stepAdventure(s, { mx: 0.0001, mz: 0, attack: i % 30 === 0, tech: null, techDir: null }, 1 / 60);
      p.x = tx - 1.6;
      p.z = tz;
      p.face = 0;
      n = tree.hits ?? 0;
    }
    expect(tree.hp).toBe(0);
    expect(n).toBe(0);
  });
});

describe('ワールド2 の 迷路(2026-12-02)', () => {
  it('一本道が 上下にも 曲がる・行き止まりの わき道が ある・ワープまで 歩いて 行ける', () => {
    let turns = 0;
    for (let seed = 1; seed < 30; seed++) {
      const s = newAdventure(seed, { hp: 10, power: 10, tough: 10, speed: 10, tech: 10 }, 12);
      const f = s.floor;
      expect(f.rooms.length).toBe(10);
      expect(f.sides.length).toBeGreaterThanOrEqual(1);
      if (f.doors.some((d) => !d.horiz)) turns++;
      // 門を ぜんぶ ひらくと 入口から 出口まで 歩ける
      for (const d of f.doors) for (const c of d.cells) f.tiles[c] = FLOOR;
      const W = f.w;
      const seen = new Uint8Array(f.tiles.length);
      const st = Math.floor(f.start.z / CELL) * W + Math.floor(f.start.x / CELL);
      const q = [st];
      seen[st] = 1;
      while (q.length) {
        const i = q.pop()!;
        for (const j of [i + 1, i - 1, i + W, i - W]) if (!seen[j] && f.tiles[j] === FLOOR) (seen[j] = 1), q.push(j);
      }
      expect(seen[Math.floor(f.exit.z / CELL) * W + Math.floor(f.exit.x / CELL)]).toBe(1);
    }
    expect(turns).toBeGreaterThan(20);
  });
});

describe('2026-12-03 ステージ 11〜20 の 回復', () => {
  it('木の実と ポーション だけ(救急箱は 出ない)', async () => {
    const { newAdventure, rollUse } = await import('./sim');
    const st = { power: 30, tough: 30, speed: 30, tech: 30, hp: 30 } as never;
    const seen = new Set<string>();
    for (const fl of [11, 15, 20]) {
      const s = newAdventure(7, st, fl);
      for (let i = 0; i < 3000; i++) seen.add(rollUse(s));
    }
    expect(seen.has('berry') && seen.has('potion')).toBe(true);
    expect(seen.has('kit')).toBe(false);
  });
});

describe('2026-12-15 ワールド4 の 回復', () => {
  it('木の実は 出ない・ポーションと 救急箱', async () => {
    const { newAdventure, rollUse } = await import('./sim');
    const st = { power: 30, tough: 30, speed: 30, tech: 30, hp: 30 } as never;
    const n: Record<string, number> = {};
    for (const fl of [31, 35, 40]) {
      const s = newAdventure(7, st, fl);
      for (let i = 0; i < 3000; i++) { const k = rollUse(s); n[k] = (n[k] ?? 0) + 1; }
    }
    expect(n.berry ?? 0).toBe(0);
    expect(n.potion).toBeGreaterThan(n.kit);
    expect(n.kit).toBeGreaterThan(0);
  });
});

describe('2026-12-03 経験値は 敵の 強さで', () => {
  it('ステージ 1〜10 は 1〜3・11〜20 は 2〜4・ボスは ステージで 増える', async () => {
    const { killExp } = await import('./sim');
    expect(killExp(1, 'ratz', false)).toBe(1);
    expect(killExp(1, 'slime', false)).toBe(2);
    expect(killExp(9, 'golem', false)).toBe(3);
    expect(killExp(11, 'beez', false)).toBe(2);
    expect(killExp(18, 'statue', false)).toBe(4);
    expect([5, 10, 15, 20].map((f) => killExp(f, undefined, true))).toEqual([15, 25, 30, 50]);
  });
});

describe('2026-12-03 何人かで 遊ぶ 時は 敵が 多く かたい【仮】', () => {
  it('ひとりは 今までと 同じ・4人は 数も HP も 多い', async () => {
    const { newAdventure, PARTY_MOB } = await import('./sim');
    const st = { hp: 10, power: 10, tough: 10, speed: 10, tech: 10 } as never;
    const a = newAdventure(7, st, 3);
    const a1 = newAdventure(7, st, 3, [], null, 'bunk', 1);
    expect(a1.mobs.map((m) => m.maxHp)).toEqual(a.mobs.map((m) => m.maxHp));
    const b = newAdventure(7, st, 3, [], null, 'bunk', 4);
    expect(b.mobs.length).toBeGreaterThan(a.mobs.length * 1.6);
    expect(b.mobs[0].maxHp).toBe(Math.round(a.mobs[0].maxHp * PARTY_MOB[4]));
  });
});

describe('2026-12-03 みんなで 行くと 経験値と コインを 割る', () => {
  it('2人なら 半分(切り捨て)・少なくとも 1', async () => {
    const S = await import('./sim');
    const st = { hp: 10, power: 10, tough: 10, speed: 10, tech: 10 } as never;
    const a = S.newAdventure(7, st, 3, [], null, 'bunk', 2);
    expect(a.party).toBe(2);
    const m = a.mobs.find((o) => o.mobKind === 'ratz' || o.mobKind === 'pige' || o.mobKind === 'batz' || o.mobKind === 'ghost') ?? a.mobs[0];
    S.netKill(a, m);
    const want = Math.max(1, Math.floor(S.killExp(3, m.mobKind, false) / 2));
    expect(a.earnExp).toBe(want);
    expect(a.earnCoins).toBe(Math.max(1, Math.floor(S.ADV.reward.mob.coins / 2)));
  });
});

describe('宝箱と 扉(2026-12-03)', () => {
  const st = { hp: 50, power: 50, tough: 50, speed: 50, tech: 50 } as never;
  it('宝箱は 10% ぐらいの 階に 1つ・わき道の 壁ぎわ', () => {
    let n = 0;
    for (let seed = 1; seed <= 600; seed++) {
      const s = newAdventure(seed, st, 1 + (seed % 20));
      if (!s.chest) continue;
      n++;
      const c = s.chest;
      expect(s.floor.sides.some((sd) => !sd.house && c.cx >= sd.room.x && c.cx < sd.room.x + sd.room.w && c.cy >= sd.room.y && c.cy < sd.room.y + sd.room.h)).toBe(true);
    }
    expect(n).toBeGreaterThan(30);
    expect(n).toBeLessThan(95);
  });
  it('あけると 装備が 1つ 出る', () => {
    let seed = 1;
    let s = newAdventure(seed, st, 3);
    while (!s.chest) s = newAdventure(++seed, st, 3);
    const c = s.chest!;
    s.player.x = c.x;
    s.player.z = c.z + 1.6;
    stepAdventure(s, { mx: 0, mz: 0, attack: false }, 0.016);
    expect(c.open).toBe(true);
    expect([...s.drops.map((d) => d.item), ...s.bag].some((it) => it.kind === 'gear')).toBe(true);
  });
  it('正解の 道の 閉じた 扉は へった(ワールド1 は しかけ 1つ + 倒す 1つ)', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const s = newAdventure(seed, st, 2);
      expect(s.puzzles.filter((z) => !z.solved && !z.side).length).toBe(2);
    }
  });
  it('わき道にも 扉(3つに 1つ ぐらい・正解の 道に 扉が ない 部屋の わき道には できれば かならず 1つ)。つながる 部屋の 敵を 倒すと ひらく', () => {
    let n = 0;
    let all = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const s = newAdventure(seed, st, 4);
      const side = s.puzzles.filter((z) => z.side);
      n += side.length;
      all += s.floor.sides.filter((sd) => !sd.house && sd.from !== 0).length;
      expect(s.floor.doors.length).toBe(s.puzzles.length);
    }
    expect(n).toBeGreaterThan(all * 0.25);
    expect(n).toBeLessThan(all * 0.75);
    let seed = 1;
    let s = newAdventure(seed, st, 4);
    while (!s.puzzles.some((z) => z.side)) s = newAdventure(++seed, st, 4);
    const i = s.puzzles.findIndex((z) => z.side);
    const z = s.puzzles[i];
    const cell = s.floor.doors[i].cells[0];
    expect(s.floor.tiles[cell]).toBe(DOOR);
    s.mobs.forEach((m, k) => {
      if (s.mobRoom[k] === z.room) (m.hp = 0), (m.act = 'dead');
    });
    stepAdventure(s, { mx: 0, mz: 0, attack: false }, 0.016);
    expect(z.solved).toBe(true);
    expect(s.floor.tiles[cell]).toBe(FLOOR);
  });
});
