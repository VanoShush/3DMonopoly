# World Life Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Subagents are unavailable — execute tasks directly, one commit per task.

**Goal:** Наполнить «Долину Магнатов» жизнью и визуальными деталями к версии 0.7.0: CC0-ассеты KayKit/Kenney, хребтовые горы, чанковый стриминг с LOD, обжитую деревню, атмосферную динамику, фоновых жителей и животных, шесть именных NPC с репликами — без поломки геймплея, сохранений, существующих тестов и бюджета производительности.

**Architecture:** Ассеты вендорятся в `public/world/**` и грузятся один раз синглтоном `loadWorldAssets()`; шаблоны нормализуются в toon-геометрию с атрибутом покачивания `aSway`. Расстановка природы детерминированно генерируется в `src/game/world/placement.ts` по чанкам 36 м, `WorldStreamer` в `streaming.ts` собирает near/far-группы с гистерезисом LOD, а `scene/flora.ts` строит из шаблонов merged-меши и `InstancedMesh`. Горы и рельеф переписываются процедурно без `ConeGeometry`; деревня дополняется декором и заборами из Kenney. Динамика (дым, птицы, бабочки, светлячки, листья, жители, животные) живёт в `scene/ambientLife.ts`, именные NPC — в `scene/ambientNpcs.ts` и `data/ambientNpcs.ts`; реплики — временное состояние стора и немодальное облачко `AmbientSpeech`.

**Tech Stack:** TypeScript, React 18, Zustand, Three.js 0.180, Vitest, Playwright (Chrome), Vite, Node ESM, PowerShell на Windows.

**Спека:** `docs/superpowers/specs/2026-12-22-world-life-design.md`

## Global Constraints

- Платформа — Яндекс.Игры (десктоп, веб); toon-стиль и палитра `src/game/scene/palette.ts`; новые npm-зависимости запрещены.
- 60 FPS в 1920×1080 на Medium; пресеты Low/Medium/High; Low без теней и bloom; бюджеты кадра Medium (уточнены после замера, см. Task 13b): ориентир ≤300 draw calls / ≤400k треугольников, порог-предохранитель ≤360 draw calls / ≤500k треугольников, средний FPS ≥45, p95 кадра ≤34 мс.
- Сборка и архив `release/valley-of-tycoons-yandex.zip` ≤20 МБ; все ассеты локальные, пути относительные (работают с `base: './'`).
- Внешние ассеты — только CC0: KayKit Forest Nature Pack 1.0 FREE, Kenney Nature Kit 2.1, Kenney Foliage Sprites; полные архивы в репозиторий не коммитятся; лицензии — в `public/world/licenses/`.
- Никаких `ConeGeometry` в горах и ярмарочных навесах; высоты рельефа, границы мира, существующие коллизии и позиции сюжетных NPC не меняются.
- `CHUNK_SIZE = 36`, сетка 7×7 = 49 чанков по `WORLD_BOUNDS`; near/far LOD с гистерезисом 10%; сборка в радиусе 55 м от спавна синхронно; ленивая сборка — не более 1 чанка за кадр в радиусе `streamFar + 18`; LOD пересчитывается 4 раза в секунду; собранные чанки кэшируются.
- Именные NPC: 2–3 короткие реплики, первый `E` — реплика 0, повторный `E` пока облачко видно листает по кругу; `Esc` сначала закрывает облачко; без квестов, наград, паузы и записи в сохранение; облачко 4,5 с, скрывается при движении, выходе из радиуса, оверлее и смене экрана.
- Ошибки SDK/загрузки ассетов — только `console.warn`, никогда `console.error`.
- 20 существующих e2e-тестов и 150 юнит-тестов остаются зелёными; существующие экспорты модулей сохраняются.
- После каждого задания: `npm test` зелёный, `npx tsc --noEmit` без ошибок, отдельный коммит.
- В конце: `npm test`, `npx tsc --noEmit`, `npm run build`, `npm run test:e2e`, `npm run check:perf`, `npm run release:yandex` зелёные.

## Execution Prerequisites

- Работать в отдельной ветке: `git switch -c feat/world-life` от `main` (HEAD `921ac7f`, спека уже закоммичена).
- Node 20+, Chrome для Playwright, PowerShell на Windows. Новые пакеты не устанавливать: используются `three`, `three/examples/jsm/*`, `@playwright/test`, встроенные модули Node.
- Архивы ассетов (CC0) должны быть доступны локально: `kaykit-forest.zip` (SHA-256 `2ee83e63bb7695f2d884ec27ddf6fce020789a452e7d5c5b0bbdfc4f6ea1fc8c`), `kenney-nature-kit.zip` (`fa7974a0d342bfe63c38664ba9f8ec1a4aab8ea25f099bdc56870e33588c4d9d`), `kenney-foliage-sprites.zip` (`8e3e944acaa731a90e0b004846d2ce99ee8a65d5479b4c2f421cab7cdde128e5`). Скрипт вендоринга берёт их из `WORLD_ASSET_ZIP_DIR` (по умолчанию `scripts/.world-cache`), а при отсутствии — скачивает по URL из `WORLD_KAYKIT_URL` / `WORLD_KENNEY_NATURE_URL` / `WORLD_KENNEY_FOLIAGE_URL`. Перед Task 2 скопировать три архива в `scripts/.world-cache/` (каталог добавить в `.gitignore`).
- Перед началом: `npm test` (150 тестов) и `npx tsc --noEmit` зелёные.
- Временные файлы (`scripts/__*`, `*.bak-*`) удалять до коммита.

## Карта файлов

| Файл | Действие | Задача |
| --- | --- | --- |
| `src/game/scene/quality.ts`, `tests/quality.test.ts` | Modify | 1 |
| `scripts/vendor-world-assets.mjs`, `public/world/**`, `docs/CREDITS.md`, `src/game/assets/manifest.ts`, `tests/assets.test.ts`, `.gitignore` | Create/Modify | 2 |
| `src/data/ambientNpcs.ts`, `src/data/types.ts`, `src/systems/interaction.ts`, `tests/ambientNpcs.test.ts`, `tests/interaction.test.ts` | Create/Modify | 3 |
| `src/game/assets/worldAssets.ts` | Create | 4 |
| `src/game/world/placement.ts`, `tests/placement.test.ts` | Create | 5 |
| `src/game/world/streaming.ts`, `tests/streaming.test.ts` | Create | 6 |
| `src/game/scene/flora.ts` (заменяет `grass.ts`), удалить `src/game/scene/grass.ts` | Create/Delete | 7 |
| `src/game/scene/mountains.ts`, `src/game/scene/terrain.ts` | Modify | 8 |
| `src/game/scene/nature.ts`, `src/game/scene/village.ts`, `src/game/scene/props.ts`, `src/game/scene/buildings.ts` | Modify | 9 |
| `src/game/scene/ambientLife.ts` | Create | 10 |
| `src/game/scene/ambientNpcs.ts` | Create | 11 |
| `src/store/gameStore.ts`, `src/ui/AmbientSpeech.tsx`, `src/App.tsx`, `src/ui/GameView.tsx`, `src/styles.css` | Create/Modify | 12 |
| `src/game/Game.ts`, `src/game/GameCanvas.tsx` | Modify | 13 |
| `e2e/world-life.spec.ts`, `scripts/check-performance.mjs`, `package.json` (скрипт `check:perf`) | Create/Modify | 14 |
| `package.json` (версия), `src/ui/MainMenu.tsx`, `README.md`, `docs/GDD.md`, `docs/DECISIONS.md`, `docs/PUBLISHING.md`, `docs/CREDITS.md`, `store/screenshots/*.png`, `release/valley-of-tycoons-yandex.zip` | Modify | 15 |

---

### Task 1: Пресеты качества для стриминга и динамики

**Files:**
- Modify: `src/game/scene/quality.ts`
- Test: `tests/quality.test.ts`

**Interfaces:**
- Consumes: `QualityLevel` из `src/data/types.ts`.
- Produces: `QualityPreset` с полями `streamNear: number`, `streamFar: number`, `ambientRatio: number`; `QUALITY_PRESETS`, `resolveQuality(value: unknown): QualityLevel`, `qualityPreset(level: QualityLevel): QualityPreset`.

- [ ] **Step 1: Расширить `tests/quality.test.ts`**

  Полное содержимое файла:

  ```ts
  import { describe, expect, it } from 'vitest';
  import {
    QUALITY_PRESETS,
    qualityPreset,
    resolveQuality,
  } from '../src/game/scene/quality';

  describe('пресеты качества', () => {
    it('неизвестное значение даёт medium', () => {
      expect(resolveQuality('ultra')).toBe('medium');
      expect(resolveQuality(undefined)).toBe('medium');
      expect(resolveQuality(null)).toBe('medium');
      expect(resolveQuality('low')).toBe('low');
      expect(resolveQuality('high')).toBe('high');
    });

    it('Low без теней и bloom', () => {
      const low = qualityPreset('low');
      expect(low.shadows).toBe(false);
      expect(low.bloom).toBe(false);
      expect(low.pixelRatio).toBe(1);
    });

    it('содержит точные дистанции стриминга и плотность динамики', () => {
      expect(QUALITY_PRESETS.low).toMatchObject({
        streamNear: 30,
        streamFar: 90,
        ambientRatio: 0.5,
      });
      expect(QUALITY_PRESETS.medium).toMatchObject({
        streamNear: 48,
        streamFar: 135,
        ambientRatio: 1,
      });
      expect(QUALITY_PRESETS.high).toMatchObject({
        streamNear: 60,
        streamFar: 180,
        ambientRatio: 1.3,
      });
    });

    it('поля монотонны Low ≤ Medium ≤ High', () => {
      const order = ['low', 'medium', 'high'] as const;
      const presets = order.map((level) => QUALITY_PRESETS[level]);
      for (const field of [
        'streamNear',
        'streamFar',
        'ambientRatio',
        'vegetation',
      ] as const) {
        expect(presets[0][field]).toBeLessThanOrEqual(presets[1][field]);
        expect(presets[1][field]).toBeLessThanOrEqual(presets[2][field]);
      }
      expect(presets[0].streamFar).toBeGreaterThan(presets[0].streamNear);
      expect(presets[1].streamFar).toBeGreaterThan(presets[1].streamNear);
      expect(presets[2].streamFar).toBeGreaterThan(presets[2].streamNear);
      for (const preset of presets) {
        expect(preset.ambientRatio).toBeGreaterThan(0);
      }
    });

    it('High использует размер карты теней 2048', () => {
      expect(qualityPreset('high').shadowMapSize).toBe(2048);
    });
  });
  ```

- [ ] **Step 2: Запустить тест и убедиться, что он падает**

  Run: `npx vitest run tests/quality.test.ts`
  Expected: FAIL — у пресетов нет полей `streamNear`, `streamFar`, `ambientRatio`.

- [ ] **Step 3: Дополнить `src/game/scene/quality.ts`**

  Добавить поля в интерфейс и значения в пресеты:

  ```ts
  export interface QualityPreset {
    pixelRatio: number;
    shadows: boolean;
    shadowMapSize: 512 | 1024 | 2048;
    bloom: boolean;
    vegetation: number;
    cloudCount: number;
    fogNear: number;
    fogFar: number;
    streamNear: number;
    streamFar: number;
    ambientRatio: number;
  }

  export const QUALITY_PRESETS: Record<QualityLevel, QualityPreset> = {
    low: {
      pixelRatio: 1,
      shadows: false,
      shadowMapSize: 512,
      bloom: false,
      vegetation: 0.5,
      cloudCount: 6,
      fogNear: 55,
      fogFar: 220,
      streamNear: 30,
      streamFar: 90,
      ambientRatio: 0.5,
    },
    medium: {
      pixelRatio: 1.5,
      shadows: true,
      shadowMapSize: 1024,
      bloom: true,
      vegetation: 1,
      cloudCount: 10,
      fogNear: 75,
      fogFar: 300,
      streamNear: 48,
      streamFar: 135,
      ambientRatio: 1,
    },
    high: {
      pixelRatio: 2,
      shadows: true,
      shadowMapSize: 2048,
      bloom: true,
      vegetation: 1.3,
      cloudCount: 14,
      fogNear: 90,
      fogFar: 340,
      streamNear: 60,
      streamFar: 180,
      ambientRatio: 1.3,
    },
  };
  ```

  Остальные экспорты (`resolveQuality`, `qualityPreset`) не менять.

- [ ] **Step 4: Проверка и коммит**

  Run: `npx vitest run tests/quality.test.ts`, затем `npm test` и `npx tsc --noEmit`.
  Expected: все тесты зелёные, ошибок типов нет.
  Commit: `feat: add streaming ranges and ambient ratio to quality presets`

---

### Task 2: Вендоринг CC0-ассетов, манифест и кредиты

**Files:**
- Create: `scripts/vendor-world-assets.mjs`
- Create (генерируются скриптом): `public/world/models/kaykit/*`, `public/world/models/kenney/*`, `public/world/sprites/foliage/*`, `public/world/licenses/*`
- Create: `docs/CREDITS.md`
- Create: `src/game/assets/manifest.ts`
- Create: `tests/assets.test.ts`
- Modify: `.gitignore` (добавить `scripts/.world-cache/`)

**Interfaces:**
- Produces:
  - `src/game/assets/manifest.ts`:
    - `export type AssetCategory = 'tree' | 'pine' | 'dryTree' | 'bush' | 'rock' | 'grass' | 'flower' | 'mushroom' | 'log' | 'stump' | 'fence' | 'crop' | 'prop';`
    - `export interface ModelAssetDef { id: string; category: AssetCategory; path: string; scale: number; }`
    - `export interface SpriteAssetDef { id: string; path: string; }`
    - `export const MODEL_ASSETS: ModelAssetDef[];`
    - `export const SPRITE_ASSETS: SpriteAssetDef[];`
    - `export const MODEL_BY_ID: Map<string, ModelAssetDef>;`
    - `export function assetUrl(path: string, base?: string): string;`
  - `scripts/vendor-world-assets.mjs` — идемпотентный CLI: `node scripts/vendor-world-assets.mjs`.

- [ ] **Step 1: Написать падающий тест манифеста** `tests/assets.test.ts`

  ```ts
  import { describe, expect, it } from 'vitest';
  import {
    MODEL_ASSETS,
    MODEL_BY_ID,
    SPRITE_ASSETS,
    assetUrl,
  } from '../src/game/assets/manifest';

  const files = import.meta.glob('/public/world/**/*');
  const existing = new Set(
    Object.keys(files).map((key) => key.replace(/^\/public\//, '')),
  );

  describe('манифест мировых ассетов', () => {
    it('содержит 30 моделей KayKit, 69 Kenney и 12 спрайтов', () => {
      const kaykit = MODEL_ASSETS.filter((item) => item.path.includes('/kaykit/'));
      const kenney = MODEL_ASSETS.filter((item) => item.path.includes('/kenney/'));
      expect(kaykit.length).toBe(30);
      expect(kenney.length).toBe(69);
      expect(SPRITE_ASSETS.length).toBe(12);
    });

    it('id уникальны, пути локальные и без пробелов/кириллицы', () => {
      expect(MODEL_BY_ID.size).toBe(MODEL_ASSETS.length);
      const paths = [
        ...MODEL_ASSETS.map((item) => item.path),
        ...SPRITE_ASSETS.map((item) => item.path),
      ];
      for (const path of paths) {
        expect(path).toMatch(/^world\/[a-z0-9/_.-]+$/i);
        expect(path).not.toMatch(/^https?:\/\//);
        expect(path).not.toMatch(/[\sА-Яа-яЁё]/);
      }
      for (const item of MODEL_ASSETS) {
        expect(item.scale).toBeGreaterThan(0);
        expect(MODEL_BY_ID.get(item.id)).toBe(item);
      }
    });

    it('все файлы манифеста и лицензии существуют в public/world', () => {
      for (const item of MODEL_ASSETS) {
        expect(existing.has(item.path), item.path).toBe(true);
        if (item.path.endsWith('.gltf')) {
          expect(existing.has(item.path.replace(/\.gltf$/, '.bin'))).toBe(true);
        }
      }
      for (const sprite of SPRITE_ASSETS) {
        expect(existing.has(sprite.path), sprite.path).toBe(true);
      }
      for (const license of [
        'world/licenses/kaykit-forest.txt',
        'world/licenses/kenney-nature-kit.txt',
        'world/licenses/kenney-foliage-sprites.txt',
        'world/models/kaykit/forest_texture.png',
      ]) {
        expect(existing.has(license), license).toBe(true);
      }
    });

    it('assetUrl склеивает base и путь без двойных слэшей', () => {
      expect(assetUrl('world/models/kenney/sign.glb', '/')).toBe(
        '/world/models/kenney/sign.glb',
      );
      expect(assetUrl('world/models/kenney/sign.glb', './')).toBe(
        './world/models/kenney/sign.glb',
      );
      expect(assetUrl('world/licenses/kaykit-forest.txt', '')).toBe(
        'world/licenses/kaykit-forest.txt',
      );
    });
  });
  ```

- [ ] **Step 2: Запустить тест — убедиться, что падает**

  Run: `npx vitest run tests/assets.test.ts`
  Expected: FAIL — модуль `src/game/assets/manifest.ts` не найден.

- [ ] **Step 3: Написать скрипт вендоринга** `scripts/vendor-world-assets.mjs`

  Скрипт должен: найти/скачать архивы, сверить SHA-256, распаковать во временный каталог, скопировать отобранное, уменьшить атлас KayKit 1024→256 через Chromium canvas, положить лицензии, сгенерировать `public/world/manifest.json` (не используется рантаймом, нужен для аудита). Полный код:

  ```js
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
- Изменения: атлас уменьшен до 256×256; материалы заменены на toon-материал игры; геометрия нормализована по земле; добавлен атрибут ветра \`aSway\`.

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
- Изменения: спрайты используются как крестовые квады с \`alphaTest\`; масштаб задаётся в сцене.
`;
    fs.writeFileSync(path.join(ROOT, 'docs', 'CREDITS.md'), credits);
  }

  main().catch((error) => {
    console.warn(`Вендоринг ассетов не выполнен: ${error.message}`);
    process.exitCode = 1;
  });
  ```

- [ ] **Step 4: Подготовить архивы и выполнить вендоринг**

  Run (PowerShell):

  ```powershell
  New-Item -ItemType Directory -Force scripts\.world-cache | Out-Null
  Copy-Item "$env:LOCALAPPDATA\Temp\valley-asset-previews\kaykit-forest.zip" scripts\.world-cache\
  Copy-Item "$env:LOCALAPPDATA\Temp\valley-asset-previews\kenney-nature-kit.zip" scripts\.world-cache\
  Copy-Item "$env:LOCALAPPDATA\Temp\valley-asset-previews\kenney-foliage-sprites.zip" scripts\.world-cache\
  node scripts/vendor-world-assets.mjs
  ```

  Expected: `Готово: KayKit 30, Kenney 69, спрайтов 12 → public/world`; в `public/world/models/kaykit/` — 30 `.gltf`, 30 `.bin`, `forest_texture.png` (256×256, ~20–60 КБ), в `public/world/models/kenney/` — 69 `.glb`, в `public/world/sprites/foliage/` — 12 PNG, в `public/world/licenses/` — 3 текста, создан `docs/CREDITS.md`.

  Добавить в `.gitignore` строку `scripts/.world-cache/`.

- [ ] **Step 5: Создать манифест** `src/game/assets/manifest.ts`

  ```ts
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
  ```

  Примечание: `import.meta.env` типизирован через `src/vite-env.d.ts`; если `BASE_URL` не типизирован, добавить в `src/vite-env.d.ts` `/// <reference types="vite/client" />` (файл уже есть — проверить).

- [ ] **Step 6: Проверка и коммит**

  Run: `npx vitest run tests/assets.test.ts`, затем `npm test` и `npx tsc --noEmit`.
  Expected: 4 новых теста зелёные, все файлы найдены, `tsc` без ошибок.
  Скрипт для повторного вендоринга: добавить в `package.json` `"vendor:world": "node scripts/vendor-world-assets.mjs"`.
  Commit: `feat: vendor CC0 world assets with manifest and credits`

### Task 3: Данные именных NPC и выбор `ambientNpc` в `computeNearby`

**Files:**
- Create: `src/data/ambientNpcs.ts`
- Modify: `src/data/types.ts` (`NearbyKind`, `Nearby`)
- Modify: `src/systems/interaction.ts`
- Test: `tests/ambientNpcs.test.ts` (create), `tests/interaction.test.ts` (create)

**Interfaces:**
- Consumes: `NPCS`, `PLOT_DEFS`, `plotAabb`, `SQUARE` из `src/data/*`.
- Produces:
  - `AmbientNpcId = 'klava' | 'egor' | 'semyon' | 'tikhon' | 'liza' | 'fedor'`
  - `AmbientLook { build: 'slim' | 'stout' | 'tall'; shirt: number; pants: number; hair: number; skin: number; accessory: 'kerchief' | 'beard' | 'rod' | 'staff' | 'strawHat' | 'apron'; }`
  - `AmbientNpcDef { id: AmbientNpcId; name: string; role: string; x: number; z: number; yaw: number; radius: number; look: AmbientLook; lines: string[]; }`
  - `AMBIENT_NPCS: AmbientNpcDef[]`, `AMBIENT_NPC_BY_ID: Map<string, AmbientNpcDef>`, `nextAmbientLine(current: number | null | undefined, count: number): number`
  - `NearbyKind` включает `'ambientNpc'`; `Nearby.npcId?: string`; `computeNearby` возвращает `npcId` для именных NPC; `sameNearby` сравнивает `npcId`.

- [ ] **Step 1: Написать падающие тесты**

  `tests/ambientNpcs.test.ts`:

  ```ts
  import { describe, expect, it } from 'vitest';
  import {
    AMBIENT_NPCS,
    AMBIENT_NPC_BY_ID,
    nextAmbientLine,
  } from '../src/data/ambientNpcs';
  import { NPCS } from '../src/data/npcs';
  import { PLOT_DEFS, SQUARE, plotAabb } from '../src/data/plots';

  describe('именные NPC', () => {
    it('шесть уникальных NPC с 2–3 непустыми репликами', () => {
      expect(AMBIENT_NPCS.map((npc) => npc.id).sort()).toEqual([
        'egor', 'fedor', 'klava', 'liza', 'semyon', 'tikhon',
      ]);
      expect(AMBIENT_NPC_BY_ID.size).toBe(6);
      for (const npc of AMBIENT_NPCS) {
        expect(npc.name.length).toBeGreaterThan(1);
        expect(npc.role.length).toBeGreaterThan(2);
        expect(npc.lines.length).toBeGreaterThanOrEqual(2);
        expect(npc.lines.length).toBeLessThanOrEqual(3);
        for (const line of npc.lines) {
          expect(line.trim().length).toBeGreaterThan(8);
          expect(line.length).toBeLessThanOrEqual(140);
        }
        expect(npc.radius).toBeGreaterThanOrEqual(2.4);
        expect(npc.radius).toBeLessThanOrEqual(3);
      }
    });

    it('реплики листаются по кругу, без текущей — с нулевой', () => {
      expect(nextAmbientLine(undefined, 3)).toBe(0);
      expect(nextAmbientLine(null, 3)).toBe(0);
      expect(nextAmbientLine(0, 3)).toBe(1);
      expect(nextAmbientLine(1, 3)).toBe(2);
      expect(nextAmbientLine(2, 3)).toBe(0);
      expect(nextAmbientLine(0, 0)).toBe(0);
    });

    it('стоят в деревне, вне участков и не наезжают на сюжетных NPC', () => {
      for (const npc of AMBIENT_NPCS) {
        expect(npc.x).toBeGreaterThan(SQUARE.x - 20);
        expect(npc.x).toBeLessThan(60);
        expect(npc.z).toBeGreaterThan(-100);
        expect(npc.z).toBeLessThan(100);
        for (const plot of PLOT_DEFS) {
          const box = plotAabb(plot);
          const inside =
            npc.x > box.minX - 0.4 &&
            npc.x < box.maxX + 0.4 &&
            npc.z > box.minZ - 0.4 &&
            npc.z < box.maxZ + 0.4;
          expect(inside, `${npc.id} внутри участка ${plot.id}`).toBe(false);
        }
      }
      for (const npc of AMBIENT_NPCS) {
        for (const other of AMBIENT_NPCS) {
          if (npc === other) continue;
          const distance = Math.hypot(npc.x - other.x, npc.z - other.z);
          expect(distance).toBeGreaterThan((npc.radius + other.radius) * 0.75);
        }
        for (const story of NPCS) {
          const distance = Math.hypot(npc.x - story.x, npc.z - story.z);
          expect(distance, `${npc.id} ↔ ${story.id}`).toBeGreaterThan(4.5);
        }
      }
    });
  });
  ```

  `tests/interaction.test.ts`:

  ```ts
  import { describe, expect, it } from 'vitest';
  import { AMBIENT_NPCS } from '../src/data/ambientNpcs';
  import { NPCS } from '../src/data/npcs';
  import { PLOT_DEFS, SQUARE, SPAWN_POSITION } from '../src/data/plots';
  import type { PlotState } from '../src/data/types';
  import { computeNearby, sameNearby } from '../src/systems/interaction';

  function emptyPlots(): Record<string, PlotState> {
    const plots: Record<string, PlotState> = {};
    for (const plot of PLOT_DEFS) {
      plots[plot.id] = { ownerId: null, business: null };
    }
    return plots;
  }

  function near(x: number, z: number, stage = 3): ReturnType<typeof computeNearby> {
    return computeNearby({
      x,
      z,
      plots: emptyPlots(),
      questStage: stage,
      workshopChoice: 'restore',
    });
  }

  describe('computeNearby с именными NPC', () => {
    it('выбирает ближайшего именного NPC с подписью «поговорить»', () => {
      for (const npc of AMBIENT_NPCS) {
        const result = near(npc.x + 0.6, npc.z);
        expect(result?.kind).toBe('ambientNpc');
        expect(result?.npcId).toBe(npc.id);
        expect(result?.label).toBe(`${npc.name} · поговорить`);
      }
    });

    it('sameNearby учитывает npcId', () => {
      const klava = { kind: 'ambientNpc' as const, npcId: 'klava', label: 'Клава · поговорить' };
      const egor = { kind: 'ambientNpc' as const, npcId: 'egor', label: 'Егор · поговорить' };
      expect(sameNearby(klava, { ...klava })).toBe(true);
      expect(sameNearby(klava, { ...egor, label: klava.label })).toBe(false);
      expect(sameNearby(klava, egor)).toBe(false);
      expect(sameNearby(klava, null)).toBe(false);
    });

    it('сюжетные кандидаты и спавн не сломаны', () => {
      const nikita = NPCS.find((npc) => npc.id === 'nikita')!;
      expect(near(nikita.x, nikita.z, 0)).toMatchObject({ kind: 'nikita' });
      const marina = NPCS.find((npc) => npc.id === 'marina')!;
      expect(near(marina.x + 1, marina.z)).toMatchObject({ kind: 'marina' });
      const spawn = near(SPAWN_POSITION.x, SPAWN_POSITION.z);
      expect(spawn === null || spawn.kind !== 'ambientNpc').toBe(true);
    });
  });
  ```

- [ ] **Step 2: Запустить тесты — убедиться, что падают**

  Run: `npx vitest run tests/ambientNpcs.test.ts tests/interaction.test.ts`
  Expected: FAIL — нет `src/data/ambientNpcs.ts`, `ambientNpc` не входит в `NearbyKind`.

- [ ] **Step 3: Создать `src/data/ambientNpcs.ts`**

  ```ts
  export type AmbientNpcId = 'klava' | 'egor' | 'semyon' | 'tikhon' | 'liza' | 'fedor';

  export type AmbientAccessory =
    | 'kerchief'
    | 'beard'
    | 'rod'
    | 'staff'
    | 'strawHat'
    | 'apron';

  export interface AmbientLook {
    build: 'slim' | 'stout' | 'tall';
    shirt: number;
    pants: number;
    hair: number;
    skin: number;
    accessory: AmbientAccessory;
  }

  export interface AmbientNpcDef {
    id: AmbientNpcId;
    name: string;
    role: string;
    x: number;
    z: number;
    yaw: number;
    radius: number;
    look: AmbientLook;
    lines: string[];
  }

  export const AMBIENT_NPCS: AmbientNpcDef[] = [
    {
      id: 'klava',
      name: 'Клава',
      role: 'торговка',
      x: -9.4,
      z: -74.4,
      yaw: 2.35,
      radius: 2.9,
      look: {
        build: 'stout',
        shirt: 0xef7d6a,
        pants: 0x6e452c,
        hair: 0x6b3b22,
        skin: 0xf2c9a0,
        accessory: 'kerchief',
      },
      lines: [
        'Овощи свежие, с грядки! Покупатели нынче привередливые, но берут.',
        'Слышала, на западной улице новый дом ставят. Деревня растёт!',
        'К обеду всё разберут, так что выбирайте, пока есть.',
      ],
    },
    {
      id: 'egor',
      name: 'Егор',
      role: 'староста',
      x: -2.2,
      z: -80.4,
      yaw: 0.15,
      radius: 2.8,
      look: {
        build: 'tall',
        shirt: 0x2fa7a0,
        pants: 0x3d3a35,
        hair: 0x8d8d8d,
        skin: 0xe8b98d,
        accessory: 'beard',
      },
      lines: [
        'Порядок в деревне — прежде всего. Доска объявлений всегда актуальна.',
        'Налоги собираем вовремя, зато и дороги чинятся, и фонари горят.',
        'Ты, я вижу, человек хозяйственный. Держи площадь в чистоте.',
      ],
    },
    {
      id: 'semyon',
      name: 'Семён',
      role: 'рыбак',
      x: -36.4,
      z: 94.1,
      yaw: 1.2,
      radius: 2.8,
      look: {
        build: 'slim',
        shirt: 0x4f7fa8,
        pants: 0x4a5a66,
        hair: 0x4c4038,
        skin: 0xe3b185,
        accessory: 'rod',
      },
      lines: [
        'Клёв сегодня вялый. То ли дело к вечеру — поплавок так и пляшет.',
        'Озеро кормит и деревню, и уток. Главное — сетей лишних не ставить.',
        'Погода шепчет: к утру туман с воды поднимется.',
      ],
    },
    {
      id: 'tikhon',
      name: 'Тихон',
      role: 'пастух',
      x: -88.2,
      z: 34.4,
      yaw: 0.4,
      radius: 3,
      look: {
        build: 'stout',
        shirt: 0xd9c08c,
        pants: 0x5b4a36,
        hair: 0x9a8f7a,
        skin: 0xdfae82,
        accessory: 'staff',
      },
      lines: [
        'Овечки — народ спокойный, лишь бы трава была сочная да загон крепкий.',
        'На дальних лугах трава по пояс. Самое время стадо перегонять.',
        'Пёс мой двор сторожит, а я за стадом приглядываю.',
      ],
    },
    {
      id: 'liza',
      name: 'Лиза',
      role: 'садовница',
      x: -16.6,
      z: -43.4,
      yaw: 1.55,
      radius: 2.6,
      look: {
        build: 'slim',
        shirt: 0x8fbf6a,
        pants: 0x7a5c3e,
        hair: 0x9e5a2a,
        skin: 0xf4d0aa,
        accessory: 'strawHat',
      },
      lines: [
        'Клумбы любят руки, а не спешку. Поливаю утром и вечером.',
        'В этом сезоне бархатцы удались на славу — смотрите, какие яркие!',
        'Если увидите бабочек, знайте: это мои цветы их приманили.',
      ],
    },
    {
      id: 'fedor',
      name: 'Фёдор',
      role: 'мастеровой',
      x: -65.4,
      z: -82.6,
      yaw: 1.7,
      radius: 2.9,
      look: {
        build: 'tall',
        shirt: 0xa86b42,
        pants: 0x4e3b2b,
        hair: 0x3a2c22,
        skin: 0xddab7c,
        accessory: 'apron',
      },
      lines: [
        'Инструмент любит порядок. Молоток, пила, рубанок — всё под рукой.',
        'Мастерскую деда подлатать — святое дело, тут каждая доска помнит хозяина.',
        'Стройка спорится, когда доски сухие, а руки твёрдые.',
      ],
    },
  ];

  export const AMBIENT_NPC_BY_ID: Map<string, AmbientNpcDef> = new Map(
    AMBIENT_NPCS.map((npc) => [npc.id, npc]),
  );

  export function nextAmbientLine(
    current: number | null | undefined,
    count: number,
  ): number {
    if (count <= 0) return 0;
    if (typeof current !== 'number' || current < 0) return 0;
    return (Math.floor(current) + 1) % count;
  }
  ```

  Позиции проверены по коллайдерам: Клава у телеги `(-6,-77)` (сама в `(-9.4,-74.4)`), Егор перед ратушей `(0,-86)` в стороне от Марины `(8,-80)`, Семён на причале, Тихон у входа в загон, Лиза у клумбы `(-19,-45)`, Фёдор с запада от мастерской вне участка `p18`.

- [ ] **Step 4: Расширить типы** `src/data/types.ts`

  ```ts
  export type NearbyKind =
    | 'none'
    | 'plot'
    | 'nikita'
    | 'marina'
    | 'workshop'
    | 'npc_cafe'
    | 'npc_hotel'
    | 'clinic'
    | 'ambientNpc';

  export interface Nearby {
    kind: NearbyKind;
    plotId?: string;
    npcId?: string;
    label: string;
  }
  ```

- [ ] **Step 5: Обновить `src/systems/interaction.ts`**

  - Импортировать `AMBIENT_NPCS` из `../data/ambientNpcs`.
  - В `Candidate` добавить `npcId?: string;`.
  - После кандидата `clinic` (до цикла выбора) добавить:

    ```ts
    for (const npc of AMBIENT_NPCS) {
      candidates.push({
        kind: 'ambientNpc',
        npcId: npc.id,
        x: npc.x,
        z: npc.z,
        radius: npc.radius,
        label: `${npc.name} · поговорить`,
      });
    }
    ```

  - В возвращаемом объекте добавить `npcId: best.npcId`.
  - В `sameNearby` сравнивать ещё `a.npcId === b.npcId`.

  Существующие кандидаты, их радиусы, подписи и приоритет по расстоянию не менять.

- [ ] **Step 6: Проверка и коммит**

  Run: `npx vitest run tests/ambientNpcs.test.ts tests/interaction.test.ts`, затем `npm test` и `npx tsc --noEmit`.
  Expected: новые тесты зелёные, 150 старых тестов зелёные.
  Commit: `feat: add ambient NPC data and nearby interaction`

### Task 4: Загрузчик и нормализация мировых ассетов

**Files:**
- Create: `src/game/assets/worldAssets.ts`

**Interfaces:**
- Consumes: `MODEL_ASSETS`, `SPRITE_ASSETS`, `MODEL_BY_ID`, `assetUrl`, типы `AssetCategory`, `ModelAssetDef` из `manifest.ts`; `toonMaterial`, `toonGradient` из `scene/materials.ts`; `PALETTE` из `scene/palette.ts`.
- Produces:
  - `WorldTemplate { id: string; category: AssetCategory; geometry: BufferGeometry; size: Vector3; materialKind: 'kaykit' | 'kenney'; }`
  - `WorldSpriteTemplate { id: string; texture: Texture; material: MeshToonMaterial; }`
  - `WorldAssetLibrary { templates: Map<string, WorldTemplate>; sprites: WorldSpriteTemplate[]; kaykitMaterial: MeshToonMaterial; kenneyMaterial: MeshToonMaterial; farMaterial: MeshToonMaterial; assetsLoaded: number; fallback: boolean; }`
  - `windTimeUniform: { value: number }`
  - `loadWorldAssets(): Promise<WorldAssetLibrary>` — кэшированный синглтон-промис, никогда не отклоняется; ошибки только `console.warn`.

- [ ] **Step 1: Создать `src/game/assets/worldAssets.ts`**

  ```ts
  import {
    BufferGeometry,
    Color,
    CylinderGeometry,
    DodecahedronGeometry,
    DoubleSide,
    Float32BufferAttribute,
    Group,
    IcosahedronGeometry,
    LoadingManager,
    Mesh,
    MeshToonMaterial,
    Object3D,
    SRGBColorSpace,
    SphereGeometry,
    Texture,
    TextureLoader,
    Vector3,
    BoxGeometry,
    ConeGeometry,
  } from 'three';
  import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
  import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
  import {
    MODEL_ASSETS,
    MODEL_BY_ID,
    SPRITE_ASSETS,
    assetUrl,
    type AssetCategory,
    type ModelAssetDef,
  } from './manifest';
  import { toonMaterial } from '../scene/materials';
  import { PALETTE } from '../scene/palette';

  export interface WorldTemplate {
    id: string;
    category: AssetCategory;
    geometry: BufferGeometry;
    size: Vector3;
    materialKind: 'kaykit' | 'kenney';
  }

  export interface WorldSpriteTemplate {
    id: string;
    texture: Texture;
    material: MeshToonMaterial;
  }

  export interface WorldAssetLibrary {
    templates: Map<string, WorldTemplate>;
    sprites: WorldSpriteTemplate[];
    kaykitMaterial: MeshToonMaterial;
    kenneyMaterial: MeshToonMaterial;
    farMaterial: MeshToonMaterial;
    assetsLoaded: number;
    fallback: boolean;
  }

  export const windTimeUniform: { value: number } = { value: 0 };

  const SPRITE_SCALE = 0.9;

  const KENNEY_PALETTE: Record<string, number> = {
    wood: PALETTE.wood,
    woodDark: PALETTE.woodDark,
    woodBark: PALETTE.wood,
    woodBarkDark: PALETTE.woodDark,
    woodInner: PALETTE.wall,
    woodBirch: PALETTE.wallWhite,
    stone: PALETTE.stone,
    stoneDark: PALETTE.stoneDark,
    grass: PALETTE.grass,
    leafsGreen: PALETTE.grassDark,
    leafsDark: PALETTE.grassDark,
    leafsFall: PALETTE.mustard,
    dirt: PALETTE.dirtDark,
    _defaultMat: PALETTE.wallWhite,
    colorRed: PALETTE.coral,
    colorWhite: PALETTE.wallWhite,
    colorYellow: PALETTE.mustard,
    colorPurple: 0x9b7fe0,
    colorTan: PALETTE.dirt,
  };

  const FALLBACK_COLORS: Record<AssetCategory, number> = {
    tree: PALETTE.grassDark,
    pine: 0x3f6f4a,
    dryTree: PALETTE.woodDark,
    bush: PALETTE.grass,
    rock: PALETTE.stoneDark,
    grass: PALETTE.grassLight,
    flower: PALETTE.coral,
    mushroom: PALETTE.coral,
    log: PALETTE.wood,
    stump: PALETTE.wood,
    fence: PALETTE.wood,
    crop: PALETTE.mustard,
    prop: PALETTE.woodDark,
  };

  function applyWindShader(material: MeshToonMaterial, strength = 1): void {
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uWindTime = windTimeUniform;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform float uWindTime;
          attribute float aSway;`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          #ifdef USE_INSTANCING
            float windX = instanceMatrix[3].x;
            float windZ = instanceMatrix[3].z;
          #else
            float windX = modelMatrix[3].x;
            float windZ = modelMatrix[3].z;
          #endif
          float windPhase = uWindTime * 1.7 + windX * 0.31 + windZ * 0.23;
          float windAmp = ${strength.toFixed(2)};
          transformed.x += aSway * sin(windPhase) * 0.11 * windAmp;
          transformed.z += aSway * cos(windPhase * 0.77 + 1.3) * 0.07 * windAmp;`,
        );
    };
    material.customProgramCacheKey = () => `valley-wind-${strength}`;
    material.userData.shared = true;
  }

  function nonIndexed(geometry: BufferGeometry): BufferGeometry {
    return geometry.index ? geometry.toNonIndexed() : geometry.clone();
  }

  function fillColor(geometry: BufferGeometry, color: Color): void {
    const count = geometry.getAttribute('position').count;
    const data = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      data[i * 3] = color.r;
      data[i * 3 + 1] = color.g;
      data[i * 3 + 2] = color.b;
    }
    geometry.setAttribute('color', new Float32BufferAttribute(data, 3));
  }

  function fillUv(geometry: BufferGeometry): void {
    const count = geometry.getAttribute('position').count;
    if (!geometry.getAttribute('uv')) {
      geometry.setAttribute('uv', new Float32BufferAttribute(new Float32Array(count * 2), 2));
    }
  }

  function swayFactor(category: AssetCategory): number {
    if (category === 'tree' || category === 'pine' || category === 'dryTree' || category === 'grass') {
      return 1;
    }
    if (category === 'bush') return 0.75;
    if (category === 'flower' || category === 'crop' || category === 'mushroom') return 0.35;
    return 0;
  }

  function addSway(geometry: BufferGeometry, category: AssetCategory): void {
    geometry.computeBoundingBox();
    const box = geometry.boundingBox!;
    const height = Math.max(0.001, box.max.y - box.min.y);
    const position = geometry.getAttribute('position');
    const factor = swayFactor(category);
    const data = new Float32Array(position.count);
    for (let i = 0; i < position.count; i += 1) {
      const t = Math.min(1, Math.max(0, (position.getY(i) - box.min.y) / height));
      data[i] = factor * t * t;
    }
    geometry.setAttribute('aSway', new Float32BufferAttribute(data, 1));
  }

  function stripAttributes(
    geometry: BufferGeometry,
    keepUv: boolean,
  ): BufferGeometry {
    const g = nonIndexed(geometry);
    for (const name of Object.keys(g.attributes)) {
      if (name === 'position' || name === 'normal') continue;
      if (keepUv && name === 'uv') continue;
      g.deleteAttribute(name);
    }
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    if (keepUv) fillUv(g);
    return g;
  }

  function normalize(
    geometry: BufferGeometry,
    def: ModelAssetDef,
    category: AssetCategory,
  ): { geometry: BufferGeometry; size: Vector3 } {
    geometry.computeBoundingBox();
    const raw = geometry.boundingBox!;
    const centerX = (raw.min.x + raw.max.x) / 2;
    const centerZ = (raw.min.z + raw.max.z) / 2;
    geometry.translate(-centerX, -raw.min.y, -centerZ);
    geometry.scale(def.scale, def.scale, def.scale);
    geometry.computeBoundingBox();
    const box = geometry.boundingBox!;
    addSway(geometry, category);
    return {
      geometry,
      size: new Vector3(
        box.max.x - box.min.x,
        box.max.y - box.min.y,
        box.max.z - box.min.z,
      ),
    };
  }

  function materialColor(mesh: Mesh): Color {
    const raw = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    const record = raw as { name?: string; color?: Color };
    const mapped = record.name ? KENNEY_PALETTE[record.name] : undefined;
    if (mapped !== undefined) return new Color(mapped);
    return record.color ? record.color.clone() : new Color(PALETTE.wallWhite);
  }

  function flattenGltf(
    root: Object3D,
    keepUv: boolean,
    colorFor: (mesh: Mesh) => Color,
  ): BufferGeometry {
    root.updateMatrixWorld(true);
    const parts: BufferGeometry[] = [];
    root.traverse((object) => {
      const mesh = object as Mesh;
      if (!mesh.isMesh) return;
      const base = stripAttributes(mesh.geometry, keepUv);
      base.applyMatrix4(mesh.matrixWorld);
      fillColor(base, colorFor(mesh));
      parts.push(base);
    });
    if (parts.length === 0) throw new Error('В модели нет мешей');
    const merged = mergeGeometries(parts, false);
    for (const part of parts) part.dispose();
    if (!merged) throw new Error('Не удалось объединить геометрию модели');
    return merged;
  }

  async function loadKaykit(
    def: ModelAssetDef,
    loader: GLTFLoader,
  ): Promise<BufferGeometry> {
    const url = assetUrl(def.path);
    const response = await fetch(url);
    if (!response.ok) throw new Error(`HTTP ${response.status} для ${def.path}`);
    const json = (await response.json()) as Record<string, any>;
    delete json.images;
    delete json.textures;
    delete json.samplers;
    if (Array.isArray(json.materials)) {
      for (const material of json.materials) {
        if (material.pbrMetallicRoughness) {
          delete material.pbrMetallicRoughness.baseColorTexture;
        }
      }
    }
    const basePath = url.slice(0, url.lastIndexOf('/') + 1);
    const gltf = await new Promise<{ scene: Group }>((resolve, reject) => {
      loader.parse(JSON.stringify(json), basePath, resolve, reject);
    });
    return flattenGltf(gltf.scene, true, () => new Color(0xffffff));
  }

  async function loadKenney(
    def: ModelAssetDef,
    loader: GLTFLoader,
  ): Promise<BufferGeometry> {
    const gltf = await loader.loadAsync(assetUrl(def.path));
    return flattenGltf(gltf.scene, false, materialColor);
  }

  function fallbackGeometry(category: AssetCategory): BufferGeometry {
    const parts: BufferGeometry[] = [];
    const add = (
      geometry: BufferGeometry,
      color: number,
      x = 0,
      y = 0,
      z = 0,
      sx = 1,
      sy = 1,
      sz = 1,
    ): void => {
      const g = stripAttributes(geometry, false);
      g.scale(sx, sy, sz);
      g.translate(x, y, z);
      fillColor(g, new Color(color));
      parts.push(g);
      geometry.dispose();
    };
    const green = FALLBACK_COLORS[category];
    if (category === 'tree') {
      add(new CylinderGeometry(0.14, 0.22, 1.7, 5), PALETTE.woodDark, 0, 0.85, 0);
      add(new IcosahedronGeometry(1, 0), green, 0, 2.5, 0, 1, 1.1, 1);
    } else if (category === 'pine') {
      add(new CylinderGeometry(0.12, 0.18, 1.4, 5), PALETTE.woodDark, 0, 0.7, 0);
      add(new ConeGeometry(0.95, 1.8, 6), 0x3f6f4a, 0, 2.1, 0);
      add(new ConeGeometry(0.65, 1.4, 6), 0x4a7d55, 0, 3.1, 0);
    } else if (category === 'dryTree') {
      add(new CylinderGeometry(0.1, 0.18, 2.2, 5), PALETTE.woodDark, 0, 1.1, 0);
      add(new BoxGeometry(0.9, 0.09, 0.09), PALETTE.woodDark, 0.3, 1.9, 0);
      add(new BoxGeometry(0.08, 0.08, 0.8), PALETTE.woodDark, 0, 2.1, 0.25);
    } else if (category === 'bush') {
      add(new IcosahedronGeometry(0.65, 0), green, 0, 0.5, 0, 1, 0.85, 1);
    } else if (category === 'rock') {
      add(new DodecahedronGeometry(0.6, 0), green, 0, 0.4, 0, 1, 0.8, 1);
    } else if (category === 'grass' || category === 'flower' || category === 'crop') {
      add(new ConeGeometry(0.24, 0.6, 4), green, 0, 0.3, 0);
      if (category === 'flower') add(new SphereGeometry(0.1, 5, 4), PALETTE.coral, 0, 0.66, 0);
      if (category === 'crop') add(new SphereGeometry(0.2, 6, 4), PALETTE.mustard, 0, 0.35, 0);
    } else if (category === 'mushroom') {
      add(new CylinderGeometry(0.08, 0.1, 0.3, 5), PALETTE.wallWhite, 0, 0.15, 0);
      add(new SphereGeometry(0.2, 6, 4), PALETTE.coral, 0, 0.34, 0, 1, 0.6, 1);
    } else if (category === 'log' || category === 'stump') {
      add(new CylinderGeometry(0.25, 0.25, category === 'log' ? 1.1 : 0.5, 6), green, 0, 0.25, 0, 1, 1, 1);
    } else if (category === 'fence') {
      add(new BoxGeometry(1.0, 0.35, 0.1), green, 0, 0.2, 0);
    } else {
      add(new BoxGeometry(0.5, 0.6, 0.5), green, 0, 0.3, 0);
    }
    const merged = mergeGeometries(parts, false)!;
    for (const part of parts) part.dispose();
    return merged;
  }

  function fallbackTemplate(def: ModelAssetDef): WorldTemplate {
    const raw = fallbackGeometry(def.category);
    const { geometry, size } = normalize(raw, { ...def, scale: 1 }, def.category);
    return { id: def.id, category: def.category, geometry, size, materialKind: 'kenney' };
  }

  let libraryPromise: Promise<WorldAssetLibrary> | null = null;

  async function buildLibrary(): Promise<WorldAssetLibrary> {
    const manager = new LoadingManager();
    const gltfLoader = new GLTFLoader(manager);
    const textureLoader = new TextureLoader(manager);
    const templates = new Map<string, WorldTemplate>();
    const sprites: WorldSpriteTemplate[] = [];
    let assetsLoaded = 0;
    let fallback = false;

    const atlas = await textureLoader.loadAsync(
      assetUrl('world/models/kaykit/forest_texture.png'),
    ).catch((error: unknown) => {
      console.warn('[worldAssets] не загружен атлас KayKit:', error);
      fallback = true;
      return null as Texture | null;
    });
    if (atlas) {
      atlas.colorSpace = SRGBColorSpace;
      atlas.name = 'kaykit-forest-atlas';
    }

    const kaykitMaterial = toonMaterial(0xffffff, { map: atlas });
    kaykitMaterial.vertexColors = true;
    if (atlas) applyWindShader(kaykitMaterial);
    else kaykitMaterial.userData.shared = true;

    const kenneyMaterial = toonMaterial(0xffffff);
    kenneyMaterial.vertexColors = true;
    applyWindShader(kenneyMaterial);

    const farMaterial = toonMaterial(0xffffff);
    farMaterial.vertexColors = true;
    farMaterial.flatShading = true;
    farMaterial.userData.shared = true;

    for (const def of MODEL_ASSETS) {
      const isKaykit = def.path.includes('/kaykit/');
      if (isKaykit && !atlas) {
        templates.set(def.id, fallbackTemplate(def));
        fallback = true;
        continue;
      }
      try {
        const raw = isKaykit
          ? await loadKaykit(def, gltfLoader)
          : await loadKenney(def, gltfLoader);
        const { geometry, size } = normalize(raw, def, def.category);
        templates.set(def.id, {
          id: def.id,
          category: def.category,
          geometry,
          size,
          materialKind: isKaykit ? 'kaykit' : 'kenney',
        });
        assetsLoaded += 1;
      } catch (error) {
        console.warn(`[worldAssets] модель ${def.id} не загружена, используется fallback:`, error);
        templates.set(def.id, fallbackTemplate(def));
        fallback = true;
      }
    }

    for (const def of SPRITE_ASSETS) {
      try {
        const texture = await textureLoader.loadAsync(assetUrl(def.path));
        texture.colorSpace = SRGBColorSpace;
        const material = toonMaterial(0xffffff, {
          map: texture,
          side: DoubleSide,
        });
        material.alphaTest = 0.5;
        material.transparent = false;
        applyWindShader(material, 1.25);
        sprites.push({ id: def.id, texture, material });
        assetsLoaded += 1;
      } catch (error) {
        console.warn(`[worldAssets] спрайт ${def.id} не загружен:`, error);
        fallback = true;
      }
    }

    return {
      templates,
      sprites,
      kaykitMaterial,
      kenneyMaterial,
      farMaterial,
      assetsLoaded,
      fallback,
    };
  }

  export function loadWorldAssets(): Promise<WorldAssetLibrary> {
    if (!libraryPromise) {
      libraryPromise = buildLibrary().catch((error: unknown) => {
        console.warn('[worldAssets] загрузка ассетов не удалась, полный fallback:', error);
        const templates = new Map<string, WorldTemplate>();
        for (const def of MODEL_ASSETS) templates.set(def.id, fallbackTemplate(def));
        const kenneyMaterial = toonMaterial(0xffffff);
        kenneyMaterial.vertexColors = true;
        kenneyMaterial.userData.shared = true;
        const farMaterial = toonMaterial(0xffffff);
        farMaterial.vertexColors = true;
        farMaterial.flatShading = true;
        farMaterial.userData.shared = true;
        const kaykitMaterial = toonMaterial(0xffffff);
        kaykitMaterial.vertexColors = true;
        kaykitMaterial.userData.shared = true;
        return {
          templates,
          sprites: [],
          kaykitMaterial,
          kenneyMaterial,
          farMaterial,
          assetsLoaded: 0,
          fallback: true,
        };
      });
    }
    return libraryPromise;
  }

  export { SPRITE_SCALE, MODEL_BY_ID };
  ```

  Для `Texture`/`MeshToonMaterial`/`BoxGeometry` и т.п. использовать импорт как есть (в проекте `verbatimModuleSyntax` выключен); при желании вынести типы через `import type`.

- [ ] **Step 2: Проверка типов**

  Run: `npx tsc --noEmit`, затем `npm test`.
  Expected: без ошибок типов, 150 старых тестов + тесты Task 1–3 зелёные.

  Примечание по типам: `GLTFLoader.parse` в @types/three принимает `(data: string | ArrayBuffer, path: string, onLoad: (gltf: GLTF) => void, onError?: (event: unknown) => void)`. Если `resolve` не подходит по сигнатуре, обернуть: `(gltf) => resolve(gltf)` и `(event) => reject(event)`.

- [ ] **Step 3: Коммит**

  Commit: `feat: add cached world asset loader with toon materials and fallback`

### Task 5: Детерминированная расстановка природы по чанкам

**Files:**
- Create: `src/game/world/placement.ts`
- Test: `tests/placement.test.ts`

**Interfaces:**
- Consumes: `PLOT_DEFS`, `SQUARE`, `TOWN_HALL_POSITION`, `WORKSHOP_POSITION`, `NPC_CAFE_POSITION`, `NPC_HOTEL_POSITION`, `CLINIC_POSITION`, `plotAabb`; `BRIDGE`, `LAKE`, `PLATFORMS`, `ROADS`, `WATER_LEVEL`, `WORLD_BOUNDS`; `terrainHeightAt`, `isShallowWaterAt`; `MODEL_BY_ID`, `SPRITE_ASSETS`.
- Produces:
  - `CHUNK_SIZE = 36`, `CHUNK_GRID = 7`, `CHUNK_COUNT = 49`
  - `ChunkCoord { cx: number; cz: number; index: number }`
  - `chunkIndexFor(x: number, z: number): ChunkCoord`
  - `chunkCenter(cx: number, cz: number): { x: number; z: number }`
  - `chunkCenterFor(x: number, z: number): { x: number; z: number }`
  - `chunkCoordOf(index: number): ChunkCoord`
  - `rngFactory(seed: number): () => number`
  - `distanceToRoads(x: number, z: number): number`
  - `isOpenGround(x: number, z: number, margin?: number): boolean`
  - `Placement { templateId: string; x: number; y: number; z: number; rotation: number; scale: number; }`
  - `ChunkPlacement { cx; cz; index; trees: Placement[]; bushes: Placement[]; rocks: Placement[]; deco: Placement[]; lilies: Placement[]; sprites: Placement[]; grassBase: Placement[]; grassExtra: Placement[]; }`
  - `generateWorldPlacement(): ChunkPlacement[]` (кэшированный детерминированный результат), `resetPlacementCache()` для тестов.

- [ ] **Step 1: Написать падающий тест** `tests/placement.test.ts`

  ```ts
  import { beforeEach, describe, expect, it } from 'vitest';
  import {
    CHUNK_COUNT,
    CHUNK_GRID,
    CHUNK_SIZE,
    chunkCenter,
    chunkCoordOf,
    chunkIndexFor,
    distanceToRoads,
    generateWorldPlacement,
    isOpenGround,
    resetPlacementCache,
    rngFactory,
    type ChunkPlacement,
  } from '../src/game/world/placement';
  import { MODEL_BY_ID, SPRITE_ASSETS } from '../src/game/assets/manifest';
  import { PLOT_DEFS, SPAWN_POSITION } from '../src/data/plots';
  import { ROADS, WORLD_BOUNDS } from '../src/data/world';
  import { terrainHeightAt } from '../src/game/world/heightfield';

  const all = (chunks: ChunkPlacement[]) => {
    const lists = {
      trees: [] as ChunkPlacement['trees'],
      bushes: [] as ChunkPlacement['bushes'],
      rocks: [] as ChunkPlacement['rocks'],
      deco: [] as ChunkPlacement['deco'],
      lilies: [] as ChunkPlacement['lilies'],
      sprites: [] as ChunkPlacement['sprites'],
      grassBase: [] as ChunkPlacement['grassBase'],
      grassExtra: [] as ChunkPlacement['grassExtra'],
    };
    for (const chunk of chunks) {
      for (const key of Object.keys(lists) as Array<keyof typeof lists>) {
        lists[key].push(...chunk[key]);
      }
    }
    return lists;
  };

  describe('чанковая сетка', () => {
    it('7×7 = 49 чанков, индексация с ограничением по краям', () => {
      expect(CHUNK_SIZE).toBe(36);
      expect(CHUNK_GRID).toBe(7);
      expect(CHUNK_COUNT).toBe(49);
      expect(chunkIndexFor(WORLD_BOUNDS.minX, WORLD_BOUNDS.minZ)).toEqual({ cx: 0, cz: 0, index: 0 });
      expect(chunkIndexFor(WORLD_BOUNDS.maxX, WORLD_BOUNDS.maxZ)).toEqual({ cx: 6, cz: 6, index: 48 });
      expect(chunkIndexFor(-999, -999)).toEqual({ cx: 0, cz: 0, index: 0 });
      expect(chunkIndexFor(999, 999)).toEqual({ cx: 6, cz: 6, index: 48 });
      for (let cz = 0; cz < 7; cz += 1) {
        for (let cx = 0; cx < 7; cx += 1) {
          const { x, z } = chunkCenter(cx, cz);
          expect(chunkIndexFor(x, z)).toEqual({ cx, cz, index: cz * 7 + cx });
        }
      }
      const seen = new Set<number>();
      for (let i = 0; i < CHUNK_COUNT; i += 1) {
        const coord = chunkCoordOf(i);
        seen.add(coord.index);
        expect(chunkIndexFor(chunkCenter(coord.cx, coord.cz).x, chunkCenter(coord.cx, coord.cz).z).index).toBe(i);
      }
      expect(seen.size).toBe(49);
    });
  });

  describe('rngFactory и isOpenGround', () => {
    it('mulberry32 детерминирован и независим от seed', () => {
      const a = rngFactory(123);
      const b = rngFactory(123);
      const c = rngFactory(124);
      const seqA = Array.from({ length: 5 }, () => a());
      const seqB = Array.from({ length: 5 }, () => b());
      expect(seqA).toEqual(seqB);
      expect(seqA[0]).toBeGreaterThanOrEqual(0);
      expect(seqA[0]).toBeLessThan(1);
      expect(seqA).not.toEqual(Array.from({ length: 5 }, () => c()));
    });

    it('запрещает площадь, дороги, участки, воду, платформы и край мира', () => {
      expect(isOpenGround(SPAWN_POSITION.x, SPAWN_POSITION.z)).toBe(false);
      const [rx, rz] = ROADS[0].points[0];
      expect(distanceToRoads(rx, rz)).toBeLessThanOrEqual(0);
      expect(isOpenGround(rx, rz)).toBe(false);
      for (const plot of PLOT_DEFS.slice(0, 6)) {
        expect(isOpenGround(plot.x, plot.z)).toBe(false);
      }
      expect(isOpenGround(-80, 88)).toBe(false);
      expect(isOpenGround(WORLD_BOUNDS.minX + 1, 0)).toBe(false);
      let open = 0;
      for (let x = -100; x <= 100; x += 10) {
        for (let z = -130; z <= 100; z += 10) {
          if (isOpenGround(x, z, 0.5)) open += 1;
        }
      }
      expect(open).toBeGreaterThan(60);
    });
  });

  describe('generateWorldPlacement', () => {
    beforeEach(() => resetPlacementCache());

    it('детерминирована и укладывается в диапазоны спеки', () => {
      const first = generateWorldPlacement();
      resetPlacementCache();
      const second = generateWorldPlacement();
      expect(JSON.stringify(first)).toBe(JSON.stringify(second));
      expect(first.length).toBe(49);
      const lists = all(first);
      expect(lists.trees.length).toBeGreaterThanOrEqual(320);
      expect(lists.trees.length).toBeLessThanOrEqual(400);
      expect(lists.bushes.length).toBeGreaterThanOrEqual(150);
      expect(lists.bushes.length).toBeLessThanOrEqual(200);
      expect(lists.rocks.length).toBeGreaterThanOrEqual(80);
      expect(lists.rocks.length).toBeLessThanOrEqual(120);
      expect(lists.grassBase.length).toBeGreaterThanOrEqual(7000);
      expect(lists.grassBase.length).toBeLessThanOrEqual(10000);
      expect(lists.grassExtra.length).toBeGreaterThan(0);
      expect(lists.grassExtra.length).toBeLessThanOrEqual(Math.ceil(lists.grassBase.length * 0.45));
      expect(lists.sprites.length).toBeGreaterThan(200);
      const spriteIds = new Set(lists.sprites.map((item) => item.templateId));
      expect(spriteIds.size).toBeGreaterThanOrEqual(8);
      expect(spriteIds.size).toBeLessThanOrEqual(12);
      expect(lists.deco.length).toBeGreaterThan(250);
      expect(lists.lilies.length).toBeGreaterThan(20);
    });

    it('все объекты внутри мира, на земле, в своём чанке и из манифеста', () => {
      const chunks = generateWorldPlacement();
      const lists = all(chunks);
      const spriteIds = new Set(SPRITE_ASSETS.map((item) => item.id));
      const groundKinds: Array<[string, ChunkPlacement['trees']]> = [
        ['trees', lists.trees],
        ['bushes', lists.bushes],
        ['rocks', lists.rocks],
        ['deco', lists.deco],
        ['sprites', lists.sprites],
        ['grassBase', lists.grassBase],
        ['grassExtra', lists.grassExtra],
      ];
      for (const [label, list] of groundKinds) {
        for (const item of list) {
          expect(item.x, label).toBeGreaterThanOrEqual(WORLD_BOUNDS.minX);
          expect(item.x, label).toBeLessThanOrEqual(WORLD_BOUNDS.maxX);
          expect(item.z, label).toBeGreaterThanOrEqual(WORLD_BOUNDS.minZ);
          expect(item.z, label).toBeLessThanOrEqual(WORLD_BOUNDS.maxZ);
          const isSprite = spriteIds.has(item.templateId);
          if (!isSprite) expect(MODEL_BY_ID.has(item.templateId), item.templateId).toBe(true);
          if (label !== 'deco' || !isSprite) {
            expect(Math.abs(item.y - terrainHeightAt(item.x, item.z)), `${label}:${item.templateId}`).toBeLessThan(1e-6);
          }
          expect(item.scale).toBeGreaterThan(0);
        }
      }
      for (const chunk of chunks) {
        for (const list of [chunk.trees, chunk.bushes, chunk.rocks, chunk.deco, chunk.lilies, chunk.sprites, chunk.grassBase, chunk.grassExtra]) {
          for (const item of list) {
            const coord = chunkIndexFor(item.x, item.z);
            expect(coord.cx).toBe(chunk.cx);
            expect(coord.cz).toBe(chunk.cz);
          }
        }
      }
    });

    it('наземные объекты не попадают на площадь, воду и участки', () => {
      const lists = all(generateWorldPlacement());
      for (const item of [...lists.trees, ...lists.bushes, ...lists.rocks, ...lists.grassBase, ...lists.sprites]) {
        expect(isOpenGround(item.x, item.z, 0.15), `${item.templateId}@${item.x.toFixed(1)},${item.z.toFixed(1)}`).toBe(true);
      }
    });
  });
  ```

- [ ] **Step 2: Запустить тест — убедиться, что падает**

  Run: `npx vitest run tests/placement.test.ts`
  Expected: FAIL — модуль `placement.ts` не найден.

- [ ] **Step 3: Создать `src/game/world/placement.ts`**

  ```ts
  import { MODEL_BY_ID, SPRITE_ASSETS } from '../assets/manifest';
  import {
    CLINIC_POSITION,
    NPC_CAFE_POSITION,
    NPC_HOTEL_POSITION,
    PLOT_DEFS,
    SQUARE,
    TOWN_HALL_POSITION,
    WORKSHOP_POSITION,
    plotAabb,
  } from '../../data/plots';
  import {
    BRIDGE,
    LAKE,
    PLATFORMS,
    ROADS,
    WATER_LEVEL,
    WORLD_BOUNDS,
  } from '../../data/world';
  import {
    isShallowWaterAt,
    terrainHeightAt,
  } from './heightfield';

  export const CHUNK_SIZE = 36;
  export const CHUNK_GRID = 7;
  export const CHUNK_COUNT = CHUNK_GRID * CHUNK_GRID;

  export interface ChunkCoord {
    cx: number;
    cz: number;
    index: number;
  }

  export interface Placement {
    templateId: string;
    x: number;
    y: number;
    z: number;
    rotation: number;
    scale: number;
  }

  export interface ChunkPlacement {
    cx: number;
    cz: number;
    index: number;
    trees: Placement[];
    bushes: Placement[];
    rocks: Placement[];
    deco: Placement[];
    lilies: Placement[];
    sprites: Placement[];
    grassBase: Placement[];
    grassExtra: Placement[];
  }

  const clampCell = (value: number): number =>
    Math.min(CHUNK_GRID - 1, Math.max(0, value));

  export function chunkIndexFor(x: number, z: number): ChunkCoord {
    const cx = clampCell(Math.floor((x - WORLD_BOUNDS.minX) / CHUNK_SIZE));
    const cz = clampCell(Math.floor((z - WORLD_BOUNDS.minZ) / CHUNK_SIZE));
    return { cx, cz, index: cz * CHUNK_GRID + cx };
  }

  export function chunkCenter(cx: number, cz: number): { x: number; z: number } {
    return {
      x: WORLD_BOUNDS.minX + cx * CHUNK_SIZE + CHUNK_SIZE / 2,
      z: WORLD_BOUNDS.minZ + cz * CHUNK_SIZE + CHUNK_SIZE / 2,
    };
  }

  export function chunkCenterFor(x: number, z: number): { x: number; z: number } {
    const { cx, cz } = chunkIndexFor(x, z);
    return chunkCenter(cx, cz);
  }

  export function chunkCoordOf(index: number): ChunkCoord {
    const safe = Math.min(CHUNK_COUNT - 1, Math.max(0, Math.floor(index)));
    const cx = safe % CHUNK_GRID;
    const cz = Math.floor(safe / CHUNK_GRID);
    return { cx, cz, index: safe };
  }

  export function rngFactory(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
      state = (state + 0x6d2b79f5) | 0;
      let value = Math.imul(state ^ (state >>> 15), 1 | state);
      value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
      return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
  }

  function distanceToSegment(
    x: number, z: number, ax: number, az: number, bx: number, bz: number,
  ): number {
    const dx = bx - ax;
    const dz = bz - az;
    const lengthSq = dx * dx + dz * dz;
    const t = lengthSq === 0
      ? 0
      : Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / lengthSq));
    return Math.hypot(x - (ax + dx * t), z - (az + dz * t));
  }

  export function distanceToRoads(x: number, z: number): number {
    let best = Number.POSITIVE_INFINITY;
    for (const road of ROADS) {
      for (let i = 0; i < road.points.length - 1; i += 1) {
        const [ax, az] = road.points[i];
        const [bx, bz] = road.points[i + 1];
        best = Math.min(best, distanceToSegment(x, z, ax, az, bx, bz) - road.width / 2);
      }
    }
    return best;
  }

  export interface VillageSite { x: number; z: number; radius: number; }

  export const VILLAGE_SITES: VillageSite[] = [
    { ...TOWN_HALL_POSITION, radius: 14 },
    { ...WORKSHOP_POSITION, radius: 10 },
    { ...NPC_CAFE_POSITION, radius: 9 },
    { ...NPC_HOTEL_POSITION, radius: 10 },
    { ...CLINIC_POSITION, radius: 8 },
    { x: -112, z: 20, radius: 9 },
    { x: -118, z: -66, radius: 8 },
    { x: -35, z: 94, radius: 10 },
    { x: -92, z: 48, radius: 16 },
  ];

  export function isOpenGround(x: number, z: number, margin = 0): boolean {
    if (
      x < WORLD_BOUNDS.minX + 3 + margin ||
      x > WORLD_BOUNDS.maxX - 3 - margin ||
      z < WORLD_BOUNDS.minZ + 3 + margin ||
      z > WORLD_BOUNDS.maxZ - 3 - margin
    ) {
      return false;
    }
    if (terrainHeightAt(x, z) < WATER_LEVEL + 0.7 + margin * 0.25) return false;
    if (
      Math.abs(x - SQUARE.x) < SQUARE.width / 2 + margin &&
      Math.abs(z - SQUARE.z) < SQUARE.depth / 2 + margin
    ) {
      return false;
    }
    if (
      Math.abs(x - BRIDGE.x) < BRIDGE.width / 2 + margin &&
      Math.abs(z - BRIDGE.z) < BRIDGE.depth / 2 + margin
    ) {
      return false;
    }
    for (const plot of PLOT_DEFS) {
      const box = plotAabb(plot);
      if (
        x > box.minX - 3.2 - margin &&
        x < box.maxX + 3.2 + margin &&
        z > box.minZ - 3.2 - margin &&
        z < box.maxZ + 3.2 + margin
      ) {
        return false;
      }
    }
    for (const site of VILLAGE_SITES) {
      if (Math.hypot(x - site.x, z - site.z) < site.radius + margin) return false;
    }
    for (const platform of PLATFORMS) {
      if (
        Math.abs(x - platform.x) < platform.width / 2 + 1 + margin &&
        Math.abs(z - platform.z) < platform.depth / 2 + 1 + margin
      ) {
        return false;
      }
    }
    return distanceToRoads(x, z) > 2 + margin;
  }

  const BROADLEAF = ['Tree_1_A', 'Tree_1_B', 'Tree_1_C', 'Tree_3_A', 'Tree_3_B', 'Tree_3_C', 'Tree_4_A', 'Tree_4_B', 'Tree_4_C'];
  const PINES = ['Tree_2_A', 'Tree_2_B', 'Tree_2_C', 'Tree_2_D'];
  const DRY = ['Tree_Bare_1_A', 'Tree_Bare_2_A'];
  const BUSHES_KAYKIT = ['Bush_1_A', 'Bush_1_D', 'Bush_2_A', 'Bush_3_A', 'Bush_4_A'];
  const BUSHES_KENNEY = ['plant_bush', 'plant_bushDetailed', 'plant_bushLarge', 'plant_bushSmall', 'plant_bushTriangle'];
  const ROCKS = ['Rock_1_A', 'Rock_1_D', 'Rock_1_G', 'Rock_2_A', 'Rock_2_D', 'Rock_3_A', 'Rock_3_G'];
  const FLOWERS = [
    'flower_redA', 'flower_redB', 'flower_redC',
    'flower_yellowA', 'flower_yellowB', 'flower_yellowC',
    'flower_purpleA', 'flower_purpleB', 'flower_purpleC',
  ];
  const SMALL_GRASS = ['Grass_2_A', 'Grass_2_C', 'grass_large', 'grass_leafs', 'grass_leafsLarge'];
  const MUSHROOMS = ['mushroom_redGroup', 'mushroom_tanGroup'];
  const LOGS = ['log', 'log_large', 'log_stack', 'log_stackLarge', 'stump_round', 'stump_roundDetailed', 'stump_old'];
  const LILIES = ['lily_large', 'lily_small'];
  const SCREE_SITES = [
    [-104, -58], [-100, 68], [92, -42], [98, 62], [-58, -112],
    [36, -116], [-12, 94], [-88, -106], [72, 88], [-68, 76],
  ];
  const TREE_TARGET = 360;
  const BUSH_TARGET = 170;
  const ROCK_TARGET = 80;
  const GRASS_BASE_TARGET = 8400;
  const GRASS_EXTRA_TARGET = 3360;
  const OPEN_MARGIN = 0.15;
  let cached: ChunkPlacement[] | null = null;

  function pick<T>(random: () => number, list: T[]): T {
    return list[Math.floor(random() * list.length) % list.length];
  }

  function makePlacement(
    random: () => number,
    templateId: string,
    x: number,
    z: number,
    minScale: number,
    maxScale: number,
    y = terrainHeightAt(x, z),
  ): Placement {
    return {
      templateId,
      x,
      y,
      z,
      rotation: random() * Math.PI * 2,
      scale: minScale + random() * (maxScale - minScale),
    };
  }

  export function generateWorldPlacement(): ChunkPlacement[] {
    if (cached) return cached;
    const chunks: ChunkPlacement[] = [];
    for (let cz = 0; cz < CHUNK_GRID; cz += 1) {
      for (let cx = 0; cx < CHUNK_GRID; cx += 1) {
        chunks.push({
          cx, cz, index: cz * CHUNK_GRID + cx,
          trees: [], bushes: [], rocks: [], deco: [], lilies: [], sprites: [],
          grassBase: [], grassExtra: [],
        });
      }
    }
    const push = (item: Placement, key: 'trees' | 'bushes' | 'rocks' | 'deco' | 'lilies' | 'sprites' | 'grassBase' | 'grassExtra'): void => {
      chunks[chunkIndexFor(item.x, item.z).index][key].push(item);
    };
    const random = rngFactory(0x51f15e);
    const randX = () => WORLD_BOUNDS.minX + 3 + random() * (WORLD_BOUNDS.maxX - WORLD_BOUNDS.minX - 6);
    const randZ = () => WORLD_BOUNDS.minZ + 3 + random() * (WORLD_BOUNDS.maxZ - WORLD_BOUNDS.minZ - 6);

    let trees = 0;
    for (let attempt = 0; attempt < 9000 && trees < TREE_TARGET; attempt += 1) {
      const x = randX();
      const z = randZ();
      if (!isOpenGround(x, z, 1.5)) continue;
      const roll = random();
      const templateId = roll < 0.65 ? pick(random, BROADLEAF) : roll < 0.9 ? pick(random, PINES) : pick(random, DRY);
      push(makePlacement(random, templateId, x, z, 0.85, 1.2), 'trees');
      trees += 1;
    }

    let bushes = 0;
    for (let attempt = 0; attempt < 5000 && bushes < BUSH_TARGET; attempt += 1) {
      const x = randX();
      const z = randZ();
      if (!isOpenGround(x, z, 0.8)) continue;
      const templateId = random() < 0.6 ? pick(random, BUSHES_KAYKIT) : pick(random, BUSHES_KENNEY);
      push(makePlacement(random, templateId, x, z, 0.85, 1.25), 'bushes');
      bushes += 1;
    }

    let rocks = 0;
    for (let attempt = 0; attempt < 4000 && rocks < ROCK_TARGET; attempt += 1) {
      const x = randX();
      const z = randZ();
      if (!isOpenGround(x, z, 0.8)) continue;
      push(makePlacement(random, pick(random, ROCKS), x, z, 0.8, 1.3), 'rocks');
      rocks += 1;
    }
    for (const [sx, sz] of SCREE_SITES) {
      for (let i = 0; i < 4; i += 1) {
        const angle = random() * Math.PI * 2;
        const radius = 0.8 + random() * 3.4;
        const x = sx + Math.cos(angle) * radius;
        const z = sz + Math.sin(angle) * radius;
        if (!isOpenGround(x, z, 0.5) || rocks >= 120) continue;
        push(makePlacement(random, pick(random, ROCKS), x, z, 0.75, 1.15), 'rocks');
        rocks += 1;
      }
    }

    for (let cluster = 0; cluster < 46; cluster += 1) {
      const cx = randX();
      const cz = randZ();
      if (!isOpenGround(cx, cz, 1.2)) continue;
      const count = 5 + Math.floor(random() * 3);
      const templateId = pick(random, FLOWERS);
      for (let i = 0; i < count; i += 1) {
        const angle = random() * Math.PI * 2;
        const radius = 0.25 + random() * 1.35;
        const x = cx + Math.cos(angle) * radius;
        const z = cz + Math.sin(angle) * radius;
        if (!isOpenGround(x, z, OPEN_MARGIN)) continue;
        push(makePlacement(random, random() < 0.75 ? templateId : pick(random, FLOWERS), x, z, 0.8, 1.2), 'deco');
      }
    }
    for (let cluster = 0; cluster < 24; cluster += 1) {
      const cx = randX();
      const cz = randZ();
      if (!isOpenGround(cx, cz, 1)) continue;
      const templateId = pick(random, MUSHROOMS);
      for (let i = 0; i < 3; i += 1) {
        const x = cx + (random() - 0.5) * 1.6;
        const z = cz + (random() - 0.5) * 1.6;
        if (!isOpenGround(x, z, OPEN_MARGIN)) continue;
        push(makePlacement(random, templateId, x, z, 0.8, 1.25), 'deco');
      }
    }
    for (let attempt = 0, placed = 0; attempt < 600 && placed < 30; attempt += 1) {
      const x = randX();
      const z = randZ();
      if (!isOpenGround(x, z, 1)) continue;
      push(makePlacement(random, pick(random, LOGS), x, z, 0.85, 1.15), 'deco');
      placed += 1;
    }
    for (let attempt = 0, placed = 0; attempt < 1200 && placed < 70; attempt += 1) {
      const x = randX();
      const z = randZ();
      if (!isOpenGround(x, z, 0.4)) continue;
      push(makePlacement(random, pick(random, SMALL_GRASS), x, z, 0.85, 1.3), 'deco');
      placed += 1;
    }

    for (let attempt = 0, placed = 0; attempt < 5000 && placed < 70; attempt += 1) {
      const angle = random() * Math.PI * 2;
      const r = Math.sqrt(random()) * 0.88;
      const x = LAKE.x + Math.cos(angle) * r * LAKE.rx;
      const z = LAKE.z + Math.sin(angle) * r * LAKE.rz;
      if (!isShallowWaterAt(x, z)) continue;
      if (terrainHeightAt(x, z) > WATER_LEVEL - 0.05) continue;
      const item = makePlacement(random, pick(random, LILIES), x, z, 0.75, 1.2, WATER_LEVEL - 0.02);
      push(item, 'lilies');
      placed += 1;
    }

    const randomGrass = rngFactory(0x9a55);
    const placeGrass = (target: number, key: 'grassBase' | 'grassExtra'): void => {
      let placed = 0;
      for (let attempt = 0; attempt < target * 12 && placed < target; attempt += 1) {
        const x = WORLD_BOUNDS.minX + 3 + randomGrass() * (WORLD_BOUNDS.maxX - WORLD_BOUNDS.minX - 6);
        const z = WORLD_BOUNDS.minZ + 3 + randomGrass() * (WORLD_BOUNDS.maxZ - WORLD_BOUNDS.minZ - 6);
        if (!isOpenGround(x, z, 0.2)) continue;
        push(makePlacement(randomGrass, 'Grass_1_A', x, z, 0.8, 1.45), key);
        placed += 1;
      }
    };
    placeGrass(GRASS_BASE_TARGET, 'grassBase');
    placeGrass(GRASS_EXTRA_TARGET, 'grassExtra');

    const spriteIds = SPRITE_ASSETS.map((item) => item.id);
    for (const chunk of chunks) {
      const first = spriteIds[(chunk.cx * 3 + chunk.cz * 5) % spriteIds.length];
      const second = spriteIds[(chunk.cx + chunk.cz * 2 + 5) % spriteIds.length];
      for (const spriteId of [first, second]) {
        let placed = 0;
        for (let attempt = 0; attempt < 80 && placed < 5; attempt += 1) {
          const x = chunkCenter(chunk.cx, chunk.cz).x + (random() - 0.5) * (CHUNK_SIZE - 4);
          const z = chunkCenter(chunk.cx, chunk.cz).z + (random() - 0.5) * (CHUNK_SIZE - 4);
          if (!isOpenGround(x, z, 0.35)) continue;
          push(makePlacement(random, spriteId, x, z, 0.55, 1.1), 'sprites');
          placed += 1;
        }
      }
    }

    for (const chunk of chunks) {
      for (const key of ['trees', 'bushes', 'rocks', 'deco', 'lilies', 'sprites', 'grassBase', 'grassExtra'] as const) {
        for (const item of chunk[key]) {
          if (!SPRITE_ASSETS.some((sprite) => sprite.id === item.templateId)) {
            if (!MODEL_BY_ID.has(item.templateId)) throw new Error(`Нет шаблона ${item.templateId}`);
          }
        }
      }
    }
    cached = chunks;
    return chunks;
  }

  export function resetPlacementCache(): void {
    cached = null;
  }
  ```

  Примечание: `LAKE` в `src/data/world.ts` — это `{ x, z, rx, rz }` (полуоси озера), поэтому радиусы считаются как `r * LAKE.rx` и `r * LAKE.rz`. Проверка лилий в `all()` идёт отдельным списком `lilies`; тест «на земле» проверяет только groundKinds.

- [ ] **Step 4: Проверка и коммит**

  Run: `npx vitest run tests/placement.test.ts`, затем `npm test` и `npx tsc --noEmit`.
  Expected: тесты зелёные. Если `generateWorldPlacement` не добирает траву/цветы из-за фильтров, увеличить лимиты попыток (не уменьшая целевые количества).
  Commit: `feat: add deterministic chunked world placement`

### Task 6: LOD с гистерезисом и `WorldStreamer`

**Files:**
- Create: `src/game/world/streaming.ts`
- Test: `tests/streaming.test.ts`

**Interfaces:**
- Consumes: `CHUNK_COUNT`, `CHUNK_GRID`, `ChunkCoord`, `chunkCenter`, `chunkCoordOf` из `placement.ts`; пресеты из `quality.ts` (в тесте).
- Produces:
  - `Lod = 'near' | 'far' | 'culled'`
  - `StreamThresholds { streamNear: number; streamFar: number }`
  - `resolveLod(previous: Lod | null, distance: number, thresholds: StreamThresholds): Lod`
  - `ChunkBuildResult { near: Object3D; far: Object3D; dispose: () => void; }`
  - `ChunkStats { total: number; built: number; near: number; far: number; culled: number; }`
  - `WorldStreamer`:
    - `constructor(thresholds: StreamThresholds, build: (coord: ChunkCoord) => ChunkBuildResult)`
    - `readonly group: Group`
    - `prefetch(x: number, z: number): void` — синхронно строит чанки с центром в радиусе 55 м
    - `update(x: number, z: number, dt: number): void` — LOD 4 раза/с, ≤1 новая сборка за кадр в радиусе `streamFar + 18`
    - `setThresholds(thresholds: StreamThresholds): void`
    - `getStats(): ChunkStats`
    - `dispose(): void`
  - Константы `PREFETCH_RADIUS = 55`, `LAZY_BUILD_MARGIN = 18`, `LOD_UPDATES_PER_SECOND = 4`.

- [ ] **Step 1: Написать падающий тест** `tests/streaming.test.ts`

  ```ts
  import { describe, expect, it } from 'vitest';
  import { Group, Object3D } from 'three';
  import { QUALITY_PRESETS } from '../src/game/scene/quality';
  import {
    CHUNK_COUNT,
    chunkCenter,
    chunkCoordOf,
    type ChunkCoord,
  } from '../src/game/world/placement';
  import {
    LAZY_BUILD_MARGIN,
    PREFETCH_RADIUS,
    WorldStreamer,
    resolveLod,
    type ChunkBuildResult,
    type StreamThresholds,
  } from '../src/game/world/streaming';

  const thresholds = (level: 'low' | 'medium' | 'high'): StreamThresholds => ({
    streamNear: QUALITY_PRESETS[level].streamNear,
    streamFar: QUALITY_PRESETS[level].streamFar,
  });

  describe('resolveLod', () => {
    it('без предыдущего состояния выбирает по базовым порогам', () => {
      const t = thresholds('medium');
      expect(resolveLod(null, 0, t)).toBe('near');
      expect(resolveLod(null, 48, t)).toBe('near');
      expect(resolveLod(null, 48.01, t)).toBe('far');
      expect(resolveLod(null, 135, t)).toBe('far');
      expect(resolveLod(null, 135.01, t)).toBe('culled');
    });

    it('гистерезис 10% между near и far', () => {
      const t = thresholds('medium');
      expect(resolveLod('near', 52.8, t)).toBe('near');
      expect(resolveLod('near', 52.81, t)).toBe('far');
      expect(resolveLod('far', 43.2, t)).toBe('far');
      expect(resolveLod('far', 43.19, t)).toBe('near');
    });

    it('гистерезис 10% между far и culled', () => {
      const t = thresholds('medium');
      expect(resolveLod('far', 148.5, t)).toBe('far');
      expect(resolveLod('far', 148.51, t)).toBe('culled');
      expect(resolveLod('culled', 121.5, t)).toBe('culled');
      expect(resolveLod('culled', 121.49, t)).toBe('far');
      expect(resolveLod('culled', 43.1, t)).toBe('near');
      expect(resolveLod('near', 160, t)).toBe('culled');
    });

    it('работает для всех трёх пресетов', () => {
      for (const level of ['low', 'medium', 'high'] as const) {
        const t = thresholds(level);
        expect(resolveLod(null, t.streamNear, t)).toBe('near');
        expect(resolveLod(null, t.streamNear + 0.01, t)).toBe('far');
        expect(resolveLod(null, t.streamFar, t)).toBe('far');
        expect(resolveLod(null, t.streamFar + 0.01, t)).toBe('culled');
      }
    });
  });

  function makeBuild(tracker: { calls: number[]; disposed: number[] }) {
    return (coord: ChunkCoord): ChunkBuildResult => {
      tracker.calls.push(coord.index);
      const near = new Group();
      near.name = `near-${coord.index}`;
      const far = new Group();
      far.name = `far-${coord.index}`;
      return {
        near,
        far,
        dispose: () => tracker.disposed.push(coord.index),
      };
    };
  }

  const expectedBuiltWithin = (x: number, z: number, radius: number): number => {
    let count = 0;
    for (let i = 0; i < CHUNK_COUNT; i += 1) {
      const coord = chunkCoordOf(i);
      const center = chunkCenter(coord.cx, coord.cz);
      if (Math.hypot(center.x - x, center.z - z) <= radius) count += 1;
    }
    return count;
  };

  describe('WorldStreamer', () => {
    it('prefetch синхронно собирает чанки в радиусе 55 м и выставляет near/far', () => {
      const tracker = { calls: [] as number[], disposed: [] as number[] };
      const streamer = new WorldStreamer(thresholds('medium'), makeBuild(tracker));
      streamer.prefetch(0, -46);
      const expected = expectedBuiltWithin(0, -46, PREFETCH_RADIUS);
      const stats = streamer.getStats();
      expect(stats.total).toBe(49);
      expect(stats.built).toBe(expected);
      expect(stats.built).toBeGreaterThan(0);
      expect(stats.near).toBe(expectedBuiltWithin(0, -46, 48));
      expect(stats.far).toBe(stats.built - stats.near);
      expect(tracker.calls.length).toBe(expected);
      expect(stats.near + stats.far + stats.culled).toBe(49);
      streamer.dispose();
    });

    it('ленивая сборка: не больше одного чанка за кадр в радиусе streamFar + 18', () => {
      const tracker = { calls: [] as number[], disposed: [] as number[] };
      const streamer = new WorldStreamer(thresholds('medium'), makeBuild(tracker));
      let previousBuilt = 0;
      for (let step = 0; step < 24; step += 1) {
        streamer.update(0, -46, 0.3);
        const stats = streamer.getStats();
        expect(stats.built - previousBuilt).toBeLessThanOrEqual(1);
        expect(stats.built - previousBuilt).toBeGreaterThanOrEqual(0);
        previousBuilt = stats.built;
      }
      for (let step = 0; step < 64; step += 1) streamer.update(0, -46, 0.3);
      const stats = streamer.getStats();
      expect(stats.built).toBe(expectedBuiltWithin(0, -46, 135 + LAZY_BUILD_MARGIN));
      streamer.dispose();
    });

    it('кэширует собранные чанки и переключает LOD при перемещении', () => {
      const tracker = { calls: [] as number[], disposed: [] as number[] };
      const streamer = new WorldStreamer(thresholds('medium'), makeBuild(tracker));
      streamer.prefetch(0, -46);
      for (let step = 0; step < 80; step += 1) streamer.update(0, -46, 0.3);
      const nearSpawn = streamer.getStats().near;
      const builtSpawn = streamer.getStats().built;
      expect(nearSpawn).toBeGreaterThan(0);

      for (let step = 0; step < 80; step += 1) streamer.update(90, 80, 0.3);
      const farStats = streamer.getStats();
      expect(farStats.near).toBeGreaterThanOrEqual(0);
      expect(farStats.built).toBeGreaterThanOrEqual(builtSpawn);
      expect(farStats.near + farStats.far + farStats.culled).toBe(49);

      const callsBeforeReturn = tracker.calls.length;
      for (let step = 0; step < 10; step += 1) streamer.update(0, -46, 0.3);
      expect(tracker.calls.length).toBe(callsBeforeReturn);
      expect(streamer.getStats().near).toBe(nearSpawn);
      const uniqueCalls = new Set(tracker.calls);
      expect(uniqueCalls.size).toBe(tracker.calls.length);
      streamer.dispose();
      expect(tracker.disposed.length).toBe(streamer.getStats().built || tracker.calls.length);
    });

    it('setThresholds не пересобирает чанки и меняет распределение LOD', () => {
      const tracker = { calls: [] as number[], disposed: [] as number[] };
      const streamer = new WorldStreamer(thresholds('low'), makeBuild(tracker));
      streamer.prefetch(0, -46);
      for (let step = 0; step < 40; step += 1) streamer.update(0, -46, 0.3);
      const calls = tracker.calls.length;
      const lowNear = streamer.getStats().near;
      streamer.setThresholds(thresholds('high'));
      for (let step = 0; step < 10; step += 1) streamer.update(0, -46, 0.3);
      expect(tracker.calls.length).toBe(calls);
      expect(streamer.getStats().near).toBeGreaterThanOrEqual(lowNear);
      streamer.dispose();
    });

    it('группы near/far видимы только для выбранного LOD и dispose очищает сцену', () => {
      const tracker = { calls: [] as number[], disposed: [] as number[] };
      const streamer = new WorldStreamer(thresholds('medium'), makeBuild(tracker));
      streamer.prefetch(0, -46);
      streamer.update(0, -46, 0.3);
      const visibleRoots: Object3D[] = [];
      streamer.group.traverse((object) => {
        if (object.name.startsWith('near-') && object.visible) visibleRoots.push(object);
      });
      const nearStat = streamer.getStats().near;
      expect(visibleRoots.length).toBeGreaterThan(0);
      expect(visibleRoots.length).toBeLessThanOrEqual(nearStat);
      streamer.dispose();
      expect(streamer.group.children.length).toBe(0);
      expect(streamer.getStats().built).toBe(0);
      expect(tracker.disposed.length).toBe(tracker.calls.length);
    });
  });
  ```

- [ ] **Step 2: Запустить тест — убедиться, что падает**

  Run: `npx vitest run tests/streaming.test.ts`
  Expected: FAIL — модуль `streaming.ts` не найден.

- [ ] **Step 3: Создать `src/game/world/streaming.ts`**

  ```ts
  import { Group, type Object3D } from 'three';
  import {
    CHUNK_COUNT,
    chunkCenter,
    chunkCoordOf,
    type ChunkCoord,
  } from './placement';

  export type Lod = 'near' | 'far' | 'culled';

  export interface StreamThresholds {
    streamNear: number;
    streamFar: number;
  }

  export interface ChunkBuildResult {
    near: Object3D;
    far: Object3D;
    dispose: () => void;
  }

  export interface ChunkStats {
    total: number;
    built: number;
    near: number;
    far: number;
    culled: number;
  }

  export const PREFETCH_RADIUS = 55;
  export const LAZY_BUILD_MARGIN = 18;
  export const LOD_UPDATES_PER_SECOND = 4;

  export function resolveLod(
    previous: Lod | null,
    distance: number,
    thresholds: StreamThresholds,
  ): Lod {
    const near = thresholds.streamNear;
    const far = thresholds.streamFar;
    if (previous === null) {
      if (distance <= near) return 'near';
      if (distance <= far) return 'far';
      return 'culled';
    }
    if (previous === 'near') {
      if (distance > far * 1.1) return 'culled';
      if (distance > near * 1.1) return 'far';
      return 'near';
    }
    if (previous === 'far') {
      if (distance < near * 0.9) return 'near';
      if (distance > far * 1.1) return 'culled';
      return 'far';
    }
    if (distance < near * 0.9) return 'near';
    if (distance < far * 0.9) return 'far';
    return 'culled';
  }

  interface ChunkRecord {
    coord: ChunkCoord;
    cx: number;
    cz: number;
    root: Group;
    near: Object3D | null;
    far: Object3D | null;
    dispose: (() => void) | null;
    lod: Lod;
    built: boolean;
    distance: number;
  }

  export class WorldStreamer {
    readonly group = new Group();
    private readonly chunks: ChunkRecord[] = [];
    private thresholds: StreamThresholds;
    private readonly build: (coord: ChunkCoord) => ChunkBuildResult;
    private lodTimer = 0;
    private lodDirty = true;
    private disposed = false;

    constructor(
      thresholds: StreamThresholds,
      build: (coord: ChunkCoord) => ChunkBuildResult,
    ) {
      this.thresholds = { ...thresholds };
      this.build = build;
      this.group.name = 'world-chunks';
      for (let index = 0; index < CHUNK_COUNT; index += 1) {
        const coord = chunkCoordOf(index);
        const center = chunkCenter(coord.cx, coord.cz);
        const root = new Group();
        root.name = `chunk-${coord.cx}-${coord.cz}`;
        root.visible = false;
        this.group.add(root);
        this.chunks.push({
          coord,
          cx: center.x,
          cz: center.z,
          root,
          near: null,
          far: null,
          dispose: null,
          lod: 'culled',
          built: false,
          distance: Number.POSITIVE_INFINITY,
        });
      }
    }

    setThresholds(thresholds: StreamThresholds): void {
      this.thresholds = { ...thresholds };
      this.lodDirty = true;
    }

    prefetch(x: number, z: number): void {
      if (this.disposed) return;
      for (const chunk of this.chunks) {
        const distance = Math.hypot(chunk.cx - x, chunk.cz - z);
        chunk.distance = distance;
        if (distance > PREFETCH_RADIUS) continue;
        if (!chunk.built) this.buildChunk(chunk);
        chunk.lod = resolveLod(null, distance, this.thresholds);
      }
      this.applyVisibility();
    }

    update(x: number, z: number, dt: number): void {
      if (this.disposed) return;
      this.lodTimer -= dt;
      if (this.lodTimer <= 0) {
        this.lodTimer = 1 / LOD_UPDATES_PER_SECOND;
        this.recomputeLod(x, z);
      }
      let nearest: ChunkRecord | null = null;
      let nearestDistance = this.thresholds.streamFar + LAZY_BUILD_MARGIN;
      for (const chunk of this.chunks) {
        if (chunk.built) continue;
        const distance = Math.hypot(chunk.cx - x, chunk.cz - z);
        if (distance <= nearestDistance) {
          nearest = chunk;
          nearestDistance = distance;
        }
      }
      if (nearest) {
        this.buildChunk(nearest);
        nearest.lod = resolveLod(null, nearestDistance, this.thresholds);
      }
      this.applyVisibility();
    }

    getStats(): ChunkStats {
      const stats: ChunkStats = {
        total: this.chunks.length,
        built: 0,
        near: 0,
        far: 0,
        culled: 0,
      };
      for (const chunk of this.chunks) {
        if (chunk.built) stats.built += 1;
        stats[chunk.lod] += 1;
      }
      return stats;
    }

    dispose(): void {
      if (this.disposed) return;
      this.disposed = true;
      for (const chunk of this.chunks) {
        chunk.dispose?.();
        chunk.dispose = null;
        chunk.near = null;
        chunk.far = null;
        chunk.root.clear();
        chunk.built = false;
        chunk.lod = 'culled';
      }
      this.group.clear();
    }

    private buildChunk(chunk: ChunkRecord): void {
      const result = this.build(chunk.coord);
      chunk.near = result.near;
      chunk.far = result.far;
      chunk.dispose = result.dispose;
      chunk.root.add(result.near, result.far);
      result.near.visible = false;
      result.far.visible = false;
      chunk.root.visible = false;
      chunk.built = true;
    }

    private recomputeLod(x: number, z: number): void {
      for (const chunk of this.chunks) {
        const distance = Math.hypot(chunk.cx - x, chunk.cz - z);
        chunk.distance = distance;
        const previous = chunk.built ? chunk.lod : 'culled';
        chunk.lod = resolveLod(previous, distance, this.thresholds);
      }
      this.lodDirty = false;
    }

    private applyVisibility(): void {
      for (const chunk of this.chunks) {
        if (!chunk.built) {
          chunk.root.visible = false;
          continue;
        }
        chunk.root.visible = chunk.lod !== 'culled';
        if (chunk.near) chunk.near.visible = chunk.lod === 'near';
        if (chunk.far) chunk.far.visible = chunk.lod === 'far';
      }
    }
  }
  ```

  Замечание: `lodDirty` можно не использовать в `update` (пересчёт и так идёт по таймеру; `setThresholds` сбрасывает таймер): при желании в `setThresholds` добавить `this.lodTimer = 0`, чтобы новый LOD применился на следующем кадре.

- [ ] **Step 4: Проверка и коммит**

  Run: `npx vitest run tests/streaming.test.ts`, затем `npm test` и `npx tsc --noEmit`.
  Expected: тесты зелёные.

  Если тест `setThresholds` не видит роста `near` за 10 шагов, заменить в нём `streamer.setThresholds(thresholds('high'));` на `streamer.setThresholds(thresholds('high')); streamer.update(0, -46, 1);` и вызывать `update` с `dt = 0.3` (таймер LOD срабатывает на первом же шаге).

- [ ] **Step 5: Коммит**

  Commit: `feat: add world streamer with hysteresis LOD and chunk cache`

### Task 7: Сборка чанковой флоры (`flora.ts`) — near/far, инстансы, ветер

**Files:**
- Create: `src/game/scene/flora.ts`
- (`src/game/scene/grass.ts` пока остаётся: `Game.ts` переключится на `Flora` в Task 13, тогда же удалить `grass.ts`.)

**Interfaces:**
- Consumes: `WorldAssetLibrary`, `WorldTemplate`, `windTimeUniform`, `SPRITE_SCALE` из `assets/worldAssets.ts`; `ChunkPlacement`, `Placement`, `generateWorldPlacement` из `world/placement.ts`; `WorldStreamer`, `ChunkBuildResult`, `ChunkStats`, `StreamThresholds` из `world/streaming.ts`; `PALETTE`, `toonMaterial`.
- Produces:
  - `buildChunkFlora(assets: WorldAssetLibrary, chunk: ChunkPlacement): ChunkBuildResult`
  - `class Flora`:
    - `constructor(assets: WorldAssetLibrary, thresholds: StreamThresholds, placements?: ChunkPlacement[])`
    - `readonly group: Group`
    - `prefetch(x: number, z: number): void`
    - `update(x: number, z: number, dt: number): void`
    - `setStreamThresholds(thresholds: StreamThresholds): void`
    - `setDensity(ratio: number): void` — Low 0.4, Medium 1, High 1.4
    - `getStats(): ChunkStats`
    - `dispose(): void`

- [ ] **Step 1: Создать `src/game/scene/flora.ts`**

  ```ts
  import {
    BoxGeometry,
    BufferGeometry,
    Color,
    ConeGeometry,
    DodecahedronGeometry,
    Float32BufferAttribute,
    Group,
    IcosahedronGeometry,
    InstancedMesh,
    Matrix4,
    Mesh,
    Object3D,
    PlaneGeometry,
    Quaternion,
    Vector3,
  } from 'three';
  import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
  import {
    SPRITE_SCALE,
    windTimeUniform,
    type WorldAssetLibrary,
    type WorldTemplate,
  } from '../assets/worldAssets';
  import {
    generateWorldPlacement,
    type ChunkPlacement,
    type Placement,
  } from '../world/placement';
  import {
    WorldStreamer,
    type ChunkBuildResult,
    type ChunkStats,
    type StreamThresholds,
  } from '../world/streaming';
  import { PALETTE } from './palette';

  const UP = new Vector3(0, 1, 0);

  function placementMatrix(p: Placement): Matrix4 {
    return new Matrix4().compose(
      new Vector3(p.x, p.y, p.z),
      new Quaternion().setFromAxisAngle(UP, p.rotation),
      new Vector3(p.scale, p.scale, p.scale),
    );
  }

  function localMatrix(
    x: number, y: number, z: number,
    sx: number, sy: number, sz: number,
  ): Matrix4 {
    return new Matrix4().compose(
      new Vector3(x, y, z),
      new Quaternion(),
      new Vector3(sx, sy, sz),
    );
  }

  function coloredPart(
    geometry: BufferGeometry,
    color: number,
    matrix: Matrix4,
  ): BufferGeometry {
    const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    geometry.dispose();
    g.applyMatrix4(matrix);
    for (const name of Object.keys(g.attributes)) {
      if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
    }
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    const count = g.getAttribute('position').count;
    const c = new Color(color);
    const data = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      data[i * 3] = c.r;
      data[i * 3 + 1] = c.g;
      data[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new Float32BufferAttribute(data, 3));
    return g;
  }

  function farProxyParts(
    p: Placement,
    template: WorldTemplate,
  ): BufferGeometry[] {
    const scaleY = template.category === 'tree' || template.category === 'pine'
      ? Math.min(2, Math.max(0.8, template.size.y / 4.2))
      : 1;
    const s = p.scale * scaleY;
    const base = new Matrix4().compose(
      new Vector3(p.x, p.y, p.z),
      new Quaternion().setFromAxisAngle(UP, p.rotation),
      new Vector3(s, s, s),
    );
    const add = (
      geo: BufferGeometry,
      color: number,
      x = 0, y = 0, z = 0,
      sx = 1, sy = 1, sz = 1,
    ): void => {
      const m = base.clone().multiply(localMatrix(x, y, z, sx, sy, sz));
      parts.push(coloredPart(geo, color, m));
    };
    const parts: BufferGeometry[] = [];
    if (template.category === 'tree') {
      add(new BoxGeometry(0.24, 1.6, 0.24), PALETTE.woodDark, 0, 0.8, 0);
      add(new IcosahedronGeometry(1, 0), PALETTE.grassDark, 0, 2.5, 0, 1.05, 1.15, 1.05);
    } else if (template.category === 'pine') {
      add(new BoxGeometry(0.2, 1.4, 0.2), PALETTE.woodDark, 0, 0.7, 0);
      add(new ConeGeometry(0.95, 2.8, 5), 0x3f6f4a, 0, 2.5, 0);
    } else if (template.category === 'dryTree') {
      add(new BoxGeometry(0.18, 2.3, 0.18), PALETTE.woodDark, 0, 1.15, 0);
      add(new BoxGeometry(0.9, 0.09, 0.09), PALETTE.woodDark, 0.35, 1.85, 0);
      add(new BoxGeometry(0.08, 0.08, 0.8), PALETTE.woodDark, 0, 2.1, 0.3);
    } else if (template.category === 'bush') {
      add(new DodecahedronGeometry(0.62, 0), PALETTE.grass, 0, 0.45, 0, 1, 0.85, 1);
    } else if (template.category === 'rock') {
      add(new DodecahedronGeometry(0.7, 0), PALETTE.stoneDark, 0, 0.38, 0, 1, 0.72, 1);
    }
    return parts;
  }

  function appendTransformed(
    target: BufferGeometry[],
    template: WorldTemplate,
    p: Placement,
  ): void {
    const g = template.geometry.clone();
    g.applyMatrix4(placementMatrix(p));
    target.push(g);
  }

  function crossQuadGeometry(
    scale: number,
    rotation: number,
    x: number,
    y: number,
    z: number,
  ): BufferGeometry {
    const quads: BufferGeometry[] = [];
    for (const angle of [0, Math.PI / 2]) {
      const plane = new PlaneGeometry(1, 1);
      const g = plane.index ? plane.toNonIndexed() : plane.clone();
      plane.dispose();
      g.translate(0, 0.5, 0);
      const count = g.getAttribute('position').count;
      const sway = new Float32Array(count);
      for (let i = 0; i < count; i += 1) {
        const py = Math.max(0, Math.min(1, g.getAttribute('position').getY(i)));
        sway[i] = py * py;
      }
      g.setAttribute('aSway', new Float32BufferAttribute(sway, 1));
      const m = new Matrix4().compose(
        new Vector3(x, y, z),
        new Quaternion().setFromAxisAngle(UP, rotation + angle),
        new Vector3(scale, scale, scale),
      );
      g.applyMatrix4(m);
      quads.push(g);
    }
    const merged = mergeGeometries(quads, false)!;
    for (const q of quads) q.dispose();
    return merged;
  }

  export function buildChunkFlora(
    assets: WorldAssetLibrary,
    chunk: ChunkPlacement,
  ): ChunkBuildResult {
    const near = new Group();
    near.name = 'near';
    const far = new Group();
    far.name = 'far';
    const geometries: BufferGeometry[] = [];
    const track = (geometry: BufferGeometry): BufferGeometry => {
      geometries.push(geometry);
      return geometry;
    };

    const kaykitParts: BufferGeometry[] = [];
    const kenneyParts: BufferGeometry[] = [];
    const farParts: BufferGeometry[] = [];
    const farCategories = ['tree', 'pine', 'dryTree', 'bush', 'rock'];
    const addWithFar = (p: Placement): void => {
      const template = assets.templates.get(p.templateId);
      if (!template) return;
      if (template.materialKind === 'kaykit') appendTransformed(kaykitParts, template, p);
      else appendTransformed(kenneyParts, template, p);
      if (farCategories.includes(template.category)) {
        farParts.push(...farProxyParts(p, template));
      }
    };
    for (const p of chunk.trees) addWithFar(p);
    for (const p of chunk.bushes) addWithFar(p);
    for (const p of chunk.rocks) addWithFar(p);
    for (const p of chunk.deco) addWithFar(p);

    if (kaykitParts.length > 0) {
      const merged = mergeGeometries(kaykitParts, false);
      for (const part of kaykitParts) part.dispose();
      if (merged) {
        merged.computeBoundingSphere();
        const mesh = new Mesh(track(merged), assets.kaykitMaterial);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        near.add(mesh);
      }
    }
    if (kenneyParts.length > 0) {
      const merged = mergeGeometries(kenneyParts, false);
      for (const part of kenneyParts) part.dispose();
      if (merged) {
        merged.computeBoundingSphere();
        const mesh = new Mesh(track(merged), assets.kenneyMaterial);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        near.add(mesh);
      }
    }

    const grassTemplate = assets.templates.get('Grass_1_A');
    const grassPlacements = [...chunk.grassBase, ...chunk.grassExtra];
    if (grassTemplate && grassPlacements.length > 0) {
      const material = grassTemplate.materialKind === 'kaykit'
        ? assets.kaykitMaterial
        : assets.kenneyMaterial;
      const mesh = new InstancedMesh(
        grassTemplate.geometry,
        material,
        grassPlacements.length,
      );
      const dummy = new Object3D();
      for (let i = 0; i < grassPlacements.length; i += 1) {
        const p = grassPlacements[i];
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(0, p.rotation, 0);
        dummy.scale.setScalar(p.scale);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
      mesh.frustumCulled = false;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      mesh.userData.grassBaseCount = chunk.grassBase.length;
      mesh.userData.grassExtraCount = chunk.grassExtra.length;
      mesh.count = chunk.grassBase.length;
      near.add(mesh);
    }

    const spritesByTemplate = new Map<string, Placement[]>();
    for (const p of chunk.sprites) {
      const list = spritesByTemplate.get(p.templateId) ?? [];
      list.push(p);
      spritesByTemplate.set(p.templateId, list);
    }
    for (const [spriteId, list] of spritesByTemplate) {
      const sprite = assets.sprites.find((item) => item.id === spriteId);
      if (!sprite) continue;
      const quads = list.map((p) =>
        crossQuadGeometry(p.scale * SPRITE_SCALE, p.rotation, p.x, p.y, p.z),
      );
      const merged = mergeGeometries(quads, false);
      for (const q of quads) q.dispose();
      if (!merged) continue;
      merged.computeBoundingSphere();
      const mesh = new Mesh(track(merged), sprite.material);
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      near.add(mesh);
    }

    if (farParts.length > 0) {
      const merged = mergeGeometries(farParts, false);
      for (const part of farParts) part.dispose();
      if (merged) {
        merged.computeBoundingSphere();
        const mesh = new Mesh(track(merged), assets.farMaterial);
        mesh.castShadow = false;
        mesh.receiveShadow = false;
        far.add(mesh);
      }
    } else {
      far.add(new Group());
    }

    return {
      near,
      far,
      dispose: () => {
        for (const geometry of geometries) geometry.dispose();
        near.clear();
        far.clear();
      },
    };
  }

  function applyGrassDensity(group: Group, ratio: number): void {
    group.traverse((object) => {
      const mesh = object as InstancedMesh;
      if (typeof mesh.userData.grassBaseCount !== 'number') return;
      const base: number = mesh.userData.grassBaseCount;
      const extra: number = mesh.userData.grassExtraCount;
      if (ratio <= 1) {
        mesh.count = Math.max(0, Math.min(base + extra, Math.floor(base * ratio)));
      } else {
        mesh.count = Math.min(base + extra, base + Math.floor(base * (ratio - 1)));
      }
    });
  }

  export class Flora {
    readonly group = new Group();
    private readonly streamer: WorldStreamer;
    private density = 1;

    constructor(
      assets: WorldAssetLibrary,
      thresholds: StreamThresholds,
      placements: ChunkPlacement[] = generateWorldPlacement(),
    ) {
      this.group.name = 'flora';
      this.streamer = new WorldStreamer(thresholds, (coord) =>
        buildChunkFlora(assets, placements[coord.index]),
      );
      this.group.add(this.streamer.group);
    }

    prefetch(x: number, z: number): void {
      this.streamer.prefetch(x, z);
      applyGrassDensity(this.group, this.density);
    }

    update(x: number, z: number, dt: number): void {
      windTimeUniform.value += dt;
      this.streamer.update(x, z, dt);
      applyGrassDensity(this.group, this.density);
    }

    setStreamThresholds(thresholds: StreamThresholds): void {
      this.streamer.setThresholds(thresholds);
    }

    setDensity(ratio: number): void {
      this.density = Math.max(0, ratio);
      applyGrassDensity(this.group, this.density);
    }

    getStats(): ChunkStats {
      return this.streamer.getStats();
    }

    dispose(): void {
      this.streamer.dispose();
      this.group.clear();
    }
  }
  ```

- [ ] **Step 2: Проверка типов и тестов**

  Run: `npx tsc --noEmit`, затем `npm test`.
  Expected: ошибок нет, существующие тесты зелёные.

  Примечание: `farProxyParts` использует `ConeGeometry` только для низкополигонального прокси-дерева в `flora.ts` (не в `mountains.ts`), это допустимо. Если `mergeGeometries` вернёт `null` из-за разного набора атрибутов, проверить, что все части KayKit имеют `uv` (шаблоны из `worldAssets`), а Kenney/far — без `uv`.

- [ ] **Step 3: Коммит**

  Commit: `feat: add chunked flora builder with near/far LOD and wind`

### Task 8: Хребтовые горы без `ConeGeometry` и обогащённые цвета рельефа

**Files:**
- Modify: `src/game/scene/mountains.ts` (полная замена)
- Modify: `src/game/scene/terrain.ts` (только `terrainColor` и константы цветов; сетка, высоты, `plaza()`, коллайдеры не меняются)

**Interfaces:**
- Consumes: `MOUNTAIN_PEAKS`, `MountainPeak` из `data/world.ts`; `terrainHeightAt`; `WorldPart`; `PALETTE`.
- Produces: `createMountains(): WorldPart` (без коллайдеров, как раньше); экспорт `MOUNTAIN_STAGES` и `ridgeHeightAt` для отладки (не обязательно для других модулей).

- [ ] **Step 1: Полностью заменить `src/game/scene/mountains.ts`**

  В файле не должно остаться импорта и упоминаний `ConeGeometry`. Полный код:

  ```ts
  import {
    BufferGeometry,
    Color,
    Float32BufferAttribute,
    Group,
    IcosahedronGeometry,
    InstancedMesh,
    Matrix4,
    Mesh,
    MeshStandardMaterial,
    Object3D,
    Quaternion,
    Vector3,
  } from 'three';
  import { MOUNTAIN_PEAKS, type MountainPeak } from '../../data/world';
  import { terrainHeightAt } from '../world/heightfield';
  import type { WorldPart } from '../worldTypes';
  import { rngFactory } from '../world/placement';

  type PaletteName = 'near' | 'mid' | 'far';

  interface Palette {
    green: Color;
    low: Color;
    mid: Color;
    high: Color;
    snow: Color;
  }

  const PALETTES: Record<PaletteName, Palette> = {
    near: {
      green: new Color(0x4f7049),
      low: new Color(0x5d7a52),
      mid: new Color(0x727c66),
      high: new Color(0x8f9486),
      snow: new Color(0xdfe7e1),
    },
    mid: {
      green: new Color(0x4c6247),
      low: new Color(0x596354),
      mid: new Color(0x73776a),
      high: new Color(0x989b90),
      snow: new Color(0xe8edea),
    },
    far: {
      green: new Color(0x8ea3b3),
      low: new Color(0x9db1c1),
      mid: new Color(0xb2c4d1),
      high: new Color(0xcfdde6),
      snow: new Color(0xeff5f8),
    },
  };

  export interface RidgeStage {
    x: number;
    z: number;
    radius: number;
    height: number;
    snow: boolean;
    palette: PaletteName;
    detail: number;
    seed: number;
  }

  const SUB_RIDGES = [
    { angle: 0.35, dist: 0.3, height: 0.78, radius: 0.62 },
    { angle: 1.9, dist: 0.34, height: 0.66, radius: 0.58 },
    { angle: 3.35, dist: 0.24, height: 0.9, radius: 0.56 },
    { angle: 4.7, dist: 0.38, height: 0.55, radius: 0.52 },
  ];

  const NEAR_HILLS: Array<[number, number, number, number]> = [
    [-118, -122, 34, 13],
    [-60, -160, 42, 16],
    [40, -168, 46, 18],
    [122, -124, 36, 14],
    [140, -20, 34, 12],
    [124, 96, 40, 15],
    [30, 150, 46, 17],
    [-92, 142, 38, 14],
    [-154, 40, 36, 13],
    [-150, -46, 32, 12],
  ];

  const FAR_PEAKS: Array<[number, number, number, number]> = [
    [-260, -190, 92, 128],
    [-110, -290, 98, 138],
    [70, -300, 104, 146],
    [250, -210, 94, 132],
    [318, -20, 90, 122],
    [280, 200, 100, 136],
    [90, 310, 108, 142],
    [-130, 300, 96, 130],
    [-300, 120, 88, 118],
    [-330, -60, 90, 124],
  ];

  export const MOUNTAIN_STAGES: RidgeStage[] = [
    ...NEAR_HILLS.map(([x, z, radius, height], index) => ({
      x, z, radius, height,
      snow: false,
      palette: 'near' as const,
      detail: 16,
      seed: 11 + index * 1.37,
    })),
    ...MOUNTAIN_PEAKS.map((peak: MountainPeak, index) => ({
      x: peak.x,
      z: peak.z,
      radius: peak.radius,
      height: peak.height,
      snow: peak.snow,
      palette: 'mid' as const,
      detail: 30,
      seed: 31 + index * 1.71,
    })),
    ...FAR_PEAKS.map(([x, z, radius, height], index) => ({
      x, z, radius, height,
      snow: true,
      palette: 'far' as const,
      detail: 12,
      seed: 71 + index * 2.13,
    })),
  ];

  function ridgedNoise(x: number, z: number, seed: number): number {
    let sum = 0;
    let amplitude = 0.55;
    let fx = 0.055;
    let fz = 0.048;
    for (let octave = 0; octave < 4; octave += 1) {
      const wave = Math.abs(
        Math.sin(x * fx + seed * 1.3 + octave * 2.1) +
          Math.sin(z * fz - seed * 0.7 + octave * 1.7) * 0.6,
      );
      sum += (1 - Math.min(1, wave * 0.55)) * amplitude;
      fx *= 2.03;
      fz *= 1.97;
      amplitude *= 0.5;
    }
    return sum;
  }

  function lobe(angle: number, seed: number): number {
    return (
      0.82 +
      Math.sin(angle * 3 + seed) * 0.12 +
      Math.sin(angle * 5 - seed * 1.3) * 0.07 +
      Math.sin(angle * 2 + seed * 0.6) * 0.06
    );
  }

  export function ridgeHeightAt(x: number, z: number, stage: RidgeStage): number {
    let height = 0;
    const pieces = [
      { angle: 0, dist: 0, height: 1, radius: 1 },
      ...SUB_RIDGES,
    ];
    for (const piece of pieces) {
      const px = stage.x + Math.cos(piece.angle + stage.seed) * stage.radius * piece.dist;
      const pz = stage.z + Math.sin(piece.angle + stage.seed) * stage.radius * piece.dist;
      const dx = x - px;
      const dz = z - pz;
      const d = Math.hypot(dx, dz);
      const angle = Math.atan2(dz, dx);
      const limit = stage.radius * piece.radius * 1.12 * lobe(angle, stage.seed + piece.angle);
      if (d >= limit) continue;
      const t = d / limit;
      const profile = Math.pow(1 - t, 1.28);
      height = Math.max(height, stage.height * piece.height * profile);
    }
    if (height <= 0) return 0;
    const rough = ridgedNoise(x, z, stage.seed);
    height *= 0.8 + rough * 0.3;
    const band = Math.max(0.4, stage.height * 0.085);
    const terraced = Math.round(height / band) * band;
    height = height * 0.74 + terraced * 0.26;
    const saddleSeed = Math.sin(stage.seed * 2.7 + Math.atan2(z - stage.z, x - stage.x) * 4) * 5;
    return Math.max(0, height - Math.max(0, saddleSeed) * stage.height * 0.006);
  }

  function stageBaseY(stage: RidgeStage): number {
    return terrainHeightAt(stage.x, stage.z) - 2;
  }

  function ridgeVertexColor(
    stage: RidgeStage,
    x: number,
    z: number,
    height: number,
    target: Color,
  ): void {
    const pal = PALETTES[stage.palette];
    const t = Math.min(1, Math.max(0, height / stage.height));
    const snowLine = 0.62 + (ridgedNoise(x * 0.7, z * 0.7, stage.seed + 4) - 0.5) * 0.17;
    if (stage.snow && t > snowLine) {
      target.copy(pal.snow);
    } else if (t > 0.66) {
      target.copy(pal.high);
      if (stage.snow) {
        target.lerp(pal.snow, Math.max(0, (t - 0.78) / 0.22) * 0.55);
      }
    } else if (t > 0.4) {
      target.copy(pal.mid).lerp(pal.high, (t - 0.4) / 0.26);
    } else if (t > 0.14) {
      target.copy(pal.low).lerp(pal.mid, (t - 0.14) / 0.26);
    } else {
      target.copy(pal.green).lerp(pal.low, t / 0.14);
    }
    const variation = 0.92 + ridgedNoise(x * 2.1, z * 2.1, stage.seed + 9) * 0.16;
    target.multiplyScalar(variation);
  }

  function ridgeGeometry(stage: RidgeStage): BufferGeometry {
    const span = stage.radius * 1.32;
    const seg = stage.detail;
    const step = (span * 2) / seg;
    const baseY = stageBaseY(stage);
    const grid: Array<{ x: number; z: number; h: number }> = [];
    for (let iz = 0; iz <= seg; iz += 1) {
      for (let ix = 0; ix <= seg; ix += 1) {
        const x = stage.x - span + ix * step;
        const z = stage.z - span + iz * step;
        grid.push({ x, z, h: ridgeHeightAt(x, z, stage) });
      }
    }
    const positions: number[] = [];
    const colors: number[] = [];
    const color = new Color();
    const pushVertex = (v: { x: number; z: number; h: number }): void => {
      positions.push(v.x, baseY + v.h, v.z);
      ridgeVertexColor(stage, v.x, v.z, v.h, color);
      colors.push(color.r, color.g, color.b);
    };
    const at = (ix: number, iz: number) => grid[iz * (seg + 1) + ix];
    for (let iz = 0; iz < seg; iz += 1) {
      for (let ix = 0; ix < seg; ix += 1) {
        const a = at(ix, iz);
        const b = at(ix + 1, iz);
        const c = at(ix, iz + 1);
        const d = at(ix + 1, iz + 1);
        if (Math.max(a.h, b.h, c.h, d.h) < 0.25) continue;
        if (Math.max(a.h, b.h, c.h) >= 0.02) {
          pushVertex(a); pushVertex(c); pushVertex(b);
        }
        if (Math.max(b.h, c.h, d.h) >= 0.02) {
          pushVertex(b); pushVertex(c); pushVertex(d);
        }
      }
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    return geometry;
  }

  function pyramidPart(
    positions: number[],
    colors: number[],
    radius: number,
    baseY: number,
    height: number,
    color: Color,
  ): void {
    const sides = 6;
    for (let i = 0; i < sides; i += 1) {
      const a0 = (i / sides) * Math.PI * 2;
      const a1 = ((i + 1) / sides) * Math.PI * 2;
      const x0 = Math.cos(a0) * radius;
      const z0 = Math.sin(a0) * radius;
      const x1 = Math.cos(a1) * radius;
      const z1 = Math.sin(a1) * radius;
      positions.push(x0, baseY, z0, x1, baseY, z1, 0, baseY + height, 0);
      for (let k = 0; k < 3; k += 1) colors.push(color.r, color.g, color.b);
    }
  }

  function coniferGeometry(): BufferGeometry {
    const positions: number[] = [];
    const colors: number[] = [];
    const dark = new Color(0x355f43);
    const light = new Color(0x447451);
    pyramidPart(positions, colors, 1.0, 0.2, 2.1, dark);
    pyramidPart(positions, colors, 0.74, 1.25, 1.9, light);
    pyramidPart(positions, colors, 0.48, 2.25, 1.6, dark);
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
    geometry.computeVertexNormals();
    return geometry;
  }

  function broadleafGeometry(): BufferGeometry {
    const geometry = new IcosahedronGeometry(1, 0).toNonIndexed();
    const count = geometry.getAttribute('position').count;
    const colors = new Float32Array(count * 3);
    const green = new Color(0x4f7f4a);
    for (let i = 0; i < count; i += 1) {
      colors[i * 3] = green.r;
      colors[i * 3 + 1] = green.g;
      colors[i * 3 + 2] = green.b;
    }
    geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
    geometry.scale(1.35, 1.1, 1.35);
    geometry.computeVertexNormals();
    return geometry;
  }

  function addGrove(
    group: Group,
    stages: RidgeStage[],
    material: MeshStandardMaterial,
  ): void {
    const random = rngFactory(0x470e5);
    const conifers: Matrix4[] = [];
    const broadleaf: Matrix4[] = [];
    for (const stage of stages) {
      const baseY = stageBaseY(stage);
      for (let tree = 0; tree < 26; tree += 1) {
        for (let attempt = 0; attempt < 12; attempt += 1) {
          const angle = random() * Math.PI * 2;
          const radius = Math.sqrt(random()) * stage.radius * 0.92;
          const x = stage.x + Math.cos(angle) * radius;
          const z = stage.z + Math.sin(angle) * radius;
          const h = ridgeHeightAt(x, z, stage);
          if (h < stage.height * 0.08 || h > stage.height * 0.62) continue;
          const scale = 0.8 + random() * 0.75;
          const matrix = new Matrix4().compose(
            new Vector3(x, baseY + h, z),
            new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), random() * Math.PI * 2),
            new Vector3(scale, scale, scale),
          );
          if (random() < 0.72) conifers.push(matrix);
          else broadleaf.push(matrix);
          break;
        }
      }
    }
    const makeInstances = (
      geometry: BufferGeometry,
      matrices: Matrix4[],
      name: string,
    ): void => {
      if (matrices.length === 0) {
        geometry.dispose();
        return;
      }
      const mesh = new InstancedMesh(geometry, material, matrices.length);
      mesh.name = name;
      for (let i = 0; i < matrices.length; i += 1) mesh.setMatrixAt(i, matrices[i]);
      mesh.instanceMatrix.needsUpdate = true;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      mesh.frustumCulled = false;
      group.add(mesh);
    };
    makeInstances(coniferGeometry(), conifers, 'hill-conifers');
    makeInstances(broadleafGeometry(), broadleaf, 'hill-broadleaf');
  }

  export function createMountains(): WorldPart {
    const group = new Group();
    group.name = 'mountains';
    const material = new MeshStandardMaterial({
      vertexColors: true,
      roughness: 1,
      metalness: 0,
      flatShading: true,
    });
    for (const stage of MOUNTAIN_STAGES) {
      const mesh = new Mesh(ridgeGeometry(stage), material);
      mesh.name = `ridge-${stage.palette}`;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      group.add(mesh);
    }
    addGrove(
      group,
      MOUNTAIN_STAGES.filter((stage) => stage.palette === 'near'),
      material,
    );
    return { group, colliders: [] };
  }
  ```

  Материал создаётся внутри `createMountains()`, поэтому повторные вызовы (тесты, перезапуск) независимы.

- [ ] **Step 2: Обновить цвета рельефа в `src/game/scene/terrain.ts`**

  Добавить константы после `HIGH`:

  ```ts
  const FOREST_FLOOR = new Color(0x4c6b43);
  const MEADOW = new Color(0x9cbb68);
  const FLOWER_TINT = new Color(0xe4c96a);
  const WET_SAND = new Color(0x8f8467);
  ```

  Заменить `terrainColor` целиком:

  ```ts
  function terrainColor(
    x: number,
    z: number,
    height: number,
    slope: number,
    target: Color,
  ): void {
    const variation = noise(x, z) * 0.5 + 0.5;
    target.copy(GRASS).lerp(GRASS_LIGHT, variation * 0.6);
    target.lerp(GRASS_DARK, Math.max(0, -noise(x * 1.7, z * 1.5)) * 0.35);

    const forest = Math.max(0, noise(x * 0.42 + 31, z * 0.38 - 17));
    target.lerp(FOREST_FLOOR, Math.min(0.55, forest * 0.75));

    const meadow = Math.max(0, noise(x * 0.31 - 47, z * 0.33 + 23) - 0.1);
    target.lerp(MEADOW, Math.min(0.5, meadow * 0.8));

    const flowerPatch =
      Math.max(0, noise(x * 1.9 + 5, z * 1.8 - 9)) *
      Math.max(0, 1 - slope);
    if (flowerPatch > 0.52) {
      target.lerp(FLOWER_TINT, Math.min(0.28, (flowerPatch - 0.52) * 0.9));
    }

    if (height < WATER_LEVEL + 1.1) {
      const amount = Math.min(1, (WATER_LEVEL + 1.1 - height) / 1.6);
      target.lerp(SAND, amount * 0.9);
      target.lerp(WET_SAND, Math.max(0, 0.4 - height - WATER_LEVEL) * 0.5);
    }

    if (slope > 0.42) {
      target.lerp(ROCK, Math.min(0.88, (slope - 0.42) * 1.55));
    }

    if (height > 11) {
      target.lerp(HIGH, Math.min(0.6, (height - 11) / 18));
    }
  }
  ```

  Высоты, `plaza()`, сетку `PlaneGeometry(TERRAIN_SIZE.x, TERRAIN_SIZE.z, 180, 190)`, `detailTexture().repeat.set(90,90)` и 4 коллайдера не менять.

- [ ] **Step 3: Проверка**

  Run: `npx tsc --noEmit`, `npm test`, `rg -n "ConeGeometry" src/game/scene/mountains.ts` (в PowerShell: `Select-String -Path src/game/scene/mountains.ts -Pattern ConeGeometry` — ничего не найдёт).
  Expected: ошибок нет; визуально в `npm run dev` горы — многоглавые хребты с лесистыми холмами, скалами и снегом.

- [ ] **Step 4: Коммит**

  Commit: `feat: replace cone mountains with ridge massifs and richer terrain colors`

### Task 9: Наполнение деревни, заборы Kenney, чистка `nature.ts` и статичного дыма

**Files:**
- Modify: `src/game/scene/props.ts` (новые билдеры декора и шаблонных батчей)
- Modify: `src/game/scene/nature.ts` (убрать старую растительность и `setDensity`; загон с забором Kenney и пушистыми овцами; `createNature(assets?)`)
- Modify: `src/game/scene/village.ts` (убрать дым мастерской, заменить конусные навесы, добавить наполнение, `createVillage(assets?)`)
- Modify: `src/game/scene/buildings.ts` (`chimney()` без статичных клубов дыма)

**Interfaces:**
- Consumes: `WorldAssetLibrary` из `assets/worldAssets.ts`; `terrainHeightAt`, `groundHeightAt`; `plotAabb`, `PLOT_DEFS`, `SQUARE`; существующие экспорты `props.ts` (`createBarrel`, `createCrate`, `createBench`, `createFlowerBed`, `createMarketStall`, `createCart`, `createHaystack`, `createPottedPlant`, `createBush`, `createFence(length = 4)`).
- Produces:
  - `props.ts`: `TemplatePlacement`, `buildTemplateBatch(assets, items): Group`, `buildFenceRun(assets, corners, withGate?): Group`, `createLaundryLine(length?): Group`, `createGarland(length?, flags?): Group`, `createSackPile(): Group`, `createCampfire(): Group`, `createBasket(): Group`.
  - `nature.ts`: `createNature(assets?: WorldAssetLibrary): WorldPart` (без `setDensity`; `update` анимирует только мельницу и лодку).
  - `village.ts`: `createVillage(assets?: WorldAssetLibrary): WorldPart` (без `update`; дым — в `ambientLife`).
  - `buildings.ts`: `chimney()` рисует только трубу и ободок.

- [ ] **Step 1: Дополнить `src/game/scene/props.ts`**

  Расширить импорты:

  ```ts
  import {
    BoxGeometry,
    BufferGeometry,
    CylinderGeometry,
    DoubleSide,
    Group,
    Matrix4,
    Mesh,
    PlaneGeometry,
    Quaternion,
    SphereGeometry,
    Vector3,
  } from 'three';
  import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
  import type { WorldAssetLibrary } from '../assets/worldAssets';
  import { terrainHeightAt } from '../world/heightfield';
  ```

  В конец файла добавить:

  ```ts
  export interface TemplatePlacement {
    templateId: string;
    x: number;
    z: number;
    y?: number;
    rotation?: number;
    scale?: number;
  }

  export function buildTemplateBatch(
    assets: WorldAssetLibrary | undefined,
    items: TemplatePlacement[],
  ): Group {
    const group = new Group();
    group.name = 'template-batch';
    if (!assets || items.length === 0) return group;
    const buckets = new Map<'kaykit' | 'kenney', BufferGeometry[]>();
    for (const item of items) {
      const template = assets.templates.get(item.templateId);
      if (!template) continue;
      const s = item.scale ?? 1;
      const matrix = new Matrix4().compose(
        new Vector3(item.x, item.y ?? terrainHeightAt(item.x, item.z), item.z),
        new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), item.rotation ?? 0),
        new Vector3(s, s, s),
      );
      const g = template.geometry.clone().applyMatrix4(matrix);
      const list = buckets.get(template.materialKind) ?? [];
      list.push(g);
      buckets.set(template.materialKind, list);
    }
    for (const [kind, list] of buckets) {
      const merged = mergeGeometries(list, false);
      for (const g of list) g.dispose();
      if (!merged) continue;
      merged.computeBoundingSphere();
      const mesh = new Mesh(
        merged,
        kind === 'kaykit' ? assets.kaykitMaterial : assets.kenneyMaterial,
      );
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
    }
    return group;
  }

  export function buildFenceRun(
    assets: WorldAssetLibrary | undefined,
    corners: Array<{ x: number; z: number }>,
    withGate = false,
  ): Group {
    if (!assets) return new Group();
    const items: TemplatePlacement[] = [];
    for (let i = 0; i < corners.length - 1; i += 1) {
      const start = corners[i];
      const end = corners[i + 1];
      const dx = end.x - start.x;
      const dz = end.z - start.z;
      const length = Math.hypot(dx, dz);
      if (length < 0.2) continue;
      const pieces = Math.max(1, Math.round(length / 2.6));
      const rotation = Math.atan2(-dz, dx);
      const gateIndex = withGate && i === 0 ? Math.floor(pieces / 2) : -1;
      for (let piece = 0; piece < pieces; piece += 1) {
        const t = (piece + 0.5) / pieces;
        const x = start.x + dx * t;
        const z = start.z + dz * t;
        const pieceLength = length / pieces;
        const templateId = piece === gateIndex
          ? 'fence_gate'
          : piece % 4 === 3
            ? 'fence_simple'
            : 'fence_planks';
        items.push({
          templateId,
          x,
          z,
          rotation,
          scale: pieceLength / 2.8,
        });
      }
    }
    for (let i = 0; i < corners.length - 1; i += 1) {
      const corner = corners[i];
      const next = corners[i + 1];
      const rotation = Math.atan2(-(next.z - corner.z), next.x - corner.x);
      items.push({ templateId: 'fence_corner', x: corner.x, z: corner.z, rotation, scale: 0.8 });
    }
    return buildTemplateBatch(assets, items);
  }

  export function createLaundryLine(length = 4.5): Group {
    const group = new Group();
    group.name = 'laundry';
    const postHeight = 2.3;
    for (const side of [-1, 1]) {
      const post = add(
        group,
        new CylinderGeometry(0.07, 0.09, postHeight, 6),
        PALETTE.woodDark,
        (side * length) / 2,
        postHeight / 2,
        0,
      );
      post.castShadow = true;
    }
    add(
      group,
      new BoxGeometry(length, 0.03, 0.03),
      PALETTE.wood,
      0,
      postHeight - 0.12,
      0,
    );
    const clothes = [PALETTE.wallWhite, PALETTE.coral, PALETTE.mustard, PALETTE.teal, PALETTE.wall];
    const count = 5;
    for (let i = 0; i < count; i += 1) {
      const t = (i + 0.5) / count;
      const width = 0.62;
      const height = i % 2 === 0 ? 0.85 : 0.65;
      const cloth = new Mesh(
        new PlaneGeometry(width, height),
        toonMaterial(clothes[i % clothes.length], { side: DoubleSide }),
      );
      cloth.position.set(
        -length / 2 + length * t,
        postHeight - 0.2 - height / 2,
        0.03,
      );
      cloth.rotation.y = (i % 2 === 0 ? 1 : -1) * 0.08;
      cloth.castShadow = true;
      group.add(cloth);
    }
    return group;
  }

  export function createGarland(length = 10, flags = 14): Group {
    const group = new Group();
    group.name = 'garland';
    const rope = add(
      group,
      new CylinderGeometry(0.02, 0.02, length, 4),
      PALETTE.woodDark,
      0,
      0,
      0,
    );
    rope.rotation.z = Math.PI / 2;
    const colors = [PALETTE.coral, PALETTE.mustard, PALETTE.teal, PALETTE.wallWhite, PALETTE.roof];
    for (let i = 0; i < flags; i += 1) {
      const t = (i + 0.5) / flags;
      const x = -length / 2 + length * t;
      const sag = -Math.sin(Math.PI * t) * 0.28;
      const flag = new Mesh(
        new PlaneGeometry(0.24, 0.32),
        toonMaterial(colors[i % colors.length], { side: DoubleSide }),
      );
      flag.position.set(x, sag - 0.18, 0.01);
      flag.rotation.z = Math.sin(Math.PI * t) * 0.12;
      group.add(flag);
    }
    return group;
  }

  export function createSackPile(): Group {
    const group = new Group();
    group.name = 'sacks';
    const spots: Array<[number, number, number, number]> = [
      [0, 0.34, 0, 1],
      [0.62, 0.3, 0.18, 0.9],
      [0.28, 0.3, 0.55, 0.85],
      [0.3, 0.82, 0.18, 0.8],
    ];
    for (const [x, y, z, s] of spots) {
      const sack = add(group, new SphereGeometry(0.42, 7, 5), 0xd9c39a, x, y, z);
      sack.scale.set(s * 1.05, s * 0.92, s * 0.9);
    }
    add(group, new CylinderGeometry(0.16, 0.2, 0.1, 6), PALETTE.woodDark, 0.3, 1.14, 0.18);
    return group;
  }

  export function createCampfire(): Group {
    const group = new Group();
    group.name = 'campfire';
    for (let i = 0; i < 7; i += 1) {
      const angle = (i / 7) * Math.PI * 2;
      const stone = add(
        group,
        new SphereGeometry(0.16, 5, 4),
        PALETTE.stoneDark,
        Math.cos(angle) * 0.55,
        0.1,
        Math.sin(angle) * 0.55,
      );
      stone.scale.y = 0.7;
    }
    for (let i = 0; i < 3; i += 1) {
      const log = add(group, new CylinderGeometry(0.1, 0.1, 0.8, 6), PALETTE.woodDark, 0, 0.14, 0);
      log.rotation.z = Math.PI / 2.3;
      log.rotation.y = (i / 3) * Math.PI;
    }
    const ember = add(group, new SphereGeometry(0.22, 6, 4), 0xff8a3d, 0, 0.2, 0);
    ember.scale.y = 0.5;
    return group;
  }

  export function createBasket(): Group {
    const group = new Group();
    const body = add(group, new CylinderGeometry(0.3, 0.23, 0.32, 8, 1, true), PALETTE.wood, 0, 0.16, 0);
    const material = body.material as ReturnType<typeof toonMaterial>;
    material.side = DoubleSide;
    add(group, new CylinderGeometry(0.23, 0.23, 0.04, 8), PALETTE.woodDark, 0, 0.02, 0);
    const handle = new Mesh(
      new SphereGeometry(0.32, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2),
      toonMaterial(PALETTE.woodDark),
    );
    handle.scale.set(1, 0.7, 0.25);
    handle.position.y = 0.3;
    group.add(handle);
    return group;
  }
  ```

  `CylinderGeometry(..., true)` с открытыми торцами + `DoubleSide` для корзины — ок; `SphereGeometry` с phi/theta-диапазонами создаёт дугу ручки.

- [ ] **Step 2: Почистить `src/game/scene/nature.ts`**

  1. Удалить функции старой растительности целиком: `createTrees`, `createBushes`, `createRocks`, `createReeds`, `createFlowers`, `createLilyPads` и их вспомогательные функции (`treeCrown`, `addLeafBlob` и т.п., если использовались только ими). Оставить `rngFactory` (нужен загону), `distanceToRoads`/`VILLAGE_SITES`/`isOpenGround` можно оставить (экспорт `isOpenGround` не ломать), `distanceToSegment`, `createPlatforms`, `createDock`, `createWindmill`, `createBoat`, `fenceLine`, `createPaddock`, `createViewpoint`, `createSignpost`.
  2. Импортировать `buildFenceRun, buildTemplateBatch, createCampfire` из `./props` и `type WorldAssetLibrary` из `../assets/worldAssets`. Убрать ставшие неиспользуемыми импорты (`ConeGeometry`, `DodecahedronGeometry`, `InstancedMesh`, `Object3D` — если ещё где-то используются, оставить; `tsc` подскажет).
  3. Заменить `fenceLine(...)` вызовы в `createPaddock`:

     ```ts
     function createPaddock(assets?: WorldAssetLibrary): Group {
       const group = new Group();
       group.name = 'paddock';
       const corners: Point[] = [
         { x: -102, z: 38 },
         { x: -82, z: 38 },
         { x: -82, z: 58 },
         { x: -102, z: 58 },
       ];
       const run = buildFenceRun(
         assets,
         [...corners, corners[0]],
         true,
       );
       if (assets) {
         group.add(run);
       } else {
         for (let i = 0; i < corners.length; i += 1) {
           fenceLine(group, corners[i], corners[(i + 1) % corners.length], i === 0);
         }
       }
       const sheepRng = rngFactory(117);
       for (let i = 0; i < 6; i += 1) {
         const x = -98 + sheepRng() * 13;
         const z = 42 + sheepRng() * 12;
         const ground = terrainHeightAt(x, z);
         const sheep = new Group();
         sheep.position.set(x, ground, z);
         sheep.rotation.y = sheepRng() * Math.PI * 2;
         for (const [wx, wy, wz, wr] of [
           [0, 0.74, 0, 0.5],
           [-0.28, 0.7, 0.08, 0.38],
           [0.3, 0.7, -0.06, 0.38],
           [0.05, 0.86, 0.1, 0.36],
           [0.05, 0.66, -0.26, 0.34],
         ] as Array<[number, number, number, number]>) {
           const wool = new Mesh(
             new SphereGeometry(wr, 7, 5),
             material(0xeee8d8),
           );
           wool.position.set(wx, wy, wz);
           wool.castShadow = true;
           sheep.add(wool);
         }
         addBox(sheep, 0.4, 0.4, 0.42, 0.62, 0.78, 0, 0x413a31);
         for (const [legX, legZ] of [
           [-0.3, -0.18],
           [0.3, -0.18],
           [-0.3, 0.18],
           [0.3, 0.18],
         ] as Array<[number, number]>) {
           addBox(sheep, 0.11, 0.45, 0.11, legX, 0.25, legZ, 0x40382d);
         }
         group.add(sheep);
       }
       return group;
     }
     ```

  4. Заменить `createNature` на:

     ```ts
     export function createNature(assets?: WorldAssetLibrary): WorldPart {
       const group = new Group();
       group.name = 'nature';
       const colliders: Collider[] = [];
       const updates: Array<(dt: number) => void> = [];

       const platforms = createPlatforms();
       group.add(platforms.group);
       colliders.push(...platforms.colliders);

       const dock = createDock();
       group.add(dock.group);
       colliders.push(dock.collider);

       const windmill = createWindmill();
       group.add(windmill.group);
       colliders.push(windmill.collider);
       updates.push(windmill.update);

       const boat = createBoat();
       group.add(boat.group);
       updates.push(boat.update);

       group.add(createPaddock(assets));

       const viewpoint = createViewpoint();
       group.add(viewpoint.group);
       colliders.push(...viewpoint.colliders);

       group.add(createSignpost());

       // Декор у причала и смотровой: камыши/лилии и кострище.
       const reeds = buildTemplateBatch(assets, [
         { templateId: 'grass_leafsLarge', x: -42.5, z: 93.5, scale: 1.5, rotation: 0.4 },
         { templateId: 'grass_leafsLarge', x: -43.2, z: 95.4, scale: 1.8, rotation: 1.7 },
         { templateId: 'grass_large', x: -41.8, z: 96.6, scale: 1.6, rotation: 2.5 },
         { templateId: 'grass_leafsLarge', x: -32.5, z: 97.2, scale: 1.7, rotation: 0.9 },
         { templateId: 'grass_leafsLarge', x: -30.8, z: 96.3, scale: 1.5, rotation: 2.2 },
         { templateId: 'grass_large', x: -38.4, z: 97.8, scale: 1.4, rotation: 1.1 },
         { templateId: 'lily_large', x: -44, y: WATER_LEVEL - 0.02, z: 95, scale: 1.1 },
         { templateId: 'lily_small', x: -42, y: WATER_LEVEL - 0.02, z: 97.4, scale: 1.2 },
         { templateId: 'lily_large', x: -29.6, y: WATER_LEVEL - 0.02, z: 95.6, scale: 1.1 },
       ]);
       group.add(reeds);
       const campfire = createCampfire();
       campfire.position.set(-120.2, terrainHeightAt(-120.2, -66.2), -66.2);
       group.add(campfire);
       for (const [lx, lz] of [
         [-121.4, -64.8],
         [-119.2, -64.9],
         [-120.3, -67.6],
       ] as Array<[number, number]>) {
         const log = addBox(group, 1.2, 0.36, 0.36, lx, terrainHeightAt(lx, lz) + 0.18, lz, 0x8b6a48);
         log.castShadow = true;
       }

       return {
         group,
         colliders,
         update: (dt: number) => {
           for (const update of updates) update(dt);
         },
       };
     }
     ```

     В импорты `nature.ts` добавить `buildTemplateBatch, createCampfire` из `./props` и `type WorldAssetLibrary` из `../assets/worldAssets` (согласно шагу 2); `WATER_LEVEL` уже импортирован. Возврат `setDensity` убрать.

- [ ] **Step 3: Убрать статичный дым в `src/game/scene/buildings.ts`**

  Заменить `chimney` (строки 328–343) на:

  ```ts
  function chimney(group: Group, x: number, y: number, z: number): void {
    box(group, 0.55, 1.7, 0.55, makeMaterial(PALETTE.stoneDark), x, y, z);
    box(group, 0.7, 0.16, 0.7, makeMaterial(PALETTE.stone), x, y + 0.93, z);
  }
  ```

  Удалить неиспользуемые после этого импорты (`SphereGeometry`, `toonMaterial` — если не используются в других местах файла). Позиции вызовов `chimney(...)` в `cafeModel`, `shopModel`, `bakeryModel` не менять — они понадобятся `ambientLife` для координат дымоходов (Task 10).

- [ ] **Step 4: Обновить `src/game/scene/village.ts`**

  1. Убрать импорт `ConeGeometry`. Добавить импорт `type WorldAssetLibrary` из `../assets/worldAssets`, `PLOT_DEFS, plotAabb` из `../../data/plots`, а из `./props`: `buildFenceRun, buildTemplateBatch, createBasket, createGarland, createLaundryLine, createSackPile, type TemplatePlacement`.
  2. В `workshop()` удалить блок «Дым из трубы» (строки 344–362), `let smokeTime = 0;` и свойство `update` в возвращаемом объекте (строки 377–388). Вернуть `{ group, collider }`.
  3. Добавить локальный хелпер после `cylinder` (или в конце блока хелперов):

     ```ts
     function marketCanopy(
       group: Group,
       colliders: Collider[],
       x: number,
       z: number,
       colorA: number,
       colorB: number,
     ): void {
       const ground = terrainHeightAt(x, z);
       for (const dx of [-1.05, 1.05]) {
         for (const dz of [-0.65, 0.65]) {
           cylinder(group, 0.07, 0.09, 2.2, PALETTE.woodDark, x + dx, ground + 1.1, z + dz);
         }
       }
       for (const side of [-1, 1]) {
         const panel = new Mesh(
           new BoxGeometry(1.95, 0.09, 1.05),
           material(side < 0 ? colorA : colorB),
         );
         panel.position.set(x + side * 0.5, ground + 2.48, z);
         panel.rotation.z = side * 0.42;
         panel.castShadow = true;
         group.add(panel);
       }
       box(group, 2.2, 0.75, 1.1, PALETTE.wood, x, ground + 0.375, z);
       colliders.push(boxCollider(x, z, 2.3, 1.3));
     }

     function placeGarland(
       group: Group,
       x1: number,
       z1: number,
       x2: number,
       z2: number,
       height: number,
     ): void {
       const length = Math.hypot(x2 - x1, z2 - z1);
       const garland = createGarland(length, Math.max(6, Math.round(length * 1.3)));
       garland.position.set(
         (x1 + x2) / 2,
         (terrainHeightAt(x1, z1) + terrainHeightAt(x2, z2)) / 2 + height,
         (z1 + z2) / 2,
       );
       garland.rotation.y = Math.atan2(-(z2 - z1), x2 - x1);
       group.add(garland);
     }
     ```

  4. Изменить сигнатуру: `export function createVillage(assets?: WorldAssetLibrary): WorldPart`. Удалить `const updates` и `updates.push(workshopPart.update)`; в возврате удалить `update`.
  5. Удалить старый блок конусных навесов (строки 744–759) и на его месте вызвать:

     ```ts
     marketCanopy(group, colliders, -18, -56, 0xc06b4d, 0xe8c987);
     marketCanopy(group, colliders, 18, -56, 0x5f8469, 0xf2e2b8);
     ```

  6. Перед `const windows = new WindowGlow(); windows.collect(group);` добавить наполнение:

     ```ts
     // Гирлянды и флажки над площадью.
     placeGarland(group, -20, -58, -20, -70, 3.4);
     placeGarland(group, 20, -58, 20, -70, 3.4);
     placeGarland(group, -10, -81.2, 10, -81.2, 3.6);
     placeGarland(group, -15, -44, 15, -44, 3.4);

     // Бельё во дворах.
     for (const [x, z, rotation, length] of [
       [-27, -72.5, 0.35, 4.2],
       [24.5, -73, -0.3, 4.4],
       [-25.5, -53, 0.12, 3.6],
     ] as Array<[number, number, number, number]>) {
       const line = createLaundryLine(length);
       line.position.set(x, terrainHeightAt(x, z), z);
       line.rotation.y = rotation;
       group.add(line);
     }

     // Мешки у мельницы и корзины у причала.
     for (const [x, z, rotation] of [
       [-108.4, 20.4, 0.4],
       [-108.1, 18.3, 1.3],
     ] as Array<[number, number, number]>) {
       const sacks = createSackPile();
       sacks.position.set(x, terrainHeightAt(x, z), z);
       sacks.rotation.y = rotation;
       group.add(sacks);
     }
     const windmillBarrel = createBarrel();
     windmillBarrel.position.set(-108.9, terrainHeightAt(-108.9, 22.1), 22.1);
     group.add(windmillBarrel);
     for (const [x, z] of [[-38.4, 95.1], [-36.9, 95.6]] as Array<[number, number]>) {
       const basket = createBasket();
       basket.position.set(x, groundHeightAt(x, z), z);
       group.add(basket);
     }

     // Овощи и корзины на прилавках.
     if (assets) {
       const produce: TemplatePlacement[] = [];
       const stalls: Array<[number, number, number]> = [
         [40.6, 1.8, -0.2],
         [43.1, 4.2, 0.1],
         [47.4, 1.8, -0.15],
       ];
       const crops = ['crop_pumpkin', 'crop_carrot', 'crop_melon', 'crop_turnip'];
       stalls.forEach(([sx, sz, rot], stallIndex) => {
         for (let i = 0; i < 4; i += 1) {
           const along = -0.55 + i * 0.36;
           const px = sx + Math.cos(rot) * along + Math.sin(rot) * 0.12;
           const pz = sz - Math.sin(rot) * along + Math.cos(rot) * 0.12;
           produce.push({
             templateId: crops[(stallIndex + i) % crops.length],
             x: px,
             z: pz,
             y: terrainHeightAt(sx, sz) + 1.02,
             rotation: i * 1.3,
             scale: 0.34,
           });
         }
       });
       group.add(buildTemplateBatch(assets, produce));
     }

     // Палисадники и ограды у части участков (без коллайдеров).
     if (assets) {
       group.add(buildFenceRun(assets, [
         { x: -27, z: -75.5 },
         { x: -22, z: -75.5 },
         { x: -22, z: -71.5 },
       ]));
       group.add(buildFenceRun(assets, [
         { x: 22, z: -71.5 },
         { x: 22, z: -75.5 },
         { x: 27, z: -75.5 },
       ]));
       for (const plot of PLOT_DEFS.slice(0, 4)) {
         const boxAabb = plotAabb(plot);
         group.add(buildFenceRun(assets, [
           { x: boxAabb.minX + 1, z: boxAabb.minZ - 1.6 },
           { x: boxAabb.maxX - 1, z: boxAabb.minZ - 1.6 },
         ]));
       }
     }
     ```

     (Кострище на смотровой площадке строит `createNature` из шага 2 — в `village.ts` его не дублировать.)

  7. `WindowGlow.collect(group)` и `setNight` не трогать; коллизии лавок, телеги, прилавков, колодца, доски, зданий сохранить. Новые коллайдеры: только `marketCanopy` (2.3×1.3).

- [ ] **Step 5: Проверка**

  Run: `npx tsc --noEmit`, `npm test`.
  Expected: тесты зелёные. В `Game.ts` на этом шаге всё ещё `createVillage()`/`createNature()` без аргументов и `village.update?.()`/`nature.setDensity?.()` — это допустимо до Task 13; проверка `tsc` проходит, т.к. `update`/`setDensity` опциональны в `WorldPart`.

- [ ] **Step 6: Коммит**

  Commit: `feat: fill village with decor and Kenney fences, remove static smoke`

### Task 10: Атмосферная динамика, фоновые жители и животные (`ambientLife.ts`)

**Files:**
- Create: `src/game/scene/ambientLife.ts`
- (`Game.ts` подключит модуль в Task 13.)

**Interfaces:**
- Consumes: `PLOT_DEFS`, `plotLocalToWorld`, `TOWN_HALL_POSITION`, `WORKSHOP_POSITION`, `NPC_CAFE_POSITION`, `NPC_HOTEL_POSITION`, `CLINIC_POSITION`; `PlotState`, `BusinessType`; `LAKE`, `WATER_LEVEL`; `terrainHeightAt`, `rngFactory`; `toonMaterial`; `PALETTE`; `RoundedBoxGeometry`, `mergeGeometries`.
- Produces:
  - `AmbientLifeStats { residents; animals; birds; butterflies; fireflies; leaves; smoke }`
  - `class AmbientLife`:
    - `readonly group: Group`
    - `setViewer(x: number, z: number): void` — отключает тени жителей/животных дальше 45 м от игрока
    - `setRatio(ratio: number): void` — масштаб динамики (`ambientRatio`: 0.5 / 1 / 1.3)
    - `syncBusinesses(plots: Record<string, PlotState>): void` — дымовые трубы построенных кафе/магазинов/пекарен
    - `update(dt: number, time: number, night: number): void`
    - `getStats(): AmbientLifeStats`
    - `dispose(): void`

- [ ] **Step 1: Создать `src/game/scene/ambientLife.ts`**

  ```ts
  import {
    AdditiveBlending,
    BoxGeometry,
    BufferGeometry,
    CanvasTexture,
    Color,
    CylinderGeometry,
    DoubleSide,
    DynamicDrawUsage,
    Euler,
    Float32BufferAttribute,
    Group,
    InstancedMesh,
    Matrix4,
    MathUtils,
    Mesh,
    MeshBasicMaterial,
    Object3D,
    PlaneGeometry,
    Points,
    PointsMaterial,
    Quaternion,
    SphereGeometry,
    Sprite,
    SpriteMaterial,
    Vector3,
    type MeshToonMaterial,
  } from 'three';
  import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
  import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
  import {
    CLINIC_POSITION,
    NPC_CAFE_POSITION,
    NPC_HOTEL_POSITION,
    PLOT_DEFS,
    TOWN_HALL_POSITION,
    WORKSHOP_POSITION,
    plotLocalToWorld,
  } from '../../data/plots';
  import type { BusinessType, PlotState } from '../../data/types';
  import { LAKE, WATER_LEVEL } from '../../data/world';
  import { terrainHeightAt } from '../world/heightfield';
  import { rngFactory } from '../world/placement';
  import { toonMaterial } from './materials';
  import { PALETTE } from './palette';

  export interface AmbientLifeStats {
    residents: number;
    animals: number;
    birds: number;
    butterflies: number;
    fireflies: number;
    leaves: number;
    smoke: number;
  }

  const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

  function coloredPart(
    geometry: BufferGeometry,
    color: number,
    x = 0,
    y = 0,
    z = 0,
    sx = 1,
    sy = 1,
    sz = 1,
    rx = 0,
    ry = 0,
    rz = 0,
  ): BufferGeometry {
    const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    geometry.dispose();
    const matrix = new Matrix4().compose(
      new Vector3(x, y, z),
      new Quaternion().setFromEuler(new Euler(rx, ry, rz)),
      new Vector3(sx, sy, sz),
    );
    g.applyMatrix4(matrix);
    for (const name of Object.keys(g.attributes)) {
      if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
    }
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    const count = g.getAttribute('position').count;
    const c = new Color(color);
    const data = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      data[i * 3] = c.r;
      data[i * 3 + 1] = c.g;
      data[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new Float32BufferAttribute(data, 3));
    return g;
  }

  function mergeColored(parts: BufferGeometry[]): BufferGeometry {
    const merged = mergeGeometries(parts, false);
    for (const part of parts) part.dispose();
    if (!merged) return new BufferGeometry();
    merged.computeBoundingSphere();
    return merged;
  }

  function makeSmokeTexture(): CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, 64, 64);
      const gradient = ctx.createRadialGradient(32, 32, 3, 32, 32, 30);
      gradient.addColorStop(0, 'rgba(255,255,255,0.95)');
      gradient.addColorStop(0.5, 'rgba(245,248,250,0.55)');
      gradient.addColorStop(1, 'rgba(240,244,248,0)');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, 64, 64);
    }
    const texture = new CanvasTexture(canvas);
    texture.needsUpdate = true;
    return texture;
  }

  interface SmokeSpec {
    x: number;
    y: number;
    z: number;
    puffs: number;
    interval: number;
    driftX: number;
    driftZ: number;
    phase: number;
  }

  interface SmokeEntry {
    spec: SmokeSpec;
    sprites: Sprite[];
    materials: SpriteMaterial[];
  }

  const MAX_BUSINESS_PIPES = 4;
  const CHIMNEY_BUSINESS: Partial<Record<BusinessType, { x: number; y: number; z: number }>> = {
    cafe: { x: 2.35, y: 6.25, z: -0.9 },
    shop: { x: 2.7, y: 6.7, z: -1.1 },
    bakery: { x: 2.35, y: 5.95, z: -0.9 },
  };

  function baseSmokeSpecs(): SmokeSpec[] {
    const ground = (x: number, z: number): number => terrainHeightAt(x, z);
    return [
      {
        x: TOWN_HALL_POSITION.x,
        y: ground(TOWN_HALL_POSITION.x, TOWN_HALL_POSITION.z) + 9.45,
        z: TOWN_HALL_POSITION.z - 0.4,
        puffs: 4,
        interval: 1.1,
        driftX: 0.9,
        driftZ: -0.35,
        phase: 0.1,
      },
      {
        x: WORKSHOP_POSITION.x + 3.5,
        y: ground(WORKSHOP_POSITION.x, WORKSHOP_POSITION.z) + 7.2,
        z: WORKSHOP_POSITION.z - 1.4,
        puffs: 4,
        interval: 0.95,
        driftX: 1.0,
        driftZ: -0.35,
        phase: 0.35,
      },
      {
        x: NPC_CAFE_POSITION.x - 1.2,
        y: ground(NPC_CAFE_POSITION.x, NPC_CAFE_POSITION.z) + 5.9,
        z: NPC_CAFE_POSITION.z - 0.7,
        puffs: 3,
        interval: 1.25,
        driftX: 0.7,
        driftZ: -0.5,
        phase: 0.6,
      },
      {
        x: NPC_HOTEL_POSITION.x,
        y: ground(NPC_HOTEL_POSITION.x, NPC_HOTEL_POSITION.z) + 10.05,
        z: NPC_HOTEL_POSITION.z - 0.8,
        puffs: 4,
        interval: 1.35,
        driftX: 0.85,
        driftZ: -0.4,
        phase: 0.85,
      },
      {
        x: CLINIC_POSITION.x,
        y: ground(CLINIC_POSITION.x, CLINIC_POSITION.z) + 7.0,
        z: CLINIC_POSITION.z - 0.8,
        puffs: 3,
        interval: 1.15,
        driftX: 0.65,
        driftZ: -0.3,
        phase: 0.2,
      },
    ];
  }

  interface RoutePoint {
    x: number;
    z: number;
  }

  const SQUARE_ROUTE: RoutePoint[] = [
    { x: -16, z: -49.2 },
    { x: -10.5, z: -54 },
    { x: -11.5, z: -63 },
    { x: -5, z: -67.5 },
    { x: 6, z: -67.5 },
    { x: 14.8, z: -68.8 },
    { x: 13, z: -59 },
    { x: 8.5, z: -53.5 },
    { x: -1, z: -46.5 },
    { x: -10, z: -46.8 },
  ];

  const WEST_ROUTE: RoutePoint[] = [
    { x: -24, z: -44 },
    { x: -23, z: -33 },
    { x: -21.5, z: -22 },
    { x: -19.5, z: -9 },
    { x: -18, z: 4 },
    { x: -20, z: 12 },
    { x: -23, z: 6 },
    { x: -25, z: -5 },
    { x: -25.5, z: -20 },
    { x: -24.5, z: -34 },
  ];

  interface ResidentDef {
    build: 'slim' | 'stout' | 'tall';
    shirt: number;
    pants: number;
    hair: number;
    skin: number;
    hat: 'straw' | 'kerchief' | 'cap' | 'none';
    hatColor: number;
    skirt: boolean;
    apron: number | null;
    route: 'square' | 'west';
    start: number;
    speed: number;
    seed: number;
    sitIndex?: number;
    sitX?: number;
    sitZ?: number;
    sitYaw?: number;
    talkIndex?: number;
    talkOffsetX?: number;
    talkYaw?: number;
  }

  const RESIDENT_DEFS: ResidentDef[] = [
    {
      build: 'stout', shirt: PALETTE.coral, pants: 0x5e4a3c, hair: 0x9a9a9a,
      skin: 0xf0bd92, hat: 'kerchief', hatColor: PALETTE.teal, skirt: true,
      apron: PALETTE.wallWhite, route: 'square', start: 0, speed: 1.05, seed: 1,
      sitIndex: 0, sitX: -16, sitZ: -50.1, sitYaw: 0,
    },
    {
      build: 'slim', shirt: 0x7d9a5b, pants: 0x3b4250, hair: 0x4b3626,
      skin: 0xe9b58c, hat: 'straw', hatColor: 0xe8c987, skirt: false,
      apron: null, route: 'square', start: 2, speed: 1.3, seed: 2,
      talkIndex: 8, talkOffsetX: -0.55, talkYaw: Math.PI / 2,
    },
    {
      build: 'stout', shirt: PALETTE.mustard, pants: 0x6e452c, hair: 0x6b4028,
      skin: 0xf0bd92, hat: 'kerchief', hatColor: PALETTE.roof, skirt: true,
      apron: PALETTE.wallWhite, route: 'square', start: 4, speed: 1.0, seed: 3,
    },
    {
      build: 'tall', shirt: 0x5f8469, pants: 0x454b58, hair: 0x3a2a20,
      skin: 0xe9b58c, hat: 'cap', hatColor: 0x3d6668, skirt: false,
      apron: null, route: 'square', start: 6, speed: 1.25, seed: 4,
      sitIndex: 5, sitX: 16, sitZ: -70.1, sitYaw: Math.PI,
    },
    {
      build: 'slim', shirt: 0x9b7fe0, pants: 0x4f3f6e, hair: 0x8a5a3a,
      skin: 0xf0bd92, hat: 'kerchief', hatColor: PALETTE.mustard, skirt: true,
      apron: null, route: 'square', start: 8, speed: 1.15, seed: 5,
      talkIndex: 8, talkOffsetX: 0.55, talkYaw: -Math.PI / 2,
    },
    {
      build: 'tall', shirt: PALETTE.teal, pants: 0x3b4250, hair: 0x3a2a20,
      skin: 0xe9b58c, hat: 'cap', hatColor: PALETTE.woodDark, skirt: false,
      apron: null, route: 'square', start: 1, speed: 1.45, seed: 6,
    },
    {
      build: 'stout', shirt: 0x8a6a4a, pants: 0x3b4250, hair: 0x5a4636,
      skin: 0xe9b58c, hat: 'cap', hatColor: 0x4c6b43, skirt: false,
      apron: null, route: 'west', start: 0, speed: 1.1, seed: 7,
    },
    {
      build: 'slim', shirt: PALETTE.coral, pants: 0x2f6f78, hair: 0x6b4028,
      skin: 0xf0bd92, hat: 'kerchief', hatColor: PALETTE.wallWhite, skirt: true,
      apron: 0x9fd6c8, route: 'west', start: 4, speed: 1.3, seed: 8,
    },
  ];

  interface Resident {
    def: ResidentDef;
    root: Group;
    pose: Group;
    body: Mesh;
    legLeft: Mesh;
    legRight: Mesh;
    armLeft: Mesh;
    armRight: Mesh;
    route: RoutePoint[];
    target: number;
    x: number;
    z: number;
    yaw: number;
    state: 'walk' | 'pause' | 'sit' | 'talk';
    timer: number;
    phase: number;
    loops: number;
    pauseYaw: number;
  }

  interface ShadowActor {
    root: Object3D;
    meshes: Mesh[];
  }

  interface Bird {
    angle: number;
    radius: number;
    height: number;
    speed: number;
    phase: number;
    flap: number;
    size: number;
  }

  interface BirdFlock {
    mesh: Mesh;
    material: MeshBasicMaterial;
    positions: Float32Array;
    birds: Bird[];
    centerX: number;
    centerZ: number;
    capacity: number;
  }

  const BUTTERFLY_SPOTS: Array<[number, number]> = [
    [-19, -45], [19, -45], [-19, -75], [19, -75], [31.8, -52.4],
    [-30, 20], [28, 42], [-55, 62], [52, 72], [-15, -24], [8, 64], [-70, -12],
  ];
  const BUTTERFLY_COLORS = [0xef7d6a, 0xf2b544, 0x8fd3c7, 0xfff4dc, 0xb58be8, 0xff9e4f];

  interface ButterflySeed {
    cx: number;
    cz: number;
    radius: number;
    speed: number;
    phase: number;
    height: number;
    scale: number;
  }

  const FIREFLY_SPOTS: Array<[number, number]> = [
    [-20, 10], [30, 30], [-50, 58], [-72, 84], [-25, 78], [15, 68],
    [60, 60], [-35, -20], [84, 30], [-90, 40], [40, -100], [-88, -30],
    [4, 38], [-60, 25], [70, -16], [-110, 62],
  ];

  interface FireflySeed {
    cx: number;
    cz: number;
    radius: number;
    speed: number;
    phase: number;
    height: number;
    warm: number;
  }

  const GROVES: Array<[number, number]> = [
    [-96, -108], [98, -104], [-46, 62], [62, 64],
    [-26, -112], [92, 82], [-72, -80], [40, 92],
  ];

  interface LeafSeed {
    cx: number;
    cz: number;
    phase: number;
    life: number;
    drift: number;
    spin: number;
    scale: number;
  }

  interface GroundBird {
    root: Group;
    x: number;
    z: number;
    yaw: number;
    homeX: number;
    homeZ: number;
    targetX: number;
    targetZ: number;
    state: 'peck' | 'walk';
    timer: number;
    phase: number;
    speed: number;
    rooster: boolean;
    walkTime: number;
  }

  interface PetSpot {
    x: number;
    z: number;
    y: number;
    yaw: number;
  }

  interface Pet {
    kind: 'cat' | 'dog';
    root: Group;
    body: Mesh;
    tail: Group;
    spots: PetSpot[];
    spotIndex: number;
    state: 'rest' | 'walk';
    timer: number;
    x: number;
    y: number;
    z: number;
    yaw: number;
    targetX: number;
    targetY: number;
    targetZ: number;
    targetYaw: number;
    speed: number;
    wagSpeed: number;
    restMin: number;
    restMax: number;
    phase: number;
  }

  interface DuckState {
    root: Group;
    orbit: number;
    speed: number;
    phase: number;
    zRatio: number;
  }

  interface Grazer {
    root: Group;
    tail: Group;
    centerX: number;
    centerZ: number;
    radiusX: number;
    radiusZ: number;
    speed: number;
    phase: number;
    grazeAmp: number;
    tailSpeed: number;
  }

  const DUCK_ANCHOR = { x: -66, z: 86 };
  const CHICKEN_YARD = { x: -25, z: 66 };

  function makeResidentBody(def: ResidentDef): BufferGeometry {
    const width = def.build === 'stout' ? 1.14 : def.build === 'slim' ? 0.9 : 1;
    const parts: BufferGeometry[] = [];
    const add = (
      geometry: BufferGeometry,
      color: number,
      x = 0, y = 0, z = 0,
      sx = 1, sy = 1, sz = 1,
      rx = 0, ry = 0, rz = 0,
    ): void => {
      parts.push(coloredPart(geometry, color, x, y, z, sx, sy, sz, rx, ry, rz));
    };
    add(new RoundedBoxGeometry(0.6 * width, 0.68, 0.34, 2, 0.12), def.shirt, 0, 1.2, 0);
    if (def.skirt) {
      add(new CylinderGeometry(0.27 * width, 0.42 * width, 0.42, 8), def.pants, 0, 0.72, 0);
    }
    if (def.apron !== null) {
      add(new BoxGeometry(0.42 * width, 0.52, 0.06), def.apron, 0, 1.08, 0.19);
    }
    add(new CylinderGeometry(0.085, 0.1, 0.14, 8), def.skin, 0, 1.58, 0);
    add(new SphereGeometry(0.26, 12, 9), def.skin, 0, 1.84, 0);
    add(
      new SphereGeometry(0.275, 12, 7, 0, Math.PI * 2, 0, Math.PI * 0.52),
      def.hair,
      0, 1.86, -0.01,
    );
    for (const side of [-1, 1]) {
      add(new SphereGeometry(0.028, 6, 4), 0x2b2420, side * 0.085, 1.86, 0.235);
    }
    if (def.hat === 'straw') {
      add(new CylinderGeometry(0.42, 0.44, 0.05, 10), def.hatColor, 0, 2.08, 0);
      add(new CylinderGeometry(0.21, 0.24, 0.22, 10), def.hatColor, 0, 2.2, 0);
      add(new CylinderGeometry(0.245, 0.245, 0.05, 10), def.shirt, 0, 2.1, 0);
    } else if (def.hat === 'kerchief') {
      add(
        new SphereGeometry(0.29, 12, 7, 0, Math.PI * 2, 0, Math.PI * 0.58),
        def.hatColor,
        0, 1.88, -0.01,
      );
      add(
        new CylinderGeometry(0.09, 0.04, 0.28, 6),
        def.hatColor,
        0, 1.7, -0.27,
        1, 1, 1,
        0.45, 0, 0,
      );
    } else if (def.hat === 'cap') {
      add(new CylinderGeometry(0.265, 0.28, 0.14, 10), def.hatColor, 0, 2.04, 0);
      add(new BoxGeometry(0.34, 0.045, 0.26), def.hatColor, 0, 2.0, 0.24);
    }
    return mergeColored(parts);
  }

  function makeResidentLeg(def: ResidentDef): BufferGeometry {
    return mergeColored([
      coloredPart(new RoundedBoxGeometry(0.18, 0.6, 0.2, 2, 0.06), def.pants, 0, -0.3, 0),
      coloredPart(new RoundedBoxGeometry(0.2, 0.12, 0.3, 2, 0.04), 0x4c3a2b, 0, -0.63, 0.06),
    ]);
  }

  function makeResidentArm(def: ResidentDef): BufferGeometry {
    return mergeColored([
      coloredPart(new RoundedBoxGeometry(0.14, 0.46, 0.15, 2, 0.05), def.shirt, 0, -0.23, 0),
      coloredPart(new SphereGeometry(0.085, 8, 6), def.skin, 0, -0.5, 0),
    ]);
  }

  function makeChickenGeometry(rooster: boolean): BufferGeometry {
    const bodyColor = rooster ? 0xb85f3f : 0xfff4dc;
    const wingColor = rooster ? 0x8f452d : 0xe7d7bc;
    const tailColor = rooster ? 0x2f4a3f : 0xd9c8aa;
    const parts: BufferGeometry[] = [];
    parts.push(coloredPart(new SphereGeometry(0.26, 8, 6), bodyColor, 0, 0.34, 0, 1, 0.9, 1.15));
    parts.push(coloredPart(new SphereGeometry(0.17, 7, 5), wingColor, -0.2, 0.35, 0, 0.55, 0.8, 1));
    parts.push(coloredPart(new SphereGeometry(0.17, 7, 5), wingColor, 0.2, 0.35, 0, 0.55, 0.8, 1));
    parts.push(
      coloredPart(new RoundedBoxGeometry(0.18, 0.24, 0.18, 2, 0.05), tailColor, 0, 0.48, -0.26, 1, 1, 1, -0.4, 0, 0),
    );
    parts.push(coloredPart(new SphereGeometry(0.14, 8, 6), bodyColor, 0, 0.57, 0.2));
    parts.push(coloredPart(new BoxGeometry(0.07, 0.055, 0.13), PALETTE.mustard, 0, 0.56, 0.35));
    for (const dx of [-0.045, 0, 0.045]) {
      parts.push(coloredPart(new SphereGeometry(0.04, 5, 4), 0xc9423a, dx, 0.7, 0.18));
    }
    if (rooster) {
      parts.push(
        coloredPart(new RoundedBoxGeometry(0.08, 0.32, 0.2, 2, 0.04), tailColor, 0, 0.62, -0.33, 1, 1, 1, -0.55, 0, 0),
      );
    }
    for (const side of [-1, 1]) {
      parts.push(coloredPart(new BoxGeometry(0.045, 0.2, 0.045), PALETTE.mustard, side * 0.09, 0.1, 0.02));
    }
    return mergeColored(parts);
  }

  function makeCatGeometry(): BufferGeometry {
    const fur = 0xd98b4f;
    return mergeColored([
      coloredPart(new SphereGeometry(0.25, 9, 7), fur, 0, 0.32, -0.02, 1, 1.25, 0.92),
      coloredPart(new SphereGeometry(0.14, 8, 6), PALETTE.wallWhite, 0, 0.34, 0.17, 1, 1.1, 0.55),
      coloredPart(new SphereGeometry(0.16, 9, 7), fur, 0, 0.69, 0.14),
      coloredPart(new SphereGeometry(0.08, 7, 5), PALETTE.wallWhite, 0, 0.65, 0.27, 1, 0.75, 0.7),
      coloredPart(new BoxGeometry(0.09, 0.12, 0.05), fur, -0.1, 0.84, 0.12, 1, 1, 1, 0, 0, 0.32),
      coloredPart(new BoxGeometry(0.09, 0.12, 0.05), fur, 0.1, 0.84, 0.12, 1, 1, 1, 0, 0, -0.32),
      coloredPart(new SphereGeometry(0.07, 6, 5), PALETTE.wallWhite, -0.11, 0.08, 0.22),
      coloredPart(new SphereGeometry(0.07, 6, 5), PALETTE.wallWhite, 0.11, 0.08, 0.22),
      coloredPart(new SphereGeometry(0.2, 8, 6), fur, 0, 0.21, -0.12, 1.05, 0.85, 1),
    ]);
  }

  function makeDogGeometry(): BufferGeometry {
    const fur = 0x8a5a3a;
    return mergeColored([
      coloredPart(new RoundedBoxGeometry(0.42, 0.34, 0.85, 2, 0.14), fur, 0, 0.27, 0),
      coloredPart(new RoundedBoxGeometry(0.3, 0.18, 0.62, 2, 0.08), 0xcaa777, 0, 0.14, 0.05),
      coloredPart(new SphereGeometry(0.21, 9, 7), fur, 0, 0.41, 0.46),
      coloredPart(new BoxGeometry(0.11, 0.17, 0.08), 0x5a3a26, -0.17, 0.42, 0.4, 1, 1, 1, 0, 0, 0.35),
      coloredPart(new BoxGeometry(0.11, 0.17, 0.08), 0x5a3a26, 0.17, 0.42, 0.4, 1, 1, 1, 0, 0, -0.35),
      coloredPart(new RoundedBoxGeometry(0.2, 0.14, 0.24, 2, 0.05), 0x5a3a26, 0, 0.34, 0.64),
      coloredPart(new RoundedBoxGeometry(0.13, 0.13, 0.34, 2, 0.05), fur, -0.14, 0.1, 0.42),
      coloredPart(new RoundedBoxGeometry(0.13, 0.13, 0.34, 2, 0.05), fur, 0.14, 0.1, 0.42),
      coloredPart(new SphereGeometry(0.19, 7, 5), fur, -0.17, 0.2, -0.25),
      coloredPart(new SphereGeometry(0.19, 7, 5), fur, 0.17, 0.2, -0.25),
    ]);
  }

  function makeTail(
    material: MeshToonMaterial,
    color: number,
    length: number,
    thickness: number,
  ): Group {
    const root = new Group();
    const geometry = mergeColored([
      coloredPart(new CylinderGeometry(thickness, thickness * 0.45, length, 6), color, 0, -length / 2, 0),
    ]);
    const mesh = new Mesh(geometry, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);
    return root;
  }

  function makeDuckGeometry(mallard: boolean): BufferGeometry {
    const body = mallard ? 0xb9a28a : 0xfff4dc;
    const head = mallard ? 0x2f6f5a : body;
    return mergeColored([
      coloredPart(new SphereGeometry(0.25, 8, 6), body, 0, 0.16, 0, 0.9, 0.72, 1.4),
      coloredPart(new SphereGeometry(0.12, 7, 5), 0xd9c8aa, -0.16, 0.17, 0, 0.5, 0.75, 1.2),
      coloredPart(new SphereGeometry(0.12, 7, 5), 0xd9c8aa, 0.16, 0.17, 0, 0.5, 0.75, 1.2),
      coloredPart(new CylinderGeometry(0.07, 0.085, 0.2, 6), head, 0, 0.34, 0.2, 1, 1, 1, -0.25, 0, 0),
      coloredPart(new SphereGeometry(0.105, 8, 6), head, 0, 0.45, 0.25),
      coloredPart(new BoxGeometry(0.08, 0.04, 0.12), PALETTE.mustard, 0, 0.44, 0.37),
    ]);
  }

  function makeHorseGeometry(): BufferGeometry {
    const coat = 0x8a5a3a;
    const mane = 0x3a2a20;
    const parts: BufferGeometry[] = [];
    parts.push(coloredPart(new RoundedBoxGeometry(0.7, 0.8, 1.7, 2, 0.2), coat, 0, 1.25, 0));
    parts.push(
      coloredPart(new RoundedBoxGeometry(0.38, 0.85, 0.42, 2, 0.12), coat, 0, 1.78, 0.72, 1, 1, 1, -0.45, 0, 0),
    );
    parts.push(coloredPart(new RoundedBoxGeometry(0.34, 0.36, 0.72, 2, 0.12), coat, 0, 2.12, 1.08));
    parts.push(coloredPart(new RoundedBoxGeometry(0.26, 0.26, 0.3, 2, 0.08), 0x5d3d28, 0, 2.05, 1.44));
    parts.push(coloredPart(new BoxGeometry(0.09, 0.22, 0.08), coat, -0.12, 2.36, 1.0));
    parts.push(coloredPart(new BoxGeometry(0.09, 0.22, 0.08), coat, 0.12, 2.36, 1.0));
    parts.push(coloredPart(new RoundedBoxGeometry(0.1, 0.5, 0.22, 2, 0.04), mane, 0, 1.95, 0.6));
    parts.push(coloredPart(new RoundedBoxGeometry(0.12, 0.26, 0.3, 2, 0.04), mane, 0, 2.36, 0.95));
    for (const side of [-1, 1]) {
      for (const z of [-0.55, 0.55]) {
        parts.push(coloredPart(new RoundedBoxGeometry(0.17, 1.0, 0.19, 2, 0.05), coat, side * 0.25, 0.5, z));
        parts.push(coloredPart(new RoundedBoxGeometry(0.2, 0.12, 0.24, 2, 0.04), 0x3a2a20, side * 0.25, 0.06, z));
      }
    }
    return mergeColored(parts);
  }

  function makeCowGeometry(): BufferGeometry {
    const hide = 0xfff4dc;
    const dark = 0x4a3f36;
    const parts: BufferGeometry[] = [];
    parts.push(coloredPart(new RoundedBoxGeometry(1.0, 0.95, 1.9, 2, 0.24), hide, 0, 1.15, 0));
    parts.push(coloredPart(new SphereGeometry(0.3, 7, 5), dark, -0.38, 1.4, 0.3, 0.35, 0.85, 1.1));
    parts.push(coloredPart(new SphereGeometry(0.26, 7, 5), dark, 0.32, 1.0, -0.5, 0.35, 0.8, 1.2));
    parts.push(coloredPart(new SphereGeometry(0.22, 7, 5), dark, 0.2, 1.55, 0.1, 0.35, 0.6, 0.9));
    parts.push(coloredPart(new RoundedBoxGeometry(0.55, 0.55, 0.65, 2, 0.16), hide, 0, 1.3, 1.15));
    parts.push(coloredPart(new RoundedBoxGeometry(0.38, 0.26, 0.2, 2, 0.08), 0xe5a9a0, 0, 1.12, 1.46));
    for (const side of [-1, 1]) {
      parts.push(coloredPart(new BoxGeometry(0.08, 0.2, 0.08), 0xd9c8aa, side * 0.2, 1.62, 1.08, 1, 1, 1, 0, 0, side * 0.5));
      parts.push(coloredPart(new BoxGeometry(0.2, 0.08, 0.1), dark, side * 0.38, 1.38, 1.05));
      for (const z of [-0.6, 0.6]) {
        parts.push(coloredPart(new BoxGeometry(0.22, 0.62, 0.24), hide, side * 0.34, 0.34, z));
        parts.push(coloredPart(new BoxGeometry(0.24, 0.1, 0.26), dark, side * 0.34, 0.05, z));
      }
    }
    parts.push(coloredPart(new SphereGeometry(0.16, 7, 5), 0xe5a9a0, 0, 0.68, -0.1));
    return mergeColored(parts);
  }

  export class AmbientLife {
    readonly group = new Group();
    private readonly smokeGroup = new Group();
    private readonly smokeTexture: CanvasTexture;
    private readonly basePipes: SmokeSpec[];
    private businessPipes: SmokeSpec[] = [];
    private smokeEntries: SmokeEntry[] = [];
    private readonly creatureMaterial: MeshToonMaterial;
    private readonly residents: Resident[] = [];
    private readonly shadowActors: ShadowActor[] = [];
    private readonly chickens: GroundBird[] = [];
    private readonly pets: Pet[] = [];
    private readonly ducks: DuckState[] = [];
    private readonly grazers: Grazer[] = [];
    private readonly flocks: BirdFlock[] = [];
    private birdActive: [number, number] = [6, 5];
    private readonly butterflySeeds: ButterflySeed[] = [];
    private butterflies!: InstancedMesh;
    private activeButterflies = 12;
    private readonly fireflySeeds: FireflySeed[] = [];
    private fireflies!: Points;
    private activeFireflies = 24;
    private leaves!: InstancedMesh;
    private readonly leafSeeds: LeafSeed[] = [];
    private activeLeaves = 10;
    private readonly dummy = new Object3D();
    private readonly tempColor = new Color();
    private ratio = 1;
    private viewerX = 0;
    private viewerZ = 0;
    private animalCount = 0;

    constructor() {
      this.group.name = 'ambient-life';
      this.group.add(this.smokeGroup);
      this.smokeTexture = makeSmokeTexture();
      this.basePipes = baseSmokeSpecs();
      this.creatureMaterial = toonMaterial(0xffffff);
      this.creatureMaterial.vertexColors = true;
      this.rebuildSmokeSprites();
      this.buildResidents();
      this.buildBirds();
      this.buildButterflies();
      this.buildFireflies();
      this.buildLeaves();
      this.buildChickens();
      this.buildPets();
      this.buildDucks();
      this.buildGrazers();
      this.setRatio(1);
    }

    setViewer(x: number, z: number): void {
      this.viewerX = x;
      this.viewerZ = z;
      for (const actor of this.shadowActors) {
        const far = Math.hypot(actor.root.position.x - x, actor.root.position.z - z) > 45;
        for (const mesh of actor.meshes) mesh.castShadow = !far;
      }
    }

    setRatio(ratio: number): void {
      this.ratio = Math.max(0, ratio);
      const low = this.ratio < 0.75;
      const high = this.ratio > 1.15;
      this.birdActive = low ? [4, 0] : high ? [7, 6] : [6, 5];
      this.activeButterflies = low ? 5 : high ? 16 : 12;
      this.activeFireflies = low ? 12 : high ? 36 : 24;
      this.activeLeaves = low ? 4 : high ? 12 : 10;
      this.butterflies.count = this.activeButterflies;
      this.leaves.count = this.activeLeaves;
      this.fireflies.geometry.setDrawRange(0, this.activeFireflies);
    }

    syncBusinesses(plots: Record<string, PlotState>): void {
      this.businessPipes = [];
      for (const plot of PLOT_DEFS) {
        const business = plots[plot.id]?.business;
        if (!business || business.constructionEndsCycle !== null) continue;
        const def = CHIMNEY_BUSINESS[business.type];
        if (!def) continue;
        const point = plotLocalToWorld(plot, def.x, def.z);
        const index = this.businessPipes.length;
        this.businessPipes.push({
          x: point.x,
          y: terrainHeightAt(plot.x, plot.z) + 0.02 + def.y,
          z: point.z,
          puffs: 3 + (index % 2),
          interval: 0.95 + (index % 3) * 0.15,
          driftX: 0.8,
          driftZ: -0.35,
          phase: (index * 0.27 + 0.15) % 1,
        });
        if (this.businessPipes.length >= MAX_BUSINESS_PIPES) break;
      }
      this.rebuildSmokeSprites();
    }

    update(dt: number, time: number, night: number): void {
      this.updateSmoke(time, night);
      this.updateFlocks(dt, time, night);
      this.updateButterflies(time, night);
      this.updateFireflies(time, night);
      this.updateLeaves(time, night);
      this.updateResidents(dt, time);
      this.updateChickens(dt, time);
      for (const pet of this.pets) this.updatePet(pet, dt, time);
      this.updateDucks(time);
      this.updateGrazers(time);
    }

    getStats(): AmbientLifeStats {
      return {
        residents: this.residents.length,
        animals: this.animalCount,
        birds: this.flocks.reduce(
          (sum, _flock, index) => sum + Math.min(_flock.capacity, this.birdActive[index] ?? 0),
          0,
        ),
        butterflies: this.activeButterflies,
        fireflies: this.activeFireflies,
        leaves: this.activeLeaves,
        smoke: this.smokeEntries.length,
      };
    }

    dispose(): void {
      for (const entry of this.smokeEntries) {
        for (const material of entry.materials) material.dispose();
      }
      this.smokeEntries = [];
      this.group.traverse((object) => {
        const mesh = object as Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        const material = mesh.material as unknown;
        if (!material) return;
        const list = Array.isArray(material) ? material : [material];
        for (const item of list) {
          if (item === this.creatureMaterial) continue;
          if (item && typeof (item as { dispose?: () => void }).dispose === 'function') {
            (item as { dispose: () => void }).dispose();
          }
        }
      });
      this.creatureMaterial.dispose();
      this.smokeTexture.dispose();
      this.group.clear();
    }

    private rebuildSmokeSprites(): void {
      for (const entry of this.smokeEntries) {
        for (const sprite of entry.sprites) this.smokeGroup.remove(sprite);
        for (const material of entry.materials) material.dispose();
      }
      this.smokeEntries = [];
      for (const spec of [...this.basePipes, ...this.businessPipes]) {
        const sprites: Sprite[] = [];
        const materials: SpriteMaterial[] = [];
        for (let i = 0; i < spec.puffs; i += 1) {
          const material = new SpriteMaterial({
            map: this.smokeTexture,
            transparent: true,
            opacity: 0,
            depthWrite: false,
          });
          const sprite = new Sprite(material);
          sprite.visible = false;
          this.smokeGroup.add(sprite);
          sprites.push(sprite);
          materials.push(material);
        }
        this.smokeEntries.push({ spec, sprites, materials });
      }
    }

    private updateSmoke(time: number, night: number): void {
      const low = this.ratio < 0.75;
      for (const entry of this.smokeEntries) {
        const { spec, sprites, materials } = entry;
        const puffs = low ? Math.max(2, spec.puffs - 1) : spec.puffs;
        for (let i = 0; i < sprites.length; i += 1) {
          const sprite = sprites[i];
          if (i >= puffs) {
            sprite.visible = false;
            continue;
          }
          const progress =
            ((time / (spec.interval * puffs) + i / puffs + spec.phase) % 1 + 1) % 1;
          sprite.visible = true;
          sprite.position.set(
            spec.x + progress * spec.driftX + Math.sin(time * 0.8 + i * 1.9 + spec.phase * 6) * 0.16,
            spec.y + progress * 2.9,
            spec.z + progress * spec.driftZ + Math.cos(time * 0.6 + i) * 0.1,
          );
          const scale = 0.55 + progress * 1.65;
          sprite.scale.set(scale, scale, 1);
          const material = materials[i];
          material.opacity = 0.34 * Math.sin(Math.min(1, progress) * Math.PI);
          material.rotation = spec.phase * 2.4 + progress * 1.1 + i * 0.7;
          material.color.setHex(night > 0.5 ? 0xc5d0dc : 0xffffff);
        }
      }
    }

    private createResident(def: ResidentDef): Resident {
      const root = new Group();
      const pose = new Group();
      root.add(pose);
      const body = new Mesh(makeResidentBody(def), this.creatureMaterial);
      const legGeometry = makeResidentLeg(def);
      const armGeometry = makeResidentArm(def);
      const legLeft = new Mesh(legGeometry, this.creatureMaterial);
      const legRight = new Mesh(legGeometry, this.creatureMaterial);
      const armLeft = new Mesh(armGeometry, this.creatureMaterial);
      const armRight = new Mesh(armGeometry, this.creatureMaterial);
      const width = def.build === 'stout' ? 1.14 : def.build === 'slim' ? 0.9 : 1;
      legLeft.position.set(-0.14 * width, 0.76, 0);
      legRight.position.set(0.14 * width, 0.76, 0);
      armLeft.position.set(-(0.3 * width + 0.06), 1.45, 0);
      armRight.position.set(0.3 * width + 0.06, 1.45, 0);
      const meshes = [body, legLeft, legRight, armLeft, armRight];
      for (const mesh of meshes) {
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        pose.add(mesh);
      }
      pose.scale.setScalar(def.build === 'tall' ? 1.06 : def.build === 'stout' ? 0.98 : 0.95);
      const route = def.route === 'square' ? SQUARE_ROUTE : WEST_ROUTE;
      const start = route[def.start % route.length];
      root.position.set(start.x, terrainHeightAt(start.x, start.z), start.z);
      this.group.add(root);
      this.shadowActors.push({ root, meshes });
      return {
        def,
        root,
        pose,
        body,
        legLeft,
        legRight,
        armLeft,
        armRight,
        route,
        target: def.start % route.length,
        x: start.x,
        z: start.z,
        yaw: 0,
        state: 'walk',
        timer: 0,
        phase: def.seed * 1.7,
        loops: 0,
        pauseYaw: 0,
      };
    }

    private buildResidents(): void {
      for (const def of RESIDENT_DEFS) {
        this.residents.push(this.createResident(def));
      }
    }

    private updateResidents(dt: number, time: number): void {
      for (const r of this.residents) {
        const def = r.def;
        const pose = r.pose;
        if (r.state === 'walk') {
          const target = r.route[r.target];
          const dx = target.x - r.x;
          const dz = target.z - r.z;
          const dist = Math.hypot(dx, dz);
          if (dist < 0.12) {
            r.x = target.x;
            r.z = target.z;
            if (def.sitIndex === r.target) {
              const shouldSit = (r.loops + def.seed) % 3 === 0;
              if (shouldSit && def.sitX !== undefined && def.sitZ !== undefined) {
                r.state = 'sit';
                r.timer = 3.6;
                r.x = def.sitX;
                r.z = def.sitZ;
                r.yaw = def.sitYaw ?? r.yaw;
              } else {
                r.state = 'pause';
                r.timer = 1.5 + ((def.seed * 7 + r.loops * 3 + r.target) % 25) / 10;
                r.pauseYaw = r.yaw;
              }
            } else if (def.talkIndex === r.target) {
              r.state = 'talk';
              r.timer = 4;
              r.x = target.x + (def.talkOffsetX ?? 0);
              r.z = target.z;
              r.yaw = def.talkYaw ?? r.yaw;
            } else {
              r.state = 'pause';
              r.timer = 1.5 + ((def.seed * 7 + r.loops * 3 + r.target) % 25) / 10;
              r.pauseYaw = r.yaw;
            }
            if (r.target === 0) r.loops += 1;
          } else {
            const step = Math.min(dist, def.speed * dt);
            r.x += (dx / dist) * step;
            r.z += (dz / dist) * step;
            r.yaw = Math.atan2(dx, dz);
            r.phase += dt * def.speed * 5.4;
            const swing = Math.sin(r.phase);
            r.legLeft.rotation.x = swing * 0.55;
            r.legRight.rotation.x = -swing * 0.55;
            r.armLeft.rotation.x = -swing * 0.42;
            r.armRight.rotation.x = swing * 0.42;
            pose.position.y = Math.abs(Math.sin(r.phase)) * 0.05;
            pose.rotation.x = 0.03;
            r.root.rotation.y = r.yaw;
          }
        } else if (r.state === 'pause') {
          r.timer -= dt;
          pose.position.y = MathUtils.damp(pose.position.y, 0, 8, dt);
          r.legLeft.rotation.x = MathUtils.damp(r.legLeft.rotation.x, 0, 8, dt);
          r.legRight.rotation.x = MathUtils.damp(r.legRight.rotation.x, 0, 8, dt);
          r.armLeft.rotation.x = MathUtils.damp(r.armLeft.rotation.x, 0.02, 6, dt);
          r.armRight.rotation.x = MathUtils.damp(r.armRight.rotation.x, -0.02, 6, dt);
          pose.rotation.x = MathUtils.damp(pose.rotation.x, 0, 6, dt);
          r.root.rotation.y = r.pauseYaw + Math.sin(time * 0.9 + def.seed * 1.7) * 0.42;
        } else if (r.state === 'sit') {
          r.timer -= dt;
          pose.position.y = MathUtils.damp(pose.position.y, -0.18, 6, dt);
          r.legLeft.rotation.x = MathUtils.damp(r.legLeft.rotation.x, -1.35, 7, dt);
          r.legRight.rotation.x = MathUtils.damp(r.legRight.rotation.x, -1.35, 7, dt);
          r.armLeft.rotation.x = MathUtils.damp(r.armLeft.rotation.x, -0.32, 6, dt);
          r.armRight.rotation.x = MathUtils.damp(r.armRight.rotation.x, -0.32, 6, dt);
          pose.rotation.x = MathUtils.damp(pose.rotation.x, -0.1, 5, dt);
          r.root.rotation.y = r.yaw;
        } else {
          r.timer -= dt;
          pose.position.y = MathUtils.damp(pose.position.y, 0, 8, dt);
          r.legLeft.rotation.x = MathUtils.damp(r.legLeft.rotation.x, 0, 8, dt);
          r.legRight.rotation.x = MathUtils.damp(r.legRight.rotation.x, 0, 8, dt);
          r.armLeft.rotation.x = MathUtils.damp(r.armLeft.rotation.x, 0.02, 6, dt);
          r.armRight.rotation.x = MathUtils.damp(r.armRight.rotation.x, -0.02, 6, dt);
          pose.rotation.x = Math.sin(time * 4 + def.seed) * 0.05;
          r.root.rotation.y = r.yaw;
        }
        if (r.state !== 'walk' && r.timer <= 0) {
          r.state = 'walk';
          r.target = (r.target + 1) % r.route.length;
        }
        r.root.position.set(r.x, terrainHeightAt(r.x, r.z), r.z);
      }
    }

    private createFlock(centerX: number, centerZ: number, seed: number): BirdFlock {
      const capacity = 7;
      const random = rngFactory(seed);
      const birds: Bird[] = [];
      for (let i = 0; i < capacity; i += 1) {
        birds.push({
          angle: random() * Math.PI * 2,
          radius: 15 + random() * 11,
          height: 14 + random() * 7,
          speed: 0.18 + random() * 0.12,
          phase: random() * Math.PI * 2,
          flap: 7 + random() * 3.5,
          size: 0.9 + random() * 0.45,
        });
      }
      const geometry = new BufferGeometry();
      const positions = new Float32Array(capacity * 9 * 3);
      const attribute = new Float32BufferAttribute(positions, 3);
      attribute.setUsage(DynamicDrawUsage);
      geometry.setAttribute('position', attribute);
      const material = new MeshBasicMaterial({
        color: 0x3d4858,
        side: DoubleSide,
        transparent: true,
        opacity: 1,
      });
      const mesh = new Mesh(geometry, material);
      mesh.name = `bird-flock-${seed}`;
      mesh.frustumCulled = false;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      this.group.add(mesh);
      return { mesh, material, positions, birds, centerX, centerZ, capacity };
    }

    private buildBirds(): void {
      this.flocks.push(this.createFlock(0, -60, 0xb12d));
      this.flocks.push(this.createFlock(38, 34, 0xb13e));
    }

    private updateFlocks(dt: number, time: number, night: number): void {
      const visible = night < 0.6;
      this.flocks.forEach((flock, index) => {
        const active = Math.min(flock.capacity, this.birdActive[index] ?? 0);
        flock.mesh.visible = visible && active > 0;
        if (!flock.mesh.visible) return;
        flock.material.opacity = clamp01(1 - night * 1.6);
        const ground = terrainHeightAt(flock.centerX, flock.centerZ);
        const pos = flock.positions;
        for (let i = 0; i < active; i += 1) {
          const b = flock.birds[i];
          b.angle += dt * b.speed;
          const cosA = Math.cos(b.angle);
          const sinA = Math.sin(b.angle);
          const cx = flock.centerX + cosA * b.radius;
          const cz = flock.centerZ + sinA * b.radius * 0.72;
          const cy = ground + b.height + Math.sin(time * 0.7 + b.phase) * 1.1;
          let fx = -sinA;
          let fz = cosA * 0.72;
          const fl = Math.hypot(fx, fz) || 1;
          fx /= fl;
          fz /= fl;
          let rx = cosA;
          let rz = sinA * 0.72;
          const rl = Math.hypot(rx, rz) || 1;
          rx /= rl;
          rz /= rl;
          const flap = Math.sin(time * b.flap + b.phase) * 0.58;
          const s = b.size;
          const base = i * 27;
          const put = (slot: number, ox: number, oy: number, oz: number): void => {
            const offset = base + slot * 3;
            pos[offset] = cx + ox;
            pos[offset + 1] = cy + oy;
            pos[offset + 2] = cz + oz;
          };
          put(0, fx * 0.55 * s, 0, fz * 0.55 * s);
          put(1, -fx * 0.42 * s - rx * 0.16 * s, 0, -fz * 0.42 * s - rz * 0.16 * s);
          put(2, -fx * 0.42 * s + rx * 0.16 * s, 0, -fz * 0.42 * s + rz * 0.16 * s);
          put(3, -rx * 0.1 * s, 0, -rz * 0.1 * s);
          put(4, fx * 0.2 * s - rx * 0.1 * s, 0, fz * 0.2 * s - rz * 0.1 * s);
          put(5, fx * 0.05 * s - rx * 0.95 * s, flap * s, fz * 0.05 * s - rz * 0.95 * s);
          put(6, rx * 0.1 * s, 0, rz * 0.1 * s);
          put(7, fx * 0.2 * s + rx * 0.1 * s, 0, fz * 0.2 * s + rz * 0.1 * s);
          put(8, fx * 0.05 * s + rx * 0.95 * s, flap * s, fz * 0.05 * s + rz * 0.95 * s);
        }
        const attribute = flock.mesh.geometry.getAttribute('position') as Float32BufferAttribute;
        attribute.needsUpdate = true;
        flock.mesh.geometry.setDrawRange(0, active * 9);
      });
    }

    private buildButterflies(): void {
      const geometry = new BufferGeometry();
      geometry.setAttribute(
        'position',
        new Float32BufferAttribute(
          [
            -0.04, 0, 0, -0.55, 0, 0.34, -0.48, 0, -0.3,
            0.04, 0, 0, 0.48, 0, -0.3, 0.55, 0, 0.34,
          ],
          3,
        ),
      );
      geometry.computeVertexNormals();
      const material = new MeshBasicMaterial({
        color: 0xffffff,
        side: DoubleSide,
        transparent: true,
        opacity: 1,
      });
      this.butterflies = new InstancedMesh(geometry, material, 16);
      this.butterflies.name = 'butterflies';
      this.butterflies.frustumCulled = false;
      this.butterflies.castShadow = false;
      this.butterflies.receiveShadow = false;
      this.butterflies.instanceMatrix.setUsage(DynamicDrawUsage);
      this.group.add(this.butterflies);
      const random = rngFactory(0xb077);
      for (let i = 0; i < 16; i += 1) {
        const spot = BUTTERFLY_SPOTS[i % BUTTERFLY_SPOTS.length];
        this.butterflySeeds.push({
          cx: spot[0],
          cz: spot[1],
          radius: 1.2 + random() * 1.6,
          speed: 0.7 + random() * 0.8,
          phase: random() * Math.PI * 2,
          height: 0.75 + random() * 0.55,
          scale: 0.42 + random() * 0.16,
        });
        this.butterflies.setColorAt(
          i,
          new Color(BUTTERFLY_COLORS[i % BUTTERFLY_COLORS.length]),
        );
      }
      if (this.butterflies.instanceColor) this.butterflies.instanceColor.needsUpdate = true;
    }

    private updateButterflies(time: number, night: number): void {
      const visible = night < 0.55 && this.activeButterflies > 0;
      this.butterflies.visible = visible;
      if (!visible) return;
      const material = this.butterflies.material as MeshBasicMaterial;
      material.opacity = clamp01(1 - night * 1.7);
      const dummy = this.dummy;
      for (let i = 0; i < this.activeButterflies; i += 1) {
        const b = this.butterflySeeds[i];
        const angle = time * b.speed + b.phase;
        const x = b.cx + Math.cos(angle) * b.radius;
        const z = b.cz + Math.sin(angle) * b.radius * 0.75;
        const y = terrainHeightAt(b.cx, b.cz) + b.height + Math.sin(time * 3 + b.phase) * 0.32;
        const vx = -Math.sin(angle);
        const vz = Math.cos(angle) * 0.75;
        dummy.position.set(x, y, z);
        dummy.rotation.set(0, Math.atan2(vx, vz), Math.sin(time * 2.1 + b.phase) * 0.2);
        const flap = 0.25 + Math.abs(Math.sin(time * 13 + b.phase)) * 0.85;
        dummy.scale.set(b.scale * flap, b.scale, b.scale);
        dummy.updateMatrix();
        this.butterflies.setMatrixAt(i, dummy.matrix);
      }
      this.butterflies.count = this.activeButterflies;
      this.butterflies.instanceMatrix.needsUpdate = true;
    }

    private buildFireflies(): void {
      const capacity = 36;
      const geometry = new BufferGeometry();
      const positions = new Float32Array(capacity * 3);
      const colors = new Float32Array(capacity * 3);
      const positionAttribute = new Float32BufferAttribute(positions, 3);
      positionAttribute.setUsage(DynamicDrawUsage);
      const colorAttribute = new Float32BufferAttribute(colors, 3);
      colorAttribute.setUsage(DynamicDrawUsage);
      geometry.setAttribute('position', positionAttribute);
      geometry.setAttribute('color', colorAttribute);
      const material = new PointsMaterial({
        size: 0.3,
        sizeAttenuation: true,
        vertexColors: true,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: AdditiveBlending,
        toneMapped: false,
      });
      this.fireflies = new Points(geometry, material);
      this.fireflies.name = 'fireflies';
      this.fireflies.frustumCulled = false;
      this.fireflies.visible = false;
      this.group.add(this.fireflies);
      const random = rngFactory(0xf1ef);
      for (let i = 0; i < capacity; i += 1) {
        const spot = FIREFLY_SPOTS[i % FIREFLY_SPOTS.length];
        this.fireflySeeds.push({
          cx: spot[0] + (random() - 0.5) * 8,
          cz: spot[1] + (random() - 0.5) * 8,
          radius: 1.2 + random() * 2.4,
          speed: 0.25 + random() * 0.45,
          phase: random() * Math.PI * 2,
          height: 0.4 + random() * 1.3,
          warm: random(),
        });
      }
    }

    private updateFireflies(time: number, night: number): void {
      const visible = night > 0.22 && this.activeFireflies > 0;
      this.fireflies.visible = visible;
      if (!visible) return;
      const material = this.fireflies.material as PointsMaterial;
      material.opacity = clamp01((night - 0.22) / 0.3) * 0.95;
      const geometry = this.fireflies.geometry as BufferGeometry;
      const positions = geometry.getAttribute('position') as Float32BufferAttribute;
      const colors = geometry.getAttribute('color') as Float32BufferAttribute;
      for (let i = 0; i < this.activeFireflies; i += 1) {
        const f = this.fireflySeeds[i];
        const angle = time * f.speed + f.phase;
        const x = f.cx + Math.cos(angle) * f.radius;
        const z = f.cz + Math.sin(angle * 0.8 + f.phase) * f.radius * 0.8;
        const baseY = Math.max(terrainHeightAt(f.cx, f.cz), WATER_LEVEL);
        const y = baseY + f.height + Math.sin(time * 1.3 + f.phase) * 0.35;
        positions.setXYZ(i, x, y, z);
        const flicker = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(time * 3.1 + f.phase * 5));
        this.tempColor.setHex(f.warm > 0.4 ? 0xd6ff7c : 0xffec8a).multiplyScalar(flicker);
        colors.setXYZ(i, this.tempColor.r, this.tempColor.g, this.tempColor.b);
      }
      positions.needsUpdate = true;
      colors.needsUpdate = true;
    }

    private buildLeaves(): void {
      const capacity = 12;
      const geometry = new PlaneGeometry(0.34, 0.2);
      const material = new MeshBasicMaterial({
        color: 0xffffff,
        side: DoubleSide,
        transparent: true,
        opacity: 1,
      });
      this.leaves = new InstancedMesh(geometry, material, capacity);
      this.leaves.name = 'leaves';
      this.leaves.frustumCulled = false;
      this.leaves.castShadow = false;
      this.leaves.receiveShadow = false;
      this.leaves.instanceMatrix.setUsage(DynamicDrawUsage);
      this.group.add(this.leaves);
      const colors = [0xd98b3d, 0xc96a35, 0xe2b84a, 0x9bb04e];
      const random = rngFactory(0x1eaf);
      for (let i = 0; i < capacity; i += 1) {
        const grove = GROVES[i % GROVES.length];
        this.leafSeeds.push({
          cx: grove[0] + (random() - 0.5) * 7,
          cz: grove[1] + (random() - 0.5) * 7,
          phase: random(),
          life: 8.5 + random() * 3.5,
          drift: 1.6 + random() * 1.8,
          spin: 1.0 + random() * 1.2,
          scale: 0.8 + random() * 0.6,
        });
        this.leaves.setColorAt(i, new Color(colors[i % colors.length]));
      }
      if (this.leaves.instanceColor) this.leaves.instanceColor.needsUpdate = true;
    }

    private updateLeaves(time: number, night: number): void {
      const visible = night < 0.6 && this.activeLeaves > 0;
      this.leaves.visible = visible;
      if (!visible) return;
      const material = this.leaves.material as MeshBasicMaterial;
      material.opacity = clamp01(1 - night * 1.6);
      const dummy = this.dummy;
      for (let i = 0; i < this.activeLeaves; i += 1) {
        const leaf = this.leafSeeds[i];
        const progress = ((time + leaf.phase * leaf.life) / leaf.life) % 1;
        const ground = terrainHeightAt(leaf.cx, leaf.cz);
        dummy.position.set(
          leaf.cx + Math.sin(time * 0.7 + leaf.phase * 5) * leaf.drift + progress * 1.6,
          ground + (1 - progress) * 7.5 + 0.25,
          leaf.cz + Math.cos(time * 0.5 + leaf.phase * 4) * leaf.drift * 0.8,
        );
        dummy.rotation.set(
          time * leaf.spin + leaf.phase * 6,
          time * leaf.spin * 0.7 + leaf.phase * 3,
          time * leaf.spin * 1.2,
        );
        dummy.scale.setScalar(leaf.scale);
        dummy.updateMatrix();
        this.leaves.setMatrixAt(i, dummy.matrix);
      }
      this.leaves.count = this.activeLeaves;
      this.leaves.instanceMatrix.needsUpdate = true;
    }

    private buildChickens(): void {
      const random = rngFactory(0xc0c0);
      for (let i = 0; i < 6; i += 1) {
        const rooster = i === 5;
        const homeX = CHICKEN_YARD.x + (random() - 0.5) * 5.2;
        const homeZ = CHICKEN_YARD.z + (random() - 0.5) * 4.2;
        const mesh = new Mesh(makeChickenGeometry(rooster), this.creatureMaterial);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.scale.setScalar(rooster ? 1.3 : 1);
        const root = new Group();
        root.add(mesh);
        root.position.set(homeX, terrainHeightAt(homeX, homeZ), homeZ);
        this.group.add(root);
        this.chickens.push({
          root,
          x: homeX,
          z: homeZ,
          yaw: random() * Math.PI * 2,
          homeX,
          homeZ,
          targetX: homeX,
          targetZ: homeZ,
          state: 'peck',
          timer: 0.8 + random() * 2.2,
          phase: random() * Math.PI * 2,
          speed: rooster ? 0.95 : 0.55 + random() * 0.25,
          rooster,
          walkTime: 0,
        });
        this.shadowActors.push({ root, meshes: [mesh] });
        this.animalCount += 1;
      }
    }

    private updateChickens(dt: number, time: number): void {
      for (const bird of this.chickens) {
        if (bird.state === 'peck') {
          bird.timer -= dt;
          const depth = bird.rooster ? 0.16 : 0.32;
          bird.root.rotation.x = Math.max(0, Math.sin(time * 7 + bird.phase)) * depth;
          bird.root.rotation.z = Math.sin(time * 1.6 + bird.phase) * 0.04;
          if (bird.timer <= 0) {
            const angle = (bird.phase * 4.7 + time * 0.37) % (Math.PI * 2);
            const radius = 0.5 + Math.abs(Math.sin(bird.phase * 3 + time * 0.21)) * 3.2;
            bird.targetX = bird.homeX + Math.cos(angle) * radius;
            bird.targetZ = bird.homeZ + Math.sin(angle) * radius;
            bird.walkTime = 0;
            bird.state = 'walk';
          }
        } else {
          const dx = bird.targetX - bird.x;
          const dz = bird.targetZ - bird.z;
          const dist = Math.hypot(dx, dz);
          if (dist < 0.12 || bird.walkTime > 5) {
            bird.state = 'peck';
            bird.timer = 1.2 + Math.abs(Math.sin(time * 0.9 + bird.phase)) * 1.8;
            bird.walkTime = 0;
          } else {
            bird.walkTime += dt;
            const step = Math.min(dist, bird.speed * dt);
            bird.x += (dx / dist) * step;
            bird.z += (dz / dist) * step;
            bird.yaw = Math.atan2(dx, dz);
            bird.root.rotation.x = bird.rooster ? -0.06 : 0;
            bird.root.rotation.z = Math.sin(time * 9 + bird.phase) * (bird.rooster ? 0.05 : 0.08);
          }
        }
        bird.root.position.set(bird.x, terrainHeightAt(bird.x, bird.z), bird.z);
        bird.root.rotation.y = bird.yaw;
      }
    }

    private createPet(
      kind: 'cat' | 'dog',
      spots: PetSpot[],
      speed: number,
      restMin: number,
      restMax: number,
      seed: number,
    ): Pet {
      const root = new Group();
      const body = new Mesh(
        kind === 'cat' ? makeCatGeometry() : makeDogGeometry(),
        this.creatureMaterial,
      );
      body.castShadow = true;
      body.receiveShadow = true;
      root.add(body);
      const tail = makeTail(
        this.creatureMaterial,
        kind === 'cat' ? 0xd98b4f : 0x8a5a3a,
        kind === 'cat' ? 0.52 : 0.42,
        kind === 'cat' ? 0.035 : 0.06,
      );
      tail.position.set(0, kind === 'cat' ? 0.2 : 0.36, kind === 'cat' ? -0.27 : -0.42);
      root.add(tail);
      const spot = spots[0];
      root.position.set(spot.x, spot.y, spot.z);
      root.rotation.y = spot.yaw;
      this.group.add(root);
      const tailMesh = tail.children[0];
      this.shadowActors.push({
        root,
        meshes: tailMesh instanceof Mesh ? [body, tailMesh] : [body],
      });
      this.animalCount += 1;
      return {
        kind,
        root,
        body,
        tail,
        spots,
        spotIndex: 0,
        state: 'rest',
        timer: restMin + (seed % 5),
        x: spot.x,
        y: spot.y,
        z: spot.z,
        yaw: spot.yaw,
        targetX: spot.x,
        targetY: spot.y,
        targetZ: spot.z,
        targetYaw: spot.yaw,
        speed,
        wagSpeed: kind === 'cat' ? 2.4 : 6.5,
        restMin,
        restMax,
        phase: seed * 1.3,
      };
    }

    private buildPets(): void {
      const benchCatY = terrainHeightAt(16, -50) + 0.62;
      const benchCatY2 = terrainHeightAt(20, -60) + 0.62;
      this.pets.push(
        this.createPet(
          'cat',
          [
            { x: 15.3, z: -50, y: benchCatY, yaw: 0.4 },
            { x: 16.6, z: -70.1, y: terrainHeightAt(16, -70) + 0.62, yaw: Math.PI - 0.3 },
            { x: 21.2, z: -46.2, y: terrainHeightAt(21.2, -46.2), yaw: -0.6 },
            { x: 20.1, z: -60.2, y: benchCatY2, yaw: -Math.PI / 2 },
          ],
          0.95,
          12,
          18,
          1,
        ),
      );
      const dogSpots: PetSpot[] = [
        { x: -49.5, z: -82.5, y: terrainHeightAt(-49.5, -82.5), yaw: 1.4 },
        { x: -50.2, z: -88, y: terrainHeightAt(-50.2, -88), yaw: 0.2 },
        { x: -52.6, z: -76.8, y: terrainHeightAt(-52.6, -76.8), yaw: -0.8 },
        { x: -46.5, z: -79.5, y: terrainHeightAt(-46.5, -79.5), yaw: 2.1 },
        { x: -55.5, z: -78.4, y: terrainHeightAt(-55.5, -78.4), yaw: -1.2 },
      ];
      this.pets.push(
        this.createPet('dog', dogSpots, 1.25, 14, 20, 2),
      );
    }

    private updatePet(pet: Pet, dt: number, time: number): void {
      if (pet.state === 'rest') {
        pet.timer -= dt;
        pet.tail.rotation.x = 0.3 + Math.sin(time * 1.3 + pet.phase) * 0.18;
        pet.tail.rotation.z = Math.sin(time * pet.wagSpeed + pet.phase) * (pet.kind === 'dog' ? 0.55 : 0.35);
        pet.root.position.set(pet.x, pet.y, pet.z);
        pet.root.rotation.y = pet.yaw;
        if (pet.timer <= 0) {
          pet.spotIndex = (pet.spotIndex + 1) % pet.spots.length;
          const next = pet.spots[pet.spotIndex];
          pet.targetX = next.x;
          pet.targetY = next.y;
          pet.targetZ = next.z;
          pet.targetYaw = next.yaw;
          pet.state = 'walk';
        }
        return;
      }
      const dx = pet.targetX - pet.x;
      const dz = pet.targetZ - pet.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.1) {
        pet.x = pet.targetX;
        pet.z = pet.targetZ;
        pet.y = pet.targetY;
        pet.yaw = pet.targetYaw;
        pet.state = 'rest';
        pet.timer = pet.restMin + Math.abs(Math.sin(pet.phase + time)) * (pet.restMax - pet.restMin);
        pet.root.position.set(pet.x, pet.y, pet.z);
        pet.root.rotation.y = pet.yaw;
        return;
      }
      const step = Math.min(dist, pet.speed * dt);
      pet.x += (dx / dist) * step;
      pet.z += (dz / dist) * step;
      pet.y = MathUtils.lerp(pet.y, pet.targetY, Math.min(1, dt * 5));
      pet.yaw = Math.atan2(dx, dz);
      pet.tail.rotation.x = 0.35;
      pet.tail.rotation.z = Math.sin(time * pet.wagSpeed + pet.phase) * 0.4;
      const hop = Math.abs(Math.sin(time * 8 + pet.phase)) * 0.05;
      pet.root.position.set(pet.x, pet.y + hop, pet.z);
      pet.root.rotation.y = pet.yaw;
    }

    private buildDucks(): void {
      const random = rngFactory(0xd0c);
      for (let i = 0; i < 4; i += 1) {
        const mesh = new Mesh(makeDuckGeometry(i === 0), this.creatureMaterial);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        const root = new Group();
        root.add(mesh);
        this.group.add(root);
        this.ducks.push({
          root,
          orbit: 4 + random() * 6,
          speed: 0.12 + random() * 0.1,
          phase: (i / 4) * Math.PI * 2 + random() * 0.5,
          zRatio: 0.75 + random() * 0.25,
        });
        this.shadowActors.push({ root, meshes: [mesh] });
        this.animalCount += 1;
      }
    }

    private updateDucks(time: number): void {
      for (const duck of this.ducks) {
        const angle = duck.phase + time * duck.speed;
        const x = DUCK_ANCHOR.x + Math.cos(angle) * duck.orbit;
        const z = DUCK_ANCHOR.z + Math.sin(angle) * duck.orbit * duck.zRatio;
        const y = WATER_LEVEL + 0.05 + Math.sin(time * 1.4 + duck.phase * 3) * 0.025;
        const yaw = Math.atan2(-Math.sin(angle), Math.cos(angle) * duck.zRatio);
        duck.root.position.set(x, y, z);
        duck.root.rotation.set(
          Math.sin(time * 1.1 + duck.phase) * 0.04,
          yaw,
          Math.sin(time * 1.5 + duck.phase) * 0.06,
        );
      }
    }

    private buildGrazers(): void {
      const horseRoot = new Group();
      const horse = new Mesh(makeHorseGeometry(), this.creatureMaterial);
      horse.castShadow = true;
      horse.receiveShadow = true;
      horseRoot.add(horse);
      const horseTail = makeTail(this.creatureMaterial, 0x3a2a20, 0.85, 0.07);
      horseTail.position.set(0, 1.55, -0.88);
      horseRoot.add(horseTail);
      this.group.add(horseRoot);
      const horseTailMesh = horseTail.children[0];
      this.shadowActors.push({
        root: horseRoot,
        meshes: horseTailMesh instanceof Mesh ? [horse, horseTailMesh] : [horse],
      });
      this.grazers.push({
        root: horseRoot,
        tail: horseTail,
        centerX: -96,
        centerZ: 45,
        radiusX: 1.7,
        radiusZ: 1.4,
        speed: 0.06,
        phase: 0.4,
        grazeAmp: 0.12,
        tailSpeed: 1.7,
      });
      this.animalCount += 1;

      const cowRoot = new Group();
      const cow = new Mesh(makeCowGeometry(), this.creatureMaterial);
      cow.castShadow = true;
      cow.receiveShadow = true;
      cowRoot.add(cow);
      const cowTail = makeTail(this.creatureMaterial, 0x4a3f36, 0.72, 0.055);
      cowTail.position.set(0, 1.32, -0.92);
      cowRoot.add(cowTail);
      this.group.add(cowRoot);
      const cowTailMesh = cowTail.children[0];
      this.shadowActors.push({
        root: cowRoot,
        meshes: cowTailMesh instanceof Mesh ? [cow, cowTailMesh] : [cow],
      });
      this.grazers.push({
        root: cowRoot,
        tail: cowTail,
        centerX: -88,
        centerZ: 52.5,
        radiusX: 1.3,
        radiusZ: 1.1,
        speed: 0.045,
        phase: 2.1,
        grazeAmp: 0.1,
        tailSpeed: 1.3,
      });
      this.animalCount += 1;
    }

    private updateGrazers(time: number): void {
      for (const grazer of this.grazers) {
        const angle = time * grazer.speed + grazer.phase;
        const x = grazer.centerX + Math.cos(angle) * grazer.radiusX;
        const z = grazer.centerZ + Math.sin(angle) * grazer.radiusZ;
        const vx = -Math.sin(angle);
        const vz = Math.cos(angle) * (grazer.radiusZ / grazer.radiusX);
        const yaw = Math.atan2(vx, vz);
        const graze = Math.max(0, Math.sin(time * 0.35 + grazer.phase)) * grazer.grazeAmp;
        grazer.root.position.set(x, terrainHeightAt(x, z), z);
        grazer.root.rotation.set(graze, yaw, 0);
        grazer.tail.rotation.x = 0.32 + Math.sin(time * grazer.tailSpeed * 0.6 + grazer.phase) * 0.22;
        grazer.tail.rotation.z = Math.sin(time * grazer.tailSpeed + grazer.phase) * 0.5;
      }
    }
  }
  ```

  Примечание: `this.residents.length` и `this.animalCount` в `getStats()` — это количество активных элементов; `syncBusinesses` вызывается из `Game.ts` при старте и при изменении `plots`. Если `tsc` укажет на неиспользуемые поля (`viewerX/viewerZ` не читаются), удалить их или использовать в `setViewer` только для сравнения; можно просто не хранить их (метод `setViewer` использует аргументы). Если у `PointsMaterial`/`SpriteMaterial` в текущей версии three нет свойства `toneMapped` в типе конструктора, убрать `toneMapped: false` у `PointsMaterial` (у `MeshBasicMaterial` оно есть). Если `LAKE` не используется — убрать импорт `LAKE` (в коде используются только `WATER_LEVEL`, `DUCK_ANCHOR`); проверить `tsc`.

- [ ] **Step 2: Проверка типов и тестов**

  Run: `npx tsc --noEmit`, затем `npm test`.
  Expected: ошибок нет, существующие тесты зелёные. Визуально в `npm run dev` после Task 13: дым поднимается, птицы летают днём, светлячки ночью, жители ходят по площади, животные в загоне и у озера.

- [ ] **Step 3: Коммит**

  Commit: `feat: add ambient life with smoke, wildlife, townsfolk and animals`

### Task 11: Модели и idle-анимации именных NPC (`ambientNpcs.ts`)

**Files:**
- Create: `src/game/scene/ambientNpcs.ts`
- Test: `tests/ambientNpcModels.test.ts` (create)

**Interfaces:**
- Consumes: `AMBIENT_NPCS`, `AmbientNpcDef`, `AmbientLook` из `src/data/ambientNpcs.ts`; `terrainHeightAt` из `world/heightfield.ts`; `toonMaterial`, `PALETTE`, `makeNameTag`, `CanvasSprite`.
- Produces:
  - `npcIdlePose(time: number, phase: number): { bob: number; headYaw: number; gesture: number }`
  - `createAmbientNpcModel(def: AmbientNpcDef): Group` — чистая three.js-модель без DOM (для тестов и отладки).
  - `class AmbientNpcs`:
    - `readonly group: Group`
    - `constructor()` — собирает 6 моделей по `AMBIENT_NPCS`, ставит на `terrainHeightAt`, добавляет таблички имён `makeNameTag`.
    - `update(dt: number, time: number): void` — дыхание, поворот головы, редкий жест рукой.
    - `getStats(): { count: number }`
    - `dispose(): void`

- [ ] **Step 1: Написать падающий тест** `tests/ambientNpcModels.test.ts`

  ```ts
  import { describe, expect, it } from 'vitest';
  import { Box3, Group, Mesh } from 'three';
  import { AMBIENT_NPCS } from '../src/data/ambientNpcs';
  import {
    createAmbientNpcModel,
    npcIdlePose,
  } from '../src/game/scene/ambientNpcs';

  describe('модели именных NPC', () => {
    it('npcIdlePose возвращает конечные значения в допустимых диапазонах', () => {
      for (let t = 0; t < 24; t += 0.37) {
        for (const phase of [0, 1.1, 2.5, 4.2]) {
          const pose = npcIdlePose(t, phase);
          expect(Number.isFinite(pose.bob)).toBe(true);
          expect(pose.bob).toBeGreaterThanOrEqual(0);
          expect(pose.bob).toBeLessThanOrEqual(1);
          expect(Math.abs(pose.headYaw)).toBeLessThan(0.6);
          expect(pose.gesture).toBeGreaterThanOrEqual(0);
          expect(pose.gesture).toBeLessThanOrEqual(1);
        }
      }
    });

    it('каждый NPC собирается в группу с мешами, вершинными цветами и ростом ~2 м', () => {
      for (const def of AMBIENT_NPCS) {
        const model = createAmbientNpcModel(def);
        expect(model).toBeInstanceOf(Group);
        const meshes: Mesh[] = [];
        model.traverse((object) => {
          if ((object as Mesh).isMesh) meshes.push(object as Mesh);
        });
        expect(meshes.length, def.id).toBeGreaterThanOrEqual(6);
        for (const mesh of meshes) {
          expect(mesh.geometry.getAttribute('color'), def.id).toBeTruthy();
        }
        model.updateMatrixWorld(true);
        const box = new Box3().setFromObject(model);
        const height = box.max.y - box.min.y;
        expect(height, def.id).toBeGreaterThan(1.9);
        expect(height, def.id).toBeLessThan(3.2);
        expect(Math.abs(box.min.y), def.id).toBeLessThan(0.4);
      }
    });

    it('у всех шести NPC разные аксессуары ремесла', () => {
      expect(new Set(AMBIENT_NPCS.map((npc) => npc.look.accessory)).size).toBe(6);
    });
  });
  ```

- [ ] **Step 2: Запустить тест — убедиться, что падает**

  Run: `npx vitest run tests/ambientNpcModels.test.ts`
  Expected: FAIL — модуль `src/game/scene/ambientNpcs.ts` не найден.

- [ ] **Step 3: Создать `src/game/scene/ambientNpcs.ts`**

  ```ts
  import {
    BoxGeometry,
    BufferGeometry,
    Color,
    CylinderGeometry,
    Euler,
    Float32BufferAttribute,
    Group,
    Matrix4,
    Mesh,
    MeshToonMaterial,
    Object3D,
    Quaternion,
    SphereGeometry,
    TorusGeometry,
    Vector3,
  } from 'three';
  import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
  import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
  import {
    AMBIENT_NPCS,
    type AmbientLook,
    type AmbientNpcDef,
  } from '../../data/ambientNpcs';
  import { terrainHeightAt } from '../world/heightfield';
  import { toonMaterial } from './materials';
  import { PALETTE } from './palette';
  import { makeNameTag, type CanvasSprite } from './text';

  function coloredPart(
    geometry: BufferGeometry,
    color: number,
    x = 0, y = 0, z = 0,
    sx = 1, sy = 1, sz = 1,
    rx = 0, ry = 0, rz = 0,
  ): BufferGeometry {
    const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    geometry.dispose();
    const matrix = new Matrix4().compose(
      new Vector3(x, y, z),
      new Quaternion().setFromEuler(new Euler(rx, ry, rz)),
      new Vector3(sx, sy, sz),
    );
    g.applyMatrix4(matrix);
    for (const name of Object.keys(g.attributes)) {
      if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
    }
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    const count = g.getAttribute('position').count;
    const c = new Color(color);
    const data = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      data[i * 3] = c.r;
      data[i * 3 + 1] = c.g;
      data[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new Float32BufferAttribute(data, 3));
    return g;
  }

  function mergeColored(parts: BufferGeometry[]): BufferGeometry {
    const merged = mergeGeometries(parts, false);
    for (const part of parts) part.dispose();
    if (!merged) return new BufferGeometry();
    merged.computeBoundingSphere();
    return merged;
  }

  function lookWidth(look: AmbientLook): number {
    return look.build === 'stout' ? 1.14 : look.build === 'slim' ? 0.9 : 1;
  }

  function lookHeight(look: AmbientLook): number {
    return look.build === 'tall' ? 1.05 : 1;
  }

  function bodyGeometry(look: AmbientLook): BufferGeometry {
    const width = lookWidth(look);
    const parts: BufferGeometry[] = [
      coloredPart(new RoundedBoxGeometry(0.6 * width, 0.68, 0.34, 2, 0.12), look.shirt, 0, 1.2, 0),
      coloredPart(new RoundedBoxGeometry(0.64 * width, 0.1, 0.38, 2, 0.03), 0x4c3a2b, 0, 0.93, 0),
      coloredPart(new CylinderGeometry(0.085, 0.1, 0.14, 8), look.skin, 0, 1.58, 0),
    ];
    if (look.accessory === 'kerchief' || look.accessory === 'strawHat') {
      parts.push(
        coloredPart(new CylinderGeometry(0.27 * width, 0.44 * width, 0.44, 10), look.pants, 0, 0.71, 0),
      );
    }
    if (look.accessory === 'apron') {
      parts.push(coloredPart(new BoxGeometry(0.42 * width, 0.56, 0.06), PALETTE.wallWhite, 0, 1.06, 0.19));
    }
    for (const side of [-1, 1]) {
      parts.push(
        coloredPart(new RoundedBoxGeometry(0.19, 0.66, 0.21, 2, 0.06), look.pants, side * 0.15, 0.5, 0),
      );
      parts.push(
        coloredPart(new RoundedBoxGeometry(0.21, 0.13, 0.32, 2, 0.05), 0x4c3a2b, side * 0.15, 0.08, 0.05),
      );
    }
    if (look.accessory === 'rod') {
      // Ведро рыбака у ног.
      parts.push(coloredPart(new CylinderGeometry(0.15, 0.12, 0.3, 8), PALETTE.woodDark, 0.5, 0.15, 0.12));
      parts.push(coloredPart(new CylinderGeometry(0.125, 0.125, 0.03, 8), PALETTE.water, 0.5, 0.31, 0.12));
      parts.push(
        coloredPart(new TorusGeometry(0.15, 0.018, 4, 8, Math.PI), PALETTE.stoneDark, 0.5, 0.3, 0.12),
      );
    }
    return mergeColored(parts);
  }

  function headGeometry(look: AmbientLook): BufferGeometry {
    const parts: BufferGeometry[] = [
      coloredPart(new SphereGeometry(0.27, 12, 9), look.skin, 0, 0, 0, 1, 1.03, 0.94),
      coloredPart(new SphereGeometry(0.035, 6, 5), look.skin, 0, -0.04, 0.25),
      coloredPart(new SphereGeometry(0.285, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.52), look.hair, 0, 0.02, -0.01),
      coloredPart(new RoundedBoxGeometry(0.46, 0.36, 0.22, 2, 0.08), look.hair, 0, -0.04, -0.16),
    ];
    for (const side of [-1, 1]) {
      parts.push(coloredPart(new SphereGeometry(0.032, 6, 5), 0x2b2420, side * 0.095, 0.04, 0.235, 1, 1, 0.6));
      parts.push(
        coloredPart(new BoxGeometry(0.095, 0.024, 0.025), look.hair, side * 0.098, 0.125, 0.225, 1, 1, 1, 0, 0, -side * 0.12),
      );
    }
    if (look.accessory === 'kerchief') {
      parts.push(
        coloredPart(new SphereGeometry(0.3, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.56), PALETTE.teal, 0, 0.03, -0.01),
      );
      parts.push(
        coloredPart(new RoundedBoxGeometry(0.11, 0.28, 0.13, 2, 0.05), PALETTE.teal, 0, -0.14, -0.28, 1, 1, 1, 0.45, 0, 0),
      );
    } else if (look.accessory === 'beard') {
      parts.push(coloredPart(new RoundedBoxGeometry(0.34, 0.26, 0.16, 2, 0.08), look.hair, 0, -0.21, 0.17));
      for (const side of [-1, 1]) {
        parts.push(
          coloredPart(new BoxGeometry(0.14, 0.05, 0.06), look.hair, side * 0.07, -0.085, 0.235, 1, 1, 1, 0, 0, side * 0.18),
        );
      }
    } else if (look.accessory === 'strawHat') {
      parts.push(coloredPart(new CylinderGeometry(0.45, 0.48, 0.055, 12), PALETTE.mustard, 0, 0.2, 0));
      parts.push(coloredPart(new CylinderGeometry(0.21, 0.25, 0.22, 10), PALETTE.mustard, 0, 0.33, 0));
      parts.push(coloredPart(new CylinderGeometry(0.257, 0.257, 0.055, 10), look.shirt, 0, 0.255, 0));
    }
    return mergeColored(parts);
  }

  function armGeometry(look: AmbientLook): BufferGeometry {
    return mergeColored([
      coloredPart(new SphereGeometry(0.095, 8, 6), look.shirt, 0, -0.02, 0),
      coloredPart(new RoundedBoxGeometry(0.15, 0.5, 0.16, 2, 0.06), look.shirt, 0, -0.29, 0),
      coloredPart(new SphereGeometry(0.09, 8, 6), look.skin, 0, -0.58, 0),
    ]);
  }

  // Предметы в руках: координаты относительно кисти (0 — кисть, +Y вверх, +Z вперёд).
  function rightHandItem(look: AmbientLook): BufferGeometry | null {
    if (look.accessory === 'beard') {
      // Трость.
      return mergeColored([
        coloredPart(new CylinderGeometry(0.028, 0.036, 0.8, 6), PALETTE.woodDark, 0, -0.4, 0),
        coloredPart(new SphereGeometry(0.058, 7, 5), PALETTE.wood, 0, 0.03, 0),
      ]);
    }
    if (look.accessory === 'rod') {
      // Удочка с леской.
      return mergeColored([
        coloredPart(new CylinderGeometry(0.016, 0.03, 1.8, 5), PALETTE.wood, 0, 0.9, 0, 1, 1, 1, 1.05, 0, 0),
        coloredPart(new BoxGeometry(0.012, 0.62, 0.012), PALETTE.wallWhite, 0, 0.56, 1.56),
        coloredPart(new SphereGeometry(0.035, 6, 4), PALETTE.coral, 0, 0.24, 1.56),
      ]);
    }
    if (look.accessory === 'staff') {
      // Пастуший посох с крюком.
      return mergeColored([
        coloredPart(new CylinderGeometry(0.035, 0.045, 2.15, 6), PALETTE.wood, 0, 0.28, 0),
        coloredPart(new TorusGeometry(0.13, 0.035, 5, 8, Math.PI * 1.15), PALETTE.woodDark, 0, 1.4, 0, 1, 1, 1, 0, 0, -0.4),
      ]);
    }
    if (look.accessory === 'strawHat') {
      // Лейка.
      return mergeColored([
        coloredPart(new CylinderGeometry(0.14, 0.16, 0.26, 8), PALETTE.teal, 0.05, -0.07, 0.04),
        coloredPart(new CylinderGeometry(0.035, 0.05, 0.38, 6), PALETTE.teal, 0.26, 0.03, 0.04, 1, 1, 1, 0, 0, -0.85),
        coloredPart(new SphereGeometry(0.075, 7, 5), PALETTE.mustard, 0.42, 0.14, 0.04, 1, 0.45, 1),
        coloredPart(new TorusGeometry(0.12, 0.022, 5, 8, Math.PI), PALETTE.teal, -0.08, 0.06, 0.04),
      ]);
    }
    if (look.accessory === 'apron') {
      // Молоток.
      return mergeColored([
        coloredPart(new BoxGeometry(0.05, 0.44, 0.06), PALETTE.wood, 0, 0.06, 0),
        coloredPart(new BoxGeometry(0.22, 0.1, 0.11), PALETTE.stoneDark, 0, 0.3, 0),
      ]);
    }
    return null;
  }

  function leftHandItem(look: AmbientLook): BufferGeometry | null {
    if (look.accessory === 'kerchief') {
      // Корзина с зеленью.
      return mergeColored([
        coloredPart(new CylinderGeometry(0.24, 0.18, 0.26, 8), PALETTE.wood, 0, -0.2, 0.02),
        coloredPart(new TorusGeometry(0.22, 0.025, 5, 10, Math.PI), PALETTE.woodDark, 0, -0.07, 0.02),
        coloredPart(new SphereGeometry(0.13, 7, 5), PALETTE.grass, -0.06, -0.06, 0.02),
        coloredPart(new SphereGeometry(0.12, 7, 5), PALETTE.grassDark, 0.08, -0.05, 0.04),
        coloredPart(new SphereGeometry(0.1, 7, 5), PALETTE.coral, 0.01, -0.03, -0.08),
      ]);
    }
    return null;
  }

  export function npcIdlePose(
    time: number,
    phase: number,
  ): { bob: number; headYaw: number; gesture: number } {
    const bob = Math.sin(time * 1.6 + phase) * 0.5 + 0.5;
    const headYaw =
      Math.sin(time * 0.45 + phase * 1.7) * 0.28 + Math.sin(time * 0.21 + phase) * 0.1;
    const cycle = (time * 0.11 + phase * 0.37) % 1;
    const gesture = cycle < 0.14 ? Math.sin((cycle / 0.14) * Math.PI) : 0;
    return { bob, headYaw, gesture: Math.max(0, gesture) };
  }

  interface NpcRig {
    root: Group;
    pose: Group;
    head: Group;
    armLeft: Group;
    armRight: Group;
  }

  function makeMesh(geometry: BufferGeometry, material: MeshToonMaterial): Mesh {
    const mesh = new Mesh(geometry, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  function buildRig(
    def: AmbientNpcDef,
    material: MeshToonMaterial,
    phase: number,
  ): NpcRig {
    const look = def.look;
    const width = lookWidth(look);
    const root = new Group();
    root.name = `ambient-npc-${def.id}`;
    const pose = new Group();
    pose.scale.y = lookHeight(look);
    root.add(pose);

    pose.add(makeMesh(bodyGeometry(look), material));

    const head = new Group();
    head.position.set(0, 1.82, 0);
    head.add(makeMesh(headGeometry(look), material));
    pose.add(head);

    const armShape = armGeometry(look);
    const armLeft = new Group();
    armLeft.position.set(-0.37 * width, 1.38, 0);
    armLeft.add(makeMesh(armShape, material));
    const armRight = new Group();
    armRight.position.set(0.37 * width, 1.38, 0);
    armRight.add(makeMesh(armShape, material));
    pose.add(armLeft, armRight);

    const rightItem = rightHandItem(look);
    if (rightItem) {
      const held = makeMesh(rightItem, material);
      held.position.set(0, -0.58, 0.04);
      armRight.add(held);
    }
    const leftItem = leftHandItem(look);
    if (leftItem) {
      const held = makeMesh(leftItem, material);
      held.position.set(0, -0.58, 0.04);
      armLeft.add(held);
    }

    const { headYaw, gesture, bob } = npcIdlePose(phase, phase);
    head.rotation.y = headYaw * 0.2;
    armRight.rotation.x = -0.06 - gesture * 0.2;
    pose.position.y = bob * 0.004;
    return { root, pose, head, armLeft, armRight };
  }

  export function createAmbientNpcModel(def: AmbientNpcDef): Group {
    const material = toonMaterial(0xffffff);
    material.vertexColors = true;
    const phase = def.x * 0.13 + def.z * 0.07;
    return buildRig(def, material, phase).root;
  }

  interface AmbientNpcView {
    def: AmbientNpcDef;
    pose: Group;
    head: Group;
    armLeft: Group;
    armRight: Group;
    phase: number;
    tag: CanvasSprite;
  }

  export class AmbientNpcs {
    readonly group = new Group();
    private readonly views: AmbientNpcView[] = [];
    private readonly material: MeshToonMaterial;

    constructor() {
      this.group.name = 'ambient-npcs';
      this.material = toonMaterial(0xffffff);
      this.material.vertexColors = true;
      AMBIENT_NPCS.forEach((def, index) => {
        const phase = 0.9 + index * 1.37;
        const rig = buildRig(def, this.material, phase);
        const baseY = terrainHeightAt(def.x, def.z);
        rig.root.position.set(def.x, baseY, def.z);
        rig.root.rotation.y = def.yaw;
        const tag = makeNameTag(def.name);
        tag.sprite.position.set(def.x, baseY + 2.62 * lookHeight(def.look), def.z);
        this.group.add(rig.root, tag.sprite);
        this.views.push({
          def,
          pose: rig.pose,
          head: rig.head,
          armLeft: rig.armLeft,
          armRight: rig.armRight,
          phase,
          tag,
        });
      });
    }

    update(_dt: number, time: number): void {
      for (const view of this.views) {
        const { bob, headYaw, gesture } = npcIdlePose(time, view.phase);
        view.pose.position.y = bob * 0.014;
        view.pose.rotation.y = Math.sin(time * 0.28 + view.phase) * 0.045;
        view.head.rotation.y = headYaw;
        view.head.rotation.x = -0.03 + bob * 0.03;
        view.armRight.rotation.x = -0.06 - gesture * 0.72;
        view.armRight.rotation.z = -0.05 - gesture * 0.08;
        view.armLeft.rotation.x = 0.04 + gesture * 0.14;
        view.armLeft.rotation.z = 0.05;
      }
    }

    getStats(): { count: number } {
      return { count: this.views.length };
    }

    dispose(): void {
      for (const view of this.views) {
        view.tag.dispose();
        view.tag.sprite.removeFromParent();
      }
      this.group.traverse((object) => {
        const mesh = object as Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
      });
      this.material.dispose();
      this.views.length = 0;
      this.group.clear();
    }
  }
  ```

  Примечания:
  - Все меши используют один общий `MeshToonMaterial` с `vertexColors: true`, поэтому `dispose()` освобождает геометрии и один материал; `tag.dispose()` освобождает canvas-текстуры табличек.
  - В `buildRig` начальная поза выставляется через `npcIdlePose(phase, phase)` — модель в тесте уже в «живой» позе; `AmbientNpcs.update` пересчитывает её каждый кадр.
  - Если `tsc` укажет на неиспользуемый импорт `Object3D` — удалить его.

- [ ] **Step 4: Проверка и коммит**

  Run: `npx vitest run tests/ambientNpcModels.test.ts`, затем `npm test` и `npx tsc --noEmit`.
  Expected: 3 новых теста зелёные, остальные не сломаны.
  Commit: `feat: add procedural models and idle poses for ambient NPCs`

### Task 12: Реплики именных NPC в сторе и немодальное облачко `AmbientSpeech`

**Files:**
- Modify: `src/data/types.ts` (интерфейс `AmbientSpeechState`)
- Modify: `src/store/gameStore.ts` (состояние и действия `talkToAmbientNpc`/`dismissAmbientSpeech`, интеграция с `interact`, `advance`, `setNearby`, сбросами)
- Create: `src/ui/AmbientSpeech.tsx`
- Modify: `src/ui/GameView.tsx`, `src/App.tsx`, `src/styles.css`
- Test: `tests/ambientSpeech.test.ts` (create)

**Interfaces:**
- Consumes: `AMBIENT_NPC_BY_ID`, `nextAmbientLine`, `AmbientNpcDef` из `src/data/ambientNpcs.ts`; `Nearby` из `types.ts`.
- Produces:
  - `AmbientSpeechState { npcId: string; speaker: string; text: string; lineIndex: number; }`
  - В `GameStore`: `ambientSpeech: AmbientSpeechState | null`, `talkToAmbientNpc(npcId: string): void`, `dismissAmbientSpeech(): void`.
  - `AmbientSpeech` React-компонент (`.ambient-speech`, `.ambient-speech__avatar`, `.ambient-speech__name`, `.ambient-speech__text`, `.ambient-speech__hint`).

- [ ] **Step 1: Написать падающий тест** `tests/ambientSpeech.test.ts`

  ```ts
  import { beforeEach, describe, expect, it } from 'vitest';
  import { AMBIENT_NPCS } from '../src/data/ambientNpcs';
  import { useGame } from '../src/store/gameStore';

  const klava = AMBIENT_NPCS.find((npc) => npc.id === 'klava')!;
  const egor = AMBIENT_NPCS.find((npc) => npc.id === 'egor')!;

  function reset() {
    const state = useGame.getState();
    useGame.setState({
      screen: 'game',
      overlay: null,
      ambientSpeech: null,
      nearby: null,
      dialogue: null,
      selectedPlotId: null,
      summary: null,
      summaryFinal: false,
      toasts: [],
      player: {
        ...state.player,
        cash: 1500,
        ap: 2,
        questStage: 0,
        tutorialStep: 0,
        questFlags: {},
      },
    });
  }

  function speak(npcId: string) {
    useGame.getState().setNearby({
      kind: 'ambientNpc',
      npcId,
      label: `${npcId} · поговорить`,
    });
    useGame.getState().interact();
  }

  describe('реплики именных NPC в сторе', () => {
    beforeEach(reset);

    it('первый E запускает реплику 0, повторный листает по кругу', () => {
      speak('klava');
      expect(useGame.getState().ambientSpeech).toEqual({
        npcId: 'klava',
        speaker: klava.name,
        text: klava.lines[0],
        lineIndex: 0,
      });
      expect(useGame.getState().overlay).toBeNull();
      speak('klava');
      expect(useGame.getState().ambientSpeech?.lineIndex).toBe(1);
      expect(useGame.getState().ambientSpeech?.text).toBe(klava.lines[1]);
      speak('klava');
      expect(useGame.getState().ambientSpeech?.lineIndex).toBe(2);
      speak('klava');
      expect(useGame.getState().ambientSpeech?.lineIndex).toBe(0);
      expect(useGame.getState().ambientSpeech?.text).toBe(klava.lines[0]);
    });

    it('другой NPC начинает с нулевой реплики, dismiss скрывает и сбрасывает цикл', () => {
      speak('klava');
      speak('klava');
      expect(useGame.getState().ambientSpeech?.lineIndex).toBe(1);
      speak('egor');
      expect(useGame.getState().ambientSpeech).toMatchObject({
        npcId: 'egor',
        speaker: egor.name,
        text: egor.lines[0],
        lineIndex: 0,
      });
      useGame.getState().dismissAmbientSpeech();
      expect(useGame.getState().ambientSpeech).toBeNull();
      speak('klava');
      expect(useGame.getState().ambientSpeech?.lineIndex).toBe(0);
    });

    it('движение, уход из радиуса, смена NPC, оверлей и смена экрана скрывают облачко', () => {
      speak('klava');
      useGame.getState().advance(0.05, { moving: true, running: false, x: -9, z: -74, yaw: 0 });
      expect(useGame.getState().ambientSpeech).toBeNull();

      speak('klava');
      useGame.getState().setNearby({ kind: 'none', label: '' });
      expect(useGame.getState().ambientSpeech).toBeNull();

      speak('klava');
      useGame.getState().setNearby({ kind: 'ambientNpc', npcId: 'egor', label: 'Егор' });
      expect(useGame.getState().ambientSpeech).toBeNull();

      speak('klava');
      useGame.getState().openOverlay('journal');
      expect(useGame.getState().ambientSpeech).toBeNull();
      useGame.getState().closeOverlay();

      speak('klava');
      useGame.getState().leaveToMenu();
      expect(useGame.getState().ambientSpeech).toBeNull();
    });

    it('разговор не меняет деньги, квесты и обучение и не открывает оверлей', () => {
      speak('klava');
      speak('klava');
      const after = useGame.getState();
      expect(after.player.cash).toBe(1500);
      expect(after.player.ap).toBe(2);
      expect(after.player.questStage).toBe(0);
      expect(after.player.tutorialStep).toBe(0);
      expect(after.overlay).toBeNull();
      expect(after.screen).toBe('game');
      expect(after.dialogue).toBeNull();
    });

    it('снимок сохранения не содержит ambientSpeech и текста реплики', async () => {
      const store = new Map<string, string>();
      const holder = globalThis as { localStorage?: unknown };
      const original = holder.localStorage;
      holder.localStorage = {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => {
          store.set(key, value);
        },
        removeItem: (key: string) => {
          store.delete(key);
        },
      };
      try {
        speak('klava');
        expect(useGame.getState().ambientSpeech).not.toBeNull();
        await useGame.getState().saveNow();
        const raw = store.get('valley-of-tycoons-save-v1');
        expect(raw).toBeTruthy();
        const record = JSON.parse(raw!);
        expect(record.snapshot.player.cash).toBe(1500);
        expect(record.snapshot).not.toHaveProperty('ambientSpeech');
        expect(JSON.stringify(record.snapshot)).not.toContain('ambientSpeech');
        expect(JSON.stringify(record.snapshot)).not.toContain(klava.lines[0]);
      } finally {
        if (original === undefined) delete holder.localStorage;
        else holder.localStorage = original;
      }
    });
  });
  ```

- [ ] **Step 2: Запустить тест — убедиться, что падает**

  Run: `npx vitest run tests/ambientSpeech.test.ts`
  Expected: FAIL — в сторе нет `ambientSpeech`/`talkToAmbientNpc`.

- [ ] **Step 3: Расширить `src/data/types.ts`**

  Добавить после `DialogueState`:

  ```ts
  export interface AmbientSpeechState {
    npcId: string;
    speaker: string;
    text: string;
    lineIndex: number;
  }
  ```

- [ ] **Step 4: Обновить `src/store/gameStore.ts`**

  1. Импортировать `AMBIENT_NPC_BY_ID, nextAmbientLine` из `../data/ambientNpcs` и тип `AmbientSpeechState` из `../data/types`.
  2. В `interface GameStore` добавить поля и действия:

     ```ts
     ambientSpeech: AmbientSpeechState | null;
     ...
     talkToAmbientNpc: (npcId: string) => void;
     dismissAmbientSpeech: () => void;
     ```

  3. В начальном состоянии добавить `ambientSpeech: null,`.
  4. В `interact()` после проверки `if (!nearby) return;` и **до** `sfx('click')` добавить:

     ```ts
     if (nearby.kind === 'ambientNpc') {
       if (nearby.npcId) get().talkToAmbientNpc(nearby.npcId);
       return;
     }
     ```

  5. Реализовать действия (рядом с `setNearby`):

     ```ts
     talkToAmbientNpc: (npcId) => {
       const state = get();
       if (state.screen !== 'game' || state.overlay !== null) return;
       const npc = AMBIENT_NPC_BY_ID.get(npcId);
       if (!npc) return;
       const current = state.ambientSpeech;
       const lineIndex =
         current && current.npcId === npcId
           ? nextAmbientLine(current.lineIndex, npc.lines.length)
           : 0;
       set({
         ambientSpeech: {
           npcId,
           speaker: npc.name,
           text: npc.lines[lineIndex],
           lineIndex,
         },
       });
       sfx('notify');
     },

     dismissAmbientSpeech: () => {
       if (get().ambientSpeech === null) return;
       set({ ambientSpeech: null });
     },
     ```

  6. `setNearby` заменить на:

     ```ts
     setNearby: (nearby) => {
       const state = get();
       const speech = state.ambientSpeech;
       if (
         speech &&
         (nearby?.kind !== 'ambientNpc' || nearby.npcId !== speech.npcId)
       ) {
         set({ ambientSpeech: null });
       }
       if (sameNearby(state.nearby, nearby)) return;
       set({ nearby });
     },
     ```

  7. В `advance` после проверок `screen`/`overlay` и `step <= 0` добавить:

     ```ts
     if (initial.ambientSpeech && pose.moving) {
       set({ ambientSpeech: null });
     }
     ```

  8. Сбрасывать `ambientSpeech: null` в `openOverlay` (когда `overlay !== null`), `startNewGame`, `continueGame`, `leaveToMenu`, `finishMonth`, `wakeUp`, `restartAfterDeath` (в соответствующие объекты `set({...})`). `snapshotOf` не менять — `ambientSpeech` в снимок не входит.

- [ ] **Step 5: Создать `src/ui/AmbientSpeech.tsx`**

  ```tsx
  import { useEffect } from 'react';
  import { useGame } from '../store/gameStore';

  const SPEECH_MS = 4500;

  export function AmbientSpeech() {
    const speech = useGame((state) => state.ambientSpeech);
    const screen = useGame((state) => state.screen);
    const overlay = useGame((state) => state.overlay);
    const dismiss = useGame((state) => state.dismissAmbientSpeech);

    useEffect(() => {
      if (!speech) return;
      const timer = window.setTimeout(() => dismiss(), SPEECH_MS);
      return () => window.clearTimeout(timer);
    }, [speech, dismiss]);

    if (!speech || screen !== 'game' || overlay !== null) return null;

    return (
      <div className="ambient-speech" role="status" aria-live="polite">
        <span className="ambient-speech__avatar" aria-hidden="true">
          {speech.speaker.slice(0, 1)}
        </span>
        <div className="ambient-speech__body">
          <span className="ambient-speech__name">{speech.speaker}</span>
          <p className="ambient-speech__text">{speech.text}</p>
        </div>
        <span className="ambient-speech__hint">
          <span className="key-cap">E</span>
          ещё
        </span>
      </div>
    );
  }
  ```

- [ ] **Step 6: Подключить облачко в `GameView.tsx`, `Esc` и подписку в `App.tsx`, стили в `styles.css`**

  1. `src/ui/GameView.tsx`: импортировать `AmbientSpeech` и отрисовать `{screen === 'game' && <AmbientSpeech />}` после `InteractionHint`.
  2. `src/App.tsx`, обработчик `onKeyDown`: после проверок `death`/`summary` и **до** ветки `if (state.overlay)` добавить:

     ```ts
     if (state.screen === 'game' && state.overlay === null && state.ambientSpeech) {
       event.preventDefault();
       state.dismissAmbientSpeech();
       return;
     }
     ```

     В `useEffect` (где подписка на `useGame`) добавить страховочную подписку и отписку в cleanup:

     ```ts
     const unsubscribeSpeech = useGame.subscribe((next) => {
       if (next.ambientSpeech && (next.screen !== 'game' || next.overlay !== null)) {
         next.dismissAmbientSpeech();
       }
     });
     // ...
     return () => {
       // ...
       unsubscribeSpeech();
     };
     ```

  3. `src/styles.css` — добавить после блока `.interaction-hint__sep` / `@keyframes hintIn`:

     ```css
     .ambient-speech {
       position: absolute;
       left: 50%;
       bottom: 172px;
       z-index: 13;
       display: flex;
       align-items: flex-start;
       gap: 12px;
       width: min(560px, calc(100vw - 48px));
       padding: 12px 16px;
       border: 1px solid rgba(228, 196, 124, 0.38);
       border-radius: 16px;
       background: rgba(17, 31, 24, 0.94);
       color: var(--cream);
       box-shadow: 0 14px 36px rgba(0, 0, 0, 0.36);
       transform: translateX(-50%);
       pointer-events: none;
       backdrop-filter: blur(10px);
       animation: speechIn 220ms ease both;
     }

     .ambient-speech__avatar {
       display: grid;
       place-items: center;
       flex: 0 0 auto;
       width: 38px;
       height: 38px;
       border-radius: 50%;
       background: linear-gradient(145deg, var(--teal, #2fa7a0), #1f6d6a);
       color: #fff8e8;
       font-size: 17px;
       font-weight: 700;
       box-shadow: inset 0 0 0 2px rgba(255, 244, 220, 0.25);
     }

     .ambient-speech__body {
       display: flex;
       flex-direction: column;
       gap: 3px;
       min-width: 0;
     }

     .ambient-speech__name {
       color: #f2c66d;
       font-size: 10px;
       font-weight: 700;
       letter-spacing: 0.1em;
       text-transform: uppercase;
     }

     .ambient-speech__text {
       margin: 0;
       font-size: 13px;
       line-height: 1.45;
     }

     .ambient-speech__hint {
       display: flex;
       align-items: center;
       gap: 5px;
       margin-left: auto;
       padding-top: 2px;
       color: var(--muted-2);
       font-size: 10px;
       white-space: nowrap;
     }

     @keyframes speechIn {
       from {
         opacity: 0;
         transform: translate(-50%, 10px) scale(0.98);
       }
       to {
         opacity: 1;
         transform: translate(-50%, 0) scale(1);
       }
     }
     ```

     Если в `:root` нет переменной `--teal`, использовать конкретный цвет `#2fa7a0` (проверить `styles.css` при выполнении).

- [ ] **Step 7: Проверка и коммит**

  Run: `npx vitest run tests/ambientSpeech.test.ts`, затем `npm test` и `npx tsc --noEmit`.
  Expected: 5 новых тестов зелёные, все старые тесты зелёные.
  Commit: `feat: add ambient NPC speech state and non-modal speech bubble`

### Task 13: Интеграция мира в `Game.ts` и загрузка ассетов в `GameCanvas.tsx`

**Files:**
- Modify: `src/game/GameCanvas.tsx`
- Modify: `src/game/Game.ts`

**Interfaces:**
- Consumes: `loadWorldAssets`, `WorldAssetLibrary` из `assets/worldAssets.ts`; `Flora` из `scene/flora.ts`; `AmbientLife`, `AmbientLifeStats` из `scene/ambientLife.ts`; `AmbientNpcs` из `scene/ambientNpcs.ts`; `createNature(assets)`, `createVillage(assets)`; `qualityPreset`, `QualityPreset`; `ChunkStats`.
- Produces:
  - `GameCanvas` без пропсов: плашка `.game-loading` («Загрузка долины…»), затем `new Game(container, assets)`; при размонтировании отменяет установку и освобождает `Game`.
  - `Game`:
    - `constructor(container: HTMLElement, assets: WorldAssetLibrary)`
    - `export interface ValleySceneStats { drawCalls; triangles; chunks: ChunkStats; assetsLoaded; fallback; ambient: AmbientLifeStats & { npcs: number }; }`
    - `window.__VALLEY_SCENE__.getStats(): ValleySceneStats`.
    - `renderer.info.autoReset = false`, `renderer.info.reset()` перед каждым рендером кадра.
    - В `update`: `flora.update(x, z, dt)`, `ambientLife.setViewer(x, z)`, `ambientLife.update(dt, this.elapsed, this.nightFactor)`, `ambientNpcs.update(dt, this.elapsed)`.
    - В `applyQuality`: пороги стриминга и плотность травы (`low 0.4 / medium 1 / high 1.4`), `ambientLife.setRatio(preset.ambientRatio)`.
    - В `dispose`: `flora.dispose()`, `ambientLife.dispose()`, `ambientNpcs.dispose()`; общие материалы библиотеки (`userData.shared`) в `disposeSceneResources` не освобождаются.

- [ ] **Step 1: Обновить `src/game/GameCanvas.tsx`**

  ```tsx
  import { useEffect, useRef, useState } from 'react';
  import { loadWorldAssets } from './assets/worldAssets';
  import { Game } from './Game';

  export function GameCanvas() {
    const containerRef = useRef<HTMLDivElement>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
      const container = containerRef.current;
      if (!container) return;
      let cancelled = false;
      let game: Game | null = null;
      setLoading(true);
      void loadWorldAssets().then((assets) => {
        if (cancelled) return;
        game = new Game(container, assets);
        setLoading(false);
      });
      return () => {
        cancelled = true;
        game?.dispose();
      };
    }, []);

    return (
      <div className="game-canvas" ref={containerRef}>
        {loading && (
          <div className="game-loading" role="status">
            <div className="game-loading__card">
              <span className="game-loading__spinner" aria-hidden="true" />
              <b>Загрузка долины…</b>
              <span>Собираем траву, деревья и крыши</span>
            </div>
          </div>
        )}
      </div>
    );
  }
  ```

  В `src/styles.css` добавить стили плашки (после `.game-canvas`):

  ```css
  .game-loading {
    position: absolute;
    inset: 0;
    z-index: 30;
    display: grid;
    place-items: center;
    background: radial-gradient(circle at 50% 35%, #23493c, #10201a 70%);
    color: var(--cream);
  }

  .game-loading__card {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
    padding: 26px 34px;
    border: 1px solid rgba(228, 196, 124, 0.32);
    border-radius: 20px;
    background: rgba(16, 30, 24, 0.78);
    box-shadow: 0 24px 60px rgba(0, 0, 0, 0.4);
    text-align: center;
  }

  .game-loading__card b {
    font-size: 18px;
    letter-spacing: 0.02em;
  }

  .game-loading__card span:last-child {
    color: var(--muted-2);
    font-size: 12px;
  }

  .game-loading__spinner {
    width: 34px;
    height: 34px;
    border: 3px solid rgba(242, 197, 109, 0.25);
    border-top-color: #f2c56d;
    border-radius: 50%;
    animation: loadingSpin 900ms linear infinite;
  }

  @keyframes loadingSpin {
    to {
      transform: rotate(360deg);
    }
  }
  ```

- [ ] **Step 2: Обновить `src/game/Game.ts`**

  1. Импорты:
     - удалить `GrassField` из `./scene/grass`;
     - добавить:

       ```ts
       import type { WorldAssetLibrary } from './assets/worldAssets';
       import { AmbientLife, type AmbientLifeStats } from './scene/ambientLife';
       import { AmbientNpcs } from './scene/ambientNpcs';
       import { Flora } from './scene/flora';
       import { qualityPreset, type QualityPreset } from './scene/quality';
       import type { ChunkStats } from './world/streaming';
       ```

     - добавить константу и экспортируемый тип статистики:

       ```ts
       const FLORA_DENSITY: Record<QualityLevel, number> = {
         low: 0.4,
         medium: 1,
         high: 1.4,
       };

       export interface ValleySceneStats {
         drawCalls: number;
         triangles: number;
         chunks: ChunkStats;
         assetsLoaded: number;
         fallback: boolean;
         ambient: AmbientLifeStats & { npcs: number };
       }
       ```

  2. Поля класса:
     - заменить `private readonly nature = createNature();`, `private readonly grass = new GrassField();`, `private readonly village = createVillage();` на:

       ```ts
       private readonly assets: WorldAssetLibrary;
       private readonly nature: WorldPart;
       private readonly village: WorldPart;
       private readonly flora: Flora;
       private readonly ambientLife: AmbientLife;
       private readonly ambientNpcs: AmbientNpcs;
       ```

       (`WorldPart` импортировать из `./worldTypes` вместе с `Collider`).
  3. Конструктор `constructor(container: HTMLElement, assets: WorldAssetLibrary)`:
     - в начале `this.assets = assets;`
     - после создания `this.scene` и до добавления групп создать:

       ```ts
       this.nature = createNature(assets);
       this.village = createVillage(assets);
       this.flora = new Flora(assets, {
         streamNear: qualityPreset('medium').streamNear,
         streamFar: qualityPreset('medium').streamFar,
       });
       this.ambientLife = new AmbientLife();
       this.ambientNpcs = new AmbientNpcs();
       ```

     - в `scene.add(...)`: убрать `this.grass.group`, добавить `this.flora.group`, `this.ambientLife.group`, `this.ambientNpcs.group` (порядок: terrain, roads, water, bridge, mountains, nature, flora, lamps, village, ambientLife, ambientNpcs, buildings, signs).
     - после `this.renderer` настроек: `this.renderer.info.autoReset = false;`.
     - после создания `this.controller` и `this.cameraController` (до обращения к качеству): `this.flora.prefetch(state.player.x, state.player.z);`.
     - в блоке `if (import.meta.env.DEV)` расширить тип объекта `__VALLEY_SCENE__` полем `getStats: () => ValleySceneStats` и реализовать `getStats: () => this.getStats()`.
     - после `this.buildings.update(state.plots); this.signs.update(state.plots);` добавить `this.ambientLife.syncBusinesses(state.plots);`.
  4. Подписка на стор: в ветке `if (next.plots !== this.lastPlots)` добавить `this.ambientLife.syncBusinesses(next.plots);`.
  5. `private getStats(): ValleySceneStats`:

     ```ts
     private getStats(): ValleySceneStats {
       return {
         drawCalls: this.renderer.info.render.calls,
         triangles: this.renderer.info.render.triangles,
         chunks: this.flora.getStats(),
         assetsLoaded: this.assets.assetsLoaded,
         fallback: this.assets.fallback,
         ambient: {
           ...this.ambientLife.getStats(),
           npcs: this.ambientNpcs.getStats().count,
         },
       };
     }
     ```

  6. `loop()`: перед рендером вызывать `this.renderer.info.reset();` (один раз за кадр, до `postfx.render()`/`renderer.render()`), чтобы статистика суммировала все проходы постобработки.
  7. `update(dt)`:
     - удалить вызов `this.village.update?.(dt);`;
     - после `this.updateSky(...)` добавить:

       ```ts
       const px = this.controller.position.x;
       const pz = this.controller.position.z;
       this.flora.update(px, pz, dt);
       this.ambientNpcs.update(dt, this.elapsed);
       this.ambientLife.setViewer(px, pz);
       this.ambientLife.update(dt, this.elapsed, this.nightFactor);
       ```

       (`this.nightFactor` обновляется в `updateSky`, поэтому вызов после него.)
  8. `applyQuality(level, force)`:
     - заменить `this.nature.setDensity?.(preset.vegetation);` и `this.grass.setDensity(preset.vegetation);` на:

       ```ts
       this.flora.setStreamThresholds({
         streamNear: preset.streamNear,
         streamFar: preset.streamFar,
       });
       this.flora.setDensity(FLORA_DENSITY[level]);
       this.ambientLife.setRatio(preset.ambientRatio);
       ```

  9. `dispose()`:
     - заменить `this.grass.dispose();` на `this.flora.dispose(); this.ambientLife.dispose(); this.ambientNpcs.dispose();`;
     - `disposeSceneResources`: перед `item.dispose()` и `map.dispose()` пропускать общие материалы библиотеки:

       ```ts
       const shared = Boolean((item as Material & { userData?: { shared?: boolean } }).userData?.shared);
       if (shared) continue;
       const map = (item as Material & { map?: Texture }).map;
       if (map) map.dispose();
       item.dispose();
       ```

  Примечание: `this.nature.update?.(dt)` остаётся (анимирует мельницу и лодку). Если `tsc` укажет неиспользуемый импорт `QualityPreset` — убрать его.

- [ ] **Step 3: Проверка**

  Run: `npx tsc --noEmit`, затем `npm test`.
  Expected: ошибок нет; юнит-тесты зелёные. В `npm run dev`: после «Новая игра» появляется плашка «Загрузка долины…», затем мир с новыми ассетами, фоновыми жителями, животными и именными NPC; `__VALLEY_SCENE__.getStats()` возвращает метрики.

- [ ] **Step 4: Коммит**

  Commit: `feat: wire world assets, flora streaming and ambient life into game`

### Task 13b: Оптимизация draw calls (выполнено по согласованию с заказчиком)

**Причина:** первый замер `check-performance` после Task 13 показал 59,5 FPS и 317k треугольников, но **1528 draw calls** при исходном пороге ≤200: 428 основных вызовов + ~853 в проходе теней; сотни отдельных мешей в `village` (487), `bridge` (122), `nature` (158), `CharacterRig` игрока и 4 сюжетных NPC (~160). Ориентир в спеке не был подкреплён замером.

**Files (выполнено):**
- Create: `src/game/scene/batch.ts` (`batchStaticGroup`) + `tests/batch.test.ts`
- Modify: `bridge.ts`, `village.ts`, `nature.ts`, `lamps.ts`, `signs.ts`, `flora.ts` (Kenney-часть near-чанка без тени), `ambientLife.ts` (тени жителей/животных), `ambientNpcs.ts` (4 меша на NPC: предметы запечены в руки; тень только от корпуса), `player/CharacterRig.ts` (6 жёстких частей с вершинными цветами; тени торс+голова), `Game.ts` (`signs.cullByViewer`), `worldAssets.ts` (атлас `flipY = false`, тонировка спрайтов), `scripts/check-performance.mjs`, `package.json`.

**Результат:** статическая склейка по материальным бакетам с запеканием цвета в вершинные цвета; динамические поддеревья (`userData.dynamic` — лопасти мельницы, лодка), `noBatch`, спрайты, инстансы и общие материалы библиотеки пропускаются; `WindowGlow` пересобирает ссылки после склейки; стекло фонарей — один меш с общим emissive; спрайты-ореолы фонарей скрыты днём; таблички участков скрываются дальше 52 м; порог теней в деревне/природе `shadowMinCount: 20`.

Замер `npm run check:perf` (1920×1080, Medium): **59,1–59,3 FPS, p95 16,8 мс, 260–265 draw calls, ~318k треугольников**. Порог-предохранитель зафиксирован: `drawCalls ≤ 360`, `triangles ≤ 500k`, `avgFps ≥ 45`, `p95FrameMs ≤ 34` (в e2e — `maxDrawCalls ≤ 360`). Детали — в `docs/DECISIONS.md` §12.4 и спеке §4.4.

Commit: `perf: batch static scenery, merge character rigs and trim shadow casters`

### Task 14: E2E мира, скрипт производительности и npm-скрипты

**Files:**
- Create: `e2e/world-life.spec.ts`
- Create: `scripts/check-performance.mjs`
- Modify: `package.json` (скрипты `check:perf`; при Task 2 также `vendor:world`)

**Interfaces:**
- Consumes: `window.__VALLEY_GAME__`, `window.__VALLEY_SCENE__.getStats()`, `teleport`, `AMBIENT_NPCS` из `src/data/ambientNpcs.ts`, `chunkCenter`/`chunkCoordOf` из `src/game/world/placement.ts`.
- Produces: `npm run check:perf` — сводка и код возврата 1 при превышении порогов; `e2e/world-life.spec.ts` — 3 сценария.

- [ ] **Step 1: Создать `e2e/world-life.spec.ts`**

  ```ts
  import { expect, test, type Page } from '@playwright/test';
  import { AMBIENT_NPCS } from '../src/data/ambientNpcs';
  import { chunkCenter, chunkCoordOf } from '../src/game/world/placement';

  interface SceneStats {
    drawCalls: number;
    triangles: number;
    chunks: { total: number; built: number; near: number; far: number; culled: number };
    assetsLoaded: number;
    fallback: boolean;
    ambient: {
      residents: number;
      animals: number;
      birds: number;
      butterflies: number;
      fireflies: number;
      leaves: number;
      smoke: number;
      npcs: number;
    };
  }

  declare global {
    interface Window {
      __VALLEY_GAME__?: {
        getState: () => any;
        setState: (partial: any) => void;
      };
      __VALLEY_SCENE__?: {
        getPosition: () => { x: number; y: number; z: number };
        teleport: (x: number, z: number, yaw?: number) => void;
        getStats: () => SceneStats;
      };
    }
  }

  async function resetStorage(page: Page) {
    await page.goto('/');
    await page.evaluate(async () => {
      localStorage.clear();
      await new Promise<void>((resolve) => {
        const request = indexedDB.deleteDatabase('valley-of-tycoons');
        request.onsuccess = () => resolve();
        request.onerror = () => resolve();
        request.onblocked = () => resolve();
      });
    });
    await page.reload();
    await expect(page.getByRole('button', { name: 'Новая игра' })).toBeVisible();
  }

  async function startNewGame(page: Page, name = 'Тестер') {
    await page.getByRole('button', { name: 'Новая игра' }).click();
    const dialog = page.getByRole('dialog', { name: 'Новая игра' });
    await expect(dialog).toBeVisible();
    await page.getByLabel('Имя персонажа').fill(name);
    await page.getByRole('button', { name: 'Приехать в деревню' }).click();
    await expect(page.locator('.hud')).toBeVisible();
    await expect(page.locator('.game-canvas-element')).toBeVisible();
    await page.waitForFunction(
      () => (window.__VALLEY_SCENE__?.getStats().assetsLoaded ?? 0) > 0,
      undefined,
      { timeout: 20_000 },
    );
  }

  async function readStats(page: Page): Promise<SceneStats> {
    return page.evaluate(() => window.__VALLEY_SCENE__!.getStats());
  }

  function countChunksWithin(x: number, z: number, radius: number): number {
    let count = 0;
    for (let index = 0; index < 49; index += 1) {
      const coord = chunkCoordOf(index);
      const center = chunkCenter(coord.cx, coord.cz);
      if (Math.hypot(center.x - x, center.z - z) <= radius) count += 1;
    }
    return count;
  }

  test.describe('Жизнь мира 0.7.0', () => {
    let browserErrors: string[] = [];

    test.beforeEach(({ page }) => {
      browserErrors = [];
      page.on('pageerror', (error) => browserErrors.push(error.message));
      page.on('console', (message) => {
        if (message.type() === 'error') browserErrors.push(message.text());
      });
    });

    test.afterEach(() => {
      expect(browserErrors, 'Ошибки в консоли браузера').toEqual([]);
    });

    test('мир загружается с ассетами и укладывается в бюджеты Medium', async ({ page }) => {
      await resetStorage(page);
      await startNewGame(page);

      const stats = await readStats(page);
      expect(stats.assetsLoaded).toBe(111);
      expect(stats.fallback).toBe(false);
      expect(stats.chunks.total).toBe(49);
      expect(stats.chunks.built).toBeGreaterThan(0);
      expect(stats.chunks.near + stats.chunks.far + stats.chunks.culled).toBe(49);
      expect(stats.ambient.npcs).toBe(6);
      expect(stats.ambient.residents).toBe(8);
      expect(stats.ambient.animals).toBeGreaterThanOrEqual(12);
      expect(stats.ambient.birds).toBeGreaterThanOrEqual(8);
      expect(stats.ambient.butterflies).toBeGreaterThanOrEqual(10);
      expect(stats.ambient.fireflies).toBeGreaterThanOrEqual(20);
      expect(stats.ambient.leaves).toBeGreaterThanOrEqual(8);
      expect(stats.ambient.smoke).toBeGreaterThanOrEqual(5);

      await page.evaluate(() => window.__VALLEY_SCENE__!.teleport(0, -55, Math.PI));
      await page.waitForTimeout(900);
      const budget = await page.evaluate(async () => {
        const scene = window.__VALLEY_SCENE__!;
        let maxDrawCalls = 0;
        let maxTriangles = 0;
        const started = performance.now();
        await new Promise<void>((resolve) => {
          const tick = () => {
            const current = scene.getStats();
            maxDrawCalls = Math.max(maxDrawCalls, current.drawCalls);
            maxTriangles = Math.max(maxTriangles, current.triangles);
            if (performance.now() - started >= 1500) resolve();
            else requestAnimationFrame(tick);
          };
          requestAnimationFrame(tick);
        });
        return { maxDrawCalls, maxTriangles };
      });
      expect(budget.maxDrawCalls).toBeGreaterThan(0);
      expect(budget.maxTriangles).toBeGreaterThan(0);
      expect(budget.maxDrawCalls).toBeLessThanOrEqual(360);
      expect(budget.maxTriangles).toBeLessThanOrEqual(500_000);
    });

    test('именной NPC: реплики по E, Esc и движение; прогресс и сейв не меняются', async ({ page }) => {
      await resetStorage(page);
      await startNewGame(page);
      const klava = AMBIENT_NPCS.find((npc) => npc.id === 'klava')!;

      await page.evaluate(
        ({ x, z }) => window.__VALLEY_SCENE__!.teleport(x + 0.5, z + 0.2, 0),
        { x: klava.x, z: klava.z },
      );
      await expect(page.locator('.interaction-hint')).toContainText('Клава · поговорить');

      const before = await page.evaluate(() => {
        const state = window.__VALLEY_GAME__!.getState();
        return {
          cash: state.player.cash,
          ap: state.player.ap,
          questStage: state.player.questStage,
          tutorialStep: state.player.tutorialStep,
          cycle: state.cycle,
        };
      });

      await page.keyboard.press('KeyE');
      const speech = page.locator('.ambient-speech');
      await expect(speech).toBeVisible();
      await expect(speech.locator('.ambient-speech__name')).toHaveText('Клава');
      await expect(speech.locator('.ambient-speech__text')).toHaveText(klava.lines[0]);
      expect(await page.evaluate(() => window.__VALLEY_GAME__!.getState().overlay)).toBeNull();
      await expect(page.locator('.overlay-panel')).toHaveCount(0);

      await page.keyboard.press('KeyE');
      await expect(speech.locator('.ambient-speech__text')).toHaveText(klava.lines[1]);
      await page.keyboard.press('KeyE');
      await expect(speech.locator('.ambient-speech__text')).toHaveText(klava.lines[2]);
      await page.keyboard.press('KeyE');
      await expect(speech.locator('.ambient-speech__text')).toHaveText(klava.lines[0]);

      await page.keyboard.press('Escape');
      await expect(speech).toHaveCount(0);
      expect(
        await page.evaluate(() => {
          const state = window.__VALLEY_GAME__!.getState();
          return { overlay: state.overlay, screen: state.screen, ambientSpeech: state.ambientSpeech };
        }),
      ).toEqual({ overlay: null, screen: 'game', ambientSpeech: null });

      await page.keyboard.press('KeyE');
      await expect(speech).toBeVisible();
      await expect(speech.locator('.ambient-speech__text')).toHaveText(klava.lines[0]);

      await page.keyboard.down('KeyW');
      await page.waitForTimeout(400);
      await page.keyboard.up('KeyW');
      await expect(speech).toHaveCount(0);

      await page.evaluate(
        ({ x, z }) => window.__VALLEY_SCENE__!.teleport(x + 0.5, z + 0.2, 0),
        { x: klava.x, z: klava.z },
      );
      await expect(page.locator('.interaction-hint')).toContainText('Клава · поговорить');
      await page.keyboard.press('KeyE');
      await expect(speech).toBeVisible();

      await page.keyboard.press('KeyJ');
      await expect(page.locator('.overlay-panel')).toBeVisible();
      await expect(speech).toHaveCount(0);
      await page.keyboard.press('Escape');
      await expect(page.locator('.overlay-panel')).toHaveCount(0);

      const after = await page.evaluate(() => {
        const state = window.__VALLEY_GAME__!.getState();
        return {
          cash: state.player.cash,
          ap: state.player.ap,
          questStage: state.player.questStage,
          tutorialStep: state.player.tutorialStep,
          cycle: state.cycle,
        };
      });
      expect(after).toEqual(before);

      await page.evaluate(
        ({ x, z }) => window.__VALLEY_SCENE__!.teleport(x + 0.5, z + 0.2, 0),
        { x: klava.x, z: klava.z },
      );
      await expect(page.locator('.interaction-hint')).toContainText('Клава · поговорить');
      await page.keyboard.press('KeyE');
      await expect(speech).toBeVisible();
      await page.evaluate(() => window.__VALLEY_GAME__!.getState().saveNow());
      const saved = await page.evaluate(() => {
        const raw = localStorage.getItem('valley-of-tycoons-save-v1');
        return raw ? JSON.parse(raw) : null;
      });
      expect(saved).not.toBeNull();
      expect(saved.snapshot).not.toHaveProperty('ambientSpeech');
      expect(JSON.stringify(saved.snapshot)).not.toContain(klava.lines[0]);
      expect(saved.snapshot.player.cash).toBe(before.cash);
      expect(saved.snapshot.player.questStage).toBe(before.questStage);
    });

    test('стриминг и LOD: телепорт между удалёнными точками меняет распределение чанков', async ({ page }) => {
      await resetStorage(page);
      await startNewGame(page);

      // Пока читаем статистику, стример уже успевает догрузить ближние чанки,
      // поэтому проверяем нижнюю границу prefetch и точный near у точки спавна.
      const spawn = await readStats(page);
      expect(spawn.chunks.built).toBeGreaterThanOrEqual(countChunksWithin(0, -46, 55));
      expect(spawn.chunks.near).toBe(countChunksWithin(0, -46, 48));
      expect(spawn.chunks.near + spawn.chunks.far + spawn.chunks.culled).toBe(49);

      await page.evaluate(() => window.__VALLEY_SCENE__!.teleport(96, 92, 0));
      await page.waitForTimeout(2000);
      const east = await readStats(page);
      expect(east.chunks.built).toBeGreaterThan(spawn.chunks.built);
      expect(east.chunks.near).toBeGreaterThan(0);
      expect(east.chunks.near).toBeLessThanOrEqual(8);
      expect(east.chunks.culled).toBeGreaterThan(10);
      expect(east.chunks.near + east.chunks.far + east.chunks.culled).toBe(49);
      expect(east.chunks.built).toBeGreaterThanOrEqual(east.chunks.near + east.chunks.far);

      await page.evaluate(() => window.__VALLEY_SCENE__!.teleport(-100, -118, Math.PI));
      await page.waitForTimeout(2000);
      const west = await readStats(page);
      expect(west.chunks.built).toBeGreaterThanOrEqual(east.chunks.built);
      expect(west.chunks.near).toBeGreaterThan(0);
      expect(west.chunks.near).toBeLessThanOrEqual(8);
      expect(west.chunks.culled).toBeGreaterThan(10);
      expect(west.chunks.near + west.chunks.far + west.chunks.culled).toBe(49);
      expect(west.chunks.built).toBeGreaterThanOrEqual(west.chunks.near + west.chunks.far);
    });
  });
  ```

  Примечание: если `e2e` не сможет импортировать `../src/game/world/placement` из-за `import.meta.env` в цепочке импортов, заменить импорт `chunkCenter/chunkCoordOf` на локальные константы сетки (`minX=-122, minZ=-142, size=36, grid=7`) — поведение то же.

- [ ] **Step 2: Создать `scripts/check-performance.mjs`**

  ```js
  import { spawn } from 'node:child_process';
  import path from 'node:path';
  import { chromium } from '@playwright/test';

  const ROOT = path.resolve(import.meta.dirname, '..');
  const BASE_URL = process.env.BASE_URL ?? 'http://127.0.0.1:5173';
  const LIMITS = {
    drawCalls: 360,
    triangles: 500_000,
    avgFps: 45,
    p95FrameMs: 34,
  };
  const SEGMENT_MS = 4000;
  const ROUTE = [
    { x: 0, z: -55, yaw: Math.PI },
    { x: 0, z: -55, yaw: 0 },
    { x: 14, z: -66, yaw: Math.atan2(4, 5) },
  ];

  async function serverReady() {
    try {
      const response = await fetch(BASE_URL);
      return response.ok;
    } catch {
      return false;
    }
  }

  async function waitForServer() {
    for (let attempt = 0; attempt < 60; attempt += 1) {
      if (await serverReady()) return true;
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    return false;
  }

  function percentile(values, p) {
    if (values.length === 0) return 0;
    const sorted = [...values].sort((a, b) => a - b);
    return sorted[Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * p))];
  }

  let server = null;

  try {
    if (!(await serverReady())) {
      console.log('Запускаю dev-сервер…');
      const viteBin = path.join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js');
      server = spawn(
        process.execPath,
        [viteBin, '--host', '127.0.0.1', '--port', '5173'],
        { cwd: ROOT, stdio: 'ignore' },
      );
      if (!(await waitForServer())) throw new Error(`Dev-сервер не поднялся на ${BASE_URL}`);
    }

    const browser = await chromium.launch({ channel: 'chrome' });
    const page = await browser.newPage({
      viewport: { width: 1920, height: 1080 },
      deviceScaleFactor: 1,
    });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });

    await page.goto(BASE_URL);
    await page.evaluate(async () => {
      localStorage.clear();
      await new Promise((resolve) => {
        const request = indexedDB.deleteDatabase('valley-of-tycoons');
        request.onsuccess = () => resolve();
        request.onerror = () => resolve();
        request.onblocked = () => resolve();
      });
    });
    await page.reload();
    await page.getByRole('button', { name: 'Новая игра' }).click();
    await page.getByLabel('Имя персонажа').fill('Бенчмарк');
    await page.getByRole('button', { name: 'Приехать в деревню' }).click();
    await page.waitForSelector('.hud');
    await page.waitForFunction(
      () => (window.__VALLEY_SCENE__?.getStats().assetsLoaded ?? 0) > 0,
      undefined,
      { timeout: 20_000 },
    );
    await page.evaluate(() => {
      window.__VALLEY_GAME__.getState().updateSettings({ quality: 'medium' });
    });
    await page.waitForTimeout(600);

    await page.evaluate(() => {
      const collector = { frames: [], stats: [], running: true, last: 0 };
      window.__PERF__ = collector;
      const tick = (now) => {
        if (!collector.running) return;
        if (collector.last > 0) collector.frames.push(now - collector.last);
        collector.last = now;
        const stats = window.__VALLEY_SCENE__?.getStats();
        if (stats) collector.stats.push(stats);
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });

    await page.keyboard.down('KeyW');
    for (const waypoint of ROUTE) {
      await page.evaluate(
        ({ x, z, yaw }) => window.__VALLEY_SCENE__.teleport(x, z, yaw),
        waypoint,
      );
      await page.waitForTimeout(SEGMENT_MS);
    }
    await page.keyboard.up('KeyW');
    await page.waitForTimeout(200);

    const samples = await page.evaluate(() => {
      const collector = window.__PERF__;
      collector.running = false;
      return { frames: collector.frames, stats: collector.stats };
    });
    await browser.close();

    const frames = samples.frames.filter((ms) => Number.isFinite(ms) && ms > 0);
    const avgFrameMs = frames.reduce((sum, ms) => sum + ms, 0) / Math.max(1, frames.length);
    const avgFps = 1000 / Math.max(0.001, avgFrameMs);
    const p95FrameMs = percentile(frames, 0.95);
    const maxDrawCalls = Math.max(0, ...samples.stats.map((item) => item.drawCalls));
    const maxTriangles = Math.max(0, ...samples.stats.map((item) => item.triangles));
    const peak = samples.stats.reduce(
      (acc, item) => ({
        built: Math.max(acc.built, item.chunks.built),
        near: Math.max(acc.near, item.chunks.near),
        far: Math.max(acc.far, item.chunks.far),
        culled: Math.max(acc.culled, item.chunks.culled),
      }),
      { built: 0, near: 0, far: 0, culled: 0 },
    );
    const last = samples.stats[samples.stats.length - 1] ?? null;

    const problems = [];
    if (!last || last.assetsLoaded <= 0) problems.push('ассеты не загружены (assetsLoaded = 0)');
    if (last?.fallback) problems.push('включён процедурный fallback ассетов');
    if (maxDrawCalls > LIMITS.drawCalls) {
      problems.push(`draw calls ${maxDrawCalls} > ${LIMITS.drawCalls}`);
    }
    if (maxTriangles > LIMITS.triangles) {
      problems.push(`треугольники ${Math.round(maxTriangles)} > ${LIMITS.triangles}`);
    }
    if (avgFps < LIMITS.avgFps) {
      problems.push(`средний FPS ${avgFps.toFixed(1)} < ${LIMITS.avgFps}`);
    }
    if (p95FrameMs > LIMITS.p95FrameMs) {
      problems.push(`p95 кадра ${p95FrameMs.toFixed(1)} мс > ${LIMITS.p95FrameMs}`);
    }
    if (errors.length > 0) problems.push(`ошибки консоли: ${errors.join(' | ')}`);

    console.log('Сводка производительности (1920×1080, Medium, движение ~12 с):');
    console.log(
      `  FPS: средний ${avgFps.toFixed(1)}, p95 кадра ${p95FrameMs.toFixed(1)} мс, кадров ${frames.length}`,
    );
    console.log(`  Draw calls: максимум ${maxDrawCalls} (порог ${LIMITS.drawCalls})`);
    console.log(
      `  Треугольники: максимум ${Math.round(maxTriangles)} (порог ${LIMITS.triangles})`,
    );
    console.log(
      `  Чанки (пик): built ${peak.built}, near ${peak.near}, far ${peak.far}, culled ${peak.culled}`,
    );
    console.log(
      `  Ассеты: загружено ${last?.assetsLoaded ?? 0}, fallback: ${last?.fallback ? 'да' : 'нет'}`,
    );
    if (problems.length > 0) {
      console.error('\n✗ Превышены пороги:');
      for (const problem of problems) console.error(`  - ${problem}`);
      process.exitCode = 1;
    } else {
      console.log('\n✓ Все пороги соблюдены.');
    }
  } finally {
    if (server) {
      server.kill();
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }
  ```

- [ ] **Step 3: Добавить скрипты в `package.json`**

  В `"scripts"` добавить:

  ```json
  "vendor:world": "node scripts/vendor-world-assets.mjs",
  "check:perf": "node scripts/check-performance.mjs"
  ```

- [ ] **Step 4: Проверка**

  Run: `npm run test:e2e` (все 23 сценария: 20 старых + 3 новых), затем `npm run check:perf`.
  Expected: e2e зелёные; `check:perf` печатает сводку и завершается с «✓ Все пороги соблюдены.». Если реальные draw calls/треугольники близки к порогу — оптимизировать сцену (например, уменьшить число одновременных near-чанков или спрайтов), не поднимая пороги-предохранители.

- [ ] **Step 5: Коммит**

  Commit: `test: cover world assets, ambient NPC speech and streaming with e2e and perf script`

### Task 15: Версия 0.7.0, документация, скриншоты и релизная сборка

**Files:**
- Modify: `package.json` (`version: 0.7.0`), `src/ui/MainMenu.tsx` (футер `v0.7.0`)
- Modify: `README.md`, `docs/GDD.md`, `docs/DECISIONS.md`, `docs/PUBLISHING.md`
- Regenerate: `docs/screenshots/*.png` (`npm run screenshots`), `store/screenshots/*.png` (`npm run store:screenshots`), `release/valley-of-tycoons-yandex.zip` (`npm run release:yandex`)
- Check: `docs/CREDITS.md` (из Task 2), `public/world/**`

- [ ] **Step 1: Версия**

  - `package.json`: `"version": "0.7.0"`.
  - `src/ui/MainMenu.tsx`: `Долина Магнатов · v0.7.0`.

- [ ] **Step 2: Обновить `README.md`**

  - Статус: версия `0.7.0` — мир наполнен и ожил: CC0-ассеты KayKit/Kenney, хребтовые горы, чанковый стриминг с LOD, обжитая деревня, атмосферная динамика, фоновые жители, животные и 6 именных NPC с репликами. Ссылка на `docs/CREDITS.md`.
  - Добавить раздел «Жизнь мира (0.7.0)» с пунктами: ассеты (KayKit Forest 30 моделей + атлас 256×256, Kenney Nature Kit 69 моделей, 12 спрайтов Foliage, лицензии в `public/world/licenses/`), горы без конусов, 7×7 чанков по 36 м с near/far LOD и гистерезисом 10%, 320–400 деревьев, 150–200 кустов, 80–120 камней, 7–10 тыс. пучков травы + спрайты, заборы Kenney, декор площади/домов/причала/мельницы/смотровой, дым, птицы, бабочки, светлячки, листья, 8 фоновых жителей, куры/петух/кот/пёс/утки/лошадь/корова/овцы, 6 именных NPC (Клава, Егор, Семён, Тихон, Лиза, Фёдор) с репликами по `E` (без квестов и сохранений).
  - Управление: добавить `E` — «поговорить с именным NPC / следующая реплика», `Esc` — «сначала закрыть облачко реплики».
  - Скриншоты: обновить подписи/ссылки на новые изображения (13-cartoon-square, 15-cartoon-night, добавить кадр с именным NPC или жителями, если появится в `npm run screenshots`).
  - Тесты: `npm test` (укажите фактическое число тестов), `npm run test:e2e` (23 сценария), `npm run check:perf`.
  - Скрипты: `npm run vendor:world`, `npm run check:perf`.
  - Структура: добавить `src/game/assets/`, `src/game/world/`, `public/world/`, `docs/CREDITS.md`; упомянуть `e2e/world-life.spec.ts`.
  - Документация: ссылка на `docs/CREDITS.md`.

- [ ] **Step 3: Обновить `docs/GDD.md`**

  В начале документа (после заголовка/статуса) добавить раздел «Версия 0.7.0 — Наполнение и жизнь мира»: перечислить визуальные изменения (горы, флора, декор, динамика, жители, животные, именные NPC и облачко реплик), подчеркнуть, что экономика, квесты, участки, сохранения и управление не изменились, а исторические разделы ниже описывают механику 0.6.0 и остаются в силе. Не переписывать старые разделы.

- [ ] **Step 4: Обновить `docs/DECISIONS.md`**

  Добавить раздел «Наполнение и жизнь мира (0.7.0)»:
  - ассеты только CC0, локально, вендоринг скриптом, атлас 256×256, KayKit glTF парсится вручную без встроенных текстур и сводится в один toon-материал, Kenney — цвета материалов запекаются в вершинные цвета и перекрашиваются в палитру;
  - горы — процедурные хребтовые поля (без `ConeGeometry`), три плана глубины;
  - стриминг: 7×7 чанков по 36 м, near/far LOD с гистерезисом 10%, prefetch 55 м, ленивая сборка ≤1 чанк/кадр в радиусе `streamFar + 18`, LOD 4 раза/с, кэш геометрии; деревня и ориентиры — статика;
  - плотность травы и спрайтов по пресетам (0.4/1/1.4/ и `ambientRatio` 0.5/1/1.3), Low без теней/bloom;
  - динамика и животные — чистый декор без коллизий, квестов и сохранения; тени жителей/животных отключаются дальше 45 м;
  - именные NPC: реплики по циклу, `ambientSpeech` — временное состояние стора вне снимка сохранения, облачко немодальное (4,5 с, скрывается движением/`Esc`/оверлеем/сменой экрана);
  - `renderer.info.autoReset = false` для честной статистики кадра; общие материалы библиотеки не освобождаются при dispose `Game`, чтобы переживать перезапуск партии без повторной загрузки;
  - почему трава/спрайты — `InstancedMesh` с регулируемым `count`.

- [ ] **Step 5: Обновить `docs/PUBLISHING.md`**

  Добавить раздел о новых ассетах: CC0-наборы, лицензии в `public/world/licenses/` и `docs/CREDITS.md`, размеры (указать фактические из `npm run release:yandex`), что архив по-прежнему ≤ 20 МБ, все ассеты локальные и с относительными путями; обновить упоминания скриншотов магазина (пересняты на новом мире, иконка и обложка без изменений); дополнить чек-лист проверкой загрузки ассетов и `npm run check:perf`.

- [ ] **Step 6: Пересобрать скриншоты и релиз**

  Run (PowerShell):
  ```powershell
  npm run screenshots
  npm run store:screenshots
  npm run release:yandex
  ```
  Expected:
  - `docs/screenshots/*.png` (16+ кадров) и `store/screenshots/*.png` (4 кадра 1920×1080) обновлены; визуально проверить, что нет тостов/диалогов/плашки загрузки, видны новые деревья, горы, жители и NPC;
  - `release/valley-of-tycoons-yandex.zip` создан, распакованный размер и архив ≤ 20 МБ; в архиве есть `world/models/kaykit/*`, `world/models/kenney/*`, `world/sprites/foliage/*`, `world/licenses/*`, нет `sdk.js`; `index.html` подключает `/sdk.js` перед модулем. Проверить содержимое архива:
    ```powershell
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $zip = [System.IO.Compression.ZipFile]::OpenRead("release\valley-of-tycoons-yandex.zip")
    $zip.Entries | Where-Object { $_.FullName -match '^world/' } | Measure-Object | Select-Object -ExpandProperty Count
    ($zip.Entries | Where-Object { $_.FullName -eq 'sdk.js' } | Measure-Object).Count
    $zip.Dispose()
    ```
    Ожидается: записей `world/` — 146 (30 gltf + 30 bin + атлас + 69 glb + 12 png + 3 лицензии + manifest.json), `sdk.js` — 0; всего 186 файлов, распакованный размер ~2,95 МБ, архив ~1,47 МБ.

- [ ] **Step 7: Финальные проверки и коммит**

  Run: `npm test`, `npx tsc --noEmit`, `npm run build`, `npm run test:e2e`, `npm run check:perf`, `npm run release:yandex`.
  Expected: всё зелёное; версия 0.7.0 в `package.json` и футере.
  Commit: `docs: release world life 0.7.0 with credits, screenshots and notes`

- [ ] **Step 8: Завершение ветки**

  После зелёных проверок — fast-forward merge `feat/world-life` в `main` и удаление ветки (по процессу `finishing-a-development-branch`).

### Task 16 (полировка после релиза 0.7.0): процедурные текстуры земли, стен, крыш и дверей

**Файлы:** `src/game/scene/textures.ts` (трава `detailTexture`, `plasterTexture`, `brickTexture`, `doorTexture`, нейтральные `roofTexture`/`woodTexture`, `fitShapeUv`), `terrain.ts` (repeat 120×120, anisotropy 8), `village.ts` (ратуша, мастерская, кафе, отель, клиника; карты у `box`/`cylinder`/`roundedBox`/`gableRoof`/`addDoor`), `buildings.ts` (стены/цоколи/крыши/трубы/двери пяти бизнесов, `gableWall` через `fitShapeUv`, газоны участков на клоне `detailTexture`), `batch.ts` (uuid карты в ключе бакета), `tests/batch.test.ts`, `tests/textures.test.ts`.

**Проверки:** `npm test` (192), `npx tsc --noEmit`, `npx playwright test` (23), `npm run check:perf` (59,0 FPS, p95 16,8 мс, ≤265 draw calls, 317k треугольников), `npm run screenshots` / `npm run store:screenshots`, `npm run release:yandex` (2,96 МБ распакованными, 1,47 МБ архивом). Ветка `feat/textures` → fast-forward в `main`.

Commit: `feat: add procedural grass, plaster, brick, shingle and wood textures`
