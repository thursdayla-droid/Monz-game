/**
 * 冒険の 街の 画面(2026-11-30 企画者「はじめの ストーリー・街・アジト・装備屋・ガチャ」)。
 * Phaser では なく HTML で 冒険の 画面の 上に 重ねる。中身(品ぞろえ・ガチャ)は core/adventure/shop
 */
import { audio } from '../audio/engine';
import { AD_GEMS } from '../core/adReward';
import { AD_OFF_ATTR, AD_OFF_STYLE, AD_READY } from '../net/ads';
import { RANKS, SLOT_NAMES, USE_ITEMS, BAG_LIMIT, gearPlus, addToBag, itemCount, takeFromBag, sortItems, type AdvItem } from '../core/adventure/sim';
import { buyItem, gachaPullMany, sellPrice, SHOP, shopStock, type ShopItem, type StallItem } from '../core/adventure/shop';
import { RANK_HEX } from '../render/dungeonView';
import { assetUrl } from '../assetUrl';
import { gearArt, gearDesc } from '../core/rpg/gearInfo';
import { ALL_GACHA, ALL_WEAPONS, BODY_LIST, CHARM_LIST, weaponRole, HEAD_LIST, WEAPON_LIST, ROLE_PICKS, ROLE_OF, START_WEAPON, GEAR_ICON } from '../core/rpg/roles';
import { UI_FONT } from '../ui/paint';
import { useArtHtml } from './advIcons';
import { curRoom, newCode, NET_ERROR_TEXT, OnlineRoom, ROOM_MAX, setRoom } from '../net/online';
import { mountInvite } from '../ui/friendUi';

export const TOWN_CSS = `
.adv .ov{position:absolute;inset:0;z-index:20;display:flex;align-items:center;justify-content:center;background:#0b0712c8;font-family:${UI_FONT}}
.adv .ov .pn{background:#1e1430;border:3px solid #ffd23a;border-radius:18px;padding:16px 18px;min-width:min(520px,86vw);max-width:92vw;max-height:84vh;overflow:auto;color:#fff;box-shadow:0 8px 0 #0b0712}
.adv .ov h2{margin:0 0 10px;font-size:22px;color:#ffd23a;display:flex;justify-content:space-between;align-items:center;gap:10px}
.adv .ov .say{font-size:19px;font-weight:900;margin:4px 0 12px;line-height:1.5}
.adv .ov .ncode{font:900 34px ${UI_FONT};letter-spacing:6px;text-align:center;color:#ffd23a;margin:2px 0 6px}
.adv .ov .npad{display:grid;grid-template-columns:repeat(10,1fr);gap:6px}
.adv .ov .npad button{grid-column:span 2;font:900 20px ${UI_FONT};padding:7px 0;border-radius:12px;border:3px solid #16101c;background:#fff;color:#16101c;box-shadow:0 3px 0 #16101c}
.adv .ov .npad button.wide{grid-column:span 5}
.adv .ov .npad button.go{background:#ffd23a}
.adv .ov .npad button:disabled{opacity:.4}
.adv .ov .bt{display:block;width:100%;margin:8px 0;font:900 18px ${UI_FONT};padding:11px 14px;border-radius:12px;border:3px solid #16101c;background:#ffd23a;color:#16101c;box-shadow:0 4px 0 #16101c;text-align:left}
.adv .ov .bt[disabled]{background:#5a5068;color:#c8bcd8}
.adv .ov .bt small{display:block;font-size:12px;font-weight:700;opacity:.85}
.adv .ov .tabs{display:flex;gap:6px;margin-bottom:8px}
.adv .ov .tabs button{flex:1;font:900 15px ${UI_FONT};padding:7px;border-radius:10px;border:2px solid #ffffff50;background:#2a2040;color:#fff}
.adv .ov .tabs button.on{background:#ffd23a;color:#16101c;border-color:#16101c}
.adv .ov .row{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px 6px;border-bottom:1px solid #ffffff22;font-weight:900}
.adv .ov .row button,.adv .ov .sellbar button{font:900 15px ${UI_FONT};padding:6px 14px;border-radius:10px;border:2px solid #16101c;background:#ffd23a;color:#16101c}
.adv .ov .row button[disabled],.adv .ov .sellbar button[disabled]{background:#5a5068;color:#c8bcd8}
/* 買う 欄(2026-12-06 企画者「数字の とことか 個数 買っても ずれない ように。全部 バランス よく」→ 数・値段・買う の はばを 決める) */
.adv .ov .buy{display:flex;align-items:center;gap:6px;flex:none;white-space:nowrap}
.adv .ov .buy .qg{display:inline-flex;align-items:center;gap:4px}
.adv .ov .buy .qg button{width:2.5em;padding:4px 0;background:#3a2a6a;color:#fff}
.adv .ov .buy .qg button.q10{width:3.2em}
.adv .ov .buy .qg b{display:inline-block;width:2.2em;text-align:center;font-variant-numeric:tabular-nums}
.adv .ov .buy .pr{display:inline-block;width:6.6em;text-align:right;font-variant-numeric:tabular-nums}
.adv .ov .buy .by{width:4.6em;padding-left:0;padding-right:0}
.adv .ov .close{float:right;font:900 15px ${UI_FONT};padding:5px 12px;border-radius:10px;border:2px solid #ffffff80;background:#2a2040;color:#fff}
.adv .tour{position:absolute;inset:0;z-index:29}
.adv .tour .cap{position:absolute;left:50%;bottom:6%;transform:translateX(-50%);width:min(620px,86vw);background:#16101cee;border:3px solid #ffd23a;border-radius:14px;padding:12px 18px;color:#fff;font:900 min(22px,5vh) ${UI_FONT};text-align:center;line-height:1.5}
.adv .tour .cap small{display:block;font-size:12px;color:#c8bcd8;margin-top:4px}
.adv .story{position:absolute;inset:0;z-index:30;background:#000;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#fff;font:900 min(34px,6vh) ${UI_FONT};text-align:center;gap:14px}
.adv .story small{font-size:14px;color:#8a809a}
.adv .story .art{font-size:min(110px,22vh)}
.adv .jobsel{position:absolute;inset:0;z-index:31;background:#050308;color:#fff;font-family:${UI_FONT};display:flex;flex-direction:column;align-items:center;padding:calc(env(safe-area-inset-top) + 18px) 14px calc(env(safe-area-inset-bottom) + 14px);gap:10px;overflow:auto}
.adv .jobsel h2{margin:0;font-size:min(26px,5vh);color:#ffd23a;text-align:center}
.adv .jobsel .sub{font-size:14px;color:#a89cb8;text-align:center;line-height:1.5}
.adv .jobsel .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(138px,1fr));gap:8px;width:min(800px,100%)}
.adv .jobsel .job{display:flex;align-items:center;gap:8px;text-align:left;font:900 16px ${UI_FONT};padding:8px 10px;border-radius:12px;border:2px solid #3a2c50;background:#150e20;color:#fff}
.adv .jobsel .job img{width:40px;height:40px;object-fit:contain;flex:0 0 40px}
.adv .jobsel .job small{display:block;font-size:11px;font-weight:700;color:#b8acc8;line-height:1.35}
.adv .jobsel .job.cur{border-color:#7ad8ff}
.adv .jobsel .job.on{border-color:#ffd23a;background:#2a1c40}
.adv .jobsel .row{display:flex;gap:10px;width:min(800px,100%)}
.adv .jobsel .row button{flex:1;font:900 18px ${UI_FONT};padding:11px;border-radius:12px;border:3px solid #16101c;background:#ffd23a;color:#16101c}
.adv .jobsel .row button.no{background:#5a5068;color:#fff}
.adv .jobsel .row button:disabled{opacity:.4}
.adv .story.pic{justify-content:flex-end;padding-bottom:calc(env(safe-area-inset-bottom) + 18px);background-size:cover;background-position:center}
.adv .story.pic>div{background:#000a;padding:8px 22px;border-radius:12px}
.adv .story.pic small{background:#000a;padding:2px 10px;border-radius:8px;color:#c8bcd8}
.adv .credits{position:absolute;inset:0;z-index:31;background:#000;overflow:hidden;color:#fff;text-align:center;font:700 18px ${UI_FONT}}
.adv .credits .roll{position:absolute;left:0;right:0;top:100%;display:flex;flex-direction:column;gap:10px;animation:advRoll var(--rt,28s) linear forwards}
.adv .credits h2{font:900 min(44px,9vh) ${UI_FONT};margin:0 0 30px;letter-spacing:4px;color:#ffd86a}
.adv .credits h3{font-size:14px;color:#9a8fb0;margin:26px 0 0;font-weight:700}
.adv .credits .tbc{margin-top:60px;font:900 min(30px,6vh) ${UI_FONT};color:#ff6a5a;letter-spacing:3px}
.adv .credits small{position:absolute;right:14px;bottom:calc(env(safe-area-inset-bottom) + 10px);font-size:12px;color:#6a6080}
@keyframes advRoll{to{transform:translateY(calc(-100% - 100vh))}}
.adv .act{position:absolute;z-index:6;right:calc(env(safe-area-inset-right) + 30px);bottom:calc(env(safe-area-inset-bottom) + 40px);font:900 22px ${UI_FONT};padding:16px 26px;border-radius:18px;border:4px solid #16101c;background:#ffd23a;color:#16101c;box-shadow:0 6px 0 #16101c;display:none}
/* 2026-12-01 企画者「コインと ジェムは 右上の 邪魔に ならない ところ 表示で いい」 */
.adv .wallet{position:absolute;z-index:6;right:calc(env(safe-area-inset-right) + 12px);top:calc(env(safe-area-inset-top) + 8px);font:900 14px ${UI_FONT};color:#fff;background:#16101ccc;border:2px solid #ffffff50;border-radius:12px;padding:5px 12px;display:flex;gap:12px;align-items:center;pointer-events:none}
.adv .walletDev{position:absolute;z-index:6;left:calc(env(safe-area-inset-left) + 12px);bottom:calc(env(safe-area-inset-bottom) + 12px);display:flex;gap:8px}
.adv .adGem{position:absolute;z-index:6;right:calc(env(safe-area-inset-right) + 12px);top:calc(env(safe-area-inset-top) + 52px)}
/* 2026-12-08 企画者「広告の ボタンだけ コインの 枠の 右下で いい」 */
@media (max-width:720px){.adv .wallet{font-size:13px;gap:8px;padding:4px 9px}}
.adv .walletDev button,.adv .adGem{font:900 13px ${UI_FONT};padding:3px 8px;border-radius:8px;border:2px solid #16101c;background:#7ad8ff;color:#16101c}
.adv.inplace .atk,.adv.inplace .tb,.adv.inplace .ib,.adv.inplace .goal{display:none!important}
.adv .gpo{position:absolute;inset:0;z-index:20;background:radial-gradient(circle at 50% 40%,#3a2a5a,#0b0712 75%);display:flex;align-items:center;justify-content:center;gap:2.5vw;font-family:${UI_FONT};color:#fff}
.adv .gp{position:relative;height:min(380px,82vh);aspect-ratio:560/960;flex:none;container-type:inline-size}
.adv .gp .mach{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;pointer-events:none}
.adv .gp .globe{position:absolute;left:10%;width:80%;top:15%;height:40%;border-radius:50% 50% 46% 46%/52% 52% 48% 48%;overflow:hidden}
.adv .gp .globe::after{content:'';position:absolute;inset:0;background:radial-gradient(circle at 30% 22%,#ffffff70,#ffffff00 30%),linear-gradient(#bff6f640,#bff6f620)}
.adv .gp .globe i{position:absolute;width:24%;aspect-ratio:1;background:center/contain no-repeat}
.adv .gp.spin .globe i{animation:gpJig .18s linear infinite alternate}
@keyframes gpJig{from{transform:translate(-3px,2px) rotate(-12deg)}to{transform:translate(3px,-2px) rotate(12deg)}}
.adv .gp .lab{position:absolute;left:31.6%;width:36.6%;top:62.8%;height:5.2%;display:flex;align-items:center;justify-content:center;font:900 6.4cqw ${UI_FONT};color:#3a2410;white-space:nowrap}
.adv .gp .knob{position:absolute;left:49.8%;top:76.6%;width:27%;aspect-ratio:1;margin-left:-13.5%;margin-top:-13.5%;background:url('${assetUrl('assets/adventure/town_gacha_handle.webp')}') center/contain no-repeat;transition:transform .9s cubic-bezier(.5,0,.3,1)}
.adv .gcap{position:absolute;width:24%;aspect-ratio:1;left:50%;margin-left:-12%;top:calc(91% - 7%);cursor:pointer;animation:gcDrop .9s cubic-bezier(.3,0,.5,1) forwards;z-index:3}
.adv .gcap img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;pointer-events:none}
.adv .gcap .co{opacity:0;transform:scale(.6)}
.adv .gcap.open .cc{opacity:0}
.adv .gcap.open .co{animation:gcOpen .7s ease-out forwards}
@keyframes gcOpen{0%{opacity:1;transform:scale(.8)}35%{opacity:1;transform:scale(1.5)}100%{opacity:0;transform:scale(1.7) translateY(-20px)}}
@keyframes gcDrop{0%{transform:translateY(-40px) scale(.5)}50%{transform:translateY(0) scale(1)}65%{transform:translateY(-18px)}80%{transform:translateY(0)}90%{transform:translateY(-6px)}100%{transform:translateY(0)}}
.adv .gside{width:min(290px,34vw);text-align:center;max-height:96vh;overflow-y:auto}
.adv .gpick{width:min(240px,28vw);max-height:84vh;overflow:auto;background:#1e1430d0;border:3px solid #ffd23a;border-radius:14px;padding:8px 10px}
.adv .gpick h3{margin:0 0 6px;font-size:16px;color:#ffd23a;text-align:center}
.adv .gpick .pi{display:flex;gap:8px;align-items:center;padding:5px 0;border-bottom:1px solid #ffffff22;text-align:left}
.adv .gpick .pi b{font-size:13px;display:block}
.adv .gpick .pi small{font-size:10px;color:#d8cce8;line-height:1.35;display:block}
.adv .art{flex:none;display:flex;align-items:center;justify-content:center}
.adv .art img{width:100%;height:100%;object-fit:contain}
.adv .gside h2{margin:0 0 6px;color:#ffd23a;font-size:24px}
.adv .gside .say{font-size:17px;font-weight:900;min-height:52px;line-height:1.5}
.adv .gside .bt{display:block;width:100%;margin:8px 0;font:900 18px ${UI_FONT};padding:10px 14px;border-radius:12px;border:3px solid #16101c;background:#ffd23a;color:#16101c;box-shadow:0 4px 0 #16101c}
.adv .gside .bt[disabled]{background:#5a5068;color:#c8bcd8}
.adv .gside .bt small{display:block;font-size:12px}
/* 2026-12-08 企画者「武器ガチャの 文字と とじるが 見切れちゃってる」: 低い 横画面では つめる・1回と 10連を 横に */
@media (max-height:430px){.adv .gside{display:flex;flex-wrap:wrap;gap:0 4%;align-content:center}.adv .gside>*{width:100%}.adv .gside h2{font-size:18px;margin:0}.adv .gside .say{font-size:14px;min-height:0;margin:0 0 2px;line-height:1.4}.adv .gside .bt{margin:4px 0;font-size:15px;padding:5px 8px}.adv .gside .bt small{font-size:12px}.adv .gside .go1,.adv .gside .go10{width:48%}.adv .gside .gem{margin:2px 0!important}}
.adv .gprize{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%) scale(.2);opacity:0;z-index:6;background:#1e1430;border:4px solid #ffd23a;border-radius:18px;padding:14px 22px;font:900 22px ${UI_FONT};width:min(380px,70vw);text-align:center;transition:transform .45s cubic-bezier(.2,1.6,.4,1),opacity .3s}
.adv .gprize .art{width:96px;height:96px;margin:0 auto 6px;font-size:76px}
.adv .gprize p{font-size:14px;font-weight:700;color:#e8dcf8;margin:8px 0 4px;line-height:1.5}
.adv .gprize small{font-size:12px;color:#a898c0}
.adv .gprize.on{transform:translate(-50%,-50%) scale(1);opacity:1}
.adv .gprize.ten{width:min(560px,92vw);padding:12px 14px;font-size:16px}
.adv .gprize.ten .grid10{display:grid;grid-template-columns:repeat(5,1fr);gap:6px;margin:6px 0}
.adv .gprize.ten .grid10>div{background:#2a2040;border:3px solid #ffffff40;border-radius:10px;padding:4px 2px;font-size:11px;line-height:1.25}
.adv .gprize.ten .art{width:44px;height:44px;margin:0 auto 2px;font-size:34px}
.adv .gprize.S,.adv .gprize.A{box-shadow:0 0 0 6px #ffd23a55,0 0 40px 10px #ffe08a}
.adv .gstar{position:absolute;left:50%;top:50%;width:10px;height:10px;border-radius:50%;background:#fff;z-index:3;animation:gsFly .9s ease-out forwards}
@keyframes gsFly{to{transform:translate(var(--dx),var(--dy)) scale(.2);opacity:0}}
.adv .bxw{display:flex;gap:12px}
.adv .ov .srt{font:900 13px ${UI_FONT};padding:3px 12px;border-radius:9px;border:2px solid #16101c;background:#7ad8ff;color:#16101c}
.adv .bxw>div{flex:1;min-width:0}
.adv .bxw h3{margin:0 0 6px;font-size:15px;color:#ffd23a}
.adv .bxg{display:grid;grid-template-columns:repeat(6,1fr);gap:4px;max-height:42vh;overflow-y:auto}
.adv .bxc{aspect-ratio:1;border-radius:8px;border:2px solid #ffffff30;background:#ffffff10;position:relative;display:flex;align-items:center;justify-content:center;padding:0}
.adv .bxc.on{border-color:#ffffff80}
.adv .bxc b{position:absolute;right:3px;bottom:1px;font:900 12px ${UI_FONT};color:#fff;text-shadow:0 0 3px #000,0 0 3px #000}
.adv .wmap{position:absolute;inset:0;z-index:25;overflow:hidden;font-family:${UI_FONT};color:#fff}
.adv .wmap .wimg{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:max(100%,216.2dvh);aspect-ratio:1844/853;background-size:100% 100%}
.adv .wmap .sea{position:absolute;inset:0;background:radial-gradient(circle at 30% 40%,#5ac8ff,#1a6ab0 70%)}
.adv .wmap .land{position:absolute;left:6%;top:16%;width:88%;height:74%;border-radius:42% 58% 46% 54%/50% 40% 60% 50%;background:radial-gradient(circle at 40% 40%,#8ad860,#4aa040 70%,#d8c080 72%);box-shadow:0 0 0 10px #f0e0a0aa}
.adv .wmap .road{position:absolute;left:16%;top:40%;width:70%;height:30%;border-top:6px dashed #fff8;border-radius:50%}
.adv .wmap .ttl{position:absolute;left:0;right:0;top:calc(env(safe-area-inset-top) + 10px);text-align:center;font:900 26px ${UI_FONT};color:#ffd23a;text-shadow:0 3px 0 #16101c}
.adv .wmap .ttl small{display:block;font-size:13px;color:#fff}
.adv .wmap .spot{position:absolute;transform:translate(-50%,-100%);background:none;border:none;display:flex;flex-direction:column;align-items:center;gap:4px;cursor:pointer;animation:wmBob 1.2s ease-in-out infinite alternate}
.adv .wmap .spot i{width:34px;height:34px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:#ff4a7a;border:4px solid #16101c}
.adv .wmap .spot b{font:900 16px ${UI_FONT};background:#16101c;color:#ffd23a;padding:3px 10px;border-radius:9px;white-space:nowrap}
.adv .wmap .spot b small{display:block;font-size:11px;color:#fff;text-align:center}
.adv .wmap .spot.off{animation:none;cursor:default}
.adv .wmap .spot.off i{background:#8a8298}
.adv .wmap .spot.off b{color:#c8bcd8}
@keyframes wmBob{to{margin-top:-8px}}
.adv .wmap .memo{position:absolute;right:calc(env(safe-area-inset-right) + 12px);bottom:calc(env(safe-area-inset-bottom) + 10px);font-size:11px;color:#fffc;background:#0006;padding:3px 8px;border-radius:6px}
.adv .wmap .wback{position:absolute;left:calc(env(safe-area-inset-left) + 12px);top:calc(env(safe-area-inset-top) + 12px);font:900 15px ${UI_FONT};padding:6px 14px;border-radius:10px;border:2px solid #16101c;background:#ffd23a;color:#16101c}
.adv .fusuma{position:absolute;inset:0;z-index:40;pointer-events:none;display:flex}
.adv .fusuma i{flex:1;background:#f3ead2;border:8px solid #5a3a1a;transition:transform .9s ease-in}
.adv .fusuma.open i:first-child{transform:translateX(-100%)}
.adv .fusuma.open i:last-child{transform:translateX(100%)}
.adv .iinfo{position:absolute;inset:0;z-index:60;display:flex;align-items:center;justify-content:center;background:#0008}
.adv .iinfo .iib{max-width:min(440px,80vw);background:#1e1630;border:3px solid #ffd23a;border-radius:16px;padding:16px 20px;color:#fff;text-align:center;display:flex;flex-direction:column;align-items:center;gap:6px;font:700 15px ${UI_FONT}}
.adv .iinfo .nm{font:900 20px ${UI_FONT}}
.adv .iinfo .pl b{color:#7aff9a;font:900 18px ${UI_FONT}}
.adv .iinfo p{margin:0;font-size:14px;line-height:1.5}
.adv .iinfo small{color:#c8bcd8}
.adv .bxc,.adv .bag .it,.adv .grid10>div{-webkit-touch-callout:none;-webkit-user-select:none;user-select:none}
`;

/** 装備の 絵(px の 大きさ) */
export const artHtml = (slot: string, name: string | undefined, px: number): string => {
  const a = gearArt(slot, name);
  return `<span class="art" style="width:${px}px;height:${px}px;font-size:${Math.round(px * 0.78)}px">${a.img ? `<img src="${assetUrl(a.img)}" alt="">` : a.emoji}</span>`;
};

/** 物の 名前(ランクは 色つきで) */
export const itemLabel = (it: AdvItem): string =>
  it.kind === 'herb' ? USE_ITEMS[it.use ?? 'berry'].name : `${it.name ?? SLOT_NAMES[it.slot]}<b style="color:#${RANK_HEX[it.rank].toString(16).padStart(6, '0')};margin-left:6px">${it.rank}</b>`;

/**
 * 長押しで 物の くわしい 説明(2026-12-03 企画者「持ち物と 倉庫と ガチャの やつ 長押し すると 装備 見たい。その 装備と 説明と 攻撃力」)。
 * 絵・名前・ランク・説明・上がる 数字。タップで とじる
 */
export function showItemInfo(root: HTMLElement, it: AdvItem): void {
  root.querySelector('.iinfo')?.remove();
  const el = document.createElement('div');
  el.className = 'iinfo';
  const plus = gearPlus(it).map((x) => `<b>${x.label} +${x.n}</b>`).join('　');
  const art = it.kind === 'gear' ? artHtml(it.slot, it.name, 96) : `<span class="art" style="width:96px;height:96px">${useArtHtml(it.use ?? 'berry', 96)}</span>`;
  const desc = it.kind === 'gear' ? gearDesc(it.slot, it.name) : USE_ITEMS[it.use ?? 'berry'].desc;
  const kind = it.kind === 'gear' ? `<small>${SLOT_NAMES[it.slot]}${it.slot === 'weapon' && it.name ? `・${weaponRole(it.name)}` : ''}</small>` : '';
  el.innerHTML = `<div class="iib">${art}<div class="nm">${itemLabel(it)}</div>${kind}${plus ? `<div class="pl">${plus}</div>` : ''}<p>${desc}</p><small>タップで とじる</small></div>`;
  el.addEventListener('click', (e) => {
    e.stopPropagation();
    el.remove();
  });
  root.appendChild(el);
  audio.se('tap');
}

/** container の 中の selector を 長押し(0.45秒)で 説明。長押しの あとの タップは 止める */
export function holdToInfo(root: HTMLElement, container: HTMLElement, selector: string, getItem: (el: HTMLElement) => AdvItem | null | undefined): void {
  let timer = 0;
  let sx = 0;
  let sy = 0;
  let fired = false;
  const stop = () => window.clearTimeout(timer);
  container.addEventListener('pointerdown', (e) => {
    const t = (e.target as HTMLElement).closest(selector) as HTMLElement | null;
    fired = false;
    if (!t || !container.contains(t)) return;
    sx = e.clientX;
    sy = e.clientY;
    stop();
    timer = window.setTimeout(() => {
      const it = getItem(t);
      if (!it) return;
      fired = true;
      showItemInfo(root, it);
    }, 450);
  });
  container.addEventListener('pointermove', (e) => {
    if (Math.hypot(e.clientX - sx, e.clientY - sy) > 10) stop();
  });
  container.addEventListener('pointerup', stop);
  container.addEventListener('pointercancel', stop);
  container.addEventListener('contextmenu', (e) => e.preventDefault());
  // 長押しの あとの タップ(えらぶ・うつす・とじる)は しない
  container.addEventListener(
    'click',
    (e) => {
      if (!fired) return;
      fired = false;
      e.stopPropagation();
      e.preventDefault();
    },
    true,
  );
}

const panel = (root: HTMLElement, html: string): HTMLElement => {
  const ov = document.createElement('div');
  ov.className = 'ov';
  ov.innerHTML = `<div class="pn">${html}</div>`;
  root.appendChild(ov);
  return ov;
};

/**
 * はじめて 街に ついた 時の 案内(2026-12-02 企画者「装備屋・ガチャ・倉庫・アジトを 映して 説明。そのあと 街の 入口から」)。
 * 画面 ぜんたいで タップを うけて(その 間は 動けない)、見せる 場所へ カメラを 動かす
 */
export function showTour(root: HTMLElement, steps: { text: string; at: { x: number; z: number } }[], focus: (at: { x: number; z: number } | null) => void, done: () => void): void {
  const el = document.createElement('div');
  el.className = 'tour';
  root.appendChild(el);
  let i = 0;
  const show = () => {
    focus(steps[i].at);
    el.innerHTML = `<div class="cap">${steps[i].text}<small>タップで つぎへ</small></div>`;
  };
  show();
  el.addEventListener('click', () => {
    audio.se('tap');
    i++;
    if (i >= steps.length) {
      el.remove();
      focus(null);
      done();
    } else show();
  });
}

/** はじめの 話の 一枚絵で とどいた 物(ゲーム 本体用。確認用ページは 入って いる 絵で きめる) */
const INTRO_ART = new Set<string>(['assets/adventure/intro_out.webp', 'assets/adventure/intro_wake_bunk.webp', 'assets/adventure/intro_wake_klak.webp', 'assets/adventure/intro_wake_shellz.webp', 'assets/adventure/intro_wake_vybe.webp', 'assets/adventure/intro_wake_grit.webp', 'assets/adventure/intro_wake_riot.webp', 'assets/adventure/intro_wake_zipp.webp', 'assets/adventure/intro_wake_puni.webp', 'assets/adventure/intro_wake_mofu.webp', 'assets/adventure/intro_wake_crownie.webp', 'assets/adventure/intro_wake_snek.webp']);

/**
 * はじめの ストーリー(2026-12-02 企画者「最初は 暗い 中 文字だけ・次に 各キャラが 擬人化して 起きる・家から 追い出される のは 共通で ジジイが ドアから 追い出して 怒鳴ってる(キャラは 入れない)」)。
 * 一枚絵: public/assets/adventure/intro_wake_<種族>.webp・intro_out.webp(横長)。まだ ない 時は 文字と しるしの 仮
 */
export function showIntro(root: HTMLElement, name: string, done: () => void, species = ''): void {
  const has = (p: string) => {
    const m = (window as { __MONZ_ASSETS?: Record<string, string> }).__MONZ_ASSETS;
    return m ? !!m[p] : INTRO_ART.has(p);
  };
  const wake = `assets/adventure/intro_wake_${species}.webp`;
  const out = 'assets/adventure/intro_out.webp';
  const pages = [
    { art: '', text: 'おい…<br>おい 起きろ！' },
    { art: '🛏️', pic: has(wake) ? wake : '', text: `${name}は ベッドから 起きあがった`, note: has(wake) ? '' : `【仮】${name}の 一枚絵（擬人化して 起きる）` },
    { art: '🗺️', pic: has(out) ? out : '', text: 'わけが わからない まま<br>旅に 出された…' },
  ] as { art: string; pic?: string; text: string; note?: string }[];
  const el = document.createElement('div');
  el.className = 'story';
  root.appendChild(el);
  let i = 0;
  const show = () => {
    const p = pages[i];
    el.classList.toggle('pic', !!p.pic);
    el.style.backgroundImage = p.pic ? `url('${assetUrl(p.pic)}')` : '';
    el.innerHTML = `${p.art && !p.pic ? `<div class="art">${p.art}</div>` : ''}<div>${p.text}</div>${p.note ? `<small>${p.note}</small>` : ''}<small>タップで つぎへ</small>`;
  };
  show();
  el.addEventListener('click', () => {
    audio.se('tap');
    i++;
    if (i >= pages.length) {
      el.remove();
      done();
    } else show();
  });
}

/** エンディングの 一枚絵で とどいた 物(ゲーム 本体用) */
const ENDING_ART = new Set<string>([1, 2, 3, 4, 5].map((n) => `assets/adventure/ending_${n}.webp`));

/**
 * 冒険の エンディング(2026-12-17 企画者「倒して 城を 出る 時」「一枚絵＋文」「スタッフロール → 街」「エンディング 使用キャラは 入れないで いい」「続編が ありそうな 感じの 終わり方」)。
 * 一枚絵: public/assets/adventure/ending_1〜5.webp(横長)。まだ ない 時は 文字と しるしの 仮。文は ぜんぶ【仮】
 */
export function showEnding(root: HTMLElement, done: () => void): void {
  const has = (p: string) => {
    const m = (window as { __MONZ_ASSETS?: Record<string, string> }).__MONZ_ASSETS;
    return m ? !!m[p] : ENDING_ART.has(p);
  };
  const art = (n: number) => `assets/adventure/ending_${n}.webp`;
  // 2026-12-18 企画者「5枚 もっと 話 長くして。短すぎる」→ 1枚の 絵で 文を いくつか(タップで 次の 文)。文は ぜんぶ【仮】
  const page = (n: number, mark: string, texts: string[]) => texts.map((text) => ({ art: mark, pic: has(art(n)) ? art(n) : '', text }));
  const before = [
    ...page(1, '🌅', [
      '魔王が たおれると、<br>城じゅうに 低い 地ひびきが ひびいた。',
      'くずれていく 回廊を かけぬけ、<br>大きな 門を くぐる。',
      '外に 出ると、<br>空の 色が かわりはじめていた。',
      '長い 長い 夜が、<br>ようやく 明けていった。',
    ]),
    ...page(2, '🎉', [
      '何日も 歩いて、<br>なつかしい 街に もどってきた。',
      '「おーい！ 帰ってきたぞー！」',
      '店の おじさんも、子どもたちも、<br>みんな 広場に かけよってくる。',
      '紙ふぶきが 舞い、<br>街じゅうが お祭りの ような さわぎに なった。',
    ]),
    ...page(3, '👴', [
      '人ごみを ぬけて 路地裏へ。<br>あの 戸口に、見おぼえの ある 顔が あった。',
      'ある朝 とつぜん たたき起こして、<br>旅に 追いだした あの じいさんだ。',
      '「…ふん。やっと 帰って きたか。」',
      '「おまえなら やれると 思って おったわい。」',
      '「…よく やったな。」<br>じいさんは 照れくさそうに そっぽを むいた。',
    ]),
    ...page(4, '🛏️', [
      'その夜は ひさしぶりに、<br>自分の ベッドで ぐっすり ねむった。',
      '朝。<br>窓から やわらかい 光が さしこむ。',
      'かべには ボロボロの 剣と 盾、<br>そして 旅の 袋。',
      'わけも わからず 始まった 旅は、<br>こうして 終わった。',
      '……はずだった。',
    ]),
  ];
  // スタッフロールの あと: 続きが ありそうな 終わり方
  const after = [
    ...page(5, '👑', [
      'だれも いなくなった 魔王の 城。',
      '月の 光が さしこむ 玉座の 間で、<br>われた 王冠が かすかに ふるえた。',
      '割れ目から、<br>赤い 光が ゆっくりと もれだしていく…',
      '……そして、光は ふっと 消えた。',
    ]),
  ];
  const run = (pages: { art: string; pic: string; text: string }[], next: () => void) => {
    const el = document.createElement('div');
    el.className = 'story';
    root.appendChild(el);
    let i = 0;
    const show = () => {
      const p = pages[i];
      el.classList.toggle('pic', !!p.pic);
      el.style.backgroundImage = p.pic ? `url('${assetUrl(p.pic)}')` : '';
      el.innerHTML = `${p.art && !p.pic ? `<div class="art">${p.art}</div>` : ''}<div>${p.text}</div><small>タップで つぎへ</small>`;
    };
    show();
    el.addEventListener('click', () => {
      audio.se('tap');
      i++;
      if (i >= pages.length) {
        el.remove();
        next();
      } else show();
    });
  };
  const roll = (next: () => void) => {
    const el = document.createElement('div');
    el.className = 'credits';
    // 2026-12-17 企画者「企画、絵は Shinji.K で」。遊んだ キャラは 出さない
    const rows: [string, string[]][] = [
      ['企画', ['Shinji.K']],
      ['絵', ['Shinji.K']],
    ];
    el.innerHTML = `<div class="roll"><h2>MONZ</h2>${rows.map(([h, n]) => `${h ? `<h3>${h}</h3>` : '<h3>&nbsp;</h3>'}${n.map((x) => `<div>${x}</div>`).join('')}`).join('')}<div class="tbc">THANK YOU FOR PLAYING</div></div><small>タップで はやく</small>`;
    root.appendChild(el);
    const r = el.querySelector('.roll') as HTMLElement;
    let fin = false;
    const end = () => {
      if (fin) return;
      fin = true;
      el.remove();
      next();
    };
    r.addEventListener('animationend', end);
    let fast = false;
    el.addEventListener('click', () => {
      // 1回めは はやく・2回めで とばす
      if (fast) return end();
      fast = true;
      audio.se('tap');
      for (const a of r.getAnimations()) a.playbackRate = 4;
    });
  };
  run(before, () =>
    roll(() =>
      run(after, () => {
        // さいごに「THE END…?」(2026-12-18 企画者「まだ 終わりでは ない って 言わないで。意味深に 続きが あるかも みたいな」)
        const el = document.createElement('div');
        el.className = 'story';
        el.innerHTML = '<div style="letter-spacing:3px">THE END<span style="color:#ff6a5a">…?</span></div><small>タップで 街へ</small>';
        root.appendChild(el);
        el.addEventListener('click', () => {
          audio.se('tap');
          el.remove();
          done();
        });
      }),
    ),
  );
}

/**
 * ロール(職業)を えらぶ 暗い 画面(2026-12-05 企画者「一番 最初に 冒険 入った 時、3枚絵が おわった 後、暗い 画面で 職業を 選ぶ」)。
 * cur = 今の ロール(手形で 変える 時)。onCancel が ない 時は とじられない(はじめの 1回)
 */
export function showRoleSelect(root: HTMLElement, pick: (sp: string) => void, opt: { cur?: string; onCancel?: () => void } = {}): void {
  const el = document.createElement('div');
  el.className = 'jobsel';
  root.appendChild(el);
  let sel = '';
  const draw = () => {
    const r = ROLE_PICKS.find((x) => x.sp === sel);
    el.innerHTML = `<h2>${opt.cur ? '職業を 変える' : '職業を えらぼう'}</h2>
      <div class="sub">${opt.cur ? '今の 職業の 武器は 使えなく なるよ' : 'えらんだ 職業の 武器と 技を 覚えるよ'}</div>
      <div class="grid">${ROLE_PICKS.map((x) => {
        const w = START_WEAPON[ROLE_OF[x.sp] ?? '拳闘士'];
        const ic = GEAR_ICON[w];
        return `<button class="job${x.sp === sel ? ' on' : ''}${x.sp === opt.cur ? ' cur' : ''}" data-sp="${x.sp}">${ic ? `<img src="${assetUrl(ic)}" alt="">` : ''}<span>${x.name}${x.sp === opt.cur ? '（今）' : ''}<small>${x.desc}</small></span></button>`;
      }).join('')}</div>
      <div class="row">${opt.onCancel ? '<button class="no">やめる</button>' : ''}<button class="go"${!r || sel === opt.cur ? ' disabled' : ''}>${r ? `${r.name}に する` : 'えらんでね'}</button></div>`;
  };
  draw();
  el.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const job = t.closest('.job') as HTMLElement | null;
    if (job) {
      audio.se('tap');
      sel = job.dataset.sp ?? '';
      draw();
      return;
    }
    if (t.closest('.no')) {
      audio.se('tap');
      el.remove();
      opt.onCancel?.();
      return;
    }
    if (t.closest('.go') && sel && sel !== opt.cur) {
      audio.se('tap');
      el.remove();
      pick(sel);
    }
  });
}

export interface TownCtx {
  level: number;
  /** 10階の ボスを 倒した(店の 品物が 増える) */
  opened: boolean;
  /** 20 の ボスを 倒した(店の 品物が もっと 増える) */
  opened2: boolean;
  opened3?: boolean;
  /** ソウルシードを おぼえた(リンクベリーを 売る) */
  soul?: boolean;
  weapons: string[];
  special: string[];
  coins: () => number;
  gems: () => number;
  spendCoins: (n: number) => boolean;
  spendGems: (n: number) => boolean;
  /** 持ち物に 入れる(いっぱいなら false) */
  give: (it: AdvItem) => boolean;
  /** 今の 持ち物(見る だけ) */
  bag: () => AdvItem[];
  /** 持ち物から n 個 取り出す(売る 時) */
  take: (index: number, n: number) => AdvItem | null;
  /** 持ち物の 枠 */
  bagCap: () => number;
  /** 倉庫(みんなで 1つ) */
  box: () => AdvItem[];
  boxCap: () => number;
  setBox: (b: AdvItem[]) => void;
  /** 倉庫の 枠を 10 増やす */
  addBoxCap: () => void;
  /** 持ち物の 枠を 10 増やす */
  addBagCap: () => void;
  /** 持ち物を 保存 */
  saveBag: () => void;
  rng: () => number;
  refresh: () => void;
  /** 今日 あと 何回 広告で ジェムを もらえるか(2026-12-07) */
  adLeft?: () => number;
  /** 広告を 見て ジェム。もらえたら true */
  watchAd?: () => Promise<boolean>;
  /** 今日 広告で ガチャを 無料で 回せる 回数 */
  adGachaLeft?: () => number;
  /** 広告を 見せて 無料ガチャを 使う。見終わったら true */
  watchAdGacha?: () => Promise<boolean>;
}

/**
 * 海底の 商人の 露店(2026-12-04 企画者「露天を 出して、リンクベリーと 装備を 買える」)。
 * stock = その ステージの 品物(装備は 1つずつ。買うと 売り切れ)。リンクベリーは 数を えらんで 買える
 */
export function showStall(root: HTMLElement, ctx: TownCtx, stock: (StallItem | null)[]): void {
  // 数は 品物ごと(リンクベリー・きのみ・ポーション)
  const qs = stock.map(() => 1);
  const ov = panel(root, '');
  const pn = ov.querySelector('.pn') as HTMLElement;
  const draw = (msg = 'ようこそ… 海の 底まで よく 来たね。') => {
    pn.innerHTML = `<button class="close">とじる</button><h2>海底の商人</h2><div class="say">${msg}</div>
      ${stock
        .map((x, i) => {
          if (!x) return '';
          const it = x.item;
          const link = it.kind === 'herb';
          const n = link ? qs[i] : 1;
          const total = x.price * n;
          const art = it.kind === 'gear' ? artHtml(it.slot, it.name, 34) : useArtHtml(it.use ?? 'link', 28);
          const desc = it.kind === 'herb' ? `<small style="display:block;color:#c8bcd8;font-size:11px;font-weight:700">${USE_ITEMS[it.use ?? 'link'].desc}</small>` : '';
          const qBtn = (d: string, t: string) => `<button class="qn" data-i="${i}" data-d="${d}">${t}</button>`;
          const qUi = link ? `<span class="qg">${qBtn('-1', '－')}<b>${qs[i]}</b>${qBtn('1', '＋')}</span>` : '';
          return `<div class="row"><span style="display:flex;align-items:center;gap:8px">${art}<span>${itemLabel(it)}${desc}</span></span><span class="buy">${qUi}<span class="pr">${total} コイン</span><button class="by" data-i="${i}" ${ctx.coins() >= total ? '' : 'disabled'}>買う</button></span></div>`;
        })
        .join('')}
      <div style="margin-top:8px;font-weight:900">もっている コイン ${ctx.coins()}</div>`;
    pn.querySelector('.close')!.addEventListener('click', () => {
      audio.se('back');
      ov.remove();
    });
    pn.querySelectorAll<HTMLButtonElement>('.qn').forEach((b) =>
      b.addEventListener('click', () => {
        const k = Number(b.dataset.i);
        qs[k] = Math.max(1, Math.min(10, qs[k] + Number(b.dataset.d)));
        audio.se('tap');
        draw();
      }),
    );
    pn.querySelectorAll<HTMLButtonElement>('.by').forEach((b) =>
      b.addEventListener('click', () => {
        const i = Number(b.dataset.i);
        const x = stock[i];
        if (!x) return;
        const n = x.item.kind === 'herb' ? qs[i] : 1;
        const it: AdvItem = x.item.kind === 'herb' ? { ...x.item, n } : x.item;
        if (ctx.coins() < x.price * n) return;
        if (!ctx.give(it)) {
          audio.se('back');
          draw('持ち物が いっぱい みたいだね…');
          return;
        }
        ctx.spendCoins(x.price * n);
        if (x.item.kind === 'gear') stock[i] = null;
        audio.se('select');
        ctx.refresh();
        draw(`まいど… ${itemLabel(x.item)}${n > 1 ? ` ×${n}` : ''} だよ。`);
      }),
    );
  };
  draw();
}

/** 手下 1体(牧場の 画面) */
export interface RanchPet {
  kind: string;
  rare?: boolean;
  lv?: number;
  exp?: number;
}
/**
 * 牧場の 農家の おじさん(2026-12-04 企画者「話しかけると 今 スキルで 出せる モンスターを 入れ替えたり 逃したり できる」)。
 * pet = ソウルシードで 出す 手下・ranch = 牧場。逃がす 時は 2回 さわる。
 * 2026-12-06 企画者「100体まで 保管。ポケモンの ボックス みたいに」→ 牧場は 絵の ならび。さわると 下に くわしく
 */
export function showRanch(root: HTMLElement, io: { get: () => { pet: RanchPet | null; ranch: RanchPet[] }; set: (pet: RanchPet | null, ranch: RanchPet[]) => void; name: (kind: string) => string; art: (kind: string) => string | undefined; max: number }): void {
  const ov = panel(root, '');
  const pn = ov.querySelector('.pn') as HTMLElement;
  let sure = '';
  /** えらんで いる 牧場の 手下(番号) */
  let pick = -1;
  const img = (k: string, px: number) => {
    const a = io.art(k);
    return a ? `<img src="${assetUrl(a)}" style="width:${px}px;height:${px}px;object-fit:contain;pointer-events:none">` : '';
  };
  const card = (p: RanchPet | null, btns: string) => {
    if (!p) return `<div class="row" style="opacity:.6"><span>（いない）</span><span>${btns}</span></div>`;
    return `<div class="row"><span style="display:flex;align-items:center;gap:8px">${img(p.kind, 44)}<span>${io.name(p.kind)}${p.rare ? ' <b style="color:#ffd23a">★</b>' : ''}<small style="display:block;color:#c8bcd8;font-size:12px;font-weight:700">Lv.${p.lv ?? 1}</small></span></span><span style="white-space:nowrap">${btns}</span></div>`;
  };
  const bt = (cls: string, key: string, t: string, on = true) => `<button class="by ${cls}" data-k="${key}" ${on ? '' : 'disabled'} style="${sure === key && cls === 'rel' ? 'background:#ff6a6a;color:#fff' : ''}">${sure === key && cls === 'rel' ? 'もう一度 さわると 逃がす' : t}</button>`;
  // 2026-12-06 企画者(図鑑で)「欄の サイズ 違うの 嫌」「上に もどるのも 嫌」→ 牧場も 大きさを 決めて、さわっても スクロールが もどらない
  pn.style.width = 'min(880px,92vw)';
  const draw = (msg = 'おう、牧場の 手下を 入れかえるかい？') => {
    const keep = pn.scrollTop;
    const { pet, ranch } = io.get();
    if (pick >= ranch.length) pick = -1;
    const sel = pick >= 0 ? ranch[pick] : null;
    const box = ranch
      .map((r, i) => `<button class="rc" data-i="${i}" style="position:relative;aspect-ratio:1;padding:2px;border-radius:10px;border:2px solid ${i === pick ? '#ffd23a' : '#ffffff30'};background:${i === pick ? '#ffd23a33' : '#2a2040'};display:flex;align-items:center;justify-content:center">${img(r.kind, 44)}<small style="position:absolute;left:3px;bottom:1px;font-size:10px;font-weight:900;color:#fff;text-shadow:0 0 3px #000,0 0 3px #000">${r.lv ?? 1}</small>${r.rare ? '<b style="position:absolute;right:3px;top:0;color:#ffd23a;font-size:12px">★</b>' : ''}</button>`)
      .join('');
    pn.innerHTML = `<button class="close">とじる</button><h2>牧場</h2><div class="say">${msg}</div>
      <h3 style="margin:8px 0 2px">手下（ソウルシードで 出す）</h3>
      ${card(pet, pet ? `${bt('put', 'pet', '牧場へ', ranch.length < io.max)} ${bt('rel', 'pet', '逃がす')}` : '')}
      <h3 style="margin:10px 0 4px">牧場 ${ranch.length}/${io.max}</h3>
      ${ranch.length ? `<div style="min-height:66px">${sel ? card(sel, `${bt('swap', `r${pick}`, pet ? '入れかえ' : '手下に する')} ${bt('rel', `r${pick}`, '逃がす')}`) : '<div style="font-size:13px;color:#c8bcd8;padding:8px 6px">さわると えらべるよ</div>'}</div>` : ''}
      ${ranch.length ? `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(56px,1fr));gap:6px;margin-top:6px">${box}</div>` : '<div class="row" style="opacity:.6"><span>（だれも いない）</span></div>'}`;
    pn.scrollTop = keep;
    pn.querySelector('.close')!.addEventListener('click', () => {
      audio.se('back');
      ov.remove();
    });
    pn.querySelectorAll<HTMLButtonElement>('.rc').forEach((b) =>
      b.addEventListener('click', () => {
        const i = Number(b.dataset.i);
        pick = pick === i ? -1 : i;
        sure = '';
        audio.se('tap');
        const r = io.get().ranch[i];
        draw(pick >= 0 && r ? `${io.name(r.kind)} だな。どう する？` : undefined);
      }),
    );
    pn.querySelectorAll<HTMLButtonElement>('.by').forEach((b) =>
      b.addEventListener('click', () => {
        const k = b.dataset.k ?? '';
        const { pet, ranch } = io.get();
        const ri = k.startsWith('r') ? Number(k.slice(1)) : -1;
        const who = ri >= 0 ? ranch[ri] : pet;
        if (!who) return;
        const nm = io.name(who.kind);
        if (b.classList.contains('rel')) {
          if (sure !== k) {
            sure = k;
            audio.se('tap');
            draw(`${nm} を 本当に 逃がすのかい？`);
            return;
          }
          sure = '';
          if (ri >= 0) io.set(pet, ranch.filter((_, i) => i !== ri));
          else io.set(null, ranch);
          pick = -1;
          audio.se('back');
          draw(`${nm} は 元気に 帰って いったよ。`);
          return;
        }
        sure = '';
        if (b.classList.contains('put') && pet && ranch.length < io.max) {
          io.set(null, [...ranch, pet]);
          audio.se('select');
          draw(`${nm} を 牧場で あずかるよ。`);
        } else if (b.classList.contains('swap') && ri >= 0) {
          const next = ranch.slice();
          if (pet) next[ri] = pet;
          else next.splice(ri, 1);
          io.set(ranch[ri], next);
          if (!pet) pick = -1;
          audio.se('select');
          draw(`${nm} が 手下に なった。ソウルシードで 出せるよ。`);
        }
      }),
    );
  };
  draw();
}

/**
 * モンスター図鑑(2026-12-06 企画者「雑魚キャラの 図鑑。捕まえた やつが 分かる ように。説明は 意味 分からない 面白さ」)。
 * 捕まえて いない 種類は 黒い かげ と ？？？【仮】
 */
export function showDex(root: HTMLElement, io: { list: readonly { kind: string; world: number; desc: string }[]; caught: Set<string>; name: (kind: string) => string; art: (kind: string) => string | undefined }): void {
  const ov = panel(root, '');
  const pn = ov.querySelector('.pn') as HTMLElement;
  // 2026-12-06 企画者「モンスターに よって 欄の サイズ 違うの 嫌」「上に もどるのも 嫌」→ 大きさを 決める・説明は 上に 固定・ならびだけ スクロール・さわっても 動かない
  pn.style.cssText += ';width:min(880px,92vw);height:84vh;display:flex;flex-direction:column;overflow:hidden';
  let pick = -1;
  const img = (k: string, px: number, got: boolean) => {
    const a = io.art(k);
    return a ? `<img src="${assetUrl(a)}" style="width:${px}px;height:${px}px;object-fit:contain;pointer-events:none;${got ? '' : 'filter:brightness(0);opacity:.55'}">` : '';
  };
  const n = io.list.filter((d) => io.caught.has(d.kind)).length;
  let w = 0;
  const grid = io.list
    .map((d, i) => {
      const g = io.caught.has(d.kind);
      const head = d.world !== w ? `<div style="grid-column:1/-1;font-weight:900;color:#ffd23a;margin-top:4px">ワールド ${(w = d.world)}</div>` : '';
      return `${head}<button class="dc" data-i="${i}" style="position:relative;aspect-ratio:1;padding:2px;border-radius:10px;border:2px solid #ffffff30;background:#2a2040;display:flex;align-items:center;justify-content:center">${img(d.kind, 44, g)}<small style="position:absolute;left:3px;top:1px;font-size:9px;font-weight:900;color:#c8bcd8">${String(i + 1).padStart(3, '0')}</small>${g ? '<b style="position:absolute;right:3px;bottom:0;font-size:11px;color:#7dff8a;text-shadow:0 0 3px #000">✓</b>' : ''}</button>`;
    })
    .join('');
  pn.innerHTML = `<div style="flex:none"><button class="close">とじる</button><h2>モンスター図鑑</h2><div style="font-weight:900;margin:2px 0 6px">捕まえた ${n}/${io.list.length}</div></div><div class="dinfo" style="flex:none;height:96px;overflow:hidden;border-bottom:1px solid #ffffff22;margin-bottom:6px"></div><div class="dgrid" style="flex:1;min-height:0;overflow:auto;display:grid;grid-template-columns:repeat(auto-fill,minmax(56px,1fr));grid-auto-rows:max-content;gap:6px;padding:2px">${grid}</div>`;
  const info = pn.querySelector('.dinfo') as HTMLElement;
  const showInfo = () => {
    const sel = pick >= 0 ? io.list[pick] : null;
    const got = !!sel && io.caught.has(sel.kind);
    info.innerHTML = sel
      ? `<div style="display:flex;align-items:flex-start;gap:10px;font-weight:900"><span style="flex:none">${img(sel.kind, 84, got)}</span><span style="flex:1;text-align:left"><b style="font-size:17px">No.${String(pick + 1).padStart(3, '0')} ${got ? io.name(sel.kind) : '？？？'}</b><small style="display:block;color:#c8bcd8;font-size:13px;font-weight:700;line-height:1.5;margin-top:3px">${got ? sel.desc : 'まだ 捕まえて いない。'}</small></span></div>`
      : '<div style="font-size:13px;color:#c8bcd8;font-weight:900">さわると 説明が 見られるよ</div>';
    pn.querySelectorAll<HTMLElement>('.dc').forEach((b) => {
      const on = Number(b.dataset.i) === pick;
      b.style.borderColor = on ? '#ffd23a' : '#ffffff30';
      b.style.background = on ? '#ffd23a33' : '#2a2040';
    });
  };
  showInfo();
  pn.querySelector('.close')!.addEventListener('click', () => {
    audio.se('back');
    ov.remove();
  });
  pn.querySelectorAll<HTMLButtonElement>('.dc').forEach((b) =>
    b.addEventListener('click', () => {
      const i = Number(b.dataset.i);
      pick = pick === i ? -1 : i;
      audio.se('tap');
      showInfo();
    }),
  );
}

/** 装備屋(カウンターの 店の 人に 話す) */
export function showShop(root: HTMLElement, ctx: TownCtx): void {
  let tab: 'weapon' | 'armor' | 'use' | 'sell' = 'weapon';
  // 売る 前の 確かめ(装備は 2回 さわる)
  let ask: number | null = null;
  // 2026-12-02 企画者「ショップは アイテム まとめて 買える・売る 時も いろいろ まとめて 売れる」
  /** 道具を 買う 数(品物の 番号 → 数) */
  const qty = new Map<number, number>();
  /** まとめて 売る ために えらんだ 持ち物(番号)。消費アイテムは 重なって いる 数 ぜんぶ */
  const sel = new Set<number>();
  let askAll = false;
  const ov = panel(root, '');
  const pn = ov.querySelector('.pn') as HTMLElement;
  const name = (x: ShopItem) => (x.kind === 'weapon' ? x.name : x.kind === 'armor' ? x.name ?? SLOT_NAMES[x.slot] : USE_ITEMS[x.use].name);
  // 2026-12-02 企画者「ランクは 買って からの お楽しみ も やめて」
  const draw = (msg = 'いらっしゃい！') => {
    const items = tab === 'sell' ? [] : shopStock(ctx.level, ctx.weapons, ctx.opened, ctx.opened2, !!ctx.opened3, !!ctx.soul).filter((x) => x.kind === tab);
    const bag = ctx.bag();
    // 2026-12-01 企画者「装備屋で 売っている 装備は ランクは D〜B 表示で いい」
    const sellRows = bag.length
      ? bag
          .map((it, i) => {
            const n = itemCount(it);
            const p = sellPrice(it);
            const btn = p <= 0 ? '<small style="color:#c8bcd8">売れない</small>' : ask === i ? `<button class="sl" data-i="${i}" data-n="1" style="background:#ff4a5a;color:#fff">本当に 売る</button>` : `<button class="sl" data-i="${i}" data-n="1">${n > 1 ? '1こ ' : ''}売る</button>${n > 1 ? ` <button class="sl" data-i="${i}" data-n="${n}">ぜんぶ</button>` : ''}`;
            const on = sel.has(i);
            const pick = p > 0 ? `<button class="pk" data-i="${i}" style="min-width:34px;padding:4px 8px;${on ? 'background:#ffd23a;color:#16101c' : 'background:#2a2040;color:#fff;border-color:#ffffff60'}">${on ? '✓' : '□'}</button> ` : '';
            const art = it.kind === 'gear' ? artHtml(it.slot, it.name, 30) : useArtHtml(it.use ?? 'berry', 26);
            return `<div class="row" style="${on ? 'background:#ffd23a22' : ''}"><span style="display:flex;align-items:center;gap:6px">${pick}${art}<span>${itemLabel(it)}${n > 1 ? ` ×${n}` : ''}</span></span><span class="buy"><span class="pr">${p > 0 ? `${p} コイン` : ''}</span><span style="display:inline-flex;gap:4px;width:9.4em">${btn}</span></span></div>`;
          })
          .join('')
      : '<div class="say" style="font-size:15px;color:#c8bcd8">売れる 物が ない。（そうびして いる 物は はずして から）</div>';
    // えらんだ 物の 合計
    const selSum = [...sel].reduce((a, i) => (bag[i] ? a + sellPrice(bag[i]) * itemCount(bag[i]) : a), 0);
    const sellAll = tab === 'sell' && bag.length ? `<div class="sellbar" style="display:flex;gap:8px;align-items:center;margin:4px 0 6px;flex-wrap:wrap"><button class="pkAll" style="background:#2a2040;color:#fff;border-color:#ffffff60">${sel.size ? 'えらぶのを やめる' : 'ぜんぶ えらぶ'}</button><button class="slAll" ${sel.size ? '' : 'disabled'} style="${askAll ? 'background:#ff4a5a;color:#fff' : ''}">${askAll ? '本当に 売る' : 'えらんだ 物を 売る'}（${sel.size}こ・${selSum} コイン）</button></div>` : '';
    // 2026-12-07 企画者「武器屋の ボタン じゃま。とじるの 左に じゃまに ならない ように」
    const adBtn = ctx.adLeft && ctx.adLeft() > 0 ? `<button class="close adw" ${AD_OFF_ATTR} style="margin-right:6px;${AD_OFF_STYLE}background:#7ad8ff;color:#16101c;border-color:#16101c">📺 💎${AD_GEMS}</button>` : '';
    pn.innerHTML = `<button class="close">とじる</button>${adBtn}<h2>装備屋</h2><div class="say">${msg}</div>
      <div class="tabs"><button data-t="weapon" class="${tab === 'weapon' ? 'on' : ''}">武器</button><button data-t="armor" class="${tab === 'armor' ? 'on' : ''}">防具</button><button data-t="use" class="${tab === 'use' ? 'on' : ''}">道具</button><button data-t="sell" class="${tab === 'sell' ? 'on' : ''}" style="${tab === 'sell' ? '' : 'border-color:#7ad8ff;color:#7ad8ff'}">売る</button></div>
      ${tab === 'sell' ? sellAll + sellRows : items.map((x, i) => {
        const gem = x.kind === 'use' && x.gem;
        const can = gem ? ctx.gems() >= x.price : ctx.coins() >= x.price;
        const desc = x.kind === 'use' ? `<small style="display:block;color:#c8bcd8;font-size:11px;font-weight:700">${USE_ITEMS[x.use].desc}</small>` : ' <small style="color:#c8bcd8">ランク D</small>';
        // 道具は 数を えらんで まとめて 買う
        const q = qty.get(i) ?? 1;
        const qBtn = (d: string, t: string) => `<button class="qn${d === '10' ? ' q10' : ''}" data-i="${i}" data-d="${d}">${t}</button>`;
        const qUi = x.kind === 'use' ? `<span class="qg">${qBtn('-1', '－')}<b>${q}</b>${qBtn('1', '＋')}${qBtn('10', '+10')}</span>` : '';
        const total = x.price * (x.kind === 'use' ? q : 1);
        const can2 = gem ? ctx.gems() >= total : ctx.coins() >= total;
        // 2026-12-02 企画者「ショップ 武器・装備 イメージ 画像 出して」
        const art = x.kind === 'use' ? useArtHtml(x.use, 28) : artHtml(x.kind === 'weapon' ? 'weapon' : x.slot, x.name, 34);
        return `<div class="row"><span style="display:flex;align-items:center;gap:8px">${art}<span>${name(x)}${desc}</span></span><span class="buy">${qUi}<span class="pr">${gem ? `💎 ${total}` : `${total} コイン`}</span><button class="by" data-i="${i}" ${can && can2 ? '' : 'disabled'}>買う</button></span></div>`;
      }).join('')}
      <div style="margin-top:8px;font-weight:900">もっている コイン ${ctx.coins()}</div>`;
    pn.querySelector('.close')!.addEventListener('click', () => {
      audio.se('back');
      ov.remove();
    });
    pn.querySelector('.adw')?.addEventListener('click', async () => {
      const got = await ctx.watchAd?.();
      if (!ov.isConnected) return;
      draw(got ? `💎 ${AD_GEMS} もらった！` : undefined);
    });
    pn.querySelectorAll<HTMLButtonElement>('.tabs button').forEach((b) =>
      b.addEventListener('click', () => {
        tab = b.dataset.t as typeof tab;
        ask = null;
        sel.clear();
        askAll = false;
        draw(tab === 'sell' ? 'いらない 物が あれば 買い取るぜ。' : undefined);
      }),
    );
    pn.querySelectorAll<HTMLButtonElement>('.row .sl').forEach((b) =>
      b.addEventListener('click', () => {
        const i = Number(b.dataset.i);
        const it = ctx.bag()[i];
        if (!it) return;
        // 装備は もう一度 さわって 売る(まちがい 防止)
        if (it.kind === 'gear' && ask !== i) {
          ask = i;
          audio.se('tap');
          draw('それを 売るのか？');
          return;
        }
        ask = null;
        sel.clear();
        askAll = false;
        const got = ctx.take(i, Number(b.dataset.n));
        if (!got) return;
        const coins = sellPrice(got) * itemCount(got);
        ctx.spendCoins(-coins);
        audio.se('select');
        ctx.refresh();
        draw(`まいど！ ${itemLabel(got)}${itemCount(got) > 1 ? ` ×${itemCount(got)}` : ''} を ${coins} コインで 買い取った。`);
      }),
    );
    // まとめて 売る: えらぶ・ぜんぶ えらぶ・売る(装備が 入って いる 時は もう一度 さわる)
    pn.querySelectorAll<HTMLButtonElement>('.row .pk').forEach((b) =>
      b.addEventListener('click', () => {
        const i = Number(b.dataset.i);
        if (sel.has(i)) sel.delete(i);
        else sel.add(i);
        askAll = false;
        audio.se('tap');
        draw('えらんだ 物を まとめて 買い取るぜ。');
      }),
    );
    pn.querySelector('.pkAll')?.addEventListener('click', () => {
      if (sel.size) sel.clear();
      else ctx.bag().forEach((it, i) => sellPrice(it) > 0 && sel.add(i));
      askAll = false;
      audio.se('tap');
      draw('えらんだ 物を まとめて 買い取るぜ。');
    });
    pn.querySelector('.slAll')?.addEventListener('click', () => {
      const bag = ctx.bag();
      if (!sel.size) return;
      if ([...sel].some((i) => bag[i]?.kind === 'gear') && !askAll) {
        askAll = true;
        audio.se('tap');
        draw('装備も 入って いるぞ。本当に 売るのか？');
        return;
      }
      let coins = 0;
      let n = 0;
      // うしろから 取る(番号が ずれない ように)
      for (const i of [...sel].sort((a, b) => b - a)) {
        const it = ctx.bag()[i];
        if (!it || sellPrice(it) <= 0) continue;
        const got = ctx.take(i, itemCount(it));
        if (!got) continue;
        coins += sellPrice(got) * itemCount(got);
        n += itemCount(got);
      }
      sel.clear();
      askAll = false;
      ctx.spendCoins(-coins);
      audio.se('select');
      ctx.refresh();
      draw(`まいど！ ${n}こ を ${coins} コインで 買い取った。`);
    });
    // 道具の 数
    pn.querySelectorAll<HTMLButtonElement>('.row .qn').forEach((b) =>
      b.addEventListener('click', () => {
        const i = Number(b.dataset.i);
        qty.set(i, Math.max(1, Math.min(99, (qty.get(i) ?? 1) + Number(b.dataset.d))));
        audio.se('tap');
        draw();
      }),
    );
    pn.querySelectorAll<HTMLButtonElement>('.row .by').forEach((b) =>
      b.addEventListener('click', () => {
        const i = Number(b.dataset.i);
        const x = items[i];
        const want = x.kind === 'use' ? qty.get(i) ?? 1 : 1;
        // よみがえりの葉は ジェム
        const gem = x.kind === 'use' && !!x.gem;
        if (!(gem ? ctx.spendGems(x.price * want) : ctx.spendCoins(x.price * want))) return;
        let got: AdvItem | null = null;
        let n = 0;
        for (; n < want; n++) {
          const g = buyItem(ctx.rng, ctx.level, x);
          if (!ctx.give(g)) break;
          got = g;
        }
        // 持ち物に 入らなかった ぶんは 返金
        if (n < want) {
          if (gem) ctx.spendGems(-x.price * (want - n));
          else ctx.spendCoins(-x.price * (want - n));
        }
        if (!got) {
          audio.se('back');
          draw('持ち物が いっぱいだ。');
          return;
        }
        audio.se('select');
        ctx.refresh();
        qty.delete(i);
        draw(`まいど！ ${itemLabel(got)}${n > 1 ? ` ×${n}` : ''} を 手に 入れた！${n < want ? `（持ち物が いっぱいで ${want - n}こ ぶんは 返した）` : ''}`);
      }),
    );
  };
  draw();
}

/**
 * 街の 倉庫(2026-12-01 企画者「街で いらない アイテムを 入れられる 箱。枠は 30個で これも 課金して 枠を 増やせる ように」)。
 * 左 = 持ち物・右 = 倉庫。さわった 物が もう 片方へ 動く(消費アイテムは 重なる・入りきらない 分は のこる)
 */
export function showBox(root: HTMLElement, ctx: TownCtx, dev: boolean): void {
  const ov = panel(root, '');
  const pn = ov.querySelector('.pn') as HTMLElement;
  pn.style.width = 'min(860px,94vw)';
  holdToInfo(root, pn, '.bxc.on', (el) => (el.dataset.s === 'bag' ? ctx.bag() : ctx.box())[Number(el.dataset.i)]);
  const cell = (it: AdvItem | undefined, i: number, side: string) => {
    if (!it) return `<div class="bxc"></div>`;
    const a = it.kind === 'gear' ? artHtml(it.slot, it.name, 30) : `<span class="art" style="width:30px;height:30px;font-size:24px">${useArtHtml(it.use ?? 'berry', 30)}</span>`;
    const tag = it.kind === 'gear' ? `<b style="color:#${RANK_HEX[it.rank].toString(16).padStart(6, '0')}">${it.rank}</b>` : `<b>${itemCount(it)}</b>`;
    return `<button class="bxc on" data-s="${side}" data-i="${i}">${a}${tag}</button>`;
  };
  let sure: 'bag' | 'box' | null = null;
  const capBtn = (k: 'bag' | 'box', now: number) => {
    const full = now >= BAG_LIMIT;
    const gem = k === 'bag' ? SHOP.bagGem : SHOP.boxGem;
    return `<button class="bt capx" data-k="${k}" ${full ? 'disabled' : ''} style="width:auto;margin:0;font-size:15px;padding:7px 14px;${sure === k ? 'background:#ffd23a;color:#16101c' : ''}">${k === 'bag' ? '持ち物' : '倉庫'}の 枠 ＋10<small>${full ? 'いっぱい' : sure === k ? `もう一度 さわって 💎${gem}` : `💎${gem}`}</small></button>`;
  };
  const draw = (msg = 'さわった 物が となりへ うつる。') => {
    const bag = ctx.bag();
    const box = ctx.box();
    const bc = ctx.bagCap();
    const xc = ctx.boxCap();
    // 2026-12-06 企画者「持ち物も 倉庫も 下の方 押すと 一番 上に 戻るの やめて」→ 描き直しても スクロールの 場所を 残す
    const keep = [pn.scrollTop, ...[...pn.querySelectorAll<HTMLElement>('.bxg')].map((g) => g.scrollTop)];
    pn.innerHTML = `<button class="close">とじる</button><h2>倉庫</h2><div class="say" style="font-size:15px">${msg}</div>
      <div class="bxw"><div><h3 style="display:flex;align-items:center;gap:8px">もちもの ${bag.length}/${bc}<button class="srt" data-k="bag">整理</button></h3><div class="bxg">${Array.from({ length: bc }, (_, i) => cell(bag[i], i, 'bag')).join('')}</div></div>
      <div><h3 style="display:flex;align-items:center;gap:8px">倉庫 ${box.length}/${xc}<button class="srt" data-k="box">整理</button></h3><div class="bxg">${Array.from({ length: xc }, (_, i) => cell(box[i], i, 'box')).join('')}</div></div></div>
      <div style="display:flex;gap:8px;align-items:center;margin-top:8px;flex-wrap:wrap">${capBtn('bag', bc)}${capBtn('box', xc)}${dev ? `<button class="bt devx" style="width:auto;margin:0;font-size:14px;padding:7px 12px;background:#7ad8ff" ${xc >= BAG_LIMIT ? 'disabled' : ''}>倉庫 ＋10 枠<small>確認用</small></button>` : ''}</div>`;
    pn.scrollTop = keep[0] ?? 0;
    pn.querySelectorAll<HTMLElement>('.bxg').forEach((g, i) => (g.scrollTop = keep[i + 1] ?? 0));
    pn.querySelector('.close')!.addEventListener('click', () => {
      audio.se('back');
      ov.remove();
    });
    // 2026-12-06 企画者「持ち物と 倉庫 整理 ボタン 欲しい」
    pn.querySelectorAll<HTMLButtonElement>('.srt').forEach((b) =>
      b.addEventListener('click', () => {
        if (b.dataset.k === 'bag') {
          const bag = ctx.bag();
          const next = sortItems(bag);
          bag.splice(0, bag.length, ...next);
        } else ctx.setBox(sortItems(ctx.box()));
        ctx.saveBag();
        ctx.refresh();
        audio.se('select');
        draw(`${b.dataset.k === 'bag' ? '持ち物' : '倉庫'}を 整理した。`);
        // 整理した 方は 頭から 見せる
        const g = pn.querySelectorAll<HTMLElement>('.bxg')[b.dataset.k === 'bag' ? 0 : 1];
        if (g) g.scrollTop = 0;
      }),
    );
    // 2026-12-03 企画者「持ち物の 枠 10 増やすのに 100ジェム・倉庫も 100ジェム」。まちがえない ように 2回 さわって 買う
    pn.querySelectorAll<HTMLButtonElement>('.capx').forEach((b) =>
      b.addEventListener('click', () => {
        const k = b.dataset.k as 'bag' | 'box';
        const gem = k === 'bag' ? SHOP.bagGem : SHOP.boxGem;
        if (sure !== k) {
          sure = k;
          audio.se('tap');
          draw(`もう一度 さわると 💎${gem} で ${k === 'bag' ? '持ち物' : '倉庫'}の 枠が 10 ふえる。`);
          return;
        }
        sure = null;
        if (!ctx.spendGems(gem)) {
          audio.se('back');
          draw('ジェムが たりない。');
          return;
        }
        if (k === 'bag') ctx.addBagCap();
        else ctx.addBoxCap();
        ctx.refresh();
        audio.se('select');
        draw(`${k === 'bag' ? '持ち物' : '倉庫'}の 枠が 10 ふえた。`);
      }),
    );
    pn.querySelector('.devx')?.addEventListener('click', () => {
      ctx.addBoxCap();
      audio.se('select');
      draw('枠が 10 ふえた。');
    });
    pn.querySelectorAll<HTMLButtonElement>('.bxc.on').forEach((b) =>
      b.addEventListener('click', () => {
        const i = Number(b.dataset.i);
        const toBox = b.dataset.s === 'bag';
        const from = toBox ? ctx.bag() : ctx.box().map((x) => ({ ...x }));
        const to = toBox ? ctx.box().map((x) => ({ ...x })) : ctx.bag();
        const it = from[i];
        if (!it) return;
        // 職業変更手形は 倉庫に 入れられない(2026-12-05)
        if (toBox && it.kind === 'herb' && it.use === 'job') {
          audio.se('back');
          draw('職業変更手形は 倉庫に 入れられない。');
          return;
        }
        const want = itemCount(it);
        const test = to.map((x) => ({ ...x }));
        const fit = addToBag(test, { ...it }, toBox ? ctx.boxCap() : ctx.bagCap());
        if (fit === 0) {
          audio.se('back');
          draw(toBox ? '倉庫が いっぱい。' : '持ち物が いっぱい。');
          return;
        }
        const moved = takeFromBag(from, i, fit)!;
        addToBag(to, moved, toBox ? ctx.boxCap() : ctx.bagCap());
        if (toBox) ctx.setBox(to);
        else ctx.setBox(from);
        ctx.saveBag();
        audio.se('select');
        draw(fit < want ? 'ぜんぶは 入らなかった。' : undefined);
      }),
    );
  };
  draw();
}

/** ガチャ(ジェム だけ)。ガシャポン(2026-11-30 企画者「ガチャは ガシャポン みたいな 感じで」):
 * ハンドルを 回す → 中の カプセルが ゆれる → カプセルが 転がり 出る → タップで ぱかっと あいて 中身 */
export function showGacha(root: HTMLElement, ctx: TownCtx, kind: 'weapon' | 'gear', dev: boolean): void {
  const RANK_CAP: Record<string, string> = { D: '#9aa0aa', C: '#5ad05a', B: '#4a9aff', A: '#c060ff', S: 'linear-gradient(90deg,#ff5a5a,#ffd23a,#5ad05a,#4a9aff,#c060ff)' };
  const ov = document.createElement('div');
  ov.className = 'gpo';
  // 2026-12-05 企画者の 絵: カプセル(とじた・開いた。灰 緑 青 紫 にじ = ランク D C B A S)
  const capArt = (r: string, open = false) => assetUrl(`assets/adventure/town_cap${open ? 'o' : ''}_${r}.webp`);
  // 下に たまって いる ように 3段(下ほど 多い)
  const rows = [
    { y: 68, xs: [6, 21, 36, 51, 66, 80] },
    { y: 55, xs: [12, 28, 44, 60, 74] },
    { y: 43, xs: [22, 38, 54, 68] },
  ];
  let ci = 0;
  const caps = rows
    .flatMap((row) =>
      row.xs.map((x) => {
        const i = ci++;
        const r = 'DCBADCBDACBDCSBC'[i % 16];
        return `<i style="background-image:url('${capArt(r)}');left:${x + ((i * 7) % 5) - 2}%;top:${row.y + ((i * 11) % 6) - 3}%;transform:rotate(${((i * 53) % 70) - 35}deg);animation-delay:${(i % 5) * 0.03}s"></i>`;
      }),
    )
    .join('');
  // ピックアップ(2026-12-01 企画者「何が 当たるか 欲しい。こんな 武器が あるよ みたいな」)
  // 2026-12-01 企画者「ガチャと 敵が 落とす 武器は 装備 できない ものも 出て いい。オンラインで 交換も できる」→ ぜんぶの ロールの 武器から
  const tops = Object.values(WEAPON_LIST).map((l) => l[l.length - 1]);
  const mine = (n: string) => ctx.weapons.includes(n) || ctx.special.includes(n);
  const pick: { slot: string; name?: string; tag: string }[] =
    kind === 'weapon'
      ? [...ALL_GACHA.map((n) => ({ slot: 'weapon', name: n, tag: mine(n) ? '' : 'このキャラは 使えない' })), ...[...new Set(tops)].map((n) => ({ slot: 'weapon', name: n, tag: mine(n) ? '' : 'このキャラは 使えない' }))]
      : // 2026-12-02 装備ガチャ: ガチャ だけの 紅蓮・黒影(頭・体・お守り)
        ([['head', HEAD_LIST], ['armor', BODY_LIST], ['charm', CHARM_LIST]] as const).flatMap(([sl, l]) => l.slice(5, 7).map((n) => ({ slot: sl as string, name: n as string | undefined, tag: '' })));  // 2026-12-02 企画者「ピックアップは ガチャ だけって 表示 いらない」
  const pickHtml = `<div class="gpick"><h3>ピックアップ</h3>${pick
    .map((x) => `<div class="pi">${artHtml(x.slot, x.name, 40)}<span><b>${x.name ?? SLOT_NAMES[x.slot as 'head']}${x.tag ? ` <span style="color:#ff6ab0;font-size:11px">${x.tag}</span>` : ''}</b><small>${gearDesc(x.slot, x.name)}</small></span></div>`)
    .join('')}<div style="font-size:11px;color:#c8bcd8;margin-top:6px;text-align:center">${kind === 'weapon' ? 'ほかの 武器も 出る' : 'ほかの 装備も 出る'}</div></div>`;
  ov.innerHTML = `${pickHtml}<div class="gp"><img class="mach" src="${assetUrl(`assets/adventure/town_gacha_m_${kind === 'weapon' ? 'red' : 'blue'}.webp`)}" alt=""><div class="globe">${caps}</div><div class="lab">${kind === 'weapon' ? '武器ガチャ' : '装備ガチャ'}</div><div class="knob"></div></div>
    <div class="gside"><h2>${kind === 'weapon' ? '武器ガチャ' : '装備ガチャ'}</h2><div class="say"></div>
    <button class="bt go1">ハンドルを 回す<small>${SHOP.gachaCost} ジェム</small></button>
    <button class="bt go10">10連で 回す<small>${SHOP.gachaCost * SHOP.gachaTen} ジェム</small></button>
    ${ctx.adGachaLeft ? `<button class="bt goAd" ${AD_OFF_ATTR} style="${AD_OFF_STYLE}">📺 広告を 見て 1回 無料<small>${AD_READY ? '1日 1回' : '準備中'}</small></button>` : ''}
    <div class="gem" style="font-weight:900;margin:6px 0"></div>
    ${dev ? '<button class="bt dev" style="background:#7ad8ff">確認用：ジェム +1000</button>' : ''}
    <button class="bt close" style="background:#2a2040;color:#fff;border-color:#ffffff60">とじる</button></div>`;
  root.appendChild(ov);
  const gp = ov.querySelector('.gp') as HTMLElement;
  const knob = ov.querySelector('.knob') as HTMLElement;
  const say = ov.querySelector('.say') as HTMLElement;
  const go1 = ov.querySelector('.go1') as HTMLButtonElement;
  const go10 = ov.querySelector('.go10') as HTMLButtonElement;
  let turn = 0;
  let busy = false;
  const upd = (msg?: string) => {
    if (msg !== undefined) say.innerHTML = msg;
    (ov.querySelector('.gem') as HTMLElement).textContent = `もっている ジェム 💎 ${ctx.gems()}`;
    go1.disabled = busy || ctx.gems() < SHOP.gachaCost;
    go10.disabled = busy || ctx.gems() < SHOP.gachaCost * SHOP.gachaTen;
    const ad = ov.querySelector('.goAd') as HTMLButtonElement | null;
    if (ad) {
      const left = ctx.adGachaLeft?.() ?? 0;
      ad.disabled = busy || left <= 0;
      ad.style.background = ad.disabled ? '' : '#7ad8ff';
      (ad.querySelector('small') as HTMLElement).textContent = left > 0 ? '1日 1回' : 'また 明日';
    }
  };
  // 2026-12-02 企画者「右上の A ランクも S ランクも 出るって いらない」
  upd(kind === 'weapon' ? '武器が 出る ガシャポン。' : '頭・体・お守りが 出る ガシャポン。');
  ov.querySelector('.close')!.addEventListener('click', () => {
    if (busy) return;
    audio.se('back');
    ov.remove();
  });
  ov.querySelector('.dev')?.addEventListener('click', () => {
    ctx.spendGems(-1000);
    ctx.refresh();
    upd();
  });
  // 2026-12-02 企画者「ガチャは 10連も できる ように」: n 回 まとめて 回す
  // free = 広告を 見た 無料の 1回(ジェムを 使わない)
  const run = (n: number, free = false) => {
    if (busy || (!free && !ctx.spendGems(SHOP.gachaCost * n))) return;
    const all: AdvItem[] = [];
    for (const g of gachaPullMany(ctx.rng, kind, ALL_WEAPONS, kind === 'weapon' ? ALL_GACHA : [], n)) {
      if (!ctx.give(g)) break;
      all.push(g);
    }
    // 持ち物に 入らなかった ぶんは ジェムを もどす
    if (all.length < n && !free) ctx.spendGems(-SHOP.gachaCost * (n - all.length));
    if (!all.length) {
      upd('持ち物が いっぱいです。');
      return;
    }
    const got = all[0];
    ctx.refresh();
    busy = true;
    ov.querySelectorAll('.gcap,.gprize,.gstar').forEach((e) => e.remove());
    upd('ガリ… ガリ… ガリ…');
    // ハンドルを ぐるっと 回す・中の カプセルが ゆれる
    turn += 360;
    knob.style.transform = `rotate(${turn}deg)`;
    gp.classList.add('spin');
    audio.se('select');
    window.setTimeout(() => {
      gp.classList.remove('spin');
      // カプセルが 転がり 出る(色は ランク)
      const rk = (x: AdvItem) => (x.kind === 'gear' ? x.rank : 'D');
      const rank = all.map(rk).reduce((a, b) => (RANKS.indexOf(b) > RANKS.indexOf(a) ? b : a), 'D' as (typeof RANKS)[number]);
      const cap = document.createElement('div');
      cap.className = 'gcap';
      cap.innerHTML = `<img class="cc" src="${capArt(rank)}" alt=""><img class="co" src="${capArt(rank, true)}" alt="">`;
      gp.appendChild(cap);
      audio.se('tap');
      upd('ポン！ カプセルが 出た！<br><small>タップで あける</small>');
      cap.addEventListener(
        'click',
        () => {
          cap.classList.add('open');
          // 開いた カプセルが ぱかっと 見えて から 中身(2026-12-05)
          window.setTimeout(() => {
          // 中身: 装備の 絵・名前・説明(ランクの 説明は なし)。タップで とじる
          const pr = document.createElement('div');
          pr.className = `gprize ${rank}${all.length > 1 ? ' ten' : ''}`;
          const sl = got.kind === 'gear' ? got.slot : 'weapon';
          const nm = got.kind === 'gear' ? got.name : undefined;
          // 10連: 出た 物を ならべる(いっぱいで 入らなかった ぶんは ジェムを もどした)
          pr.innerHTML =
            all.length > 1
              ? `<div>${all.length}こ 出た！</div><div class="grid10">${all.map((x, i) => (x.kind === 'gear' ? `<div data-i="${i}" style="border-color:${RANK_CAP[x.rank]}">${artHtml(x.slot, x.name, 44)}${itemLabel(x)}</div>` : '')).join('')}</div><small>長押しで くわしく</small>${all.length < n ? `<p>持ち物が いっぱいで ${n - all.length}回 ぶんの ジェムを もどした</p>` : ''}<small>タップで とじる</small>`
              : `${artHtml(sl, nm, 96)}<div>${itemLabel(got)}</div>${gearPlus(got).map((x) => `<b style="color:#7aff9a">${x.label} +${x.n}</b>`).join('')}<p>${gearDesc(sl, nm)}</p><small>タップで とじる</small>`;
          ov.appendChild(pr);
          holdToInfo(ov, pr, '.grid10>div', (el) => all[Number(el.dataset.i)]);
          pr.addEventListener('click', () => pr.remove());
          requestAnimationFrame(() => pr.classList.add('on'));
          if (rank === 'S' || rank === 'A') {
            audio.se('cheer');
            for (let i = 0; i < 18; i++) {
              const st = document.createElement('div');
              st.className = 'gstar';
              const a = (i / 18) * Math.PI * 2;
              st.style.setProperty('--dx', `${Math.cos(a) * 180}px`);
              st.style.setProperty('--dy', `${Math.sin(a) * 140}px`);
              st.style.background = i % 2 ? '#ffd23a' : '#ffffff';
              ov.appendChild(st);
            }
          } else audio.se('select');
          busy = false;
          upd(all.length > 1 ? `${all.length}こ 出た！` : `${itemLabel(got)} が 出た！`);
          }, 380);
        },
        { once: true },
      );
    }, 950);
  };
  go1.addEventListener('click', () => run(1));
  go10.addEventListener('click', () => run(SHOP.gachaTen));
  // 2026-12-07 企画者「ガチャも 広告を 見て 一回 無料」
  ov.querySelector('.goAd')?.addEventListener('click', async () => {
    if (busy || (ctx.adGachaLeft?.() ?? 0) <= 0) return;
    if (ctx.bag().length >= ctx.bagCap()) return upd('持ち物が いっぱいです。');
    busy = true;
    upd();
    const ok = (await ctx.watchAdGacha?.()) ?? false;
    busy = false;
    if (!ov.isConnected) return;
    if (ok) run(1, true);
    else upd();
  });
}

/**
 * ワールド(2026-12-02 企画者「進める ように なるまで 次の ステージは 隠しとこう」)。
 * open = 入れる(絵と 敵が そろった 物だけ 地図に 出す)。x・y = 一枚絵の 上の ピンの 場所(%)
 */
const WORLDS = [
  // need = 倒した ボスの ステージ(この ステージの ボスを 倒すと 地図に 出る)。2026-12-02 企画者「ワールド2 開けて」
  { w: 1, x: 13, y: 60, name: '路地裏', open: true, need: 0 },
  { w: 2, x: 33, y: 33, name: '広場', open: true, need: 10 },
  { w: 3, x: 52, y: 52, name: '竜宮城', open: true, need: 20 }, // 2026-12-04 企画者「ステージ21 開けて」
  { w: 4, x: 66, y: 36, name: '天空', open: true, need: 30 }, // 2026-12-18 公開。2026-12-23 企画者「ワールド４が 見切れてる」→ 城の 下へ
  { w: 5, x: 84, y: 44, name: 'マグマ', open: true, need: 40 }, // 2026-12-18 公開。2026-12-23 見切れない ように 下へ
];

/** アジトの 襖の 前の 人: 遊び方 → 階 → 「気をつけてな。」→ 襖を あけて 入る */
/** autoCode = フレンドの 招待で 来た(その 部屋に すぐ 入る。2026-12-05) */
export function showHideout(root: HTMLElement, reach: number, go: (floor: number, together: boolean) => void, startMap = false, netName = '', autoCode = ''): void {
  let together = false;
  let watching = false;
  const ov = panel(root, '');
  const pn = ov.querySelector('.pn') as HTMLElement;
  const close = () => {
    audio.se('back');
    ov.remove();
  };
  const step1 = () => {
    const room = curRoom();
    // 2026-12-03 オンライン(1つめ: 部屋。いっしょに ダンジョンは 次)
    pn.innerHTML = room
      ? `<button class="close">とじる</button><h2>アジト</h2><div class="say">部屋 <b style="font-size:26px;letter-spacing:3px;color:#ffd23a">${room.code}</b>（${room.members.size}/${ROOM_MAX}人）<small style="display:block;font-size:13px;color:#c8bcd8">${room.isHost ? 'この 番号を 友だちに 教えてね。そろったら みんなで 出発' : 'ホストが 出発 すると いっしょに 行くよ'}</small></div>
      ${room.isHost && room.members.size < ROOM_MAX ? '<div class="fi"></div>' : ''}
      ${room.isHost ? `<button class="bt party" ${room.members.size < 2 ? 'disabled' : ''}>みんなで 出発<small>${room.members.size < 2 ? '友だちが 入るのを 待って いる' : `${room.members.size}人で ダンジョンへ`}</small></button>` : ''}
      <button class="bt solo">ひとりで 行く<small>部屋から 出ずに ソロで</small></button>
      <button class="bt leave">部屋を ぬける</button>`
      : `<button class="close">とじる</button><h2>アジト</h2><div class="say">おう、来たか。どうする？</div>
      <button class="bt solo">ひとりで 行く<small>オフライン ソロ</small></button>
      <button class="bt make">みんなで 行く<small>オンラインの 部屋を 作る</small></button>
      <button class="bt join">部屋に 入る<small>オンラインの 部屋に 参加</small></button>`;
    pn.querySelector('.close')!.addEventListener('click', close);
    // 2026-12-05 企画者「部屋を 作ったら フレンドを 招待 できる ように」
    const fi = pn.querySelector('.fi') as HTMLElement | null;
    if (fi && room) mountInvite(fi, 'adv', room.code);
    pn.querySelector('.solo')!.addEventListener('click', () => {
      audio.se('tap');
      together = false;
      stepMap();
    });
    pn.querySelector('.party')?.addEventListener('click', () => {
      audio.se('tap');
      together = true;
      stepMap();
    });
    // 人が 入ったり 出たり したら 書きなおす
    if (room && !watching) {
      watching = true;
      room.onChange(() => {
        if (ov.isConnected && pn.querySelector('.leave')) step1();
      });
    }
    pn.querySelector('.leave')?.addEventListener('click', () => {
      audio.se('back');
      setRoom(null);
      step1();
    });
    pn.querySelector('.make')?.addEventListener('click', async () => {
      audio.se('tap');
      pn.innerHTML = `<h2>アジト</h2><div class="say">部屋を 作って いる…</div>`;
      let r: OnlineRoom | string = 'net';
      for (let i = 0; i < 5; i++) {
        r = await OnlineRoom.open(newCode(), true, netName);
        if (r !== 'used') break;
      }
      if (typeof r === 'string') return netFail(r as keyof typeof NET_ERROR_TEXT);
      setRoom(r);
      audio.se('select');
      step1();
    });
    pn.querySelector('.join')?.addEventListener('click', () => {
      audio.se('tap');
      stepJoin();
    });
  };
  const netFail = (why: keyof typeof NET_ERROR_TEXT) => {
    audio.se('back');
    pn.innerHTML = `<button class="close">とじる</button><h2>アジト</h2><div class="say">${NET_ERROR_TEXT[why]}</div><button class="bt again">もどる</button>`;
    pn.querySelector('.close')!.addEventListener('click', close);
    pn.querySelector('.again')!.addEventListener('click', () => step1());
  };
  const joinCode = async (code: string) => {
    pn.innerHTML = `<h2>部屋に 入る</h2><div class="say">つないで いる…</div>`;
    const r = await OnlineRoom.open(code, false, netName);
    if (typeof r === 'string') return netFail(r);
    setRoom(r);
    audio.se('select');
    return step1();
  };
  /** 部屋の 番号を 入れる(数字の ボタン) */
  const stepJoin = () => {
    let code = '';
    const draw = () => {
      pn.innerHTML = `<button class="close">とじる</button><h2>部屋に 入る</h2><div class="say">友だちの 部屋の 番号（4けた）</div>
        <div class="ncode">${(code + '____').slice(0, 4).split('').join(' ')}</div>
        <div class="npad">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map((k) => `<button data-k="${k}">${k}</button>`).join('')}<button data-k="けす" class="wide">けす</button><button data-k="入る" class="wide go" ${code.length < 4 ? 'disabled' : ''}>入る</button></div>`;
      pn.querySelector('.close')!.addEventListener('click', close);
      pn.querySelectorAll<HTMLButtonElement>('.npad button').forEach((b) =>
        b.addEventListener('click', async () => {
          const k = b.dataset.k!;
          if (k === 'けす') code = code.slice(0, -1);
          else if (k === '入る') {
            audio.se('tap');
            return joinCode(code);
          } else if (code.length < 4) code += k;
          audio.se('tap');
          draw();
        }),
      );
    };
    draw();
  };
  /**
   * ワールドの 地図(2026-12-01 企画者「ステージの 選び方は 一枚絵で ワールドが 書いてあって パーティの ホストが 選択」)。
   * ひとりの 時は 自分が ホスト。絵は 企画者が 用意する まで 仮の 地図【仮】。みんなで 行く 時の 仲間の 画面は【未確定】
   */
  const stepMap = () => {
    const mp = document.createElement('div');
    mp.className = 'wmap';
    // 2026-12-02 企画者の 一枚絵(横長)。画面に あわせて 切りとり、ピンは 絵の 上に 置く
    mp.innerHTML = `<div class="wimg" style="background-image:url('${assetUrl('assets/adventure/world_map.webp')}')">
      ${WORLDS.filter((o) => o.open && reach >= o.need)
        .map((o) => `<button class="spot" data-w="${o.w}" style="left:${o.x}%;top:${o.y}%"><i></i><b>WORLD ${o.w}<small>${o.name}</small></b></button>`)
        .join('')}</div>
      <div class="ttl">WORLD MAP<small>ホストが えらぶ</small></div>
      <button class="wback">◀ もどる</button>`;
    root.appendChild(mp);
    mp.querySelector('.wback')!.addEventListener('click', () => {
      audio.se('back');
      mp.remove();
    });
    mp.querySelectorAll<HTMLElement>('.spot').forEach((b) =>
      b.addEventListener('click', () => {
        if (b.classList.contains('off')) {
          audio.se('back');
          return;
        }
        audio.se('select');
        mp.remove();
        step2(Number(b.dataset.w));
      }),
    );
  };
  const step2 = (w = 1) => {
    // ワールドの はじめ・中ボスの あと(例 ワールド2 = 11・16)
    const b = (w - 1) * 10;
    const opts = [
      { f: b + 1, ok: true },
      { f: b + 6, ok: reach >= b + 5 },
    ].filter((o) => o.ok); // 2026-12-02 企画者「ステージ5を クリアすると 選べる って いらない。クリアしたら 6から 選べる ように。全ステージ 共通」→ まだ 選べない ステージは 出さない(ボスの あと だけ)
    pn.innerHTML = `<button class="close">とじる</button><h2>WORLD ${w}</h2><div class="say">どの ステージから 行く？<small style="display:block;font-size:13px;color:#c8bcd8">倒した ボスの つぎの ステージから えらべる</small></div>
      ${opts.map((o) => `<button class="bt fl" data-f="${o.f}">ステージ ${o.f}から</button>`).join('')}`;
    pn.querySelector('.close')!.addEventListener('click', close);
    pn.querySelectorAll<HTMLButtonElement>('.fl').forEach((b) =>
      b.addEventListener('click', () => {
        audio.se('tap');
        const f = Number(b.dataset.f);
        pn.innerHTML = `<h2>アジト</h2><div class="say">気をつけてな。</div>`;
        // 2026-12-01 企画者「扉が 開いて 一瞬 アジト 映るけど いらない。そのまま ダンジョンで いい」→ 襖の 画面は なし
        window.setTimeout(() => {
          ov.remove();
          audio.se('select');
          go(f, together);
        }, 1100);
      }),
    );
  };
  // フレンドの 招待で 来た: ほかの 部屋から ぬけて その 部屋へ
  if (autoCode) {
    if (curRoom()) setRoom(null);
    void joinCode(autoCode);
  } else step1();
  // 倒れて もどって きた 時は すぐ ワールドの 地図
  if (startMap) stepMap();
}
