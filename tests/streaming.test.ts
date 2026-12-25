import { describe, expect, it } from 'vitest';
import { Group, Object3D } from 'three';
import { QUALITY_PRESETS } from '../src/game/scene/quality';
import {
  CHUNK_COUNT,
  chunkCenter,
  chunkCoordOf,
  type ChunkCoord,
} from '../src/game/world/placement';
import {
  LAZY_BUILD_MARGIN,
  PREFETCH_RADIUS,
  WorldStreamer,
  resolveLod,
  type ChunkBuildResult,
  type StreamThresholds,
} from '../src/game/world/streaming';

const thresholds = (level: 'low' | 'medium' | 'high'): StreamThresholds => ({
  streamNear: QUALITY_PRESETS[level].streamNear,
  streamFar: QUALITY_PRESETS[level].streamFar,
});

describe('resolveLod', () => {
  it('без предыдущего состояния выбирает по базовым порогам', () => {
    const t = thresholds('medium');
    expect(resolveLod(null, 0, t)).toBe('near');
    expect(resolveLod(null, 48, t)).toBe('near');
    expect(resolveLod(null, 48.01, t)).toBe('far');
    expect(resolveLod(null, 135, t)).toBe('far');
    expect(resolveLod(null, 135.01, t)).toBe('culled');
  });

  it('гистерезис 10% между near и far', () => {
    const t = thresholds('medium');
    expect(resolveLod('near', 52.8, t)).toBe('near');
    expect(resolveLod('near', 52.81, t)).toBe('far');
    expect(resolveLod('far', 43.2, t)).toBe('far');
    expect(resolveLod('far', 43.19, t)).toBe('near');
  });

  it('гистерезис 10% между far и culled', () => {
    const t = thresholds('medium');
    expect(resolveLod('far', 148.5, t)).toBe('far');
    expect(resolveLod('far', 148.51, t)).toBe('culled');
    expect(resolveLod('culled', 121.5, t)).toBe('culled');
    expect(resolveLod('culled', 121.49, t)).toBe('far');
    expect(resolveLod('culled', 43.1, t)).toBe('near');
    expect(resolveLod('near', 160, t)).toBe('culled');
  });

  it('работает для всех трёх пресетов', () => {
    for (const level of ['low', 'medium', 'high'] as const) {
      const t = thresholds(level);
      expect(resolveLod(null, t.streamNear, t)).toBe('near');
      expect(resolveLod(null, t.streamNear + 0.01, t)).toBe('far');
      expect(resolveLod(null, t.streamFar, t)).toBe('far');
      expect(resolveLod(null, t.streamFar + 0.01, t)).toBe('culled');
    }
  });
});

function makeBuild(tracker: { calls: number[]; disposed: number[] }) {
  return (coord: ChunkCoord): ChunkBuildResult => {
    tracker.calls.push(coord.index);
    const near = new Group();
    near.name = `near-${coord.index}`;
    const far = new Group();
    far.name = `far-${coord.index}`;
    return {
      near,
      far,
      dispose: () => tracker.disposed.push(coord.index),
    };
  };
}

const expectedBuiltWithin = (x: number, z: number, radius: number): number => {
  let count = 0;
  for (let i = 0; i < CHUNK_COUNT; i += 1) {
    const coord = chunkCoordOf(i);
    const center = chunkCenter(coord.cx, coord.cz);
    if (Math.hypot(center.x - x, center.z - z) <= radius) count += 1;
  }
  return count;
};

const countWithin = (x: number, z: number, radius: number): number => {
  let count = 0;
  for (let i = 0; i < CHUNK_COUNT; i += 1) {
    const coord = chunkCoordOf(i);
    const center = chunkCenter(coord.cx, coord.cz);
    if (Math.hypot(center.x - x, center.z - z) <= radius) count += 1;
  }
  return count;
};

describe('WorldStreamer', () => {
  it('prefetch синхронно собирает чанки в радиусе 55 м и выставляет near/far', () => {
    const tracker = { calls: [] as number[], disposed: [] as number[] };
    const streamer = new WorldStreamer(thresholds('medium'), makeBuild(tracker));
    streamer.prefetch(0, -46);
    const expected = expectedBuiltWithin(0, -46, PREFETCH_RADIUS);
    const stats = streamer.getStats();
    expect(stats.total).toBe(49);
    expect(stats.built).toBe(expected);
    expect(stats.built).toBeGreaterThan(0);
    expect(stats.near).toBe(expectedBuiltWithin(0, -46, 48));
    expect(stats.far).toBe(stats.built - stats.near);
    expect(tracker.calls.length).toBe(expected);
    expect(stats.near + stats.far + stats.culled).toBe(49);
    streamer.dispose();
  });

  it('ленивая сборка: не больше одного чанка за кадр в радиусе streamFar + 18', () => {
    const tracker = { calls: [] as number[], disposed: [] as number[] };
    const streamer = new WorldStreamer(thresholds('medium'), makeBuild(tracker));
    let previousBuilt = 0;
    for (let step = 0; step < 24; step += 1) {
      streamer.update(0, -46, 0.3);
      const stats = streamer.getStats();
      expect(stats.built - previousBuilt).toBeLessThanOrEqual(1);
      expect(stats.built - previousBuilt).toBeGreaterThanOrEqual(0);
      previousBuilt = stats.built;
    }
    for (let step = 0; step < 64; step += 1) streamer.update(0, -46, 0.3);
    const stats = streamer.getStats();
    expect(stats.built).toBe(expectedBuiltWithin(0, -46, 135 + LAZY_BUILD_MARGIN));
    streamer.dispose();
  });

  it('кэширует собранные чанки и переключает LOD при перемещении', () => {
    const tracker = { calls: [] as number[], disposed: [] as number[] };
    const streamer = new WorldStreamer(thresholds('medium'), makeBuild(tracker));
    streamer.prefetch(0, -46);
    for (let step = 0; step < 80; step += 1) streamer.update(0, -46, 0.3);
    const nearSpawn = streamer.getStats().near;
    const builtSpawn = streamer.getStats().built;
    expect(nearSpawn).toBe(countWithin(0, -46, 48));

    for (let step = 0; step < 80; step += 1) streamer.update(90, 80, 0.3);
    const farStats = streamer.getStats();
    expect(farStats.near).toBeGreaterThanOrEqual(0);
    expect(farStats.built).toBeGreaterThanOrEqual(builtSpawn);
    expect(farStats.near + farStats.far + farStats.culled).toBe(49);

    const callsBeforeReturn = tracker.calls.length;
    for (let step = 0; step < 10; step += 1) streamer.update(0, -46, 0.3);
    expect(tracker.calls.length).toBe(callsBeforeReturn);
    // Гистерезис: из culled/far в near возвращаются только чанки ближе 0,9 × streamNear.
    expect(streamer.getStats().near).toBe(countWithin(0, -46, 48 * 0.9));
    const uniqueCalls = new Set(tracker.calls);
    expect(uniqueCalls.size).toBe(tracker.calls.length);
    streamer.dispose();
    expect(tracker.disposed.length).toBe(streamer.getStats().built || tracker.calls.length);
  });

  it('setThresholds не пересобирает чанки и меняет распределение LOD', () => {
    const tracker = { calls: [] as number[], disposed: [] as number[] };
    const streamer = new WorldStreamer(thresholds('low'), makeBuild(tracker));
    streamer.prefetch(0, -46);
    for (let step = 0; step < 40; step += 1) streamer.update(0, -46, 0.3);
    const callsBefore = new Set(tracker.calls);
    const lowNear = streamer.getStats().near;
    streamer.setThresholds(thresholds('high'));
    for (let step = 0; step < 10; step += 1) streamer.update(0, -46, 0.3);
    const unique = new Set(tracker.calls);
    expect(unique.size).toBe(tracker.calls.length);
    for (const index of callsBefore) expect(unique.has(index)).toBe(true);
    expect(streamer.getStats().near).toBe(countWithin(0, -46, 60 * 0.9));
    expect(streamer.getStats().near).toBeGreaterThanOrEqual(lowNear);
    streamer.dispose();
  });

  it('группы near/far видимы только для выбранного LOD и dispose очищает сцену', () => {
    const tracker = { calls: [] as number[], disposed: [] as number[] };
    const streamer = new WorldStreamer(thresholds('medium'), makeBuild(tracker));
    streamer.prefetch(0, -46);
    streamer.update(0, -46, 0.3);
    const visibleRoots: Object3D[] = [];
    streamer.group.traverse((object) => {
      if (object.name.startsWith('near-') && object.visible) visibleRoots.push(object);
    });
    const nearStat = streamer.getStats().near;
    expect(visibleRoots.length).toBeGreaterThan(0);
    expect(visibleRoots.length).toBeLessThanOrEqual(nearStat);
    streamer.dispose();
    expect(streamer.group.children.length).toBe(0);
    expect(streamer.getStats().built).toBe(0);
    expect(tracker.disposed.length).toBe(tracker.calls.length);
  });
});
