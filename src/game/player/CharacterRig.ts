import {
  BoxGeometry,
  Group,
  MathUtils,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  CylinderGeometry,
  type Material,
} from 'three';
import type { Character } from '../../data/types';

export interface CharacterRigOptions {
  character: Character;
  shirt?: number;
  hair?: number;
  skin?: number;
  pants?: number;
}

function standard(color: number): MeshStandardMaterial {
  return new MeshStandardMaterial({
    color,
    roughness: 0.9,
    flatShading: true,
  });
}

function mesh(
  geometry: BoxGeometry | SphereGeometry | CylinderGeometry,
  material: MeshStandardMaterial,
): Mesh {
  const result = new Mesh(geometry, material);
  result.castShadow = true;
  result.receiveShadow = true;
  return result;
}

export class CharacterRig {
  readonly root = new Group();
  private readonly poseRoot = new Group();
  private readonly torso: Mesh;
  private readonly head: Mesh;
  private readonly armLeft = new Group();
  private readonly armRight = new Group();
  private readonly legLeft = new Group();
  private readonly legRight = new Group();
  readonly torchAnchor = new Group();
  private readonly bodyMaterials: MeshStandardMaterial[] = [];
  private phase = 0;
  private lie = false;
  private lieAmount = 0;
  private idleTime = 0;
  private holdTorch = false;
  private torchAmount = 0;

  constructor(options: CharacterRigOptions) {
    const female = options.character === 'female';
    const skin = standard(options.skin ?? 0xe3b18d);
    const shirt = standard(
      options.shirt ?? (female ? 0xb35f49 : 0x4d7186),
    );
    const pants = standard(
      options.pants ?? (female ? 0x4f5148 : 0x35434f),
    );
    const hairMaterial = standard(
      options.hair ?? (female ? 0x5a3826 : 0x3a2a20),
    );
    const shoe = standard(0x2d2925);
    this.bodyMaterials.push(skin, shirt, pants, hairMaterial, shoe);

    this.root.add(this.poseRoot);

    const torso = mesh(new BoxGeometry(0.56, 0.7, 0.32), shirt);
    torso.position.y = 1.12;
    this.torso = torso;
    this.poseRoot.add(torso);

    const neck = mesh(new CylinderGeometry(0.065, 0.075, 0.12, 7), skin);
    neck.position.y = 1.5;
    this.poseRoot.add(neck);

    const head = mesh(new SphereGeometry(0.235, 12, 10), skin);
    head.position.y = 1.68;
    head.scale.z = 0.94;
    this.head = head;
    this.poseRoot.add(head);

    const hairTop = mesh(new SphereGeometry(0.25, 12, 8), hairMaterial);
    hairTop.position.set(0, 1.75, -0.012);
    hairTop.scale.set(1.02, 0.62, 1.02);
    this.poseRoot.add(hairTop);
    if (female) {
      const hairBack = mesh(new BoxGeometry(0.36, 0.56, 0.16), hairMaterial);
      hairBack.position.set(0, 1.5, -0.17);
      this.poseRoot.add(hairBack);
      const skirt = mesh(new CylinderGeometry(0.3, 0.44, 0.4, 8), shirt);
      skirt.position.y = 0.69;
      this.poseRoot.add(skirt);
    } else {
      const fringe = mesh(new BoxGeometry(0.32, 0.09, 0.12), hairMaterial);
      fringe.position.set(0, 1.82, 0.17);
      this.poseRoot.add(fringe);
    }

    for (const side of [-1, 1]) {
      const eye = mesh(new SphereGeometry(0.026, 6, 5), standard(0x28231f));
      eye.position.set(side * 0.082, 1.7, 0.215);
      this.poseRoot.add(eye);
    }

    this.armLeft.position.set(-0.37, 1.38, 0);
    this.armRight.position.set(0.37, 1.38, 0);
    for (const arm of [this.armLeft, this.armRight]) {
      const limb = mesh(new BoxGeometry(0.145, 0.58, 0.16), shirt);
      limb.position.y = -0.28;
      arm.add(limb);
      const hand = mesh(new SphereGeometry(0.085, 7, 6), skin);
      hand.position.y = -0.61;
      arm.add(hand);
      this.poseRoot.add(arm);
    }

    this.torchAnchor.position.set(0, -0.61, 0.14);
    this.armRight.add(this.torchAnchor);

    this.legLeft.position.set(-0.15, 0.76, 0);
    this.legRight.position.set(0.15, 0.76, 0);
    for (const leg of [this.legLeft, this.legRight]) {
      const limb = mesh(new BoxGeometry(0.18, 0.62, 0.2), pants);
      limb.position.y = -0.31;
      leg.add(limb);
      const foot = mesh(new BoxGeometry(0.21, 0.12, 0.34), shoe);
      foot.position.set(0, -0.65, 0.06);
      leg.add(foot);
      this.poseRoot.add(leg);
    }

    this.root.scale.setScalar(0.98);
  }

  setLie(lie: boolean): void {
    this.lie = lie;
  }

  setHoldTorch(hold: boolean): void {
    this.holdTorch = hold;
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
      return;
    }

    if (speed > 0.15) {
      const frequency = running ? 11.5 : 7.2;
      this.phase += dt * frequency * Math.min(1.5, 0.65 + speed / 6);
      const amplitude = running ? 0.82 : 0.52;
      this.legLeft.rotation.x = Math.sin(this.phase) * amplitude;
      this.legRight.rotation.x = -Math.sin(this.phase) * amplitude;
      this.armLeft.rotation.x = -Math.sin(this.phase) * amplitude * 0.82;
      this.armRight.rotation.x = Math.sin(this.phase) * amplitude * 0.82;
      this.torso.position.y = 1.12 + Math.abs(Math.sin(this.phase)) * 0.035;
      this.torso.rotation.x = running ? 0.13 : 0.035;
      this.head.rotation.x = running ? -0.08 : 0;
    } else {
      const breath = Math.sin(this.idleTime * 1.8) * 0.5 + 0.5;
      this.legLeft.rotation.x = MathUtils.damp(this.legLeft.rotation.x, 0, 8, dt);
      this.legRight.rotation.x = MathUtils.damp(this.legRight.rotation.x, 0, 8, dt);
      this.armLeft.rotation.x = MathUtils.damp(this.armLeft.rotation.x, 0.02, 6, dt);
      this.armRight.rotation.x = MathUtils.damp(this.armRight.rotation.x, -0.02, 6, dt);
      this.torso.position.y = 1.12 + breath * 0.012;
      this.torso.rotation.x = MathUtils.damp(this.torso.rotation.x, 0, 6, dt);
      this.head.rotation.y = Math.sin(this.idleTime * 0.5) * 0.06;
    }
    this.armLeft.rotation.z = MathUtils.damp(
      this.armLeft.rotation.z,
      -0.03,
      5,
      dt,
    );
    this.armRight.rotation.z = MathUtils.damp(
      this.armRight.rotation.z,
      0.03,
      5,
      dt,
    );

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
    // Компенсируем поворот руки, чтобы факел оставался вертикальным.
    this.torchAnchor.rotation.x = -this.armRight.rotation.x;
    this.torchAnchor.rotation.z = -this.armRight.rotation.z;
  }

  dispose(): void {
    this.root.traverse((object) => {
      if (object instanceof Mesh) {
        object.geometry.dispose();
        const material = object.material as Material | Material[];
        if (Array.isArray(material)) {
          material.forEach((item) => item.dispose());
        } else {
          material.dispose();
        }
      }
    });
    this.bodyMaterials.forEach((material) => material.dispose());
  }
}
