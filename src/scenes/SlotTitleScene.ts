import * as Phaser from 'phaser';
import { rankButton } from '../ui/rankingUi';
import { audio } from '../audio/engine';
import { assetUrl } from '../assetUrl';
import { LifeRecord, loadLife } from '../core/lifeSave';
import { EXCHANGE_PACKS, EXCHANGE_RATE, exchangeCoins, SLOT_COIN_NAME, SLOT_SHOP_ITEMS, SlotWallet } from '../core/slot/wallet';
import { UI_FONT } from '../ui/paint';
import { SCRATCH_ITEMS, SCRATCH_TABLE, scratchMarkFile, scratchMarkScale, type ScratchKind } from '../core/scratch';
import { fillSize, safeInsets } from '../ui/viewport';
import { COIN_ART_FILE, COIN_ART_KEY } from './slotFx';

/**
 * ROYAL JACKPOT の タイトル画面(2026-11-12 企画者「スロット タイトル画面を 作って、遊ぶ と ショップ、コイン交換」)。
 * - あそぶ → スロット(SlotScene)
 * - ショップ → スロットの コインで だけ 交換できる アイテム(5個くらい。中身は 企画者が 作る【未確定】。今は 空き枠)
 * - コイン交換 → MONZ コインで スロットの コインを 買う(もどせない)
 * 見た目は【仮】(企画者の 背景の 絵が 届いたら 入れかえる)
 */
const W = 720;
const BASE_H = 1280;
const LOGO_KEY = 'slot:logo';
/** 企画者の ボタンの 絵(2026-11-13。元は design/slot/title/btn_*_original.png。黒い 背景を 消した もの) */
const BTN_ART = ['play', 'shop', 'exchange'] as const;
const btnKey = (n: (typeof BTN_ART)[number]) => `slot:btn:${n}`;
const BG_KEY = 'slot:lcd:normal';
const TITLE_BG_KEY = 'slot:title:bg';

export class SlotTitleScene extends Phaser.Scene {
  private H = BASE_H;
  private wallet!: SlotWallet;
  private life!: LifeRecord;
  private slotText!: Phaser.GameObjects.Text;
  private monzText!: Phaser.GameObjects.Text;
  private panel?: Phaser.GameObjects.Container;

  constructor() {
    super('SlotTitle');
  }

  preload(): void {
    if (!this.textures.exists(LOGO_KEY)) this.load.image(LOGO_KEY, assetUrl('assets/slot/logo.webp'));
    for (const n of BTN_ART) if (!this.textures.exists(btnKey(n))) this.load.image(btnKey(n), assetUrl(`assets/slot/btn_${n}.webp`));
    if (!this.textures.exists(BG_KEY)) this.load.image(BG_KEY, assetUrl('assets/slot/lcd_normal.webp'));
    if (!this.textures.exists(COIN_ART_KEY)) this.load.image(COIN_ART_KEY, assetUrl(COIN_ART_FILE));
    // 2026-11-12 企画者の タイトル画面の 背景(元は design/slot/title_bg.png)
    if (!this.textures.exists(TITLE_BG_KEY)) this.load.image(TITLE_BG_KEY, assetUrl('assets/slot/title_bg.webp'));
    // ショップの 商品の 絵(2026-11-17 企画者「ゆうきロボは ショップの 家具 みたいに 絵を 出して」)
    for (const p of [...SCRATCH_TABLE.coin, ...SCRATCH_TABLE.exp]) if (p.mark && !this.textures.exists(`scratch:${p.mark}`)) this.load.image(`scratch:${p.mark}`, assetUrl(scratchMarkFile(p.mark)));
    for (const it of SLOT_SHOP_ITEMS) if (it.art && !this.textures.exists(`slot:shop:${it.id}`)) this.load.image(`slot:shop:${it.id}`, assetUrl(it.art));
  }

  create(): void {
    this.panel = undefined;
    this.H = Math.max(BASE_H, fillSize(this, { w: W, h: BASE_H }, { minRatio: 0.4, maxRatio: W / BASE_H }).h);
    this.scale.setGameSize(W, this.H);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.scale.setGameSize(W, BASE_H));
    this.wallet = new SlotWallet();
    this.life = new LifeRecord(loadLife());
    const H = this.H;
    const top = safeInsets(this).top;

    // 背景: 企画者の 絵(上に スロット台・下は 床)。横 いっぱい・上に そろえる。たりない 下は 床の 色
    let floorTop = H * 0.37;
    if (this.textures.exists(TITLE_BG_KEY)) {
      this.add.rectangle(W / 2, H / 2, W, H, 0x290f3a);
      const bg = this.add.image(W / 2, 0, TITLE_BG_KEY).setOrigin(0.5, 0);
      bg.setScale(W / bg.width);
      floorTop = bg.displayHeight * 0.37;
    } else if (this.textures.exists(BG_KEY)) {
      const bg = this.add.image(W / 2, H / 2, BG_KEY);
      bg.setScale(Math.max(W / bg.width, H / bg.height));
      this.add.rectangle(W / 2, H / 2, W, H, 0x0d0614, 0.35);
    } else this.add.rectangle(W / 2, H / 2, W, H, 0x1a0628);

    // ロゴ(スロット台の 下の 床の 上)
    // 画面が 短い 時は つめる(ロゴ〜ボタンで 約 860 いる)
    const room = H - safeInsets(this).bottom - 24 - floorTop;
    const k = Math.min(1, room / 860);
    const logoY = floorTop + 130 * k;
    if (this.textures.exists(LOGO_KEY)) {
      const logo = this.add.image(W / 2, logoY, LOGO_KEY);
      logo.setScale(Math.min((W * 0.8) / logo.width, (230 * k) / logo.height));
      this.tweens.add({ targets: logo, scale: logo.scale * 1.04, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    } else this.text(W / 2, logoY, 'ROYAL JACKPOT', 64, '#ffd23a', 10);

    // もっている コイン
    const cy = logoY + 200 * k;
    this.add.rectangle(W / 2, cy, W - 120, 120, 0x16101c, 0.85).setStrokeStyle(4, 0xffd23a);
    if (this.textures.exists(COIN_ART_KEY)) this.add.image(130, cy - 14, COIN_ART_KEY).setDisplaySize(64, 64);
    this.text(W / 2 + 30, cy - 34, SLOT_COIN_NAME, 26, '#ffd23a', 5);
    this.slotText = this.text(W / 2 + 30, cy + 4, '', 46, '#ffffff', 6);
    this.monzText = this.text(W / 2, cy + 46, '', 20, '#d8c8e8', 4);
    this.refresh();

    // 2026-12-07 企画者「ミニゲームの タイトル画面に ランキング ボタン」(右上・ホームの 下)
    rankButton(this, W - 20, top + 140, 'slot', 24, [1, 0.5]);
    // ボタン 3つ(画面の 下に 入る ように)
    // 2026-11-13 企画者「あそぶ は PLAY に」→ 企画者の ボタンの 絵(PLAY・SHOP・EXCHANGE)。絵が ない 時は 前の ボタン
    if (BTN_ART.every((n) => this.textures.exists(btnKey(n)))) {
      const s = Math.max(0.8, k);
      let y = cy + 82 * k;
      const place = (n: (typeof BTN_ART)[number], w: number, gap: number, onTap: () => void) => {
        const img = this.add.image(W / 2, 0, btnKey(n));
        img.setScale((w * s) / img.width);
        y += img.displayHeight / 2;
        img.setY(y);
        y += img.displayHeight / 2 + gap * k;
        img.setInteractive({ useHandCursor: true });
        img.on('pointerdown', () => {
          audio.unlock();
          const k0 = img.scale;
          this.tweens.add({ targets: img, scale: k0 * 0.94, duration: 70, yoyo: true });
          onTap();
        });
        return img;
      };
      const play = place('play', 520, 4, () => this.play());
      place('shop', 440, 2, () => this.openShop());
      place('exchange', 440, 0, () => this.openExchange());
      // PLAY は ゆっくり 光る(押して ほしい ボタン)
      this.tweens.add({ targets: play, alpha: 0.85, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    } else {
      const by = cy + 160 * k;
      this.button(W / 2, by, 'PLAY', 0xff4ad8, Math.round(60 * Math.max(0.8, k)), () => this.play());
      this.button(W / 2, by + 150 * k, 'ショップ', 0x9b5cff, Math.round(44 * Math.max(0.8, k)), () => this.openShop());
      this.button(W / 2, by + 270 * k, 'コイン交換', 0x2a9df4, Math.round(44 * Math.max(0.8, k)), () => this.openExchange());
    }

    // もどる
    const back = this.text(86, top + 46, '◀ もどる', 26).setBackgroundColor('#16101ccc').setPadding(16, 8, 16, 10).setDepth(20).setInteractive({ useHandCursor: true });
    back.on('pointerdown', () => (this.panel ? this.closePanel() : this.leave()));

    // 開発用(お世話画面の +1000コイン と 同じく 公開前に 外す): RC を 足す(2026-11-17 企画者「スクラッチ 買って 使って みたい」)
    if ((import.meta.env as Record<string, string | undefined>).VITE_RELEASE !== '1') {
      const devRc = this.text(150, top + 110, '+100,000 RC（確認用）', 18, '#16101c').setBackgroundColor('#ffd23a').setPadding(10, 6, 10, 8).setDepth(20).setInteractive({ useHandCursor: true });
      devRc.on('pointerdown', () => {
        this.wallet.add(100_000);
        this.refresh();
      });
    }
    // 確認用ページだけ: MONZ コインを 足す(コイン交換を ためす ため)
    if (['Slot', 'SlotTitle'].includes((window as { __MONZ_START?: string }).__MONZ_START ?? '')) {
      const dev = this.text(W - 160, top + 46, '+10,000 MONZ（確認用）', 18, '#16101c').setBackgroundColor('#7de8ff').setPadding(10, 6, 10, 8).setDepth(20).setInteractive({ useHandCursor: true });
      dev.on('pointerdown', () => {
        this.life.add(10000);
        this.refresh();
      });
    }

    audio.playBgm('slot');
    this.cameras.main.fadeIn(250, 0, 0, 0);
  }

  private text(x: number, y: number, s: string, size: number, color = '#ffffff', stroke = 0): Phaser.GameObjects.Text {
    return this.add.text(x, y, s, { fontFamily: UI_FONT, fontSize: `${size}px`, fontStyle: '900', color, stroke: '#16101c', strokeThickness: stroke, align: 'center' }).setOrigin(0.5);
  }

  private button(x: number, y: number, label: string, color: number, size: number, onTap: () => void, w = 460, h?: number): Phaser.GameObjects.Container {
    const bh = h ?? size * 2;
    const c = this.add.container(x, y);
    const shadow = this.add.rectangle(0, 8, w, bh, 0x000000, 0.45);
    const body = this.add.rectangle(0, 0, w, bh, color).setStrokeStyle(5, 0xffd23a);
    const t = this.text(0, 0, label, size, '#ffffff', 8);
    c.add([shadow, body, t]);
    body.setInteractive({ useHandCursor: true });
    body.on('pointerdown', () => {
      audio.unlock();
      this.tweens.add({ targets: c, scale: 0.94, duration: 70, yoyo: true });
      onTap();
    });
    return c;
  }

  private refresh(): void {
    this.slotText.setText(this.wallet.coins.toLocaleString());
    // 交換 できるのは ゲームで 増やした MONZ コインだけ(お金で 買った ぶんは のぞく。2026-11-12)
    this.monzText.setText(`交換できる MONZ コイン ${this.life.earnedCoins.toLocaleString()}`);
  }

  private play(): void {
    audio.se('next');
    this.cameras.main.fadeOut(200, 0, 0, 0);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.start('Slot'));
  }

  private leave(): void {
    audio.se('back');
    this.cameras.main.fadeOut(200, 0, 0, 0);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.start('MinigameSelect'));
  }

  // ---------------- まど(ショップ・コイン交換) ----------------

  private openPanel(title: string): Phaser.GameObjects.Container {
    this.closePanel();
    audio.se('select');
    const H = this.H;
    const c = this.add.container(0, 0).setDepth(10);
    const dim = this.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.7).setInteractive();
    const box = this.add.rectangle(W / 2, H / 2 + 40, W - 60, H * 0.72, 0x16101c, 0.97).setStrokeStyle(5, 0xffd23a);
    const t = this.text(W / 2, H / 2 + 40 - H * 0.36 + 56, title, 46, '#ffd23a', 8);
    c.add([dim, box, t]);
    const close = this.text(W / 2, H / 2 + 40 + H * 0.36 - 60, 'とじる', 32, '#ffffff', 6).setBackgroundColor('#5a4a6a').setPadding(40, 10, 40, 12).setInteractive({ useHandCursor: true });
    close.on('pointerdown', () => this.closePanel());
    c.add(close);
    this.panel = c;
    return c;
  }

  private closePanel(): void {
    if (!this.panel) return;
    audio.se('back');
    this.panel.destroy();
    this.panel = undefined;
    this.refresh();
  }

  /** ショップ: スロットの コインで だけ 交換できる アイテム(中身は 企画者が 作る。今は 空き枠) */
  private openShop(): void {
    const c = this.openPanel('ショップ');
    const H = this.H;
    const y0 = H / 2 + 40 - H * 0.36 + 140;
    const coin = this.text(W / 2, y0, `${SLOT_COIN_NAME} ${this.wallet.coins.toLocaleString()}`, 26, '#ffffff', 4);
    c.add(coin);
    const step = Math.min(130, (H * 0.72 - 300) / SLOT_SHOP_ITEMS.length);
    SLOT_SHOP_ITEMS.forEach((item, i) => {
      const y = y0 + 80 + i * step;
      const row = this.add.rectangle(W / 2, y, W - 120, step - 16, 0x2a1838).setStrokeStyle(3, 0x9b5cff);
      const name = this.text(200, y, item.ready ? item.name : '？？？', 30, item.ready ? '#ffffff' : '#8a7a9a', 4);
      const owned = this.ownedCount(item);
      const sub = this.text(200, y + 30, owned ? `もっている ${owned}` : (item.ready && item.text) || '', 18, '#d8c8e8');
      // 説明が 長い 時は 左に そろえる(わくから はみ出さない ように)
      if (!owned && item.text) sub.setOrigin(0, 0.5).setX(84);
      // 2026-11-17 企画者「分かりにくいから 5,000,000 RC に」(RC = ロイヤルコイン)
      // 1回だけの 物は 交換したら SOLD OUT(2026-12-08 幻のコーラグミ)
      const sold = this.wallet.soldOut(item);
      const price = this.text(W - 190, y, sold ? 'SOLD OUT' : item.ready ? `${item.price.toLocaleString()} RC` : 'じゅんび中', 26, sold ? '#ff5a6a' : item.ready ? '#ffd23a' : '#8a7a9a', 4);
      c.add([row, name, sub, price]);
      // 商品の 絵(左はし)。絵が ある 時は 名前と 説明を 右へ
      const artKey = `slot:shop:${item.id}`;
      if (item.ready && item.art && this.textures.exists(artKey)) {
        const img = this.add.image(110, y, artKey);
        img.setScale(Math.min((step - 26) / img.height, 84 / img.width));
        c.add(img);
        name.setX(name.x + 84);
        sub.setX(sub.x + 84);
      }
      // 名前と 説明(もっている 数)は 左を そろえて 少し はなす(2026-11-17 企画者「名前と 説明 少し 離して・左側 合わせて 綺麗に」「スクラッチの 文字 ずれてる」)
      if (item.ready) {
        const left = 84 + (item.art && this.textures.exists(artKey) ? 84 : 0);
        name.setOrigin(0, 0.5).setPosition(left, y - 14);
        sub.setOrigin(0, 0.5).setPosition(left, y + 26);
        // 名前が 長い 時は 値段に かからない ように 小さく
        const room = price.x - price.displayWidth / 2 - 16 - left;
        if (name.displayWidth > room) name.setScale(room / name.displayWidth);
      }
      if (item.ready) {
        row.setInteractive({ useHandCursor: true });
        // 2026-11-17 企画者「イメージ画像は 出して。何が 2つ そろったら どの くらい もらえるか」→ 押すと くわしい 画面
        row.on('pointerdown', () => this.openItem(item));
      }
    });
  }

  /**
   * もっている 数。お世話の アイテムに 送る 物(スクラッチ・家具)は アイテムの 中の 数(使ったら へる)。
   * 2026-11-17 企画者「コインスクラッチ 買って 使ったのに もっているが まだ 表示 されてる」
   */
  private ownedCount(item: (typeof SLOT_SHOP_ITEMS)[number]): number {
    return item.furniture ? this.life.owns(item.furniture) : this.wallet.itemCount(item.id);
  }

  /** 商品の くわしい 画面: 大きな 絵・説明・(スクラッチは)もらえる 物の 表・交換 */
  private openItem(item: (typeof SLOT_SHOP_ITEMS)[number]): void {
    const c = this.openPanel(item.name);
    const H = this.H;
    const top = H / 2 + 40 - H * 0.36;
    const back = this.text(100, top + 22, '◀ もどる', 22, '#ffffff', 4).setInteractive({ useHandCursor: true });
    back.on('pointerdown', () => this.openShop());
    c.add(back);
    const kind = (Object.keys(SCRATCH_ITEMS) as ScratchKind[]).find((k) => SCRATCH_ITEMS[k] === item.furniture);
    const artKey = `slot:shop:${item.id}`;
    const artH = kind ? 180 : 260;
    if (this.textures.exists(artKey)) {
      const img = this.add.image(W / 2, top + 110 + artH / 2, artKey);
      img.setScale(Math.min(artH / img.height, (W - 200) / img.width));
      c.add(img);
    }
    let y = top + 130 + artH;
    if (item.text) c.add(this.text(W / 2, y, item.text, 24, '#d8c8e8', 4));
    y += 46;
    if (kind) {
      // 何が 2つ そろったら どの くらい もらえるか(確率は 出さない。企画者「公表しない」)
      c.add(this.text(W / 2, y, kind === 'coin' ? '2つ そろうと MONZ コイン' : '2つ そろうと EXP', 22, '#ffd23a', 4));
      y += 40;
      for (const p of SCRATCH_TABLE[kind]) {
        if (!p.mark) continue;
        for (const dx of [-190, -136]) {
          const key = `scratch:${p.mark}`;
          if (this.textures.exists(key)) {
            const ic = this.add.image(W / 2 + dx, y, key);
            ic.setScale((48 * scratchMarkScale(p.mark!)) / Math.max(ic.width, ic.height));
            c.add(ic);
          }
        }
        const amt = this.text(W / 2 + 190, y, `${p.amount.toLocaleString()} ${kind === 'coin' ? 'コイン' : 'EXP'}`, 28, '#ffffff', 4).setOrigin(1, 0.5);
        c.add([this.text(W / 2 - 84, y, '→', 26, '#c8bcd8', 3), amt]);
        y += 48;
      }
      y += 6;
    }
    const owned = this.ownedCount(item);
    const info = this.text(W / 2, y + 6, `${SLOT_COIN_NAME} ${this.wallet.coins.toLocaleString()}${owned ? `   もっている ${owned}` : ''}`, 20, '#c8bcd8', 3);
    c.add(info);
    // 2026-11-17 企画者「交換 できない」: 確認用ページ(アプリの 中)では window.confirm が 出ずに いつも「いいえ」に なって いた
    // → ゲームの 中で たしかめる(1回目で「もう一度 押すと 交換」・2回目で 交換)
    let armed = false;
    if (this.wallet.soldOut(item)) {
      // 1回だけの 物(幻のコーラグミ)を もう 交換した
      c.add(this.button(W / 2, Math.max(y + 70, top + H * 0.72 - 150), 'SOLD OUT', 0x5a4a66, 30, () => audio.se('tap', { pitch: 0.7 }), 460, 84));
      return;
    }
    const label = `${item.price.toLocaleString()} RC で 交換`;
    const buy = this.button(W / 2, Math.max(y + 70, top + H * 0.72 - 150), label, 0xb02ad0, 30, () => {
      const t = buy.list[2] as Phaser.GameObjects.Text;
      if (item.price > this.wallet.coins) {
        audio.se('tap', { pitch: 0.7 });
        this.cameras.main.shake(100, 0.003);
        info.setText(`${SLOT_COIN_NAME}が たりないよ`);
        return;
      }
      if (item.price >= 100_000 && !armed) {
        armed = true;
        audio.se('select');
        t.setText('もう一度 押すと 交換');
        this.time.delayedCall(3000, () => {
          armed = false;
          if (t.active) t.setText(label);
        });
        return;
      }
      armed = false;
      t.setText(label);
      if (this.wallet.buy(item)) {
        // 家具・スクラッチは お世話の アイテムへ
        if (item.furniture) this.life.receiveItem(item.furniture);
        audio.se('koBlast');
        info.setText(`${SLOT_COIN_NAME} ${this.wallet.coins.toLocaleString()}   もっている ${this.ownedCount(item)}`);
        this.cameras.main.flash(200, 255, 230, 120);
        if (item.once) {
          t.setText('SOLD OUT');
          buy.disableInteractive?.();
          buy.list.forEach((o) => (o as Phaser.GameObjects.GameObject).disableInteractive?.());
        }
      } else {
        audio.se('tap', { pitch: 0.7 });
        this.cameras.main.shake(100, 0.003);
        info.setText(`${SLOT_COIN_NAME}が たりないよ`);
      }
    }, 460, 84);
    c.add(buy);
  }

  /** コイン交換: MONZ コイン → スロットの コイン(もどせない) */
  private openExchange(): void {
    const c = this.openPanel('コイン交換');
    const H = this.H;
    const y0 = H / 2 + 40 - H * 0.36 + 140;
    const info = this.text(W / 2, y0, '', 24, '#ffffff', 4);
    const show = () => info.setText(`交換できる MONZ コイン ${this.life.earnedCoins.toLocaleString()}\n${SLOT_COIN_NAME} ${this.wallet.coins.toLocaleString()}`);
    show();
    c.add(info);
    c.add(this.text(W / 2, y0 + 70, `MONZ コイン 1枚 → ${SLOT_COIN_NAME} ${EXCHANGE_RATE}枚\n${SLOT_COIN_NAME}は MONZ コインに もどせません${this.life.paidCoins > 0 ? '\nお金で 買った MONZ コインは 交換 できません' : ''}`, 20, '#d8c8e8', 3));
    EXCHANGE_PACKS.forEach((m, i) => {
      const b = this.button(W / 2, y0 + 190 + i * 130, `${m.toLocaleString()} MONZ → ${(m * EXCHANGE_RATE).toLocaleString()} RC`, 0x2a9df4, 30, () => {
        if (exchangeCoins(this.life, this.wallet, m)) {
          audio.se('koBlast');
          show();
        } else {
          audio.se('tap', { pitch: 0.7 });
          this.cameras.main.shake(100, 0.003);
          info.setText('MONZ コインが たりないよ');
          this.time.delayedCall(1200, show);
        }
      }, 540, 96);
      c.add(b);
    });
  }
}
