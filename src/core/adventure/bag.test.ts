import { describe, expect, it } from 'vitest';
import { ITEM_BUFF, USE_ITEMS, buffOn, giveUp, reviveLeaf, downLeft, DOWN_WAIT, setQuick, quickOf, boxCap, nextBoxCap, BOX_MAX, addToBag, dropBagItem, itemCount, newAdventure, stackBag, stepAdventure, takeFromBag, useBagItem, useCount, useQuick, STACK_MAX, type AdvItem } from './sim';
import { sellPrice, SHOP } from './shop';

const st = () => newAdventure(3, { hp: 10, power: 10, tough: 10, speed: 10, tech: 10 }, 5);
const idle = { mx: 0, mz: 0, attack: false, tech: null };

describe('持ち物(2026-12-01 企画者)', () => {
  it('消費アイテムは 10個まで 1枠・装備は 1つで 1枠', () => {
    const bag: AdvItem[] = [];
    for (let i = 0; i < 23; i++) expect(addToBag(bag, { kind: 'herb', use: 'berry' }, 20)).toBe(1);
    expect(bag.map(itemCount)).toEqual([10, 10, 3]);
    addToBag(bag, { kind: 'herb', use: 'potion' }, 20);
    addToBag(bag, { kind: 'gear', slot: 'head', rank: 'C' }, 20);
    addToBag(bag, { kind: 'gear', slot: 'head', rank: 'C' }, 20);
    expect(bag.length).toBe(6);
    expect(useCount(bag, 'berry')).toBe(23);
    expect(STACK_MAX).toBe(10);
  });
  it('枠が いっぱいでも 同じ 物の 枠に あきが あれば 入る', () => {
    const bag: AdvItem[] = [{ kind: 'herb', use: 'berry', n: 9 }, { kind: 'gear', slot: 'head', rank: 'D' }];
    expect(addToBag(bag, { kind: 'herb', use: 'berry', n: 3 }, 2)).toBe(1);
    expect(itemCount(bag[0])).toBe(10);
    expect(addToBag(bag, { kind: 'gear', slot: 'armor', rank: 'D' }, 2)).toBe(0);
  });
  it('古い 持ち物(1個ずつ)は 重ねなおす', () => {
    const old: AdvItem[] = [{ kind: 'herb' }, { kind: 'gear', slot: 'head', rank: 'B' }, { kind: 'herb' }, { kind: 'herb', use: 'potion' }];
    const b = stackBag(old, 20);
    expect(b.length).toBe(3);
    expect(useCount(b, 'berry')).toBe(2);
  });
  it('使うと 1つ へる・取り出しは 数を えらべる', () => {
    const s = st();
    s.bag = [{ kind: 'herb', use: 'berry', n: 5 }];
    s.player.hp = 1;
    expect(useBagItem(s, 0)).toBe(true);
    expect(itemCount(s.bag[0])).toBe(4);
    const got = takeFromBag(s.bag, 0, 3)!;
    expect(itemCount(got)).toBe(3);
    expect(itemCount(s.bag[0])).toBe(1);
    takeFromBag(s.bag, 0, 9);
    expect(s.bag.length).toBe(0);
  });
  it('すぐ使う は 合計の 数で 数える', () => {
    const s = st();
    s.bag = [{ kind: 'herb', use: 'berry', n: 10 }, { kind: 'herb', use: 'berry', n: 2 }];
    s.player.hp = 1;
    expect(useQuick(s, 0)).toBe(true);
    expect(useCount(s.bag, 'berry')).toBe(11);
  });
  it('落とすと 足もとに 置かれ、離れて もどると 拾える', () => {
    const s = st();
    s.bag = [{ kind: 'herb', use: 'berry', n: 6 }];
    expect(dropBagItem(s, 0, 4)).toBe(true);
    expect(useCount(s.bag, 'berry')).toBe(2);
    const d = s.drops[s.drops.length - 1];
    expect(itemCount(d.item)).toBe(4);
    stepAdventure(s, idle, 0.05);
    expect(s.drops.includes(d)).toBe(true);
    // 離れて もどる
    const p = s.player;
    p.x += 3;
    stepAdventure(s, idle, 0.05);
    p.x = d.x;
    p.z = d.z;
    stepAdventure(s, idle, 0.05);
    expect(s.drops.includes(d)).toBe(false);
    expect(useCount(s.bag, 'berry')).toBe(6);
    expect(s.bag.length).toBe(1);
  });
  it('売る 値段: 装備は ランクで 高く・道具は 買う 値段の 半分', () => {
    expect(sellPrice({ kind: 'gear', slot: 'head', rank: 'S' })).toBeGreaterThan(sellPrice({ kind: 'gear', slot: 'head', rank: 'D' }));
    expect(sellPrice({ kind: 'herb', use: 'potion' })).toBe(SHOP.usePrice.potion / 2);
  });
  it('倉庫は 30枠・10ずつ 100まで', () => {
    expect(BOX_MAX).toBe(30);
    expect(boxCap(undefined)).toBe(30);
    expect(nextBoxCap(30)).toBe(40);
    expect(nextBoxCap(100)).toBe(100);
  });
  it('強く なる アイテム: しばらく 効いて 切れる・同じ 物は のび直す だけ', () => {
    const s = st();
    s.bag = [{ kind: 'herb', use: 'candy', n: 2 }, { kind: 'herb', use: 'drink' }];
    expect(useBagItem(s, 0)).toBe(true);
    expect(buffOn(s, 'atk')).toBe(true);
    expect(buffOn(s, 'spd')).toBe(false);
    s.t += ITEM_BUFF.time + 1;
    expect(buffOn(s, 'atk')).toBe(false);
    expect(ITEM_BUFF.atk).toBeLessThan(1.2);
    expect(ITEM_BUFF.def).toBeGreaterThan(0.8);
    for (const k of ['candy', 'cookie', 'drink', 'gum'] as const) expect(USE_ITEMS[k].desc).not.toMatch(/[0-9０-９%％倍秒]/);
  });
  it('倒れても すぐ 負けない: 葉で 起きる・あきらめると 負け・60秒で 負け', () => {
    const s = st();
    s.bag = [{ kind: 'herb', use: 'leaf', n: 2 }];
    expect(useBagItem(s, 0)).toBe(false);
    s.player.hp = 0;
    s.player.act = 'dead';
    stepAdventure(s, idle, 0.05);
    expect(s.result).toBe('play');
    expect(downLeft(s)).toBeGreaterThan(DOWN_WAIT - 1);
    expect(reviveLeaf(s)).toBe(true);
    expect(s.player.hp).toBe(Math.round(s.player.maxHp / 2));
    expect(downLeft(s)).toBe(null);
    expect(useCount(s.bag, 'leaf')).toBe(1);
    s.player.hp = 0;
    s.player.act = 'dead';
    stepAdventure(s, idle, 0.05);
    giveUp(s);
    stepAdventure(s, idle, 0.05);
    expect(s.result).toBe('lose');
    const s2 = st();
    s2.player.hp = 0;
    s2.player.act = 'dead';
    for (let i = 0; i < (DOWN_WAIT - 1) * 20; i++) stepAdventure(s2, idle, 0.05);
    expect(s2.result).toBe('play');
    for (let i = 0; i < 40; i++) stepAdventure(s2, idle, 0.05);
    expect(s2.result).toBe('lose');
  });
  it('いちばん 良い 回復で HP の 半分 くらい', () => {
    expect(USE_ITEMS.kit.heal).toBe(0.5);
    expect(USE_ITEMS.potion.heal).toBeLessThan(0.5);
  });
  it('よみがえりの葉は ジェムで 買う・売れない・すぐ使う に 入れない', () => {
    expect(SHOP.leafGem).toBeGreaterThan(0);
    expect(sellPrice({ kind: 'herb', use: 'leaf' })).toBe(0);
    const s = st();
    setQuick(s, 1, 'leaf');
    expect(quickOf(s)[1]).toBe(null);
  });
});

import { sortItems } from './sim';
describe('整理', () => {
  it('道具(まとめる) → 装備(ブキ→アタマ→ヨロイ→オマモリ・ランク 高い 順)', () => {
    const out = sortItems([
      { kind: 'herb', use: 'potion', n: 3 },
      { kind: 'gear', slot: 'armor', rank: 'C' },
      { kind: 'herb', use: 'berry', n: 7 },
      { kind: 'gear', slot: 'weapon', rank: 'B', name: 'x' },
      { kind: 'herb', use: 'berry', n: 6 },
      { kind: 'gear', slot: 'armor', rank: 'S' },
    ]);
    expect(out).toEqual([
      { kind: 'herb', use: 'berry', n: 10 },
      { kind: 'herb', use: 'berry', n: 3 },
      { kind: 'herb', use: 'potion', n: 3 },
      { kind: 'gear', slot: 'weapon', rank: 'B', name: 'x' },
      { kind: 'gear', slot: 'armor', rank: 'S' },
      { kind: 'gear', slot: 'armor', rank: 'C' },
    ]);
  });
});
