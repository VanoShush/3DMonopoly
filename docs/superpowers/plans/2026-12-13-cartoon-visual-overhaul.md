# Мультяшный визуальный оверхаул — план реализации

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Перевести «Долину Магнатов» на мультяшный toon-стиль, наполнить деревню деталями и сохранить 60 FPS в 1080p на встроенной графике.

**Architecture:** Новый слой `palette → materials → textures` даёт единые цвета, toon-материалы и процедурные текстуры. `quality.ts` управляет пресетами, `postprocessing.ts` — bloom. Сцена переделывается по модулям (`terrain`, `roads`, `water`, `sky`, `nature`, `village`, `buildings`), персонаж и UI — отдельными задачами.

**Tech Stack:** Three.js 0.180, TypeScript strict, Vite 6, React 18, Zustand, Vitest, Playwright.

## Global Constraints

- Работаем в ветке `feat/cartoon-visual`; `main` остаётся зелёной.
- Никаких внешних моделей и текстур: только процедурная геометрия и `CanvasTexture`.
- Габариты зданий, коллайдеры, точки взаимодействия и сохранения не меняются.
- Ночные источники света не добавляются: 13 фонарей + факел.
- Цель производительности: 60 FPS в 1920×1080 на Medium, 30+ на Low.
- Билд ≤ 20 МБ; лимит Яндекс.Игр — 100 МБ.
- Все команды выполнять из `G:\AITestProjects\valley-of-tycoons`.
- После каждой задачи: `npm test`, `npm run build`, коммит.
- UI остаётся на русском; текст не меньше 12 px, контраст ≥ 4.5:1.

## Execution setup

```bash
git checkout main
git pull
git checkout -b feat/cartoon-visual
```

Для визуальных проверок:

```bash
npm run dev
```

Открыть `http://127.0.0.1:5173`, начать новую игру, пройтись по площади. Скриншоты складывать в `test-results/` (папка в `.gitignore`).

---

### Task 1: Качество графики и настройки

**Files:**
- Modify: `src/data/types.ts`
- Create: `src/game/scene/quality.ts`
- Test: `tests/quality.test.ts`
- Modify: `src/store/gameStore.ts`
- Modify: `src/ui/SettingsPanel.tsx`

**Interfaces:**
- Consumes: ничего.
- Produces: `QualityLevel`, `QUALITY_PRESETS`, `QualityPreset`, `resolveQuality(value): QualityLevel`; `Settings.quality`.

- [ ] **Step 1: Написать падающий тест**

Создать `tests/quality.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { QUALITY_PRESETS, resolveQuality } from '../src/game/scene/quality';

describe('quality presets', () => {
  it('falls back to medium for unknown values', () => {
    expect(resolveQuality('ultra')).toBe('medium');
    expect(resolveQuality(undefined)).toBe('medium');
    expect(resolveQuality(null)).toBe('medium');
  });

  it('makes low cheaper than high', () => {
    expect(QUALITY_PRESETS.low.shadows).toBe(false);
    expect(QUALITY_PRESETS.low.pixelRatio).toBeLessThan(
      QUALITY_PRESETS.high.pixelRatio,
    );
    expect(QUALITY_PRESETS.low.vegetation).toBeLessThan(
      QUALITY_PRESETS.high.vegetation,
    );
    expect(QUALITY_PRESETS.high.shadowMapSize).toBe(2048);
  });
});
```

- [ ] **Step 2: Убедиться, что тест падает**

Run: `npx vitest run tests/quality.test.ts`  
Expected: FAIL — `Cannot find module '../src/game/scene/quality'`.

- [ ] **Step 3: Добавить тип и пресеты**

В `src/data/types.ts` добавить:

```ts
export type QualityLevel = 'low' | 'medium' | 'high';

export interface Settings {
  sensitivity: number;
  volume: number;
  quality: QualityLevel;
}
```

Создать `src/game/scene/quality.ts`:

```ts
import type { QualityLevel } from '../../data/types';

export interface QualityPreset {
  pixelRatio: number;
  shadows: boolean;
  shadowMapSize: 512 | 1024 | 2048;
  bloom: boolean;
  vegetation: number;
  cloudCount: number;
  fogNear: number;
  fogFar: number;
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
  },
};

export function resolveQuality(value: unknown): QualityLevel {
  return value === 'low' || value === 'high' ? value : 'medium';
}

export function qualityPreset(level: QualityLevel): QualityPreset {
  return QUALITY_PRESETS[level];
}
```

- [ ] **Step 4: Прогнать тест**

Run: `npx vitest run tests/quality.test.ts`  
Expected: PASS, 2 tests.

- [ ] **Step 5: Подключить настройку в стор**

В `src/store/gameStore.ts`:

```ts
import { resolveQuality } from '../game/scene/quality';
```

`DEFAULT_SETTINGS`:

```ts
const DEFAULT_SETTINGS: Settings = {
  sensitivity: 1,
  volume: 0.45,
  quality: 'medium',
};
```

Добавить общий санитайзер (он нужен и для старых сейвов без поля `quality`):

```ts
function sanitizeSettings(raw: Partial<Settings> | undefined): Settings {
  return {
    sensitivity:
      typeof raw?.sensitivity === 'number'
        ? clamp(raw.sensitivity, 0.25, 2.5)
        : DEFAULT_SETTINGS.sensitivity,
    volume:
      typeof raw?.volume === 'number'
        ? clamp(raw.volume, 0, 1)
        : DEFAULT_SETTINGS.volume,
    quality: resolveQuality(raw?.quality),
  };
}
```

`readSettings()` заменить на:

```ts
function readSettings(): Settings {
  if (typeof window === 'undefined') return { ...DEFAULT_SETTINGS };
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    return sanitizeSettings(JSON.parse(raw) as Partial<Settings>);
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}
```

В `updateSettings()` заменить формирование объекта:

```ts
const settings = sanitizeSettings({
  ...get().settings,
  ...patch,
  quality: patch.quality ?? get().settings.quality,
});
```

В `continueGame()` заменить строку загрузки настроек:

```ts
settings: snapshot.settings
  ? sanitizeSettings(snapshot.settings)
  : get().settings,
```

Это сохраняет совместимость со старыми сохранениями, где `quality` ещё нет.

- [ ] **Step 6: Добавить выбор качества в настройки**

В `src/ui/SettingsPanel.tsx` импортировать тип:

```ts
import type { QualityLevel } from '../data/types';
```

Перед блоком «Громкость звука» добавить:

```tsx
<label className="setting-row">
  <div>
    <strong>Качество графики</strong>
    <p className="muted">
      Тени, bloom и плотность растительности. «Среднее» — рекомендуемое.
    </p>
  </div>
  <div className="setting-control">
    <select
      className="setting-select"
      value={settings.quality}
      onChange={(event) =>
        updateSettings({ quality: event.target.value as QualityLevel })
      }
    >
      <option value="low">Низкое</option>
      <option value="medium">Среднее</option>
      <option value="high">Высокое</option>
    </select>
  </div>
</label>
```

- [ ] **Step 7: Проверить сборку и все тесты**

Run: `npm test`  
Expected: PASS, все тесты.  
Run: `npm run build`  
Expected: успешная сборка.

- [ ] **Step 8: Коммит**

```bash
git add src/data/types.ts src/game/scene/quality.ts tests/quality.test.ts src/store/gameStore.ts src/ui/SettingsPanel.tsx
git commit -m "feat: add graphics quality presets"
```

---

### Task 2: Палитра и toon-материалы

**Files:**
- Create: `src/game/scene/palette.ts`
- Create: `src/game/scene/materials.ts`
- Test: `tests/materials.test.ts`

**Interfaces:**
- Consumes: `QualityLevel` не нужен.
- Produces: `PALETTE`, `toonGradient()`, `toonMaterial(color, options)`, `flatStandard(color, roughness)`, `glowMaterial(color, opacity)`.

- [ ] **Step 1: Написать падающий тест**

Создать `tests/materials.test.ts`:

```ts
import { NearestFilter } from 'three';
import { describe, expect, it } from 'vitest';
import { toonGradient } from '../src/game/scene/materials';

describe('toon materials', () => {
  it('builds a three-step gradient texture', () => {
    const texture = toonGradient();
    expect(texture.image.width).toBe(3);
    expect(texture.image.height).toBe(1);
    expect(Array.from(texture.image.data as Uint8Array)).toEqual([90, 170, 255]);
    expect(texture.magFilter).toBe(NearestFilter);
    expect(texture.minFilter).toBe(NearestFilter);
    expect(texture.generateMipmaps).toBe(false);
  });
});
```

- [ ] **Step 2: Убедиться, что тест падает**

Run: `npx vitest run tests/materials.test.ts`  
Expected: FAIL — модуль `materials` не найден.

- [ ] **Step 3: Создать палитру**

Создать `src/game/scene/palette.ts`:

```ts
export const PALETTE = {
  skyTop: 0x5db8f0,
  skyHorizon: 0xffe4b8,
  sun: 0xfff1c9,
  moon: 0xfff3c4,
  grass: 0x7cc45a,
  grassLight: 0xa6e070,
  grassDark: 0x4f9a45,
  dirt: 0xc99b63,
  dirtDark: 0xa87a48,
  stone: 0xcfc4ae,
  stoneDark: 0xa89a82,
  water: 0x3fc3d6,
  waterDeep: 0x2a90b8,
  foam: 0xf2ffff,
  roof: 0xe2674a,
  roofDark: 0xb84a36,
  wall: 0xffe6b8,
  wallWhite: 0xfff4dc,
  wood: 0xa86b42,
  woodDark: 0x6e452c,
  teal: 0x2fa7a0,
  mustard: 0xf2b544,
  coral: 0xef7d6a,
  nightTop: 0x101a3a,
  nightHorizon: 0x2a3d6e,
  windowGlow: 0xffcc66,
  lampGlow: 0xffb347,
  cloud: 0xfff8ea,
  cloudShade: 0xdfe8ef,
} as const;

export type PaletteKey = keyof typeof PALETTE;
```

- [ ] **Step 4: Создать материалы**

Создать `src/game/scene/materials.ts`:

```ts
import {
  DataTexture,
  MeshBasicMaterial,
  MeshStandardMaterial,
  MeshToonMaterial,
  NearestFilter,
  RedFormat,
  UnsignedByteType,
  type ColorRepresentation,
  type Side,
  type Texture,
} from 'three';

let gradientMap: DataTexture | null = null;

export function toonGradient(): DataTexture {
  if (gradientMap) return gradientMap;
  gradientMap = new DataTexture(
    new Uint8Array([90, 170, 255]),
    3,
    1,
    RedFormat,
    UnsignedByteType,
  );
  gradientMap.minFilter = NearestFilter;
  gradientMap.magFilter = NearestFilter;
  gradientMap.generateMipmaps = false;
  gradientMap.needsUpdate = true;
  return gradientMap;
}

export interface ToonOptions {
  emissive?: ColorRepresentation;
  emissiveIntensity?: number;
  transparent?: boolean;
  opacity?: number;
  side?: Side;
  map?: Texture | null;
}

export function toonMaterial(
  color: ColorRepresentation,
  options: ToonOptions = {},
): MeshToonMaterial {
  return new MeshToonMaterial({
    color,
    gradientMap: toonGradient(),
    emissive: options.emissive ?? 0x000000,
    emissiveIntensity: options.emissiveIntensity ?? 0,
    transparent: options.transparent ?? false,
    opacity: options.opacity ?? 1,
    side: options.side,
    map: options.map ?? null,
  });
}

export function flatStandard(
  color: ColorRepresentation,
  roughness = 0.9,
): MeshStandardMaterial {
  return new MeshStandardMaterial({
    color,
    roughness,
    flatShading: true,
  });
}

export function glowMaterial(
  color: ColorRepresentation,
  opacity = 1,
): MeshBasicMaterial {
  return new MeshBasicMaterial({
    color,
    transparent: opacity < 1,
    opacity,
    toneMapped: false,
  });
}
```

- [ ] **Step 5: Прогнать тест и сборку**

Run: `npx vitest run tests/materials.test.ts`  
Expected: PASS.  
Run: `npm run build`  
Expected: успешная сборка.

- [ ] **Step 6: Коммит**

```bash
git add src/game/scene/palette.ts src/game/scene/materials.ts tests/materials.test.ts
git commit -m "feat: add cartoon palette and toon materials"
```

---

### Task 3: Процедурные текстуры и фактура земли

**Files:**
- Create: `src/game/scene/textures.ts`
- Modify: `src/game/scene/terrain.ts`
- Modify: `src/game/scene/roads.ts`
- Test: `tests/textures.test.ts`

**Interfaces:**
- Consumes: `PALETTE` из Task 2.
- Produces: `detailTexture()`, `grassTexture()`, `cobbleTexture()`, `dirtTexture()`, `woodTexture()`, `roofTexture()`, `foamTexture()`; все возвращают `CanvasTexture` с `RepeatWrapping` и `SRGBColorSpace`.

- [ ] **Step 1: Написать тест на детерминированный шум**

Создать `tests/textures.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { hash2d } from '../src/game/scene/textures';

describe('texture noise', () => {
  it('is deterministic and stays in [0, 1]', () => {
    expect(hash2d(10, 20, 7)).toBe(hash2d(10, 20, 7));
    expect(hash2d(10, 20, 7)).not.toBe(hash2d(11, 20, 7));
    for (let i = 0; i < 100; i += 1) {
      const value = hash2d(i, i * 3, 11);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(1);
    }
  });
});
```

- [ ] **Step 2: Убедиться, что тест падает**

Run: `npx vitest run tests/textures.test.ts`  
Expected: FAIL — модуль не найден.

- [ ] **Step 3: Создать текстуры**

Создать `src/game/scene/textures.ts`:

```ts
import {
  CanvasTexture,
  RepeatWrapping,
  SRGBColorSpace,
  type Texture,
} from 'three';
import { PALETTE } from './palette';

export function hash2d(x: number, y: number, seed: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

const cache = new Map<string, Texture>();

function makeTexture(
  key: string,
  size: number,
  repeat: [number, number],
  draw: (ctx: CanvasRenderingContext2D, size: number) => void,
): Texture {
  const cached = cache.get(key);
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D недоступен');
  draw(ctx, size);
  const texture = new CanvasTexture(canvas);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.repeat.set(repeat[0], repeat[1]);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  cache.set(key, texture);
  return texture;
}

function rgb(hex: number): string {
  return `#${hex.toString(16).padStart(6, '0')}`;
}

export function detailTexture(): Texture {
  return makeTexture('detail', 128, [1, 1], (ctx, size) => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 2600; i += 1) {
      const x = hash2d(i, 1, 3) * size;
      const y = hash2d(i, 2, 3) * size;
      const shade = 220 + Math.floor(hash2d(i, 3, 3) * 35);
      ctx.fillStyle = `rgba(${shade}, ${shade}, ${shade}, 0.5)`;
      ctx.fillRect(x, y, 1.2, 1.2);
    }
  });
}

export function grassTexture(): Texture {
  return makeTexture('grass', 256, [40, 40], (ctx, size) => {
    ctx.fillStyle = rgb(PALETTE.grass);
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 1800; i += 1) {
      const x = hash2d(i, 11, 5) * size;
      const y = hash2d(i, 12, 5) * size;
      const light = hash2d(i, 13, 5) > 0.5;
      ctx.strokeStyle = light ? rgb(PALETTE.grassLight) : rgb(PALETTE.grassDark);
      ctx.globalAlpha = 0.35;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 1.5, y - 3.5);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  });
}

export function cobbleTexture(): Texture {
  return makeTexture('cobble', 256, [8, 8], (ctx, size) => {
    ctx.fillStyle = rgb(PALETTE.stoneDark);
    ctx.fillRect(0, 0, size, size);
    const cell = 32;
    for (let gy = 0; gy < size; gy += cell) {
      for (let gx = 0; gx < size; gx += cell) {
        const jitterX = (hash2d(gx, gy, 9) - 0.5) * 4;
        const jitterY = (hash2d(gx, gy, 10) - 0.5) * 4;
        ctx.fillStyle = rgb(PALETTE.stone);
        ctx.beginPath();
        ctx.roundRect(
          gx + 2 + jitterX,
          gy + 2 + jitterY,
          cell - 5,
          cell - 5,
          5,
        );
        ctx.fill();
      }
    }
  });
}

export function dirtTexture(): Texture {
  return makeTexture('dirt', 256, [1, 1], (ctx, size) => {
    ctx.fillStyle = rgb(PALETTE.dirt);
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 1400; i += 1) {
      const x = hash2d(i, 21, 13) * size;
      const y = hash2d(i, 22, 13) * size;
      const dark = hash2d(i, 23, 13) > 0.5;
      ctx.fillStyle = dark ? rgb(PALETTE.dirtDark) : '#e0b77f';
      ctx.globalAlpha = 0.25;
      ctx.beginPath();
      ctx.arc(x, y, 0.8 + hash2d(i, 24, 13) * 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  });
}

export function woodTexture(): Texture {
  return makeTexture('wood', 128, [1, 1], (ctx, size) => {
    ctx.fillStyle = rgb(PALETTE.wood);
    ctx.fillRect(0, 0, size, size);
    for (let y = 8; y < size; y += 16) {
      ctx.strokeStyle = rgb(PALETTE.woodDark);
      ctx.globalAlpha = 0.35;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size, y + 1.5);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  });
}

export function roofTexture(): Texture {
  return makeTexture('roof', 256, [4, 2], (ctx, size) => {
    ctx.fillStyle = rgb(PALETTE.roofDark);
    ctx.fillRect(0, 0, size, size);
    const row = 32;
    for (let y = 0; y < size; y += row) {
      for (let x = 0; x < size; x += 32) {
        ctx.fillStyle = rgb(PALETTE.roof);
        ctx.beginPath();
        ctx.roundRect(x + 1, y + 1, 30, 26, 4);
        ctx.fill();
      }
    }
  });
}

export function foamTexture(): Texture {
  return makeTexture('foam', 128, [8, 1], (ctx, size) => {
    ctx.clearRect(0, 0, size, size);
    ctx.strokeStyle = rgb(PALETTE.foam);
    ctx.lineWidth = 3;
    for (let x = 0; x < size; x += 24) {
      ctx.beginPath();
      ctx.arc(x + 12, size / 2, 7, 0.2, Math.PI - 0.2);
      ctx.stroke();
    }
  });
}
```

- [ ] **Step 4: Прогнать тест**

Run: `npx vitest run tests/textures.test.ts`  
Expected: PASS.

- [ ] **Step 5: Применить фактуру к террейну**

В `src/game/scene/terrain.ts`:

```ts
import { detailTexture } from './textures';

const terrainMaterial = new MeshStandardMaterial({
  vertexColors: true,
  map: detailTexture(),
  roughness: 1,
  metalness: 0,
});
```

У текстуры выставить `repeat` побольше, например `detailTexture().repeat.set(90, 90)`, чтобы шум не растягивался. Сохранить текущие вершинные цвета — текстура должна быть почти белой и только добавлять зерно.

В `plaza()` заменить материалы:

```ts
import { cobbleTexture } from './textures';

const cobble = cobbleTexture();
cobble.repeat.set(10, 9);
const innerCobble = cobble.clone();
innerCobble.repeat.set(8, 7);
innerCobble.needsUpdate = true;
```

- `border` — цвет `PALETTE.stoneDark`;
- `stone` — `PALETTE.stone` + `map: cobble`;
- `inner` — `PALETTE.stone` + `map: innerCobble`.

- [ ] **Step 6: Применить фактуру к дорогам**

В `src/game/scene/roads.ts` заменить `MeshStandardMaterial` на:

```ts
import { dirtTexture } from './textures';

const map = dirtTexture();
map.repeat.set(1, 1);

new MeshStandardMaterial({
  color,
  map,
  roughness: 1,
  metalness: 0,
  polygonOffset: true,
  polygonOffsetFactor: -1,
  polygonOffsetUnits: -1,
})
```

В `ribbon()` UV уже есть (`travelled / 6`), поэтому текстура будет тянуться вдоль дороги. Для `road` и `lane` оставить серый цвет, для `dirt` — грунтовый.

- [ ] **Step 7: Проверить визуально**

Run: `npm run dev`  
Открыть игру, посмотреть на траву, дороги и площадь. Убедиться, что текстуры не «плывут» и не слишком контрастные.  
Run: `npm run build`  
Expected: успешная сборка.

- [ ] **Step 8: Коммит**

```bash
git add src/game/scene/textures.ts src/game/scene/terrain.ts src/game/scene/roads.ts tests/textures.test.ts
git commit -m "feat: add procedural ground textures"
```

---

### Task 4: Небо, облака, свет и вода

**Files:**
- Create: `src/game/scene/clouds.ts`
- Modify: `src/game/scene/sky.ts`
- Modify: `src/game/scene/lighting.ts`
- Modify: `src/game/scene/water.ts`
- Modify: `src/game/Game.ts`

**Interfaces:**
- Consumes: `PALETTE`, `toonMaterial`.
- Produces: `Clouds` с `group`, `setCount(n)`, `update(dt)`, `dispose()`; `Sky.setCloudCount(n)`, `Sky.update(t, scene, dt)`.

- [ ] **Step 1: Создать облака**

Создать `src/game/scene/clouds.ts`:

```ts
import {
  Group,
  Mesh,
  MeshToonMaterial,
  SphereGeometry,
} from 'three';
import { PALETTE } from './palette';
import { toonMaterial } from './materials';

interface Cloud {
  group: Group;
  speed: number;
  minX: number;
  maxX: number;
}

export class Clouds {
  readonly group = new Group();
  private readonly geometry = new SphereGeometry(1, 6, 5);
  private readonly material: MeshToonMaterial;
  private clouds: Cloud[] = [];

  constructor(count = 10) {
    this.group.name = 'clouds';
    this.material = toonMaterial(PALETTE.cloud);
    this.setCount(count);
  }

  setCount(count: number): void {
    for (const cloud of this.clouds) this.group.remove(cloud.group);
    this.clouds = [];
    for (let i = 0; i < count; i += 1) {
      const cloud = new Group();
      const puffs = 4 + Math.floor(Math.random() * 4);
      for (let p = 0; p < puffs; p += 1) {
        const puff = new Mesh(this.geometry, this.material);
        puff.position.set(
          (Math.random() - 0.5) * 9,
          (Math.random() - 0.5) * 1.6,
          (Math.random() - 0.5) * 5,
        );
        puff.scale.setScalar(1.8 + Math.random() * 2.4);
        puff.castShadow = false;
        puff.receiveShadow = false;
        cloud.add(puff);
      }
      cloud.position.set(
        -220 + Math.random() * 440,
        55 + Math.random() * 35,
        -220 + Math.random() * 440,
      );
      this.group.add(cloud);
      this.clouds.push({
        group: cloud,
        speed: 0.6 + Math.random() * 0.8,
        minX: -240,
        maxX: 240,
      });
    }
  }

  update(dt: number): void {
    for (const cloud of this.clouds) {
      cloud.group.position.x += cloud.speed * dt;
      if (cloud.group.position.x > cloud.maxX) {
        cloud.group.position.x = cloud.minX;
      }
    }
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
    this.group.clear();
  }
}
```

- [ ] **Step 2: Перекрасить небо и добавить луну**

В `src/game/scene/sky.ts`:

```ts
import { PALETTE } from './palette';
import { Clouds } from './clouds';
```

Заменить константы:

```ts
const NIGHT_TOP = new Color(PALETTE.nightTop);
const NIGHT_HORIZON = new Color(PALETTE.nightHorizon);
const DAY_TOP = new Color(PALETTE.skyTop);
const DAY_HORIZON = new Color(PALETTE.skyHorizon);
const SUNSET = new Color(PALETTE.coral);
```

Добавить поля:

```ts
private readonly clouds: Clouds;
private readonly moon: Mesh;
private readonly moonMaterial: MeshBasicMaterial;
```

В конструкторе после солнца:

```ts
this.moonMaterial = new MeshBasicMaterial({
  color: PALETTE.moon,
  transparent: true,
  opacity: 0,
  fog: false,
});
this.moon = new Mesh(new SphereGeometry(5.5, 16, 12), this.moonMaterial);
this.moon.frustumCulled = false;
scene.add(this.moon);
this.clouds = new Clouds(10);
scene.add(this.clouds.group);
```

Изменить сигнатуру:

```ts
update(t: number, scene: Scene, dt = 0): void {
```

В конце `update` использовать уже существующую переменную `direction` (она объявлена перед обновлением солнца):

```ts
this.moon.position.copy(direction).multiplyScalar(-320);
this.moon.position.y = Math.max(-40, this.moon.position.y);
this.moonMaterial.opacity = Math.max(0, 1 - day * 1.7) * 0.9;
this.clouds.update(dt);
```

Добавить метод:

```ts
setCloudCount(count: number): void {
  this.clouds.setCount(count);
}
```

В `dispose()` добавить `this.clouds.dispose();`, `this.moon.geometry.dispose();`, `this.moonMaterial.dispose();`.

- [ ] **Step 3: Обновить свет**

В `src/game/scene/lighting.ts`:

```ts
import { PALETTE } from './palette';

const WARM = new Color(PALETTE.mustard);
const NOON = new Color(PALETTE.sun);
const NIGHT = new Color(PALETTE.nightHorizon);
```

Заменить цвета hemisphere и ambient на более тёплые/бирюзовые из палитры. Добавить метод:

```ts
setShadowMapSize(size: number): void {
  this.sun.shadow.mapSize.set(size, size);
  if (this.sun.shadow.map) {
    this.sun.shadow.map.dispose();
    this.sun.shadow.map = null;
  }
}
```

- [ ] **Step 4: Сделать воду мультяшной**

По спеке вода остаётся на `MeshStandardMaterial` ради мягких бликов — меняем цвет, шероховатость и анимацию, а не шейдер:

```ts
import { PALETTE } from './palette';
import { foamTexture } from './textures';
```

Для реки:

```ts
const material = new MeshStandardMaterial({
  color: PALETTE.water,
  map: rippleTexture(2, 30),
  roughness: 0.38,
  metalness: 0.05,
  transparent: true,
  opacity: 0.86,
  depthWrite: false,
});
```

Для озера — `PALETTE.waterDeep`, `rippleTexture(5, 4)`, `roughness: 0.42`. В `update(dt)` двигать `map.offset.y` медленнее (0.015 в секунду) и `offset.x` на 0.004. Добавить пенную полосу: два узких `PlaneGeometry` вдоль кромки реки с `MeshBasicMaterial({ map: foamTexture(), transparent: true, opacity: 0.22, depthWrite: false })`; текстуре выставить `repeat.set(8, 1)`. Пена должна лежать чуть выше воды (`WATER_LEVEL + 0.015`), чтобы не мерцать.

- [ ] **Step 5: Передать `dt` в небо**

`updateSky(t, dt)` уже существует — достаточно поменять вызов внутри:

```ts
this.sky.update(t, this.scene, dt);
```

- [ ] **Step 6: Проверить**

Run: `npm run dev` — день, закат, ночь; облака двигаются, луна видна, вода блестит мягко.  
Run: `npm test` и `npm run build` — зелёные.

- [ ] **Step 7: Коммит**

```bash
git add src/game/scene/clouds.ts src/game/scene/sky.ts src/game/scene/lighting.ts src/game/scene/water.ts src/game/Game.ts
git commit -m "feat: cartoon sky, clouds and water"
```

---

### Task 5: Растительность, пропсы и площадь

**Files:**
- Create: `src/game/scene/grass.ts`
- Create: `src/game/scene/props.ts`
- Modify: `src/game/scene/nature.ts`
- Modify: `src/game/scene/village.ts`
- Modify: `src/game/worldTypes.ts`
- Modify: `src/game/Game.ts`

**Interfaces:**
- Consumes: `PALETTE`, `toonMaterial`, `RoundedBoxGeometry`.
- Produces: `GrassField` с `group`, `setDensity(ratio)`, `dispose()`; `createBarrel()`, `createCrate()`, `createBench()`, `createFlowerBed()`, `createMarketStall()`, `createCart()`, `createHaystack()`, `createPottedPlant()`, `createFence(length)`.

- [ ] **Step 1: Добавить траву**

Создать `src/game/scene/grass.ts`:

```ts
import {
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  Object3D,
} from 'three';
import { WORLD_BOUNDS } from '../../data/world';
import { terrainHeightAt } from '../world/heightfield';
import { PALETTE } from './palette';
import { toonMaterial } from './materials';
import { isOpenGround } from './nature';

const BASE_BLADES = 2200;
const MAX_BLADES = Math.floor(BASE_BLADES * 1.3);

function bladeGeometry(): BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];
  for (const angle of [0, Math.PI / 3, (Math.PI * 2) / 3]) {
    const bx = Math.cos(angle) * 0.12;
    const bz = Math.sin(angle) * 0.12;
    const base = positions.length / 3;
    positions.push(-bx, 0, -bz, bx, 0, bz, 0, 0.55, 0);
    indices.push(base, base + 1, base + 2);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export class GrassField {
  readonly group = new Group();
  private readonly mesh: InstancedMesh;
  private available = 0;

  constructor() {
    this.mesh = new InstancedMesh(
      bladeGeometry(),
      toonMaterial(PALETTE.grassLight, { side: DoubleSide }),
      MAX_BLADES,
    );
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = false;
    const dummy = new Object3D();
    let seed = 7;
    const random = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    let placed = 0;
    for (let attempt = 0; attempt < MAX_BLADES * 12 && placed < MAX_BLADES; attempt += 1) {
      const x = WORLD_BOUNDS.minX + 4 + random() * (WORLD_BOUNDS.maxX - WORLD_BOUNDS.minX - 8);
      const z = WORLD_BOUNDS.minZ + 4 + random() * (WORLD_BOUNDS.maxZ - WORLD_BOUNDS.minZ - 8);
      if (!isOpenGround(x, z, 0.4)) continue;
      const y = terrainHeightAt(x, z);
      dummy.position.set(x, y, z);
      dummy.rotation.y = random() * Math.PI * 2;
      dummy.scale.setScalar(0.8 + random() * 0.8);
      dummy.updateMatrix();
      this.mesh.setMatrixAt(placed, dummy.matrix);
      placed += 1;
    }
    this.available = placed;
    this.mesh.count = placed;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.group.add(this.mesh);
  }

  setDensity(ratio: number): void {
    this.mesh.count = Math.max(
      0,
      Math.min(this.available, Math.floor(BASE_BLADES * ratio)),
    );
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as { dispose: () => void }).dispose();
    this.group.clear();
  }
}
```

Размещение использует `isOpenGround()` из `nature.ts` — в Step 4 экспортировать её (`export function isOpenGround`). Трава не попадает на площадь, дороги, участки, воду и площадки. Первый вызов `setDensity` придёт из `applyQuality` в Task 6; сама трава создаётся уже с полным набором инстансов.

Кустарники: в `nature.ts` добавить `createBushes(rng)` — два `InstancedMesh` из `SphereGeometry` (нижний и верхний ярус), 70 кустов в открытых местах, цвета `PALETTE.grassDark`/`PALETTE.grass`; один draw call на ярус. Добавить группу в `createNature()`.

- [ ] **Step 2: Добавить пропсы**

Создать `src/game/scene/props.ts` с функциями:

```ts
import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  SphereGeometry,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { PALETTE } from './palette';
import { toonMaterial } from './materials';

function add(
  parent: Group,
  geometry: BoxGeometry | CylinderGeometry | SphereGeometry | RoundedBoxGeometry,
  color: number,
  x = 0,
  y = 0,
  z = 0,
): Mesh {
  const mesh = new Mesh(geometry, toonMaterial(color));
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

export function createBarrel(): Group {
  const group = new Group();
  add(group, new CylinderGeometry(0.38, 0.38, 0.9, 10), PALETTE.wood, 0, 0.45, 0);
  add(group, new CylinderGeometry(0.4, 0.4, 0.08, 10), PALETTE.woodDark, 0, 0.18, 0);
  add(group, new CylinderGeometry(0.4, 0.4, 0.08, 10), PALETTE.woodDark, 0, 0.72, 0);
  return group;
}

export function createCrate(): Group {
  const group = new Group();
  add(group, new RoundedBoxGeometry(0.8, 0.8, 0.8, 2, 0.06), PALETTE.wood, 0, 0.4, 0);
  add(group, new BoxGeometry(0.84, 0.08, 0.84), PALETTE.woodDark, 0, 0.4, 0);
  return group;
}

export function createBench(): Group {
  const group = new Group();
  add(group, new RoundedBoxGeometry(1.8, 0.12, 0.5, 2, 0.05), PALETTE.wood, 0, 0.55, 0);
  add(group, new RoundedBoxGeometry(1.8, 0.12, 0.4, 2, 0.05), PALETTE.wood, 0, 0.9, -0.2);
  for (const x of [-0.7, 0.7]) {
    add(group, new BoxGeometry(0.1, 0.55, 0.45), PALETTE.woodDark, x, 0.28, 0);
  }
  return group;
}

export function createFlowerBed(): Group {
  const group = new Group();
  add(group, new RoundedBoxGeometry(1.6, 0.3, 0.9, 2, 0.08), PALETTE.woodDark, 0, 0.15, 0);
  for (let i = 0; i < 7; i += 1) {
    const x = -0.6 + i * 0.2;
    add(group, new SphereGeometry(0.12, 6, 5), i % 2 ? PALETTE.coral : PALETTE.mustard, x, 0.4, 0);
  }
  return group;
}

export function createMarketStall(): Group {
  const group = new Group();
  add(group, new RoundedBoxGeometry(2.4, 0.8, 1.2, 2, 0.08), PALETTE.wood, 0, 0.4, 0);
  add(group, new BoxGeometry(2.6, 0.12, 1.4), PALETTE.teal, 0, 0.84, 0);
  for (const x of [-1, 1]) {
    add(group, new BoxGeometry(0.1, 1.8, 0.1), PALETTE.woodDark, x, 1.7, -0.5);
  }
  add(group, new BoxGeometry(2.6, 0.14, 1.4), PALETTE.coral, 0, 2.6, 0);
  return group;
}

export function createCart(): Group {
  const group = new Group();
  add(group, new RoundedBoxGeometry(1.8, 0.5, 1, 2, 0.06), PALETTE.wood, 0, 0.65, 0);
  for (const z of [-0.42, 0.42]) {
    const wheel = add(group, new CylinderGeometry(0.32, 0.32, 0.12, 10), PALETTE.woodDark, -0.5, 0.32, z);
    wheel.rotation.x = Math.PI / 2;
  }
  add(group, new BoxGeometry(0.1, 0.1, 1.2), PALETTE.woodDark, 0.9, 0.9, 0);
  return group;
}

export function createHaystack(): Group {
  const group = new Group();
  add(group, new SphereGeometry(0.8, 8, 6), PALETTE.mustard, 0, 0.7, 0).scale.set(1.2, 0.8, 1.1);
  return group;
}

export function createPottedPlant(): Group {
  const group = new Group();
  add(group, new CylinderGeometry(0.22, 0.16, 0.35, 8), PALETTE.coral, 0, 0.18, 0);
  add(group, new SphereGeometry(0.32, 7, 6), PALETTE.grassDark, 0, 0.55, 0);
  return group;
}

export function createFence(length = 4): Group {
  const group = new Group();
  for (let x = -length / 2; x <= length / 2; x += 0.8) {
    add(group, new BoxGeometry(0.08, 0.7, 0.08), PALETTE.woodDark, x, 0.35, 0);
  }
  add(group, new BoxGeometry(length, 0.08, 0.06), PALETTE.wood, 0, 0.5, 0);
  return group;
}
```

- [ ] **Step 3: Поставить пропсы в деревне**

В `src/game/scene/village.ts` импортировать пропсы и добавить их в группу деревни:

- у площади: 2 лавки (`createBench`) по бокам, 4 клумбы (`createFlowerBed`) по углам, телега (`createCart`) у южного входа, 2 бочки и 2 ящика у мастерской;
- у NPC-кафе: 3 столика (можно использовать `createMarketStall` уменьшенный), 2 горшка;
- у ратуши: доска объявлений (существующая) + 2 горшка;
- у причала: 2 ящика и бочка.

Позиции подобрать по координатам `SQUARE` (`x: 0, z: -60, width: 46, depth: 40`), не перекрывая проходы. Крупным пропсам (телега, прилавок) добавить `boxCollider` в массив `colliders`.

- [ ] **Step 4: Добавить плотность в nature**

В `src/game/worldTypes.ts`:

```ts
export interface WorldPart {
  group: Object3D;
  colliders: Collider[];
  update?: (dt: number) => void;
  setNight?: (night: number) => void;
  setDensity?: (ratio: number) => void;
}
```

В `createNature()` вернуть:

```ts
setDensity: (ratio: number) => {
  for (const mesh of group.children) {
    mesh.traverse((child) => {
      if (child instanceof InstancedMesh) {
        const base = child.userData.baseCount ?? child.count;
        child.userData.baseCount = base;
        child.count = Math.max(1, Math.floor(base * ratio));
      }
    });
  }
},
```

- [ ] **Step 5: Подключить траву в Game**

В `src/game/Game.ts`:

```ts
import { GrassField } from './scene/grass';

private readonly grass = new GrassField();
```

В конструкторе после `this.scene.add(this.nature.group);`:

```ts
this.scene.add(this.grass.group);
```

В `dispose()`:

```ts
this.grass.dispose();
```

- [ ] **Step 6: Проверить**

Run: `npm run dev` — трава, кусты, пропсы на площади; пройти по дорогам, убедиться, что пропсы не блокируют проход.  
Run: `npm test`, `npm run build` — зелёные.

- [ ] **Step 7: Коммит**

```bash
git add src/game/scene/grass.ts src/game/scene/props.ts src/game/scene/nature.ts src/game/scene/village.ts src/game/worldTypes.ts src/game/Game.ts
git commit -m "feat: add cartoon props and grass"
```

---

### Task 6: Bloom и применение пресетов качества

**Files:**
- Create: `src/game/scene/postprocessing.ts`
- Modify: `src/game/Game.ts`
- Create: `e2e/visual.spec.ts`

**Interfaces:**
- Consumes: `qualityPreset`, `QualityPreset`, `Settings.quality`, `Sky.setCloudCount`, `WorldPart.setDensity`, `GrassField.setDensity`, `Lighting.setShadowMapSize`.
- Produces: `createPostFX(renderer, scene, camera)`; `Game.applyQuality(level, force)`; атрибут `data-quality` на `<html>` для e2e.

- [ ] **Step 1: Написать e2e-тест**

Создать `e2e/visual.spec.ts`:

```ts
import { expect, test, type Page } from '@playwright/test';

async function start(page: Page) {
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
  await page.getByRole('button', { name: 'Новая игра' }).click();
  await page.getByLabel('Имя персонажа').fill('Тестер');
  await page.getByRole('button', { name: 'Приехать в деревню' }).click();
  await expect(page.locator('.game-canvas-element')).toBeVisible();
}

test('мультяшный рендер запускается без ошибок', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });

  await start(page);
  await page.waitForTimeout(1200);
  await page.screenshot({ path: 'test-results/visual-day.png' });

  await page.evaluate(() => {
    window.__VALLEY_GAME__?.getState().updateSettings({ quality: 'low' });
  });
  await expect(page.locator('html')).toHaveAttribute('data-quality', 'low');
  await page.waitForTimeout(600);
  await page.screenshot({ path: 'test-results/visual-low.png' });

  expect(errors).toEqual([]);
});
```

- [ ] **Step 2: Убедиться, что тест падает**

Run: `npx playwright test e2e/visual.spec.ts`  
Expected: FAIL — `<html>` ещё не получает `data-quality="low"`. Добавить объявление:

```ts
declare global {
  interface Window {
    __VALLEY_GAME__?: {
      getState: () => {
        updateSettings: (patch: { quality?: 'low' | 'medium' | 'high' }) => void;
      };
    };
  }
}
```

- [ ] **Step 3: Создать постобработку**

Создать `src/game/scene/postprocessing.ts`:

```ts
import { Vector2, type PerspectiveCamera, type Scene, type WebGLRenderer } from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

export interface PostFX {
  render: () => void;
  setSize: (width: number, height: number) => void;
  setPixelRatio: (ratio: number) => void;
  dispose: () => void;
}

export function createPostFX(
  renderer: WebGLRenderer,
  scene: Scene,
  camera: PerspectiveCamera,
): PostFX {
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));

  // UnrealBloomPass сам держит буферы половинного разрешения.
  const bloom = new UnrealBloomPass(
    new Vector2(256, 256),
    0.26,
    0.35,
    0.82,
  );
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  return {
    render: () => composer.render(),
    setSize: (width, height) => composer.setSize(width, height),
    setPixelRatio: (ratio) => composer.setPixelRatio(ratio),
    dispose: () => composer.dispose(),
  };
}
```

- [ ] **Step 4: Подключить в Game**

В `src/game/Game.ts`:

```ts
import { Fog } from 'three';
import type { QualityLevel } from '../data/types';
import { qualityPreset } from './scene/quality';
import { createPostFX, type PostFX } from './scene/postprocessing';
```

Поля:

```ts
private postfx: PostFX | null = null;
private lastQuality: QualityLevel = 'medium';
```

В конце конструктора, перед `this.clock.start();` (когда уже созданы `lighting`, `nature` и `grass`):

```ts
this.applyQuality(state.settings.quality, true);
```

Метод:

```ts
private applyQuality(level: QualityLevel, force = false): void {
  if (!force && level === this.lastQuality) return;
  this.lastQuality = level;
  const preset = qualityPreset(level);
  const width = Math.max(1, this.container.clientWidth);
  const height = Math.max(1, this.container.clientHeight);

  this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, preset.pixelRatio));
  this.renderer.shadowMap.enabled = preset.shadows;
  this.lighting.setShadowMapSize(preset.shadowMapSize);
  this.nature.setDensity?.(preset.vegetation);
  this.grass.setDensity(preset.vegetation);
  this.sky.setCloudCount(preset.cloudCount);

  const fog = this.scene.fog;
  if (fog instanceof Fog) {
    fog.near = preset.fogNear;
    fog.far = preset.fogFar;
  }

  this.postfx?.dispose();
  this.postfx = preset.bloom
    ? createPostFX(this.renderer, this.scene, this.camera)
    : null;
  if (this.postfx) {
    this.postfx.setPixelRatio(this.renderer.getPixelRatio());
  }
  this.renderer.setSize(width, height);
  this.onResize();
  document.documentElement.dataset.quality = level;
}
```

В `update()` после `const after = useGame.getState();`:

```ts
this.applyQuality(after.settings.quality);
```

В `loop()`:

```ts
if (this.postfx) this.postfx.render();
else this.renderer.render(this.scene, this.camera);
```

В `onResize()`:

```ts
this.postfx?.setSize(width, height);
```

В `dispose()`:

```ts
this.postfx?.dispose();
this.postfx = null;
```

- [ ] **Step 5: Прогнать e2e**

Run: `npx playwright test e2e/visual.spec.ts`  
Expected: PASS, скриншоты `test-results/visual-day.png` и `test-results/visual-low.png`.  
Проверить, что на Low нет bloom и теней, игра не падает.

- [ ] **Step 6: Прогнать все тесты**

Run: `npm test`, `npm run build`, `npm run test:e2e`  
Expected: всё зелёное.

- [ ] **Step 7: Коммит**

```bash
git add src/game/scene/postprocessing.ts src/game/Game.ts e2e/visual.spec.ts
git commit -m "feat: add bloom and quality presets wiring"
```

---

### Task 7: Деревенские здания

**Files:**
- Modify: `src/game/scene/village.ts`

**Interfaces:**
- Consumes: `PALETTE`, `toonMaterial`, `RoundedBoxGeometry`, textures.
- Produces: без новых экспортов; габариты и коллайдеры не меняются.

- [ ] **Step 1: Перевести хелперы на toon-материалы**

В `village.ts` заменить `material()` на `toonMaterial()` из `materials.ts`. Все оконные стёкла оставить с `userData.windowLit = true`.

- [ ] **Step 2: Ратуша**

- Стены — `PALETTE.wallWhite`, углы скруглить `RoundedBoxGeometry`.
- Цоколь — `PALETTE.stone`, крыша — `PALETTE.roof` с `roofTexture()`.
- Колонны — `PALETTE.wall`, капители — `PALETTE.mustard`.
- Часы — белый циферблат, тёмные стрелки, золотая окантовка.
- Флаг — `PALETTE.teal` с древком `PALETTE.woodDark`.
- Добавить 2 цветочных ящика под окнами и 2 фонаря у входа (модели фонарей уже есть в `lamps.ts`; новые источники света не добавлять).

- [ ] **Step 3: Мастерская**

- Стены — `PALETTE.wood`, крыша — `PALETTE.roofDark`.
- Добавить покатую крышу, трубу с дымом (2–3 полупрозрачных сферы, медленно поднимаются), верстак у входа, ящики и бочки.
- Дверь — `PALETTE.woodDark`, ручка — `PALETTE.mustard`.

- [ ] **Step 4: NPC-кафе и отель**

- Кафе: кремовые стены, коралловый навес в полоску, столики и зонты, вывеска «КАФЕ», окна с тёплым emissive.
- Отель: `PALETTE.wall`, синяя крыша `PALETTE.waterDeep`, балконы с перилами, чемоданы у входа, фонарь.
- Клиника: белые стены, бирюзовый крест, аккуратные окна, клумба.

- [ ] **Step 5: Площадь**

- Плоскость площади заменить на мостовую: `cobbleTexture()` с `repeat.set(10, 9)`, цвет `PALETTE.stone`.
- По краям — бордюр из `PALETTE.stoneDark`, 4 клумбы, 2 лавки, телега, 2 бочки, 2 ящика.
- Колодец перекрасить в `PALETTE.wood`/`PALETTE.stone`, добавить ведро и верёвку.

- [ ] **Step 6: Проверить коллайдеры и взаимодействия**

Run: `npm run dev` — подойти к ратуше, мастерской, кафе, отелю, клинике; проверить, что `E` открывает панели, персонаж не проходит сквозь стены.  
Run: `npm run test:e2e` — smoke-тесты взаимодействий зелёные.

- [ ] **Step 7: Коммит**

```bash
git add src/game/scene/village.ts
git commit -m "feat: cartoon village buildings and square"
```

---

### Task 8: Бизнес-здания игрока

**Files:**
- Modify: `src/game/scene/buildings.ts`

**Interfaces:**
- Consumes: `PALETTE`, `toonMaterial`, `RoundedBoxGeometry`, `woodTexture()`, `roofTexture()`.
- Produces: без новых экспортов; размеры моделей и коллайдеры сохраняются.

- [ ] **Step 1: Кофейня**

- Стены — `PALETTE.wall`, крыша — `PALETTE.roof` с черепичной текстурой.
- Навес в кораллово-кремовую полоску, вывеска «КОФЕЙНЯ», 2 столика под зонтами, горшки с цветами.
- Окна — тёплый emissive при `business.open`, рамки — `PALETTE.woodDark`.

- [ ] **Step 2: Магазин**

- Стены — `PALETTE.wallWhite`, крыша — `PALETTE.teal`.
- Витрина с крупными окнами, ящики и бочки у входа, вывеска «МАГАЗИН», корзины с товаром.
- Полосатый навес `PALETTE.mustard`/`PALETTE.wallWhite`.

- [ ] **Step 3: Отель**

- Стены — `PALETTE.wall`, крыша — `PALETTE.waterDeep`.
- Балконы с перилами, чемоданы, коврик, фонарь у входа, вывеска «ОТЕЛЬ».
- Окна светятся только при `business.open`.

- [ ] **Step 4: Общие детали**

- Добавить трубы с дымом, цветочные ящики, ступени, козырьки.
- Все материалы — toon; стекло — `flatStandard`/emissive.
- Проверить, что `conditionTint` продолжает работать: при износе цвет уходит в серый, но остаётся читаемым.
- Пустые участки не должны выглядеть «дырами»: pad получает `grassTexture()`, по задней кромке — низкая изгородь, у передних углов — 2 куста. Всё инстансится на общий `InstancedMesh` (1–2 draw calls); коллайдеры не добавляются, чтобы не мешать стройке.

- [ ] **Step 5: Проверить**

Run: `npm run dev` — построить кофейню, магазин и отель на участках; проверить ночное свечение окон при открытом бизнесе и отсутствие свечения при закрытом.  
Run: `npm test`, `npm run build`.

- [ ] **Step 6: Коммит**

```bash
git add src/game/scene/buildings.ts
git commit -m "feat: cartoon player business buildings"
```

---

### Task 9: Мультяшный персонаж

**Files:**
- Modify: `src/game/player/CharacterRig.ts`

**Interfaces:**
- Consumes: `PALETTE`, `toonMaterial`, `RoundedBoxGeometry`.
- Produces: без изменения публичных методов (`update`, `setLie`, `setHoldTorch`, `torchAnchor`, `dispose`).

- [ ] **Step 1: Пропорции**

- Голова: сфера радиуса `0.28`, центр `y = 1.78`, слегка сплюснута по Z.
- Торс: `RoundedBoxGeometry(0.62, 0.72, 0.36, 3, 0.14)`, центр `y = 1.18`.
- Руки и ноги: скруглённые боксы/цилиндры, кисти — сферы `0.1`, ступни — скруглённые боксы.
- Общая высота остаётся ~1.95, чтобы камера и взаимодействия не менялись.

- [ ] **Step 2: Лицо и одежда**

- Глаза: сферы `0.035`, зрачки — тёмные, добавить белые блики.
- Брови — короткие боксы, рот — тонкая полоска.
- Волосы: шапка из сферы + чёлка; у женского персонажа — хвост/каре.
- Одежда: воротник, ремень `PALETTE.woodDark`, ботинки `PALETTE.woodDark`.
- Цвета брать из палитры: бирюзовая/коралловая рубашка, тёмные брюки.

- [ ] **Step 3: Сохранить риг и факел**

- Не менять позиции `armRight`, `armLeft`, `torchAnchor`.
- Проверить `setHoldTorch`: рука с факелом поднимается, левая рука и ноги продолжают анимацию.
- Проверить сон (`setLie`) и смерть.

- [ ] **Step 4: Проверить**

Run: `npm run dev` — мужской и женский персонаж, ходьба, бег, прыжок, сон, факел ночью.  
Run: `npm run test:e2e` — сценарий факела зелёный.

- [ ] **Step 5: Коммит**

```bash
git add src/game/player/CharacterRig.ts
git commit -m "feat: cartoon character rig"
```

---

### Task 10: Мультяшный UI

**Files:**
- Modify: `src/styles.css`
- Modify: `src/ui/SettingsPanel.tsx` (только если нужен класс `setting-select`)

**Interfaces:**
- Consumes: существующие классы `.hud`, `.overlay-panel`, `.button`, `.quest-card`, `.minimap-card`, `.setting-row`.
- Produces: визуальные токены; разметка компонентов не меняется.

- [ ] **Step 1: Обновить токены**

В начале `styles.css` заменить значения:

```css
:root {
  --radius: 20px;
  --radius-sm: 12px;
  --line: rgba(255, 236, 196, 0.22);
  --line-strong: rgba(255, 236, 196, 0.42);
  --shadow: 0 20px 48px rgba(8, 18, 12, 0.5);
  --gold: #f2c46d;
  --gold-strong: #ffd98a;
  --terracotta: #e2674a;
  --good: #8fd36a;
}
```

- [ ] **Step 2: Панели и кнопки**

Добавить в конец файла секцию:

```css
/* Мультяшный скин */
.overlay-panel,
.quest-card,
.minimap-card,
.hud-player,
.hud-date,
.stat-card {
  border-width: 2px;
  border-color: var(--line-strong);
  box-shadow: var(--shadow);
}

.button {
  border-width: 2px;
  border-radius: 14px;
  font-weight: 700;
  transition: transform 0.12s ease, box-shadow 0.12s ease;
}

.button:hover:not(:disabled) {
  transform: translateY(-1px);
  box-shadow: 0 10px 24px rgba(0, 0, 0, 0.28);
}

.button:active:not(:disabled) {
  transform: translateY(1px);
}

.setting-select {
  min-width: 140px;
  padding: 8px 12px;
  border-radius: 12px;
  border: 2px solid var(--line-strong);
  background: var(--panel-2);
  color: var(--cream);
  font: inherit;
}
```

- [ ] **Step 3: Читаемость**

- Проверить HUD на 1280×720 и 1920×1080.
- Убедиться, что кремовый текст на тёмно-зелёном фоне не стал менее контрастным.
- Не добавлять анимации, влияющие на layout.

- [ ] **Step 4: Проверить**

Run: `npm run dev` — меню, HUD, карта, журнал, настройки, сводка месяца, экран смерти.  
Run: `npm run test:e2e` — все сценарии зелёные.

- [ ] **Step 5: Коммит**

```bash
git add src/styles.css src/ui/SettingsPanel.tsx
git commit -m "feat: cartoon UI skin"
```

---

### Task 11: Финальная проверка, FPS и скриншоты

**Files:**
- Modify: `scripts/capture-screenshots.mjs`
- Modify: `docs/GDD.md`
- Modify: `docs/DECISIONS.md`
- Modify: `README.md`
- Create/Update: `docs/screenshots/*.png`

**Interfaces:**
- Consumes: всё предыдущее.
- Produces: обновлённые скриншоты, зафиксированные решения, отчёт о FPS.

- [ ] **Step 1: Замерить FPS**

Запустить `npm run dev`, открыть игру в Chrome, включить Medium, встать в центре площади. Замерить 60 секунд днём и 60 секунд ночью через DevTools Performance или временный счётчик `requestAnimationFrame`. Записать:

```text
День, 1920×1080, Medium: __ FPS
Ночь, 1920×1080, Medium: __ FPS
Low: __ FPS
```

Если средний FPS ниже 55 — снизить плотность травы, количество облаков или разрешение bloom, затем повторить замер.

- [ ] **Step 2: Обновить скриншоты**

В `scripts/capture-screenshots.mjs` добавить кадры:

- `13-cartoon-square.png` — площадь днём;
- `14-cartoon-street.png` — улица с домами;
- `15-cartoon-night.png` — ночь с фонарями и окнами;
- `16-cartoon-character.png` — персонаж крупным планом.

Запустить `npm run screenshots`; проверить, что все 16 изображений обновились и нет чёрных/пустых кадров.

- [ ] **Step 3: Обновить документацию**

В `docs/GDD.md` добавить раздел «Визуальный стиль»: toon-шейдинг, палитра, процедурные текстуры, пресеты качества.

В `docs/DECISIONS.md` добавить строки:

```md
| Визуальный стиль | Мультяшный toon-шейдинг на процедурной геометрии, без внешних ассетов |
| Качество графики | Пресеты low/medium/high, по умолчанию medium |
| Текстуры | Процедурные CanvasTexture, без внешних файлов |
```

В `README.md` обновить раздел «Что уже есть» и добавить свежий скриншот.

- [ ] **Step 4: Финальный прогон**

Run: `npm test`  
Expected: все unit-тесты зелёные.  
Run: `npm run build`  
Expected: успешная сборка, размер `dist` ≤ 20 МБ.  
Run: `npm run test:e2e`  
Expected: все e2e зелёные, включая `visual.spec.ts`.

- [ ] **Step 5: Коммит и пуш**

```bash
git add scripts/capture-screenshots.mjs docs/GDD.md docs/DECISIONS.md README.md docs/screenshots
git commit -m "docs: cartoon visuals, screenshots and performance notes"
git push -u origin feat/cartoon-visual
```

- [ ] **Step 6: Отчёт пользователю**

Прислать: 4 новых скриншота, числа FPS, список изменений, ссылку на ветку. После утверждения — merge в `main` и пуш.
