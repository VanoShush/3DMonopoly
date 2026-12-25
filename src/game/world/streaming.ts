import { Group, type Object3D } from 'three';
import {
  CHUNK_COUNT,
  chunkCenter,
  chunkCoordOf,
  type ChunkCoord,
} from './placement';

export type Lod = 'near' | 'far' | 'culled';

export interface StreamThresholds {
  streamNear: number;
  streamFar: number;
}

export interface ChunkBuildResult {
  near: Object3D;
  far: Object3D;
  dispose: () => void;
}

export interface ChunkStats {
  total: number;
  built: number;
  near: number;
  far: number;
  culled: number;
}

export const PREFETCH_RADIUS = 55;
export const LAZY_BUILD_MARGIN = 18;
export const LOD_UPDATES_PER_SECOND = 4;

export function resolveLod(
  previous: Lod | null,
  distance: number,
  thresholds: StreamThresholds,
): Lod {
  const near = thresholds.streamNear;
  const far = thresholds.streamFar;
  if (previous === null) {
    if (distance <= near) return 'near';
    if (distance <= far) return 'far';
    return 'culled';
  }
  if (previous === 'near') {
    if (distance > far * 1.1) return 'culled';
    if (distance > near * 1.1) return 'far';
    return 'near';
  }
  if (previous === 'far') {
    if (distance < near * 0.9) return 'near';
    if (distance > far * 1.1) return 'culled';
    return 'far';
  }
  if (distance < near * 0.9) return 'near';
  if (distance < far * 0.9) return 'far';
  return 'culled';
}

interface ChunkRecord {
  coord: ChunkCoord;
  cx: number;
  cz: number;
  root: Group;
  near: Object3D | null;
  far: Object3D | null;
  dispose: (() => void) | null;
  lod: Lod;
  built: boolean;
  distance: number;
}

export class WorldStreamer {
  readonly group = new Group();
  private readonly chunks: ChunkRecord[] = [];
  private thresholds: StreamThresholds;
  private readonly build: (coord: ChunkCoord) => ChunkBuildResult;
  private lodTimer = 0;
  private lodDirty = true;
  private disposed = false;

  constructor(
    thresholds: StreamThresholds,
    build: (coord: ChunkCoord) => ChunkBuildResult,
  ) {
    this.thresholds = { ...thresholds };
    this.build = build;
    this.group.name = 'world-chunks';
    for (let index = 0; index < CHUNK_COUNT; index += 1) {
      const coord = chunkCoordOf(index);
      const center = chunkCenter(coord.cx, coord.cz);
      const root = new Group();
      root.name = `chunk-${coord.cx}-${coord.cz}`;
      root.visible = false;
      this.group.add(root);
      this.chunks.push({
        coord,
        cx: center.x,
        cz: center.z,
        root,
        near: null,
        far: null,
        dispose: null,
        lod: 'culled',
        built: false,
        distance: Number.POSITIVE_INFINITY,
      });
    }
  }

  setThresholds(thresholds: StreamThresholds): void {
    this.thresholds = { ...thresholds };
    this.lodDirty = true;
  }

  prefetch(x: number, z: number): void {
    if (this.disposed) return;
    for (const chunk of this.chunks) {
      const distance = Math.hypot(chunk.cx - x, chunk.cz - z);
      chunk.distance = distance;
      if (distance > PREFETCH_RADIUS) continue;
      if (!chunk.built) this.buildChunk(chunk);
      chunk.lod = resolveLod(null, distance, this.thresholds);
    }
    this.applyVisibility();
  }

  update(x: number, z: number, dt: number): void {
    if (this.disposed) return;
    this.lodTimer -= dt;
    if (this.lodTimer <= 0) {
      this.lodTimer = 1 / LOD_UPDATES_PER_SECOND;
      this.recomputeLod(x, z);
    }
    let nearest: ChunkRecord | null = null;
    let nearestDistance = this.thresholds.streamFar + LAZY_BUILD_MARGIN;
    for (const chunk of this.chunks) {
      if (chunk.built) continue;
      const distance = Math.hypot(chunk.cx - x, chunk.cz - z);
      if (distance <= nearestDistance) {
        nearest = chunk;
        nearestDistance = distance;
      }
    }
    if (nearest) {
      this.buildChunk(nearest);
      nearest.lod = resolveLod(null, nearestDistance, this.thresholds);
    }
    this.applyVisibility();
  }

  getStats(): ChunkStats {
    const stats: ChunkStats = {
      total: this.chunks.length,
      built: 0,
      near: 0,
      far: 0,
      culled: 0,
    };
    for (const chunk of this.chunks) {
      if (chunk.built) stats.built += 1;
      stats[chunk.lod] += 1;
    }
    return stats;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const chunk of this.chunks) {
      chunk.dispose?.();
      chunk.dispose = null;
      chunk.near = null;
      chunk.far = null;
      chunk.root.clear();
      chunk.built = false;
      chunk.lod = 'culled';
    }
    this.group.clear();
  }

  private buildChunk(chunk: ChunkRecord): void {
    const result = this.build(chunk.coord);
    chunk.near = result.near;
    chunk.far = result.far;
    chunk.dispose = result.dispose;
    chunk.root.add(result.near, result.far);
    result.near.visible = false;
    result.far.visible = false;
    chunk.root.visible = false;
    chunk.built = true;
  }

  private recomputeLod(x: number, z: number): void {
    for (const chunk of this.chunks) {
      const distance = Math.hypot(chunk.cx - x, chunk.cz - z);
      chunk.distance = distance;
      const previous = chunk.built ? chunk.lod : 'culled';
      chunk.lod = resolveLod(previous, distance, this.thresholds);
    }
    this.lodDirty = false;
  }

  private applyVisibility(): void {
    for (const chunk of this.chunks) {
      if (!chunk.built) {
        chunk.root.visible = false;
        continue;
      }
      chunk.root.visible = chunk.lod !== 'culled';
      if (chunk.near) chunk.near.visible = chunk.lod === 'near';
      if (chunk.far) chunk.far.visible = chunk.lod === 'far';
    }
  }
}
