import {
  BufferGeometry,
  CatmullRomCurve3,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshStandardMaterial,
  Vector2,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ROADS } from '../../data/world';
import { groundHeightAt } from '../world/heightfield';
import type { WorldPart } from '../worldTypes';
import { hash2d } from './noise';
import { roadTopOffsetAt } from './roads';
import { puddleNormalTexture } from './textures';

export interface PuddleSpot {
  x: number;
  z: number;
  y: number;
  /** Полуоси эллипса лужи в метрах. */
  rx: number;
  rz: number;
  rotation: number;
}

export interface Puddles extends WorldPart {
  spots: PuddleSpot[];
  update: (dt: number) => void;
}

interface PuddleDef {
  x: number;
  z: number;
  rx: number;
  rz: number;
  rotation: number;
  seed: number;
}

// На площади роль «мокрых пятен» играет карта шероховатости брусчатки,
// а лужи оставляем грунтовым дорогам, где они читаются как настоящая грязь.
const PLAZA_PUDDLES: PuddleDef[] = [];

const RING_SEGMENTS = 20;

function dirtPuddles(): PuddleDef[] {
  const defs: PuddleDef[] = [];
  ROADS.forEach((road, roadIndex) => {
    if (road.kind !== 'dirt') return;
    const curve = new CatmullRomCurve3(
      road.points.map(([x, z]) => new Vector3(x, 0, z)),
      false,
      'centripetal',
    );
    const length = curve.getLength();
    const count = Math.max(2, Math.floor(length / 5.2));
    for (let i = 0; i < count; i += 1) {
      const roll = hash2d(i, roadIndex + 1, 211);
      if (roll > 0.62) continue;
      const t = Math.min(0.97, Math.max(0.03, (i + 0.5) / count + (hash2d(i, roadIndex, 223) - 0.5) * 0.6 / count));
      const point = curve.getPointAt(t);
      const tangent = curve.getTangentAt(t).normalize();
      const side = new Vector3(-tangent.z, 0, tangent.x);
      const offset = (hash2d(i, roadIndex, 227) * 2 - 1) * road.width * 0.28;
      const x = point.x + side.x * offset;
      const z = point.z + side.z * offset;
      const radius = 0.5 + hash2d(i, roadIndex, 229) * 0.62;
      defs.push({
        x,
        z,
        rx: radius * (1.3 + hash2d(i, roadIndex, 233) * 0.5),
        rz: radius,
        rotation: Math.atan2(tangent.x, tangent.z),
        seed: 100 + roadIndex * 31 + i,
      });
    }
  });
  return defs;
}

function puddleGeometry(def: PuddleDef): BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const surfaceAt = (x: number, z: number): number =>
    groundHeightAt(x, z) + roadTopOffsetAt(x, z) + 0.012;
  const sin = Math.sin(def.rotation);
  const cos = Math.cos(def.rotation);

  const pushVertex = (u: number, v: number): void => {
    // Локальные оси эллипса: вдоль дороги (u) и поперёк (v).
    const lx = u * def.rx;
    const lz = v * def.rz;
    // rotation — угол направления дороги в плоскости XZ.
    const x = def.x + lx * sin + lz * cos;
    const z = def.z + lx * cos - lz * sin;
    positions.push(x, surfaceAt(x, z), z);
  };

  // Центр.
  pushVertex(0, 0);
  uvs.push(0.5, 0.5);
  for (let i = 0; i < RING_SEGMENTS; i += 1) {
    const angle = (i / RING_SEGMENTS) * Math.PI * 2;
    const irregular =
      1 +
      Math.sin(angle * 3 + def.seed * 1.7) * 0.12 +
      Math.sin(angle * 5 - def.seed * 0.9) * 0.07;
    const u = Math.cos(angle) * irregular;
    const v = Math.sin(angle) * irregular;
    pushVertex(u, v);
    uvs.push(0.5 + u * 0.5, 0.5 + v * 0.5);
  }
  // Верхняя сторона: центр -> текущая точка кольца -> следующая.
  // Базис (вдоль дороги, поперёк) правосторонний, поэтому обход кольца
  // против часовой даёт нормаль вверх.
  for (let i = 0; i < RING_SEGMENTS; i += 1) {
    const a = 1 + i;
    const b = 1 + ((i + 1) % RING_SEGMENTS);
    indices.push(0, a, b);
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

/**
 * Лужи на грунтовых дорогах и площади: один merged-меш (1 draw call) с
 * низкой шероховатостью, анимированной картой нормалей и отражениями из
 * scene.environment (небо + полоса леса).
 */
export function createPuddles(): Puddles {
  const group = new Group();
  group.name = 'puddles';
  const defs = [...PLAZA_PUDDLES, ...dirtPuddles()];
  const geometries: BufferGeometry[] = [];
  const spots: PuddleSpot[] = [];
  for (const def of defs) {
    geometries.push(puddleGeometry(def));
    spots.push({
      x: def.x,
      z: def.z,
      y: groundHeightAt(def.x, def.z) + roadTopOffsetAt(def.x, def.z) + 0.012,
      rx: def.rx,
      rz: def.rz,
      rotation: def.rotation,
    });
  }
  const merged = geometries.length > 0 ? mergeGeometries(geometries, false) : null;
  for (const geometry of geometries) geometry.dispose();
  if (merged) {
    merged.computeBoundingSphere();
    const normalMap = puddleNormalTexture();
    normalMap.repeat.set(1, 1);
    const material = new MeshStandardMaterial({
      color: 0x7c97a1,
      normalMap,
      normalScale: new Vector2(0.5, 0.5),
      roughness: 0.035,
      metalness: 0.88,
      envMapIntensity: 0.72,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    // Карта окружения и коэффициент отражений назначаются из SceneEnvironment.
    material.userData.envIntensity = 0.72;
    const mesh = new Mesh(merged, material);
    mesh.name = 'puddles-mesh';
    mesh.renderOrder = 2;
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  return {
    group,
    colliders: [],
    spots,
    update: (dt: number) => {
      const map = (group.children[0] as Mesh | undefined)?.material as
        | MeshStandardMaterial
        | undefined;
      if (!map?.normalMap) return;
      map.normalMap.offset.x = (map.normalMap.offset.x + dt * 0.01) % 1;
      map.normalMap.offset.y = (map.normalMap.offset.y + dt * 0.017) % 1;
    },
  };
}

export function isInsidePuddle(spot: PuddleSpot, x: number, z: number): number {
  const dx = x - spot.x;
  const dz = z - spot.z;
  const cos = Math.cos(spot.rotation);
  const sin = Math.sin(spot.rotation);
  // Обратное преобразование к осям эллипса из puddleGeometry.
  const lx = dx * sin + dz * cos;
  const lz = dx * cos - dz * sin;
  return (lx * lx) / (spot.rx * spot.rx) + (lz * lz) / (spot.rz * spot.rz);
}
