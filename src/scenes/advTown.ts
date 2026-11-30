/**
 * 冒険の 街の 画面(2026-11-30 企画者「はじめの ストーリー・街・アジト・装備屋・ガチャ」)。
 * Phaser では なく HTML で 冒険の 画面の 上に 重ねる。中身(品ぞろえ・ガチャ)は core/adventure/shop
 */
import { audio } from '../audio/engine';
import { SLOT_NAMES, USE_ITEMS, type AdvItem } from '../core/adventure/sim';
import { buyItem, gachaPull, SHOP, shopStock, type ShopItem } from '../core/adventure/shop';
import { RANK_HEX } from '../render/dungeonView';
import { UI_FONT } from '../ui/paint';

export const TOWN_CSS = `
.adv .ov{position:absolute;inset:0;z-index:20;display:flex;align-items:center;justify-content:center;background:#0b0712c8;font-family:${UI_FONT}}
.adv .ov .pn{background:#1e1430;border:3px solid #ffd23a;border-radius:18px;padding:16px 18px;min-width:min(520px,86vw);max-width:92vw;max-height:84vh;overflow:auto;color:#fff;box-shadow:0 8px 0 #0b0712}
.adv .ov h2{margin:0 0 10px;font-size:22px;color:#ffd23a;display:flex;justify-content:space-between;align-items:center;gap:10px}
.adv .ov .say{font-size:19px;font-weight:900;margin:4px 0 12px;line-height:1.5}
.adv .ov .bt{display:block;width:100%;margin:8px 0;font:900 18px ${UI_FONT};padding:11px 14px;border-radius:12px;border:3px solid #16101c;background:#ffd23a;color:#16101c;box-shadow:0 4px 0 #16101c;text-align:left}
.adv .ov .bt[disabled]{background:#5a5068;color:#c8bcd8}
.adv .ov .bt small{display:block;font-size:12px;font-weight:700;opacity:.85}
.adv .ov .tabs{display:flex;gap:6px;margin-bottom:8px}
.adv .ov .tabs button{flex:1;font:900 15px ${UI_FONT};padding:7px;border-radius:10px;border:2px solid #ffffff50;background:#2a2040;color:#fff}
.adv .ov .tabs button.on{background:#ffd23a;color:#16101c;border-color:#16101c}
.adv .ov .row{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px 6px;border-bottom:1px solid #ffffff22;font-weight:900}
.adv .ov .row button{font:900 15px ${UI_FONT};padding:6px 14px;border-radius:10px;border:2px solid #16101c;background:#ffd23a;color:#16101c}
.adv .ov .row button[disabled]{background:#5a5068;color:#c8bcd8}
.adv .ov .close{float:right;font:900 15px ${UI_FONT};padding:5px 12px;border-radius:10px;border:2px solid #ffffff80;background:#2a2040;color:#fff}
.adv .story{position:absolute;inset:0;z-index:30;background:#000;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#fff;font:900 min(34px,6vh) ${UI_FONT};text-align:center;gap:14px}
.adv .story small{font-size:14px;color:#8a809a}
.adv .story .art{font-size:min(110px,22vh)}
.adv .act{position:absolute;z-index:6;right:calc(env(safe-area-inset-right) + 30px);bottom:calc(env(safe-area-inset-bottom) + 40px);font:900 22px ${UI_FONT};padding:16px 26px;border-radius:18px;border:4px solid #16101c;background:#ffd23a;color:#16101c;box-shadow:0 6px 0 #16101c;display:none}
.adv .wallet{position:absolute;z-index:6;left:calc(env(safe-area-inset-left) + 12px);bottom:calc(env(safe-area-inset-bottom) + 12px);font:900 15px ${UI_FONT};color:#fff;background:#16101ccc;border:2px solid #ffffff50;border-radius:12px;padding:6px 12px;display:flex;gap:12px;align-items:center}
.adv .wallet button{font:900 13px ${UI_FONT};padding:3px 8px;border-radius:8px;border:2px solid #16101c;background:#7ad8ff;color:#16101c}
.adv.inplace .atk,.adv.inplace .tb,.adv.inplace .ib,.adv.inplace .goal{display:none!important}
.adv .fusuma{position:absolute;inset:0;z-index:40;pointer-events:none;display:flex}
.adv .fusuma i{flex:1;background:#f3ead2;border:8px solid #5a3a1a;transition:transform .9s ease-in}
.adv .fusuma.open i:first-child{transform:translateX(-100%)}
.adv .fusuma.open i:last-child{transform:translateX(100%)}
`;

/** 物の 名前(ランクは 色つきで) */
export const itemLabel = (it: AdvItem): string =>
  it.kind === 'herb' ? USE_ITEMS[it.use ?? 'berry'].name : `${it.name ?? SLOT_NAMES[it.slot]}<b style="color:#${RANK_HEX[it.rank].toString(16).padStart(6, '0')};margin-left:6px">${it.rank}</b>`;

const panel = (root: HTMLElement, html: string): HTMLElement => {
  const ov = document.createElement('div');
  ov.className = 'ov';
  ov.innerHTML = `<div class="pn">${html}</div>`;
  root.appendChild(ov);
  return ov;
};

/** はじめの ストーリー(一枚絵 3枚。絵は 企画者が 用意する まで 文字だけの 仮) */
export function showIntro(root: HTMLElement, name: string, done: () => void): void {
  const pages = [
    { art: '', text: 'おい…<br>おい 起きろ！' },
    { art: '🛏️', text: `${name}は ベッドから 起きあがった`, note: `【仮】${name}の 一枚絵（擬人化して 起きる）` },
    { art: '🗺️', text: 'わけが わからない まま<br>旅に 出された…' },
  ];
  const el = document.createElement('div');
  el.className = 'story';
  root.appendChild(el);
  let i = 0;
  const show = () => {
    const p = pages[i];
    el.innerHTML = `${p.art ? `<div class="art">${p.art}</div>` : ''}<div>${p.text}</div>${p.note ? `<small>${p.note}</small>` : ''}<small>タップで つぎへ</small>`;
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

export interface TownCtx {
  level: number;
  weapons: string[];
  special: string[];
  coins: () => number;
  gems: () => number;
  spendCoins: (n: number) => boolean;
  spendGems: (n: number) => boolean;
  /** 持ち物に 入れる(いっぱいなら false) */
  give: (it: AdvItem) => boolean;
  rng: () => number;
  refresh: () => void;
}

/** 装備屋(カウンターの 店の 人に 話す) */
export function showShop(root: HTMLElement, ctx: TownCtx): void {
  let tab: 'weapon' | 'armor' | 'use' = 'weapon';
  const ov = panel(root, '');
  const pn = ov.querySelector('.pn') as HTMLElement;
  const name = (x: ShopItem) => (x.kind === 'weapon' ? x.name : x.kind === 'armor' ? SLOT_NAMES[x.slot] : USE_ITEMS[x.use].name);
  const draw = (msg = 'いらっしゃい！ ランクは 買って からの お楽しみだ。') => {
    const items = shopStock(ctx.level, ctx.weapons).filter((x) => x.kind === tab);
    pn.innerHTML = `<button class="close">とじる</button><h2>装備屋</h2><div class="say">${msg}</div>
      <div class="tabs"><button data-t="weapon" class="${tab === 'weapon' ? 'on' : ''}">武器</button><button data-t="armor" class="${tab === 'armor' ? 'on' : ''}">防具</button><button data-t="use" class="${tab === 'use' ? 'on' : ''}">道具</button></div>
      ${items.map((x, i) => `<div class="row"><span>${name(x)}${x.kind !== 'use' ? ' <small style="color:#c8bcd8">ランク ？</small>' : ''}</span><span>${x.price} コイン <button data-i="${i}" ${ctx.coins() < x.price ? 'disabled' : ''}>買う</button></span></div>`).join('')}
      <div style="margin-top:8px;font-weight:900">もっている コイン ${ctx.coins()}</div>
      <div style="font-size:12px;color:#c8bcd8;margin-top:4px">Lv30・Lv50 で 品物が 増える</div>`;
    pn.querySelector('.close')!.addEventListener('click', () => {
      audio.se('back');
      ov.remove();
    });
    pn.querySelectorAll<HTMLButtonElement>('.tabs button').forEach((b) =>
      b.addEventListener('click', () => {
        tab = b.dataset.t as typeof tab;
        draw();
      }),
    );
    pn.querySelectorAll<HTMLButtonElement>('.row button').forEach((b) =>
      b.addEventListener('click', () => {
        const x = items[Number(b.dataset.i)];
        if (!ctx.spendCoins(x.price)) return;
        const got = buyItem(ctx.rng, ctx.level, x);
        if (!ctx.give(got)) {
          // 持ち物が いっぱい: 返金
          ctx.spendCoins(-x.price);
          audio.se('back');
          draw('持ち物が いっぱいだ。');
          return;
        }
        audio.se('select');
        ctx.refresh();
        draw(`まいど！ ${itemLabel(got)} を 手に 入れた！`);
      }),
    );
  };
  draw();
}

/** ガチャ(ジェム だけ)。kind = 武器 か 装備 */
export function showGacha(root: HTMLElement, ctx: TownCtx, kind: 'weapon' | 'gear', dev: boolean): void {
  const ov = panel(root, '');
  const pn = ov.querySelector('.pn') as HTMLElement;
  const draw = (msg: string) => {
    pn.innerHTML = `<button class="close">とじる</button><h2>${kind === 'weapon' ? '武器ガチャ' : '装備ガチャ'}</h2>
      <div class="say">${msg}</div>
      <button class="bt go1" ${ctx.gems() < SHOP.gachaCost ? 'disabled' : ''}>1回 まわす<small>${SHOP.gachaCost} ジェム</small></button>
      <div style="margin-top:8px;font-weight:900">もっている ジェム ${ctx.gems()}</div>
      ${dev ? '<button class="bt dev" style="background:#7ad8ff">確認用：ジェム +1000</button>' : ''}`;
    pn.querySelector('.close')!.addEventListener('click', () => {
      audio.se('back');
      ov.remove();
    });
    pn.querySelector('.go1')!.addEventListener('click', () => {
      if (!ctx.spendGems(SHOP.gachaCost)) return;
      const got = gachaPull(ctx.rng, kind, ctx.weapons, kind === 'weapon' ? ctx.special : []);
      if (!ctx.give(got)) {
        ctx.spendGems(-SHOP.gachaCost);
        draw('持ち物が いっぱいです。');
        return;
      }
      audio.se(got.kind === 'gear' && (got.rank === 'S' || got.rank === 'A') ? 'cheer' : 'select');
      ctx.refresh();
      draw(`ガシャン…ポン！<br>${itemLabel(got)} が 出た！`);
    });
    pn.querySelector('.dev')?.addEventListener('click', () => {
      ctx.spendGems(-1000);
      ctx.refresh();
      draw('確認用: ジェムを 1000 ふやした');
    });
  };
  draw(kind === 'weapon' ? '武器が 出る ガチャ。A・S ランクや、ガチャ だけの 武器も 出る！' : '頭・体・お守りが 出る ガチャ。A・S ランクも 出る！');
}

/** アジトの 襖の 前の 人: 遊び方 → 階 → 「気をつけてな。」→ 襖を あけて 入る */
export function showHideout(root: HTMLElement, reach: number, go: (floor: number) => void): void {
  const ov = panel(root, '');
  const pn = ov.querySelector('.pn') as HTMLElement;
  const close = () => {
    audio.se('back');
    ov.remove();
  };
  const step1 = () => {
    pn.innerHTML = `<button class="close">とじる</button><h2>アジト</h2><div class="say">おう、来たか。どうする？</div>
      <button class="bt solo">ひとりで 行く<small>オフライン ソロ</small></button>
      <button class="bt" disabled>みんなで 行く<small>オンライン（準備中）</small></button>
      <button class="bt" disabled>部屋に 入る<small>オンラインの 部屋に 参加（準備中）</small></button>`;
    pn.querySelector('.close')!.addEventListener('click', close);
    pn.querySelector('.solo')!.addEventListener('click', () => {
      audio.se('tap');
      step2();
    });
  };
  const step2 = () => {
    const opts = [
      { f: 1, ok: true, note: '' },
      { f: 6, ok: reach >= 5, note: '5階の 中ボスを 倒すと えらべる' },
      { f: 11, ok: false, note: reach >= 10 ? '11階から 先は まだ ない' : '10階の ボスを 倒すと えらべる' },
    ];
    pn.innerHTML = `<button class="close">とじる</button><h2>アジト</h2><div class="say">何階から 行く？</div>
      ${opts.map((o) => `<button class="bt fl" data-f="${o.f}" ${o.ok ? '' : 'disabled'}>${o.f}階から<small>${o.ok ? '' : o.note}</small></button>`).join('')}`;
    pn.querySelector('.close')!.addEventListener('click', close);
    pn.querySelectorAll<HTMLButtonElement>('.fl').forEach((b) =>
      b.addEventListener('click', () => {
        audio.se('tap');
        const f = Number(b.dataset.f);
        pn.innerHTML = `<h2>アジト</h2><div class="say">気をつけてな。</div>`;
        window.setTimeout(() => {
          ov.remove();
          // 襖を あけて 入る
          const fu = document.createElement('div');
          fu.className = 'fusuma';
          fu.innerHTML = '<i></i><i></i>';
          root.appendChild(fu);
          requestAnimationFrame(() => requestAnimationFrame(() => fu.classList.add('open')));
          audio.se('select');
          window.setTimeout(() => go(f), 950);
        }, 1100);
      }),
    );
  };
  step1();
}
