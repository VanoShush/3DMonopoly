import {
  AmbientLight,
  BoxGeometry,
  CanvasTexture,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  PointLight,
  SRGBColorSpace,
  Sprite,
  SpriteMaterial,
  Vector3,
  type Material,
} from 'three';
import { SLEEP_STAGE_ORIGIN } from '../../data/cutscenes';
import { toonMaterial } from '../scene/materials';
import { PALETTE } from '../scene/palette';
import { disposeObject3D } from './props';
import type { CameraKey } from './staging';

export interface SleepStage {
  group: Group;
  origin: { x: number; y: number; z: number };
  /** Камера в локальных координатах комнаты (совпадают с мировыми до поворота). */
  keys: CameraKey[];
  /** Куда встаёт риг: лежит головой к изголовью, вдоль -Z. */
  rig: { x: number; y: number; z: number };
  update: (t: number, _elapsed: number) => void;
  dispose: () => void;
}

const SLEEP_KEYS: CameraKey[] = [
  { t: 0.4, cam: [1.7, 2.35, 2.95], look: [-0.75, 0.95, -1.75], fov: 50 },
  { t: 1.3, cam: [1.75, 2.6, 1.9], look: [-0.8, 0.9, -1.95], fov: 50 },
  { t: 2.1, cam: [1.85, 2.55, 1.75], look: [-0.8, 0.9, -2.0], fov: 50 },
  { t: 6.8, cam: [3.1, 2.55, 5.1], look: [-0.7, 0.9, -1.8], fov: 52 },
];

function smooth(a: number, b: number, x: number): number {
  const k = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
}

function nightSkyTexture(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const sky = ctx.createLinearGradient(0, 0, 0, 192);
    sky.addColorStop(0, '#0b1633');
    sky.addColorStop(0.6, '#1c3160');
    sky.addColorStop(1, '#31497a');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 256, 192);
    ctx.fillStyle = 'rgba(255, 244, 214, 0.9)';
    let seed = 17;
    for (let i = 0; i < 46; i += 1) {
      seed = (seed * 9301 + 49297) % 233280;
      const x = (seed / 233280) * 256;
      seed = (seed * 9301 + 49297) % 233280;
      const y = (seed / 233280) * 140;
      ctx.beginPath();
      ctx.arc(x, y, 0.7 + (i % 3) * 0.45, 0, Math.PI * 2);
      ctx.fill();
    }
    const halo = ctx.createRadialGradient(178, 54, 6, 178, 54, 46);
    halo.addColorStop(0, 'rgba(255, 240, 196, 0.55)');
    halo.addColorStop(1, 'rgba(255, 240, 196, 0)');
    ctx.fillStyle = halo;
    ctx.fillRect(120, 0, 120, 110);
    ctx.fillStyle = '#fff1c4';
    ctx.beginPath();
    ctx.arc(178, 54, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(214, 196, 150, 0.55)';
    ctx.beginPath();
    ctx.arc(171, 49, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(185, 60, 3.5, 0, Math.PI * 2);
    ctx.fill();
    // Дальние крыши деревни.
    ctx.fillStyle = '#0d1424';
    ctx.fillRect(0, 156, 256, 36);
    ctx.beginPath();
    ctx.moveTo(40, 156);
    ctx.lineTo(70, 128);
    ctx.lineTo(100, 156);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(150, 156);
    ctx.lineTo(184, 122);
    ctx.lineTo(218, 156);
    ctx.fill();
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

function zTexture(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.font = '700 46px Rubik, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(255, 214, 130, 0.8)';
    ctx.shadowBlur = 10;
    ctx.fillStyle = '#fff1cf';
    ctx.fillText('Z', 32, 34);
  }
  return new CanvasTexture(canvas);
}

export function createSleepStage(variant: 'bed' | 'bunk'): SleepStage {
  const group = new Group();
  group.name = 'sleep-stage';
  group.position.set(SLEEP_STAGE_ORIGIN.x, SLEEP_STAGE_ORIGIN.y, SLEEP_STAGE_ORIGIN.z);

  const box = (
    w: number,
    h: number,
    d: number,
    material: Material,
    x: number,
    y: number,
    z: number,
  ): Mesh => {
    const mesh = new Mesh(new BoxGeometry(w, h, d), material);
    mesh.position.set(x, y, z);
    group.add(mesh);
    return mesh;
  };

  const wood = toonMaterial(0x6b4630);
  const woodDark = toonMaterial(0x3f2a20);
  const floorMat = toonMaterial(0x7a5138);
  const wallMat = toonMaterial(0x4c6b5b);
  const wallDark = toonMaterial(0x263a31);
  const cream = toonMaterial(0xd9cdb2);
  const blanket = toonMaterial(variant === 'bed' ? 0x3d6f76 : 0xb57a3e);
  const blanketFold = toonMaterial(variant === 'bed' ? 0x5a929a : 0xd39a58);
  const coral = toonMaterial(PALETTE.coral);
  const gold = toonMaterial(PALETTE.mustard);
  const rug = toonMaterial(0x8a4b3c);

  // Пол, ковёр, стены, потолок, плинтус.
  box(8.2, 0.2, 9.6, floorMat, 0, -0.1, 1.35);
  box(2.8, 0.03, 2.0, rug, 0.9, 0.015, 0.7);
  box(8.2, 3.4, 0.2, wallMat, 0, 1.7, -3.4);
  box(0.2, 3.4, 9.6, wallMat, -4.0, 1.7, 1.35);
  box(0.2, 3.4, 9.6, wallMat, 4.0, 1.7, 1.35);
  box(8.2, 0.2, 9.6, wallDark, 0, 3.3, 1.35);
  box(8.0, 0.18, 0.08, woodDark, 0, 0.09, -3.26);

  // Окно с ночным небом, рама, подоконник и шторы.
  box(2.3, 1.8, 0.1, woodDark, -1.1, 2.05, -3.29);
  const skyMaterial = new MeshBasicMaterial({ map: nightSkyTexture() });
  const sky = new Mesh(new PlaneGeometry(1.9, 1.4), skyMaterial);
  sky.position.set(-1.1, 2.05, -3.23);
  group.add(sky);
  box(0.07, 1.4, 0.06, woodDark, -1.1, 2.05, -3.2);
  box(1.9, 0.07, 0.06, woodDark, -1.1, 2.05, -3.2);
  box(2.6, 0.09, 0.32, wood, -1.1, 1.24, -3.2);
  box(0.4, 1.85, 0.07, coral, -2.32, 2.02, -3.14);
  box(0.4, 1.85, 0.07, coral, 0.12, 2.02, -3.14);

  // Кровать: каркас, изголовье, матрас, подушка, одеяло с отворотом.
  box(1.5, 0.34, 2.62, woodDark, -0.9, 0.2, -1.8);
  box(1.58, 1.25, 0.12, wood, -0.9, 0.64, -3.08);
  box(1.38, 0.22, 2.44, cream, -0.9, 0.48, -1.8);
  box(0.88, 0.16, 0.44, cream, -0.9, 0.66, -2.7);
  // Одеяло накрывает ноги (с двумя буграми ступней), грудь и голова на виду.
  box(1.46, 0.22, 1.6, blanket, -0.9, 0.68, -1.0);
  box(0.28, 0.13, 0.5, blanket, -1.04, 0.805, -1.16);
  box(0.28, 0.13, 0.5, blanket, -0.76, 0.805, -1.16);
  box(1.5, 0.05, 0.24, blanketFold, -0.9, 0.78, -1.74);

  // Тумбочка и лампа с тёплым светом.
  box(0.62, 0.56, 0.52, wood, 0.45, 0.28, -2.86);
  const lampBase = new Mesh(new CylinderGeometry(0.09, 0.11, 0.06, 12), gold);
  lampBase.position.set(0.45, 0.59, -2.86);
  group.add(lampBase);
  const lampStem = new Mesh(new CylinderGeometry(0.022, 0.022, 0.3, 8), woodDark);
  lampStem.position.set(0.45, 0.77, -2.86);
  group.add(lampStem);
  const lampMaterial = new MeshStandardMaterial({
    color: 0xffe3ad,
    emissive: 0xffc56a,
    emissiveIntensity: 1,
    roughness: 0.9,
    side: DoubleSide,
  });
  const lampShade = new Mesh(new ConeGeometry(0.24, 0.3, 14, 1, true), lampMaterial);
  lampShade.position.set(0.45, 1.0, -2.86);
  group.add(lampShade);
  const lampLight = new PointLight(0xffc477, 26, 10, 2);
  lampLight.position.set(0.45, 1.02, -2.6);
  group.add(lampLight);
  const windowLight = new PointLight(0x8fb4ff, 9, 9, 2);
  windowLight.position.set(-1.1, 2.1, -2.8);
  group.add(windowLight);
  group.add(new AmbientLight(0x5670a8, 0.35));

  // Картина на стене и мелочи варианта.
  box(0.62, 0.5, 0.05, gold, 1.9, 2.15, -3.27);
  box(0.5, 0.38, 0.06, wallDark, 1.9, 2.15, -3.26);
  if (variant === 'bunk') {
    box(0.72, 0.56, 0.62, wood, 2.7, 0.28, -2.7);
    box(0.62, 0.1, 0.02, gold, 2.7, 0.36, -2.38);
    const crate = box(0.5, 0.4, 0.5, woodDark, 3.2, 0.2, -1.9);
    crate.rotation.y = 0.3;
  } else {
    box(0.5, 0.06, 0.26, coral, -0.3, 0.04, -0.7);
    box(0.5, 0.06, 0.26, coral, -0.3, 0.04, -0.4);
  }

  // «Z» над головой спящего.
  const zLocal = new Vector3(-0.55, 1.28, -2.5);
  const zTex = zTexture();
  const zSprites = [0, 1, 2].map((i) => {
    const material = new SpriteMaterial({
      map: zTex,
      color: 0xfff1cf,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const sprite = new Sprite(material);
    sprite.visible = false;
    group.add(sprite);
    return { sprite, material, phase: i / 3, dx: (i - 1) * 0.1 };
  });

  const update = (t: number, _elapsed: number): void => {
    const lampLevel = 1 - smooth(1.3, 2.1, t);
    lampLight.intensity = 26 * lampLevel;
    lampMaterial.emissiveIntensity = 0.12 + 0.88 * lampLevel;
    windowLight.intensity = 9 + 3 * smooth(1.3, 2.1, t);
    const show = t > 2.1 ? Math.min(1, (t - 2.1) / 0.6) : 0;
    for (const item of zSprites) {
      const cycle = ((t - 2.1) * 0.42 + item.phase + 3) % 1;
      item.sprite.visible = show > 0.01;
      item.sprite.position.set(
        zLocal.x + item.dx + Math.sin(cycle * 6.3) * 0.06,
        zLocal.y + cycle * 0.55,
        zLocal.z,
      );
      item.sprite.scale.setScalar((0.22 + cycle * 0.24) * show);
      item.material.opacity = Math.sin(cycle * Math.PI) * show;
    }
  };
  update(0, 0);

  return {
    group,
    origin: { x: SLEEP_STAGE_ORIGIN.x, y: SLEEP_STAGE_ORIGIN.y, z: SLEEP_STAGE_ORIGIN.z },
    keys: SLEEP_KEYS,
    rig: { x: -0.9, y: 0.36, z: -1.0 },
    update,
    dispose: () => {
      disposeObject3D(group);
    },
  };
}
