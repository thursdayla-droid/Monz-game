/**
 * 冒険中の スタンプ(2026-12-05 企画者「冒険中の スタンプ」「キャラの 頭の 上」「オンラインの 時だけ」)。
 * 絵は 企画者が 描いて 送る → それまでは 文字の ふきだし【仮】。絵が 来たら file に 入れる(public/assets/adventure/stamps/)
 */
export type Stamp = { text: string; color: string; file?: string };
export const STAMPS: Stamp[] = [
  { text: 'よろしく！', color: '#ffd23a' },
  { text: 'ありがとう！', color: '#7aff9a' },
  { text: 'ナイス！', color: '#ffb0d8' },
  { text: 'こっち！', color: '#7ad8ff' },
  { text: 'たすけて！', color: '#ff7a7a' },
  { text: 'まって！', color: '#ffe08a' },
  { text: 'いくよ！', color: '#ff9a3a' },
  { text: 'おつかれ！', color: '#c8a8ff' },
];
/** 同じ 人が 続けて 出せる 間(秒) */
export const STAMP_COOL = 1.2;
/** 頭の 上に 出て いる 時間(秒) */
export const STAMP_LIFE = 2.8;
