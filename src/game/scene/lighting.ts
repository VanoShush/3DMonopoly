import {
  AmbientLight,
  Color,
  DirectionalLight,
  HemisphereLight,
  Scene,
} from 'three';
import { groundHeightAt } from '../world/heightfield';
import { PALETTE } from './palette';
import { daylight, sunAltitude } from './sky';

/** Полуохват теневой ортокамеры вокруг игрока; шаг квантования — 0.25 м. */
const SHADOW_EXTENT = 64;
const FOCUS_SNAP = 0.25;

const WARM = new Color(PALETTE.mustard);
const NOON = new Color(PALETTE.sun);
const NIGHT = new Color(PALETTE.nightHorizon).lerp(
  new Color(PALETTE.moon),
  0.25,
);

export class Lighting {
  private readonly hemi: HemisphereLight;
  private readonly ambient: AmbientLight;
  private readonly sun: DirectionalLight;

  constructor(scene: Scene) {
    this.hemi = new HemisphereLight(PALETTE.skyTop, PALETTE.grassDark, 0.7);
    scene.add(this.hemi);

    this.ambient = new AmbientLight(PALETTE.wallWhite, 0.22);
    scene.add(this.ambient);

    this.sun = new DirectionalLight(PALETTE.sun, 2.1);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.camera.left = -SHADOW_EXTENT;
    this.sun.shadow.camera.right = SHADOW_EXTENT;
    this.sun.shadow.camera.top = SHADOW_EXTENT;
    this.sun.shadow.camera.bottom = -SHADOW_EXTENT;
    this.sun.shadow.camera.near = 1;
    this.sun.shadow.camera.far = 480;
    this.sun.shadow.camera.updateProjectionMatrix();
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.025;
    this.sun.target.position.set(0, 0, -30);
    scene.add(this.sun);
    scene.add(this.sun.target);
  }

  /**
   * @param focusX, focusZ — точка, вокруг которой держим теневую ортокамеру
   * (обычно игрок). Небольшой охват даёт плотные мягкие тени деревьев и
   * персонажей на дороге вместо грубой карты на всю долину.
   */
  update(t: number, focusX = 0, focusZ = -30, dim = false): void {
    const altitude = sunAltitude(t);
    const day = daylight(t);
    const angle = (t + 0.08) * Math.PI * 2;
    const targetX = Math.round(focusX / FOCUS_SNAP) * FOCUS_SNAP;
    const targetZ = Math.round(focusZ / FOCUS_SNAP) * FOCUS_SNAP;
    const targetY = groundHeightAt(targetX, targetZ);
    this.sun.target.position.set(targetX, targetY, targetZ);
    this.sun.position.set(
      targetX + Math.cos(angle) * 135,
      targetY + Math.max(18, Math.max(0, altitude) * 145 + 20),
      targetZ + Math.sin(angle) * 85 + 35,
    );
    // Цель должна обновиться до расчёта теневой камеры в этом же кадре.
    this.sun.target.updateMatrixWorld();
    this.sun.updateMatrixWorld();
    this.sun.intensity = 0.12 + day * 2.15;
    this.sun.color.copy(NIGHT).lerp(WARM, Math.min(1, day * 2.4));
    this.sun.color.lerp(NOON, Math.max(0, altitude));

    this.hemi.intensity = 0.18 + day * 0.72;
    this.hemi.color.setHex(day > 0.4 ? PALETTE.skyTop : 0x4f6a9e);
    this.hemi.groundColor.setHex(
      day > 0.4 ? PALETTE.grassDark : 0x263329,
    );

    this.ambient.intensity = 0.08 + day * 0.18;

    if (dim) {
      // Диорама спальни: глобальный свет почти погашен, работают только
      // локальные источники комнаты.
      this.sun.intensity = 0;
      this.hemi.intensity = 0.04;
      this.hemi.color.setHex(0x33415c);
      this.hemi.groundColor.setHex(0x1a2030);
      this.ambient.intensity = 0.02;
    }
  }

  setShadowMapSize(size: number): void {
    this.sun.shadow.mapSize.set(size, size);
    if (this.sun.shadow.map) {
      this.sun.shadow.map.dispose();
      this.sun.shadow.map = null;
    }
  }

  dispose(): void {
    this.hemi.dispose();
    this.ambient.dispose();
    this.sun.dispose();
  }
}

export const SHADOW_COVERAGE = SHADOW_EXTENT;
