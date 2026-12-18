import { describe, expect, it } from 'vitest';
import { TRAP } from './traps';
import { BOSS_AT, DARK, LAVA, SOUL, FLOOR_MOBS, litAt, maouChange, maouTalk, MAOU_TALK, EAGLE, DINO, onLava, mirrorOn, newAdventure, stepAdventure, type AdvState, type Actor, type MobKind } from './sim';

const ST = { hp: 60, power: 60, tough: 60, speed: 50, tech: 50 };
const idle = { mx: 0, mz: 0, attack: false };
const W5: MobKind[] = ['kageboshi', 'rosoku', 'kanoke', 'kusari', 'kasegolem', 'mirror', 'nabe', 'kamakiri', 'karakasa', 'kinkagi'];
const go = (s: AdvState, sec: number, inp = idle) => {
  for (let t = 0; t < sec; t += 1 / 30) stepAdventure(s, inp, 1 / 30);
};
const stage = (lv: number) => newAdventure(7, ST, lv);
const solo = (s: AdvState, kind: MobKind, dx: number): Actor => {
  const m = s.mobs.find((o) => o.mobKind === kind)!;
  const i = s.mobs.indexOf(m);
  s.mobs = [m];
  s.mobRoom = [s.mobRoom[i]];
  s.puzzles = [];
  m.x = s.player.x + dx;
  m.z = s.player.z;
  return m;
};

describe('ワールド5 闇・魔王の城(2026-12-15)', () => {
  it('ステージ 41〜50 は ワールド5 の 敵 だけ', () => {
    for (let lv = 41; lv <= 50; lv++) {
      for (const k of FLOOR_MOBS[lv]) expect(W5).toContain(k);
      for (const m of stage(lv).mobs) expect([...W5, 'kagami', 'kagamic', 'maou', 'maou2']).toContain(m.mobKind);
    }
  });
  it('45 は 鏡の魔女・50 は 魔王', () => {
    expect(BOSS_AT[45]).toBe('kagami');
    expect(BOSS_AT[50]).toBe('maou');
  });
  it('暗い: はじめの 部屋だけ 明るい・ロウソクに さわると その 部屋が 明るく なる', () => {
    const s = stage(42);
    s.mobs = [];
    s.mobRoom = [];
    s.puzzles = [];
    const c = s.candles!.find((o) => !o.lit)!;
    expect(litAt(s, c.lx, c.lz)).toBe(false);
    s.player.x = c.x;
    s.player.z = c.z + DARK.touch * 0.5;
    go(s, 0.1);
    expect(c.lit).toBe(true);
    expect(litAt(s, c.lx, c.lz)).toBe(true);
    // 同じ 部屋の ロウソクは ぜんぶ つく
    for (const o of s.candles!) if (o.lx === c.lx && o.lz === c.lz) expect(o.lit).toBe(true);
  });
  it('ワールド4 には 暗さも ロウソクも ない', () => {
    expect(stage(38).candles ?? []).toHaveLength(0);
  });
  it('ミラーゴースト: 光って いる 間は はね返す', () => {
    const s = stage(46);
    const m = solo(s, 'mirror', 1.6);
    s.player.hp = s.player.maxHp = 1e6;
    let on = 0;
    for (let i = 0; i < 300; i++) {
      s.t = i * 0.05;
      if (mirrorOn(s, m)) on++;
    }
    expect(on).toBeGreaterThan(0);
    expect(on).toBeLessThan(300);
  });
  it('魔王: 体力が なくなると 倒れずに 変身する', () => {
    const s = stage(50);
    const m = s.mobs.find((o) => o.mobKind === 'maou')!;
    const hp = m.maxHp;
    maouChange(s, m);
    expect(m.mobKind).toBe('maou2');
    expect(m.maxHp).toBeGreaterThan(hp);
    expect(m.act).not.toBe('dead');
  });
  it('魔王: 倒れかけると 止まって セリフ(当たらない)→ そのあと 変身', () => {
    const s = stage(50);
    const m = solo(s, 'maou', 2);
    m.awake = true;
    s.player.hp = s.player.maxHp = 1e9;
    maouTalk(s, m);
    expect(s.events.some((e) => e.kind === 'maouTalk')).toBe(true);
    expect(m.mobKind).toBe('maou');
    expect(m.hp).toBe(1);
    // セリフの 間は 攻撃が 当たらない
    s.player.face = 0;
    go(s, 1, { mx: 0, mz: 0, attack: true });
    expect(m.hp).toBe(1);
    expect(m.soul).toBeUndefined();
    // 画面が 止めない 時も、少し たつと 変身する
    go(s, MAOU_TALK.auto + 0.5);
    expect(m.mobKind).toBe('maou2');
    expect(m.talk).toBeUndefined();
  });
  it('魔王: やけど・どくで 倒れても 変身する', () => {
    const s = stage(50);
    const m = solo(s, 'maou', 3);
    m.awake = true;
    s.player.hp = s.player.maxHp = 1e9;
    m.hp = 1;
    m.dotUntil = s.t + 5;
    m.dotTick = 0;
    m.dotDmg = 50;
    go(s, 0.2);
    expect(m.act).not.toBe('dead');
    expect(m.talk).toBeDefined();
    go(s, MAOU_TALK.auto + 0.5);
    expect(m.mobKind).toBe('maou2');
  });
  it('鏡の魔女: 分身を 出す', () => {
    const s = stage(45);
    const m = solo(s, 'kagami', 4);
    m.awake = true;
    s.player.hp = s.player.maxHp = 1e9;
    go(s, 20);
    expect(s.mobs.some((o) => o.mobKind === 'kagamic')).toBe(true);
  });
  // 2026-12-15 企画者「ダークソウルの ような 動きの ボス」→ A〜O を ぜんぶ
  const moves = (lv: number, kind: MobKind, sec: number, prep?: (s: AdvState, m: Actor) => void) => {
    const s = stage(lv);
    const m = solo(s, kind, 4);
    m.awake = true;
    prep?.(s, m);
    s.player.hp = s.player.maxHp = 1e9;
    const seen = new Set<string>();
    for (let t = 0; t < sec; t += 1 / 30) {
      stepAdventure(s, idle, 1 / 30);
      s.player.hp = s.player.maxHp;
      if (m.soul) seen.add(m.soul.mv);
    }
    return { s, m, seen };
  };
  it('鏡の魔女: 鏡わたり・3連・鏡の輪・分身の一斉攻撃・下がる を 使う', () => {
    const { seen } = moves(45, 'kagami', 90);
    for (const k of ['mirrorWalk', 'slash3', 'mirrorRing', 'cloneRush']) expect(seen).toContain(k);
  });
  it('魔王: 大剣3連・跳びかかり・突き を 使う', () => {
    const { seen } = moves(50, 'maou', 90);
    for (const k of ['combo', 'leap', 'thrust']) expect(seen).toContain(k);
  });
  // 2026-12-17 企画者「変身後が 変身前と 似てる」→ A〜G 全部・似た 技(かみつき連続・踏みつけ・突進)は 使わない
  it('恐竜: 地割れ・隕石・火の玉・もぐり・炎の輪・岩なげ を 使い、似た 技は 使わない', () => {
    const { s, m } = moves(50, 'maou', 0.1, (s, m) => maouChange(s, m));
    const px = s.player.x;
    const pz = s.player.z;
    const seen = new Set<string>();
    for (let t = 0; t < 200; t += 1 / 30) {
      stepAdventure(s, idle, 1 / 30);
      s.player.hp = s.player.maxHp;
      s.player.x = px;
      s.player.z = pz;
      s.fall = undefined;
      if (m.soul) seen.add(m.soul.mv);
    }
    for (const k of ['crack', 'meteor', 'fireball', 'burrow', 'fireRing', 'rocks', 'tail', 'breath']) expect(seen).toContain(k);
    for (const k of ['bite', 'charge', 'stomp']) expect(seen).not.toContain(k);
  });
  it('恐竜: 火の玉の あとは 床が しばらく 燃える', () => {
    const { s, m } = moves(50, 'maou', 0.1, (s, m) => maouChange(s, m));
    m.soul = { mv: 'fireball', t: 0, f: 0, dir: 0, x: 0, z: 0 };
    m.soulNext = 1e9;
    go(s, 2.5);
    expect(s.fires?.length ?? 0).toBeGreaterThan(0);
    go(s, DINO.fireLife + 1);
    expect(s.fires?.length ?? 0).toBe(0);
  });
  it('恐竜: 体力 1/4 より 少ないと 部屋の 外がわが マグマに なって せまる', () => {
    const { s, m } = moves(50, 'maou', 0.1, (s, m) => maouChange(s, m));
    m.hp = m.maxHp * (DINO.lastHp - 0.05);
    go(s, 0.1);
    const E = s.lavaEdge!;
    expect(E).toBeDefined();
    const in0 = E.in;
    go(s, 3);
    expect(s.lavaEdge!.in).toBeGreaterThan(in0);
    expect(onLava(s, E.x0 + 0.1, (E.z0 + E.z1) / 2)).toBe(true);
    expect(onLava(s, (E.x0 + E.x1) / 2, (E.z0 + E.z1) / 2)).toBe(false);
    // 倒れたら 消える
    m.hp = 0;
    m.act = 'dead';
    go(s, 0.1);
    expect(s.lavaEdge).toBeUndefined();
  });
  it('魔王: 体力が 半分より 少ないと 怒る(速く なる)', () => {
    expect(SOUL.rageSpeed).toBeGreaterThan(1);
    expect(SOUL.rageGap).toBeLessThan(SOUL.gap);
  });
  it('鏡わたりで 消えている 間は 攻撃が 当たらない', () => {
    const { s, m } = moves(45, 'kagami', 0.1);
    m.vanish = true;
    const hp = m.hp;
    s.player.x = m.x - 1;
    s.player.z = m.z;
    s.player.face = 0;
    go(s, 1.5, { mx: 0, mz: 0, attack: true });
    expect(m.hp).toBe(hp);
  });
  it('部屋の 中の 穴は マグマ: 落ちずに 焼ける(2026-12-15)', () => {
    const s = stage(43);
    s.mobs = [];
    s.mobRoom = [];
    s.puzzles = [];
    expect(s.lava!.length).toBeGreaterThan(0);
    const c = s.lava![0];
    s.player.x = (c % s.floor.w + 0.5) * 2;
    s.player.z = (Math.floor(c / s.floor.w) + 0.5) * 2;
    const hp = (s.player.hp = s.player.maxHp = 1000);
    go(s, LAVA.tick * 2 + 0.05);
    expect(s.fall ?? null).toBeNull();
    expect(s.player.hp).toBeLessThan(hp);
    expect(stage(38).lava ?? []).toHaveLength(0);
  });
});

describe('雷の大ワシ(2026-12-16 企画者「全部」)', () => {
  const run = (sec: number, prep?: (s: AdvState, m: Actor) => void) => {
    const s = stage(40);
    const m = solo(s, 'raiwashi', 5);
    m.awake = true;
    prep?.(s, m);
    s.player.hp = s.player.maxHp = 1e9;
    const seen = new Set<string>();
    for (let t = 0; t < sec; t += 1 / 30) {
      stepAdventure(s, idle, 1 / 30);
      s.player.hp = s.player.maxHp;
      if (m.soul) seen.add(m.soul.mv);
    }
    return { s, m, seen };
  };
  it('急降下・突風・雷の輪・稲妻の道・雷をためる と 今までの 技を 使う', () => {
    const { seen } = run(240);
    for (const k of ['dive', 'gust', 'ring', 'streak', 'storm', 'charge', 'pillar', 'balls', 'bolts']) expect(seen).toContain(k);
  });
  it('雷を ためて いる 間に 強く 当てると ふらふら', () => {
    const s = stage(40);
    const m = solo(s, 'raiwashi', 5);
    m.awake = true;
    s.player.hp = s.player.maxHp = 1e9;
    m.soul = { mv: 'storm', t: 0, f: 0, dir: 0, x: 0, z: 0 };
    stepAdventure(s, idle, 1 / 30);
    m.hp -= m.maxHp * (EAGLE.stormBreak + 0.01);
    stepAdventure(s, idle, 1 / 30);
    expect(m.soul).toBeUndefined();
    expect(m.stunUntil ?? 0).toBeGreaterThan(s.t);
  });
  it('怒ると 技を 2つ つづける', () => {
    const { s, m } = run(0.1, (_s, m) => (m.hp = m.maxHp * 0.3));
    m.soul = { mv: 'balls', t: 5, f: 0xff, dir: 0, x: 0, z: 0 };
    stepAdventure(s, idle, 1 / 30);
    expect((m.soulNext ?? 0) - s.t).toBeLessThan(0.3);
  });
});

describe('ワールド5 の 罠と 鉄格子(2026-12-18)', () => {
  const calm = (lv: number) => {
    const s = stage(lv);
    s.mobs = [];
    s.mobRoom = [];
    return s;
  };
  it('41〜50 は 罠が ある・ワールド4 には ない', () => {
    for (let lv = 41; lv <= 50; lv++) {
      const s = stage(lv);
      expect(s.w5Traps!.length).toBeGreaterThanOrEqual(3);
      expect(s.w5Traps!.some((t) => t.kind === 'cage')).toBe(true);
    }
    expect(stage(40).w5Traps).toBeUndefined();
    expect(stage(40).gate).toBeUndefined();
  });
  it('同じ ステージは いつも 同じ 場所', () => {
    expect(JSON.stringify(newAdventure(1, ST, 42).w5Traps)).toBe(JSON.stringify(newAdventure(99, ST, 42).w5Traps));
  });
  it('トゲ: 出て いる 時に 上に いると ケガ(1回 だけ)', () => {
    const s = calm(42);
    const t = s.w5Traps!.find((o) => o.kind === 'spike')!;
    s.player.x = t.x;
    s.player.z = t.z;
    const hp = s.player.hp;
    go(s, 3.6);
    expect(s.player.hp).toBeLessThan(hp);
    expect(hp - s.player.hp).toBeLessThanOrEqual(Math.round(s.player.maxHp * TRAP.spike.dmg) + 1);
  });
  it('刃: ふれる 道に いると 当たって はじかれる', () => {
    const s = calm(41);
    const t = s.w5Traps!.find((o) => o.kind === 'blade')!;
    s.player.x = t.x;
    s.player.z = t.z;
    const hp = s.player.hp;
    go(s, 3.2);
    expect(s.player.hp).toBeLessThan(hp);
  });
  it('檻: ふむと 落ちて きて とじこめる', () => {
    const s = calm(41);
    const t = s.w5Traps!.find((o) => o.kind === 'cage')!;
    s.player.x = t.x;
    s.player.z = t.z;
    const hp = s.player.hp;
    go(s, TRAP.cage.warn + 0.2);
    expect(s.player.hp).toBeLessThan(hp);
    expect(s.player.rootUntil ?? 0).toBeGreaterThan(s.t);
    // 動けない
    go(s, 1, { mx: 1, mz: 0, attack: false });
    expect(Math.hypot(s.player.x - t.x, s.player.z - t.z)).toBeLessThan(0.3);
  });
  it('鉄格子: しまって いて、レバーに さわると 開く。わき道に 宝箱', () => {
    const s = calm(42);
    const g = s.gate!;
    expect(g).toBeTruthy();
    for (const c of g.cells) expect(s.floor.tiles[c]).not.toBe(1);
    const r = s.floor.sides[g.side].room;
    expect(s.chest!.cx >= r.x && s.chest!.cx < r.x + r.w && s.chest!.cy >= r.y && s.chest!.cy < r.y + r.h).toBe(true);
    s.player.x = g.lx;
    s.player.z = g.lz;
    go(s, 0.1);
    expect(s.gateOpen).toBe(true);
    for (const c of g.cells) expect(s.floor.tiles[c]).toBe(1);
  });
});
