/**
 * Единая раскладка общественного центра деревни.
 *
 * Здесь собраны позиции и повороты пяти зданий, их входы и дымовые трубы,
 * площадь и её декор, фонари, тропинки, заборы и рынок. По этим же данным
 * строится 2D-карта сверху (scripts/render-village-map.ts), поэтому карта и
 * 3D-мир не расходятся.
 *
 * Система координат: +X — восток, +Z — юг (к зрителю/въезду), -Z — север.
 * Локальная ось +Z модели здания — фасад; rotation — поворот вокруг Y.
 * При rotation = 0 фасад смотрит на юг (+Z).
 */

export type BuildingId = 'town-hall' | 'workshop' | 'npc-cafe' | 'npc-hotel' | 'clinic';

export interface LocalPoint {
  x: number;
  z: number;
}

export interface BuildingDef {
  id: BuildingId;
  title: string;
  x: number;
  z: number;
  /** Поворот вокруг Y в радианах; 0 — фасад на юг (+Z). */
  rotation: number;
  /** Габариты корпуса в локальных осях: width по X, depth по Z. */
  width: number;
  depth: number;
  /** Вход в локальных координатах: x вдоль стены, z — плоскость стены. */
  door: LocalPoint;
  /** Дымовая труба: локальные x/z и высота над основанием здания. */
  chimney: { x: number; y: number; z: number };
  /** Зона выравнивания рельефа в heightfield. */
  site: { width: number; depth: number; blend: number; squareLevel?: boolean };
  /** Цвет корпуса на 2D-карте. */
  tone: string;
}

export const BUILDINGS: Record<BuildingId, BuildingDef> = {
  'town-hall': {
    id: 'town-hall',
    title: 'Ратуша',
    x: 0,
    z: -86,
    rotation: 0,
    width: 21,
    depth: 9,
    door: { x: 0, z: 4.15 },
    chimney: { x: -6.2, y: 9.5, z: -1.4 },
    site: { width: 26, depth: 15, blend: 4.5, squareLevel: true },
    tone: '#f2dfb1',
  },
  workshop: {
    id: 'workshop',
    title: 'Мастерская',
    x: -58,
    z: -84,
    rotation: 0,
    width: 11,
    depth: 6.6,
    door: { x: -1.5, z: 3.35 },
    chimney: { x: 3.5, y: 7.1, z: -1.4 },
    site: { width: 16, depth: 12, blend: 4.5 },
    tone: '#caa06a',
  },
  'npc-cafe': {
    id: 'npc-cafe',
    title: 'Кафе «Ключ»',
    x: 47,
    z: -5.5,
    rotation: -Math.PI / 4,
    width: 10,
    depth: 6,
    door: { x: 0, z: 3.05 },
    chimney: { x: 3.5, y: 7.1, z: -1.4 },
    site: { width: 14, depth: 13, blend: 4.5 },
    tone: '#e7c38a',
  },
  'npc-hotel': {
    id: 'npc-hotel',
    title: 'Отель «Тихий»',
    x: 11.4,
    z: -29.2,
    // Развёрнут фасадом на север, к площади.
    rotation: Math.PI,
    width: 13,
    depth: 8,
    door: { x: 0, z: 4.15 },
    chimney: { x: 3.6, y: 10.45, z: -1.2 },
    site: { width: 15, depth: 12, blend: 4.5 },
    tone: '#9fc3cf',
  },
  clinic: {
    id: 'clinic',
    title: 'Клиника',
    x: 27.8,
    z: -58.5,
    // Фасад смотрит на запад — к площади и главной дороге.
    rotation: -Math.PI / 2,
    width: 9,
    depth: 6,
    door: { x: 0, z: 3.05 },
    chimney: { x: 2.0, y: 7.15, z: -1.0 },
    site: { width: 11, depth: 13, blend: 4.5 },
    tone: '#b9dfd9',
  },
};

export const BUILDING_LIST: BuildingDef[] = [
  BUILDINGS['town-hall'],
  BUILDINGS.workshop,
  BUILDINGS['npc-cafe'],
  BUILDINGS['npc-hotel'],
  BUILDINGS.clinic,
];

export const TOWN_HALL_POSITION = { x: BUILDINGS['town-hall'].x, z: BUILDINGS['town-hall'].z };
export const WORKSHOP_POSITION = { x: BUILDINGS.workshop.x, z: BUILDINGS.workshop.z };
export const NPC_CAFE_POSITION = { x: BUILDINGS['npc-cafe'].x, z: BUILDINGS['npc-cafe'].z };
export const NPC_HOTEL_POSITION = { x: BUILDINGS['npc-hotel'].x, z: BUILDINGS['npc-hotel'].z };
export const CLINIC_POSITION = { x: BUILDINGS.clinic.x, z: BUILDINGS.clinic.z };

export function localToWorld(
  origin: { x: number; z: number; rotation: number },
  localX: number,
  localZ: number,
): { x: number; z: number } {
  const cos = Math.cos(origin.rotation);
  const sin = Math.sin(origin.rotation);
  return {
    x: origin.x + localX * cos + localZ * sin,
    z: origin.z - localX * sin + localZ * cos,
  };
}

export function worldToLocal(
  origin: { x: number; z: number; rotation: number },
  worldX: number,
  worldZ: number,
): { x: number; z: number } {
  const cos = Math.cos(origin.rotation);
  const sin = Math.sin(origin.rotation);
  const dx = worldX - origin.x;
  const dz = worldZ - origin.z;
  return {
    x: dx * cos - dz * sin,
    z: dx * sin + dz * cos,
  };
}

/** Проекция точки здания в мировые координаты. */
export function buildingWorldPoint(
  def: BuildingDef,
  localX: number,
  localZ: number,
): { x: number; z: number } {
  return localToWorld(def, localX, localZ);
}

/** Точка входа здания в мировых координатах. */
export function buildingDoorWorld(def: BuildingDef): { x: number; z: number } {
  return localToWorld(def, def.door.x, def.door.z);
}

/** Верх дымовой трубы в мировых координатах (x/z). */
export function buildingChimneyWorld(def: BuildingDef): { x: number; z: number } {
  return localToWorld(def, def.chimney.x, def.chimney.z);
}

/** Описанный вокруг повёрнутого корпуса AABB в мировых осях. */
export function buildingFootprint(def: BuildingDef): {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  width: number;
  depth: number;
} {
  const cos = Math.abs(Math.cos(def.rotation));
  const sin = Math.abs(Math.sin(def.rotation));
  const halfX = (def.width / 2) * cos + (def.depth / 2) * sin;
  const halfZ = (def.width / 2) * sin + (def.depth / 2) * cos;
  return {
    minX: def.x - halfX,
    maxX: def.x + halfX,
    minZ: def.z - halfZ,
    maxZ: def.z + halfZ,
    width: halfX * 2,
    depth: halfZ * 2,
  };
}

/** Колодец на площади и каменная отмостка вокруг него. */
export const WELL_POSITION = { x: -5.6, z: -60.8 };
export const WELL_APRON_RADIUS = 3.4;
export const WELL_COLLIDER = 3.6;

export const NOTICE_BOARD = { x: 8.6, z: -72.0, rotation: 0.22 };

export interface BenchDef {
  id: string;
  x: number;
  z: number;
  rotation: number;
}

/** Скамейки; вокруг них стоят жители и отдыхает кот. */
export const BENCHES: BenchDef[] = [
  { id: 'south-west', x: -15.8, z: -50.8, rotation: 0 },
  { id: 'north-west', x: -12.2, z: -68.2, rotation: Math.PI },
  { id: 'south-east', x: 7.2, z: -51.8, rotation: -Math.PI / 2 },
  { id: 'east', x: 7.4, z: -61.8, rotation: -Math.PI / 2 },
];

/** Маршрут жителей по площади: обходит колодец, навесы, скамейки, доску и клумбы. */
export const SQUARE_RESIDENT_ROUTE: Array<{ x: number; z: number }> = [
  { x: -16.2, z: -48.6 },
  { x: -9.8, z: -51.8 },
  { x: -8.0, z: -55.6 },
  { x: -10.2, z: -62.2 },
  { x: -9.2, z: -67.8 },
  { x: -2.0, z: -70.4 },
  { x: 4.8, z: -69.2 },
  { x: 8.6, z: -65.4 },
  { x: 10.0, z: -59.8 },
  { x: 9.4, z: -54.4 },
  { x: 9.0, z: -48.2 },
  { x: 4.6, z: -47.8 },
  { x: -2.6, z: -46.9 },
  { x: -10.2, z: -46.8 },
];

export interface CanopyDef {
  x: number;
  z: number;
  colorA: number;
  colorB: number;
}

/** Ярмарочные навесы на площади. */
export const CANOPIES: CanopyDef[] = [
  { x: -13.8, z: -62.2, colorA: 0xc06b4d, colorB: 0xe8c987 },
  { x: 4.8, z: -57.0, colorA: 0x3f7f8c, colorB: 0xf3e4bd },
];

export const FLOWER_BEDS: Array<{ x: number; z: number }> = [
  { x: -17.6, z: -45.6 },
  { x: 3.6, z: -44.2 },
  { x: -6.6, z: -74.3 },
  { x: 7.0, z: -37.0 },
  { x: 15.0, z: -36.8 },
  { x: 25.4, z: -52.5 },
];

export const POTTED_PLANTS: Array<{ x: number; z: number }> = [
  { x: -5.9, z: -79.9 },
  { x: 5.9, z: -79.9 },
];

export const CART = { x: 50.8, z: 4.0, rotation: 0.35 };

export interface StallDef {
  x: number;
  z: number;
  rotation: number;
}

/** Рыночные прилавки перед кафе: по сторонам дорожки к входу. */
export const STALLS: StallDef[] = [
  { x: 40.46, z: -3.48, rotation: -Math.PI / 4 },
  { x: 45.13, z: 1.18, rotation: -Math.PI / 4 },
  { x: 47.67, z: 2.6, rotation: -Math.PI / 4 },
];

export interface ClothesLineDef {
  x: number;
  z: number;
  rotation: number;
  length: number;
}

export const CLOTHESLINES: ClothesLineDef[] = [
  { x: -27.5, z: -75.0, rotation: 0.35, length: 4.0 },
  { x: 25.0, z: -72.8, rotation: -0.3, length: 4.0 },
  { x: -68.6, z: -84.4, rotation: 0.5, length: 3.4 },
];

/** Загон для овец на лугу у озера. */
export const PADDOCK_CORNERS: Array<{ x: number; z: number }> = [
  { x: -102, z: 38 },
  { x: -82, z: 38 },
  { x: -82, z: 58 },
  { x: -102, z: 58 },
];

/** Уличные фонари: площадь, входы зданий, рынок, мост и причал. */
export const LAMP_POSITIONS: Array<[number, number]> = [
  [-20.6, -74.8],
  [-18.8, -46.2],
  [-18.8, -55.5],
  [-11.8, -79.0],
  [9.8, -78.7],
  [8.3, -39.6],
  [14.2, -39.6],
  [23.7, -64.0],
  [-51.4, -80.3],
  [43.2, 3.4],
  [30, 22],
  [74, 22],
  [-32, 92],
];

export type PathKind = 'stone' | 'gravel';

export interface PathDef {
  id: string;
  width: number;
  kind: PathKind;
  points: Array<[number, number]>;
}

/** Тропинки от площади и дорог к входам зданий. */
export const PATHS: PathDef[] = [
  {
    id: 'hotel-approach',
    width: 2.8,
    kind: 'stone',
    points: [
      [11.4, -38.9],
      [11.4, -35.0],
    ],
  },
  {
    id: 'clinic-entry',
    width: 2.2,
    kind: 'stone',
    points: [
      [22.4, -58.5],
      [24.6, -58.5],
    ],
  },
  {
    id: 'cafe-entry',
    width: 2.2,
    kind: 'stone',
    points: [
      [44.84, -3.34],
      [39.92, 1.58],
    ],
  },
  {
    id: 'town-hall-rear',
    width: 2.0,
    kind: 'gravel',
    points: [
      [0, -91.1],
      [0.3, -94.2],
      [4.5, -96.0],
      [9.5, -96.2],
      [13.7, -95.5],
    ],
  },
  {
    id: 'workshop-yard',
    width: 2.6,
    kind: 'gravel',
    points: [
      [-59.5, -76.8],
      [-59.5, -80.3],
    ],
  },
];

export interface PathPadDef {
  id: string;
  x: number;
  z: number;
  radius: number;
  kind: PathKind;
}

/** Круглые площадки: отмостка колодца. */
export const PATH_PADS: PathPadDef[] = [
  { id: 'well-apron', x: WELL_POSITION.x, z: WELL_POSITION.z, radius: WELL_APRON_RADIUS, kind: 'stone' },
];

export interface GarlandDef {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  height: number;
}

export const GARLANDS: GarlandDef[] = [
  { x1: -10, z1: -81.2, x2: 10, z2: -81.2, height: 3.6 },
  { x1: 8.3, z1: -39.6, x2: 14.2, z2: -39.6, height: 3.4 },
];

export interface GardenFenceDef {
  id: string;
  corners: Array<{ x: number; z: number }>;
}

/** Небольшие декоративные заборчики (без пересечений с дорожками). */
export const GARDEN_FENCES: GardenFenceDef[] = [
  {
    id: 'clinic-garden',
    corners: [
      { x: 24.7, z: -51.25 },
      { x: 27.0, z: -51.25 },
      { x: 27.0, z: -53.15 },
    ],
  },
];

/**
 * У этих участков линия заднего забора пересекает дорогу (холмовая петля,
 * черновая тропа или главная дорога). Задний забор для них не строим —
 * кусты и колышки остаются, а заборы больше нигде не режут полотно.
 */
export const PLOT_BACK_FENCE_OMIT: ReadonlySet<string> = new Set([
  'p16',
  'p17',
  'p21',
  'p32',
  'p36',
  'p39',
]);

/** Опорные точки сюжетных NPC, привязанные к новым входам. */
export const STORY_NPC_ANCHORS = {
  nikita: { ...buildingWorldPoint(BUILDINGS.workshop, 4.2, 9.6), yaw: 0.55 },
  marina: { x: 8.0, z: -80.0, yaw: Math.PI },
  cafe_clerk: { ...buildingWorldPoint(BUILDINGS['npc-cafe'], 1.55, 4.8), yaw: -Math.PI / 4 },
  hotel_clerk: { ...buildingWorldPoint(BUILDINGS['npc-hotel'], -3.3, 6.2), yaw: 0.35 },
  promoter_chief: { x: 5.6, z: -70.5, yaw: -2.2 },
} as const;
