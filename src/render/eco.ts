/**
 * 省エネ(2026-12-03 企画者「なんで 携帯 熱く なる？」→「画面の 細かさを 少し 下げて 影を 薄く 簡単に」→「省エネを 切り替え られる ように」)【仮】
 * 冒険の 3D: 細かさ 最大 1.5倍 → 1.1倍・影は ぼかし なしの 小さい 影(1024 → 512)。はじめは OFF(2026-12-03 企画者)。冒険の 設定で 切りかえ(スマホに 覚える)
 */
export const ECO = { pixel: 1.1, shadow: 512 };
export const ecoMode = {
  on: (() => {
    try {
      // 2026-12-03 企画者「最初は オフで いいよ」
      return localStorage.getItem('monz:eco') === '1';
    } catch {
      return false;
    }
  })(),
};
/** 切りかえて 覚える(冒険の 画面は 次に 開いた 時から。冒険の 中では DungeonView.setEco で すぐ) */
export function setEcoSaved(on: boolean): void {
  ecoMode.on = on;
  try {
    localStorage.setItem('monz:eco', on ? '1' : '0');
  } catch {
    /* 保存 できなくても 今は 切りかわる */
  }
}
