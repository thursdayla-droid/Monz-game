/**
 * データの 引っ越し(2026-12-08 企画者「独自ドメインへ。既存プレイヤーが 最初から やり直す ことの ない ように。安全を 最優先」)。
 * しくみ(docs/MOVE.md):
 *  - 古い 住所で 保存を ぜんぶ まとめて 受付(server/worker.js の /move)に 預ける → 8文字の コード
 *  - 新しい 住所を ?move=<コード> で 開く → 受け取って 書きこむ(今の データは 予備に 残す)
 *  - 手で:「設定」→「データの 引っ越し」で コードを 作る/入れる(ホーム画面の アイコンから 遊んで いる 人 用)
 *  - 自動で 新しい 住所へ 送るのは MOVE.redirect が true の 時だけ(確認が 終わるまで false)
 */
import { applyMove, cleanCode, hasSave, isMoveCode, isPack, makePack, movedWith, summarize, type ListStore, type MovePack, type MoveSummary } from '../core/move';
import { ONLINE_URL } from './online';
import { UI_FONT } from '../ui/paint';

/**
 * 引っ越しの 設定【未確定】
 * - home: 新しい 住所(企画者が ドメインを 取ったら 入れる。例 'https://monz-xxxx.com/')
 * - old: 古い 住所(ここで 開いたら 新しい 住所へ 送る)
 * - redirect: 古い 住所から 自動で 新しい 住所へ 送るか(2026-12-08 企画者「動作確認が 完了するまで 既存URLを 維持」→ まだ false)
 */
export const MOVE = { home: '', old: ['thursdayla-droid.github.io'], redirect: false };

/** 古い 住所から 送り出した 印(もう 一度 開いても 古い データで 上書き しない) */
const OUT_KEY = 'monz:movedOut';
const STAY_KEY = 'monz:moveStay';

const http = (): string => ((window as { __MONZ_NET?: string }).__MONZ_NET ?? ONLINE_URL).replace(/^ws/, 'http');
const store = (): ListStore | null => {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
};

/** 今の 保存を 預けて コードを もらう(失敗は null) */
export async function uploadMove(): Promise<string | null> {
  const s = store();
  if (!s) return null;
  const pack = makePack(s, location.host);
  try {
    const r = await fetch(`${http()}/move`, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(pack) });
    if (!r.ok) return null;
    const code = String((await r.json())?.code ?? '');
    return isMoveCode(code) ? code : null;
  } catch {
    return null;
  }
}

/** コードで 受け取る(ない・こわれて いる 時は null) */
export async function downloadMove(code: string): Promise<MovePack | null> {
  if (!isMoveCode(code)) return null;
  try {
    const r = await fetch(`${http()}/move/${code}`, { cache: 'no-store' });
    if (!r.ok) return null;
    const p = await r.json();
    return isPack(p) && summarize(p.data) ? p : null;
  } catch {
    return null;
  }
}

const sumText = (s: MoveSummary | null): string => (s ? `${s.name || s.species.toUpperCase()}　Lv.${s.level}<br>コイン ${s.coins.toLocaleString()}　💎 ${s.gems.toLocaleString()}${s.friendId ? `<br><small>フレンド番号 ${s.friendId.slice(0, 4)} ${s.friendId.slice(4)}</small>` : ''}` : 'データなし');

/** 画面の 上に 出す 板 */
function sheet(): { el: HTMLDivElement; box: HTMLDivElement } {
  const el = document.createElement('div');
  el.style.cssText = `position:fixed;inset:0;z-index:9999;background:#0d0614f2;display:flex;align-items:center;justify-content:center;font:900 16px ${UI_FONT};color:#fff;text-align:center;padding:16px;box-sizing:border-box`;
  const box = document.createElement('div');
  box.style.cssText = 'background:#1e1430;border:3px solid #ffd23a;border-radius:18px;padding:18px;width:min(380px,100%);box-sizing:border-box';
  el.appendChild(box);
  document.body.appendChild(el);
  return { el, box };
}
/** 文字の 形(innerHTML の style="…" に 入れるので " を ' に) */
const F = UI_FONT.replace(/"/g, "'");
const btnCss = `display:block;width:100%;margin:8px 0;font:900 16px ${F};padding:12px;border-radius:12px;border:3px solid #16101c;background:#ffd23a;color:#16101c`;
const subCss = `display:block;width:100%;margin:8px 0;font:900 14px ${F};padding:9px;border-radius:12px;border:2px solid #ffffff60;background:#2a2040;color:#fff`;

/** 届いた データを 書きこむ(今の データが ある 時は どちらを 使うか 聞く)。書きこんだら true */
export function askApply(pack: MovePack, code: string): Promise<boolean> {
  const s = store();
  if (!s) return Promise.resolve(false);
  if (!hasSave(s)) return Promise.resolve(applyMove(s, pack, code));
  return new Promise((done) => {
    const { el, box } = sheet();
    const card = (t: string, body: string, cls: string) => `<button class="${cls}" style="${btnCss};text-align:left;line-height:1.5"><span style="font-size:13px">${t}</span><br>${body}</button>`;
    box.innerHTML = `<div style="font-size:20px;color:#ffd23a;margin-bottom:6px">データの 引っ越し</div><div style="font-size:13px;margin-bottom:8px">どちらの データで 遊ぶ？<br><small style="color:#c8bcd8">えらばなかった ほうも この スマホに 残します</small></div>
      ${card('引っ越して きた データ', sumText(summarize(pack.data)), 'useNew')}
      ${card('この 住所の 今の データ', sumText(summarize(makePack(s, '').data)), 'useOld').replace(btnCss, subCss)}`;
    (box.querySelector('.useNew') as HTMLElement).onclick = () => {
      el.remove();
      done(applyMove(s, pack, code));
    };
    (box.querySelector('.useOld') as HTMLElement).onclick = () => {
      // 使わない 時も 同じ コードを 2回 聞かない
      try {
        s.setItem('monz:moved', JSON.stringify({ code, from: pack.from, at: Date.now(), skipped: true }));
      } catch {
        /* 保存 できなくても 続ける */
      }
      el.remove();
      done(false);
    };
  });
}

const dropParam = (): string => {
  const u = new URL(location.href);
  u.searchParams.delete('move');
  return u.toString();
};

/**
 * ゲームを 始める 前に 呼ぶ。引っ越しの 仕事が ある 時は true(ゲームは 始めない。終わったら 読み直す)。
 * 1) 新しい 住所で ?move=<コード> → 受け取って 書きこむ
 * 2) 古い 住所で MOVE.redirect が true → 預けて 新しい 住所へ
 */
export function moveGate(): boolean {
  // 開発中の 確認だけ: 住所の 設定を 差しかえる
  if (import.meta.env.DEV) Object.assign(MOVE, (window as { __MONZ_MOVE?: Partial<typeof MOVE> }).__MONZ_MOVE ?? {});
  const s = store();
  const q = new URLSearchParams(location.search);
  const code = cleanCode(q.get('move') ?? '');
  if (q.has('move')) {
    if (!s || !isMoveCode(code) || movedWith(s, code)) {
      location.replace(dropParam());
      return true;
    }
    const { el, box } = sheet();
    box.innerHTML = '<div style="font-size:18px">データを 受け取って います…</div>';
    void downloadMove(code).then(async (pack) => {
      if (!pack) {
        box.innerHTML = `<div style="font-size:18px;margin-bottom:8px">データを 受け取れませんでした</div><div style="font-size:13px;color:#c8bcd8">通信を たしかめて もう一度。<br>前の データは 前の 住所に 残って います。</div><button class="again" style="${btnCss}">もう一度</button><button class="skip" style="${subCss}">今は このまま 遊ぶ</button>`;
        (box.querySelector('.again') as HTMLElement).onclick = () => location.reload();
        (box.querySelector('.skip') as HTMLElement).onclick = () => location.replace(dropParam());
        return;
      }
      el.remove();
      await askApply(pack, code);
      location.replace(dropParam());
    });
    return true;
  }
  if (MOVE.redirect && MOVE.home && MOVE.old.includes(location.hostname) && s) {
    let stay = false;
    try {
      stay = sessionStorage.getItem(STAY_KEY) === '1';
    } catch {
      stay = false;
    }
    if (stay) return false;
    const go = (c = '') => location.replace(MOVE.home + (c ? `?move=${c}` : ''));
    // まだ 育てて いない・もう 送った → そのまま 新しい 住所へ(古い データで 上書き しない)
    if (!hasSave(s) || s.getItem(OUT_KEY)) {
      go();
      return true;
    }
    const { box } = sheet();
    const run = () => {
      box.innerHTML = '<div style="font-size:18px">新しい 住所へ 引っ越して います…</div><div style="font-size:13px;color:#c8bcd8;margin-top:8px">データは そのまま 持って いきます</div>';
      void uploadMove().then((c) => {
        if (c) {
          try {
            s.setItem(OUT_KEY, JSON.stringify({ code: c, at: Date.now() }));
          } catch {
            /* 印が 書けなくても 送る */
          }
          go(c);
          return;
        }
        box.innerHTML = `<div style="font-size:18px;margin-bottom:8px">引っ越しが できませんでした</div><div style="font-size:13px;color:#c8bcd8">通信を たしかめて もう一度。<br>データは 消えて いません。</div><button class="again" style="${btnCss}">もう一度</button><button class="stay" style="${subCss}">今は ここで 遊ぶ</button>`;
        (box.querySelector('.again') as HTMLElement).onclick = run;
        (box.querySelector('.stay') as HTMLElement).onclick = () => {
          try {
            sessionStorage.setItem(STAY_KEY, '1');
          } catch {
            /* その 時は 毎回 聞く */
          }
          location.reload();
        };
      });
    };
    run();
    return true;
  }
  return false;
}

/** 「設定」→「データの 引っ越し」(手で: コードを 作る・入れる) */
export function openMovePanel(): void {
  const { el, box } = sheet();
  const home = () => {
    box.innerHTML = `<div style="font-size:20px;color:#ffd23a;margin-bottom:6px">データの 引っ越し</div><div style="font-size:13px;color:#c8bcd8;margin-bottom:6px">べつの 住所・べつの アプリへ<br>今の データを そのまま 持って いけます</div>
      <button class="mk" style="${btnCss}">コードを 作る<br><small style="font-size:11px">（今の データを 送る がわ）</small></button>
      <button class="in" style="${btnCss};background:#7ad8ff">コードを 入れる<br><small style="font-size:11px">（データを 受け取る がわ）</small></button>
      <button class="x" style="${subCss}">とじる</button>`;
    (box.querySelector('.x') as HTMLElement).onclick = () => el.remove();
    (box.querySelector('.mk') as HTMLElement).onclick = () => {
      box.innerHTML = '<div style="font-size:18px">コードを 作って います…</div>';
      void uploadMove().then((c) => {
        box.innerHTML = c
          ? `<div style="font-size:15px;margin-bottom:6px">引っ越しの コード</div><div style="font:900 34px ui-monospace,monospace;letter-spacing:4px;color:#ffd23a;margin:6px 0;user-select:all;-webkit-user-select:all">${c.slice(0, 4)} ${c.slice(4)}</div><div style="font-size:12px;color:#c8bcd8;margin-bottom:6px">受け取る がわで「コードを 入れる」に 入れてね。<br>30日 使えます。この スマホの データは 消えません。</div><button class="x" style="${subCss}">とじる</button>`
          : `<div style="font-size:16px;margin-bottom:8px">コードを 作れませんでした。<br><small>通信を たしかめて もう一度。</small></div><button class="back" style="${subCss}">もどる</button>`;
        (box.querySelector('.x') as HTMLElement | null)?.addEventListener('click', () => el.remove());
        (box.querySelector('.back') as HTMLElement | null)?.addEventListener('click', home);
      });
    };
    (box.querySelector('.in') as HTMLElement).onclick = () => {
      box.innerHTML = `<div style="font-size:16px;margin-bottom:8px">引っ越しの コード（8文字）</div><input class="cd" maxlength="9" autocapitalize="characters" autocomplete="off" style="font:900 28px ui-monospace,monospace;letter-spacing:3px;text-align:center;width:100%;box-sizing:border-box;padding:8px;border-radius:10px;border:3px solid #16101c"><div class="msg" style="font-size:13px;color:#ff8aa0;min-height:1.4em;margin:6px 0"></div><button class="ok" style="${btnCss}">受け取る</button><button class="back" style="${subCss}">もどる</button>`;
      const inp = box.querySelector('.cd') as HTMLInputElement;
      const msg = box.querySelector('.msg') as HTMLElement;
      inp.focus();
      (box.querySelector('.back') as HTMLElement).onclick = home;
      (box.querySelector('.ok') as HTMLElement).onclick = () => {
        const c = cleanCode(inp.value);
        if (!isMoveCode(c)) {
          msg.textContent = 'コードが ちがいます';
          return;
        }
        msg.style.color = '#fff';
        msg.textContent = '受け取って います…';
        void downloadMove(c).then(async (pack) => {
          if (!pack) {
            msg.style.color = '#ff8aa0';
            msg.textContent = 'データが 見つかりません（コード・通信を たしかめて）';
            return;
          }
          el.remove();
          if (await askApply(pack, c)) location.reload();
        });
      };
    };
  };
  home();
}
