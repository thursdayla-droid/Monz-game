/**
 * ミニゲームの ランキング(2026-12-07 企画者「ミニゲーム 一つ 一つに ランキング。フレンドと 競い合いたい」)。
 * フレンド だけ・ずっとの 一番 いい 記録。ROYAL JACKPOT は 今 持って いる ロイヤルコイン。
 * 記録は 受付(server/worker.js の Hub)に 置く。見る 場所は ミニゲームを 選ぶ 画面
 */
export const RANK_GAMES = ['card', 'dash', 'slugger', 'mahjong', 'slot'] as const;
export type RankGame = (typeof RANK_GAMES)[number];
export type RankScores = Partial<Record<RankGame, number>>;
export interface RankEntry {
  id: string;
  name: string;
  s: RankScores;
}
export interface RankRow {
  id: string;
  name: string;
  score: number;
  /** 順位(同じ 点は 同じ 順位)。記録 なし = 0 */
  place: number;
  me: boolean;
}

/** 1つの ゲームの 順位。2026-12-07 企画者「フレンドが 表示されて ない」→ 記録の ない フレンドも 下に 出す(順位 0 = 記録 なし) */
export function rankRows(list: readonly RankEntry[], game: RankGame, myId: string): RankRow[] {
  const rows = list
    .map((e) => ({ id: e.id, name: e.name, score: Math.max(0, Math.floor(Number(e.s?.[game]) || 0)), me: e.id === myId }))
    .sort((a, b) => b.score - a.score || Number(b.me) - Number(a.me));
  let place = 0;
  let prev = -1;
  return rows.map((r, i) => {
    if (r.score !== prev) place = i + 1;
    prev = r.score;
    return { ...r, place: r.score > 0 ? place : 0 };
  });
}

/** 受付の 記録に フレンド全員を 足す(まだ 記録を 送って いない フレンドも 名前だけ 出す) */
export function withFriends(list: readonly RankEntry[], friendList: readonly { id: string; name: string }[]): RankEntry[] {
  const out = [...list];
  for (const f of friendList) if (!out.some((e) => e.id === f.id)) out.push({ id: f.id, name: f.name || '???', s: {} });
  return out;
}

/** 点の 見せ方 */
export function rankText(game: RankGame, n: number): string {
  const v = Math.max(0, Math.floor(n)).toLocaleString();
  if (game === 'card') return `${v} 枚`;
  if (game === 'dash') return `${v} m`;
  if (game === 'slugger') return `${v} 点`;
  if (game === 'mahjong') return `${v} ステージ`;
  return `${v} コイン`;
}

/** 麻雀クエストの 記録 = クリアした ステージの 数(周回を ふくむ) */
export function mahjongCleared(stage: number, lap: number, stageCount: number): number {
  return Math.max(0, (Math.max(1, lap) - 1) * stageCount + Math.max(0, stage));
}
