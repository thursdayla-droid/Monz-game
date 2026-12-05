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
