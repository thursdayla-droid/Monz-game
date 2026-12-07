import * as Phaser from 'phaser';
import { audio } from '../audio/engine';
import { loadLife } from '../core/lifeSave';
import { MINIGAME_SLOTS, MINIGAMES } from '../core/modes';
import { drawArcadeWall, drawGameCard, drawTitleSign } from '../ui/minigameArt';
import { canvasTexture, canvasTextureOnce, UI_FONT } from '../ui/paint';
import { drawPanel } from '../ui/homeArt';
import { homeIconKey } from './HomeScene';
import { preloadPacks } from '../render/packs';
import { fillSize } from '../ui/viewport';
import { RANK_GAMES, type RankGame } from '../core/ranking';
import { openRanking } from '../ui/rankingUi';
import { pushScores } from '../net/ranking';

const W = 720;
const H = 1280;
const CARD = { w: 660, h: 176, gap: 22, top: 300 };

/**
 * 企画者のセレクト画面の絵(design/minigame/select.png)。押せる場所は、この絵の座標で決める。
 * 2026-11-08 全画面用の 縦長の 絵(852x1846)に 作り直し(前の 絵 941x1671 は unused/)
 */
export const SELECT_IMAGE = 'mg:select';
const ART = { w: 852, h: 1846 };
const ART_BACK = [26, 128, 238, 204];
/** 上から MONZ CARD・ダッシュモンズ・？？？×3 の看板 */
const ART_CARDS = [
  [33, 494, 822, 691],
  [33, 723, 822, 924],
  [33, 954, 822, 1140],
  [33, 1165, 822, 1353],
  [33, 1375, 822, 1562],
];
/**
 * 看板を 同じ 高さ・同じ すき間に そろえた 場所(2026-11-23 企画者「バランス よく 全部 一緒の サイズ」)。
 * 背景の 絵の 枠(ART_CARDS)は 少しずつ 大きさと 間が ちがうので、上から 下まで(494〜1562)を 5等分
 */
const EVEN_GAP = 24;
const EVEN_H = (ART_CARDS[4][3] - ART_CARDS[0][1] - EVEN_GAP * 4) / 5;
const EVEN_CARDS = ART_CARDS.map(([x0, , x1], i) => [x0, ART_CARDS[0][1] + i * (EVEN_H + EVEN_GAP), x1, ART_CARDS[0][1] + i * (EVEN_H + EVEN_GAP) + EVEN_H]);
/** 企画者の絵に名前まで描いてあるゲームの数(これより後のゲームは、？？？の上に名前を重ねて出す) */
const ART_PAINTED = 2;
/** 看板の中の「？？？・説明」と「SOON」の場所(看板の左上からの位置) */
const ART_SLOT_TEXT = [300, 30, 620, 172];
const ART_SLOT_SOON = [620, 10, 770, 110];

/**
 * あとから届いた看板の絵(ゲームの id ごと)。frame: 絵の中の黄色い枠の位置(元の絵の大きさ srcW での座標)。
 * セレクト画面の枠に、この枠がぴったり重なるように置く
 */
export const SELECT_CARD_ART: Record<string, { key: string; file: string; srcW: number; frame: [number, number, number, number] }> = {
  slugger: { key: 'mg:card:slugger', file: 'assets/minigame/select_slugger.webp', srcW: 2172, frame: [29, 141, 2139, 672] },
  // 2026-11-09 企画者の 麻雀クエストの 看板(3ピンの 丸を 直した。元の 絵 design/mahjong/select_sign_original.png)
  mahjong: { key: 'mg:card:mahjong_v2', file: 'assets/minigame/select_mahjong_v2.webp', srcW: 2172, frame: [13, 15, 2157, 703] },
  // 2026-11-12 企画者の ROYAL JACKPOT の 看板(元の 絵 design/slot/select_sign_original.png)。紫 → 青に 変えた(前の 絵は unused/slot/)
  slot: { key: 'mg:card:slot_v2', file: 'assets/minigame/select_slot_v2.webp', srcW: 2172, frame: [13, 15, 2158, 704] },
};

/** 看板の 絵が まだで、ロゴの 絵だけ ある ゲーム(？？？の 看板に ロゴを のせる)。2026-11-10 ROYAL JACKPOT */
export const SELECT_LOGO_ART: Record<string, { key: string; file: string }> = {
  slot: { key: 'mg:logo:slot', file: 'assets/minigame/logo_slot.webp' },
};

/** 絵に描いてある「0」を隠して、本当のコインの数を出す場所 */
const ART_COIN_NUMBER = [650, 140, 772, 190];

/**
 * ミニゲームのセレクト画面(お世話画面の「ミニゲーム」から開く)。
 * 遊ぶゲームを選ぶ専用の画面。ゲームの一覧(src/core/modes.ts)から看板を並べる。目標5種類なので、決まっていない枠は「？？？」。
 * 絵は企画者のデザイン(2026-10-20)。読み込めなかったときだけ、プログラムで描いた仮の絵を出す。
 */
export class MinigameSelectScene extends Phaser.Scene {
  constructor() {
    super('MinigameSelect');
  }

  preload(): void {
    preloadPacks(this, ['minigame', 'home']);
  }

  create(): void {
    if (this.textures.exists(SELECT_IMAGE)) this.buildFromArt();
    else this.buildDrawn();
    this.cameras.main.fadeIn(250, 0, 0, 0);
    audio.playBgm('home');
    // 遊んで もどって きた 時に 記録を 送る(ランキング)
    pushScores();
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => document.querySelector('.rnk')?.remove());
  }

  /** 企画者の絵で作る */
  private buildFromArt(): void {
    // 全画面: 絵の 形の まま 横はばに 合わせる(画面が 絵より 長ければ 下は 背景色)
    const sx = W / ART.w;
    const sy = sx;
    const tall = Math.max(fillSize(this, { w: W, h: H }, { minRatio: 0.4, maxRatio: W / H }).h, H);
    this.scale.setGameSize(W, tall);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.scale.setGameSize(W, H));
    this.cameras.main.setBackgroundColor('#0b0a18');
    this.add.image(0, 0, SELECT_IMAGE).setOrigin(0, 0).setDisplaySize(W, ART.h * sy);
    const zone = ([x0, y0, x1, y1]: number[], onTap: (z: Phaser.GameObjects.Rectangle) => void) => {
      const z = this.add.rectangle(x0 * sx, y0 * sy, (x1 - x0) * sx, (y1 - y0) * sy, 0xffffff, 0).setOrigin(0, 0).setInteractive({ useHandCursor: true });
      z.on('pointerdown', () => onTap(z));
      return z;
    };
    // 押したところが一瞬光る
    const flash = (z: Phaser.GameObjects.Rectangle) => {
      z.setFillStyle(0xffffff, 0.25);
      this.tweens.add({ targets: z, fillAlpha: 0, duration: 220 });
    };
    zone(ART_BACK, (z) => {
      flash(z);
      this.leave();
    });
    // 看板を そろえた 場所に 置きなおす(背景の 枠は かくす)
    const place = (art: { key: string; srcW: number; frame: number[] }, box: number[]) => {
      const [ax0, ay0, ax1, ay1] = box;
      const [fx0, fy0, fx1, fy1] = art.frame;
      const kx = ((ax1 - ax0) * sx) / (fx1 - fx0);
      const ky = ((ay1 - ay0) * sy) / (fy1 - fy0);
      const img = this.add.image(0, 0, art.key).setOrigin(0, 0);
      img.setScale((kx * art.srcW) / img.width, (ky * art.srcW) / img.width);
      img.setPosition(ax0 * sx - fx0 * kx, ay0 * sy - fy0 * ky);
      const r = img.width / art.srcW;
      const glow = 14;
      img.setCrop((fx0 - glow) * r, (fy0 - glow) * r, (fx1 - fx0 + glow * 2) * r, (fy1 - fy0 + glow * 2) * r);
    };
    const hide = ([x0, y0, x1, y1]: number[]) => this.add.rectangle((x0 - 10) * sx, (y0 - 10) * sy, (x1 - x0 + 20) * sx, (y1 - y0 + 20) * sy, 0x0b0a12, 1).setOrigin(0, 0);
    ART_CARDS.forEach((box, i) => {
      const g = MINIGAMES[i];
      const art = g && SELECT_CARD_ART[g.id];
      if (i < ART_PAINTED || (art && this.textures.exists(art.key))) hide(box);
    });
    ART_CARDS.forEach((box, i) => {
      if (i < ART_PAINTED) place({ key: SELECT_IMAGE, srcW: ART.w, frame: box }, EVEN_CARDS[i]);
    });
    EVEN_CARDS.forEach((box, i) => {
      const g = MINIGAMES[i];
      zone(box, (z) => {
        flash(z);
        if (g?.ready && g.scene) {
          audio.se('next');
          this.scene.start(g.scene);
        } else {
          audio.se('tap', { pitch: 0.8 });
          this.cameras.main.shake(120, 0.003);
          if (g) this.toast(`${g.title}は じゅんび中！`);
        }
      });
    });
    // 企画者の絵に描いてないゲーム: 看板の絵があればそれ、なければ ？？？と SOON を隠して名前を出す(【仮】)
    ART_CARDS.forEach(([bx0, by0], i) => {
      const g = MINIGAMES[i];
      if (i < ART_PAINTED || !g) return;
      const art = SELECT_CARD_ART[g.id];
      if (art && this.textures.exists(art.key)) {
        // 企画者の看板の絵: そろえた 枠に ぴったり(横と縦を別々に合わせる)。枠の外に飛び出した所(バットなど)は切る(2026-10-21 企画者の指示)
        place(art, EVEN_CARDS[i]);
        return;
      }
      const cover = ([x0, y0, x1, y1]: number[]) => this.add.rectangle((bx0 + x0) * sx, (by0 + y0) * sy, (x1 - x0) * sx, (y1 - y0) * sy, 0x0b0a12, 0.96).setOrigin(0, 0);
      cover(ART_SLOT_TEXT);
      if (g.ready) cover(ART_SLOT_SOON);
      const logo = SELECT_LOGO_ART[g.id];
      if (logo && this.textures.exists(logo.key)) {
        // 企画者の ロゴ(看板の ？？？ と SOON の 所に 大きく)
        // 下の「？？？・説明・SOON」を しっかり かくす
        const [, , cx1] = ART_SLOT_SOON;
        this.add.rectangle((bx0 + ART_SLOT_TEXT[0] - 6) * sx, (by0 + 12) * sy, (cx1 - ART_SLOT_TEXT[0] + 10) * sx, (ART_CARDS[i][3] - ART_CARDS[i][1] - 24) * sy, 0x0b0a12, 1).setOrigin(0, 0);
        const img = this.add.image((bx0 + 535) * sx, (by0 + (ART_CARDS[i][3] - ART_CARDS[i][1]) / 2) * sy, logo.key);
        const lh = (ART_CARDS[i][3] - ART_CARDS[i][1] - 14) * sy;
        img.setScale(Math.min(lh / img.height, (470 * sx) / img.width));
        return;
      }
      const tx = (bx0 + ART_SLOT_TEXT[0] + 10) * sx;
      this.add.text(tx, (by0 + 92) * sy, g.title, { fontFamily: '"Arial Black", Impact, sans-serif', fontSize: '44px', color: '#ffffff', stroke: g.color, strokeThickness: 4 }).setOrigin(0, 0.5);
      this.add.text(tx, (by0 + 146) * sy, `スコア：${g.score}`, { fontFamily: UI_FONT, fontSize: '22px', fontStyle: '800', color: '#d8d0e8' }).setOrigin(0, 0.5);
    });
    // 2026-12-07 企画者「ミニゲーム 一つ 一つに ランキング。フレンドと 競い合いたい」→ 看板の 右下に「ランキング」
    EVEN_CARDS.forEach(([, , x1, y1], i) => {
      const g = MINIGAMES[i];
      if (!g?.ready || !(RANK_GAMES as readonly string[]).includes(g.id)) return;
      const b = this.add
        .text(x1 * sx - 10, y1 * sy - 8, '🏆 ランキング', { fontFamily: UI_FONT, fontSize: '19px', fontStyle: '900', color: '#16101c', backgroundColor: '#ffd23a', padding: { x: 12, y: 5 } })
        .setOrigin(1, 1)
        .setDepth(5)
        .setInteractive({ useHandCursor: true });
      b.on('pointerdown', (_p: Phaser.Input.Pointer, _x: number, _y: number, ev: Phaser.Types.Input.EventData) => {
        ev.stopPropagation();
        audio.se('tap');
        openRanking(g.id as RankGame);
      });
    });
    // コインの数
    const [cx0, cy0, cx1, cy1] = ART_COIN_NUMBER;
    this.add.rectangle(cx0 * sx, cy0 * sy, (cx1 - cx0) * sx, (cy1 - cy0) * sy, 0x050308, 1).setOrigin(0, 0);
    this.add
      .text(cx1 * sx - 4, ((cy0 + cy1) / 2) * sy, loadLife().coins.toLocaleString(), { fontFamily: '"Arial Black", Impact, sans-serif', fontSize: '30px', color: '#ffffff' })
      .setOrigin(1, 0.5);
  }

  private toast(msg: string): void {
    const t = this.add
      .text(W / 2, this.scale.height * 0.5, msg, { fontFamily: UI_FONT, fontSize: '34px', fontStyle: '900', color: '#ffffff', backgroundColor: '#16101cdd', padding: { x: 22, y: 12 } })
      .setOrigin(0.5)
      .setDepth(10);
    this.tweens.add({ targets: t, alpha: 0, y: t.y - 40, delay: 900, duration: 400, onComplete: () => t.destroy() });
  }

  /** 【仮】絵が読めなかったときの、プログラムで描いた画面 */
  private buildDrawn(): void {
    canvasTextureOnce(this, 'mg:wall', W, H, (ctx) => drawArcadeWall(ctx, W, H));
    this.add.image(0, 0, 'mg:wall').setOrigin(0, 0);
    canvasTextureOnce(this, 'mg:title', 640, 140, (ctx) => drawTitleSign(ctx, 640, 140));
    const title = this.add.image(W / 2, 200, 'mg:title');
    this.tweens.add({ targets: title, scale: 1.03, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

    // もどる・コイン
    const back = this.add
      .text(24, 28, '◀ もどる', { fontFamily: UI_FONT, fontSize: '30px', fontStyle: '900', color: '#ffffff', backgroundColor: '#8a35e0', padding: { x: 16, y: 8 } })
      .setInteractive({ useHandCursor: true });
    back.on('pointerdown', () => this.leave());
    canvasTextureOnce(this, 'mg:coin', 220, 76, (ctx) => drawPanel(ctx, 220, 76, 93));
    this.add.image(W - 24 - 110, 28 + 34, 'mg:coin');
    if (this.textures.exists(homeIconKey('coin'))) this.add.image(W - 24 - 182, 62, homeIconKey('coin')).setDisplaySize(62, 62);
    this.add.text(W - 44, 62, loadLife().coins.toLocaleString(), { fontFamily: '"Arial Black", Impact, sans-serif', fontSize: '32px', color: '#16101c' }).setOrigin(1, 0.5);

    // ゲームの看板
    for (let i = 0; i < MINIGAME_SLOTS; i++) {
      const g = MINIGAMES[i];
      const key = `mg:card:${i}:${g?.id ?? 'none'}`;
      canvasTexture(this, key, CARD.w, CARD.h, (ctx) =>
        drawGameCard(ctx, CARD.w, CARD.h, g?.title ?? '', g ? `スコア：${g.score}` : 'これから追加！', g?.color ?? '#6b6f86', g?.id ?? null, g?.ready ?? false, 61 + i),
      );
      const y = CARD.top + CARD.h / 2 + i * (CARD.h + CARD.gap);
      const card = this.add.image(W / 2 + 900, y, key).setInteractive({ useHandCursor: true });
      // 右から順にすべりこむ
      this.tweens.add({ targets: card, x: W / 2, duration: 420, delay: 80 + i * 70, ease: 'Back.easeOut' });
      card.on('pointerdown', () => {
        this.tweens.add({ targets: card, scale: 0.95, duration: 70, yoyo: true });
        if (g?.ready && g.scene) {
          audio.se('next');
          this.scene.start(g.scene);
        } else {
          audio.se('tap', { pitch: 0.8 });
          this.cameras.main.shake(120, 0.003);
        }
      });
    }
  }

  private leave(): void {
    audio.se('back');
    this.cameras.main.fadeOut(200, 0, 0, 0);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.start('Home'));
  }
}
