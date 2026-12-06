import {
  BufferGeometry,
  CatmullRomCurve3,
  CircleGeometry,
  DataTexture,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshStandardMaterial,
  RGBAFormat,
  RepeatWrapping,
  SRGBColorSpace,
  Vector3,
} from 'three';
import { LAKE, RIVER, WATER_LEVEL } from '../../data/world';
import type { WorldPart } from '../worldTypes';

function rippleTexture(repeatX: number, repeatY: number): DataTexture {
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const u = x / (size - 1);
      const v = y / (size - 1);
      const wave =
        Math.sin(u * Math.PI * 6 + Math.sin(v * Math.PI * 3) * 1.7) * 0.5 +
        0.5;
      const cross =
        Math.sin(v * Math.PI * 10 + u * Math.PI * 2) * 0.5 + 0.5;
      const value = Math.round(200 + 42 * (wave * 0.65 + cross * 0.35));
      const index = (y * size + x) * 4;
      data[index] = value;
      data[index + 1] = Math.min(255, value + 7);
      data[index + 2] = 255;
      data[index + 3] = 255;
    }
  }

  const texture = new DataTexture(data, size, size, RGBAFormat);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.repeat.set(repeatX, repeatY);
  texture.colorSpace = SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

function riverMesh(): Mesh {
  const curve = new CatmullRomCurve3(
    RIVER.points.map(([x, z]) => new Vector3(x, 0, z)),
    false,
    'centripetal',
  );
  const steps = 180;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const point = curve.getPoint(t);
    const tangent = curve.getTangent(t).normalize();
    const side = new Vector3(-tangent.z, 0, tangent.x);
    for (const sign of [-1, 1]) {
      positions.push(
        point.x + side.x * (RIVER.waterWidth / 2) * sign,
        WATER_LEVEL,
        point.z + side.z * (RIVER.waterWidth / 2) * sign,
      );
      uvs.push(sign === -1 ? 0 : 1, t);
    }
    if (i < steps) {
      const base = i * 2;
      indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();

  const material = new MeshStandardMaterial({
    color: 0x5f97aa,
    map: rippleTexture(2, 30),
    roughness: 0.14,
    metalness: 0.18,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
  });
  const mesh = new Mesh(geometry, material);
  mesh.name = 'river-water';
  mesh.receiveShadow = true;
  return mesh;
}

export function createWater(): WorldPart {
  const group = new Group();
  group.name = 'water';
  const river = riverMesh();
  group.add(river);

  const lakeMaterial = new MeshStandardMaterial({
    color: 0x4f8498,
    map: rippleTexture(5, 4),
    roughness: 0.16,
    metalness: 0.2,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
  });
  const lake = new Mesh(new CircleGeometry(1, 64), lakeMaterial);
  lake.rotation.x = -Math.PI / 2;
  lake.scale.set(LAKE.rx, LAKE.rz, 1);
  lake.position.set(LAKE.x, WATER_LEVEL + 0.005, LAKE.z);
  lake.name = 'lake-water';
  lake.receiveShadow = true;
  group.add(lake);

  const riverRipples = (river.material as MeshStandardMaterial).map;
  const lakeRipples = lakeMaterial.map;

  return {
    group,
    colliders: [],
    update: (dt) => {
      if (riverRipples) {
        riverRipples.offset.y = (riverRipples.offset.y + dt * 0.02) % 1;
        riverRipples.offset.x =
          (riverRipples.offset.x + dt * 0.004) % 1;
      }
      if (lakeRipples) {
        lakeRipples.offset.x = (lakeRipples.offset.x + dt * 0.006) % 1;
      }
    },
  };
}
