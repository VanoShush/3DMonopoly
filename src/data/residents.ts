import { AMBIENT_NPCS } from './ambientNpcs';
import { SQUARE_RESIDENT_ROUTE, localToWorld } from './villageLayout';
import type { BoardId, DistrictId } from './types';

export interface Point2 {
  x: number;
  z: number;
}

export interface ResidentLook {
  build: 'slim' | 'stout' | 'tall';
  shirt: number;
  pants: number;
  hair: number;
  skin: number;
  hat: 'straw' | 'kerchief' | 'cap' | 'none';
  hatColor: number;
  skirt: boolean;
  apron: number | null;
}

export interface ResidentDef {
  id: string;
  name: string;
  district: DistrictId;
  look: ResidentLook;
  home: Point2;
  wander: Point2[];
  speed: number;
}

export interface DistrictHouse {
  x: number;
  z: number;
  yaw: number;
  variant: number;
}

export interface DistrictDef {
  id: DistrictId;
  name: string;
  boardId: BoardId;
  /** Полилинии прогулок для расчёта оживлённости (Task 2). */
  routes: Array<Array<[number, number]>>;
  /** Точки локальной прогулки жителей (x,z). */
  wander: Point2[];
  residentIds: string[];
  houses: DistrictHouse[];
  boardApproach: Point2;
}

export interface InviteNpc {
  id: string;
  name: string;
  kind: 'named' | 'resident';
  district: DistrictId | null;
  x?: number;
  z?: number;
}

export const DISTRICTS: DistrictId[] = ['square', 'west', 'river'];

export const DISTRICTS_META: Record<DistrictId, { name: string; boardId: BoardId }> = {
  square: { name: 'Площадь', boardId: 'square' },
  west: { name: 'Западная улица', boardId: 'west' },
  river: { name: 'Речная улица', boardId: 'river' },
};

export const DISTRICT_NAMES: Record<DistrictId, string[]> = {
  square: ['Аня', 'Даша', 'Иван', 'Марья', 'Сергей', 'Николай', 'Настя', 'Трофим', 'Глаша', 'Макар', 'Нюра'],
  west: ['Митя', 'Люба', 'Кузьма', 'Таня', 'Фома', 'Вера', 'Степан', 'Зина'],
  river: ['Матвей', 'Полина', 'Родион', 'Ксюша', 'Савелий', 'Нина', 'Гриша', 'Алёна'],
};

export const RESIDENT_NAMES: string[] = DISTRICTS.flatMap((district) => DISTRICT_NAMES[district]);

const SQUARE_ROUTE_POINTS: Array<[number, number]> = SQUARE_RESIDENT_ROUTE.map((point) => [point.x, point.z]);
const SQUARE_MAIN_POINTS: Array<[number, number]> = [
  [15.8, -90], [16.8, -82], [16.8, -74], [16.8, -68], [18, -60], [20.3, -48], [23.4, -34], [29, -18],
];
const WEST_ROUTE_POINTS: Array<[number, number]> = [
  [-17, -72], [-20.5, -66], [-23, -58], [-24, -46], [-23, -34], [-22, -22], [-20, -8], [-18, 6],
  [-17, 20], [-15, 34], [-13, 46], [-10, 58], [-8, 70],
];
const RIVER_ROUTE_POINTS: Array<[number, number]> = [
  [104, 22], [106, 10], [108, -8], [108, -26], [110, -44], [112, -62], [112, -82], [113, -102], [113, -120],
];

const toPoints = (route: Array<[number, number]>): Point2[] => route.map(([x, z]) => ({ x, z }));

export const DISTRICT_DEFS: Record<DistrictId, DistrictDef> = {
  square: {
    id: 'square',
    name: 'Площадь',
    boardId: 'square',
    routes: [SQUARE_ROUTE_POINTS, SQUARE_MAIN_POINTS],
    wander: toPoints(SQUARE_ROUTE_POINTS),
    residentIds: [],
    houses: [
      { x: 26, z: -94, yaw: -1.2, variant: 0 },
      { x: 26, z: -84, yaw: -1.45, variant: 1 },
      { x: 40, z: -18, yaw: -1.57, variant: 2 },
    ],
    boardApproach: { x: 9.2, z: -70.8 },
  },
  west: {
    id: 'west',
    name: 'Западная улица',
    boardId: 'west',
    routes: [WEST_ROUTE_POINTS],
    wander: toPoints(WEST_ROUTE_POINTS),
    residentIds: [],
    houses: [
      { x: -11.7, z: -15.31, yaw: -1.43, variant: 0 },
      { x: -24.44, z: 33.31, yaw: 1.71, variant: 1 },
    ],
    boardApproach: { x: -21.13, z: -64 },
  },
  river: {
    id: 'river',
    name: 'Речная улица',
    boardId: 'river',
    routes: [RIVER_ROUTE_POINTS],
    wander: toPoints(RIVER_ROUTE_POINTS),
    residentIds: [],
    houses: [
      { x: 117.1, z: 11.85, yaw: -1.17, variant: 0 },
      { x: 116.3, z: 1.02, yaw: -1.68, variant: 1 },
      { x: 117.25, z: -10, yaw: -1.57, variant: 2 },
    ],
    boardApproach: { x: 105, z: 16 },
  },
};

const SHIRTS = [0xef7d6a, 0x7d9a5b, 0xd9a05b, 0x4f7fa8, 0x9b7fe0, 0x5f8469, 0x2fa7a0, 0x8a6a4a, 0xd9c08c, 0xa86b42, 0x355b63, 0xc98b5e];
const PANTS = [0x5e4a3c, 0x3b4250, 0x4a5a66, 0x6e452c, 0x454b58, 0x4e3b2b];
const HAIRS = [0x6b4028, 0x8a5a3a, 0x3a2a20, 0x9a8f7a, 0x4b3626, 0x9e5a2a];
const SKINS = [0xf0bd92, 0xe9b58c, 0xf2c9a0, 0xe3b185, 0xdfae82, 0xddab7c];
const HATS: ResidentLook['hat'][] = ['straw', 'kerchief', 'cap', 'none'];
const BUILDS: ResidentLook['build'][] = ['slim', 'stout', 'tall'];

function lookFor(index: number): ResidentLook {
  return {
    build: BUILDS[index % BUILDS.length],
    shirt: SHIRTS[index % SHIRTS.length],
    pants: PANTS[(index * 3) % PANTS.length],
    hair: HAIRS[(index * 5) % HAIRS.length],
    skin: SKINS[(index * 7) % SKINS.length],
    hat: HATS[index % HATS.length],
    hatColor: SHIRTS[(index * 5 + 3) % SHIRTS.length],
    skirt: index % 2 === 0,
    apron: index % 4 === 0 ? 0xf4efe2 : null,
  };
}

export const RESIDENTS: ResidentDef[] = [];
{
  let index = 0;
  for (const district of DISTRICTS) {
    const def = DISTRICT_DEFS[district];
    for (const name of DISTRICT_NAMES[district]) {
      const house = def.houses[index % def.houses.length];
      // Точка перед фасадом домика (локальная +Z) с учётом поворота yaw.
      const home = localToWorld(
        { x: house.x, z: house.z, rotation: house.yaw },
        ((index % 3) - 1) * 1.6,
        3.4 + (index % 2) * 0.7,
      );
      RESIDENTS.push({
        id: `res-${index}`,
        name,
        district,
        look: lookFor(index),
        home,
        wander: def.wander.map((point) => ({ ...point })),
        speed: 1.05 + ((index * 7) % 5) * 0.09,
      });
      def.residentIds.push(`res-${index}`);
      index += 1;
    }
  }
}

export function residentsOfDistrict(district: DistrictId): ResidentDef[] {
  return RESIDENTS.filter((resident) => resident.district === district);
}

export const INVITE_NPCS: InviteNpc[] = [
  ...AMBIENT_NPCS.map((npc) => ({
    id: npc.id,
    name: npc.name,
    kind: 'named' as const,
    district: null,
    x: npc.x,
    z: npc.z,
  })),
  ...RESIDENTS.map((resident) => ({
    id: resident.id,
    name: resident.name,
    kind: 'resident' as const,
    district: resident.district,
  })),
];

const INVITE_BY_ID = new Map(INVITE_NPCS.map((npc) => [npc.id, npc]));

export function inviteNpcById(id: string): InviteNpc | undefined {
  return INVITE_BY_ID.get(id);
}
