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
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { PATHS, PATH_PADS, type PathKind } from '../../data/villageLayout';
import { groundHeightAt } from '../world/heightfield';
import type { WorldPart } from '../worldTypes';
import {
  cobbleRoughnessTexture,
  cobbleTexture,
  mudNormalTexture,
  mudRoughnessTexture,
  mudTexture,
  normalOf,
} from './textures';

const SURFACE_OFFSET = 0.045;
const PAD_OFFSET = 0.036;
const TILE_LENGTH = 2.2;

function ribbonGeometry(
  points: Array<[number, number]>,
  width: number,
): BufferGeometry {
  const curve = new CatmullRomCurve3(
    points.map(([x, z]) => new Vector3(x, 0, z)),
    false,
    'centripetal',
  );
  const length = curve.getLength();
  const steps = Math.max(3, Math.ceil(length / 0.75));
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
      positions.push(x, groundHeightAt(x, z) + SURFACE_OFFSET, z);
      uvs.push(sign < 0 ? 0 : width / TILE_LENGTH, travelled / TILE_LENGTH);
    }
    if (i < steps) {
      const base = i * 2;
      // Обход против часовой при взгляде сверху: нормаль смотрит вверх.
      indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function padGeometry(x: number, z: number, radius: number): BufferGeometry {
  const geometry = new CircleGeometry(radius, 28);
  geometry.rotateX(-Math.PI / 2);
  const positions = geometry.getAttribute('position');
  const uvs: number[] = [];
  const y = groundHeightAt(x, z) + PAD_OFFSET;
  for (let i = 0; i < positions.count; i += 1) {
    const lx = positions.getX(i);
    const lz = positions.getZ(i);
    positions.setXYZ(i, x + lx, y, z + lz);
    uvs.push(lx / TILE_LENGTH, lz / TILE_LENGTH);
  }
  positions.needsUpdate = true;
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  geometry.computeVertexNormals();
  return geometry;
}

function pathMaterial(kind: PathKind): MeshStandardMaterial {
  if (kind === 'stone') {
    const map = cobbleTexture().clone();
    map.userData.shared = false;
    map.repeat.set(1, 1);
    map.needsUpdate = true;
    const normal = normalOf(map, 2.0);
    const rough = cobbleRoughnessTexture().clone();
    rough.userData.shared = false;
    rough.repeat.set(1, 1);
    rough.needsUpdate = true;
    return new MeshStandardMaterial({
      color: 0xd8cdb6,
      map,
      normalMap: normal,
      roughnessMap: rough,
      roughness: 1,
      metalness: 0,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
  }
  const map = mudTexture().clone();
  map.userData.shared = false;
  map.repeat.set(1, 1);
  map.needsUpdate = true;
  const normal = mudNormalTexture().clone();
  normal.userData.shared = false;
  normal.repeat.set(1, 1);
  normal.needsUpdate = true;
  const rough = mudRoughnessTexture().clone();
  rough.userData.shared = false;
  rough.repeat.set(1, 1);
  rough.needsUpdate = true;
  return new MeshStandardMaterial({
    color: 0xcdbb98,
    map,
    normalMap: normal,
    roughnessMap: rough,
    roughness: 1,
    metalness: 0,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
}

/** Тропинки и площадки-отмостки: по одному merged-мешу на материал. */
export function createPaths(): WorldPart {
  const group = new Group();
  group.name = 'paths';
  const buckets: Record<PathKind, BufferGeometry[]> = { stone: [], gravel: [] };

  for (const path of PATHS) {
    buckets[path.kind].push(ribbonGeometry(path.points, path.width));
  }
  for (const pad of PATH_PADS) {
    buckets[pad.kind].push(padGeometry(pad.x, pad.z, pad.radius));
  }

  for (const kind of ['stone', 'gravel'] as PathKind[]) {
    const geometries = buckets[kind];
    if (geometries.length === 0) continue;
    const merged = mergeGeometries(geometries, false);
    for (const geometry of geometries) geometry.dispose();
    if (!merged) continue;
    merged.computeBoundingSphere();
    const mesh = new Mesh(merged, pathMaterial(kind));
    mesh.name = `path-${kind}`;
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    group.add(mesh);
  }
  return { group, colliders: [] };
}
