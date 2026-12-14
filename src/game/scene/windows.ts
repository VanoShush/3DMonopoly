import {
  Mesh,
  MeshStandardMaterial,
  MeshToonMaterial,
  type Object3D,
} from 'three';

const WINDOW_GLOW = 0xffb45f;

type GlowMaterial = MeshStandardMaterial | MeshToonMaterial;

interface WindowEntry {
  material: GlowMaterial;
  phase: number;
}

/**
 * Собирает окна здания и плавно зажигает их тёплым свечением ночью.
 * Свет только emissive — без дополнительных источников света.
 */
export class WindowGlow {
  private entries: WindowEntry[] = [];
  private lastNight = 0;

  collect(root: Object3D): void {
    this.entries = [];
    let index = 0;
    root.traverse((object) => {
      if (!(object instanceof Mesh)) return;
      if (object.userData.windowLit !== true) return;
      const material = object.material;
      if (
        !(material instanceof MeshStandardMaterial) &&
        !(material instanceof MeshToonMaterial)
      ) {
        return;
      }
      material.emissive.setHex(WINDOW_GLOW);
      material.emissiveIntensity = 0;
      this.entries.push({ material, phase: index * 0.53 });
      index += 1;
    });
    this.update(this.lastNight);
  }

  update(night: number): void {
    this.lastNight = night;
    for (const entry of this.entries) {
      const variation = 0.86 + 0.14 * Math.sin(entry.phase + 1.7);
      entry.material.emissiveIntensity = night * 1.5 * variation;
    }
  }

  get count(): number {
    return this.entries.length;
  }
}
