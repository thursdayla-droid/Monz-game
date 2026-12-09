/**
 * MONZ DEFENSE の 画面(2026-12-09 企画者の 企画書)。冒険の 街の 上に 重ねる 横画面。
 * 計算は src/core/defense/。ここは 見せ方と さわり方 だけ。
 * - showRumor: 街の 左下の 女の人(うわさ → 防衛へ)
 * - 編成(捕まえた ことの ある 種類から 最大 6)→ バトル(置く・強化・売る・10 WAVE)→ 結果
 */
import { audio } from '../audio/engine';
import { assetUrl } from '../assetUrl';
import { UI_FONT } from '../ui/paint';
import { DEF_FOES, foePos, newDefense, place, sell, slotPos, startWave, stepDefense, towerRange, upgrade, type DefEvent, type DefState, type Pt } from '../core/defense/sim';
import { DEF_MAX_LV, DEF_UNITS, TEAM_MAX, upgradeCost } from '../core/defense/units';

export interface DefenseIO {
  /** 編成に 使える 種類(捕まえた ことの ある・数字の ある 種類) */
  caught: () => string[];
  team: () => string[];
  saveTeam: (team: string[]) => void;
  art: (kind: string) => string | undefined;
  /** 勝った 時: ごほうびを 入れて その 数を 返す */
  win: () => number;
  /** 確認用(はじめから 全部 使える・ポイント +500) */
  dev: boolean;
}

const F = UI_FONT.replace(/"/g, "'");
const BTN = `font:900 15px ${F};border:3px solid #16101c;border-radius:12px;padding:7px 14px;color:#16101c;cursor:pointer`;

function overlay(root: HTMLElement): HTMLDivElement {
  const ov = document.createElement('div');
  ov.className = 'ov def';
  ov.style.cssText = `position:absolute;inset:0;z-index:30;display:block;background:#140e1c;color:#fff;font-family:${F};touch-action:none;user-select:none;-webkit-user-select:none`;
  root.appendChild(ov);
  return ov;
}

/** 街の 左下の 女の人(2026-12-09 企画者「どうやら モンスターが 最近 各村を 襲撃してる みたいな 噂」)。セリフは【仮】 */
export function showRumor(root: HTMLElement, io: DefenseIO): void {
  const ov = document.createElement('div');
  ov.className = 'ov';
  root.appendChild(ov);
  const lines = ['ねえ、聞いた？', 'どうやら 最近、モンスターが あちこちの 村を おそって いるらしいの…。', 'この 街の 近くの 路地裏にも 来るかも。あなたの 捕まえた モンスターたちなら、守れるんじゃない？'];
  let i = 0;
  const draw = () => {
    const last = i >= lines.length - 1;
    ov.innerHTML = `<div class="pn" style="width:min(560px,90vw)"><h2>うわさ好きの 女の人</h2><div class="say" style="min-height:64px;font-size:16px;line-height:1.6">${lines[i]}</div>
      <div style="display:flex;gap:10px;justify-content:center;margin-top:10px">${last ? `<button class="no" style="${BTN};background:#c8bcd8">やめる</button><button class="go" style="${BTN};background:#ffd23a">MONZ DEFENSE へ</button>` : `<button class="nx" style="${BTN};background:#ffd23a">つぎへ</button>`}</div></div>`;
    ov.querySelector('.nx')?.addEventListener('click', () => {
      audio.se('tap');
      i++;
      draw();
    });
    ov.querySelector('.no')?.addEventListener('click', () => {
      audio.se('back');
      ov.remove();
    });
    ov.querySelector('.go')?.addEventListener('click', () => {
      audio.se('select');
      ov.remove();
      showTeam(root, io);
    });
  };
  draw();
}

/** 編成(最大 6種類) */
export function showTeam(root: HTMLElement, io: DefenseIO): void {
  const ov = overlay(root);
  const can = io.caught();
  let team = io.team().filter((k) => can.includes(k)).slice(0, TEAM_MAX);
  const img = (k: string, px: number) => {
    const a = io.art(k);
    return a ? `<img src="${assetUrl(a)}" style="width:${px}px;height:${px}px;object-fit:contain;pointer-events:none">` : '';
  };
  const draw = () => {
    const slots = Array.from({ length: TEAM_MAX }, (_, i) => team[i]);
    ov.innerHTML = `<div style="position:absolute;inset:0;padding:calc(env(safe-area-inset-top) + 10px) calc(env(safe-area-inset-right) + 14px) 10px calc(env(safe-area-inset-left) + 14px);display:flex;flex-direction:column;gap:8px">
      <div style="display:flex;align-items:center;gap:10px"><button class="back" style="${BTN};background:#c8bcd8">◀ もどる</button><b style="font-size:20px;color:#ffd23a">MONZ DEFENSE</b><span style="font-weight:900;font-size:14px">路地裏を 守れ！ 連れて いく モンスターを ${TEAM_MAX}種類まで えらぶ</span></div>
      <div style="display:flex;gap:8px;align-items:center">${slots.map((k) => `<div style="width:58px;height:58px;border-radius:10px;border:2px solid ${k ? '#ffd23a' : '#ffffff30'};background:#2a2040;display:flex;align-items:center;justify-content:center">${k ? img(k, 50) : ''}</div>`).join('')}
        <button class="go" style="${BTN};background:${team.length ? '#ffd23a' : '#6a5a7a'};margin-left:auto;font-size:18px;padding:10px 22px" ${team.length ? '' : 'disabled'}>出撃！</button></div>
      <div style="flex:1;min-height:0;overflow:auto;display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));grid-auto-rows:max-content;gap:6px">
        ${can.length ? can.map((k) => { const u = DEF_UNITS[k]; const on = team.includes(k); return `<button class="uc" data-k="${k}" style="display:flex;gap:6px;align-items:center;text-align:left;padding:5px;border-radius:10px;border:2px solid ${on ? '#ffd23a' : '#ffffff30'};background:${on ? '#ffd23a33' : '#2a2040'};color:#fff;font-family:${F}">${img(k, 46)}<span style="font-weight:900;font-size:13px;line-height:1.35">${u.name}<small style="display:block;color:#ffd23a;font-size:12px">⭐${u.cost}</small><small style="display:block;color:#c8bcd8;font-size:11px">${u.note}</small></span></button>`; }).join('') : '<div style="grid-column:1/-1;padding:20px;font-weight:900">まだ モンスターを 捕まえて いない。ワールド3 で リンクベリーを 投げて 仲間に しよう。</div>'}
      </div></div>`;
    ov.querySelector('.back')!.addEventListener('click', () => {
      audio.se('back');
      ov.remove();
    });
    ov.querySelector('.go')?.addEventListener('click', () => {
      if (!team.length) return;
      audio.se('select');
      io.saveTeam(team);
      ov.remove();
      showBattle(root, io, team);
    });
    ov.querySelectorAll<HTMLButtonElement>('.uc').forEach((b) =>
      b.addEventListener('click', () => {
        const k = b.dataset.k!;
        if (team.includes(k)) team = team.filter((x) => x !== k);
        else if (team.length < TEAM_MAX) team = [...team, k];
        else return audio.se('tap', { pitch: 0.7 });
        audio.se('tap');
        draw();
      }),
    );
  };
  draw();
}

interface Fx {
  t: number;
  max: number;
  draw: (ctx: CanvasRenderingContext2D, k: number) => void;
}

/** バトル */
export function showBattle(root: HTMLElement, io: DefenseIO, team: string[]): void {
  const ov = overlay(root);
  const s: DefState = newDefense(team, (Date.now() & 0xffff) + 1);
  if (io.dev) s.points += 500;
  ov.innerHTML = `<div class="top" style="position:absolute;left:0;right:0;top:0;height:44px;padding:calc(env(safe-area-inset-top) + 4px) calc(env(safe-area-inset-right) + 10px) 0 calc(env(safe-area-inset-left) + 10px);display:flex;align-items:center;gap:10px;font-weight:900;font-size:15px">
      <button class="quit" style="${BTN};background:#c8bcd8;padding:4px 10px;font-size:13px">やめる</button>
      <span class="wv"></span><span class="hp" style="color:#ff8a9a"></span><span class="pt" style="color:#ffd23a"></span>
      <span style="flex:1"></span>
      <button class="spd" style="${BTN};background:#7ad8ff;padding:4px 10px;font-size:13px">×1</button>
      <button class="start" style="${BTN};background:#ffd23a;padding:4px 12px;font-size:14px">WAVE 開始</button></div>
    <canvas style="position:absolute;left:0;top:calc(env(safe-area-inset-top) + 48px);width:100%;height:calc(100% - env(safe-area-inset-top) - 48px - 78px);touch-action:none"></canvas>
    <div class="info" style="position:absolute;left:50%;transform:translateX(-50%);top:calc(env(safe-area-inset-top) + 52px);display:none;background:#1c1428ee;border:2px solid #ffd23a;border-radius:12px;padding:6px 10px;font-weight:900;font-size:13px;white-space:nowrap;z-index:2"></div>
    <div class="bar" style="position:absolute;left:0;right:0;bottom:0;height:76px;padding:4px calc(env(safe-area-inset-right) + 10px) 4px calc(env(safe-area-inset-left) + 10px);display:flex;gap:6px;align-items:center;justify-content:center;background:#0b0712"></div>`;
  const $ = <T extends HTMLElement>(q: string) => ov.querySelector(q) as T;
  const cv = $<HTMLCanvasElement>('canvas');
  const ctx = cv.getContext('2d')!;
  const imgs = new Map<string, HTMLImageElement>();
  const im = (file: string | undefined) => {
    if (!file) return undefined;
    let i = imgs.get(file);
    if (!i) {
      i = new Image();
      i.src = assetUrl(file);
      imgs.set(file, i);
    }
    return i.complete && i.naturalWidth ? i : undefined;
  };
  const art = (k: string) => (k === 'troll' ? 'assets/adventure/mob_troll.webp' : io.art(k));
  let pick = ''; // えらんで いる モンスター(置く 前)
  let sel = 0; // えらんで いる 置いた モンスター(id)
  let speed = 1;
  let fx: Fx[] = [];
  let done = false;
  let last = performance.now();

  // 下の 札(編成)
  const bar = $('.bar');
  const drawBar = () => {
    bar.innerHTML = team
      .map((k) => {
        const u = DEF_UNITS[k];
        const ok = s.points >= u.cost;
        const a = io.art(k);
        return `<button class="cd" data-k="${k}" style="position:relative;width:64px;height:66px;border-radius:10px;border:3px solid ${pick === k ? '#ffd23a' : '#ffffff40'};background:${pick === k ? '#ffd23a44' : '#2a2040'};opacity:${ok ? 1 : 0.45};display:flex;flex-direction:column;align-items:center;justify-content:center;color:#fff;font-family:${F};padding:0">${a ? `<img src="${assetUrl(a)}" style="width:42px;height:42px;object-fit:contain;pointer-events:none">` : ''}<b style="font-size:12px;color:#ffd23a">⭐${u.cost}</b></button>`;
      })
      .join('');
    bar.querySelectorAll<HTMLButtonElement>('.cd').forEach((b) =>
      b.addEventListener('click', () => {
        const k = b.dataset.k!;
        pick = pick === k ? '' : k;
        sel = 0;
        audio.se('tap');
        drawBar();
        drawInfo();
      }),
    );
  };
  let barKey = '';
  const info = $('.info');
  const drawInfo = () => {
    const t = s.towers.find((x) => x.id === sel);
    if (pick) {
      const u = DEF_UNITS[pick];
      info.style.display = 'block';
      info.innerHTML = `${u.name}（⭐${u.cost}）${u.note}　→ 光る 場所を さわって 置く`;
    } else if (t) {
      const u = DEF_UNITS[t.kind];
      const max = t.lv >= DEF_MAX_LV;
      const cost = max ? 0 : upgradeCost(t.kind, t.lv);
      info.style.display = 'block';
      info.innerHTML = `${u.name} Lv.${t.lv}　<button class="up" style="${BTN};background:${!max && s.points >= cost ? '#ffd23a' : '#6a5a7a'};padding:3px 9px;font-size:13px" ${max ? 'disabled' : ''}>${max ? 'Lv.MAX' : `強化 ⭐${cost}`}</button> <button class="sl" style="${BTN};background:#ff9a9a;padding:3px 9px;font-size:13px">売る +${Math.floor(t.spent / 2)}</button>`;
      info.querySelector('.up')?.addEventListener('click', (e) => {
        e.stopPropagation();
        if (upgrade(s, t.id)) audio.se('select');
        else audio.se('tap', { pitch: 0.7 });
        drawInfo();
      });
      info.querySelector('.sl')!.addEventListener('click', (e) => {
        e.stopPropagation();
        sell(s, t.id);
        sel = 0;
        audio.se('back');
        drawInfo();
      });
    } else info.style.display = 'none';
  };

  // 地図の 大きさ
  let tile = 40;
  let ox = 0;
  let oy = 0;
  const fit = () => {
    const r = cv.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(r.width * dpr);
    cv.height = Math.round(r.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    tile = Math.min(r.width / s.map.w, r.height / s.map.h);
    ox = (r.width - tile * s.map.w) / 2;
    oy = (r.height - tile * s.map.h) / 2;
  };
  const X = (p: Pt) => ox + p.x * tile;
  const Y = (p: Pt) => oy + p.y * tile;

  cv.addEventListener('pointerdown', (e) => {
    if (done) return;
    const r = cv.getBoundingClientRect();
    const mx = (e.clientX - r.left - ox) / tile;
    const my = (e.clientY - r.top - oy) / tile;
    const slot = s.map.slots.findIndex((p) => Math.hypot(p.x - mx, p.y - my) < 0.62);
    const here = s.towers.find((t) => t.slot === slot);
    if (slot >= 0 && here) {
      sel = sel === here.id ? 0 : here.id;
      pick = '';
      audio.se('tap');
    } else if (slot >= 0 && pick) {
      if (place(s, pick, slot)) {
        audio.se('select');
        const p = slotPos(s, slot);
        fx.push({ t: 0, max: 0.35, draw: (c, k) => ring(c, p, 0.3 + k * 0.6, `rgba(255,210,58,${1 - k})`, 4) });
      } else audio.se('tap', { pitch: 0.7 });
    } else {
      sel = 0;
      pick = '';
    }
    drawBar();
    drawInfo();
  });

  const ring = (c: CanvasRenderingContext2D, p: Pt, r: number, col: string, w = 2) => {
    c.beginPath();
    c.arc(X(p), Y(p), r * tile, 0, Math.PI * 2);
    c.strokeStyle = col;
    c.lineWidth = w;
    c.stroke();
  };
  const COL: Record<string, string> = { single: '#fff6a0', circle: '#b88aff', fan: '#e8e8e8', line: '#7ad8ff', nova: '#8aff9a', chain: '#9ae8ff', buff: '#ffb0e0' };
  const onEvent = (e: DefEvent) => {
    if (e.kind === 'shot') {
      const col = COL[e.attack] ?? '#fff';
      if (e.attack === 'nova') fx.push({ t: 0, max: 0.3, draw: (c, k) => ring(c, e.from, DEF_UNITS[e.unit].range * k, col, 3) });
      else if (e.attack === 'chain')
        fx.push({
          t: 0,
          max: 0.22,
          draw: (c, k) => {
            c.beginPath();
            c.moveTo(X(e.from), Y(e.from));
            for (const h of e.hits) c.lineTo(X(h) + (Math.random() - 0.5) * 6, Y(h) + (Math.random() - 0.5) * 6);
            c.strokeStyle = col;
            c.globalAlpha = 1 - k;
            c.lineWidth = 3;
            c.stroke();
            c.globalAlpha = 1;
          },
        });
      else {
        fx.push({
          t: 0,
          max: e.attack === 'line' ? 0.2 : 0.14,
          draw: (c, k) => {
            const end = e.attack === 'line' ? { x: e.from.x + (e.to.x - e.from.x) * 1.6, y: e.from.y + (e.to.y - e.from.y) * 1.6 } : e.to;
            c.beginPath();
            c.moveTo(X(e.from), Y(e.from));
            c.lineTo(X(e.from) + (X(end) - X(e.from)) * Math.min(1, k * 2), Y(e.from) + (Y(end) - Y(e.from)) * Math.min(1, k * 2));
            c.strokeStyle = col;
            c.globalAlpha = 1 - k;
            c.lineWidth = e.attack === 'line' ? 5 : 3;
            c.stroke();
            c.globalAlpha = 1;
          },
        });
        if (e.attack === 'circle' || e.attack === 'fan') fx.push({ t: 0, max: 0.25, draw: (c, k) => ring(c, e.to, 0.3 + k * 0.9, col, 3) });
      }
    } else if (e.kind === 'kill') {
      fx.push({
        t: 0,
        max: 0.7,
        draw: (c, k) => {
          c.font = `900 ${Math.round(tile * 0.36)}px ${F}`;
          c.textAlign = 'center';
          c.fillStyle = `rgba(255,210,58,${1 - k})`;
          c.fillText(`+${e.pts}`, X(e.at), Y(e.at) - k * tile * 0.6);
        },
      });
    } else if (e.kind === 'leak') {
      audio.se('tap', { pitch: 0.5 });
      ov.animate?.([{ background: '#5a1020' }, { background: '#140e1c' }], { duration: 300 });
    } else if (e.kind === 'wave') audio.se('select');
    else if (e.kind === 'won' || e.kind === 'lost') end(e.kind === 'won');
  };

  const end = (won: boolean) => {
    done = true;
    const coins = won ? io.win() : 0;
    audio.se(won ? 'koBlast' : 'back');
    const box = document.createElement('div');
    box.className = 'pn';
    box.style.cssText = `position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(440px,86vw);text-align:center;background:#1c1428;border:3px solid #ffd23a;border-radius:16px;padding:16px;z-index:3`;
    box.innerHTML = `<h2 style="margin:0 0 8px;color:${won ? '#ffd23a' : '#ff8a9a'}">${won ? '路地裏を 守った！' : '守れなかった…'}</h2>
      <div style="font-weight:900;margin-bottom:10px">${won ? `ごほうび コイン +${coins.toLocaleString()}` : `WAVE ${s.wave}/${s.waves.length} まで`}</div>
      <div style="display:flex;gap:10px;justify-content:center"><button class="again" style="${BTN};background:#7ad8ff">もう一度</button><button class="home" style="${BTN};background:#ffd23a">街へ もどる</button></div>`;
    ov.appendChild(box);
    box.querySelector('.again')!.addEventListener('click', () => {
      audio.se('tap');
      close();
      showTeam(root, io);
    });
    box.querySelector('.home')!.addEventListener('click', () => {
      audio.se('back');
      close();
    });
  };

  let quitSure = false;
  $('.quit').addEventListener('click', () => {
    if (done) return close();
    if (!quitSure) {
      quitSure = true;
      $('.quit').textContent = 'もう一度で やめる';
      setTimeout(() => {
        quitSure = false;
        const q = ov.querySelector('.quit');
        if (q) q.textContent = 'やめる';
      }, 2500);
      return audio.se('tap');
    }
    audio.se('back');
    close();
  });
  $('.spd').addEventListener('click', () => {
    speed = speed === 1 ? 2 : 1;
    $('.spd').textContent = `×${speed}`;
    audio.se('tap');
  });
  $('.start').addEventListener('click', () => {
    if (startWave(s)) audio.se('select');
  });

  const draw = () => {
    const r = cv.getBoundingClientRect();
    ctx.clearRect(0, 0, r.width, r.height);
    // 床(路地裏の 床の 絵)
    const fl = im('assets/adventure/tile_floor.webp');
    for (let y = 0; y < s.map.h; y++)
      for (let x = 0; x < s.map.w; x++) {
        if (fl) ctx.drawImage(fl, ox + x * tile, oy + y * tile, tile + 0.5, tile + 0.5);
        else {
          ctx.fillStyle = (x + y) % 2 ? '#3a3040' : '#352b3b';
          ctx.fillRect(ox + x * tile, oy + y * tile, tile + 0.5, tile + 0.5);
        }
      }
    ctx.fillStyle = 'rgba(10,6,16,0.35)';
    ctx.fillRect(ox, oy, tile * s.map.w, tile * s.map.h);
    // 道
    const P = s.map.path;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    for (const [w, col] of [[0.98, '#16101c'], [0.82, '#5a4a3a'], [0.5, '#6a5a48']] as const) {
      ctx.beginPath();
      ctx.moveTo(X(P[0]), Y(P[0]));
      for (const p of P.slice(1)) ctx.lineTo(X(p), Y(p));
      ctx.strokeStyle = col;
      ctx.lineWidth = w * tile;
      ctx.stroke();
    }
    // 拠点(さいご)
    const B = P[P.length - 1];
    ctx.fillStyle = '#16101c';
    ctx.fillRect(X(B) - tile * 0.45, Y(B) - tile * 0.55, tile * 0.9, tile * 1.0);
    ctx.fillStyle = '#c84a4a';
    ctx.fillRect(X(B) - tile * 0.38, Y(B) - tile * 0.2, tile * 0.76, tile * 0.6);
    ctx.beginPath();
    ctx.moveTo(X(B) - tile * 0.5, Y(B) - tile * 0.18);
    ctx.lineTo(X(B), Y(B) - tile * 0.6);
    ctx.lineTo(X(B) + tile * 0.5, Y(B) - tile * 0.18);
    ctx.fillStyle = '#ffd23a';
    ctx.fill();
    // 置ける 場所
    const t0 = s.towers.find((x) => x.id === sel);
    s.map.slots.forEach((p, i) => {
      if (s.towers.some((t) => t.slot === i)) return;
      ctx.beginPath();
      ctx.arc(X(p), Y(p), tile * 0.4, 0, Math.PI * 2);
      ctx.fillStyle = pick ? 'rgba(255,210,58,0.28)' : 'rgba(255,255,255,0.08)';
      ctx.fill();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = pick ? '#ffd23a' : 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.setLineDash([]);
    });
    // 攻撃範囲(えらんだ 時)
    if (t0) {
      const p = slotPos(s, t0.slot);
      ctx.beginPath();
      ctx.arc(X(p), Y(p), towerRange(t0) * tile, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(122,216,255,0.15)';
      ctx.fill();
      ring(ctx, p, towerRange(t0), '#7ad8ff', 2);
    }
    // 置いた モンスター
    for (const t of s.towers) {
      const p = slotPos(s, t.slot);
      ctx.beginPath();
      ctx.arc(X(p), Y(p), tile * 0.44, 0, Math.PI * 2);
      ctx.fillStyle = t.id === sel ? '#ffd23a55' : '#1c1428cc';
      ctx.fill();
      ctx.strokeStyle = DEF_UNITS[t.kind].attack === 'buff' ? '#ffb0e0' : '#ffd23a';
      ctx.lineWidth = 2;
      ctx.stroke();
      const g = im(io.art(t.kind));
      if (g) {
        const h = tile * 0.82;
        const w = (h * g.naturalWidth) / g.naturalHeight;
        ctx.drawImage(g, X(p) - w / 2, Y(p) - h / 2, w, h);
      }
      ctx.font = `900 ${Math.round(tile * 0.26)}px ${F}`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#16101c';
      ctx.strokeText(`Lv${t.lv}`, X(p), Y(p) + tile * 0.48);
      ctx.fillStyle = '#fff';
      ctx.fillText(`Lv${t.lv}`, X(p), Y(p) + tile * 0.48);
    }
    // 敵
    for (const f of s.foes) {
      const p = foePos(s, f);
      const spec = DEF_FOES[f.kind];
      const h = tile * (spec.boss ? 1.7 : 0.78);
      const bob = spec.fly ? Math.sin(s.t * 6 + f.id) * tile * 0.06 - tile * 0.12 : 0;
      const g = im(art(f.kind));
      if (g) {
        const w = (h * g.naturalWidth) / g.naturalHeight;
        ctx.save();
        if (f.stunT > 0) ctx.filter = 'brightness(1.6) sepia(1)';
        else if (f.slowT > 0) ctx.filter = 'hue-rotate(180deg) saturate(1.5)';
        else if (f.dotT > 0) ctx.filter = 'hue-rotate(80deg)';
        ctx.drawImage(g, X(p) - w / 2, Y(p) - h * 0.6 + bob, w, h);
        ctx.restore();
      } else {
        ctx.beginPath();
        ctx.arc(X(p), Y(p), h / 2.5, 0, Math.PI * 2);
        ctx.fillStyle = '#9b5cff';
        ctx.fill();
      }
      const bw = spec.boss ? tile * 1.4 : tile * 0.6;
      const by = Y(p) - h * 0.66 + bob;
      ctx.fillStyle = '#16101c';
      ctx.fillRect(X(p) - bw / 2 - 1, by - 1, bw + 2, 6);
      ctx.fillStyle = f.hp / f.maxHp > 0.5 ? '#7dff8a' : f.hp / f.maxHp > 0.25 ? '#ffd23a' : '#ff6a6a';
      ctx.fillRect(X(p) - bw / 2, by, (bw * Math.max(0, f.hp)) / f.maxHp, 4);
    }
    for (const e of fx) e.draw(ctx, Math.min(1, e.t / e.max));
    // 上の 文字
    $('.wv').textContent = `WAVE ${s.wave}/${s.waves.length}${s.wave === s.waves.length ? '（ボス）' : ''}`;
    $('.hp').textContent = `❤ ${s.baseHp}`;
    $('.pt').textContent = `⭐ ${s.points}`;
    const st = $('.start');
    st.style.display = s.phase === 'ready' ? 'inline-block' : 'none';
    st.textContent = s.wave === 0 ? 'WAVE 開始' : `次の WAVE ${Math.ceil(s.wait)}`;
  };

  let raf = 0;
  const loop = (now: number) => {
    if (!ov.isConnected) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!done) {
      for (let i = 0; i < speed; i++) {
        stepDefense(s, dt);
        for (const e of s.events) onEvent(e);
        s.events.length = 0;
      }
    }
    for (const e of fx) e.t += dt;
    fx = fx.filter((e) => e.t < e.max);
    const key = `${s.points}|${pick}`;
    if (key !== barKey) {
      barKey = key;
      drawBar();
      if (sel) drawInfo();
    }
    draw();
    raf = requestAnimationFrame(loop);
  };
  const onResize = () => fit();
  window.addEventListener('resize', onResize);
  const close = () => {
    cancelAnimationFrame(raf);
    window.removeEventListener('resize', onResize);
    ov.remove();
  };
  fit();
  drawBar();
  raf = requestAnimationFrame(loop);
}
