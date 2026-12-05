/**
 * 冒険中の スタンプ(2026-12-05 企画者「冒険中の スタンプ」「キャラの 頭の 上」「オンラインの 時だけ」)。
 * 絵は 企画者が 描いた もの(2026-12-05。元の 大きさは design/stamps/)。file が ない 時は 文字の ふきだし
 */
export type Stamp = { text: string; color: string; file?: string };
export const STAMPS: Stamp[] = [
  { text: 'よろしく！', color: '#ffd23a', file: 'assets/adventure/stamp_yoroshiku.webp' },
  // 2026-12-05 絵で ありがとう → Thanks・ナイス → Nice!・たすけて → Help!(企画者「ありがとうと ナイスは 英語に した」)
  { text: 'Thanks', color: '#b8ff1a', file: 'assets/adventure/stamp_thanks.webp' },
  { text: 'Nice!', color: '#ff2a8a', file: 'assets/adventure/stamp_nice.webp' },
  { text: 'OK！', color: '#3ac8ff', file: 'assets/adventure/stamp_ok.webp' },
  { text: 'Help!', color: '#ff2a2a', file: 'assets/adventure/stamp_help.webp' },
  { text: 'まって！', color: '#ffe83a', file: 'assets/adventure/stamp_matte.webp' },
  { text: 'GO！', color: '#ff7a1a', file: 'assets/adventure/stamp_go.webp' },
  { text: 'おつかれ！', color: '#c87aff', file: 'assets/adventure/stamp_otsukare.webp' },
];
/** 同じ 人が 続けて 出せる 間(秒) */
export const STAMP_COOL = 1.2;
/** 頭の 上に 出て いる 時間(秒) */
export const STAMP_LIFE = 2.8;
