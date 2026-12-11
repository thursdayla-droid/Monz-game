/**
 * MONZ DEFENSE の 攻撃の 演出(2026-12-10 企画者「攻撃の エフェクトや 種類は かっこよく 楽しくね」)。
 * モンスターごとに ちがう 弾・当たった 時の 絵。絵は 冒険の 攻撃の 絵(assets/adventure/shot_*・fx_*)を 使う。
 * 計算(当たり・ダメージ)は src/core/defense/sim.ts。ここは 見た目 だけ。
 */
import type { Pt } from '../core/defense/sim';
import { DEF_UNITS } from '../core/defense/units';

export interface Fx {
  t: number;
  max: number;
  draw: (ctx: CanvasRenderingContext2D, k: number) => void;
  /** 終わった 時(弾が 当たった 時の 演出 など) */
  end?: () => void;
}
export interface FxCtx {
  push: (f: Fx) => void;
  X: (p: Pt) => number;
  Y: (p: Pt) => number;
  tile: () => number;
  im: (file: string) => HTMLImageElement | undefined;
  /** 画面を ゆらす */
  shake: (sec: number, mag: number) => void;
}

const A = (n: string) => `assets/adventure/${n}.webp`;
/** 演出で 使う 絵(はじめに 読んで おく) */
export const FX_ART = ['shot_feather', 'shot_wisp', 'shot_web', 'shot_fire', 'shot_goo', 'shot_water', 'shot_thunder', 'shot_spore', 'shot_poison', 'shot_light', 'shot_bone', 'shot_dark', 'fx_bite', 'fx_claw', 'fx_crack', 'fx_powder', 'fx_smoke', 'fx_sound'].map(A);

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
/** 体の まん中あたり(足もと から 少し 上) */
const BODY = 0.38;

/** 絵を 回して 描く(高さ size) */
function spr(c: CanvasRenderingContext2D, g: HTMLImageElement, x: number, y: number, size: number, rot: number, alpha = 1, sx = 1) {
  const w = (size * g.naturalWidth) / g.naturalHeight;
  c.save();
  c.globalAlpha = Math.max(0, Math.min(1, alpha));
  c.translate(x, y);
  c.rotate(rot);
  c.scale(sx, 1);
  c.drawImage(g, -w / 2, -size / 2, w, size);
  c.restore();
}

/** 星形の 光(当たった 所) */
function spark(f: FxCtx, at: Pt, col: string, size = 0.5, dur = 0.22) {
  const rot = rnd(0, Math.PI);
  f.push({
    t: 0,
    max: dur,
    draw: (c, k) => {
      const t = f.tile();
      const x = f.X(at);
      const y = f.Y(at) - t * BODY;
      const r = t * size * (0.4 + k * 0.8);
      c.save();
      c.globalAlpha = 1 - k;
      c.translate(x, y);
      c.rotate(rot);
      c.fillStyle = col;
      c.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const rr = i % 2 ? r * 0.3 : r;
        c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      c.closePath();
      c.fill();
      c.fillStyle = '#ffffff';
      c.beginPath();
      c.arc(0, 0, r * 0.25, 0, Math.PI * 2);
      c.fill();
      c.restore();
    },
  });
}

/** つぶが 飛びちる */
function burst(f: FxCtx, at: Pt, cols: string[], n = 8, speed = 1.2, dur = 0.45, size = 0.07, up = 0) {
  const ps = Array.from({ length: n }, () => {
    const a = rnd(0, Math.PI * 2);
    const v = rnd(0.4, 1) * speed;
    return { vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.7 - up, col: cols[Math.floor(Math.random() * cols.length)], r: rnd(0.6, 1.2) };
  });
  f.push({
    t: 0,
    max: dur,
    draw: (c, k) => {
      const t = f.tile();
      const x0 = f.X(at);
      const y0 = f.Y(at) - t * BODY;
      c.globalAlpha = 1 - k;
      for (const p of ps) {
        c.fillStyle = p.col;
        c.beginPath();
        c.arc(x0 + p.vx * k * t, y0 + p.vy * k * t + k * k * t * 0.6, t * size * p.r * (1 - k * 0.5), 0, Math.PI * 2);
        c.fill();
      }
      c.globalAlpha = 1;
    },
  });
}

/** 絵が ぽんっと 出て 消える */
function pop(f: FxCtx, file: string, at: Pt, size: number, dur = 0.3, rot = 0, grow = 0.5, lift = BODY) {
  f.push({
    t: 0,
    max: dur,
    draw: (c, k) => {
      const g = f.im(file);
      if (!g) return;
      const t = f.tile();
      const s = k < 0.25 ? 0.6 + (k / 0.25) * 0.5 : 1.1 + (k - 0.25) * grow;
      spr(c, g, f.X(at), f.Y(at) - t * lift, t * size * s, rot, k < 0.6 ? 1 : (1 - k) / 0.4);
    },
  });
}

/** 輪が 広がる */
function ring(f: FxCtx, at: Pt, r0: number, r1: number, col: string, dur = 0.3, w = 4, lift = 0) {
  f.push({
    t: 0,
    max: dur,
    draw: (c, k) => {
      const t = f.tile();
      c.globalAlpha = 1 - k;
      c.strokeStyle = col;
      c.lineWidth = w * (1 - k * 0.5);
      c.beginPath();
      c.ellipse(f.X(at), f.Y(at) - t * lift, t * (r0 + (r1 - r0) * k), t * (r0 + (r1 - r0) * k) * 0.55, 0, 0, Math.PI * 2);
      c.stroke();
      c.globalAlpha = 1;
    },
  });
}

/** 三日月の 斬撃 */
function slash(f: FxCtx, at: Pt, col: string, size = 0.55, dur = 0.2, flip = Math.random() < 0.5) {
  const rot = rnd(-0.5, 0.5);
  f.push({
    t: 0,
    max: dur,
    draw: (c, k) => {
      const t = f.tile();
      const r = t * size;
      c.save();
      c.translate(f.X(at), f.Y(at) - t * BODY);
      c.rotate(rot);
      if (flip) c.scale(-1, 1);
      c.globalAlpha = 1 - k * k;
      const a0 = -2.6 + k * 1.6;
      const a1 = a0 + 1.9;
      c.beginPath();
      c.arc(0, 0, r, a0, a1);
      c.arc(r * 0.18, r * 0.12, r * 0.82, a1, a0, true);
      c.closePath();
      c.fillStyle = col;
      c.shadowColor = col;
      c.shadowBlur = 12;
      c.fill();
      c.fillStyle = '#ffffff';
      c.beginPath();
      c.arc(0, 0, r * 0.98, a0 + 0.2, a1 - 0.2);
      c.arc(r * 0.06, r * 0.04, r * 0.93, a1 - 0.2, a0 + 0.2, true);
      c.closePath();
      c.fill();
      c.restore();
    },
  });
}

/** 弾が 飛ぶ(絵か 手描き)。当たると hit */
function travel(f: FxCtx, from: Pt, to: Pt, o: { file?: string; size: number; speed?: number; arc?: number; spin?: number; wobble?: number; trail?: string; paint?: (c: CanvasRenderingContext2D, x: number, y: number, r: number, k: number) => void; hit?: () => void }) {
  const d = Math.hypot(to.x - from.x, to.y - from.y);
  const dur = Math.max(0.1, d / (o.speed ?? 9));
  const seed = rnd(0, 10);
  const pos = (k: number) => {
    const t = f.tile();
    const x = f.X(from) + (f.X(to) - f.X(from)) * k;
    let y = f.Y(from) - t * BODY + (f.Y(to) - f.Y(from)) * k - Math.sin(k * Math.PI) * t * (o.arc ?? 0) * d * 0.25;
    if (o.wobble) y += Math.sin(k * 14 + seed) * t * o.wobble;
    return { x, y };
  };
  f.push({
    t: 0,
    max: dur,
    end: o.hit,
    draw: (c, k) => {
      const t = f.tile();
      const p = pos(k);
      const q = pos(Math.min(1, k + 0.05));
      const rot = Math.atan2(q.y - p.y, q.x - p.x);
      // 光の あと
      if (o.trail) {
        c.globalAlpha = 0.5;
        for (let j = 1; j <= 4; j++) {
          const pp = pos(Math.max(0, k - j * 0.06));
          c.fillStyle = o.trail;
          c.beginPath();
          c.arc(pp.x, pp.y, t * o.size * 0.18 * (1 - j * 0.2), 0, Math.PI * 2);
          c.fill();
        }
        c.globalAlpha = 1;
      }
      if (o.paint) return o.paint(c, p.x, p.y, t * o.size, k);
      const g = o.file ? f.im(o.file) : undefined;
      if (g) spr(c, g, p.x, p.y, t * o.size, o.spin ? k * o.spin : rot);
    },
  });
}

/** 投げて 飛ぶ 秒(sim と 同じ 数字) */
const LOB_SEC = (unit: string) => DEF_UNITS[unit]?.lob ?? 0.7;

/** 爆弾(手描き): 黒い 玉・光る 導火線 */
function bomb(c: CanvasRenderingContext2D, x: number, y: number, r: number, k: number) {
  c.save();
  c.translate(x, y);
  c.rotate(k * 9);
  c.fillStyle = '#1c1a24';
  c.strokeStyle = '#000';
  c.lineWidth = 2;
  c.beginPath();
  c.arc(0, 0, r * 0.5, 0, Math.PI * 2);
  c.fill();
  c.stroke();
  c.fillStyle = 'rgba(255,255,255,0.45)';
  c.beginPath();
  c.arc(-r * 0.17, -r * 0.17, r * 0.14, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = '#6a5a4a';
  c.fillRect(-r * 0.1, -r * 0.66, r * 0.2, r * 0.18);
  c.strokeStyle = '#c8a060';
  c.beginPath();
  c.moveTo(0, -r * 0.66);
  c.quadraticCurveTo(r * 0.2, -r * 0.9, r * 0.32, -r * 0.82);
  c.stroke();
  c.fillStyle = Math.random() < 0.5 ? '#ffd23a' : '#ff6a2a';
  c.beginPath();
  c.arc(r * 0.34, -r * 0.84, r * (0.1 + Math.random() * 0.08), 0, Math.PI * 2);
  c.fill();
  c.restore();
}

/** 投げた 物が 落ちた 時 */
export function boomFx(f: FxCtx, unit: string, at: Pt, hits: Pt[], area: number): void {
  const G = { ...at };
  switch (unit) {
    case 'ducky': // 大きな 爆発
      pop(f, A('fx_smoke'), G, area * 1.3, 0.5, 0, 0.7, 0.1);
      pop(f, A('shot_fire'), G, area * 0.55, 0.2, -Math.PI / 2, 0.8, 0.15);
      ring(f, G, 0.2, area, '#ffb040', 0.35, 6);
      ring(f, G, 0.1, area * 0.7, '#fff2b0', 0.22, 3);
      burst(f, G, ['#ffd23a', '#ff8a3a', '#ff4a2a', '#5a4a3a'], 16, 2.2, 0.6, 0.09, 0.8);
      f.shake(0.18, 5);
      break;
    case 'spider': // 糸が 地面に 広がる(2026-12-11 企画者「蜘蛛の巣 でかすぎる」→ 小さく)
      pop(f, A('shot_web'), G, area * 0.6, 0.7, Math.random() * 6, 0.25, 0.02);
      ring(f, G, 0.1, area * 0.5, '#e8e8f8', 0.3, 2);
      break;
    case 'shroom': // 毒の 霧
      pop(f, A('fx_powder'), G, area * 1.7, 0.7, 0, 0.5, 0.1);
      burst(f, G, ['#8aff6a', '#c8ff8a', '#b88aff'], 10, 1.0, 0.7, 0.07, 0.4);
      break;
    default:
      ring(f, G, 0.2, area, '#ffffff', 0.3, 4);
  }
  hits.forEach((p) => spark(f, p, '#ffffff', 0.3, 0.15));
}

/** 手裏剣(手描き) */
function shuriken(c: CanvasRenderingContext2D, x: number, y: number, r: number, k: number) {
  c.save();
  c.translate(x, y);
  c.rotate(k * 18);
  c.fillStyle = '#c8d0e0';
  c.strokeStyle = '#16101c';
  c.lineWidth = 1.5;
  c.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const rr = i % 2 ? r * 0.18 : r * 0.5;
    c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  c.closePath();
  c.fill();
  c.stroke();
  c.fillStyle = '#16101c';
  c.beginPath();
  c.arc(0, 0, r * 0.08, 0, Math.PI * 2);
  c.fill();
  c.restore();
}

/** ぎざぎざの 雷(つなぐ 線) */
function bolt(c: CanvasRenderingContext2D, pts: { x: number; y: number }[], col: string, w: number) {
  c.save();
  c.strokeStyle = col;
  c.shadowColor = col;
  c.shadowBlur = 14;
  c.lineJoin = 'round';
  for (const [lw, st] of [
    [w, col],
    [w * 0.4, '#ffffff'],
  ] as const) {
    c.lineWidth = lw;
    c.strokeStyle = st;
    c.beginPath();
    c.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      const L = Math.hypot(b.x - a.x, b.y - a.y);
      const n = Math.max(2, Math.round(L / 12));
      for (let j = 1; j < n; j++) {
        const q = j / n;
        c.lineTo(a.x + (b.x - a.x) * q + rnd(-6, 6), a.y + (b.y - a.y) * q + rnd(-6, 6));
      }
      c.lineTo(b.x, b.y);
    }
    c.stroke();
  }
  c.restore();
}

/** 遠くから 撃つ 攻撃(モンスターごと) */
export function shotFx(f: FxCtx, unit: string, attack: string, from: Pt, to: Pt, hits: Pt[], range: number, area: number): void {
  const t = f.tile();
  const hitAll = (fn: (p: Pt) => void) => hits.forEach(fn);
  // 投げる 種類(山なりに 飛ぶ。当たりは 落ちた 時の boomFx)
  const lob = (o: { file?: string; size: number; spin?: number; trail?: string; paint?: (c: CanvasRenderingContext2D, x: number, y: number, r: number, k: number) => void }) =>
    travel(f, from, to, { ...o, arc: 1.1, speed: Math.hypot(to.x - from.x, to.y - from.y) / LOB_SEC(unit) });
  switch (unit) {
    case 'ducky': // 爆弾を 投げる
      return lob({ size: 0.42, paint: bomb });
    case 'spider': // 糸の 玉を 投げる
      return lob({ file: A('shot_web'), size: 0.45, spin: 10 });
    case 'shroom': // 毒の 玉を 投げる
      return lob({ file: A('shot_poison'), size: 0.45, spin: 6, trail: '#8aff6a' });
    case 'pige': // 羽を 投げる
      return travel(f, from, to, { file: A('shot_feather'), size: 0.42, speed: 11, arc: 0.3, hit: () => (spark(f, to, '#ffffff', 0.4), burst(f, to, ['#ffffff', '#c8c8d8'], 5, 0.8, 0.4, 0.05)) });
    case 'ghost': // 青い 人魂が ゆらゆら
      return travel(f, from, to, { file: A('shot_wisp'), size: 0.5, speed: 7, wobble: 0.12, hit: () => (pop(f, A('shot_dark'), to, 0.6, 0.3, rnd(0, 6)), burst(f, to, ['#7ad8ff', '#b88aff'], 7, 1, 0.4)) });
    case 'ratz': // すばやく かみつく
      return hitAll((p) => (pop(f, A('fx_bite'), p, 0.55, 0.18, rnd(-0.4, 0.4), 0.2), spark(f, p, '#ffe9a0', 0.3, 0.15)));
    case 'tako': // 手裏剣の 連射
      return travel(f, from, to, { size: 0.55, speed: 13, paint: shuriken, hit: () => spark(f, to, '#e8f0ff', 0.32, 0.15) });
    case 'batz': // 超音波
      return travel(f, from, to, {
        file: A('fx_sound'),
        size: 0.55,
        speed: 8,
        hit: () => {
          for (let i = 0; i < 3; i++) setTimeout(() => ring(f, to, 0.2, area, '#c88aff', 0.35, 4, BODY), i * 70);
          hitAll((p) => spark(f, p, '#e0b0ff', 0.3));
        },
      });
    case 'fugu': // トゲが 全方向に
      f.push({
        t: 0,
        max: 0.28,
        draw: (c, k) => {
          const x = f.X(from);
          const y = f.Y(from) - f.tile() * BODY;
          c.strokeStyle = '#fffbe0';
          c.lineWidth = 3;
          c.lineCap = 'round';
          c.globalAlpha = 1 - k * 0.6;
          for (let i = 0; i < 16; i++) {
            const a = (i / 16) * Math.PI * 2;
            const r0 = f.tile() * range * k;
            c.beginPath();
            c.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0 * 0.6);
            c.lineTo(x + Math.cos(a) * (r0 + f.tile() * 0.3), y + Math.sin(a) * (r0 + f.tile() * 0.3) * 0.6);
            c.stroke();
          }
          c.globalAlpha = 1;
          c.lineCap = 'butt';
        },
      });
      return hitAll((p) => spark(f, p, '#ffe9a0', 0.35));
    case 'kurage': // 雷が つながる
      f.push({
        t: 0,
        max: 0.26,
        draw: (c, k) => {
          const T = f.tile();
          const pts = [from, ...hits].map((p) => ({ x: f.X(p), y: f.Y(p) - T * BODY }));
          c.globalAlpha = 1 - k;
          bolt(c, pts, '#7ae8ff', 6);
          c.globalAlpha = 1;
        },
      });
      return hitAll((p) => (pop(f, A('shot_thunder'), p, 0.5, 0.22, rnd(0, 6)), burst(f, p, ['#fff6a0', '#7ae8ff'], 5, 0.9, 0.3, 0.05)));
    case 'utsubo': // 水の ビーム
      {
        const L = Math.hypot(to.x - from.x, to.y - from.y) || 1;
        const end = { x: from.x + ((to.x - from.x) / L) * range * 1.6, y: from.y + ((to.y - from.y) / L) * range * 1.6 };
        f.push({
          t: 0,
          max: 0.32,
          draw: (c, k) => {
            const T = f.tile();
            const x0 = f.X(from);
            const y0 = f.Y(from) - T * BODY;
            const x1 = x0 + (f.X(end) - x0) * Math.min(1, k * 3);
            const y1 = y0 + (f.Y(end) - T * BODY - y0) * Math.min(1, k * 3);
            const w = T * 0.38 * (k < 0.3 ? 1 : 1 - (k - 0.3) / 0.7);
            c.lineCap = 'round';
            c.shadowColor = '#3ab8ff';
            c.shadowBlur = 16;
            for (const [lw, col] of [
              [w, '#3a8aff'],
              [w * 0.6, '#7ae0ff'],
              [w * 0.25, '#ffffff'],
            ] as const) {
              c.lineWidth = lw;
              c.strokeStyle = col;
              c.beginPath();
              c.moveTo(x0, y0);
              c.lineTo(x1, y1);
              c.stroke();
            }
            c.shadowBlur = 0;
            c.lineCap = 'butt';
            const g = f.im(A('shot_water'));
            if (g) spr(c, g, x1, y1, T * 0.55, Math.atan2(y1 - y0, x1 - x0), 1 - k);
          },
        });
        return hitAll((p) => burst(f, p, ['#7ae0ff', '#ffffff', '#3a8aff'], 7, 1, 0.4, 0.06, 0.4));
      }
  }
  // そのほか(攻撃の 種類 ごと)
  if (attack === 'nova') return ring(f, from, 0.2, range, '#8aff9a', 0.3, 4);
  if (attack === 'circle') return travel(f, from, to, { file: A('shot_light'), size: 0.5, speed: 9, hit: () => ring(f, to, 0.2, area, '#b88aff', 0.3, 4) });
  if (attack === 'line') return travel(f, from, to, { file: A('shot_water'), size: 0.5, speed: 12 });
  if (attack === 'chain') return;
  travel(f, from, to, { file: A('shot_light'), size: 0.45, speed: 10, hit: () => spark(f, to, '#fff6a0', 0.35) });
  void t;
}

/** 近くで 戦う 攻撃(モンスターごと) */
export function meleeFx(f: FxCtx, unit: string, at: Pt): void {
  switch (unit) {
    case 'slime': // ぷるぷる 体当たり
      pop(f, A('shot_goo'), at, 0.5, 0.22, rnd(0, 6), 0.3);
      return burst(f, at, ['#b86aff', '#e0b0ff'], 6, 0.9, 0.4, 0.06, 0.4);
    case 'mimic': // 大きな かみつき
      pop(f, A('fx_bite'), at, 1.0, 0.3, rnd(-0.2, 0.2), 0.2);
      burst(f, at, ['#ffffff', '#ffd23a'], 6, 1.2, 0.35, 0.06);
      return f.shake(0.1, 2.5);
    case 'skele': // 骨の 剣で 斬る
      slash(f, at, '#e8e8ff', 0.6, 0.2);
      return spark(f, at, '#ffffff', 0.35, 0.18);
    case 'kani': // ハサミで はさむ
      pop(f, A('fx_claw'), at, 0.7, 0.22, rnd(-0.6, 0.6), 0.2);
      return burst(f, at, ['#ffd23a', '#ffffff'], 5, 0.8, 0.4, 0.06, 0.6);
    case 'same': // 水の 大太刀
      slash(f, at, '#5ac8ff', 0.85, 0.26);
      ring(f, at, 0.2, 1.0, '#7ae0ff', 0.3, 4, BODY);
      return burst(f, at, ['#7ae0ff', '#ffffff'], 8, 1.3, 0.45, 0.06, 0.4);
  }
  slash(f, at, '#ffffff', 0.5, 0.18);
}

/** 敵を 倒した(けむりで ぽんっ) */
export function killFx(f: FxCtx, at: Pt, boss: boolean): void {
  pop(f, A('fx_smoke'), at, boss ? 2.4 : 0.9, boss ? 0.7 : 0.4, 0, 0.6);
  burst(f, at, ['#ffffff', '#d8d0e8'], boss ? 18 : 6, boss ? 2.4 : 1, 0.5, 0.07, 0.3);
  if (boss) f.shake(0.5, 8);
}

/** カミナリおとし(必殺技) */
export function thunderFx(f: FxCtx, at: Pt, r: number): void {
  f.shake(0.35, 7);
  pop(f, A('fx_crack'), at, r * 1.4, 0.9, 0, 0.1, 0);
  f.push({
    t: 0,
    max: 0.45,
    draw: (c, k) => {
      const T = f.tile();
      const x = f.X(at);
      const y = f.Y(at);
      // 画面が 光る
      if (k < 0.25) {
        c.fillStyle = `rgba(255,255,230,${0.35 * (1 - k / 0.25)})`;
        c.fillRect(-50, -50, 5000, 5000);
      }
      c.globalAlpha = 1 - k;
      const pts = [{ x: x + rnd(-10, 10), y: y - T * 7 }, { x: x - T * 0.4, y: y - T * 4 }, { x: x + T * 0.4, y: y - T * 2 }, { x, y }];
      bolt(c, pts, '#ffe23a', 10);
      c.globalAlpha = 1;
    },
  });
  ring(f, at, 0.3, r, '#fff6a0', 0.45, 7);
  burst(f, at, ['#fff6a0', '#ffd23a', '#ffffff'], 18, 2.2, 0.6, 0.09, 0.6);
}

/** 真珠姫の まわりの キラキラ(いつも) */
export function buffAura(c: CanvasRenderingContext2D, x: number, y: number, t: number, now: number): void {
  for (let i = 0; i < 4; i++) {
    const a = now * 1.6 + (i / 4) * Math.PI * 2;
    const px = x + Math.cos(a) * t * 0.45;
    const py = y - t * 0.4 + Math.sin(a) * t * 0.18 - Math.abs(Math.sin(now * 2 + i)) * t * 0.2;
    const r = t * 0.07;
    c.fillStyle = i % 2 ? '#ffb0e0' : '#fff6a0';
    c.beginPath();
    c.moveTo(px, py - r * 1.8);
    c.lineTo(px + r * 0.5, py);
    c.lineTo(px, py + r * 1.8);
    c.lineTo(px - r * 0.5, py);
    c.closePath();
    c.fill();
  }
}
