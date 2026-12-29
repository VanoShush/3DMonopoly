import { describe, expect, it } from 'vitest';
import { MOUNTAIN_STAGES, stagePlacement } from '../src/game/scene/mountains';
import { terrainHeightAt } from '../src/game/world/heightfield';

const TERRAIN = { minX: -180, maxX: 180, minZ: -210, maxZ: 170 };

function touchesOutsideTerrain(stage: (typeof MOUNTAIN_STAGES)[number]): boolean {
  const footprint = stage.radius * 1.25;
  return (
    stage.x - footprint < TERRAIN.minX ||
    stage.x + footprint > TERRAIN.maxX ||
    stage.z - footprint < TERRAIN.minZ ||
    stage.z + footprint > TERRAIN.maxZ
  );
}

describe('посадка гор', () => {
  it('внешние пики опираются на низкое основание, а вершина остаётся на месте', () => {
    const external = MOUNTAIN_STAGES.filter(touchesOutsideTerrain);
    expect(external.length).toBeGreaterThan(0);
    for (const stage of external) {
      const placement = stagePlacement(stage);
      expect(placement.baseY, `основание ${stage.x}:${stage.z}`).toBeLessThanOrEqual(-12);
      const topBefore = terrainHeightAt(stage.x, stage.z) - 2 + stage.height;
      const topAfter = placement.baseY + stage.height * placement.lift;
      expect(topAfter).toBeCloseTo(topBefore, 6);
      expect(placement.lift).toBeGreaterThan(1);
    }
  });

  it('внутренние холмы не меняют высоту и масштаб', () => {
    const internal = MOUNTAIN_STAGES.filter((stage) => !touchesOutsideTerrain(stage));
    expect(internal.length).toBeGreaterThan(0);
    for (const stage of internal) {
      const placement = stagePlacement(stage);
      expect(placement.lift).toBe(1);
      expect(placement.baseY).toBeCloseTo(
        terrainHeightAt(stage.x, stage.z) - 2,
        6,
      );
    }
  });
});
