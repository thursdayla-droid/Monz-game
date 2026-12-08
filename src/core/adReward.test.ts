import { describe, expect, it } from 'vitest';
import { AD_GEMS, adLeft } from './adReward';
import { LifeRecord, migrateLife, newLife } from './lifeSave';


describe('広告で ジェム', () => {
  it('1日 1回・次の 日は また 見られる', () => {
    expect(adLeft('2026-12-7')).toBe(1);
    expect(adLeft('2026-12-7', '2026-12-7', 1)).toBe(0);
    expect(adLeft('2026-12-8', '2026-12-7', 1)).toBe(1);
  });
  it('もらうと 100 ジェム。同じ 日は もう もらえない', () => {
    const day1 = new Date(2026, 11, 7, 10).getTime();
    const r = new LifeRecord(newLife(day1), null);
    expect(r.claimAdGems(day1)).toBe(true);
    expect(r.adv.gems).toBe(AD_GEMS);
    expect(r.claimAdGems(day1 + 3600e3)).toBe(false);
    expect(r.adv.gems).toBe(AD_GEMS);
    const r2 = new LifeRecord(migrateLife(JSON.parse(JSON.stringify(r.snapshot)), day1)!, null);
    expect(r2.adLeft(day1)).toBe(0);
    expect(r2.claimAdGems(day1 + 86400e3)).toBe(true);
    expect(r2.adv.gems).toBe(AD_GEMS * 2);
  });
  it('ガチャの 無料は 1日 1回', () => {
    const day1 = new Date(2026, 11, 7, 10).getTime();
    const r = new LifeRecord(newLife(day1), null);
    expect(r.adGachaLeft(day1)).toBe(1);
    expect(r.useAdGacha(day1)).toBe(true);
    expect(r.useAdGacha(day1)).toBe(false);
    const r2 = new LifeRecord(migrateLife(JSON.parse(JSON.stringify(r.snapshot)), day1)!, null);
    expect(r2.adGachaLeft(day1)).toBe(0);
    expect(r2.adGachaLeft(day1 + 86400e3)).toBe(1);
  });
  it('広告で 復活は 1日 1回', () => {
    const day1 = new Date(2026, 11, 8, 10).getTime();
    const r = new LifeRecord(newLife(day1), null);
    expect(r.useAdRevive(day1)).toBe(true);
    expect(r.adReviveLeft(day1)).toBe(0);
    const r2 = new LifeRecord(migrateLife(JSON.parse(JSON.stringify(r.snapshot)), day1)!, null);
    expect(r2.adReviveLeft(day1)).toBe(0);
    expect(r2.adReviveLeft(day1 + 86400e3)).toBe(1);
  });
});
