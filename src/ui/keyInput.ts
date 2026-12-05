/**
 * キーボードの 入力(2026-12-05。冒険・MONZ RUMBLE)。決まりは core/keyBinds.ts。
 */
import { actionOf, fixKeys, type KeyAction, type KeyBinds } from '../core/keyBinds';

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
  const codes = new Map<string, KeyAction>();
  const kd = (e: KeyboardEvent) => {
    if (keyCapture.on || typing(e) || e.metaKey || e.ctrlKey || e.altKey) return;
    const a = actionOf(keyBinds(), e.code);
    if (!a) return;
    e.preventDefault();
    if (e.repeat || codes.has(e.code)) return;
    codes.set(e.code, a);
    held.add(a);
    down(a);
  };
  const ku = (e: KeyboardEvent) => {
    const a = codes.get(e.code);
    if (!a) return;
    codes.delete(e.code);
    if (![...codes.values()].includes(a)) {
      held.delete(a);
      up(a);
    }
  };
  // 別の 画面へ 行った 時は ぜんぶ はなした ことに
  const blur = () => {
    for (const a of [...held]) up(a);
    held.clear();
    codes.clear();
  };
  window.addEventListener('keydown', kd);
  window.addEventListener('keyup', ku);
  window.addEventListener('blur', blur);
  return {
    held,
    stop: () => {
      window.removeEventListener('keydown', kd);
      window.removeEventListener('keyup', ku);
      window.removeEventListener('blur', blur);
      blur();
    },
  };
}

/** 押して いる 移動キー → 向き(画面: 右 = x+・下 = y+)。押して いなければ null */
export function keyMove(held: Set<KeyAction>): { x: number; y: number } | null {
  const x = (held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0);
  const y = (held.has('down') ? 1 : 0) - (held.has('up') ? 1 : 0);
  if (!x && !y) return null;
  const d = Math.hypot(x, y);
  return { x: x / d, y: y / d };
}
