import { describe, expect, it } from 'vitest';
import { newAnimeBattle, stepAnime, type AnimeEntrant } from './anime';
import { applySnap, guestApply, newGuestMem, snapOf, swapSides } from './netSync';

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
  it('同じ 弾・場は 前の 入れものの まま(見た目を 作りなおさない)', () => {
    const host = newAnimeBattle(ent('bunk', 'A'), ent('mofu', 'B'), 1, 'manual');
    const guest = newAnimeBattle(ent('mofu', 'B'), ent('bunk', 'A'), 2, 'manual');
    host.fields.push({ owner: 0, tech: 'x' as never, x: 1, z: 2, r: 1, until: 5 } as never);
    applySnap(guest, snapOf(host), true);
    const fl = guest.fields[0];
    host.fields[0].r = 2;
    applySnap(guest, snapOf(host), true);
    expect(guest.fields[0]).toBe(fl);
    expect(fl.r).toBe(2);
    expect(fl.owner).toBe(1);
    host.fields.length = 0;
    applySnap(guest, snapOf(host), true);
    expect(guest.fields.length).toBe(0);
  });
  it('入った 側: 自分の 場所・ガード・先に 始めた 技は 巻きもどさない', () => {
    const host = newAnimeBattle(ent('bunk', 'A'), ent('mofu', 'B'), 1, 'manual');
    const guest = newAnimeBattle(ent('mofu', 'B'), ent('bunk', 'A'), 2, 'manual');
    applySnap(guest, snapOf(host), true);
    const me = guest.f[0];
    me.x += 1;
    me.guardHold = true;
    me.act = { k: 'dodge', t: 0.3, dx: 1, dz: 0, jump: false };
    host.f[1].act = { k: 'dodge', t: 0.1, dx: 1, dz: 0, jump: false };
    host.f[1].hp = 9;
    const x = me.x;
    guestApply(guest, snapOf(host), newGuestMem(), 0);
    expect(me.x).toBe(x);
    expect(me.guardHold).toBe(true);
    expect((me.act as { t: number }).t).toBe(0.3);
    expect(me.hp).toBe(9);
    // やられ中は ホストの まま
    host.f[1].act = { k: 'hurt', t: 0, until: 1 };
    guestApply(guest, snapOf(host), newGuestMem(), 0);
    expect(me.act.k).toBe('hurt');
    expect(me.x).toBeCloseTo(host.f[1].x, 2);
  });
});
