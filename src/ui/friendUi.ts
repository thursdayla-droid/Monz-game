/**
 * フレンドの 画面(2026-12-05 企画者): お世話画面の「フレンド」・部屋の 招待の 一覧・招待されました の 窓。
 * どの 画面の 上にも 出せる ように ページに 直接 のせる(Phaser の 外)
 */
import * as Phaser from 'phaser';
import { audio } from '../audio/engine';
import { UI_FONT } from './paint';
import { curRoom, setRoom } from '../net/online';
import {
  acceptFriend,
  answerInvite,
  ask,
  declineFriend,
  FRIEND_MAX,
  friends,
  hubReady,
  myName,
  NAME_MAX,
  setMyName,
  inviteFriend,
  isOnline,
  onFriendNote,
  onFriends,
  onInvite,
  removeFriend,
  requestFriend,
  type Invite,
  type InviteMode,
} from '../net/friends';

const CSS = `
.frd{position:fixed;inset:0;z-index:9000;background:#0d0614c0;display:flex;align-items:center;justify-content:center;font:700 15px ${UI_FONT};color:#16101c;-webkit-user-select:none;user-select:none}
.frd .pn{background:#fbf1dc;border:5px solid #16101c;border-radius:22px;padding:14px 16px;width:min(92vw,440px);max-height:88vh;overflow:auto;box-sizing:border-box;position:relative}
.frd h2{margin:0 0 8px;font:900 22px ${UI_FONT};text-align:center}
.frd .me{background:#16101c;color:#fff;border-radius:14px;padding:8px;text-align:center;margin-bottom:10px}
.frd .me b{display:block;font:900 28px ${UI_FONT};letter-spacing:4px;color:#ffd23a}
.frd .me small{font-size:12px;color:#c8bcd8}
.frd .me .nmRow{display:flex;align-items:center;justify-content:center;gap:8px;margin-bottom:6px;font:900 17px ${UI_FONT}}
.frd .me .nmRow span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.frd .me .nmRow button{font-size:12px;padding:3px 8px;flex:none}
.frd input.nmIn{width:100%;box-sizing:border-box;font:900 20px ${UI_FONT};border:3px solid #16101c;border-radius:12px;padding:8px 10px;margin:6px 0;text-align:center;background:#fff;color:#16101c}
.frd button{font:900 15px ${UI_FONT};border:3px solid #16101c;border-radius:12px;background:#ffd23a;color:#16101c;padding:6px 10px}
.frd button:disabled{opacity:.4}
.frd button.sub{background:#fff}
.frd .x{position:absolute;right:10px;top:10px;padding:4px 10px}
.frd .sec{font:900 15px ${UI_FONT};margin:10px 0 4px}
.frd .row{display:flex;align-items:center;gap:8px;background:#fff;border:3px solid #16101c;border-radius:12px;padding:6px 8px;margin:4px 0}
.frd .row .nm{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.frd .row .nm small{display:block;font-size:11px;color:#6a5a7a;letter-spacing:1px}
.frd .dot{width:12px;height:12px;border-radius:50%;background:#b0a8bc;flex:none}
.frd .dot.on{background:#2ad05a;box-shadow:0 0 6px #2ad05a}
.frd .say{font-size:13px;text-align:center;margin:6px 0;color:#6a3a00;min-height:18px}
.frd .ncode{font:900 26px ${UI_FONT};letter-spacing:4px;text-align:center;margin:4px 0}
.frd .npad{display:grid;grid-template-columns:repeat(10,1fr);gap:5px}
.frd .npad button{grid-column:span 2;font:900 18px ${UI_FONT};padding:5px 0;background:#fff}
.frd .npad button.wide{grid-column:span 5}
.frd .npad button.go{background:#ffd23a}
.frd .empty{font-size:13px;color:#6a5a7a;text-align:center;padding:6px}
.frd .inv h3{margin:0 0 6px;font:900 18px ${UI_FONT};text-align:center}
.frd .inv p{text-align:center;margin:6px 0 12px}
.frd .inv .two{display:flex;gap:10px}
.frd .inv .two button{flex:1;padding:12px 0;font-size:18px}
.frdNote{position:fixed;left:50%;top:calc(env(safe-area-inset-top) + 12px);transform:translateX(-50%);z-index:9001;background:#16101ce8;color:#fff;border:2px solid #ffd23a;border-radius:12px;padding:8px 14px;font:900 14px ${UI_FONT};pointer-events:none;transition:opacity .4s}
/* 部屋の 中の 招待の 一覧 */
.frdInv{margin:8px 0;text-align:left}
.frdInv .t{font:900 14px ${UI_FONT};margin:4px 0;color:inherit}
.frdInv .r{display:flex;align-items:center;gap:8px;background:#8080801f;border:2px solid #80808080;border-radius:10px;padding:5px 8px;margin:4px 0;font:700 14px ${UI_FONT}}
.frdInv .r .nm{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.frdInv .dot{width:11px;height:11px;border-radius:50%;background:#8a8298;flex:none}
.frdInv .dot.on{background:#2ad05a;box-shadow:0 0 6px #2ad05a}
.frdInv button{font:900 13px ${UI_FONT};border:2px solid #16101c;border-radius:9px;background:#ffd23a;color:#16101c;padding:4px 10px}
.frdInv button:disabled{opacity:.4}
.frdInv .e{font-size:12px;opacity:.75}
`;
let cssDone = false;
function css(): void {
  if (cssDone) return;
  cssDone = true;
  const st = document.createElement('style');
  st.textContent = CSS;
  document.head.appendChild(st);
}
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const fmt = (id: string) => `${id.slice(0, 4)} ${id.slice(4)}`;

/** お世話画面の「フレンド」 */
export function openFriendPanel(): void {
  css();
  const ov = document.createElement('div');
  ov.className = 'frd';
  const pn = document.createElement('div');
  pn.className = 'pn';
  ov.appendChild(pn);
  document.body.appendChild(ov);
  let page: 'list' | 'add' | 'name' = 'list';
  let msg = '';
  let code = '';
  let askDel = '';
  // 名前を 打って いる 間は 書きなおさない(打った 字が 消えない ように)
  const off = onFriends(() => ov.isConnected && page !== 'name' && draw());
  const close = () => {
    audio.se('back');
    off();
    ov.remove();
  };
  ov.addEventListener('pointerdown', (e) => e.stopPropagation());
  const draw = () => {
    const d = friends();
    // 自分の 名前を かえる(2026-12-07 企画者)
    if (page === 'name') {
      pn.innerHTML = `<button class="x sub">もどる</button><h2>名前を かえる</h2><div class="say">フレンドや ランキングに 出る 名前（${NAME_MAX}文字まで）</div>
        <input class="nmIn" type="text" maxlength="${NAME_MAX}" autocomplete="off" enterkeyhint="done">
        <button class="go" style="width:100%">決める</button>
        <button class="back sub" style="width:100%;margin-top:6px">MONZ の 名前に もどす</button>
        <div class="say">${esc(msg)}</div>`;
      const inp = pn.querySelector<HTMLInputElement>('.nmIn')!;
      inp.value = d.name ?? '';
      inp.placeholder = myName();
      const done = (v: string) => {
        setMyName(v);
        page = 'list';
        msg = `名前を「${myName()}」に したよ`;
        draw();
      };
      pn.querySelector('.x')!.addEventListener('click', () => {
        audio.se('back');
        page = 'list';
        msg = '';
        draw();
      });
      pn.querySelector('.go')!.addEventListener('click', () => {
        audio.se('select');
        done(inp.value);
      });
      pn.querySelector('.back')!.addEventListener('click', () => {
        audio.se('tap');
        done('');
      });
      inp.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') done(inp.value);
      });
      return;
    }
    if (page === 'add') {
      pn.innerHTML = `<button class="x sub">もどる</button><h2>フレンド申請</h2><div class="say">相手の 番号（8けた）を 入れてね</div>
        <div class="ncode">${(code + '________').slice(0, 8).replace(/(.{4})/, '$1 ').split('').join('')}</div>
        <div class="npad">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map((k) => `<button data-k="${k}">${k}</button>`).join('')}<button data-k="けす" class="wide">けす</button><button data-k="送る" class="wide go" ${code.length < 8 ? 'disabled' : ''}>申請する</button></div>
        <div class="say">${esc(msg)}</div>`;
      pn.querySelector('.x')!.addEventListener('click', () => {
        audio.se('back');
        page = 'list';
        msg = '';
        draw();
      });
      pn.querySelectorAll<HTMLButtonElement>('.npad button').forEach((b) =>
        b.addEventListener('click', () => {
          const k = b.dataset.k!;
          audio.se('tap');
          if (k === 'けす') code = code.slice(0, -1);
          else if (k === '送る') {
            msg = requestFriend(code);
            if (msg.startsWith('申請') || msg.includes('なった')) code = '';
          } else if (code.length < 8) code += k;
          draw();
        }),
      );
      return;
    }
    const reqs = d.reqs
      .map((f) => `<div class="row"><span class="nm">${esc(f.name)}<small>${fmt(f.id)}</small></span><button class="ok" data-id="${f.id}">OK</button><button class="no sub" data-id="${f.id}">ことわる</button></div>`)
      .join('');
    const list = [...d.list]
      .sort((a, b) => Number(isOnline(b.id)) - Number(isOnline(a.id)))
      .map(
        (f) =>
          `<div class="row"><span class="dot ${isOnline(f.id) ? 'on' : ''}"></span><span class="nm">${esc(f.name)}<small>${isOnline(f.id) ? 'オンライン' : 'オフライン'}・${fmt(f.id)}</small></span><button class="del sub" data-id="${f.id}" style="${askDel === f.id ? 'background:#ff4a5a;color:#fff' : ''}">${askDel === f.id ? '本当に けす' : 'けす'}</button></div>`,
      )
      .join('');
    pn.innerHTML = `<button class="x sub">とじる</button><h2>フレンド</h2>
      <div class="me"><div class="nmRow"><span>${esc(myName())}</span><button class="nm sub">名前を かえる</button></div>あなたの 番号<b>${fmt(d.id)}</b><small>${hubReady() ? 'この 番号を 友だちに 教えてね' : 'つないで いる…（オフラインの 時は 申請や 招待が できない）'}</small></div>
      <button class="add" style="width:100%">＋ 番号を 入れて 申請する</button>
      <div class="say">${esc(msg)}</div>
      ${reqs ? `<div class="sec">とどいた 申請</div>${reqs}` : ''}
      <div class="sec">フレンド（${d.list.length}/${FRIEND_MAX}）</div>
      ${list || '<div class="empty">まだ いない。番号を 教えあって 申請してね</div>'}`;
    pn.querySelector('.x')!.addEventListener('click', close);
    pn.querySelector('.me .nm')!.addEventListener('click', () => {
      audio.se('tap');
      page = 'name';
      msg = '';
      draw();
    });
    pn.querySelector('.add')!.addEventListener('click', () => {
      audio.se('tap');
      page = 'add';
      msg = '';
      draw();
    });
    pn.querySelectorAll<HTMLButtonElement>('.ok').forEach((b) =>
      b.addEventListener('click', () => {
        audio.se('select');
        acceptFriend(b.dataset.id!);
        msg = 'フレンドに なった！';
        draw();
      }),
    );
    pn.querySelectorAll<HTMLButtonElement>('.no').forEach((b) =>
      b.addEventListener('click', () => {
        audio.se('back');
        declineFriend(b.dataset.id!);
      }),
    );
    // けす: まちがえない ように 2回 さわる
    pn.querySelectorAll<HTMLButtonElement>('.del').forEach((b) =>
      b.addEventListener('click', () => {
        const id = b.dataset.id!;
        if (askDel !== id) {
          audio.se('tap');
          askDel = id;
          return draw();
        }
        audio.se('back');
        askDel = '';
        removeFriend(id);
      }),
    );
  };
  ask();
  draw();
}

/**
 * 部屋の 中の 招待の 一覧(部屋を 作った 人)。el に 書く。オンラインの フレンドだけ 招待 できる。
 * もどり値 = やめる(部屋の 画面を 書きなおす 前に よぶ)
 */
export function mountInvite(el: HTMLElement, mode: InviteMode, code: string): () => void {
  css();
  const sent = new Set<string>();
  const draw = () => {
    if (!el.isConnected) return;
    const d = friends();
    const list = [...d.list].sort((a, b) => Number(isOnline(b.id)) - Number(isOnline(a.id)));
    el.innerHTML = `<div class="t">フレンドを 招待</div>${
      list.length
        ? list
            .map((f) => {
              const on = isOnline(f.id);
              return `<div class="r"><span class="dot ${on ? 'on' : ''}"></span><span class="nm">${esc(f.name)}</span><button data-id="${f.id}" ${on && !sent.has(f.id) ? '' : 'disabled'}>${sent.has(f.id) ? '送った' : on ? '招待' : 'オフライン'}</button></div>`;
            })
            .join('')
        : '<div class="e">フレンドが いない（お世話画面の「フレンド」から）</div>'
    }`;
    el.querySelectorAll<HTMLButtonElement>('button[data-id]').forEach((b) =>
      b.addEventListener('click', () => {
        const id = b.dataset.id!;
        if (!inviteFriend(id, mode, code)) return audio.se('beep');
        audio.se('select');
        sent.add(id);
        draw();
      }),
    );
  };
  el.classList.add('frdInv');
  const off = onFriends(draw);
  ask();
  const t = window.setInterval(() => (el.isConnected ? ask() : stop()), 8000);
  const stop = () => {
    off();
    window.clearInterval(t);
  };
  draw();
  return stop;
}

// ---------------- 招待されました ----------------
let pending: { mode: InviteMode; code: string } | null = null;
/** 招待を うけて 画面を 移った あと、その 画面で 部屋に 入る */
export function takePendingJoin(mode: InviteMode): string | null {
  if (!pending || pending.mode !== mode) return null;
  const c = pending.code;
  pending = null;
  return c;
}

function noteBox(text: string): void {
  css();
  const n = document.createElement('div');
  n.className = 'frdNote';
  n.textContent = text;
  document.body.appendChild(n);
  window.setTimeout(() => (n.style.opacity = '0'), 2600);
  window.setTimeout(() => n.remove(), 3100);
}

/** アプリ 全体で 1回: 招待が とどいたら 窓を 出す */
export function installInvitePopup(game: Phaser.Game): void {
  onFriendNote(noteBox);
  onInvite((v) => showInvite(game, v));
}

/** 今 あそんで いる 最中か(冒険の ダンジョン・MONZ RUMBLE の 試合) */
function busy(game: Phaser.Game): boolean {
  for (const sc of game.scene.getScenes(true)) {
    const k = sc.scene.key;
    if (k === 'Battle3D') return true;
    if (k === 'Adventure' && !(sc as unknown as { state?: { place?: unknown } }).state?.place) return true;
  }
  return false;
}

function showInvite(game: Phaser.Game, v: Invite): void {
  css();
  document.querySelector('.frd.invite')?.remove();
  const ov = document.createElement('div');
  ov.className = 'frd invite';
  const what = v.mode === 'adv' ? '冒険' : 'MONZ RUMBLE（オンライン対戦）';
  const isBusy = busy(game);
  ov.innerHTML = `<div class="pn inv"><h3>招待されました！</h3><p><b>${esc(v.name)}</b> から<br>${what} に 招待されたよ</p>
    ${isBusy ? '<p style="font-size:13px;color:#a03030">今は あそんで いる ところ なので 行けない</p>' : ''}
    <div class="two">${isBusy ? '' : '<button class="go">行く</button>'}<button class="no sub">${isBusy ? 'とじる' : '行かない'}</button></div></div>`;
  ov.addEventListener('pointerdown', (e) => e.stopPropagation());
  document.body.appendChild(ov);
  audio.se('select');
  ov.querySelector('.no')!.addEventListener('click', () => {
    audio.se('back');
    answerInvite(v, isBusy ? 'invBusy' : 'invNo');
    ov.remove();
  });
  ov.querySelector('.go')?.addEventListener('click', () => {
    audio.unlock();
    audio.se('select');
    ov.remove();
    if (busy(game)) return answerInvite(v, 'invBusy');
    // ほかの 部屋に いたら ぬけて から
    if (curRoom()) setRoom(null);
    pending = { mode: v.mode, code: v.code };
    for (const sc of game.scene.getScenes(true)) game.scene.stop(sc.scene.key);
    game.scene.start(v.mode === 'adv' ? 'Adventure' : 'RumbleMode');
  });
}
