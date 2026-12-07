import * as Phaser from 'phaser';
import { fillSize } from '../ui/viewport';
import { rankButton } from '../ui/rankingUi';
import { audio } from '../audio/engine';
import { loadLife } from '../core/lifeSave';
import { TURN_SECONDS } from '../core/monzCard';
import { CARD_H, CARD_W, drawCardBack, drawCardFace, drawCardTable, drawGraffitiText } from '../ui/cardArt';
import { drawPanel } from '../ui/homeArt';
import { canvasTextureOnce, UI_FONT } from '../ui/paint';
import { homeIconKey } from './HomeScene';
import { preloadPacks } from '../render/packs';

const W = 720;
const H = 1280;
const INK = '#16101c';

/**
 * MONZ CARD のタイトル画面: PLAY・遊び方・もどる(ミニゲームのセレクトへ)。
 * 絵は企画者のタイトルの絵(2026-10-20)。読み込めなかったときだけ、プログラムで描いた仮の絵を出す。
 */
export class CardTitleScene extends Phaser.Scene {
  constructor() {
    super('CardTitle');
  }

  preload(): void {
    preloadPacks(this, ['card', 'home']);
  }

  create(): void {
    if (this.textures.exists('cardimg:title')) this.buildFromArt();
    else this.buildDrawn();
    this.cameras.main.fadeIn(250, 0, 0, 0);
    audio.playBgm('card');
  }

  /**
   * 企画者のタイトルの絵(design/minigame/card_title.png)。押せる所は絵の座標で決める。
   * 2026-11-08 全画面用の 縦長の 絵(852x1846)に 作り直し(前の 絵 941x1672 は unused/)
   */
  private buildFromArt(): void {
    const sx = W / 852;
    const sy = sx;
    const tall = Math.max(fillSize(this, { w: W, h: H }, { minRatio: 0.4, maxRatio: W / H }).h, H);
    this.scale.setGameSize(W, tall);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.scale.setGameSize(W, H));
    this.cameras.main.setBackgroundColor('#2a2238');
    this.add.image(0, 0, 'cardimg:title').setOrigin(0, 0).setDisplaySize(W, 1846 * sy);
    const zone = ([x0, y0, x1, y1]: number[], onTap: () => void) => {
      const z = this.add.rectangle(x0 * sx, y0 * sy, (x1 - x0) * sx, (y1 - y0) * sy, 0xffffff, 0).setOrigin(0, 0).setInteractive({ useHandCursor: true });
      z.on('pointerdown', () => {
        z.setFillStyle(0xffffff, 0.25);
        this.tweens.add({ targets: z, fillAlpha: 0, duration: 220 });
        onTap();
      });
    };
    zone([28, 125, 242, 202], () => this.back());
    zone([130, 1180, 745, 1360], () => this.play());
    zone([225, 1428, 630, 1525], () => this.howTo());
    // 2026-12-07 企画者「ミニゲームの タイトル画面に ランキング ボタン」→ 遊び方の 下
    rankButton(this, W / 2, Math.min(1590 * sy, tall - 50), 'card', 30);
    // 絵に描いてあるコインの数を隠して、本当の数を出す
    this.add.rectangle(672 * sx, 136 * sy, 100 * sx, 44 * sy, 0x00070f, 1).setOrigin(0, 0);
    const life = loadLife();
    this.add.text(762 * sx, 158 * sy, life.coins.toLocaleString(), { fontFamily: '"Arial Black", Impact, sans-serif', fontSize: '28px', color: '#ffffff' }).setOrigin(1, 0.5);
    const rec = life.records.card;
    if (rec) this.add.text(W / 2, 1150 * sy, `自己ベスト：${rec.bestScore}枚（ラウンド${rec.bestRound}）`, { fontFamily: UI_FONT, fontSize: '26px', fontStyle: '900', color: '#ffd23a', stroke: INK, strokeThickness: 8 }).setOrigin(0.5);
  }

  private back(): void {
    audio.se('back');
    this.scene.start('MinigameSelect');
  }

  private play(): void {
    audio.se('sting');
    this.cameras.main.fadeOut(250, 0, 0, 0);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.start('CardPlay'));
  }

  /** 【仮】絵が読めなかったときの、プログラムで描いた画面 */
  private buildDrawn(): void {
    canvasTextureOnce(this, 'card:table', W, H, (ctx) => drawCardTable(ctx, W, H));
    this.add.image(0, 0, 'card:table').setOrigin(0, 0);
    canvasTextureOnce(this, 'card:back', CARD_W, CARD_H, (ctx) => drawCardBack(ctx));
    // 飾りのカード(♠A・♥7)
    canvasTextureOnce(this, 'card:0', CARD_W, CARD_H, (ctx) => drawCardFace(ctx, 0));
    canvasTextureOnce(this, 'card:19', CARD_W, CARD_H, (ctx) => drawCardFace(ctx, 19));
    const deco = [
      this.add.image(W / 2 - 120, 700, 'card:back').setAngle(-16),
      this.add.image(W / 2 + 120, 700, 'card:19').setAngle(14),
      this.add.image(W / 2, 680, 'card:0'),
    ];
    deco.forEach((d, i) => this.tweens.add({ targets: d, y: d.y - 12, duration: 1400 + i * 200, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' }));
    // ロゴ
    canvasTextureOnce(this, 'card:logo1', 680, 200, (ctx) => drawGraffitiText(ctx, 680, 200, 'MONZ', '#2fa8ff', 170, -0.08));
    canvasTextureOnce(this, 'card:logo2', 680, 170, (ctx) => drawGraffitiText(ctx, 680, 170, 'CARD', '#ffffff', 140, -0.05));
    const l1 = this.add.image(W / 2, 250, 'card:logo1');
    const l2 = this.add.image(W / 2 + 60, 390, 'card:logo2');
    [l1, l2].forEach((l, i) => {
      l.setScale(0.3);
      this.tweens.add({ targets: l, scale: 1, duration: 420, delay: i * 140, ease: 'Back.easeOut' });
    });

    // もどる・コイン
    const back = this.add.text(24, 28, '◀', { fontFamily: UI_FONT, fontSize: '34px', fontStyle: '900', color: '#ffffff', backgroundColor: '#16101ccc', padding: { x: 18, y: 8 } }).setInteractive({ useHandCursor: true });
    back.on('pointerdown', () => this.back());
    canvasTextureOnce(this, 'card:coinbox', 190, 70, (ctx) => drawPanel(ctx, 190, 70, 93));
    this.add.image(W - 20 - 95, 65, 'card:coinbox');
    if (this.textures.exists(homeIconKey('coin'))) this.add.image(W - 20 - 158, 65, homeIconKey('coin')).setDisplaySize(56, 56);
    const life = loadLife();
    this.add.text(W - 36, 65, life.coins.toLocaleString(), { fontFamily: '"Arial Black", Impact, sans-serif', fontSize: '28px', color: INK }).setOrigin(1, 0.5);
    // 自己ベスト
    const rec = life.records.card;
    if (rec) this.add.text(W / 2, 900, `自己ベスト：${rec.bestScore}枚（ラウンド${rec.bestRound}）`, { fontFamily: UI_FONT, fontSize: '28px', fontStyle: '900', color: '#ffd23a', stroke: INK, strokeThickness: 7 }).setOrigin(0.5);

    // PLAY・遊び方
    const play = this.add.text(W / 2, 1010, '  PLAY ▶  ', { fontFamily: '"Arial Black", Impact, sans-serif', fontSize: '58px', color: INK, backgroundColor: '#ffd23a', padding: { x: 30, y: 14 } }).setOrigin(0.5).setInteractive({ useHandCursor: true });
    this.tweens.add({ targets: play, scale: 1.05, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    play.on('pointerdown', () => this.play());
    // 2026-12-07 遊び方と ランキングを 横に ならべる
    rankButton(this, W / 2 + 165, 1150, 'card');
    const how = this.add.text(W / 2 - 165, 1150, '  📖 遊び方  ', { fontFamily: UI_FONT, fontSize: '34px', fontStyle: '900', color: '#ffffff', backgroundColor: '#16101c', padding: { x: 20, y: 10 } }).setOrigin(0.5).setInteractive({ useHandCursor: true });
    how.on('pointerdown', () => this.howTo());
  }

  private howTo(): void {
    audio.se('tap');
    const box = this.add.container(0, 0).setDepth(20);
    const dim = this.add.rectangle(0, -400, W, H + 800, 0x000000, 0.7).setOrigin(0, 0).setInteractive();
    // 2026-11-19 企画者「窮屈 だな。もう少し 綺麗に」→ 番号 つきの 項目に 分けて、行の 間を あける
    const PW = 660;
    const PH = 1060;
    canvasTextureOnce(this, 'card:howpanel2', PW, PH, (ctx) => drawPanel(ctx, PW, PH, 98));
    const top = H / 2 - PH / 2;
    const panel = this.add.image(W / 2, H / 2, 'card:howpanel2');
    const logo = this.textures.exists('cardimg:logo') ? this.add.image(W / 2, top + 5, 'cardimg:logo').setScale(0.5) : null;
    const title = this.add.text(W / 2, top + 150, '遊び方', { fontFamily: UI_FONT, fontSize: '40px', fontStyle: '900', color: INK }).setOrigin(0.5);
    const items: string[][] = [
      ['場札と「同じ数字」か「同じマーク」の', 'カードを、手札からタップして出そう'],
      ['出したら、山札から1枚補充されるよ'],
      [`1枚出すまでの時間は${TURN_SECONDS}秒`, '時間切れか、出せるカードがなくなったら', 'ゲームオーバー'],
      ['ジョーカーはいつでも出せて、', '上に何でも出せるよ'],
      ['手札の5枚でポーカーの役ができると', 'ボーナス！（スリーカードから）', 'ロイヤルストレートフラッシュは', 'ジョーカーなしのときだけ'],
      ['54枚ぜんぶ出しきったらラウンドクリア！', '次のラウンドに進めるよ'],
      ['上の CARD TRACKER で、まだ出ていない', 'カードがわかるよ（タップで大きく）'],
    ];
    const parts: Phaser.GameObjects.GameObject[] = [];
    const left = W / 2 - PW / 2 + 56;
    let y = top + 205;
    items.forEach((lines, i) => {
      const g = this.add.graphics();
      g.fillStyle(0x8a35e0, 1).fillCircle(left + 18, y + 18, 18);
      const n = this.add.text(left + 18, y + 18, String(i + 1), { fontFamily: '"Arial Black", Impact, sans-serif', fontSize: '22px', color: '#ffffff' }).setOrigin(0.5);
      const t = this.add.text(left + 50, y, lines.join('\n'), { fontFamily: UI_FONT, fontSize: '26px', fontStyle: '800', color: INK, lineSpacing: 6 }).setOrigin(0, 0);
      parts.push(g, n, t);
      y += t.height + 22;
    });
    const close = this.add.text(W / 2, top + PH - 70, '  とじる  ', { fontFamily: UI_FONT, fontSize: '36px', fontStyle: '900', color: INK, backgroundColor: '#ffd23a', padding: { x: 18, y: 8 } }).setOrigin(0.5).setInteractive({ useHandCursor: true });
    close.on('pointerdown', () => {
      audio.se('back');
      box.destroy();
    });
    box.add([dim, panel, title, ...parts, close]);
    if (logo) box.add(logo);
  }
}
