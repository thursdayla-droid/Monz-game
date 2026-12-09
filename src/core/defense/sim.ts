/**
 * MONZ DEFENSE の 計算(2026-12-09 企画者の 企画書)。画面(Phaser・DOM)には 依存しない。乱数は 種から(mulberry32)。
 * 地図は マス(1マス = 1)。敵は 道(折れ線)の 上を 進む。数字は ぜんぶ【仮】。
 */
import { mulberry32, type Rng } from '../rng';
import { DEF_MAX_LV, DEF_UNITS, lvAtk, lvRange, upgradeCost, type DefUnit } from './units';

export interface Pt {
  x: number;
  y: number;
}

/** ステージ(今は 路地裏 だけ) */
export interface DefMap {
  id: string;
  name: string;
  w: number;
  h: number;
  /** 道(折れ線。さいごが 拠点) */
  path: Pt[];
  /** モンスターを 置ける 場所(マスの まん中) */
  slots: Pt[];
}

const c = (x: number, y: number): Pt => ({ x: x + 0.5, y: y + 0.5 });
/** 路地裏: 基本の 一本道(企画書)。16×9 マス。左上から 入って 右下の 拠点へ */
export const ALLEY_MAP: DefMap = {
  id: 'alley',
  name: '路地裏',
  w: 16,
  h: 9,
  path: [{ x: -0.8, y: 1.5 }, c(12, 1), c(12, 4), c(2, 4), c(2, 7), c(15, 7)],
  slots: [c(6, 0), c(10, 0), c(4, 2), c(7, 2), c(10, 2), c(13, 2), c(4, 3), c(7, 3), c(10, 3), c(13, 3), c(1, 5), c(5, 5), c(8, 5), c(11, 5), c(4, 6), c(7, 6), c(10, 6), c(13, 6), c(5, 8), c(9, 8), c(13, 8)],
};

/** 敵(冒険の 路地裏の 雑魚とボス)。hp・速さ(マス/秒)・防御(0〜1 の へらす 割合)・飛ぶ・倒した ポイント・拠点へ 入った 時の ダメージ */
export interface DefFoe {
  hp: number;
  speed: number;
  armor: number;
  fly?: boolean;
  pts: number;
  leak: number;
  boss?: boolean;
}
export const DEF_FOES: Readonly<Record<string, DefFoe>> = {
  slime: { hp: 30, speed: 1.0, armor: 0, pts: 5, leak: 1 },
  ratz: { hp: 20, speed: 1.8, armor: 0, pts: 5, leak: 1 },
  pige: { hp: 26, speed: 1.3, armor: 0, fly: true, pts: 6, leak: 1 },
  batz: { hp: 22, speed: 1.6, armor: 0, fly: true, pts: 6, leak: 1 },
  ghost: { hp: 40, speed: 1.0, armor: 0.2, fly: true, pts: 8, leak: 1 },
  spider: { hp: 45, speed: 1.2, armor: 0.1, pts: 8, leak: 1 },
  skele: { hp: 60, speed: 1.0, armor: 0.3, pts: 10, leak: 1 },
  mimic: { hp: 90, speed: 0.8, armor: 0.3, pts: 12, leak: 2 },
  golem: { hp: 180, speed: 0.6, armor: 0.5, pts: 20, leak: 2 },
  troll: { hp: 2200, speed: 0.42, armor: 0.4, pts: 100, leak: 10, boss: true },
};

/** WAVE の 中身: [敵, 数, 間(秒)]。グループは じゅんばんに 出る */
export type WaveDef = [kind: string, n: number, gap: number][];
export const ALLEY_WAVES: readonly WaveDef[] = [
  [['slime', 8, 1.0]],
  [['slime', 6, 0.9], ['ratz', 6, 0.7]],
  [['ratz', 8, 0.6], ['pige', 6, 0.9]],
  [['spider', 6, 1.0], ['slime', 10, 0.6]],
  [['batz', 8, 0.7], ['ghost', 5, 1.0]],
  [['skele', 8, 0.9], ['ratz', 10, 0.5]],
  [['mimic', 5, 1.4], ['spider', 8, 0.8]],
  [['golem', 4, 2.0], ['ghost', 6, 0.9], ['batz', 8, 0.6]],
  [['golem', 6, 1.6], ['skele', 10, 0.7], ['mimic', 4, 1.2]],
  // さいごは ボス(企画書「最終 WAVE には ボス」)。ALLEY TROLL【仮】
  [['slime', 10, 0.5], ['troll', 1, 2.0], ['skele', 8, 0.9]],
];
/** WAVE が 進むと 敵の HP が ふえる */
export const waveHp = (wave: number) => 1 + 0.12 * (wave - 1);

export const START_POINTS = 150;
export const WAVE_BONUS = 30;
export const BASE_HP = 20;
/** 次の WAVE まで(秒。はじめの WAVE は ボタンを 押すまで 待つ) */
export const WAVE_GAP = 6;

export interface Tower {
  id: number;
  kind: string;
  slot: number;
  lv: number;
  /** 使った ポイント(売る 時に 半分 もどる) */
  spent: number;
  cool: number;
}
export interface Foe {
  id: number;
  kind: string;
  hp: number;
  maxHp: number;
  /** 道の 上の 進んだ 長さ */
  d: number;
  slowMul: number;
  slowT: number;
  stunT: number;
  dotDps: number;
  dotT: number;
}
export type DefEvent =
  | { kind: 'shot'; tower: number; unit: string; attack: DefUnit['attack']; from: Pt; to: Pt; hits: Pt[] }
  | { kind: 'kill'; foe: string; at: Pt; pts: number }
  | { kind: 'leak'; foe: string; dmg: number }
  | { kind: 'wave'; wave: number }
  | { kind: 'waveClear'; wave: number; bonus: number }
  | { kind: 'won' }
  | { kind: 'lost' };

export interface DefState {
  map: DefMap;
  waves: readonly WaveDef[];
  team: string[];
  points: number;
  baseHp: number;
  /** 今の WAVE(0 = まだ 始めて いない) */
  wave: number;
  phase: 'ready' | 'wave' | 'won' | 'lost';
  /** 次の WAVE までの 秒(ready の 時。Infinity = ボタン 待ち) */
  wait: number;
  towers: Tower[];
  foes: Foe[];
  /** これから 出す 敵 [種類, 出る までの 秒] */
  queue: { kind: string; at: number }[];
  t: number;
  nextId: number;
  rng: Rng;
  events: DefEvent[];
  kills: number;
  /** 道の 長さ(区間ごとの 足し算) */
  segLen: number[];
  total: number;
}

export function newDefense(team: string[], seed = 1, map: DefMap = ALLEY_MAP, waves: readonly WaveDef[] = ALLEY_WAVES): DefState {
  const segLen = map.path.slice(1).map((p, i) => Math.hypot(p.x - map.path[i].x, p.y - map.path[i].y));
  return {
    map,
    waves,
    team: team.filter((k) => DEF_UNITS[k]).slice(0, 6),
    points: START_POINTS,
    baseHp: BASE_HP,
    wave: 0,
    phase: 'ready',
    wait: Infinity,
    towers: [],
    foes: [],
    queue: [],
    t: 0,
    nextId: 1,
    rng: mulberry32(seed),
    events: [],
    kills: 0,
    segLen,
    total: segLen.reduce((a, b) => a + b, 0),
  };
}

/** 道の 上の 場所 */
export function pathAt(s: DefState, d: number): Pt {
  const P = s.map.path;
  let rest = Math.max(0, d);
  for (let i = 0; i < s.segLen.length; i++) {
    if (rest <= s.segLen[i] || i === s.segLen.length - 1) {
      const f = s.segLen[i] ? Math.min(1, rest / s.segLen[i]) : 0;
      return { x: P[i].x + (P[i + 1].x - P[i].x) * f, y: P[i].y + (P[i + 1].y - P[i].y) * f };
    }
    rest -= s.segLen[i];
  }
  return P[P.length - 1];
}
export const foePos = (s: DefState, f: Foe) => pathAt(s, f.d);
export const slotPos = (s: DefState, slot: number) => s.map.slots[slot];

/** 置く(ポイントが 足りない・編成に いない・場所が うまって いる 時は null) */
export function place(s: DefState, kind: string, slot: number): Tower | null {
  const u = DEF_UNITS[kind];
  if (!u || !s.team.includes(kind) || s.phase === 'won' || s.phase === 'lost') return null;
  if (slot < 0 || slot >= s.map.slots.length || s.towers.some((t) => t.slot === slot) || s.points < u.cost) return null;
  s.points -= u.cost;
  const t: Tower = { id: s.nextId++, kind, slot, lv: 1, spent: u.cost, cool: 0 };
  s.towers.push(t);
  return t;
}

/** バトル中の 強化(Lv.1〜5。バトルが 終わると もどる) */
export function upgrade(s: DefState, towerId: number): boolean {
  const t = s.towers.find((x) => x.id === towerId);
  if (!t || t.lv >= DEF_MAX_LV) return false;
  const cost = upgradeCost(t.kind, t.lv);
  if (s.points < cost) return false;
  s.points -= cost;
  t.spent += cost;
  t.lv++;
  return true;
}

/** 売る(使った ポイントの 半分 もどる) */
export function sell(s: DefState, towerId: number): boolean {
  const i = s.towers.findIndex((x) => x.id === towerId);
  if (i < 0) return false;
  s.points += Math.floor(s.towers[i].spent / 2);
  s.towers.splice(i, 1);
  return true;
}

/** 次の WAVE を 始める(ready の 時だけ) */
export function startWave(s: DefState): boolean {
  if (s.phase !== 'ready' || s.wave >= s.waves.length) return false;
  s.wave++;
  s.phase = 'wave';
  let at = 0;
  for (const [kind, n, gap] of s.waves[s.wave - 1]) {
    for (let i = 0; i < n; i++) {
      s.queue.push({ kind, at });
      at += gap;
    }
    at += 1.5;
  }
  s.events.push({ kind: 'wave', wave: s.wave });
  return true;
}

export const towerRange = (t: Tower) => DEF_UNITS[t.kind].range * lvRange(t.lv);

/** 真珠姫 などの 強化(いちばん 強い 1つ。重ならない) */
function buffOf(s: DefState, t: Tower): number {
  const p = slotPos(s, t.slot);
  let m = 1;
  for (const o of s.towers) {
    const u = DEF_UNITS[o.kind];
    if (o === t || u.attack !== 'buff' || !u.buff) continue;
    const q = slotPos(s, o.slot);
    if (Math.hypot(p.x - q.x, p.y - q.y) <= towerRange(o)) m = Math.max(m, u.buff + 0.05 * (o.lv - 1));
  }
  return m;
}

function hurt(s: DefState, f: Foe, u: DefUnit, dmg: number): void {
  const spec = DEF_FOES[f.kind];
  let v = dmg * (spec.fly && u.antiAir ? u.antiAir : 1);
  v *= 1 - spec.armor * (1 - (u.pierce ?? 0));
  f.hp -= v;
  if (u.slow) {
    f.slowMul = Math.min(f.slowMul < 1 && f.slowT > 0 ? f.slowMul : 1, u.slow.mul);
    f.slowT = Math.max(f.slowT, u.slow.sec);
  }
  if (u.stun && !spec.boss && s.rng() < u.stun.p) f.stunT = Math.max(f.stunT, u.stun.sec);
  if (u.stun && spec.boss && s.rng() < u.stun.p * 0.3) f.stunT = Math.max(f.stunT, u.stun.sec * 0.5); // ボスは 止まりにくい
  if (u.dot) {
    f.dotDps = Math.max(f.dotT > 0 ? f.dotDps : 0, u.dot.dps);
    f.dotT = Math.max(f.dotT, u.dot.sec);
  }
}

function fire(s: DefState, t: Tower): boolean {
  const u = DEF_UNITS[t.kind];
  if (u.attack === 'buff') return false;
  const p = slotPos(s, t.slot);
  const R = towerRange(t);
  const near = s.foes.filter((f) => f.hp > 0 && Math.hypot(foePos(s, f).x - p.x, foePos(s, f).y - p.y) <= R);
  if (!near.length) return false;
  // いちばん 進んで いる 敵を ねらう
  const target = near.reduce((a, b) => (b.d > a.d ? b : a));
  const tp = foePos(s, target);
  const dmg = u.atk * lvAtk(t.lv) * buffOf(s, t);
  let hit: Foe[] = [target];
  if (u.attack === 'nova') hit = near;
  else if (u.attack === 'circle') hit = s.foes.filter((f) => f.hp > 0 && Math.hypot(foePos(s, f).x - tp.x, foePos(s, f).y - tp.y) <= (u.area ?? 1));
  else if (u.attack === 'fan') {
    const a0 = Math.atan2(tp.y - p.y, tp.x - p.x);
    hit = near.filter((f) => {
      const q = foePos(s, f);
      const da = Math.abs(((Math.atan2(q.y - p.y, q.x - p.x) - a0 + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
      return da <= Math.PI / 4;
    });
  } else if (u.attack === 'line') {
    const dx = tp.x - p.x;
    const dy = tp.y - p.y;
    const L = Math.hypot(dx, dy) || 1;
    const far = R * 1.6;
    hit = s.foes.filter((f) => {
      if (f.hp <= 0) return false;
      const q = foePos(s, f);
      const along = ((q.x - p.x) * dx + (q.y - p.y) * dy) / L;
      const side = Math.abs((q.x - p.x) * dy - (q.y - p.y) * dx) / L;
      return along >= 0 && along <= far && side <= 0.45;
    });
  } else if (u.attack === 'chain') {
    hit = [target];
    let cur = target;
    for (let i = 0; i < (u.chain ?? 2); i++) {
      const cp = foePos(s, cur);
      const nx = s.foes.filter((f) => f.hp > 0 && !hit.includes(f) && Math.hypot(foePos(s, f).x - cp.x, foePos(s, f).y - cp.y) <= (u.area ?? 1.5));
      if (!nx.length) break;
      cur = nx.reduce((a, b) => (Math.hypot(foePos(s, a).x - cp.x, foePos(s, a).y - cp.y) <= Math.hypot(foePos(s, b).x - cp.x, foePos(s, b).y - cp.y) ? a : b));
      hit.push(cur);
    }
  }
  const pts = hit.map((f) => foePos(s, f));
  hit.forEach((f, i) => hurt(s, f, u, u.attack === 'chain' ? dmg * 0.8 ** i : dmg));
  s.events.push({ kind: 'shot', tower: t.id, unit: t.kind, attack: u.attack, from: p, to: tp, hits: pts });
  return true;
}

/** dt 秒 進める */
export function stepDefense(s: DefState, dt: number): void {
  if (s.phase === 'won' || s.phase === 'lost') return;
  s.t += dt;
  if (s.phase === 'ready') {
    if (s.wait !== Infinity) {
      s.wait -= dt;
      if (s.wait <= 0) startWave(s);
    }
  }
  // 敵を 出す
  if (s.phase === 'wave') {
    for (const q of s.queue) q.at -= dt;
    while (s.queue.length && s.queue[0].at <= 0) {
      const q = s.queue.shift()!;
      const spec = DEF_FOES[q.kind];
      const hp = Math.round(spec.hp * waveHp(s.wave));
      s.foes.push({ id: s.nextId++, kind: q.kind, hp, maxHp: hp, d: 0, slowMul: 1, slowT: 0, stunT: 0, dotDps: 0, dotT: 0 });
    }
  }
  // 敵が 進む・毒
  for (const f of s.foes) {
    const spec = DEF_FOES[f.kind];
    if (f.dotT > 0) {
      f.hp -= f.dotDps * dt;
      f.dotT -= dt;
    }
    if (f.slowT > 0) f.slowT -= dt;
    if (f.stunT > 0) {
      f.stunT -= dt;
      continue;
    }
    f.d += spec.speed * (f.slowT > 0 ? f.slowMul : 1) * dt;
  }
  // モンスターの 攻撃
  for (const t of s.towers) {
    t.cool -= dt;
    if (t.cool <= 0 && fire(s, t)) t.cool = DEF_UNITS[t.kind].every;
  }
  // 倒れた・拠点に 入った
  for (const f of s.foes) {
    const spec = DEF_FOES[f.kind];
    if (f.hp <= 0) {
      s.points += spec.pts;
      s.kills++;
      s.events.push({ kind: 'kill', foe: f.kind, at: foePos(s, f), pts: spec.pts });
    } else if (f.d >= s.total) {
      s.baseHp = Math.max(0, s.baseHp - spec.leak);
      s.events.push({ kind: 'leak', foe: f.kind, dmg: spec.leak });
    }
  }
  s.foes = s.foes.filter((f) => f.hp > 0 && f.d < s.total);
  if (s.baseHp <= 0) {
    s.phase = 'lost';
    s.events.push({ kind: 'lost' });
    return;
  }
  if (s.phase === 'wave' && !s.queue.length && !s.foes.length) {
    s.points += WAVE_BONUS;
    s.events.push({ kind: 'waveClear', wave: s.wave, bonus: WAVE_BONUS });
    if (s.wave >= s.waves.length) {
      s.phase = 'won';
      s.events.push({ kind: 'won' });
    } else {
      s.phase = 'ready';
      s.wait = WAVE_GAP;
    }
  }
}

/** クリアの ごほうび(冒険の コイン。はじめて 3,000・2回め から 500)【仮】 */
export const defReward = (clearsBefore: number) => (clearsBefore > 0 ? 500 : 3000);
