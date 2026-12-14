import { Color, Group, Mesh, MeshToonMaterial, SphereGeometry } from 'three';
import { PALETTE } from './palette';
import { toonMaterial } from './materials';

interface Cloud {
  group: Group;
  speed: number;
  minX: number;
  maxX: number;
}

function rngFactory(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export class Clouds {
  readonly group = new Group();
  private readonly geometry = new SphereGeometry(1, 6, 5);
  private readonly material: MeshToonMaterial;
  private readonly dayColor = new Color(PALETTE.cloud);
  private readonly nightColor = new Color(PALETTE.nightHorizon);
  private clouds: Cloud[] = [];

  constructor(count = 10) {
    this.group.name = 'clouds';
    this.material = toonMaterial(PALETTE.cloud);
    this.setCount(count);
  }

  setCount(count: number): void {
    for (const cloud of this.clouds) this.group.remove(cloud.group);
    this.clouds = [];
    const random = rngFactory(90210);
    for (let i = 0; i < count; i += 1) {
      const cloud = new Group();
      const puffs = 4 + Math.floor(random() * 4);
      for (let p = 0; p < puffs; p += 1) {
        const puff = new Mesh(this.geometry, this.material);
        puff.position.set(
          (random() - 0.5) * 9,
          (random() - 0.5) * 1.6,
          (random() - 0.5) * 5,
        );
        puff.scale.setScalar(1.8 + random() * 2.4);
        puff.castShadow = false;
        puff.receiveShadow = false;
        cloud.add(puff);
      }
      cloud.position.set(
        -180 + random() * 360,
        38 + random() * 26,
        -180 + random() * 360,
      );
      this.group.add(cloud);
      this.clouds.push({
        group: cloud,
        speed: 0.6 + random() * 0.8,
        minX: -240,
        maxX: 240,
      });
    }
  }

  /** Днём облака кремовые, ночью уходят в тёмно-синий, чтобы не светиться. */
  setDaylight(day: number): void {
    const k = Math.max(0, Math.min(1, day));
    this.material.color.copy(this.nightColor).lerp(this.dayColor, k);
  }

  update(dt: number): void {
    for (const cloud of this.clouds) {
      cloud.group.position.x += cloud.speed * dt;
      if (cloud.group.position.x > cloud.maxX) {
        cloud.group.position.x = cloud.minX;
      }
    }
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
    this.group.clear();
  }
}
