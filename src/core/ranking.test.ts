import { describe, expect, it } from 'vitest';
import { mahjongCleared, rankRows, rankText } from './ranking';

describe('ランキング', () => {
  const list = [
    { id: 'a', name: 'A', s: { dash: 900 } },
    { id: 'b', name: 'B', s: { dash: 2400 } },
    { id: 'c', name: 'C', s: { dash: 900 } },
    { id: 'd', name: 'D', s: {} },
    { id: 'me', name: 'ME', s: {} },
  ];
  it('点の 高い 順・同じ 点は 同じ 順位・記録の ない フレンドは 出さない(自分は 出す)', () => {
    const r = rankRows(list, 'dash', 'me');
    expect(r.map((x) => [x.id, x.place])).toEqual([
      ['b', 1],
      ['a', 2],
      ['c', 2],
      ['me', 4],
    ]);
  });
  it('見せ方', () => {
    expect(rankText('dash', 1830)).toBe('1,830 m');
    expect(rankText('slot', 125000)).toBe('125,000 コイン');
  });
  it('麻雀は クリアした ステージの 数(周回 ふくむ)', () => {
    expect(mahjongCleared(0, 1, 5)).toBe(0);
    expect(mahjongCleared(2, 2, 5)).toBe(7);
  });
});
