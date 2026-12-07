import * as Phaser from 'phaser';
import { DIAMOND_CAT } from '../core/furniture';
import { isSpecies, speciesName } from '../core/species';
import { audio } from '../audio/engine';
import { BunkBrain } from '../core/bunkBehavior';
import { HOME_ACTIONS, HOME_ACTION_LABELS, HOME_ACTION_READY, ALL_PLACES, HOME_LAYOUTS, clipPolygonX, insidePolygon, randomPointIn, savedHomePlace, type HomeAction, type HomePlace, type Pt } from '../core/home';
import { MonzLife } from '../core/life';
import { moodWord, NEEDS_RULES } from '../core/needs';
import { clearLife, LifeRecord, loadLife, type MonzData } from '../core/lifeSave';
import { fillSize, safeInsets } from '../ui/viewport';
import { MAX_SLOTS, SLOT_LEVELS, slotsAt } from '../core/battle3d/techLearn';
import { getTech } from '../core/battle3d/techTable';
import { ELEMENT_HEX } from '../render/animeField';
import { mulberry32 } from '../core/rng';
import { currentStats, LOVE_RULES, shownLove, STAT_KEYS, STAT_LABELS, STAT_MAX, type StatBlock, type StatKey } from '../core/stats';
import { clearSave, loadSave } from '../core/save';
import { BUNK_MOTION, BunkView, cutoutKey, TEST_PERSONALITY } from '../render/bunkView';
import { FIRST_MONZ } from '../core/questions';
import { MOFU_CUTOUT_KEY, MofuView } from '../render/mofuView';
import { CARE_LOOK_DIR, CARE_POSES, carePoseKey, hasCarePoses, loadCarePoses } from '../render/carePoses';
import { CareView, careFaceKey, careKey, hasCareImage, loadCare } from '../render/careView';
import { careArtId, formName, formNow, formOf, nextEvolution } from '../core/evolution';
import { drawCoin, drawHeart, drawIcon, drawMeat, drawMeatImage, drawMenuButton, drawPanel } from '../ui/homeArt';
import { canvasTexture, canvasTextureOnce, drawPaper, UI_FONT } from '../ui/paint';
import { openSoundSettings } from '../ui/soundButton';
import { openFriendPanel } from '../ui/friendUi';
import { preloadPacks } from '../render/packs';
import { HomeFurniture, preloadFurniture, type RoomView } from './HomeFurniture';

const W = 720;
const H = 1280;
/** MONZの絵の高さ(大きさ1のとき)。ハートや吹き出しの位置に使う */
const MONZ_H = 1150;
/** 下のメニュー */
const MENU = { y: 1198, w: 111, h: 134, gap: 6 };
/** 画面の左右のはしから、MONZの足元までの最小の距離 */
const EDGE = 110;
/** BUNKの体の横はばの半分(大きさ1のとき・手袋の先まで) */
const BODY_HALF = 240;
/** 家具が奥で小さくなる度合い(MONZの何倍か。1 = MONZと同じ) */
const FURNITURE_PERSP = 0.55;
const DEPTH = { monz: 10, effect: 30, ui: 40, popup: 60 };

/** 企画者の部屋の絵(design/home/rooms/ → public/assets/home/rooms/)。_thumb は部屋を選ぶ画面の小さい絵 */
/** 作り直した 部屋の 絵(2026-11-08 全画面用。名前を 変えて 古い 絵と まざらないように) */
const ROOM_FILE_NAME: Partial<Record<HomePlace, string>> = { street: 'street_v2', pop: 'pop_v2', future: 'future_v2', room4: 'room4_v2' };
export const homeImageFile = (p: HomePlace, thumb = false) => `assets/home/rooms/${ROOM_FILE_NAME[p] ?? p}${thumb ? '_thumb' : ''}.webp`;
export const homeImageKey = (p: HomePlace, thumb = false) => `home:bg:${p}${thumb ? ':thumb' : ''}`;

/** 選んだお世話部屋。まだ選んでいなければ undefined(「どこで育てる？」の画面へ) */
export function homePlace(): HomePlace | undefined {
  return savedHomePlace(loadLife().place);
}
/** 企画者のアイコン(design/home/icons.png → design/home/make_icons.py で切り分け) */
/** 企画者のアイコンがあるもの(ステータスはまだないので仮の絵)。adventure = 2026-12-03 企画者の 絵(design/home/adventure_icon.png → 256 の webp) */
export const HOME_ICONS = ['food', 'minigame', 'battle', 'shop', 'settings', 'coin', 'adventure'] as const;
export const homeIconKey = (name: string) => `home:icon:${name}`;
/**
 * 企画者のBUNKの姿(design/bunk/poses/ → make_poses.py で切り抜き)。お世話画面の行動に合わせて出す。
 * height: 立っているBUNKの高さに対する大きさ。これらの姿は反転しない(目が入れかわらないように)。
 */
export const BUNK_POSE_IMAGES = {
  sit: { height: 0.82 },
  sleep: { height: 0.66 },
  stretch: { height: 1.12 },
  look: { height: 0.98 },
  hungry: { height: 1.0 },
  sleepy: { height: 1.0 },
} as const;
export type BunkPoseImage = keyof typeof BUNK_POSE_IMAGES;
/** 確認用: 進化した 姿を 見る(0 = ふつう。1・30・60 = その レベルの 姿だけ 見せる。保存は 変えない) */
let devFormLevel = 0;
export const bunkPoseKey = (name: string) => `bunk:pose:${name}`;
/** 姿の 絵の 名前。気持ちの 絵(喜ぶ・怒る・泣く・びっくり)は BUNK 以外(2026-11-15〜。BUNK は 顔の 部品で 表情を 出す) */
type PoseName = BunkPoseImage | 'happy' | 'angry' | 'cry' | 'surprised';

/** 企画者の肉の絵(design/home/meat.png → design/home/make_meat.py で切り抜き) */
export const MEAT_KEY = 'home:meatImage';
/** 企画者の手の絵(なでるときのカーソル)。HAND_TIP は人さし指の先の位置(絵の幅・高さに対する割合) */
export const HAND_KEY = 'home:handImage';
export const HAND_FILE = 'hand.webp';
const HAND_TIP: [number, number] = [0.25, 0.03];
/** 手のカーソルの指先を、本物の指からどれだけずらして出すか(指に隠れないように上へ) */
const HAND_TIP_OFFSET: [number, number] = [-10, -150];
export const MEAT_FILE = 'meat.webp';

/**
 * お世話画面(第1段階)。部屋は「ストリート・ポップ・近未来」から、生まれた後にプレイヤーが選ぶ(RoomSelectScene)。
 * MONZは床の上を自分で歩き回り、立ち止まったり、休んだり、眠ったりする(src/core/life.ts)。
 * 上: 名前・レベル【仮】・コイン。下: ごはん・ミニゲーム・なでる・バトル・ショップ・設定。
 */
export class HomeScene extends Phaser.Scene {
  /** お世話しているMONZの姿(種族で変わる。2026-11-03 MOFU) */
  private view?: BunkView | MofuView | CareView;
  private species = 'bunk';
  /** お世話用の 絵の 名前(進化すると <種族>_f2 / _f3) */
  private art = 'bunk';
  private life?: MonzLife;
  private shadow?: Phaser.GameObjects.Ellipse;
  private zText?: Phaser.GameObjects.Text;
  private floor: Pt[] = [];
  private yBack = 0;
  private yFront = 1;
  private t = 0;
  private busy = false;
  private record?: LifeRecord;
  private saveTimer = 0;
  /** 「最初から」を押した(画面を閉じるときに保存しない) */
  private resetting = false;
  private moodText?: Phaser.GameObjects.Text;
  private bubble?: Phaser.GameObjects.Image;
  /** 指でなでている途中(なぞった距離など)。null ならなでていない */
  private stroke: { x: number; y: number; dist: number; sinceTick: number; ticks: number; happy: number; angry: boolean; onMonz: boolean; follow: boolean } | null = null;
  private strokeHand?: Phaser.GameObjects.Image;
  /** 行動に合わせた姿の絵(座る・眠る・伸び・見渡す・お腹がすいた・眠い)。出している間は BunkView を隠す */
  private poseImg?: Phaser.GameObjects.Image;
  private shownPose: PoseName | null = null;
  place: HomePlace = 'street';
  /** アイテムボックスから「部屋に置く」で来たときの家具 */
  private pendingPlace?: string;
  private furniture?: HomeFurniture;
  private roomView: RoomView = { k: 1, ox: 0, oy: 0 };
  /** 家具を置ける床(画面の座標) */
  private furnitureFloor: Pt[] = [];
  private scaleRange: [number, number] = [0.09, 0.19];

  constructor() {
    super('Home');
  }

  init(data: { placeItem?: string }): void {
    this.pendingPlace = data?.placeItem;
    // Phaser は、次に data なしで開いたときも前の data を使うので、使ったら消しておく
    if (data) delete data.placeItem;
  }

  preload(): void {
    // MOFU のときは MOFU の絵も読む(2026-11-03)。BUNK の絵は ほかの画面でも使うので いつも読む
    const life0 = loadLife();
    const m0 = life0.monz.find((m) => m.uid === life0.activeMonz) ?? life0.monz[0];
    const sp = m0?.species;
    preloadPacks(this, sp === 'mofu' ? ['bunk', 'mofu', 'home'] : ['bunk', 'home']);
    // ほかの 種族は 企画者の お世話用の 絵(2026-11-08)
    if (sp) loadCare(this.load, sp);
    // 1段階めの 姿の 絵(座る・寝る など。2026-11-15〜 BUNK 以外も)
    if (sp && hasCarePoses(sp)) loadCarePoses(this.load, sp);
    // 進化した 姿(2026-11-09 企画者 Lv.30・Lv.60)
    // 2026-12-07 形態は 保存(進化の 場面を 見た 時に 変わる)。進化 待ちなら 次の 姿の 絵も 読む
    const f0 = devFormLevel ? formOf(devFormLevel) : m0 ? formNow(m0) : 1;
    if (sp && m0 && careArtId(sp, f0) !== sp) {
      loadCare(this.load, careArtId(sp, f0));
      if (hasCarePoses(careArtId(sp, f0))) loadCarePoses(this.load, careArtId(sp, f0));
    }
    const nx = sp && m0 && !devFormLevel ? nextEvolution(m0) : 0;
    if (sp && nx) loadCare(this.load, careArtId(sp, nx));
    preloadFurniture(this, loadLife().inventory.owned);
  }

  create(): void {
    this.t = 0;
    this.busy = false;
    this.resetting = false;
    this.evolving = false;
    this.view = undefined;
    // 前に開いたときの手のカーソル・吹き出しは、画面を閉じたときに消えているので作り直す(残っていると手が出なくなる)
    this.strokeHand = undefined;
    this.bubble = undefined;
    this.stroke = null;
    // 姿の絵も作り直すので、前に見せていた姿は忘れる(覚えていると、眠ったまま戻ってきたときに絵が出ずBUNKが消えていた)
    this.shownPose = null;
    this.life = undefined;
    const monz = loadSave()?.firstMonz ?? 'bunk';
    const place = homePlace();
    if (!place) {
      // まだ部屋を選んでいない(生まれた直後など)
      this.scene.start('RoomSelect');
      return;
    }
    this.place = place;
    // 部屋を選ぶ画面で読んだ、ほかの部屋の絵はもう使わないので外す
    for (const p of ALL_PLACES) {
      if (this.textures.exists(homeImageKey(p, true))) this.textures.remove(homeImageKey(p, true));
      if (p !== place && this.textures.exists(homeImageKey(p))) this.textures.remove(homeImageKey(p));
    }
    this.drawBackground();

    // お腹・眠さ・機嫌。閉じていた間のぶんを、まとめて進める
    const record = new LifeRecord(loadLife());
    record.catchUp();
    this.record = record;
    this.saveTimer = 0;

    // MONZ(床の上を自分で動き回る)
    const brain = new BunkBrain(BUNK_MOTION.behavior, Date.now() & 0xffff, TEST_PERSONALITY);
    brain.jabDuration = BUNK_MOTION.poses.guard.jab?.duration ?? 0.34;
    const life = new MonzLife(brain, this.floor, mulberry32((Date.now() >>> 3) & 0xffffffff), (y) => this.depthOf(y), undefined, () => record.needs);
    this.life = life;
    this.shadow = this.add.ellipse(life.x, life.y, 300, 46, 0x000000, 0.28);
    this.species = record.monz.species;
    // 進化して いれば 進化した 姿の 絵(お世話用の 絵の 名前 <種族>_f2 / _f3)
    this.art = careArtId(this.species, devFormLevel ? formOf(devFormLevel) : formNow(record.monz));
    const view =
      this.art !== this.species && this.textures.exists(careKey(this.art))
        ? new CareView(this, life.x, life.y, this.scaleRange[0], this.art)
        : this.species === 'mofu'
        ? new MofuView(this, life.x, life.y, this.scaleRange[0])
        : hasCareImage(this.species) && this.textures.exists(careKey(this.species))
          ? new CareView(this, life.x, life.y, this.scaleRange[0], this.species)
          : new BunkView(this, life.x, life.y, this.scaleRange[0]);
    view.still = false;
    this.view = view;
    this.poseImg = this.add.image(life.x, life.y, '__DEFAULT').setOrigin(0.5, 1).setVisible(false);
    // 指でなでる・タップ: 画面のどこを触ったかで判断する(MONZの体のあたりなら反応。座る・眠るなどの絵のときも同じ)
    // 手のカーソルは画面のどこを触っても出る(ボタン・上の表示の所は除く)。MONZが反応するのは、MONZを触ったときだけ
    this.input.on('pointerdown', (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      // 2026-11-08: 画面を のばした ぶん カメラが ずれているので、ゲームの 中の 位置(worldY)で 見る
      if (over.length || p.worldY < 170 - this.uiShift.up || p.worldY > MENU.y - MENU.h / 2 - 14 + this.uiShift.down) return;
      this.startStroke(p);
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => this.moveStroke(p));
    this.input.on('pointerup', () => this.endStroke());
    this.input.on('pointerupoutside', () => this.endStroke());
    this.zText = this.text(0, 0, 'z', 34, '#ffffff').setVisible(false);

    // 家具(企画者決定 2026-10-21)。MONZは家具をよけて歩く
    const layout0 = HOME_LAYOUTS[this.place];
    const ox0 = this.roomView.ox;
    // 家具の大きさと重なりの順番は、MONZの歩ける床より奥(壁ぎわ)でも遠近が合うように、範囲の外ものばして計算する
    const t = (y: number) => (y - this.yBack) / (this.yFront - this.yBack);
    const furn = new HomeFurniture(
      this,
      record,
      this.roomView,
      this.furnitureFloor,
      this.floor,
      // 企画者の指示(2026-10-22): 奥へ行くと小さくなるのは続けるが、小さくなりすぎないように(MONZより ひかえめに小さくする)
      (y) => (1 - (1 - Phaser.Math.Linear(this.scaleRange[0], this.scaleRange[1], t(y)) / this.scaleRange[1]) * FURNITURE_PERSP) * (layout0.furnitureScale ?? 1),
      (y) => DEPTH.monz + t(y),
      MENU.y - MENU.h / 2 - 14,
      [ox0 + layout0.vanish[0] * this.roomView.k, this.roomView.oy + layout0.vanish[1] * this.roomView.k],
    );
    this.furniture = furn;
    // BUNKの体の横はばの半分(手袋の先まで)。左右の家具に体がめりこまない
    furn.bodyHalf = (y) => BODY_HALF * this.scaleAt(y);
    life.blocked = furn.blocked;
    this.moveOutOfFurniture();
    furn.onEnd = () => {
      this.busy = false;
      this.moveOutOfFurniture();
    };

    this.buildTop(record.monz.name ?? formName(monz, formNow(record.monz)) ?? speciesName(monz));
    this.buildMenu();
    // 公開ページ(main)では 開発用ボタンを 出さない(2026-11-08 企画者「開発用ボタンは 外す」)
    // 2026-12-05 企画者「最初からの ボタン 消して」→ 公開ページの「最初から」は 外した
    if ((import.meta.env as Record<string, string | undefined>).VITE_RELEASE !== '1') this.buildTestButtons();
    if (this.pendingPlace) this.startEdit(this.pendingPlace);
    // 2026-11-08 全画面: 画面が のびた ぶん、上の 表示は いちばん 上・下の ボタンは いちばん 下へ(fillTall の あと)
    this.events.once(Phaser.Scenes.Events.CREATE, () => this.anchorUi());
    // 進化した あと: 新しい 姿で ハート
    if (HomeScene.evolvedMsg) {
      HomeScene.evolvedMsg = '';
      this.hearts(5);
    }
    // 2026-12-07 進化 待ち(ミニゲームなどで レベルが とどいた・前から こえて いた)なら 進化の 場面。なければ 留守の 間に 覚えた 技
    {
      const to = devFormLevel ? 0 : nextEvolution(record.monz);
      if (to) this.time.delayedCall(700, () => this.evolve(to));
      else {
        const t = record.takeNewTechs();
        if (t.length) this.time.delayedCall(700, () => this.talk(this.techLines(t), () => undefined));
      }
    }

    this.cameras.main.fadeIn(400, 0, 0, 0);
    audio.playBgm('home');
    // 画面を離れるときは保存。戻ってきたら、離れていた間のぶんを進める
    const onVisible = () => {
      if (document.hidden) record.tick(0, Date.now(), true);
      else record.catchUp();
    };
    document.addEventListener('visibilitychange', onVisible);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      document.removeEventListener('visibilitychange', onVisible);
      // 「最初から」で消したあとは保存しない(前のデータ・部屋が戻ってしまうため)
      if (!this.resetting) record.tick(0, Date.now(), true);
    });
  }

  /** 背景と、歩ける床の範囲(画面の座標にする) */
  private drawBackground(): void {
    const layout = HOME_LAYOUTS[this.place];
    this.scaleRange = layout.scale;
    const img = this.add.image(W / 2, H / 2, homeImageKey(this.place)).setDepth(-10);
    const w = img.width;
    const h = img.height;
    // 全画面(2026-11-08): 画面が 上下に のびる ぶんまで 部屋の 絵で うめる(床の 範囲も 同じ 倍で 合わせる)
    const tallH = fillSize(this, { w: W, h: H }, { minRatio: 0.4, maxRatio: W / H }).h;
    const k = layout.fit === 'contain' ? Math.min(W / w, tallH / h) : Math.max(W / w, tallH / h);
    img.setScale(k);
    const ox = (W - w * k) / 2;
    const oy = (H - h * k) / 2;
    const sx = w / layout.w;
    const sy = h / layout.h;
    // 絵が画面より横に広いときは、はみ出した所を歩かないようにする(体の半分ぶん内側まで)
    const mapped = layout.floor.map(([x, y]) => [ox + x * sx * k, oy + y * sy * k] as Pt);
    const edge = layout.edge ?? EDGE;
    this.floor = clipPolygonX(mapped, edge, W - edge);
    // 家具は、奥の壁・左右の壁のきわまで置ける(MONZが歩けない所にも)
    // 画面の外にははみ出さない(企画者の指示 2026-10-21)
    this.furnitureFloor = clipPolygonX(layout.furniture.map(([x, y]) => [ox + x * sx * k, oy + y * sy * k] as Pt), 4, W - 4);
    this.roomView = { k, ox, oy };
    this.yBack = Math.min(...this.floor.map((p) => p[1]));
    this.yFront = Math.max(...this.floor.map((p) => p[1]));
  }

  /** 奥(0)〜手前(1) */
  private depthOf(y: number): number {
    return Phaser.Math.Clamp((y - this.yBack) / (this.yFront - this.yBack), 0, 1);
  }

  private scaleAt(y: number): number {
    return Phaser.Math.Linear(this.scaleRange[0], this.scaleRange[1], this.depthOf(y));
  }

  // ---------------- 上の表示 ----------------

  private buildTop(name: string): void {
    const record = this.record!;

    // 名前・レベルのカード
    canvasTexture(this, 'home:card', 430, 138, (ctx) => drawPanel(ctx, 430, 138, 91));
    const card = this.add.container(16, 14).setDepth(DEPTH.ui);
    card.add(this.add.image(0, 0, 'home:card').setOrigin(0, 0));
    // 顔(正式なBUNKの絵から切り抜く)
    canvasTexture(this, 'home:portrait', 116, 116, (ctx) => {
      const faceSp = this.textures.exists(careFaceKey(this.art)) ? this.art : this.species;
      const care = hasCareImage(faceSp) && this.textures.exists(careFaceKey(faceSp));
      const mofu = care || (this.species === 'mofu' && this.textures.exists(MOFU_CUTOUT_KEY));
      const src = this.textures.get(care ? careFaceKey(faceSp) : mofu ? MOFU_CUTOUT_KEY : cutoutKey('guard')).getSourceImage() as HTMLImageElement;
      const r = 54;
      ctx.save();
      ctx.beginPath();
      ctx.arc(58, 58, r, 0, Math.PI * 2);
      ctx.fillStyle = '#ffd23a';
      ctx.fill();
      ctx.clip();
      // 顔のあたり(元の絵の 1278x1230 のうち)
      // MOFU は 顔のまわりだけの絵(mofu_face.webp)をそのまま
      const [fx, fy, fs, W, H] = mofu ? [0, 0, 240, 240, 240] : [300, 210, 680, 1278, 1230];
      ctx.drawImage(src, (fx * src.width) / W, (fy * src.height) / H, (fs * src.width) / W, (fs * src.height) / H, 2, 6, 112, 112);
      ctx.restore();
      ctx.lineWidth = 6;
      ctx.strokeStyle = '#16101c';
      ctx.beginPath();
      ctx.arc(58, 58, r, 0, Math.PI * 2);
      ctx.stroke();
    });
    card.add(this.add.image(14, 11, 'home:portrait').setOrigin(0, 0));
    const ink = '#16101c';
    card.add(this.add.text(140, 18, name, { fontFamily: '"Arial Black", Impact, sans-serif', fontSize: '34px', color: ink }));
    // レベルと、次のレベルまでのゲージ(お世話で経験値がたまる)
    const lv = this.add.text(140, 62, `Lv. ${record.level}`, { fontFamily: UI_FONT, fontSize: '24px', fontStyle: '900', color: ink });
    card.add(lv);
    const bar = this.add.graphics();
    const drawBar = () => {
      bar.clear();
      bar.fillStyle(0x16101c, 1).fillRoundedRect(232, 66, 176, 22, 11);
      bar.fillStyle(0xd9c7a0, 1).fillRoundedRect(236, 70, 168, 14, 7);
      bar.fillStyle(0x2fa8ff, 1).fillRoundedRect(236, 70, Math.max(14, 168 * record.expRate), 14, 7);
    };
    drawBar();
    card.add(bar);
    // 今の気分のひとこと(お腹・なでる・眠さ・機嫌で変わる)
    this.moodText = this.add.text(140, 98, moodWord(record.needs), { fontFamily: UI_FONT, fontSize: '20px', fontStyle: 'bold', color: ink });
    card.add(this.moodText);

    // コインのカード
    canvasTexture(this, 'home:coinCard', 252, 84, (ctx) => {
      drawPanel(ctx, 252, 84, 93);
      const coin = this.icon('coin');
      if (coin) ctx.drawImage(coin, 6, 4, 76, 76);
      else drawCoin(ctx, 44, 42, 27);
    });
    const coinCard = this.add.container(W - 16 - 126, 14 + 42).setDepth(DEPTH.ui);
    // アイテムボタン(企画者決定 2026-10-21: コインの下に小さく)。アイテムボックスを開く
    canvasTexture(this, 'home:itemButton', 150, 60, (ctx) => {
      drawPanel(ctx, 150, 60, 95);
      ctx.fillStyle = ink;
      ctx.font = `900 26px ${UI_FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('アイテム', 75, 31);
      ctx.textAlign = 'left';
    });
    this.add
      .image(W - 16 - 75, 14 + 84 + 10 + 30, 'home:itemButton')
      .setDepth(DEPTH.ui)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.openItems('box'));
    // もようがえボタン(置いてある家具を動かす・しまう)
    canvasTexture(this, 'home:editButton', 150, 60, (ctx) => {
      drawPanel(ctx, 150, 60, 96);
      ctx.fillStyle = ink;
      ctx.font = `900 22px ${UI_FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('もようがえ', 75, 31);
      ctx.textAlign = 'left';
    });
    this.add
      .image(W - 16 - 75, 14 + 84 + 10 + 30 + 68, 'home:editButton')
      .setDepth(DEPTH.ui)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.startEdit());
    // バインダーボタン(企画者決定 2026-10-26: もようがえの下)。MYTHCLASH の持っているカードを見る
    canvasTexture(this, 'home:binderButton', 150, 60, (ctx) => {
      drawPanel(ctx, 150, 60, 97);
      ctx.fillStyle = ink;
      ctx.font = `900 22px ${UI_FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('バインダー', 75, 31);
      ctx.textAlign = 'left';
    });
    this.add
      .image(W - 16 - 75, 14 + 84 + 10 + 30 + 68 * 2, 'home:binderButton')
      .setDepth(DEPTH.ui)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.openBinder());
    // フレンドボタン(2026-12-05 企画者「バインダーと 設定の 間に フレンド」)
    canvasTexture(this, 'home:friendButton', 150, 60, (ctx) => {
      drawPanel(ctx, 150, 60, 99);
      ctx.fillStyle = ink;
      ctx.font = `900 24px ${UI_FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('フレンド', 75, 31);
      ctx.textAlign = 'left';
    });
    this.add
      .image(W - 16 - 75, 14 + 84 + 10 + 30 + 68 * 3, 'home:friendButton')
      .setDepth(DEPTH.ui)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => {
        audio.unlock();
        audio.se('tap');
        openFriendPanel();
      });
    // 設定ボタン(2026-11-07 企画者: 下の 設定を 冒険に したので、じゃまに ならない 右上の 小さい ボタンへ)
    canvasTexture(this, 'home:settingsButton', 150, 60, (ctx) => {
      drawPanel(ctx, 150, 60, 98);
      ctx.fillStyle = ink;
      ctx.font = `900 24px ${UI_FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('⚙ 設定', 75, 31);
      ctx.textAlign = 'left';
    });
    this.add
      .image(W - 16 - 75, 14 + 84 + 10 + 30 + 68 * 4, 'home:settingsButton')
      .setDepth(DEPTH.ui)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => {
        audio.se('tap');
        openSoundSettings(this);
      });
    coinCard.add(this.add.image(0, 0, 'home:coinCard'));
    const shown = { v: record.coins };
    const label = this.add.text(104, 2, shown.v.toLocaleString(), { fontFamily: '"Arial Black", Impact, sans-serif', fontSize: '34px', color: ink }).setOrigin(1, 0.5);
    coinCard.add(label);
    // 増えたり減ったりしたときは、数字が動いて、札が少しはねる
    record.on((e) => {
      drawBar();
      lv.setText(`Lv. ${record.level}`);
      if (e.type === 'levelUp') {
        this.levelUp(e.level, e.gain, e.learned);
        // ここで 見せた 技は「まだ 見せて いない 技」から けす
        record.takeNewTechs();
        // 進化(2026-12-07 ポケモンの 進化 みたいに): レベルアップの 文字の あと、画面を 作りなおして 進化の 場面
        if (nextEvolution(record.monz) && !this.evolving) {
          this.evolving = true;
          this.time.delayedCall(2900, () => this.scene.restart());
        }
        return;
      }
      // 経験値が増えただけのとき: ゲージは上で描き直した(なでる・ごはんと同時に動く。企画者 2026-10-28)
      if (e.type === 'exp') return;
      const { coins, delta } = e;
      this.tweens.add({
        targets: shown,
        v: coins,
        duration: 500,
        ease: 'Cubic.easeOut',
        onUpdate: () => label.setText(Math.round(shown.v).toLocaleString()),
      });
      this.tweens.add({ targets: coinCard, scale: 1.12, duration: 110, yoyo: true, ease: 'Sine.easeOut' });
      const pop = this.text(coinCard.x + 20, coinCard.y + 50, `${delta > 0 ? '+' : ''}${delta}`, 30, delta > 0 ? '#ffd23a' : '#ff4fa3').setDepth(DEPTH.ui + 1);
      this.tweens.add({ targets: pop, y: pop.y + 40, alpha: 0, duration: 900, ease: 'Cubic.easeOut', onComplete: () => pop.destroy() });
      audio.se(delta > 0 ? 'select' : 'back');
    });
  }

  /** 企画者のアイコン画像(読み込めていなければ undefined) */
  private icon(name: string, rawKey = false): CanvasImageSource | undefined {
    const key = rawKey ? name : homeIconKey(name);
    return this.textures.exists(key) ? (this.textures.get(key).getSourceImage() as CanvasImageSource) : undefined;
  }

  /** 今の行動に合う姿の絵(なければ null = ふつうのBUNKを動かす) */
  private poseFor(): PoseName | null {
    // 姿の絵(座る・眠るなど)は 1段階めだけ。BUNK と、絵が とどいた 種族(2026-11-15〜 MOFU から)
    // 2026-11-16〜 進化した 姿も(BUNKER から)。絵が ある 姿だけ
    if (this.art !== 'bunk' && !hasCarePoses(this.art)) return null;
    const life = this.life!;
    // 眠っているときは、なでられていても眠った姿のまま
    if (life.act === 'sleep' && this.textures.exists(this.poseKey('sleep'))) return 'sleep';
    // 気持ちの 絵(喜ぶ・怒る・びっくり・泣く)。絵が ある 種族だけ(BUNK は 顔の 部品)
    const r = life.body.reaction;
    const feel: PoseName | null =
      r?.kind === 'angry' ? 'angry' : r?.kind === 'surprised' ? 'surprised' : r?.kind === 'happy' || r?.face === 'happy' ? 'happy' : life.act === 'cry' || (r?.face === 'sad' && life.act !== 'beg') ? 'cry' : null;
    if (feel && this.textures.exists(this.poseKey(feel))) return feel;
    if (life.isPaused || life.body.reaction?.kind === 'happy' || life.body.reaction?.kind === 'angry' || life.body.reaction?.kind === 'surprised') return null;
    const n = this.record?.needs;
    const has = (p: PoseName) => (this.textures.exists(this.poseKey(p)) ? p : null);
    switch (life.act) {
      case 'sleep':
        return has('sleep');
      case 'stretch':
        return has('stretch');
      case 'beg':
        return has('hungry');
      case 'look':
        // 見渡す: 横を向いた絵と、正面のBUNKを交互に
        // 絵が 向いている 方を 向いた 時だけ(BUNK は 左・MOFU は 右)
        return life.facing === (CARE_LOOK_DIR[this.art] ?? -1) ? has('look') : null;
      case 'rest':
        if (n && n.mood < 0.3) return null;
        return n && n.sleepy > 0.6 ? has('sleepy') : has('sit');
      default:
        return null;
    }
  }

  /** 姿の 絵の 名前(BUNK は bunk:pose:〜、ほかの 種族は pose:<種族>:〜) */
  private poseKey(pose: PoseName): string {
    return this.art === 'bunk' ? bunkPoseKey(pose) : carePoseKey(this.art, pose);
  }

  /** 姿の 絵の 高さ(立っている BUNK = 1) */
  private poseHeight(pose: PoseName): number {
    return this.art === 'bunk' ? (BUNK_POSE_IMAGES[pose as BunkPoseImage]?.height ?? 1) : (CARE_POSES[this.art]?.[pose]?.height ?? 1);
  }

  private showPose(pose: PoseName | null, sc: number): void {
    const img = this.poseImg!;
    const life = this.life!;
    const view = this.view!;
    if (pose !== this.shownPose) {
      this.shownPose = pose;
      if (pose) {
        img.setTexture(this.poseKey(pose));
        // 切りかわるときに、少しだけふわっと
        img.setAlpha(0.4);
        this.tweens.add({ targets: img, alpha: 1, duration: 160 });
      }
    }
    // 見え方は毎回そろえる(何かの拍子にどちらも消えたままにならないように)
    img.setVisible(!!pose);
    view.setVisible(!pose);
    if (!pose) return;
    const target = this.poseHeight(pose) * MONZ_H * sc;
    const base = target / img.height;
    // ゆっくり呼吸(眠っているときはもっとゆっくり)。伸びは、ぐーっと上へ
    const period = pose === 'sleep' ? 3.2 : 2.2;
    const breath = 1 + 0.018 * Math.sin((this.t * Math.PI * 2) / period);
    const stretchUp = pose === 'stretch' ? 1 + 0.04 * Math.sin(Math.min(1, (this.t % 2.4) / 1.2) * Math.PI) : 1;
    // 気持ちの 絵の 動き: 喜ぶ = ぴょんぴょん・怒る = ぷるぷる・びっくり = はじめに 小さく とぶ
    const age = life.body.reaction?.age ?? 0;
    const hop = pose === 'happy' ? Math.abs(Math.sin(this.t * 9)) * 14 : pose === 'surprised' && age < 0.3 ? Math.sin((age / 0.3) * Math.PI) * 22 : 0;
    const shake = pose === 'angry' ? Math.sin(this.t * 60) * 3 : 0;
    img.setPosition(life.x + shake, life.y + 4 - hop).setScale(base * (2 - breath), base * breath * stretchUp).setDepth(DEPTH.monz + this.depthOf(life.y));
  }

  /** 頭の上の吹き出し(肉の絵) */
  private showBubble(on: boolean): void {
    const life = this.life!;
    if (!this.bubble) {
      const meat = this.icon(MEAT_KEY, true);
      canvasTextureOnce(this, 'home:bubble', 150, 130, (ctx) => {
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#16101c';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.ellipse(75, 56, 68, 50, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(52, 98);
        ctx.lineTo(40, 126);
        ctx.lineTo(74, 104);
        ctx.fill();
        ctx.stroke();
        ctx.fillRect(48, 92, 30, 12);
        if (meat) ctx.drawImage(meat, 22, 22, 106, 69);
      });
      this.bubble = this.add.image(0, 0, 'home:bubble').setOrigin(0.25, 1).setDepth(DEPTH.effect).setScale(0.75).setVisible(false);
    }
    const b = this.bubble;
    if (on && !b.visible) {
      b.setVisible(true).setScale(0.2);
      this.tweens.add({ targets: b, scale: 0.75, duration: 260, ease: 'Back.easeOut' });
    }
    if (!on) b.setVisible(false);
    if (on) b.setPosition(life.x + 30, life.y - MONZ_H * this.scaleAt(life.y) + 10 + Math.sin(this.t * 4) * 4);
  }

  /** 画面のまん中に短い知らせ(テスト用) */
  private toast(msg: string): void {
    const t = this.text(W / 2, 600, msg, 34, '#ffffff').setDepth(DEPTH.popup);
    this.tweens.add({ targets: t, alpha: 0, delay: 1000, duration: 400, onComplete: () => t.destroy() });
  }

  /** レベルアップの演出 */
  /** 姿の 絵(お世話の 絵。BUNK・MOFU の 第1形態は 切りぬきの 絵) */
  private artKey(id: string): string {
    if (this.textures.exists(careKey(id))) return careKey(id);
    if (id === 'mofu' && this.textures.exists(MOFU_CUTOUT_KEY)) return MOFU_CUTOUT_KEY;
    return cutoutKey('guard');
  }

  /** 覚えた 技の 文 */
  private techLines(names: string[]): string[] {
    const u = [...new Set(names)];
    return u.map((n, i) => `「${getTech(n).name}」を おぼえた！${i === u.length - 1 ? '\n（ステータスの「わざ」で セットできるよ）' : ''}`);
  }

  /**
   * 下の 文の 箱(さわると 次へ)。全部 読んだら done。画面の ほかの 所は さわれない
   */
  private talk(lines: string[], done: () => void, layer?: Phaser.GameObjects.Container): void {
    if (!lines.length) return done();
    const own = !layer;
    const box = layer ?? this.add.container(0, 0).setDepth(DEPTH.popup + 20);
    const top = -this.cameras.main.scrollY;
    // 画面の どこを さわっても 次へ
    const catcher = this.add.rectangle(W / 2, H / 2, W, H + top * 2 + 400, 0x000000, own ? 0.35 : 0.001).setInteractive();
    box.add(catcher);
    const by = H + top - 230;
    const panel = this.add.rectangle(W / 2, by, W - 60, 190, 0x16101c, 0.94).setStrokeStyle(6, 0xffd23a).setInteractive();
    const txt = this.add.text(W / 2, by - 6, '', { fontFamily: UI_FONT, fontSize: '34px', fontStyle: '900', color: '#ffffff', align: 'center', wordWrap: { width: W - 120 } }).setOrigin(0.5);
    const arrow = this.add.text(W - 70, by + 66, '▼', { fontFamily: UI_FONT, fontSize: '28px', color: '#ffd23a' }).setOrigin(0.5);
    this.tweens.add({ targets: arrow, y: arrow.y + 8, duration: 400, yoyo: true, repeat: -1 });
    box.add([panel, txt, arrow]);
    let i = 0;
    const show = () => txt.setText(lines[i]);
    show();
    const next = () => {
      audio.se('tap');
      i++;
      if (i < lines.length) return show();
      panel.destroy();
      txt.destroy();
      arrow.destroy();
      catcher.destroy();
      if (own) box.destroy();
      done();
    };
    panel.on('pointerdown', next);
    catcher.on('pointerdown', next);
  }

  /**
   * 進化の 場面(2026-12-07 企画者「ポケモンの 進化 みたいに」「とめられる」)。
   * 暗く なって 光りはじめる → 前の 姿と 新しい 姿が 白く 光って 入れかわる(だんだん 速く) → 光が はじけて 新しい 姿 →「進化した！」→ 覚えた 技。
   * とちゅうで「とめる」と 前の 姿の まま(次に レベルが 上がるまで 進化しない)
   */
  private evolve(to: 2 | 3): void {
    const record = this.record;
    if (!record || this.resetting) return;
    this.evolving = true;
    this.busy = true;
    const sp = this.species;
    const from = (to - 1) as 1 | 2;
    const oldName = record.monz.name && from === 1 ? record.monz.name : formName(sp, from);
    const newName = formName(sp, to);
    const top = -this.cameras.main.scrollY;
    const layer = this.add.container(0, 0).setDepth(DEPTH.popup + 20);
    const dark = this.add.rectangle(W / 2, H / 2, W, H + top * 2 + 400, 0x0a0612, 0).setInteractive();
    layer.add(dark);
    this.tweens.add({ targets: dark, fillAlpha: 0.92, duration: 600 });
    const cy = H * 0.42;
    const fit = (img: Phaser.GameObjects.Image) => img.setScale(Math.min(620 / img.height, (W - 120) / img.width));
    const glow = this.add.circle(W / 2, cy, 260, 0xfff3b0, 0).setBlendMode(Phaser.BlendModes.ADD);
    const oldImg = fit(this.add.image(W / 2, cy, this.artKey(careArtId(sp, from))));
    const newImg = fit(this.add.image(W / 2, cy, this.artKey(careArtId(sp, to)))).setVisible(false);
    oldImg.setAlpha(0);
    layer.add([glow, oldImg, newImg]);
    this.tweens.add({ targets: oldImg, alpha: 1, duration: 500 });
    let stopped = false;
    let done = false;
    const timers: Phaser.Time.TimerEvent[] = [];
    // とめる ボタン(光って いる 間 だけ)
    const sb = this.add.rectangle(W - 140, H + top - 420, 200, 76, 0xffffff).setStrokeStyle(5, 0x16101c).setInteractive();
    const sl = this.add.text(sb.x, sb.y, 'とめる', { fontFamily: UI_FONT, fontSize: '32px', fontStyle: '900', color: '#16101c' }).setOrigin(0.5);
    const stopBtn = { setVisible: (v: boolean) => (sb.setVisible(v), sl.setVisible(v)) };
    stopBtn.setVisible(false);
    layer.add([sb, sl]);
    const finish = () => {
      layer.destroy();
      this.busy = false;
      HomeScene.evolvedMsg = 'x';
      this.scene.restart();
    };
    sb.on('pointerdown', () => {
      if (done || stopped) return;
      stopped = true;
      timers.forEach((t) => t.remove());
      this.tweens.killTweensOf([glow, oldImg, newImg]);
      stopBtn.setVisible(false);
      glow.setAlpha(0);
      newImg.setVisible(false);
      oldImg.setVisible(true).clearTint();
      oldImg.tintMode = Phaser.TintModes.MULTIPLY;
      audio.se('back');
      record.stopEvolution();
      this.talk([`${oldName} は 進化を やめた`], () => {
        layer.destroy();
        this.busy = false;
        this.evolving = false;
      }, layer);
    });
    const reveal = () => {
      if (stopped) return;
      done = true;
      stopBtn.setVisible(false);
      this.cameras.main.flash(900, 255, 255, 255);
      audio.se('cheer');
      oldImg.setVisible(false);
      newImg.setVisible(true).clearTint();
      newImg.tintMode = Phaser.TintModes.MULTIPLY;
      const s0 = newImg.scaleX;
      newImg.setScale(s0 * 0.85);
      this.tweens.add({ targets: newImg, scale: s0, duration: 500, ease: 'Back.easeOut' });
      this.tweens.add({ targets: glow, alpha: 0, duration: 800 });
      // きらきら
      for (let k = 0; k < 18; k++) {
        const a = (k / 18) * Math.PI * 2;
        const st = this.add.star(W / 2, cy, 5, 8, 20, 0xffe36a).setBlendMode(Phaser.BlendModes.ADD);
        layer.add(st);
        this.tweens.add({ targets: st, x: W / 2 + Math.cos(a) * 420, y: cy + Math.sin(a) * 420, alpha: 0, angle: 180, duration: 1200, ease: 'Cubic.easeOut', onComplete: () => st.destroy() });
      }
      const learned = [...record.evolve(), ...record.takeNewTechs()];
      this.time.delayedCall(900, () => this.talk([`おめでとう！\n${oldName} は ${newName} に 進化した！`, ...this.techLines(learned)], finish, layer));
    };
    // 1. 光りはじめる
    this.time.delayedCall(700, () => {
      if (stopped) return;
      audio.se('mcSpecial');
      this.talk([`${oldName} の 体が 光りはじめた…！`], () => undefined, layer);
      // 文の 箱は 自動で 先へ(さわらなくても 進む)
      this.tweens.add({ targets: glow, fillAlpha: 0.55, scale: 1.3, duration: 1600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    });
    // 2. 白く 光って 入れかわる(だんだん 速く)
    this.time.delayedCall(2300, () => {
      if (stopped) return;
      // 文の 箱を けす(とめる ボタンを 見せる)
      for (const o of [...layer.list]) if (o !== dark && o !== glow && o !== oldImg && o !== newImg && o !== sb && o !== sl) o.destroy();
      stopBtn.setVisible(true);
      for (const im of [oldImg, newImg]) {
        im.setTint(0xffffff);
        im.tintMode = Phaser.TintModes.FILL;
      }
      let t = 0;
      let gap = 520;
      let showNew = false;
      while (gap > 50) {
        t += gap;
        const sw = showNew;
        timers.push(
          this.time.delayedCall(t, () => {
            oldImg.setVisible(sw);
            newImg.setVisible(!sw);
            audio.se('tap');
          }),
        );
        showNew = !showNew;
        gap *= 0.86;
      }
      // さいごは 白い まま 少し → はじける
      timers.push(this.time.delayedCall(t + 120, () => (oldImg.setVisible(false), newImg.setVisible(true))));
      timers.push(this.time.delayedCall(t + 700, reveal));
    });
  }
  private evolving = false;
  /** 進化した あとに 出す 文字(画面を 作りなおした あと) */
  static evolvedMsg = '';

  private levelUp(level: number, gain: StatBlock, learned: string[] = []): void {
    audio.se('sting');
    const gains = STAT_KEYS.filter((k) => gain[k] > 0)
      .map((k) => `${STAT_LABELS[k]} +${gain[k]}`)
      .join('  ');
    const t = this.text(W / 2, 470, `LEVEL UP!\nLv. ${level}`, 64, '#ffd23a').setDepth(DEPTH.popup).setScale(0.3);
    // 3Dバトルの技を覚えたとき(Ver.44 2026-11-01)
    const techs = learned.map((n) => `\n「${getTech(n).name}」を おぼえた！`).join('') + (learned.length ? '\n（ステータスの「わざ」で セットできるよ）' : '');
    const sub = this.text(W / 2, 590, `${gains}\nポイント +1${techs}`, 24, '#ffffff').setDepth(DEPTH.popup).setAlpha(0);
    this.tweens.add({ targets: sub, alpha: 1, delay: 300, duration: 300 });
    this.tweens.add({ targets: sub, alpha: 0, delay: 2600, duration: 500, onComplete: () => sub.destroy() });
    this.tweens.add({ targets: t, scale: 1, duration: 420, ease: 'Back.easeOut' });
    this.tweens.add({ targets: t, alpha: 0, y: t.y - 60, delay: 2600, duration: 500, onComplete: () => t.destroy() });
    this.hearts(3);
  }

  /** のびた 画面に 合わせて、上の 表示を 上へ・下の ボタンを 下へ */
  /** anchorUi で 上の 表示・下の ボタンを ずらした 量 */
  private uiShift = { up: 0, down: 0 };

  private anchorUi(): void {
    const ex = -this.cameras.main.scrollY;
    if (ex <= 0) return;
    const safe = safeInsets(this);
    const up = Math.max(0, ex - safe.top);
    // 2026-11-08 企画者「下を のばしたから ボタンの 位置 おかしい。もう少し バランスよく 下に」:
    // iPhone の 下の バーの ぶんを まるごと あけると 下が 広く あきすぎるので、半分だけ よける
    const down = Math.max(0, ex - safe.bottom * 0.45);
    this.uiShift = { up, down };
    for (const o of this.children.list) {
      const g = o as unknown as Phaser.GameObjects.Components.Depth & Phaser.GameObjects.Components.Transform;
      if (g.depth !== DEPTH.ui && g.depth !== DEPTH.ui - 1) continue;
      if (g.y > H / 2) {
        g.y += down;
        // ボタンの 下の 暗い 帯は 下まで のばす
        if (o instanceof Phaser.GameObjects.Rectangle) o.setSize(o.width, o.height + ex);
      } else g.y -= up;
    }
  }

  // ---------------- 下のメニュー ----------------

  private buildMenu(): void {
    // ボタンの下の暗い帯(背景とボタンを分ける)
    this.add.rectangle(0, MENU.y - MENU.h / 2 - 14, W, H, 0x16101c, 0.55).setOrigin(0, 0).setDepth(DEPTH.ui - 1);
    const total = HOME_ACTIONS.length * MENU.w + (HOME_ACTIONS.length - 1) * MENU.gap;
    HOME_ACTIONS.forEach((action, i) => {
      const key = `home:menu:${action}`;
      canvasTexture(this, key, MENU.w, MENU.h, (ctx) => drawMenuButton(ctx, MENU.w, MENU.h, action, HOME_ACTION_LABELS[action], HOME_ACTION_READY[action], 70 + i, this.icon(action)));
      const x = (W - total) / 2 + MENU.w / 2 + i * (MENU.w + MENU.gap);
      const btn = this.add.image(x, MENU.y, key).setDepth(DEPTH.ui).setInteractive({ useHandCursor: true });
      btn.on('pointerdown', () => {
        this.tweens.add({ targets: btn, scale: 0.9, duration: 70, yoyo: true });
        this.act(action);
      });
    });
  }

  /** 【テスト用】回答を消して質問からやり直す / 誕生の演出だけをもう一度 / コインを増やす */
  private buildTestButtons(): void {
    // 設定ボタンの ぶん 下へ(2026-11-07)
    const button = (y: number, label: string, onTap: () => void) =>
      this.add
        .text(W - 16, y + 128, label, { fontFamily: UI_FONT, fontSize: '20px', color: '#ffffff', backgroundColor: '#16101caa', padding: { x: 10, y: 6 } })
        .setOrigin(1, 0)
        .setDepth(DEPTH.ui)
        .setInteractive({ useHandCursor: true })
        .on('pointerdown', onTap);
    button(330, '最初から', () => {
      // お世話画面のデータ(場所・コイン)も消して、場所を決め直す
      this.resetting = true;
      clearSave();
      clearLife();
      this.scene.start('Title');
    });
    button(372, '誕生をもう一度', () => {
      // 確認用(企画者決定 2026-10-22): お世話のデータを全部消して、生まれるところから(最初の質問の答えだけ残す)。
      // 画面を閉じるときの保存で戻らないようにする
      this.resetting = true;
      clearLife();
      this.scene.start('Birth', { intro: true });
    });
    // 【仮】部屋を変えるのは、いずれショップでコインを使う(企画者決定)。ショップができるまでの確認用
    button(498, '部屋を選び直す', () => this.scene.start('RoomSelect'));
    button(414, '+1000コイン', () => this.record?.add(1000));
    // 確認用(2026-11-03 → 2026-11-08 全種族): 種族を じゅんばんに 切りかえて、お世話画面の 姿を 見る
    const next = FIRST_MONZ[(FIRST_MONZ.indexOf(this.species as (typeof FIRST_MONZ)[number]) + 1) % FIRST_MONZ.length];
    button(540, `${speciesName(next)}にする`, () => {
      if (isSpecies(next)) this.record?.setSpecies(next);
      this.scene.restart();
    });
    // 確認用(2026-11-16): 進化した 姿(2・3段階め)の 絵を 見る。見た目だけ(レベル・保存は そのまま)
    const forms = [0, 30, 60];
    const fi = Math.max(0, forms.indexOf(devFormLevel));
    button(582, `姿: ${['ふつう', '2段階め', '3段階め'][(fi + 1) % 3]}にする`, () => {
      devFormLevel = forms[(fi + 1) % 3];
      this.scene.restart();
    });
    // 確認用(2026-12-07): 進化の 場面を もう一度 見る(Lv.30 に とどいて いなければ Lv.30 に する)
    button(624, '進化を 見る', () => {
      devFormLevel = 0;
      this.record?.devRewindEvolution();
      this.scene.restart();
    });
    // 時間を進めて、お腹がすいたり眠くなったりするのを確かめる
    button(456, '6時間すすめる', () => {
      this.record?.advance(6);
      this.toast('6時間すすめました');
    });
  }

  private act(action: HomeAction): void {
    if (this.busy) return;
    if (action === 'food') this.feed();
    else if (action === 'status') this.openStatus();
    else if (action === 'shop') this.openItems('shop');
    else if (action === 'minigame') {
      audio.se('next');
      this.cameras.main.fadeOut(200, 0, 0, 0);
      this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.start('MinigameSelect'));
    }
    else if (action === 'adventure') {
      // 冒険(2026-11-07 企画者)。2026-11-14〜 公開ページでは「じゅんび中」だった → 2026-12-02 企画者「公開したい」で 公開ページでも 入れる
      // 2026-12-05 企画者「冒険 入る 時 お世話画面が 一瞬 映る」→ ゆっくり 暗く しないで すぐ 切りかえる
      this.busy = true;
      audio.se('next');
      this.scene.start('Adventure');
    }
    else if (action === 'battle') {
      // バトルメニュー: アクションバトル(練習場)と MYTHCLASH を選ぶ(企画者決定 2026-10-26)
      this.busy = true;
      audio.se('next');
      this.cameras.main.fadeOut(200, 0, 0, 0);
      this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.start('BattleMenu'));
    }
    else this.comingSoon(HOME_ACTION_LABELS[action]);
  }

  /** もようがえ(家具を置く・動かす)。MONZはそのあいだ止まる */
  private startEdit(newItem?: string): void {
    if (!this.furniture || this.furniture.editing) return;
    if (newItem === undefined && this.busy) return;
    this.busy = true;
    this.endStroke();
    this.furniture.startEdit(newItem);
  }

  /** 家具の上や、家具のすきま(床のいちばん広い所から切りはなされた所)にMONZがいたら、広い床に移す */
  private moveOutOfFurniture(): void {
    const life = this.life;
    const furn = this.furniture;
    if (!life || !furn) return;
    if (!furn.blocked([life.x, life.y]) && furn.inMainFloor([life.x, life.y])) return;
    const rng = mulberry32((Date.now() >>> 5) & 0xffffffff);
    for (let i = 0; i < 200; i++) {
      const p = randomPointIn(rng, this.floor);
      if (!furn.blocked(p) && furn.inMainFloor(p)) {
        [life.x, life.y] = p;
        return;
      }
    }
  }

  /** カードバインダー(BinderScene) */
  private openBinder(): void {
    if (this.busy) return;
    this.busy = true;
    audio.se('next');
    this.cameras.main.fadeOut(200, 0, 0, 0);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.start('Binder', { back: 'Home' }));
  }

  /** ショップ・アイテムボックス(ShopScene) */
  private openItems(mode: 'shop' | 'box'): void {
    if (this.busy) return;
    this.busy = true;
    audio.se('next');
    this.cameras.main.fadeOut(200, 0, 0, 0);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.start('Shop', { mode }));
  }

  // ---------------- MONZとのふれあい ----------------

  /** MONZをタップ: 足を止めて、こっちを見る(眠っていたら起きて嫌がる。眠ければ、またすぐ眠る) */
  private tapMonz(): void {
    if (this.busy || !this.life) return;
    const kind = this.life.tapped();
    if (kind === 'angry') {
      this.record?.setAsleep(false);
      audio.se('angry');
    } else audio.se('surprised', { pitch: 1.3 });
  }

  // ---- 指でなぞってなでる ----
  /** なでた距離(px)がこれだけたまるたびに反応する */
  private static STROKE_STEP = 70;

  /**
   * 手のカーソルの人さし指の先(画面の座標)。企画者の指示(2026-10-22): 当たりは指先のあたりだけ。
   * 手の絵は本物の指より上に出している(showStrokeHand)ので、その指先の所で判定する
   */
  private tipOf(x: number, y: number): Pt {
    return [x + HAND_TIP_OFFSET[0], y + HAND_TIP_OFFSET[1]];
  }

  /** 指先がMONZの体の上か(体の絵より少し内側。広すぎると、そばを触ってもなでたことになるため) */
  private onMonz(x: number, y: number): boolean {
    const life = this.life;
    if (!life) return false;
    const [tx, ty] = this.tipOf(x, y);
    const sc = this.scaleAt(life.y);
    return Math.abs(tx - life.x) < 430 * sc && ty < life.y - 40 * sc && ty > life.y - (MONZ_H - 80) * sc;
  }

  private startStroke(p: Phaser.Input.Pointer): void {
    if (this.busy || !this.life) return;
    if (this.strokeHand) this.tweens.killTweensOf(this.strokeHand);
    const onMonz = this.onMonz(p.worldX, p.worldY);
    // 床を押さえたら、BUNKが指を追いかけてくる(企画者決定 2026-10-22。眠い・機嫌が悪い・お腹がすいているときは来ない)
    const follow = !onMonz && this.life.follow(this.tipOf(p.worldX, p.worldY));
    this.stroke = { x: p.worldX, y: p.worldY, dist: 0, sinceTick: 0, ticks: 0, happy: 0, angry: false, onMonz, follow };
    // 触ったらすぐ手を出す(指で隠れないよう、指の少し上に)
    this.showStrokeHand(p.worldX, p.worldY);
  }

  private moveStroke(p: Phaser.Input.Pointer): void {
    const s = this.stroke;
    const life = this.life;
    if (!s || !life || !p.isDown || s.angry) return;
    const d = Math.hypot(p.worldX - s.x, p.worldY - s.y);
    s.x = p.worldX;
    s.y = p.worldY;
    this.showStrokeHand(p.worldX, p.worldY);
    if (s.follow) {
      // 指がBUNKの体の上に来たら(BUNKが追いついた・指をBUNKにのせた)、追いかけるのをやめて なでるに切りかえる
      if (this.onMonz(p.worldX, p.worldY)) {
        life.follow(null);
        s.follow = false;
        s.onMonz = true;
        s.dist = 0;
        s.sinceTick = 0;
      } else {
        life.follow(this.tipOf(p.worldX, p.worldY));
        return;
      }
    }
    // MONZの体の上をなぞっているときだけ数える
    if (!this.onMonz(p.worldX, p.worldY)) return;
    s.dist += d;
    s.sinceTick += d;
    if (s.sinceTick < HomeScene.STROKE_STEP) return;
    s.sinceTick = 0;
    s.ticks++;
    const kind = life.stroked(this.record?.touchFull ?? false);
    if (kind === 'angry') {
      // 嫌がった: そこでやめる
      s.angry = true;
      audio.se('angry');
      this.hideStrokeHand();
      return;
    }
    s.happy++;
    audio.se('tap', { pitch: kind === 'asleep' ? 0.8 : 1.25 + Math.random() * 0.2 });
    // ときどきハート(眠っているときは小さく1つ)
    if (s.ticks % 3 === 0 && Math.random() < 0.6) {
      this.hearts(kind === 'asleep' ? 1 : 1 + Math.floor(Math.random() * 2));
      if (kind === 'happy' && Math.random() < 0.5) audio.se('happy');
    }
  }

  private endStroke(): void {
    const s = this.stroke;
    this.stroke = null;
    if (s?.follow) {
      this.life?.follow(null);
      this.hideStrokeHand();
      return;
    }
    if (!s || !this.life) {
      this.hideStrokeHand();
      return;
    }
    // ほとんど動かしていなければタップ: 手で「ちょん」とつついてから消す
    if (s.ticks === 0 && s.dist < 18) {
      this.pokeHand();
      if (s.onMonz) this.tapMonz();
      return;
    }
    this.hideStrokeHand();
    // なで終わり: 機嫌と経験値(1回のなでるにつき1回ぶん)
    if (s.ticks > 0) this.record?.pet(!s.angry && s.happy > 0);
  }

  private showStrokeHand(x: number, y: number): void {
    // 企画者の手の絵(指さしの手)。人さし指の先を、触った所の少し上に合わせる(本物の指で隠れないように)
    const useImage = this.textures.exists(HAND_KEY);
    if (!this.strokeHand) {
      if (useImage) {
        this.strokeHand = this.add.image(0, 0, HAND_KEY).setOrigin(HAND_TIP[0], HAND_TIP[1]).setDepth(DEPTH.effect).setScale(105 / 300);
      } else {
        canvasTextureOnce(this, 'home:hand', 220, 220, (ctx) => drawIcon(ctx, 'pet', 110, 116, 82));
        this.strokeHand = this.add.image(0, 0, 'home:hand').setDepth(DEPTH.effect).setScale(0.6);
      }
    }
    const wobble = Math.sin(this.t * 14) * 8;
    // 手の絵がまるごと指より上に見えるように(指先から下に手が描いてあるので、そのままだと本物の指に隠れる)
    if (useImage) this.strokeHand.setVisible(true).setAlpha(1).setPosition(x + HAND_TIP_OFFSET[0], y + HAND_TIP_OFFSET[1]).setAngle(wobble);
    else this.strokeHand.setVisible(true).setPosition(x + 16, y - 90).setAngle(180 + wobble);
  }

  private hideStrokeHand(): void {
    if (!this.strokeHand) return;
    this.tweens.killTweensOf(this.strokeHand);
    this.strokeHand.setVisible(false).setAlpha(1);
  }

  /** タップしたとき: 手が少しつつく動きをして、ふわっと消える */
  private pokeHand(): void {
    const h = this.strokeHand;
    if (!h) return;
    this.tweens.killTweensOf(h);
    h.setVisible(true).setAlpha(1);
    this.tweens.chain({
      targets: h,
      tweens: [
        { x: h.x + 6, y: h.y + 12, duration: 90, ease: 'Quad.easeOut' },
        { x: h.x, y: h.y, duration: 120, ease: 'Quad.easeIn' },
        { alpha: 0, duration: 260, delay: 250, onComplete: () => this.hideStrokeHand() },
      ],
    });
  }

  /** ごはん: 骨付き肉が落ちてきて、3口で食べる(かじった跡が増えて、最後は消える) */
  private feed(): void {
    const view = this.view!;
    const life = this.life!;
    const brain = life.body;
    this.busy = true;
    life.pause(6);
    audio.se('select');
    const s = this.scaleAt(life.y) / this.scaleRange[1];
    // ごはんは骨付き肉(企画者の絵)。ひとくちごとに、かじった跡が増える。絵を読み込めなかったときは仮の絵
    const meat = this.icon(MEAT_KEY, true);
    for (let b = 0; b <= 3; b++) canvasTextureOnce(this, `home:meat${b}`, 220, meat ? 143 : 150, (ctx) => (meat ? drawMeatImage(ctx, meat, 220, 143, b) : drawMeat(ctx, b)));
    const side: 1 | -1 = insidePolygon([life.x + 150 * s * life.facing, life.y], this.floor) ? life.facing : life.facing === 1 ? -1 : 1;
    life.facing = side;
    const bx = life.x + 150 * s * side;
    const bowl = this.add.image(bx, life.y - 220, 'home:meat0').setOrigin(0.5, 0.85).setScale(0.62 * s).setDepth(DEPTH.monz + (side > 0 ? 1 : -1)).setAlpha(0);
    this.tweens.add({ targets: bowl, alpha: 1, duration: 120 });
    this.tweens.add({
      targets: bowl,
      y: life.y + 4,
      duration: 420,
      ease: 'Bounce.easeOut',
      onComplete: () => {
        audio.se('plop');
        // お腹がいっぱい(ゲージ MAX)なら、食べずに怒る(企画者決定 2026-10-21)。経験値・愛もふえない
        if (this.record && this.record.needs.full >= NEEDS_RULES.gaugeMax) {
          this.time.delayedCall(250, () => {
            audio.se('angry');
            brain.reaction = { face: 'angry', kind: 'angry', left: 1.6, age: 0 };
            // 肉を押しのける
            this.tweens.add({ targets: bowl, x: bowl.x + side * 260 * s, y: bowl.y - 40, angle: side * 120, alpha: 0, duration: 520, ease: 'Cubic.easeOut', delay: 300, onComplete: () => bowl.destroy() });
            this.time.delayedCall(1700, () => (this.busy = false));
          });
          return;
        }
        brain.reaction = { face: 'happy', kind: 'surprised', left: 0.6, age: 0 };
        for (let i = 0; i < 3; i++) {
          this.time.delayedCall(700 + i * 650, () => {
            audio.se('knock', { pitch: 1.6 + i * 0.15 });
            brain.reaction = { face: i % 2 ? 'closed' : 'happy', kind: 'calm', left: 0.4, age: 0 };
            bowl.setTexture(`home:meat${i + 1}`);
            const word = this.text(view.x + side * 70 * s, life.y - MONZ_H * this.scaleAt(life.y) - 10, 'もぐ', 34, '#ffffff').setDepth(DEPTH.effect);
            this.tweens.add({ targets: word, y: word.y - 50, alpha: 0, duration: 600, onComplete: () => word.destroy() });
          });
        }
        this.time.delayedCall(700 + 3 * 650, () => {
          this.tweens.add({ targets: bowl, alpha: 0, scale: bowl.scale * 0.6, duration: 320, onComplete: () => bowl.destroy() });
          audio.se('happy');
          this.record?.feed();
          brain.reaction = { face: 'happy', kind: 'happy', left: 1.6, age: 0 };
          this.hearts(3);
          this.time.delayedCall(1600, () => (this.busy = false));
        });
      },
    });
  }

  /**
   * ステータス画面: 6種類(HP・パワー・タフネス・スピード・テクニック・愛)と、自由ポイントの振り分け。
   * 振り分けは、えらぶ → 確認(振り直しできません) → 決定。愛には振れない。
   */
  private openStatus(): void {
    const record = this.record;
    if (!record) return;
    this.busy = true;
    audio.se('select');
    const pw = 640;
    const ph = 900;
    const px = (W - pw) / 2;
    const py = 170;
    const ink = '#16101c';
    const layer = this.add.container(0, 0).setDepth(DEPTH.popup);
    const shade = this.add.rectangle(0, -400, W, H + 800, 0x0d0614, 0.75).setOrigin(0, 0).setInteractive();
    canvasTextureOnce(this, 'home:statusPanel', pw, ph, (ctx) => drawPanel(ctx, pw, ph, 97));
    layer.add([shade, this.add.image(px, py, 'home:statusPanel').setOrigin(0, 0)]);
    const t = (x: number, y: number, s: string, size: number, color = ink, ox = 0) =>
      this.add.text(x, y, s, { fontFamily: UI_FONT, fontSize: `${size}px`, fontStyle: '900', color }).setOrigin(ox, 0);
    const content = this.add.container(0, 0);
    layer.add(content);
    // ステータス / わざ(3Dバトルの技。Ver.44 2026-11-01 企画者「ステータスに技を出す」)
    let tab: 'stats' | 'techs' = 'stats';
    const draw = () => {
      content.removeAll(true);
      const m = record.monz;
      const st = currentStats(m);
      const tabBtn = (x: number, label: string, id: typeof tab) => {
        const b = t(x, py + 160, ` ${label} `, 26, id === tab ? ink : '#ffffff').setBackgroundColor(id === tab ? '#ffd23a' : '#5a4a66').setPadding(14, 6, 14, 8).setInteractive({ useHandCursor: true });
        b.on('pointerdown', () => {
          if (tab === id) return;
          audio.se('tap');
          tab = id;
          draw();
        });
        return b;
      };
      content.add(this.add.image(px + 32, py + 30, 'home:portrait').setOrigin(0, 0));
      content.add(this.add.text(px + 166, py + 36, m.name ?? speciesName(m.species), { fontFamily: '"Arial Black", Impact, sans-serif', fontSize: '42px', color: ink }));
      content.add(t(px + 168, py + 94, `Lv. ${m.level}`, 30));
      const bar = this.add.graphics();
      bar.fillStyle(0x16101c, 1).fillRoundedRect(px + 290, py + 100, pw - 330, 26, 13);
      bar.fillStyle(0xd9c7a0, 1).fillRoundedRect(px + 295, py + 105, pw - 340, 16, 8);
      bar.fillStyle(0x2fa8ff, 1).fillRoundedRect(px + 295, py + 105, Math.max(16, (pw - 340) * record.expRate), 16, 8);
      content.add(bar);
      content.add(tabBtn(px + pw - 300, 'ステータス', 'stats'));
      content.add(tabBtn(px + pw - 130, 'わざ', 'techs'));
      if (tab === 'techs') {
        this.drawTechs(content, m, px, py + 214, pw, t, record, draw);
        return;
      }
      // ポイントの残り
      const pts = m.statPoints;
      content.add(t(px + 32, py + 168, pts > 0 ? `ポイント：${pts}` : 'ポイント：なし', 28, pts > 0 ? '#c2410c' : '#5a4a66'));
      if (pts > 0) content.add(t(px + 32, py + 206, '＋をおすと 1 ずつ振り分けられます', 20, '#5a4a66'));
      // 型は ＋で いちばん多く 入れた 能力(2026-11-07 企画者「自由ポイントで決まる」)
      const gt = m.growType;
      // 2026-11-07 企画者「今の育ち方 型 だけでいい」
      content.add(t(px + pw - 32, py + 252 + 6 * 84 + 2, `今の育ち方：${gt ? `${STAT_LABELS[gt]}型` : 'なし'}`, 26, '#8a35e0', 1));
      // ゲージは数字そのまま: 通常ステータスは150、愛は100でいっぱい(企画者決定)
      // 6種類
      const rows: { label: string; value: number; max: number; key?: StatKey; color: number }[] = [
        ...STAT_KEYS.map((k, i) => ({ label: STAT_LABELS[k], value: st[k], max: STAT_MAX, key: k, color: [0xff4f5e, 0xff8a1f, 0x8a35e0, 0x2fa8ff, 0x2ed3c2][i] })),
        { label: '愛', value: shownLove(m.love), max: LOVE_RULES.max, color: 0xff4fa3 },
      ];
      rows.forEach((r, i) => {
        const y = py + 252 + i * 84;
        const g = this.add.graphics();
        g.fillStyle(0xffffff, 1).fillRoundedRect(px + 26, y, pw - 52, 70, 16);
        g.lineStyle(4, 0x16101c, 1).strokeRoundedRect(px + 26, y, pw - 52, 70, 16);
        g.fillStyle(r.color, 1).fillRoundedRect(px + 26, y, 20, 70, { tl: 16, bl: 16, tr: 0, br: 0 });
        content.add(g);
        content.add(t(px + 62, y + 18, r.label, 26));
        // 能力の横のゲージ
        const right = pw + px - (r.key && pts > 0 ? 130 : 46);
        const gx = px + 206;
        const gw = right - 76 - gx;
        const gauge = this.add.graphics();
        gauge.fillStyle(0x16101c, 1).fillRoundedRect(gx, y + 22, gw, 26, 13);
        gauge.fillStyle(0xe8dcc0, 1).fillRoundedRect(gx + 4, y + 26, gw - 8, 18, 9);
        const fill = Math.max(0, Math.min(1, r.value / r.max));
        // 長さは数字そのまま(最大でいっぱい)
        const fw = (gw - 8) * fill;
        if (fw > 0) gauge.fillStyle(r.color, 1).fillRoundedRect(gx + 4, y + 26, fw, 18, Math.min(9, fw / 2));
        content.add(gauge);
        content.add(t(right, y + 14, String(r.value), 34, ink, 1));
        if (r.key && pts > 0 && r.value < STAT_MAX) {
          const key = r.key;
          const plus = t(px + pw - 82, y + 9, '＋', 34, ink, 0.5).setBackgroundColor('#ffd23a').setPadding(14, 4, 14, 6).setInteractive({ useHandCursor: true });
          plus.on('pointerdown', () => confirm(key));
          content.add(plus);
        }
      });
      content.add(t(px + 32, py + 252 + 6 * 84 + 4, '愛はお世話で育ちます', 20, '#5a4a66'));
    };
    // 確認(振り直しはできない)
    const confirm = (key: StatKey) => {
      audio.se('tap');
      const box = this.add.container(0, 0);
      const dim = this.add.rectangle(0, -400, W, H + 800, 0x000000, 0.5).setOrigin(0, 0).setInteractive();
      const g = this.add.graphics();
      g.fillStyle(0xfbf1dc, 1).fillRoundedRect(80, 470, W - 160, 330, 24);
      g.lineStyle(8, 0x16101c, 1).strokeRoundedRect(80, 470, W - 160, 330, 24);
      const msg = t(W / 2, 510, `${STAT_LABELS[key]}に 1\n振り分けますか？`, 36, ink, 0.5).setAlign('center');
      const warn = t(W / 2, 620, '振り直しはできません', 24, '#c2410c', 0.5);
      const yes = t(W / 2 + 110, 690, ' はい ', 34, ink, 0.5).setBackgroundColor('#ffd23a').setPadding(20, 8, 20, 10).setInteractive({ useHandCursor: true });
      const no = t(W / 2 - 110, 690, 'やめる', 34, '#ffffff', 0.5).setBackgroundColor('#8a35e0').setPadding(20, 8, 20, 10).setInteractive({ useHandCursor: true });
      box.add([dim, g, msg, warn, yes, no]);
      layer.add(box);
      yes.on('pointerdown', () => {
        if (record.allocate(key)) audio.se('select');
        box.destroy();
        draw();
      });
      no.on('pointerdown', () => {
        audio.se('back');
        box.destroy();
      });
    };
    draw();
    const close = t(W / 2, py + ph - 92, '  とじる  ', 38, ink, 0.5).setBackgroundColor('#ffd23a').setPadding(20, 10, 20, 12).setInteractive({ useHandCursor: true });
    layer.add(close);
    layer.setAlpha(0);
    this.tweens.add({ targets: layer, alpha: 1, duration: 160 });
    close.on('pointerdown', () => {
      audio.se('back');
      layer.destroy();
      this.busy = false;
    });
  }

  /** ステータスの「わざ」で えらんでいる 枠(0〜3。null = えらんでいない) */
  private techSlot: number | null = null;

  /**
   * ステータスの「わざ」: 装備している技(4つの枠。開いていない枠は鍵)と、覚えている技。Ver.44(2026-11-01)。
   * 2026-11-07 企画者「技は MONZ が勝手にセットするんじゃなくて プレイヤーが決めよう」→
   * 枠を さわって えらぶ → 下の 覚えている技を さわると その枠に入る(もう一度 さわると 外す)
   */
  private drawTechs(content: Phaser.GameObjects.Container, m: MonzData, px: number, top: number, pw: number, t: (x: number, y: number, s: string, size: number, color?: string, ox?: number) => Phaser.GameObjects.Text, record: LifeRecord, redraw: () => void): void {
    const ink = '#16101c';
    const techs = m.techs;
    if (!techs) {
      content.add(t(px + pw / 2, top + 120, 'このMONZの わざは\nまだ決まっていません', 30, '#5a4a66', 0.5).setAlign('center'));
      return;
    }
    const slots = slotsAt(m.level);
    if (this.techSlot !== null && this.techSlot >= slots) this.techSlot = null;
    const sel = this.techSlot;
    content.add(t(px + 32, top, 'そうびしている わざ', 26, ink));
    const card = (y: number, name: string | null, i: number) => {
      const g = this.add.graphics();
      const lock = i >= slots;
      const on = sel === i;
      g.fillStyle(lock ? 0xd8d0c8 : on ? 0xffe680 : 0xffffff, 1).fillRoundedRect(px + 26, y, pw - 52, 66, 14);
      g.lineStyle(on ? 6 : 4, on ? 0xc2410c : 0x16101c, 1).strokeRoundedRect(px + 26, y, pw - 52, 66, 14);
      content.add(g);
      if (lock) {
        content.add(t(px + 50, y + 16, `🔒 Lv.${SLOT_LEVELS[i]} で使えるようになります`, 24, '#5a4a66'));
        return;
      }
      const hit = this.add.rectangle(px + 26, y, pw - 52, 66, 0xffffff, 0).setOrigin(0, 0).setInteractive({ useHandCursor: true });
      hit.on('pointerdown', () => {
        audio.se('tap');
        this.techSlot = sel === i ? null : i;
        redraw();
      });
      content.add(hit);
      if (!name) {
        content.add(t(px + 50, y + 16, on ? '下の わざを えらんでね' : '― （さわって えらぶ）', 24, '#5a4a66'));
        return;
      }
      const tech = getTech(name);
      const chip = (x: number, s: string, bg: string, fg = '#ffffff') => t(x, y + 18, ` ${s} `, 18, fg).setBackgroundColor(bg).setPadding(6, 3, 6, 4);
      content.add(chip(px + 46, tech.element, `#${ELEMENT_HEX[tech.element].toString(16).padStart(6, '0')}`, tech.element === '無' || tech.element === '光' || tech.element === '雷' ? ink : '#ffffff'));
      content.add(t(px + 110, y + 14, tech.name, 28, ink));
      content.add(chip(px + pw - 120, tech.strength, tech.strength === '大技' ? '#c0182a' : '#5a4a66'));
    };
    for (let i = 0; i < MAX_SLOTS; i++) card(top + 40 + i * 76, techs.equipped[i] ?? null, i);
    const y2 = top + 40 + MAX_SLOTS * 76 + 10;
    content.add(t(px + 32, y2, `おぼえている わざ（${techs.learned.length}）`, 24, ink));
    content.add(t(px + pw - 32, y2 + 4, sel === null ? '上の 枠を さわって えらぶ' : `${sel + 1}つめの 枠に 入れる わざを さわる`, 18, sel === null ? '#5a4a66' : '#c2410c', 1));
    // 覚えている技(3列)。そうびしている技は 色を うすく
    const cols = 3;
    const cw = (pw - 64 - (cols - 1) * 8) / cols;
    techs.learned.forEach((n, k) => {
      const x = px + 32 + (k % cols) * (cw + 8);
      const y = y2 + 34 + Math.floor(k / cols) * 39;
      const used = techs.equipped.indexOf(n);
      const g = this.add.graphics();
      g.fillStyle(used >= 0 ? 0xe8dcc0 : 0xffffff, 1).fillRoundedRect(x, y, cw, 34, 10);
      g.lineStyle(3, 0x16101c, 1).strokeRoundedRect(x, y, cw, 34, 10);
      content.add(g);
      const label = t(x + cw / 2, y + 5, (used >= 0 ? `${used + 1}:` : '') + getTech(n).name, 19, used >= 0 ? '#7a6a8a' : ink, 0.5);
      if (label.width > cw - 10) label.setScale((cw - 10) / label.width);
      content.add(label);
      const hit = this.add.rectangle(x, y, cw, 34, 0xffffff, 0).setOrigin(0, 0).setInteractive({ useHandCursor: true });
      hit.on('pointerdown', () => {
        if (this.techSlot === null) {
          audio.se('tap', { pitch: 0.8 });
          return;
        }
        const slot = this.techSlot;
        const eq = [...techs.equipped];
        while (eq.length < slots) eq.push('');
        if (eq[slot] === n) eq[slot] = ''; // もう一度 → 外す
        else {
          const was = eq.indexOf(n);
          if (was >= 0) eq[was] = eq[slot]; // ほかの枠に入っていたら 入れかえ
          eq[slot] = n;
        }
        record.setTechs(eq.filter(Boolean));
        audio.se('select');
        this.techSlot = null;
        redraw();
      });
      content.add(hit);
    });
  }

  /** 中身がまだないボタン: 「じゅんび中」を出す */
  private comingSoon(label: string): void {
    this.busy = true;
    audio.se('tap', { pitch: 0.8 });
    const key = `home:soon:${label}`;
    canvasTextureOnce(this, key, 520, 300, (ctx) => {
      const p = drawPaper(ctx, 520, 300, label.length);
      ctx.fillStyle = '#16101c';
      ctx.font = `900 46px ${UI_FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      [`${label}は`, 'じゅんび中！'].forEach((l, i) => ctx.fillText(l, 260, p.y + p.h / 2 + (i - 0.5) * 60));
      ctx.textAlign = 'left';
    });
    const shade = this.add.rectangle(0, -400, W, H + 800, 0x000000, 0.45).setOrigin(0, 0).setDepth(DEPTH.popup).setInteractive();
    const card = this.add.image(W / 2, H * 0.45, key).setDepth(DEPTH.popup + 1).setScale(0.6).setAlpha(0);
    this.tweens.add({ targets: card, scale: 1, alpha: 1, duration: 260, ease: 'Back.easeOut' });
    const close = () => {
      shade.destroy();
      this.tweens.add({ targets: card, scale: 0.6, alpha: 0, duration: 160, onComplete: () => card.destroy() });
      audio.se('back');
      this.busy = false;
    };
    this.time.delayedCall(250, () => shade.once('pointerdown', close));
  }

  private hearts(n: number): void {
    const life = this.life!;
    const sc = this.scaleAt(life.y);
    canvasTextureOnce(this, 'home:heart', 72, 66, (ctx) => drawHeart(ctx, 72, 66));
    for (let i = 0; i < n; i++) {
      const h = this.add.image(life.x + (i - (n - 1) / 2) * 50, life.y - MONZ_H * sc - 10, 'home:heart').setDepth(DEPTH.effect).setScale(0.25);
      this.tweens.add({ targets: h, scale: 0.6 + (i % 2) * 0.15, duration: 260, delay: i * 120, ease: 'Back.easeOut' });
      this.tweens.add({ targets: h, y: h.y - 120 - i * 16, alpha: 0, duration: 1200, delay: i * 120 + 200, onComplete: () => h.destroy() });
    }
  }

  /** ダイヤモンドキャットから EXP(2026-11-19 企画者「お世話画面の 時に ダイヤモンドから EXP 出そう」) */
  private catExpFx(amount: number): void {
    // 画面が 明るく なってから
    if (this.t < 1.5) {
      this.time.delayedCall((1.5 - this.t) * 1000, () => this.catExpFx(amount));
      return;
    }
    const at = this.furniture?.topOf(DIAMOND_CAT);
    if (!at) return;
    audio.se('happy');
    const x = at.x;
    const y = at.y + 30;
    // キラキラが はじける
    canvasTextureOnce(this, 'fx:spark', 48, 48, (ctx) => {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(24, 0);
      ctx.quadraticCurveTo(27, 21, 48, 24);
      ctx.quadraticCurveTo(27, 27, 24, 48);
      ctx.quadraticCurveTo(21, 27, 0, 24);
      ctx.quadraticCurveTo(21, 21, 24, 0);
      ctx.fill();
    });
    for (let i = 0; i < 14; i++) {
      const a = (Math.PI * 2 * i) / 14;
      const s = this.add.image(x, y + 40, 'fx:spark').setDepth(DEPTH.effect).setScale(0.6 + (i % 3) * 0.25).setTint([0xffffff, 0xbff4ff, 0xffd6f5][i % 3]);
      this.tweens.add({ targets: s, x: x + Math.cos(a) * 110, y: y + 40 + Math.sin(a) * 90, duration: 1100, ease: 'Cubic.easeOut' });
      this.tweens.add({ targets: s, alpha: 0, angle: 90, delay: 800, duration: 700, onComplete: () => s.destroy() });
    }
    // ダイヤから 文字が 上がって くる
    const t = this.text(x, y + 60, `+${amount.toLocaleString()} EXP`, 40, '#7ff0ff').setScale(0.3);
    this.tweens.add({ targets: t, scale: 1, y, duration: 450, ease: 'Back.easeOut' });
    this.tweens.add({ targets: t, y: y - 110, alpha: 0, delay: 2400, duration: 800, onComplete: () => t.destroy() });
  }

  private text(x: number, y: number, s: string, size: number, color: string): Phaser.GameObjects.Text {
    return this.add
      .text(x, y, s, { fontFamily: UI_FONT, fontSize: `${size}px`, fontStyle: '900', color, stroke: '#16101c', strokeThickness: Math.round(size * 0.2), align: 'center' })
      .setOrigin(0.5)
      .setDepth(DEPTH.effect);
  }

  update(_time: number, delta: number): void {
    const view = this.view;
    const life = this.life;
    if (!view || !life) return;
    const dt = Math.min(delta / 1000, 0.1);
    this.t += dt;
    life.update(dt);
    // お腹・眠さ・機嫌を進める(保存は30秒ごと)。眠くなると自分で眠り、元気になると起きる
    const record = this.record;
    if (record) {
      this.saveTimer += dt;
      const save = this.saveTimer > 30;
      if (save) this.saveTimer = 0;
      record.tick(dt, Date.now(), save);
      // 家具が 出て から(開いた 時に 入った ぶんも ここで 見せる)
      if (this.furniture) {
        const catExp = record.takeCatExp();
        if (catExp > 0) this.catExpFx(catExp);
      }
      const word = moodWord(record.needs);
      if (this.moodText && this.moodText.text !== word) this.moodText.setText(word);
    }
    // 奥ほど小さく、手前にいるほど前に描く
    const sc = this.scaleAt(life.y);
    // 行動に合わせて、企画者の姿の絵に切りかえる
    const pose = this.poseFor();
    this.showPose(pose, sc);
    // お腹がすいてごはんを欲しがっているときは、頭の上に肉の吹き出し(お腹がすいた姿の絵には吹き出しが描いてあるので出さない)
    this.showBubble(life.act === 'beg' && !life.isPaused && pose !== 'hungry');
    // 左を向くときは反転する(目は反転しない。BunkView.mirrored)
    view.mirrored = life.facing < 0;
    view.setPosition(life.x, life.y).setScale(sc).setDepth(DEPTH.monz + this.depthOf(life.y));
    view.render(life.body, this.t);
    // 影(300x46)は、MONZの大きさ 0.165 のときの大きさ。MONZのすぐ後ろ(手前の家具には隠れる)
    this.shadow?.setPosition(life.x, life.y + 2).setScale(sc / 0.165).setDepth(DEPTH.monz + this.depthOf(life.y) - 0.001);
    if (this.furniture?.editing) life.pause(0.2);
    this.furniture?.update({ x: life.x, y: life.y, top: life.y - MONZ_H * sc, half: 330 * sc });
    const brain = life.body;
    // 眠っている姿の絵には「Z」が描いてあるので、そのときは出さない
    const sleeping = brain.activity === 'sleep' && !brain.switching && this.shownPose !== 'sleep';
    this.zText?.setVisible(sleeping);
    if (sleeping && this.zText) {
      const k = (this.t % 2) / 2;
      this.zText.setPosition(life.x + 60 + k * 30, life.y - MONZ_H * sc - k * 50).setAlpha(1 - k).setScale(0.7 + k * 0.6);
    }
  }
}
