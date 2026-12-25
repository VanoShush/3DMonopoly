import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CACHE = process.env.WORLD_ASSET_ZIP_DIR || path.join(ROOT, 'scripts', '.world-cache');
const OUT = path.join(ROOT, 'public', 'world');
const TMP = path.join(CACHE, 'extracted');

const ARCHIVES = [
  {
    file: 'kaykit-forest.zip',
    sha: '2ee83e63bb7695f2d884ec27ddf6fce020789a452e7d5c5b0bbdfc4f6ea1fc8c',
    url: process.env.WORLD_KAYKIT_URL || 'https://gtapi.byte888.com/vault/3d/packs/kaykit-forest.zip',
  },
  {
    file: 'kenney-nature-kit.zip',
    sha: 'fa7974a0d342bfe63c38664ba9f8ec1a4aab8ea25f099bdc56870e33588c4d9d',
    url: process.env.WORLD_KENNEY_NATURE_URL || '',
  },
  {
    file: 'kenney-foliage-sprites.zip',
    sha: '8e3e944acaa731a90e0b004846d2ce99ee8a65d5479b4c2f421cab7cdde128e5',
    url: process.env.WORLD_KENNEY_FOLIAGE_URL || '',
  },
];

const KAYKIT = [
  'Tree_1_A', 'Tree_1_B', 'Tree_1_C', 'Tree_3_A', 'Tree_3_B', 'Tree_3_C',
  'Tree_4_A', 'Tree_4_B', 'Tree_4_C', 'Tree_2_A', 'Tree_2_B', 'Tree_2_C',
  'Tree_2_D', 'Tree_Bare_1_A', 'Tree_Bare_2_A', 'Bush_1_A', 'Bush_1_D',
  'Bush_2_A', 'Bush_3_A', 'Bush_4_A', 'Rock_1_A', 'Rock_1_D', 'Rock_1_G',
  'Rock_2_A', 'Rock_2_D', 'Rock_3_A', 'Rock_3_G', 'Grass_1_A', 'Grass_2_A',
  'Grass_2_C',
];

const KENNEY = [
  'fence_planks', 'fence_planksDouble', 'fence_gate', 'fence_simple',
  'fence_simpleCenter', 'fence_simpleLow', 'fence_simpleHigh', 'fence_corner',
  'fence_bend', 'fence_simpleDiagonal', 'fence_simpleDiagonalCenter',
  'flower_redA', 'flower_redB', 'flower_redC', 'flower_yellowA', 'flower_yellowB',
  'flower_yellowC', 'flower_purpleA', 'flower_purpleB', 'flower_purpleC',
  'grass', 'grass_large', 'grass_leafs', 'grass_leafsLarge', 'lily_large',
  'lily_small', 'mushroom_redGroup', 'mushroom_tanGroup', 'log', 'log_large',
  'log_stack', 'log_stackLarge', 'stump_round', 'stump_roundDetailed', 'stump_old',
  'pot_large', 'pot_small', 'crop_pumpkin', 'crop_carrot', 'crop_melon',
  'crop_turnip', 'plant_bush', 'plant_bushDetailed', 'plant_bushLarge',
  'plant_bushSmall', 'plant_bushTriangle', 'rock_largeA', 'rock_largeB',
  'rock_largeC', 'rock_largeD', 'rock_largeE', 'rock_largeF', 'rock_smallA',
  'rock_smallB', 'rock_smallC', 'rock_smallD', 'rock_smallE', 'rock_smallFlatA',
  'rock_smallFlatB', 'rock_smallFlatC', 'sign', 'campfire_logs',
  'campfire_stones', 'campfire_planks', 'campfire_bricks', 'path_stone',
  'path_stoneCircle', 'path_stoneCorner', 'path_stoneEnd',
];

const sha256 = (file) =>
  createHash('sha256').update(fs.readFileSync(file)).digest('hex');

async function ensureArchive(entry) {
  fs.mkdirSync(CACHE, { recursive: true });
  const target = path.join(CACHE, entry.file);
  if (fs.existsSync(target) && sha256(target) === entry.sha) return target;
  if (!entry.url) {
    throw new Error(
      `Нет архива ${entry.file} в ${CACHE}. Скопируйте его туда или задайте URL в переменной окружения.`,
    );
  }
  console.log(`Скачивание ${entry.file}…`);
  const response = await fetch(entry.url);
  if (!response.ok) throw new Error(`HTTP ${response.status} для ${entry.file}`);
  fs.writeFileSync(target, Buffer.from(await response.arrayBuffer()));
  const actual = sha256(target);
  if (actual !== entry.sha) {
    fs.rmSync(target, { force: true });
    throw new Error(`SHA-256 не совпал для ${entry.file}: ${actual}`);
  }
  return target;
}

function extract(zip, name) {
  const target = path.join(TMP, name);
  if (fs.existsSync(target)) fs.rmSync(target, { recursive: true, force: true });
  fs.mkdirSync(target, { recursive: true });
  if (process.platform === 'win32') {
    const escapedZip = zip.replace(/'/g, "''");
    const escapedTarget = target.replace(/'/g, "''");
    const result = spawnSync(
      'powershell',
      [
        '-NoProfile',
        '-Command',
        `Expand-Archive -LiteralPath '${escapedZip}' -DestinationPath '${escapedTarget}' -Force`,
      ],
      { stdio: 'inherit' },
    );
    if (result.status !== 0) throw new Error(`Не удалось распаковать ${zip}`);
  } else {
    const result = spawnSync('unzip', ['-q', '-o', zip, '-d', target], { stdio: 'inherit' });
    if (result.status !== 0) throw new Error(`Не удалось распаковать ${zip}`);
  }
  return target;
}

function findFile(dir, predicate) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const nested = findFile(full, predicate);
      if (nested) return nested;
    } else if (predicate(entry.name, full)) {
      return full;
    }
  }
  return null;
}

function findDir(dir, name) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const full = path.join(dir, entry.name);
    if (entry.name === name) return full;
    const nested = findDir(full, name);
    if (nested) return nested;
  }
  return null;
}

async function shrinkAtlas(source, target) {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const page = await browser.newPage();
    const dataUrl = `data:image/png;base64,${fs.readFileSync(source).toString('base64')}`;
    const png = await page.evaluate(async (src) => {
      const image = new Image();
      image.src = src;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = 256;
      canvas.height = 256;
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(image, 0, 0, 256, 256);
      return canvas.toDataURL('image/png').split(',')[1];
    }, dataUrl);
    fs.writeFileSync(target, Buffer.from(png, 'base64'));
  } finally {
    await browser.close();
  }
}

async function main() {
  for (const entry of ARCHIVES) await ensureArchive(entry);
  const kaykitZip = path.join(CACHE, 'kaykit-forest.zip');
  const natureZip = path.join(CACHE, 'kenney-nature-kit.zip');
  const foliageZip = path.join(CACHE, 'kenney-foliage-sprites.zip');
  const kaykitRoot = extract(kaykitZip, 'kaykit');
  const natureRoot = extract(natureZip, 'kenney-nature');
  const foliageRoot = extract(foliageZip, 'kenney-foliage');

  const dirs = {
    kaykit: path.join(OUT, 'models', 'kaykit'),
    kenney: path.join(OUT, 'models', 'kenney'),
    sprites: path.join(OUT, 'sprites', 'foliage'),
    licenses: path.join(OUT, 'licenses'),
  };
  for (const dir of Object.values(dirs)) {
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(dir, { recursive: true });
  }

  const gltfDir = findDir(kaykitRoot, 'gltf');
  if (!gltfDir) throw new Error('В архиве KayKit не найден каталог gltf');
  for (const name of KAYKIT) {
    for (const suffix of ['.gltf', '.bin']) {
      const source = path.join(gltfDir, `${name}_Color1${suffix}`);
      if (!fs.existsSync(source)) throw new Error(`Нет файла ${source}`);
      fs.copyFileSync(source, path.join(dirs.kaykit, `${name}${suffix}`));
    }
  }
  const atlas = path.join(gltfDir, 'forest_texture.png');
  if (!fs.existsSync(atlas)) throw new Error('В архиве KayKit нет forest_texture.png');
  await shrinkAtlas(atlas, path.join(dirs.kaykit, 'forest_texture.png'));

  const glbDir = findDir(natureRoot, 'GLTF format');
  if (!glbDir) throw new Error('В архиве Kenney Nature Kit не найден каталог GLTF format');
  const available = new Set(fs.readdirSync(glbDir).map((file) => file.replace(/\.glb$/i, '')));
  for (const name of KENNEY) {
    if (!available.has(name)) throw new Error(`В Kenney Nature Kit нет модели ${name}`);
    fs.copyFileSync(path.join(glbDir, `${name}.glb`), path.join(dirs.kenney, `${name}.glb`));
  }

  const flatDir = findDir(foliageRoot, 'Flat');
  if (!flatDir) throw new Error('В архиве Foliage Sprites не найден каталог PNG/Flat');
  for (let i = 1; i <= 12; i += 1) {
    const name = `sprite_${String(i).padStart(4, '0')}.png`;
    const source = path.join(flatDir, name);
    if (!fs.existsSync(source)) throw new Error(`Нет спрайта ${source}`);
    fs.copyFileSync(source, path.join(dirs.sprites, name));
  }

  const licenses = [
    ['kaykit-forest.txt', findFile(kaykitRoot, (name) => name.toLowerCase() === 'license.txt')],
    ['kenney-nature-kit.txt', findFile(natureRoot, (name) => name.toLowerCase() === 'license.txt')],
    ['kenney-foliage-sprites.txt', findFile(foliageRoot, (name) => name.toLowerCase() === 'license.txt')],
  ];
  for (const [target, source] of licenses) {
    if (!source) throw new Error(`Не найден License.txt для ${target}`);
    fs.copyFileSync(source, path.join(dirs.licenses, target));
  }

  const audit = {
    generatedAt: new Date().toISOString(),
    archives: ARCHIVES.map((entry) => ({
      file: entry.file,
      sha256: entry.sha,
      source: entry.url || 'local cache (WORLD_ASSET_ZIP_DIR)',
    })),
    kaykit: KAYKIT,
    kenney: KENNEY,
    sprites: 12,
    modifications: [
      'KayKit forest_texture.png уменьшена с 1024×1024 до 256×256',
      'Материалы заменены на общий MeshToonMaterial с toonGradient()',
      'Kenney: цвета материалов запечены в вершинные цвета и перекрашены в палитру игры',
      'Модели масштабированы и нормализованы по земле при загрузке',
    ],
  };
  fs.writeFileSync(path.join(OUT, 'manifest.json'), `${JSON.stringify(audit, null, 2)}\n`);
  fs.rmSync(TMP, { recursive: true, force: true });
  console.log(
    `Готово: KayKit ${KAYKIT.length}, Kenney ${KENNEY.length}, спрайтов 12 → public/world`,
  );
  fs.mkdirSync(path.join(ROOT, 'docs'), { recursive: true });
  const credits = `# Атрибуция ассетов (CC0 1.0)

Все внешние ассеты распространяются по лицензии **CC0 1.0 Universal** (общественное достояние).
Оригинальные тексты лицензий лежат в \`public/world/licenses/\`.

## KayKit Forest Nature Pack 1.0 (FREE)

- Автор: Kay Lousberg (KayKit) — https://www.kaylousberg.com/, https://kaylousberg.itch.io/kaykit-forest
- Лицензия: CC0 1.0
- Архив: \`kaykit-forest.zip\`, SHA-256 \`${ARCHIVES[0].sha}\`
- Источник: ${ARCHIVES[0].url}
- Файлы (${KAYKIT.length} моделей + атлас): ${KAYKIT.map((name) => `\`${name}.gltf\`, \`${name}.bin\``).join(', ')}, \`forest_texture.png\`
- Изменения: атлас уменьшен до 256×256; материалы заменены на toon-материал игры; геометрия нормализована по земле; добавлен атрибут ветра \`aSway\`; атлас читается без вертикального переворота (\`flipY = false\`), как принято в glTF, чтобы UV-развёртка попадала в нужные цветовые блоки; буферы переименованы из \`*_Color1.bin\` в \`*.bin\`.

## Kenney Nature Kit 2.1

- Автор: Kenney — https://kenney.nl/assets/nature-kit
- Лицензия: CC0 1.0
- Архив: \`kenney-nature-kit.zip\`, SHA-256 \`${ARCHIVES[1].sha}\`
- Файлы (${KENNEY.length}): ${KENNEY.map((name) => `\`${name}.glb\``).join(', ')}
- Изменения: цвета материалов запечены в вершинные цвета и перекрашены в палитру игры; модели масштабированы и нормализованы; материалы заменены на общий toon-материал.

## Kenney Foliage Sprites

- Автор: Kenney — https://kenney.nl/assets/foliage-sprites
- Лицензия: CC0 1.0
- Архив: \`kenney-foliage-sprites.zip\`, SHA-256 \`${ARCHIVES[2].sha}\`
- Файлы (12): ${Array.from({ length: 12 }, (_, i) => `\`sprite_${String(i + 1).padStart(4, '0')}.png\``).join(', ')}
- Изменения: спрайты — белые силуэты с альфа-маской; в игре тонируются в травяную палитру и используются как крестовые квады с \`alphaTest\`; масштаб задаётся в сцене.
`;
  fs.writeFileSync(path.join(ROOT, 'docs', 'CREDITS.md'), credits);
}

main().catch((error) => {
  console.warn(`Вендоринг ассетов не выполнен: ${error.message}`);
  process.exitCode = 1;
});
