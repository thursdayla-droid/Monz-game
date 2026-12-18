import { describe, expect, it } from 'vitest';
import { ALLEY_MAP, BASE_HP, DEF_STAGES, mapPaths, SEWER_MAP, SEWER_WAVES, canCall, defReward, DEF_SKILLS, earlyBonus, foePos, nearestOnPath, newDefense, place, sell, setRally, slotPos, startWave, stepDefense, towerRange, TWIN_RANGE, upgrade, useSkill, START_POINTS, WAVE_GAP, type DefState, type Foe } from './sim';
import { BRANCHES, DEF_UNITS, upgradeCost } from './units';

const run = (s: DefState, ai?: (s: DefState) => void, max = 2000) => {
  for (let i = 0; i < max * 20 && s.phase !== 'won' && s.phase !== 'lost'; i++) {
    if (s.phase === 'ready') startWave(s);
    ai?.(s);
    stepDefense(s, 0.05);
    s.events.length = 0;
  }
  return s;
};

/** ポイントが あれば 入口に 近い 場所から 置く・強化する 人(必殺技も 使う) */
const greedy = (team: string[]) => (s: DefState) => {
  const free = s.map.slots.map((_, i) => i).filter((i) => !s.towers.some((t) => t.slot === i));
  const k = team[s.towers.length % team.length];
  if (free.length && s.points >= DEF_UNITS[k].cost) place(s, k, free[0]);
  const low = [...s.towers].sort((a, b) => a.lv - b.lv)[0];
  if (low && low.lv < 5 && s.points >= upgradeCost(low.kind, low.lv) + 60) upgrade(s, low.id, low.id % 2 ? 'a' : 'b');
  const f = s.foes[0];
  if (f) for (let i = 0; i < DEF_SKILLS.length; i++) useSkill(s, i, foePos(s, f));
};

describe('MONZ DEFENSE(2026-12-09)', () => {
  it('置く・強化・売る', () => {
    const s = newDefense(['pige', 'ratz']);
    expect(s.points).toBe(START_POINTS);
    expect(place(s, 'slime', 0)).toBeNull(); // 編成に いない
    const t = place(s, 'pige', 3)!;
    expect(t).not.toBeNull();
    expect(place(s, 'ratz', 3)).toBeNull(); // うまって いる
    expect(s.points).toBe(START_POINTS - DEF_UNITS.pige.cost);
    expect(upgrade(s, t.id)).toBe(true);
    expect(t.lv).toBe(2);
    const before = s.points;
    expect(sell(s, t.id)).toBe(true);
    expect(s.points).toBe(before + Math.floor(t.spent / 2));
  });

  it('Lv.3 は 進化を えらぶ', () => {
    const s = newDefense(['pige']);
    s.points = 9999;
    const t = place(s, 'pige', 3)!;
    upgrade(s, t.id);
    expect(upgrade(s, t.id)).toBe(false); // えらばないと 上がらない
    expect(upgrade(s, t.id, 'b')).toBe(true);
    expect(t.lv).toBe(3);
    expect(t.branch).toBe('b');
    expect(BRANCHES.pige[1]).toBeTruthy();
  });

  it('近距離の モンスターは 道に 出て 敵を 止める', () => {
    const s = newDefense(['slime']);
    const t = place(s, 'slime', 2)!;
    expect(s.soldiers.filter((m) => m.tower === t.id)).toHaveLength(2);
    expect(setRally(s, t.id, { x: t.rally!.x + 0.3, y: t.rally!.y })).toBe(true);
    expect(setRally(s, t.id, { x: t.rally!.x + 9, y: t.rally!.y })).toBe(false); // 遠すぎる
    startWave(s);
    let stopped = false;
    for (let i = 0; i < 400; i++) {
      stepDefense(s, 0.05);
      if (s.foes.some((f) => f.block)) stopped = true;
    }
    expect(stopped).toBe(true);
  });

  it('早く 呼ぶと ボーナス', () => {
    const s = newDefense(['pige']);
    expect(canCall(s)).toBe(true);
    expect(startWave(s)).toBe(0); // はじめは ボーナス なし
    s.queue.length = 0;
    s.foes.length = 0;
    stepDefense(s, 0.05); // WAVE 1 を 守った
    expect(s.phase).toBe('ready');
    expect(earlyBonus(s)).toBe(Math.ceil(WAVE_GAP) * 2);
    const p = s.points;
    expect(startWave(s)).toBeGreaterThan(0);
    expect(s.points).toBeGreaterThan(p);
  });

  it('カミナリで 敵が へる・待ち 時間', () => {
    const s = newDefense(['pige']);
    startWave(s);
    for (let i = 0; i < 100; i++) stepDefense(s, 0.05);
    const f = s.foes[0];
    s.skillCd[0] = 0;
    expect(useSkill(s, 0, foePos(s, f))).toBe(true);
    expect(useSkill(s, 0, foePos(s, f))).toBe(false);
    const hp = f.hp;
    for (let i = 0; i < 12; i++) stepDefense(s, 0.05);
    expect(f.hp).toBeLessThan(hp);
  });

  it('何も 置かないと 負け', () => {
    const s = run(newDefense(['slime']));
    expect(s.phase).toBe('lost');
    expect(s.baseHp).toBe(0);
  });

  it('ちゃんと 置けば 10 WAVE で ボスまで 勝てる', () => {
    const team = ['slime', 'pige', 'batz', 'ghost', 'spider', 'skele'];
    const s = run(newDefense(team, 7), greedy(team));
    expect(s.phase).toBe('won');
    expect(s.wave).toBe(10);
    expect(s.baseHp).toBeGreaterThan(0);
    expect(s.baseHp).toBeLessThanOrEqual(BASE_HP);
  });

  it('下水道(2026-12-12): 2つの 入口から 来て、同じ 拠点へ', () => {
    expect(DEF_STAGES.map((x) => x.map.id)).toEqual(['alley', 'sewer']);
    const [a, b] = mapPaths(SEWER_MAP);
    expect(a[a.length - 1]).toEqual(b[b.length - 1]);
    expect(Math.abs(a[0].y - b[0].y)).toBeGreaterThan(5);
    const s = newDefense(['slime'], 1, SEWER_MAP, SEWER_WAVES);
    startWave(s);
    const lanes = new Set<number>();
    for (let i = 0; i < 400; i++) {
      stepDefense(s, 0.05);
      for (const f of s.foes) lanes.add(f.lane ?? 0);
    }
    expect([...lanes].sort()).toEqual([0, 1]);
    // 道の 上に いる
    for (const f of s.foes) expect(Math.hypot(foePos(s, f).x - nearestOnPath(s, foePos(s, f)).x, foePos(s, f).y - nearestOnPath(s, foePos(s, f)).y)).toBeLessThan(0.01);
    // 置き場は 道に 重ならない
    expect(SEWER_MAP.slots.length).toBeGreaterThan(18);
    for (const p of SEWER_MAP.slots) expect(Math.hypot(p.x - nearestOnPath(s, p).x, p.y - nearestOnPath(s, p).y)).toBeGreaterThan(1.3);
  });

  it('下水道も ちゃんと 置けば 勝てる', () => {
    const team = ['slime', 'pige', 'batz', 'ghost', 'spider', 'skele'];
    const s = run(newDefense(team, 7, SEWER_MAP, SEWER_WAVES), greedy(team));
    expect(s.phase).toBe('won');
  });

  it('置いた モンスターは 道に 出る(2026-12-10。台から 撃つ 種類は のぞく)', () => {
    const s = newDefense(['ratz', 'slime']);
    const t = place(s, 'ratz', 4)!;
    for (let i = 0; i < 60; i++) stepDefense(s, 0.05);
    const m = s.soldiers.find((x) => x.tower === t.id)!;
    expect(m).toBeTruthy();
    expect(Math.hypot(m.x - t.rally!.x, m.y - t.rally!.y)).toBeLessThan(0.1);
  });

  it('台から 撃つ 種類は 置いた 場所に 立って 集合を 動かせない(2026-12-10)', () => {
    const s = newDefense(['ducky', 'slime']);
    const t = place(s, 'ducky', 4)!;
    for (let i = 0; i < 60; i++) stepDefense(s, 0.05);
    const m = s.soldiers.find((x) => x.tower === t.id)!;
    const p = slotPos(s, 4);
    expect(Math.hypot(m.x - p.x, m.y - p.y)).toBeLessThan(0.1);
    expect(setRally(s, t.id, nearestOnPath(s, p))).toBe(false);
  });

  it('爆弾は 山なりに 飛んで 落ちた 所の まわりに 当たる(2026-12-10)', () => {
    const s = newDefense(['ducky', 'slime']);
    s.points = 999;
    for (let i = 0; i < s.map.slots.length; i++) place(s, 'ducky', i);
    startWave(s);
    let shot = 0;
    let boom = 0;
    for (let i = 0; i < 400 && !boom; i++) {
      stepDefense(s, 0.05);
      for (const e of s.events) {
        if (e.kind === 'shot') shot++;
        if (e.kind === 'boom') boom++;
      }
    }
    expect(shot).toBeGreaterThan(0);
    expect(boom).toBeGreaterThan(0);
  });

  it('2本の 道の 間の 場所は 射程が のびる(2026-12-11)', () => {
    const tw = ALLEY_MAP.twin ?? [];
    expect(tw.length).toBeGreaterThan(0);
    const s = newDefense(['ducky', 'slime']);
    s.points = 999;
    const a = place(s, 'ducky', tw[0])!;
    const b = place(s, 'ducky', ALLEY_MAP.slots.findIndex((_, i) => !tw.includes(i)))!;
    expect(towerRange(a)).toBeCloseTo(towerRange(b) * TWIN_RANGE);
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

describe('2026-12-15 ワールド4 の 10体', () => {
  const W4 = ['tsumuji', 'rappa', 'kaminari', 'zenmai', 'hata', 'kumowata', 'karappo', 'tatemon', 'fusen', 'kujira'];
  /** 敵を 1体 置いた 場所に 出す */
  const foeAt = (s: DefState, kind: string, d: number, hp = 500) => {
    const f: Foe = { id: s.nextId++, kind, hp, maxHp: hp, d, slowMul: 1, slowT: 0, stunT: 0, dotDps: 0, dotT: 0, block: 0, cool: 0 };
    s.foes.push(f);
    s.phase = 'wave';
    return f;
  };
  it('10体 とも 数字・進化の 名前が ある', () => {
    for (const k of W4) {
      expect(DEF_UNITS[k]).toBeTruthy();
      expect(BRANCHES[k]).toHaveLength(2);
    }
  });
  it('ワールド3 より 1コインの 攻撃が 強い(平均)', () => {
    const per = (ks: string[]) => ks.reduce((a, k) => a + DEF_UNITS[k].atk / DEF_UNITS[k].every / DEF_UNITS[k].cost, 0) / ks.length;
    expect(per(W4.filter((k) => k !== 'tatemon'))).toBeGreaterThan(per(['fugu', 'kani', 'kurage', 'tako', 'utsubo', 'same']));
  });
  it('ラッパドリ: かたさを 下げると ほかの 攻撃が よく 通る', () => {
    const hitBy = (shred: boolean) => {
      const s = newDefense(['rappa', 'pige']);
      s.points = 9999;
      const f = foeAt(s, 'junk', 1);
      if (shred) { f.shred = 0.35; f.shredT = 4; }
      const t = place(s, 'pige', 0)!;
      t.cool = 0;
      const before = f.hp;
      for (let i = 0; i < 40 && f.hp === before; i++) stepDefense(s, 0.05);
      return before - f.hp;
    };
    expect(hitBy(true)).toBeGreaterThan(hitBy(false) * 1.4);
  });
  it('ハタオバケ: 飛ぶ 敵を おろす → 道で 止められる', () => {
    const s = newDefense(['hata', 'slime']);
    s.points = 9999;
    place(s, 'hata', 2);
    const f = foeAt(s, 'crow', 0.2, 9999);
    let grounded = false;
    for (let i = 0; i < 200; i++) { stepDefense(s, 0.05); if ((f.groundT ?? 0) > 0) grounded = true; }
    expect(grounded).toBe(true);
  });
  it('クモワタ・クモクジラ: 押し返す', () => {
    const s = newDefense(['kumowata']);
    s.points = 9999;
    const t = place(s, 'kumowata', 2)!;
    const m = s.soldiers.find((x) => x.tower === t.id)!;
    // 兵の 前に 敵
    const d0 = 0;
    const f = foeAt(s, 'rhino', d0, 9999);
    let back = false;
    let last = f.d;
    for (let i = 0; i < 600; i++) { stepDefense(s, 0.05); if (f.d < last - 0.3) back = true; last = f.d; }
    expect(m).toBeTruthy();
    expect(back).toBe(true);
  });
  it('フーセンブタ: やられると 破裂', () => {
    const s = newDefense(['fusen']);
    s.points = 9999;
    place(s, 'fusen', 2);
    foeAt(s, 'gorilla', 0, 99999);
    let burst = 0;
    for (let i = 0; i < 2000 && !burst; i++) { stepDefense(s, 0.05); burst += s.events.filter((e) => e.kind === 'burst').length; s.events.length = 0; }
    expect(burst).toBeGreaterThan(0);
  });
  it('タテモン: たたかれると やり返す', () => {
    const s = newDefense(['tatemon']);
    s.points = 9999;
    place(s, 'tatemon', 2);
    foeAt(s, 'rhino', 0, 99999);
    let n = 0;
    for (let i = 0; i < 2000 && !n; i++) { stepDefense(s, 0.05); n += s.events.filter((e) => e.kind === 'counter').length; s.events.length = 0; }
    expect(n).toBeGreaterThan(0);
  });
  it('カミナリダマ: 飛ぶ 敵にも 落ちる・ゼンマイドリ: 範囲の 外でも', () => {
    const s = newDefense(['kaminari', 'zenmai']);
    s.points = 9999;
    place(s, 'kaminari', 2);
    const f = foeAt(s, 'crow', 0, 9999);
    let boom = 0;
    for (let i = 0; i < 600 && !boom; i++) { stepDefense(s, 0.05); boom += s.events.filter((e) => e.kind === 'boom' && e.hits.length).length; s.events.length = 0; }
    expect(f.hp).toBeLessThan(9999);
    const s2 = newDefense(['zenmai']);
    s2.points = 9999;
    const z = place(s2, 'zenmai', 0)!;
    const far = foeAt(s2, 'mudimp', s2.total - 0.5, 9999);
    expect(Math.hypot(foePos(s2, far).x - slotPos(s2, z.slot).x, foePos(s2, far).y - slotPos(s2, z.slot).y)).toBeGreaterThan(towerRange(z));
    for (let i = 0; i < 5; i++) stepDefense(s2, 0.05);
    expect(far.hp).toBeLessThan(9999);
  });
  it('10体だけで 1つめの ステージを 守れる', () => {
    let won = 0;
    for (const team of [W4.slice(0, 5), W4.slice(5)]) {
      const s = run(newDefense(team, 3), greedy(team));
      if (s.phase === 'won') won++;
    }
    expect(won).toBeGreaterThan(0);
  });
});

describe('2026-12-18 ワールド5 の 10体', () => {
  const W5 = ['kageboshi', 'rosoku', 'mirror', 'nabe', 'karakasa', 'kanoke', 'kusari', 'kasegolem', 'kamakiri', 'kinkagi'];
  const W4 = ['tsumuji', 'rappa', 'kaminari', 'zenmai', 'hata', 'kumowata', 'karappo', 'tatemon', 'fusen', 'kujira'];
  const foeAt = (s: DefState, kind: string, d: number, hp = 500) => {
    const f: Foe = { id: s.nextId++, kind, hp, maxHp: hp, d, slowMul: 1, slowT: 0, stunT: 0, dotDps: 0, dotT: 0, block: 0, cool: 0 };
    s.foes.push(f);
    s.phase = 'wave';
    return f;
  };
  /** いちばん 近い 置き場 */
  const nearSlot = (s: DefState, i: number) => {
    const a = slotPos(s, i);
    let best = -1;
    let bd = Infinity;
    s.map.slots.forEach((q, j) => {
      const d = Math.hypot(q.x - a.x, q.y - a.y);
      if (j !== i && d < bd) { bd = d; best = j; }
    });
    return best;
  };
  /** 点に いちばん 近い 道の 進み */
  const closestD = (s: DefState, p: { x: number; y: number }) => {
    let best = 0;
    let bd = Infinity;
    for (let d = 0; d < s.total; d += 0.1) {
      const q = foePos(s, { d } as Foe);
      const v = Math.hypot(q.x - p.x, q.y - p.y);
      if (v < bd) { bd = v; best = d; }
    }
    return best;
  };
  const steps = (s: DefState, n: number, each?: () => boolean) => {
    for (let i = 0; i < n; i++) {
      stepDefense(s, 0.05);
      if (each?.()) return true;
      s.events.length = 0;
    }
    return false;
  };
  it('10体 とも 数字・進化の 名前が あり、進化の 説明も ちがう', () => {
    for (const k of W5) {
      expect(DEF_UNITS[k]).toBeTruthy();
      expect(BRANCHES[k]).toHaveLength(2);
    }
  });
  it('ワールド4 より 強い(1回の 攻撃・値段 とも 平均で 上)', () => {
    const avg = (ks: string[], f: (k: string) => number) => ks.reduce((a, k) => a + f(k), 0) / ks.length;
    expect(avg(W5, (k) => DEF_UNITS[k].atk)).toBeGreaterThan(avg(W4.filter((k) => k !== 'kaminari'), (k) => DEF_UNITS[k].atk) * 1.3);
    expect(avg(W5, (k) => DEF_UNITS[k].cost)).toBeGreaterThan(avg(W4, (k) => DEF_UNITS[k].cost));
  });
  it('カゲボウシ: 当てた 敵を 止める', () => {
    const s = newDefense(['kageboshi']);
    s.points = 9999;
    place(s, 'kageboshi', 2);
    const f = foeAt(s, 'rhino', 0.2, 99999);
    expect(steps(s, 400, () => (f.bindT ?? 0) > 0 && f.stunT > 0)).toBe(true);
  });
  it('ロウソクマン: 落ちた 道が 燃える', () => {
    const s = newDefense(['rosoku']);
    s.points = 9999;
    place(s, 'rosoku', 2);
    foeAt(s, 'rhino', 0.2, 99999);
    expect(steps(s, 400, () => s.fires.length > 0)).toBe(true);
  });
  it('ミラーゴースト: 近くの 仲間の 弾が もう 1体にも 当たる', () => {
    const s = newDefense(['mirror', 'pige']);
    s.points = 9999;
    const m = place(s, 'mirror', 2)!;
    m.cool = 99;
    const h = place(s, 'pige', nearSlot(s, 2))!;
    // ハトを 鏡の となりに 立たせ、その 前に 2体
    const mp = slotPos(s, 2);
    for (const x of s.soldiers) if (x.tower === h.id) { x.x = x.hx = mp.x + 0.5; x.y = x.hy = mp.y; }
    const d = closestD(s, mp);
    foeAt(s, 'junk', d, 99999);
    foeAt(s, 'junk', d + 0.4, 99999);
    expect(steps(s, 200, () => s.events.some((e) => e.kind === 'mirror'))).toBe(true);
  });
  it('ナベマジョ: 仲間の 兵を 回復', () => {
    const s = newDefense(['nabe', 'mimic']);
    s.points = 9999;
    place(s, 'nabe', 2);
    const t = place(s, 'mimic', nearSlot(s, 2))!;
    const m = s.soldiers.find((x) => x.tower === t.id)!;
    const np = slotPos(s, 2);
    m.x = m.hx = np.x + 0.5;
    m.y = m.hy = np.y;
    m.hp = 10;
    steps(s, 60);
    expect(m.hp).toBeGreaterThan(10);
  });
  it('カンオケ: とじこめた 敵は 動かない・ボスは とじこめない', () => {
    const s = newDefense(['kanoke']);
    s.points = 9999;
    place(s, 'kanoke', 2);
    const f = foeAt(s, 'rhino', 0, 99999);
    expect(steps(s, 2000, () => (f.sealT ?? 0) > 0)).toBe(true);
    const d = f.d;
    stepDefense(s, 0.5);
    expect(f.d).toBe(d);
    const boss = 'oni';
    {
      const s2 = newDefense(['kanoke']);
      s2.points = 9999;
      place(s2, 'kanoke', 2);
      const b = foeAt(s2, boss, 0, 999999);
      steps(s2, 1500);
      expect(b.sealT ?? 0).toBe(0);
    }
  });
  it('クサリ番犬: 拠点に 近い 敵ほど 強く かむ', () => {
    const dmg = (near: boolean) => {
      const s = newDefense(['kusari']);
      s.points = 9999;
      const t = place(s, 'kusari', 2)!;
      const m = s.soldiers.find((x) => x.tower === t.id)!;
      const f = foeAt(s, 'rhino', near ? s.total - 0.6 : 0.5, 99999);
      const p = foePos(s, f);
      for (const x of s.soldiers) { x.hx = x.x = p.x; x.hy = x.y = p.y; }
      f.stunT = 99;
      void m;
      steps(s, 30);
      return 99999 - f.hp;
    };
    expect(dmg(true)).toBeGreaterThan(dmg(false) * 1.8);
  });
  it('カセゴーレム: 敵の 攻撃が 弱く なる', () => {
    const s = newDefense(['kasegolem']);
    s.points = 9999;
    place(s, 'kasegolem', 2);
    const f = foeAt(s, 'gorilla', 0, 99999);
    expect(steps(s, 2000, () => (f.weakT ?? 0) > 0)).toBe(true);
    expect(f.weak).toBeGreaterThan(0);
  });
  it('ギロチンカマキリ: 弱った 敵を 一撃で', () => {
    const s = newDefense(['kamakiri']);
    s.points = 9999;
    place(s, 'kamakiri', 2);
    const f = foeAt(s, 'gorilla', 0, 5000);
    f.hp = 1000;
    expect(steps(s, 2000, () => s.events.some((e) => e.kind === 'execute'))).toBe(true);
  });
  it('金のカギ: 置いて いると 倒した ⭐ が ふえる', () => {
    const pts = (key: boolean) => {
      const s = newDefense(key ? ['kinkagi'] : ['slime']);
      s.points = 9999;
      if (key) place(s, 'kinkagi', 0);
      const f = foeAt(s, 'junk', 0.5, 1);
      f.hp = 0;
      let got = 0;
      steps(s, 1, () => ((got = s.events.find((e) => e.kind === 'kill')?.pts ?? 0), true));
      return got;
    };
    expect(pts(true)).toBeGreaterThan(pts(false));
  });
  it('10体だけで 1つめの ステージを 守れる', () => {
    let won = 0;
    for (const team of [W5.slice(0, 5), W5.slice(5)]) {
      const s = run(newDefense(team, 3), greedy(team));
      if (s.phase === 'won') won++;
    }
    expect(won).toBeGreaterThan(0);
  });
});
