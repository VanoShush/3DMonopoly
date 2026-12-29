import {
  BufferGeometry,
  CatmullRomCurve3,
  CircleGeometry,
  DataTexture,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  RGBAFormat,
  RepeatWrapping,
  SRGBColorSpace,
  Vector3,
} from 'three';
import { LAKE, RIVER, WATER_LEVEL } from '../../data/world';
import type { WorldPart } from '../worldTypes';
import { PALETTE } from './palette';
import { foamTexture } from './textures';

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
      const value = Math.round(226 + 26 * (wave * 0.65 + cross * 0.35));
      const index = (y * size + x) * 4;
      data[index] = value;
      data[index + 1] = value;
      data[index + 2] = value;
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
    color: PALETTE.water,
    map: rippleTexture(2, 30),
    roughness: 0.2,
    metalness: 0.12,
    envMapIntensity: 0.75,
    transparent: true,
    opacity: 0.86,
    depthWrite: false,
  });
  material.userData.envIntensity = 0.75;
  const mesh = new Mesh(geometry, material);
  mesh.name = 'river-water';
  mesh.receiveShadow = true;
  mesh.renderOrder = 1;
  return mesh;
}

function foamStrips(): Mesh[] {
  const curve = new CatmullRomCurve3(
    RIVER.points.map(([x, z]) => new Vector3(x, 0, z)),
    false,
    'centripetal',
  );
  const steps = 180;
  const meshMaterial = new MeshBasicMaterial({
    map: foamTexture(),
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
    side: DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const strips: Mesh[] = [];

  for (const sign of [-1, 1]) {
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
      const edge = sign * (RIVER.waterWidth / 2 - 0.15);
      const inner = edge - sign * 0.55;
      for (const offset of [edge, inner]) {
        positions.push(
          point.x + side.x * offset,
          WATER_LEVEL + 0.015,
          point.z + side.z * offset,
        );
        uvs.push(offset === edge ? 0 : 1, travelled / 3);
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
    const strip = new Mesh(geometry, meshMaterial);
    strip.name = 'river-foam';
    strip.renderOrder = 2;
    strips.push(strip);
  }

  return strips;
}

export function createWater(): WorldPart {
  const group = new Group();
  group.name = 'water';
  const river = riverMesh();
  group.add(river);
  for (const strip of foamStrips()) group.add(strip);

  const lakeMaterial = new MeshStandardMaterial({
    color: PALETTE.waterDeep,
    map: rippleTexture(5, 4),
    roughness: 0.22,
    metalness: 0.12,
    envMapIntensity: 0.85,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
  });
  lakeMaterial.userData.envIntensity = 0.85;
  const lake = new Mesh(new CircleGeometry(1, 64), lakeMaterial);
  lake.rotation.x = -Math.PI / 2;
  lake.scale.set(LAKE.rx, LAKE.rz, 1);
  lake.position.set(LAKE.x, WATER_LEVEL + 0.005, LAKE.z);
  lake.name = 'lake-water';
  lake.receiveShadow = true;
  lake.renderOrder = 1;
  group.add(lake);

  const riverRipples = (river.material as MeshStandardMaterial).map;
  const lakeRipples = lakeMaterial.map;

  return {
    group,
    colliders: [],
    update: (dt) => {
      if (riverRipples) {
        riverRipples.offset.y = (riverRipples.offset.y + dt * 0.015) % 1;
        riverRipples.offset.x =
          (riverRipples.offset.x + dt * 0.004) % 1;
      }
      if (lakeRipples) {
        lakeRipples.offset.x = (lakeRipples.offset.x + dt * 0.004) % 1;
      }
    },
  };
}
