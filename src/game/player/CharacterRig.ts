import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  MathUtils,
  Mesh,
  SphereGeometry,
  TorusGeometry,
  type BufferGeometry,
  type Material,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Character } from '../../data/types';
import { toonMaterial } from '../scene/materials';
import { PALETTE } from '../scene/palette';

export interface CharacterRigOptions {
  character: Character;
  shirt?: number;
  hair?: number;
  skin?: number;
  pants?: number;
}

function mesh(
  geometry: BufferGeometry,
  material: Material,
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
  private readonly head = new Group();
  private readonly armLeft = new Group();
  private readonly armRight = new Group();
  private readonly legLeft = new Group();
  private readonly legRight = new Group();
  readonly torchAnchor = new Group();
  private readonly bodyMaterials: Material[] = [];
  private phase = 0;
  private lie = false;
  private lieAmount = 0;
  private idleTime = 0;
  private holdTorch = false;
  private torchAmount = 0;

  constructor(options: CharacterRigOptions) {
    const female = options.character === 'female';
    const skinMaterial = toonMaterial(options.skin ?? 0xf0bd92);
    const shirtMaterial = toonMaterial(
      options.shirt ?? (female ? PALETTE.coral : PALETTE.teal),
    );
    const pantsMaterial = toonMaterial(
      options.pants ?? (female ? 0x454b58 : 0x3b4250),
    );
    const hairMaterial = toonMaterial(
      options.hair ?? (female ? 0x6b4028 : 0x3a2a20),
    );
    const leatherMaterial = toonMaterial(PALETTE.woodDark);
    const collarMaterial = toonMaterial(PALETTE.wallWhite);
    const darkMaterial = toonMaterial(0x2b2420);
    const whiteMaterial = toonMaterial(0xffffff);
    const buckleMaterial = toonMaterial(PALETTE.mustard);
    this.bodyMaterials.push(
      skinMaterial,
      shirtMaterial,
      pantsMaterial,
      hairMaterial,
      leatherMaterial,
      collarMaterial,
      darkMaterial,
      whiteMaterial,
      buckleMaterial,
    );

    this.root.add(this.poseRoot);

    const torso = mesh(
      new RoundedBoxGeometry(0.62, 0.72, 0.36, 3, 0.14),
      shirtMaterial,
    );
    torso.position.y = 1.18;
    this.torso = torso;
    this.poseRoot.add(torso);

    const belt = mesh(
      new RoundedBoxGeometry(0.64, 0.1, 0.38, 2, 0.03),
      leatherMaterial,
    );
    belt.position.set(0, 0.93, 0);
    this.poseRoot.add(belt);

    const buckle = mesh(new BoxGeometry(0.11, 0.08, 0.03), buckleMaterial);
    buckle.position.set(0, 0.93, 0.195);
    this.poseRoot.add(buckle);

    for (const side of [-1, 1]) {
      const collar = mesh(new BoxGeometry(0.17, 0.055, 0.04), collarMaterial);
      collar.position.set(side * 0.075, 1.51, 0.175);
      collar.rotation.z = side * 0.55;
      collar.rotation.y = -side * 0.18;
      this.poseRoot.add(collar);
    }

    const neck = mesh(new CylinderGeometry(0.085, 0.1, 0.14, 9), skinMaterial);
    neck.position.y = 1.54;
    this.poseRoot.add(neck);

    this.head.position.set(0, 1.78, 0);
    this.poseRoot.add(this.head);

    const skull = mesh(new SphereGeometry(0.28, 18, 14), skinMaterial);
    skull.scale.z = 0.92;
    this.head.add(skull);

    const nose = mesh(new SphereGeometry(0.035, 8, 6), skinMaterial);
    nose.position.set(0, -0.045, 0.26);
    this.head.add(nose);

    const mouth = mesh(new TorusGeometry(0.05, 0.009, 5, 12, Math.PI), darkMaterial);
    mouth.position.set(0, -0.095, 0.243);
    mouth.rotation.z = Math.PI;
    this.head.add(mouth);

    for (const side of [-1, 1]) {
      const eye = mesh(new SphereGeometry(0.055, 10, 8), whiteMaterial);
      eye.position.set(side * 0.095, 0.04, 0.235);
      eye.scale.z = 0.55;
      this.head.add(eye);

      const pupil = mesh(new SphereGeometry(0.03, 8, 6), darkMaterial);
      pupil.position.set(side * 0.09, 0.038, 0.262);
      pupil.scale.z = 0.5;
      this.head.add(pupil);

      const glint = mesh(new SphereGeometry(0.011, 6, 4), whiteMaterial);
      glint.position.set(side * 0.078, 0.052, 0.273);
      this.head.add(glint);

      const brow = mesh(new BoxGeometry(0.095, 0.022, 0.025), hairMaterial);
      brow.position.set(side * 0.098, 0.135, 0.225);
      brow.rotation.z = -side * 0.12;
      this.head.add(brow);
    }

    const hairCap = mesh(
      new SphereGeometry(0.295, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.45),
      hairMaterial,
    );
    hairCap.position.y = 0.02;
    hairCap.scale.set(1.03, 0.95, 1.0);
    this.head.add(hairCap);

    const backHair = mesh(
      new RoundedBoxGeometry(0.5, 0.4, 0.24, 2, 0.09),
      hairMaterial,
    );
    backHair.position.set(0, -0.02, -0.17);
    this.head.add(backHair);

    if (female) {
      backHair.scale.set(1.08, 1.1, 1.05);
      backHair.position.y = -0.06;
      for (const side of [-1, 1]) {
        const lock = mesh(
          new RoundedBoxGeometry(0.1, 0.36, 0.2, 2, 0.045),
          hairMaterial,
        );
        lock.position.set(side * 0.24, -0.05, 0.03);
        this.head.add(lock);
      }
      const tail = mesh(new SphereGeometry(0.15, 10, 8), hairMaterial);
      tail.position.set(0, -0.26, -0.3);
      tail.scale.set(0.9, 1.5, 0.9);
      this.head.add(tail);
      const tie = mesh(new CylinderGeometry(0.055, 0.055, 0.05, 8), shirtMaterial);
      tie.position.set(0, -0.13, -0.28);
      tie.rotation.x = Math.PI / 2;
      this.head.add(tie);

      const skirt = mesh(new CylinderGeometry(0.27, 0.43, 0.36, 10), shirtMaterial);
      skirt.position.y = 0.67;
      this.poseRoot.add(skirt);
    } else {
      const fringe = mesh(
        new RoundedBoxGeometry(0.34, 0.09, 0.16, 2, 0.035),
        hairMaterial,
      );
      fringe.position.set(0.02, 0.14, 0.19);
      fringe.rotation.z = -0.08;
      this.head.add(fringe);
    }

    for (const side of [-1, 1]) {
      const arm = side === -1 ? this.armLeft : this.armRight;
      arm.position.set(side * 0.37, 1.38, 0);
      const shoulder = mesh(new SphereGeometry(0.09, 10, 8), shirtMaterial);
      shoulder.position.y = -0.03;
      arm.add(shoulder);
      const limb = mesh(
        new RoundedBoxGeometry(0.16, 0.52, 0.17, 2, 0.06),
        shirtMaterial,
      );
      limb.position.y = -0.29;
      arm.add(limb);
      const hand = mesh(new SphereGeometry(0.1, 10, 8), skinMaterial);
      hand.position.y = -0.6;
      arm.add(hand);
      this.poseRoot.add(arm);
    }

    this.torchAnchor.position.set(0, -0.61, 0.14);
    this.armRight.add(this.torchAnchor);

    for (const side of [-1, 1]) {
      const leg = side === -1 ? this.legLeft : this.legRight;
      leg.position.set(side * 0.15, 0.76, 0);
      const limb = mesh(
        new RoundedBoxGeometry(0.2, 0.56, 0.22, 2, 0.07),
        pantsMaterial,
      );
      limb.position.y = -0.3;
      leg.add(limb);
      const foot = mesh(
        new RoundedBoxGeometry(0.22, 0.14, 0.34, 2, 0.05),
        leatherMaterial,
      );
      foot.position.set(0, -0.63, 0.05);
      leg.add(foot);
      this.poseRoot.add(leg);
    }

    // Лёгкое уменьшение удерживает общую высоту около 1.95 м.
    this.root.scale.setScalar(0.94);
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
      this.torso.position.y = 1.18 + Math.abs(Math.sin(this.phase)) * 0.035;
      this.torso.rotation.x = running ? 0.13 : 0.035;
      this.head.rotation.x = running ? -0.08 : 0;
    } else {
      const breath = Math.sin(this.idleTime * 1.8) * 0.5 + 0.5;
      this.legLeft.rotation.x = MathUtils.damp(this.legLeft.rotation.x, 0, 8, dt);
      this.legRight.rotation.x = MathUtils.damp(this.legRight.rotation.x, 0, 8, dt);
      this.armLeft.rotation.x = MathUtils.damp(this.armLeft.rotation.x, 0.02, 6, dt);
      this.armRight.rotation.x = MathUtils.damp(this.armRight.rotation.x, -0.02, 6, dt);
      this.torso.position.y = 1.18 + breath * 0.012;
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
