import { beforeEach, describe, expect, it } from 'vitest';
import {
  CHUNK_COUNT,
  CHUNK_GRID,
  CHUNK_SIZE,
  chunkCenter,
  chunkCoordOf,
  chunkIndexFor,
  distanceToRoads,
  generateWorldPlacement,
  isOpenGround,
  resetPlacementCache,
  rngFactory,
  type ChunkPlacement,
} from '../src/game/world/placement';
import { MODEL_BY_ID, SPRITE_ASSETS } from '../src/game/assets/manifest';
import { PLOT_DEFS, SPAWN_POSITION } from '../src/data/plots';
import { ROADS, WORLD_BOUNDS } from '../src/data/world';
import { terrainHeightAt } from '../src/game/world/heightfield';

const all = (chunks: ChunkPlacement[]) => {
  const lists = {
    trees: [] as ChunkPlacement['trees'],
    bushes: [] as ChunkPlacement['bushes'],
    rocks: [] as ChunkPlacement['rocks'],
    deco: [] as ChunkPlacement['deco'],
    lilies: [] as ChunkPlacement['lilies'],
    sprites: [] as ChunkPlacement['sprites'],
    grassBase: [] as ChunkPlacement['grassBase'],
    grassExtra: [] as ChunkPlacement['grassExtra'],
  };
  for (const chunk of chunks) {
    for (const key of Object.keys(lists) as Array<keyof typeof lists>) {
      lists[key].push(...chunk[key]);
    }
  }
  return lists;
};

describe('чанковая сетка', () => {
  it('7×7 = 49 чанков, индексация с ограничением по краям', () => {
    expect(CHUNK_SIZE).toBe(36);
    expect(CHUNK_GRID).toBe(7);
    expect(CHUNK_COUNT).toBe(49);
    expect(chunkIndexFor(WORLD_BOUNDS.minX, WORLD_BOUNDS.minZ)).toEqual({ cx: 0, cz: 0, index: 0 });
    expect(chunkIndexFor(WORLD_BOUNDS.maxX, WORLD_BOUNDS.maxZ)).toEqual({ cx: 6, cz: 6, index: 48 });
    expect(chunkIndexFor(-999, -999)).toEqual({ cx: 0, cz: 0, index: 0 });
    expect(chunkIndexFor(999, 999)).toEqual({ cx: 6, cz: 6, index: 48 });
    for (let cz = 0; cz < 7; cz += 1) {
      for (let cx = 0; cx < 7; cx += 1) {
        const { x, z } = chunkCenter(cx, cz);
        expect(chunkIndexFor(x, z)).toEqual({ cx, cz, index: cz * 7 + cx });
      }
    }
    const seen = new Set<number>();
    for (let i = 0; i < CHUNK_COUNT; i += 1) {
      const coord = chunkCoordOf(i);
      seen.add(coord.index);
      expect(chunkIndexFor(chunkCenter(coord.cx, coord.cz).x, chunkCenter(coord.cx, coord.cz).z).index).toBe(i);
    }
    expect(seen.size).toBe(49);
  });
});

describe('rngFactory и isOpenGround', () => {
  it('mulberry32 детерминирован и независим от seed', () => {
    const a = rngFactory(123);
    const b = rngFactory(123);
    const c = rngFactory(124);
    const seqA = Array.from({ length: 5 }, () => a());
    const seqB = Array.from({ length: 5 }, () => b());
    expect(seqA).toEqual(seqB);
    expect(seqA[0]).toBeGreaterThanOrEqual(0);
    expect(seqA[0]).toBeLessThan(1);
    expect(seqA).not.toEqual(Array.from({ length: 5 }, () => c()));
  });

  it('запрещает площадь, дороги, участки, воду, платформы и край мира', () => {
    expect(isOpenGround(SPAWN_POSITION.x, SPAWN_POSITION.z)).toBe(false);
    const [rx, rz] = ROADS[0].points[0];
    expect(distanceToRoads(rx, rz)).toBeLessThanOrEqual(0);
    expect(isOpenGround(rx, rz)).toBe(false);
    for (const plot of PLOT_DEFS.slice(0, 6)) {
      expect(isOpenGround(plot.x, plot.z)).toBe(false);
    }
    expect(isOpenGround(-80, 88)).toBe(false);
    expect(isOpenGround(WORLD_BOUNDS.minX + 1, 0)).toBe(false);
    let open = 0;
    for (let x = -100; x <= 100; x += 10) {
      for (let z = -130; z <= 100; z += 10) {
        if (isOpenGround(x, z, 0.5)) open += 1;
      }
    }
    expect(open).toBeGreaterThan(60);
  });
});

describe('generateWorldPlacement', () => {
  beforeEach(() => resetPlacementCache());

  it('детерминирована и укладывается в диапазоны спеки', () => {
    const first = generateWorldPlacement();
    resetPlacementCache();
    const second = generateWorldPlacement();
    expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    expect(first.length).toBe(49);
    const lists = all(first);
    expect(lists.trees.length).toBeGreaterThanOrEqual(320);
    expect(lists.trees.length).toBeLessThanOrEqual(400);
    expect(lists.bushes.length).toBeGreaterThanOrEqual(150);
    expect(lists.bushes.length).toBeLessThanOrEqual(200);
    expect(lists.rocks.length).toBeGreaterThanOrEqual(80);
    expect(lists.rocks.length).toBeLessThanOrEqual(120);
    expect(lists.grassBase.length).toBeGreaterThanOrEqual(7000);
    expect(lists.grassBase.length).toBeLessThanOrEqual(10000);
    expect(lists.grassExtra.length).toBeGreaterThan(0);
    expect(lists.grassExtra.length).toBeLessThanOrEqual(Math.ceil(lists.grassBase.length * 0.45));
    expect(lists.sprites.length).toBeGreaterThan(200);
    const spriteIds = new Set(lists.sprites.map((item) => item.templateId));
    expect(spriteIds.size).toBeGreaterThanOrEqual(8);
    expect(spriteIds.size).toBeLessThanOrEqual(12);
    expect(lists.deco.length).toBeGreaterThan(250);
    expect(lists.lilies.length).toBeGreaterThan(20);
  });

  it('все объекты внутри мира, на земле, в своём чанке и из манифеста', () => {
    const chunks = generateWorldPlacement();
    const lists = all(chunks);
    const spriteIds = new Set(SPRITE_ASSETS.map((item) => item.id));
    const groundKinds: Array<[string, ChunkPlacement['trees']]> = [
      ['trees', lists.trees],
      ['bushes', lists.bushes],
      ['rocks', lists.rocks],
      ['deco', lists.deco],
      ['sprites', lists.sprites],
      ['grassBase', lists.grassBase],
      ['grassExtra', lists.grassExtra],
    ];
    for (const [label, list] of groundKinds) {
      for (const item of list) {
        expect(item.x, label).toBeGreaterThanOrEqual(WORLD_BOUNDS.minX);
        expect(item.x, label).toBeLessThanOrEqual(WORLD_BOUNDS.maxX);
        expect(item.z, label).toBeGreaterThanOrEqual(WORLD_BOUNDS.minZ);
        expect(item.z, label).toBeLessThanOrEqual(WORLD_BOUNDS.maxZ);
        const isSprite = spriteIds.has(item.templateId);
        if (!isSprite) expect(MODEL_BY_ID.has(item.templateId), item.templateId).toBe(true);
        if (label !== 'deco' || !isSprite) {
          expect(Math.abs(item.y - terrainHeightAt(item.x, item.z)), `${label}:${item.templateId}`).toBeLessThan(1e-6);
        }
        expect(item.scale).toBeGreaterThan(0);
      }
    }
    for (const chunk of chunks) {
      for (const list of [chunk.trees, chunk.bushes, chunk.rocks, chunk.deco, chunk.lilies, chunk.sprites, chunk.grassBase, chunk.grassExtra]) {
        for (const item of list) {
          const coord = chunkIndexFor(item.x, item.z);
          expect(coord.cx).toBe(chunk.cx);
          expect(coord.cz).toBe(chunk.cz);
        }
      }
    }
  });

  it('наземные объекты не попадают на площадь, воду и участки', () => {
    const lists = all(generateWorldPlacement());
    for (const item of [...lists.trees, ...lists.bushes, ...lists.rocks, ...lists.grassBase, ...lists.sprites]) {
      expect(isOpenGround(item.x, item.z, 0.15), `${item.templateId}@${item.x.toFixed(1)},${item.z.toFixed(1)}`).toBe(true);
    }
  });
});
