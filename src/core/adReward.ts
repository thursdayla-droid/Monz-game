/**
 * 広告を 見て ジェムを もらう(2026-12-07 企画者「最初は ブラウザ版で、広告を 見て ジェムが もらえる しくみ」)
 * 企画者が 決めた: 1回 100 ジェム・1日 1回・ボタンは ジェムの 数の よこ と 装備屋の 中
 */
export const AD_GEMS = 100;
export const AD_PER_DAY = 1;

/** 今日 あと 何回 見られるか(day = その日の dayKey・adDay/adN = 保存して ある 日と 回数) */
export const adLeft = (day: string, adDay?: string, adN?: number): number => Math.max(0, AD_PER_DAY - (adDay === day ? adN ?? 0 : 0));
