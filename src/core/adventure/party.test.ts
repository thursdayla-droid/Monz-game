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
