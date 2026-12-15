import { describe, expect, it } from 'vitest';
import { BOSS_AT, DARK, FLOOR_MOBS, litAt, maouChange, mirrorOn, newAdventure, stepAdventure, type AdvState, type Actor, type MobKind } from './sim';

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
  it('鏡の魔女: 分身を 出す', () => {
    const s = stage(45);
    const m = solo(s, 'kagami', 4);
    m.awake = true;
    s.player.hp = s.player.maxHp = 1e9;
    go(s, 20);
    expect(s.mobs.some((o) => o.mobKind === 'kagamic')).toBe(true);
  });
});
