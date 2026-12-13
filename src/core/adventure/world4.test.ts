import { describe, expect, it } from 'vitest';
import { BOSS_AT, BOSS_PAIR, FLOOR_MOBS, MOB_KINDS, TWIN, newAdventure, stepAdventure, type AdvState, type Actor, type MobKind } from './sim';

const ST = { hp: 60, power: 60, tough: 60, speed: 50, tech: 50 };
const idle = { mx: 0, mz: 0, attack: false };
const W4: MobKind[] = ['kumowata', 'tsumuji', 'karappo', 'rappa', 'kaminari', 'tatemon', 'fusen', 'zenmai', 'hata'];
const go = (s: AdvState, sec: number, inp = idle) => {
  for (let t = 0; t < sec; t += 1 / 30) stepAdventure(s, inp, 1 / 30);
};
/** 1体 だけに して 自分の そばに おく */
const solo = (s: AdvState, kind: MobKind, dx: number): Actor => {
  const m = s.mobs.find((o) => o.mobKind === kind)!;
  const i = s.mobs.indexOf(m);
  s.mobs = [m];
  s.mobRoom = [s.mobRoom[i]];
  s.puzzles = [];
  m.x = s.player.x + dx;
  m.z = s.player.z;
  return m;
};
const stage = (lv: number) => newAdventure(7, ST, lv);

describe('ワールド4 天空の城 の 敵(2026-12-13)', () => {
  it('ステージ 31〜40 は ワールド4 の 敵 だけ', () => {
    for (let lv = 31; lv <= 40; lv++) {
      for (const k of FLOOR_MOBS[lv]) expect(W4).toContain(k);
      const s = stage(lv);
      for (const m of s.mobs) expect([...W4, 'kujira', 'garg_r', 'garg_b', 'raiwashi']).toContain(m.mobKind);
    }
  });
  it('35 は ツインガーゴイル 2体・40 は 雷の大ワシ', () => {
    expect(BOSS_AT[35]).toBe('garg_r');
    expect(BOSS_PAIR[35]).toBe('garg_b');
    expect(BOSS_AT[40]).toBe('raiwashi');
    const s = stage(35);
    expect(s.mobs.filter((m) => TWIN.kinds.includes(m.mobKind as MobKind)).length).toBe(2);
    expect(stage(40).mobs.filter((m) => m.mobKind === 'raiwashi').length).toBe(1);
  });
  it('ツインガーゴイル: 片方は 石(攻撃が 効かない)・交代する・片方が 倒れると もう 片方が 怒る', () => {
    const s = stage(35);
    const [r, b] = TWIN.kinds.map((k) => s.mobs.find((m) => m.mobKind === k)!);
    s.mobs = [r, b];
    s.mobRoom = [0, 0];
    s.puzzles = [];
    s.player.hp = s.player.maxHp = 1e9;
    r.x = s.player.x + 6;
    r.z = s.player.z;
    b.x = s.player.x - 6;
    b.z = s.player.z;
    r.awake = b.awake = true;
    s.t = 0.5;
    go(s, 0.2);
    expect(r.stone).toBeFalsy();
    expect(b.stone).toBe(true);
    s.t = TWIN.swap + 0.5;
    go(s, 0.2);
    expect(r.stone).toBe(true);
    expect(b.stone).toBeFalsy();
    // 石の 間は 攻撃が 効かない
    const hp = r.hp;
    s.player.x = r.x - 1.6;
    s.player.face = 0;
    go(s, 1, { ...idle, attack: true });
    expect(r.hp).toBe(hp);
    // 青を 倒すと 赤は ずっと 動く・怒る
    b.hp = 1;
    s.player.x = b.x + 1.6;
    s.player.z = b.z;
    for (let i = 0; i < 90 && b.act !== 'dead'; i++) stepAdventure(s, { mx: -0.01, mz: 0, attack: true }, 1 / 30);
    expect(b.act).toBe('dead');
    go(s, 0.2);
    expect(r.stone).toBe(false);
    expect(r.rage).toBe(true);
  });
  it('タテモン: 前からは 効きにくい・うしろからは よく 効く', () => {
    const hit = (front: boolean) => {
      const s = stage(37);
      const m = solo(s, 'tatemon', front ? 1.6 : -1.6);
      m.awake = true;
      m.face = Math.PI; // 左を 向く(前 = 右から 打つ・うしろ = 左から 打つ)
      m.coolUntil = 1e9;
      m.maxHp = m.hp = 1e6;
      m.tough = 0;
      s.player.atk = 500;
      s.player.face = front ? 0 : Math.PI;
      for (let i = 0; i < 20; i++) stepAdventure(s, { mx: front ? 0.01 : -0.01, mz: 0, attack: true }, 1 / 30);
      return 1e6 - m.hp;
    };
    const f = hit(true);
    const b = hit(false);
    expect(b).toBeGreaterThan(0);
    expect(f).toBeLessThan(b * 0.4);
  });
  it('ツムジ: 近くに いると 吸いよせられる', () => {
    const s = stage(32);
    const m = solo(s, 'tsumuji', 4);
    m.awake = true;
    m.coolUntil = 1e9;
    const x0 = s.player.x;
    go(s, 1);
    expect(s.player.x).toBeGreaterThan(x0 + 0.3);
  });
  it('ハタオバケ: 当たると 動けない・フーセンブタ: 倒すと 破裂して 当たる', () => {
    const s = stage(34);
    const m = solo(s, 'hata', 1.4);
    m.awake = true;
    s.player.hp = s.player.maxHp = 1e9;
    let rooted = false;
    for (let i = 0; i < 120 && !rooted; i++) {
      stepAdventure(s, idle, 1 / 30);
      rooted = (s.player.rootUntil ?? 0) > s.t;
    }
    expect(rooted).toBe(true);
    const s2 = stage(33);
    const f = solo(s2, 'fusen', 1.5);
    f.awake = true;
    f.coolUntil = 1e9;
    f.hp = 1;
    s2.player.face = 0;
    s2.player.hp = s2.player.maxHp = 1e9;
    for (let i = 0; i < 60 && f.act !== 'dead'; i++) stepAdventure(s2, { mx: 0.01, mz: 0, attack: true }, 1 / 30);
    expect(f.act).toBe('dead');
    expect(s2.player.hp).toBeLessThan(1e9);
  });
  it('数字: ワールド4 の 敵は ぜんぶ ある・ボスは ボス', () => {
    for (const k of [...W4, 'kujira'] as MobKind[]) expect(MOB_KINDS[k].style).not.toBe('boss');
    for (const k of ['garg_r', 'garg_b', 'raiwashi'] as MobKind[]) expect(MOB_KINDS[k].style).toBe('boss');
  });
});
