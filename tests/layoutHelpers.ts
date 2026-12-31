import { CatmullRomCurve3, Vector3 } from 'three';
import { NPCS } from '../src/data/npcs';
import { PLOT_DEFS, plotAabb } from '../src/data/plots';
import { DISTRICT_DEFS } from '../src/data/residents';
import type { DistrictId } from '../src/data/types';
import {
  BENCHES,
  BUILDING_LIST,
  CANOPIES,
  CART,
  CLOTHESLINES,
  FLOWER_BEDS,
  LAMP_POSITIONS,
  PADDOCK_CORNERS,
  PATHS,
  PATH_PADS,
  POTTED_PLANTS,
  STALLS,
  WELL_COLLIDER,
  WELL_POSITION,
} from '../src/data/villageLayout';
import { ROADS, WATER_LEVEL, WORLD_BOUNDS } from '../src/data/world';
import { isDeepWaterAt, terrainHeightAt } from '../src/game/world/heightfield';
import { buildWalkGraph } from '../src/systems/walkGraph';

export interface Point {
  x: number;
  z: number;
}

export interface Footprint {
  x: number;
  z: number;
  yaw: number;
}

export const BOARD_FOOTPRINT = { width: 3.2, depth: 1.4 };
export const HOUSE_FOOTPRINT = { width: 6.0, depth: 5.0 };

/** Дорога своего района для досок; у площади своей дороги нет — только маршрут. */
export const DISTRICT_ROAD_ID: Record<DistrictId, string | null> = {
  square: null,
  west: 'west',
  river: 'riverside',
};

export function rotatePoint(x: number, z: number, rotation: number): Point {
  return {
    x: x * Math.cos(rotation) + z * Math.sin(rotation),
    z: -x * Math.sin(rotation) + z * Math.cos(rotation),
  };
}

export function rectPoly(
  x: number,
  z: number,
  width: number,
  depth: number,
  rotation = 0,
): Point[] {
  return [
    [-width / 2, -depth / 2],
    [width / 2, -depth / 2],
    [width / 2, depth / 2],
    [-width / 2, depth / 2],
  ].map(([lx, lz]) => {
    const p = rotatePoint(lx, lz, rotation);
    return { x: x + p.x, z: z + p.z };
  });
}

export function boardFootprint(board: Footprint): Point[] {
  return rectPoly(board.x, board.z, BOARD_FOOTPRINT.width, BOARD_FOOTPRINT.depth, board.yaw);
}

export function houseFootprint(house: Footprint): Point[] {
  return rectPoly(house.x, house.z, HOUSE_FOOTPRINT.width, HOUSE_FOOTPRINT.depth, house.yaw);
}

/** Центр, 4 угла и середины 4 сторон — точки, по которым проверяется запас. */
export function polygonSamplePoints(poly: Point[]): Point[] {
  const cx = poly.reduce((sum, p) => sum + p.x, 0) / poly.length;
  const cz = poly.reduce((sum, p) => sum + p.z, 0) / poly.length;
  const points: Point[] = [{ x: cx, z: cz }];
  for (let i = 0; i < poly.length; i += 1) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    points.push({ x: a.x, z: a.z });
    points.push({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 });
  }
  return points;
}

export function project(points: Point[], axis: Point): [number, number] {
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  for (const p of points) {
    const value = p.x * axis.x + p.z * axis.z;
    min = Math.min(min, value);
    max = Math.max(max, value);
  }
  return [min, max];
}

export function polygonsOverlap(a: Point[], b: Point[]): boolean {
  for (const poly of [a, b]) {
    for (let i = 0; i < poly.length; i += 1) {
      const p = poly[i];
      const q = poly[(i + 1) % poly.length];
      const ex = q.x - p.x;
      const ez = q.z - p.z;
      const len = Math.hypot(ex, ez);
      if (len === 0) continue;
      const axis = { x: -ez / len, z: ex / len };
      const [aMin, aMax] = project(a, axis);
      const [bMin, bMax] = project(b, axis);
      if (aMax <= bMin + 1e-6 || bMax <= aMin + 1e-6) return false;
    }
  }
  return true;
}

export function pointInPolygon(x: number, z: number, poly: Point[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) {
    const a = poly[i];
    const b = poly[j];
    if ((a.z > z) !== (b.z > z) && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) {
      inside = !inside;
    }
  }
  return inside;
}

export function distanceToSegment(x: number, z: number, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const lengthSq = dx * dx + dz * dz;
  const t =
    lengthSq === 0
      ? 0
      : Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / lengthSq));
  return Math.hypot(x - (a.x + dx * t), z - (a.z + dz * t));
}

export function distanceToPolygon(x: number, z: number, poly: Point[]): number {
  if (pointInPolygon(x, z, poly)) return 0;
  let best = Number.POSITIVE_INFINITY;
  for (let i = 0; i < poly.length; i += 1) {
    best = Math.min(best, distanceToSegment(x, z, poly[i], poly[(i + 1) % poly.length]));
  }
  return best;
}

function orient(a: Point, b: Point, c: Point): number {
  return (b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x);
}

function onSegment(a: Point, b: Point, p: Point): boolean {
  return (
    Math.min(a.x, b.x) - 1e-9 <= p.x &&
    p.x <= Math.max(a.x, b.x) + 1e-9 &&
    Math.min(a.z, b.z) - 1e-9 <= p.z &&
    p.z <= Math.max(a.z, b.z) + 1e-9
  );
}

export function segmentsIntersect(a: Point, b: Point, c: Point, d: Point): boolean {
  const o1 = orient(a, b, c);
  const o2 = orient(a, b, d);
  const o3 = orient(c, d, a);
  const o4 = orient(c, d, b);
  if (((o1 > 0 && o2 < 0) || (o1 < 0 && o2 > 0)) && ((o3 > 0 && o4 < 0) || (o3 < 0 && o4 > 0))) {
    return true;
  }
  return (
    (Math.abs(o1) < 1e-9 && onSegment(a, b, c)) ||
    (Math.abs(o2) < 1e-9 && onSegment(a, b, d)) ||
    (Math.abs(o3) < 1e-9 && onSegment(c, d, a)) ||
    (Math.abs(o4) < 1e-9 && onSegment(c, d, b))
  );
}

/** Минимальный зазор между двумя полигонами; 0, если они пересекаются или вложены. */
export function polygonDistance(a: Point[], b: Point[]): number {
  for (let i = 0; i < a.length; i += 1) {
    for (let j = 0; j < b.length; j += 1) {
      if (
        segmentsIntersect(
          a[i],
          a[(i + 1) % a.length],
          b[j],
          b[(j + 1) % b.length],
        )
      ) {
        return 0;
      }
    }
  }
  if (pointInPolygon(a[0].x, a[0].z, b) || pointInPolygon(b[0].x, b[0].z, a)) return 0;
  let best = Number.POSITIVE_INFINITY;
  for (const p of a) {
    for (let j = 0; j < b.length; j += 1) {
      best = Math.min(best, distanceToSegment(p.x, p.z, b[j], b[(j + 1) % b.length]));
    }
  }
  for (const p of b) {
    for (let i = 0; i < a.length; i += 1) {
      best = Math.min(best, distanceToSegment(p.x, p.z, a[i], a[(i + 1) % a.length]));
    }
  }
  return best;
}

export function sampleCurve(points: Array<[number, number]>, step = 0.3): Point[] {
  const curve = new CatmullRomCurve3(
    points.map(([x, z]) => new Vector3(x, 0, z)),
    false,
    'centripetal',
  );
  const count = Math.max(4, Math.ceil(curve.getLength() / step));
  const result: Point[] = [];
  for (let i = 0; i <= count; i += 1) {
    const p = curve.getPoint(i / count);
    result.push({ x: p.x, z: p.z });
  }
  return result;
}

export const buildingPolys = BUILDING_LIST.map((def) => ({
  def,
  poly: rectPoly(def.x, def.z, def.width, def.depth, def.rotation),
}));

export const plotAabbPolys = PLOT_DEFS.map((plot) => {
  const aabb = plotAabb(plot);
  return {
    plot,
    aabb,
    poly: rectPoly(
      (aabb.minX + aabb.maxX) / 2,
      (aabb.minZ + aabb.maxZ) / 2,
      aabb.maxX - aabb.minX,
      aabb.maxZ - aabb.minZ,
      0,
    ),
  };
});

export const roadSamples = ROADS.map((road) => ({
  road,
  half: road.width / 2 + (road.kind === 'dirt' ? 0 : 0.8),
  points: sampleCurve(road.points, 0.25),
}));

export const pathSamples = PATHS.map((path) => ({
  path,
  half: path.width / 2,
  points: sampleCurve(path.points, 0.2),
}));

export interface DecorObstacle {
  name: string;
  x: number;
  z: number;
  radius: number;
}

export const DECOR: DecorObstacle[] = [
  ...BENCHES.map((bench) => ({
    name: `скамейка ${bench.id}`,
    x: bench.x,
    z: bench.z,
    radius: Math.hypot(1.25, 0.4),
  })),
  ...CANOPIES.map((canopy) => ({
    name: 'навес',
    x: canopy.x,
    z: canopy.z,
    radius: Math.hypot(1.15, 0.65),
  })),
  ...STALLS.map((stall, index) => ({
    name: `прилавок ${index}`,
    x: stall.x,
    z: stall.z,
    radius: 0.9,
  })),
  ...FLOWER_BEDS.map((bed) => ({
    name: 'клумба',
    x: bed.x,
    z: bed.z,
    radius: Math.hypot(1.0, 0.56),
  })),
  ...POTTED_PLANTS.map((pot) => ({
    name: 'горшок',
    x: pot.x,
    z: pot.z,
    radius: 0.4,
  })),
  {
    name: 'колодец',
    x: WELL_POSITION.x,
    z: WELL_POSITION.z,
    radius: WELL_COLLIDER / 2,
  },
  { name: 'телега', x: CART.x, z: CART.z, radius: 1.2 },
  ...CLOTHESLINES.map((line) => ({
    name: 'бельё',
    x: line.x,
    z: line.z,
    radius: 0.6,
  })),
  ...PADDOCK_CORNERS.map((corner) => ({
    name: 'загон',
    x: corner.x,
    z: corner.z,
    radius: 0.2,
  })),
  ...LAMP_POSITIONS.map(([x, z]) => ({
    name: 'фонарь',
    x,
    z,
    radius: 0.34,
  })),
];

export function roadClearance(x: number, z: number): { clearance: number; roadId: string } {
  let clearance = Number.POSITIVE_INFINITY;
  let roadId = '';
  for (const sample of roadSamples) {
    for (const p of sample.points) {
      const value = Math.hypot(p.x - x, p.z - z) - sample.half;
      if (value < clearance) {
        clearance = value;
        roadId = sample.road.id;
      }
    }
  }
  return { clearance, roadId };
}

export function distanceToPolyline(
  x: number,
  z: number,
  points: Point[],
  closed = false,
): number {
  let best = Number.POSITIVE_INFINITY;
  const count = closed ? points.length : points.length - 1;
  for (let i = 0; i < count; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    best = Math.min(best, distanceToSegment(x, z, a, b));
  }
  return best;
}

export function districtRouteDistance(x: number, z: number, district: DistrictId): number {
  let best = Number.POSITIVE_INFINITY;
  const routes = DISTRICT_DEFS[district].routes;
  for (let i = 0; i < routes.length; i += 1) {
    const points = routes[i].map(([px, pz]) => ({ x: px, z: pz }));
    best = Math.min(best, distanceToPolyline(x, z, points, district === 'square' && i === 0));
  }
  return best;
}

/** Ближайшая точка маршрутов района: для фасада домика и точки подхода. */
export function nearestDistrictRoutePoint(
  x: number,
  z: number,
  district: DistrictId,
): { x: number; z: number } {
  let best = { x, z, distance: Number.POSITIVE_INFINITY };
  const routes = DISTRICT_DEFS[district].routes;
  for (let r = 0; r < routes.length; r += 1) {
    const points = routes[r].map(([px, pz]) => ({ x: px, z: pz }));
    const closed = district === 'square' && r === 0;
    const count = closed ? points.length : points.length - 1;
    for (let i = 0; i < count; i += 1) {
      const a = points[i];
      const b = points[(i + 1) % points.length];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const lengthSq = dx * dx + dz * dz;
      const t =
        lengthSq === 0
          ? 0
          : Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / lengthSq));
      const px = a.x + dx * t;
      const pz = a.z + dz * t;
      const distance = Math.hypot(px - x, pz - z);
      if (distance < best.distance) best = { x: px, z: pz, distance };
    }
  }
  return best;
}

export const walkGraph = buildWalkGraph();

export function nearestNodeDistance(x: number, z: number): number {
  const index = walkGraph.nearest(x, z);
  const node = walkGraph.nodes[index];
  return Math.hypot(node.x - x, node.z - z);
}

export function pointBuildingGap(x: number, z: number): number {
  let best = Number.POSITIVE_INFINITY;
  for (const { poly } of buildingPolys) {
    best = Math.min(best, distanceToPolygon(x, z, poly));
  }
  return best;
}

export function pointNpcGap(x: number, z: number, skipId?: string): number {
  let best = Number.POSITIVE_INFINITY;
  for (const npc of NPCS) {
    if (npc.id === skipId) continue;
    best = Math.min(best, Math.hypot(npc.x - x, npc.z - z));
  }
  return best;
}

export function footprintRoadClearance(poly: Point[]): number {
  let best = Number.POSITIVE_INFINITY;
  for (const p of polygonSamplePoints(poly)) {
    best = Math.min(best, roadClearance(p.x, p.z).clearance);
  }
  return best;
}

export function footprintBuildingGap(poly: Point[]): number {
  let best = Number.POSITIVE_INFINITY;
  for (const p of polygonSamplePoints(poly)) {
    best = Math.min(best, pointBuildingGap(p.x, p.z));
  }
  return best;
}

export function footprintPlotGap(poly: Point[], margin: number): number {
  let worst = Number.POSITIVE_INFINITY;
  for (const { poly: aabbPoly } of plotAabbPolys) {
    // Точное расстояние до прямоугольника AABB минус запас; при касании 0 → -margin.
    worst = Math.min(worst, polygonDistance(poly, aabbPoly) - margin);
  }
  return worst;
}

export function footprintDecorGap(poly: Point[]): number {
  let best = Number.POSITIVE_INFINITY;
  for (const item of DECOR) {
    best = Math.min(best, distanceToPolygon(item.x, item.z, poly) - item.radius);
  }
  return best;
}

export function footprintPathGap(poly: Point[]): number {
  let best = Number.POSITIVE_INFINITY;
  for (const sample of pathSamples) {
    for (const p of sample.points) {
      best = Math.min(best, distanceToPolygon(p.x, p.z, poly) - sample.half);
    }
  }
  for (const pad of PATH_PADS) {
    best = Math.min(best, distanceToPolygon(pad.x, pad.z, poly) - pad.radius);
  }
  return best;
}

export function footprintNpcGap(poly: Point[]): number {
  let best = Number.POSITIVE_INFINITY;
  for (const p of polygonSamplePoints(poly)) {
    best = Math.min(best, pointNpcGap(p.x, p.z));
  }
  return best;
}

export function pointInDryBounds(x: number, z: number): boolean {
  if (x < WORLD_BOUNDS.minX || x > WORLD_BOUNDS.maxX || z < WORLD_BOUNDS.minZ || z > WORLD_BOUNDS.maxZ) {
    return false;
  }
  if (isDeepWaterAt(x, z)) return false;
  return terrainHeightAt(x, z) > WATER_LEVEL + 0.2;
}

export function footprintInDryBounds(poly: Point[]): boolean {
  for (const p of polygonSamplePoints(poly)) {
    if (
      p.x < WORLD_BOUNDS.minX ||
      p.x > WORLD_BOUNDS.maxX ||
      p.z < WORLD_BOUNDS.minZ ||
      p.z > WORLD_BOUNDS.maxZ
    ) {
      return false;
    }
    if (isDeepWaterAt(p.x, p.z)) return false;
    if (terrainHeightAt(p.x, p.z) <= WATER_LEVEL + 0.2) return false;
  }
  return true;
}

export function pointInPlotAabb(x: number, z: number, margin: number): boolean {
  for (const { aabb } of plotAabbPolys) {
    if (
      x >= aabb.minX - margin &&
      x <= aabb.maxX + margin &&
      z >= aabb.minZ - margin &&
      z <= aabb.maxZ + margin
    ) {
      return true;
    }
  }
  return false;
}
