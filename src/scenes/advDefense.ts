/**
 * MONZ DEFENSE の 画面(2026-12-09 企画者の 企画書)。冒険の 街の 上に 重ねる 横画面。
 * 計算は src/core/defense/。ここは 見せ方と さわり方 だけ。
 * - showRumor: 街の 左下の 女の人(うわさ → 防衛へ)
 * - 編成(捕まえた ことの ある 種類から 最大 6)→ バトル(置く・強化・売る・10 WAVE)→ 結果
 */
import { audio } from '../audio/engine';
import { assetUrl } from '../assetUrl';
import { UI_FONT } from '../ui/paint';
import { flyNow, BASE_HP, DEF_STAGES, mapPaths, canCall, DEF_FOES, DEF_SKILLS, earlyBonus, foePos, guardOf, nearestOnPath, needsBranch, newDefense, pathAt, place, RALLY_R, sell, TWIN_RANGE, setRally, slotPos, startWave, stepDefense, THUNDER_R, towerPos, towerRange, unitOf, upgrade, useSkill, WAVE_GAP, type DefEvent, type DefState, type Pt, type Tower } from '../core/defense/sim';
import { mulberry32 } from '../core/rng';
import { bindFx, boomFx, buffAura, burstFx, counterFx, executeFx, FX_ART, groundFx, healFx, killFx, meleeFx, mirrorFx, sealFx, shotFx, thunderFx, type Fx, type FxCtx } from './defFx';
import { BRANCHES, branchNote, DEF_MAX_LV, DEF_UNITS, lvAtk, lvRange, TEAM_MAX, unitWithBranch, upgradeCost } from '../core/defense/units';

export interface DefenseIO {
  /** 編成に 使える 種類(捕まえた ことの ある・数字の ある 種類) */
  caught: () => string[];
  team: () => string[];
  /** 女の人の 話を 前に 聞いた か・聞いた しるしを つける */
  met?: () => boolean;
  markMet?: () => void;
  saveTeam: (team: string[]) => void;
  art: (kind: string) => string | undefined;
  /** 勝った 時: ごほうびを 入れて その 数を 返す(ステージの id) */
  win: (stage: string) => number;
  /** ステージを クリアした 回数(2026-12-12 下水道は 路地裏を クリアで 解放) */
  cleared?: (stage: string) => number;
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
  // 2026-12-11 企画者「2回目 話す 時は、モンスターディフェンス いける ように 話 短縮して いい」【仮】セリフ
  const lines = io.met?.()
    ? ['また 来て くれたのね！ 今日も 路地裏を 守って！']
    : ['ねえ、聞いた？', 'どうやら 最近、モンスターが あちこちの 村を おそって いるらしいの…。', 'この 街の 近くの 路地裏にも 来るかも。あなたの 捕まえた モンスターたちなら、守れるんじゃない？'];
  let i = 0;
  const draw = () => {
    const last = i >= lines.length - 1;
    if (last) io.markMet?.();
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

/**
 * 出す ステージの 数(2026-12-23 企画者「モンスターディフェンス ステージ２は まだ 完成して ないから 一回 出さないで」)。
 * 下水道(2つめ)は 消さずに 残して いる。できたら 2 に する
 */
const DEF_READY = 1;

/** 編成(最大 6種類) */
export function showTeam(root: HTMLElement, io: DefenseIO, stage = -1): void {
  const ov = overlay(root);
  // ステージ: 前の ステージを クリアしたら 次へ(確認用は ぜんぶ)
  // 確認用(io.dev)は 作りかけの ステージも 出す(2026-12-23)
  const SHOWN = io.dev ? DEF_STAGES : DEF_STAGES.slice(0, DEF_READY);
  const open = (i: number) => i < SHOWN.length && (i === 0 || io.dev || (io.cleared?.(DEF_STAGES[i - 1].map.id) ?? 0) > 0);
  let st = stage >= 0 && open(stage) ? stage : DEF_STAGES.reduce((a, _x, i) => (open(i) ? i : a), 0);
  const can = io.caught();
  let team = io.team().filter((k) => can.includes(k)).slice(0, TEAM_MAX);
  const img = (k: string, px: number) => {
    const a = io.art(k);
    return a ? `<img src="${assetUrl(a)}" style="width:${px}px;height:${px}px;object-fit:contain;pointer-events:none">` : '';
  };
  // 2026-12-11 企画者「選んだら 選出してる モンスターと 入れ替えられる ように」「選んだら いちいち 上に 戻るの やめて」
  // 入れかえ: いっぱいの 時に 下を タップ → 上の 入れかえる 相手を タップ(上を 先に タップ → 下 でも よい)
  let pend = '';
  let pick = -1;
  let scroll = 0;
  const draw = () => {
    const slots = Array.from({ length: TEAM_MAX }, (_, i) => team[i]);
    const hint = pend ? `<span style="color:#8aff9a">${DEF_UNITS[pend].name} と 入れかえる モンスターを 上で タップ</span>` : pick >= 0 && team[pick] ? `<span style="color:#8aff9a">${DEF_UNITS[team[pick]].name} と 入れかえる モンスターを 下で タップ（もう一度 タップで はずす）</span>` : team.length >= TEAM_MAX ? '入れかえ：下の モンスター → 上の モンスター の じゅんに タップ' : '';
    ov.innerHTML = `<div style="position:absolute;inset:0;padding:calc(env(safe-area-inset-top) + 10px) calc(env(safe-area-inset-right) + 14px) 10px calc(env(safe-area-inset-left) + 14px);display:flex;flex-direction:column;gap:8px">
      <div style="display:flex;align-items:center;gap:10px"><button class="back" style="${BTN};background:#c8bcd8">◀ もどる</button><b style="font-size:20px;color:#ffd23a">MONZ DEFENSE</b><span style="font-weight:900;font-size:14px">連れて いく モンスターを ${TEAM_MAX}種類まで えらぶ</span></div>
      <div style="display:flex;gap:6px;align-items:center">${SHOWN.map((x, i) => `<button class="stg" data-i="${i}" style="${BTN};font-size:13px;padding:4px 10px;background:${i === st ? '#ffd23a' : open(i) ? '#c8bcd8' : '#4a3a5a'};${open(i) ? '' : 'color:#9a8aaa'}">${open(i) ? '' : '🔒 '}${i + 1}. ${x.map.name}${(io.cleared?.(x.map.id) ?? 0) > 0 ? ' ★' : ''}</button>`).join('')}
        <span style="font-weight:900;font-size:12px;color:#c8bcd8">${(() => { const nx = SHOWN.findIndex((_x, i) => !open(i)); return nx > 0 ? `${SHOWN[nx - 1].map.name}を クリアすると ${SHOWN[nx].map.name}へ 行ける` : ''; })()}</span></div>
      <div style="display:flex;gap:8px;align-items:center">${slots.map((k, i) => `<button class="ts" data-i="${i}" style="width:58px;height:58px;padding:0;border-radius:10px;border:${pick === i ? '3px solid #8aff9a' : pend && k ? '2px dashed #8aff9a' : `2px solid ${k ? '#ffd23a' : '#ffffff30'}`};background:${pick === i ? '#8aff9a33' : '#2a2040'};display:flex;align-items:center;justify-content:center">${k ? img(k, 50) : ''}</button>`).join('')}
        <span style="font-weight:900;font-size:12px;line-height:1.3;max-width:240px">${hint}</span>
        <button class="go" style="${BTN};background:${team.length ? '#ffd23a' : '#6a5a7a'};margin-left:auto;font-size:18px;padding:10px 22px" ${team.length ? '' : 'disabled'}>出撃！</button></div>
      <div class="ul" style="flex:1;min-height:0;overflow:auto;display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));grid-auto-rows:max-content;gap:6px">
        ${can.length ? can.map((k) => { const u = DEF_UNITS[k]; const on = team.includes(k); return `<button class="uc" data-k="${k}" style="display:flex;gap:6px;align-items:center;text-align:left;padding:5px;border-radius:10px;border:2px solid ${on ? '#ffd23a' : '#ffffff30'};background:${pend === k ? '#8aff9a33' : on ? '#ffd23a33' : '#2a2040'};${pend === k ? 'border-color:#8aff9a;' : ''}color:#fff;font-family:${F}">${img(k, 46)}<span style="font-weight:900;font-size:13px;line-height:1.35">${u.name} <span style="display:inline-block;padding:0 5px;border-radius:6px;border:2px solid #16101c;font-size:10px;color:#16101c;background:${styleMark(k).c}">${styleMark(k).t}</span><small style="display:block;color:#ffd23a;font-size:12px">コイン ${u.cost}</small><small style="display:block;color:#c8bcd8;font-size:11px">${u.note}</small></span></button>`; }).join('') : '<div style="grid-column:1/-1;padding:20px;font-weight:900">まだ モンスターを 捕まえて いない。ワールド3 で リンクベリーを 投げて 仲間に しよう。</div>'}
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
      showBattle(root, io, team, st);
    });
    ov.querySelectorAll<HTMLElement>('.stg').forEach((b) =>
      b.addEventListener('click', () => {
        const i = Number(b.dataset.i);
        if (!open(i)) {
          audio.se('back');
          return;
        }
        audio.se('tap');
        st = i;
        draw();
      }),
    );
    // 下の 一覧の 場所を そのまま に する(選ぶ たびに 上へ もどらない)
    const ul = ov.querySelector<HTMLElement>('.ul');
    if (ul) {
      ul.scrollTop = scroll;
      ul.addEventListener('scroll', () => (scroll = ul.scrollTop));
    }
    ov.querySelectorAll<HTMLButtonElement>('.ts').forEach((b) =>
      b.addEventListener('click', () => {
        const i = Number(b.dataset.i);
        const cur = team[i];
        if (pend) {
          // 下で えらんだ モンスターと 入れかえ
          if (cur) team = team.map((x, j) => (j === i ? pend : x));
          else team = [...team, pend];
          pend = '';
          pick = -1;
          audio.se('select');
        } else if (!cur) {
          pick = -1;
          audio.se('tap');
        } else if (pick === i) {
          // もう一度 タップ → はずす
          team = team.filter((_, j) => j !== i);
          pick = -1;
          audio.se('tap', { pitch: 0.8 });
        } else {
          pick = i;
          audio.se('tap');
        }
        draw();
      }),
    );
    ov.querySelectorAll<HTMLButtonElement>('.uc').forEach((b) =>
      b.addEventListener('click', () => {
        const k = b.dataset.k!;
        if (pick >= 0 && team[pick]) {
          // 上で えらんだ モンスターと 入れかえ(もう 入って いる 時は 場所を 入れかえ)
          const j = team.indexOf(k);
          const old = team[pick];
          team = team.map((x, n) => (n === pick ? k : n === j ? old : x));
          pick = -1;
          pend = '';
          audio.se('select');
        } else if (pend === k) {
          pend = '';
          audio.se('tap', { pitch: 0.8 });
        } else if (team.includes(k)) {
          team = team.filter((x) => x !== k);
          pend = '';
          audio.se('tap');
        } else if (team.length < TEAM_MAX) {
          team = [...team, k];
          pend = '';
          audio.se('tap');
        } else {
          // いっぱい → 上の 入れかえる 相手を 待つ
          pend = k;
          audio.se('tap');
        }
        draw();
      }),
    );
  };
  draw();
}


/**
 * Lv ごとの 色と 光【仮】(2026-12-10 企画者「レベルアップ したの 分かりづらい から モンスターの 色 変えられる？」)。
 * Lv.1 = もとの 色・Lv.2 = 青・Lv.3 = 赤・Lv.4 = 銀・Lv.5 = 金。もとの 色に 色を まぜて(かげは のこす)まわりを 光らせる
 */
const LV_LOOK: readonly ({ tint: [number, number, number]; mix: number; glow: string } | null)[] = [
  null,
  null,
  { tint: [70, 170, 255], mix: 0.55, glow: '#5ac8ff' },
  { tint: [255, 70, 60], mix: 0.55, glow: '#ff6a5a' },
  { tint: [235, 240, 255], mix: 0.7, glow: '#ffffff' },
  { tint: [255, 200, 40], mix: 0.8, glow: '#ffd23a' },
];

/** 2本の 道の 間の 場所の 説明 */
const TWIN_TIP = '<br><small style="color:#ffd23a">⇄ ここは 2本の 道の 間：射程が のびて 反対がわの 道も ねらえる</small>';

/** 戦い方の しるし(2026-12-11 企画者「道に 出て 近距離か、道に 出て 遠距離か、道に 出ないで 遠距離か 分かる マーク ほしい」) */
function styleMark(kind: string): { t: string; c: string; long: string } {
  const u = DEF_UNITS[kind];
  if (u.block) return { t: '道・近', c: '#ff5a4a', long: '道に 出て 近くで 戦う' };
  if (u.perch) return { t: '台・遠', c: '#4aa8ff', long: '台の 上から 遠くを 撃つ（道に 出ない）' };
  if (u.attack === 'buff') return { t: '道・応援', c: '#ff8ad8', long: '道に 出て まわりの 味方を 強く' };
  return { t: '道・遠', c: '#ffb020', long: '道に 出て 少し はなれて 撃つ' };
}
const markTag = (kind: string, cls = 'kd') => {
  const m = styleMark(kind);
  return `<span class="${cls}" style="background:${m.c}">${m.t}</span>`;
};

/** バトルの 画面の 見た目(2026-12-10 企画者「安っぽすぎる」→ 地図・枠を 作りなおし) */
const CSS = `
.def .pnl{display:flex;align-items:center;gap:6px;height:30px;padding:0 12px 0 6px;border-radius:10px;background:linear-gradient(#4a3a2c,#2a1f17);border:3px solid #16101c;box-shadow:inset 0 0 0 2px #8a6c4a,0 3px 0 #0008;font:900 17px ${F};color:#fff;text-shadow:0 2px 0 #000}
.def .coin{display:inline-block;width:20px;height:20px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#fff7c0,#ffcc22 45%,#c98a00);border:2px solid #5a3a00;box-sizing:border-box;flex:none}
.def .rbtn{position:absolute;width:56px;height:56px;margin:-28px 0 0 -28px;border-radius:14px;background:linear-gradient(#6a5238,#33261a);border:3px solid #16101c;box-shadow:inset 0 0 0 2px #b08c5c,0 4px 0 #000a;display:flex;align-items:center;justify-content:center;padding:0;color:#fff;font:900 22px ${F};text-shadow:0 2px 0 #000}
.def .rbtn{flex-direction:column;gap:1px}
.def .rbtn .lb{font-size:11px;line-height:1;color:#ffe9a0}
/* 2026-12-11 企画者「強化 とか 文字が 見えない」→ 文字の ある ボタンは 上に よせる(下の コインの 札に かくれない) */
.def .rbtn:has(.lb){justify-content:flex-start;padding-top:5px;gap:2px}
.def .rbtn:has(.lb)>span:first-child{line-height:1}
.def .rbtn .lb{font-size:12px;text-shadow:0 1px 0 #000,0 0 3px #000}
.def .rbtn .kd{position:absolute;top:-9px;left:50%;transform:translateX(-50%);white-space:nowrap;padding:1px 5px;border-radius:7px;border:2px solid #16101c;font:900 10px/1.2 ${F};color:#16101c;text-shadow:none;pointer-events:none}
.def .rbtn.on .lb{color:#16101c;text-shadow:none}
.def .st{display:grid;grid-template-columns:auto auto;gap:0 8px;text-align:left;font-size:12px;margin-top:3px}
.def .st .up{color:#8aff9a}
.def .rbtn img{width:46px;height:46px;object-fit:contain;pointer-events:none;filter:drop-shadow(0 2px 0 #0008)}
.def .rbtn.off{background:linear-gradient(#3a3036,#1e1a1e);box-shadow:inset 0 0 0 2px #5a5058,0 4px 0 #000a}
.def .rbtn.off img{filter:grayscale(1) brightness(.55)}
.def .rbtn.on{background:linear-gradient(#ffd23a,#c98a00);box-shadow:inset 0 0 0 2px #fff6b0,0 4px 0 #000a}
.def .rbtn .tag{position:absolute;left:50%;bottom:-15px;transform:translateX(-50%);display:flex;align-items:center;gap:2px;padding:1px 5px;border-radius:7px;background:#16101c;border:2px solid #8a6c4a;font:900 13px ${F};color:#ffd23a;white-space:nowrap}
.def .rbtn .tag .coin{width:13px;height:13px;border-width:1px}
.def .rbtn .ok{position:absolute;top:12px;right:-12px;width:24px;height:24px;border-radius:50%;background:#3ac84a;border:2px solid #16101c;display:flex;align-items:center;justify-content:center;font-size:15px;color:#fff;text-shadow:none;pointer-events:none}
.def .ringc{position:absolute;border-radius:50%;border:3px dashed #ffe9a0;box-shadow:0 0 0 2px #16101c66;pointer-events:none}
.def .kd2{display:inline-block;padding:0 5px;border-radius:6px;border:2px solid #16101c;font-size:10px;color:#16101c}
.def .tip{position:absolute;left:50%;transform:translateX(-50%);padding:6px 12px;border-radius:10px;background:#16101cee;border:2px solid #ffd23a;font:900 13px ${F};color:#fff;white-space:nowrap;pointer-events:none;text-align:center;line-height:1.45}
.def .sk{position:relative;width:64px;height:64px;border-radius:50%;border:4px solid #16101c;box-shadow:inset 0 0 0 3px #e8c27a,0 4px 0 #000a;padding:0;color:#fff;font:900 11px ${F};text-shadow:0 2px 0 #000;overflow:hidden}
.def .sk .cd{position:absolute;inset:0;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:22px}
.def.clean .hud,.def.clean .call{display:none!important}
.def .camp{position:absolute;z-index:6;display:flex;flex-direction:column;gap:5px;padding:8px;border-radius:12px;background:#16101cee;border:2px solid #ffd23a}
.def .camp button{font:900 13px ${F};padding:6px 10px;border-radius:9px;border:2px solid #16101c;background:#ffd23a;color:#16101c;cursor:pointer;text-align:left}
.def .camOff{position:absolute;z-index:6;width:34px;height:34px;border-radius:50%;border:none;background:#ffffff;opacity:0.12;padding:0}
.def .call{position:absolute;width:58px;height:58px;margin:-29px 0 0 -29px;border-radius:50%;border:4px solid #16101c;background:radial-gradient(circle at 40% 35%,#ff8a6a,#c8281e 60%,#6a0e0a);box-shadow:0 0 0 3px #ffd23a,0 4px 0 #000a;color:#fff;font:900 24px ${F};padding:0;animation:defpulse 1s ease-in-out infinite}
.def .call .bn{position:absolute;left:50%;top:-24px;transform:translateX(-50%);display:flex;gap:2px;align-items:center;padding:1px 6px;border-radius:8px;background:#16101c;border:2px solid #ffd23a;font:900 13px ${F};color:#ffd23a;white-space:nowrap}
.def .call .bn .coin{width:13px;height:13px;border-width:1px}
@keyframes defpulse{0%,100%{transform:scale(1)}50%{transform:scale(1.1)}}
`;

/** 強さの 数字(バトル中の Lv と 進化 込み) */
/** 地図の 丸の 色の 見かた(2026-12-12) */
const RANGE_KEY = (lv: number) => `<div style="margin-top:4px;font-size:12px"><span style="color:#7ad8ff">◯ 青 = 今の 範囲</span>　<span style="color:#8aff9a">◯ 緑 = Lv.${lv} の 範囲</span></div>`;
/** 次の Lv の 射程(最大 Lv は 0)。進化を えらぶ 時は えらんだ ほう・まだ なら 広い ほう */
function nextRange(t: Tower, pick?: string): number {
  if (t.lv >= DEF_MAX_LV) return 0;
  const tw = t.twin ? TWIN_RANGE : 1;
  const r = (b?: 'a' | 'b') => unitWithBranch(t.kind, b).range * lvRange(t.lv + 1) * tw;
  if (!needsBranch(t)) return r(t.branch);
  if (pick === 'bra' || pick === 'brb') return r(pick === 'bra' ? 'a' : 'b');
  return Math.max(r('a'), r('b'));
}
function statsOf(kind: string, lv: number, br?: 'a' | 'b', rm = 1): [string, number, string][] {
  const u = unitWithBranch(kind, br);
  const g = guardOf(u);
  const out: [string, number, string][] = [];
  if (u.attack === 'buff') out.push(['味方の 攻撃', Math.round(((u.buff ?? 1) + 0.05 * (lv - 1)) * 100) / 100, '倍']);
  else out.push(['攻撃', Math.round(u.atk * lvAtk(lv)), '']);
  out.push(['範囲', Math.round(u.range * lvRange(lv) * rm * 10) / 10, '']);
  if (!u.perch) out.push(['体力', Math.round(g.hp * (1 + 0.2 * (lv - 1))), g.n > 1 ? ` ×${g.n}体` : '']);
  if (u.attack !== 'buff') out.push(['攻撃の間', Math.round(u.every * 100) / 100, '秒']);
  return out;
}
/** 今 → 次 の 表(上がる 所は 緑) */
function statTable(k0: string, lv0: number, b0: 'a' | 'b' | undefined, k1: string, lv1: number, b1: 'a' | 'b' | undefined, rm = 1): string {
  const a = statsOf(k0, lv0, b0, rm);
  const b = statsOf(k1, lv1, b1, rm);
  return `<div class="st">${a
    .map(([name, v, unit], i) => {
      const [, w, unit2] = b[i];
      const same = v === w && unit === unit2;
      return `<span>${name}</span><span>${same ? `${v}${unit}` : `${v}${unit} → <b class="up">${w}${unit2}</b>`}</span>`;
    })
    .join('')}</div>`;
}

/** バトル */
export function showBattle(root: HTMLElement, io: DefenseIO, team: string[], stage = 0): void {
  const ov = overlay(root);
  const ST0 = DEF_STAGES[stage] ?? DEF_STAGES[0];
  const s: DefState = newDefense(team, (Date.now() & 0xffff) + 1, ST0.map, ST0.waves);
  if (io.dev) s.points += 500;
  const SL = 'env(safe-area-inset-left)';
  const SR = 'env(safe-area-inset-right)';
  const ST = 'env(safe-area-inset-top)';
  const SB = 'env(safe-area-inset-bottom)';
  ov.innerHTML = `<style>${CSS}</style>
    <canvas style="position:absolute;inset:0;width:100%;height:100%;touch-action:none"></canvas>
    <div class="lay" style="position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:4"></div>
    <div class="hud" style="position:absolute;left:calc(${SL} + 8px);top:calc(${ST} + 6px);display:flex;gap:6px;pointer-events:none">
      <!-- 2026-12-11 企画者「入口が ウェーブと 重なって 見えにくい」→ 上の 1列に まとめる -->
      <div class="pnl"><span style="color:#ff5a6a;font-size:19px">❤</span><b class="hp"></b></div><div class="pnl"><span class="coin"></span><b class="pt"></b></div>
      <div class="pnl"><span style="font-size:15px">💀</span><b class="wv" style="font-size:15px"></b></div></div>
    <div class="hud" style="position:absolute;right:calc(${SR} + 8px);top:calc(${ST} + 6px);display:flex;gap:6px">
      ${io.dev ? '<button class="cam pnl" style="padding:0 10px;cursor:pointer">🎥</button>' : ''}<button class="spd pnl" style="padding:0 10px;cursor:pointer">×1</button><button class="pause pnl" style="padding:0 12px;cursor:pointer">❚❚</button></div>
    <div class="skl hud" style="position:absolute;left:calc(${SL} + 10px);bottom:calc(${SB} + 10px);display:flex;gap:10px"></div>
    <div class="dmsg tip" style="top:calc(${ST} + 46px);display:none;z-index:5"></div>`;
  const $ = <T extends HTMLElement>(q: string) => ov.querySelector(q) as T;
  const cv = $<HTMLCanvasElement>('canvas');
  const ctx = cv.getContext('2d')!;
  const lay = $('.lay');
  const imgs = new Map<string, HTMLImageElement>();
  const im = (file: string | undefined) => {
    if (!file) return undefined;
    let i = imgs.get(file);
    if (!i) {
      i = new Image();
      i.src = assetUrl(file);
      i.onload = () => {
        if (BG_ART.includes(file)) bgDirty = true;
      };
      imgs.set(file, i);
    }
    return i.complete && i.naturalWidth ? i : undefined;
  };
  // 2026-12-11 企画者が 描いた 敵の 絵(①〜⑩)
  const art = (k: string) => (DEF_FOES[k] ? `assets/adventure/foe_${k}.webp` : io.art(k));
  /** 開いて いる 輪の メニュー(置く 場所 / 置いた モンスター)と えらんだ ボタン */
  let ring: { slot: number; pick: string } | null = null;
  /** 次に 地図を さわった 時: 集合場所を 決める・必殺技を 使う */
  let mode: '' | 'rally' | 'skill0' | 'skill1' = '';
  let rallyOf = 0;
  let speed = 1;
  let paused = false;
  let fx: Fx[] = [];
  let done = false;
  let last = performance.now();

  // ── 地図の 大きさ と カメラ(2026-12-10 企画者「少し スクロール する 感じでも 良い」)
  let tile = 40;
  let vw = 0;
  let vh = 0;
  let camX = 0;
  let camY = 0;
  const clampCam = () => {
    camX = Math.max(0, Math.min(s.map.w * tile - vw, camX));
    // 2026-12-11 企画者「左上の 配置場所 見えない から、もう 少し 上に スクロール できる ように」→ 上は 上の 帯・下は 必殺技の ぶん 余分に 動かせる
    camY = Math.max(-PAD_TOP, Math.min(s.map.h * tile - vh + PAD_BOT, camY));
  };
  const PAD_TOP = 64;
  const PAD_BOT = 40;
  let bg: HTMLCanvasElement | null = null;
  let bgDirty = true;
  const fit = () => {
    const r = ov.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const first = !vw;
    const cx = (camX + vw / 2) / tile;
    const cy = (camY + vh / 2) / tile;
    vw = r.width;
    vh = r.height;
    cv.width = Math.round(vw * dpr);
    cv.height = Math.round(vh * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // たては 9.5 マスくらい 見える(地図は 15 マス → 上下にも 少し 動かせる)
    tile = Math.max(vh / 9.5, vw / s.map.w);
    if (first) {
      // はじめは 入口の あたり
      camX = 0;
      camY = s.map.path[0].y * tile - vh * 0.35;
    } else {
      camX = cx * tile - vw / 2;
      camY = cy * tile - vh / 2;
    }
    clampCam();
    bgDirty = true;
  };
  const X = (p: Pt) => p.x * tile - camX;
  const Y = (p: Pt) => p.y * tile - camY;

  // ── 背景(1回 だけ 描いて おく)。街の 絵(床・れんが・樽・街灯・木)を 使う
  const BG_ART = ['assets/adventure/tile_floor.webp', 'assets/adventure/w2_floor.webp', 'assets/adventure/tile_wall.webp', 'assets/adventure/tile_walltop.webp', 'assets/adventure/town_crates.webp', 'assets/adventure/town_lamp.webp', 'assets/adventure/town_tree.webp', 'assets/adventure/town_well.webp', 'assets/adventure/town_flowers.webp', 'assets/adventure/town_hay.webp', ...(s.map.bg ? [s.map.bg] : [])];
  const paintBg = () => {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = s.map.w * tile;
    const H = s.map.h * tile;
    const c = document.createElement('canvas');
    c.width = Math.round(W * dpr);
    c.height = Math.round(H * dpr);
    const g = c.getContext('2d')!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const rng = mulberry32(20261210);
    const pat = (file: string, size: number) => {
      const i = im(file);
      if (!i) return null;
      const p = g.createPattern(i, 'repeat');
      p?.setTransform(new DOMMatrix().scale(size / i.naturalWidth));
      return p;
    };
    // 2026-12-23 企画者の 一枚絵(下水道): 絵を そのまま しく(道・入口・拠点も 絵の 中)
    const art = s.map.bg ? im(s.map.bg) : undefined;
    if (s.map.bg) {
      if (art?.complete && art.naturalWidth) g.drawImage(art, 0, 0, W, H);
      else {
        g.fillStyle = '#2a2c34';
        g.fillRect(0, 0, W, H);
      }
      bg = c;
      bgDirty = false;
      return;
    }
    // 地面(路地裏の 石の 床)
    g.fillStyle = pat('assets/adventure/tile_floor.webp', tile * 2.2) ?? '#2c2a34';
    g.fillRect(0, 0, W, H);
    // 2026-12-12 下水道: 青く くらい 床【仮】(Claude の 仮の 見た目)
    const SEW = s.map.id === 'sewer';
    if (SEW) {
      g.fillStyle = 'rgba(16,34,48,0.55)';
      g.fillRect(0, 0, W, H);
    }
    // 苔・水たまり(色むら)
    for (let i = 0; i < 70; i++) {
      const x = rng() * W;
      const y = rng() * H;
      const r = tile * (0.6 + rng() * 1.6);
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      const col = SEW ? (rng() < 0.6 ? '60,140,90' : '10,14,24') : rng() < 0.6 ? '70,110,60' : rng() < 0.5 ? '20,16,30' : '120,100,80';
      gr.addColorStop(0, `rgba(${col},0.35)`);
      gr.addColorStop(1, `rgba(${col},0)`);
      g.fillStyle = gr;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    const PS = mapPaths(s.map);
    const P = s.map.path;
    const stroke = (w: number, style: string | CanvasPattern, dy = 0) => {
      // 道が 何本か ある 時は ぜんぶ(下水道)
      for (const Q of PS) {
        g.beginPath();
        g.moveTo(Q[0].x * tile, Q[0].y * tile + dy);
        for (const p of Q.slice(1)) g.lineTo(p.x * tile, p.y * tile + dy);
        g.lineJoin = 'round';
        g.lineCap = 'round';
        g.lineWidth = w * tile;
        g.strokeStyle = style;
        g.stroke();
      }
    };
    if (SEW) {
      // 下水道: 道の 両がわに 緑の 水(道は 石の 通路)
      stroke(2.7, '#0c2a2a');
      stroke(2.5, '#1e6a5a');
      stroke(2.2, 'rgba(120,220,170,0.25)');
      stroke(1.75, 'rgba(0,0,0,0.45)', tile * 0.12);
      stroke(1.62, '#1a1c24');
      stroke(1.5, '#5a6070');
      stroke(1.36, pat('assets/adventure/tile_floor.webp', tile * 1.4) ?? '#7a8090');
      stroke(1.36, 'rgba(150,170,190,0.25)');
    } else {
      // 道(れんがの 道。かげ → ふち → れんが)
      stroke(1.75, 'rgba(0,0,0,0.35)', tile * 0.12);
      stroke(1.62, '#2a1c12');
      stroke(1.5, '#8a6a40');
      stroke(1.36, pat('assets/adventure/w2_floor.webp', tile * 1.6) ?? '#c8a060');
      stroke(1.36, 'rgba(60,40,20,0.18)');
    }
    // 道の 小石・ひび
    for (const P of PS) for (let i = 0; i < P.length - 1; i++) {
      for (let k = 0; k < 2; k++) {
        const a = P[i];
        const b = P[i + 1];
        const f = rng();
        const L = Math.hypot(b.x - a.x, b.y - a.y) || 1;
        const side = (rng() - 0.5) * 1.1;
        const x = (a.x + (b.x - a.x) * f - ((b.y - a.y) / L) * side) * tile;
        const y = (a.y + (b.y - a.y) * f + ((b.x - a.x) / L) * side) * tile;
        g.beginPath();
        g.ellipse(x, y, tile * (0.05 + rng() * 0.07), tile * (0.04 + rng() * 0.04), rng() * 3, 0, Math.PI * 2);
        g.fillStyle = SEW ? (rng() < 0.5 ? '#3a4050' : '#9aa4b4') : rng() < 0.5 ? '#7a5a38' : '#e8cc90';
        g.fill();
      }
    }
    // まわりの 建物(上の はし: れんがの かべ)
    const wall = pat('assets/adventure/tile_wall.webp', tile * 1.4);
    const roof = pat('assets/adventure/tile_walltop.webp', tile * 1.2);
    const distP = (x: number, y: number) => {
      let d = Infinity;
      for (const Q of PS) for (const p of Q) d = Math.min(d, Math.hypot(p.x - x, p.y - y));
      return d;
    };
    for (let x = 0; x < s.map.w; x += 1) {
      if (distP(x + 0.5, 0.6) < 2.2) continue;
      const h = 1.1 + (Math.floor(x / 3) % 2) * 0.4;
      g.fillStyle = wall ?? '#5a3030';
      g.fillRect(x * tile, 0, tile + 1, h * tile);
      g.fillStyle = roof ?? '#3a3040';
      g.fillRect(x * tile, 0, tile + 1, h * tile * 0.38);
      g.fillStyle = 'rgba(0,0,0,0.45)';
      g.fillRect(x * tile, h * tile, tile + 1, tile * 0.18);
      // 窓
      if ((x * 7) % 3 === 0) {
        g.fillStyle = '#16101c';
        g.fillRect(x * tile + tile * 0.28, h * tile * 0.5, tile * 0.44, tile * 0.34);
        g.fillStyle = '#ffd86a';
        g.fillRect(x * tile + tile * 0.32, h * tile * 0.5 + tile * 0.04, tile * 0.36, tile * 0.26);
      }
    }
    // 置ける 場所(土の 台と 小さな 立て札)
    for (const sp of s.map.slots) {
      const x = sp.x * tile;
      const y = sp.y * tile;
      g.beginPath();
      g.ellipse(x, y + tile * 0.08, tile * 0.72, tile * 0.48, 0, 0, Math.PI * 2);
      g.fillStyle = 'rgba(0,0,0,0.35)';
      g.fill();
      g.beginPath();
      g.ellipse(x, y, tile * 0.68, tile * 0.44, 0, 0, Math.PI * 2);
      g.fillStyle = '#6a4e32';
      g.fill();
      g.lineWidth = tile * 0.06;
      g.strokeStyle = '#2a1c12';
      g.stroke();
      g.beginPath();
      g.ellipse(x, y - tile * 0.04, tile * 0.56, tile * 0.32, 0, 0, Math.PI * 2);
      g.fillStyle = '#8a6a46';
      g.fill();
      // 2本の 道の 間の 場所: 金の ふち(2026-12-11 企画者「反対側の 道も 攻撃できる ポイント」)
      const tw = s.map.twin?.includes(s.map.slots.indexOf(sp));
      if (tw) {
        g.beginPath();
        g.ellipse(x, y, tile * 0.74, tile * 0.5, 0, 0, Math.PI * 2);
        g.lineWidth = tile * 0.08;
        g.strokeStyle = '#ffd23a';
        g.stroke();
      }
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2 + rng();
        g.beginPath();
        g.ellipse(x + Math.cos(a) * tile * 0.6, y + Math.sin(a) * tile * 0.38, tile * 0.09, tile * 0.06, 0, 0, Math.PI * 2);
        g.fillStyle = '#9a9aa8';
        g.fill();
        g.lineWidth = tile * 0.03;
        g.strokeStyle = '#2a2430';
        g.stroke();
      }
    }
    // 2本の 道の 間の しるし(⇄)
    for (const i of s.map.twin ?? []) {
      const sp = s.map.slots[i];
      const x = sp.x * tile - tile * 0.78;
      const y = sp.y * tile - tile * 0.3;
      g.beginPath();
      g.arc(x, y, tile * 0.2, 0, Math.PI * 2);
      g.fillStyle = '#ffd23a';
      g.fill();
      g.lineWidth = 2;
      g.strokeStyle = '#16101c';
      g.stroke();
      g.fillStyle = '#16101c';
      g.font = `900 ${Math.round(tile * 0.26)}px ${F}`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('⇄', x, y + 1);
      g.textBaseline = 'alphabetic';
    }
    // 飾り(樽・街灯・木・井戸・花・わら)。道と 置く 場所に かぶらない 所
    const props: { x: number; y: number; file: string; h: number }[] = [];
    const KINDS: [string, number, number][] = [
      ['assets/adventure/town_crates.webp', 1.1, 3],
      ['assets/adventure/town_lamp.webp', 1.5, 3],
      ['assets/adventure/town_tree.webp', 1.9, 2],
      ['assets/adventure/town_flowers.webp', 0.6, 2],
      ['assets/adventure/town_hay.webp', 1.0, 1],
      ['assets/adventure/town_well.webp', 1.5, 1],
    ];
    // 下水道は 木・花・わら・井戸 なし
    if (SEW) KINDS.splice(2, 4);
    const total = KINDS.reduce((a, k) => a + k[2], 0);
    for (let n = 0; n < 400 && props.length < 34; n++) {
      const x = 0.6 + rng() * (s.map.w - 1.2);
      const y = 1.6 + rng() * (s.map.h - 2);
      if (distP(x, y) < 1.5 || s.map.slots.some((q) => Math.hypot(q.x - x, q.y - y) < 1.3) || props.some((q) => Math.hypot(q.x - x, q.y - y) < 1.4)) continue;
      let r = rng() * total;
      const k = KINDS.find((q) => (r -= q[2]) < 0) ?? KINDS[0];
      props.push({ x, y, file: k[0], h: k[1] });
    }
    props.sort((a, b) => a.y - b.y);
    for (const q of props) {
      const i = im(q.file);
      if (!i) continue;
      const h = q.h * tile;
      const w = (h * i.naturalWidth) / i.naturalHeight;
      g.beginPath();
      g.ellipse(q.x * tile, q.y * tile, w * 0.4, h * 0.1, 0, 0, Math.PI * 2);
      g.fillStyle = 'rgba(0,0,0,0.35)';
      g.fill();
      g.drawImage(i, q.x * tile - w / 2, q.y * tile - h * 0.92, w, h);
    }
    // 入口(左の くらい トンネル。道ごと)
    for (const Q of PS) {
      const E = Q[0];
      const eg = g.createRadialGradient(0, E.y * tile, 0, 0, E.y * tile, tile * 1.8);
      eg.addColorStop(0, 'rgba(0,0,0,0.9)');
      eg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = eg;
      g.fillRect(0, E.y * tile - tile * 1.8, tile * 1.8, tile * 3.6);
    }
    // 拠点(さいご: 小さな 家)
    const B = P[P.length - 1];
    const bx = B.x * tile;
    const by = B.y * tile;
    g.fillStyle = 'rgba(0,0,0,0.4)';
    g.beginPath();
    g.ellipse(bx, by + tile * 0.5, tile * 1.1, tile * 0.3, 0, 0, Math.PI * 2);
    g.fill();
    g.lineWidth = tile * 0.08;
    g.strokeStyle = '#16101c';
    g.fillStyle = wall ?? '#8a4a3a';
    g.fillRect(bx - tile * 0.85, by - tile * 0.6, tile * 1.7, tile * 1.1);
    g.strokeRect(bx - tile * 0.85, by - tile * 0.6, tile * 1.7, tile * 1.1);
    g.beginPath();
    g.moveTo(bx - tile * 1.1, by - tile * 0.55);
    g.lineTo(bx, by - tile * 1.5);
    g.lineTo(bx + tile * 1.1, by - tile * 0.55);
    g.closePath();
    g.fillStyle = '#c8402e';
    g.fill();
    g.stroke();
    g.fillStyle = '#3a2418';
    g.fillRect(bx - tile * 0.25, by - tile * 0.15, tile * 0.5, tile * 0.65);
    g.fillStyle = '#ffd23a';
    g.font = `900 ${Math.round(tile * 0.32)}px ${F}`;
    g.textAlign = 'center';
    g.fillText('拠点', bx, by - tile * 0.72);
    // まわりを 少し くらく
    const vg = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.4, W / 2, H / 2, Math.max(W, H) * 0.7);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,0.4)');
    g.fillStyle = vg;
    g.fillRect(0, 0, W, H);
    bg = c;
    bgDirty = false;
  };

  // ── 下の 必殺技
  const skl = $('.skl');
  const drawSkills = () => {
    skl.innerHTML = DEF_SKILLS.map((k, i) => {
      const cd = s.skillCd[i];
      const on = mode === `skill${i}`;
      const a = i ? io.art('slime') : undefined;
      const deg = cd > 0 ? Math.round((cd / k.cd) * 360) : 0;
      return `<button class="sk" data-i="${i}" style="background:${i ? 'radial-gradient(circle at 40% 35%,#b8ffb0,#3a9a3a)' : 'radial-gradient(circle at 40% 35%,#fff6a0,#8a5cff 70%)'};${on ? 'box-shadow:inset 0 0 0 3px #fff,0 0 12px 4px #ffd23a' : ''}">${a ? `<img src="${assetUrl(a)}" style="width:44px;height:44px;object-fit:contain;pointer-events:none">` : '<span style="font-size:30px">⚡</span>'}${cd > 0 ? `<span class="cd" style="background:conic-gradient(#000a ${deg}deg,transparent 0)">${Math.ceil(cd)}</span>` : ''}</button>`;
    }).join('');
    skl.querySelectorAll<HTMLButtonElement>('.sk').forEach((b) =>
      b.addEventListener('click', () => {
        const i = Number(b.dataset.i);
        if (s.skillCd[i] > 0) return audio.se('tap', { pitch: 0.7 });
        mode = mode === `skill${i}` ? '' : (`skill${i}` as 'skill0' | 'skill1');
        ring = null;
        audio.se('tap');
        drawSkills();
        drawRing();
      }),
    );
  };

  // ── 輪の メニュー(2026-12-10 企画者「配置 できる ところ 触ると モンスターを 置ける。コインが 必要」)
  const coinTag = (n: number, ok = true) => `<span class="tag" style="${ok ? '' : 'color:#ff8a8a'}"><span class="coin"></span>${n}</span>`;
  const msg = $('.dmsg');
  const drawRing = () => {
    lay.innerHTML = '';
    msg.style.display = 'none';
    if (mode) {
      msg.style.display = 'block';
      msg.innerHTML = mode === 'rally' ? '道を さわって 動かす 場所を 決める（緑の 丸の 中）' : `${DEF_SKILLS[mode === 'skill0' ? 0 : 1].name}：${DEF_SKILLS[mode === 'skill0' ? 0 : 1].note} → 地図を さわる`;
      return;
    }
    if (!ring) return;
    const sp = slotPos(s, ring.slot);
    // 置く 時は しるし(道・近 など)が 重ならない ように 少し 広く
    // 進化を えらぶ 時は ボタンが 4つ → 広く(2026-12-11 企画者「集合と レベルアップ 重なっちゃってる」)
    const ht = s.towers.find((t) => t.slot === ring!.slot);
    const R = ht ? (needsBranch(ht) ? 86 : 64) : 80;
    const cx = Math.max(R + 34, Math.min(vw - R - 34, X(sp)));
    const cy = Math.max(R + 40, Math.min(vh - R - 30, Y(sp)));
    // 2026-12-11 企画者「黄色い 丸い 枠と 青い 丸い 枠 よく わからない」→ 輪の 飾りの 黄色い 点線は やめた(丸い 枠は 攻撃が とどく 範囲 だけ)
    const add = (ang: number, html: string, cls: string, act: () => void) => {
      const b = document.createElement('button');
      b.className = `rbtn ${cls}`;
      b.style.left = `${cx + Math.cos(ang) * R}px`;
      b.style.top = `${cy + Math.sin(ang) * R}px`;
      b.style.pointerEvents = 'auto';
      b.innerHTML = html;
      b.addEventListener('pointerdown', (e) => e.stopPropagation());
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        act();
      });
      lay.appendChild(b);
    };
    const tip = (t: string) => {
      const d = document.createElement('div');
      d.className = 'tip';
      d.innerHTML = t;
      lay.appendChild(d);
      // ボタンに かぶらない 所(上 → 下 → 右 → 左 → すみ)。画面から はみ出さない
      // 2026-12-11 企画者「レベルアップ する とき 文字が 重なっちゃってる」→ ボタンの 四角に かぶる 所は つかわない
      const w = d.offsetWidth;
      const h = d.offsetHeight;
      const bx0 = cx - R - 34;
      const bx1 = cx + R + 34;
      const by0 = cy - R - 42;
      const by1 = cy + R + 46;
      const fit = (l: number, t: number): [number, number] => [Math.max(w / 2 + 4, Math.min(vw - w / 2 - 4, l)), Math.max(48, Math.min(vh - h - 4, t))];
      const cands: [number, number][] = [
        fit(cx, by0 - h - 2),
        fit(cx, by1 + 2),
        fit(bx1 + 4 + w / 2, cy - h / 2),
        fit(bx0 - 4 - w / 2, cy - h / 2),
        fit(w / 2 + 4, 48),
        fit(vw - w / 2 - 4, 48),
        fit(w / 2 + 4, vh - h - 4),
        fit(vw - w / 2 - 4, vh - h - 4),
      ];
      const box = (l: number, t: number, x0: number, y0: number, x1: number, y1: number) => Math.max(0, Math.min(l + w / 2, x1) - Math.max(l - w / 2, x0)) * Math.max(0, Math.min(t + h, y1) - Math.max(t, y0));
      // 青い 範囲の 丸にも なるべく かぶせない(2026-12-11 企画者「攻撃が とどく 範囲が 見やすい ように、レベルアップ 重ならない 方が いい」)
      const ht2 = s.towers.find((t) => t.slot === ring!.slot);
      const rc = ht2 ? towerPos(s, ht2) ?? ht2.rally ?? slotPos(s, ht2.slot) : null;
      const rr = ht2 ? Math.max(towerRange(ht2), nextRange(ht2, ring?.pick)) * tile : 0;
      const hits = ([l, t]: [number, number]) => box(l, t, bx0, by0, bx1, by1) * 4 + (rc ? box(l, t, X(rc) - rr, Y(rc) - rr, X(rc) + rr, Y(rc) + rr) : 0);
      const [left, top] = cands.find((c) => hits(c) === 0) ?? cands.reduce((a, b) => (hits(b) < hits(a) ? b : a));
      d.style.left = `${left}px`;
      d.style.top = `${top}px`;
    };
    const here = s.towers.find((t) => t.slot === ring!.slot);
    const twinHere = !!s.map.twin?.includes(ring.slot);
    if (!here) {
      // 置く: 編成の モンスターを 輪に ならべる。1回 さわると 説明・もう1回で 置く
      const n = team.length;
      team.forEach((k, i) => {
        const u = DEF_UNITS[k];
        const ok = s.points >= u.cost;
        const on = ring!.pick === k;
        const a = io.art(k);
        add(-Math.PI / 2 + (i / n) * Math.PI * 2, `${markTag(k)}${a ? `<img src="${assetUrl(a)}">` : k}${coinTag(u.cost, ok)}${on && ok ? '<span class="ok">✔</span>' : ''}`, `${ok ? '' : 'off'} ${on ? 'on' : ''}`, () => {
          if (ring!.pick === k) {
            if (place(s, k, ring!.slot)) {
              audio.se('select');
              const p = slotPos(s, ring!.slot);
              fx.push({ t: 0, max: 0.4, draw: (c, q) => ringFx(c, p, 0.3 + q * 0.8, `rgba(255,210,58,${1 - q})`, 4) });
              ring = null;
            } else audio.se('tap', { pitch: 0.7 });
          } else {
            ring!.pick = k;
            audio.se('tap');
          }
          drawRing();
        });
      });
      if (ring.pick) {
        const u = DEF_UNITS[ring.pick];
        const g = guardOf(u);
        tip(`<b style="color:#ffd23a">${u.name}</b>　${u.note}<br><small>${markTag(ring.pick, 'kd2')} ${styleMark(ring.pick).long}${g.n > 1 ? `（${g.n}体）` : ''}・もう一度 さわると 置く</small>${twinHere ? TWIN_TIP : ''}`);
      } else if (twinHere) tip(`<b style="color:#ffd23a">⇄ 2本の 道の 間</b>${TWIN_TIP}`);
      return;
    }
    // 置いた モンスター: 上 = 強化(Lv.3 は 進化 2つ)・左 = 集合場所・下 = 売る
    const u = unitOf(here);
    const name = here.branch ? BRANCHES[here.kind]?.[here.branch === 'a' ? 0 : 1] ?? u.name : u.name;
    const max = here.lv >= DEF_MAX_LV;
    const cost = max ? 0 : upgradeCost(here.kind, here.lv);
    const can = !max && s.points >= cost;
    const confirm = (key: string, run: () => void) => {
      if (ring!.pick === key) run();
      else {
        ring!.pick = key;
        audio.se('tap');
      }
      drawRing();
    };
    const doUp = (b?: 'a' | 'b') => {
      if (upgrade(s, here.id, b)) {
        audio.se('select');
        const p = towerPos(s, here) ?? slotPos(s, here.slot);
        fx.push({ t: 0, max: 0.5, draw: (c, q) => ringFx(c, p, 0.3 + q * 0.9, `rgba(255,255,255,${1 - q})`, 5) });
        levelUp(here.id, here.lv);
        // 強化 したら 輪を 閉じて 演出を 見せる
        ring = null;
      } else audio.se('tap', { pitch: 0.7 });
    };
    // ボタンに 文字を つける(2026-12-10 企画者「どこを 押すか 分かりづらい」)
    const lb = (t: string) => `<span class="lb">${t}</span>`;
    if (max) add(-Math.PI / 2, `<span style="font-size:15px">MAX</span>${lb('最大')}`, 'off', () => {});
    else if (needsBranch(here))
      (['a', 'b'] as const).forEach((b, i) =>
        add(-Math.PI / 2 + (i ? 0.45 : -0.45), `<span style="font-size:${i ? 18 : 20}px">${i ? '✦' : '⚔'}</span>${lb(i ? '進化B' : '進化A')}${coinTag(cost, can)}${ring!.pick === `br${b}` && can ? '<span class="ok">✔</span>' : ''}`, `${can ? '' : 'off'} ${ring!.pick === `br${b}` ? 'on' : ''}`, () => confirm(`br${b}`, () => doUp(b))),
      );
    else add(-Math.PI / 2, `<span style="font-size:18px">⬆</span>${lb('強化')}${coinTag(cost, can)}${ring.pick === 'up' && can ? '<span class="ok">✔</span>' : ''}`, `${can ? '' : 'off'} ${ring.pick === 'up' ? 'on' : ''}`, () => confirm('up', () => doUp()));
    if (!u.perch) add(Math.PI, `<span style="font-size:18px">🚩</span>${lb('集合')}`, '', () => {
      mode = 'rally';
      rallyOf = here.id;
      ring = null;
      audio.se('tap');
      drawRing();
    });
    add(Math.PI / 2, `<span style="font-size:17px">💰</span>${lb('売る')}${coinTag(Math.floor(here.spent / 2))}${ring.pick === 'sell' ? '<span class="ok">✔</span>' : ''}`, ring.pick === 'sell' ? 'on' : '', () =>
      confirm('sell', () => {
        sell(s, here.id);
        audio.se('back');
        ring = null;
      }),
    );
    // 何が どれだけ 強く なるか(2026-12-10 企画者「何が 強くなるか 分かりづらい」)
    const p = ring.pick;
    const again = '<br><small style="color:#ffd23a">もう一度 さわると 決まる</small>';
    const rmul = here.twin ? TWIN_RANGE : 1;
    if (p === 'sell') tip(`<b>売る</b>（コインが 半分 もどる）${again}`);
    else if (max) tip(`<b style="color:#ffd23a">${name}</b> Lv.${here.lv}（最大）${statTable(here.kind, here.lv, here.branch, here.kind, here.lv, here.branch, rmul)}`);
    else if (needsBranch(here)) {
      // 進化は 2つを ならべて 見せる(2026-12-10 企画者「進化の ⚔ と ✦ が 分かりづらい」)
      const col = (b: 'a' | 'b', i: number) =>
        `<div style="flex:1;padding:4px 6px;border-radius:8px;border:2px solid ${p === `br${b}` ? '#ffd23a' : '#ffffff33'};background:${p === `br${b}` ? '#ffd23a22' : 'transparent'}"><b style="color:${i ? '#7ad8ff' : '#ffd23a'}">${i ? '✦ 進化B' : '⚔ 進化A'}</b><br>${BRANCHES[here.kind]?.[i] ?? ''}<br><small>${branchNote(here.kind, b)}</small>${statTable(here.kind, here.lv, here.branch, here.kind, here.lv + 1, b, rmul)}</div>`;
      tip(`<b style="color:#ffd23a">${name}</b> Lv.${here.lv} → Lv.${here.lv + 1}：進化を 1つ えらぶ<div style="display:flex;gap:6px;margin-top:4px;white-space:normal;width:300px;font-size:12px">${col('a', 0)}${col('b', 1)}</div>${RANGE_KEY(here.lv + 1)}${p ? again : ''}`);
    } else tip(`<b style="color:#ffd23a">${name}</b> Lv.${here.lv} → <b style="color:#8aff9a">Lv.${here.lv + 1}</b>　⬆強化 で こう なる${statTable(here.kind, here.lv, here.branch, here.kind, here.lv + 1, here.branch, rmul)}${RANGE_KEY(here.lv + 1)}${p === 'up' ? again : ''}`);
  };

  // ── さわる(ドラッグで 地図を 動かす・タップで 置く/えらぶ)
  let down: { x: number; y: number; cx: number; cy: number; drag: boolean } | null = null;
  cv.addEventListener('pointerdown', (e) => {
    down = { x: e.clientX, y: e.clientY, cx: camX, cy: camY, drag: false };
  });
  cv.addEventListener('pointermove', (e) => {
    if (!down) return;
    const dx = e.clientX - down.x;
    const dy = e.clientY - down.y;
    if (!down.drag && Math.hypot(dx, dy) > 9) {
      down.drag = true;
      // 地図を 動かしたら 輪を 閉じる
      if (ring) {
        ring = null;
        drawRing();
      }
    }
    if (down.drag) {
      camX = down.cx - dx;
      camY = down.cy - dy;
      clampCam();
    }
  });
  const endDrag = () => {
    down = null;
  };
  cv.addEventListener('pointercancel', endDrag);
  cv.addEventListener('pointerup', (e) => {
    const d = down;
    down = null;
    if (!d || d.drag || done || paused) return;
    const r = cv.getBoundingClientRect();
    const mx = (e.clientX - r.left + camX) / tile;
    const my = (e.clientY - r.top + camY) / tile;
    if (mode === 'rally') {
      if (setRally(s, rallyOf, { x: mx, y: my })) audio.se('select');
      else audio.se('tap', { pitch: 0.7 });
      mode = '';
      drawRing();
      return;
    }
    if (mode === 'skill0' || mode === 'skill1') {
      const i = mode === 'skill0' ? 0 : 1;
      if (useSkill(s, i, { x: mx, y: my })) audio.se('select');
      else audio.se('tap', { pitch: 0.7 });
      mode = '';
      drawSkills();
      drawRing();
      return;
    }
    // 道に いる モンスターを さわると そのまま 動かせる(集合と 同じ。2026-12-11 企画者「道に 出して いる モンスター タップして 触っても 集合みたいに 動かせる ように」)
    let slot = s.map.slots.findIndex((p) => Math.hypot(p.x - mx, p.y - my) < 0.75);
    const near = slot < 0 || Math.hypot(s.map.slots[slot].x - mx, s.map.slots[slot].y - my) > 0.45;
    if (near) {
      const m = s.soldiers
        .filter((x) => x.tower && x.deadT <= 0 && Math.hypot(x.x - mx, x.y - my) < 0.6)
        .sort((a, b) => Math.hypot(a.x - mx, a.y - my) - Math.hypot(b.x - mx, b.y - my))[0];
      const t = m && s.towers.find((x) => x.id === m.tower);
      if (t && !unitOf(t).perch) {
        mode = 'rally';
        rallyOf = t.id;
        ring = null;
        audio.se('tap');
        drawRing();
        return;
      }
    }
    if (slot >= 0 && ring?.slot !== slot) {
      ring = { slot, pick: '' };
      audio.se('tap');
    } else ring = null;
    drawRing();
  });

  const ringFx = (c: CanvasRenderingContext2D, p: Pt, r: number, col: string, w = 2) => {
    c.beginPath();
    c.arc(X(p), Y(p), r * tile, 0, Math.PI * 2);
    c.strokeStyle = col;
    c.lineWidth = w;
    c.stroke();
  };
  const banner = (c: CanvasRenderingContext2D, text: string, k: number) => {
    c.globalAlpha = k < 0.15 ? k / 0.15 : k > 0.8 ? (1 - k) / 0.2 : 1;
    c.font = `900 ${Math.round(Math.min(44, tile * 0.9))}px ${F}`;
    c.textAlign = 'center';
    c.lineWidth = 8;
    c.strokeStyle = '#16101c';
    c.strokeText(text, vw / 2, vh * 0.42);
    c.fillStyle = '#ffd23a';
    c.fillText(text, vw / 2, vh * 0.42);
    c.globalAlpha = 1;
  };
  // ── 向き(2026-12-10 企画者「移動方向と 攻撃方向に ちゃんと 向いて」)。絵は 右向き か 正面 → 左へ 行く 時は 左右反転
  const face = new Map<string, number>();
  const look = (key: string, dx: number) => {
    if (Math.abs(dx) > 0.03) face.set(key, dx > 0 ? 1 : -1);
    return face.get(key) ?? 1;
  };
  /** 撃った 相手(兵の 向き) */
  const aim = new Map<number, { x: number; y: number; t: number }>();
  /** 攻撃の ふみこみ(兵・敵) */
  const lunge = new Map<string, { x: number; y: number; t: number }>();
  // 画面の ゆれ
  let shakeT = 0;
  let shakeMag = 0;
  const fc: FxCtx = {
    push: (f) => fx.push(f),
    X: (p) => X(p),
    Y: (p) => Y(p),
    tile: () => tile,
    im: (file) => im(file),
    shake: (sec, mag) => {
      shakeT = Math.max(shakeT, sec);
      shakeMag = Math.max(shakeT > 0 ? shakeMag : 0, mag);
    },
  };
  for (const a of FX_ART) im(a);
  /**
   * Lv UP の 演出(2026-12-10 企画者「モンスターの レベルアップが 分かりづらい」)。
   * 道の モンスター ぜんぶに 光の 柱・キラキラ・「LEVEL UP!」と 新しい Lv(Lv の 色)
   */
  const levelUp = (towerId: number, lv: number) => {
    audio.se('koBlast', { pitch: 1.6 });
    const col = LV_LOOK[lv]?.glow ?? '#ffffff';
    const at = () => {
      const t = s.towers.find((x) => x.id === towerId);
      return t ? s.soldiers.filter((m) => m.tower === t.id && m.deadT <= 0).map((m) => ({ x: m.x, y: m.y })) : [];
    };
    const seeds = Array.from({ length: 14 }, (_, i) => ({ a: (i / 14) * Math.PI * 2, r: 0.3 + Math.random() * 0.4, v: 0.8 + Math.random() * 0.8 }));
    fx.push({
      t: 0,
      max: 1.4,
      draw: (c, q) => {
        for (const p of at()) {
          const x = X(p);
          const y = Y(p);
          // 光の 柱
          if (q < 0.6) {
            const k = q / 0.6;
            const w = tile * 0.9 * (1 - k * 0.6);
            const g = c.createLinearGradient(0, y - tile * 3, 0, y);
            g.addColorStop(0, `${col}00`);
            g.addColorStop(0.5, `${col}aa`);
            g.addColorStop(1, '#ffffffee');
            c.globalAlpha = 1 - k;
            c.fillStyle = g;
            c.fillRect(x - w / 2, y - tile * 3, w, tile * 3);
            c.globalAlpha = 1;
          }
          // 足もとの 輪が 広がる
          c.globalAlpha = Math.max(0, 1 - q * 1.5);
          c.beginPath();
          c.ellipse(x, y, tile * (0.3 + q * 1.2), tile * (0.12 + q * 0.45), 0, 0, Math.PI * 2);
          c.strokeStyle = col;
          c.lineWidth = 4;
          c.stroke();
          // キラキラ(上へ 飛ぶ)
          c.globalAlpha = Math.max(0, 1 - q);
          c.fillStyle = col;
          for (const sd of seeds) {
            const sx = x + Math.cos(sd.a) * sd.r * tile * (1 + q);
            const sy = y - tile * 0.4 + Math.sin(sd.a) * sd.r * tile * 0.5 - q * sd.v * tile * 1.6;
            const r = tile * 0.08 * (1 - q * 0.5);
            c.beginPath();
            c.moveTo(sx, sy - r * 2);
            c.lineTo(sx + r * 0.6, sy);
            c.lineTo(sx, sy + r * 2);
            c.lineTo(sx - r * 0.6, sy);
            c.closePath();
            c.fill();
          }
          c.globalAlpha = 1;
        }
        // 文字(はじめに ぽんっと 大きく)
        const p0 = at()[0];
        if (!p0) return;
        const pop = q < 0.15 ? 0.6 + (q / 0.15) * 0.6 : q < 0.25 ? 1.2 - ((q - 0.15) / 0.1) * 0.2 : 1;
        // 上の 数字の 枠に かくれない ように
        const ty = Math.max(96, Y(p0) - tile * 1.5 - q * tile * 0.4);
        c.globalAlpha = q > 0.75 ? (1 - q) / 0.25 : 1;
        c.textAlign = 'center';
        c.lineWidth = 6;
        c.strokeStyle = '#16101c';
        c.font = `900 ${Math.round(tile * 0.5 * pop)}px ${F}`;
        c.strokeText('LEVEL UP!', X(p0), ty);
        c.fillStyle = '#ffffff';
        c.fillText('LEVEL UP!', X(p0), ty);
        c.font = `900 ${Math.round(tile * 0.4 * pop)}px ${F}`;
        c.strokeText(`Lv.${lv}`, X(p0), ty + tile * 0.45);
        c.fillStyle = col;
        c.fillText(`Lv.${lv}`, X(p0), ty + tile * 0.45);
        c.globalAlpha = 1;
      },
    });
  };
  const onEvent = (e: DefEvent) => {
    if (e.kind === 'shot') {
      aim.set(e.tower, { x: e.to.x, y: e.to.y, t: s.t });
      const m = s.soldiers.find((x) => x.tower === e.tower && x.deadT <= 0);
      if (m) lunge.set(`s${m.id}`, { x: e.to.x, y: e.to.y, t: s.t });
      // モンスターごとの 攻撃の 演出(2026-12-10 企画者「かっこよく 楽しく」)
      const tw = s.towers.find((x) => x.id === e.tower);
      shotFx(fc, e.unit, e.attack, e.from, e.to, e.hits, tw ? towerRange(tw) : DEF_UNITS[e.unit].range, tw ? unitOf(tw).area ?? 1 : 1);
    } else if (e.kind === 'boom') {
      boomFx(fc, e.unit, e.at, e.hits, e.area);
      if (e.unit === 'kaminari') audio.se('koBlast');
    } else if (e.kind === 'counter') {
      counterFx(fc, e.at, e.to);
    } else if (e.kind === 'burst') {
      audio.se('koBlast');
      burstFx(fc, e.at, e.area);
    } else if (e.kind === 'grounded') {
      groundFx(fc, e.at);
    } else if (e.kind === 'seal') {
      sealFx(fc, e.at);
    } else if (e.kind === 'execute') {
      executeFx(fc, e.at);
      audio.se('koBlast');
    } else if (e.kind === 'heal') {
      healFx(fc, e.at);
    } else if (e.kind === 'bind') {
      bindFx(fc, e.at);
    } else if (e.kind === 'mirror') {
      mirrorFx(fc, e.from, e.to);
    } else if (e.kind === 'kill') {
      killFx(fc, e.at, !!DEF_FOES[e.foe]?.boss);
      fx.push({
        t: 0,
        max: 0.8,
        draw: (c, k) => {
          const x = X(e.at);
          const y = Y(e.at) - tile * 0.4 - k * tile * 0.7;
          c.globalAlpha = 1 - k;
          c.beginPath();
          c.arc(x - tile * 0.2, y - tile * 0.1, tile * 0.13, 0, Math.PI * 2);
          c.fillStyle = '#ffcc22';
          c.fill();
          c.strokeStyle = '#5a3a00';
          c.lineWidth = 2;
          c.stroke();
          c.font = `900 ${Math.round(tile * 0.36)}px ${F}`;
          c.textAlign = 'left';
          c.lineWidth = 4;
          c.strokeStyle = '#16101c';
          c.strokeText(`${e.pts}`, x - tile * 0.04, y);
          c.fillStyle = '#ffd23a';
          c.fillText(`${e.pts}`, x - tile * 0.04, y);
          c.globalAlpha = 1;
        },
      });
    } else if (e.kind === 'leak') {
      audio.se('tap', { pitch: 0.5 });
      fx.push({
        t: 0,
        max: 0.4,
        draw: (c, k) => {
          c.fillStyle = `rgba(200,20,40,${0.35 * (1 - k)})`;
          c.fillRect(0, 0, vw, vh);
        },
      });
    } else if (e.kind === 'wave') {
      audio.se('select');
      const text = e.bonus ? `WAVE ${e.wave}！ 早よび +${e.bonus}` : `WAVE ${e.wave}${e.wave === s.waves.length ? ' ボスが 来る！' : ''}`;
      fx.push({ t: 0, max: 1.6, draw: (c, k) => banner(c, text, k) });
    } else if (e.kind === 'thunder') {
      audio.se('koBlast');
      thunderFx(fc, e.at, THUNDER_R);
    } else if (e.kind === 'help') {
      audio.se('select');
      fx.push({ t: 0, max: 0.5, draw: (c, k) => ringFx(c, e.at, 0.2 + k, `rgba(138,255,154,${1 - k})`, 4) });
    } else if (e.kind === 'foeHit') {
      lunge.set(`f${e.foe}`, { x: e.at.x, y: e.at.y, t: s.t });
    } else if (e.kind === 'melee') {
      lunge.set(`s${e.by}`, { x: e.at.x, y: e.at.y, t: s.t });
      meleeFx(fc, e.unit, e.at);
    } else if (e.kind === 'soldierDown') fx.push({ t: 0, max: 0.4, draw: (c, k) => ringFx(c, e.at, 0.15 + k * 0.4, `rgba(255,106,106,${1 - k})`, 3) });
    else if (e.kind === 'won' || e.kind === 'lost') end(e.kind === 'won');
  };

  const panel = (html: string) => {
    const box = document.createElement('div');
    box.style.cssText = `position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(440px,86vw);text-align:center;background:linear-gradient(#4a3a2c,#2a1f17);border:4px solid #16101c;box-shadow:inset 0 0 0 3px #8a6c4a,0 6px 0 #000a;border-radius:16px;padding:16px;z-index:5;font-weight:900`;
    box.innerHTML = html;
    ov.appendChild(box);
    return box;
  };
  const end = (won: boolean) => {
    done = true;
    ring = null;
    drawRing();
    const coins = won ? io.win(s.map.id) : 0;
    audio.se(won ? 'koBlast' : 'back');
    const box = panel(`<h2 style="margin:0 0 8px;color:${won ? '#ffd23a' : '#ff8a9a'};text-shadow:0 2px 0 #000">${won ? `${s.map.name}を 守った！` : '守れなかった…'}</h2>
      <div style="margin-bottom:12px">${won ? `ごほうび コイン +${coins.toLocaleString()}` : `WAVE ${s.wave}/${s.waves.length} まで`}</div>
      <div style="display:flex;gap:10px;justify-content:center"><button class="again" style="${BTN};background:#7ad8ff">もう一度</button><button class="home" style="${BTN};background:#ffd23a">街へ もどる</button></div>`);
    box.querySelector('.again')!.addEventListener('click', () => {
      audio.se('tap');
      close();
      showTeam(root, io, stage);
    });
    box.querySelector('.home')!.addEventListener('click', () => {
      audio.se('back');
      close();
    });
  };

  $('.pause').addEventListener('click', () => {
    if (done || paused) return;
    paused = true;
    audio.se('tap');
    const box = panel(`<h2 style="margin:0 0 12px;color:#ffd23a;text-shadow:0 2px 0 #000">ポーズ</h2>
      <div style="display:flex;gap:10px;justify-content:center"><button class="quit" style="${BTN};background:#c8bcd8">やめる</button><button class="back" style="${BTN};background:#ffd23a">つづける</button></div>`);
    box.querySelector('.back')!.addEventListener('click', () => {
      audio.se('tap');
      paused = false;
      last = performance.now();
      box.remove();
    });
    box.querySelector('.quit')!.addEventListener('click', () => {
      audio.se('back');
      close();
    });
  });
  // ── 撮影用(確認用 だけ。2026-12-11 企画者「撮影用の ボタン 作って」。SNS の 動画を 撮りやすく)
  if (io.dev) {
    const cam = $('.cam');
    let panel: HTMLDivElement | null = null;
    const closeP = () => {
      panel?.remove();
      panel = null;
    };
    const act: [string, () => void][] = [
      ['🙈 表示を 消す（右下の うすい 丸で もどす）', () => {
        ov.classList.add('clean');
        ring = null;
        mode = '';
        drawRing();
        const off = document.createElement('button');
        off.className = 'camOff';
        off.style.right = `calc(${SR} + 6px)`;
        off.style.bottom = `calc(${SB} + 6px)`;
        off.addEventListener('pointerdown', (e) => e.stopPropagation());
        off.addEventListener('click', () => {
          ov.classList.remove('clean');
          off.remove();
        });
        ov.appendChild(off);
      }],
      ['💰 コイン +1000', () => (s.points += 1000)],
      ['⬆ 置いた 仲間を ぜんぶ Lv.5', () => {
        const keep = s.points;
        for (const t of s.towers) {
          s.points = 1e9;
          while (t.lv < DEF_MAX_LV && upgrade(s, t.id, needsBranch(t) ? (t.id % 2 ? 'a' : 'b') : undefined));
          levelUp(t.id, t.lv);
        }
        s.points = keep;
      }],
      ['👹 すぐ ボス WAVE', () => {
        s.queue.length = 0;
        s.foes.length = 0;
        s.phase = 'ready';
        s.wait = Infinity;
        s.wave = s.waves.length - 1;
        startWave(s);
      }],
      ['🌊 敵を たくさん 出す', () => {
        const kinds = ['mudimp', 'boar', 'gator', 'rhino', 'hornet', 'gorilla'];
        for (let i = 0; i < 30; i++) s.queue.push({ kind: kinds[i % kinds.length], at: i * 0.35, wave: Math.max(1, s.wave) });
        if (s.phase === 'ready') s.phase = 'wave';
      }],
      ['⚡ 必殺技を すぐ 使える', () => (s.skillCd = s.skillCd.map(() => 0))],
      ['❤ 拠点の 体力 もどす', () => (s.baseHp = BASE_HP)],
    ];
    cam.addEventListener('click', (e) => {
      e.stopPropagation();
      if (panel) return closeP();
      panel = document.createElement('div');
      panel.className = 'camp';
      panel.style.right = `calc(${SR} + 8px)`;
      panel.style.top = `calc(${ST} + 44px)`;
      for (const [label, fn] of act) {
        const b = document.createElement('button');
        b.textContent = label;
        b.addEventListener('click', (ev) => {
          ev.stopPropagation();
          fn();
          audio.se('select');
          closeP();
        });
        panel.appendChild(b);
      }
      panel.addEventListener('pointerdown', (ev) => ev.stopPropagation());
      ov.appendChild(panel);
      audio.se('tap');
    });
  }
  $('.spd').addEventListener('click', () => {
    speed = speed === 1 ? 2 : 1;
    $('.spd').textContent = `×${speed}`;
    audio.se('tap');
  });

  // ── WAVE を 呼ぶ ボタン(入口の 上。早く 呼ぶと ボーナス)
  const call = document.createElement('button');
  call.className = 'call';
  ov.appendChild(call);
  call.addEventListener('pointerdown', (e) => e.stopPropagation());
  call.addEventListener('click', () => {
    if (paused || done) return;
    if (startWave(s) >= 0) audio.se('select');
  });
  let callKey = '';
  const placeCall = () => {
    // 輪の メニューを 開いて いる 間は かくす(ボタンに かぶらない ように)
    const show = canCall(s) && !done && !ring;
    call.style.display = show ? 'block' : 'none';
    if (!show) return;
    const E = pathAt(s, 1.4);
    call.style.left = `${Math.max(40, Math.min(vw - 40, X(E)))}px`;
    call.style.top = `${Math.max(90, Math.min(vh - 40, Y(E)))}px`;
    const eb = earlyBonus(s);
    const wait = s.phase === 'ready' && s.wait !== Infinity ? s.wait / WAVE_GAP : 0;
    const key = `${eb}|${Math.round(wait * 60)}|${s.wave}`;
    if (key === callKey) return;
    callKey = key;
    call.style.background = wait > 0 ? `conic-gradient(#ffd23a ${Math.round((1 - wait) * 360)}deg,transparent 0),radial-gradient(circle at 40% 35%,#ff8a6a,#c8281e 60%,#6a0e0a)` : '';
    call.innerHTML = `💀${s.wave === 0 ? '<span class="bn">TAP で 開始</span>' : eb ? `<span class="bn">早よび <span class="coin"></span>+${eb}</span>` : ''}`;
  };

  /** Lv で 色を 変えた 絵(2026-12-10 企画者「レベルアップ したの 分かりづらい から モンスターの 色 変えられる？」)。作った 絵は とっておく */
  const tints = new Map<string, { c: HTMLCanvasElement; pad: number }>();
  const tinted = (file: string | undefined, lv: number) => {
    const g = im(file);
    if (!g || !file) return undefined;
    const look = LV_LOOK[lv];
    if (!look) return { c: g as CanvasImageSource, w: g.naturalWidth, h: g.naturalHeight, pad: 0 };
    const key = `${file}|${lv}`;
    let t = tints.get(key);
    if (!t) {
      const S = 160 / Math.max(g.naturalWidth, g.naturalHeight);
      const w = Math.round(g.naturalWidth * S);
      const h = Math.round(g.naturalHeight * S);
      const pad = 16;
      // 色を 変える
      const a = document.createElement('canvas');
      a.width = w;
      a.height = h;
      const ac = a.getContext('2d')!;
      ac.drawImage(g, 0, 0, w, h);
      const d = ac.getImageData(0, 0, w, h);
      const px = d.data;
      const [tr, tg, tb] = look.tint;
      for (let i = 0; i < px.length; i += 4) {
        const R = px[i];
        const G = px[i + 1];
        const B = px[i + 2];
        // 明るさ だけ のこして 色を ぬり、もとの 色と まぜる
        const l = Math.min(1.25, ((0.3 * R + 0.59 * G + 0.11 * B) / 255) * 1.35);
        px[i] = Math.min(255, R * (1 - look.mix) + tr * l * look.mix);
        px[i + 1] = Math.min(255, G * (1 - look.mix) + tg * l * look.mix);
        px[i + 2] = Math.min(255, B * (1 - look.mix) + tb * l * look.mix);
      }
      ac.putImageData(d, 0, 0);
      // まわりの 光(ふちどり)
      const sil = document.createElement('canvas');
      sil.width = w;
      sil.height = h;
      const sc = sil.getContext('2d')!;
      sc.drawImage(g, 0, 0, w, h);
      sc.globalCompositeOperation = 'source-in';
      sc.fillStyle = look.glow;
      sc.fillRect(0, 0, w, h);
      const c = document.createElement('canvas');
      c.width = w + pad * 2;
      c.height = h + pad * 2;
      const cc = c.getContext('2d')!;
      for (let k = 0; k < 16; k++) {
        const an = (k / 16) * Math.PI * 2;
        cc.globalAlpha = 0.35;
        cc.drawImage(sil, pad + Math.cos(an) * 13, pad + Math.sin(an) * 13);
        cc.globalAlpha = 0.6;
        cc.drawImage(sil, pad + Math.cos(an) * 8, pad + Math.sin(an) * 8);
        cc.globalAlpha = 1;
        cc.drawImage(sil, pad + Math.cos(an) * 4, pad + Math.sin(an) * 4);
      }
      cc.drawImage(a, pad, pad);
      t = { c, pad };
      tints.set(key, t);
    }
    return { c: t.c as CanvasImageSource, w: t.c.width, h: t.c.height, pad: t.pad };
  };
  const drawSprite = (file: string | undefined, x: number, y: number, h: number, flip = false, filter = '', lv = 1) => {
    const g = tinted(file, lv);
    if (!g) return false;
    // 光の ぶん 少し 大きく(中の 絵の 大きさは 同じ)
    const inner = g.h - g.pad * 2;
    const k = h / inner;
    const W = g.w * k;
    const H = g.h * k;
    ctx.save();
    if (filter) ctx.filter = filter;
    ctx.translate(x, y);
    if (flip) ctx.scale(-1, 1);
    ctx.drawImage(g.c, -W / 2, -h - g.pad * k, W, H);
    ctx.restore();
    return true;
  };
  const shadow = (x: number, y: number, r: number) => {
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * 0.35, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.fill();
  };
  const hpBar = (x: number, y: number, w: number, k: number, col: string) => {
    ctx.fillStyle = '#16101c';
    ctx.fillRect(x - w / 2 - 1.5, y - 1.5, w + 3, 7);
    ctx.fillStyle = '#5a1018';
    ctx.fillRect(x - w / 2, y, w, 4);
    ctx.fillStyle = col;
    ctx.fillRect(x - w / 2, y, w * Math.max(0, Math.min(1, k)), 4);
  };

  const draw = () => {
    if (bgDirty || !bg) paintBg();
    ctx.fillStyle = '#100c14';
    ctx.fillRect(0, 0, vw, vh);
    // 画面の ゆれ(大きな 攻撃・カミナリ・ボス)
    ctx.save();
    if (shakeT > 0) ctx.translate((Math.random() - 0.5) * shakeMag * 2, (Math.random() - 0.5) * shakeMag * 2);
    if (bg) {
      const k = bg.width / (s.map.w * tile);
      // 地図の 外(上下の 余分)は 描かない(はみ出した 切り取りは 一部の ブラウザで 出ない)
      const y0 = Math.max(0, camY);
      const y1 = Math.min(s.map.h * tile, camY + vh);
      if (y1 > y0) ctx.drawImage(bg, camX * k, y0 * k, vw * k, (y1 - y0) * k, 0, y0 - camY, vw, y1 - y0);
    }
    const sel = ring ? s.towers.find((t) => t.slot === ring!.slot) : undefined;
    // 範囲(えらんだ 時・置く 前の 説明)
    const rangeAt = (p: Pt, r: number, col: string, label = '', top = false) => {
      ctx.beginPath();
      ctx.arc(X(p), Y(p), r * tile, 0, Math.PI * 2);
      ctx.fillStyle = `${col}22`;
      ctx.fill();
      ctx.setLineDash([8, 6]);
      ctx.strokeStyle = col;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.setLineDash([]);
      // 何の 丸か 文字で(2026-12-11 企画者「丸い 枠 よく わからない」)
      if (label) {
        ctx.font = `900 12px ${F}`;
        ctx.textAlign = 'center';
        const lx = X(p);
        // 画面の 外に 出ない ように(上の 帯・下の 必殺技を よける)
        const ly = top ? Math.max(70, Y(p) - r * tile + 16) : Math.min(vh - 14, Y(p) + r * tile - 4);
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#16101c';
        ctx.strokeText(label, lx, ly);
        ctx.fillStyle = col;
        ctx.fillText(label, lx, ly);
      }
    };
    if (sel) {
      // 2026-12-12 企画者「レベルアップ する とき、今の 範囲と 広がる 範囲 分かる ように」→ 次の Lv の 範囲を 緑で 重ねる
      const at = towerPos(s, sel) ?? sel.rally ?? slotPos(s, sel.slot);
      const nr = nextRange(sel, ring?.pick);
      if (nr > towerRange(sel) + 0.01) rangeAt(at, nr, '#8aff9a', `Lv.${sel.lv + 1} で ここまで`, true);
      rangeAt(at, towerRange(sel), '#7ad8ff', nr ? '今の 範囲' : '攻撃が とどく 範囲');
    }
    else if (ring?.pick && DEF_UNITS[ring.pick]) {
      const u = DEF_UNITS[ring.pick];
      const sp = slotPos(s, ring.slot);
      rangeAt(u.perch ? sp : nearestOnPath(s, sp), u.range * (s.map.twin?.includes(ring.slot) ? TWIN_RANGE : 1), '#7ad8ff', '攻撃が とどく 範囲');
    }
    if (mode === 'rally') {
      const t = s.towers.find((x) => x.id === rallyOf);
      if (t) rangeAt(slotPos(s, t.slot), RALLY_R, '#8aff9a', '集まれる 範囲');
    }
    // 2026-12-12 ほかの 入口(下水道): 敵が 来る しるし(赤い ⚠)
    for (let li = 1; li < s.lanes.length; li++) {
      const E = pathAt(s, 1.0, li);
      const y = Math.max(80, Math.min(vh - 24, Y(E)));
      // 左下の 必殺技の ボタンに かくれない ように
      const x = Math.max(y > vh - 90 ? 190 : 24, X(E));
      const k = 0.5 + Math.sin(performance.now() / 200) * 0.5;
      ctx.beginPath();
      ctx.arc(x, y, 17 + k * 3, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255,60,40,${0.55 + k * 0.3})`;
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#16101c';
      ctx.stroke();
      ctx.font = `900 17px ${F}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fff';
      ctx.fillText('⚠', x, y + 1);
      ctx.textBaseline = 'alphabetic';
    }
    // 置ける 場所の 光(空いて いる 場所)
    const pulse = 0.5 + Math.sin(performance.now() / 300) * 0.25;
    s.map.slots.forEach((p, i) => {
      if (s.towers.some((t) => t.slot === i)) return;
      ctx.beginPath();
      ctx.ellipse(X(p), Y(p), tile * 0.5, tile * 0.3, 0, 0, Math.PI * 2);
      ctx.strokeStyle = ring?.slot === i ? '#ffffff' : `rgba(255,230,140,${pulse})`;
      ctx.lineWidth = ring?.slot === i ? 3 : 2;
      ctx.stroke();
      // 立て札
      const sx = X(p) + tile * 0.38;
      const sy = Y(p) - tile * 0.1;
      ctx.fillStyle = '#4a3020';
      ctx.fillRect(sx - 1.5, sy - tile * 0.5, 3, tile * 0.5);
      ctx.fillStyle = '#e8d8b0';
      ctx.strokeStyle = '#2a1c12';
      ctx.lineWidth = 1.5;
      ctx.fillRect(sx - tile * 0.15, sy - tile * 0.56, tile * 0.3, tile * 0.22);
      ctx.strokeRect(sx - tile * 0.15, sy - tile * 0.56, tile * 0.3, tile * 0.22);
    });
    // 置いた 場所の 旗(モンスターの 顔と Lv の 星)
    for (const t of s.towers) {
      const p = slotPos(s, t.slot);
      const x = X(p);
      const y = Y(p);
      ctx.fillStyle = '#3a2418';
      ctx.fillRect(x - 2, y - tile * 1.0, 4, tile * 1.0);
      ctx.beginPath();
      ctx.moveTo(x + 2, y - tile * 1.0);
      ctx.lineTo(x + tile * 0.75, y - tile * 0.86);
      ctx.lineTo(x + 2, y - tile * 0.5);
      ctx.closePath();
      ctx.fillStyle = t.branch ? '#ffcc22' : '#3a7ad8';
      ctx.fill();
      ctx.strokeStyle = '#16101c';
      ctx.lineWidth = 2;
      ctx.stroke();
      // 台から 撃つ 種類は 本人が 台に 立つ ので 小さい 絵は 出さない
      if (!unitOf(t).perch) drawSprite(io.art(t.kind), x, y + tile * 0.05, tile * 0.5, false, '', t.lv);
      ctx.font = `900 ${Math.round(tile * 0.24)}px ${F}`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#16101c';
      const stars = '★'.repeat(t.lv);
      ctx.strokeText(stars, x, y + tile * 0.32);
      ctx.fillStyle = '#ffd23a';
      ctx.fillText(stars, x, y + tile * 0.32);
      if (t.rally && sel === t) {
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = '#ffffffaa';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(X(t.rally), Y(t.rally));
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
    // カミナリが 落ちる 所(予告)
    for (const k of s.strikes) ringFx(ctx, k, THUNDER_R, '#ffd23a', 3);
    // 2026-12-18 燃えて いる 道(ロウソクマン)
    for (const fz of s.fires) {
      const x = X(fz);
      const y = Y(fz);
      const a = Math.min(1, fz.t / 0.6);
      ctx.globalAlpha = 0.45 * a;
      ctx.fillStyle = '#ff5a1a';
      ctx.beginPath();
      ctx.ellipse(x, y, tile * fz.r, tile * fz.r * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = a;
      for (let i = 0; i < 5; i++) {
        const ang = (i / 5) * Math.PI * 2 + fz.x;
        const px = x + Math.cos(ang) * tile * fz.r * 0.55;
        const py = y + Math.sin(ang) * tile * fz.r * 0.27;
        const fl = tile * (0.18 + 0.08 * Math.sin(performance.now() / 1000 * 12 + i * 2));
        ctx.fillStyle = i % 2 ? '#ffd23a' : '#ff8a2a';
        ctx.beginPath();
        ctx.moveTo(px - fl * 0.4, py);
        ctx.quadraticCurveTo(px, py - fl * 2.2, px + fl * 0.4, py);
        ctx.closePath();
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    // 道の 上の もの(兵と 敵)を 下から じゅんに
    type Ent = { y: number; draw: () => void };
    const ents: Ent[] = [];
    const now = s.t;
    /** 攻撃の ふみこみ(相手の ほうへ 少し 出る) */
    const step = (key: string, p: Pt) => {
      const l = lunge.get(key);
      if (!l) return { x: 0, y: 0 };
      const k = (now - l.t) / 0.18;
      if (k >= 1 || k < 0) {
        lunge.delete(key);
        return { x: 0, y: 0 };
      }
      const dx = l.x - p.x;
      const dy = l.y - p.y;
      const L = Math.hypot(dx, dy) || 1;
      const a = Math.sin(k * Math.PI) * tile * 0.2;
      return { x: (dx / L) * a, y: (dy / L) * a };
    };
    for (const m of s.soldiers) {
      if (m.deadT > 0) continue;
      ents.push({
        y: m.y,
        draw: () => {
          const key = `s${m.id}`;
          const o = step(key, m);
          const x = X(m) + o.x;
          const y = Y(m) + o.y;
          const lv = s.towers.find((t) => t.id === m.tower)?.lv ?? 1;
          // Lv が 上がると 大きく なる(Lv.5 で 1.3 倍)。2026-12-10 企画者「モンスター もっと 小さくて いい」→ 敵も 味方も 約 7 割
          const h = tile * 0.58 * (1 + 0.075 * (lv - 1));
          const moving = Math.hypot(m.hx - m.x, m.hy - m.y) > 0.05 || m.foe;
          const bob = moving ? Math.abs(Math.sin(now * 10 + m.id)) * tile * 0.08 : Math.sin(now * 3 + m.id) * tile * 0.02;
          shadow(x, y, tile * 0.22);
          // 味方の しるし(足もとの 青い 輪)
          ctx.beginPath();
          ctx.ellipse(x, y, tile * 0.22, tile * 0.08, 0, 0, Math.PI * 2);
          ctx.strokeStyle = m.life !== undefined ? '#8aff9a' : '#7ad8ff';
          ctx.lineWidth = 2;
          ctx.stroke();
          // 向き: 戦って いる 敵 → 撃った 相手 → 歩いて いる 方向
          const foe = m.foe ? s.foes.find((f) => f.id === m.foe) : undefined;
          const a = aim.get(m.tower);
          const dx = foe ? foePos(s, foe).x - m.x : a && now - a.t < 0.8 ? a.x - m.x : m.hx - m.x;
          const flip = look(key, dx) < 0;
          if (!drawSprite(io.art(m.kind), x, y - bob, h, flip, '', lv)) {
            ctx.beginPath();
            ctx.arc(x, y - h / 2, h / 3, 0, Math.PI * 2);
            ctx.fillStyle = '#7ad8ff';
            ctx.fill();
          }
          if (m.tower && DEF_UNITS[m.kind]?.attack === 'buff') buffAura(ctx, x, y - bob, tile, now);
          if (m.hp < m.maxHp) hpBar(x, y - h - 6, tile * 0.5, m.hp / m.maxHp, '#7ad8ff');
          // 頭の よこに Lv の 数字(Lv の 色)
          if (m.tower) {
            const bx = x - tile * 0.28;
            const by = y - h - 4;
            const r = tile * 0.17;
            ctx.beginPath();
            ctx.arc(bx, by, r, 0, Math.PI * 2);
            ctx.fillStyle = LV_LOOK[lv]?.glow ?? '#e8e0d0';
            ctx.fill();
            ctx.lineWidth = 2;
            ctx.strokeStyle = '#16101c';
            ctx.stroke();
            ctx.font = `900 ${Math.round(r * 1.4)}px ${F}`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = '#16101c';
            ctx.fillText(`${lv}`, bx, by + 1);
            ctx.textBaseline = 'alphabetic';
          }
        },
      });
    }
    for (const f of s.foes) {
      const p = foePos(s, f);
      const spec = DEF_FOES[f.kind];
      ents.push({
        y: p.y,
        draw: () => {
          const key = `f${f.id}`;
          const o = step(key, p);
          const x = X(p) + o.x;
          const y = Y(p) + o.y;
          const h = tile * (spec.boss ? 1.35 : 0.6);
          const lift = flyNow(f) ? tile * 0.32 + Math.sin(now * 6 + f.id) * tile * 0.06 : Math.abs(Math.sin(now * 8 + f.id)) * tile * 0.06 * (f.block || f.stunT > 0 ? 0 : 1);
          shadow(x, y, h * (spec.boss ? 0.32 : 0.3));
          // 敵の しるし(足もとの 赤い 輪)
          ctx.beginPath();
          ctx.ellipse(x, y, h * 0.3, h * 0.11, 0, 0, Math.PI * 2);
          ctx.strokeStyle = '#ff5a5a';
          ctx.lineWidth = 2;
          ctx.stroke();
          // 向き: 止められて いる 時は 相手の 兵・ほかは 進む 方向
          const blocker = f.block ? s.soldiers.find((m) => m.id === f.block) : undefined;
          const dx = blocker ? blocker.x - p.x : pathAt(s, f.d + 0.3, f.lane ?? 0).x - p.x;
          const flip = look(key, dx) < 0;
          // 2026-12-18 カンオケに とじこめられて いる 間は 棺おけ だけ(中で ゆれる)
          if ((f.sealT ?? 0) > 0) {
            const w = h * 0.5;
            const hh = h * 0.85;
            const sh = Math.sin(now * 20) * h * 0.02;
            ctx.save();
            ctx.translate(x + sh, y);
            ctx.fillStyle = '#4a2e22';
            ctx.strokeStyle = '#16101c';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(-w * 0.35, 0);
            ctx.lineTo(w * 0.35, 0);
            ctx.lineTo(w * 0.5, -hh * 0.7);
            ctx.lineTo(w * 0.3, -hh);
            ctx.lineTo(-w * 0.3, -hh);
            ctx.lineTo(-w * 0.5, -hh * 0.7);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            ctx.strokeStyle = '#c8a060';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(0, -hh * 0.85);
            ctx.lineTo(0, -hh * 0.45);
            ctx.moveTo(-w * 0.14, -hh * 0.72);
            ctx.lineTo(w * 0.14, -hh * 0.72);
            ctx.stroke();
            ctx.restore();
            return;
          }
          const filter = f.stunT > 0 && (f.bindT ?? 0) > 0 ? 'brightness(0.5) saturate(0.5)' : f.stunT > 0 ? 'brightness(1.6) sepia(1)' : f.slowT > 0 ? 'hue-rotate(180deg) saturate(1.5)' : f.dotT > 0 ? 'hue-rotate(80deg)' : '';
          if (!drawSprite(art(f.kind), x, y - lift, h, flip, filter)) {
            ctx.beginPath();
            ctx.arc(x, y - h / 2 - lift, h / 2.5, 0, Math.PI * 2);
            ctx.fillStyle = '#9b5cff';
            ctx.fill();
          }
          // 状態の しるし(おそい = クモの巣・毒 = あわ・しびれ = 星・かたさ 下げ = 音符・おろされた = 赤い 布)
          if ((f.shredT ?? 0) > 0) {
            ctx.font = `900 ${Math.round(h * 0.32)}px ${F}`;
            ctx.textAlign = 'center';
            ctx.lineWidth = 3;
            ctx.strokeStyle = '#16101c';
            ctx.strokeText('♪', x + h * 0.32, y - lift - h * 0.7);
            ctx.fillStyle = '#ff7ac8';
            ctx.fillText('♪', x + h * 0.32, y - lift - h * 0.7);
          }
          if ((f.groundT ?? 0) > 0 && spec.fly) {
            ctx.strokeStyle = '#e84a4a';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.ellipse(x, y - lift - h * 0.35, h * 0.38, h * 0.12, 0, 0, Math.PI * 2);
            ctx.stroke();
          }
          if (f.slowT > 0) {
            const wb = im('assets/adventure/shot_web.webp');
            if (wb) {
              ctx.globalAlpha = 0.75;
              ctx.drawImage(wb, x - h * 0.4, y - lift - h * 0.75, h * 0.8, h * 0.6);
              ctx.globalAlpha = 1;
            }
          }
          if (f.dotT > 0) {
            ctx.fillStyle = 'rgba(138,255,106,0.8)';
            for (let i = 0; i < 3; i++) {
              const k = (now * 0.8 + i / 3) % 1;
              ctx.beginPath();
              ctx.arc(x + Math.sin(i * 2.1 + now) * h * 0.25, y - lift - h * (0.3 + k * 0.7), h * 0.06 * (1 - k * 0.5), 0, Math.PI * 2);
              ctx.fill();
            }
          }
          // 影しばり: 足もとの 影から 紫の 針
          if ((f.bindT ?? 0) > 0) {
            ctx.strokeStyle = '#a86aff';
            ctx.lineWidth = 2;
            for (let i = -1; i <= 1; i++) {
              ctx.beginPath();
              ctx.moveTo(x + i * h * 0.2, y);
              ctx.lineTo(x + i * h * 0.2, y - h * 0.35);
              ctx.stroke();
            }
          }
          // 手かせ(攻撃が 弱い): 灰色の 輪
          if ((f.weakT ?? 0) > 0) {
            ctx.strokeStyle = '#b8b8c8';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.ellipse(x, y - lift - h * 0.45, h * 0.3, h * 0.09, 0, 0, Math.PI * 2);
            ctx.stroke();
          }
          if (f.stunT > 0 && !((f.bindT ?? 0) > 0)) {
            ctx.fillStyle = '#ffe23a';
            ctx.font = `900 ${Math.round(h * 0.28)}px ${F}`;
            ctx.textAlign = 'center';
            for (let i = 0; i < 3; i++) {
              const a = now * 5 + (i / 3) * Math.PI * 2;
              ctx.fillText('★', x + Math.cos(a) * h * 0.3, y - lift - h * 1.02 + Math.sin(a) * h * 0.08);
            }
          }
          hpBar(x, y - h - lift - 6, spec.boss ? tile * 1.4 : tile * 0.6, f.hp / f.maxHp, f.hp / f.maxHp > 0.5 ? '#7dff8a' : f.hp / f.maxHp > 0.25 ? '#ffd23a' : '#ff6a6a');
        },
      });
    }
    ents.sort((a, b) => a.y - b.y);
    for (const e of ents) e.draw();
    // 集合場所の 旗
    if (sel?.rally) {
      const r = sel.rally;
      ctx.strokeStyle = '#16101c';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(X(r), Y(r));
      ctx.lineTo(X(r), Y(r) - tile * 0.7);
      ctx.stroke();
      ctx.fillStyle = '#8aff9a';
      ctx.beginPath();
      ctx.moveTo(X(r), Y(r) - tile * 0.7);
      ctx.lineTo(X(r) + tile * 0.4, Y(r) - tile * 0.56);
      ctx.lineTo(X(r), Y(r) - tile * 0.42);
      ctx.fill();
    }
    for (const e of fx) e.draw(ctx, Math.min(1, e.t / e.max));
    ctx.restore();
    // 上の 数字
    $('.wv').textContent = `WAVE ${s.wave}/${s.waves.length}`;
    $('.hp').textContent = `${s.baseHp}`;
    $('.pt').textContent = `${s.points}`;
    placeCall();
  };

  let raf = 0;
  let uiKey = '';
  let ringKey = '';
  /** 輪の ボタンが 買えるか(変わったら 描きなおす) */
  const ringAfford = () => {
    if (!ring) return '';
    const here = s.towers.find((t) => t.slot === ring!.slot);
    if (!here) return team.map((k) => (s.points >= DEF_UNITS[k].cost ? 1 : 0)).join('');
    return here.lv >= DEF_MAX_LV ? 'max' : s.points >= upgradeCost(here.kind, here.lv) ? 'y' : 'n';
  };
  const loop = (now: number) => {
    if (!ov.isConnected) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!done && !paused) {
      for (let i = 0; i < speed; i++) {
        stepDefense(s, dt);
        for (const e of s.events) onEvent(e);
        s.events.length = 0;
      }
      // 演出も ×2 の 時は 2倍 速く(爆弾が 落ちる 前に 爆発しない ように。2026-12-11 企画者「アヒル 爆弾 投げてから すぐ 爆発しちゃってる」)
      for (const e of fx) e.t += dt * speed;
      const over = fx.filter((e) => e.t >= e.max);
      fx = fx.filter((e) => e.t < e.max);
      for (const e of over) e.end?.();
      shakeT = Math.max(0, shakeT - dt);
    }
    // 待ち 時間・買えるか が 変わった 時 だけ ボタンを 描きなおす(さわって いる 途中で 消えないように)
    const key = `${s.skillCd.map((v) => Math.ceil(v)).join(',')}|${mode}`;
    if (key !== uiKey) {
      uiKey = key;
      drawSkills();
    }
    const rk = ring ? `${ringAfford()}|${Math.round(camX)}|${Math.round(camY)}|${s.towers.map((t) => t.lv).join(',')}` : '';
    if (rk !== ringKey) {
      ringKey = rk;
      drawRing();
    }
    draw();
    raf = requestAnimationFrame(loop);
  };
  const onResize = () => {
    fit();
    drawRing();
  };
  window.addEventListener('resize', onResize);
  const close = () => {
    cancelAnimationFrame(raf);
    window.removeEventListener('resize', onResize);
    ov.remove();
  };
  fit();
  drawSkills();
  raf = requestAnimationFrame(loop);
  // 確かめ用(開発中 だけ)
  if (import.meta.env.DEV) (window as unknown as { __def: unknown }).__def = { s, view: () => ({ camX, camY, tile }) };
}
