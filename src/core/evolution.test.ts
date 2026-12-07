import { describe, expect, it } from 'vitest';
import { careArtId, evoName, evolvedAt, formNow, formOf, nextEvolution } from './evolution';

describe('進化(2026-11-09)', () => {
  it('Lv.30 で 第2形態・Lv.60 で 第3形態', () => {
    expect([1, 29, 30, 59, 60, 100].map(formOf)).toEqual([1, 1, 2, 2, 3, 3]);
  });
  it('名前と 絵', () => {
    expect([evoName('zipp', 10), evoName('zipp', 30), evoName('zipp', 60)]).toEqual(['ZIPP', 'ZIPRO', 'ZIPRAX']);
    expect([careArtId('bunk', 1), careArtId('bunk', 2), careArtId('crownie', 3)]).toEqual(['bunk', 'bunk_f2', 'crownie_f3']);
  });
  it('レベルアップで 進化した かどうか', () => {
    expect([evolvedAt(29, 30), evolvedAt(30, 31), evolvedAt(59, 60), evolvedAt(28, 61)]).toEqual([2, 0, 3, 3]);
  });
  it('進化を 見るまで 前の 姿・とめたら 次の レベルまで しない(2026-12-07)', () => {
    expect(formNow({ level: 45 })).toBe(1);
    expect(nextEvolution({ level: 29 })).toBe(0);
    expect(nextEvolution({ level: 45 })).toBe(2);
    expect(nextEvolution({ level: 70, form: 1 })).toBe(2);
    expect(nextEvolution({ level: 70, form: 2 })).toBe(3);
    expect(nextEvolution({ level: 70, form: 3 })).toBe(0);
    expect(nextEvolution({ level: 31, form: 1, evoStop: 31 })).toBe(0);
    expect(nextEvolution({ level: 32, form: 1, evoStop: 31 })).toBe(2);
  });
});
