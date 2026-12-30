export interface RoadDef {
  id: string;
  kind: 'road' | 'lane' | 'dirt';
  width: number;
  points: Array<[number, number]>;
}

export interface PlatformDef {
  id: string;
  kind: 'stone' | 'crate' | 'boulder' | 'hay' | 'dock';
  x: number;
  z: number;
  width: number;
  depth: number;
  /** Высота над террейном. */
  offset?: number;
  /** Абсолютная высота площадки (для причала над водой). */
  top?: number;
}

export interface MountainPeak {
  x: number;
  z: number;
  radius: number;
  height: number;
  snow: boolean;
}

export const WORLD_BOUNDS = {
  minX: -122,
  maxX: 122,
  minZ: -142,
  maxZ: 108,
};

export const WATER_LEVEL = -1.6;

/** Насколько глубоко можно зайти в воду пешком, прежде чем она станет непроходимой. */
export const WADE_DEPTH = 0.9;

export const RIVER = {
  width: 14,
  /** Лента воды шире русла, чтобы скрывать затопленные берега на изгибах. */
  waterWidth: 36,
  points: [
    [86, -150],
    [80, -115],
    [74, -80],
    [76, -45],
    [68, -12],
    [56, 14],
    [40, 34],
    [20, 50],
    [-2, 62],
    [-28, 72],
    [-60, 79],
    [-95, 83],
    [-130, 86],
  ] as Array<[number, number]>,
};

export const LAKE = {
  x: -80,
  z: 88,
  rx: 52,
  rz: 30,
};

export const BRIDGE = {
  x: 52,
  z: 16,
  width: 40,
  depth: 7.5,
  deckY: 1.75,
  ramp: 7,
};

export const WINDMILL_POSITION = { x: -112, z: 20 };
export const VIEWPOINT_POSITION = { x: -118, z: -66 };

export const ROADS: RoadDef[] = [
  {
    id: 'main',
    kind: 'road',
    width: 7,
    points: [
      [4, -145],
      [2, -128],
      [3, -115],
      [7, -105],
      [12, -98],
      [15.8, -90],
      [16.8, -82],
      [16.8, -74],
      [16.8, -68],
      [18, -60],
      [20.3, -48],
      [23.4, -34],
      [29, -18],
      [34.3, -2],
      [38, 10],
      [40, 16],
      [48, 17],
      [56, 17],
      [64, 17],
      [72, 14],
      [82, 11],
      [94, 14],
      [104, 22],
      [110, 34],
      [111, 48],
      [108, 62],
      [102, 76],
      [96, 90],
      [90, 104],
    ],
  },
  {
    id: 'west',
    kind: 'lane',
    width: 5.5,
    // Западная улица выходит из северо-западного угла площади и обходит её
    // с запада, не задевая ратушу и соседние участки.
    points: [
      [-17, -72],
      [-20.5, -66],
      [-23, -58],
      [-24, -46],
      [-23, -34],
      [-22, -22],
      [-20, -8],
      [-18, 6],
      [-17, 20],
      [-15, 34],
      [-13, 46],
      [-10, 58],
      [-8, 70],
      [-12, 82],
      [-20, 90],
      [-28, 94],
    ],
  },
  {
    id: 'riverside',
    kind: 'lane',
    width: 5.5,
    points: [
      [104, 22],
      [106, 10],
      [108, -8],
      [108, -26],
      [110, -44],
      [112, -62],
      [112, -82],
      [113, -102],
      [113, -120],
      [110, -136],
    ],
  },
  {
    id: 'workshop',
    kind: 'dirt',
    width: 3,
    // Заканчивается на дворе перед мастерской, а не под её корпусом.
    points: [
      [-20, -70],
      [-30, -72],
      [-40, -76],
      [-48, -77.4],
      [-55.6, -77.1],
      [-59.5, -76.8],
    ],
  },
  {
    id: 'hill-loop',
    kind: 'dirt',
    width: 2.8,
    // Ответвляется от подъезда к мастерской и обходит её с востока, между
    // участками p0 и p16, не проходя сквозь корпус мастерской.
    points: [
      [-48.3, -77.6],
      [-49.2, -82.2],
      [-50.2, -88.0],
      [-51.2, -94.5],
      [-52, -100],
      [-52, -108],
      [-56, -114],
      [-64, -118],
      [-72, -116],
      [-78, -110],
      [-80, -102],
      [-80, -96],
      [-82, -104],
      [-90, -108],
      [-100, -108],
      [-108, -102],
      [-112, -94],
      [-114, -84],
      [-114, -72],
      [-112, -60],
      [-110, -52],
    ],
  },
  {
    id: 'hill-view',
    kind: 'dirt',
    width: 2.6,
    points: [
      [-114, -84],
      [-118, -74],
      [-120, -66],
    ],
  },
  {
    id: 'hill-south',
    kind: 'dirt',
    width: 2.8,
    points: [
      [-110, -52],
      [-104, -46],
      [-96, -42],
      [-88, -40],
      [-84, -38],
      [-84, -32],
      [-78, -26],
      [-74, -20],
      [-72, -16],
      [-74, -10],
      [-78, -6],
      [-80, -2],
    ],
  },
  {
    id: 'draft',
    kind: 'dirt',
    width: 2.6,
    points: [
      [-110, -52],
      [-114, -42],
      [-116, -32],
      [-116, -24],
    ],
  },
];

export const PLATFORMS: PlatformDef[] = [
  { id: 'stone-wall', kind: 'stone', x: 10, z: -37, width: 10, depth: 1.4, offset: 1.0 },
  { id: 'crates', kind: 'crate', x: -50, z: -86, width: 3.2, depth: 3.2, offset: 1.0 },
  { id: 'crate-small', kind: 'crate', x: -47, z: -88.5, width: 2.2, depth: 2.2, offset: 0.6 },
  { id: 'boulder-meadow', kind: 'boulder', x: -40, z: 32, width: 3.4, depth: 3, offset: 1.1 },
  { id: 'boulder-river', kind: 'boulder', x: 48, z: 50, width: 3, depth: 2.6, offset: 1.3 },
  { id: 'hay-bales', kind: 'hay', x: 26, z: -3, width: 4.4, depth: 2.6, offset: 0.8 },
  { id: 'dock', kind: 'dock', x: -35, z: 94, width: 14, depth: 6, top: -0.2 },
];

export const MOUNTAIN_PEAKS: MountainPeak[] = [
  { x: -150, z: -70, radius: 58, height: 68, snow: true },
  { x: -125, z: -170, radius: 62, height: 82, snow: true },
  { x: -20, z: -190, radius: 72, height: 92, snow: true },
  { x: 82, z: -185, radius: 60, height: 76, snow: true },
  { x: 168, z: -95, radius: 66, height: 86, snow: true },
  { x: 178, z: 28, radius: 56, height: 68, snow: false },
  { x: 142, z: 150, radius: 66, height: 80, snow: true },
  { x: 22, z: 194, radius: 76, height: 90, snow: true },
  { x: -105, z: 174, radius: 60, height: 74, snow: true },
  { x: -194, z: 92, radius: 56, height: 64, snow: false },
];

export const WORLD_CENTER = { x: 0, z: -20 };
export const TERRAIN_SIZE = { x: 360, z: 380 };
