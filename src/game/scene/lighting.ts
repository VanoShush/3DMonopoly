import {
  AmbientLight,
  Color,
  DirectionalLight,
  HemisphereLight,
  Scene,
} from 'three';
import { daylight, sunAltitude } from './sky';

const WARM = new Color(0xffd9a3);
const NOON = new Color(0xfff4dd);
const NIGHT = new Color(0x6f86b8);

export class Lighting {
  private readonly hemi: HemisphereLight;
  private readonly ambient: AmbientLight;
  private readonly sun: DirectionalLight;

  constructor(scene: Scene) {
    this.hemi = new HemisphereLight(0xcfe9ff, 0x5b6b45, 0.7);
    scene.add(this.hemi);

    this.ambient = new AmbientLight(0xffffff, 0.22);
    scene.add(this.ambient);

    this.sun = new DirectionalLight(0xfff2d0, 2.1);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.camera.left = -120;
    this.sun.shadow.camera.right = 120;
    this.sun.shadow.camera.top = 135;
    this.sun.shadow.camera.bottom = -135;
    this.sun.shadow.camera.near = 1;
    this.sun.shadow.camera.far = 320;
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.02;
    this.sun.target.position.set(0, 0, -30);
    scene.add(this.sun);
    scene.add(this.sun.target);
  }

  update(t: number): void {
    const altitude = sunAltitude(t);
    const day = daylight(t);
    const angle = (t + 0.08) * Math.PI * 2;
    this.sun.position.set(
      Math.cos(angle) * 135,
      Math.max(18, Math.max(0, altitude) * 145 + 20),
      Math.sin(angle) * 85 + 35,
    );
    this.sun.intensity = 0.12 + day * 2.15;
    this.sun.color.copy(NIGHT).lerp(WARM, Math.min(1, day * 2.4));
    this.sun.color.lerp(NOON, Math.max(0, altitude));

    this.hemi.intensity = 0.18 + day * 0.72;
    this.hemi.color.setHex(day > 0.4 ? 0xcfe9ff : 0x4f6a9e);
    this.hemi.groundColor.setHex(day > 0.4 ? 0x66784e : 0x263329);

    this.ambient.intensity = 0.08 + day * 0.18;
  }

  dispose(): void {
    this.hemi.dispose();
    this.ambient.dispose();
    this.sun.dispose();
  }
}
