import { describe, expect, it } from 'vitest';
import { newAdventure, stepAdventure, turtleAnswer, TURTLE, type AdvState } from './sim';

const ST = { hp: 50, power: 50, tough: 50, speed: 50, tech: 50 };
const idle = { mx: 0, mz: 0, attack: false };
const go = (s: AdvState, sec: number) => {
  for (let t = 0; t < sec; t += 1 / 30) stepAdventure(s, idle, 1 / 30);
};
const make = () => newAdventure(5, ST, 21, [], null, 'bunk', 1, { turtle: true });
const turtle = (s: AdvState) => s.mobs.find((m) => m.id === s.turtle!.id)!;
/** 亀の そばへ 行く(話す) */
const meet = (s: AdvState) => {
  const t = turtle(s);
  s.player.x = t.x - 2;
  s.player.z = t.z;
  go(s, 0.1);
};

describe('ワールド3 の 亀(2026-12-13)', () => {
  it('ステージ21 の 次の 部屋に 亀 1匹だけ・ほかの ステージ・ない 時は 出ない', () => {
    const s = make();
    expect(s.turtle?.state).toBe('wait');
    const t = turtle(s);
    expect(t.mobKind).toBe('kame');
    expect(s.mobs.filter((_, i) => s.mobRoom[i] === 1)).toEqual([t]);
    expect(newAdventure(5, ST, 21).turtle).toBeUndefined();
    expect(newAdventure(5, ST, 21).mobs.some((m) => m.mobKind === 'kame')).toBe(false);
  });

  it('話す 前は 攻撃 しない・こわれない', () => {
    const s = make();
    const t = turtle(s);
    const hp = t.hp;
    s.player.x = t.x - 8;
    s.player.z = t.z;
    for (let i = 0; i < 60; i++) stepAdventure(s, { ...idle, attack: true }, 1 / 30);
    expect(turtle(s).hp).toBe(hp);
    expect(s.turtle!.state).toBe('wait');
  });

  it('近づくと 話す → 連れて いく: ついて くる・生きて 次へ 行くと コイン', () => {
    const s = make();
    meet(s);
    expect(s.turtle!.state).toBe('talk');
    turtleAnswer(s, true);
    expect(s.turtle!.state).toBe('follow');
    expect(s.mobs.some((m) => m.mobKind === 'kame')).toBe(false);
    const e = s.minions!.find((m) => m.kind === 'escort')!;
    expect(e.hp).toBeGreaterThan(0);
    // 敵を 消して 歩く → ついて くる
    s.mobs = [];
    s.mobRoom = [];
    for (let i = 0; i < 90; i++) stepAdventure(s, { mx: 1, mz: 0, attack: false }, 1 / 30);
    expect(Math.hypot(e.x - s.player.x, e.z - s.player.z)).toBeLessThan(4);
    // ワープへ
    const before = s.earnCoins ?? 0;
    s.exitOpen = true;
    s.player.x = s.floor.exit.x;
    s.player.z = s.floor.exit.z;
    go(s, 0.1);
    expect(s.result).toBe('clear');
    expect(s.turtle!.state).toBe('saved');
    expect((s.earnCoins ?? 0) - before).toBe(TURTLE.coins);
  });

  it('亀が やられたら コインは なし', () => {
    const s = make();
    meet(s);
    turtleAnswer(s, true);
    s.minions!.find((m) => m.kind === 'escort')!.hp = 0;
    go(s, 0.1);
    expect(s.turtle!.state).toBe('dead');
    s.exitOpen = true;
    s.player.x = s.floor.exit.x;
    s.player.z = s.floor.exit.z;
    go(s, 0.1);
    expect(s.result).toBe('clear');
    expect(s.turtle!.state).toBe('dead');
  });

  it('連れて いかない: 中ボス ぐらいで 攻撃して くる', () => {
    const s = make();
    meet(s);
    turtleAnswer(s, false);
    const t = turtle(s);
    expect(s.turtle!.state).toBe('fight');
    expect(t.calm).toBe(false);
    const other = s.mobs.find((m) => m !== t && m.mobKind !== 'kame' && !m.rare && m.mobKind !== 'umibozu');
    if (other) expect(t.maxHp).toBeGreaterThan(other.maxHp * 2);
    const hp0 = s.player.hp;
    go(s, 4);
    expect(s.player.hp).toBeLessThan(hp0);
  });
});
