/**
 * 進化(2026-11-09 企画者: Lv.30 で 第2形態・Lv.60 で 第3形態。お世話画面の 姿が 変わる。光って 変身。名前は 絵の 名前)。
 * 進化しても レベル・ステータスは そのまま(docs/EVOLUTION.md)。MONZ RUMBLE・冒険の 姿は まだ 変えない【未確定】
 */
export const EVOLVE_LEVELS = [30, 60] as const;

/** 種族ごとの 名前(第1・第2・第3形態) */
export const EVO_NAMES: Record<string, [string, string, string]> = {
  bunk: ['BUNK', 'BUNKER', 'BUNKLORD'],
  mofu: ['MOFU', 'MOFUR', 'MOFUGARD'],
  zipp: ['ZIPP', 'ZIPRO', 'ZIPRAX'],
  puni: ['PUNI', 'PUNISH', 'PUNISHROOM'],
  klak: ['KLAK', 'KLAKER', 'KLAKTRAP'],
  riot: ['RIOT', 'RIOTER', 'RIOTRAX'],
  snek: ['SNEK', 'SNEKER', 'SNEKXUS'],
  grit: ['GRIT', 'GRITTER', 'GRITBULL'],
  vybe: ['VYBE', 'VYGA', 'VYGARD'],
  shellz: ['SHELLZ', 'SHELD', 'SHELDOZER'],
  crownie: ['CROWNIE', 'CROWNIX', 'CROWNOR'],
};

/** 何形態目か(1〜3) */
export const formOf = (level: number): 1 | 2 | 3 => (level >= EVOLVE_LEVELS[1] ? 3 : level >= EVOLVE_LEVELS[0] ? 2 : 1);

/** その レベルでの 名前 */
export const evoName = (species: string, level: number): string => EVO_NAMES[species]?.[formOf(level) - 1] ?? species.toUpperCase();

/** 形態の 名前 */
export const formName = (species: string, form: number): string => EVO_NAMES[species]?.[Math.max(1, Math.min(3, form)) - 1] ?? species.toUpperCase();

/** お世話画面の 絵の 名前(第1形態は 種族の まま・進化したら <種族>_f2 / _f3)。form = 今の 形態(1〜3) */
export const careArtId = (species: string, form: number): string => (form > 1 && EVO_NAMES[species] ? `${species}_f${Math.min(3, form)}` : species);

/**
 * 2026-12-07 企画者「進化 見れなかった。ポケモンの 進化 みたいに。レベル オーバー してても 進化 見たい。技は ちゃんと 覚えて ほしい」
 * → 形態は 保存する(進化を 見た 時に 変わる)。レベルが とどいて いても、進化を 見るまでは 前の 姿。
 * お世話画面に もどった 時に 進化の 場面(2026-12-07 企画者「とめる ボタン いらない」→ とめられない)
 */
export type EvoState = { level: number; form?: number };
/** 今の 形態(古い 保存で ない 時は 1) */
export const formNow = (m: EvoState): 1 | 2 | 3 => (m.form === 2 || m.form === 3 ? m.form : 1);
/** 次に 進化する 形態(しなければ 0) */
export const nextEvolution = (m: EvoState): 0 | 2 | 3 => {
  const now = formNow(m);
  if (now >= formOf(m.level)) return 0;
  return (now + 1) as 2 | 3;
};

/** from → to の レベルで 進化したか(進化した 形態。しなければ 0) */
export const evolvedAt = (from: number, to: number): 0 | 2 | 3 => {
  const a = formOf(from);
  const b = formOf(to);
  return b > a ? (b as 2 | 3) : 0;
};

/**
 * 進化した 時の 名前(2026-12-07 企画者「名前も そのまま だったら 進化した 名前に 変えて」)。
 * 名前が ない・前の 形態の 名前(種族の 名前)の まま なら 新しい 形態の 名前。自分で つけた 名前は そのまま
 */
export const evolvedName = (species: string, name: string | undefined, form: number): string | undefined => {
  const names = EVO_NAMES[species];
  if (!names) return name;
  const f = Math.max(1, Math.min(3, form));
  const n = (name ?? '').trim().toUpperCase();
  if (!n || names.slice(0, f - 1).some((x) => x.toUpperCase() === n) || n === species.toUpperCase()) return names[f - 1];
  return name;
};
