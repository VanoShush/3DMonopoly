import { describe, expect, it } from 'vitest';
import {
  BUILDINGS,
  TOWN_HALL_POSITION,
  buildingFootprint,
} from '../src/data/villageLayout';
import {
  PLOT_DEFS,
  PLOT_SIDES,
  SQUARE,
  plotCorners,
  plotLocalToWorld,
} from '../src/data/plots';
import type { District, PlotSize } from '../src/data/types';
import {
  BRIDGE,
  LAKE,
  PLATFORMS,
  RIVER,
  ROADS,
  WATER_LEVEL,
  WORLD_BOUNDS,
} from '../src/data/world';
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

interface LayoutRow {
  id: string;
  x: number;
  z: number;
  size: PlotSize;
  district: District;
  rotation: number;
  price: number;
}

const FIRST_THIRTY: LayoutRow[] = [
  { id: 'p0', x: -38, z: -98, size: 'S', district: 'center', rotation: 15, price: 500 },
  { id: 'p1', x: 44, z: -110, size: 'S', district: 'center', rotation: -15, price: 500 },
  { id: 'p2', x: -42, z: -64, size: 'M', district: 'center', rotation: 80, price: 750 },
  { id: 'p3', x: 42, z: -68, size: 'M', district: 'center', rotation: -80, price: 750 },
  { id: 'p4', x: -40, z: -38, size: 'L', district: 'center', rotation: 165, price: 1100 },
  { id: 'p5', x: 40, z: -40, size: 'L', district: 'center', rotation: -165, price: 1100 },
  { id: 'p6', x: -34, z: -10, size: 'S', district: 'center', rotation: 95, price: 500 },
  { id: 'p7', x: 14, z: -12, size: 'S', district: 'center', rotation: -95, price: 500 },
  { id: 'p8', x: 100, z: -118, size: 'M', district: 'river', rotation: 82, price: 750 },
  { id: 'p9', x: 98, z: -86, size: 'M', district: 'river', rotation: 95, price: 750 },
  { id: 'p10', x: 98, z: -56, size: 'L', district: 'river', rotation: 88, price: 1100 },
  { id: 'p11', x: 94, z: -26, size: 'L', district: 'river', rotation: 92, price: 1100 },
  { id: 'p12', x: 88, z: 0, size: 'S', district: 'river', rotation: 84, price: 500 },
  { id: 'p13', x: 78, z: 30, size: 'S', district: 'river', rotation: 74, price: 500 },
  { id: 'p14', x: 66, z: 52, size: 'M', district: 'river', rotation: 62, price: 750 },
  { id: 'p15', x: 40, z: 64, size: 'M', district: 'river', rotation: 52, price: 750 },
  { id: 'p16', x: -66, z: -102, size: 'L', district: 'hill', rotation: -10, price: 1100 },
  { id: 'p17', x: -98, z: -94, size: 'L', district: 'hill', rotation: -25, price: 1100 },
  { id: 'p18', x: -68, z: -70, size: 'S', district: 'hill', rotation: 20, price: 500 },
  { id: 'p19', x: -96, z: -58, size: 'S', district: 'hill', rotation: 25, price: 500 },
  { id: 'p20', x: -74, z: -38, size: 'M', district: 'hill', rotation: -10, price: 750 },
  { id: 'p21', x: -104, z: -26, size: 'M', district: 'hill', rotation: 30, price: 750 },
  { id: 'p22', x: -62, z: -14, size: 'L', district: 'hill', rotation: 8, price: 1100 },
  { id: 'p23', x: -90, z: -2, size: 'L', district: 'hill', rotation: -15, price: 1100 },
  { id: 'p24', x: -34, z: 18, size: 'S', district: 'meadow', rotation: 15, price: 500 },
  { id: 'p25', x: 18, z: 24, size: 'S', district: 'meadow', rotation: -10, price: 500 },
  { id: 'p26', x: -56, z: 40, size: 'M', district: 'meadow', rotation: 25, price: 750 },
  { id: 'p27', x: -30, z: 52, size: 'M', district: 'meadow', rotation: 5, price: 750 },
  { id: 'p28', x: 22, z: -126, size: 'L', district: 'meadow', rotation: -5, price: 1100 },
  { id: 'p29', x: -34, z: -128, size: 'L', district: 'meadow', rotation: 10, price: 1100 },
];

const NEW_TEN: LayoutRow[] = [
  { id: 'p30', x: -5, z: -30, size: 'M', district: 'center', rotation: 180, price: 750 },
  { id: 'p31', x: -20, z: -89, size: 'S', district: 'center', rotation: 0, price: 500 },
  { id: 'p32', x: 98, z: 37, size: 'L', district: 'river', rotation: -15, price: 1100 },
  { id: 'p33', x: 62, z: -123, size: 'S', district: 'river', rotation: -15, price: 500 },
  { id: 'p34', x: -86, z: -120, size: 'L', district: 'hill', rotation: -15, price: 1100 },
  { id: 'p35', x: -56, z: 8, size: 'M', district: 'hill', rotation: 0, price: 750 },
  { id: 'p36', x: -106, z: -72, size: 'S', district: 'hill', rotation: 30, price: 500 },
  { id: 'p37', x: 0, z: 8, size: 'L', district: 'meadow', rotation: -15, price: 1100 },
  { id: 'p38', x: -6, z: 30, size: 'M', district: 'meadow', rotation: -15, price: 750 },
  { id: 'p39', x: 24, z: 8, size: 'S', district: 'meadow', rotation: -15, price: 500 },
];

function layoutRow(plot: (typeof PLOT_DEFS)[number]) {
  return {
    id: plot.id,
    x: plot.x,
    z: plot.z,
    size: plot.size,
    district: plot.district,
    rotation: Math.round(((plot.rotation * 180) / Math.PI) * 10000) / 10000,
    price: plot.price,
    index: plot.index,
  };
}

describe('раскладка мира', () => {
  it('содержит 40 участков и сохраняет первые 30 без изменений', () => {
    expect(PLOT_DEFS).toHaveLength(40);
    expect(PLOT_DEFS.map((plot) => plot.id)).toEqual(
      Array.from({ length: 40 }, (_, index) => `p${index}`),
    );
    expect(PLOT_DEFS.map(layoutRow)).toEqual(
      [...FIRST_THIRTY, ...NEW_TEN].map((row, index) => ({
        ...row,
        index,
      })),
    );
    expect(PLOT_DEFS.slice(0, 30).every((plot) => plot.zone === 'core')).toBe(
      true,
    );
    expect(
      PLOT_DEFS.slice(30).every((plot) => plot.zone === 'expansion'),
    ).toBe(true);
    for (const plot of PLOT_DEFS) {
      expect(plot.width).toBe(PLOT_SIDES[plot.size]);
      expect(plot.depth).toBe(PLOT_SIDES[plot.size]);
    }
  });

  it('сохраняет прежний паттерн размеров S/S/M/M/L/L у первых 30', () => {
    for (const plot of PLOT_DEFS.slice(0, 30)) {
      const expected = ['S', 'S', 'M', 'M', 'L', 'L'][plot.index % 6];
      expect(plot.size).toBe(expected);
      expect(plot.price).toBeGreaterThan(0);
      expect(plot.rotation).toBeTypeOf('number');
    }
  });

  it('не пересекает участки между собой и с общественными зданиями', () => {
    const others = [
      ...Object.values(BUILDINGS).map((def) => {
        const footprint = buildingFootprint(def);
        return { x: def.x, z: def.z, width: footprint.width, depth: footprint.depth };
      }),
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

  it('переносит декоративные площадки и не пересекает ими участки и дороги', () => {
    const moved = ['boulder-meadow', 'hay-bales'];
    const expected = {
      'boulder-meadow': { x: -40, z: 32 },
      'hay-bales': { x: 26, z: -3 },
    } as const;

    for (const id of moved) {
      const platform = PLATFORMS.find((item) => item.id === id);
      expect(platform, `площадка ${id}`).toBeDefined();
      expect(platform).toMatchObject(expected[id as keyof typeof expected]);

      for (const plot of PLOT_DEFS) {
        expect(
          rectanglesOverlap(aabbCorners(platform!), plotCorners(plot)),
          `${id} пересекает ${plot.id}`,
        ).toBe(false);
      }

      const half = Math.hypot(platform!.width, platform!.depth) / 2;
      for (const road of ROADS) {
        for (let i = 0; i < road.points.length - 1; i += 1) {
          const [ax, az] = road.points[i];
          const [bx, bz] = road.points[i + 1];
          const distance = distanceToSegment(
            platform!.x,
            platform!.z,
            ax,
            az,
            bx,
            bz,
          );
          expect(
            distance,
            `${id} пересекает дорогу ${road.id}`,
          ).toBeGreaterThan(half + road.width / 2 + 0.5);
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

  it('центральные участки смотрят фасадом к площади', () => {
    for (const id of ['p2', 'p3', 'p30', 'p31']) {
      const plot = PLOT_DEFS.find((item) => item.id === id)!;
      const front = { x: Math.sin(plot.rotation), z: Math.cos(plot.rotation) };
      const toSquare = { x: SQUARE.x - plot.x, z: SQUARE.z - plot.z };
      const length = Math.hypot(toSquare.x, toSquare.z);
      const dot =
        (front.x * toSquare.x + front.z * toSquare.z) / length;
      expect(dot, `${id} смотрит мимо площади`).toBeGreaterThan(0.8);
    }
  });
});
