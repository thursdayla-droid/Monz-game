import { keyMove, listenKeys } from '../ui/keyInput';
import type { KeyAction } from '../core/keyBinds';
import * as Phaser from 'phaser';
import { getTech, techDesc } from '../core/battle3d/techTable';
import { audio } from '../audio/engine';
import type { StatBlock } from '../core/stats';
import type { Proficiency } from '../core/battle3d/config';
import { ANIME, type TechId } from '../core/battle3d/animeConfig';
import { formAt, growTechs, SLOT_LEVELS, slotsAt } from '../core/battle3d/techLearn';
import { LifeRecord, loadLife } from '../core/lifeSave';
import { addStats, autoGrowthAt, speciesStats, type StatKey } from '../core/stats';
import { actKey, guestApply, guestTrack, isHitAct, newGuestMem, snapOf, type NetSnap } from '../core/battle3d/netSync';
import { curRoom, setRoom, type OnlineRoom } from '../net/online';
import type { RumbleFoe } from './rumbleOnline';
import { instinctFor } from '../core/autobattle/engine';
import { BEAST } from '../core/battle3d/beastScripts';
import { animeFinished, canChase, commandState, giveCommand, newAnimeBattle, stepAnime, type AnimeBattle, type AnimeEntrant, type AnimeEvent, type Command } from '../core/battle3d/anime';
import { AnimeField, ELEMENT_HEX } from '../render/animeField';
import { modelFor } from '../core/roster';
import { UI_FONT } from '../ui/paint';
import { assetUrl } from '../assetUrl';
import { partnerEntrant, rivalEntrant } from './AutoBattleScene';
import { CPU_LEVELS, profOf, STORY_STAGES } from '../core/rumble';
import { ARENAS, DEFAULT_MAP } from '../core/battle3d/arena';

/** どのモードで戦うか(2026-11-03 企画者: ストーリーモードとバトルモード)。なければ 自分と同じレベルの相手(確認用) */
export interface RumbleParams {
  mode?: 'free' | 'story' | 'online';
  /** オンライン対戦(2026-12-03): ホストが 決めた 種・相手 */
  net?: { seed: number; map?: string; foe: RumbleFoe };
  /** バトルモードの CPU の強さ(CPU_LEVELS の id) */
  cpu?: number;
  /** ストーリーのマス(1〜20) */
  stage?: number;
}

/** 【仮】AI習熟度。まだ育てる仕組み・保存がないので、自分も相手も Lv.2 */
const START_PROFICIENCY: Proficiency = { attack: 2, defense: 2, evasion: 2, counter: 2, spacing: 2 };
/** 確認用ページだけ: レベルと育て方を切りかえて、技枠と覚える技を見る(ゲーム本体には出さない) */
let devPick: { level: number; style: StatKey; species?: DevSpecies; map?: string } | null = null;
type DevSpecies = 'bunk' | 'mofu' | 'zipp' | 'puni' | 'klak' | 'riot' | 'snek' | 'grit' | 'vybe' | 'shellz' | 'crownie';
const isPreview = () => ['Battle3D', 'RumbleMode'].includes((window as { __MONZ_START?: string }).__MONZ_START ?? '');
const STYLE_LABEL: Record<string, string> = { power: 'パワー', tough: 'タフネス', speed: 'スピード', tech: 'テクニック' };
/**
 * オート / 手動(2026-11-02 企画者「オート手動は邪魔にならないところに」)。この端末に覚える。
 * オート = MONZ が自分で動いて技も出す(技のボタンで指示もできる) / 手動 = 左のスティックで動かし、技は自分で押す
 */
const MODE_KEY = 'monz:b3d:control';
const loadControl = (): 'auto' | 'manual' => {
  try {
    return localStorage.getItem(MODE_KEY) === 'auto' ? 'auto' : 'manual';
  } catch {
    return 'manual';
  }
};
const saveControl = (m: 'auto' | 'manual') => {
  try {
    localStorage.setItem(MODE_KEY, m);
  } catch {
    /* 保存できなくても続ける */
  }
};
/** 確認用ページで、試合前にえらんだ技(保存データには入れない) */
let devTechs: string[] | null = null;
/** オンライン対戦の 技えらびの 時間(2026-12-03 企画者「30秒」) */
const ONLINE_SETUP_SEC = 30;
/** 出来事の 写し(送る ため) */
const swapSafe = (ev: AnimeEvent[]) => ev.map((e) => ({ ...e }));
const real0 = (delta: number) => Math.min(delta / 1000, 0.1) * 0.05;
const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`;

const CSS = `
.b3d{position:fixed;inset:0;z-index:50;background:#8ac8f5;font-family:${UI_FONT};color:#fff;user-select:none;-webkit-user-select:none;touch-action:none;overflow:hidden}
.b3d,.b3d *{-webkit-touch-callout:none;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent}
.b3d canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
.b3d .top{position:absolute;left:0;right:0;top:0;padding:calc(env(safe-area-inset-top) + 8px) calc(env(safe-area-inset-right) + 10px) 0 calc(env(safe-area-inset-left) + 10px);display:flex;gap:10px;align-items:flex-start;pointer-events:none;z-index:3}
.b3d .back{pointer-events:auto;background:#16101ccc;border:0;color:#fff;font:900 15px ${UI_FONT};padding:8px 12px;border-radius:10px}
/* 2026-11-05 企画者「体力の枠と技を出したセリフが被ってる。体力の枠をもう少し上に狭めて」→ 低く 小さく。「ゲージ潰れてて変。白い枠だけを少し狭く」→ ゲージは もとの太さ・白い枠の すきまだけ せまく */
.b3d .card{flex:0 1 250px;min-width:0;background:#fffffff0;color:#16101c;border-radius:10px;padding:2px 8px 3px;border:2px solid #16101c;box-shadow:0 2px 0 #16101c}
.b3d .card.r{margin-left:auto}
.b3d .card{position:relative}
/* コンボの数: HPの下に 小さく(2発目から。じゃまに ならないように すぐ消える。10発から 少し大きく明るく 2026-11-04 企画者) */
.b3d .chit{position:absolute;z-index:4;top:calc(100% + 4px);right:6px;font:900 15px ${UI_FONT};color:#fff;-webkit-text-stroke:1px #16101c;text-shadow:0 2px 0 #16101c;opacity:0;white-space:nowrap;pointer-events:none;transform-origin:right center}
.b3d .card.r .chit{right:auto;left:6px;transform-origin:left center}
.b3d .chit b{font-size:22px;margin-right:3px}
.b3d .chit.big{color:#ffe14a}
.b3d .chit.big b{font-size:28px}
.b3d .name{font-weight:900;font-size:12px;line-height:1.25;display:flex;justify-content:space-between;align-items:baseline;gap:6px}
.b3d .name small{font-size:10px;color:#6a6070}
.b3d .bar{height:10px;border-radius:5px;background:#3a3040;overflow:hidden;margin-top:2px}
.b3d .bar>i{display:block;height:100%;background:#3ad070;transition:width .25s}
.b3d .gbar{height:4px;border-radius:2px;background:#2a2838;overflow:hidden;margin-top:2px}
.b3d .gbar>i{display:block;height:100%;background:#7ad0ff}
.b3d .num{font-size:10px;line-height:1.1;font-weight:900;text-align:right;margin-top:0}
.b3d .timer{font-weight:900;font-size:20px;min-width:36px;text-align:center;text-shadow:0 2px 0 #16101c;padding-top:10px;margin:0 auto}
/* 技の名前は小さく、上のHPの下へ(試合が見えるように。企画者 2026-11-02) */
.b3d .cutin{position:absolute;top:calc(env(safe-area-inset-top) + 82px);height:62px;width:min(62%,460px);display:flex;align-items:center;gap:10px;pointer-events:none;z-index:2;opacity:0;background:linear-gradient(90deg,#3a0a6ae6,#a040ffcc 70%,#a040ff00);border-top:3px solid #ffd23a;border-bottom:3px solid #ffd23a;overflow:hidden}
.b3d .cutin.l{left:0;padding-left:env(safe-area-inset-left);clip-path:polygon(0 0,100% 0,88% 100%,0 100%)}
.b3d .cutin.r{right:0;flex-direction:row-reverse;padding-right:env(safe-area-inset-right);clip-path:polygon(12% 0,100% 0,100% 100%,0 100%);background:linear-gradient(270deg,#5a0a1ae6,#ff4a6acc 70%,#ff4a6a00)}
.b3d .cutin img{height:100%;width:auto;flex:none}
.b3d .cutin b{font:900 19px ${UI_FONT};color:#fff;-webkit-text-stroke:1px #16101c;text-shadow:0 3px 0 #16101c;white-space:nowrap}
/* 技の名前の札: 白い枠の すぐ下に 小さく(2026-11-05 企画者「技のセリフはもう少し白い枠寄りで画面の邪魔にならないように」) */
.b3d .call{position:absolute;top:calc(env(safe-area-inset-top) + 66px);font-weight:900;font-size:12px;white-space:nowrap;padding:2px 9px;border-radius:7px;background:#16101cc0;border:1.5px solid #fff;opacity:0;pointer-events:none}
.b3d .call.l{left:calc(env(safe-area-inset-left) + 122px)}
.b3d .call.r{right:calc(env(safe-area-inset-right) + 12px)}
.b3d .pop{position:absolute;left:50%;top:44%;transform:translate(-50%,-50%);font-weight:900;font-size:30px;color:#fff;text-shadow:0 3px 0 #16101c;pointer-events:none;opacity:0;white-space:nowrap}
.b3d .big{position:absolute;left:0;right:0;top:36%;text-align:center;font-weight:900;font-size:68px;color:#ffd23a;text-shadow:0 5px 0 #16101c,0 0 24px #f40;pointer-events:none;opacity:0}
.b3d .cmds{position:absolute;left:0;right:0;bottom:0;padding:0 calc(env(safe-area-inset-right) + 10px) calc(env(safe-area-inset-bottom) + 8px) calc(env(safe-area-inset-left) + 10px);display:grid;grid-template-columns:repeat(2,minmax(84px,150px)) minmax(8px,1fr) repeat(2,minmax(84px,150px)) minmax(70px,96px);gap:8px;align-items:end}
.b3d .cmds button{position:relative;height:58px;border-radius:14px;border:3px solid #16101c;color:#16101c;font:900 min(15px,2.1vw) ${UI_FONT};white-space:nowrap;letter-spacing:-.05em;padding:0 4px;overflow:hidden;box-shadow:0 4px 0 #16101c;background:#fff}
.b3d .cmds button .el{display:block;font-size:10px;color:#fff;border-radius:6px;margin:0 auto 2px;width:3.2em}
.b3d .cmds button .cd{position:absolute;left:0;bottom:0;right:0;background:#16101c99;pointer-events:none}
.b3d .cmds button .lb{position:relative}
.b3d .cmds button:active{transform:translateY(3px);box-shadow:0 1px 0 #16101c}
.b3d .cmds button.queued{outline:3px solid #ffd23a;animation:b3p .35s infinite alternate}
.b3d .cmds button.cool{filter:grayscale(.8) brightness(.8)}
.b3d .cmds button.lock,.b3d .cmds button.empty{background:#3a3040;color:#bfb4c8;box-shadow:0 4px 0 #16101c}
/* 2026-11-02 企画者「左に移動スティック・右に技4つ・よけるボタン」 */
.b3d .stickZone{position:absolute;left:0;top:70px;bottom:0;width:45%;touch-action:none}
.b3d .stickBase{position:absolute;width:120px;height:120px;margin:-60px 0 0 -60px;border-radius:50%;background:#ffffff30;border:3px solid #ffffffa0;display:none;pointer-events:none}
.b3d .stickKnob{position:absolute;left:50%;top:50%;width:56px;height:56px;margin:-28px 0 0 -28px;border-radius:50%;background:#ffffffd0;border:3px solid #16101c}
.b3d .stickHint{position:absolute;left:calc(env(safe-area-inset-left) + 40px);bottom:calc(env(safe-area-inset-bottom) + 40px);width:110px;height:110px;border-radius:50%;border:3px dashed #ffffff80;color:#ffffffc0;font-weight:900;font-size:13px;display:flex;align-items:center;justify-content:center;text-align:center;pointer-events:none}
.b3d .pad{position:absolute;right:calc(env(safe-area-inset-right) + 10px);bottom:calc(env(safe-area-inset-bottom) + 10px);display:flex;flex-direction:column;align-items:flex-end;gap:8px}
/* よけるボタンは技のボタンの右上(企画者 2026-11-02) */
.b3d .grid{display:grid;grid-template-columns:repeat(2,minmax(96px,128px));gap:8px}
.b3d .pad button{position:relative;height:54px;border-radius:14px;border:3px solid #16101c;color:#16101c;font:900 min(14px,1.9vw) ${UI_FONT};white-space:nowrap;letter-spacing:-.05em;padding:0 4px;overflow:hidden;box-shadow:0 4px 0 #16101c;background:#fff}
.b3d .pad button .el{display:block;font-size:10px;color:#fff;border-radius:6px;margin:0 auto 2px;width:3.2em}
.b3d .pad button .cd{position:absolute;left:0;bottom:0;right:0;background:#16101c99;pointer-events:none}
.b3d .pad button .lb{position:relative}
.b3d .pad button:active{transform:translateY(3px);box-shadow:0 1px 0 #16101c}
.b3d .pad button.queued{outline:3px solid #ffd23a}
.b3d .pad button.cool{filter:grayscale(.8) brightness(.8)}
.b3d .pad button.lock,.b3d .pad button.empty{background:#3a3040;color:#bfb4c8}
.b3d .pad .acts{display:flex;gap:8px}
/* 2026-11-02 企画者「よけるとジャンプと攻撃 少し小さく」 */
.b3d .pad .dodge,.b3d .pad .jump,.b3d .pad .atk{width:54px;height:54px;border-radius:50%;background:#16101c;color:#fff;border-color:#fff;font-size:11px}
.b3d .pad .jump{background:#2a6ad8}
.b3d .pad .atk{background:#d8402a;width:60px;height:60px}
/* 追い打ちが できる時: こうげきボタンが 金色に光る(2026-11-05 企画者「追い打ちよく分からなかった」) */
.b3d .pad .atk.chase{background:#ffb81f;color:#16101c;box-shadow:0 0 0 4px #ffe14a,0 0 18px 6px #ffd23acc;animation:b3dChase .3s ease-in-out infinite alternate}
.b3d .pad .atk.chase .cd{height:0!important}
@keyframes b3dChase{from{transform:scale(1)}to{transform:scale(1.12)}}
.b3d .setup{position:absolute;inset:0;background:#0d0614e8;display:flex;flex-direction:column;padding:calc(env(safe-area-inset-top) + 10px) calc(env(safe-area-inset-right) + 16px) calc(env(safe-area-inset-bottom) + 10px) calc(env(safe-area-inset-left) + 16px);gap:8px;z-index:6}
.b3d .setup h2{margin:0 0 0 70px;font-size:20px;color:#ffd23a}
.b3d .setup .row{display:flex;gap:12px;flex:1;min-height:0}
.b3d .setup .slots{margin-top:34px;display:grid;grid-template-columns:repeat(2,130px);grid-auto-rows:52px;gap:8px;align-content:start}
.b3d .setup .slot{border:3px dashed #ffffff80;border-radius:12px;display:flex;align-items:center;justify-content:center;font-weight:900;font-size:13px;text-align:center;padding:2px}
.b3d .setup .slot.on{border-style:solid;border-color:#ffd23a;background:#ffd23a22}
.b3d .setup .slot.sel{border-style:solid;border-color:#7dd8ff;background:#7dd8ff33;box-shadow:0 0 12px #7dd8ff}
.b3d .setup .slot.lock{color:#8a809a;border-color:#5a4a6a}
.b3d .setup .list{flex:1;overflow-y:auto;display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:6px;align-content:start}
.b3d .setup .t{background:#fff;color:#16101c;border:3px solid #16101c;border-radius:10px;padding:4px 8px;text-align:left;font:900 13px ${UI_FONT};position:relative}
.b3d .setup .t small{display:block;font-size:10px;color:#5a4a66;font-weight:700}
.b3d .setup .t.on{background:#ffd23a}
.b3d .setup .t i{position:absolute;right:6px;top:4px;font-style:normal;background:#16101c;color:#ffd23a;border-radius:50%;width:18px;height:18px;font-size:11px;display:flex;align-items:center;justify-content:center}
.b3d .setup .go{align-self:flex-end;font:900 18px ${UI_FONT};padding:8px 26px;border-radius:12px;border:3px solid #16101c;background:#ffd23a;color:#16101c}
.b3d .setup .go:disabled{opacity:.4}
.b3d .setup .note{font-size:11px;color:#c8bcd8}
/* 今えらんでいる 技の 説明(セットの 枠の 下。2026-11-05 企画者) */
.b3d .setup .desc{margin-top:8px;width:268px;background:#ffffff14;border:2px solid #ffffff40;border-radius:10px;padding:6px 9px;font-size:11px;line-height:1.45;color:#f0e8ff}
.b3d .setup .desc b{display:block;font-size:13px;color:#ffd23a}
.b3d .setup .desc small{display:block;color:#c8bcd8;font-size:10px;margin-bottom:2px}
/* 2026-11-02 企画者「手動オート切り替えの位置邪魔」→ 自分の体力の左下 */
.b3d .me{flex:0 1 260px;min-width:0;display:flex;flex-direction:column;align-items:flex-start;gap:5px}
.b3d .me .card{flex:none;width:100%;box-sizing:border-box}
.b3d .mode{pointer-events:auto;font:900 11px ${UI_FONT};padding:3px 10px;border-radius:9px;border:2px solid #16101c;background:#ffffffd8;color:#16101c;opacity:.85}
.b3d .mode.auto{background:#ffd23a}
.b3d .dev{z-index:7;position:absolute;left:calc(env(safe-area-inset-left) + 10px);top:calc(env(safe-area-inset-top) + 100px);font-size:12px;font-weight:900}
.b3d .dev button{font:900 12px ${UI_FONT};border:2px solid #16101c;border-radius:8px;background:#fff;color:#16101c;padding:3px 7px;margin:2px}
.b3d .dev button.on{background:#ffd23a}
.b3d .devPanel{display:none;background:#16101ce8;border-radius:10px;padding:6px 8px;margin-top:4px;max-width:360px}
.b3d .dev.open .devPanel{display:block}
.b3d .devPanel small{display:block;color:#ffd23a;margin-top:4px;font-size:11px}
.b3d .cmds .mid{display:flex;justify-content:center}
.b3d .cmds .dodge{width:min(96px,100%);height:46px;background:#16101c;color:#fff;border-color:#fff}
@keyframes b3p{to{outline-color:#fff}}
.b3d .result{position:absolute;inset:0;background:linear-gradient(#0d061488,#0000 30%,#0000 70%,#0d061499);display:none;flex-direction:row;align-items:flex-end;justify-content:flex-end;gap:12px;padding:0 calc(env(safe-area-inset-right) + 18px) calc(env(safe-area-inset-bottom) + 16px) 18px;box-sizing:border-box}
.b3d .result h1{position:absolute;left:0;right:0;top:calc(env(safe-area-inset-top) + 8px);margin:0;text-align:center;font-size:min(80px,13vh);letter-spacing:.08em;color:#ffd23a;-webkit-text-stroke:3px #16101c;text-shadow:0 6px 0 #16101c;animation:b3dRes .5s ease-out}
.b3d .result.lose h1{color:#9ab4ff}
.b3d .result .prize{position:absolute;left:0;right:0;top:calc(env(safe-area-inset-top) + min(96px,17vh));text-align:center;font:900 17px ${UI_FONT};color:#fff;text-shadow:0 2px 0 #16101c,0 0 4px #16101c}
/* アップの時は 体力・ボタンなどを かくす(キャラだけ 見せる) */
.b3d.ended>*:not(canvas):not(style):not(.result):not(.dev){display:none!important}
@keyframes b3dRes{from{opacity:0;transform:scale(1.8)}to{opacity:1;transform:scale(1)}}
.b3d .result button{font:900 19px ${UI_FONT};padding:9px 22px;border-radius:14px;border:3px solid #16101c;background:#ffd23a;color:#16101c;min-width:150px;box-shadow:0 4px 0 #16101c}
.b3d .turn{position:absolute;inset:0;display:none;align-items:center;justify-content:center;background:#0d0614f2;z-index:30}
.b3d .turn div{border:4px solid #ffd23a;border-radius:18px;background:#16101c;color:#ffd23a;font-weight:900;font-size:26px;padding:22px 30px;text-align:center}
.b3d .turn small{display:block;color:#fff;font-size:14px;margin-top:8px}
.b3d .turn .rback{position:absolute;left:calc(env(safe-area-inset-left) + 16px);top:calc(env(safe-area-inset-top) + 24px);background:#16101c;border:2px solid #ffd23a;color:#fff;font:900 18px ${UI_FONT};padding:12px 18px;border-radius:12px;min-height:48px}
`;

/**
 * 3Dバトル「アニメのモンスターバトル風」(企画者 2026-11-01「アニメのポケモンバトルのような感じ」)。
 * - 広い野外のコートで、モンスターが動き回り、技を撃ち合う。プレイヤーは「技の名前」のボタンで指示する
 * - 3D の絵は Three.js、ボタン・HP は HTML。横画面(企画者 2026-11-01)。縦のときは止めて「横にしてね」
 * 【仮】モンスターは仮(BUNKの3Dモデル待ち)。技の名前・数・強さ、相手(色違いのBUNKの能力)、報酬なし。
 * 前の「格闘ゲーム風」の試作は Battle3DFightScene に残してある。
 * 入口: 3Dバトル用の確認用ページ(window.__MONZ_START = 'Battle3D')。バトルメニューの「バトル」は 10/30 の2Dオートバトルのまま
 */
/** 技の型の 名前(説明に 出す) */
const KIND_JP: Record<string, string> = { rush: '突進', spin: '回転', shot: '弾', barrage: '連射', beam: 'ビーム', quake: '衝撃波', drop: '落下', field: '設置', pillar: '火柱', combo: '連続攻撃', debuff: '弱体', barrier: '守り', heal: '回復', buff: '強化', drain: '吸収' };

export class Battle3DScene extends Phaser.Scene {
  private battle!: AnimeBattle;
  private field?: AnimeField;
  private root?: HTMLDivElement;
  private ui!: {
    hp: HTMLElement[];
    guard: HTMLElement[];
    num: HTMLElement[];
    chit: HTMLElement[];
    timer: HTMLElement;
    call: HTMLElement;
    pop: HTMLElement;
    big: HTMLElement;
    btn: Record<Command, { el: HTMLButtonElement; cd: HTMLElement }>;
    result: HTMLElement;
    resultTitle: HTMLElement;
    resultPrize: HTMLElement;
    turn: HTMLElement;
  };
  private slowT = 0;
  private zoomT = 0;
  private hitStop = 0;
  private chargeT = 0;
  private ended = false;
  /** 自分の MONZ のレベル(技枠の数) */
  private level = 1;
  private started = false;
  /** 覚えている技(試合前のセッティング用) */
  private learned: string[] = [];
  /** 試合前のセッティングが終わったか */
  private setupDone = false;
  /** オート / 手動 */
  private control: 'auto' | 'manual' = 'manual';
  /** スティックの向き(画面の右・下が +。長さ0〜1) */
  private stick = { x: 0, y: 0 };
  private waitT = 0;
  private onResize = () => this.resize();

  private params: RumbleParams = {};
  /** オンライン対戦の ようす(ふつうの 試合は なし) */
  private net?: {
    room: OnlineRoom;
    host: boolean;
    seed: number;
    /** 見た目の 形(ほんとうの レベル) */
    myLv: number;
    me: AnimeEntrant;
    foe: AnimeEntrant;
    myReady: boolean;
    foeReady: boolean;
    /** 相手(ゲスト)の 指示(ホストが 受けとる) */
    inQ: Command[];
    foeIn: { x: number; z: number; auto: boolean; hold: boolean; guard: boolean; px?: number; pz?: number; fresh?: boolean };
    sendT: number;
    evBuf: AnimeEvent[];
    gotSnap: boolean;
    last: { winner: AnimeBattle['winner']; koAt: number | null };
    left: boolean;
    setupT: number;
    setupEnd: number;
    off?: () => void;
  };
  /** 相手のレベル */
  private foeLevel = 1;

  constructor() {
    super('Battle3D');
  }

  init(data: RumbleParams): void {
    this.params = data && typeof data === 'object' ? { ...data } : {};
  }

  create(): void {
    this.ended = false;
    this.started = false;
    this.setupDone = false;
    this.stick = { x: 0, y: 0 };
    this.slowT = this.zoomT = this.hitStop = this.waitT = 0;
    const seed = (Date.now() ^ (Math.random() * 1e9)) >>> 0;
    const partner = partnerEntrant();
    let level = partner.level;
    let me: AnimeEntrant = { ...partner.entrant, proficiency: { ...START_PROFICIENCY } };
    // 装備している技(Ver.44)。保存データの技(レベルアップで覚えた技)を使う
    const life = loadLife();
    const mon = life.monz.find((m) => m.uid === life.activeMonz) ?? life.monz[0];
    me.techs = mon.techs?.equipped ?? growTechs(me.species, level, me.stats, undefined, me.instinct).state.equipped;
    if (devPick && isPreview()) {
      // 確認用: 選んだレベル・育て方の BUNK(自由ポイントを全部その能力に)
      level = devPick.level;
      // 種族も えらべる(2026-11-03 MOFU の3Dモデルを見るため。MOFU の技は まだないので、パンチだけ)
      const dsp = devPick.species ?? 'bunk';
      const stats = addStats(addStats(speciesStats(dsp).base, autoGrowthAt(dsp, 'dev', level)), { hp: 0, power: 0, tough: 0, speed: 0, tech: 0, [devPick.style]: level - 1 } as StatBlock);
      const inst = instinctFor(dsp, stats);
      me = { ...me, species: dsp, name: dsp === 'bunk' ? me.name : dsp.toUpperCase(), stats, instinct: inst, techs: growTechs(dsp, level, stats, undefined, inst).state.equipped };
    }
    // オンライン対戦: 育って いる ところ(レベル・ステータス・覚えた 技)の まま(2026-12-03 企画者「50に 揃えないで いいや」)
    const online = this.params.mode === 'online' && this.params.net && curRoom() ? this.params.net : undefined;
    if (online) {
      const myLv = level;
      this.net = {
        room: curRoom()!,
        host: curRoom()!.isHost,
        seed: online.seed,
        myLv,
        me,
        foe: me,
        myReady: false,
        foeReady: false,
        inQ: [],
        foeIn: { x: 0, z: 0, auto: false, hold: false, guard: false },
        sendT: 0,
        evBuf: [],
        gotSnap: false,
        last: { winner: null, koAt: null },
        left: false,
        setupT: ONLINE_SETUP_SEC,
        setupEnd: performance.now() + ONLINE_SETUP_SEC * 1000,
      };
    } else this.net = undefined;
    this.level = level;
    // 相手: ストーリーはマスの敵・バトルモードは選んだ強さ(レベルの差と戦いのうまさ)・それ以外は同じレベル
    const stage = this.params.mode === 'story' ? STORY_STAGES[(this.params.stage ?? 1) - 1] : undefined;
    const cpu = this.params.mode === 'free' ? CPU_LEVELS.find((c) => c.id === this.params.cpu) ?? CPU_LEVELS[1] : undefined;
    const foeLevel = stage ? stage.enemy.level : cpu ? Math.max(1, Math.min(100, level + cpu.level)) : level;
    this.foeLevel = foeLevel;
    // ストーリー: ステージの 種族・形態(2026-11-05 企画者「敵は 30キャラ」)
    const rival = rivalEntrant(foeLevel, seed, stage?.enemy.species ?? 'bunk');
    const foe: AnimeEntrant = {
      ...rival,
      name: stage ? stage.enemy.name : rival.name,
      stats: rival.stats as StatBlock,
      proficiency: stage ? profOf(stage.enemy.prof) : cpu ? profOf(cpu.prof) : { ...START_PROFICIENCY },
      techs: growTechs(rival.species, foeLevel, rival.stats as StatBlock, undefined, rival.instinct).state.equipped,
    };
    // 自分で動かす(左のスティック)・技は自分で押す(2026-11-02 企画者)
    if (devPick && isPreview() && devTechs) {
      const keep = devTechs.filter((n) => me.techs!.includes(n) || growTechs(me.species, level, me.stats, undefined, me.instinct).state.learned.includes(n));
      // 種族を切りかえて、前の技が1つも使えない時は、その種族の自動の技にする
      if (keep.length) me.techs = keep;
    }
    this.learned = devPick && isPreview() ? growTechs(me.species, level, me.stats, undefined, me.instinct).state.learned : mon.techs?.learned ?? me.techs ?? [];
    // 形態で通常攻撃が変わる(Lv.30 で4連・Lv.60 で5連)
    me.form = formAt(level);
    foe.form = stage ? stage.enemy.form : formAt(foeLevel);
    // オンライン: 相手は 技えらびの あとに とどく(それまでは 名前と 種族だけ)
    if (online && this.net) {
      Object.assign(foe, { name: online.foe.nm, species: online.foe.sp, stats: me.stats, instinct: me.instinct, techs: [], proficiency: { ...START_PROFICIENCY }, form: formAt(online.foe.lv) });
      me.proficiency = { ...START_PROFICIENCY };
      this.net.me = me;
      this.foeLevel = online.foe.lv;
    }
    // マップ: ストーリーはマスのマップ・ほかはランダム(今はロストテンプルだけ)
    // マップ: ストーリーは マスごと・バトルモードは 草原(2026-11-04 企画者「それを基本にしよう」)。マップが増えたら pickFreeMap で えらぶ
    const mapId = devPick?.map && isPreview() ? devPick.map : stage ? stage.map : DEFAULT_MAP;
    this.battle = newAnimeBattle(me, foe, online ? online.seed : seed, 'manual', ARENAS[mapId] ?? null);
    // ストーリーの 敵は HP が多い(ボスは もっと)【仮】(2026-11-05 企画者「体力ももっと多く」)
    if (stage) {
      const q = this.battle.f[1];
      q.maxHp = Math.round(q.maxHp * stage.enemy.hp);
      q.hp = q.maxHp;
    }
    this.control = loadControl();
    this.applyControl();
    this.buildDom();
    this.bindKeys();
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.cleanup());
    if (this.net) this.netStart();
    // 2026-11-04 企画者「これは戦闘BGMに」(前は DASH MONZ の曲)。STREET KING の 11〜20戦目は 別の 曲(2026-11-07 企画者)
    // 21〜31戦目(5章・6章・特別編)も 別の 曲(2026-11-07 企画者「20-31戦目までバトルBGMはこれで」。20戦目は 11〜20 の 曲のまま)
    audio.playBgm(stage && stage.no >= 21 ? 'battle3' : stage && stage.no >= 11 ? 'battle2' : 'battle');
  }

  private buildDom(): void {
    const root = document.createElement('div');
    root.className = 'b3d';
    const style = document.createElement('style');
    style.textContent = CSS;
    root.appendChild(style);
    const canvas = document.createElement('canvas');
    root.appendChild(canvas);
    const [p, q] = this.battle.f;
    const card = (f: typeof p, cls: string) => `<div class="card ${cls}"><div class="name"><span>${esc(f.name)}</span><small>${f === p ? 'あなた' : 'あいて'}</small></div><div class="bar"><i style="width:100%"></i></div><div class="gbar"><i style="width:100%"></i></div><div class="num">${f.hp}/${f.maxHp}</div><div class="chit"></div></div>`;
    const techBtn = (id: TechId) => {
      const t = getTech(id);
      return `<button data-c="${id}"><span class="el" style="background:${hex(ELEMENT_HEX[t.element])};${t.element === '無' ? 'color:#16101c' : ''}">${t.element}</span><span class="lb">${t.name}</span><span class="cd" style="height:0"></span></button>`;
    };
    // 技のボタン枠は4つ(Ver.44)。まだ開いていない枠は鍵(【調整案】Lv.10・Lv.20)
    const slots = slotsAt(this.level);
    const slot = (i: number) => {
      const id = p.techs[i];
      if (id && i < slots) return techBtn(id);
      if (i < slots) return `<button class="empty" disabled><span class="lb">―</span></button>`;
      return `<button class="lock" disabled><span class="lb">🔒 Lv.${SLOT_LEVELS[i]}</span></button>`;
    };
    root.insertAdjacentHTML(
      'beforeend',
      `<div class="top"><button class="back">◀</button><div class="me">${card(p, '')}<button class="mode"></button></div><div class="timer">90</div>${card(q, 'r')}</div>
       <div class="cutin"><img alt=""><b></b></div>
       <div class="call"></div><div class="pop"></div><div class="big"></div>
       <div class="stickZone"><div class="stickBase"><div class="stickKnob"></div></div></div>
       <div class="stickHint">ここを<br>さわって<br>うごかす</div>
       <div class="pad"><div class="acts"><button class="jump" data-c="jump"><span class="lb">ジャンプ</span><span class="cd" style="height:0"></span></button><button class="dodge" data-c="dodge"><span class="lb">ガード</span><span class="cd" style="height:0"></span></button><button class="atk" data-c="punch"><span class="lb">こうげき</span><span class="cd" style="height:0"></span></button></div><div class="grid"></div></div>
       <div class="setup" style="background:linear-gradient(#0d0614a0,#0d0614c8),#0d0614 url('${assetUrl('assets/battle3d/sel_tech.webp')}') center/cover no-repeat"></div>
       ${isPreview() ? `<div class="dev"><button class="devOpen">確認用</button><div class="devPanel"><div>レベル ${[1, 10, 20, 25, 30, 60, 70].map((l) => `<button data-lv="${l}" class="${devPick?.level === l ? 'on' : ''}">${l}</button>`).join('')}</div><div>育て方 ${Object.keys(STYLE_LABEL).map((k) => `<button data-st="${k}" class="${devPick?.style === k ? 'on' : ''}">${STYLE_LABEL[k]}</button>`).join('')}</div><div>ステージ ${[['grassland', '草原'], ['street', 'ストリート'], ['champion', 'チャンピオン']].map(([k, n]) => `<button data-map="${k}" class="${(devPick?.map ?? DEFAULT_MAP) === k ? 'on' : ''}">${n}</button>`).join('')}</div><div>種族 ${(['bunk', 'mofu', 'zipp', 'puni', 'klak', 'riot', 'snek', 'grit', 'vybe', 'shellz', 'crownie'] as const).map((k) => `<button data-sp="${k}" class="${(devPick?.species ?? 'bunk') === k ? 'on' : ''}">${k.toUpperCase()}</button>`).join('')}</div><small>今の技: ${p.techs.map((n) => esc(getTech(n).name)).join("・")}</small></div></div>` : ''}
       <div class="result"><h1></h1><div class="prize"></div><button class="again">もう一度</button><button class="leave">もどる</button><button class="toTitle">タイトルへ</button></div>
       <div class="turn"><button class="rback">◀ もどる</button><div>スマホを 横にしてね<small>横にすると バトルが始まります</small></div></div>`,
    );
    document.body.appendChild(root);
    this.root = root;
    // iPhone で 長く押すと 出る「コピー」などを 出さない(2026-11-05 企画者「触ってると真ん中にコピーとか出てきちゃう」)
    for (const ev of ['contextmenu', 'selectstart', 'dragstart', 'gesturestart']) root.addEventListener(ev, (e) => e.preventDefault());
    const $ = (s: string) => root.querySelector(s) as HTMLElement;
    const all = (s: string) => [...root.querySelectorAll(s)] as HTMLElement[];
    const btn = {} as Battle3DScene['ui']['btn'];
    this.bindButton($('.pad .dodge') as HTMLButtonElement, 'dodge', btn);
    this.bindButton($('.pad .jump') as HTMLButtonElement, 'jump', btn);
    this.bindButton($('.pad .atk') as HTMLButtonElement, 'punch', btn);
    // 右の技のボタン4つ(セットした技。開いていない枠は鍵)
    this.techButtons = () => {
      const grid = $('.pad .grid');
      grid.innerHTML = [0, 1, 2, 3].map(slot).join('');
      for (const el of [...grid.querySelectorAll('button[data-c]')] as HTMLButtonElement[]) this.bindButton(el, el.dataset.c as Command, btn);
    };
    this.bindStick($('.stickZone'), $('.stickBase'), $('.stickKnob'), $('.stickHint'));
    this.ui = {
      hp: all('.card .bar > i'),
      guard: all('.card .gbar > i'),
      num: all('.card .num'),
      chit: all('.card .chit'),
      timer: $('.timer'),
      call: $('.call'),
      pop: $('.pop'),
      big: $('.big'),
      btn,
      result: $('.result'),
      resultTitle: $('.result h1'),
      resultPrize: $('.result .prize'),
      turn: $('.turn'),
    };
    $('.back').addEventListener('click', () => this.leave());
    this.openSetup($('.setup'));
    const modeBtn = $('.mode');
    const paint = () => {
      modeBtn.textContent = this.control === 'auto' ? 'オート' : '手動';
      modeBtn.classList.toggle('auto', this.control === 'auto');
      ($('.stickZone') as HTMLElement).style.display = this.control === 'auto' ? 'none' : '';
      if (this.control === 'auto') ($('.stickHint') as HTMLElement).style.display = 'none';
    };
    paint();
    modeBtn.addEventListener('click', () => {
      this.control = this.control === 'auto' ? 'manual' : 'auto';
      saveControl(this.control);
      this.applyControl();
      this.stick = { x: 0, y: 0 };
      paint();
      audio.se('tap');
      this.pop(this.control === 'auto' ? 'オート：自分で動いて技も出す' : '手動：スティックで動かす', '#ffffff');
    });
    // 確認用: レベル・育て方を切りかえて、やり直す
    if (isPreview()) {
      $('.devOpen').addEventListener('click', () => $('.dev').classList.toggle('open'));
      for (const el of all('.devPanel button')) {
        el.addEventListener('click', () => {
          devPick = { level: Number(el.dataset.lv ?? devPick?.level ?? 1), style: (el.dataset.st ?? devPick?.style ?? 'power') as StatKey, species: (el.dataset.sp ?? devPick?.species ?? 'bunk') as DevSpecies, map: el.dataset.map ?? devPick?.map };
          audio.se('tap');
          this.scene.restart(this.params);
        });
      }
    }
    $('.leave').addEventListener('click', () => this.leave());
    // 2026-11-09 企画者「敵 倒すと もう一度と 進む しかない → タイトルへ も」→ MONZ RUMBLE の はじめの 画面へ
    $('.toTitle').addEventListener('click', () => {
      audio.se('back');
      this.scene.start('RumbleMode');
    });
    // 2026-11-09 企画者「横から 縦に すると 戻る 押せない」→「横にしてね」の 上にも もどる(縦の メニューへ)
    $('.rback').addEventListener('click', () => {
      audio.se('back');
      this.scene.start('BattleMenu');
    });
    $('.again').addEventListener('click', () => {
      audio.se('tap');
      this.scene.restart(this.params);
    });
    // レベルで形態が変わる(Lv.30 で BUNKER など)。相手も同じレベル
    this.field = new AnimeField(canvas, [modelFor(this.battle.f[0].species, this.net?.myLv ?? this.level), modelFor(this.battle.f[1].species, this.foeLevel)], this.battle.arena);
    // 確認用ページだけ: 調べるために外から見られるようにする
    if (isPreview()) Object.assign(window, { __b3d: { field: this.field, battle: this.battle, scene: this } });
    this.resize();
    window.addEventListener('resize', this.onResize);
  }

  private techButtons: () => void = () => undefined;

  /** オート / 手動 を MONZ に反映 */
  private applyControl(): void {
    const f = this.battle.f[0];
    f.techMode = this.control === 'auto' ? 'auto' : 'manual';
    f.pad = this.control === 'auto' ? null : { x: 0, z: 0 };
  }

  private bindButton(el: HTMLButtonElement, c: Command, btn: Battle3DScene['ui']['btn']): void {
    btn[c] = { el, cd: el.querySelector('.cd') as HTMLElement };
    // iPhone: 指を おいた時点で 止める(長く押した時の「コピー」・虫めがね を出さない。2026-11-05 企画者)
    el.addEventListener('touchstart', (ev) => ev.preventDefault(), { passive: false });
    el.addEventListener('pointerdown', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      audio.unlock();
      // ZIPP の電撃ダッシュ: 押している間 ためる(はなすと走る)
      if (c === 'punch') this.battle.f[0].hold = true;
      // よける: スティックを倒していれば よける・倒していなければ ガード(押している間)(2026-11-04 企画者)
      if (c === 'dodge' && Math.hypot(this.stick.x, this.stick.y) < 0.25 && this.control === 'manual') {
        this.battle.f[0].guardHold = true;
        if (!giveCommand(this.battle, 0, 'guard')) audio.se('beep');
        this.netCmd('guard');
        return;
      }
      this.netCmd(c);
      // 技の ボタンの 音は 元の音(2026-11-05 企画者「技のボタン音1番最初のに戻して。微妙だった」。送ってもらった 2つの 音は music/se/battle3d/ に のこす)
      if (giveCommand(this.battle, 0, c)) audio.se('select');
      else audio.se('beep');
    });
    if (c === 'dodge') {
      const up = () => {
        const was = this.battle.f[0].guardHold;
        this.battle.f[0].guardHold = false;
        // オンライン(入った 側): はなした ことを すぐ 知らせる
        if (was && this.net && !this.net.host) this.net.sendT = 0;
      };
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
      el.addEventListener('pointerleave', up);
    }
    if (c === 'punch') {
      const up = () => {
        this.battle.f[0].hold = false;
      };
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
      el.addEventListener('pointerleave', up);
    }
  }

  // 2026-12-05 企画者「パソコンでも キーボードで。技は UIJK・ジャンプは スペース・攻撃は M・ガードは N」
  // → 画面の ボタンを 押した ことに する(ボタンと 同じ 動き)。移動は スティックの かわり
  private keys?: ReturnType<typeof listenKeys>;
  private keyStick = false;
  private bindKeys(): void {
    const el = (a: KeyAction): HTMLElement | null => {
      const r = this.root;
      if (!r) return null;
      if (a === 'attack') return r.querySelector('.pad .atk');
      if (a === 'guard') return r.querySelector('.pad .dodge');
      if (a === 'jump') return r.querySelector('.pad .jump');
      const m = /^tech(\d)$/.exec(a);
      return m ? ((r.querySelector('.pad .grid')?.children[Number(m[1]) - 1] as HTMLElement | undefined) ?? null) : null;
    };
    const fire = (a: KeyAction, type: 'pointerdown' | 'pointerup') => {
      const b = el(a);
      if (!b || (b as HTMLButtonElement).disabled) return;
      b.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true }));
    };
    const move = () => {
      if (!this.keys) return;
      const v = keyMove(this.keys.held);
      if (v) {
        this.stick = v;
        this.keyStick = true;
      } else if (this.keyStick) {
        this.stick = { x: 0, y: 0 };
        this.keyStick = false;
      }
    };
    const isMove = (a: KeyAction) => a === 'up' || a === 'down' || a === 'left' || a === 'right';
    this.keys = listenKeys(
      (a) => (isMove(a) ? move() : fire(a, 'pointerdown')),
      (a) => (isMove(a) ? move() : fire(a, 'pointerup')),
    );
  }

  /** 左の移動スティック: さわった所に出て、指の向きへ動く(はなすと止まる) */
  private bindStick(zone: HTMLElement, base: HTMLElement, knob: HTMLElement, hint: HTMLElement): void {
    zone.addEventListener('touchstart', (ev) => ev.preventDefault(), { passive: false });
    let id: number | null = null;
    let ox = 0;
    let oy = 0;
    const R = 50;
    const move = (e: PointerEvent) => {
      if (e.pointerId !== id) return;
      let dx = e.clientX - ox;
      let dy = e.clientY - oy;
      const d = Math.hypot(dx, dy);
      if (d > R) {
        dx = (dx / d) * R;
        dy = (dy / d) * R;
      }
      knob.style.transform = `translate(${dx}px,${dy}px)`;
      const k = Math.min(1, d / R);
      this.stick = d > 4 ? { x: (dx / R) * (k > 0.25 ? 1 : k * 4), y: (dy / R) * (k > 0.25 ? 1 : k * 4) } : { x: 0, y: 0 };
    };
    const end = (e: PointerEvent) => {
      if (e.pointerId !== id) return;
      id = null;
      base.style.display = 'none';
      this.stick = { x: 0, y: 0 };
    };
    zone.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      audio.unlock();
      id = e.pointerId;
      zone.setPointerCapture(e.pointerId);
      const r = zone.getBoundingClientRect();
      ox = e.clientX;
      oy = e.clientY;
      base.style.left = `${ox - r.left}px`;
      base.style.top = `${oy - r.top}px`;
      base.style.display = 'block';
      knob.style.transform = '';
      hint.style.display = 'none';
    });
    zone.addEventListener('pointermove', move);
    zone.addEventListener('pointerup', end);
    zone.addEventListener('pointercancel', end);
  }

  /**
   * 試合前の技のセッティング(2026-11-02 企画者「試合前に現在覚えたものを自分で4個セッティング」)。
   * 覚えている技から、開いている枠の数(Lv.1 は2つ・Lv.10 で3つ・Lv.20 で4つ【調整案】)まで えらぶ。次の試合でも同じ(保存する)
   */
  private openSetup(el: HTMLElement): void {
    const me = this.battle.f[0];
    const slots = slotsAt(this.level);
    // 枠ごとに持つ(外しても ほかの技がつめて動かない。空いた枠は空のまま)
    const picked: (string | null)[] = [0, 1, 2, 3].slice(0, slots).map((i) => me.techs[i] ?? null);
    // 2026-11-02 企画者「外すと技の1番最初にもどるのをやめたい」「技を入れ替えられるように」→ 一覧の場所をおぼえておく・枠をえらんで入れかえ
    let sel = -1;
    let scroll = 0;
    // 今えらんでいる 技(説明を 出す)
    let focus: string | null = picked.find(Boolean) ?? this.learned[0] ?? null;
    const count = () => picked.filter(Boolean).length;
    const draw = () => {
      const old = el.querySelector('.list');
      if (old) scroll = old.scrollTop;
      const slotHtml = [0, 1, 2, 3]
        .map((i) => (i >= slots ? `<div class="slot lock">🔒 Lv.${SLOT_LEVELS[i]}</div>` : `<div class="slot ${picked[i] ? 'on' : ''} ${sel === i ? 'sel' : ''}" data-s="${i}">${picked[i] ? esc(getTech(picked[i]!).name) : `わざ ${i + 1}`}</div>`))
        .join('');
      const list = this.learned
        .map((n) => {
          const t = getTech(n);
          const k = picked.indexOf(n);
          const info = t.kind === 'barrier' ? '守り' : t.power ? `威力 ${t.power.toFixed(1)}` : t.kind === 'debuff' ? (t.effect === '防御ダウン' ? '防御ダウン' : t.effect === '遅くする' ? '遅くする' : t.effect === 'ねむり' ? 'ねむり' : '攻撃ダウン') : '遅くする';
          return `<button class="t ${k >= 0 ? 'on' : ''}" data-n="${esc(n)}">${esc(t.name)}${k >= 0 ? `<i>${k + 1}</i>` : ''}<small>${t.element}・${t.strength}・${info}・待ち ${t.cooldown.toFixed(1)}秒</small></button>`;
        })
        .join('');
      const ft = focus ? getTech(focus) : null;
      const descHtml = focus && ft ? `<div class="desc"><b>${esc(ft.name)}</b><small>${KIND_JP[ft.kind] ?? ''}・${ft.element}・${ft.strength}${ft.effect !== 'なし' ? `・${ft.effect}` : ''}・待ち ${ft.cooldown.toFixed(1)}秒</small>${esc(techDesc(focus))}</div>` : '';
      // 2026-11-08 企画者「バトルモード 左上の 戻る 押せない」: 技えらびの 画面が 上の 戻るを かくしていた → この 画面にも 戻るを 置く
      el.innerHTML = `<button class="back sback" style="position:absolute;left:calc(env(safe-area-inset-left) + 10px);top:calc(env(safe-area-inset-top) + 8px)">◀</button><h2>わざを セットしよう（${count()}/${slots}）${this.net ? `<span class="ntime" style="margin-left:12px;color:#ffd23a">のこり ${Math.ceil(this.net.setupT)}秒</span>` : ''}</h2>
        <div class="row"><div><div class="slots">${slotHtml}</div>${descHtml}<div class="note">${sel >= 0 ? `わざ ${sel + 1} に入れる わざを さわってね<br>ほかの枠をさわると 入れかえ` : 'わざをさわると入る・もう一度で外れる<br>枠をさわると 入れかえできる'}</div></div><div class="list">${list}</div></div>
        <button class="go" ${count() || !this.learned.length ? '' : 'disabled'}>バトルスタート！</button>`;
      (el.querySelector('.list') as HTMLElement).scrollTop = scroll;
      (el.querySelector('.sback') as HTMLElement).addEventListener('click', () => this.leave());
      for (const d of [...el.querySelectorAll('.slot[data-s]')] as HTMLElement[]) {
        d.addEventListener('click', () => {
          const i = Number(d.dataset.s);
          if (picked[i]) focus = picked[i];
          if (sel === i) sel = -1;
          else if (sel >= 0) {
            // 枠どうしを入れかえ
            [picked[sel], picked[i]] = [picked[i], picked[sel]];
            sel = -1;
          } else sel = i;
          audio.se('tap');
          draw();
        });
      }
      for (const b of [...el.querySelectorAll('.t')] as HTMLElement[]) {
        b.addEventListener('click', () => {
          const n = b.dataset.n!;
          const k = picked.indexOf(n);
          focus = n;
          if (sel >= 0) {
            // えらんだ枠に入れる(ほかの枠にあった技なら、入れかえ)
            if (k >= 0) picked[k] = picked[sel];
            picked[sel] = n;
            sel = -1;
          } else if (k >= 0) picked[k] = null;
          else if (picked.includes(null)) picked[picked.indexOf(null)] = n;
          else {
            // 枠が いっぱい: 入れられないが、説明は 出す
            audio.se('beep');
            draw();
            return;
          }
          audio.se('tap');
          draw();
        });
      }
      // オンライン: 30秒たったら 今の 技で 決める(何も 入れて いなければ 上から)
      this.netAutoGo = () => {
        if (!picked.some(Boolean)) this.learned.slice(0, slots).forEach((n, i) => (picked[i] = n));
        (el.querySelector('.go') as HTMLElement | null)?.click();
      };
      (el.querySelector('.go') as HTMLElement).addEventListener('click', () => {
        const set = picked.filter((n): n is string => !!n);
        if (!set.length && this.learned.length) return;
        if (this.net) {
          // 2026-12-03 企画者「対戦の 前に 30秒 お互い 技を セット。相手は 見れない」
          audio.unlock();
          audio.se('select');
          me.techs = [...set];
          this.netAutoGo = undefined;
          this.netReady(set);
          el.innerHTML = `<h2 style="margin:auto">あいてを 待って いる…<small style="display:block;font-size:14px;margin-top:8px;color:#c8bcd8">あいても 技を えらんで いるよ</small></h2>`;
          return;
        }
        audio.unlock();
        audio.se('select');
        me.techs = [...set];
        for (const n of set) me.cooldown[n] ??= 0;
        // 保存(確認用ページの「確認用」でえらんだ BUNK は保存しない)
        if (devPick && isPreview()) devTechs = [...set];
        else new LifeRecord(loadLife()).setTechs(set);
        this.techButtons();
        el.style.display = 'none';
        this.setupDone = true;
      });
    };
    draw();
  }

  private netAutoGo?: () => void;

  // ---------------- オンライン対戦(2026-12-03) ----------------
  private netStart(): void {
    const n = this.net!;
    n.off = n.room.on((from, d) => {
      if (!this.net) return;
      if (d.t === 'bye') return this.netGone();
      if (d.t === 'rt') {
        // 相手が 技を 決めた(中身は バトルが 始まるまで 見せない)
        const e = d.e as AnimeEntrant;
        n.foe = { ...e, name: this.battle.f[1].name, species: this.battle.f[1].species, proficiency: { ...START_PROFICIENCY } };
        n.foeReady = true;
        this.netBegin();
      } else if (d.t === 'rs' && !n.host) {
        // 2026-12-05 企画者「入った 側が バグってた。ガード 押したら ずっと 出っぱなし・重くて 遅い」
        // → ホストの ようすは 少し 前の もの。自分の ボタンの 状態(ガード・ため・スティック)は 上書き しない。
        //   自分の 場所は いきなり もどさず 少しずつ 合わせる・自分で 出した 技は 届くまで 消さない
        // 2026-12-05 企画者「招待されてる 側 重すぎて カクカク」→ 自分の 場所・技は 自分の 画面を 正しく する(netSync.guestApply)
        const ev = guestApply(this.battle, d.s as NetSnap, this.guestMem, performance.now());
        n.last = { winner: this.battle.winner, koAt: this.battle.koAt };
        // 自分の 指示は 自分の 画面の まま
        this.netLocal();
        if (!n.gotSnap) {
          n.gotSnap = true;
          this.setupDone = true;
          const st = this.root?.querySelector('.setup') as HTMLElement | null;
          if (st) st.style.display = 'none';
        }
        for (const e of ev) this.onEvent(e);
      } else if (d.t === 'ri' && n.host) {
        n.foeIn = { x: Number(d.x) || 0, z: Number(d.z) || 0, auto: !!d.a, hold: !!d.h, guard: !!d.g, px: Number(d.px), pz: Number(d.pz), fresh: true };
      } else if (d.t === 'rc' && n.host && typeof d.c === 'string') {
        if (n.inQ.length < 8) n.inQ.push(d.c as Command);
      }
      void from;
    });
  }

  /** 自分の 技が 決まった → 相手へ */
  private netReady(set: string[]): void {
    const n = this.net!;
    n.myReady = true;
    n.me = { ...n.me, techs: [...set] };
    const e = n.me;
    n.room.send({ t: 'rt', e: { stats: e.stats, instinct: e.instinct, techs: e.techs, form: e.form, name: e.name, species: e.species } });
    this.netBegin();
  }

  /** 2人とも 決まったら 試合を 作りなおす(ホストは すぐ・ゲストは ホストの 最初の ようすで 始まる) */
  private netBegin(): void {
    const n = this.net!;
    if (!n.myReady || !n.foeReady) return;
    const arena = this.battle.arena;
    this.battle = newAnimeBattle(n.me, n.foe, n.seed, 'manual', arena);
    this.applyControl();
    this.techButtons();
    if (n.host) {
      this.battle.f[1].techMode = 'manual';
      this.battle.f[1].pad = { x: 0, z: 0 };
      this.setupDone = true;
      const st = this.root?.querySelector('.setup') as HTMLElement | null;
      if (st) st.style.display = 'none';
    }
  }

  /** ゲスト: さいごに 自分で 技を 出した 時刻・さいごに 終わった 動き(ホストの ようすで 巻きもどさない) */
  private guestMem = newGuestMem();
  /** ゲスト: 技の ボタンを 押した → ホストへ */
  private netCmd(c: Command): void {
    const n = this.net;
    this.guestMem.cmdAt = performance.now();
    if (n && !n.host && this.setupDone) n.room.send({ t: 'rc', c });
  }

  /** ゲスト: 自分の 操作を 自分の MONZ に もどす(ホストの ようすで 上書き された あと) */
  private netLocal(): void {
    const f = this.battle.f[0];
    f.techMode = this.control === 'auto' ? 'auto' : 'manual';
    if (this.control === 'auto') f.pad = null;
  }

  /** 毎こま: ホストは 相手の 操作を 入れて ようすを 送る・ゲストは 操作を 送る */
  private netTick(real: number): void {
    const n = this.net!;
    const b = this.battle;
    n.sendT -= real;
    if (n.host) {
      if (n.sendT <= 0) {
        n.sendT = 1 / 15;
        n.room.send({ t: 'rs', s: snapOf(b, n.evBuf) });
        n.evBuf = [];
      }
    } else if (n.sendT <= 0) {
      n.sendT = 1 / 15;
      const f = b.f[0];
      n.room.send({ t: 'ri', x: f.pad ? +f.pad.x.toFixed(2) : 0, z: f.pad ? +f.pad.z.toFixed(2) : 0, a: this.control === 'auto' ? 1 : 0, h: f.hold ? 1 : 0, g: f.guardHold ? 1 : 0, px: +f.x.toFixed(2), pz: +f.z.toFixed(2) });
    }
  }

  /** ホスト: 相手(1番)の 操作を 入れる */
  private netFoeInput(): void {
    const n = this.net!;
    const q = this.battle.f[1];
    q.techMode = n.foeIn.auto ? 'auto' : 'manual';
    q.pad = n.foeIn.auto ? null : { x: n.foeIn.x, z: n.foeIn.z };
    q.hold = n.foeIn.hold;
    q.guardHold = n.foeIn.guard;
    // 2026-12-05 相手(入った 側)の 場所は 相手の 画面が 正しい → 届いたら 近づける(やられ中・大きく ずれた 時は こちらの まま)
    const { px, pz } = n.foeIn;
    if (n.foeIn.fresh && px !== undefined && pz !== undefined && Number.isFinite(px) && Number.isFinite(pz) && !isHitAct(q.act.k) && Math.hypot(px - q.x, pz - q.z) < 2.5) {
      q.x += (px - q.x) * 0.6;
      q.z += (pz - q.z) * 0.6;
    }
    n.foeIn.fresh = false;
    for (const c of n.inQ.splice(0)) giveCommand(this.battle, 1, c);
  }

  /** 相手が ぬけた */
  private netGone(): void {
    const n = this.net;
    if (!n || n.left) return;
    n.left = true;
    if (this.ended) return;
    this.ended = true;
    this.ui.resultTitle.textContent = 'あいてが ぬけた';
    this.ui.resultPrize.style.display = 'none';
    this.root?.classList.add('ended');
    for (const k of ['.again', '.toTitle']) (this.root?.querySelector(k) as HTMLElement | null)?.style.setProperty('display', 'none');
    const st = this.root?.querySelector('.setup') as HTMLElement | null;
    if (st) st.style.display = 'none';
    this.ui.result.style.display = 'flex';
  }

  private resize(): void {
    if (!this.root || !this.field) return;
    this.field.resize(this.root.clientWidth, this.root.clientHeight);
  }

  update(_time: number, delta: number): void {
    if (!this.field || !this.root) return;
    // 横画面で遊ぶ(企画者 2026-11-01)。縦のあいだは止めて「横にしてね」
    const portrait = this.root.clientWidth < this.root.clientHeight;
    this.ui.turn.style.display = portrait ? 'flex' : 'none';
    // オンラインは 縦に しても 止めない(相手が 待って しまう)
    if (portrait && !this.net) return;
    // オンライン: 技えらびの のこり時間
    if (this.net && !this.net.myReady && !this.net.left) {
      // 時計で 数える(アプリを 一度 とじても ずれない)
      this.net.setupT = Math.max(0, (this.net.setupEnd - performance.now()) / 1000);
      const tm = this.root.querySelector('.ntime');
      if (tm) tm.textContent = `のこり ${Math.max(0, Math.ceil(this.net.setupT))}秒`;
      if (this.net.setupT <= 0) this.netAutoGo?.();
    }
    // モデルを読みこむまで待つ(最大5秒)
    if (!this.started && !this.field.ready && (this.waitT += delta) < 5000) {
      this.field.render(this.battle, 0);
      return;
    }
    // 試合前の技のセッティングが終わるまで、試合は始めない
    if (!this.setupDone) {
      this.field.render(this.battle, real0(delta));
      return;
    }
    if (!this.started) {
      this.started = true;
      // 確認用ページ: BUNK のモデルを読めなかったら、理由を出す
      if (isPreview() && this.field.modelError) {
        const note = document.createElement('div');
        note.style.cssText = 'position:absolute;left:8px;bottom:80px;max-width:60%;font-size:11px;color:#fff;background:#c0182acc;padding:4px 8px;border-radius:6px;pointer-events:none';
        note.textContent = `BUNKのモデル: ${this.field.modelError}`;
        this.root.appendChild(note);
      }
      this.big('BATTLE START!');
      audio.se('whistle');
    }
    let dt = Math.min(delta / 1000, 0.1);
    const real = dt;
    // 確認用ページだけ: 動きをゆっくりにして確かめる(window.__b3dSlow。ふだんは使わない)
    if (isPreview()) dt *= (window as unknown as { __b3dSlow?: number }).__b3dSlow ?? 1;
    if (this.hitStop > 0) {
      this.hitStop -= dt;
      dt = 0;
    } else if (this.slowT > 0) {
      this.slowT -= dt;
      dt *= 0.3;
    }
    const b = this.battle;
    // スティックの向き(画面)→ 床の上の向き(カメラから見て、上 = 奥)。オートのときは AI が動かす
    if (this.control === 'manual') {
      const f = this.field.camForward;
      const sx = this.stick.x;
      const sy = -this.stick.y;
      b.f[0].pad = { x: f.x * sy - f.z * sx, z: f.z * sy + f.x * sx };
    }
    const net = this.net;
    if (net?.host) this.netFoeInput();
    if (dt > 0 && !animeFinished(b)) {
      b.events = [];
      const prevAct = actKey(b.f[0].act);
      stepAnime(b, dt);
      if (net && !net.host) {
        guestTrack(b, this.guestMem, prevAct, performance.now(), dt);
        // ゲスト: 先に 動かして 見せるだけ(出来事・勝ち負けは ホストから)
        b.events = [];
        b.winner = net.last.winner;
        b.koAt = net.last.koAt;
      }
      for (const e of b.events) this.onEvent(e);
      if (net?.host) net.evBuf.push(...swapSafe(b.events));
    }
    if (net && !net.left) this.netTick(real);
    if (this.zoomT > 0) {
      this.zoomT -= real;
      this.field.zoom += (ANIME.fx.ko.zoom - this.field.zoom) * Math.min(1, real * 20);
    } else this.field.zoom += (1 - this.field.zoom) * Math.min(1, real * 6);
    this.field.render(b, dt > 0 ? dt : real * 0.05);
    // ためている間: 光の粒(2026-11-05 コンボ3段め)
    this.chargeT -= dt;
    if (this.chargeT <= 0) {
      this.chargeT = 0.05;
      for (const f of b.f) if (f.act.k === 'tech' && f.act.sp === 'charge' && !f.act.fired) this.field.chargeFx(f.x, f.y + 0.7, f.z, !!f.act.full);
      // 新しい5体の技: 歩いている間の 炎・影
      for (const f of b.f) {
        if (f.act.k !== 'tech' || !f.act.fired) continue;
        const st = BEAST[f.act.id]?.[f.act.step ?? 0];
        if (st?.fx === 'fireTrail' || st?.fx === 'shadow' || st?.fx === 'flameAura' || st?.fx === 'waterTrail') this.field.beastTrail(st.fx, f.x, f.z);
      }
      // カウンターが できる間: 金色の粒
      for (const f of b.f) if (b.t < f.counterUntil) this.field.chargeFx(f.x, f.y + 0.7, f.z, true);
    }
    this.drawHud();
    if (isPreview()) this.drawFps(real);
    if (animeFinished(b) && !this.ended) this.showResult();
  }

  private breathSndT = -9;
  private fpsEl: HTMLDivElement | null = null;
  private fpsT = 0;
  private fpsN = 0;
  /** 確認用ページだけ: 重さの目安(1秒ごとの こま数・描く回数・三角の数)。目標は30以上 */
  private drawFps(real: number): void {
    this.fpsT += real;
    this.fpsN++;
    if (this.fpsT < 1) return;
    if (!this.fpsEl) {
      this.fpsEl = document.createElement('div');
      this.fpsEl.className = 'fps';
      this.fpsEl.style.cssText = 'position:absolute;left:50%;transform:translateX(-50%);top:46px;font:10px monospace;color:#fff;background:#0008;padding:1px 5px;border-radius:4px;pointer-events:none;z-index:5';
      this.root?.appendChild(this.fpsEl);
    }
    const info = this.field!.renderer.info.render;
    const fps = Math.round(this.fpsN / this.fpsT);
    this.fpsEl.textContent = `${fps}fps  描画${info.calls}  三角${Math.round(info.triangles / 1000)}k`;
    this.fpsEl.style.color = fps >= 30 ? '#fff' : '#ff8';
    (window as unknown as { __fps?: unknown }).__fps = { fps, calls: info.calls, tris: info.triangles };
    this.fpsT = 0;
    this.fpsN = 0;
  }

  private onEvent(e: AnimeEvent): void {
    const F = this.field!;
    const b = this.battle;
    // CROWNIE(闇)の 技の 炎は 紫(2026-11-06)
    const es = (e as { side?: number }).side;
    F.purpleFx = es !== undefined && b.f[es]?.species === 'crownie';
    switch (e.kind) {
      case 'call': {
        // 技の名前をさけぶ(アニメ風)。自分の指示 → 「BUNK、○○だ！」
        const t = getTech(e.tech);
        const f = b.f[e.side];
        // 通常攻撃(パンチ)は名前を出さない(何回も出すので)
        if (e.tech === 'punch') {
          audio.se('whoosh', { pitch: 1.4 });
          break;
        }
        // 企画者の音のファイルがある技は、ここで鳴らす(ギガントバースト)
        audio.techSe(e.tech, t.kind, 'call');
        // 大技: 横から顔と技の名前の帯が出る(止めない・じゃまにならない。2026-11-03 企画者)
        if (t.strength === '大技') this.cutin(e.side, t.name, formAt(this.level));
        const text = e.side === 0 ? (e.byCommand ? `${f.name}、${t.name}だ！` : `${f.name}の ${t.name}！`) : `あいての ${t.name}！`;
        this.call(text, hex(ELEMENT_HEX[t.element]), e.side === 0 ? '#3a9cff' : '#ff4a4a', e.side);
        break;
      }
      case 'fire': {
        const k = getTech(e.tech).kind;
        // 突進・回転の出だし: 足もとから砂けむり
        if (k === 'rush' || k === 'spin') {
          const fa = b.f[e.side];
          const fd = fa.act.k === 'tech' ? fa.act.dir : fa.face;
          if (fa.species === 'mofu') F.cotton(fa.x, 0.3, fa.z, 6, 0.8, 1.5);
          else F.launch(fa.x, fa.z, fd);
          F.shake(0.12);
        }
        // 2026-11-03 企画者の演出指示: 撃つ技は発射の光の輪
        // 新しい5体は 発射の 光の輪を 出さない(みんな 同じに 見えるので。2026-11-05)。炎は 口から 火の粉
        const neoSp = ['riot', 'snek', 'grit', 'vybe', 'shellz'].includes(b.f[e.side].species);
        if ((k === 'shot' || k === 'barrage' || k === 'beam') && !neoSp) F.muzzle(e.side, e.tech);
        else if (neoSp && getTech(e.tech).element === '炎') {
          const fa = b.f[e.side];
          F.flame(fa.x + Math.cos(fa.face) * 0.9, fa.y + 1, fa.z + Math.sin(fa.face) * 0.9, 0.4, 4);
        }
        // 落下: 跳ぶ時に足もとから砂けむり
        if (k === 'drop') {
          const fa = b.f[e.side];
          if (fa.species === 'mofu') F.cotton(fa.x, 0.3, fa.z, 8, 1, 2);
          else {
            F.dust(fa.x, fa.z, true);
            F.launch(fa.x, fa.z, fa.face + Math.PI);
          }
        }
        // 設置(重力プレス): 拳を地面にたたきつけた所にヒビと砂けむり・紫の輪
        if (k === 'field') {
          const fa = b.f[e.side];
          const gx = fa.x + Math.cos(fa.face) * 0.6;
          const gz = fa.z + Math.sin(fa.face) * 0.6;
          F.crack(gx, gz, 0.8);
          F.dust(gx, gz, true);
          F.groundRing(gx, gz, 0.8, 0xb060ff, 0.4, 2.5);
          F.shake(0.3);
        }
        // ほえる(威圧ロア): 画面が ゆれる
        if (k === 'debuff') {
          F.shake(0.35);
          audio.se('koBlast', { pitch: 0.6 });
        }
        if (k === 'beam') F.shake(0.25);
        // 技ごとの音(2026-11-03 企画者「音は技ごとに」)。ない時は型の音
        if (!audio.techSe(e.tech, k, 'fire')) {
          if (k === 'beam') audio.se('mcMagic');
          else if (k === 'shot' || k === 'barrage') audio.se('mcSlash', { pitch: 1.2 });
          else if (k === 'rush' || k === 'spin' || k === 'combo') audio.se('whoosh', { pitch: 0.8 });
          else if (k === 'barrier') audio.se('mcMagic', { pitch: 1.3 });
          else audio.se('hop', { pitch: 0.8 });
        }
        // 大技は画面が大きくゆれる(名前は上の小さい札だけ。試合が見えるように 2026-11-02)
        if (getTech(e.tech).strength === '大技') F.shake(0.3);
        break;
      }
      case 'hit': {
        F.flash(e.target);
        if (e.counter) {
          // カウンターが 当たった: 金色の星・止まる・ゆれる・画面が 光る
          F.monHit(e.x, e.y, e.z, 0, 'head', true);
          F.shockRing(e.x, e.y, e.z, 0xffd23a, 2.2);
          this.hitStop = Math.max(this.hitStop, 0.13);
          F.shake(0.4);
          this.screenFlash(0.35);
          audio.se('punchHeavy');
        }
        const ht = getTech(e.tech);
        const atk = b.f[e.side];
        const hdir = Math.atan2(b.f[e.target].z - atk.z, b.f[e.target].x - atk.x);
        const hcol = ht.element === '無' ? 0xff8a2a : ELEMENT_HEX[ht.element];
        // 型ごとの命中の光(2026-11-02 企画者の技演出イメージ)
        const mofuHit = atk.species === 'mofu' && ht.kind !== 'jab';
        // 新しい5体の技: 自分の光(beastFx)だけ。ほかの技と 同じ 当たりの光は 出さない
        const beastOwn = !!BEAST[e.tech];
        // GRIT・SHELLZ の技は 重い: 当たると 少し止まって 大きく ゆれる(2026-11-05 企画者「グリットとシェルズがまだ弱い感じ」)
        if (atk.species === 'grit' || (atk.species === 'shellz' && ht.kind !== 'jab')) {
          this.hitStop = Math.max(this.hitStop, 0.09);
          F.shake(0.32);
          F.dust(b.f[e.target].x, b.f[e.target].z, true);
        }
        if (mofuHit) {
          // MOFU の技が当たった: 綿毛と花びらが はじける(岩・火花は出さない)
          F.cotton(e.x, e.y, e.z, e.big ? 12 : 7, 0.8, 3);
          F.petals(e.x, e.y, e.z, e.big ? 10 : 5, 3.5);
        } else if (beastOwn) {
          // (光は beastFx)
        } else if (ht.kind === 'rush') F.rushHit(e.x, e.y, e.z, hdir, hcol, ht.strength === '強' || ht.strength === '大技');
        else if (ht.kind === 'spin') F.spinHit(e.x, e.y, e.z, hcol);
        else if (ht.kind === 'combo') {
          // 連続攻撃: 1発ごとにちがう光、さいごは派手に(2026-11-03 企画者の演出指示)
          const n = atk.act.k === 'tech' ? atk.act.n : 1;
          F.comboHit(e.x, e.y, e.z, hdir, n, n >= ht.hits, ht.strength === '強' || ht.strength === '大技');
        } else if (ht.kind === 'beam') F.explode(e.x, e.y, e.z, e.tech, true);
        // ツルのムチ(MOFU の通常攻撃): 葉っぱがはじける
        if (ht.kind === 'jab' && atk.jab.moves && atk.act.k === 'tech') F.monHit(e.x, e.y, e.z, hdir, atk.act.mv ?? atk.jab.moves[atk.act.n - 1] ?? 'clawR', !!atk.act.sp || atk.act.n >= atk.jab.parts.length);
        const whip = ht.kind === 'jab' && !!atk.jab.whip;
        if (whip) F.whipHit(e.x, e.y, e.z, atk.act.k === 'tech' && atk.act.n >= atk.jab.parts.length);
        // 雷の技: 短い放電
        if (ht.element === '雷') F.zap(e.x, e.y, e.z);
        if (ht.element === '炎') F.flameBurst(e.x, e.y, e.z);
        // 当たった所から光の輪(技の色)。大きい当たりは画面が白く光る(2026-11-02 企画者「技しょぼい」)
        // 新しい5体の 通常攻撃は 自分の光だけ(ほかの光と まざって 分かりにくくならないように)
        const own = (ht.kind === 'jab' && !!atk.jab.moves) || beastOwn;
        if (!whip && !own) F.shockRing(e.x, e.y, e.z, ELEMENT_HEX[getTech(e.tech).element] === 0xe0e0f0 ? 0xffd080 : ELEMENT_HEX[getTech(e.tech).element], e.big ? 1.8 : 1.1);
        // 画面の光・ゆれ・止まる時間は、技の強さで決める(弱い技でも迫力は出すが、控えめ)
        const lvS = { 弱: 0, 中: 1, 強: 2, 大技: 3 }[ht.strength];
        if (lvS >= 2) this.screenFlash(0.35 + lvS * 0.1);
        F.shake(0.18 + lvS * 0.1);
        // 通常攻撃のパンチは企画者の音(2026-11-02)
        if (ht.kind === 'jab' && b.f[e.side].jab.whip) audio.techSe('', 'whip', 'hit');
        else if (ht.kind === 'jab') {
          // 打撃(BUNK のパンチ・頭突き・体当たり・甲羅・しっぽ)は 企画者の音(2026-11-05)。爪・かみつき・電気は 前の音
          const mv = atk.act.k === 'tech' && atk.act.mv ? atk.act.mv : atk.jab.moves && atk.act.k === 'tech' ? atk.jab.moves[atk.act.n - 1] : 'punch';
          audio.se(mv === 'clawR' || mv === 'clawL' || mv === 'bite' || mv === 'zap' ? 'b3dPunchHit' : 'b3dStrikeHit');
        }
        // 爆炎ブレスの 食らう音は 打撃の音(2026-11-05 企画者)
        else if (e.tech === '爆炎ブレス' || e.tech === '闇の舌') audio.se('b3dStrikeHit');
        else if (!audio.techSe(e.tech, ht.kind, 'hit')) audio.se(e.big ? 'punchHeavy' : 'punch', { pitch: 0.9 + Math.random() * 0.2 });
        this.hitStop = Math.max(this.hitStop, [0.06, 0.08, 0.11, 0.15][lvS]);
        if (!e.big && !whip && !mofuHit && !own) F.explode(e.x, e.y, e.z, e.tech, false);
        // クリティカルは 英語で 小さく(2026-11-05 企画者)
        this.pop(`-${e.damage}`, e.target === 0 ? '#ff8a8a' : '#ffd23a', e.crit ? 'CRITICAL' : undefined);
        break;
      }
      case 'explode':
        F.explode(e.x, e.y, e.z, e.tech, e.big);
        audio.se('crackBig', { pitch: e.big ? 0.8 : 1.2 });
        break;
      case 'clash':
        F.clash(e.x, e.y, e.z);
        audio.se('koBlast', { pitch: 1.3 });
        this.pop('ぶつかった！', '#ffffff');
        break;
      case 'quake': {
        const qt = getTech(e.tech);
        if (b.f[e.side].species === 'mofu') {
          // MOFU: ふくらんで しぼむ風(岩・ヒビなし)
          F.cotton(e.x, 0.5, e.z, 14, 1.2, 3);
          F.petals(e.x, 0.6, e.z, 10, 3.5);
          F.groundRing(e.x, e.z, 0.8, 0xffffff, 0.35, 3);
          if (qt.strength === '大技') F.lightPillar(e.x, e.z, 0xffb0e0);
          if (!audio.techSe(e.tech, qt.kind, 'land')) audio.se('slam');
          break;
        }
        F.rocks(e.x, e.z);
        F.crack(e.x, e.z, qt.range * 0.35);
        F.groundRing(e.x, e.z, 0.8, 0xffffff, 0.3, 3);
        // 大技(天地轟砕): 紫の光の柱・岩・画面の光(企画者の演出指示)
        if (qt.strength === '大技') {
          F.lightPillar(e.x, e.z, qt.element === '無' ? 0xa040ff : ELEMENT_HEX[qt.element]);
          F.rocks(e.x, e.z);
          this.screenFlash(0.5);
          F.shake(0.7);
        }
        if (!audio.techSe(e.tech, qt.kind, 'land')) audio.se('slam');
        break;
      }
      case 'mark':
        F.mark(e.x, e.z, e.r, e.until);
        break;
      case 'impact': {
        const it = getTech(e.tech);
        // 落下の強さで着地を変える(跳躍プレスは控えめ・バンクブレイカーは強い。企画者の演出指示)
        const lvl = it.kind === 'drop' && it.strength === '中' ? 0 : it.strength === '大技' ? 2 : 1;
        const soft = b.f[e.side].species === 'mofu';
        F.impact(e.x, e.z, e.r, it.strength === '大技', lvl, soft);
        if (it.element === '炎') F.flameBurst(e.x, 0.3, e.z);
        if (lvl > 0 && !soft) {
          F.crack(e.x, e.z, e.r);
          this.screenFlash(0.4);
        }
        if (it.kind !== 'pillar' && !audio.techSe(e.tech, it.kind, 'land')) audio.se('slam');
        break;
      }
      case 'blocked':
        F.explode(e.x, e.y, e.z, null, false);
        F.domeHit(e.x, e.y, e.z);
        audio.se('guard');
        // 「ふせいだ！」の 文字は 出さない(2026-11-05 企画者「ふせいだ！っていらない」)
        break;
      case 'wallHit':
        // 攻撃が柱・壁に当たった
        F.wallHit(e.x, e.y, e.z);
        break;
      case 'comboHit': {
        // ツルのムチ(MOFU の通常攻撃): 1発ごとに ツルがのびる
        const wf = b.f[e.side];
        // 新しい5体: 爪・キバ・頭突き・甲羅・しっぽ・電気(当たらなくても 何をしたか 見えるように。2026-11-05)
        if (wf.jab.moves && wf.act.k === 'tech' && wf.act.id === 'punch') {
          const mv = wf.jab.moves[e.n - 1] ?? 'clawR';
          F.monSwing(wf.x, wf.z, wf.face, mv, wf.jab.range + 0.4, wf.y + 0.8, e.n >= wf.jab.parts.length);
          if (mv === 'clawR' || mv === 'clawL') audio.se('mcSlash', { pitch: 1.3 });
          else if (mv === 'zap') audio.se('mcSlash', { pitch: 1.9 });
          else audio.se('whoosh', { pitch: mv === 'bite' ? 1.5 : mv === 'tail' || mv === 'shell' ? 0.9 : 0.7 });
        }
        if (wf.jab.whip && wf.act.k === 'tech' && wf.act.id === 'punch') {
          F.vineWhip(e.side, wf.face, wf.jab.range + 0.4, e.n);
          audio.techSe('', 'whip', 'fire');
        }
        break;
      }
      case 'heal':
        // 回復(吸収・自分の場も)
        if (e.why === '吸収') F.drainFx(e.side === 0 ? 1 : 0, e.side);
        else if (e.why === '回復') F.healFx(e.side, b.f[e.side].act.k === 'tech' && getTech((b.f[e.side].act as { id: string }).id).strength === '大技');
        this.pop(`+${e.amount}`, '#7dff9a');
        if (e.why !== '場') audio.techSe('', 'heal', 'hit');
        break;
      case 'buff':
        F.buffFx(e.side, e.what);
        this.pop(e.what === 'def' ? 'まもりアップ！' : e.what === 'atk' ? 'こうげきアップ！' : 'すばやさアップ！', '#ffe040');
        break;
      case 'chip':
        // 少しのダメージ(やけど・どく・重力プレスの場)。よろけないので、数字だけ小さく
        this.pop(`-${e.damage}`, e.why === 'やけど' ? '#ff9a4a' : e.why === 'どく' ? '#c070ff' : '#b080ff');
        F.flash(e.target);
        break;
      case 'status':
        this.pop(
          e.effect === 'ふらつき' ? 'ふらふら！' : e.effect === 'まひ' ? 'しびれた！' : e.effect === 'やけど' ? 'やけどした！' : e.effect === 'どく' ? 'どくを うけた！' : e.effect === 'ねむり' ? 'ねむった…' : e.effect === '防御ダウン' ? 'まもりが下がった！' : e.effect === 'つかまった' ? 'はさまれた！' : e.effect === 'くっついた' ? 'くっついた！' : e.effect === 'すべる' ? 'つるつる すべる！' : e.effect,
          '#ffe040',
        );
        break;
      case 'dodge':
        audio.se('whoosh', { pitch: 1.5 });
        break;
      case 'zdash':
        // ZIPP の電撃ダッシュ: 走り出しに 放電と音(ためたほど大きい)
        F.zdashStart(e.side, e.x, e.z, e.dir, e.c);
        audio.se('whoosh', { pitch: 1.9 - e.c * 0.5 });
        if (e.c > 0.5) F.shake(0.12 + e.c * 0.12);
        break;
      case 'trapSet':
        audio.se('select', { pitch: 0.7 });
        break;
      case 'trapSnap':
        F.trapSnap(e.x, e.z);
        F.shake(0.18);
        audio.se('punchHeavy', { pitch: 1.6 });
        break;
      case 'blink':
        F.bolt(e.x0, 0.8, e.z0, e.x, 0.8, e.z, 1);
        audio.se('whoosh', { pitch: 2.2 });
        break;
      case 'pillar':
        // 落雷(ZIPP)・光の杭(KLAK)・光の砲撃(終端狙撃陣)(2026-11-03)
        if (e.look === 'bolt') {
          for (let k = 0; k < 3; k++) F.bolt(e.x + (Math.random() - 0.5) * 0.8, 12, e.z + (Math.random() - 0.5) * 0.8, e.x, 0.1, e.z, 2.2, 0.3);
          F.zap(e.x, 0.4, e.z);
          F.shake(0.22);
          audio.se('punchHeavy', { pitch: 1.8 });
          break;
        }
        if (e.look === 'rock') {
          // 重甲クラッシュの地割れ: 岩が つき出る
          F.rocks(e.x, e.z);
          F.crack(e.x, e.z, 1);
          F.dust(e.x, e.z, true);
          F.shake(0.15);
          audio.se('punchHeavy', { pitch: 0.7 });
          break;
        }
        if (e.look === 'stake' || e.look === 'beam') {
          F.shockRing(e.x, 0.3, e.z, e.look === 'beam' ? 0xfff0a0 : 0x80e0ff, e.look === 'beam' ? 2 : 1);
          if (e.look === 'beam') F.impact(e.x, e.z, 1.5, true);
          F.shake(e.look === 'beam' ? 0.3 : 0.15);
          audio.se('punchHeavy', { pitch: e.look === 'beam' ? 0.9 : 1.4 });
          break;
        }
        // 火柱が地面から噴き出す
        F.flameBurst(e.x, 0.4, e.z);
        F.rocks(e.x, e.z);
        F.shake(0.2);
        if (!audio.techSe('煉獄崩拳', 'pillar', 'land')) audio.se('mcFire', { pitch: 0.8 });
        break;
      case 'domeBurst':
        F.impact(e.x, e.z, 2.2, true);
        this.screenFlash(0.4);
        // 文字は 出さない(2026-11-05 企画者「ドーム反撃って真ん中に出るのやめよう」)
        audio.se('koBlast', { pitch: 1.2 });
        break;
      case 'ukemi':
        // 2026-11-02 企画者「受け身をとった表示いらない」→ 文字は出さない(音だけ)
        audio.se('whoosh', { pitch: 1.6 });
        break;
      case 'guard':
        audio.se('select', { pitch: 0.6 });
        break;
      case 'combo':
        this.showCombo(e.side, e.n);
        break;
      case 'comboBreak':
        break;
      case 'beastFx': {
        // 新しい5体の 技の 1歩(爪・キバ・炎・影・ドスン など。2026-11-05)
        const bf = b.f[e.side];
        const el = getTech(e.tech).element;
        const SP_COL: Record<string, number> = { riot: 0xff7a2a, snek: 0x9a4aff, grit: 0xd8b070, vybe: 0xffe040, shellz: 0x5ac8ff };
        const col = el === '無' ? SP_COL[bf.species] ?? 0xffffff : el === '闇' ? 0x9a4aff : ELEMENT_HEX[el];
        if (e.fx !== 'tongueOut') F.beastFx(e.fx, e.x, e.z, bf.x, bf.z, bf.y + 0.8, e.dir, e.hit, col);
        // SNEK 闇の舌: 口から のびる 舌(MOFU の ツルのムチと 同じ 見せ方。2026-11-05 企画者)
        if (e.fx === 'tongueOut') {
          const L = BEAST[e.tech]?.[0]?.hit?.line ?? 8;
          F.vineWhip(e.side, e.dir, L + 0.4, bf.act.k === 'tech' ? (bf.act.step ?? 0) + 1 : 1, 'tongue');
          audio.techSe('', 'whip', 'fire');
        }
        const fx = e.fx;
        if (fx.includes('claw')) audio.se('mcSlash', { pitch: 1.2 + Math.random() * 0.2 });
        else if (fx.includes('ite') || fx === 'bigJaw') audio.se('whoosh', { pitch: 1.6 });
        else if (fx === 'flame') {
          // 炎を 吐く 音は 吐きはじめに 1回だけ(当たる音は 打撃の音)
          if (b.t - this.breathSndT > 0.9) audio.se('mcFire', { pitch: 1.3 });
          this.breathSndT = b.t;
        }
        else if (fx.includes('spark') || fx === 'cross') audio.se('mcThunder', { pitch: 1.5 });
        else if (fx.includes('splash') || fx === 'waterTrail' || fx === 'whirl') audio.se('mcWater', { pitch: 1.3 });
        else if (fx === 'stomp' || fx === 'wave') audio.se('slam', { pitch: 1.3 });
        else if (fx === 'slam' || fx === 'darkSlam' || fx === 'titan' || fx === 'nova') audio.se('punchHeavy', { pitch: 0.7 });
        else if (fx === 'abyss' || fx === 'abyssBurst') audio.se('mcDark', { pitch: 1.2 });
        else audio.se('whoosh', { pitch: 0.8 });
        if (fx === 'titan' || fx === 'nova' || fx === 'abyssBurst') this.screenFlash(0.4);
        break;
      }
      case 'chargeFull': {
        // ためが いっぱい: 金色の輪・音(2026-11-05 コンボ3段め)
        const cf = b.f[e.side];
        F.shockRing(cf.x, cf.y + 0.8, cf.z, 0xffd23a, 1.2);
        audio.se('select', { pitch: 1.8 });
        break;
      }
      case 'power': {
        // ためた強い1発・ダッシュ攻撃を 出した
        const pf = b.f[e.side];
        if (e.sp !== 'air') F.dust(pf.x, pf.z, true);
        if (pf.jab.moves) F.monSwing(pf.x, pf.z, pf.face, e.mv, pf.jab.range + 1, pf.y + 0.8, true);
        else if (pf.jab.whip) F.vineWhip(e.side, pf.face, pf.jab.range + 1.2, 1);
        else F.shockRing(pf.x + Math.cos(pf.face) * 0.8, pf.y + 0.8, pf.z + Math.sin(pf.face) * 0.8, e.sp === 'charge' ? 0xffd23a : 0xffffff, 1 + e.c * 0.5);
        audio.se('whoosh', { pitch: e.sp === 'charge' ? 0.6 : 0.8 });
        break;
      }
      case 'cancel': {
        // 通常攻撃から 技へ つないだ: 白い輪が ぱっと光る
        const cf = b.f[e.side];
        F.shockRing(cf.x, cf.y + 0.8, cf.z, 0xffffff, 0.8);
        audio.se('select', { pitch: 1.5 });
        break;
      }
      case 'guardHit':
        // ガードで受けた: 青い光の盾が光る。ジャストガードは 白く強く光って すぐ動ける
        F.guardFlash(e.side, e.just);
        audio.se('guard', { pitch: e.just ? 1.5 : 1 });
        // 文字は出さない(2026-11-04 企画者「ジャストガードとかガードって文字もいらない」)。光・音・ゆれだけ
        if (e.just) {
          this.hitStop = Math.max(this.hitStop, 0.1);
          F.shake(0.15);
        }
        break;
      case 'guardBreak':
        F.guardFlash(e.side, false, true);
        F.shake(0.3);
        audio.se('crackBig', { pitch: 0.7 });
        break;
      case 'evaded':
        // 2026-11-04 企画者「避けたとかいらないかな」→ 文字は出さない
        break;
      case 'counterReady': {
        // カウンターが できる: 金色の輪と 音(文字は出さない。2026-11-05 コンボ4段め)
        const cf = b.f[e.side];
        F.shockRing(cf.x, cf.y + 0.8, cf.z, 0xffd23a, 1);
        audio.se('select', { pitch: 2 });
        break;
      }
      case 'finish':
        // しめの1発: 少し止まって スロー・金色の 大きな輪・はじける光・画面が光る(2026-11-05 コンボ5段め)
        this.hitStop = Math.max(this.hitStop, 0.15);
        this.slowT = Math.max(this.slowT, 0.35);
        F.shockRing(e.x, e.y, e.z, 0xffd23a, 2.6);
        F.rushHit(e.x, e.y, e.z, Math.atan2(e.z - b.f[e.side].z, e.x - b.f[e.side].x), 0xffd23a, true);
        F.shake(0.6);
        this.screenFlash(0.45);
        audio.se('punchHeavy', { pitch: 0.8 });
        break;
      case 'spike':
        // 地面へ たたきつけ: 下へ 光の輪・ゆれる
        F.shockRing(e.x, e.y, e.z, 0xff8a2a, 1.8);
        F.shake(0.45);
        this.hitStop = Math.max(this.hitStop, 0.08);
        audio.se('slam');
        break;
      case 'counter': {
        const cf = b.f[e.side];
        F.shockRing(cf.x, cf.y + 0.8, cf.z, 0xffffff, 1.3);
        break;
      }
      case 'land': {
        const f = b.f[e.side];
        F.dust(f.x, f.z, e.hard);
        if (e.hard) audio.se('land');
        // ふっとんだ相手が 地面に おちた: 地面の輪・ゆれ・音(着地が 分かるように 2026-11-05)
        if (e.hard && (f.act.k === 'down' || f.act.k === 'ko' || f.act.k === 'dodge')) {
          F.groundRing(f.x, f.z, 0.9, 0xffffff, 0.4, 2.2);
          F.shake(0.25);
          audio.se('slam', { pitch: 1.2 });
        }
        break;
      }
      case 'command':
        // 「いまは 出せない」は 出さない(2026-11-05 企画者)
        break;
      case 'ko':
        this.slowT = ANIME.fx.ko.slow;
        this.zoomT = ANIME.fx.ko.slow;
        this.big('KO'); // 2026-11-07 企画者「倒れたは やめよ。KO で」
        audio.se('koBlast');
        navigator.vibrate?.(120);
        F.shake(0.4);
        break;
      case 'timeUp':
        this.big('TIME UP');
        audio.se('whistle');
        break;
      case 'victory':
        audio.se(e.side === 0 ? 'cheer' : 'back');
        break;
    }
  }

  /** 画面が白く光る(大きい当たり) */
  private screenFlash(strength: number): void {
    if (!this.root) return;
    const el = document.createElement('div');
    el.style.cssText = `position:absolute;inset:0;background:#fff;opacity:${strength};pointer-events:none;z-index:4`;
    this.root.appendChild(el);
    el.animate([{ opacity: strength }, { opacity: 0 }], { duration: 220 }).onfinish = () => el.remove();
  }

  /** 大技の帯(約1秒。試合は止めない) */
  private cutin(side: 0 | 1, name: string, form: number): void {
    const el = this.root?.querySelector('.cutin') as HTMLElement | null;
    if (!el) return;
    (el.querySelector('img') as HTMLImageElement).src = assetUrl(`assets/battle3d/cutin_bunk_${Math.max(1, Math.min(3, form))}.webp`);
    (el.querySelector('b') as HTMLElement).textContent = name;
    el.className = `cutin ${side === 0 ? 'l' : 'r'}`;
    const out = side === 0 ? 'translateX(-105%)' : 'translateX(105%)';
    el.animate(
      [
        { opacity: 1, transform: out },
        { opacity: 1, transform: 'translateX(0)', offset: 0.15 },
        { opacity: 1, transform: 'translateX(0)', offset: 0.8 },
        { opacity: 0, transform: 'translateX(0)' },
      ],
      { duration: 950, easing: 'ease-out' },
    );
  }

  private call(text: string, color: string, border: string, side: 0 | 1 = 0): void {
    const el = this.ui.call;
    el.textContent = text;
    el.style.color = color;
    el.style.borderColor = border;
    el.className = `call ${side === 0 ? 'l' : 'r'}`;
    el.animate(
      [
        { opacity: 0, transform: 'translateY(-6px)' },
        { opacity: 1, transform: 'translateY(0)', offset: 0.1 },
        { opacity: 1, transform: 'translateY(0)', offset: 0.8 },
        { opacity: 0, transform: 'translateY(0)' },
      ],
      { duration: 1200 },
    );
  }

  private pop(text: string, color: string, sub?: string): void {
    const el = this.ui.pop;
    el.textContent = text;
    if (sub) {
      const s = document.createElement('small');
      s.textContent = sub;
      s.style.cssText = 'display:block;font-size:13px;letter-spacing:.12em;text-align:center;line-height:1;margin-bottom:2px';
      el.prepend(s);
    }
    el.style.color = color;
    el.animate(
      [
        { opacity: 0, transform: 'translate(-50%,-30%) scale(.7)' },
        { opacity: 1, transform: 'translate(-50%,-50%) scale(1.1)', offset: 0.2 },
        { opacity: 1, transform: 'translate(-50%,-55%) scale(1)', offset: 0.7 },
        { opacity: 0, transform: 'translate(-50%,-70%) scale(1)' },
      ],
      { duration: 800 },
    );
  }

  private big(text: string): void {
    const el = this.ui.big;
    el.textContent = text;
    el.animate(
      [
        { opacity: 0, transform: 'scale(2)' },
        { opacity: 1, transform: 'scale(1)', offset: 0.15 },
        { opacity: 1, transform: 'scale(1)', offset: 0.8 },
        { opacity: 0, transform: 'scale(1)' },
      ],
      { duration: 1700 },
    );
  }

  /** コンボの数を 当てた側の HP の下に 出す(すぐ うすく消える) */
  private showCombo(side: number, n: number): void {
    const el = this.ui.chit[side];
    if (!el) return;
    el.innerHTML = `<b>${n}</b>HIT`;
    el.classList.toggle('big', n >= 10);
    el.getAnimations().forEach((a) => a.cancel());
    el.animate(
      [
        { opacity: 1, transform: 'scale(1.25)' },
        { opacity: 1, transform: 'scale(1)', offset: 0.12 },
        { opacity: 1, transform: 'scale(1)', offset: 0.6 },
        { opacity: 0, transform: 'scale(1)' },
      ],
      { duration: 1300, fill: 'forwards' },
    );
  }

  private drawHud(): void {
    const b = this.battle;
    b.f.forEach((f, i) => {
      const r = f.hp / f.maxHp;
      this.ui.hp[i].style.width = `${r * 100}%`;
      this.ui.hp[i].style.background = r > 0.5 ? '#3ad070' : r > 0.2 ? '#ffc020' : '#ff4a4a';
      this.ui.num[i].textContent = `${f.hp}/${f.maxHp}`;
      // ガードの量(青。少ないと赤)
      const g = f.guardGauge / ANIME.guard.max;
      this.ui.guard[i].style.width = `${g * 100}%`;
      this.ui.guard[i].style.background = g > 0.3 ? '#7ad0ff' : '#ff6a4a';
    });
    this.ui.timer.textContent = String(Math.max(0, Math.ceil(ANIME.timeLimit - b.t)));
    const me = b.f[0];
    for (const c of [...me.techs, 'dodge', 'jump', 'punch'] as Command[]) {
      const s = commandState(b, 0, c);
      const btn = this.ui.btn[c];
      if (!btn) continue;
      btn.el.classList.toggle('queued', s === 'queued');
      // ガードボタンは よけるが 待ち時間でも ガードは 出せるので、暗くしない(待ち時間は 下からの 黒い ぬりで 分かる)
      btn.el.classList.toggle('cool', s === 'cooldown' && c !== 'dodge');
      const total = c === 'dodge' ? ANIME.dodge.cooldown : c === 'jump' ? ANIME.jump.cooldown : getTech(c).cooldown;
      btn.cd.style.height = `${s === 'cooldown' ? (Math.max(0, me.cooldown[c] - b.t) / total) * 100 : 0}%`;
    }
    // 追い打ちが できる: こうげきボタンを 金色に
    const chase = this.control === 'manual' && canChase(b, me);
    const ab = this.ui.btn.punch?.el;
    if (ab) {
      ab.classList.toggle('chase', chase);
      if (chase) ab.classList.remove('cool');
    }
  }

  private showResult(): void {
    this.ended = true;
    const w = this.battle.winner;
    // 2026-11-07 企画者「勝ちは WIN・負けは LOSE」「キャラのアップ画面に」→ 自分の MONZ を アップで
    this.ui.resultTitle.textContent = w === 0 ? 'WIN' : w === 1 ? 'LOSE' : 'DRAW';
    this.ui.result.classList.toggle('lose', w === 1);
    // 2026-11-07 企画者「WIN と LOSE は 自キャラだけでいい」→ 勝っても 負けても 自分の MONZ を 映す
    if (this.field) this.field.closeup = 0;
    this.root?.classList.add('ended');
    // ストーリー: 勝ったら そのマスをクリア(保存)
    // 2026-11-07 企画者: 勝ったら ごほうび(STREET KING は ステージの番号×10・バトルモードは ★の数で。2回目からは 2割)
    let prize = '';
    if (this.net) for (const k of ['.again', '.toTitle']) (this.root?.querySelector(k) as HTMLElement | null)?.style.setProperty('display', 'none');
    if (w === 0 && (this.params.mode === 'story' || this.params.mode === 'free')) {
      const rec = new LifeRecord(loadLife());
      const cpu = CPU_LEVELS.find((c) => c.id === this.params.cpu) ?? CPU_LEVELS[1];
      const got = this.params.mode === 'story' ? (this.params.stage ? rec.rumbleWin('story', this.params.stage) : null) : rec.rumbleWin('free', cpu.prof, cpu.id);
      if (got) prize = `EXP +${got.exp}　コイン +${got.coins}${got.first ? '' : '（2回目から）'}`;
    }
    this.ui.resultPrize.textContent = prize;
    this.ui.resultPrize.style.display = prize ? 'block' : 'none';
    const leaveBtn = this.root?.querySelector('.leave') as HTMLElement | null;
    if (leaveBtn) leaveBtn.textContent = this.params.mode === 'story' ? (w === 0 ? 'すすむ' : 'ストーリーへ') : 'もどる';
    // タイトルへ は ストーリーの 時だけ(バトルモードの もどるは もう タイトル)
    const titleBtn = this.root?.querySelector('.toTitle') as HTMLElement | null;
    if (titleBtn) titleBtn.style.display = this.params.mode === 'story' ? '' : 'none';
    if (this.net) (this.root?.querySelector('.again') as HTMLElement | null)?.style.setProperty('display', 'none');
    this.ui.result.style.display = 'flex';
  }

  private leave(): void {
    audio.se('back');
    // ストーリーは ストーリーの画面へ・バトルモードは モードえらびへ
    this.scene.start(this.params.mode === 'story' ? 'RumbleStory' : this.params.mode === 'free' || this.params.mode === 'online' ? 'RumbleMode' : 'BattleMenu', this.params.mode === 'story' ? { justPlayed: this.params.stage, won: this.battle.winner === 0 } : undefined);
  }

  private cleanup(): void {
    window.removeEventListener('resize', this.onResize);
    // オンライン: 試合を 出たら 部屋も ぬける
    if (this.net) {
      this.net.off?.();
      if (curRoom() === this.net.room) setRoom(null);
      this.net = undefined;
      this.netAutoGo = undefined;
    }
    this.keys?.stop();
    this.keys = undefined;
    // 先に 画面から 外す(3D の 片づけで 何か 起きても、おおいが 残って 押せなく ならない ように)
    this.root?.remove();
    this.root = undefined;
    try {
      this.field?.dispose();
    } catch {
      /* 片づけに 失敗しても 続ける */
    }
    this.field = undefined;
  }
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
