import {
  ConeGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  PointLight,
  SphereGeometry,
  Sprite,
  type SpriteMaterial,
} from 'three';
import { createGlowSprite, createGlowTexture } from './glow';

export class HandTorch {
  readonly group = new Group();
  private readonly flameMaterial: MeshStandardMaterial;
  private readonly light: PointLight;
  private readonly glowMaterial: SpriteMaterial;
  private readonly texture = createGlowTexture();
  private active = false;
  private time = 0;

  constructor() {
    this.group.name = 'hand-torch';

    const wood = new MeshStandardMaterial({
      color: 0x6b4a2f,
      roughness: 0.9,
      flatShading: true,
    });
    const handle = new Mesh(new CylinderGeometry(0.045, 0.055, 0.62, 6), wood);
    handle.position.y = 0.16;
    handle.castShadow = true;
    this.group.add(handle);

    const wrap = new Mesh(
      new CylinderGeometry(0.07, 0.07, 0.14, 6),
      new MeshStandardMaterial({
        color: 0x4b3524,
        roughness: 0.92,
        flatShading: true,
      }),
    );
    wrap.position.y = 0.38;
    this.group.add(wrap);

    this.flameMaterial = new MeshStandardMaterial({
      color: 0xffca7a,
      emissive: 0xff8a2a,
      emissiveIntensity: 2.2,
      roughness: 0.4,
      flatShading: true,
    });
    const flame = new Mesh(new ConeGeometry(0.11, 0.34, 6), this.flameMaterial);
    flame.position.y = 0.62;
    this.group.add(flame);

    const core = new Mesh(
      new SphereGeometry(0.07, 6, 5),
      new MeshStandardMaterial({
        color: 0xfff1c9,
        emissive: 0xffd27a,
        emissiveIntensity: 2.8,
        roughness: 0.3,
      }),
    );
    core.position.y = 0.56;
    this.group.add(core);

    this.light = new PointLight(0xffb066, 0, 13, 1.7);
    this.light.position.y = 0.62;
    this.group.add(this.light);

    const glow = createGlowSprite(this.texture, 0xffd08a, 1.5);
    glow.position.y = 0.62;
    this.group.add(glow);
    this.glowMaterial = glow.material as SpriteMaterial;

    this.group.visible = false;
  }

  get isActive(): boolean {
    return this.active;
  }

  setActive(active: boolean): void {
    if (this.active === active) return;
    this.active = active;
    this.group.visible = active;
  }

  update(dt: number, night: number): void {
    if (!this.active) return;
    this.time += dt;
    const flicker =
      0.88 +
      0.08 * Math.sin(this.time * 9.1) +
      0.04 * Math.sin(this.time * 23.7);
    const glow = Math.max(0.35, night);
    this.light.intensity = 18 * glow * flicker;
    this.flameMaterial.emissiveIntensity = 2.2 * flicker;
    this.glowMaterial.opacity = 0.55 * glow * flicker;
    this.group.scale.y = 0.97 + 0.04 * Math.sin(this.time * 11.3);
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
    this.light.dispose();
    this.glowMaterial.dispose();
    this.texture.dispose();
    this.group.clear();
  }
}
