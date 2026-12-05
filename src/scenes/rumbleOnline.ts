import * as Phaser from 'phaser';
import { audio } from '../audio/engine';
import { curRoom, newCode, NET_ERROR_TEXT, OnlineRoom, setRoom, type NetError } from '../net/online';
import { partnerEntrant } from './AutoBattleScene';
import { UI_FONT } from '../ui/paint';
import type { RumbleParams } from './Battle3DScene';
import { mountInvite } from '../ui/friendUi';

/**
 * MONZ RUMBLE の オンライン対戦(2026-12-03 企画者「モンズランブルの オンライン対戦も 入れたい」)。
 * 冒険と 同じ 部屋の 番号で 2人だけ つなぐ。部屋を 作った人(ホスト)が「たいせん スタート」を 押すと 2人とも 技えらびへ
 */
export const RUMBLE_ONLINE_CSS = `
/* 企画者の 丸い ボタンの 絵(2026-12-03。design/rumble_ui/online_btn.png)。文字は 絵の 下に のせる。2026-12-03 企画者「左の 戻るの 下に」 */
.rmb .onl{position:absolute;z-index:4;left:calc(env(safe-area-inset-left) + 16px);top:calc(env(safe-area-inset-top) + 76px);width:118px;border:0;background:none;padding:0;display:flex;flex-direction:column;align-items:center;gap:0;font:900 13px ${UI_FONT};filter:drop-shadow(0 4px 4px #0008)}
.rmb .onl i{display:block;width:104px;height:104px;background:var(--onl) center/contain no-repeat}
.rmb .onl b{margin-top:-8px;white-space:nowrap;background:#16101ce0;border:2px solid #ffd23a;border-radius:9px;padding:2px 8px;color:#ffd23a;text-shadow:none;font-size:13px}
.rmb .onl:active{transform:scale(.95)}
.rmb .card .bt{border:3px solid #16101c;border-radius:12px;padding:9px;font:900 17px ${UI_FONT};background:#ffd23a;color:#16101c;box-shadow:0 3px 0 #16101c}
.rmb .card .bt small{display:block;font-size:11px;font-weight:700}
.rmb .card .bt:disabled{opacity:.45}
.rmb .card .bt.sub{background:#fff}
.rmb .card .code{font-size:30px;letter-spacing:4px;color:#c0182a;text-align:center;font-weight:900}
.rmb .card .ncode{font:900 28px ${UI_FONT};letter-spacing:6px;text-align:center}
.rmb .card .npad{display:grid;grid-template-columns:repeat(10,1fr);gap:5px}
.rmb .card .npad button{grid-column:span 2;font:900 18px ${UI_FONT};padding:5px 0;border-radius:10px;border:3px solid #16101c;background:#fff;color:#16101c}
.rmb .card .npad button.wide{grid-column:span 5}
.rmb .card .npad button.go2{background:#ffd23a}
.rmb .card .npad button:disabled{opacity:.4}
.rmb .card .vs{font-size:15px;font-weight:900;text-align:center}
`;

/** 相手の こと(名前・種族・ほんとうの レベル = 見た目の 形) */
export type RumbleFoe = { nm: string; sp: string; lv: number };

const myInfo = (): RumbleFoe => {
  const p = partnerEntrant();
  return { nm: p.entrant.name, sp: p.entrant.species, lv: p.level };
};

/** 右上の「オンライン対戦」ボタンから 開く */
/** autoCode = フレンドの 招待で 来た(その 部屋に すぐ 入る。2026-12-05) */
export function openRumbleOnline(scene: Phaser.Scene, root: HTMLElement, autoCode?: string): void {
  const pn = document.createElement('div');
  pn.className = 'panel';
  // 2026-12-03 企画者「ボタン 押した あとも 残っちゃってる」→ 丸い ボタン・ホームより 上に 出す
  pn.style.zIndex = '8';
  const card = document.createElement('div');
  card.className = 'card';
  pn.appendChild(card);
  root.appendChild(pn);
  let foe: RumbleFoe | null = null;
  let off: (() => void) | undefined;
  let offCh: (() => void) | undefined;
  let gone = false;
  let stopInv: (() => void) | undefined;
  const close = (leave: boolean) => {
    gone = true;
    stopInv?.();
    off?.();
    offCh?.();
    if (leave) setRoom(null);
    pn.remove();
  };
  const fail = (why: NetError | 'full2') => {
    audio.se('back');
    card.innerHTML = `<h3>オンライン対戦</h3><p>${why === 'full2' ? '部屋が いっぱい（2人まで）' : NET_ERROR_TEXT[why]}</p><button class="bt sub again">もどる</button>`;
    card.querySelector('.again')!.addEventListener('click', () => first());
  };
  /** 部屋に 入った あと: 自分の ことを 送り、相手を 待つ */
  const enter = (r: OnlineRoom) => {
    // 2人まで(3人めは ぬける)
    if (r.members.size > 2) {
      r.leave();
      return fail('full2');
    }
    setRoom(r);
    audio.se('select');
    off = r.on((from, d) => {
      if (d.t === 'rh') {
        foe = { nm: String(d.nm ?? '???').slice(0, 12), sp: String(d.sp ?? 'bunk'), lv: Number(d.lv) || 1 };
        // 相手が あとから 来た → こちらも もう一度 知らせる
        if (!d.re) r.send({ t: 'rh', ...myInfo(), re: 1 });
        show(r);
      } else if (d.t === 'bye') {
        foe = null;
        show(r);
      } else if (d.t === 'rgo' && from === r.host && foe) {
        start(r, Number(d.seed), String(d.map ?? ''));
      }
    });
    offCh = r.onChange(() => !gone && show(r));
    r.send({ t: 'rh', ...myInfo() });
    show(r);
  };
  const start = (r: OnlineRoom, seed: number, map: string) => {
    if (!foe) return;
    audio.se('select');
    const f = foe;
    close(false);
    scene.scene.start('Battle3D', { mode: 'online', net: { seed, map, foe: f } } satisfies RumbleParams);
    void r;
  };
  const show = (r: OnlineRoom) => {
    if (gone) return;
    if (r.closed) return first();
    const two = r.members.size >= 2 && !!foe;
    card.innerHTML = `<h3>オンライン対戦</h3>
      <div class="code">${r.code}</div>
      <p style="text-align:center;font-size:13px">${r.isHost ? 'この 番号を 友だちに 教えてね' : '部屋に 入ったよ'}</p>
      <div class="vs">${two ? `あいて：${esc(foe!.nm)}` : 'あいてを 待って いる…'}</div>
      ${r.isHost ? `<button class="bt go3" ${two ? '' : 'disabled'}>たいせん スタート<small>${two ? '2人とも 技を えらんで から バトル' : '友だちが 入るのを 待って いる'}</small></button>` : `<p style="text-align:center;font-size:13px">${two ? 'ホストが スタートするのを 待って いる' : ''}</p>`}
      ${r.isHost && !two ? '<div class="fi"></div>' : ''}
      <button class="bt sub out">部屋を ぬける</button>`;
    // 2026-12-05 企画者「部屋を 作ったら フレンドを 招待 できる ように」
    stopInv?.();
    stopInv = undefined;
    const fi = card.querySelector('.fi') as HTMLElement | null;
    if (fi) stopInv = mountInvite(fi, 'rumble', r.code);
    card.querySelector('.out')!.addEventListener('click', () => {
      audio.se('back');
      off?.();
      offCh?.();
      setRoom(null);
      first();
    });
    card.querySelector('.go3')?.addEventListener('click', () => {
      if (!foe) return;
      const seed = (Date.now() ^ (Math.random() * 1e9)) >>> 0;
      r.send({ t: 'rgo', seed });
      start(r, seed, '');
    });
  };
  const first = () => {
    foe = null;
    card.innerHTML = `<h3>オンライン対戦</h3><p>友だちと 部屋の 番号で つないで たたかう。</p>
      <button class="bt make">部屋を 作る<small>番号を 友だちに 教える</small></button>
      <button class="bt join">部屋に 入る<small>友だちの 番号を 入れる</small></button>
      <button class="bt sub cl">とじる</button>`;
    card.querySelector('.cl')!.addEventListener('click', () => {
      audio.se('back');
      close(false);
    });
    card.querySelector('.make')!.addEventListener('click', async () => {
      audio.se('tap');
      card.innerHTML = `<h3>オンライン対戦</h3><p>部屋を 作って いる…</p>`;
      let r: OnlineRoom | NetError = 'net';
      for (let i = 0; i < 5; i++) {
        r = await OnlineRoom.open(newCode(), true, myInfo().nm);
        if (r !== 'used') break;
      }
      if (gone) return typeof r !== 'string' && r.leave();
      if (typeof r === 'string') return fail(r);
      enter(r);
    });
    card.querySelector('.join')!.addEventListener('click', () => {
      audio.se('tap');
      join();
    });
  };
  const joinCode = async (code: string) => {
    card.innerHTML = `<h3>部屋に 入る</h3><p>つないで いる…</p>`;
    const r = await OnlineRoom.open(code, false, myInfo().nm);
    if (gone) return typeof r !== 'string' && r.leave();
    if (typeof r === 'string') return fail(r);
    return enter(r);
  };
  const join = () => {
    let code = '';
    const draw = () => {
      card.innerHTML = `<h3>部屋に 入る</h3><p style="font-size:13px">友だちの 部屋の 番号（4けた）</p>
        <div class="ncode">${(code + '____').slice(0, 4).split('').join(' ')}</div>
        <div class="npad">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map((k) => `<button data-k="${k}">${k}</button>`).join('')}<button data-k="けす" class="wide">けす</button><button data-k="入る" class="wide go2" ${code.length < 4 ? 'disabled' : ''}>入る</button></div>
        <button class="bt sub cl">もどる</button>`;
      card.querySelector('.cl')!.addEventListener('click', () => first());
      card.querySelectorAll<HTMLButtonElement>('.npad button').forEach((b) =>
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
  // 冒険の 部屋に いた ときは ぬけて から(オンラインは 1つずつ)
  if (curRoom()) setRoom(null);
  if (autoCode) void joinCode(autoCode);
  else first();
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
