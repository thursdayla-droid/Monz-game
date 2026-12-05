/** 消費アイテムの しるし・色(企画者の 絵が 来る まで 仮の しるし。木の実は 絵 あり)【仮】 */
import type { UseKind } from '../core/adventure/sim';
import { USE_ART } from '../core/rpg/gearInfo';
import { assetUrl } from '../assetUrl';

export const USE_ICON: Record<UseKind, string> = { berry: '🍏', potion: '🧪', kit: '🩹', candy: '🍬', cookie: '🍪', drink: '🧃', gum: '💡', leaf: '🌿', link: '🫐', job: '📜' };
export const USE_CSS: Record<UseKind, string> = { berry: '#5ad05a', potion: '#ff6ab0', kit: '#ff4a4a', candy: '#ff8a3a', cookie: '#c8a070', drink: '#5ac8ff', gum: '#ffe24a', leaf: '#7aff9a', link: '#7a6aff', job: '#ffd23a' };

/** 消費アイテムの 絵(企画者の 絵が ある 物)か しるしの HTML(2026-12-02) */
export const useArtHtml = (use: UseKind, px: number): string =>
  USE_ART[use]
    ? `<img src="${assetUrl(USE_ART[use]!)}" style="width:${px}px;height:${px}px;object-fit:contain;display:inline-block;vertical-align:middle;pointer-events:none" alt="">`
    : `<span style="display:inline-block;width:${px}px;height:${px}px;font-size:${Math.round(px * 0.78)}px;line-height:${px}px;text-align:center;vertical-align:middle;pointer-events:none">${USE_ICON[use]}</span>`;
