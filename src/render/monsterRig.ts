/**
 * 3Dバトル(アニメのモンスターバトル風・企画者 2026-11-01)の【仮】のモンスター。
 * 丸い体・大きな目・小さな角・短い手足・しっぽ。BUNKの3Dモデルが届いたら差しかえる(BUNKの見た目はまだ使わない)。
 * 既存の作品のキャラクターに似せない。向き: 体の前 = +x、上 = +y。
 */
import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { CreatureBones } from './creatureBones';
import { QuadBones, type QuadStyle } from './quadBones';
import { SnakeBones } from './snakeBones';
import type { ModelRig } from '../core/roster';
import { BunkBones, type AttackPose } from './bunkBones';
import { armorMesh, charmMesh, helmetMesh } from './gearMeshes';
import { RPG_SPECIAL } from '../core/rpg/roles';
/** 剣士の 技の 動き(技の 動き方 → 体の 動き) */
const SWORD_POSE: Record<string, AttackPose['kind']> = { jabs: 'combo', tackle: 'rush', stomp: 'slam', upper: 'upper', hopcombo: 'combo', spinhook: 'combo', heavy: 'heavy', dashcut: 'iai', arc: 'iai', through: 'rush', thrust: 'thrust', flurry: 'combo', xcut: 'overhead', iai: 'iai', wave: 'overhead', storm: 'raise', arrow1: 'bow', volley: 'bow', backstep: 'bow', rain: 'bow', charged: 'bow', snake: 'bow', trap: 'slam', orb: 'thrust', missile: 'thrust', meteor: 'raise', burst: 'raise', bomb: 'slam', lockon: 'raise', shadowstep: 'rush', firefield: 'raise', triple: 'thrust', wire: 'raise', holy: 'thrust', magnus: 'raise', flowerfield: 'raise', healorb: 'raise', sanctuary: 'raise', revive: 'raise', sleepcloud: 'raise', cradle: 'raise', poisonfield: 'bow', waterfield: 'raise', lariat: 'combo', fist3: 'heavy', slideshot: 'bow', tidewall: 'raise', frostorb: 'thrust', icefield: 'raise', blizzard: 'raise', abszero: 'raise', chainbolt: 'bow', thunderrain: 'bow', lightwolf: 'bow', fireball: 'thrust', kingclaw: 'overhead', summon: 'raise', curse: 'roar', sleeporb: 'thrust' };
const SWORD_POSE_KIND: Record<string, AttackPose['kind']> = { drop: 'overhead', buff: 'raise', barrage: 'combo' };
import { getTech } from '../core/battle3d/techTable';
import type { AnimeMon } from '../core/battle3d/anime';
import { ANIME } from '../core/battle3d/animeConfig';
import { BEAST } from '../core/battle3d/beastScripts';

/**
 * 新しい5体の 通常攻撃の 1発の 進みぐあい(2026-11-05 企画者「その場で何してるか全然わからない」)。
 * up: ため(体を引く・前足を上げる。打つ瞬間に 0)・hit: 打つ(当たる瞬間に 1 → もどる)・spin: 回る技の 回りぐあい(0〜1)
 */
export interface MonMovePose {
  move: string;
  up: number;
  hit: number;
  spin: number;
}
const ease = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
export function monMovePose(f: AnimeMon): MonMovePose | null {
  const a = f.act;
  // 新しい5体の 技(1歩ずつの 動き。beastScripts.ts): ため → 打つ → もどる を 1歩ごとに
  const bs = a.k === 'tech' ? BEAST[a.id] : undefined;
  if (bs && a.k === 'tech') {
    if (!a.fired) return { move: bs[0].mv, up: ease(a.t / Math.max(0.01, a.windup)), hit: 0, spin: 0 };
    const i = a.step ?? 0;
    if (i >= bs.length) return null;
    const s = bs[i];
    const p = (a.stepT ?? 0) / s.t;
    const h = s.hit;
    let up = 0;
    let hit = 0;
    if (h?.contact) hit = Math.min(1, p * 4);
    else if (h && (h.n ?? 1) > 1) {
      // 何回も 当てる(炎の息・押しこみ): 当てるたびに 前へ
      const ph = Math.max(0, (a.stepT ?? 0) - (h.at ?? 0) * s.t) / Math.max(0.05, h.every ?? 0.1);
      hit = 0.5 + 0.5 * Math.sin((ph % 1) * Math.PI);
      up = 1 - hit;
    } else if (h) {
      const at = h.at ?? 0.5;
      if (p < at) up = ease(p / at);
      else hit = 1 - ease((p - at) / Math.max(0.05, 1 - at));
    } else up = ease(Math.min(1, p * 2));
    return { move: s.mv, up, hit, spin: s.spin ? (s.spinN ? Math.min(1, p) * s.spinN : ease(p)) : 0 };
  }
  if (a.k !== 'tech' || !f.jab.moves || getTech(a.id).kind !== 'jab') return null;
  if (a.sp) {
    // ためた強い1発・ダッシュ攻撃(2026-11-05): ためる間は 体を引いたまま(ふるえる)→ 大きく とびこむ
    const P = a.sp === 'charge' ? ANIME.power : ANIME.dashAtk;
    if (!a.fired) {
      const up = a.sp === 'charge' ? Math.min(1, a.t / 0.2) : ease(a.t / Math.max(0.01, a.windup));
      return { move: a.mv ?? 'head', up, hit: 0, spin: 0 };
    }
    const r = a.t - (a.tf ?? 0);
    const s = ease(r / P.strike);
    const fo = ease((r - P.strike) / P.follow);
    // 回るのは しっぽ・甲羅の 動きだけ(2026-11-05 企画者「くるくる回ってるだけ」→ ほかの 動きは 回らない)
    const spinMv = a.mv === 'tail' || a.mv === 'shell';
    return { move: a.mv ?? 'head', up: 1 - s, hit: s * (1 - fo), spin: spinMv ? ease(r / (P.strike + P.follow * 0.6)) : 0 };
  }
  const i = a.hit ? a.n - 1 : a.n;
  const move = f.jab.moves[Math.max(0, i)];
  const mv = ANIME.monMove[move];
  if (!mv) return null;
  const tW = Math.max(0.01, a.windup);
  const tI = tW + mv.d * 0.45;
  const tE = tW + mv.d;
  const t = a.t;
  const w = ease(t / tW);
  const s = ease((t - tW) / (tI - tW));
  const fo = ease((t - tI) / (tE - tI));
  return { move, up: w * (1 - s), hit: s * (1 - fo), spin: move === 'tail' || move === 'shell' ? ease((t - tW * 0.6) / (tE - tW * 0.6)) : 0 };
}

/** 色違い: テクスチャの色の色相を回す(明るさは同じ) */
function shiftHue(mat: THREE.MeshStandardMaterial, angle: number): void {
  mat.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <map_fragment>',
      `#include <map_fragment>
      {
        vec3 c = diffuseColor.rgb;
        float Y = dot(c, vec3(0.299, 0.587, 0.114));
        float I = dot(c, vec3(0.596, -0.274, -0.322));
        float Q = dot(c, vec3(0.211, -0.523, 0.312));
        float h = atan(Q, I) + ${angle.toFixed(4)};
        float ch = length(vec2(I, Q));
        I = ch * cos(h);
        Q = ch * sin(h);
        diffuseColor.rgb = clamp(vec3(Y + 0.956 * I + 0.621 * Q, Y - 0.272 * I - 0.647 * Q, Y - 1.106 * I + 1.703 * Q), 0.0, 1.0);
      }`,
    );
  };
  mat.customProgramCacheKey = () => `hue${angle.toFixed(3)}`;
}

const OUTLINE = new THREE.MeshBasicMaterial({ color: 0x1a1020, side: THREE.BackSide });

/** 装備の 付く 場所: [x, y, z, 大きさ] (体の 中の 長さ。+x が 前・+z が カメラがわ)。armor は [x, y, z, 体の 半径, 高さ, 形] */
type GearFit = { head: number[]; armor: [number, number, number, number, number, ('chest' | 'pads' | 'back')?]; charm: number[] };
/** 種族ごとの 装備の 場所(2026-11-26 第1形態の モデルを 横・前から 見て 決めた)【仮】 */
const GEAR_FIT: Record<string, GearFit> = {
  bunk: { head: [0.02, 1.12, 0, 0.42], armor: [0, 0.62, 0, 0.48, 0.32, 'chest'], charm: [0.15, 0.52, 0.6, 0.26] },
  mofu: { head: [0.03, 1.02, 0, 0.4], armor: [0, 0.55, 0, 0.45, 0.3, 'chest'], charm: [0.1, 0.45, 0.5, 0.24] },
  zipp: { head: [0.22, 0.93, 0, 0.26], armor: [0.17, 0.52, 0, 0.16, 0.16, 'chest'], charm: [0.15, 0.42, 0.16, 0.15] },
  puni: { head: [0.06, 1.05, 0, 0.38], armor: [0, 0.55, 0, 0.45, 0.32, 'chest'], charm: [0.1, 0.42, 0.48, 0.24] },
  klak: { head: [0, 1.02, 0, 0.4], armor: [0, 0.55, 0, 0.45, 0.3, 'pads'], charm: [0.05, 0.45, 0.5, 0.22] },
  riot: { head: [0.6, 1.0, 0, 0.32], armor: [-0.08, 0.42, 0, 0.3, 1.5, 'back'], charm: [0.3, 0.48, 0.22, 0.18] },
  snek: { head: [0.18, 1.05, 0, 0.28], armor: [0.2, 0.46, 0, 0.18, 0.16, 'chest'], charm: [0, 0.32, 0.45, 0.2] },
  grit: { head: [0.5, 0.94, 0, 0.33], armor: [-0.15, 0.44, 0, 0.33, 1.5, 'back'], charm: [0.3, 0.45, 0.35, 0.2] },
  vybe: { head: [0.34, 0.88, 0, 0.3], armor: [-0.1, 0.38, 0, 0.3, 1.3, 'back'], charm: [0.2, 0.35, 0.25, 0.17] },
  shellz: { head: [0.88, 0.86, 0, 0.28], armor: [0.02, 0.72, 0, 0.62, 1.1, 'back'], charm: [0.6, 0.55, 0.4, 0.22] },
};

export class MonsterRig {
  /**
   * 武器・頭・体の 装備も 影を 落とすか(2026-12-08 オンラインで 携帯が 熱く なる 対策)。
   * 冒険は false(装備の 3D は 1つ 2万〜4万 三角形 あり、影でも もう一度 描くので 重い。影は 体だけ。見た目は ほぼ 同じ)
   */
  static gearShadow = true;
  readonly root = new THREE.Group();
  /** 体全体(つぶれる・のびる・回る) */
  readonly body = new THREE.Group();
  readonly mats: (THREE.MeshToonMaterial | THREE.MeshStandardMaterial)[] = [];
  /** 企画者の3Dモデルを使っている(仮のモンスターの形はかくす) */
  private model: THREE.Object3D | null = null;
  /** 骨で動かす(骨入りのモデルのとき) */
  private bones: BunkBones | null = null;
  /** 生き物用の骨(人の形でない骨。MOFU 2026-11-03) */
  private creature: CreatureBones | null = null;
  /** 四つ足の けもの(RIOT など。2026-11-04) */
  private quad: QuadBones | null = null;
  /** へび(SNEK など) */
  private snake: SnakeBones | null = null;
  private lastFace: number | null = null;
  /** 体を固めている(ひるまない) */
  armored = false;
  private lungeNow = 0;
  /** 新しい5体の 通常攻撃で 体を前へ出す量 */
  private monFwd = 0;
  /** パンチのグローブの場所(のばしている時だけ。光の演出用) */
  punch(out: THREE.Vector3): { ext: number } | null {
    const b = this.bones;
    if (!b || b.punchSide === 0 || b.punchExt < 0.2) return null;
    return b.glove(b.punchSide, out) ? { ext: b.punchExt } : null;
  }
  /** 両方のグローブのまん中(骨入りのモデルだけ。両手で撃つ技の光が出る所)。なければ false */
  gloves(out: THREE.Vector3): boolean {
    const b = this.bones;
    if (!b) return false;
    const t = new THREE.Vector3();
    if (!b.glove(1, out) || !b.glove(-1, t)) return false;
    out.add(t).multiplyScalar(0.5);
    return true;
  }
  /** 右のグローブ(片手で撃つ技)。なければ false */
  glove(out: THREE.Vector3): boolean {
    return !!this.bones && !!this.bones.glove(1, out);
  }
  /** 技を撃つ口の場所(光をためる所) */
  readonly mouth = new THREE.Object3D();
  private armL: THREE.Group;
  private armR: THREE.Group;
  private legL: THREE.Group;
  private legR: THREE.Group;
  private tail: THREE.Group;
  private eyes: THREE.Group;
  private xEyes: THREE.Group;
  private hop = 0;
  /** 人の 形の 体(擬人化RPG): 跳ねない・つぶれない・人の 歩き方(2026-11-26) */
  human = false;
  /** 恐竜の 形の ボス(2026-12-15 魔王の 変身後) */
  dino = false;
  /** 人の 形で 腕を 下ろす 角度(T ポーズの ボス 用) */
  armDown = 0.55;
  /** 2026-12-16 ワールド5 の ボス: 技ごとの 体の 動き(dungeonView が 決める)。kind = 動き・n = 何発目・act = 出して いる 秒 */
  poseOverride: { kind: AttackPose['kind']; n: number; act: number } | null = null;
  /** 2026-12-16 魔王: ボスらしい 構え(足を 開いて 低く・剣を 前に・大きく 息)*/
  bossStance = false;
  /** 通常攻撃を 突きで 見せる(ネオンレイピア。2026-11-28 企画者「切れなくて 良い 真っ直ぐ だけ」) */
  jabThrust = false;
  /** 通常攻撃を 弓で 見せる(弓矢) */
  jabBow = false;
  /** 通常攻撃を 魔法で 見せる(魔法使い: 両手を 前へ) */
  jabMagic = false;
  /** 構え(スウェイカウンター。擬人化RPG) */
  guard = 0;
  flash = 0;
  /** 攻撃が当たらない間(たおれている・起きた直後・よけている瞬間)。白く点滅させる(2026-11-02 企画者「喰らわない時白くするか分かりやすく」) */
  safe = false;

  constructor(color: number, belly: number, horn: number, gradient: THREE.Texture) {
    const mat = (c: number) => {
      const m = new THREE.MeshToonMaterial({ color: c, gradientMap: gradient });
      this.mats.push(m);
      return m;
    };
    const mBody = mat(color);
    const mBelly = mat(belly);
    const mHorn = mat(horn);
    const part = (parent: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, outline = true) => {
      const mesh = new THREE.Mesh(geo, m);
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      parent.add(mesh);
      if (outline) {
        const o = new THREE.Mesh(geo, OUTLINE);
        o.scale.setScalar(1.06);
        mesh.add(o);
      }
      return mesh;
    };
    this.root.add(this.body);
    // 丸い体(頭と体がひとつ)
    const torso = part(this.body, new THREE.SphereGeometry(0.62, 28, 20), mBody, 0, 0.78, 0);
    torso.scale.set(1, 0.92, 0.95);
    const bellyM = part(this.body, new THREE.SphereGeometry(0.44, 20, 14), mBelly, 0.26, 0.62, 0, false);
    bellyM.scale.set(0.5, 0.9, 0.9);
    // 目(大きい・アニメ風)
    this.eyes = new THREE.Group();
    this.body.add(this.eyes);
    const white = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const black = new THREE.MeshBasicMaterial({ color: 0x14101c });
    for (const z of [-0.2, 0.2]) {
      const e = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 10), white);
      e.position.set(0.5, 0.98, z);
      e.scale.set(0.5, 1.2, 0.9);
      const p = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), black);
      p.position.set(0.06, 0.0, 0);
      e.add(p);
      const shine = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 5), white);
      shine.position.set(0.1, 0.05, 0.03);
      e.add(shine);
      this.eyes.add(e);
    }
    // たおれた時の × の目
    this.xEyes = new THREE.Group();
    this.xEyes.visible = false;
    this.body.add(this.xEyes);
    for (const z of [-0.2, 0.2])
      for (const r of [0.8, -0.8]) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.22, 0.05), black);
        bar.position.set(0.6, 0.98, z);
        bar.rotation.x = r;
        this.xEyes.add(bar);
      }
    // 口(技を撃つ所)
    this.mouth.position.set(0.66, 0.72, 0);
    this.body.add(this.mouth);
    // 角(小さい2本)
    for (const z of [-0.26, 0.26]) {
      const h = part(this.body, new THREE.ConeGeometry(0.09, 0.32, 10), mHorn, -0.05, 1.42, z);
      h.rotation.x = z > 0 ? 0.35 : -0.35;
    }
    // 手(短い)
    const arm = (z: number) => {
      const g = new THREE.Group();
      g.position.set(0.1, 0.7, z);
      this.body.add(g);
      part(g, new THREE.CapsuleGeometry(0.1, 0.16, 4, 8), mBody, 0.1, -0.08, 0).rotation.z = 1.0;
      return g;
    };
    this.armL = arm(-0.58);
    this.armR = arm(0.58);
    // 足(短い)
    const leg = (z: number) => {
      const g = new THREE.Group();
      g.position.set(0, 0.28, z);
      this.body.add(g);
      const foot = part(g, new THREE.SphereGeometry(0.17, 12, 10), mBody, 0.05, -0.16, 0);
      foot.scale.set(1.3, 0.7, 1);
      return g;
    };
    this.legL = leg(-0.28);
    this.legR = leg(0.28);
    // しっぽ
    this.tail = new THREE.Group();
    this.tail.position.set(-0.55, 0.45, 0);
    this.body.add(this.tail);
    const t1 = part(this.tail, new THREE.ConeGeometry(0.14, 0.55, 10), mBody, -0.2, 0.05, 0);
    t1.rotation.z = Math.PI / 2 + 0.5;
  }

  /**
   * 企画者の3Dモデル(BUNK。Tripo・2026-11-01)に差しかえる。仮のモンスターの形はかくす。
   * hue: 色違い(色相を回す角度・ラジアン)。0 = そのまま。
   * 骨入りのモデル(2026-11-01)は、待機・移動を骨で動かす(bunkBones.ts)。骨がないモデルは体全体だけで動かす
   */
  useModel(src: THREE.Object3D, height: number, hue = 0, useBones = true, amp = 1, rig: ModelRig = 'auto'): void {
    // 骨入りのモデルは、骨ごと写す(ふつうの写し方だと骨とのつながりが切れる)
    const model = SkeletonUtils.clone(src);
    const box = new THREE.Box3().setFromObject(model);
    const size = box.getSize(new THREE.Vector3());
    const k = height / Math.max(0.001, size.y);
    model.scale.setScalar(k);
    model.position.y = -box.min.y * k;
    for (const c of [...this.body.children]) if (c !== this.mouth) c.visible = false;
    this.mats.length = 0;
    model.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.castShadow = true;
      // 骨で動くと、元の大きさの箱からはみ出すことがあるので、画面の外の判定で消さない
      if ((m as THREE.SkinnedMesh).isSkinnedMesh) m.frustumCulled = false;
      const mat = (m.material as THREE.MeshStandardMaterial).clone();
      mat.metalness = Math.min(mat.metalness, 0.2);
      if (hue) shiftHue(mat, hue);
      m.material = mat;
      this.mats.push(mat);
    });
    this.body.add(model);
    this.model = model;
    // 骨がずれているモデルは、骨を動かさない(形がくずれないように。体全体だけで動かす)
    // 四つ足の けもの(企画者「完全な四足歩行」): 人の形の骨・生き物用の骨は 使わない
    const quadStyle = rig.startsWith('quad') ? ((rig.split(':')[1] ?? 'wild') as QuadStyle) : null;
    const qb = useBones && quadStyle ? new QuadBones(model, quadStyle) : null;
    this.quad = qb?.ok ? qb : null;
    // へび(企画者「腕0本・脚0本」): 人の形・四つ足・生き物用の骨は 使わない
    const sb = useBones && rig === 'snake' ? new SnakeBones(model) : null;
    this.snake = sb?.ok ? sb : null;
    // 四つ足・へびの種族は、骨が 見つからなくても 人の形の動きは 使わない(体ぜんたいだけで 動く)
    const special = rig !== 'auto';
    const bones = useBones && !special ? new BunkBones(model, amp) : null;
    this.bones = bones?.ok ? bones : null;
    // 人の形の骨でなければ、生き物用の骨として動かす(触角・足)
    const cb = useBones && !this.bones && !special ? new CreatureBones(model) : null;
    this.creature = cb?.ok ? cb : null;
    if (this.weaponSrc) {
      const w = this.weaponSrc;
      this.setWeapon(w.obj, w.len, w.thin, w.bow, w.staff);
    }
    if (this.headSrc || this.bodySrc) this.applyWear();
    if (this.gloveKey) {
      const k = this.gloveKey.replace(/:3d$/, '');
      this.gloveKey = '';
      this.setGloves(k, this.gloveSrc);
    }
    // 口(技を撃つ所)を、モデルの顔の前に
    this.mouth.position.set(size.x * k * 0.55, height * 0.42, 0);
  }

  /** 手に 持つ 武器(擬人化RPG・2026-11-28)。モデルが まだ ない 時は 待つ */
  private weapon: THREE.Object3D | null = null;
  private weaponSrc: { obj: THREE.Object3D; len: number; thin: number; bow?: boolean; staff?: boolean } | null = null;
  /**
   * 武器を 右手に 持たせる(企画者の Tripo の 武器)。武器の いちばん 長い 向きを さがし、上(y が 大きい)の はしを 先、反対を 持つ ところに する。
   * len = 先から 柄までの 長さ(世界の 長さ)。持つ 向きは 体の 前・少し 下
   */
  /** 武器を 手に 付けた 時の 向き(手から 見た)・突きや かかげる 時に 向きを 合わせる 強さ */
  private weaponQ: THREE.Quaternion | null = null;
  private wAim = 0;
  private aimDir = new THREE.Vector3(1, 0, 0);
  /**
   * 剣の 向きを 動きに 合わせる(2026-11-28 企画者「剣の 向きも 直して」)。
   * 突き = 刃を 前へ まっすぐ・かかげる = 刃を 上へ。ほかは 手に 付けた ままの 向き
   */
  private aimWeapon(kind: string | undefined, dt: number): void {
    const w = this.weapon;
    const hand = w?.parent;
    // 弓: 手が どう 動いても いつも たて・ふくらみを 体の 前へ
    if (w && hand && (this.weaponSrc?.bow || this.weaponSrc?.staff)) {
      hand.updateWorldMatrix(true, false);
      const bq = this.body.getWorldQuaternion(new THREE.Quaternion());
      w.quaternion.copy(hand.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(bq));
      return;
    }
    if (!w || !hand || !this.weaponQ) return;
    const want = kind === 'thrust' ? new THREE.Vector3(1, -0.05, 0) : kind === 'raise' ? new THREE.Vector3(0.15, 1, 0) : null;
    if (want) this.aimDir.copy(want).normalize();
    this.wAim += ((want ? 1 : 0) - this.wAim) * Math.min(1, dt * 25);
    if (this.wAim < 0.01) {
      w.quaternion.copy(this.weaponQ);
      return;
    }
    hand.updateWorldMatrix(true, false);
    const dirW = this.aimDir.clone().applyQuaternion(this.body.getWorldQuaternion(new THREE.Quaternion()));
    const qW = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dirW);
    const local = hand.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(qW);
    w.quaternion.copy(this.weaponQ).slerp(local, this.wAim);
  }

  /**
   * 頭の 装備(2026-12-01 企画者「顔まで 覆う」「飛び出る 髪型は 見えない ように」)。
   * 頭の 骨に 付け、頭の 形に 合わせて 大きさを 決める。かぶとから はみ出る 髪・耳は 中へ 押しこむ(はずすと 元に もどす)
   */
  private headSrc: THREE.Object3D | null = null;
  /** 押しこんだ 点の 数(しらべる 用) */
  headPushed = 0;
  private headObj: THREE.Object3D | null = null;
  private headSaved: { mesh: THREE.SkinnedMesh; geom: THREE.BufferGeometry }[] = [];
  /** かぶとを 下げる 量(頭の 高さの 何倍。後ろが 短い かぶと 用) */
  headDrop = 0;
  /** 中に 黒い 裏地(目出し帽) */
  private headLining = false;
  setHead(obj: THREE.Object3D | null, drop = 0, lining = false): void {
    this.headSrc = obj;
    this.headDrop = drop;
    this.headLining = lining;
    this.applyWear();
  }
  /** 体の 装備(首から 下・足と 靴まで。2026-12-01 企画者「体は 足と 靴も 含めて」) */
  private bodySrc: THREE.Object3D | null = null;
  private bodyObj: THREE.Object3D | null = null;
  /** 背中が あいて いる 服: 胸の 板を 背中へ うつして ふさぐ(2026-12-02 企画者「騎士の 鎧 背中 出ちゃってる から 補正」) */
  private bodyBackfill = false;
  setBody(obj: THREE.Object3D | null, backfill = false): void {
    this.bodySrc = obj;
    this.bodyBackfill = backfill;
    this.applyWear();
  }
  /**
   * 骨で 動いた あとの 世界の 点 → その 点に なる メッシュの 元の 点(骨の 動きを 逆に たどる)。
   * idx・w = 骨の 番号と 重み(4つ)
   */
  private unskin(m: THREE.SkinnedMesh, idx: ArrayLike<number>, w: ArrayLike<number>, world: THREE.Vector3): THREE.Vector3 {
    const sum = new THREE.Matrix4().set(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0);
    const bm = new THREE.Matrix4();
    for (let k = 0; k < 4; k++) {
      if (!w[k]) continue;
      const b = m.skeleton.bones[idx[k]];
      bm.multiplyMatrices(b.matrixWorld, m.skeleton.boneInverses[idx[k]]);
      for (let e = 0; e < 16; e++) sum.elements[e] += bm.elements[e] * w[k];
    }
    // 骨で 動いた 点 = 世界の 形 × bindMatrixInverse × Σ(骨) × bindMatrix × 元の 点(bindMatrixInverse は つど 変わる)
    const local = world.clone().applyMatrix4(m.matrixWorld.clone().invert());
    return local
      .applyMatrix4(m.bindMatrixInverse.clone().invert())
      .applyMatrix4(sum.invert())
      .applyMatrix4(m.bindMatrix.clone().invert());
  }
  /** 元の 点 → 世界(骨で 動いた あと)の 形の 行列(向き・大きさ だけ 使う) */
  private skinMatrix(m: THREE.SkinnedMesh, idx: ArrayLike<number>, w: ArrayLike<number>): THREE.Matrix4 {
    const sum = new THREE.Matrix4().set(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0);
    const bm = new THREE.Matrix4();
    for (let k = 0; k < 4; k++) {
      if (!w[k]) continue;
      bm.multiplyMatrices(m.skeleton.bones[idx[k]].matrixWorld, m.skeleton.boneInverses[idx[k]]);
      for (let e = 0; e < 16; e++) sum.elements[e] += bm.elements[e] * w[k];
    }
    return m.matrixWorld.clone().multiply(m.bindMatrixInverse).multiply(sum).multiply(m.bindMatrix);
  }
  private weightsOf(m: THREE.SkinnedMesh, i: number): { idx: number[]; w: number[] } {
    const si = m.geometry.attributes.skinIndex;
    const sw = m.geometry.attributes.skinWeight;
    return { idx: [0, 1, 2, 3].map((k) => si.getComponent(i, k)), w: [0, 1, 2, 3].map((k) => sw.getComponent(i, k)) };
  }

  /** 形を 変える 時は 写しを 作る(元の 形は ほかの キャラと 共有) */
  private editable(m: THREE.SkinnedMesh): THREE.BufferGeometry {
    if (!this.headSaved.some((h) => h.mesh === m)) {
      this.headSaved.push({ mesh: m, geom: m.geometry });
      m.geometry = m.geometry.clone();
    }
    return m.geometry;
  }
  /** 頭と 体の 装備を 付けなおす(元の 形に もどして から) */
  private applyWear(): void {
    (this.headObj?.userData.lining as THREE.Object3D | undefined)?.removeFromParent();
    this.headObj?.removeFromParent();
    this.headObj = null;
    this.bodyObj?.removeFromParent();
    this.bodyObj = null;
    for (const h of this.headSaved) {
      h.mesh.geometry.dispose();
      h.mesh.geometry = h.geom;
    }
    this.headSaved = [];
    if (!this.model) return;
    if (this.bodySrc) {
      try {
        this.wearBody(this.bodySrc);
      } catch (e) {
        // 着られない 時は 着ない
        (window as unknown as { __wearErr?: unknown }).__wearErr = String((e as Error)?.stack ?? e);
      }
    }
    if (this.headSrc) this.wearHead(this.headSrc);
    // 手の 形も 元に もどった ので グローブを 付けなおす
    if (this.gloveSrc) {
      const k = this.gloveKey.replace(/:3d$/, '');
      this.handSaved = [];
      this.gloveKey = '';
      this.setGloves(k, this.gloveSrc);
    }
  }
  /**
   * 体の 装備を 着る。
   * ① 服(前 = +x・上 = +y・左右 = z)を キャラの 体の 大きさに 合わせる(上下 = くつ底〜肩・左右・前後)
   * ② そで は 肩を 中心に 回して キャラの 腕の 向きに 合わせる
   * ③ 服の 点ごとに いちばん 近い 体の 点の 骨の つき方を うつす(腕・足を 曲げると 服も 曲がる)
   * ④ キャラの 体(頭と 手 いがい)は 骨の 近くへ 細く して 服の 中に かくす
   */
  private wearBody(obj: THREE.Object3D): void {
    const model = this.model!;
    let mesh: THREE.SkinnedMesh | null = null;
    model.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      // 着て いる 服(bodyObj)は キャラの 体では ない
      if (m.isSkinnedMesh && m !== this.bodyObj && (!mesh || m.geometry.attributes.position.count > mesh.geometry.attributes.position.count)) mesh = m;
    });
    const m = mesh as THREE.SkinnedMesh | null;
    if (!m) return;
    this.bones?.resetBind();
    this.root.updateMatrixWorld(true);
    m.skeleton.update();
    const toBody = this.body.matrixWorld.clone().invert();
    const bp = (name: string) => {
      const b = model.getObjectByName(name);
      return b ? b.getWorldPosition(new THREE.Vector3()).applyMatrix4(toBody) : null;
    };
    const bones = m.skeleton.bones;
    const part = (b: THREE.Bone): string => {
      const n = b.name;
      if (/Head|Eye|Facial/.test(n)) return 'head';
      if (/Hand|Pinky|Ring|Mid|Index|Thumb/.test(n)) return n.startsWith('L_') ? 'handL' : 'handR';
      if (/Clavicle|Upperarm|Forearm|Elbow/.test(n)) return n.startsWith('L_') ? 'armL' : 'armR';
      if (/Thigh|Calf|Knee|Foot|Toe/.test(n)) return n.startsWith('L_') ? 'legL' : 'legR';
      return 'body';
    };
    // キャラの 点(体の 向き)と いちばん 強い 骨
    const pos = m.geometry.attributes.position;
    const si = m.geometry.attributes.skinIndex as THREE.BufferAttribute;
    const sw = m.geometry.attributes.skinWeight as THREE.BufferAttribute;
    const N = pos.count;
    const cp: THREE.Vector3[] = [];
    const cTop: number[] = [];
    const v = new THREE.Vector3();
    for (let i = 0; i < N; i++) {
      v.fromBufferAttribute(pos, i);
      m.applyBoneTransform(i, v);
      cp.push(v.clone().applyMatrix4(m.matrixWorld).applyMatrix4(toBody));
      let best = 0;
      for (let k = 1; k < 4; k++) if (sw.getComponent(i, k) > sw.getComponent(i, best)) best = k;
      cTop.push(si.getComponent(i, best));
    }
    const cPart = cTop.map((b) => part(bones[b]));
    // キャラの 目じるし
    const neck = bp('NeckTwist01') ?? bp('Head')!;
    const shL = bp('L_Upperarm')!;
    const shR = bp('R_Upperarm')!;
    const haL = bp('L_Hand')!;
    const haR = bp('R_Hand')!;
    let sole = Infinity;
    for (let i = 0; i < N; i++) if (cPart[i] === 'legL' || cPart[i] === 'legR') sole = Math.min(sole, cp[i].y);
    // 体(胴)の 太さ: 胴の 点の はば
    const torso = cp.filter((_, i) => cPart[i] === 'body' && cp[i].y > sole + (neck.y - sole) * 0.45);
    const tq = (axis: 'x' | 'z', f: number) => {
      const a = torso.map((p) => p[axis]).sort((x, y) => x - y);
      return a[Math.min(a.length - 1, Math.floor(a.length * f))];
    };
    const cHalfZ = (tq('z', 0.95) - tq('z', 0.05)) / 2;
    const cHalfX = (tq('x', 0.95) - tq('x', 0.05)) / 2;
    const cMidX = (tq('x', 0.95) + tq('x', 0.05)) / 2;
    const cMidZ = (tq('z', 0.95) + tq('z', 0.05)) / 2;
    // 服の 点(服の 向き)
    const src = obj.clone(true);
    src.updateMatrixWorld(true);
    let oMesh: THREE.Mesh | null = null;
    src.traverse((o) => {
      if ((o as THREE.Mesh).isMesh && !oMesh) oMesh = o as THREE.Mesh;
    });
    const om = oMesh as THREE.Mesh | null;
    if (!om) return;
    const og = om.geometry.clone();
    og.applyMatrix4(om.matrixWorld);
    const opos = og.attributes.position as THREE.BufferAttribute;
    let M = opos.count;
    const op: THREE.Vector3[] = [];
    for (let i = 0; i < M; i++) op.push(new THREE.Vector3().fromBufferAttribute(opos, i));
    // 面の 向き(光の 当たり方)。形を 変える たびに 同じ ように 回す
    const onrm = og.attributes.normal as THREE.BufferAttribute | undefined;
    const on: THREE.Vector3[] = [];
    for (let i = 0; i < M; i++) on.push(onrm ? new THREE.Vector3().fromBufferAttribute(onrm, i).normalize() : new THREE.Vector3(0, 1, 0));
    const ob = new THREE.Box3().setFromPoints(op);
    const oH = ob.max.y - ob.min.y;
    // 服の 目じるし(絵の 形から): 肩 = 上から 0.17・股 = 上から 0.5【仮】
    const oShY = ob.max.y - oH * 0.17;
    const oHipY = ob.max.y - oH * 0.4;
    // 服の はば: ももの 高さ(ズボン だけの ところ。そで口と 重ならない)
    const hip = op.filter((p) => Math.abs(p.y - (ob.max.y - oH * 0.62)) < oH * 0.03);
    const hz = hip.map((p) => p.z).sort((a, b) => a - b);
    const hx = hip.map((p) => p.x).sort((a, b) => a - b);
    const oHalfZ = (hz[Math.floor(hz.length * 0.95)] - hz[Math.floor(hz.length * 0.05)]) / 2;
    const oHalfX = (hx[Math.floor(hx.length * 0.95)] - hx[Math.floor(hx.length * 0.05)]) / 2;
    const oMidZ = (hz[Math.floor(hz.length * 0.95)] + hz[Math.floor(hz.length * 0.05)]) / 2;
    const oMidX = (hx[Math.floor(hx.length * 0.95)] + hx[Math.floor(hx.length * 0.05)]) / 2;
    // 上下: 服の くつ底 → キャラの 足の 下・服の 肩 → キャラの 肩
    const cShY = (shL.y + shR.y) / 2;
    const ky = (cShY - sole) / (oShY - ob.min.y);
    // キャラの ももの はば(同じ 高さ)
    const legY = sole + (oH * 0.38 - (ob.max.y - oShY)) * 0 + (ob.max.y - oH * 0.62 - ob.min.y) * ky;
    const legs = cp.filter((p, i) => (cPart[i] === 'legL' || cPart[i] === 'legR') && Math.abs(p.y - legY) < (cShY - sole) * 0.04);
    const lz = legs.map((p) => p.z).sort((a, b) => a - b);
    const lx = legs.map((p) => p.x).sort((a, b) => a - b);
    const cLegZ = lz.length > 10 ? (lz[Math.floor(lz.length * 0.97)] - lz[Math.floor(lz.length * 0.03)]) / 2 : cHalfZ;
    const cLegX = lx.length > 10 ? (lx[Math.floor(lx.length * 0.97)] - lx[Math.floor(lx.length * 0.03)]) / 2 : cHalfX;
    const kz = (Math.max(cLegZ, cHalfZ * 0.8) * 1.15) / oHalfZ;
    // 前後は 左右と 同じ くらいの 倍(服の 形を くずさない)
    const kx = Math.min(kz * 1.25, Math.max(kz * 0.9, (Math.max(cLegX, cHalfX * 0.8) * 1.2) / oHalfX));
    const fit = (p: THREE.Vector3) => new THREE.Vector3(cMidX + (p.x - oMidX) * kx, sole + (p.y - ob.min.y) * ky, cMidZ + (p.z - oMidZ) * kz);
    // 大きさを 変えた 時の 面の 向き(逆の 倍)
    for (const n of on) n.set(n.x / kx, n.y / ky, n.z / kz).normalize();
    // そで: 胴の はばより 外で 腰より 上の 点
    const out: THREE.Vector3[] = op.map(fit);
    // 胴の はば = 服の 左右の はばの 0.56(絵の 形から)【仮】
    const oTorso = ((ob.max.z - ob.min.z) / 2) * 0.56;
    const oPart: string[] = op.map((p, i) => (p.y > oHipY - oH * 0.08 && Math.abs(p.z - oMidZ) > oTorso ? (p.z > oMidZ ? 'sZ+' : 'sZ-') : out[i].y < sole + (cShY - sole) * 0.5 ? (p.z > oMidZ ? 'lZ+' : 'lZ-') : 'body'));
    // 左右の そでの 向きを 腕に 合わせる(キャラの 左 = z の どちらか を 肩の 位置で 決める)
    for (const side of ['sZ+', 'sZ-']) {
      const idx = oPart.map((t, i) => (t === side ? i : -1)).filter((i) => i >= 0);
      if (idx.length < 10) continue;
      const sh = side === 'sZ+' ? (shL.z > shR.z ? shL : shR) : shL.z > shR.z ? shR : shL;
      const ha = sh === shL ? haL : haR;
      // 服の 肩(そでの いちばん 上・内がわ)と そで口(いちばん 下)
      let top = out[idx[0]];
      let bot = out[idx[0]];
      for (const i of idx) {
        if (out[i].y > top.y) top = out[i];
        if (out[i].y < bot.y) bot = out[i];
      }
      const pivot = fit(new THREE.Vector3(oMidX, oShY, oMidZ + (side === 'sZ+' ? oTorso : -oTorso)));
      const oDir = bot.clone().sub(pivot);
      const cDir = ha.clone().sub(sh);
      const q = new THREE.Quaternion().setFromUnitVectors(oDir.clone().normalize(), cDir.clone().normalize());
      const ks = (cDir.length() * 1.05) / Math.max(0.001, oDir.length());
      for (const i of idx) {
        out[i] = out[i].clone().sub(pivot).applyQuaternion(q).multiplyScalar(ks).add(sh);
        on[i].applyQuaternion(q);
      }
    }
    // 背中を ふさぐ: 胴の 前の 三角を 体の まん中で 前後 反対に うつして 足す
    if (this.bodyBackfill) {
      const yLo = sole + (cShY - sole) * 0.42;
      const yHi = cShY + (cShY - sole) * 0.06;
      const zHalf = cHalfZ * 1.25;
      const front = (i: number) => out[i].x > cMidX + cHalfX * 0.15 && out[i].y > yLo && out[i].y < yHi && Math.abs(out[i].z - cMidZ) < zHalf;
      const idx = og.index ? Array.from(og.index.array as ArrayLike<number>) : Array.from({ length: M }, (_, i) => i);
      const uv = og.attributes.uv as THREE.BufferAttribute | undefined;
      const add: number[] = [];
      const newIdx: number[] = [];
      for (let t = 0; t + 2 < idx.length; t += 3) {
        const tri = [idx[t], idx[t + 1], idx[t + 2]];
        if (!tri.every(front)) continue;
        for (const v of [tri[0], tri[2], tri[1]]) {
          add.push(v);
          newIdx.push(M + add.length - 1);
        }
      }
      if (add.length) {
        // 絵の 位置は 小さい 数に 縮めて 入って いる ことが ある → getX で 読む
        const uvs: number[] = [];
        if (uv) for (let i = 0; i < uv.count; i++) uvs.push(uv.getX(i), uv.getY(i));
        for (const v of add) {
          const p = out[v].clone();
          // 前の 板を うしろへ(体の 前後の まん中で ひっくり返す・少し 外へ)
          p.x = cMidX - (p.x - cMidX) * 1.02;
          out.push(p);
          op.push(op[v].clone());
          const n = on[v].clone();
          n.x = -n.x;
          on.push(n);
          oPart.push('body');
          if (uv) uvs.push(uv.getX(v), uv.getY(v));
        }
        const all = [...idx, ...newIdx];
        M += add.length;
        if (uv) og.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
        og.setIndex(all);
      }
    }
    // 骨の つき方を うつす(近い 点を さがす: 格子に わける)
    const cell = (neck.y - sole) / 30;
    const grid = new Map<string, number[]>();
    const key = (p: THREE.Vector3) => `${Math.floor(p.x / cell)},${Math.floor(p.y / cell)},${Math.floor(p.z / cell)}`;
    for (let i = 0; i < N; i++) {
      if (cPart[i] === 'head') continue;
      const k = key(cp[i]);
      const a = grid.get(k);
      if (a) a.push(i);
      else grid.set(k, [i]);
    }
    const want = (t: string, c: string) => (t === 'sZ+' || t === 'sZ-' ? c.startsWith('arm') || c.startsWith('hand') : t === 'lZ+' || t === 'lZ-' ? c.startsWith('leg') : true);
    const nearest = (p: THREE.Vector3, t: string): number => {
      const gx = Math.floor(p.x / cell);
      const gy = Math.floor(p.y / cell);
      const gz = Math.floor(p.z / cell);
      for (let r = 1; r < 12; r++) {
        let best = -1;
        let bd = Infinity;
        for (let x = gx - r; x <= gx + r; x++)
          for (let y = gy - r; y <= gy + r; y++)
            for (let z = gz - r; z <= gz + r; z++) {
              const a = grid.get(`${x},${y},${z}`);
              if (!a) continue;
              for (const i of a) {
                if (!want(t, cPart[i])) continue;
                const d = cp[i].distanceToSquared(p);
                if (d < bd) {
                  bd = d;
                  best = i;
                }
              }
            }
        if (best >= 0) return best;
      }
      return 0;
    };
    const npos = new Float32Array(M * 3);
    const nnrm = new Float32Array(M * 3);
    const toWorldN = new THREE.Matrix3().setFromMatrix4(this.body.matrixWorld);
    const nsi = new Uint16Array(M * 4);
    const nsw = new Float32Array(M * 4);
    for (let i = 0; i < M; i++) {
      const j = nearest(out[i], oPart[i]);
      const ww = this.weightsOf(m, j);
      const w = this.unskin(m, ww.idx, ww.w, out[i].clone().applyMatrix4(this.body.matrixWorld));
      npos.set([w.x, w.y, w.z], i * 3);
      // 面の 向き: 世界 → 元の 点の 向き(F の 転置)
      const F = new THREE.Matrix3().setFromMatrix4(this.skinMatrix(m, ww.idx, ww.w));
      const nw = on[i].clone().applyMatrix3(toWorldN).normalize();
      const nb = nw.applyMatrix3(F.transpose()).normalize();
      nnrm.set([nb.x, nb.y, nb.z], i * 3);
      for (let k = 0; k < 4; k++) {
        nsi[i * 4 + k] = si.getComponent(j, k);
        nsw[i * 4 + k] = sw.getComponent(j, k);
      }
    }
    og.setAttribute('position', new THREE.BufferAttribute(npos, 3));
    og.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(nsi, 4));
    og.setAttribute('skinWeight', new THREE.BufferAttribute(nsw, 4));
    og.setAttribute('normal', new THREE.BufferAttribute(nnrm, 3));
    const mat = (om.material as THREE.MeshStandardMaterial).clone();
    // 形を 作りなおした ので でこぼこ・つやの 絵は 使わない(黒く なる)
    mat.normalMap = null;
    mat.metalnessMap = null;
    mat.roughnessMap = null;
    mat.metalness = 0;
    mat.roughness = 0.85;
    mat.side = THREE.DoubleSide;
    mat.needsUpdate = true;
    const sk = new THREE.SkinnedMesh(og, mat);
    sk.frustumCulled = false;
    sk.castShadow = MonsterRig.gearShadow;
    m.parent!.add(sk);
    sk.position.copy(m.position);
    sk.quaternion.copy(m.quaternion);
    sk.scale.copy(m.scale);
    sk.bind(m.skeleton, m.bindMatrix);
    this.bodyObj = sk;
    // キャラの 体を 骨の 近くへ 細く(頭・手 いがい)。服の 中に かくれる
    const g = this.editable(m);
    const gp = g.attributes.position as THREE.BufferAttribute;
    const bw = bones.map((b) => b.getWorldPosition(new THREE.Vector3()).applyMatrix4(toBody));
    const childOf = bones.map((b) => {
      const c = b.children.find((x) => (x as THREE.Bone).isBone);
      return c ? bones.indexOf(c as THREE.Bone) : -1;
    });
    for (let i = 0; i < N; i++) {
      const pt = cPart[i];
      if (pt === 'head' || pt === 'handL' || pt === 'handR') continue;
      const b = cTop[i];
      const a = bw[b];
      const c = childOf[b] >= 0 ? bw[childOf[b]] : a;
      const ab = c.clone().sub(a);
      const t = ab.lengthSq() > 1e-8 ? Math.min(1, Math.max(0, cp[i].clone().sub(a).dot(ab) / ab.lengthSq())) : 0;
      const proj = a.clone().add(ab.multiplyScalar(t));
      const np = proj.add(cp[i].clone().sub(proj).multiplyScalar(0.35));
      const ww = this.weightsOf(m, i);
      const u = this.unskin(m, ww.idx, ww.w, np.applyMatrix4(this.body.matrixWorld));
      gp.setXYZ(i, u.x, u.y, u.z);
    }
    gp.needsUpdate = true;
  }

  private wearHead(obj: THREE.Object3D): void {
    if (!this.model) return;
    const head = this.model.getObjectByName('Head');
    if (!head) return;
    this.bones?.resetBind();
    this.root.updateMatrixWorld(true);
    // 頭の 骨と その 先(髪・耳)の 骨
    const hb = new Set<THREE.Object3D>();
    head.traverse((o) => hb.add(o));
    // 体の 向き(+x = 前・+y = 上)で 頭の 点を 集める
    const toBody = this.body.matrixWorld.clone().invert();
    const pts: { mesh: THREE.SkinnedMesh; i: number; p: THREE.Vector3 }[] = [];
    this.model.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      if (!m.isSkinnedMesh || m === this.bodyObj) return;
      const pos = m.geometry.attributes.position;
      const si = m.geometry.attributes.skinIndex;
      const sw = m.geometry.attributes.skinWeight;
      const v = new THREE.Vector3();
      for (let i = 0; i < pos.count; i++) {
        let w = 0;
        for (let k = 0; k < 4; k++) if (hb.has(m.skeleton.bones[si.getComponent(i, k)])) w += sw.getComponent(i, k);
        if (w < 0.5) continue;
        v.fromBufferAttribute(pos, i);
        m.applyBoneTransform(i, v);
        pts.push({ mesh: m, i, p: v.clone().applyMatrix4(m.matrixWorld).applyMatrix4(toBody) });
      }
    });
    if (pts.length < 20) return;
    // 頭の 大きさ(とがった 髪・耳の はしは のぞいて 9割の はば)
    const q = (axis: 'x' | 'y' | 'z', f: number) => {
      const a = pts.map((t) => t.p[axis]).sort((x, y) => x - y);
      return a[Math.min(a.length - 1, Math.floor(a.length * f))];
    };
    const lo = new THREE.Vector3(q('x', 0.05), q('y', 0.02), q('z', 0.05));
    const hi = new THREE.Vector3(q('x', 0.95), q('y', 0.92), q('z', 0.95));
    const c = lo.clone().add(hi).multiplyScalar(0.5);
    const size = hi.clone().sub(lo);
    // かぶとの 形(企画者の Tripo の かぶとは 前 = +x。体の 前も +x なので そのまま)
    const inner = obj.clone(true);
    const box = new THREE.Box3().setFromObject(inner);
    const ms = box.getSize(new THREE.Vector3());
    const mc = box.getCenter(new THREE.Vector3());
    // かぶとの 中に 頭が 入る 大きさ(少し 大きめ)
    const k = 1.3;
    // 2026-12-01 鎖のずきん: 首や 肩まで 広がる かぶとが ある → 上の 半分(頭の 部分)の はばで 大きさを 決める
    inner.updateMatrixWorld(true);
    const topPts: THREE.Vector3[] = [];
    inner.traverse((o) => {
      const mm = o as THREE.Mesh;
      if (!mm.isMesh) return;
      const pos = mm.geometry.attributes.position;
      for (let i = 0; i < pos.count; i += 3) {
        const p = new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(mm.matrixWorld);
        if (p.y > box.max.y - ms.y * 0.5) topPts.push(p);
      }
    });
    const tb = topPts.length > 20 ? new THREE.Box3().setFromPoints(topPts) : box;
    const tsRaw = tb.getSize(new THREE.Vector3());
    // 上の 半分が 全体と あまり かわらない かぶと(目出し帽 など)は 全体で(今までと 同じ)
    const narrow = tsRaw.x / ms.x < 0.8 || tsRaw.z / ms.z < 0.8;
    const ts = narrow ? tsRaw : ms;
    const sx = (size.x * k) / ts.x;
    const sz = (size.z * k) / ts.z;
    // 上下は 左右・前後と 同じ 倍(形を くずさない)
    const sy = narrow ? (sx + sz) / 2 : (size.y * k) / ms.y;
    const sAvg = (sx + sy + sz) / 3;
    const clampS = (s: number) => Math.min(sAvg * 1.2, Math.max(sAvg * 0.85, s));
    // 金属っぽさが 強いと 暗く 見える → 弱める
    inner.traverse((o) => {
      const mm = o as THREE.Mesh;
      const mat = mm.isMesh ? (mm.material as THREE.MeshStandardMaterial) : null;
      if (mat && 'metalness' in mat && mat.metalness > 0.35) {
        mm.material = mat.clone();
        (mm.material as THREE.MeshStandardMaterial).metalness = 0.35;
      }
    });
    inner.position.copy(mc).multiplyScalar(-1);
    const fit = new THREE.Group();
    fit.add(inner);
    fit.scale.set(clampS(sx), clampS(sy), clampS(sz));
    const holder = new THREE.Group();
    holder.add(fit);
    // かぶとの てっぺんを 頭の てっぺんより 少し 上に(マスクの 首の 部分は 下に 出る)
    holder.position.set(c.x, hi.y + size.y * (0.1 - this.headDrop) - (ms.y * clampS(sy)) / 2, c.z);
    const maskBottom = holder.position.y - (ms.y * clampS(sy)) / 2;
    this.body.add(holder);
    holder.updateMatrixWorld(true);
    head.attach(holder);
    holder.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) m.castShadow = MonsterRig.gearShadow;
    });
    this.headObj = holder;
    // かぶとの 中(だ円)から はみ出る 点を 中へ(元の 形は 取って おく)。
    // 頭の 骨の 点 ＋ かぶとの 高さに ある 髪(首の 骨に ついて いる 長い 髪も)。押しこんだ 点は 頭の 骨だけで 動く ように する
    const R = new THREE.Vector3((ms.x * clampS(sx)) / 2, (ms.y * clampS(sy)) / 2, (ms.z * clampS(sz)) / 2).multiplyScalar(0.86);
    const hc = c.clone().add(new THREE.Vector3(0, -size.y * 0.1, 0));
    const saved = new Set<THREE.SkinnedMesh>();
    this.headPushed = 0;
    const bottom = hc.y - R.y * 0.97;
    // 頭の しん: 頭の 大きさの 半分くらい(かぶとの 中に かならず 入る)
    // てっぺんは マスクが へこんで いる ので 上下は 低く・少し 下に
    const Rc = new THREE.Vector3(size.x * 0.27, size.y * 0.14, size.z * 0.27);
    const headW = (m: THREE.SkinnedMesh, i: number) => {
      const si = m.geometry.attributes.skinIndex;
      const sw = m.geometry.attributes.skinWeight;
      let w = 0;
      for (let k = 0; k < 4; k++) if (hb.has(m.skeleton.bones[si.getComponent(i, k)])) w += sw.getComponent(i, k);
      return w;
    };
    this.model.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      if (!m.isSkinnedMesh || m === this.bodyObj) return;
      const hi = m.skeleton.bones.indexOf(head as THREE.Bone);
      if (hi < 0) return;
      const pos0 = m.geometry.attributes.position;
      const v = new THREE.Vector3();
      for (let i = 0; i < pos0.count; i++) {
        v.fromBufferAttribute(m.geometry.attributes.position, i);
        const w = v.clone();
        m.applyBoneTransform(i, w);
        w.applyMatrix4(m.matrixWorld);
        const p = w.clone().applyMatrix4(toBody);
        // 2026-12-05 企画者「目出し帽 首もと 補正」: 首まで おおう かぶとは 首より 下へ 出る 後ろ髪も 中へ(体の 点は さわらない)
        if (p.y < bottom && (!this.headLining || p.y < bottom - size.y * 1.0 || headW(m, i) < 0.3)) continue;
        const d = new THREE.Vector3((p.x - hc.x) / R.x, (p.y - hc.y) / R.y, (p.z - hc.z) / R.z);
        const len = d.length();
        // 頭の しん(かぶとより ずっと 小さい)より 外の 点を しんの 中へ。遠すぎる(腕 など)は さわらない
        const dc = new THREE.Vector3((p.x - hc.x) / Rc.x, (p.y - hc.y) / Rc.y, (p.z - hc.z) / Rc.z).length();
        if (dc <= 1 || len > 5) continue;
        if (!saved.has(m)) {
          saved.add(m);
          this.editable(m);
        }
        const attr = m.geometry.attributes.position as THREE.BufferAttribute;
        const np = hc.clone().add(p.clone().sub(hc).multiplyScalar(0.95 / dc));
        const u = this.unskin(m, [hi, 0, 0, 0], [1, 0, 0, 0], np.applyMatrix4(this.body.matrixWorld));
        attr.setXYZ(i, u.x, u.y, u.z);
        this.headPushed++;
        // 頭の 骨だけで 動く
        const si = m.geometry.attributes.skinIndex as THREE.BufferAttribute;
        const sw = m.geometry.attributes.skinWeight as THREE.BufferAttribute;
        si.setXYZW(i, hi, 0, 0, 0);
        sw.setXYZW(i, 1, 0, 0, 0);
        si.needsUpdate = true;
        sw.needsUpdate = true;
      }
    });
    for (const m of saved) (m.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    // 2026-12-05 企画者「穴から 中が 見えちゃうのよくない」: 首まで おおう かぶと(目出し帽 など)の 中に 黒い 裏地。
    // 目・口の 穴と 首もとの すきまから 見えるのは 黒だけ
    if (this.headLining) {
      const dark = new THREE.MeshBasicMaterial({ color: 0x0b0910 });
      const lining = new THREE.Group();
      const ball = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), dark);
      ball.scale.copy(R).multiplyScalar(0.84);
      ball.position.copy(hc);
      lining.add(ball);
      // 首もと: かぶとの 下の はしから 頭の まん中まで
      const nh = hc.y - maskBottom;
      if (nh > 0) {
        const neck = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 18, 1, true), dark);
        neck.scale.set(R.x * 0.72, nh, R.z * 0.72);
        neck.position.set(hc.x, maskBottom + nh / 2 + size.y * 0.04, hc.z);
        lining.add(neck);
      }
      this.body.add(lining);
      lining.updateMatrixWorld(true);
      head.attach(lining);
      holder.userData.lining = lining;
    }
  }

  setWeapon(obj: THREE.Object3D | null, len = 1.1, thin = 1, bow = false, staff = false): void {
    this.weaponSrc = obj ? { obj, len, thin, bow, staff } : null;
    this.weapon?.removeFromParent();
    this.weapon = null;
    if (this.bones) this.bones.sword = !!obj && !bow && !staff;
    if (!obj || !this.model) return;
    if (bow) return this.holdBow(obj, len);
    if (staff) return this.holdStaff(obj, len);
    const hand = this.model.getObjectByName('R_Hand');
    if (!hand) return;
    this.bones?.resetBind();
    this.root.updateMatrixWorld(true);
    // 武器の 長い 向き(いちばん はなれた 2点)
    const inner = obj.clone(true);
    inner.updateMatrixWorld(true);
    const pts: THREE.Vector3[] = [];
    inner.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const pos = m.geometry.attributes.position;
      for (let i = 0; i < pos.count; i += 5) pts.push(new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld));
    });
    if (pts.length < 2) return;
    const c = pts.reduce((a, b) => a.add(b), new THREE.Vector3()).multiplyScalar(1 / pts.length);
    let a = pts[0];
    for (const p of pts) if (p.distanceTo(c) > a.distanceTo(c)) a = p;
    let b = pts[0];
    for (const p of pts) if (p.distanceTo(a) > b.distanceTo(a)) b = p;
    const tip = a.y >= b.y ? a : b;
    const end = tip === a ? b : a;
    const L = tip.distanceTo(end);
    const grip = end.clone().lerp(tip, 0.12);
    const axis = tip.clone().sub(end).normalize();
    // 持つ ところを 原点・刃を +y に
    const fix = new THREE.Group();
    inner.position.sub(grip);
    fix.add(inner);
    fix.quaternion.setFromUnitVectors(axis, new THREE.Vector3(0, 1, 0));
    // 太さ(刃の 向き いがい)を 変える 時は あいだに 1つ はさむ
    const mid = new THREE.Group();
    mid.scale.set(thin, 1, thin);
    mid.add(fix);
    const holder = new THREE.Group();
    holder.add(mid);
    holder.scale.setScalar(len / L);
    // 体の 前へ 少し 下向き(体の 中の 向き → 世界)
    const bq = this.body.getWorldQuaternion(new THREE.Quaternion());
    const dir = new THREE.Vector3(1, -0.35, 0.15).normalize().applyQuaternion(bq);
    holder.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    holder.position.copy(hand.getWorldPosition(new THREE.Vector3()));
    holder.traverse((o) => ((o as THREE.Mesh).castShadow = MonsterRig.gearShadow));
    this.root.parent?.add(holder);
    holder.updateMatrixWorld(true);
    hand.attach(holder);
    this.weapon = holder;
    this.weaponQ = holder.quaternion.clone();
  }

  /**
   * 杖を 右手に たてに 持つ(2026-12-01 企画者の Tripo の 杖)。いちばん 長い 向きを たてに・太い 方(飾り)を 上・下から 3割の ところを 持つ。
   * 少し 前へ かたむける。len = 杖の 長さ(世界)
   */
  private holdStaff(obj: THREE.Object3D, len: number): void {
    const hand = this.model!.getObjectByName('R_Hand');
    if (!hand) return;
    this.bones?.resetBind();
    this.root.updateMatrixWorld(true);
    const inner = obj.clone(true);
    inner.updateMatrixWorld(true);
    const pts: THREE.Vector3[] = [];
    inner.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const pos = m.geometry.attributes.position;
      for (let i = 0; i < pos.count; i += 3) pts.push(new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld));
    });
    if (pts.length < 2) return;
    const c = pts.reduce((a, b) => a.add(b), new THREE.Vector3()).multiplyScalar(1 / pts.length);
    let a = pts[0];
    for (const p of pts) if (p.distanceTo(c) > a.distanceTo(c)) a = p;
    let b = pts[0];
    for (const p of pts) if (p.distanceTo(a) > b.distanceTo(a)) b = p;
    // 飾りの ある 方(重い 方 = 重心に 近い はし)を 上
    const top = a.distanceTo(c) < b.distanceTo(c) ? a : b;
    const bot = top === a ? b : a;
    const L = top.distanceTo(bot);
    const up = top.clone().sub(bot).normalize();
    const grip = bot.clone().lerp(top, 0.32);
    const fix = new THREE.Group();
    inner.position.sub(grip);
    fix.add(inner);
    fix.quaternion.setFromUnitVectors(up, new THREE.Vector3(0, 1, 0));
    const tilt = new THREE.Group();
    tilt.add(fix);
    // 少し 前へ かたむける
    tilt.rotation.z = -0.18;
    const holder = new THREE.Group();
    holder.add(tilt);
    holder.scale.setScalar(len / L);
    holder.quaternion.copy(this.body.getWorldQuaternion(new THREE.Quaternion()));
    holder.position.copy(hand.getWorldPosition(new THREE.Vector3()));
    holder.traverse((o) => ((o as THREE.Mesh).castShadow = MonsterRig.gearShadow));
    this.root.parent?.add(holder);
    holder.updateMatrixWorld(true);
    hand.attach(holder);
    this.weapon = holder;
    this.weaponQ = null;
  }

  /**
   * 弓を 左手に 持つ(2026-12-01 企画者の Tripo の 弓)。弓の いちばん 長い 向きを たてに・まん中を 持つ。
   * 弦と 反対(弓の ふくらみ)を 体の 前へ。len = 弓の 長さ(世界)
   */
  private holdBow(obj: THREE.Object3D, len: number): void {
    const hand = this.model!.getObjectByName('L_Hand');
    if (!hand) return;
    this.bones?.resetBind();
    this.root.updateMatrixWorld(true);
    const inner = obj.clone(true);
    inner.updateMatrixWorld(true);
    const pts: THREE.Vector3[] = [];
    inner.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const pos = m.geometry.attributes.position;
      for (let i = 0; i < pos.count; i += 3) pts.push(new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld));
    });
    if (pts.length < 2) return;
    const c = pts.reduce((a, b) => a.add(b), new THREE.Vector3()).multiplyScalar(1 / pts.length);
    let a = pts[0];
    for (const p of pts) if (p.distanceTo(c) > a.distanceTo(c)) a = p;
    let b = pts[0];
    for (const p of pts) if (p.distanceTo(a) > b.distanceTo(a)) b = p;
    const L = a.distanceTo(b);
    const up = a.clone().sub(b).normalize();
    const mid = a.clone().add(b).multiplyScalar(0.5);
    // ふくらみ(持ち手)の 向き: 弦(はしと はしを むすぶ 線)から 重心への 向き
    const front = c.clone().sub(mid);
    front.sub(up.clone().multiplyScalar(front.dot(up)));
    if (front.lengthSq() < 1e-8) front.set(up.y, -up.x, 0);
    front.normalize();
    // 持つ ところ = 弦の まん中から ふくらみ側へ(持ち手)
    let far = 0;
    for (const p of pts) far = Math.max(far, p.clone().sub(mid).dot(front));
    const grip = mid.clone().add(front.clone().multiplyScalar(far * 0.85));
    const side = new THREE.Vector3().crossVectors(front, up).normalize();
    const src = new THREE.Matrix4().makeBasis(front, up, side);
    const fix = new THREE.Group();
    inner.position.sub(grip);
    fix.add(inner);
    fix.quaternion.setFromRotationMatrix(src.clone().invert());
    const holder = new THREE.Group();
    holder.add(fix);
    holder.scale.setScalar(len / L);
    // 体の 前(+x)へ ふくらみ・たて
    holder.quaternion.copy(this.body.getWorldQuaternion(new THREE.Quaternion()));
    holder.position.copy(hand.getWorldPosition(new THREE.Vector3()));
    holder.traverse((o) => ((o as THREE.Mesh).castShadow = MonsterRig.gearShadow));
    this.root.parent?.add(holder);
    holder.updateMatrixWorld(true);
    hand.attach(holder);
    this.weapon = holder;
    this.weaponQ = null;
  }

  /**
   * 拳闘士の グローブ(3D が まだ ない 間の 仮の 形。2026-11-28 企画者「武器 変わっても 何が 変わってるか 分からない」)。
   * 両手に 武器の 色の 玉。スパイク = トゲ・ブルドッグ = 大きい 鉄・キング = 金に 光る【仮】
   */
  private gloveObjs: THREE.Object3D[] = [];
  private gloveKey = '';
  private gloveSrc: THREE.Object3D | null = null;
  /** グローブの 中に かくす ため 小さく した 手の 点(元の 場所) */
  private handSaved: { mesh: THREE.SkinnedMesh; orig: [number, number, number, number][] }[] = [];
  /**
   * グローブの 3D(企画者の Tripo。右手 1つ・こぶしが 上 +y・手首の 口が 下)を 両手に。左手は 左右 反対。
   * 2026-12-01 企画者「左手 指が 肘の 方に」→ 上下が 反対だった。こぶしを 腕の 先へ。
   * 手首(下から 3割)を 手の 骨に・こぶしを 腕の 先の 向きへ・こぶしの 前(+z)を 体の 前へ
   */
  private wearGloves(obj: THREE.Object3D): void {
    this.bones?.resetBind();
    this.root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(obj);
    const size = box.getSize(new THREE.Vector3());
    const gc = box.getCenter(new THREE.Vector3());
    // 体の まん中(手の 甲を 外へ 向ける ため)
    const mid = (this.model!.getObjectByName('Spine01') ?? this.body).getWorldPosition(new THREE.Vector3());
    let mesh: THREE.SkinnedMesh | null = null;
    this.model!.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      // 着て いる 服(bodyObj)は キャラの 体では ない
      if (m.isSkinnedMesh && m !== this.bodyObj && (!mesh || m.geometry.attributes.position.count > mesh.geometry.attributes.position.count)) mesh = m;
    });
    for (const side of ['R_Hand', 'L_Hand']) {
      const hand = this.model!.getObjectByName(side);
      if (!hand) continue;
      const hp = hand.getWorldPosition(new THREE.Vector3());
      // キャラの 手(こぶし)の 点を 集めて、まん中と 大きさを 出す(グローブで 手を すっぽり つつむ)
      const hb = new Set<THREE.Object3D>();
      hand.traverse((o) => hb.add(o));
      const pts: THREE.Vector3[] = [];
      const m = mesh as THREE.SkinnedMesh | null;
      if (m) {
        // 体の 装備で 形を 変えた あとでも 元の 手の 形で 測る(鎧を 着ると グローブが 大きく なりすぎた。2026-12-02)
        const orig = this.headSaved.find((h) => h.mesh === m)?.geom;
        const cur = m.geometry;
        if (orig) m.geometry = orig;
        const pos = m.geometry.attributes.position;
        const si = m.geometry.attributes.skinIndex;
        const sw = m.geometry.attributes.skinWeight;
        const v = new THREE.Vector3();
        for (let i = 0; i < pos.count; i += 2) {
          let w = 0;
          for (let k = 0; k < 4; k++) if (hb.has(m.skeleton.bones[si.getComponent(i, k)])) w += sw.getComponent(i, k);
          if (w < 0.6) continue;
          v.fromBufferAttribute(pos, i);
          m.applyBoneTransform(i, v);
          pts.push(v.clone().applyMatrix4(m.matrixWorld));
        }
        m.geometry = cur;
      }
      const hc = pts.length > 10 ? pts.reduce((a, b) => a.add(b), new THREE.Vector3()).multiplyScalar(1 / pts.length) : hp.clone().add(new THREE.Vector3(0, -0.1, 0));
      let ext = 0;
      for (const p of pts) ext = Math.max(ext, p.distanceTo(hc));
      if (!ext) ext = 0.15;
      // キャラの 手(こぶし)を まん中へ 小さく して グローブの 中に かくす(はずすと 元に もどす)
      if (m && pts.length > 10) {
        const g = this.editable(m);
        const attr = g.attributes.position as THREE.BufferAttribute;
        const si = g.attributes.skinIndex;
        const sw = g.attributes.skinWeight;
        const orig: [number, number, number, number][] = [];
        const v = new THREE.Vector3();
        for (let i = 0; i < attr.count; i++) {
          let w = 0;
          for (let k = 0; k < 4; k++) if (hb.has(m.skeleton.bones[si.getComponent(i, k)])) w += sw.getComponent(i, k);
          // 2026-12-01 企画者「紫が はみ出てる」→ 少しでも 手に つく 点は ぜんぶ・もっと 小さく
          if (w < 0.4) continue;
          v.fromBufferAttribute(attr, i);
          const wp = v.clone();
          m.applyBoneTransform(i, wp);
          wp.applyMatrix4(m.matrixWorld);
          if (wp.distanceTo(hc) > ext * 1.4) continue;
          orig.push([i, v.x, v.y, v.z]);
          // 2026-12-01 企画者「紫 見えない ように」→ ほぼ 点に まで 小さく(グローブの まん中に しまう)
          const np = hp.clone().add(wp.sub(hp).multiplyScalar(0.03));
          const ww = this.weightsOf(m, i);
          const u = this.unskin(m, ww.idx, ww.w, np);
          attr.setXYZ(i, u.x, u.y, u.z);
        }
        attr.needsUpdate = true;
        this.handSaved.push({ mesh: m, orig });
      }
      // こぶしの 向き = 腕の 向き(ひじ → 手首)。キャラの こぶしも 腕の 先に ある
      const arm = this.model!.getObjectByName(side === 'R_Hand' ? 'R_Forearm' : 'L_Forearm');
      const dir = arm ? hp.clone().sub(arm.getWorldPosition(new THREE.Vector3())) : new THREE.Vector3(0, -1, 0);
      if (dir.lengthSq() < 1e-8) dir.set(0, -1, 0);
      dir.normalize();
      const inner = obj.clone(true);
      // 金属っぽさが 強いと 暗く 見える(金の こて など)→ 弱める
      inner.traverse((o) => {
        const mm = o as THREE.Mesh;
        const mat = mm.isMesh ? (mm.material as THREE.MeshStandardMaterial) : null;
        if (mat && 'metalness' in mat && mat.metalness > 0.35) {
          mm.material = mat.clone();
          (mm.material as THREE.MeshStandardMaterial).metalness = 0.35;
        }
      });
      // グローブの まん中を 原点に
      inner.position.copy(gc).multiplyScalar(-1);
      const fix = new THREE.Group();
      fix.add(inner);
      // 2026-12-01 企画者「指が 外に 向いてる。左右の グローブ 逆」→ 企画者の グローブは 左手 だった。右手の 方を 左右 反対に
      if (side === 'R_Hand') fix.scale.x = -1;
      const holder = new THREE.Group();
      holder.add(fix);
      // 手を すっぽり つつむ 大きさ(グローブの 長い 方 = 手の 大きさの 2.4倍)
      // GRIT など 手が 大きい キャラは 手の 大きさで もう 大きい ので gloveScale は 使わない(大きすぎた。2026-12-01)
      holder.scale.setScalar((ext * 2.3) / Math.max(size.x, size.y, size.z));
      // 2026-12-01 企画者「親指が 下に なってる」→ キャラの もとの こぶしと 同じ 形に:
      // こぶしの 先(+y)= 体の 前・手のひら(+z)= 体の 内がわ・親指 = 上
      const bq = this.body.getWorldQuaternion(new THREE.Quaternion());
      const fwdW = new THREE.Vector3(1, 0, 0).applyQuaternion(bq);
      const inward = mid.clone().sub(hc);
      inward.sub(fwdW.clone().multiplyScalar(inward.dot(fwdW)));
      inward.y = 0;
      if (inward.lengthSq() < 1e-8) inward.set(0, 0, 1);
      inward.normalize();
      // 指を にぎった 側(-z)を 体の 内がわへ
      // 2026-12-01 企画者「指が 外側。グローブを 入れる 穴が 外に 出ちゃってる。垂直に つけて」
      // → こぶしの 先を 腕の 先(真下)・指を にぎった 側(+z)を 体の 内がわ
      const zAxis = inward.clone();
      const yAxis = dir.clone();
      yAxis.sub(zAxis.clone().multiplyScalar(yAxis.dot(zAxis))).normalize();
      const xAxis = new THREE.Vector3().crossVectors(yAxis, zAxis).normalize();
      const q1 = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis));
      holder.quaternion.copy(q1);
      holder.position.copy(hc);
      holder.traverse((o) => ((o as THREE.Mesh).castShadow = MonsterRig.gearShadow));
      this.root.parent?.add(holder);
      holder.updateMatrixWorld(true);
      hand.attach(holder);
      this.gloveObjs.push(holder);
    }
  }

  /** 手(と 武器の 先)の 場所。both = 両手 */
  handPositions(both: boolean): THREE.Vector3[] {
    const out: THREE.Vector3[] = [];
    if (!this.model) return out;
    for (const n of both ? ['R_Hand', 'L_Hand'] : ['R_Hand']) {
      const h = this.model.getObjectByName(n);
      if (h) out.push(h.getWorldPosition(new THREE.Vector3()));
    }
    if (!both && this.weapon) {
      // 剣は 刃の まん中 あたりにも
      const tip = new THREE.Vector3(0, 0.5, 0);
      this.weapon.localToWorld(tip);
      out.push(tip);
    }
    return out;
  }

  /** グローブの 大きさ(GRIT は 大きい 拳。2026-11-30 企画者) */
  gloveScale = 1;
  setGloves(name: string, obj: THREE.Object3D | null = null): void {
    const key = name + (obj ? ':3d' : '');
    if (key === this.gloveKey && obj === this.gloveSrc) return;
    this.gloveKey = key;
    this.gloveSrc = obj;
    for (const o of this.gloveObjs) o.removeFromParent();
    this.gloveObjs = [];
    // 小さく した 手を 元に もどす
    for (const h of this.handSaved) {
      const attr = h.mesh.geometry.attributes.position as THREE.BufferAttribute;
      for (const [i, x, y, z] of h.orig) attr.setXYZ(i, x, y, z);
      attr.needsUpdate = true;
    }
    this.handSaved = [];
    if (!name || !this.model) return;
    if (obj) return this.wearGloves(obj);
    const LOOK: Record<string, { c: number; r: number; glow: number; spike?: boolean; metal?: number; spikeC?: number }> = {
      レザーグローブ: { c: 0x8a5a3a, r: 1, glow: 0 },
      スパイクナックル: { c: 0x3a3440, r: 1.05, glow: 0.15, spike: true, metal: 0.5 },
      ボクサーラップ: { c: 0x9aff5a, r: 0.9, glow: 0.35 },
      ブルドッグガントレット: { c: 0x9a9aaa, r: 1.5, glow: 0.05, metal: 0.7 },
      キングフィスト: { c: 0xffc83a, r: 1.15, glow: 0.6, metal: 0.6 },
      爆炎ナックル: { c: 0xff5a1a, r: 1.25, glow: 1.0, spike: true, metal: 0.4, spikeC: 0xffd23a },
      冥王の拳: { c: 0x3a1060, r: 1.25, glow: 0.9, spike: true, metal: 0.5, spikeC: 0xb06aff },
    };
    const lk = LOOK[name];
    if (!lk) return;
    this.bones?.resetBind();
    this.root.updateMatrixWorld(true);
    const R = 0.19 * lk.r * this.gloveScale;
    for (const side of ['R_Hand', 'L_Hand']) {
      const hand = this.model.getObjectByName(side);
      if (!hand) continue;
      const g = new THREE.Group();
      const mat = new THREE.MeshStandardMaterial({ color: lk.c, roughness: 0.5, metalness: lk.metal ?? 0, emissive: lk.c, emissiveIntensity: lk.glow });
      const ball = new THREE.Mesh(new THREE.SphereGeometry(R, 14, 10), mat);
      ball.castShadow = true;
      g.add(ball);
      // 手首の ふち(黒)
      const cuff = new THREE.Mesh(new THREE.TorusGeometry(R * 0.75, R * 0.18, 6, 14), new THREE.MeshStandardMaterial({ color: 0x1a1420, roughness: 0.8 }));
      cuff.rotation.x = Math.PI / 2;
      cuff.position.y = R * 0.6;
      g.add(cuff);
      if (lk.spike) {
        const sc = lk.spikeC ?? 0xff4a4a;
        const sm = new THREE.MeshStandardMaterial({ color: sc, roughness: 0.4, metalness: 0.4, emissive: sc, emissiveIntensity: lk.spikeC ? 0.9 : 0.4 });
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          const sp = new THREE.Mesh(new THREE.ConeGeometry(R * 0.25, R * 0.7, 6), sm);
          const n = new THREE.Vector3(Math.cos(a), -0.3, Math.sin(a)).normalize();
          sp.position.copy(n.clone().multiplyScalar(R));
          sp.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), n);
          g.add(sp);
        }
      }
      g.position.copy(hand.getWorldPosition(new THREE.Vector3()));
      this.root.parent?.add(g);
      g.updateMatrixWorld(true);
      hand.attach(g);
      this.gloveObjs.push(g);
    }
  }

  /** 冒険の 装備の 3D(2026-11-26)。key が 変わった 時だけ 作り直す */
  private gearObjs: THREE.Object3D[] = [];
  private gearKey = '';
  private modelFile = '';
  /** 今の モデルの ファイル(装備の 付く 場所を 種族ごとに 決めるため) */
  setModelFile(file: string): void {
    this.modelFile = file.split('/').pop()?.replace(/\.glb$/, '') ?? '';
    this.gearKey = '';
  }
  /**
   * 装備を 体に 付ける。付く 場所は 種族ごとの 表(GEAR_FIT。体の 形が ちがうため)。表に ない モデルは 体の 大きさから だいたいで。
   * gear: 場所ごとの [ランクの 色, ランクの 番号(D=0〜S=4)]。モデルが まだ ない 時は 何もしない
   */
  setGear(gear: Partial<Record<'head' | 'armor' | 'charm', [number, number]>>): void {
    const key = JSON.stringify(gear) + this.modelFile;
    if (!this.model || key === this.gearKey) return;
    this.gearKey = key;
    for (const o of this.gearObjs) o.removeFromParent();
    this.gearObjs = [];
    const fit = GEAR_FIT[this.modelFile] ?? this.guessFit();
    const add = (o: THREE.Object3D, p: ArrayLike<unknown>) => {
      o.position.set(Number(p[0]), Number(p[1]), Number(p[2]));
      o.traverse((c) => ((c as THREE.Mesh).castShadow = true));
      this.body.add(o);
      this.gearObjs.push(o);
    };
    if (gear.head) add(helmetMesh(fit.head[3], gear.head[0], gear.head[1]), fit.head);
    if (gear.armor) add(armorMesh(fit.armor[3], fit.armor[4], gear.armor[0], gear.armor[1], fit.armor[5] ?? 'chest'), fit.armor);
    if (gear.charm) add(charmMesh(fit.charm[3], gear.charm[0], gear.charm[1]), fit.charm);
  }
  private guessFit(): GearFit {
    const box = new THREE.Box3();
    this.model!.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) box.expandByObject(o);
    });
    this.body.updateMatrixWorld(true);
    const inv = this.body.matrixWorld.clone().invert();
    box.applyMatrix4(inv);
    const c = box.getCenter(new THREE.Vector3());
    const sz = box.getSize(new THREE.Vector3());
    const h = sz.y;
    return {
      head: [c.x + sz.x * 0.15, box.max.y - h * 0.22, c.z, h * 0.2],
      armor: [c.x, h * 0.45, c.z, Math.min(sz.x, sz.z) * 0.4, h * 0.2],
      charm: [c.x, h * 0.35, box.max.z, h * 0.15],
    };
  }

  /** ばね(目標へ行きすぎて、ぷるんと戻る)。[今の値, 速さ] */
  private spr: Record<string, [number, number]> = { sx: [1, 0], sy: [1, 0], rz: [0, 0], rx: [0, 0], lift: [0, 0] };
  private spring(key: string, target: number, dt: number, stiff = 260, damp = 14): number {
    const s = this.spr[key];
    // 大きな時間でも暴れないように、細かく分けて計算する
    const n = Math.max(1, Math.ceil(dt / (1 / 120)));
    const h = dt / n;
    for (let i = 0; i < n; i++) {
      s[1] += (target - s[0]) * stiff * h;
      s[1] *= Math.exp(-damp * h);
      s[0] += s[1] * h;
    }
    return s[0];
  }

  update(f: AnimeMon, dt: number): void {
    const now = performance.now() / 1000;
    const a = f.act;
    this.root.position.set(f.x, f.y, f.z);
    this.root.rotation.y = -f.face;
    const b = this.body;
    let sx = 1;
    let sy = 1;
    let rotZ = 0;
    let rotX = 0;
    let rotY = 0;
    let lift = 0;
    let arm = 0;
    let legSwing = 0;
    let direct = false;
    this.eyes.visible = !this.model && a.k !== 'ko';
    this.xEyes.visible = !this.model && a.k === 'ko';
    // 進む向き(体の前・横)で、体をかたむける
    const fwd = f.vx * Math.cos(f.face) + f.vz * Math.sin(f.face);
    const side = -f.vx * Math.sin(f.face) + f.vz * Math.cos(f.face);
    const mp = monMovePose(f);
    this.monFwd = 0;
    if (mp) {
      // 新しい5体の 通常攻撃: ためで 体を引き、とびこんで 打つ(体ぜんたいで 大きく見せる。2026-11-05)
      const { up, hit } = mp;
      const sgn = mp.move === 'clawL' ? -1 : 1;
      // 動きは 短いので ばねを通さず そのまま(おくれて 小さく見えないように)
      direct = true;
      if (mp.move === 'clawR' || mp.move === 'clawL') {
        // 前足で ひっかく: 体を起こして 前足を上げ → ななめに 振りおろす
        rotZ = 0.5 * up - 0.25 * hit;
        lift = 0.25 * up;
        rotY = sgn * (-0.45 * up + 0.4 * hit);
        rotX = sgn * 0.15 * up;
        this.monFwd = -0.15 * up + 0.45 * hit;
      } else if (mp.move === 'bite') {
        // かみつく: 頭を引いて → 前へ のびて かむ
        rotZ = 0.25 * up - 0.3 * hit;
        lift = 0.06 * up;
        this.monFwd = -0.3 * up + 0.7 * hit;
      } else if (mp.move === 'head') {
        // 頭突き: 頭を下げて 体を引き → 体ごと ぶつかる
        rotZ = -0.2 * up - 0.35 * hit;
        lift = -0.05 * up + 0.08 * hit;
        this.monFwd = -0.45 * up + 0.8 * hit;
      } else if (mp.move === 'shoulder') {
        // 体当たり(肩): 体を 横へ ひねって → 肩から ぶつかる
        rotY = -0.9 * up + 0.35 * hit;
        rotX = 0.25 * hit;
        this.monFwd = -0.25 * up + 0.7 * hit;
      } else if (mp.move === 'shell' || mp.move === 'tail') {
        // 甲羅・しっぽ: その場で ぐるっと 1回まわる(甲羅を ぶつける・しっぽで はらう)
        rotY = -Math.PI * 2 * mp.spin;
        lift = mp.move === 'shell' ? -0.05 * (up + hit) : 0;
        rotZ = mp.move === 'shell' ? -0.06 * hit : 0;
        this.monFwd = 0.25 * hit;
      } else if (mp.move === 'zap') {
        // 電気: 体を ためて → 口を前へ つきだす
        rotZ = 0.3 * up - 0.15 * hit;
        sy = 1 - 0.08 * up;
        rotY = Math.sin(now * 70) * 0.06 * up;
        this.monFwd = -0.2 * up + 0.35 * hit;
      }
      // 回る技(しっぽ・甲羅 以外の 動きでも)
      if (mp.spin > 0 && mp.move !== 'shell' && mp.move !== 'tail') rotY += -Math.PI * 2 * mp.spin;
      // ためた強い1発・ダッシュ攻撃: ためる間 ぶるぶる ふるえ、とびこみは 大きく
      if (a.k === 'tech' && a.sp) {
        if (!a.fired) rotY += Math.sin(now * 55) * (a.full ? 0.08 : 0.045);
        this.monFwd *= 1.4;
        rotZ *= 1.2;
      }
    } else if (a.k === 'tech') {
      const tech = getTech(a.id);
      const w = Math.min(1, a.t / a.windup);
      if (!a.fired) {
        // ため: 体をちぢめて、うしろへ引く(ビームは ふるえる)
        sy = 1 - w * 0.22;
        sx = 1 + w * 0.15;
        rotZ = w * 0.35;
        arm = w * 1.2;
        if (tech.kind === 'beam' || a.sp) b.position.x = Math.sin(now * 70) * (a.full ? 0.05 : 0.025) * w;
        // 突進・回転のため: ぐっと しゃがむ(企画者のモデルは形をくずさず、体ごと下げる)
        // 地面なぐりのため: 振り上げて少し反り、さいごに前へ振り下ろす
        if (tech.kind === 'pillar' || tech.kind === 'field') {
          rotZ = w < 0.75 ? 0.25 * (w / 0.75) : 0.25 - 0.75 * ((w - 0.75) / 0.25);
          sy = 1;
          sx = 1;
          arm = 0;
        }
        // ほえるため: 大きく息を吸って ふくらみ、少し反る
        if (tech.kind === 'debuff') {
          sy = 1 + w * 0.12;
          sx = 1 + w * 0.08;
          rotZ = w * 0.2;
          arm = w * 0.8;
        }
        if (this.model && (tech.kind === 'rush' || tech.kind === 'spin')) {
          lift = -0.12 * w;
          rotZ = tech.kind === 'spin' ? w * 0.6 : rotZ;
        }
      } else {
        const k = a.t - a.windup;
        if (tech.kind === 'shot' || tech.kind === 'beam') {
          // 撃つ: ぐっと前へのびて、反動でうしろへ
          const p = Math.max(0, 1 - k / 0.18);
          sx = 1 + 0.3 * p;
          sy = 1 - 0.15 * p;
          rotZ = -0.45 * p + (k > 0.18 && k < 0.4 ? 0.2 : 0) - (tech.kind === 'beam' && k < tech.duration ? 0.25 : 0);
          arm = -0.6;
        } else if (tech.kind === 'rush' || a.sp) {
          rotZ = -0.6;
          sx = 1.2;
          sy = 0.85;
          legSwing = Math.sin(now * 34) * 1.0;
        } else if (tech.kind === 'quake') {
          // 踏みつけ: 小さく跳ねて、ドスンとつぶれる
          if (f.y > 0) {
            sy = 1.18;
            sx = 0.9;
          } else {
            sy = 0.62;
            sx = 1.32;
          }
          arm = 1.2;
        } else if (tech.kind === 'drop' && tech.strength !== '中' && f.y > 0) {
          // 強い落下(バンクブレイカーなど): 回らずに、のぼる間は両こぶしを構え、落ちる時は体を前へかたむけて こぶしから急降下
          rotZ = f.vy > 0 ? 0.25 : -0.7;
          sx = f.vy > 0 ? 0.95 : 1.1;
          sy = f.vy > 0 ? 1.08 : 0.95;
        } else if (tech.kind === 'drop') {
          // 落下: 高く跳んで回り(体を丸める)、落ちてつぶれる
          if (f.y > 0) {
            rotZ = -k * 9;
            direct = true;
          } else {
            sy = 0.6;
            sx = 1.35;
          }
        } else if (tech.kind === 'spin') {
          // 回転: 丸くなって転がる
          if (!a.hit) {
            rotZ = -k * 22;
            direct = true;
            sy = 0.85;
            sx = 0.95;
          }
        } else if (tech.kind === 'jab' && f.jab.whip && !this.bones) {
          // ツルのムチ(MOFU。腕のないモデル): ツルを振るたびに 体を小さく前へ しならせる
          const p = Math.min(1, Math.max(0, 1 - (a.next - a.t) / Math.max(0.05, tech.duration)));
          const snap = a.n > 0 ? Math.sin(p * Math.PI) : 0;
          rotZ = -0.22 * snap;
          sx = 1 + 0.06 * snap;
          sy = 1 - 0.05 * snap;
          rotY = (a.n % 2 ? 1 : -1) * 0.15 * snap;
        } else if (tech.kind === 'jab' || (tech.kind === 'combo' && this.bones)) {
          // パンチ(通常攻撃・連続攻撃): 体はまっすぐ立てたまま、腕でパンチ(前にかたむけると頭突きに見える。2026-11-02 企画者「頭突きだし」)
          rotZ = 0.06;
          sx = 1;
          sy = 1;
          // 中の連続攻撃(跳ねつき連撃): 近づく間は 小きざみに跳ねる(企画者の演出指示)
          if (tech.kind === 'combo' && tech.strength === '中') lift = Math.abs(Math.sin(k * (a.n === 0 ? 18 : 12))) * (a.n === 0 ? 0.32 : 0.12);
        } else if (tech.kind === 'combo') {
          // 連続攻撃: 小きざみに跳ねて、何回もぶつかる
          lift = Math.abs(Math.sin(k * 22)) * 0.35;
          rotZ = -0.4 + Math.sin(k * 22) * 0.35;
          sx = 1.1;
          sy = 0.92;
          legSwing = Math.sin(k * 30) * 0.9;
        } else if (tech.kind === 'debuff') {
          // ほえる: 前へ乗り出して ふるえる
          const p = Math.max(0, 1 - k / 0.6);
          rotZ = -0.3 * p;
          sx = 1 + 0.12 * p;
          sy = 1 - 0.06 * p;
          rotY = Math.sin(now * 60) * 0.03 * p;
        } else if (tech.kind === 'pillar' || tech.kind === 'field') {
          // 火柱: 自分の足もとの地面を なぐる(前へかがんで、ぐっと沈む。0.3秒 地面に当てたまま → もどる)
          const p = k < 0.3 ? 1 : Math.max(0, 1 - (k - 0.3) / 0.3);
          rotZ = -0.5 * p;
          lift = -0.12 * p;
          sy = 1 - 0.2 * p;
          sx = 1 + 0.15 * p;
          arm = -1.2 * p;
        } else if (tech.kind === 'barrier') {
          // 守り: 体を丸める
          sy = 0.82;
          sx = 1.12;
          arm = 1.4;
          rotZ = 0.1;
        }
      }
    } else if (a.k === 'guard') {
      // ガード: 体を少し丸めて、腕を前へ(かまえる)
      sy = 0.88;
      sx = 1.08;
      rotZ = 0.18;
      arm = 1.4;
      lift = -0.04;
    } else if (a.k === 'dodge') {
      const p = Math.min(1, a.t / 0.3);
      if (a.jump) {
        rotX = (a.dz > 0 ? 1 : -1) * p * Math.PI * 2;
        direct = true;
      } else rotX = (a.dz > 0 ? 1 : -1) * Math.sin(p * Math.PI) * 0.7;
      sy = 1 - Math.sin(p * Math.PI) * 0.15;
      sx = 1 + Math.sin(p * Math.PI) * 0.1;
    } else if (a.k === 'hurt') {
      const p = 1 - a.t / a.until;
      rotZ = 0.6 * p;
      sx = 1 + 0.2 * p;
      sy = 1 - 0.2 * p;
    } else if (a.k === 'air') {
      // ふっとんで 浮いている: 横に たおれた形(ころがらない。浮いているのが 分かるように 2026-11-05 企画者「横になっててほしい」)
      rotX = (f.side ? -1 : 1) * Math.PI * 0.45;
      rotZ = Math.sin(now * 6) * 0.08;
      direct = true;
    } else if (a.k === 'down' || a.k === 'ko') {
      rotZ = Math.PI / 2;
      lift = 0.05;
      if (a.k === 'down') rotY = Math.sin(now * 20) * 0.03;
    } else if (a.k === 'victory') {
      lift = Math.abs(Math.sin(a.t * 7)) * 0.5;
      arm = 1.3;
      rotY = Math.sin(a.t * 3) * 0.5;
    } else {
      // ふだん: ぷるぷる息をする。歩くと、ぴょこぴょこ跳ねる(速いほど大きく速く)
      const breathe = Math.sin(now * 4.5 + f.side * 2) * 0.035;
      sy = 1 + breathe;
      sx = 1 - breathe * 0.6;
      if (this.human) {
        sy = 1;
        sx = 1;
      }
      const sp = f.speed;
      if (sp > 0.3 && this.human) {
        // 歩幅に あわせて 足を 出す(すべって 見えない ように)。上下に 少しだけ ゆれる
        this.hop += dt * sp * 2.6;
        lift = Math.abs(Math.sin(this.hop)) * 0.035;
        sy = 1;
        sx = 1;
      } else if (sp > 0.3) {
        this.hop += dt * (6 + sp * 2.4);
        const h = Math.abs(Math.sin(this.hop));
        const big = Math.min(1, sp / 4);
        // 骨で動くモデルは、足で歩くので跳ねを小さく(歩いている感じ。2026-11-02)
        lift = h * (this.bones ? 0.09 : 0.26) * big;
        // 着地でつぶれ、空中でのびる
        sy += (h - 0.5) * 0.16 * big;
        sx -= (h - 0.5) * 0.1 * big;
        legSwing = Math.sin(this.hop) * 0.8 * big;
        // 2026-11-03 種族らしい歩き方【仮】
        if (f.species === 'puni') {
          // PUNI: ぽよん ぽよん と大きく はねる(着地で ぺちゃっと つぶれる)
          const hp = Math.abs(Math.sin(now * 4.2 + f.side));
          lift = hp * 0.42 * big;
          sy = 1 + (hp - 0.35) * 0.32 * big;
          sx = 1 - (hp - 0.35) * 0.22 * big;
        } else if (f.species === 'klak') {
          // KLAK: はねずに、小きざみに カタカタ(横歩き)
          lift = Math.abs(Math.sin(now * 15 + f.side)) * 0.04 * big;
          legSwing = Math.sin(now * 30) * 0.9 * big;
        }
      }
      // 企画者のモデル: 止まっている時も、小さく はずむ(構え。2026-11-02)
      if (this.model && sp <= 0.3) lift = Math.abs(Math.sin(now * 5.5 + f.side * 1.3)) * 0.05;
      // 進む向きへ体をかたむける
      rotZ = -fwd * 0.07;
      rotX = side * 0.07;
      arm = 0.25 + breathe * 4 + Math.min(1, sp / 4) * 0.4;
      if (f.y > 0) {
        // 小さく跳ねたとき
        sy = 1.12;
        sx = 0.92;
        legSwing = 0.6;
      }
    }
    // 四つ足・へびの 技(2026-11-05 新しい5体の技): BUNK 向けの 宙返り・前転がり を やめて、体に合った 動きに
    let tp: MonMovePose | null = mp;
    if (!mp && a.k === 'tech' && (this.quad || this.snake)) {
      const tech = getTech(a.id);
      const k = tech.kind;
      const w = a.fired ? 0 : Math.min(1, a.t / Math.max(0.01, a.windup));
      const run = a.t - a.windup;
      const strike = a.fired ? Math.max(0, 1 - run / 0.35) : 0;
      const sw = (this.snake ? 'tail' : f.species === 'shellz' ? 'shell' : 'tail') as string;
      sx = 1;
      sy = 1;
      rotY = 0;
      rotX = 0;
      lift = 0;
      direct = true;
      if (k === 'rush') {
        // 突進: ためで 低く かまえ → 頭を下げて つっこむ
        rotZ = 0.12 * w - (a.fired && !a.hit ? 0.22 : 0);
        lift = -0.05 * w;
        tp = { move: f.species === 'grit' || f.species === 'shellz' ? 'head' : 'bite', up: w, hit: a.fired && !a.hit ? 1 : strike, spin: 0 };
      } else if (k === 'combo') {
        // 連続攻撃: 1発ごとに かみつき・爪(左右)を くりかえす
        const seq = this.snake ? ['bite', 'tail', 'bite'] : ['bite', 'clawR', 'clawL'];
        const pp = a.n > 0 ? Math.min(1, Math.max(0, 1 - (a.next - a.t) / Math.max(0.05, tech.duration))) : 0;
        const mv = seq[(Math.max(1, a.n) - 1) % seq.length];
        const hitk = a.n > 0 ? Math.sin(pp * Math.PI) : 0;
        tp = { move: mv, up: a.fired ? 1 - hitk : w, hit: hitk, spin: 0 };
        rotZ = 0.15 * (a.fired ? 0 : w) - 0.15 * hitk;
        this.monFwd = 0.3 * hitk;
      } else if (k === 'spin') {
        // 回転: 立ったまま その場で 横に ぐるぐる(しっぽ・甲羅で はらう)
        rotY = a.fired && !a.hit ? -a.t * 16 : 0;
        tp = { move: sw, up: w, hit: a.fired ? 1 : 0, spin: 0 };
      } else if (k === 'drop') {
        // 落下: 宙返りしない。のぼる時は 前を上げ、おりる時は 頭から とびかかる
        rotZ = f.y > 0 ? (f.vy > 0 ? 0.3 : -0.4) : 0.12 * w;
        tp = { move: this.snake ? 'bite' : 'clawR', up: f.y > 0 && f.vy > 0 ? 1 : w, hit: f.y > 0 && f.vy <= 0 ? 1 : 0, spin: 0 };
      } else if (k === 'quake' || k === 'field' || k === 'pillar') {
        // 地面を ふむ・たたく: 前を 起こして → ドスンと おろす
        rotZ = 0.3 * w - 0.12 * strike;
        lift = 0.08 * w;
        tp = { move: this.snake ? 'tail' : 'clawR', up: w, hit: strike, spin: 0 };
      } else if (k === 'shot' || k === 'barrage' || k === 'beam' || k === 'drain' || k === 'debuff') {
        // 口から 吐く・ほえる: 頭を 引いて → 前へ つきだす(ほえる は 上を 向く)
        const roar = k === 'debuff';
        const hold = k === 'beam' && a.fired && run < tech.duration ? 1 : strike;
        rotZ = (roar ? 0.25 : 0.12) * w + (roar ? 0.18 : -0.08) * hold;
        tp = { move: 'zap', up: w, hit: hold, spin: 0 };
        if (roar) rotY = Math.sin(now * 50) * 0.04 * hold;
      } else if (k === 'barrier') {
        // 守り: 低く ふんばる(亀は 首を すくめる・へびは とぐろを 巻く)
        lift = -0.06;
        rotZ = 0.05;
        tp = { move: f.species === 'shellz' ? 'shell' : 'head', up: 1, hit: 0, spin: 0 };
      } else {
        // 回復・強化: 体を ぶるっと ふるわせる
        rotY = Math.sin(now * 40) * 0.05 * (a.fired ? 1 : w);
        lift = 0.04 * Math.abs(Math.sin(now * 9));
      }
    }
    // 骨で動かす(待機・移動だけ。ほかの動きは骨を休ませ、体全体で動かす)
    if (this.bones) {
      const mode = a.k === 'free' && f.y <= 0 ? (f.speed > 0.3 ? 'move' : 'idle') : 'other';
      // 腕を使う攻撃(突進・連続攻撃・弾。2026-11-01)
      let atk: AttackPose | null = null;
      if (a.k === 'tech') {
        const tech = getTech(a.id);
        const bigDrop = tech.kind === 'drop' && tech.strength !== '中';
        // 剣士の 技は 技ごとの 動き(2026-11-28)
        const mv = a.id === 'punch' && this.jabThrust ? 'thrust' : a.id === 'punch' && this.jabBow ? 'arrow1' : a.id === 'punch' && this.jabMagic ? 'orb' : RPG_SPECIAL[tech.name]?.move ?? '';
        const sm = this.bones.sword ? SWORD_POSE[mv] ?? SWORD_POSE_KIND[tech.kind] : this.human ? SWORD_POSE[mv] : undefined;
        const kind: AttackPose['kind'] | null = sm ? sm :
          tech.kind === 'rush' || a.sp || (bigDrop && a.fired && f.y > 0) ? 'rush'
          : tech.kind === 'jab' && f.jab.whip ? 'shot1'
          : tech.kind === 'combo' || tech.kind === 'jab' ? 'combo'
          : tech.kind === 'shot' && tech.strength === '弱' ? 'shot1'
          : tech.kind === 'shot' || tech.kind === 'barrage' || tech.kind === 'beam' ? 'shot'
          : tech.kind === 'pillar' || tech.kind === 'field' ? 'slam'
          : tech.kind === 'debuff' ? 'roar'
          : null;
        const po = this.poseOverride;
        if (po) {
          const run = a.t - a.windup;
          const wind = a.fired ? 0 : Math.min(1, a.t / a.windup);
          const active = a.fired && run < po.act;
          const recover = a.fired && !active ? Math.min(1, (run - po.act) / 0.45) : 0;
          const punch = po.kind === 'combo' ? (a.fired ? Math.min(1, Math.max(0, run / 0.45)) : -0.3 * wind) : 0;
          atk = { kind: po.kind, wind, active, recover, n: po.n, punch };
        } else if (kind) {
          const wind = bigDrop && kind === 'rush' ? (f.vy > 0 ? 1 : 0) : a.fired ? 0 : Math.min(1, a.t / a.windup);
          const run = a.t - a.windup;
          const activeT = kind === 'shot' || kind === 'shot1' ? (tech.kind === 'beam' ? tech.duration : 0.35) : kind === 'slam' ? 0.3 : kind === 'roar' ? 0.6 : kind === 'bow' || kind === 'thrust' || kind === 'overhead' || kind === 'iai' || kind === 'raise' || kind === 'upper' || kind === 'heavy' ? 0.25 : 0;
          const active = bigDrop && kind === 'rush' ? f.vy <= 0 : a.fired && (kind === 'rush' ? !a.hit : tech.kind === 'jab' ? !a.hit || a.t < a.next : kind === 'combo' && (!sm || !this.bones.sword) ? a.n < tech.hits || run < 0.1 : run < activeT);
          const recover = a.fired && !active ? Math.min(1, (run - activeT) / Math.max(0.1, tech.recovery)) : 0;
          const punch = kind === 'combo' && a.n > 0 ? Math.min(1, Math.max(0, 1 - (a.next - a.t) / Math.max(0.05, tech.duration))) : 0;
          atk = { kind, wind, active, recover, n: a.n, punch };
        }
      }
      this.bones.human = this.human;
      this.bones.dino = this.dino;
      this.bones.armDown = this.armDown;
      this.bones.boss = this.bossStance;
      this.bones.guard += (this.guard - this.bones.guard) * Math.min(1, dt * 14);
      this.bones.update(mode, this.hop, f.speed, now, dt, f.side * 1.3, atk, f.speed > 0.3 ? side / f.speed : 0);
      this.aimWeapon(atk?.kind, dt);
      // パンチに合わせて、体ごと前へ出る(腕だけだと小さく見えるため。2026-11-02)
      // パンチは体ごと前へは出ない(腕が前へ出るのを見せる)
      const jabbing = !this.poseOverride && a.k === 'tech' && (getTech(a.id).kind === 'jab' || getTech(a.id).kind === 'combo');
      this.lungeNow += ((atk && !jabbing ? this.bones.lunge : 0) - this.lungeNow) * Math.min(1, dt * 25);
    }
    if (this.creature) this.creature.update(now, Math.min(1, f.speed / 4), a.k === 'down' || a.k === 'ko', a.k === 'tech');
    if (this.quad) {
      // 向きが変わる速さ(曲がる時に 頭・しっぽが 動く)
      const turn = this.lastFace === null || dt <= 0 ? 0 : Math.atan2(Math.sin(f.face - this.lastFace), Math.cos(f.face - this.lastFace)) / dt;
      this.lastFace = f.face;
      const sp = a.k === 'dodge' && a.t < 0.3 ? 8 : a.k === 'free' ? f.speed : 0;
      this.quad.update(now, dt, { speed: sp, air: f.y > 0.05, rising: f.vy > 0, dodge: a.k === 'dodge', hurt: a.k === 'hurt' || a.k === 'air', down: a.k === 'down' || a.k === 'ko', turn, atk: tp });
      // 四つ足は ぴょこぴょこ はねない(歩く はずみ だけ)。体は 息をするように 少し ふくらむ。重い種族は 左右に ゆれる
      if (a.k === 'free' && f.y <= 0) {
        lift = this.quad.bob;
        const br = Math.sin(now * 3.2 + f.side * 2) * 0.018;
        sy = 1 + br - this.quad.land * 0.05;
        sx = 1 - br * 0.5 + this.quad.land * 0.03;
        rotX += this.quad.roll;
      }
      // よける: 宙返りは しない。横へ 体を かたむけて とぶ
      if (a.k === 'dodge') {
        const pq = Math.min(1, a.t / 0.3);
        rotX = (a.dz > 0 ? 1 : -1) * Math.sin(pq * Math.PI) * 0.3;
        direct = false;
        sy = 1;
        sx = 1;
      }
    }
    if (this.snake) {
      const turn = this.lastFace === null || dt <= 0 ? 0 : Math.atan2(Math.sin(f.face - this.lastFace), Math.cos(f.face - this.lastFace)) / dt;
      this.lastFace = f.face;
      const sp = a.k === 'dodge' && a.t < 0.3 ? 8 : a.k === 'free' ? f.speed : 0;
      this.snake.update(now, dt, { speed: sp, air: f.y > 0.05, dodge: a.k === 'dodge', hurt: a.k === 'hurt' || a.k === 'air', down: a.k === 'down' || a.k === 'ko', turn, atk: tp });
      // へびは はねない。地面を すべるように、体ごと 左右に くねる。息で 少し ふくらむ
      if (a.k === 'free' && f.y <= 0) {
        lift = 0;
        const br = Math.sin(now * 2.6 + f.side * 2) * 0.02;
        sy = 1 + br;
        sx = 1 - br * 0.4;
        rotZ = 0;
      }
      rotY += this.snake.yaw;
      rotX += this.snake.roll;
      // たおれても 横には ころがらない(体を 低く・少し かたむける)
      if (a.k === 'down' || a.k === 'ko') {
        rotZ = 0.12;
        lift = 0;
        sy = 0.9;
      }
      if (a.k === 'dodge') {
        const p = Math.min(1, a.t / 0.3);
        rotX = (a.dz > 0 ? 1 : -1) * Math.sin(p * Math.PI) * 0.3;
        direct = false;
        sy = 1;
        sx = 1;
      }
    }
    // 企画者のモデルは、形をゆがめないことを最優先(つぶす・のばすを小さくする)
    if (this.model) {
      const q = this.bones ? 0.3 : 0.6;
      sx = 1 + (sx - 1) * q;
      sy = 1 + (sy - 1) * q;
    }
    // ばねで動かす(ぷるんと生き物らしく)。回転が大きい時はそのまま
    b.scale.set(this.spring('sx', sx, dt), this.spring('sy', sy, dt), this.spr.sx[0]);
    const rz = direct ? rotZ : this.spring('rz', rotZ, dt, 220, 12);
    const rx = direct ? rotX : this.spring('rx', rotX, dt, 220, 12);
    if (direct) {
      this.spr.rz = [0, 0];
      this.spr.rx = [0, 0];
    }
    b.rotation.set(rx, rotY, rz);
    b.position.y = this.spring('lift', lift, dt, 400, 18);
    // (腕のないモデルのタックルは、上で前へ出している)
    if (a.k !== 'tech' || !(getTech(a.id).kind === 'beam' || (a.sp && !a.fired && !this.quad && !this.snake))) b.position.x = this.lungeNow * 0.35 * (this.model ? this.model.scale.x / 1.8 : 1) + this.monFwd;
    this.armL.rotation.set(0, 0, arm * 0.9 + Math.sin(now * 9) * 0.05);
    this.armR.rotation.set(0, 0, arm * 0.9 - Math.sin(now * 9) * 0.05);
    this.legL.rotation.set(0, 0, legSwing);
    this.legR.rotation.set(0, 0, -legSwing);
    this.tail.rotation.set(0, Math.sin(now * (5 + f.speed * 2)) * (0.4 + f.speed * 0.08), 0);
    // 当たった時の白い光・よけている時の半透明
    this.flash = Math.max(0, this.flash - dt);
    const bsg = a.k === 'tech' ? BEAST[a.id] : undefined;
    const shadowStep = !!(bsg && a.k === 'tech' && a.fired && bsg[a.step ?? 0]?.ghost);
    const ghost = shadowStep ? 0.28 : a.k === 'dodge' && a.t < 0.28 ? 0.6 : 1;
    // 当たらない間: 白く ちかちか(当たった時の光より弱く、点滅させて ちがいが分かるように)
    const safeGlow = this.safe ? 0.25 + 0.3 * (0.5 + 0.5 * Math.sin(now * 28)) : 0;
    for (const m of this.mats) {
      // 体を固めている(GRIT の 頑固ガード など): 鉄のような 灰色の光
      const armorGlow = this.armored ? 0.25 + 0.1 * Math.sin(now * 10) : 0;
      m.emissive.setHex(this.flash > 0 || safeGlow > 0 ? 0xffffff : armorGlow > 0 ? 0x9a8a6a : 0x000000);
      m.emissiveIntensity = this.flash > 0 ? 0.9 : safeGlow > 0 ? safeGlow : armorGlow;
      m.transparent = ghost < 1;
      m.opacity = ghost;
    }
  }
}
