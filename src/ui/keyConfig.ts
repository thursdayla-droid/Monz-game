/**
 * キーの 設定(2026-12-05 企画者「パソコンの 方は キーを 変えられる ように」)。
 * 変えたい 操作を 押す → 使いたい キーを 押す(ほかで 使って いた キーなら 入れかえ)。Esc で やめる
 * 2026-12-23 コントローラーの ボタンも(企画者「ボタン 割り当て できる ように」)
 */
import { audio } from '../audio/engine';
import { DEFAULT_KEYS, DEFAULT_PAD, KEY_ACTIONS, KEY_LABELS, keyName, padName, setKey, setPad, type KeyAction } from '../core/keyBinds';
import { UI_FONT } from './paint';
import { hasPad, keyBinds, keyCapture, padBinds, padPressed, saveKeyBinds, savePadBinds } from './keyInput';

export function openKeyConfig(): void {
  if (document.querySelector('.keyCfg')) return;
  const ov = document.createElement('div');
  ov.className = 'keyCfg';
  ov.style.cssText = `position:fixed;inset:0;z-index:100000;background:#0d0614c0;display:flex;align-items:center;justify-content:center;font-family:${UI_FONT}`;
  const box = document.createElement('div');
  box.style.cssText = 'background:#fbf1dc;color:#16101c;border:5px solid #16101c;border-radius:18px;padding:12px 18px;width:min(520px,92vw);max-height:92vh;overflow:auto;text-align:center';
  ov.appendChild(box);
  document.body.appendChild(ov);
  let wait: KeyAction | null = null;
  // コントローラーの ボタンを 待って いる 操作
  let waitPad: KeyAction | null = null;
  let before = new Set<number>();
  let raf = 0;
  const pollPad = () => {
    raf = requestAnimationFrame(pollPad);
    const now = padPressed();
    if (!waitPad) {
      // 何も 待って いない 時に ボタンを 押したら 表示を 出しなおす(つながった ことが 分かる)
      if (now.size && !box.dataset.pad) draw();
      before = now;
      return;
    }
    const got = [...now].find((i) => !before.has(i));
    before = now;
    if (got === undefined) return;
    savePadBinds(setPad(padBinds(), waitPad, got));
    audio.se('select');
    waitPad = null;
    keyCapture.on = false;
    draw();
  };
  raf = requestAnimationFrame(pollPad);
  const btn = `font:900 16px ${UI_FONT};border:3px solid #16101c;border-radius:10px;padding:3px 10px;min-width:84px`;
  const draw = () => {
    const b = keyBinds();
    const p = padBinds();
    const on = hasPad();
    box.dataset.pad = on ? '1' : '';
    box.innerHTML = `<div style="font-weight:900;font-size:22px">キーと ボタンの 設定</div>
      <div style="font-size:12px;color:#6a5a7a;margin:2px 0 8px">変えたい ところを 押してから、使いたい キー（または コントローラーの ボタン）を 押してね<br>矢印キー・十字キー・左スティックでも 移動 できるよ</div>
      <div style="display:grid;grid-template-columns:1fr auto auto;gap:5px 10px;align-items:center;text-align:left">
      <span></span><b style="font-size:12px;text-align:center">キーボード</b><b style="font-size:12px;text-align:center">コントローラー</b>
      ${KEY_ACTIONS.map(
        (a) =>
          `<b style="font-size:15px">${KEY_LABELS[a]}</b><button data-a="${a}" style="${btn};background:${wait === a ? '#ff8a1f' : '#fffdf4'};color:#16101c">${wait === a ? 'キーを 押してね' : keyName(b[a])}</button><button data-p="${a}" style="${btn};font-size:13px;background:${waitPad === a ? '#ff8a1f' : '#fffdf4'};color:#16101c">${waitPad === a ? 'ボタンを 押してね' : padName(p[a])}</button>`,
      ).join('')}</div>
      <div style="font-size:12px;color:${on ? '#2a8a4a' : '#6a5a7a'};margin-top:8px">${on ? 'コントローラーが つながって います' : 'コントローラーは つないでから ボタンを 1回 押すと 使えるよ'}</div>
      <div style="display:flex;gap:10px;justify-content:center;margin-top:12px">
        <button class="reset" style="${btn};background:#8a7a9a;color:#fff">元に もどす</button>
        <button class="shut" style="${btn};background:#ffd23a;color:#16101c">とじる</button></div>`;
  };
  const kd = (e: KeyboardEvent) => {
    if (waitPad && e.code === 'Escape') {
      e.preventDefault();
      waitPad = null;
      keyCapture.on = false;
      audio.se('back');
      return draw();
    }
    if (!wait) {
      if (e.code === 'Escape') close();
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    if (e.code !== 'Escape') {
      saveKeyBinds(setKey(keyBinds(), wait, e.code));
      audio.se('select');
    } else audio.se('back');
    wait = null;
    keyCapture.on = false;
    draw();
  };
  const close = () => {
    keyCapture.on = false;
    cancelAnimationFrame(raf);
    window.removeEventListener('keydown', kd, true);
    ov.remove();
  };
  window.addEventListener('keydown', kd, true);
  // 下の 画面に とどかせない
  for (const ev of ['pointerdown', 'pointerup', 'click', 'touchstart']) ov.addEventListener(ev, (e) => e.stopPropagation());
  ov.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    if (t === ov || t.classList.contains('shut')) {
      audio.se('tap');
      return close();
    }
    if (t.classList.contains('reset')) {
      saveKeyBinds({ ...DEFAULT_KEYS });
      savePadBinds({ ...DEFAULT_PAD });
      wait = null;
      waitPad = null;
      keyCapture.on = false;
      audio.se('select');
      return draw();
    }
    const a = t.dataset.a as KeyAction | undefined;
    if (a) {
      audio.se('tap');
      wait = wait === a ? null : a;
      waitPad = null;
      keyCapture.on = !!wait;
      draw();
    }
    const pa = t.dataset.p as KeyAction | undefined;
    if (pa) {
      audio.se('tap');
      waitPad = waitPad === pa ? null : pa;
      wait = null;
      before = padPressed();
      keyCapture.on = !!waitPad;
      draw();
    }
  });
  draw();
}
