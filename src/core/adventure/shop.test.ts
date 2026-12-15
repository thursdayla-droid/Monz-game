import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../rng';
import { buyItem, gachaPull, gachaPullMany, shopStock } from './shop';
import { newPlace, nearSpot, stepAdventure } from './sim';
import { WEAPON_LIST, GACHA_WEAPONS, HEAD_LIST, BODY_LIST, CHARM_LIST } from '../rpg/roles';
import { GEAR_DESC } from '../rpg/gearInfo';

describe('冒険の 街(2026-11-30 企画者)', () => {
  it('装備屋: 売る 物は いつも D ランク', () => {
    const rng = mulberry32(1);
    for (const it of shopStock(50, WEAPON_LIST.剣士)) {
      const got = buyItem(rng, 50, it);
      if (got.kind === 'gear') expect(got.rank).toBe('D');
    }
  });
  it('ガチャ: A・S も 出る・武器ガチャは ときどき ガチャ だけの 武器', () => {
    const rng = mulberry32(2);
    const ranks = new Set<string>();
    let special = 0;
    for (let i = 0; i < 2000; i++) {
      const g = gachaPull(rng, 'weapon', WEAPON_LIST.弓矢, GACHA_WEAPONS.弓矢);
      if (g.kind === 'gear') {
        ranks.add(g.rank);
        if (GACHA_WEAPONS.弓矢.includes(g.name!)) special++;
      }
    }
    expect(ranks.has('S')).toBe(true);
    expect(special).toBeGreaterThan(30);
    const g = gachaPull(rng, 'gear', [], []);
    expect(g.kind === 'gear' && g.slot !== 'weapon').toBe(true);
  });
  it('10連は B 以上が 必ず 1つ(2026-12-02)', () => {
    const rng = mulberry32(3);
    for (let t = 0; t < 3000; t++) {
      const r = gachaPullMany(rng, t % 2 ? 'gear' : 'weapon', WEAPON_LIST.剣士, GACHA_WEAPONS.剣士, 10);
      expect(r.length).toBe(10);
      expect(r.some((x) => x.kind === 'gear' && ['B', 'A', 'S'].includes(x.rank))).toBe(true);
    }
  });
  it('ガチャ: 紅蓮 3%・黒影 3%(2026-12-02)', () => {
    const rng = mulberry32(11);
    const N = 40000;
    let fire = 0;
    let dark = 0;
    let wf = 0;
    for (let i = 0; i < N; i++) {
      const g = gachaPull(rng, 'gear', [], []);
      if (g.kind === 'gear' && g.name?.startsWith('紅蓮')) fire++;
      if (g.kind === 'gear' && g.name?.startsWith('黒影')) dark++;
      const w = gachaPull(rng, 'weapon', WEAPON_LIST.剣士, GACHA_WEAPONS.剣士);
      if (w.kind === 'gear' && w.name === '紅蓮剣') wf++;
    }
    for (const v of [fire, dark, wf]) expect(Math.abs(v / N - 0.03)).toBeLessThan(0.005);
  });
  it('ガチャは 下から 3〜7番目 だけ(2026-12-02)', () => {
    const rng = mulberry32(7);
    const got = new Set<string>();
    for (let i = 0; i < 4000; i++) {
      const w = gachaPull(rng, 'weapon', [...new Set(Object.values(WEAPON_LIST).flat())], [...new Set(Object.values(GACHA_WEAPONS).flat())]);
      const g = gachaPull(rng, 'gear', [], []);
      for (const x of [w, g]) if (x.kind === 'gear') got.add(x.name!);
    }
    for (const l of [...Object.values(WEAPON_LIST), HEAD_LIST, BODY_LIST, CHARM_LIST]) {
      expect(got.has(l[0]) || got.has(l[1])).toBe(false);
      expect(got.has(l[2])).toBe(true);
    }
    for (const n of ['紅蓮のかぶと', '黒影の鎧', '黒影の数珠', '紅蓮剣']) expect(got.has(n), n).toBe(true);
  });
  it('全部の 武器に 説明が ある(数字は 書かない)', () => {
    for (const n of [...Object.values(WEAPON_LIST).flat(), ...Object.values(GACHA_WEAPONS).flat()]) {
      expect(GEAR_DESC[n], n).toBeTruthy();
      expect(/[0-9０-９]+(倍|%|秒)/.test(GEAR_DESC[n]), n).toBe(false);
    }
  });
  it('街を 歩ける・建物の 前で ボタンの 場所', () => {
    const s = newPlace('town', { hp: 10, power: 10, tough: 10, speed: 10, tech: 10 });
    expect(s.mobs.length).toBe(0);
    for (let i = 0; i < 120; i++) stepAdventure(s, { mx: 0, mz: -1, attack: false, tech: null, techDir: null }, 1 / 60);
    expect(s.result).toBe('play');
    const sp = s.spots!.find((x) => x.id === 'shop')!;
    s.player.x = sp.x;
    s.player.z = sp.z;
    expect(nearSpot(s)?.id).toBe('shop');
  });
});

describe('10階の ボスを 倒す まで(2026-12-02)', () => {
  it('武器は いちばん下 1種・防具は 目出し帽と セットアップ・道具は 木の実 だけ', () => {
    const st = shopStock(50, WEAPON_LIST.剣士, false);
    expect(st.filter((x) => x.kind === 'weapon').map((x) => (x as { name: string }).name)).toEqual([WEAPON_LIST.剣士[0]]);
    expect(st.filter((x) => x.kind === 'armor').map((x) => (x as { name?: string }).name)).toEqual(['目出し帽', 'セットアップ']);
    expect(st.filter((x) => x.kind === 'use').map((x) => (x as { use: string }).use)).toEqual(['berry', 'leaf', 'job']);
  });
  it('倒したら 下位 2種目の 武器・目出し帽 鎖のずきん・セットアップ 鎖かたびら・ポーション と ちからのアメ が 増える', () => {
    const st = shopStock(1, WEAPON_LIST.剣士, true);
    expect(st.filter((x) => x.kind === 'weapon').map((x) => (x as { name: string }).name)).toEqual(WEAPON_LIST.剣士.slice(0, 2));
    expect(st.filter((x) => x.kind === 'armor').map((x) => (x as { name?: string }).name)).toEqual(['目出し帽', '鎖のずきん', 'セットアップ', '鎖かたびら']);
    expect(st.filter((x) => x.kind === 'use').map((x) => (x as { use: string }).use)).toEqual(['berry', 'potion', 'candy', 'leaf', 'job']);
  });  it('20 の ボスを 倒したら 下位 3種目と クッキー・ドリンク・ガム(救急箱は なし)', () => {
    const st = shopStock(1, WEAPON_LIST.剣士, true, true);
    expect(st.filter((x) => x.kind === 'weapon').map((x) => (x as { name: string }).name)).toEqual(WEAPON_LIST.剣士.slice(0, 3));
    expect(st.filter((x) => x.kind === 'armor').map((x) => (x as { name?: string }).name)).toEqual(['目出し帽', '鎖のずきん', '騎士のかぶと', 'セットアップ', '鎖かたびら', '騎士の鎧']);
    expect(st.filter((x) => x.kind === 'use').map((x) => (x as { use: string }).use)).toEqual(['berry', 'potion', 'candy', 'cookie', 'drink', 'gum', 'leaf', 'job']);
    expect(st.find((x) => x.kind === 'use' && x.use === 'leaf')).toMatchObject({ price: 100, gem: true });
  });
  it('30 の ボスを 倒したら 下位 4種目(黒鉄・D)', () => {
    const st = shopStock(1, WEAPON_LIST.剣士, true, true, true);
    expect(st.filter((x) => x.kind === 'weapon').map((x) => (x as { name: string }).name)).toEqual(WEAPON_LIST.剣士.slice(0, 4));
    expect(st.filter((x) => x.kind === 'armor').map((x) => (x as { name?: string }).name)).toEqual(['目出し帽', '鎖のずきん', '騎士のかぶと', '黒鉄のかぶと', 'セットアップ', '鎖かたびら', '騎士の鎧', '黒鉄の鎧']);
    expect(st.find((x) => x.kind === 'weapon' && x.name === WEAPON_LIST.剣士[3])).toMatchObject({ price: 1200 });
    expect(st.find((x) => x.kind === 'armor' && x.name === '黒鉄の鎧')).toMatchObject({ price: 4000 });
  });
});

describe('リンクベリー (2026-12-15 企画者「ソウルシード ゲットしたら、装備屋で 買える ように」)', () => {
  it('ソウルシードを おぼえる まで 売らない・おぼえたら 100 コインで 売る', () => {
    const has = (soul: boolean) => shopStock(1, WEAPON_LIST.剣士, true, true, true, soul).find((x) => x.kind === 'use' && x.use === 'link');
    expect(has(false)).toBeUndefined();
    expect(has(true)).toMatchObject({ price: 100 });
    expect(has(true)).not.toHaveProperty('gem');
  });
});

describe('職業変更手形 (2026-12-05)', () => {
  it('装備屋に いつも 1000 ジェムで ある・売れない・捨てられない', async () => {
    const { sellPrice } = await import('./shop');
    const { noDrop, setQuick } = await import('./sim');
    const { ROLE_PICKS } = await import('../rpg/roles');
    const it0 = shopStock(1, ['ストリートソード']).find((x) => x.kind === 'use' && x.use === 'job');
    expect(it0).toMatchObject({ price: 1000, gem: true });
    const t = { kind: 'herb' as const, use: 'job' as const, rank: 'D' as const };
    expect(sellPrice(t as never)).toBe(0);
    expect(noDrop(t as never)).toBe(true);
    const s = { quick: [null, null, null, null] } as never;
    setQuick(s, 0, 'job');
    expect((s as { quick: unknown[] }).quick[0]).toBeNull();
    expect(ROLE_PICKS.length).toBe(10);
    expect(ROLE_PICKS.some((r) => r.sp === 'crownie')).toBe(false);
  });
});
