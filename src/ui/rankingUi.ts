/**
 * ミニゲームの ランキングの 画面(2026-12-07 企画者「ミニゲーム 一つ 一つに ランキング。フレンドと 競い合いたい」)。
 * ミニゲームを 選ぶ 画面の 看板の「ランキング」から 開く。上の タブで ゲームを 切りかえ。フレンド だけ・ずっとの 記録
 */
import * as Phaser from 'phaser';
import { audio } from '../audio/engine';
import { MINIGAMES } from '../core/modes';
import { RANK_GAMES, rankRows, rankText, withFriends, type RankEntry, type RankGame } from '../core/ranking';
import { friends } from '../net/friends';
import { askRanks, myScores, pushScores } from '../net/ranking';
import { UI_FONT } from './paint';

const CSS = `
.rnk{position:fixed;inset:0;z-index:9000;background:#0d0614c8;display:flex;align-items:center;justify-content:center;font:700 15px ${UI_FONT};color:#16101c;-webkit-user-select:none;user-select:none}
.rnk .pn{background:#fbf1dc;border:5px solid #16101c;border-radius:22px;padding:14px 14px 12px;width:min(92vw,460px);height:min(82vh,640px);box-sizing:border-box;position:relative;display:flex;flex-direction:column}
.rnk h2{margin:0 0 8px;font:900 22px ${UI_FONT};text-align:center}
.rnk .x{position:absolute;right:10px;top:10px;font:900 15px ${UI_FONT};border:3px solid #16101c;border-radius:12px;background:#fff;padding:4px 10px;color:#16101c}
.rnk .tabs{display:grid;grid-template-columns:repeat(5,1fr);gap:4px;flex:none}
.rnk .tabs button{font:900 11px ${UI_FONT};border:3px solid #16101c;border-radius:10px;background:#fff;color:#16101c;padding:6px 2px;line-height:1.15;min-height:42px}
.rnk .tabs button.on{background:#ffd23a}
.rnk .say{font-size:13px;text-align:center;margin:8px 0 4px;color:#6a3a00;min-height:18px;flex:none}
.rnk .list{flex:1;min-height:0;overflow:auto}
.rnk .row{display:flex;align-items:center;gap:8px;background:#fff;border:3px solid #16101c;border-radius:12px;padding:6px 10px;margin:4px 0}
.rnk .row.me{background:#fff3b0}
.rnk .pl{flex:none;width:34px;height:34px;border-radius:50%;display:flex;align-items:center;justify-content:center;font:900 16px ${UI_FONT};background:#e6dcc8}
.rnk .pl.p1{background:#ffd23a}.rnk .pl.p2{background:#d6dbe4}.rnk .pl.p3{background:#e8a86a}
.rnk .nm{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:900}
.rnk .sc{flex:none;font:900 16px ${UI_FONT};font-variant-numeric:tabular-nums}
.rnk .no{font-size:12px;color:#8a7a9a}
.rnk .empty{font-size:13px;color:#6a5a7a;text-align:center;padding:10px}
`;
let cssDone = false;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** ランキングを 開く(game = 最初に 見せる ゲーム) */
export function openRanking(first: RankGame): void {
  if (!cssDone) {
    cssDone = true;
    const st = document.createElement('style');
    st.textContent = CSS;
    document.head.appendChild(st);
  }
  document.querySelector('.rnk')?.remove();
  const ov = document.createElement('div');
  ov.className = 'rnk';
  ov.innerHTML = '<div class="pn"></div>';
  document.body.appendChild(ov);
  const pn = ov.querySelector('.pn') as HTMLElement;
  let game: RankGame = first;
  const myId = friends().id;
  /** 受付から 来た 記録(来るまでは 自分だけ) */
  let list: RankEntry[] | null = null;
  let say = 'フレンドの 記録を 読みこみ中…';
  const title = (g: RankGame) => MINIGAMES.find((m) => m.id === g)?.title ?? g;
  const draw = () => {
    const keep = (pn.querySelector('.list') as HTMLElement | null)?.scrollTop ?? 0;
    const fl = friends().list;
    const src: RankEntry[] = withFriends(list ?? [{ id: myId, name: 'あなた', s: myScores() }], fl);
    const rows = rankRows(src, game, myId);
    const others = fl.length;
    const none = rows.some((r) => !r.me && r.place === 0);
    pn.innerHTML = `<button class="x">とじる</button><h2>ランキング</h2>
      <div class="tabs">${RANK_GAMES.map((g) => `<button data-g="${g}" class="${g === game ? 'on' : ''}">${esc(title(g))}</button>`).join('')}</div>
      <div class="say">${esc(say)}</div>
      <div class="list">${rows
        .map((r) => `<div class="row ${r.me ? 'me' : ''}"><span class="pl ${r.place && r.place <= 3 ? `p${r.place}` : ''}">${r.place || '－'}</span><span class="nm">${esc(r.me ? `${r.name}（あなた）` : r.name)}</span><span class="sc">${r.place ? rankText(game, r.score) : '<span class="no">記録なし</span>'}</span></div>`)
        .join('')}${!others ? '<div class="empty">まだ フレンドが いない。<br>フレンドを ふやして 競い合おう！</div>' : none ? '<div class="empty">記録なし ＝ まだ 遊んで いないか、<br>新しい ゲームを まだ 開いて いない フレンド</div>' : ''}</div>`;
    (pn.querySelector('.list') as HTMLElement).scrollTop = keep;
    pn.querySelector('.x')!.addEventListener('click', () => {
      audio.se('back');
      stop?.();
      ov.remove();
    });
    pn.querySelectorAll<HTMLButtonElement>('.tabs button').forEach((b) =>
      b.addEventListener('click', () => {
        game = b.dataset.g as RankGame;
        audio.se('tap');
        draw();
        (pn.querySelector('.list') as HTMLElement).scrollTop = 0;
      }),
    );
  };
  const stop = askRanks((l) => {
    list = l;
    say = 'フレンドと 自分の 一番 いい 記録';
    draw();
  });
  if (!stop) say = 'つながって いないので、自分の 記録 だけ';
  else
    window.setTimeout(() => {
      if (list || !ov.isConnected) return;
      say = 'フレンドの 記録を 読めなかった（自分の 記録 だけ）';
      draw();
    }, 6000);
  draw();
}

/**
 * ミニゲームの タイトル画面の「🏆 ランキング」ボタン(2026-12-07 企画者「ミニゲーム選択画面 じゃなくて ミニゲームの タイトル画面に」)
 */
export function rankButton(scene: Phaser.Scene, x: number, y: number, game: RankGame, size = 34, origin: [number, number] = [0.5, 0.5]): Phaser.GameObjects.Text {
  const b = scene.add
    .text(x, y, '  🏆 ランキング  ', { fontFamily: UI_FONT, fontSize: `${size}px`, fontStyle: '900', color: '#16101c', backgroundColor: '#ffd23a', padding: { x: Math.round(size * 0.4), y: Math.round(size * 0.3) } })
    .setOrigin(origin[0], origin[1])
    .setDepth(30)
    .setInteractive({ useHandCursor: true });
  // タイトルに もどる たびに 新しい 記録を 送る(フレンドの 画面に すぐ 出る ように)
  pushScores();
  b.on('pointerdown', (_p: Phaser.Input.Pointer, _x: number, _y: number, ev: Phaser.Types.Input.EventData) => {
    ev.stopPropagation();
    audio.unlock();
    audio.se('tap');
    openRanking(game);
  });
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => document.querySelector('.rnk')?.remove());
  return b;
}
