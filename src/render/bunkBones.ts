/**
 * 骨入りの BUNK(企画者が Tripo のオートリグで骨を入れたモデル・2026-11-01)を、Three.js で骨を回して動かす。
 * 企画者の決まり: 形・顔・色・体型を変えない／人間のような歩き方・ロボットのような動きにしない／モデルがゆがまないことを最優先。
 *
 * 骨を調べて分かったこと(design/battle3d/README.md):
 * - 骨は78本(人の形の骨)。右の肩・上の腕の骨が、頭(右の耳のあたり)まで動かしてしまう。左右の骨の位置がそろっていない。
 * - 腕を大きく(0.9ラジアンくらい)動かすと、顔と体がゴムのようにのびて形がくずれる → 腕は小さくしか動かさない(SAFE)。
 * - 足・背中・頭は、小さく動かせば形がくずれない。指の骨はグローブの形をくずすので動かさない。
 *
 * 2026-11-01 企画者「まず待機と移動だけ」→ 待機(ぷるんと呼吸)・移動(短い足で ぴょこぴょこ)。
 * 2026-11-01 右腕の骨を直した(design/battle3d/README.md)あと、企画者「お願いします」→ 腕を使う攻撃: 突進(グローブを突き出す)・連続攻撃(左右交互のパンチ)・弾(両手の間に光をためて撃つ)。
 * 向き: モデルの前 = +x、上 = +y、左 = -z(ゲームと同じ)。
 */
import * as THREE from 'three';

/** 骨ごとの「ゆがまない」動きの大きさの上限(ラジアン。2026-11-01 にポーズを作って確かめた) */
export const SAFE: Record<string, number> = {
  Spine01: 0.15,
  Spine02: 0.15,
  Head: 0.15,
  L_Upperarm: 0.25,
  R_Upperarm: 0.25,
  /** 前の腕(待機・移動では動かさない。攻撃だけ) */
  /** 肩(攻撃だけ。肩ごと前へ出す) */
  L_Clavicle: 0.02,
  R_Clavicle: 0.02,
  L_Forearm: 0.5,
  R_Forearm: 0.5,
  L_Thigh: 0.4,
  R_Thigh: 0.4,
  L_Calf: 0.35,
  R_Calf: 0.35,
};
/**
 * 攻撃のときだけの上限(右腕の骨を直したあと、パンチ・フック・体のひねりで顔と体がくずれないことを確かめた角度。2026-11-01)。
 * 腕を真横に 0.9 ラジアンくらい上げると、肩の骨が胴体を広く動かして のびるので、それより小さくする
 */
// 2026-11-02 企画者「全然パンチ出してない」→ パンチを大きく(腕だけでなく、肩・体のひねり・体ごと前へ出る で見せる)。
// BUNKER・BUNKLORD は肩が高く、腕を大きく回すとグローブが顔の前へ上がる・上着がのびるので、モデルごとに大きさ(amp)を下げる
export const SAFE_ATTACK: Record<string, number> = { L_Upperarm: 1.0, R_Upperarm: 1.0, L_Forearm: 0.6, R_Forearm: 0.6, L_Clavicle: 0.3, R_Clavicle: 0.3, Spine01: 0.35, Spine02: 0.3, Head: 0.15 };

/** 攻撃の動きに要るもの(MonsterRig から) */
export interface AttackPose {
  kind: 'rush' | 'combo' | 'shot' | 'slam' | 'shot1' | 'roar' | 'thrust' | 'overhead' | 'iai' | 'raise' | 'upper' | 'heavy' | 'bow';
  /** ため(0〜1)・出している(true)・もどり(0〜1) */
  wind: number;
  active: boolean;
  recover: number;
  /** 連続攻撃: 何発目か・今のパンチの進み(0〜1) */
  n: number;
  punch: number;
}

/** 背中の骨を少しふくらませる(呼吸)上限 */
const SAFE_SCALE = 0.04;

const AX = { front: new THREE.Vector3(1, 0, 0), up: new THREE.Vector3(0, 1, 0), side: new THREE.Vector3(0, 0, 1) };
type AxisName = keyof typeof AX;

interface Driven {
  bone: THREE.Bone;
  bind: THREE.Quaternion;
  bindScale: THREE.Vector3;
  bindPos: THREE.Vector3;
  /** モデルの向きの軸を、この骨の中の軸に直したもの */
  axis: Record<AxisName, THREE.Vector3>;
}

const tmpQ = new THREE.Quaternion();
const clamp = (v: number, a: number) => Math.max(-a, Math.min(a, v));

/** 人の 形の 体(擬人化RPG・2026-11-26)の 動きの 上限。人らしく 大きく 手足を 振る */
const HUMAN_ATTACK: Record<string, number> = { L_Upperarm: 2.4, R_Upperarm: 2.4, L_Forearm: 2.0, R_Forearm: 2.0, L_Clavicle: 0.3, R_Clavicle: 0.3, Spine01: 0.45, Spine02: 0.35, Head: 0.25, L_Thigh: 0.9, R_Thigh: 0.9, L_Calf: 1.1, R_Calf: 1.1 };
/** 2026-12-16 恐竜(魔王の 第2形態)だけ 動かす 骨と 上限: 腰(上体を 前へ)・骨盤(しっぽ)・首・足首 */
const DINO_EXTRA = ['Waist', 'Pelvis', 'NeckTwist01', 'L_Foot', 'R_Foot'];
const DINO_LIM: Record<string, number> = { Waist: 0.8, Pelvis: 0.7, NeckTwist01: 0.5, L_Foot: 0.7, R_Foot: 0.7, Spine01: 0.5, Spine02: 0.45, Head: 0.7, L_Thigh: 1.2, R_Thigh: 1.2, L_Calf: 1.4, R_Calf: 1.4 };
const HUMAN_SAFE: Record<string, number> = { ...SAFE, L_Thigh: 0.9, R_Thigh: 0.9, L_Calf: 1.1, R_Calf: 1.1, L_Upperarm: 1.3, R_Upperarm: 1.3, L_Forearm: 0.9, R_Forearm: 0.9, Spine01: 0.25, Spine02: 0.2, Head: 0.2 };

export class BunkBones {
  /** 人の 形の 体(擬人化RPG): 人の 歩き方・自然に 立つ(2026-11-26 企画者「歩き方 じゃっかん 違和感」) */
  human = false;
  /** 剣を 持つ(剣士): パンチの 代わりに 横に 振る */
  sword = false;
  /** 2026-12-15 企画者「ボス 変身の やつは T ポーズ だから 直して。恐竜 みたいな 感じ」→ 前かがみ・小さな 腕を 前で 曲げる・のし のし 歩く・かみつく */
  dino = false;
  /** 2026-12-16 企画者「ラストの ボス もう少し 動いてる 感じ。動きが チープ」→ 魔王の 構え: 足を 開いて 低く・剣を 前に・大きく 息を する・ときどき 肩を 回す【仮】 */
  boss = false;
  /** 人の 形で 腕を 下ろす 角度(T ポーズの モデルは 大きく。2026-12-15 魔王) */
  armDown = 0.55;
  /** 構え(スウェイカウンター): 0〜1 */
  guard = 0;
  private bones = new Map<string, Driven>();
  /** 待機・移動の強さ(なめらかに切りかえる) */
  private wIdle = 1;
  private wMove = 0;
  private wAtk = 0;
  /** 攻撃の時は上限を広げる */
  private limit: Record<string, number> = SAFE;
  /** 頭・腕の遅れ(ぷるんとした揺れ) */
  private lag = { head: 0, headV: 0, arm: 0, armV: 0 };

  /** 体ごと前へ出る量(0〜1。MonsterRig が体を前へ動かす) */
  lunge = 0;

  /** amp: 腕の動きの大きさ(モデルごと。肩が高い・上着があるモデルは小さく) */
  constructor(private modelRoot: THREE.Object3D, private amp = 1) {
    modelRoot.updateMatrixWorld(true);
    const rootInv = modelRoot.getWorldQuaternion(new THREE.Quaternion()).invert();
    for (const name of [...Object.keys(SAFE), ...DINO_EXTRA]) {
      const bone = modelRoot.getObjectByName(name) as THREE.Bone | undefined;
      if (!bone || !bone.parent) continue;
      // 親の向き(モデルから見た、骨を入れたときの向き)
      const p = rootInv.clone().multiply(bone.parent.getWorldQuaternion(new THREE.Quaternion()));
      const pInv = p.clone().invert();
      const axis = {} as Record<AxisName, THREE.Vector3>;
      for (const k of Object.keys(AX) as AxisName[]) axis[k] = AX[k].clone().applyQuaternion(pInv).normalize();
      this.bones.set(name, { bone, bind: bone.quaternion.clone(), bindScale: bone.scale.clone(), bindPos: bone.position.clone(), axis });
    }
  }

  /** 骨を 入れた ときの 形に もどす(武器を 手に 付ける 前) */
  resetBind(): void {
    for (const d of this.bones.values()) {
      d.bone.quaternion.copy(d.bind);
      d.bone.scale.copy(d.bindScale);
      d.bone.position.copy(d.bindPos);
    }
    this.modelRoot.updateMatrixWorld(true);
  }

  /** 骨がそろっているか(足りないときは、骨を使わずに体全体だけで動かす) */
  get ok(): boolean {
    return Object.keys(SAFE).every((k) => this.bones.has(k));
  }

  /**
   * 骨を前へ押し出す(漫画のパンチのように、腕がのびてグローブが前へ出る。2026-11-02 企画者「パンチ出してるの分からない」)。
   * amount はモデルの大きさ(高さ 約0.9)での長さ
   */
  private push(name: string, axis: AxisName, amount: number): void {
    const d = this.bones.get(name);
    if (!d) return;
    d.bone.position.addScaledVector(d.axis[axis], amount);
  }

  /** グローブ(手の骨)の場所(世界の座標) */
  glove(side: 1 | -1, out: THREE.Vector3): THREE.Vector3 | null {
    const h = this.modelRoot.getObjectByName(side > 0 ? 'R_Hand' : 'L_Hand');
    return h ? h.getWorldPosition(out) : null;
  }

  /** パンチを出している腕(1 = 右・-1 = 左・0 = なし)と、のびぐあい(光の演出用) */
  punchSide: 0 | 1 | -1 = 0;
  punchExt = 0;

  /** 骨を、入れたときの形にもどしてから、少しずつ回す */
  private rot(name: string, axis: AxisName, angle: number): void {
    const d = this.bones.get(name);
    if (!d) return;
    tmpQ.setFromAxisAngle(d.axis[axis], clamp(angle, this.limit[name] ?? SAFE[name] ?? 0));
    d.bone.quaternion.premultiply(tmpQ);
  }

  /**
   * 毎フレーム。mode: 待機・移動・そのほか(そのほかの動きは まだ作らない → 骨は休んだ形にもどす)。
   * hop: 歩きの調子(MonsterRig の跳ねる調子と同じ)。speed: 歩く速さ。t: 時間(秒)
   */
  update(mode: 'idle' | 'move' | 'other', hop: number, speed: number, t: number, dt: number, seed = 0, atk: AttackPose | null = null, sideways = 0): void {
    const k = 1 - Math.exp(-dt * 8);
    this.wIdle += ((mode === 'idle' && !atk ? 1 : 0) - this.wIdle) * k;
    this.wMove += ((mode === 'move' && !atk ? 1 : 0) - this.wMove) * k;
    // 攻撃はすばやく入る(もどりはゆっくり)
    this.wAtk += ((atk ? 1 : 0) - this.wAtk) * (1 - Math.exp(-dt * (atk ? 30 : 10)));
    const base = this.human ? HUMAN_SAFE : SAFE;
    this.limit = this.human && this.dino ? { ...base, ...HUMAN_ATTACK, ...DINO_LIM } : this.human ? (this.wAtk > 0.05 || this.guard > 0.01 ? { ...base, ...HUMAN_ATTACK } : base) : this.wAtk > 0.05 ? { ...base, ...SAFE_ATTACK } : base;
    for (const d of this.bones.values()) {
      d.bone.quaternion.copy(d.bind);
      d.bone.scale.copy(d.bindScale);
      d.bone.position.copy(d.bindPos);
    }
    if (this.human && this.dino) {
      this.dinoPose(hop, speed, t, seed);
      this.punchExt = 0;
      this.punchSide = 0;
      this.lunge = 0;
      if (this.wAtk > 0.01) this.dinoAttack(atk ?? this.lastAtk, this.wAtk);
      if (atk) this.lastAtk = atk;
      return;
    }
    if (this.human) {
      this.humanPose(hop, speed, t, seed);
      this.punchExt = 0;
      this.punchSide = 0;
      this.lunge = 0;
      if (this.guard > 0.01) this.humanGuard(this.guard);
      if (this.wAtk > 0.01) this.humanAttack(atk ?? this.lastAtk, this.wAtk);
      if (atk) this.lastAtk = atk;
      return;
    }
    const wi = this.wIdle;
    const wm = this.wMove;
    // ---- 待機: 呼吸するように、体がぷるんと揺れる ----
    const br = Math.sin(t * 2.6 + seed); // 呼吸(ゆっくり)
    const wob = Math.sin(t * 5.2 + seed * 2); // 小さな揺れ
    // 背中をふくらませる(息を吸う)・少し反る
    const swell = 1 + SAFE_SCALE * wi * (0.5 + 0.5 * br);
    const sp = this.bones.get('Spine02');
    if (sp) sp.bone.scale.set(sp.bindScale.x * swell, sp.bindScale.y * (1 + (swell - 1) * 0.5), sp.bindScale.z * swell);
    this.rot('Spine01', 'side', wi * br * 0.04);
    // 頭と腕は、体より少し遅れてついてくる(ばね)→ ぷるん
    const headT = wi * br * 0.06 + wm * Math.sin(hop * 2) * 0.05;
    this.lag.headV += (headT - this.lag.head) * 120 * dt;
    this.lag.headV *= Math.exp(-dt * 9);
    this.lag.head += this.lag.headV * dt;
    this.rot('Head', 'side', this.lag.head);
    this.rot('Head', 'front', wi * wob * 0.03);
    const armT = wi * br * 0.08 + wm * Math.sin(hop) * 0.2;
    this.lag.armV += (armT - this.lag.arm) * 90 * dt;
    this.lag.armV *= Math.exp(-dt * 7);
    this.lag.arm += this.lag.armV * dt;
    // 腕は小さく(大きく動かすと顔までのびるため)。グローブを少し外へ・前へ
    this.rot('L_Upperarm', 'front', -wi * 0.04 * (0.5 + 0.5 * br));
    this.rot('R_Upperarm', 'front', wi * 0.04 * (0.5 + 0.5 * br));
    // ---- 待機の構え: ずっと立っているだけにしない(2026-11-02 企画者「もう少し体を動かして」)
    // 小さく はずむ(ひざを曲げのばし)・グローブを上げて構える・体を左右にゆらす・ときどきグローブを小さく突き出す(フェイント)
    if (wi > 0.01) {
      const bo = Math.abs(Math.sin(t * 5.5 + seed));
      this.rot('L_Thigh', 'side', 0.12 * bo * wi);
      this.rot('R_Thigh', 'side', 0.12 * bo * wi);
      this.rot('L_Calf', 'side', -0.2 * bo * wi);
      this.rot('R_Calf', 'side', -0.2 * bo * wi);
      const sway = Math.sin(t * 1.7 + seed);
      this.rot('Spine01', 'up', 0.12 * sway * wi);
      this.rot('Spine01', 'front', 0.07 * Math.sin(t * 1.3 + seed) * wi);
      this.rot('Head', 'up', -0.08 * sway * wi);
      // グローブを上げて構える(左右で少しずらして上下)
      this.rot('L_Upperarm', 'side', (0.18 + 0.05 * Math.sin(t * 5.5 + seed)) * wi);
      this.rot('R_Upperarm', 'side', (0.18 + 0.05 * Math.sin(t * 5.5 + seed + 1.5)) * wi);
      this.rot('L_Forearm', 'side', 0.25 * wi);
      this.rot('R_Forearm', 'side', 0.25 * wi);
      // フェイント: 3秒に1回くらい、片方のグローブを小さく前へ
      const ph = (t + seed * 0.7) % 3.1;
      if (ph < 0.35) {
        const k = Math.sin((ph / 0.35) * Math.PI);
        const sideF = Math.floor((t + seed) / 3.1) % 2 ? 'L' : 'R';
        this.rot(`${sideF}_Forearm`, 'side', 0.2 * k * wi);
        this.push(`${sideF}_Forearm`, 'front', 0.05 * k * wi);
      }
    }
    // ---- 移動: 短い足で ぴょこぴょこ(人の歩き方ではなく、左右に体をゆらしながら小走り) ----
    if (wm > 0.01) {
      const s = Math.sin(hop);
      const lift = Math.max(0, s);
      const liftR = Math.max(0, -s);
      const amp = wm * Math.min(1, 0.4 + speed / 6);
      // 足: 前後に小さく、上げるときは ひざを曲げる。横へ歩くときは、足を横へ開いて 一歩ずつ(2026-11-02 企画者「歩いてる感じ」)
      const fw = 1 - Math.min(1, Math.abs(sideways));
      const sw = Math.max(-1, Math.min(1, sideways));
      this.rot('L_Thigh', 'side', s * 0.38 * amp * fw);
      this.rot('R_Thigh', 'side', -s * 0.38 * amp * fw);
      this.rot('L_Thigh', 'front', -lift * 0.32 * amp * sw);
      this.rot('R_Thigh', 'front', -liftR * 0.32 * amp * sw);
      this.rot('L_Calf', 'side', -lift * 0.32 * amp);
      this.rot('R_Calf', 'side', -liftR * 0.32 * amp);
      // 体を左右にゆらす(よちよち)・少し前のめり
      this.rot('Spine01', 'front', s * (0.1 + 0.06 * Math.abs(sw)) * amp);
      this.rot('Spine02', 'side', -0.08 * amp);
      // 腕(グローブ)は足と反対に、小さく前後
      this.rot('L_Upperarm', 'side', -this.lag.arm * amp);
      this.rot('R_Upperarm', 'side', this.lag.arm * amp);
    } else {
      this.rot('L_Upperarm', 'side', this.lag.arm * 0.3);
      this.rot('R_Upperarm', 'side', this.lag.arm * 0.3);
    }
    this.punchExt = 0;
    this.punchSide = 0;
    if (this.wAtk > 0.01) this.attack(atk ?? this.lastAtk, this.wAtk);
    if (atk) this.lastAtk = atk;
  }

  /**
   * 人の 形の 待機と 歩き(擬人化RPG)。歩き = 足を 交互に 前後・後ろの 足は ひざを 曲げて 前へ・腕は 足と 反対に 振る・体は 少し ひねる。
   * 待機 = 腕を 体の 横に 下ろして 息を する。hop = 歩きの 調子(1歩 = π)
   */
  /**
   * 恐竜の 形(2026-12-16 企画者「第二形態 ぜんぜん 恐竜ぽくない」): 腰から 上体を 前へ 大きく たおす・頭は 起こして 前を にらむ・
   * しっぽ(骨盤)を 持ち上げて 左右に ゆらす・ひざを 深く 曲げる・小さな 腕は 胸の 前。歩きは 体を 上下・左右に ゆらして のし のし【仮】
   */
  private dinoPose(hop: number, speed: number, t: number, seed: number): void {
    const wi = this.wIdle;
    const wm = this.wMove;
    const br = Math.sin(t * 1.6 + seed);
    const sway = Math.sin(t * 1.1 + seed);
    // 上体: 腰から 前へ。息で 上下
    this.rot('Waist', 'side', -0.7 - 0.04 * br * wi);
    this.rot('Spine01', 'side', -0.1 - 0.03 * br * wi);
    this.rot('Spine02', 'side', -0.05);
    // 首・頭: 起こして 前を 見る。ゆっくり 左右を 見回す
    this.rot('NeckTwist01', 'side', 0.3);
    this.rot('Head', 'side', 0.4 + 0.05 * br * wi);
    this.rot('Head', 'up', 0.18 * Math.sin(t * 0.7 + seed) * wi);
    // しっぽ: 骨盤を 前へ かたむけて 持ち上げ、左右に ゆらす(足は 反対に もどす)
    const tailUp = 0.3;
    const tailSw = 0.16 * sway * wi;
    this.rot('Pelvis', 'side', tailUp);
    this.rot('Pelvis', 'up', tailSw);
    this.rot('L_Thigh', 'up', -tailSw);
    this.rot('R_Thigh', 'up', -tailSw);
    // 足: ひざを 深く 曲げて 低く かまえる(骨盤の かたむきを もどして から)
    this.rot('L_Thigh', 'side', -tailUp + 0.35);
    this.rot('R_Thigh', 'side', -tailUp + 0.35);
    this.rot('L_Calf', 'side', -0.6);
    this.rot('R_Calf', 'side', -0.6);
    this.rot('L_Foot', 'side', 0.25);
    this.rot('R_Foot', 'side', 0.25);
    // 小さな 腕: 胸の 前で 曲げ、指先を ひくつかせる
    this.rot('L_Upperarm', 'front', -1.1);
    this.rot('R_Upperarm', 'front', 1.1);
    this.rot('L_Upperarm', 'side', 0.7 + 0.06 * br * wi);
    this.rot('R_Upperarm', 'side', 0.7 + 0.06 * br * wi);
    this.rot('L_Upperarm', 'up', -0.4);
    this.rot('R_Upperarm', 'up', 0.4);
    this.rot('L_Forearm', 'side', 1.1 + 0.1 * Math.sin(t * 3.1 + seed));
    this.rot('R_Forearm', 'side', 1.1 + 0.1 * Math.sin(t * 3.1 + seed + 1));
    if (wm > 0.01) {
      // のし のし: 足を 大きく 上げ、着く たびに 体が 沈む・頭は 前後・しっぽは 足と 反対に ふる
      const s = Math.sin(hop * 0.8);
      const c = Math.cos(hop * 0.8);
      const amp = wm * Math.min(1, 0.5 + speed / 5);
      const land = Math.abs(s);
      this.rot('L_Thigh', 'side', s * 0.5 * amp);
      this.rot('R_Thigh', 'side', -s * 0.5 * amp);
      this.rot('L_Calf', 'side', -Math.max(0, c) * 0.8 * amp);
      this.rot('R_Calf', 'side', -Math.max(0, -c) * 0.8 * amp);
      this.rot('Waist', 'front', s * 0.1 * amp);
      this.rot('Waist', 'side', -0.08 * land * amp);
      this.rot('Head', 'side', 0.1 * land * amp);
      this.rot('Pelvis', 'up', -s * 0.25 * amp);
      this.rot('L_Thigh', 'up', s * 0.25 * amp);
      this.rot('R_Thigh', 'up', s * 0.25 * amp);
      this.rot('Spine02', 'up', s * 0.08 * amp);
    }
  }

  /**
   * 恐竜の 攻撃(技ごと。2026-12-16): combo = かみつき(首を 引いて → 首ごと 前へ)・heavy = しっぽ ふり・rush = 頭を 下げて 突進・
   * roar = 胸を そらして 天へ ほえる・shot = 首を 引いて 火を はく・slam = 足を 上げて 踏みつけ【仮】
   */
  private dinoAttack(a: AttackPose, w: number): void {
    const ease = (x: number) => 1 - (1 - x) * (1 - x);
    const go = a.active || (a.wind === 0 && a.recover > 0) ? (a.active ? 1 : 1 - ease(a.recover)) : 0;
    const back = go > 0 ? 0 : ease(a.wind);
    const tail = (v: number) => {
      this.rot('Pelvis', 'up', v * w);
      this.rot('L_Thigh', 'up', -v * w);
      this.rot('R_Thigh', 'up', -v * w);
    };
    const arms = (k: number) => {
      this.rot('L_Upperarm', 'up', -0.4 * k * w);
      this.rot('R_Upperarm', 'up', 0.4 * k * w);
      this.rot('L_Forearm', 'side', -0.5 * k * w);
      this.rot('R_Forearm', 'side', -0.5 * k * w);
    };
    if (a.kind === 'combo') {
      // かみつき: 首を 引いて 口を 上へ → 首ごと 前へ つっこむ(左右 交互に 少し ひねる)
      const sd = a.n % 2 ? 1 : -1;
      const p = a.punch < 0 ? 0 : a.punch < 0.35 ? ease(a.punch / 0.35) : 1 - ((a.punch - 0.35) / 0.65) * 0.7;
      const pull = a.punch < 0 ? -a.punch / 0.3 : 0;
      this.rot('Waist', 'side', -((-0.3 * pull + 0.3 * p) * w));
      this.rot('Spine01', 'side', -((-0.1 * pull + 0.15 * p) * w));
      this.rot('Head', 'side', -((-0.3 * pull + 0.5 * p) * w));
      this.rot('NeckTwist01', 'side', -(0.25 * p * w));
      this.rot('Waist', 'up', sd * 0.2 * p * w);
      this.rot('Head', 'front', sd * 0.25 * p * w);
      tail(-sd * 0.3 * p);
      arms(p);
      this.lunge = Math.max(this.lunge, p * w);
    } else if (a.kind === 'heavy') {
      // しっぽ ふり: 上体を ひねって ため → しっぽを 大きく 横へ ふりぬく
      this.rot('Waist', 'up', (0.4 * back - 0.5 * go) * w);
      this.rot('Spine01', 'up', (0.2 * back - 0.2 * go) * w);
      tail(-0.5 * back + 0.7 * go);
      this.rot('Head', 'up', (0.3 * back - 0.3 * go) * w);
      this.rot('L_Thigh', 'side', 0.3 * go * w);
      this.rot('L_Calf', 'side', -0.3 * go * w);
    } else if (a.kind === 'rush') {
      // 突進: 頭を 低く 下げ、しっぽを 高く。足を 大きく 前後
      const k = a.active ? 1 : Math.max(back, go);
      this.rot('Waist', 'side', -(0.25 * k * w));
      this.rot('Head', 'side', -(0.4 * k * w));
      this.rot('NeckTwist01', 'side', -(0.25 * k * w));
      this.rot('Pelvis', 'side', 0.2 * k * w);
      this.rot('L_Thigh', 'side', -0.2 * k * w);
      this.rot('R_Thigh', 'side', -0.2 * k * w);
      arms(-0.6 * k);
    } else if (a.kind === 'roar') {
      // ほえる: 息を 吸って 頭を 下げ → 胸を そらして 天を 向いて ほえる(体が ふるえる)
      const shake = go > 0 ? Math.sin(performance.now() * 0.06) * 0.05 * go : 0;
      this.rot('Waist', 'side', -((0.15 * back - 0.55 * go) * w));
      this.rot('Spine01', 'side', -((-0.2 * go + shake) * w));
      this.rot('Head', 'side', -((0.25 * back - 0.6 * go) * w));
      this.rot('NeckTwist01', 'side', -(-0.3 * go * w));
      this.rot('Head', 'up', shake * 2 * w);
      arms(1.0 * go);
      this.rot('Pelvis', 'side', 0.2 * go * w);
      this.rot('L_Thigh', 'side', (-0.2 * go + 0.25 * go) * w);
      this.rot('R_Thigh', 'side', (-0.2 * go + 0.25 * go) * w);
    } else if (a.kind === 'shot') {
      // 火の 息: 頭を 上へ 引いて 吸い込む → 首を のばして 前へ はく(少し 左右に ふる)
      const sweep = go > 0 ? Math.sin(performance.now() * 0.004) * 0.25 : 0;
      this.rot('Waist', 'side', -((-0.25 * back + 0.15 * go) * w));
      this.rot('Head', 'side', -((-0.4 * back + 0.35 * go) * w));
      this.rot('NeckTwist01', 'side', -(0.3 * go * w));
      this.rot('Waist', 'up', sweep * w);
      this.rot('Head', 'up', sweep * w);
      arms(0.5 * back);
    } else if (a.kind === 'slam') {
      // 踏みつけ: 空中で 足を ちぢめ → 着地で 低く しずむ
      const air = back;
      this.rot('L_Thigh', 'side', (0.6 * air + 0.4 * go) * w);
      this.rot('R_Thigh', 'side', (0.6 * air + 0.4 * go) * w);
      this.rot('L_Calf', 'side', (-0.8 * air - 0.6 * go) * w);
      this.rot('R_Calf', 'side', (-0.8 * air - 0.6 * go) * w);
      this.rot('Waist', 'side', -((-0.2 * air + 0.25 * go) * w));
      this.rot('Head', 'side', -((-0.2 * air + 0.2 * go) * w));
      arms(0.8 * air);
    } else {
      // そのほか: かみつきと 同じ
      const k = Math.max(back, go);
      this.rot('Waist', 'side', -(0.3 * go * w - 0.2 * back * w));
      this.rot('Head', 'side', -(0.4 * k * w));
      this.lunge = Math.max(this.lunge, go * w);
    }
  }

  private bossStance(t: number, seed: number, wi: number, wm: number): void {
    const br = Math.sin(t * 1.4 + seed);
    const k = wi + wm * 0.5;
    // 低く 構える(ひざを 曲げ、足を 開く)
    this.rot('L_Thigh', 'side', 0.5 * wi);
    this.rot('R_Thigh', 'side', 0.5 * wi);
    this.rot('L_Calf', 'side', -0.9 * wi);
    this.rot('R_Calf', 'side', -0.9 * wi);
    this.rot('L_Thigh', 'front', -0.12 * wi);
    this.rot('R_Thigh', 'front', 0.12 * wi);
    // 上体: 少し 前へ・大きく 息(肩が 上下)
    this.rot('Spine01', 'side', (-0.15 + 0.05 * br) * k);
    this.rot('Spine02', 'side', 0.04 * br * k);
    this.rot('Head', 'side', 0.1 * k);
    const sp = this.bones.get('Spine02');
    if (sp) sp.bone.scale.multiplyScalar(1 + 0.025 * (0.5 + 0.5 * br) * k);
    // 剣: 右手で 前へ 低く 突き出して 構える・左手は 少し 開く
    this.rot('R_Upperarm', 'side', (0.7 + 0.06 * br) * k);
    this.rot('R_Forearm', 'side', 0.8 * k);
    this.rot('L_Upperarm', 'side', 0.3 * k);
    this.rot('L_Upperarm', 'up', 0.15 * k);
    this.rot('L_Forearm', 'side', 0.3 * k);
    // ゆっくり 体を ひねって 相手を 見る(重さ)・6秒に 1回 首と 肩を 回す
    const look = Math.sin(t * 0.6 + seed);
    this.rot('Spine01', 'up', 0.12 * look * k);
    this.rot('Head', 'up', -0.08 * look * k);
    const ph = (t + seed) % 6;
    if (ph < 1.2) {
      const q = Math.sin((ph / 1.2) * Math.PI);
      this.rot('Head', 'front', 0.15 * q * wi);
      this.rot('R_Upperarm', 'side', 0.35 * q * wi);
      this.rot('R_Forearm', 'side', 0.4 * q * wi);
    }
  }

  private humanPose(hop: number, speed: number, t: number, seed: number): void {
    const wi = this.wIdle;
    const wm = this.wMove;
    const br = Math.sin(t * 2.2 + seed);
    // 腕を 下ろす(モデルは 腕を 少し 広げた 形)
    const down = this.armDown + 0.03 * br * wi;
    this.rot('L_Upperarm', 'front', -down);
    this.rot('R_Upperarm', 'front', down);
    this.rot('L_Forearm', 'side', 0.18);
    this.rot('R_Forearm', 'side', 0.18);
    if (this.boss) this.bossStance(t, seed, wi, this.wMove);
    // 待機: 息を する(背中を 少し)・頭を ゆらす
    this.rot('Spine01', 'side', wi * br * 0.03);
    this.rot('Head', 'side', wi * br * 0.04);
    if (wm > 0.01) {
      const s = Math.sin(hop);
      const c = Math.cos(hop);
      const amp = wm * Math.min(1, 0.5 + speed / 5);
      // 足: 前後に 振る。前へ 出す 時(振り出し)に ひざを 曲げる
      this.rot('L_Thigh', 'side', s * 0.55 * amp);
      this.rot('R_Thigh', 'side', -s * 0.55 * amp);
      this.rot('L_Calf', 'side', -Math.max(0, c) * 0.8 * amp - 0.08 * amp);
      this.rot('R_Calf', 'side', -Math.max(0, -c) * 0.8 * amp - 0.08 * amp);
      // 腕: 足と 反対に 振る・ひじを 少し 曲げる
      this.rot('L_Upperarm', 'side', -s * 0.5 * amp);
      this.rot('R_Upperarm', 'side', s * 0.5 * amp);
      this.rot('L_Forearm', 'side', (0.15 + 0.2 * Math.max(0, -s)) * amp);
      this.rot('R_Forearm', 'side', (0.15 + 0.2 * Math.max(0, s)) * amp);
      // 体: 少し 前へ・腰と 肩を 反対に ひねる・頭は まっすぐ 前
      this.rot('Spine01', 'side', 0.06 * amp);
      this.rot('Spine01', 'up', s * 0.1 * amp);
      this.rot('Spine02', 'up', -s * 0.06 * amp);
      this.rot('Head', 'up', -s * 0.04 * amp);
    }
  }

  /** 拳闘士の 構え(両こぶしを 顔の 前に・体を 少し うしろへ そらす) */
  private humanGuard(g: number): void {
    for (const sd of [1, -1] as const) {
      const up = sd > 0 ? 'R_Upperarm' : 'L_Upperarm';
      const fo = sd > 0 ? 'R_Forearm' : 'L_Forearm';
      this.rot(up, 'side', 0.85 * g);
      this.rot(fo, 'side', 1.7 * g);
    }
    this.rot('Spine01', 'side', 0.16 * g);
    this.rot('Spine02', 'side', 0.1 * g);
    this.rot('Head', 'side', -0.12 * g);
  }

  /**
   * 人の 形の 体の 攻撃(拳闘士。2026-11-27 企画者「パンチの 動きを 人の 体に」)。
   * 腕は 体の 横に 下りている → 前へ 振り上げる(side の 軸で +)。ひじは side で + に 曲がる
   */
  private humanAttack(a: AttackPose, w: number): void {
    const ease = (x: number) => 1 - (1 - x) * (1 - x);
    // まっすぐの パンチ: ため = ひじを 曲げて 引く → のばす = 腕を 前へ 水平に・体を ひねる。反対の 手は 顔の 前で ガード
    // 剣の 横振り(剣士。2026-11-28 企画者「剣は 両手で 振って いる 感じ」):
    // 両手で 柄を にぎる(左手を 右手に よせる)。ため = 剣を 肩の 上へ 引く → 振る = 両腕を 前へ のばしたまま 横へ 大きく 振りぬく
    const slash = (sd: 1 | -1, p: number): void => {
      const t = p < 0 ? 0 : ease(p);
      const pull = p < 0 ? -p : 0;
      const from = sd > 0 ? 1 : -1;
      const sweep = from * (1 - 2 * t) + pull * from * 0.3;
      // 両腕 前へ・内へ よせて 手を 体の 前で そろえる
      this.rot('R_Upperarm', 'side', (1.2 + 0.25 * pull) * w);
      this.rot('L_Upperarm', 'side', (1.2 + 0.25 * pull) * w);
      this.rot('R_Upperarm', 'up', (0.5 + sweep * 0.35) * w);
      this.rot('L_Upperarm', 'up', (-0.5 + sweep * 0.35) * w);
      this.rot('R_Forearm', 'side', (0.3 + 0.5 * pull) * w);
      this.rot('L_Forearm', 'side', (0.45 + 0.5 * pull) * w);
      this.rot('Spine01', 'up', sweep * 0.45 * w);
      this.rot('Spine02', 'up', sweep * 0.35 * w);
      this.rot('Spine01', 'side', -0.06 * t * w);
      this.rot('L_Thigh', 'side', 0.25 * t * w);
      this.rot('L_Calf', 'side', -0.3 * t * w);
      const e2 = t * w;
      this.lunge = Math.max(this.lunge, e2 * 0.4);
      if (e2 > this.punchExt) {
        this.punchExt = e2;
        this.punchSide = sd;
      }
    };
    const punch = (sd: 1 | -1, p: number) => {
      if (this.sword) return slash(sd, p);
      const ext = p < 0 ? 0 : ease(p);
      const pull = p < 0 ? -p : 0;
      const up = sd > 0 ? 'R_Upperarm' : 'L_Upperarm';
      const fo = sd > 0 ? 'R_Forearm' : 'L_Forearm';
      const oUp = sd > 0 ? 'L_Upperarm' : 'R_Upperarm';
      const oFo = sd > 0 ? 'L_Forearm' : 'R_Forearm';
      this.rot(up, 'side', (1.45 * ext + 0.5 * pull) * w);
      this.rot(fo, 'side', (1.5 * pull + 0.9 * (1 - ext) * (p < 0 ? 0 : 1) - 0.18 * ext) * w);
      this.rot(up, 'up', sd * 0.25 * ext * w);
      this.rot(oUp, 'side', 0.8 * w);
      this.rot(oFo, 'side', 1.6 * w);
      this.rot('Spine01', 'up', sd * (0.4 * ext - 0.25 * pull) * w);
      this.rot('Spine02', 'up', sd * 0.2 * ext * w);
      this.rot('Spine01', 'side', -0.08 * ext * w);
      // 前の 足に 体重(反対の 足を 少し 前へ)
      this.rot(sd > 0 ? 'L_Thigh' : 'R_Thigh', 'side', 0.25 * ext * w);
      this.rot(sd > 0 ? 'L_Calf' : 'R_Calf', 'side', -0.3 * ext * w);
      const e2 = ext * w;
      this.lunge = Math.max(this.lunge, e2 * 0.6);
      if (e2 > this.punchExt) {
        this.punchExt = e2;
        this.punchSide = sd;
      }
    };
    if (a.kind === 'bow') {
      // 弓(2026-11-28 SNEK): 左手を 前へ のばして 弓を 持ち、右手で 弦を 顔の 横まで 引く → はなすと 右手が 後ろへ ぬける
      const draw = a.active || (a.wind === 0 && a.recover > 0) ? 0 : 1;
      const k = a.active ? 1 : a.wind > 0 ? a.wind : Math.max(0, 1 - a.recover);
      this.rot('L_Upperarm', 'side', 1.5 * w);
      this.rot('L_Upperarm', 'up', 0.2 * w);
      this.rot('L_Forearm', 'side', 0.1 * w);
      this.rot('R_Upperarm', 'side', (1.3 + 0.1 * draw) * w);
      this.rot('R_Upperarm', 'up', (-0.35 - 0.35 * (1 - draw) * k) * w);
      this.rot('R_Forearm', 'side', (2.0 * draw + 0.6 * (1 - draw)) * w);
      this.rot('Spine01', 'up', -0.45 * w);
      this.rot('Spine02', 'up', -0.25 * w);
      this.rot('Head', 'up', 0.4 * w);
      this.rot('L_Thigh', 'side', 0.2 * w);
      this.punchExt = (1 - draw) * w;
      this.punchSide = -1;
    } else if (a.kind === 'combo') {
      if (a.n === 0) this.humanGuard(w);
      else {
        const sd = a.n % 2 === 1 ? 1 : -1;
        const p = a.punch < 0.3 ? a.punch / 0.3 : a.punch < 0.75 ? 1 : 1 - ((a.punch - 0.75) / 0.25) * 0.6;
        punch(sd, p);
      }
    } else if (a.kind === 'shot1') {
      punch(1, a.active ? 1 : a.wind > 0 ? -a.wind : 1 - a.recover);
    } else if (a.kind === 'rush') {
      // 突進: 体を 前へ たおして 右肩から 飛びこみ → ぶつかって 右ストレート
      if (!a.active && a.wind === 0 && a.recover < 0.7) {
        punch(1, a.recover < 0.15 ? a.recover / 0.15 : 1 - ((a.recover - 0.15) / 0.55) * 0.8);
        return;
      }
      const k = a.active ? 1 : a.wind > 0 ? a.wind : 1 - a.recover;
      this.humanGuard(k * w);
      this.rot('Spine01', 'side', -0.35 * k * w);
      this.rot('Spine02', 'side', -0.15 * k * w);
      this.rot('Head', 'side', 0.2 * k * w);
      this.rot('L_Thigh', 'side', 0.4 * k * w);
      this.rot('R_Thigh', 'side', -0.35 * k * w);
      this.rot('L_Calf', 'side', -0.4 * k * w);
    } else if (a.kind === 'upper' || a.kind === 'heavy') {
      // 拳闘士(2026-11-28): アッパー = 低く かがんで 右こぶしを 下から 頭の 上まで 振り上げる／重い ストレート = 右腕を 大きく うしろへ 引いて 体ごと 打ちこむ
      const k = a.active ? 1 : a.wind > 0 ? a.wind : Math.max(0, 1 - a.recover);
      const go = a.active || (a.wind === 0 && a.recover > 0) ? 1 : 0;
      this.humanGuard(0.6 * w);
      if (a.kind === 'upper') {
        if (go) {
          this.rot('R_Upperarm', 'side', 2.2 * w);
          this.rot('R_Forearm', 'side', 0.9 * w);
          this.rot('Spine01', 'side', -0.25 * w);
          this.rot('Head', 'side', -0.15 * w);
          this.rot('L_Thigh', 'side', 0.2 * w);
        } else {
          this.rot('R_Upperarm', 'side', -0.3 * k * w);
          this.rot('R_Forearm', 'side', 1.2 * k * w);
          this.rot('Spine01', 'side', 0.3 * k * w);
          this.rot('L_Thigh', 'side', 0.5 * k * w);
          this.rot('R_Thigh', 'side', 0.5 * k * w);
          this.rot('L_Calf', 'side', -0.9 * k * w);
          this.rot('R_Calf', 'side', -0.9 * k * w);
        }
      } else if (go) {
        this.rot('R_Upperarm', 'side', 1.5 * w);
        this.rot('R_Upperarm', 'up', 0.2 * w);
        this.rot('R_Forearm', 'side', -0.1 * w);
        this.rot('Spine01', 'up', 0.45 * w);
        this.rot('Spine02', 'up', 0.3 * w);
        this.rot('L_Thigh', 'side', 0.6 * w);
        this.rot('L_Calf', 'side', -0.5 * w);
        this.rot('R_Thigh', 'side', -0.4 * w);
        this.lunge = w;
      } else {
        this.rot('R_Upperarm', 'side', -0.6 * k * w);
        this.rot('R_Forearm', 'side', 1.6 * k * w);
        this.rot('Spine01', 'up', -0.45 * k * w);
        this.rot('Spine02', 'up', -0.3 * k * w);
        this.rot('R_Thigh', 'side', -0.3 * k * w);
      }
      this.punchExt = go * w;
      this.punchSide = 1;
    } else if (a.kind === 'thrust' || a.kind === 'overhead' || a.kind === 'iai' || a.kind === 'raise') {
      // 剣士の 動き(2026-11-28 企画者「拳闘士と 一緒すぎる」): 両手で 柄を にぎって
      const k = a.active ? 1 : a.wind > 0 ? a.wind : Math.max(0, 1 - a.recover);
      const go = a.active || (a.wind === 0 && a.recover > 0) ? 1 : 0;
      const both = (side: number, up: number, fore: number) => {
        this.rot('R_Upperarm', 'side', side * w);
        this.rot('L_Upperarm', 'side', side * w);
        this.rot('R_Upperarm', 'up', up * w);
        this.rot('L_Upperarm', 'up', -up * w);
        this.rot('R_Forearm', 'side', fore * w);
        this.rot('L_Forearm', 'side', (fore + 0.15) * w);
      };
      if (a.kind === 'thrust') {
        // 突き: 引いて(ひじを 曲げ 腰に) → 両腕を まっすぐ 前へ・大きく 踏みこむ
        if (go) both(1.5, 0.5, 0.05);
        else both(0.6 * k, 0.4, 1.4 * k);
        this.rot('Spine01', 'side', (go ? -0.2 : 0.1 * k) * w);
        this.rot('L_Thigh', 'side', (go ? 0.7 : 0.2 * k) * w);
        this.rot('L_Calf', 'side', (go ? -0.5 : -0.2 * k) * w);
        this.rot('R_Thigh', 'side', (go ? -0.4 : 0) * w);
        this.lunge = go * w;
      } else if (a.kind === 'overhead') {
        // 振り下ろし: 頭の 上へ 振りかぶり → 前へ 一気に 振り下ろす
        if (go) both(0.9, 0.45, 0.1);
        else both(2.6 * k, 0.4, 0.9 * k);
        this.rot('Spine01', 'side', (go ? -0.35 : 0.2 * k) * w);
        this.rot('Spine02', 'side', (go ? -0.2 : 0.1 * k) * w);
        this.rot('L_Thigh', 'side', 0.4 * go * w);
        this.rot('L_Calf', 'side', -0.4 * go * w);
        this.lunge = 0.5 * go * w;
      } else if (a.kind === 'iai') {
        // 居合: 腰に 剣を 引いて 低く 構え(ため) → 一瞬で 反対側まで 振りぬく
        if (go) {
          both(1.3, 0.45, 0.2);
          this.rot('R_Upperarm', 'up', -1.1 * w);
          this.rot('L_Upperarm', 'up', -1.1 * w);
          this.rot('Spine01', 'up', -0.45 * w);
          this.rot('Spine02', 'up', -0.35 * w);
        } else {
          both(0.5 * k, 0.6, 0.9 * k);
          this.rot('R_Upperarm', 'up', 0.8 * k * w);
          this.rot('L_Upperarm', 'up', 0.8 * k * w);
          this.rot('Spine01', 'up', 0.45 * k * w);
          this.rot('L_Thigh', 'side', 0.5 * k * w);
          this.rot('L_Calf', 'side', -0.8 * k * w);
          this.rot('R_Calf', 'side', -0.8 * k * w);
          this.rot('R_Thigh', 'side', 0.2 * k * w);
        }
        this.lunge = 0.7 * go * w;
      } else {
        // かかげる: 剣を 両手で 天へ
        both(2.9 * k, 0.45, 0.2);
        this.rot('Spine01', 'side', 0.15 * k * w);
        this.rot('Head', 'side', 0.2 * k * w);
      }
      this.punchExt = go * w;
      this.punchSide = 1;
    } else if (a.kind === 'slam') {
      // 地面なぐり: 右こぶしを 頭の 上へ 振り上げ → 足もとへ 振り下ろす(体ごと しゃがむ)
      let raise = 0;
      let down = 0;
      if (!a.active && a.recover === 0) {
        if (a.wind < 0.7) raise = ease(a.wind / 0.7);
        else {
          const d = (a.wind - 0.7) / 0.3;
          raise = 1 - d;
          down = ease(d);
        }
      } else if (a.active) down = 1;
      else down = 1 - ease(a.recover);
      this.rot('R_Upperarm', 'side', (2.3 * raise + 0.9 * down) * w);
      this.rot('R_Forearm', 'side', 0.6 * raise * w);
      this.rot('L_Upperarm', 'side', (1.2 * raise + 0.5 * down) * w);
      this.rot('L_Forearm', 'side', 1.2 * raise * w);
      this.rot('Spine01', 'side', (0.15 * raise - 0.45 * down) * w);
      this.rot('Spine02', 'side', (0.1 * raise - 0.3 * down) * w);
      this.rot('L_Thigh', 'side', 0.6 * down * w);
      this.rot('R_Thigh', 'side', 0.6 * down * w);
      this.rot('L_Calf', 'side', -1.0 * down * w);
      this.rot('R_Calf', 'side', -1.0 * down * w);
    } else if (a.kind === 'roar') {
      // 雄たけび・気合: 両こぶしを 握って 胸を 張る → 前へ 乗り出す
      const inhale = a.active || a.recover > 0 ? 0 : a.wind;
      const out = a.active ? 1 : a.recover > 0 ? 1 - a.recover : 0;
      for (const sd of [1, -1] as const) {
        this.rot(sd > 0 ? 'R_Upperarm' : 'L_Upperarm', 'front', sd * 0.5 * out * w);
        this.rot(sd > 0 ? 'R_Forearm' : 'L_Forearm', 'side', (0.8 * inhale + 1.4 * out) * w);
      }
      this.rot('Spine01', 'side', (0.2 * inhale - 0.2 * out) * w);
      this.rot('Head', 'side', (0.15 * inhale - 0.1 * out) * w);
    } else {
      // 弾・ビームなど: 両こぶしを 前へ
      const k = a.active ? 1 : a.wind > 0 ? a.wind : 1 - a.recover;
      for (const sd of [1, -1] as const) {
        this.rot(sd > 0 ? 'R_Upperarm' : 'L_Upperarm', 'side', 1.4 * k * w);
        this.rot(sd > 0 ? 'R_Upperarm' : 'L_Upperarm', 'up', sd * 0.3 * k * w);
      }
    }
  }

  private lastAtk: AttackPose = { kind: 'rush', wind: 0, active: false, recover: 1, n: 0, punch: 0 };

  /**
   * 腕を使う攻撃(model の向き: 前 = +x。腕を前へ = side の軸で +。体をひねる = up の軸で +(右の肩が前))。
   * 人のボクシングのまねではなく、丸い体ごとグローブをぶつける感じにする
   */
  private attack(a: AttackPose, w: number): void {
    const ease = (x: number) => 1 - (1 - x) * (1 - x);
    // パンチ1発(side: どちらの腕か 1 = 右・-1 = 左、p: 0 ため → 1 のばしきり)
    const punch = (side: 1 | -1, p: number) => {
      const ext = p < 0 ? -0.35 * -p : ease(p);
      const up = side > 0 ? 'R_Upperarm' : 'L_Upperarm';
      const fo = side > 0 ? 'R_Forearm' : 'L_Forearm';
      const am = this.amp;
      this.rot(up, 'side', 0.95 * am * ext * w);
      // 腕は下へたれているので、前へ回すと外へ開く → 内へ寄せて、胸の前へ突き出す
      this.rot(up, 'up', side * 0.3 * Math.max(0, ext) * w);
      this.rot(fo, 'side', 0.5 * am * ext * w);
      // 肩ごと前へ
      this.rot(side > 0 ? 'R_Clavicle' : 'L_Clavicle', 'up', side * 0.25 * Math.max(0, ext) * w);
      // 体をひねって肩を前へ
      this.rot('Spine01', 'up', side * 0.32 * ext * w);
      this.rot('Spine02', 'up', side * 0.15 * ext * w);
      this.lunge = Math.max(this.lunge, Math.max(0, ext) * w);
      // 腕ごとグローブを前へ押し出す(骨を回すだけでは、肩が高く腕がたれているため、前に出て見えない)
      const e2 = Math.max(0, ext) * w;
      // 腕を大きく前へ(のびる)。2026-11-02 企画者「全然パンチしない」
      this.push(up, 'front', 0.1 * e2);
      this.push(fo, 'front', 0.24 * e2);
      this.push(side > 0 ? 'R_Clavicle' : 'L_Clavicle', 'front', 0.04 * e2);
      if (e2 > this.punchExt) {
        this.punchExt = e2;
        this.punchSide = side;
      }
      // 反対の腕は少し引く(ガード)
      this.rot(side > 0 ? 'L_Upperarm' : 'R_Upperarm', 'side', -0.15 * ext * w);
    };
    this.lunge = 0;
    this.punchExt = 0;
    this.punchSide = 0;
    if (a.kind === 'rush') {
      // 突進: 体を前にかたむけ、グローブ2つを前に突き出して飛びこむ。ぶつかった(走り終わった)瞬間に、右のストレート
      if (!a.active && a.wind === 0 && a.recover < 0.7) {
        punch(1, a.recover < 0.15 ? a.recover / 0.15 : 1 - ((a.recover - 0.15) / 0.55) * 0.8);
        this.rot('Spine01', 'side', -0.1 * w);
        return;
      }
      const ext = a.active ? 1 : a.wind > 0 ? -0.4 * a.wind : 1 - a.recover;
      this.rot('Spine01', 'side', -0.14 * Math.abs(ext) * w);
      this.rot('Spine02', 'side', -0.12 * Math.abs(ext) * w);
      this.rot('Head', 'side', 0.08 * ext * w);
      for (const s of [1, -1] as const) {
        this.rot(s > 0 ? 'R_Upperarm' : 'L_Upperarm', 'side', 0.65 * ext * w);
        this.rot(s > 0 ? 'R_Forearm' : 'L_Forearm', 'side', 0.25 * Math.max(0, ext) * w);
        this.rot(s > 0 ? 'R_Upperarm' : 'L_Upperarm', 'up', s * 0.3 * Math.max(0, ext) * w);
        this.push(s > 0 ? 'R_Forearm' : 'L_Forearm', 'front', 0.12 * Math.max(0, ext) * w);
      }
      // 足はうしろへ流す
      this.rot('L_Thigh', 'side', -0.3 * Math.max(0, ext) * w);
      this.rot('R_Thigh', 'side', -0.3 * Math.max(0, ext) * w);
    } else if (a.kind === 'combo') {
      // 連続攻撃: 左右交互のパンチ(近づく間は、グローブを上げて構える)
      if (a.n === 0) {
        this.rot('L_Upperarm', 'side', 0.35 * w);
        this.rot('R_Upperarm', 'side', 0.35 * w);
        this.rot('Spine01', 'side', -0.1 * w);
      } else {
        const side = a.n % 2 === 1 ? 1 : -1;
        // すばやくのばし、のばしきりで少し止めて(見えるように)、少しもどす
        const p = a.punch < 0.3 ? a.punch / 0.3 : a.punch < 0.8 ? 1 : 1 - ((a.punch - 0.8) / 0.2) * 0.5;
        punch(side, p);
        this.rot('Spine01', 'side', -0.08 * w);
      }
    } else if (a.kind === 'shot1') {
      // 片手で撃つ(ポンポンショット。2026-11-03 企画者の演出指示「片方のグローブを前に出し」): 右のグローブを前へ突き出して撃つ
      const p = a.active ? 1 : a.wind > 0 ? -0.5 * a.wind : 1 - a.recover;
      punch(1, p);
    } else if (a.kind === 'roar') {
      // ほえる(威圧ロア): ためで大きく息を吸う(胸を反らし、頭を上げ、腕を広げる) → 前へ乗り出して ほえる
      const inhale = a.active || a.recover > 0 ? 0 : a.wind;
      const out = a.active ? 1 : a.recover > 0 ? 1 - a.recover : 0;
      this.rot('Spine01', 'side', (0.18 * inhale - 0.25 * out) * w);
      this.rot('Spine02', 'side', (0.12 * inhale - 0.2 * out) * w);
      this.rot('Head', 'side', (0.12 * inhale - 0.12 * out) * w);
      for (const s of [1, -1] as const) {
        this.rot(s > 0 ? 'R_Upperarm' : 'L_Upperarm', 'front', s * (0.2 * inhale + 0.25 * out) * w);
        this.rot(s > 0 ? 'R_Upperarm' : 'L_Upperarm', 'side', -0.2 * out * w);
      }
      // ほえている間は小さく ふるえる
      if (a.active) this.rot('Spine02', 'up', Math.sin(performance.now() / 22) * 0.04 * w);
    } else if (a.kind === 'slam') {
      // 地面なぐり(火柱。2026-11-02 企画者「自分の下のちゃんと地面を殴って」):
      // ため の前半で右のグローブを高く振り上げ → ため の終わりに 自分の足もとの地面へ一気に振り下ろす → そのまま地面に当てて止める → もどる
      const am = this.amp;
      let raise = 0;
      let down = 0;
      if (!a.active && a.recover === 0) {
        if (a.wind < 0.75) raise = ease(a.wind / 0.75);
        else {
          const d = (a.wind - 0.75) / 0.25;
          raise = 1 - d;
          down = ease(d);
        }
      } else if (a.active) down = 1;
      else down = 1 - ease(a.recover);
      // 振り上げ: 腕を前から上へ・ひじを曲げる・体を少し反らす
      this.rot('R_Upperarm', 'side', (1.0 * raise + 0.35 * down) * am * w);
      this.rot('R_Forearm', 'side', (0.6 * raise - 0.2 * down) * am * w);
      this.rot('R_Clavicle', 'up', 0.2 * raise * w);
      this.rot('Spine01', 'side', (0.15 * raise - 0.35 * down) * w);
      this.rot('Spine02', 'side', (0.08 * raise - 0.3 * down) * w);
      this.rot('Spine01', 'up', (0.2 * raise + 0.25 * down) * w);
      this.rot('Head', 'side', -0.1 * down * w);
      // 振り下ろし: グローブを下へ(足もとの地面まで)押し下げる
      this.push('R_Upperarm', 'up', -0.06 * down * w);
      this.push('R_Forearm', 'up', -0.16 * down * w);
      this.push('R_Forearm', 'front', 0.1 * down * w);
      this.push('R_Clavicle', 'up', -0.03 * down * w);
      // 左手は引いて構える・ひざを曲げて ぐっと沈む
      this.rot('L_Upperarm', 'side', (0.25 * raise - 0.2 * down) * w);
      this.rot('L_Thigh', 'side', 0.3 * down * w);
      this.rot('R_Thigh', 'side', 0.3 * down * w);
      this.rot('L_Calf', 'side', -0.35 * down * w);
      this.rot('R_Calf', 'side', -0.35 * down * w);
      if (down > 0.6) {
        this.punchExt = down * w;
        this.punchSide = 1;
      }
    } else {
      // 弾: 両手を胸の前に寄せて光をため(ため)、前へ押し出して撃つ(反動で少し反る)
      const gather = a.active ? 1 : a.wind > 0 ? a.wind : 1 - a.recover;
      const push = a.active ? 1 : 0;
      for (const s of [1, -1] as const) {
        this.rot(s > 0 ? 'R_Upperarm' : 'L_Upperarm', 'side', (0.45 * gather + 0.12 * push) * w);
        this.rot(s > 0 ? 'R_Upperarm' : 'L_Upperarm', 'up', s * 0.45 * gather * w);
        this.rot(s > 0 ? 'R_Forearm' : 'L_Forearm', 'side', (0.15 * gather + 0.25 * push) * w);
      }
      this.rot('Spine01', 'side', (-0.06 * gather + 0.12 * push) * w);
      this.rot('Head', 'side', -0.05 * gather * w);
    }
  }
}
