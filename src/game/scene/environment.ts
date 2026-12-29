import {
  CanvasTexture,
  EquirectangularReflectionMapping,
  PMREMGenerator,
  SRGBColorSpace,
  type Scene,
  type WebGLRenderTarget,
  type WebGLRenderer,
} from 'three';
import { PALETTE } from './palette';
import {
  daylight,
  nightAmount,
  sunDirection,
  sunsetAmount,
} from './sky';

type Rgb = [number, number, number];

const hexToRgb = (hex: number): Rgb => [
  (hex >> 16) & 255,
  (hex >> 8) & 255,
  hex & 255,
];

const DAY_TOP = hexToRgb(PALETTE.skyTop);
const DAY_HORIZON = hexToRgb(PALETTE.skyHorizon);
const NIGHT_TOP = hexToRgb(PALETTE.nightTop);
const NIGHT_HORIZON = hexToRgb(PALETTE.nightHorizon);
const SUNSET = hexToRgb(PALETTE.coral);
const SUN_COLOR = hexToRgb(PALETTE.sun);

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));
const mixRgb = (a: Rgb, b: Rgb, t: number): Rgb => [
  lerp(a[0], b[0], t),
  lerp(a[1], b[1], t),
  lerp(a[2], b[2], t),
];

const ENV_WIDTH = 128;
const ENV_HEIGHT = 64;
const BUCKETS = 24;

interface EnvCanvas {
  canvas: HTMLCanvasElement;
  pixels: ImageData;
}

function makeEnvCanvas(): EnvCanvas {
  const canvas = document.createElement('canvas');
  canvas.width = ENV_WIDTH;
  canvas.height = ENV_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D недоступен для карты окружения');
  return { canvas, pixels: ctx.createImageData(ENV_WIDTH, ENV_HEIGHT) };
}

/** Рисует эквиректангулярную карту неба, леса и земли для отражений. */
function paintEnvironment(target: EnvCanvas, phase: number): void {
  const day = daylight(phase);
  const night = nightAmount(phase);
  const sunset = sunsetAmount(phase);
  const sun = sunDirection(phase);

  const top = mixRgb(NIGHT_TOP, DAY_TOP, day);
  let horizon = mixRgb(NIGHT_HORIZON, DAY_HORIZON, day);
  horizon = mixRgb(horizon, SUNSET, sunset * 0.55);
  const sunTint: Rgb = mixRgb(SUN_COLOR, SUNSET, sunset * 0.45);
  const forestDay: Rgb = [50, 78, 52];
  const forestNight: Rgb = [12, 22, 26];
  const forest = mixRgb(forestNight, forestDay, day);
  const ground: Rgb = mixRgb([8, 14, 14], [72, 82, 54], day * 0.8);

  const data = target.pixels.data;
  for (let y = 0; y < ENV_HEIGHT; y += 1) {
    const elevation = (0.5 - (y + 0.5) / ENV_HEIGHT) * Math.PI;
    const sinElev = Math.sin(elevation);
    const cosElev = Math.cos(elevation);
    for (let x = 0; x < ENV_WIDTH; x += 1) {
      const azimuth = ((x + 0.5) / ENV_WIDTH - 0.5) * Math.PI * 2;
      const dx = cosElev * Math.cos(azimuth);
      const dy = sinElev;
      const dz = cosElev * Math.sin(azimuth);

      let r: number;
      let g: number;
      let b: number;
      if (dy >= 0) {
        const haze = 1 - Math.pow(clamp01(dy), 0.42);
        let color = mixRgb(top, horizon, haze);
        const cosSun = Math.max(0, dx * sun.x + dy * sun.y + dz * sun.z);
        const glow = Math.pow(cosSun, 6) * 0.14 + Math.pow(cosSun, 48) * 0.35;
        color = [
          color[0] + sunTint[0] * glow,
          color[1] + sunTint[1] * glow,
          color[2] + sunTint[2] * glow,
        ];
        // Лесная полоса у линии горизонта — чтобы в лужах отражался
        // не только купол неба, но и тёмная зелень леса.
        const treeLine =
          0.06 +
          Math.sin(azimuth * 7 + 1.3) * 0.022 +
          Math.sin(azimuth * 17 - 0.4) * 0.012;
        if (dy < treeLine) {
          const density = 1 - dy / treeLine;
          const mixFactor = 0.82 * Math.min(1, density * 1.6);
          color = mixRgb(color, forest, mixFactor);
        }
        r = color[0];
        g = color[1];
        b = color[2];
      } else {
        const depth = clamp01(-dy * 3.2);
        const color = mixRgb(forest, ground, depth);
        r = color[0];
        g = color[1];
        b = color[2];
      }

      // Ночь гасит отражения, но оставляет холодный контур неба.
      const dim = 1 - night * 0.25;
      const index = (y * ENV_WIDTH + x) * 4;
      data[index] = Math.max(0, Math.min(255, Math.round(r * dim)));
      data[index + 1] = Math.max(0, Math.min(255, Math.round(g * dim)));
      data[index + 2] = Math.max(0, Math.min(255, Math.round(b * dim)));
      data[index + 3] = 255;
    }
  }
}

/**
 * Дешёвые отражения для воды, мокрых дорог и лужиц: эквиректангулярная карта
 * неба/леса пересобирается 24 раза за игровой цикл и через PMREM попадает в
 * scene.environment. В рантайме это не добавляет ни одного draw call.
 */
export class SceneEnvironment {
  private readonly scene: Scene;
  private readonly pmrem: PMREMGenerator;
  private readonly envCanvas: EnvCanvas;
  private texture: CanvasTexture | null = null;
  private target: WebGLRenderTarget | null = null;
  private lastBucket = -1;

  constructor(renderer: WebGLRenderer, scene: Scene) {
    this.scene = scene;
    this.pmrem = new PMREMGenerator(renderer);
    this.pmrem.compileEquirectangularShader();
    this.envCanvas = makeEnvCanvas();
    // Небольшая добавка IBL для матовых материалов; у мокрых покрытий, воды и
    // лужиц envMap назначается напрямую со своим envMapIntensity (см. ниже).
    this.scene.environmentIntensity = 0.08;
  }

  update(t: number): void {
    const bucket = ((Math.round(t * BUCKETS) % BUCKETS) + BUCKETS) % BUCKETS;
    if (bucket === this.lastBucket) return;
    this.lastBucket = bucket;
    const phase = bucket / BUCKETS;

    paintEnvironment(this.envCanvas, phase);
    const ctx = this.envCanvas.canvas.getContext('2d');
    ctx?.putImageData(this.envCanvas.pixels, 0, 0);

    if (!this.texture) {
      this.texture = new CanvasTexture(this.envCanvas.canvas);
      this.texture.mapping = EquirectangularReflectionMapping;
      this.texture.colorSpace = SRGBColorSpace;
    } else {
      this.texture.needsUpdate = true;
    }

    const next = this.pmrem.fromEquirectangular(this.texture);
    this.scene.environment = next.texture;
    this.applyReflectiveMaterials(next.texture);
    this.target?.dispose();
    this.target = next;
  }

  /**
   * В r180 scene.environmentIntensity перекрывает material.envMapIntensity для
   * материалов без собственного envMap. Поэтому воде, лужам, мокрым дорогам и
   * брусчатке выдаём карту окружения напрямую — у каждой свой коэффициент.
   */
  private applyReflectiveMaterials(texture: WebGLRenderTarget['texture']): void {
    this.scene.traverse((object) => {
      const mesh = object as { isMesh?: boolean; material?: unknown };
      if (!mesh.isMesh || !mesh.material) return;
      const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const raw of list) {
        const material = raw as {
          isMeshStandardMaterial?: boolean;
          envMap?: unknown;
          envMapIntensity?: number;
          userData?: { envIntensity?: number; environmentApplied?: boolean };
          needsUpdate?: boolean;
        };
        if (!material.isMeshStandardMaterial || !material.userData) continue;
        const intensity = material.userData.envIntensity;
        if (typeof intensity !== 'number') continue;
        material.envMap = texture;
        material.envMapIntensity = intensity;
        if (!material.userData.environmentApplied) {
          material.userData.environmentApplied = true;
          material.needsUpdate = true;
        }
      }
    });
  }

  dispose(): void {
    this.target?.dispose();
    this.target = null;
    this.texture?.dispose();
    this.texture = null;
    this.pmrem.dispose();
    this.scene.environment = null;
  }
}
