import { Mesh, Raycaster, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { RIVER, WATER_LEVEL } from '../src/data/world';
import { createWater } from '../src/game/scene/water';
import { terrainHeightAt } from '../src/game/world/heightfield';

describe('Вода', () => {
  it('лента реки обращена вверх и видна с берега', () => {
    const water = createWater();
    const river = water.group.getObjectByName('river-water');
    expect(river).toBeInstanceOf(Mesh);

    const normals = (river as Mesh).geometry.getAttribute('normal');
    expect(normals).toBeDefined();
    const normal = new Vector3(
      normals.getX(0),
      normals.getY(0),
      normals.getZ(0),
    );
    expect(normal.y).toBeGreaterThan(0.9);
  });

  it('покрывает всю акваторию реки, включая берега и изгибы', () => {
    const water = createWater();
    const river = water.group.getObjectByName('river-water') as Mesh;
    const ray = new Raycaster();
    const down = new Vector3(0, -1, 0);
    const origin = new Vector3();
    let checked = 0;

    for (let index = 1; index < RIVER.points.length - 2; index += 1) {
      const [ax, az] = RIVER.points[index];
      const [bx, bz] = RIVER.points[index + 1];
      const mx = (ax + bx) / 2;
      const mz = (az + bz) / 2;
      const dx = bx - ax;
      const dz = bz - az;
      const length = Math.hypot(dx, dz);
      const nx = -dz / length;
      const nz = dx / length;

      for (let offset = -12; offset <= 12; offset += 0.5) {
        const x = mx + nx * offset;
        const z = mz + nz * offset;
        if (terrainHeightAt(x, z) >= WATER_LEVEL - 0.05) continue;
        checked += 1;
        origin.set(x, WATER_LEVEL + 10, z);
        ray.set(origin, down);
        const hits = ray.intersectObject(river, false);
        expect(
          hits.length,
          `нет воды над затопленным берегом в точке ${x}:${z}`,
        ).toBeGreaterThan(0);
      }
    }

    expect(checked).toBeGreaterThan(100);
  });
});
