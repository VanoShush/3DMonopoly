import {
  BufferGeometry,
  CatmullRomCurve3,
  CircleGeometry,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshStandardMaterial,
  Vector3,
} from 'three';
import { LAKE, RIVER, WATER_LEVEL } from '../../data/world';
import type { WorldPart } from '../worldTypes';

function riverMesh(): Mesh {
  const curve = new CatmullRomCurve3(
    RIVER.points.map(([x, z]) => new Vector3(x, 0, z)),
    false,
    'centripetal',
  );
  const steps = 180;
  const positions: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const point = curve.getPoint(t);
    const tangent = curve.getTangent(t).normalize();
    const side = new Vector3(-tangent.z, 0, tangent.x);
    for (const sign of [-1, 1]) {
      positions.push(
        point.x + side.x * (RIVER.width / 2) * sign,
        WATER_LEVEL,
        point.z + side.z * (RIVER.width / 2) * sign,
      );
    }
    if (i < steps) {
      const base = i * 2;
      indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();

  const mesh = new Mesh(
    geometry,
    new MeshStandardMaterial({
      color: 0x4d7f92,
      roughness: 0.18,
      metalness: 0.18,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    }),
  );
  mesh.name = 'river-water';
  mesh.receiveShadow = true;
  return mesh;
}

export function createWater(): WorldPart {
  const group = new Group();
  group.name = 'water';
  group.add(riverMesh());

  const lake = new Mesh(
    new CircleGeometry(1, 64),
    new MeshStandardMaterial({
      color: 0x46798d,
      roughness: 0.16,
      metalness: 0.2,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    }),
  );
  lake.rotation.x = -Math.PI / 2;
  lake.scale.set(LAKE.rx, LAKE.rz, 1);
  lake.position.set(LAKE.x, WATER_LEVEL + 0.005, LAKE.z);
  lake.name = 'lake-water';
  lake.receiveShadow = true;
  group.add(lake);

  return { group, colliders: [] };
}
