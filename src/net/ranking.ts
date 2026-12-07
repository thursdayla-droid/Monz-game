/**
 * ミニゲームの ランキング: 自分の 記録を 受付へ 送る・フレンドの 記録を 聞く(src/core/ranking.ts)
 */
import { loadLife } from '../core/lifeSave';
import { loadProgress } from '../core/mahjong/progress';
import { STAGE_COUNT } from '../core/mahjong/stages';
import { mahjongCleared, type RankEntry, type RankScores } from '../core/ranking';
import { SlotWallet } from '../core/slot/wallet';
import { friends, hubSend, onHubMessage, onHubOpen, updateFriendNames } from './friends';

/** 今の 自分の 記録 */
export function myScores(): RankScores {
  const r = loadLife().records ?? {};
  const best = (k: string) => Math.max(0, Math.floor(r[k]?.bestScore ?? 0));
  let mahjong = 0;
  let slot = 0;
  try {
    const p = loadProgress();
    mahjong = mahjongCleared(p.stage, p.lap, STAGE_COUNT);
  } catch {
    /* なし */
  }
  try {
    slot = new SlotWallet().coins;
  } catch {
    /* なし */
  }
  return { card: best('card'), dash: best('dash'), slugger: best('slugger'), mahjong, slot };
}

/** 自分の 記録を 送る(つながって いなければ 何も しない) */
export function pushScores(): boolean {
  return hubSend({ t: 'score', s: myScores() });
}

let installed = false;
/** つながる たびに 記録を 送る(アプリを 開いた 時に 1回) */
export function installRanking(): void {
  if (installed) return;
  installed = true;
  onHubOpen(() => pushScores());
}

/** フレンドと 自分の 記録を 聞く(届いたら cb)。つながって いなければ null。返す 関数 = 聞くのを やめる */
export function askRanks(cb: (list: RankEntry[]) => void): (() => void) | null {
  const off = onHubMessage((m) => {
    if (m.t !== 'ranks' || !Array.isArray(m.list)) return;
    off();
    const list = (m.list as RankEntry[])
      .filter((e) => e && typeof e.id === 'string')
      .map((e) => ({ id: e.id, name: String(e.name ?? '').slice(0, 24) || '???', s: (e.s ?? {}) as RankScores }));
    updateFriendNames(list);
    cb(list);
  });
  pushScores();
  if (!hubSend({ t: 'rank', ids: friends().list.map((f) => f.id) })) {
    off();
    return null;
  }
  return off;
}
