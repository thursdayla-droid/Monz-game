/**
 * パソコンの キーボード 操作(2026-12-05 企画者「移動と 技 キーボードでも。技は UIJK・ジャンプは スペース・
 * 攻撃は M・ガードは N。パソコンの 方は キーを 変えられる ように」)。
 * キーは KeyboardEvent.code(キーの 場所。'KeyW' など)で おぼえる。移動は 矢印キーでも 動く(いつも)。
 * 保存は 'monz:keys'(お世話の 保存とは べつ)。
 */
export const KEY_ACTIONS = ['up', 'down', 'left', 'right', 'attack', 'guard', 'jump', 'tech1', 'tech2', 'tech3', 'tech4', 'item1', 'item2'] as const;
export type KeyAction = (typeof KEY_ACTIONS)[number];
export type KeyBinds = Record<KeyAction, string>;

export const DEFAULT_KEYS: KeyBinds = {
  up: 'KeyW',
  down: 'KeyS',
  left: 'KeyA',
  right: 'KeyD',
  attack: 'KeyM',
  guard: 'KeyN',
  jump: 'Space',
  tech1: 'KeyU',
  tech2: 'KeyI',
  tech3: 'KeyJ',
  tech4: 'KeyK',
  // 【仮】冒険の すぐ使う アイテム 2つ(企画者は まだ 決めて いない)
  item1: 'Digit1',
  item2: 'Digit2',
};

export const KEY_LABELS: Record<KeyAction, string> = {
  up: '上へ 移動',
  down: '下へ 移動',
  left: '左へ 移動',
  right: '右へ 移動',
  attack: 'こうげき',
  guard: 'ガード（ランブル）',
  jump: 'ジャンプ（ランブル）',
  tech1: '技 1',
  tech2: '技 2',
  tech3: '技 3',
  tech4: '技 4',
  item1: 'アイテム 1（冒険）',
  item2: 'アイテム 2（冒険）',
};

/** 矢印キー(いつも 移動。ほかの 操作に 決めた 時は そちら) */
export const ARROWS: Partial<Record<string, KeyAction>> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };

const isCode = (x: unknown): x is string => typeof x === 'string' && /^[A-Za-z0-9]{1,24}$/.test(x);

/** 古い 保存・こわれた 保存も 読める(同じ キーが 2つに ついて いたら あとの 方を 元に もどす) */
export function fixKeys(raw: unknown): KeyBinds {
  const d = (raw ?? {}) as Partial<Record<string, unknown>>;
  const out = { ...DEFAULT_KEYS };
  const used = new Set<string>();
  for (const a of KEY_ACTIONS) {
    const v = d[a];
    if (isCode(v) && !used.has(v)) out[a] = v;
    used.add(out[a]);
  }
  // 元に もどした キーが ほかと かぶったら 空ける
  const seen = new Map<string, KeyAction>();
  for (const a of KEY_ACTIONS) {
    const prev = seen.get(out[a]);
    if (prev && out[a]) out[a] = '';
    else seen.set(out[a], a);
  }
  return out;
}

/** 1つの 操作に キーを つける(ほかで 使って いたら 入れかえ) */
export function setKey(b: KeyBinds, action: KeyAction, code: string): KeyBinds {
  const out = { ...b };
  const other = KEY_ACTIONS.find((a) => a !== action && out[a] === code);
  if (other) out[other] = out[action];
  out[action] = code;
  return out;
}

/** キーから 操作 */
export function actionOf(b: KeyBinds, code: string): KeyAction | null {
  for (const a of KEY_ACTIONS) if (b[a] === code) return a;
  return ARROWS[code] ?? null;
}

/** 画面に 出す キーの 名前 */
export function keyName(code: string): string {
  if (!code) return '—';
  if (code === 'Space') return 'スペース';
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) return `テンキー${code.slice(6)}`;
  const named: Record<string, string> = {
    ArrowUp: '↑',
    ArrowDown: '↓',
    ArrowLeft: '←',
    ArrowRight: '→',
    ShiftLeft: '左Shift',
    ShiftRight: '右Shift',
    ControlLeft: '左Ctrl',
    ControlRight: '右Ctrl',
    AltLeft: '左Alt',
    AltRight: '右Alt',
    Enter: 'Enter',
    Tab: 'Tab',
    Comma: ',',
    Period: '.',
    Slash: '/',
    Semicolon: ';',
    Quote: "'",
    BracketLeft: '[',
    BracketRight: ']',
    Minus: '-',
    Equal: '=',
    Backquote: '`',
    Backslash: '\\',
  };
  return named[code] ?? code;
}

/**
 * コントローラー(ゲームパッド)の ボタン(2026-12-23 企画者「パソコンで やる とき、キーボードや コントローラーで できる ように。
 * ボタン 割り当て できる ように」)。ボタンは ブラウザの ふつうの 並び(standard)の 番号で おぼえる。-1 = なし。
 * 移動は 左スティックと 十字キーでも 動く(いつも)。保存は 'monz:pad'
 */
export type PadBinds = Record<KeyAction, number>;

// 【仮】はじめの ボタン(企画者は まだ 決めて いない)
export const DEFAULT_PAD: PadBinds = {
  up: 12,
  down: 13,
  left: 14,
  right: 15,
  attack: 0,
  jump: 1,
  tech1: 2,
  tech2: 3,
  tech3: 5,
  tech4: 7,
  guard: 4,
  item1: 6,
  item2: 8,
};

/** 十字キー(いつも 移動。ほかの 操作に 決めた 時は そちら) */
export const PAD_DPAD: Partial<Record<number, KeyAction>> = { 12: 'up', 13: 'down', 14: 'left', 15: 'right' };

const isBtn = (x: unknown): x is number => typeof x === 'number' && Number.isInteger(x) && x >= 0 && x < 32;

/** 古い 保存・こわれた 保存も 読める(同じ ボタンが 2つに ついて いたら あとの 方は なし) */
export function fixPad(raw: unknown): PadBinds {
  const d = (raw ?? {}) as Partial<Record<string, unknown>>;
  const out = { ...DEFAULT_PAD };
  for (const a of KEY_ACTIONS) {
    const v = d[a];
    if (isBtn(v) || v === -1) out[a] = v as number;
  }
  const seen = new Set<number>();
  for (const a of KEY_ACTIONS) {
    if (out[a] < 0) continue;
    if (seen.has(out[a])) out[a] = -1;
    else seen.add(out[a]);
  }
  return out;
}

/** 1つの 操作に ボタンを つける(ほかで 使って いたら 入れかえ) */
export function setPad(b: PadBinds, action: KeyAction, btn: number): PadBinds {
  const out = { ...b };
  const other = KEY_ACTIONS.find((a) => a !== action && out[a] === btn);
  if (other) out[other] = out[action];
  out[action] = btn;
  return out;
}

/** ボタンから 操作 */
export function padAction(b: PadBinds, btn: number): KeyAction | null {
  for (const a of KEY_ACTIONS) if (b[a] === btn) return a;
  return PAD_DPAD[btn] ?? null;
}

/** 画面に 出す ボタンの 名前(コントローラーで 字が ちがうので 場所で 書く) */
export function padName(btn: number): string {
  if (btn < 0) return '—';
  const named: Record<number, string> = {
    0: '下ボタン',
    1: '右ボタン',
    2: '左ボタン',
    3: '上ボタン',
    4: 'L1',
    5: 'R1',
    6: 'L2',
    7: 'R2',
    8: 'セレクト',
    9: 'スタート',
    10: '左スティック押しこみ',
    11: '右スティック押しこみ',
    12: '十字↑',
    13: '十字↓',
    14: '十字←',
    15: '十字→',
  };
  return named[btn] ?? `ボタン${btn}`;
}
