import {
  BufferGeometry,
  CatmullRomCurve3,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshStandardMaterial,
  Vector3,
} from 'three';
import { ROADS, type RoadDef } from '../../data/world';
import type { WorldPart } from '../worldTypes';
import { groundHeightAt } from '../world/heightfield';
import { dirtTexture } from './textures';

const COLORS: Record<RoadDef['kind'], number> = {
  road: 0x8b8478,
  lane: 0x968d7e,
  dirt: 0x9b805b,
};

const SHOULDER_COLORS: Record<RoadDef['kind'], number> = {
  road: 0x7d776a,
  lane: 0x857c6d,
  dirt: 0x8a7150,
};

function ribbon(
  road: RoadDef,
  width: number,
  color: number,
  yOffset: number,
): Mesh {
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
      uvs.push(sign < 0 ? 0 : 1, travelled / 6);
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

  const mesh = new Mesh(
    geometry,
    new MeshStandardMaterial({
      color,
      map: dirtTexture(),
      roughness: 1,
      metalness: 0,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  mesh.receiveShadow = true;
  return mesh;
}

export function createRoads(): WorldPart {
  const group = new Group();
  group.name = 'roads';

  for (const road of ROADS) {
    const shoulder = road.kind === 'dirt' ? 0 : 1.6;
    if (shoulder > 0) {
      group.add(
        ribbon(
          road,
          road.width + shoulder,
          SHOULDER_COLORS[road.kind],
          0.035,
        ),
      );
    }
    group.add(ribbon(road, road.width, COLORS[road.kind], 0.06));
  }

  return { group, colliders: [] };
}
