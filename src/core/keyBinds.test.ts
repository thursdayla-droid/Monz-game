import { describe, expect, it } from 'vitest';
import { actionOf, DEFAULT_KEYS, fixKeys, keyName, setKey } from './keyBinds';

describe('キーボードの 設定', () => {
  it('はじめは 企画者の 決めた キー(技 UIJK・ジャンプ スペース・攻撃 M・ガード N)', () => {
    const b = fixKeys(null);
    expect([b.tech1, b.tech2, b.tech3, b.tech4]).toEqual(['KeyU', 'KeyI', 'KeyJ', 'KeyK']);
    expect(b.jump).toBe('Space');
    expect(b.attack).toBe('KeyM');
    expect(b.guard).toBe('KeyN');
  });
  it('こわれた 保存・同じ キーが 2つ でも 読める', () => {
    const b = fixKeys({ attack: 'KeyU', tech1: 'KeyU', up: 123 });
    expect(b.attack).toBe('KeyU');
    expect(b.tech1).not.toBe('KeyU');
    expect(b.up).toBe('KeyW');
    expect(new Set(Object.values(b).filter(Boolean)).size).toBe(Object.values(b).filter(Boolean).length);
  });
  it('ほかで 使って いる キーに すると 入れかえ', () => {
    const b = setKey(DEFAULT_KEYS, 'attack', 'KeyU');
    expect(b.attack).toBe('KeyU');
    expect(b.tech1).toBe('KeyM');
  });
  it('矢印キーでも 移動・名前', () => {
    expect(actionOf(DEFAULT_KEYS, 'ArrowLeft')).toBe('left');
    expect(actionOf(DEFAULT_KEYS, 'KeyM')).toBe('attack');
    expect(actionOf(setKey(DEFAULT_KEYS, 'jump', 'ArrowUp'), 'ArrowUp')).toBe('jump');
    expect(keyName('Space')).toBe('スペース');
    expect(keyName('KeyU')).toBe('U');
  });
});

describe('コントローラーの 設定', () => {
  it('はじめの ボタンは かぶらない', async () => {
    const { fixPad, DEFAULT_PAD } = await import('./keyBinds');
    const b = fixPad(null);
    expect(b).toEqual(DEFAULT_PAD);
    const v = Object.values(b).filter((x) => x >= 0);
    expect(new Set(v).size).toBe(v.length);
  });
  it('こわれた 保存・同じ ボタンが 2つ でも 読める', async () => {
    const { fixPad } = await import('./keyBinds');
    const b = fixPad({ attack: 3, tech2: 3, up: 'x', jump: 99 });
    expect(b.attack).toBe(3);
    expect(b.tech2).toBe(-1);
    expect(b.up).toBe(12);
    expect(b.jump).toBe(1);
  });
  it('ほかで 使って いる ボタンに すると 入れかえ・十字キーは いつも 移動', async () => {
    const { setPad, padAction, DEFAULT_PAD, padName } = await import('./keyBinds');
    const b = setPad(DEFAULT_PAD, 'attack', 2);
    expect(b.attack).toBe(2);
    expect(b.tech1).toBe(0);
    expect(padAction(b, 2)).toBe('attack');
    expect(padAction({ ...b, up: -1 }, 12)).toBe('up');
    expect(padName(0)).toBe('下ボタン');
  });
});
