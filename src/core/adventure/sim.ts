/**
 * 冒険の 1階ぶんの 動き(2026-11-07 試作)。Phaser・Three に 依存しない(あとで オンラインに しやすいように)。
 * 自分の MONZ を スティックで 動かし、通常攻撃で モブを 倒す。全部 倒すと 出口が ひらき、出口に 入ると クリア。
 * ステータスは そのまま 反映(企画者)。数字は【仮】
 */
import { mulberry32, type Rng } from '../rng';
import type { StatBlock } from '../stats';
import { BODY_LIST, BODY_MODEL, CHARM_LIST, GEAR_ICON, HEAD_LIST, HEAD_MODEL, isBow, isStaff, techIsMagic, PUNCH_TECHS, RPG_SPECIAL, WEAPON_LIST, WEAPON_LOW, WEAPON_POWER, WEAPON_REACH, WEAPON_STYLE, weaponRole } from '../rpg/roles';
import { getTech } from '../battle3d/techTable';
import { TRAP, bladePos, makeW5Traps, spikeRound, spikeState, type Gate, type Trap } from './traps';
import { CELL, CRUMB, DOOR, FIELD_PROPS, FLOOR, PIT, PROP, WALL, castleSeed, fits, fitsOpen, generateCastle, generateField, generateFloor, isPit, lineOfSight, tileAt, passable, cellToWorld, placeFloor, roomAt, setDoor, type Floor, type PlaceKind, type SideRoom, type PlaceSpot, type Room } from './dungeon';

/**
 * 路地裏(1〜10階)の 敵 10種(2026-11-24 企画者の 案)。絵と 3D は 企画者が 作る → それまで 仮の 形
 * 数値は ぜんぶ【仮】(HP・攻撃・速さは ADV.mob に かける 倍)。出る 階・数・ドロップは 未定
 * style: lunge 体当たり / bite かみつき / slash 剣 / smash 重い パンチ / shot 弾 / web 糸(おそくなる) / wave 超音波(前に 扇) / spore 胞子(まわり) / ambush 化けて 待つ → かみつき
 */
export type MobKind = 'slime' | 'ratz' | 'pige' | 'batz' | 'ghost' | 'spider' | 'mimic' | 'shroom' | 'skele' | 'golem' | 'kingslime' | 'troll' | 'fountking' | 'titan' | 'acorn' | 'ducky' | 'beez' | 'sprinky' | 'statue' | 'armorbug' | 'bubble' | 'pixie' | 'fugu' | 'kani' | 'kurage' | 'tako' | 'utsubo' | 'hotate' | 'ebi' | 'umibozu' | 'tatsu' | 'same' | 'goldfugu' | 'shinju' | 'onigani' | 'ryuo' | 'koryu' | 'kame' | 'kumowata' | 'tsumuji' | 'karappo' | 'rappa' | 'kaminari' | 'tatemon' | 'fusen' | 'zenmai' | 'hata' | 'kujira' | 'garg_r' | 'garg_b' | 'raiwashi' | 'kageboshi' | 'rosoku' | 'kanoke' | 'kusari' | 'kasegolem' | 'mirror' | 'nabe' | 'kamakiri' | 'karakasa' | 'kinkagi' | 'kagami' | 'kagamic' | 'maou' | 'maou2';
/** ボスの 技 */
/** ボスの 技(2026-11-27 企画者「もう少し レパートリー」→ rain 毒の 雨・roll ころがり突進・charge 突進・rock 岩投げ を 追加) */
export type BossMove = 'press' | 'spit' | 'summon' | 'club' | 'spin' | 'quake' | 'rain' | 'roll' | 'charge' | 'rock' | 'wave3' | 'geyser' | 'tornado' | 'vine' | 'beam';
export interface MobSpec {
  name: string;
  hp: number;
  atk: number;
  speed: number;
  tough: number;
  style: 'lunge' | 'bite' | 'slash' | 'smash' | 'shot' | 'web' | 'wave' | 'spore' | 'ambush' | 'boss';
  /** とどく 長さ */
  range: number;
  /** 前の 扇の はば(角度の 半分) */
  arc: number;
  windup: number;
  cool: number;
  /** 遠くから 撃つ 敵: この 距離を たもつ */
  keep?: number;
  knock: number;
  fly?: boolean;
  /** 体の 大きさ(当たり判定。なし = ADV.mob.r) */
  size?: number;
  /** ボスの 技の 順番 */
  moves?: BossMove[];
  /** 打撃(blow)・魔法(magic)の 受ける ダメージの 倍(2026-12-02 企画者「魔法に 強くて 打撃に 弱い 敵・その 逆」)。なし = 1 */
  resist?: { blow: number; magic: number };
  /** 2026-12-04 ボスが 近づかれたら 下がる 距離(遠くから 撃つ ボス) */
  bossKeep?: number;
  /** 2026-12-04 黄金のフグ: 攻撃 しないで 自分から 逃げる */
  flee?: boolean;
  /** 2026-12-04 真珠姫: 手下に すると ときどき 自分を 回復(最大 体力の 割合) */
  petHeal?: number;
  /** 2026-12-13 ワールド4: 近くに いると 吸いよせる(r = とどく 距離・k = 1秒の 速さ) */
  pull?: { r: number; k: number };
  /** 2026-12-13 ワールド4: 前からの 攻撃を はじく(受ける ダメージの 倍)。向きを かえるのが おそい */
  guard?: number;
  /** 2026-12-13 ワールド4: 倒すと 破裂して まわりを ふっとばす(r = 広さ) */
  burst?: number;
  /** 2026-12-13 ワールド4: 当たると 少しの 間 動けない(秒) */
  bind?: number;
  /** 2026-12-13 ワールド4 ボス: 攻撃して いない 間(飛んで いる 間)は 当たりにくい(受ける ダメージの 倍) */
  airGuard?: number;
  /** 2026-12-15 ワールド5 ミラーゴースト: every 秒 ごとに dur 秒 光る。光って いる 間は 攻撃を はね返す */
  reflect?: { every: number; dur: number };
  /** 2026-12-15 ワールド5 の ボス: 専用の 動き(ダークソウルの ような 連続攻撃・すき)。moves は 使わない */
  soul?: boolean;
  /** 2026-12-15 ワールド5 カゲボウシ: 暗い 所で 見えにくい(見た目 だけ) */
  shade?: boolean;
  /** 2つめの 技(2026-11-27 企画者「敵キャラに よって 技 変えて」)。every 回に 1回 */
  alt?: { style: MobAltStyle; range: number; windup: number; every: number };
}
/** 2つめの 技の 形: shot 弾・shot3 3方向の 弾・lunge とびかかり・blink うしろへ 回って 打つ・ring まわりに 衝撃 */
export type MobAltStyle = 'shot' | 'shot3' | 'lunge' | 'blink' | 'ring' | 'orbit' | 'fire';
/** 2つめの 技(敵ごと)【仮】 */
const ALT: Partial<Record<MobKind, MobSpec['alt']>> = {
  slime: { style: 'shot', range: 5, windup: 0.7, every: 3 }, // ねばねば 弾を はく
  ratz: { style: 'lunge', range: 4.5, windup: 0.45, every: 3 }, // 遠くから とびかかる
  pige: { style: 'shot3', range: 7, windup: 0.8, every: 3 }, // 羽を 3方向に
  batz: { style: 'lunge', range: 4, windup: 0.5, every: 2 }, // 急降下
  ghost: { style: 'blink', range: 8, windup: 0.7, every: 3 }, // 消えて うしろに 出る
  spider: { style: 'lunge', range: 4, windup: 0.5, every: 3 }, // とびかかって かむ
  mimic: { style: 'ring', range: 2.3, windup: 0.6, every: 3 }, // ぐるっと 回って かみつく
  shroom: { style: 'shot', range: 5.5, windup: 0.8, every: 2 }, // 毒の 胞子玉
  skele: { style: 'shot', range: 6.5, windup: 0.6, every: 3 }, // 骨を 投げる
  golem: { style: 'ring', range: 3.4, windup: 1.2, every: 3 }, // 地面を たたいて 衝撃波
  // ワールド2(公園・2026-12-02)【仮】
  acorn: { style: 'lunge', range: 4.5, windup: 0.45, every: 3 }, // 遠くから 体当たり
  ducky: { style: 'shot3', range: 7, windup: 0.8, every: 3 }, // 水の 玉を 3方向
  // 2026-12-02 企画者「ハチの 攻撃は 円に ぐるーっと 回ったり」→ 自分の まわりを ぐるっと 1周 飛んで 刺す
  beez: { style: 'orbit', range: 5, windup: 0.5, every: 2 },
  sprinky: { style: 'shot', range: 6, windup: 0.7, every: 2 }, // 水を とばす
  statue: { style: 'ring', range: 3.4, windup: 1.2, every: 3 }, // 足ぶみで 衝撃波
  armorbug: { style: 'lunge', range: 6, windup: 0.6, every: 2 }, // 長い 突進
  bubble: { style: 'blink', range: 8, windup: 0.7, every: 3 }, // はじけて うしろに 出る
  // 2026-12-02 企画者「ピクシーは 炎の 魔法。そこが 燃える。敵の 魔法は わかりやすく」→ 足もとに 赤い 予告の 輪 → 火の 柱 → しばらく 燃える
  pixie: { style: 'fire', range: 8, windup: 0.6, every: 2 },
  // ワールド3(竜宮城・2026-12-04 企画者の 仕様と 絵)。動きは【仮】
  fugu: { style: 'ring', range: 2.6, windup: 0.8, every: 3 }, // ふくらんで まわりに トゲ
  kani: { style: 'lunge', range: 4, windup: 0.6, every: 3 }, // 横に とびこんで ハサミ
  kurage: { style: 'shot', range: 6, windup: 0.8, every: 2 }, // 毒の 玉
  tako: { style: 'shot3', range: 7, windup: 0.5, every: 2 }, // 墨を 3方向
  utsubo: { style: 'lunge', range: 5, windup: 0.4, every: 2 }, // 遠くから かみつき
  hotate: { style: 'ring', range: 2.4, windup: 0.6, every: 3 }, // 貝を 開いて まわりを かむ
  ebi: { style: 'lunge', range: 6.5, windup: 0.55, every: 2 }, // 槍で 長い 突進
  umibozu: { style: 'ring', range: 3.6, windup: 1.2, every: 3 }, // 地面を たたいて 波
  tatsu: { style: 'fire', range: 8, windup: 0.7, every: 2 }, // 足もとに 予告 → 水の 柱
  same: { style: 'blink', range: 8, windup: 0.6, every: 3 }, // 消えて うしろから 斬る
  // ワールド4(天空の城・2026-12-13 企画者が 選んだ Claude の 案・企画者の 絵)。動きは【仮】
  karappo: { style: 'lunge', range: 6, windup: 0.6, every: 2 }, // 槍を かまえて 長い 突進
  rappa: { style: 'shot3', range: 7, windup: 0.7, every: 2 }, // 音の 玉を 3方向
  kaminari: { style: 'fire', range: 8, windup: 0.6, every: 2 }, // 足もとに 印 → 雷が 落ちる
  zenmai: { style: 'lunge', range: 7, windup: 0.6, every: 2 }, // 空から 急降下
  kumowata: { style: 'lunge', range: 4.5, windup: 0.5, every: 3 }, // 遠くから 体当たり
  // ワールド5(闇の 魔王の城・2026-12-15 企画者が 選んだ Claude の 案・企画者の 絵)。動きは【仮】
  kageboshi: { style: 'blink', range: 8, windup: 0.6, every: 2 }, // 影に 消えて うしろに 出る
  rosoku: { style: 'fire', range: 8, windup: 0.7, every: 2 }, // 足もとに 印 → 火の 柱
  kusari: { style: 'lunge', range: 7, windup: 0.5, every: 2 }, // 鎖の 長さまで 飛びかかる
  nabe: { style: 'shot3', range: 7, windup: 0.8, every: 2 }, // 毒の スープを 3方向
  kamakiri: { style: 'ring', range: 2.8, windup: 0.8, every: 3 }, // 両うでの 刃で まわりを 斬る
  karakasa: { style: 'lunge', range: 6, windup: 0.5, every: 2 }, // 空から 舞いおりる
};

export const MOB_KINDS: Record<MobKind, MobSpec> = {
  slime: { name: 'SLIME', hp: 1.0, atk: 1.0, speed: 2.4, tough: 1, style: 'lunge', range: 2.6, arc: 1.2, windup: 0.6, cool: 1.5, knock: 3 },
  // 2026-12-13 企画者「ワールド3 の ステージ1 の 亀」: 連れて いかないと 攻撃して くる(中ボス ぐらい)【仮】
  kame: { name: 'KAME', hp: 5, atk: 1.5, speed: 2.0, tough: 3, style: 'lunge', range: 2.8, arc: 1.3, windup: 0.8, cool: 1.8, knock: 4, size: 0.75 },
  ratz: { name: 'RATZ', hp: 0.6, atk: 0.8, speed: 4.3, tough: 0.5, style: 'bite', range: 1.3, arc: 1.0, windup: 0.3, cool: 0.9, knock: 1.5 },
  pige: { name: 'PIGE', hp: 0.6, atk: 0.8, speed: 3.4, tough: 0.5, style: 'shot', range: 7, arc: 0, windup: 0.6, cool: 1.8, keep: 4.5, knock: 1.5, fly: true },
  batz: { name: 'BATZ', hp: 0.5, atk: 0.8, speed: 3.9, tough: 0.5, style: 'wave', range: 3.8, arc: 0.55, windup: 0.6, cool: 1.7, keep: 2.8, knock: 2, fly: true },
  ghost: { name: 'GHOST', hp: 0.7, atk: 1.1, speed: 2.2, tough: 1, style: 'shot', range: 7.5, arc: 0, windup: 0.85, cool: 2.3, keep: 5, knock: 2.5, fly: true },
  spider: { name: 'SPIDER', hp: 1.0, atk: 0.7, speed: 3.0, tough: 1, style: 'web', range: 5.5, arc: 0, windup: 0.6, cool: 2.4, keep: 3.5, knock: 1 },
  mimic: { name: 'MIMIC', hp: 1.3, atk: 1.4, speed: 3.6, tough: 1.5, style: 'ambush', range: 1.6, arc: 1.3, windup: 0.25, cool: 1.1, knock: 3 },
  shroom: { name: 'SHROOM', hp: 1.1, atk: 0.7, speed: 1.6, tough: 1, style: 'spore', range: 2.5, arc: Math.PI, windup: 0.9, cool: 2.4, knock: 1 },
  skele: { name: 'SKELE', hp: 1.0, atk: 1.1, speed: 3.0, tough: 1, style: 'slash', range: 1.9, arc: 1.5, windup: 0.45, cool: 1.2, knock: 2.5 },
  golem: { name: 'GOLEM', hp: 2.2, atk: 1.4, speed: 1.8, tough: 3, style: 'smash', range: 1.9, arc: 1.4, windup: 1.0, cool: 2.2, knock: 5.5 },
  // ワールド2(公園)の ふつうの 敵(2026-12-02 企画者 OK・名前と 数字は【仮】)。STATUE・ARMORBUG = 打撃に 強く 魔法に 弱い・BUBBLE・PIXIE = その 逆
  acorn: { name: 'ACORN', hp: 1.0, atk: 1.0, speed: 3.4, tough: 1, style: 'lunge', range: 2.4, arc: 1.1, windup: 0.45, cool: 1.2, knock: 2.5 },
  ducky: { name: 'DUCKY', hp: 0.9, atk: 0.9, speed: 2.6, tough: 0.8, style: 'shot', range: 7, arc: 0, windup: 0.6, cool: 1.8, keep: 4.5, knock: 1.5 },
  beez: { name: 'BEEZ', hp: 0.6, atk: 1.0, speed: 4.0, tough: 0.5, style: 'wave', range: 3.8, arc: 0.55, windup: 0.5, cool: 1.5, keep: 2.8, knock: 2, fly: true },
  sprinky: { name: 'SPRINKY', hp: 1.2, atk: 0.8, speed: 1.4, tough: 1.2, style: 'spore', range: 2.8, arc: Math.PI, windup: 0.9, cool: 2.2, knock: 2 },
  statue: { name: 'STATUE', hp: 2.4, atk: 1.5, speed: 1.6, tough: 2, style: 'smash', range: 2.0, arc: 1.3, windup: 1.0, cool: 2.2, knock: 5.5, resist: { blow: 0.5, magic: 1.5 } },
  armorbug: { name: 'ARMORBUG', hp: 1.6, atk: 1.2, speed: 2.8, tough: 2, style: 'lunge', range: 3.2, arc: 1.0, windup: 0.55, cool: 1.6, knock: 4 }, // 2026-12-02 企画者「カブトムシと バブルは 魔法と 打撃 ふつう」
  bubble: { name: 'BUBBLE', hp: 1.0, atk: 1.0, speed: 2.2, tough: 0.5, style: 'shot', range: 7, arc: 0, windup: 0.8, cool: 2.0, keep: 5, knock: 2, fly: true },
  pixie: { name: 'PIXIE', hp: 0.9, atk: 1.2, speed: 3.0, tough: 0.5, style: 'shot', range: 8, arc: 0, windup: 0.7, cool: 1.9, keep: 5.5, knock: 1.5, fly: true, resist: { blow: 1.5, magic: 0.5 } },
  // ワールド3(竜宮城)の ふつうの 敵(2026-12-04 企画者の 仕様・絵)。名前の 英語と 数字は【仮】
  fugu: { name: 'FUGUMARU', hp: 1.1, atk: 1.0, speed: 3.2, tough: 1, style: 'lunge', range: 2.6, arc: 1.2, windup: 0.5, cool: 1.3, knock: 3.5 }, // ふくらんで 体当たり
  kani: { name: 'KANI SAMURAI', hp: 1.5, atk: 1.1, speed: 2.6, tough: 2, style: 'slash', range: 1.9, arc: 1.4, windup: 0.5, cool: 1.3, knock: 3, resist: { blow: 0.6, magic: 1.3 } }, // ハサミ・かたい
  kurage: { name: 'DOKU KURAGE', hp: 0.8, atk: 0.8, speed: 1.8, tough: 0.6, style: 'spore', range: 2.6, arc: Math.PI, windup: 0.8, cool: 2.2, knock: 1, fly: true, resist: { blow: 1.3, magic: 0.8 } }, // 毒
  tako: { name: 'TAKO NINJA', hp: 0.8, atk: 0.8, speed: 4.2, tough: 0.6, style: 'slash', range: 1.7, arc: 1.3, windup: 0.25, cool: 0.6, knock: 1.2 }, // すばやい 連続攻撃・墨
  utsubo: { name: 'UTSUBO', hp: 1.0, atk: 1.2, speed: 3.6, tough: 0.8, style: 'bite', range: 1.5, arc: 1.0, windup: 0.35, cool: 1.0, knock: 2 }, // かみつき
  hotate: { name: 'HOTATE MIMIC', hp: 1.4, atk: 1.5, speed: 3.6, tough: 1.5, style: 'ambush', range: 1.6, arc: 1.3, windup: 0.25, cool: 1.1, knock: 3 }, // 不意打ち
  ebi: { name: 'EBI MUSHA', hp: 1.2, atk: 1.2, speed: 3.0, tough: 1.5, style: 'lunge', range: 3.2, arc: 0.9, windup: 0.5, cool: 1.5, knock: 4 }, // 突進
  umibozu: { name: 'UMIBOZU', hp: 2.6, atk: 1.6, speed: 1.6, tough: 2.5, style: 'smash', range: 2.2, arc: 1.4, windup: 1.0, cool: 2.2, knock: 6, resist: { blow: 1.3, magic: 0.7 } }, // 強い 力
  tatsu: { name: 'TATSU MAGE', hp: 0.9, atk: 1.2, speed: 2.6, tough: 0.6, style: 'shot', range: 8, arc: 0, windup: 0.7, cool: 1.9, keep: 5.5, knock: 1.5, resist: { blow: 1.5, magic: 0.5 } }, // 遠くから 水の 魔法
  // ワールド3 の レア(2026-12-04 企画者の 仕様・絵)。ふつうの 敵の 代わりに たまに 出る(RARE.p)。数字は【仮】
  // 黄金のフグ: 足が 速く 逃げまわる・倒すと コインが たくさん・仲間に できる
  goldfugu: { name: 'GOLDEN FUGU', hp: 1.0, atk: 0.6, speed: 5.2, tough: 1, style: 'lunge', range: 2.4, arc: 1.1, windup: 0.5, cool: 1.5, knock: 2, flee: true },
  // 真珠姫: 大きな 貝に 座った 小さな 人魚。水の 玉で 攻撃。仲間に すると 回復の 魔法で 助ける
  shinju: { name: 'SHINJU HIME', hp: 1.2, atk: 1.0, speed: 2.2, tough: 1, style: 'shot', range: 7, arc: 0, windup: 0.8, cool: 2.0, keep: 5, knock: 1.5, petHeal: 0.08 },
  same: { name: 'SAME RONIN', hp: 1.5, atk: 1.5, speed: 3.2, tough: 1.5, style: 'slash', range: 2.2, arc: 1.5, windup: 0.45, cool: 1.2, knock: 3.5 }, // 刀で 斬る
  // ワールド4(天空の城)の ふつうの 敵(2026-12-13 企画者が 選んだ Claude の 案・企画者の 絵)。英語の 名前と 数字は【仮】
  // クモワタ: ぶつかると 強く 押し返す(穴へ 落とされる)
  kumowata: { name: 'KUMOWATA', hp: 0.9, atk: 0.8, speed: 3.0, tough: 0.8, style: 'lunge', range: 2.6, arc: 1.2, windup: 0.5, cool: 1.4, knock: 9, fly: true, resist: { blow: 1.3, magic: 0.8 } },
  // ツムジ: 近くに いると 吸いよせられる。まわりを 風で 打つ
  tsumuji: { name: 'TSUMUJI', hp: 1.0, atk: 0.8, speed: 2.4, tough: 0.8, style: 'spore', range: 2.4, arc: Math.PI, windup: 0.8, cool: 1.8, knock: 3, fly: true, pull: { r: 5.5, k: 1.7 } },
  // カラッポ兵: 槍で 突く。かたい(打撃に 強い)
  karappo: { name: 'KARAPPO', hp: 1.3, atk: 1.2, speed: 2.8, tough: 1.8, style: 'slash', range: 2.4, arc: 0.7, windup: 0.5, cool: 1.3, knock: 4, resist: { blow: 0.7, magic: 1.3 } },
  // ラッパドリ: 遠くから 音の 輪(前に 扇)
  rappa: { name: 'RAPPADORI', hp: 0.8, atk: 0.9, speed: 2.8, tough: 0.6, style: 'wave', range: 5, arc: 0.6, windup: 0.6, cool: 1.8, keep: 3.8, knock: 4 },
  // カミナリダマ: 電気の 玉。雷を 落とす。魔法に 強い
  kaminari: { name: 'KAMINARI', hp: 0.8, atk: 1.1, speed: 2.4, tough: 0.6, style: 'shot', range: 7, arc: 0, windup: 0.7, cool: 1.9, keep: 5, knock: 2, fly: true, resist: { blow: 1.3, magic: 0.6 } },
  // タテモン: 大きな 盾。前からの 攻撃は はじく(うしろが 弱い)
  tatemon: { name: 'TATEMON', hp: 1.8, atk: 1.4, speed: 1.6, tough: 2.5, style: 'smash', range: 2.0, arc: 1.3, windup: 1.0, cool: 2.0, knock: 6, size: 0.7, guard: 0.15 },
  // フーセンブタ: 体当たり。倒すと 破裂して まわりを ふっとばす
  fusen: { name: 'FUSENBUTA', hp: 1.0, atk: 1.0, speed: 2.8, tough: 0.6, style: 'lunge', range: 3.4, arc: 1.1, windup: 0.6, cool: 1.6, knock: 4, fly: true, burst: 2.8 },
  // ゼンマイドリ: すばやい。空から 急降下
  zenmai: { name: 'ZENMAIDORI', hp: 0.8, atk: 1.1, speed: 3.8, tough: 1, style: 'lunge', range: 3.2, arc: 1.0, windup: 0.45, cool: 1.3, knock: 3, fly: true },
  // ハタオバケ: 巻きついて 少しの 間 動けなく する
  hata: { name: 'HATA OBAKE', hp: 1.0, atk: 0.9, speed: 3.0, tough: 0.8, style: 'slash', range: 1.9, arc: 1.3, windup: 0.5, cool: 1.8, knock: 1, fly: true, bind: 1.0, resist: { blow: 1.3, magic: 0.8 } },
  // クモクジラ(めずらしい 敵): 大きくて 硬い。倒すと いい 物を 落としやすい
  kujira: { name: 'KUMOKUJIRA', hp: 2.0, atk: 1.2, speed: 1.8, tough: 2.5, style: 'smash', range: 2.6, arc: 1.4, windup: 1.0, cool: 2.0, knock: 7, size: 1.0, fly: true },
  // ワールド5(闇の 魔王の城)の ふつうの 敵(2026-12-15 企画者が 選んだ Claude の 案・企画者の 絵)。英語の 名前と 数字は【仮】
  // カゲボウシ: 影。暗い 所で 見えにくい。光(魔法)に 弱い
  kageboshi: { name: 'KAGEBOSHI', hp: 0.9, atk: 1.1, speed: 3.4, tough: 0.8, style: 'slash', range: 2.0, arc: 1.3, windup: 0.45, cool: 1.3, knock: 2.5, fly: true, shade: true, resist: { blow: 0.8, magic: 1.4 } },
  // ロウソクマン: 火の玉を 投げる
  rosoku: { name: 'ROSOKUMAN', hp: 0.9, atk: 1.0, speed: 2.4, tough: 0.8, style: 'shot', range: 7, arc: 0, windup: 0.7, cool: 1.9, keep: 5, knock: 2 },
  // カンオケ: 近づくと 開いて かみつく
  kanoke: { name: 'KANOKE', hp: 1.5, atk: 1.5, speed: 3.4, tough: 1.6, style: 'ambush', range: 1.8, arc: 1.3, windup: 0.3, cool: 1.2, knock: 3.5 },
  // クサリ番犬: すばやく かみつく・鎖の 長さまで 飛びかかる
  kusari: { name: 'KUSARI BANKEN', hp: 1.0, atk: 1.1, speed: 4.2, tough: 1, style: 'bite', range: 1.5, arc: 1.0, windup: 0.3, cool: 1.0, knock: 2 },
  // カセゴーレム: 鎖で 引きよせて なぐる。かたい(打撃に 強い)
  kasegolem: { name: 'KASE GOLEM', hp: 2.2, atk: 1.5, speed: 1.7, tough: 2.5, style: 'smash', range: 2.1, arc: 1.3, windup: 1.0, cool: 2.1, knock: 5.5, size: 0.75, pull: { r: 6, k: 1.3 }, resist: { blow: 0.7, magic: 1.3 } },
  // ミラーゴースト: ときどき 光る。光って いる 間は 攻撃を はね返す
  mirror: { name: 'MIRROR GHOST', hp: 0.9, atk: 1.0, speed: 2.6, tough: 0.8, style: 'shot', range: 7, arc: 0, windup: 0.8, cool: 2.0, keep: 4.5, knock: 2, fly: true, reflect: { every: 4.5, dur: 1.5 } },
  // ナベマジョ: 毒の スープを 投げる。魔法に 強い
  nabe: { name: 'NABE MAJO', hp: 1.1, atk: 1.0, speed: 1.8, tough: 1, style: 'spore', range: 2.6, arc: Math.PI, windup: 0.9, cool: 2.2, knock: 2, resist: { blow: 1.3, magic: 0.7 } },
  // ギロチンカマキリ: 大きな 刃を 振り下ろす(ためが 長くて 強い)
  kamakiri: { name: 'GUILLOTINE MANTIS', hp: 1.3, atk: 1.7, speed: 3.0, tough: 1.3, style: 'slash', range: 2.5, arc: 1.0, windup: 0.75, cool: 1.5, knock: 4.5 },
  // カラカサ: 空から 舞いおりて 体当たり
  karakasa: { name: 'KARAKASA', hp: 0.8, atk: 1.0, speed: 3.6, tough: 0.7, style: 'lunge', range: 3.0, arc: 1.1, windup: 0.5, cool: 1.4, knock: 3, fly: true },
  // 金のカギ(めずらしい 敵): 攻撃 しないで 逃げる。倒すと 宝
  kinkagi: { name: 'GOLDEN KEY', hp: 1.0, atk: 0.5, speed: 4.6, tough: 1, style: 'lunge', range: 1.2, arc: 1.0, windup: 0.5, cool: 2, knock: 1, flee: true },
  // ステージ45 中ボス 鏡の魔女(2026-12-15 企画者): 分身を 出して 入れかわる(本物を 当てる)・光の 玉・光の 柱・ビーム【仮】
  kagami: { name: 'MIRROR WITCH', hp: 20, atk: 1.8, speed: 3.4, tough: 2.5, style: 'boss', range: 7, arc: 0, windup: 0.9, cool: 1.3, knock: 4, size: 1.3, soul: true, moves: ['club'] },
  // 鏡の魔女の 分身: 弱い(1〜2回で われる)。光の 玉を 撃つ
  kagamic: { name: 'MIRROR WITCH', hp: 0.4, atk: 0.6, speed: 2.8, tough: 0.5, style: 'shot', range: 7, arc: 0, windup: 0.9, cool: 2.4, keep: 4.5, knock: 1, size: 1.3 },
  // ステージ50 ボス 魔王(2026-12-15 企画者): 大剣・突進・回転・闇の 玉 3連射・地ひびき。体力が なくなると 恐竜の 姿(maou2)に 変身して もう一度【仮】
  maou: { name: 'MAOU', hp: 26, atk: 2.4, speed: 3.0, tough: 3, style: 'boss', range: 3.4, arc: 1.0, windup: 0.9, cool: 1.2, knock: 6, size: 1.5, soul: true, moves: ['club'] },
  // 変身後(恐竜): 大きい。かみつき・突進・ジャンプ・炎の 息(ビーム)・地ひびき・闇の 雨
  maou2: { name: 'MAOU', hp: 30, atk: 2.8, speed: 3.2, tough: 3.5, style: 'boss', range: 3.8, arc: 1.1, windup: 0.9, cool: 1.1, knock: 7, size: 2.0, soul: true, moves: ['club'] },
  // ステージ35 中ボス ツインガーゴイル(2026-12-13 企画者): 2体が 交代で 動く(片方は 石に なって 攻撃が 効かない)。あかは 近くで ツメ・回転・突進、あおは 岩を 投げる・ジャンプ【仮】
  garg_r: { name: 'GARGOYLE RED', hp: 13, atk: 1.6, speed: 3.2, tough: 2.5, style: 'boss', range: 3.0, arc: 1.0, windup: 0.9, cool: 1.2, knock: 5, size: 1.3, fly: true, moves: ['club', 'charge', 'spin', 'club', 'press'] },
  garg_b: { name: 'GARGOYLE BLUE', hp: 13, atk: 1.6, speed: 3.2, tough: 2.5, style: 'boss', range: 3.0, arc: 1.0, windup: 0.9, cool: 1.3, knock: 5, size: 1.3, fly: true, bossKeep: 4, moves: ['rock', 'press', 'rock', 'charge', 'club'] },
  // ステージ40 ボス 雷の大ワシ(2026-12-13 企画者): 飛び回り 急降下・雷の 柱・羽の 3連射・雷の 雨。攻撃して いない 間は 当たりにくい【仮】
  raiwashi: { name: 'RAIWASHI', hp: 26, atk: 2.3, speed: 3.6, tough: 3, style: 'boss', range: 3.2, arc: 1.0, windup: 0.9, cool: 1.3, knock: 6, size: 1.6, fly: true, bossKeep: 4.5, airGuard: 0.5, soul: true, moves: ['charge', 'geyser', 'wave3', 'charge', 'rain', 'geyser'] },
  // 5階の 中ボス: ジャンププレス・毒液・小さい スライムを 呼ぶ(2026-11-24 企画者)
  kingslime: { name: 'KING SLIME', hp: 18, atk: 1.45, speed: 2.2, tough: 2, style: 'boss', range: 6, arc: 0, windup: 0.9, cool: 1.4, knock: 4, size: 1.3, moves: ['press', 'spit', 'roll', 'rain', 'press', 'summon'] }, // HP 6 → 12(2026-11-28 企画者「ボス HP 倍」)→ 18・攻撃 0.85 → 1.2(2026-11-30「弱すぎ。威力と 体力 あげて いい」)→ 1.45(2026-12-01「鎧 とったら 余裕。ボスの 攻撃力 もう少し」)
  // ワールド2 の ボス(2026-12-02 企画者 OK・3D は 企画者が Tripo で 作る。名前・数字は【仮】)
  // ステージ15 中ボス: 水の 玉 3連射・水柱(予告 3か所)・ジャンプで どしん・ACORN を 呼ぶ
  fountking: { name: 'FOUNTAIN KING', hp: 18, atk: 1.45, speed: 2.2, tough: 2, style: 'boss', range: 6, arc: 0, windup: 0.9, cool: 1.4, knock: 4, size: 1.4, moves: ['wave3', 'geyser', 'press', 'wave3', 'geyser', 'summon'] },
  // ステージ20 大ボス: こん棒・回転・花びらの 竜巻(追いかける)・ツタしばり(予告 → 動けない)。打撃に 強く 魔法に 弱い。HP 半分で 速く(怒り)
  // 2026-12-03 企画者「ステージ 20 の ボス 威力 1.5倍」→ atk 1.7 → 2.55
  titan: { name: 'GARDEN TITAN', hp: 22, atk: 2.55, speed: 2.4, tough: 3, style: 'boss', range: 3.4, arc: 0.8, windup: 0.9, cool: 1.2, knock: 6, size: 1.6, moves: ['club', 'tornado', 'spin', 'vine', 'club', 'tornado'], resist: { blow: 0.5, magic: 1.5 } },
  // ワールド3 の ボス(2026-12-04 企画者の 3D・仕様。動きと 数字は【仮】)
  // ステージ25 中ボス 大将軍・鬼ガニ: ハサミ・突進・回転・地ひびき・カニ侍を 呼ぶ。かたい(打撃に 強い)
  onigani: { name: 'ONIGANI SHOGUN', hp: 20, atk: 1.7, speed: 2.2, tough: 3, style: 'boss', range: 3.4, arc: 0.9, windup: 0.9, cool: 1.3, knock: 6, size: 1.5, moves: ['club', 'charge', 'spin', 'club', 'quake', 'summon'], resist: { blow: 0.6, magic: 1.3 } },
  // ステージ30 大ボス(2体。2026-12-04 企画者「30F の ボスは 2匹。ボスは 遠隔で 攻撃が メインで 手下は 近づいて 攻撃。手下の 方が HP 低い。手下が やられたら ボスの 攻撃スピードと 威力が 強く なる」)
  // 竜宮王: はなれて 水の 玉 3連射・水柱・竜巻・水の 雨。近づくと 下がる
  ryuo: { name: 'RYUGU KING', hp: 24, atk: 2.2, speed: 2.4, tough: 3, style: 'boss', range: 7, arc: 0, windup: 0.9, cool: 1.4, knock: 4, size: 1.5, bossKeep: 5, moves: ['wave3', 'geyser', 'beam', 'wave3', 'rain', 'geyser'] }, // 2026-12-04 企画者「風みたいな 攻撃 20F と 一緒 だから やめよう。水の ビームを 直線に 出し続ける 技に」「水の 球は 残して。地面に 丸いのが 出てきた 時 柱の 攻撃」
  // 手下の 竜(ピンク・名前【仮】): 近づいて 槍・突進・回転・ジャンプ。体力は 竜宮王の 半分
  koryu: { name: 'KORYU', hp: 12, atk: 2.2, speed: 3.0, tough: 2, style: 'boss', range: 3.2, arc: 0.9, windup: 0.8, cool: 1.2, knock: 5, size: 1.4, moves: ['club', 'charge', 'spin', 'club', 'press'] },
  // 10階の ボス: こん棒の 振り下ろし・回転攻撃・衝撃波(2026-11-24 企画者)
  troll: { name: 'ALLEY TROLL', hp: 21, atk: 1.7, speed: 2.4, tough: 3, style: 'boss', range: 3.2, arc: 0.8, windup: 0.9, cool: 1.2, knock: 6, size: 1.5, moves: ['club', 'rock', 'charge', 'club', 'spin', 'quake'] }, // HP 7 → 14(2026-11-28 企画者)→ 21・攻撃 1.0 → 1.4(2026-11-30)→ 1.7(2026-12-01)
};
for (const k of Object.keys(ALT) as MobKind[]) MOB_KINDS[k].alt = ALT[k];
/** 路地裏の ふつうの 敵(ボスを のぞく) */
export const ALLEY_MOBS: MobKind[] = ['slime', 'ratz', 'pige', 'batz', 'ghost', 'spider', 'mimic', 'shroom', 'skele', 'golem'];
/**
 * 階ごとに 出る 敵(2026-11-24 企画者「最初の 方は 弱い 敵・10階に 近くなって 強い 雑魚」)【仮】
 * 同じ 名前を 2回 書くと 出やすい
 */
export const FLOOR_MOBS: Record<number, MobKind[]> = {
  // 2026-11-24 企画者「1階は この 3体(SLIME・RATZ・PIGE)ぐらい。数は 任せる」
  1: ['slime', 'slime', 'ratz', 'ratz', 'pige'],
  2: ['slime', 'slime', 'ratz', 'ratz', 'pige', 'pige'],
  3: ['slime', 'ratz', 'pige', 'pige', 'batz', 'batz'],
  4: ['ratz', 'pige', 'batz', 'batz', 'shroom', 'shroom'],
  5: ['slime', 'slime', 'ratz', 'batz', 'shroom'],
  6: ['pige', 'batz', 'shroom', 'shroom', 'ghost', 'ghost'],
  7: ['batz', 'shroom', 'ghost', 'ghost', 'spider', 'spider'],
  8: ['ghost', 'spider', 'spider', 'mimic', 'skele', 'skele'],
  9: ['spider', 'spider', 'mimic', 'skele', 'skele', 'golem'],
  10: ['ghost', 'spider', 'mimic', 'skele', 'skele', 'golem'],
  // 2026-12-02 企画者「スプリンクラーの 敵は 無しで」→ SPRINKY は 出さない(データは のこす)
  // ワールド2(公園)。2026-12-02 企画者「ワールド1 の クモと ゴーレムも」。進むほど 打撃・魔法に 強い 敵が ふえる【仮】
  11: ['acorn', 'acorn', 'ducky', 'beez', 'beez', 'spider'],
  12: ['acorn', 'ducky', 'ducky', 'beez', 'acorn', 'spider'],
  13: ['acorn', 'ducky', 'beez', 'beez', 'statue', 'bubble'],
  14: ['ducky', 'beez', 'statue', 'bubble', 'spider'],
  15: ['acorn', 'ducky', 'beez', 'statue', 'bubble'],
  16: ['beez', 'statue', 'armorbug', 'bubble', 'pixie', 'golem'],
  17: ['ducky', 'statue', 'armorbug', 'bubble', 'pixie', 'spider', 'golem'],
  18: ['statue', 'armorbug', 'armorbug', 'bubble', 'pixie', 'pixie', 'golem'],
  19: ['statue', 'armorbug', 'bubble', 'pixie', 'pixie', 'spider', 'golem', 'golem'],
  20: ['statue', 'armorbug', 'bubble', 'pixie', 'spider', 'golem'],
  // ワールド3(竜宮城・2026-12-04)。進むほど 強い 敵【仮】。25・30 の ボスは 絵が 来てから
  21: ['fugu', 'fugu', 'kurage', 'utsubo', 'utsubo', 'tako'],
  22: ['fugu', 'kurage', 'kurage', 'utsubo', 'tako', 'kani'],
  23: ['fugu', 'kurage', 'tako', 'tako', 'kani', 'hotate'],
  24: ['kurage', 'utsubo', 'tako', 'kani', 'hotate', 'ebi'],
  25: ['fugu', 'kurage', 'tako', 'kani', 'ebi'],
  26: ['tako', 'kani', 'hotate', 'ebi', 'tatsu', 'umibozu'],
  27: ['kurage', 'kani', 'ebi', 'tatsu', 'tatsu', 'same', 'umibozu'],
  28: ['tako', 'hotate', 'ebi', 'tatsu', 'same', 'same', 'umibozu'],
  29: ['kani', 'ebi', 'tatsu', 'same', 'same', 'umibozu', 'umibozu'],
  30: ['kani', 'ebi', 'tatsu', 'same', 'umibozu'],
  // ワールド4(天空の城・2026-12-13)。進むほど 強い 敵【仮】
  31: ['kumowata', 'kumowata', 'rappa', 'rappa', 'zenmai'],
  32: ['kumowata', 'rappa', 'zenmai', 'zenmai', 'tsumuji'],
  33: ['kumowata', 'rappa', 'zenmai', 'tsumuji', 'fusen', 'fusen'],
  34: ['rappa', 'zenmai', 'tsumuji', 'fusen', 'karappo', 'hata'],
  35: ['kumowata', 'zenmai', 'tsumuji', 'fusen', 'karappo'],
  36: ['tsumuji', 'fusen', 'karappo', 'karappo', 'hata', 'kaminari'],
  37: ['zenmai', 'karappo', 'hata', 'kaminari', 'kaminari', 'tatemon'],
  38: ['fusen', 'karappo', 'hata', 'kaminari', 'tatemon', 'tatemon'],
  39: ['tsumuji', 'fusen', 'karappo', 'hata', 'kaminari', 'tatemon', 'tatemon'],
  40: ['karappo', 'hata', 'kaminari', 'tatemon'],
  // ワールド5(闇の 魔王の城・2026-12-15)。進むほど 強い 敵【仮】
  41: ['kageboshi', 'kageboshi', 'rosoku', 'rosoku', 'karakasa'],
  42: ['kageboshi', 'rosoku', 'karakasa', 'karakasa', 'kusari'],
  43: ['kageboshi', 'rosoku', 'karakasa', 'kusari', 'kanoke', 'mirror'],
  44: ['rosoku', 'karakasa', 'kusari', 'kanoke', 'mirror', 'nabe'],
  45: ['kageboshi', 'karakasa', 'kusari', 'kanoke', 'nabe'],
  46: ['kusari', 'kanoke', 'mirror', 'nabe', 'nabe', 'kamakiri'],
  47: ['kageboshi', 'mirror', 'nabe', 'kamakiri', 'kamakiri', 'kasegolem'],
  48: ['kusari', 'kanoke', 'mirror', 'kamakiri', 'kasegolem', 'kasegolem'],
  49: ['karakasa', 'kanoke', 'nabe', 'kamakiri', 'kasegolem', 'kasegolem', 'mirror'],
  50: ['kanoke', 'mirror', 'kamakiri', 'kasegolem'],
};
/** ワールド4 の 2体の 中ボス(交代で 動く)。swap = 交代 する 秒【仮】 */
export const TWIN = { swap: 7, kinds: ['garg_r', 'garg_b'] as MobKind[] };
/** ワールド2 の 敵の 強さの 倍(2026-12-02 企画者「ステージ 11 は Lv25・20 は Lv40 ぐらいで クリア」)。攻撃 ×1.3・体力 ×1.0(11)→ ×0.8(20)【仮】 */
export const FIELD_MOB = { atk: 1.3, hp11: 1.0, hp20: 0.8 };
/**
 * ワールド3 の 敵の 強さの 倍(2026-12-04 企画者「ワールド 21-30 は 60 レベルで やっと クリア できる ように」)
 * → ステージ 30 を Lv60 で = ステージ 20 を Lv40 と 同じ 手ごたえ(倒すのに かかる 回数・倒れるまでの 回数)に 合わせた。ボスは 別の 倍【仮】
 */
export const SEA_MOB = { atk: 1.3, hp: 0.5, bossAtk: 1.75, bossHp: 0.5 };
/** ボスの 階(5階 中ボス・10階 ボス) */
export const BOSS_AT: Record<number, MobKind> = { 5: 'kingslime', 10: 'troll', 15: 'fountking', 20: 'titan', 25: 'onigani', 30: 'ryuo', 35: 'garg_r', 40: 'raiwashi', 45: 'kagami', 50: 'maou' };
/** 2体めの ボス(2026-12-04 企画者「30F の ボスは 2匹」) */
export const BOSS_PAIR: Record<number, MobKind> = { 30: 'koryu', 35: 'garg_b' };
/** 手下の ボスが 倒れた 時の 竜宮王の 怒り(攻撃 ×1.4・つぎの 技までの 間 ×0.6・ため ×0.75)【仮】 */
export const BOSS_RAGE = { atk: 1.4, cool: 0.6, windup: 0.75 };
/** 路地裏の いちばん 上の 階 */
export const ALLEY_TOP = 10;
/** 敵の 体の 大きさ */
export const mobR = (m: Actor): number => mobSpec(m).size ?? ADV.mob.r;
export const isBoss = (m: Actor): boolean => mobSpec(m).style === 'boss';
/** 階の さいごの ボス(中ボスは ふくまない) */
export const isTopBoss = (m: Actor): boolean => isBoss(m) && (m.mobKind === BOSS_AT[ALLEY_TOP] || m.mobKind === BOSS_AT[ALLEY_TOP * 2] || m.mobKind === BOSS_AT[ALLEY_TOP * 3] || m.mobKind === BOSS_PAIR[ALLEY_TOP * 3] || m.mobKind === BOSS_AT[ALLEY_TOP * 4] || m.mobKind === 'maou' || m.mobKind === 'maou2');
/** 敵の 弾(羽・エネルギー弾・クモの 糸) */
export interface MobShot {
  id: number;
  kind: MobKind;
  x: number;
  z: number;
  vx: number;
  vz: number;
  r: number;
  life: number;
  from: Actor;
  slow: boolean;
  /** 自分を 追いかける(花びらの 竜巻) */
  home?: boolean;
}
export const mobSpec = (m: Actor): MobSpec => MOB_KINDS[(m.mobKind ?? 'slime') as MobKind] ?? MOB_KINDS.slime;

export const ADV = {
  player: { r: 0.55, hp: 60, hpPer: 4, atk: 6, atkPer: 0.5, speed: 4.2, speedPer: 0.003, speedMax: 0.4, range: 2.0, arc: 1.25, windup: 0.08, recover: 0.22, cool: 0.34, knock: 3 },
  /** 受ける ダメージ = 攻撃 × K / (K + タフネス) */
  defK: 40,
  critDiv: 400,
  mob: { r: 0.6, hp: 28, atk: 7, speed: 3.0, aggro: 9, range: 1.5, windup: 0.55, cool: 1.3, knock: 2.5 },
  /** 【仮】ごほうび: モブ1体・クリア */
  // 2026-11-30 企画者「クリアしたら じゃなくて 雑魚キャラに コインと 経験値 つけたい」→ 倒した 敵ごとに もらえる(クリアの ごほうびは なし)【仮】
  // 経験値は killExp(2026-12-03 敵の 強さ・ステージで かわる)。ここの exp は 使わない
  reward: { mob: { exp: 2, coins: 3 }, mid: { exp: 20, coins: 25 }, boss: { exp: 40, coins: 50 } } as Record<'mob' | 'mid' | 'boss', { exp: number; coins: number }>,
  hurtTime: 0.25,
  /** 【仮】階ごとに 敵が 強くなる 割合(1階ふえるごと)。2026-11-24 企画者「10階は ソロで Lv20 で ぎりぎり」 */
  grow: { hp: 0.25, atk: 0.15, tough: 4 },
  /** 【仮】クモの 糸: おそさ・秒 */
  webSlow: 0.55,
  webTime: 1.6,
  /** 通常攻撃の 続け打ち(この 秒数の 中で 押すと 次の 段)・3段めの 強さ */
  chain: { keep: 0.75, last: 1.5 },
  /** 種族ごとの 通常攻撃の とどく 長さ・はば【仮】 */
  jab: {
    punch: { range: 2.0, arc: 1.25 },
    whip: { range: 3.4, arc: 0.6 },
    shot: { range: 6, arc: 0.3 },
    dash: { range: 2.0, arc: 1.0 },
    snap: { range: 1.9, arc: 1.5 },
  } as Record<string, { range: number; arc: number }>,
  /** 技(種類ごとの はんい・威力の 倍)【仮】 */
  tech: {
    windup: 0.16, recover: 0.3, powDiv: 7, minMul: 1.4,
    /** 種類ごとの ため(技に あった 動きを 見せる。2026-11-07 企画者「技に あった 動きに」) */
    windups: { drop: 0.55, pillar: 0.4, beam: 0.38, quake: 0.34, field: 0.3, debuff: 0.3, barrier: 0.22, buff: 0.25, heal: 0.25, spin: 0.14, rush: 0.12, shot: 0.12, barrage: 0.16, combo: 0.1, drain: 0.16 } as Record<string, number>,
    melee: { range: 2.4, arc: 1.2 },
    // 2026-11-07 企画者「瞬間移動は やめて」→ とっしんは 遅く 短く・とびおりは 近くへ だけ
    // 2026-11-27 企画者「バンクバッシュの 打つ 方向の 黄色い 四角が 大きすぎる」→ 当たる はば 1.3 → 0.8
    rush: { dist: 4.5, speed: 11, r: 0.8 },
    spin: { r: 2.8 },
    combo: { range: 2.4, arc: 1.0, n: 3, every: 0.12 },
    shot: { speed: 14, r: 0.45, life: 1.2 },
    barrage: { n: 5, spread: 0.5 },
    beam: { len: 11, w: 1.3 },
    quake: { r: 4.2 },
    drop: { reach: 7, r: 3, move: 2.8 },
    pillar: { reach: 7, r: 3.4, mul: 1.3 },
    field: { reach: 6, r: 3.6, life: 4, every: 0.5, mul: 0.35 },
    heal: 0.3,
    drain: 0.5,
    barrier: { time: 5, cut: 0.6 },
    buff: { time: 8, up: 1.35 },
    debuff: { r: 6, time: 6 },
    /** 構えて 反撃(擬人化RPG): 構える 秒・反撃の 強さ【仮】 */
    counter: { time: 1.6, mul: 2.2 },
  },
  /** 追加効果: かかる 確率(テクニックで 上がる)と 時間 */
  status: { chance: 0.35, techDiv: 300, stun: 1.0, slow: 3, slowMul: 0.45, dot: 4, dotEvery: 0.5, dotMul: 0.12, sleep: 2.5, atkDown: 6, atkDownMul: 0.65, defDown: 6, defDownMul: 0.6 },
  /** 型の 効果(2026-11-07 企画者「回復は タフネス型の 効果だけ」) */
  type: { powerMul: 1.25, toughHeal: 0.06, toughCut: 0.85, speedCd: 0.75, speedShot: 1.3, techArea: 1.25, techStatus: 0.2 },
  /** 回復の実: 最大HP の 割合 */
  herbHeal: 0.4,
  /** 花嵐のゆりかご(自分を 強化)【仮】: 通常攻撃の 届く 長さの 倍・強さの 倍・続く 秒 */
  // 2026-11-30 企画者「花嵐のゆりかごは 攻撃範囲は 広げなくて いい。威力と 攻撃 スピード 上がる 仕様に」→ 届く 長さは そのまま・威力 1.3倍・攻撃の 待ち時間 0.7倍【仮】
  cradle: { mul: 1.3, cool: 0.7, time: 12 },
  /** RIOT の 怒り: HP が この 割合 以下で 攻撃 1.3倍【仮】 */
  rage: { hp: 0.5, mul: 1.3 },
  /** GRIT の パンチ: ため 1.5倍・連打の 間 1.5倍・ダメージ 1.4倍【仮】 */
  heavyFist: { windup: 1.5, every: 1.5, mul: 1.4 },
  /** 魔法使いの 通常攻撃(魔法の 玉)の 強さの 倍【仮】(2026-11-29 企画者「杖は 通常攻撃は 弱くて いい。魔法で 倒して いく 感じ」) */
  magicJab: 0.55,
  /** 魔法使いの 通常攻撃の 待ち時間の 倍【仮】(2026-11-29 企画者「杖は 攻撃 スピード もっと 遅くて いい」) */
  magicCool: 1.7,
  /** 鷹の目の 間の 攻撃の 待ち時間の 倍【仮】(0.55 = 約 1.8倍 速い) */
  hawkCool: 0.55,
  /** 罠(とぐろの罠)【仮】: のこる 秒・ふむ 広さ・止める 広さ・止める 秒 */
  trap: { life: 25, r: 1.1, snare: 2.6, stun: 5 },
  /** 回復の 物を 使った あと 次に 使える までの 秒【仮】(2026-11-28 企画者「アイテム 連打 できない ように」・どの 物も 共通) */
  useCd: 3,
  /**
   * 落とし物。回復の実 10%(別の 抽選)。
   * 敵の 装備(2026-11-28 企画者「装備ドロップ 仕様」・ラグナロク の ような ハクスラ): table = D・C・B・A・S の %(のこりは なし)。
   *   雑魚 7.62%・中ボス 36.2%・ボス 64%。雑魚からも S が 出る。天井 なし。
   *   → 同じ日の「マックスは B ぐらい・ステージ1では 上位を 出さない」は 敵の 装備では とりやめ(この 表に 置きかえ)
   * 置き物の 装備は rank・cap(階で しぼる。1階 = D だけ・2〜4階 = C まで・5階〜 = B まで)【仮】
   */
  drop: {
    herb: 0.1, // 敵が 回復の実を 落とす 25% → 10%(2026-11-28 企画者)
    /** 回復の 物の 中の 種類の 割合 %: 木の実・ポーション・救急箱【仮】 */
    use: [80, 16, 4],
    /** 回復の 物の かわりに 強く なる アイテムが 出る 割合【仮】 */
    buffUse: 0.12,
    // 2026-12-02 企画者「装備は なかなか 出づらく」→ 雑魚 7.62% → 2.29%・中ボス 36.2% → 14.48%・ボス 64% → 32%【仮】
    // 2026-12-02 企画者「やっぱり 落とす 確率は 0.1%・中ボス 10%・ボス 25%」(ランクの 割合は 前の まま)
    table: { mob: [0.065, 0.026, 0.0068, 0.0018, 0.0004], mid: [5.5, 2.8, 1.4, 0.25, 0.05], boss: [11.7, 7.8, 3.9, 1.2, 0.4] } as Record<'mob' | 'mid' | 'boss', number[]>,
    /** 2026-12-02 企画者「5階の 中ボスは 2%・10階の ボスは 5%」: 階ごとに 合計の % を かえる(ランクの 割合は 表の まま)【仮】 */
    // 2026-12-02 企画者「ステージ15 の 装備 ドロップ率は 8%・ステージ20 の ボスは 18%」
    floorTotal: { mid: { 5: 2, 15: 8 }, boss: { 10: 5, 20: 18 } } as Partial<Record<'mob' | 'mid' | 'boss', Record<number, number>>>,
    rank: [60, 30, 10],
    cap: [[1, 0], [4, 1], [Infinity, 2]] as [number, number][],
  },
  /** 装備の 強さ(ランクごとの 倍)と 1倍の ときの 上がり方 */
  gear: {
    mul: { D: 1, C: 2, B: 3, A: 5, S: 8 } as Record<Rank, number>, head: 2, armor: 3, charm: 8, weapon: 3,
    /** 武器の ランクで 通常攻撃が 広がる【仮】 */
    reach: { D: { range: 0, arc: 0 }, C: { range: 0.1, arc: 0.05 }, B: { range: 0.2, arc: 0.1 }, A: { range: 0.35, arc: 0.15 }, S: { range: 0.5, arc: 0.22 } } as Record<Rank, { range: number; arc: number }>,
    /** 武器の ランクの 広がり【仮】(2026-11-28 企画者「グローブ ランク 高い やつは 当たる 範囲 ひろげて いこう」「剣も 同じ ように」) */
    reachFist: { D: { range: 0, arc: 0 }, C: { range: 0.2, arc: 0.12 }, B: { range: 0.4, arc: 0.25 }, A: { range: 0.65, arc: 0.38 }, S: { range: 0.9, arc: 0.55 } } as Record<Rank, { range: number; arc: number }>,
    /** 弓の ランク(2026-11-29 企画者「1 と 4 に しよう」): 射程が のびる・3発めの 矢が ふえる【仮】 */
    reachBow: { D: { range: 0, arc: 0 }, C: { range: 0.75, arc: 0 }, B: { range: 1.5, arc: 0 }, A: { range: 2.25, arc: 0 }, S: { range: 3, arc: 0 } } as Record<Rank, { range: number; arc: number }>,
    bowLast: { D: 1, C: 1, B: 1, A: 2, S: 3 } as Record<Rank, number>,
    /** 杖の ランク(2026-11-29 企画者「はじける 範囲が 広がる・技の 待ち時間が 短く なる」)【仮】 */
    staffSplash: { D: 1, C: 1.2, B: 1.4, A: 1.6, S: 1.8 } as Record<Rank, number>,
    staffCd: { D: 1, C: 0.92, B: 0.85, A: 0.78, S: 0.7 } as Record<Rank, number>,
    /** 僧侶の 杖の ランク(2026-11-30 企画者「通常攻撃の 光が 広がる」)【仮】 */
    // 2026-11-30 企画者「僧侶 S ランクの 通常攻撃 範囲 広すぎ」→ S 1.55 → 1.25【仮】
    // 2026-11-30 企画者「僧侶の S ランク 今度は 通常攻撃 小さすぎ。若干 大きく」→ S 1.25 → 1.45【仮】
    holyRank: { D: 1, C: 1.1, B: 1.2, A: 1.32, S: 1.45 } as Record<Rank, number>,
    /** ネクロマンサーの 杖の ランク: 手下の 体力(呼ぶ 時に 使う 自分の 体力は 同じ)(2026-11-30 企画者)【仮】 */
    necroRank: { D: 1, C: 1.12, B: 1.25, A: 1.4, S: 1.5 } as Record<Rank, number>,
    /** ネクロマンサーの 杖の 種類【仮】: ランタン = 手下の 足・ドラゴンの 届く 長さ／時計塔 = 呼ぶ 技の 待ち時間／ほうき星 = 手下の 攻撃 */
    necroStaff: { lanternSpeed: 1.35, lanternReach: 1.4, clockCd: 0.7, cometMul: 1.3 },
    /** 武器の ランクで 通常攻撃の 光を 大きく(D = 1 倍) */
    fxFist: { D: 1, C: 1.15, B: 1.3, A: 1.5, S: 1.75 } as Record<Rank, number>,
  },
  pickR: 1.1,
  /** ためる 技【仮】: いちばん ためるまでの 秒・ためきると 強さ ×2.6 */
  charge: { full: 1.2, max: 2.6 },
  /** 拳闘士の 技コンボ【仮】: つながる 秒・1つ ごとの ダメージ アップ */
  tcombo: { keep: 1.6, up: 0.2 },
  /** モンスター部屋【仮】: 入って とじるまで 10秒・敵の 数(8〜11)・とじこめの 長さ 60秒 */
  house: { wait: 10, count: 8, time: 60 },
  /** 置き物を こわした 時【仮】: 回復の実 5%・装備 なし(2026-11-28 企画者 30% → 8% → 0) */
  crate: { herb: 0.05, gear: 0 }, // 回復の実 50% → 15% → 5%(2026-11-28 企画者「もっと 出なくて 良い」「もっと 下げて 良い」) // 2026-11-28 企画者「置き物を 壊した 時は 装備は 出ない。回復 アイテム だけ」
  /**
   * こわせる 置き物【仮】: 一撃の ダメージが この数 以上なら こわれる(足りないと ゆれる だけ)。
   * 2026-11-28 企画者「一撃の ダメージ数で 壊せるか 判断しよう。全て 壊せるように」
   */
  breakable: { boxes: 8, bags: 10, crate: 14, trash: 18, drum: 24, lamp: 30, dumpster: 36 } as Record<string, number>,
  /** スライムの とびかかりの 時間(秒) */
  hop: { dur: 0.32 },
  /** しかけ【仮】: 箱の 半分の 大きさ・スイッチに のる きょり・鍵で 扉を あける きょり・はまった 箱を もどす 秒 */
  puzzle: { box: 0.85, plate: 0.8, keyDoor: 2.6, stuckReset: 1.6, warp: 1.4, bellCall: 14 },
} as const;

export type ActKind = 'free' | 'attack' | 'tech' | 'hurt' | 'dead';

/**
 * 冒険で 使う 技(MONZ RUMBLE で セットした 4つ。名前は そのまま。2026-11-07 企画者)。
 * 役割は 決めない(企画者「スキルセットによって 攻撃や 遠距離、補助など 色々な 体験」)。効き方は 技の 種類(kind)と 名前に 合わせる
 */
export interface AdvTech {
  id: string;
  /** MONZ RUMBLE の 技の 種類(rush・shot・quake など) */
  kind: string;
  power: number;
  cooldown: number;
  element: string;
  /** 追加効果(ふらつき・まひ・やけど など) */
  effect: string;
  strength: string;
}

/** 自分を 守る・強くする 技(ボタンを 緑に する) */
export const SELF_KINDS = new Set(['heal', 'barrier', 'buff']);

/** 装備の 場所(企画者 2026-11-07 案【仮】): アタマ = 攻撃(2026-11-07 企画者「爪じゃなくて 頭」)・ヨロイ = 守り・オマモリ = HP */
/** 装備の 場所。weapon = 武器(擬人化RPG だけ。2026-11-28 企画者「装備、武器も 増やして」) */
export type GearSlot = 'head' | 'armor' | 'charm' | 'weapon';
export type Rank = 'D' | 'C' | 'B' | 'A' | 'S';
export const RANKS: Rank[] = ['D', 'C', 'B', 'A', 'S'];
export const SLOT_NAMES: Record<GearSlot, string> = { head: 'アタマ', armor: 'ヨロイ', charm: 'オマモリ', weapon: 'ブキ' };

/** 持ち物(1つ)。herb = 回復の実(冒険の 中で 使う)・gear = 装備 */
/** name = 装備の 名前(武器: ストリートソード など。なし = ふつうの 装備) */
/**
 * 回復の 消費アイテム(2026-11-28 企画者「木の実の 上位互換で ポーションや 救急箱」)。
 * 古い 物(use なし)は 木の実。heal = 最大HP の 割合【仮】
 */
/**
 * 2026-12-01 企画者 OK: 回復 3種・しばらく 少し 強く なる 4種(強く なりすぎない)・よみがえりの葉(有料ジェム だけ)。
 * buff = 強く なる 種類(30秒くらい・同じ 物は 時間が のび直す だけ・別の 種類は いっしょに 使える)。revive = 倒れた 時に 使う
 */
export type UseKind = 'berry' | 'potion' | 'kit' | 'candy' | 'cookie' | 'drink' | 'gum' | 'leaf' | 'link' | 'job';
export type ItemBuff = 'atk' | 'def' | 'spd' | 'cd';
export const USE_ITEMS: Record<UseKind, { name: string; heal: number; buff?: ItemBuff; revive?: boolean; lure?: boolean; job?: boolean; desc: string }> = {
  // 2026-12-01 企画者「1番 良い 回復で HPの 半分 ぐらい」
  berry: { name: '木の実', heal: 0.2, desc: 'HPを 少し 回復する' },
  potion: { name: 'ポーション', heal: 0.35, desc: 'HPを まあまあ 回復する' },
  kit: { name: '救急箱', heal: 0.5, desc: 'HPを たくさん 回復する' },
  candy: { name: 'ちからのアメ', heal: 0, buff: 'atk', desc: 'しばらく 攻撃が 少し 上がる' },
  cookie: { name: 'まもりのクッキー', heal: 0, buff: 'def', desc: 'しばらく 受ける ダメージが 少し へる' },
  drink: { name: 'はやあしドリンク', heal: 0, buff: 'spd', desc: 'しばらく 歩くのが 少し 速く なる' },
  gum: { name: 'ひらめきガム', heal: 0, buff: 'cd', desc: 'しばらく 技の 待ち時間が 少し 短く なる' },
  leaf: { name: 'よみがえりの葉', heal: 0.5, revive: true, desc: '倒れた 時に 使うと その場で 起き上がる' },
  // 2026-12-04 企画者「リンクベリーは セットすると ドラッグして 投げる。雑魚キャラは 向かって いき 食べる。食べると 仲間に なる」
  // 2026-12-05 企画者「装備屋で 職業変更手形を 1000 ジェムで ずっと 売る。捨てられず、使用したら ロール 変更 可能」
  job: { name: '職業変更手形', heal: 0, job: true, desc: '使うと 職業を 変えられる（捨てる・売る・倉庫は できない）' },
  link: { name: 'リンクベリー', heal: 0, lure: true, desc: '投げると 敵が 食べに くる。食べると 手下に なる ことが ある（ソロ限定）' },
};
/**
 * 手下に する(2026-12-04 企画者「強い 雑魚ほど ゲット しにくい。雑魚キャラに よって ちがう。残りの 体力に よっても 変わる。中ボス 大ボス 以外」)。
 * base = 体力 満タンの 時の なりやすさ の もと。体力が 少ない ほど なりやすい(満タン ×0.4 → ほぼ 0 で ×1.6)。レアは ×0.3。数字は【仮】
 */
export const TAME = {
  base: { slime: 0.5, ratz: 0.5, pige: 0.45, batz: 0.45, ghost: 0.35, spider: 0.35, mimic: 0.2, shroom: 0.4, skele: 0.3, golem: 0.15, acorn: 0.4, ducky: 0.4, beez: 0.35, sprinky: 0.35, statue: 0.12, armorbug: 0.18, bubble: 0.3, pixie: 0.22, fugu: 0.4, kani: 0.2, kurage: 0.4, tako: 0.3, utsubo: 0.35, hotate: 0.18, ebi: 0.22, umibozu: 0.12, tatsu: 0.22, same: 0.15, goldfugu: 0.5, shinju: 0.4, kumowata: 0.4, tsumuji: 0.3, karappo: 0.2, rappa: 0.35, kaminari: 0.25, tatemon: 0.12, fusen: 0.35, zenmai: 0.3, hata: 0.25, kujira: 0.3, kageboshi: 0.3, rosoku: 0.35, kanoke: 0.15, kusari: 0.3, kasegolem: 0.12, mirror: 0.25, nabe: 0.3, kamakiri: 0.15, karakasa: 0.35, kinkagi: 0.4 } as Partial<Record<string, number>>,
  full: 0.4,
  low: 1.6,
  rare: 0.3,
  /** 食べに くる 広さ・食べる 秒・置いて おける 秒・投げる 遠さ(最大) */
  reach: 7,
  eat: 1.0,
  life: 12,
  far: 6,
  /** 手下の 強さ: 体力 = 自分の 最大HP × hp × 敵の 体力の 倍・攻撃 = atk × 敵の 攻撃の 倍。レアは ×rareK */
  hp: 0.6,
  atk: 0.6,
  rareK: 1.5,
};
/**
 * 牧場(2026-12-04 企画者「3匹まで 捕まえられる。すでに 捕まえた やつが いる 場合 農家に 送られる。農家に 3匹 いて すでに 1体 いる 場合は 牧場が いっぱいで 捕まえられない」)
 * 2026-12-06 企画者「牧場 3体じゃ すぐ 埋まっちゃう。100体まで 保管。ポケモンの ボックス みたいに」
 */
export const RANCH_MAX = 100;
/** 街の 牧場で 歩いて いる 手下の 数(2026-12-06 企画者「牧場で 表示して いる モンスターは 3体 ぐらい」) */
export const RANCH_SHOW = 3;
/**
 * 手下の レベル(2026-12-04 企画者「仲間に したけど すぐ 死んじゃう。モンスターも レベル 上がる ように」)【仮】
 * 出して いる 時に 敵を 倒すと 自分と 同じ 経験値。1 レベル ごとに 体力 +hp・攻撃 +atk。need = 次の レベルまでの 経験値
 */
// 2026-12-04 企画者「強く なりすぎる」→ 1 レベルで 体力 +3%・攻撃 +2%・最大 Lv30(Lv30 で 体力は 自分 くらい・攻撃は 自分の 6割 くらい)
// 2026-12-04 企画者「レベルアップ 早すぎる。もっと 上がりにくく。育てる 楽しみ」→ 必要な 経験値を 約4倍(1→2 は 35・30 まで 合計 約7,100)【仮】
export const PET_LV = { max: 30, hp: 0.03, atk: 0.02, need: (lv: number) => 20 + lv * 15 };
/** 手下の レベルの 倍(体力・攻撃) */
export function petLvK(lv: number | undefined): { hp: number; atk: number } {
  const l = Math.max(1, Math.min(PET_LV.max, lv ?? 1)) - 1;
  return { hp: 1 + l * PET_LV.hp, atk: 1 + l * PET_LV.atk };
}
/** 手下に 経験値(レベルが 上がれば 出て いる 手下も 強く なる) */
function petGain(s: AdvState, exp: number): void {
  let lv = s.petLv ?? 1;
  let e = (s.petExp ?? 0) + exp;
  const was = lv;
  while (lv < PET_LV.max && e >= PET_LV.need(lv)) e -= PET_LV.need(lv++);
  s.petExp = lv >= PET_LV.max ? 0 : e;
  if (lv === was) return;
  s.petLv = lv;
  const mi = s.minions?.find((m) => m.kind === 'pet' && m.hp > 0);
  if (mi) {
    const nw = makePet(s, mi.x, mi.z);
    mi.hp = Math.min(nw.maxHp, mi.hp + (nw.maxHp - mi.maxHp));
    mi.maxHp = nw.maxHp;
    mi.mul = nw.mul;
  }
  s.events.push({ kind: 'petLv', lv });
}
/** 牧場が いっぱいで もう 手下に できない(手下が いて 牧場に 3体) */
export function ranchFull(s: AdvState): boolean {
  return !!s.petKind && (s.ranch?.length ?? 0) >= RANCH_MAX;
}
/** その 敵が 手下に なる 確率(ボス・手下に できない 敵は 0) */
export function tameChance(m: Pick<Actor, 'mobKind' | 'hp' | 'maxHp' | 'rare'>): number {
  const b = TAME.base[m.mobKind ?? ''] ?? 0;
  const left = Math.max(0, Math.min(1, m.hp / Math.max(1, m.maxHp)));
  return Math.min(0.95, b * (TAME.full + (TAME.low - TAME.full) * (1 - left)) * (m.rare ? TAME.rare : 1));
}
/**
 * レアモンスター(2026-12-04 企画者「低確率で 出て くる レアモンスター」→ 良い 装備と 多めの コイン)。
 * 出る 確率・体力・攻撃・コイン・装備の 出やすさ(D〜S)【仮】
 */
// 2026-12-04 企画者「レア もっと 出にくく。ステージ 10個 回って 1体 出るか 出ないか」→ 1ステージ 敵 約25体 × 0.3% ≒ 10ステージで 0.75体【仮】
export const RARE = { p: 0.003, hp: 2.5, atk: 1.3, coins: 5, gear: [0, 10, 40, 35, 15] as readonly number[] };
/** 2026-12-04 ワールド3 の レアは 決まった 2種(企画者の 絵)。黄金のフグ 6割・真珠姫 4割【仮】。黄金のフグは コイン 10倍・逃げ足が 速い ので 体力は ふつう */
/** 真珠姫(手下)の 回復の 間(秒)【仮】 */
export const PET_HEAL_EVERY = 6;
export const SEA_RARE = { gold: 0.6, goldCoins: 10, goldHp: 1 };
/** 強く なる アイテム: 時間と 上がる 量【仮】(1割 ちょっと) */
export const ITEM_BUFF = { time: 30, atk: 1.12, def: 0.88, spd: 1.12, cd: 0.88 };
/** よみがえりの葉で 起きた あと 攻撃が 当たらない 時間 */
export const LEAF_GUARD = 2.5;
export const isUseKind = (k: unknown): k is UseKind => typeof k === 'string' && k in USE_ITEMS;
/** n = 同じ 物の 数(2026-12-01 企画者「消費アイテムは 10個まで 1スタック」。なし = 1) */
export type AdvItem = { kind: 'herb'; use?: UseKind; n?: number } | { kind: 'gear'; slot: GearSlot; rank: Rank; name?: string };
export const useKindOf = (it: AdvItem): UseKind | null => (it.kind === 'herb' ? it.use ?? 'berry' : null);
/** 1つの 枠に 入る 消費アイテムの 数(装備は 1つで 1枠) */
export const STACK_MAX = 10;
/** 枠の 中の 数 */
export const itemCount = (it: AdvItem): number => (it.kind === 'herb' ? Math.max(1, Math.min(STACK_MAX, Math.floor(it.n ?? 1))) : 1);
/** 持ち物の 中の その 消費アイテムの 合計 */
export const useCount = (bag: AdvItem[], kind: UseKind): number => bag.reduce((a, b) => a + (useKindOf(b) === kind ? itemCount(b) : 0), 0);
/**
 * 持ち物に 入れる(消費アイテムは 同じ 物の 枠に 10個まで 重ねる)。入った 数を 返す。
 * cap = 枠の 数
 */
export function addToBag(bag: AdvItem[], it: AdvItem, cap: number): number {
  const kind = useKindOf(it);
  if (!kind) {
    if (bag.length >= cap) return 0;
    bag.push(it);
    return 1;
  }
  let left = itemCount(it);
  for (const b of bag) {
    if (left <= 0) break;
    if (useKindOf(b) !== kind) continue;
    const room = STACK_MAX - itemCount(b);
    if (room <= 0) continue;
    const k = Math.min(room, left);
    (b as { n?: number }).n = itemCount(b) + k;
    left -= k;
  }
  while (left > 0 && bag.length < cap) {
    const k = Math.min(STACK_MAX, left);
    bag.push({ kind: 'herb', use: kind, n: k });
    left -= k;
  }
  return itemCount(it) - left;
}
/** 古い 持ち物(消費アイテムが 1個ずつ)を 重ねなおす。装備の 順は そのまま */
export function stackBag(bag: AdvItem[], cap: number): AdvItem[] {
  const out: AdvItem[] = [];
  for (const it of bag) addToBag(out, it.kind === 'herb' ? { ...it } : it, Math.max(cap, bag.length));
  return out;
}

/** 持ち物は 20個まで(企画者 2026-11-07) */
/**
 * 通常攻撃の 次を 打てる までの 秒(スピードで 決まる・全キャラ 共通)【仮】。
 * スピード 0 = 0.55秒(ゆっくり)〜 150(いちばん 上)= 0.275秒。前は ほぼ 0.33秒で だれでも 連打 できた
 */
export const ATK_COOL = { slow: 0.55, fastK: 0.5, max: 150 };
export const atkCool = (speed: number): number => ATK_COOL.slow * (1 - ATK_COOL.fastK * Math.min(1, Math.max(0, speed) / ATK_COOL.max));
export const BAG_MAX = 20;
/** 持ち物の 枠の 増やし方(2026-11-28 企画者「課金で 10個ずつ 増やせて、100個 まで」)。値段は【未確定】 */
export const BAG_STEP = 10;
export const BAG_LIMIT = 100;
/** 街の 倉庫の 枠(2026-12-01 企画者「枠は 30個で これも 課金して 枠を 増やせる ように」)。増やし方は 持ち物と 同じ 10ずつ・100まで【仮】。値段は【未確定】 */
export const BOX_MAX = 30;
export const boxCap = (n: number | undefined): number => Math.min(BAG_LIMIT, Math.max(BOX_MAX, n ?? BOX_MAX));
export const nextBoxCap = (now: number): number => Math.min(BAG_LIMIT, boxCap(now) + BAG_STEP);
/** 今の 持ち物の 枠(20〜100) */
export const bagCap = (s: Pick<AdvState, 'bagMax'>): number => Math.min(BAG_LIMIT, Math.max(BAG_MAX, s.bagMax ?? BAG_MAX));
/** 枠を 10 増やした 数(100 を こえない)。増やせない 時は 今の まま */
export const nextBagCap = (now: number): number => Math.min(BAG_LIMIT, Math.max(BAG_MAX, now) + BAG_STEP);

export interface Drop {
  id: number;
  x: number;
  z: number;
  item: AdvItem;
  /** 持ち物が いっぱいで 拾えなかった(知らせは 1回だけ) */
  warned?: boolean;
  /** 自分で 落とした 物: いちど 離れる まで 拾わない */
  hold?: boolean;
  /** オンライン: みんなに 見える 落とし物(自分で 落とした 物・木箱から 出た 物)。nk = みんなで 同じ 名前 */
  share?: boolean;
  nk?: string;
}

export interface Actor {
  id: number;
  /** 2026-12-03 オンライン(ホスト): ほかの スマホの 仲間(ここでは 計算 しない) */
  ally?: boolean;
  /** 動かない・攻撃 しない・ダメージを 受けない(話す 前の 亀) */
  calm?: boolean;
  /** 2026-12-13 ツインガーゴイル: 石に なって いる 間(動かない・攻撃が 効かない) */
  stone?: boolean;
  pullFx?: number;
  /** 2026-12-04 手下の ボスが 倒れて 怒った(竜宮王) */
  rage?: boolean;
  x: number;
  z: number;
  vx: number;
  vz: number;
  face: number;
  hp: number;
  maxHp: number;
  atk: number;
  tough: number;
  speed: number;
  act: ActKind;
  actT: number;
  /** 攻撃が 当たったか(1回の 攻撃で 1度だけ) */
  struck: boolean;
  coolUntil: number;
  /** モブが 気づいたか */
  awake: boolean;
  /** オンライン: 倒れた ごほうびを もう もらった */
  netDone?: boolean;
  /** 敵の 種類(2026-11-24 路地裏の 10種。MOB_KINDS) */
  mobKind?: MobKind;
  /** ボス: 今の 技・何番目・ねらった 場所 */
  bossMove?: BossMove;
  bossStep?: number;
  /** 2026-12-15 ワールド5 の ボスの 今の 技 */
  soul?: SoulAct;
  /** 次の 技を 出せる 時 */
  soulNext?: number;
  /** 鏡わたり の 間 かくれて いる(当たらない・見えない) */
  vanish?: boolean;
  /** 跳んで いる 高さ(見た目) */
  airY?: number;
  /** 2026-12-17 恐竜: 最後の 力(部屋の 外がわが マグマ) */
  lastStand?: boolean;
  /** 2026-12-16 雷の大ワシ: 床に 降りて いる(雷の 輪・雷を ためる)・前に 雷を ためた 時・怒りの 2つめ */
  land?: boolean;
  stormAt?: number;
  soulTwo?: boolean;
  /** 2026-12-16 魔王: 変身 前の セリフ(はじまった 時間)。この 間は 動かない・当たらない */
  talk?: number;
  /** うしろに 回られて いる 時間(恐竜の しっぽ) */
  behindT?: number;
  /** 鏡の魔女の 一斉攻撃の 分身 */
  rushClone?: boolean;
  tx?: number;
  tz?: number;
  /** 状態(時刻) */
  stunUntil?: number;
  slowUntil?: number;
  sleepUntil?: number;
  dotUntil?: number;
  dotTick?: number;
  dotDmg?: number;
  atkDownUntil?: number;
  defDownUntil?: number;
  /** スライムの とびかかり(2026-11-26 企画者「瞬間移動して 攻撃は やめて」→ 少しずつ とぶ) */
  hop?: { t: number; dur: number; dist: number; dir: number; hit: boolean };
  orbitHitAt?: number;
  /** ボスの 回転 攻撃(つづく 間)・次に 当たる 時 */
  spinUntil?: number;
  spinNext?: number;
  /** 竜宮王の 水の ビーム(つづく 間・次に 当たる 時・向き・長さ) */
  beamUntil?: number;
  beamNext?: number;
  beamDir?: number;
  beamLen?: number;
  /** ツタしばり(大ボス): この 時まで 動けない */
  rootUntil?: number;
  /** 自分の まわりを ぐるっと 回る(BEEZ・2026-12-02): 中心・半径・はじめの 角度・回る 向き */
  orbit?: { t: number; dur: number; cx: number; cz: number; r: number; a0: number; turn: number; hit: number };
  /** ボスの 毒の 雨の 落ちる 場所 */
  spots?: { x: number; z: number }[];
  /** 攻撃の 回数・2つめの 技を 出して いるか */
  atkN?: number;
  altNow?: boolean;
  /** ネクロマンサーの 手下を ねらって 攻撃 中(手下の id) */
  foeId?: number;
  /** レアモンスター(2026-12-04) */
  rare?: boolean;
  /** リンクベリーを 食べて 手下に なった(倒した ごほうびは なし) */
  tamed?: boolean;
}

/** ネクロマンサーの 影の 手下: 狼(はやい)・ゴーレム(かたい 盾)・ドラゴン(遠くから 炎の 玉)・ぷにキング */
export type MinionKind = 'wolf' | 'golem' | 'dragon' | 'king' | 'knight' | 'pet' | 'escort';
export interface Minion {
  id: number;
  /** 真珠姫の 次の 回復 */
  healAt?: number;
  x: number;
  z: number;
  until: number;
  kind: MinionKind;
  /** 王さま(見た目 用・古い 形) */
  big: boolean;
  next: number;
  mul: number;
  tech: AdvTech;
  hp: number;
  maxHp: number;
  face: number;
  /** 杖の 強み(ネクロマンサー): 足の 速さ・届く 長さ(ドラゴン)・当てた 時の おまけ・見た目の 色 */
  spd?: number;
  reachK?: number;
  onHit?: 'burn' | 'curse';
  tint?: number;
  /** 手下に した 雑魚(kind = pet・2026-12-04 ソウルシード): 敵の 種類・レア・届く 長さ・遠くから 撃つ・かたさ・攻撃の 間 */
  mob?: MobKind;
  rare?: boolean;
  reach?: number;
  ranged?: boolean;
  toughK?: number;
  every?: number;
}
/** 手下の 中身【仮】: 使う 体力(最大HP の 割合)・いる 時間・大きさ・速さ・届く 長さ・攻撃の 間・強さ・かたさ(自分の 守りの 何倍) */
export const MINION: Record<MinionKind, { cost: number; life: number; r: number; speed: number; reach: number; every: number; mul: number; tough: number; tech: string }> = {
  wolf: { cost: 0.15, life: 60, r: 0.45, speed: 5.5, reach: 1.1, every: 0.6, mul: 0.55, tough: 0.6, tech: 'ぷに分裂弾' },
  golem: { cost: 0.25, life: 60, r: 0.7, speed: 2.8, reach: 1.4, every: 1.4, mul: 0.3, tough: 3, tech: 'カース' },
  dragon: { cost: 0.3, life: 60, r: 0.6, speed: 4, reach: 6.5, every: 1.5, mul: 0.9, tough: 0.8, tech: 'サモン・シャドウドラゴン' },
  // 影の 剣士(クラウニー): ドラゴンと 同じ ぐらいの 強さ。近くで 影の 剣を ふるい、まわりの 敵も まとめて 切る【仮】
  knight: { cost: 0.3, life: 60, r: 0.6, speed: 4.5, reach: 1.5, every: 1.2, mul: 0.75, tough: 0.9, tech: 'サモン・シャドウナイト' },
  king: { cost: 0.2, life: 60, r: 0.8, speed: 3.6, reach: 1.7, every: 0.9, mul: 1.1, tough: 1, tech: 'サモン・ぷにキング' },
  // ソウルシードで 出す 手下に した 雑魚(速さ・届く 長さ・かたさ などは 敵の 種類で 決める)
  pet: { cost: 0, life: 1e9, r: 0.5, speed: 1, reach: 1.4, every: 1, mul: 1, tough: 1, tech: 'ソウルシード' },
  // 連れて いく 亀(攻撃 しない・ついて くる・敵に ねらわれる)
  escort: { cost: 0, life: 1e9, r: 0.6, speed: 1, reach: 0, every: 99, mul: 0, tough: 1.5, tech: 'ソウルシード' },
};

/** 飛ぶ 弾(自分の 技) */
export interface Shot {
  id: number;
  x: number;
  z: number;
  vx: number;
  vz: number;
  r: number;
  life: number;
  mul: number;
  tech: AdvTech;
  /** 敵を つらぬく(当てた 敵は 1回だけ)・見た目(剣の 斬撃) */
  pierce?: number[];
  art?: string;
  /** 当たると はじけて まわりにも(魔法の 玉): はじける 広さ */
  splash?: number;
  /** 近くの 敵を 追いかける(マジックミサイル) */
  home?: boolean;
  /** はじけた まわりの 雑魚を 眠らせる(万象ねむりぷに玉) */
  sleep?: boolean;
  /** 当たった 時の おまけ(ガチャの 弓) */
  onHit?: 'burn' | 'blast' | 'curse' | 'heal' | 'chain' | 'chill';
  /** はじける 時に 炎の 大爆発の 見た目 */
  boom?: boolean;
  /** はじけた 所が 少しの 間 燃える(紅蓮の火球・2026-12-02) */
  ignite?: boolean;
  /** はじける 時に まわりの 敵を 引きこむ(深淵の杖) */
  pull?: boolean;
  /** 追いかける 強さ(ない 時 7)・はじけると 3つに 割れる・少し あとに もう一度 はじける */
  homeK?: number;
  split?: boolean;
  echo?: boolean;
  /** くねくね 進む(蛇行黒閃): 進む 向きの まん中・ふれ はば・速さ・経った 時間 */
  wave?: { dir: number; amp: number; freq: number; t: number; speed: number };
  /** 見た目の 色(杖の 色。ない 時は 属性の 色) */
  color?: number;
}

/** 回復の 場の 形(仲間の スマホへ 送る) */
export interface HealArea { x: number; z: number; r: number; k: number; cross?: boolean }
/** 床に 残る 場(魔法陣 など) */
export interface Field {
  id: number;
  x: number;
  z: number;
  r: number;
  t: number;
  life: number;
  next: number;
  tech: AdvTech;
  /** 何秒 ごとに 当たるか・1回の 強さ(ない 時は ふつうの 場) */
  every?: number;
  mul?: number;
  /** 見た目の 色(ない 時は 属性の 色) */
  color?: number;
  /** 見た目: thunder = 中に 雷が 次々 落ちる・cross = 聖なる 十字・flower = 花の 陣 */
  fx?: 'thunder' | 'cross' | 'flower' | 'sanct' | 'poison' | 'water' | 'ice' | 'blizzard';
  /** 回復する 形: cross = 十字の 上 だけ */
  shape?: 'cross';
  /** 中に いる 自分を 回復(1回に 最大HP の 割合) */
  healK?: number;
  /** 仲間の 場(見た目 だけ。仲間へ 回復を 送らない) */
  remote?: boolean;
}

export type AdvEvent =
  | { kind: 'attack'; id: number }
  /** 強化の 文字(頭の 上に 小さく。2026-11-30 企画者「バフ 何が 起きたか 分からない。ATK↑ みたいに」) */
  | { kind: 'buffText'; texts: string[]; x: number; z: number }
  | { kind: 'allyHit'; ally: number; mob: number; mul: number; web: boolean }
  | { kind: 'solve'; i: number }
  | { kind: 'reviveAlly'; ally: number }
  /** 2026-12-04 オンライン: 自分の いやしの 玉を 仲間が とった(仲間の スマホで 回復) */
  | { kind: 'healAlly'; ally: number; amt: number; /** 回復の 場(サンクチュアリ など): 仲間の スマホで その 場の 上の 手下も 回復 */ area?: HealArea }
  | { kind: 'hit'; target: number; x: number; z: number; dmg: number; crit: boolean; /** 炎の 床などで 少しずつ 減る(画面を ゆらさない) */ dot?: boolean }
  /** 打撃・魔法に 強い / 弱い 敵に 当てた(weak = 弱い ところを ついた) */
  | { kind: 'resist'; x: number; z: number; weak: boolean }
  | { kind: 'die'; id: number; x: number; z: number }
  | { kind: 'open'; x: number; z: number }
  | { kind: 'tech'; slot: number; x: number; z: number; fx: string; dir: number; r: number; len: number; element: string; tx: number; tz: number }
  | { kind: 'status'; target: number; x: number; z: number; effect: string }
  | { kind: 'jab'; style: string; chain: number; x: number; z: number; dir: number; range: number; arc: number; color?: number; weapon?: string; fx?: number }
  | { kind: 'heal'; amount: number; x: number; z: number }
  | { kind: 'itemBuff'; buff: ItemBuff; x: number; z: number }
  | { kind: 'down' }
  /** 2026-12-07 天空の城: 穴に 落ち はじめた・崩れる 床が ゆれた/落ちた/もどった・近道の 扉が 開いた・岩が 当たった */
  | { kind: 'fall'; x: number; z: number }
  | { kind: 'crumb'; cell: number; st: 'shake' | 'drop' | 'back' }
  | { kind: 'shortcut' }
  | { kind: 'trap'; style: 'spike' | 'blade' | 'cage'; x: number; z: number }
  | { kind: 'cage'; i: number; st: 'warn' | 'down' | 'rise' | 'rest' }
  | { kind: 'gate' }
  | { kind: 'rockHit'; x: number; z: number }
  /** 2026-12-15 転がる 岩が 壁に 当たって 砕けた */
  | { kind: 'rockBreak'; x: number; z: number }
  | { kind: 'drop'; drop: Drop }
  | { kind: 'pick'; drop: Drop }
  | { kind: 'full' }
  | { kind: 'clear' }
  | { kind: 'door'; door: number }
  | { kind: 'press'; x: number; z: number }
  | { kind: 'key'; x: number; z: number }
  | { kind: 'boxReset'; x: number; z: number }
  | { kind: 'bossWarn'; move: BossMove; x: number; z: number; dir: number; r: number; time: number; mob?: string; shape?: 'arc' | 'circle' | 'line' | 'ring' | 'ringgap' | 'safe'; arc?: number; w?: number }
  | { kind: 'mobFx'; style: string; x: number; z: number; dir: number; r: number; arc: number; mob?: string }
  | { kind: 'tcombo'; n: number; x: number; z: number }
  | { kind: 'house'; state: 'wait' | 'locked' | 'done'; x: number; z: number }
  | { kind: 'chest'; x: number; z: number }
  | { kind: 'crate'; x: number; z: number; prop: number; broken: boolean }
  | { kind: 'lose' }
  /** 2026-12-04 リンクベリー・ソウルシード: 投げた・食べて 手下に なった(ok)/ ならなかった・オンラインでは できない・手下が 倒れた・出した/もどした/出せない */
  | { kind: 'lure'; x: number; z: number; tx: number; tz: number }
  | { kind: 'tame'; ok: boolean; mob: MobKind; rare: boolean; x: number; z: number; ranch?: boolean }
  | { kind: 'tameNo' }
  | { kind: 'petDown'; x: number; z: number }
  | { kind: 'petLv'; lv: number }
  | { kind: 'ranchFull' }
  | { kind: 'bossRage'; id: number; x: number; z: number }
  | { kind: 'soul'; fx: 'out' | 'back' | 'none' | 'down'; x: number; z: number }
  /** 2026-12-13 ワールド3 の 亀: 話す・送り届けた・やられた */
  | { kind: 'turtle'; what: 'talk' | 'saved' | 'dead' }
  | { kind: 'maouTalk'; id: number };

/**
 * しかけ(2026-11-24 企画者「ギミックと 敵を どんどん 倒して いく」)。部屋 i の しかけを 解くと 扉 i(部屋 i → i+1)が ひらく。
 * kill = 部屋の 敵を 全部 倒す・switch = スイッチを ふむ・box = 箱を おして スイッチに のせる・key = 鍵を ひろって 扉に さわる・none = さいしょから ひらいている
 */
export type PuzzleKind = 'none' | 'kill' | 'switch' | 'box' | 'key' | 'bell' | 'fountain';
export interface Puzzle {
  room: number;
  kind: PuzzleKind;
  solved: boolean;
  /** スイッチ(switch・box) */
  plate?: { x: number; z: number; pressed: boolean };
  /** 押す 箱(box)。sx・sz = はじめの 場所(はまったら もどす) */
  box?: { x: number; z: number; sx: number; sz: number; stuck: number };
  /** 鍵(key) */
  key?: { x: number; z: number; taken: boolean };
  /** 鐘(bell・ワールド2): 全部 鳴らすと ひらく */
  bells?: { x: number; z: number; rung: boolean }[];
  /** 噴水の 元栓(fountain・ワールド2): 止めると 水の かべが 消える */
  valve?: { x: number; z: number; on: boolean };
  /** 扉は ないが 敵は 多い 部屋(2026-12-03 企画者「ドアが ある 方が 正解とは かぎらない」→ 正解の 道の 扉を へらした。敵の 数は 前の まま) */
  many?: boolean;
  /** わき道の 扉(room = つながる 一本道の 部屋。その 部屋の 敵を 全部 倒すと ひらく) */
  side?: boolean;
}

/** こわせる 木箱(2026-11-26 企画者「木箱は 壊れて アイテムが 出る」)。prop = floor.props の 番号 */
export interface Crate {
  cx: number;
  cy: number;
  hp: number;
  prop: number;
  /** あと 何回 たたくと こわれるか(ワールド2 の 木・花だん。強さに 関係なく 回数で こわれる) */
  hits?: number;
}
/** 2026-12-02 企画者「木と 花壇 壊せる ように。木は 3回 攻撃。敵の 攻撃でも 壊れる。ボスは 1発」→ 花だんは 2回【仮】・ベンチは こわれない */
// 2026-12-02 企画者「ベンチも 壊せる ように」→ 2回【仮】
export const FIELD_HITS: Partial<Record<string, number>> = { tree: 3, flower: 2, bench: 2 };

/** 2026-12-07 天空の城: 転がる 岩 */
export interface Rock {
  id: number;
  lane: number;
  x: number;
  z: number;
  vx: number;
  vz: number;
  /** 転がった 長さ */
  d: number;
  /** 2026-12-15 穴に 落ち はじめた 時刻(落ちて いる 間は 当たらない) */
  drop?: number;
}
export interface AdvState {
  /** 2026-12-15 ワールド5: ロウソク台(近づくと 火が つく → 部屋 ぜんたいが 明るい)。lx・lz・lr = 明るく なる まん中と 広さ */
  candles?: Candle[];
  /** 2026-12-15 ワールド5: 部屋の 中の 穴は マグマ(落ちない・上に いると ダメージ)。マスの 番号 */
  lava?: number[];
  /** マグマの つぎの ダメージの 時刻 */
  lavaNext?: number;
  /** 2026-12-17 恐竜の 炎の 床(のこる 火)・最後の 力で せまる マグマ(部屋の 外がわ。in = 外から 何まで) */
  fires?: { x: number; z: number; r: number; until: number; next: number; fx: number }[];
  lavaEdge?: { x0: number; x1: number; z0: number; z1: number; in: number; max: number };
  /** 2026-12-07 天空の城: 穴に 落ちて いる(t = 落ち はじめた 時刻) */
  fall?: { t: number; x: number; z: number } | null;
  /** 崩れる 床: ゆれ はじめた 時刻・落ちた 時刻(マスの 番号 → 時刻) */
  crumbAt?: Record<number, number>;
  crumbDown?: Record<number, number>;
  /** 転がる 岩・次に 転がる 時刻(通り道ごと) */
  rocks?: Rock[];
  rockNext?: number[];
  /** 近道の 扉を 開けた */
  shortcutOpen?: boolean;
  /** 2026-12-18 ワールド5: 罠(トゲ・刃・檻)・鉄格子の 扉(レバーで 開く)。trapHit = 罠ごとに 最後に 当たった 回(トゲ)・時刻(刃) */
  w5Traps?: Trap[];
  gate?: Gate | null;
  gateOpen?: boolean;
  trapHit?: Record<number, number>;
  /** 檻の 今(罠の 番号 → idle 待つ・warn ゆれる・down 落ちた・rise 上がる。t = その 時刻・caught = とじこめた) */
  cages?: Record<number, { st: 'warn' | 'down' | 'rise' | 'rest'; t: number; caught?: boolean }>;
  /** ふっとび(天空の城: 敵の 攻撃・岩。穴へ 落ちる ことが ある) */
  shove?: { vx: number; vz: number; until: number } | null;
  /** 敵の 炎の 魔法の 場所(PIXIE・2026-12-02)。at = 燃え始める・until = 消える */
  mobFires?: { id: number; x: number; z: number; r: number; at: number; until: number; next: number; from: Actor; lit?: boolean; bolt?: boolean }[];
  floor: Floor;
  /** モンスター部屋(2026-11-27 企画者): idle → 入ると wait(10秒) → locked(とじこめ・敵が いっぱい) → done(全部 倒す か 1分) */
  house: { state: 'idle' | 'wait' | 'locked' | 'done'; t: number } | null;
  /** 宝箱(2026-12-03 企画者「ステージ 10個 回って 1つ だけ 出る ぐらい」・わき道の 部屋の 壁ぎわ)。cx・cy = マス */
  chest?: { x: number; z: number; cx: number; cy: number; open: boolean } | null;
  crates: Crate[];
  /** 部屋ごとの しかけ(puzzles[i] で 扉 i が ひらく) */
  puzzles: Puzzle[];
  /** 持っている 鍵の 数 */
  keys: number;
  rng: Rng;
  t: number;
  player: Actor;
  /** 0 = 自分。モブは 1 から */
  mobs: Actor[];
  /** モブが いる 部屋(mobRoom[i] = mobs[i] の 部屋) */
  mobRoom: number[];
  tech: number;
  /** スピード(ステータス)。通常攻撃の 速さ */
  spd?: number;
  exitOpen: boolean;
  /** 今の 階(1〜) */
  floorNo: number;
  result: 'play' | 'clear' | 'lose';
  kills: number;
  /** 街・アジト・装備屋(戦わない 場所)と 近づくと ボタンが 出る 場所 */
  place?: PlaceKind;
  spots?: PlaceSpot[];
  /** 潮の壁(SHELLZ): 前に 立てた 水の 柱(当たると 消える) */
  tideWall?: { x: number; z: number; r: number; until: number; mul: number; tech: AdvTech } | null;
  /** 攻撃の 速さ アップ(電気のリズム): 待ち時間に かける 数 */
  aspdUntil?: number;
  aspd?: number;
  /** VYBE: スライドショットの 向き(左右 交互) */
  slideSide?: number;
  /** RIOT の 強み: HP 半分 以下で 怒り(攻撃 アップ)・今 怒って いるか */
  rage?: boolean;
  rageOn?: boolean;
  /** 全部の 武器を 持てる(クラウニー): 持った 武器で 通常攻撃が 変わる・進化の 段階 */
  anyWeapon?: boolean;
  jabForm?: number;
  /** 倒した 敵で もらった 経験値・コイン(この 階) */
  earnExp?: number;
  /** 2026-12-03 オンライン: 仲間の スマホ(敵を 動かさない) */
  netGuest?: boolean;
  /** オンライン: ワープに のっても まだ 次へ 行かない(みんなを 待つ) */
  netWait?: boolean;
  /** いま ワープの 上に いる */
  atExit?: boolean;
  /** オンライン(ホスト): 仲間の 場所(敵が ねらう) */
  allies?: Actor[];
  /** オンライン: いっしょに 行った 人数(ごほうびを 割る) */
  party?: number;
  /** オンライン: 仲間が 1人でも 立って いる(倒れても 60秒を 数えない) */
  teamUp?: boolean;
  earnCoins?: number;
  /** 2026-12-13 ワールド3 の 亀の できごと(1回 だけ): 待つ → 話す → ついて くる / 戦う → 送り届けた / やられた */
  turtle?: { state: 'wait' | 'talk' | 'follow' | 'fight' | 'saved' | 'dead'; id: number };
  events: AdvEvent[];
  techs: (AdvTech | null)[];
  techCd: number[];
  /** 今 使っている 技の 場所 */
  techSlot: number;
  bag: AdvItem[];
  /** 持ち物の 枠(無い = 20。課金で 増やす【未確定】) */
  bagMax?: number;
  /** 回復の 物を 次に 使える 時刻 */
  useCdUntil?: number;
  /** すぐ 使う 枠 2つ(消費アイテムの 種類。無い = 木の実・なし) */
  quick?: (UseKind | null)[];
  /** その ロールの ガチャ だけの 武器(装備 できる) */
  gachaOk?: string[];
  /** 強く なる アイテムの 効く 時間(いつまで) */
  itemBuff?: Partial<Record<ItemBuff, number>>;
  /**
   * 倒れた 時刻(2026-12-01 企画者「死んだ 時は あきらめる・復活(有料ジェム)・よみがえりの葉 の 選択肢。死んだ 後も 仲間の 戦い 見たい。
   * 仲間が 全員 死んで 60秒後に 自動的に ワールドに 戻す」)。この 間 ゲームは 進む。起きると なし
   */
  downAt?: number;
  /** あきらめる と えらんだ(すぐ 負け) */
  giveUp?: boolean;
  gear: Partial<Record<GearSlot, AdvItem & { kind: 'gear' }>>;
  /** 弓矢: 鷹の目の 間(ふつうの 矢が つらぬく) */
  hawkUntil?: number;
  /** 弓矢: 矢の 雨(のこりの 回数) */
  rain?: { x: number; z: number; r: number; next: number; left: number; mul: number; tech: AdvTech; zap?: boolean } | null;
  /** 魔法使い: 少し あとに 起きる 爆発(メテオ・時限ボム・終端狙撃陣) */
  blasts?: { at: number; x: number; z: number; r: number; mul: number; tech: AdvTech; fx: string; stun?: number }[];
  /** 魔法使い: 続けて 撃つ 魔法の 玉(照準ライン) */
  orbQ?: { next: number; left: number; mul: number; tech: AdvTech } | null;
  /** 王者の爪(RIOT): 続けて 放つ 炎の 斬撃 */
  clawQ?: { next: number; left: number; mul: number; tech: AdvTech; n: number; fist?: boolean } | null;
  /** 魔法使い: 魔力解放の 間(技の 待ち時間が 短い・玉が 大きい) */
  manaUntil?: number;
  /** 僧侶: 回復の 玉(近くの 仲間を 追いかけて 回復。ひとりの 時は 自分) */
  healOrbs?: { id: number; x: number; z: number; vx: number; vz: number; amt: number; t: number; mode?: 'self' | 'float'; tx?: number; tz?: number; big?: boolean; to?: number; /** オンラインの 仲間へ 向かう(仲間の id) */ toAlly?: number }[];
  /** ネクロマンサー: 呼び出した 手下(ちびぷに・王さま ぷに) */
  /** ネクロマンサーの 影の 手下(2026-11-30 企画者「体力を 使って 召喚」): 種類・体力(呼ぶ 時に 使った 自分の 体力) */
  minions?: Minion[];
  /** 2026-12-04 投げた リンクベリー(t = 投げてからの 秒・fly 秒で 着く・eater = 食べに 来た 敵・eatT = 食べた 秒) */
  lures?: { id: number; sx: number; sz: number; x: number; z: number; t: number; fly: number; eater?: number; eatT: number; done?: boolean }[];
  /** 手下に した 雑魚(ソウルシードで 出す。保存は 街の 記録)・レアか・今の 体力(この ステージ だけ)・倒れた(次の ステージまで 出せない) */
  petKind?: MobKind;
  petRare?: boolean;
  petHp?: number;
  petDead?: boolean;
  /** 手下の レベル・経験値(2026-12-04 企画者「モンスターも レベル 上がる ように」) */
  petLv?: number;
  petExp?: number;
  /** 牧場の 手下(3体まで。街で 牧場に 見せる・いっぱいか 調べる。保存は 街の 記録) */
  ranch?: { kind: MobKind; rare?: boolean; lv?: number }[];
  /** 海底の 商人の 露店(2026-12-04) */
  stall?: { x: number; z: number };
  /** 確認用: どの ステージでも リンクベリーが 落ちる */
  devLink?: boolean;
  /** 僧侶: まわりを 回る 光の 玉(上位の 杖の 3段め) */
  orbits?: { until: number; n: number; r: number; mul: number; hit: Record<number, number>; color?: number } | null;
  /** 僧侶: 花嵐のゆりかごの 間(通常攻撃 強化) */
  cradleUntil?: number;
  /** 僧侶: リザレクションの 加護(倒れても 1回 起き上がる) */
  reviveUntil?: number;
  /** 弓矢: しかけた 罠(ふまれる まで 残る・ボス 以外を 止める) */
  traps?: { id: number; x: number; z: number; r: number; until: number }[];
  /** 攻撃を うけない(見切りの影の 移動 中) */
  dodgeUntil?: number;
  /** 弓矢: 後ろへ すべる(影すべり) */
  slide?: { vx: number; vz: number; until: number } | null;
  /** 闇の 武器の HP を すう 量の たまり(1 未満の はした) */
  drainAcc?: number;
  /** 黒影刃の 影(のこりの 敵) */
  shadows?: { next: number; ids: number[]; mul: number; n: number } | null;
  /** ネオンレイピアの 3段めの 突き(のこりの 回数) */
  thrusts?: { next: number; left: number; mul: number; len: number } | null;
  /** 擬人化RPG: このロールの 武器(弱い 順)。ある 時だけ 武器も 落ちる */
  weapons?: string[];
  drops: Drop[];
  seq: number;
  shots: Shot[];
  /** 敵の 弾 */
  mobShots: MobShot[];
  fields: Field[];
  /** 自分の 守り・強化(時刻) */
  shieldUntil: number;
  /** 守りの 技で 減らす 割合(ない 時は ふつう) */
  shieldCut?: number;
  /** GRIT: パンチ系の 技は 1発ずつ 遅いけど 大きい 拳で 強い・今 出して いる 技が パンチ系か */
  heavyFist?: boolean;
  punchNow?: boolean;
  atkUpUntil: number;
  /** とっしん 中(当てた モブは 1回だけ) */
  /** cut = 走り終わりに 斬る(瞬歩斬り。走っている 間は 当てない) */
  dash: { until: number; hit: number[]; mul: number; speed: number; jab?: boolean; cut?: boolean; knock?: number } | null;
  /** とびおりる 技の おちる ところ(ため の 間に 近づく) */
  jumpTo: { x: number; z: number; sx: number; sz: number } | null;
  /** 今の 技を ねらって うったか */
  aimed: boolean;
  /** 連続で 打つ 技(のこりの 回数・次の 時刻) */
  combo: { left: number; next: number; mul: number; finale?: number; at?: { x: number; z: number }; step?: number; ring?: number; every?: number; lariat?: boolean } | null;
  /** GRIT の ラリアット: 回って いる 間(見た目) */
  spinUntil?: number;
  /**
   * 拳闘士の 技コンボ(2026-11-28 企画者「バンクの 拳闘士は コンボ とか ほしい。1発 1発 重いの。スキルで」):
   * 技が 当たった あと すぐ 次の 技を 出せる(技の もどりを 打ち消す)。続けるほど ダメージが 上がる
   */
  brawler?: boolean;
  tcombo?: { n: number; until: number };
  /** ためた 量(0〜1。ためる 技を 出した とき) */
  charge?: number;
  /** 千雷一刀: 順番に 落ちる 雷(のこりの 場所・次の 時刻) */
  storm?: { left: { id: number; x: number; z: number }[]; next: number; mul: number; tech: AdvTech } | null;
  /** 闘魂チャージ(擬人化 拳闘士): 通常攻撃 3段めで 衝撃波(時刻) */
  fistShockUntil?: number;
  /** 剣気解放(擬人化 剣士): ふつうの 攻撃で 斬撃が 飛ぶ(時刻) */
  swordWaveUntil?: number;
  /** 擬人化RPG: 構えて 反撃(時刻)・速さ アップ(時刻と 倍) */
  counterUntil?: number;
  hasteUntil?: number;
  haste?: number;
  /** 育ち方の 型(自由ポイントで 決まる) */
  growType: string | null;
  /** 通常攻撃の 種類(種族で 決まる)・続け打ちの 段 */
  jab: string;
  /** 通常攻撃の 届く 長さ・広さを 変える(擬人化RPG の 試作: ロールと 進化で 決める。なければ 種族の ふつう) */
  jabReach?: { range: number; arc: number };
  /** 武器なしの 通常攻撃の 範囲(ロールと 進化)。武器と ランクで 広がる(applyGear) */
  jabBase?: { range: number; arc: number };
  chain: number;
  lastAtk: number;
  /** 装備の 前の 数字(装備で 足す 元) */
  base: { atk: number; tough: number; maxHp: number };
}

export interface AdvInput {
  /** スティック(画面の 向きで 回した あと。長さ 0〜1) */
  mx: number;
  mz: number;
  attack: boolean;
  /** 押した 技(0〜3)。null = なし */
  tech?: number | null;
  /** 技を うつ 向き(長押しで ねらった 向き。null = いちばん 近い 敵へ。2026-11-07 企画者) */
  techDir?: number | null;
  /** 技ボタンを 押して いた 秒(ためる 技。2026-11-28 企画者「ためて 放つ 一撃」) */
  techHold?: number;
}

function actor(id: number, x: number, z: number): Actor {
  return { id, x, z, vx: 0, vz: 0, face: 0, hp: 1, maxHp: 1, atk: 1, tough: 0, speed: 1, act: 'free', actT: 0, struck: false, coolUntil: 0, awake: false };
}

/** 新しい 階。stats: 自分の MONZ の ステータス・level: 階(1〜10。敵の 種類と 強さ) */
/** 種族の 通常攻撃(MOFU ムチ・PUNI 水の玉・ZIPP 電撃ダッシュ・KLAK はさむ・ほかは パンチや 爪) */
export const jabStyleOf = (species: string): string => ({ mofu: 'whip', puni: 'shot', zipp: 'dash', klak: 'snap' } as Record<string, string>)[species] ?? 'punch';
const WATER_JAB: AdvTech = { id: 'punch', kind: 'jab', power: 7, cooldown: 0, element: '水', effect: 'なし', strength: '弱' };

/** 部屋ごとの しかけを 決める(はじまりの 部屋は none・さいごの 部屋は ワープ)。kill・switch・box・key を 1つずつは 入れる */
/** ワールド2 か(ステージ 11〜20。2026-12-02 企画者「ワールド2 は 開放的な マップ・ギミックも 全く ちがう」) */
export const isField = (stage: number): boolean => stage > ALLEY_TOP && stage <= ALLEY_TOP * 2;
/** 2026-12-07 ワールド4「天空の城」(ステージ 31〜40) */
export const isCastle = (stage: number): boolean => stage > ALLEY_TOP * 3 && stage <= ALLEY_TOP * 5;
/** 2026-12-15 ワールド5(闇の 魔王の城・ステージ 41〜50)。部屋の 作り方は 天空の城と 同じ(城)で 暗い */
export const isDark = (stage: number): boolean => stage > ALLEY_TOP * 4 && stage <= ALLEY_TOP * 5;

/** 部屋の 中の 歩ける マス(置き物の 上は さける) */
function freeSpot(f: Floor, r: Room, rng: Rng, pad = 1): { x: number; z: number } {
  for (let t = 0; t < 40; t++) {
    const cx = r.x + pad + Math.floor(rng() * Math.max(1, r.w - pad * 2));
    const cy = r.y + pad + Math.floor(rng() * Math.max(1, r.h - pad * 2));
    if (f.tiles[cy * f.w + cx] === FLOOR) return cellToWorld(cx, cy);
  }
  // 見つからない 時は まん中に 近い 床(天空の 城は 部屋の まん中が 穴の ことが ある)
  const mx = r.x + Math.floor(r.w / 2);
  const my = r.y + Math.floor(r.h / 2);
  let best: [number, number] | null = null;
  for (let y = r.y; y < r.y + r.h; y++)
    for (let x = r.x; x < r.x + r.w; x++)
      if (f.tiles[y * f.w + x] === FLOOR && (!best || Math.abs(x - mx) + Math.abs(y - my) < Math.abs(best[0] - mx) + Math.abs(best[1] - my))) best = [x, y];
  return best ? cellToWorld(best[0], best[1]) : cellToWorld(mx, my);
}

/**
 * ワールド2 の しかけ(2026-12-02 企画者「鐘を 鳴らす・噴水の 水を 止めると 進める」)。
 * 2026-12-02 企画者「ワールド1 に あった 鍵を とって 開く ギミックも。鍵は ドアの 近く じゃなく 離れた 場所」
 * → ゾーン 0〜3 の 門に 鐘・噴水・敵を 倒す・鍵 を 1つずつ(順は ばらばら)【仮】
 */
function makeFieldPuzzles(f: Floor, rng: Rng, boss = false): Puzzle[] {
  // ボスの ステージ(15・20): さいごの 門は ボスを 倒すと ひらく(ほかの 3つは 鐘・噴水・鍵)
  // 2026-12-02 企画者「ギミックは こんなに 頻繁に なくて 良い。もっと 戦闘を 楽しみたい」→ しかけは 1つだけ(鐘・噴水・鍵の どれか)・のこりは 敵を 倒す 門
  // 2026-12-02 企画者「仕掛けは 1つ じゃなくても 良い。ステージに 1から 3で ランダム」→ 1〜3つ(鐘・噴水・鍵から ちがう 物)・のこりは 敵を 倒す
  const pool = (['bell', 'fountain', 'key'] as PuzzleKind[]).sort(() => rng() - 0.5);
  const slots = f.doors.length - (boss ? 1 : 0);
  const n = 1 + Math.floor(rng() * 3);
  // 2026-12-03 企画者「ドアが ある 方が 正解とは かぎらない」→ 敵を 倒す 門は 2つ だけ・のこりは 門なし(敵の 数は 前の まま many)【仮】
  const kinds: PuzzleKind[] = [...pool.slice(0, n), ...Array.from({ length: slots - n }, (_, k) => (k < 2 ? 'kill' : 'many') as PuzzleKind)];
  for (let i = kinds.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [kinds[i], kinds[j]] = [kinds[j], kinds[i]];
  }
  if (boss) kinds.push('kill');
  const list: PuzzleKind[] = kinds.slice(0, f.doors.length);
  return list.map((k0, room) => {
    const r = f.rooms[room];
    const kind = (k0 as string) === 'many' ? 'none' : k0;
    const z: Puzzle = { room, kind, solved: kind === 'none', ...((k0 as string) === 'many' ? { many: true } : {}) };
    if (kind === 'bell') {
      // 鐘 3つ(ゾーンの 上・まん中・下に ちらす)
      z.bells = [0, 1, 2].map((k) => {
        const part = { ...r, y: r.y + Math.floor((r.h * k) / 3), h: Math.floor(r.h / 3) };
        return { ...freeSpot(f, part, rng, 1), rung: false };
      });
    }
    if (kind === 'fountain') z.valve = { ...freeSpot(f, r, rng, 2), on: true };
    if (kind === 'key') {
      // 鍵は 門から いちばん 遠い 所(ゾーンの はんたいの はし)
      const d = f.doors[room];
      let best = freeSpot(f, r, rng, 1);
      for (let t = 0; t < 30; t++) {
        const c = freeSpot(f, r, rng, 1);
        if (Math.hypot(c.x - d.x, c.z - d.z) > Math.hypot(best.x - d.x, best.z - d.z)) best = c;
      }
      z.key = { ...best, taken: false };
    }
    if (!z.solved) setDoor(f, room, true);
    return z;
  });
}

function makePuzzles(f: Floor, rng: Rng, boss: boolean, castle = false): Puzzle[] {
  const n = f.doors.length;
  // 2026-11-24 企画者「部屋の ギミックは そんな いらない」→ しかけ(スイッチ・箱・鍵)は 1階に 1つ。ほかは 敵を 倒す 部屋と ひらいた 部屋【仮】
  // ボスの 階は ワープの 前の 部屋が ボスの 部屋(倒すまで 扉が ひらかない)
  const m = boss ? n - 2 : n - 1;
  const kinds: PuzzleKind[] = [(['switch', 'box', 'key'] as PuzzleKind[])[Math.floor(rng() * 3)]];
  // 2026-12-07 天空の城: スイッチ・箱・鍵は なし(しかけは 穴・橋・崩れる 床・岩・近道)。敵を 倒す 扉【仮】
  if (castle) kinds[0] = 'kill';
  // 2026-12-03 企画者「ギミックの ドアが ある 方 進んで いれば ワープに 行けちゃう。ドアが ある 方が 正解とは かぎらない 方が いい」→ 正解の 道の 扉を へらす:
  // 敵を 倒す 扉は 1つ だけ(前は 3つ)。のこりの 敵の 多い 部屋は 扉なし(many)【仮】
  while (kinds.length < m) kinds.push(kinds.length === 1 ? 'kill' : kinds.length % 2 ? 'many' as PuzzleKind : 'none');
  for (let i = kinds.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [kinds[i], kinds[j]] = [kinds[j], kinds[i]];
  }
  const list: PuzzleKind[] = ['none', ...kinds.slice(0, m), ...(boss ? (['kill'] as PuzzleKind[]) : [])];
  return list.map((k0, room) => {
    const r = f.rooms[room];
    const kind = (k0 as string) === 'many' ? 'none' : k0;
    const z: Puzzle = { room, kind, solved: kind === 'none', ...((k0 as string) === 'many' ? { many: true } : {}) };
    const at = (cx: number, cy: number) => cellToWorld(cx, cy);
    const rnd = () => at(r.x + 1 + Math.floor(rng() * (r.w - 2)), r.y + 1 + Math.floor(rng() * (r.h - 2)));
    if (kind === 'switch') z.plate = { ...rnd(), pressed: false };
    if (kind === 'key') z.key = { ...rnd(), taken: false };
    if (kind === 'box') {
      // 箱と スイッチは 同じ 行(横に おすだけ)。箱の うしろに 1マス あける
      const cy = r.y + Math.floor(r.h / 2);
      const left = rng() < 0.5;
      const bx = left ? r.x + 2 : r.x + r.w - 3;
      const px = left ? r.x + r.w - 2 : r.x + 1;
      const b = at(bx, cy);
      z.box = { x: b.x, z: b.z, sx: b.x, sz: b.z, stuck: 0 };
      z.plate = { ...at(px, cy), pressed: false };
    }
    if (!z.solved) setDoor(f, room, true);
    return z;
  });
}

/**
 * わき道の 扉(2026-12-03 企画者「わき道にも ドアが あったり しよう」)。半分の わき道【仮】(モンスター部屋・はじまりの 部屋・ボスの 部屋 から の 道は なし)。
 * つながる 部屋の 敵を 全部 倒すと ひらく(その 部屋の 正解の 扉と いっしょに ひらく ことも ある)。扉の 番号は 一本道の 扉の あと
 */
// 2026-12-03 企画者「ドア 多すぎる から 半分 までは いかなくても 今の 2/3 ぐらい」→ 0.5 → 0.33【仮】
export const SIDE_DOOR_RATE = 0.33;
function sideDoors(f: Floor, puzzles: Puzzle[], seed: number, bossRoom: number, gated = -1): void {
  const rng = mulberry32((seed ^ 0x3c6ef372) >>> 0);
  const cand = f.sides.filter((sd, k) => !(k === gated || sd.house || sd.from === 0 || sd.from === f.rooms.length - 1 || sd.from === bossRoom || sd.door.length < 2));
  const pick = cand.filter(() => rng() < SIDE_DOOR_RATE);
  // 2026-12-03 企画者「ドアが ない 方が 正解の 道の 場合も ほしい」→ 正解の 道に 扉が ない 部屋の わき道に 扉を、できる 階では かならず 1つ
  // (数は ふやさない: ほかの わき道の 扉と 入れかえ)
  const openMain = (sd: SideRoom) => !!puzzles[sd.from]?.solved;
  const pool = cand.filter(openMain);
  if (pool.length && !pick.some(openMain)) {
    const other = pick.findIndex((sd) => !openMain(sd));
    if (other >= 0) pick.splice(other, 1);
    pick.push(pool[Math.floor(rng() * pool.length)]);
  }
  for (const sd of pick) {
    const xs = sd.door.map((c) => c % f.w);
    const ys = sd.door.map((c) => Math.floor(c / f.w));
    const horiz = ys[0] !== ys[1];
    const x = ((Math.min(...xs) + Math.max(...xs) + 1) / 2) * CELL;
    const z = ((Math.min(...ys) + Math.max(...ys) + 1) / 2) * CELL;
    f.doors.push({ cells: [...sd.door], x, z, horiz });
    puzzles.push({ room: sd.from, kind: 'kill', solved: false, side: true });
    setDoor(f, f.doors.length - 1, true);
  }
}

/**
 * 宝箱を 置く(2026-12-03 企画者「宝箱を 作る。ステージ 10個 回って 1つ だけ 出る ぐらいの 確率。端っこの エリアの 壁ぎわ」)。
 * 10% の 階に 1つ【仮】。わき道の 部屋(モンスター部屋 以外)の 北の 壁ぎわ(なければ 横の 壁ぎわ)。べつの 乱数(部屋・敵は 変わらない)
 */
export const CHEST_RATE = 0.1;
function placeChest(f: Floor, seed: number, force = -1): AdvState['chest'] {
  const rng = mulberry32((seed ^ 0x7f4a7c15) >>> 0);
  // 2026-12-18 ワールド5: 鉄格子の わき道には かならず 宝箱
  if (rng() >= CHEST_RATE && force < 0) return null;
  const sides = force >= 0 ? [f.sides[force]] : f.sides.filter((sd) => !sd.house);
  if (!sides.length) return null;
  const sd = sides[Math.floor(rng() * sides.length)];
  const r = sd.room;
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= f.w || y >= f.h ? WALL : f.tiles[y * f.w + x]);
  // 壁ぎわ(外がわが 壁)で まわりに 置き物の ない 床
  const ok = (x: number, y: number, ox: number, oy: number) => at(x, y) === FLOOR && at(x + ox, y + oy) === WALL && at(x - 1, y) !== PROP && at(x + 1, y) !== PROP && at(x, y + 1) !== PROP && at(x, y - 1) !== PROP;
  const north: [number, number][] = [];
  const side: [number, number][] = [];
  for (let x = r.x + 1; x < r.x + r.w - 1; x++) if (ok(x, r.y, 0, -1)) north.push([x, r.y]);
  for (let y = r.y + 1; y < r.y + r.h - 1; y++) {
    if (ok(r.x, y, -1, 0)) side.push([r.x, y]);
    if (ok(r.x + r.w - 1, y, 1, 0)) side.push([r.x + r.w - 1, y]);
  }
  const list = north.length ? north : side;
  if (!list.length) return null;
  const [cx, cy] = list[Math.floor(rng() * list.length)];
  f.tiles[cy * f.w + cx] = PROP;
  const w = cellToWorld(cx, cy);
  return { x: w.x, z: w.z, cx, cy, open: false };
}
/** 宝箱を あける(そばに 来ると)。中身は その ステージで 敵が 落とす 装備(武器・頭・体・お守り)から 1つ【仮】 */
function openChest(s: AdvState): void {
  const c = s.chest;
  const p = s.player;
  if (!c || c.open || p.act === 'dead' || Math.hypot(p.x - c.x, p.z - c.z) > CELL * 0.5 + ADV.pickR) return;
  c.open = true;
  s.events.push({ kind: 'chest', x: c.x, z: c.z });
  // ランクは 雑魚が 落とす 時の 割合(ステージで しぼる)
  const rank = rollGearRank(s, ADV.drop.table.mob.map((v) => (v * 100) / ADV.drop.table.mob.reduce((a, b) => a + b, 0))) ?? 'D';
  // 宝箱の 手前(部屋の 内がわ)に 出す
  const r = s.floor.sides.find((sd) => c.cx >= sd.room.x && c.cx < sd.room.x + sd.room.w && c.cy >= sd.room.y && c.cy < sd.room.y + sd.room.h)?.room;
  const mx = r ? (r.x + r.w / 2) * CELL : p.x;
  const mz = r ? (r.y + r.h / 2) * CELL : p.z;
  const d = Math.hypot(mx - c.x, mz - c.z) || 1;
  putDrop(s, c.x + ((mx - c.x) / d) * 1.4, c.z + ((mz - c.z) / d) * 1.4, gearItem(s, rank));
  // みんなで 遊ぶ 時: 中身は みんなに 見える(だれかが 拾うと なくなる)
  if ((s.party ?? 1) > 1) s.drops[s.drops.length - 1].share = true;
}
/** ほかの 人が 宝箱を あけた(中身は あけた 人から 落とし物として 届く) */
export function netChest(s: AdvState): void {
  const c = s.chest;
  if (!c || c.open) return;
  c.open = true;
  s.events.push({ kind: 'chest', x: c.x, z: c.z });
}

/** わき道の 部屋の モブの 部屋番号(-100, -101, …)・モンスター部屋で 出た モブ(-50) */
const SIDE_ROOM = -100;
const HOUSE_ROOM = -50;

/** 街・アジト・装備屋を 歩く(戦わない。2026-11-30 企画者) */
export function newPlace(kind: PlaceKind, stats: StatBlock, level = 1, species = 'bunk'): AdvState {
  return toPlace(newAdventure(1, stats, level, [], null, species), kind);
}
/** 冒険の 状態を 街・アジト・装備屋に する(持ち物・装備・技は そのまま) */
export function toPlace(s: AdvState, kind: PlaceKind, opts: { ranch?: boolean; rumor?: boolean } = {}): AdvState {
  const { floor, spots } = placeFloor(kind, opts);
  s.floor = floor;
  s.place = kind;
  s.spots = spots;
  s.mobs = [];
  s.mobRoom = [];
  s.puzzles = [];
  s.crates = [];
  s.house = null;
  s.chest = null;
  s.exitOpen = false;
  s.player.x = floor.start.x;
  s.player.z = floor.start.z;
  s.player.face = -Math.PI / 2;
  return s;
}
/** いちばん 近い ボタンの 場所(はなれて いれば null) */
export function nearSpot(s: AdvState): PlaceSpot | null {
  let best: PlaceSpot | null = null;
  let bd = 99;
  for (const sp of s.spots ?? []) {
    const d = Math.hypot(sp.x - s.player.x, sp.z - s.player.z);
    if (d < sp.r && d < bd) (bd = d), (best = sp);
  }
  return best;
}

/**
 * 2026-12-03 企画者「複数人で やる 時は 敵の HP と 数を 増やそう。例えば 2人の とき 数と HP 1.3倍。仮なので バランス 考えて」【仮】
 * 人数 → 雑魚の 数と HP の 倍率。ボスは 1体の ままなので HP だけ 多めに(みんなの 攻撃が 1体に 集まる ため)
 */
export const PARTY_MOB: Record<number, number> = { 1: 1, 2: 1.3, 3: 1.6, 4: 1.9 };
export const PARTY_BOSS_HP: Record<number, number> = { 1: 1, 2: 1.5, 3: 2, 4: 2.5 };
export function newAdventure(seed: number, stats: StatBlock, level = 1, techs: (AdvTech | null)[] = [], growType: string | null = null, species = 'bunk', party = 1, opts: { turtle?: boolean } = {}): AdvState {
  const pm = PARTY_MOB[party] ?? 1;
  const field = isField(level);
  const castle = isCastle(level);
  // 2026-12-02 企画者「ボスまで 早すぎた。その ステージ すぐ クリア できちゃう から、クリアまで 倍 ぐらいの 長さ」→ ワールド2 の 原っぱを 倍(5 → 10 ゾーン)
  // 2026-12-02 企画者「ワールド1 も 少しだけ 長く」→ 部屋 7 → 8
  const floor = field ? generateField(seed, 10) : castle ? generateCastle(level, !!BOSS_AT[level]) : generateFloor(seed, { level, rooms: 8 });
  // 天空の城は 敵の 場所も いつも 同じ(2026-12-07 企画者「ステージごとに 決まった 形」)。遊ぶ 間の 運は ふつうの 種
  const rng = mulberry32((castle ? castleSeed(level) : seed) ^ 0x9e3779b9);
  // レアモンスターは 別の 乱数(今までの 部屋や 敵の ならびを 変えない)
  const rareRng = mulberry32(seed ^ 0x5bd1e995);
  const P = ADV.player;
  const p = actor(0, floor.start.x, floor.start.z);
  p.maxHp = p.hp = Math.round(P.hp + stats.hp * P.hpPer);
  p.atk = P.atk + stats.power * P.atkPer;
  p.tough = stats.tough;
  // 2026-12-03 企画者「スピード 35 なのに 移動 早すぎ。バランス みて」→ スピードで 速く なる 分を 小さく(35 で +25% → +10%)・上限 +40%【仮】
  p.speed = P.speed * (1 + Math.min(P.speedMax, Math.max(0, stats.speed) * P.speedPer));
  const mobs: Actor[] = [];
  const mobRoom: number[] = [];
  const boss = BOSS_AT[level];
  const bossRoom = floor.rooms.length - 2;
  const puzzles = field ? makeFieldPuzzles(floor, rng, !!boss) : makePuzzles(floor, rng, !!boss, castle);
  let forceKind: MobKind | null = null;
  const addMob = (r: Room, room: number) => {
    const c = field || castle ? freeSpot(floor, r, rng, field ? 2 : 1) : cellToWorld(r.x + 1 + Math.floor(rng() * (r.w - 2)), r.y + 1 + Math.floor(rng() * (r.h - 2)));
    const m = actor(mobs.length + 1, c.x, c.z);
    const M = ADV.mob;
    const list = FLOOR_MOBS[Math.min(ALLEY_TOP * 5, Math.max(1, level))] ?? ALLEY_MOBS;
    let kind = forceKind ?? list[Math.floor(rng() * list.length)];
    // 2026-12-04 レアモンスター(ワールド3 だけ): ふつうの 敵の 代わりに 黄金のフグ か 真珠姫
    const rare = kind !== 'kame' && MOB_KINDS[kind].style !== 'boss' && rareRng() < RARE.p && level > ALLEY_TOP * 2;
    if (rare) kind = isDark(level) ? 'kinkagi' : castle ? 'kujira' : rareRng() < SEA_RARE.gold ? 'goldfugu' : 'shinju';
    forceKind = null;
    const K = MOB_KINDS[kind];
    m.mobKind = kind;
    const G = ADV.grow;
    m.maxHp = m.hp = Math.round(M.hp * K.hp * (1 + (level - 1) * G.hp));
    m.atk = M.atk * K.atk * (1 + (level - 1) * G.atk);
    m.tough = G.tough * level * K.tough;
    if (field) {
      m.atk *= FIELD_MOB.atk;
      m.maxHp = m.hp = Math.round(m.maxHp * (FIELD_MOB.hp11 + ((FIELD_MOB.hp20 - FIELD_MOB.hp11) * (level - 11)) / 9));
    } else if (level > ALLEY_TOP * 2) {
      const bs = K.style === 'boss';
      m.atk *= bs ? SEA_MOB.bossAtk : SEA_MOB.atk;
      m.maxHp = m.hp = Math.round(m.maxHp * (bs ? SEA_MOB.bossHp : SEA_MOB.hp));
    }
    m.speed = K.speed;
    // 何人かで 遊ぶ 時は かたく(ボスは 多めに)
    if (party > 1) m.maxHp = m.hp = Math.round(m.maxHp * (K.style === 'boss' ? PARTY_BOSS_HP[party] ?? 1 : pm));
    // 2026-12-04 企画者「低確率で 出て くる レアモンスター」【仮】。企画者「他の ワールドの 金色の レアは ないよね？」→ ワールド3(ステージ21〜)だけ
    if (rare) {
      m.rare = true;
      m.maxHp = m.hp = Math.round(m.maxHp * (kind === 'goldfugu' ? SEA_RARE.goldHp : RARE.hp));
      m.atk *= RARE.atk;
    }
    if (K.style === 'boss') {
      // ボスは 部屋の まん中
      const cc = cellToWorld(r.x + Math.floor(r.w / 2), r.y + Math.floor(r.h / 2));
      m.x = cc.x;
      m.z = cc.z;
      m.bossStep = 0;
    }
    m.face = rng() * Math.PI * 2;
    mobs.push(m);
    mobRoom.push(room);
  };
  // 何人かで 遊ぶ 時の 数(はんぱは 運で 1体 ふやす。ひとりの 時は 運を 使わない = 今までと 同じ 部屋)
  const more = (n: number): number => (party > 1 ? Math.floor(n * pm) + (rng() < (n * pm) % 1 ? 1 : 0) : n);
  // 敵: 倒す 部屋は 4〜5体・ほかの 部屋は 1〜3体・はじまりと ワープと ボスの 部屋は なし【仮】
  // (2026-11-28 企画者「敵 もう少し 気持ち 多く」3〜4・0〜2 → 4〜5・1〜3)
  // 2026-12-13 企画者「ワールド3 の ステージ1 の 次の 部屋は 亀 1匹」(はじめて だけ)
  let turtleId = 0;
  floor.rooms.forEach((r, i) => {
    if (i === 0 || i === floor.rooms.length - 1 || (boss && i === bossRoom)) return;
    if (opts.turtle && i === 1 && floor.rooms.length > 3) {
      forceKind = 'kame';
      addMob(r, i);
      const t = mobs[mobs.length - 1];
      const cc = cellToWorld(r.x + Math.floor(r.w / 2), r.y + Math.floor(r.h / 2));
      t.x = cc.x;
      t.z = cc.z;
      t.calm = true;
      t.rare = false;
      turtleId = t.id;
      return;
    }
    const kind = puzzles[i]?.many ? 'kill' : puzzles[i]?.kind;
    // ワールド2 は 敵を 多めに(倒す 門 5〜6・ほか 3〜4)【仮】
    const n = field ? (kind === 'kill' ? 5 + Math.floor(rng() * 2) : 3 + Math.floor(rng() * 2)) : kind === 'kill' ? 4 + Math.floor(rng() * 2) : 1 + Math.floor(rng() * 3);
    for (let k = 0; k < more(n); k++) addMob(r, i);
  });
  // わき道の 部屋: 敵 2〜3体(モンスター部屋は はじめ からっぽ)【仮】(2026-11-28 1〜3 → 2〜3)
  floor.sides.forEach((sd, k) => {
    if (sd.house) return;
    const n = 2 + Math.floor(rng() * 2);
    for (let i = 0, nn = more(n); i < nn; i++) addMob(sd.room, SIDE_ROOM - k);
  });
  // ボスの 階: ワープの 前の 部屋に ボス。たおすまで ワープの 部屋への 扉は ひらかない(2026-11-24 企画者)
  if (boss) {
    forceKind = boss;
    addMob(floor.rooms[bossRoom], bossRoom);
    // 2体めの ボス: 少し 横に
    const pair = BOSS_PAIR[level];
    if (pair) {
      forceKind = pair;
      addMob(floor.rooms[bossRoom], bossRoom);
      const a = mobs[mobs.length - 2];
      const b = mobs[mobs.length - 1];
      for (const dx of [3.2, -3.2, 2.2, -2.2]) {
        if (fits(floor, a.x + dx, a.z, mobR(b))) {
          b.x = a.x + dx;
          break;
        }
      }
      a.z -= 1.2;
    }
    // ワールド2: ボスの まわり(半径 5マス)の 木・花だん・ベンチを どける(戦う 広場に する)
    if (field) {
      const b = mobs[mobs.length - 1];
      floor.props = floor.props.filter((pr) => {
        const far = Math.hypot((pr.cx + 0.5) * CELL - b.x, (pr.cy + 0.5) * CELL - b.z) > CELL * 5;
        if (!far) floor.tiles[pr.cy * floor.w + pr.cx] = FLOOR;
        return far;
      });
    }
  }
  const ts = [0, 1, 2, 3].map((i) => techs[i] ?? null);
  // 2026-12-18 ワールド5: 罠(トゲ・刃・檻)と 鉄格子の 扉(レバー)。ステージごとに 決まった 場所
  const w5 = castle && isDark(level) ? makeW5Traps(floor, castleSeed(level), boss ? bossRoom : -1) : null;
  sideDoors(floor, puzzles, seed, boss ? bossRoom : -1, w5?.gate?.side ?? -1);
  const chest = placeChest(floor, seed, w5?.gate?.side ?? -1);
  // 2026-12-04 企画者「海底の 商人も。露店を 出して リンクベリーと 装備を 買える」→ ワールド3 の ステージの 途中に たまに【仮】
  const stall = level > ALLEY_TOP * 2 && !castle && rareRng() < STALL.p ? stallSpot(floor, rareRng) : null;
  return {
    ...(stall ? { stall } : {}),
    ...(turtleId ? { turtle: { state: 'wait' as const, id: turtleId } } : {}),
    house: floor.sides.find((sd) => sd.house) ? { state: 'idle', t: 0 } : null,
    ...(chest ? { chest } : {}),
    ...(w5 ? { w5Traps: w5.traps, gate: w5.gate, gateOpen: false, trapHit: {}, cages: {} } : {}),
    // 広場の 木・花だん・ベンチは こわせない
    ...(isDark(level) ? { candles: makeCandles(floor, new Set([floor.rooms[0], ...(boss ? [floor.rooms[bossRoom]] : [])])), lava: makeLava(floor) } : {}),
    ...(castle ? { rocks: [], rockNext: (floor.castle?.rocks ?? []).map((l) => l.phase), crumbAt: {}, crumbDown: {} } : {}),
    floor, crates: floor.props.map((pr, i) => ({ cx: pr.cx, cy: pr.cy, hp: ADV.breakable[pr.kind] ?? 20, prop: i, ...(FIELD_HITS[pr.kind] ? { hits: FIELD_HITS[pr.kind] } : {}) })).filter((c) => !FIELD_PROPS.includes(floor.props[c.prop].kind) || c.hits), puzzles, keys: 0, mobRoom, rng: castle ? mulberry32(seed ^ 0x9e3779b9) : rng, t: 0, player: p, mobs, tech: stats.tech, spd: stats.speed, exitOpen: true, floorNo: level, result: 'play', kills: 0, events: [],
    techs: ts, techCd: [0, 0, 0, 0], techSlot: -1, bag: [], gear: {}, drops: [], seq: 0,
    shots: [], mobShots: [], fields: [], shieldUntil: 0, atkUpUntil: 0, dash: null, combo: null, jumpTo: null, aimed: false, growType, jab: jabStyleOf(species), chain: 0, lastAtk: -9,
    base: { atk: p.atk, tough: p.tough, maxHp: p.maxHp },
    ...(party > 1 ? { party } : {}),
  };
}

/**
 * 2026-12-13 ワールド3 の 亀(企画者)。部屋に 入ると 話す → 連れて いく(ついて くる・攻撃 しない・敵に ねらわれる)/
 * 連れて いかない(中ボス ぐらいで 攻撃して くる)。生きた まま 次の ステージまで → コイン。数字は【仮】
 */
export const TURTLE = { talk: 5, coins: 1000, hpK: 1.5 };
/** 亀に 話しかけられる(部屋に 入って 近づいた) */
function turtleNear(s: AdvState): void {
  const tt = s.turtle;
  if (tt?.state !== 'wait' || s.player.act === 'dead') return;
  const m = s.mobs.find((x) => x.id === tt.id);
  if (!m) return;
  if (Math.hypot(m.x - s.player.x, m.z - s.player.z) < TURTLE.talk) {
    tt.state = 'talk';
    s.events.push({ kind: 'turtle', what: 'talk' });
  }
}
/** 亀への 返事(take = 連れて いく) */
export function turtleAnswer(s: AdvState, take: boolean): void {
  const tt = s.turtle;
  if (tt?.state !== 'talk') return;
  const i = s.mobs.findIndex((x) => x.id === tt.id);
  if (i < 0) return;
  const m = s.mobs[i];
  m.calm = false;
  if (!take) {
    tt.state = 'fight';
    m.awake = true;
    return;
  }
  tt.state = 'follow';
  s.mobs.splice(i, 1);
  s.mobRoom.splice(i, 1);
  const p = s.player;
  const hp = Math.round(p.maxHp * TURTLE.hpK);
  (s.minions ??= []).push({ id: ++s.seq, x: m.x, z: m.z, until: 1e9, kind: 'escort', big: false, next: 0, mul: 0, tech: MAGIC_JAB, hp, maxHp: hp, face: m.face, mob: 'kame', spd: 1 });
}
/** 亀: 自分の うしろを ついて くる(はなれすぎたら そばへ) */
function escortStep(s: AdvState, mi: Minion, dt: number): void {
  const p = s.player;
  const tx = p.x - Math.cos(p.face) * 1.4 - Math.sin(p.face) * 0.6;
  const tz = p.z - Math.sin(p.face) * 1.4 + Math.cos(p.face) * 0.6;
  const far = Math.hypot(p.x - mi.x, p.z - mi.z);
  if (far > 10 || !fits(s.floor, mi.x, mi.z, 0.3)) {
    mi.x = p.x;
    mi.z = p.z;
    return;
  }
  const d = Math.hypot(tx - mi.x, tz - mi.z);
  if (d > 0.5) {
    const k = Math.min(1, (p.speed * (far > 3 ? 1.1 : 0.8) * dt) / d);
    const nx = mi.x + (tx - mi.x) * k;
    const nz = mi.z + (tz - mi.z) * k;
    if (fits(s.floor, nx, mi.z, 0.3)) mi.x = nx;
    if (fits(s.floor, mi.x, nz, 0.3)) mi.z = nz;
    mi.face = Math.atan2(tz - mi.z, tx - mi.x);
  } else mi.face = p.face;
}

/** 海底の 商人の 露店: 出る 確率・話せる 近さ【仮】 */
export const STALL = { p: 0.4, near: 2.2 };
/** 露店の 場所(はじまりの 部屋と ボス・ワープの 部屋 以外の 部屋の まん中 あたり) */
function stallSpot(f: Floor, rng: Rng): { x: number; z: number } | null {
  const n = f.rooms.length - 3;
  if (n < 1) return null;
  const room = 1 + Math.floor(rng() * n);
  return freeSpot(f, f.rooms[room], rng, 2);
}
/** 確認用: この ステージに 露店を 出す */
export function placeStall(s: AdvState): void {
  s.stall = stallSpot(s.floor, mulberry32(s.floorNo * 7919)) ?? undefined;
}
/** 露店の 近くか */
export const nearStall = (s: AdvState): boolean => !!s.stall && s.player.act !== 'dead' && Math.hypot(s.stall.x - s.player.x, s.stall.z - s.player.z) < STALL.near;

/** 技の 名前(古い 呼び名も 今の 名前に) */
const techName = (id: string): string => {
  try {
    return getTech(id).name;
  } catch {
    return id;
  }
};

const angDiff = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

/** 天空の城の 自分: 壁には ぶつかる・空の 穴の 上へは 出られる */
function moveOpen(s: AdvState, a: Actor, dx: number, dz: number, r: number): void {
  if (fitsOpen(s.floor, a.x + dx, a.z, r)) a.x += dx;
  if (fitsOpen(s.floor, a.x, a.z + dz, r)) a.z += dz;
}

/** 壁に ぶつからないように 動かす(x と z を べつべつに) */
function moveBy(s: AdvState, a: Actor, dx: number, dz: number, r: number): void {
  if (fits(s.floor, a.x + dx, a.z, r)) a.x += dx;
  if (fits(s.floor, a.x, a.z + dz, r)) a.z += dz;
}

/** 追加効果を かける */
function setStatus(s: AdvState, m: Actor, effect: string, dmg: number): void {
  const S = ADV.status;
  if (effect === 'ふらつき') m.stunUntil = s.t + S.stun;
  else if (effect === 'まひ' || effect === '遅くする') m.slowUntil = s.t + S.slow;
  else if (effect === 'やけど' || effect === 'どく') {
    m.dotUntil = s.t + S.dot;
    m.dotTick = s.t + S.dotEvery;
    m.dotDmg = Math.max(1, Math.round(dmg * S.dotMul));
  } else if (effect === 'ねむり') m.sleepUntil = s.t + S.sleep;
  // 能力ダウンは ボスには 効かない・中ボスには 効く(2026-11-30 企画者)
  else if ((effect === '攻撃ダウン' || effect === '防御ダウン') && isTopBoss(m)) return;
  else if (effect === '攻撃ダウン') m.atkDownUntil = s.t + S.atkDown;
  else if (effect === '防御ダウン') m.defDownUntil = s.t + S.defDown;
  else return;
  s.events.push({ kind: 'status', target: m.id, x: m.x, z: m.z, effect });
}

/** 前の 向きの ±arc の 中・距離 range の モブ */
// 2026-11-07 企画者「ビームなどの 技は 基本 壁を 貫通しないで」→ 壁の むこうの 敵には 当たらない(出した ところから 見えるか)
const seen = (s: AdvState, x: number, z: number, m: Actor) => lineOfSight(s.floor, x, z, m.x, m.z);
function inCone(s: AdvState, x: number, z: number, dir: number, range: number, arc: number, body = false): Actor[] {
  // body: 敵の 体の はしが 扇に 入れば 当たる(見える 弧と 当たりを そろえる。2026-11-28 企画者「弧の エフェクトに 当たり判定 ないの いや」)
  return s.mobs.filter((m) => {
    if (m.act === 'dead') return false;
    const d = Math.hypot(m.x - x, m.z - z);
    const extra = body ? Math.atan2(mobR(m), Math.max(0.3, d)) : 0;
    return d < range + mobR(m) && Math.abs(angDiff(Math.atan2(m.z - z, m.x - x), dir)) < arc + extra && seen(s, x, z, m);
  });
}
/**
 * まっすぐな 帯(突き。2026-11-28 企画者「レイピアの 攻撃が 変」→ 先に 広がる 扇を やめ、はば 一定の 帯)。
 * 前へ len・左右 hw(+ 敵の 体)
 */
function inBand(s: AdvState, x: number, z: number, dir: number, len: number, hw: number): Actor[] {
  const c = Math.cos(dir);
  const sn = Math.sin(dir);
  return s.mobs.filter((m) => {
    if (m.act === 'dead') return false;
    const dx = m.x - x;
    const dz = m.z - z;
    const along = dx * c + dz * sn;
    const side = Math.abs(-dx * sn + dz * c);
    return along > -0.3 && along < len + mobR(m) && side < hw + mobR(m) && seen(s, x, z, m);
  });
}
/** 突きの 帯の 半分の はば(D)。ランクで 太く なる(2026-11-28 企画者「レイピアの ランクは 攻撃 変わらない」) */
const THRUST_HW = 0.35;
const thrustHw = (s: AdvState) => THRUST_HW * (s.gear.weapon ? ADV.gear.fxFist[s.gear.weapon.rank] : 1);
const inCircle = (s: AdvState, x: number, z: number, r: number) => s.mobs.filter((m) => m.act !== 'dead' && Math.hypot(m.x - x, m.z - z) < r + mobR(m) && seen(s, x, z, m));

/** その 向きに 壁まで 何メートル あるか(max まで) */
export function wallDist(s: AdvState, x: number, z: number, dir: number, max: number): number {
  const c = Math.cos(dir);
  const n = Math.sin(dir);
  for (let d = 0; d < max; d += 0.2) if (!passable(s.floor, x + c * d, z + n * d)) return Math.max(0, d - 0.1);
  return max;
}
/** 長い 帯(ビーム)の 中 */
function inLine(s: AdvState, x: number, z: number, dir: number, len: number, w: number): Actor[] {
  const c = Math.cos(dir);
  const n = Math.sin(dir);
  return s.mobs.filter((m) => {
    if (m.act === 'dead') return false;
    const dx = m.x - x;
    const dz = m.z - z;
    const a = dx * c + dz * n;
    const b = -dx * n + dz * c;
    return a > -0.5 && a < len && Math.abs(b) < w / 2 + mobR(m);
  });
}
/** その 向き(±0.6)に いる いちばん 近い 敵 */
const aimedMob = (s: AdvState, dir: number, within: number) =>
  s.mobs
    .filter((m) => m.act !== 'dead' && Math.hypot(m.x - s.player.x, m.z - s.player.z) < within && Math.abs(angDiff(Math.atan2(m.z - s.player.z, m.x - s.player.x), dir)) < 0.6)
    .sort((a, b) => Math.hypot(a.x - s.player.x, a.z - s.player.z) - Math.hypot(b.x - s.player.x, b.z - s.player.z))[0];
const nearestMob = (s: AdvState, within: number) =>
  s.mobs.filter((m) => m.act !== 'dead' && Math.hypot(m.x - s.player.x, m.z - s.player.z) < within).sort((a, b) => Math.hypot(a.x - s.player.x, a.z - s.player.z) - Math.hypot(b.x - s.player.x, b.z - s.player.z))[0];

/** その 場所から いちばん 近い 敵(見える 敵) */
const nearestMobFrom = (s: AdvState, x: number, z: number, within: number) =>
  s.mobs.filter((m) => m.act !== 'dead' && Math.hypot(m.x - x, m.z - z) < within && seen(s, x, z, m)).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0];

/**
 * 技を ねらっている 間に 出す 範囲(2026-11-07 企画者「矢印じゃなくて 技の 範囲を 出して」)。
 * band = 前へ のびる 帯(ビーム・とっしん・弾)・cone = 扇(前を 打つ)・fan = 扇に 広がる 弾・circle = 円(cx,cz が まん中)
 */
export interface AimShape {
  shape: 'band' | 'cone' | 'fan' | 'circle';
  len: number;
  w: number;
  arc: number;
  r: number;
  cx: number;
  cz: number;
  self: boolean;
}
export function aimPreview(s: AdvState, slot: number, dir: number | null): AimShape | null {
  const tc = s.techs[slot];
  if (!tc) return null;
  const p = s.player;
  const T = ADV.tech;
  const area = s.growType === 'tech' ? ADV.type.techArea : 1;
  const d = dir ?? p.face;
  const base = { len: 0, w: 0, arc: 0, r: 0, cx: p.x, cz: p.z, self: false };
  const at = (reach: number) => {
    const m = dir != null ? aimedMob(s, d, reach) : nearestMob(s, reach);
    if (m && lineOfSight(s.floor, p.x, p.z, m.x, m.z)) return { cx: m.x, cz: m.z };
    const k = wallDist(s, p.x, p.z, d, reach * 0.6);
    return { cx: p.x + Math.cos(d) * k, cz: p.z + Math.sin(d) * k };
  };
  // 擬人化の 技(拳闘士・剣士): 本当の 当たる 形を 見せる
  const mv = RPG_SPECIAL[techName(tc.id)]?.move;
  if (mv) {
    const band = (len: number, w: number) => ({ ...base, shape: 'band' as const, len: Math.max(0.6, wallDist(s, p.x, p.z, d, len)), w });
    const fan = (len: number, arc: number) => ({ ...base, shape: 'fan' as const, len, arc });
    const circle = (r: number, c?: { cx: number; cz: number }) => ({ ...base, shape: 'circle' as const, r, ...(c ?? {}) });
    switch (mv) {
      case 'jabs': return band(5.6, 1.0);
      case 'tackle': return band(4.5, 2.0);
      case 'stomp': return circle(3.3 * area);
      case 'upper': return fan(1.9, 1.6);
      case 'hopcombo': return band(4.6, 1.8);
      case 'spinhook': return circle(2.6 * area);
      case 'lariat': return circle(2.8 * area);
      case 'heavy': return fan(2.6, 1.5);
      case 'arc': return fan(2.9 * area, 3.1);
      case 'dashcut': return band(7, 1.4);
      case 'through': return band(6, 1.8);
      case 'thrust': return band(6, 1.1 * area);
      case 'flurry': return circle(1.7, at(7));
      case 'xcut': return circle(1.9 * area, at(7));
      case 'iai': return fan(3.8 * area, 2.0);
      case 'wave': return band(12, 2.6);
      case 'storm': return circle(8.5 * area);
      case 'arrow1': return band(9, 0.8);
      case 'volley': return (RPG_SPECIAL[techName(tc.id)]?.shots ?? 2) <= 2 ? band(8, 1.2) : fan(8, 1.5);
      case 'backstep': return fan(8, 0.6);
      case 'rain': return circle(2.4 * area, at(8));
      case 'charged': return band(9 + (s.charge ?? 0) * 5, 1.2);
      case 'snake': return band(18, 4.4);
      case 'orb': return band(7, 1.4);
      case 'slideshot': return band(8, 1.0);
      case 'tidewall': return circle(1.0, { cx: p.x + Math.cos(d) * Math.min(1.8, wallDist(s, p.x, p.z, d, 1.8)), cz: p.z + Math.sin(d) * Math.min(1.8, wallDist(s, p.x, p.z, d, 1.8)) });
      case 'frostorb': return band(7, 1.4);
      case 'icefield': return circle(2.2 * area, at(8));
      case 'blizzard': return circle(3.4 * area, at(8));
      case 'abszero': return circle(4.2 * area);
      case 'chainbolt': return band(9, 1.0);
      case 'thunderrain': return circle(2.8 * area, at(9));
      case 'lightwolf': return band(16, 1.8);
      case 'fireball': return band(9.5, 2);
      case 'kingclaw': return band(11, 2.8);
      case 'fist3': return band(10, 2.2);
      case 'missile': return fan(9, 1.2);
      case 'meteor': return circle(2.0 * area, at(8));
      case 'firefield': return circle(1.9 * area, at(8));
      case 'triple': return band(8, 1.2);
      case 'holy': return band(6, 1.2);
      case 'magnus': return circle(2.8 * area, at(8));
      case 'healorb': return dir != null && !RPG_SPECIAL[techName(tc.id)]?.selfOnly ? circle(1.6, { cx: p.x + Math.cos(d) * Math.min(4.5, wallDist(s, p.x, p.z, d, 4.5)), cz: p.z + Math.sin(d) * Math.min(4.5, wallDist(s, p.x, p.z, d, 4.5)) }) : circle(1.4);
      case 'sanctuary': return circle(3.0 * area, at(6));
      case 'sleepcloud': return circle(0.9, at(7));
      case 'revive': return circle(1.6);
      case 'cradle': return { ...circle(1.4), self: true };
      case 'flowerfield': return circle(3.6 * area);
      case 'soulseed': return circle(0.9, { cx: p.x + Math.cos(d) * Math.min(1.6, wallDist(s, p.x, p.z, d, 1.6)), cz: p.z + Math.sin(d) * Math.min(1.6, wallDist(s, p.x, p.z, d, 1.6)) });
      case 'summon': return circle(1.2, { cx: p.x + Math.cos(d) * Math.min(1.8, wallDist(s, p.x, p.z, d, 1.8)), cz: p.z + Math.sin(d) * Math.min(1.8, wallDist(s, p.x, p.z, d, 1.8)) });
      case 'curse': return circle(4 * area);
      case 'sleeporb': return band(8, 2);
      case 'waterfield': return circle(ADV.tech.field.r * area, at(ADV.tech.field.reach));
      case 'poisonfield': return circle(ADV.tech.field.r * 0.8 * area, at(ADV.tech.field.reach));
      case 'wire': return circle(2.3 * area, at(ADV.tech.field.reach));
      case 'burst': return circle((2.4 + 2.2 * (s.charge ?? 0)) * area);
      case 'bomb': return circle(3.0 * area, { cx: p.x + Math.cos(d) * Math.min(2.4, wallDist(s, p.x, p.z, d, 2.4)), cz: p.z + Math.sin(d) * Math.min(2.4, wallDist(s, p.x, p.z, d, 2.4)) });
      case 'lockon': return circle(3.6 * area, at(9));
      case 'shadowstep': return band(5.3, 1.2);
      case 'trap': return circle(ADV.trap.snare, { cx: p.x + Math.cos(d) * 0.9, cz: p.z + Math.sin(d) * 0.9 });
    }
  }
  switch (tc.kind) {
    case 'beam': {
      const bx = p.x + Math.cos(d) * 0.9;
      const bz = p.z + Math.sin(d) * 0.9;
      return { ...base, shape: 'band', len: Math.max(0.6, wallDist(s, bx, bz, d, T.beam.len)) + 0.9, w: T.beam.w * area };
    }
    case 'rush':
      return { ...base, shape: 'band', len: Math.min(T.rush.dist, wallDist(s, p.x, p.z, d, T.rush.dist)) + T.rush.r, w: T.rush.r * 2 };
    case 'shot': {
      const reach = T.shot.speed * T.shot.life * (s.growType === 'speed' ? ADV.type.speedShot ** 2 : 1);
      return { ...base, shape: 'band', len: wallDist(s, p.x, p.z, d, reach), w: T.shot.r * 2 };
    }
    case 'barrage':
      return { ...base, shape: 'fan', len: T.shot.speed * T.shot.life * (s.growType === 'speed' ? ADV.type.speedShot ** 2 : 1), arc: T.barrage.spread * 2 };
    case 'spin':
      return { ...base, shape: 'circle', r: T.spin.r * area };
    case 'quake':
      return { ...base, shape: 'circle', r: T.quake.r * area };
    case 'debuff':
      return { ...base, shape: 'circle', r: T.debuff.r * area };
    case 'drop': {
      const k = Math.min(T.drop.move, wallDist(s, p.x, p.z, d, T.drop.move));
      return { ...base, shape: 'circle', r: T.drop.r * area, cx: p.x + Math.cos(d) * k, cz: p.z + Math.sin(d) * k };
    }
    case 'pillar':
      return { ...base, shape: 'circle', r: T.pillar.r * area, ...at(T.pillar.reach) };
    case 'field':
      return { ...base, shape: 'circle', r: T.field.r * area, ...at(T.field.reach) };
    case 'heal':
    case 'barrier':
    case 'buff':
      return { ...base, shape: 'circle', r: 1.4, self: true };
    case 'combo':
      return { ...base, shape: 'cone', len: T.combo.range, arc: T.combo.arc * 2 };
    default:
      return { ...base, shape: 'cone', len: T.melee.range + (tc.kind === 'drain' ? 0.6 : 0), arc: T.melee.arc * 2 };
  }
}

/** その技の ため(秒) */
export const techWindup = (kind: string, id?: string): number => (id ? RPG_SPECIAL[techName(id)]?.windup : undefined) ?? ADV.tech.windups[kind] ?? ADV.tech.windup;

/** 技を 出す(ためが 終わった 時)。種類ごとに 効き方を 変える【仮】 */
function fireTech(s: AdvState, slot: number): void {
  const tc = s.techs[slot]!;
  s.punchNow = !!s.heavyFist && PUNCH_TECHS.has(techName(tc.id));
  const p = s.player;
  const T = ADV.tech;
  const Y = ADV.type;
  const area = s.growType === 'tech' ? Y.techArea : 1;
  const mul = Math.max(T.minMul, tc.power / T.powDiv);
  const hitAll = (list: Actor[], k = 1) => list.forEach((m) => {
    m.awake = true;
    damage(s, p, m, mul * k, tc);
  });
  const ev = (fx: string, r = 0, len = 0, tx = p.x, tz = p.z) => s.events.push({ kind: 'tech', slot, x: p.x, z: p.z, fx, dir: p.face, r, len, element: tc.element, tx, tz });
  const target = (reach: number) => {
    // ねらった 時は その向きの 敵(なければ その向きの 先)
    const m = s.aimed ? aimedMob(s, p.face, reach) : nearestMob(s, reach);
    if (m && lineOfSight(s.floor, p.x, p.z, m.x, m.z)) return { x: m.x, z: m.z };
    // 敵が いない・壁の むこう: その 向きの 先(壁の 手前まで)
    const d = wallDist(s, p.x, p.z, p.face, reach * 0.6);
    return { x: p.x + Math.cos(p.face) * d, z: p.z + Math.sin(p.face) * d };
  };
  // 拳闘士の 技コンボ: 前の 技から 1.6秒 以内なら つながる
  if (s.brawler) {
    const c = s.tcombo && s.t < s.tcombo.until ? s.tcombo.n + 1 : 1;
    s.tcombo = { n: c, until: s.t + ADV.tcombo.keep };
    if (c >= 2) s.events.push({ kind: 'tcombo', n: c, x: p.x, z: p.z });
  }
  const SP = RPG_SPECIAL[techName(tc.id)];
  if (SP?.move) {
    swordMove(s, SP.move, mul, tc, ev, area, target);
    if (s.growType === 'tough') heal(s, Math.round(p.maxHp * Y.toughHeal));
    return;
  }
  if (SP?.swordWave) s.swordWaveUntil = s.t + T.buff.time;
  if (SP?.hawk) s.hawkUntil = s.t + T.buff.time;
  if (SP?.mana) s.manaUntil = s.t + T.buff.time;
  // ブレッシング: 攻撃アップ(ふつうの 強化)に 加えて 受ける ダメージを 減らす
  if (SP?.bless) (s.shieldUntil = s.t + T.buff.time), (s.shieldCut = ADV.tech.barrier.cut);
  if (SP?.fistShock) s.fistShockUntil = s.t + T.buff.time;
  switch (tc.kind) {
    case 'rush':
      // とっしん: 前へ 走って、ぶつかった 敵を 打つ
      s.dash = { until: s.t + T.rush.dist / T.rush.speed, hit: [], mul, speed: T.rush.speed };
      ev('rush');
      break;
    case 'spin':
      hitAll(inCircle(s, p.x, p.z, T.spin.r * area));
      ev('spin', T.spin.r * area);
      break;
    case 'combo':
      // 連続で 前を 打つ
      {
        const sp = RPG_SPECIAL[techName(tc.id)];
        s.combo = { left: sp?.combo ?? T.combo.n, next: s.t, mul: mul * 0.55, finale: sp?.finale };
      }
      ev('combo', T.combo.range);
      break;
    case 'shot':
    case 'barrage': {
      const n = tc.kind === 'barrage' ? RPG_SPECIAL[techName(tc.id)]?.shots ?? T.barrage.n : 1;
      const sp = T.shot.speed * (s.growType === 'speed' ? Y.speedShot : 1);
      for (let i = 0; i < n; i++) {
        const a = p.face + (n > 1 ? (i / (n - 1) - 0.5) * T.barrage.spread * 2 : 0);
        s.shots.push({ id: ++s.seq, x: p.x + Math.cos(a) * 0.8, z: p.z + Math.sin(a) * 0.8, vx: Math.cos(a) * sp, vz: Math.sin(a) * sp, r: T.shot.r, life: T.shot.life * (s.growType === 'speed' ? Y.speedShot : 1), mul: n > 1 ? mul * 0.55 : mul, tech: tc });
      }
      ev('shot');
      break;
    }
    case 'beam':
      {
        // 壁で 止まる
        const bx = p.x + Math.cos(p.face) * 0.9;
        const bz = p.z + Math.sin(p.face) * 0.9;
        const len = Math.max(0.6, wallDist(s, bx, bz, p.face, T.beam.len));
        hitAll(inLine(s, bx, bz, p.face, len, T.beam.w * area));
        ev('beam', T.beam.w * area, len);
      }
      break;
    case 'quake':
      hitAll(inCircle(s, p.x, p.z, T.quake.r * area), 0.8);
      ev('quake', T.quake.r * area);
      break;
    case 'drop': {
      // とび上がって 敵の 上に おちる(とんでいる 間に 近づく。下の stepAdventure)
      // おちる ところは 今 いる ところ(ため の 間に 動いて きた)
      const g = { x: p.x, z: p.z };
      s.jumpTo = null;
      hitAll(inCircle(s, g.x, g.z, T.drop.r * area));
      ev('drop', T.drop.r * area, 0, g.x, g.z);
      break;
    }
    case 'pillar': {
      const g = target(T.pillar.reach);
      hitAll(inCircle(s, g.x, g.z, T.pillar.r * area), T.pillar.mul);
      ev('pillar', T.pillar.r * area, 0, g.x, g.z);
      break;
    }
    case 'field': {
      const g = target(T.field.reach);
      s.fields.push({ id: ++s.seq, x: g.x, z: g.z, r: T.field.r * area, t: 0, life: T.field.life, next: 0, tech: tc });
      ev('field', T.field.r * area, 0, g.x, g.z);
      break;
    }
    case 'heal':
      heal(s, Math.round(p.maxHp * (SP?.healK ?? T.heal)));
      ev('heal', 2.5);
      break;
    case 'drain': {
      const list = inCone(s, p.x, p.z, p.face, T.melee.range + 0.6, T.melee.arc);
      const hp0 = list.reduce((a, m) => a + m.hp, 0);
      hitAll(list);
      const got = hp0 - list.reduce((a, m) => a + m.hp, 0);
      if (got > 0) heal(s, Math.round(got * T.drain));
      ev('drain', T.melee.range);
      break;
    }
    case 'barrier':
      if (RPG_SPECIAL[techName(tc.id)]?.counter) {
        // 構えて 反撃(擬人化RPG 拳闘士): 少しの 間、攻撃されたら よけて 反撃
        s.counterUntil = s.t + ADV.tech.counter.time;
        ev('counter', 1.6);
        buffText(s, ['COUNTER']);
        break;
      }
      {
        const g = RPG_SPECIAL[techName(tc.id)]?.guard;
        s.shieldUntil = s.t + (g?.time ?? T.barrier.time);
        s.shieldCut = g?.cut ?? T.barrier.cut;
      }
      ev('barrier', 1.6);
      buffText(s, ['DEF↑']);
      break;
    case 'buff':
      // 2026-12-02 黒影の気(お守り): 決まった 秒数(time)
      if (!RPG_SPECIAL[techName(tc.id)]?.noAtk) s.atkUpUntil = s.t + (RPG_SPECIAL[techName(tc.id)]?.time ?? T.buff.time);
      {
        const h = RPG_SPECIAL[techName(tc.id)]?.haste;
        if (h) {
          s.hasteUntil = s.t + T.buff.time;
          s.haste = h;
        }
        const SPb = RPG_SPECIAL[techName(tc.id)];
        // 攻撃の 速さだけ 少し 上げる(電気のリズム)
        if (SPb?.aspd) (s.aspdUntil = s.t + (SPb.time ?? T.buff.time)), (s.aspd = SPb.aspd);
        buffText(s, [...(SPb?.noAtk ? [] : ['ATK↑']), ...(h ? ['SPD↑'] : []), ...(SPb?.hawk || SPb?.aspd ? ['ASPD↑'] : []), ...(SPb?.bless ? ['DEF↑'] : []), ...(SPb?.mana ? ['CT↓'] : [])]);
      }
      ev('buff', 1.6);
      break;
    case 'debuff':
      // ほえる・にらむ: まわりの 敵に 追加効果(必ず かかる)
      for (const m of inCircle(s, p.x, p.z, T.debuff.r * area)) {
        m.awake = true;
        setStatus(s, m, tc.effect !== 'なし' ? tc.effect : '攻撃ダウン', 1);
      }
      ev('debuff', T.debuff.r * area);
      break;
    default:
      // パンチなど: 前を 強く 打つ
      hitAll(inCone(s, p.x, p.z, p.face, T.melee.range, T.melee.arc));
      ev('melee', T.melee.range);
  }
  // タフネス型: 技を 使うたびに 少し 回復(2026-11-07 企画者「回復は タフネス型の 効果だけ」)
  if (s.growType === 'tough') heal(s, Math.round(p.maxHp * Y.toughHeal));
}

/** 剣士の 技(擬人化。2026-11-28 企画者「拳闘士と 一緒すぎる」→ 剣士だけの 動き方)【仮】 */
function swordMove(s: AdvState, mv: string, mul: number, tc: AdvTech, ev: (fx: string, r?: number, len?: number, tx?: number, tz?: number) => void, area: number, target: (reach: number) => { x: number; z: number }): void {
  const p = s.player;
  const hitAll = (list: Actor[], k = 1) => list.forEach((m) => {
    m.awake = true;
    damage(s, p, m, mul * k, tc);
  });
  const f = p.face;
  switch (mv) {
    case 'arc': {
      // 前の 広い 範囲(半円)を 一度に 斬る
      const r = 2.9 * area;
      hitAll(inCone(s, p.x, p.z, f, r, 1.55));
      hitCrates(s, inConeAt(p.x, p.z, f, r, 1.55), mul);
      ev('arcslash', r);
      break;
    }
    // ===== 弓矢(2026-11-28 SNEK)【案】 =====
    case 'arrow1':
      // 毒の 矢を 1本(強め)
      shootArrow(s, f, mul * 1.3, tc, { len: 9 });
      ev('arrow1', 1);
      break;
    case 'volley': {
      // 何本も 扇に(2本 = せまく・9本 = 広く)
      const n = RPG_SPECIAL[techName(tc.id)]?.shots ?? 2;
      const spread = n <= 2 ? 0.12 : 0.75;
      for (let i = 0; i < n; i++) shootArrow(s, f + (n > 1 ? (i / (n - 1) - 0.5) * spread * 2 : 0), mul * (n <= 2 ? 0.75 : 0.5), tc, { len: 8 });
      ev('volley', spread);
      break;
    }
    case 'tidewall': {
      // 潮の壁(SHELLZ・2026-11-30 企画者): 前に 水の 柱。敵や 敵の 弾が 当たると はじけて 消える(10秒で 消える)
      const d0 = Math.min(1.8, wallDist(s, p.x, p.z, f, 1.8));
      s.tideWall = { x: p.x + Math.cos(f) * d0, z: p.z + Math.sin(f) * d0, r: 1.0, until: s.t + 10, mul: mul * 1.2, tech: tc };
      ev('tidewall', 1, 0, s.tideWall.x, s.tideWall.z);
      break;
    }
    case 'frostorb':
      // フロストボール(SHELLZ): 氷の 玉。はじけて まわりの 敵の 足を 遅く
      shootOrb(s, f, mul * 1.0, tc, { len: 7, splash: 1.8, speed: 12, onHit: 'chill' });
      s.shots[s.shots.length - 1].color = 0xbfefff;
      ev('frostorb', 1);
      break;
    case 'icefield': {
      // アイスフィールド(SHELLZ): ねらった 所を 5秒 凍らせる(0.4秒 ごと・足が 遅く なる)
      const g = target(8);
      const r = 2.2 * area;
      s.fields.push({ id: ++s.seq, x: g.x, z: g.z, r, t: 0, life: 5, next: 0, tech: tc, every: 0.4, mul: mul * 0.35, color: 0x9ae8ff, fx: 'ice' });
      ev('icefield', r, 0, g.x, g.z);
      break;
    }
    case 'blizzard': {
      // ブリザード(SHELLZ): ねらった 所に 大きな 吹雪(4秒・0.3秒 ごと・足が 遅く なる)
      const g = target(8);
      const r = 3.4 * area;
      s.fields.push({ id: ++s.seq, x: g.x, z: g.z, r, t: 0, life: 4, next: 0, tech: tc, every: 0.3, mul: mul * 0.4, color: 0xd8f4ff, fx: 'blizzard' });
      ev('blizzard', r, 0, g.x, g.z);
      break;
    }
    case 'abszero': {
      // アブソリュートゼロ(SHELLZ): まわりを 一気に 凍らせる。雑魚・中ボスは 氷づけ(動けない)・ボスは 凍らない
      const r = 4.2 * area;
      for (const m of inCircle(s, p.x, p.z, r)) {
        m.awake = true;
        damage(s, p, m, mul * 1.3, tc);
        if (!isTopBoss(m) && m.hp > 0) {
          m.stunUntil = Math.max(m.stunUntil ?? 0, s.t + 2.5);
          s.events.push({ kind: 'mobFx', style: 'freeze', x: m.x, z: m.z, dir: 0, r: 2.5, arc: m.id });
        }
      }
      ev('abszero', r);
      break;
    }
    case 'slideshot': {
      // スライドショット(VYBE): 横へ すべり ながら 雷の 矢を 2本(使う たびに 左右 交互)
      s.slideSide = -(s.slideSide ?? -1);
      const a = f + (Math.PI / 2) * s.slideSide;
      const sp = 12;
      s.slide = { vx: Math.cos(a) * sp, vz: Math.sin(a) * sp, until: s.t + 0.26 };
      for (const k of [-0.06, 0.06]) shootArrow(s, f + k, mul * 0.7, tc, { len: 8.5 });
      ev('slideshot', 1);
      break;
    }
    case 'chainbolt':
      // 連鎖いなずま(VYBE): 雷の 矢。当たると まわりへ いなずまが とびうつる
      shootArrow(s, f, mul * 1.0, tc, { len: 9, onHit: 'chain' });
      ev('chainbolt', 1);
      break;
    case 'thunderrain': {
      // ヴァイガルドライブ(VYBE): ねらった 所に いなずまの 雨(8回)
      const g = target(9);
      const r = 2.8 * area;
      s.rain = { x: g.x, z: g.z, r, next: s.t + 0.1, left: 8, mul: mul * 0.4, tech: tc, zap: true };
      ev('thunderrain', r, 0, g.x, g.z);
      break;
    }
    case 'lightwolf':
      // 光狼のキバ(VYBE): 大きな 光の 狼の 矢。敵を 追いかけて つらぬき、当てた 敵から いなずまが とびうつる
      shootArrow(s, f, mul * 1.3, tc, { len: 16, speed: 14, big: true, pierce: true, home: true, onHit: 'chain' });
      s.shots[s.shots.length - 1].art = 'lightwolf';
      ev('lightwolf', 1);
      break;
    case 'backstep': {
      // 後ろへ すべり ながら 矢を 3本
      const sp = 11;
      s.slide = { vx: -Math.cos(f) * sp, vz: -Math.sin(f) * sp, until: s.t + 0.28 };
      for (let i = -1; i <= 1; i++) shootArrow(s, f + i * 0.14, mul * 0.6, tc, { len: 8 });
      ev('backstep', 1);
      break;
    }
    case 'rain': {
      // ねらった 所に 矢の 雨(6回・0.12秒 ごと)
      const g = target(8);
      const r = 2.4 * area;
      s.rain = { x: g.x, z: g.z, r, next: s.t + 0.1, left: 6, mul: mul * 0.4, tech: tc };
      ev('rain', r, 0, g.x, g.z);
      break;
    }
    case 'shadowstep': {
      // 見切りの影: 影に なって 向いて いる 方へ すばやく 移動(移動 中は 攻撃を うけない)
      const sp = 24;
      const dur = 0.22;
      s.slide = { vx: Math.cos(f) * sp, vz: Math.sin(f) * sp, until: s.t + dur };
      s.dodgeUntil = s.t + dur + 0.1;
      ev('shadowstep', 1);
      break;
    }
    case 'trap': {
      // 足もと(少し 前)に 罠。ふまれる まで 残る
      const T2 = ADV.trap;
      const x = p.x + Math.cos(f) * 0.9;
      const z = p.z + Math.sin(f) * 0.9;
      (s.traps ??= []).push({ id: ++s.seq, x, z, r: T2.r, until: s.t + T2.life });
      ev('trap', T2.snare, 0, x, z);
      break;
    }
    // ===== 魔法使い(2026-11-29 KLAK)【案】 =====
    case 'fireball': {
      // 爆炎ブレス(2026-11-30 企画者「もう少し 大きく 火の玉 みたいに。距離も 少し だけ 伸ばして」): 大きな 火の玉 → 大爆発
      shootOrb(s, f, mul * 1.2, tc, { len: 9.5, big: true, splash: 2.6, speed: 11, boom: true });
      s.shots[s.shots.length - 1].art = 'fireball';
      s.shots[s.shots.length - 1].r = 0.7;
      // 紅蓮の火球(お守り): 壁か 敵に 当たった 所が 少しの 間 燃える
      if (RPG_SPECIAL[techName(tc.id)]?.ignite) s.shots[s.shots.length - 1].ignite = true;
      ev('fireball', 1);
      break;
    }
    case 'fist3':
      // 巨拳三連弾(GRIT・2026-11-30 企画者「でかい 拳を 3発 連続で 飛ばそう」): でかい 拳が 3発 続けて 飛ぶ(つらぬく・ふき飛ばす)
      s.clawQ = { next: s.t, left: 3, mul: mul * 0.9, tech: tc, n: 0, fist: true };
      ev('fist3', 1);
      break;
    case 'kingclaw':
      // 王者の爪(2026-11-30 企画者「炎の 剣の 斬撃を 3発 連続で 放つ。70レベルに ふさわしい エフェクト」): 巨大な 炎の 斬撃が 3発 続けて 走る(つらぬく・やけど)
      s.clawQ = { next: s.t, left: 3, mul: mul * 0.9, tech: tc, n: 0 };
      ev('kingclaw', 1);
      break;
    case 'orb':
      // 大きな 音の 玉(はじけて まわりにも)
      shootOrb(s, f, mul * 1.2, tc, { len: 7, big: true, splash: 2.2, speed: 12 });
      ev('orb', 1);
      break;
    case 'missile':
      // 追いかける 光の 玉 3つ(少し 開いて 出る)
      for (let i = 0; i < 3; i++) shootOrb(s, f + (i - 1) * 0.5, mul * 0.55, tc, { len: 9, speed: 9, home: true });
      ev('missile', 1);
      break;
    // ===== 僧侶(2026-11-29 MOFU)【案】 =====
    case 'holy':
      // 聖なる 光の 玉: 当たると はじけて、自分が 少し 回復
      shootOrb(s, f, mul * 1.1, tc, { len: 6, speed: 12, splash: 1.3, onHit: 'heal' });
      ev('orb', 1);
      break;
    case 'healorb': {
      // いやしのしずく(2026-11-30 企画者): その 場で はなす = 自分を 回復。
      // 方向を きめて 投げる = その 方向で いちばん 近い 仲間へ(仲間が 遠い・いない 時は その 先に 漂って、だれが とっても 回復)
      // 仲間は オンラインで【未実装】→ 今は 投げると その 先に 漂う
      const SPh = RPG_SPECIAL[techName(tc.id)];
      const total = Math.round(p.maxHp * (SPh?.healK ?? ADV.tech.heal) * holyMods(s).heal);
      const n = SPh?.shots ?? 3;
      // 2026-11-30 企画者「手下にも 投げれる ように」: 投げた 方向に 手下が いれば その 手下へ 飛んで 回復
      const pal = s.aimed
        ? (s.minions ?? [])
            .filter((m) => m.hp > 0 && Math.hypot(m.x - p.x, m.z - p.z) < 9 && Math.abs(angDiff(Math.atan2(m.z - p.z, m.x - p.x), f)) < 0.9)
            .sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0]
        : undefined;
      // 2026-12-04 企画者「仲間が 回復 取れなかった」→ 投げた 方向に オンラインの 仲間が いれば その 仲間へ 飛ぶ
      const mate = s.aimed && !pal && !SPh?.selfOnly
        ? (s.allies ?? [])
            .filter((m) => m.act !== 'dead' && Math.hypot(m.x - p.x, m.z - p.z) < 9 && Math.abs(angDiff(Math.atan2(m.z - p.z, m.x - p.x), f)) < 0.9)
            .sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0]
        : undefined;
      const throwIt = s.aimed && !SPh?.selfOnly && !pal && !mate;
      const d = throwIt ? Math.min(4.5, wallDist(s, p.x, p.z, f, 4.5)) : 0;
      const tx = p.x + Math.cos(f) * d;
      const tz = p.z + Math.sin(f) * d;
      for (let i = 0; i < n; i++) {
        const k = i - (n - 1) / 2;
        const a = f + k * (n > 3 ? 0.6 : 0.9);
        const sp = throwIt ? 9 : 6;
        (s.healOrbs ??= []).push({ id: ++s.seq, x: p.x + Math.cos(a) * 0.6, z: p.z + Math.sin(a) * 0.6, vx: Math.cos(throwIt ? f : a) * sp, vz: Math.sin(throwIt ? f : a) * sp, amt: Math.ceil(total / n), t: 0, mode: throwIt ? 'float' : 'self', tx: tx + Math.cos(f + Math.PI / 2) * k * 0.7, tz: tz + Math.sin(f + Math.PI / 2) * k * 0.7, big: n > 3, to: pal?.id, toAlly: mate?.id });
      }
      // 2026-12-04 企画者「生命樹の抱擁も 手下や 友達も 回復する ように」: その 場で はなした 時は、近くの 手下・オンラインの 仲間 にも
      // 大きな 玉が 1つずつ 飛んで 回復(1つで 自分の 分の 6割)【仮】
      if (n > 3 && !s.aimed) {
        const amt = Math.ceil(total * 0.6);
        const near = (x: number, z: number) => Math.hypot(x - p.x, z - p.z) < 8;
        const spawn = (x: number, z: number, o: { to?: number; toAlly?: number }) => {
          const a = Math.atan2(z - p.z, x - p.x);
          (s.healOrbs ??= []).push({ id: ++s.seq, x: p.x + Math.cos(a) * 0.6, z: p.z + Math.sin(a) * 0.6, vx: Math.cos(a) * 6, vz: Math.sin(a) * 6, amt, t: 0, mode: 'self', big: true, ...o });
        };
        for (const mi of s.minions ?? []) if (mi.hp > 0 && near(mi.x, mi.z)) spawn(mi.x, mi.z, { to: mi.id });
        for (const al of s.allies ?? []) if (al.act !== 'dead' && near(al.x, al.z)) spawn(al.x, al.z, { toAlly: al.id });
      }
      ev('healorb', 1);
      break;
    }
    case 'sleepcloud': {
      // ねむりの綿雨(2026-11-30 企画者「ボスには 効かない・範囲 小さく・単体」): ねらった 敵 1体の 上に 小さな 雲 → 眠らせる(5秒)。ボスには 効かない
      const m = s.aimed ? aimedMob(s, f, 7) : nearestMob(s, 7);
      if (m && lineOfSight(s.floor, p.x, p.z, m.x, m.z)) {
        m.awake = true;
        if (!isBoss(m)) {
          m.sleepUntil = s.t + 5;
          m.vx = m.vz = 0;
          s.events.push({ kind: 'status', target: m.id, x: m.x, z: m.z, effect: 'ねむり' });
        }
        s.events.push({ kind: 'mobFx', style: 'sleepcloud', x: m.x, z: m.z, dir: 0, r: 1, arc: isBoss(m) ? 1 : 0 });
        // ボスには 効かない → 頭の 上に 小さく MISS
        if (isBoss(m)) s.events.push({ kind: 'mobFx', style: 'miss', x: m.x, z: m.z, dir: 0, r: 3.2, arc: 0 });
      } else {
        // 当たる 敵が いない → 自分の 頭の 上に 小さく MISS(2026-11-30 企画者)
        s.events.push({ kind: 'mobFx', style: 'miss', x: p.x, z: p.z, dir: 0, r: 2.4, arc: 0 });
      }
      ev('healorb', 1);
      break;
    }
    case 'sanctuary': {
      // サンクチュアリ: ねらった 所に 緑の 十字架(8秒)。十字の 上に いる 仲間・自分は 回復し 続ける。敵には 何も しない
      const g = target(6);
      const r = 3.0 * area;
      s.fields.push({ id: ++s.seq, x: g.x, z: g.z, r, t: 0, life: 8 * holyMods(s).field, next: 0, tech: tc, every: 0.5, mul: 0, color: 0x5aff8a, fx: 'sanct', shape: 'cross', healK: 0.035 * holyMods(s).heal });
      ev('field', r, 0, g.x, g.z);
      break;
    }
    case 'cradle':
      // 花嵐のゆりかご(2026-11-30 企画者「自分を 強化して 通常攻撃の 範囲 2倍・攻撃力 1.3倍」)
      s.cradleUntil = s.t + ADV.cradle.time;
      ev('cradle', 1.6);
      buffText(s, ['ATK↑', 'ASPD↑']);
      break;
    case 'revive': {
      // リザレクション(2026-11-30 企画者「自分には 使えない」「いちばん 近い 倒れた 仲間」):
      // 届く 範囲で いちばん 近い 倒れた 仲間(方向を きめて はなすと その 方向の 仲間)を 生き返らせる。
      // 仲間は オンラインで【未実装】→ 今は いつも 相手が いない ので MISS(待ち時間も もどす)
      const fallen = fallenAllies(s).filter((a) => Math.hypot(a.x - p.x, a.z - p.z) < 8);
      const pick = s.aimed ? fallen.sort((a, b) => Math.abs(angDiff(Math.atan2(a.z - p.z, a.x - p.x), f)) - Math.abs(angDiff(Math.atan2(b.z - p.z, b.x - p.x), f)))[0] : fallen.sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
      if (!pick) {
        s.events.push({ kind: 'mobFx', style: 'miss', x: p.x, z: p.z, dir: 0, r: 2.4, arc: 0 });
        s.techCd[s.techSlot] = s.t;
        break;
      }
      ev('revive', 1.6, 0, pick.x, pick.z);
      s.events.push({ kind: 'reviveAlly', ally: pick.id });
      break;
    }
    case 'magnus': {
      // マグヌス: ねらった 所に 聖なる 十字の 陣(4秒・0.4秒 ごとに 中の 敵に)
      const g = target(8);
      const r = 2.8 * area;
      s.fields.push({ id: ++s.seq, x: g.x, z: g.z, r, t: 0, life: 4 * holyMods(s).field, next: 0, tech: tc, every: 0.4, mul: mul * 0.5, color: 0xfff0b0, fx: 'cross' });
      ev('field', r, 0, g.x, g.z);
      break;
    }
    case 'flowerfield': {
      // 千花天幕: 自分の まわりに 花の 陣(8秒)。中に いると 回復し 続け、中の 敵には 少しずつ
      const r = 3.6 * area;
      s.fields.push({ id: ++s.seq, x: p.x, z: p.z, r, t: 0, life: 8 * holyMods(s).field, next: 0, tech: tc, every: 0.5, mul: mul * 0.3, color: 0xff9ad8, fx: 'flower', healK: 0.03 * holyMods(s).heal });
      ev('field', r, 0, p.x, p.z);
      break;
    }
    // ===== ネクロマンサー(2026-11-30 PUNI)【案】 =====
    case 'summon': {
      // 影の 手下を 呼ぶ(2026-11-30 企画者): 自分の 体力を 使って 呼ぶ・使った 体力が 手下の 体力。前に 出る・同じ 種類は 1体 まで(古い 方は 消える)
      const kind = (RPG_SPECIAL[techName(tc.id)]?.minion ?? 'wolf') as MinionKind;
      const K = MINION[kind];
      const cost = Math.max(1, Math.round(p.maxHp * K.cost));
      if (p.hp <= cost) {
        // 体力が 足りない: 呼べない(待ち時間は もどす)
        s.events.push({ kind: 'mobFx', style: 'miss', x: p.x, z: p.z, dir: 0, r: 2.4, arc: 0 });
        s.techCd[s.techSlot] = s.t;
        break;
      }
      p.hp -= cost;
      s.events.push({ kind: 'mobFx', style: 'hpcost', x: p.x, z: p.z, dir: 0, r: cost, arc: 0 });
      const d0 = Math.min(1.8, wallDist(s, p.x, p.z, f, 1.8));
      const list = (s.minions ?? []).filter((m) => m.kind !== kind);
      // 杖の ランクで 手下の 体力が 増える(2026-11-30 企画者)
      const w = s.gear.weapon;
      const hp = Math.round(cost * (w && isStaff(w.name ?? '') ? ADV.gear.necroRank[w.rank] : 1));
      // 杖の 種類(2026-11-30 企画者): ランタン = 足が 速い・ドラゴンの 炎が 遠くまで／ほうき星 = 攻撃が 強い／業火 = やけど・赤い 炎／深淵 = 当てた 敵の 守りが 下がる(吸収は なし)
      const wn = w?.name ?? '';
      const N = ADV.gear.necroStaff;
      list.push({ id: ++s.seq, x: p.x + Math.cos(f) * d0, z: p.z + Math.sin(f) * d0, until: s.t + K.life, kind, big: kind === 'king', next: s.t + 0.5, mul: mul * K.mul * (wn === 'ほうき星の杖' ? N.cometMul : 1), tech: tc, hp, maxHp: hp, face: f, spd: wn === 'ランタンロッド' ? N.lanternSpeed : 1, reachK: wn === 'ランタンロッド' ? N.lanternReach : 1, onHit: wn === '業火の杖' ? 'burn' : wn === '深淵の杖' ? 'curse' : undefined, tint: wn === '業火の杖' ? 0xff4a1a : undefined });
      s.minions = list;
      ev('summon', K.r * 2.4, 0, p.x + Math.cos(f) * d0, p.z + Math.sin(f) * d0);
      break;
    }
    // ===== ソウルシード(2026-12-04 企画者「リンクベリーを ゲットすると 特別な スキル。もう一度 使うと 仲間を 回収。ステージが 変わるまで 体力は 継続」) =====
    case 'soulseed': {
      s.techCd[s.techSlot] = s.t + 1.5;
      const out = s.minions?.find((m) => m.kind === 'pet');
      if (out) {
        // もどす(体力を おぼえる)
        s.petHp = out.hp;
        s.minions = s.minions!.filter((m) => m !== out);
        s.events.push({ kind: 'soul', fx: 'back', x: out.x, z: out.z });
        break;
      }
      if (!s.petKind || s.petDead) {
        s.events.push({ kind: 'soul', fx: s.petDead ? 'down' : 'none', x: p.x, z: p.z });
        break;
      }
      const d0 = Math.min(1.6, wallDist(s, p.x, p.z, f, 1.6));
      (s.minions ??= []).push(makePet(s, p.x + Math.cos(f) * d0, p.z + Math.sin(f) * d0));
      s.events.push({ kind: 'soul', fx: 'out', x: p.x + Math.cos(f) * d0, z: p.z + Math.sin(f) * d0 });
      break;
    }
    case 'sleeporb': {
      // 万象ねむりぷに玉: 大きな ゆっくりの 玉。はじけた まわりの 雑魚を 眠らせる
      shootOrb(s, f, mul * 1.2, tc, { len: 8, speed: 7, big: true, splash: 2.6 });
      s.shots[s.shots.length - 1].sleep = true;
      ev('orb', 1);
      break;
    }
    case 'waterfield': {
      // ぷにトラップ(2026-11-30 企画者「水に しよう。水っぽい エフェクトで」): ねらった 所に ぷにぷにの 水たまり。ふんだ 敵は 足が 遅く なる
      const g = target(ADV.tech.field.reach);
      const r = ADV.tech.field.r * area;
      s.fields.push({ id: ++s.seq, x: g.x, z: g.z, r, t: 0, life: ADV.tech.field.life, next: 0, tech: { ...tc, element: '水', effect: '遅くする' }, color: 0x3ab8ff, fx: 'water' });
      ev('waterdrop', r, 0, g.x, g.z);
      break;
    }
    case 'poisonfield': {
      // 毒のしずく(2026-11-30 企画者「もっと 毒っぽい エフェクト」): ねらった 所に 毒の 沼(ふつうの 場と 同じ 強さ・どくに しやすい)
      const g = target(ADV.tech.field.reach);
      const r = ADV.tech.field.r * 0.8 * area;
      s.fields.push({ id: ++s.seq, x: g.x, z: g.z, r, t: 0, life: ADV.tech.field.life, next: 0, tech: tc, color: 0x7aff3a, fx: 'poison' });
      ev('poisondrop', r, 0, g.x, g.z);
      break;
    }
    case 'wire': {
      // 十字ワイヤー: ねらった 所に 紫の ワイヤー(中の 敵を 遅く する)(2026-11-29 企画者「もう少し せまく して 紫」)
      const g = target(ADV.tech.field.reach);
      const r = 2.3 * area;
      s.fields.push({ id: ++s.seq, x: g.x, z: g.z, r, t: 0, life: ADV.tech.field.life, next: 0, tech: tc, color: 0xa05aff });
      ev('field', r, 0, g.x, g.z);
      break;
    }
    case 'triple': {
      // 照準ライン: 魔法の 玉を 3発 続けて まっすぐ(0.12秒 ごと)(2026-11-29 企画者「ビーム じゃなくて 魔法 3発」)
      s.orbQ = { next: s.t, left: 3, mul: mul * 0.75, tech: tc };
      ev('orb', 1);
      break;
    }
    case 'firefield': {
      // ファイアフィールド: ねらった 所を 5秒 燃やす(0.35秒 ごとに 当たる・やけど)
      const g = target(8);
      // 2026-11-29 企画者「レベル 低い 技 なので もう少し 狭く」2.8 → 1.9
      const r = 1.9 * area;
      s.fields.push({ id: ++s.seq, x: g.x, z: g.z, r, t: 0, life: 5, next: 0, tech: tc, every: 0.35, mul: mul * 0.4 });
      ev('field', r, 0, g.x, g.z);
      break;
    }
    case 'meteor': {
      // ねらった 所に 予告 → 0.9秒 あとに 隕石(まわりを ふらつかせる)
      const g = target(8);
      // 2026-11-29 企画者「メテオも もっと 範囲 小さく」2.8 → 2.0
      addBlast(s, 0.9, g.x, g.z, 2.0 * area, mul * 2.0, tc, 'meteor', 1.0);
      ev('meteor', 2.0 * area, 0, g.x, g.z);
      break;
    }
    case 'burst': {
      // ためた 長さで 大きく・強く(ためきると いちばん)
      const ch = s.charge ?? 0;
      const r = (2.4 + 2.2 * ch) * area;
      hitAll(inCircle(s, p.x, p.z, r), 1 + 1.4 * ch);
      hitCrates(s, (x, z) => Math.hypot(x - p.x, z - p.z) < r + 1, mul * (1 + 1.4 * ch));
      ev('manaburst', r);
      break;
    }
    case 'bomb': {
      // 前に 爆弾 → 1.3秒 あとに 大爆発
      const d = Math.min(2.4, wallDist(s, p.x, p.z, f, 2.4));
      addBlast(s, 1.3, p.x + Math.cos(f) * d, p.z + Math.sin(f) * d, 3.0 * area, mul * 1.8, tc, 'bomb');
      ev('bomb', 3.0 * area);
      break;
    }
    case 'lockon': {
      // 終端狙撃陣: ねらった 所(半径 3.6)に 3秒 雷の 嵐。0.25秒 ごとに 中の 敵 ぜんぶに 当たる(2026-11-29 企画者「雷の 範囲技に」)
      const g = target(9);
      const r = 3.6 * area;
      s.fields.push({ id: ++s.seq, x: g.x, z: g.z, r, t: 0, life: 3, next: 0, tech: tc, every: 0.25, mul: mul * 0.45, color: 0xffe24a, fx: 'thunder' });
      ev('lockon', r, 0, g.x, g.z);
      break;
    }
    case 'snake': {
      // 蛇行黒閃: 大きな 闇の 矢が 蛇の ように くねり ながら 進み、通った 敵を ぜんぶ つらぬく(2026-11-29 企画者「ビーム じゃなくて 矢」)
      const sp = 14;
      const len = 18; // 13 → 18(2026-11-29 企画者「射程 もう少し 伸ばして 良い」)
      s.shots.push({ id: ++s.seq, x: p.x + Math.cos(f) * 0.8, z: p.z + Math.sin(f) * 0.8, vx: Math.cos(f) * sp, vz: Math.sin(f) * sp, r: 1.5, life: len / sp, mul: mul * 1.1, tech: tc, pierce: [], art: 'arrowsnake', wave: { dir: f, amp: 0.9, freq: 7, t: -Math.PI / 14, speed: sp } }); // 2026-11-29 企画者「もっと 大きく」→ 矢も くねりも 大きく
      ev('charged', 1);
      break;
    }
    case 'charged': {
      // 引きしぼった 長さで 強く(ためきると 太く 長く)
      const ch = s.charge ?? 0;
      const k = 1 + 1.6 * ch;
      shootArrow(s, f, mul * 1.1 * k, tc, { len: 9 + ch * 5, speed: 22, pierce: true, big: ch >= 1 });
      ev('charged', ch);
      break;
    }
    // ===== 拳闘士(2026-11-28) =====
    case 'jabs':
      // 拳の 気弾を 2発(左・右)。遠くへ 届く(2026-11-28 企画者「遠くへ 届く 拳」)
      for (let i = 0; i < 2; i++) {
        const a = f + (i ? -0.08 : 0.08);
        const sp = 13;
        s.shots.push({ id: ++s.seq, x: p.x + Math.cos(a) * 0.8, z: p.z + Math.sin(a) * 0.8, vx: Math.cos(a) * sp, vz: Math.sin(a) * sp, r: 0.5, life: 0.42 + i * 0.04, mul: mul * 0.65, tech: tc, art: 'fist' });
      }
      ev('jabs', 1.6);
      break;
    case 'tackle':
      // 肩から 体当たり: ぶつかった 敵を 大きく ふき飛ばす
      s.dash = { until: s.t + 4.5 / 15, hit: [], mul, speed: 15, knock: 11 };
      ev('tackle', 1.0, 4.5);
      break;
    case 'stomp': {
      // 跳んで 踏みつけ: まわりを ふらつかせる
      const r = 3.3 * area;
      const list = inCircle(s, p.x, p.z, r);
      hitAll(list, 0.9);
      for (const m of list) if (m.act !== 'dead') m.stunUntil = Math.max(m.stunUntil ?? 0, s.t + 0.9);
      hitCrates(s, (x, z) => Math.hypot(x - p.x, z - p.z) < r + 1, mul * 0.9);
      ev('stomp', r);
      break;
    }
    case 'upper': {
      // 打ち上げ: 前の 敵を 浮かせて 動けなく する
      const list = inCone(s, p.x, p.z, f, 1.9, 0.8);
      hitAll(list, 2.0);
      for (const m of list) if (m.act !== 'dead' && !isBoss(m)) m.stunUntil = Math.max(m.stunUntil ?? 0, s.t + 1.3);
      ev('upper', 1.9);
      break;
    }
    case 'hopcombo':
      // 跳ねながら 3回: 1回ごとに 前へ
      s.combo = { left: 3, next: s.t, mul: mul * 0.6, step: 0.9, every: 0.17 };
      ev('hopcombo', 2.0);
      break;
    case 'lariat':
      // グリットプレス(2026-11-30 企画者): 腕を 広げて クルクル 回り、まわりを 3回 なぎはらう
      s.combo = { left: 3, next: s.t + 0.05, mul: mul * 0.7, ring: 2.8 * area, every: 0.28, lariat: true };
      s.spinUntil = s.t + 0.95;
      ev('lariat', 2.8 * area);
      break;
    case 'spinhook':
      // 回りながら フック 2回(まわり ぜんぶ)
      s.combo = { left: 2, next: s.t, mul: mul * 0.7, ring: 2.6 * area, every: 0.16 };
      ev('spinhook', 2.6 * area);
      break;
    case 'heavy': {
      // ためて 放つ 重い ストレート(2026-11-28 企画者「ためて 放つ 一撃」): 押して いた 長さで 強く なる。ためきると 前へ 衝撃波が 飛ぶ
      const ch = s.charge ?? 0;
      const k = 1 + (ADV.charge.max - 1) * ch;
      const list = inCone(s, p.x, p.z, f, 2.6, 0.75);
      hitAll(list, 1.2 * k);
      if (ch >= 1) {
        const sp = 12;
        s.shots.push({ id: ++s.seq, x: p.x + Math.cos(f) * 1.2, z: p.z + Math.sin(f) * 1.2, vx: Math.cos(f) * sp, vz: Math.sin(f) * sp, r: 1.1, life: 0.6, mul: mul * 1.6, tech: tc, pierce: list.map((m) => m.id), art: 'fistbig' });
      }
      for (const m of list) if (!isBoss(m)) {
        m.vx += Math.cos(f) * 12;
        m.vz += Math.sin(f) * 12;
      }
      hitCrates(s, inConeAt(p.x, p.z, f, 2.6, 0.75), mul * 1.2 * k);
      ev('heavy', 2.6 + ch * 1.5, ch);
      break;
    }
    case 'dashcut': {
      // 瞬歩斬り: ねらった 敵の 手前まで 素早く 走って、着いたら 斬る(2026-11-28 企画者「素早く 前に ダッシュしてから 切る 技」)
      const m = s.aimed ? aimedMob(s, f, 7) : nearestMob(s, 7);
      const d = m ? Math.max(0.3, Math.hypot(m.x - p.x, m.z - p.z) - 1.3) : 4;
      if (m) p.face = Math.atan2(m.z - p.z, m.x - p.x);
      const sp = 22;
      s.dash = { until: s.t + Math.min(6, d) / sp, hit: [], mul, speed: sp, cut: true };
      ev('dashcut', 0.9, Math.min(6, d));
      break;
    }
    case 'through':
      // 敵の 間を 走りぬける(速く 長く。通った 敵を ぜんぶ)
      s.dash = { until: s.t + 6 / 20, hit: [], mul, speed: 20 };
      ev('through', 0.9, 6);
      break;
    case 'thrust': {
      // 一歩 踏みこんで 細く 長く 突く。つらぬいて 遠くへ 飛ばす
      moveBy(s, p, Math.cos(f) * 1.0, Math.sin(f) * 1.0, ADV.player.r);
      const len = Math.max(1, wallDist(s, p.x, p.z, f, 5));
      const list = inLine(s, p.x, p.z, f, len, 0.55 * area);
      hitAll(list, 1.25);
      for (const m of list) if (!isBoss(m)) {
        m.vx += Math.cos(f) * 9;
        m.vz += Math.sin(f) * 9;
      }
      ev('thrust', 0.55, len);
      break;
    }
    case 'flurry': {
      // ねらった 敵の まわりに 残像 → 4回(その 場所を 斬る)
      const g = target(7);
      s.combo = { left: RPG_SPECIAL[techName(tc.id)]?.combo ?? 4, next: s.t + 0.05, mul: mul * 0.5, at: g };
      ev('flurry', 1.6, 0, g.x, g.z);
      break;
    }
    case 'xcut': {
      // はなれた 敵の 場所に X の 斬撃(2回 当たる)
      const g = target(7);
      const list = inCircle(s, g.x, g.z, 1.9 * area);
      hitAll(list, 0.75);
      hitAll(list.filter((m) => m.act !== 'dead'), 0.75);
      ev('xcut', 1.9 * area, 0, g.x, g.z);
      break;
    }
    case 'iai': {
      // ためて 一瞬で 大きく 斬りはらう(とても 強い)
      const r = 3.8 * area;
      hitAll(inCone(s, p.x, p.z, f, r, 1.0), 2.2);
      hitCrates(s, inConeAt(p.x, p.z, f, r, 1.0), mul * 2.2);
      ev('iai', r);
      break;
    }
    case 'wave': {
      // 敵を つらぬいて 進む 巨大な 斬撃
      const sp = 11;
      s.shots.push({ id: ++s.seq, x: p.x + Math.cos(f) * 1, z: p.z + Math.sin(f) * 1, vx: Math.cos(f) * sp, vz: Math.sin(f) * sp, r: 1.3, life: 1.1, mul: mul * 1.1, tech: tc, pierce: [], art: 'big' });
      ev('skywave', 1.3);
      break;
    }
    case 'storm': {
      // 2026-11-28 企画者「千雷一刀が 分かりにくい」→ まわりの 敵に 1体ずつ 順番に 雷が 落ちる(近い 順)。敵が いなければ まわりに 落ちる
      const r = 8.5 * area;
      const list = inCircle(s, p.x, p.z, r).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z));
      const spots = list.length
        ? list.map((m) => ({ id: m.id, x: m.x, z: m.z }))
        : [0, 1, 2, 3, 4].map((i) => ({ id: -1, x: p.x + Math.cos(f + i * 1.26) * 3, z: p.z + Math.sin(f + i * 1.26) * 3 }));
      s.storm = { left: spots, next: s.t + 0.05, mul: mul * 1.1, tech: tc };
      ev('storm', r);
      break;
    }
  }
}

/** 弾・場・とっしん・連続 打ち・状態の 時間を すすめる */
function stepTechs(s: AdvState, dt: number): void {
  const p = s.player;
  const T = ADV.tech;
  // ネクロマンサー: 影の 手下は 近くの 敵へ 向かって 攻撃(敵が いない 時は 自分の 前へ)
  if (s.minions?.length) {
    const buff = s.t < s.atkUpUntil ? ADV.tech.buff.up : 1;
    for (const mi of s.minions) {
      const K = MINION[mi.kind];
      if (mi.kind === 'escort') {
        escortStep(s, mi, dt);
        continue;
      }
      const t = nearestMobFrom(s, mi.x, mi.z, mi.kind === 'dragon' ? 9 : 8);
      // ふだんの 場所: ゴーレム = 自分の 前・狼 = 前の 左・キング = 前の 右・ドラゴン = うしろ
      // 手下に した 雑魚(ソウルシード): 自分の うしろ 少し 横
      const side = mi.kind === 'wolf' ? 0.9 : mi.kind === 'king' || mi.kind === 'knight' ? -0.9 : mi.kind === 'pet' ? 0.8 : 0;
      const fw = mi.kind === 'dragon' ? -1.4 : mi.kind === 'pet' ? -1.2 : 1.5;
      const far = mi.kind === 'dragon' || !!mi.ranged;
      let tx = p.x + Math.cos(p.face) * fw + Math.cos(p.face + Math.PI / 2) * side;
      let tz = p.z + Math.sin(p.face) * fw + Math.sin(p.face + Math.PI / 2) * side;
      let stop = 0.6;
      if (t) {
        mi.face = Math.atan2(t.z - mi.z, t.x - mi.x);
        if (far) {
          // ドラゴン: 少し はなれて 炎の 玉(遠くから 撃つ 雑魚も)
          const dd = Math.hypot(t.x - mi.x, t.z - mi.z);
          const keep = mi.ranged ? Math.max(2.5, (mi.reach ?? 6) - 1.5) : 4.5;
          tx = t.x - Math.cos(mi.face) * keep;
          tz = t.z - Math.sin(mi.face) * keep;
          stop = dd > 3 && dd < 6 ? 99 : 0.4;
        } else {
          tx = t.x;
          tz = t.z;
          stop = (mi.reach ?? K.reach) * 0.8;
        }
      }
      const d = Math.hypot(tx - mi.x, tz - mi.z);
      if (d > stop) {
        const k = Math.min(1, (K.speed * (mi.spd ?? 1) * dt) / d);
        const nx = mi.x + (tx - mi.x) * k;
        const nz = mi.z + (tz - mi.z) * k;
        if (fits(s.floor, nx, nz, 0.3)) {
          mi.x = nx;
          mi.z = nz;
        }
        if (!t) mi.face = Math.atan2(tz - mi.z, tx - mi.x);
      } else if (!t) mi.face = p.face;
      if (!t || s.t < mi.next) continue;
      const td = Math.hypot(t.x - mi.x, t.z - mi.z);
      if (far) {
        const reachD = mi.ranged ? mi.reach ?? 6 : K.reach * (mi.reachK ?? 1);
        if (td < reachD + mobR(t) && lineOfSight(s.floor, mi.x, mi.z, t.x, t.z)) {
          mi.next = s.t + (mi.every ?? K.every);
          const a = mi.face;
          const sp = 10;
          if (mi.ranged) {
            // 手下に した 雑魚の 弾
            s.shots.push({ id: ++s.seq, x: mi.x + Math.cos(a) * 0.6, z: mi.z + Math.sin(a) * 0.6, vx: Math.cos(a) * sp, vz: Math.sin(a) * sp, r: 0.35, life: (reachD + 1) / sp, mul: mi.mul * buff, tech: mi.tech, art: 'small' });
            s.events.push({ kind: 'mobFx', style: 'pethit', x: mi.x, z: mi.z, dir: a, r: 0.6, arc: mi.id });
          } else {
            s.shots.push({ id: ++s.seq, x: mi.x + Math.cos(a) * 0.7, z: mi.z + Math.sin(a) * 0.7, vx: Math.cos(a) * sp, vz: Math.sin(a) * sp, r: 0.45, life: (reachD + 1) / sp, mul: mi.mul * buff, tech: mi.tech, art: 'dragonfire', splash: 1.3, boom: true, onHit: mi.onHit === 'burn' ? 'burn' : undefined });
            s.events.push({ kind: 'mobFx', style: 'dragonbreath', x: mi.x, z: mi.z, dir: a, r: 1, arc: 0 });
          }
        }
      } else if (td < (mi.reach ?? K.reach) + mobR(t)) {
        mi.next = s.t + (mi.every ?? K.every);
        t.awake = true;
        // 手下に した 雑魚: 敵の 方を 向いて 打つ 動き(2026-12-04 企画者「ちゃんと 攻撃してる 感じで」)
        if (mi.kind === 'pet') {
          mi.face = Math.atan2(t.z - mi.z, t.x - mi.x);
          s.events.push({ kind: 'mobFx', style: 'pethit', x: mi.x, z: mi.z, dir: mi.face, r: 0.6, arc: mi.id });
        }
        damage(s, p, t, mi.mul * buff, mi.tech);
        minionExtra(s, mi, t);
        // 影の 剣士: 剣の ひとふりで まわりの 敵も 切る
        if (mi.kind === 'knight')
          for (const o of inCircle(s, t.x, t.z, 1.5))
            if (o !== t) {
              o.awake = true;
              damage(s, p, o, mi.mul * buff * 0.7, mi.tech);
              minionExtra(s, mi, o);
            }
        s.events.push({ kind: 'mobFx', style: 'minionhit', x: t.x, z: t.z, dir: mi.face, r: mi.kind === 'golem' || mi.kind === 'king' ? 1.6 : mi.kind === 'knight' ? 1.5 : 0.9, arc: mi.kind === 'golem' ? 1 : mi.kind === 'knight' ? 2 : 0 });
      }
    }
    // 手下に した 雑魚: 倒れたら 次の ステージまで 出せない・自分が 倒れたら 体力を おぼえて もどる
    for (const mi of s.minions)
      if (mi.kind === 'pet') {
        // 真珠姫: ときどき 自分を 回復(2026-12-04 企画者「仲間に すると 回復の 魔法で 助けて くれる」)【仮】6秒 ごと・最大 体力の 8%
        const ph = mi.mob ? MOB_KINDS[mi.mob].petHeal : undefined;
        if (ph && mi.hp > 0 && p.act !== 'dead' && p.hp < p.maxHp && s.t >= (mi.healAt ?? 0)) {
          mi.healAt = s.t + PET_HEAL_EVERY;
          const got = Math.min(p.maxHp - p.hp, Math.max(1, Math.round(p.maxHp * ph * (mi.rare ? TAME.rareK : 1))));
          p.hp += got;
          s.events.push({ kind: 'heal', amount: got, x: p.x, z: p.z });
        }
        if (mi.hp <= 0) {
          s.petDead = true;
          s.petHp = 0;
          s.events.push({ kind: 'petDown', x: mi.x, z: mi.z });
        } else if (p.act === 'dead') s.petHp = mi.hp;
      }
    // 亀が やられた
    for (const mi of s.minions)
      if (mi.kind === 'escort' && mi.hp <= 0 && s.turtle?.state === 'follow') {
        s.turtle.state = 'dead';
        s.events.push({ kind: 'turtle', what: 'dead' });
      }
    // 亀は 自分が 倒れても のこる(起きたら また ついて くる)
    s.minions = s.minions.filter((mi) => mi.until > s.t && mi.hp > 0 && (p.act !== 'dead' || mi.kind === 'escort'));
  }
  // 僧侶: まわりを 回る 光の 玉(ふれた 敵に 0.4秒 ごと)
  if (s.orbits) {
    const ob = s.orbits;
    if (s.t >= ob.until || p.act === 'dead') s.orbits = null;
    else
      for (let i = 0; i < ob.n; i++) {
        const a = s.t * 4 + (i / ob.n) * Math.PI * 2;
        const ox = p.x + Math.cos(a) * ob.r;
        const oz = p.z + Math.sin(a) * ob.r;
        const m = inCircle(s, ox, oz, 0.55)[0];
        if (!m) continue;
        // 当たったら ダメージを 与えて 消える(のこりは また 等間隔に)
        m.awake = true;
        damage(s, p, m, ob.mul, MAGIC_JAB);
        s.events.push({ kind: 'mobFx', style: 'orbpop', x: ox, z: oz, dir: 0, r: 0.8, arc: ob.color ?? 0 });
        ob.n--;
        if (ob.n <= 0) s.orbits = null;
        break;
      }
  }
  // 僧侶: 回復の 玉(self = 自分へ・float = 投げた 先に 漂って、だれかが ふれると 回復)
  if (s.healOrbs?.length) {
    for (const o of s.healOrbs) {
      o.t += dt;
      const dx = p.x - o.x;
      const dz = p.z - o.z;
      const d = Math.hypot(dx, dz);
      if (o.mode === 'float') {
        // 投げた 先へ 飛んで、そこで ふわふわ 漂う(12秒)。ふれたら 回復
        const gx = (o.tx ?? o.x) - o.x;
        const gz = (o.tz ?? o.z) - o.z;
        o.vx += (gx * 6 - o.vx) * Math.min(1, dt * 6);
        o.vz += (gz * 6 - o.vz) * Math.min(1, dt * 6);
        o.x += o.vx * dt;
        o.z += o.vz * dt;
        const mi = s.minions?.find((m) => m.hp > 0 && Math.hypot(m.x - o.x, m.z - o.z) < 0.9);
        // オンラインの 仲間も ふれると とれる
        const mate = (s.allies ?? []).find((a) => a.act !== 'dead' && Math.hypot(a.x - o.x, a.z - o.z) < 1.0);
        if (o.t > 0.35 && d < 0.9) {
          if (p.act !== 'dead') heal(s, o.amt);
          o.t = 99;
        } else if (o.t > 0.35 && mate) {
          healMate(s, mate, o.amt);
          o.t = 99;
        } else if (o.t > 0.35 && mi) {
          healMinion(s, mi, o.amt);
          o.t = 99;
        } else if (o.t > 12) o.t = 99;
        continue;
      }
      // オンラインの 仲間へ 向かう 玉(仲間が いなく なったら 自分へ)
      const mate = o.toAlly ? (s.allies ?? []).find((a) => a.id === o.toAlly && a.act !== 'dead') : undefined;
      if (o.toAlly && !mate) o.toAlly = undefined;
      if (mate) {
        const mx = mate.x - o.x;
        const mz = mate.z - o.z;
        const md = Math.hypot(mx, mz);
        const sp = 7 + o.t * 14;
        o.vx += ((mx / Math.max(0.01, md)) * sp - o.vx) * Math.min(1, dt * 8);
        o.vz += ((mz / Math.max(0.01, md)) * sp - o.vz) * Math.min(1, dt * 8);
        o.x += o.vx * dt;
        o.z += o.vz * dt;
        if ((o.t > 0.2 && md < 0.8) || o.t > 3) {
          healMate(s, mate, o.amt);
          o.t = 99;
        }
        continue;
      }
      // 手下へ 向かう 玉(手下が 消えたら 自分へ)
      const pal = o.to ? s.minions?.find((m) => m.id === o.to && m.hp > 0) : undefined;
      if (o.to && !pal) o.to = undefined;
      if (pal) {
        const mx = pal.x - o.x;
        const mz = pal.z - o.z;
        const md = Math.hypot(mx, mz);
        if (o.t > 0.25) {
          const sp = 7 + o.t * 14;
          o.vx += ((mx / Math.max(0.01, md)) * sp - o.vx) * Math.min(1, dt * 8);
          o.vz += ((mz / Math.max(0.01, md)) * sp - o.vz) * Math.min(1, dt * 8);
        } else {
          o.vx *= Math.exp(-dt * 6);
          o.vz *= Math.exp(-dt * 6);
        }
        o.x += o.vx * dt;
        o.z += o.vz * dt;
        if ((o.t > 0.25 && md < 0.7) || o.t > 3) {
          healMinion(s, pal, o.amt);
          o.t = 99;
        }
        continue;
      }
      if (o.t > 0.25) {
        // 追いかける(だんだん 速く)
        const sp = 7 + o.t * 14;
        o.vx += ((dx / Math.max(0.01, d)) * sp - o.vx) * Math.min(1, dt * 8);
        o.vz += ((dz / Math.max(0.01, d)) * sp - o.vz) * Math.min(1, dt * 8);
      } else {
        o.vx *= Math.exp(-dt * 6);
        o.vz *= Math.exp(-dt * 6);
      }
      o.x += o.vx * dt;
      o.z += o.vz * dt;
      if ((o.t > 0.25 && d < 0.6) || o.t > 2.5) {
        if (p.act !== 'dead') heal(s, o.amt);
        o.t = 99;
      }
    }
    s.healOrbs = s.healOrbs.filter((o) => o.t < 99);
  }
  // RIOT 王者の爪: 炎の 斬撃を 0.22秒 ごとに 3発(1発ごとに 振る 向きが 変わる)
  if (s.clawQ && s.t >= s.clawQ.next) {
    const q = s.clawQ;
    if (p.act !== 'dead') {
      const sp = 14;
      const f = p.face;
      if (q.fist) {
        // でかい 拳: 左右 交互に 少し ずらして 飛ぶ
        const off = q.n % 2 ? -0.5 : q.n ? 0.5 : 0;
        const ox = -Math.sin(f) * off;
        const oz = Math.cos(f) * off;
        s.shots.push({ id: ++s.seq, x: p.x + Math.cos(f) * 1.0 + ox, z: p.z + Math.sin(f) * 1.0 + oz, vx: Math.cos(f) * 13, vz: Math.sin(f) * 13, r: 1.0, life: 10 / 13, mul: q.mul, tech: q.tech, pierce: [], art: 'gritfist' });
        s.events.push({ kind: 'mobFx', style: 'fistcast', x: p.x, z: p.z, dir: f, r: 1, arc: q.n });
      } else {
        s.shots.push({ id: ++s.seq, x: p.x + Math.cos(f) * 1.1, z: p.z + Math.sin(f) * 1.1, vx: Math.cos(f) * sp, vz: Math.sin(f) * sp, r: 1.4, life: 11 / sp, mul: q.mul, tech: q.tech, pierce: [], art: 'firewave', onHit: 'burn' });
        s.events.push({ kind: 'mobFx', style: 'clawcast', x: p.x, z: p.z, dir: f, r: 1.4, arc: q.n });
      }
    }
    q.n++;
    q.left--;
    q.next = s.t + (q.fist ? 0.3 : 0.22) * (q.fist && s.heavyFist ? ADV.heavyFist.every : 1);
    if (q.left <= 0) s.clawQ = null;
  }
  // 潮の壁: 敵が ぶつかると はじけて 押し返す・時間で 消える
  if (s.tideWall) {
    const w = s.tideWall;
    const hit = s.mobs.find((m) => m.act !== 'dead' && Math.hypot(m.x - w.x, m.z - w.z) < w.r + mobR(m));
    if (hit || s.t >= w.until) {
      if (hit) {
        for (const m of inCircle(s, w.x, w.z, w.r + 1.2)) {
          m.awake = true;
          damage(s, p, m, w.mul, w.tech);
          if (!isBoss(m)) {
            const a = Math.atan2(m.z - w.z, m.x - w.x);
            m.vx += Math.cos(a) * 10;
            m.vz += Math.sin(a) * 10;
          }
        }
      }
      s.events.push({ kind: 'mobFx', style: 'tideburst', x: w.x, z: w.z, dir: 0, r: hit ? 1.6 : 0.8, arc: 0 });
      s.tideWall = null;
    }
  }
  // 魔法使い: 続けて 撃つ 魔法の 玉
  if (s.orbQ && s.t >= s.orbQ.next) {
    const q = s.orbQ;
    if (p.act !== 'dead') shootOrb(s, p.face, q.mul, q.tech, { len: 8, speed: 13, splash: 1.3 });
    q.left--;
    q.next = s.t + 0.12;
    if (q.left <= 0) s.orbQ = null;
  }
  // 魔法使い: 時間差の 爆発
  if (s.blasts?.length) {
    for (const b of s.blasts) {
      if (s.t < b.at) continue;
      for (const m of inCircle(s, b.x, b.z, b.r)) {
        m.awake = true;
        damage(s, p, m, b.mul, b.tech);
        if (b.stun && !isBoss(m) && m.act !== 'dead') m.stunUntil = Math.max(m.stunUntil ?? 0, s.t + b.stun);
      }
      hitCrates(s, (x, z) => Math.hypot(x - b.x, z - b.z) < b.r + 1, b.mul);
      s.events.push({ kind: 'mobFx', style: 'blast', x: b.x, z: b.z, dir: 0, r: b.r, arc: ['meteor', 'bomb', 'lockon', 'echo'].indexOf(b.fx) });
      b.at = Infinity;
    }
    s.blasts = s.blasts.filter((b) => b.at !== Infinity);
  }
  // 弓矢: 罠を ふんだら まわりの 雑魚を 止める(ボスには 効かない)
  if (s.traps?.length) {
    const TR = ADV.trap;
    for (const tr of s.traps) {
      const step = s.mobs.find((m) => m.act !== 'dead' && !isBoss(m) && Math.hypot(m.x - tr.x, m.z - tr.z) < tr.r + mobR(m));
      if (!step) continue;
      for (const m of inCircle(s, tr.x, tr.z, TR.snare)) {
        if (isBoss(m)) continue;
        m.awake = true;
        m.stunUntil = Math.max(m.stunUntil ?? 0, s.t + TR.stun);
        m.vx = m.vz = 0;
        s.events.push({ kind: 'mobFx', style: 'snared', x: m.x, z: m.z, dir: 0, r: 1, arc: TR.stun });
      }
      s.events.push({ kind: 'mobFx', style: 'trapsnap', x: tr.x, z: tr.z, dir: 0, r: TR.snare, arc: 0 });
      tr.until = 0;
    }
    s.traps = s.traps.filter((tr) => tr.until > s.t);
  }
  // 弓矢: 矢の 雨
  if (s.rain && s.t >= s.rain.next) {
    const rn = s.rain;
    for (const m of inCircle(s, rn.x, rn.z, rn.r)) {
      m.awake = true;
      damage(s, p, m, rn.mul, rn.tech);
    }
    s.events.push({ kind: 'mobFx', style: rn.zap ? 'thunderrain' : 'arrowrain', x: rn.x, z: rn.z, dir: 0, r: rn.r, arc: rn.left });
    rn.left--;
    rn.next = s.t + 0.12;
    if (rn.left <= 0) s.rain = null;
  }
  // 弓矢: 後ろへ すべる
  if (s.slide) {
    if (s.t >= s.slide.until || p.act === 'dead') s.slide = null;
    else moveBy(s, p, s.slide.vx * dt, s.slide.vz * dt, ADV.player.r);
  }
  // 黒影刃の 影: 1体ずつ 斬る
  if (s.shadows && s.t >= s.shadows.next) {
    const sh = s.shadows;
    const id = sh.ids.shift();
    const m = s.mobs.find((o) => o.id === id && o.act !== 'dead');
    if (m && p.act !== 'dead') {
      m.awake = true;
      damage(s, p, m, sh.mul * 0.9, DARK_JAB);
      // x,z = 敵・dir = 自分から 敵への 向き・r = きょり(影の すじ)
      s.events.push({ kind: 'mobFx', style: 'wshadow', x: m.x, z: m.z, dir: Math.atan2(m.z - p.z, m.x - p.x), r: Math.hypot(m.x - p.x, m.z - p.z), arc: sh.n++ });
    }
    sh.next = s.t + 0.12;
    if (!sh.ids.length) s.shadows = null;
  }
  // ネオンレイピアの 突き(0.1秒 ごと)
  if (s.thrusts && s.t >= s.thrusts.next) {
    const th = s.thrusts;
    if (p.act === 'dead') s.thrusts = null;
    else {
      for (const m of inBand(s, p.x, p.z, p.face, th.len, thrustHw(s))) {
        m.awake = true;
        damage(s, p, m, th.mul * 0.6);
      }
      hitCrates(s, inConeAt(p.x, p.z, p.face, th.len, 0.16), th.mul * 0.6);
      s.events.push({ kind: 'mobFx', style: 'wpierce', x: p.x, z: p.z, dir: p.face, r: th.len, arc: thrustHw(s) });
      th.left--;
      th.next = s.t + 0.1;
      if (th.left <= 0) s.thrusts = null;
    }
  }
  if (s.dash) {
    if (s.t >= s.dash.until || p.act === 'dead') {
      // 瞬歩斬り: 走り終わりに 前を 大きく 斬る
      if (s.dash.cut && p.act !== 'dead') {
        const tc = s.techs[s.techSlot] ?? undefined;
        for (const m of inCone(s, p.x, p.z, p.face, 2.6, 1.2)) {
          m.awake = true;
          damage(s, p, m, s.dash.mul * 1.3, tc);
        }
        hitCrates(s, inConeAt(p.x, p.z, p.face, 2.6, 1.2), s.dash.mul * 1.3);
        s.events.push({ kind: 'mobFx', style: 'dashcut', x: p.x, z: p.z, dir: p.face, r: 2.6, arc: 1.2 });
      }
      s.dash = null;
    } else if (s.dash.cut) moveBy(s, p, Math.cos(p.face) * s.dash.speed * dt, Math.sin(p.face) * s.dash.speed * dt, ADV.player.r);
    else {
      moveBy(s, p, Math.cos(p.face) * s.dash.speed * dt, Math.sin(p.face) * s.dash.speed * dt, ADV.player.r);
      if (s.dash.jab) hitCrates(s, (x, z) => Math.hypot(x - p.x, z - p.z) < T.rush.r + 1.1, s.dash.mul);
      for (const m of inCircle(s, p.x, p.z, T.rush.r)) {
        if (s.dash.hit.includes(m.id)) continue;
        s.dash.hit.push(m.id);
        m.awake = true;
        damage(s, p, m, s.dash.mul, s.dash.jab ? undefined : s.techs[s.techSlot] ?? undefined);
        if (s.dash.knock && !isBoss(m)) {
          m.vx += Math.cos(p.face) * s.dash.knock;
          m.vz += Math.sin(p.face) * s.dash.knock;
        }
      }
    }
  }
  if (s.storm && s.t >= s.storm.next) {
    const st = s.storm;
    const sp = st.left.shift()!;
    const m = sp.id >= 0 ? s.mobs.find((o) => o.id === sp.id && o.act !== 'dead') : undefined;
    const x = m?.x ?? sp.x;
    const z = m?.z ?? sp.z;
    s.events.push({ kind: 'mobFx', style: 'bolt', x, z, dir: 0, r: 1.5, arc: 0 });
    for (const o of inCircle(s, x, z, 1.4)) {
      o.awake = true;
      damage(s, p, o, st.mul, st.tech);
    }
    st.next = s.t + 0.14;
    if (!st.left.length) s.storm = null;
  }
  // 跳ねつき連撃: 前へ なめらかに すすむ(2026-11-28 企画者「瞬間移動は やめて」。1回ごとに とぶのを やめた)
  if (s.combo?.step && p.act !== 'dead') {
    const v = s.combo.step / (s.combo.every ?? ADV.tech.combo.every);
    moveBy(s, p, Math.cos(p.face) * v * dt, Math.sin(p.face) * v * dt, ADV.player.r);
  }
  if (s.combo && s.t >= s.combo.next) {
    const tc = s.techs[s.techSlot] ?? undefined;
    const last = s.combo.left === 1 && s.combo.finale;
    const at = s.combo.at;
    if (s.combo.step) {
      s.events.push({ kind: 'mobFx', style: 'hop', x: p.x, z: p.z, dir: p.face, r: 1, arc: 0 });
    }
    if (s.combo.ring) s.events.push({ kind: 'mobFx', style: s.combo.lariat ? 'lariatring' : 'hookring', x: p.x, z: p.z, dir: p.face, r: s.combo.ring, arc: 0 });
    if (at) s.events.push({ kind: 'mobFx', style: 'flurryhit', x: at.x, z: at.z, dir: s.rng() * Math.PI * 2, r: 1.6, arc: 0 });
    for (const m of at ? inCircle(s, at.x, at.z, 1.7) : s.combo.ring ? inCircle(s, p.x, p.z, s.combo.ring) : inCone(s, p.x, p.z, p.face, T.combo.range, T.combo.arc)) {
      m.awake = true;
      damage(s, p, m, s.combo.mul * (last ? s.combo.finale! : 1), tc);
    }
    if (last) s.events.push({ kind: 'mobFx', style: 'finale', x: p.x, z: p.z, dir: p.face, r: T.combo.range, arc: T.combo.arc });
    hitCrates(s, inConeAt(p.x, p.z, p.face, T.combo.range, T.combo.arc), s.combo.mul * (last ? s.combo.finale! : 1));
    s.combo.left--;
    s.combo.next = s.t + (s.combo.every ?? T.combo.every) * (s.punchNow ? ADV.heavyFist.every : 1);
    if (s.combo.left <= 0) s.combo = null;
  }
  for (const sh of s.shots) {
    // 2026-12-02 企画者「弓矢だと 鐘を 鳴らせない」→ 弾(矢・魔法の 玉)が 鐘・元栓の 上を 通っても 鳴らす/しめる
    if (s.puzzles.some((z) => z.bells || z.valve)) ringAt(s, (x, z) => Math.hypot(x - sh.x, z - sh.z) < sh.r + 0.9);
    if (sh.home) {
      // 近くの 敵へ 少しずつ 向きを 変える
      const t = nearestMobFrom(s, sh.x, sh.z, 7);
      if (t) {
        const sp = Math.hypot(sh.vx, sh.vz);
        const cur = Math.atan2(sh.vz, sh.vx);
        const want = Math.atan2(t.z - sh.z, t.x - sh.x);
        const k = sh.homeK ?? 7;
        const a = cur + Math.max(-k * dt, Math.min(k * dt, angDiff(want, cur)));
        sh.vx = Math.cos(a) * sp;
        sh.vz = Math.sin(a) * sp;
      }
    }
    if (sh.wave) {
      // 蛇の ように 左右へ くねり ながら 進む
      const w = sh.wave;
      w.t += dt;
      const a = w.dir + w.amp * Math.cos(w.t * w.freq);
      sh.vx = Math.cos(a) * w.speed;
      sh.vz = Math.sin(a) * w.speed;
    }
    sh.x += sh.vx * dt;
    sh.z += sh.vz * dt;
    sh.life -= dt;
    if (!passable(s.floor, sh.x, sh.z)) {
      sh.life = 0;
      hitCrates(s, (x, z) => Math.abs(x - sh.x) < CELL * 0.6 && Math.abs(z - sh.z) < CELL * 0.6, sh.mul);
    }
    if (sh.pierce) {
      // つらぬく 斬撃: 当てた 敵は 1回だけ・止まらない
      for (const m of inCircle(s, sh.x, sh.z, sh.r)) {
        if (sh.pierce.includes(m.id)) continue;
        sh.pierce.push(m.id);
        m.awake = true;
        damage(s, p, m, sh.mul, sh.tech);
        if (sh.onHit) weaponEvery(s, sh.onHit, m, sh.mul);
        // でかい 拳(巨拳三連弾): 大きく ふき飛ばす(ボスは ほぼ 動かない)
        if (sh.art === 'gritfist') {
          if (!isBoss(m)) (m.vx += sh.vx * 0.7), (m.vz += sh.vz * 0.7);
          s.events.push({ kind: 'mobFx', style: 'fisthit', x: m.x, z: m.z, dir: Math.atan2(sh.vz, sh.vx), r: 1.4, arc: 0 });
        }
      }
      // つらぬく 魔法の 玉は 届いた 先で はじける
      if (sh.splash && sh.life <= 0) orbPop(s, sh);
      continue;
    }
    const m = inCircle(s, sh.x, sh.z, sh.r)[0];
    if (m && sh.life > 0) {
      m.awake = true;
      damage(s, p, m, sh.mul, sh.tech);
      sh.life = 0;
      if (sh.onHit) weaponEvery(s, sh.onHit, m, sh.mul);
      // はじけて まわりの 敵にも(半分)
      if (sh.splash) orbPop(s, sh, m);
    } else if (sh.splash && sh.life <= 0) {
      // 届く 長さの 先で はじける
      orbPop(s, sh);
    }
  }
  s.shots = s.shots.filter((x) => x.life > 0);
  for (const f of s.fields) {
    f.t += dt;
    if (f.t >= f.next) {
      f.next = f.t + (f.every ?? T.field.every);
      if (f.healK && inField(f, p.x, p.z)) heal(s, Math.max(1, Math.round(p.maxHp * f.healK)));
      // 2026-12-04 企画者「仲間の モンスターにも 回復系の スキルは 回復 できる ように」→ 十字の 上の 手下(仲間に した 雑魚・影の 手下 など)も 回復
      if (f.healK) for (const mi of s.minions ?? []) if (mi.hp > 0 && mi.hp < mi.maxHp && inField(f, mi.x, mi.z)) healMinion(s, mi, Math.max(1, Math.round(mi.maxHp * f.healK)));
      // 2026-12-04 企画者「サンクチュアリも 手下や 友達も 回復するし、表示される ように」→ 場の 近くの オンラインの 仲間へ 回復を 送る
      // (仲間の スマホで 仲間 本人と、場の 上に いる 仲間の 手下が 回復。こちらの 画面にも 仲間の 上に +数字)
      if (f.healK && !f.remote)
        for (const a of s.allies ?? []) {
          if (a.act === 'dead' || Math.hypot(a.x - f.x, a.z - f.z) > f.r + 6) continue;
          const on = inField(f, a.x, a.z);
          const amt = on ? Math.min(Math.max(1, Math.round(a.maxHp * f.healK)), Math.max(0, a.maxHp - a.hp)) : 0;
          s.events.push({ kind: 'healAlly', ally: a.id, amt, area: { x: +f.x.toFixed(2), z: +f.z.toFixed(2), r: +f.r.toFixed(2), k: f.healK, ...(f.shape === 'cross' ? { cross: true } : {}) } });
          if (amt > 0) s.events.push({ kind: 'mobFx', style: 'minionheal', x: a.x, z: a.z, dir: 0, r: amt, arc: 0 });
        }
      // 回復 だけの 場(サンクチュアリ)は 敵に 何も しない(敵は 回復 しない)
      if (f.mul === 0) continue;
      for (const m of inCircle(s, f.x, f.z, f.r)) {
        m.awake = true;
        damage(s, p, m, f.mul ?? Math.max(T.minMul, f.tech.power / T.powDiv) * T.field.mul, f.tech);
        if (f.tech.effect === '遅くする' || f.tech.effect === 'なし') m.slowUntil = s.t + 0.6;
      }
    }
  }
  s.fields = s.fields.filter((f) => f.t < f.life);
  // やけど・どく
  for (const m of s.mobs) {
    if (m.act === 'dead' || m.talk !== undefined || !m.dotUntil || s.t > m.dotUntil || s.t < (m.dotTick ?? 0)) continue;
    m.dotTick = s.t + ADV.status.dotEvery;
    m.hp = Math.max(0, m.hp - (m.dotDmg ?? 1));
    s.events.push({ kind: 'hit', target: m.id, x: m.x, z: m.z, dmg: m.dotDmg ?? 1, crit: false });
    // 2026-12-16 企画者「ボス 倒れてから 変身しない」→ やけど・どくで 倒れても 魔王は 変身へ
    if (m.hp <= 0 && m.mobKind === 'maou') {
      m.dotUntil = 0;
      maouTalk(s, m);
      continue;
    }
    if (m.hp <= 0) {
      m.act = 'dead';
      m.actT = 0;
      s.kills++;
      killReward(s, m);
      s.events.push({ kind: 'die', id: m.id, x: m.x, z: m.z });
      dropFrom(s, m);
    }
  }
}

/**
 * 倒した 敵が 物を 落とす(2026-11-28 企画者「装備ドロップ 仕様」)。
 * 装備: 1体に 1回の 抽選(D〜S と なし の どれか 1つ)・1体から 最大 1個・天井 なし。
 * 回復の実は 別の 抽選(今まで どおり)
 */
function dropFrom(s: AdvState, m: Actor): void {
  // 2026-12-03 企画者「オンラインで 宝箱の 中身も、敵が ドロップ するのも みんなの 画面に。だれかが 拾ったら なくなる」
  // → みんなで 遊ぶ 時は ホストだけが 落とし物を 決めて みんなに 送る(仲間の スマホでは 出さない)
  if (s.netGuest) return;
  const n0 = s.drops.length;
  dropFrom0(s, m);
  if ((s.party ?? 1) > 1) for (const d of s.drops.slice(n0)) d.share = true;
}
function dropFrom0(s: AdvState, m: Actor): void {
  // 鏡の魔女の 分身は 何も 落とさない
  if (m.mobKind === 'kagamic') return;
  const tier: DropTier = !isBoss(m) ? 'mob' : isTopBoss(m) ? 'boss' : 'mid';
  const base = ADV.drop.table[tier];
  const want = ADV.drop.floorTotal[tier]?.[s.floorNo];
  const sum = base.reduce((a, b) => a + b, 0);
  const rank = rollGearRank(s, want != null ? base.map((v) => (v * want) / sum) : base);
  if (rank) putDrop(s, m.x, m.z, gearItem(s, rank));
  if (s.rng() < ADV.drop.herb) putDrop(s, m.x + (rank ? 0.6 : 0), m.z, { kind: 'herb', use: rollUse(s) });
  // レアモンスター: 良い 装備を もう 1つ(かならず)
  if (m.rare) putDrop(s, m.x - 0.6, m.z, gearItem(s, rollGearRank(s, RARE.gear) ?? 'B'));
  // ワールド3(ステージ 21〜): リンクベリーを 落とす(2026-12-04 企画者)
  if ((s.floorNo > ALLEY_TOP * 2 || s.devLink) && !isBoss(m) && s.rng() < LINK_DROP) putDrop(s, m.x, m.z + 0.6, { kind: 'herb', use: 'link' });
}
/** ワールド3 の 敵が リンクベリーを 落とす 確率【仮】 */
export const LINK_DROP = 0.15;

export type DropTier = 'mob' | 'mid' | 'boss';

/** ワールド4 の 回復の 物: ポーション の %(のこりは 救急箱)【仮】 */
export const W4_USE = { potion: 70 };

/** 回復の 物が 出た 時の 種類(木の実 80%・ポーション 16%・救急箱 4%)【仮】 */
export function rollUse(s: AdvState): UseKind {
  // 2026-12-01 強く なる アイテムも まれに 落ちる【仮】(よみがえりの葉は 落ちない)
  if (s.rng() < ADV.drop.buffUse) return (['candy', 'cookie', 'drink', 'gum'] as const)[Math.floor(s.rng() * 4)];
  // 2026-12-02 企画者「1Fから 10Fは 回復は きのみ だけ ドロップ」
  if (s.floorNo <= WEAPON_LOW.untilFloor) return 'berry';
  const r = s.rng() * 100;
  const [b, p] = ADV.drop.use;
  // 2026-12-03 企画者「ステージ 11〜20 は 回復は 木の実と ポーション だけ」(救急箱は 出ない)
  // 2026-12-04 企画者「21-30 も 回復アイテムは 救急箱は まだ 出さないで」
  if (s.floorNo <= WEAPON_LOW.w3Floor) return s.rng() * (b + p) < b ? 'berry' : 'potion';
  // 2026-12-15 企画者「(ワールド4 は) きのみ じゃなくて、ポーションと 救急箱で 出やすく しようか」→ 木の実 なし・ポーション 70%・救急箱 30%【仮】
  // 2026-12-15 ワールド5 も 同じ【仮】
  if (s.floorNo <= WEAPON_LOW.w5Floor) return r < W4_USE.potion ? 'potion' : 'kit';
  return r < b ? 'berry' : r < b + p ? 'potion' : 'kit';
}

/** 装備の ランクの 抽選(1回・排他)。table = D〜S の %。なし なら null */
export function rollGearRank(s: AdvState, table: readonly number[]): Rank | null {
  let q = s.rng() * 100;
  for (let i = 0; i < RANKS.length; i++) if ((q -= table[i] ?? 0) < 0) return RANKS[i];
  return null;
}

/** ランクが 決まった あと、落とす 装備を 1つ えらぶ(武器・アタマ・ヨロイ・オマモリ) */
/**
 * 階で 落とす 装備の 種類と ランクを しぼる(2026-12-02 企画者)。idx = 下から 何番目の 種類か(null = しぼらない)
 * 1〜10階: いちばん 下の 1種類・D〜B ／ 11〜20階: 下から 3種類(1・2種目 D〜B・3種目 D〜C で 出にくい)
 */
function floorPick(s: AdvState, rank: Rank): { rank: Rank; idx: number | null } {
  const r = RANKS.indexOf(rank);
  const clamp = (lo: number, hi: number) => RANKS[Math.max(lo, Math.min(hi, r))];
  if (s.floorNo <= WEAPON_LOW.untilFloor) return { rank: clamp(0, 2), idx: 0 };
  // 2026-12-02 企画者「ステージ 11〜20 で 落とす 装備は 下位 3種類。下位 2種の 方が 出やすくて ランクは D〜B。3種類目は 出にくく ランクは D か C」→ 1・2種目 各 40%(D〜B)・3種目 20%(D〜C)【仮】
  if (s.floorNo <= WEAPON_LOW.midFloor) {
    const r = s.rng();
    return r < 0.4 ? { rank: clamp(0, 2), idx: 0 } : r < 0.8 ? { rank: clamp(0, 2), idx: 1 } : { rank: clamp(0, 1), idx: 2 };
  }
  // 2026-12-04 企画者「21-30 まで 敵が ドロップする 武器、装備は 下位 3種類の D〜A」→ 3種類 同じ くらい(各 1/3)・D〜A【仮】
  if (s.floorNo <= WEAPON_LOW.w3Floor) return { rank: clamp(0, 3), idx: Math.floor(s.rng() * 3) };
  // 2026-12-07 企画者「ワールド4 の 落とす 武器装備は 下位 4種が C〜A」→ 4種類 同じ くらい(各 1/4)
  // 2026-12-15 企画者「ステージ4(ワールド4)で 出る 装備は 下位 4種の B から S に しよう」→ D・C は B に【仮】
  if (s.floorNo <= WEAPON_LOW.w4Floor) return { rank: clamp(2, 4), idx: Math.floor(s.rng() * 4) };
  // 2026-12-15 企画者「ワールド5 は 下位 5種の B から S ドロップで」→ 5種類 同じ くらい(各 1/5)・D・C は B に【仮】
  if (s.floorNo <= WEAPON_LOW.w5Floor) return { rank: clamp(2, 4), idx: Math.floor(s.rng() * 5) };
  return { rank, idx: null };
}

/** その ステージで 落とす 装備 1つ(テストでも 使う) */
export function gearItem(s: AdvState, rank0: Rank): AdvItem {
  const { rank, idx } = floorPick(s, rank0);
  const slots: GearSlot[] = s.weapons?.length ? ['weapon', 'head', 'armor', 'charm'] : ['head', 'armor', 'charm'];
  const slot = slots[Math.floor(s.rng() * slots.length)];
  const item: AdvItem & { kind: 'gear' } = { kind: 'gear', slot, rank };
  if (slot === 'weapon') {
    // 下の 階は 下の 武器 だけ(各ロールの idx 番目)。ガチャの 武器は 落ちない
    // 2026-12-01 企画者「敵が 落とす 武器は 装備 できない ものも 出て いい(オンラインで 交換 できる)」→ ぜんぶの ロールの 武器から
    const lists = Object.values(WEAPON_LIST);
    const pool = idx === null ? [...new Set(lists.flat())] : [...new Set(lists.map((l) => l[Math.min(idx, l.length - 1)]))];
    item.name = pool[Math.floor(s.rng() * pool.length)];
  }
  // 頭・体・お守り: 3D(お守りは 絵)が できた 物だけ 名前つき【仮】。しぼる 時は idx 番目(まだ ない 時は それより 下で いちばん 上)
  const named = (list: string[], ok: (n: string) => boolean): void => {
    const c = idx === null ? list.slice(0, 5).filter(ok) : list.slice(0, idx + 1).filter(ok).slice(-1);
    if (c.length) item.name = c[Math.floor(s.rng() * c.length)];
  };
  if (slot === 'head') named(HEAD_LIST, (n) => !!HEAD_MODEL[n]);
  if (slot === 'armor') named(BODY_LIST, (n) => !!BODY_MODEL[n]);
  if (slot === 'charm') named(CHARM_LIST, (n) => !!GEAR_ICON[n]);
  return item;
}

function putDrop(s: AdvState, x: number, z: number, item: AdvItem): void {
  const d: Drop = { id: ++s.seq, x, z, item };
  s.drops.push(d);
  s.events.push({ kind: 'drop', drop: d });
}

/** 置き物を こわした 時(と テスト): 装備 gearP・回復の実 herbP。装備の ランクは 階で しぼる【仮】 */
export function dropAt(s: AdvState, x: number, z: number, gearP: number, herbP: number): void {
  const D = ADV.drop;
  const r = s.rng();
  let item: AdvItem | null = null;
  if (r < gearP) {
    const top = D.cap.find(([upTo]) => s.floorNo <= upTo)![1];
    const w = D.rank.slice(0, top + 1);
    let q = s.rng() * w.reduce((a, b) => a + b, 0);
    let rank: Rank = 'D';
    for (let i = 0; i < w.length; i++) if ((q -= w[i]) < 0) {
      rank = RANKS[i];
      break;
    }
    item = gearItem(s, rank);
  } else if (r < gearP + herbP) item = { kind: 'herb', use: rollUse(s) };
  if (item) {
    putDrop(s, x, z, item);
    s.drops[s.drops.length - 1].share = true;
  }
}

/**
 * 擬人化RPG の 通常攻撃の 届く 範囲(2026-11-26 企画者「剣闘士にしては 広すぎる」「姿は 変わらないけど 進化したら 攻撃の 長さが 少し 広がる」)。
 * form = 進化(1〜3)【仮】
 */
export function rpgJabReach(role: string, form: number): { range: number; arc: number } {
  // 2026-11-27 企画者「レベル 低い 時は 前の 一マス ぐらいで いい」→ 1.8 → 1.2(敵の 大きさを 足して 約 1マス)
  // 2026-11-27 同じ日「攻撃が ほんの少しだけ 長く」→ 1.4。2026-11-28「剣士 ストリートソード なのに 範囲 広すぎ」→ 剣士 1.7/0.75 → 1.45/0.5
  // 同じ日「1番 下は 一マス 前 ぐらい」→ 剣士 1.45 → 1.1(敵の 大きさを 足して 約 1マス)
  // 弓矢: 矢が 遠くまで 飛ぶ(range = 飛ぶ 長さ)【仮】
  // 僧侶: 2.2/0.75 → 1.0/0.45(2026-11-30 企画者「通常攻撃 デカすぎ。僧侶は サポート。範囲 半分 以下」)
  const base = ({ 拳闘士: { range: 1.4, arc: 0.6 }, 剣士: { range: 1.1, arc: 0.5 }, 弓矢: { range: 6.5, arc: 0.2 }, 魔法使い: { range: 5, arc: 0.3 }, ネクロマンサー: { range: 4.5, arc: 0.3 }, 僧侶: { range: 1.0, arc: 0.45 } } as Record<string, { range: number; arc: number }>)[role] ?? { range: 1.4, arc: 0.6 };
  return { range: base.range + (form - 1) * 0.4, arc: base.arc };
}

/** 木箱を たたく(test = その 場所に 攻撃が とどくか)。こわれたら 通れる ように なり、物が 出る */
/** 装備して いる 武器の 打ち方(擬人化RPG の 時 だけ) */
const weaponStyle = (s: AdvState) => (s.weapons && s.gear.weapon?.name ? WEAPON_STYLE[s.gear.weapon.name] : undefined);

const ARROW_JAB: AdvTech = { id: 'punch', kind: 'jab', power: 7, cooldown: 0, element: '無', effect: 'なし', strength: '弱' };
/** 矢を 1本 飛ばす(弓矢)。art: arrow(ふつう)・arrowbig(大きい)。pierce = つらぬく */
function shootArrow(s: AdvState, a: number, mul: number, tech: AdvTech, o: { len?: number; speed?: number; pierce?: boolean; big?: boolean; home?: boolean; onHit?: Shot['onHit']; splash?: number; boom?: boolean } = {}): void {
  const p = s.player;
  const sp = o.speed ?? 18;
  const len = o.len ?? 7;
  s.shots.push({ id: ++s.seq, x: p.x + Math.cos(a) * 0.7, z: p.z + Math.sin(a) * 0.7, vx: Math.cos(a) * sp, vz: Math.sin(a) * sp, r: o.big ? 0.9 : 0.4, life: len / sp, mul, tech, pierce: o.pierce ? [] : undefined, art: o.big ? 'arrowbig' : 'arrow', home: o.home, onHit: o.onHit, splash: o.splash, boom: o.boom });
}
const ZAP_JAB: AdvTech = { id: 'punch', kind: 'jab', power: 7, cooldown: 0, element: '雷', effect: 'まひ', strength: '弱' };
const MAGIC_JAB: AdvTech = { id: 'punch', kind: 'jab', power: 7, cooldown: 0, element: '光', effect: 'なし', strength: '弱' };
/** 魔法の 玉を 1つ(魔法使い)。splash = 当たると はじける 広さ */
function shootOrb(s: AdvState, a: number, mul: number, tech: AdvTech, o: { len?: number; speed?: number; big?: boolean; splash?: number; home?: boolean; onHit?: Shot['onHit']; boom?: boolean; pull?: boolean; homeK?: number; split?: boolean; echo?: boolean; pierce?: boolean } = {}): void {
  const p = s.player;
  const sp = o.speed ?? 11;
  const len = o.len ?? 6;
  s.shots.push({ id: ++s.seq, x: p.x + Math.cos(a) * 0.7, z: p.z + Math.sin(a) * 0.7, vx: Math.cos(a) * sp, vz: Math.sin(a) * sp, r: o.big ? 0.7 : 0.5, life: len / sp, mul, tech, art: o.big ? 'orbbig' : 'orb', splash: o.splash, home: o.home, onHit: o.onHit, boom: o.boom, pull: o.pull, homeK: o.homeK, split: o.split, echo: o.echo, pierce: o.pierce ? [] : undefined });
}
/** 強化の 文字を 頭の 上に(ATK↑ など) */
function buffText(s: AdvState, texts: string[]): void {
  s.events.push({ kind: 'buffText', texts, x: s.player.x, z: s.player.z });
}

/** 倒れて いる 仲間(オンラインで【未実装】。今は ひとり なので いない) */
function fallenAllies(s: AdvState): { id: number; x: number; z: number }[] {
  // 2026-12-03 オンライン: 倒れて いる 仲間
  return (s.allies ?? []).filter((a) => a.act === 'dead');
}

/** 場の 中か(十字の 場は 十字の 上 だけ) */
function inField(f: Field, x: number, z: number): boolean {
  const dx = x - f.x;
  const dz = z - f.z;
  if (f.shape === 'cross') {
    const w = f.r * 0.28;
    return (Math.abs(dx) < w && Math.abs(dz) < f.r) || (Math.abs(dz) < w && Math.abs(dx) < f.r);
  }
  return Math.hypot(dx, dz) < f.r;
}

/** 僧侶の 杖の ちがい(ランク: 光が 広がる / 種類: ランタン 遠く・クリスタル 回復・時計塔 場が 長い・ほうき星 広く 強い) */
function holyMods(s: AdvState): { range: number; arc: number; add: number; mul: number; heal: number; field: number } {
  const w = s.gear.weapon;
  const R = ADV.gear.holyRank[w?.rank ?? 'D'];
  const n = w?.name ?? '';
  return {
    range: R,
    arc: R,
    add: n === 'ランタンロッド' ? 0.5 : 0,
    mul: n === 'ほうき星の杖' ? 1.3 : 1,
    heal: n === 'クリスタルロッド' ? 1.3 : 1,
    field: n === '時計塔の杖' ? 1.5 : 1,
  };
}

/** 魔法の 玉が はじける(まわりに 半分・深淵の杖は 引きこむ) */
function orbPop(s: AdvState, sh: Shot, skip?: Actor): void {
  const p = s.player;
  for (const o of inCircle(s, sh.x, sh.z, sh.splash!)) {
    if (o === skip) continue;
    o.awake = true;
    damage(s, p, o, sh.mul * 0.5, sh.tech);
    if (sh.pull && !isBoss(o)) {
      const a = Math.atan2(sh.z - o.z, sh.x - o.x);
      o.vx += Math.cos(a) * 9;
      o.vz += Math.sin(a) * 9;
      o.stunUntil = Math.max(o.stunUntil ?? 0, s.t + 0.5);
    }
  }
  if (sh.sleep) for (const o of inCircle(s, sh.x, sh.z, sh.splash!)) if (!isBoss(o) && o.act !== 'dead') {
    o.sleepUntil = s.t + 5;
    s.events.push({ kind: 'status', target: o.id, x: o.x, z: o.z, effect: 'ねむり' });
  }
  s.events.push({ kind: 'mobFx', style: sh.boom ? 'weruption' : sh.pull ? 'wabyss' : 'orbpop', x: sh.x, z: sh.z, dir: 0, r: sh.splash!, arc: sh.sleep ? 0x9a8aff : (sh.color ?? 0) });
  // クリスタルロッド: 小さな 玉 3つに 割れて 飛ぶ
  if (sh.split) {
    const a0 = Math.atan2(sh.vz, sh.vx);
    for (let i = -1; i <= 1; i++) {
      const a = a0 + i * 0.9;
      const sp = 9;
      s.shots.push({ id: ++s.seq, x: sh.x, z: sh.z, vx: Math.cos(a) * sp, vz: Math.sin(a) * sp, r: 0.35, life: 2.6 / sp, mul: sh.mul * 0.35, tech: sh.tech, art: 'orb', splash: 0.8 });
    }
  }
  // 紅蓮の火球: はじけた 所が 3秒 燃える(0.35秒 ごとに 当たる)
  if (sh.ignite) {
    const x = sh.x - Math.cos(Math.atan2(sh.vz, sh.vx)) * 0.4;
    const z = sh.z - Math.sin(Math.atan2(sh.vz, sh.vx)) * 0.4;
    s.fields.push({ id: ++s.seq, x, z, r: 1.5, t: 0, life: 3, next: 0, tech: sh.tech, every: 0.35, mul: sh.mul * 0.3 });
  }
  // 時計塔の杖: 0.6秒 あとに 同じ 所で もう一度 はじける
  if (sh.echo) (s.blasts ??= []).push({ at: s.t + 0.6, x: sh.x, z: sh.z, r: sh.splash!, mul: sh.mul * 0.6, tech: sh.tech, fx: 'echo' });
}
/** 少し あとに 爆発(予告の 輪を 出す) */
function addBlast(s: AdvState, delay: number, x: number, z: number, r: number, mul: number, tech: AdvTech, fx: string, stun?: number): void {
  (s.blasts ??= []).push({ at: s.t + delay, x, z, r, mul, tech, fx, stun });
  s.events.push({ kind: 'mobFx', style: 'blastwarn', x, z, dir: 0, r, arc: delay });
}
const FIRE_JAB: AdvTech = { id: 'punch', kind: 'jab', power: 7, cooldown: 0, element: '炎', effect: 'やけど', strength: '弱' };
const DARK_JAB: AdvTech = { id: 'punch', kind: 'jab', power: 7, cooldown: 0, element: '闇', effect: 'なし', strength: '弱' };

/** HP を すう(闇の 武器)【仮】 */
function drainHp(s: AdvState, amount: number): void {
  const p = s.player;
  // 小さな 量は ためて、1 に なったら 回復(毎回 1 ずつ ふえない ように)
  s.drainAcc = (s.drainAcc ?? 0) + amount;
  const got = Math.min(p.maxHp - p.hp, Math.floor(s.drainAcc));
  if (got < 1) return;
  s.drainAcc -= got;
  p.hp += got;
  s.events.push({ kind: 'heal', amount: got, x: p.x, z: p.z });
}

/** ガチャの 武器の 1発ごとの おまけ【仮】 */
function weaponEvery(s: AdvState, kind: 'burn' | 'blast' | 'curse' | 'heal' | 'chain' | 'chill', m: Actor, mul: number): void {
  const p = s.player;
  if (kind === 'chill') {
    // フロストボール(SHELLZ): 当たった 敵の 足を 遅く
    if (m.act !== 'dead') setStatus(s, m, '遅くする', 0);
    return;
  }
  if (kind === 'chain') {
    // 連鎖いなずま(VYBE): 当たった 敵から まわりの 敵 3体まで いなずまが とびうつる
    const others = s.mobs.filter((o) => o !== m && o.act !== 'dead' && Math.hypot(o.x - m.x, o.z - m.z) < 4.5).sort((a, b) => Math.hypot(a.x - m.x, a.z - m.z) - Math.hypot(b.x - m.x, b.z - m.z)).slice(0, 3);
    let from = m;
    for (const o of others) {
      o.awake = true;
      damage(s, p, o, mul * 0.55, ZAP_JAB);
      s.events.push({ kind: 'mobFx', style: 'chainzap', x: o.x, z: o.z, dir: Math.atan2(o.z - from.z, o.x - from.x), r: Math.hypot(o.x - from.x, o.z - from.z), arc: 0 });
      from = o;
    }
    return;
  }
  if (kind === 'burn') {
    if (m.act !== 'dead' && s.rng() < 0.35) setStatus(s, m, 'やけど', p.atk * mul);
  } else if (kind === 'blast') {
    // 当たった 所で 小さな 爆発(まわりの 敵にも)
    for (const o of inCircle(s, m.x, m.z, 1.4)) if (o !== m) {
      o.awake = true;
      damage(s, p, o, mul * 0.45, FIRE_JAB);
    }
    s.events.push({ kind: 'mobFx', style: 'wblast', x: m.x, z: m.z, dir: p.face, r: 1.4, arc: 0 });
  } else if (kind === 'heal') drainHp(s, p.atk * mul * 0.12); // 僧侶の 光: 当たると 自分が 少し 回復
  // 闇の ガチャ 武器: 当てた 敵の 守りが 下がる(2026-11-30 企画者「ガチャ 武器も HP 吸収は やめよう」→ 吸収を やめて この 効果に)【仮】
  else if (m.act !== 'dead' && (m.defDownUntil ?? 0) <= s.t && s.rng() < 0.35) setStatus(s, m, '防御ダウン', 0);
}

/** 武器の さいごの 一撃(2026-11-28 企画者 OK)【仮】 */
function weaponFinish(s: AdvState, kind: NonNullable<(typeof WEAPON_STYLE)[string]['last']>, J: { range: number; arc: number }, mul: number, hitList: Actor[]): void {
  const p = s.player;
  const f = p.face;
  const hit = (list: Actor[], k: number) => list.forEach((m) => {
    m.awake = true;
    damage(s, p, m, mul * k);
  });
  const fx = (style: string, x: number, z: number, r: number, arc = 0) => s.events.push({ kind: 'mobFx', style, x, z, dir: f, r, arc });
  switch (kind) {
    case 'slam': {
      // 鉄骨ブレード: 前の 地面に たたきつけ、まわりを ふらつかせる
      const cx = p.x + Math.cos(f) * J.range * 0.6;
      const cz = p.z + Math.sin(f) * J.range * 0.6;
      const list = inCircle(s, cx, cz, 2.2).filter((m) => !hitList.includes(m));
      hit(list, 0.8);
      for (const m of [...list, ...hitList]) if (m.act !== 'dead' && !isBoss(m)) m.stunUntil = Math.max(m.stunUntil ?? 0, s.t + 0.8);
      hitCrates(s, (x, z) => Math.hypot(x - cx, z - cz) < 3.2, mul);
      fx('wslam', cx, cz, 2.2);
      break;
    }
    case 'pierce': {
      // ネオンレイピア: 一直線に つらぬく 突きを 3回(2026-11-28 企画者「3段めの 攻撃 3発で いい。真っ直ぐ 攻撃 だから」)
      s.thrusts = { next: s.t, left: 3, mul: mul * 1.1, len: J.range + 2.4 };
      break;
    }
    case 'spin': {
      // ムーンエッジ: まわりを ぐるっと 一回転(2026-11-28 企画者「もう少し 広範囲で」→ 届く 長さの 1.6倍)
      const r = J.range * 1.6;
      hit(inCircle(s, p.x, p.z, r).filter((m) => !hitList.includes(m)), 1);
      hitCrates(s, (x, z) => Math.hypot(x - p.x, z - p.z) < r + 1, mul);
      fx('wspin', p.x, p.z, r);
      break;
    }
    case 'bolt': {
      // 雷刃: 前の 敵に 雷が 落ちる(しびれる ことが ある)
      const t = aimedMob(s, f, J.range + 3);
      if (!t) break;
      t.awake = true;
      damage(s, p, t, mul * 0.9);
      if (s.rng() < 0.5) setStatus(s, t, 'まひ', 0);
      fx('wbolt', t.x, t.z, 1.6);
      break;
    }
    case 'bleed': {
      // スパイクナックル: トゲの 傷で 少しずつ ダメージ
      for (const m of hitList) if (m.act !== 'dead') setStatus(s, m, 'どく', p.atk * mul);
      if (hitList.length) fx('wbleed', hitList[0].x, hitList[0].z, 1);
      break;
    }
    case 'upper': {
      // ボクサーラップ: 4発めの アッパーで ふらつかせる
      for (const m of hitList) if (m.act !== 'dead' && !isBoss(m)) m.stunUntil = Math.max(m.stunUntil ?? 0, s.t + 1.0);
      fx('wupper', p.x, p.z, J.range);
      break;
    }
    case 'quake': {
      // ブルドッグガントレット: 両手で たたきつけ、まわりを ふき飛ばす
      const r = 2.6;
      const list = inCircle(s, p.x, p.z, r);
      hit(list.filter((m) => !hitList.includes(m)), 0.8);
      for (const m of list) if (!isBoss(m)) {
        const a = Math.atan2(m.z - p.z, m.x - p.x);
        m.vx += Math.cos(a) * 10;
        m.vz += Math.sin(a) * 10;
      }
      hitCrates(s, (x, z) => Math.hypot(x - p.x, z - p.z) < r + 1, mul);
      fx('wquake', p.x, p.z, r);
      break;
    }
    case 'flamewave': {
      // 紅蓮剣: 大きな 炎の 斬撃が 前へ 飛ぶ(つらぬく・やけど)
      const sp = 13;
      s.shots.push({ id: ++s.seq, x: p.x + Math.cos(f) * 1.0, z: p.z + Math.sin(f) * 1.0, vx: Math.cos(f) * sp, vz: Math.sin(f) * sp, r: 1.2, life: 0.55, mul: mul * 1.2, tech: FIRE_JAB, pierce: hitList.map((m) => m.id), art: 'big' });
      fx('wflame', p.x, p.z, J.range);
      break;
    }
    case 'shadow': {
      // 黒影刃: 影が 近くの 敵を 1体ずつ 順番に 斬りに いく(3体 まで・0.12秒 ごと)
      // 2026-11-28 企画者「4体 まで 切るの 分かりにくい」→ 順番に して 影の すじで つなぐ
      const list = s.mobs.filter((m) => m.act !== 'dead' && Math.hypot(m.x - p.x, m.z - p.z) < 6.5 && seen(s, p.x, p.z, m)).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z)).slice(0, 3);
      if (list.length) s.shadows = { next: s.t, ids: list.map((m) => m.id), mul, n: 0 };
      break;
    }
    case 'eruption': {
      // 爆炎ナックル: 前で 大爆発(まわり ぜんぶ・やけど)
      const cx = p.x + Math.cos(f) * J.range * 0.8;
      const cz = p.z + Math.sin(f) * J.range * 0.8;
      const list = inCircle(s, cx, cz, 3.0);
      for (const m of list) {
        m.awake = true;
        damage(s, p, m, mul * 1.1, FIRE_JAB);
        if (m.act !== 'dead') setStatus(s, m, 'やけど', p.atk * mul);
      }
      hitCrates(s, (x, z) => Math.hypot(x - cx, z - cz) < 4, mul * 1.5);
      fx('weruption', cx, cz, 3.0);
      break;
    }
    case 'abyss': {
      // 冥王の拳: 闇に 引きこんで つぶす・HP を すう
      const cx = p.x + Math.cos(f) * J.range;
      const cz = p.z + Math.sin(f) * J.range;
      const list = inCircle(s, cx, cz, 4.0);
      for (const m of list) {
        m.awake = true;
        damage(s, p, m, mul * 1.0, DARK_JAB);
        if (!isBoss(m)) {
          const a = Math.atan2(cz - m.z, cx - m.x);
          m.vx += Math.cos(a) * 9;
          m.vz += Math.sin(a) * 9;
          m.stunUntil = Math.max(m.stunUntil ?? 0, s.t + 0.6);
        }
      }
      for (const m of list) if (m.hp > 0) setStatus(s, m, '防御ダウン', 0);
      fx('wabyss', cx, cz, 4.0);
      break;
    }
    case 'wave': {
      // キングフィスト: 拳の 衝撃波が 前へ 飛ぶ
      const sp = 12;
      s.shots.push({ id: ++s.seq, x: p.x + Math.cos(f) * 1.0, z: p.z + Math.sin(f) * 1.0, vx: Math.cos(f) * sp, vz: Math.sin(f) * sp, r: 0.8, life: 0.4, mul: mul * 0.8, tech: WATER_JAB, pierce: hitList.map((m) => m.id), art: 'fist' });
      break;
    }
  }
}

/** 敵の 攻撃で 木・花だんを たたく(ボスは 1発で こわす。2026-12-02 企画者) */
function mobHitsProps(s: AdvState, x: number, z: number, r: number, boss: boolean): void {
  for (const c of s.crates) {
    if (c.hp <= 0 || !c.hits) continue;
    const cx = (c.cx + 0.5) * CELL;
    const cz = (c.cy + 0.5) * CELL;
    if (Math.hypot(cx - x, cz - z) > r + CELL * 0.5) continue;
    hitOneCrate(s, c, boss ? 99 : 1);
  }
}
/** 回数で こわれる 置き物を たたく */
function hitOneCrate(s: AdvState, c: Crate, n: number): void {
  const x = (c.cx + 0.5) * CELL;
  const z = (c.cy + 0.5) * CELL;
  c.hits = Math.max(0, (c.hits ?? 1) - n);
  const broken = c.hits <= 0;
  if (broken) c.hp = 0;
  s.events.push({ kind: 'crate', x, z, prop: c.prop, broken });
  if (broken) {
    s.floor.tiles[c.cy * s.floor.w + c.cx] = FLOOR;
    dropAt(s, x, z, ADV.crate.gear, ADV.crate.herb);
  }
}
/** 鐘を 鳴らす・噴水の 元栓を しめる(こうげき・弾で) */
function ringAt(s: AdvState, test: (x: number, z: number) => boolean): void {
  for (const z of s.puzzles) {
    for (const b of z.bells ?? []) {
      if (b.rung || !test(b.x, b.z)) continue;
      b.rung = true;
      s.events.push({ kind: 'press', x: b.x, z: b.z });
      // 鳴らすと 近くの 敵が 集まって くる
      for (const m of s.mobs) if (m.act !== 'dead' && Math.hypot(m.x - b.x, m.z - b.z) < ADV.puzzle.bellCall) m.awake = true;
    }
    if (z.valve?.on && test(z.valve.x, z.valve.z)) {
      z.valve.on = false;
      s.events.push({ kind: 'press', x: z.valve.x, z: z.valve.z });
    }
  }
}
function hitCrates(s: AdvState, test: (x: number, z: number) => boolean, mul = 1): void {
  // 一撃の 強さ(防御 なし)。hp は こわすのに いる 一撃の ダメージ
  const p = s.player;
  const hit = p.atk * mul * (s.t < s.atkUpUntil ? ADV.tech.buff.up : 1);
  ringAt(s, test);
  for (const c of s.crates) {
    if (c.hp <= 0) continue;
    const x = (c.cx + 0.5) * CELL;
    const z = (c.cy + 0.5) * CELL;
    if (!test(x, z)) continue;
    if (c.hits) {
      hitOneCrate(s, c, 1);
      continue;
    }
    const broken = hit >= c.hp;
    if (broken) c.hp = 0;
    s.events.push({ kind: 'crate', x, z, prop: c.prop, broken });
    if (broken) {
      s.floor.tiles[c.cy * s.floor.w + c.cx] = FLOOR;
      dropAt(s, x, z, ADV.crate.gear, ADV.crate.herb);
    }
  }
}
const inConeAt = (px: number, pz: number, dir: number, range: number, arc: number) => (x: number, z: number) =>
  Math.hypot(x - px, z - pz) < range + 1.0 && Math.abs(angDiff(Math.atan2(z - pz, x - px), dir)) < arc + 0.3;

/** 装備 1つで 上がる 数字(長押しの 説明 用。2026-12-03 企画者「その 装備と 説明と 攻撃力」)。applyGear と 同じ 計算 */
export function gearPlus(it: AdvItem): { label: string; n: number }[] {
  if (it.kind !== 'gear') return [];
  const G = ADV.gear;
  const m = G.mul[it.rank];
  if (it.slot === 'weapon') return [{ label: 'こうげき', n: Math.round(G.weapon * m * (WEAPON_POWER[it.name ?? ''] ?? 1)) }];
  if (it.slot === 'head') return [{ label: 'こうげき', n: Math.round(G.head * m) }];
  if (it.slot === 'armor') return [{ label: 'まもり', n: Math.round(G.armor * m) }];
  return [{ label: 'HP', n: Math.round(G.charm * m) }];
}

/** 装備で 数字を 足し直す(HP の 割合は そのまま) */
function applyGear(s: AdvState): void {
  const p = s.player;
  const G = ADV.gear;
  const m = (slot: GearSlot) => (s.gear[slot] ? G.mul[s.gear[slot]!.rank] : 0);
  const rate = p.hp / p.maxHp;
  p.atk = s.base.atk + G.head * m('head') + G.weapon * m('weapon') * (WEAPON_POWER[s.gear.weapon?.name ?? ''] ?? 1);
  p.tough = s.base.tough + G.armor * m('armor');
  p.maxHp = s.base.maxHp + G.charm * m('charm');
  p.hp = Math.max(1, Math.round(p.maxHp * rate));
  // 全部の 武器を 持てる キャラ(クラウニー): 持った 武器で 通常攻撃が 変わる(剣 = 斬る・グローブ = なぐる・弓 = 矢・杖 = 魔法の 玉)
  if (s.anyWeapon && s.gear.weapon?.name) {
    const r = weaponRole(s.gear.weapon.name);
    s.jab = r === '弓矢' ? 'arrow' : r === '魔法使い' ? 'magic' : 'punch';
    s.jabBase = rpgJabReach(r, s.jabForm ?? 1);
  }
  // 通常攻撃の 範囲: 武器の 種類 ＋ ランク(2026-11-28 企画者「ストリートソード なのに 範囲 広すぎ。ランクに よって 広さを 変えたい」)
  if (s.jabBase) {
    const w = s.gear.weapon;
    const wr = w?.name ? WEAPON_REACH[w.name] ?? { range: 0, arc: 0 } : { range: -0.2, arc: -0.1 };
    // 2026-11-28 企画者「剣も 同じ ように ランクで 大きく」→ 剣も グローブと 同じ 広がり
    const rk = w ? (isBow(w.name ?? '') ? G.reachBow : s.weapons && WEAPON_STYLE[w.name ?? ''] ? G.reachFist : G.reach)[w.rank] : { range: 0, arc: 0 };
    s.jabReach = { range: Math.max(0.8, s.jabBase.range + wr.range + rk.range), arc: Math.max(0.3, s.jabBase.arc + wr.arc + rk.arc) };
  }
}

/** 持ち物を 使う(回復の実)/装備する(つけていた 物は 持ち物へ)。できたら true */
/** 初めから 持つ 武器を 装備する(擬人化RPG。ロールで 決まる。2026-11-28 企画者) */
export function equipStartWeapon(s: AdvState, name: string, list?: string[]): void {
  if (list) s.weapons = list;
  if (!s.gear.weapon) s.gear.weapon = { kind: 'gear', slot: 'weapon', rank: 'D', name };
  applyGear(s);
}

/** 捨てられない 物(職業変更手形。2026-12-05 企画者「捨てられず」) */
export const noDrop = (it: AdvItem | undefined): boolean => !!it && it.kind === 'herb' && it.use === 'job';

/** 持ち物を すてる(2026-11-28 企画者「持ち物から アイテムを 捨てる 事が できる ように」)。床には 落とさず 消える。できたら true */
export function discardBagItem(s: AdvState, index: number): boolean {
  if (!s.bag[index] || noDrop(s.bag[index])) return false;
  s.bag.splice(index, 1);
  return true;
}

/** 持ち物から count 個 取り出す(消費アイテムは 枠の 数を へらす)。取り出した 物 */
/**
 * 整理(2026-12-06 企画者「持ち物と 倉庫 整理 ボタン 欲しい」)。
 * 2026-12-06 企画者「並ぶ 順番は 先に 消費アイテム」→ 道具(同じ 物は 10こずつ まとめる)が 先。そのあと 装備(ブキ→アタマ→ヨロイ→オマモリ・ランクの 高い 順・名前 順)
 */
export function sortItems(items: readonly AdvItem[]): AdvItem[] {
  const SLOT: GearSlot[] = ['weapon', 'head', 'armor', 'charm'];
  const gear = items.filter((x): x is Extract<AdvItem, { kind: 'gear' }> => x.kind === 'gear').slice();
  gear.sort((a, b) => SLOT.indexOf(a.slot) - SLOT.indexOf(b.slot) || RANKS.indexOf(b.rank) - RANKS.indexOf(a.rank) || (a.name ?? '').localeCompare(b.name ?? ''));
  const cnt = new Map<UseKind, number>();
  for (const x of items) if (x.kind === 'herb') cnt.set(x.use ?? 'berry', (cnt.get(x.use ?? 'berry') ?? 0) + itemCount(x));
  const herbs: AdvItem[] = [];
  for (const k of Object.keys(USE_ITEMS) as UseKind[]) {
    let n = cnt.get(k) ?? 0;
    while (n > 0) {
      const m = Math.min(STACK_MAX, n);
      herbs.push({ kind: 'herb', use: k, n: m });
      n -= m;
    }
  }
  return [...herbs, ...gear];
}
export function takeFromBag(bag: AdvItem[], index: number, count = 1): AdvItem | null {
  const it = bag[index];
  if (!it) return null;
  const have = itemCount(it);
  const k = Math.max(1, Math.min(have, Math.floor(count)));
  if (it.kind !== 'herb' || k >= have) {
    bag.splice(index, 1);
    return it.kind === 'herb' ? { ...it, n: have } : it;
  }
  it.n = have - k;
  return { kind: 'herb', use: it.use ?? 'berry', n: k };
}

/** その キャラが 持てる 武器か(ロールの 武器・その ロールの ガチャ 武器。全部 持てる キャラは ぜんぶ) */
export function canEquip(s: Pick<AdvState, 'weapons' | 'anyWeapon' | 'gachaOk'>, name: string | undefined): boolean {
  if (!name || !s.weapons || s.anyWeapon) return true;
  return s.weapons.includes(name) || !!s.gachaOk?.includes(name);
}

/** 強く なる アイテムが 今 効いて いるか */
export const buffOn = (s: AdvState, b: ItemBuff): boolean => (s.itemBuff?.[b] ?? 0) > s.t;

/** 倒れて から ワールドに もどる までの 秒(仲間が 全員 倒れた 時) */
export const DOWN_WAIT = 60;
/** 倒れて いる 時: ワールドに もどる までの のこり 秒(倒れて いなければ null) */
export const downLeft = (s: AdvState): number | null => (s.downAt == null ? null : Math.max(0, DOWN_WAIT - (s.t - s.downAt)));

/** その場で 起き上がる(よみがえりの葉・ジェムの 復活・これから 仲間の 復活)。HP 半分・少しの 間 当たらない */
export function reviveNow(s: AdvState): boolean {
  const p = s.player;
  if (p.hp > 0 || s.result !== 'play') return false;
  s.downAt = undefined;
  p.hp = Math.round(p.maxHp * USE_ITEMS.leaf.heal);
  p.act = 'free';
  p.actT = 0;
  s.dodgeUntil = s.t + LEAF_GUARD;
  s.events.push({ kind: 'mobFx', style: 'revived', x: p.x, z: p.z, dir: 0, r: 2, arc: 0 });
  return true;
}
/** よみがえりの葉を 使う(持って いる 時) */
export function reviveLeaf(s: AdvState): boolean {
  if (s.player.hp > 0 || s.result !== 'play') return false;
  const i = s.bag.findIndex((b) => useKindOf(b) === 'leaf');
  if (i < 0) return false;
  takeFromBag(s.bag, i, 1);
  return reviveNow(s);
}
/** あきらめる(すぐ 負け → ワールドへ) */
export function giveUp(s: AdvState): void {
  if (s.player.hp <= 0) s.giveUp = true;
}

/** 持ち物を 足もとに 落とす(2026-12-01 企画者「アイテムは 落とせる ように。数が ある 物は 何個 落とすか 決められる」)。いちど 離れる までは 拾わない */
export function dropBagItem(s: AdvState, index: number, count = 1): boolean {
  if (s.player.act === 'dead' || noDrop(s.bag[index])) return false;
  const it = takeFromBag(s.bag, index, count);
  if (!it) return false;
  putDrop(s, s.player.x, s.player.z, it);
  s.drops[s.drops.length - 1].hold = true;
  s.drops[s.drops.length - 1].share = true;
  return true;
}

export function useBagItem(s: AdvState, index: number): boolean {
  const it = s.bag[index];
  if (!it || s.result !== 'play' || s.player.act === 'dead') return false;
  if (it.kind === 'herb') {
    const U = USE_ITEMS[it.use ?? 'berry'];
    // よみがえりの葉は 倒れた 時だけ(reviveLeaf)
    if (U.revive) return false;
    // 職業変更手形は 画面の ほうで(ロールを えらぶ 画面)
    if (U.job) return false;
    // リンクベリー: 前へ 投げる(すぐ 使う 枠から なら ドラッグで ねらえる)
    if (U.lure) return throwLink(s, s.player.face, TAME.far * 0.7);
    if (U.buff) {
      if (s.t < (s.useCdUntil ?? 0)) return false;
      s.useCdUntil = s.t + ADV.useCd;
      takeFromBag(s.bag, index, 1);
      s.itemBuff = { ...(s.itemBuff ?? {}), [U.buff]: s.t + ITEM_BUFF.time };
      s.events.push({ kind: 'itemBuff', buff: U.buff, x: s.player.x, z: s.player.z });
      return true;
    }
    if (s.player.hp >= s.player.maxHp) return false;
    // 連打 できない ように 待ち時間(2026-11-28 企画者「アイテム 連打 できない ように クールタイム」)
    if (s.t < (s.useCdUntil ?? 0)) return false;
    s.useCdUntil = s.t + ADV.useCd;
    takeFromBag(s.bag, index, 1);
    heal(s, Math.round(s.player.maxHp * USE_ITEMS[it.use ?? 'berry'].heal));
    return true;
  }
  // 持てない 武器は 装備 できない(拾ったり 倉庫に 入れたり は できる)
  if (it.slot === 'weapon' && !canEquip(s, it.name)) return false;
  const old = s.gear[it.slot];
  s.gear[it.slot] = it;
  s.bag.splice(index, 1);
  if (old) s.bag.splice(index, 0, old);
  applyGear(s);
  return true;
}

/**
 * リンクベリーを 投げる(2026-12-04 企画者「セットすると ドラッグして 投げる」)。dir = 向き・dist = 遠さ(最大 TAME.far・壁の 手前まで)。
 * 2026-12-04 企画者「仲間に するのは ソロのみ。オンラインでは 仲間に できない」→ みんなで 遊ぶ 時は 投げない
 */
export function throwLink(s: AdvState, dir: number, dist: number): boolean {
  const p = s.player;
  if (s.result !== 'play' || p.act === 'dead') return false;
  if ((s.party ?? 1) > 1) {
    s.events.push({ kind: 'tameNo' });
    return false;
  }
  if (s.t < (s.useCdUntil ?? 0)) return false;
  if (ranchFull(s)) {
    s.useCdUntil = s.t + ADV.useCd;
    s.events.push({ kind: 'ranchFull' });
    return false;
  }
  let i = -1;
  s.bag.forEach((b, j) => {
    if (useKindOf(b) === 'link' && (i < 0 || itemCount(b) < itemCount(s.bag[i]))) i = j;
  });
  if (i < 0) return false;
  s.useCdUntil = s.t + ADV.useCd;
  takeFromBag(s.bag, i, 1);
  const d = Math.max(0.8, Math.min(TAME.far, dist, wallDist(s, p.x, p.z, dir, TAME.far)));
  const tx = p.x + Math.cos(dir) * d;
  const tz = p.z + Math.sin(dir) * d;
  p.face = dir;
  (s.lures ??= []).push({ id: ++s.seq, sx: p.x, sz: p.z, x: tx, z: tz, t: 0, fly: 0.25 + d * 0.06, eatT: 0 });
  s.events.push({ kind: 'lure', x: p.x, z: p.z, tx, tz });
  return true;
}
/** リンクベリーの ねらい: 向き null = いちばん 近い 敵(手下に できる 敵)の 前へ・いなければ 前へ */
export function linkAimAt(s: AdvState, dir: number | null, dist: number): { dir: number; dist: number } {
  const p = s.player;
  if (dir != null) return { dir, dist: Math.max(0.8, Math.min(dist, wallDist(s, p.x, p.z, dir, TAME.far))) };
  let best: Actor | null = null;
  let bd = TAME.far + 2;
  for (const m of s.mobs) {
    if (m.act === 'dead' || !TAME.base[m.mobKind ?? '']) continue;
    const d = Math.hypot(m.x - p.x, m.z - p.z);
    if (d < bd && lineOfSight(s.floor, p.x, p.z, m.x, m.z)) (bd = d), (best = m);
  }
  if (!best) return { dir: p.face, dist: Math.min(dist, wallDist(s, p.x, p.z, p.face, TAME.far)) };
  // 敵と 自分の 間(敵の 少し 手前)
  return { dir: Math.atan2(best.z - p.z, best.x - p.x), dist: Math.max(0.8, Math.min(TAME.far, bd - 1.2)) };
}
/** 投げた リンクベリーを 食べに くる 敵か(その ベリー)。食べに 来て いない ベリーが 近くに あれば その 敵が 向かう */
function lureFor(s: AdvState, m: Actor): NonNullable<AdvState['lures']>[number] | null {
  if (!s.lures?.length || isBoss(m) || !TAME.base[m.mobKind ?? ''] || m.act === 'attack') return null;
  for (const lu of s.lures) {
    if (lu.done || lu.t < lu.fly) continue;
    if (lu.eater === m.id) return lu;
    const e = lu.eater != null ? s.mobs.find((o) => o.id === lu.eater) : undefined;
    if (e && e.act !== 'dead') continue;
    if (Math.hypot(lu.x - m.x, lu.z - m.z) < TAME.reach && lineOfSight(s.floor, m.x, m.z, lu.x, lu.z)) {
      lu.eater = m.id;
      lu.eatT = 0;
      m.awake = true;
      return lu;
    }
  }
  return null;
}
/** 食べ おわった: 手下に なるか(なると その 敵は いなく なる。ごほうびは なし) */
function eatLure(s: AdvState, m: Actor, lu: NonNullable<AdvState['lures']>[number]): void {
  lu.done = true;
  if (ranchFull(s)) {
    // 投げた あとで いっぱいに なった(食べて 行って しまう)
    s.events.push({ kind: 'ranchFull' });
    m.coolUntil = s.t + 0.6;
    return;
  }
  const ok = s.rng() < tameChance(m);
  // すでに 手下が いる 時は 牧場へ(2026-12-04 企画者「すでに 捕まえた やつが いる 場合、農家に 送られる」)
  const toRanch = ok && !!s.petKind;
  s.events.push({ kind: 'tame', ok, mob: m.mobKind ?? 'slime', rare: !!m.rare, x: m.x, z: m.z, ...(toRanch ? { ranch: true } : {}) });
  if (!ok) {
    m.coolUntil = s.t + 0.6;
    return;
  }
  m.tamed = true;
  m.hp = 0;
  m.act = 'dead';
  m.actT = 0;
  if (toRanch) {
    (s.ranch ??= []).push({ kind: m.mobKind ?? 'slime', ...(m.rare ? { rare: true } : {}) });
    return;
  }
  // はじめての 手下(Lv1・体力は 満タン)
  s.petKind = m.mobKind;
  s.petRare = !!m.rare;
  s.petHp = undefined;
  s.petDead = false;
  s.petLv = 1;
  s.petExp = 0;
}
/** 手下に した 雑魚を 出す(体力は この ステージで 前に もどした 時の まま) */
function makePet(s: AdvState, x: number, z: number): Minion {
  const p = s.player;
  const K = MOB_KINDS[s.petKind ?? 'slime'];
  const rk = s.petRare ? TAME.rareK : 1;
  const lk = petLvK(s.petLv);
  const maxHp = Math.max(1, Math.round(p.maxHp * TAME.hp * K.hp * rk * lk.hp));
  const ranged = K.keep !== undefined;
  const tc: AdvTech = { id: 'ソウルシード', kind: 'jab', power: 7, cooldown: 0, element: '無', effect: 'なし', strength: '中' };
  return {
    id: ++s.seq, x, z, until: s.t + MINION.pet.life, kind: 'pet', big: false, next: s.t + 0.6, mul: TAME.atk * K.atk * rk * lk.atk, tech: tc,
    hp: Math.min(maxHp, s.petHp ?? maxHp), maxHp, face: p.face,
    spd: Math.max(3, K.speed * 1.2), mob: s.petKind, rare: s.petRare, ranged, reach: ranged ? Math.min(6.5, K.range) : Math.max(1.2, Math.min(2.2, K.range)), toughK: 0.5 + K.tough * 0.5, every: Math.max(0.8, K.cool),
  };
}

/** 装備を はずして 持ち物へ(いっぱいなら できない) */
export function unequip(s: AdvState, slot: GearSlot): boolean {
  const g = s.gear[slot];
  if (!g || s.bag.length >= bagCap(s)) return false;
  delete s.gear[slot];
  s.bag.push(g);
  applyGear(s);
  return true;
}

/** アイテムの ボタン: 回復の実を 1つ 使う */
export function useHerb(s: AdvState): boolean {
  const i = s.bag.findIndex((b) => b.kind === 'herb');
  return i >= 0 && useBagItem(s, i);
}

/** すぐ 使う 枠(2つ。2026-11-28 企画者「消費アイテムは 2つ 使える ように。持ち物から セット できる ように」)。ふだんは 木の実 だけ */
// 2026-12-01 保存で 空(から)の 配列に なると 枠が 消えて いた → 2つ ない 時は ふだんの 形
export const quickOf = (s: AdvState): (UseKind | null)[] => (s.quick && s.quick.length === 2 ? s.quick : ['berry', null]);
/** 枠 k に 消費アイテムの 種類を セット(同じ 種類が もう 一方に あれば 入れかえ・同じ 枠に 同じ 物なら はずす) */
export function setQuick(s: AdvState, k: number, kind: UseKind | null): void {
  // よみがえりの葉は 倒れた 時に 聞く ので 入れない
  if (kind && (USE_ITEMS[kind].revive || USE_ITEMS[kind].job)) return;
  const q = [...quickOf(s)];
  if (q[k] === kind) q[k] = null;
  else {
    const o = q.indexOf(kind);
    if (kind && o >= 0 && o !== k) q[o] = q[k];
    q[k] = kind;
  }
  s.quick = q;
}
/** 枠 k の 物を 1つ 使う(持ち物の 中の 同じ 種類) */
export function useQuick(s: AdvState, k: number): boolean {
  const kind = quickOf(s)[k];
  if (!kind) return false;
  // 少ない 枠から 使う(枠が 早く あく)
  let i = -1;
  s.bag.forEach((b, j) => {
    if (useKindOf(b) === kind && (i < 0 || itemCount(b) < itemCount(s.bag[i]))) i = j;
  });
  return i >= 0 && useBagItem(s, i);
}

function heal(s: AdvState, amount: number): void {
  const p = s.player;
  const got = Math.min(amount, p.maxHp - p.hp);
  p.hp += got;
  s.events.push({ kind: 'heal', amount: got, x: p.x, z: p.z });
}

/** 持ち物を 拾う(足もとに ある 物。いっぱいなら 拾えない) */
function pickUp(s: AdvState): void {
  const p = s.player;
  for (const d of [...s.drops]) {
    const far = Math.hypot(d.x - p.x, d.z - p.z) > ADV.pickR;
    if (d.hold) {
      // 自分で 落とした 物は いちど 離れて から
      if (Math.hypot(d.x - p.x, d.z - p.z) > ADV.pickR + 0.4) d.hold = false;
      continue;
    }
    if (far) continue;
    const want = itemCount(d.item);
    const got = addToBag(s.bag, d.item, bagCap(s));
    if (got < want) {
      // 入りきらない 分は 床に 残る
      if (got > 0) (d.item as { n?: number }).n = want - got;
      if (!d.warned) {
        d.warned = true;
        s.events.push({ kind: 'full' });
      }
      continue;
    }
    s.drops.splice(s.drops.indexOf(d), 1);
    s.events.push({ kind: 'pick', drop: d });
  }
}

function damage(s: AdvState, from: Actor, to: Actor, mul = 1, tech?: AdvTech, web = false): void {
  if (to.calm || to.vanish || to.talk !== undefined) return;
  // 石に なって いる ガーゴイル: 攻撃が 効かない
  if (to.stone) {
    if (from.id === 0) s.events.push({ kind: 'resist', x: to.x, z: to.z, weak: false });
    return;
  }
  // オンライン(ホスト): 仲間への 攻撃は 仲間の スマホで 計算する(守り・よけ などは 本人の もの)→ 知らせる だけ
  if (to.ally) {
    if (to.act !== 'dead') s.events.push({ kind: 'allyHit', ally: to.id, mob: from.id, mul, web });
    return;
  }
  const crit = from.id === 0 && s.rng() < s.tech / ADV.critDiv;
  const S = ADV.status;
  const Y = ADV.type;
  let m = mul;
  if (from.id === 0) {
    if (s.t < s.atkUpUntil) m *= ADV.tech.buff.up;
    if (buffOn(s, 'atk')) m *= ITEM_BUFF.atk;
    // GRIT: パンチ系の 技は 大きい 拳で 強い【仮】
    if (tech && s.heavyFist && PUNCH_TECHS.has(techName(tech.id))) m *= ADV.heavyFist.mul;
    // RIOT: HP 半分 以下で 怒り(2026-11-30 Claude の 案)【仮】
    if (s.rage && from.hp <= from.maxHp * ADV.rage.hp) m *= ADV.rage.mul;
    if (tech && s.growType === 'power') m *= Y.powerMul;
    // 技コンボ: つなぐほど 重く(2つめ +20%・3つめ +40% … 5つめ以上 +80%)
    if (tech && s.brawler && s.tcombo && s.t < s.tcombo.until) m *= 1 + ADV.tcombo.up * Math.min(4, s.tcombo.n - 1);
  } else {
    if (to.id === 0 && (s.dodgeUntil ?? 0) > s.t) return;
    if (to.id === 0 && (s.counterUntil ?? 0) > s.t) {
      // よけて 反撃(ダメージ なし)
      s.counterUntil = 0;
      s.events.push({ kind: 'mobFx', style: 'counter', x: from.x, z: from.z, dir: Math.atan2(from.z - to.z, from.x - to.x), r: 1, arc: 0 });
      from.awake = true;
      damage(s, to, from, ADV.tech.counter.mul);
      return;
    }
    if ((from.atkDownUntil ?? 0) > s.t) m *= S.atkDownMul;
    if (s.t < s.shieldUntil) m *= 1 - (s.shieldCut ?? ADV.tech.barrier.cut);
    if (s.growType === 'tough') m *= Y.toughCut;
    if (to.id === 0 && buffOn(s, 'def')) m *= ITEM_BUFF.def;
  }
  // 打撃・魔法(2026-12-02): 属性の ある 攻撃 = 魔法・ない 攻撃(剣・グローブ・弓・無の 技) = 打撃
  if (from.id === 0 && to.id !== 0) {
    const R = mobSpec(to).resist;
    if (R) {
      // 2026-12-02 職で 分ける: ふつうの 攻撃は 杖なら 魔法・剣 グローブ 弓は 打撃。技は 魔法使い・僧侶・ネクロマンサーの 技が 魔法
      const magic = !tech || tech.kind === 'jab' ? isStaff(s.gear.weapon?.name ?? '') || s.jab === 'magic' || s.jab === 'holy' || s.jab === 'necro' : techIsMagic(techName(tech.id));
      const k = magic ? R.magic : R.blow;
      m *= k;
      if (k !== 1) s.events.push({ kind: 'resist', x: to.x, z: to.z, weak: k > 1 });
    }
  }
  // 2026-12-15 ミラーゴースト: 光って いる 間は はね返す(自分に 半分)
  if (from.id === 0 && to.id !== 0 && mirrorOn(s, to)) {
    s.events.push({ kind: 'resist', x: to.x, z: to.z, weak: false });
    s.events.push({ kind: 'mobFx', style: 'counter', x: to.x, z: to.z, dir: Math.atan2(from.z - to.z, from.x - to.x), r: 1, arc: 0 });
    damage(s, to, from, 0.5);
    return;
  }
  // 2026-12-13 ワールド4: 盾の 前から(タテモン)・飛んで いる 間(雷の大ワシ)は 効きにくい
  if (from.id === 0 && to.id !== 0) {
    const T = mobSpec(to);
    const front = T.guard !== undefined && Math.abs(angDiff(Math.atan2(from.z - to.z, from.x - to.x), to.face)) < 1.1;
    const air = T.airGuard !== undefined && to.act !== 'attack';
    if (front || air) {
      m *= front ? T.guard! : T.airGuard!;
      s.events.push({ kind: 'resist', x: to.x, z: to.z, weak: false });
    }
  }
  const tough = to.tough * ((to.defDownUntil ?? 0) > s.t ? S.defDownMul : 1);
  const dmg = Math.max(1, Math.round(from.atk * m * (ADV.defK / (ADV.defK + tough)) * (0.9 + s.rng() * 0.2) * (crit ? 1.5 : 1)));
  if (to.sleepUntil) to.sleepUntil = 0;
  if (tech && tech.effect !== 'なし' && to.id !== 0) {
    const chance = S.chance + s.tech / S.techDiv + (s.growType === 'tech' ? Y.techStatus : 0);
    if (s.rng() < chance) setStatus(s, to, tech.effect, dmg);
  }
  to.hp = Math.max(0, to.hp - dmg);
  // リザレクションの 加護: 倒れても 1回 だけ HP 半分で 起き上がる
  if (to.id === 0 && to.hp <= 0 && (s.reviveUntil ?? 0) > s.t) {
    s.reviveUntil = 0;
    to.hp = Math.round(to.maxHp * 0.5);
    s.events.push({ kind: 'mobFx', style: 'revived', x: to.x, z: to.z, dir: 0, r: 2, arc: 0 });
  }
  s.events.push({ kind: 'hit', target: to.id, x: to.x, z: to.z, dmg, crit });
  // ふっとび
  const g = Math.atan2(to.z - from.z, to.x - from.x);
  const k = from.id === 0 ? ADV.player.knock : mobSpec(from).knock;
  // ボスは ほとんど ふっとばない
  const kk = to.id !== 0 && isBoss(to) ? k * 0.1 : k;
  to.vx = Math.cos(g) * kk;
  to.vz = Math.sin(g) * kk;
  // 2026-12-07 天空の城(企画者「敵の 攻撃が ノックバック」): 自分は 大きく ふっとぶ(穴へ 落ちる ことが ある)
  if (to.id === 0 && from.id !== 0 && s.floor.castle && to.hp > 0) shove(s, g, kk * CASTLE.knock);
  // 2026-12-13 ハタオバケ: 巻きついて 少しの 間 動けない
  const bind = to.id === 0 && from.id !== 0 ? mobSpec(from).bind : undefined;
  if (bind && to.hp > 0) {
    to.rootUntil = s.t + bind;
    s.events.push({ kind: 'mobFx', style: 'bind', x: to.x, z: to.z, dir: 0, r: 1, arc: 0 });
  }
  // 2026-12-15 魔王: 1回めに 倒れると 恐竜の 姿に 変身して 体力 もとどおり
  // 2026-12-16 企画者「いきなり なるんじゃなくて セリフ 入れてから」→ まず 止まって セリフ(画面が 話を 出し、おわったら maouChange)
  if (to.hp <= 0 && to.mobKind === 'maou') {
    maouTalk(s, to);
    return;
  }
  if (to.hp <= 0) {
    to.act = 'dead';
    to.actT = 0;
    if (to.id !== 0) {
      s.kills++;
      killReward(s, to);
      // ボスを たおすと 呼んだ 敵も 消える(→ 扉が ひらく)
      if (isBoss(to) && !bossLeft(s, to)) {
        s.events.push({ kind: 'open', x: to.x, z: to.z });
        for (const o of s.mobs) if (o !== to && o.act !== 'dead') o.hp = 0, o.act = 'dead';
      } else if (isPairBoss(to) || TWIN.kinds.includes(to.mobKind as MobKind)) bossRage(s);
      s.events.push({ kind: 'die', id: to.id, x: to.x, z: to.z });
      dropFrom(s, to);
      // 2026-12-13 フーセンブタ: 破裂して まわりを ふっとばす
      const br = mobSpec(to).burst;
      if (br) {
        s.events.push({ kind: 'mobFx', style: 'ring', x: to.x, z: to.z, dir: 0, r: br, arc: 0 });
        const pl = s.player;
        if (pl.act !== 'dead' && Math.hypot(pl.x - to.x, pl.z - to.z) < br + ADV.player.r) damage(s, to, pl, 0.6);
      }
    }
  } else if (to.id === 0 ? to.act !== 'tech' : to.act !== 'attack' && !isBoss(to)) {
    // 自分は 技の 間は やられても 止まらない(技が 消えない)
    to.act = 'hurt';
    to.actT = 0;
  }
}

export function stepAdventure(s: AdvState, inp: AdvInput, dt: number): void {
  s.events = [];
  if (s.result !== 'play') return;
  s.t += dt;
  if (s.turtle) turtleNear(s);
  // 天空の城: 落ちて いる 間は 動かせない
  if (s.fall) inp = { mx: 0, mz: 0, attack: false, tech: null };
  const p = s.player;
  const P = ADV.player;
  // ---- 自分 ----
  p.actT += dt;
  if (p.act === 'hurt' && p.actT > ADV.hurtTime) p.act = 'free';
  if (p.act === 'attack' && p.actT > P.windup + P.recover) p.act = 'free';
  const len = Math.min(1, Math.hypot(inp.mx, inp.mz));
  if (p.act !== 'dead') {
    // 技・攻撃の 間は 向きを 変えない(ねらった 向きに うつ。2026-11-07 企画者「離した 方向に うって」)
    if (len > 0.1 && p.act !== 'tech' && !(p.act === 'attack' && !p.struck)) p.face = Math.atan2(inp.mz, inp.mx);
    // スティックを いっぱいに たおすと 走る(2026-11-07 企画者「もう少し 早く 走って」)
    const run = len > 0.85 ? 1.4 : 1;
    // クモの 糸に 当たると しばらく おそくなる
    const webbed = (p.slowUntil ?? 0) > s.t ? ADV.webSlow : 1;
    const haste = ((s.hasteUntil ?? 0) > s.t ? s.haste ?? 1 : 1) * (buffOn(s, 'spd') ? ITEM_BUFF.spd : 1);
    // その場で 出す 技(剛力クラッシュ など)の 間は 動かない(2026-11-30 企画者)
    // ツタしばり(大ボス)の 間も 動けない
    const rooted = ((p.act === 'tech' || !!s.combo) && !!RPG_SPECIAL[techName(s.techs[s.techSlot]?.id ?? '')]?.rooted) || (p.rootUntil ?? 0) > s.t;
    // グリットプレス(ラリアット)で 回って いる 間は ふつうに 歩ける(2026-11-30 企画者)
    const spinning = (s.spinUntil ?? 0) > s.t;
    const sp = rooted ? 0 : p.speed * len * run * webbed * haste * (spinning ? 1 : p.act === 'attack' || p.act === 'tech' ? 0.35 : p.act === 'hurt' ? 0.4 : 1);
    const mdir = len > 0.1 ? Math.atan2(inp.mz, inp.mx) : p.face;
    p.vx += (Math.cos(mdir) * sp * (len > 0.1 ? 1 : 0) - p.vx) * Math.min(1, dt * 12);
    p.vz += (Math.sin(mdir) * sp * (len > 0.1 ? 1 : 0) - p.vz) * Math.min(1, dt * 12);
    // 天空の城: 穴の 上へも 出られる(→ 落ちる)
    if (s.floor.castle) moveOpen(s, p, p.vx * dt, p.vz * dt, P.r);
    else moveBy(s, p, p.vx * dt, p.vz * dt, P.r);
    pushBoxes(s);
    // 攻撃: いちばん 近い モブの ほうを 向く(近ければ)
    if (inp.attack && p.act !== 'attack' && p.act !== 'tech' && s.t >= p.coolUntil) {
      // 2026-11-29 企画者「全部 武器 共通で 1番 近くの やつを 射程 範囲 内 なら ターゲット」→ 届く 長さ(武器・ランク こみ)の 中で いちばん 近い 見える 敵を 向く
      const reach = (s.jabReach ?? ADV.jab[s.jab] ?? ADV.jab.punch).range;
      const near = nearestMobFrom(s, p.x, p.z, reach + ADV.mob.r);
      if (near) p.face = Math.atan2(near.z - p.z, near.x - p.x);
      p.act = 'attack';
      p.actT = 0;
      p.struck = false;
      // 続けて 押すと 1・2・3段め(動きが 変わる。3段めは 強い。2026-11-07 企画者「通常攻撃の モーションが 全部 一緒」)
      const ws = weaponStyle(s);
      const hits = ws?.hits ?? 3;
      // 続けて いる かは「次を 打てる 時刻 + 0.75秒」まで(ゆっくりな 武器でも 3段めまで つながる)
      s.chain = s.t < Math.max(s.lastAtk + ADV.chain.keep, p.coolUntil + ADV.chain.keep) ? (s.chain % hits) + 1 : 1;
      s.lastAtk = s.t;
      // 2026-11-29 企画者「全キャラ 共通、素早さに よって 攻撃 スピード 変えよう。連打 できても つまらない」→ 次を 打てる までは スピードで 決まる
      // 鷹の目の 間は 攻撃が 速い(2026-11-29 企画者「鷹の目は 一定時間 攻撃 スピード 上げよう」)
      p.coolUntil = s.t + atkCool(s.spd ?? 0) * (s.chain === hits ? 1.6 : 1) * (ws?.cool ?? 1) * ((s.hawkUntil ?? 0) > s.t ? ADV.hawkCool : 1) * (s.jab === 'magic' || s.jab === 'necro' ? ADV.magicCool : 1) * ((s.cradleUntil ?? 0) > s.t ? ADV.cradle.cool : 1) * ((s.aspdUntil ?? 0) > s.t ? s.aspd ?? 1 : 1);
      s.events.push({ kind: 'attack', id: 0 });
    }
    // 技(A〜D)
    const ti = inp.tech;
    const T = ADV.tech;
    // 拳闘士: 技を 出した あと(当たった あと)は すぐ 次の 技へ つなげる
    const chainOk = !!s.brawler && (p.act === 'tech' || p.act === 'attack') && p.struck && !s.dash && !s.combo && ti != null && ti !== s.techSlot;
    if (ti != null && s.techs[ti] && s.t >= s.techCd[ti] && ((p.act !== 'attack' && p.act !== 'tech') || chainOk)) {
      const tc = s.techs[ti]!;
      // 長押しで ねらった 向き(はなすと 発動)。ねらわずに 押した 時は いちばん 近い 敵へ
      s.aimed = inp.techDir != null;
      if (inp.techDir != null) p.face = inp.techDir;
      else {
        const near = nearestMob(s, 9);
        if (!SELF_KINDS.has(tc.kind) && near) p.face = Math.atan2(near.z - p.z, near.x - p.x);
      }
      p.act = 'tech';
      p.actT = 0;
      p.struck = false;
      s.techSlot = ti;
      s.charge = Math.min(1, ((inp.techHold ?? 0) * (weaponStyle(s)?.chargeMul ?? 1)) / ADV.charge.full);
      // 別の 動きの 技(グリットプレスの ラリアット など)は 跳ばない(2026-11-30)
      if (tc.kind === 'drop' && !RPG_SPECIAL[techName(tc.id)]?.move) {
        const m = s.aimed ? aimedMob(s, p.face, T.drop.reach) : nearestMob(s, T.drop.reach);
        // とぶ きょりは 短く(敵が 遠くても 2.8 まで。瞬間移動に 見えないように)
        const a = m ? Math.atan2(m.z - p.z, m.x - p.x) : p.face;
        const d = Math.min(T.drop.move, m ? Math.max(0, Math.hypot(m.x - p.x, m.z - p.z) - 1) : T.drop.move);
        s.jumpTo = { x: p.x + Math.cos(a) * d, z: p.z + Math.sin(a) * d, sx: p.x, sz: p.z };
      }
      s.techCd[ti] = s.t + (RPG_SPECIAL[techName(tc.id)]?.cd ?? tc.cooldown) * (1 - Math.min(0.3, s.tech / 500)) * (s.growType === 'speed' ? ADV.type.speedCd : 1) * ((s.manaUntil ?? 0) > s.t ? 0.6 : 1) * (buffOn(s, 'cd') ? ITEM_BUFF.cd : 1) * (s.gear.weapon && isStaff(s.gear.weapon.name ?? '') ? ADV.gear.staffCd[s.gear.weapon.rank] : 1) * (s.gear.weapon?.name === '時計塔の杖' && RPG_SPECIAL[techName(tc.id)]?.minion ? ADV.gear.necroStaff.clockCd : 1);
    }
    if (p.act === 'tech') {
      const wu = techWindup(s.techs[s.techSlot]!.kind, s.techs[s.techSlot]!.id) * (s.heavyFist && PUNCH_TECHS.has(techName(s.techs[s.techSlot]!.id)) ? ADV.heavyFist.windup : 1);
      // とびおり: ため(空中)の 間に おちる ところへ 近づく(壁の 中には 入らない)
      if (s.jumpTo && !p.struck) {
        const k = Math.min(1, p.actT / wu);
        const nx = s.jumpTo.sx + (s.jumpTo.x - s.jumpTo.sx) * k;
        const nz = s.jumpTo.sz + (s.jumpTo.z - s.jumpTo.sz) * k;
        if (fits(s.floor, nx, nz, P.r)) {
          p.x = nx;
          p.z = nz;
        } else s.jumpTo = { ...s.jumpTo, x: p.x, z: p.z };
      }
      if (!p.struck && p.actT >= wu) {
        p.struck = true;
        fireTech(s, s.techSlot);
      }
      if (p.actT > wu + T.recover && !s.dash && !s.combo) p.act = 'free';
    }
    if (p.act === 'attack' && !p.struck && p.actT >= P.windup) {
      p.struck = true;
      // 種族ごとの 通常攻撃(MONZ RUMBLE と 同じ 考え): ムチ = 遠くまで 細く・水の玉 = 飛ばす・電撃ダッシュ = 少し 前へ・ほかは 目の前
      // 花嵐のゆりかごの 間: 威力 アップ(攻撃の 速さは 待ち時間の ところ)(2026-11-30 企画者)
      const cradle = (s.cradleUntil ?? 0) > s.t;
      // 僧侶は 杖の 届く 長さを 足さず、僧侶の 広がり(ランク・ランタン)だけ(2026-11-30 企画者「ランクの 高い 杖、特に ランタンと クリスタル 広すぎ」→ 二重に 足して いたのを 直した)
      const J0 = (s.jab === 'holy' ? s.jabBase : s.jabReach) ?? ADV.jab[s.jab] ?? ADV.jab.punch;
      const J1 = J0;
      // 僧侶の 杖: ランクで 光が 広がる・種類で ちがう(2026-11-30 企画者)
      const hm = s.jab === 'holy' ? holyMods(s) : null;
      const J = hm ? { range: J1.range * hm.range + hm.add, arc: J1.arc * hm.arc } : J1;
      const ws = weaponStyle(s);
      const last = s.chain === (ws?.hits ?? 3);
      const mul = (last ? ADV.chain.last : 1) * (cradle ? ADV.cradle.mul : 1);
      if (s.jab === 'holy') {
        // 僧侶: 前に 聖なる 光(近く・弱い)。2026-11-30 企画者「通常攻撃で HP 回復は やめよう」→ 回復 なし
        const list = inCone(s, p.x, p.z, p.face, J.range, J.arc * (last ? 1.3 : 1), true);
        const wsH = weaponStyle(s);
        for (const m of list) {
          m.awake = true;
          damage(s, p, m, mul * 0.6 * hm!.mul, wsH?.every === 'burn' ? FIRE_JAB : wsH?.every === 'curse' ? DARK_JAB : MAGIC_JAB);
          if (wsH?.every) weaponEvery(s, wsH.every, m, mul);
        }
        hitCrates(s, inConeAt(p.x, p.z, p.face, J.range, J.arc), mul * 0.6);
        // 上位の 杖(時計塔の杖・ほうき星の杖): 3段めで 自分の まわりを ぐるぐる 回る 光の 玉(2026-11-30 企画者)
        const wn = s.gear.weapon?.name ?? '';
        // 2026-11-30 企画者「当たると ダメージを 与えて 消える。最大 3個 まで 出せて 等間隔で 回る」→ 3段め ごとに 1つ ふえる(3つ まで)
        // 2026-11-30 企画者「時計塔・ほうき星は B 以上 のみ・最大 2個。ガチャの 杖は 最大 3個。色は 杖に 合わせて」
        const wr = s.gear.weapon?.rank ?? 'D';
        const maxOrb = (wn === '時計塔の杖' || wn === 'ほうき星の杖') && RANKS.indexOf(wr) >= RANKS.indexOf('B') ? 2 : wn === '業火の杖' || wn === '深淵の杖' ? 3 : 0;
        if (last && maxOrb > 0) s.orbits = { until: s.t + 30, n: Math.min(maxOrb, (s.orbits?.n ?? 0) + 1), r: 1.7, mul: mul * 1.0, hit: {}, color: wsH?.color };
      } else if (s.jab === 'necro') {
        // ネクロマンサー: 闇の 玉(ゆっくり・弱め・当たると はじける)
        shootOrb(s, p.face, mul * ADV.magicJab, DARK_JAB, { len: J.range, big: last, splash: last ? 1.6 : 1.0 });
        // 2026-11-30 企画者「攻撃 エフェクトも 色に 合わせて」→ 闇の 玉・はじける 光・コウモリの 色は 杖の 色
        const jc = ws?.color;
        s.shots[s.shots.length - 1].color = jc;
        // 上位の 杖: 3段めで 影の コウモリが 近くの 敵へ 飛ぶ(2026-11-30 企画者)【仮】
        // 時計塔の杖・ほうき星の杖 = B ランク 以上で 1匹・ガチャの 杖 = いつでも 2匹(業火の杖は 炎の コウモリ・やけど)
        const wn = s.gear.weapon?.name ?? '';
        const wr = s.gear.weapon?.rank ?? 'D';
        const bats = (wn === '時計塔の杖' || wn === 'ほうき星の杖') && RANKS.indexOf(wr) >= RANKS.indexOf('B') ? 1 : wn === '業火の杖' || wn === '深淵の杖' ? 2 : 0;
        if (last)
          for (let i = 0; i < bats; i++) {
            const a = p.face + (bats > 1 ? (i ? 0.7 : -0.7) : 0.5);
            const fire = wn === '業火の杖';
            // 2026-11-30 企画者「HP 吸収系は やめよう」→ 深淵の杖の コウモリは 吸収 なし
            shootOrb(s, a, mul * 0.8, fire ? FIRE_JAB : DARK_JAB, { len: 9, speed: 8, home: true, homeK: 7, onHit: fire ? 'burn' : undefined });
            s.shots[s.shots.length - 1].art = 'bat';
            s.shots[s.shots.length - 1].color = jc;
          }
      } else if (s.jab === 'magic') {
        // 魔法使い: 魔法の 玉(ゆっくり・当たると はじけて まわりにも)。3段めは 大きい。魔力解放の 間は 大きい
        const big = last || (s.manaUntil ?? 0) > s.t;
        // 杖の ランクで はじける 広さが 広がる(2026-11-29 企画者)
        const w = s.gear.weapon;
        const sm = (ws?.splashMul ?? 1) * (w && isStaff(w.name ?? '') ? ADV.gear.staffSplash[w.rank] : 1);
        const ot = ws?.orb;
        const kind = { home: ot === 'home', homeK: ot === 'home' ? 3 : undefined, split: ot === 'split', echo: ot === 'echo', pierce: ot === 'pierce' };
        const tech = ws?.every === 'burn' ? FIRE_JAB : ws?.every === 'curse' ? DARK_JAB : MAGIC_JAB;
        if (last && ws?.staffLast === 'fireorb') {
          // 業火の杖: 炎の 大きな 玉 → 大爆発(やけど)
          shootOrb(s, p.face, mul * 1.6 * ADV.magicJab, FIRE_JAB, { len: J.range + 1, big: true, splash: 3.0, boom: true, onHit: 'burn', speed: 10 });
        } else if (last && ws?.staffLast === 'voidorb') {
          // 深淵の杖: 闇の 玉 → はじけると まわりの 敵を 引きこむ
          shootOrb(s, p.face, mul * 1.4 * ADV.magicJab, DARK_JAB, { len: J.range + 1, big: true, splash: 3.2, pull: true, onHit: 'curse', speed: 8 });
        } else shootOrb(s, p.face, mul * ADV.magicJab, tech, { len: J.range, big, splash: (big ? 1.8 : 1.1) * sm, onHit: ws?.every, ...kind });
      } else if (s.jab === 'arrow') {
        // 弓矢: 矢を 飛ばす。3段めは 強く つらぬく。鷹の目の 間は いつも つらぬく
        const hawk = (s.hawkUntil ?? 0) > s.t;
        // 3発めの 矢の 数は 弓の ランクで ふえる(A = 2本・S = 3本。2026-11-29 企画者)
        const w = s.gear.weapon;
        const n = last && w && isBow(w.name ?? '') ? ADV.gear.bowLast[w.rank] : 1;
        const spread = 0.09;
        const sp = 18 * (ws?.arrowSpeed ?? 1);
        const fan = (a0: number, k: number) => {
          for (let i = 0; i < n; i++) shootArrow(s, a0 + (i - (n - 1) / 2) * spread, mul * k, ws?.every === 'burn' ? FIRE_JAB : ws?.every === 'curse' ? DARK_JAB : ARROW_JAB, { len: J.range, speed: sp, pierce: last || hawk || !!ws?.pierceAll, onHit: ws?.every });
        };
        if (last && ws?.bowLast === 'firearrow') {
          // 火竜弓: 炎の 大きな 矢 → 当たるか 先で 炎の 大爆発
          shootArrow(s, p.face, mul * 1.6, FIRE_JAB, { len: J.range + 1, speed: 16, big: true, splash: 2.6, boom: true, onHit: 'burn' });
        } else if (last && ws?.bowLast === 'shadowarrow') {
          // 冥府の弓: 敵を 追いかける 闇の 矢 3本(HP を 少し すう)
          for (let i = -1; i <= 1; i++) shootArrow(s, p.face + i * 0.45, mul * 0.8, DARK_JAB, { len: J.range + 3, speed: 13, home: true, onHit: 'curse' });
        } else if (last && ws?.bowLast === 'comet') {
          // 流星弓: 大きな 光の 矢が つらぬく
          shootArrow(s, p.face, mul * 1.5, ARROW_JAB, { len: J.range + 2, speed: 22, big: true, pierce: true });
        } else if (ws?.twin) for (const sd of [-1, 1]) fan(p.face + sd * 0.32, 0.75);
        else fan(p.face, 1);
      } else if (s.jab === 'shot') {
        const sp = ADV.tech.shot.speed;
        s.shots.push({ id: ++s.seq, x: p.x + Math.cos(p.face) * 0.8, z: p.z + Math.sin(p.face) * 0.8, vx: Math.cos(p.face) * sp, vz: Math.sin(p.face) * sp, r: 0.35, life: 0.6, mul: 0.9 * mul, tech: WATER_JAB });
      } else {
        // ZIPP の 電撃ダッシュ: 速く 走って ぶつかる(瞬間移動に しない。2026-11-07 企画者「早くても いい」)
        if (s.jab === 'dash') s.dash = { until: s.t + 0.16, hit: [], mul, speed: 13, jab: true };
        else {
          // 突きの 武器は 細く まっすぐ(横は 当たらない)
          const arc = ws?.thrust ? 0.16 : J.arc * (last ? 1.3 : 1);
          // ネオンレイピアの 3段めは 突き 3発 だけ(ふつうの 一撃は なし)
          const triple = last && ws?.last === 'pierce';
          const hitList = triple ? [] : ws?.thrust ? inBand(s, p.x, p.z, p.face, J.range, thrustHw(s)) : inCone(s, p.x, p.z, p.face, J.range, arc, true);
          for (const m of hitList) {
            m.awake = true;
            damage(s, p, m, mul);
            if (ws?.every) weaponEvery(s, ws.every, m, mul);
            if (ws?.knock && !isBoss(m)) {
              m.vx += Math.cos(p.face) * ws.knock;
              m.vz += Math.sin(p.face) * ws.knock;
            }
          }
          if (!triple) hitCrates(s, inConeAt(p.x, p.z, p.face, J.range, arc), mul);
          if (last && ws?.last) weaponFinish(s, ws.last, J, mul, hitList);
          // 闘魂チャージの 間: 3段めで まわりに 衝撃波
          if ((s.fistShockUntil ?? 0) > s.t && s.chain === 3) {
            for (const m of inCircle(s, p.x, p.z, 2.4)) {
              m.awake = true;
              damage(s, p, m, 0.8 * mul);
            }
            s.events.push({ kind: 'mobFx', style: 'fistshock', x: p.x, z: p.z, dir: p.face, r: 2.4, arc: 0 });
          }
          // 剣気解放の 間: 小さな 斬撃が 飛ぶ
          if ((s.swordWaveUntil ?? 0) > s.t) {
            const sp = 13;
            s.shots.push({ id: ++s.seq, x: p.x + Math.cos(p.face) * 0.9, z: p.z + Math.sin(p.face) * 0.9, vx: Math.cos(p.face) * sp, vz: Math.sin(p.face) * sp, r: 0.5, life: 0.45, mul: 0.6 * mul, tech: WATER_JAB, pierce: [], art: 'small' });
          }
        }
      }
      // range・arc = 当たる 広さ(モブの 中心まで range + モブの 大きさ・左右 arc)
      if (!(last && ws?.last === 'pierce')) s.events.push({ kind: 'jab', style: ws?.thrust ? 'thrust' : s.jab, chain: last ? 3 : s.chain === 3 ? 1 : s.chain, x: p.x, z: p.z, dir: p.face, range: J.range + ADV.mob.r, arc: ws?.thrust ? thrustHw(s) : J.arc * (last ? 1.3 : 1), color: ws?.color, weapon: ws ? s.gear.weapon?.name : undefined, fx: ws ? ADV.gear.fxFist[s.gear.weapon!.rank] : undefined });
    }
  }
  stepTechs(s, dt);
  if (s.lures?.length) {
    for (const lu of s.lures) lu.t += dt;
    s.lures = s.lures.filter((lu) => !lu.done && lu.t < lu.fly + TAME.life);
  }
  // RIOT の 怒り: HP が 半分を 切った 時に 頭の 上に RAGE
  if (s.rage) {
    const on = p.act !== 'dead' && p.hp <= p.maxHp * ADV.rage.hp;
    if (on && !s.rageOn) buffText(s, ['RAGE', 'ATK↑']);
    s.rageOn = on;
  }
  // ---- モブ ----
  const M = ADV.mob;
  for (const m of s.mobs) {
    // 2026-12-03 オンライン: 仲間(ほかの スマホの 人)の 時は 敵を 動かさない(ホストが 動かして 送って くる)
    if (s.netGuest) break;
    // ホスト: 敵は いちばん 近い 人を ねらう(自分 か 仲間)
    const me = s.player;
    if (s.allies?.length) s.player = nearestFoe(s, m, me);
    try {
    const p = s.player;
    if (m.act === 'dead') continue;
    // 話す 前の 亀: その 場で こちらを 見て いる だけ
    // 2026-12-15 鏡の魔女の 一斉攻撃の 分身: 魔女が 動かす
    if (m.rushClone) continue;
    if (m.calm) {
      m.face = Math.atan2(p.z - m.z, p.x - m.x);
      m.act = 'free';
      continue;
    }
    // 2026-12-13 ツインガーゴイル: 2体が 交代で 動く(もう 片方が 倒れたら ずっと 動く)
    if (TWIN.kinds.includes(m.mobKind as MobKind) && m.awake) {
      const other = s.mobs.find((o) => o !== m && o.act !== 'dead' && TWIN.kinds.includes(o.mobKind as MobKind));
      const turn = TWIN.kinds[Math.floor(s.t / TWIN.swap) % 2];
      const stone = !!other && m.mobKind !== turn;
      if (stone !== !!m.stone) s.events.push({ kind: 'mobFx', style: 'blink', x: m.x, z: m.z, dir: 0, r: 1.4, arc: 0 });
      m.stone = stone;
      if (stone) {
        m.act = 'free';
        m.hop = undefined;
        m.spinUntil = 0;
        m.spots = undefined;
        continue;
      }
      if (other?.awake === false) other.awake = true;
    }
    m.actT += dt;
    // ふっとびの 速さは だんだん 止まる
    moveBy(s, m, m.vx * dt, m.vz * dt, mobR(m));
    m.vx *= Math.exp(-dt * 8);
    m.vz *= Math.exp(-dt * 8);
    if (m.act === 'hurt') {
      m.hop = undefined;
      if (m.actT > ADV.hurtTime) m.act = 'free';
      continue;
    }
    // ふらつき・ねむり: 動けない
    if ((m.stunUntil ?? 0) > s.t || (m.sleepUntil ?? 0) > s.t) {
      if (m.act === 'attack') m.act = 'free';
      continue;
    }
    const slow = (m.slowUntil ?? 0) > s.t ? ADV.status.slowMul : 1;
    // 投げた リンクベリーへ 向かって 食べる(2026-12-04 企画者)
    const lu = lureFor(s, m);
    if (lu) {
      const ld = Math.hypot(lu.x - m.x, lu.z - m.z);
      m.face = Math.atan2(lu.z - m.z, lu.x - m.x);
      if (ld > mobR(m) + 0.15) moveBy(s, m, Math.cos(m.face) * m.speed * slow * dt, Math.sin(m.face) * m.speed * slow * dt, mobR(m));
      else if ((lu.eatT += dt) >= TAME.eat) eatLure(s, m, lu);
      continue;
    }
    const d = Math.hypot(p.x - m.x, p.z - m.z);
    // ミミックは ゴミ箱に 化けて 近くに 来るまで 動かない(奇襲)
    const aggro = mobSpec(m).style === 'ambush' ? 2.4 : M.aggro;
    if (!m.awake && d < aggro && lineOfSight(s.floor, m.x, m.z, p.x, p.z)) {
      m.awake = true;
      if (mobSpec(m).style === 'ambush') m.coolUntil = s.t;
    }
    if (!m.awake || p.act === 'dead') continue;
    const g = Math.atan2(p.z - m.z, p.x - m.x);
    const K0 = mobSpec(m);
    // 2026-12-13 ツムジ: 近くに いると 吸いよせる(自分 だけ。仲間は その スマホで)
    if (K0.pull && p === me && d < K0.pull.r && d > mobR(m) + P.r + 0.4 && lineOfSight(s.floor, m.x, m.z, p.x, p.z) && (s.dodgeUntil ?? 0) <= s.t) {
      const k = K0.pull.k * (1 - d / K0.pull.r) * 1.6 * dt;
      moveBy(s, p, -Math.cos(g) * k, -Math.sin(g) * k, P.r);
      if (s.t >= (m.pullFx ?? 0)) {
        m.pullFx = s.t + 0.5;
        s.events.push({ kind: 'mobFx', style: 'pull', x: m.x, z: m.z, dir: g, r: K0.pull.r, arc: 0 });
      }
    }
    // 2026-12-15 ワールド5 の ボス(鏡の魔女・魔王): 専用の 動き
    if (K0.soul) {
      // 変身 前の セリフ: 動かない(画面が 止まらない 時の ため、少し たつと 変身)
      if (m.talk !== undefined) {
        m.face = g;
        if (s.t - m.talk > MAOU_TALK.auto) maouChange(s, m);
        continue;
      }
      if (m.mobKind === 'maou2') dinoFrame(s, m, p, dt);
      stepSoul(s, m, p, d, g, dt, slow);
      continue;
    }
    // 2つめの 技を 出して いる 間は その 技の 中身で
    const K: MobSpec = m.altNow && K0.alt ? { ...K0, style: K0.alt.style as MobSpec['style'], range: K0.alt.range, windup: K0.alt.windup, arc: Math.PI } : K0;
    if (m.act === 'attack' && m.foeId) {
      // 影の 手下を 攻撃 中
      if (!m.struck && m.actT >= K0.windup) {
        m.struck = true;
        const mi = s.minions?.find((x) => x.id === m.foeId && x.hp > 0);
        if (mi) {
          if (K0.style === 'shot' || K0.style === 'web') {
            const sp = K0.style === 'web' ? 7 : 9;
            s.mobShots.push({ id: ++s.seq, kind: m.mobKind ?? 'slime', x: m.x + Math.cos(m.face) * 0.6, z: m.z + Math.sin(m.face) * 0.6, vx: Math.cos(m.face) * sp, vz: Math.sin(m.face) * sp, r: 0.3, life: K0.range / sp + 0.3, from: m, slow: false });
          } else if (Math.hypot(mi.x - m.x, mi.z - m.z) < K0.range + MINION[mi.kind].r + 0.5) {
            s.events.push({ kind: 'mobFx', style: 'smash', x: m.x, z: m.z, dir: m.face, r: K0.range, arc: K0.arc });
            hurtMinion(s, mi, m);
          }
        }
      }
      if (m.actT > K0.windup + 0.35) {
        m.act = 'free';
        m.hop = undefined;
        m.foeId = undefined;
      }
      continue;
    }
    if (m.act === 'attack') {
      const W = K.style === 'boss' ? bossWindup(m) : K.windup;
      if (m.hop) {
        const h = m.hop;
        const k = Math.min(dt, h.dur - h.t) / h.dur;
        moveBy(s, m, Math.cos(h.dir) * h.dist * k, Math.sin(h.dir) * h.dist * k, mobR(m));
        h.t += dt;
        if (!h.hit && Math.hypot(p.x - m.x, p.z - m.z) < mobR(m) + P.r + 0.3) {
          h.hit = true;
          damage(s, m, p);
        }
        if (h.t >= h.dur) m.hop = undefined;
      }
      if ((m.beamUntil ?? 0) > s.t) {
        // 竜宮王の 水の ビーム: 動かずに 同じ 向きへ 出し つづける。線の 上に いると 少しずつ 当たる
        m.face = m.beamDir ?? m.face;
        if (s.t >= (m.beamNext ?? 0)) {
          m.beamNext = s.t + BEAM.every;
          const L = m.beamLen ?? 8;
          s.events.push({ kind: 'mobFx', style: 'beamtick', x: m.x, z: m.z, dir: m.face, r: L, arc: 0 });
          const dx = p.x - m.x;
          const dz = p.z - m.z;
          const along = dx * Math.cos(m.face) + dz * Math.sin(m.face);
          const side = Math.abs(-dx * Math.sin(m.face) + dz * Math.cos(m.face));
          if (along > 0 && along < L + P.r && side < BEAM.w / 2 + P.r) damage(s, m, p, BEAM.mul);
        }
        continue;
      }
      if ((m.spinUntil ?? 0) > s.t) {
        // ボスの 回転: 体が 回り、まわりに 0.4秒 ごとに 当たる
        m.face += dt * 14;
        if (s.t >= (m.spinNext ?? 0)) {
          m.spinNext = s.t + 0.4;
          const r = bossReach('spin');
          s.events.push({ kind: 'mobFx', style: 'spintick', x: m.x, z: m.z, dir: m.face, r, arc: 0 });
          mobHitsProps(s, m.x, m.z, r, true);
          if (Math.hypot(p.x - m.x, p.z - m.z) < r + P.r) damage(s, m, p, 0.6);
        }
        continue;
      }
      if (m.orbit) {
        // 自分の まわりを 1周 飛ぶ。ぶつかると 刺す(1周で 2回 まで)
        const o = m.orbit;
        o.t += dt;
        const a = o.a0 + o.turn * Math.PI * 2 * Math.min(1, o.t / o.dur);
        const nx = o.cx + Math.cos(a) * o.r;
        const nz = o.cz + Math.sin(a) * o.r;
        if (fits(s.floor, nx, nz, mobR(m))) {
          m.face = Math.atan2(nz - m.z, nx - m.x);
          m.x = nx;
          m.z = nz;
        }
        if (o.hit < 2 && Math.hypot(p.x - m.x, p.z - m.z) < mobR(m) + P.r + 0.35 && s.t >= (m.orbitHitAt ?? 0)) {
          o.hit++;
          m.orbitHitAt = s.t + 0.5;
          damage(s, m, p, 0.8);
        }
        if (o.t >= o.dur) m.orbit = undefined;
        continue;
      }
      if (!m.struck && m.actT >= W) {
        m.struck = true;
        if (K.style === 'boss') bossStrike(s, m, K);
        else mobStrike(s, m, K, d, g);
      }
      if (m.actT > W + (K.style === 'boss' ? 0.6 : K.style === 'lunge' ? ADV.hop.dur + 0.2 : 0.35)) {
        m.act = 'free';
        m.hop = undefined;
        m.altNow = false;
      }
      continue;
    }
    // 影の 手下を ねらう(ボスは 自分 だけを ねらう): ゴーレムは まわりの 敵を 引きつける(盾)
    const foe = K.style === 'boss' || K0.flee ? null : minionFoe(s, m, d);
    if (foe) {
      const fd = Math.hypot(foe.x - m.x, foe.z - m.z);
      const fg = Math.atan2(foe.z - m.z, foe.x - m.x);
      m.face = fg;
      const rng = K0.keep !== undefined;
      const reach = rng ? K0.range : K0.range + MINION[foe.kind].r;
      if (fd < reach && s.t >= m.coolUntil && (!rng || lineOfSight(s.floor, m.x, m.z, foe.x, foe.z))) {
        m.act = 'attack';
        m.actT = 0;
        m.struck = false;
        m.altNow = false;
        m.foeId = foe.id;
        m.coolUntil = s.t + K0.cool;
        s.events.push({ kind: 'attack', id: m.id });
      } else if (fd > (rng ? K0.keep! : K0.range * 0.7)) moveBy(s, m, Math.cos(fg) * m.speed * slow * dt, Math.sin(fg) * m.speed * slow * dt, mobR(m));
      continue;
    }
    m.foeId = undefined;
    // 盾の 敵(タテモン)は 向きを かえるのが おそい(うしろへ 回れる)
    if (K0.guard !== undefined) {
      const da = angDiff(g, m.face);
      m.face += Math.sign(da) * Math.min(Math.abs(da), 1.5 * dt);
    } else m.face = g;
    if (K0.flee) {
      // 黄金のフグ: 自分から 逃げる(壁に つまったら 横へ)
      if (d < 9) {
        for (const off of [0, 0.7, -0.7, 1.4, -1.4, 2.1, -2.1]) {
          const a = g + Math.PI + off;
          const ox = m.x;
          const oz = m.z;
          moveBy(s, m, Math.cos(a) * m.speed * slow * dt, Math.sin(a) * m.speed * slow * dt, mobR(m));
          if (Math.hypot(m.x - ox, m.z - oz) > m.speed * slow * dt * 0.5) {
            m.face = a;
            break;
          }
        }
      }
      continue;
    }
    if (K.style === 'boss') {
      // ボス: 近づきながら 順番に 技(技の 前に ねらう 場所が 出る)
      const mv = K.moves![(m.bossStep ?? 0) % K.moves!.length];
      const far = mv !== 'club' && mv !== 'spin';
      const reach = far ? 7 : K.range + P.r;
      if (d < reach && s.t >= m.coolUntil && lineOfSight(s.floor, m.x, m.z, p.x, p.z)) {
        m.act = 'attack';
        m.actT = 0;
        m.struck = false;
        m.bossMove = mv;
        m.bossStep = (m.bossStep ?? 0) + 1;
        m.tx = p.x;
        m.tz = p.z;
        // 怒り: HP 半分 以下で 早くなる【仮】
        m.coolUntil = s.t + K.cool * (m.hp < m.maxHp / 2 ? 0.7 : 1) * (m.rage ? BOSS_RAGE.cool : 1);
        s.events.push({ kind: 'attack', id: m.id });
        const bw = bossWindup(m);
        if (mv === 'press') {
          // 2026-11-27 企画者「ボスの 攻撃も 瞬間移動は やめて」→ ため の 間に ジャンプして 少しずつ ねらった 場所へ
          const dist = Math.hypot(p.x - m.x, p.z - m.z);
          m.hop = { t: 0, dur: bw, dist, dir: g, hit: true };
        }
        if (mv === 'beam') {
          // 水の ビーム: ため の 間に ねらう 線が 出る(動けば よけられる)
          m.beamDir = g;
          m.beamLen = Math.max(2, wallDist(s, m.x, m.z, g, bossReach('beam')));
          s.events.push({ kind: 'bossWarn', move: mv, x: m.x, z: m.z, dir: g, r: m.beamLen, time: bw });
        } else if (mv === 'rain' || mv === 'geyser' || mv === 'vine') {
          // 毒の 雨: 自分の 足もと + まわり 2か所
          m.spots = [{ x: p.x, z: p.z }];
          for (let k = 0; k < 2; k++) {
            const a = s.rng() * Math.PI * 2;
            const rr = 1.8 + s.rng() * 1.6;
            m.spots.push({ x: p.x + Math.cos(a) * rr, z: p.z + Math.sin(a) * rr });
          }
          for (const sp of m.spots) s.events.push({ kind: 'bossWarn', move: mv, x: sp.x, z: sp.z, dir: g, r: bossReach(mv), time: bw, mob: m.mobKind });
        } else
          s.events.push({ kind: 'bossWarn', move: mv, x: mv === 'press' ? p.x : m.x, z: mv === 'press' ? p.z : m.z, dir: g, r: mv === 'roll' || mv === 'charge' ? Math.min(bossReach(mv), wallDist(s, m.x, m.z, g, bossReach(mv))) : bossReach(mv), time: bw });
      } else if (K.bossKeep && d < K.bossKeep) moveBy(s, m, -Math.cos(g) * m.speed * 0.8 * slow * dt, -Math.sin(g) * m.speed * 0.8 * slow * dt, mobR(m));
      else if (d > K.range * 0.7) moveBy(s, m, Math.cos(g) * m.speed * slow * dt, Math.sin(g) * m.speed * slow * dt, mobR(m));
      continue;
    }
    const ranged = K.keep !== undefined;
    const reach = K.style === 'spore' || K.style === 'smash' || K.style === 'lunge' ? K.range : K.range + P.r;
    const canHit = d < reach && (!ranged || lineOfSight(s.floor, m.x, m.z, p.x, p.z));
    // 2つめの 技(数回に 1回。とどく 時だけ)
    const A = K0.alt;
    const altGo = !!A && ((m.atkN ?? 0) + 1) % A.every === 0 && d < A.range + (A.style === 'ring' ? 0 : P.r) && lineOfSight(s.floor, m.x, m.z, p.x, p.z);
    if ((canHit || altGo) && s.t >= m.coolUntil) {
      m.atkN = (m.atkN ?? 0) + 1;
      m.altNow = altGo;
      m.act = 'attack';
      m.actT = 0;
      m.struck = false;
      m.coolUntil = s.t + K.cool;
      s.events.push({ kind: 'attack', id: m.id });
    } else {
      // 遠くから 撃つ 敵は 間を あける・近い 敵は 近づく
      let dir = 0;
      if (ranged) dir = d > K.keep! + 0.6 || !lineOfSight(s.floor, m.x, m.z, p.x, p.z) ? 1 : d < K.keep! - 1.2 ? -0.7 : 0;
      else if (d > K.range * 0.7) dir = 1;
      if (dir) moveBy(s, m, Math.cos(g) * m.speed * slow * dir * dt, Math.sin(g) * m.speed * slow * dir * dt, mobR(m));
    }
    } finally {
      s.player = me;
    }
  }
  stepMobShots(s, dt);
  // 敵の 炎の 魔法(PIXIE): 燃えて いる 間 中に いると 0.5秒 ごとに ダメージ
  if (s.mobFires?.length) {
    for (const f of s.mobFires) {
      if (s.t < f.at || s.t < f.next) continue;
      if (!f.lit) {
        f.lit = true;
        s.events.push({ kind: 'mobFx', style: f.bolt ? 'boltburst' : 'fireburst', x: f.x, z: f.z, dir: 0, r: f.r, arc: 0 });
      }
      if (f.bolt) {
        // 雷: 1回 だけ
        f.next = f.until;
        if (p.act !== 'dead' && Math.hypot(p.x - f.x, p.z - f.z) < f.r + P.r * 0.5) damage(s, f.from, p, 1.3);
        continue;
      }
      if (p.act !== 'dead' && Math.hypot(p.x - f.x, p.z - f.z) < f.r + P.r * 0.5) {
        f.next = s.t + 0.5;
        const n0 = s.events.length;
        damage(s, f.from, p, 0.45);
        // 2026-12-03 企画者「ファイアーフィールド 当たってる とき 気持ち悪く なった」「画面の 揺れ だけ やめて」→ 画面を ゆらさない(赤く 光るのは そのまま)
        for (const ev of s.events.slice(n0)) if (ev.kind === 'hit') ev.dot = true;
      }
    }
    s.mobFires = s.mobFires.filter((f) => s.t < f.until);
  }
  // モブどうし・自分と 重ならない
  const all = [p, ...s.mobs.filter((m) => m.act !== 'dead')];
  for (let i = 0; i < all.length; i++)
    for (let j = i + 1; j < all.length; j++) {
      const a = all[i];
      const b = all[j];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const d = Math.hypot(dx, dz) || 0.001;
      const min = (a.id === 0 ? P.r : mobR(a)) + mobR(b);
      if (d < min) {
        const push = (min - d) / 2;
        // ボスは おされない
        const ba = a.id !== 0 && isBoss(a);
        const bb = isBoss(b);
        const pa = ba ? 0 : bb ? push * 2 : push;
        const pb = bb ? 0 : ba ? push * 2 : push;
        moveBy(s, a, (-dx / d) * pa, (-dz / d) * pa, a.id === 0 ? P.r : mobR(a));
        moveBy(s, b, (dx / d) * pb, (dz / d) * pb, mobR(b));
      }
    }
  openChest(s);
  if (p.act !== 'dead') pickUp(s);
  stepHouse(s, dt);
  stepPuzzles(s, dt);
  if (s.floor.castle) stepCastle(s, dt);
  // ワープ(さいごの 部屋。2026-11-24 企画者「次の 階に 行ける ワープ」)。扉を ぜんぶ ひらかないと 来られない
  s.atExit = s.exitOpen && p.act !== 'dead' && Math.hypot(p.x - s.floor.exit.x, p.z - s.floor.exit.z) < ADV.puzzle.warp;
  // オンライン: みんなが ワープの 上に そろうまで 待つ(仲間は ホストの 合図で 次へ)
  if (s.atExit && !s.netWait) {
    s.result = 'clear';
    // 2026-12-13 亀を 生きた まま 次の ステージまで → 1,000 コイン
    if (s.turtle?.state === 'follow' && s.minions?.some((mi) => mi.kind === 'escort' && mi.hp > 0)) {
      s.turtle.state = 'saved';
      s.earnCoins = (s.earnCoins ?? 0) + TURTLE.coins;
      s.events.push({ kind: 'turtle', what: 'saved' });
    }
    s.events.push({ kind: 'clear' });
  }
  if (p.hp <= 0) {
    // 2026-12-01 倒れても すぐ 負けに しない: あきらめる か 60秒 たつ(ひとりの 時 = 仲間 全員)まで 待つ。この 間も ゲームは 進む
    if (s.downAt == null) {
      s.downAt = s.t;
      s.events.push({ kind: 'down' });
    }
    // 2026-12-03 企画者「全員 倒れた 時の 60秒」→ オンラインで 仲間が 1人でも 立って いる 間は 数えない
    if (s.teamUp) s.downAt = s.t;
    if (s.giveUp || s.t - s.downAt >= DOWN_WAIT) {
      s.result = 'lose';
      s.events.push({ kind: 'lose' });
    }
  }
}

/** 箱を おす: 自分が 箱に 重なったら、当たった 面の 向きに 箱を おす(おせない 時は 自分が 止まる) */
function pushBoxes(s: AdvState): void {
  const p = s.player;
  const r = ADV.player.r;
  const B = ADV.puzzle.box;
  for (const z of s.puzzles) {
    const b = z.box;
    if (!b || z.solved) continue;
    const dx = p.x - b.x;
    const dz = p.z - b.z;
    const ox = B + r - Math.abs(dx);
    const oz = B + r - Math.abs(dz);
    if (ox <= 0 || oz <= 0) continue;
    if (ox < oz) {
      const mv = -Math.sign(dx) * ox;
      if (fits(s.floor, b.x + mv, b.z, B)) b.x += mv;
      else p.x += Math.sign(dx) * ox;
    } else {
      const mv = -Math.sign(dz) * oz;
      if (fits(s.floor, b.x, b.z + mv, B)) b.z += mv;
      else p.z += Math.sign(dz) * oz;
    }
  }
}

/** しかけを 見る(スイッチ・箱・鍵・敵)。解けたら 扉を ひらく */
/**
 * モンスター部屋(2026-11-27 企画者「入ったら 10秒後に 出れなくなって、その 階では 出ない はずの モンスターが いっぱい 現れて、倒すまでか 1分しないと 開かない」)
 */
function stepHouse(s: AdvState, dt: number): void {
  // オンライン: モンスター部屋は ホストだけ(出た 敵は ホストから 届く)
  if (s.netGuest) return;
  const h = s.house;
  const sd = s.floor.sides.find((x) => x.house);
  if (!h || !sd) return;
  const p = s.player;
  const r = sd.room;
  const inside = p.x >= r.x * CELL && p.x < (r.x + r.w) * CELL && p.z >= r.y * CELL && p.z < (r.y + r.h) * CELL;
  const H = ADV.house;
  const c = { x: (r.x + r.w / 2) * CELL, z: (r.y + r.h / 2) * CELL };
  if (h.state === 'idle' && inside) {
    h.state = 'wait';
    h.t = 0;
    s.events.push({ kind: 'house', state: 'wait', x: c.x, z: c.z });
  } else if (h.state === 'wait') {
    h.t += dt;
    // 10秒の 間に 出て いったら もとに もどる(また 入ると はじまる)
    if (h.t >= H.wait && !inside) h.state = 'idle';
    else if (h.t >= H.wait) {
      h.state = 'locked';
      h.t = 0;
      for (const i of sd.door) s.floor.tiles[i] = DOOR;
      // その 階では 出ない 強い モンスター(3階 先の 敵)【仮】
      const lv = Math.min(ALLEY_TOP, s.floorNo + 3);
      const list = FLOOR_MOBS[lv] ?? ALLEY_MOBS;
      const n = H.count + Math.floor(s.rng() * 4);
      const M = ADV.mob;
      const G = ADV.grow;
      for (let k = 0; k < n; k++) {
        const kind = list[Math.floor(s.rng() * list.length)];
        const K = MOB_KINDS[kind];
        const w = cellToWorld(r.x + 1 + Math.floor(s.rng() * (r.w - 2)), r.y + 1 + Math.floor(s.rng() * (r.h - 2)));
        const m = actor(Math.max(0, ...s.mobs.map((o) => o.id)) + 1, w.x, w.z);
        m.mobKind = kind;
        m.maxHp = m.hp = Math.round(M.hp * K.hp * (1 + (s.floorNo - 1) * G.hp));
        m.atk = M.atk * K.atk * (1 + (s.floorNo - 1) * G.atk);
        m.tough = G.tough * s.floorNo * K.tough;
        m.speed = K.speed;
        m.awake = true;
        m.coolUntil = s.t + 1 + s.rng();
        m.face = Math.atan2(p.z - m.z, p.x - m.x);
        s.mobs.push(m);
        s.mobRoom.push(HOUSE_ROOM);
      }
      s.events.push({ kind: 'house', state: 'locked', x: c.x, z: c.z });
    }
  } else if (h.state === 'locked') {
    h.t += dt;
    const left = s.mobs.some((m, k) => s.mobRoom[k] === HOUSE_ROOM && m.act !== 'dead');
    if (!left || h.t >= H.time) {
      h.state = 'done';
      for (const i of sd.door) s.floor.tiles[i] = FLOOR;
      s.events.push({ kind: 'house', state: 'done', x: c.x, z: c.z });
    }
  }
}

function stepPuzzles(s: AdvState, dt: number): void {
  const p = s.player;
  const Z = ADV.puzzle;
  s.puzzles.forEach((z, i) => {
    if (z.solved) return;
    let done = false;
    if (z.kind === 'kill') done = s.mobs.every((m, k) => s.mobRoom[k] !== z.room || m.act === 'dead');
    else if (z.kind === 'switch' && z.plate) {
      if (Math.hypot(p.x - z.plate.x, p.z - z.plate.z) < Z.plate) done = true;
    } else if (z.kind === 'box' && z.box && z.plate) {
      const b = z.box;
      if (Math.hypot(b.x - z.plate.x, b.z - z.plate.z) < Z.plate) {
        b.x = z.plate.x;
        b.z = z.plate.z;
        done = true;
      } else {
        // かべに くっついて 動かせなく なったら、はじめの 場所へ もどす
        const stuck = !fits(s.floor, b.x + 0.2, b.z, Z.box) || !fits(s.floor, b.x - 0.2, b.z, Z.box) || !fits(s.floor, b.x, b.z + 0.2, Z.box) || !fits(s.floor, b.x, b.z - 0.2, Z.box);
        b.stuck = stuck ? b.stuck + dt : 0;
        if (b.stuck > Z.stuckReset && Math.hypot(p.x - b.sx, p.z - b.sz) > Z.box + ADV.player.r + 0.3) {
          s.events.push({ kind: 'boxReset', x: b.x, z: b.z });
          b.x = b.sx;
          b.z = b.sz;
          b.stuck = 0;
        }
      }
    } else if (z.kind === 'bell' && z.bells) {
      done = z.bells.every((b) => b.rung);
    } else if (z.kind === 'fountain' && z.valve) {
      // さわっても しめられる
      if (z.valve.on && Math.hypot(p.x - z.valve.x, p.z - z.valve.z) < ADV.pickR) {
        z.valve.on = false;
        s.events.push({ kind: 'press', x: z.valve.x, z: z.valve.z });
      }
      done = !z.valve.on;
    } else if (z.kind === 'key' && z.key) {
      const k = z.key;
      if (!k.taken && Math.hypot(p.x - k.x, p.z - k.z) < ADV.pickR) {
        k.taken = true;
        s.keys++;
        s.events.push({ kind: 'key', x: k.x, z: k.z });
      }
      const d = s.floor.doors[i];
      if (s.keys > 0 && d && Math.hypot(p.x - d.x, p.z - d.z) < Z.keyDoor) {
        s.keys--;
        done = true;
      }
    }
    if (!done) return;
    z.solved = true;
    s.events.push({ kind: 'solve', i });
    if (z.plate) {
      z.plate.pressed = true;
      s.events.push({ kind: 'press', x: z.plate.x, z: z.plate.z });
    }
    setDoor(s.floor, i, false);
    s.events.push({ kind: 'door', door: i });
  });
}

/** 敵の 攻撃が 出る 時 */
function mobStrike(s: AdvState, m: Actor, K: MobSpec, d: number, g: number): void {
  const p = s.player;
  const P = ADV.player;
  if (K.style === 'shot' || K.style === 'web') {
    const sp = K.style === 'web' ? 7 : m.mobKind === 'ghost' ? 6 : 9;
    s.mobShots.push({ id: ++s.seq, kind: m.mobKind ?? 'slime', x: m.x + Math.cos(m.face) * 0.6, z: m.z + Math.sin(m.face) * 0.6, vx: Math.cos(m.face) * sp, vz: Math.sin(m.face) * sp, r: m.mobKind === 'ghost' ? 0.45 : 0.3, life: K.range / sp + 0.3, from: m, slow: K.style === 'web' });
    return;
  }
  const st = K.style as string;
  if (st === 'shot3' || (st === 'shot' && m.altNow)) {
    // 2つめの 技の 弾(3方向 か 1つ)
    const n = st === 'shot3' ? 3 : 1;
    for (let i = 0; i < n; i++) {
      const a = m.face + (n > 1 ? (i - 1) * 0.35 : 0);
      s.mobShots.push({ id: ++s.seq, kind: m.mobKind ?? 'slime', x: m.x + Math.cos(a) * 0.6, z: m.z + Math.sin(a) * 0.6, vx: Math.cos(a) * 8, vz: Math.sin(a) * 8, r: 0.32, life: K.range / 8 + 0.3, from: m, slow: false });
    }
    return;
  }
  if (st === 'blink') {
    // 消えて 自分の うしろに 出て さわる
    const a = Math.atan2(m.z - p.z, m.x - p.x) + Math.PI;
    const x = p.x + Math.cos(a) * 1.3;
    const z = p.z + Math.sin(a) * 1.3;
    s.events.push({ kind: 'mobFx', style: 'blink', x: m.x, z: m.z, dir: 0, r: 1, arc: 0 });
    if (fits(s.floor, x, z, mobR(m))) {
      m.x = x;
      m.z = z;
    }
    m.face = Math.atan2(p.z - m.z, p.x - m.x);
    s.events.push({ kind: 'mobFx', style: 'blink', x: m.x, z: m.z, dir: 0, r: 1, arc: 0 });
    if (Math.hypot(p.x - m.x, p.z - m.z) < 2) damage(s, m, p);
    return;
  }
  if (st === 'orbit') {
    // 2026-12-02 BEEZ: 自分の まわりを ぐるっと 1周(半径は 今の 距離から 2.2 へ)
    // 2026-12-02 企画者「ハチ 瞬間移動 するの やめて。その場から 円に 回る」→ 今の 場所から 自分の ほうへ 円を えがく(円の 上に 今の 場所)
    const toP = Math.atan2(p.z - m.z, p.x - m.x);
    const rr = Math.max(1.3, Math.min(2.4, Math.hypot(p.x - m.x, p.z - m.z) * 0.55));
    const cx = m.x + Math.cos(toP) * rr;
    const cz = m.z + Math.sin(toP) * rr;
    m.orbit = { t: 0, dur: 1.5, cx, cz, r: rr, a0: Math.atan2(m.z - cz, m.x - cx), turn: s.rng() < 0.5 ? 1 : -1, hit: 0 };
    s.events.push({ kind: 'mobFx', style: 'orbit', x: cx, z: cz, dir: 0, r: rr, arc: 0 });
    return;
  }
  if (st === 'fire' && m.mobKind === 'kaminari') {
    // 2026-12-13 カミナリダマ: 足もとに 印(1秒)→ 雷が 1回 落ちる
    (s.mobFires ??= []).push({ id: ++s.seq, x: p.x, z: p.z, r: 1.4, at: s.t + 1.0, until: s.t + 1.3, next: 0, from: m, bolt: true });
    return;
  }
  if (st === 'fire') {
    // 2026-12-02 PIXIE: 自分の 足もとに 予告の 赤い 輪(1秒)→ 火の 柱 → 4秒 燃える(0.5秒 ごと)
    (s.mobFires ??= []).push({ id: ++s.seq, x: p.x, z: p.z, r: 1.6, at: s.t + 1.0, until: s.t + 5.0, next: 0, from: m });
    return;
  }
  if (st === 'ring') {
    s.events.push({ kind: 'mobFx', style: 'ring', x: m.x, z: m.z, dir: m.face, r: K.range, arc: 0 });
    mobHitsProps(s, m.x, m.z, K.range, false);
    if (d < K.range + P.r) damage(s, m, p, 1.2);
    return;
  }
  if (K.style === 'lunge') {
    // 体当たり: 前へ とびこむ(2026-11-26 企画者「瞬間移動して 攻撃は やめて」→ 0.3秒 かけて とぶ。とんでいる 間に ぶつかると 当たる)
    const before = Math.hypot(p.x - m.x, p.z - m.z);
    m.hop = { t: 0, dur: ADV.hop.dur, dist: Math.min(K.range - 0.6, Math.max(0, before - 0.9)) + 0.4, dir: m.face, hit: false };
    return;
  }
  s.events.push({ kind: 'mobFx', style: K.style, x: m.x, z: m.z, dir: m.face, r: K.range, arc: K.arc });
  // 前の 木・花だんも たたく
  mobHitsProps(s, m.x + Math.cos(m.face) * K.range * 0.6, m.z + Math.sin(m.face) * K.range * 0.6, K.range * 0.6, false);
  if (K.style === 'spore' || K.style === 'smash' ? d < K.range + P.r : d < K.range + P.r + 0.3 && Math.abs(angDiff(g, m.face)) < K.arc) {
    if (K.style !== 'wave' || lineOfSight(s.floor, m.x, m.z, p.x, p.z)) damage(s, m, p);
  }
}

/** 竜宮王の 水の ビーム(2026-12-04): 出す 秒・当たる 間・はば・1回の 強さ【仮】 */
export const BEAM = { dur: 1.6, every: 0.3, w: 1.4, mul: 0.45 };
/** ボスの 技の ため時間 */
function bossWindup(m: Actor): number {
  const W: Record<BossMove, number> = { press: 1.0, spit: 0.7, summon: 0.8, club: 0.85, spin: 0.9, quake: 1.3, rain: 1.1, roll: 0.8, charge: 0.85, rock: 0.75, wave3: 0.7, geyser: 1.1, tornado: 0.8, vine: 1.2, beam: 1.3 };
  return W[m.bossMove ?? 'club'] * (m.rage ? BOSS_RAGE.windup : 1);
}
/** ボスの 技の 広さ */
function bossReach(mv: BossMove): number {
  return ({ press: 2.6, spit: 7, summon: 2, club: 3.4, spin: 3.0, quake: 5.5, rain: 1.7, roll: 8, charge: 8, rock: 9, wave3: 8, geyser: 1.7, tornado: 9, vine: 1.6, beam: 11 } as Record<BossMove, number>)[mv];
}
function bossStrike(s: AdvState, m: Actor, K: MobSpec): void {
  const p = s.player;
  const P = ADV.player;
  const mv = m.bossMove ?? 'club';
  const r = bossReach(mv);
  // ボスの 攻撃は 木・花だんを 1発で こわす(とどく 広さ)
  if (mv !== 'summon' && mv !== 'spit' && mv !== 'wave3' && mv !== 'tornado' && mv !== 'rock' && mv !== 'beam') mobHitsProps(s, mv === 'rain' || mv === 'geyser' || mv === 'vine' ? s.player.x : m.x, mv === 'rain' || mv === 'geyser' || mv === 'vine' ? s.player.z : m.z, Math.min(r, 6), true);
  const d = () => Math.hypot(p.x - m.x, p.z - m.z);
  s.events.push({ kind: 'mobFx', style: mv, x: m.x, z: m.z, dir: m.face, r, arc: mv === 'club' ? K.arc : Math.PI });
  if (mv === 'press') {
    // ジャンプして ねらった 場所に 落ちる
    // (ため の 間に とんで きた。ここで 着地)
    m.hop = undefined;
    s.events.push({ kind: 'mobFx', style: 'smash', x: m.x, z: m.z, dir: 0, r, arc: Math.PI });
    if (d() < r + P.r) damage(s, m, p, 1.2);
  } else if (mv === 'spit') {
    // 毒液: 3方向
    for (const off of [-0.35, 0, 0.35]) {
      const a = m.face + off;
      s.mobShots.push({ id: ++s.seq, kind: 'kingslime', x: m.x + Math.cos(a) * 1.3, z: m.z + Math.sin(a) * 1.3, vx: Math.cos(a) * 7, vz: Math.sin(a) * 7, r: 0.4, life: 1.2, from: m, slow: false });
    }
  } else if (mv === 'summon') {
    // 小さい スライムを 2体 呼ぶ(部屋の 中に 4体まで)
    const room = s.mobRoom[s.mobs.indexOf(m)];
    const alive = s.mobs.filter((o, k) => s.mobRoom[k] === room && o !== m && o.act !== 'dead').length;
    for (let k = 0; k < Math.min(2, 4 - alive); k++) {
      const a = m.face + Math.PI / 2 + k * Math.PI;
      const x = m.x + Math.cos(a) * 2;
      const z = m.z + Math.sin(a) * 2;
      if (!fits(s.floor, x, z, ADV.mob.r)) continue;
      const c = actor(Math.max(...s.mobs.map((o) => o.id)) + 1, x, z);
      // ワールド2 の 中ボスは ACORN を 呼ぶ
      const ck: MobKind = m.mobKind === 'fountking' ? 'acorn' : m.mobKind === 'onigani' ? 'kani' : m.mobKind === 'kagami' ? 'kagamic' : 'slime';
      const S = MOB_KINDS[ck];
      c.mobKind = ck;
      c.maxHp = c.hp = Math.round(ADV.mob.hp * S.hp * 0.6 * (1 + (s.floorNo - 1) * ADV.grow.hp));
      c.atk = ADV.mob.atk * S.atk * (1 + (s.floorNo - 1) * ADV.grow.atk);
      c.tough = ADV.grow.tough * s.floorNo;
      c.speed = S.speed;
      c.awake = true;
      c.coolUntil = s.t + 1;
      c.face = m.face;
      s.mobs.push(c);
      s.mobRoom.push(room);
    }
    // 2026-12-15 鏡の魔女: 分身を 出したら 分身と 入れかわる(どれが 本物か 当てる)
    if (m.mobKind === 'kagami') {
      const cl = s.mobs.filter((o, k) => s.mobRoom[k] === room && o.mobKind === 'kagamic' && o.act !== 'dead');
      const o = cl[Math.floor(s.rng() * (cl.length + 1))];
      if (o) {
        [m.x, o.x] = [o.x, m.x];
        [m.z, o.z] = [o.z, m.z];
      }
      s.events.push({ kind: 'mobFx', style: 'blink', x: m.x, z: m.z, dir: 0, r: 2, arc: 0 });
    }
  } else if (mv === 'wave3') {
    // 水の 玉 3連射(速さを かえて 順に とどく)
    for (const [k, sp] of [8, 10.5, 13].entries()) {
      const a = m.face + (k - 1) * 0.12;
      s.mobShots.push({ id: ++s.seq, kind: m.mobKind === 'raiwashi' ? 'raiwashi' : 'fountking', x: m.x + Math.cos(a) * 1.4, z: m.z + Math.sin(a) * 1.4, vx: Math.cos(a) * sp, vz: Math.sin(a) * sp, r: 0.55, life: r / sp + 0.2, from: m, slow: false });
    }
  } else if (mv === 'tornado') {
    // 花びらの 竜巻: ゆっくり 自分を 追いかける(4秒)
    s.mobShots.push({ id: ++s.seq, kind: 'titan', x: m.x + Math.cos(m.face) * 1.6, z: m.z + Math.sin(m.face) * 1.6, vx: Math.cos(m.face) * 3.2, vz: Math.sin(m.face) * 3.2, r: 0.9, life: 4, from: m, slow: false, home: true });
  } else if (mv === 'beam') {
    // 水の ビーム: 1.6秒 出し つづける(向きは ため の 時の まま)
    m.beamUntil = s.t + BEAM.dur;
    m.beamNext = s.t;
    // 出し おわってから 次の 技まで 少し 間を あける(つづけて 来ない ように)
    m.coolUntil = Math.max(m.coolUntil, s.t + BEAM.dur + 0.9 * (m.rage ? BOSS_RAGE.cool : 1));
  } else if (mv === 'geyser' || mv === 'vine') {
    // 水柱(ジャンプで ふき上がる)・ツタしばり(当たると 少しの 間 動けない)
    for (const sp of m.spots ?? []) {
      s.events.push({ kind: 'mobFx', style: mv, x: sp.x, z: sp.z, dir: 0, r, arc: 0, mob: m.mobKind });
      if (Math.hypot(p.x - sp.x, p.z - sp.z) < r + P.r) {
        damage(s, m, p, mv === 'vine' ? 0.6 : 1.0);
        if (mv === 'vine') p.rootUntil = s.t + 1.6;
        break;
      }
    }
    m.spots = undefined;
  } else if (mv === 'rain') {
    for (const sp of m.spots ?? []) {
      s.events.push({ kind: 'mobFx', style: 'smash', x: sp.x, z: sp.z, dir: 0, r, arc: Math.PI, mob: m.mobKind });
      if (Math.hypot(p.x - sp.x, p.z - sp.z) < r + P.r) {
        damage(s, m, p, 0.9);
        break;
      }
    }
    m.spots = undefined;
  } else if (mv === 'roll' || mv === 'charge') {
    // ころがり突進・突進: 向いた 方へ 一気に 走る(ぶつかると 当たる)
    m.hop = { t: 0, dur: 0.5, dist: Math.max(0, wallDist(s, m.x, m.z, m.face, r) - 0.5), dir: m.face, hit: false };
  } else if (mv === 'rock') {
    // 岩投げ: 大きな 弾
    s.mobShots.push({ id: ++s.seq, kind: 'troll', x: m.x + Math.cos(m.face) * 1.6, z: m.z + Math.sin(m.face) * 1.6, vx: Math.cos(m.face) * 9, vz: Math.sin(m.face) * 9, r: 0.75, life: r / 9, from: m, slow: false });
  } else if (mv === 'club') {
    const g = Math.atan2(p.z - m.z, p.x - m.x);
    if (d() < r + P.r && Math.abs(angDiff(g, m.face)) < K.arc) damage(s, m, p, 1.5);
  } else if (mv === 'spin') {
    // 2026-12-02 企画者「回転の 攻撃は もう少し 長く」→ 大ボスは 1.6秒 回り つづける(0.4秒 ごとに 当たる)
    if (m.mobKind === 'titan') {
      m.spinUntil = s.t + 1.6;
      m.spinNext = s.t;
    } else if (d() < r + P.r) damage(s, m, p, 1.0);
  } else if (mv === 'quake') {
    // 衝撃波: 広い 輪。近いほど 強い
    if (d() < r + P.r) damage(s, m, p, d() < 2.5 ? 1.0 : 0.6);
  }
}

export interface Candle {
  x: number;
  z: number;
  lit: boolean;
  lx: number;
  lz: number;
  lr: number;
}
/** 2026-12-15 ワールド5 の 暗やみ: 自分の まわりの 明るい 広さ・火を つける 近さ【仮】 */
export const DARK = { see: 7, touch: 1.6 };
/**
 * 2026-12-15 企画者「ステージ5 は 部屋から 部屋に つながる 一本道は 落ちる 感じで いい けど、部屋の 中は 穴 じゃなくて マグマに しよう。マグマは 喰らう 感じで」
 * → 部屋の 中の 穴 = マグマ。歩ける・落ちない・上に いる 間 tick 秒ごとに 最大体力の dmg(倍)【仮】
 */
export const LAVA = { tick: 0.5, dmg: 0.08 };
function makeLava(f: Floor): number[] {
  const out: number[] = [];
  for (const r of f.rooms)
    for (let y = r.y; y < r.y + r.h; y++)
      for (let x = r.x; x < r.x + r.w; x++) {
        const i = y * f.w + x;
        if (f.tiles[i] === PIT) out.push(i);
      }
  return out;
}
/** その 場所が マグマか */
export function onLava(s: AdvState, x: number, z: number): boolean {
  const E = s.lavaEdge;
  if (E && x >= E.x0 && x <= E.x1 && z >= E.z0 && z <= E.z1 && (x < E.x0 + E.in || x > E.x1 - E.in || z < E.z0 + E.in || z > E.z1 - E.in)) return true;
  if (!s.lava?.length) return false;
  const f = s.floor;
  const c = Math.floor(z / CELL) * f.w + Math.floor(x / CELL);
  return f.tiles[c] === PIT && s.lava.includes(c);
}
/** 部屋ごとに ロウソク台 2つ(向かいの すみ)。はじまり・ボスの 部屋は はじめから 明るい */
function makeCandles(f: Floor, lit: Set<Room>): Candle[] {
  const out: Candle[] = [];
  const rooms = [...f.rooms, ...f.sides.map((sd) => sd.room)];
  for (const r of rooms) {
    const c = cellToWorld(r.x + r.w / 2 - 0.5, r.y + r.h / 2 - 0.5);
    const lr = (Math.max(r.w, r.h) / 2 + 1.5) * CELL;
    for (const [ox, oy] of [[1, 1], [r.w - 2, r.h - 2], [r.w - 2, 1], [1, r.h - 2]]) {
      const cx = r.x + ox;
      const cy = r.y + oy;
      if (f.tiles[cy * f.w + cx] !== FLOOR) continue;
      const p = cellToWorld(cx, cy);
      out.push({ x: p.x, z: p.z, lit: lit.has(r), lx: c.x, lz: c.z, lr });
      if (out.filter((o) => o.lx === c.x && o.lz === c.z).length >= 2) break;
    }
  }
  return out;
}
/** その 場所が 明るいか(自分の まわり・火の ついた 部屋) */
export function litAt(s: Pick<AdvState, 'candles' | 'player'>, x: number, z: number): boolean {
  if (Math.hypot(x - s.player.x, z - s.player.z) < DARK.see) return true;
  return (s.candles ?? []).some((c) => c.lit && Math.hypot(x - c.lx, z - c.lz) < c.lr);
}

/**
 * 2026-12-15 ワールド5 の ボスの 技(企画者「中ボスと 最後の ボス、動きも 攻撃の パターンも 微妙」「ダークソウルの ような 動き。アクション性を もっと 上げたい」→ 案 A〜O を「全部」)。
 * 大きな 技の あとに すき・ためて から おそく 来る 一撃・回りこむ 動き。数字は ぜんぶ【仮】
 */
export type SoulMove = 'drift' | 'mirrorWalk' | 'slash3' | 'mirrorRing' | 'cloneRush' | 'combo' | 'leap' | 'thrust' | 'bite' | 'tail' | 'charge' | 'roar' | 'breath' | 'stomp' | 'pillar' | 'balls' | 'bolts' | 'dive' | 'gust' | 'ring' | 'streak' | 'storm' | 'crack' | 'meteor' | 'fireball' | 'burrow' | 'fireRing' | 'rocks';
export interface SoulAct {
  mv: SoulMove;
  t: number;
  /** 終わった 合図(ビット) */
  f: number;
  dir: number;
  x: number;
  z: number;
  sx?: number;
  sz?: number;
  len?: number;
  wall?: boolean;
  next?: number;
  pts?: { x: number; z: number; dir: number }[];
  ids?: number[];
}
/** 技と 技の 間・怒り(体力 半分 以下): 速さ・ため の 短さ【仮】 */
export const SOUL = { gap: 0.85, witchGap: 0.7, rageGap: 0.45, rageSpeed: 1.3, rageWind: 0.8 };
const SOUL_CODE: SoulMove[] = ['drift', 'mirrorWalk', 'slash3', 'mirrorRing', 'cloneRush', 'combo', 'leap', 'thrust', 'bite', 'tail', 'charge', 'roar', 'breath', 'stomp', 'pillar', 'balls', 'bolts', 'dive', 'gust', 'ring', 'streak', 'storm', 'crack', 'meteor', 'fireball', 'burrow', 'fireRing', 'rocks'];
/**
 * 2026-12-16 雷の大ワシ(ステージ40)の 技【仮】。企画者「40 の ボスも もっと 動きと パターン ほしい」→ 案 A〜F「全部」。
 * dive = A 急降下・gust = B 羽ばたき 突風・ring = C 雷の 輪・streak = D 稲妻の 道・storm = E 雷を ためる・F 怒ると 技を 2つ つづける。
 * 今までの 突進(charge)・雷の 柱(pillar)・雷の 玉 3連射(balls)・雷の 雨(bolts)も のこす
 */
/**
 * 2026-12-17 魔王の 変身後(恐竜)の 新しい 技【仮】。企画者「変身後の ボスが 変身前と 攻撃が 似てる。バリエーション 増やして」→ 案 A〜G「全部」。
 * crack = A 地割れ・meteor = B 隕石の 雨・fireball = C 火の玉と 炎の 床・burrow = D 地中もぐり・fireRing = E 炎の 柱の 輪・rocks = F 岩なげ・
 * G 最後の 力(体力 1/4 より 少ないと 部屋の 外がわが マグマに なって せまる)。似て いた かみつき連続・踏みつけ・突進は 使わない(H)
 */
export const DINO = { crackLen: 12, crackW: 1.7, meteorT: 3.5, meteorEvery: 0.22, meteorR: 1.6, meteorGap: 14, fireR: 1.9, fireLife: 6, fireTick: 0.5, fireDmg: 0.25, burrowR: 2.6, ringR0: 7.5, ringR1: 1.2, ringT: 2.6, ringGap: 0.45, rockN: 5, lastHp: 0.25, edgeSpeed: 0.15, edgeKeep: 3.2 };
export const EAGLE = { diveUp: 14, diveR: 2.8, diveRing: 5.5, gustR: 10.5, gustArc: 0.6, gustPush: 5.5, ringMax: 9.5, ringGap: 0.5, ringW: 0.75, safeR: 3.8, stormT: 3.2, stormBreak: 0.07, stormEvery: 18 };
/** 連続攻撃(B 3連の 光の刃・F 大剣 3連・J かみつき 連続): 打つ 時・ため・広さ・強さ・前へ 出る 長さ */
interface SoulHit {
  at: number;
  lead: number;
  r: number;
  arc: number;
  mul: number;
  step: number;
  /** 前の 円(たたきつけ)・まわりの 円(回転) */
  kind?: 'slam' | 'spin';
}
function soulCombo(m: Actor): SoulHit[] {
  const A = m.soul!;
  const W = soulWind(m);
  if (A.mv === 'slash3')
    return [
      { at: 0.55, lead: 0.4, r: 3.0, arc: 1.0, mul: 0.8, step: 1.2 },
      { at: 1.0, lead: 0.35, r: 3.0, arc: 1.0, mul: 0.8, step: 1.2 },
      { at: 1.8, lead: 0.6, r: 3.4, arc: 1.1, mul: 1.3, step: 1.6 },
    ].map((h) => ({ ...h, at: h.at * W, lead: h.lead * W }));
  if (A.mv === 'combo') {
    const L: SoulHit[] = [
      { at: 0.6, lead: 0.45, r: 3.6, arc: 1.0, mul: 1.0, step: 1.0 },
      { at: 1.15, lead: 0.4, r: 3.6, arc: 1.0, mul: 1.0, step: 1.0 },
      { at: 2.1, lead: 0.75, r: 2.3, arc: 0, mul: 1.6, step: 0.6, kind: 'slam' },
    ];
    // I 怒り: 4つめ(回転 切り)
    if (soulRage(m)) L.push({ at: 2.8, lead: 0.5, r: 3.6, arc: 0, mul: 1.1, step: 0, kind: 'spin' });
    return L.map((h) => ({ ...h, at: h.at * W, lead: h.lead * W }));
  }
  // bite
  const L: SoulHit[] = [
    { at: 0.5, lead: 0.35, r: 2.8, arc: 0.7, mul: 0.7, step: 1.3 },
    { at: 0.95, lead: 0.35, r: 2.8, arc: 0.7, mul: 0.7, step: 1.3 },
    { at: 1.4, lead: 0.35, r: 2.8, arc: 0.7, mul: 0.7, step: 1.3 },
    { at: 2.05, lead: 0.6, r: 3.5, arc: 0.9, mul: 1.6, step: 1.8 },
  ];
  return L.map((h) => ({ ...h, at: h.at * W, lead: h.lead * W }));
}
function soulRage(m: Actor): boolean {
  return m.mobKind !== 'kagami' && m.hp < m.maxHp / 2;
}
function soulWind(m: Actor): number {
  return soulRage(m) ? SOUL.rageWind : 1;
}
function soulWarn(s: AdvState, m: Actor, shape: 'arc' | 'circle' | 'line' | 'ring' | 'ringgap' | 'safe', x: number, z: number, dir: number, r: number, time: number, arc = 0, w = 0): void {
  s.events.push({ kind: 'bossWarn', move: 'club', x, z, dir, r, time, mob: m.mobKind, shape, arc, w });
}
function soulInArc(p: Actor, x: number, z: number, dir: number, r: number, arc: number): boolean {
  const d = Math.hypot(p.x - x, p.z - z);
  if (d > r + ADV.player.r) return false;
  return arc <= 0 || arc >= Math.PI || d < 0.8 || Math.abs(angDiff(Math.atan2(p.z - z, p.x - x), dir)) < arc;
}
function soulInLine(p: Actor, x: number, z: number, dir: number, len: number, w: number): boolean {
  const dx = p.x - x;
  const dz = p.z - z;
  const along = dx * Math.cos(dir) + dz * Math.sin(dir);
  const side = -dx * Math.sin(dir) + dz * Math.cos(dir);
  return along > -0.5 && along < len + 0.5 && Math.abs(side) < w / 2 + ADV.player.r;
}
/** 3D の 体に 攻撃の 動きを させる(lead 秒 あとに 当たる) */
function soulPose(m: Actor, lead: number): void {
  m.act = 'attack';
  m.actT = Math.max(0, 0.9 - lead);
  m.struck = false;
}
function soulBit(A: SoulAct, b: number): boolean {
  if (A.f & (1 << b)) return false;
  A.f |= 1 << b;
  return true;
}
function soulEnd(s: AdvState, m: Actor): void {
  const A = m.soul;
  if (A?.ids)
    for (const id of A.ids) {
      const c = s.mobs.find((o) => o.id === id);
      if (c && c.act !== 'dead') {
        c.hp = 0;
        c.act = 'dead';
        c.actT = 0;
        s.events.push({ kind: 'mobFx', style: 'blink', x: c.x, z: c.z, dir: 0, r: 1.4, arc: 0 });
      }
    }
  m.soul = undefined;
  m.act = 'free';
  m.airY = 0;
  if (m.vanish) {
    m.vanish = false;
    s.events.push({ kind: 'mobFx', style: 'blink', x: m.x, z: m.z, dir: 0, r: 2, arc: 0 });
  }
  m.land = false;
  m.soulNext = s.t + (soulRage(m) ? SOUL.rageGap : m.mobKind === 'kagami' ? SOUL.witchGap : SOUL.gap);
  // F 雷の大ワシの 怒り: 技を 2つ つづけて 出す
  if (m.mobKind === 'raiwashi' && soulRage(m)) {
    m.soulTwo = !m.soulTwo;
    if (m.soulTwo) m.soulNext = s.t + 0.15;
  }
}
/** 次の 技を えらぶ(同じ 技を 2回 つづけない) */
function soulPick(s: AdvState, m: Actor, d: number): SoulMove | null {
  const last = SOUL_CODE[m.bossStep ?? -1];
  const r = () => s.rng();
  const pickW = (L: [SoulMove, number][]): SoulMove | null => {
    const C = L.filter(([k, w]) => w > 0 && k !== last);
    const sum = C.reduce((a, [, w]) => a + w, 0);
    if (!sum) return null;
    let x = r() * sum;
    for (const [k, w] of C) if ((x -= w) <= 0) return k;
    return C[C.length - 1][0];
  };
  if (m.mobKind === 'kagami') {
    if (d < 3.5 && last !== 'drift' && r() < 0.55) return 'drift';
    return pickW([
      ['mirrorWalk', 3],
      ['slash3', d < 6.5 ? 3 : 0],
      ['mirrorRing', 2],
      ['cloneRush', 2.5],
    ]);
  }
  if (m.mobKind === 'raiwashi') {
    const storm = s.t - (m.stormAt ?? -99) > EAGLE.stormEvery && !m.soulTwo ? 1.5 : 0;
    return d < 5
      ? pickW([
          ['gust', 3],
          ['ring', 3],
          ['dive', 2],
          ['charge', 1.5],
          ['storm', storm],
        ])
      : pickW([
          ['charge', 2.5],
          ['pillar', 2.5],
          ['balls', 2.5],
          ['bolts', 2],
          ['streak', 3],
          ['dive', 2.5],
          ['gust', d < 9 ? 1.5 : 0],
          ['storm', storm],
        ]);
  }
  if (m.mobKind === 'maou')
    return d < 4.8
      ? pickW([
          ['combo', 5],
          ['thrust', 2],
          ['leap', 3],
        ])
      : pickW([
          ['leap', 4.5],
          ['thrust', 4],
          ['combo', d < 7 ? 1 : 0],
        ]);
  // 恐竜: うしろに 回られて いると しっぽ
  if ((m.behindT ?? 0) > 0.8 && last !== 'tail') return 'tail';
  // 2026-12-17 かみつき連続・踏みつけ・突進は 魔王(変身前)と 似て いるので 使わない
  const meteor = s.t - (m.stormAt ?? -99) > DINO.meteorGap ? 2 : 0;
  return d < 4.8
    ? pickW([
        ['tail', 2.5],
        ['roar', 1.2],
        ['breath', 2],
        ['crack', 2.5],
        ['burrow', 1.5],
        ['fireRing', 2],
        ['rocks', 2.5],
        ['meteor', meteor * 0.6],
        ['fireball', 1.2],
      ])
    : pickW([
        ['crack', 3],
        ['meteor', meteor],
        ['fireball', 3],
        ['burrow', 3],
        ['fireRing', 2],
        ['rocks', 2.5],
        ['breath', d < 7 ? 2 : 0],
      ]);
}
/** 2026-12-17 恐竜: 毎フレーム(炎の 床・最後の 力) */
function dinoFrame(s: AdvState, m: Actor, p: Actor, dt: number): void {
  // 炎の 床: 上に いると 少しずつ 痛い
  if (s.fires?.length) {
    s.fires = s.fires.filter((f) => f.until > s.t);
    for (const f of s.fires) {
      if (s.t >= f.fx) {
        f.fx = s.t + 0.3;
        s.events.push({ kind: 'mobFx', style: 'flamePatch', x: f.x, z: f.z, dir: 0, r: f.r, arc: 0, mob: m.mobKind });
      }
      if (s.t >= f.next && Math.hypot(p.x - f.x, p.z - f.z) < f.r + ADV.player.r * 0.5 && p.act !== 'dead') {
        f.next = s.t + DINO.fireTick;
        damage(s, m, p, DINO.fireDmg);
      }
    }
  }
  // G 最後の 力
  if (!m.lastStand && m.hp < m.maxHp * DINO.lastHp) {
    m.lastStand = true;
    const ri = roomAt(s.floor, m.x, m.z);
    const R = s.floor.rooms[ri];
    if (R) {
      const x0 = R.x * CELL;
      const z0 = R.y * CELL;
      const x1 = (R.x + R.w) * CELL;
      const z1 = (R.y + R.h) * CELL;
      s.lavaEdge = { x0, x1, z0, z1, in: 0.4, max: Math.max(0.4, Math.min(x1 - x0, z1 - z0) / 2 - DINO.edgeKeep) };
    }
    s.events.push({ kind: 'mobFx', style: 'lastStand', x: m.x, z: m.z, dir: 0, r: 6, arc: 0, mob: m.mobKind });
    s.events.push({ kind: 'bossRage', id: m.id, x: m.x, z: m.z });
  }
  if (s.lavaEdge) s.lavaEdge.in = Math.min(s.lavaEdge.max, s.lavaEdge.in + DINO.edgeSpeed * dt);
  if (m.lastStand && Math.random() < 0.15) s.events.push({ kind: 'mobFx', style: 'fireburst', x: m.x + (s.rng() - 0.5) * 2, z: m.z + (s.rng() - 0.5) * 2, dir: 0, r: 0.5, arc: 0, mob: 'aura' });
}
function stepSoul(s: AdvState, m: Actor, p: Actor, d: number, g: number, dt: number, slow: number): void {
  const R = mobR(m);
  const spd = m.speed * slow * (soulRage(m) ? SOUL.rageSpeed : 1);
  // うしろに 回られて いる 時間
  m.behindT = Math.abs(angDiff(g, m.face)) > 2.2 && d < 5 ? (m.behindT ?? 0) + dt : 0;
  if (!m.soul) {
    m.face = g;
    // 間あい を とって 回りこむ(魔女は 少し はなれて 浮かぶ)
    const witch = m.mobKind === 'kagami' || m.mobKind === 'raiwashi';
    const near = m.mobKind === 'raiwashi' ? 4.5 : witch ? 4.2 : 3.2;
    const far = m.mobKind === 'raiwashi' ? 8 : witch ? 7 : 5;
    const side = Math.floor(s.t / 2.2 + m.id) % 2 ? 1 : -1;
    let mx = 0;
    let mz = 0;
    if (d > far) {
      mx = Math.cos(g);
      mz = Math.sin(g);
    } else if (d < near && witch) {
      mx = -Math.cos(g);
      mz = -Math.sin(g);
    } else {
      mx = Math.cos(g + side * Math.PI / 2) * 0.6 + Math.cos(g) * (d > near ? 0.3 : 0);
      mz = Math.sin(g + side * Math.PI / 2) * 0.6 + Math.sin(g) * (d > near ? 0.3 : 0);
    }
    moveBy(s, m, mx * spd * dt, mz * spd * dt, R);
    if (s.t >= (m.soulNext ?? 0) && lineOfSight(s.floor, m.x, m.z, p.x, p.z)) {
      const mv = soulPick(s, m, d);
      if (mv) {
        m.bossStep = SOUL_CODE.indexOf(mv);
        m.soul = { mv, t: 0, f: 0, dir: g, x: p.x, z: p.z, sx: m.x, sz: m.z };
        s.events.push({ kind: 'attack', id: m.id });
      }
    }
    return;
  }
  const A = m.soul;
  A.t += dt;
  const t = A.t;
  const W = soulWind(m);
  const hit = (mul: number) => damage(s, m, p, mul);
  switch (A.mv) {
    case 'drift': {
      // E ふわっと 下がる
      m.face = g;
      moveBy(s, m, -Math.cos(g) * 8 * dt, -Math.sin(g) * 8 * dt, R);
      if (t > 0.55) soulEnd(s, m);
      return;
    }
    case 'mirrorWalk': {
      // A 鏡わたり: 消えて → 自分の うしろに 光 → 出て きて 切る
      if (soulBit(A, 0)) {
        s.events.push({ kind: 'mobFx', style: 'blink', x: m.x, z: m.z, dir: 0, r: 2, arc: 0 });
        m.vanish = true;
      }
      if (t >= 0.5 * W && soulBit(A, 1)) {
        let bx = p.x - Math.cos(p.face) * 2.2;
        let bz = p.z - Math.sin(p.face) * 2.2;
        if (!fits(s.floor, bx, bz, R)) {
          bx = p.x + Math.cos(g) * 2.2;
          bz = p.z + Math.sin(g) * 2.2;
        }
        if (!fits(s.floor, bx, bz, R)) {
          bx = m.x;
          bz = m.z;
        }
        A.x = bx;
        A.z = bz;
        s.events.push({ kind: 'mobFx', style: 'mirrorglow', x: bx, z: bz, dir: 0, r: 0.4 * W, arc: 0 });
      }
      if (t >= 0.9 * W && soulBit(A, 2)) {
        m.x = A.x;
        m.z = A.z;
        m.vanish = false;
        s.events.push({ kind: 'mobFx', style: 'blink', x: m.x, z: m.z, dir: 0, r: 2, arc: 0 });
        A.dir = m.face = Math.atan2(p.z - m.z, p.x - m.x);
        soulWarn(s, m, 'arc', m.x, m.z, A.dir, 3.0, 0.45 * W, 0.9);
        soulPose(m, 0.45 * W);
      }
      if (t >= 1.35 * W && soulBit(A, 3)) {
        m.struck = true;
        s.events.push({ kind: 'mobFx', style: 'club', x: m.x, z: m.z, dir: A.dir, r: 3.0, arc: 0.9, mob: m.mobKind });
        if (soulInArc(p, m.x, m.z, A.dir, 3.0, 0.9)) hit(1.3);
      }
      if (t >= 2.0 * W) soulEnd(s, m);
      return;
    }
    case 'slash3':
    case 'combo':
    case 'bite': {
      // B 3連の 光の刃・F 大剣 3連(I 怒り で 4つめ)・J かみつき 連続: 1発ごとに ねらって 前へ 出る。さいごは おそい 大技
      const L = soulCombo(m);
      let busy = false;
      for (let k = 0; k < L.length; k++) {
        const h = L[k];
        if (t >= h.at - h.lead && soulBit(A, k * 2)) {
          A.dir = Math.atan2(p.z - m.z, p.x - m.x);
          m.face = A.dir;
          const cx = h.kind === 'slam' ? m.x + Math.cos(A.dir) * (2.2 + h.step) : m.x + Math.cos(A.dir) * h.step;
          const cz = h.kind === 'slam' ? m.z + Math.sin(A.dir) * (2.2 + h.step) : m.z + Math.sin(A.dir) * h.step;
          if (h.kind === 'slam') soulWarn(s, m, 'circle', cx, cz, 0, h.r, h.lead);
          else if (h.kind === 'spin') soulWarn(s, m, 'circle', m.x, m.z, 0, h.r, h.lead);
          else soulWarn(s, m, 'arc', cx, cz, A.dir, h.r, h.lead, h.arc);
          soulPose(m, h.lead);
        }
        if (t >= h.at - h.lead && t < h.at) {
          busy = true;
          m.face = A.dir;
          moveBy(s, m, (Math.cos(A.dir) * h.step * dt) / h.lead, (Math.sin(A.dir) * h.step * dt) / h.lead, R);
        }
        if (t >= h.at && soulBit(A, k * 2 + 1)) {
          m.struck = true;
          if (h.kind === 'slam') {
            const cx = m.x + Math.cos(A.dir) * 2.2;
            const cz = m.z + Math.sin(A.dir) * 2.2;
            s.events.push({ kind: 'mobFx', style: 'press', x: cx, z: cz, dir: 0, r: h.r, arc: Math.PI, mob: m.mobKind });
            s.events.push({ kind: 'mobFx', style: 'quake', x: cx, z: cz, dir: 0, r: h.r + 1, arc: Math.PI, mob: m.mobKind });
            if (Math.hypot(p.x - cx, p.z - cz) < h.r + ADV.player.r) hit(h.mul);
          } else if (h.kind === 'spin') {
            s.events.push({ kind: 'mobFx', style: 'spintick', x: m.x, z: m.z, dir: 0, r: h.r, arc: Math.PI, mob: m.mobKind });
            if (d < h.r + ADV.player.r) hit(h.mul);
          } else {
            s.events.push({ kind: 'mobFx', style: 'club', x: m.x, z: m.z, dir: A.dir, r: h.r, arc: h.arc, mob: m.mobKind });
            if (soulInArc(p, m.x, m.z, A.dir, h.r, h.arc)) hit(h.mul);
          }
        }
      }
      if (!busy && !(m.act === 'attack' && m.actT < 1.2)) m.act = 'free';
      // さいごの 技の あと 少し すき
      if (t > L[L.length - 1].at + (A.mv === 'slash3' ? 0.65 : 0.9)) soulEnd(s, m);
      return;
    }
    case 'mirrorRing': {
      // C 鏡の 輪: 自分を 鏡で かこむ → 1枚ずつ まん中へ ビーム(輪の 外へ 出れば よけられる)
      const N = 6;
      const lead = 0.55 * W;
      if (soulBit(A, 0)) {
        A.pts = [];
        const a0 = s.rng() * Math.PI * 2;
        for (let k = 0; k < N; k++) {
          const a = a0 + (k * Math.PI * 2) / N;
          const x = p.x + Math.cos(a) * 4.5;
          const z = p.z + Math.sin(a) * 4.5;
          A.pts.push({ x, z, dir: a + Math.PI });
          s.events.push({ kind: 'mobFx', style: 'mirror', x, z, dir: a + Math.PI, r: 0.9 + N * 0.35 + 0.3, arc: 0 });
        }
        soulPose(m, 0.6);
      }
      m.face = g;
      A.pts!.forEach((q, k) => {
        const at = (0.9 + k * 0.35) * W;
        if (t >= at - lead && soulBit(A, 1 + k * 2)) soulWarn(s, m, 'line', q.x, q.z, q.dir, 9, lead, 0, 1.2);
        if (t >= at && soulBit(A, 2 + k * 2)) {
          s.events.push({ kind: 'mobFx', style: 'soulLine', x: q.x, z: q.z, dir: q.dir, r: 9, arc: 1.2, mob: m.mobKind });
          if (soulInLine(p, q.x, q.z, q.dir, 9, 1.2)) hit(0.9);
        }
      });
      if (t > (0.9 + N * 0.35 + 0.4) * W) soulEnd(s, m);
      return;
    }
    case 'cloneRush': {
      // D 分身の 一斉攻撃: 4か所から いっせいに 突っこむ。本物だけ 足もとに 影
      const T0 = 0.9 * W;
      const T1 = T0 + 0.45;
      if (soulBit(A, 0)) {
        const a0 = Math.atan2(m.z - p.z, m.x - p.x);
        const spots: { x: number; z: number }[] = [];
        for (let k = 0; k < 4; k++) {
          const a = a0 + (k * Math.PI) / 2;
          let rr = 5;
          while (rr > 2 && !fits(s.floor, p.x + Math.cos(a) * rr, p.z + Math.sin(a) * rr, R)) rr -= 0.5;
          spots.push({ x: p.x + Math.cos(a) * rr, z: p.z + Math.sin(a) * rr });
        }
        const me = Math.floor(s.rng() * 4);
        const room = s.mobRoom[s.mobs.indexOf(m)];
        A.ids = [];
        A.pts = [];
        spots.forEach((q, k) => {
          const dir = Math.atan2(p.z - q.z, p.x - q.x);
          let who: Actor = m;
          if (k !== me) {
            const c = actor(Math.max(...s.mobs.map((o) => o.id)) + 1, q.x, q.z);
            const S = MOB_KINDS.kagamic;
            c.mobKind = 'kagamic';
            c.maxHp = c.hp = Math.round(ADV.mob.hp * S.hp * 0.6 * (1 + (s.floorNo - 1) * ADV.grow.hp));
            c.atk = m.atk * 0.55;
            c.tough = ADV.grow.tough * s.floorNo;
            c.speed = S.speed;
            c.awake = true;
            c.rushClone = true;
            c.face = dir;
            s.mobs.push(c);
            s.mobRoom.push(room);
            A.ids!.push(c.id);
            who = c;
          } else {
            m.x = q.x;
            m.z = q.z;
            m.face = dir;
          }
          A.pts!.push({ x: q.x, z: q.z, dir });
          s.events.push({ kind: 'mobFx', style: 'blink', x: q.x, z: q.z, dir: 0, r: 1.6, arc: 0 });
          soulWarn(s, m, 'line', q.x, q.z, dir, 10, T0, 0, 1.3);
          who.face = dir;
        });
        soulPose(m, T0);
      }
      const all = [m, ...(A.ids ?? []).map((id) => s.mobs.find((o) => o.id === id)).filter((o): o is Actor => !!o && o.act !== 'dead')];
      if (t >= T0 && t < T1) {
        m.struck = true;
        for (const c of all) {
          const k = c === m ? -1 : A.ids!.indexOf(c.id);
          const dir = c.face;
          const v = 10 / 0.45;
          moveBy(s, c, Math.cos(dir) * v * dt, Math.sin(dir) * v * dt, mobR(c));
          const bit = 8 + (k < 0 ? 0 : k + 1);
          if (Math.hypot(p.x - c.x, p.z - c.z) < mobR(c) + ADV.player.r + 0.3 && soulBit(A, bit)) damage(s, c, p, c === m ? 1.1 : 0.6);
        }
      }
      if (t >= T1 + 0.5) soulEnd(s, m);
      return;
    }
    case 'leap':
    case 'stomp': {
      // G 跳びかかり・O 踏みつけ: しゃがむ → 跳ぶ → 自分の 場所に 落ちる(衝撃波)→ すき
      const big = A.mv === 'stomp';
      const T0 = 0.35 * W;
      const T1 = T0 + 0.8 * W;
      const r = big ? 3.2 : 2.6;
      const ring = big ? 6.5 : 4.5;
      if (t < T0) m.face = g;
      if (t >= T0 && soulBit(A, 0)) {
        A.x = p.x;
        A.z = p.z;
        if (!fits(s.floor, A.x, A.z, R)) {
          A.x = m.x;
          A.z = m.z;
        }
        A.sx = m.x;
        A.sz = m.z;
        soulWarn(s, m, 'circle', A.x, A.z, 0, r, T1 - T0);
        soulWarn(s, m, 'ring', A.x, A.z, 0, ring, T1 - T0);
        soulPose(m, T1 - T0);
      }
      if (t >= T0 && t < T1) {
        const k = (t - T0) / (T1 - T0);
        m.x = A.sx! + (A.x - A.sx!) * k;
        m.z = A.sz! + (A.z - A.sz!) * k;
        m.airY = Math.sin(Math.PI * k) * (big ? 5 : 4);
        m.face = Math.atan2(A.z - A.sz!, A.x - A.sx!);
      }
      if (t >= T1 && soulBit(A, 1)) {
        m.x = A.x;
        m.z = A.z;
        m.airY = 0;
        m.struck = true;
        s.events.push({ kind: 'mobFx', style: 'press', x: m.x, z: m.z, dir: 0, r, arc: Math.PI, mob: m.mobKind });
        s.events.push({ kind: 'mobFx', style: 'quake', x: m.x, z: m.z, dir: 0, r: ring, arc: Math.PI, mob: m.mobKind });
        mobHitsProps(s, m.x, m.z, r, true);
        const dd = Math.hypot(p.x - m.x, p.z - m.z);
        if (dd < r + ADV.player.r) hit(big ? 1.6 : 1.4);
        else if (dd < ring + ADV.player.r) hit(big ? 0.6 : 0.5);
      }
      if (t >= T1 + (big ? 1.1 : 0.95)) soulEnd(s, m);
      return;
    }
    case 'thrust': {
      // H 下がって 突き
      const T0 = 0.4;
      const T1 = T0 + 0.55 * W;
      if (t < T0) {
        m.face = g;
        moveBy(s, m, -Math.cos(g) * 7 * dt, -Math.sin(g) * 7 * dt, R);
      }
      if (t >= T0 && soulBit(A, 0)) {
        A.dir = m.face = Math.atan2(p.z - m.z, p.x - m.x);
        A.len = Math.max(1, wallDist(s, m.x, m.z, A.dir, 9) - 0.6);
        soulWarn(s, m, 'line', m.x, m.z, A.dir, A.len, T1 - T0, 0, 1.6);
        soulPose(m, T1 - T0);
      }
      if (t >= T1 && t < T1 + 0.3) {
        m.struck = true;
        m.face = A.dir;
        const v = A.len! / 0.3;
        moveBy(s, m, Math.cos(A.dir) * v * dt, Math.sin(A.dir) * v * dt, R);
        if (Math.hypot(p.x - m.x, p.z - m.z) < R + ADV.player.r + 0.6 && soulBit(A, 1)) hit(1.3);
        if (soulBit(A, 2)) s.events.push({ kind: 'mobFx', style: 'soulLine', x: m.x, z: m.z, dir: A.dir, r: A.len!, arc: 1.6, mob: m.mobKind });
      }
      if (t >= T1 + 1.1) soulEnd(s, m);
      return;
    }
    case 'tail': {
      // K しっぽ 回転: まわり 全部(うしろも)。怒ると 2回
      const n = soulRage(m) ? 2 : 1;
      for (let k = 0; k < n; k++) {
        const at = (0.75 + k * 0.65) * W;
        const lead = k ? 0.45 * W : 0.75 * W;
        if (t >= at - lead && soulBit(A, k * 2)) {
          soulWarn(s, m, 'circle', m.x, m.z, 0, 4.4, lead);
          soulPose(m, lead);
        }
        if (t >= at && soulBit(A, k * 2 + 1)) {
          m.struck = true;
          s.events.push({ kind: 'mobFx', style: 'spintick', x: m.x, z: m.z, dir: 0, r: 4.4, arc: Math.PI, mob: m.mobKind });
          if (d < 4.4 + ADV.player.r) hit(1.2);
        }
      }
      if (t >= (0.75 + (n - 1) * 0.65) * W + 0.7) soulEnd(s, m);
      return;
    }
    case 'charge': {
      // L 突進: 壁に ぶつかると しばらく ふらふら(攻撃の チャンス)
      const T0 = 0.8 * W;
      if (t < T0) m.face = g;
      if (soulBit(A, 0)) {
        A.dir = g;
        const wd = wallDist(s, m.x, m.z, g, 14);
        A.wall = wd < 14;
        A.len = Math.max(1, wd - R);
        soulWarn(s, m, 'line', m.x, m.z, g, A.len + R, T0, 0, 2.6);
        soulPose(m, T0);
      }
      if (t < T0) A.dir = m.face = g;
      if (t >= T0 && soulBit(A, 1)) {
        // ため の 間に 向きを 合わせ なおす(さいごの 向きで 走る)
        const wd = wallDist(s, m.x, m.z, A.dir, 14);
        A.wall = wd < 14;
        A.len = Math.max(1, wd - R);
        A.sx = m.x;
        A.sz = m.z;
      }
      if (t >= T0 && !(A.f & (1 << 3))) {
        m.struck = true;
        m.face = A.dir;
        const ox = m.x;
        const oz = m.z;
        moveBy(s, m, Math.cos(A.dir) * 15 * dt, Math.sin(A.dir) * 15 * dt, R);
        if (Math.hypot(p.x - m.x, p.z - m.z) < R + ADV.player.r + 0.4 && soulBit(A, 2)) hit(1.5);
        const went = Math.hypot(m.x - A.sx!, m.z - A.sz!);
        const stuck = Math.hypot(m.x - ox, m.z - oz) < 15 * dt * 0.3;
        if (went >= A.len! || stuck) {
          A.f |= 1 << 3;
          if (A.wall || stuck) {
            // 壁に ぶつかった: ふらふら
            s.events.push({ kind: 'mobFx', style: 'press', x: m.x + Math.cos(A.dir) * R, z: m.z + Math.sin(A.dir) * R, dir: 0, r: 2.4, arc: Math.PI, mob: m.mobKind });
            s.events.push({ kind: 'mobFx', style: 'bind', x: m.x, z: m.z, dir: 0, r: 1.6, arc: 0 });
            m.stunUntil = s.t + 2.5;
          }
          soulEnd(s, m);
        }
      }
      if (t > T0 + 2) soulEnd(s, m);
      return;
    }
    case 'crack': {
      // A 地割れ: 足を ふみならす → 割れ目が 3本(怒ると 5本)走る → 少し おくれて 炎が ふき出す
      const T0 = 0.6 * W;
      const T1 = T0 + 0.9;
      if (soulBit(A, 0)) soulPose(m, T0);
      if (t < T0) A.dir = m.face = g;
      if (t >= T0 && soulBit(A, 1)) {
        m.struck = true;
        s.events.push({ kind: 'mobFx', style: 'quake', x: m.x, z: m.z, dir: 0, r: 3, arc: Math.PI, mob: m.mobKind });
        const offs = soulRage(m) ? [-0.9, -0.45, 0, 0.45, 0.9] : [-0.5, 0, 0.5];
        A.pts = offs.map((o) => {
          const dir = A.dir + o;
          const len = Math.max(2, wallDist(s, m.x, m.z, dir, DINO.crackLen));
          soulWarn(s, m, 'line', m.x, m.z, dir, len, T1 - T0, 0, DINO.crackW);
          return { x: len, z: 0, dir };
        });
        A.sx = m.x;
        A.sz = m.z;
      }
      if (t >= T1 && soulBit(A, 2)) {
        let hitOnce = false;
        for (const q of A.pts ?? []) {
          s.events.push({ kind: 'mobFx', style: 'soulLine', x: A.sx!, z: A.sz!, dir: q.dir, r: q.x, arc: DINO.crackW, mob: m.mobKind });
          for (let k = 1; k <= 3; k++) s.events.push({ kind: 'mobFx', style: 'fireburst', x: A.sx! + Math.cos(q.dir) * q.x * (k / 3), z: A.sz! + Math.sin(q.dir) * q.x * (k / 3), dir: 0, r: 1, arc: 0, mob: m.mobKind });
          if (!hitOnce && soulInLine(p, A.sx!, A.sz!, q.dir, q.x, DINO.crackW) && (s.dodgeUntil ?? 0) <= s.t) {
            hitOnce = true;
            hit(1.2);
          }
        }
      }
      if (t >= T1 + 0.6) soulEnd(s, m);
      return;
    }
    case 'meteor': {
      // B 隕石の 雨: 天へ ほえる → 部屋じゅうに 隕石が ふる(自分の 足もとにも)
      const T0 = 0.8 * W;
      const lead = 0.8;
      if (soulBit(A, 0)) {
        m.stormAt = s.t;
        soulPose(m, T0);
        A.pts = [];
        A.next = T0;
      }
      m.face = g;
      if (t >= T0 && soulBit(A, 1)) {
        m.struck = true;
        s.events.push({ kind: 'mobFx', style: 'roar', x: m.x, z: m.z, dir: 0, r: 4, arc: 0, mob: m.mobKind });
      }
      // 落とす 場所を 決める(半分は 自分の 近く)
      if (t >= (A.next ?? 0) && t < T0 + DINO.meteorT) {
        A.next = t + DINO.meteorEvery;
        for (let k = 0; k < 4; k++) {
          const near = s.rng() < 0.45;
          const a = s.rng() * Math.PI * 2;
          const rr = near ? s.rng() * 1.5 : 2 + s.rng() * 7;
          const x = p.x + Math.cos(a) * rr;
          const z = p.z + Math.sin(a) * rr;
          if (!fits(s.floor, x, z, 0.3)) continue;
          A.pts!.push({ x, z, dir: t + lead });
          s.events.push({ kind: 'bossWarn', move: 'rain', x, z, dir: 0, r: DINO.meteorR, time: lead, mob: m.mobKind });
          s.events.push({ kind: 'mobFx', style: 'meteorFall', x, z, dir: 0, r: DINO.meteorR, arc: lead, mob: m.mobKind });
          break;
        }
      }
      for (const q of A.pts ?? [])
        if (q.dir > 0 && t >= q.dir) {
          q.dir = -1;
          s.events.push({ kind: 'mobFx', style: 'fireburst', x: q.x, z: q.z, dir: 0, r: DINO.meteorR, arc: 0, mob: m.mobKind });
          if (Math.hypot(p.x - q.x, p.z - q.z) < DINO.meteorR + ADV.player.r && (s.dodgeUntil ?? 0) <= s.t) hit(0.8);
        }
      if (t >= T0 + DINO.meteorT + lead + 0.3) soulEnd(s, m);
      return;
    }
    case 'fireball': {
      // C 火の玉: 3つ(怒ると 5つ)を 山なりに はく → 落ちた 場所が しばらく 燃える
      const T0 = 0.6 * W;
      const fly = 0.9;
      if (soulBit(A, 0)) soulPose(m, T0);
      if (t < T0) m.face = g;
      if (t >= T0 && soulBit(A, 1)) {
        m.struck = true;
        const n = soulRage(m) ? 5 : 3;
        A.pts = [];
        for (let k = 0; k < n; k++) {
          const a = s.rng() * Math.PI * 2;
          const rr = k === 0 ? 0 : 2.2 + s.rng() * 2.5;
          const x = p.x + Math.cos(a) * rr;
          const z = p.z + Math.sin(a) * rr;
          A.pts.push({ x, z, dir: 0 });
          s.events.push({ kind: 'bossWarn', move: 'rain', x, z, dir: 0, r: DINO.fireR, time: fly, mob: m.mobKind });
          s.events.push({ kind: 'mobFx', style: 'lob', x, z, dir: Math.atan2(m.z - z, m.x - x), r: Math.hypot(m.x - x, m.z - z), arc: fly, mob: m.mobKind });
        }
      }
      if (t >= T0 + fly && soulBit(A, 2)) {
        let hitOnce = false;
        for (const q of A.pts ?? []) {
          s.events.push({ kind: 'mobFx', style: 'fireburst', x: q.x, z: q.z, dir: 0, r: DINO.fireR, arc: 0, mob: m.mobKind });
          (s.fires ??= []).push({ x: q.x, z: q.z, r: DINO.fireR, until: s.t + DINO.fireLife, next: s.t + 0.6, fx: 0 });
          if (!hitOnce && Math.hypot(p.x - q.x, p.z - q.z) < DINO.fireR + ADV.player.r && (s.dodgeUntil ?? 0) <= s.t) {
            hitOnce = true;
            hit(1.0);
          }
        }
      }
      if (t >= T0 + fly + 0.5) soulEnd(s, m);
      return;
    }
    case 'burrow': {
      // D 地中もぐり: 床の 中へ もぐる → 土けむりが 自分を 追う → 足もとから 突き上げる
      const down = 0.45;
      const T1 = down + 1.3 * W;
      const up = 0.55;
      if (soulBit(A, 0)) {
        soulPose(m, down);
        A.x = m.x;
        A.z = m.z;
        A.next = 0;
        s.events.push({ kind: 'mobFx', style: 'quake', x: m.x, z: m.z, dir: 0, r: 3, arc: Math.PI, mob: m.mobKind });
      }
      if (t < down) m.airY = -6 * (t / down) * (t / down);
      else if (t < T1) {
        m.airY = -6;
        if (!m.vanish) m.vanish = true;
        const k = Math.min(1, dt * 2.6);
        const nx = A.x + (p.x - A.x) * k;
        const nz = A.z + (p.z - A.z) * k;
        if (fits(s.floor, nx, nz, R)) {
          A.x = nx;
          A.z = nz;
        }
        if (t >= (A.next ?? 0)) {
          A.next = t + 0.12;
          s.events.push({ kind: 'mobFx', style: 'burrowTrail', x: A.x, z: A.z, dir: 0, r: 1.4, arc: 0, mob: m.mobKind });
        }
      }
      if (t >= T1 && soulBit(A, 1)) {
        soulWarn(s, m, 'circle', A.x, A.z, 0, DINO.burrowR, up);
        m.x = A.x;
        m.z = A.z;
        soulPose(m, up);
      }
      if (t >= T1 + up && soulBit(A, 2)) {
        m.vanish = false;
        m.struck = true;
        s.events.push({ kind: 'mobFx', style: 'fireburst', x: m.x, z: m.z, dir: 0, r: DINO.burrowR, arc: 0, mob: m.mobKind });
        s.events.push({ kind: 'mobFx', style: 'quake', x: m.x, z: m.z, dir: 0, r: DINO.burrowR + 1.5, arc: Math.PI, mob: m.mobKind });
        if (Math.hypot(p.x - m.x, p.z - m.z) < DINO.burrowR + ADV.player.r && (s.dodgeUntil ?? 0) <= s.t) {
          hit(1.4);
          shove(s, Math.atan2(p.z - m.z, p.x - m.x), 6);
        }
      }
      if (t >= T1 + up) {
        const k = Math.min(1, (t - T1 - up) / 0.35);
        m.airY = Math.sin(Math.PI * k) * 2.5;
      }
      if (t >= T1 + up + 1.0) soulEnd(s, m);
      return;
    }
    case 'fireRing': {
      // E 炎の 柱の 輪: 自分の まわりを 炎が かこみ、輪が 小さく なる(すき間から 外へ にげる)
      const T0 = 0.8 * W;
      if (soulBit(A, 0)) {
        soulPose(m, T0);
        A.sx = p.x;
        A.sz = p.z;
        A.dir = s.rng() * Math.PI * 2;
        A.next = 0;
        soulWarn(s, m, 'ringgap', p.x, p.z, A.dir, DINO.ringR0, T0, DINO.ringGap, DINO.ringR0 - 0.6);
      }
      m.face = g;
      if (t >= T0 && t < T0 + DINO.ringT) {
        m.struck = true;
        const k = (t - T0) / DINO.ringT;
        const rad = DINO.ringR0 + (DINO.ringR1 - DINO.ringR0) * k;
        // すき間は ゆっくり 回る
        const gap = A.dir + k * 1.2;
        if (t >= (A.next ?? 0)) {
          A.next = t + 0.08;
          s.events.push({ kind: 'mobFx', style: 'fireRingFx', x: A.sx!, z: A.sz!, dir: gap, r: rad, arc: DINO.ringGap, mob: m.mobKind });
        }
        const pd = Math.hypot(p.x - A.sx!, p.z - A.sz!);
        const inGap = Math.abs(angDiff(Math.atan2(p.z - A.sz!, p.x - A.sx!), gap)) < DINO.ringGap;
        if (Math.abs(pd - rad) < 0.7 && !inGap && (s.dodgeUntil ?? 0) <= s.t && soulBit(A, 1)) hit(1.1);
      }
      if (t >= T0 + DINO.ringT + 0.4) soulEnd(s, m);
      return;
    }
    case 'rocks': {
      // F 岩なげ: しっぽで 床の 岩を はね飛ばす(扇の 形に 5つ。怒ると 7つ)
      const T0 = 0.75 * W;
      if (soulBit(A, 0)) {
        A.dir = g;
        const n = soulRage(m) ? 7 : DINO.rockN;
        soulWarn(s, m, 'arc', m.x, m.z, g, 9, T0, 0.15 * (n - 1) + 0.15);
        soulPose(m, T0);
      }
      if (t < T0) A.dir = m.face = g;
      if (t >= T0 && soulBit(A, 1)) {
        m.struck = true;
        const n = soulRage(m) ? 7 : DINO.rockN;
        for (let k = 0; k < n; k++) {
          const a = A.dir + (k - (n - 1) / 2) * 0.3;
          const sp = 9 + (k % 2) * 2;
          s.mobShots.push({ id: ++s.seq, kind: 'troll', x: m.x + Math.cos(a) * 1.8, z: m.z + Math.sin(a) * 1.8, vx: Math.cos(a) * sp, vz: Math.sin(a) * sp, r: 0.7, life: 10 / sp, from: m, slow: false });
        }
        s.events.push({ kind: 'mobFx', style: 'quake', x: m.x, z: m.z, dir: 0, r: 2.5, arc: Math.PI, mob: m.mobKind });
      }
      if (t >= T0 + 0.8) soulEnd(s, m);
      return;
    }
    case 'pillar':
    case 'bolts': {
      // 雷の 柱(足もと + まわり 2か所)・雷の 雨(2回。怒ると 3回)
      const waves = A.mv === 'pillar' ? 1 : soulRage(m) ? 3 : 2;
      const lead = 0.85 * W;
      for (let k = 0; k < waves; k++) {
        const at = lead + k * 0.55;
        if (t >= at - lead && soulBit(A, k * 2)) {
          A.pts = [{ x: p.x, z: p.z, dir: 0 }];
          for (let j = 0; j < 2; j++) {
            const a = s.rng() * Math.PI * 2;
            const rr = 1.8 + s.rng() * 1.8;
            A.pts.push({ x: p.x + Math.cos(a) * rr, z: p.z + Math.sin(a) * rr, dir: 0 });
          }
          for (const q of A.pts) s.events.push({ kind: 'bossWarn', move: A.mv === 'pillar' ? 'geyser' : 'rain', x: q.x, z: q.z, dir: 0, r: 1.7, time: lead, mob: m.mobKind });
          soulPose(m, lead);
        }
        if (t >= at && soulBit(A, k * 2 + 1)) {
          m.struck = true;
          let hitOnce = false;
          for (const q of A.pts ?? []) {
            s.events.push({ kind: 'mobFx', style: A.mv === 'pillar' ? 'geyser' : 'smash', x: q.x, z: q.z, dir: 0, r: 1.7, arc: 0, mob: m.mobKind });
            if (!hitOnce && Math.hypot(p.x - q.x, p.z - q.z) < 1.7 + ADV.player.r) {
              hitOnce = true;
              hit(A.mv === 'pillar' ? 1.0 : 0.9);
            }
          }
        }
      }
      if (t >= lead + (waves - 1) * 0.55 + 0.5) soulEnd(s, m);
      return;
    }
    case 'balls': {
      // 雷の 玉 3連射(怒ると 2回)
      const T0 = 0.7 * W;
      const n = soulRage(m) ? 2 : 1;
      if (soulBit(A, 0)) soulPose(m, T0);
      m.face = g;
      for (let k = 0; k < n; k++)
        if (t >= T0 + k * 0.5 && soulBit(A, k + 1)) {
          m.struck = true;
          for (const [j, sp] of [8, 10.5, 13].entries()) {
            const a = g + (j - 1) * 0.12;
            s.mobShots.push({ id: ++s.seq, kind: 'raiwashi', x: m.x + Math.cos(a) * 1.4, z: m.z + Math.sin(a) * 1.4, vx: Math.cos(a) * sp, vz: Math.sin(a) * sp, r: 0.55, life: 8 / sp + 0.2, from: m, slow: false });
          }
        }
      if (t >= T0 + (n - 1) * 0.5 + 0.6) soulEnd(s, m);
      return;
    }
    case 'dive': {
      // A 急降下: 上へ 消える → 影が 自分を 追う → 止まった 影の 場所へ 落ちる(衝撃)
      const up = 0.5;
      const T1 = up + 1.4 * W;
      const fall = 0.5;
      if (soulBit(A, 0)) {
        soulPose(m, up);
        A.x = p.x;
        A.z = p.z;
        A.next = 0;
      }
      if (t < up) m.airY = EAGLE.diveUp * (t / up) * (t / up);
      else if (t < T1) {
        m.airY = EAGLE.diveUp;
        if (!m.vanish) {
          m.vanish = true;
          s.events.push({ kind: 'mobFx', style: 'blink', x: m.x, z: m.z, dir: 0, r: 2, arc: 0 });
        }
        // 影が 少し おくれて 追う
        const k = Math.min(1, dt * 3.2);
        const nx = A.x + (p.x - A.x) * k;
        const nz = A.z + (p.z - A.z) * k;
        if (fits(s.floor, nx, nz, R)) {
          A.x = nx;
          A.z = nz;
        }
        if (t >= (A.next ?? 0)) {
          A.next = t + 0.08;
          s.events.push({ kind: 'mobFx', style: 'diveShadow', x: A.x, z: A.z, dir: 0, r: EAGLE.diveR, arc: 0, mob: m.mobKind });
        }
      }
      if (t >= T1 && soulBit(A, 1)) {
        soulWarn(s, m, 'circle', A.x, A.z, 0, EAGLE.diveR, fall);
        soulWarn(s, m, 'ring', A.x, A.z, 0, EAGLE.diveRing, fall);
        m.x = A.x;
        m.z = A.z;
        m.vanish = false;
        soulPose(m, fall);
      }
      if (t >= T1 && t < T1 + fall) {
        const k = (t - T1) / fall;
        m.airY = EAGLE.diveUp * (1 - k * k);
      }
      if (t >= T1 + fall && soulBit(A, 2)) {
        m.airY = 0;
        m.struck = true;
        s.events.push({ kind: 'mobFx', style: 'smash', x: m.x, z: m.z, dir: 0, r: EAGLE.diveR, arc: Math.PI, mob: m.mobKind });
        s.events.push({ kind: 'mobFx', style: 'quake', x: m.x, z: m.z, dir: 0, r: EAGLE.diveRing, arc: Math.PI, mob: m.mobKind });
        mobHitsProps(s, m.x, m.z, EAGLE.diveR, true);
        const dd = Math.hypot(p.x - m.x, p.z - m.z);
        if (dd < EAGLE.diveR + ADV.player.r) hit(1.5);
        else if (dd < EAGLE.diveRing + ADV.player.r) hit(0.5);
      }
      if (t >= T1 + fall + 0.9) soulEnd(s, m);
      return;
    }
    case 'gust': {
      // B 羽ばたき 突風: 前の 扇の 中に いると うしろへ 押される(穴に 落ちる ことも ある)
      const T0 = 0.7 * W;
      const T1 = T0 + 1.6;
      if (soulBit(A, 0)) {
        A.dir = g;
        soulWarn(s, m, 'arc', m.x, m.z, g, EAGLE.gustR, T0, EAGLE.gustArc);
        soulPose(m, T0);
        A.next = 0;
      }
      if (t < T0) A.dir = m.face = g;
      if (t >= T0 && t < T1) {
        m.struck = true;
        m.face = A.dir;
        if (t >= (A.next ?? 0)) {
          A.next = t + 0.12;
          s.events.push({ kind: 'mobFx', style: 'gust', x: m.x, z: m.z, dir: A.dir, r: EAGLE.gustR, arc: EAGLE.gustArc, mob: m.mobKind });
        }
        if (soulInArc(p, m.x, m.z, A.dir, EAGLE.gustR, EAGLE.gustArc) && (s.dodgeUntil ?? 0) <= s.t) {
          if (s.floor.castle) shove(s, A.dir, EAGLE.gustPush);
          else moveBy(s, p, Math.cos(A.dir) * EAGLE.gustPush * dt, Math.sin(A.dir) * EAGLE.gustPush * dt, ADV.player.r);
          if (soulBit(A, 1)) hit(0.3);
        }
      }
      if (t >= T1 + 0.4) soulEnd(s, m);
      return;
    }
    case 'ring': {
      // C 雷の 輪: 床に 降りて、すき間の ある 雷の 輪を 広げる(すき間から にげる)。怒ると 2回
      m.land = true;
      const T0 = 0.8 * W;
      const grow = 1.1;
      const n = soulRage(m) ? 2 : 1;
      for (let k = 0; k < n; k++) {
        const st = T0 + k * (grow + 0.35);
        if (t >= st - T0 && soulBit(A, k * 3)) {
          A.dir = s.rng() * Math.PI * 2;
          A.sx = m.x;
          A.sz = m.z;
          soulWarn(s, m, 'ringgap', m.x, m.z, A.dir, EAGLE.ringMax, T0, EAGLE.ringGap, 1.2);
          soulPose(m, T0);
        }
        if (t >= st && t < st + grow) {
          m.struck = true;
          const rad = 1.2 + (EAGLE.ringMax - 1.2) * ((t - st) / grow);
          if (t >= (A.next ?? 0)) {
            A.next = t + 0.07;
            s.events.push({ kind: 'mobFx', style: 'thunderRing', x: A.sx!, z: A.sz!, dir: A.dir, r: rad, arc: EAGLE.ringGap, mob: m.mobKind });
          }
          const pd = Math.hypot(p.x - A.sx!, p.z - A.sz!);
          const inGap = Math.abs(angDiff(Math.atan2(p.z - A.sz!, p.x - A.sx!), A.dir)) < EAGLE.ringGap;
          if (Math.abs(pd - rad) < EAGLE.ringW && !inGap && soulBit(A, k * 3 + 1)) hit(1.1);
        }
      }
      if (t >= T0 + (n - 1) * (grow + 0.35) + grow + 0.5) soulEnd(s, m);
      return;
    }
    case 'streak': {
      // D 稲妻の 道: 一直線に 飛びぬける → 通った あとが 少し おくれて 光る
      const T0 = 0.6 * W;
      const run = 0.3;
      if (t < T0) m.face = g;
      if (soulBit(A, 0)) {
        A.dir = g;
        A.len = Math.max(2, wallDist(s, m.x, m.z, g, 16) - R);
        soulWarn(s, m, 'line', m.x, m.z, g, A.len + R, T0, 0, 2.2);
        soulPose(m, T0);
      }
      if (t < T0) A.dir = g;
      if (t >= T0 && soulBit(A, 1)) {
        A.len = Math.max(2, wallDist(s, m.x, m.z, A.dir, 16) - R);
        A.sx = m.x;
        A.sz = m.z;
      }
      if (t >= T0 && t < T0 + run) {
        m.struck = true;
        m.face = A.dir;
        moveBy(s, m, (Math.cos(A.dir) * A.len! * dt) / run, (Math.sin(A.dir) * A.len! * dt) / run, R);
        if (Math.hypot(p.x - m.x, p.z - m.z) < R + ADV.player.r + 0.3 && soulBit(A, 2)) hit(1.1);
      }
      const L = Math.hypot(m.x - (A.sx ?? m.x), m.z - (A.sz ?? m.z));
      if (t >= T0 + run && soulBit(A, 3)) soulWarn(s, m, 'line', A.sx!, A.sz!, A.dir, L, 0.6, 0, 1.8);
      if (t >= T0 + run + 0.6 && soulBit(A, 4)) {
        s.events.push({ kind: 'mobFx', style: 'soulLine', x: A.sx!, z: A.sz!, dir: A.dir, r: L, arc: 1.8, mob: m.mobKind });
        for (let k = 0; k <= 3; k++) s.events.push({ kind: 'mobFx', style: 'boltburst', x: A.sx! + Math.cos(A.dir) * L * (k / 3), z: A.sz! + Math.sin(A.dir) * L * (k / 3), dir: 0, r: 1, arc: 0, mob: m.mobKind });
        if (soulInLine(p, A.sx!, A.sz!, A.dir, L, 1.8) && (s.dodgeUntil ?? 0) <= s.t) hit(1.2);
      }
      if (t >= T0 + run + 1.1) soulEnd(s, m);
      return;
    }
    case 'storm': {
      // E 雷を ためる: 床に 降りて ためる(攻撃の チャンス。強く 当てると ふらふら)→ 止められないと 近く 以外 ぜんぶに 雷
      m.land = true;
      const T = EAGLE.stormT * W;
      if (soulBit(A, 0)) {
        m.stormAt = s.t;
        A.len = m.hp;
        A.next = 0;
        soulWarn(s, m, 'safe', m.x, m.z, 0, EAGLE.safeR, T);
      }
      m.act = 'attack';
      m.actT = 0;
      m.struck = false;
      if (t >= (A.next ?? 0)) {
        A.next = t + 0.3;
        s.events.push({ kind: 'mobFx', style: 'stormGlow', x: m.x, z: m.z, dir: 0, r: 2 + t, arc: 0, mob: m.mobKind });
      }
      if (A.len! - m.hp >= m.maxHp * EAGLE.stormBreak) {
        s.events.push({ kind: 'mobFx', style: 'bind', x: m.x, z: m.z, dir: 0, r: 2, arc: 0 });
        s.events.push({ kind: 'mobFx', style: 'press', x: m.x, z: m.z, dir: 0, r: 2.4, arc: Math.PI, mob: m.mobKind });
        soulEnd(s, m);
        m.stunUntil = s.t + 2.5;
        m.land = true;
        return;
      }
      if (t >= T && soulBit(A, 1)) {
        m.act = 'free';
        s.events.push({ kind: 'mobFx', style: 'stormBlast', x: m.x, z: m.z, dir: 0, r: 12, arc: 0, mob: m.mobKind });
        for (let k = 0; k < 10; k++) {
          const a = (k / 10) * Math.PI * 2 + s.rng() * 0.4;
          const rr = EAGLE.safeR + 1.2 + s.rng() * 6;
          s.events.push({ kind: 'mobFx', style: 'boltburst', x: m.x + Math.cos(a) * rr, z: m.z + Math.sin(a) * rr, dir: 0, r: 1.4, arc: 0, mob: m.mobKind });
        }
        if (d > EAGLE.safeR + ADV.player.r * 0.5 && (s.dodgeUntil ?? 0) <= s.t) hit(1.8);
      }
      if (t >= T + 0.8) soulEnd(s, m);
      return;
    }
    case 'roar': {
      // M 咆哮: 近くに いると はじきとばす
      const T0 = 0.7 * W;
      if (soulBit(A, 0)) {
        soulWarn(s, m, 'ring', m.x, m.z, 0, 6, T0);
        soulPose(m, T0);
      }
      m.face = g;
      if (t >= T0 && soulBit(A, 1)) {
        m.struck = true;
        s.events.push({ kind: 'mobFx', style: 'roar', x: m.x, z: m.z, dir: 0, r: 6, arc: 0, mob: m.mobKind });
        if (d < 6 + ADV.player.r && (s.dodgeUntil ?? 0) <= s.t) {
          hit(0.3);
          for (let k = 0; k < 12; k++) moveBy(s, p, Math.cos(g) * 0.3, Math.sin(g) * 0.3, ADV.player.r);
        }
      }
      if (t >= T0 + 0.8) soulEnd(s, m);
      return;
    }
    case 'breath': {
      // N 火の 息: 右から 左へ なぎはらう
      const T0 = 0.7 * W;
      const T1 = T0 + 1.2;
      if (soulBit(A, 0)) {
        A.dir = g;
        soulWarn(s, m, 'arc', m.x, m.z, g, 6.5, T0, 1.1);
        soulPose(m, T0);
      }
      if (t >= T0 && t < T1) {
        m.struck = true;
        const k = (t - T0) / (T1 - T0);
        const a = A.dir + 1.0 - 2.0 * k;
        m.face = a;
        if (t >= (A.next ?? 0)) {
          A.next = t + 0.12;
          for (const rr of [2, 3.8, 5.6]) s.events.push({ kind: 'mobFx', style: 'fireburst', x: m.x + Math.cos(a) * rr, z: m.z + Math.sin(a) * rr, dir: a, r: 1, arc: 0 });
          const pa = Math.atan2(p.z - m.z, p.x - m.x);
          if (d < 6.5 + ADV.player.r && Math.abs(angDiff(pa, a)) < 0.32 && t >= (A.len ?? 0)) {
            A.len = t + 0.3;
            hit(0.4);
          }
        }
      }
      if (t >= T1 + 0.6) soulEnd(s, m);
      return;
    }
  }
}

/** 2026-12-15 ミラーゴースト: いま 光って いるか(体の 番号で ずらす) */
export function mirrorOn(s: Pick<AdvState, 't'>, m: Actor): boolean {
  const R = mobSpec(m).reflect;
  if (!R || m.act === 'dead') return false;
  return (s.t + m.id * 1.37) % R.every < R.dur;
}
/** 2026-12-16 変身 前の セリフ【仮】。auto = 画面が セリフを 出せない 時に 変身する までの 秒 */
export const MAOU_TALK = {
  auto: 6,
  lines: ['ぐっ……！ この わたしが、ここまで 追いつめられる とは……。', 'よかろう。 もう 手かげんは せぬ。', 'この 城の 地の 底に ねむる 太古の 力……。 その 身で 思い知るが よい！'],
};
/** 2026-12-16 魔王が 倒れかけた: 体力 1 で 止まり、セリフ(画面へ 知らせる) */
export function maouTalk(s: AdvState, m: Actor): void {
  if (m.soul) soulEnd(s, m);
  m.hp = 1;
  m.talk = s.t;
  m.act = 'free';
  m.actT = 0;
  m.vx = m.vz = 0;
  m.airY = 0;
  s.events.push({ kind: 'maouTalk', id: m.id });
}
/** 2026-12-15 魔王の 変身(体力 もとどおり・大きく なる)。変身後の 体力 = はじめの 体力 × (maou2.hp / maou.hp)【仮】 */
export function maouChange(s: AdvState, m: Actor): void {
  m.maxHp = m.hp = Math.round(m.maxHp * (MOB_KINDS.maou2.hp / MOB_KINDS.maou.hp));
  m.atk *= MOB_KINDS.maou2.atk / MOB_KINDS.maou.atk;
  m.mobKind = 'maou2';
  m.talk = undefined;
  m.bossStep = 0;
  m.soul = undefined;
  m.airY = 0;
  m.soulNext = s.t + 2.2;
  m.act = 'free';
  m.actT = 0;
  m.hop = undefined;
  m.beamUntil = 0;
  m.spinUntil = 0;
  m.coolUntil = s.t + 2.2;
  s.events.push({ kind: 'mobFx', style: 'transform', x: m.x, z: m.z, dir: 0, r: 4, arc: 0 });
}

function stepMobShots(s: AdvState, dt: number): void {
  // オンラインの 仲間: 弾は ホストから 0.1秒 ごとに 届く。その 間も 前へ 進めて おく(2026-12-05 企画者「招待された 側で 敵の 攻撃が コマ送り みたい」)
  if (s.netGuest) {
    for (const sh of s.mobShots) {
      sh.x += sh.vx * dt;
      sh.z += sh.vz * dt;
    }
    return;
  }
  const p0 = s.player;
  for (const sh of s.mobShots) {
    // オンライン: 弾は いちばん 近い 人を ねらう・当たる
    const p = s.allies?.length ? [p0, ...s.allies].filter((a) => a.act !== 'dead').sort((a, b) => Math.hypot(a.x - sh.x, a.z - sh.z) - Math.hypot(b.x - sh.x, b.z - sh.z))[0] ?? p0 : p0;
    if (sh.home) {
      // 自分の ほうへ 少しずつ 向きを かえる
      const want = Math.atan2(p.z - sh.z, p.x - sh.x);
      const cur = Math.atan2(sh.vz, sh.vx);
      const na = cur + Math.max(-1.6 * dt, Math.min(1.6 * dt, angDiff(want, cur)));
      const sp = Math.hypot(sh.vx, sh.vz);
      sh.vx = Math.cos(na) * sp;
      sh.vz = Math.sin(na) * sp;
    }
    sh.x += sh.vx * dt;
    sh.z += sh.vz * dt;
    sh.life -= dt;
    const mi = s.minions?.find((x) => x.hp > 0 && Math.hypot(x.x - sh.x, x.z - sh.z) < sh.r + MINION[x.kind].r);
    const tw = s.tideWall;
    if (!passable(s.floor, sh.x, sh.z)) {
      sh.life = 0;
      // 弾が 木・花だんに 当たると たたく(ボスの 弾は 1発で)
      const cx = Math.floor(sh.x / CELL);
      const cz = Math.floor(sh.z / CELL);
      const c = s.crates.find((k) => k.hits && k.hp > 0 && k.cx === cx && k.cy === cz);
      if (c) hitOneCrate(s, c, isBoss(sh.from) ? 99 : 1);
    } else if (tw && Math.hypot(tw.x - sh.x, tw.z - sh.z) < tw.r + sh.r) {
      // 潮の壁が 敵の 弾を 受け止めて はじける
      sh.life = 0;
      s.events.push({ kind: 'mobFx', style: 'tideburst', x: tw.x, z: tw.z, dir: 0, r: 1.2, arc: 0 });
      s.tideWall = null;
    }
    else if (mi) {
      // 影の 手下が 弾を 受ける(ゴーレムは 盾に なる)
      hurtMinion(s, mi, sh.from, sh.slow ? 0.6 : 1);
      sh.life = 0;
    } else if (p.act !== 'dead' && Math.hypot(p.x - sh.x, p.z - sh.z) < sh.r + ADV.player.r) {
      damage(s, sh.from, p, sh.slow ? 0.6 : 1, undefined, sh.slow);
      if (sh.slow && p === p0) p.slowUntil = s.t + ADV.webTime;
      sh.life = 0;
    }
  }
  s.mobShots = s.mobShots.filter((x) => x.life > 0);
}

/** 敵が ねらう 影の 手下: ゴーレムは 近く(5)の 敵を 引きつける。ほかの 手下は 自分より 近くて すぐ そば(2.5)なら */
function minionFoe(s: AdvState, m: Actor, dPlayer: number): Minion | null {
  if (!s.minions?.length) return null;
  let best: Minion | null = null;
  let bd = 99;
  for (const mi of s.minions) {
    if (mi.hp <= 0) continue;
    const d = Math.hypot(mi.x - m.x, mi.z - m.z);
    // 亀(連れて いく): 敵に ねらわれ やすい
    const ok = mi.kind === 'golem' ? d < 5 : mi.kind === 'escort' ? d < 3.5 && d < dPlayer + 1 : d < 2.5 && d < dPlayer;
    const score = mi.kind === 'golem' ? d - 3 : d;
    if (ok && score < bd) {
      bd = score;
      best = mi;
    }
  }
  return best;
}
/** 杖の おまけ: 業火の杖 = やけど・深淵の杖 = 守りが 下がる */
function minionExtra(s: AdvState, mi: Minion, t: Actor): void {
  if (t.hp <= 0) return;
  if (mi.onHit === 'burn' && (t.dotUntil ?? 0) <= s.t) setStatus(s, t, 'やけど', Math.round(s.player.atk * mi.mul));
  if (mi.onHit === 'curse' && (t.defDownUntil ?? 0) <= s.t) setStatus(s, t, '防御ダウン', 0);
}
/** 影の 手下を 回復(最大は 呼んだ 時の 体力) */
function healMinion(s: AdvState, mi: Minion, amt: number): void {
  const add = Math.min(amt, mi.maxHp - mi.hp);
  mi.hp += add;
  s.events.push({ kind: 'mobFx', style: 'minionheal', x: mi.x, z: mi.z, dir: 0, r: add, arc: 0 });
}
/** 影の 手下が ダメージを 受ける(かたさは 自分の 守りの 何倍か) */
function hurtMinion(s: AdvState, mi: Minion, from: Actor, mul = 1): void {
  const K = MINION[mi.kind];
  const m = (from.atkDownUntil ?? 0) > s.t ? mul * ADV.status.atkDownMul : mul;
  const tough = s.player.tough * (mi.toughK ?? K.tough);
  const dmg = Math.max(1, Math.round(from.atk * m * (ADV.defK / (ADV.defK + tough)) * (0.9 + s.rng() * 0.2)));
  mi.hp = Math.max(0, mi.hp - dmg);
  s.events.push({ kind: 'mobFx', style: 'minionhurt', x: mi.x, z: mi.z, dir: 0, r: dmg, arc: 0 });
}

/** 今 いる 部屋(部屋の 外は -1) */
export const playerRoom = (s: AdvState): number => roomAt(s.floor, s.player.x, s.player.z);

/** この 冒険で もらえる ごほうび(勝っても 負けても 倒した ぶんは もらえる【仮】) */
export function adventureReward(s: AdvState): { exp: number; coins: number } {
  return { exp: s.earnExp ?? 0, coins: s.earnCoins ?? 0 };
}
/**
 * 敵を 倒した 時の 経験値(2026-12-03 企画者「経験値は 敵の 強さに よって 変えて。ステージ 1〜10 は 1から 3 とか」)。
 * ふつうの 敵: 弱い 1・ふつう 2・強い 3(ステージ 11〜20 は +1 で 2〜4)。
 * ボス: ステージ 5 = 15・10 = 25・15 = 30・20 = 50(同じ日「ステージで 増やす」)
 */
export const EXP_TIER: Partial<Record<string, 1 | 2 | 3>> = { ratz: 1, pige: 1, batz: 1, ghost: 1, beez: 1, ducky: 1, slime: 2, shroom: 2, spider: 2, skele: 2, acorn: 2, bubble: 2, pixie: 2, sprinky: 2, mimic: 3, golem: 3, statue: 3, armorbug: 3, kurage: 1, tako: 1, utsubo: 1, fugu: 2, tatsu: 2, ebi: 2, kani: 3, hotate: 3, umibozu: 3, same: 3, goldfugu: 1, shinju: 2, kumowata: 1, rappa: 1, zenmai: 1, tsumuji: 2, fusen: 2, hata: 2, kaminari: 2, karappo: 3, tatemon: 3, kujira: 3 , kageboshi: 2, rosoku: 1, karakasa: 1, kusari: 2, mirror: 2, nabe: 2, kanoke: 3, kamakiri: 3, kasegolem: 3, kagamic: 1 };
export const BOSS_EXP: Record<number, number> = { 5: 15, 10: 25, 15: 30, 20: 50 };
export function killExp(floorNo: number, kind: string | undefined, boss: boolean): number {
  if (boss) return BOSS_EXP[floorNo] ?? (floorNo % 10 === 0 ? 25 : 15) + Math.floor((floorNo - 1) / 10) * 15;
  return (EXP_TIER[kind ?? ''] ?? 2) + (floorNo > 10 ? 1 : 0);
}
/** 敵を 倒した 時の ごほうび(雑魚・中ボス・ボスで ちがう)。頭の 上に 出す */
function killReward(s: AdvState, m: Actor): void {
  const R = ADV.reward[!isBoss(m) ? 'mob' : isTopBoss(m) ? 'boss' : 'mid'];
  // 2026-12-03 企画者「経験値と コインは 割ろう。割れない 場合は 1で」→ みんなで 行く 時は 人数で 割る(切り捨て・少なくとも 1)
  const n = s.party ?? 1;
  const split = (v: number) => (n > 1 ? Math.max(1, Math.floor(v / n)) : v);
  const exp = split(killExp(s.floorNo, m.mobKind, isBoss(m)));
  const coins = split(R.coins * (m.mobKind === 'goldfugu' ? SEA_RARE.goldCoins : m.rare ? RARE.coins : 1));
  s.earnExp = (s.earnExp ?? 0) + exp;
  s.earnCoins = (s.earnCoins ?? 0) + coins;
  if (s.petKind && !s.petDead && s.minions?.some((x) => x.kind === 'pet' && x.hp > 0)) petGain(s, exp);
  s.events.push({ kind: 'mobFx', style: 'reward', x: m.x, z: m.z, dir: 0, r: exp, arc: coins });
}

// ---------------- 2026-12-03 オンライン(みんなで ダンジョン) ----------------
/** 敵が ねらう 人: いちばん 近い 生きて いる 人(自分 か 仲間) */
function nearestFoe(s: AdvState, m: Actor, me: Actor): Actor {
  let best = me;
  let bd = me.act === 'dead' ? 1e9 : Math.hypot(me.x - m.x, me.z - m.z);
  for (const a of s.allies ?? []) {
    if (a.act === 'dead') continue;
    const d = Math.hypot(a.x - m.x, a.z - m.z);
    if (d < bd) {
      bd = d;
      best = a;
    }
  }
  return best;
}

/** 仲間の 場所(ホスト側)。id は 100 + 部屋での 番号 */
export function setAlly(s: AdvState, id: number, x: number, z: number, hp: number, maxHp: number, tough: number, dead: boolean): void {
  s.allies ??= [];
  let a = s.allies.find((o) => o.id === id);
  if (!a) {
    a = actor(id, x, z);
    a.ally = true;
    s.allies.push(a);
  }
  a.x = x;
  a.z = z;
  a.hp = hp;
  a.maxHp = maxHp;
  a.tough = tough;
  a.act = dead ? 'dead' : 'free';
}
/** 仲間の いやしの 玉で 回復(倒れて いる 時は なし) */
export function netHeal(s: AdvState, amt: number): boolean {
  if (s.player.act === 'dead' || amt <= 0) return false;
  heal(s, Math.round(amt));
  return true;
}
/** 仲間の 回復の 場(サンクチュアリ など)の 上に いる 自分の 手下(仲間に した モンスター・影の 手下)を 回復 */
export function netHealArea(s: AdvState, a: HealArea): boolean {
  if (!(a.r > 0) || !(a.k > 0)) return false;
  const f = { x: a.x, z: a.z, r: a.r, ...(a.cross ? { shape: 'cross' as const } : {}) } as Field;
  let any = false;
  for (const mi of s.minions ?? [])
    if (mi.hp > 0 && mi.hp < mi.maxHp && inField(f, mi.x, mi.z)) {
      healMinion(s, mi, Math.max(1, Math.round(mi.maxHp * Math.min(a.k, 0.2))));
      any = true;
    }
  return any;
}
/** オンラインの 仲間を 回復(仲間の スマホへ 送る。こちらの 画面にも 仲間の 上に +数字) */
function healMate(s: AdvState, mate: Actor, amt: number): void {
  s.events.push({ kind: 'healAlly', ally: mate.id, amt });
  const got = Math.min(amt, Math.max(0, mate.maxHp - mate.hp));
  s.events.push({ kind: 'mobFx', style: 'minionheal', x: mate.x, z: mate.z, dir: 0, r: got, arc: 0 });
}
export function dropAlly(s: AdvState, id: number): void {
  s.allies = (s.allies ?? []).filter((a) => a.id !== id);
}

/** 仲間(ほかの スマホ)の 攻撃が 敵に 当たった(ホストで 敵の HP を へらす・倒したら ごほうび) */
export function netMobHit(s: AdvState, id: number, dmg: number): void {
  const m = s.mobs.find((o) => o.id === id);
  if (!m || m.act === 'dead' || m.talk !== undefined) return;
  m.hp = Math.max(0, m.hp - dmg);
  m.awake = true;
  // 仲間が とどめ でも 魔王は 変身へ
  if (m.hp <= 0 && m.mobKind === 'maou') return maouTalk(s, m);
  if (m.hp <= 0) netKill(s, m);
}

/** 手下の ボス(竜宮王の 手下の 竜) */
const isPairBoss = (m: Actor): boolean => Object.values(BOSS_PAIR).includes(m.mobKind as MobKind);
/** ほかの ボスが まだ いる */
const bossLeft = (s: AdvState, m: Actor): boolean => s.mobs.some((o) => o !== m && o.act !== 'dead' && isBoss(o));
/** 手下の ボスが 倒れた → のこった ボスが 怒る(2026-12-04 企画者「手下が やられたら ボスの 攻撃スピードと 威力が 強く なる」) */
function bossRage(s: AdvState): void {
  for (const o of s.mobs)
    if (o.act !== 'dead' && isBoss(o) && !o.rage) {
      o.rage = true;
      o.atk *= BOSS_RAGE.atk;
      s.events.push({ kind: 'bossRage', id: o.id, x: o.x, z: o.z });
    }
}

/** 敵が 倒れた(ほかの 人が 倒した): 自分にも 経験値・コイン・落とし物(みんな もらえる) */
export function netKill(s: AdvState, m: Actor): void {
  if (m.act === 'dead') return;
  m.netDone = true;
  m.hp = 0;
  m.act = 'dead';
  m.actT = 0;
  s.kills++;
  killReward(s, m);
  if (isBoss(m) && bossLeft(s, m)) {
    if (isPairBoss(m) || TWIN.kinds.includes(m.mobKind as MobKind)) bossRage(s);
  } else if (isBoss(m)) {
    s.events.push({ kind: 'open', x: m.x, z: m.z });
    for (const o of s.mobs) if (o !== m && o.act !== 'dead') (o.hp = 0), (o.act = 'dead'), (o.netDone = true);
  }
  s.events.push({ kind: 'die', id: m.id, x: m.x, z: m.z });
  dropFrom(s, m);
}

/** 敵(ホストの スマホが 動かして いる)の 攻撃が 自分に 当たった */
export function netHurt(s: AdvState, mobId: number, mul: number, web: boolean): void {
  const m = s.mobs.find((o) => o.id === mobId);
  const p = s.player;
  if (!m || p.act === 'dead') return;
  damage(s, m, p, mul);
  if (web) p.slowUntil = s.t + ADV.webTime;
}

/** ほかの 人が 仕掛けを といた(扉が ひらく) */
export function netSolve(s: AdvState, i: number): void {
  const z = s.puzzles[i];
  if (!z || z.solved) return;
  z.solved = true;
  if (z.plate) z.plate.pressed = true;
  setDoor(s.floor, i, false);
  s.events.push({ kind: 'door', door: i });
}

/** ホストで 増えた 敵(よばれた 敵・モンスター部屋)を 仲間の 方にも 作る */
export function netAddMob(s: AdvState, id: number, kind: MobKind, x: number, z: number, hp: number, maxHp: number, atk: number, tough: number, room: number): Actor {
  const m = actor(id, x, z);
  m.mobKind = kind;
  m.hp = hp;
  m.maxHp = maxHp;
  m.atk = atk;
  m.tough = tough;
  m.speed = MOB_KINDS[kind]?.speed ?? 2;
  m.awake = true;
  s.mobs.push(m);
  s.mobRoom.push(room);
  return m;
}

/** よみがえりの葉を 仲間に 使う(持って いる 時。1こ へる) */
export function takeLeaf(s: AdvState): boolean {
  if (s.player.act === 'dead') return false;
  const i = s.bag.findIndex((b) => useKindOf(b) === 'leaf');
  if (i < 0) return false;
  takeFromBag(s.bag, i, 1);
  return true;
}

/** ほかの 人が 箱を おした */
export function netBox(s: AdvState, i: number, x: number, z: number): void {
  const b = s.puzzles[i]?.box;
  if (!b || s.puzzles[i].solved) return;
  b.x = x;
  b.z = z;
  b.stuck = 0;
}
/** ほかの 人が 鐘を 鳴らした(k = 何番目)・元栓を しめた(k = -1)・鍵を ひろった(k = -2) */
export function netPress(s: AdvState, i: number, k: number): void {
  const z = s.puzzles[i];
  if (!z) return;
  if (k === -2) {
    if (z.key) z.key.taken = true;
    return;
  }
  const o = k === -1 ? z.valve : z.bells?.[k];
  if (!o) return;
  if (k === -1 ? !z.valve!.on : z.bells![k].rung) return;
  if (k === -1) z.valve!.on = false;
  else z.bells![k].rung = true;
  s.events.push({ kind: 'press', x: o.x, z: o.z });
}
/** ほかの 人が 置き物を たたいた・こわした(落とし物は こわした 人から 届く) */
export function netCrate(s: AdvState, prop: number, hits: number, broken: boolean): void {
  const c = s.crates.find((o) => o.prop === prop);
  if (!c || c.hp <= 0) return;
  const x = (c.cx + 0.5) * CELL;
  const z = (c.cy + 0.5) * CELL;
  if (c.hits) c.hits = Math.max(0, Math.min(c.hits, hits));
  if (broken) {
    c.hp = 0;
    s.floor.tiles[c.cy * s.floor.w + c.cx] = FLOOR;
  }
  s.events.push({ kind: 'crate', x, z, prop, broken });
}
/** ほかの 人の 落とし物(みんなに 見える) */
export function netDrop(s: AdvState, nk: string, x: number, z: number, item: AdvItem): void {
  if (s.drops.some((d) => d.nk === nk)) return;
  s.drops.push({ id: ++s.seq, x, z, item, share: true, nk });
}
/** ほかの 人が 落とし物を ひろった */
export function netPick(s: AdvState, nk: string): void {
  s.drops = s.drops.filter((d) => d.nk !== nk);
}
/** モンスター部屋(ホストから 届く): 扉を しめる・あける */
export function netHouse(s: AdvState, state: 'wait' | 'locked' | 'done'): void {
  const h = s.house;
  const sd = s.floor.sides.find((x) => x.house);
  if (!h || !sd || h.state === state || h.state === 'done') return;
  h.state = state;
  h.t = 0;
  if (state === 'wait') return;
  for (const i of sd.door) s.floor.tiles[i] = state === 'locked' ? DOOR : FLOOR;
  const r = sd.room;
  s.events.push({ kind: 'house', state, x: (r.x + r.w / 2) * CELL, z: (r.y + r.h / 2) * CELL });
}
/** ホストから 届いた 敵の 炎の 魔法(r・あと 何秒で 燃える・消える) */
export function netMobFires(s: AdvState, list: number[][]): void {
  const old = new Map((s.mobFires ?? []).map((f) => [f.id, f]));
  s.mobFires = list.map(([id, x, z, r, at, until, from]) => {
    const o = old.get(id);
    if (o) return o;
    const m = s.mobs.find((k) => k.id === from) ?? s.mobs[0];
    return { id, x: x / 100, z: z / 100, r: r / 100, at: s.t + at / 100, until: s.t + until / 100, next: 0, from: m };
  });
}


/**
 * 2026-12-07 ワールド4「天空の城」の しかけ(企画者「落ちて しまう 穴を 結構 作る。落ちたら 死んで、最初の 部屋で 倒れて いる」
 * 「近道の 扉・細い 橋・崩れる 床・岩が 転がって くる・敵の 攻撃が ノックバック」)【仮】数字
 * fall = 落ちて 見えなく なるまでの 秒・knock = 敵の 攻撃で ふっとぶ 強さ(倍)・shove = ふっとぶ 秒
 * crumb = 乗ってから 崩れる までの 秒・back = 崩れて から もどる までの 秒
 * rock = 岩の 速さ・大きさ・ダメージ(最大 HP の 割合)・ふっとぶ 強さ
 */
export const CASTLE = {
  /** ふちの ゆとり(この 距離まで 床に かかって いれば 落ちない) */
  edge: 0.35, fall: 0.9, knock: 2.2, shove: 0.2, crumb: 0.8, back: 5, rock: { speed: 6, r: 0.85, dmg: 0.2, knock: 11 }, door: 2.4 };

/** ふっとぶ(向き g・強さ k) */
function shove(s: AdvState, g: number, k: number): void {
  s.shove = { vx: Math.cos(g) * k, vz: Math.sin(g) * k, until: s.t + CASTLE.shove };
}

/** 穴に 落ちて 最初の 部屋で 倒れる(いつもの 倒れた 時と 同じ。復活すると 最初の 部屋から) */
function fallDown(s: AdvState): void {
  const p = s.player;
  s.fall = null;
  s.shove = null;
  p.hp = 0;
  p.act = 'dead';
  p.actT = 0;
  p.vx = p.vz = 0;
  p.x = s.floor.start.x;
  p.z = s.floor.start.z;
  p.face = -Math.PI / 2;
}

/** 体の まわりも ぜんぶ 穴の 上(ふちに 少し かかって いる 時は 落ちない。2026-12-07 落ちやすすぎた ため)【仮】 */
function overPit(f: Floor, x: number, z: number): boolean {
  const e = CASTLE.edge;
  return isPit(f, x - e, z) && isPit(f, x + e, z) && isPit(f, x, z - e) && isPit(f, x, z + e);
}

function stepCastle(s: AdvState, dt: number): void {
  const f = s.floor;
  const C = f.castle!;
  const p = s.player;
  const alive = p.act !== 'dead';
  // 2026-12-15 ワールド5: ロウソク台に 近づくと 火が つく(同じ 部屋の 台も いっしょに)
  for (const c of s.candles ?? []) {
    if (c.lit || !alive || Math.hypot(p.x - c.x, p.z - c.z) > DARK.touch) continue;
    for (const o of s.candles!) if (o.lx === c.lx && o.lz === c.lz) o.lit = true;
    s.events.push({ kind: 'mobFx', style: 'candle', x: c.x, z: c.z, dir: 0, r: c.lr, arc: 0 });
  }
  // ふっとび
  if (s.shove) {
    if (s.t >= s.shove.until || !alive) s.shove = null;
    else moveOpen(s, p, s.shove.vx * dt, s.shove.vz * dt, ADV.player.r);
  }
  // 恐竜が 倒れたら せまる マグマは 消える
  if (s.lavaEdge && !s.mobs.some((o) => o.lastStand && o.act !== 'dead' && o.mobKind === 'maou2')) s.lavaEdge = undefined;
  // 穴に 落ちる(体の まん中が 穴の 上)
  if (s.fall) {
    if (s.t - s.fall.t >= CASTLE.fall) fallDown(s);
  } else if (alive && onLava(s, p.x, p.z)) {
    // マグマ: 落ちない かわりに 焼ける
    if (s.t >= (s.lavaNext ?? 0)) {
      s.lavaNext = s.t + LAVA.tick;
      const dmg = Math.max(1, Math.round(p.maxHp * LAVA.dmg));
      p.hp = Math.max(0, p.hp - dmg);
      s.events.push({ kind: 'hit', target: 0, x: p.x, z: p.z, dmg, crit: false });
      s.events.push({ kind: 'mobFx', style: 'lava', x: p.x, z: p.z, dir: 0, r: 1, arc: 0 });
      if (p.hp <= 0) {
        p.act = 'dead';
        p.actT = 0;
      }
    }
  } else if (alive && isPit(f, p.x, p.z) && overPit(f, p.x, p.z)) {
    s.fall = { t: s.t, x: p.x, z: p.z };
    s.shove = null;
    s.dodgeUntil = s.t + CASTLE.fall + 0.1;
    p.vx = p.vz = 0;
    s.events.push({ kind: 'fall', x: p.x, z: p.z });
  }
  // 崩れる 床
  const at = s.crumbAt ?? (s.crumbAt = {});
  const down = s.crumbDown ?? (s.crumbDown = {});
  const pc = Math.floor(p.z / CELL) * f.w + Math.floor(p.x / CELL);
  for (const c of C.crumbs) {
    if (f.tiles[c] === CRUMB) {
      if (at[c] == null && alive && !s.fall && c === pc) {
        at[c] = s.t;
        s.events.push({ kind: 'crumb', cell: c, st: 'shake' });
      }
      if (at[c] != null && s.t - at[c] >= CASTLE.crumb) {
        f.tiles[c] = PIT;
        delete at[c];
        down[c] = s.t;
        s.events.push({ kind: 'crumb', cell: c, st: 'drop' });
      }
    } else if (f.tiles[c] === PIT && down[c] != null && s.t - down[c] >= CASTLE.back) {
      f.tiles[c] = CRUMB;
      delete down[c];
      s.events.push({ kind: 'crumb', cell: c, st: 'back' });
    }
  }
  // 近道の 扉: 奥の 部屋の 中から 近づくと 開く
  const sc = C.shortcut;
  if (sc && !s.shortcutOpen && alive && roomAt(f, p.x, p.z) === sc.room && Math.hypot(p.x - sc.x, p.z - sc.z) < CASTLE.door) openShortcut(s);
  if (s.w5Traps || s.gate) stepTraps(s);
  // 転がる 岩
  const R = CASTLE.rock;
  const rocks = s.rocks ?? (s.rocks = []);
  const next = s.rockNext ?? (s.rockNext = C.rocks.map((l) => l.phase));
  C.rocks.forEach((l, k) => {
    if (s.t < next[k]) return;
    next[k] = s.t + l.every;
    const len = Math.hypot(l.bx - l.ax, l.bz - l.az) || 1;
    rocks.push({ id: ++s.seq, lane: k, x: l.ax, z: l.az, vx: ((l.bx - l.ax) / len) * R.speed, vz: ((l.bz - l.az) / len) * R.speed, d: 0 });
  });
  for (let i = rocks.length - 1; i >= 0; i--) {
    const r = rocks[i];
    const l = C.rocks[r.lane];
    // 2026-12-15 企画者「転がる 岩は ちゃんと 穴が ある ところまで 転がるか、壁に 当たって 砕けて なくなる」
    if (r.drop !== undefined) {
      r.x += r.vx * dt * 0.6;
      r.z += r.vz * dt * 0.6;
      if (s.t - r.drop > 1.2) rocks.splice(i, 1);
      continue;
    }
    const sp = Math.hypot(r.vx, r.vz) || 1;
    const ax = r.x + (r.vx / sp) * R.r;
    const az = r.z + (r.vz / sp) * R.r;
    const ahead = tileAt(f, ax, az);
    if (ahead !== FLOOR && ahead !== CRUMB && ahead !== PIT) {
      s.events.push({ kind: 'rockBreak', x: r.x, z: r.z });
      rocks.splice(i, 1);
      continue;
    }
    r.x += r.vx * dt;
    r.z += r.vz * dt;
    r.d += R.speed * dt;
    // まん中が 穴の 上に 出たら 落ちる(崩れて 穴に なって いる 床も)
    if (isPit(f, r.x, r.z) || r.d > 120) {
      r.drop = s.t;
      continue;
    }
    void l;
    if (!alive || s.fall || (s.dodgeUntil ?? 0) > s.t) continue;
    if (Math.hypot(p.x - r.x, p.z - r.z) < R.r + ADV.player.r && !(r as Rock & { hit?: boolean }).hit) {
      (r as Rock & { hit?: boolean }).hit = true;
      const dmg = Math.max(1, Math.round(p.maxHp * R.dmg));
      p.hp = Math.max(0, p.hp - dmg);
      s.events.push({ kind: 'hit', target: 0, x: p.x, z: p.z, dmg, crit: false });
      s.events.push({ kind: 'rockHit', x: r.x, z: r.z });
      if (p.hp <= 0) {
        p.act = 'dead';
        p.actT = 0;
        continue;
      }
      p.act = 'hurt';
      p.actT = 0;
      // 横へ はじかれる(転がる 向きに 少し + 岩の 線から はなれる 向き)
      const nx = -r.vz;
      const nz = r.vx;
      const side = (p.x - r.x) * nx + (p.z - r.z) * nz >= 0 ? 1 : -1;
      shove(s, Math.atan2(nz * side * 2 + r.vz * 0.15, nx * side * 2 + r.vx * 0.15), R.knock);
    }
  }
}

/** 近道の 扉を 開ける(自分・オンラインの 仲間から) */
export function openShortcut(s: AdvState): void {
  const sc = s.floor.castle?.shortcut;
  if (!sc || s.shortcutOpen) return;
  s.shortcutOpen = true;
  for (const c of sc.cells) s.floor.tiles[c] = FLOOR;
  s.events.push({ kind: 'shortcut' });
}

/** 罠で ケガ(最大 HP の 割合)。倒れる ことも ある */
function trapHurt(s: AdvState, k: number, style: 'spike' | 'blade' | 'cage', x: number, z: number): boolean {
  const p = s.player;
  const dmg = Math.max(1, Math.round(p.maxHp * k));
  p.hp = Math.max(0, p.hp - dmg);
  s.events.push({ kind: 'hit', target: 0, x: p.x, z: p.z, dmg, crit: false });
  s.events.push({ kind: 'trap', style, x, z });
  if (p.hp <= 0) {
    p.act = 'dead';
    p.actT = 0;
    return false;
  }
  return true;
}

/** 2026-12-18 ワールド5 の 罠と レバー(毎フレーム) */
function stepTraps(s: AdvState): void {
  const p = s.player;
  const alive = p.act !== 'dead' && !s.fall;
  const safe = !alive || (s.dodgeUntil ?? 0) > s.t;
  const hit = s.trapHit ?? (s.trapHit = {});
  const cages = s.cages ?? (s.cages = {});
  const C = TRAP.cage;
  (s.w5Traps ?? []).forEach((t, i) => {
    if (t.kind === 'spike') {
      if (safe || spikeState(t, s.t) !== 2) return;
      const h = TRAP.spike.half + ADV.player.r * 0.5;
      if (Math.abs(p.x - t.x) > h || Math.abs(p.z - t.z) > h) return;
      const round = spikeRound(t, s.t);
      if (hit[i] === round) return;
      hit[i] = round;
      if (trapHurt(s, TRAP.spike.dmg, 'spike', p.x, p.z)) (p.act = 'hurt'), (p.actT = 0);
    } else if (t.kind === 'blade') {
      if (safe) return;
      const b = bladePos(t, s.t);
      if (Math.abs(b.sw) > TRAP.blade.low || s.t - (hit[i] ?? -9) < TRAP.blade.again) return;
      const along = t.axis === 'x' ? p.x - b.x : p.z - b.z;
      const perp = t.axis === 'x' ? p.z - b.z : p.x - b.x;
      if (Math.abs(along) > TRAP.blade.len + ADV.player.r || Math.abs(perp) > TRAP.blade.wide + ADV.player.r) return;
      hit[i] = s.t;
      if (!trapHurt(s, TRAP.blade.dmg, 'blade', b.x, b.z)) return;
      p.act = 'hurt';
      p.actT = 0;
      // 刃の 動く 向きへ はじかれる
      const prev = bladePos(t, s.t - 0.02);
      const dir = t.axis === 'x' ? (b.x >= prev.x ? 0 : Math.PI) : b.z >= prev.z ? Math.PI / 2 : -Math.PI / 2;
      shove(s, dir, TRAP.blade.knock);
    } else {
      const c = cages[i];
      const inside = Math.hypot(p.x - t.x, p.z - t.z) < C.r;
      if (!c) {
        if (alive && inside) {
          cages[i] = { st: 'warn', t: s.t };
          s.events.push({ kind: 'cage', i, st: 'warn' });
        }
        return;
      }
      if (c.st === 'warn' && s.t - c.t >= C.warn) {
        cages[i] = { st: 'down', t: s.t };
        s.events.push({ kind: 'cage', i, st: 'down' });
        if (!safe && Math.hypot(p.x - t.x, p.z - t.z) < C.hold) {
          cages[i].caught = true;
          // とじこめる: 檻の まん中へ よせて しばらく 動けない
          p.x = t.x;
          p.z = t.z;
          p.vx = p.vz = 0;
          s.shove = null;
          p.rootUntil = Math.max(p.rootUntil ?? 0, s.t + C.stuck);
          trapHurt(s, C.dmg, 'cage', t.x, t.z);
        }
      } else if (c.st === 'down' && s.t - c.t >= C.stuck) {
        cages[i] = { st: 'rise', t: s.t };
        s.events.push({ kind: 'cage', i, st: 'rise' });
      } else if (c.st === 'rise' && s.t - c.t >= C.rise) {
        cages[i] = { st: 'rest', t: s.t };
        s.events.push({ kind: 'cage', i, st: 'rest' });
      } else if (c.st === 'rest' && s.t - c.t >= C.rest && !inside) {
        delete cages[i];
      }
    }
  });
  // レバー: さわると 鉄格子が 開く
  const g = s.gate;
  if (g && !s.gateOpen && alive && Math.hypot(p.x - g.lx, p.z - g.lz) < TRAP.lever) openGate(s);
}

/** 鉄格子の 扉を 開ける(自分・オンラインの 仲間から) */
export function openGate(s: AdvState): void {
  const g = s.gate;
  if (!g || s.gateOpen) return;
  s.gateOpen = true;
  for (const c of g.cells) s.floor.tiles[c] = FLOOR;
  s.events.push({ kind: 'gate' });
}
