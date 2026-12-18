/**
 * 冒険の 3D 画面(2026-11-07 企画者「3D を ななめ上から」)。ダンジョン・自分の MONZ・モブ を 描く。
 * 自分の MONZ は MONZ RUMBLE の モデルと 動き(MonsterRig)を そのまま 使う。モブは【仮】の 形(企画者が 新しく 作る)。
 */
import { UI_FONT } from '../ui/paint';
import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { STAMPS, STAMP_LIFE, type Stamp } from '../core/adventure/stamps';
import { TRAP, bladePos, spikeState } from '../core/adventure/traps';
import { assetUrl } from '../assetUrl';
import { mulberry32 } from '../core/rng';
import { newAnimeBattle, type AnimeEntrant, type AnimeMon } from '../core/battle3d/anime';
import { CELL, CRUMB, FIELD_PROPS, PIT, WALL } from '../core/adventure/dungeon';
import { getTech } from '../core/battle3d/techTable';
import { USE_ART } from '../core/rpg/gearInfo';
import { RPG_MODEL, BODY_BACKFILL, BODY_MIST, BODY_MODEL, GACHA_WEAPONS, GEAR_ICON, HEAD_MODEL, HEAD_DROP, HEAD_LINING, GLOVE_MODEL, isBow, isStaff, isGachaWeapon, isGlove, WEAPON_LIST, WEAPON_MODEL, WEAPON_MODEL_LEN, WEAPON_STYLE } from '../core/rpg/roles';
import { ADV, ALLEY_TOP, CASTLE, DARK, TAME, isBoss, isCastle, isDark, isField, MOB_KINDS, mobSpec, RANCH_SHOW, RANKS, SELF_KINDS, techWindup, type MobKind, type AimShape, type Actor, type AdvEvent, type AdvItem, type AdvState, type Rank } from '../core/adventure/sim';
import type { modelFor } from '../core/roster';
import { MonsterRig } from './monsterRig';
import type { AttackPose } from './bunkBones';
import { EagleWings } from './eagleWings';

type ModelPick = ReturnType<typeof modelFor>;
/** 2026-12-03 オンライン: 同じ 部屋の 人(送られて きた 今の 場所と 装備) */
export type FriendPose = { id: number; pl: string; sp: string; n: string; x: number; z: number; f: number; vx: number; vz: number; a: number; w: string; h: string; b: string; at: number; dead?: number; /** 届いた 場所から 出した 歩く 速さ */ ux?: number; uz?: number; /** 手下に した 雑魚(種類・x・z・体力・最大・レア・向き) */ pet?: [string, number, number, number, number, number, number] };
type FriendView = { rig: MonsterRig; f: AnimeMon; label: THREE.Sprite; x: number; z: number; face: number; sp: string; w: string; h: string; b: string; ready: boolean; atkT: number; pose: FriendPose; deadT?: number };

function toonGradient(): THREE.DataTexture {
  const data = new Uint8Array([90, 90, 90, 255, 170, 170, 170, 255, 255, 255, 255, 255]);
  const tex = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  return tex;
}

/** 星の 形(床に 平らに 置く) */
function starGeometry(r: number, r2: number, n: number): THREE.ShapeGeometry {
  const sh = new THREE.Shape();
  for (let i = 0; i < n * 2; i++) {
    const a = (i / (n * 2)) * Math.PI * 2;
    const rr = i % 2 ? r2 : r;
    if (i === 0) sh.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
    else sh.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  return new THREE.ShapeGeometry(sh);
}

/** 光の 玉の 絵(2D の 弾) */
let glowTex: THREE.CanvasTexture | null = null;
/** 光の 柱の 絵(下が こく 上へ 消える) */
let auraTex: THREE.CanvasTexture | null = null;
function auraTexture(): THREE.CanvasTexture {
  if (auraTex) return auraTex;
  const cv = document.createElement('canvas');
  cv.width = 4;
  cv.height = 64;
  const g = cv.getContext('2d')!;
  const gr = g.createLinearGradient(0, 64, 0, 0);
  gr.addColorStop(0, 'rgba(255,255,255,0.9)');
  gr.addColorStop(0.35, 'rgba(255,255,255,0.35)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 4, 64);
  auraTex = new THREE.CanvasTexture(cv);
  return auraTex;
}

function glowTexture(): THREE.CanvasTexture {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.35, 'rgba(255,255,255,0.9)');
  gr.addColorStop(0.6, 'rgba(255,255,255,0.35)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  glowTex = new THREE.CanvasTexture(c);
  return glowTex;
}

/** 斬った あとの 光(三日月。外がわが 明るく、内がわへ 消える。先は 細い) */
let slashTex: THREE.CanvasTexture | null = null;
function slashTexture(): THREE.CanvasTexture {
  if (slashTex) return slashTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 32;
  const g = c.getContext('2d')!;
  // u = 弧の 向き(0→1)・v = 内(0)→外(1)
  const img = g.createImageData(128, 32);
  for (let y = 0; y < 32; y++)
    for (let x = 0; x < 128; x++) {
      const u = x / 127;
      const v = 1 - y / 31;
      const tip = Math.pow(Math.sin(Math.PI * u), 0.6);
      // ふちに 鋭い 線・内がわへ すっと 消える
      const edge = Math.pow(v, 3);
      const core = Math.max(0, (v - 0.8) / 0.2);
      const a = Math.min(1, tip * (edge + core * 0.8)) * (0.45 + 0.55 * u);
      const w = Math.round(200 + 55 * core);
      const i = (y * 128 + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = w;
      img.data[i + 3] = Math.round(a * 255);
    }
  g.putImageData(img, 0, 0);
  slashTex = new THREE.CanvasTexture(c);
  return slashTex;
}

/** 三日月の 形(内がわは 先へ いくほど 外に よる = 先が 細い)。u は 弧の 向き */
function crescentGeometry(r: number, width: number, arc: number, seg = 32): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= seg; i++) {
    const u = i / seg;
    const a = -arc / 2 + arc * u;
    const w = width * Math.sin(Math.PI * u) + 0.02;
    const ro = r;
    const ri = Math.max(0.05, r - w);
    pos.push(Math.cos(a) * ri, Math.sin(a) * ri, 0, Math.cos(a) * ro, Math.sin(a) * ro, 0);
    uv.push(u, 0, u, 1);
    if (i < seg) {
      const k = i * 2;
      idx.push(k, k + 1, k + 3, k, k + 3, k + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/**
 * 矢の 形(3D。+x が 前・先が 原点)。L = 全体の 長さ・w = 柄の 太さ(2026-11-29 企画者「矢の 形 びみょう」→ 立体の 矢)。
 * 矢じり = 4面の とがった 形(光る)・柄 = 細い 棒(こい 色)・羽 = うしろに 3枚。まわりに うすい 光
 */
function arrowMesh(L: number, w: number, color: number): THREE.Group {
  const g = new THREE.Group();
  const head = L * 0.26;
  const dark = new THREE.Color(color).multiplyScalar(0.45).getHex();
  const glow = (c: number, op = 1) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(1.3), transparent: true, opacity: op, depthWrite: false, depthTest: false });
  // 矢じり(4面の すい体。先が 原点)
  const tip = new THREE.Mesh(new THREE.ConeGeometry(w * 3.4, head, 4), glow(color));
  tip.rotation.z = -Math.PI / 2;
  tip.position.x = -head / 2;
  // 矢じりの 白い 芯
  const tipCore = new THREE.Mesh(new THREE.ConeGeometry(w * 1.4, head * 0.8, 4), glow(0xffffff));
  tipCore.rotation.z = -Math.PI / 2;
  tipCore.position.x = -head * 0.45;
  // 柄
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.7, w * 0.7, L - head, 6), glow(dark));
  shaft.rotation.z = Math.PI / 2;
  shaft.position.x = -head - (L - head) / 2;
  g.add(tip, tipCore, shaft);
  // 羽(うしろに 3枚・120度 ずつ)
  const fl = L * 0.24;
  const fw = w * 3;
  const fgeo = new THREE.BufferGeometry();
  fgeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, -fl, 0, 0, -fl * 1.15, fw, 0, 0, 0, 0, -fl * 1.15, fw, 0, -fl * 0.25, fw * 0.6, 0], 3));
  for (let i = 0; i < 3; i++) {
    const f = new THREE.Mesh(fgeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(1.2), transparent: true, opacity: 0.9, depthWrite: false, depthTest: false, side: THREE.DoubleSide }));
    f.position.x = -L + fl;
    f.rotation.x = (i * Math.PI * 2) / 3;
    g.add(f);
  }
  // まわりの うすい 光
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(L * 1.1, w * 9).translate(-L * 0.5, 0, 0), new THREE.MeshBasicMaterial({ map: glowTexture(), color, transparent: true, opacity: 0.35, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  halo.rotation.x = -Math.PI / 2;
  g.add(halo);
  return g;
}

/** ハトの 羽(2026-11-26 企画者「ハトの 攻撃も 球みたいの 羽にしよ」)。右向き */
let featherTex: THREE.CanvasTexture | null = null;
function featherTexture(): THREE.CanvasTexture {
  if (featherTex) return featherTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 48;
  const g = c.getContext('2d')!;
  g.translate(64, 24);
  // 羽の 形
  g.beginPath();
  g.moveTo(-54, 2);
  g.bezierCurveTo(-30, -20, 30, -20, 58, -2);
  g.bezierCurveTo(30, 16, -30, 18, -54, 2);
  g.closePath();
  g.fillStyle = '#e8e6f2';
  g.fill();
  g.lineWidth = 4;
  g.strokeStyle = '#1a1424';
  g.stroke();
  // 先の 灰色
  g.save();
  g.clip();
  g.fillStyle = '#8a86a0';
  g.fillRect(20, -24, 50, 48);
  // すじ
  g.strokeStyle = 'rgba(60,50,80,0.6)';
  g.lineWidth = 2;
  for (let i = -40; i < 50; i += 9) {
    g.beginPath();
    g.moveTo(i, 0);
    g.lineTo(i + 10, -14);
    g.moveTo(i, 0);
    g.lineTo(i + 10, 13);
    g.stroke();
  }
  g.restore();
  // じく
  g.beginPath();
  g.moveTo(-62, 3);
  g.lineTo(56, -1);
  g.lineWidth = 3;
  g.strokeStyle = '#3a3448';
  g.stroke();
  featherTex = new THREE.CanvasTexture(c);
  featherTex.colorSpace = THREE.SRGBColorSpace;
  return featherTex;
}

/**
 * 飛ぶ 技の 絵(2026-11-27 企画者「飛ばす 技は ただの 丸は やめて。羽とか 毒とか その 技に あった 絵柄」)。
 * どれも 右向き(進む 向き = 右)。黒い ふち線で 2D の ゲームらしく。ほかの 絵と 同じく 一度 作って 使い回す
 */
const shotTexs = new Map<string, THREE.CanvasTexture>();
export function shotTexture(name: string): THREE.CanvasTexture {
  const hit = shotTexs.get(name);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const g = c.getContext('2d')!;
  g.translate(64, 32);
  g.lineJoin = g.lineCap = 'round';
  const ink = '#1a1424';
  const blob = (x: number, y: number, r: number, fill: string) => {
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fillStyle = fill;
    g.fill();
  };
  const trail = (cols: string[], len = 56, w = 16) => {
    // うしろに のびる 尾(進む 向きの 反対)
    const gr = g.createLinearGradient(-len, 0, 0, 0);
    gr.addColorStop(0, 'rgba(255,255,255,0)');
    gr.addColorStop(1, cols[0]);
    g.beginPath();
    g.moveTo(0, -w / 2);
    g.quadraticCurveTo(-len * 0.6, -w * 0.15, -len, 0);
    g.quadraticCurveTo(-len * 0.6, w * 0.15, 0, w / 2);
    g.closePath();
    g.fillStyle = gr;
    g.fill();
  };
  switch (name) {
    case 'goo': {
      // ねばねば(スライム): 紫の しずくと 飛び散り
      trail(['rgba(176,90,255,0.7)'], 44, 18);
      g.beginPath();
      g.moveTo(26, 0);
      g.bezierCurveTo(22, -18, -6, -18, -12, -4);
      g.bezierCurveTo(-20, 0, -14, 18, 4, 16);
      g.bezierCurveTo(18, 14, 26, 8, 26, 0);
      g.fillStyle = '#9a4ae0';
      g.fill();
      g.lineWidth = 4;
      g.strokeStyle = ink;
      g.stroke();
      blob(10, -6, 5, '#e0b8ff');
      blob(-22, 12, 4, '#9a4ae0');
      blob(-30, -10, 3, '#9a4ae0');
      break;
    }
    case 'poison': {
      // 毒液(KING SLIME): 緑の しずく・あわ
      trail(['rgba(120,255,90,0.6)'], 48, 18);
      g.beginPath();
      g.moveTo(28, 0);
      g.bezierCurveTo(10, -16, -14, -14, -14, 0);
      g.bezierCurveTo(-14, 14, 10, 16, 28, 0);
      g.fillStyle = '#6ad04a';
      g.fill();
      g.lineWidth = 4;
      g.strokeStyle = ink;
      g.stroke();
      blob(-2, -4, 4, '#c8ff9a');
      blob(6, 5, 3, '#c8ff9a');
      blob(-24, -8, 4, '#6ad04a');
      blob(-34, 6, 3, '#6ad04a');
      break;
    }
    case 'spore': {
      // 毒の 胞子玉(SHROOM): ピンクの 玉に 白い 斑点・まわりに 粉
      for (let i = 0; i < 9; i++) blob(-10 - Math.random() * 40, (Math.random() - 0.5) * 30, 2 + Math.random() * 2, 'rgba(255,140,210,0.8)');
      blob(6, 0, 18, '#ff5ab0');
      g.lineWidth = 4;
      g.strokeStyle = ink;
      g.beginPath();
      g.arc(6, 0, 18, 0, Math.PI * 2);
      g.stroke();
      blob(0, -7, 5, '#ffe0f0');
      blob(12, 6, 4, '#ffe0f0');
      blob(14, -8, 3, '#ffe0f0');
      break;
    }
    case 'bone': {
      // 骨(SKELE)
      g.rotate(0.3);
      g.fillStyle = '#f0e8d0';
      g.strokeStyle = ink;
      g.lineWidth = 4;
      g.beginPath();
      g.roundRect(-26, -5, 52, 10, 4);
      g.fill();
      g.stroke();
      for (const sx of [-28, 28]) for (const sy of [-6, 6]) {
        g.beginPath();
        g.arc(sx, sy, 7, 0, Math.PI * 2);
        g.fill();
        g.stroke();
      }
      g.beginPath();
      g.roundRect(-24, -3, 48, 6, 3);
      g.fill();
      break;
    }
    case 'web': {
      // クモの 糸(SPIDER): 白い 網
      g.strokeStyle = 'rgba(240,240,255,0.95)';
      g.lineWidth = 2.5;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        g.beginPath();
        g.moveTo(0, 0);
        g.lineTo(Math.cos(a) * 26, Math.sin(a) * 26);
        g.stroke();
      }
      for (const r of [8, 15, 22]) {
        g.beginPath();
        for (let i = 0; i <= 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          const x = Math.cos(a) * r;
          const y = Math.sin(a) * r;
          if (i) g.quadraticCurveTo(Math.cos(a - 0.4) * r * 0.85, Math.sin(a - 0.4) * r * 0.85, x, y);
          else g.moveTo(x, y);
        }
        g.stroke();
      }
      g.beginPath();
      g.moveTo(-26, 0);
      g.lineTo(-60, 0);
      g.stroke();
      break;
    }
    case 'wisp': {
      // 霊の 火の玉(GHOST): 水色の 炎
      trail(['rgba(106,232,255,0.8)'], 58, 24);
      g.beginPath();
      g.moveTo(24, 0);
      g.bezierCurveTo(22, -18, -2, -22, -16, -10);
      g.quadraticCurveTo(-8, -4, -22, 0);
      g.quadraticCurveTo(-8, 4, -16, 10);
      g.bezierCurveTo(-2, 22, 22, 18, 24, 0);
      g.fillStyle = '#6ae8ff';
      g.fill();
      g.lineWidth = 3;
      g.strokeStyle = '#1a5a7a';
      g.stroke();
      blob(8, 0, 8, '#e8ffff');
      break;
    }
    case 'rock': {
      // 岩(TROLL)
      g.beginPath();
      const pts = [[26, -4], [18, -20], [-2, -24], [-20, -14], [-26, 4], [-14, 20], [8, 22], [24, 12]];
      pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.closePath();
      g.fillStyle = '#8a7a68';
      g.fill();
      g.lineWidth = 4;
      g.strokeStyle = ink;
      g.stroke();
      g.fillStyle = '#b0a088';
      g.beginPath();
      g.moveTo(-14, -12);
      g.lineTo(4, -18);
      g.lineTo(12, -8);
      g.lineTo(-6, -4);
      g.fill();
      g.strokeStyle = '#4a3e32';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(-6, 6);
      g.lineTo(6, 10);
      g.lineTo(10, 2);
      g.stroke();
      break;
    }
    // ===== 自分の 技(属性ごと) =====
    case 'fire': {
      trail(['rgba(255,120,30,0.85)'], 60, 26);
      g.beginPath();
      g.moveTo(26, 0);
      g.bezierCurveTo(24, -20, -4, -22, -14, -12);
      g.quadraticCurveTo(-4, -6, -24, -2);
      g.quadraticCurveTo(-6, 4, -14, 12);
      g.bezierCurveTo(-4, 22, 24, 20, 26, 0);
      g.fillStyle = '#ff6a1a';
      g.fill();
      g.lineWidth = 3;
      g.strokeStyle = '#7a1a0a';
      g.stroke();
      blob(10, 0, 10, '#ffd040');
      blob(13, 0, 5, '#fff6c0');
      break;
    }
    case 'water': {
      trail(['rgba(90,190,255,0.8)'], 50, 16);
      g.beginPath();
      g.moveTo(26, 0);
      g.bezierCurveTo(14, -18, -14, -14, -16, 0);
      g.bezierCurveTo(-14, 14, 14, 18, 26, 0);
      g.fillStyle = '#3aa8ff';
      g.fill();
      g.lineWidth = 4;
      g.strokeStyle = '#0a3a6a';
      g.stroke();
      blob(2, -5, 5, '#d8f0ff');
      break;
    }
    case 'thunder': {
      g.beginPath();
      g.moveTo(-56, 2);
      const z = [[-40, -10], [-28, 6], [-12, -12], [0, 4], [14, -8], [28, 0]];
      for (const [x, y] of z) g.lineTo(x, y);
      g.strokeStyle = '#3a6aff';
      g.lineWidth = 10;
      g.stroke();
      g.strokeStyle = '#fff6a0';
      g.lineWidth = 5;
      g.stroke();
      blob(26, 0, 9, '#ffe24a');
      blob(26, 0, 4, '#ffffff');
      break;
    }
    case 'leaf': {
      trail(['rgba(110,210,80,0.6)'], 44, 12);
      g.beginPath();
      g.moveTo(28, 0);
      g.quadraticCurveTo(4, -20, -22, 0);
      g.quadraticCurveTo(4, 20, 28, 0);
      g.fillStyle = '#6ad04a';
      g.fill();
      g.lineWidth = 3;
      g.strokeStyle = '#1a4a12';
      g.stroke();
      g.beginPath();
      g.moveTo(-22, 0);
      g.lineTo(24, 0);
      g.stroke();
      break;
    }
    case 'light': {
      trail(['rgba(255,240,150,0.8)'], 56, 14);
      g.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const r = i % 2 ? 7 : 20;
        g.lineTo(8 + Math.cos(a) * r, Math.sin(a) * r);
      }
      g.closePath();
      g.fillStyle = '#fff2a0';
      g.fill();
      g.lineWidth = 3;
      g.strokeStyle = '#a07a10';
      g.stroke();
      blob(8, 0, 5, '#ffffff');
      break;
    }
    case 'dark': {
      trail(['rgba(150,70,255,0.8)'], 58, 22);
      blob(8, 0, 17, '#3a1a5a');
      g.lineWidth = 4;
      g.strokeStyle = '#a05aff';
      g.beginPath();
      g.arc(8, 0, 17, 0, Math.PI * 2);
      g.stroke();
      g.strokeStyle = '#d8a0ff';
      g.lineWidth = 2;
      g.beginPath();
      g.arc(8, 0, 9, 0.4, 4.5);
      g.stroke();
      break;
    }
    default: {
      // 無属性: 白い 気の 弾(三日月の 衝撃)
      trail(['rgba(255,255,255,0.75)'], 52, 18);
      g.beginPath();
      g.arc(4, 0, 20, -1.3, 1.3);
      g.quadraticCurveTo(14, 0, 4 + Math.cos(-1.3) * 20, Math.sin(-1.3) * 20);
      g.fillStyle = '#ffffff';
      g.fill();
      g.lineWidth = 3;
      g.strokeStyle = '#7a6a90';
      g.stroke();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  shotTexs.set(name, t);
  return t;
}
/** 敵の 近くの 攻撃の 絵(2026-11-27 企画者「敵も」): 牙・ひっかき・地割れ・音の 波・胞子の 粉・けむり。正方形 */
const meleeTexs = new Map<string, THREE.CanvasTexture>();
export function meleeTexture(name: string): THREE.CanvasTexture {
  const hit = meleeTexs.get(name);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  g.translate(64, 64);
  g.lineJoin = g.lineCap = 'round';
  const ink = '#1a1424';
  if (name === 'bite') {
    // 上と 下の あご(白い 三角の 牙)
    for (const sg of [-1, 1]) {
      g.beginPath();
      g.moveTo(-48, sg * 44);
      g.quadraticCurveTo(0, sg * 20, 48, sg * 44);
      g.lineTo(48, sg * 30);
      for (let k = 0; k < 6; k++) {
        const x0 = 48 - k * 16;
        g.lineTo(x0 - 8, sg * 4);
        g.lineTo(x0 - 16, sg * (k === 5 ? 30 : 20));
      }
      g.closePath();
      g.fillStyle = '#fff6e8';
      g.fill();
      g.lineWidth = 4;
      g.strokeStyle = ink;
      g.stroke();
    }
  } else if (name === 'claw') {
    // 3本の ひっかき(ななめ・すき間 あり)
    for (let i = -1; i <= 1; i++) {
      g.beginPath();
      g.moveTo(-34 + i * 22, -46);
      g.quadraticCurveTo(-6 + i * 22, 0, -20 + i * 22 + 30, 46);
      g.lineWidth = 11;
      g.strokeStyle = ink;
      g.stroke();
      g.lineWidth = 5;
      g.strokeStyle = '#fff0f0';
      g.stroke();
    }
  } else if (name === 'crack') {
    // 地割れ(ぎざぎざの ひび。まん中は へこみ)
    g.beginPath();
    g.arc(0, 0, 18, 0, Math.PI * 2);
    g.fillStyle = 'rgba(30,20,40,0.75)';
    g.fill();
    g.strokeStyle = ink;
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + Math.random() * 0.4;
      g.beginPath();
      let x = Math.cos(a) * 14;
      let y = Math.sin(a) * 14;
      g.moveTo(x, y);
      const n = 3 + Math.floor(Math.random() * 2);
      for (let k = 0; k < n; k++) {
        const aa = a + (Math.random() - 0.5) * 0.9;
        const st = 9 + Math.random() * 8;
        x += Math.cos(aa) * st;
        y += Math.sin(aa) * st;
        g.lineTo(x, y);
      }
      g.lineWidth = 5 - (i % 2) * 2;
      g.stroke();
    }
    } else if (name === 'sound') {
    // 音の 波(右へ ひろがる 弧)
    for (const r of [18, 34, 50]) {
      g.beginPath();
      g.arc(-40, 0, r + 20, -0.7, 0.7);
      g.lineWidth = 7;
      g.strokeStyle = '#d8a0ff';
      g.stroke();
      g.lineWidth = 3;
      g.strokeStyle = '#ffffff';
      g.stroke();
    }
  } else if (name === 'powder') {
    // 胞子の 粉(ピンクの 粒)
    for (let i = 0; i < 40; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * 54;
      g.beginPath();
      g.arc(Math.cos(a) * r, Math.sin(a) * r, 2 + Math.random() * 5, 0, Math.PI * 2);
      g.fillStyle = `rgba(255,${120 + Math.floor(Math.random() * 80)},210,${0.5 + Math.random() * 0.5})`;
      g.fill();
    }
  } else {
    // けむり
    for (let i = 0; i < 7; i++) {
      g.beginPath();
      g.arc((Math.random() - 0.5) * 50, (Math.random() - 0.5) * 40, 18 + Math.random() * 14, 0, Math.PI * 2);
      g.fillStyle = 'rgba(200,190,215,0.55)';
      g.fill();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  meleeTexs.set(name, t);
  return t;
}

/** 2026-12-15 ワールド5 に ない 絵の 名前 → 近い ワールド5 の 絵 */
const W5_ART: Record<string, string> = { terrace: 'torture', hall: 'dining', gallery: 'mirror', stairs: 'prison', chapel: 'ritual', library: 'prison', treasure: 'crypt' };
const SHOT_EL: Record<string, string> = { 炎: 'fire', 水: 'water', 雷: 'thunder', 自然: 'leaf', 光: 'light', 闇: 'dark' };
/** レアの 色: 自分の 絵が ある レア(黄金のフグ・真珠姫)は 色を 変えない */
const rareTint = (k?: string): number => (k === 'goldfugu' || k === 'shinju' ? 0xffffff : RARE_TINT);
const MOB_SHOT: Partial<Record<string, string>> = { kaminari: 'thunder', shinju: 'water', kurage: 'poison', tako: 'dark', tatsu: 'water', slime: 'goo', kingslime: 'poison', shroom: 'spore', skele: 'bone', ghost: 'wisp', troll: 'rock' };

/**
 * 技の 光の 形(白。色は 材料で 染める・光を 足して 重ねる)。spark = 放射の すじ・burst = 爆発の 光・star = 4本の きらめき・
 * pillar = 下から 立つ 光の 柱(たて長)・ring = 光の 輪・smoke = やわらかい 光の かたまり
 */
// 影の 手下の 目: つり上がった 光る 目 2つ(色は 白で 描いて スプライトで 色を つける)
let shadowEyeTex: THREE.CanvasTexture | null = null;
function shadowEyeTexture(): THREE.CanvasTexture {
  if (shadowEyeTex) return shadowEyeTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = '#ffffff';
  g.shadowColor = '#ffffff';
  for (const sd of [-1, 1]) {
    g.save();
    g.translate(64 + sd * 26, 34);
    g.rotate(sd * 0.42);
    for (const blur of [14, 4]) {
      g.shadowBlur = blur;
      g.beginPath();
      g.ellipse(0, 0, 18, 6.5, 0, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
  }
  shadowEyeTex = new THREE.CanvasTexture(c);
  shadowEyeTex.colorSpace = THREE.SRGBColorSpace;
  return shadowEyeTex;
}
/** 先に いくほど 細く なる 管(首・しっぽ・角・つばさの 骨) */
function taperTube(pts: THREE.Vector3[], r0: number, r1: number, seg = 14, rad = 10): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(pts);
  const geo = new THREE.TubeGeometry(curve, seg, 1, rad, false);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  const c = new THREE.Vector3();
  for (let i = 0; i <= seg; i++) {
    curve.getPointAt(i / seg, c);
    const r = r0 + (r1 - r0) * (i / seg);
    for (let j = 0; j <= rad; j++) {
      const k = i * (rad + 1) + j;
      v.fromBufferAttribute(pos, k).sub(c).multiplyScalar(r).add(c);
      pos.setXYZ(k, v.x, v.y, v.z);
    }
  }
  geo.computeVertexNormals();
  return geo;
}
/** ネクロマンサーの 影の 手下の 形(2026-11-30 企画者「狼・ゴーレム・ドラゴンの 影」)。+x が 前 */
type ShadowParts = { kind: string; body: THREE.Group; legs: THREE.Object3D[]; arms: THREE.Object3D[]; wings: THREE.Object3D[]; tail: THREE.Object3D[]; flames: THREE.Sprite[]; wisps: THREE.Sprite[]; eyes: THREE.Sprite; ring: THREE.Mesh; hpFg: THREE.Sprite; hpBg: THREE.Sprite; top: number; hover: number; size: number; mouth?: THREE.Sprite; core?: THREE.Sprite };
function buildShadowMinion(kind: string, tint?: number): THREE.Group {
  const add = THREE.AdditiveBlending;
  const g = new THREE.Group();
  const body = new THREE.Group();
  g.add(body);
  const dark = new THREE.MeshStandardMaterial({ color: 0x120a1c, emissive: 0x2a0c50, emissiveIntensity: 0.9, roughness: 0.3, metalness: 0.35, side: THREE.DoubleSide });
  // 業火の杖で 呼ぶと 赤い 炎の 影(2026-11-30)
  const rimC = tint ?? (kind === 'golem' ? 0x6a7aff : kind === 'dragon' ? 0xb04aff : kind === 'knight' ? 0x8a6aff : 0x9a4aff);
  const rimM = new THREE.MeshBasicMaterial({ color: rimC, transparent: true, opacity: 0.6, side: THREE.BackSide, blending: add, depthWrite: false });
  // 形の 部品: 黒い 体 + うしろ側の ふち光
  const part = (geo: THREE.BufferGeometry, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, parent: THREE.Object3D = body, rim = true): THREE.Group => {
    const h = new THREE.Group();
    h.position.set(x, y, z);
    const m = new THREE.Mesh(geo, dark);
    m.scale.set(sx, sy, sz);
    h.add(m);
    if (rim) {
      const r = new THREE.Mesh(geo, rimM);
      r.scale.set(sx * 1.12, sy * 1.12, sz * 1.12);
      h.add(r);
    }
    parent.add(h);
    return h;
  };
  const sph = (r: number) => new THREE.SphereGeometry(r, 16, 12);
  const legs: THREE.Object3D[] = [];
  const arms: THREE.Object3D[] = [];
  const wings: THREE.Object3D[] = [];
  const tail: THREE.Object3D[] = [];
  let eyeAt = new THREE.Vector3();
  let eyeCol = 0xff2a6a;
  let eyeS = 0.5;
  let top = 1.2;
  let hover = 0;
  let size = 1;
  let mouth: THREE.Sprite | undefined;
  let core: THREE.Sprite | undefined;
  const flameAt: THREE.Vector3[] = [];
  if (kind === 'wolf') {
    // 狼の 影: 低い 体・長い 鼻・とがった 耳・ふさふさの しっぽ
    part(sph(0.34), -0.05, 0.6, 0, 1.7, 0.85, 0.85);
    part(sph(0.3), 0.36, 0.68, 0, 1, 1.05, 1);
    part(sph(0.23), 0.68, 0.9, 0, 1.25, 1, 1);
    part(sph(0.13), 0.92, 0.84, 0, 1.7, 0.75, 0.85);
    for (const sd of [-1, 1]) {
      const ear = part(new THREE.ConeGeometry(0.075, 0.24, 8), 0.6, 1.12, sd * 0.11);
      ear.rotation.z = 0.25;
    }
    for (const [x, z] of [[0.32, 0.14], [0.32, -0.14], [-0.38, 0.14], [-0.38, -0.14]]) {
      const leg = new THREE.Group();
      leg.position.set(x, 0.5, z);
      part(new THREE.CylinderGeometry(0.075, 0.05, 0.48, 8), 0, -0.24, 0, 1, 1, 1, leg, false);
      body.add(leg);
      legs.push(leg);
    }
    const tl = new THREE.Group();
    tl.position.set(-0.6, 0.72, 0);
    part(sph(0.14), -0.22, 0.1, 0, 2.3, 0.75, 0.75, tl);
    tl.rotation.z = 0.5;
    body.add(tl);
    tail.push(tl);
    eyeAt = new THREE.Vector3(0.82, 0.98, 0);
    eyeS = 0.5;
    top = 1.35;
    flameAt.push(new THREE.Vector3(-0.2, 0.92, 0), new THREE.Vector3(0.2, 0.98, 0), new THREE.Vector3(0.55, 1.15, 0));
  } else if (kind === 'golem') {
    // ゴーレムの 影: 大きな 岩の 体・太い うで・胸に 光る 核
    size = 1.5;
    const torso = part(new THREE.BoxGeometry(0.9, 0.95, 1.05), 0, 1.15, 0);
    torso.rotation.z = -0.12;
    part(new THREE.BoxGeometry(0.55, 0.3, 0.75), -0.05, 0.62, 0);
    part(new THREE.BoxGeometry(0.4, 0.36, 0.42), 0.2, 1.78, 0);
    for (const sd of [-1, 1]) {
      part(sph(0.4), 0, 1.5, sd * 0.78, 1, 0.85, 1);
      const arm = new THREE.Group();
      arm.position.set(0, 1.45, sd * 0.86);
      part(new THREE.BoxGeometry(0.38, 0.8, 0.38), 0.05, -0.45, 0, 1, 1, 1, arm);
      part(sph(0.33), 0.1, -0.95, 0, 1, 0.9, 1, arm);
      body.add(arm);
      arms.push(arm);
      const leg = new THREE.Group();
      leg.position.set(0, 0.72, sd * 0.26);
      part(new THREE.BoxGeometry(0.4, 0.62, 0.4), 0, -0.36, 0, 1, 1, 1, leg);
      body.add(leg);
      legs.push(leg);
    }
    core = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0x6a8aff, transparent: true, opacity: 0.95, depthWrite: false, blending: add }));
    core.scale.setScalar(0.6);
    core.position.set(0.5, 1.2, 0);
    body.add(core);
    eyeAt = new THREE.Vector3(0.44, 1.82, 0);
    eyeCol = 0x7ad8ff;
    eyeS = 0.55;
    top = 2.25;
    flameAt.push(new THREE.Vector3(0, 1.85, 0.78), new THREE.Vector3(0, 1.85, -0.78), new THREE.Vector3(-0.1, 2.0, 0));
  } else if (kind === 'dragon') {
    // ドラゴンの 影(2026-11-30 企画者「ドラゴンの 見た目 ダサい」→ 作りなおし):
    // 長く しなる 首・角の ある 頭と あご・背中の とげ・骨の ある 大きな つばさ・先が とがった しっぽ。宙に 浮く
    size = 1.35;
    hover = 0.75;
    const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    part(sph(0.36), 0, 1.0, 0, 1.45, 0.95, 0.9);
    part(sph(0.26), 0.32, 1.06, 0, 1, 1.05, 1);
    part(taperTube([V(0.38, 1.08, 0), V(0.6, 1.36, 0), V(0.72, 1.62, 0), V(0.88, 1.76, 0)], 0.2, 0.1), 0, 0, 0);
    const head = new THREE.Group();
    head.position.set(0.92, 1.76, 0);
    body.add(head);
    part(sph(0.15), 0, 0, 0, 1.25, 0.95, 1, head);
    const snout = part(new THREE.CylinderGeometry(0.055, 0.1, 0.34, 12), 0.22, -0.01, 0, 1, 1, 1, head);
    snout.rotation.z = -Math.PI / 2;
    const jaw = part(new THREE.CylinderGeometry(0.035, 0.07, 0.3, 10), 0.18, -0.09, 0, 1, 1, 1, head);
    jaw.rotation.z = -Math.PI / 2 - 0.18;
    for (const sd of [-1, 1]) {
      part(taperTube([V(-0.04, 0.08, sd * 0.07), V(-0.2, 0.2, sd * 0.11), V(-0.4, 0.24, sd * 0.14)], 0.045, 0.006), 0, 0, 0, 1, 1, 1, head);
      part(sph(0.05), 0.08, 0.08, sd * 0.08, 1.6, 0.6, 1, head, false);
    }
    // 背中の とげ(首から しっぽの 付け根まで)
    for (const [x, y, k] of [[0.62, 1.55, 0.8], [0.48, 1.38, 0.9], [0.25, 1.32, 1.1], [0.02, 1.34, 1.2], [-0.22, 1.3, 1.1], [-0.42, 1.2, 0.9]]) {
      const sp = part(new THREE.ConeGeometry(0.045 * k, 0.17 * k, 8), x, y, 0);
      sp.rotation.z = 0.35;
    }
    // しっぽ: 4つの 節が つながって しなる・先は ひし形
    let parent: THREE.Object3D = body;
    const radii = [0.17, 0.13, 0.095, 0.065, 0.035];
    for (let i = 0; i < 4; i++) {
      const seg = new THREE.Group();
      if (i === 0) seg.position.set(-0.45, 0.95, 0);
      else seg.position.set(-0.32, 0, 0);
      seg.rotation.z = 0.14;
      part(taperTube([V(0.02, 0, 0), V(-0.34, 0, 0)], radii[i], radii[i + 1]), 0, 0, 0, 1, 1, 1, seg);
      parent.add(seg);
      tail.push(seg);
      parent = seg;
    }
    part(new THREE.OctahedronGeometry(0.13, 0), -0.4, 0, 0, 1.5, 0.35, 1, parent);
    // 足と うで(浮いて いるので たたむ)
    for (const sd of [-1, 1]) {
      part(sph(0.15), -0.22, 0.82, sd * 0.24, 1.2, 1, 0.8);
      part(taperTube([V(-0.2, 0.74, sd * 0.27), V(-0.12, 0.52, sd * 0.28), V(-0.28, 0.42, sd * 0.28)], 0.075, 0.035), 0, 0, 0);
      part(taperTube([V(0.32, 0.9, sd * 0.18), V(0.44, 0.72, sd * 0.2), V(0.52, 0.68, sd * 0.2)], 0.055, 0.025), 0, 0, 0);
    }
    // つばさ: うでの 骨 → 指の 骨 3本、その 間に まく(ふちが 弓なりに へこむ)
    const memM = new THREE.MeshStandardMaterial({ color: 0x1c0a2e, emissive: 0x3a0c6a, emissiveIntensity: 0.75, transparent: true, opacity: 0.9, side: THREE.DoubleSide, roughness: 0.6, depthWrite: false });
    for (const sd of [-1, 1]) {
      const sh = new THREE.Shape();
      sh.moveTo(0.1, 0);
      sh.lineTo(0.25, 0.55);
      sh.lineTo(0.05, 1.15);
      sh.quadraticCurveTo(-0.12, 0.98, -0.36, 1.0);
      sh.quadraticCurveTo(-0.38, 0.78, -0.62, 0.7);
      sh.quadraticCurveTo(-0.46, 0.5, -0.58, 0.34);
      sh.quadraticCurveTo(-0.36, 0.18, -0.42, 0);
      sh.lineTo(0.1, 0);
      const w = new THREE.Group();
      w.position.set(0.08, 1.24, sd * 0.2);
      const inner = new THREE.Group();
      inner.rotation.x = (sd * Math.PI) / 2;
      inner.scale.setScalar(1.35);
      w.add(inner);
      inner.add(new THREE.Mesh(new THREE.ShapeGeometry(sh, 16), memM));
      const edge = new THREE.Mesh(new THREE.ShapeGeometry(sh, 16), new THREE.MeshBasicMaterial({ color: 0x9a3aff, transparent: true, opacity: 0.22, side: THREE.DoubleSide, blending: add, depthWrite: false }));
      edge.scale.setScalar(1.04);
      inner.add(edge);
      const bone = (pts: THREE.Vector3[], r0: number, r1: number) => part(taperTube(pts, r0, r1), 0, 0, 0, 1, 1, 1, inner);
      bone([V(0.1, 0, 0), V(0.25, 0.55, 0), V(0.05, 1.15, 0)], 0.05, 0.028);
      for (const tip of [V(-0.36, 1.0, 0), V(-0.62, 0.7, 0), V(-0.58, 0.34, 0)]) bone([V(0.05, 1.15, 0), V((0.05 + tip.x) / 2 + 0.02, (1.15 + tip.y) / 2 + 0.03, 0), tip], 0.026, 0.008);
      const claw = part(new THREE.ConeGeometry(0.03, 0.12, 6), 0.09, 1.22, 0, 1, 1, 1, inner, false);
      claw.rotation.z = -0.4;
      body.add(w);
      wings.push(w);
    }
    mouth = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xff7a1a, transparent: true, opacity: 0.7, depthWrite: false, blending: add }));
    mouth.scale.setScalar(0.4);
    mouth.position.set(1.32, 1.72, 0);
    body.add(mouth);
    eyeAt = new THREE.Vector3(1.0, 1.84, 0);
    eyeCol = 0xff8a1a;
    eyeS = 0.42;
    top = 2.15;
    flameAt.push(new THREE.Vector3(0.02, 1.4, 0), new THREE.Vector3(-0.3, 1.3, 0), new THREE.Vector3(0.6, 1.68, 0));
  } else if (kind === 'knight') {
    // 影の 剣士(2026-11-30 企画者「悪魔 じゃなくて 影の 鎧を 着た 影の 剣士」): かぶとの すきまから 光る 目・とがった かざり・大きな 肩当て・胸当て・マント・長い 影の 剣
    size = 1.3;
    const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    const armor = new THREE.MeshStandardMaterial({ color: 0x1a1426, emissive: 0x2a1a50, emissiveIntensity: 0.7, roughness: 0.25, metalness: 0.8 });
    const plate = (geo: THREE.BufferGeometry, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, parent: THREE.Object3D = body): THREE.Mesh => {
      const m = new THREE.Mesh(geo, armor);
      m.position.set(x, y, z);
      m.scale.set(sx, sy, sz);
      parent.add(m);
      const r = new THREE.Mesh(geo, rimM);
      r.position.copy(m.position);
      r.scale.set(sx * 1.1, sy * 1.1, sz * 1.1);
      parent.add(r);
      return m;
    };
    // 足: すね当て と 鉄の くつ
    for (const sd of [-1, 1]) {
      part(taperTube([V(0, 0.92, sd * 0.15), V(0.04, 0.5, sd * 0.16), V(0, 0.12, sd * 0.16)], 0.1, 0.08), 0, 0, 0);
      plate(new THREE.BoxGeometry(0.16, 0.3, 0.14), 0.05, 0.32, sd * 0.16);
      plate(new THREE.BoxGeometry(0.26, 0.09, 0.14), 0.05, 0.05, sd * 0.16);
      plate(sph(0.09), 0.06, 0.55, sd * 0.16, 1, 0.8, 1);
    }
    // こし の よろい と 胴
    plate(new THREE.CylinderGeometry(0.27, 0.3, 0.2, 10), 0, 0.92, 0);
    part(sph(0.28), 0, 1.2, 0, 0.85, 1.05, 1.05);
    plate(new THREE.BoxGeometry(0.2, 0.42, 0.5), 0.12, 1.24, 0);
    plate(new THREE.CylinderGeometry(0.06, 0.06, 0.04, 8), 0.24, 1.3, 0, 1, 1, 1).rotation.z = Math.PI / 2;
    // マント(うしろに たれて ゆれる)
    const cape = new THREE.Group();
    cape.position.set(-0.2, 1.48, 0);
    const capeG = new THREE.PlaneGeometry(1.05, 0.62, 6, 6).translate(0, -0.52, 0);
    const cm = new THREE.Mesh(capeG, new THREE.MeshStandardMaterial({ color: 0x120818, emissive: 0x3a0a5a, emissiveIntensity: 0.6, side: THREE.DoubleSide, transparent: true, opacity: 0.92, depthWrite: false }));
    cm.rotation.set(0, Math.PI / 2, 0);
    cm.rotation.x = 0;
    cape.add(cm);
    cape.rotation.z = -0.18;
    body.add(cape);
    tail.push(cape);
    // かぶと: まるい かぶと・顔の 前に すきま・上に 長い かざり
    plate(sph(0.19), 0.04, 1.74, 0, 1.05, 1.05, 0.95);
    plate(new THREE.BoxGeometry(0.1, 0.22, 0.3), 0.18, 1.7, 0);
    part(taperTube([V(0.02, 1.9, 0), V(-0.12, 2.12, 0), V(-0.42, 2.2, 0)], 0.05, 0.01), 0, 0, 0);
    // うで: 大きな 肩当て・こて。右手(+z)に 長い 剣
    for (const sd of [-1, 1]) {
      plate(sph(0.17), 0, 1.5, sd * 0.36, 1.25, 0.8, 1.15);
      const arm = new THREE.Group();
      arm.position.set(0, 1.45, sd * 0.37);
      part(taperTube([V(0, 0, 0), V(0.06, -0.3, sd * 0.04), V(0.28, -0.42, 0)], 0.075, 0.06), 0, 0, 0, 1, 1, 1, arm);
      plate(new THREE.BoxGeometry(0.2, 0.12, 0.13), 0.3, -0.43, 0, 1, 1, 1, arm);
      if (sd > 0) {
        // 影の 剣: 黒い 刃に 紫の 光る ふち・つば・柄
        const sw = new THREE.Group();
        sw.position.set(0.34, -0.43, 0);
        sw.rotation.z = -0.25;
        const blade = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.11, 0.03).translate(0.62, 0, 0), new THREE.MeshStandardMaterial({ color: 0x0a0612, emissive: 0x3a1080, emissiveIntensity: 0.9, metalness: 0.9, roughness: 0.2 }));
        const edgeB = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.16, 0.015).translate(0.62, 0, 0), new THREE.MeshBasicMaterial({ color: 0xb06aff, transparent: true, opacity: 0.55, blending: add, depthWrite: false }));
        const guard = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.32, 0.07), armor);
        guard.position.x = 0.08;
        const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.2, 6).rotateZ(Math.PI / 2), armor);
        grip.position.x = -0.04;
        sw.add(blade, edgeB, guard, grip);
        arm.add(sw);
      }
      body.add(arm);
      arms.push(arm);
    }
    eyeAt = new THREE.Vector3(0.24, 1.75, 0);
    eyeCol = 0x9ae8ff;
    eyeS = 0.3;
    top = 2.35;
    flameAt.push(new THREE.Vector3(-0.08, 1.62, 0.36), new THREE.Vector3(-0.08, 1.62, -0.36), new THREE.Vector3(-0.42, 2.22, 0));
  } else {
    // 王さま ぷに の 影
    size = 1.6;
    part(sph(0.8), 0, 0.64, 0, 1, 0.8, 1);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      part(sph(0.3), Math.cos(a) * 0.62, 0.15, Math.sin(a) * 0.62, 1, 0.45, 1, body, false);
    }
    eyeAt = new THREE.Vector3(0.45, 0.85, 0);
    eyeCol = 0xffc23a;
    eyeS = 0.8;
    top = 1.75;
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      flameAt.push(new THREE.Vector3(Math.cos(a) * 0.35, 1.3, Math.sin(a) * 0.35));
    }
  }
  // 足もと: 黒い 影だまり + 回る 紫の 輪
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(1.9 * size, 1.9 * size), new THREE.MeshBasicMaterial({ map: glowTexture(), color: 0x000000, transparent: true, opacity: 0.85, depthWrite: false }));
  pool.rotation.x = -Math.PI / 2;
  pool.position.y = 0.03;
  g.add(pool);
  const ring = new THREE.Mesh(new THREE.PlaneGeometry(1.6 * size, 1.6 * size), new THREE.MeshBasicMaterial({ map: lightTexture('ring'), color: rimC, transparent: true, opacity: 0.6, depthWrite: false, blending: add }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.05;
  g.add(ring);
  const eyes = new THREE.Sprite(new THREE.SpriteMaterial({ map: shadowEyeTexture(), color: eyeCol, transparent: true, depthWrite: false, depthTest: false, blending: add }));
  eyes.scale.set(eyeS * 1.6, eyeS * 0.8, 1);
  eyes.position.copy(eyeAt);
  eyes.renderOrder = 7;
  body.add(eyes);
  const flames: THREE.Sprite[] = [];
  for (const [i, at] of flameAt.entries()) {
    const f = new THREE.Sprite(new THREE.SpriteMaterial({ map: lightTexture('flame'), color: tint ? (i % 2 ? 0xff7a1a : tint) : i % 2 ? 0x6a1aff : 0xb04aff, transparent: true, opacity: 0.8, depthWrite: false, blending: add }));
    f.userData.at = at;
    f.userData.ph = i / flameAt.length;
    body.add(f);
    flames.push(f);
  }
  const wisps: THREE.Sprite[] = [];
  for (let i = 0; i < 4; i++) {
    const w = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0x2a0a4a, transparent: true, opacity: 0.8, depthWrite: false }));
    w.userData.ph = i / 4;
    g.add(w);
    wisps.push(w);
  }
  // 体力の 棒(紫)
  const hpBg = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0x140a1e, transparent: true, opacity: 0.85, depthWrite: false, depthTest: false }));
  hpBg.center.set(0, 0.5);
  hpBg.scale.set(0.9 * Math.min(1.3, size), 0.09, 1);
  hpBg.renderOrder = 8;
  const hpFg = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0xb06aff, depthWrite: false, depthTest: false }));
  hpFg.center.set(0, 0.5);
  hpFg.renderOrder = 9;
  hpBg.position.set(-hpBg.scale.x / 2, top + 0.35 + hover, 0);
  hpFg.position.copy(hpBg.position);
  g.add(hpBg, hpFg);
  g.userData = { kind, body, legs, arms, wings, tail, flames, wisps, eyes, ring, hpFg, hpBg, top, hover, size, mouth, core } satisfies ShadowParts;
  return g;
}
const lightTexs = new Map<string, THREE.CanvasTexture>();
function lightTexture(name: string): THREE.CanvasTexture {
  const hit = lightTexs.get(name);
  if (hit) return hit;
  const c = document.createElement('canvas');
  const tall = name === 'pillar' || name === 'bolt' || name === 'flame';
  c.width = 128;
  c.height = tall ? 192 : 128;
  const g = c.getContext('2d')!;
  const W = c.width;
  const H = c.height;
  const glow = (x: number, y: number, r: number, a: number) => {
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(255,255,255,${a})`);
    gr.addColorStop(0.35, `rgba(255,255,255,${a * 0.55})`);
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, W, H);
  };
  const rays = (n: number, inner: number, outer: number, wd: number, a: number, jitter = 0.3) => {
    g.save();
    g.translate(W / 2, H / 2);
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * Math.PI * 2 + Math.sin(i * 7.3) * jitter;
      const len = outer * (0.6 + 0.4 * Math.abs(Math.sin(i * 3.1)));
      g.save();
      g.rotate(ang);
      const gr = g.createLinearGradient(inner, 0, len, 0);
      gr.addColorStop(0, `rgba(255,255,255,${a})`);
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr;
      g.beginPath();
      g.moveTo(inner, -wd);
      g.lineTo(len, 0);
      g.lineTo(inner, wd);
      g.closePath();
      g.fill();
      g.restore();
    }
    g.restore();
  };
  if (name === 'leaf') {
    // 光の 葉っぱ(2026-11-30 企画者「千花天幕 光の 葉っぱが 舞う」): アーモンド形 + まん中の すじ・ふちは ぼかし
    g.save();
    g.translate(W / 2, H / 2);
    g.rotate(-0.6);
    g.shadowColor = 'rgba(255,255,255,0.9)';
    g.shadowBlur = 10;
    const gr = g.createLinearGradient(0, -H * 0.4, 0, H * 0.4);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(1, 'rgba(255,255,255,0.55)');
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(0, -H * 0.4);
    g.quadraticCurveTo(W * 0.3, 0, 0, H * 0.4);
    g.quadraticCurveTo(-W * 0.3, 0, 0, -H * 0.4);
    g.fill();
    g.globalCompositeOperation = 'lighter';
    g.strokeStyle = 'rgba(255,255,255,0.9)';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(0, -H * 0.36);
    g.lineTo(0, H * 0.38);
    g.stroke();
    g.restore();
    const t = new THREE.CanvasTexture(c);
    lightTexs.set(name, t);
    return t;
  }
  if (name === 'flame') {
    // 炎の 形(2026-11-29 企画者「三角は やめよう。燃えてる みたいに」): 下が 丸く、上が ゆらいで 細く なる しずく形。外は ぼかし、中は 明るい 芯
    const flame = (sc: number, a: number, blur: number) => {
      g.save();
      // ぼかし(iPhone でも 効く 影の ぼかしを 使う)
      g.shadowColor = `rgba(255,255,255,${a})`;
      g.shadowBlur = blur * 3;
      const cx = W / 2;
      const by = H * 0.8;
      const r = W * 0.3 * sc;
      const top = H * (0.08 + (1 - sc) * 0.35);
      const gr = g.createLinearGradient(0, by + r, 0, top);
      gr.addColorStop(0, `rgba(255,255,255,${a})`);
      gr.addColorStop(0.55, `rgba(255,255,255,${a * 0.8})`);
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr;
      g.beginPath();
      g.moveTo(cx - r, by);
      g.bezierCurveTo(cx - r, by - r * 1.6, cx - r * 0.2, by - r * 2.2, cx + r * 0.15, top);
      g.bezierCurveTo(cx + r * 0.1, by - r * 1.6, cx + r * 1.05, by - r * 1.3, cx + r, by);
      g.arc(cx, by, r, 0, Math.PI);
      g.closePath();
      g.fill();
      g.restore();
    };
    flame(1, 0.75, 6);
    flame(0.62, 1, 3);
    const t = new THREE.CanvasTexture(c);
    lightTexs.set(name, t);
    return t;
  }
  switch (name.startsWith('ex_') ? 'burst' : name) {
    case 'bolt': {
      // いなずま(上から 下へ ぎざぎざ)。たて長
      g.globalCompositeOperation = 'lighter';
      const pts: [number, number][] = [];
      let x = W / 2;
      for (let y = 0; y <= H; y += H / 10) {
        pts.push([x, y]);
        x = W / 2 + (Math.random() - 0.5) * W * 0.45;
      }
      pts[pts.length - 1] = [W / 2, H];
      for (const [wd, a] of [[22, 0.18], [12, 0.35], [5, 1]] as const) {
        g.beginPath();
        pts.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py)));
        g.lineWidth = wd;
        g.strokeStyle = `rgba(255,255,255,${a})`;
        g.lineJoin = 'round';
        g.stroke();
      }
      break;
    }
    case 'slash': {
      // 三日月の 光(左へ ふくらむ。先が 細い)
      g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 14; i++) {
        const k = i / 13;
        g.beginPath();
        g.arc(W * 0.95, H / 2, W * 0.78 - k * 10, Math.PI * 0.62, Math.PI * 1.38);
        g.lineWidth = 2 + (1 - k) * 2;
        g.strokeStyle = `rgba(255,255,255,${0.12 + (1 - k) * 0.25})`;
        g.stroke();
      }
      g.beginPath();
      g.arc(W * 0.95, H / 2, W * 0.78, Math.PI * 0.7, Math.PI * 1.3);
      g.lineWidth = 4;
      g.strokeStyle = 'rgba(255,255,255,1)';
      g.stroke();
      break;
    }
    case 'spark':
      glow(W / 2, H / 2, 26, 1);
      rays(12, 6, 62, 3.5, 1);
      break;
    case 'burst':
      glow(W / 2, H / 2, 60, 0.75);
      glow(W / 2, H / 2, 22, 1);
      rays(16, 10, 64, 4, 0.8, 0.15);
      break;
    case 'star':
      glow(W / 2, H / 2, 18, 1);
      rays(4, 2, 62, 5, 1, 0);
      g.save();
      g.translate(W / 2, H / 2);
      g.rotate(Math.PI / 4);
      g.translate(-W / 2, -H / 2);
      rays(4, 2, 34, 3, 0.7, 0);
      g.restore();
      break;
    case 'pillar': {
      // 下(絵の 下)が 明るく、上へ 細く 消える
      const gr = g.createLinearGradient(0, H, 0, 0);
      gr.addColorStop(0, 'rgba(255,255,255,1)');
      gr.addColorStop(0.5, 'rgba(255,255,255,0.6)');
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr;
      // 2026-11-29 企画者「アッパーカット 三角 やめて」→ 三角(先が とがる)を やめ、はばが 同じ 丸い 光の 柱(横は ぼかし・上へ うすく)
      g.save();
      g.shadowColor = 'rgba(255,255,255,0.9)';
      g.shadowBlur = 14;
      g.beginPath();
      g.moveTo(W * 0.3, H);
      g.lineTo(W * 0.3, H * 0.12);
      g.quadraticCurveTo(W * 0.5, H * 0.02, W * 0.7, H * 0.12);
      g.lineTo(W * 0.7, H);
      g.closePath();
      g.fill();
      g.restore();
      g.globalCompositeOperation = 'lighter';
      const core = g.createLinearGradient(0, H, 0, 0);
      core.addColorStop(0, 'rgba(255,255,255,0.9)');
      core.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = core;
      g.fillRect(W * 0.43, H * 0.08, W * 0.14, H * 0.92);
      break;
    }
    case 'ring': {
      const gr = g.createRadialGradient(W / 2, H / 2, W * 0.32, W / 2, H / 2, W / 2);
      gr.addColorStop(0, 'rgba(255,255,255,0)');
      gr.addColorStop(0.7, 'rgba(255,255,255,1)');
      gr.addColorStop(0.85, 'rgba(255,255,255,0.5)');
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, W, H);
      break;
    }
    default:
      // smoke ほか: やわらかい 光の かたまり
      glow(W / 2, H / 2, 60, 0.55);
      glow(W * 0.4, H * 0.45, 30, 0.35);
      glow(W * 0.6, H * 0.58, 30, 0.35);
  }
  const t = new THREE.CanvasTexture(c);
  lightTexs.set(name, t);
  return t;
}

/** 床の タイル(はっきりした ふちの 石だたみ。2D の 地図のように) */
/** 2026-12-07 天空の城の 仮の 石(企画者の 絵が 来るまで)。floor = 床の 石だたみ・wall = 白い 石の 壁・top = 壁の 上 */
function skyTexture(kind: 'floor' | 'wall' | 'top'): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const base = kind === 'floor' ? '#cfd3e0' : kind === 'wall' ? '#eef0f6' : '#b8c2dc';
  g.fillStyle = base;
  g.fillRect(0, 0, 128, 128);
  // 石の ブロック(段ごとに ずらす)
  const rows = kind === 'floor' ? 4 : 5;
  const bh = 128 / rows;
  let seed = kind.length * 977;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let r = 0; r < rows; r++) {
    const bw = kind === 'floor' ? 32 : 42;
    for (let x = -((r % 2) * bw) / 2; x < 128; x += bw) {
      const l = 0.9 + rnd() * 0.16;
      g.fillStyle = `rgba(${Math.round(120 * l)},${Math.round(128 * l)},${Math.round(150 * l)},0.13)`;
      g.fillRect(x + 2, r * bh + 2, bw - 4, bh - 4);
      g.strokeStyle = kind === 'top' ? '#8a94b4' : '#9aa0b8';
      g.lineWidth = 2;
      g.strokeRect(x + 1, r * bh + 1, bw - 2, bh - 2);
    }
  }
  if (kind === 'wall') {
    // 上の ふちに 金色の 線
    g.fillStyle = '#e8c45a';
    g.fillRect(0, 0, 128, 6);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

function tileTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = '#e6dcef';
  g.fillRect(0, 0, 64, 64);
  g.fillStyle = '#d4c6e2';
  g.fillRect(4, 4, 26, 26);
  g.fillRect(34, 34, 26, 26);
  g.strokeStyle = '#7a6a8c';
  g.lineWidth = 3;
  g.strokeRect(1.5, 1.5, 61, 61);
  g.beginPath();
  g.moveTo(32, 0);
  g.lineTo(32, 64);
  g.moveTo(0, 32);
  g.lineTo(64, 32);
  g.lineWidth = 2;
  g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** ワールド2 の 床(2026-12-02 企画者「公園 みたいな 感じ だから 床は 草むら じゃなくて レンガ」)。明るい レンガの 石だたみ【仮】 */
function grassTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = '#b88a68';
  g.fillRect(0, 0, 64, 64);
  const cols = ['#d8a882', '#cc9a74', '#e0b28c', '#c89470'];
  for (let r = 0; r < 4; r++)
    for (let k = 0; k < 3; k++) {
      const x = k * 32 - (r % 2) * 16;
      g.fillStyle = cols[(r * 3 + k) % cols.length];
      g.fillRect(x + 1, r * 16 + 1, 30, 14);
      g.fillRect(x + 1 + 64, r * 16 + 1, 30, 14);
    }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.NearestFilter;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
/** ワールド2 の 生けがき(上 = 明るい 葉・横 = 濃い 葉) */
function hedgeTexture(top: boolean): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = top ? '#4aa83a' : '#2f7a2a';
  g.fillRect(0, 0, 64, 64);
  let seed = top ? 7 : 11;
  const r = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
  for (let i = 0; i < 40; i++) {
    g.fillStyle = i % 2 ? (top ? '#62c048' : '#3c8f32') : top ? '#3a9030' : '#24601f';
    g.beginPath();
    g.arc(r() * 64, r() * 64, 3 + r() * 4, 0, Math.PI * 2);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.NearestFilter;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
/** ワールド2 の 置き物(木・花だん・ベンチ)【仮】 */
function fieldProp(kind: string, seed: number): THREE.Group {
  const g = new THREE.Group();
  const lam = (c: number) => new THREE.MeshLambertMaterial({ color: c });
  if (kind === 'tree') {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 1.2, 8), lam(0x7a4a2a));
    trunk.position.y = 0.6;
    g.add(trunk);
    const s = 0.9 + (seed % 5) * 0.08;
    for (const [x, y, z, r] of [[0, 1.9, 0, 0.95], [-0.45, 1.55, 0.2, 0.65], [0.45, 1.6, 0.15, 0.7], [0, 2.45, 0, 0.6]] as const) {
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(r * s, 10, 8), lam(seed % 2 ? 0x3e9a34 : 0x4aa83e));
      leaf.position.set(x, y * s, z);
      leaf.castShadow = true;
      g.add(leaf);
    }
  } else if (kind === 'flower') {
    const bed = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.35, 1.7), lam(0x9a6a4a));
    bed.position.y = 0.17;
    g.add(bed);
    const soil = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.05, 1.5), lam(0x5a3a2a));
    soil.position.y = 0.36;
    g.add(soil);
    const cols = [0xff6a8a, 0xffd23a, 0xffffff, 0xb08aff, 0xff9a3a];
    for (let i = 0; i < 9; i++) {
      const f = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), lam(cols[(seed + i) % cols.length]));
      f.position.set(-0.5 + (i % 3) * 0.5, 0.5, -0.5 + Math.floor(i / 3) * 0.5);
      g.add(f);
    }
  } else {
    const wood = lam(0xb07a4a);
    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.12, 0.55), wood);
    seat.position.y = 0.5;
    const back = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.45, 0.1), wood);
    back.position.set(0, 0.85, -0.25);
    g.add(seat, back);
    for (const x of [-0.75, 0.75]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.5, 0.5), lam(0x3a3a44));
      leg.position.set(x, 0.25, 0);
      g.add(leg);
    }
  }
  return g;
}
/** ワールド2 の たての 門(立体の 木の さく。上から 見ても 門に 見える。鍵の 門は 金の 南京錠) */
function woodFence(lock: boolean): THREE.Group {
  const g = new THREE.Group();
  const wood = new THREE.MeshLambertMaterial({ color: 0xe0a060 });
  const dark = new THREE.MeshLambertMaterial({ color: 0x5a3418 });
  const iron = new THREE.MeshLambertMaterial({ color: 0x4a4a52 });
  const box = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number) => {
    // 黒い ふち(少し 大きい 箱)+ 木
    const o = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, h + 0.08, d + 0.08), dark);
    o.position.set(x, y, z);
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    b.position.set(x, y, z);
    b.castShadow = true;
    g.add(o, b);
  };
  // 上から 見る ので、生けがきの はば いっぱいの 板を すき間の 長さ ぶん ならべる(板の 上と 手前が 見える)
  const W = CELL * 0.85;
  for (const z of [-CELL * 1.5, CELL * 1.5]) {
    box(W + 0.2, 2.1, 0.6, wood, 0, 1.05, z);
    box(W + 0.4, 0.35, 0.8, new THREE.MeshLambertMaterial({ color: 0x9a9aa0 }), 0, 0.17, z);
  }
  for (let k = 0; k < 7; k++) box(W, 1.6 - (k % 2) * 0.12, 0.5, wood, 0, 0.8, -CELL * 1.5 + 0.75 + k * 0.65);
  // 横木(上を 通る 2本)と 鉄の 金具
  for (const x of [-W * 0.3, W * 0.3]) box(0.28, 0.22, CELL * 3, wood, x, 1.72, 0);
  for (const z of [-CELL * 0.8, CELL * 0.8]) box(W * 0.8, 0.12, 0.3, iron, 0, 1.86, z);
  if (lock) {
    const gold = new THREE.MeshLambertMaterial({ color: 0xffd23a, emissive: 0x6a4a00 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.5, 0.55), gold);
    body.position.set(0, 2.1, 0.3);
    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.06, 8, 16, Math.PI), gold);
    loop.position.set(0, 2.35, 0.3);
    g.add(body, loop);
  }
  return g;
}
/** ワールド2 の 門(木の さく)。鐘の ゾーンは 上に 小さな 金の 鐘 */
function woodGate(mark: '' | 'bell' | 'key'): THREE.Group {
  const g = new THREE.Group();
  const wood = new THREE.MeshLambertMaterial({ color: 0x9a6a3a });
  for (let k = -1; k <= 1; k++) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.35, 1.8, 0.35), wood);
    post.position.set(0, 0.9, k * 2.2);
    g.add(post);
  }
  for (const y of [0.5, 1.2]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.25, 6.4), wood);
    bar.position.set(0, y, 0);
    g.add(bar);
  }
  if (mark === 'bell') {
    const b = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.45, 10), new THREE.MeshLambertMaterial({ color: 0xffc83a, emissive: 0x6a4a00 }));
    b.position.set(0, 2.1, 0);
    g.add(b);
  }
  if (mark === 'key') {
    // 金の 南京錠
    const gold = new THREE.MeshLambertMaterial({ color: 0xffd23a, emissive: 0x6a4a00 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.45, 0.55), gold);
    body.position.set(0.15, 0.85, 0);
    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.05, 8, 16, Math.PI), gold);
    loop.rotation.y = Math.PI / 2;
    loop.position.set(0.15, 1.08, 0);
    g.add(body, loop);
  }
  return g;
}
/** ワールド2 の 水の かべ(噴水の 水が 道を ふさぐ) */
function waterWall(): THREE.Group {
  const g = new THREE.Group();
  const basin = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.8, 0.5, 20), new THREE.MeshLambertMaterial({ color: 0xc8c0b8 }));
  basin.scale.z = 2.2;
  basin.position.y = 0.25;
  g.add(basin);
  const mat = new THREE.MeshLambertMaterial({ color: 0x6ac8ff, emissive: 0x1a5aa0, transparent: true, opacity: 0.75 });
  const water: THREE.Mesh[] = [];
  for (let k = -2; k <= 2; k++) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.55, 2.2, 10), mat);
    col.position.set(0, 0.9, k * 1.2);
    g.add(col);
    water.push(col);
  }
  g.userData.water = water;
  return g;
}
/** 鐘(柱の 上に 金の 鐘) */
function bellMesh(): { g: THREE.Group; mat: THREE.MeshLambertMaterial } {
  const g = new THREE.Group();
  const wood = new THREE.MeshLambertMaterial({ color: 0x8a5a2a });
  for (const x of [-0.55, 0.55]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.4, 0.18), wood);
    p.position.set(x, 1.2, 0);
    g.add(p);
  }
  const top = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.18, 0.3), wood);
  top.position.y = 2.4;
  g.add(top);
  const mat = new THREE.MeshLambertMaterial({ color: 0xffc83a, emissive: 0x6a4a00 });
  const hang = new THREE.Group();
  hang.position.y = 2.3;
  const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.48, 0.7, 14, 1, true), mat);
  bell.position.y = -0.45;
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat);
  cap.position.y = -0.1;
  hang.add(bell, cap);
  g.add(hang);
  g.userData.bell = hang;
  return { g, mat };
}
/** 噴水の 元栓(柱に 赤い ハンドル。しめると 緑) */
function valveMesh(): { g: THREE.Group; wheel: THREE.Object3D; mat: THREE.MeshLambertMaterial } {
  const g = new THREE.Group();
  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 1.0, 10), new THREE.MeshLambertMaterial({ color: 0x8a92a0 }));
  pipe.position.y = 0.5;
  g.add(pipe);
  const mat = new THREE.MeshLambertMaterial({ color: 0xd83a3a, emissive: 0x401010 });
  const wheel = new THREE.Group();
  wheel.position.set(0, 1.1, 0.2);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.08, 8, 20), mat);
  wheel.add(ring);
  for (const a of [0, Math.PI / 2]) {
    const sp = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.08, 0.08), mat);
    sp.rotation.z = a;
    wheel.add(sp);
  }
  g.add(wheel);
  return { g, wheel, mat };
}

/** 壁(れんが) */
function wallTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = '#bfb0d8';
  g.fillRect(0, 0, 64, 64);
  g.strokeStyle = '#5a4a72';
  g.lineWidth = 3;
  for (let r = 0; r < 4; r++) {
    const y = r * 16;
    g.beginPath();
    g.moveTo(0, y + 1.5);
    g.lineTo(64, y + 1.5);
    g.stroke();
    for (let x = (r % 2) * 16; x < 64; x += 32) {
      g.beginPath();
      g.moveTo(x + 1.5, y);
      g.lineTo(x + 1.5, y + 16);
      g.stroke();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** 数字の 絵(ダメージ) */
/** スタンプの ふきだし(絵が ある 時は 絵)【仮】 */
const stampTexCache = new Map<string, THREE.Texture>();
function stampTexture(st: Stamp): THREE.Texture {
  const key = st.file ?? st.text;
  const hit = stampTexCache.get(key);
  if (hit) return hit;
  let t: THREE.Texture;
  if (st.file) {
    t = new THREE.TextureLoader().load(assetUrl(st.file));
    t.colorSpace = THREE.SRGBColorSpace;
  } else {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 128;
    const g = c.getContext('2d')!;
    g.fillStyle = '#fffdf4';
    g.strokeStyle = '#16101c';
    g.lineWidth = 8;
    g.beginPath();
    g.roundRect(8, 8, 240, 88, 30);
    g.moveTo(112, 96);
    g.lineTo(128, 120);
    g.lineTo(146, 96);
    g.fill();
    g.stroke();
    g.fillStyle = '#fffdf4';
    g.fillRect(114, 88, 30, 12);
    g.font = `900 ${st.text.length > 5 ? 34 : 40}px sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineWidth = 7;
    g.strokeStyle = '#16101c';
    g.strokeText(st.text, 128, 54);
    g.fillStyle = st.color;
    g.fillText(st.text, 128, 54);
    t = new THREE.CanvasTexture(c);
  }
  stampTexCache.set(key, t);
  return t;
}
function numberTexture(s: string, color: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const g = c.getContext('2d')!;
  g.font = `900 ${s.length > 4 ? 40 : 44}px sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineWidth = 8;
  g.strokeStyle = '#16101c';
  g.strokeText(s, 128, 34);
  g.fillStyle = color;
  g.fillText(s, 128, 34);
  return new THREE.CanvasTexture(c);
}

/** 属性の 色(MONZ RUMBLE と 同じ) */
const EL_HEX: Record<string, number> = { 炎: 0xff6a2a, 水: 0x3aa8ff, 自然: 0x6ad04a, 雷: 0xffd23a, 光: 0xfff2a0, 闇: 0xa05aff, 無: 0xe0e0f0 };

/** 技の 光(冒険用の 見た目。2026-11-07 企画者「冒険では 技の エフェクトを 変えていこう」)。t: 0→1 で 形を 変える */
interface Fx {
  obj: THREE.Object3D;
  mats: THREE.Material[];
  t: number;
  life: number;
  tick: (k: number) => void;
}

/** ランクの 色(D 灰・C 緑・B 青・A 紫・S 金) */
export const RANK_HEX: Record<Rank, number> = { D: 0x9a9aa8, C: 0x4ad06a, B: 0x3a9aff, A: 0xb04aff, S: 0xffc830 };

interface Pop {
  obj: THREE.Sprite;
  t: number;
  life: number;
  vy: number;
  grow: number;
}

/** 【仮】モブ: まるい 体に 角と 目(企画者の モブが できたら 入れかえ) */
/** 敵の 絵(種類ごと)。h: 絵の 高さ・fly: 宙に 浮く */
interface MobArt {
  tex: THREE.Texture;
  /** 左右 反転した 絵(スプライトは 大きさを マイナスに しても 反転しないので 別に 持つ) */
  flip: THREE.Texture;
  /** ミミックが 化けて いる 間の 絵(ゴミ箱) */
  sleep?: THREE.Texture;
  /** 怒った 絵(右向き・左向き)。連れて いかない を 選んだ 亀(2026-12-13 企画者の 絵) */
  angry?: [THREE.Texture, THREE.Texture];
  h: number;
  fly: boolean;
}
/** 絵の ある 敵(企画者の 絵が とどいたら ここに 足す) */
/** 敵の 絵の ファイル(牧場の 画面で 使う) */
export function mobArtFile(kind: string): string | undefined {
  return MOB_ART[kind]?.file;
}
const MOB_ART: Record<string, { file: string; h: number; fly: boolean }> = {
  slime: { file: 'assets/adventure/mob_slime.webp', h: 1.5, fly: false },
  kingslime: { file: 'assets/adventure/mob_kingslime.webp', h: 3.6, fly: false },
  troll: { file: 'assets/adventure/mob_troll.webp', h: 4.2, fly: false },
  ghost: { file: 'assets/adventure/mob_ghost.webp', h: 1.5, fly: true },
  spider: { file: 'assets/adventure/mob_spider.webp', h: 1.5, fly: false },
  mimic: { file: 'assets/adventure/mob_mimic.webp', h: 1.7, fly: false },
  shroom: { file: 'assets/adventure/mob_shroom.webp', h: 1.6, fly: false },
  skele: { file: 'assets/adventure/mob_skele.webp', h: 1.8, fly: false },
  golem: { file: 'assets/adventure/mob_golem.webp', h: 2.7, fly: false },
  ratz: { file: 'assets/adventure/mob_ratz.webp', h: 1.2, fly: false },
  pige: { file: 'assets/adventure/mob_pige.webp', h: 1.4, fly: true },
  batz: { file: 'assets/adventure/mob_batz.webp', h: 1.2, fly: true },
  // ワールド2(2026-12-02 企画者の 絵)
  acorn: { file: 'assets/adventure/mob_acorn.webp', h: 1.5, fly: false },
  ducky: { file: 'assets/adventure/mob_ducky.webp', h: 1.5, fly: false },
  beez: { file: 'assets/adventure/mob_beez.webp', h: 1.2, fly: true },
  statue: { file: 'assets/adventure/mob_statue.webp', h: 2.7, fly: false },
  armorbug: { file: 'assets/adventure/mob_armorbug.webp', h: 1.6, fly: false },
  bubble: { file: 'assets/adventure/mob_bubble.webp', h: 1.5, fly: true },
  pixie: { file: 'assets/adventure/mob_pixie.webp', h: 1.4, fly: true },
  // ワールド3(2026-12-04 企画者の 絵)
  fugu: { file: 'assets/adventure/mob_fugu.webp', h: 1.5, fly: false },
  kani: { file: 'assets/adventure/mob_kani.webp', h: 1.7, fly: false },
  kurage: { file: 'assets/adventure/mob_kurage.webp', h: 1.6, fly: true },
  tako: { file: 'assets/adventure/mob_tako.webp', h: 1.5, fly: false },
  utsubo: { file: 'assets/adventure/mob_utsubo.webp', h: 1.6, fly: false },
  hotate: { file: 'assets/adventure/mob_hotate.webp', h: 1.6, fly: false },
  ebi: { file: 'assets/adventure/mob_ebi.webp', h: 1.8, fly: false },
  umibozu: { file: 'assets/adventure/mob_umibozu.webp', h: 2.8, fly: false },
  tatsu: { file: 'assets/adventure/mob_tatsu.webp', h: 1.7, fly: false },
  same: { file: 'assets/adventure/mob_same.webp', h: 2.0, fly: false },
  // ワールド3 の レア(2026-12-04 企画者の 絵)
  goldfugu: { file: 'assets/adventure/mob_goldfugu.webp', h: 1.5, fly: false },
  shinju: { file: 'assets/adventure/mob_shinju.webp', h: 1.9, fly: false },
  // 2026-12-13 ワールド3 の 亀【仮】(Claude の 仮の 絵。企画者の 絵が 来たら 入れかえ)
  kame: { file: 'assets/adventure/mob_kame.webp', h: 2.2, fly: false },
  // ワールド4(2026-12-13 企画者の 絵)
  kumowata: { file: 'assets/adventure/mob_kumowata.webp', h: 1.5, fly: true },
  tsumuji: { file: 'assets/adventure/mob_tsumuji.webp', h: 1.7, fly: true },
  karappo: { file: 'assets/adventure/mob_karappo.webp', h: 2.0, fly: false },
  rappa: { file: 'assets/adventure/mob_rappa.webp', h: 1.8, fly: false },
  kaminari: { file: 'assets/adventure/mob_kaminari.webp', h: 1.4, fly: true },
  tatemon: { file: 'assets/adventure/mob_tatemon.webp', h: 2.0, fly: false },
  fusen: { file: 'assets/adventure/mob_fusen.webp', h: 1.5, fly: true },
  zenmai: { file: 'assets/adventure/mob_zenmai.webp', h: 1.4, fly: true },
  hata: { file: 'assets/adventure/mob_hata.webp', h: 1.5, fly: true },
  kujira: { file: 'assets/adventure/mob_kujira.webp', h: 2.6, fly: true },
  garg_r: { file: 'assets/adventure/mob_garg_r.webp', h: 3.6, fly: true },
  garg_b: { file: 'assets/adventure/mob_garg_b.webp', h: 3.6, fly: true },
  raiwashi: { file: 'assets/adventure/mob_raiwashi.webp', h: 4.6, fly: true },
  // ワールド5(2026-12-15 企画者の 絵)。大きさ【仮】
  kageboshi: { file: 'assets/adventure/mob_kageboshi.webp', h: 1.6, fly: true },
  rosoku: { file: 'assets/adventure/mob_rosoku.webp', h: 1.6, fly: false },
  kanoke: { file: 'assets/adventure/mob_kanoke.webp', h: 1.7, fly: false },
  kusari: { file: 'assets/adventure/mob_kusari.webp', h: 1.6, fly: false },
  kasegolem: { file: 'assets/adventure/mob_kasegolem.webp', h: 2.2, fly: false },
  mirror: { file: 'assets/adventure/mob_mirror.webp', h: 1.5, fly: true },
  nabe: { file: 'assets/adventure/mob_nabe.webp', h: 1.7, fly: false },
  kamakiri: { file: 'assets/adventure/mob_kamakiri.webp', h: 1.9, fly: false },
  karakasa: { file: 'assets/adventure/mob_karakasa.webp', h: 1.6, fly: true },
  kinkagi: { file: 'assets/adventure/mob_kinkagi.webp', h: 1.4, fly: false },
};
/** 【仮】絵が とどくまでの 仮の 形(色・大きさ・形) */
const MOB_LOOK: Record<MobKind, { color: number; size: number; shape: 'ball' | 'flat' | 'can' | 'block' | 'cap'; ghost?: boolean }> = {
  kame: { color: 0x4aa86a, size: 1.1, shape: 'flat' },
  slime: { color: 0x9a4ae0, size: 1, shape: 'flat' },
  ratz: { color: 0x8a8a96, size: 0.75, shape: 'ball' },
  pige: { color: 0x7a7aa8, size: 0.7, shape: 'ball' },
  batz: { color: 0x6a2aa8, size: 0.65, shape: 'ball' },
  ghost: { color: 0x8ae8ff, size: 0.8, shape: 'ball', ghost: true },
  spider: { color: 0x2a1a3a, size: 1.05, shape: 'flat' },
  mimic: { color: 0x5a6a62, size: 1, shape: 'can' },
  shroom: { color: 0xff5ab0, size: 0.9, shape: 'cap' },
  skele: { color: 0xeae6d8, size: 0.85, shape: 'ball' },
  golem: { color: 0xa0583a, size: 1.45, shape: 'block' },
  kingslime: { color: 0x8a3ad0, size: 2.6, shape: 'flat' },
  troll: { color: 0x7a9070, size: 2.6, shape: 'block' },
  // ワールド2【仮】(絵が とどくまで)
  fountking: { color: 0xb8c8d8, size: 2.6, shape: 'can' },
  titan: { color: 0xa8a898, size: 2.8, shape: 'block' },
  acorn: { color: 0xa0683a, size: 0.8, shape: 'ball' },
  ducky: { color: 0xffe04a, size: 0.8, shape: 'ball' },
  beez: { color: 0xffc02a, size: 0.6, shape: 'ball' },
  sprinky: { color: 0x6ac8ff, size: 0.85, shape: 'can' },
  statue: { color: 0xb8b8c0, size: 1.4, shape: 'block' },
  armorbug: { color: 0x3a5a8a, size: 1.1, shape: 'flat' },
  bubble: { color: 0xbfe8ff, size: 0.9, shape: 'ball', ghost: true },
  pixie: { color: 0xff9ad8, size: 0.6, shape: 'ball' },
  fugu: { color: 0x3a4a9a, size: 0.85, shape: 'ball' },
  kani: { color: 0xe0402a, size: 1.0, shape: 'flat' },
  kurage: { color: 0x8ae8ff, size: 0.85, shape: 'cap', ghost: true },
  tako: { color: 0xe04a6a, size: 0.8, shape: 'ball' },
  utsubo: { color: 0x3a5ad0, size: 0.9, shape: 'flat' },
  hotate: { color: 0xe8c8d8, size: 1, shape: 'can' },
  ebi: { color: 0xe0402a, size: 0.95, shape: 'ball' },
  umibozu: { color: 0x4aa8e8, size: 1.5, shape: 'block', ghost: true },
  tatsu: { color: 0xf0a030, size: 0.85, shape: 'ball' },
  same: { color: 0x4a5a8a, size: 1.1, shape: 'ball' },
  goldfugu: { color: 0xffd84a, size: 0.85, shape: 'ball' },
  onigani: { color: 0xd0302a, size: 2.6, shape: 'flat' },
  ryuo: { color: 0x3ab8b0, size: 2.6, shape: 'can' },
  koryu: { color: 0xe04a9a, size: 2.4, shape: 'can' },
  shinju: { color: 0xe8b8ff, size: 1, shape: 'can' },
  kumowata: { color: 0xf0f4ff, size: 0.8, shape: 'ball' },
  tsumuji: { color: 0x5ab0f0, size: 0.85, shape: 'ball' },
  karappo: { color: 0xc8c8d8, size: 0.95, shape: 'can' },
  rappa: { color: 0xffd23a, size: 0.85, shape: 'ball' },
  kaminari: { color: 0xffe04a, size: 0.75, shape: 'ball' },
  tatemon: { color: 0xb0b0b8, size: 1.3, shape: 'block' },
  fusen: { color: 0xff8ab8, size: 0.85, shape: 'ball' },
  zenmai: { color: 0x3a5ad0, size: 0.75, shape: 'ball' },
  hata: { color: 0x2a3ad0, size: 0.85, shape: 'flat' },
  kujira: { color: 0xeef0ff, size: 1.6, shape: 'ball' },
  garg_r: { color: 0xa0a0a8, size: 2.2, shape: 'block' },
  garg_b: { color: 0xa0a0a8, size: 2.2, shape: 'block' },
  raiwashi: { color: 0x2a2a6a, size: 2.6, shape: 'ball' },
  kageboshi: { color: 0x2a1a3a, size: 0.85, shape: 'cap', ghost: true },
  rosoku: { color: 0xf0e8d8, size: 0.85, shape: 'can' },
  kanoke: { color: 0x6a3a8a, size: 1.0, shape: 'block' },
  kusari: { color: 0x6a1a2a, size: 0.85, shape: 'ball' },
  kasegolem: { color: 0x8a8a90, size: 1.3, shape: 'block' },
  mirror: { color: 0xc8b8ff, size: 0.8, shape: 'flat' },
  nabe: { color: 0x3a3a3a, size: 1.0, shape: 'can' },
  kamakiri: { color: 0x7a3a9a, size: 1.0, shape: 'cap' },
  karakasa: { color: 0x9a3ab0, size: 0.85, shape: 'cap' },
  kinkagi: { color: 0xffd23a, size: 0.7, shape: 'ball' },
  kagami: { color: 0xb8a8e8, size: 2.0, shape: 'cap' },
  kagamic: { color: 0xb8a8e8, size: 2.0, shape: 'cap', ghost: true },
  maou: { color: 0x2a1a1a, size: 2.4, shape: 'block' },
  maou2: { color: 0x2a1a1a, size: 3.0, shape: 'block' },
};

class MobView {
  readonly root = new THREE.Group();
  private body: THREE.Mesh;
  private mat: THREE.MeshToonMaterial;
  private bar: THREE.Mesh;
  private barBg: THREE.Mesh;
  private deadT = 0;
  /** 敵の 絵(2026-11-24〜 企画者の 絵が ある 種類だけ。カメラの ほうを 向く 板) */
  private art: THREE.Sprite | null = null;
  private rightTex: THREE.Texture | null = null;
  private flipTex: THREE.Texture | null = null;
  private sleepTex: THREE.Texture | null = null;
  private angryTex: [THREE.Texture, THREE.Texture] | null = null;
  private artMat: THREE.SpriteMaterial | null = null;
  private artH = 1.7;
  private fly = false;
  private shadow: THREE.Mesh | null = null;
  private base = 0x8a3ac8;
  private size = 1;
  private baseY = 0.5;
  private flyLook = false;
  private sy0 = 0.85;
  private crown: THREE.Mesh | null = null;
  private lastX = 0;
  private lastZ = 0;
  private lastT = 0;
  private walkW = 0;
  private walkPh = Math.random() * 6;
  constructor(grad: THREE.Texture, art: MobArt | null = null, kind: MobKind = 'slime') {
    const L = MOB_LOOK[kind] ?? MOB_LOOK.slime;
    this.base = L.color;
    this.size = L.size;
    this.flyLook = !!MOB_KINDS[kind]?.fly;
    this.mat = new THREE.MeshToonMaterial({ color: L.color, gradientMap: grad, transparent: !!L.ghost, opacity: L.ghost ? 0.75 : 1 });
    const geo = L.shape === 'can' ? new THREE.CylinderGeometry(0.42, 0.36, 1.0, 16) : L.shape === 'block' ? new THREE.BoxGeometry(0.9, 1.0, 0.9) : new THREE.SphereGeometry(0.5, 16, 12);
    this.sy0 = L.shape === 'flat' ? 0.6 : L.shape === 'ball' || L.shape === 'cap' ? 0.85 : 1;
    this.body = new THREE.Mesh(geo, this.mat);
    this.baseY = (L.shape === 'can' || L.shape === 'block' ? 0.5 : 0.5 * this.sy0) * L.size + (this.flyLook ? 0.8 : 0);
    this.body.position.y = this.baseY;
    this.body.scale.y = this.sy0;
    this.body.castShadow = true;
    this.root.add(this.body);
    const outline = new THREE.Mesh(this.body.geometry, new THREE.MeshBasicMaterial({ color: 0x16101c, side: THREE.BackSide }));
    outline.scale.setScalar(1.08);
    this.body.add(outline);
    const horn = new THREE.MeshToonMaterial({ color: 0xffb03a, gradientMap: grad });
    for (const s of [-1, 1]) {
      const h = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.4, 8), horn);
      h.position.set(0.1, 0.55, s * 0.28);
      h.rotation.x = s * 0.5;
      this.body.add(h);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), new THREE.MeshBasicMaterial({ color: 0xfff27a }));
      eye.position.set(0.52, 0.12, s * 0.2);
      this.body.add(eye);
    }
    if (kind === 'kingslime' && !art) {
      // 【仮】金の 王冠
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.28, 0.3, 5, 1, true), new THREE.MeshToonMaterial({ color: 0xffd23a, gradientMap: grad, side: THREE.DoubleSide }));
      crown.rotation.z = 0.35;
      this.crown = crown;
      this.root.add(crown);
    }
    if (L.shape === 'cap') {
      // キノコの かさ
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.62, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshToonMaterial({ color: 0xff2a8a, gradientMap: grad }));
      cap.position.y = 0.3;
      this.body.add(cap);
    }
    if (this.flyLook && !art) {
      // 床の 影(浮いて いる 敵)
      const sh = new THREE.Mesh(new THREE.CircleGeometry(0.4 * L.size, 20), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false }));
      sh.rotation.x = -Math.PI / 2;
      sh.position.y = 0.04;
      this.root.add(sh);
    }
    // 【仮】名前(絵が とどくまで 見分けやすく)
    const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: numberTexture(MOB_KINDS[kind]?.name ?? '', '#ffffff'), transparent: true, depthTest: false }));
    tag.scale.set(2.0, 0.5, 1);
    tag.renderOrder = 9;
    tag.position.y = this.baseY + 0.75 * L.size + 0.35;
    this.root.add(tag);
    this.barBg = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.14), new THREE.MeshBasicMaterial({ color: 0x16101c, depthTest: false }));
    this.bar = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.08), new THREE.MeshBasicMaterial({ color: 0xff4a6a, depthTest: false }));
    this.barBg.renderOrder = 10;
    this.bar.renderOrder = 11;
    this.barBg.position.y = this.bar.position.y = tag.position.y + 0.35;
    this.root.add(this.barBg, this.bar);
    if (art) {
      this.body.visible = false;
      this.artMat = new THREE.SpriteMaterial({ map: art.tex, transparent: true, alphaTest: 0.1 });
      this.rightTex = art.tex;
      this.flipTex = art.flip;
      this.sleepTex = art.sleep ?? null;
      this.angryTex = art.angry ?? null;
      this.art = new THREE.Sprite(this.artMat);
      this.art.center.set(0.5, 0);
      this.artH = art.h;
      this.fly = art.fly;
      this.root.add(this.art);
      // 床の 影(飛ぶ 敵が どこに いるか わかるように)
      this.shadow = new THREE.Mesh(new THREE.CircleGeometry(0.45, 20), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false }));
      this.shadow.rotation.x = -Math.PI / 2;
      this.shadow.position.y = 0.04;
      this.root.add(this.shadow);
      tag.visible = false;
      const top = (this.fly ? 0.7 : 0) + this.artH + 0.15;
      this.barBg.position.y = this.bar.position.y = top;
    }
  }
  private updateArt(m: Actor, now: number, sx: number, sy: number): void {
    const sp = this.art!;
    const mat = this.artMat!;
    const tex = mat.map!;
    const img = tex.image as { width?: number; height?: number } | null;
    const aspect = img?.width && img?.height ? img.width / img.height : 1;
    // 絵は 右向き。左へ 動く ときは 左右を 反転
    const left = Math.cos(m.face) < 0;
    // ミミック: 気づくまで 置き物の ゴミ箱の 絵(2026-11-26 企画者の 絵)
    const want = this.sleepTex && !m.awake ? this.sleepTex : this.angryTex && m.calm === false ? this.angryTex[left ? 1 : 0] : left ? this.flipTex! : this.rightTex!;
    if (mat.map !== want) mat.map = want;
    // 2026-11-27 企画者「敵の 動きも 少し ほしい」: 歩くと はねる・ゆれる、ため で うしろへ そる → 打つ で 前へ のめる、やられると ゆれる
    const dt = Math.max(0.001, now - this.lastT);
    const moved = Math.hypot(m.x - this.lastX, m.z - this.lastZ) / dt;
    this.lastX = m.x;
    this.lastZ = m.z;
    this.lastT = now;
    this.walkW += ((moved > 0.4 && m.act !== 'attack' ? 1 : 0) - this.walkW) * Math.min(1, dt * 10);
    this.walkPh += dt * (4 + Math.min(moved, 6) * 1.6);
    const dirS = left ? -1 : 1;
    let tilt = 0;
    let hopY = 0;
    let wx = 1;
    let wy = 1;
    let shift = 0;
    // 息(待機): ゆっくり ふくらむ
    wy += Math.sin(now * 3 + m.id) * 0.025;
    wx -= Math.sin(now * 3 + m.id) * 0.015;
    // 歩く: はねる・左右に ゆれる・着地で つぶれる
    if (this.walkW > 0.01 && !this.fly) {
      const h = Math.abs(Math.sin(this.walkPh));
      hopY = h * 0.16 * this.walkW;
      tilt += Math.sin(this.walkPh) * 0.1 * this.walkW;
      wy += (h - 0.5) * 0.08 * this.walkW;
      wx -= (h - 0.5) * 0.05 * this.walkW;
    } else if (this.walkW > 0.01) tilt += Math.sin(this.walkPh) * 0.12 * this.walkW;
    const W = isBoss(m) ? 0.9 : mobSpec(m).windup;
    if (m.act === 'attack') {
      if (!m.struck) {
        // ため: うしろへ そる
        const k = Math.min(1, m.actT / W);
        tilt += dirS * 0.22 * k;
        shift -= dirS * 0.12 * k;
      } else {
        // 打つ: 前へ のめる(すぐ もどる)
        const k = Math.max(0, 1 - (m.actT - W) / 0.3);
        tilt -= dirS * 0.28 * k;
        shift += dirS * 0.25 * k;
        wx *= 1 + 0.08 * k;
      }
    }
    if (m.act === 'hurt') {
      const k = Math.max(0, 1 - m.actT / ADV.hurtTime);
      shift += Math.sin(now * 60) * 0.08 * k;
      tilt += dirS * 0.2 * k;
    }
    // ミミック: 化けて いる 間は 動かない
    if ((this.sleepTex && !m.awake) || m.stone) {
      tilt = 0;
      wx = wy = 1;
    }
    mat.rotation = tilt;
    sp.scale.set(this.artH * aspect * sx * wx, this.artH * (sy / 0.85) * wy, 1);
    sp.position.x = shift;
    sp.position.y = (this.fly ? 0.7 + Math.sin(now * 5 + m.id) * 0.12 : 0) + hopY;
    mat.color.setHex(this.tint);
    if (m.act === 'attack' && !m.struck && m.actT / ADV.mob.windup > 0.5 && !this.friendly) mat.color.setHex(0xff6a7a);
    if (m.act === 'hurt') mat.color.setHex(0xff9a9a);
    // 2026-12-13 石に なった ガーゴイル: 灰色・浮かない
    if (m.stone) {
      mat.color.setHex(0x5a5a62);
      sp.position.y = 0;
    }
    mat.opacity = m.act === 'hurt' && Math.floor(now * 20) % 2 ? 0.55 : 1;
  }
  update(m: Actor, dt: number, cam: THREE.Camera, now: number): void {
    // スライムの とびかかり: 弧を えがいて とぶ(影は 床に のこす)
    // ボスの ジャンププレスは 高く・ころがり／突進は とばない
    const hopH = m.bossMove === 'press' ? 3 : m.bossMove === 'roll' || m.bossMove === 'charge' ? 0 : 1.1;
    const hopY = (m.hop ? Math.sin(Math.PI * Math.min(1, m.hop.t / m.hop.dur)) * hopH : 0) + (m.airY ?? 0);
    this.root.position.set(m.x, hopY, m.z);
    if (this.shadow) {
      this.shadow.position.y = 0.04 - hopY;
      // 2026-12-15 鏡の魔女の 分身の 一斉攻撃: 本物だけ 影が ある
      this.shadow.visible = !m.rushClone;
    }
    // 鏡わたり: 消えている 間は 名前・体力も 見えない
    if (m.act !== 'dead') this.root.visible = !m.vanish;
    this.body.rotation.y = -m.face;
    let sy = 0.85 + Math.sin(now * 6 + m.id) * 0.04;
    let sx = 1;
    this.mat.color.setHex(this.base);
    if (this.flyLook) this.body.position.y = this.baseY + Math.sin(now * 5 + m.id) * 0.12;
    // ミミック: 気づくまで ゴミ箱の ふり(ゆれない)
    if (!m.awake && mobSpec(m).style === 'ambush') sy = 0.85;
    const W = mobSpec(m).windup;
    if (m.act === 'attack') {
      const w = Math.min(1, m.actT / W);
      if (!m.struck) {
        // ため: ちぢんで 赤く 光る(よける 合図)
        sy = 0.85 - w * 0.25;
        sx = 1 + w * 0.2;
        this.mat.color.setHex(w > 0.5 && !this.friendly ? 0xff4a6a : this.base);
      } else {
        sx = 1.25;
        sy = 0.7;
      }
    }
    if (m.act === 'hurt') this.mat.color.setHex(0xffffff);
    if (m.act === 'dead') {
      this.deadT += dt;
      const k = Math.max(0, 1 - this.deadT / 0.35);
      this.root.scale.setScalar(k);
      this.root.visible = k > 0;
    }
    const k0 = this.size;
    this.body.scale.set(sx * k0, (sy / 0.85) * this.sy0 * k0, sx * k0);
    if (this.art) this.updateArt(m, now, sx, sy);
    if (this.crown) {
      const top = this.art ? this.artH * (sy / 0.85) : this.baseY * 2;
      this.crown.position.set(0, top + 0.05, 0);
      this.crown.scale.setScalar(this.art ? 1.6 : 1.2);
    }
    if (this.mark) {
      // 輪が ゆっくり 光る・♥ が ふわふわ
      (this.mark.ring.material as THREE.MeshBasicMaterial).opacity = 0.75 + Math.sin(now * 4) * 0.25;
      this.mark.ring.scale.setScalar(1 + Math.sin(now * 4) * 0.06);
      this.mark.heart.position.y = this.barBg.position.y + 0.3 + Math.sin(now * 3) * 0.06;
    }
    const r = Math.max(0, m.hp / m.maxHp);
    this.bar.scale.x = r;
    this.bar.position.x = 0;
    this.barBg.quaternion.copy(cam.quaternion);
    this.bar.quaternion.copy(cam.quaternion);
    this.bar.translateX(-(1 - r) * 0.5);
    this.barBg.visible = this.bar.visible = m.hp < m.maxHp && m.act !== 'dead';
    // 3D の ボス(2026-12-02): 仮の 形と 絵は かくす(体力の 棒は のこす)
    if (this.hidden) {
      this.body.visible = false;
      if (this.art) this.art.visible = false;
      if (this.crown) this.crown.visible = false;
    }
  }
  /** 3D の 体に 入れかえた(仮の 形・絵を 出さない) */
  hidden = false;
  /** 絵の 色(2026-12-04 手下に した 雑魚 = 緑っぽい・レア = 金色) */
  tint = 0xffffff;
  /** 仲間(手下に した 雑魚): ため の 時に 赤く 光らない(敵の 合図と まちがえない) */
  private friendly = false;
  setTint(c: number, bar?: number, ring?: number): void {
    this.tint = c;
    if (ring !== undefined) this.friendly = true;
    this.base = mixHex(this.base, c);
    if (bar !== undefined) (this.bar.material as THREE.MeshBasicMaterial).color.setHex(bar);
    if (ring !== undefined) {
      // 足もとの 光る 輪(仲間の しるし。2026-12-04 企画者「緑 微妙」→ 色は 元の まま・光る 輪 ＋ 頭の 上に ♥)
      const g = new THREE.Mesh(new THREE.RingGeometry(0.46, 0.78, 32), new THREE.MeshBasicMaterial({ color: ring, transparent: true, opacity: 1, depthWrite: false, blending: THREE.AdditiveBlending }));
      g.rotation.x = -Math.PI / 2;
      g.position.y = 0.05;
      this.root.add(g);
      const heart = new THREE.Sprite(new THREE.SpriteMaterial({ map: numberTexture('♥', '#ff6a9a'), transparent: true, depthTest: false }));
      heart.scale.set(2.6, 0.65, 1);
      heart.renderOrder = 12;
      heart.position.y = this.barBg.position.y + 0.3;
      this.root.add(heart);
      this.mark = { ring: g, heart };
    }
  }
  /** 仲間の しるし(光る 輪・♥) */
  private mark: { ring: THREE.Mesh; heart: THREE.Sprite } | null = null;
}
/** レアの 色【仮】 */
const RARE_TINT = 0xffd84a;
/** 2つの 色の まん中 */
function mixHex(a: number, b: number): number {
  const ch = (v: number, k: number) => (v >> k) & 255;
  return ([16, 8, 0] as const).reduce<number>((o, k) => o | (Math.round((ch(a, k) + ch(b, k)) / 2) << k), 0);
}

/** 3D の ボス(2026-12-02 企画者「中ボスと 大ボスは 3D で 作る」)。file・高さ(世界の 長さ) */
/** 敵の 魔法の 弾(紫の モヤを つける) */

/**
 * 一度 読んだ 3D を 覚えて おく(2026-12-03 企画者「街や ダンジョンに 入った 時 キャラが 一瞬 消えるの 嫌」)。
 * 場所が かわる たびに 読み直さない。使う 側は 形を 書きかえる ので、毎回 形・色の 写しを わたす
 */
/** 冒険で 使い回す 描く 道具(WebGL)。1つ だけ */
import { ECO, ecoMode, setEcoSaved } from './eco';
export { ecoMode };
let sharedGL: THREE.WebGLRenderer | null = null;
/**
 * 2026-12-03 企画者「複数の 敵 攻撃 したり すると 重く なる」→ 光や 数字を 消す たびに 色の ぬり方(シェーダー)まで 捨てて、
 * 次の 攻撃で 作り直して いた(iPhone で 一瞬 止まる)。一度 作った ぬり方は 捨てずに 取って おく(種類は 数十 で 増えすぎない)
 */
function pinPrograms(gl: THREE.WebGLRenderer): void {
  const P = THREE.Material.prototype as THREE.Material & { __pinWrap?: boolean };
  if (P.__pinWrap) return;
  P.__pinWrap = true;
  const orig = P.dispose;
  P.dispose = function (this: THREE.Material) {
    const props = gl.properties.get(this) as { programs?: Map<string, { usedTimes: number; __pin?: boolean }> };
    props.programs?.forEach((pr) => {
      if (!pr.__pin) {
        pr.__pin = true;
        pr.usedTimes++;
      }
    });
    return orig.call(this);
  };
}
const gltfCache = new Map<string, Promise<{ scene: THREE.Object3D }>>();
function readGltf(url: string): Promise<{ scene: THREE.Object3D }> {
  let p = gltfCache.get(url);
  if (p) return p;
  p = new Promise((ok, ng) => {
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    // 絵は ふつうの 画像で 読む(createImageBitmap を かくす)。
    // 2026-12-03 企画者「急に 一瞬 止まって キャラ 黒く なって 音も なくなった」→ iPhone が 描く 道具を 一度 失って 戻した 時、
    // createImageBitmap の 絵は 消えて いて 描き直せず 黒く なる。ふつうの 画像なら 描き直せる
    const parse = (buf: ArrayBuffer) => {
      const w = window as unknown as { createImageBitmap?: unknown };
      const cib = w.createImageBitmap;
      w.createImageBitmap = undefined;
      try {
        loader.parse(buf, '', ok, ng);
      } finally {
        w.createImageBitmap = cib;
      }
    };
    if (url.startsWith('data:')) {
      const bin = atob(url.slice(url.indexOf(',') + 1));
      const buf = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
      parse(buf.buffer);
    } else
      fetch(url)
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
        .then(parse, ng);
  });
  // 覚えて おく 3D の 絵は 場面を かえても 片づけない
  p.then((g) => g.scene.traverse((o) => {
    const m = o as THREE.Mesh;
    const mats = m.material ? (Array.isArray(m.material) ? m.material : [m.material]) : [];
    for (const mat of mats) for (const v of Object.values(mat)) if (v && (v as THREE.Texture).isTexture) (v as THREE.Texture).userData.keep = true;
  }), () => {});
  gltfCache.set(url, p);
  p.catch(() => gltfCache.delete(url));
  return p;
}
/** 読み終わった 3D(すぐ 使える ように。待たずに その場で 写しを わたす) */
const gltfDone = new Map<string, { scene: THREE.Object3D }>();
function cachedGltf(url: string, ok: (g: { scene: THREE.Object3D }) => void, ng: () => void): void {
  const copy = (g: { scene: THREE.Object3D }) => {
    const scene = SkeletonUtils.clone(g.scene);
    scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.geometry = m.geometry.clone();
      m.material = Array.isArray(m.material) ? m.material.map((x) => x.clone()) : m.material.clone();
    });
    return { scene };
  };
  const have = gltfDone.get(url);
  if (have) {
    ok(copy(have));
    return;
  }
  readGltf(url).then(
    (g) => {
      gltfDone.set(url, g);
      ok(copy(g));
    },
    () => ng(),
  );
}

/** ボスの 弾(下に 当たる 広さの 輪を 出す) */
const BOSS_SHOT = new Set<string>(['fountking', 'titan', 'troll', 'kingslime', 'onigani', 'ryuo', 'koryu', 'raiwashi']);
const ENEMY_MAGIC = new Set<string>(['pixie', 'bubble', 'fountking', 'titan', 'ghost', 'ryuo', 'raiwashi', 'kaminari']);
const BOSS_MODEL: Partial<Record<string, { file: string; h: number; sword?: string; swordLen?: number; staff?: boolean; human?: boolean; dino?: boolean }>> = {
  fountking: { file: 'assets/rpg/boss_fountking.glb', h: 4.2 },
  titan: { file: 'assets/rpg/boss_titan.glb', h: 4.8 },
  // ワールド3(2026-12-04 企画者の 3D。骨 なし → 体 ぜんたいで 動く)。高さ【仮】
  onigani: { file: 'assets/rpg/boss_onigani.glb', h: 4.4 },
  ryuo: { file: 'assets/rpg/boss_ryuo.glb', h: 4.6 },
  koryu: { file: 'assets/rpg/boss_koryu.glb', h: 4.2 },
  // ワールド4(2026-12-14 企画者「40F の ボスは 3D に しよう」。Tripo・骨 あり)。高さ【仮】
  raiwashi: { file: 'assets/rpg/boss_raiwashi.glb', h: 5.0 },
  // ワールド5(2026-12-15 企画者「中ボスと ラスボスは 3D」。Tripo・骨 なし)。分身も 同じ 3D(少し すける)。高さ【仮】
  // 2026-12-15 企画者が 骨 入りの 鏡の魔女と 鏡の 杖を 送って くれた → 入れかえ・杖を 右手に たてに 持つ(長さ【仮】)
  kagami: { file: 'assets/rpg/boss_kagami.glb', h: 4.4, sword: 'assets/rpg/kagami_staff.glb', swordLen: 3.2, staff: true, human: true },
  kagamic: { file: 'assets/rpg/boss_kagami.glb', h: 4.4, sword: 'assets/rpg/kagami_staff.glb', swordLen: 3.2, staff: true, human: true },
  // 2026-12-15 企画者「ボス、剣」→ 魔王は 骨 入り(Tripo)に 入れかえ・大剣を 右手に 持つ(剣の 長さ【仮】)
  maou: { file: 'assets/rpg/boss_maou.glb', h: 4.8, sword: 'assets/rpg/maou_sword.glb', swordLen: 3.0, human: true },
  // 2026-12-15 企画者「ボス 変身 3D」→ 骨 入り(Tripo・人の形の 骨。立った 竜)に 入れかえ
  maou2: { file: 'assets/rpg/boss_maou2.glb', h: 6.2, dino: true },
};

/** 2026-12-15 魔王の 連続攻撃: 何回め かで 左右の ふりを かえる */
/** 2026-12-16 ワールド5 の ボス: 技ごとの 体の 動き(何発目か で かえる)【仮】。act = 出して いる 秒 */
function soulPoseOf(m: Actor): { kind: AttackPose['kind']; n: number; act: number } | null {
  const A = m.soul;
  if (!A) return null;
  let k = -1;
  for (let b = 0; b < 8; b += 2) if (A.f & (1 << b)) k++;
  k = Math.max(0, k);
  switch (A.mv) {
    case 'combo':
      return k < 2 ? { kind: 'combo', n: k + 1, act: 0.2 } : k === 2 ? { kind: 'overhead', n: 1, act: 0.3 } : { kind: 'heavy', n: 1, act: 0.4 };
    case 'slash3':
      return k < 2 ? { kind: 'combo', n: k + 1, act: 0.2 } : { kind: 'overhead', n: 1, act: 0.3 };
    case 'leap':
      return { kind: 'overhead', n: 1, act: 0.35 };
    case 'thrust':
    case 'cloneRush':
      return { kind: 'thrust', n: 1, act: 0.35 };
    case 'mirrorWalk':
      return { kind: 'iai', n: 1, act: 0.3 };
    case 'mirrorRing':
      return { kind: 'raise', n: 1, act: 1.5 };
    case 'bite':
      return { kind: 'combo', n: k + 1, act: 0.25 };
    case 'tail':
      return { kind: 'heavy', n: 1, act: 0.4 };
    case 'charge':
      return { kind: 'rush', n: 1, act: 1.0 };
    case 'roar':
      return { kind: 'roar', n: 1, act: 1.0 };
    case 'breath':
      return { kind: 'shot', n: 1, act: 1.4 };
    case 'stomp':
    case 'crack':
      return { kind: 'slam', n: 1, act: 0.35 };
    case 'meteor':
    case 'fireRing':
      return { kind: 'roar', n: 1, act: 1.0 };
    case 'fireball':
      return { kind: 'shot', n: 1, act: 0.5 };
    case 'burrow':
      return { kind: 'rush', n: 1, act: 0.6 };
    case 'rocks':
      return { kind: 'heavy', n: 1, act: 0.4 };
  }
  return null;
}
function soulHits(f: number): number {
  let n = 0;
  for (let b = f & 0xff; b; b >>= 1) n += b & 1;
  return (n % 3) + 1;
}

export class DungeonView {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  /** 2026-11-07 企画者「カメラ もっと 引きで」「もっと 2D 感」→ 遠近の ない カメラで、高い ところから 見下ろす */
  readonly camera = new THREE.OrthographicCamera(-12, 12, 7, -7, 0.1, 200);
  /** 画面の たての 広さ(世界の 長さ) */
  // 2026-11-24 企画者「若干 遠目」→ 14 → 17
  private viewH = 17;
  private grad = toonGradient();
  private rig: MonsterRig;
  private puppet: AnimeMon;
  private entrant: AnimeEntrant;
  /** ボスの 攻撃が 出た 瞬間: 当たる 広さ(扇 か 円)が 白く 光って 消える */
  private bossFlash(x: number, z: number, r: number, dir: number, arc: number): void {
    const geo = arc >= Math.PI ? new THREE.CircleGeometry(r, 40) : new THREE.CircleGeometry(r, 24, -arc, arc * 2);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xff5a2a, transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide }));
    m.rotation.x = -Math.PI / 2;
    m.rotation.z = -dir;
    m.position.set(x, 0.08, z);
    this.addFx(m, 0.35, (k) => {
      (m.material as THREE.MeshBasicMaterial).opacity = 0.6 * (1 - k);
      m.scale.setScalar(0.9 + 0.15 * k);
    });
    const edge = new THREE.Mesh(arc >= Math.PI ? new THREE.RingGeometry(r * 0.94, r, 48) : new THREE.RingGeometry(r * 0.94, r, 24, 1, -arc, arc * 2), new THREE.MeshBasicMaterial({ color: 0xc01a10, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    edge.rotation.x = -Math.PI / 2;
    edge.rotation.z = -dir;
    edge.position.set(x, 0.09, z);
    this.addFx(edge, 0.45, (k) => ((edge.material as THREE.MeshBasicMaterial).opacity = 1 - k));
  }
  /** 回転の 風の 渦(輪に そって 回る すじと 土けむり) */
  private swirl(x: number, z: number, r: number): void {
    for (let k = 0; k < 3; k++) {
      const m = new THREE.Mesh(new THREE.RingGeometry(r * (0.55 + k * 0.18), r * (0.62 + k * 0.18), 40, 1, 0, Math.PI * 1.2), new THREE.MeshBasicMaterial({ color: k === 1 ? 0xff8a3a : 0xc8501a, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, 0.3 + k * 0.25, z);
      const z0 = Math.random() * 6;
      this.addFx(m, 0.4, (t) => {
        m.rotation.z = z0 - t * 7;
        (m.material as THREE.MeshBasicMaterial).opacity = 0.75 * (1 - t);
      });
    }
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + Math.random();
      this.fxBill('smoke', 0x8a7a68, x + Math.cos(a) * r * 0.85, 0.5, z + Math.sin(a) * r * 0.85, 1.4, 0.45, 0.6);
    }
  }
  /** ツタ: 地面から 緑の ツタが 生えて ゆれ、1.6秒 で ちぢんで 消える */
  private vines(x: number, z: number, r: number): void {
    const g = new THREE.Group();
    const dark = new THREE.MeshLambertMaterial({ color: 0x1f6a24 });
    const light = new THREE.MeshLambertMaterial({ color: 0x4ac83e });
    const leafM = new THREE.MeshLambertMaterial({ color: 0x7ae05a, side: THREE.DoubleSide });
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * Math.PI * 2 + Math.random() * 0.4;
      const d = k === 0 ? 0 : r * (0.35 + Math.random() * 0.55);
      const h = 1.1 + Math.random() * 0.9;
      const v = new THREE.Group();
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.16, h, 6), k % 2 ? dark : light);
      stem.position.y = h / 2;
      stem.rotation.z = (Math.random() - 0.5) * 0.5;
      v.add(stem);
      for (let l = 0; l < 2; l++) {
        const leaf = new THREE.Mesh(new THREE.CircleGeometry(0.22, 6), leafM);
        leaf.scale.y = 0.5;
        leaf.position.set((l ? 1 : -1) * 0.16, h * (0.45 + l * 0.25), 0);
        leaf.rotation.set(-0.4, 0, (l ? -1 : 1) * 0.6);
        v.add(leaf);
      }
      v.position.set(Math.cos(a) * d, 0, Math.sin(a) * d);
      g.add(v);
    }
    g.position.set(x, 0, z);
    this.scene.add(g);
    this.addFx(g, 1.8, (t) => {
      const grow = t < 0.15 ? t / 0.15 : t > 0.8 ? (1 - t) / 0.2 : 1;
      g.scale.set(1, Math.max(0.01, grow), 1);
      g.children.forEach((c, k) => (c.rotation.z = Math.sin(t * 20 + k) * 0.12));
    });
    this.burst(x, z, 0x5ae06a, 8);
  }
  /** 3D の ボス(敵の 番号 → 体と 動かす 人形) */
  /** 見た目を 作った 時の 敵の 種類(変身で かわったら 作り なおす) */
  private mobKinds: (MobKind | undefined)[] = [];
  private bossRigs = new Map<number, { rig: MonsterRig; f: AnimeMon; kind?: string; wings?: EagleWings; flap?: number; bank?: number; lastFace?: number }>();
  private mobs: MobView[] = [];
  private mobTex = new Map<string, MobArt>();
  private moon!: THREE.DirectionalLight;
  private exit: THREE.Mesh;
  private exitMat: THREE.MeshBasicMaterial;
  /** しかけ(2026-11-24): 扉・スイッチ・箱・鍵・ワープの 光 */
  private doorObjs: THREE.Object3D[] = [];
  /** ワールド2 か・鐘・元栓の 見た目 */
  private field = false;
  /** 2026-12-04 ワールド3(竜宮城・ステージ21〜)。部屋の 形は 路地裏と 同じ・床と 壁と 置き物の 絵が ちがう */
  private sea = false;
  /** 2026-12-07 ワールド4(天空の城) */
  private sky = false;
  /** 2026-12-15 ワールド5(闇の 魔王の城): 暗やみ(上に かぶせる 黒い 板。明るい 所だけ 穴)と ロウソク台 */
  private dark = false;
  private w5Water: THREE.Texture | null = null;
  private w5Lava: { tex: THREE.Texture; mat: THREE.MeshBasicMaterial } | null = null;
  private darkMat: THREE.ShaderMaterial | null = null;
  private candleObjs: { flame: THREE.Mesh; glow: THREE.Mesh; lit: boolean }[] = [];
  /** 崩れる 床(マスの 番号 → 板)・転がる 岩・近道の 扉・雲 */
  private crumbObjs = new Map<number, THREE.Mesh>();
  /** 2026-12-18 ワールド5 の 罠(トゲ・刃・檻)と 鉄格子・レバー */
  private w5TrapObjs: { spikes?: THREE.Object3D; arm?: THREE.Object3D; cage?: THREE.Object3D; mark?: THREE.Mesh; y?: number }[] = [];
  private gateObj: THREE.Object3D | null = null;
  private leverObj: THREE.Object3D | null = null;
  private gateUp = 0;
  private w4Texs = new Map<string, THREE.Texture>();
  private crumbShake = new Map<number, number>();
  private rockObjs = new Map<number, THREE.Mesh>();
  private shortcutObj: THREE.Object3D | null = null;
  private clouds: THREE.Sprite[] = [];
  private bellObjs: { g: THREE.Group; mat: THREE.MeshLambertMaterial; b: { rung: boolean } }[] = [];
  private valveObjs: { g: THREE.Group; wheel: THREE.Object3D; mat: THREE.MeshLambertMaterial; v: { on: boolean } }[] = [];
  private houseDoor: THREE.Mesh | null = null;
  private plateObjs: (THREE.Mesh | null)[] = [];
  private boxObjs: (THREE.Object3D | null)[] = [];
  private keyObjs: (THREE.Object3D | null)[] = [];
  private warpRing!: THREE.Mesh;
  private pops: Pop[] = [];
  private shake = 0;
  /** 2026-12-03 企画者「敵へ ダメージ 与える 時 画面 揺れなくて いい」→ 自分の 攻撃・技では ゆらさない(自分が 当たった 時と モンスターハウスだけ ゆらす) */
  private atkShake(_v: number): void {}
  private drops = new Map<number, THREE.Object3D>();
  private fx: Fx[] = [];
  private shotObjs = new Map<number, THREE.Object3D>();
  private mobShotObjs = new Map<number, THREE.Object3D>();
  private fieldObjs = new Map<number, THREE.Object3D>();
  private mobFireObjs = new Map<number, THREE.Object3D>();
  /** 宝箱(2026-12-03)。【仮】の 形(企画者の 3D が できたら 入れかえ) */
  private chestObj: THREE.Group | null = null;
  private chestOf: object | null = null;
  private chestStep(s: AdvState, now: number): void {
    const c = s.chest;
    if (this.chestObj && this.chestOf !== c) {
      this.scene.remove(this.chestObj);
      this.chestObj = null;
    }
    if (!c) return;
    if (!this.chestObj) {
      const g = new THREE.Group();
      const wood = new THREE.MeshLambertMaterial({ color: 0x9a5a2a });
      const gold = new THREE.MeshLambertMaterial({ color: 0xffc83a, emissive: 0x553300 });
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.8, 0.9), wood);
      body.position.y = 0.4;
      body.castShadow = true;
      const band = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.12, 0.94), gold);
      band.position.y = 0.62;
      const lid = new THREE.Group();
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 1.4, 16, 1, false, 0, Math.PI), wood);
      top.rotation.z = Math.PI / 2;
      top.position.z = 0.45;
      const lock = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.26, 0.08), gold);
      lock.position.set(0, -0.02, 0.92);
      lid.add(top, lock);
      lid.position.set(0, 0.8, -0.45);
      // 中の 光(あけた 時)
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xffe07a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
      glow.scale.setScalar(2.4);
      glow.position.y = 1.1;
      g.add(body, band, lid, glow);
      // 2026-12-14 天空の城は 企画者の 宝箱の 絵(白と 金・翼の 飾り)
      // 2026-12-15 ワールド5 は 黒い 鉄と 紫の 宝石の 宝箱
      const chestArt = this.dark ? 'assets/adventure/w5_prop_chest.webp' : 'assets/adventure/w4_prop_chest.webp';
      if (this.sky && !((window as { __MONZ_ASSETS?: Record<string, string> }).__MONZ_ASSETS && assetUrl(chestArt) === chestArt)) {
        body.visible = band.visible = lid.visible = false;
        const t = new THREE.TextureLoader().load(assetUrl(chestArt));
        t.colorSpace = THREE.SRGBColorSpace;
        const ww = 1.7;
        const hh = (ww * (this.dark ? 383 : 357)) / 384;
        const pg = new THREE.PlaneGeometry(ww, hh * Math.SQRT2);
        pg.translate(0, (hh * Math.SQRT2) / 2, 0);
        const sp = new THREE.Mesh(pg, new THREE.MeshBasicMaterial({ map: t, transparent: true, alphaTest: 0.35 }));
        g.add(sp);
        g.userData.flat = sp;
      }
      g.userData = { ...g.userData, lid, glow };
      g.position.set(c.x, 0, c.z);
      // 壁に 背を むける(部屋の 内がわを むく)
      const r = s.floor.sides.find((sd) => c.cx >= sd.room.x && c.cx < sd.room.x + sd.room.w && c.cy >= sd.room.y && c.cy < sd.room.y + sd.room.h)?.room;
      if (r && !g.userData.flat) g.rotation.y = Math.atan2((r.x + r.w / 2) * CELL - c.x, (r.y + r.h / 2) * CELL - c.z);
      this.scene.add(g);
      this.chestObj = g;
      this.chestOf = c;
    }
    const { lid, glow } = this.chestObj.userData as { lid: THREE.Group; glow: THREE.Sprite };
    const want = c.open ? -1.9 : 0;
    lid.rotation.x += (want - lid.rotation.x) * 0.12;
    (glow.material as THREE.SpriteMaterial).opacity = c.open ? 0.5 + 0.2 * Math.sin(now * 4) : 0;
  }
  private trapObjs = new Map<number, THREE.Object3D>();
  private healObjs = new Map<number, THREE.Object3D>();
  private zzzAt = new Map<number, number>();
  private orbitObjs: THREE.Object3D[] = [];
  private lureObjs = new Map<number, THREE.Sprite>();
  private stallObj: THREE.Group | null = null;
  /** 手下に した 雑魚(ソウルシード)の 見た目 */
  private petViews = new Map<number, MobView>();
  private minionObjs = new Map<number, THREE.Object3D>();
  /** 潮の壁(SHELLZ)の 水の 柱 */
  private tideObj: THREE.Group | null = null;
  private reviveRing: THREE.Mesh | null = null;
  private dome: THREE.Mesh;
  /** 技を ねらう 矢印(床) */
  private aimObj: THREE.Group;
  private aimState: (AimShape & { auto: boolean; dir: number }) | null = null;
  private aimKey = '';
  private buffRing: THREE.Mesh;
  /** 装備の ランクの 光(企画者「装備の 見た目 A」: ランクごとに 体の まわりが 光る) */
  private aura: THREE.Mesh;
  private auraMat: THREE.MeshBasicMaterial;
  /** カメラで 見せる 場所(案内の 時だけ。null = キャラに ついていく) */
  camFocus: { x: number; z: number } | null = null;
  private camAt: { x: number; z: number } | null = null;
  /** 黒影の鎧の 黒い もや */
  private mist: THREE.Sprite[] = [];
  ready = false;

  private shotArts = new Map<string, THREE.Texture | null>();
  /** 敵の 弾の 企画者の 絵(確認用ページに 入って いない 時は null) */
  private shotArt(nm: string): THREE.Texture | null {
    if (this.shotArts.has(nm)) return this.shotArts.get(nm)!;
    const path = `assets/adventure/shot_${nm}.webp`;
    const url = assetUrl(path);
    let t: THREE.Texture | null = null;
    if (!((window as { __MONZ_ASSETS?: Record<string, string> }).__MONZ_ASSETS && url === path)) {
      t = new THREE.TextureLoader().load(url);
      t.colorSpace = THREE.SRGBColorSpace;
    }
    this.shotArts.set(nm, t);
    return t;
  }

  /** 擬人化RPG の 試作: 自分を ドット絵の ように 見せる(3D を 小さく 写して 板に はる・8方向) */
  private pixelOpt: { on: boolean; role?: string } | null = null;
  private pixRT: THREE.WebGLRenderTarget | null = null;
  private pixCam: THREE.OrthographicCamera | null = null;
  private pixQuad: THREE.Mesh | null = null;
  private pixWas = false;

  constructor(canvas: HTMLCanvasElement, s: AdvState, entrant: AnimeEntrant, private model: ModelPick, pixel: { on: boolean; role?: string } | null = null) {
    // 2026-12-08 携帯が 熱く なる 対策: 冒険では 装備(武器・頭・体)の 影を 描かない(影は 体だけ)
    MonsterRig.gearShadow = false;
    this.pixelOpt = pixel;
    // 拳闘士は こぶしの 衝撃・剣士は 斬撃の 光
    this.fist = (pixel?.role ?? '拳闘士') === '拳闘士';
    // 擬人化RPG の 試作は キャラを 大きく 見せる(昔の MMORPG くらいの 近さ)【仮】
    if (pixel) this.viewH = 14.5;
    // 2026-11-20 企画者「モンズランブル やってると たまに 最初に 戻っちゃう」: iPhone で メモリが 足りず ページが 読み直される →
    // 3D の 描く 細かさを 少し 下げる(細かい 画面では なめらか処理なし・最大 1.5倍)。見た目の 大きさは 同じ
    // 2026-12-03 企画者「場面が 切り替わる とき キャラが すぐ 出て こない。読み込み 遅い」→ 描く 道具は 1つを 使い回す(作り直すと 色や 形の 準備を 毎回 やり直して 遅い)
    if (sharedGL) {
      canvas.replaceWith(sharedGL.domElement);
      this.renderer = sharedGL;
      this.renderer.setRenderTarget(null);
    } else {
      this.renderer = sharedGL = new THREE.WebGLRenderer({ canvas, antialias: (window.devicePixelRatio || 1) < 2 });
      pinPrograms(sharedGL);
    }
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, ecoMode.on ? ECO.pixel : 1.5));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = ecoMode.on ? THREE.BasicShadowMap : THREE.PCFShadowMap;
    // 街(2026-12-01 企画者「街が 暗すぎる。ドラクエの 街とか 村 みたいな 感じ」)は 昼の 空
    // 2026-12-02 ワールド2(明るい 広場)も 昼の 空
    const town = s.place === 'town' || (!s.place && isField(s.floorNo));
    this.field = !s.place && isField(s.floorNo);
    this.sky = !s.place && isCastle(s.floorNo);
    this.dark = !s.place && isDark(s.floorNo);
    this.sea = !s.place && s.floorNo > ALLEY_TOP * 2 && !this.sky;
    // ワールド2 は 地図の 外を 森の 色に。ワールド4 は 空
    this.scene.background = new THREE.Color(this.field ? 0x2f6a2a : town ? 0x9ad8ff : this.dark ? 0x07040c : this.sky ? 0x7ec4f4 : this.sea ? 0x0a2a4a : 0x0b0712);
    
    // 2026-11-07 企画者「もっと 2D 感」→ 光は 平らに(明るさの むらを なくす)。床は 光の 当たらない 絵の タイル
    // 2026-11-26 企画者「暗すぎて あんまり 見えない」→ あかりを 強く・床と 壁の 絵を 明るく
    // ワールド3(海の 底): 少し 青い あかり
    this.scene.add(town ? new THREE.HemisphereLight(0xffffff, 0x9ac87a, 2.4) : this.sky ? new THREE.HemisphereLight(0xffffff, 0x9ab4d8, 2.5) : this.sea ? new THREE.HemisphereLight(0xe0f4ff, 0x5a7aa0, 2.3) : new THREE.HemisphereLight(0xe8e0ff, 0x6a5a7a, 2.1));
    const moon = new THREE.DirectionalLight(town || this.sky ? 0xfff0d0 : 0xffffff, town || this.sky ? 1.7 : 1.2);
    moon.position.set(-4, 20, 8);
    moon.castShadow = true;
    moon.shadow.mapSize.set(ecoMode.on ? ECO.shadow : 1024, ecoMode.on ? ECO.shadow : 1024);
    const sc = moon.shadow.camera;
    sc.left = -24;
    sc.right = 24;
    sc.top = 24;
    sc.bottom = -24;
    this.scene.add(moon);
    this.scene.add(moon.target);
    this.moon = moon;
    // 自分の まわりを 照らす あかり(ダンジョンの 雰囲気)

    if (s.place === 'town') this.buildTown(s);
    else this.buildFloor(s);
    // 出口(全部 倒すと 光る)
    this.exitMat = new THREE.MeshBasicMaterial({ color: 0x4a3a5a, transparent: true, opacity: 0.6 });
    this.exit = new THREE.Mesh(new THREE.CircleGeometry(1.1, 32), this.exitMat);
    this.exit.rotation.x = -Math.PI / 2;
    this.exit.position.set(s.floor.exit.x, 0.03, s.floor.exit.z);
    this.scene.add(this.exit);
    this.buildPuzzles(s);
    if (s.place) this.buildPlace(s);
    // 自分の MONZ(MONZ RUMBLE と 同じ 体と 動き)
    this.rig = new MonsterRig(0x8fb4e8, 0xe8f0ff, 0xffd23a, this.grad);
    // 擬人化RPG の 試作: 人の 形の 体(人の 歩き方)
    this.rig.human = !!pixel;
    this.scene.add(this.rig.root);
    this.puppet = newAnimeBattle(entrant, entrant, 1).f[0];
    this.entrant = entrant;
    for (let i = 0; i < s.mobs.length; i++) {
      const v = new MobView(this.grad, this.mobArt(s.mobs[i].mobKind), s.mobs[i].mobKind);
      // レアモンスター: 金色(2026-12-04)
      if (s.mobs[i].rare) v.setTint(rareTint(s.mobs[i].mobKind));
      this.mobs.push(v);
      this.scene.add(v.root);
      this.bossModel(s.mobs[i], v);
    }
    this.auraMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
    this.aura = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.95, 32), this.auraMat);
    this.aura.rotation.x = -Math.PI / 2;
    this.scene.add(this.aura);
    for (let i = 0; i < 18; i++) {
      const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0x000000, transparent: true, opacity: 0, depthWrite: false }));
      m.visible = false;
      this.scene.add(m);
      this.mist.push(m);
    }
    // 2026-12-04 企画者「竜宮城だと ファイアフィールドと いやしの わたげの エフェクトが 見えにくい」
    // → 竜宮城の 床は 明るい 砂 なので、光を 足す 描き方(白っぽく 消える)を ふつうの 重ね方に(この あと 出る 技の 見た目 すべて)
    if (this.sea) {
      const add = this.scene.add.bind(this.scene);
      const solid = (o: THREE.Object3D) => {
        const mats = (o as THREE.Mesh).material;
        for (const m of Array.isArray(mats) ? mats : mats ? [mats] : [])
          if (m.blending === THREE.AdditiveBlending) {
            m.blending = THREE.NormalBlending;
            // 2026-12-05 企画者「魔法の エフェクト、下に 黒い 四角が 出てる」→ 黒い 地の 絵は 暗い ところを すけさせる(明るさ = こさ)
            m.onBeforeCompile = (sh) => {
              sh.fragmentShader = sh.fragmentShader.replace(
                '#include <map_fragment>',
                `#include <map_fragment>
#ifdef USE_MAP
  float seaLum = max(max(sampledDiffuseColor.r, sampledDiffuseColor.g), sampledDiffuseColor.b);
  diffuseColor.a *= seaLum;
  diffuseColor.rgb /= max(seaLum, 0.05);
#endif`,
              );
            };
            m.customProgramCacheKey = () => 'seaLum';
            m.needsUpdate = true;
          }
      };
      this.scene.add = ((...objs: THREE.Object3D[]) => {
        for (const o of objs) o.traverse(solid);
        return add(...objs);
      }) as typeof this.scene.add;
    }
    // 守りの ドーム(頑丈ドーム など)・強くなった 光
    // 2D: 守りは 床の 青い 六角の わく・強化は 赤い 輪
    this.dome = new THREE.Mesh(new THREE.RingGeometry(1.2, 1.45, 6), new THREE.MeshBasicMaterial({ color: 0x8ad0ff, transparent: true, opacity: 0.6, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending }));
    this.dome.rotation.x = -Math.PI / 2;
    this.dome.visible = false;
    this.scene.add(this.dome);
    this.buffRing = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.1, 24), new THREE.MeshBasicMaterial({ color: 0xff5a3a, transparent: true, opacity: 0.6, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending }));
    this.buffRing.rotation.x = -Math.PI / 2;
    this.buffRing.visible = false;
    this.scene.add(this.buffRing);
    // ねらいの 範囲(長押し 中だけ。形は 技ごとに 作りなおす)
    this.aimObj = new THREE.Group();
    this.aimObj.visible = false;
    this.scene.add(this.aimObj);
    this.loadModel();
  }

  /** 技を ねらっている 間の 範囲(null = かくす) */
  /** ためる 技の ため具合(0〜1。-1 = ためて いない)。体の まわりに オレンジの 光が 集まる */
  private chargeObj: THREE.Group | null = null;
  private chargeK = -1;
  setCharge(k: number): void {
    this.chargeK = k;
    if (!this.chargeObj) {
      const g = new THREE.Group();
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: lightTexture('burst'), color: 0xff8a2a, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending }));
      const ring = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: lightTexture('ring'), color: 0xffb060, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending }));
      ring.rotation.x = -Math.PI / 2;
      g.add(glow, ring);
      this.scene.add(g);
      this.chargeObj = g;
    }
    this.chargeObj.visible = k >= 0;
  }

  setAim(a: (AimShape & { auto: boolean; dir: number }) | null): void {
    this.aimState = a;
  }

  /** 範囲の 形を 作る(床に 平らに・半とうめいの 黄色) */
  private buildAim(a: AimShape): void {
    for (const c of [...this.aimObj.children]) {
      this.aimObj.remove(c);
      const m = c as THREE.Mesh;
      m.geometry?.dispose();
      (m.material as THREE.Material)?.dispose();
    }
    const fill = (geo: THREE.BufferGeometry, op: number) => {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: a.self ? 0x6affb0 : 0xffe24a, transparent: true, opacity: op, depthWrite: false, depthTest: false, side: THREE.DoubleSide }));
      m.rotation.x = -Math.PI / 2;
      this.aimObj.add(m);
      return m;
    };
    if (a.shape === 'band') {
      const m = fill(new THREE.PlaneGeometry(a.len, a.w), 0.3);
      m.position.x = a.len / 2;
      const e = fill(new THREE.PlaneGeometry(0.12, a.w), 0.8);
      e.position.x = a.len;
    } else if (a.shape === 'cone' || a.shape === 'fan') {
      fill(new THREE.CircleGeometry(a.len, 32, -a.arc / 2, a.arc), a.shape === 'fan' ? 0.22 : 0.3);
      fill(new THREE.RingGeometry(a.len - 0.12, a.len, 32, 1, -a.arc / 2, a.arc), 0.8);
    } else {
      fill(new THREE.CircleGeometry(a.r, 40), 0.25);
      fill(new THREE.RingGeometry(a.r - 0.12, a.r, 40), 0.85);
    }
  }

  /** 落ちている 物(2026-11-26 企画者の 絵: 回復の実・アタマ・ヨロイ・オマモリ)。装備は 足もとが ランクの 色に 光る */
  private dropMesh(item: AdvItem): THREE.Object3D {
    const g = new THREE.Group();
    const use = item.kind === 'herb' ? item.use ?? 'berry' : null;
    const name = item.kind === 'herb' ? (use === 'berry' ? 'herb' : use!) : item.name && GEAR_ICON[item.name] ? item.name : item.slot;
    let tex = this.propTex.get(`item_${name}`);
    if (!tex) {
      // 2026-12-02 ポーションは 企画者の 絵(USE_ART)
      const MARK: Record<string, string> = { weapon: '⚔️' };
      if (MARK[name]) {
        // 絵が まだ ない 時は しるし(企画者の 絵 待ち)
        const cv = document.createElement('canvas');
        cv.width = cv.height = 128;
        const cx = cv.getContext('2d')!;
        cx.font = '100px sans-serif';
        cx.textAlign = 'center';
        cx.textBaseline = 'middle';
        cx.fillText(MARK[name], 64, 70);
        tex = new THREE.CanvasTexture(cv);
      } else tex = new THREE.TextureLoader().load(assetUrl(GEAR_ICON[name] ?? USE_ART[name] ?? `assets/adventure/item_${name}.webp`));
      tex.colorSpace = THREE.SRGBColorSpace;
      this.propTex.set(`item_${name}`, tex);
    }
    const c = item.kind === 'herb' ? ({ berry: 0x7aff8a, potion: 0xff6ab0, kit: 0xff4a4a, candy: 0xff8a3a, cookie: 0xc8a070, drink: 0x5ac8ff, gum: 0xffe24a, leaf: 0x7aff9a, link: 0x8a6aff } as Record<string, number>)[use!] : RANK_HEX[item.rank];
    const glow = new THREE.Mesh(new THREE.CircleGeometry(0.5, 24), new THREE.MeshBasicMaterial({ map: glowTexture(), color: c, transparent: true, opacity: item.kind === 'herb' ? 0.35 : 0.7, depthWrite: false, blending: THREE.AdditiveBlending }));
    glow.rotation.x = -Math.PI / 2;
    glow.position.y = -0.4;
    g.add(glow);
    // 装備: ランクの 色の 光の 柱(2026-12-01 企画者「落ちた 装備は 発見 しずらい。邪魔に ならない 程度に ランクの 色の オーラ」)。
    // 下が こく 上へ 消える・ランクが 高いほど 少し 高く 明るい・ゆっくり 明るさが ゆれる
    if (item.kind === 'gear') {
      const r = RANKS.indexOf(item.rank);
      const h = 1.3 + r * 0.25;
      const mat = new THREE.MeshBasicMaterial({ map: auraTexture(), color: c, transparent: true, opacity: 0.45 + r * 0.06, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.42, h, 16, 1, true), mat);
      col.position.y = -0.45 + h / 2;
      g.add(col);
      g.userData.aura = { mat, base: mat.opacity };
    }
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, alphaTest: 0.1 }));
    // 2026-11-28 企画者「落ちる アイテムは もう少し 小さく」1.3 → 0.85
    sp.scale.set(0.85, 0.85, 1);
    sp.position.y = 0.05;
    g.add(sp);
    return g;
  }

  private glowMat(color: number, opacity = 0.85, side: THREE.Side = THREE.FrontSide): THREE.MeshBasicMaterial {
    // 技の 光は 壁に かくれない(2D の ように 上に 重ねる)
    return new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, side });
  }

  private addFx(obj: THREE.Object3D, life: number, tick: (k: number) => void): void {
    const mats: THREE.Material[] = [];
    obj.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | undefined;
      if (m) mats.push(m);
    });
    this.scene.add(obj);
    // 確認用: 見た目を ゆっくり 見る(ふだんは 1)
    life *= (window as { __MONZ_FXSLOW?: number }).__MONZ_FXSLOW ?? 1;
    this.fx.push({ obj, mats, t: 0, life, tick });
    tick(0);
  }

  /** 水柱: 地面から 一気に ふき上がり、少し のこって 細く なって 消える */
  private waterPillar(x: number, z: number, r: number): void {
    const H = 5.5;
    const g = new THREE.Group();
    for (const [w, c, o, add] of [[r * 1.7, 0x1a6ae0, 0.65, false], [r * 1.15, 0x5ac8ff, 0.8, false], [r * 0.5, 0xffffff, 0.9, true]] as const) {
      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.75, w, H, 16, 1, true), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, side: THREE.DoubleSide, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending }));
      cyl.position.y = H / 2;
      g.add(cyl);
    }
    // 上の しぶき
    const top = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xc8f0ff, transparent: true, opacity: 0.9, depthWrite: false }));
    top.position.y = H;
    top.scale.setScalar(r * 2.6);
    g.add(top);
    g.position.set(x, 0, z);
    const ops = [0.65, 0.8, 0.9, 0.9];
    this.addFx(g, 0.9, (k) => {
      const up = Math.min(1, k / 0.15);
      const thin = k < 0.55 ? 1 : 1 - (k - 0.55) / 0.45;
      g.scale.set(0.3 + 0.7 * up * (0.4 + 0.6 * thin), up, 0.3 + 0.7 * up * (0.4 + 0.6 * thin));
      g.children.forEach((c, i) => (((c as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = ops[i] * thin));
    });
    this.atkShake(0.12);
  }
  /** 竜宮王の 水の ビーム(0.3秒 ごとに 出す。重ねて つづいて 見える) */
  private waterBeam(x: number, z: number, dir: number, len: number): void {
    const g = new THREE.Group();
    // 明るい 砂の 上でも 見える ように 外がわは こい 青(ふつうの 重ね)・芯は 白く 光る
    for (const [w, c, o, add] of [[1.7, 0x1a6ae0, 0.7, false], [1.0, 0x5ac8ff, 0.8, false], [0.45, 0xffffff, 0.95, true]] as const) {
      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(w / 2, w / 2, len, 14, 1, true), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending }));
      cyl.rotation.z = Math.PI / 2;
      cyl.position.x = len / 2;
      g.add(cyl);
    }
    g.rotation.y = -dir;
    g.position.set(x + Math.cos(dir) * 0.8, 1.1, z + Math.sin(dir) * 0.8);
    this.addFx(g, 0.36, (k) => {
      g.scale.set(1, 1 - k * 0.3 + Math.sin(k * 20) * 0.06, 1 - k * 0.3 + Math.sin(k * 20) * 0.06);
      g.children.forEach((c, i) => (((c as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = [0.7, 0.8, 0.95][i] * (1 - k * 0.6)));
    });
    // 先と 根もとに しぶき
    this.burst(x + Math.cos(dir) * len, z + Math.sin(dir) * len, 0x8ad8ff, 4);
    this.atkShake(0.08);
  }

  /** 床に 広がる 輪(r まで) */
  /** 2026-12-15 鏡の魔女: まわりに 立つ 鏡(r 秒 のこる)。dir = 中心を 向く */
  private soulMirror(x: number, z: number, dir: number, life: number): void {
    const t = this.soulMirrorTex ?? (this.soulMirrorTex = new THREE.TextureLoader().load(assetUrl('assets/adventure/w5_prop_mirror.webp')));
    t.colorSpace = THREE.SRGBColorSpace;
    const h = 2.4;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(h * (238 / 384), h), new THREE.MeshBasicMaterial({ map: t, transparent: true, alphaTest: 0.1, side: THREE.DoubleSide, depthWrite: false }));
    m.position.set(x, h / 2, z);
    m.rotation.y = Math.PI / 2 - dir;
    this.addFx(m, life, (k) => {
      const a = k < 0.1 ? k / 0.1 : k > 0.85 ? (1 - k) / 0.15 : 1;
      (m.material as THREE.MeshBasicMaterial).opacity = a;
    });
    this.groundRing(x, z, 0.8, 0xc04aff, 0.4, 0.15);
  }
  private soulMirrorTex?: THREE.Texture;

  /**
   * 2026-12-16 雷の大ワシの 動き【仮】: ふわふわ 浮く・羽ばたく(技の 時は 速く 大きく)・曲がる 時に 体を かたむける・
   * 床に 降りると つばさを 下ろす・急降下は つばさを たたんで 頭から・雷を ためる 時は つばさを 広げて ふるえる
   */
  private eagleMotion(b: { rig: MonsterRig; wings?: EagleWings; flap?: number; bank?: number; lastFace?: number }, m: Actor, dt: number): void {
    const now = performance.now() / 1000;
    const mv = m.soul?.mv;
    const air = m.airY ?? 0;
    let speed = 6.5;
    let amp = 0.7;
    let spread = 0;
    if (m.act === 'dead') {
      amp = 0;
      spread = -0.6;
    } else if (m.land) {
      speed = 3;
      amp = 0.15;
      spread = -0.5;
    }
    if (mv === 'storm') {
      speed = 30;
      amp = 0.08;
      spread = 1;
    } else if (mv === 'gust' && m.struck) {
      speed = 15;
      amp = 1;
    } else if (mv === 'dive') {
      // 上がる 時は 大きく 羽ばたき、落ちる 時は つばさを たたむ
      const up = (m.soul?.t ?? 0) < 0.6;
      speed = up ? 16 : 4;
      amp = up ? 1 : 0.1;
      spread = up ? 0 : 1;
    } else if (mv === 'charge' || mv === 'streak') {
      speed = 10;
      amp = m.struck ? 0.15 : 0.9;
      spread = m.struck ? 1 : 0;
    } else if (m.soul) {
      speed = 9;
      amp = 0.9;
    }
    b.flap = (b.flap ?? 0) + speed * dt;
    // 向きが かわる 速さ → 体の かたむき
    const face = m.face;
    const turn = b.lastFace === undefined || dt <= 0 ? 0 : Math.atan2(Math.sin(face - b.lastFace), Math.cos(face - b.lastFace)) / dt;
    b.lastFace = face;
    b.bank = (b.bank ?? 0) + (Math.max(-0.5, Math.min(0.5, turn * 0.12)) - (b.bank ?? 0)) * Math.min(1, dt * 6);
    b.wings!.update(b.flap, amp, spread, Math.sin(now * 1.7) * 0.6 - b.bank, b.bank * 1.2, mv === 'storm' ? -0.6 : 0);
    // 浮く(床に 降りて いる 時・倒れた 時は 浮かない)。羽ばたきに 合わせて 上下
    const r = b.rig.root;
    const hover = m.land || m.act === 'dead' ? 0 : 1.1 + Math.sin(now * 2.1 + m.id) * 0.25 - Math.cos(b.flap) * 0.18 * amp;
    r.position.y += hover;
    // かたむき(前の 向き = モデルの x)・急降下の 落ちる 時は 頭を 下へ
    const qq = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -b.bank);
    r.quaternion.multiply(qq);
    const pitch = mv === 'dive' && (m.soul?.t ?? 0) >= 0.6 && air > 0.3 ? -0.9 : (mv === 'charge' || mv === 'streak') && m.struck ? -0.35 : 0;
    if (pitch) r.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), pitch));
  }

  /** 2026-12-16 雷の大ワシの 技の 見た目【仮】: 急降下の 影・突風・雷の 輪・雷を ためる 光・大きな 雷 */
  private eagleFx(style: string, x: number, z: number, dir: number, r: number, arc: number): void {
    if (style === 'diveShadow') {
      const m = new THREE.Mesh(new THREE.CircleGeometry(r, 32), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.45, depthWrite: false }));
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, 0.05, z);
      this.addFx(m, 0.13, (k) => ((m.material as THREE.MeshBasicMaterial).opacity = 0.45 * (1 - k * 0.5)));
    } else if (style === 'gust') {
      // 白い 風の すじが 前へ ながれる
      for (let i = 0; i < 3; i++) {
        const a = dir + (Math.random() * 2 - 1) * arc;
        const d0 = 1.5 + Math.random() * 2;
        const geo = new THREE.PlaneGeometry(2.2, 0.12);
        const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xeaf6ff, transparent: true, opacity: 0.7, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
        m.rotation.x = -Math.PI / 2;
        m.rotation.z = -a;
        const y = 0.4 + Math.random() * 1.6;
        this.addFx(m, 0.45, (k) => {
          const dd = d0 + (r - d0) * k;
          m.position.set(x + Math.cos(a) * dd, y, z + Math.sin(a) * dd);
          (m.material as THREE.MeshBasicMaterial).opacity = 0.7 * Math.sin(Math.PI * k);
        });
      }
    } else if (style === 'thunderRing') {
      const m = new THREE.Mesh(new THREE.RingGeometry(Math.max(0.1, r - 0.45), r, 72, 1, arc, Math.PI * 2 - arc * 2), this.glowMat(0xffe24a, 0.95, THREE.DoubleSide));
      m.rotation.x = -Math.PI / 2;
      m.rotation.z = -dir;
      m.position.set(x, 0.12, z);
      this.addFx(m, 0.16, (k) => ((m.material as THREE.MeshBasicMaterial).opacity = 0.95 * (1 - k)));
      if (Math.random() < 0.5) {
        const a = dir + arc + Math.random() * (Math.PI * 2 - arc * 2);
        this.fxBill('spark', 0xfff2a0, x + Math.cos(a) * r, 0.8, z + Math.sin(a) * r, 1.4, 0.25, 0.5);
      }
    } else if (style === 'stormGlow') {
      this.fxBill('spark', 0xffe24a, x, 2.6, z, Math.min(6, r), 0.35, 0.4);
      this.groundRing(x, z, Math.min(5, r * 0.6), 0xffe24a, 0.35, 0.12);
      if (Math.random() < 0.6) {
        const a = Math.random() * Math.PI * 2;
        this.thunderHit(x + Math.cos(a) * (4 + Math.random() * 5), z + Math.sin(a) * (4 + Math.random() * 5), 0.5);
      }
    } else if (style === 'stormBlast') {
      this.shake = Math.max(this.shake, 1.2);
      this.groundRing(x, z, r, 0xffe24a, 0.7, 0.4);
      this.fxBill('ex_thunder', 0xfff2a0, x, 3, z, 9, 0.5, 0.8);
    }
  }

  /** 2026-12-17 恐竜の 最後の 力: 部屋の 外がわから せまる マグマ(4枚の 板) */
  private lavaEdge: { g: THREE.Group; p: THREE.Mesh[]; tex: THREE.Texture; mat: THREE.MeshBasicMaterial } | null = null;
  private lavaEdgeStep(s: AdvState, now: number): void {
    const E = s.lavaEdge;
    if (!E) {
      if (this.lavaEdge) {
        this.scene.remove(this.lavaEdge.g);
        this.lavaEdge = null;
      }
      return;
    }
    if (!this.lavaEdge) {
      const tex = this.w4Tex('lava', () => skyTexture('floor')).clone();
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.needsUpdate = true;
      const mat = new THREE.MeshBasicMaterial({ map: tex, color: 0xffffff, side: THREE.DoubleSide, transparent: true, opacity: 0.95, depthWrite: false });
      const g = new THREE.Group();
      const p: THREE.Mesh[] = [];
      for (let i = 0; i < 4; i++) {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
        m.rotation.x = -Math.PI / 2;
        g.add(m);
        p.push(m);
      }
      this.scene.add(g);
      this.lavaEdge = { g, p, tex, mat };
    }
    const L = this.lavaEdge;
    const W = E.x1 - E.x0;
    const H = E.z1 - E.z0;
    const k = Math.max(0.01, E.in);
    const set = (m: THREE.Mesh, cx: number, cz: number, w: number, h: number) => {
      m.position.set(cx, 0.06, cz);
      m.scale.set(w, h, 1);
    };
    // 上下(はば いっぱい)・左右(あいだ だけ)
    set(L.p[0], E.x0 + W / 2, E.z0 + k / 2, W, k);
    set(L.p[1], E.x0 + W / 2, E.z1 - k / 2, W, k);
    set(L.p[2], E.x0 + k / 2, E.z0 + H / 2, k, Math.max(0.01, H - 2 * k));
    set(L.p[3], E.x1 - k / 2, E.z0 + H / 2, k, Math.max(0.01, H - 2 * k));
    L.tex.repeat.set(W / 9, H / 9);
    L.tex.offset.set(now * 0.02, -now * 0.012);
    L.mat.color.setScalar(0.85 + Math.sin(now * 2.2) * 0.15);
    // ふちで 火が はねる
    if (Math.random() < 0.25) {
      const side = Math.floor(Math.random() * 4);
      const u = Math.random();
      const x = side < 2 ? E.x0 + u * W : side === 2 ? E.x0 + k : E.x1 - k;
      const z = side < 2 ? (side === 0 ? E.z0 + k : E.z1 - k) : E.z0 + u * H;
      this.fxBill('flame', 0xff6a1a, x, 0.6, z, 1.2, 0.5, 0.5, 0, 0.7);
    }
  }

  /** 2026-12-17 恐竜の 新しい 技の 見た目【仮】 */
  private dinoFx(style: string, x: number, z: number, dir: number, r: number, arc: number): void {
    if (style === 'meteorFall') {
      // 空から 斜めに 落ちてくる 火の 岩(arc 秒で 着く)
      const rock = new THREE.Mesh(new THREE.IcosahedronGeometry(0.55, 0), new THREE.MeshBasicMaterial({ color: 0x5a2a14 }));
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xff7a1a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      glow.scale.set(2.2, 2.2, 1);
      const g = new THREE.Group();
      g.add(rock, glow);
      const sx = x - 5;
      const sz = z - 3;
      this.addFx(g, Math.max(0.1, arc), (k) => {
        const kk = k * k;
        g.position.set(sx + (x - sx) * kk, 18 * (1 - kk) + 0.3, sz + (z - sz) * kk);
        rock.rotation.x += 0.2;
        rock.rotation.y += 0.15;
        if (Math.random() < 0.5) this.fxBill('smoke', 0x6a5048, g.position.x, g.position.y, g.position.z, 1.0, 0.4, 0.6);
      });
    } else if (style === 'flamePatch') {
      const a = Math.random() * Math.PI * 2;
      const rr = Math.random() * r * 0.8;
      this.fxBill('flame', 0xff5a10, x + Math.cos(a) * rr, 0.5, z + Math.sin(a) * rr, 1.2 + Math.random() * 0.6, 0.45, 0.4, 0, 0.7);
      if (Math.random() < 0.4) this.groundRing(x, z, r, 0xff5a10, 0.35, 0.15);
    } else if (style === 'burrowTrail') {
      this.fxBill('smoke', 0x8a6a4a, x + (Math.random() - 0.5) * 0.8, 0.4, z + (Math.random() - 0.5) * 0.8, r, 0.6, 0.5);
      if (Math.random() < 0.4) this.burst(x, z, 0x6a4a2a, 4);
      this.shake = Math.max(this.shake, 0.12);
    } else if (style === 'fireRingFx') {
      const m = new THREE.Mesh(new THREE.RingGeometry(Math.max(0.1, r - 0.55), r, 72, 1, arc, Math.PI * 2 - arc * 2), this.glowMat(0xff5a10, 0.9, THREE.DoubleSide));
      m.rotation.x = -Math.PI / 2;
      m.rotation.z = -dir;
      m.position.set(x, 0.1, z);
      this.addFx(m, 0.12, (k) => ((m.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - k)));
      for (let i = 0; i < 2; i++) {
        const a = dir + arc + Math.random() * (Math.PI * 2 - arc * 2);
        this.fxBill('flame', 0xff6a1a, x + Math.cos(a) * r, 0.9, z + Math.sin(a) * r, 1.6, 0.3, 0.4, 0, 0.6);
      }
    } else if (style === 'lob') {
      // 山なりの 火の玉: (x,z) へ dir の 反対から r の 距離を arc 秒で とぶ
      const sx = x + Math.cos(dir) * r;
      const sz = z + Math.sin(dir) * r;
      const ball = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xff6a1a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      ball.scale.set(1.8, 1.8, 1);
      this.addFx(ball, Math.max(0.1, arc), (k) => {
        ball.position.set(sx + (x - sx) * k, 2.5 + Math.sin(Math.PI * k) * (3 + r * 0.25) - 2.2 * k, sz + (z - sz) * k);
        if (Math.random() < 0.6) this.fxBill('flame', 0xff7a1a, ball.position.x, ball.position.y, ball.position.z, 0.9, 0.25, 0.3, 0, 0.7);
      });
    } else if (style === 'lastStand') {
      this.shake = Math.max(this.shake, 1.2);
      this.groundRing(x, z, r * 2, 0xff3a1a, 1.0, 0.4);
      this.fxBill('flame', 0xff4a10, x, 2.5, z, 7, 0.8, 0.6, 0, 0.7);
    }
  }

  /** 2026-12-15 光の 帯(鏡の 光線・魔王の 突き・恐竜の 突進/火の息) */
  private soulLine(x: number, z: number, dir: number, len: number, w: number, color: number): void {
    const geo = new THREE.PlaneGeometry(len, w);
    geo.translate(len / 2, 0, 0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
    m.rotation.x = -Math.PI / 2;
    m.rotation.z = -dir;
    m.position.set(x, 0.9, z);
    this.addFx(m, 0.35, (k) => {
      (m.material as THREE.MeshBasicMaterial).opacity = 0.8 * (1 - k);
      m.scale.y = 1 - 0.6 * k;
    });
    this.shake = Math.max(this.shake, 0.25);
  }

  private groundRing(x: number, z: number, r: number, color: number, life = 0.45, width = 0.25): void {
    const m = new THREE.Mesh(new THREE.RingGeometry(1 - width, 1, 48), this.glowMat(color));
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, 0.07, z);
    this.addFx(m, life, (k) => {
      m.scale.setScalar(0.2 + r * (1 - (1 - k) * (1 - k)));
      (m.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - k);
    });
  }

  /** ボスの 技の 前の 赤い 印(よける 合図) */
  /** 2026-12-13 ワールド4: 雷が 落ちる(カミナリダマ・雷の大ワシ) */
  private thunderHit(x: number, z: number, r: number): void {
    this.fxBill('ex_thunder', 0xffe24a, x, 2.0, z, Math.max(2.4, r * 2.2), 0.35, 0.7);
    this.fxBill('pillar', 0xfff2a0, x, 2.2, z, 4.2, 0.3, 0.5, 0, 0.35);
    this.fxGround('ring', 0xffe24a, x, z, r * 2, 0.35, 0.7);
    this.burst(x, z, 0xffe24a, 10);
  }
  private bossWarn(e: Extract<AdvEvent, { kind: 'bossWarn' }>): void {
    if (e.move === 'spit' || e.move === 'summon' || e.move === 'wave3') return;
    // 2026-12-15 ワールド5 ボス(魔女・魔王): 形を ボス側が 決める(扇・円・帯・輪)
    if (e.shape) {
      let sg: THREE.BufferGeometry;
      const arc = e.arc ?? 0.8;
      if (e.shape === 'arc') sg = arc >= Math.PI ? new THREE.CircleGeometry(e.r, 40) : new THREE.CircleGeometry(e.r, 24, -arc, arc * 2);
      else if (e.shape === 'ring') sg = new THREE.RingGeometry(Math.max(0.1, e.r - 0.35), e.r, 48);
      // 2026-12-16 雷の 輪: すき間の ある 輪(すき間は 色なし)
      else if (e.shape === 'ringgap') sg = new THREE.RingGeometry(e.w ?? 1, e.r, 72, 1, arc, Math.PI * 2 - arc * 2);
      else if (e.shape === 'line') {
        sg = new THREE.PlaneGeometry(e.r, e.w ?? 1.6);
        sg.translate(e.r / 2, 0, 0);
      } else sg = new THREE.CircleGeometry(e.r, 32);
      // 2026-12-16 雷の大ワシは 黄色・安全な 場所は 緑
      const col = e.shape === 'safe' ? 0x3ad05a : e.mob === 'kagami' || e.mob === 'kagamic' ? 0xc04aff : e.mob === 'raiwashi' ? 0xffc21a : 0xff2a3a;
      const sm = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide }));
      sm.rotation.x = -Math.PI / 2;
      sm.rotation.z = -e.dir;
      sm.position.set(e.x, 0.06, e.z);
      this.addFx(sm, e.time, (k) => {
        (sm.material as THREE.MeshBasicMaterial).opacity = 0.16 + 0.34 * k;
      });
      return;
    }
    let geo: THREE.BufferGeometry;
    if (e.move === 'club') geo = new THREE.CircleGeometry(e.r, 24, -0.8, 1.6);
    else if (e.move === 'quake') geo = new THREE.RingGeometry(e.r - 0.3, e.r, 48);
    else if (e.move === 'roll' || e.move === 'charge' || e.move === 'rock' || e.move === 'tornado' || e.move === 'beam') {
      // 走る・投げる 道すじ(帯)・水の ビームの 線
      const wd = e.move === 'rock' ? 1.6 : e.move === 'beam' ? 1.6 : 2.6;
      geo = new THREE.PlaneGeometry(e.r, wd);
      geo.translate(e.r / 2, 0, 0);
    } else geo = new THREE.CircleGeometry(e.r, 32);
    // 2026-12-02 ワールド2: 水柱は 青・ツタは 緑・竜巻は 道すじ
    // 2026-12-13 雷の大ワシ: 雷は 黄色
    const wc = e.mob === 'raiwashi' && (e.move === 'geyser' || e.move === 'rain') ? 0xffd23a : e.move === 'geyser' || e.move === 'beam' ? 0x3a9aff : e.move === 'vine' ? 0x3ad05a : 0xff2a3a;
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: wc, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide }));
    m.rotation.x = -Math.PI / 2;
    if (e.move === 'club' || e.move === 'roll' || e.move === 'charge' || e.move === 'rock' || e.move === 'tornado' || e.move === 'beam') m.rotation.z = -e.dir;
    m.position.set(e.x, 0.06, e.z);
    this.addFx(m, e.time, (k) => {
      (m.material as THREE.MeshBasicMaterial).opacity = 0.18 + 0.3 * k;
    });
    // 水の ビームの ため: ボスの 口もとに 水の 光が あつまる
    if (e.move === 'beam') {
      const orb = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0x6ad8ff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
      orb.position.set(e.x + Math.cos(e.dir) * 1.4, 2.2, e.z + Math.sin(e.dir) * 1.4);
      this.addFx(orb, e.time, (k) => {
        orb.scale.setScalar(0.4 + k * 2.2);
        orb.material.opacity = 0.4 + 0.6 * k;
      });
    }
    // ボスの 魔法(水柱・ツタ・竜巻): うすい 紫の モヤ
    if (e.move === 'geyser' || e.move === 'vine' || e.move === 'tornado') {
      const hz = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0x7a2ad0, transparent: true, opacity: 0, depthWrite: false }));
      hz.position.set(e.x, 0.6, e.z);
      hz.scale.setScalar(e.move === 'tornado' ? 2.4 : e.r * 2.4);
      this.addFx(hz, e.time, (k) => {
        hz.material.opacity = 0.28 * Math.sin(Math.PI * Math.min(1, k * 1.2));
      });
    }
  }

  /** 通常攻撃の 見た目(2D: 床に 平らな 光。段ごとに 左・右・大きく) */
  /**
   * 通常攻撃の 見た目(2026-11-26 企画者「安っぽい・もっと 重厚感・範囲を スタイリッシュに」)。
   * 先が 細い 三日月の 光を 振りぬく(1段め 右→左・2段め 左→右・3段め 大きく 1回転)。外がわに 白い 芯、少し 遅れて 色の 残像
   */
  private jabFx(e: Extract<AdvEvent, { kind: 'jab' }>): void {
    if (e.style === 'shot') return;
    const big = e.chain === 3;
    const side = e.chain === 2 ? -1 : 1;
    const color = e.style === 'whip' ? 0x30ff60 : e.style === 'dash' ? 0xffc010 : big ? 0xff4a08 : 0xff7a18;
    // 2026-11-26 企画者「通常攻撃の 当たる 位置が 分かりにくい」→ 光の 大きさ・広さを 当たる 広さと 同じに。床に 当たる 範囲を 出す
    const r = e.range;
    const arc = e.arc * 2;
    const sweep = big ? 0.9 : 0.6;
    const life = big ? 0.36 : 0.26;
    const layer = (rr: number, w: number, col: number, op: number, delay: number, y: number) => {
      const mat = new THREE.MeshBasicMaterial({ map: slashTexture(), color: col, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
      mat.color.multiplyScalar(1.5);
      const m = new THREE.Mesh(crescentGeometry(rr, w, arc), mat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(e.x, y, e.z);
      this.addFx(m, life + delay, (k) => {
        const t = Math.max(0, (k * (life + delay) - delay) / life);
        const ease = 1 - Math.pow(1 - t, 3);
        // 振りぬく: 向きが 回りながら 少し ふくらむ
        m.rotation.z = -e.dir - side * sweep * (1 - ease);
        m.scale.setScalar(0.85 + ease * 0.2);
        (m.material as THREE.MeshBasicMaterial).opacity = op * (t < 0.1 ? t / 0.1 : 1 - Math.pow((t - 0.1) / 0.9, 2));
      });
    };
    // 床: 当たる 範囲(扇)。うすく ぬって ふちを 光らせる
    const fan = new THREE.Group();
    const fill = new THREE.Mesh(new THREE.CircleGeometry(r, 32, -arc / 2, arc), this.glowMat(color, 0.28, THREE.DoubleSide));
    const rim = new THREE.Mesh(new THREE.RingGeometry(r - 0.07, r, 32, 1, -arc / 2, arc), this.glowMat(0xffffff, 0.8, THREE.DoubleSide));
    fan.add(fill, rim);
    for (const sgn of [-1, 1]) {
      const ln = new THREE.Mesh(new THREE.PlaneGeometry(r, 0.05), this.glowMat(color, 0.6, THREE.DoubleSide));
      ln.position.set(Math.cos((sgn * arc) / 2) * r * 0.5, Math.sin((sgn * arc) / 2) * r * 0.5, 0);
      ln.rotation.z = (sgn * arc) / 2;
      fan.add(ln);
    }
    fan.rotation.x = -Math.PI / 2;
    fan.rotation.z = -e.dir;
    fan.position.set(e.x, 0.06, e.z);
    this.addFx(fan, big ? 0.3 : 0.24, (k) => {
      (fill.material as THREE.MeshBasicMaterial).opacity = 0.28 * (1 - k);
      (rim.material as THREE.MeshBasicMaterial).opacity = 0.8 * (1 - k);
      for (const c of fan.children.slice(2)) ((c as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 0.6 * (1 - k);
    });
    layer(r, r * 0.42, color, 1, 0.03, 0.32);
    layer(r, r * 0.09, 0xffffff, 0.9, 0, 0.36);
    if (big) {
      // 3段め: 床に 衝撃の 輪 + 強い ゆれ
      this.groundRing(e.x + Math.cos(e.dir) * 0.8, e.z + Math.sin(e.dir) * 0.8, r * 1.1, 0xffb050, 0.4, 0.12);
      this.atkShake(0.3);
    } else this.atkShake(0.06);
    if (e.style === 'dash') {
      const t = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.5), new THREE.MeshBasicMaterial({ map: slashTexture(), color: 0xffe24a, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
      t.rotation.x = -Math.PI / 2;
      t.rotation.z = -e.dir;
      t.position.set(e.x - Math.cos(e.dir) * 1.1, 0.2, e.z - Math.sin(e.dir) * 1.1);
      this.addFx(t, 0.25, (k) => ((t.material as THREE.MeshBasicMaterial).opacity = 0.8 * (1 - k)));
    }
  }

  /** 敵の 近くの 攻撃の 企画者の 絵(2026-11-27 design/adventure/melee)。なければ プログラムの 絵 */
  private meleeArt(name: string): THREE.Texture {
    const path = `assets/adventure/fx_${name}.webp`;
    const url = assetUrl(path);
    if ((window as { __MONZ_ASSETS?: Record<string, string> }).__MONZ_ASSETS && url === path) return meleeTexture(name);
    let t = this.propTex.get(`fx_${name}`);
    if (!t) {
      t = new THREE.TextureLoader().load(url);
      t.colorSpace = THREE.SRGBColorSpace;
      this.propTex.set(`fx_${name}`, t);
    }
    return t;
  }

  /** 敵の 近くの 攻撃の 見た目(牙・ひっかき・地割れ・音の 波・胞子・けむり) */
  private enemyFx(e: Extract<AdvEvent, { kind: 'mobFx' }>): void {
    const bill = (tex: string, x: number, y: number, z: number, size: number, life: number, tick?: (m: THREE.Sprite, k: number) => void, rot = 0) => {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.meleeArt(tex), transparent: true, depthWrite: false, depthTest: false }));
      sp.position.set(x, y, z);
      sp.material.rotation = rot;
      sp.renderOrder = 7;
      this.addFx(sp, life, (k) => {
        sp.scale.setScalar(size);
        sp.material.opacity = k < 0.6 ? 1 : (1 - k) / 0.4;
        tick?.(sp, k);
      });
    };
    const flat = (tex: string, x: number, z: number, size: number, life: number, rotZ = 0, grow = 0.3) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: this.meleeArt(tex), transparent: true, depthWrite: false, side: THREE.DoubleSide }));
      m.rotation.set(-Math.PI / 2, 0, rotZ);
      m.position.set(x, 0.05, z);
      this.addFx(m, life, (k) => {
        m.scale.setScalar(1 - grow + grow * Math.min(1, k * 3));
        (m.material as THREE.MeshBasicMaterial).opacity = k < 0.6 ? 1 : (1 - k) / 0.4;
      });
    };
    const fx = e.x + Math.cos(e.dir) * 1.0;
    const fz = e.z + Math.sin(e.dir) * 1.0;
    const screenRot = Math.atan2(-Math.sin(e.dir) * 0.71, Math.cos(e.dir));
    switch (e.style) {
      case 'bite':
      case 'ambush':
        // 牙が とじる
        bill('bite', fx, 0.9, fz, 1.3, 0.3, (m, k) => m.scale.set(1.3, 1.3 * (1.2 - 0.6 * Math.min(1, k * 3)), 1));
        break;
      case 'slash':
        bill('claw', fx, 1.0, fz, 1.8, 0.3, undefined, screenRot);
        break;
      case 'smash':
      case 'ring':
        flat('crack', e.style === 'ring' ? e.x : fx, e.style === 'ring' ? e.z : fz, e.style === 'ring' ? e.r * 2 : 2.6, 0.7, Math.random() * 6);
        bill('smoke', e.style === 'ring' ? e.x : fx, 0.6, e.style === 'ring' ? e.z : fz, e.style === 'ring' ? e.r * 1.2 : 2, 0.6);
        if (e.style === 'ring') this.groundRing(e.x, e.z, e.r, 0xffb060, 0.45, 0.12);
        this.atkShake(0.25);
        break;
      case 'wave':
        // 音の 波が 前へ 3つ
        for (let i = 0; i < 3; i++) {
          const d = 0.8 + i * (e.r / 3);
          const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.meleeArt('sound'), transparent: true, depthWrite: false, depthTest: false }));
          sp.material.rotation = screenRot;
          sp.renderOrder = 7;
          this.addFx(sp, 0.35 + i * 0.08, (k) => {
            const t = Math.max(0, k * (0.35 + i * 0.08) - i * 0.08) / 0.35;
            sp.visible = t > 0;
            sp.position.set(e.x + Math.cos(e.dir) * d * (0.6 + t * 0.4), 1.0, e.z + Math.sin(e.dir) * d * (0.6 + t * 0.4));
            sp.scale.setScalar(1.2 + i * 0.4);
            sp.material.opacity = 1 - t;
          });
        }
        break;
      case 'spore':
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * Math.PI * 2;
          bill('powder', e.x + Math.cos(a) * e.r * 0.5, 0.7, e.z + Math.sin(a) * e.r * 0.5, e.r * 0.9, 0.7, (m, k) => m.position.setY(0.7 + k * 0.6));
        }
        break;
      case 'blink':
        bill('smoke', e.x, 0.9, e.z, 1.8, 0.45);
        this.burst(e.x, e.z, 0x9ae8ff, 10);
        break;
    }
  }

  /** 当たった 所の 光(白い 光の 玉 + 放射の すじ)。重い 手ごたえ */
  private impact(x: number, z: number, color: number, big: boolean): void {
    const fl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xffffff, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending }));
    fl.position.set(x, 1.0, z);
    fl.renderOrder = 5;
    this.addFx(fl, big ? 0.22 : 0.15, (k) => {
      fl.scale.setScalar((big ? 3.4 : 2.4) * (0.5 + k * 0.8));
      fl.material.opacity = 1 - k;
    });
    const n = big ? 10 : 7;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.4;
      const len = (big ? 2.0 : 1.4) * (0.6 + Math.random() * 0.5);
      const ln = new THREE.Mesh(new THREE.PlaneGeometry(len, 0.09), this.glowMat(i % 2 ? color : 0xffffff, 1, THREE.DoubleSide));
      ln.position.set(x, 1.0, z);
      ln.quaternion.copy(this.camera.quaternion);
      ln.rotateZ(a);
      this.addFx(ln, 0.16, (k) => {
        const d = 0.3 + k * len * 0.6;
        ln.position.set(x, 1.0, z);
        ln.quaternion.copy(this.camera.quaternion);
        ln.rotateZ(a);
        ln.translateX(d);
        ln.scale.x = 1 - k * 0.7;
        (ln.material as THREE.MeshBasicMaterial).opacity = 1 - k;
      });
    }
  }

  /** 木箱の かけら */
  private splinters(x: number, z: number, n: number, colors: [number, number] = [0x8a5a32, 0x5a3a20]): void {
    for (let i = 0; i < n; i++) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 0.12), new THREE.MeshLambertMaterial({ color: i % 3 ? colors[0] : colors[1], transparent: true }));
      const a = Math.random() * Math.PI * 2;
      const sp = 2 + Math.random() * 3;
      const vy = 3 + Math.random() * 3;
      const rx = Math.random() * 10;
      this.addFx(b, 0.6, (k) => {
        const t = k * 0.6;
        b.position.set(x + Math.cos(a) * sp * t, Math.max(0.05, 0.8 + vy * t - 9 * t * t), z + Math.sin(a) * sp * t);
        b.rotation.set(rx * t, rx * t * 0.7, 0);
        (b.material as THREE.MeshLambertMaterial).opacity = k > 0.7 ? (1 - k) / 0.3 : 1;
      });
    }
  }

  /** 技を 出した 時の 見た目(種類ごと) */
  private techFx(e: Extract<AdvEvent, { kind: 'tech' }>): void {
    const c = EL_HEX[e.element] ?? 0xffffff;
    const dir = e.dir;
    switch (e.fx) {
      case 'melee':
      case 'combo':
      case 'drain': {
        // 前に 三日月の 光(ひっかき・連続 打ち)
        const n = e.fx === 'combo' ? 3 : 1;
        for (let i = 0; i < n; i++) {
          const m = new THREE.Mesh(new THREE.RingGeometry(e.r * 0.55, e.r, 24, 1, -1.1, 2.2), this.glowMat(e.fx === 'drain' ? 0x6aff8a : c));
          m.rotation.x = -Math.PI / 2;
          m.rotation.z = -dir;
          m.position.set(e.x, 0.6 + i * 0.25, e.z);
          const delay = i * 0.12;
          this.addFx(m, 0.32 + delay, (k) => {
            const kk = Math.max(0, (k * (0.32 + delay) - delay) / 0.32);
            m.visible = k * (0.32 + delay) >= delay;
            m.scale.setScalar(0.7 + kk * 0.4);
            (m.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - kk);
          });
        }
        break;
      }
      case 'spin':
        this.groundRing(e.x, e.z, e.r, c, 0.4, 0.4);
        this.burst(e.x, e.z, c, 14);
        break;
      case 'rush': {
        // 走った あとに 光の すじ
        const m = new THREE.Mesh(new THREE.PlaneGeometry(6, 1.1), this.glowMat(c, 0.7, THREE.DoubleSide));
        m.rotation.x = -Math.PI / 2;
        m.rotation.z = -dir;
        m.position.set(e.x + Math.cos(dir) * 3, 0.1, e.z + Math.sin(dir) * 3);
        this.addFx(m, 0.45, (k) => ((m.material as THREE.MeshBasicMaterial).opacity = 0.7 * (1 - k)));
        break;
      }
      case 'beam': {
        // 2026-11-07 企画者「ビームとか もっと 2D ぽく」→ 床に 平らな 光の 帯(白い しん・色の ふち・先の 丸)
        const g = new THREE.Group();
        const mk = (w: number, color: number, op: number) => {
          const m = new THREE.Mesh(new THREE.PlaneGeometry(e.len, w), this.glowMat(color, op, THREE.DoubleSide));
          m.rotation.x = -Math.PI / 2;
          m.position.x = e.len / 2;
          g.add(m);
          return m;
        };
        const outer = mk(e.r * 1.25, c, 0.55);
        const mid = mk(e.r * 0.7, c, 0.8);
        const core = mk(e.r * 0.3, 0xffffff, 1);
        const tip = new THREE.Mesh(new THREE.CircleGeometry(e.r * 0.75, 24), this.glowMat(c, 0.8));
        tip.rotation.x = -Math.PI / 2;
        tip.position.x = e.len;
        g.add(tip);
        g.rotation.y = -dir;
        // 体の 前から 出す(2026-11-07 企画者)
        g.position.set(e.x + Math.cos(dir) * 0.9, 0.9, e.z + Math.sin(dir) * 0.9);
        this.addFx(g, 0.5, (k) => {
          const w = k < 0.15 ? k / 0.15 : 1 - (k - 0.15) / 0.85;
          for (const [m, op] of [[outer, 0.55], [mid, 0.8], [core, 1], [tip, 0.8]] as const) {
            m.scale.set(1, Math.max(0.05, w), 1);
            (m.material as THREE.MeshBasicMaterial).opacity = op * Math.max(0, w);
          }
          tip.scale.setScalar(Math.max(0.05, w));
        });
        break;
      }
      case 'quake':
        this.groundRing(e.x, e.z, e.r, c, 0.5, 0.3);
        this.groundRing(e.x, e.z, e.r * 0.6, 0xffffff, 0.35, 0.2);
        this.atkShake(0.35);
        break;
      case 'drop':
        this.groundRing(e.tx, e.tz, e.r, c, 0.45, 0.35);
        this.burst(e.tx, e.tz, c, 16);
        this.atkShake(0.4);
        break;
      case 'pillar': {
        // 2D: 床に 光の 円と 星の 形の 光が はじける
        const g = new THREE.Group();
        const disc = new THREE.Mesh(new THREE.CircleGeometry(e.r, 32), this.glowMat(c, 0.6));
        const star = new THREE.Mesh(starGeometry(e.r * 1.1, e.r * 0.35, 8), this.glowMat(0xffffff, 0.9));
        for (const m of [disc, star]) m.rotation.x = -Math.PI / 2;
        g.add(disc, star);
        g.position.set(e.tx, 0.1, e.tz);
        this.addFx(g, 0.55, (k) => {
          disc.scale.setScalar(0.3 + k * 0.8);
          star.scale.setScalar(0.4 + Math.min(1, k * 3) * 0.8);
          star.rotation.z = k * 1.5;
          (disc.material as THREE.MeshBasicMaterial).opacity = 0.6 * (1 - k);
          (star.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - k);
        });
        this.groundRing(e.tx, e.tz, e.r, c, 0.6, 0.3);
        this.atkShake(0.45);
        break;
      }
      case 'debuff':
        // ほえる 声の 波(3重)
        for (let i = 0; i < 3; i++) this.groundRing(e.x, e.z, e.r * (0.6 + i * 0.2), 0xb070ff, 0.5 + i * 0.12, 0.12);
        break;
      case 'heal':
        this.groundRing(e.x, e.z, e.r, 0x6aff8a, 0.6, 0.2);
        break;
      case 'barrier':
        this.groundRing(e.x, e.z, 1.6, 0x8ad0ff, 0.4, 0.3);
        break;
      case 'buff':
        this.groundRing(e.x, e.z, 1.6, 0xff6a3a, 0.4, 0.3);
        this.burst(e.x, e.z, 0xff8a3a, 12);
        break;
      default:
        break;
    }
  }


  /** 床と 壁(箱を ならべる) */
  /** しかけの 見た目【仮】: 扉(しかけの 種類で 色)・スイッチ・箱・鍵・ワープ */
  /** しかけ・扉の 企画者の 絵(2026-11-27 design/adventure/gimmicks)。確認用ページに ない 時は null(前の 形) */
  private gimTex(name: string): THREE.Texture | null {
    const path = `assets/adventure/gim_${name}.webp`;
    const url = assetUrl(path);
    if ((window as { __MONZ_ASSETS?: Record<string, string> }).__MONZ_ASSETS && url === path) return null;
    let t = this.propTex.get(`gim_${name}`);
    if (!t) {
      t = new THREE.TextureLoader().load(url);
      t.colorSpace = THREE.SRGBColorSpace;
      this.propTex.set(`gim_${name}`, t);
    }
    return t;
  }
  /** カメラに 向いた 板(扉・箱。カメラは いつも 同じ 向き = 45度 見下ろし) */
  private gimBoard(tex: THREE.Texture, w: number, h: number): THREE.Mesh {
    const g = new THREE.PlaneGeometry(w, h);
    g.translate(0, h / 2, 0);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.3, color: 0xe8e4f0 }));
    m.rotation.x = -Math.PI / 4;
    return m;
  }

  /** 看板(文字の 板) */
  /**
   * 街の 絵(企画者の 絵。カメラの ほうを 向く 板。下の はしが 地面)。sign: 絵の 中の 看板に 字を 書く(x・y は 字の まん中・w・h は 字の 大きさ。絵の はばと 高さを 1 と して)
   */
  private townArt(file: string, h: number, aspect: number, x: number, z: number, sign?: { text: string; x: number; y: number; w: number; h: number; color: string }): THREE.Sprite {
    const key = sign ? '' : file;
    const had = key ? this.artMats.get(key) : undefined;
    const mat = had ?? new THREE.SpriteMaterial({ transparent: true, alphaTest: 0.05 });
    if (key && !had) this.artMats.set(key, mat);
    const sp = new THREE.Sprite(mat);
    sp.center.set(0.5, 0.02);
    sp.scale.set(h * aspect, h, 1);
    sp.position.set(x, 0, z);
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      const g = c.getContext('2d')!;
      g.drawImage(img, 0, 0);
      if (sign) {
        let fs = Math.round(c.height * sign.h);
        g.font = `900 ${fs}px ${UI_FONT}`;
        const tw = g.measureText(sign.text).width;
        if (tw > c.width * sign.w) fs = Math.floor((fs * c.width * sign.w) / tw);
        g.font = `900 ${fs}px ${UI_FONT}`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillStyle = sign.color;
        g.fillText(sign.text, c.width * sign.x, c.height * sign.y);
      }
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      mat.map = t;
      mat.needsUpdate = true;
    };
    if (!had) img.src = assetUrl(file);
    return sp;
  }
  /** 同じ 絵の 板は 1つの 絵を 使い回す(木 など 数が 多い) */
  private artMats = new Map<string, THREE.SpriteMaterial>();
  /** 街の 木(2026-12-05 企画者の 絵) */
  private townTree(x: number, z: number, k = 1): THREE.Sprite {
    return this.townArt('assets/adventure/town_tree.webp', 3.4 * k, 416 / 448, x, z);
  }
  /** 名前の 板(いつも カメラの ほうを 向く。y は 板の まん中の 高さ) */
  private signSprite(text: string, w: number, h: number, bg: string, fg: string, x: number, y: number, z: number): THREE.Sprite {
    const map = (this.signBoard(text, w, h, bg, fg).material as THREE.MeshBasicMaterial).map;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true }));
    sp.scale.set(w, h, 1);
    sp.position.set(x, y, z);
    return sp;
  }
  private signBoard(text: string, w: number, h: number, bg: string, fg: string): THREE.Mesh {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = Math.round((512 * h) / w);
    const g = c.getContext('2d')!;
    g.fillStyle = bg;
    g.fillRect(0, 0, c.width, c.height);
    g.strokeStyle = 'rgba(0,0,0,.55)';
    g.lineWidth = 14;
    g.strokeRect(7, 7, c.width - 14, c.height - 14);
    g.fillStyle = fg;
    g.font = `900 ${Math.round(c.height * 0.55)}px sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, c.width / 2, c.height / 2 + 4);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, transparent: true }));
  }
  /** 街の 人(仮の 形): 服・頭・帽子 */
  private npcFigure(coat: number, hat: number): THREE.Group {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.5, 1.3, 14), new THREE.MeshStandardMaterial({ color: coat, roughness: 0.7 }));
    body.position.y = 0.65;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 12), new THREE.MeshStandardMaterial({ color: 0xf0c8a0, roughness: 0.8 }));
    head.position.y = 1.55;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.36, 0.2, 14), new THREE.MeshStandardMaterial({ color: hat, roughness: 0.6 }));
    cap.position.y = 1.78;
    g.add(body, head, cap);
    for (const sd of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 6), new THREE.MeshBasicMaterial({ color: 0x1a1420 }));
      eye.position.set(sd * 0.1, 1.58, 0.27);
      g.add(eye);
    }
    return g;
  }
  /** 絵の 模様(草・石だたみ・土)。くり返して 貼る */
  private patternTex(kind: 'grass' | 'stone' | 'dirt' | 'plaster' | 'wood' | 'roof', rep: number): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d')!;
    const base = { grass: '#6cbc4a', stone: '#cfc6ae', dirt: '#d8b47a', plaster: '#f4ead2', wood: '#9a6a3a', roof: '#c8443a' }[kind];
    g.fillStyle = base;
    g.fillRect(0, 0, 128, 128);
    const rnd = mulberry32(kind.length * 977);
    if (kind === 'grass') {
      for (let i = 0; i < 260; i++) {
        g.fillStyle = rnd() < 0.5 ? '#5aa83c' : '#80cc5a';
        g.fillRect(rnd() * 128, rnd() * 128, 2, 4 + rnd() * 4);
      }
      for (let i = 0; i < 6; i++) {
        g.fillStyle = rnd() < 0.5 ? '#ffffff' : '#ffe24a';
        g.beginPath();
        g.arc(rnd() * 128, rnd() * 128, 2, 0, Math.PI * 2);
        g.fill();
      }
    } else if (kind === 'stone') {
      g.strokeStyle = '#a89e86';
      g.lineWidth = 3;
      for (let y = 0; y < 4; y++)
        for (let x = 0; x < 4; x++) {
          g.fillStyle = rnd() < 0.5 ? '#d8d0b8' : '#c2b89e';
          const ox = (y % 2) * 16;
          g.fillRect(x * 32 + ox + 2, y * 32 + 2, 28, 28);
          g.strokeRect(x * 32 + ox + 2, y * 32 + 2, 28, 28);
        }
    } else if (kind === 'dirt') {
      for (let i = 0; i < 160; i++) {
        g.fillStyle = rnd() < 0.5 ? '#c8a06a' : '#e4c890';
        g.fillRect(rnd() * 128, rnd() * 128, 3, 3);
      }
    } else if (kind === 'plaster') {
      for (let i = 0; i < 80; i++) {
        g.fillStyle = rnd() < 0.5 ? '#ece0c4' : '#fff6e0';
        g.fillRect(rnd() * 128, rnd() * 128, 4, 4);
      }
    } else if (kind === 'wood') {
      for (let x = 0; x < 128; x += 16) {
        g.fillStyle = (x / 16) % 2 ? '#8a5a2e' : '#a8743e';
        g.fillRect(x, 0, 15, 128);
      }
    } else if (kind === 'roof') {
      for (let y = 0; y < 128; y += 16) {
        g.fillStyle = (y / 16) % 2 ? '#b83a32' : '#d4504a';
        g.fillRect(0, y, 128, 14);
      }
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rep, rep);
    return t;
  }
  /** 街(2026-12-01 企画者「街が 暗すぎる。ドラクエの 街とか 村 みたいな 感じ」): 昼・草地・石だたみの 広場・土の 道・家・木・花・井戸・たる */
  private buildTown(s: AdvState): void {
    this.artMats.clear();
    const f = s.floor;
    const W = f.w * CELL;
    const H = f.h * CELL;
    const add = (o: THREE.Object3D) => this.scene.add(o);
    // 草地(まわりも 広く)
    const grass = new THREE.Mesh(new THREE.PlaneGeometry(W + 60, H + 60), new THREE.MeshStandardMaterial({ map: this.patternTex('grass', 14), roughness: 1 }));
    grass.rotation.x = -Math.PI / 2;
    grass.position.set(W / 2, 0, H / 2);
    grass.receiveShadow = true;
    add(grass);
    // 石だたみの 広場(建物の 前)と 土の 道(南から 広場へ)
    const plaza = new THREE.Mesh(new THREE.PlaneGeometry(W - 6, 9), new THREE.MeshStandardMaterial({ map: this.patternTex('stone', 1), roughness: 0.9 }));
    (plaza.material as THREE.MeshStandardMaterial).map!.repeat.set((W - 6) / 4, 9 / 4);
    plaza.rotation.x = -Math.PI / 2;
    plaza.position.set(W / 2, 0.02, 16.5);
    plaza.receiveShadow = true;
    add(plaza);
    const road = new THREE.Mesh(new THREE.PlaneGeometry(4.5, H - 16), new THREE.MeshStandardMaterial({ map: this.patternTex('dirt', 1), roughness: 1 }));
    (road.material as THREE.MeshStandardMaterial).map!.repeat.set(1, (H - 16) / 4);
    road.rotation.x = -Math.PI / 2;
    road.position.set(W / 2, 0.015, 21 + (H - 16) / 2 - 1);
    add(road);
    // 建物: 装備屋(赤い 屋根の 木の 家)・アジト(青い 屋根の 2階建て)
    // 2026-12-05 企画者の 絵(design/adventure/town/street/shop.png)。カメラの ほうを 向く 板。看板の 字は 板の 上に 書く
    add(this.townArt('assets/adventure/town_shop.webp', 10.4, 735 / 768, 8, 11.2, { text: '装備屋', x: 0.528, y: 0.407, w: 0.34, h: 0.075, color: '#4a2410' }));
    // 2026-12-05 企画者の 絵(アジト)。看板の 字は 板の 上に 書く
    add(this.townArt('assets/adventure/town_hideout.webp', 11.4, 736 / 768, 31, 11.2, { text: 'アジト', x: 0.503, y: 0.643, w: 0.22, h: 0.06, color: '#4a2410' }));
    // ガチャの 機械 2台(建物の 間)
    const C = (cx: number, cy: number) => ({ x: (cx + 0.5) * CELL, z: (cy + 0.5) * CELL });
    // 2026-12-05 企画者の 絵(ガチャの 機械)。上に 名前の 板
    for (const [file, label, cx] of [['town_gacha_red', '武器ガチャ', 8], ['town_gacha_blue', '装備ガチャ', 10]] as const) {
      add(this.townArt(`assets/adventure/${file}.webp`, 2.5, 322 / 512, C(cx, 4).x, C(cx, 4).z));
      // 2026-12-05 企画者「文字が 小さくて 見えない」→ 大きく・カメラの ほうを 向く 板
      add(this.signSprite(label, 3.2, 0.95, '#1a1030', '#ffd23a', C(cx, 4).x, 3.7, C(cx, 4).z));
    }
    // 倉庫(2026-12-01 企画者「倉庫は 木の 箱」→ 2026-12-05 企画者の 絵「宝箱っぽい 木箱」)。上に 名前の 板
    add(this.townArt('assets/adventure/town_storage.webp', 1.6, 384 / 339, C(1, 7).x, C(1, 7).z));
    {
      add(this.signSprite('倉庫', 2.6, 0.95, '#7ad8ff', '#16101c', C(1, 7).x, 2.75, C(1, 7).z));
    }
    // 井戸・花だん・たると 木箱・街灯(2026-12-05 企画者の 絵)
    add(this.townArt('assets/adventure/town_well.webp', 3.0, 385 / 448, C(4, 10).x, C(4, 10).z));
    add(this.townArt('assets/adventure/town_flowers.webp', 1.15, 512 / 220, C(15, 10).x, C(15, 10).z));
    for (const [x, z] of [[14.6, 12.9], [1.8, 12.8]] as const) add(this.townArt('assets/adventure/town_crates.webp', 1.5, 384 / 304, x, z));
    for (const x of [11, 27]) add(this.townArt('assets/adventure/town_lamp.webp', 3.4, 116 / 448, x, 20.5));
    // 街の まわり: 木(左右と 奥)・手前は 低い さく(カメラの じゃまに ならない)
    for (let y = 0; y < f.h; y++) {
      add(this.townTree(-1.0, y * CELL + 1, 1 + ((y * 7) % 3) * 0.12));
      add(this.townTree(W + 1.0, y * CELL + 1, 1 + ((y * 5) % 3) * 0.12));
      add(this.townTree(-4.5, y * CELL + 2, 1.2));
      add(this.townTree(W + 4.5, y * CELL + 2, 1.2));
    }
    for (let x = 0; x < f.w; x++) {
      if (x > 6 && x < 12) add(this.townTree(x * CELL + 1, 0.2, 1.1));
      add(this.townTree(x * CELL + 1, -3.5, 1.3));
    }
    const fenceM = new THREE.MeshStandardMaterial({ color: 0x9a6a3a, roughness: 0.8 });
    for (let x = 0; x <= W; x += 1.2) {
      if (Math.abs(x - W / 2) < 2.5) continue;
      const pst = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.8, 0.16), fenceM);
      pst.position.set(x, 0.4, H - 1.2);
      add(pst);
    }
    for (const yy of [0.3, 0.6]) {
      for (const [x0, x1] of [[0, W / 2 - 2.5], [W / 2 + 2.5, W]] as const) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, 0.1, 0.08), fenceM);
        rail.position.set((x0 + x1) / 2, yy, H - 1.2);
        add(rail);
      }
    }
    if (s.spots?.some((sp) => sp.id === 'farmer')) this.buildRanch();
    if (s.spots?.some((sp) => sp.id === 'rumor')) this.buildRumor();
  }

  /** うわさ好きの 女の人(2026-12-09 企画者「ワールド3 クリアしたら 街の 左下に 女の人」)。絵は 2026-12-11 企画者の 絵(前の 仮の 絵は unused/adventure/) */
  private buildRumor(): void {
    const tex = new THREE.TextureLoader().load(assetUrl('assets/adventure/town_rumor.webp'));
    tex.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, alphaTest: 0.05 }));
    sp.center.set(0.5, 0.02);
    sp.scale.set(2.2 * (206 / 512), 2.2, 1);
    sp.position.set(3.5 * CELL, 0, 13.5 * CELL);
    this.scene.add(sp);
    // 2026-12-11 企画者「1匹でも モンスター 捕まえてたら 吹き出しで 助けて！って 出そう」
    const bub = new THREE.Sprite(new THREE.SpriteMaterial({ map: stampTexture({ text: '助けて！', color: '#ff3a3a' }), transparent: true, depthTest: false }));
    bub.renderOrder = 22;
    bub.scale.set(2.4, 1.2, 1);
    bub.center.set(0.5, 0);
    bub.position.set(3.5 * CELL, 2.75, 13.5 * CELL);
    bub.visible = this.rumorHelp;
    this.scene.add(bub);
    this.rumorBub = bub;
  }
  private rumorHelp = false;
  private rumorBub?: THREE.Sprite;
  /** 女の人の 頭の 上の「助けて！」(捕まえた モンスターが 1匹でも いる 時) */
  setRumorHelp(on: boolean): void {
    this.rumorHelp = on;
    if (this.rumorBub) this.rumorBub.visible = on;
  }

  /**
   * 牧場(2026-12-04 企画者「ワールド3 行ったら 街の 右下に 牧場。牧場の 前に 農家の おじさん」)。
   * 絵が 来るまでの 【仮】の 形: 木の さく・赤い 小屋・干し草・看板。中で 牧場の 手下が 歩く(ranchStep)
   */
  private buildRanch(): void {
    const add = (o: THREE.Object3D) => this.scene.add(o);
    const C = (cx: number, cy: number) => ({ x: (cx + 0.5) * CELL, z: (cy + 0.5) * CELL });
    const x0 = 15 * CELL + 0.2;
    const x1 = 19 * CELL - 0.2;
    const z0 = 11 * CELL + 0.2;
    const z1 = 15 * CELL - 0.2;
    // 草(少し こい 緑)
    const g = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), new THREE.MeshStandardMaterial({ map: this.patternTex('grass', 3), color: 0xb8e090, roughness: 1 }));
    g.rotation.x = -Math.PI / 2;
    g.position.set((x0 + x1) / 2, 0.03, (z0 + z1) / 2);
    g.receiveShadow = true;
    add(g);
    // さく
    const fm = new THREE.MeshStandardMaterial({ map: this.patternTex('wood', 1), color: 0xe0b078, roughness: 0.85 });
    const side = (ax: number, az: number, bx: number, bz: number) => {
      const len = Math.hypot(bx - ax, bz - az);
      const n = Math.max(1, Math.round(len / 1.3));
      for (let i = 0; i <= n; i++) {
        const pst = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.1, 0.2), fm);
        pst.position.set(ax + ((bx - ax) * i) / n, 0.55, az + ((bz - az) * i) / n);
        pst.castShadow = true;
        add(pst);
      }
      for (const yy of [0.45, 0.85]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(bx !== ax ? len : 0.1, 0.12, bz !== az ? len : 0.1), fm);
        rail.position.set((ax + bx) / 2, yy, (az + bz) / 2);
        add(rail);
      }
    };
    side(x0, z0, x1, z0);
    side(x0, z1, x1, z1);
    side(x0, z0, x0, z1);
    side(x1, z0, x1, z1);
    // 小屋・干し草(2026-12-04 企画者の 絵。カメラの ほうを 向く 板)
    const bill = (file: string, h: number, aspect: number, x: number, z: number) => {
      const tex = new THREE.TextureLoader().load(assetUrl(file));
      tex.colorSpace = THREE.SRGBColorSpace;
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, alphaTest: 0.05 }));
      sp.center.set(0.5, 0.02);
      sp.scale.set(h * aspect, h, 1);
      sp.position.set(x, 0, z);
      add(sp);
    };
    bill('assets/adventure/town_barn.webp', 3.8, 424 / 512, x1 - 1.9, z0 + 1.3);
    bill('assets/adventure/town_hay.webp', 2.0, 504 / 512, x0 + 1.4, z0 + 1.2);
    const sign = this.signBoard('牧場', 2.4, 0.8, '#8ad86a', '#16101c');
    sign.position.set((x0 + x1) / 2 - 1.5, 1.5, z1 + 0.1);
    add(sign);
    // 農家の おじさん(2026-12-04 企画者の 絵)
    bill('assets/adventure/town_farmer.webp', 2.3, 426 / 512, C(13, 12).x, C(13, 12).z);
    this.ranchArea = { x0: x0 + 0.8, x1: x1 - 0.8, z0: z0 + 2.6, z1: z1 - 0.8 };
  }
  private ranchArea: { x0: number; x1: number; z0: number; z1: number } | null = null;
  private ranchViews: { v: MobView; key: string; x: number; z: number; tx: number; tz: number; face: number; wait: number }[] = [];
  /** 牧場の 手下が さくの 中を ゆっくり 歩く(手下を 入れかえたら 見た目も 変わる) */
  private ranchStep(s: AdvState, dt: number): void {
    const A = this.ranchArea;
    if (!A || s.place !== 'town') return;
    const list = (s.ranch ?? []).slice(0, RANCH_SHOW);
    const key = (r: { kind: string; rare?: boolean }, i: number) => `${i}:${r.kind}:${r.rare ? 1 : 0}`;
    if (this.ranchViews.length !== list.length || this.ranchViews.some((o, i) => o.key !== key(list[i], i))) {
      for (const o of this.ranchViews) this.scene.remove(o.v.root);
      this.ranchViews = list.map((r, i) => {
        const v = new MobView(this.grad, this.mobArt(r.kind), r.kind);
        v.setTint(r.rare ? rareTint(r.kind) : 0xffffff, 0x5aff8a, 0xffe08a);
        this.scene.add(v.root);
        const x = A.x0 + ((i + 0.5) / 3) * (A.x1 - A.x0);
        const z = (A.z0 + A.z1) / 2;
        return { v, key: key(r, i), x, z, tx: x, tz: z, face: Math.PI / 2, wait: 1 + i };
      });
    }
    const now = performance.now() / 1000;
    this.ranchViews.forEach((o, i) => {
      let vx = 0;
      let vz = 0;
      if ((o.wait -= dt) <= 0) {
        const dx = o.tx - o.x;
        const dz = o.tz - o.z;
        const d = Math.hypot(dx, dz);
        if (d < 0.1) {
          o.wait = 1.5 + Math.random() * 3;
          o.tx = A.x0 + Math.random() * (A.x1 - A.x0);
          o.tz = A.z0 + Math.random() * (A.z1 - A.z0);
        } else {
          const sp = Math.min(d, 1.2 * dt);
          vx = (dx / d) * 1.2;
          vz = (dz / d) * 1.2;
          o.x += (dx / d) * sp;
          o.z += (dz / d) * sp;
          o.face = Math.atan2(dz, dx);
        }
      }
      o.v.update({ id: 950 + i, x: o.x, z: o.z, vx, vz, face: o.face, hp: 1, maxHp: 1, atk: 0, tough: 0, speed: 0, act: 'free', actT: 0, struck: false, coolUntil: 0, awake: true, mobKind: list[i].kind } as Actor, dt, this.camera, now);
    });
  }

  /** 建物の 中の 出口(2026-12-01 企画者「出口 分かりづらい。文字は 入れずに 出口っぽく」):
   * 手前の 壁の 入口から 外の 光が さしこむ(明るい 床・光の すじ)・木の 戸わく・中に マット */
  private exitDoor(x: number, zWall: number, w: number): void {
    const add = (o: THREE.Object3D) => this.scene.add(o);
    const light = new THREE.Mesh(new THREE.PlaneGeometry(w, 4.2), new THREE.MeshBasicMaterial({ map: glowTexture(), color: 0xfff2c0, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending }));
    light.rotation.x = -Math.PI / 2;
    light.position.set(x, 0.04, zWall + 0.4);
    add(light);
    const out = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.2, 3), new THREE.MeshBasicMaterial({ color: 0xbfe8a0 }));
    out.rotation.x = -Math.PI / 2;
    out.position.set(x, 0.03, zWall + 1.5);
    add(out);
    const mat = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.8, 1.2), new THREE.MeshStandardMaterial({ color: 0xa83a3a, roughness: 0.9 }));
    mat.rotation.x = -Math.PI / 2;
    mat.position.set(x, 0.05, zWall - 1.0);
    add(mat);
    const frameM = new THREE.MeshStandardMaterial({ color: 0x8a5a32, roughness: 0.8 });
    for (const sx of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.3, 2.8, 0.3), frameM);
      post.position.set(x + (sx * (w + 0.3)) / 2, 1.4, zWall);
      add(post);
    }
    const top = new THREE.Mesh(new THREE.BoxGeometry(w + 0.9, 0.3, 0.3), frameM);
    top.position.set(x, 2.8, zWall);
    add(top);
    // 外の 光が ゆらっと 光る
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xfff2c0, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
    glow.scale.set(w * 2.2, 3, 1);
    glow.position.set(x, 1.3, zWall + 0.3);
    glow.userData.exitGlow = true;
    add(glow);
    this.exitGlows.push(glow);
  }
  private exitGlows: THREE.Sprite[] = [];

  /** 街・アジト・装備屋の 見た目(2026-11-30 企画者) */
  private buildPlace(s: AdvState): void {
    const C = (cx: number, cy: number) => ({ x: (cx + 0.5) * CELL, z: (cy + 0.5) * CELL });
    const add = (o: THREE.Object3D) => this.scene.add(o);
    if (s.place === 'hideout') this.exitDoor(C(4, 0).x, (s.floor.h - 1) * CELL, CELL);
    if (s.place === 'shop') this.exitDoor(C(5.5, 0).x, (s.floor.h - 1) * CELL, CELL * 2);
    if (s.place === 'town') {
      // 街の 建物・ガチャは buildTown で 作る
    } else if (s.place === 'hideout') {
      // いちばん 奥の 襖(2枚)・その 前に 立つ 人
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 384;
      const g = c.getContext('2d')!;
      g.fillStyle = '#f3ead2';
      g.fillRect(0, 0, 256, 384);
      g.strokeStyle = '#5a3a1a';
      g.lineWidth = 16;
      g.strokeRect(8, 8, 240, 368);
      g.fillStyle = '#c8b890';
      for (let i = 0; i < 5; i++) g.fillRect(30 + i * 45, 120, 22, 6);
      g.fillStyle = '#3a2a1a';
      g.beginPath();
      g.arc(200, 200, 12, 0, Math.PI * 2);
      g.fill();
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      for (const sd of [-1, 1]) {
        const p = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 3.4), new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 }));
        p.position.set(C(4, 0).x + sd * 1.45, 1.7, 1 * CELL + 0.03);
        if (sd > 0) p.scale.x = -1;
        add(p);
      }
      const npc = this.npcFigure(0x2a2a3a, 0x1a1a1a);
      npc.position.set(C(4, 2.2).x, 0, C(4, 2.2).z);
      add(npc);
    } else if (s.place === 'shop') {
      // カウンターと 店の 人・うしろの 棚
      const counter = new THREE.Mesh(new THREE.BoxGeometry(6 * CELL - 0.2, 1.1, CELL - 0.3), new THREE.MeshStandardMaterial({ color: 0x8a5a32, roughness: 0.7 }));
      counter.position.set(C(5.5, 3).x, 0.55, C(5.5, 3).z);
      const top = new THREE.Mesh(new THREE.BoxGeometry(6 * CELL, 0.12, CELL), new THREE.MeshStandardMaterial({ color: 0xb07a4a, roughness: 0.5 }));
      top.position.set(C(5.5, 3).x, 1.15, C(5.5, 3).z);
      add(counter);
      add(top);
      const clerk = this.npcFigure(0x2a6a3a, 0xc8a03a);
      clerk.position.set(C(5.5, 1.9).x, 0, C(5.5, 1.9).z);
      add(clerk);
      for (let i = 0; i < 4; i++) {
        const shelf = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.12, 0.6), new THREE.MeshStandardMaterial({ color: 0x6a4a2a }));
        shelf.position.set(4 + (i % 2) * 14, 1.0 + Math.floor(i / 2) * 1.2, CELL + 0.4);
        add(shelf);
        for (let k = 0; k < 3; k++) {
          const it = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.4), new THREE.MeshStandardMaterial({ color: [0xc8c8d8, 0xd83a3a, 0x5ad05a][k], metalness: 0.4, roughness: 0.4 }));
          it.position.set(shelf.position.x - 1 + k, shelf.position.y + 0.32, CELL + 0.4);
          add(it);
        }
      }
      const sign = this.signBoard('装備屋', 3.4, 1.0, '#6a3a1a', '#ffe08a');
      sign.position.set(C(5.5, 0).x, 3.4, CELL + 0.05);
      add(sign);
    }
  }

  private buildPuzzles(s: AdvState): void {
    const DOOR_HEX: Record<string, number> = { kill: 0xff4a5a, switch: 0x4aa8ff, box: 0xff9a2a, key: 0xffd23a, none: 0x888888 };
    s.floor.doors.forEach((d, i) => {
      const kind = s.puzzles[i]?.kind ?? 'none';
      if (this.field) {
        // ワールド2: 噴水の ゾーンは 水の かべ(噴水の 水が 道を ふさぐ)・ほかは 木の 門【仮】
        // 2026-12-02 企画者の 絵(門・噴水)。すき間(たて 3マス)に カメラに 向いた 板を ならべる
        const art = kind === 'fountain' ? 'w2_fountain' : 'w2_gate';
        // 2026-12-02 企画者「木の ドア 縦の とき 変」→ たての すき間の 門は 絵の 板では なく 立体の 木の さく
        const g = kind !== 'fountain' && d.horiz ? woodFence(kind === 'key') : this.gimArt(art) ? this.fieldDoorBoards(art, kind === 'fountain', kind === 'key', d.horiz) : kind === 'fountain' ? waterWall() : woodGate(kind === 'bell' ? 'bell' : kind === 'key' ? 'key' : '');
        g.position.set(d.x, 0, d.z);
        g.userData.base = 0;
        g.visible = !s.puzzles[i]?.solved;
        this.scene.add(g);
        this.doorObjs.push(g);
        return;
      }
      const dt = this.gimTex('door');
      const g = d.horiz ? new THREE.BoxGeometry(0.6, 2.2, CELL * 2) : new THREE.BoxGeometry(CELL * 2, 2.2, 0.6);
      // 横へ のびる 通路の 扉は カメラから 見ると 細いので はばを せまく
      const m = dt ? this.gimBoard(dt, d.horiz ? CELL * 1.1 : CELL * 2.1, (CELL * 2.1 * 207) / 384 * 1.4) : new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: DOOR_HEX[kind], emissive: DOOR_HEX[kind], emissiveIntensity: 0.35 }));
      // 絵の 扉は 床から 立つ(位置は 足もと)
      m.position.set(d.x, dt ? 0 : 1.1, d.z);
      if (dt) m.userData.base = 0;
      m.castShadow = true;
      m.visible = !s.puzzles[i]?.solved;
      this.scene.add(m);
      this.doorObjs.push(m);
    });
    // モンスター部屋の 扉(とじこめ の 間だけ 出る。赤く 光る)
    for (const sd of s.floor.sides.filter((x) => x.house)) {
      const xs = sd.door.map((c) => c % s.floor.w);
      const ys = sd.door.map((c) => Math.floor(c / s.floor.w));
      const horiz = ys[0] !== ys[1];
      const cx = ((Math.min(...xs) + Math.max(...xs) + 1) / 2) * CELL;
      const cz = ((Math.min(...ys) + Math.max(...ys) + 1) / 2) * CELL;
      const g = horiz ? new THREE.BoxGeometry(0.6, 2.2, CELL * 2) : new THREE.BoxGeometry(CELL * 2, 2.2, 0.6);
      const ht = this.gimTex('door_house');
      const m = ht ? this.gimBoard(ht, horiz ? CELL * 1.1 : CELL * 2.1, (CELL * 2.1 * 212) / 384 * 1.4) : new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: 0xc0203a, emissive: 0xff2040, emissiveIntensity: 0.6 }));
      if (ht) (m.material as THREE.MeshBasicMaterial).color.setHex(0xffffff);
      m.position.set(cx, ht ? 0 : 1.1, cz);
      m.visible = false;
      this.scene.add(m);
      this.houseDoor = m;
    }
    s.puzzles.forEach((z) => {
      // スイッチ(床の 四角)
      if (z.plate) {
        const st = this.gimTex('switch');
        const m = st
          ? new THREE.Mesh(new THREE.PlaneGeometry(CELL * 0.95, CELL * 0.95 * (232 / 256)), new THREE.MeshBasicMaterial({ map: st, transparent: true, alphaTest: 0.2 }))
          : new THREE.Mesh(new THREE.BoxGeometry(CELL * 0.8, 0.12, CELL * 0.8), new THREE.MeshLambertMaterial({ color: z.kind === 'box' ? 0xff9a2a : 0x4aa8ff, emissive: z.kind === 'box' ? 0xff9a2a : 0x4aa8ff, emissiveIntensity: 0.5 }));
        if (st) m.rotation.x = -Math.PI / 2;
        m.position.set(z.plate.x, st ? 0.04 : 0.06, z.plate.z);
        this.scene.add(m);
        this.plateObjs.push(m);
      } else this.plateObjs.push(null);
      // 押す 箱(木の 箱)
      if (z.box && this.gimTex('box')) {
        const g = new THREE.Group();
        // 2026-11-28 企画者「押してる時 体が 飛び出てる・スイッチの 上で 上すぎる」→
        // 板の 下を 箱の 手前の ふちに 置き、箱の 中を ななめに 通す(当たりの 四角の 外へ 出ない)
        const hb = ADV.puzzle.box;
        const bw = hb * 2.35;
        const board = this.gimBoard(this.gimTex('box')!, bw, bw * (256 / 246));
        board.position.z = hb;
        g.add(board);
        this.scene.add(g);
        this.boxObjs.push(g);
      } else if (z.box) {
        const g = new THREE.Group();
        const c = new THREE.Mesh(new THREE.BoxGeometry(ADV.puzzle.box * 2, 1.4, ADV.puzzle.box * 2), new THREE.MeshLambertMaterial({ color: 0xa8743a }));
        c.position.y = 0.7;
        c.castShadow = true;
        const band = new THREE.Mesh(new THREE.BoxGeometry(ADV.puzzle.box * 2 + 0.04, 0.18, ADV.puzzle.box * 2 + 0.04), new THREE.MeshLambertMaterial({ color: 0x5a3a1a }));
        band.position.y = 0.7;
        g.add(c, band);
        this.scene.add(g);
        this.boxObjs.push(g);
      } else this.boxObjs.push(null);
      // 鍵(金色)
      if (z.key && this.gimTex('key')) {
        const g = new THREE.Group();
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.gimTex('key')!, transparent: true }));
        sp.scale.set(1.1, 1.2, 1);
        g.add(sp);
        g.position.set(z.key.x, 0.9, z.key.z);
        this.scene.add(g);
        this.keyObjs.push(g);
      } else if (z.key) {
        const g = new THREE.Group();
        const mat = new THREE.MeshLambertMaterial({ color: 0xffd23a, emissive: 0xffb000, emissiveIntensity: 0.5 });
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.09, 8, 16), mat);
        ring.position.y = 0.35;
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.6, 0.12), mat);
        bar.position.y = -0.1;
        const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.1, 0.12), mat);
        tooth.position.set(0.1, -0.3, 0);
        g.add(ring, bar, tooth);
        g.position.set(z.key.x, 0.9, z.key.z);
        this.scene.add(g);
        this.keyObjs.push(g);
      } else this.keyObjs.push(null);
    });
    // ワールド2: 鐘と 噴水の 元栓【仮】(企画者の 絵が とどくまで 3D の 形)
    for (const z of s.puzzles) {
      for (const b of z.bells ?? []) {
        const { g, mat } = this.gimArt('w2_bell') ? this.bellBoard() : bellMesh();
        g.position.set(b.x, 0, b.z);
        this.scene.add(g);
        this.bellObjs.push({ g, mat, b });
      }
      if (z.valve) {
        const { g, wheel, mat } = this.gimArt('w2_valve') ? this.valveBoard() : valveMesh();
        g.position.set(z.valve.x, 0, z.valve.z);
        this.scene.add(g);
        this.valveObjs.push({ g, wheel, mat, v: z.valve });
      }
    }
    // ワープ(さいごの 部屋)。まわる 光の 輪
    const wt = this.gimTex('warp');
    this.warpRing = wt
      ? new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4), new THREE.MeshBasicMaterial({ map: wt, transparent: true, alphaTest: 0.2, side: THREE.DoubleSide }))
      : new THREE.Mesh(new THREE.RingGeometry(1.2, 1.5, 6), new THREE.MeshBasicMaterial({ color: 0xb07aff, transparent: true, opacity: 0.8, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
    if (wt) this.warpRing.userData.art = true;
    this.warpRing.rotation.x = -Math.PI / 2;
    this.warpRing.position.set(s.floor.exit.x, 0.08, s.floor.exit.z);
    this.scene.add(this.warpRing);
  }

  /** ワールド2 の 絵が あるか */
  private gimArt(name: string): boolean {
    const path = `assets/adventure/${name}.webp`;
    return !((window as { __MONZ_ASSETS?: Record<string, string> }).__MONZ_ASSETS && assetUrl(path) === path);
  }
  /** ワールド2 の 門・噴水の 絵を すき間に ならべる(鍵の 門は 金の 南京錠を 足す) */
  private fieldDoorBoards(art: string, water: boolean, lock: boolean, horiz = true): THREE.Group {
    const t = new THREE.TextureLoader().load(assetUrl(`assets/adventure/${art}.webp`));
    t.colorSpace = THREE.SRGBColorSpace;
    const g = new THREE.Group();
    const aspect = water ? 1128 / 1242 : 1243 / 1105;
    const zs = water ? [-CELL * 0.75, CELL * 0.75] : [-CELL, 0, CELL];
    const w = water ? 3.0 : 2.3;
    const h = (w / aspect) * Math.SQRT2;
    const boards: THREE.Mesh[] = [];
    for (const dz of zs) {
      const geo = new THREE.PlaneGeometry(w, h);
      geo.translate(0, h / 2, 0);
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: t, transparent: true, alphaTest: 0.35 }));
      // 横の 生けがきの 門(上下に 進む)は 板を 横に ならべる
      if (horiz) m.position.z = dz;
      else m.position.x = dz;
      g.add(m);
      boards.push(m);
    }
    if (water) g.userData.water = [];
    if (lock) {
      const gold = new THREE.MeshLambertMaterial({ color: 0xffd23a, emissive: 0x6a4a00 });
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.55, 0.2), gold);
      body.position.set(horiz ? 0 : 0, 1.4, horiz ? CELL + 0.3 : 0.3);
      const loop = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.06, 8, 16, Math.PI), gold);
      loop.position.set(0, 1.68, horiz ? CELL + 0.3 : 0.3);
      g.add(body, loop);
    }
    return g;
  }
  /** 元栓の 絵(しめると 緑っぽく) */
  private valveBoard(): { g: THREE.Group; wheel: THREE.Object3D; mat: THREE.MeshLambertMaterial } {
    const t = new THREE.TextureLoader().load(assetUrl('assets/adventure/w2_valve.webp'));
    t.colorSpace = THREE.SRGBColorSpace;
    const w = 1.2;
    const h = (w / (855 / 1190)) * Math.SQRT2;
    const geo = new THREE.PlaneGeometry(w, h);
    geo.translate(0, h / 2, 0);
    const mat = new THREE.MeshLambertMaterial({ map: t, transparent: true, alphaTest: 0.35 });
    const m = new THREE.Mesh(geo, mat);
    const g = new THREE.Group();
    g.add(m);
    g.userData.art = true;
    return { g, wheel: m, mat };
  }
  /** 鐘の 絵(カメラに 向いた 板)。鳴らすと 緑っぽく・ゆれる */
  private bellBoard(): { g: THREE.Group; mat: THREE.MeshLambertMaterial } {
    const t = new THREE.TextureLoader().load(assetUrl('assets/adventure/w2_bell.webp'));
    t.colorSpace = THREE.SRGBColorSpace;
    const w = 2.0;
    const h = (w / (1151 / 1230)) * Math.SQRT2;
    const geo = new THREE.PlaneGeometry(w, h);
    geo.translate(0, h / 2, 0);
    const mat = new THREE.MeshLambertMaterial({ map: t, transparent: true, alphaTest: 0.35, emissive: 0x000000 });
    const m = new THREE.Mesh(geo, mat);
    const g = new THREE.Group();
    const hang = new THREE.Group();
    hang.add(m);
    g.add(hang);
    g.userData.bell = hang;
    g.userData.art = true;
    return { g, mat };
  }
  private propTex = new Map<string, THREE.Texture>();
  /** 置き物(floor.props の 番号 → 見た目)。こわれた 木箱は 消す */
  private propObjs = new Map<number, THREE.Object3D>();

  private buildFloor(s: AdvState): void {
    const f = s.floor;
    this.w4Texs.clear();
    this.w5Water = null;
    this.w5Lava = null;
    const floors: number[] = [];
    const walls: number[] = [];
    // 2026-12-14 天空の城の 置き物の マス(壁 あつかい)は 壁の 箱を 立てずに 絵で 見せる
    const decoCells = new Set((f.castle?.deco ?? []).filter((d) => d.cells.every((c) => f.tiles[c] === WALL)).flatMap((d) => d.cells));
    for (let y = 0; y < f.h; y++)
      for (let x = 0; x < f.w; x++) {
        const i = y * f.w + x;
        if (f.tiles[i] === PIT) continue;
        if (f.tiles[i] === CRUMB) continue;
        if (f.tiles[i] !== WALL) floors.push(i);
        else if (decoCells.has(i)) floors.push(i);
        else {
          // 床の となりの 壁だけ 立てる
          let near = false;
          for (let dy = -1; dy <= 1 && !near; dy++)
            for (let dx = -1; dx <= 1; dx++) {
              const xx = x + dx;
              const yy = y + dy;
              if (xx >= 0 && yy >= 0 && xx < f.w && yy < f.h && f.tiles[yy * f.w + xx] !== WALL && f.tiles[yy * f.w + xx] !== PIT) near = true;
            }
          if (near) walls.push(i);
        }
      }
    // 2026-11-25 企画者の 絵(路地裏: アスファルトの 床・レンガの 壁・コンクリートの 壁の 上)。
    // 絵は 場所で 貼る(マスごとに 同じ 絵が くり返して 見えないように)。つなぎ目は 鏡に うつす 並べ方で 消す
    const isWall = (x: number, y: number) => x < 0 || y < 0 || x >= f.w || y >= f.h || f.tiles[y * f.w + x] === WALL;
    // ワールド2 の レンガは 大きく 貼る(2026-12-02)
    const FLOOR_UV = this.field ? 13 : 8;
    const WALL_UV = 4;
    // 2026-12-14 天空の城の 壁の 絵は 1マスに 1枚(高さ ぴったり)
    const SIDE_UV = this.field ? 2.2 : this.sky ? CELL : 6;
    const H = this.field ? 1.4 : 2.0;
    const fp: number[] = [];
    const fu: number[] = [];
    for (const i of floors) {
      const x0 = (i % f.w) * CELL;
      const z0 = Math.floor(i / f.w) * CELL;
      const q = [[x0, z0], [x0, z0 + CELL], [x0 + CELL, z0 + CELL], [x0, z0], [x0 + CELL, z0 + CELL], [x0 + CELL, z0]];
      for (const [x, z] of q) {
        fp.push(x, 0, z);
        fu.push(x / FLOOR_UV, -z / FLOOR_UV);
      }
    }
    const fg = new THREE.BufferGeometry();
    fg.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3));
    fg.setAttribute('uv', new THREE.Float32BufferAttribute(fu, 2));
    fg.computeVertexNormals();
    // ワールド2: 草の 原っぱ・生けがき【仮】(企画者の 絵が とどくまで)
    if (this.sky) this.buildSkyFloor(s, floors);
    else {
      const fl = new THREE.Mesh(fg, new THREE.MeshLambertMaterial({ color: this.field || this.sea ? 0xffffff : new THREE.Color(1.45, 1.45, 1.5), map: this.field ? this.tileTex('w2_floor', grassTexture) : this.sea ? this.tileTex('w3_floor', tileTexture) : this.tileTex('tile_floor', tileTexture) }));
      fl.receiveShadow = true;
      this.scene.add(fl);
    }
    // 壁: 上の 面(コンクリート)と、床に 向いた 横の 面(レンガ)
    const tp: number[] = [];
    const tu: number[] = [];
    const sp: number[] = [];
    const su: number[] = [];
    const quad = (P: number[], UV: number[], a: number[], b: number[], c: number[], d: number[], ua: number[], ub: number[], uc: number[], ud: number[]) => {
      for (const [v, u] of [[a, ua], [b, ub], [c, uc], [a, ua], [c, uc], [d, ud]] as [number[], number[]][]) {
        P.push(...v);
        UV.push(...u);
      }
    };
    for (const i of walls) {
      const cx = i % f.w;
      const cy = Math.floor(i / f.w);
      const x0 = cx * CELL;
      const z0 = cy * CELL;
      const x1 = x0 + CELL;
      const z1 = z0 + CELL;
      const t = (x: number, z: number) => [x / WALL_UV, -z / WALL_UV];
      quad(tp, tu, [x0, H, z0], [x0, H, z1], [x1, H, z1], [x1, H, z0], t(x0, z0), t(x0, z1), t(x1, z1), t(x1, z0));
      // レンガは 少し 大きく 見せる。ワールド2 の 生けがきは 絵 1枚を 高さ ぴったりに
      const v0 = 0;
      const v1 = this.field || this.sky ? 1 : H / SIDE_UV;
      // 南(+z)・北(-z)・東(+x)・西(-x) の 面。となりが 床の ときだけ
      if (!isWall(cx, cy + 1)) quad(sp, su, [x0, 0, z1], [x1, 0, z1], [x1, H, z1], [x0, H, z1], [x0 / SIDE_UV, v0], [x1 / SIDE_UV, v0], [x1 / SIDE_UV, v1], [x0 / SIDE_UV, v1]);
      if (!isWall(cx, cy - 1)) quad(sp, su, [x1, 0, z0], [x0, 0, z0], [x0, H, z0], [x1, H, z0], [x1 / SIDE_UV, v0], [x0 / SIDE_UV, v0], [x0 / SIDE_UV, v1], [x1 / SIDE_UV, v1]);
      if (!isWall(cx + 1, cy)) quad(sp, su, [x1, 0, z1], [x1, 0, z0], [x1, H, z0], [x1, H, z1], [z1 / SIDE_UV, v0], [z0 / SIDE_UV, v0], [z0 / SIDE_UV, v1], [z1 / SIDE_UV, v1]);
      if (!isWall(cx - 1, cy)) quad(sp, su, [x0, 0, z0], [x0, 0, z1], [x0, H, z1], [x0, H, z0], [z0 / SIDE_UV, v0], [z1 / SIDE_UV, v0], [z1 / SIDE_UV, v1], [z0 / SIDE_UV, v1]);
    }
    const mk = (P: number[], UV: number[], tex: THREE.Texture, bright = 1) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: new THREE.Color(bright, bright, bright), map: tex }));
      m.castShadow = true;
      m.receiveShadow = true;
      this.scene.add(m);
    };
    if (this.sky) {
      // ワールド4(天空の城): 2026-12-14 企画者の 絵(白い 石と 金の ふちの 壁・青い ふちの 壁の 上)
      mk(tp, tu, this.w4Tex('walltop', () => skyTexture('top')), 1);
      mk(sp, su, this.w4Tex('wall', () => skyTexture('wall')), 1);
      this.buildSky(s, floors);
    } else if (this.field) {
      mk(tp, tu, this.tileTex('w2_walltop', () => hedgeTexture(true)), 1);
      mk(sp, su, this.tileTex('w2_wall', () => hedgeTexture(false)), 1);
    } else if (this.sea) {
      // ワールド3(2026-12-04 企画者の 絵): 壁の 上 = 青緑の 瓦・横 = 朱色の 柱と しっくい
      mk(tp, tu, this.tileTex('w3_walltop', wallTexture), 1);
      mk(sp, su, this.tileTex('w3_wall', wallTexture), 1.1);
    } else {
      mk(tp, tu, this.tileTex('tile_walltop', wallTexture), 1.3);
      mk(sp, su, this.tileTex('tile_wall', wallTexture), 1.7);
    }
    this.buildProps(s);
  }

  /**
   * 2026-12-07 天空の城: 床の ふちの 石の 厚み(穴の がわ)・崩れる 床・近道の 扉・下の 雲
   */
  private buildSky(s: AdvState, floors: number[]): void {
    const f = s.floor;
    const solid = (x: number, y: number) => x >= 0 && y >= 0 && x < f.w && y < f.h && f.tiles[y * f.w + x] !== PIT;
    // 穴に 面した ふちに 石の 厚み(下へ)
    const P: number[] = [];
    const UV: number[] = [];
    const D = 2.2;
    const quad = (a: number[], b: number[], c: number[], d: number[], u0: number, u1: number) => {
      for (const [v, u] of [[a, [u0, 0]], [b, [u1, 0]], [c, [u1, 1]], [a, [u0, 0]], [c, [u1, 1]], [d, [u0, 1]]] as [number[], number[]][]) {
        P.push(...v);
        UV.push(...u);
      }
    };
    const cells = [...floors, ...(f.castle?.crumbs ?? [])];
    for (const i of cells) {
      if (f.tiles[i] === WALL) continue;
      const cx = i % f.w;
      const cy = Math.floor(i / f.w);
      const x0 = cx * CELL;
      const z0 = cy * CELL;
      const x1 = x0 + CELL;
      const z1 = z0 + CELL;
      const u = (a: number) => a / 4;
      if (!solid(cx, cy + 1)) quad([x0, -D, z1], [x1, -D, z1], [x1, 0, z1], [x0, 0, z1], u(x0), u(x1));
      if (!solid(cx, cy - 1)) quad([x1, -D, z0], [x0, -D, z0], [x0, 0, z0], [x1, 0, z0], u(x1), u(x0));
      if (!solid(cx + 1, cy)) quad([x1, -D, z1], [x1, -D, z0], [x1, 0, z0], [x1, 0, z1], u(z1), u(z0));
      if (!solid(cx - 1, cy)) quad([x0, -D, z0], [x0, -D, z1], [x0, 0, z1], [x0, 0, z0], u(z0), u(z1));
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
    g.computeVertexNormals();
    const edge = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: 0xb4bcd8, map: this.w4Tex('wall', () => skyTexture('wall')), side: THREE.DoubleSide }));
    this.scene.add(edge);
    // 崩れる 床: 1マスずつ(ひびの 入った 少し 暗い 石)
    const crackTex = this.w4Tex('terrace', () => skyTexture('floor'));
    const crackMat = new THREE.MeshLambertMaterial({ color: 0xc8a888, map: crackTex });
    for (const c of f.castle?.crumbs ?? []) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(CELL * 0.96, 0.5, CELL * 0.96), crackMat);
      m.position.set(((c % f.w) + 0.5) * CELL, -0.25, (Math.floor(c / f.w) + 0.5) * CELL);
      m.receiveShadow = true;
      m.visible = f.tiles[c] === CRUMB;
      this.scene.add(m);
      this.crumbObjs.set(c, m);
    }
    // 近道の 扉(奥の 部屋の がわ。開くと 消える)
    const sc = f.castle?.shortcut;
    if (sc && !s.shortcutOpen) {
      const door = new THREE.Group();
      const wood = new THREE.Mesh(new THREE.BoxGeometry(CELL, 2.4, CELL), new THREE.MeshLambertMaterial({ color: 0x7a4a2a }));
      wood.position.y = 1.2;
      wood.castShadow = true;
      const bar = new THREE.Mesh(new THREE.BoxGeometry(CELL * 1.02, 0.25, CELL * 1.02), new THREE.MeshLambertMaterial({ color: 0x3a3a48 }));
      bar.position.y = 1.7;
      const bar2 = bar.clone();
      bar2.position.y = 0.7;
      door.add(wood, bar, bar2);
      door.position.set(sc.x, 0, sc.z);
      this.scene.add(door);
      this.shortcutObj = door;
    }
    if (s.w5Traps || s.gate) this.buildTraps(s);
    // 2026-12-15 ワールド5: 穴の 下は 雲 では なく 黒い 水(地下水路)
    if (this.dark) {
      const wt = this.w4Tex('water', () => skyTexture('floor'));
      const W = f.w * CELL + 60;
      const H = f.h * CELL + 60;
      const water = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ map: wt, color: 0xb0a8d0 }));
      water.geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0, H / 10, W / 10, H / 10, 0, 0, W / 10, 0], 2));
      water.rotation.x = -Math.PI / 2;
      water.position.set(f.w * CELL / 2, -2.6, f.h * CELL / 2);
      this.scene.add(water);
      this.w5Water = wt;
      // 2026-12-15 企画者「部屋の 中は 穴 じゃなくて マグマ」→ 部屋の 中の 穴に マグマ(ゆっくり 流れる・光る)
      if (s.lava?.length) {
        const lt = this.w4Tex('lava', () => skyTexture('floor'));
        const P: number[] = [];
        const UV: number[] = [];
        for (const c of s.lava) {
          const x0 = (c % f.w) * CELL;
          const z0 = Math.floor(c / f.w) * CELL;
          const x1 = x0 + CELL;
          const z1 = z0 + CELL;
          const k = 1 / (CELL * 3);
          for (const [x, z] of [[x0, z0], [x0, z1], [x1, z1], [x0, z0], [x1, z1], [x1, z0]]) {
            P.push(x, -0.35, z);
            UV.push(x * k, z * k);
          }
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
        g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
        const lava = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: lt, color: 0xffffff, side: THREE.DoubleSide }));
        this.scene.add(lava);
        this.w5Lava = { tex: lt, mat: lava.material as THREE.MeshBasicMaterial };
      }
      return;
    }
    // 下の 雲(ゆっくり 流れる)
    const cloudTex = glowTexture();
    let seed = s.floorNo * 131;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let k = 0; k < 26; k++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: cloudTex, color: 0xffffff, transparent: true, opacity: 0.55 + rnd() * 0.3, depthWrite: false }));
      sp.scale.set(14 + rnd() * 16, 8 + rnd() * 8, 1);
      sp.position.set(rnd() * f.w * CELL, -10 - rnd() * 14, rnd() * f.h * CELL);
      sp.renderOrder = -1;
      this.scene.add(sp);
      this.clouds.push(sp);
    }
  }

  /** 2026-12-18 ワールド5 の 罠と 鉄格子(絵は まだ ない ので 形で【仮】) */
  private buildTraps(s: AdvState): void {
    const iron = new THREE.MeshToonMaterial({ color: 0x4a4650, gradientMap: this.grad });
    const dark = new THREE.MeshToonMaterial({ color: 0x24222a, gradientMap: this.grad });
    const steel = new THREE.MeshToonMaterial({ color: 0xc8ccd8, gradientMap: this.grad, emissive: 0x302838 });
    const shadowMat = () => new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.25, depthWrite: false });
    for (const t of s.w5Traps ?? []) {
      if (t.kind === 'spike') {
        // 鉄の 板(穴が ならぶ)と トゲ 16本
        const H = TRAP.spike.half;
        const plate = new THREE.Mesh(new THREE.BoxGeometry(H * 2 - 0.1, 0.06, H * 2 - 0.1), dark);
        plate.position.set(t.x, 0.03, t.z);
        plate.receiveShadow = true;
        this.scene.add(plate);
        const holes = new THREE.Group();
        const spikes = new THREE.Group();
        const cone = new THREE.ConeGeometry(0.26, 1.3, 6);
        cone.translate(0, 0.65, 0);
        const hole = new THREE.CircleGeometry(0.2, 8);
        for (let i = 0; i < 4; i++)
          for (let j = 0; j < 4; j++) {
            const x = -H + (H / 2) * (i + 0.5);
            const z = -H + (H / 2) * (j + 0.5);
            const c = new THREE.Mesh(cone, steel);
            c.position.set(x, 0, z);
            c.castShadow = true;
            spikes.add(c);
            const hm = new THREE.Mesh(hole, new THREE.MeshBasicMaterial({ color: 0x000000 }));
            hm.rotation.x = -Math.PI / 2;
            hm.position.set(x, 0.065, z);
            holes.add(hm);
          }
        holes.position.set(t.x, 0, t.z);
        spikes.position.set(t.x, -1.4, t.z);
        this.scene.add(holes, spikes);
        this.w5TrapObjs.push({ spikes });
      } else if (t.kind === 'blade') {
        // 天井の 支点から さがる 棒と 三日月の 刃。床には ふれる 道の きず
        const L = 5.6;
        const pivot = new THREE.Group();
        pivot.position.set(t.x, L + 0.6, t.z);
        const arm = new THREE.Group();
        const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, L, 6), iron);
        rod.position.y = -L / 2;
        const shape = new THREE.Shape();
        shape.absarc(0, 0.9, 1.5, Math.PI * 1.18, Math.PI * 1.82, false);
        shape.absarc(0, 1.5, 1.4, Math.PI * 1.75, Math.PI * 1.25, true);
        const blade = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.08, bevelEnabled: false }), steel);
        blade.position.set(0, -L - 0.25, -0.04);
        blade.castShadow = true;
        arm.add(rod, blade);
        // 刃の 面を ふれる 向きに
        if (t.axis === 'z') arm.rotation.y = Math.PI / 2;
        pivot.add(arm);
        this.scene.add(pivot);
        const amp = TRAP.blade.amp;
        const mark = new THREE.Mesh(new THREE.PlaneGeometry(t.axis === 'x' ? amp * 2 + 1.6 : 0.5, t.axis === 'x' ? 0.5 : amp * 2 + 1.6), shadowMat());
        mark.rotation.x = -Math.PI / 2;
        mark.position.set(t.x, 0.04, t.z);
        this.scene.add(mark);
        this.w5TrapObjs.push({ arm: pivot, mark });
      } else {
        // 檻: 床に うすい 影(ふむと 落ちて くる)・鉄の 棒の かご
        const mark = new THREE.Mesh(new THREE.CircleGeometry(TRAP.cage.hold + 0.2, 24), shadowMat());
        mark.rotation.x = -Math.PI / 2;
        mark.position.set(t.x, 0.04, t.z);
        (mark.material as THREE.MeshBasicMaterial).opacity = 0.18;
        this.scene.add(mark);
        const cage = new THREE.Group();
        const R = TRAP.cage.hold + 0.1;
        const H = 2.6;
        const bar = new THREE.CylinderGeometry(0.06, 0.06, H, 5);
        for (let k = 0; k < 12; k++) {
          const a = (k / 12) * Math.PI * 2;
          const b = new THREE.Mesh(bar, iron);
          b.position.set(Math.cos(a) * R, H / 2, Math.sin(a) * R);
          b.castShadow = true;
          cage.add(b);
        }
        for (const y of [0.05, H]) {
          const ring = new THREE.Mesh(new THREE.TorusGeometry(R, 0.08, 5, 24), iron);
          ring.rotation.x = Math.PI / 2;
          ring.position.y = y;
          cage.add(ring);
        }
        const top = new THREE.Mesh(new THREE.ConeGeometry(R + 0.1, 0.8, 12, 1, true), dark);
        top.position.y = H + 0.4;
        const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 6, 4), iron);
        chain.position.y = H + 3.6;
        cage.add(top, chain);
        cage.position.set(t.x, 0, t.z);
        cage.visible = false;
        this.scene.add(cage);
        this.w5TrapObjs.push({ cage, mark, y: 9 });
      }
    }
    const g = s.gate;
    if (g) {
      // 鉄格子: 入り口の はばに たての 鉄の 棒
      const bars = new THREE.Group();
      const n = 7;
      const wide = CELL * 2;
      const H = 2.8;
      const bar = new THREE.CylinderGeometry(0.08, 0.08, H, 6);
      for (let k = 0; k < n; k++) {
        const b = new THREE.Mesh(bar, iron);
        const o = -wide / 2 + (wide / (n - 1)) * k;
        b.position.set(g.horiz ? 0 : o, H / 2, g.horiz ? o : 0);
        b.castShadow = true;
        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.3, 6), iron);
        tip.position.set(b.position.x, H + 0.15, b.position.z);
        bars.add(b, tip);
      }
      for (const y of [0.5, 1.6, 2.5]) {
        const cross = new THREE.Mesh(new THREE.BoxGeometry(g.horiz ? 0.12 : wide + 0.2, 0.12, g.horiz ? wide + 0.2 : 0.12), dark);
        cross.position.y = y;
        bars.add(cross);
      }
      bars.position.set(g.x, 0, g.z);
      this.scene.add(bars);
      this.gateObj = bars;
      if (s.gateOpen) bars.visible = false;
      // レバー(企画者の 絵。ない 時は 形)。壁ぎわに カメラ向きの 板
      const lever = new THREE.Group();
      const lp = 'assets/adventure/w5_prop_lever.webp';
      const H2 = 1.9;
      if (!((window as { __MONZ_ASSETS?: Record<string, string> }).__MONZ_ASSETS && assetUrl(lp) === lp)) {
        const tex = new THREE.TextureLoader().load(assetUrl(lp));
        tex.colorSpace = THREE.SRGBColorSpace;
        const pg = new THREE.PlaneGeometry((H2 * 299) / 384, H2);
        pg.translate(0, H2 / 2, 0);
        const m = new THREE.Mesh(pg, new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.35 }));
        m.name = 'art';
        lever.add(m);
      } else {
        const base = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.9, 0.3), dark);
        base.position.y = 0.9;
        const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1, 6), iron);
        handle.position.set(0, 1.3, 0.2);
        handle.rotation.x = 0.6;
        handle.name = 'art';
        lever.add(base, handle);
      }
      // 光る しるし(さわれる 場所)
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.8, 1.0, 24), new THREE.MeshBasicMaterial({ color: 0xffc040, transparent: true, opacity: 0.5, depthWrite: false }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.05;
      ring.name = 'ring';
      lever.add(ring);
      lever.position.set(g.lx, 0, g.lz);
      this.scene.add(lever);
      this.leverObj = lever;
      if (s.gateOpen) this.pullLever();
    }
  }
  /** レバーを 引いた 見た目(絵を 左右 反対・しるしを 消す) */
  private pullLever(): void {
    const l = this.leverObj;
    if (!l) return;
    const art = l.getObjectByName('art');
    if (art) art.scale.x = -1;
    const ring = l.getObjectByName('ring');
    if (ring) ring.visible = false;
  }
  private trapStep(s: AdvState, events: AdvEvent[], dt: number, now: number): void {
    const st = s.t;
    (s.w5Traps ?? []).forEach((t, i) => {
      const o = this.w5TrapObjs[i];
      if (!o) return;
      if (t.kind === 'spike' && o.spikes) {
        const k = spikeState(t, st);
        const want = k === 2 ? 0 : k === 1 ? -0.95 : -1.4;
        const y = o.spikes.position.y;
        o.spikes.position.y = want > y ? Math.min(want, y + dt * 14) : Math.max(want, y - dt * 3);
        o.spikes.visible = o.spikes.position.y > -1.38;
      } else if (t.kind === 'blade' && o.arm) {
        const b = bladePos(t, st);
        const L = o.arm.position.y - 0.6;
        const a = Math.asin(Math.max(-1, Math.min(1, (b.sw * TRAP.blade.amp) / L)));
        if (t.axis === 'x') o.arm.rotation.z = a;
        else o.arm.rotation.x = -a;
      } else if (t.kind === 'cage' && o.cage && o.mark) {
        const c = s.cages?.[i];
        const mm = o.mark.material as THREE.MeshBasicMaterial;
        const C = TRAP.cage;
        if (!c) {
          o.cage.visible = false;
          o.y = 9;
          mm.opacity = 0.18;
        } else if (c.st === 'warn') {
          // 上から さがって きて ゆれる・影が こく なる
          const k = Math.min(1, (st - c.t) / C.warn);
          o.cage.visible = true;
          o.y = 7 - k * 2;
          o.cage.position.x = t.x + Math.sin(now * 50) * 0.05;
          mm.opacity = 0.18 + k * 0.45;
        } else if (c.st === 'down') {
          o.cage.visible = true;
          o.y = Math.max(0, (o.y ?? 5) - dt * 40);
          o.cage.position.x = t.x;
          mm.opacity = 0.5;
        } else if (c.st === 'rise') {
          o.cage.visible = true;
          o.y = ((st - c.t) / C.rise) * 7;
          mm.opacity = 0.3;
        } else {
          o.cage.visible = false;
          mm.opacity = 0.1;
        }
        o.cage.position.y = o.y ?? 9;
      }
    });
    for (const e of events) {
      if (e.kind === 'trap') {
        this.burst(e.x, e.z, e.style === 'spike' ? 0xc8ccd8 : e.style === 'blade' ? 0xff4040 : 0x8a8a98, e.style === 'blade' ? 12 : 8);
        this.shake = Math.max(this.shake, e.style === 'blade' ? 0.45 : 0.3);
      }
      if (e.kind === 'cage' && e.st === 'down') {
        const t = s.w5Traps?.[e.i];
        if (t) this.burst(t.x, t.z, 0x8a8478, 10);
        this.shake = Math.max(this.shake, 0.3);
      }
      if (e.kind === 'gate') {
        this.pullLever();
        this.gateUp = 0.001;
        if (s.gate) this.burst(s.gate.x, s.gate.z, 0xffe080, 14);
      }
    }
    // オンライン: 仲間が レバーを 引いた
    if (s.gateOpen && this.gateObj?.visible && !this.gateUp) {
      this.pullLever();
      this.gateUp = 0.001;
    }
    // 鉄格子が 上へ あがって 消える
    if (this.gateUp && this.gateObj) {
      this.gateUp += dt;
      this.gateObj.position.y = this.gateUp * 3.5;
      if (this.gateUp > 1) this.gateObj.visible = false;
    }
  }
  /** 天空の城: 崩れる 床・岩・近道・雲・落ちる(毎フレーム) */
  private skyStep(s: AdvState, events: AdvEvent[], dt: number, now: number): void {
    const f = s.floor;
    if (this.w5Water) this.w5Water.offset.set(now * 0.02, now * 0.012);
    if (this.w5Lava) {
      this.w5Lava.tex.offset.set(now * 0.015, -now * 0.01);
      this.w5Lava.mat.color.setScalar(0.85 + Math.sin(now * 2.2) * 0.15);
    }
    this.lavaEdgeStep(s, now);
    if (this.w5TrapObjs.length || this.gateObj) this.trapStep(s, events, dt, now);
    for (const e of events) {
      if (e.kind === 'crumb') {
        const m = this.crumbObjs.get(e.cell);
        if (!m) continue;
        if (e.st === 'shake') this.crumbShake.set(e.cell, now);
        if (e.st === 'drop') {
          this.crumbShake.delete(e.cell);
          this.burst(m.position.x, m.position.z, 0xc8a888, 8);
        }
        if (e.st === 'back') (m.visible = true), (m.position.y = -0.25);
      }
      if (e.kind === 'shortcut' && this.shortcutObj) {
        this.burst(this.shortcutObj.position.x, this.shortcutObj.position.z, 0xffe080, 14);
        this.scene.remove(this.shortcutObj);
        this.shortcutObj = null;
      }
      if (e.kind === 'rockHit') this.shake = Math.max(this.shake, 0.4);
      // 2026-12-15 壁に 当たって 砕ける(石の かけら)
      if (e.kind === 'rockBreak') {
        this.burst(e.x, e.z, 0x8a8478, 14);
        this.shake = Math.max(this.shake, 0.25);
      }
    }
    // オンライン: 仲間が 近道を 開けた
    if (s.shortcutOpen && this.shortcutObj) {
      this.scene.remove(this.shortcutObj);
      this.shortcutObj = null;
    }
    for (const [c, m] of this.crumbObjs) {
      if (f.tiles[c] === CRUMB) {
        const t0 = this.crumbShake.get(c);
        const k = t0 == null ? 0 : Math.min(1, (now - t0) / CASTLE.crumb);
        m.visible = true;
        m.position.y = -0.25;
        m.position.x = ((c % f.w) + 0.5) * CELL + (t0 == null ? 0 : Math.sin(now * 60) * 0.06 * k);
      } else if (m.visible) {
        // 落ちて いく
        m.position.y -= dt * 12;
        if (m.position.y < -14) m.visible = false;
      }
    }
    // 岩
    const live = new Set<number>();
    for (const r of s.rocks ?? []) {
      live.add(r.id);
      let o = this.rockObjs.get(r.id);
      if (!o) {
        o = new THREE.Mesh(new THREE.IcosahedronGeometry(CASTLE.rock.r, 1), new THREE.MeshLambertMaterial({ color: 0x8a8478, flatShading: true }));
        o.castShadow = true;
        this.scene.add(o);
        this.rockObjs.set(r.id, o);
      }
      // 2026-12-15 穴の 上に 出たら 落ちる
      const k = r.drop !== undefined ? s.t - r.drop : 0;
      o.position.set(r.x, CASTLE.rock.r - k * k * 14, r.z);
      // 転がる 向きに 回る
      const sp = Math.hypot(r.vx, r.vz) || 1;
      o.rotateOnWorldAxis(new THREE.Vector3(r.vz / sp, 0, -r.vx / sp), (sp * dt) / CASTLE.rock.r);
    }
    for (const [id, o] of this.rockObjs)
      if (!live.has(id)) {
        this.scene.remove(o);
        this.rockObjs.delete(id);
      }
    for (const c of this.clouds) {
      c.position.x += dt * 0.6;
      if (c.position.x > f.w * CELL + 20) c.position.x = -20;
    }
  }

  /**
   * 置き物・床の 模様・ネオン看板(2026-11-25 企画者の 絵)。
   * カメラは いつも 同じ 向き(南 ななめ 上 45度)なので、置き物は カメラに 向いた たての 板。
   * 板を √2 倍 高くすると 画面では 絵の とおりの 形に 見える(ななめの 板だと 北の 壁に めりこむため)
   */
  private buildProps(s: AdvState): void {
    const f = s.floor;
    const has = (name: string) => {
      const path = `assets/adventure/${name}.webp`;
      return !((window as { __MONZ_ASSETS?: Record<string, string> }).__MONZ_ASSETS && assetUrl(path) === path);
    };
    const tex = (name: string) => {
      let t = this.propTex.get(name);
      if (!t) {
        t = new THREE.TextureLoader().load(assetUrl(`assets/adventure/${name}.webp`));
        t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = 4;
        this.propTex.set(name, t);
      }
      return t;
    };
    // 置き物の 高さ(世界の 長さ)・横の はば は 絵の 形から。【仮】大きさ
    const SIZE: Record<string, { h: number; aspect: number; shade?: number }> = {
      trash: { h: 1.5, aspect: 240 / 320 },
      dumpster: { h: 1.75, aspect: 384 / 361 },
      boxes: { h: 1.6, aspect: 311 / 320 },
      bags: { h: 1.2, aspect: 320 / 280 },
      drum: { h: 1.6, aspect: 195 / 320 },
      crate: { h: 1.45, aspect: 282 / 320 },
      lamp: { h: 3.4, aspect: 105 / 384 },
    };
    const STAND = Math.SQRT2;
    // ワールド3 の 置き物(2026-12-04 企画者の 絵)の 高さと 形【仮】
    const SEA_SIZE: Record<string, { h: number; aspect: number }> = {
      torii: { h: 3.2, aspect: 368 / 384 },
      coral: { h: 1.5, aspect: 384 / 383 },
      lantern: { h: 2.6, aspect: 253 / 384 },
      shell: { h: 1.6, aspect: 356 / 384 },
      seaweed: { h: 1.9, aspect: 320 / 384 },
      chest: { h: 1.4, aspect: 384 / 357 },
    };
    // ワールド2 の 置き物の 絵(2026-12-02 企画者)。はば は 1マスより 少し 広く(木は 大きく)
    SIZE.tree = { h: 3.4, aspect: 1106 / 1228 };
    SIZE.flower = { h: 1.05, aspect: 1225 / 659 };
    SIZE.bench = { h: 1.15, aspect: 1215 / 838 };
    for (const [pi, p] of f.props.entries()) {
      if (FIELD_PROPS.includes(p.kind) && has(`w2_${p.kind}`)) {
        const z = SIZE[p.kind];
        const w = Math.min(CELL * (p.kind === 'tree' ? 1.7 : 1.15), z.h * z.aspect);
        const h = (w / z.aspect) * STAND;
        const g = new THREE.PlaneGeometry(w, h);
        g.translate(0, h / 2, 0);
        const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: tex(`w2_${p.kind}`), transparent: true, alphaTest: 0.35 }));
        const jx = (((p.cx * 73 + p.cy * 37) % 7) / 7 - 0.5) * 0.3;
        m.position.set((p.cx + 0.5) * CELL + jx, 0.01, (p.cy + 0.5) * CELL + 0.15);
        this.scene.add(m);
        this.propObjs.set(pi, m);
        continue;
      }
      if (FIELD_PROPS.includes(p.kind)) {
        const o = fieldProp(p.kind, p.cx * 7 + p.cy * 13);
        o.position.set((p.cx + 0.5) * CELL, 0, (p.cy + 0.5) * CELL);
        this.scene.add(o);
        this.propObjs.set(pi, o);
        continue;
      }
      // ワールド3: 路地裏の 置き物の 代わりに 竜宮城の 置き物(2026-12-04 企画者の 絵)。木箱(こわせる)は 玉手箱
      const SEA: Partial<Record<string, string>> = { trash: 'coral', dumpster: 'torii', boxes: 'shell', bags: 'seaweed', drum: 'coral', crate: 'chest', lamp: 'lantern' };
      const seaK = this.sea ? SEA[p.kind] : undefined;
      const z = seaK ? SEA_SIZE[seaK] : SIZE[p.kind];
      const name = seaK ? `w3_${seaK}` : `prop_${p.kind}`;
      const x = (p.cx + 0.5) * CELL;
      const zz = (p.cy + 0.5) * CELL;
      if (!has(name)) {
        // 絵が ない ときは 仮の 箱
        const b = new THREE.Mesh(new THREE.BoxGeometry(1.4, z.h * 0.7, 1.4), new THREE.MeshLambertMaterial({ color: 0x5a5466 }));
        b.position.set(x, z.h * 0.35, zz);
        this.scene.add(b);
        this.propObjs.set(pi, b);
        continue;
      }
      const w = Math.min(CELL * (seaK === 'torii' ? 1.5 : 1.05), z.h * z.aspect);
      const h = (w / z.aspect) * STAND;
      const g = new THREE.PlaneGeometry(w, h);
      g.translate(0, h / 2, 0);
      const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: tex(name), transparent: true, alphaTest: 0.35, color: 0xffffff }));
      // 少し ずらして 置き物どうしが きれいに ならばない ように
      const jx = (((p.cx * 73 + p.cy * 37) % 7) / 7 - 0.5) * 0.3;
      m.position.set(x + jx, 0.01, zz + 0.15);
      this.scene.add(m);
      this.propObjs.set(pi, m);
      if (p.kind === 'lamp') {
        // 街灯の あかり(光の 玉 + 足もとの 光)
        const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: this.sea ? 0x5ae0ff : 0xffb860, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
        glow.scale.set(2.6, 2.6, 1);
        glow.position.set(x + jx, h * (this.sea ? 0.6 : 0.83), zz + 0.25);
        this.scene.add(glow);
        m.userData.extra = [glow];
        const pool = new THREE.Mesh(new THREE.CircleGeometry(2.6, 24), new THREE.MeshBasicMaterial({ map: glowTexture(), color: this.sea ? 0x2a6080 : 0x806030, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
        pool.rotation.x = -Math.PI / 2;
        pool.position.set(x + jx, 0.03, zz + 1.2);
        this.scene.add(pool);
        m.userData.extra.push(pool);
      }
    }
    // 床の 模様(水たまり・マンホール)。床に ぴったり
    for (const d of f.decals) {
      const name = `prop_${d.kind}`;
      // ワールド3 は 水たまり・マンホール なし(床の 絵に 貝がら・泡)
      if (!has(name) || this.sea) continue;
      const aspect = d.kind === 'puddle' ? 384 / 216 : 374 / 384;
      const g = new THREE.PlaneGeometry(d.size * aspect, d.size);
      const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: tex(name), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, opacity: d.kind === 'puddle' ? 0.9 : 1 }));
      m.rotation.set(-Math.PI / 2, 0, d.rot);
      m.position.set(d.x, 0.015, d.z);
      m.receiveShadow = true;
      this.scene.add(m);
    }
    // 2026-12-14 天空の城の 置き物(企画者の 絵): 柱・本だな・騎士の 像・王座 は 立てる。窓・ステンドグラスは 北の 壁に はる【仮】大きさ
    const W4: Record<string, { h: number; aspect: number }> = {
      pillar: { h: 4.2, aspect: 150 / 384 },
      shelf: { h: 2.6, aspect: 350 / 384 },
      knight: { h: 3.0, aspect: 188 / 384 },
      throne: { h: 3.4, aspect: 248 / 384 },
      window: { h: 3.2, aspect: 286 / 384 },
      glass: { h: 3.4, aspect: 284 / 384 },
    };
    // 2026-12-15 ワールド5(闇の 魔王の城)の 置き物(企画者の 絵)。ワールド4 の 置き場所を 使い、部屋に 合わせて 入れかえる【仮】
    //   柱(大食堂は 長テーブル・墓所は 棺おけ)・窓は 鉄格子の 窓・ステンドグラスは 鏡・騎士の 像は ガーゴイルの 像・本だなは 牢屋の 鉄格子・王座は 魔王の 玉座
    const W5: Record<string, { h: number; aspect: number }> = {
      pillar: { h: 4.2, aspect: 168 / 384 },
      table: { h: 2.4, aspect: 384 / 328 },
      coffin: { h: 2.4, aspect: 348 / 384 },
      bars: { h: 2.6, aspect: 357 / 384 },
      gargoyle: { h: 3.0, aspect: 284 / 384 },
      throne: { h: 3.6, aspect: 265 / 384 },
      window: { h: 3.2, aspect: 301 / 384 },
      mirror: { h: 3.4, aspect: 238 / 384 },
    };
    const hallAt = (x: number, z: number) => (f.castle?.halls ?? []).find((r) => x / CELL >= r.x && z / CELL >= r.y && x / CELL < r.x + r.w && z / CELL < r.y + r.h)?.kind;
    const w5Kind = (d: { kind: string; x: number; z: number }): string => {
      if (d.kind === 'glass') return 'mirror';
      if (d.kind === 'knight') return 'gargoyle';
      if (d.kind === 'shelf') return 'bars';
      if (d.kind === 'pillar') {
        const k = hallAt(d.x, d.z);
        return k === 'hall' ? 'table' : k === 'treasure' || k === 'spiral' ? 'coffin' : 'pillar';
      }
      return d.kind;
    };
    for (const d of f.castle?.deco ?? []) {
      if (d.cells.some((c) => f.tiles[c] !== WALL)) continue;
      const kind = this.dark ? w5Kind(d) : d.kind;
      const z = this.dark ? W5[kind] : W4[kind];
      const name = `${this.dark ? 'w5' : 'w4'}_prop_${kind}`;
      if (!z || !has(name)) continue;
      const wall = kind === 'window' || kind === 'glass' || kind === 'mirror';
      // 本だな・鉄格子・テーブル・棺おけは 2マスの はば いっぱい
      const wide = kind === 'shelf' || kind === 'bars' || kind === 'table' || kind === 'coffin';
      const w = wide ? CELL * 1.9 : z.h * z.aspect;
      // 2026-12-15 企画者「長テーブルの 周り いけない」→ テーブル・棺おけ(低い 物)は 高く のばさず、2マスの 手前の ふちに 立てる(うしろの マスが かくれない)
      const low = kind === 'table' || kind === 'coffin';
      const h = low ? (w / z.aspect) * STAND * 0.85 : wide ? (w / z.aspect) * STAND * 0.8 : z.h * (wall ? 1 : STAND * 0.8);
      const g = new THREE.PlaneGeometry(w, h);
      g.translate(0, h / 2, 0);
      const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: tex(name), transparent: true, alphaTest: 0.35, color: 0xffffff }));
      if (wall) m.position.set(d.x, 0.08, d.z + 0.04);
      else m.position.set(d.x, 0.01, d.z + (low ? CELL * 0.95 : kind === 'pillar' ? 0.4 : 0.2));
      this.scene.add(m);
    }
    // 2026-12-15 ワールド5 の 儀式の間: 床の まん中に 光る 魔法陣
    if (this.dark && has('w5_prop_circle'))
      for (const r of f.castle?.halls ?? []) {
        if (r.kind !== 'chapel') continue;
        const size = Math.min(r.w, r.h, 7) * CELL * 0.8;
        const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size * Math.SQRT2), new THREE.MeshBasicMaterial({ map: tex('w5_prop_circle'), transparent: true, depthWrite: false, opacity: 0.85, polygonOffset: true, polygonOffsetFactor: -2 }));
        m.rotation.x = -Math.PI / 2;
        m.position.set((r.x + r.w / 2) * CELL, 0.02, (r.y + r.h / 2) * CELL);
        this.scene.add(m);
      }
    // ネオン看板(北の 壁の 面に はりつく。光る)
    if (has('prop_neon') && !this.sea)
      for (const sg of f.signs) {
        const w = 1.7;
        const h = (w * 312) / 320;
        const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex('prop_neon'), transparent: true, alphaTest: 0.3 }));
        m.position.set(sg.x, 1.15, sg.z + 0.04);
        this.scene.add(m);
        const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xff3ad0, transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending }));
        glow.scale.set(2.4, 2.0, 1);
        glow.position.set(sg.x - 0.15, 1.05, sg.z + 0.3);
        this.scene.add(glow);
      }
  }

  /** 天空の城の 絵(1つの 絵を 何度も 使う ので 取って おく。すきまなく つながる 絵 なので ふつうに くり返す) */
  private w4Tex(name: string, fallback: () => THREE.Texture): THREE.Texture {
    // 2026-12-15 ワールド5(闇の 魔王の城)は 企画者の ワールド5 の 絵(ない 名前は 近い 絵に)
    if (this.dark) name = W5_ART[name] ?? name;
    const hit = this.w4Texs.get(name);
    if (hit) return hit;
    const t = this.tileTex(`${this.dark ? 'w5' : 'w4'}_${name}`, fallback);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.needsUpdate = true;
    this.w4Texs.set(name, t);
    return t;
  }

  /**
   * 2026-12-14 天空の城の 床: 部屋の 種類ごとの 絵(企画者の 絵)・じゅうたんと 階段の 帯・部屋の 外(橋)は テラスの 石
   * 帯は はばに 1枚。のびる 向きは はばと 同じ 長さ(10 まで)で くり返す
   */
  private buildSkyFloor(s: AdvState, floors: number[]): void {
    const f = s.floor;
    const halls = f.castle?.halls ?? [];
    const strips = f.castle?.strips ?? [];
    const FLOOR_UV = 8;
    const groups = new Map<string, { P: number[]; UV: number[] }>();
    const put = (key: string, x0: number, z0: number, uv: (x: number, z: number) => [number, number]) => {
      let g = groups.get(key);
      if (!g) groups.set(key, (g = { P: [], UV: [] }));
      const x1 = x0 + CELL;
      const z1 = z0 + CELL;
      for (const [x, z] of [[x0, z0], [x0, z1], [x1, z1], [x0, z0], [x1, z1], [x1, z0]]) {
        g.P.push(x, 0, z);
        g.UV.push(...uv(x, z));
      }
    };
    const inside = (r: { x: number; y: number; w: number; h: number }, cx: number, cy: number) => cx >= r.x && cy >= r.y && cx < r.x + r.w && cy < r.y + r.h;
    for (const i of floors) {
      const cx = i % f.w;
      const cy = Math.floor(i / f.w);
      const x0 = cx * CELL;
      const z0 = cy * CELL;
      // 後から 足した 帯が 上
      let st: (typeof strips)[number] | undefined;
      for (let k = strips.length - 1; k >= 0; k--)
        if (inside(strips[k], cx, cy)) {
          st = strips[k];
          break;
        }
      if (st) {
        const sx = st.x * CELL;
        const sz = st.y * CELL;
        const across = (st.vertical ? st.w : st.h) * CELL;
        const rep = Math.min(across, 10);
        const u0 = st.vertical ? (x: number, z: number): [number, number] => [(x - sx) / across, -(z - sz) / rep] : (x: number, z: number): [number, number] => [(z - sz) / across, (x - sx) / rep];
        put(st.kind, x0, z0, u0);
        continue;
      }
      const h = halls.find((r) => inside(r, cx, cy));
      // 2026-12-14 企画者「玉座の間の 床と 宝物庫の 床が チカチカ して キャラ 見えにくい」→ 模様を 大きく
      // 2026-12-15 ワールド5 の 鏡の回廊(白黒の 市松)も 大きく
      const big = h && (h.kind === 'throne' || h.kind === 'treasure' || (this.dark && h.kind === 'gallery')) ? 2 : 1;
      put(h ? h.kind : 'bridge', x0, z0, (x, z) => [x / (FLOOR_UV * big), -z / (FLOOR_UV * big)]);
    }
    // 2026-12-15 ワールド5: 部屋の 形は ワールド4 と 同じ・絵だけ かえる(大広間→大食堂・回廊→鏡の回廊・礼拝堂→儀式の間・書庫と 階段→牢屋・テラス→拷問部屋・宝物庫と らせん階段→墓所・王座→魔王の玉座・部屋の 外の 道→地下水路の 道)
    const art5: Record<string, string> = { bridge: 'sewer', carpet: 'carpet', stairs: 'prison', hall: 'dining', gallery: 'mirror', spiral: 'crypt', chapel: 'ritual', library: 'prison', terrace: 'torture', treasure: 'crypt', throne: 'throne' };
    const art: Record<string, string> = this.dark ? art5 : { bridge: 'terrace', carpet: 'carpet', stairs: 'stairs', hall: 'hall', gallery: 'gallery', spiral: 'stairs', chapel: 'chapel', library: 'library', terrace: 'terrace', treasure: 'treasure', throne: 'throne' };
    for (const [key, g] of groups) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(g.P, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(g.UV, 2));
      geo.computeVertexNormals();
      // 白い 床は 光で まぶしく なる ので 少し 落とす
      // ワールド5 は 暗やみを 上に かける ので 絵の まま
      const dark = this.dark || ['library', 'treasure', 'throne', 'carpet'].includes(key);
      // 玉座の間・宝物庫は こさを おさえる(暗く して 灰色を 足す → 明るい 所と 暗い 所の 差が 小さく なる)
      const calm = !this.dark && (key === 'throne' || key === 'treasure');
      const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: calm ? 0x8a8a8a : this.dark && key === 'gallery' ? 0xb8b8c8 : dark ? 0xffffff : 0xd4d8e4, emissive: calm ? 0x2a2630 : 0x000000, map: this.w4Tex(art[key] ?? 'hall', () => skyTexture('floor')) }));
      m.receiveShadow = true;
      this.scene.add(m);
    }
  }

  /** 床・壁の 絵(なければ 前の 仮の 絵) */
  private tileTex(name: string, fallback: () => THREE.Texture): THREE.Texture {
    const path = `assets/adventure/${name}.webp`;
    const url = assetUrl(path);
    // 確認用ページで 絵が 入っていない ときは 仮の 絵
    if ((window as { __MONZ_ASSETS?: Record<string, string> }).__MONZ_ASSETS && url === path) return fallback();
    const t = new THREE.TextureLoader().load(url);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping;
    t.anisotropy = 4;
    return t;
  }

  private loadModel(): void {
    const m = this.model;
    if (!m) {
      this.ready = true;
      return;
    }
    const done = (g: { scene: THREE.Object3D }) => {
      try {
        this.rig.useModel(g.scene, m.height, m.hue ?? 0, m.bones, m.amp, m.rig);
        this.rig.setModelFile(m.file);

      } catch {
        // 使えない モデルは 仮の 形の まま
      }
      this.ready = true;
    };
    const fail = () => {
      this.ready = true;
    };
    const url = assetUrl(m.file);
    try {
      cachedGltf(url, done, fail);
    } catch {
      fail();
    }
  }

  /** 武器の 3D を 読んで 右手に 持たせる */
  private weaponName = '';
  private emberT = 0;
  /** 2026-12-02 読みこみ中の 装備の 数(そろうまで キャラを かくす) */
  private gearWait = 0;
  private shown = false;
  private born = -1;
  private waitGear(): () => void {
    this.gearWait++;
    let fin = false;
    return () => {
      if (fin) return;
      fin = true;
      this.gearWait--;
    };
  }
  private loadWeapon(file: string, name = ''): void {
    const end = this.waitGear();
    const url = assetUrl(file);
    // 3D が まだ ない 剣は 形を 借りて 色と 長さで 見分ける【仮】(2026-11-28 企画者「武器 変わっても 分からない」)
    const LOOK: Record<string, { len: number; thin?: number }> = { 紅蓮剣: { len: 1.3, thin: 1.3 }, 黒影刃: { len: 1.4, thin: 1.1 }, 鉄骨ブレード: { len: 1.3, thin: 1.25 }, ネオンレイピア: { len: 1.25, thin: 0.55 }, ムーンエッジ: { len: 1.1, thin: 1.3 }, 雷刃: { len: 1.1 } };
    const done = (g: { scene: THREE.Object3D }) => {
      const st = WEAPON_STYLE[name];
      if (!WEAPON_MODEL[name] && st) {
        g.scene.traverse((o) => {
          const m = o as THREE.Mesh;
          if (!m.isMesh) return;
          const mat = (m.material as THREE.MeshStandardMaterial).clone();
          mat.color = new THREE.Color(0xffffff).lerp(new THREE.Color(st.color), 0.55);
          mat.emissive = new THREE.Color(st.color);
          mat.emissiveIntensity = isGachaWeapon(name) ? 1.0 : 0.45;
          m.material = mat;
        });
      }
      // 金属っぽさが 強いと 光が ないので 暗く 見える(水晶など)→ 弱める
      g.scene.traverse((o) => {
        const m = o as THREE.Mesh;
        const mat = m.isMesh ? (m.material as THREE.MeshStandardMaterial) : null;
        if (mat && 'metalness' in mat && mat.metalness > 0.35) {
          m.material = mat.clone();
          (m.material as THREE.MeshStandardMaterial).metalness = 0.35;
        }
      });
      const lk = WEAPON_MODEL[name] ? undefined : LOOK[name];
      // 弓は 左手に たてに(長さは 剣より 長め)
      if (isBow(name)) this.rig.setWeapon(g.scene, 1.5 * (WEAPON_MODEL_LEN[name] ?? 1), 1, true);
      // 杖は 右手に たてに(体と 同じ くらいの 長さ)
      else if (isStaff(name)) this.rig.setWeapon(g.scene, 1.7 * (WEAPON_MODEL_LEN[name] ?? 1), 1, false, true);
      else this.rig.setWeapon(g.scene, 1.05 * (lk?.len ?? WEAPON_MODEL_LEN[name] ?? 1), lk?.thin ?? 1);
    };
    try {
      cachedGltf(url, (g) => { try { done(g); } finally { end(); } }, end);
    } catch {
      end();
      // 武器が 読めない ときは 手ぶら
    }
  }

  /** 頭・体の 装備の 3D を 読んで 付ける(2026-12-01) */
  private headName = '';
  private bodyName = '';
  /** ボスの 3D を 読んで 仮の 形と 入れかえる */
  private bossModel(m: Actor, v: MobView): void {
    const B = BOSS_MODEL[m.mobKind ?? ''];
    if (!B) return;
    this.loadGear(B.file, () => true, (o) => {
      if (!o) return;
      const rig = new MonsterRig(0x8fb4e8, 0xe8f0ff, 0xffd23a, this.grad);
      // 2026-12-15 骨 入りの 人の 形の ボス(魔王): 腕を 下ろした 人の 動き(T ポーズに ならない)。変身後は 恐竜の 動き
      if (B.human) {
        rig.human = true;
        rig.armDown = 1.15;
      }
      if (B.dino) rig.human = rig.dino = true;
      rig.useModel(o, B.h, 0, true, 1, 'auto');
      this.scene.add(rig.root);
      v.hidden = true;
      this.bossRigs.set(m.id, { rig, f: newAnimeBattle(this.entrant, this.entrant, 1).f[0], kind: B.file });
      // 2026-12-16 雷の大ワシ: つばさ・しっぽ・首を 動かす
      if (m.mobKind === 'raiwashi') {
        const w = new EagleWings(rig.root);
        if (w.ok) this.bossRigs.get(m.id)!.wings = w;
      }
      // 剣・杖を 持つ ボス: 剣の 3D は 柄が 上 なので さかさまに して わたす(刃が 先)
      if (B.sword)
        this.loadGear(B.sword, () => this.bossRigs.get(m.id)?.rig === rig, (w) => {
          if (!w) return;
          // 杖は 飾りの ある 方を 自動で 上に する
          if (B.staff) return rig.setWeapon(w, B.swordLen ?? 2, 1, false, true);
          const flip = new THREE.Group();
          flip.rotation.z = Math.PI;
          flip.add(w);
          rig.setWeapon(flip, B.swordLen ?? 2);
        });
    });
  }
  /** 2026-12-03 オンライン: 仲間を 出す・動かす(自分と 同じ 体・装備。動きは 送られて きた 場所へ なめらかに) */
  private friendViews = new Map<number, FriendView>();
  setFriends(list: FriendPose[]): void {
    const keep = new Set(list.map((p) => p.id));
    for (const [id, v] of this.friendViews)
      if (!keep.has(id)) {
        this.scene.remove(v.rig.root, v.label);
        this.friendViews.delete(id);
      }
    for (const p of list) {
      let v = this.friendViews.get(p.id);
      if (!v || v.sp !== p.sp) {
        if (v) this.scene.remove(v.rig.root, v.label);
        const rig = new MonsterRig(0x8fb4e8, 0xe8f0ff, 0xffd23a, this.grad);
        rig.human = true;
        rig.root.visible = false;
        this.scene.add(rig.root);
        const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: numberTexture(p.n || 'MONZ', '#fff'), transparent: true, depthTest: false }));
        label.scale.set(2.4, 0.6, 1);
        label.renderOrder = 19;
        this.scene.add(label);
        const nv: FriendView = { rig, f: newAnimeBattle(this.entrant, this.entrant, 1).f[0], label, x: p.x, z: p.z, face: p.f, sp: p.sp, w: '', h: '', b: '', ready: false, atkT: 9, pose: p };
        v = nv;
        this.friendViews.set(p.id, nv);
        const file = RPG_MODEL[p.sp];
        if (file)
          cachedGltf(
            assetUrl(file),
            (g) => {
              if (this.friendViews.get(p.id) !== nv) return;
              try {
                nv.rig.useModel(g.scene, 1.75, 0, true, 1, 'auto');
                nv.rig.setModelFile(file);
              } catch {
                /* 仮の 形の まま */
              }
              nv.ready = true;
            },
            () => (nv.ready = true),
          );
        else nv.ready = true;
      }
      if (p.a && !v.pose.a) v.atkT = 0;
      v.pose = p;
    }
  }
  /** 2026-12-04 企画者「仲間の モンスター オンラインでも 友達たちに 表示される よね？」→ 仲間の 手下も 見せる(見た目 だけ) */
  private friendPetViews = new Map<number, { v: MobView; kind: string; x: number; z: number }>();
  private friendPets(dt: number): void {
    const now = performance.now() / 1000;
    const live = new Set<number>();
    for (const f of this.friendViews.values()) {
      const pt = f.pose.pet;
      if (!pt || !f.ready) continue;
      const [kind, x, z, hp, mhp, rare, face] = pt;
      const id = f.pose.id;
      live.add(id);
      let o = this.friendPetViews.get(id);
      if (o && o.kind !== kind) {
        this.scene.remove(o.v.root);
        o = undefined;
      }
      if (!o) {
        const v = new MobView(this.grad, this.mobArt(kind), kind as MobKind);
        v.setTint(rare ? rareTint(kind) : 0xffffff, 0x5aff8a, 0xffe08a);
        this.scene.add(v.root);
        o = { v, kind, x, z };
        this.friendPetViews.set(id, o);
        this.fxGround('ring', 0x5aff8a, x, z, 2.2, 0.5, 0.8);
      }
      const k = Math.min(1, dt * 10);
      o.x += (x - o.x) * k;
      o.z += (z - o.z) * k;
      o.v.update({ id: 900 + id, x: o.x, z: o.z, vx: 0, vz: 0, face, hp, maxHp: Math.max(1, mhp), atk: 0, tough: 0, speed: 0, act: 'free', actT: 0, struck: true, coolUntil: 0, awake: true, mobKind: kind as MobKind } as Actor, dt, this.camera, now);
    }
    for (const [id, o] of this.friendPetViews)
      if (!live.has(id)) {
        this.fxGround('ring', 0x5aff8a, o.x, o.z, 2.0, 0.4, 0.7);
        this.scene.remove(o.v.root);
        this.friendPetViews.delete(id);
      }
  }
  /** 画面の 中か(仲間を 描くか 決める・2026-12-08 携帯が 熱く なる 対策) */
  private viewFrustum = new THREE.Frustum();
  private viewSphere = new THREE.Sphere(new THREE.Vector3(), 2.6);
  private friendStep(dt: number): void {
    this.camera.updateMatrixWorld();
    this.viewFrustum.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse));
    for (const v of this.friendViews.values()) {
      const p = v.pose;
      if (!v.ready) continue;
      // 装備(かわった 時だけ 読む)
      if (p.w !== v.w) {
        v.w = p.w;
        v.rig.gloveScale = 1;
        v.rig.setGloves(isGlove(p.w) ? p.w : '');
        if (GLOVE_MODEL[p.w]) this.loadGear(GLOVE_MODEL[p.w], () => v.w === p.w, (o) => v.rig.setGloves(p.w, o));
        const file = WEAPON_MODEL[p.w] ?? (WEAPON_LIST.剣士.includes(p.w) || GACHA_WEAPONS.剣士.includes(p.w) ? WEAPON_MODEL.ストリートソード : undefined);
        if (file && !isGlove(p.w))
          this.loadGear(file, () => v.w === p.w, (o) => {
            if (!o) return v.rig.setWeapon(null);
            if (isBow(p.w)) v.rig.setWeapon(o, 1.5 * (WEAPON_MODEL_LEN[p.w] ?? 1), 1, true);
            else if (isStaff(p.w)) v.rig.setWeapon(o, 1.7 * (WEAPON_MODEL_LEN[p.w] ?? 1), 1, false, true);
            else v.rig.setWeapon(o, 1.05 * (WEAPON_MODEL_LEN[p.w] ?? 1), 1);
          });
        else v.rig.setWeapon(null);
        v.rig.jabThrust = !!WEAPON_STYLE[p.w]?.thrust;
        v.rig.jabBow = isBow(p.w);
        v.rig.jabMagic = isStaff(p.w);
      }
      if (p.b !== v.b) {
        v.b = p.b;
        if (BODY_MODEL[p.b]) this.loadGear(BODY_MODEL[p.b], () => v.b === p.b, (o) => v.rig.setBody(o, !!BODY_BACKFILL[p.b]));
        else v.rig.setBody(null);
      }
      if (p.h !== v.h) {
        v.h = p.h;
        if (HEAD_MODEL[p.h]) this.loadGear(HEAD_MODEL[p.h], () => v.h === p.h, (o) => v.rig.setHead(o, HEAD_DROP[p.h] ?? 0, HEAD_LINING.has(p.h)));
        else v.rig.setHead(null);
      }
      // 送られて くる 場所は 0.1秒 ごと: 少し 先を 見こして なめらかに 追う
      // 2026-12-04 届いた 時からの 時間 ぶん 歩く 速さで 先へ(0.2秒 まで)→ 止まらずに なめらか
      const ahead = Math.min(0.2, (performance.now() - p.at) / 1000);
      const k = Math.min(1, dt * 12);
      v.x += (p.x + (p.ux ?? 0) * ahead - v.x) * k;
      v.z += (p.z + (p.uz ?? 0) * ahead - v.z) * k;
      let df = p.f - v.face;
      df = Math.atan2(Math.sin(df), Math.cos(df));
      v.face += df * Math.min(1, dt * 14);
      const f = v.f;
      f.x = v.x;
      f.z = v.z;
      f.y = 0;
      f.vy = 0;
      f.vx = p.vx;
      f.vz = p.vz;
      f.face = v.face;
      f.speed = Math.hypot(p.vx, p.vz);
      v.atkT += dt;
      const W = ADV.player.windup;
      // 倒れて いる 仲間は 倒れた 形
      if (p.dead) {
        v.deadT = (v.deadT ?? 0) + dt;
        f.act = { k: 'ko', t: v.deadT };
        f.speed = 0;
      } else v.deadT = 0;
      if (!p.dead) f.act = v.atkT < 0.35 ? { k: 'tech', id: 'punch', t: v.atkT, dir: v.face, fired: v.atkT >= W, hit: false, tx: v.x, tz: v.z, windup: W, n: 1, next: W + 0.16 } : { k: 'free' };
      // 2026-12-08 画面の 外の 仲間は 描かない・動きの 計算も しない(影も 描かない)
      const seen = this.viewFrustum.intersectsSphere(this.viewSphere.set(this.viewSphere.center.set(v.x, 1.1, v.z), 2.6));
      v.rig.root.visible = seen;
      v.label.visible = seen;
      if (!seen) continue;
      v.rig.update(f, dt);
      v.label.position.set(v.x, 2.35, v.z);
    }
  }
  private loadHead(file: string, name: string): void {
    this.loadGear(file, () => this.headName === name, (o) => this.rig.setHead(o, HEAD_DROP[name] ?? 0, HEAD_LINING.has(name)));
  }
  private loadGear(file: string, still: () => boolean, use: (o: THREE.Object3D | null) => void): void {
    const end = this.waitGear();
    const url = assetUrl(file);
    const done = (g: { scene: THREE.Object3D }) => {
      // とちゅうで 別の 物に かえた 時は つかわない
      if (!still()) return;
      try {
        use(g.scene);
      } catch {
        use(null);
      }
    };
    try {
      cachedGltf(url, (g) => { try { done(g); } finally { end(); } }, end);
    } catch {
      end();
      // 読めない 時は かぶらない
    }
  }

  private mobArt(kind: string | undefined): MobArt | null {
    const a = kind ? MOB_ART[kind] : undefined;
    if (!a) return null;
    let art = this.mobTex.get(kind!);
    if (!art) {
      const tex = new THREE.TextureLoader().load(assetUrl(a.file));
      tex.colorSpace = THREE.SRGBColorSpace;
      const flip = new THREE.TextureLoader().load(assetUrl(a.file));
      flip.colorSpace = THREE.SRGBColorSpace;
      flip.repeat.x = -1;
      flip.offset.x = 1;
      art = { tex, flip, h: a.h, fly: a.fly };
      if (kind === 'kame') {
        const ld = (fl: boolean) => {
          const t = new THREE.TextureLoader().load(assetUrl('assets/adventure/mob_kame_angry.webp'));
          t.colorSpace = THREE.SRGBColorSpace;
          if (fl) { t.repeat.x = -1; t.offset.x = 1; }
          return t;
        };
        art.angry = [ld(false), ld(true)];
      }
      if (kind === 'mimic') {
        art.sleep = new THREE.TextureLoader().load(assetUrl('assets/adventure/prop_trash.webp'));
        art.sleep.colorSpace = THREE.SRGBColorSpace;
      }
      this.mobTex.set(kind!, art);
    }
    return art;
  }

  /** 省エネ(2026-12-03 企画者「画面の 細かさを 少し 下げて 影を 薄く 簡単に」): その場で 切りかえる */
  setEco(on: boolean): void {
    setEcoSaved(on);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, on ? ECO.pixel : 1.5));
    const c = this.renderer.domElement;
    this.renderer.setSize(c.clientWidth, c.clientHeight, false);
    this.renderer.shadowMap.type = on ? THREE.BasicShadowMap : THREE.PCFShadowMap;
    const n = on ? ECO.shadow : 1024;
    this.moon.shadow.mapSize.set(n, n);
    this.moon.shadow.map?.dispose();
    this.moon.shadow.map = null;
    this.scene.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
      for (const mm of Array.isArray(m) ? m : m ? [m] : []) mm.needsUpdate = true;
    });
  }
  /** 画面の 細かさ だけ かえる(確認用。影は そのまま) */
  setPixel(r: number): void {
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, r));
    const c = this.renderer.domElement;
    this.renderer.setSize(c.clientWidth, c.clientHeight, false);
  }
  resize(w: number, h: number): void {
    this.renderer.setSize(w, h, false);
    const a = w / Math.max(1, h);
    this.camera.top = this.viewH / 2;
    this.camera.bottom = -this.viewH / 2;
    this.camera.left = (-this.viewH * a) / 2;
    this.camera.right = (this.viewH * a) / 2;
    this.camera.updateProjectionMatrix();
  }

  // ---------------- 2026-12-05 スタンプ(頭の 上の ふきだし) ----------------
  private stampObjs: { obj: THREE.Sprite; who: number; t: number }[] = [];
  /** who: 0 = 自分・それ 以外 = 仲間(部屋の 番号) */
  showStamp(who: number, idx: number): void {
    const st = STAMPS[idx];
    if (!st) return;
    for (const o of this.stampObjs.filter((x) => x.who === who)) this.scene.remove(o.obj);
    this.stampObjs = this.stampObjs.filter((x) => x.who !== who);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: stampTexture(st), transparent: true, depthTest: false }));
    sp.renderOrder = 22;
    this.scene.add(sp);
    this.stampObjs.push({ obj: sp, who, t: 0 });
  }
  private stampStep(s: AdvState, dt: number): void {
    for (const o of this.stampObjs) {
      o.t += dt;
      const f = o.who ? this.friendViews.get(o.who) : null;
      if (o.who && !f) o.t = STAMP_LIFE;
      const x = f ? f.x : s.player.x;
      const z = f ? f.z : s.player.z;
      const k = Math.min(1, o.t / 0.15);
      const pop = k < 1 ? 0.6 + k * 0.5 : 1.1 - Math.min(0.1, (o.t - 0.15) * 0.8);
      o.obj.position.set(x, 3.3 + Math.sin(o.t * 6) * 0.04, z);
      o.obj.scale.set(3.0 * pop, 1.5 * pop, 1);
      (o.obj.material as THREE.SpriteMaterial).opacity = o.t > STAMP_LIFE - 0.4 ? Math.max(0, (STAMP_LIFE - o.t) / 0.4) : 1;
      if (o.t >= STAMP_LIFE) this.scene.remove(o.obj);
    }
    this.stampObjs = this.stampObjs.filter((o) => o.t < STAMP_LIFE);
  }
  private pop(text: string, color: string, x: number, y: number, z: number, size = 0.9): void {
    const mat = new THREE.SpriteMaterial({ map: numberTexture(text, color), transparent: true, depthTest: false });
    const sp = new THREE.Sprite(mat);
    sp.position.set(x, y, z);
    sp.scale.set(size * 4, size, 1);
    sp.renderOrder = 20;
    this.scene.add(sp);
    this.pops.push({ obj: sp, t: 0, life: 0.7, vy: 2.2, grow: 0 });
  }

  private burst(x: number, z: number, color: number, n = 8): void {
    for (let i = 0; i < n; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      sp.position.set(x + (Math.random() - 0.5) * 0.6, 0.8 + Math.random() * 0.6, z + (Math.random() - 0.5) * 0.6);
      sp.scale.setScalar(0.25);
      this.scene.add(sp);
      this.pops.push({ obj: sp, t: 0, life: 0.35, vy: 1 + Math.random() * 2, grow: 2 });
    }
  }

  /** 1フレーム 描く */
  /** 2026-12-15 ワールド5: 暗やみの 板と ロウソク台を 作る */
  private buildDark(s: AdvState): void {
    const W = s.floor.w * CELL;
    const H = s.floor.h * CELL;
    const N = 24;
    this.darkMat = new THREE.ShaderMaterial({
      transparent: true,
      depthTest: false,
      depthWrite: false,
      uniforms: { uL: { value: Array.from({ length: N }, () => new THREE.Vector3(0, 0, 0)) }, uN: { value: 0 }, uDir: { value: new THREE.Vector3(0, -1, 0) } },
      vertexShader: `uniform vec3 uDir; varying vec2 vF; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vF = w.xz - uDir.xz * (w.y / uDir.y); gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `uniform vec3 uL[${N}]; uniform int uN; varying vec2 vF; void main(){ float a = 0.88; for (int i = 0; i < ${N}; i++) { if (i >= uN) break; float d = distance(vF, uL[i].xy); a = min(a, 0.88 * smoothstep(uL[i].z * 0.55, uL[i].z, d)); } gl_FragColor = vec4(0.02, 0.0, 0.05, a); }`,
    });
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(W + 80, H + 80), this.darkMat);
    plane.rotation.x = -Math.PI / 2;
    plane.position.set(W / 2, 7.5, H / 2);
    plane.renderOrder = 15;
    plane.frustumCulled = false;
    this.scene.add(plane);
    const stick = new THREE.MeshToonMaterial({ color: 0x5a4a3a, gradientMap: this.grad });
    const wax = new THREE.MeshToonMaterial({ color: 0xf4ecd8, gradientMap: this.grad });
    const cp = 'assets/adventure/w5_prop_candle.webp';
    let candleArt: THREE.Texture | null = null;
    if (!((window as { __MONZ_ASSETS?: Record<string, string> }).__MONZ_ASSETS && assetUrl(cp) === cp)) {
      candleArt = new THREE.TextureLoader().load(assetUrl(cp));
      candleArt.colorSpace = THREE.SRGBColorSpace;
    }
    for (const c of s.candles ?? []) {
      const g = new THREE.Group();
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 1.3, 8), stick);
      pole.position.y = 0.65;
      const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.22, 0.1, 10), stick);
      dish.position.y = 1.32;
      const cdl = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.35, 8), wax);
      cdl.position.y = 1.55;
      const flame = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffb030 }));
      flame.scale.set(1, 1.7, 1);
      flame.position.y = 1.9;
      const glow = new THREE.Mesh(new THREE.CircleGeometry(1.4, 20), new THREE.MeshBasicMaterial({ color: 0xff9a30, transparent: true, opacity: 0.25, depthWrite: false, blending: THREE.AdditiveBlending }));
      glow.rotation.x = -Math.PI / 2;
      glow.position.y = 0.05;
      g.add(pole, dish, cdl, flame, glow);
      // 2026-12-15 企画者の ロウソク台の 絵(黒い 鉄と 紫の 宝石)。火は ゲームで 光らせる
      if (candleArt) {
        pole.visible = dish.visible = cdl.visible = false;
        const H = 1.9 * Math.SQRT2;
        const pg = new THREE.PlaneGeometry((H * 139) / 384, H);
        pg.translate(0, H / 2, 0);
        g.add(new THREE.Mesh(pg, new THREE.MeshBasicMaterial({ map: candleArt, transparent: true, alphaTest: 0.35 })));
        flame.position.y = H + 0.12;
      }
      g.position.set(c.x, 0, c.z);
      this.scene.add(g);
      flame.visible = glow.visible = c.lit;
      this.candleObjs.push({ flame, glow, lit: c.lit });
    }
  }
  /** 暗やみの 穴(自分の まわり・火の ついた 部屋)を 毎回 合わせる */
  private darkStep(s: AdvState, now: number): void {
    if (!this.darkMat) this.buildDark(s);
    const U = this.darkMat!.uniforms;
    const L = U.uL.value as THREE.Vector3[];
    let n = 0;
    L[n++].set(s.player.x, s.player.z, DARK.see);
    const seen = new Set<string>();
    (s.candles ?? []).forEach((c, i) => {
      const o = this.candleObjs[i];
      if (o && c.lit !== o.lit) o.lit = o.flame.visible = o.glow.visible = c.lit;
      if (o?.lit) o.flame.scale.set(1 + Math.sin(now * 13 + i) * 0.12, 1.7 + Math.sin(now * 9 + i) * 0.25, 1);
      const k = `${c.lx},${c.lz}`;
      if (!c.lit || seen.has(k) || n >= L.length) return;
      seen.add(k);
      L[n++].set(c.lx, c.lz, c.lr);
    });
    U.uN.value = n;
    this.camera.getWorldDirection(U.uDir.value as THREE.Vector3);
  }

  render(s: AdvState, events: AdvEvent[], dt: number): void {
    const now = performance.now() / 1000;
    const p = s.player;
    if (this.dark) this.darkStep(s, now);
    if (this.stampObjs.length) this.stampStep(s, dt);
    if (this.rumorBub?.visible && this.rumorBub.parent) this.rumorBub.position.y = 2.75 + Math.abs(Math.sin(now * 3)) * 0.15;
    // 2026-12-01 持ち物から 落とした 物(ボタンで 落とすと 知らせが 次の 歩みで 消える)→ 床の 物と 絵を 毎回 あわせる
    for (const d of s.drops)
      if (!this.drops.has(d.id)) {
        const o = this.dropMesh(d.item);
        o.position.set(d.x, 0.45, d.z);
        this.scene.add(o);
        this.drops.set(d.id, o);
      }
    if (this.drops.size > s.drops.length)
      for (const [id, o] of this.drops)
        if (!s.drops.some((d) => d.id === id)) {
          this.scene.remove(o);
          this.drops.delete(id);
        }
    if (this.sky) this.skyStep(s, events, dt, now);
    for (const e of events) {
      // 打撃・魔法に 強い / 弱い 敵(2026-12-02)。つづけて 出しすぎない
      // 2026-12-02 企画者「打撃 きかなくて カタイ とか 出さなくて 良い」→ 弱い ところを ついた 時だけ
      // 2026-12-02 企画者「打撃 きかなくて カタイ とか」「こうかばつぐんも いらない」→ 打撃・魔法の 文字は 出さない(ダメージの 強い・弱いは そのまま)
      // 自分が 大きな ダメージを 受けた: 赤く はじける(当たった ことが 分かる)
      if (e.kind === 'hit' && e.target === 0 && e.dmg >= s.player.maxHp * 0.08) {
        this.fxBill('burst', 0xff4a3a, e.x, 1.0, e.z, 2.4, 0.3, 0.5);
        this.burst(e.x, e.z, 0xff5a4a, 10);
        if (!e.dot) this.shake = Math.max(this.shake, 0.3);
      }
      if (e.kind === 'hit') {
        const toMe = e.target === 0;
        // 2026-11-07 企画者「エフェクトで 文字は 出さない・critical 小さく」→「ダメージ数は 出して」
        this.pop(String(e.dmg), toMe ? '#ff6a6a' : e.crit ? '#ffd23a' : '#ffffff', e.x, 2.1, e.z, e.crit ? 0.95 : 0.8);
        if (e.crit) this.pop('CRITICAL', '#ffd23a', e.x, 2.75, e.z, 0.4);
        this.burst(e.x, e.z, toMe ? 0xff4a4a : 0xffc060, e.crit ? 14 : 8);
        if (!toMe && !this.pixelOpt) this.impact(e.x, e.z, e.crit ? 0xffd23a : 0xffa040, e.crit);
        if (!toMe && this.pixelOpt) this.rpgHit(e.x, e.z, e.crit);
        // 自分が 当たった 時 だけ ゆらす(炎の 床は ゆらさない)
        if (toMe && !e.dot) this.shake = Math.max(this.shake, 0.25);
        if (toMe) this.rig.flash = 0.12;
      } else if (e.kind === 'house') {
        if (this.houseDoor) this.houseDoor.visible = e.state === 'locked';
        if (e.state === 'locked') {
          this.shake = Math.max(this.shake, 0.5);
          this.groundRing(e.x, e.z, 10, 0xff2040, 0.8, 0.1);
        } else if (e.state === 'done') this.burst(this.houseDoor?.position.x ?? e.x, this.houseDoor?.position.z ?? e.z, 0x7affd0, 24);
      } else if (e.kind === 'tcombo') {
        // 技コンボ: 画面を ゆらす だけ(2026-11-28 企画者「コンボ数の 表示も いらない」)
        this.atkShake(0.15 + Math.min(4, e.n) * 0.05);
      } else if (e.kind === 'crate') {
        const m = this.propObjs.get(e.prop);
        // かけらの 色: 木箱 = 木・段ボール = 茶色の 紙・ゴミ箱 = 灰色の 金属
        const kind = s.floor.props[e.prop]?.kind;
        const COL: Record<string, [number, number]> = { trash: [0x9a98a4, 0x5a5866], dumpster: [0x3a7a5a, 0x2a3a34], drum: [0xc0503a, 0x5a5866], lamp: [0x5a5866, 0xffd080], bags: [0x2a2a34, 0x4a4a5a], boxes: [0xc09060, 0x8a6038], tree: [0x5ac83e, 0x7a4a2a], flower: [0xff6a8a, 0xb06a3a], bench: [0xb07a4a, 0x3a3a44] };
        this.splinters(e.x, e.z, e.broken ? 14 : 4, kind ? COL[kind] : undefined);
        this.atkShake(e.broken ? 0.25 : 0.12);
        if (m && e.broken) {
          this.scene.remove(m);
          for (const o of (m.userData.extra ?? []) as THREE.Object3D[]) this.scene.remove(o);
          this.propObjs.delete(e.prop);
        } else if (m) {
          const x0 = m.position.x;
          this.addFx(new THREE.Object3D(), 0.18, (k) => (m.position.x = x0 + Math.sin(k * 30) * 0.12 * (1 - k)));
        }
      } else if (e.kind === 'die') this.burst(e.x, e.z, 0xb070ff, 18);
      else if (e.kind === 'bossRage') {
        // 竜宮王が 怒った: 赤い 光の 柱
        this.burst(e.x, e.z, 0xff3a2a, 30);
        this.fxColumn(e.x, e.z, 1.4, 6, 0xff3a2a, 0.9);
      } else if (e.kind === 'tame') {
        // 手下に なった: 緑の 光・ならなかった: 小さい けむり
        if (e.ok) {
          this.burst(e.x, e.z, 0x5aff8a, 24);
          this.fxColumn(e.x, e.z, 0.7, 3.5, 0x5aff8a, 0.6);
        } else this.burst(e.x, e.z, 0xc8c0d8, 8);
      } else if (e.kind === 'mobFx' && e.style === 'pethit') {
        // 2026-12-04 企画者「捕まえた モンスターも ちゃんと 攻撃してる 感じで 動いて ほしい」→ ため → 前へ とびこんで 打つ
        for (const [id, v] of this.petViews) if (e.arc === id || !e.arc) Object.assign(v.root.userData, { hitAt: performance.now() / 1000, hitDir: e.dir });
      }
      else if (e.kind === 'open') this.burst(e.x, e.z, 0x7affd0, 24);
      else if (e.kind === 'door') {
        const d = s.floor.doors[e.door];
        const o = this.doorObjs[e.door];
        if (o) this.addFx(o, 0.5, (k) => {
          o.position.y = (o.userData.base ?? 1.1) - k * 2.4;
          if (k >= 1) o.visible = false;
        });
        if (d) this.burst(d.x, d.z, 0x7affd0, 18);
        this.atkShake(0.15);
      } else if (e.kind === 'press') this.burst(e.x, e.z, 0x7aff8a, 14);
      else if (e.kind === 'key') this.burst(e.x, e.z, 0xffd23a, 16);
      else if (e.kind === 'boxReset') this.burst(e.x, e.z, 0xc0a080, 12);
      else if (e.kind === 'drop') {
        // 絵は 上で 作った
      } else if (e.kind === 'pick') {
        const o = this.drops.get(e.drop.id);
        if (o) this.scene.remove(o);
        this.drops.delete(e.drop.id);
        this.burst(p.x, p.z, e.drop.item.kind === 'herb' ? 0x7aff8a : RANK_HEX[e.drop.item.rank], 8);
      } else if (e.kind === 'tech') {
        if (this.pixelOpt) this.rpgTechFx(e, s);
        else this.techFx(e);
      } else if (e.kind === 'jab') {
        if (this.pixelOpt) this.rpgJab(e);
        else this.jabFx(e);
      }
      else if (e.kind === 'status') this.burst(e.x, e.z, 0xc080ff, 6);
      else if (e.kind === 'bossWarn') this.bossWarn(e);
      // BEEZ の ぐるっと 回る 攻撃: 回る 道すじを 黄色く
      // 大ボス・中ボスの 技の 見た目【仮】
      else if (e.kind === 'mobFx' && e.style === 'geyser') {
        // 2026-12-04 企画者「地面に 丸いのが 出てきた 時 柱の 攻撃」→ 青い 輪から 水の 柱が ふき上がる
        // (ボスの 足もとの 合図(arc あり)には 柱を 出さない)
        if (e.mob === 'raiwashi') this.thunderHit(e.x, e.z, e.r);
        else {
          if (!e.arc) this.waterPillar(e.x, e.z, e.r);
          this.fxBill('smoke', 0x8ad8ff, e.x, 1.6, e.z, 2.8, 0.6, 0.5, 0, 0.6);
          this.burst(e.x, e.z, 0x6ac8ff, 12);
        }
      } else if (e.kind === 'mobFx' && e.style === 'beam') {
        // 見た目は beamtick・geyser で 出す
      } else if (e.kind === 'mobFx' && e.style === 'beamtick') this.waterBeam(e.x, e.z, e.dir, e.r);
      else if (e.kind === 'mobFx' && e.style === 'vine') {
        // 2026-12-02 企画者「ツタ縛りは ちゃんと 草 出して」→ 地面から ツタが にょきにょき 生えて しばらく のこる
        this.vines(e.x, e.z, e.r);
        this.groundRing(e.x, e.z, e.r, 0x3ad05a, 0.5, 0.2);
      }
      else if (e.kind === 'mobFx' && e.style === 'orbit') this.groundRing(e.x, e.z, e.r, 0xffd23a, 1.4, 0.08);
      // PIXIE の 炎: 火の 柱
      else if (e.kind === 'mobFx' && (e.style === 'boltburst' || (e.style === 'smash' && e.mob === 'raiwashi'))) this.thunderHit(e.x, e.z, e.r);
      // ツムジの 吸いよせ: 水色の 風の 輪が ちぢむ
      else if (e.kind === 'mobFx' && e.style === 'pull') this.fxGround('ring', 0x9ae0ff, e.x, e.z, 3.2, 0.45, 0.45);
      // 2026-12-15 ワールド5: ロウソク台に 火が ついた・魔王の 変身
      else if (e.kind === 'mobFx' && e.style === 'candle') {
        this.groundRing(e.x, e.z, 1.2, 0xffb040, 0.6, 0.1);
        for (let i = 0; i < 6; i++) this.fxBill('spark', 0xffc060, e.x + (Math.random() - 0.5), 1.6 + Math.random(), e.z + (Math.random() - 0.5), 0.5, 0.5, 0.4);
      } else if (e.kind === 'mobFx' && e.style === 'transform') {
        this.shake = Math.max(this.shake, 0.8);
        this.groundRing(e.x, e.z, 5, 0xb04aff, 1.0, 0.3);
        for (let i = 0; i < 14; i++) this.fxBill('spark', i % 2 ? 0xb04aff : 0xff3a3a, e.x + (Math.random() - 0.5) * 4, Math.random() * 5, e.z + (Math.random() - 0.5) * 4, 0.9, 0.9, 0.5);
      }
      // 2026-12-15 ワールド5 ボス: 鏡が 出る・鏡わたりの 光・鏡の 光線・咆哮
      // 2026-12-15 マグマで 焼ける
      else if (e.kind === 'mobFx' && e.style === 'lava') {
        this.fxBill('flame', 0xff6a1a, e.x, 0.6, e.z, 1.4, 0.4, 0.3, 0, 0.7);
        this.shake = Math.max(this.shake, 0.15);
      } else if (e.kind === 'mobFx' && e.style === 'mirror') this.soulMirror(e.x, e.z, e.dir, e.r);
      else if (e.kind === 'mobFx' && e.style === 'mirrorglow') {
        this.groundRing(e.x, e.z, 1.6, 0xc04aff, 0.5, 0.2);
        this.fxBill('spark', 0xd08aff, e.x, 1.4, e.z, 2.4, 0.5, 0.5);
      } else if (e.kind === 'mobFx' && e.style === 'soulLine') this.soulLine(e.x, e.z, e.dir, e.r, e.arc, e.mob === 'kagami' || e.mob === 'kagamic' ? 0xd08aff : e.mob === 'raiwashi' ? 0xffe24a : 0xff6a2a);
      else if (e.kind === 'mobFx' && (e.style === 'diveShadow' || e.style === 'gust' || e.style === 'thunderRing' || e.style === 'stormGlow' || e.style === 'stormBlast')) this.eagleFx(e.style, e.x, e.z, e.dir, e.r, e.arc);
      else if (e.kind === 'mobFx' && (e.style === 'meteorFall' || e.style === 'flamePatch' || e.style === 'burrowTrail' || e.style === 'fireRingFx' || e.style === 'lob' || e.style === 'lastStand')) this.dinoFx(e.style, e.x, e.z, e.dir, e.r, e.arc);
      else if (e.kind === 'mobFx' && e.style === 'roar') {
        this.shake = Math.max(this.shake, 0.7);
        this.groundRing(e.x, e.z, e.r, 0xff3a3a, 0.6, 0.35);
        this.groundRing(e.x, e.z, e.r * 0.6, 0xffb03a, 0.45, 0.3);
      }
      // ハタオバケの 巻きつき
      else if (e.kind === 'mobFx' && e.style === 'bind') {
        this.groundRing(e.x, e.z, 0.9, 0x3a5aff, 0.8, 0.15);
        this.fxBill('star', 0xffd23a, e.x, 1.4, e.z, 1.2, 0.4, 0.6);
      }
      else if (e.kind === 'mobFx' && e.style === 'fireburst') {
        this.fxBill('flame', 0xff7a1a, e.x, 1.2, e.z, 2.6, 0.5, 0.4, 0, 0.7);
        this.burst(e.x, e.z, 0xff9a3a, 10);
      }
      else if (e.kind === 'mobFx' && (e.style === 'counter' || e.style === 'finale')) {
        // 擬人化RPG 拳闘士: よけて 反撃・連打の さいごの アッパー
        if (e.style === 'counter') {
          this.fxBill('star', 0xffffff, s.player.x, 1.4, s.player.z, 1.6, 0.3, 0.5);
          this.fxBill('spark', 0xffe0a0, e.x, 1.0, e.z, 2.0, 0.3, 0.6);
          this.atkShake(0.25);
        } else {
          const fx = e.x + Math.cos(e.dir) * 1.3;
          const fz = e.z + Math.sin(e.dir) * 1.3;
          this.fxBill('pillar', 0xffd080, fx, 1.6, fz, 3.4, 0.4, 0.3, 0, 2 / 3);
          this.fxBill('spark', 0xffffff, fx, 1.2, fz, 2.8, 0.35, 0.6);
          this.fxGround('ring', 0xffb060, fx, fz, 3.2, 0.45, 0.8);
          this.atkShake(0.45);
        }
      } else if (e.kind === 'mobFx' && e.style === 'hop') {
        // 跳ねつき連撃の 1回: 足もとに けむり・前に 火花
        this.fxBill('smoke', 0xc0b8c8, e.x, 0.3, e.z, 0.9, 0.3, 0.5);
        this.fxBill('spark', 0xffe0a0, e.x + Math.cos(e.dir) * 1.3, 0.9, e.z + Math.sin(e.dir) * 1.3, 1.3, 0.18, 0.5);
      } else if (e.kind === 'mobFx' && e.style === 'lariatring') {
        // ラリアットの 1回: 腕の 通る 輪(オレンジの 弧)・土けむり・衝撃
        this.fxGround('ring', 0xffa040, e.x, e.z, e.r * 2, 0.3, 0.6);
        for (let i = 0; i < 4; i++) this.fxArc(e.x, e.z, now * 22 + i * (Math.PI / 2), e.r, 0.9, i % 2 ? 0xffe0a0 : 0xff8a2a, 1, 0.2, i * 0.02);
        for (let i = 0; i < 5; i++) {
          const a = Math.random() * Math.PI * 2;
          this.fxBill('smoke', 0xb8a890, e.x + Math.cos(a) * e.r * 0.8, 0.4, e.z + Math.sin(a) * e.r * 0.8, 1.2, 0.45, 0.5);
        }
        this.atkShake(0.22);
      } else if (e.kind === 'mobFx' && e.style === 'hookring') {
        // 瞬速スピンの 1回: まわりに 雷の 輪
        this.fxGround('ring', 0xffe24a, e.x, e.z, e.r * 2, 0.25, 0.6);
        this.fxBill('ex_thunder', 0xffe24a, e.x, 0.9, e.z, e.r * 1.2, 0.22, 0.5);
      } else if (e.kind === 'mobFx' && e.style === 'fistshock') {
        this.fxGround('ring', 0xff9a40, e.x, e.z, e.r * 2, 0.35, 0.85);
        this.atkShake(0.2);
      } else if (e.kind === 'mobFx' && e.style === 'dashcut') {
        // 瞬歩斬りの 斬る 瞬間: 大きな 三日月 2枚
        this.fxSlash(e.x, e.z, e.dir, e.r, 0xffffff, 1, 0.24);
        this.fxSlash(e.x, e.z, e.dir, e.r * 1.05, 0xffe24a, 1, 0.3, 0.03);
        this.atkShake(0.25);
      } else if (e.kind === 'mobFx' && e.style === 'flurryhit') {
        // 残影連斬の 1回(2026-11-29 企画者「エフェクト もう少し かっこよく」): 残像が 敵を 斬りぬける
        // 敵の 横に 青白い 残像が 光り → 敵を つらぬく 長い 光の すじ(雷色＋白い 芯)→ 三日月の 斬撃・火花・小さな 輪
        const ax = e.x - Math.cos(e.dir) * 2.2;
        const az = e.z - Math.sin(e.dir) * 2.2;
        this.fxBill('star', 0xbfd8ff, ax, 1.1, az, 1.5, 0.22, 0.4);
        this.fxBill('smoke', 0x9ab0ff, ax, 0.9, az, 1.3, 0.35, 0.4);
        this.fxStreak(e.x, e.z, e.dir, 4.6, 0xffe24a, 0.2);
        this.fxSlash(e.x - Math.cos(e.dir) * 0.9, e.z - Math.sin(e.dir) * 0.9, e.dir + (Math.random() - 0.5) * 1.2, 1.9, Math.random() < 0.5 ? 0xffffff : 0xffe24a, Math.random() < 0.5 ? 1 : -1, 0.2, 0.03);
        this.fxBill('spark', 0xffffff, e.x, 0.9, e.z, 1.9, 0.18, 0.6, 0.03);
        this.fxGround('ring', 0xffe24a, e.x, e.z, 1.8, 0.22, 0.8, 0, 0, 0.8);
        this.atkShake(0.12);
      } else if (e.kind === 'mobFx' && e.style.startsWith('w') && ['wslam', 'wpierce', 'wspin', 'wbolt', 'wbleed', 'wupper', 'wquake', 'wblast', 'wshadow', 'weruption', 'wabyss', 'wflame'].includes(e.style)) {
        this.weaponFx(e);
      } else if (e.kind === 'buffText') {
        // 強化の 文字: 頭の 上に 小さく 1つずつ 上へ ならべて(2026-11-30)
        e.texts.forEach((t, i) => this.pop(t, t.includes('DEF') ? '#8ad8ff' : t.includes('SPD') || t.includes('ASPD') ? '#9aff8a' : t.includes('RANGE') || t.includes('CT') ? '#d8a0ff' : '#ffb04a', s.player.x, 2.5 + i * 0.45, s.player.z, 0.55));
      } else if (e.kind === 'mobFx' && e.style === 'minionhit') {
        // 影の 剣士: 影の 剣で 大きく なぎはらう(紫の 弧 2重・当たる 広さの 輪)。剣を ふる 動き
        if (e.arc === 2) {
          const side = Math.random() < 0.5 ? 1 : -1;
          this.fxArc(e.x - Math.cos(e.dir) * e.r * 0.6, e.z - Math.sin(e.dir) * e.r * 0.6, e.dir, e.r * 1.6, 1.4, 0xb06aff, side, 0.22);
          this.fxArc(e.x - Math.cos(e.dir) * e.r * 0.6, e.z - Math.sin(e.dir) * e.r * 0.6, e.dir, e.r * 1.3, 1.3, 0x5a2aff, side, 0.2, 0.04);
          this.fxGround('ring', 0x8a6aff, e.x, e.z, e.r * 2, 0.3, 0.8);
          this.fxBill('burst', 0xc08aff, e.x, 0.9, e.z, e.r * 1.2, 0.2, 0.6);
          for (const o of this.minionObjs.values()) if ((o.userData as ShadowParts).kind === 'knight') o.userData.swing = 1;
        } else {
          // 手下の 攻撃: 影の 爪(紫の 斬り 2本)と 黒紫の はじける 光
          const d = Math.random() * Math.PI;
          this.fxSlash(e.x, e.z, d, e.r * 1.3, 0xb04aff, 1, 0.18);
          this.fxSlash(e.x, e.z, d + 0.5, e.r * 1.1, 0x6a1aff, -1, 0.18, 0.04);
          this.fxBill('burst', 0x8a3aff, e.x, 0.8, e.z, e.r * 1.4, 0.2, 0.6);
        }
      } else if (e.kind === 'mobFx' && e.style === 'hpcost') {
        // 召喚に 使った 体力: 自分の 上に 紫の 数字・体から 紫の 光が 手下へ
        this.pop(`-${e.r}`, '#c890ff', e.x, 2.3, e.z, 0.6);
        this.fxBill('burst', 0x9a4aff, e.x, 1.0, e.z, 1.6, 0.3, 0.5);
      } else if (e.kind === 'mobFx' && e.style === 'fistcast') {
        // 巨拳三連弾: 拳を 打ち出す たびに 手もとで 衝撃(3発めは 大きく)
        const fx = e.x + Math.cos(e.dir) * 1.0;
        const fz = e.z + Math.sin(e.dir) * 1.0;
        this.fxBill('burst', 0xffa040, fx, 1.0, fz, e.arc >= 2 ? 3.0 : 2.2, 0.22, 0.6);
        this.fxGround('ring', 0xffc070, fx, fz, e.arc >= 2 ? 3.4 : 2.4, 0.3, 0.85);
        this.atkShake(e.arc >= 2 ? 0.45 : 0.28);
      } else if (e.kind === 'mobFx' && e.style === 'fisthit') {
        // でかい 拳が 当たった: 大きな 衝撃と 火花
        this.fxBill('burst', 0xffe0a0, e.x, 1.0, e.z, 2.6, 0.22, 0.6);
        this.fxBill('spark', 0xffffff, e.x, 1.0, e.z, 2.2, 0.2, 0.6);
        this.fxGround('ring', 0xff9a40, e.x, e.z, 3.0, 0.3, 0.85);
        this.atkShake(0.3);
      } else if (e.kind === 'mobFx' && e.style === 'clawcast') {
        // 王者の爪: 1発ごとに 炎の 弧を 大きく ふる(左右 交互)・手もとで 爆ぜる・画面が ゆれる
        const sd = e.arc % 2 ? -1 : 1;
        this.fxArc(e.x, e.z, e.dir, 2.8, 1.5, 0xff5a1a, sd, 0.22);
        this.fxArc(e.x, e.z, e.dir, 2.4, 1.4, 0xffe08a, sd, 0.18, 0.03);
        this.fxBill('burst', 0xff7a1a, e.x + Math.cos(e.dir) * 1.3, 0.8, e.z + Math.sin(e.dir) * 1.3, 2.6, 0.22, 0.6);
        this.fxGround('ring', 0xff6a1a, e.x + Math.cos(e.dir) * 1.3, e.z + Math.sin(e.dir) * 1.3, 3.2, 0.3, 0.85);
        this.atkShake(e.arc >= 2 ? 0.55 : 0.35);
      } else if (e.kind === 'mobFx' && e.style === 'reward') {
        // 倒した 敵の ごほうび(2026-11-30 企画者): 経験値(水色)と コイン(金)が 小さく 上へ
        this.pop(`+${e.r} EXP`, '#8ae8ff', e.x, 3.0, e.z, 0.62);
        this.pop(`+${e.arc} COIN`, '#ffd23a', e.x, 3.65, e.z, 0.62);
      } else if (e.kind === 'mobFx' && e.style === 'minionheal') {
        this.pop(`+${e.r}`, '#7aff9a', e.x, 2.0, e.z, 0.5);
        this.fxBill('burst', 0x5aff8a, e.x, 1.0, e.z, 1.8, 0.35, 0.6);
      } else if (e.kind === 'mobFx' && e.style === 'minionhurt') {
        this.pop(`${e.r}`, '#e0c0ff', e.x, 1.8, e.z, 0.45);
      } else if (e.kind === 'mobFx' && e.style === 'dragonbreath') {
        // ドラゴンの 口に 炎が たまる
        for (const [id, o] of this.minionObjs) {
          const ud = o.userData as ShadowParts;
          if (ud.mouth && Math.hypot(o.position.x - e.x, o.position.z - e.z) < 0.2) ud.mouth.userData.boost = 1;
          void id;
        }
        this.fxBill('flame', 0xff7a1a, e.x + Math.cos(e.dir) * 1.2, 1.6, e.z + Math.sin(e.dir) * 1.2, 0.9, 0.25, 0.4, 0, 0.7);
      } else if (e.kind === 'mobFx' && e.style === 'miss') {
        this.pop('MISS', '#c8c8d8', e.x, e.r, e.z, 0.5);
      } else if (e.kind === 'mobFx' && e.style === 'sleepcloud') {
        // 敵の 上に 小さな 雲 → 綿毛の 雨(ボスは 雲が すぐ 消える)
        for (let i = 0; i < 3; i++) this.fxBill('smoke', 0xf0f0ff, e.x + (i - 1) * 0.4, 2.6, e.z, 1.2, e.arc ? 0.4 : 1.4, 0.2, i * 0.04);
        if (!e.arc) for (let i = 0; i < 8; i++) this.fxBill('spark', 0xffffff, e.x + (Math.random() - 0.5) * 1.2, 1.2 + Math.random() * 1.2, e.z + (Math.random() - 0.5) * 1.2, 0.45, 0.6, 0.2, i * 0.12);
      } else if (e.kind === 'mobFx' && e.style === 'revived') {
        // 加護で 起き上がる: 金の 光の 柱と 羽の ような 星
        this.fxColumn(e.x, e.z, 1.1, 8, 0xfff0b0, 0.8);
        this.fxGround('ring', 0xffe08a, e.x, e.z, 4, 0.7, 0.9);
        for (let i = 0; i < 6; i++) this.fxBill('star', 0xffffff, e.x + (Math.random() - 0.5) * 2, 0.6 + Math.random() * 2, e.z + (Math.random() - 0.5) * 2, 1.0, 0.6, 0.5, i * 0.05);
        this.atkShake(0.3);
      } else if (e.kind === 'mobFx' && e.style === 'orbpop') {
        // 魔法の 玉が はじける(arc に 色が ある 時は その 色)
        const pc = e.arc > 255 ? e.arc : 0xfff0a0;
        this.fxBill('burst', pc, e.x, 0.9, e.z, e.r * 1.3, 0.25, 0.6);
        this.fxGround('ring', pc, e.x, e.z, e.r * 2, 0.3, 0.8);
      } else if (e.kind === 'mobFx' && e.style === 'blastwarn') {
        // 時間差の 爆発の 予告: 赤い 輪が ちぢみ ながら 光る(当たる 広さ)
        this.fxGround('ring', 0xff5a4a, e.x, e.z, e.r * 2, e.arc, -0.5, 1.5, 0, 0.9);
        this.fxGround('ring', 0xffffff, e.x, e.z, e.r * 2, e.arc, 0, 0, 0, 0.35);
      } else if (e.kind === 'mobFx' && e.style === 'blast') {
        if (e.arc === 0) {
          // メテオ: 空から 光の 柱 → 大爆発
          this.fxColumn(e.x, e.z, e.r * 0.45, 7, 0xfff0a0, 0.35);
          this.fxBill('burst', 0xffd060, e.x, 1.0, e.z, e.r * 1.8, 0.45, 0.7);
          this.fxGround('ring', 0xffb03a, e.x, e.z, e.r * 2.3, 0.5, 0.9);
          this.fxBill('smoke', 0xa89cb0, e.x, 0.5, e.z, e.r * 1.4, 0.6, 0.6);
          this.atkShake(0.5);
        } else if (e.arc === 1) {
          // 時限ボム: 白い 大爆発と けむり
          this.fxBill('burst', 0xffffff, e.x, 1.0, e.z, e.r * 1.7, 0.4, 0.7);
          this.fxGround('ring', 0xffe0a0, e.x, e.z, e.r * 2.2, 0.45, 0.9);
          this.fxBill('smoke', 0x8a8094, e.x, 0.6, e.z, e.r * 1.5, 0.7, 0.6);
          this.atkShake(0.4);
        } else if (e.arc === 3) {
          // 時計塔の杖: 同じ 所で もう一度 はじける(金色の 時計の 輪)
          this.fxGround('ring', 0xffd87a, e.x, e.z, e.r * 2, 0.35, 0.8, 2);
          this.fxBill('burst', 0xffe0a0, e.x, 0.9, e.z, e.r * 1.3, 0.25, 0.6);
        } else {
          // 終端狙撃陣: 細い 光の 柱
          this.fxColumn(e.x, e.z, 0.5, 6, 0xffe24a, 0.3);
          this.fxBill('star', 0xffffff, e.x, 1.0, e.z, 1.8, 0.25, 0.6);
          this.atkShake(0.15);
        }
      } else if (e.kind === 'mobFx' && e.style === 'trapsnap') {
        // 罠が はじける: 紫の 輪が 広がる
        this.fxGround('ring', 0xb06aff, e.x, e.z, e.r * 2, 0.45, 0.85);
        this.fxBill('burst', 0xd8a0ff, e.x, 0.6, e.z, 1.8, 0.3, 0.6);
        this.atkShake(0.15);
      } else if (e.kind === 'mobFx' && e.style === 'snared') {
        // 止められた 敵: 足もとに 紫の 輪(止まって いる 間 光る)
        this.fxGround('ring', 0xb06aff, e.x, e.z, 1.8, e.arc, 0, 1.5, 0, 0.9);
        this.fxBill('star', 0xe0c0ff, e.x, 1.4, e.z, 1.0, 0.4, 0.5);
      } else if (e.kind === 'mobFx' && e.style === 'tideburst') {
        // 潮の壁が はじける: ばしゃっと 水しぶき・波紋・水けむり
        this.fxSplash(e.x, e.z, 16, 1.6);
        this.fxGround('ring', 0x9ae8ff, e.x, e.z, e.r * 3, 0.5, 0.9);
        this.fxBill('burst', 0xb0ecff, e.x, 1.2, e.z, e.r * 2, 0.3, 0.6);
        this.fxBill('smoke', 0xd8f4ff, e.x, 0.8, e.z, e.r * 2.2, 0.5, 0.6);
        this.atkShake(0.2);
      } else if (e.kind === 'mobFx' && e.style === 'freeze') {
        // アブソリュートゼロ: 敵が 氷づけ(氷の かたまりが しばらく 残る)
        const g = new THREE.Group();
        const im = new THREE.MeshStandardMaterial({ color: 0xcff4ff, emissive: 0x6ac8ff, emissiveIntensity: 0.5, transparent: true, opacity: 0.6, roughness: 0.05, metalness: 0.3, flatShading: true, depthWrite: false });
        for (let i = 0; i < 5; i++) {
          const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.35 + Math.random() * 0.2, 0), im);
          c.scale.set(1, 1.8 + Math.random(), 1);
          c.position.set((Math.random() - 0.5) * 0.7, 0.5 + Math.random() * 0.4, (Math.random() - 0.5) * 0.7);
          c.rotation.set((Math.random() - 0.5) * 0.8, Math.random() * 3, (Math.random() - 0.5) * 0.8);
          g.add(c);
        }
        g.position.set(e.x, 0, e.z);
        const life = e.r;
        const mob = s.mobs.find((m) => m.id === e.arc);
        this.addFx(g, life, (k) => {
          // 氷づけの 敵に ついて いく(ふき飛ばされても)
          if (mob) g.position.set(mob.x, 0, mob.z);
          g.visible = !mob || mob.act !== 'dead';
          g.scale.setScalar(k < 0.08 ? k / 0.08 : 1);
          im.opacity = k > 0.85 ? 0.6 * (1 - (k - 0.85) / 0.15) : 0.6;
        });
        this.fxBill('spark', 0xffffff, e.x, 1.0, e.z, 1.6, 0.3, 0.5);
      } else if (e.kind === 'mobFx' && e.style === 'chainzap') {
        // 連鎖いなずま: 前の 敵から 次の 敵へ いなずまが とびうつる
        this.zap(e.x - Math.cos(e.dir) * e.r, e.z - Math.sin(e.dir) * e.r, e.x, e.z);
        this.fxBill('ex_thunder', 0xffe24a, e.x, 0.9, e.z, 1.4, 0.22, 0.5);
      } else if (e.kind === 'mobFx' && e.style === 'thunderrain') {
        // ヴァイガルドライブ: ねらった 所に いなずまが 2本ずつ 落ちる
        for (let i = 0; i < 2; i++) {
          const a = Math.random() * Math.PI * 2;
          const d = Math.sqrt(Math.random()) * e.r * 0.85;
          this.thunderStrike(e.x + Math.cos(a) * d, e.z + Math.sin(a) * d);
        }
        this.atkShake(0.18);
      } else if (e.kind === 'mobFx' && e.style === 'arrowrain') {
        // 矢の 雨の 1回(2026-11-29 企画者「もう少し カッコよく」): 空から 本物の 矢が ななめに 4本 ふって ささり、毒の しぶき
        for (let i = 0; i < 4; i++) {
          const a = Math.random() * Math.PI * 2;
          const d = Math.sqrt(Math.random()) * e.r * 0.95;
          this.fallingArrow(e.x + Math.cos(a) * d, e.z + Math.sin(a) * d, 0xc080ff, i * 0.03);
        }
      } else if (e.kind === 'mobFx' && e.style === 'bolt') {
        // 千雷一刀の 1本: 空から 敵へ 太い いなずまが 落ち、地面で はじける(1本ずつ 順番に)
        this.fxBill('bolt', 0xffe880, e.x, 3.2, e.z, 6.4, 0.3, 0, 0, 2 / 3);
        this.fxBill('burst', 0xffe24a, e.x, 0.8, e.z, 2.6, 0.3, 0.6);
        this.fxGround('ring', 0xffe24a, e.x, e.z, 3.2, 0.35, 0.85);
        this.atkShake(0.3);
      } else if (e.kind === 'mobFx' && ['press', 'club', 'spin', 'quake', 'spit', 'summon'].includes(e.style)) {
        const c = e.style === 'quake' ? 0xffb03a : e.style === 'spit' ? 0x9aff5a : e.style === 'summon' ? 0xc07aff : 0xff6a3a;
        if (e.style !== 'spit' && e.style !== 'press') this.groundRing(e.x, e.z, e.r, c, e.style === 'quake' ? 0.6 : 0.4, e.style === 'quake' ? 0.12 : 0.25);
        if (e.style === 'quake' || e.style === 'club') this.atkShake(0.4);
        // 2026-12-02 企画者「ボスの 攻撃の エフェクト 全然 まだ わかりづらい」→ 当たる 広さ そのままの 形が 白く 光って はじける
        if (e.style === 'club') {
          this.bossFlash(e.x, e.z, e.r, e.dir, e.arc);
          const fx = e.x + Math.cos(e.dir) * e.r * 0.6;
          const fz = e.z + Math.sin(e.dir) * e.r * 0.6;
          this.enemyFx({ ...e, style: 'smash', x: fx, z: fz, dir: e.dir, r: 1.6 });
          this.splinters(fx, fz, 16, [0xb8a890, 0x6a5a48]);
        }
      } else if (e.kind === 'mobFx' && e.style === 'spintick') {
        // 大ボスの 回転(つづく 間 0.4秒 ごと): 当たる 輪が 白く 光り、風の 渦と 土けむり
        this.bossFlash(e.x, e.z, e.r, 0, Math.PI);
        this.swirl(e.x, e.z, e.r);
        this.atkShake(0.2);
      } else if (e.kind === 'mobFx' && ['ring', 'blink', 'bite', 'ambush', 'slash', 'smash', 'wave', 'spore'].includes(e.style)) {
        this.enemyFx(e);
      } else if (e.kind === 'mobFx') {
        // 敵の 攻撃の 見た目【仮】: 胞子 ピンク・重い パンチ オレンジ・超音波 紫・ほか 白
        const c = e.style === 'spore' ? 0xff5ab0 : e.style === 'smash' ? 0xff8a2a : e.style === 'wave' ? 0xb05aff : 0xffffff;
        const fx = e.style === 'spore' || e.style === 'smash' || e.style === 'wave';
        this.groundRing(fx ? e.x : e.x + Math.cos(e.dir) * 0.9, fx ? e.z : e.z + Math.sin(e.dir) * 0.9, fx ? e.r : 1.0, c, 0.4);
        if (e.style === 'spore') this.burst(e.x, e.z, 0xff8ad0, 12);
        if (e.style === 'smash') this.atkShake(0.25);
      }
      else if (e.kind === 'itemBuff') {
        // 強く なる アイテム: 色の 光が 体から 上がる
        const c = { atk: 0xff8a3a, def: 0x7ab8ff, spd: 0x5affd8, cd: 0xffe24a }[e.buff];
        this.burst(e.x, e.z, c, 14);
        this.groundRing(e.x, e.z, 1.1, c, 0.4);
      } else if (e.kind === 'heal' && e.amount > 0) {
        this.burst(e.x, e.z, 0x5aff8a, 10);
      }
    }
    // 自分の MONZ: MONZ RUMBLE の 体を 動かす(人形に 今の 動きを 入れる)
    const f = this.puppet;
    f.x = p.x;
    f.z = p.z;
    f.y = 0;
    f.vy = 0;
    f.vx = p.vx;
    f.vz = p.vz;
    f.face = p.face;
    // GRIT の ラリアット: 回って いる 間は 体が クルクル 回る
    if ((s.spinUntil ?? 0) > s.t) f.face = p.face + now * 22;
    f.speed = Math.hypot(p.vx, p.vz);
    const W = ADV.player.windup;
    const tc = p.act === 'tech' ? s.techs[s.techSlot] : null;
    // 技は その技の 動き(MONZ RUMBLE の 体の 動き)で 見せる(2026-11-07 企画者「技の モーションが 全部 一緒」)
    const tw = tc ? techWindup(tc.kind, tc.id) : W;
    f.act =
      tc
        ? { k: 'tech', id: tc.id, t: p.actT, dir: p.face, fired: p.actT >= tw, hit: p.actT >= tw, tx: p.x, tz: p.z, windup: tw, n: p.actT >= tw ? 1 : 0, next: 0 }
        : p.act === 'attack'
          ? // 続け打ちの 段(1・2・3)で 左右の 手・足が かわる(MONZ RUMBLE の 通常攻撃の 動き)
            { k: 'tech', id: 'punch', t: p.actT, dir: p.face, fired: p.actT >= W, hit: false, tx: p.x, tz: p.z, windup: W, n: p.actT >= W ? s.chain : Math.max(0, s.chain - 1), next: W + 0.16 }
          : p.act === 'hurt'
            ? { k: 'hurt', t: p.actT, until: ADV.hurtTime }
            : p.act === 'dead'
              ? { k: 'ko', t: p.actT }
              : { k: 'free' };
    // とびおり・地面の 技は とび上がる
    if (tc && (tc.kind === 'drop' || tc.kind === 'quake') && p.actT < tw) f.y = Math.sin(Math.PI * (p.actT / tw)) * (tc.kind === 'drop' ? 3 : 0.9);
    // 天空の城: 穴に 落ちて いく
    if (s.fall) {
      const k = (s.t - s.fall.t) / CASTLE.fall;
      f.y = -k * k * 10;
    }
    if (this.pixelOpt) this.rpgCast(s, dt);
    if (this.chargeObj && this.chargeK >= 0) {
      const k = this.chargeK;
      const full = k >= 1;
      const [glow, ring] = this.chargeObj.children as [THREE.Sprite, THREE.Mesh];
      this.chargeObj.position.set(s.player.x, 0, s.player.z);
      glow.position.y = 0.9;
      glow.renderOrder = 8;
      glow.scale.setScalar(1.6 + k * 2.4 + (full ? Math.sin(now * 30) * 0.25 : 0));
      glow.material.opacity = 0.35 + k * 0.5;
      glow.material.color.setHex(full ? 0xffe080 : 0xff8a2a);
      ring.position.y = 0.06;
      // 輪が 外から 内へ すいこまれる(ためて いる 感じ)
      ring.scale.setScalar(3.5 - ((now * 2.5) % 1) * 2.4);
      (ring.material as THREE.MeshBasicMaterial).opacity = 0.3 + k * 0.5;
      if (full) this.atkShake(0.05);
    }
    this.rig.guard = (s.counterUntil ?? 0) > s.t ? 1 : 0;
    // ドットの 見た目は 8方向(昔の MMORPG の キャラの 絵と 同じ)
    if (this.pixelOpt?.on) f.face = Math.round(f.face / (Math.PI / 4)) * (Math.PI / 4);
    this.rig.update(f, dt);
    this.friendStep(dt);
    this.friendPets(dt);
    this.ranchStep(s, dt);
    // ガチャの 武器: 手の まわりに 火の粉・闇の つぶ(特別な 武器の しるし)
    const gw = s.gear.weapon?.name ?? '';
    if (s.weapons && isGachaWeapon(gw)) {
      this.emberT -= dt;
      if (this.emberT <= 0) {
        this.emberT = 0.07;
        const col = WEAPON_STYLE[gw]?.color ?? 0xffffff;
        for (const pos of this.rig.handPositions(isGlove(gw))) {
          const j = () => (Math.random() - 0.5) * 0.35;
          this.fxBill('spark', col, pos.x + j(), pos.y + j() + 0.15, pos.z + j(), 0.35 + Math.random() * 0.25, 0.35, 0.4);
        }
      }
    }
    // 落ちている 物: くるくる・ふわふわ
    for (const o of this.drops.values()) {
      o.rotation.y += dt * 2;
      o.position.y = 0.45 + Math.sin(now * 3 + o.id) * 0.08;
      const au = o.userData.aura as { mat: THREE.MeshBasicMaterial; base: number } | undefined;
      if (au) au.mat.opacity = au.base * (0.75 + 0.25 * Math.sin(now * 2.5 + o.id));
    }
    // 装備の 3D(2026-11-26 企画者「装備したら 見た目 変えたい」)
    const gearLook: Partial<Record<'head' | 'armor' | 'charm', [number, number]>> = {};
    for (const k of ['head', 'armor', 'charm'] as const) {
      const g = s.gear[k];
      // 2026-12-01 企画者「お守りは 表示 しないで いい」・3D の ある 頭は 仮の かぶとを 出さない(重なる)
      if (s.weapons && k === 'charm') continue;
      if (k === 'head' && g?.name && HEAD_MODEL[g.name]) continue;
      if (k === 'armor' && g?.name && BODY_MODEL[g.name]) continue;
      if (g) gearLook[k] = [RANK_HEX[g.rank], RANKS.indexOf(g.rank)];
    }
    this.rig.setGear(gearLook);
    this.rig.jabThrust = !!(s.weapons && WEAPON_STYLE[s.gear.weapon?.name ?? '']?.thrust);
    this.fistK = s.heavyFist ? 1.5 : 1;
    this.rig.jabBow = s.jab === 'arrow';
    this.rig.jabMagic = s.jab === 'magic' || s.jab === 'holy' || s.jab === 'necro';
    // 武器(擬人化RPG): 装備している 武器を 手に 持つ(3D の ある 武器だけ)
    const wName = s.gear.weapon?.name ?? '';
    if (wName !== this.weaponName && this.ready) {
      this.weaponName = wName;
      // 全部の 武器を 持てる キャラ(クラウニー): グローブの 時だけ こぶしの 見た目
      if (s.anyWeapon) this.fist = isGlove(wName);
      // 拳闘士は 両手に グローブ(仮の 形)
      // 2026-12-01 企画者「グローブ 少し 小さく」1.5 → 1.25
      this.rig.gloveScale = s.heavyFist ? 1.25 : 1;
      const gName = s.weapons && isGlove(wName) ? wName : '';
      this.rig.setGloves(gName);
      // グローブの 3D(企画者の Tripo)が あれば 両手に
      if (GLOVE_MODEL[gName]) this.loadGear(GLOVE_MODEL[gName], () => this.weaponName === wName, (o) => this.rig.setGloves(gName, o));
      // 3D が まだ ない 剣は ストリートソードの 形で 代わりに 持つ【仮】(トリポで 作るまで)
      const file = WEAPON_MODEL[wName] ?? (WEAPON_LIST.剣士.includes(wName) || GACHA_WEAPONS.剣士.includes(wName) ? WEAPON_MODEL.ストリートソード : undefined);
      if (file) this.loadWeapon(file, wName);
      else this.rig.setWeapon(null);
    }
    // 体の 装備(3D が ある 物だけ 着る)
    const bName = s.gear.armor?.name ?? '';
    if (bName !== this.bodyName && this.ready) {
      this.bodyName = bName;
      if (BODY_MODEL[bName]) this.loadGear(BODY_MODEL[bName], () => this.bodyName === bName, (o) => this.rig.setBody(o, !!BODY_BACKFILL[bName]));
      else this.rig.setBody(null);
    }
    // 頭の 装備(3D が ある 物だけ かぶる)
    const hName = s.gear.head?.name ?? '';
    if (hName !== this.headName && this.ready) {
      this.headName = hName;
      if (HEAD_MODEL[hName]) this.loadHead(HEAD_MODEL[hName], hName);
      else this.rig.setHead(null);
    }
    // 装備の ランクの 光(いちばん 高い ランク)
    const best = (['head', 'armor', 'charm'] as const).reduce((r, k) => Math.max(r, s.gear[k] ? RANKS.indexOf(s.gear[k]!.rank) : -1), -1);
    // 2026-12-02 企画者「アジト・装備屋・ダンジョンに 入る 時 一瞬 そのままの 見た目が 出るの 嫌」→ 装備の 3D が そろうまで かくす(4秒で あきらめて 出す)
    if (this.born < 0) this.born = now;
    if (!this.shown) {
      this.shown = (this.ready && this.gearWait === 0) || now - this.born > 4;
      this.rig.root.visible = this.shown;
    }
    this.auraMat.opacity = best < 0 ? 0 : 0.25 + best * 0.1 + Math.sin(now * 4) * 0.08;
    if (best >= 0) this.auraMat.color.setHex(RANK_HEX[RANKS[best]]);
    if (!this.shown) this.auraMat.opacity = 0;
    this.aura.position.set(p.x, 0.06, p.z);
    // 黒い もや(下から ゆっくり 立ちのぼって 消える)
    const mistCol = BODY_MIST[this.bodyName];
    for (let i = 0; i < this.mist.length; i++) {
      const m = this.mist[i];
      m.visible = mistCol !== undefined && this.rig.root.visible;
      if (!m.visible) continue;
      const t = (now * 0.45 + i / this.mist.length) % 1;
      const a = i * 2.39996 + now * 0.4;
      const r = 0.45 + t * 0.2;
      m.position.set(p.x + Math.cos(a) * r, 0.05 + t * 1.2, p.z + Math.sin(a) * r);
      m.scale.setScalar(0.45 + t * 0.5);
      const mat = m.material as THREE.SpriteMaterial;
      mat.color.setHex(mistCol!);
      mat.opacity = 0.9 * Math.sin(Math.PI * t);
    }
    this.aura.scale.setScalar(1 + best * 0.12);
    // ボスが 呼んだ 敵
    while (this.mobs.length < s.mobs.length) {
      const m = s.mobs[this.mobs.length];
      const v = new MobView(this.grad, this.mobArt(m.mobKind), m.mobKind);
      if (m.rare) v.setTint(rareTint(m.mobKind));
      this.mobs.push(v);
      this.scene.add(v.root);
      this.bossModel(m, v);
    }
    // 2026-12-16 企画者「ボス 倒れてから 変身しない」→ 敵の 種類が かわったら(魔王の 変身)見た目を 作り なおす
    s.mobs.forEach((m, i) => {
      if (this.mobKinds[i] !== m.mobKind) {
        const had = this.mobKinds[i] !== undefined;
        this.mobKinds[i] = m.mobKind;
        if (had) {
          this.scene.remove(this.mobs[i].root);
          const v = new MobView(this.grad, this.mobArt(m.mobKind), m.mobKind);
          this.mobs[i] = v;
          this.scene.add(v.root);
          const old = this.bossRigs.get(m.id);
          if (old) {
            this.scene.remove(old.rig.root);
            this.bossRigs.delete(m.id);
          }
          this.bossModel(m, v);
        }
      }
      this.mobs[i].update(m, dt, this.camera, now);
    });
    // レアモンスター: ときどき きらきら
    for (const m of s.mobs) if (m.rage && m.act !== 'dead' && Math.random() < 0.3) this.fxBill('spark', 0xff4a2a, m.x + (Math.random() - 0.5) * 2.4, 0.3 + Math.random() * 3.5, m.z + (Math.random() - 0.5) * 2.4, 0.5, 0.6, 0.35);
    for (const m of s.mobs) if (m.rare && m.act !== 'dead' && Math.random() < 0.15) this.fxBill('spark', 0xfff0a0, m.x + (Math.random() - 0.5) * 1.0, 0.3 + Math.random() * 1.6, m.z + (Math.random() - 0.5) * 1.0, 0.35, 0.5, 0.3);
    // 海底の 商人の 露店(2026-12-04 企画者の 絵。カメラの ほうを 向く 板)
    if (s.stall && !this.stallObj) {
      const g = new THREE.Group();
      const tex = new THREE.TextureLoader().load(assetUrl('assets/adventure/w3_stall.webp'));
      tex.colorSpace = THREE.SRGBColorSpace;
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, alphaTest: 0.05 }));
      sp.center.set(0.5, 0.06);
      sp.scale.set(3.4, 3.4, 1);
      g.add(sp);
      g.position.set(s.stall.x, 0, s.stall.z);
      this.scene.add(g);
      this.stallObj = g;
    }
    if (this.stallObj && Math.random() < 0.04) this.fxBill('spark', 0xa0f0ff, this.stallObj.position.x + (Math.random() - 0.5) * 2, 0.5 + Math.random() * 2, this.stallObj.position.z, 0.3, 0.8, 0.4);
    // 投げた リンクベリー(2026-12-04。絵が 来るまで 紫の 実)
    const liveLu = new Set<number>();
    for (const lu of s.lures ?? []) {
      liveLu.add(lu.id);
      let o = this.lureObjs.get(lu.id);
      if (!o) {
        // 2026-12-04 企画者の リンクベリーの 絵
        let tex = this.propTex.get('item_link');
        if (!tex) {
          tex = new THREE.TextureLoader().load(assetUrl('assets/adventure/item_link.webp'));
          tex.colorSpace = THREE.SRGBColorSpace;
          this.propTex.set('item_link', tex);
        }
        o = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
        o.scale.set(0.8, 0.8, 1);
        this.scene.add(o);
        this.lureObjs.set(lu.id, o);
      }
      const k = Math.min(1, lu.t / lu.fly);
      o.position.set(lu.sx + (lu.x - lu.sx) * k, 0.25 + Math.sin(Math.PI * k) * 1.6 + (k >= 1 ? Math.abs(Math.sin(now * 4)) * 0.06 : 0), lu.sz + (lu.z - lu.sz) * k);
      // 食べて いる 間は 小さく なる
      o.scale.setScalar(0.8 * (lu.eater != null && lu.eatT > 0 ? Math.max(0.2, 1 - lu.eatT / TAME.eat) : 1));
      if (k >= 1 && Math.random() < 0.06) this.fxBill('spark', 0xc8a0ff, lu.x, 0.4 + Math.random() * 0.5, lu.z, 0.3, 0.5, 0.3);
    }
    for (const [id, o] of this.lureObjs)
      if (!liveLu.has(id)) {
        this.scene.remove(o);
        this.lureObjs.delete(id);
      }
    // 3D の ボスを 動かす(自分の キャラと 同じ 体の 動き)
    for (const [id, b] of this.bossRigs) {
      const m = s.mobs.find((x) => x.id === id);
      if (!m) continue;
      // 2026-12-15 魔王の 変身: 3D を 入れかえる
      const want = BOSS_MODEL[m.mobKind ?? '']?.file;
      if (want && b.kind && want !== b.kind) {
        // 新しい 3D は 敵の 見た目を 作り なおす 時に 読む(下の mobKinds)
        this.scene.remove(b.rig.root);
        this.bossRigs.delete(id);
        continue;
      }
      const f = b.f;
      f.x = m.x;
      f.z = m.z;
      f.y = 0;
      f.vy = 0;
      f.vx = m.vx;
      f.vz = m.vz;
      f.face = m.face;
      f.speed = m.act === 'free' ? Math.hypot(m.x - (b.rig.root.userData.lx ?? m.x), m.z - (b.rig.root.userData.lz ?? m.z)) / Math.max(dt, 1e-3) : 0;
      b.rig.root.userData.lx = m.x;
      b.rig.root.userData.lz = m.z;
      const W = 0.9;
      f.act =
        m.act === 'attack'
          ? { k: 'tech', id: 'punch', t: m.actT, dir: m.face, fired: !!m.struck, hit: false, tx: m.x, tz: m.z, windup: W, n: m.soul ? soulHits(m.soul.f) : m.struck ? 1 : 0, next: W + 0.16 }
          : m.act === 'hurt'
            ? { k: 'hurt', t: m.actT, until: ADV.hurtTime }
            : m.act === 'dead'
              ? { k: 'ko', t: m.actT }
              : { k: 'free' };
      // 2026-12-15 企画者「中ボスは 倒れた やつ 邪魔すぎ だから 消して」→ 鏡の魔女の 分身は 倒れたら すぐ 消える
      if (m.act === 'dead' && (m.actT > 1.6 || m.mobKind === 'kagamic')) b.rig.root.visible = false;
      // 2026-12-15 鏡わたり: 消えている 間は 見えない
      else if (m.act !== 'dead') b.rig.root.visible = !m.vanish;
      b.rig.poseOverride = soulPoseOf(m);
      b.rig.bossStance = m.mobKind === 'maou';
      // 変身 前の セリフ: ひざを ついて ふらつく(痛がる 形)
      if (m.talk !== undefined) f.act = { k: 'hurt', t: 0.12, until: ADV.hurtTime };
      b.rig.update(f, dt);
      // 跳びかかり: 空中の 高さ
      if (m.airY) b.rig.root.position.y += m.airY;
      if (b.wings) this.eagleMotion(b, m, dt);
      // 回転 切り・しっぽ 回転: 体ごと 1回転(当たった 瞬間から 0.4秒)
      const po = b.rig.poseOverride;
      if (po?.kind === 'heavy' && m.act === 'attack' && m.struck) {
        const k = Math.min(1, Math.max(0, (m.actT - 0.9) / 0.4));
        b.rig.root.rotation.y -= Math.PI * 2 * (1 - (1 - k) * (1 - k));
      }
    }
    // ワープ: ボスを たおすまで 暗い
    this.warpRing.visible = this.exit.visible = s.exitOpen;
    // 出口(ワープ)
    this.exitMat.color.setHex(0xb07aff);
    this.exitMat.opacity = 0.45 + Math.sin(now * 5) * 0.2;
    // 絵の ワープは ゆっくり 回る・少し 光る
    this.warpRing.rotation.z = now * (this.warpRing.userData.art ? 0.4 : 1.5);
    this.warpRing.scale.setScalar(1 + Math.sin(now * 3) * (this.warpRing.userData.art ? 0.03 : 0.08));
    // 鐘(鳴らすと 金から 緑・ゆれる)・元栓(しめると まわって 緑)・水の かべ(ゆれる)
    for (const o of this.bellObjs) {
      if (o.g.userData.art) {
        o.mat.color.setHex(o.b.rung ? 0xb0ffb8 : 0xffffff);
        o.mat.emissive.setHex(o.b.rung ? 0x1a6a2a : 0x000000);
      } else {
        o.mat.color.setHex(o.b.rung ? 0x6aff8a : 0xffc83a);
        o.mat.emissive.setHex(o.b.rung ? 0x2a8a4a : 0x6a4a00);
      }
      const bell = o.g.userData.bell as THREE.Object3D;
      bell.rotation.z = o.b.rung ? Math.sin(now * 7) * (o.g.userData.art ? 0.05 : 0.18) : Math.sin(now * 2) * (o.g.userData.art ? 0.01 : 0.05);
    }
    for (const o of this.valveObjs) {
      if (o.g.userData.art) {
        // しめると 緑っぽく
        o.mat.color.setHex(o.v.on ? 0xffffff : 0x9aff9a);
        continue;
      }
      o.mat.color.setHex(o.v.on ? 0xd83a3a : 0x5ad05a);
      if (!o.v.on) o.wheel.rotation.z += dt * 2 * Math.max(0, o.wheel.rotation.z < Math.PI * 4 ? 1 : 0);
    }
    for (const d of this.doorObjs) if (d.userData.water) (d.userData.water as THREE.Mesh[]).forEach((m, k) => (m.position.y = 0.9 + Math.sin(now * 6 + k) * 0.08));
    // しかけ
    s.puzzles.forEach((z, i) => {
      const b = this.boxObjs[i];
      if (b && z.box) b.position.set(z.box.x, 0, z.box.z);
      const k = this.keyObjs[i];
      if (k && z.key) {
        k.visible = !z.key.taken;
        k.rotation.y = now * 2;
        k.position.y = 0.9 + Math.sin(now * 3) * 0.12;
      }
      const pl = this.plateObjs[i];
      if (pl && z.plate) {
        const mt = pl.material as THREE.MeshLambertMaterial;
        if (mt.map) {
          const want = this.gimTex(z.plate.pressed ? 'switch_on' : 'switch');
          if (want && mt.map !== want) mt.map = want;
        } else mt.emissive.setHex(z.plate.pressed ? 0x5aff8a : z.kind === 'box' ? 0xff9a2a : 0x4aa8ff);
      }
    });
    // 弾(属性の 色の 光の 玉)
    const live = new Set<number>();
    for (const sh of s.shots) {
      live.add(sh.id);
      let o = this.shotObjs.get(sh.id);
      if (!o) {
        const c = EL_HEX[sh.tech.element] ?? 0xffffff;
        // 属性に あった 絵(炎 = 火の玉・水 = しずく・雷 = いなずま・自然 = 葉・光 = 星・闇 = 闇の 玉・無 = 気の 弾)。うしろに うすい 光
        const g = new THREE.Group();
        if (sh.art === 'lightwolf') {
          // 光狼のキバ: 光の 狼の 頭(耳 2つ・鼻先)の 形の 大きな 光の 矢。まわりに 雷の 光・うしろに 光の すじ
          const add = THREE.AdditiveBlending;
          const wolf = new THREE.Group();
          const lm = new THREE.MeshBasicMaterial({ color: 0xd8f6ff, transparent: true, opacity: 0.9, depthWrite: false, blending: add });
          const head = new THREE.Mesh(new THREE.SphereGeometry(0.45, 16, 12), lm);
          head.scale.set(1.3, 0.8, 0.9);
          const snout = new THREE.Mesh(new THREE.SphereGeometry(0.25, 12, 10), lm);
          snout.scale.set(1.6, 0.6, 0.7);
          snout.position.x = 0.55;
          wolf.add(head, snout);
          for (const sd of [-1, 1]) {
            const ear = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.4, 8), lm);
            ear.position.set(-0.15, 0.38, sd * 0.22);
            ear.rotation.z = 0.35;
            wolf.add(ear);
          }
          wolf.rotation.y = -Math.atan2(sh.vz, sh.vx);
          wolf.userData.wolf = true;
          const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: lightTexture('burst'), color: 0x8ad8ff, transparent: true, opacity: 0.85, depthWrite: false, depthTest: false, blending: add }));
          glow.scale.setScalar(3.2);
          const trail = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 1.2).translate(-2.0, 0, 0), new THREE.MeshBasicMaterial({ map: glowTexture(), color: 0xbfefff, transparent: true, opacity: 0.6, depthWrite: false, depthTest: false, blending: add, side: THREE.DoubleSide }));
          trail.rotation.set(-Math.PI / 2, 0, -Math.atan2(sh.vz, sh.vx));
          trail.userData.trail = true;
          g.add(glow, trail, wolf);
          this.scene.add(g);
          this.shotObjs.set(sh.id, g);
          o = g;
          o.position.set(sh.x, 1.0, sh.z);
          continue;
        }
        if (sh.art === 'gritfist') {
          // 巨拳三連弾: でかい 拳(グローブ・指の 関節・親指・手首の ふち)が 前を 向いて 飛ぶ。まわりに オレンジの 気・うしろに 光の すじ
          const add = THREE.AdditiveBlending;
          const fist = new THREE.Group();
          const glove = new THREE.MeshStandardMaterial({ color: 0xc8642a, emissive: 0xff6a1a, emissiveIntensity: 0.55, roughness: 0.45, metalness: 0.2 });
          const ball = new THREE.Mesh(new THREE.SphereGeometry(0.55, 18, 14), glove);
          ball.scale.set(1.1, 0.95, 1);
          fist.add(ball);
          for (let i = 0; i < 4; i++) {
            const k = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), glove);
            k.position.set(0.5, 0.12, (i - 1.5) * 0.24);
            fist.add(k);
          }
          const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.25, 4, 8), glove);
          thumb.rotation.z = Math.PI / 2;
          thumb.position.set(0.32, -0.28, 0.25);
          fist.add(thumb);
          const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.1, 8, 18), new THREE.MeshStandardMaterial({ color: 0x2a1a14, roughness: 0.7 }));
          cuff.rotation.y = Math.PI / 2;
          cuff.position.x = -0.45;
          fist.add(cuff);
          fist.rotation.y = -Math.atan2(sh.vz, sh.vx);
          fist.scale.setScalar(1.6);
          fist.userData.fist = true;
          const aura = new THREE.Sprite(new THREE.SpriteMaterial({ map: lightTexture('burst'), color: 0xff8a2a, transparent: true, opacity: 0.8, depthWrite: false, depthTest: false, blending: add }));
          aura.scale.setScalar(3.8);
          const trail = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.6).translate(-2.0, 0, 0), new THREE.MeshBasicMaterial({ map: glowTexture(), color: 0xffb060, transparent: true, opacity: 0.55, depthWrite: false, depthTest: false, blending: add, side: THREE.DoubleSide }));
          trail.rotation.set(-Math.PI / 2, 0, -Math.atan2(sh.vz, sh.vx));
          g.add(aura, trail, fist);
          this.scene.add(g);
          this.shotObjs.set(sh.id, g);
          o = g;
          o.position.set(sh.x, 1.0, sh.z);
          continue;
        }
        if (sh.art === 'fireball') {
          // 爆炎ブレスの 大きな 火の玉: 赤い 外炎・オレンジ・白い 芯・まわりで ゆれる 炎
          const add = THREE.AdditiveBlending;
          const outer = new THREE.Sprite(new THREE.SpriteMaterial({ map: lightTexture('burst'), color: 0xff3a0a, transparent: true, depthWrite: false, depthTest: false, blending: add }));
          outer.scale.setScalar(3.0);
          const mid = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xff7a1a, transparent: true, depthWrite: false, depthTest: false, blending: add }));
          mid.scale.setScalar(2.0);
          const core = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xfff0b0, transparent: true, depthWrite: false, depthTest: false, blending: add }));
          core.scale.setScalar(1.0);
          g.add(outer, mid, core);
          for (let i = 0; i < 6; i++) {
            const fl = new THREE.Sprite(new THREE.SpriteMaterial({ map: lightTexture('flame'), color: i % 2 ? 0xff5a1a : 0xffa03a, transparent: true, depthWrite: false, depthTest: false, blending: add }));
            fl.userData.fire = i;
            g.add(fl);
          }
          this.scene.add(g);
          this.shotObjs.set(sh.id, g);
          o = g;
          o.position.set(sh.x, 1.0, sh.z);
          continue;
        }
        if (sh.art === 'firewave') {
          // 王者の爪の 炎の 斬撃: 巨大な 三日月(赤 → オレンジ → 白い 芯)・まわりの 光
          const dir = Math.atan2(sh.vz, sh.vx);
          for (const [col, rr, wd] of [[0xff2a0a, 3.2, 1.9], [0xff7a1a, 3.0, 1.2], [0xffe08a, 2.9, 0.55], [0xffffff, 2.85, 0.22]] as const) {
            const mat = new THREE.MeshBasicMaterial({ map: slashTexture(), color: col, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
            mat.color.multiplyScalar(1.5);
            const m = new THREE.Mesh(crescentGeometry(rr, wd, 2.4), mat);
            m.rotation.set(-Math.PI / 2, 0, -dir);
            m.position.x = -Math.cos(dir) * rr * 0.6;
            m.position.z = -Math.sin(dir) * rr * 0.6;
            g.add(m);
          }
          const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xff5a1a, transparent: true, opacity: 0.55, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending }));
          glow.scale.setScalar(5);
          g.add(glow);
          g.userData.wave = true;
          this.scene.add(g);
          this.shotObjs.set(sh.id, g);
          o = g;
          o.position.set(sh.x, 0.5, sh.z);
          continue;
        }
        if (sh.art === 'bat') {
          // 影の コウモリ(ネクロマンサーの 上位の 杖): 黒い 体・はばたく つばさ・光る 目・うしろに 紫(炎は 赤)の 光
          const fire = sh.tech.element === '炎';
          const col = sh.color ?? (fire ? 0xff5a1a : 0xa04aff);
          const dark = new THREE.MeshBasicMaterial({ color: fire ? 0x2a0a04 : 0x10061c, side: THREE.DoubleSide });
          const bat = new THREE.Group();
          bat.add(new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), dark));
          const head = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), dark);
          head.position.set(0.16, 0.04, 0);
          bat.add(head);
          for (const sd of [-1, 1]) {
            const ear = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.1, 6), dark);
            ear.position.set(0.17, 0.14, sd * 0.05);
            bat.add(ear);
            const sh2 = new THREE.Shape();
            sh2.moveTo(0.08, 0);
            sh2.lineTo(0.2, 0.45);
            sh2.lineTo(0.05, 0.85);
            sh2.quadraticCurveTo(-0.04, 0.68, -0.16, 0.72);
            sh2.quadraticCurveTo(-0.16, 0.5, -0.3, 0.46);
            sh2.quadraticCurveTo(-0.2, 0.26, -0.26, 0.12);
            sh2.quadraticCurveTo(-0.12, 0.08, -0.12, 0);
            sh2.lineTo(0.08, 0);
            const wing = new THREE.Group();
            const wm = new THREE.Mesh(new THREE.ShapeGeometry(sh2, 8), dark);
            wm.rotation.x = (sd * Math.PI) / 2;
            wing.add(wm);
            wing.userData.wing = sd;
            bat.add(wing);
          }
          const eye = new THREE.Sprite(new THREE.SpriteMaterial({ map: shadowEyeTexture(), color: fire ? 0xffd040 : 0xff2a6a, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending }));
          eye.scale.set(0.3, 0.15, 1);
          eye.position.set(0.24, 0.08, 0);
          bat.add(eye);
          bat.scale.setScalar(1.9);
          bat.userData.bat = true;
          const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: col, transparent: true, opacity: 0.4, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending }));
          glow.scale.setScalar(1.9);
          g.add(glow, bat);
          this.scene.add(g);
          this.shotObjs.set(sh.id, g);
          o = g;
          o.position.set(sh.x, 1.2, sh.z);
          continue;
        }
        if (sh.art === 'dragonfire') {
          // 影の ドラゴンの 炎の 玉: オレンジの 芯 + 紫の 外炎 + うしろに 火の 尾
          const outer = new THREE.Sprite(new THREE.SpriteMaterial({ map: lightTexture('burst'), color: 0xa03aff, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending }));
          outer.scale.setScalar(1.7);
          const fire = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xff7a1a, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending }));
          fire.scale.setScalar(1.0);
          const core = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xfff0c0, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending }));
          core.scale.setScalar(0.45);
          const trail = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.7).translate(-0.8, 0, 0), new THREE.MeshBasicMaterial({ map: glowTexture(), color: 0xff5a1a, transparent: true, opacity: 0.55, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
          trail.rotation.x = -Math.PI / 2;
          const tg = new THREE.Group();
          tg.add(trail);
          tg.rotation.y = -Math.atan2(sh.vz, sh.vx);
          g.add(outer, fire, core, tg);
          this.scene.add(g);
          this.shotObjs.set(sh.id, g);
          o = g;
          o.position.set(sh.x, 1.3, sh.z);
          continue;
        }
        if (sh.art === 'orb' || sh.art === 'orbbig') {
          // 魔法の 玉(光): 色の 光の 玉 + 白い 芯 + まわる 輪(2026-11-29 KLAK)
          const big = sh.art === 'orbbig';
          const col = sh.color ?? (sh.tech.element === '無' ? 0xc8e0ff : c);
          const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: lightTexture('burst'), color: col, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending }));
          glow.scale.setScalar(big ? 2.2 : 1.3);
          const core = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xffffff, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending }));
          core.scale.setScalar(big ? 0.9 : 0.55);
          const ring = new THREE.Mesh(new THREE.RingGeometry(big ? 0.55 : 0.35, big ? 0.68 : 0.44, 24), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.8, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
          ring.userData.spin = true;
          g.add(glow, core, ring);
          this.scene.add(g);
          this.shotObjs.set(sh.id, g);
          o = g;
          o.position.set(sh.x, 0.9, sh.z);
          continue;
        }
        if (sh.art === 'arrow' || sh.art === 'arrowbig' || sh.art === 'arrowsnake') {
          // 弓矢の 矢(2026-11-29 企画者「矢印 みたいな 感じの ちゃんと 矢に」): 矢じり(三角)・柄・羽(うしろの 三角 2枚)。うしろに うすい 光
          const huge = sh.art === 'arrowsnake';
          const big = sh.art === 'arrowbig' || huge;
          const col = sh.tech.element === '無' ? 0xfff2d0 : c;
          const k = huge ? 3.2 : big ? 1.8 : 1;
          g.add(arrowMesh(1.5 * k, 0.09 * k, col));
          const trail = new THREE.Mesh(new THREE.PlaneGeometry(1.6 * k, 0.5 * k).translate(-1.6 * k, 0, 0), new THREE.MeshBasicMaterial({ map: glowTexture(), color: col, transparent: true, opacity: 0.45, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
          trail.rotation.x = -Math.PI / 2;
          g.add(trail);
          const tip = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: col, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending }));
          tip.scale.setScalar(huge ? 1.8 : big ? 1.0 : 0.45);
          g.add(tip);
          g.rotation.y = -Math.atan2(sh.vz, sh.vx);
          this.scene.add(g);
          this.shotObjs.set(sh.id, g);
          o = g;
          o.position.set(sh.x, 0.9, sh.z);
          continue;
        }
        if (sh.art === 'fist' || sh.art === 'fistbig') {
          // 拳の 気弾(光): オレンジの 光の 玉 + 白い 芯 + 前に 輪
          const big = sh.art === 'fistbig';
          const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: lightTexture('burst'), color: big ? 0xff6a1a : 0xffa040, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending }));
          glow.scale.setScalar(big ? 3.2 : 1.4);
          const core = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xffffff, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending }));
          core.scale.setScalar(big ? 1.4 : 0.6);
          g.add(glow, core);
          if (big) {
            const ring = new THREE.Mesh(new THREE.PlaneGeometry(3, 3), new THREE.MeshBasicMaterial({ map: lightTexture('ring'), color: 0xffb060, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
            ring.rotation.set(0, -Math.atan2(sh.vz, sh.vx) + Math.PI / 2, 0);
            g.add(ring);
          }
          this.scene.add(g);
          this.shotObjs.set(sh.id, g);
          o = g;
          o.position.set(sh.x, 0.8, sh.z);
          continue;
        }
        if (sh.art || (this.pixelOpt && !this.fist)) {
          // 剣士の 飛ぶ 斬撃は 光(2026-11-28 企画者「斬撃 飛んでくの 良いけど、絵は やめよう。光の が 良い」):
          // 先が 細い 三日月の 光を 床と 平らに、進む 向きへ ふくらませる。白い 芯 + 雷の 色
          const big = sh.art === 'big' ? 2.6 : sh.art === 'small' ? 0.9 : 1.4;
          const dir = Math.atan2(sh.vz, sh.vx);
          for (const [col, rr, wd, op] of [[c, big, big * 0.55, 1], [0xffffff, big * 0.98, big * 0.2, 1]] as const) {
            const mat = new THREE.MeshBasicMaterial({ map: slashTexture(), color: col, transparent: true, opacity: op, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
            mat.color.multiplyScalar(1.6);
            const m = new THREE.Mesh(crescentGeometry(rr, wd, 2.2), mat);
            m.rotation.set(-Math.PI / 2, 0, -dir);
            m.position.x = -Math.cos(dir) * rr * 0.6;
            m.position.z = -Math.sin(dir) * rr * 0.6;
            g.add(m);
          }
          const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: c, transparent: true, opacity: 0.45, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending }));
          glow.scale.setScalar(big * 1.6);
          g.add(glow);
          this.scene.add(g);
          this.shotObjs.set(sh.id, g);
          o = g;
          o.position.set(sh.x, 0.5, sh.z);
          continue;
        }
        const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: c, transparent: true, opacity: 0.5, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending }));
        glow.scale.setScalar(sh.r * 3.5);
        const enm = sh.art || (this.pixelOpt && !this.fist) ? 'none' : SHOT_EL[sh.tech.element] ?? 'none';
        // 2026-11-27 企画者の 絵(design/adventure/shots)。なければ プログラムの 絵
        const core = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.shotArt(enm) ?? shotTexture(enm), transparent: true, depthWrite: false, depthTest: false }));
        const sz = sh.art === 'big' ? 3.2 : sh.art === 'small' ? 1.1 : Math.max(0.9, sh.r * 3.4);
        core.scale.set(sz * 2, sz, 1);
        core.material.rotation = Math.atan2(-sh.vz * 0.71, sh.vx);
        g.add(glow, core);
        this.scene.add(g);
        this.shotObjs.set(sh.id, g);
        o = g;
      }
      o.position.set(sh.x, o.position.y === 0.5 ? 0.5 : 0.8, sh.z);
      // 魔法の 玉の 輪は まわる
      if (sh.art === 'orb' || sh.art === 'orbbig') for (const ch of o.children) if (ch.userData.spin) ch.rotation.set(now * 3, now * 4, 0);
      // 光狼のキバ: 追いかけて 向きが 変わる・まわりに 雷の 火花
      if (sh.art === 'lightwolf') {
        o.position.y = 1.0;
        const d = Math.atan2(sh.vz, sh.vx);
        for (const ch of o.children) {
          if (ch.userData.wolf) ch.rotation.y = -d;
          if (ch.userData.trail) ch.rotation.set(-Math.PI / 2, 0, -d);
        }
        if (Math.random() < 0.5) this.zap(sh.x, sh.z, sh.x + (Math.random() - 0.5) * 2.4, sh.z + (Math.random() - 0.5) * 2.4, 0x9ae8ff, 0.12);
      }
      // 巨拳三連弾: 拳が 少し ゆれ ながら 進み、うしろに 気の けむり
      if (sh.art === 'gritfist') {
        o.position.y = 1.0;
        for (const ch of o.children) if (ch.userData.fist) ch.rotation.x = Math.sin(now * 20 + sh.id) * 0.12;
        if (Math.random() < 0.6) this.fxBill('smoke', 0xffb070, sh.x - Math.cos(Math.atan2(sh.vz, sh.vx)) * 0.9, 0.9, sh.z - Math.sin(Math.atan2(sh.vz, sh.vx)) * 0.9, 1.2, 0.3, 0.4);
      }
      // 爆炎ブレス: 炎が まわりで ゆれ、うしろに 火の 粉と 炎の 尾
      if (sh.art === 'fireball') {
        o.position.y = 1.0;
        for (const ch of o.children)
          if (ch.userData.fire != null) {
            const a = now * 7 + ch.userData.fire * 1.05;
            (ch as THREE.Sprite).position.set(Math.cos(a) * 0.5, Math.sin(a * 1.3) * 0.35 + 0.1, Math.sin(a) * 0.5);
            ch.scale.set(0.9, 1.4 + Math.sin(a * 2) * 0.3, 1);
          }
        const bd = Math.atan2(sh.vz, sh.vx) + Math.PI;
        this.fxBill('flame', Math.random() < 0.5 ? 0xff4a1a : 0xff9a2a, sh.x + Math.cos(bd) * 0.6, 1.0, sh.z + Math.sin(bd) * 0.6, 1.3, 0.3, 0.3, 0, 0.7);
        if (Math.random() < 0.6) this.fxBill('spark', 0xffc060, sh.x + Math.cos(bd) * 0.9 + (Math.random() - 0.5) * 0.6, 0.8 + Math.random() * 0.6, sh.z + Math.sin(bd) * 0.9 + (Math.random() - 0.5) * 0.6, 0.5, 0.35, 0.3);
      }
      // 王者の爪: 斬撃の 通った あとに 炎が 立つ・火の 粉
      if (sh.art === 'firewave') {
        o.position.y = 0.5;
        const dir = Math.atan2(sh.vz, sh.vx);
        for (let i = 0; i < 2; i++) {
          const side = (Math.random() - 0.5) * 2.6;
          const px = sh.x - Math.cos(dir) * 0.6 - Math.sin(dir) * side;
          const pz = sh.z - Math.sin(dir) * 0.6 + Math.cos(dir) * side;
          this.fxBill('flame', Math.random() < 0.5 ? 0xff3a0a : 0xff8a1a, px, 0.6, pz, 1.4 + Math.random() * 0.6, 0.35, 0.3, 0, 0.6);
        }
        if (Math.random() < 0.7) this.fxBill('spark', 0xffe08a, sh.x + (Math.random() - 0.5) * 2, 0.6 + Math.random(), sh.z + (Math.random() - 0.5) * 2, 0.5, 0.3, 0.3);
      }
      // 影の コウモリ: 進む 向きを 向いて はばたく・少し 上下に ゆれる
      if (sh.art === 'bat')
        for (const ch of o.children)
          if (ch.userData.bat) {
            ch.rotation.y = -Math.atan2(sh.vz, sh.vx);
            ch.position.y = Math.sin(now * 14 + sh.id) * 0.12;
            for (const w of ch.children) if (w.userData.wing) w.rotation.x = w.userData.wing * (0.15 + Math.sin(now * 22 + sh.id) * 0.5);
            if (Math.random() < 0.3) this.fxBill('smoke', sh.tech.element === '炎' ? 0x8a2a0a : 0x3a1060, sh.x, 1.2, sh.z, 0.6, 0.35, 0.4);
          }
      // 矢は 進む 向きを 向く(くねる 矢も)
      if (sh.art === 'arrow' || sh.art === 'arrowbig' || sh.art === 'arrowsnake') o.rotation.y = -Math.atan2(sh.vz, sh.vx);
      // 蛇行黒閃: 通った あとに 闇の けむり
      if (sh.art === 'arrowsnake' && Math.random() < 0.5) this.fxBill('smoke', 0x3a1060, sh.x, 0.8, sh.z, 1.6, 0.4, 0.5);
    }
    for (const [id, o] of this.shotObjs)
      if (!live.has(id)) {
        this.scene.remove(o);
        this.shotObjs.delete(id);
        this.burst(o.position.x, o.position.z, 0xffd080, 5);
      }
    // 敵の 弾(羽: 白・エネルギー弾: 水色・糸: 白い 大きめ)
    const liveM = new Set<number>();
    for (const sh of s.mobShots) {
      liveM.add(sh.id);
      let o = this.mobShotObjs.get(sh.id);
      if (!o) {
        const c = sh.kind === 'ghost' ? 0x6ae8ff : sh.slow ? 0xf0f0ff : sh.kind === 'slime' ? 0xb05aff : sh.kind === 'shroom' ? 0xff5ab0 : sh.kind === 'skele' ? 0xf0e8d0 : sh.kind === 'troll' ? 0x9a8a70 : sh.kind === 'kingslime' ? 0x9aff5a : 0xd8d0ff;
        void c;
        // 2026-12-02 ワールド2: 水の 玉(DUCKY・噴水の王)は 青い 光・花びらの 竜巻(大ボス)・花の 魔法(PIXIE)【仮】
        const W2: Partial<Record<string, number>> = { raiwashi: 0xffe24a, rappa: 0xffe07a, ryuo: 0x3ad8ff, ducky: 0x5ab8ff, fountking: 0x5ab8ff, titan: 0xff8ad0, pixie: 0xff9ae0, bubble: 0xbfe8ff, beez: 0xffd23a };
        if (sh.kind === 'titan') {
          // 2026-12-02 企画者「花びらの 竜巻 エフェクトが 変」→ 光の 輪を 重ねた 竜巻(上ほど 広い)と まわりを 回る 花びら
          const g = new THREE.Group();
          for (let k = 0; k < 6; k++) {
            const rr = 0.35 + k * 0.17;
            const ring = new THREE.Mesh(new THREE.TorusGeometry(rr, 0.07, 6, 24, Math.PI * 1.5), new THREE.MeshBasicMaterial({ color: k % 2 ? 0xffc0e8 : 0xffffff, transparent: true, opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending }));
            ring.rotation.x = -Math.PI / 2;
            ring.position.y = -0.7 + k * 0.42;
            ring.userData.spd = 6 + k;
            g.add(ring);
          }
          for (let k = 0; k < 10; k++) {
            const pt = new THREE.Mesh(new THREE.CircleGeometry(0.14, 5), new THREE.MeshBasicMaterial({ color: k % 3 ? 0xff8ad0 : 0xffe0f0, side: THREE.DoubleSide, transparent: true, depthWrite: false }));
            pt.userData.ph = k;
            g.add(pt);
          }
          g.userData.tornado = true;
          this.scene.add(g);
          this.mobShotObjs.set(sh.id, g);
          o = g;
        } else if (W2[sh.kind] !== undefined) {
          const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: W2[sh.kind], transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending }));
          const sz = Math.max(0.9, sh.r * 3.2);
          sp.scale.set(sz, sz, 1);
          this.scene.add(sp);
          this.mobShotObjs.set(sh.id, sp);
          o = sp;
        }
      }
      if (!o) {
        const nm = sh.slow ? 'web' : sh.kind === 'pige' ? 'feather' : MOB_SHOT[sh.kind] ?? 'goo';
        // 2026-11-27 企画者の 絵(design/adventure/shots)。なければ プログラムで 描いた 絵
        const art = this.shotArt(nm);
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: art ?? (nm === 'feather' ? featherTexture() : shotTexture(nm)), transparent: true, depthWrite: false, depthTest: false }));
        // 進む 向きに 先を 向ける(画面の 上下は 奥行きが 少し ちぢむ)
        sp.material.rotation = Math.atan2(-sh.vz * 0.71, sh.vx);
        const sz = nm === 'feather' ? 0.75 : Math.max(0.85, sh.r * 3.4);
        sp.scale.set(sz * 2.2, sz, 1);
        this.scene.add(sp);
        this.mobShotObjs.set(sh.id, sp);
        o = sp;
      }
      // 2026-12-02 企画者「敵の 魔法は 味方と 敵の 攻撃 わかりやすい ように 紫の モヤ。邪魔に ならない ように」
      if (ENEMY_MAGIC.has(sh.kind) && !o.userData.haze) {
        const hz = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0x7a2ad0, transparent: true, opacity: 0.35, depthWrite: false }));
        hz.scale.set(2.2, 2.2, 1);
        hz.position.set(sh.x, 0.85, sh.z);
        this.scene.add(hz);
        o.userData.haze = hz;
      }
      if (o.userData.tornado) {
        const t = performance.now() / 1000;
        for (const c of o.children) {
          if (c.userData.spd) c.rotation.z = t * (c.userData.spd as number);
          else {
            const k = c.userData.ph as number;
            const a = t * 5 + k * 0.63;
            const rr = 0.5 + (k % 4) * 0.25;
            c.position.set(Math.cos(a) * rr, -0.6 + (k % 5) * 0.5 + Math.sin(t * 3 + k) * 0.15, Math.sin(a) * rr);
            c.rotation.set(t * 4 + k, t * 3, 0);
          }
        }
      }
      // 2026-12-02 企画者「どこが 当たるか 分からないから 球の 下に 当たるの 分かる エフェクト」→ ボスの 弾の 下に 当たる 広さの 赤い 輪
      if (BOSS_SHOT.has(sh.kind) && !o.userData.mark) {
        const mk = new THREE.Group();
        const disc = new THREE.Mesh(new THREE.CircleGeometry(sh.r + 0.5, 32), new THREE.MeshBasicMaterial({ color: 0xff3a2a, transparent: true, opacity: 0.22, depthWrite: false }));
        const edge = new THREE.Mesh(new THREE.RingGeometry(sh.r + 0.38, sh.r + 0.5, 40), new THREE.MeshBasicMaterial({ color: 0xff3a2a, transparent: true, opacity: 0.85, depthWrite: false }));
        for (const m of [disc, edge]) m.rotation.x = -Math.PI / 2;
        mk.add(disc, edge);
        this.scene.add(mk);
        o.userData.mark = mk;
      }
      if (o.userData.mark) (o.userData.mark as THREE.Object3D).position.set(sh.x, 0.05, sh.z);
      if (o.userData.haze) (o.userData.haze as THREE.Sprite).position.set(sh.x - sh.vx * 0.04, 0.85, sh.z - sh.vz * 0.04);
      o.position.set(sh.x, 0.9, sh.z);
    }
    for (const [id, o] of this.mobShotObjs)
      if (!liveM.has(id)) {
        this.scene.remove(o);
        if (o.userData.haze) this.scene.remove(o.userData.haze as THREE.Object3D);
        if (o.userData.mark) this.scene.remove(o.userData.mark as THREE.Object3D);
        this.mobShotObjs.delete(id);
      }
    // 敵の 炎の 魔法(PIXIE・2026-12-02 企画者「敵の 魔法は わかりやすく」): 燃える 前は 赤い 輪が 点滅・燃えて いる 間は 炎
    const liveMF = new Set<number>();
    for (const f of s.mobFires ?? []) {
      liveMF.add(f.id);
      let o = this.mobFireObjs.get(f.id);
      if (!o) {
        const g = new THREE.Group();
        const warn = new THREE.Mesh(new THREE.CircleGeometry(f.r, 32), new THREE.MeshBasicMaterial({ color: 0xff2a1a, transparent: true, opacity: 0.3, depthWrite: false }));
        warn.rotation.x = -Math.PI / 2;
        warn.position.y = 0.05;
        const edge = new THREE.Mesh(new THREE.RingGeometry(f.r * 0.9, f.r, 40), new THREE.MeshBasicMaterial({ color: 0xff3a1a, transparent: true, opacity: 0.9, depthWrite: false }));
        edge.rotation.x = -Math.PI / 2;
        edge.position.y = 0.06;
        const fire = new THREE.Group();
        for (let k = 0; k < 7; k++) {
          const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: lightTexture('flame'), color: k % 2 ? 0xffb040 : 0xff5a1a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
          const a = (k / 7) * Math.PI * 2;
          const rr = k === 0 ? 0 : f.r * 0.6;
          sp.position.set(Math.cos(a) * rr, 0.6, Math.sin(a) * rr);
          sp.userData.ph = k;
          fire.add(sp);
        }
        fire.visible = false;
        // 敵の 魔法の しるし: うすい 紫の モヤ
        for (let k = 0; k < 4; k++) {
          const hz = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0x7a2ad0, transparent: true, opacity: 0.22, depthWrite: false }));
          const a = (k / 4) * Math.PI * 2;
          hz.position.set(Math.cos(a) * f.r * 0.8, 0.5, Math.sin(a) * f.r * 0.8);
          hz.scale.setScalar(f.r * 1.1);
          g.add(hz);
        }
        g.add(warn, edge, fire);
        g.position.set(f.x, 0, f.z);
        g.userData = { warn, edge, fire };
        this.scene.add(g);
        this.mobFireObjs.set(f.id, g);
        o = g;
      }
      const lit = s.t >= f.at;
      const { warn, edge, fire } = o.userData as { warn: THREE.Mesh; edge: THREE.Mesh; fire: THREE.Group };
      (warn.material as THREE.MeshBasicMaterial).color.setHex(f.bolt ? 0xffd23a : lit ? 0xff7a1a : 0xff2a1a);
      if (f.bolt) (edge.material as THREE.MeshBasicMaterial).color.setHex(0xffe24a);
      (warn.material as THREE.MeshBasicMaterial).opacity = lit ? 0.35 : 0.15 + 0.25 * (0.5 + 0.5 * Math.sin(now * 18));
      edge.visible = !lit;
      fire.visible = lit && !f.bolt;
      if (lit) for (const sp of fire.children as THREE.Sprite[]) {
        const k = sp.userData.ph as number;
        const h = 1.1 + 0.35 * Math.sin(now * 9 + k);
        sp.scale.set(0.9, h, 1);
        sp.position.y = h * 0.45;
      }
    }
    this.chestStep(s, now);
    for (const [id, o] of this.mobFireObjs) if (!liveMF.has(id)) {
      this.scene.remove(o);
      this.mobFireObjs.delete(id);
    }
    // 場(魔法陣): 回る 輪
    const liveF = new Set<number>();
    for (const f of s.fields) {
      liveF.add(f.id);
      let o = this.fieldObjs.get(f.id);
      if (!o) {
        const c = f.color ?? EL_HEX[f.tech.element] ?? 0xa05aff;
        const g = new THREE.Group();
        const disc = new THREE.Mesh(new THREE.CircleGeometry(f.r, 40), this.glowMat(c, 0.18));
        const ring = new THREE.Mesh(new THREE.RingGeometry(f.r * 0.92, f.r, 40), this.glowMat(c, 0.8));
        const inner = new THREE.Mesh(new THREE.RingGeometry(f.r * 0.45, f.r * 0.5, 6), this.glowMat(c, 0.7));
        for (const m of [disc, ring, inner]) m.rotation.x = -Math.PI / 2;
        g.add(disc, ring, inner);
        if (f.fx === 'thunder') {
          // 雷の 嵐: 地面に 回る 魔法陣(黄)・暗い 地面・空に 黒い 雷雲
          const rune = new THREE.Mesh(new THREE.PlaneGeometry(f.r * 2.2, f.r * 2.2), this.fxMat('circle_atk', 0xffd23a, 0.55));
          rune.rotation.x = -Math.PI / 2;
          rune.position.y = 0.02;
          rune.userData.k = 'rune';
          const shade = new THREE.Mesh(new THREE.CircleGeometry(f.r * 1.05, 40), new THREE.MeshBasicMaterial({ color: 0x000010, transparent: true, opacity: 0.5, depthWrite: false }));
          shade.rotation.x = -Math.PI / 2;
          shade.position.y = -0.01;
          const cloud = new THREE.Group();
          cloud.userData.k = 'cloud';
          for (let i = 0; i < 7; i++) {
            const a = (i / 7) * Math.PI * 2;
            const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0x4a4a68, transparent: true, opacity: 0.5, depthWrite: false }));
            const d = i === 0 ? 0 : f.r * 0.55;
            sp.position.set(Math.cos(a) * d, Math.sin(i * 3.7) * 0.3, Math.sin(a) * d);
            sp.scale.setScalar(f.r * (i === 0 ? 2.0 : 1.5));
            cloud.add(sp);
          }
          // 雲の 中で 光る いなずま
          const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xfff2a0, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
          flash.scale.setScalar(f.r * 2);
          flash.userData.k = 'flash';
          cloud.add(flash);
          cloud.position.y = 6.5;
          g.add(rune, shade, cloud);
        }
        g.position.set(f.x, 0.06, f.z);
        this.scene.add(g);
        this.fieldObjs.set(f.id, g);
        o = g;
      }
      o.children[2].rotation.z = now * 1.5;
      o.children[1].rotation.z = -now * 0.6;
      // サンクチュアリ: 緑の 十字架(回復 する 所)・十字の 上に 緑の 光が 立ちのぼる
      if (f.fx === 'sanct') {
        if (!o.userData.cross) {
          o.userData.cross = true;
          // まるい 場の 輪は 消して 十字 だけ 見せる
          for (const ch of o.children) ch.visible = false;
          const w = f.r * 0.56;
          for (const ang of [0, Math.PI / 2]) {
            const bar = new THREE.Mesh(new THREE.PlaneGeometry(f.r * 2, w), new THREE.MeshBasicMaterial({ color: 0x3aff7a, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
            bar.rotation.set(-Math.PI / 2, 0, ang);
            bar.position.y = 0.03;
            const edge = new THREE.Mesh(new THREE.PlaneGeometry(f.r * 2, w), new THREE.MeshBasicMaterial({ map: glowTexture(), color: 0x9affb0, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
            edge.rotation.set(-Math.PI / 2, 0, ang);
            edge.position.y = 0.04;
            o.add(bar, edge);
          }
        }
        if (Math.random() < 0.6) {
          const along = (Math.random() - 0.5) * 2 * f.r;
          const side = (Math.random() - 0.5) * f.r * 0.5;
          const [dx, dz] = Math.random() < 0.5 ? [along, side] : [side, along];
          this.fxBill('spark', 0x7aff9a, f.x + dx, 0.3 + Math.random() * 1.6, f.z + dz, 0.55, 0.6, 0.3);
        }
      }
      // マグヌス: 聖なる 十字が 地面で 光り、光の つぶが 立ちのぼる
      if (f.fx === 'cross') {
        if (!o.userData.cross) {
          o.userData.cross = true;
          for (const ang of [0, Math.PI / 2]) {
            const bar = new THREE.Mesh(new THREE.PlaneGeometry(f.r * 2, f.r * 0.45), new THREE.MeshBasicMaterial({ map: glowTexture(), color: 0xfff0b0, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
            bar.rotation.set(-Math.PI / 2, 0, ang);
            bar.position.y = 0.03;
            o.add(bar);
          }
        }
        if (Math.random() < 0.5) {
          const a = Math.random() * Math.PI * 2;
          const d = Math.sqrt(Math.random()) * f.r * 0.9;
          this.fxBill('star', 0xfff6d0, f.x + Math.cos(a) * d, 0.4 + Math.random() * 1.6, f.z + Math.sin(a) * d, 0.6, 0.5, 0.3);
        }
      }
      // 毒のしずく: 緑の 毒の 沼。ぶくぶく 泡が わき、紫の 毒の きりが ただよう
      if (f.fx === 'poison') {
        if (!o.userData.poison) {
          o.userData.poison = true;
          // 六角の 模様は 消して 沼 らしく
          o.children[2].visible = false;
          const pool = new THREE.Mesh(new THREE.CircleGeometry(f.r, 40), new THREE.MeshBasicMaterial({ map: glowTexture(), color: 0x5aff2a, transparent: true, opacity: 0.45, depthWrite: false }));
          pool.rotation.x = -Math.PI / 2;
          pool.position.y = 0.025;
          const dark = new THREE.Mesh(new THREE.CircleGeometry(f.r * 0.95, 40), new THREE.MeshBasicMaterial({ color: 0x1a3a10, transparent: true, opacity: 0.45, depthWrite: false }));
          dark.rotation.x = -Math.PI / 2;
          dark.position.y = 0.02;
          o.add(dark, pool);
        }
        if (Math.random() < 0.7) {
          // 泡: 下から ぷくっと 出て はじける
          const a = Math.random() * Math.PI * 2;
          const d = Math.sqrt(Math.random()) * f.r * 0.9;
          const bx = f.x + Math.cos(a) * d;
          const bz = f.z + Math.sin(a) * d;
          this.fxBill('ring', 0x9aff5a, bx, 0.15 + Math.random() * 0.3, bz, 0.35 + Math.random() * 0.3, 0.45, 0.6);
          if (Math.random() < 0.3) this.fxBill('spark', 0xc8ff8a, bx, 0.5, bz, 0.5, 0.3, 0.5);
        }
        if (Math.random() < 0.15) this.fxBill('smoke', Math.random() < 0.5 ? 0x7a3aaa : 0x4a8a2a, f.x + (Math.random() - 0.5) * f.r * 1.4, 0.7, f.z + (Math.random() - 0.5) * f.r * 1.4, 1.6, 1.2, 0.5);
      }
      // SHELLZ の 氷の 場: 白く 凍った 地面・氷の 結晶が 生える・冷たい きり・雪(ブリザードは 雪が 渦を 巻いて 吹きあれる)
      if (f.fx === 'ice' || f.fx === 'blizzard') {
        const bz = f.fx === 'blizzard';
        if (!o.userData.ice) {
          o.userData.ice = true;
          for (const ch of o.children) ch.visible = false;
          const frost = new THREE.Mesh(new THREE.CircleGeometry(f.r, 48), new THREE.MeshBasicMaterial({ map: glowTexture(), color: 0xe8f8ff, transparent: true, opacity: 0.55, depthWrite: false }));
          frost.rotation.x = -Math.PI / 2;
          frost.position.y = 0.025;
          const glowI = new THREE.Mesh(new THREE.CircleGeometry(f.r, 48), new THREE.MeshBasicMaterial({ map: glowTexture(), color: 0x7ad8ff, transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending }));
          glowI.rotation.x = -Math.PI / 2;
          glowI.position.y = 0.03;
          const rim = new THREE.Mesh(new THREE.PlaneGeometry(f.r * 2.15, f.r * 2.15), new THREE.MeshBasicMaterial({ map: lightTexture('ring'), color: 0xbfefff, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending }));
          rim.rotation.x = -Math.PI / 2;
          rim.position.y = 0.04;
          o.add(frost, glowI, rim);
          // 氷の 結晶(地面から 生える)
          const im = new THREE.MeshStandardMaterial({ color: 0xcff4ff, emissive: 0x5ab8ff, emissiveIntensity: 0.5, transparent: true, opacity: 0.85, roughness: 0.1, metalness: 0.3, flatShading: true });
          const n = bz ? 12 : 7;
          for (let i = 0; i < n; i++) {
            const a = Math.random() * Math.PI * 2;
            const d = Math.sqrt(Math.random()) * f.r * 0.85;
            const h = 0.3 + Math.random() * (bz ? 0.8 : 0.5);
            const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), im);
            c.scale.set(1, h * 3, 1);
            c.position.set(Math.cos(a) * d, h * 0.4, Math.sin(a) * d);
            c.rotation.set((Math.random() - 0.5) * 0.6, Math.random() * 3, (Math.random() - 0.5) * 0.6);
            o.add(c);
          }
        }
        // 雪と きり
        const snow = bz ? 5 : 1;
        for (let i = 0; i < snow; i++) {
          if (Math.random() > (bz ? 1 : 0.5)) continue;
          const a = Math.random() * Math.PI * 2;
          const d = Math.sqrt(Math.random()) * f.r;
          const sx = f.x + Math.cos(a) * d;
          const sz = f.z + Math.sin(a) * d;
          this.fxBill('spark', 0xffffff, sx, 0.4 + Math.random() * (bz ? 2.4 : 1.2), sz, bz ? 0.45 : 0.35, 0.5, 0.2);
        }
        if (Math.random() < (bz ? 0.35 : 0.12)) this.fxBill('smoke', 0xd8f4ff, f.x + (Math.random() - 0.5) * f.r * 1.4, 0.5, f.z + (Math.random() - 0.5) * f.r * 1.4, bz ? 2.2 : 1.5, 0.8, 0.5);
        if (bz && Math.random() < 0.5) {
          // 吹雪: 雪が 渦を 巻いて 走る
          const a = now * 3 + Math.random() * Math.PI * 2;
          const d = f.r * (0.4 + Math.random() * 0.6);
          this.fxStreak(f.x + Math.cos(a) * d, f.z + Math.sin(a) * d, a + Math.PI / 2, 1.2, 0xe8f8ff, 0.25);
        }
      }
      // ぷにトラップ(2026-11-30 企画者「水に しよう。水っぽい エフェクトで」):
      // 青く すき通った 水たまり(ふちが 光る)・ゆれる 光の 反射・広がる 波紋・ぴちゃっと はねる 水しぶき
      if (f.fx === 'water') {
        if (!o.userData.water) {
          o.userData.water = true;
          for (const ch of o.children) ch.visible = false;
          const deep = new THREE.Mesh(new THREE.CircleGeometry(f.r, 48), new THREE.MeshBasicMaterial({ color: 0x0a3a6a, transparent: true, opacity: 0.5, depthWrite: false }));
          deep.rotation.x = -Math.PI / 2;
          deep.position.y = 0.02;
          const water = new THREE.Mesh(new THREE.CircleGeometry(f.r, 48), new THREE.MeshBasicMaterial({ map: glowTexture(), color: 0x3ab8ff, transparent: true, opacity: 0.42, depthWrite: false, blending: THREE.AdditiveBlending }));
          water.rotation.x = -Math.PI / 2;
          water.position.y = 0.03;
          const rim = new THREE.Mesh(new THREE.PlaneGeometry(f.r * 2.15, f.r * 2.15), new THREE.MeshBasicMaterial({ map: lightTexture('ring'), color: 0x9ae8ff, transparent: true, opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending }));
          rim.rotation.x = -Math.PI / 2;
          rim.position.y = 0.04;
          rim.userData.k = 'wrim';
          // 水面の 光の 反射(ゆらゆら)
          const glints = new THREE.Group();
          glints.userData.k = 'glint';
          for (let i = 0; i < 7; i++) {
            const a = (i / 7) * Math.PI * 2 + Math.random();
            const d = (0.25 + Math.random() * 0.6) * f.r;
            const gm = new THREE.Mesh(new THREE.PlaneGeometry(0.5 + Math.random() * 0.4, 0.12), new THREE.MeshBasicMaterial({ map: glowTexture(), color: 0xe0f8ff, transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending }));
            gm.rotation.set(-Math.PI / 2, 0, Math.random() * Math.PI);
            gm.position.set(Math.cos(a) * d, 0.05, Math.sin(a) * d);
            gm.userData.ph = Math.random() * 6;
            glints.add(gm);
          }
          o.add(deep, water, rim, glints);
        }
        for (const ch of o.children) {
          if (ch.userData.k === 'wrim') ch.scale.setScalar(1 + Math.sin(now * 2.4) * 0.03);
          if (ch.userData.k === 'glint')
            for (const gm of ch.children) {
              const mat = (gm as THREE.Mesh).material as THREE.MeshBasicMaterial;
              mat.opacity = 0.25 + 0.55 * Math.max(0, Math.sin(now * 2.2 + gm.userData.ph));
              gm.position.x += Math.sin(now * 1.3 + gm.userData.ph) * 0.002;
            }
        }
        if (Math.random() < 0.12) {
          // 波紋
          const a = Math.random() * Math.PI * 2;
          const d = Math.sqrt(Math.random()) * f.r * 0.7;
          this.fxGround('ring', 0xb0ecff, f.x + Math.cos(a) * d, f.z + Math.sin(a) * d, 0.9 + Math.random() * 0.8, 0.9, 1.4, 0, 0, 0.7);
        }
        if (Math.random() < 0.06) {
          // ぴちゃっと 水しぶき
          const a = Math.random() * Math.PI * 2;
          const d = Math.sqrt(Math.random()) * f.r * 0.8;
          this.fxSplash(f.x + Math.cos(a) * d, f.z + Math.sin(a) * d, 4, 0.7);
        }
        // 敵が 中で もがくと 水が はねる
        for (const m of s.mobs)
          if (m.act !== 'dead' && Math.random() < 0.05 && Math.hypot(m.x - f.x, m.z - f.z) < f.r) this.fxSplash(m.x, m.z, 5, 0.9);
      }
      // 千花天幕(2026-11-30 企画者「エフェクト もっと わかりやすく。光の 葉っぱが 舞う」):
      // 地面に 花の 魔法陣(回る)と 緑の やわらかい 光・光の 葉っぱが うずを 巻いて 舞い上がる・ときどき 回復の 光
      if (f.fx === 'flower') {
        if (!o.userData.flower) {
          o.userData.flower = true;
          const rune = new THREE.Mesh(new THREE.PlaneGeometry(f.r * 2.2, f.r * 2.2), this.fxMat('circle_sup', 0x7aff9a, 0.5));
          rune.rotation.x = -Math.PI / 2;
          rune.position.y = 0.03;
          rune.userData.k = 'rune';
          const glowD = new THREE.Mesh(new THREE.CircleGeometry(f.r, 40), new THREE.MeshBasicMaterial({ map: glowTexture(), color: 0x3aff7a, transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending }));
          glowD.rotation.x = -Math.PI / 2;
          glowD.position.y = 0.02;
          o.add(rune, glowD);
        }
        for (const ch of o.children) if (ch.userData.k === 'rune') ch.rotation.z = -now * 0.5;
        for (let i = 0; i < 3; i++) {
          const a = Math.random() * Math.PI * 2;
          const d = Math.sqrt(Math.random()) * f.r * 0.95;
          const lx = f.x + Math.cos(a) * d;
          const lz = f.z + Math.sin(a) * d;
          this.fxLeaf(lx, lz, Math.random() < 0.7 ? 0x8aff9a : 0xffe08a);
        }
        if (Math.random() < 0.08) this.fxBill('star', 0xffffff, f.x + (Math.random() - 0.5) * f.r, 0.6, f.z + (Math.random() - 0.5) * f.r, 1.0, 0.4, 0.5);
      }
      // 雷の 嵐(終端狙撃陣): 雷雲から 太い いなずまが 次々 落ちる(2026-11-29 企画者「もう少し エフェクト カッコよく。チープすぎる」)
      if (f.fx === 'thunder') {
        for (const ch of o.children) {
          if (ch.userData.k === 'rune') ch.rotation.z = now * 0.9;
          if (ch.userData.k === 'cloud') {
            ch.rotation.y = now * 0.4;
            const fl = ch.children.find((x) => x.userData.k === 'flash') as THREE.Sprite;
            const mat = fl.material as THREE.SpriteMaterial;
            mat.opacity = Math.max(0, mat.opacity - 0.08);
          }
        }
        if (Math.random() < 0.32) {
          const a = Math.random() * Math.PI * 2;
          const d = Math.sqrt(Math.random()) * f.r * 0.9;
          const bx = f.x + Math.cos(a) * d;
          const bz = f.z + Math.sin(a) * d;
          this.thunderStrike(bx, bz);
          const cloud = o.children.find((x) => x.userData.k === 'cloud');
          const fl = cloud?.children.find((x) => x.userData.k === 'flash') as THREE.Sprite | undefined;
          if (fl) (fl.material as THREE.SpriteMaterial).opacity = 0.9;
        }
      }
      // 炎の 場(ファイアフィールド): 中から 炎が 次々 あがる(2026-11-29)
      if (f.tech.element === '炎') {
        // 縦長の 炎の 舌が いくつも ゆらめく + 根もとの 光 + ときどき けむり
        for (let i = 0; i < 3; i++) {
          const a = Math.random() * Math.PI * 2;
          const d = Math.sqrt(Math.random()) * f.r * 0.92;
          const fx = f.x + Math.cos(a) * d;
          const fz = f.z + Math.sin(a) * d;
          const h = 1.2 + Math.random() * 1.3;
          this.fxBill('flame', Math.random() < 0.5 ? 0xff5a1a : 0xff9a2a, fx, h * 0.45, fz, h, 0.5, 0.25, 0, 0.66);
          if (i === 0) this.fxBill('burst', 0xffc040, fx, 0.3, fz, 0.9, 0.3, 0.6);
        }
        if (Math.random() < 0.2) this.fxBill('smoke', 0x4a3a40, f.x + (Math.random() - 0.5) * f.r, 1.8, f.z + (Math.random() - 0.5) * f.r, 1.4, 0.8, 0.6);
      }
      o.scale.setScalar(Math.min(1, f.t * 5) * (f.t > f.life - 0.3 ? (f.life - f.t) / 0.3 : 1));
    }
    for (const [id, o] of this.fieldObjs)
      if (!liveF.has(id)) {
        this.scene.remove(o);
        this.fieldObjs.delete(id);
      }
    // 建物の 出口の 外の 光(ゆらっと)
    for (const gl of this.exitGlows) gl.material.opacity = 0.42 + Math.sin(now * 2.5) * 0.18;
    // 潮の壁: 前に 立つ 水の 柱(すき通った 水が うずを 巻いて 立ちのぼる・上に 白い しぶき・足もとに 波紋)
    if (s.tideWall && !this.tideObj) {
      const g = new THREE.Group();
      const add = THREE.AdditiveBlending;
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.0, 2.8, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0x3aa8ff, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false }));
      body.position.y = 1.4;
      const inner = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.75, 2.9, 20, 1, true), new THREE.MeshBasicMaterial({ map: glowTexture(), color: 0x9ae8ff, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false, blending: add }));
      inner.position.y = 1.45;
      const top = new THREE.Sprite(new THREE.SpriteMaterial({ map: lightTexture('burst'), color: 0xe0f8ff, transparent: true, opacity: 0.85, depthWrite: false, blending: add }));
      top.scale.setScalar(2.0);
      top.position.y = 2.9;
      const ring = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), new THREE.MeshBasicMaterial({ map: lightTexture('ring'), color: 0x7ad8ff, transparent: true, opacity: 0.7, depthWrite: false, blending: add }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.05;
      g.add(body, inner, top, ring);
      g.userData = { body, inner, top, ring };
      this.scene.add(g);
      this.tideObj = g;
    }
    if (this.tideObj) {
      if (!s.tideWall) {
        this.scene.remove(this.tideObj);
        this.tideObj = null;
      } else {
        const w = s.tideWall;
        const u = this.tideObj.userData as { body: THREE.Mesh; inner: THREE.Mesh; top: THREE.Sprite; ring: THREE.Mesh };
        this.tideObj.position.set(w.x, 0, w.z);
        u.body.rotation.y = now * 2.5;
        u.inner.rotation.y = -now * 4;
        u.inner.scale.set(1 + Math.sin(now * 6) * 0.05, 1, 1 + Math.cos(now * 6) * 0.05);
        u.top.scale.setScalar(1.8 + Math.sin(now * 9) * 0.25);
        u.ring.rotation.z = now;
        if (Math.random() < 0.5) this.fxBill('spark', 0xe0f8ff, w.x + (Math.random() - 0.5) * 1.4, 0.3 + Math.random() * 2.6, w.z + (Math.random() - 0.5) * 1.4, 0.4, 0.4, 0.3);
        if (Math.random() < 0.12) this.fxGround('ring', 0xb0ecff, w.x, w.z, 2.6, 0.7, 1.2, 0, 0, 0.6);
      }
    }
    // ネクロマンサーの 影の 手下(2026-11-30 企画者「狼・ゴーレム・ドラゴンの 影」「影の カッコいい やつ」)
    const liveMi = new Set<number>();
    for (const mi of s.minions ?? []) {
      liveMi.add(mi.id);
      if (mi.kind === 'pet' || mi.kind === 'escort') {
        // 手下に した 雑魚: 敵と 同じ 絵を 色を 変えて(連れて いく 亀は 同じ 絵の まま)(2026-12-04 企画者「分かりやすいように 色を 変えて」)
        let v = this.petViews.get(mi.id);
        if (!v) {
          v = new MobView(this.grad, this.mobArt(mi.mob), mi.mob ?? 'slime');
          v.setTint(mi.rare ? rareTint(mi.mob) : 0xffffff, 0x5aff8a, 0xffe08a);
          this.scene.add(v.root);
          this.petViews.set(mi.id, v);
          this.fxColumn(mi.x, mi.z, 0.6, 3, 0x5aff8a, 0.5);
          this.fxGround('ring', 0x5aff8a, mi.x, mi.z, 2.2, 0.5, 0.8);
        }
        const ud = v.root.userData as { px?: number; pz?: number; hitAt?: number; hitDir?: number };
        // 攻撃の 動き: 0.14秒 ため(うしろへ そる)→ 0.3秒 打つ(前へ とびこむ・もどる)
        const W = mobSpec({ mobKind: mi.mob } as Actor).windup;
        const el = now - (ud.hitAt ?? -9);
        const hitting = el >= 0 && el < 0.44;
        const struck = el >= 0.14;
        const lunge = hitting && struck ? Math.sin(Math.PI * Math.min(1, (el - 0.14) / 0.3)) * 0.55 : 0;
        const face = hitting ? ud.hitDir ?? mi.face : mi.face;
        const fake = { id: mi.id, x: mi.x + Math.cos(face) * lunge, z: mi.z + Math.sin(face) * lunge, vx: 0, vz: 0, face, hp: mi.hp, maxHp: mi.maxHp, atk: 0, tough: 0, speed: 0, act: hitting ? 'attack' : 'free', actT: struck ? W + (el - 0.14) : (W * el) / 0.14, struck, coolUntil: 0, awake: true, mobKind: mi.mob } as Actor;
        ud.px = mi.x;
        ud.pz = mi.z;
        v.update(fake, dt, this.camera, now);
        continue;
      }
      let o = this.minionObjs.get(mi.id);
      if (!o) {
        o = buildShadowMinion(mi.kind, mi.tint);
        o.position.set(mi.x, 0, mi.z);
        o.userData.px = mi.x;
        o.userData.pz = mi.z;
        this.scene.add(o);
        this.minionObjs.set(mi.id, o);
        const sz = (o.userData as ShadowParts).size;
        // 出てくる: 地面から 影の 柱
        this.fxColumn(mi.x, mi.z, 0.6 * sz, 3.5 * sz, 0x7a2aff, 0.5);
        this.fxGround('ring', 0x9a4aff, mi.x, mi.z, 2.4 * sz, 0.5, 0.8);
      }
      const ud = o.userData as ShadowParts & { px: number; pz: number };
      const moving = Math.hypot(mi.x - ud.px, mi.z - ud.pz) > 0.004;
      ud.px = mi.x;
      ud.pz = mi.z;
      o.position.set(mi.x, 0, mi.z);
      // 向き(なめらかに)
      const want = -mi.face;
      let dr = want - o.rotation.y;
      dr = Math.atan2(Math.sin(dr), Math.cos(dr));
      o.rotation.y += dr * 0.25;
      const t = now * 3 + mi.id;
      const run = moving ? 1 : 0.15;
      ud.body.position.y = ud.hover + Math.sin(t * (ud.hover ? 1.3 : 2)) * (ud.hover ? 0.12 : 0.03);
      for (const [i, l] of ud.legs.entries()) l.rotation.z = Math.sin(now * 12 + (i % 2 ? Math.PI : 0) + (i > 1 ? Math.PI / 2 : 0)) * 0.6 * run;
      for (const [i, a] of ud.arms.entries()) a.rotation.z = Math.sin(now * 5 + (i ? Math.PI : 0)) * 0.35 * run;
      // 影の 剣士: 攻撃の 時に 剣を 横に 大きく ふる
      const swing = (o.userData.swing as number | undefined) ?? 0;
      if (ud.kind === 'knight' && ud.arms[1]) {
        ud.arms[1].rotation.y = swing > 0 ? 1.2 - (1 - swing) * 2.4 : 0;
        o.userData.swing = Math.max(0, swing - 0.09);
      }
      // つばさ: ゆっくり 大きく はばたく(打ち下ろしは 速く)
      for (const [i, w] of ud.wings.entries()) w.rotation.x = (i ? -1 : 1) * (0.25 + Math.pow(Math.sin(now * 3.2) * 0.5 + 0.5, 1.6) * 0.75);
      for (const [i, tp] of ud.tail.entries()) {
        if (ud.kind === 'wolf') tp.rotation.y = Math.sin(now * 6) * 0.4;
        else tp.rotation.y = Math.sin(now * 2.4 - i * 0.8) * 0.28;
      }
      ud.ring.rotation.z = now * 1.5;
      if (ud.core) ud.core.material.opacity = 0.7 + Math.sin(now * 4) * 0.3;
      if (ud.mouth) ud.mouth.scale.setScalar(Math.max(0.4, (ud.mouth.userData.boost ?? 0) * 1.4) * (1 + Math.sin(now * 9) * 0.1));
      if (ud.mouth) ud.mouth.userData.boost = Math.max(0, (ud.mouth.userData.boost ?? 0) - 0.04);
      for (const f of ud.flames) {
        const k = (now * 1.3 + f.userData.ph) % 1;
        const at = f.userData.at as THREE.Vector3;
        f.position.set(at.x, at.y + k * 0.35, at.z);
        f.scale.set(0.35 * ud.size * (1 - k * 0.5), 0.8 * ud.size * (1 - k * 0.3), 1);
        f.material.opacity = 0.9 * Math.sin(k * Math.PI);
      }
      for (const w of ud.wisps) {
        const k = (now * 0.7 + w.userData.ph) % 1;
        const a = w.userData.ph * Math.PI * 2 + now * 0.8;
        w.position.set(Math.cos(a) * 0.3 * ud.size, ud.hover + ud.top * 0.6 + k * 1.2 * ud.size, Math.sin(a) * 0.3 * ud.size);
        w.scale.setScalar(0.5 * ud.size * (1 + k));
        w.material.opacity = 0.7 * (1 - k);
      }
      // 目: ときどき まばたき
      ud.eyes.scale.y = ud.eyes.scale.x * 0.5 * ((now + mi.id * 0.7) % 3.2 < 0.12 ? 0.15 : 1);
      // 体力の 棒(ワールドの 向きに 合わせる: 体の 回転を 打ち消す)
      const k = Math.max(0, mi.hp / mi.maxHp);
      const w0 = ud.hpBg.scale.x;
      ud.hpFg.scale.set(w0 * k, 0.07, 1);
      const c = Math.cos(o.rotation.y);
      const sn = Math.sin(o.rotation.y);
      // ローカルで (-w0/2, y, 0) を 世界の x の 左に 置く
      ud.hpBg.position.set(-w0 / 2 * c, ud.hpBg.position.y, -w0 / 2 * sn);
      ud.hpFg.position.set(ud.hpBg.position.x, ud.hpBg.position.y, ud.hpBg.position.z);
      ud.hpFg.material.color.setHex(k < 0.3 ? 0xff5a8a : 0xb06aff);
    }
    for (const [id, v] of this.petViews)
      if (!liveMi.has(id)) {
        this.fxGround('ring', 0x5aff8a, v.root.position.x, v.root.position.z, 2.0, 0.4, 0.7);
        this.burst(v.root.position.x, v.root.position.z, 0x5aff8a, 10);
        this.scene.remove(v.root);
        this.petViews.delete(id);
      }
    for (const [id, o] of this.minionObjs)
      if (!liveMi.has(id)) {
        // 消える: 紫の 影が ほどける
        this.fxGround('ring', 0x7a2aff, o.position.x, o.position.z, 2.2, 0.4, 0.7);
        for (let i = 0; i < 4; i++) this.fxBill('flame', 0x8a3aff, o.position.x + (Math.random() - 0.5) * 0.8, 0.8, o.position.z + (Math.random() - 0.5) * 0.8, 1.1, 0.4, 0.4, i * 0.05, 0.6);
        this.scene.remove(o);
        this.minionObjs.delete(id);
      }
    // 僧侶の 上位の 杖: まわりを 回る 光の 玉
    const ob = s.orbits && s.orbits.until > s.t ? s.orbits : null;
    while (this.orbitObjs.length < (ob?.n ?? 0)) {
      const g = new THREE.Group();
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: lightTexture('burst'), color: 0xfff0a0, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending }));
      glow.scale.setScalar(1.2);
      const core = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xffffff, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending }));
      core.scale.setScalar(0.5);
      g.add(glow, core);
      this.scene.add(g);
      this.orbitObjs.push(g);
    }
    this.orbitObjs.forEach((o, i) => {
      o.visible = !!ob && i < ob.n;
      if (!ob) return;
      // 杖の 色
      const oc = ob.color ?? 0xfff0a0;
      ((o.children[0] as THREE.Sprite).material as THREE.SpriteMaterial).color.setHex(oc);
      const a = s.t * 4 + (i / ob.n) * Math.PI * 2;
      o.position.set(p.x + Math.cos(a) * ob.r, 1.0, p.z + Math.sin(a) * ob.r);
      if (Math.random() < 0.3) this.fxBill('spark', oc, o.position.x, 1.0, o.position.z, 0.5, 0.25, 0.3);
    });
    // 花嵐のゆりかごの 間: 自分の まわりに 花びらが 舞う
    // RIOT の 怒り: 体から 赤い 炎が 立ちのぼる
    if (s.rageOn && Math.random() < 0.4) this.fxBill('flame', Math.random() < 0.5 ? 0xff3a1a : 0xff8a2a, p.x + (Math.random() - 0.5) * 1.0, 0.6 + Math.random() * 0.8, p.z + (Math.random() - 0.5) * 1.0, 0.9, 0.4, 0.4, 0, 0.6);
    if ((s.cradleUntil ?? 0) > s.t && Math.random() < 0.35) this.fxLeaf(p.x + (Math.random() - 0.5) * 1.4, p.z + (Math.random() - 0.5) * 1.4, Math.random() < 0.6 ? 0xff9ad8 : 0xffd0f0);
    // 眠って いる 敵: 頭の 上に Zzz が ふわっと のぼる(2026-11-30 企画者「相手 眠ってる 時 zzz 出して」)
    for (const m of s.mobs) {
      if (m.act === 'dead' || (m.sleepUntil ?? 0) <= s.t) continue;
      const next = this.zzzAt.get(m.id) ?? 0;
      if (now < next) continue;
      this.zzzAt.set(m.id, now + 0.75);
      this.pop('Zzz', '#bfe0ff', m.x + 0.4, 2.4, m.z, 0.62);
    }
    // 回復の 玉(僧侶 いやしのしずく): 緑に 光る 玉 + 光の つぶの あと
    const liveH = new Set<number>();
    for (const ho of s.healOrbs ?? []) {
      liveH.add(ho.id);
      let o = this.healObjs.get(ho.id);
      if (!o) {
        const g = new THREE.Group();
        // 竜宮城(明るい 砂の 床)は こい 緑で 見やすく(2026-12-04)
        const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: lightTexture('burst'), color: this.sea ? 0x12c24a : 0x5aff8a, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending }));
        glow.scale.setScalar((ho.big ? 2.0 : 1.3) * (this.sea ? 1.15 : 1));
        const core = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xffffff, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending }));
        core.scale.setScalar(ho.big ? 0.8 : 0.5);
        g.add(glow, core);
        this.scene.add(g);
        this.healObjs.set(ho.id, g);
        o = g;
      }
      o.position.set(ho.x, 1.2 + Math.sin(ho.t * 9) * 0.15, ho.z);
      if (Math.random() < 0.5) this.fxBill('spark', this.sea ? 0x2ae060 : 0x9affb0, ho.x, 1.2, ho.z, 0.5, 0.3, 0.3);
    }
    for (const [id, o] of this.healObjs)
      if (!liveH.has(id)) {
        this.scene.remove(o);
        this.healObjs.delete(id);
        this.fxBill('star', 0x9affb0, o.position.x, 1.2, o.position.z, 1.4, 0.3, 0.6);
      }
    // リザレクションの 加護: 足もとに 金の 輪
    if (!this.reviveRing) {
      this.reviveRing = new THREE.Mesh(new THREE.RingGeometry(0.85, 1.0, 32), new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
      this.reviveRing.rotation.x = -Math.PI / 2;
      this.scene.add(this.reviveRing);
    }
    this.reviveRing.visible = (s.reviveUntil ?? 0) > s.t;
    this.reviveRing.position.set(p.x, 0.08, p.z);
    this.reviveRing.scale.setScalar(1 + Math.sin(now * 4) * 0.08);
    // 罠(弓矢 とぐろの罠): 地面に 紫の 輪が ゆっくり 光る(ふまれる まで)
    const liveT = new Set<number>();
    for (const tr of s.traps ?? []) {
      liveT.add(tr.id);
      let o = this.trapObjs.get(tr.id);
      if (!o) {
        const g = new THREE.Group();
        const ring = new THREE.Mesh(new THREE.RingGeometry(tr.r * 0.8, tr.r, 6), this.glowMat(0xb06aff, 0.85));
        const inner = new THREE.Mesh(new THREE.RingGeometry(tr.r * 0.25, tr.r * 0.38, 6), this.glowMat(0xe0b0ff, 0.8));
        const disc = new THREE.Mesh(new THREE.CircleGeometry(tr.r, 6), this.glowMat(0x6a2aaa, 0.25));
        for (const m of [ring, inner, disc]) m.rotation.x = -Math.PI / 2;
        g.add(ring, inner, disc);
        g.position.set(tr.x, 0.07, tr.z);
        this.scene.add(g);
        this.trapObjs.set(tr.id, g);
        o = g;
      }
      o.children[0].rotation.z = now * 0.8;
      o.children[1].rotation.z = -now * 1.6;
      o.scale.setScalar(0.92 + Math.sin(now * 4) * 0.08);
    }
    for (const [id, o] of this.trapObjs)
      if (!liveT.has(id)) {
        this.scene.remove(o);
        this.trapObjs.delete(id);
      }
    // ねらいの 範囲(帯・扇は 自分から 向きへ。円は その 場所に)
    const a = this.aimState;
    this.aimObj.visible = !!a;
    if (a) {
      const key = `${a.shape}:${a.len.toFixed(1)}:${a.w.toFixed(2)}:${a.arc.toFixed(2)}:${a.r.toFixed(2)}:${a.self}`;
      if (key !== this.aimKey) {
        this.aimKey = key;
        this.buildAim(a);
      }
      const circle = a.shape === 'circle';
      this.aimObj.position.set(circle ? a.cx : p.x, 0.14, circle ? a.cz : p.z);
      this.aimObj.rotation.y = circle ? 0 : -a.dir;
      this.aimObj.children.forEach((c, i) => (((c as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = (i === 0 ? 0.28 : 0.85) * (a.auto ? 0.6 : 1)));
    }
    this.dome.visible = s.t < s.shieldUntil;
    this.dome.position.set(p.x, 0.12, p.z);
    this.dome.rotation.z = now * 0.8;
    (this.dome.material as THREE.MeshBasicMaterial).opacity = 0.5 + Math.sin(now * 6) * 0.15;
    this.buffRing.visible = s.t < s.atkUpUntil;
    this.buffRing.position.set(p.x, 0.1, p.z);
    this.buffRing.scale.setScalar(1 + Math.sin(now * 5) * 0.08);
    // 技の 光
    for (const q of this.fx) {
      q.t += dt;
      q.tick(Math.min(1, q.t / q.life));
    }
    this.fx = this.fx.filter((q) => {
      if (q.t < q.life) return true;
      this.scene.remove(q.obj);
      q.mats.forEach((m) => m.dispose());
      // 形も 片づける(2026-12-03 攻撃 する たびに たまって いた。スプライトの 形は みんなで 使うので そのまま)
      q.obj.traverse((o) => {
        if (!(o as THREE.Sprite).isSprite) (o as THREE.Mesh).geometry?.dispose();
      });
      return false;
    });
    // ポップ
    for (const q of this.pops) {
      q.t += dt;
      q.obj.position.y += q.vy * dt;
      const k = q.t / q.life;
      (q.obj.material as THREE.SpriteMaterial).opacity = 1 - k;
      if (q.grow) q.obj.scale.setScalar(0.25 * (1 + q.grow * k));
    }
    this.pops = this.pops.filter((q) => {
      if (q.t < q.life) return true;
      this.scene.remove(q.obj);
      (q.obj.material as THREE.SpriteMaterial).map?.dispose();
      (q.obj.material as THREE.SpriteMaterial).dispose();
      return false;
    });
    // あかりと カメラ(ななめ上から ついていく)
    this.moon.position.set(p.x - 4, 20, p.z + 8);
    this.moon.target.position.set(p.x, 0, p.z);
    // 街・建物の 中: 少し 奥(北の 建物の 方)を 見る。camFocus = 案内で 見せる 場所(ゆっくり 動く。2026-12-02)
    const tx = this.camFocus ? this.camFocus.x : p.x;
    const tz = this.camFocus ? this.camFocus.z : p.z - (s.place === 'town' ? 4 : 0);
    if (!this.camAt || (!this.camFocus && Math.hypot(this.camAt.x - tx, this.camAt.z - tz) < 0.05)) this.camAt = { x: tx, z: tz };
    else {
      const k = 1 - Math.exp(-dt * 3.5);
      this.camAt.x += (tx - this.camAt.x) * k;
      this.camAt.z += (tz - this.camAt.z) * k;
    }
    const cx = this.camAt.x + (Math.random() - 0.5) * this.shake;
    const cz = this.camAt.z + (Math.random() - 0.5) * this.shake;
    this.shake *= Math.exp(-dt * 12);
    // 角度は 最初の 試作と 同じ(約58度。2026-11-07 企画者「真上からは嫌・角度は最初のぐらい」)
    this.camera.position.set(cx, 17, cz + 17); // 同じ日「若干 真上っぽい」→ 45度に
    this.camera.lookAt(cx, 0.6, cz);
    this.pixelPass(p.x, p.z);
    this.renderer.render(this.scene, this.camera);
    if (this.preview) this.previewPass(p.x, p.z, p.face);
  }

  // ---------------- 2026-12-05 企画者「持ち物 開いてる とき 今 どういう 見た目か キャラ 表示」 ----------------
  /** 持ち物の 横に 自分の 体を 前から 写す 場所(画面の 中の 位置・CSS ピクセル)。null = 出さない */
  private preview: { x: number; y: number; w: number; h: number } | null = null;
  private pvOut: HTMLCanvasElement | null = null;
  private pvCam: THREE.PerspectiveCamera | null = null;
  private pvLit = false;
  private pvDark = new WeakSet<THREE.Material>();
  /** r: 写す 場所(キャンバスの 中・CSS ピクセル)。out: 写した 絵を 出す 先(持ち物の 欄の 中) */
  setPreview(r: { x: number; y: number; w: number; h: number } | null, out?: HTMLCanvasElement): void {
    this.preview = r && r.w > 20 && r.h > 20 ? r : null;
    this.pvOut = this.preview ? out ?? null : null;
  }
  /** 2026-12-05 企画者「目出し帽の 中とか 変な ところは 暗く」→ 裏側(内がわ)の 面は 暗く ぬる */
  private darkenInside(root: THREE.Object3D): void {
    root.traverse((o) => {
      const mats = (o as THREE.Mesh).material;
      for (const m of Array.isArray(mats) ? mats : mats ? [mats] : []) {
        if (this.pvDark.has(m) || m.side !== THREE.DoubleSide) continue;
        this.pvDark.add(m);
        const prev = m.onBeforeCompile.bind(m);
        const key = m.customProgramCacheKey.bind(m);
        m.onBeforeCompile = (sh, r) => {
          prev(sh, r);
          sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\n  if (!gl_FrontFacing) gl_FragColor.rgb *= 0.12;');
        };
        m.customProgramCacheKey = () => `${key()}|inDark`;
        m.needsUpdate = true;
      }
    });
  }
  private previewPass(x: number, z: number, face: number): void {
    const r = this.preview!;
    const root = this.rig.root;
    if (!root.visible) return;
    // 体(装備も)だけを 写す: 層 2 に 入れる(ほかの 物・壁は うつらない)
    root.traverse((o) => o.layers.enable(2));
    this.darkenInside(root);
    if (!this.pvLit) {
      this.pvLit = true;
      this.scene.traverse((o) => {
        if ((o as THREE.Light).isLight) o.layers.enable(2);
      });
    }
    if (!this.pvCam) {
      this.pvCam = new THREE.PerspectiveCamera(30, 1, 0.1, 60);
      this.pvCam.layers.set(2);
    }
    // 体の 大きさに 合わせて はなれる
    const box = new THREE.Box3().setFromObject(root);
    const hgt = Math.max(0.6, Math.min(4, box.max.y - Math.max(0, box.min.y)));
    const cam = this.pvCam;
    cam.aspect = r.w / r.h;
    const fit = (hgt * 0.62) / Math.tan((cam.fov * Math.PI) / 360);
    const fitW = fit / Math.min(1, cam.aspect * 1.4);
    const d = Math.max(fit, fitW);
    // 少し ななめ 前から(前 = 向いて いる 方)
    const a = face + 0.45;
    cam.position.set(x + Math.cos(a) * d, hgt * 0.62, z + Math.sin(a) * d);
    cam.lookAt(x, hgt * 0.5, z);
    cam.updateProjectionMatrix();
    const gl = this.renderer;
    const size = gl.getSize(new THREE.Vector2());
    const y = size.y - r.y - r.h;
    const bg = this.scene.background;
    const fog = this.scene.fog;
    const quad = this.pixQuad?.visible;
    if (this.pixQuad) this.pixQuad.visible = false;
    this.scene.background = null;
    this.scene.fog = null;
    const cc = gl.getClearColor(new THREE.Color());
    const ca = gl.getClearAlpha();
    gl.setScissorTest(true);
    gl.setViewport(r.x, y, r.w, r.h);
    gl.setScissor(r.x, y, r.w, r.h);
    gl.setClearColor(0x2a1f40, 1);
    gl.clear();
    gl.render(this.scene, cam);
    // 持ち物の 欄の 中の 小さい 絵へ うつす(写した 所は 欄の 下で 見えない)
    const out = this.pvOut;
    if (out) {
      const pr = gl.getPixelRatio();
      const ow = Math.round(r.w * pr);
      const oh = Math.round(r.h * pr);
      if (out.width !== ow || out.height !== oh) {
        out.width = ow;
        out.height = oh;
      }
      out.getContext('2d')?.drawImage(gl.domElement, r.x * pr, r.y * pr, r.w * pr, r.h * pr, 0, 0, ow, oh);
    }
    gl.setScissorTest(false);
    gl.setViewport(0, 0, size.x, size.y);
    gl.setClearColor(cc, ca);
    this.scene.background = bg;
    this.scene.fog = fog;
    if (this.pixQuad && quad !== undefined) this.pixQuad.visible = quad;
  }

  // ===== 擬人化RPG の 試作: ラグナロクのような 技の 演出(2026-11-26 企画者の 絵 design/rpg/fx) =====
  private fxTexs = new Map<string, THREE.Texture>();
  private castObj: THREE.Mesh | null = null;
  /** さいごに 使った 技の 属性と 時刻(当たった 時の 爆発の 色) */
  private lastEl = { el: '無', t: -9 };
  private fxTex(name: string): THREE.Texture {
    let t = this.fxTexs.get(name);
    if (!t && !name.startsWith('circle_')) {
      // 2026-11-28 企画者「攻撃の 演出は 絵 やめよう。使って いいのは 魔法の 下の(魔法陣) ぐらい。光 いいよ」→ 魔法陣 以外は 光(プログラムで 描く)
      t = lightTexture(name);
      this.fxTexs.set(name, t);
    }
    if (!t) {
      t = new THREE.TextureLoader().load(assetUrl(`assets/rpg/fx/fx_${name}.webp`));
      t.colorSpace = THREE.SRGBColorSpace;
      this.fxTexs.set(name, t);
    }
    return t;
  }
  /** 光の 絵の 材料(黒は 消える・光を 足す)。color で 染める */
  private fxMat(name: string, color: number, op = 1): THREE.MeshBasicMaterial {
    return new THREE.MeshBasicMaterial({ map: this.fxTex(name), color, transparent: true, opacity: op, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  }
  /** カメラに 向いた 光の 絵。grow = 大きく なる 速さ */
  private fxBill(name: string, color: number, x: number, y: number, z: number, size: number, life: number, grow = 0.6, delay = 0, aspect = 1): void {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(size * aspect, size), this.fxMat(name, color));
    m.renderOrder = 6;
    const spin = (Math.random() - 0.5) * 0.6;
    this.addFx(m, life + delay, (k) => {
      const t = Math.max(0, (k * (life + delay) - delay) / life);
      m.visible = t > 0;
      m.position.set(x, y, z);
      m.quaternion.copy(this.camera.quaternion);
      if (aspect === 1) m.rotateZ(spin * t);
      m.scale.setScalar(0.55 + grow * Math.min(1, t * 2.2));
      (m.material as THREE.MeshBasicMaterial).opacity = t < 0.12 ? t / 0.12 : Math.max(0, 1 - (t - 0.12) / 0.88);
    });
  }
  /** 床に はりつく 光の 絵(魔法陣・衝撃波)。rot = 回る 速さ */
  private fxGround(name: string, color: number, x: number, z: number, size: number, life: number, grow = 0.4, rot = 0, yaw = 0, op = 1): THREE.Mesh {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), this.fxMat(name, color, op));
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, 0.08, z);
    m.renderOrder = 4;
    this.addFx(m, life, (k) => {
      m.rotation.z = yaw + rot * k;
      m.scale.setScalar(1 - grow + grow * (1 - (1 - k) * (1 - k)));
      (m.material as THREE.MeshBasicMaterial).opacity = op * (k < 0.1 ? k / 0.1 : Math.max(0, 1 - (k - 0.1) / 0.9));
    });
    return m;
  }
  /** 属性の 爆発の 絵(炎・雷・光・闇 は 企画者の 絵、ほかは 火花を 色で 染める) */
  private exName(_el: string): string {
    // 属性の 爆発も 光(属性の 色で 染める)
    return 'burst';
  }
  private exColor(el: string): number {
    return EL_HEX[el] ?? 0xffffff;
  }
  /** 斬撃の 絵を 床に(弧の ふくらみを 前へ)。side = 振る 向き */
  /** 拳闘士(BUNK の 擬人化): 斬撃の 代わりに こぶしの 衝撃 */
  private fist = true;
  /** GRIT の 大きい 拳(衝撃の 大きさ) */
  private fistK = 1;
  private fxSlash(x: number, z: number, dir: number, r: number, color: number, side: number, life = 0.24, delay = 0): void {
    if (this.fist) {
      const d = r * 0.75;
      const off = side * 0.25;
      // 2026-11-28 企画者「拳闘の 通常攻撃の エフェクト 若干 大きく」0.9 → 1.2
      // GRIT は 大きい 拳: 衝撃も 大きく
      this.fxBill('spark', color, x + Math.cos(dir + off * 0.3) * d, 0.9, z + Math.sin(dir + off * 0.3) * d, r * 1.2 * this.fistK, life, 0.5, delay);
      if (this.fistK > 1) this.fxBill('burst', 0xffc070, x + Math.cos(dir) * d, 0.9, z + Math.sin(dir) * d, r * 0.9 * this.fistK, life, 0.5, delay);
      return;
    }
    const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2), this.fxMat('slash', color));
    m.rotation.x = -Math.PI / 2;
    m.renderOrder = 6;
    this.addFx(m, life + delay, (k) => {
      const t = Math.max(0, (k * (life + delay) - delay) / life);
      m.visible = t > 0;
      const ease = 1 - Math.pow(1 - t, 3);
      // 絵の 弧は 左が ふくらむ → 前へ 向ける。振りぬく ように 回す
      m.rotation.z = -dir + Math.PI - side * 0.7 * (1 - ease);
      m.position.set(x + Math.cos(dir) * r * 0.25, 0.5, z + Math.sin(dir) * r * 0.25);
      m.scale.setScalar(0.85 + 0.2 * ease);
      (m.material as THREE.MeshBasicMaterial).opacity = t < 0.1 ? t / 0.1 : Math.max(0, 1 - Math.pow((t - 0.1) / 0.9, 1.5));
    });
  }

  /** 通常攻撃(擬人化RPG): 当たる 範囲の 扇 + 斬撃の 絵 */
  private rpgJab(e: Extract<AdvEvent, { kind: 'jab' }>): void {
    if (e.style === 'shot') return;
    // 弓矢: 矢 そのものが 見える ので 手もとに 小さな 光 だけ
    if (e.style === 'holy') {
      // 僧侶: 前に 聖なる 光が 扇に 広がる(当たる 範囲と 同じ)・金の 星
      // 杖の 色で(2026-11-30 企画者「攻撃の エフェクトと 球の 色は 杖に 合わせて」)
      const hc = e.color ?? 0xfff0b0;
      this.fxSector(e.x, e.z, e.dir, e.range, e.arc, hc, 0.2);
      this.fxArc(e.x, e.z, e.dir, e.range, e.arc, hc, e.chain === 2 ? -1 : 1, 0.18);
      this.fxBill('star', 0xffffff, e.x + Math.cos(e.dir) * e.range * 0.6, 1.0, e.z + Math.sin(e.dir) * e.range * 0.6, 1.2, 0.2, 0.5);
      return;
    }
    if (e.style === 'necro') {
      // 杖の 色で(2026-11-30 企画者「攻撃 エフェクトも 色に 合わせて」)
      this.fxBill('burst', e.color ?? 0xb06aff, e.x + Math.cos(e.dir) * 0.7, 1.0, e.z + Math.sin(e.dir) * 0.7, 0.9, 0.14, 0.5);
      return;
    }
    if (e.style === 'magic') {
      this.fxBill('burst', 0xfff0a0, e.x + Math.cos(e.dir) * 0.7, 1.0, e.z + Math.sin(e.dir) * 0.7, 0.9, 0.14, 0.5);
      return;
    }
    if (e.style === 'arrow') {
      this.fxBill('spark', 0xfff2d0, e.x + Math.cos(e.dir) * 0.7, 0.9, e.z + Math.sin(e.dir) * 0.7, 0.7, 0.12, 0.5);
      return;
    }
    // 2026-11-27 企画者「エフェクト でかすぎて 1レベルで 強そう」→ 当たる 範囲(前の 1マス)と 同じ 大きさ・控えめに
    const big = e.chain === 3;
    const side = e.chain === 2 ? -1 : 1;
    // 2026-11-28 企画者「白い エフェクトが 長い。1番 下(D)は 一マス 前 ぐらい」→ 斬撃の 光は 当たる 長さに おさまる 大きさ(自分の 前 から 届く ところまで)
    const r = e.range * 0.5;
    // 突きの 武器(ネオンレイピア): 斬らずに 前へ まっすぐ 光の 列
    if (e.style === 'thrust') {
      // 2026-11-28 企画者「レイピアの 範囲 わかりづらい」→ 当たる 細い 扇を そのまま 光の くさびで 描く(先に 星)
      this.fxThrust(e.x, e.z, e.dir, e.range, e.arc, e.color ?? 0xff4ae8, 0.16);
      return;
    }
    // 武器ごとの 光の 色(2026-11-28)。ふつうは 白・3段めは 少し 濃く
    const c = e.color ?? 0xfff0d8;
    const cBig = e.color != null ? new THREE.Color(e.color).lerp(new THREE.Color(0xffffff), 0.25).getHex() : 0xffc080;
    // 武器ごとの 大きさ(2026-11-28 企画者「武器 変わっても 何が 変わってるか 分からない」)
    const SZ: Record<string, number> = { 鉄骨ブレード: 1.35, ムーンエッジ: 1.3, ブルドッグガントレット: 1.3, キングフィスト: 1.15, ボクサーラップ: 0.85 };
    const sz = (SZ[e.weapon ?? ''] ?? 1) * (e.fx ?? 1);
    if (!this.fist) {
      // 剣: 当たる 扇と ぴったり 同じ 弧(外がわ = 届く 長さ・はば = 左右の 広さ)を 光で 描く
      this.fxArc(e.x, e.z, e.dir, e.range, e.arc, big ? cBig : c, side, big ? 0.22 : 0.16);
      // ムーンエッジ: 当たる 扇の 中も うすく ぬって 広さが 分かる ように(2026-11-28 企画者「ムーンエッジの 範囲も 分かりやすく」)
      if (e.weapon === 'ムーンエッジ') this.fxSector(e.x, e.z, e.dir, e.range, e.arc, 0x8aa8ff, big ? 0.22 : 0.16);
      if (e.weapon === 'ムーンエッジ' || e.weapon === '黒影刃') this.fxArc(e.x, e.z, e.dir, e.range * 0.85, e.arc, e.weapon === '黒影刃' ? 0x6a2aff : 0x8aa8ff, -side, 0.2, 0.04);
      if (big) this.atkShake(0.12);
      this.weaponJabFx(e, r);
      return;
    }
    this.fxSlash(e.x + Math.cos(e.dir) * r * 0.5, e.z + Math.sin(e.dir) * r * 0.5, e.dir, r * (big ? 1.15 : 1) * sz, big ? cBig : c, side, big ? 0.2 : 0.14);
    if (big) this.atkShake(0.12);
    this.weaponJabFx(e, r);
  }

  /**
   * 剣の 通常攻撃の 弧(当たる 扇と 同じ 形)。外がわの 半径 = 届く 長さ・左右 ±arc。
   * 少し 振りぬく ように 回るが、当たる 扇の 外へは 出ない
   */
  private fxArc(x: number, z: number, dir: number, range: number, arc: number, color: number, side: number, life = 0.16, delay = 0): void {
    const span = arc * 2;
    const g = new THREE.Group();
    for (const [col, wd, op] of [[color, Math.min(range * 0.7, 1.6), 0.95], [0xffffff, Math.min(range * 0.25, 0.55), 0.9]] as const) {
      const mat = new THREE.MeshBasicMaterial({ map: slashTexture(), color: col, transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
      mat.color.multiplyScalar(1.7);
      const m = new THREE.Mesh(crescentGeometry(range, wd, span, 28), mat);
      m.rotation.x = -Math.PI / 2;
      g.add(m);
    }
    g.position.set(x, 0.5, z);
    g.renderOrder = 6;
    this.addFx(g, life + delay, (k) => {
      const t = Math.max(0, (k * (life + delay) - delay) / life);
      g.visible = t > 0;
      const ease = 1 - Math.pow(1 - t, 3);
      // 弧の まん中が 前(dir)。振りぬく 向きへ ほんの 少し 回る
      g.rotation.y = -dir - side * 0.15 * (1 - ease);
      const op = t < 0.15 ? t / 0.15 : Math.max(0, 1 - Math.pow((t - 0.15) / 0.85, 1.5));
      g.children.forEach((o) => ((o as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = op);
    });
  }

  /** 円の 光の 柱(下から のびて、上に いくほど うすく なる) */
  private fxColumn(x: number, z: number, r: number, h: number, color: number, life: number): void {
    if (!this.columnTex) {
      const c = document.createElement('canvas');
      c.width = 8;
      c.height = 128;
      const g = c.getContext('2d')!;
      const gr = g.createLinearGradient(0, 128, 0, 0);
      gr.addColorStop(0, 'rgba(255,255,255,1)');
      gr.addColorStop(0.55, 'rgba(255,255,255,0.65)');
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, 8, 128);
      this.columnTex = new THREE.CanvasTexture(c);
    }
    const geo = new THREE.CylinderGeometry(r, r * 0.85, h, 28, 1, true);
    geo.translate(0, h / 2, 0);
    const mat = new THREE.MeshBasicMaterial({ map: this.columnTex, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    mat.color.multiplyScalar(1.4);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, 0.02, z);
    m.renderOrder = 6;
    this.addFx(m, life, (k) => {
      // 下から 一気に のびて、横に 少し ふくらみ ながら 消える
      m.scale.set(0.7 + 0.4 * k, Math.min(1, k * 5), 0.7 + 0.4 * k);
      m.rotation.y += 0.15;
      mat.opacity = k < 0.2 ? 1 : Math.max(0, 1 - (k - 0.2) / 0.8);
    });
  }
  private columnTex: THREE.CanvasTexture | null = null;

  /** 空から 矢が ななめに ふって 地面に ささる(しばらく 残って 消える)・ささった 所に 毒の しぶき */
  private fallingArrow(x: number, z: number, color: number, delay = 0): void {
    const g = arrowMesh(1.5, 0.07, color);
    const from = new THREE.Vector3(x - 1.6, 6.5, z - 1.2);
    const to = new THREE.Vector3(x, 0.25, z);
    const dir = to.clone().sub(from).normalize();
    g.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir);
    g.renderOrder = 6;
    // 矢の 先が arrowMesh の 原点 → 先の 位置を 動かす
    const fall = 0.16;
    const stay = 0.45;
    let landed = false;
    this.addFx(g, delay + fall + stay, (k) => {
      const t = k * (delay + fall + stay) - delay;
      g.visible = t >= 0;
      if (t < 0) return;
      if (t < fall) g.position.lerpVectors(from, to, t / fall);
      else {
        g.position.copy(to);
        if (!landed) {
          landed = true;
          this.fxBill('spark', 0xd8a0ff, x, 0.3, z, 1.2, 0.2, 0.6);
          this.fxGround('ring', 0x9aff5a, x, z, 1.4, 0.3, 0.8, 0, 0, 0.7);
          this.fxBill('smoke', 0x7a4aaa, x, 0.4, z, 0.9, 0.4, 0.6);
        }
        const fade = 1 - (t - fall) / stay;
        g.traverse((o) => {
          const m = (o as THREE.Mesh).material as THREE.MeshBasicMaterial | undefined;
          if (m) m.opacity = Math.min(m.opacity, Math.max(0, fade));
        });
      }
    });
  }

  /** 床と 平らな 長い 光の すじ(まん中が x,z・向き dir・長さ len)。すっと のびて 消える */
  /** いなずま: a から b へ ぎざぎざの 光(VYBE の とびうつる 雷) */
  private zap(ax: number, az: number, bx: number, bz: number, color = 0xffe24a, life = 0.22): void {
    const n = 4;
    const d = Math.atan2(bz - az, bx - ax);
    let px = ax;
    let pz = az;
    for (let i = 1; i <= n; i++) {
      const k = i / n;
      const off = i < n ? (Math.random() - 0.5) * 0.9 : 0;
      const qx = ax + (bx - ax) * k - Math.sin(d) * off;
      const qz = az + (bz - az) * k + Math.cos(d) * off;
      this.fxStreak((px + qx) / 2, (pz + qz) / 2, Math.atan2(qz - pz, qx - px), Math.hypot(qx - px, qz - pz) + 0.15, color, life);
      px = qx;
      pz = qz;
    }
    this.fxBill('spark', 0xffffff, bx, 0.9, bz, 1.4, life, 0.5);
  }

  private fxStreak(x: number, z: number, dir: number, len: number, color: number, life: number): void {
    const g = new THREE.Group();
    for (const [cc, w, op] of [[color, 0.55, 0.9], [0xffffff, 0.16, 1]] as const) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(len, w), new THREE.MeshBasicMaterial({ map: glowTexture(), color: cc, transparent: true, opacity: op, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
      m.rotation.x = -Math.PI / 2;
      g.add(m);
    }
    g.position.set(x, 0.9, z);
    g.rotation.y = -dir;
    g.renderOrder = 7;
    this.addFx(g, life, (k) => {
      g.scale.set(Math.min(1, 0.2 + k * 4), 1 - k * 0.6, 1);
      g.children.forEach((o, i) => (((o as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = (i ? 1 : 0.9) * (1 - k)));
    });
  }

  /** 光の 葉っぱが 1枚 くるくる 回り ながら うずを 巻いて 舞い上がる */
  private fxLeaf(x: number, z: number, color: number): void {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.75), this.fxMat('leaf', color));
    m.renderOrder = 6;
    const life = 1.4 + Math.random() * 0.6;
    const ph = Math.random() * Math.PI * 2;
    const rad = 0.3 + Math.random() * 0.4;
    const spin = (Math.random() < 0.5 ? -1 : 1) * (4 + Math.random() * 4);
    this.addFx(m, life, (k) => {
      const t = k * life;
      m.position.set(x + Math.cos(ph + t * 3) * rad, 0.2 + t * 1.6, z + Math.sin(ph + t * 3) * rad);
      m.quaternion.copy(this.camera.quaternion);
      m.rotateZ(t * spin);
      m.scale.setScalar(0.8 + 0.4 * Math.sin(t * 6));
      (m.material as THREE.MeshBasicMaterial).opacity = k < 0.15 ? k / 0.15 : Math.max(0, 1 - (k - 0.15) / 0.85);
    });
  }

  /** 地面から 岩が 突き上がって くずれる(はば W の 中に 3つ・delay 秒 あとに) */
  private fxRocks(x: number, z: number, W: number, delay: number, dir = 0): void {
    const life = 0.55;
    for (let j = 0; j < 3; j++) {
      const off = (j - 1) * W * 0.32 + (Math.random() - 0.5) * 0.2;
      const size = 0.22 + Math.random() * 0.16 + (j === 1 ? 0.1 : 0);
      const m = new THREE.Mesh(new THREE.DodecahedronGeometry(size, 0), new THREE.MeshStandardMaterial({ color: 0x6a5a4a, emissive: 0x3a1a08, emissiveIntensity: 0.6, roughness: 0.9, flatShading: true, transparent: true }));
      m.renderOrder = 5;
      const rx = Math.random() * 3;
      const rz = Math.random() * 3;
      this.addFx(m, life + delay, (k) => {
        const t = k * (life + delay) - delay;
        m.visible = t > 0;
        if (t <= 0) return;
        const q = t / life;
        // ぐっと 突き上がって(はやく) ゆっくり 沈む
        const h = q < 0.25 ? q / 0.25 : 1 - (q - 0.25) / 0.75;
        // はばの 向き(進む 向きに 直角)に ならべる
        m.position.set(x - Math.sin(dir) * off, size * 0.3 + h * size * 1.6, z + Math.cos(dir) * off);
        m.rotation.set(rx + q * 2, 0, rz + q);
        (m.material as THREE.MeshStandardMaterial).opacity = q > 0.7 ? 1 - (q - 0.7) / 0.3 : 1;
      });
    }
  }

  /** 水しぶき: 水の つぶが 放物線で はねて 落ちる */
  private fxSplash(x: number, z: number, n: number, power: number): void {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = (0.8 + Math.random() * 1.4) * power;
      const up = (2.5 + Math.random() * 2.5) * power;
      const life = 0.45 + Math.random() * 0.25;
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.07 + Math.random() * 0.06, 8, 6), new THREE.MeshBasicMaterial({ color: Math.random() < 0.6 ? 0x8ad8ff : 0xe8f8ff, transparent: true, opacity: 0.9, depthWrite: false }));
      m.renderOrder = 6;
      this.addFx(m, life, (k) => {
        const t = k * life;
        m.position.set(x + Math.cos(a) * sp * t, 0.15 + up * t - 9 * t * t, z + Math.sin(a) * sp * t);
        m.scale.set(1, 1.4, 1);
        if (m.position.y < 0.05) m.visible = false;
      });
    }
  }

  /** 雷が 1本 落ちる: 太い いなずま(黄)＋白い 芯＋光の 柱・地面で はじける 輪と 火花 */
  private thunderStrike(x: number, z: number): void {
    const y = 3.4;
    this.fxBill('bolt', 0xffe24a, x, y, z, 7, 0.2, 0, 0, 0.55);
    this.fxBill('bolt', 0xffffff, x + 0.08, y, z, 6.6, 0.14, 0, 0.02, 0.32);
    this.fxColumn(x, z, 0.32, 7, 0xfff0a0, 0.16);
    this.fxBill('burst', 0xffffff, x, 0.5, z, 2.2, 0.18, 0.6);
    this.fxBill('spark', 0xffe24a, x, 0.6, z, 2.8, 0.28, 0.7);
    this.fxGround('ring', 0xffe24a, x, z, 2.8, 0.32, 0.85);
    if (Math.random() < 0.5) this.atkShake(0.16);
  }

  /** 当たる 扇(または 円)の 中を うすく ぬる 光。外がわ = 届く 長さ・左右 ±arc(PI で 円) */
  private fxSector(x: number, z: number, dir: number, range: number, arc: number, color: number, life: number): void {
    const geo = new THREE.CircleGeometry(range, 40, -arc, arc * 2);
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.28, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const m = new THREE.Mesh(geo, mat);
    m.rotation.x = -Math.PI / 2;
    const g = new THREE.Group();
    g.add(m);
    g.position.set(x, 0.12, z);
    g.rotation.y = -dir;
    g.renderOrder = 5;
    this.addFx(g, life, (k) => {
      mat.opacity = 0.28 * (k < 0.2 ? k / 0.2 : Math.max(0, 1 - (k - 0.2) / 0.8));
    });
  }

  /**
   * 突きの 光: はば 一定の まっすぐな 光の 帯(当たる 帯と 同じ)で、先が とがる。
   * 手もと(0.4)から 届く 長さ まで すっと のびて 消える
   */
  private fxThrust(x: number, z: number, dir: number, len: number, hw: number, color: number, life: number): void {
    // hw = 帯の 半分の はば(ランクで 太く なる)
    const g = new THREE.Group();
    const tipL = Math.min(0.9, len * 0.3);
    for (const [col, w, op] of [[color, hw, 0.55], [0xffffff, hw * 0.35, 0.95]] as const) {
      const x0 = 0.4;
      const x1 = len - tipL;
      const geo = new THREE.BufferGeometry();
      // 帯(四角) + 先の とがり(三角)
      geo.setAttribute('position', new THREE.Float32BufferAttribute([x0, 0, -w, x1, 0, -w, x1, 0, w, x0, 0, w, len, 0, 0], 3));
      geo.setIndex([0, 2, 1, 0, 3, 2, 1, 2, 4]);
      const mat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
      mat.color.multiplyScalar(1.4);
      g.add(new THREE.Mesh(geo, mat));
    }
    g.position.set(x, 0.55, z);
    g.rotation.y = -dir;
    g.renderOrder = 6;
    this.addFx(g, life, (k) => {
      g.scale.set(Math.min(1, 0.3 + k * 3), 1, 1);
      const op = k < 0.3 ? 1 : Math.max(0, 1 - (k - 0.3) / 0.7);
      g.children.forEach((o, i) => (((o as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = (i ? 0.95 : 0.55) * op));
    });
    this.fxBill('star', 0xffd8f8, x + Math.cos(dir) * len, 0.6, z + Math.sin(dir) * len, 0.9, life, 0.5, life * 0.25);
  }

  /** 武器ごとの 通常攻撃の 光(1発めから ちがいが 分かる ように。2026-11-28)【仮】 */
  private weaponJabFx(e: Extract<AdvEvent, { kind: 'jab' }>, r0: number): void {
    // グローブの ランクが 高いと 光も 大きく
    const k = e.fx ?? 1;
    const r = r0 * k;
    const hx = e.x + Math.cos(e.dir) * r * 1.1;
    const hz = e.z + Math.sin(e.dir) * r * 1.1;
    switch (e.weapon) {
      case '鉄骨ブレード': // 重い: けむりと ゆれ
        this.fxBill('smoke', 0xc0a890, hx, 0.4, hz, 1.4, 0.35, 0.6);
        this.atkShake(0.12);
        break;
      case '雷刃': // 小さな いなずま
        this.fxBill('bolt', 0xffe880, hx, 1.0, hz, 1.2, 0.14, 0.4, 0, 2 / 3);
        break;
      case 'スパイクナックル': // 赤い トゲの 火花
        this.fxBill('star', 0xff3a3a, hx, 0.9, hz, 1.1 * k, 0.18, 0.6);
        break;
      case 'ボクサーラップ': // 速い 小さな 火花が 2つ
        this.fxBill('spark', 0xd8ff8a, hx + Math.cos(e.dir) * 0.3, 1.0, hz + Math.sin(e.dir) * 0.3, 0.8 * k, 0.12, 0.5, 0.04);
        break;
      case 'ブルドッグガントレット': // 足もとに 衝撃の 輪
        this.fxGround('ring', 0xd0d0e0, hx, hz, 2.2 * k, 0.3, 0.7);
        this.atkShake(0.1);
        break;
      case '紅蓮剣': // 炎の 火の粉
        this.fxBill('ex_fire', 0xff5a1a, hx, 0.9, hz, 1.3 * k, 0.22, 0.5);
        break;
      case '爆炎ナックル':
        this.fxBill('burst', 0xff7a2a, hx, 0.9, hz, 1.4 * k, 0.2, 0.5);
        break;
      case '冥王の拳':
        this.fxBill('smoke', 0x2a1040, hx, 0.7, hz, 1.4 * k, 0.3, 0.6);
        this.fxBill('star', 0xb06aff, hx, 0.9, hz, 1.0 * k, 0.2, 0.6);
        break;
      case 'キングフィスト': // 金の 光の 玉
        this.fxBill('burst', 0xffd23a, hx, 0.9, hz, 1.6 * k, 0.2, 0.5);
        break;
    }
  }

  /** 武器の さいごの 一撃の 光(2026-11-28)【仮】 */
  private weaponFx(e: Extract<AdvEvent, { kind: 'mobFx' }>): void {
    const fx = e.x + Math.cos(e.dir);
    const fz = e.z + Math.sin(e.dir);
    switch (e.style) {
      case 'wslam': // 鉄骨ブレード: オレンジの 地割れの 輪と けむり
        this.fxGround('ring', 0xff9a3a, e.x, e.z, e.r * 2, 0.4, 0.7);
        this.fxBill('smoke', 0xc0a890, e.x, 0.4, e.z, 2.2, 0.45, 0.6);
        this.fxBill('spark', 0xffc080, e.x, 0.6, e.z, 2.0, 0.25, 0.5);
        this.atkShake(0.35);
        break;
      case 'wpierce': // ネオンレイピア: 3段めの 突き(当たる 細い 扇と 同じ くさび)
        this.fxThrust(e.x, e.z, e.dir, e.r + ADV.mob.r, e.arc || 0.35, 0xff4ae8, 0.14);
        break;
      case 'wspin': // ムーンエッジ: 当たる 円 ぜんぶを うすく ぬり、ふちを 三日月の 光が ぐるっと 回る
        this.fxSector(e.x, e.z, e.dir, e.r + ADV.mob.r, Math.PI, 0xc8d8ff, 0.3);
        for (let i = 0; i < 4; i++) this.fxArc(e.x, e.z, e.dir + (i * Math.PI) / 2, e.r + ADV.mob.r, Math.PI / 4, 0xc8d8ff, 1, 0.24, i * 0.04);
        this.atkShake(0.2);
        break;
      case 'wbolt': // 雷刃: 敵に 雷
        this.fxBill('bolt', 0xffe880, e.x, 2.6, e.z, 5.2, 0.25, 0, 0, 2 / 3);
        this.fxBill('burst', 0xffe24a, e.x, 0.8, e.z, 1.8, 0.25, 0.6);
        this.atkShake(0.2);
        break;
      case 'wbleed': // スパイクナックル: 赤い 火花
        this.fxBill('spark', 0xff4a4a, e.x, 1.0, e.z, 1.6, 0.25, 0.6);
        break;
      case 'wupper': // ボクサーラップ: 前に 黄緑の 光の 柱
        this.fxBill('pillar', 0xa8ff5a, fx + Math.cos(e.dir) * 0.3, 1.4, fz + Math.sin(e.dir) * 0.3, 2.8, 0.3, 0.3, 0, 2 / 3);
        this.fxBill('spark', 0xffffff, fx, 1.0, fz, 1.6, 0.2, 0.6);
        this.atkShake(0.2);
        break;
      // ---- ガチャの 武器(炎・闇) ----
      case 'wblast': // 爆炎ナックル: 当たった 所で 小さな 爆発
        this.fxBill('burst', 0xff7a2a, e.x, 0.9, e.z, 1.8, 0.25, 0.6);
        this.fxBill('ex_fire', 0xff5a1a, e.x, 0.8, e.z, 1.4, 0.3, 0.5);
        break;
      case 'wflame': // 紅蓮剣: 足もとから 炎の 輪
        this.fxGround('ring', 0xff5a1a, e.x, e.z, e.r * 2.4, 0.35, 0.8);
        this.fxBill('pillar', 0xff7a2a, e.x + Math.cos(e.dir) * 1.2, 1.4, e.z + Math.sin(e.dir) * 1.2, 2.6, 0.3, 0.3, 0, 2 / 3);
        this.atkShake(0.25);
        break;
      case 'wshadow': { // 黒影刃: 自分から 敵へ 影の すじが のびて、敵の 所で 紫の 斬撃が クロス
        const px = e.x - Math.cos(e.dir) * e.r;
        const pz = e.z - Math.sin(e.dir) * e.r;
        const n = Math.max(3, Math.round(e.r / 0.7));
        for (let i = 1; i <= n; i++) {
          const d = (e.r * i) / n;
          this.fxBill('smoke', 0x3a1060, px + Math.cos(e.dir) * d, 0.7, pz + Math.sin(e.dir) * d, 0.7, 0.3, 0.3, i * 0.012);
        }
        this.fxSlash(e.x - Math.cos(e.dir) * 0.9, e.z - Math.sin(e.dir) * 0.9, e.dir + 0.8, 1.9, 0xc07aff, 1, 0.26, 0.05);
        this.fxSlash(e.x - Math.cos(e.dir) * 0.9, e.z - Math.sin(e.dir) * 0.9, e.dir - 0.8, 1.9, 0x7a3aff, -1, 0.26, 0.09);
        this.fxBill('star', 0xe0c0ff, e.x, 1.0, e.z, 1.6, 0.22, 0.6, 0.06);
        this.atkShake(0.2);
        break;
      }
      case 'weruption': // 爆炎ナックル: 大爆発(炎の 柱・大きな 輪・火花)
        // 2026-11-28 企画者「3段目の 柱は 三角 じゃなくて 円の 柱」→ 丸い 炎の 柱(外 オレンジ・内 黄色)
        this.fxColumn(e.x, e.z, 1.3, 5.0, 0xff5a1a, 0.5);
        this.fxColumn(e.x, e.z, 0.7, 5.6, 0xffd060, 0.42);
        this.fxBill('burst', 0xffb03a, e.x, 1.0, e.z, e.r * 1.6, 0.4, 0.7);
        this.fxBill('ex_fire', 0xff4a1a, e.x, 0.8, e.z, e.r * 1.3, 0.45, 0.6);
        this.fxGround('ring', 0xff6a1a, e.x, e.z, e.r * 2.2, 0.45, 0.9);
        this.atkShake(0.5);
        break;
      case 'wabyss': // 冥王の拳: 闇の 渦(紫の 輪が 外から 内へ・黒い けむり・星)
        this.fxGround('ring', 0x9a4aff, e.x, e.z, e.r * 2.2, 0.45, -0.6, 3);
        this.fxGround('ring', 0x4a1a8a, e.x, e.z, e.r * 1.4, 0.5, -0.8, -3);
        this.fxBill('smoke', 0x1a0830, e.x, 0.8, e.z, e.r * 1.2, 0.5, 0.4);
        this.fxBill('star', 0xd0a0ff, e.x, 1.0, e.z, 2.4, 0.3, 0.6, 0.15);
        this.atkShake(0.45);
        break;
      case 'wquake': // ブルドッグガントレット: 灰色の 大きな 輪と けむり
        this.fxGround('ring', 0xd0d0e0, e.x, e.z, e.r * 2, 0.4, 0.8);
        this.fxBill('smoke', 0xb8b8c8, e.x, 0.4, e.z, 2.8, 0.45, 0.6);
        this.atkShake(0.4);
        break;
    }
  }

  /** 技が 当たった(擬人化RPG): 属性の 爆発 */
  private rpgHit(x: number, z: number, crit: boolean): void {
    const recent = performance.now() / 1000 - this.lastEl.t < 0.8;
    const el = recent ? this.lastEl.el : '無';
    this.fxBill(recent ? this.exName(el) : 'spark', recent ? this.exColor(el) : 0xffe8c0, x, 1.0, z, crit ? 1.8 : recent ? 2.2 : 1.0, 0.25, 0.5);
  }

  /** 技の ため: 足もとに 魔法陣(攻撃 = とがった 陣・回復や 守り = 花の 陣)が 回りながら 広がる */
  private rpgCast(s: AdvState, dt: number): void {
    const p = s.player;
    const tc = p.act === 'tech' && !p.struck ? s.techs[s.techSlot] : null;
    if (!tc) {
      if (this.castObj) this.castObj.visible = false;
      return;
    }
    const self = SELF_KINDS.has(tc.kind);
    const tex = self ? 'circle_sup' : 'circle_atk';
    if (!this.castObj) {
      this.castObj = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.fxMat(tex, 0xffffff));
      this.castObj.rotation.x = -Math.PI / 2;
      this.castObj.renderOrder = 3;
      this.scene.add(this.castObj);
    }
    const m = this.castObj;
    const mat = m.material as THREE.MeshBasicMaterial;
    mat.map = this.fxTex(tex);
    mat.color.setHex(self ? 0x9affc0 : EL_HEX[tc.element] ?? 0xffffff);
    const w = Math.min(1, p.actT / Math.max(0.05, techWindup(tc.kind, tc.id)));
    m.visible = true;
    m.position.set(p.x, 0.07, p.z);
    m.rotation.z += dt * 2.5;
    m.scale.setScalar(2.0 + w * 2.0);
    mat.opacity = 0.5 + w * 0.5;
  }

  /** 技(擬人化RPG): 形ごとの 演出(拳闘士の 試作) */
  private rpgTechFx(e: Extract<AdvEvent, { kind: 'tech' }>, s: AdvState): void {
    const tc = s.techs[e.slot];
    let name = '';
    try {
      name = tc ? getTech(tc.id).name : '';
    } catch {
      name = '';
    }
    // 2026-11-26 企画者「技名は 叫ばなくて 良い」→ 出さない
    void name;
    this.lastEl = { el: e.element, t: performance.now() / 1000 };
    const c = EL_HEX[e.element] ?? 0xffffff;
    const ex = this.exName(e.element);
    const exC = this.exColor(e.element);
    const dir = e.dir;
    switch (e.fx) {
      // ===== ネクロマンサーの 技(2026-11-30 PUNI) =====
      case 'summon':
        // 地面に 紫の 魔法陣 → 手下が わき出る
        this.fxGround('circle_atk', 0x9a5aff, e.tx, e.tz, 1.6 * e.r, 0.7, 0.3, 2, 0, 0.8);
        this.fxBill('smoke', 0x5a2a8a, e.tx, 0.7, e.tz, 1.2 * e.r, 0.6, 0.6);
        break;
      case 'curse':
        // 呪い: 黒紫の 輪が 広がり、敵の 上に どくろ色の けむり
        this.fxGround('ring', 0x8a3aff, e.x, e.z, e.r * 2, 0.6, 0.9);
        this.fxGround('circle_atk', 0x5a1a8a, e.x, e.z, e.r * 2, 0.7, 0.2, -1.5, 0, 0.7);
        for (let i = 0; i < 6; i++) this.fxBill('smoke', 0x2a0a3a, e.x + (Math.random() - 0.5) * e.r * 1.4, 0.8, e.z + (Math.random() - 0.5) * e.r * 1.4, 1.6, 0.7, 0.5, i * 0.05);
        this.atkShake(0.15);
        break;
      // ===== 僧侶の 技(2026-11-29 MOFU) =====
      case 'healorb':
        this.fxBill('burst', 0x5aff8a, e.x, 1.4, e.z, 1.6, 0.3, 0.6);
        break;
      case 'cradle':
        // 花嵐のゆりかご: 花びらの 渦が まとわりつく
        this.fxGround('ring', 0xff9ad8, e.x, e.z, 3, 0.5, 0.8, 2);
        for (let i = 0; i < 10; i++) this.fxLeaf(e.x + (Math.random() - 0.5) * 1.2, e.z + (Math.random() - 0.5) * 1.2, 0xff9ad8);
        break;
      case 'revive':
        // 天から 金の 光の 柱・金の 輪
        this.fxColumn(e.x, e.z, 0.9, 7, 0xffe08a, 0.6);
        this.fxGround('ring', 0xffe08a, e.x, e.z, 3.4, 0.6, 0.8);
        this.fxBill('star', 0xffffff, e.x, 2.2, e.z, 2.2, 0.5, 0.6);
        break;
      // ===== 魔法使いの 技(2026-11-29 KLAK) =====
      case 'orb':
      case 'missile':
      case 'bomb':
        // 手もとに 魔法陣の 光
        this.fxBill('burst', c, e.x + Math.cos(dir) * 0.8, 1.0, e.z + Math.sin(dir) * 0.8, 1.3, 0.18, 0.5);
        this.fxGround('ring', c, e.x, e.z, 2.2, 0.3, 0.6);
        break;
      case 'meteor':
      case 'lockon':
        // 杖を かかげる: 頭の 上に 光
        this.fxBill('star', c, e.x, 2.6, e.z, 1.6, 0.35, 0.5);
        break;
      case 'manaburst':
        // まわりに 大爆発(ためた ぶん 大きい)
        this.fxGround('ring', c, e.x, e.z, e.r * 2.2, 0.45, 0.9);
        this.fxGround('ring', 0xffffff, e.x, e.z, e.r * 1.4, 0.3, 0.9);
        this.fxBill('burst', c, e.x, 1.0, e.z, e.r * 1.4, 0.4, 0.7);
        this.atkShake(0.2 + e.r * 0.05);
        break;
      // ===== 弓矢の 技(2026-11-28 SNEK) =====
      case 'arrow1':
      case 'volley':
      case 'backstep':
        // 矢 そのものが 見える。弓を 放つ 手もとに 光
        this.fxBill('burst', c, e.x + Math.cos(dir) * 0.8, 0.9, e.z + Math.sin(dir) * 0.8, 1.1, 0.16, 0.5);
        if (e.fx === 'backstep') this.fxBill('smoke', 0x8a7a9a, e.x, 0.4, e.z, 1.4, 0.4, 0.6);
        break;
      case 'rain':
        // ねらった 所に 紫の 魔法陣(回る)と 毒の きり。ここに 矢が ふる
        this.fxGround('circle_atk', 0xb06aff, e.tx, e.tz, e.r * 2.2, 1.0, 0.1, 1.2, 0, 0.75);
        this.fxGround('ring', 0xffffff, e.tx, e.tz, e.r * 2, 0.3, 0.3, 0, 0, 0.6);
        for (let i = 0; i < 4; i++) this.fxBill('smoke', 0x6a3a9a, e.tx + (Math.random() - 0.5) * e.r, 0.5, e.tz + (Math.random() - 0.5) * e.r, e.r * 0.9, 1.0, 0.5, i * 0.1);
        // 空へ 矢を 放つ 光
        this.fxBill('burst', c, e.x, 1.6, e.z, 1.4, 0.25, 0.6);
        break;
      case 'shadowstep':
        // 見切りの影: 立って いた 所に 黒い 影と けむり・進む 先へ 紫の すじ
        this.fxBill('smoke', 0x2a1040, e.x, 0.8, e.z, 1.8, 0.45, 0.4);
        for (let i = 1; i <= 4; i++) this.fxBill('smoke', 0x5a2a8a, e.x + Math.cos(dir) * i * 1.2, 0.8, e.z + Math.sin(dir) * i * 1.2, 1.1, 0.3, 0.3, i * 0.04);
        break;
      case 'waterdrop': {
        // 大きな 水の かたまりが 落ちて ばしゃっと はじける: 水しぶき・大きな 波紋 2重・水けむり
        const ball = new THREE.Mesh(new THREE.SphereGeometry(0.55, 20, 14), new THREE.MeshBasicMaterial({ color: 0x5ac8ff, transparent: true, opacity: 0.75, depthWrite: false }));
        const shine = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xe0f8ff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
        shine.scale.setScalar(0.5);
        shine.position.set(-0.18, 0.2, 0.25);
        const bg = new THREE.Group();
        bg.add(ball, shine);
        const tx = e.tx;
        const tz = e.tz;
        const rr = e.r;
        let done = false;
        this.addFx(bg, 0.28, (k) => {
          bg.position.set(tx, 4 * (1 - k * k), tz);
          bg.scale.set(1 - k * 0.2, 1 + k * 0.4, 1 - k * 0.2);
          if (k >= 1 && !done) {
            done = true;
            this.fxSplash(tx, tz, 14, 1.6);
            this.fxGround('ring', 0x9ae8ff, tx, tz, rr * 2.2, 0.5, 0.9);
            this.fxGround('ring', 0x3ab8ff, tx, tz, rr * 1.4, 0.6, 1.0, 0, 0, 0.8);
            this.fxBill('smoke', 0xc8f0ff, tx, 0.5, tz, rr * 1.6, 0.5, 0.6);
          }
        });
        break;
      }
      case 'tidewall':
        // 潮の壁を 立てる: 足もとから 水が ふき上がる
        this.fxSplash(e.tx, e.tz, 10, 1.4);
        this.fxGround('ring', 0x7ad8ff, e.tx, e.tz, 2.8, 0.4, 0.9);
        break;
      case 'frostorb':
        this.fxBill('spark', 0xbfefff, e.x + Math.cos(dir) * 0.8, 1.0, e.z + Math.sin(dir) * 0.8, 1.4, 0.22, 0.5);
        break;
      case 'icefield':
      case 'blizzard':
        // 氷の 魔法陣が 光る
        this.fxGround('circle_atk', 0x9ae8ff, e.tx, e.tz, e.r * 2.3, 0.8, 0.2, 1.5);
        this.fxBill('burst', 0xd8f4ff, e.tx, 0.6, e.tz, e.r * 1.6, 0.35, 0.6);
        if (e.fx === 'blizzard') this.atkShake(0.2);
        break;
      case 'abszero': {
        // アブソリュートゼロ(2026-11-30 企画者「もう少し 氷っぽい エフェクト」):
        // 足もとから 白い 霜が 一気に 広がり、氷の とげが 内から 外へ 3重に 突き出して くだける・まん中に 大きな 氷の 結晶・雪と 氷の かけらが 舞う
        const R = e.r;
        const frost = new THREE.Mesh(new THREE.CircleGeometry(1, 48), new THREE.MeshBasicMaterial({ map: glowTexture(), color: 0xeefaff, transparent: true, opacity: 0.85, depthWrite: false }));
        frost.rotation.x = -Math.PI / 2;
        frost.position.set(e.x, 0.04, e.z);
        this.addFx(frost, 1.8, (k) => {
          frost.scale.setScalar(R * Math.min(1, k * 6));
          (frost.material as THREE.MeshBasicMaterial).opacity = 0.85 * (k > 0.6 ? 1 - (k - 0.6) / 0.4 : 1);
        });
        const im = new THREE.MeshStandardMaterial({ color: 0xd8f6ff, emissive: 0x6ac8ff, emissiveIntensity: 0.6, transparent: true, opacity: 0.9, roughness: 0.05, metalness: 0.3, flatShading: true });
        for (const [ring, n, h] of [[0.3, 7, 1.3], [0.62, 11, 1.0], [0.92, 16, 0.75]] as const) {
          for (let i = 0; i < n; i++) {
            const a = (i / n) * Math.PI * 2 + Math.random() * 0.3;
            const d = R * ring;
            const sp = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), im.clone());
            const hh = h * (0.8 + Math.random() * 0.5);
            const tilt = 0.25 + Math.random() * 0.25;
            const delay = ring * 0.22;
            const sx = e.x + Math.cos(a) * d;
            const sz = e.z + Math.sin(a) * d;
            sp.visible = false;
            const life = 1.3;
            this.addFx(sp, life + delay, (k) => {
              const t = k * (life + delay) - delay;
              sp.visible = t > 0;
              if (t <= 0) return;
              const q = t / life;
              const up = Math.min(1, q * 7);
              sp.scale.set(1, hh * 4 * up, 1);
              sp.position.set(sx, hh * 0.4 * up, sz);
              sp.rotation.set(Math.sin(a) * tilt, 0, -Math.cos(a) * tilt);
              (sp.material as THREE.MeshStandardMaterial).opacity = q > 0.7 ? 0.9 * (1 - (q - 0.7) / 0.3) : 0.9;
            });
            // とげが くだける 時の 氷の かけら
            if (Math.random() < 0.5) this.fxBill('spark', 0xe0f8ff, sx, 0.6 + Math.random() * 0.8, sz, 0.5, 0.35, 0.3, delay + 0.9);
          }
        }
        // まん中の 大きな 氷の 結晶
        for (let i = 0; i < 4; i++) {
          const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.4, 0), im.clone());
          const a = (i / 4) * Math.PI * 2;
          const life = 1.5;
          this.addFx(c, life, (k) => {
            const up = Math.min(1, k * 6);
            c.scale.set(1, 3.2 * up, 1);
            c.position.set(e.x + Math.cos(a) * 0.35, 1.1 * up, e.z + Math.sin(a) * 0.35);
            c.rotation.set(Math.sin(a) * 0.3, a, -Math.cos(a) * 0.3);
            (c.material as THREE.MeshStandardMaterial).opacity = k > 0.75 ? 0.9 * (1 - (k - 0.75) / 0.25) : 0.9;
          });
        }
        // 雪と 冷たい きり
        for (let i = 0; i < 24; i++) {
          const a = Math.random() * Math.PI * 2;
          const d = Math.sqrt(Math.random()) * R;
          this.fxBill('spark', 0xffffff, e.x + Math.cos(a) * d, 0.5 + Math.random() * 2.5, e.z + Math.sin(a) * d, 0.35, 0.9, 0.2, Math.random() * 0.5);
        }
        this.fxBill('burst', 0xffffff, e.x, 1.2, e.z, R * 1.2, 0.25, 0.6);
        this.fxGround('circle_atk', 0xbfefff, e.x, e.z, e.r * 2.2, 1.0, 0.1, 1);
        this.fxGround('ring', 0xffffff, e.x, e.z, e.r * 2, 0.5, 0.95);
        this.fxGround('ring', 0x7ad8ff, e.x, e.z, e.r * 1.6, 0.6, 0.95, 0, 0, 0.8);
        this.fxBill('burst', 0xe8f8ff, e.x, 1.0, e.z, e.r * 1.4, 0.4, 0.6);
        for (let i = 0; i < 14; i++) {
          const a = (i / 14) * Math.PI * 2;
          this.fxBill('smoke', 0xe8f8ff, e.x + Math.cos(a) * e.r * 0.7, 0.4, e.z + Math.sin(a) * e.r * 0.7, 1.6, 0.6, 0.6, 0.05);
        }
        this.atkShake(0.45);
        break;
      }
      case 'slideshot':
        // スライドショット: すべり 出す 所に 雷の 火花
        this.fxBill('ex_thunder', 0xffe24a, e.x, 0.8, e.z, 1.6, 0.25, 0.5);
        this.fxGround('ring', 0xffe24a, e.x, e.z, 1.8, 0.25, 0.8);
        break;
      case 'chainbolt':
        this.fxBill('spark', 0xffe24a, e.x + Math.cos(dir) * 0.8, 1.0, e.z + Math.sin(dir) * 0.8, 1.6, 0.2, 0.5);
        break;
      case 'thunderrain':
        // ヴァイガルドライブ: ねらった 所に 雷雲の 陣
        this.fxGround('circle_atk', 0xffe24a, e.tx, e.tz, e.r * 2.2, 1.2, 0.2, 1.5);
        this.fxGround('ring', 0xffe24a, e.tx, e.tz, e.r * 2, 1.0, 0.1, 0, 0, 0.7);
        break;
      case 'lightwolf':
        // 光狼のキバ: 手もとで 光が はじけ、狼の 遠ぼえの ような 輪
        this.fxBill('burst', 0xbfefff, e.x + Math.cos(dir) * 0.9, 1.0, e.z + Math.sin(dir) * 0.9, 2.6, 0.3, 0.6);
        this.fxGround('ring', 0x9ae8ff, e.x, e.z, 3.4, 0.4, 0.85);
        this.atkShake(0.25);
        break;
      case 'fist3':
        // 巨拳三連弾: 足を ふんばって 気を ためる(足もとに オレンジの 輪)
        this.fxGround('circle_atk', 0xff9a3a, e.x, e.z, 3.2, 0.9, 0.25, 1.5);
        this.fxBill('burst', 0xffa040, e.x, 1.0, e.z, 2.0, 0.3, 0.5);
        break;
      case 'fireball':
        // 爆炎ブレス: 口もとで 炎が はじける
        this.fxBill('burst', 0xff7a1a, e.x + Math.cos(dir) * 1.0, 1.0, e.z + Math.sin(dir) * 1.0, 2.4, 0.25, 0.6);
        this.fxBill('flame', 0xff4a1a, e.x + Math.cos(dir) * 1.2, 1.0, e.z + Math.sin(dir) * 1.2, 1.6, 0.3, 0.5, 0, 0.7);
        this.atkShake(0.15);
        break;
      case 'kingclaw':
        // 王者の爪: 剣に 炎が 宿る(足もとに 炎の 陣・炎の 柱)
        this.fxGround('circle_atk', 0xff5a1a, e.x, e.z, 3.6, 1.0, 0.25, 2);
        this.fxColumn(e.x, e.z, 0.7, 4, 0xff6a1a, 0.6);
        for (let i = 0; i < 6; i++) this.fxBill('flame', i % 2 ? 0xff3a0a : 0xffa03a, e.x + (Math.random() - 0.5) * 1.4, 0.6 + Math.random() * 0.8, e.z + (Math.random() - 0.5) * 1.4, 1.3, 0.5, 0.4, i * 0.05, 0.6);
        break;
      case 'poisondrop':
        // 毒の しずくが 空から 落ちて はじける
        this.fxBill('flame', 0x7aff3a, e.tx, 2.2, e.tz, 1.2, 0.25, 0.2, 0, 0.6);
        this.fxBill('burst', 0x9aff5a, e.tx, 0.4, e.tz, e.r * 1.2, 0.35, 0.7, 0.2);
        this.fxGround('ring', 0x7aff3a, e.tx, e.tz, e.r * 2.1, 0.45, 0.85, 0, 0, 0.9);
        break;
      case 'trap':
        // 罠を しかける: 置いた 所に 光
        this.fxBill('spark', 0xd8a0ff, e.tx, 0.4, e.tz, 1.2, 0.3, 0.5);
        break;
      case 'charged':
        // 引きしぼって 放つ: 手もとで 大きく はじける(ためきると もっと 大きく)
        this.fxBill('burst', c, e.x + Math.cos(dir) * 0.9, 0.9, e.z + Math.sin(dir) * 0.9, 1.6 + e.r * 1.6, 0.25, 0.6);
        this.fxGround('ring', c, e.x + Math.cos(dir) * 0.9, e.z + Math.sin(dir) * 0.9, 1.6 + e.r * 2, 0.3, 0.8);
        if (e.r >= 1) this.atkShake(0.3);
        break;
      // ===== 拳闘士の 技(2026-11-28 技ごとに ちがう 見た目) =====
      case 'jabs':
        // 小さな 火花が 左右 交互に 2つ
        for (let i = 0; i < 2; i++) this.fxBill('spark', i ? c : 0xffffff, e.x + Math.cos(dir + (i ? -0.25 : 0.25)) * 1.2, 0.9, e.z + Math.sin(dir + (i ? -0.25 : 0.25)) * 1.2, 0.9, 0.14, 0.5, i * 0.07);
        break;
      case 'tackle': {
        // 肩から ぶつかる: 走る 道に 土けむり・前に 衝撃の 輪
        for (let i = 0; i < 3; i++) this.fxBill('smoke', 0xb0a090, e.x + Math.cos(dir) * i * 1.3, 0.45, e.z + Math.sin(dir) * i * 1.3, 1.2, 0.45, 0.5, i * 0.08);
        this.fxGround('ring', 0xffffff, e.x + Math.cos(dir) * e.len, e.z + Math.sin(dir) * e.len, 2.6, 0.35, 0.8, 0, 0, 0.8);
        break;
      }
      case 'stomp':
        // 踏みつけ: 地割れの 絵・土けむり・衝撃の 輪 2重
        this.fxGround('ring', 0xffc080, e.x, e.z, e.r * 2.2, 0.5, 0.85);
        this.fxGround('ring', 0xffffff, e.x, e.z, e.r * 1.3, 0.35, 0.85);
        this.fxBill('smoke', 0xa89cb0, e.x, 0.5, e.z, e.r * 1.2, 0.6, 0.6);
        this.atkShake(0.4);
        break;
      case 'upper':
        // 打ち上げ: 前に 下から 上へ 光の 柱・星
        this.fxBill('pillar', 0xfff0c0, e.x + Math.cos(dir) * 1.3, 1.6, e.z + Math.sin(dir) * 1.3, 3.2, 0.35, 0.3, 0, 2 / 3);
        this.fxBill('star', 0xffffff, e.x + Math.cos(dir) * 1.3, 2.4, e.z + Math.sin(dir) * 1.3, 1.4, 0.4, 0.5, 0.08);
        this.atkShake(0.3);
        break;
      case 'hopcombo':
        break;
      case 'spinhook':
        this.fxGround('circle_atk', c, e.x, e.z, e.r * 1.6, 0.4, 0.3, 4);
        break;
      case 'heavy':
        // 重い ストレート: 炎の 爆発・ふき飛ばしの 衝撃(ためた ぶん 大きく。e.len = ため 0〜1)
        this.fxBill(ex, exC, e.x + Math.cos(dir) * 1.8, 1.0, e.z + Math.sin(dir) * 1.8, 2.2 + e.len * 2.2, 0.4, 0.6);
        if (e.len >= 1) this.fxGround('ring', 0xffffff, e.x, e.z, 7, 0.4, 0.9);
        this.fxGround('ring', c, e.x + Math.cos(dir) * 1.8, e.z + Math.sin(dir) * 1.8, 3.6, 0.4, 0.8);
        this.fxBill('smoke', 0x9a8a80, e.x + Math.cos(dir) * 2.6, 0.7, e.z + Math.sin(dir) * 2.6, 2.4, 0.6, 0.5, 0.05);
        this.atkShake(0.5);
        break;
      // ===== 剣士の 技(2026-11-28 拳闘士と ちがう 見た目) =====
      case 'arcslash':
        // 大きな 半円の 斬撃(白い 芯 + 雷の 色)
        this.fxSlash(e.x, e.z, dir, e.r, c, 1, 0.26);
        this.fxSlash(e.x, e.z, dir, e.r * 0.95, 0xffffff, 1, 0.22, 0.03);
        this.fxGround('ring', c, e.x + Math.cos(dir) * e.r * 0.5, e.z + Math.sin(dir) * e.r * 0.5, e.r * 1.4, 0.3, 0.6, 0, 0, 0.4);
        break;
      case 'dashcut': {
        // 踏みこみ: 足もとに けむり・走る 道に 細い 光
        this.fxBill('smoke', 0xc0c8e0, e.x, 0.4, e.z, 1.4, 0.4, 0.5);
        const m = new THREE.Mesh(new THREE.PlaneGeometry(Math.max(0.5, e.len), 0.22), this.fxMat('slash', c));
        m.rotation.x = -Math.PI / 2;
        m.rotation.z = -dir;
        m.position.set(e.x + Math.cos(dir) * e.len / 2, 0.4, e.z + Math.sin(dir) * e.len / 2);
        this.addFx(m, 0.35, (k) => ((m.material as THREE.MeshBasicMaterial).opacity = 1 - k));
        break;
      }
      case 'through': {
        // 走った 道に 雷の 線と 残像の 斬撃
        const m = new THREE.Mesh(new THREE.PlaneGeometry(e.len, 0.35), this.fxMat('slash', c));
        m.rotation.x = -Math.PI / 2;
        m.rotation.z = -dir;
        m.position.set(e.x + Math.cos(dir) * e.len / 2, 0.5, e.z + Math.sin(dir) * e.len / 2);
        this.addFx(m, 0.45, (k) => ((m.material as THREE.MeshBasicMaterial).opacity = 1 - k));
        for (let i = 1; i <= 3; i++) this.fxSlash(e.x + Math.cos(dir) * e.len * (i / 3.5), e.z + Math.sin(dir) * e.len * (i / 3.5), dir + Math.PI / 2, 1.3, i % 2 ? 0xffffff : c, i % 2 ? 1 : -1, 0.22, i * 0.06);
        break;
      }
      case 'thrust': {
        // 細く 鋭い 突きの 光(先が とがる)・先で 火花
        const g = new THREE.Group();
        const core = new THREE.Mesh(new THREE.PlaneGeometry(e.len, e.r * 0.5), this.glowMat(0xffffff, 1, THREE.DoubleSide));
        const glow = new THREE.Mesh(new THREE.PlaneGeometry(e.len, e.r * 1.4), this.glowMat(c, 0.7, THREE.DoubleSide));
        for (const m of [glow, core]) {
          m.rotation.x = -Math.PI / 2;
          m.position.x = e.len / 2;
          g.add(m);
        }
        g.rotation.y = -dir;
        g.position.set(e.x, 0.9, e.z);
        this.addFx(g, 0.28, (k) => {
          g.scale.set(Math.min(1, k * 4), 1, 1 - k * 0.8);
          for (const m of [glow, core]) (m.material as THREE.MeshBasicMaterial).opacity = 1 - k;
        });
        this.fxBill('spark', 0xffffff, e.x + Math.cos(dir) * e.len, 0.9, e.z + Math.sin(dir) * e.len, 1.6, 0.25, 0.5, 0.05);
        this.atkShake(0.2);
        break;
      }
      case 'flurry':
        // ねらった 所に 残像が 集まる: 青白い けむり・回る 雷の 輪・キラリ
        this.fxBill('smoke', 0xb0c0ff, e.tx, 0.8, e.tz, 2.0, 0.5, 0.4);
        this.fxGround('ring', 0xffe24a, e.tx, e.tz, 3.2, 0.6, -0.4, 2, 0, 0.8);
        this.fxBill('star', c, e.tx, 1.2, e.tz, 1.6, 0.35, 0.4);
        // 自分の 立って いた 所に 残像
        this.fxBill('smoke', 0x9ab0ff, e.x, 0.9, e.z, 1.4, 0.4, 0.4);
        break;
      case 'xcut':
        // はなれた 所に X の 斬撃 2本
        this.fxSlash(e.tx - Math.cos(dir) * e.r * 0.4, e.tz - Math.sin(dir) * e.r * 0.4, dir + Math.PI / 4, e.r * 1.1, c, 1, 0.3);
        this.fxSlash(e.tx - Math.cos(dir) * e.r * 0.4, e.tz - Math.sin(dir) * e.r * 0.4, dir - Math.PI / 4, e.r * 1.1, 0xffffff, -1, 0.3, 0.1);
        this.fxBill(ex, exC, e.tx, 1.0, e.tz, e.r * 1.2, 0.3, 0.5, 0.15);
        break;
      case 'iai':
        // ため斬り: 一瞬 画面が 止まった ように 白く 光り、巨大な 三日月が 走る
        this.fxSlash(e.x, e.z, dir, e.r, 0xffffff, -1, 0.3);
        this.fxSlash(e.x, e.z, dir, e.r * 1.05, c, -1, 0.36, 0.04);
        this.fxBill('spark', 0xffffff, e.x + Math.cos(dir) * e.r * 0.6, 1.0, e.z + Math.sin(dir) * e.r * 0.6, e.r * 1.2, 0.2, 0.6);
        this.atkShake(0.4);
        break;
      case 'skywave':
        this.fxBill('spark', 0xffffff, e.x + Math.cos(dir), 1.0, e.z + Math.sin(dir), 2.2, 0.25, 0.5);
        this.atkShake(0.3);
        break;
      case 'storm':
        // 剣を 天に かかげて 雷を 呼ぶ: 剣先から 空へ 光の 柱・雷が 落ちる 範囲を 黄色い 輪で 見せる
        this.fxGround('circle_atk', c, e.x, e.z, 3.4, 0.9, 0.3, 2);
        this.fxBill('bolt', 0xffffff, e.x, 3.4, e.z, 5.2, 0.35, 0, 0, 2 / 3);
        this.fxGround('ring', 0xffe24a, e.x, e.z, e.r * 2, 1.2, 0.15, 0, 0, 0.6);
        this.atkShake(0.3);
        break;
      case 'melee':
      case 'drain':
        this.fxSlash(e.x, e.z, dir, e.r * 1.1, c, 1, 0.28);
        this.fxSlash(e.x, e.z, dir, e.r, 0xffffff, -1, 0.24, 0.05);
        break;
      case 'combo':
        for (let i = 0; i < 4; i++) this.fxSlash(e.x, e.z, dir, e.r * (1 + i * 0.05), i % 2 ? 0xffffff : c, i % 2 ? -1 : 1, 0.2, i * 0.1);
        break;
      case 'spin':
        // 剣を 振り回す: 斬撃が まわりに 3つ + 衝撃の 輪
        for (let i = 0; i < 3; i++) this.fxSlash(e.x, e.z, dir + (i * Math.PI * 2) / 3, e.r * 0.9, i ? c : 0xffffff, 1, 0.35, i * 0.05);
        this.fxGround('ring', c, e.x, e.z, e.r * 2.2, 0.45, 0.7);
        this.fxBill(ex, exC, e.x, 0.9, e.z, e.r * 1.2, 0.35, 0.5);
        break;
      case 'rush':
        // 盾を 構えて 突っこむ: 走った あとに 煙・先で 斬撃と 火花
        this.fxBill('smoke', 0xb8b0c0, e.x - Math.cos(dir) * 0.6, 0.6, e.z - Math.sin(dir) * 0.6, 1.8, 0.5, 0.7);
        this.fxSlash(e.x + Math.cos(dir) * 2.5, e.z + Math.sin(dir) * 2.5, dir, 1.8, c, 1, 0.3, 0.12);
        this.fxBill(ex, exC, e.x + Math.cos(dir) * 3, 1.0, e.z + Math.sin(dir) * 3, 2.2, 0.35, 0.6, 0.12);
        break;
      case 'quake':
        // 剣を 地面に 叩きつける: 衝撃波の 輪 2重 + 煙 + 属性の 爆発
        this.fxGround('ring', c, e.x, e.z, e.r * 2.3, 0.55, 0.85);
        this.fxGround('ring', 0xffffff, e.x, e.z, e.r * 1.4, 0.4, 0.85);
        this.fxBill('smoke', 0x9a90a8, e.x, 0.7, e.z, e.r * 1.4, 0.7, 0.6);
        this.fxBill(ex, exC, e.x, 0.9, e.z, e.r * 1.3, 0.4, 0.6);
        this.atkShake(0.4);
        break;
      case 'drop':
        this.fxBill('pillar', c, e.tx, 1.4, e.tz, 3, 0.35, 0.3, 0, 2 / 3);
        this.fxGround('ring', c, e.tx, e.tz, e.r * 2.3, 0.5, 0.85, 0, 0, 1);
        this.fxBill(ex, exC, e.tx, 0.9, e.tz, e.r * 1.6, 0.45, 0.6, 0.05);
        this.fxBill('smoke', 0x9a90a8, e.tx, 0.6, e.tz, e.r * 1.5, 0.7, 0.6, 0.05);
        this.atkShake(0.45);
        break;
      case 'pillar':
        // 剣を 突き立てて 大きな 柱: 魔法陣 → 光の 柱 2本 → 爆発
        this.fxGround('circle_atk', c, e.tx, e.tz, e.r * 2.4, 0.9, 0.2, 1.5);
        this.fxBill('pillar', c, e.tx, e.r * 1.1, e.tz, e.r * 2.6, 0.7, 0.3, 0, 2 / 3);
        this.fxBill('pillar', 0xffffff, e.tx, e.r * 1.0, e.tz, e.r * 2.0, 0.6, 0.3, 0.08, 2 / 3);
        this.fxBill(ex, exC, e.tx, 1.0, e.tz, e.r * 2, 0.5, 0.6, 0.1);
        this.fxGround('ring', c, e.tx, e.tz, e.r * 2.4, 0.6, 0.85);
        this.atkShake(0.5);
        break;
      case 'beam':
        if (this.fist) {
          // ブロウクラッシュ(2026-11-30 企画者「分かりにくい」→ 作りなおし):
          // こぶしで 地面を なぐる → 当たる はばの 光る 地割れが 前へ 走る → 走った 所から 順に 岩が ドドドと 突き上がる → 先で 大きく はじける
          const sx = e.x + Math.cos(dir) * 0.9;
          const sz = e.z + Math.sin(dir) * 0.9;
          const W = e.r + 0.8;
          const L = e.len;
          const run = 0.32; // 先まで 走る 時間
          // なぐった 所: 大きな 衝撃
          this.fxBill('burst', 0xffe0a0, sx, 0.5, sz, 2.6, 0.25, 0.6);
          this.fxGround('ring', 0xffc060, sx, sz, 3.2, 0.4, 0.9);
          // 当たる はば: オレンジに 光る 道(前へ のびる)と まん中の 地割れ
          const lane = new THREE.Group();
          const glowM = new THREE.MeshBasicMaterial({ map: glowTexture(), color: 0xff9a3a, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
          const band = new THREE.Mesh(new THREE.PlaneGeometry(1, W).translate(0.5, 0, 0), glowM);
          band.rotation.x = -Math.PI / 2;
          const crackM = new THREE.MeshBasicMaterial({ color: 0xfff0c0, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
          const crack = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.16).translate(0.5, 0, 0), crackM);
          crack.rotation.x = -Math.PI / 2;
          crack.position.y = 0.01;
          const edgeM = new THREE.MeshBasicMaterial({ color: 0xffb050, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
          for (const sd of [-1, 1]) {
            const edge = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.07).translate(0.5, 0, 0), edgeM);
            edge.rotation.x = -Math.PI / 2;
            edge.position.set(0, 0.012, (sd * W) / 2);
            lane.add(edge);
          }
          lane.add(band, crack);
          lane.position.set(sx, 0.06, sz);
          lane.rotation.y = -dir;
          const life = 0.75;
          this.addFx(lane, life, (k) => {
            const t = k * life;
            lane.scale.x = Math.max(0.01, L * Math.min(1, t / run));
            const fade = t < run ? 1 : Math.max(0, 1 - (t - run) / (life - run));
            glowM.opacity = 0.55 * fade;
            crackM.opacity = 0.95 * fade;
            edgeM.opacity = 0.8 * fade;
          });
          // 走った 所から 順に 岩が 突き上がる・土けむり
          const n = Math.max(3, Math.round(L / 1.1));
          for (let i = 1; i <= n; i++) {
            const d = (L * i) / n;
            const px = sx + Math.cos(dir) * d;
            const pz = sz + Math.sin(dir) * d;
            const delay = run * (i / n);
            this.fxRocks(px, pz, W, delay, dir);
            this.fxBill('smoke', 0xb8a890, px, 0.5, pz, 1.6, 0.5, 0.5, delay);
            this.fxBill('spark', 0xffd080, px, 0.6, pz, 1.3, 0.2, 0.5, delay);
          }
          // 先で 大きく はじける
          const ex2 = sx + Math.cos(dir) * L;
          const ez2 = sz + Math.sin(dir) * L;
          this.fxBill('burst', 0xffc060, ex2, 0.8, ez2, 2.4, 0.3, 0.6, run);
          this.fxBill('smoke', 0xc8b8a0, ex2, 0.8, ez2, 2.6, 0.6, 0.5, run);
          this.atkShake(0.45);
          break;
        }
        this.techFx(e);
        this.fxBill('spark', c, e.x + Math.cos(dir), 1.0, e.z + Math.sin(dir), 2.2, 0.3, 0.6);
        break;
      case 'counter':
        // スウェイカウンター: 構え(花の 陣ではなく 体の まわりに 白い 輪)
        this.fxGround('ring', 0xffffff, e.x, e.z, 2.6, 0.5, 0.3, 0, 0, 0.8);
        this.fxBill('star', 0xdff0ff, e.x, 1.2, e.z, 1.4, 0.4, 0.4);
        break;
      case 'shot':
        this.fxBill('spark', c, e.x + Math.cos(dir) * 0.9, 1.0, e.z + Math.sin(dir) * 0.9, 1.4, 0.2, 0.5);
        break;
      case 'heal':
        this.fxGround('circle_sup', 0x7affa8, e.x, e.z, 3.4, 1.0, 0.3, 1.2);
        this.fxBill('pillar', 0x7affa8, e.x, 1.4, e.z, 3.2, 0.8, 0.2, 0, 2 / 3);
        for (let i = 0; i < 5; i++) this.fxBill('star', 0xc0ffd0, e.x + (Math.random() - 0.5) * 1.4, 0.6 + Math.random() * 1.6, e.z + (Math.random() - 0.5) * 1.4, 0.7, 0.5, 0.4, i * 0.08);
        break;
      case 'barrier':
        this.fxGround('circle_sup', 0x8ad0ff, e.x, e.z, 3.2, 0.9, 0.3, -1.2);
        this.fxBill('star', 0xbfe8ff, e.x, 1.0, e.z, 2.4, 0.45, 0.5);
        this.fxBill('ex_light', 0x8ad0ff, e.x, 1.0, e.z, 2.6, 0.5, 0.4);
        break;
      case 'buff':
        this.fxGround('circle_sup', 0xff8a4a, e.x, e.z, 3.2, 0.9, 0.3, 1.5);
        this.fxBill('pillar', 0xff8a4a, e.x, 1.4, e.z, 3.2, 0.7, 0.2, 0, 2 / 3);
        this.fxBill('star', 0xffd0a0, e.x, 1.6, e.z, 1.6, 0.4, 0.5, 0.1);
        break;
      case 'debuff':
        // 雄たけび: 足もとに 攻撃の 陣・紫の 煙と 衝撃波
        this.fxGround('circle_atk', 0xb070ff, e.x, e.z, e.r * 2.2, 0.8, 0.3, 1.2);
        this.fxGround('ring', 0xb070ff, e.x, e.z, e.r * 2.3, 0.6, 0.85);
        this.fxBill('smoke', 0x8a50c0, e.x, 0.8, e.z, 2.6, 0.7, 0.5);
        break;
      default:
        this.techFx(e);
        if (e.fx === 'field') this.fxGround('circle_atk', c, e.tx, e.tz, e.r * 2.2, 1.0, 0.2, 1.0);
        break;
    }
  }

  /**
   * 擬人化RPG の 試作 C: 自分の 体だけを 小さな 絵に 写して(ぼかさない)、その 絵を カメラに 向いた 板で 出す。
   * 板の 絵は 1マス = 1点 の ドット絵の ように 見える。体(3D)は かくす
   */
  private pixelPass(x: number, z: number): void {
    const on = !!this.pixelOpt?.on;
    if (on !== this.pixWas) {
      this.pixWas = on;
      // 体を 別の 層へ(ふつうの カメラには うつらない)
      this.rig.root.traverse((o) => o.layers.set(on ? 1 : 0));
      if (this.pixQuad) this.pixQuad.visible = on;
    }
    if (!on) return;
    this.rig.root.traverse((o) => o.layers.set(1));
    const SPAN = 2.6;
    const RES = 88;
    if (!this.pixRT) {
      this.pixRT = new THREE.WebGLRenderTarget(RES, RES, { magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter });
      this.pixRT.texture.colorSpace = THREE.SRGBColorSpace;
      this.pixCam = new THREE.OrthographicCamera(-SPAN / 2, SPAN / 2, SPAN / 2, -SPAN / 2, 0.1, 100);
      this.pixCam.layers.set(1);
      this.scene.traverse((o) => {
        if ((o as THREE.Light).isLight) o.layers.enable(1);
      });
      this.pixQuad = new THREE.Mesh(new THREE.PlaneGeometry(SPAN, SPAN), new THREE.MeshBasicMaterial({ map: this.pixRT.texture, transparent: true, alphaTest: 0.5 }));
      this.scene.add(this.pixQuad);
    }
    const cam = this.pixCam!;
    // ふつうの カメラと 同じ 向きで、自分の まん中を 見る
    const cy = 0.85;
    const off = new THREE.Vector3(0, 16.4, 17).normalize();
    cam.position.set(x, cy, z).addScaledVector(off, 20);
    cam.lookAt(x, cy, z);
    const bg = this.scene.background;
    this.scene.background = null;
    this.renderer.setRenderTarget(this.pixRT);
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.clear();
    this.renderer.render(this.scene, cam);
    this.renderer.setRenderTarget(null);
    this.scene.background = bg;
    this.renderer.setClearColor(0x0b0712, 1);
    const q = this.pixQuad!;
    q.position.set(x, cy, z);
    q.quaternion.copy(cam.quaternion);
  }

  /**
   * 2026-12-03 企画者「途中 とまった。重いのかな？ 携帯 熱く なってきた」→ 場所・ステージが かわる たびに 新しい 描く 道具(WebGL)を 作って いたのに、
   * 前の 物を 片づけて いなかった(iPhone は たまると 重く なって とまる)。→ 描く 道具は 1つを 使い回し、場面の 形・絵・影を 片づける。
   * 色(材質)と 覚えて おく 3D の 絵は 片づけない(次の 場面で すぐ 使える ように)
   */
  dispose(): void {
    MonsterRig.gearShadow = true;
    const seen = new Set<unknown>();
    const free = (x: { dispose?: () => void } | null | undefined) => {
      if (!x || seen.has(x)) return;
      seen.add(x);
      try {
        x.dispose?.();
      } catch {
        /* 片づけ られなくても 続ける */
      }
    };
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) free(m.geometry);
      const sh = (o as THREE.DirectionalLight).shadow;
      if (sh?.map) free(sh.map);
      const mats = m.material ? (Array.isArray(m.material) ? m.material : [m.material]) : [];
      for (const mat of mats) for (const v of Object.values(mat)) if (v && (v as THREE.Texture).isTexture && !(v as THREE.Texture).userData.keep) free(v as THREE.Texture);
    });
    free(this.pixRT);
    this.renderer.renderLists.dispose();
  }
}
