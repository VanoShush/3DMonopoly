import { describe, expect, it } from 'vitest';
import { BOARD_DEFS, BOARD_LIST } from '../src/data/boards';
import { NPCS } from '../src/data/npcs';
import { PLOT_DEFS, SQUARE, plotCorners } from '../src/data/plots';
import { DISTRICT_DEFS, DISTRICTS, RESIDENTS } from '../src/data/residents';
import type { DistrictId } from '../src/data/types';
import { NOTICE_BOARD, STORY_NPC_ANCHORS } from '../src/data/villageLayout';
import { WATER_LEVEL, WORLD_BOUNDS } from '../src/data/world';
import { isDeepWaterAt, terrainHeightAt } from '../src/game/world/heightfield';
import { routeBetween } from '../src/systems/walkGraph';
import {
  DISTRICT_ROAD_ID,
  boardFootprint,
  buildingPolys,
  districtRouteDistance,
  distanceToPolygon,
  footprintBuildingGap,
  footprintDecorGap,
  footprintInDryBounds,
  footprintNpcGap,
  footprintPathGap,
  footprintPlotGap,
  footprintRoadClearance,
  houseFootprint,
  nearestNodeDistance,
  pointBuildingGap,
  pointInPlotAabb,
  pointInPolygon,
  pointNpcGap,
  polygonDistance,
  roadClearance,
  walkGraph,
} from './layoutHelpers';

const DISTRICT_OF_BOARD: Record<string, DistrictId> = {
  square: 'square',
  west: 'west',
  river: 'river',
};

const ALL_HOUSES = DISTRICTS.flatMap((district) =>
  DISTRICT_DEFS[district].houses.map((house) => ({
    district,
    house,
    poly: houseFootprint(house),
  })),
);

describe('раскладка 1.2: доски, домики, Гоша', () => {
  it('доска на площади совпадает с существующей доской объявлений', () => {
    expect(BOARD_DEFS.square.x).toBe(NOTICE_BOARD.x);
    expect(BOARD_DEFS.square.z).toBe(NOTICE_BOARD.z);
    expect(BOARD_DEFS.square.yaw).toBeCloseTo(NOTICE_BOARD.rotation, 6);
  });

  it('доски стоят у дорог своих районов, вне участков, зданий и декора', () => {
    for (const board of BOARD_LIST) {
      const label = `доска ${board.id}`;
      const district = DISTRICT_OF_BOARD[board.id];
      const poly = boardFootprint(board);
      expect(footprintInDryBounds(poly), `${label}: границы/вода`).toBe(true);
      expect(roadClearance(board.x, board.z).clearance, `${label}: не на полотне`).toBeGreaterThan(0.6);
      expect(footprintRoadClearance(poly), `${label}: пятно не на дороге`).toBeGreaterThan(0.6);
      const ownRoad = DISTRICT_ROAD_ID[district];
      if (ownRoad) {
        expect(roadClearance(board.x, board.z).roadId, `${label}: своя улица`).toBe(ownRoad);
      }
      expect(
        districtRouteDistance(board.x, board.z, district),
        `${label}: далеко от маршрута района`,
      ).toBeLessThan(18);
      expect(
        nearestNodeDistance(board.x, board.z),
        `${label}: далеко от узла графа дорог`,
      ).toBeLessThanOrEqual(15);
      expect(footprintPlotGap(poly, 1.2), `${label}: участки`).toBeGreaterThan(0);
      expect(footprintBuildingGap(poly), `${label}: здания`).toBeGreaterThan(1.5);
      expect(pointNpcGap(board.x, board.z), `${label}: NPC`).toBeGreaterThan(2.2);
      expect(footprintNpcGap(poly), `${label}: NPC вплотную к доске`).toBeGreaterThan(1.2);
      expect(footprintDecorGap(poly), `${label}: декор`).toBeGreaterThan(1.2);
      expect(footprintPathGap(poly), `${label}: тропинки`).toBeGreaterThan(1.2);
      for (const other of BOARD_LIST) {
        if (other.id === board.id) continue;
        expect(
          polygonDistance(poly, boardFootprint(other)),
          `${label}: другая доска ${other.id}`,
        ).toBeGreaterThan(3);
      }
      for (const { district: houseDistrict, house, poly: housePoly } of ALL_HOUSES) {
        expect(
          polygonDistance(poly, housePoly),
          `${label}: домик ${houseDistrict} (${house.x}, ${house.z})`,
        ).toBeGreaterThan(3);
      }
    }
  });

  it('домики районов не пересекают участки, дороги, тропы, здания и декор', () => {
    for (const district of DISTRICTS) {
      const def = DISTRICT_DEFS[district];
      expect(def.houses.length, `${district}: число домиков`).toBeGreaterThanOrEqual(2);
      expect(def.houses.length, `${district}: число домиков`).toBeLessThanOrEqual(3);
      for (const house of def.houses) {
        const label = `домик ${district} (${house.x}, ${house.z})`;
        const poly = houseFootprint(house);
        expect(footprintInDryBounds(poly), `${label}: границы/вода`).toBe(true);
        expect(footprintRoadClearance(poly), `${label}: дороги`).toBeGreaterThan(1.0);
        expect(footprintPlotGap(poly, 1.5), `${label}: участки`).toBeGreaterThan(0);
        expect(footprintBuildingGap(poly), `${label}: здания`).toBeGreaterThan(2);
        expect(footprintPathGap(poly), `${label}: тропинки`).toBeGreaterThan(1.2);
        expect(footprintDecorGap(poly), `${label}: декор`).toBeGreaterThan(1.8);
        expect(footprintNpcGap(poly), `${label}: NPC`).toBeGreaterThan(2.2);
        const routeDistance = districtRouteDistance(house.x, house.z, district);
        expect(routeDistance, `${label}: близко к маршруту`).toBeGreaterThan(4);
        expect(routeDistance, `${label}: далеко от маршрута`).toBeLessThan(25);
        expect(
          nearestNodeDistance(house.x, house.z),
          `${label}: далеко от узла графа дорог`,
        ).toBeLessThanOrEqual(15);
        for (const board of BOARD_LIST) {
          expect(
            polygonDistance(poly, boardFootprint(board)),
            `${label}: доска ${board.id}`,
          ).toBeGreaterThan(1.8);
        }
        for (const other of ALL_HOUSES) {
          if (other.house === house) continue;
          expect(
            polygonDistance(poly, other.poly),
            `${label}: другой домик ${other.district} (${other.house.x}, ${other.house.z})`,
          ).toBeGreaterThan(1.8);
          if (other.district === district) {
            expect(
              Math.hypot(other.house.x - house.x, other.house.z - house.z),
              `${label}: скученность домиков`,
            ).toBeGreaterThan(8);
          }
        }
      }
    }
  });

  it('дома жителей (RESIDENTS.home) стоят на земле вне дорог и построек', () => {
    for (const resident of RESIDENTS) {
      const label = `житель ${resident.id} (${resident.name})`;
      const home = resident.home;
      expect(home.x, `${label}: границы мира`).toBeGreaterThan(WORLD_BOUNDS.minX);
      expect(home.x, `${label}: границы мира`).toBeLessThan(WORLD_BOUNDS.maxX);
      expect(home.z, `${label}: границы мира`).toBeGreaterThan(WORLD_BOUNDS.minZ);
      expect(home.z, `${label}: границы мира`).toBeLessThan(WORLD_BOUNDS.maxZ);
      expect(isDeepWaterAt(home.x, home.z), `${label}: глубоко в воде`).toBe(false);
      expect(terrainHeightAt(home.x, home.z), `${label}: в воде`).toBeGreaterThan(WATER_LEVEL + 0.2);
      expect(roadClearance(home.x, home.z).clearance, `${label}: на дороге`).toBeGreaterThan(0.3);
      expect(pointBuildingGap(home.x, home.z), `${label}: у здания`).toBeGreaterThan(1.0);
      for (const plot of PLOT_DEFS) {
        expect(
          pointInPolygon(home.x, home.z, plotCorners(plot)),
          `${label}: внутри участка ${plot.id}`,
        ).toBe(false);
      }
      for (const { district, house, poly } of ALL_HOUSES) {
        expect(
          pointInPolygon(home.x, home.z, poly),
          `${label}: внутри домика ${district} (${house.x}, ${house.z})`,
        ).toBe(false);
      }
      const ownDistrictHouses = ALL_HOUSES.filter((item) => item.district === resident.district);
      const nearestHouseGap = Math.min(
        ...ownDistrictHouses.map((item) => distanceToPolygon(home.x, home.z, item.poly)),
      );
      expect(nearestHouseGap, `${label}: далеко от домиков своего района`).toBeLessThanOrEqual(5);
    }
  });

  it('Гоша стоит на площади вне построек, дорог, участков и не впритык к другим NPC', () => {
    const gosha = NPCS.find((npc) => npc.id === 'promoter_chief');
    expect(gosha).toBeDefined();
    if (!gosha) return;
    const anchor = (STORY_NPC_ANCHORS as Record<string, { x: number; z: number }>).promoter_chief;
    expect(anchor).toBeDefined();
    expect(gosha.x).toBeCloseTo(anchor.x, 5);
    expect(gosha.z).toBeCloseTo(anchor.z, 5);
    expect(Math.abs(gosha.x - SQUARE.x), 'Гоша вне площади по X').toBeLessThan(SQUARE.width / 2);
    expect(Math.abs(gosha.z - SQUARE.z), 'Гоша вне площади по Z').toBeLessThan(SQUARE.depth / 2);
    expect(isDeepWaterAt(gosha.x, gosha.z)).toBe(false);
    expect(terrainHeightAt(gosha.x, gosha.z)).toBeGreaterThan(WATER_LEVEL + 0.2);
    expect(roadClearance(gosha.x, gosha.z).clearance, 'Гоша на дороге').toBeGreaterThan(0.2);
    for (const { def, poly } of buildingPolys) {
      expect(
        distanceToPolygon(gosha.x, gosha.z, poly),
        `Гоша у здания ${def.id}`,
      ).toBeGreaterThan(0.8);
    }
    expect(pointNpcGap(gosha.x, gosha.z, 'promoter_chief'), 'Гоша впритык к NPC').toBeGreaterThan(2.2);
    expect(pointInPlotAabb(gosha.x, gosha.z, 0.3), 'Гоша на участке').toBe(false);
    const board = BOARD_DEFS.square;
    expect(
      Math.hypot(gosha.x - board.x, gosha.z - board.z),
      'Гоша впритык к доске на площади',
    ).toBeGreaterThan(2.0);
  });

  it('на доске площади висит только одна интерактивная доска, остальные — новые объекты', () => {
    expect(BOARD_LIST.map((board) => board.id)).toEqual(['square', 'west', 'river']);
    const west = BOARD_DEFS.west;
    const river = BOARD_DEFS.river;
    for (const board of [west, river]) {
      expect(
        Math.hypot(board.x - NOTICE_BOARD.x, board.z - NOTICE_BOARD.z),
        `${board.id} совпадает с доской площади`,
      ).toBeGreaterThan(3);
    }
    expect(
      Math.hypot(west.x - river.x, west.z - river.z),
      'западная и речная доски совпадают',
    ).toBeGreaterThan(3);
    const centers = [
      ...BOARD_LIST.map((board) => ({ name: `доска ${board.id}`, x: board.x, z: board.z })),
      ...ALL_HOUSES.map(({ district, house }) => ({
        name: `домик ${district} (${house.x}, ${house.z})`,
        x: house.x,
        z: house.z,
      })),
    ];
    for (let i = 0; i < centers.length; i += 1) {
      for (let j = i + 1; j < centers.length; j += 1) {
        expect(
          Math.hypot(centers[i].x - centers[j].x, centers[i].z - centers[j].z),
          `${centers[i].name} и ${centers[j].name} слишком близко`,
        ).toBeGreaterThan(3);
      }
    }
  });

  it('точки подхода к доскам лежат на земле рядом с доской и связаны с дорогой', () => {
    for (const district of DISTRICTS) {
      const def = DISTRICT_DEFS[district];
      const board = BOARD_DEFS[def.boardId];
      const approach = def.boardApproach;
      const label = `подход к доске ${board.id}`;
      expect(Number.isFinite(approach.x) && Number.isFinite(approach.z), label).toBe(true);
      expect(approach.x, `${label}: границы`).toBeGreaterThan(WORLD_BOUNDS.minX);
      expect(approach.x, `${label}: границы`).toBeLessThan(WORLD_BOUNDS.maxX);
      expect(approach.z, `${label}: границы`).toBeGreaterThan(WORLD_BOUNDS.minZ);
      expect(approach.z, `${label}: границы`).toBeLessThan(WORLD_BOUNDS.maxZ);
      expect(isDeepWaterAt(approach.x, approach.z), `${label}: вода`).toBe(false);
      expect(terrainHeightAt(approach.x, approach.z), `${label}: вода`).toBeGreaterThan(
        WATER_LEVEL + 0.2,
      );
      expect(pointBuildingGap(approach.x, approach.z), `${label}: здание`).toBeGreaterThan(0.8);
      expect(pointInPlotAabb(approach.x, approach.z, 0.3), `${label}: участок`).toBe(false);
      const gap = Math.hypot(approach.x - board.x, approach.z - board.z);
      expect(gap, `${label}: далеко от доски`).toBeLessThan(12);
      expect(gap, `${label}: слишком близко к доске`).toBeGreaterThan(1.0);
      const roadId = DISTRICT_ROAD_ID[district];
      if (roadId) {
        expect(
          roadClearance(approach.x, approach.z).roadId,
          `${label}: не на своей улице`,
        ).toBe(roadId);
        expect(
          roadClearance(approach.x, approach.z).clearance,
          `${label}: не на полотне улицы`,
        ).toBeLessThanOrEqual(0.5);
      } else {
        expect(Math.abs(approach.x - SQUARE.x), `${label}: вне площади`).toBeLessThan(SQUARE.width / 2);
        expect(Math.abs(approach.z - SQUARE.z), `${label}: вне площади`).toBeLessThan(SQUARE.depth / 2);
      }
      const route = routeBetween(walkGraph, approach, { x: board.x, z: board.z });
      expect(route.length, `${label}: нет маршрута`).toBeGreaterThanOrEqual(2);
      expect(route[0].x, `${label}: маршрут не из точки подхода`).toBeCloseTo(approach.x, 5);
      expect(route[0].z, `${label}: маршрут не из точки подхода`).toBeCloseTo(approach.z, 5);
      const last = route[route.length - 1];
      expect(last.x).toBeCloseTo(board.x, 5);
      expect(last.z).toBeCloseTo(board.z, 5);
      const straight = Math.hypot(board.x - approach.x, board.z - approach.z);
      const routeLength = route.slice(1).reduce((sum, point, index) => {
        const prev = route[index];
        return sum + Math.hypot(point.x - prev.x, point.z - prev.z);
      }, 0);
      expect(routeLength, `${label}: маршрут короче прямой`).toBeGreaterThanOrEqual(straight - 0.01);
      for (const node of route.slice(1, -1)) {
        expect(
          nearestNodeDistance(node.x, node.z),
          `${label}: промежуточная точка не на графе дорог`,
        ).toBeLessThanOrEqual(0.05);
      }
      expect(
        route.some((point) => nearestNodeDistance(point.x, point.z) <= 0.05),
        `${label}: маршрут не проходит через узел графа дорог`,
      ).toBe(true);
    }
  });
});
