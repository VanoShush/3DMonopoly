import {
  BufferGeometry,
  CatmullRomCurve3,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshStandardMaterial,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ROADS, type RoadDef } from '../../data/world';
import { groundHeightAt } from '../world/heightfield';
import type { WorldPart } from '../worldTypes';
import {
  mudNormalTexture,
  mudRoughnessTexture,
  mudTexture,
} from './textures';

const COLORS: Record<RoadDef['kind'], number> = {
  road: 0x9a9387,
  lane: 0xa1927e,
  dirt: 0x9b7c55,
};

const SHOULDER_COLORS: Record<RoadDef['kind'], number> = {
  road: 0x867f74,
  lane: 0x8d8171,
  dirt: 0x8a6f4f,
};

/** Длина тайла текстуры вдоль дороги: примерно квадратный тайл на ширину полотна. */
const TILE_LENGTH: Record<RoadDef['kind'], number> = {
  road: 8,
  lane: 6.4,
  dirt: 3.6,
};

function ribbonGeometry(
  road: RoadDef,
  width: number,
  yOffset: number,
  tileLength: number,
): BufferGeometry {
  const curve = new CatmullRomCurve3(
    road.points.map(([x, z]) => new Vector3(x, 0, z)),
    false,
    'centripetal',
  );
  const length = curve.getLength();
  const steps = Math.max(24, Math.ceil(length / 1.6));
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  let travelled = 0;
  const previous = new Vector3();

  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const point = curve.getPoint(t);
    const tangent = curve.getTangent(t).normalize();
    const side = new Vector3(-tangent.z, 0, tangent.x);
    if (i > 0) travelled += point.distanceTo(previous);
    previous.copy(point);
    const half = width / 2;
    for (const sign of [-1, 1]) {
      const x = point.x + side.x * half * sign;
      const z = point.z + side.z * half * sign;
      positions.push(x, groundHeightAt(x, z) + yOffset, z);
      uvs.push(sign < 0 ? 0 : 1, travelled / tileLength);
    }
    if (i < steps) {
      const base = i * 2;
      indices.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function roadMaterial(kind: RoadDef['kind'], shoulder: boolean): MeshStandardMaterial {
  return new MeshStandardMaterial({
    color: shoulder ? SHOULDER_COLORS[kind] : COLORS[kind],
    map: mudTexture(),
    normalMap: mudNormalTexture(),
    roughnessMap: mudRoughnessTexture(),
    roughness: 1,
    metalness: 0,
    envMapIntensity: 1,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
}

export function createRoads(): WorldPart {
  const group = new Group();
  group.name = 'roads';

  const buckets = new Map<
    string,
    {
      name: string;
      kind: RoadDef['kind'];
      shoulder: boolean;
      geometries: BufferGeometry[];
    }
  >();

  const addRibbon = (
    road: RoadDef,
    width: number,
    yOffset: number,
    shoulder: boolean,
  ): void => {
    const key = `${road.kind}-${shoulder ? 'shoulder' : 'surface'}`;
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = {
        name: shoulder ? `road-${road.kind}-shoulder` : `road-${road.kind}`,
        kind: road.kind,
        shoulder,
        geometries: [],
      };
      buckets.set(key, bucket);
    }
    bucket.geometries.push(
      ribbonGeometry(road, width, yOffset, TILE_LENGTH[road.kind]),
    );
  };

  for (const road of ROADS) {
    const shoulder = road.kind === 'dirt' ? 0 : 1.6;
    if (shoulder > 0) {
      addRibbon(road, road.width + shoulder, 0.035, true);
    }
    addRibbon(road, road.width, 0.06, false);
  }

  for (const bucket of buckets.values()) {
    const merged = mergeGeometries(bucket.geometries, false);
    for (const geometry of bucket.geometries) geometry.dispose();
    if (!merged) continue;
    merged.computeBoundingSphere();
    const mesh = new Mesh(merged, roadMaterial(bucket.kind, bucket.shoulder));
    mesh.name = bucket.name;
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    group.add(mesh);
  }

  return { group, colliders: [] };
}
