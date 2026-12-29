import {
  BackSide,
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Fog,
  Mesh,
  MeshBasicMaterial,
  Points,
  PointsMaterial,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
} from 'three';
import { Clouds } from './clouds';
import { PALETTE } from './palette';

const NIGHT_TOP = new Color(PALETTE.nightTop);
const NIGHT_HORIZON = new Color(PALETTE.nightHorizon);
const DAY_TOP = new Color(PALETTE.skyTop);
const DAY_HORIZON = new Color(PALETTE.skyHorizon);
const SUNSET = new Color(PALETTE.coral);

export function sunAltitude(t: number): number {
  return Math.sin((t + 0.08) * Math.PI * 2);
}

export function daylight(t: number): number {
  const altitude = sunAltitude(t);
  return Math.max(0, Math.min(1, (altitude + 0.08) / 0.33));
}

/** 1 — глубокая ночь, 0 — день. Плавный переход в сумерках. */
export function nightAmount(t: number): number {
  const day = daylight(t);
  const k = Math.max(0, Math.min(1, (day - 0.1) / 0.32));
  return 1 - k * k * (3 - 2 * k);
}

/** Насколько выражен закат/рассвет: 1 у горизонта, 0 днём и ночью. */
export function sunsetAmount(t: number): number {
  const altitude = sunAltitude(t);
  return (
    Math.max(0, Math.min(1, 1 - Math.abs(altitude) / 0.24)) *
    Math.max(0, Math.min(1, (altitude + 0.35) / 0.6))
  );
}

export function sunDirection(t: number): Vector3 {
  const angle = (t + 0.08) * Math.PI * 2;
  return new Vector3(
    Math.cos(angle),
    Math.sin(angle),
    0.34,
  ).normalize();
}

export class Sky {
  private readonly dome: Mesh;
  private readonly stars: Points;
  private readonly sun: Mesh;
  private readonly material: ShaderMaterial;
  private readonly sunMaterial: MeshBasicMaterial;
  private readonly clouds: Clouds;
  private readonly moon: Mesh;
  private readonly moonMaterial: MeshBasicMaterial;

  constructor(scene: Scene) {
    this.material = new ShaderMaterial({
      side: BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: DAY_TOP.clone() },
        horizonColor: { value: DAY_HORIZON.clone() },
        sunColor: { value: SUNSET.clone() },
        sunDir: { value: sunDirection(0) },
      },
      vertexShader: `
        varying vec3 vWorldPosition;
        void main() {
          vec4 worldPosition = modelMatrix * vec4(position, 1.0);
          vWorldPosition = worldPosition.xyz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 horizonColor;
        uniform vec3 sunColor;
        uniform vec3 sunDir;
        varying vec3 vWorldPosition;
        void main() {
          vec3 dir = normalize(vWorldPosition);
          vec3 sun = normalize(sunDir);

          // Приземная дымка плотнее у горизонта, зенит глубже и холоднее.
          float elevation = clamp(dir.y, 0.0, 1.0);
          float haze = 1.0 - pow(elevation, 0.42);
          vec3 color = mix(topColor, horizonColor, haze);

          // Тонкая светлая полоса вдоль линии горизонта.
          float horizonBand = exp(-abs(dir.y) * 10.0);
          color += horizonColor * horizonBand * 0.1;

          // Рассеяние вперёд: широкий ореол (Mie) и яркое ядро (Rayleigh).
          float cosAngle = max(dot(dir, sun), 0.0);
          float halo = pow(cosAngle, 5.0);
          float glow = pow(cosAngle, 42.0);
          float inner = pow(cosAngle, 180.0);
          color += sunColor * (halo * 0.1 + glow * 0.28 + inner * 0.55);

          // Стилизованный солнечный диск — чуть крупнее настоящего, чтобы
          // читался в toon-масштабе сцены.
          float disk = smoothstep(0.99955, 0.99982, cosAngle);
          color += sunColor * disk * 1.25;

          // Ниже горизонта купол темнеет; там его всё равно закрывают горы.
          color = mix(color, horizonColor * 0.52, smoothstep(0.0, -0.28, dir.y));
          gl_FragColor = vec4(color, 1.0);
        }
      `,
    });

    this.dome = new Mesh(new SphereGeometry(360, 32, 18), this.material);
    this.dome.frustumCulled = false;
    scene.add(this.dome);

    const starPositions: number[] = [];
    for (let i = 0; i < 700; i += 1) {
      const u = Math.random();
      const v = Math.random();
      const theta = u * Math.PI * 2;
      const y = 1 - 2 * v;
      if (y < -0.04) continue;
      const horizontal = Math.sqrt(1 - y * y);
      const radius = 330;
      starPositions.push(
        Math.cos(theta) * horizontal * radius,
        y * radius,
        Math.sin(theta) * horizontal * radius,
      );
    }
    const starGeometry = new BufferGeometry();
    starGeometry.setAttribute(
      'position',
      new Float32BufferAttribute(starPositions, 3),
    );
    const starMaterial = new PointsMaterial({
      color: 0xfff3cf,
      size: 1.25,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      sizeAttenuation: true,
    });
    this.stars = new Points(starGeometry, starMaterial);
    this.stars.frustumCulled = false;
    scene.add(this.stars);

    this.sunMaterial = new MeshBasicMaterial({
      color: PALETTE.sun,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
      fog: false,
    });
    this.sun = new Mesh(new SphereGeometry(7, 16, 12), this.sunMaterial);
    this.sun.frustumCulled = false;
    scene.add(this.sun);

    this.moonMaterial = new MeshBasicMaterial({
      color: PALETTE.moon,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      fog: false,
    });
    this.moon = new Mesh(new SphereGeometry(5.5, 16, 12), this.moonMaterial);
    this.moon.frustumCulled = false;
    scene.add(this.moon);

    this.clouds = new Clouds(10);
    scene.add(this.clouds.group);

    scene.fog = new Fog(DAY_HORIZON.getHex(), 70, 340);
  }

  update(t: number, scene: Scene, dt = 0): void {
    const altitude = sunAltitude(t);
    const day = daylight(t);
    const sunset = sunsetAmount(t);

    const top = NIGHT_TOP.clone().lerp(DAY_TOP, day);
    const horizon = NIGHT_HORIZON.clone()
      .lerp(DAY_HORIZON, day)
      .lerp(SUNSET, sunset * 0.55);
    this.material.uniforms.topColor.value.copy(top);
    this.material.uniforms.horizonColor.value.copy(horizon);
    this.material.uniforms.sunDir.value.copy(sunDirection(t));

    const fog = scene.fog;
    if (fog instanceof Fog) {
      fog.color.copy(horizon).multiplyScalar(0.94);
    }

    (this.stars.material as PointsMaterial).opacity =
      Math.max(0, 1 - day * 1.8) * 0.85;

    const direction = sunDirection(t);
    this.sun.position.copy(direction).multiplyScalar(320);
    this.sun.position.y = Math.max(-30, this.sun.position.y);
    this.sunMaterial.opacity = altitude > -0.12 ? 0.65 : 0;
    this.sun.scale.setScalar(0.9 + Math.max(0, altitude) * 0.7);

    this.moon.position.copy(direction).multiplyScalar(-320);
    this.moon.position.y = Math.max(-40, this.moon.position.y);
    this.moonMaterial.opacity = Math.max(0, 1 - day * 1.7) * 0.9;
    this.clouds.setDaylight(day);
    this.clouds.update(dt);

    this.dome.position.set(0, 0, 0);
    this.stars.position.set(0, 0, 0);
  }

  setCloudCount(count: number): void {
    this.clouds.setCount(count);
  }

  dispose(): void {
    this.dome.geometry.dispose();
    this.material.dispose();
    this.sun.geometry.dispose();
    this.sunMaterial.dispose();
    this.moon.geometry.dispose();
    this.moonMaterial.dispose();
    this.clouds.dispose();
    this.stars.geometry.dispose();
    (this.stars.material as PointsMaterial).dispose();
  }
}
