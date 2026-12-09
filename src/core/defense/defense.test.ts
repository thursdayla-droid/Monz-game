import { describe, expect, it } from 'vitest';
import { ALLEY_MAP, BASE_HP, defReward, newDefense, place, sell, startWave, stepDefense, upgrade, START_POINTS, type DefState } from './sim';
import { DEF_UNITS, upgradeCost } from './units';

const run = (s: DefState, ai?: (s: DefState) => void, max = 2000) => {
  for (let i = 0; i < max * 20 && s.phase !== 'won' && s.phase !== 'lost'; i++) {
    if (s.phase === 'ready') startWave(s);
    ai?.(s);
    stepDefense(s, 0.05);
    s.events.length = 0;
  }
  return s;
};

/** ポイントが あれば 置く・強化する 人 */
const greedy = (team: string[]) => (s: DefState) => {
  const free = ALLEY_MAP.slots.map((_, i) => i).filter((i) => !s.towers.some((t) => t.slot === i));
  const k = team[s.towers.length % team.length];
  if (free.length && s.points >= DEF_UNITS[k].cost) place(s, k, free[(s.towers.length * 7) % free.length]);
  const low = [...s.towers].sort((a, b) => a.lv - b.lv)[0];
  if (low && low.lv < 5 && s.points >= upgradeCost(low.kind, low.lv) + 60) upgrade(s, low.id);
};

describe('MONZ DEFENSE(2026-12-09)', () => {
  it('置く・強化・売る', () => {
    const s = newDefense(['slime', 'ratz']);
    expect(s.points).toBe(START_POINTS);
    expect(place(s, 'pige', 0)).toBeNull(); // 編成に いない
    const t = place(s, 'slime', 3)!;
    expect(t).not.toBeNull();
    expect(place(s, 'ratz', 3)).toBeNull(); // うまって いる
    expect(s.points).toBe(START_POINTS - 40);
    expect(upgrade(s, t.id)).toBe(true);
    expect(t.lv).toBe(2);
    const before = s.points;
    expect(sell(s, t.id)).toBe(true);
    expect(s.points).toBe(before + Math.floor(t.spent / 2));
  });

  it('何も 置かないと 負け', () => {
    const s = run(newDefense(['slime']));
    expect(s.phase).toBe('lost');
    expect(s.baseHp).toBe(0);
  });

  it('ちゃんと 置けば 10 WAVE で ボスまで 勝てる', () => {
    const team = ['slime', 'ratz', 'pige', 'batz', 'ghost', 'spider'];
    const s = run(newDefense(team, 7), greedy(team));
    expect(s.phase).toBe('won');
    expect(s.wave).toBe(10);
    expect(s.baseHp).toBeGreaterThan(0);
    expect(s.baseHp).toBeLessThanOrEqual(BASE_HP);
  });

  it('17種類 どれでも 編成して 戦える', () => {
    for (const k of Object.keys(DEF_UNITS)) {
      const s = newDefense([k, 'slime']);
      s.points = 999;
      expect(place(s, k, 2)).not.toBeNull();
    }
  });

  it('ごほうびは はじめて 3,000・2回め から 500', () => {
    expect(defReward(0)).toBe(3000);
    expect(defReward(3)).toBe(500);
  });
});
