import {
  AdditiveBlending,
  BufferGeometry,
  Color,
  DataTexture,
  DynamicDrawUsage,
  Float32BufferAttribute,
  Group,
  LinearFilter,
  NormalBlending,
  Points,
  RGBAFormat,
  ShaderMaterial,
  SRGBColorSpace,
  type Blending,
} from 'three';
import { BUILDINGS, buildingChimneyWorld } from '../../data/villageLayout';
import { LAKE, WATER_LEVEL } from '../../data/world';
import { groundHeightAt } from '../world/heightfield';
import { isInsidePuddle, type PuddleSpot } from './puddles';
import { roadTopOffsetAt } from './roads';

type ParticleTextureKind = 'disc' | 'ring';

function makeParticleTexture(kind: ParticleTextureKind): DataTexture {
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const dx = (x + 0.5) / size - 0.5;
      const dy = (y + 0.5) / size - 0.5;
      const r = Math.min(1, Math.hypot(dx, dy) * 2);
      let alpha: number;
      if (kind === 'disc') {
        alpha = Math.pow(Math.max(0, 1 - r), 1.7);
      } else {
        // Мягкое кольцо для кругов на воде.
        const ring = Math.exp(-Math.pow((r - 0.78) / 0.09, 2));
        const inner = Math.exp(-Math.pow((r - 0.6) / 0.05, 2)) * 0.35;
        alpha = Math.min(1, Math.max(0, ring + inner));
      }
      const index = (y * size + x) * 4;
      data[index] = 255;
      data[index + 1] = 255;
      data[index + 2] = 255;
      data[index + 3] = Math.round(alpha * 255);
    }
  }
  const texture = new DataTexture(data, size, size, RGBAFormat);
  texture.minFilter = LinearFilter;
  texture.magFilter = LinearFilter;
  texture.generateMipmaps = false;
  texture.colorSpace = SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

export interface ParticleSpawn {
  x: number;
  y: number;
  z: number;
  vx?: number;
  vy?: number;
  vz?: number;
  life: number;
  size0: number;
  size1: number;
  color: number;
  alpha?: number;
  gravity?: number;
  drag?: number;
  fadeIn?: number;
  fadeOut?: number;
}

interface Particle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  size0: number;
  size1: number;
  r: number;
  g: number;
  b: number;
  alpha: number;
  gravity: number;
  drag: number;
  fadeIn: number;
  fadeOut: number;
}

const PARTICLE_VERTEX = `
  attribute float aSize;
  attribute vec3 aColor;
  attribute float aAlpha;
  uniform float uScale;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = clamp(aSize * uScale / max(0.25, -mv.z), 1.0, 320.0);
    vColor = aColor;
    vAlpha = aAlpha;
  }
`;

const PARTICLE_FRAGMENT = `
  uniform sampler2D uMap;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    float mask = texture2D(uMap, gl_PointCoord).a;
    float alpha = mask * vAlpha;
    if (alpha < 0.004) discard;
    gl_FragColor = vec4(vColor, alpha);
  }
`;

/**
 * Пул частиц на один Points (1 draw call): позиции/размеры/цвета обновляются
 * на CPU, для камеры частицы всегда билборды (gl_PointSize).
 */
export class ParticlePool {
  readonly points: Points;
  private readonly capacity: number;
  private readonly particles: Particle[] = [];
  private readonly positions: Float32Array;
  private readonly sizes: Float32Array;
  private readonly colors: Float32Array;
  private readonly alphas: Float32Array;
  private readonly texture: DataTexture;
  private readonly material: ShaderMaterial;
  private cursor = 0;
  private activeCount = 0;

  constructor(capacity: number, kind: ParticleTextureKind, blending: Blending) {
    this.capacity = capacity;
    for (let i = 0; i < capacity; i += 1) {
      this.particles.push({
        active: false,
        x: 0, y: 0, z: 0,
        vx: 0, vy: 0, vz: 0,
        age: 0, life: 0,
        size0: 0, size1: 0,
        r: 1, g: 1, b: 1,
        alpha: 0,
        gravity: 0, drag: 0,
        fadeIn: 0.1, fadeOut: 0.5,
      });
    }

    const geometry = new BufferGeometry();
    const positionAttr = new Float32BufferAttribute(new Float32Array(capacity * 3), 3);
    positionAttr.setUsage(DynamicDrawUsage);
    geometry.setAttribute('position', positionAttr);
    geometry.setAttribute('aSize', new Float32BufferAttribute(new Float32Array(capacity), 1));
    geometry.setAttribute('aColor', new Float32BufferAttribute(new Float32Array(capacity * 3), 3));
    geometry.setAttribute('aAlpha', new Float32BufferAttribute(new Float32Array(capacity), 1));
    geometry.setDrawRange(0, 0);
    // Пишем в те же типизированные массивы, что лежат в атрибутах геометрии
    // (конструктор BufferAttribute может скопировать переданный массив).
    this.positions = geometry.getAttribute('position').array as Float32Array;
    this.sizes = geometry.getAttribute('aSize').array as Float32Array;
    this.colors = geometry.getAttribute('aColor').array as Float32Array;
    this.alphas = geometry.getAttribute('aAlpha').array as Float32Array;

    this.texture = makeParticleTexture(kind);
    this.material = new ShaderMaterial({
      name: `Particles-${kind}`,
      vertexShader: PARTICLE_VERTEX,
      fragmentShader: PARTICLE_FRAGMENT,
      uniforms: {
        uMap: { value: this.texture },
        uScale: { value: 1000 },
      },
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending,
    });
    this.points = new Points(geometry, this.material);
    this.points.name = `particles-${kind}`;
    this.points.frustumCulled = false;
    this.points.renderOrder = 4;
  }

  spawn(options: ParticleSpawn): void {
    // Кольцевой поиск свободного слота: при переполнении переиспользуем самый
    // старый слот, чтобы не терять новые эффекты.
    let slot = -1;
    for (let i = 0; i < this.capacity; i += 1) {
      const index = (this.cursor + i) % this.capacity;
      if (!this.particles[index].active) {
        slot = index;
        break;
      }
    }
    if (slot < 0) {
      slot = this.cursor % this.capacity;
    }
    this.cursor = (slot + 1) % this.capacity;
    const particle = this.particles[slot];
    const color = new Color(options.color);
    particle.active = true;
    particle.x = options.x;
    particle.y = options.y;
    particle.z = options.z;
    particle.vx = options.vx ?? 0;
    particle.vy = options.vy ?? 0;
    particle.vz = options.vz ?? 0;
    particle.age = 0;
    particle.life = Math.max(0.01, options.life);
    particle.size0 = options.size0;
    particle.size1 = options.size1;
    particle.r = color.r;
    particle.g = color.g;
    particle.b = color.b;
    particle.alpha = options.alpha ?? 0.6;
    particle.gravity = options.gravity ?? 0;
    particle.drag = options.drag ?? 0;
    particle.fadeIn = options.fadeIn ?? 0.08;
    particle.fadeOut = options.fadeOut ?? 0.55;
  }

  update(dt: number): void {
    let count = 0;
    for (const particle of this.particles) {
      if (!particle.active) continue;
      particle.age += dt;
      if (particle.age >= particle.life) {
        particle.active = false;
        continue;
      }
      const damping = Math.exp(-particle.drag * dt);
      particle.vx *= damping;
      particle.vz *= damping;
      particle.vy = particle.vy * damping - particle.gravity * dt;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.z += particle.vz * dt;

      const t = particle.age / particle.life;
      const fadeIn =
        particle.fadeIn <= 0 ? 1 : Math.min(1, t / particle.fadeIn);
      const fadeOutStart = 1 - particle.fadeOut;
      const fadeOut =
        t <= fadeOutStart
          ? 1
          : Math.max(0, 1 - (t - fadeOutStart) / Math.max(0.001, particle.fadeOut));
      const alpha = particle.alpha * fadeIn * fadeOut;
      const size = particle.size0 + (particle.size1 - particle.size0) * t;
      const base = count * 3;
      this.positions[base] = particle.x;
      this.positions[base + 1] = particle.y;
      this.positions[base + 2] = particle.z;
      this.colors[base] = particle.r;
      this.colors[base + 1] = particle.g;
      this.colors[base + 2] = particle.b;
      this.sizes[count] = size;
      this.alphas[count] = alpha;
      count += 1;
    }
    this.activeCount = count;
    const geometry = this.points.geometry;
    geometry.setDrawRange(0, count);
    geometry.getAttribute('position').needsUpdate = true;
    geometry.getAttribute('aSize').needsUpdate = true;
    geometry.getAttribute('aColor').needsUpdate = true;
    geometry.getAttribute('aAlpha').needsUpdate = true;
  }

  setProjection(viewportHeightPx: number, fovDeg: number): void {
    const fov = (fovDeg * Math.PI) / 180;
    this.material.uniforms.uScale.value =
      Math.max(1, viewportHeightPx) / (2 * Math.tan(fov / 2));
  }

  get active(): number {
    return this.activeCount;
  }

  dispose(): void {
    this.points.geometry.dispose();
    this.material.dispose();
    this.texture.dispose();
  }
}

export type StepSurface = 'puddle' | 'road' | 'ground';

export function stepSurfaceAt(
  x: number,
  z: number,
  spots: PuddleSpot[],
): StepSurface {
  for (const spot of spots) {
    if (isInsidePuddle(spot, x, z) <= 1) return 'puddle';
  }
  return roadTopOffsetAt(x, z) > 0.001 ? 'road' : 'ground';
}

function randRange(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

/**
 * Игровые эффекты частиц: пыль/брызги из-под ног, круги на лужах и озере,
 * искры из трубы мастерской. Три пула = три draw calls.
 */
export class ParticleEffects {
  readonly group = new Group();
  private readonly dust = new ParticlePool(150, 'disc', NormalBlending);
  private readonly sparks = new ParticlePool(40, 'disc', AdditiveBlending);
  private readonly ripples = new ParticlePool(40, 'ring', NormalBlending);
  private readonly spots: PuddleSpot[];
  private rippleTimer = 0.35;
  private lakeTimer = 1.1;
  private sparksTimer = 0.6;
  private readonly chimney = (() => {
    const workshop = BUILDINGS.workshop;
    const point = buildingChimneyWorld(workshop);
    return {
      x: point.x,
      y: groundHeightAt(workshop.x, workshop.z) + workshop.chimney.y - 0.1,
      z: point.z,
    };
  })();

  constructor(spots: PuddleSpot[]) {
    this.spots = spots;
    this.group.name = 'particle-effects';
    this.group.add(this.dust.points, this.sparks.points, this.ripples.points);
  }

  setViewport(viewportHeightPx: number, fovDeg: number): void {
    this.dust.setProjection(viewportHeightPx, fovDeg);
    this.sparks.setProjection(viewportHeightPx, fovDeg);
    this.ripples.setProjection(viewportHeightPx, fovDeg);
  }

  footstep(x: number, z: number, running: boolean): void {
    const surface = stepSurfaceAt(x, z, this.spots);
    const y = groundHeightAt(x, z) + roadTopOffsetAt(x, z);
    if (surface === 'puddle') {
      // Брызги из лужи + расходящееся кольцо.
      for (let i = 0; i < (running ? 6 : 4); i += 1) {
        const angle = Math.random() * Math.PI * 2;
        const speed = randRange(0.5, 1.7) * (running ? 1.25 : 1);
        this.dust.spawn({
          x: x + Math.cos(angle) * 0.1,
          y: y + 0.06,
          z: z + Math.sin(angle) * 0.1,
          vx: Math.cos(angle) * speed,
          vy: randRange(1.1, 2.3) * (running ? 1.15 : 1),
          vz: Math.sin(angle) * speed,
          life: randRange(0.3, 0.48),
          size0: randRange(0.06, 0.1),
          size1: 0.02,
          color: 0xd8f0fa,
          alpha: 0.8,
          gravity: 7,
          fadeIn: 0.03,
          fadeOut: 0.45,
        });
      }
      this.ripples.spawn({
        x,
        y: y + 0.035,
        z,
        life: 0.62,
        size0: 0.22,
        size1: 1.15,
        color: 0xe4f5ff,
        alpha: 0.55,
        fadeIn: 0.04,
        fadeOut: 0.55,
      });
      return;
    }
    if (surface === 'road') {
      const count = running ? 3 : 2;
      for (let i = 0; i < count; i += 1) {
        this.dust.spawn({
          x: x + randRange(-0.12, 0.12),
          y: y + 0.08,
          z: z + randRange(-0.12, 0.12),
          vx: randRange(-0.35, 0.35),
          vy: randRange(0.25, 0.55) * (running ? 1.3 : 1),
          vz: randRange(-0.25, 0.35),
          life: randRange(0.38, 0.58),
          size0: randRange(0.1, 0.16),
          size1: randRange(0.32, 0.5) * (running ? 1.2 : 1),
          color: 0x9a8468,
          alpha: running ? 0.32 : 0.24,
          gravity: -0.1,
          drag: 1.6,
          fadeOut: 0.65,
        });
      }
      return;
    }
    if (!running) return;
    // Лёгкая пыль/травинки при беге по траве.
    for (let i = 0; i < 2; i += 1) {
      this.dust.spawn({
        x: x + randRange(-0.1, 0.1),
        y: y + 0.07,
        z: z + randRange(-0.1, 0.1),
        vx: randRange(-0.3, 0.3),
        vy: randRange(0.2, 0.4),
        vz: randRange(-0.25, 0.25),
        life: randRange(0.32, 0.46),
        size0: randRange(0.08, 0.12),
        size1: randRange(0.24, 0.34),
        color: 0xcdd2a6,
        alpha: 0.2,
        gravity: -0.05,
        drag: 1.8,
        fadeOut: 0.7,
      });
    }
  }

  update(dt: number, _time: number): void {
    this.rippleTimer -= dt;
    if (this.rippleTimer <= 0) {
      this.rippleTimer = 0.6 + Math.random() * 0.55;
      if (this.spots.length > 0) {
        const spot = this.spots[Math.floor(Math.random() * this.spots.length)];
        const angle = Math.random() * Math.PI * 2;
        const radius = Math.sqrt(Math.random()) * 0.72;
        const dx = Math.cos(angle) * spot.rx * radius;
        const dz = Math.sin(angle) * spot.rz * radius;
        this.ripples.spawn({
          x: spot.x + dx,
          y: spot.y + 0.02,
          z: spot.z + dz,
          life: 1.7 + Math.random() * 0.5,
          size0: 0.2,
          size1: 1.15 + Math.random() * 0.45,
          color: 0xdaf2ff,
          alpha: 0.42,
          fadeIn: 0.08,
          fadeOut: 0.6,
        });
      }
    }

    this.lakeTimer -= dt;
    if (this.lakeTimer <= 0) {
      this.lakeTimer = 0.55 + Math.random() * 0.7;
      const angle = Math.random() * Math.PI * 2;
      const radius = Math.sqrt(Math.random()) * 0.82;
      this.ripples.spawn({
        x: LAKE.x + Math.cos(angle) * LAKE.rx * radius,
        y: WATER_LEVEL + 0.035,
        z: LAKE.z + Math.sin(angle) * LAKE.rz * radius,
        life: 2.2 + Math.random() * 0.7,
        size0: 0.3,
        size1: 1.8 + Math.random() * 0.5,
        color: 0xdcf5ff,
        alpha: 0.34,
        fadeIn: 0.1,
        fadeOut: 0.55,
      });
    }

    this.sparksTimer -= dt;
    if (this.sparksTimer <= 0) {
      this.sparksTimer = 0.65 + Math.random() * 0.75;
      const count = 1 + Math.floor(Math.random() * 3);
      for (let i = 0; i < count; i += 1) {
        this.sparks.spawn({
          x: this.chimney.x + randRange(-0.12, 0.12),
          y: this.chimney.y + randRange(0, 0.25),
          z: this.chimney.z + randRange(-0.12, 0.12),
          vx: randRange(0.25, 0.75),
          vy: randRange(0.8, 1.9),
          vz: randRange(-0.35, -0.05),
          life: randRange(0.65, 1.2),
          size0: randRange(0.055, 0.085),
          size1: 0.02,
          color: Math.random() > 0.45 ? 0xffc56b : 0xff8a3d,
          alpha: 0.95,
          gravity: -0.35,
          drag: 0.35,
          fadeIn: 0.04,
          fadeOut: 0.5,
        });
      }
    }

    this.dust.update(dt);
    this.sparks.update(dt);
    this.ripples.update(dt);
  }

  getStats(): { dust: number; sparks: number; ripples: number } {
    return {
      dust: this.dust.active,
      sparks: this.sparks.active,
      ripples: this.ripples.active,
    };
  }

  dispose(): void {
    this.dust.dispose();
    this.sparks.dispose();
    this.ripples.dispose();
    this.group.clear();
  }
}
