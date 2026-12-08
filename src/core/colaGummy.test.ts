import { describe, expect, it } from 'vitest';
import { newLife, LifeRecord } from './lifeSave';
import { currentStats, STAT_KEYS } from './stats';
import { SLOT_SHOP_ITEMS, SlotWallet } from './slot/wallet';

describe('幻のコーラグミ(2026-12-08)', () => {
  it('使うと ステータスが ぜんぶ 2 上がって なくなる', () => {
    const r = new LifeRecord(newLife(1), null);
    expect(r.useColaGummy()).toBeNull();
    r.receiveItem('cola_gummy');
    const before = currentStats(r.monz);
    expect(r.useColaGummy()).not.toBeNull();
    const after = currentStats(r.monz);
    for (const k of STAT_KEYS) expect(after[k] - before[k]).toBe(2);
    expect(r.owns('cola_gummy')).toBe(0);
    expect(r.useColaGummy()).toBeNull();
  });
  it('ショップでは 上から 4個目・300万・1回だけ。コインスクラッチは 30,000', () => {
    expect(SLOT_SHOP_ITEMS[3]).toMatchObject({ name: '幻のコーラグミ', price: 3_000_000, once: true, furniture: 'cola_gummy' });
    expect(SLOT_SHOP_ITEMS[0].price).toBe(30_000);
  });
  it('1回 交換したら SOLD OUT で もう 交換できない', () => {
    const m = new Map<string, string>();
    const w = new SlotWallet({ getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) });
    w.add(7_000_000);
    const gummy = SLOT_SHOP_ITEMS[3];
    expect(w.soldOut(gummy)).toBe(false);
    expect(w.buy(gummy)).toBe(true);
    expect(w.soldOut(gummy)).toBe(true);
    expect(w.buy(gummy)).toBe(false);
    expect(w.coins).toBe(4_000_000);
  });
});
