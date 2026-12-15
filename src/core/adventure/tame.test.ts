import { describe, expect, it } from 'vitest';
import { migrateLife, newLife } from '../lifeSave';
import { MOB_KINDS, RARE, TAME, netHealArea, petLvK, ranchFull, newAdventure, stepAdventure, tameChance, throwLink, type AdvState, type Actor } from './sim';

const ST = { hp: 10, power: 10, tough: 10, speed: 10, tech: 10 };
const SOUL = { id: 'ソウルシード', kind: 'buff', power: 0, cooldown: 2, element: '無', effect: 'なし', strength: '中' };
const step = (s: AdvState, n: number, tech: number | null = null) => {
  for (let i = 0; i < n; i++) stepAdventure(s, { mx: 0, mz: 0, attack: false, tech: i === 0 ? tech : null, techDir: null }, 1 / 30);
};
/** 自分の すぐ 前に スライムを 1体 だけ 置く(ほかの 敵は いない ことに) */
function oneSlime(seed = 3): { s: AdvState; m: Actor } {
  const s = newAdventure(seed, ST, 1, [SOUL]);
  const m = s.mobs.find((x) => x.mobKind === 'slime') ?? s.mobs[0];
  m.mobKind = 'slime';
  for (const o of s.mobs) if (o !== m) (o.act = 'dead'), (o.hp = 0);
  m.x = s.player.x + 3;
  m.z = s.player.z;
  m.awake = true;
  s.player.face = 0;
  s.bag = [{ kind: 'herb', use: 'link', n: 5 }];
  return { s, m };
}

describe('リンクベリー と 手下(2026-12-04)', () => {
  it('強い 雑魚ほど なりにくい・体力が 少ないほど なりやすい・ボスと レアは', () => {
    const at = (kind: string, hp: number, rare = false) => tameChance({ mobKind: kind as Actor['mobKind'], hp, maxHp: 10, rare });
    expect(at('slime', 10)).toBeGreaterThan(at('golem', 10));
    expect(at('slime', 1)).toBeGreaterThan(at('slime', 10));
    expect(at('slime', 10, true)).toBeLessThan(at('slime', 10));
    expect(at('kingslime', 1)).toBe(0);
    expect(at('titan', 1)).toBe(0);
    // ボス 以外は 全部 手下に できる
    // (2026-12-13 ワールド3 の 亀は できごとの 相手 なので 手下に できない)
    // (2026-12-15 鏡の魔女の 分身も できない)
    for (const [k, K] of Object.entries(MOB_KINDS)) if (K.style !== 'boss' && k !== 'kame' && k !== 'kagamic') expect(TAME.base[k], k).toBeGreaterThan(0);
    expect(at('kame', 1)).toBe(0);
  });

  it('投げると 雑魚が 食べに 来る → 手下に なる(その 敵は いなく なる・ごほうびは なし)', () => {
    let got = 0;
    for (let seed = 1; seed < 40 && !got; seed++) {
      const { s, m } = oneSlime(seed);
      m.hp = 1;
      expect(throwLink(s, 0, 2)).toBe(true);
      expect(s.bag[0]).toMatchObject({ n: 4 });
      step(s, 90);
      const ev = s.events;
      void ev;
      if (s.petKind === 'slime') {
        got++;
        expect(m.act).toBe('dead');
        expect(m.tamed).toBe(true);
        expect(s.earnExp ?? 0).toBe(0);
      }
    }
    expect(got).toBe(1);
  });

  it('みんなで 遊ぶ 時は 投げられない', () => {
    const { s } = oneSlime();
    s.party = 2;
    expect(throwLink(s, 0, 2)).toBe(false);
    expect(s.bag[0]).toMatchObject({ n: 5 });
  });

  it('ソウルシード: 出す → もう一度で もどす(体力は のこる)・倒れたら 次の ステージまで 出せない', () => {
    const { s, m } = oneSlime();
    m.act = 'dead';
    s.petKind = 'golem';
    step(s, 20, 0);
    const pet = s.minions?.find((x) => x.kind === 'pet');
    expect(pet?.mob).toBe('golem');
    pet!.hp = 3;
    step(s, 60);
    step(s, 20, 0);
    expect(s.minions?.some((x) => x.kind === 'pet')).toBe(false);
    expect(s.petHp).toBe(3);
    step(s, 60);
    step(s, 20, 0);
    const again = s.minions?.find((x) => x.kind === 'pet');
    expect(again?.hp).toBe(3);
    again!.hp = 0;
    step(s, 2);
    expect(s.petDead).toBe(true);
    step(s, 60);
    step(s, 20, 0);
    expect(s.minions?.some((x) => x.kind === 'pet')).toBe(false);
  });

  it('レアモンスターは ワールド3 で ときどき 出る・ワールド1・2 には 出ない', () => {
    for (let seed = 1; seed <= 100; seed++) for (const lv of [3, 15]) expect(newAdventure(seed, ST, lv).mobs.some((m) => m.rare), `${seed} ${lv}`).toBe(false);
    let rare = 0;
    let all = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const s = newAdventure(seed, ST, 21);
      for (const m of s.mobs) {
        all++;
        if (m.rare) {
          rare++;
          expect(['goldfugu', 'shinju']).toContain(m.mobKind);
        }
      }
    }
    expect(rare).toBeGreaterThan(0);
    expect(rare / all).toBeLessThan(RARE.p * 3);
  });
});

import { setAlly, netHeal } from './sim';
describe('オンライン: いやしの 玉を 仲間が とる(2026-12-04)', () => {
  it('漂う 玉に 仲間が ふれると 仲間へ 回復を 送る・受けた 方は 回復', () => {
    const s = newAdventure(4, ST, 1);
    s.party = 2;
    setAlly(s, 101, s.player.x + 3, s.player.z, 50, 100, 1, false);
    s.healOrbs = [{ id: 1, x: s.player.x + 3, z: s.player.z, vx: 0, vz: 0, amt: 12, t: 0.5, mode: 'float', tx: s.player.x + 3, tz: s.player.z }];
    stepAdventure(s, { mx: 0, mz: 0, attack: false }, 1 / 30);
    expect(s.events.find((e) => e.kind === 'healAlly')).toMatchObject({ ally: 101, amt: 12 });
    s.player.hp = 10;
    expect(netHeal(s, 12)).toBe(true);
    expect(s.player.hp).toBe(22);
  });
  it('仲間へ 向かう 玉', () => {
    const s = newAdventure(4, ST, 1);
    setAlly(s, 102, s.player.x + 2, s.player.z, 50, 100, 1, false);
    s.healOrbs = [{ id: 1, x: s.player.x, z: s.player.z, vx: 0, vz: 0, amt: 7, t: 0, toAlly: 102 }];
    let got = false;
    for (let i = 0; i < 60 && !got; i++) {
      stepAdventure(s, { mx: 0, mz: 0, attack: false }, 1 / 30);
      got = s.events.some((e) => e.kind === 'healAlly');
    }
    expect(got).toBe(true);
  });
});

describe('ワールド3 の レア(2026-12-04)', () => {
  it('黄金のフグは 逃げる', () => {
    const { s, m } = oneSlime();
    m.mobKind = 'goldfugu';
    m.speed = MOB_KINDS.goldfugu.speed;
    m.x = s.player.x + 2;
    const d0 = Math.hypot(m.x - s.player.x, m.z - s.player.z);
    step(s, 30);
    expect(Math.hypot(m.x - s.player.x, m.z - s.player.z)).toBeGreaterThan(d0);
    expect(s.player.hp).toBe(s.player.maxHp);
  });
  it('真珠姫の 手下は ときどき 回復して くれる', () => {
    const { s, m } = oneSlime();
    m.act = 'dead';
    s.petKind = 'shinju';
    step(s, 20, 0);
    expect(s.minions?.some((x) => x.kind === 'pet' && x.mob === 'shinju')).toBe(true);
    s.player.hp = 10;
    step(s, 30 * 7);
    expect(s.player.hp).toBeGreaterThan(10);
  });
});

import { BOSS_RAGE, isTopBoss, netKill } from './sim';
describe('ワールド3 の ボス(2026-12-04)', () => {
  it('25 は 鬼ガニ・30 は 竜宮王と 手下の 2体(手下の 方が 体力が 少ない)', () => {
    expect(newAdventure(5, ST, 25).mobs.filter((m) => m.mobKind === 'onigani')).toHaveLength(1);
    const s = newAdventure(5, ST, 30);
    const ryuo = s.mobs.find((m) => m.mobKind === 'ryuo')!;
    const koryu = s.mobs.find((m) => m.mobKind === 'koryu')!;
    expect(ryuo && koryu).toBeTruthy();
    expect(koryu.maxHp).toBeLessThan(ryuo.maxHp);
    expect(isTopBoss(ryuo) && isTopBoss(koryu)).toBe(true);
  });
  it('手下が 倒れると 竜宮王が 怒る(攻撃 アップ)・竜宮王を 倒すと 終わり', () => {
    const s = newAdventure(5, ST, 30);
    const ryuo = s.mobs.find((m) => m.mobKind === 'ryuo')!;
    const koryu = s.mobs.find((m) => m.mobKind === 'koryu')!;
    const atk = ryuo.atk;
    netKill(s, koryu);
    expect(ryuo.act).not.toBe('dead');
    expect(ryuo.rage).toBe(true);
    expect(ryuo.atk).toBeCloseTo(atk * BOSS_RAGE.atk);
    expect(s.events.some((e) => e.kind === 'open')).toBe(false);
    netKill(s, ryuo);
    expect(s.events.some((e) => e.kind === 'open')).toBe(true);
  });
  it('竜宮王を 先に 倒しても 手下は 残る', () => {
    const s = newAdventure(5, ST, 30);
    const ryuo = s.mobs.find((m) => m.mobKind === 'ryuo')!;
    const koryu = s.mobs.find((m) => m.mobKind === 'koryu')!;
    netKill(s, ryuo);
    expect(koryu.act).not.toBe('dead');
    expect(koryu.rage).toBeFalsy();
    // 2体とも 倒すまで ワープは 開かない
    expect(s.events.some((e) => e.kind === 'open')).toBe(false);
    netKill(s, koryu);
    expect(s.events.some((e) => e.kind === 'open')).toBe(true);
  });
  it('竜宮王の 水の ビーム: 線の 上に いると 当たる・ため の 間に よければ 当たらない', () => {
    const run = (dodge: boolean) => {
      const s = newAdventure(5, ST, 30);
      const ryuo = s.mobs.find((m) => m.mobKind === 'ryuo')!;
      for (const o of s.mobs) if (o !== ryuo) (o.act = 'dead'), (o.hp = 0);
      s.player.maxHp = s.player.hp = 100000;
      // 竜宮王の 右か 左の 広い ほうへ 6 はなれて 立つ
      const p = s.player;
      p.x = ryuo.x + 6;
      p.z = ryuo.z;
      ryuo.awake = true;
      ryuo.bossStep = 2; // beam
      ryuo.coolUntil = 0;
      const hp0 = p.hp;
      let warned = false;
      for (let i = 0; i < 30 * 4; i++) {
        stepAdventure(s, { mx: 0, mz: 0, attack: false, tech: null, techDir: null }, 1 / 30);
        if (s.events.some((e) => e.kind === 'bossWarn' && e.move === 'beam')) warned = true;
        if ((ryuo.beamUntil ?? 0) > 0 && s.t > ryuo.beamUntil!) break;
        p.x = dodge && warned ? ryuo.x + 4 : ryuo.x + 6;
        p.z = dodge && warned ? ryuo.z + 3 : ryuo.z;
      }
      expect(warned).toBe(true);
      return hp0 - p.hp;
    };
    expect(run(false)).toBeGreaterThan(0);
    expect(run(true)).toBe(0);
  });
});

describe('牧場・手下の レベル(2026-12-04)', () => {
  /** 食べたら かならず 手下に なる ように(rng を 0 に) */
  const tameOne = (s: AdvState) => {
    s.rng = () => 0;
    expect(throwLink(s, 0, 2)).toBe(true);
    step(s, 90);
  };
  it('はじめての 手下は 手下に・2体目からは 牧場へ', () => {
    const { s, m } = oneSlime();
    tameOne(s);
    expect(s.petKind).toBe('slime');
    expect(s.petLv).toBe(1);
    expect(s.ranch ?? []).toHaveLength(0);
    // 2体目
    m.act = 'free';
    m.hp = m.maxHp;
    m.tamed = false;
    m.mobKind = 'ratz';
    m.x = s.player.x + 3;
    m.z = s.player.z;
    s.useCdUntil = 0;
    tameOne(s);
    expect(s.petKind).toBe('slime');
    expect(s.ranch).toEqual([{ kind: 'ratz' }]);
  });

  it('手下が いて 牧場に 100体 → 牧場が いっぱい(投げない)', () => {
    const { s } = oneSlime();
    s.petKind = 'golem';
    s.ranch = Array.from({ length: 99 }, () => ({ kind: 'slime' as const }));
    expect(ranchFull(s)).toBe(false);
    s.ranch.push({ kind: 'ratz' });
    expect(ranchFull(s)).toBe(true);
    expect(throwLink(s, 0, 2)).toBe(false);
    expect(s.bag[0]).toMatchObject({ n: 5 });
    expect(s.events.some((e) => e.kind === 'ranchFull')).toBe(true);
    // 手下が いなければ 牧場が いっぱいでも 捕まえられる
    s.petKind = undefined;
    s.useCdUntil = 0;
    expect(ranchFull(s)).toBe(false);
    expect(throwLink(s, 0, 2)).toBe(true);
  });

  it('出して いる 手下は 敵を 倒すと レベルが 上がり 強く なる', () => {
    const { s, m } = oneSlime();
    m.act = 'dead';
    s.petKind = 'slime';
    step(s, 20, 0);
    const pet = s.minions!.find((x) => x.kind === 'pet')!;
    const hp0 = pet.maxHp;
    const mul0 = pet.mul;
    // 敵を 何体か 倒す
    for (let i = 0; i < 40; i++) {
      const o = { ...m, id: 5000 + i, act: 'free' as const, hp: 1, maxHp: 1, mobKind: 'golem' as const, tamed: false };
      s.mobs.push(o);
      netKill(s, o);
    }
    expect(s.petLv ?? 1).toBeGreaterThan(1);
    expect(pet.maxHp).toBeGreaterThan(hp0);
    expect(pet.mul).toBeGreaterThan(mul0);
    expect(petLvK(10).hp).toBeGreaterThan(petLvK(1).hp);
  });

  it('古い 保存(レベル・牧場 なし)も 読める', () => {
    const life = migrateLife({ ...newLife(), adv: { inv: {}, pet: { kind: 'slime' } } } as never);
    expect(life!.adv?.pet).toEqual({ kind: 'slime' });
    expect(life!.adv?.ranch).toBeUndefined();
    const l2 = migrateLife({ ...newLife(), adv: { inv: {}, pet: { kind: 'slime', lv: 5, exp: 3 }, ranch: [{ kind: 'ratz', lv: 2 }, { bad: 1 }, { kind: 'a' }, { kind: 'b' }, { kind: 'c' }] } } as never);
    expect(l2!.adv?.pet).toEqual({ kind: 'slime', lv: 5, exp: 3 });
    expect(l2!.adv?.ranch).toHaveLength(4);
    // 100体まで 残る・図鑑も 残る
    const many = Array.from({ length: 120 }, () => ({ kind: 'slime' }));
    const l3 = migrateLife({ ...newLife(), adv: { inv: {}, ranch: many, dex: ['slime', 3, 'ratz'] } } as never);
    expect(l3!.adv?.ranch).toHaveLength(100);
    expect(l3!.adv?.dex).toEqual(['slime', 'ratz']);
  });
});

import { dropAt } from './sim';
import { BODY_LIST, HEAD_LIST, WEAPON_LIST } from '../rpg/roles';
describe('ワールド3 の ドロップ(2026-12-04)', () => {
  it('21〜30 の 装備は 下位 3種類・D〜A・救急箱は 出ない', () => {
    const low3 = new Set([...Object.values(WEAPON_LIST).flatMap((l) => l.slice(0, 3)), ...HEAD_LIST.slice(0, 3), ...BODY_LIST.slice(0, 3)]);
    const ranks = new Set<string>();
    for (let seed = 1; seed < 40; seed++) {
      const s = newAdventure(seed, ST, 25);
      for (let i = 0; i < 40; i++) dropAt(s, 0, 0, 0.6, 0.4);
      for (const d of s.drops) {
        const it = d.item;
        if (it.kind === 'gear') {
          ranks.add(it.rank);
          if (it.slot !== 'charm' && it.name) expect(low3.has(it.name), it.name).toBe(true);
        } else expect(it.use).not.toBe('kit');
      }
    }
    expect([...ranks].every((r) => ['D', 'C', 'B', 'A'].includes(r))).toBe(true);
  });
});

describe('回復の スキルで 手下も 回復(2026-12-04)', () => {
  it('サンクチュアリの 上の 手下は 回復する', () => {
    const { s, m } = oneSlime();
    m.act = 'dead';
    s.petKind = 'golem';
    step(s, 20, 0);
    const pet = s.minions!.find((x) => x.kind === 'pet')!;
    pet.hp = 1;
    pet.x = s.player.x;
    pet.z = s.player.z;
    s.fields.push({ id: 999, x: s.player.x, z: s.player.z, r: 3, t: 0, life: 8, next: 0, tech: SOUL as never, every: 0.5, mul: 0, color: 0, fx: 'sanct', shape: 'cross', healK: 0.035 } as never);
    step(s, 45);
    expect(pet.hp).toBeGreaterThan(1);
  });
  it('いやしのしずくを 手下の 方へ 投げると 手下が 回復する', () => {
    const { s, m } = oneSlime();
    m.act = 'dead';
    s.petKind = 'golem';
    step(s, 20, 0);
    const pet = s.minions!.find((x) => x.kind === 'pet')!;
    pet.hp = 1;
    pet.x = s.player.x + 3;
    pet.z = s.player.z;
    pet.spd = 0;
    s.techs[1] = { id: 'いやしのしずく', kind: 'buff', power: 0, cooldown: 2, element: '光', effect: 'なし', strength: '中' } as never;
    stepAdventure(s, { mx: 0, mz: 0, attack: false, tech: 1, techDir: 0 }, 1 / 30);
    step(s, 90);
    expect(pet.hp).toBeGreaterThan(1);
  });
  it('サンクチュアリの 上の オンラインの 仲間へ 回復を 送る(仲間の 画面で 手下も 回復)', () => {
    const { s, m } = oneSlime();
    m.act = 'dead';
    setAlly(s, 101, s.player.x, s.player.z, 10, 100, 1, false);
    s.fields.push({ id: 999, x: s.player.x, z: s.player.z, r: 3, t: 0, life: 8, next: 0, tech: SOUL as never, every: 0.5, mul: 0, color: 0, fx: 'sanct', shape: 'cross', healK: 0.035 } as never);
    let got = 0;
    let area: unknown;
    for (let i = 0; i < 45; i++) {
      stepAdventure(s, { mx: 0, mz: 0, attack: false }, 1 / 30);
      for (const e of s.events) if (e.kind === 'healAlly' && e.ally === 101) (got += e.amt), (area = e.area);
    }
    expect(got).toBeGreaterThan(0);
    expect(area).toBeTruthy();
    // 仲間の スマホ: 場の 上の 自分の 手下が 回復
    const o = oneSlime();
    o.m.act = 'dead';
    o.s.petKind = 'golem';
    step(o.s, 20, 0);
    const pet = o.s.minions!.find((x) => x.kind === 'pet')!;
    pet.hp = 1;
    expect(netHealArea(o.s, { x: pet.x, z: pet.z, r: 3, k: 0.035, cross: true })).toBe(true);
    expect(pet.hp).toBeGreaterThan(1);
  });
  it('生命樹の抱擁を その 場で 使うと 近くの 手下と 仲間にも 玉が 飛ぶ', () => {
    const { s, m } = oneSlime();
    m.act = 'dead';
    s.petKind = 'golem';
    step(s, 20, 0);
    const pet = s.minions!.find((x) => x.kind === 'pet')!;
    pet.hp = 1;
    pet.spd = 0;
    setAlly(s, 101, s.player.x - 3, s.player.z, 10, 100, 1, false);
    s.techs[1] = { id: '生命樹の抱擁', kind: 'buff', power: 0, cooldown: 2, element: '光', effect: 'なし', strength: '中' } as never;
    stepAdventure(s, { mx: 0, mz: 0, attack: false, tech: 1 }, 1 / 30);
    let got = 0;
    for (let i = 0; i < 90; i++) {
      stepAdventure(s, { mx: 0, mz: 0, attack: false }, 1 / 30);
      for (const e of s.events) if (e.kind === 'healAlly' && e.ally === 101) got += e.amt;
    }
    expect(pet.hp).toBeGreaterThan(1);
    expect(got).toBeGreaterThan(0);
  });
});
import { DEX, dexCaught } from './dex';
describe('モンスター図鑑', () => {
  it('雑魚だけ・重なり なし・説明 あり', () => {
    const ks = DEX.map((d) => d.kind);
    expect(new Set(ks).size).toBe(ks.length);
    for (const d of DEX) {
      expect(MOB_KINDS[d.kind].style).not.toBe('boss');
      expect(d.desc.length).toBeGreaterThan(10);
    }
  });
  it('捕まえた 種類 = 図鑑 + 手下 + 牧場', () => {
    expect([...dexCaught(['slime'], { kind: 'ratz' }, [{ kind: 'pige' }])].sort()).toEqual(['pige', 'ratz', 'slime']);
  });
});
