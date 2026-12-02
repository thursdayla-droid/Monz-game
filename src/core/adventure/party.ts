/**
 * オンラインの パーティで 敵を 倒した 時の ごほうびの 分け方(2026-12-02 企画者「パーティに 公平に 経験値と コインを 分けて。
 * レベル 離れすぎてる 場合は うまく 調整」)。オンラインは まだ ない ので、分け方の 計算 だけ【仮】。
 * - 誰が 倒しても、全員で 同じだけ 分ける(合計 ÷ 人数・はしたは 切り上げ)
 * - 経験値: パーティで いちばん 高い レベルより 大きく 低い 人は、もらえる 量が 減る(強い 人に 連れて いって もらう だけで 一気に 上がらない ように)
 *   差 10 まで = そのまま・11〜20 = 半分・21 以上 = 1割【仮】
 * - コイン: レベルに 関係なく みんな 同じ
 */
export const PARTY_SHARE = { full: 10, half: 20, halfRate: 0.5, lowRate: 0.1 };

export function splitReward(exp: number, coins: number, levels: number[]): { exp: number; coins: number }[] {
  const n = Math.max(1, levels.length);
  const top = Math.max(...levels, 1);
  const eachExp = Math.ceil(exp / n);
  const eachCoins = Math.ceil(coins / n);
  return levels.map((lv) => {
    const gap = top - lv;
    const rate = gap <= PARTY_SHARE.full ? 1 : gap <= PARTY_SHARE.half ? PARTY_SHARE.halfRate : PARTY_SHARE.lowRate;
    return { exp: Math.max(eachExp > 0 ? 1 : 0, Math.floor(eachExp * rate)), coins: eachCoins };
  });
}
