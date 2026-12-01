/** 消費アイテムの しるし・色(企画者の 絵が 来る まで 仮の しるし。木の実は 絵 あり)【仮】 */
import type { UseKind } from '../core/adventure/sim';

export const USE_ICON: Record<UseKind, string> = { berry: '🍏', potion: '🧪', kit: '🩹', candy: '🍬', cookie: '🍪', drink: '🧃', gum: '💡', leaf: '🌿' };
export const USE_CSS: Record<UseKind, string> = { berry: '#5ad05a', potion: '#ff6ab0', kit: '#ff4a4a', candy: '#ff8a3a', cookie: '#c8a070', drink: '#5ac8ff', gum: '#ffe24a', leaf: '#7aff9a' };
