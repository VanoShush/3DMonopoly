import { describe, expect, it } from 'vitest';
import {
  CLINIC_POSITION,
  NPC_CAFE_POSITION,
  NPC_HOTEL_POSITION,
  PLOT_DEFS,
  SQUARE,
  TOWN_HALL_POSITION,
  WORKSHOP_POSITION,
  plotCorners,
  plotLocalToWorld,
} from '../src/data/plots';
import { BRIDGE, LAKE, RIVER, ROADS, WATER_LEVEL, WORLD_BOUNDS } from '../src/data/world';
import {
  groundHeightAt,
  isDeepWaterAt,
  rawTerrainHeight,
  terrainHeightAt,
} from '../src/game/world/heightfield';

function project(
  points: Array<{ x: number; z: number }>,
  axis: { x: number; z: number },
): { min: number; max: number } {
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  for (const point of points) {
    const value = point.x * axis.x + point.z * axis.z;
    min = Math.min(min, value);
    max = Math.max(max, value);
  }
  return { min, max };
}

function rectanglesOverlap(
  a: Array<{ x: number; z: number }>,
  b: Array<{ x: number; z: number }>,
): boolean {
  const axes = [
    { x: a[1].x - a[0].x, z: a[1].z - a[0].z },
    { x: a[3].x - a[0].x, z: a[3].z - a[0].z },
    { x: b[1].x - b[0].x, z: b[1].z - b[0].z },
    { x: b[3].x - b[0].x, z: b[3].z - b[0].z },
  ];
  for (const raw of axes) {
    const length = Math.hypot(raw.x, raw.z);
    if (length === 0) continue;
    const axis = { x: raw.x / length, z: raw.z / length };
    const pa = project(a, axis);
    const pb = project(b, axis);
    if (pa.max <= pb.min + 0.05 || pb.max <= pa.min + 0.05) return false;
  }
  return true;
}

function aabbCorners(box: {
  x: number;
  z: number;
  width: number;
  depth: number;
}): Array<{ x: number; z: number }> {
  const hw = box.width / 2;
  const hd = box.depth / 2;
  return [
    { x: box.x - hw, z: box.z - hd },
    { x: box.x + hw, z: box.z - hd },
    { x: box.x + hw, z: box.z + hd },
    { x: box.x - hw, z: box.z + hd },
  ];
}

function distanceToSegment(
  x: number,
  z: number,
  ax: number,
  az: number,
  bx: number,
  bz: number,
): number {
  const dx = bx - ax;
  const dz = bz - az;
  const lengthSq = dx * dx + dz * dz;
  const t =
    lengthSq === 0
      ? 0
      : Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / lengthSq));
  return Math.hypot(x - (ax + dx * t), z - (az + dz * t));
}

describe('раскладка мира', () => {
  it('сохраняет 30 участков и прежние размеры S/S/M/M/L/L', () => {
    expect(PLOT_DEFS).toHaveLength(30);
    expect(PLOT_DEFS.map((plot) => plot.id)).toEqual(
      Array.from({ length: 30 }, (_, index) => `p${index}`),
    );
    for (const plot of PLOT_DEFS) {
      const expected = ['S', 'S', 'M', 'M', 'L', 'L'][plot.index % 6];
      expect(plot.size).toBe(expected);
      expect(plot.price).toBeGreaterThan(0);
      expect(plot.rotation).toBeTypeOf('number');
    }
  });

  it('не пересекает участки между собой и с общественными зданиями', () => {
    const others = [
      { ...TOWN_HALL_POSITION, width: 21, depth: 9 },
      { ...WORKSHOP_POSITION, width: 11, depth: 7 },
      { ...NPC_CAFE_POSITION, width: 10, depth: 6 },
      { ...NPC_HOTEL_POSITION, width: 13, depth: 8 },
      { ...CLINIC_POSITION, width: 9, depth: 6 },
      { x: SQUARE.x, z: SQUARE.z, width: SQUARE.width, depth: SQUARE.depth },
    ];
    for (let i = 0; i < PLOT_DEFS.length; i += 1) {
      const a = plotCorners(PLOT_DEFS[i]);
      for (let j = i + 1; j < PLOT_DEFS.length; j += 1) {
        expect(
          rectanglesOverlap(a, plotCorners(PLOT_DEFS[j])),
          `пересечение ${PLOT_DEFS[i].id} и ${PLOT_DEFS[j].id}`,
        ).toBe(false);
      }
      for (const other of others) {
        expect(
          rectanglesOverlap(a, aabbCorners(other)),
          `пересечение ${PLOT_DEFS[i].id} со зданием ${other.x}:${other.z}`,
        ).toBe(false);
      }
    }
  });

  it('участки стоят на суше и внутри границ', () => {
    for (const plot of PLOT_DEFS) {
      const points = [{ x: plot.x, z: plot.z }, ...plotCorners(plot)];
      for (const point of points) {
        expect(
          point.x,
          `${plot.id} за границей X`,
        ).toBeGreaterThan(WORLD_BOUNDS.minX);
        expect(point.x, `${plot.id} за границей X`).toBeLessThan(
          WORLD_BOUNDS.maxX,
        );
        expect(point.z, `${plot.id} за границей Z`).toBeGreaterThan(
          WORLD_BOUNDS.minZ,
        );
        expect(point.z, `${plot.id} за границей Z`).toBeLessThan(
          WORLD_BOUNDS.maxZ,
        );
        expect(
          isDeepWaterAt(point.x, point.z),
          `${plot.id} в глубокой воде`,
        ).toBe(false);
        expect(
          terrainHeightAt(point.x, point.z),
          `${plot.id} ниже воды`,
        ).toBeGreaterThan(WATER_LEVEL + 0.35);
      }
    }
  });

  it('участки не заходят в воду', () => {
    const riverDistance = (x: number, z: number): number => {
      let best = Number.POSITIVE_INFINITY;
      for (let i = 0; i < RIVER.points.length - 1; i += 1) {
        const [ax, az] = RIVER.points[i];
        const [bx, bz] = RIVER.points[i + 1];
        best = Math.min(best, distanceToSegment(x, z, ax, az, bx, bz));
      }
      return best;
    };
    const lakeDistance = (x: number, z: number): number =>
      Math.hypot((x - LAKE.x) / LAKE.rx, (z - LAKE.z) / LAKE.rz);

    for (const plot of PLOT_DEFS) {
      for (let sx = -1; sx <= 1; sx += 0.25) {
        for (let sz = -1; sz <= 1; sz += 0.25) {
          const point = plotLocalToWorld(
            plot,
            (plot.width / 2) * sx,
            (plot.depth / 2) * sz,
          );
          expect(
            riverDistance(point.x, point.z),
            `${plot.id} заходит в реку`,
          ).toBeGreaterThan(RIVER.width / 2);
          expect(
            lakeDistance(point.x, point.z),
            `${plot.id} заходит в озеро`,
          ).toBeGreaterThan(1);
        }
      }
    }
  });

  it('дороги не проходят через участки', () => {
    for (const plot of PLOT_DEFS) {
      const half = Math.max(plot.width, plot.depth) / 2;
      for (const road of ROADS) {
        for (let i = 0; i < road.points.length - 1; i += 1) {
          const [ax, az] = road.points[i];
          const [bx, bz] = road.points[i + 1];
          const distance = distanceToSegment(plot.x, plot.z, ax, az, bx, bz);
          expect(
            distance,
            `${plot.id} пересекает дорогу ${road.id}`,
          ).toBeGreaterThan(half + road.width / 2 - 4);
        }
      }
    }
  });

  it('площадь, ратуша и игрок стоят на одной высоте', () => {
    const squareY = terrainHeightAt(SQUARE.x, SQUARE.z);
    expect(
      terrainHeightAt(TOWN_HALL_POSITION.x, TOWN_HALL_POSITION.z),
    ).toBeCloseTo(squareY, 2);
    expect(groundHeightAt(SQUARE.x, SQUARE.z)).toBeGreaterThan(squareY + 0.05);
    expect(groundHeightAt(0, -76)).toBeCloseTo(
      groundHeightAt(SQUARE.x, SQUARE.z),
      2,
    );
  });

  it('игрок может зайти в мелкую воду, но глубокая блокирует', () => {
    const [cx, cz] = RIVER.points[4];
    const [ax, az] = RIVER.points[3];
    const [bx, bz] = RIVER.points[5];
    const dx = bx - ax;
    const dz = bz - az;
    const length = Math.hypot(dx, dz);
    const nx = -dz / length;
    const nz = dx / length;
    let shallow: { x: number; z: number } | null = null;
    let deep: { x: number; z: number } | null = null;
    for (let offset = 0; offset <= 12; offset += 0.1) {
      const x = cx + nx * offset;
      const z = cz + nz * offset;
      const depth = WATER_LEVEL - terrainHeightAt(x, z);
      if (!shallow && depth > 0.55 && depth < 0.85) shallow = { x, z };
      if (!deep && depth > 1.2) deep = { x, z };
    }
    expect(shallow, 'не найден участок мелководья').not.toBeNull();
    expect(deep, 'не найден участок глубокой воды').not.toBeNull();
    expect(isDeepWaterAt(shallow!.x, shallow!.z)).toBe(false);
    expect(isDeepWaterAt(deep!.x, deep!.z)).toBe(true);
  });

  it('строит реку, озеро, мост и рельеф', () => {
    for (const [x, z] of RIVER.points) {
      expect(Number.isFinite(rawTerrainHeight(x, z))).toBe(true);
    }
    expect(rawTerrainHeight(LAKE.x, LAKE.z)).toBeLessThan(WATER_LEVEL);
    expect(groundHeightAt(BRIDGE.x, BRIDGE.z)).toBeGreaterThanOrEqual(
      BRIDGE.deckY,
    );
    expect(terrainHeightAt(0, -60)).toBeGreaterThan(terrainHeightAt(LAKE.x, LAKE.z));
  });

  it('река глубокая по центру и мелеет у берегов', () => {
    const [cx, cz] = RIVER.points[4];
    expect(isDeepWaterAt(cx, cz)).toBe(true);
    expect(rawTerrainHeight(cx + RIVER.width / 2 + 8, cz)).toBeGreaterThan(
      WATER_LEVEL,
    );
  });
});
