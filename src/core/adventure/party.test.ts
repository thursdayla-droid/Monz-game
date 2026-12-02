import { describe, expect, it } from 'vitest';
import { splitReward } from './party';

describe('パーティの ごほうびの 分け方(2026-12-02)', () => {
  it('みんなで 同じだけ・レベルが 大きく 低い 人は 経験値が 減る(コインは 同じ)', () => {
    expect(splitReward(40, 20, [25, 25, 24, 20])).toEqual([
      { exp: 10, coins: 5 },
      { exp: 10, coins: 5 },
      { exp: 10, coins: 5 },
      { exp: 10, coins: 5 },
    ]);
    const r = splitReward(40, 20, [40, 25, 10]);
    expect(r[0].exp).toBe(14);
    expect(r[1].exp).toBe(7);
    expect(r[2].exp).toBe(1);
    expect(r.every((x) => x.coins === 7)).toBe(true);
    expect(splitReward(5, 3, [12])).toEqual([{ exp: 5, coins: 3 }]);
  });
});

import { techIsMagic } from '../rpg/roles';
describe('打撃と 魔法の 技(2026-12-02)', () => {
  it('職で 分ける', () => {
    expect(techIsMagic('一閃')).toBe(false); // 剣士(雷)
    expect(techIsMagic('毒牙')).toBe(false); // 弓矢(闇)
    expect(techIsMagic('剛力クラッシュ')).toBe(false); // 拳闘士(炎)
    expect(techIsMagic('メテオ')).toBe(true); // 魔法使い
    expect(techIsMagic('フロストボール')).toBe(true); // 僧侶
    expect(techIsMagic('カース')).toBe(true); // ネクロマンサー
    expect(techIsMagic('いやしのしずく')).toBe(true); // CROWNIE でも もともと 僧侶
    expect(techIsMagic('居合・雷切')).toBe(false);
    expect(techIsMagic('ファイアフィールド')).toBe(true);
  });
});
