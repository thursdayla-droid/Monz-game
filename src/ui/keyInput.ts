/**
 * キーボードの 入力(2026-12-05。冒険・MONZ RUMBLE)。決まりは core/keyBinds.ts。
 * 2026-12-23 コントローラー(ゲームパッド)も(ボタンの 割り当ては 'monz:pad')
 */
import { actionOf, fixKeys, fixPad, padAction, type KeyAction, type KeyBinds, type PadBinds } from '../core/keyBinds';

const KEY = 'monz:keys';
let binds: KeyBinds | null = null;

export function keyBinds(): KeyBinds {
  if (binds) return binds;
  let raw: unknown = null;
  try {
    raw = JSON.parse(localStorage.getItem(KEY) ?? 'null');
  } catch {
    raw = null;
  }
  binds = fixKeys(raw);
  return binds;
}
export function saveKeyBinds(b: KeyBinds): void {
  binds = b;
  try {
    localStorage.setItem(KEY, JSON.stringify(b));
  } catch {
    /* 保存 できない 時は その場 だけ */
  }
}

const PAD_KEY = 'monz:pad';
let pad: PadBinds | null = null;
export function padBinds(): PadBinds {
  if (pad) return pad;
  let raw: unknown = null;
  try {
    raw = JSON.parse(localStorage.getItem(PAD_KEY) ?? 'null');
  } catch {
    raw = null;
  }
  pad = fixPad(raw);
  return pad;
}
export function savePadBinds(b: PadBinds): void {
  pad = b;
  try {
    localStorage.setItem(PAD_KEY, JSON.stringify(b));
  } catch {
    /* 保存 できない 時は その場 だけ */
  }
}

/** つながって いる コントローラー */
export function pads(): Gamepad[] {
  try {
    return [...(navigator.getGamepads?.() ?? [])].filter((g): g is Gamepad => !!g && g.connected);
  } catch {
    return [];
  }
}
/** コントローラーが つながって いる(ボタンを 1回 押すと ブラウザが 知らせる) */
export const hasPad = (): boolean => pads().length > 0;
/** 押して いる ボタンの 番号 */
export function padPressed(): Set<number> {
  const out = new Set<number>();
  for (const g of pads()) g.buttons.forEach((b, i) => (b.pressed || b.value > 0.5) && out.add(i));
  return out;
}
/** 左スティックの 向き(少し だけ の かたむきは なし) */
const padAxis = { x: 0, y: 0 };

/** キーボードと マウスの パソコン か(スマホ・タブレットでは キーの 設定を 出さない) */
export const isPc = (): boolean => {
  try {
    return window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  } catch {
    return false;
  }
};

/** キーの 設定中(この 間は ゲームを 動かさない) */
export const keyCapture = { on: false };

const typing = (e: KeyboardEvent) => {
  const t = e.target as HTMLElement | null;
  return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
};

/**
 * 画面で キーを 使う。down / up: 操作の キーを 押した・はなした。返す 関数で やめる。
 * held(): 今 押して いる 操作
 */
export function listenKeys(down: (a: KeyAction) => void, up: (a: KeyAction) => void): { stop: () => void; held: Set<KeyAction> } {
  const held = new Set<KeyAction>();
  // 操作 → 押して いる もの(キー 'k:KeyW'・ボタン 'p:0')
  const from = new Map<KeyAction, Set<string>>();
  const press = (a: KeyAction, src: string) => {
    const set = from.get(a) ?? new Set<string>();
    from.set(a, set);
    const first = set.size === 0;
    set.add(src);
    if (first) {
      held.add(a);
      down(a);
    }
  };
  const release = (src: string) => {
    for (const [a, set] of from) {
      if (!set.delete(src) || set.size) continue;
      held.delete(a);
      up(a);
    }
  };
  const kd = (e: KeyboardEvent) => {
    if (keyCapture.on || typing(e) || e.metaKey || e.ctrlKey || e.altKey) return;
    const a = actionOf(keyBinds(), e.code);
    if (!a) return;
    e.preventDefault();
    if (e.repeat) return;
    press(a, `k:${e.code}`);
  };
  const ku = (e: KeyboardEvent) => release(`k:${e.code}`);
  // 別の 画面へ 行った 時は ぜんぶ はなした ことに
  const blur = () => {
    for (const a of [...held]) up(a);
    held.clear();
    from.clear();
    padOn.clear();
    padAxis.x = padAxis.y = 0;
  };
  // コントローラー: 毎こま 見る
  const padOn = new Set<number>();
  let raf = 0;
  const poll = () => {
    raf = requestAnimationFrame(poll);
    const list = pads();
    if (!list.length && !padOn.size) return;
    const now = keyCapture.on ? new Set<number>() : padPressed();
    for (const i of now) {
      if (padOn.has(i)) continue;
      padOn.add(i);
      const a = padAction(padBinds(), i);
      if (a) press(a, `p:${i}`);
    }
    for (const i of [...padOn]) {
      if (now.has(i)) continue;
      padOn.delete(i);
      release(`p:${i}`);
    }
    let x = 0;
    let y = 0;
    for (const g of list) {
      if (Math.hypot(g.axes[0] ?? 0, g.axes[1] ?? 0) > Math.hypot(x, y)) {
        x = g.axes[0] ?? 0;
        y = g.axes[1] ?? 0;
      }
    }
    const m = Math.hypot(x, y);
    padAxis.x = m > 0.25 && !keyCapture.on ? x / Math.max(1, m) : 0;
    padAxis.y = m > 0.25 && !keyCapture.on ? y / Math.max(1, m) : 0;
  };
  raf = requestAnimationFrame(poll);
  window.addEventListener('keydown', kd);
  window.addEventListener('keyup', ku);
  window.addEventListener('blur', blur);
  return {
    held,
    stop: () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', kd);
      window.removeEventListener('keyup', ku);
      window.removeEventListener('blur', blur);
      blur();
    },
  };
}

/** 押して いる 移動キー → 向き(画面: 右 = x+・下 = y+)。押して いなければ null */
export function keyMove(held: Set<KeyAction>): { x: number; y: number } | null {
  // コントローラーの 左スティック(かたむけた ぶん だけ ゆっくり にも)
  if (padAxis.x || padAxis.y) return { x: padAxis.x, y: padAxis.y };
  const x = (held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0);
  const y = (held.has('down') ? 1 : 0) - (held.has('up') ? 1 : 0);
  if (!x && !y) return null;
  const d = Math.hypot(x, y);
  return { x: x / d, y: y / d };
}
