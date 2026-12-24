import { friends as friendData } from '../net/friends';
import { hasPad, isPc, keyMove, listenKeys } from '../ui/keyInput';
import { openKeyConfig } from '../ui/keyConfig';
import type { KeyAction } from '../core/keyBinds';
import * as Phaser from 'phaser';
import { showRewardedAd, AD_OFF_ATTR, AD_OFF_STYLE, AD_READY } from '../net/ads';
import { AD_GEMS } from '../core/adReward';
import { audio } from '../audio/engine';
import { VOLUME_STEPS } from '../audio/settings';
import { nearSpot, toPlace, RANCH_MAX, sortItems, openShortcut, openGate, MAOU_TALK, maouChange } from '../core/adventure/sim';
import { CELL, FLOOR, roomAt } from '../core/adventure/dungeon';
import { USE_CSS, useArtHtml } from './advIcons';
import { SHOP } from '../core/adventure/shop';
import { takePendingJoin } from '../ui/friendUi';
import { STAMPS, STAMP_COOL } from '../core/adventure/stamps';
import { holdToInfo, showBox, showGacha, showHideout, showIntro, showEnding, showRoleSelect, showShop, showStall, showRanch, showDex, showTour, TOWN_CSS, type TownCtx } from './advTown';
import { showRumor } from './advDefense';
import { DEF_UNITS } from '../core/defense/units';
import { defReward } from '../core/defense/sim';
import { stallStock, type StallItem } from '../core/adventure/shop';
import { mulberry32 } from '../core/rng';
import { ADV, RANKS, TAME, TURTLE, turtleAnswer, throwLink, linkAimAt, nearStall, placeStall, equipStartWeapon, rpgJabReach, ALLEY_TOP, isBoss, MOB_KINDS, newAdventure, stepAdventure, playerRoom, adventureReward, aimPreview, unequip, useBagItem, canEquip, reviveLeaf, reviveNow, giveUp, downLeft, dropBagItem, takeFromBag, boxCap, nextBoxCap, BOX_MAX, addToBag, stackBag, itemCount, useCount, useQuick, setQuick, quickOf, useKindOf, USE_ITEMS, bagCap, nextBagCap, BAG_LIMIT, SELF_KINDS, SLOT_NAMES, type AdvItem, type AdvState, type AdvTech, type GearSlot } from '../core/adventure/sim';
import { getTech, techDesc } from '../core/battle3d/techTable';
import { RANK_HEX, mobArtFile } from '../render/dungeonView';
import { DEX, dexCaught } from '../core/adventure/dex';
import { assetUrl } from '../assetUrl';
import type { Proficiency } from '../core/battle3d/config';
import type { AnimeEntrant } from '../core/battle3d/anime';
import { formAt, learnAt, slotsAt } from '../core/battle3d/techLearn';
import { addStats, autoGrowthAt, speciesStats, STAT_LABELS, type StatBlock, type StatKey } from '../core/stats';
import type { SpeciesId } from '../core/species';
import { LifeRecord, loadLife } from '../core/lifeSave';
import { modelFor } from '../core/roster';
import { isChargeTech, RPG_SPECIAL, GEAR_ICON, HEAD_MODEL, BODY_MODEL, ROLE_OF, ANY_WEAPON, ALL_WEAPONS, ALL_GACHA, RPG_MODEL, RPG_SPECIES, START_WEAPON, WEAPON_LIST, GACHA_WEAPONS, rpgLearned, rpgTechDesc, ROLE_PICKS, rolePickName, advTechName, CHARM_SKILL, isCharmSkill } from '../core/rpg/roles';

/** 擬人化RPG の 試作(確認用ページ --rpg)。冒険の 画面を 借りて 試す */
// 2026-11-28 企画者「冒険は、モンズは 全部 擬人化して やる」→ 擬人化の モデルが ある 種族は 冒険でも 擬人化(確認用ページは いつも)
const rec0 = () => new LifeRecord(loadLife());
const rpgTest = () => !!(window as { __MONZ_RPG?: boolean }).__MONZ_RPG || RPG_SPECIES.includes(partnerEntrant().entrant.species);
/** CROWNIE の 人に 1回 だけ 渡す ジェム(2026-12-02 企画者) */
const CROWN_GIFT = 100_000;
/** 確認用: 画質は そのまま 1秒 30コマ だけ ためす(2026-12-05 企画者) */
const fps30 = { on: false };
/** 確認用: 画面の 細かさ だけ 下げて ためす(影は そのまま。2026-12-05 企画者「他に 方法 ない？」) */
const devPixel = { r: 1.5 };
/** みんなへの プレゼント(1人 1回。冒険に 入った 時)。2026-12-05 企画者「みんなに 2000 ジェム あげよう」 */
const ALL_GIFTS: { id: string; gems: number; to?: string }[] = [
  { id: 'gems2000_20261205', gems: 1000 }, // 2026-12-22 企画者「2000 じゃなくて 1000 ジェム に しよう」(もう もらった 人は そのまま・2回 もらわない)
  // 2026-12-07 企画者「3261 5970 に 1000 ジェム 一回だけ プレゼント」(フレンドの 番号で 1人 だけ)
  { id: 'gems1000_32615970_20261207', gems: 1000, to: '32615970' },
  // 2026-12-10 企画者「1335 2714の友達に一回だけ1000ジェムプレゼントして」
  { id: 'gems1000_13352714_20261210', gems: 1000, to: '13352714' },
  // 2026-12-24 企画者「7708 2341に一回だけ2000ジェム送って」
  { id: 'gems2000_77082341_20261224', gems: 2000, to: '77082341' },
];
/** 試作の 見た目: false = 3D(B)・true = 3D から 写した ドット(C) */
const rpgPixel = { on: false };
/** 試作で 動かす 擬人化の 種族 */
const rpgPick = { i: -1 };
/** ロールの 名前(画面用)。クラウニーは 全部の 武器【仮】 */
// 2026-12-02 企画者「クラウニーの ロールは オールラウンダー じゃなくて ゲームマスター」
const roleLabel = (sp: string): string => (ANY_WEAPON.has(sp) ? 'ゲームマスター' : rolePickName(sp));
const rpgSp = (): string => {
  // はじめは 自分の MONZ の 種族(擬人化の モデルが あれば)
  if (rpgPick.i < 0) rpgPick.i = Math.max(0, RPG_SPECIES.indexOf(partnerEntrant().entrant.species));
  return RPG_SPECIES[rpgPick.i] ?? 'bunk';
};
/**
 * ロール(2026-12-05 企画者「好きな ロールに 決められる」)。もとの キャラの 名前(武器・技・強みは その キャラの もの)。
 * えらんで いない(前から 冒険して いる キャラ)・クラウニーは その キャラ 自身
 */
const roleSp = (): string => {
  const sp = rpgSp();
  if (ANY_WEAPON.has(sp)) return sp;
  const r = loadLife().adv?.inv?.[sp]?.role;
  return r && ROLE_PICKS.some((x) => x.sp === r) ? r : sp;
};

/** 技の 名前 → 冒険で 使う 技 */
/** 2026-12-04 リンクベリーで おぼえる スキル */
const SOUL_SEED = 'ソウルシード';
function advTech(id: string | undefined): AdvTech | null {
  if (!id) return null;
  const t = getTech(id);
  return { id, kind: t.kind, power: t.power ?? 0, cooldown: Math.max(2, t.cooldown), element: t.element, effect: t.effect ?? 'なし', strength: t.strength };
}
import { DungeonView, ecoMode, type FriendPose } from '../render/dungeonView';
import { ECO } from '../render/eco';
const ECO_PIXEL = ECO.pixel;
/** スマホ(指で さわる 小さい 画面。タブレット・パソコンは ちがう) */
const IS_PHONE = (() => {
  try {
    return matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) <= 520;
  } catch {
    return false;
  }
})();
import { curRoom, type OnlineRoom } from '../net/online';
import { takeLeaf, netHeal, netHealArea, type HealArea, dropAlly, netAddMob, netHurt, netKill, netMobHit, netSolve, netBox, netPress, netCrate, netDrop, netPick, netHouse, netMobFires, netChest, setAlly, type Field, type Shot, type Actor, type AdvEvent, type MobKind } from '../core/adventure/sim';
import { UI_FONT } from '../ui/paint';
const UI_FONT_Q = UI_FONT.replace(/"/g, "'");
import { partnerEntrant } from './AutoBattleScene';

/**
 * 冒険(2026-11-07 企画者)。試作: 1階だけ。今 育てている MONZ で ダンジョンを 歩き、モブを 全部 倒して 出口へ。
 * 横画面。左で 移動・右の こうげき で 攻撃。技・ドロップ・ボスは 次の 段階(docs/ADVENTURE.md)。
 */
const CSS = `
.adv{position:fixed;inset:0;z-index:50;background:#0b0712;color:#fff;font-family:${UI_FONT};user-select:none;-webkit-user-select:none;touch-action:none;overflow:hidden}
.adv canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
.adv .top{position:absolute;left:0;right:0;top:0;display:flex;align-items:center;gap:10px;padding:calc(env(safe-area-inset-top) + 8px) calc(env(safe-area-inset-right) + 12px) 0 calc(env(safe-area-inset-left) + 12px);pointer-events:none}
.adv .top>*{pointer-events:auto}
.adv .back{background:#16101ccc;border:0;color:#fff;font:900 15px ${UI_FONT};padding:8px 12px;border-radius:10px}
/* 確認用の ボタン(2026-12-04 企画者「確認の ボタン 邪魔すぎる」→ ふだんは とじる・小さく 1行) */
.adv .dev .back:not(.devTog){font-size:12px;padding:5px 8px;white-space:nowrap}
.adv .dev:not(.open) .back:not(.devTog){display:none}
.adv .mates{position:absolute;z-index:4;left:calc(env(safe-area-inset-left) + 10px);top:calc(env(safe-area-inset-top) + 102px);display:flex;flex-direction:column;gap:5px;pointer-events:none}
.adv .mates .mt{width:118px;background:#16101cb8;border-radius:9px;padding:3px 7px 3px;color:#fff}
.adv .mates .mt.dn{opacity:.6}
.adv .mates .mn{display:flex;justify-content:space-between;gap:4px;font-weight:900;font-size:11px;line-height:14px;white-space:nowrap}
.adv .mates .mn span{overflow:hidden;text-overflow:ellipsis}
.adv .mates .mn b{color:#ffd23a;font-size:10px}
.adv .mates .mb{height:6px;background:#3a2a44;border-radius:4px;overflow:hidden;margin-top:2px}
.adv .mates .mb i{display:block;height:100%;transition:width .15s}
.adv .mates .mh{font-size:9px;line-height:11px;text-align:right;opacity:.85}
.adv .me{background:#16101ccc;border-radius:12px;padding:5px 10px;min-width:180px}
.adv .me .nm{font-size:13px;font-weight:900}
.adv .me .bar{height:10px;background:#3a2a44;border-radius:6px;overflow:hidden;margin-top:3px}
.adv .me .bar i{display:block;height:100%;background:#3ad070;width:100%;transition:width .15s}
.adv .me .num{font-size:11px;text-align:right}
.adv .goal{margin-left:auto;background:#16101ccc;border-radius:12px;padding:7px 12px;font-size:14px;font-weight:900}
.adv .goal b{color:#ffd23a}
.adv .stickZone{position:absolute;left:0;top:60px;bottom:0;width:50%;touch-action:none}
.adv .stickBase{position:absolute;width:120px;height:120px;margin:-60px 0 0 -60px;border-radius:50%;background:#ffffff30;border:3px solid #ffffffa0;display:none;pointer-events:none}
.adv .stickKnob{position:absolute;left:50%;top:50%;width:56px;height:56px;margin:-28px 0 0 -28px;border-radius:50%;background:#ffffffd0;border:3px solid #16101c}
.adv .stickHint{position:absolute;left:calc(env(safe-area-inset-left) + 40px);bottom:calc(env(safe-area-inset-bottom) + 34px);width:110px;height:110px;border-radius:50%;border:3px dashed #ffffff80;color:#ffffffc0;font-weight:900;font-size:13px;display:flex;align-items:center;justify-content:center;text-align:center;pointer-events:none}
.adv .atk{position:absolute;right:calc(env(safe-area-inset-right) + 26px);bottom:calc(env(safe-area-inset-bottom) + 26px);width:92px;height:92px;border-radius:50%;border:4px solid #fff;background:#e0303a;color:#fff;font:900 16px ${UI_FONT};box-shadow:0 5px 0 #16101c}
.adv .atk:active{transform:translateY(3px);box-shadow:0 2px 0 #16101c}
/* 2026-11-07 企画者「攻撃の まわりに 技4個の 丸ボタン・小さめ・一旦 ABCD」「アイテムを 使う 丸ボタン」 */
.adv .tb,.adv .ib{position:absolute;width:46px;height:46px;border-radius:50%;border:3px solid #fff;background:#3a2a6acc;color:#fff;font:900 17px ${UI_FONT};box-shadow:0 3px 0 #16101c;overflow:hidden;padding:0}
.adv .tb .cd{position:absolute;inset:0;border-radius:50%;pointer-events:none}
.adv .tb .lb,.adv .ib .lb{position:relative}
.adv .tb.sup{background:#2a8a5acc}
.adv .tb.summon{background:#7a3ac8cc}
.adv .tb:disabled{opacity:.35}
.adv .ib{width:50px;height:50px;background:#2a8a3acc;font-size:12px;line-height:1.05}
.adv .ib b{display:block;font-size:15px}
.adv .ib:disabled{opacity:.4}
/* 2026-12-02 企画者「D の ボタンで 上に 打ちたいのに キャンセルに なる」→ 上の まん中 →「右側の 上の 方。ドラッグ してる 時 持ち物と 技の ボタンは 消す」→ 右上(持ち物の ボタンの 場所) */
.adv .cancel{position:absolute;right:calc(env(safe-area-inset-right) + 14px);top:calc(env(safe-area-inset-top) + 6px);width:66px;height:66px;border-radius:50%;border:3px solid #fff;background:#16101ccc;color:#fff;font:900 12px ${UI_FONT};display:none;align-items:center;justify-content:center;pointer-events:none;z-index:6}
.adv .cancel.over{background:#e0303a;transform:scale(1.12)}
.adv .tb:active,.adv .ib:active{transform:translateY(2px);box-shadow:0 1px 0 #16101c}
.adv .bagBtn{background:#16101ccc;border:2px solid #ffffff60;color:#fff;font:900 14px ${UI_FONT};padding:7px 12px;border-radius:12px}
/* 2026-12-05 スタンプ(オンラインで 仲間が いる 時 だけ) */
.adv .stampBtn{display:none;pointer-events:auto;background:#16101ccc;border:2px solid #ffd23a;color:#ffd23a;font:900 14px ${UI_FONT};padding:7px 10px;border-radius:12px}
.adv .stampPal{position:absolute;z-index:15;right:calc(env(safe-area-inset-right) + 12px);top:calc(env(safe-area-inset-top) + 52px);display:none;grid-template-columns:repeat(4,auto);gap:6px;background:#16101ce0;border:2px solid #ffd23a;border-radius:14px;padding:8px}
.adv .stampPal button{font:900 14px ${UI_FONT};background:#fffdf4;color:#16101c;border:3px solid #16101c;border-radius:12px;padding:8px 6px;min-width:84px}
.adv .stampPal button:active{transform:scale(.94)}
.adv .stampPal button.img{padding:0;border:0;background:none;min-width:0}
.adv .stampPal button.img img{width:96px;height:48px;display:block;pointer-events:none}
.adv .bag{position:absolute;inset:0;z-index:20;background:#0b071299;display:none;align-items:center;justify-content:center;padding:calc(env(safe-area-inset-top) + 8px) calc(env(safe-area-inset-right) + 14px) calc(env(safe-area-inset-bottom) + 8px) calc(env(safe-area-inset-left) + 14px)}
.adv.bagOn .stickHint{visibility:hidden}
.adv .bag .eqRow{display:flex;gap:8px;align-items:stretch}
.adv .bag .eqRow>div:not(.pv){flex:1;min-width:0;display:flex;flex-direction:column;gap:8px}
.adv .bag .pv{flex:0 0 96px;height:132px;align-self:center;border:2px solid #ffffff40;border-radius:10px;background:#2a1f40;overflow:hidden;position:relative}
.adv .bag .pv canvas{position:static;width:100%;height:100%;display:block}
.adv .bag .box{width:min(100%,720px);max-height:100%;overflow:auto;background:#1e1430;border:3px solid #ffd23a;border-radius:16px;padding:10px 14px;display:flex;flex-direction:column;gap:8px;box-sizing:border-box}
.adv .bag h3{margin:0;font-size:16px;color:#ffd23a;display:flex;justify-content:space-between;align-items:center}
.adv .bag .gear{display:flex;gap:8px;flex-shrink:0}
.adv .bag .gs{flex:1;border:2px dashed #ffffff60;border-radius:10px;padding:3px 6px;line-height:1.15;text-align:center;font-size:12px;font-weight:900;background:#ffffff10;color:#fff}
.adv .bag .gs.on{border-style:solid}
.adv .bag .grid{display:grid;grid-template-columns:repeat(10,1fr);gap:5px;flex-shrink:0;max-height:var(--bagH,none);overflow-y:auto}
.adv .bag .it{aspect-ratio:1;border-radius:9px;border:2px solid #ffffff40;background:#ffffff10;color:#fff;font:900 11px ${UI_FONT};display:flex;flex-direction:column;align-items:center;justify-content:center;padding:0;line-height:1.1}
.adv .bag .it b{font-size:15px}
.adv .bag .note{font-size:11px;color:#c8bcd8}
.adv .bag .techBtn{border:2px solid #ffd23a;border-radius:9px;background:#3a2a6a;color:#ffd23a;font:900 15px ${UI_FONT}}
.adv .bag .capBtn{border:2px solid #7ad8ff;border-radius:9px;background:#1a3a5a;color:#bfeeff;font:900 13px ${UI_FONT}}
.adv .bag .trashOk{font:900 13px ${UI_FONT};padding:3px 14px;border-radius:9px;border:2px solid #16101c;background:#ff4a5a;color:#fff}
.adv .bag .trashBtn{border:2px solid #ff8a94;border-radius:9px;background:#3a1a2a;color:#ff8a94;font:900 15px ${UI_FONT}}
.adv .bag .tslots{display:grid;grid-template-columns:repeat(4,1fr);gap:6px}
.adv .bag .ts{border:2px dashed #ffffff60;border-radius:10px;padding:6px 4px;background:#ffffff10;color:#fff;font:900 12px ${UI_FONT};min-height:52px}
.adv .bag .ts.on{border-style:solid;border-color:#ffd23a;background:#ffd23a30}
.adv .bag .ts.lock{opacity:.35}
.adv .bag .tl{display:grid;grid-template-columns:repeat(3,1fr);gap:5px}
.adv .bag .tk{border:2px solid #ffffff40;border-radius:9px;padding:6px 4px;background:#ffffff10;color:#fff;font:900 12px ${UI_FONT};text-align:left}
.adv .bag .tk.used{opacity:.5}
.adv .bag .tk small{display:block;font-size:10px;font-weight:700;color:#c8bcd8;margin-top:3px;line-height:1.3}
.adv .bag .ts i,.adv .bag .tk i{font-style:normal;font-size:10px;padding:0 4px;border-radius:4px;margin-right:4px;color:#16101c}
.adv .bag .close{align-self:center;font:900 16px ${UI_FONT};padding:7px 26px;border-radius:12px;border:3px solid #16101c;background:#ffd23a;color:#16101c}
.adv .stallBtn{position:absolute;z-index:6;left:50%;transform:translateX(-50%);bottom:calc(env(safe-area-inset-bottom) + 84px);font:900 17px ${UI_FONT};padding:10px 20px;border-radius:14px;border:3px solid #16101c;background:#5ae0ff;color:#16101c;box-shadow:0 4px 0 #16101c;display:none}
.adv .smsg{position:absolute;left:0;right:0;top:calc(env(safe-area-inset-top) + 64px);text-align:center;font:900 14px ${UI_FONT};color:#fff;text-shadow:0 2px 0 #16101c,0 0 4px #16101c;pointer-events:none;opacity:0;transition:opacity .3s;z-index:5}
.adv .msg{position:absolute;left:0;right:0;top:30%;text-align:center;font:900 min(30px,7vh) ${UI_FONT};color:#ffe680;text-shadow:0 3px 0 #16101c,0 0 4px #16101c,0 0 8px #16101c;pointer-events:none;opacity:0;transition:opacity .3s}
.adv .result{position:absolute;inset:0;background:#0b0712d0;display:none;flex-direction:column;align-items:center;justify-content:center;gap:12px}
.adv .result h1{margin:0;font-size:min(64px,13vh);letter-spacing:.06em;color:#ffd23a;-webkit-text-stroke:3px #16101c;text-shadow:0 6px 0 #16101c}
.adv .result.lose h1{color:#9ab4ff}
.adv .result p{margin:0;font-size:17px;font-weight:900}
.adv .result .row{display:flex;gap:12px}
.adv .result button{font:900 19px ${UI_FONT};padding:9px 22px;border-radius:14px;border:3px solid #16101c;background:#ffd23a;color:#16101c;box-shadow:0 4px 0 #16101c}
.adv .rot{position:absolute;inset:0;z-index:40;display:none;align-items:center;justify-content:center;background:#0d0614f5}
.adv .rot div{border:4px solid #ffd23a;border-radius:18px;background:#16101c;color:#ffd23a;font-weight:900;font-size:26px;padding:22px 30px;text-align:center}
.adv .rot small{display:block;color:#fff;font-size:14px;margin-top:8px}
.adv .rot .rback{position:absolute;left:calc(env(safe-area-inset-left) + 16px);top:calc(env(safe-area-inset-top) + 24px);background:#16101c;border:2px solid #ffd23a;color:#fff;font-weight:900;font-size:18px;padding:12px 18px;border-radius:12px;min-height:48px}
@media (orientation:portrait){.adv .rot{display:flex}}
`;

/** 確認用ページかどうか(MONZ RUMBLE から 入った) */
const isPreview = () => ['Battle3D', 'RumbleMode', 'Adventure'].includes((window as { __MONZ_START?: string }).__MONZ_START ?? '');
/** 確認用: ためす レベルと 型 */
/** 確認用: ボスの 部屋へ(ボスから 5〜8 はなれた 歩ける 床。マグマ・穴は さける) */
function devToBoss(s: AdvState): void {
  const b = s.mobs.find((m) => isBoss(m));
  if (!b) return;
  const f = s.floor;
  const ri = roomAt(f, b.x, b.z);
  const r = f.rooms[ri];
  if (!r) return;
  let best: { x: number; z: number; d: number } | null = null;
  for (let y = r.y; y < r.y + r.h; y++)
    for (let x = r.x; x < r.x + r.w; x++) {
      if (f.tiles[y * f.w + x] !== FLOOR) continue;
      const px = (x + 0.5) * CELL;
      const pz = (y + 0.5) * CELL;
      const d = Math.abs(Math.hypot(px - b.x, pz - b.z) - 6.5);
      if (!best || d < best.d) best = { x: px, z: pz, d };
    }
  if (!best) return;
  s.player.x = best.x;
  s.player.z = best.z;
  s.player.face = Math.atan2(b.z - best.z, b.x - best.x);
}
const advDev: { level: number; type: string; species: string | null; w3?: boolean; w4?: boolean; w5?: boolean; open?: boolean; boss?: boolean } = { level: 1, type: 'power', species: null };
const DEV_SPECIES = ['bunk', 'mofu', 'zipp', 'puni', 'klak', 'riot', 'snek', 'grit', 'vybe', 'shellz', 'crownie'];
const DEV_LEVELS = [1, 10, 20, 25, 45, 50, 70, 100]; // 2026-12-15 企画者「確認で 100LV なれる ように」
/**
 * 今の 階(2026-11-24 企画者「次の 階に 行ける ワープ」・1〜10階 路地裏)。
 * 【仮】クリアで 次の 階へ(HP は 満タンに もどる・持ち物と 装備は 持ちこす)。負けたら 同じ 階から。もどるで 1階から
 */
const advRun: { floor: number; carry: Pick<AdvState, 'bag' | 'gear' | 'quick'> | null; net?: { seed: number; party: number } } = { floor: 1, carry: null };
/** 擬人化の 冒険で 今 いる 場所(2026-11-30 企画者「街・アジト・装備屋」)。from = どこから 来たか(出て きた 建物の 前に 立つ) */
/** 遊べる いちばん 上の ステージ(2026-12-02 ワールド2 まで) */
/** 2026-12-17 エンディングが 出る ステージ(魔王) */
const ENDING_STAGE = 50;
const OPEN_TOP = 50; // 2026-12-04 企画者「ステージ21 開けて」→ 2026-12-18 企画者「公開して」でワールド4・5(ステージ50まで)
const advPlace: { kind: 'town' | 'hideout' | 'shop' | 'dungeon'; from: string; openMap?: boolean } = { kind: 'town', from: '' };
if (import.meta.env.DEV) (window as unknown as { __adv: unknown }).__adv = { advRun, advPlace }; // 動きの 確認用(開発中だけ)
/** 建物の 前の ボタンの 文字 */
const SPOT_LABEL: Record<string, string> = { farmer: '話す', shop: '装備屋に 入る', hideout: 'アジトに 入る', gachaW: '武器ガチャ', gachaG: '装備ガチャ', npc: '話す', clerk: '話す', rumor: '話す', out: '外へ 出る', box: '倉庫を 開く' };
/** 回復の 物の しるし・色(ポーション・救急箱の 絵は まだ)【仮】 */
const DEV_TYPES = ['power', 'tough', 'speed', 'tech'];

const START_PROFICIENCY: Proficiency = { attack: 2, defense: 2, evasion: 2, counter: 2, spacing: 2 };

/** 仲間の 技の 見た目(0.1秒 ごと): 場 [id,x,z,r,属性,色,形]・弾 [id,x,z,vx,vz,属性,絵,r]・わたげ [id,x,z,大] */
type NetVis = { f: [number, number, number, number, string, number, string][]; s: [number, number, number, number, number, string, string, number][]; o: [number, number, number, number][] };

export class AdventureScene extends Phaser.Scene {
  private root?: HTMLDivElement;
  private view?: DungeonView;
  private state!: AdvState;
  private stick = { x: 0, y: 0 };
  private attack = false;
  /** 押した(短く 押しても 1回は 出す) */
  private press = false;
  /** 当てた 瞬間の 止まる 時間(秒) */
  private hitStop = 0;
  /** 技ボタンを 押して いた 秒(ためる 技) */
  private techHold = 0;
  private holdStart = 0;
  /** 押した 技(0〜3) */
  private techPress: number | null = null;
  private bagOpen = false;
  /** 持ち物を とじる・描きなおす(開いて いる 時だけ) */
  private bagClose: (() => void) | null = null;
  /** はじめての キャラ: ロール(職業)を えらぶ まで 保存 しない(2026-12-05) */
  private rolePending = false;
  private bagRedraw: (() => void) | null = null;
  /** 長押しで ねらっている 技と 向き */
  private aim: { slot: number; dir: number | null } | null = null;
  private techDir: number | null = null;
  /** リンクベリーを ねらって いる(向き null = 近くの 敵へ・遠さ) */
  private linkAim: { dir: number | null; dist: number } | null = null;
  private done = false;
  /** この 階の ごほうびを もう 受け取ったか */
  private granted = false;
  private level = 1;
  /** 自分の 名前(仲間の 画面の 体力ゲージに 出す) */
  private myName = '';
  private techNames: string[] = [];
  /** 覚えている 技・使える 枠の 数・確認用の 仮の 技か(仮の ときは 保存しない) */
  private learned: string[] = [];
  /** 擬人化: セットした 技の 名前(お守りの スキルは 外して いる 間 使えない が、ここには 残す) */
  private techSet: string[] = ['', '', '', ''];
  private charmSeen: string | null = null;
  private slotCount = 4;
  private devTechs = false;
  private onResize = () => this.resize();

  constructor() {
    super('Adventure');
  }

  create(): void {
    this.adPause = false;
    this.done = false;
    this.granted = false;
    this.stallItems = null;
    this.linkAim = null;
    this.runKey = `${Date.now()}`;
    this.rewardN = 0;
    this.stick = { x: 0, y: 0 };
    this.attack = false;
    const partner = partnerEntrant();
    this.level = partner.level;
    let me: AnimeEntrant = { ...partner.entrant, proficiency: { ...START_PROFICIENCY }, form: formAt(partner.level) };
    // オンラインで みんなと 行く 時は ホストが 決めた 種(みんな 同じ ダンジョン)
    if (advPlace.kind !== 'dungeon' || !curRoom()) advRun.net = undefined;
    const seed = advRun.net?.seed ?? (Date.now() ^ (Math.random() * 1e9)) >>> 0;
    // 技: お世話の ステータス(わざ)で セットした 4つ(名前は MONZ RUMBLE の まま。2026-11-07 企画者)
    const life = loadLife();
    const mon = life.monz.find((m) => m.uid === life.activeMonz) ?? life.monz[0];
    let equipped = mon.techs?.equipped ?? [];
    let growType: string | null = mon.growType ?? null;
    // 確認用ページだけ: レベルと 型を えらんで ためす(自由ポイントを 全部 その型に・技は 新しい 順に 4つ)
    if (isPreview() && (advDev.level > 1 || advDev.species)) {
      // 確認用: 種族も えらべる(2026-11-07 企画者「技と 他の キャラを 試したい」)
      if (advDev.species) me = { ...me, species: advDev.species, name: advDev.species.toUpperCase() };
      const sp = me.species as SpeciesId;
      const L = advDev.level;
      const stats = addStats(addStats(speciesStats(sp).base, autoGrowthAt(sp, 'dev', L)), { hp: 0, power: 0, tough: 0, speed: 0, tech: 0, [advDev.type]: L - 1 } as StatBlock);
      me = { ...me, stats, form: formAt(L) };
      this.level = L;
      growType = advDev.type;
      equipped = learnAt(sp, L, stats, [], advDev.type as StatKey).slice(-slotsAt(L));
      this.learned = learnAt(sp, L, stats, [], advDev.type as StatKey);
      this.devTechs = true;
    } else {
      this.learned = mon.techs?.learned ?? [...equipped];
      this.devTechs = false;
    }
    this.slotCount = Math.min(4, slotsAt(this.level));
    // 擬人化RPG の 試作: ロールの 専用技 ＋ しぼった BUNK の 技(2026-11-27 企画者 OK)。保存は しない(お世話の 技は 変えない)
    if (rpgTest()) {
      this.learned = rpgLearned(roleSp(), this.level);
      // 2026-12-04 リンクベリーを 手に 入れた ことが あれば ソウルシード
      if (loadLife().adv?.soul) this.learned = [...this.learned, SOUL_SEED];
      // 2026-12-01 企画者「基本的に セッティング したら 勝手に 変更 しないで」→ 自分で セットした 技が あれば その まま(はじめて だけ 新しい 技を 入れる)
      const mine = loadLife().adv?.inv?.[rpgSp()]?.techs;
      // 2026-12-02 お守りの スキルも セットの まま 残す(つけて いない 間は 使えない)
      const names = new Map([...this.learned, ...Object.values(CHARM_SKILL)].map((id) => [getTech(id).name, id]));
      equipped = mine ? [0, 1, 2, 3].map((i) => (i < this.slotCount && mine[i] && names.has(mine[i]) ? names.get(mine[i])! : '')) : this.learned.slice(-this.slotCount);
      this.devTechs = true;
    }
    this.techSet = [0, 1, 2, 3].map((i) => equipped[i] ?? '');
    const techs: (AdvTech | null)[] = [0, 1, 2, 3].map((i) => advTech(equipped[i]));
    this.techNames = techs.map((t) => (t ? getTech(t.id).name : ''));
    // 2026-12-13 企画者「ワールド3 の ステージ1 の 次の 部屋に 亀。はじめて だけ 1回」(ひとりの 時。確認用は 毎回)
    const turtle = rpgTest() && advPlace.kind === 'dungeon' && advRun.floor === ALLEY_TOP * 2 + 1 && !advRun.net && (isPreview() || !loadLife().adv?.turtle);
    this.state = newAdventure(seed, me.stats, advRun.floor, techs, growType, me.species, advRun.net?.party ?? 1, { turtle });
    if (advRun.net && !curRoom()?.isHost) this.state.netGuest = true;
    // 確認用「ボスへ」: ボスの 部屋の 中、ボスから 少し はなれた 床から はじめる
    if (isPreview() && advDev.boss && advPlace.kind === 'dungeon') {
      advDev.boss = false;
      devToBoss(this.state);
    }
    if (isPreview() && advDev.w3 && advPlace.kind === 'dungeon') {
      this.state.devLink = true;
      if (!this.state.stall) placeStall(this.state);
    }
    // 手下に した 雑魚(2026-12-04 企画者「ずっと 残る」)
    const pet = loadLife().adv?.pet;
    if (pet && pet.kind in MOB_KINDS && !isBoss({ mobKind: pet.kind } as Actor)) {
      this.state.petKind = pet.kind as MobKind;
      this.state.petRare = !!pet.rare;
      this.state.petLv = pet.lv ?? 1;
      this.state.petExp = pet.exp ?? 0;
    }
    // 牧場の 手下(2026-12-04 企画者「3匹まで 牧場に あずけられる」)
    this.state.ranch = (loadLife().adv?.ranch ?? []).filter((r) => r.kind in MOB_KINDS).map((r) => ({ kind: r.kind as MobKind, ...(r.rare ? { rare: true } : {}), lv: r.lv ?? 1 }));
    this.baseMobs = this.state.mobs.length;
    // 持ち物の 枠(課金で 増やした ぶん。古い データは 20)
    this.state.bagMax = life.advBag;
    // 擬人化RPG の 試作: BUNK は 拳闘士。進化で 通常攻撃が 少し 長く なる(姿は 変わらない)
    // 擬人化は 武器で 打つ(MONZ の 電撃ダッシュ・ムチ などは 使わない)
    // 弓矢は 矢を 飛ばす(2026-11-28 SNEK)
    // 魔法使いは 魔法の 玉(2026-11-29 KLAK)
    if (rpgTest()) this.state.jab = ROLE_OF[roleSp()] === '弓矢' ? 'arrow' : ROLE_OF[roleSp()] === '魔法使い' ? 'magic' : ROLE_OF[roleSp()] === '僧侶' ? 'holy' : ROLE_OF[roleSp()] === 'ネクロマンサー' ? 'necro' : 'punch';
    if (rpgTest()) this.state.brawler = ROLE_OF[roleSp()] === '拳闘士' && !ANY_WEAPON.has(roleSp());
    // クラウニー: 全部の 武器を 持てる。持った 武器で 通常攻撃が 変わる(2026-11-30 企画者)
    // RIOT: HP 半分 以下で 怒り(攻撃 アップ)【案】
    if (rpgTest() && roleSp() === 'riot') this.state.rage = true;
    // SHELLZ: 魔法と 僧侶の ハーフ。通常攻撃は 魔法使いと 同じ(2026-11-30 企画者)
    if (rpgTest() && roleSp() === 'shellz') this.state.jab = 'magic';
    // GRIT: パンチ系の 技は 遅いけど 大きい 拳で 強い(2026-11-30 企画者)
    if (rpgTest() && roleSp() === 'grit') this.state.heavyFist = true;
    if (rpgTest() && ANY_WEAPON.has(roleSp())) {
      this.state.anyWeapon = true;
      this.state.jabForm = formAt(this.level);
    }
    if (rpgTest()) this.state.jabBase = this.state.jabReach = rpgJabReach(roleSp() === 'shellz' ? '魔法使い' : ROLE_OF[roleSp()] ?? '拳闘士', formAt(this.level));
    if (advRun.carry) {
      this.state.bag = advRun.carry.bag;
      this.state.gear = advRun.carry.gear;
      this.state.quick = advRun.carry.quick;
    }
    // 擬人化RPG: ロールの 初めの 武器
    if (rpgTest()) {
      // 擬人化の 冒険: 持ち物・装備は 保存(キャラごと)。街の 店や ガチャで 手に 入れた 物も
      const inv = loadLife().adv?.inv?.[rpgSp()];
      if (inv) {
        // 2026-12-01 消費アイテムは 10個まで 1枠 → 古い 持ち物を 重ねなおす
        this.state.bag = stackBag(inv.bag as AdvItem[], bagCap(this.state));
        this.state.gear = inv.gear as AdvState['gear'];
        this.state.quick = inv.quick as AdvState['quick'];
      }
    }
    // ロールを まだ えらんで いない キャラ(はじめての 冒険)。クラウニーは ゲームマスター の まま(2026-12-05 企画者)
    this.rolePending = rpgTest() && !ANY_WEAPON.has(rpgSp()) && !loadLife().adv?.inv?.[rpgSp()];
    if (rpgTest()) this.state.gachaOk = GACHA_WEAPONS[ROLE_OF[roleSp()] ?? '拳闘士'] ?? [];
    if (rpgTest()) equipStartWeapon(this.state, this.state.gear.weapon?.name ?? START_WEAPON[ROLE_OF[roleSp()] ?? '拳闘士'], ANY_WEAPON.has(roleSp()) ? ALL_WEAPONS : WEAPON_LIST[ROLE_OF[roleSp()] ?? '拳闘士']);
    // 街・アジト・装備屋(戦わない 場所)。出て きた 建物の 前に 立つ
    if (rpgTest() && advPlace.kind !== 'dungeon') {
      // 牧場は ワールド3 に 行って から(確認用: W3 ためし ON でも)
      toPlace(this.state, advPlace.kind, { ranch: this.ranchOn(), rumor: this.rumorOn() });
      const sp = this.state.spots?.find((x) => x.id === advPlace.from);
      if (sp) {
        this.state.player.x = sp.x;
        this.state.player.z = sp.z + 1.6;
        this.state.player.face = Math.PI / 2;
      }
    }
    this.buildDom(me);
    // 2026-12-02 企画者「クラウニー 使ってる 人に だけ ジェム 渡せる？ 1回 だけ」「ジェム 100,000」→ 自分の MONZ が CROWNIE なら 冒険に 入った 時に 1回 だけ
    {
      const rec = new LifeRecord(loadLife());
      if (me.species === 'crownie' && !rec.adv.crownGift) {
        rec.setAdv({ gems: (rec.adv.gems ?? 0) + CROWN_GIFT, crownGift: true });
        this.wallet();
        window.setTimeout(() => this.message(`ジェム ${CROWN_GIFT.toLocaleString()} プレゼント！`), 600);
      }
    }
    {
      const rec = new LifeRecord(loadLife());
      const got = rec.adv.gifts ?? [];
      const g = ALL_GIFTS.filter((x) => !got.includes(x.id) && (!x.to || x.to === friendData().id));
      const sum = g.reduce((a, x) => a + x.gems, 0);
      if (g.length) {
        rec.setAdv({ gems: (rec.adv.gems ?? 0) + sum, gifts: [...got, ...g.map((x) => x.id)] });
        this.wallet();
        window.setTimeout(() => this.message(`${g.every((x) => x.to) ? '' : 'みんなに '}プレゼント！ ジェム ${sum.toLocaleString()}`), 1400);
      }
    }
    // はじめての 冒険: 一枚絵 3枚(2026-11-30 企画者)
    if (rpgTest() && advPlace.kind === 'town' && !loadLife().adv?.intro) {
      showIntro(
        this.root!,
        // 確認用で 種族を かえた 時は その 種族の 名前
        rpgSp() !== me.species ? rpgSp().toUpperCase() : me.name,
        () => {
          new LifeRecord(loadLife()).setAdv({ intro: true });
          // 2026-12-05 企画者「3枚絵が おわった 後、暗い 画面で 職業を 選ぶ。その あと、街の 説明」
          if (this.rolePending) this.chooseRole();
          else this.townTour();
        },
        rpgSp(),
      );
    } else if (this.rolePending) this.chooseRole();
    else if (rpgTest() && advPlace.kind === 'town' && !loadLife().adv?.tour) this.townTour();
    // 倒れて ワールドに もどった(2026-12-01 企画者「60秒後に 自動的に ワールドに 戻す」)→ アジトで 地図を 開く
    if (rpgTest() && advPlace.kind === 'hideout' && advPlace.openMap) {
      advPlace.openMap = false;
      this.openHideout(true);
    }
    // フレンドの 招待で 来た(2026-12-05): アジトの 人の 画面で その 部屋に 入る
    const inv = advPlace.kind !== 'dungeon' ? takePendingJoin('adv') : null;
    if (inv) this.openHideout(false, inv);
    // 2026-12-04 企画者「冒険の BGM は これ。入った 時から ステージ 10 まで」(街・アジト・お店も)。ステージ 11〜 は 今までの 戦闘BGM【仮】
    // 2026-12-04 企画者: 街〜ステージ10 は adventure・11〜20 は adventure2・21〜30(ワールド3)は adventure3
    // 2026-12-16 企画者「ワールド4 BGM」→ 31〜40 は adventure4・「ワールド5 BGM」→ 41〜50 は adventure5
    audio.playBgm(advPlace.kind !== 'dungeon' || advRun.floor <= ALLEY_TOP ? 'adventure' : advRun.floor <= ALLEY_TOP * 2 ? 'adventure2' : advRun.floor <= ALLEY_TOP * 3 ? 'adventure3' : advRun.floor <= ALLEY_TOP * 4 ? 'adventure4' : 'adventure5');
    window.addEventListener('resize', this.onResize);
    this.bindKeys();
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.cleanup());
  }

  // 2026-12-05 企画者「パソコンでも キーボードで。技は UIJK・攻撃は M」(キーは 設定で 変えられる)
  // 技の キーは 押して いる 間 ねらう(移動キーの 向き。押して いなければ いちばん 近い 敵)・はなすと 出す
  private keys?: ReturnType<typeof listenKeys>;
  private keyStick = false;
  private keyTech: { slot: number; at: number } | null = null;
  private bindKeys(): void {
    const tech = (a: KeyAction) => (/^tech(\d)$/.exec(a) ? Number(a.slice(4)) - 1 : -1);
    this.keys = listenKeys(
      (a) => {
        if (!this.root || this.bagOpen) return;
        audio.unlock();
        if (a === 'attack') {
          this.attack = true;
          this.press = true;
        }
        const i = tech(a);
        if (i >= 0 && this.state.techs[i] && !this.aim) {
          this.keyTech = { slot: i, at: performance.now() };
          this.aim = { slot: i, dir: null };
          this.holdStart = this.keyTech.at;
        }
        if (a === 'item1' || a === 'item2') this.keyItem(a === 'item1' ? 0 : 1);
      },
      (a) => {
        if (a === 'attack') this.attack = false;
        const i = tech(a);
        if (i >= 0 && this.keyTech?.slot === i) {
          if (this.aim && !this.bagOpen) {
            this.techPress = i;
            this.techDir = this.aim.dir;
            this.techHold = (performance.now() - this.keyTech.at) / 1000;
          }
          this.aim = null;
          this.keyTech = null;
        }
      },
    );
  }
  /** 毎こま: 移動キー → スティック・技を ねらう 向き */
  private keyStep(): void {
    if (!this.keys) return;
    const v = this.bagOpen ? null : keyMove(this.keys.held);
    if (v) {
      this.stick = v;
      this.keyStick = true;
    } else if (this.keyStick) {
      this.stick = { x: 0, y: 0 };
      this.keyStick = false;
    }
    if (this.keyTech && this.aim) this.aim.dir = v ? Math.atan2(v.y, v.x) : null;
  }
  /** アイテムの キー(リンクベリーは いちばん 近い 敵へ 投げる) */
  private keyItem(k: number): void {
    if (quickOf(this.state)[k] === 'link') {
      const t = linkAimAt(this.state, null, TAME.far * 0.6);
      if (throwLink(this.state, t.dir, t.dist)) audio.se('whoosh');
      else audio.se('back');
      return;
    }
    if (useQuick(this.state, k)) audio.se('mcHeal');
    else audio.se('back');
  }

  private buildDom(me: AnimeEntrant): void {
    const root = document.createElement('div');
    root.className = 'adv';
    this.myName = me.name;
    this.matesKey = '';
    const style = document.createElement('style');
    style.textContent = CSS + TOWN_CSS;
    root.appendChild(style);
    const canvas = document.createElement('canvas');
    root.appendChild(canvas);
    root.insertAdjacentHTML(
      'beforeend',
      `<div class="mates"></div><div class="top"><button class="back">◀ もどる</button><div class="me"><div class="nm">${me.name}　Lv.${this.level}　<b style="color:#ffd23a">${this.state.place ? '' : `STAGE ${advRun.floor}`}</b></div><div class="bar"><i></i></div><div class="num"><span class="buffs" style="float:left;line-height:13px"></span><span class="hpn"></span></div></div><div class="goal"></div><button class="stampBtn">スタンプ</button><button class="bagBtn">持ち物&amp;技</button></div><div class="stampPal">${STAMPS.map((st, i) => (st.file ? `<button data-i="${i}" class="img"><img src="${assetUrl(st.file)}" alt="${st.text}"></button>` : `<button data-i="${i}" style="color:${st.color};text-shadow:0 0 2px #16101c,0 0 2px #16101c">${st.text}</button>`)).join('')}</div>
       <button class="back advSet" style="position:absolute;z-index:6;left:calc(env(safe-area-inset-left) + 12px);top:calc(env(safe-area-inset-top) + 68px);font-size:12px;padding:5px 9px;opacity:.85">⚙ 設定</button>
       ${this.dexOn() ? '<button class="back advDex" style="position:absolute;z-index:6;right:calc(env(safe-area-inset-right) + 12px);top:calc(env(safe-area-inset-top) + 96px);font-size:12px;padding:5px 9px;opacity:.85">📖 図鑑</button>' : ''}
       ${isPreview() ? `<div class="dev" style="position:absolute;z-index:5;left:calc(env(safe-area-inset-left) + 92px);top:calc(env(safe-area-inset-top) + 68px);right:calc(env(safe-area-inset-right) + 140px);display:flex;flex-wrap:wrap;gap:4px;align-items:flex-start"><button class="back devTog" style="font-size:12px;padding:5px 9px">確認 ${advDev.open ? '▲' : '▼'}</button><button class="back devLv">確認 Lv.${advDev.level}</button><button class="back devTy">型：${STAT_LABELS[advDev.type as StatKey]}</button><button class="back devFl">確認 ST${advRun.floor}</button><button class="back devW3">${advDev.w3 ? 'W3 ためし ON' : 'W3 ためし'}</button><button class="back devW4">${advDev.w4 ? 'W4 ためし ON' : 'W4 ためし'}</button><button class="back devW5">${advDev.w5 ? 'W5 ためし ON' : 'W5 ためし'}</button><button class="back devBoss">ボスへ（${[35, 40, 45, 50].find((n) => n > advRun.floor) ?? 35}）</button><button class="back devSp">${rpgTest() ? `${rpgSp().toUpperCase()}（${roleLabel(roleSp())}）` : (advDev.species ?? '自分').toUpperCase()}</button>${rpgTest() ? `<button class="back devPx">見た目：${rpgPixel.on ? 'ドット' : '3D'}</button><button class="back devEco">省エネ：${ecoMode.on ? 'ON' : 'OFF'}</button><button class="back devFps">30コマ：${fps30.on ? 'ON' : 'OFF'}</button><button class="back devPr">細かさ：${devPixel.r}</button><button class="back devWr">ブキ ${this.state.gear.weapon?.rank ?? '-'}</button><button class="back devWn">${this.state.gear.weapon?.name ?? '-'}</button><button class="back devHd">頭：${this.state.gear.head?.name ?? 'なし'}</button><button class="back devBd">体：${this.state.gear.armor?.name ?? 'なし'}</button>` : ''}</div>` : ''}
       <div class="stickZone"><div class="stickBase"><div class="stickKnob"></div></div></div>
       <div class="stickHint">ここを<br>さわって<br>うごかす</div>
       <button class="atk">こうげき</button>
       ${[0, 1, 2, 3].map((i) => `<button class="tb" data-i="${i}"><span class="cd"></span><span class="lb">${'ABCD'[i]}</span></button>`).join('')}
       <div class="cancel">キャンセル</div>
       <button class="ib" data-q="0"><span class="ic" style="position:absolute;left:6px;top:4px;width:34px;height:34px;display:block;pointer-events:none"></span><span class="lb" style="position:absolute;right:2px;bottom:0;text-shadow:0 0 3px #000,0 0 3px #000"><b>0</b></span></button>
       <button class="ib" data-q="1"><span class="ic" style="position:absolute;left:6px;top:4px;width:34px;height:34px;display:block;pointer-events:none"></span><span class="lb" style="position:absolute;right:2px;bottom:0;text-shadow:0 0 3px #000,0 0 3px #000"><b>0</b></span></button>
       <div class="bag"><div class="box"></div></div>
       <div class="msg"></div>
       <button class="act"></button>
       <button class="stallBtn">海底の商人</button>
       ${this.state.place ? `<div class="wallet"><span class="wc"></span><span class="wg"></span></div><button class="adGem" ${AD_OFF_ATTR} style="display:none;${AD_OFF_STYLE}">📺 +${AD_GEMS}${AD_READY ? '' : '<small style="font-size:9px"> 準備中</small>'}</button>${isPreview() ? '<div class="walletDev"><button class="devGem">+1000 ジェム</button><button class="devStory">はじめの話</button><button class="devEnd">エンディング</button></div>' : ''}` : ''}
       <div class="result"><h1></h1><div class="row"><button class="again">もう一度</button><button class="leave">もどる</button></div></div>
       <div class="rot"><button class="rback">◀ もどる</button><div>スマホを 横にしてね<small>冒険は 横画面で あそびます</small></div></div>`,
    );
    document.body.appendChild(root);
    this.root = root;
    const $ = (s: string) => root.querySelector(s) as HTMLElement;
    $('.stallBtn').addEventListener('click', () => this.openStall());
    if (this.state.place) {
      root.classList.add('inplace');
      $('.act').addEventListener('click', () => this.useSpot());
      root.querySelector('.devGem')?.addEventListener('click', () => {
        const rec = new LifeRecord(loadLife());
        rec.setAdv({ gems: (rec.adv.gems ?? 0) + 1000 });
        this.wallet();
      });
      // 2026-12-07 企画者「広告を 見て ジェム」(ジェムの 数の よこ)
      root.querySelector('.adGem')?.addEventListener('click', () => void this.watchAdGems());
      root.querySelector('.devEnd')?.addEventListener('click', () => this.playEnding());
      root.querySelector('.devStory')?.addEventListener('click', () => showIntro(root, rpgSp() !== me.species ? rpgSp().toUpperCase() : me.name, () => this.townTour(true), rpgSp()));
      this.wallet();
    }
    $('.back').addEventListener('click', () => this.leave());
    // 2026-12-03 企画者「冒険モード だけ。左上の 戻るの 下に じゃまに ならない ように 設定。そこから 省エネと 音を 変えられる ように」
    $('.advSet').addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      audio.se('tap');
      this.openSettings();
    });
    root.querySelector('.advDex')?.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      audio.se('tap');
      this.openDex();
    });
    // 2026-11-09 企画者「横から 縦に すると 戻る 押せない」→「横にしてね」の 上にも もどる
    $('.rback').addEventListener('click', () => this.leave());
    $('.leave').addEventListener('click', () => this.leave());
    $('.again').addEventListener('click', () => {
      audio.se('tap');
      // クリア → 次の 階へ(持ち物と 装備を 持ちこす)。負け → 同じ 階を もう一度
      // ワールドの さいご(ステージ 10・20)の あとは その ワールドの はじめから
      // 2026-12-02 ワールド2 を 開けた: ステージ 10 の あとは ステージ 11 へ(つぎの ワールドが ある 時)
      if (this.state.result === 'clear' && (advRun.floor % ALLEY_TOP !== 0 || advRun.floor < OPEN_TOP)) {
        advRun.floor++;
        advRun.carry = { bag: this.state.bag, gear: this.state.gear, quick: this.state.quick };
      } else if (this.state.result === 'clear') {
        advRun.floor = advRun.floor - ALLEY_TOP + 1;
        advRun.carry = null;
      }
      this.scene.restart();
    });
    const atk = $('.atk');
    atk.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      audio.unlock();
      this.attack = true;
      this.press = true;
    });
    const off = () => (this.attack = false);
    atk.addEventListener('pointerup', off);
    atk.addEventListener('pointercancel', off);
    atk.addEventListener('pointerleave', off);
    this.bindStick($('.stickZone'), $('.stickBase'), $('.stickKnob'), $('.stickHint'));
    // 技 A〜D: こうげきの まわりに 丸く ならべる(左・左上・上 へ)
    const tbs = [...root.querySelectorAll('.tb')] as HTMLButtonElement[];
    tbs.forEach((b, i) => {
      const a = Math.PI * (1 - i / 3) * 0.5 + Math.PI / 2; // 180° → 90°
      // 2026-11-07 企画者「技ボタン 重ねないで」→ こうげきから はなし、ボタンどうしも すき間を あける
      const R = 108;
      b.style.right = `calc(env(safe-area-inset-right) + ${26 + 46 - 23 + Math.round(-Math.cos(a) * R)}px)`;
      b.style.bottom = `calc(env(safe-area-inset-bottom) + ${26 + 46 - 23 + Math.round(Math.sin(a) * R)}px)`;
      const t = this.state.techs[i];
      b.disabled = !t;
      if (t && SELF_KINDS.has(t.kind)) b.classList.add('sup');
      // 2026-11-30 企画者「手下を 出す 技の ボタンは 緑 じゃなくて 紫」
      if (t && RPG_SPECIAL[getTech(t.id).name]?.minion) b.classList.add('summon');
      b.title = advTechName(this.techNames[i]);
      // 2026-11-07 企画者「技は 長押し しながら 打つ 方向 決めたい。離すと 発動」:
      // ボタンを おさえて 指を ずらすと その向きを ねらう(床に 矢印)。はなすと 発動。ずらさずに はなすと いちばん 近い 敵へ
      let pid: number | null = null;
      let holdT = 0;
      let ox = 0;
      let oy = 0;
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        audio.unlock();
        if (!t) return;
        pid = e.pointerId;
        b.setPointerCapture(e.pointerId);
        ox = e.clientX;
        oy = e.clientY;
        this.aim = { slot: i, dir: null };
        holdT = performance.now();
        this.holdStart = holdT;
      });
      // ドラッグ 中だけ こうげきの 上に キャンセル(そこで はなすと うたない。2026-11-07 企画者)
      const cancel = $('.cancel');
      const bagBtn = $('.bagBtn');
      const overCancel = (e: PointerEvent) => {
        const r = cancel.getBoundingClientRect();
        return cancel.style.display === 'flex' && Math.hypot(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2)) < r.width * 0.7;
      };
      b.addEventListener('pointermove', (e) => {
        if (e.pointerId !== pid || !this.aim) return;
        const dx = e.clientX - ox;
        const dy = e.clientY - oy;
        this.aim.dir = Math.hypot(dx, dy) > 14 ? Math.atan2(dy, dx) : null;
        cancel.style.display = this.aim.dir !== null ? 'flex' : 'none';
        // キャンセルが 出て いる 間は 持ち物&技の ボタンを かくす(同じ 場所)
        bagBtn.style.visibility = this.aim.dir !== null ? 'hidden' : '';
        cancel.classList.toggle('over', overCancel(e));
      });
      const up = (e: PointerEvent, fire: boolean) => {
        if (e.pointerId !== pid) return;
        pid = null;
        const canceled = overCancel(e);
        cancel.style.display = 'none';
        bagBtn.style.visibility = '';
        cancel.classList.remove('over');
        if (canceled) audio.se('back');
        if (fire && this.aim && !canceled) {
          this.techPress = i;
          this.techDir = this.aim.dir;
          this.techHold = (performance.now() - holdT) / 1000;
        }
        this.aim = null;
      };
      b.addEventListener('pointerup', (e) => up(e, true));
      b.addEventListener('pointercancel', (e) => up(e, false));
    });
    // すぐ 使う 枠 2つ(2026-11-28 企画者「消費アイテムは 2つ 使える ように」)
    this.root!.querySelectorAll('.ib').forEach((el) => {
      const ib = el as HTMLElement;
      const k = Number(ib.dataset.q);
      ib.style.right = `calc(env(safe-area-inset-right) + ${222 + (1 - k) * 58}px)`;
      ib.style.bottom = 'calc(env(safe-area-inset-bottom) + 12px)';
      // 2026-12-04 企画者「リンクベリーは アイテムで セットすると ドラッグして 投げる」→ 押して ずらすと ねらう(床に 丸)・はなすと 投げる。ずらさずに はなすと 近くの 敵へ
      let lp: number | null = null;
      let lx = 0;
      let ly = 0;
      // 2026-12-04 企画者「リンクベリーも ドラッグ してる 時 技と 同じ とこに キャンセル」
      const cancel = $('.cancel');
      const bagBtn = $('.bagBtn');
      const overCancel = (e: PointerEvent) => {
        const r = cancel.getBoundingClientRect();
        return cancel.style.display === 'flex' && Math.hypot(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2)) < r.width * 0.7;
      };
      const showCancel = (on: boolean) => {
        cancel.style.display = on ? 'flex' : 'none';
        bagBtn.style.visibility = on ? 'hidden' : '';
        if (!on) cancel.classList.remove('over');
      };
      ib.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        audio.unlock();
        if (quickOf(this.state)[k] === 'link') {
          lp = e.pointerId;
          ib.setPointerCapture(e.pointerId);
          lx = e.clientX;
          ly = e.clientY;
          this.linkAim = { dir: null, dist: TAME.far * 0.6 };
          return;
        }
        if (useQuick(this.state, k)) audio.se('mcHeal');
        else audio.se('back');
      });
      ib.addEventListener('pointermove', (e) => {
        if (e.pointerId !== lp || !this.linkAim) return;
        const dx = e.clientX - lx;
        const dy = e.clientY - ly;
        const far = Math.hypot(dx, dy);
        this.linkAim = far > 14 ? { dir: Math.atan2(dy, dx), dist: Math.min(TAME.far, 1 + far / 22) } : { dir: null, dist: TAME.far * 0.6 };
        showCancel(far > 14);
        cancel.classList.toggle('over', overCancel(e));
      });
      const lup = (e: PointerEvent, go: boolean) => {
        if (e.pointerId !== lp) return;
        lp = null;
        const a = this.linkAim;
        this.linkAim = null;
        const canceled = overCancel(e);
        showCancel(false);
        if (canceled) audio.se('back');
        if (!go || !a || canceled) return;
        const t = linkAimAt(this.state, a.dir, a.dist);
        if (throwLink(this.state, t.dir, t.dist)) audio.se('whoosh');
        else audio.se('back');
      };
      ib.addEventListener('pointerup', (e) => lup(e, true));
      ib.addEventListener('pointercancel', (e) => lup(e, false));
    });
    $('.bagBtn').addEventListener('click', () => this.openBag());
    // 2026-12-05 企画者「冒険中の スタンプ」: 押すと えらぶ → 自分の 頭の 上 と 仲間の 画面に
    const pal = $('.stampPal');
    $('.stampBtn').addEventListener('click', () => {
      audio.se('tap');
      pal.style.display = pal.style.display === 'grid' ? 'none' : 'grid';
    });
    pal.querySelectorAll<HTMLButtonElement>('button').forEach((b) =>
      b.addEventListener('click', () => {
        pal.style.display = 'none';
        const now = performance.now() / 1000;
        const room = curRoom();
        if (!room || now < this.stampAt) return audio.se('beep');
        this.stampAt = now + STAMP_COOL;
        const i = Number(b.dataset.i);
        audio.se('select');
        this.view?.showStamp(0, i);
        room.send({ t: 'stamp', i });
      }),
    );
    if (isPreview()) {
      $('.devLv').addEventListener('click', () => {
        advDev.level = DEV_LEVELS[(DEV_LEVELS.indexOf(advDev.level) + 1) % DEV_LEVELS.length];
        this.scene.restart();
      });
      if (advDev.open) $('.dev').classList.add('open');
      $('.devTog').addEventListener('click', () => {
        advDev.open = !advDev.open;
        $('.dev').classList.toggle('open', advDev.open);
        $('.devTog').textContent = `確認 ${advDev.open ? '▲' : '▼'}`;
      });
      // 2026-12-04 確認用: ワールド3 の しくみ(リンクベリーが 落ちる・露店・リンクベリー 5こ)を 今の ステージで ためす
      root.querySelector('.devW3')?.addEventListener('click', () => {
        advDev.w3 = !advDev.w3;
        if (advDev.w3) {
          addToBag(this.state.bag, { kind: 'herb', use: 'link', n: 5 }, bagCap(this.state));
          this.learnSoul();
          this.saveInv();
          // 2026-12-04 ワールド3 の 敵の 絵が 来た → ステージ21 へ(床・壁は 絵が 来るまで 路地裏の まま)
          if (advRun.floor <= ALLEY_TOP * 2) (advRun.floor = ALLEY_TOP * 2 + 1), (advRun.carry = null);
        }
        this.scene.restart();
      });
      // 2026-12-07 確認用: ワールド4(天空の城・ステージ 31〜40)へ
      root.querySelector('.devW4')?.addEventListener('click', () => {
        advDev.w4 = !advDev.w4;
        if (advDev.w4) {
          advRun.floor = ALLEY_TOP * 3 + 1;
          advRun.carry = null;
          advPlace.kind = 'dungeon';
          advPlace.from = '';
        }
        this.scene.restart();
      });
      // 2026-12-15 確認用: ワールド5(闇の 魔王の城・ステージ 41〜50)へ
      root.querySelector('.devW5')?.addEventListener('click', () => {
        advDev.w5 = !advDev.w5;
        if (advDev.w5) {
          advDev.w4 = false;
          advRun.floor = ALLEY_TOP * 4 + 1;
          advRun.carry = null;
          advPlace.kind = 'dungeon';
          advPlace.from = '';
        }
        this.scene.restart();
      });
      // 2026-12-15 企画者「確認用で すぐ ワールド4 と 5 の ボスと 戦える ように」→ 押す たびに 35・40・45・50 の ボスの 部屋へ
      root.querySelector('.devBoss')?.addEventListener('click', () => {
        const next = [35, 40, 45, 50].find((n) => n > advRun.floor) ?? 35;
        advDev.w4 = next <= ALLEY_TOP * 4;
        advDev.w5 = !advDev.w4;
        advDev.boss = true;
        advRun.floor = next;
        advRun.carry = null;
        advPlace.kind = 'dungeon';
        advPlace.from = '';
        this.scene.restart();
      });
      $('.devFl').addEventListener('click', () => {
        // 2026-12-02 確認用: ワールド2(ステージ 11〜20)も
        // 街に いる 時は 1つめを 押すと その ステージへ(街の 外へ)
        if (advPlace.kind === 'dungeon') advRun.floor = (advRun.floor % (advDev.w5 ? ALLEY_TOP * 5 : advDev.w4 ? ALLEY_TOP * 4 : advDev.w3 ? ALLEY_TOP * 3 : OPEN_TOP)) + 1; // W3 ためし の 時は 30 まで・W4 ためし の 時は 40 まで
        advRun.carry = null;
        advPlace.kind = 'dungeon';
        advPlace.from = '';
        this.scene.restart();
      });
      $('.devSp').addEventListener('click', () => {
        if (rpgTest()) {
          // 擬人化RPG の 試作: 擬人化の モデルが ある 種族だけ
          rpgPick.i = (rpgPick.i + 1) % RPG_SPECIES.length;
          this.scene.restart();
          return;
        }
        const i = advDev.species ? DEV_SPECIES.indexOf(advDev.species) : -1;
        advDev.species = i + 1 < DEV_SPECIES.length ? DEV_SPECIES[i + 1] : null;
        this.scene.restart();
      });
      if (rpgTest())
        // 確認用: 武器の ランクを D→C→B→A→S と 切りかえ(範囲の ちがいを ためす)
        $('.devWr').addEventListener('click', () => {
          const w = this.state.gear.weapon;
          if (!w) return;
          w.rank = RANKS[(RANKS.indexOf(w.rank) + 1) % RANKS.length];
          equipStartWeapon(this.state, w.name ?? '');
          $('.devWr').textContent = `ブキ ${w.rank}`;
        });
      if (rpgTest())
        // 確認用: 武器の 種類を ロールの 中で 切りかえ(打ち方の ちがいを ためす)
        $('.devWn').addEventListener('click', () => {
          const w = this.state.gear.weapon;
          // ガチャの 武器も ためせる(確認用だけ。落ちは しない)
          const list = [...(this.state.weapons ?? []), ...(ANY_WEAPON.has(roleSp()) ? ALL_GACHA : GACHA_WEAPONS[ROLE_OF[roleSp()] ?? '拳闘士'])];
          if (!w || !list.length) return;
          w.name = list[(list.indexOf(w.name ?? '') + 1) % list.length];
          equipStartWeapon(this.state, w.name);
          $('.devWn').textContent = w.name;
        });
      // 確認用: 3D の ある 頭・体を じゅんに 着る(2026-12-01 装備の 3D を ためす)
      if (rpgTest())
        for (const [cls, slot, models, label] of [['.devHd', 'head', HEAD_MODEL, '頭'], ['.devBd', 'armor', BODY_MODEL, '体']] as const)
          $(cls).addEventListener('click', () => {
            const names = ['', ...Object.keys(models)];
            const cur = this.state.gear[slot]?.name ?? '';
            const next = names[(names.indexOf(cur) + 1) % names.length];
            if (next) this.state.gear[slot] = { kind: 'gear', slot, rank: this.state.gear[slot]?.rank ?? 'D', name: next };
            else delete this.state.gear[slot];
            $(cls).textContent = `${label}：${next || 'なし'}`;
          });
      // 2026-12-05 企画者「画質は 変わらず 30コマ だけ 見たい」→ 確認用: 30コマ だけ ON/OFF(今の コマ数も 出す)
      $('.devPr')?.addEventListener('click', () => {
        devPixel.r = devPixel.r === 1.5 ? 1.25 : devPixel.r === 1.25 ? 1 : 1.5;
        this.view?.setPixel(devPixel.r);
        $('.devPr').textContent = `細かさ：${devPixel.r}`;
      });
      $('.devFps')?.addEventListener('click', () => {
        fps30.on = !fps30.on;
        this.fpsN = 0;
      });
      if (rpgTest())
        $('.devEco').addEventListener('click', () => {
          this.view?.setEco(!ecoMode.on);
        this.pxNow = 0;
          $('.devEco').textContent = `省エネ：${ecoMode.on ? 'ON' : 'OFF'}`;
        });
      if (rpgTest())
        $('.devPx').addEventListener('click', () => {
          rpgPixel.on = !rpgPixel.on;
          $('.devPx').textContent = `見た目：${rpgPixel.on ? 'ドット' : '3D'}`;
        });
      $('.devTy').addEventListener('click', () => {
        advDev.type = DEV_TYPES[(DEV_TYPES.indexOf(advDev.type) + 1) % DEV_TYPES.length];
        if (advDev.level === 1) advDev.level = 25;
        this.scene.restart();
      });
    }
    // 擬人化RPG の 試作(2026-11-26。確認用ページ --rpg だけ): 企画者の BUNK 擬人化 モデルで 路地裏を 動く
    const pick = rpgTest() ? { file: RPG_MODEL[rpgSp()], form: 1, height: 1.75, bones: true, amp: 1, rig: 'auto' as const } : modelFor(me.species, this.level);
    this.view = new DungeonView(canvas, this.state, me, pick, rpgTest() ? { ...rpgPixel, get on() { return rpgPixel.on; }, role: ROLE_OF[roleSp()] } : null);
    {
      const a = loadLife().adv;
      this.view.setRumorHelp(dexCaught(a?.dex, a?.pet, a?.ranch).size > 0);
    }
    this.pxNow = 0;
    this.resize();
  }

  private bindStick(zone: HTMLElement, base: HTMLElement, knob: HTMLElement, hint: HTMLElement): void {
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
      this.stick = d > 4 ? { x: dx / R, y: dy / R } : { x: 0, y: 0 };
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

  private resize(): void {
    if (!this.root || !this.view) return;
    this.sized = `${this.root.clientWidth}x${this.root.clientHeight}`;
    this.view.resize(this.root.clientWidth, this.root.clientHeight);
  }
  /** さいごに カメラを 合わせた 画面の 大きさ。2026-12-02 企画者「お世話画面から 冒険 2回目 入った 時 カメラが アップ」→ 大きさが 変わったら 毎回 合わせ直す */
  private sized = '';

  /** 30コマ に する 時の たまった 時間(ms) */
  private frameAcc = 0;
  private fpsN = 0;
  /** 今の 画面の 細かさ */
  private pxNow = 0;
  private fpsAt = 0;
  update(_time: number, delta: number): void {
    if (!this.root || !this.view) return;
    // 広告を 見て いる 間は 止める(ひとりの 時の 広告で 復活)
    if (this.adPause) return;
    // 2026-12-05 企画者「オンライン 携帯 熱く なる」→ オンライン中・省エネは 1秒 30コマ に した が「カクカク。嫌だな」→ やめた。確認用の ボタンだけ 残す
    // 2026-12-05 企画者「オンラインの 時だけ 細かさ 1 に して」「スマホだけね」(携帯が 熱く なる ため。影・動きは そのまま。パソコン・タブレットは そのまま)
    const pxWant = curRoom() && IS_PHONE ? 1 : isPreview() ? devPixel.r : ecoMode.on ? ECO_PIXEL : 1.5;
    if (pxWant !== this.pxNow) {
      this.pxNow = pxWant;
      this.view.setPixel(pxWant);
    }
    if (fps30.on) {
      this.frameAcc += delta;
      if (this.frameAcc < 1000 / 30 - 6) return;
      delta = this.frameAcc;
      this.frameAcc = 0;
    } else this.frameAcc = 0;
    // 確認用: 1秒に 何コマ 動いたか(30コマの ボタンに 出す)
    if (isPreview()) {
      this.fpsN++;
      const now = performance.now();
      if (now - this.fpsAt >= 1000) {
        const b = this.root.querySelector('.devFps');
        if (b) b.textContent = `30コマ：${fps30.on ? 'ON' : 'OFF'}（今 ${Math.round((this.fpsN * 1000) / (now - this.fpsAt))}）`;
        this.fpsN = 0;
        this.fpsAt = now;
      }
    }
    if (this.sized !== `${this.root.clientWidth}x${this.root.clientHeight}`) this.resize();
    if (this.root.clientWidth < this.root.clientHeight) return;
    const dt = Math.min(0.05, delta / 1000);
    const s = this.state;
    if (rpgTest()) this.netStep(dt);
    // カメラは 真上 より 少し 手前から 見ているので、スティックの 上 = 画面の 奥(-z)
    // 倒れて いる 間: 復活の メニュー(とじて 見て いられる・起きたら 消える)
    this.downUi();
    this.previewRect();
    if (this.bagOpen) {
      // 2026-12-01 企画者「持ち物&装備を 開いてる 時も ゲームは 進行」→ 止めない。動かす・攻撃は しない
      this.stick = { x: 0, y: 0 };
      this.attack = false;
      this.press = false;
      this.techPress = null;
      if (s.result !== 'play' || s.player.act === 'dead') this.bagClose?.();
    }
    // 当てた 瞬間 少しだけ 止める(重い 手ごたえ。2026-11-26 企画者「攻撃に もう少し 重厚感」)
    // 亀と 話して いる 間は 止める
    if (this.turtleOpen || this.talkOpen) {
      this.view.render(s, [], 0);
      return;
    }
    if (this.hitStop > 0) {
      this.hitStop -= dt;
      this.view.render(s, [], 0);
      return;
    }
    this.keyStep();
    stepAdventure(s, { mx: this.stick.x, mz: this.stick.y, attack: this.attack || this.press, tech: this.techPress, techDir: this.techDir, techHold: this.techHold }, dt);
    if (rpgTest()) this.netAfter(dt);
    // ホストから 届いた 見た目の できごと(ボスの 予告など)も 見せる
    if (this.netFx.length) s.events.push(...this.netFx.splice(0));
    // ためる 技を 押して いる 間: 体の まわりに 光が 集まる
    const holdSlot = this.aim?.slot;
    const ht = holdSlot != null && s.techs[holdSlot] && isChargeTech(getTech(s.techs[holdSlot]!.id).name) && (s.techCd[holdSlot] ?? 0) <= s.t ? Math.min(1, (performance.now() - this.holdStart) / 1200) : -1;
    this.view.setCharge(ht);
    if (s.events.some((e) => e.kind === 'attack' && e.id === 0)) this.press = false;
    if (s.player.act === 'tech' || this.techPress === null || (s.techCd[this.techPress] ?? 0) > s.t) {
      this.techPress = null;
      this.techDir = null;
    }
    const shape = this.aim ? aimPreview(s, this.aim.slot, this.aim.dir) : null;
    if (this.linkAim) {
      // リンクベリーの 落ちる 所
      const t = linkAimAt(s, this.linkAim.dir, this.linkAim.dist);
      this.view.setAim({ shape: 'circle', len: 0, w: 0, arc: 0, r: 0.8, cx: s.player.x + Math.cos(t.dir) * t.dist, cz: s.player.z + Math.sin(t.dir) * t.dist, self: false, dir: t.dir, auto: this.linkAim.dir === null });
    } else this.view.setAim(shape && this.aim ? { ...shape, dir: this.aim.dir ?? s.player.face, auto: this.aim.dir === null } : null);
    // 2026-12-03 企画者「敵に 攻撃 当たると カクカク 止まるの やめて」→ 当てた 時に 止めない(11-26 の 止める 手ごたえは やめ)
    if (this.bagOpen && s.events.some((e) => e.kind === 'pick')) this.bagRedraw?.();
    // 2026-12-02 企画者「敵を 倒して ゲット したら そのまま 入って ほしい」→ 倒した その場で 経験値と コインを 受け取る
    for (const e of s.events)
      if (e.kind === 'mobFx' && e.style === 'reward' && (e.r || e.arc)) new LifeRecord(loadLife()).grant({ runId: `adv:${this.runKey}:${++this.rewardN}`, source: 'adventure', coins: e.arc, exp: e.r });
    for (const e of s.events) {
      if (e.kind === 'attack' && e.id === 0) audio.se('swing');
      else if (e.kind === 'hit') audio.se(e.target === 0 ? 'punch' : 'b3dPunchHit', e.crit ? { pitch: 0.8 } : undefined);
      else if (e.kind === 'die') audio.se('burst');
      else if (e.kind === 'crate') audio.se(e.broken ? 'punchHeavy' : 'b3dPunchHit');
      // 2026-11-30 企画者「扉が 開く とか 嫌な 予感 とか 基本 日本語 いらない」→ 知らせは 短い 英語 だけ
      else if (e.kind === 'open') this.message('DOOR OPENED!');
      else if (e.kind === 'house') {
        // 'wait'(部屋に 入った だけ)は 知らせ なし
        if (e.state === 'locked') {
          audio.se('punchHeavy');
          this.message('MONSTER HOUSE!');
        } else if (e.state !== 'wait') {
          audio.se('cheer');
          this.message('DOOR OPENED!');
        }
      }
      else if (e.kind === 'door') {
        audio.se('cheer');
        this.message('DOOR OPENED!');
      } else if (e.kind === 'press') audio.se('select');
      else if (e.kind === 'key') {
        audio.se('select');
        this.message('GOT THE KEY!');
      }
      else if (e.kind === 'tech') {
        audio.se(e.fx === 'heal' || e.fx === 'barrier' || e.fx === 'buff' ? 'mcHeal' : e.fx === 'shot' ? 'whoosh' : 'punchHeavy');
      } else if (e.kind === 'pick') {
        audio.se('select');
        if (useKindOf(e.drop.item) === 'link') this.learnSoul();
      }
      // 2026-12-01 企画者「いやしの 綿毛の 回復 とった 時とか 回復っぽい 音」(技の 音と 重ならない ように・つづけて 鳴らしすぎない)
      else if (e.kind === 'heal' && e.amount > 0 && !s.events.some((x) => x.kind === 'tech') && performance.now() - this.healSeAt > 250) {
        this.healSeAt = performance.now();
        audio.se('mcHeal');
      }
      else if (e.kind === 'full') this.message('BAG FULL!');
      // 2026-12-04 リンクベリー・手下(企画者「雑魚キャラ名が 手下に なった！と 小さく 表示」)
      else if (e.kind === 'tame') {
        const nm = MOB_KINDS[e.mob]?.name ?? '';
        if (e.ok) {
          audio.se('cheer');
          const one = { kind: e.mob, ...(e.rare ? { rare: true } : {}) };
          // モンスター図鑑に 記録(2026-12-06)
          const dx = new LifeRecord(loadLife());
          if (!(dx.adv.dex ?? []).includes(e.mob)) dx.setAdv({ dex: [...(dx.adv.dex ?? []), e.mob] });
          if (e.ranch) {
            // すでに 手下が いる → 牧場へ
            this.smallMsg(`${nm} が 仲間に なった！ 牧場に 送ったよ`);
            const rec = new LifeRecord(loadLife());
            rec.setAdv({ ranch: [...(rec.adv.ranch ?? []), one].slice(0, RANCH_MAX) });
          } else {
            this.smallMsg(`${nm} が 手下に なった！`);
            new LifeRecord(loadLife()).setAdv({ pet: one });
          }
        } else {
          audio.se('back');
          this.smallMsg(`${nm} は 食べて 行って しまった…`);
        }
      } else if (e.kind === 'tameNo') this.smallMsg('みんなで 遊ぶ 時は 手下に できない');
      else if (e.kind === 'ranchFull') {
        audio.se('back');
        this.smallMsg('牧場が いっぱいで 捕まえられない（街の 農家で 逃がせる）');
      } else if (e.kind === 'petLv') {
        audio.se('select');
        this.smallMsg(`手下が Lv.${e.lv} に 上がった！`);
        this.savePet();
      }
      else if (e.kind === 'bossRage') {
        audio.se('back');
        this.smallMsg(`${MOB_KINDS[this.state.mobs.find((m) => m.id === e.id)?.mobKind ?? 'ryuo'].name} が 怒った！ 攻撃が 速く 強く なった`);
      } else if (e.kind === 'maouTalk') this.maouTalkOpen(e.id);
      else if (e.kind === 'turtle') {
        if (e.what === 'talk') this.turtleTalk();
        else if (e.what === 'saved') {
          audio.se('cheer');
          this.smallMsg(`亀を 送り届けた！ コイン +${TURTLE.coins.toLocaleString()}`);
        } else {
          audio.se('back');
          this.smallMsg('亀が やられて しまった…');
        }
      } else if (e.kind === 'petDown') {
        audio.se('back');
        this.smallMsg('手下が 倒れた… 次の ステージまで 出せない');
      } else if (e.kind === 'soul') {
        if (e.fx === 'none') this.smallMsg('手下が いない（リンクベリーを 食べさせよう）');
        // 2026-12-06 企画者「〇〇は 休んで いる だけで いい」
        else if (e.fx === 'down') this.smallMsg(`${MOB_KINDS[this.state.petKind ?? 'slime']?.name ?? '手下'} は 休んで いる`);
        else audio.se(e.fx === 'out' ? 'select' : 'tap');
      }
      else if (e.kind === 'chest') {
        audio.se('cheer');
        this.message('TREASURE!');
      }
      // 2026-12-07 天空の城
      else if (e.kind === 'fall') audio.se('whoosh');
      else if (e.kind === 'crumb' && e.st === 'drop') audio.se('crack');
      else if (e.kind === 'shortcut') {
        audio.se('select');
        this.smallMsg('近道の 扉が 開いた！');
      } else if (e.kind === 'rockHit') audio.se('slam');
      // 2026-12-18 ワールド5 の 罠・鉄格子
      else if (e.kind === 'trap') audio.se(e.style === 'blade' ? 'mcSlash' : e.style === 'spike' ? 'sting' : 'slam');
      else if (e.kind === 'cage' && e.st === 'down') audio.se('slam');
      else if (e.kind === 'gate') {
        audio.se('select');
        this.smallMsg('鉄格子が 開いた！');
      }
    }
    // お守りを 付けかえた: スキルを 使える／使えない に
    if (rpgTest() && (s.gear.charm?.name ?? '') !== this.charmSeen) {
      this.charmSeen = s.gear.charm?.name ?? '';
      // 2026-12-03 企画者「お守りの スキル 外しても セット できる スキルに 残ってるの やめて」→ 外したら 枠からも はずす(保存も)
      const ok = this.charmSkill();
      const left = this.techSet.map((n) => (n && isCharmSkill(n) && n !== ok ? '' : n));
      if (left.some((n, i) => n !== this.techSet[i])) this.setTechs(left);
      else this.applyTechs(this.techSet);
    }
    this.renderNet(s, dt);
    this.hud();
    if (s.result !== 'play' && !this.done) this.finish();
    // 海底の 商人の 露店の 近く
    const sb = this.root.querySelector('.stallBtn') as HTMLElement;
    const showSb = nearStall(s) && !this.root.querySelector('.ov');
    if ((sb.style.display === 'block') !== showSb) sb.style.display = showSb ? 'block' : 'none';
    // 街: 近くの 建物・人・ガチャの ボタン
    if (s.place) {
      const sp = nearSpot(s);
      const b = this.root.querySelector('.act') as HTMLElement;
      b.style.display = sp && !this.root.querySelector('.ov,.story,.gpo') ? 'block' : 'none';
      if (sp) b.textContent = SPOT_LABEL[sp.id];
    }
  }

  /** 財布(コイン・ジェム) */
  private wallet(): void {
    const life = loadLife();
    const w = this.root?.querySelector('.wallet');
    if (!w) return;
    (w.querySelector('.wc') as HTMLElement).textContent = `コイン ${life.coins}`;
    (w.querySelector('.wg') as HTMLElement).textContent = `💎 ${life.adv?.gems ?? 0}`;
    const ad = this.root?.querySelector('.adGem') as HTMLElement | null;
    if (ad) ad.style.display = new LifeRecord(life).adLeft() > 0 ? '' : 'none';
  }

  /** 広告を 見て いる 間は 止める(ひとりの 時の 広告で 復活) */
  private adPause = false;
  /** 広告を 見て ジェム(1日 1回)。もらえたら true */
  private adBusy = false;
  private async watchAdGems(): Promise<boolean> {
    if (!this.root || this.adBusy || new LifeRecord(loadLife()).adLeft() <= 0) return false;
    this.adBusy = true;
    audio.se('tap');
    const ok = await showRewardedAd(this.root);
    this.adBusy = false;
    const got = ok && new LifeRecord(loadLife()).claimAdGems();
    if (got) audio.se('cheer');
    this.wallet();
    return got;
  }

  /** 持ち物・装備を 保存(擬人化の 冒険・キャラごと) */
  /** 手下の レベル・経験値を 保存(同じ 手下の 時だけ) */
  private savePet(): void {
    const s = this.state;
    if (!s?.petKind) return;
    const rec = new LifeRecord(loadLife());
    const pt = rec.adv.pet;
    if (!pt || pt.kind !== s.petKind || (s.petLv ?? 1) < (pt.lv ?? 1)) return;
    rec.setAdv({ pet: { ...pt, lv: s.petLv ?? 1, exp: s.petExp ?? 0 } });
  }
  /** はじめての ロール えらび(とじられない)。えらんだら 保存して 入り なおす(→ 街の 説明) */
  private chooseRole(): void {
    if (!this.root) return;
    showRoleSelect(this.root, (sp) => {
      const rec = new LifeRecord(loadLife());
      // 持ち物は そのまま。武器は えらんだ ロールの 初めの 武器に(入り なおした 時に つく)
      this.state.gear.weapon = undefined;
      rec.setAdv({ inv: { ...(rec.adv.inv ?? {}), [rpgSp()]: { role: sp, bag: this.state.bag, gear: this.state.gear as Record<string, unknown>, quick: this.state.quick ?? [] } } });
      this.rolePending = false;
      this.scene.restart();
    });
  }

  /**
   * 職業変更手形を 使う(2026-12-05 企画者「使用したら ロール 変更 可能。現在の ロールの 武器は 使えなく なり、新しい ロールの スキルを 使える」)。
   * えらんだ 時だけ 手形が へる(やめたら そのまま)。今の 武器は 持ち物へ・新しい ロールの 初めの 武器(D)を 装備・技は 新しい ロールの もの
   */
  private useJobTicket(): void {
    if (!this.root || !this.state) return;
    if (ANY_WEAPON.has(rpgSp())) {
      this.message('ゲームマスターは 職業を 変えられない');
      return;
    }
    // 冒険の 中では 使えない(街・アジト・お店で)
    if (!this.state.place) {
      this.message('街で 使ってね');
      return;
    }
    showRoleSelect(
      this.root,
      (sp) => {
        const s = this.state;
        const ti = s.bag.findIndex((b) => b.kind === 'herb' && b.use === 'job');
        if (ti < 0) return;
        const bag = s.bag.map((x) => ({ ...x }));
        takeFromBag(bag, ti, 1);
        const w = s.gear.weapon;
        if (w && addToBag(bag, w, bagCap(s)) === 0) {
          audio.se('back');
          this.message('持ち物が いっぱい。武器を しまう 場所を あけてね');
          return;
        }
        s.bag = bag;
        s.gear.weapon = undefined;
        const rec = new LifeRecord(loadLife());
        rec.setAdv({ inv: { ...(rec.adv.inv ?? {}), [rpgSp()]: { role: sp, bag: s.bag, gear: s.gear as Record<string, unknown>, quick: s.quick ?? [] } } });
        audio.se('select');
        this.scene.restart();
      },
      { cur: roleSp(), onCancel: () => undefined },
    );
  }

  private saveInv(): void {
    this.savePet();
    if (!rpgTest() || !this.state || this.rolePending) return;
    const rec = new LifeRecord(loadLife());
    const old = rec.adv.inv?.[rpgSp()];
    rec.setAdv({ inv: { ...(rec.adv.inv ?? {}), [rpgSp()]: { ...(old?.techs ? { techs: old.techs } : {}), ...(old?.role ? { role: old.role } : {}), bag: this.state.bag, gear: this.state.gear as Record<string, unknown>, quick: this.state.quick ?? [] } } });
  }

  /** 店・ガチャ・倉庫・露店で 使う 中身 */
  private townCtx(): TownCtx {
    return {
      level: this.level,
      opened: (loadLife().adv?.reach ?? 0) >= ALLEY_TOP,
      opened2: (loadLife().adv?.reach ?? 0) >= ALLEY_TOP * 2,
      opened3: (loadLife().adv?.reach ?? 0) >= ALLEY_TOP * 3,
      soul: !!loadLife().adv?.soul,
      weapons: this.state.weapons ?? [],
      special: ANY_WEAPON.has(roleSp()) ? ALL_GACHA : GACHA_WEAPONS[ROLE_OF[roleSp()] ?? '拳闘士'],
      coins: () => loadLife().coins,
      gems: () => loadLife().adv?.gems ?? 0,
      spendCoins: (n) => {
        const rec = new LifeRecord(loadLife());
        if (n < 0) return rec.add(-n), true;
        return rec.spend(n);
      },
      spendGems: (n) => {
        const rec = new LifeRecord(loadLife());
        if (n < 0) return rec.setAdv({ gems: (rec.adv.gems ?? 0) - n }), true;
        return rec.spendGems(n);
      },
      give: (it) => {
        // 入りきらない 時は 入れない(消費アイテムは 重なる)
        const test = this.state.bag.map((b) => ({ ...b }));
        if (addToBag(test, it, bagCap(this.state)) < itemCount(it)) return false;
        addToBag(this.state.bag, it, bagCap(this.state));
        this.saveInv();
        return true;
      },
      bag: () => this.state.bag,
      take: (i, n) => {
        const got = takeFromBag(this.state.bag, i, n);
        if (got) this.saveInv();
        return got;
      },
      bagCap: () => bagCap(this.state),
      box: () => (loadLife().adv?.box ?? []) as AdvItem[],
      boxCap: () => boxCap(loadLife().adv?.boxMax),
      setBox: (b) => new LifeRecord(loadLife()).setAdv({ box: b }),
      addBoxCap: () => {
        const rec = new LifeRecord(loadLife());
        rec.setAdv({ boxMax: nextBoxCap(rec.adv.boxMax ?? BOX_MAX) });
      },
      addBagCap: () => this.addBagCap(),
      saveBag: () => this.saveInv(),
      rng: mulberry32((Date.now() ^ (Math.random() * 1e9)) >>> 0),
      refresh: () => this.wallet(),
      adLeft: () => new LifeRecord(loadLife()).adLeft(),
      watchAd: () => this.watchAdGems(),
      adGachaLeft: () => new LifeRecord(loadLife()).adGachaLeft(),
      watchAdGacha: async () => {
        if (!this.root || new LifeRecord(loadLife()).adGachaLeft() <= 0) return false;
        const ok = await showRewardedAd(this.root, 'ガチャを 回す');
        return ok && new LifeRecord(loadLife()).useAdGacha();
      },
    };
  }

  /** 海底の 商人の 露店(2026-12-04)。品物は ステージごとに 1回 決める */
  private stallItems: (StallItem | null)[] | null = null;
  private openStall(): void {
    if (!this.root || this.root.querySelector('.ov')) return;
    audio.se('tap');
    this.stallItems ??= stallStock(mulberry32((Date.now() ^ (Math.random() * 1e9)) >>> 0), this.state.weapons ?? []);
    showStall(this.root, this.townCtx(), this.stallItems);
  }

  /** 街の ボタン(入る・話す・ガチャ) */
  private useSpot(): void {
    const sp = nearSpot(this.state);
    if (!sp || !this.root) return;
    audio.se('tap');
    const go = (kind: typeof advPlace.kind, from: string) => {
      this.saveInv();
      advPlace.kind = kind;
      advPlace.from = from;
      this.scene.restart();
    };
    const ctx = this.townCtx();
    if (sp.id === 'shop') go('shop', '');
    else if (sp.id === 'hideout') go('hideout', '');
    else if (sp.id === 'out') go('town', this.state.place === 'shop' ? 'shop' : 'hideout');
    else if (sp.id === 'gachaW' || sp.id === 'gachaG') showGacha(this.root, ctx, sp.id === 'gachaW' ? 'weapon' : 'gear', isPreview());
    else if (sp.id === 'clerk') showShop(this.root, ctx);
    else if (sp.id === 'box') showBox(this.root, ctx, isPreview());
    else if (sp.id === 'npc') this.openHideout(false);
    else if (sp.id === 'farmer') this.openRanch();
    else if (sp.id === 'rumor') this.openDefense();
  }

  /** うわさ好きの 女の人が いる(ワールド3 クリア＝ステージ 30 の ボスを 倒した・確認用は W3 ためし ON。2026-12-09 企画者) */
  private rumorOn(): boolean {
    return (loadLife().adv?.reach ?? 0) >= ALLEY_TOP * 3 || (isPreview() && !!advDev.w3);
  }
  /** MONZ DEFENSE(2026-12-09 企画者)。編成に 使えるのは 捕まえた ことの ある 種類(図鑑)【仮】 */
  private openDefense(): void {
    const dev = isPreview();
    showRumor(this.root!, {
      dev,
      caught: () => {
        const a = loadLife().adv;
        const got = dexCaught(a?.dex, a?.pet, a?.ranch);
        return Object.keys(DEF_UNITS).filter((k) => dev || got.has(k));
      },
      team: () => loadLife().adv?.def?.team ?? [],
      met: () => !!loadLife().adv?.def?.met,
      markMet: () => {
        const rec = new LifeRecord(loadLife());
        if (!rec.adv.def?.met) rec.setAdv({ def: { ...(rec.adv.def ?? {}), met: true } });
      },
      saveTeam: (team) => {
        const rec = new LifeRecord(loadLife());
        rec.setAdv({ def: { ...(rec.adv.def ?? {}), team } });
      },
      art: (k) => mobArtFile(k),
      // 2026-12-12 ステージごとの クリア回数(前の 保存の clears は 路地裏の 回数)
      cleared: (id) => {
        const d = loadLife().adv?.def;
        return d?.stages?.[id] ?? (id === 'alley' ? d?.clears ?? 0 : 0);
      },
      win: (id) => {
        const rec = new LifeRecord(loadLife());
        const d = rec.adv.def ?? {};
        const before = d.stages?.[id] ?? (id === 'alley' ? d.clears ?? 0 : 0);
        const coins = defReward(before);
        rec.setAdv({ def: { ...d, clears: (d.clears ?? 0) + 1, stages: { ...(d.stages ?? {}), [id]: before + 1 } } });
        rec.grant({ runId: `def:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`, source: 'defense', coins, exp: 0 });
        this.wallet();
        return coins;
      },
    });
  }

  /** 牧場が ある(ワールド3 に 行った・確認用は W3 ためし ON) */
  private ranchOn(): boolean {
    return (loadLife().adv?.reach ?? 0) >= ALLEY_TOP * 2 || (isPreview() && !!advDev.w3);
  }
  /** モンスター図鑑の ボタン(2026-12-06 企画者「街の 時だけ 右上の 邪魔に ならない ところ。牧場が 出る タイミングで」) */
  private dexOn(): boolean {
    return rpgTest() && this.state.place === 'town' && this.ranchOn();
  }
  private openDex(): void {
    const a = loadLife().adv;
    showDex(this.root!, {
      list: DEX,
      caught: dexCaught(a?.dex, a?.pet, a?.ranch),
      name: (k) => MOB_KINDS[k as MobKind]?.name ?? k,
      art: (k) => mobArtFile(k),
    });
  }

  /** 農家の おじさん(牧場の 手下を 入れかえ・逃がす) */
  private openRanch(): void {
    showRanch(this.root!, {
      max: RANCH_MAX,
      name: (k) => MOB_KINDS[k as MobKind]?.name ?? k,
      art: (k) => mobArtFile(k),
      get: () => {
        const a = loadLife().adv;
        return { pet: a?.pet ?? null, ranch: a?.ranch ?? [] };
      },
      set: (pet, ranch) => {
        const rec = new LifeRecord(loadLife());
        rec.setAdv({ pet: pet ?? undefined, ranch });
        const s = this.state;
        s.petKind = pet ? (pet.kind as MobKind) : undefined;
        s.petRare = !!pet?.rare;
        s.petLv = pet?.lv ?? 1;
        s.petExp = pet?.exp ?? 0;
        s.petHp = undefined;
        s.petDead = false;
        s.minions = (s.minions ?? []).filter((m) => m.kind !== 'pet');
        s.ranch = ranch.map((r) => ({ kind: r.kind as MobKind, ...(r.rare ? { rare: true } : {}), lv: r.lv ?? 1 }));
      },
    });
  }

  /** アジトの 人(ワールドの 地図 → 階)。startMap = すぐ 地図 */
  private openHideout(startMap: boolean, autoCode = ''): void {
    showHideout(
      this.root!,
      loadLife().adv?.reach ?? 0,
      (f, together) => {
        // オンライン: ホストが みんなで 出発(みんなに 合図。人数で 敵が 多く かたく なる)
        const room = curRoom();
        if (together && room?.isHost && room.members.size > 1) {
          const seed = (Date.now() ^ (Math.random() * 1e9)) >>> 0;
          room.send({ t: 'go', f, seed, n: room.members.size });
          return this.netGo(f, seed, room.members.size);
        }
        advRun.floor = f;
        advRun.carry = null;
        this.saveInv();
        advPlace.kind = 'dungeon';
        advPlace.from = '';
        this.scene.restart();
      },
      startMap,
      rpgSp().toUpperCase(),
      autoCode,
    );
  }

  /** 2026-12-03 オンライン: 同じ 部屋の 人の 今の 場所(同じ 場所に いる 人だけ 見える) */
  private friends = new Map<number, FriendPose & { nm?: string; lv?: number; hp?: number; mhp?: number; tg?: number; dead?: number; ex?: number }>();
  private matesKey = '';
  /** 2026-12-03 企画者「仲間の 体力ゲージを 左に」: 名前・レベル・体力(2〜4人) */
  /** 次に スタンプを 出せる 時刻(秒) */
  private stampAt = 0;
  private matesUi(list: { id: number; nm?: string; n?: string; lv?: number; hp?: number; mhp?: number; dead?: number }[]): void {
    const box = this.root?.querySelector('.mates') as HTMLElement | null;
    if (!box) return;
    // スタンプは 同じ 場所に 仲間が いる 時 だけ
    const sb = this.root?.querySelector('.stampBtn') as HTMLElement | null;
    if (sb) {
      const on = list.length > 0;
      sb.style.display = on ? 'inline-block' : 'none';
      if (!on) (this.root?.querySelector('.stampPal') as HTMLElement | null)?.style.setProperty('display', 'none');
    }
    const rows = [...list].sort((a, b) => a.id - b.id);
    const k = rows.map((f) => `${f.id},${f.nm ?? f.n},${f.lv},${f.hp},${f.mhp},${f.dead}`).join('|');
    if (k === this.matesKey) return;
    this.matesKey = k;
    box.innerHTML = rows
      .map((f) => {
        const mhp = Math.max(1, f.mhp ?? 1);
        const hp = Math.max(0, Math.min(mhp, f.hp ?? mhp));
        const r = f.dead ? 0 : hp / mhp;
        const col = r > 0.5 ? '#3ad070' : r > 0.25 ? '#ffd23a' : '#ff5a5a';
        const nm = String(f.nm || f.n || '???').replace(/[<>&"]/g, '').slice(0, 10);
        return `<div class="mt${f.dead ? ' dn' : ''}"><div class="mn"><span>${nm}</span><b>Lv.${f.lv ?? '-'}</b></div><div class="mb"><i style="width:${r * 100}%;background:${col}"></i></div><div class="mh">${f.dead ? 'たおれた' : `${Math.ceil(hp)}/${Math.ceil(mhp)}`}</div></div>`;
      })
      .join('');
  }
  private netOff?: () => void;
  private netRoom: OnlineRoom | null = null;
  private netT = 0;
  private snapT = 0;
  /** いる 場所の しるし(ダンジョンは みんなで 同じ 種・ステージの 時だけ 同じ) */
  private placeKey(): string {
    if (advPlace.kind !== 'dungeon') return advPlace.kind;
    return advRun.net ? `d${advRun.net.seed}_${advRun.floor}` : 'solo';
  }
  /** みんなで ダンジョン中 */
  private get netRun(): boolean {
    return advPlace.kind === 'dungeon' && !!advRun.net && !!curRoom();
  }
  /** ホストの 合図で 出発(みんな 同じ 種・ステージ) */
  private netGo(f: number, seed: number, party: number): void {
    const s = this.state;
    // ダンジョンの 中から 次へ: 持ち物と 装備を 持ちこす
    advRun.carry = advPlace.kind === 'dungeon' && s ? { bag: s.bag, gear: s.gear, quick: s.quick } : null;
    if (!advRun.carry) this.saveInv();
    if (s) this.grantEarned();
    advRun.floor = f;
    advRun.net = { seed, party };
    advPlace.kind = 'dungeon';
    advPlace.from = '';
    this.scene.restart();
  }
  private netMsg(from: number, d: Record<string, unknown>): void {
    const s = this.state;
    if (!s) return;
    // 届いた 時に 起きた できごと(扉が ひらく など)は 次の 画面で 見せる(stepAdventure で 消えない ように)
    const n0 = s.events.length;
    this.netMsg0(from, d);
    if (this.state === s && s.events.length > n0) this.netFx.push(...s.events.splice(n0));
  }
  private netMsg0(from: number, d: Record<string, unknown>): void {
    const s = this.state;
    const room = curRoom();
    if (!room || !s) return;
    if (d.t === 'bye') {
      this.friends.delete(from);
      dropAlly(s, 100 + from);
      return;
    }
    if (d.t === 'p') {
      // 2026-12-04 企画者「友達の ほう カクカク」→ 前の 場所との ちがいで 動く 速さを 出して、次が 届くまで 先を 見こして 動かす
      const now = performance.now();
      const prev = this.friends.get(from);
      const np = { ...(d as unknown as FriendPose), id: from, at: now, ux: 0, uz: 0 };
      if (prev && prev.pl === np.pl) {
        const gap = (now - prev.at) / 1000;
        if (gap > 0.03 && gap < 0.4) {
          np.ux = ((np.x - prev.x) / gap) * 0.7 + (prev.ux ?? 0) * 0.3;
          np.uz = ((np.z - prev.z) / gap) * 0.7 + (prev.uz ?? 0) * 0.3;
        }
      }
      this.friends.set(from, np);
      return;
    }
    if (d.t === 'stamp') {
      // 仲間の スタンプ(2026-12-05)
      const i = Number(d.i);
      if (Number.isInteger(i) && i >= 0 && i < STAMPS.length) this.view?.showStamp(from, i);
      return;
    }
    if (d.t === 'heal' && this.netRun) {
      // 仲間の いやしの 玉を とった(2026-12-04 企画者「仲間が 回復 取れなかった」)
      // サンクチュアリ など(2026-12-04): 場の 上に いる 自分の 手下も 回復
      if (d.ar && typeof d.ar === 'object') netHealArea(s, d.ar as HealArea);
      // 場の 回復は 0.5秒 ごとに 届く → 音は 玉の 時 だけ
      if (netHeal(s, Number(d.a) || 0) && !d.ar) audio.se('mcHeal');
      return;
    }
    // ひとりで ダンジョンに いる 時は 呼ばれない
    if (d.t === 'go' && from === room.host && (advPlace.kind !== 'dungeon' || this.netRun)) return this.netGo(Number(d.f), Number(d.seed), Number(d.n));
    if (!this.netRun) return;
    if (d.t === 'end' && from === room.host) {
      this.message('HOST LEFT');
      return this.leave();
    }
    if (d.t === 'rev') {
      // 仲間が 起こして くれた(リザレクション・よみがえりの葉)
      if (reviveNow(s)) {
        audio.se('mcHeal');
        this.message('REVIVED!');
      }
    } else if (d.t === 'solve') netSolve(s, Number(d.i));
    else if (d.t === 'box') {
      netBox(s, Number(d.i), Number(d.x), Number(d.z));
      this.boxSeen.set(Number(d.i), `${d.x},${d.z}`);
    } else if (d.t === 'press') netPress(s, Number(d.i), Number(d.k));
    else if (d.t === 'crate') netCrate(s, Number(d.p), Number(d.h), !!d.b);
    else if (d.t === 'drop') netDrop(s, String(d.k), Number(d.x), Number(d.z), d.it as AdvItem);
    else if (d.t === 'pick') {
      netPick(s, String(d.k));
      this.dropSeen.delete(String(d.k));
    }
    else if (d.t === 'chest') netChest(s);
    else if (d.t === 'short') openShortcut(s);
    else if (d.t === 'gate') openGate(s);
    else if (d.t === 'house' && s.netGuest) netHouse(s, d.st as 'wait' | 'locked' | 'done');
    else if (d.t === 'v') this.netVis.set(from, { ...(d as unknown as NetVis), at: performance.now() });
    else if (d.t === 'dmg' && room.isHost) netMobHit(s, Number(d.id), Number(d.d));
    else if (d.t === 'hurt' && s.netGuest) netHurt(s, Number(d.m), Number(d.mul), !!d.web);
    else if (d.t === 'fx' && s.netGuest) this.netFx.push(...(d.e as AdvEvent[]));
    else if (d.t === 'ms' && s.netGuest && from === room.host) this.applySnap(d);
  }
  /** ホストから 届いた 見た目だけの できごと(ボスの 予告など) */
  private netFx: AdvEvent[] = [];
  /** ホストから 届いた 敵の 今(場所・HP・動き) */
  private applySnap(d: Record<string, unknown>): void {
    const s = this.state;
    const list = d.m as number[][];
    for (const e of list) {
      const [id, x, z, face, hp, act, awake] = e;
      let m = s.mobs.find((o) => o.id === id);
      if (!m) {
        const x2 = e[7] as unknown as { k: MobKind; mh: number; a: number; t: number; r: number } | undefined;
        if (!x2) continue;
        m = netAddMob(s, id, x2.k, x / 100, z / 100, hp, x2.mh, x2.a, x2.t, x2.r);
      }
      if (m.act === 'dead') continue;
      if (act === 3) {
        netKill(s, m);
        continue;
      }
      const nm = m as Actor & { nx?: number; nz?: number; ux?: number; uz?: number; nat?: number };
      // 動く 速さ(前に 届いた 場所との ちがい)。次が 届くまで 先を 見こす
      const now = performance.now();
      const gap = nm.nat ? (now - nm.nat) / 1000 : 0;
      if (nm.nx != null && gap > 0.03 && gap < 0.4) {
        nm.ux = ((x / 100 - nm.nx) / gap) * 0.7 + (nm.ux ?? 0) * 0.3;
        nm.uz = ((z / 100 - nm.nz!) / gap) * 0.7 + (nm.uz ?? 0) * 0.3;
      } else nm.ux = nm.uz = 0;
      nm.nat = now;
      nm.nx = x / 100;
      nm.nz = z / 100;
      m.face = face / 100;
      m.hp = Math.min(m.hp, hp) < hp - 0 && performance.now() - (this.hitAt.get(id) ?? 0) < 400 ? m.hp : hp;
      m.awake = !!awake;
      const a = (['free', 'attack', 'hurt'] as const)[act] ?? 'free';
      if (a !== m.act) {
        m.act = a;
        m.actT = 0;
      }
    }
    netMobFires(s, (d.f as number[][] | undefined) ?? []);
    const shots = d.s as number[][] | undefined;
    if (shots)
      s.mobShots = shots.map(([id, x, z, vx, vz, from, slow]) => {
        const fm = s.mobs.find((o) => o.id === from) ?? s.mobs[0];
        // もう 見えて いる 弾は 自分の スマホで 進めた 場所の まま(届いた 場所は 少し 古いので もどさない)
        const had = s.mobShots.find((o) => o.id === id);
        if (had && Math.hypot(had.x - x / 100, had.z - z / 100) < 2.5) {
          had.vx = vx / 100;
          had.vz = vz / 100;
          return had;
        }
        return { id, kind: fm?.mobKind ?? 'slime', x: x / 100, z: z / 100, vx: vx / 100, vz: vz / 100, r: 0.35, life: 1, from: fm, slow: !!slow };
      });
  }
  /** 自分が 敵に 当てた 時刻(ホストの 古い HP で もどさない) */
  private hitAt = new Map<number, number>();
  private netStep(dt: number): void {
    const room = curRoom();
    if (room !== this.netRoom) {
      this.netOff?.();
      this.netOff = undefined;
      this.friends.clear();
      this.netRoom = room;
      if (room) this.netOff = room.on((from, d) => this.netMsg(from, d));
    }
    // 画面の 下に 部屋の 番号と 人数
    let tag = this.root?.querySelector('.netTag') as HTMLElement | null;
    if (room && !tag && this.root) {
      tag = document.createElement('div');
      tag.className = 'netTag';
      tag.style.cssText = `position:absolute;left:50%;bottom:10px;transform:translateX(-50%);z-index:5;pointer-events:none;font:900 13px ${UI_FONT};color:#fff;background:rgba(22,16,28,.75);border:2px solid #ffd23a;border-radius:10px;padding:3px 10px`;
      this.root.appendChild(tag);
    }
    if (tag && !room) tag.remove();
    const s = this.state;
    if (tag && room) {
      const wait = this.netRun && s.atExit && s.result === 'play' ? '　みんなを 待って いる…' : '';
      const t = `ROOM ${room.code}　${room.members.size}/4人${wait}`;
      if (tag.textContent !== t) tag.textContent = t;
    }
    if (!room) {
      this.matesUi([]);
      return this.view?.setFriends([]);
    }
    const p = s.player;
    const key = this.placeKey();
    this.netT -= dt;
    if (this.netT <= 0) {
      this.netT = 0.1;
      // 出して いる 手下(ソウルシード)も みんなに 見せる
      const pet = s.minions?.find((m) => m.kind === 'pet');
      room.send({ t: 'p', pl: key, sp: rpgSp(), n: rpgSp().toUpperCase(), x: +p.x.toFixed(2), z: +p.z.toFixed(2), f: +p.face.toFixed(2), vx: +p.vx.toFixed(2), vz: +p.vz.toFixed(2), a: p.act === 'attack' || p.act === 'tech' ? 1 : 0, w: s.gear.weapon?.name ?? '', h: s.gear.head?.name ?? '', b: s.gear.armor?.name ?? '', nm: this.myName, lv: this.level, hp: p.hp, mhp: p.maxHp, tg: +p.tough.toFixed(1), dead: p.hp <= 0 || p.act === 'dead' ? 1 : 0, ex: s.atExit ? 1 : 0, ...(pet ? { pet: [pet.mob ?? 'slime', +pet.x.toFixed(2), +pet.z.toFixed(2), pet.hp, pet.maxHp, pet.rare ? 1 : 0, +pet.face.toFixed(2)] } : {}) });
    }
    const now = performance.now();
    const here = [...this.friends.values()].filter((f) => f.pl === key && now - f.at < 5000);
    this.view?.setFriends(key === 'solo' ? [] : here);
    this.matesUi(key === 'solo' ? [] : here);
    if (!this.netRun) return;
    // 仲間の 場所(ホストは 敵が ねらう・みんな 倒れた 仲間を 起こす ため)
    for (const f of this.friends.values()) {
      if (f.pl === key && now - f.at < 5000) setAlly(s, 100 + f.id, f.x, f.z, f.hp ?? 1, f.mhp ?? 1, f.tg ?? 1, !!f.dead);
      else dropAlly(s, 100 + f.id);
    }
    for (const a of [...(s.allies ?? [])]) if (!this.friends.has(a.id - 100)) dropAlly(s, a.id);
    // 2026-12-03 企画者「全員 倒れた 時の 60秒」: 仲間が 立って いる 間は 数えない
    s.teamUp = here.some((f) => !f.dead);
    this.leafUi(room);
    // ホスト: みんなが ワープに そろうまで 待つ・敵の 今を 送る
    if (room.isHost) {
      s.netWait = here.some((f) => !f.ex && !f.dead);
      this.snapT -= dt;
      if (this.snapT <= 0) {
        this.snapT = 0.1;
        const base = this.baseMobs;
        // 軽く する: 変わった 敵 だけ 送る(2秒 ごとに 全部)
        this.fullT -= 0.1;
        const full = this.fullT <= 0;
        if (full) this.fullT = 2;
        const rows: unknown[][] = [];
        s.mobs.forEach((m, i) => {
          const row: unknown[] = [m.id, Math.round(m.x * 100), Math.round(m.z * 100), Math.round(m.face * 100), m.hp, m.act === 'dead' ? 3 : m.act === 'attack' ? 1 : m.act === 'hurt' ? 2 : 0, m.awake ? 1 : 0];
          const key = row.join();
          if (!full && this.mobSent.get(m.id) === key) return;
          this.mobSent.set(m.id, key);
          if (i >= base) row.push({ k: m.mobKind, mh: m.maxHp, a: +m.atk.toFixed(2), t: +m.tough.toFixed(2), r: s.mobRoom[i] ?? -1 });
          rows.push(row);
        });
        room.send({
          t: 'ms',
          m: rows,
          s: s.mobShots.map((h) => [h.id, Math.round(h.x * 100), Math.round(h.z * 100), Math.round(h.vx * 100), Math.round(h.vz * 100), h.from.id, h.slow ? 1 : 0]),
          f: (s.mobFires ?? []).map((f) => [f.id, Math.round(f.x * 100), Math.round(f.z * 100), Math.round(f.r * 100), Math.round((f.at - s.t) * 100), Math.round((f.until - s.t) * 100), f.from.id]),
        });
      }
    } else s.netWait = true;
  }
  /** 2026-12-03 企画者「倒れた 仲間を 起こす」: 倒れた 仲間の そばで よみがえりの葉を 持って いれば ボタン */
  private leafUi(room: OnlineRoom): void {
    const s = this.state;
    const p = s.player;
    const near = p.act === 'dead' ? undefined : (s.allies ?? []).find((a) => a.act === 'dead' && Math.hypot(a.x - p.x, a.z - p.z) < 2.6);
    const leaf = useCount(s.bag, 'leaf');
    let b = this.root?.querySelector('.netRev') as HTMLButtonElement | null;
    if (!near || leaf <= 0) {
      b?.remove();
      return;
    }
    if (!b && this.root) {
      b = document.createElement('button');
      b.className = 'netRev';
      b.style.cssText = `position:absolute;left:50%;bottom:44px;transform:translateX(-50%);z-index:6;font:900 15px ${UI_FONT};padding:8px 16px;border-radius:12px;border:3px solid #16101c;background:#7aff9a;color:#16101c;box-shadow:0 3px 0 #16101c`;
      this.root.appendChild(b);
      b.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        const id = Number(b!.dataset.ally);
        const a = (this.state.allies ?? []).find((o) => o.id === id && o.act === 'dead');
        if (!a || !takeLeaf(this.state)) return audio.se('back');
        room.send({ t: 'rev' }, id - 100);
        a.act = 'free';
        audio.se('mcHeal');
        this.message('REVIVE!');
        b!.remove();
      });
    }
    if (b) {
      b.dataset.ally = String(near.id);
      const t = `${useArtHtml('leaf', 18)} 仲間を 起こす（のこり ${leaf}こ）`;
      if (b.dataset.t !== t) {
        b.dataset.t = t;
        b.innerHTML = t;
      }
    }
  }
  private boxT = 0;
  private fullT = 0;
  /** 敵の さいごに 送った 形(変わった 時 だけ 送る) */
  private mobSent = new Map<number, string>();
  /** みんなに 見える 落とし物(さいごに 見た) */
  private dropSeen = new Set<string>();
  private visT = 0;
  private visSent = false;
  /** 箱の 場所(さいごに 見た・届いた) */
  private boxSeen = new Map<number, string>();
  /** 仲間の 技の 見た目(画面に 出す だけ・当たり は ない) */
  private netVis = new Map<number, NetVis & { at: number }>();
  /** 仲間の 技の 見た目を 足して 描く(終わったら もとに もどす) */
  private renderNet(s: AdvState, dt: number): void {
    const now = performance.now();
    if (!this.netVis.size || !this.netRun) return this.view!.render(s, s.events, dt);
    const keep = { f: s.fields, s: s.shots, o: s.healOrbs };
    const F: Field[] = [...keep.f];
    const S: Shot[] = [...keep.s];
    const O = [...(keep.o ?? [])];
    for (const [from, v] of this.netVis) {
      if (now - v.at > 1500) {
        this.netVis.delete(from);
        continue;
      }
      const base = 10_000_000 + from * 100_000;
      const age = (now - v.at) / 1000;
      for (const [id, x, z, r, el, color, fx] of v.f) F.push({ id: base + id, x, z, r, t: 0, life: 99, next: 99, tech: { element: el } as AdvTech, ...(color >= 0 ? { color } : {}), ...(fx ? { fx: fx as Field['fx'] } : {}) });
      for (const [id, x, z, vx, vz, el, art, r] of v.s) S.push({ id: base + id, x: x + vx * age, z: z + vz * age, vx, vz, r, life: 1, mul: 0, tech: { element: el } as AdvTech, ...(art ? { art } : {}) });
      // いやしの 玉: 次が 届くまで 動く 向きへ(0.15秒 まで)
      const ah = Math.min(age, 0.15);
      for (const [id, x, z, big, vx = 0, vz = 0] of v.o) O.push({ id: base + id, x: x + vx * ah, z: z + vz * ah, vx, vz, amt: 0, t: age, ...(big ? { big: true } : {}) });
    }
    s.fields = F;
    s.shots = S;
    s.healOrbs = O;
    try {
      this.view!.render(s, s.events, dt);
    } finally {
      s.fields = keep.f;
      s.shots = keep.s;
      s.healOrbs = keep.o;
    }
  }
  /** 始めの 敵の 数(これより あとは よばれた 敵 = 仲間の 方でも 作る) */
  private baseMobs = 0;
  /** stepAdventure の あと: 起きた ことを 仲間に 知らせる */
  private netAfter(dt: number): void {
    const room = curRoom();
    if (!room || !this.netRun) return;
    const s = this.state;
    const fx: AdvEvent[] = [];
    for (const e of s.events) {
      if (e.kind === 'solve') room.send({ t: 'solve', i: e.i });
      else if (e.kind === 'reviveAlly') room.send({ t: 'rev' }, e.ally - 100);
      else if (e.kind === 'healAlly') room.send({ t: 'heal', a: e.amt, ...(e.area ? { ar: e.area } : {}) }, e.ally - 100);
      else if (e.kind === 'allyHit') room.send({ t: 'hurt', m: e.mob, mul: e.mul, web: e.web }, e.ally - 100);
      else if (e.kind === 'press' || e.kind === 'key') {
        // 鐘・元栓・鍵(スイッチは solve で 届く)
        s.puzzles.forEach((z, i) => {
          if (e.kind === 'key' && z.key && z.key.x === e.x && z.key.z === e.z) room.send({ t: 'press', i, k: -2 });
          if (e.kind === 'press' && z.valve && z.valve.x === e.x && z.valve.z === e.z) room.send({ t: 'press', i, k: -1 });
          if (e.kind === 'press') z.bells?.forEach((b, k) => b.x === e.x && b.z === e.z && room.send({ t: 'press', i, k }));
        });
      } else if (e.kind === 'crate') {
        const c = s.crates.find((o) => o.prop === e.prop);
        room.send({ t: 'crate', p: e.prop, h: c?.hits ?? 0, b: e.broken ? 1 : 0 });
      } else if (e.kind === 'house' && room.isHost) room.send({ t: 'house', st: e.state });
      else if (e.kind === 'chest') room.send({ t: 'chest' });
      else if (e.kind === 'shortcut') room.send({ t: 'short' });
      else if (e.kind === 'gate') room.send({ t: 'gate' });
      else if (e.kind === 'hit' && s.netGuest && e.target > 0 && e.target < 100) {
        room.send({ t: 'dmg', id: e.target, d: e.dmg }, room.host);
        this.hitAt.set(e.target, performance.now());
      } else if (room.isHost && (e.kind === 'bossWarn' || (e.kind === 'mobFx' && !['counter', 'revived', 'reward'].includes(e.style)))) fx.push(e);
    }
    if (fx.length) room.send({ t: 'fx', e: fx });
    // みんなに 見える 落とし物(自分で 落とした・木箱から 出た)と ひろった 物
    const seen = new Set<string>();
    for (const d of s.drops) {
      if (!d.share) continue;
      if (!d.nk) {
        d.nk = `${room.id}:${d.id}`;
        room.send({ t: 'drop', k: d.nk, x: +d.x.toFixed(2), z: +d.z.toFixed(2), it: d.item });
      }
      seen.add(d.nk);
    }
    for (const k of this.dropSeen) if (!seen.has(k)) room.send({ t: 'pick', k });
    this.dropSeen = seen;
    // 箱を おした(自分が 動かした 時だけ 送る)
    this.boxT -= dt;
    if (this.boxT <= 0)
      s.puzzles.forEach((z, i) => {
        if (!z.box || z.solved) return;
        const k = `${+z.box.x.toFixed(2)},${+z.box.z.toFixed(2)}`;
        if (this.boxSeen.get(i) === k) return;
        const first = !this.boxSeen.has(i);
        this.boxSeen.set(i, k);
        if (first) return;
        this.boxT = 0.1;
        room.send({ t: 'box', i, x: +z.box.x.toFixed(2), z: +z.box.z.toFixed(2) });
      });
    // 自分の 技の 見た目(場・弾・いやしの わたげ)を 仲間にも
    this.visT -= dt;
    const any = s.fields.length || s.shots.length || (s.healOrbs?.length ?? 0);
    if (this.visT <= 0 && (any || this.visSent)) {
      this.visT = 0.1;
      this.visSent = !!any;
      room.send({
        t: 'v',
        f: s.fields.map((f) => [f.id, +f.x.toFixed(2), +f.z.toFixed(2), +f.r.toFixed(2), f.tech.element, f.color ?? -1, f.fx ?? '']),
        s: s.shots.map((h) => [h.id, +h.x.toFixed(2), +h.z.toFixed(2), +h.vx.toFixed(2), +h.vz.toFixed(2), h.tech.element, h.art ?? '', +h.r.toFixed(2)]),
        o: (s.healOrbs ?? []).map((o) => [o.id, +o.x.toFixed(2), +o.z.toFixed(2), o.big ? 1 : 0, +o.vx.toFixed(2), +o.vz.toFixed(2)]),
      });
    }
    // 仲間: 敵は 届いた 場所へ なめらかに
    if (s.netGuest)
      for (const m of s.mobs as (Actor & { nx?: number; nz?: number; ux?: number; uz?: number; nat?: number })[]) {
        if (m.act === 'dead') continue;
        m.actT += dt;
        if (m.nx == null) continue;
        // 動いて いる 敵は 0.1秒 ごとに 届く。届かない = 止まった(先読みを やめて もどす)
        const age = (performance.now() - (m.nat ?? 0)) / 1000;
        const ahead = age < 0.15 ? age : Math.max(0, 0.3 - age);
        const k = Math.min(1, dt * 15);
        m.x += (m.nx + (m.ux ?? 0) * ahead - m.x) * k;
        m.z += (m.nz! + (m.uz ?? 0) * ahead - m.z) * k;
      }
  }

  private hud(): void {
    const s = this.state;
    const p = s.player;
    const root = this.root!;
    (root.querySelector('.me .bar i') as HTMLElement).style.width = `${(p.hp / p.maxHp) * 100}%`;
    (root.querySelector('.me .num .hpn') as HTMLElement).textContent = `HP ${p.hp}/${p.maxHp}`;
    (root.querySelectorAll('.tb') as NodeListOf<HTMLElement>).forEach((b, i) => {
      const t = s.techs[i];
      const cd = b.querySelector('.cd') as HTMLElement;
      const rest = t ? Math.max(0, s.techCd[i] - s.t) / (RPG_SPECIAL[getTech(t.id).name]?.cd ?? t.cooldown) : 0;
      cd.style.background = rest > 0 ? `conic-gradient(#000a ${rest * 360}deg, transparent 0)` : 'none';
    });
    const q = quickOf(s);
    root.querySelectorAll('.ib').forEach((el) => {
      const ib = el as HTMLButtonElement;
      const kind = q[Number(ib.dataset.q)];
      const n = kind ? useCount(s.bag, kind) : 0;
      (ib.querySelector('b') as HTMLElement).textContent = kind ? String(n) : '';
      const ic = ib.querySelector('.ic') as HTMLElement;
      const key = kind ?? '';
      if (ic.dataset.k !== key) {
        ic.dataset.k = key;
        ic.innerHTML = kind ? this.itemImg({ kind: 'herb', use: kind }, 34) : '<span style="font-size:11px;line-height:34px;display:block;text-align:center;opacity:.7">なし</span>';
      }
      ib.disabled = n === 0;
      // 待ち時間の 暗い 円(技と 同じ)
      let cd = ib.querySelector('.cd') as HTMLElement | null;
      if (!cd) {
        cd = document.createElement('i');
        cd.className = 'cd';
        cd.style.cssText = 'position:absolute;inset:0;border-radius:50%;pointer-events:none';
        ib.appendChild(cd);
      }
      const rest = Math.max(0, (s.useCdUntil ?? 0) - s.t) / ADV.useCd;
      cd.style.background = rest > 0 ? `conic-gradient(#000a ${rest * 360}deg, transparent 0)` : 'none';
    });
    (root.querySelector('.bagBtn') as HTMLElement).textContent = `持ち物&技 ${s.bag.length}/${bagCap(s)}`;
    // 強く なる アイテムが 効いて いる 間: HP の 下に しるし(切れる 前は 点めつ)
    const bf = root.querySelector('.buffs') as HTMLElement | null;
    if (bf) {
      const on = (['candy', 'cookie', 'drink', 'gum'] as const).filter((k) => (s.itemBuff?.[USE_ITEMS[k].buff!] ?? 0) > s.t);
      const key = on.join(',');
      if (bf.dataset.k !== key) {
        bf.dataset.k = key;
        bf.innerHTML = on.map((k) => `<span data-b="${USE_ITEMS[k].buff}" style="font-size:15px;margin-right:3px">${useArtHtml(k, 16)}</span>`).join('');
      }
      bf.querySelectorAll<HTMLElement>('span').forEach((el) => {
        const left = (s.itemBuff?.[el.dataset.b as 'atk'] ?? 0) - s.t;
        el.style.opacity = left < 5 && Math.floor(left * 4) % 2 ? '0.3' : '1';
      });
    }
    // 今の 部屋の めあて(2026-11-24 しかけ)
    const ri = playerRoom(s);
    const z = ri >= 0 ? s.puzzles[ri] : undefined;
    const left = s.mobs.filter((m, k) => m.act !== 'dead' && s.mobRoom[k] === ri).length;
    const boss = s.mobs.find((m) => isBoss(m) && m.act !== 'dead');
    // 2026-12-15 企画者「モンスターハウスは 全ワールド 共通で 入ったら モンスターの 数と 秒数 いらない」→ 出さない
    const goal = boss && s.mobRoom[s.mobs.indexOf(boss)] === ri
        ? // 2026-12-04 企画者「30F の ボス 2匹は 体力 別々」→ 部屋の ボスを 全員 出す
          s.mobs
            .filter((m, k) => isBoss(m) && m.act !== 'dead' && s.mobRoom[k] === ri)
            .map((m) => `<b>${MOB_KINDS[m.mobKind!].name}</b>　HP <b>${Math.ceil((m.hp / m.maxHp) * 100)}%</b>`)
            .join('　')
        : ''; // 2026-11-27 企画者「わき道？とか 敵を 倒そう とか ガイド いらない」→ めあての 文は 出さない(ボスの HP だけ)
    void z;
    void left;
    const goalEl = root.querySelector('.goal') as HTMLElement;
    goalEl.innerHTML = goal + (s.keys > 0 ? '　🔑' : '');
    goalEl.style.visibility = goalEl.innerHTML ? 'visible' : 'hidden';
  }

  /** 冒険の 設定(音・省エネ)。開いて いる 間も ゲームは 進む */
  private openSettings(): void {
    const root = this.root;
    if (!root || root.querySelector('.setOv')) return;
    const ov = document.createElement('div');
    ov.className = 'setOv';
    ov.style.cssText = `position:absolute;inset:0;z-index:30;background:#0d0614b3;display:flex;align-items:center;justify-content:center;font-family:${UI_FONT}`;
    const box = document.createElement('div');
    box.style.cssText = 'background:#fbf1dc;color:#16101c;border:5px solid #16101c;border-radius:18px;padding:14px 20px;min-width:300px;text-align:center';
    ov.appendChild(box);
    const btn = 'font:900 20px ${UI_FONT};border:3px solid #16101c;border-radius:10px;padding:2px 14px;background:#8a35e0;color:#fff';
    const draw = () => {
      const bars = (v: number) => Array.from({ length: VOLUME_STEPS }, (_, i) => `<i style="display:inline-block;width:9px;height:${8 + i * 2}px;margin:0 1px;border-radius:2px;vertical-align:bottom;background:${i < v ? '#ff8a1f' : '#d9c7a0'}"></i>`).join('');
      const row = (k: 'bgm' | 'se', name: string) =>
        `<div style="display:flex;align-items:center;gap:10px;margin:8px 0"><b style="width:64px;text-align:left;font-size:17px">${name}</b><button data-k="${k}" data-d="-1" style="${btn}">−</button><span style="flex:1">${bars(audio.settings[k])}</span><button data-k="${k}" data-d="1" style="${btn}">＋</button></div>`;
      box.innerHTML = `<div style="font-weight:900;font-size:22px;margin-bottom:4px">設定</div>${row('bgm', 'BGM')}${row('se', '効果音')}
        <div style="display:flex;align-items:center;gap:10px;margin:12px 0 4px"><div style="text-align:left;flex:1"><b style="font-size:17px">省エネ</b><div style="font-size:11px;color:#6a5a7a">スマホが 熱く なりにくい（少し ぼやける）</div></div>
        <button class="eco" style="font:900 18px ${UI_FONT};border:3px solid #16101c;border-radius:10px;padding:4px 16px;color:#fff;background:${ecoMode.on ? '#2fae5a' : '#8a7a9a'}">${ecoMode.on ? 'ON' : 'OFF'}</button></div>
        ${isPc() || hasPad() ? `<button class="keys" style="margin-top:10px;margin-right:8px;font:900 18px ${UI_FONT};border:3px solid #16101c;border-radius:10px;padding:5px 18px;background:#8a35e0;color:#fff">キーと ボタンの 設定</button>` : ''}<button class="shut" style="margin-top:10px;font:900 18px ${UI_FONT};border:3px solid #16101c;border-radius:10px;padding:5px 26px;background:#ffd23a;color:#16101c">とじる</button>`;
    };
    draw();
    ov.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      const t = e.target as HTMLElement;
      if (t === ov || t.classList.contains('shut')) {
        audio.se('tap');
        ov.remove();
        return;
      }
      if (t.classList.contains('keys')) {
        audio.se('tap');
        return openKeyConfig();
      }
      if (t.classList.contains('eco')) {
        this.view?.setEco(!ecoMode.on);
        this.pxNow = 0;
        audio.se('select');
        const dv = root.querySelector('.devEco');
        if (dv) dv.textContent = `省エネ：${ecoMode.on ? 'ON' : 'OFF'}`;
        return draw();
      }
      const k = t.dataset.k as 'bgm' | 'se' | undefined;
      if (k) {
        audio.setVolume(k, Math.max(0, Math.min(VOLUME_STEPS, audio.settings[k] + Number(t.dataset.d))));
        audio.se(k === 'se' ? 'select' : 'tap');
        draw();
      }
    });
    root.appendChild(ov);
  }

  /** 2026-12-16 魔王の 変身 前の セリフ(ゲームは 止まる)。おわると 変身して 2回めの 戦い【仮】 */
  private talkOpen = false;
  private maouTalkOpen(id: number): void {
    const m = this.state.mobs.find((o) => o.id === id);
    if (!this.root || this.talkOpen || !m) return;
    this.talkOpen = true;
    this.stick = { x: 0, y: 0 };
    this.attack = false;
    this.press = false;
    this.techPress = null;
    audio.se('back');
    const ov = document.createElement('div');
    ov.style.cssText = `position:absolute;inset:0;z-index:40;display:flex;align-items:flex-end;justify-content:center;padding-bottom:calc(env(safe-area-inset-bottom) + 14px);background:rgba(20,0,0,0.35);font-family:${UI_FONT_Q};touch-action:none`;
    (this.root.querySelector('.adv') ?? this.root).appendChild(ov);
    const B = `font:900 16px ${UI_FONT_Q};border:3px solid #16101c;border-radius:12px;padding:8px 16px;color:#16101c;cursor:pointer;background:#ff8a5a`;
    let i = 0;
    const step = () => {
      if (i >= MAOU_TALK.lines.length) {
        ov.remove();
        this.talkOpen = false;
        if (m.talk !== undefined) maouChange(this.state, m);
        audio.se('cheer');
        return;
      }
      ov.innerHTML = `<div style="width:min(620px,92vw);background:#1a0a0e;border:3px solid #ff4a3a;border-radius:16px;padding:12px 16px;color:#fff;box-shadow:0 6px 0 #000a">
        <div style="font-weight:900;color:#ff6a5a;font-size:17px;margin-bottom:4px">${MOB_KINDS.maou.name}</div>
        <div style="font-weight:900;font-size:16px;line-height:1.6;min-height:52px">${MAOU_TALK.lines[i]}</div>
        <div style="display:flex;justify-content:flex-end;margin-top:8px"><button class="nx" style="${B}">つぎへ</button></div></div>`;
      ov.querySelector('.nx')?.addEventListener('click', () => {
        audio.se('tap');
        i++;
        step();
      });
    };
    step();
  }

  /** 2026-12-13 ワールド3 の 亀と 話す(ゲームは 止まる)。セリフは【仮】 */
  private turtleOpen = false;
  private turtleTalk(): void {
    if (!this.root || this.turtleOpen) return;
    this.turtleOpen = true;
    // はじめて だけ(話したら もう 出ない)
    const rec = new LifeRecord(loadLife());
    if (!rec.adv.turtle) rec.setAdv({ turtle: true });
    this.stick = { x: 0, y: 0 };
    this.attack = false;
    this.press = false;
    const ov = document.createElement('div');
    ov.style.cssText = `position:absolute;inset:0;z-index:40;display:flex;align-items:flex-end;justify-content:center;padding-bottom:calc(env(safe-area-inset-bottom) + 14px);background:rgba(0,0,0,0.35);font-family:${UI_FONT_Q};touch-action:none`;
    (this.root.querySelector('.adv') ?? this.root).appendChild(ov);
    const B = `font:900 16px ${UI_FONT_Q};border:3px solid #16101c;border-radius:12px;padding:8px 16px;color:#16101c;cursor:pointer`;
    const lines = ['おーい、そこの きみ！', 'ぼく、この 先へ 行きたいんだけど、こわい モンスターが いっぱいで…。', 'お願い！ ぼくを 次の ステージまで 連れて いって ほしいんだ！'];
    let i = 0;
    const close = (after?: string) => {
      if (after) {
        say(after, () => {
          ov.remove();
          this.turtleOpen = false;
        });
        return;
      }
      ov.remove();
      this.turtleOpen = false;
    };
    const say = (text: string, next: () => void, choose = false) => {
      ov.innerHTML = `<div style="width:min(620px,92vw);background:#1e1630;border:3px solid #ffd23a;border-radius:16px;padding:12px 16px;color:#fff;box-shadow:0 6px 0 #000a">
        <div style="font-weight:900;color:#8aff9a;font-size:17px;margin-bottom:4px">亀</div>
        <div style="font-weight:900;font-size:16px;line-height:1.6;min-height:52px">${text}</div>
        <div style="display:flex;gap:10px;justify-content:flex-end;margin-top:8px">${choose ? `<button class="no" style="${B};background:#c8bcd8">連れて いかない</button><button class="yes" style="${B};background:#ffd23a">連れて いく</button>` : `<button class="nx" style="${B};background:#ffd23a">つぎへ</button>`}</div></div>`;
      ov.querySelector('.nx')?.addEventListener('click', () => {
        audio.se('tap');
        next();
      });
      ov.querySelector('.yes')?.addEventListener('click', () => {
        audio.se('select');
        turtleAnswer(this.state, true);
        close('ありがとう！ ぼくは 戦えないから、ちゃんと 守ってね！');
      });
      ov.querySelector('.no')?.addEventListener('click', () => {
        audio.se('back');
        turtleAnswer(this.state, false);
        close('……そう。 じゃあ、ここは 通さないよ！');
      });
    };
    const step = () => {
      const last = i >= lines.length - 1;
      say(lines[i], () => {
        i++;
        step();
      }, last);
    };
    step();
  }

  private msgT = 0;
  /** 小さい 知らせ(手下に なった など。画面の 上の ほう) */
  private smallMsg(text: string): void {
    let el = this.root?.querySelector('.smsg') as HTMLElement | null;
    if (!el && this.root) {
      el = document.createElement('div');
      el.className = 'smsg';
      this.root.querySelector('.adv')?.appendChild(el) ?? this.root.appendChild(el);
    }
    if (!el) return;
    el.textContent = text;
    el.style.opacity = '1';
    window.clearTimeout(this.smsgT);
    this.smsgT = window.setTimeout(() => (el!.style.opacity = '0'), 2200);
  }
  private smsgT = 0;
  /** リンクベリーを はじめて 手に 入れた: スキル ソウルシードを おぼえる(ずっと セット できる。2026-12-04 企画者) */
  private learnSoul(): void {
    const rec = new LifeRecord(loadLife());
    if (!this.learned.includes(SOUL_SEED)) this.learned = [...this.learned, SOUL_SEED];
    if (rec.adv.soul) return;
    rec.setAdv({ soul: true });
    audio.se('cheer');
    this.message('NEW SKILL!');
    this.smallMsg('スキル「ソウルシード」を おぼえた！ 技の セットで つけられる');
  }

  private message(text: string): void {
    const el = this.root?.querySelector('.msg') as HTMLElement | null;
    if (!el) return;
    el.textContent = text;
    el.style.opacity = '1';
    window.clearTimeout(this.msgT);
    this.msgT = window.setTimeout(() => (el.style.opacity = '0'), 1600);
  }

  /** 持ち物の 絵(2026-11-26 企画者の 絵) */
  private itemImg(it: AdvItem | GearSlot, px = 34): string {
    // ポーション・救急箱は 絵が まだ ない(企画者の 絵 待ち)→ しるし
    const uk = typeof it === 'string' ? null : useKindOf(it);
    if (uk && uk !== 'berry') return useArtHtml(uk, px).replace('display:inline-block', 'display:block');
    const n = typeof it === 'string' ? it : it.kind === 'herb' ? 'herb' : it.slot;
    // 名前の ある 装備は その 絵(2026-11-28 企画者の 絵)
    const named = typeof it === 'string' ? this.state.gear[it]?.name : it.kind === 'gear' ? it.name : undefined;
    if (named && GEAR_ICON[named]) return `<img src="${assetUrl(GEAR_ICON[named])}" style="width:${px}px;height:${px}px;object-fit:contain;display:block;pointer-events:none" alt="">`;
    // 武器の 絵は まだ ない(企画者の 絵 待ち)→ 剣の しるし
    if (n === 'weapon') return `<span style="display:block;width:${px}px;height:${px}px;font-size:${Math.round(px * 0.8)}px;line-height:${px}px;text-align:center;pointer-events:none">⚔️</span>`;
    return `<img src="${assetUrl(`assets/adventure/item_${n}.webp`)}" style="width:${px}px;height:${px}px;object-fit:contain;display:block;pointer-events:none" alt="">`;
  }

  /** 持ち物の 名前(2文字くらい)と 色 */
  private itemLabel(it: AdvItem): { top: string; sub: string; color: string } {
    if (it.kind === 'herb') return { top: '実', sub: '回復', color: USE_CSS[it.use ?? 'berry'] };
    return { top: it.rank, sub: SLOT_NAMES[it.slot], color: `#${RANK_HEX[it.rank].toString(16).padStart(6, '0')}` };
  }

  /** 持ち物と 装備(企画者「今 持ってる アイテム一覧と 装備を 変更できる アイテムボタン」)。2026-12-01〜 開いている 間も ゲームは 進む */
  /**
   * はじめて 街に ついた 時の 案内(2026-12-02 企画者)。装備屋 → ガチャ → 倉庫 → アジトを 映す → 街の 入口から。
   * again = 確認用の「はじめの話」から(保存は かえない)
   */
  private townTour(again = false): void {
    const s = this.state;
    const root = this.root;
    if (!root || !this.view || s.place !== 'town') return;
    const at = (id: string, dz = 0) => {
      const ps = (s.spots ?? []).filter((x) => x.id === id);
      if (!ps.length) return { x: s.player.x, z: s.player.z };
      return { x: ps.reduce((a, b) => a + b.x, 0) / ps.length, z: ps.reduce((a, b) => a + b.z, 0) / ps.length + dz };
    };
    const gw = at('gachaW');
    const gg = at('gachaG');
    // 街の 入口(はじめの 場所)に 立たせて おく
    const start = s.floor.start;
    s.player.x = start.x;
    // 広場の いちばん 手前(南の はし)= 街の 入口
    s.player.z = start.z + 4.5;
    s.player.face = -Math.PI / 2;
    showTour(
      root,
      [
        { text: 'ここは 装備屋。<br>武器や 防具が 買える。', at: at('shop', -2.5) },
        { text: 'こっちは ガチャ。<br>ジェムで ガチャを 回せる。', at: { x: (gw.x + gg.x) / 2, z: (gw.z + gg.z) / 2 - 2.2 } },
        { text: 'これは 倉庫。<br>持ち物を しまって おける。', at: at('box', -0.5) },
        { text: 'そして アジト。<br>ここから 旅に 出れる らしい。<br>とりあえず 行って みろ。', at: at('hideout', -3) },
      ],
      (p) => {
        if (this.view) this.view.camFocus = p;
      },
      () => {
        if (!again) new LifeRecord(loadLife()).setAdv({ tour: true });
      },
    );
  }

  /** 持ち物の 枠を 10 ふやす(ジェムは 呼ぶ 側で 使う) */
  private addBagCap(): void {
    const n = nextBagCap(bagCap(this.state));
    new LifeRecord(loadLife()).setAdvBag(n);
    this.state.bagMax = n;
  }

  private openBag(): void {
    if (this.done) return;
    audio.se('tap');
    this.bagOpen = true;
    const bag = this.root!.querySelector('.bag') as HTMLElement;
    const box = bag.querySelector('.box') as HTMLElement;
    // 2026-11-26 企画者「持ち物の とこ、技 入れ替えられる ように。持ち物と 別に なる ように 技って ボタン」
    let mode: 'items' | 'techs' = 'items';
    /** 持ち物の 枠を ふやす: 1回 さわった あと(もう一度で 買う) */
    let capSure = false;
    // 2026-12-03 企画者「持ち物 長押し すると 装備 見たい」→ 持ち物・装備中の 物を 長押しで くわしく(1回 だけ つなぐ)
    if (!box.dataset.hold) {
      box.dataset.hold = '1';
      holdToInfo(this.root!, box, '.it[data-i],.gs[data-g]', (el) => (el.dataset.i !== undefined ? this.state.bag[Number(el.dataset.i)] : this.state.gear[el.dataset.g as GearSlot]));
    }
    let sel: number | null = null;
    // 2026-12-01 企画者「アイテム欄から タップすると 使うか 落とすか 選べる。数が ある 物は 何個 落とすか 決められる」
    let pick: number | null = null;
    let dropMode = false;
    let dropN = 1;
    // すぐ 使う 枠を えらんで いる 時(その あと 回復の 物を さわると セット)
    let qSel: number | null = null;
    const EL_CSS: Record<string, string> = { 炎: '#ff6a2a', 水: '#3aa8ff', 自然: '#6ad04a', 雷: '#ffd23a', 光: '#fff2a0', 闇: '#a05aff', 無: '#e0e0f0' };
    const close = () => {
      audio.se('back');
      this.root?.classList.remove('bagOn');
      bag.style.display = 'none';
      this.bagOpen = false;
      this.bagClose = this.bagRedraw = null;
    };
    const drawTechs = () => {
      const s = this.state;
      // 名前で そろえる(古い 呼び名の 技も 同じ 技として あつかう)
      const nm = (id: string) => {
        try {
          return getTech(id).name;
        } catch {
          return id;
        }
      };
      // 擬人化: セットした まま の 並び(お守りを 外して いる 間の スキルも 残す)
      const eq = rpgTest() ? this.techSet.map((n) => (n ? nm(n) : '')) : s.techs.map((t) => (t ? nm(t.id) : ''));
      const chip = (id: string) => {
        const t = getTech(id);
        return `<i style="background:${EL_CSS[t.element] ?? '#fff'}">${t.element}</i>`;
      };
      // 威力(2026-11-29 企画者「技 セット する 時 威力 表示 して ほしい」): 技の 強さの 数字(×10)。自分に かける 技は「補助」
      // 2026-11-29 企画者「最高 150 で」→ 2026-11-30「150 だと 違和感。100 が MAX」: 最初の 技(強さ 約 10.5)= 10・いちばん 強い 技(約 35)= 100【仮】
      const powShow = (p: number) => Math.max(5, Math.round(10 + ((p - 10.5) / (35.2 - 10.5)) * 90));
      const pow = (id: string) => {
        const t = getTech(id);
        // 自分に かける・敵を 倒さない 技は「補助」
        const self = SELF_KINDS.has(t.kind) || ['cradle', 'revive', 'healorb', 'sanctuary', 'sleepcloud', 'shadowstep', 'trap'].includes(RPG_SPECIAL[t.name]?.move ?? '');
        // 2026-11-29 企画者「威力の 場所 統一」「最初の 技が 98 とか 大きすぎ。表示は 10 とかで いい」→ 右上に そろえる・技の 強さの 数字 そのまま(四捨五入)
        return `<b style="position:absolute;right:5px;top:4px;padding:0 6px;border-radius:6px;font-size:11px;line-height:17px;background:${self ? '#2a6a4a' : '#6a2a3a'};color:#fff">${self ? '補助' : `威力 ${powShow(t.power ?? 0)}`}</b>`;
      };
      box.innerHTML = `<h3>わざ<span style="font-size:12px;color:#fff">${sel === null ? '入れかえる 枠を さわる' : `${'ABCD'[sel]} に 入れる わざを さわる`}</span></h3>
        <div class="tslots">${[0, 1, 2, 3]
          .map((i) => {
            const id = eq[i];
            const lock = i >= this.slotCount;
            const off = !!id && isCharmSkill(getTech(id).name) && getTech(id).name !== this.charmSkill();
            const ds = off ? 'お守りを つけて いない ので 使えない' : id ? rpgTechDesc(getTech(id).name) ?? techDesc(getTech(id).name) : '';
            return `<button class="ts ${sel === i ? 'on' : ''} ${lock ? 'lock' : ''}" data-s="${i}" style="position:relative">${'ABCD'[i]}<br>${lock ? 'まだ 使えない' : id ? `${chip(id)}${advTechName(getTech(id).name)}${pow(id)}<small style="display:block;font-size:10px;font-weight:700;color:#c8bcd8;margin-top:3px;line-height:1.3">${ds}</small>` : '― なし'}</button>`;
          })
          .join('')}</div>
        <h3>おぼえている わざ<span style="font-size:12px;color:#fff">${this.learned.length}こ</span></h3>
        <div class="tl">${[...this.learned, ...(this.charmSkill() ? [this.charmSkill()] : [])]
          .map((id) => {
            const u = eq.indexOf(nm(id));
            const nmv = getTech(id).name;
            const ds = rpgTechDesc(nmv) ?? techDesc(nmv);
            // 2026-12-02 お守りの スキル: しるしを つける
            const tag = isCharmSkill(nmv) ? '<b style="display:inline-block;margin-right:4px;padding:0 5px;border-radius:5px;font-size:10px;background:#c89a2a;color:#fff">お守り</b>' : '';
            return `<button class="tk ${u >= 0 ? 'used' : ''}" data-t="${id}" style="position:relative;padding-right:62px">${chip(id)}${u >= 0 ? `${'ABCD'[u]}:` : ''}${tag}${advTechName(nmv)}${pow(id)}<small>${ds}</small></button>`;
          })
          .join('')}</div>
        <div class="note">枠を さわってから わざを さわると 入れかわる（同じ わざを もう一度 さわると はずす）</div>
        <div style="display:flex;gap:8px"><button class="close techBack" style="flex:1">持ち物へ</button><button class="close techClose" style="flex:1">とじる</button></div>`;
      (box.querySelector('.techBack') as HTMLElement).addEventListener('click', () => {
        audio.se('tap');
        mode = 'items';
        sel = null;
        draw();
      });
      (box.querySelector('.techClose') as HTMLElement).addEventListener('click', close);
      box.querySelectorAll('.ts').forEach((el) =>
        el.addEventListener('click', () => {
          const i = Number((el as HTMLElement).dataset.s);
          if (i >= this.slotCount) {
            audio.se('back');
            return;
          }
          audio.se('tap');
          sel = sel === i ? null : i;
          drawTechs();
        }),
      );
      box.querySelectorAll('.tk').forEach((el) =>
        el.addEventListener('click', () => {
          if (sel === null) {
            audio.se('tap', { pitch: 0.8 });
            return;
          }
          const id = nm((el as HTMLElement).dataset.t!);
          const next = [...eq];
          if (next[sel] === id) next[sel] = '';
          else {
            const was = next.indexOf(id);
            if (was >= 0) next[was] = next[sel];
            next[sel] = id;
          }
          this.setTechs(next);
          audio.se('select');
          sel = null;
          drawTechs();
        }),
      );
    };
    const draw = () => {
      if (mode === 'techs') return drawTechs();
      const s = this.state;
      const slots: GearSlot[] = rpgTest() ? ['weapon', 'head', 'armor', 'charm'] : ['head', 'armor', 'charm'];
      const p = s.player;
      // 2026-12-06 企画者「持ち物 下の方 押すと 一番 上に 戻るの やめて」→ 描き直しても スクロールの 場所を 残す
      const keepY = [box.scrollTop, (box.querySelector('.grid') as HTMLElement | null)?.scrollTop ?? 0];
      box.innerHTML = `<div class="eqRow"><div class="pv"><canvas></canvas></div><div><h3>そうび<span style="font-size:12px;color:#fff">こうげき ${Math.round(p.atk)}・まもり ${Math.round(p.tough)}・HP ${p.hp}/${p.maxHp}</span></h3>
        <div class="gear">${slots
          .map((k) => {
            const g = s.gear[k];
            // えらんで いる 装備を つけられる 欄を 光らせる(2026-12-02)
            const pk = pick !== null ? s.bag[pick] : undefined;
            const hint = pk?.kind === 'gear' && pk.slot === k && canUse(pick);
            return `<button class="gs ${g ? 'on' : ''}" data-g="${k}" style="${hint ? 'border-color:#ffd23a;box-shadow:0 0 0 2px #ffd23a,0 0 12px #ffd23a' : g ? `border-color:${this.itemLabel(g).color}` : ''}"><span style="display:flex;justify-content:center;opacity:${g ? 1 : 0.35}">${this.itemImg(k, 24)}</span>${SLOT_NAMES[k]}${g?.name ? `・<span style="font-size:11px">${g.name}</span>` : ''}<br>${g ? `<b style="color:${this.itemLabel(g).color};font-size:14px">${g.rank}ランク</b>` : 'なし'}</button>`;
          })
          .join('')}</div>
        <h3><span>すぐ使う <span style="font-size:12px;color:#fff">${qSel === null ? '枠を さわって 回復の 物を えらぶ' : `${qSel + 1} に セットする 物を さわる（もう一度 さわると からに）`}</span></span></h3>
        <div class="gear">${quickOf(s)
          .map((kind, k) => {
            const n = kind ? useCount(s.bag, kind) : 0;
            return `<button class="gs qs ${kind ? 'on' : ''}" data-q="${k}" style="${qSel === k ? 'border-color:#ffd23a;background:#ffd23a33' : kind ? `border-color:${USE_CSS[kind]}` : ''}"><span style="display:flex;justify-content:center;opacity:${kind ? 1 : 0.35}">${kind ? this.itemImg({ kind: 'herb', use: kind }, 24) : ''}</span>${k + 1}・${kind ? `${USE_ITEMS[kind].name} ×${n}` : 'なし'}</button>`;
          })
          .join('')}</div></div></div>
        <h3><span>もちもの <span style="font-size:12px;color:#fff">${s.bag.length} / ${bagCap(s)}</span></span><span style="display:flex;gap:6px"><button class="sortBtn" style="padding:4px 14px;background:#7ad8ff;color:#16101c">整理</button><button class="techBtn" style="padding:4px 18px">技</button></span></h3>
        <div class="grid" style="${bagCap(s) > 20 ? '--bagH:34vh' : ''}">${Array.from({ length: bagCap(s) }, (_, i) => {
          const it = s.bag[i];
          if (!it) return `<div class="it"></div>`;
          const l = this.itemLabel(it);
          const marked = pick === i;
          const cnt = it.kind === 'herb' ? `<b style="color:#fff;position:absolute;right:3px;bottom:1px;font-size:13px;text-shadow:0 0 3px #000,0 0 3px #000">${itemCount(it)}</b>` : '';
          const no = it.kind === 'gear' && it.slot === 'weapon' && !canEquip(s, it.name);
          return `<button class="it" data-i="${i}" style="border-color:${marked ? '#ffd23a' : l.color};position:relative;${marked ? 'background:#ffd23a40;box-shadow:0 0 0 2px #ffd23a' : ''}${no ? ';opacity:.5' : ''}">${this.itemImg(it)}${it.kind === 'gear' ? `<b style="color:${l.color};position:absolute;right:3px;bottom:1px;font-size:13px;text-shadow:0 0 3px #000,0 0 3px #000">${l.top}</b>` : cnt}</button>`;
        }).join('')}</div>
        <div class="note">${menu()}</div>
        <div style="align-self:stretch;display:grid;grid-template-columns:1fr auto 1fr;align-items:center"><span></span><button class="close">とじる</button>${bagCap(s) < BAG_LIMIT ? `<button class="capBtn" style="justify-self:end;padding:7px 14px;${capSure ? 'background:#ffd23a;color:#16101c' : ''}">${capSure ? `もう一度で 💎${SHOP.bagGem}` : `＋10 枠 💎${SHOP.bagGem}`}</button>` : ''}</div>`;
      box.scrollTop = keepY[0];
      (box.querySelector('.grid') as HTMLElement).scrollTop = keepY[1];
      // 2026-12-06 企画者「持ち物 整理 ボタン 欲しい」
      box.querySelector('.sortBtn')?.addEventListener('click', () => {
        const next = sortItems(this.state.bag);
        this.state.bag.splice(0, this.state.bag.length, ...next);
        pick = null;
        dropMode = false;
        audio.se('select');
        draw();
        (box.querySelector('.grid') as HTMLElement).scrollTop = 0;
      });
      (box.querySelector('.close') as HTMLElement).addEventListener('click', close);
      // 2026-12-03 企画者「持ち物の 枠 増やせる ボタンは どこ？ 10 増やすのに 100ジェム」→ 2回 さわって 買う
      box.querySelector('.capBtn')?.addEventListener('click', () => {
        if (!capSure) {
          capSure = true;
          audio.se('tap');
          draw();
          return;
        }
        capSure = false;
        const rec = new LifeRecord(loadLife());
        if (!rec.spendGems(SHOP.bagGem)) {
          audio.se('back');
          this.message('ジェムが たりない');
          draw();
          return;
        }
        this.addBagCap();
        this.wallet();
        audio.se('select');
        draw();
      });
      (box.querySelector('.techBtn') as HTMLElement).addEventListener('click', () => {
        audio.se('tap');
        mode = 'techs';
        drawTechs();
      });
      box.querySelector('.mUse')?.addEventListener('click', () => doUse());
      wire2();
    };
    // 2026-12-02 企画者「えらんだ 物を もう一度 タップで 使う・装備を えらんで 上の 装備欄を タップで 装備」
    /** えらんだ 物を 使う(装備は 装備 する)。使えない 物は false */
    const canUse = (i: number | null): boolean => {
      const it = i !== null ? this.state.bag[i] : undefined;
      if (!it) return false;
      if (it.kind === 'herb') return !USE_ITEMS[it.use ?? 'berry'].revive;
      return !(it.slot === 'weapon' && !canEquip(this.state, it.name));
    };
    const doUse = (): void => {
      {
        const it0 = pick !== null ? this.state.bag[pick] : undefined;
        // 職業変更手形: ロールを えらぶ 画面(2026-12-05)
        if (it0?.kind === 'herb' && it0.use === 'job') {
          audio.se('tap');
          close();
          this.useJobTicket();
          return;
        }
        const ok = pick !== null && useBagItem(this.state, pick);
        // 回復・強く なる 物は 回復の 音
        audio.se(ok ? (it0?.kind === 'herb' ? 'mcHeal' : 'select') : 'back');
        if (ok && !this.state.bag[pick!]) pick = null;
        if (ok && this.state.bag[pick!]?.kind === 'gear') pick = null;
        // 街の 中だけ すぐ 保存(冒険の 中は 今まで どおり 帰った 時)
        if (this.state.place) this.saveInv();
        draw();
      }
    };
    const wire2 = (): void => {
      box.querySelector('.mDrop')?.addEventListener('click', () => {
        audio.se('tap');
        dropMode = true;
        dropN = 1;
        draw();
      });
      box.querySelectorAll<HTMLElement>('.mN').forEach((b) =>
        b.addEventListener('click', () => {
          const it = pick !== null ? this.state.bag[pick] : undefined;
          if (!it) return;
          audio.se('tap');
          dropN = Math.max(1, Math.min(itemCount(it), b.dataset.d === 'max' ? itemCount(it) : dropN + Number(b.dataset.d)));
          draw();
        }),
      );
      box.querySelector('.mDropOk')?.addEventListener('click', () => {
        const ok = pick !== null && dropBagItem(this.state, pick, dropN);
        audio.se(ok ? 'select' : 'back');
        pick = null;
        dropMode = false;
        if (this.state.place) this.saveInv();
        draw();
      });
      box.querySelector('.mCancel')?.addEventListener('click', () => {
        audio.se('back');
        pick = null;
        dropMode = false;
        draw();
      });
      box.querySelectorAll('.qs').forEach((el) =>
        el.addEventListener('click', () => {
          const k = Number((el as HTMLElement).dataset.q);
          audio.se('tap');
          if (qSel === k) {
            // もう一度 さわると から
            setQuick(this.state, k, null);
            qSel = null;
          } else qSel = k;
          draw();
        }),
      );
      box.querySelectorAll('.it[data-i]').forEach((el) =>
        el.addEventListener('click', () => {
          if (qSel !== null) {
            const it = this.state.bag[Number((el as HTMLElement).dataset.i)];
            const kind = it ? useKindOf(it) : null;
            if (kind) {
              setQuick(this.state, qSel, kind);
              audio.se('select');
              qSel = null;
            } else audio.se('back');
            draw();
            return;
          }
          // さわった 物を えらぶ → 下に「使う / 落とす」。えらんで いる 物を もう一度 さわると 使う(装備する)
          const i = Number((el as HTMLElement).dataset.i);
          if (pick === i && !dropMode && canUse(i)) return doUse();
          pick = pick === i ? null : i;
          dropMode = false;
          dropN = 1;
          audio.se('tap');
          draw();
        }),
      );
      box.querySelectorAll('.gs:not(.qs)').forEach((el) =>
        el.addEventListener('click', () => {
          const slot = (el as HTMLElement).dataset.g as GearSlot;
          // 装備を えらんで いる 時: その 装備欄を さわると 装備する
          const it = pick !== null ? this.state.bag[pick] : undefined;
          if (it?.kind === 'gear') {
            if (it.slot === slot && canUse(pick)) return doUse();
            audio.se('back');
            return;
          }
          const ok = unequip(this.state, slot);
          audio.se(ok ? 'tap' : 'back');
          draw();
        }),
      );
    };
    // えらんだ 物の メニュー(使う・装備する / 落とす / 数)
    const menu = (): string => {
      const it = pick !== null ? this.state.bag[pick] : undefined;
      if (!it) {
        pick = null;
        return 'さわって えらぶ → もう一度 さわると 使う・装備する。装備は 上の 装備欄を さわっても つけられる（何も えらばずに 装備欄を さわると はずす）。S が いちばん 強い';
      }
      const nm = it.kind === 'herb' ? `${USE_ITEMS[it.use ?? 'berry'].name} ×${itemCount(it)}` : `${it.name ?? SLOT_NAMES[it.slot]} ${it.rank}ランク`;
      const B = `font:900 14px ${UI_FONT.replace(/"/g, "'")};padding:5px 14px;border-radius:9px;border:2px solid #16101c;margin-left:6px`;
      if (dropMode) {
        const many = itemCount(it) > 1;
        return `<span style="color:#fff;font-size:13px">${nm}</span>${many ? `<span style="margin-left:8px;display:inline-flex;align-items:center;gap:4px"><button class="mN" data-d="-1" style="${B};margin:0;background:#3a2a6a;color:#fff;padding:5px 10px">－</button><b style="font-size:16px;color:#fff;min-width:28px;text-align:center">${dropN}</b><button class="mN" data-d="1" style="${B};margin:0;background:#3a2a6a;color:#fff;padding:5px 10px">＋</button><button class="mN" data-d="max" style="${B};margin:0;background:#3a2a6a;color:#fff;padding:5px 8px">ぜんぶ</button></span>` : ''}<button class="mDropOk" style="${B};background:#ff4a5a;color:#fff">${many ? `${dropN}こ ` : ''}落とす</button><button class="mCancel" style="${B};background:#2a2040;color:#fff;border-color:#ffffff60">やめる</button>`;
      }
      const U = it.kind === 'herb' ? USE_ITEMS[it.use ?? 'berry'] : null;
      // 持てない 武器(ほかの ロールの 武器)は 装備 できない
      const cant = it.kind === 'gear' && it.slot === 'weapon' && !canEquip(this.state, it.name);
      const useBtn = cant ? `<button disabled style="${B};background:#5a5068;color:#c8bcd8">このキャラは 使えない</button>` : U?.revive ? `<button disabled style="${B};background:#5a5068;color:#c8bcd8">倒れた 時に 使う</button>` : `<button class="mUse" style="${B};background:#ffd23a;color:#16101c">${it.kind === 'herb' ? '使う' : '装備する'}</button>`;
      return `<span style="color:#fff;font-size:13px">${nm}${U ? `<small style="display:block;font-size:10px;color:#c8bcd8">${U.desc}</small>` : ''}</span>${useBtn}${U?.job ? '' : `<button class="mDrop" style="${B};background:#ff4a5a;color:#fff">落とす</button>`}<button class="mCancel" style="${B};background:#2a2040;color:#fff;border-color:#ffffff60">やめる</button>`;
    };
    this.bagClose = close;
    this.bagRedraw = () => {
      if (mode === 'items') draw();
    };
    draw();
    bag.style.display = 'flex';
    this.root!.classList.add('bagOn');
    // 2026-12-05 企画者「持ち物の 欄の 外 触ると 持ち物 閉じる」
    // (押した 時に 決める: タップで 中身を 書きなおすと 押した 物が 欄から 外れて 見える ため)
    bag.onpointerdown = (e) => {
      const t = e.target as Node;
      if (this.bagOpen && t.isConnected && !box.contains(t)) {
        e.preventDefault();
        close();
      }
    };
  }

  /** 持ち物を 開いて いる 間: 装備の 横の 枠に 今の 見た目(装備も)を 写す(2026-12-05 企画者「持ち物欄と 一緒で いい・小さく」) */
  private previewRect(): void {
    const pv = this.bagOpen ? (this.root?.querySelector('.bag .pv') as HTMLElement | null) : null;
    const cv = this.root?.querySelector(':scope > canvas');
    const out = pv?.querySelector('canvas') as HTMLCanvasElement | null;
    if (!pv || !cv || !out || !pv.offsetWidth) return this.view?.setPreview(null);
    const a = pv.getBoundingClientRect();
    const c = cv.getBoundingClientRect();
    const b = 2;
    this.view?.setPreview({ x: a.left - c.left + b, y: a.top - c.top + b, w: a.width - b * 2, h: a.height - b * 2 }, out);
  }

  /**
   * 倒れた 時の メニュー(2026-12-01 企画者「あきらめる・復活(有料ジェム)・よみがえりの葉(もってれば 表示)。
   * 死んだ 後も 仲間の 戦い 見たい から 消しても また 表示 できる。仲間が 生き返らせて くれたら 消す。全員 死んで 60秒後に ワールドへ。秒数は 表示」)
   */
  private downHidden = false;
  private healSeAt = 0;
  private downUi(): void {
    const root = this.root;
    if (!root || !this.state) return;
    const s = this.state;
    const left = downLeft(s);
    let el = root.querySelector('.downUi') as HTMLElement | null;
    if (left == null || s.result !== 'play') {
      el?.remove();
      this.downHidden = false;
      return;
    }
    const sec = Math.ceil(left);
    const UI_FONT = UI_FONT_Q;
    if (!el) {
      this.bagClose?.();
      el = document.createElement('div');
      el.className = 'downUi';
      root.appendChild(el);
      el.dataset.k = '';
    }
    const leaf = useCount(s.bag, 'leaf');
    const gems = loadLife().adv?.gems ?? 0;
    const team = !!s.teamUp;
    // 2026-12-07 企画者「冒険 モードで ソロの 時 復活 一回 広告 見れば できる ように」
    // 2026-12-08 企画者「広告を 見て 復活は 1日 1回に しよう」
    const adOk = !advRun.net && !team && !this.adPause && new LifeRecord(loadLife()).adReviveLeft() > 0;
    const key = `${this.downHidden}|${sec}|${leaf}|${gems >= SHOP.reviveGem}|${team}|${adOk}`;
    if (el.dataset.k === key) return;
    el.dataset.k = key;
    if (this.downHidden) {
      // とじて いる 時: 上に 小さく(さわると また 開く)
      el.style.cssText = `position:absolute;z-index:30;left:50%;top:calc(env(safe-area-inset-top) + 62px);transform:translateX(-50%);font-family:${UI_FONT}`;
      el.innerHTML = `<button class="dOpen" style="font:900 15px ${UI_FONT};padding:7px 16px;border-radius:12px;border:3px solid #16101c;background:#ff6a8a;color:#fff;box-shadow:0 3px 0 #16101c">復活メニュー　${team ? '仲間を 待って いる' : `<b style="color:#ffd23a">${sec}</b> 秒で ワールドへ`}</button>`;
    } else {
      const B = `font:900 16px ${UI_FONT};padding:10px 16px;border-radius:12px;border:3px solid #16101c;display:block;width:100%;margin:6px 0`;
      el.style.cssText = `position:absolute;inset:0;z-index:30;background:#0b071299;display:flex;align-items:center;justify-content:center;font-family:${UI_FONT}`;
      el.innerHTML = `<div style="position:relative;background:#1e1430;border:3px solid #ff6a8a;border-radius:18px;padding:14px 20px;text-align:center;color:#fff;width:min(400px,80vw)">
        <button class="dHide" style="position:absolute;right:10px;top:10px;font:900 13px ${UI_FONT};padding:4px 10px;border-radius:9px;border:2px solid #ffffff60;background:#2a2040;color:#fff">とじて 見る</button>
        <div style="font:900 22px ${UI_FONT};margin:2px 0 4px;color:#ff8aa0">たおれた…</div>
        <div style="font-size:14px;margin-bottom:8px">${team ? '仲間が 起こして くれるかも<small style="display:block;font-size:11px;color:#c8bcd8">みんな 倒れたら 60秒で ワールドへ</small>' : `<b style="color:#ffd23a;font-size:20px">${sec}</b> 秒で ワールドへ もどる`}</div>
        ${leaf > 0 ? `<button class="dLeaf" style="${B};background:#7aff9a;color:#16101c">${useArtHtml('leaf', 20)} よみがえりの葉<small style="display:block;font-size:11px">のこり ${leaf}こ</small></button>` : ''}
        <button class="dGem" ${gems >= SHOP.reviveGem ? '' : 'disabled'} style="${B};background:${gems >= SHOP.reviveGem ? '#7ad8ff' : '#5a5068'};color:${gems >= SHOP.reviveGem ? '#16101c' : '#c8bcd8'}">復活　💎 ${SHOP.reviveGem}<small style="display:block;font-size:11px">${gems >= SHOP.reviveGem ? `もっている ジェム ${gems}` : 'ジェムが たりない'}</small></button>
        ${adOk ? `<button class="dAd" ${AD_OFF_ATTR} style="${B};${AD_OFF_STYLE}background:#ffd23a;color:#16101c">📺 広告を 見て 復活<small style="display:block;font-size:11px">${AD_READY ? '1日 1回' : '準備中'}</small></button>` : ''}
        <button class="dGive" style="${B};background:#2a2040;color:#fff;border-color:#ffffff60">あきらめる</button></div>`;
    }
    el.querySelector('.dOpen')?.addEventListener('click', () => {
      audio.se('tap');
      this.downHidden = false;
      el!.dataset.k = '';
    });
    el.querySelector('.dHide')?.addEventListener('click', () => {
      audio.se('tap');
      this.downHidden = true;
      el!.dataset.k = '';
    });
    el.querySelector('.dLeaf')?.addEventListener('click', () => {
      const ok = reviveLeaf(this.state);
      audio.se(ok ? 'mcHeal' : 'back');
    });
    el.querySelector('.dGem')?.addEventListener('click', () => {
      const rec = new LifeRecord(loadLife());
      if (!rec.spendGems(SHOP.reviveGem)) return audio.se('back');
      if (!reviveNow(this.state)) {
        rec.setAdv({ gems: (rec.adv.gems ?? 0) + SHOP.reviveGem });
        return audio.se('back');
      }
      audio.se('mcHeal');
    });
    el.querySelector('.dAd')?.addEventListener('click', async () => {
      if (!this.root || this.adPause || new LifeRecord(loadLife()).adReviveLeft() <= 0) return;
      audio.se('tap');
      // 広告の 間は 時間を 止める(ひとりの 時だけ)
      this.adPause = true;
      const ok = await showRewardedAd(this.root, '復活する');
      this.adPause = false;
      if (!ok) return;
      if (reviveNow(this.state)) {
        new LifeRecord(loadLife()).useAdRevive();
        audio.se('mcHeal');
      }
    });
    el.querySelector('.dGive')?.addEventListener('click', () => {
      audio.se('back');
      giveUp(this.state);
    });
  }

  /** 技を 入れかえる(冒険の 中の 4つ・ボタン。ふだんは 保存して MONZ RUMBLE と 同じ セットに する) */
  private setTechs(eq: string[]): void {
    if (rpgTest()) this.techSet = [0, 1, 2, 3].map((i) => eq[i] || '');
    this.applyTechs(eq);
    if (!this.devTechs) new LifeRecord(loadLife()).setTechs(eq.filter(Boolean));
    // 擬人化: キャラごとに 技の 並びを 保存(つぎも この まま)
    if (rpgTest()) {
      const rec = new LifeRecord(loadLife());
      const cur = rec.adv.inv?.[rpgSp()] ?? { bag: [], gear: {}, quick: [] };
      rec.setAdv({ inv: { ...(rec.adv.inv ?? {}), [rpgSp()]: { ...cur, techs: [0, 1, 2, 3].map((i) => eq[i] || '') } } });
    }
  }

  /** いま つけて いる お守りの スキル(なければ '') */
  private charmSkill(): string {
    return rpgTest() ? CHARM_SKILL[this.state.gear.charm?.name ?? ''] ?? '' : '';
  }

  /** 技を 冒険の 中の 4つ・ボタンに 入れる(保存は しない)。お守りの スキルは つけて いる 間だけ */
  private applyTechs(eq0: string[]): void {
    const s = this.state;
    const ok = this.charmSkill();
    const eq = eq0.map((n) => (n && isCharmSkill(n) && n !== ok ? '' : n));
    for (let i = 0; i < 4; i++) {
      const id = eq[i] || undefined;
      if ((s.techs[i] ? getTech(s.techs[i]!.id).name : undefined) === id) continue;
      s.techs[i] = advTech(id);
      s.techCd[i] = 0;
    }
    this.techNames = s.techs.map((t) => (t ? getTech(t.id).name : ''));
    this.root?.querySelectorAll<HTMLButtonElement>('.tb').forEach((b) => {
      const t = s.techs[Number(b.dataset.i)];
      b.disabled = !t;
      b.classList.toggle('sup', !!t && SELF_KINDS.has(t.kind));
      b.classList.toggle('summon', !!t && !!RPG_SPECIAL[getTech(t.id).name]?.minion);
      b.title = advTechName(this.techNames[Number(b.dataset.i)]);
    });
  }

  private finish(): void {
    this.done = true;
    const s = this.state;
    this.grantEarned();
    // 擬人化の 冒険: 負けたら ワールド(アジトの 地図)へ もどる(2026-12-01 企画者)
    if (rpgTest() && s.result === 'lose') {
      if (this.netRun && curRoom()?.isHost) curRoom()!.send({ t: 'end' });
      advRun.net = undefined;
      this.root?.querySelector('.downUi')?.remove();
      this.saveInv();
      this.message('BACK TO WORLD');
      audio.se('back');
      advPlace.kind = 'hideout';
      advPlace.from = 'npc';
      advPlace.openMap = true;
      advRun.floor = 1;
      advRun.carry = null;
      window.setTimeout(() => this.scene.restart(), 1400);
      return;
    }
    // オンライン(ホスト): クリアしたら みんなで 次の ステージへ(少し 見せて から)
    const room = curRoom();
    if (this.netRun && room?.isHost && s.result === 'clear') {
      const next = advRun.floor % ALLEY_TOP !== 0 || advRun.floor < OPEN_TOP ? advRun.floor + 1 : advRun.floor - ALLEY_TOP + 1;
      const seed = (Date.now() ^ (Math.random() * 1e9)) >>> 0;
      const n = room.members.size;
      if ((rec0().adv.reach ?? 0) < advRun.floor && advRun.floor % 5 === 0) rec0().setAdv({ reach: advRun.floor });
      this.message(`STAGE ${advRun.floor} CLEAR`);
      audio.se('cheer');
      window.setTimeout(() => {
        room.send({ t: 'go', f: next, seed, n });
        this.netGo(next, seed, n);
      }, 1800);
      return;
    }
    // ボスの 階を クリア: 次から その 先の 階を えらべる(中ボス 5階 → 6階から・ボス 10階 → 11階から)
    // 2026-12-03 企画者「クリア扱いに なるのは ホストだけ」(仲間は ここに 来ない = ワープは ホストの 合図)
    if (rpgTest() && s.result === 'clear' && advRun.floor % 5 === 0) {
      const rec = new LifeRecord(loadLife());
      if ((rec.adv.reach ?? 0) < advRun.floor) rec.setAdv({ reach: advRun.floor });
    }
    this.saveInv();
    // 2026-12-17 企画者「エンディング: 倒して 城を 出る 時」→ ステージ50 を ひとりで クリアした はじめの 1回(ワープに 入った 時)。おわったら 街へ
    if (rpgTest() && s.result === 'clear' && advRun.floor === ENDING_STAGE && !this.netRun && !loadLife().adv?.ending) {
      audio.se('cheer');
      window.setTimeout(() => this.playEnding(), 900);
      return;
    }
    const res = this.root!.querySelector('.result') as HTMLElement;
    res.classList.toggle('lose', s.result === 'lose');
    (res.querySelector('h1') as HTMLElement).textContent = s.result === 'clear' ? (advRun.floor === ALLEY_TOP ? '路地裏 CLEAR' : advRun.floor === ALLEY_TOP * 2 ? '広場 CLEAR' : `STAGE ${advRun.floor} CLEAR`) : 'LOSE';
    (res.querySelector('.again') as HTMLElement).textContent = s.result === 'clear' ? (advRun.floor % ALLEY_TOP !== 0 || advRun.floor < OPEN_TOP ? `ステージ ${advRun.floor + 1}へ ▶` : `ステージ ${advRun.floor - ALLEY_TOP + 1}から`) : 'もう一度';
    // 2026-12-02 企画者「ややこしい から 入れないで いい」→ クリア画面の EXP・コインの 合計は 出さない(倒した 時に もう 入って いる)
    window.setTimeout(() => (res.style.display = 'flex'), 700);
    audio.se(s.result === 'clear' ? 'cheer' : 'back');
  }

  /** エンディング → 街へ(確認用の ボタンからも) */
  private playEnding(): void {
    // 2026-12-17 企画者「エンディングの BGM」(街へ もどると 街の 曲)
    audio.playBgm('adventureEnd');
    showEnding(this.root!, () => {
      new LifeRecord(loadLife()).setAdv({ ending: true });
      advPlace.kind = 'town';
      advRun.floor = 1;
      advRun.carry = null;
      this.scene.restart();
    });
  }

  /** 倒した 敵で もらった ごほうびを 受け取る(1回 だけ)。2026-11-30 企画者「クリアしたら じゃなくて 雑魚キャラに コインと 経験値」→ 途中で もどっても もらえる */
  private grantEarned(): { exp: number; coins: number } {
    // 2026-12-02 倒した 時に もう 受け取って いる(ここでは 合計を 見せる だけ)
    void this.granted;
    this.granted = true;
    return adventureReward(this.state);
  }
  /** この 冒険の 番号(ごほうびを 2回 受け取らない ため)と 受け取った 回数 */
  private runKey = `${Date.now()}`;
  private rewardN = 0;

  private leave(): void {
    // オンライン(ホスト): ダンジョンを 出たら みんなも 出る
    if (this.netRun && curRoom()?.isHost) curRoom()!.send({ t: 'end' });
    advRun.net = undefined;
    if (this.state) this.grantEarned();
    audio.se('back');
    // 擬人化の 冒険: ダンジョン・建物の 中 → 街へ。街 → お世話の 画面へ
    if (rpgTest() && advPlace.kind !== 'town') {
      this.saveInv();
      const from = advPlace.kind === 'shop' ? 'shop' : 'hideout';
      advPlace.kind = 'town';
      advPlace.from = from;
      advRun.floor = 1;
      advRun.carry = null;
      this.scene.restart();
      return;
    }
    advRun.floor = 1;
    advRun.carry = null;
    // 2026-12-03 企画者「オンラインは 冒険だけで 良い(重く なるから)」→ 冒険から 出たら 部屋も ぬける
    curRoom()?.leave();
    // 確認用ページ(MONZ RUMBLE から 入った)は MONZ RUMBLE へ もどる。冒険の 確認用ページは 1階から やりなおし
    const start = (window as { __MONZ_START?: string }).__MONZ_START;
    if (start === 'Adventure') this.scene.restart();
    else this.scene.start(isPreview() ? 'RumbleMode' : 'Home');
  }

  private cleanup(): void {
    this.netOff?.();
    this.netOff = undefined;
    this.netRoom = null;
    this.friends.clear();
    this.netFx = [];
    this.netVis.clear();
    this.boxSeen.clear();
    this.mobSent.clear();
    this.fullT = 0;
    this.dropSeen = new Set();
    this.saveInv();
    this.keys?.stop();
    this.keys = undefined;
    this.keyTech = null;
    window.removeEventListener('resize', this.onResize);
    window.clearTimeout(this.msgT);
    this.view?.dispose();
    this.view = undefined;
    this.root?.remove();
    this.root = undefined;
  }
}
