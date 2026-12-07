import { describe, expect, it } from 'vitest';
import { LifeRecord, migrateLife, newLife } from './lifeSave';
import { learnset } from './battle3d/techTable';

const mem = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
};
/** BUNK を その レベルで(古い 保存: 形態・技 なし) */
const at = (level: number, name?: string, form?: number) => {
  const life = newLife(1);
  const m = { ...life.monz[0], species: 'bunk' as const, level, ...(name ? { name } : {}), ...(form ? { form } : {}) };
  if (!form) delete (m as { form?: number }).form;
  delete (m as { techs?: unknown }).techs;
  return new LifeRecord(migrateLife({ ...life, monz: [m] })!, mem());
};

describe('進化の 場面(2026-12-07 企画者「レベル オーバー してても 進化 見たい。技は ちゃんと 覚えて ほしい」)', () => {
  it('古い 保存で Lv.30 を こえて いても 進化 待ち(前の 姿)', () => {
    const r = at(45);
    expect(r.monz.form).toBe(1);
    expect(r.pendingEvolution).toBe(2);
    expect(at(10).pendingEvolution).toBe(0);
  });
  it('進化すると 形態が 上がって 進化の 技を 覚える', () => {
    const r = at(45);
    const evoTechs = learnset('bunk').filter((t) => t.condition === '第1進化' && t.level <= 45).map((t) => t.name);
    expect(evoTechs.length).toBeGreaterThan(0);
    for (const n of evoTechs) expect(r.monz.techs!.learned).not.toContain(n);
    const got = r.evolve();
    expect(r.monz.form).toBe(2);
    expect(got).toEqual(expect.arrayContaining(evoTechs));
    expect(r.pendingEvolution).toBe(0);
  });
  it('Lv.60 を こえて いれば 2回 つづけて 進化', () => {
    const r = at(70);
    expect(r.pendingEvolution).toBe(2);
    r.evolve();
    expect(r.pendingEvolution).toBe(3);
    r.evolve();
    expect(r.monz.form).toBe(3);
  });
  it('レベルアップで 覚えた 技は お世話画面で 見せるまで のこる', () => {
    const r = at(1);
    for (let i = 0; i < 400 && !(r.monz.newTechs ?? []).length; i++) r.rumbleWin('free', 5, 999);
    const t = r.takeNewTechs();
    expect(t.length).toBeGreaterThan(0);
    expect(r.takeNewTechs()).toEqual([]);
  });
  it('名前が 種族の 名前の まま なら 進化した 名前に・自分で つけた 名前は そのまま', () => {
    const a = at(70, 'BUNK');
    a.evolve();
    expect(a.monz.name).toBe('BUNKER');
    a.evolve();
    expect(a.monz.name).toBe('BUNKLORD');
    const b = at(45, 'ぶんちゃん');
    b.evolve();
    expect(b.monz.name).toBe('ぶんちゃん');
    // もう 進化した 古い 保存で 名前が 前の まま
    expect(at(45, 'BUNK', 2).monz.name).toBe('BUNKER');
    expect(at(45, 'BUNK').monz.name).toBe('BUNK');
  });
});
