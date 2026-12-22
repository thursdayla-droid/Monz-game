/**
 * 広告を 見せる(2026-12-07 企画者「広告を 見て ジェム」)。
 * 本物の 広告: Google AdSense の H5 Games Ads(ゲーム用の 広告。ほうびの 広告 = type 'reward')。
 *   企画者の 申しこみが 通ったら index.html に 広告の しかけ(adsbygoogle.js と adBreak/adConfig)を 入れる → window.adBreak が ある 時は 本物を 出す。
 * 【仮】申しこみが 通るまでは「広告の かわり」の 画面(5秒 待つ)。
 */
import { UI_FONT } from '../ui/paint';

/**
 * 2026-12-22 企画者「広告を 見る ボタン まだ 使用 できない から、消さなくて いい から、押せなく しといて」
 * → false の 間は 広告の ボタン(街の 📺・装備屋・ガチャ・復活)を 灰色で 押せなく する。広告が 使える ように なったら true
 */
export const AD_READY = false;
/** 押せない 時の ボタンの 見た目(灰色・「準備中」) */
export const AD_OFF_ATTR = AD_READY ? '' : 'disabled data-adoff="1"';
export const AD_OFF_STYLE = AD_READY ? '' : 'filter:grayscale(1);opacity:.5;pointer-events:none;';

type AdBreak = (o: { type: 'reward'; name: string; beforeAd?: () => void; afterAd?: () => void; beforeReward: (show: () => void) => void; adDismissed: () => void; adViewed: () => void; adBreakDone?: (p: { breakStatus: string }) => void }) => void;

/** 広告を 最後まで 見たら true */
/** 広告を 最後まで 見たら true。done = 見終わった あとの ボタンの 文字(仮の 画面) */
export function showRewardedAd(root: HTMLElement, done = 'ジェムを もらう'): Promise<boolean> {
  const adBreak = (window as unknown as { adBreak?: AdBreak }).adBreak;
  if (adBreak) {
    return new Promise((done) => {
      let viewed = false;
      let shown = false;
      adBreak({
        type: 'reward',
        name: 'gems',
        beforeReward: (show) => {
          shown = true;
          show();
        },
        adDismissed: () => done(false),
        adViewed: () => {
          viewed = true;
          done(true);
        },
        // 広告が なかった 時など
        adBreakDone: () => {
          if (!shown || !viewed) done(viewed);
        },
      });
    });
  }
  return stand(root, done);
}

/** 【仮】広告の かわり(5秒) */
function stand(root: HTMLElement, label: string): Promise<boolean> {
  return new Promise((done) => {
    const ov = document.createElement('div');
    ov.style.cssText = `position:absolute;inset:0;z-index:60;background:#0b0712f2;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;font:900 16px ${UI_FONT};color:#fff;text-align:center;pointer-events:auto`;
    ov.innerHTML = `<div style="font-size:13px;color:#c8bcd8">広告（仮）</div>
      <div style="width:300px;height:190px;border:3px solid #ffffff60;border-radius:16px;background:linear-gradient(160deg,#3a2a60,#16101c);display:flex;align-items:center;justify-content:center;font-size:22px">ここに 広告が 出ます</div>
      <div class="ct" style="font-size:18px"></div>
      <button class="no">やめる</button>`;
    root.appendChild(ov);
    const ct = ov.querySelector('.ct') as HTMLElement;
    const no = ov.querySelector('.no') as HTMLButtonElement;
    no.style.cssText = `font:900 16px ${UI_FONT};padding:8px 22px;border-radius:12px;border:3px solid #16101c;background:#2a2040;color:#fff`;
    let left = 5;
    const end = (ok: boolean) => {
      clearInterval(t);
      ov.remove();
      done(ok);
    };
    let ready = false;
    no.addEventListener('click', () => end(ready));
    const tick = () => {
      ct.textContent = left > 0 ? `あと ${left} 秒` : '';
      if (left <= 0) {
        clearInterval(t);
        ready = true;
        no.textContent = label;
        no.style.background = '#ffd23a';
        no.style.color = '#16101c';
      }
      left--;
    };
    const t = setInterval(tick, 1000);
    tick();
  });
}
