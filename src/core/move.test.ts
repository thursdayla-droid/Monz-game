import { describe, expect, it } from 'vitest';
import { applyMove, collect, hasSave, isPack, makePack, movedWith, summarize, PREMOVE_PREFIX, cleanCode, isMoveCode, type ListStore } from './move';
import { LifeRecord, newLife } from './lifeSave';

class Mem implements ListStore {
  m = new Map<string, string>();
  get length() {
    return this.m.size;
  }
  key(i: number) {
    return [...this.m.keys()][i] ?? null;
  }
  getItem(k: string) {
    return this.m.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.m.set(k, v);
  }
  removeItem(k: string) {
    this.m.delete(k);
  }
}

const oldSite = () => {
  const s = new Mem();
  const r = new LifeRecord(newLife(1000, 'zipp'), s);
  r.add(1234);
  r.setAdv({ gems: 77, box: [{ kind: 'gear', slot: 'head', rank: 'B', name: '騎士のかぶと' }] });
  s.setItem('monz:friends', JSON.stringify({ id: '32615970', list: [{ id: '11112222', name: 'A' }], reqs: [], sent: [] }));
  s.setItem('monz:slotcoin', '{"coins":500}');
  s.setItem('monz:gift:x', '1');
  s.setItem('other', 'not mine');
  return s;
};

describe('データの 引っ越し', () => {
  it('monz: の 保存を ぜんぶ 運ぶ(ほかの 物は 運ばない)', () => {
    const p = makePack(oldSite(), 'old.example', 5);
    expect(isPack(JSON.parse(JSON.stringify(p)))).toBe(true);
    expect(Object.keys(p.data).sort()).toEqual(['monz:friends', 'monz:gift:x', 'monz:life', 'monz:life:backup', 'monz:slotcoin']);
    const sm = summarize(p.data)!;
    expect(sm.coins).toBe(1234);
    expect(sm.gems).toBe(77);
    expect(sm.friendId).toBe('32615970');
  });
  it('新しい 住所(からっぽ)に 書きこむと 同じ データに なる', () => {
    const from = oldSite();
    const to = new Mem();
    expect(hasSave(to)).toBe(false);
    expect(applyMove(to, JSON.parse(JSON.stringify(makePack(from, 'old')))!, 'ABCDEFGH', 9)).toBe(true);
    for (const [k, v] of Object.entries(collect(from))) expect(to.getItem(k)).toBe(v);
    expect(hasSave(to)).toBe(true);
    expect(movedWith(to, 'ABCDEFGH')).toBe(true);
    expect(movedWith(to, 'ZZZZZZZZ')).toBe(false);
  });
  it('新しい 住所に もう データが ある 時は 予備に 残してから 書きこむ(消さない)', () => {
    const to = new Mem();
    const r = new LifeRecord(newLife(1000, 'bunk'), to);
    r.add(5);
    const before = collect(to);
    applyMove(to, makePack(oldSite(), 'old'), 'C', 42);
    const bk = JSON.parse(to.getItem(PREMOVE_PREFIX + 42)!);
    expect(bk.data).toEqual(before);
    expect(summarize(collect(to))!.coins).toBe(1234);
    // 予備は 3つ まで
    for (let i = 0; i < 5; i++) applyMove(to, makePack(oldSite(), 'old'), 'C', 100 + i);
    expect([...to.m.keys()].filter((k) => k.startsWith(PREMOVE_PREFIX)).length).toBe(3);
  });
  it('こわれた データは 書きこまない', () => {
    const to = new Mem();
    to.setItem('monz:life', JSON.stringify(newLife(1)));
    const keep = collect(to);
    expect(applyMove(to, { v: 1, from: 'x', at: 1, data: { 'monz:life': 'こわれた' } })).toBe(false);
    expect(applyMove(to, { v: 1, from: 'x', at: 1, data: { other: '1' } } as never)).toBe(false);
    expect(collect(to)).toEqual(keep);
  });
  it('コード', () => {
    expect(cleanCode(' abcd-efgh ')).toBe('ABCDEFGH');
    expect(isMoveCode('ABCDEFGH')).toBe(true);
    expect(isMoveCode('ABCDEFG0')).toBe(false);
  });
});
