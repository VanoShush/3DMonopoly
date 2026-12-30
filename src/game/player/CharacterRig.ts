import {
  BoxGeometry,
  BufferGeometry,
  Color,
  CylinderGeometry,
  Euler,
  Float32BufferAttribute,
  Group,
  MathUtils,
  Matrix4,
  Mesh,
  MeshToonMaterial,
  Quaternion,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Character } from '../../data/types';
import { toonMaterial, toonGradient } from '../scene/materials';
import { PALETTE } from '../scene/palette';

export interface CharacterRigOptions {
  character: Character;
  shirt?: number;
  hair?: number;
  skin?: number;
  pants?: number;
}

export type StagePoseName = 'sit' | 'drink' | 'eat' | 'lie';

export interface StagePose {
  kind: StagePoseName;
  /** Сидя за высоким столиком: руки лежат выше. */
  high?: boolean;
}

interface StageTarget {
  rootY: number;
  rootZ: number;
  poseX: number;
  torsoX: number;
  headX: number;
  armLX: number;
  armLZ: number;
  armRX: number;
  armRZ: number;
  legLX: number;
  legRX: number;
}

const STAGE_POSES: Record<StagePoseName, StageTarget> = {
  sit: {
    rootY: -0.29, rootZ: -0.05, poseX: 0, torsoX: 0.05, headX: 0.04,
    armLX: -1.08, armLZ: 0.16, armRX: -1.12, armRZ: -0.16,
    legLX: -1.25, legRX: -1.25,
  },
  drink: {
    rootY: -0.29, rootZ: -0.05, poseX: 0, torsoX: 0.02, headX: -0.1,
    armLX: -1.05, armLZ: 0.16, armRX: -2.35, armRZ: -0.3,
    legLX: -1.25, legRX: -1.25,
  },
  eat: {
    rootY: -0.29, rootZ: -0.05, poseX: 0, torsoX: 0.05, headX: 0.08,
    armLX: -1.05, armLZ: 0.16, armRX: -2.05, armRZ: -0.24,
    legLX: -1.25, legRX: -1.25,
  },
  lie: {
    rootY: 0.3, rootZ: -0.05, poseX: -Math.PI * 0.5, torsoX: 0, headX: 0,
    armLX: -0.15, armLZ: -0.03, armRX: 0.15, armRZ: 0.03,
    legLX: 0.05, legRX: -0.05,
  },
};

const SIT_HIGH_ARMS = { armLX: -1.62, armRX: -1.72 };

function stageTarget(pose: StagePose): StageTarget {
  const base = STAGE_POSES[pose.kind];
  if (pose.high && pose.kind === 'sit') return { ...base, ...SIT_HIGH_ARMS };
  return base;
}

function coloredPart(
  geometry: BufferGeometry,
  color: number,
  x = 0, y = 0, z = 0,
  sx = 1, sy = 1, sz = 1,
  rx = 0, ry = 0, rz = 0,
): BufferGeometry {
  const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  geometry.dispose();
  const matrix = new Matrix4().compose(
    new Vector3(x, y, z),
    new Quaternion().setFromEuler(new Euler(rx, ry, rz)),
    new Vector3(sx, sy, sz),
  );
  g.applyMatrix4(matrix);
  for (const name of Object.keys(g.attributes)) {
    if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
  }
  if (!g.getAttribute('normal')) g.computeVertexNormals();
  const count = g.getAttribute('position').count;
  const c = new Color(color);
  const data = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) {
    data[i * 3] = c.r;
    data[i * 3 + 1] = c.g;
    data[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new Float32BufferAttribute(data, 3));
  return g;
}

function mergeColored(parts: BufferGeometry[]): BufferGeometry {
  const merged = mergeGeometries(parts, false);
  for (const part of parts) part.dispose();
  return merged ?? new BufferGeometry();
}

/** Пуговицы чуть темнее латунной пряжки, чтобы не рябить в глазах. */
function beltColor(hex: number): number {
  const c = new Color(hex);
  c.multiplyScalar(0.62);
  return c.getHex();
}

function makeMesh(
  geometry: BufferGeometry,
  material: MeshToonMaterial,
  castShadow = true,
): Mesh {
  const mesh = new Mesh(geometry, material);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Персонаж собран из шести жёстких частей (торс, голова, две руки, две ноги):
 * каждая часть — один меш с запечёнными вершинными цветами. Это сохраняет
 * анимацию (наклон торса, поворот головы, махи рук и ног), но снижает число
 * draw calls с трёх десятков до шести на персонажа.
 */
export class CharacterRig {
  readonly root = new Group();
  private readonly poseRoot = new Group();
  private readonly torso = new Group();
  private readonly head = new Group();
  private readonly armLeft = new Group();
  private readonly armRight = new Group();
  private readonly legLeft = new Group();
  private readonly legRight = new Group();
  readonly torchAnchor = new Group();
  readonly handAnchor = new Group();
  private readonly material: MeshToonMaterial;
  private phase = 0;
  private lie = false;
  private lieAmount = 0;
  private idleTime = 0;
  private holdTorch = false;
  private torchAmount = 0;
  private stagePose: StagePose | null = null;
  private stageBlend = 0;
  private stageTargetState: StageTarget = STAGE_POSES.sit;

  constructor(options: CharacterRigOptions) {
    const female = options.character === 'female';
    const skin = options.skin ?? 0xf0bd92;
    const shirt = options.shirt ?? (female ? PALETTE.coral : PALETTE.teal);
    const pants = options.pants ?? (female ? 0x454b58 : 0x3b4250);
    const hair = options.hair ?? (female ? 0x6b4028 : 0x3a2a20);
    const leather = PALETTE.woodDark;
    const collar = PALETTE.wallWhite;
    const dark = 0x2b2420;
    const white = 0xffffff;
    const buckle = PALETTE.mustard;

    this.material = toonMaterial(0xffffff);
    this.material.vertexColors = true;
    this.material.gradientMap = toonGradient();

    this.root.add(this.poseRoot);

    // Торс: корпус, ремень, пряжка, воротник, шея и (для женского образа) юбка.
    const torsoParts: BufferGeometry[] = [
      coloredPart(new RoundedBoxGeometry(0.62, 0.72, 0.36, 3, 0.14), shirt, 0, 0, 0),
      coloredPart(new RoundedBoxGeometry(0.64, 0.1, 0.38, 2, 0.03), leather, 0, -0.25, 0),
      coloredPart(new BoxGeometry(0.11, 0.08, 0.03), buckle, 0, -0.25, 0.195),
      coloredPart(new CylinderGeometry(0.085, 0.1, 0.14, 9), skin, 0, 0.36, 0),
    ];
    for (const side of [-1, 1]) {
      torsoParts.push(
        coloredPart(
          new BoxGeometry(0.17, 0.055, 0.04),
          collar,
          side * 0.075,
          0.33,
          0.175,
          1, 1, 1,
          0,
          -side * 0.18,
          side * 0.55,
        ),
      );
    }
    if (female) {
      torsoParts.push(
        coloredPart(new CylinderGeometry(0.27, 0.43, 0.36, 10), shirt, 0, -0.51, 0),
      );
    }
    // Дорожная сумка на поясе сзади и диагональный ремень через плечо:
    // читается со спины (основной ракурс) и не мешает анимации рук.
    torsoParts.push(
      coloredPart(
        new BoxGeometry(0.05, 0.84, 0.024),
        leather,
        0,
        -0.01,
        0.186,
        1, 1, 1,
        0, 0, 0.62,
      ),
      coloredPart(
        new BoxGeometry(0.05, 0.84, 0.024),
        leather,
        0,
        -0.01,
        -0.186,
        1, 1, 1,
        0, 0, -0.62,
      ),
      coloredPart(
        new RoundedBoxGeometry(0.25, 0.23, 0.11, 2, 0.045),
        leather,
        0.16,
        -0.32,
        -0.22,
        1, 1, 1,
        0.08, 0.28, -0.08,
      ),
      coloredPart(
        new BoxGeometry(0.22, 0.085, 0.035),
        PALETTE.wood,
        0.16,
        -0.245,
        -0.272,
        1, 1, 1,
        0.08, 0.28, -0.08,
      ),
      coloredPart(
        new BoxGeometry(0.055, 0.055, 0.025),
        buckle,
        0.175,
        -0.27,
        -0.292,
        1, 1, 1,
        0.08, 0.28, -0.08,
      ),
    );
    // Пара пуговиц на груди для читаемости силуэта спереди.
    for (let i = 0; i < 3; i += 1) {
      torsoParts.push(
        coloredPart(
          new SphereGeometry(0.022, 6, 4),
          beltColor(buckle),
          -0.13,
          0.18 - i * 0.11,
          0.188,
          1, 1, 0.5,
        ),
      );
    }
    this.torso.position.set(0, 1.18, 0);
    this.torso.add(makeMesh(mergeColored(torsoParts), this.material));
    this.poseRoot.add(this.torso);

    // Голова: череп, черты лица, волосы и причёска.
    const headParts: BufferGeometry[] = [
      coloredPart(new SphereGeometry(0.28, 18, 14), skin, 0, 0, 0, 1, 1, 0.92),
      coloredPart(new SphereGeometry(0.035, 8, 6), skin, 0, -0.045, 0.26),
      coloredPart(new TorusGeometry(0.05, 0.009, 5, 12, Math.PI), dark, 0, -0.095, 0.243, 1, 1, 1, 0, 0, Math.PI),
      coloredPart(
        new SphereGeometry(0.295, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.45),
        hair,
        0,
        0.02,
        0,
        1.03,
        0.95,
        1.0,
      ),
      coloredPart(
        new RoundedBoxGeometry(0.5, 0.4, 0.24, 2, 0.09),
        hair,
        0,
        female ? -0.06 : -0.02,
        -0.17,
        female ? 1.08 : 1,
        female ? 1.1 : 1,
        female ? 1.05 : 1,
      ),
    ];
    for (const side of [-1, 1]) {
      headParts.push(
        coloredPart(new SphereGeometry(0.055, 10, 8), white, side * 0.095, 0.04, 0.235, 1, 1, 0.55),
        coloredPart(new SphereGeometry(0.03, 8, 6), dark, side * 0.09, 0.038, 0.262, 1, 1, 0.5),
        coloredPart(new SphereGeometry(0.011, 6, 4), white, side * 0.078, 0.052, 0.273),
        coloredPart(
          new BoxGeometry(0.095, 0.022, 0.025),
          hair,
          side * 0.098,
          0.135,
          0.225,
          1, 1, 1,
          0, 0,
          -side * 0.12,
        ),
        // Уши добавляют голове объём в профиль и три четверти.
        coloredPart(
          new SphereGeometry(0.06, 8, 6),
          skin,
          side * 0.265,
          -0.012,
          -0.005,
          0.55, 1, 0.85,
        ),
      );
    }
    if (female) {
      headParts.push(
        coloredPart(
          new SphereGeometry(0.045, 7, 5),
          PALETTE.mustard,
          0.205,
          0.115,
          0.165,
          1, 0.8, 0.6,
        ),
        coloredPart(
          new SphereGeometry(0.025, 6, 4),
          PALETTE.coral,
          0.245,
          0.095,
          0.145,
          1, 1, 0.8,
        ),
      );
    }
    if (female) {
      for (const side of [-1, 1]) {
        headParts.push(
          coloredPart(
            new RoundedBoxGeometry(0.1, 0.36, 0.2, 2, 0.045),
            hair,
            side * 0.24,
            -0.05,
            0.03,
          ),
        );
      }
      headParts.push(
        coloredPart(new SphereGeometry(0.15, 10, 8), hair, 0, -0.26, -0.3, 0.9, 1.5, 0.9),
        coloredPart(
          new CylinderGeometry(0.055, 0.055, 0.05, 8),
          shirt,
          0,
          -0.13,
          -0.28,
          1, 1, 1,
          Math.PI / 2,
          0, 0,
        ),
      );
    } else {
      headParts.push(
        coloredPart(
          new RoundedBoxGeometry(0.34, 0.09, 0.16, 2, 0.035),
          hair,
          0.02,
          0.14,
          0.19,
          1, 1, 1,
          0, 0,
          -0.08,
        ),
      );
    }
    this.head.position.set(0, 1.78, 0);
    this.head.add(makeMesh(mergeColored(headParts), this.material));
    this.poseRoot.add(this.head);

    // Руки: плечо, предплечье и кисть.
    const armParts: BufferGeometry[] = [
      coloredPart(new SphereGeometry(0.09, 10, 8), shirt, 0, -0.03, 0),
      coloredPart(new RoundedBoxGeometry(0.16, 0.52, 0.17, 2, 0.06), shirt, 0, -0.29, 0),
      // Подвёрнутый рукав и кожаный нарукавный ремешок.
      coloredPart(new CylinderGeometry(0.092, 0.095, 0.075, 8), collar, 0, -0.5, 0),
      coloredPart(new CylinderGeometry(0.088, 0.09, 0.035, 8), leather, 0, -0.548, 0),
      coloredPart(new SphereGeometry(0.1, 10, 8), skin, 0, -0.6, 0),
    ];
    const armGeometry = mergeColored(armParts);
    this.armLeft.position.set(-0.37, 1.38, 0);
    this.armLeft.add(makeMesh(armGeometry, this.material, false));
    this.armRight.position.set(0.37, 1.38, 0);
    this.armRight.add(makeMesh(armGeometry, this.material, false));
    this.poseRoot.add(this.armLeft, this.armRight);

    this.torchAnchor.position.set(0, -0.61, 0.14);
    this.armRight.add(this.torchAnchor);

    this.handAnchor.position.set(0, -0.62, 0.1);
    this.armRight.add(this.handAnchor);

    // Ноги: штанина и ботинок.
    const legParts: BufferGeometry[] = [
      coloredPart(new RoundedBoxGeometry(0.2, 0.56, 0.22, 2, 0.07), pants, 0, -0.3, 0),
      coloredPart(new RoundedBoxGeometry(0.22, 0.14, 0.34, 2, 0.05), leather, 0, -0.63, 0.05),
      // Отворот голенища и тёмная подошва.
      coloredPart(new CylinderGeometry(0.108, 0.116, 0.065, 8), PALETTE.wood, 0, -0.565, 0.01),
      coloredPart(new BoxGeometry(0.23, 0.035, 0.36), dark, 0, -0.705, 0.05),
    ];
    const legGeometry = mergeColored(legParts);
    this.legLeft.position.set(-0.15, 0.76, 0);
    this.legLeft.add(makeMesh(legGeometry, this.material, false));
    this.legRight.position.set(0.15, 0.76, 0);
    this.legRight.add(makeMesh(legGeometry, this.material, false));
    this.poseRoot.add(this.legLeft, this.legRight);

    // Лёгкое уменьшение удерживает общую высоту около 1.95 м.
    this.root.scale.setScalar(0.94);
  }

  setLie(lie: boolean): void {
    this.lie = lie;
  }

  setHoldTorch(hold: boolean): void {
    this.holdTorch = hold;
  }

  setStagePose(pose: StagePose | null): void {
    this.stagePose = pose;
    if (pose) this.stageTargetState = stageTarget(pose);
  }

  update(dt: number, speed: number, running: boolean): void {
    this.idleTime += dt;
    const targetLie = this.lie ? 1 : 0;
    this.lieAmount = MathUtils.damp(this.lieAmount, targetLie, 8, dt);
    this.poseRoot.rotation.x = -Math.PI * 0.5 * this.lieAmount;
    this.poseRoot.position.y = 0.3 * this.lieAmount;
    this.poseRoot.position.z = -0.05 * this.lieAmount;

    if (this.lieAmount > 0.2) {
      this.armLeft.rotation.x = MathUtils.damp(this.armLeft.rotation.x, -0.15, 8, dt);
      this.armRight.rotation.x = MathUtils.damp(this.armRight.rotation.x, 0.15, 8, dt);
      this.legLeft.rotation.x = MathUtils.damp(this.legLeft.rotation.x, 0.05, 8, dt);
      this.legRight.rotation.x = MathUtils.damp(this.legRight.rotation.x, -0.05, 8, dt);
      this.torso.rotation.x = MathUtils.damp(this.torso.rotation.x, 0, 8, dt);
      this.head.rotation.x = MathUtils.damp(this.head.rotation.x, 0, 8, dt);
      this.armLeft.rotation.z = MathUtils.damp(this.armLeft.rotation.z, -0.03, 8, dt);
      this.armRight.rotation.z = MathUtils.damp(this.armRight.rotation.z, 0.03, 8, dt);
    } else if (speed > 0.15) {
      const frequency = running ? 11.5 : 7.2;
      this.phase += dt * frequency * Math.min(1.5, 0.65 + speed / 6);
      const amplitude = running ? 0.82 : 0.52;
      this.legLeft.rotation.x = Math.sin(this.phase) * amplitude;
      this.legRight.rotation.x = -Math.sin(this.phase) * amplitude;
      this.armLeft.rotation.x = -Math.sin(this.phase) * amplitude * 0.82;
      this.armRight.rotation.x = Math.sin(this.phase) * amplitude * 0.82;
      this.torso.position.y = 1.18 + Math.abs(Math.sin(this.phase)) * 0.035;
      this.torso.rotation.x = running ? 0.13 : 0.035;
      this.head.rotation.x = running ? -0.08 : 0;
      this.armLeft.rotation.z = MathUtils.damp(this.armLeft.rotation.z, -0.03, 5, dt);
      this.armRight.rotation.z = MathUtils.damp(this.armRight.rotation.z, 0.03, 5, dt);
    } else {
      const breath = Math.sin(this.idleTime * 1.8) * 0.5 + 0.5;
      this.legLeft.rotation.x = MathUtils.damp(this.legLeft.rotation.x, 0, 8, dt);
      this.legRight.rotation.x = MathUtils.damp(this.legRight.rotation.x, 0, 8, dt);
      this.armLeft.rotation.x = MathUtils.damp(this.armLeft.rotation.x, 0.02, 6, dt);
      this.armRight.rotation.x = MathUtils.damp(this.armRight.rotation.x, -0.02, 6, dt);
      this.torso.position.y = 1.18 + breath * 0.012;
      this.torso.rotation.x = MathUtils.damp(this.torso.rotation.x, 0, 6, dt);
      this.head.rotation.x = MathUtils.damp(this.head.rotation.x, 0, 6, dt);
      this.head.rotation.y = Math.sin(this.idleTime * 0.5) * 0.06;
      this.armLeft.rotation.z = MathUtils.damp(this.armLeft.rotation.z, -0.03, 5, dt);
      this.armRight.rotation.z = MathUtils.damp(this.armRight.rotation.z, 0.03, 5, dt);
    }

    this.torchAmount = MathUtils.damp(
      this.torchAmount,
      this.holdTorch ? 1 : 0,
      9,
      dt,
    );
    if (this.torchAmount > 0.001) {
      const sway = speed > 0.15 ? Math.sin(this.phase) * 0.05 : 0;
      this.armRight.rotation.x = MathUtils.lerp(
        this.armRight.rotation.x,
        -1.05 + sway,
        this.torchAmount,
      );
      this.armRight.rotation.z = MathUtils.lerp(
        this.armRight.rotation.z,
        0.16,
        this.torchAmount,
      );
    }

    // Сценическая поза (еда, сон) плавно перекрывает обычную анимацию.
    this.stageBlend = MathUtils.damp(this.stageBlend, this.stagePose ? 1 : 0, 8, dt);
    if (this.stageBlend > 0.001) {
      const t = this.stageTargetState;
      const k = this.stageBlend;
      this.poseRoot.rotation.x = MathUtils.lerp(this.poseRoot.rotation.x, t.poseX, k);
      this.poseRoot.position.y = MathUtils.lerp(this.poseRoot.position.y, t.rootY, k);
      this.poseRoot.position.z = MathUtils.lerp(this.poseRoot.position.z, t.rootZ, k);
      this.torso.rotation.x = MathUtils.lerp(this.torso.rotation.x, t.torsoX, k);
      this.head.rotation.x = MathUtils.lerp(this.head.rotation.x, t.headX, k);
      this.head.rotation.y = MathUtils.lerp(this.head.rotation.y, 0, k);
      this.armLeft.rotation.x = MathUtils.lerp(this.armLeft.rotation.x, t.armLX, k);
      this.armLeft.rotation.z = MathUtils.lerp(this.armLeft.rotation.z, t.armLZ, k);
      this.armRight.rotation.x = MathUtils.lerp(this.armRight.rotation.x, t.armRX, k);
      this.armRight.rotation.z = MathUtils.lerp(this.armRight.rotation.z, t.armRZ, k);
      this.legLeft.rotation.x = MathUtils.lerp(this.legLeft.rotation.x, t.legLX, k);
      this.legRight.rotation.x = MathUtils.lerp(this.legRight.rotation.x, t.legRX, k);
    }

    // Компенсируем поворот руки, чтобы факел оставался вертикальным.
    this.torchAnchor.rotation.x = -this.armRight.rotation.x;
    this.torchAnchor.rotation.z = -this.armRight.rotation.z;
  }

  dispose(): void {
    const geometries = new Set<BufferGeometry>();
    this.root.traverse((object) => {
      if (object instanceof Mesh) geometries.add(object.geometry);
    });
    for (const geometry of geometries) geometry.dispose();
    this.material.dispose();
  }
}
