import { describe, expect, it } from 'vitest';
import { CatmullRomCurve3, Vector3 } from 'three';
import { AMBIENT_NPCS } from '../src/data/ambientNpcs';
import { NPCS } from '../src/data/npcs';
import { PLOT_DEFS, SQUARE, plotAabb, plotCorners, plotLocalToWorld } from '../src/data/plots';
import { ROADS } from '../src/data/world';
import {
  BENCHES,
  BUILDINGS,
  BUILDING_LIST,
  CANOPIES,
  CART,
  CLOTHESLINES,
  FLOWER_BEDS,
  GARDEN_FENCES,
  LAMP_POSITIONS,
  NOTICE_BOARD,
  PADDOCK_CORNERS,
  PATHS,
  PATH_PADS,
  PLOT_BACK_FENCE_OMIT,
  POTTED_PLANTS,
  SQUARE_RESIDENT_ROUTE,
  STALLS,
  STORY_NPC_ANCHORS,
  WELL_COLLIDER,
  WELL_POSITION,
  buildingDoorWorld,
  localToWorld,
} from '../src/data/villageLayout';

interface Point {
  x: number;
  z: number;
}

function rotatePoint(x: number, z: number, rotation: number): Point {
  return {
    x: x * Math.cos(rotation) + z * Math.sin(rotation),
    z: -x * Math.sin(rotation) + z * Math.cos(rotation),
  };
}

function rectPoly(x: number, z: number, width: number, depth: number, rotation = 0): Point[] {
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

function buildingPoly(def: (typeof BUILDING_LIST)[number]): Point[] {
  return rectPoly(def.x, def.z, def.width, def.depth, def.rotation);
}

function project(points: Point[], axis: Point): [number, number] {
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  for (const p of points) {
    const value = p.x * axis.x + p.z * axis.z;
    min = Math.min(min, value);
    max = Math.max(max, value);
  }
  return [min, max];
}

function polygonsOverlap(a: Point[], b: Point[]): boolean {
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

function pointInPolygon(x: number, z: number, poly: Point[]): boolean {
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

function distanceToSegment(x: number, z: number, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const lengthSq = dx * dx + dz * dz;
  const t = lengthSq === 0 ? 0 : Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / lengthSq));
  return Math.hypot(x - (a.x + dx * t), z - (a.z + dz * t));
}

function distanceToPolygon(x: number, z: number, poly: Point[]): number {
  if (pointInPolygon(x, z, poly)) return 0;
  let best = Number.POSITIVE_INFINITY;
  for (let i = 0; i < poly.length; i += 1) {
    best = Math.min(best, distanceToSegment(x, z, poly[i], poly[(i + 1) % poly.length]));
  }
  return best;
}

function sampleCurve(points: Array<[number, number]>, step = 0.3): Point[] {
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

const buildingPolys = BUILDING_LIST.map((def) => ({ def, poly: buildingPoly(def) }));
const plotPolys = PLOT_DEFS.map((plot) => ({ plot, poly: plotCorners(plot) }));
const roadSamples = ROADS.map((road) => ({
  road,
  half: road.width / 2 + (road.kind === 'dirt' ? 0 : 0.8),
  points: sampleCurve(road.points, 0.25),
}));
const pathSamples = PATHS.map((path) => ({
  path,
  points: sampleCurve(path.points, 0.2),
}));

function roadClearance(x: number, z: number): { clearance: number; roadId: string } {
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

describe('раскладка общественного центра', () => {
  it('все пять зданий смотрят фасадом к площади или дороге', () => {
    const front = (id: keyof typeof BUILDINGS) => {
      const def = BUILDINGS[id];
      return { x: Math.sin(def.rotation), z: Math.cos(def.rotation) };
    };
    const toward = (from: { x: number; z: number }, to: Point) => {
      const dx = to.x - from.x;
      const dz = to.z - from.z;
      const len = Math.hypot(dx, dz);
      return { x: dx / len, z: dz / len };
    };
    const dot = (a: Point, b: Point) => a.x * b.x + a.z * b.z;
    const squareCenter = { x: SQUARE.x, z: SQUARE.z };

    expect(dot(front('town-hall'), toward(BUILDINGS['town-hall'], squareCenter))).toBeGreaterThan(0.95);
    expect(dot(front('npc-hotel'), toward(BUILDINGS['npc-hotel'], squareCenter))).toBeGreaterThan(0.85);
    expect(dot(front('clinic'), toward(BUILDINGS.clinic, squareCenter))).toBeGreaterThan(0.9);
    // Кафе развёрнуто к повороту главной дороги перед мостом.
    expect(dot(front('npc-cafe'), toward(BUILDINGS['npc-cafe'], { x: 35.5, z: 1.5 }))).toBeGreaterThan(0.85);
    // Мастерская смотрит на двор и подъездную грунтовку.
    expect(dot(front('workshop'), toward(BUILDINGS.workshop, { x: -59.5, z: -76.8 }))).toBeGreaterThan(0.85);
  });

  it('здания не пересекают участки, площадь и друг друга', () => {
    const squarePoly = rectPoly(SQUARE.x, SQUARE.z, SQUARE.width, SQUARE.depth);
    for (const { def, poly } of buildingPolys) {
      expect(polygonsOverlap(poly, squarePoly), `${def.id} заходит на площадь`).toBe(false);
      for (const { plot, poly: plotPoly } of plotPolys) {
        expect(
          polygonsOverlap(poly, plotPoly),
          `${def.id} пересекает участок ${plot.id}`,
        ).toBe(false);
      }
    }
    for (let i = 0; i < buildingPolys.length; i += 1) {
      for (let j = i + 1; j < buildingPolys.length; j += 1) {
        expect(
          polygonsOverlap(buildingPolys[i].poly, buildingPolys[j].poly),
          `${buildingPolys[i].def.id} и ${buildingPolys[j].def.id}`,
        ).toBe(false);
      }
    }
    // Отель стоит вплотную к резервному участку p30, но с зазором.
    const hotel = buildingPolys.find((item) => item.def.id === 'npc-hotel')!;
    const p30 = plotPolys.find((item) => item.plot.id === 'p30')!;
    let gap = Number.POSITIVE_INFINITY;
    for (const corner of hotel.poly) {
      gap = Math.min(gap, distanceToPolygon(corner.x, corner.z, p30.poly));
    }
    expect(gap).toBeGreaterThan(0.3);
  });

  it('полотно дорог с обочинами проходит в стороне от зданий', () => {
    for (const { def, poly } of buildingPolys) {
      for (const sample of roadSamples) {
        let closest = Number.POSITIVE_INFINITY;
        for (const p of sample.points) {
          closest = Math.min(closest, distanceToPolygon(p.x, p.z, poly));
        }
        expect(
          closest - sample.half,
          `${sample.road.id} задевает ${def.id}`,
        ).toBeGreaterThan(0.4);
      }
    }
  });

  it('тропинки ведут ко входам и не проходят сквозь здания', () => {
    const pathById = Object.fromEntries(PATHS.map((path) => [path.id, path]));
    const endDistance = (id: string, x: number, z: number, fromEnd = true) => {
      const points = pathById[id].points;
      const p = fromEnd ? points[points.length - 1] : points[0];
      return Math.hypot(p[0] - x, p[1] - z);
    };

    const hotelDoor = buildingDoorWorld(BUILDINGS['npc-hotel']);
    expect(endDistance('hotel-approach', hotelDoor.x, hotelDoor.z)).toBeLessThan(2);
    expect(endDistance('clinic-entry', buildingDoorWorld(BUILDINGS.clinic).x, buildingDoorWorld(BUILDINGS.clinic).z)).toBeLessThan(0.5);
    const cafeDoor = buildingDoorWorld(BUILDINGS['npc-cafe']);
    expect(endDistance('cafe-entry', cafeDoor.x, cafeDoor.z, false)).toBeLessThan(0.1);
    const workshopDoor = buildingDoorWorld(BUILDINGS.workshop);
    expect(endDistance('workshop-yard', workshopDoor.x, workshopDoor.z)).toBeLessThan(0.5);
    // Задняя дверь ратуши: локальная точка (0, -4.15).
    const rearDoor = localToWorld(BUILDINGS['town-hall'], 0, -4.15);
    expect(endDistance('town-hall-rear', rearDoor.x, rearDoor.z, false)).toBeLessThan(1.2);

    // Начала/концы тропинок стыкуются с площадью или дорогами.
    expect(roadClearance(...(pathById['clinic-entry'].points[0] as [number, number])).clearance).toBeLessThan(0.5);
    expect(roadClearance(...(pathById['cafe-entry'].points[1] as [number, number])).clearance).toBeLessThan(0.5);
    expect(roadClearance(...(pathById['workshop-yard'].points[0] as [number, number])).clearance).toBeLessThan(0.1);
    expect(roadClearance(...(pathById['town-hall-rear'].points[4] as [number, number])).clearance).toBeLessThan(0.5);

    for (const { path, points } of pathSamples) {
      for (const point of points) {
        for (const { def, poly } of buildingPolys) {
          expect(
            pointInPolygon(point.x, point.z, poly),
            `${path.id} проходит сквозь ${def.id}`,
          ).toBe(false);
        }
      }
    }
  });

  it('тропинки не задевают фонари, прилавки и заборы', () => {
    for (const { path, points } of pathSamples) {
      for (const [x, z] of LAMP_POSITIONS) {
        const nearest = Math.min(...points.map((p) => Math.hypot(p.x - x, p.z - z)));
        expect(nearest - path.width / 2, `фонарь (${x},${z}) на тропинке ${path.id}`).toBeGreaterThan(0.3);
      }
      for (const stall of STALLS) {
        const nearest = Math.min(...points.map((p) => Math.hypot(p.x - stall.x, p.z - stall.z)));
        expect(nearest - path.width / 2, `прилавок (${stall.x},${stall.z}) на тропинке ${path.id}`).toBeGreaterThan(0.9);
      }
    }
    for (const fence of GARDEN_FENCES) {
      for (let i = 0; i < fence.corners.length - 1; i += 1) {
        const a = fence.corners[i];
        const b = fence.corners[i + 1];
        for (let t = 0; t <= 1; t += 0.1) {
          const x = a.x + (b.x - a.x) * t;
          const z = a.z + (b.z - a.z) * t;
          for (const { path, points } of pathSamples) {
            let nearest = Number.POSITIVE_INFINITY;
            for (let j = 0; j < points.length - 1; j += 1) {
              nearest = Math.min(nearest, distanceToSegment(x, z, points[j], points[j + 1]));
            }
            expect(nearest - path.width / 2, `забор ${fence.id} на тропинке ${path.id}`).toBeGreaterThan(0.4);
          }
        }
      }
    }
  });

  it('фонари, прилавки, заборы и декор не стоят на дорогах и в зданиях', () => {
    const objects: Array<{ name: string; x: number; z: number; radius: number }> = [];
    for (const lamp of LAMP_POSITIONS) {
      objects.push({ name: `фонарь ${lamp[0]}:${lamp[1]}`, x: lamp[0], z: lamp[1], radius: 0.34 });
    }
    for (const [index, stall] of STALLS.entries()) {
      objects.push({ name: `прилавок ${index}`, x: stall.x, z: stall.z, radius: 0.9 });
    }
    for (const bench of BENCHES) {
      objects.push({ name: `скамейка ${bench.id}`, x: bench.x, z: bench.z, radius: Math.hypot(1.25, 0.4) });
    }
    for (const canopy of CANOPIES) {
      objects.push({ name: 'навес', x: canopy.x, z: canopy.z, radius: Math.hypot(1.15, 0.65) });
    }
    for (const bed of FLOWER_BEDS) {
      objects.push({ name: 'клумба', x: bed.x, z: bed.z, radius: Math.hypot(1.0, 0.56) });
    }
    for (const pot of POTTED_PLANTS) {
      objects.push({ name: 'горшок', x: pot.x, z: pot.z, radius: 0.4 });
    }
    objects.push({ name: 'колодец', x: WELL_POSITION.x, z: WELL_POSITION.z, radius: WELL_COLLIDER / 2 });
    objects.push({ name: 'доска объявлений', x: NOTICE_BOARD.x, z: NOTICE_BOARD.z, radius: 0.9 });
    objects.push({ name: 'телега', x: CART.x, z: CART.z, radius: 1.2 });
    for (const line of CLOTHESLINES) {
      objects.push({ name: 'бельё', x: line.x, z: line.z, radius: 0.6 });
    }
    for (const corner of PADDOCK_CORNERS) {
      objects.push({ name: 'загон', x: corner.x, z: corner.z, radius: 0.2 });
    }
    for (const pad of PATH_PADS) {
      objects.push({ name: `площадка ${pad.id}`, x: pad.x, z: pad.z, radius: 0.5 });
    }

    for (const item of objects) {
      const rc = roadClearance(item.x, item.z);
      if (item.name.startsWith('площадка')) {
        // Отмостка колодца лежит на площади и не пересекает дороги.
        expect(rc.clearance, item.name).toBeGreaterThan(0.5);
      } else {
        expect(rc.clearance - item.radius, `${item.name} на дороге ${rc.roadId}`).toBeGreaterThan(0.25);
      }
      for (const { def, poly } of buildingPolys) {
        const distance = distanceToPolygon(item.x, item.z, poly);
        if (item.name.startsWith('площадка')) continue;
        expect(distance - item.radius, `${item.name} внутри/у стены ${def.id}`).toBeGreaterThan(0.3);
      }
    }

    for (const fence of GARDEN_FENCES) {
      for (let i = 0; i < fence.corners.length - 1; i += 1) {
        const a = fence.corners[i];
        const b = fence.corners[i + 1];
        for (let t = 0; t <= 1; t += 0.1) {
          const x = a.x + (b.x - a.x) * t;
          const z = a.z + (b.z - a.z) * t;
          const rc = roadClearance(x, z);
          expect(rc.clearance, `забор ${fence.id} на дороге ${rc.roadId}`).toBeGreaterThan(0.5);
        }
      }
    }
  });

  it('задние заборы участков не пересекают дороги; проблемные участки пропускают забор', () => {
    expect([...PLOT_BACK_FENCE_OMIT].sort()).toEqual([
      'p16',
      'p17',
      'p21',
      'p32',
      'p36',
      'p39',
    ]);
    for (const plot of PLOT_DEFS) {
      const backZ = -plot.depth / 2 + 0.7;
      const span = plot.width - 2.4;
      if (PLOT_BACK_FENCE_OMIT.has(plot.id)) {
        // Именно эта линия пересекала бы дорогу — убеждаемся, что пропуск не случайный.
        let min = Number.POSITIVE_INFINITY;
        for (let i = 0; i <= 12; i += 1) {
          const point = plotLocalToWorld(plot, -span / 2 + (span * i) / 12, backZ);
          min = Math.min(min, roadClearance(point.x, point.z).clearance);
        }
        expect(min, `${plot.id} можно вернуть в общие заборы`).toBeLessThan(0.3);
        continue;
      }
      let min = Number.POSITIVE_INFINITY;
      for (let i = 0; i <= 12; i += 1) {
        const point = plotLocalToWorld(plot, -span / 2 + (span * i) / 12, backZ);
        min = Math.min(min, roadClearance(point.x, point.z).clearance);
      }
      expect(min, `задний забор ${plot.id} пересекает дорогу`).toBeGreaterThan(0.3);
    }
  });

  it('забор у мастерской и задний забор p2 не пересекают подъезд и двор', () => {
    // Задний забор p2 (единственный, что остаётся у мастерской) не режет грунтовку.
    const p2 = PLOT_DEFS.find((plot) => plot.id === 'p2')!;
    const backZ = -p2.depth / 2 + 0.7;
    const span = p2.width - 2.4;
    for (let i = 0; i <= 20; i += 1) {
      const point = plotLocalToWorld(p2, -span / 2 + (span * i) / 20, backZ);
      expect(roadClearance(point.x, point.z).clearance, 'забор p2 на дороге').toBeGreaterThan(0.5);
    }
    // Точка старого ошибочного «автозабора» по AABB p2 действительно была на дороге.
    const p2Box = plotAabb(p2);
    const oldFencePoint = { x: p2Box.minX + 2, z: p2Box.minZ - 1.6 };
    expect(roadClearance(oldFencePoint.x, oldFencePoint.z).clearance).toBeLessThan(-0.2);
    // Никита стоит во дворе перед мастерской, вне дороги и построек.
    const nikita = NPCS.find((npc) => npc.id === 'nikita')!;
    expect(roadClearance(nikita.x, nikita.z).clearance).toBeGreaterThan(0.5);
    for (const { def, poly } of buildingPolys) {
      expect(distanceToPolygon(nikita.x, nikita.z, poly), `Никита у ${def.id}`).toBeGreaterThan(2);
    }
  });

  it('сюжетные NPC привязаны к новым входам и стоят вне построек', () => {
    for (const npc of NPCS) {
      const anchor = STORY_NPC_ANCHORS[npc.id as keyof typeof STORY_NPC_ANCHORS];
      expect(anchor, npc.id).toBeDefined();
      expect(npc.x).toBeCloseTo(anchor.x, 5);
      expect(npc.z).toBeCloseTo(anchor.z, 5);
      for (const { def, poly } of buildingPolys) {
        expect(distanceToPolygon(npc.x, npc.z, poly), `${npc.id} в ${def.id}`).toBeGreaterThan(0.8);
      }
      const rc = roadClearance(npc.x, npc.z);
      expect(rc.clearance, `${npc.id} на дороге ${rc.roadId}`).toBeGreaterThan(0.2);
    }
    for (const def of BUILDING_LIST) {
      const door = buildingDoorWorld(def);
      const localDoor = localToWorld(def, def.door.x, def.door.z);
      expect(localDoor.x).toBeCloseTo(door.x, 6);
      const rc = roadClearance(door.x, door.z);
      expect(rc.clearance, `дверь ${def.id} выходит на дорогу`).toBeGreaterThan(0.2);
    }
    expect(AMBIENT_NPCS.map((npc) => npc.id).sort()).toEqual([
      'egor', 'fedor', 'klava', 'liza', 'semyon', 'tikhon',
    ]);
  });

  it('жители на площади обходят колодец, навесы, скамейки, доску и клумбы', () => {
    const rectObstacles: Array<{ name: string; x: number; z: number; halfX: number; halfZ: number; rotation: number }> = [];
    for (const bench of BENCHES) {
      const alongX = Math.abs(Math.sin(bench.rotation)) < 0.5;
      rectObstacles.push({
        name: `скамейка ${bench.id}`,
        x: bench.x,
        z: bench.z,
        halfX: alongX ? 1.25 : 0.4,
        halfZ: alongX ? 0.4 : 1.25,
        rotation: bench.rotation,
      });
    }
    for (const canopy of CANOPIES) {
      rectObstacles.push({ name: 'навес', x: canopy.x, z: canopy.z, halfX: 1.15, halfZ: 0.65, rotation: 0 });
    }
    rectObstacles.push({
      name: 'доска объявлений',
      x: NOTICE_BOARD.x,
      z: NOTICE_BOARD.z,
      halfX: 1.4,
      halfZ: 0.4,
      rotation: NOTICE_BOARD.rotation,
    });
    for (const bed of FLOWER_BEDS) {
      if (Math.abs(bed.x) <= SQUARE.width / 2 && Math.abs(bed.z - SQUARE.z) <= SQUARE.depth / 2) {
        rectObstacles.push({ name: 'клумба', x: bed.x, z: bed.z, halfX: 1.0, halfZ: 0.56, rotation: 0 });
      }
    }
    const circleObstacles: Array<{ name: string; x: number; z: number; radius: number }> = [
      { name: 'колодец', x: WELL_POSITION.x, z: WELL_POSITION.z, radius: 2.0 },
      ...POTTED_PLANTS.map((pot) => ({ name: 'горшок', x: pot.x, z: pot.z, radius: 0.45 })),
    ];

    const sampleRoute = (): Point[] => {
      const points: Point[] = [];
      for (let i = 0; i < SQUARE_RESIDENT_ROUTE.length; i += 1) {
        const a = SQUARE_RESIDENT_ROUTE[i];
        const b = SQUARE_RESIDENT_ROUTE[(i + 1) % SQUARE_RESIDENT_ROUTE.length];
        for (let t = 0; t < 1; t += 0.08) {
          points.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
        }
      }
      return points;
    };
    const routePoints = sampleRoute();
    for (const point of routePoints) {
      const rc = roadClearance(point.x, point.z);
      expect(rc.clearance, `маршрут жителей выходит на дорогу ${rc.roadId}`).toBeGreaterThan(0.4);
      for (const rect of rectObstacles) {
        const dx = point.x - rect.x;
        const dz = point.z - rect.z;
        const cos = Math.cos(rect.rotation);
        const sin = Math.sin(rect.rotation);
        const lx = dx * cos - dz * sin;
        const lz = dx * sin + dz * cos;
        const outsideX = Math.max(0, Math.abs(lx) - rect.halfX);
        const outsideZ = Math.max(0, Math.abs(lz) - rect.halfZ);
        const gap = Math.hypot(outsideX, outsideZ);
        expect(gap, `маршрут жителей задевает ${rect.name}`).toBeGreaterThan(0.35);
      }
      for (const circle of circleObstacles) {
        const gap = Math.hypot(point.x - circle.x, point.z - circle.z) - circle.radius;
        expect(gap, `маршрут жителей задевает ${circle.name}`).toBeGreaterThan(0.35);
      }
    }
  });
});
