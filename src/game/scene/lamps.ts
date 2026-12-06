import {
  ConeGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  PointLight,
  SphereGeometry,
  type SpriteMaterial,
} from 'three';
import { groundHeightAt } from '../world/heightfield';
import { boxCollider, type Collider } from '../worldTypes';
import { createGlowSprite, createGlowTexture } from './glow';

/** Центр деревни и основные пути: площадь, ратуша, мост, пирс и NPC-объекты. */
const LAMP_POSITIONS: Array<[number, number]> = [
  [-22, -52],
  [22, -52],
  [-22, -68],
  [22, -68],
  [-9, -79],
  [9, -79],
  [-49, -77],
  [20.5, -48],
  [10, -24],
  [36, -2],
  [30, 22],
  [74, 22],
  [-32, 92],
];

interface LampView {
  light: PointLight;
  glass: MeshStandardMaterial;
  glow: SpriteMaterial;
  phase: number;
}

export class LampSystem {
  readonly group = new Group();
  readonly colliders: Collider[] = [];
  private readonly texture = createGlowTexture();
  private readonly lamps: LampView[] = [];

  constructor() {
    this.group.name = 'street-lamps';
    for (const [x, z] of LAMP_POSITIONS) {
      this.addLamp(x, z);
    }
  }

  private addLamp(x: number, z: number): void {
    const lamp = new Group();
    lamp.position.set(x, groundHeightAt(x, z), z);

    const metal = new MeshStandardMaterial({
      color: 0x332f2a,
      roughness: 0.82,
      flatShading: true,
    });

    const base = new Mesh(new CylinderGeometry(0.26, 0.34, 0.34, 7), metal);
    base.position.y = 0.17;
    base.castShadow = true;
    lamp.add(base);

    const pole = new Mesh(new CylinderGeometry(0.075, 0.11, 3.1, 7), metal);
    pole.position.y = 1.72;
    pole.castShadow = true;
    lamp.add(pole);

    const collar = new Mesh(new CylinderGeometry(0.16, 0.16, 0.08, 7), metal);
    collar.position.y = 3.2;
    lamp.add(collar);

    const glass = new MeshStandardMaterial({
      color: 0x6b563c,
      emissive: 0xffb45f,
      emissiveIntensity: 0,
      roughness: 0.35,
      flatShading: true,
    });
    const lantern = new Mesh(new CylinderGeometry(0.24, 0.3, 0.5, 6), glass);
    lantern.position.y = 3.48;
    lamp.add(lantern);

    const cap = new Mesh(new ConeGeometry(0.36, 0.26, 6), metal);
    cap.position.y = 3.86;
    cap.castShadow = true;
    lamp.add(cap);

    const finial = new Mesh(new SphereGeometry(0.07, 6, 5), metal);
    finial.position.y = 4.03;
    lamp.add(finial);

    const light = new PointLight(0xffbb70, 0, 16, 1.8);
    light.position.y = 3.48;
    lamp.add(light);

    const glow = createGlowSprite(this.texture, 0xffc47a, 2.4);
    glow.position.y = 3.48;
    lamp.add(glow);

    this.group.add(lamp);
    this.colliders.push(boxCollider(x, z, 0.55, 0.55));
    this.lamps.push({
      light,
      glass,
      glow: glow.material as SpriteMaterial,
      phase: this.lamps.length * 1.37,
    });
  }

  update(night: number, time: number): void {
    for (const lamp of this.lamps) {
      const flicker =
        0.9 +
        0.06 * Math.sin(time * 2.3 + lamp.phase) +
        0.04 * Math.sin(time * 7.9 + lamp.phase * 1.7);
      lamp.light.intensity = 26 * night * flicker;
      lamp.glass.emissiveIntensity = 0.12 + 2.4 * night * flicker;
      lamp.glow.opacity = 0.55 * night * flicker;
    }
  }

  dispose(): void {
    this.group.traverse((object) => {
      if (!(object instanceof Mesh)) return;
      object.geometry.dispose();
      const materials = Array.isArray(object.material)
        ? object.material
        : [object.material];
      for (const material of materials) material.dispose();
    });
    for (const lamp of this.lamps) {
      lamp.light.dispose();
      lamp.glow.dispose();
    }
    this.texture.dispose();
    this.group.clear();
  }
}

export function createLamps(): LampSystem {
  return new LampSystem();
}
