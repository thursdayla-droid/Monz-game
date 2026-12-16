/**
 * 2026-12-16 雷の大ワシ(ステージ40)の 3D の 羽ばたき・しっぽ・首(企画者「40 の ボスも もっと 動きと パターン」→ 動きも)。
 * 企画者の Tripo モデル(骨 あり・人の 形 では ない): 右の つばさ = bone_28・左の つばさ = bone_36(根もと bone_27・bone_35)、
 * しっぽ = tripoTail_0〜2、首 = tripoHead_0。骨は 小さく 回す(大きく 回すと 形が くずれる)【仮】
 */
import * as THREE from 'three';

const AX = { front: new THREE.Vector3(1, 0, 0), up: new THREE.Vector3(0, 1, 0), side: new THREE.Vector3(0, 0, 1) };
type AxisName = keyof typeof AX;
interface Driven {
  bone: THREE.Object3D;
  bind: THREE.Quaternion;
  axis: Record<AxisName, THREE.Vector3>;
}
const NAMES = ['bone_27', 'bone_28', 'bone_35', 'bone_36', 'tripoTail_0', 'tripoTail_1', 'tripoHead_0'];
const q = new THREE.Quaternion();

export class EagleWings {
  private bones = new Map<string, Driven>();
  constructor(root: THREE.Object3D) {
    root.updateMatrixWorld(true);
    const rootInv = root.getWorldQuaternion(new THREE.Quaternion()).invert();
    for (const n of NAMES) {
      const bone = root.getObjectByName(n);
      if (!bone || !bone.parent) continue;
      const pInv = rootInv.clone().multiply(bone.parent.getWorldQuaternion(new THREE.Quaternion())).invert();
      const axis = {} as Record<AxisName, THREE.Vector3>;
      for (const k of Object.keys(AX) as AxisName[]) axis[k] = AX[k].clone().applyQuaternion(pInv).normalize();
      this.bones.set(n, { bone, bind: bone.quaternion.clone(), axis });
    }
  }
  get ok(): boolean {
    return this.bones.has('bone_28') && this.bones.has('bone_36');
  }
  private rot(n: string, a: AxisName, ang: number): void {
    const d = this.bones.get(n);
    if (!d) return;
    q.setFromAxisAngle(d.axis[a], ang);
    d.bone.quaternion.premultiply(q);
  }
  /**
   * flap: 羽ばたきの 位相(ラジアン)・amp: 大きさ(0〜1)・spread: つばさを 広げる(0〜1。急降下は たたむ = -1)・
   * tail: しっぽの 左右・look: 首の 向き(左右)・nod: 首の 上下
   */
  update(flap: number, amp: number, spread: number, tail: number, look: number, nod: number): void {
    for (const d of this.bones.values()) d.bone.quaternion.copy(d.bind);
    const f = Math.sin(flap) * 0.55 * amp;
    const tip = Math.sin(flap - 0.7) * 0.35 * amp;
    const sp = spread * 0.35;
    // 右(+z)の つばさは front の 軸で - に 回すと 上へ、左は + で 上へ(左右 反対)
    this.rot('bone_27', 'front', -(f + sp));
    this.rot('bone_28', 'front', -(tip + sp * 0.6));
    this.rot('bone_35', 'front', f + sp);
    this.rot('bone_36', 'front', tip + sp * 0.6);
    this.rot('tripoTail_0', 'up', tail * 0.35);
    this.rot('tripoTail_1', 'up', tail * 0.35);
    this.rot('tripoHead_0', 'up', look * 0.4);
    this.rot('tripoHead_0', 'side', nod * 0.3);
  }
}
