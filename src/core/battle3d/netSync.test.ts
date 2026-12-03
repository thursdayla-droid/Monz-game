import { describe, expect, it } from 'vitest';
import { newAnimeBattle, stepAnime, type AnimeEntrant } from './anime';
import { applySnap, snapOf, swapSides } from './netSync';
import { onlineStats, ONLINE_LEVEL, STAT_KEYS, zeroStats } from '../stats';

const ent = (species: string, name: string): AnimeEntrant => ({
  name,
  species,
  stats: { hp: 40, power: 30, tough: 30, speed: 20, tech: 20 },
  instinct: { aggression: 0.5, caution: 0.5, focus: 0.5 } as never,
  proficiency: { attack: 2, defense: 2, evasion: 2, counter: 2, spacing: 2 },
});

describe('オンライン対戦の 送りかた', () => {
  it('0 と 1 を 入れかえる(winner の 引き分けは そのまま)', () => {
    expect(swapSides({ side: 0, owner: 1, target: 0, winner: 'draw', x: 1, a: [{ side: 1 }] })).toEqual({ side: 1, owner: 0, target: 1, winner: 'draw', x: 1, a: [{ side: 0 }] });
  });
  it('ホストの ようすを 相手の 画面へ(相手が 0番)', () => {
    const host = newAnimeBattle(ent('bunk', 'A'), ent('mofu', 'B'), 1, 'manual');
    for (let i = 0; i < 120; i++) stepAnime(host, 1 / 30);
    host.f[1].hp = 7;
    const guest = newAnimeBattle(ent('mofu', 'B'), ent('bunk', 'A'), 2, 'manual');
    applySnap(guest, snapOf(host), true);
    expect(guest.f[0].hp).toBe(7);
    expect(guest.f[0].side).toBe(0);
    expect(guest.f[0].name).toBe('B');
    expect(guest.f[0].x).toBeCloseTo(host.f[1].x, 2);
    expect(guest.f[1].x).toBeCloseTo(host.f[0].x, 2);
    expect(guest.t).toBeCloseTo(host.t, 2);
    // 相手の 画面でも 試合を 進められる
    for (let i = 0; i < 30; i++) stepAnime(guest, 1 / 30);
  });
  it('出来事も 入れかえて 届く', () => {
    const host = newAnimeBattle(ent('bunk', 'A'), ent('mofu', 'B'), 1, 'manual');
    const guest = newAnimeBattle(ent('mofu', 'B'), ent('bunk', 'A'), 2, 'manual');
    const ev = applySnap(guest, snapOf(host, [{ kind: 'ko', side: 1 }]), true);
    expect(ev).toEqual([{ kind: 'ko', side: 0 }]);
  });
  it(`オンラインは Lv.${ONLINE_LEVEL} に そろえる(振り分けの 割合は そのまま)`, () => {
    const a = onlineStats({ species: 'bunk', uid: 'x', auto: zeroStats(), alloc: { hp: 0, power: 4, tough: 0, speed: 0, tech: 0 }, love: 0 });
    const b = onlineStats({ species: 'bunk', uid: 'x', auto: zeroStats(), alloc: zeroStats(), love: 0 });
    const sum = (s: typeof a) => STAT_KEYS.reduce((n, k) => n + s[k], 0);
    expect(sum(a)).toBe(sum(b));
    expect(a.power).toBeGreaterThan(b.power);
  });
});
