export type AssetCategory =
  | 'tree'
  | 'pine'
  | 'dryTree'
  | 'bush'
  | 'rock'
  | 'grass'
  | 'flower'
  | 'mushroom'
  | 'log'
  | 'stump'
  | 'fence'
  | 'crop'
  | 'prop';

export interface ModelAssetDef {
  id: string;
  category: AssetCategory;
  path: string;
  scale: number;
}

export interface SpriteAssetDef {
  id: string;
  path: string;
}

const kaykit = (
  names: string[],
  category: AssetCategory,
): ModelAssetDef[] =>
  names.map((name) => ({
    id: name,
    category,
    path: `world/models/kaykit/${name}.gltf`,
    scale: 1,
  }));

const kenney = (
  names: string[],
  category: AssetCategory,
  scale: number,
): ModelAssetDef[] =>
  names.map((name) => ({
    id: name,
    category,
    path: `world/models/kenney/${name}.glb`,
    scale,
  }));

export const MODEL_ASSETS: ModelAssetDef[] = [
  ...kaykit(
    [
      'Tree_1_A', 'Tree_1_B', 'Tree_1_C',
      'Tree_3_A', 'Tree_3_B', 'Tree_3_C',
      'Tree_4_A', 'Tree_4_B', 'Tree_4_C',
    ],
    'tree',
  ),
  ...kaykit(['Tree_2_A', 'Tree_2_B', 'Tree_2_C', 'Tree_2_D'], 'pine'),
  ...kaykit(['Tree_Bare_1_A', 'Tree_Bare_2_A'], 'dryTree'),
  ...kaykit(['Bush_1_A', 'Bush_1_D', 'Bush_2_A', 'Bush_3_A', 'Bush_4_A'], 'bush'),
  ...kaykit(
    ['Rock_1_A', 'Rock_1_D', 'Rock_1_G', 'Rock_2_A', 'Rock_2_D', 'Rock_3_A', 'Rock_3_G'],
    'rock',
  ),
  ...kaykit(['Grass_1_A', 'Grass_2_A', 'Grass_2_C'], 'grass'),
  ...kenney(
    [
      'fence_planks', 'fence_planksDouble', 'fence_gate', 'fence_simple',
      'fence_simpleCenter', 'fence_simpleLow', 'fence_simpleHigh', 'fence_corner',
      'fence_bend', 'fence_simpleDiagonal', 'fence_simpleDiagonalCenter',
    ],
    'fence',
    2.8,
  ),
  ...kenney(
    [
      'flower_redA', 'flower_redB', 'flower_redC',
      'flower_yellowA', 'flower_yellowB', 'flower_yellowC',
      'flower_purpleA', 'flower_purpleB', 'flower_purpleC',
    ],
    'flower',
    3.2,
  ),
  ...kenney(['grass', 'grass_large', 'grass_leafs', 'grass_leafsLarge'], 'grass', 2.8),
  ...kenney(['lily_large', 'lily_small'], 'prop', 2),
  ...kenney(['mushroom_redGroup', 'mushroom_tanGroup'], 'mushroom', 2.4),
  ...kenney(
    ['log', 'log_large', 'log_stack', 'log_stackLarge'],
    'log',
    2.2,
  ),
  ...kenney(['stump_round', 'stump_roundDetailed', 'stump_old'], 'stump', 2.2),
  ...kenney(['pot_large', 'pot_small'], 'prop', 2.2),
  ...kenney(
    ['crop_pumpkin', 'crop_carrot', 'crop_melon', 'crop_turnip'],
    'crop',
    2.4,
  ),
  ...kenney(
    [
      'plant_bush', 'plant_bushDetailed', 'plant_bushLarge',
      'plant_bushSmall', 'plant_bushTriangle',
    ],
    'bush',
    2.4,
  ),
  ...kenney(
    [
      'rock_largeA', 'rock_largeB', 'rock_largeC', 'rock_largeD', 'rock_largeE',
      'rock_largeF', 'rock_smallA', 'rock_smallB', 'rock_smallC', 'rock_smallD',
      'rock_smallE', 'rock_smallFlatA', 'rock_smallFlatB', 'rock_smallFlatC',
    ],
    'rock',
    2.4,
  ),
  ...kenney(['sign'], 'prop', 2.2),
  ...kenney(
    ['campfire_logs', 'campfire_stones', 'campfire_planks', 'campfire_bricks'],
    'prop',
    2.4,
  ),
  ...kenney(
    ['path_stone', 'path_stoneCircle', 'path_stoneCorner', 'path_stoneEnd'],
    'prop',
    2.4,
  ),
];

export const SPRITE_ASSETS: SpriteAssetDef[] = Array.from(
  { length: 12 },
  (_, index) => {
    const number = String(index + 1).padStart(4, '0');
    return { id: `sprite_${number}`, path: `world/sprites/foliage/sprite_${number}.png` };
  },
);

export const MODEL_BY_ID: Map<string, ModelAssetDef> = new Map(
  MODEL_ASSETS.map((item) => [item.id, item]),
);

export function assetUrl(path: string, base = import.meta.env.BASE_URL): string {
  const prefix = base.endsWith('/') ? base : `${base}/`;
  const cleanBase = base === '' ? '' : prefix;
  return `${cleanBase}${path.replace(/^\/+/, '')}`;
}
