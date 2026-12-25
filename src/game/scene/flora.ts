import {
  BoxGeometry,
  BufferGeometry,
  Color,
  ConeGeometry,
  DodecahedronGeometry,
  Float32BufferAttribute,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  Object3D,
  PlaneGeometry,
  Quaternion,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  SPRITE_SCALE,
  windTimeUniform,
  type WorldAssetLibrary,
  type WorldTemplate,
} from '../assets/worldAssets';
import {
  generateWorldPlacement,
  type ChunkPlacement,
  type Placement,
} from '../world/placement';
import {
  WorldStreamer,
  type ChunkBuildResult,
  type ChunkStats,
  type StreamThresholds,
} from '../world/streaming';
import { PALETTE } from './palette';

const UP = new Vector3(0, 1, 0);

function placementMatrix(p: Placement): Matrix4 {
  return new Matrix4().compose(
    new Vector3(p.x, p.y, p.z),
    new Quaternion().setFromAxisAngle(UP, p.rotation),
    new Vector3(p.scale, p.scale, p.scale),
  );
}

function localMatrix(
  x: number, y: number, z: number,
  sx: number, sy: number, sz: number,
): Matrix4 {
  return new Matrix4().compose(
    new Vector3(x, y, z),
    new Quaternion(),
    new Vector3(sx, sy, sz),
  );
}

function coloredPart(
  geometry: BufferGeometry,
  color: number,
  matrix: Matrix4,
): BufferGeometry {
  const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  geometry.dispose();
  g.applyMatrix4(matrix);
  for (const name of Object.keys(g.attributes)) {
    if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
  }
  if (!g.getAttribute('normal')) g.computeVertexNormals();
  const count = g.getAttribute('position').count;
  const c = new Color(color);
  const data = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) {
    data[i * 3] = c.r;
    data[i * 3 + 1] = c.g;
    data[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new Float32BufferAttribute(data, 3));
  return g;
}

function farProxyParts(
  p: Placement,
  template: WorldTemplate,
): BufferGeometry[] {
  const scaleY = template.category === 'tree' || template.category === 'pine'
    ? Math.min(2, Math.max(0.8, template.size.y / 4.2))
    : 1;
  const s = p.scale * scaleY;
  const base = new Matrix4().compose(
    new Vector3(p.x, p.y, p.z),
    new Quaternion().setFromAxisAngle(UP, p.rotation),
    new Vector3(s, s, s),
  );
  const add = (
    geo: BufferGeometry,
    color: number,
    x = 0, y = 0, z = 0,
    sx = 1, sy = 1, sz = 1,
  ): void => {
    const m = base.clone().multiply(localMatrix(x, y, z, sx, sy, sz));
    parts.push(coloredPart(geo, color, m));
  };
  const parts: BufferGeometry[] = [];
  if (template.category === 'tree') {
    add(new BoxGeometry(0.24, 1.6, 0.24), PALETTE.woodDark, 0, 0.8, 0);
    add(new IcosahedronGeometry(1, 0), PALETTE.grassDark, 0, 2.5, 0, 1.05, 1.15, 1.05);
  } else if (template.category === 'pine') {
    add(new BoxGeometry(0.2, 1.4, 0.2), PALETTE.woodDark, 0, 0.7, 0);
    add(new ConeGeometry(0.95, 2.8, 5), 0x3f6f4a, 0, 2.5, 0);
  } else if (template.category === 'dryTree') {
    add(new BoxGeometry(0.18, 2.3, 0.18), PALETTE.woodDark, 0, 1.15, 0);
    add(new BoxGeometry(0.9, 0.09, 0.09), PALETTE.woodDark, 0.35, 1.85, 0);
    add(new BoxGeometry(0.08, 0.08, 0.8), PALETTE.woodDark, 0, 2.1, 0.3);
  } else if (template.category === 'bush') {
    add(new DodecahedronGeometry(0.62, 0), PALETTE.grass, 0, 0.45, 0, 1, 0.85, 1);
  } else if (template.category === 'rock') {
    add(new DodecahedronGeometry(0.7, 0), PALETTE.stoneDark, 0, 0.38, 0, 1, 0.72, 1);
  }
  return parts;
}

function appendTransformed(
  target: BufferGeometry[],
  template: WorldTemplate,
  p: Placement,
): void {
  const g = template.geometry.clone();
  g.applyMatrix4(placementMatrix(p));
  target.push(g);
}

function crossQuadUnitGeometry(): BufferGeometry {
  const quads: BufferGeometry[] = [];
  for (const angle of [0, Math.PI / 2]) {
    const plane = new PlaneGeometry(1, 1);
    const g = plane.index ? plane.toNonIndexed() : plane.clone();
    plane.dispose();
    g.translate(0, 0.5, 0);
    const count = g.getAttribute('position').count;
    const sway = new Float32Array(count);
    for (let i = 0; i < count; i += 1) {
      const py = Math.max(0, Math.min(1, g.getAttribute('position').getY(i)));
      sway[i] = py * py;
    }
    g.setAttribute('aSway', new Float32BufferAttribute(sway, 1));
    g.applyMatrix4(new Matrix4().makeRotationY(angle));
    quads.push(g);
  }
  const merged = mergeGeometries(quads, false)!;
  for (const q of quads) q.dispose();
  merged.computeBoundingSphere();
  return merged;
}

export function buildChunkFlora(
  assets: WorldAssetLibrary,
  chunk: ChunkPlacement,
): ChunkBuildResult {
  const near = new Group();
  near.name = 'near';
  const far = new Group();
  far.name = 'far';
  const geometries: BufferGeometry[] = [];
  const track = (geometry: BufferGeometry): BufferGeometry => {
    geometries.push(geometry);
    return geometry;
  };

  const kaykitParts: BufferGeometry[] = [];
  const kenneyParts: BufferGeometry[] = [];
  const farParts: BufferGeometry[] = [];
  const farCategories = ['tree', 'pine', 'dryTree', 'bush', 'rock'];
  const addWithFar = (p: Placement): void => {
    const template = assets.templates.get(p.templateId);
    if (!template) return;
    if (template.materialKind === 'kaykit') appendTransformed(kaykitParts, template, p);
    else appendTransformed(kenneyParts, template, p);
    if (farCategories.includes(template.category)) {
      farParts.push(...farProxyParts(p, template));
    }
  };
  for (const p of chunk.trees) addWithFar(p);
  for (const p of chunk.bushes) addWithFar(p);
  for (const p of chunk.rocks) addWithFar(p);
  for (const p of chunk.deco) addWithFar(p);

  if (kaykitParts.length > 0) {
    const merged = mergeGeometries(kaykitParts, false);
    for (const part of kaykitParts) part.dispose();
    if (merged) {
      merged.computeBoundingSphere();
      const mesh = new Mesh(track(merged), assets.kaykitMaterial);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      near.add(mesh);
    }
  }
  if (kenneyParts.length > 0) {
    const merged = mergeGeometries(kenneyParts, false);
    for (const part of kenneyParts) part.dispose();
    if (merged) {
      merged.computeBoundingSphere();
      const mesh = new Mesh(track(merged), assets.kenneyMaterial);
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      near.add(mesh);
    }
  }

  const grassTemplate = assets.templates.get('Grass_1_A');
  const grassPlacements = [...chunk.grassBase, ...chunk.grassExtra];
  if (grassTemplate && grassPlacements.length > 0) {
    const material = grassTemplate.materialKind === 'kaykit'
      ? assets.kaykitMaterial
      : assets.kenneyMaterial;
    const mesh = new InstancedMesh(
      grassTemplate.geometry,
      material,
      grassPlacements.length,
    );
    const dummy = new Object3D();
    for (let i = 0; i < grassPlacements.length; i += 1) {
      const p = grassPlacements[i];
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(0, p.rotation, 0);
      dummy.scale.setScalar(p.scale);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.frustumCulled = false;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.userData.grassBaseCount = chunk.grassBase.length;
    mesh.userData.grassExtraCount = chunk.grassExtra.length;
    mesh.count = chunk.grassBase.length;
    near.add(mesh);
  }

  const spritesByTemplate = new Map<string, Placement[]>();
  for (const p of chunk.sprites) {
    const list = spritesByTemplate.get(p.templateId) ?? [];
    list.push(p);
    spritesByTemplate.set(p.templateId, list);
  }
  const spriteGeometry = track(crossQuadUnitGeometry());
  for (const [spriteId, list] of spritesByTemplate) {
    const sprite = assets.sprites.find((item) => item.id === spriteId);
    if (!sprite) continue;
    const mesh = new InstancedMesh(spriteGeometry, sprite.material, list.length);
    const dummy = new Object3D();
    for (let i = 0; i < list.length; i += 1) {
      const p = list[i];
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(0, p.rotation, 0);
      dummy.scale.setScalar(p.scale * SPRITE_SCALE);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.userData.spriteBaseCount = list.length;
    near.add(mesh);
  }

  if (farParts.length > 0) {
    const merged = mergeGeometries(farParts, false);
    for (const part of farParts) part.dispose();
    if (merged) {
      merged.computeBoundingSphere();
      const mesh = new Mesh(track(merged), assets.farMaterial);
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      far.add(mesh);
    }
  } else {
    far.add(new Group());
  }

  return {
    near,
    far,
    dispose: () => {
      for (const geometry of geometries) geometry.dispose();
      near.clear();
      far.clear();
    },
  };
}

function applyGrassDensity(group: Group, ratio: number): void {
  group.traverse((object) => {
    const mesh = object as InstancedMesh;
    const spriteBase = mesh.userData.spriteBaseCount;
    if (typeof spriteBase === 'number') {
      mesh.count = Math.max(0, Math.min(spriteBase, Math.round(spriteBase * ratio)));
      return;
    }
    if (typeof mesh.userData.grassBaseCount !== 'number') return;
    const base: number = mesh.userData.grassBaseCount;
    const extra: number = mesh.userData.grassExtraCount;
    if (ratio <= 1) {
      mesh.count = Math.max(0, Math.min(base + extra, Math.floor(base * ratio)));
    } else {
      mesh.count = Math.min(base + extra, base + Math.floor(base * (ratio - 1)));
    }
  });
}

export class Flora {
  readonly group = new Group();
  private readonly streamer: WorldStreamer;
  private density = 1;

  constructor(
    assets: WorldAssetLibrary,
    thresholds: StreamThresholds,
    placements: ChunkPlacement[] = generateWorldPlacement(),
  ) {
    this.group.name = 'flora';
    this.streamer = new WorldStreamer(thresholds, (coord) =>
      buildChunkFlora(assets, placements[coord.index]),
    );
    this.group.add(this.streamer.group);
  }

  prefetch(x: number, z: number): void {
    this.streamer.prefetch(x, z);
    applyGrassDensity(this.group, this.density);
  }

  update(x: number, z: number, dt: number): void {
    windTimeUniform.value += dt;
    this.streamer.update(x, z, dt);
    applyGrassDensity(this.group, this.density);
  }

  setStreamThresholds(thresholds: StreamThresholds): void {
    this.streamer.setThresholds(thresholds);
  }

  setDensity(ratio: number): void {
    this.density = Math.max(0, ratio);
    applyGrassDensity(this.group, this.density);
  }

  getStats(): ChunkStats {
    return this.streamer.getStats();
  }

  dispose(): void {
    this.streamer.dispose();
    this.group.clear();
  }
}
