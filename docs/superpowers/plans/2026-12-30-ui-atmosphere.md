# Интерфейс и атмосфера 1.0 — план реализации

> **Для агентов-исполнителей:** ОБЯЗАТЕЛЬНЫЙ ПОД-СКИЛЛ: используйте `superpowers:subagent-driven-development` (рекомендуется) или `superpowers:executing-plans`, чтобы выполнять план задача за задачей. Шаги размечены чекбоксами (`- [ ]`).

**Цель:** выпустить версию 1.0.0 «Долина Магнатов»: живое 3D-меню с пролётом по долине, понятную панель управления бизнесом с честным прогнозом прибыли и переписанные тексты бизнеса/услуг/стройки, а также атмосферные сценки еды и ночёвки с облётом камеры, пропуском и тумблером в настройках.

**Архитектура:** три независимые части в одном релизе. (1) Чистая математика прогноза в `economy.ts` и копирайт-хелперы в `ui/businessCopy.ts`, поверх — новый `BusinessPanel` и обновлённые панели услуг/стройки. (2) Эфемерное состояние `cutscene` в zustand-сторе + `CutsceneDirector` в `Game`, который управляет камерой, позами `CharacterRig`, процедурным реквизитом и подземной диорамой спальни; UI-слой — `CutsceneOverlay`. (3) `flyover.ts` с замкнутым маршрутом и временем суток, `MenuScene` (отдельный рендерер из тех же билдеров мира) и переверстанный `MainMenu` с минималистичным UI поверх.

**Стек:** TypeScript 5.7, React 18, zustand 5, three.js 0.180, Vite 6, Vitest 2, Playwright 1.65 (Chrome), Yandex Games SDK (адаптер `src/platform`).

## Глобальные ограничения

- Экономика, квесты, цены, формулы, состав участков и бизнесов, управление и формат сохранений не меняются; в снапшот партии новые поля (`cutscene`, настройка `cutscenes`) не попадают.
- Новых внешних ассетов, картинок и сетевых запросов нет: весь реквизит, диорама и иконки — процедурные/CSS/SVG в toon-палитре (`PALETTE`, `styles.css`).
- Скилл `brag`, Remotion, Hyperframes и генерация растровых иллюстраций не используются.
- Бюджеты `npm run check:perf` (1920×1080, Medium): FPS ≥ 45, p95 ≤ 34 мс, draw calls ≤ 360, треугольники ≤ 500k. `MenuScene` живёт только на экране меню и в замер игры не входит.
- `npx tsc --noEmit` — чисто; `npm test` — все зелёные; `npx playwright test` — все зелёные (существующие 23 теста обновляются только там, где клики теперь запускают сценку); `npm run build` и `npm run release:yandex` (архив ≤ 20 МБ) успешны.
- Версия в `package.json`, `MainMenu` и README — `1.0.0`.
- Коммиты небольшие, по задаче, сообщения в стиле репозитория (`feat:`, `test:`, `docs:`).
- Отладочные хуки (`__VALLEY_SCENE__`, `__VALLEY_MENU__`) регистрируются только при `import.meta.env.DEV`, как существующий `__VALLEY_SCENE__`; e2e и скрипты скриншотов работают через dev-сервер Vite.
- Тексты и подписи — на русском, в едином тоне; точные строки из задач использовать дословно (на них опираются тесты).

## Карта файлов

| Файл | Ответственность | Задача |
| --- | --- | --- |
| `src/systems/economy.ts` | `forecastBusiness`, `projectBusinessAtFullLoad` | 1 |
| `tests/forecast.test.ts` | тесты прогноза и окупаемости | 1 |
| `src/ui/businessCopy.ts` | чистые тексты/статусы/причины/цены для панелей | 2 |
| `src/ui/synergyText.ts` | новые тексты бонуса от партнёра | 2 |
| `tests/businessCopy.test.ts`, `tests/synergy.test.ts` | тесты копирайта | 2 |
| `src/store/gameStore.ts` | уведомления бизнеса; позже — `cutscene`, `finishCutscene`, настройка | 3, 6–8 |
| `src/ui/BusinessPanel.tsx` | двухколоночная панель с прогнозом | 4 |
| `src/ui/PlotPanel.tsx`, `BuildPanel.tsx`, `CafePanel.tsx`, `HotelPanel.tsx`, `WorkshopPanel.tsx` | тексты и подача | 3, 5 |
| `src/styles.css` | стили новых панелей, меню, сценок | 4, 5, 12, 16 |
| `src/data/types.ts` | `Settings.cutscenes`, типы `CutsceneState` | 6, 7 |
| `src/ui/SettingsPanel.tsx` | тумблер «Сценки еды и сна» | 6 |
| `src/data/cutscenes.ts` | тайминги, `cutsceneCopy`, `cutsceneDuration` | 7 |
| `src/game/player/CharacterRig.ts` | `setStagePose`, `handAnchor`, позы | 9 |
| `src/game/cinematics/staging.ts`, `props.ts` | площадки и процедурный реквизит | 10 |
| `src/game/cinematics/sleepStage.ts`, `src/game/scene/lighting.ts` | диорама спальни и приглушение света | 11 |
| `src/game/cinematics/CutsceneDirector.ts` | таймлайны и управление камерой/позами | 12 |
| `src/ui/CutsceneOverlay.tsx`, `GameView.tsx`, `App.tsx`, `Game.ts` | интеграция сценок | 12 |
| `e2e/smoke.spec.ts`, `e2e/ui-atmosphere.spec.ts` | e2e сценок и меню | 13, 17 |
| `src/game/menu/flyover.ts`, `tests/flyover.test.ts` | маршрут и время суток | 14 |
| `src/game/menu/MenuScene.ts`, `src/ui/MenuBackdrop.tsx` | 3D-сцена меню и монтирование | 15 |
| `src/ui/MainMenu.tsx` | минималистичный UI меню | 16 |
| `scripts/capture-screenshots.mjs` | новые скриншоты и ожидания | 17 |
| `package.json`, `README.md`, `docs/GDD.md`, `docs/DECISIONS.md` | релиз 1.0.0 | 18 |

---

# Часть I. Бизнес, тексты, услуги

### Task 1: Прогноз прибыли и окупаемость (`forecastBusiness`, `projectBusinessAtFullLoad`)

**Файлы:**
- Изменить: `src/systems/economy.ts` (добавить две экспортные функции после `businessMonthlyResult`, строка ~156)
- Создать: `tests/forecast.test.ts`

**Интерфейсы:**
- Использует: `activeBusinessTypes(plots, ownerId)`, `synergyForBusiness(type, activeTypes)`, `businessMonthlyResult(plotDef, business, villageScore, synergyMultiplier)` из `src/systems/economy.ts`; `makeBusiness`, `makeOwnedPlot`, `makeTestPlayer`, `makeFreePlot` из `tests/fixtures.ts`.
- Даёт: `forecastBusiness(plotDef, business, plots, villageScore, ownerId, override?) → BusinessMonthlyResult | null`; `projectBusinessAtFullLoad(plotDef, type, villageScore, activeTypes, setupCost) → BuildProjection`.

- [x] **Step 1: Написать падающий тест** `tests/forecast.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { BUSINESS_DEFS } from '../src/data/balance';
import { PLOT_BY_ID } from '../src/data/plots';
import type { BusinessType, PlotState } from '../src/data/types';
import {
  endMonth,
  forecastBusiness,
  projectBusinessAtFullLoad,
} from '../src/systems/economy';
import {
  makeBusiness,
  makeFreePlot,
  makeOwnedPlot,
  makeTestPlayer,
} from './fixtures';

const P0 = PLOT_BY_ID.p0;

function plotsWith(
  business = makeBusiness('cafe'),
  extra: Record<string, PlotState> = {},
): Record<string, PlotState> {
  return { p0: makeOwnedPlot('p0', business), ...extra };
}

function monthLine(plots: Record<string, PlotState>, villageScore = 0, index = 0) {
  const result = endMonth({
    cycle: 1,
    player: makeTestPlayer({ cash: 5000 }),
    plots,
    villageScore,
    slept: false,
  });
  return result.summary.lines[index];
}

describe('forecastBusiness', () => {
  it('совпадает с итогом месяца для открытого бизнеса', () => {
    const plots = plotsWith();
    const forecast = forecastBusiness(P0, plots.p0.business!, plots, 0, 'player')!;
    const line = monthLine(plots);
    expect(forecast.revenue).toBe(line.revenue);
    expect(forecast.expenses).toBe(line.expenses);
    expect(forecast.net).toBe(line.net);
    expect(forecast.synergyApplied).toBe(false);
  });

  it('учитывает бонус от партнёра и не считает чужие заведения', () => {
    const business = makeBusiness('cafe');
    const withBakery = plotsWith(business, {
      p1: makeOwnedPlot('p1', makeBusiness('bakery')),
      p2: makeFreePlot('p2'),
    });
    const alone = plotsWith(business, {
      p1: makeOwnedPlot('p1', makeBusiness('bakery', { open: false })),
    });
    const forecast = forecastBusiness(P0, business, withBakery, 0, 'player')!;
    const solo = forecastBusiness(P0, business, alone, 0, 'player')!;
    expect(forecast.revenue).toBeGreaterThan(solo.revenue);
    expect(forecast.synergyApplied).toBe(true);
    expect(forecast.net).toBe(monthLine(withBakery, 0, 0).net);
    // Закрытая пекарня бонуса не даёт.
    expect(forecastBusiness(P0, business, alone, 0, 'player')!.synergyApplied).toBe(false);
  });

  it('для закрытого бизнеса показывает только налог на имущество', () => {
    const business = makeBusiness('cafe', { open: false });
    const forecast = forecastBusiness(P0, business, plotsWith(business), 0, 'player')!;
    expect(forecast.revenue).toBe(0);
    expect(forecast.net).toBe(-forecast.propertyTax);
    expect(forecast.net).toBe(monthLine(plotsWith(business)).net);
  });

  it('возвращает null для строящегося объекта', () => {
    const business = makeBusiness('cafe', { constructionEndsCycle: 1 });
    expect(
      forecastBusiness(P0, business, plotsWith(business), 0, 'player'),
    ).toBeNull();
  });

  it('override показывает эффект улучшения, ремонта, сотрудника, цены и подработки', () => {
    const business = makeBusiness('cafe', {
      condition: 60,
      employee: false,
      pendingRevenue: 30,
    });
    const plots = plotsWith(business);
    const base = forecastBusiness(P0, business, plots, 0, 'player')!;
    const upgraded = forecastBusiness(P0, business, plots, 0, 'player', { level: 2 })!;
    const repaired = forecastBusiness(P0, business, plots, 0, 'player', { condition: 100 })!;
    const hired = forecastBusiness(P0, business, plots, 0, 'player', { employee: true })!;
    const low = forecastBusiness(P0, business, plots, 0, 'player', { priceLevel: 'low' })!;
    const high = forecastBusiness(P0, business, plots, 0, 'player', { priceLevel: 'high' })!;
    const shifted = forecastBusiness(P0, business, plots, 0, 'player', { shiftBonus: true })!;
    expect(upgraded.net).toBeGreaterThan(base.net);
    expect(repaired.net).toBeGreaterThan(base.net);
    expect(hired.net).toBeGreaterThan(base.net);
    expect(high.revenue).toBeGreaterThan(low.revenue);
    expect(shifted.net).toBeGreaterThan(base.net);
    // pendingRevenue сохраняется при override.
    expect(upgraded.revenue).toBeGreaterThanOrEqual(30);
    // Исходный объект не мутируется.
    expect(business.level).toBe(1);
    expect(business.employee).toBe(false);
  });
});

describe('projectBusinessAtFullLoad', () => {
  it('считает прибыль при полной загрузке и срок окупаемости', () => {
    const type: BusinessType = 'cafe';
    const setupCost = BUSINESS_DEFS.cafe.buildCost + 150;
    const projection = projectBusinessAtFullLoad(
      P0,
      type,
      0,
      new Set<BusinessType>(),
      setupCost,
    );
    const expected = forecastBusiness(
      P0,
      makeBusiness(type, { condition: 100, employee: true, priceLevel: 'normal' }),
      {},
      0,
      'player',
      { pendingRevenue: 0 },
    )!;
    expect(projection.net).toBe(expected.net);
    expect(projection.paybackMonths).toBe(Math.ceil(setupCost / expected.net));
  });

  it('учитывает уже открытые заведения-партнёры', () => {
    const solo = projectBusinessAtFullLoad(
      P0,
      'cafe',
      0,
      new Set<BusinessType>(),
      2000,
    );
    const withBakery = projectBusinessAtFullLoad(
      P0,
      'cafe',
      0,
      new Set<BusinessType>(['bakery']),
      2000,
    );
    expect(withBakery.net).toBeGreaterThan(solo.net);
    expect(withBakery.paybackMonths!).toBeLessThanOrEqual(solo.paybackMonths!);
  });

  it('не показывает срок окупаемости при нулевой или отрицательной прибыли', () => {
    const projection = projectBusinessAtFullLoad(
      P0,
      'hotel',
      0,
      new Set<BusinessType>(),
      5000,
    );
    if (projection.net <= 0) {
      expect(projection.paybackMonths).toBeNull();
    } else {
      expect(projection.paybackMonths).toBe(Math.ceil(5000 / projection.net));
    }
    const impossible = projectBusinessAtFullLoad(
      P0,
      'cafe',
      0,
      new Set<BusinessType>(),
      0,
    );
    expect(impossible.paybackMonths).toBeNull();
  });
});
```

- [x] **Step 2: Запустить тест и убедиться, что он падает**

Run: `npx vitest run tests/forecast.test.ts`
Expected: FAIL — `forecastBusiness is not a function` / `projectBusinessAtFullLoad is not a function`.

- [x] **Step 3: Реализовать функции в `src/systems/economy.ts`** (вставить после `businessMonthlyResult`):

```ts
/**
 * Прогноз прибыли бизнеса на конец месяца по текущим настройкам.
 * Повторяет цепочку endMonth: activeBusinessTypes → synergyForBusiness →
 * businessMonthlyResult. override позволяет оценить эффект действия
 * (улучшение, ремонт, сотрудник, цена, открытие, подработка).
 * Для строящегося объекта возвращает null: в этом месяце дохода нет.
 */
export function forecastBusiness(
  plotDef: PlotDef,
  business: BusinessState,
  plots: Record<string, PlotState>,
  villageScore: number,
  ownerId: string,
  override?: Partial<BusinessState>,
): BusinessMonthlyResult | null {
  const current = override ? { ...business, ...override } : business;
  if (current.constructionEndsCycle !== null) return null;
  const activeTypes = activeBusinessTypes(plots, ownerId);
  const synergy = synergyForBusiness(current.type, activeTypes);
  return businessMonthlyResult(
    plotDef,
    current,
    villageScore,
    synergy.multiplier,
  );
}

export interface BuildProjection {
  revenue: number;
  expenses: number;
  net: number;
  paybackMonths: number | null;
}

/**
 * Оценка «при полной загрузке» для карточки стройки: уровень 1, состояние
 * 100%, обычная цена, сотрудник. setupCost — стройка + лицензия.
 */
export function projectBusinessAtFullLoad(
  plotDef: PlotDef,
  type: BusinessType,
  villageScore: number,
  activeTypes: ReadonlySet<BusinessType>,
  setupCost: number,
): BuildProjection {
  const template: BusinessState = {
    type,
    level: 1,
    condition: 100,
    employee: true,
    priceLevel: 'normal',
    open: true,
    constructionEndsCycle: null,
    revenueLastCycle: 0,
    expensesLastCycle: 0,
    pendingRevenue: 0,
    priceChangedCycle: null,
    shiftBonus: false,
  };
  const synergy = synergyForBusiness(type, activeTypes);
  const result = businessMonthlyResult(
    plotDef,
    template,
    villageScore,
    synergy.multiplier,
  );
  return {
    revenue: result.revenue,
    expenses: result.expenses,
    net: result.net,
    paybackMonths:
      setupCost > 0 && result.net > 0
        ? Math.ceil(setupCost / result.net)
        : null,
  };
}
```

- [x] **Step 4: Запустить тест и убедиться, что он проходит**

Run: `npx vitest run tests/forecast.test.ts`
Expected: PASS (8 тестов).

- [x] **Step 5: Коммит**

```bash
git add src/systems/economy.ts tests/forecast.test.ts
git commit -m "feat: add business forecast helpers"
```

---

### Task 2: Копирайт-хелперы бизнеса и новый `synergyText`

**Файлы:**
- Создать: `src/ui/businessCopy.ts`
- Изменить: `src/ui/synergyText.ts` (полная замена файла)
- Создать: `tests/businessCopy.test.ts`
- Изменить: `tests/synergy.test.ts` (ожидания новых строк)

**Интерфейсы:**
- Использует: `NEED_RATES` из `src/data/balance`, `formatMoney` из `src/utils/format`, типы `BusinessState`, `BusinessType`, `PriceLevel`.
- Даёт: `businessStatus`, `businessStatusLabel`, `businessStatusHeading`, `businessStatusPhrase`, `conditionInfo`, `conditionSummary`, `PRICE_OPTIONS`, `priceOption`, `lastMonthSummary`, `lowNeedsWarning`, `BUILD_LEAD`; `synergyCopy(type, activeTypes)` с прежней сигнатурой `SynergyCopy | null`.

- [x] **Step 1: Написать падающие тесты** `tests/businessCopy.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import {
  BUILD_LEAD,
  PRICE_OPTIONS,
  businessStatus,
  businessStatusHeading,
  businessStatusLabel,
  businessStatusPhrase,
  conditionInfo,
  conditionSummary,
  lastMonthSummary,
  lowNeedsWarning,
  priceOption,
} from '../src/ui/businessCopy';
import { makeBusiness } from './fixtures';

describe('businessCopy: статус и состояние', () => {
  it('различает стройку, открытый и закрытый бизнес', () => {
    const building = makeBusiness('cafe', { constructionEndsCycle: 3 });
    const open = makeBusiness('cafe');
    const closed = makeBusiness('cafe', { open: false });
    expect(businessStatus(building)).toBe('construction');
    expect(businessStatus(open)).toBe('open');
    expect(businessStatus(closed)).toBe('closed');
    expect(businessStatusLabel('construction')).toBe('Стройка');
    expect(businessStatusLabel('open')).toBe('Открыто');
    expect(businessStatusLabel('closed')).toBe('Закрыто');
    expect(businessStatusHeading('construction')).toBe('Стройка идёт');
    expect(businessStatusHeading('open')).toBe('Бизнес открыт');
    expect(businessStatusHeading('closed')).toBe('Бизнес закрыт');
  });

  it('объясняет статус человеческим языком', () => {
    expect(businessStatusPhrase(makeBusiness('cafe', { constructionEndsCycle: 3 }))).toContain(
      'откроется в следующем месяце',
    );
    expect(businessStatusPhrase(makeBusiness('cafe', { open: false }))).toContain('налог на имущество');
    expect(businessStatusPhrase(makeBusiness('cafe', { employee: true }))).toContain('полный день');
    expect(businessStatusPhrase(makeBusiness('cafe', { employee: false }))).toContain('вполсилы');
  });

  it('считает ярлык, тон и потерю выручки от износа', () => {
    expect(conditionInfo(100)).toEqual({ label: 'Отличное', tone: 'great', lossPercent: 0 });
    expect(conditionInfo(60)).toEqual({ label: 'Хорошее', tone: 'good', lossPercent: 20 });
    expect(conditionInfo(30)).toEqual({ label: 'Изношенное', tone: 'worn', lossPercent: 35 });
    expect(conditionInfo(10)).toEqual({ label: 'Аварийное', tone: 'critical', lossPercent: 45 });
    expect(conditionSummary(100)).toBe('Состояние 100% — отличное, выручка полная');
    expect(conditionSummary(60)).toBe('Состояние 60% — хорошее, выручка снижена на 20%');
  });
});

describe('businessCopy: цены, отчёт, предупреждения, стройка', () => {
  it('даёт три варианта цены с прогнозируемым эффектом', () => {
    expect(PRICE_OPTIONS.map((item) => item.level)).toEqual(['low', 'normal', 'high']);
    expect(priceOption('low').short).toBe('Выручка −6% · деревня +1');
    expect(priceOption('normal').short).toBe('Без бонусов и штрафов');
    expect(priceOption('high').short).toBe('Выручка +8% · деревня −1');
    expect(priceOption('high').effect).toContain('+8%');
  });

  it('описывает прошлый месяц и отсутствие данных', () => {
    expect(lastMonthSummary(makeBusiness('cafe'))).toContain('Пока нет данных');
    expect(
      lastMonthSummary(makeBusiness('cafe', { revenueLastCycle: 420, expensesLastCycle: 180 })),
    ).toBe('$420 доход · $180 расход');
  });

  it('предупреждает о низком голоде и усталости', () => {
    expect(lowNeedsWarning(100, 100)).toBeNull();
    expect(lowNeedsWarning(19, 100)).toContain('Голод ниже 20');
    expect(lowNeedsWarning(100, 5)).toContain('Усталость ниже 20');
    expect(lowNeedsWarning(10, 10)).toContain('Голод и усталость ниже 20');
    expect(lowNeedsWarning(10, 10)).toContain('10–20%');
  });

  it('описывает все пять типов заведений для карточки стройки', () => {
    expect(Object.keys(BUILD_LEAD).sort()).toEqual(['bakery', 'bar', 'cafe', 'hotel', 'shop']);
    expect(BUILD_LEAD.cafe).toContain('пекарн');
    expect(BUILD_LEAD.bar).toContain('отелей');
  });
});
```

- [x] **Step 2: Запустить тесты и убедиться, что они падают**

Run: `npx vitest run tests/businessCopy.test.ts tests/synergy.test.ts`
Expected: FAIL — модуль `../src/ui/businessCopy` не найден; тесты синергии падают на старых строках.

- [x] **Step 3: Создать `src/ui/businessCopy.ts`:**

```ts
import { NEED_RATES } from '../data/balance';
import type { BusinessState, BusinessType, PriceLevel } from '../data/types';
import { formatMoney } from '../utils/format';

export type BusinessStatus = 'construction' | 'open' | 'closed';
export type ConditionTone = 'great' | 'good' | 'worn' | 'critical';

export function businessStatus(business: BusinessState): BusinessStatus {
  if (business.constructionEndsCycle !== null) return 'construction';
  return business.open ? 'open' : 'closed';
}

export function businessStatusLabel(status: BusinessStatus): string {
  return status === 'construction'
    ? 'Стройка'
    : status === 'open'
      ? 'Открыто'
      : 'Закрыто';
}

export function businessStatusHeading(status: BusinessStatus): string {
  return status === 'construction'
    ? 'Стройка идёт'
    : status === 'open'
      ? 'Бизнес открыт'
      : 'Бизнес закрыт';
}

export function businessStatusPhrase(business: BusinessState): string {
  const status = businessStatus(business);
  if (status === 'construction') {
    return 'Объект откроется в следующем месяце — доход пойдёт с нового месяца.';
  }
  if (status === 'closed') {
    return 'Доходов нет, расходы — только налог на имущество.';
  }
  return business.employee
    ? 'Работает полный день — покупатели идут.'
    : 'Работает вполсилы: без сотрудника выручка вдвое меньше.';
}

const CONDITION_LEVELS: Array<{ min: number; label: string; tone: ConditionTone }> = [
  { min: 75, label: 'Отличное', tone: 'great' },
  { min: 50, label: 'Хорошее', tone: 'good' },
  { min: 25, label: 'Изношенное', tone: 'worn' },
  { min: 0, label: 'Аварийное', tone: 'critical' },
];

export function conditionInfo(condition: number): {
  label: string;
  tone: ConditionTone;
  lossPercent: number;
} {
  const clamped = Math.max(0, Math.min(100, condition));
  const level =
    CONDITION_LEVELS.find((item) => clamped >= item.min) ??
    CONDITION_LEVELS[CONDITION_LEVELS.length - 1];
  const multiplier = 0.5 + 0.5 * (clamped / 100);
  return {
    label: level.label,
    tone: level.tone,
    lossPercent: Math.round((1 - multiplier) * 100),
  };
}

export function conditionSummary(condition: number): string {
  const info = conditionInfo(condition);
  const percent = Math.round(condition);
  if (info.lossPercent <= 0) {
    return `Состояние ${percent}% — ${info.label.toLowerCase()}, выручка полная`;
  }
  return `Состояние ${percent}% — ${info.label.toLowerCase()}, выручка снижена на ${info.lossPercent}%`;
}

export interface PriceOptionCopy {
  level: PriceLevel;
  label: string;
  short: string;
  effect: string;
}

export const PRICE_OPTIONS: PriceOptionCopy[] = [
  {
    level: 'low',
    label: 'Низкая',
    short: 'Выручка −6% · деревня +1',
    effect:
      'Выручка −6%, зато деревня довольна на 1 балл больше: чаще выбирает ваши заведения.',
  },
  {
    level: 'normal',
    label: 'Обычная',
    short: 'Без бонусов и штрафов',
    effect: 'Обычная цена: без бонусов и штрафов.',
  },
  {
    level: 'high',
    label: 'Высокая',
    short: 'Выручка +8% · деревня −1',
    effect: 'Выручка +8%, но деревня довольна на 1 балл меньше.',
  },
];

export function priceOption(level: PriceLevel): PriceOptionCopy {
  return PRICE_OPTIONS.find((item) => item.level === level) ?? PRICE_OPTIONS[1];
}

export function lastMonthSummary(business: BusinessState): string {
  if (business.revenueLastCycle === 0 && business.expensesLastCycle === 0) {
    return 'Пока нет данных — первый отчёт придёт в конце месяца.';
  }
  return `${formatMoney(business.revenueLastCycle)} доход · ${formatMoney(
    business.expensesLastCycle,
  )} расход`;
}

export function lowNeedsWarning(hunger: number, energy: number): string | null {
  const lowHunger = hunger < NEED_RATES.lowNeedThreshold;
  const lowEnergy = energy < NEED_RATES.lowNeedThreshold;
  if (!lowHunger && !lowEnergy) return null;
  const what =
    lowHunger && lowEnergy ? 'Голод и усталость' : lowHunger ? 'Голод' : 'Усталость';
  const penalty = Math.round(NEED_RATES.lowNeedIncomePenalty * 100);
  return `${what} ниже ${NEED_RATES.lowNeedThreshold} — в конце месяца прибыль могут урезать на ${penalty}–${
    penalty * 2
  }%.`;
}

export const BUILD_LEAD: Record<BusinessType, string> = {
  cafe: 'Кофейня — свежий кофе и выпечка. Хорошо заходит рядом с пекарней.',
  hotel: 'Отель — ночлег для гостей деревни. Бар рядом повышает выручку.',
  shop: 'Магазин — повседневные товары; стабильный спрос без партнёров.',
  bakery:
    'Пекарня — свежий хлеб. Открытая пекарня добавляет +10% к выручке ваших кофейен.',
  bar: 'Бар — вечерние посиделки. Открытый бар добавляет +10% к выручке ваших отелей.',
};
```

- [x] **Step 4: Заменить `src/ui/synergyText.ts` целиком:**

```ts
import { BUSINESS_DEFS } from '../data/balance';
import type { BusinessType } from '../data/types';

export interface SynergyCopy {
  title: string;
  detail: string;
  active: boolean;
}

/** Тексты для кофейни и отеля — тех, кто получает бонус от партнёра. */
const BOOSTED: Partial<
  Record<BusinessType, { active: string; inactive: string }>
> = {
  cafe: {
    active: 'Бонус уже учтён в прогнозе прибыли этой кофейни.',
    inactive: 'Бонус включится, когда пекарня будет построена и открыта.',
  },
  hotel: {
    active: 'Бонус уже учтён в прогнозе прибыли этого отеля.',
    inactive: 'Бонус включится, когда бар будет построен и открыт.',
  },
};

const NEED_TITLE: Partial<Record<BusinessType, string>> = {
  cafe: 'Постройте и откройте пекарню — она добавит +10% к выручке',
  hotel: 'Постройте и откройте бар — он добавит +10% к выручке',
};

const ACTIVE_TITLE: Partial<Record<BusinessType, string>> = {
  cafe: 'Пекарня работает: +10% к выручке',
  hotel: 'Бар работает: +10% к выручке',
};

const SUPPORT_TITLE: Partial<Record<BusinessType, string>> = {
  bakery: 'Помогает кофейням: +10% к выручке',
  bar: 'Помогает отелям: +10% к выручке',
};

const SUPPORT_TARGET: Partial<Record<BusinessType, BusinessType>> = {
  bakery: 'cafe',
  bar: 'hotel',
};

const PARTNER_OPEN: Partial<Record<BusinessType, string>> = {
  cafe: 'открытая кофейня',
  hotel: 'открытый отель',
};

const PARTNER_BUILD: Partial<Record<BusinessType, string>> = {
  cafe: 'кофейню',
  hotel: 'отель',
};

export function synergyCopy(
  type: BusinessType,
  activeTypes: ReadonlySet<BusinessType>,
): SynergyCopy | null {
  const def = BUSINESS_DEFS[type];
  if (def.synergy) {
    // Пекарня и бар поддерживают партнёров: показываем, работает ли бонус.
    const target = def.synergy.target;
    const active = activeTypes.has(target);
    return {
      title: `Бонус: ${def.synergy.label}`,
      detail: active
        ? `У вас есть ${PARTNER_OPEN[target] ?? 'партнёр'} — бонус уже работает.`
        : `Постройте и откройте ${PARTNER_BUILD[target] ?? 'партнёра'}, чтобы бонус заработал.`,
      active,
    };
  }

  const support: BusinessType | null =
    type === 'cafe' ? 'bakery' : type === 'hotel' ? 'bar' : null;
  if (!support) return null;

  const active = activeTypes.has(support);
  return {
    title: active
      ? ACTIVE_TITLE[type] ?? '+10%'
      : NEED_TITLE[type] ?? 'Нужен партнёр для +10%',
    detail: active
      ? BOOSTED[type]?.active ?? 'Бонус учтён в выручке этого бизнеса.'
      : BOOSTED[type]?.inactive ?? 'Постройте и откройте партнёра.',
    active,
  };
}

export function supportBonusState(
  type: BusinessType,
  activeTypes: ReadonlySet<BusinessType>,
): SynergyCopy | null {
  const title = SUPPORT_TITLE[type];
  const target = SUPPORT_TARGET[type];
  if (!title || !target) return null;
  const active = activeTypes.has(target);
  return {
    title,
    detail: active
      ? `У вас есть ${PARTNER_OPEN[target] ?? 'партнёр'} — бонус уже работает.`
      : `Постройте и откройте ${PARTNER_BUILD[target] ?? 'партнёра'}, чтобы бонус заработал.`,
    active,
  };
}
```

- [x] **Step 5: Обновить `tests/synergy.test.ts`** под новые строки:

```ts
import { describe, expect, it } from 'vitest';
import type { BusinessType } from '../src/data/types';
import { supportBonusState, synergyCopy } from '../src/ui/synergyText';

const set = (...types: BusinessType[]) => new Set(types);

describe('тексты бонуса от партнёра', () => {
  it('пекарня и бар объясняют, кому они помогают', () => {
    expect(synergyCopy('bakery', set())).toEqual({
      title: 'Бонус: +10% выручки кофейням',
      detail: 'Постройте и откройте кофейню, чтобы бонус заработал.',
      active: false,
    });
    expect(synergyCopy('bakery', set('cafe'))).toEqual({
      title: 'Бонус: +10% выручки кофейням',
      detail: 'У вас есть открытая кофейня — бонус уже работает.',
      active: true,
    });
    expect(supportBonusState('bakery', set())).toEqual({
      title: 'Помогает кофейням: +10% к выручке',
      detail: 'Постройте и откройте кофейню, чтобы бонус заработал.',
      active: false,
    });
    expect(supportBonusState('bakery', set('cafe'))).toEqual({
      title: 'Помогает кофейням: +10% к выручке',
      detail: 'У вас есть открытая кофейня — бонус уже работает.',
      active: true,
    });
    expect(supportBonusState('bar', set('hotel'))).toEqual({
      title: 'Помогает отелям: +10% к выручке',
      detail: 'У вас есть открытый отель — бонус уже работает.',
      active: true,
    });
  });

  it('кофейня и отель объясняют, кого не хватает', () => {
    expect(synergyCopy('cafe', set())).toMatchObject({
      title: 'Постройте и откройте пекарню — она добавит +10% к выручке',
      active: false,
    });
    expect(synergyCopy('cafe', set('bakery'))).toMatchObject({
      title: 'Пекарня работает: +10% к выручке',
      active: true,
    });
    expect(synergyCopy('hotel', set())?.title).toBe(
      'Постройте и откройте бар — он добавит +10% к выручке',
    );
    expect(synergyCopy('hotel', set('bar'))?.title).toBe('Бар работает: +10% к выручке');
  });

  it('магазину блок не показывается', () => {
    expect(synergyCopy('shop', set('bakery', 'bar'))).toBeNull();
    expect(supportBonusState('shop', set())).toBeNull();
  });
});
```

- [x] **Step 6: Запустить тесты**

Run: `npx vitest run tests/businessCopy.test.ts tests/synergy.test.ts`
Expected: PASS (8 тестов).

- [x] **Step 7: Коммит**

```bash
git add src/ui/businessCopy.ts src/ui/synergyText.ts tests/businessCopy.test.ts tests/synergy.test.ts
git commit -m "feat: add human business copy helpers"
```

---

### Task 3: Человеческие уведомления бизнеса в сторе

**Файлы:**
- Изменить: `src/store/gameStore.ts` (9 строк `notify` в действиях бизнеса, строки ~1194–1483)

**Интерфейсы:**
- Использует: существующие `notify(text, tone)`, `formatMoney`, `BUSINESS_DEFS`.
- Даёт: те же действия с обновлёнными текстами тостов; сигнатуры и эффекты не меняются.

- [x] **Step 1: Заменить тексты уведомлений** (точные пары «было → стало»):

1. `buyPlot`:
```ts
// было
notify(`Участок №${def.index + 1} куплен за ${formatMoney(def.price)}.`, 'good');
// стало
notify(
  `Участок №${def.index + 1} куплен за ${formatMoney(def.price)}. Теперь на нём можно построить бизнес.`,
  'good',
);
```

2. `buildBusiness`:
```ts
// было
notify(
  `${businessDef.name}: стройка началась. Объект откроется в следующем месяце.`,
  'good',
);
// стало
notify(
  `Стройка началась: ${businessDef.name.toLowerCase()} откроется в следующем месяце.`,
  'good',
);
```

3. `upgradeBusiness`:
```ts
// было
notify(`Улучшение готово. ${BUSINESS_DEFS[business.type].name} теперь уровня ${business.level + 1}.`, 'good');
// стало
notify(
  `${BUSINESS_DEFS[business.type].name} — теперь уровень ${business.level + 1}. Потрачено ${formatMoney(cost)} и 1 AP.`,
  'good',
);
```

4. `repairBusiness`:
```ts
// было
notify(`Ремонт завершён за ${formatMoney(cost)}. Состояние 100%.`, 'good');
// стало
notify(`Ремонт завершён: состояние 100%, потрачено ${formatMoney(cost)} и 1 AP.`, 'good');
```

5. `toggleEmployee`:
```ts
// было
notify(
  hired
    ? 'Сотрудник нанят. Теперь бизнес работает на полную мощность.'
    : 'Сотрудник уволен. Бизнес будет работать вдвое слабее.',
  'info',
);
// стало
const salary = formatMoney(BUSINESS_DEFS[found.business.type].salary);
notify(
  hired
    ? `Сотрудник нанят: выручка теперь полная, зарплата ${salary} в месяц.`
    : `Сотрудник уволен: выручка упадёт вдвое, зато не нужно платить зарплату ${salary} в месяц.`,
  hired ? 'good' : 'info',
);
```

6. `toggleOpen`:
```ts
// было
notify(business.open ? 'Бизнес закрыт до следующего открытия.' : 'Бизнес открыт.', 'info');
// стало
notify(
  business.open
    ? 'Бизнес закрыт: доход остановлен, закупок и зарплаты нет.'
    : 'Бизнес открыт: снова принимаете покупателей.',
  'info',
);
```

7. `changePrice`:
```ts
// было
const label = level === 'low' ? 'низкая' : level === 'high' ? 'высокая' : 'обычная';
notify(`Цена изменена: ${label}.`, 'info');
// стало
const message =
  level === 'low'
    ? 'Цена снижена: выручка −6%, деревня довольна на 1 балл больше.'
    : level === 'high'
      ? 'Цена повышена: выручка +8%, деревня довольна на 1 балл меньше.'
      : 'Цена обычная: без бонусов и штрафов.';
notify(message, 'info');
```

8. `sellToBank` (банк выкупает и участок, и постройку — участок снова свободен):
```ts
// было
notify(`Имущество продано банку за ${formatMoney(value)} (70% стоимости).`, 'good');
// стало
notify(
  `Банк выкупил участок с постройкой за ${formatMoney(value)} — это 70% стоимости. Участок снова свободен.`,
  'good',
);
```

9. `workAtBusiness`:
```ts
// было
notify('Смена отработана: +$150 и +10% к выручке бизнеса в этом месяце.', 'good');
// стало
notify('Смена отработана: +$150 в карман и +10% к выручке бизнеса в этом месяце.', 'good');
```

- [x] **Step 2: Прогнать юнит-тесты и типы**

Run: `npx tsc --noEmit && npm test`
Expected: без ошибок (существующие тесты не проверяют эти строки; если какой-то проверяет — обновить ожидание на новую строку).

- [x] **Step 3: Коммит**

```bash
git add src/store/gameStore.ts
git commit -m "feat: humanize business notifications"
```

---

### Task 4: Новый `BusinessPanel` (два столбца + прогноз), `PlotPanel` и стили

**Файлы:**
- Заменить целиком: `src/ui/BusinessPanel.tsx`
- Заменить целиком: `src/ui/PlotPanel.tsx`
- Изменить: `src/styles.css` (дописать блок `/* ===== 1.0: панель бизнеса ===== */` в конец файла)

**Интерфейсы:**
- Использует: `forecastBusiness` (Task 1), `businessCopy` и `synergyCopy` (Task 2), действия стора `upgradeBusiness`, `repairBusiness`, `toggleEmployee`, `toggleOpen`, `changePrice`, `workAtBusiness`, `eatAtCafe`, `sleepAtHotel`, `sellToBank`.
- Даёт: `BusinessPanel({ plotId })`; в разметке — `data-testid` не нужны, e2e ищет по текстам и ролям. Ключевые тексты: «Прогноз на конец месяца», «Бонус от партнёра», «Развитие», «Команда и режим», «Цены для гостей», «Продажа банку», «Стройка идёт» / «Бизнес открыт» / «Бизнес закрыт» (заголовок `h3`).

- [x] **Step 1: Заменить `src/ui/BusinessPanel.tsx` целиком:**

```tsx
import { useState } from 'react';
import { BUSINESS_DEFS } from '../data/balance';
import {
  playerMealPrice,
  playerSleepPrice,
  propertyValue,
  repairCost,
  upgradeCost,
} from '../data/businesses';
import { PLOT_BY_ID } from '../data/plots';
import type { PlayerState, PriceLevel } from '../data/types';
import { activeBusinessTypes, forecastBusiness } from '../systems/economy';
import { useGame } from '../store/gameStore';
import { formatMoney, formatSignedMoney } from '../utils/format';
import {
  PRICE_OPTIONS,
  businessStatus,
  businessStatusHeading,
  businessStatusLabel,
  businessStatusPhrase,
  conditionInfo,
  lastMonthSummary,
  lowNeedsWarning,
  priceOption,
} from './businessCopy';
import { synergyCopy } from './synergyText';

interface BusinessPanelProps {
  plotId: string;
}

interface ActionState {
  disabled: boolean;
  reason: string | null;
}

function apReason(player: PlayerState): string | null {
  if (player.ap >= 1) return null;
  return `Нужно 1 AP — в этом месяце осталось ${player.ap}`;
}

function moneyReason(player: PlayerState, cost: number): string | null {
  if (player.cash >= cost) return null;
  return `Не хватает ${formatMoney(cost - player.cash)}`;
}

function actionState(reasons: Array<string | null>): ActionState {
  const reason = reasons.find((item): item is string => item !== null) ?? null;
  return { disabled: reason !== null, reason };
}

export function BusinessPanel({ plotId }: BusinessPanelProps) {
  const def = PLOT_BY_ID[plotId];
  const plot = useGame((state) => state.plots[plotId]);
  const player = useGame((state) => state.player);
  const plots = useGame((state) => state.plots);
  const cycle = useGame((state) => state.cycle);
  const villageScore = useGame((state) => state.villageScore);
  const upgradeBusiness = useGame((state) => state.upgradeBusiness);
  const repairBusiness = useGame((state) => state.repairBusiness);
  const toggleEmployee = useGame((state) => state.toggleEmployee);
  const toggleOpen = useGame((state) => state.toggleOpen);
  const changePrice = useGame((state) => state.changePrice);
  const workAtBusiness = useGame((state) => state.workAtBusiness);
  const eatAtCafe = useGame((state) => state.eatAtCafe);
  const sleepAtHotel = useGame((state) => state.sleepAtHotel);
  const sellToBank = useGame((state) => state.sellToBank);
  const [sellArmed, setSellArmed] = useState(false);

  if (!def || !plot?.business) return null;
  const business = plot.business;
  const info = BUSINESS_DEFS[business.type];
  const status = businessStatus(business);
  const constructing = status === 'construction';
  const condition = conditionInfo(business.condition);
  const activeTypes = activeBusinessTypes(plots, player.id);
  const synergy = synergyCopy(business.type, activeTypes);

  const forecast = forecastBusiness(def, business, plots, villageScore, player.id);
  const nextForecast =
    business.level < 3
      ? forecastBusiness(def, business, plots, villageScore, player.id, {
          level: (business.level + 1) as 2 | 3,
        })
      : null;
  const repairedForecast =
    business.condition < 100
      ? forecastBusiness(def, business, plots, villageScore, player.id, {
          condition: 100,
        })
      : null;
  const staffForecast = forecastBusiness(def, business, plots, villageScore, player.id, {
    employee: !business.employee,
  });
  const openForecast = forecastBusiness(def, business, plots, villageScore, player.id, {
    open: !business.open,
  });
  const shiftForecast = forecastBusiness(def, business, plots, villageScore, player.id, {
    shiftBonus: true,
  });
  const priceForecasts = Object.fromEntries(
    PRICE_OPTIONS.map((option) => [
      option.level,
      forecastBusiness(def, business, plots, villageScore, player.id, {
        priceLevel: option.level,
      }),
    ]),
  ) as Record<PriceLevel, ReturnType<typeof forecastBusiness>>;

  const upgrade =
    business.level < 3 ? upgradeCost(business.type, business.level) : 0;
  const repair = repairCost(
    business.type,
    business.condition,
    player.repairDiscount,
  );
  const saleValue = Math.round(propertyValue(def, business) * 0.7);
  const priceChanged = business.priceChangedCycle === cycle;
  const mealPrice = playerMealPrice(business.priceLevel);
  const snackPrice = Math.max(5, Math.round(mealPrice / 2));
  const sleepPrice = playerSleepPrice(business.priceLevel);
  const shiftDone = player.workedCycle === cycle;
  const lowWarning = lowNeedsWarning(player.hunger, player.energy);

  const buildBlock = constructing ? 'Объект ещё строится' : null;
  const upgradeState = actionState([
    buildBlock,
    business.level >= 3 ? 'Уровень 3 из 3 — максимальный' : null,
    apReason(player),
    business.level < 3 ? moneyReason(player, upgrade) : null,
  ]);
  const repairState = actionState([
    buildBlock,
    business.condition >= 100 ? 'Состояние 100% — ремонт не нужен' : null,
    apReason(player),
    business.condition < 100 ? moneyReason(player, repair) : null,
  ]);
  const staffState = actionState([buildBlock]);
  const openState = actionState([
    buildBlock,
    !business.open && business.condition <= 25
      ? 'Сначала нужен ремонт: состояние ниже 25%'
      : null,
  ]);
  const shiftState = actionState([
    buildBlock,
    !business.open ? 'Сначала откройте бизнес' : null,
    shiftDone ? 'Смена уже отработана в этом месяце' : null,
    apReason(player),
  ]);
  const eatReason =
    buildBlock ??
    (!business.open
      ? 'Кофейня закрыта'
      : player.hunger >= 100
        ? 'Вы сыты — приходите, когда проголодаетесь'
        : null);
  const sleepReason = buildBlock ?? (!business.open ? 'Отель закрыт' : null);

  const delta = (
    from: number | null | undefined,
    to: number | null | undefined,
  ): string => {
    if (from === null || from === undefined || to === null || to === undefined) {
      return 'прогноз появится после открытия';
    }
    if (from === to) return `прогноз без изменений: ${formatSignedMoney(to)}`;
    return `прогноз ${formatSignedMoney(from)} → ${formatSignedMoney(to)}`;
  };

  return (
    <div className="business-panel">
      <div className="biz-col biz-col--overview">
        <section className="biz-hero">
          <div className="biz-hero__top">
            <div>
              <p className="eyebrow">{info.name}</p>
              <h3>{businessStatusHeading(status)}</h3>
              <div className="biz-level" aria-label={`Уровень ${business.level} из 3`}>
                {[1, 2, 3].map((step) => (
                  <span
                    key={step}
                    className={`biz-level__pip ${step <= business.level ? 'is-on' : ''}`}
                  />
                ))}
                <small>уровень {business.level} из 3</small>
              </div>
            </div>
            <span className={`biz-status biz-status--${status}`}>
              {businessStatusLabel(status)}
            </span>
          </div>
          <p className="biz-hero__phrase">{businessStatusPhrase(business)}</p>
        </section>

        <section
          className={`biz-forecast ${
            forecast ? (forecast.net < 0 ? 'is-negative' : 'is-positive') : 'is-building'
          }`}
        >
          <p className="eyebrow">Прогноз на конец месяца</p>
          {forecast ? (
            <>
              <strong className="biz-forecast__value">
                {formatSignedMoney(forecast.net)}
              </strong>
              <div className="biz-forecast__rows">
                <div>
                  <span>Выручка</span>
                  <b>{formatMoney(forecast.revenue)}</b>
                </div>
                <div>
                  <span>
                    Расходы <small>закупки, налоги, зарплата</small>
                  </span>
                  <b>−{formatMoney(forecast.expenses)}</b>
                </div>
                {business.pendingRevenue > 0 && (
                  <div className="is-muted">
                    <span>Уже в копилке</span>
                    <b>+{formatMoney(business.pendingRevenue)}</b>
                  </div>
                )}
              </div>
              <p className="biz-forecast__note">
                Совпадёт с итогами месяца, если ничего не менять.
              </p>
            </>
          ) : (
            <p className="biz-forecast__note biz-forecast__note--big">
              Объект откроется в следующем месяце. Налог на имущество уже начисляется.
            </p>
          )}
          {lowWarning && <p className="biz-forecast__warning">{lowWarning}</p>}
        </section>

        <div className="biz-facts">
          <div className="biz-fact">
            <span>Состояние</span>
            <b>
              {Math.round(business.condition)}% · {condition.label}
            </b>
            <div className="bar">
              <i
                className={`bar__fill ${
                  condition.tone === 'critical'
                    ? 'bar--danger'
                    : condition.tone === 'worn'
                      ? 'bar--warn'
                      : ''
                }`}
                style={{ width: `${Math.max(0, Math.min(100, business.condition))}%` }}
              />
            </div>
            <small>
              {condition.lossPercent <= 0
                ? 'Выручка полная'
                : `Выручка снижена на ${condition.lossPercent}%`}
            </small>
          </div>
          <div className="biz-fact">
            <span>Прошлый месяц</span>
            <b>
              {business.revenueLastCycle === 0 && business.expensesLastCycle === 0
                ? 'Пока нет данных'
                : formatSignedMoney(
                    business.revenueLastCycle - business.expensesLastCycle,
                  )}
            </b>
            <small>{lastMonthSummary(business)}</small>
          </div>
          <div className="biz-fact">
            <span>Цена для гостей</span>
            <b>{priceOption(business.priceLevel).label}</b>
            <small>{priceOption(business.priceLevel).short}</small>
          </div>
          <div className="biz-fact">
            <span>Подработка</span>
            <b>{shiftDone ? 'Уже отработана' : 'Доступна'}</b>
            <small>+$150 в карман и +10% к выручке месяца, стоит 1 AP</small>
          </div>
        </div>

        {synergy && (
          <section className={`biz-partner ${synergy.active ? 'is-active' : ''}`}>
            <div>
              <p className="eyebrow">Бонус от партнёра</p>
              <h4>{synergy.title}</h4>
              <p className="muted">{synergy.detail}</p>
            </div>
            <span
              className={`biz-partner__state ${synergy.active ? 'is-active' : ''}`}
            >
              {synergy.active ? 'Активен' : 'Не активен'}
            </span>
          </section>
        )}
      </div>

      <div className="biz-col biz-col--actions">
        <section className="biz-group">
          <h4 className="biz-group__title">Развитие</h4>
          <div className="biz-actions">
            <button
              type="button"
              className="action-card"
              disabled={upgradeState.disabled}
              onClick={() => upgradeBusiness(plotId)}
            >
              <span className="action-card__icon">↑</span>
              <span className="action-card__body">
                <strong>
                  {business.level >= 3
                    ? 'Максимальный уровень 3 из 3'
                    : `Улучшить до уровня ${business.level + 1}`}
                </strong>
                <small>
                  {business.level >= 3
                    ? 'Выше уже некуда — бизнес на пике.'
                    : `${delta(forecast?.net, nextForecast?.net)} · выручка +${
                        business.level === 1 ? 40 : 30
                      }%`}
                </small>
                <span className="action-card__meta">
                  {business.level >= 3
                    ? '—'
                    : `${formatMoney(upgrade)} · 1 AP`}
                </span>
                {upgradeState.reason && (
                  <span className="action-card__reason">{upgradeState.reason}</span>
                )}
              </span>
            </button>
            <button
              type="button"
              className="action-card"
              disabled={repairState.disabled}
              onClick={() => repairBusiness(plotId)}
            >
              <span className="action-card__icon">✚</span>
              <span className="action-card__body">
                <strong>Ремонт</strong>
                <small>
                  {business.condition >= 100
                    ? 'Состояние 100% — здание в порядке.'
                    : `${delta(forecast?.net, repairedForecast?.net)} · состояние ${Math.round(
                        business.condition,
                      )}% → 100%`}
                </small>
                <span className="action-card__meta">
                  {business.condition >= 100
                    ? '—'
                    : `${formatMoney(repair)} · 1 AP${
                        player.repairDiscount ? ' · скидка 10% за мастерскую' : ''
                      }`}
                </span>
                {repairState.reason && (
                  <span className="action-card__reason">{repairState.reason}</span>
                )}
              </span>
            </button>
          </div>
        </section>

        <section className="biz-group">
          <h4 className="biz-group__title">Команда и режим</h4>
          <div className="biz-actions">
            <button
              type="button"
              className="action-card"
              disabled={staffState.disabled}
              onClick={() => toggleEmployee(plotId)}
            >
              <span className="action-card__icon">☺</span>
              <span className="action-card__body">
                <strong>
                  {business.employee ? 'Уволить сотрудника' : 'Нанять сотрудника'}
                </strong>
                <small>
                  {business.employee
                    ? `Выручка упадёт вдвое (${delta(
                        forecast?.net,
                        staffForecast?.net,
                      )}), зато исчезнет зарплата ${formatMoney(info.salary)}`
                    : `Выручка вырастет вдвое (${delta(
                        forecast?.net,
                        staffForecast?.net,
                      )}), зарплата ${formatMoney(info.salary)} в месяц`}
                </small>
                <span className="action-card__meta">0 AP</span>
                {staffState.reason && (
                  <span className="action-card__reason">{staffState.reason}</span>
                )}
              </span>
            </button>
            <button
              type="button"
              className="action-card"
              disabled={openState.disabled}
              onClick={() => toggleOpen(plotId)}
            >
              <span className="action-card__icon">{business.open ? '×' : '▶'}</span>
              <span className="action-card__body">
                <strong>{business.open ? 'Закрыть бизнес' : 'Открыть бизнес'}</strong>
                <small>
                  {business.open
                    ? `Доход остановится, зато не будет закупок и зарплаты. ${delta(
                        forecast?.net,
                        openForecast?.net,
                      )}`
                    : `Снова принимать покупателей. ${delta(
                        forecast?.net,
                        openForecast?.net,
                      )}`}
                </small>
                <span className="action-card__meta">0 AP</span>
                {openState.reason && (
                  <span className="action-card__reason">{openState.reason}</span>
                )}
              </span>
            </button>
            <button
              type="button"
              className="action-card"
              disabled={shiftState.disabled}
              onClick={() => workAtBusiness(plotId)}
            >
              <span className="action-card__icon">₽</span>
              <span className="action-card__body">
                <strong>Отработать смену</strong>
                <small>
                  +$150 в карман и +10% к выручке месяца ({delta(forecast?.net, shiftForecast?.net)})
                </small>
                <span className="action-card__meta">1 AP · раз в месяц</span>
                {shiftState.reason && (
                  <span className="action-card__reason">{shiftState.reason}</span>
                )}
              </span>
            </button>
          </div>
        </section>

        <section className="biz-prices">
          <div className="biz-group__head">
            <h4 className="biz-group__title">Цены для гостей</h4>
            <span className="muted">Менять можно раз в месяц · 0 AP</span>
          </div>
          <div className="price-grid">
            {PRICE_OPTIONS.map((option) => {
              const active = business.priceLevel === option.level;
              const optionForecast = priceForecasts[option.level];
              return (
                <button
                  key={option.level}
                  type="button"
                  className={`price-option ${active ? 'is-active' : ''}`}
                  disabled={constructing || active || priceChanged}
                  aria-pressed={active}
                  onClick={() => changePrice(plotId, option.level)}
                >
                  <strong>{option.label}</strong>
                  <span>{option.short}</span>
                  <small>
                    {optionForecast
                      ? `прибыль ≈ ${formatSignedMoney(optionForecast.net)}`
                      : 'объект ещё строится'}
                  </small>
                </button>
              );
            })}
          </div>
          {priceChanged && (
            <p className="hint-text">
              Цены уже меняли в этом месяце. Следующее изменение — после итогов.
            </p>
          )}
        </section>

        {business.type === 'cafe' && (
          <section className="biz-service">
            <div>
              <p className="eyebrow">Для себя</p>
              <h4>Перекусить в кофейне</h4>
              <p className="muted">
                Оплата вернётся вам в выручку: сумма попадёт в доход месяца, а продукты
                спишутся в расходах.
              </p>
            </div>
            <div className="service-buttons">
              <button
                type="button"
                className="button"
                disabled={eatReason !== null}
                onClick={() => eatAtCafe(plotId, 'snack')}
              >
                Перекус · +50 к сытости · {formatMoney(snackPrice)}
              </button>
              <button
                type="button"
                className="button"
                disabled={eatReason !== null}
                onClick={() => eatAtCafe(plotId, 'meal')}
              >
                Обед · +100 к сытости · {formatMoney(mealPrice)}
              </button>
            </div>
            {eatReason && (
              <p className="action-card__reason action-card__reason--inline">
                {eatReason}
              </p>
            )}
          </section>
        )}

        {business.type === 'hotel' && (
          <section className="biz-service">
            <div>
              <p className="eyebrow">Для себя</p>
              <h4>Переночевать в своём отеле</h4>
              <p className="muted">
                Ночь за {formatMoney(sleepPrice)} вернётся в выручку. Сон полностью
                восстановит энергию и завершит месяц.
              </p>
            </div>
            <button
              type="button"
              className="button button--primary"
              disabled={sleepReason !== null}
              onClick={() => sleepAtHotel(plotId)}
            >
              Переночевать · энергия 100 · {formatMoney(sleepPrice)}
            </button>
            {sleepReason && (
              <p className="action-card__reason action-card__reason--inline">
                {sleepReason}
              </p>
            )}
          </section>
        )}

        <section className="biz-sell">
          <div>
            <p className="eyebrow">Продажа банку</p>
            <strong>{formatMoney(saleValue)}</strong>
            <p className="muted">
              Банк выкупит участок и постройку за 70% стоимости. Участок снова станет
              свободным.
            </p>
          </div>
          <button
            type="button"
            className={`button button--danger ${sellArmed ? 'is-armed' : ''}`}
            onClick={() => {
              if (!sellArmed) {
                setSellArmed(true);
                return;
              }
              sellToBank(plotId);
            }}
            onBlur={() => setSellArmed(false)}
          >
            {sellArmed ? 'Точно продать?' : 'Продать банку'}
          </button>
        </section>
      </div>
    </div>
  );
}
```

- [x] **Step 2: Заменить `src/ui/PlotPanel.tsx` целиком** (заголовок с названием бизнеса, `wide` для бизнеса, обновлённый текст покупки):

```tsx
import { useState } from 'react';
import { BUSINESS_DEFS, BUSINESS_LIST } from '../data/balance';
import { canBuildOnPlot } from '../data/businesses';
import { DISTRICT_LABELS, PLOT_BY_ID } from '../data/plots';
import { useGame } from '../store/gameStore';
import { formatMoney } from '../utils/format';
import { BuildPanel } from './BuildPanel';
import { BusinessPanel } from './BusinessPanel';
import { Overlay } from './Overlay';
import { businessStatus, businessStatusLabel } from './businessCopy';

export function PlotPanel() {
  const selectedPlotId = useGame((state) => state.selectedPlotId);
  const plots = useGame((state) => state.plots);
  const player = useGame((state) => state.player);
  const buyPlot = useGame((state) => state.buyPlot);
  const [buyArmed, setBuyArmed] = useState(false);

  if (!selectedPlotId) return null;
  const def = PLOT_BY_ID[selectedPlotId];
  const plot = plots[selectedPlotId];
  if (!def || !plot) return null;

  const own = plot.ownerId === player.id;
  const availableTypes = BUSINESS_LIST.filter((business) =>
    canBuildOnPlot(business.type, def),
  ).map((business) => business.name);

  if (own && plot.business) {
    const info = BUSINESS_DEFS[plot.business.type];
    return (
      <Overlay
        title={`${info.name} · участок №${def.index + 1}`}
        subtitle={`${DISTRICT_LABELS[def.district]} · уровень ${plot.business.level} из 3 · ${businessStatusLabel(
          businessStatus(plot.business),
        )}`}
        wide
      >
        <BusinessPanel plotId={plot.id} />
      </Overlay>
    );
  }

  const footer = !own ? (
    <div className="panel-footer-row">
      <div>
        <span className="muted">Цена участка</span>
        <strong className="price">{formatMoney(def.price)}</strong>
      </div>
      <button
        type="button"
        className="button button--primary"
        disabled={player.cash < def.price || player.ap < 1}
        onClick={() => {
          if (!buyArmed) {
            setBuyArmed(true);
            return;
          }
          buyPlot(def.id);
        }}
        onBlur={() => setBuyArmed(false)}
      >
        {buyArmed ? 'Подтвердить покупку' : 'Купить участок · 1 AP'}
      </button>
    </div>
  ) : undefined;

  return (
    <Overlay
      title={`Участок №${def.index + 1}`}
      subtitle={`Размер ${def.size} · ${DISTRICT_LABELS[def.district]} · ${formatMoney(def.price)}`}
      wide
      footer={footer}
    >
      {!own && (
        <div className="buy-layout">
          <div className="plot-preview">
            <div className="plot-preview__grid">
              {Array.from({ length: 9 }).map((_, index) => (
                <span key={index} className={index === 4 ? 'is-center' : ''} />
              ))}
            </div>
            <div className="plot-preview__label">
              <span>{def.size}</span>
              <small>
                {def.width} × {def.depth} м
              </small>
            </div>
          </div>
          <div className="buy-copy">
            <p className="eyebrow">Свободная земля · {DISTRICT_LABELS[def.district]}</p>
            <h3>Ваш будущий бизнес</h3>
            <p>
              Купите участок — он станет вашим. На нём можно построить заведение, а если
              передумаете, банк выкупит участок с постройкой за 70% стоимости.
            </p>
            <ul className="check-list">
              <li>Можно построить: {availableTypes.join(', ')}</li>
              <li>Налог на имущество: 1% стоимости в месяц</li>
              <li>Покупка занимает 1 AP</li>
            </ul>
            {player.questStage === 2 && (
              <div className="callout callout--gold">
                Это закроет квест «Первая сделка»: {formatMoney(700)} и бесплатная
                лицензия.
              </div>
            )}
          </div>
        </div>
      )}

      {own && !plot.business && <BuildPanel plotId={plot.id} />}
    </Overlay>
  );
}
```

- [x] **Step 3: Дописать CSS панели бизнеса в конец `src/styles.css`:**

```css
/* ===== 1.0: панель бизнеса ===== */
.business-panel {
  display: grid;
  grid-template-columns: minmax(0, 1.02fr) minmax(0, 0.98fr);
  gap: 20px;
  align-items: start;
}

.biz-col {
  display: flex;
  flex-direction: column;
  gap: 13px;
  min-width: 0;
}

.biz-hero,
.biz-partner,
.biz-group,
.biz-prices,
.biz-service,
.biz-sell,
.biz-fact {
  padding: 14px 15px;
  border: 1px solid var(--line);
  border-radius: 14px;
  background: rgba(10, 22, 16, 0.2);
}

.biz-hero {
  background: linear-gradient(140deg, rgba(71, 105, 80, 0.3), rgba(244, 234, 209, 0.03));
}

.biz-hero__top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
}

.biz-hero h3 {
  margin: 2px 0 8px;
  font-size: 22px;
}

.biz-hero__phrase {
  color: var(--cream-2);
  font-size: 12px;
  line-height: 1.5;
}

.biz-level {
  display: flex;
  align-items: center;
  gap: 5px;
}

.biz-level__pip {
  width: 22px;
  height: 5px;
  border-radius: 4px;
  background: rgba(244, 234, 209, 0.16);
}

.biz-level__pip.is-on {
  background: var(--gold);
  box-shadow: 0 0 8px rgba(242, 196, 109, 0.45);
}

.biz-level small {
  margin-left: 5px;
  color: var(--muted);
  font-size: 10px;
}

.biz-status {
  flex: 0 0 auto;
  padding: 6px 11px;
  border: 1px solid var(--line);
  border-radius: 20px;
  color: var(--muted);
  font-size: 10px;
  font-weight: 600;
  white-space: nowrap;
}

.biz-status--open {
  border-color: rgba(143, 211, 106, 0.45);
  background: rgba(143, 211, 106, 0.12);
  color: #c9efb2;
}

.biz-status--construction {
  border-color: rgba(242, 196, 109, 0.45);
  background: rgba(242, 196, 109, 0.12);
  color: var(--gold-strong);
}

.biz-forecast {
  position: relative;
  padding: 16px 17px;
  border-color: rgba(242, 196, 109, 0.36);
  background:
    radial-gradient(ellipse at 12% 0%, rgba(242, 196, 109, 0.16), transparent 55%),
    rgba(10, 22, 16, 0.28);
}

.biz-forecast__value {
  display: block;
  margin: 4px 0 12px;
  font-size: 38px;
  line-height: 1;
  letter-spacing: -0.03em;
  color: var(--gold-strong);
}

.biz-forecast.is-negative .biz-forecast__value {
  color: #f0a08e;
}

.biz-forecast__rows {
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.biz-forecast__rows > div {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  font-size: 12px;
}

.biz-forecast__rows span {
  color: var(--muted);
}

.biz-forecast__rows span small {
  color: var(--muted-2);
  font-size: 10px;
}

.biz-forecast__rows b {
  color: var(--cream);
  white-space: nowrap;
}

.biz-forecast__rows .is-muted b {
  color: var(--gold);
}

.biz-forecast__note {
  margin-top: 11px;
  color: var(--muted-2);
  font-size: 10px;
  line-height: 1.45;
}

.biz-forecast__note--big {
  margin-top: 6px;
  color: var(--cream-2);
  font-size: 13px;
}

.biz-forecast__warning {
  margin-top: 9px;
  padding: 8px 10px;
  border-radius: 9px;
  background: rgba(215, 114, 95, 0.16);
  color: #f3c0b3;
  font-size: 11px;
  line-height: 1.4;
}

.biz-facts {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 9px;
}

.biz-fact {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 12px;
}

.biz-fact > span {
  color: var(--muted-2);
  font-size: 9px;
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.biz-fact b {
  font-size: 14px;
}

.biz-fact small {
  color: var(--muted);
  font-size: 10px;
  line-height: 1.4;
}

.biz-fact .bar {
  margin: 2px 0 1px;
}

.biz-partner {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
  border-color: rgba(244, 234, 209, 0.14);
}

.biz-partner.is-active {
  border-color: rgba(143, 211, 106, 0.4);
  background: rgba(143, 211, 106, 0.08);
}

.biz-partner h4 {
  margin: 3px 0 4px;
  font-size: 14px;
  line-height: 1.35;
}

.biz-partner .muted {
  font-size: 11px;
  line-height: 1.45;
}

.biz-partner__state {
  flex: 0 0 auto;
  padding: 5px 9px;
  border: 1px solid var(--line);
  border-radius: 20px;
  color: var(--muted-2);
  font-size: 9px;
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  white-space: nowrap;
}

.biz-partner__state.is-active {
  border-color: rgba(143, 211, 106, 0.5);
  color: #c9efb2;
}

.biz-group,
.biz-prices,
.biz-service {
  display: flex;
  flex-direction: column;
  gap: 11px;
}

.biz-group__head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
}

.biz-group__head .muted {
  font-size: 10px;
  text-align: right;
}

.biz-group__title {
  color: var(--gold);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.biz-actions {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.business-panel .action-card {
  align-items: flex-start;
  min-height: 0;
  padding: 11px 12px;
}

.business-panel .action-card:disabled {
  opacity: 0.62;
}

.action-card__body {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}

.business-panel .action-card strong {
  font-size: 12px;
}

.business-panel .action-card small {
  font-size: 10px;
  line-height: 1.45;
}

.action-card__meta {
  color: var(--gold);
  font-size: 10px;
  font-weight: 600;
}

.action-card__reason {
  margin-top: 2px;
  color: #f0b6a8;
  font-size: 10px;
  line-height: 1.4;
}

.action-card__reason--inline {
  margin-top: 0;
}

.business-panel .price-grid {
  gap: 8px;
}

.business-panel .price-option {
  padding: 11px;
}

.business-panel .price-option strong {
  font-size: 12px;
}

.business-panel .price-option span {
  color: var(--muted);
  font-size: 10px;
  line-height: 1.35;
}

.business-panel .price-option small {
  margin-top: 3px;
  color: var(--gold-strong);
  font-size: 10px;
  font-weight: 600;
}

.business-panel .price-option:disabled:not(.is-active) {
  opacity: 0.55;
}

.biz-service {
  border-color: rgba(242, 196, 109, 0.28);
  background: rgba(242, 196, 109, 0.05);
}

.biz-service h4 {
  margin: 3px 0 4px;
  font-size: 15px;
}

.biz-service .muted {
  font-size: 11px;
  line-height: 1.45;
}

.biz-service .service-buttons {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.biz-service .service-buttons .button {
  flex: 1 1 170px;
  font-size: 12px;
}

.biz-sell {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  border-color: rgba(215, 114, 95, 0.28);
  background: rgba(215, 114, 95, 0.06);
}

.biz-sell strong {
  display: block;
  margin: 3px 0 4px;
  font-size: 20px;
  color: var(--cream);
}

.biz-sell .muted {
  max-width: 330px;
  font-size: 10px;
  line-height: 1.45;
}

.biz-sell .button {
  flex: 0 0 auto;
}

@media (max-width: 980px) {
  .business-panel {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (max-width: 560px) {
  .biz-facts {
    grid-template-columns: minmax(0, 1fr);
  }

  .biz-sell {
    flex-direction: column;
    align-items: flex-start;
  }
}
```

- [x] **Step 4: Проверить типы, тесты и сборку**

Run: `npx tsc --noEmit && npm test`
Expected: чисто, все юнит-тесты зелёные.

- [x] **Step 5: Визуальная проверка (обязательно)**

Запустить `npm run dev`, открыть игру, через консоль браузера выполнить:
```js
const s = window.__VALLEY_GAME__.getState();
s.startNewGame({ name: 'Тест', character: 'male', deathMode: 'soft', years: 2 });
const cur = window.__VALLEY_GAME__.getState();
const biz = { type: 'cafe', level: 1, condition: 82, employee: false, priceLevel: 'normal', open: true, constructionEndsCycle: null, revenueLastCycle: 420, expensesLastCycle: 180, pendingRevenue: 30, priceChangedCycle: null, shiftBonus: false };
window.__VALLEY_GAME__.setState({ player: { ...cur.player, cash: 800, ap: 1 }, plots: { ...cur.plots, p0: { ...cur.plots.p0, ownerId: cur.player.id, business: biz } }, villageScore: 2 });
window.__VALLEY_GAME__.getState().inspectPlot('p0');
```
Убедиться: две колонки, слева крупный прогноз, плитки и «Бонус от партнёра», справа действия с причинами и прогнозами, цены с прогнозом, блок «Для себя», внизу «Продажа банку»; ничего не вылезает за пределы панели при 1440×900 и 1280×720. Если нужно — поправить отступы в CSS.

- [x] **Step 6: Коммит**

```bash
git add src/ui/BusinessPanel.tsx src/ui/PlotPanel.tsx src/styles.css
git commit -m "feat: redesign business management panel"
```

---

### Task 5: `BuildPanel` и панели услуг (`CafePanel`, `HotelPanel`, `WorkshopPanel`)

**Файлы:**
- Заменить целиком: `src/ui/BuildPanel.tsx`, `src/ui/CafePanel.tsx`, `src/ui/HotelPanel.tsx`, `src/ui/WorkshopPanel.tsx`
- Изменить: `src/styles.css` (дописать блок `/* ===== 1.0: стройка и услуги ===== */`)

**Интерфейсы:**
- Использует: `projectBusinessAtFullLoad` (Task 1), `BUILD_LEAD`, `supportBonusState`, `synergyCopy` (Task 2), `plural` из `src/utils/format.ts`.
- Даёт: кнопки с прежними доступными именами: «Строить · $…», «Перекус», «Обед», «Снять комнату и лечь спать», «Переночевать в мастерской», «Чай с бутербродом», «Закрыть» (крестик оверлея).

- [x] **Step 1: Заменить `src/ui/BuildPanel.tsx` целиком:**

```tsx
import { BUSINESS_LIST } from '../data/balance';
import { canBuildOnPlot, licenseCost } from '../data/businesses';
import { PLOT_BY_ID } from '../data/plots';
import { activeBusinessTypes, projectBusinessAtFullLoad } from '../systems/economy';
import { useGame } from '../store/gameStore';
import { formatMoney, formatSignedMoney, plural } from '../utils/format';
import { BUILD_LEAD } from './businessCopy';
import { supportBonusState, synergyCopy } from './synergyText';

interface BuildPanelProps {
  plotId: string;
}

export function BuildPanel({ plotId }: BuildPanelProps) {
  const def = PLOT_BY_ID[plotId];
  const plots = useGame((state) => state.plots);
  const player = useGame((state) => state.player);
  const villageScore = useGame((state) => state.villageScore);
  const buildBusiness = useGame((state) => state.buildBusiness);
  const plot = plots[plotId];
  const activeTypes = activeBusinessTypes(plots, player.id);

  if (!def || !plot) return null;

  const count = Object.values(plots).filter(
    (item) => item.ownerId === player.id && item.business,
  ).length;
  const license = licenseCost(count, player.freeLicense);

  return (
    <div className="build-panel">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Свободный участок</p>
          <h3>Что здесь построить?</h3>
          <p className="muted build-lead">
            Стройка занимает текущий месяц, а доход пойдёт со следующего. Цифры ниже —
            при полной загрузке: уровень 1, сотрудник, обычная цена.
          </p>
        </div>
        <div className="resource-pills">
          <span>AP <b>{player.ap}</b></span>
          <span>Лицензия <b>{license === 0 ? 'бесплатно' : formatMoney(license)}</b></span>
        </div>
      </div>

      <div className="build-grid">
        {BUSINESS_LIST.map((business) => {
          const sizeOk = canBuildOnPlot(business.type, def);
          const total = business.buildCost + license;
          const affordable = player.cash >= total;
          const hasAp = player.ap >= 1;
          const disabled = !sizeOk || !affordable || !hasAp;
          const reason = !sizeOk
            ? `Нужен участок ${business.size} или больше`
            : !hasAp
              ? 'Нужно 1 AP'
              : !affordable
                ? `Не хватает ${formatMoney(total - player.cash)}`
                : null;
          const boosted = synergyCopy(business.type, activeTypes);
          const support = supportBonusState(business.type, activeTypes);
          const lead = boosted ?? support;
          const projection = projectBusinessAtFullLoad(
            def,
            business.type,
            villageScore,
            activeTypes,
            total,
          );

          return (
            <article
              className={`build-card ${disabled ? 'is-disabled' : ''}`}
              key={business.type}
            >
              <div
                className="build-card__scene"
                style={{
                  background: `linear-gradient(145deg, #${business.accent
                    .toString(16)
                    .padStart(6, '0')}33, #${business.color
                    .toString(16)
                    .padStart(6, '0')}66)`,
                }}
              >
                <span className={`build-card__model build-card__model--${business.type}`} />
                <span className="build-card__size">{business.size}</span>
              </div>
              <div className="build-card__body">
                <h4>{business.name}</h4>
                <p>{BUILD_LEAD[business.type]}</p>
                {lead && (
                  <p
                    className={`build-card__synergy ${lead.active ? 'is-active' : ''}`}
                  >
                    <strong>{lead.title}</strong> {lead.detail}
                  </p>
                )}
                <dl className="mini-stats">
                  <div>
                    <dt>Стройка</dt>
                    <dd>{formatMoney(business.buildCost)}</dd>
                  </div>
                  <div>
                    <dt>Лицензия</dt>
                    <dd>{license === 0 ? '0' : formatMoney(license)}</dd>
                  </div>
                  <div>
                    <dt>Зарплата</dt>
                    <dd>{formatMoney(business.salary)}/мес</dd>
                  </div>
                </dl>
                <div className="build-card__projection">
                  <span>При полной загрузке</span>
                  <b>{formatSignedMoney(projection.net)} в месяц</b>
                  <small>
                    {projection.paybackMonths !== null
                      ? `Окупится примерно за ${projection.paybackMonths} ${plural(
                          projection.paybackMonths,
                          'месяц',
                          'месяца',
                          'месяцев',
                        )}`
                      : 'Окупаемость зависит от загрузки и цены'}
                  </small>
                </div>
                {reason && <p className="disabled-reason">{reason}</p>}
                <button
                  type="button"
                  className="button button--primary button--block"
                  disabled={disabled}
                  onClick={() => buildBusiness(plotId, business.type)}
                >
                  Строить · {formatMoney(total)}
                </button>
              </div>
            </article>
          );
        })}
      </div>

      <div className="build-footnote">
        <span>Участок {def.size} · куплен за {formatMoney(def.price)}</span>
        <span>Стройка занимает текущий месяц. Доход начнётся со следующего.</span>
      </div>
    </div>
  );
}
```

- [x] **Step 2: Заменить `src/ui/CafePanel.tsx` целиком:**

```tsx
import {
  NPC_MEAL_HUNGER,
  NPC_MEAL_PRICE,
  NPC_SNACK_HUNGER,
  NPC_SNACK_PRICE,
} from '../data/balance';
import { useGame } from '../store/gameStore';
import { formatMoney } from '../utils/format';
import { Overlay } from './Overlay';

function HungerBar({ value }: { value: number }) {
  return (
    <div className="bar bar--large">
      <i
        className={`bar__fill ${value <= 20 ? 'bar--danger' : value <= 45 ? 'bar--warn' : ''}`}
        style={{ width: `${Math.max(0, Math.min(100, value))}%` }}
      />
    </div>
  );
}

export function CafePanel() {
  const player = useGame((state) => state.player);
  const eatNpc = useGame((state) => state.eatNpc);
  const full = player.hunger >= 100;
  const snackReason = full
    ? 'Вы сыты — возвращайтесь, когда проголодаетесь'
    : player.cash < NPC_SNACK_PRICE
      ? `Не хватает ${formatMoney(NPC_SNACK_PRICE - player.cash)}`
      : null;
  const mealReason = full
    ? snackReason
    : player.cash < NPC_MEAL_PRICE
      ? `Не хватает ${formatMoney(NPC_MEAL_PRICE - player.cash)}`
      : null;

  return (
    <Overlay
      title="Кафе «Ключ»"
      subtitle="Ольга за стойкой. Пахнет свежими булочками и крепким кофе."
      className="service-panel"
    >
      <div className="npc-service-hero">
        <div className="npc-avatar npc-avatar--olga" aria-hidden="true">
          <span />
        </div>
        <div>
          <p className="eyebrow">Деревенская кухня</p>
          <h3>Чем сегодня угостим?</h3>
          <p className="muted">
            Еда в кафе не тратит AP: перекус закрывает половину шкалы сытости, обед — всю.
          </p>
        </div>
      </div>

      <div className="need-summary">
        <div className="need-summary__row">
          <span>Сытость</span>
          <b>{Math.round(player.hunger)} / 100</b>
        </div>
        <HungerBar value={player.hunger} />
        <div className="need-summary__foot">
          <span>В кармане</span>
          <b>{formatMoney(player.cash)}</b>
        </div>
      </div>

      <div className="service-grid">
        <button
          type="button"
          className="service-card"
          disabled={snackReason !== null}
          onClick={() => eatNpc('snack')}
        >
          <span className="service-card__icon">☕</span>
          <span className="service-card__body">
            <strong>Перекус</strong>
            <small>Голод +{NPC_SNACK_HUNGER} · кофе с булочкой</small>
            {snackReason && <em className="service-card__reason">{snackReason}</em>}
          </span>
          <b>{formatMoney(NPC_SNACK_PRICE)}</b>
        </button>
        <button
          type="button"
          className="service-card"
          disabled={mealReason !== null}
          onClick={() => eatNpc('meal')}
        >
          <span className="service-card__icon">🍲</span>
          <span className="service-card__body">
            <strong>Обед</strong>
            <small>Голод +{NPC_MEAL_HUNGER} · первое, второе и напиток</small>
            {mealReason && <em className="service-card__reason">{mealReason}</em>}
          </span>
          <b>{formatMoney(NPC_MEAL_PRICE)}</b>
        </button>
      </div>

      {full && <p className="hint-text">Вы сыты. Возвращайтесь, когда проголодаетесь.</p>}
      {player.cash < NPC_SNACK_PRICE && (
        <p className="hint-text hint-text--danger">
          Денег не хватает даже на перекус. Возьмите подработку или продайте имущество
          банку.
        </p>
      )}
    </Overlay>
  );
}
```

- [x] **Step 3: Заменить `src/ui/HotelPanel.tsx` целиком:**

```tsx
import { AP_PER_CYCLE, NPC_HOTEL_PRICE } from '../data/balance';
import { useGame } from '../store/gameStore';
import { formatMoney } from '../utils/format';
import { Overlay } from './Overlay';

export function HotelPanel() {
  const player = useGame((state) => state.player);
  const cycle = useGame((state) => state.cycle);
  const sleepNpcHotel = useGame((state) => state.sleepNpcHotel);
  const short = NPC_HOTEL_PRICE - player.cash;

  return (
    <Overlay
      title="Отель «Тихий»"
      subtitle="Пётр выдаст ключ от комнаты на втором этаже."
      className="service-panel"
    >
      <div className="npc-service-hero">
        <div className="npc-avatar npc-avatar--petr" aria-hidden="true">
          <span />
        </div>
        <div>
          <p className="eyebrow">Ночлег в деревне</p>
          <h3>Выспаться перед новым месяцем</h3>
          <p className="muted">
            Ночь стоит {formatMoney(NPC_HOTEL_PRICE)} и полностью восстанавливает
            энергию. Сон сразу завершает месяц.
          </p>
        </div>
      </div>

      <div className="need-summary">
        <div className="need-summary__row">
          <span>Энергия</span>
          <b>{Math.round(player.energy)} / 100</b>
        </div>
        <div className="bar bar--large">
          <i
            className={`bar__fill ${player.energy <= 20 ? 'bar--danger' : player.energy <= 45 ? 'bar--warn' : ''}`}
            style={{ width: `${Math.max(0, Math.min(100, player.energy))}%` }}
          />
        </div>
        <div className="need-summary__foot">
          <span>Сейчас</span>
          <b>месяц {cycle} · AP {player.ap}/{AP_PER_CYCLE}</b>
        </div>
      </div>

      <div className="callout callout--gold">
        <strong>Сон завершит месяц.</strong> Бизнесы принесут выручку, спишутся налоги и
        зарплаты, а AP снова станет {AP_PER_CYCLE}.
      </div>

      <div className="service-grid service-grid--single">
        <button
          type="button"
          className="service-card"
          disabled={short > 0}
          onClick={sleepNpcHotel}
        >
          <span className="service-card__icon">🛏</span>
          <span className="service-card__body">
            <strong>Снять комнату и лечь спать</strong>
            <small>Энергия до 100 · месяц завершится</small>
            {short > 0 && (
              <em className="service-card__reason">
                Не хватает {formatMoney(short)}
              </em>
            )}
          </span>
          <b>{formatMoney(NPC_HOTEL_PRICE)}</b>
        </button>
      </div>

      {short > 0 && (
        <p className="hint-text hint-text--danger">
          Не хватает {formatMoney(short)}. Можно переночевать бесплатно в мастерской,
          если она восстановлена.
        </p>
      )}
    </Overlay>
  );
}
```

- [x] **Step 4: Заменить `src/ui/WorkshopPanel.tsx` целиком:**

```tsx
import {
  WORKSHOP_SNACK_HUNGER,
  WORKSHOP_SNACK_PRICE,
} from '../data/balance';
import { workshopFoodAvailable } from '../systems/quests';
import { useGame } from '../store/gameStore';
import { formatMoney } from '../utils/format';
import { Overlay } from './Overlay';

export function WorkshopPanel() {
  const player = useGame((state) => state.player);
  const cycle = useGame((state) => state.cycle);
  const sleepWorkshop = useGame((state) => state.sleepWorkshop);
  const eatWorkshopSnack = useGame((state) => state.eatWorkshopSnack);

  if (player.questFlags.workshop !== 'restore') {
    return (
      <Overlay
        title="Мастерская деда"
        subtitle="Пустой сарай с проданными инструментами."
        className="service-panel"
      >
        <div className="workshop-empty">
          <span className="workshop-empty__icon">⚒</span>
          <h3>Здесь больше нечего делать</h3>
          <p className="muted">
            Вы продали материалы деда. Мастерская стоит пустая, но земля и бизнес в
            деревне остаются вашими. Возможно, когда-нибудь вы отстроите её заново.
          </p>
        </div>
      </Overlay>
    );
  }

  const foodAvailable = workshopFoodAvailable(player, cycle);
  const snackReason = !foodAvailable
    ? 'Чай с бутербродом уже был в этом месяце'
    : player.hunger >= 100
      ? 'Вы сыты'
      : player.cash < WORKSHOP_SNACK_PRICE
        ? `Не хватает ${formatMoney(WORKSHOP_SNACK_PRICE - player.cash)}`
        : null;

  return (
    <Overlay
      title="Мастерская деда"
      subtitle="Здесь пахнет стружкой, чаем и старыми чертежами."
      className="service-panel"
    >
      <div className="workshop-hero">
        <div className="workshop-hero__art" aria-hidden="true">
          <span className="workshop-hero__roof" />
          <span className="workshop-hero__wall" />
          <span className="workshop-hero__door" />
        </div>
        <div>
          <p className="eyebrow">Ваша мастерская</p>
          <h3>Тихая гавань</h3>
          <p className="muted">
            Мастерская даёт бесплатный ночлег, скидку 10% на ремонт бизнесов и чай с
            бутербродом раз в месяц за {formatMoney(WORKSHOP_SNACK_PRICE)}.
          </p>
        </div>
      </div>

      <div className="workshop-perks">
        <span>🛏 Бесплатный сон</span>
        <span>✚ Скидка на ремонт 10%</span>
        <span>🍞 Чай с бутербродом</span>
      </div>

      <div className="service-grid">
        <button type="button" className="service-card" onClick={sleepWorkshop}>
          <span className="service-card__icon">🌙</span>
          <span className="service-card__body">
            <strong>Переночевать в мастерской</strong>
            <small>Энергия +60 · месяц завершится</small>
          </span>
          <b>Бесплатно</b>
        </button>
        <button
          type="button"
          className="service-card"
          disabled={snackReason !== null}
          onClick={eatWorkshopSnack}
        >
          <span className="service-card__icon">☕</span>
          <span className="service-card__body">
            <strong>Чай с бутербродом</strong>
            <small>
              {foodAvailable
                ? `Голод +${WORKSHOP_SNACK_HUNGER} · раз в месяц`
                : 'Уже было в этом месяце'}
            </small>
            {snackReason && <em className="service-card__reason">{snackReason}</em>}
          </span>
          <b>{formatMoney(WORKSHOP_SNACK_PRICE)}</b>
        </button>
      </div>

      <div className="callout">
        Сон в мастерской завершит текущий месяц. В отличие от отеля, он восстанавливает
        только 60 энергии.
      </div>
    </Overlay>
  );
}
```

- [x] **Step 5: Дописать CSS в конец `src/styles.css`:**

```css
/* ===== 1.0: стройка и услуги ===== */
.build-lead {
  max-width: 640px;
  margin-top: 6px;
  font-size: 11px;
  line-height: 1.5;
}

.build-card__projection {
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin: 8px 0 4px;
  padding: 9px 10px;
  border: 1px solid rgba(242, 196, 109, 0.28);
  border-radius: 9px;
  background: rgba(242, 196, 109, 0.07);
}

.build-card__projection span {
  color: var(--muted-2);
  font-size: 9px;
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.build-card__projection b {
  color: var(--gold-strong);
  font-size: 15px;
}

.build-card__projection small {
  color: var(--muted);
  font-size: 10px;
  line-height: 1.4;
}

.service-card__body {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.service-card__reason {
  margin-top: 2px;
  color: #f0b6a8;
  font-size: 10px;
  font-style: normal;
  line-height: 1.4;
}

.service-card:disabled {
  opacity: 0.68;
}

.service-card:disabled .service-card__icon {
  filter: grayscale(0.5);
}

.service-panel .service-card {
  align-items: center;
  text-align: left;
}

.service-panel .service-card b {
  margin-left: auto;
  white-space: nowrap;
}
```

- [x] **Step 6: Проверки**

Run: `npx tsc --noEmit && npm test`
Expected: чисто, тесты зелёные. В dev-режиме открыть `BuildPanel` (пустой свой участок) и панели кафе/отеля/мастерской: карточки читаемы, кнопки с прежними названиями, причины видны.

- [x] **Step 7: Коммит**

```bash
git add src/ui/BuildPanel.tsx src/ui/CafePanel.tsx src/ui/HotelPanel.tsx src/ui/WorkshopPanel.tsx src/styles.css
git commit -m "feat: refresh build and service panels"
```

---

# Часть II. Сценки еды и ночёвки

### Task 6: Настройка `cutscenes` и тумблер в настройках

**Файлы:**
- Изменить: `src/data/types.ts` (`Settings`, ~строки 29–35)
- Изменить: `src/store/gameStore.ts` (`DEFAULT_SETTINGS`, `sanitizeSettings`, строки ~113–178)
- Изменить: `src/ui/SettingsPanel.tsx`
- Изменить: `tests/settings.test.ts`

**Интерфейсы:**
- Использует: `sanitizeSettings`, `DEFAULT_SETTINGS`, `updateSettings`.
- Даёт: `Settings.cutscenes: boolean` (по умолчанию `true`), тумблер в панели настроек.

- [x] **Step 1: Обновить тесты** `tests/settings.test.ts`:
  - в первом тесте ожидаемый объект дополнить `cutscenes: true`;
  - во втором тесте ожидаемый объект дополнить `cutscenes: true`;
  - в тесте «сохраняет отключённые подсказки…» добавить проверки:
```ts
    expect(sanitizeSettings({ cutscenes: false }).cutscenes).toBe(false);
    expect(
      sanitizeSettings({ cutscenes: 'нет' as unknown as boolean }).cutscenes,
    ).toBe(true);
```
  - тест `DEFAULT_SETTINGS` переименовать в «DEFAULT_SETTINGS содержит все шесть полей» и добавить в ожидание `cutscenes: true`.

- [x] **Step 2: Запустить тест — должен упасть**

Run: `npx vitest run tests/settings.test.ts`
Expected: FAIL — в объектах нет `cutscenes`.

- [x] **Step 3: Добавить поле в `src/data/types.ts`:**
```ts
export interface Settings {
  sensitivity: number;
  volume: number;
  musicVolume: number;
  quality: QualityLevel;
  tutorialEnabled: boolean;
  cutscenes: boolean;
}
```

- [x] **Step 4: Обновить `src/store/gameStore.ts`:**
```ts
export const DEFAULT_SETTINGS: Settings = {
  sensitivity: 1,
  volume: 0.45,
  musicVolume: 0.4,
  quality: 'medium',
  tutorialEnabled: true,
  cutscenes: true,
};
```
В `sanitizeSettings` перед закрывающей скобкой объекта добавить:
```ts
    cutscenes:
      typeof raw?.cutscenes === 'boolean'
        ? raw.cutscenes
        : DEFAULT_SETTINGS.cutscenes,
```

- [x] **Step 5: Добавить тумблер в `src/ui/SettingsPanel.tsx`:**
  - в подзаголовок `Overlay`: «Качество графики, чувствительность камеры, громкость звука, обучение и сценки.»
  - после строки «Обучающие подсказки» добавить:
```tsx
        <label className="setting-row">
          <div>
            <strong>Сценки еды и сна</strong>
            <p className="muted">
              Показывать, как герой ест за столиком и ночует в спальне. Сценку всегда
              можно пропустить.
            </p>
          </div>
          <div className="setting-control setting-control--toggle">
            <input
              type="checkbox"
              checked={settings.cutscenes}
              onChange={(event) =>
                updateSettings({ cutscenes: event.target.checked })
              }
            />
          </div>
        </label>
```
  - в кнопке «Вернуть значения по умолчанию» добавить `cutscenes: true`.

- [x] **Step 6: Проверки и коммит**

Run: `npx tsc --noEmit && npx vitest run tests/settings.test.ts`
Expected: PASS.

```bash
git add src/data/types.ts src/store/gameStore.ts src/ui/SettingsPanel.tsx tests/settings.test.ts
git commit -m "feat: add cutscenes setting"
```

---

### Task 7: Данные сценок — типы, тайминги, подписи

**Файлы:**
- Изменить: `src/data/types.ts` (добавить типы `Cutscene*` после `SleepSource`)
- Создать: `src/data/cutscenes.ts`
- Создать: `tests/cutscenes.test.ts`

**Интерфейсы:**
- Использует: типы из `src/data/types.ts`.
- Даёт: `CutsceneState`, `CutsceneKind`, `CutscenePlace`, `CutsceneVariant`; `CUTSCENE_FADE = 0.4`, `EAT_SCENE_SECONDS = 6.4`, `SLEEP_SCENE_SECONDS = 6.8`, `SLEEP_STAGE_ORIGIN = { x: 0, y: -46, z: -100 }`; `cutsceneDuration(kind)`, `cutsceneCopy(state)`, `makeEatCutscene(place, variant, plotId?)`, `makeSleepCutscene(place, sleepEnergy, plotId?)`.

- [x] **Step 1: Написать падающий тест** `tests/cutscenes.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import {
  CUTSCENE_FADE,
  EAT_SCENE_SECONDS,
  SLEEP_SCENE_SECONDS,
  cutsceneCopy,
  cutsceneDuration,
  makeEatCutscene,
  makeSleepCutscene,
} from '../src/data/cutscenes';

describe('данные сценок', () => {
  it('тайминги согласованы', () => {
    expect(CUTSCENE_FADE).toBeGreaterThan(0);
    expect(CUTSCENE_FADE * 2).toBeLessThan(EAT_SCENE_SECONDS);
    expect(CUTSCENE_FADE * 2).toBeLessThan(SLEEP_SCENE_SECONDS);
    expect(cutsceneDuration('eat')).toBe(EAT_SCENE_SECONDS);
    expect(cutsceneDuration('sleep')).toBe(SLEEP_SCENE_SECONDS);
  });

  it('подписи еды зависят от места и блюда', () => {
    expect(cutsceneCopy(makeEatCutscene('npc-cafe', 'snack'))).toEqual({
      title: 'Перекус в кафе «Ключ»',
      reward: 'Голод +50',
    });
    expect(cutsceneCopy(makeEatCutscene('npc-cafe', 'meal'))).toEqual({
      title: 'Обед в кафе «Ключ»',
      reward: 'Голод +100',
    });
    expect(cutsceneCopy(makeEatCutscene('own-cafe', 'meal', 'p0'))).toEqual({
      title: 'Обед в своей кофейне',
      reward: 'Голод +100 · оплата вернулась в выручку',
    });
    expect(cutsceneCopy(makeEatCutscene('workshop', 'tea'))).toEqual({
      title: 'Чай с бутербродом в мастерской',
      reward: 'Голод +30',
    });
  });

  it('подписи ночёвки зависят от места', () => {
    expect(cutsceneCopy(makeSleepCutscene('npc-hotel', 100))).toEqual({
      title: 'Ночь в отеле «Тихий»',
      reward: 'Энергия 100 · месяц завершён',
    });
    expect(cutsceneCopy(makeSleepCutscene('own-hotel', 100, 'p0'))).toEqual({
      title: 'Ночь в своём отеле',
      reward: 'Энергия 100 · месяц завершён',
    });
    expect(cutsceneCopy(makeSleepCutscene('workshop', 60))).toEqual({
      title: 'Ночлег в мастерской',
      reward: 'Энергия +60 · месяц завершён',
    });
  });

  it('фабрики заполняют вариант, энергию и plotId', () => {
    expect(makeEatCutscene('own-cafe', 'snack', 'p1')).toEqual({
      kind: 'eat',
      place: 'own-cafe',
      variant: 'snack',
      plotId: 'p1',
      sleepEnergy: null,
    });
    expect(makeSleepCutscene('workshop', 70)).toEqual({
      kind: 'sleep',
      place: 'workshop',
      variant: 'bunk',
      plotId: undefined,
      sleepEnergy: 70,
    });
    expect(makeSleepCutscene('own-hotel', 100, 'p2')).toMatchObject({
      variant: 'bed',
      plotId: 'p2',
      sleepEnergy: 100,
    });
    expect(makeEatCutscene('workshop', 'tea').variant).toBe('tea');
  });
});
```

- [x] **Step 2: Убедиться, что тест падает**

Run: `npx vitest run tests/cutscenes.test.ts`
Expected: FAIL — модуль `../src/data/cutscenes` не найден.

- [x] **Step 3: Добавить типы в `src/data/types.ts`** (после `export type SleepSource = 'npc' | 'player';`):

```ts
export type CutsceneKind = 'eat' | 'sleep';
export type CutscenePlace =
  | 'npc-cafe'
  | 'own-cafe'
  | 'workshop'
  | 'npc-hotel'
  | 'own-hotel';
export type CutsceneVariant = 'snack' | 'meal' | 'tea' | 'bed' | 'bunk';

export interface CutsceneState {
  id: number;
  kind: CutsceneKind;
  place: CutscenePlace;
  variant: CutsceneVariant;
  plotId?: string;
  /** Энергия, с которой завершится месяц после сна; null для еды. */
  sleepEnergy: number | null;
}
```

- [x] **Step 4: Создать `src/data/cutscenes.ts`:**

```ts
import type { CutsceneKind, CutsceneState } from './types';

/** Длительность затемнения в начале и в конце сценки, секунды. */
export const CUTSCENE_FADE = 0.4;
export const EAT_SCENE_SECONDS = 6.4;
export const SLEEP_SCENE_SECONDS = 6.8;
/** Подземная точка, где собирается диорама спальни (вне видимости из мира). */
export const SLEEP_STAGE_ORIGIN = { x: 0, y: -46, z: -100 } as const;

export interface CutsceneCopy {
  title: string;
  reward: string;
}

type EatPlace = 'npc-cafe' | 'own-cafe' | 'workshop';
type SleepPlace = 'npc-hotel' | 'own-hotel' | 'workshop';

export function cutsceneDuration(kind: CutsceneKind): number {
  return kind === 'eat' ? EAT_SCENE_SECONDS : SLEEP_SCENE_SECONDS;
}

export function makeEatCutscene(
  place: EatPlace,
  variant: 'snack' | 'meal' | 'tea',
  plotId?: string,
): Omit<CutsceneState, 'id'> {
  return { kind: 'eat', place, variant, plotId, sleepEnergy: null };
}

export function makeSleepCutscene(
  place: SleepPlace,
  sleepEnergy: number,
  plotId?: string,
): Omit<CutsceneState, 'id'> {
  return {
    kind: 'sleep',
    place,
    variant: place === 'workshop' ? 'bunk' : 'bed',
    plotId,
    sleepEnergy,
  };
}

export function cutsceneCopy(
  cutscene: Pick<CutsceneState, 'kind' | 'place' | 'variant'>,
): CutsceneCopy {
  if (cutscene.kind === 'eat') {
    if (cutscene.place === 'npc-cafe') {
      return cutscene.variant === 'meal'
        ? { title: 'Обед в кафе «Ключ»', reward: 'Голод +100' }
        : { title: 'Перекус в кафе «Ключ»', reward: 'Голод +50' };
    }
    if (cutscene.place === 'own-cafe') {
      return cutscene.variant === 'meal'
        ? {
            title: 'Обед в своей кофейне',
            reward: 'Голод +100 · оплата вернулась в выручку',
          }
        : {
            title: 'Перекус в своей кофейне',
            reward: 'Голод +50 · оплата вернулась в выручку',
          };
    }
    return { title: 'Чай с бутербродом в мастерской', reward: 'Голод +30' };
  }
  if (cutscene.place === 'npc-hotel') {
    return { title: 'Ночь в отеле «Тихий»', reward: 'Энергия 100 · месяц завершён' };
  }
  if (cutscene.place === 'own-hotel') {
    return { title: 'Ночь в своём отеле', reward: 'Энергия 100 · месяц завершён' };
  }
  return { title: 'Ночлег в мастерской', reward: 'Энергия +60 · месяц завершён' };
}
```

- [x] **Step 5: Запустить тест**

Run: `npx vitest run tests/cutscenes.test.ts`
Expected: PASS (4 теста).

- [x] **Step 6: Коммит**

```bash
git add src/data/types.ts src/data/cutscenes.ts tests/cutscenes.test.ts
git commit -m "feat: add cutscene data and copy"
```

---

### Task 8: Стор — состояние `cutscene`, `finishCutscene`, запуск из еды и сна

**Файлы:**
- Изменить: `src/store/gameStore.ts`
- Создать: `tests/cutsceneStore.test.ts`

**Интерфейсы:**
- Использует: `CutsceneState`, `makeEatCutscene`, `makeSleepCutscene` (Task 7), `settings.cutscenes` (Task 6), `finishMonth`.
- Даёт: поле `cutscene: CutsceneState | null`; действие `finishCutscene(): void`; действия `eatNpc`, `eatAtCafe`, `eatWorkshopSnack`, `sleepNpcHotel`, `sleepAtHotel`, `sleepWorkshop` при включённых сценках закрывают оверлей и выставляют `cutscene`; для сна `finishMonth` вызывается только в `finishCutscene`.

- [x] **Step 1: Написать падающие тесты** `tests/cutsceneStore.test.ts`:

```ts
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useGame } from '../src/store/gameStore';
import { makeBusiness, makeOwnedPlot } from './fixtures';

const storage = new Map<string, string>();
const holder = globalThis as { localStorage?: unknown };
let originalStorage: unknown;

function installStorage() {
  storage.clear();
  originalStorage = holder.localStorage;
  holder.localStorage = {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => {
      storage.set(key, value);
    },
    removeItem: (key: string) => {
      storage.delete(key);
    },
  };
}

function restoreStorage() {
  if (originalStorage === undefined) delete holder.localStorage;
  else holder.localStorage = originalStorage;
}

function reset() {
  const state = useGame.getState();
  useGame.setState({
    screen: 'game',
    overlay: null,
    cutscene: null,
    dialogue: null,
    ambientSpeech: null,
    nearby: null,
    selectedPlotId: null,
    summary: null,
    summaryFinal: false,
    toasts: [],
    cycle: 1,
    cycleTime: 0,
    villageScore: 0,
    settings: { ...state.settings, cutscenes: true },
    player: {
      ...state.player,
      cash: 500,
      ap: 2,
      health: 100,
      hunger: 40,
      energy: 40,
      workedCycle: null,
      tutorialStep: 7,
      questFlags: { workshop: 'restore' },
    },
    plots: { p0: makeOwnedPlot('p0', makeBusiness('cafe')) },
  });
}

beforeEach(installStorage);
afterEach(restoreStorage);

describe('сценки в сторе', () => {
  it('еда при включённых сценках закрывает панель, эффект применяется сразу', () => {
    reset();
    useGame.setState({ overlay: 'cafe', nearby: { kind: 'npc_cafe', label: 'Кафе' } });
    useGame.getState().eatNpc('meal');
    const state = useGame.getState();
    expect(state.overlay).toBeNull();
    expect(state.nearby).toBeNull();
    expect(state.cutscene).toMatchObject({
      kind: 'eat',
      place: 'npc-cafe',
      variant: 'meal',
      sleepEnergy: null,
    });
    expect(state.player.hunger).toBe(100);
    expect(state.player.cash).toBe(460);
    useGame.getState().finishCutscene();
    expect(useGame.getState().cutscene).toBeNull();
    expect(useGame.getState().cycle).toBe(1);
    expect(useGame.getState().summary).toBeNull();
  });

  it('при выключенных сценках еда оставляет панель открытой', () => {
    reset();
    useGame.setState({
      overlay: 'cafe',
      settings: { ...useGame.getState().settings, cutscenes: false },
    });
    useGame.getState().eatNpc('snack');
    const state = useGame.getState();
    expect(state.cutscene).toBeNull();
    expect(state.overlay).toBe('cafe');
    expect(state.player.hunger).toBe(90);
  });

  it('своя кофейня и мастерская запускают свои сценки', () => {
    reset();
    useGame.setState({ overlay: 'plot' });
    useGame.getState().eatAtCafe('p0', 'snack');
    expect(useGame.getState().cutscene).toMatchObject({
      kind: 'eat',
      place: 'own-cafe',
      variant: 'snack',
      plotId: 'p0',
    });
    expect(useGame.getState().plots.p0.business?.pendingRevenue).toBe(15);
    useGame.getState().finishCutscene();

    useGame.setState({ overlay: 'workshop' });
    useGame.getState().eatWorkshopSnack();
    expect(useGame.getState().cutscene).toMatchObject({
      kind: 'eat',
      place: 'workshop',
      variant: 'tea',
    });
    expect(useGame.getState().overlay).toBeNull();
    expect(useGame.getState().player.hunger).toBe(100);
    expect(useGame.getState().player.cash).toBe(490);
    useGame.getState().finishCutscene();
    useGame.setState({ overlay: 'workshop' });
    useGame.getState().eatWorkshopSnack();
    expect(useGame.getState().cutscene).toBeNull();
  });

  it('сон в отеле откладывает finishMonth до finishCutscene', () => {
    reset();
    useGame.setState({ overlay: 'hotel' });
    useGame.getState().sleepNpcHotel();
    let state = useGame.getState();
    expect(state.cutscene).toMatchObject({
      kind: 'sleep',
      place: 'npc-hotel',
      variant: 'bed',
      sleepEnergy: 100,
    });
    expect(state.overlay).toBeNull();
    expect(state.player.cash).toBe(440);
    expect(state.cycle).toBe(1);
    expect(state.summary).toBeNull();
    useGame.getState().finishCutscene();
    state = useGame.getState();
    expect(state.cutscene).toBeNull();
    expect(state.overlay).toBe('summary');
    expect(state.cycle).toBe(2);
    expect(state.summary?.cycle).toBe(1);
    expect(state.player.ap).toBe(2);
    expect(state.player.energy).toBe(100);
  });

  it('сон в своём отеле и в мастерской передают свою энергию', () => {
    reset();
    useGame.setState({
      overlay: 'plot',
      plots: { p0: makeOwnedPlot('p0', makeBusiness('hotel')) },
    });
    useGame.getState().sleepAtHotel('p0');
    expect(useGame.getState().cutscene).toMatchObject({
      kind: 'sleep',
      place: 'own-hotel',
      plotId: 'p0',
      sleepEnergy: 100,
    });
    expect(useGame.getState().plots.p0.business?.pendingRevenue).toBe(60);
    useGame.getState().finishCutscene();
    expect(useGame.getState().cycle).toBe(2);

    reset();
    useGame.setState({
      player: { ...useGame.getState().player, energy: 30 },
    });
    useGame.getState().sleepWorkshop();
    expect(useGame.getState().cutscene).toMatchObject({
      kind: 'sleep',
      place: 'workshop',
      variant: 'bunk',
      sleepEnergy: 90,
    });
    expect(useGame.getState().overlay).toBeNull();
    useGame.getState().finishCutscene();
    expect(useGame.getState().overlay).toBe('summary');
    expect(useGame.getState().player.energy).toBe(90);
  });

  it('при выключенных сценках сон сразу открывает сводку', () => {
    reset();
    useGame.setState({
      overlay: 'hotel',
      settings: { ...useGame.getState().settings, cutscenes: false },
    });
    useGame.getState().sleepNpcHotel();
    const state = useGame.getState();
    expect(state.cutscene).toBeNull();
    expect(state.overlay).toBe('summary');
    expect(state.cycle).toBe(2);
  });

  it('advance не тикает во время сценки, а выход в меню и finishMonth её сбрасывают', () => {
    reset();
    useGame.setState({ overlay: 'cafe' });
    useGame.getState().eatNpc('snack');
    const before = useGame.getState().cycleTime;
    useGame.getState().advance(1, { moving: true, running: false, x: 0, z: -84, yaw: 0 });
    expect(useGame.getState().cycleTime).toBe(before);

    useGame.getState().finishMonth(false, 0);
    expect(useGame.getState().cutscene).toBeNull();

    reset();
    useGame.setState({ overlay: 'cafe' });
    useGame.getState().eatNpc('snack');
    useGame.getState().leaveToMenu();
    expect(useGame.getState().cutscene).toBeNull();
    expect(useGame.getState().screen).toBe('menu');
  });
});
```

- [x] **Step 2: Убедиться, что тесты падают**

Run: `npx vitest run tests/cutsceneStore.test.ts`
Expected: FAIL — `cutscene` отсутствует в состоянии, `finishCutscene` не функция.

- [x] **Step 3: Внести изменения в `src/store/gameStore.ts`:**

1. Импорты (после импорта `ambientNpcs`):
```ts
import { makeEatCutscene, makeSleepCutscene } from '../data/cutscenes';
```
и в импорт типов из `../data/types` добавить `CutsceneState,`.

2. В `GameStore` после `overlay: Overlay;`:
```ts
  cutscene: CutsceneState | null;
```
и после `closeOverlay: () => void;`:
```ts
  finishCutscene: () => void;
```

3. Рядом с `let toastCounter = 0;`:
```ts
let cutsceneCounter = 0;
```

4. Внутри `create((set, get) => { ... })` после функции `fail` добавить помощник:
```ts
  function presentCutscene(next: Omit<CutsceneState, 'id'>): void {
    cutsceneCounter += 1;
    set({
      cutscene: { ...next, id: cutsceneCounter },
      overlay: null,
      dialogue: null,
      ambientSpeech: null,
      nearby: null,
    });
  }
```

5. В начальное состояние (после `overlay: null,`) добавить `cutscene: null,`; такое же поле `cutscene: null,` добавить в `set({...})` методов `startNewGame`, `continueGame`, `leaveToMenu`, `wakeUp`, `restartAfterDeath`, `triggerDeath` и `finishMonth`.

6. `advance`: первая строка проверки:
```ts
      if (initial.screen !== 'game' || initial.overlay !== null || initial.cutscene !== null) return;
```

7. `eatNpc` — после `persist();`:
```ts
      if (state.settings.cutscenes) {
        presentCutscene(
          makeEatCutscene('npc-cafe', meal === 'snack' ? 'snack' : 'meal'),
        );
      }
```

8. `eatAtCafe` — после `persist();`:
```ts
      if (state.settings.cutscenes) {
        presentCutscene(
          makeEatCutscene('own-cafe', meal === 'snack' ? 'snack' : 'meal', plotId),
        );
      }
```

9. `eatWorkshopSnack` — после `persist();`:
```ts
      if (state.settings.cutscenes) {
        presentCutscene(makeEatCutscene('workshop', 'tea'));
      }
```

10. `sleepNpcHotel` — заменить тело после `sfx('sleep');`:
```ts
      sfx('sleep');
      if (state.settings.cutscenes) {
        presentCutscene(makeSleepCutscene('npc-hotel', 100));
        return;
      }
      get().finishMonth(true, 100);
```

11. `sleepAtHotel` — заменить тело после `sfx('sleep');`:
```ts
      sfx('sleep');
      if (state.settings.cutscenes) {
        presentCutscene(makeSleepCutscene('own-hotel', 100, plotId));
        return;
      }
      get().finishMonth(true, 100);
```

12. `sleepWorkshop` — заменить тело после `sfx('sleep');`:
```ts
      sfx('sleep');
      if (state.settings.cutscenes) {
        presentCutscene(makeSleepCutscene('workshop', energy));
        return;
      }
      get().finishMonth(true, energy);
```

13. Новое действие перед `finishMonth`:
```ts
    finishCutscene: () => {
      const current = get().cutscene;
      if (!current) return;
      set({ cutscene: null });
      if (current.sleepEnergy !== null) {
        get().finishMonth(true, current.sleepEnergy);
      }
    },
```

- [x] **Step 4: Запустить тесты**

Run: `npx vitest run tests/cutsceneStore.test.ts tests/cutscenes.test.ts tests/settings.test.ts`
Expected: PASS. Если падает из-за `persist()`/IndexedDB — убедиться, что `installStorage` подключён до вызова действий (как в `tests/ambientSpeech.test.ts`).

- [x] **Step 5: Коммит**

```bash
git add src/store/gameStore.ts tests/cutsceneStore.test.ts
git commit -m "feat: wire eat and sleep cutscenes into store"
```

---

### Task 9: Сценические позы в `CharacterRig` и якорь для чашки

**Файлы:**
- Изменить: `src/game/player/CharacterRig.ts` (экспорт типов и поз, `handAnchor`, `setStagePose`, новый `update`)
- Создать: `tests/characterRig.test.ts`

**Интерфейсы:**
- Использует: существующие группы рига `poseRoot`, `torso`, `head`, `armLeft`, `armRight`, `legLeft`, `legRight`, `torchAnchor`.
- Даёт: `export type StagePoseName = 'sit' | 'drink' | 'eat' | 'lie'`; `export interface StagePose { kind: StagePoseName; high?: boolean }`; `rig.setStagePose(pose: StagePose | null): void`; `rig.handAnchor: Group` (точка хвата в правой руке, локально `(0, -0.62, 0.1)`).

- [x] **Step 1: Написать падающий тест** `tests/characterRig.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import type { Group } from 'three';
import { CharacterRig } from '../src/game/player/CharacterRig';

interface RigInternals {
  poseRoot: Group;
  head: Group;
  armLeft: Group;
  armRight: Group;
  legLeft: Group;
  legRight: Group;
}

function internals(rig: CharacterRig): RigInternals {
  return rig as unknown as RigInternals;
}

function settle(rig: CharacterRig, frames = 120) {
  for (let i = 0; i < frames; i += 1) rig.update(0.05, 0, false);
}

describe('CharacterRig: сценические позы', () => {
  it('сидит за столом и подносит чашку ко рту', () => {
    const rig = new CharacterRig({ character: 'male' });
    const inner = internals(rig);
    expect(rig.handAnchor.parent).toBe(inner.armRight);

    rig.setStagePose({ kind: 'sit' });
    settle(rig);
    expect(inner.poseRoot.position.y).toBeCloseTo(-0.29, 2);
    expect(inner.legLeft.rotation.x).toBeCloseTo(-1.25, 2);
    expect(inner.armRight.rotation.x).toBeCloseTo(-1.12, 2);
    expect(inner.armRight.rotation.z).toBeCloseTo(-0.16, 2);

    rig.setStagePose({ kind: 'drink' });
    settle(rig, 40);
    expect(inner.armRight.rotation.x).toBeCloseTo(-2.35, 2);
    expect(inner.armRight.rotation.z).toBeCloseTo(-0.3, 2);
    expect(inner.head.rotation.x).toBeCloseTo(-0.1, 2);

    rig.setStagePose({ kind: 'eat' });
    settle(rig, 40);
    expect(inner.armRight.rotation.x).toBeCloseTo(-2.05, 2);
    expect(inner.head.rotation.x).toBeCloseTo(0.08, 2);

    rig.setStagePose({ kind: 'sit', high: true });
    settle(rig, 60);
    expect(inner.armRight.rotation.x).toBeCloseTo(-1.72, 2);
    expect(inner.armLeft.rotation.x).toBeCloseTo(-1.62, 2);
    rig.dispose();
  });

  it('возвращается к обычной позе после сценки', () => {
    const rig = new CharacterRig({ character: 'female' });
    const inner = internals(rig);
    rig.setStagePose({ kind: 'eat' });
    settle(rig);
    expect(inner.head.rotation.x).toBeCloseTo(0.08, 2);
    rig.setStagePose(null);
    settle(rig, 160);
    expect(Math.abs(inner.poseRoot.position.y)).toBeLessThan(0.03);
    expect(Math.abs(inner.armRight.rotation.x)).toBeLessThan(0.1);
    expect(Math.abs(inner.legLeft.rotation.x)).toBeLessThan(0.1);
    rig.dispose();
  });

  it('поза лежа и факел продолжают работать', () => {
    const rig = new CharacterRig({ character: 'male' });
    const inner = internals(rig);
    rig.setStagePose({ kind: 'lie' });
    settle(rig);
    expect(inner.poseRoot.rotation.x).toBeCloseTo(-Math.PI / 2, 2);
    expect(inner.poseRoot.position.y).toBeCloseTo(0.3, 2);

    rig.setStagePose(null);
    settle(rig, 160);
    rig.setLie(true);
    settle(rig, 160);
    expect(inner.poseRoot.rotation.x).toBeCloseTo(-Math.PI / 2, 2);

    rig.setLie(false);
    rig.setHoldTorch(true);
    settle(rig, 160);
    expect(inner.armRight.rotation.x).toBeLessThan(-0.8);
    rig.dispose();
  });
});
```

- [x] **Step 2: Убедиться, что тест падает**

Run: `npx vitest run tests/characterRig.test.ts`
Expected: FAIL — `rig.handAnchor`/`setStagePose` отсутствуют.

- [x] **Step 3: Добавить типы и таблицу поз в `src/game/player/CharacterRig.ts`** (после `CharacterRigOptions`):

```ts
export type StagePoseName = 'sit' | 'drink' | 'eat' | 'lie';

export interface StagePose {
  kind: StagePoseName;
  /** Сидя за высоким столиком: руки лежат выше. */
  high?: boolean;
}

interface StageTarget {
  rootY: number;
  rootZ: number;
  poseX: number;
  torsoX: number;
  headX: number;
  armLX: number;
  armLZ: number;
  armRX: number;
  armRZ: number;
  legLX: number;
  legRX: number;
}

const STAGE_POSES: Record<StagePoseName, StageTarget> = {
  sit: {
    rootY: -0.29, rootZ: -0.05, poseX: 0, torsoX: 0.05, headX: 0.04,
    armLX: -1.08, armLZ: 0.16, armRX: -1.12, armRZ: -0.16,
    legLX: -1.25, legRX: -1.25,
  },
  drink: {
    rootY: -0.29, rootZ: -0.05, poseX: 0, torsoX: 0.02, headX: -0.1,
    armLX: -1.05, armLZ: 0.16, armRX: -2.35, armRZ: -0.3,
    legLX: -1.25, legRX: -1.25,
  },
  eat: {
    rootY: -0.29, rootZ: -0.05, poseX: 0, torsoX: 0.05, headX: 0.08,
    armLX: -1.05, armLZ: 0.16, armRX: -2.05, armRZ: -0.24,
    legLX: -1.25, legRX: -1.25,
  },
  lie: {
    rootY: 0.3, rootZ: -0.05, poseX: -Math.PI * 0.5, torsoX: 0, headX: 0,
    armLX: -0.15, armLZ: -0.03, armRX: 0.15, armRZ: 0.03,
    legLX: 0.05, legRX: -0.05,
  },
};

const SIT_HIGH_ARMS = { armLX: -1.62, armRX: -1.72 };

function stageTarget(pose: StagePose): StageTarget {
  const base = STAGE_POSES[pose.kind];
  if (pose.high && pose.kind === 'sit') return { ...base, ...SIT_HIGH_ARMS };
  return base;
}
```

- [x] **Step 4: В классе `CharacterRig` добавить поля и `handAnchor`:**
  - рядом с `readonly torchAnchor = new Group();`:
```ts
  readonly handAnchor = new Group();
```
  - рядом с приватными полями `lie`, `lieAmount`, `idleTime`:
```ts
  private stagePose: StagePose | null = null;
  private stageBlend = 0;
  private stageTargetState: StageTarget = STAGE_POSES.sit;
```
  - в конструкторе после `this.armRight.add(this.torchAnchor);`:
```ts
    this.handAnchor.position.set(0, -0.62, 0.1);
    this.armRight.add(this.handAnchor);
```

- [x] **Step 5: Добавить `setStagePose` и заменить `update` целиком:**

```ts
  setStagePose(pose: StagePose | null): void {
    this.stagePose = pose;
    if (pose) this.stageTargetState = stageTarget(pose);
  }

  update(dt: number, speed: number, running: boolean): void {
    this.idleTime += dt;
    const targetLie = this.lie ? 1 : 0;
    this.lieAmount = MathUtils.damp(this.lieAmount, targetLie, 8, dt);
    this.poseRoot.rotation.x = -Math.PI * 0.5 * this.lieAmount;
    this.poseRoot.position.y = 0.3 * this.lieAmount;
    this.poseRoot.position.z = -0.05 * this.lieAmount;

    if (this.lieAmount > 0.2) {
      this.armLeft.rotation.x = MathUtils.damp(this.armLeft.rotation.x, -0.15, 8, dt);
      this.armRight.rotation.x = MathUtils.damp(this.armRight.rotation.x, 0.15, 8, dt);
      this.legLeft.rotation.x = MathUtils.damp(this.legLeft.rotation.x, 0.05, 8, dt);
      this.legRight.rotation.x = MathUtils.damp(this.legRight.rotation.x, -0.05, 8, dt);
    } else if (speed > 0.15) {
      const frequency = running ? 11.5 : 7.2;
      this.phase += dt * frequency * Math.min(1.5, 0.65 + speed / 6);
      const amplitude = running ? 0.82 : 0.52;
      this.legLeft.rotation.x = Math.sin(this.phase) * amplitude;
      this.legRight.rotation.x = -Math.sin(this.phase) * amplitude;
      this.armLeft.rotation.x = -Math.sin(this.phase) * amplitude * 0.82;
      this.armRight.rotation.x = Math.sin(this.phase) * amplitude * 0.82;
      this.torso.position.y = 1.18 + Math.abs(Math.sin(this.phase)) * 0.035;
      this.torso.rotation.x = running ? 0.13 : 0.035;
      this.head.rotation.x = running ? -0.08 : 0;
      this.armLeft.rotation.z = MathUtils.damp(this.armLeft.rotation.z, -0.03, 5, dt);
      this.armRight.rotation.z = MathUtils.damp(this.armRight.rotation.z, 0.03, 5, dt);
    } else {
      const breath = Math.sin(this.idleTime * 1.8) * 0.5 + 0.5;
      this.legLeft.rotation.x = MathUtils.damp(this.legLeft.rotation.x, 0, 8, dt);
      this.legRight.rotation.x = MathUtils.damp(this.legRight.rotation.x, 0, 8, dt);
      this.armLeft.rotation.x = MathUtils.damp(this.armLeft.rotation.x, 0.02, 6, dt);
      this.armRight.rotation.x = MathUtils.damp(this.armRight.rotation.x, -0.02, 6, dt);
      this.torso.position.y = 1.18 + breath * 0.012;
      this.torso.rotation.x = MathUtils.damp(this.torso.rotation.x, 0, 6, dt);
      this.head.rotation.y = Math.sin(this.idleTime * 0.5) * 0.06;
      this.armLeft.rotation.z = MathUtils.damp(this.armLeft.rotation.z, -0.03, 5, dt);
      this.armRight.rotation.z = MathUtils.damp(this.armRight.rotation.z, 0.03, 5, dt);
    }

    this.torchAmount = MathUtils.damp(
      this.torchAmount,
      this.holdTorch ? 1 : 0,
      9,
      dt,
    );
    if (this.torchAmount > 0.001) {
      const sway = speed > 0.15 ? Math.sin(this.phase) * 0.05 : 0;
      this.armRight.rotation.x = MathUtils.lerp(
        this.armRight.rotation.x,
        -1.05 + sway,
        this.torchAmount,
      );
      this.armRight.rotation.z = MathUtils.lerp(
        this.armRight.rotation.z,
        0.16,
        this.torchAmount,
      );
    }

    // Сценическая поза (еда, сон) плавно перекрывает обычную анимацию.
    this.stageBlend = MathUtils.damp(this.stageBlend, this.stagePose ? 1 : 0, 8, dt);
    if (this.stageBlend > 0.001) {
      const t = this.stageTargetState;
      const k = this.stageBlend;
      this.poseRoot.rotation.x = MathUtils.lerp(this.poseRoot.rotation.x, t.poseX, k);
      this.poseRoot.position.y = MathUtils.lerp(this.poseRoot.position.y, t.rootY, k);
      this.poseRoot.position.z = MathUtils.lerp(this.poseRoot.position.z, t.rootZ, k);
      this.torso.rotation.x = MathUtils.lerp(this.torso.rotation.x, t.torsoX, k);
      this.head.rotation.x = MathUtils.lerp(this.head.rotation.x, t.headX, k);
      this.head.rotation.y = MathUtils.lerp(this.head.rotation.y, 0, k);
      this.armLeft.rotation.x = MathUtils.lerp(this.armLeft.rotation.x, t.armLX, k);
      this.armLeft.rotation.z = MathUtils.lerp(this.armLeft.rotation.z, t.armLZ, k);
      this.armRight.rotation.x = MathUtils.lerp(this.armRight.rotation.x, t.armRX, k);
      this.armRight.rotation.z = MathUtils.lerp(this.armRight.rotation.z, t.armRZ, k);
      this.legLeft.rotation.x = MathUtils.lerp(this.legLeft.rotation.x, t.legLX, k);
      this.legRight.rotation.x = MathUtils.lerp(this.legRight.rotation.x, t.legRX, k);
    }

    // Компенсируем поворот руки, чтобы факел оставался вертикальным.
    this.torchAnchor.rotation.x = -this.armRight.rotation.x;
    this.torchAnchor.rotation.z = -this.armRight.rotation.z;
  }
```

- [x] **Step 6: Запустить тесты**

Run: `npx vitest run tests/characterRig.test.ts`
Expected: PASS (3 теста). Существующие тесты (`npm test`) не должны сломаться: поведение без `setStagePose` идентично прежнему.

- [x] **Step 7: Коммит**

```bash
git add src/game/player/CharacterRig.ts tests/characterRig.test.ts
git commit -m "feat: add staged character poses for cutscenes"
```

---

### Task 10: Площадки сценок (`staging.ts`) и процедурный реквизит (`props.ts`)

**Файлы:**
- Создать: `src/game/cinematics/staging.ts`
- Создать: `src/game/cinematics/props.ts`
- Создать: `tests/cinematics.test.ts`

**Интерфейсы:**
- Использует: `BUILDINGS`, `localToWorld`, `worldToLocal` из `src/data/villageLayout.ts`; `PLOT_BY_ID`, `plotLocalToWorld`; `terrainHeightAt`; `toonMaterial` из `src/game/scene/materials.ts`; `PALETTE`; `RoundedBoxGeometry`, `CylinderGeometry`, `BoxGeometry`, `SphereGeometry`, `TorusGeometry`, `ConeGeometry`, `CanvasTexture`, `Sprite`, `SpriteMaterial`.
- Даёт: `CameraKey { t; cam; look; fov }`; `EatStage { seat; table; spawnTable; spawnChair; spawnParasol; highTable; keys }`; `EAT_LIFT_WINDOWS`; `eatStageFor(place, plotId?) → EatStage | null`; `stageToWorld(seat, local) → Vector3`; `disposeObject3D(root)`; `createBistroTable(radius, topY)`, `createChair()`, `createParasol()`, `createMug(kind)`, `createFork()`, `createPlate(kind)`, `createSteam() → { group, update(t) }`.

- [x] **Step 1: Написать падающий тест** `tests/cinematics.test.ts` (только перечисленные импорты, без лишних строк):

```ts
import { describe, expect, it } from 'vitest';
import { PLOT_BY_ID } from '../src/data/plots';
import { BUILDINGS, worldToLocal } from '../src/data/villageLayout';
import {
  EAT_LIFT_WINDOWS,
  eatStageFor,
  stageToWorld,
} from '../src/game/cinematics/staging';
import { terrainHeightAt } from '../src/game/world/heightfield';

function outsideFootprint(
  origin: { x: number; z: number; rotation: number },
  point: { x: number; z: number },
  halfWidth: number,
  halfDepth: number,
  margin = 0.3,
): boolean {
  const local = worldToLocal(origin, point.x, point.z);
  return (
    Math.abs(local.x) > halfWidth + margin || Math.abs(local.z) > halfDepth + margin
  );
}

describe('staging: площадки сценки еды', () => {
  it('кафе «Ключ»: сиденье и все точки камеры вне корпуса, выше земли', () => {
    const stage = eatStageFor('npc-cafe')!;
    const def = BUILDINGS['npc-cafe'];
    expect(stage.spawnTable).toBe(false);
    expect(stage.spawnChair).toBe(false);
    expect(stage.highTable).toBe(true);
    expect(stage.keys.length).toBeGreaterThanOrEqual(4);
    const seat = { x: stage.seat.x, z: stage.seat.z };
    expect(outsideFootprint(def, seat, def.width / 2, def.depth / 2)).toBe(true);
    expect(stage.seat.y).toBeGreaterThanOrEqual(terrainHeightAt(seat.x, seat.z) - 0.1);
    for (const key of stage.keys) {
      const cam = stageToWorld(stage.seat, key.cam);
      expect(outsideFootprint(def, cam, def.width / 2, def.depth / 2)).toBe(true);
      expect(cam.y).toBeGreaterThan(terrainHeightAt(cam.x, cam.z) + 0.5);
      expect(key.fov).toBeGreaterThanOrEqual(45);
      expect(key.fov).toBeLessThanOrEqual(62);
    }
  });

  it('своя кофейня: сиденье у встроенного столика, камера перед фасадом', () => {
    const plot = PLOT_BY_ID.p0;
    const stage = eatStageFor('own-cafe', 'p0')!;
    expect(stage.spawnTable).toBe(false);
    expect(stage.spawnChair).toBe(true);
    expect(stage.highTable).toBe(false);
    const seat = { x: stage.seat.x, z: stage.seat.z };
    expect(outsideFootprint(plot, seat, 3.6, 2.4, 0.01)).toBe(true);
    for (const key of stage.keys) {
      const cam = stageToWorld(stage.seat, key.cam);
      expect(outsideFootprint(plot, cam, 3.6, 2.4)).toBe(true);
      expect(cam.y).toBeGreaterThan(terrainHeightAt(cam.x, cam.z) + 0.5);
    }
    expect(eatStageFor('own-cafe')).toBeNull();
    expect(eatStageFor('own-cafe', 'нет-такого')).toBeNull();
  });

  it('мастерская: свой столик во дворе, вне корпуса', () => {
    const stage = eatStageFor('workshop')!;
    const def = BUILDINGS.workshop;
    expect(stage.spawnTable).toBe(true);
    expect(stage.spawnChair).toBe(true);
    const seat = { x: stage.seat.x, z: stage.seat.z };
    expect(outsideFootprint(def, seat, def.width / 2, def.depth / 2)).toBe(true);
    for (const key of stage.keys) {
      const cam = stageToWorld(stage.seat, key.cam);
      expect(outsideFootprint(def, cam, def.width / 2, def.depth / 2)).toBe(true);
    }
  });

  it('окна подъёма чашки идут по возрастанию и внутри таймлайна еды', () => {
    expect(EAT_LIFT_WINDOWS.length).toBe(2);
    expect(EAT_LIFT_WINDOWS[0][0]).toBeLessThan(EAT_LIFT_WINDOWS[0][1]);
    expect(EAT_LIFT_WINDOWS[0][1]).toBeLessThan(EAT_LIFT_WINDOWS[1][0]);
    expect(EAT_LIFT_WINDOWS[1][1]).toBeLessThan(6.4 - 0.4);
  });
});
```

- [x] **Step 2: Убедиться, что тест падает**

Run: `npx vitest run tests/cinematics.test.ts`
Expected: FAIL — модуль `../src/game/cinematics/staging` не найден.

- [x] **Step 3: Создать `src/game/cinematics/staging.ts`:**

```ts
import { Vector3 } from 'three';
import { PLOT_BY_ID, plotLocalToWorld } from '../../data/plots';
import { BUILDINGS, localToWorld } from '../../data/villageLayout';
import { terrainHeightAt } from '../world/heightfield';

export type EatPlace = 'npc-cafe' | 'own-cafe' | 'workshop';

export interface CameraKey {
  /** Секунды от запуска сценки. */
  t: number;
  /** Локальные координаты относительно якоря сцены (сиденья или диорамы). */
  cam: [number, number, number];
  look: [number, number, number];
  fov: number;
}

export interface EatStage {
  /** Мировая точка сиденья и направление взгляда героя (рад, вокруг Y). */
  seat: { x: number; y: number; z: number; yaw: number };
  /** Столик в локальных координатах сиденья: +Z — перед героем, y — высота столешницы. */
  table: { x: number; z: number; topY: number; radius: number };
  spawnTable: boolean;
  spawnChair: boolean;
  spawnParasol: boolean;
  highTable: boolean;
  keys: CameraKey[];
}

/** Окна, когда герой поднимает чашку/ложку (первый и второй глоток). */
export const EAT_LIFT_WINDOWS: Array<[number, number]> = [
  [1.55, 2.65],
  [4.15, 5.05],
];

/** Камера сбоку-спереди слева от героя (локальный +X). */
const EAT_KEYS_LEFT: CameraKey[] = [
  { t: 0.4, cam: [2.6, 2.0, 2.6], look: [0.05, 1.05, 0.35], fov: 52 },
  { t: 2.6, cam: [1.5, 1.55, 2.0], look: [0.02, 1.14, 0.3], fov: 49 },
  { t: 4.5, cam: [2.3, 1.6, 1.2], look: [0.0, 1.14, 0.25], fov: 49 },
  { t: 6.0, cam: [2.8, 2.05, 2.8], look: [0.05, 1.05, 0.35], fov: 52 },
];

/** Зеркальный вариант — камера справа от героя (локальный −X), для кофейни у фасада. */
const EAT_KEYS_RIGHT: CameraKey[] = EAT_KEYS_LEFT.map((key) => ({
  ...key,
  cam: [-key.cam[0], key.cam[1], key.cam[2]],
  look: [-key.look[0], key.look[1], key.look[2]],
}));

/** Перевод локальной точки сцены в мировые координаты с поворотом вокруг Y. */
export function stageToWorld(
  seat: { x: number; y: number; z: number; yaw: number },
  local: [number, number, number],
): Vector3 {
  const cos = Math.cos(seat.yaw);
  const sin = Math.sin(seat.yaw);
  return new Vector3(
    seat.x + local[0] * cos + local[2] * sin,
    seat.y + local[1],
    seat.z - local[0] * sin + local[2] * cos,
  );
}

/** yaw, при котором локальный +Z персонажа смотрит вдоль (dx, dz). */
export function headingYaw(dx: number, dz: number): number {
  return Math.atan2(dx, dz);
}

export function eatStageFor(place: EatPlace, plotId?: string): EatStage | null {
  if (place === 'npc-cafe') {
    const def = BUILDINGS['npc-cafe'];
    // Встроенный высокий столик у входа: локально (3.35, 4.6), столешница 1.16 м.
    const seatLocal = { x: 4.3, z: 4.6 };
    const world = localToWorld(def, seatLocal.x, seatLocal.z);
    return {
      seat: {
        x: world.x,
        y: terrainHeightAt(def.x, def.z),
        z: world.z,
        yaw: def.rotation + headingYaw(-1, 0),
      },
      table: { x: 0, z: 0.95, topY: 1.16, radius: 0.55 },
      spawnTable: false,
      spawnChair: false,
      spawnParasol: false,
      highTable: true,
      keys: EAT_KEYS_LEFT,
    };
  }

  if (place === 'own-cafe') {
    const plot = plotId ? PLOT_BY_ID[plotId] : undefined;
    if (!plot) return null;
    // Встроенный столик модели кофейни: локально (-2.2, 3.55), столешница 0.76 м.
    const world = plotLocalToWorld(plot, -3.2, 3.55);
    return {
      seat: {
        x: world.x,
        y: terrainHeightAt(plot.x, plot.z) + 0.02,
        z: world.z,
        yaw: plot.rotation + headingYaw(1, 0),
      },
      table: { x: 0, z: 1.0, topY: 0.76, radius: 0.46 },
      spawnTable: false,
      spawnChair: true,
      spawnParasol: false,
      highTable: false,
      keys: EAT_KEYS_RIGHT,
    };
  }

  // Мастерская: собственный столик во дворе, герой спиной к мастерской.
  const def = BUILDINGS.workshop;
  const world = localToWorld(def, 1.8, 6.4);
  return {
    seat: {
      x: world.x,
      y: terrainHeightAt(world.x, world.z),
      z: world.z,
      yaw: def.rotation + headingYaw(0, 1),
    },
    table: { x: 0, z: 0.62, topY: 0.76, radius: 0.5 },
    spawnTable: true,
    spawnChair: true,
    spawnParasol: false,
    highTable: false,
    keys: EAT_KEYS_LEFT,
  };
}
```

- [x] **Step 4: Создать `src/game/cinematics/props.ts`:**

```ts
import {
  BoxGeometry,
  CanvasTexture,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshToonMaterial,
  Object3D,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  TorusGeometry,
} from 'three';
import { toonMaterial } from '../scene/materials';
import { PALETTE } from '../scene/palette';

function part(
  geometry: CylinderGeometry | BoxGeometry | SphereGeometry | ConeGeometry | TorusGeometry,
  material: MeshToonMaterial,
  x = 0,
  y = 0,
  z = 0,
): Mesh {
  const mesh = new Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** Освобождает геометрии и материалы временного реквизита. */
export function disposeObject3D(root: Object3D): void {
  const geometries = new Set<{ dispose: () => void }>();
  const materials = new Set<{ dispose: () => void }>();
  const textures = new Set<{ dispose: () => void }>();
  root.traverse((object) => {
    const mesh = object as Mesh;
    if (mesh.geometry) geometries.add(mesh.geometry);
    const material = (mesh as Mesh).material as
      | MeshToonMaterial
      | MeshBasicMaterial
      | SpriteMaterial
      | undefined;
    if (material) {
      materials.add(material);
      const map = (material as { map?: { dispose: () => void } | null }).map;
      if (map) textures.add(map);
    }
  });
  for (const texture of textures) texture.dispose();
  for (const geometry of geometries) geometry.dispose();
  for (const material of materials) material.dispose();
  root.clear();
}

/** Круглый столик: столешница на высоте topY, ножка и основание. */
export function createBistroTable(radius = 0.5, topY = 0.76): Group {
  const group = new Group();
  const wood = toonMaterial(PALETTE.wood);
  const dark = toonMaterial(PALETTE.woodDark);
  group.add(part(new CylinderGeometry(radius, radius, 0.07, 20), wood, 0, topY - 0.035, 0));
  group.add(part(new CylinderGeometry(0.05, 0.07, topY - 0.1, 10), dark, 0, (topY - 0.1) / 2 + 0.03, 0));
  group.add(part(new CylinderGeometry(radius * 0.55, radius * 0.62, 0.06, 14), dark, 0, 0.03, 0));
  return group;
}

/** Стул: сиденье 0.42 м, спинка со стороны -Z (герой сидит лицом в +Z). */
export function createChair(): Group {
  const group = new Group();
  const wood = toonMaterial(PALETTE.wood);
  const dark = toonMaterial(PALETTE.woodDark);
  group.add(part(new BoxGeometry(0.5, 0.07, 0.48), wood, 0, 0.42, 0));
  for (const x of [-0.2, 0.2]) {
    for (const z of [-0.19, 0.19]) {
      group.add(part(new BoxGeometry(0.055, 0.4, 0.055), dark, x, 0.2, z));
    }
  }
  for (const x of [-0.2, 0.2]) {
    group.add(part(new BoxGeometry(0.055, 0.55, 0.055), dark, x, 0.72, -0.21));
  }
  group.add(part(new BoxGeometry(0.46, 0.17, 0.05), wood, 0, 0.9, -0.21));
  return group;
}

/** Складной зонт от солнца для террасы. */
export function createParasol(): Group {
  const group = new Group();
  const dark = toonMaterial(PALETTE.woodDark);
  const coral = toonMaterial(PALETTE.coral);
  const white = toonMaterial(PALETTE.wallWhite);
  const tip = toonMaterial(PALETTE.mustard);
  group.add(part(new CylinderGeometry(0.035, 0.045, 2.35, 8), dark, 0, 1.17, 0));
  group.add(part(new ConeGeometry(1.25, 0.42, 8), coral, 0, 2.32, 0));
  group.add(part(new ConeGeometry(1.05, 0.3, 8), white, 0, 2.2, 0));
  group.add(part(new SphereGeometry(0.07, 8, 6), tip, 0, 2.58, 0));
  return group;
}

/** Чашка с напитком; начало координат — на уровне стола (дно чашки). */
export function createMug(kind: 'coffee' | 'tea'): Group {
  const group = new Group();
  const body = toonMaterial(kind === 'coffee' ? PALETTE.wallWhite : PALETTE.coral);
  const drink = toonMaterial(kind === 'coffee' ? 0x4a2c1a : 0xb9772f);
  group.add(part(new CylinderGeometry(0.055, 0.046, 0.1, 14), body, 0, 0.05, 0));
  group.add(part(new CylinderGeometry(0.043, 0.043, 0.012, 14), drink, 0, 0.096, 0));
  const handle = part(new TorusGeometry(0.034, 0.012, 6, 12), body, 0.068, 0.055, 0);
  handle.rotation.y = Math.PI / 2;
  group.add(handle);
  return group;
}

/** Вилка/ложка для обеда; держится в руке. */
export function createFork(): Group {
  const group = new Group();
  const metal = toonMaterial(0xd9d2bf);
  group.add(part(new CylinderGeometry(0.011, 0.011, 0.2, 6), metal, 0, 0, 0));
  group.add(part(new BoxGeometry(0.05, 0.07, 0.014), metal, 0, 0.115, 0));
  return group;
}

/** Тарелка с едой; начало координат — на уровне стола. */
export function createPlate(kind: 'meal' | 'snack' | 'tea'): Group {
  const group = new Group();
  const plate = toonMaterial(PALETTE.wallWhite);
  group.add(part(new CylinderGeometry(0.16, 0.115, 0.022, 16), plate, 0, 0.011, 0));
  if (kind === 'meal') {
    const food = toonMaterial(0xc27a3e);
    const greens = toonMaterial(0x7fae5a);
    group.add(part(new SphereGeometry(0.09, 10, 8), food, 0, 0.045, 0));
    for (let i = 0; i < 3; i += 1) {
      const angle = (i / 3) * Math.PI * 2;
      group.add(
        part(new SphereGeometry(0.03, 6, 5), greens, Math.cos(angle) * 0.06, 0.1, Math.sin(angle) * 0.06),
      );
    }
  } else if (kind === 'snack') {
    const bun = toonMaterial(0xd99a4e);
    group.add(part(new SphereGeometry(0.075, 10, 8), bun, 0, 0.07, 0));
  } else {
    const bread = toonMaterial(0xd8b077);
    const cheese = toonMaterial(PALETTE.mustard);
    const lettuce = toonMaterial(0x7fae5a);
    group.add(part(new BoxGeometry(0.15, 0.03, 0.1), bread, 0, 0.04, 0));
    group.add(part(new BoxGeometry(0.15, 0.022, 0.1), lettuce, 0.004, 0.066, 0.002));
    group.add(part(new BoxGeometry(0.13, 0.024, 0.09), cheese, 0, 0.088, 0));
    group.add(part(new BoxGeometry(0.15, 0.03, 0.1), bread, 0, 0.114, 0));
  }
  return group;
}

function puffTexture(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const gradient = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    gradient.addColorStop(0, 'rgba(255,255,255,0.9)');
    gradient.addColorStop(0.55, 'rgba(255,255,255,0.35)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 64, 64);
  }
  return new CanvasTexture(canvas);
}

/** Лёгкий пар над едой: три мягких спрайта, всплывающих по кругу. */
export function createSteam(): { group: Group; update: (t: number) => void } {
  const group = new Group();
  const texture = puffTexture();
  const sprites: Array<{ sprite: Sprite; material: SpriteMaterial; phase: number; dx: number }> = [];
  for (let i = 0; i < 3; i += 1) {
    const material = new SpriteMaterial({
      map: texture,
      color: 0xfff4e0,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: DoubleSide,
    });
    const sprite = new Sprite(material);
    sprite.scale.setScalar(0.16);
    group.add(sprite);
    sprites.push({ sprite, material, phase: i / 3, dx: (i - 1) * 0.035 });
  }
  return {
    group,
    update: (t: number) => {
      for (const item of sprites) {
        const cycle = (t * 0.55 + item.phase) % 1;
        item.sprite.position.set(item.dx + Math.sin(cycle * 6.3) * 0.02, 0.05 + cycle * 0.34, 0);
        item.sprite.scale.setScalar(0.1 + cycle * 0.14);
        item.material.opacity = Math.sin(cycle * Math.PI) * 0.55;
      }
    },
  };
}
```

- [x] **Step 5: Запустить тесты**

Run: `npx vitest run tests/cinematics.test.ts`
Expected: PASS (4 теста).

- [x] **Step 6: Коммит**

```bash
git add src/game/cinematics/staging.ts src/game/cinematics/props.ts tests/cinematics.test.ts
git commit -m "feat: add cutscene staging and props"
```

---

### Task 11: Диорама спальни (`sleepStage.ts`) и приглушение мирового света

**Файлы:**
- Создать: `src/game/cinematics/sleepStage.ts`
- Изменить: `src/game/scene/lighting.ts` (четвёртый параметр `dim` в `update`)

**Интерфейсы:**
- Использует: `SLEEP_STAGE_ORIGIN` из `src/data/cutscenes.ts`, `toonMaterial` из `src/game/scene/materials.ts`, `PALETTE`, `CameraKey` из `./staging`, `disposeObject3D` из `./props`, three.js (`BoxGeometry`, `CanvasTexture`, `ConeGeometry`, `CylinderGeometry`, `DoubleSide`, `Group`, `Mesh`, `MeshBasicMaterial`, `MeshStandardMaterial`, `PlaneGeometry`, `PointLight`, `Sprite`, `SpriteMaterial`, `AmbientLight`, `SRGBColorSpace`, `Vector3`).
- Даёт: `SleepStage { group; origin; keys; rig; update(t, elapsed); dispose() }`; `createSleepStage(variant: 'bed' | 'bunk'): SleepStage`; `Lighting.update(t, focusX, focusZ, dim = false)`.

- [x] **Step 1: Изменить `src/game/scene/lighting.ts`:** сигнатура и конец метода `update`:

```ts
  update(t: number, focusX = 0, focusZ = -30, dim = false): void {
    // ... существующий код без изменений ...
    this.ambient.intensity = 0.08 + day * 0.18;

    if (dim) {
      // Диорама спальни: глобальный свет почти погашен, работают только
      // локальные источники комнаты.
      this.sun.intensity = 0;
      this.hemi.intensity = 0.04;
      this.hemi.color.setHex(0x33415c);
      this.hemi.groundColor.setHex(0x1a2030);
      this.ambient.intensity = 0.02;
    }
  }
```

- [x] **Step 2: Создать `src/game/cinematics/sleepStage.ts`:**

```ts
import {
  AmbientLight,
  BoxGeometry,
  CanvasTexture,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  PointLight,
  SRGBColorSpace,
  Sprite,
  SpriteMaterial,
  Vector3,
  type Material,
} from 'three';
import { SLEEP_STAGE_ORIGIN } from '../../data/cutscenes';
import { toonMaterial } from '../scene/materials';
import { PALETTE } from '../scene/palette';
import { disposeObject3D } from './props';
import type { CameraKey } from './staging';

export interface SleepStage {
  group: Group;
  origin: { x: number; y: number; z: number };
  /** Камера в локальных координатах комнаты (совпадают с мировыми до поворота). */
  keys: CameraKey[];
  /** Куда встаёт риг: лежит головой к изголовью, вдоль -Z. */
  rig: { x: number; y: number; z: number };
  update: (t: number, _elapsed: number) => void;
  dispose: () => void;
}

const SLEEP_KEYS: CameraKey[] = [
  { t: 0.4, cam: [1.55, 1.85, 3.1], look: [-0.75, 1.0, -1.75], fov: 50 },
  { t: 1.3, cam: [1.35, 1.72, 2.65], look: [-0.8, 0.98, -1.8], fov: 50 },
  { t: 2.1, cam: [1.45, 1.7, 2.6], look: [-0.8, 0.98, -1.85], fov: 50 },
  { t: 6.8, cam: [3.1, 2.55, 5.1], look: [-0.7, 0.9, -1.8], fov: 52 },
];

function smooth(a: number, b: number, x: number): number {
  const k = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
}

function nightSkyTexture(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const sky = ctx.createLinearGradient(0, 0, 0, 192);
    sky.addColorStop(0, '#0b1633');
    sky.addColorStop(0.6, '#1c3160');
    sky.addColorStop(1, '#31497a');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 256, 192);
    ctx.fillStyle = 'rgba(255, 244, 214, 0.9)';
    let seed = 17;
    for (let i = 0; i < 46; i += 1) {
      seed = (seed * 9301 + 49297) % 233280;
      const x = (seed / 233280) * 256;
      seed = (seed * 9301 + 49297) % 233280;
      const y = (seed / 233280) * 140;
      ctx.beginPath();
      ctx.arc(x, y, 0.7 + (i % 3) * 0.45, 0, Math.PI * 2);
      ctx.fill();
    }
    const halo = ctx.createRadialGradient(178, 54, 6, 178, 54, 46);
    halo.addColorStop(0, 'rgba(255, 240, 196, 0.55)');
    halo.addColorStop(1, 'rgba(255, 240, 196, 0)');
    ctx.fillStyle = halo;
    ctx.fillRect(120, 0, 120, 110);
    ctx.fillStyle = '#fff1c4';
    ctx.beginPath();
    ctx.arc(178, 54, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(214, 196, 150, 0.55)';
    ctx.beginPath();
    ctx.arc(171, 49, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(185, 60, 3.5, 0, Math.PI * 2);
    ctx.fill();
    // Дальние крыши деревни.
    ctx.fillStyle = '#0d1424';
    ctx.fillRect(0, 156, 256, 36);
    ctx.beginPath();
    ctx.moveTo(40, 156);
    ctx.lineTo(70, 128);
    ctx.lineTo(100, 156);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(150, 156);
    ctx.lineTo(184, 122);
    ctx.lineTo(218, 156);
    ctx.fill();
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

function zTexture(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.font = '700 46px Rubik, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(255, 214, 130, 0.8)';
    ctx.shadowBlur = 10;
    ctx.fillStyle = '#fff1cf';
    ctx.fillText('Z', 32, 34);
  }
  return new CanvasTexture(canvas);
}

export function createSleepStage(variant: 'bed' | 'bunk'): SleepStage {
  const group = new Group();
  group.name = 'sleep-stage';
  group.position.set(SLEEP_STAGE_ORIGIN.x, SLEEP_STAGE_ORIGIN.y, SLEEP_STAGE_ORIGIN.z);

  const box = (
    w: number,
    h: number,
    d: number,
    material: Material,
    x: number,
    y: number,
    z: number,
  ): Mesh => {
    const mesh = new Mesh(new BoxGeometry(w, h, d), material);
    mesh.position.set(x, y, z);
    group.add(mesh);
    return mesh;
  };

  const wood = toonMaterial(0x6b4630);
  const woodDark = toonMaterial(0x3f2a20);
  const floorMat = toonMaterial(0x7a5138);
  const wallMat = toonMaterial(0x4c6b5b);
  const wallDark = toonMaterial(0x263a31);
  const cream = toonMaterial(0xd9cdb2);
  const blanket = toonMaterial(variant === 'bed' ? 0x3d6f76 : 0xb57a3e);
  const blanketFold = toonMaterial(variant === 'bed' ? 0x5a929a : 0xd39a58);
  const coral = toonMaterial(PALETTE.coral);
  const gold = toonMaterial(PALETTE.mustard);
  const rug = toonMaterial(0x8a4b3c);

  // Пол, ковёр, стены, потолок, плинтус.
  box(8.2, 0.2, 9.6, floorMat, 0, -0.1, 1.35);
  box(2.8, 0.03, 2.0, rug, 0.9, 0.015, 0.7);
  box(8.2, 3.4, 0.2, wallMat, 0, 1.7, -3.4);
  box(0.2, 3.4, 9.6, wallMat, -4.0, 1.7, 1.35);
  box(0.2, 3.4, 9.6, wallMat, 4.0, 1.7, 1.35);
  box(8.2, 0.2, 9.6, wallDark, 0, 3.3, 1.35);
  box(8.0, 0.18, 0.08, woodDark, 0, 0.09, -3.26);

  // Окно с ночным небом, рама, подоконник и шторы.
  box(2.3, 1.8, 0.1, woodDark, -1.1, 2.05, -3.29);
  const skyMaterial = new MeshBasicMaterial({ map: nightSkyTexture() });
  const sky = new Mesh(new PlaneGeometry(1.9, 1.4), skyMaterial);
  sky.position.set(-1.1, 2.05, -3.23);
  group.add(sky);
  box(0.07, 1.4, 0.06, woodDark, -1.1, 2.05, -3.2);
  box(1.9, 0.07, 0.06, woodDark, -1.1, 2.05, -3.2);
  box(2.6, 0.09, 0.32, wood, -1.1, 1.24, -3.2);
  box(0.4, 1.85, 0.07, coral, -2.32, 2.02, -3.14);
  box(0.4, 1.85, 0.07, coral, 0.12, 2.02, -3.14);

  // Кровать: каркас, изголовье, матрас, подушка, одеяло с отворотом.
  box(1.5, 0.34, 2.62, woodDark, -0.9, 0.2, -1.8);
  box(1.58, 1.25, 0.12, wood, -0.9, 0.64, -3.08);
  box(1.38, 0.22, 2.44, cream, -0.9, 0.48, -1.8);
  box(0.88, 0.16, 0.44, cream, -0.9, 0.66, -2.7);
  box(1.42, 0.12, 1.6, blanket, -0.9, 0.63, -1.1);
  box(1.44, 0.07, 0.24, blanketFold, -0.9, 0.7, -1.82);

  // Тумбочка и лампа с тёплым светом.
  box(0.62, 0.56, 0.52, wood, 0.45, 0.28, -2.86);
  const lampBase = new Mesh(new CylinderGeometry(0.09, 0.11, 0.06, 12), gold);
  lampBase.position.set(0.45, 0.59, -2.86);
  group.add(lampBase);
  const lampStem = new Mesh(new CylinderGeometry(0.022, 0.022, 0.3, 8), woodDark);
  lampStem.position.set(0.45, 0.77, -2.86);
  group.add(lampStem);
  const lampMaterial = new MeshStandardMaterial({
    color: 0xffe3ad,
    emissive: 0xffc56a,
    emissiveIntensity: 1,
    roughness: 0.9,
    side: DoubleSide,
  });
  const lampShade = new Mesh(new ConeGeometry(0.24, 0.3, 14, 1, true), lampMaterial);
  lampShade.position.set(0.45, 1.0, -2.86);
  group.add(lampShade);
  const lampLight = new PointLight(0xffc477, 26, 10, 2);
  lampLight.position.set(0.45, 1.02, -2.6);
  group.add(lampLight);
  const windowLight = new PointLight(0x8fb4ff, 9, 9, 2);
  windowLight.position.set(-1.1, 2.1, -2.8);
  group.add(windowLight);
  group.add(new AmbientLight(0x5670a8, 0.35));

  // Картина на стене и мелочи варианта.
  box(0.62, 0.5, 0.05, gold, 1.9, 2.15, -3.27);
  box(0.5, 0.38, 0.06, wallDark, 1.9, 2.15, -3.26);
  if (variant === 'bunk') {
    box(0.72, 0.56, 0.62, wood, 2.7, 0.28, -2.7);
    box(0.62, 0.1, 0.02, gold, 2.7, 0.36, -2.38);
    const crate = box(0.5, 0.4, 0.5, woodDark, 3.2, 0.2, -1.9);
    crate.rotation.y = 0.3;
  } else {
    box(0.5, 0.06, 0.26, coral, -0.3, 0.04, -0.7);
    box(0.5, 0.06, 0.26, coral, -0.3, 0.04, -0.4);
  }

  // «Z» над головой спящего.
  const zLocal = new Vector3(-0.55, 1.28, -2.5);
  const zTex = zTexture();
  const zSprites = [0, 1, 2].map((i) => {
    const material = new SpriteMaterial({
      map: zTex,
      color: 0xfff1cf,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const sprite = new Sprite(material);
    sprite.visible = false;
    group.add(sprite);
    return { sprite, material, phase: i / 3, dx: (i - 1) * 0.1 };
  });

  const update = (t: number, _elapsed: number): void => {
    const lampLevel = 1 - smooth(1.3, 2.1, t);
    lampLight.intensity = 26 * lampLevel;
    lampMaterial.emissiveIntensity = 0.12 + 0.88 * lampLevel;
    windowLight.intensity = 9 + 3 * smooth(1.3, 2.1, t);
    const show = t > 2.1 ? Math.min(1, (t - 2.1) / 0.6) : 0;
    for (const item of zSprites) {
      const cycle = ((t - 2.1) * 0.42 + item.phase + 3) % 1;
      item.sprite.visible = show > 0.01;
      item.sprite.position.set(
        zLocal.x + item.dx + Math.sin(cycle * 6.3) * 0.06,
        zLocal.y + cycle * 0.55,
        zLocal.z,
      );
      item.sprite.scale.setScalar((0.22 + cycle * 0.24) * show);
      item.material.opacity = Math.sin(cycle * Math.PI) * show;
    }
  };
  update(0, 0);

  return {
    group,
    origin: { x: SLEEP_STAGE_ORIGIN.x, y: SLEEP_STAGE_ORIGIN.y, z: SLEEP_STAGE_ORIGIN.z },
    keys: SLEEP_KEYS,
    rig: { x: -0.9, y: 0.36, z: -1.0 },
    update,
    dispose: () => {
      disposeObject3D(group);
    },
  };
}
```

- [x] **Step 3: Проверка типов и коммит**

Run: `npx tsc --noEmit && npm test`
Expected: чисто, все тесты зелёные.

```bash
git add src/game/cinematics/sleepStage.ts src/game/scene/lighting.ts
git commit -m "feat: add sleep diorama stage and light dimming"
```

---

### Task 12: `CutsceneDirector`, интеграция в `Game`, `App`, `GameView` и оверлей сценки

**Файлы:**
- Создать: `src/game/cinematics/CutsceneDirector.ts`
- Создать: `src/ui/CutsceneOverlay.tsx`
- Заменить целиком: `src/ui/GameView.tsx`
- Изменить: `src/game/Game.ts`, `src/App.tsx`, `src/styles.css` (блок `/* ===== 1.0: сценки ===== */`)

**Интерфейсы:**
- Использует: `CutsceneState`, `cutsceneDuration`, `CUTSCENE_FADE`, `EAT_SCENE_SECONDS`, `SLEEP_SCENE_SECONDS`, `cutsceneCopy`; `eatStageFor`, `stageToWorld`, `EAT_LIFT_WINDOWS`, `CameraKey`; реквизит из `props.ts`; `createSleepStage`; `CharacterRig.setStagePose`, `handAnchor`.
- Даёт: `CutsceneDirector` с `play(cutscene): boolean`, `update(dt)`, `cancel()`, `completeNow()`, `isActive()`, `isSleeping()`, `getState()`, `dispose()`; `CutsceneOverlay({ cutscene })`; в `__VALLEY_SCENE__` — `getCutscene()` и `skipCutscene()`.

- [x] **Step 1: Создать `src/game/cinematics/CutsceneDirector.ts`:**

```ts
import {
  CatmullRomCurve3,
  MathUtils,
  Vector3,
  type Group,
  type Object3D,
  type PerspectiveCamera,
  type Scene,
} from 'three';
import {
  CUTSCENE_FADE,
  EAT_SCENE_SECONDS,
  SLEEP_SCENE_SECONDS,
  cutsceneDuration,
} from '../../data/cutscenes';
import type { CutsceneKind, CutscenePlace, CutsceneState } from '../../data/types';
import type { CharacterRig } from '../player/CharacterRig';
import {
  createBistroTable,
  createChair,
  createFork,
  createMug,
  createParasol,
  createPlate,
  createSteam,
  disposeObject3D,
} from './props';
import { createSleepStage, type SleepStage } from './sleepStage';
import {
  EAT_LIFT_WINDOWS,
  eatStageFor,
  stageToWorld,
  type CameraKey,
  type EatStage,
} from './staging';

const BASE_FOV = 55;

interface Anchor {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

interface EatRuntime {
  stage: EatStage;
  root: Group;
  held: Object3D;
  steam: { group: Group; update: (t: number) => void };
  keys: CameraKey[];
  camCurve: CatmullRomCurve3;
  lookCurve: CatmullRomCurve3;
  variant: CutsceneState['variant'];
}

interface SleepRuntime {
  stage: SleepStage;
  keys: CameraKey[];
  camCurve: CatmullRomCurve3;
  lookCurve: CatmullRomCurve3;
}

function buildCurve(
  keys: CameraKey[],
  pick: (key: CameraKey) => [number, number, number],
  origin: Anchor,
): CatmullRomCurve3 {
  return new CatmullRomCurve3(
    keys.map((key) => stageToWorld(origin, pick(key))),
    false,
    'centripetal',
  );
}

export interface CutsceneDebugState {
  kind: CutsceneKind;
  place: CutscenePlace;
  elapsed: number;
  duration: number;
  phase: 'fade-in' | 'scene' | 'fade-out';
}

export class CutsceneDirector {
  private active: CutsceneState | null = null;
  private elapsed = 0;
  private eat: EatRuntime | null = null;
  private sleep: SleepRuntime | null = null;
  private readonly savedPos = new Vector3();
  private savedYaw = 0;
  private savedFov = BASE_FOV;

  constructor(
    private readonly scene: Scene,
    private readonly camera: PerspectiveCamera,
    private readonly rig: CharacterRig,
    private readonly onComplete: () => void,
  ) {}

  isActive(): boolean {
    return this.active !== null;
  }

  isSleeping(): boolean {
    return this.sleep !== null;
  }

  play(cutscene: CutsceneState): boolean {
    this.cancel();
    this.savedPos.copy(this.rig.root.position);
    this.savedYaw = this.rig.root.rotation.y;
    this.savedFov = this.camera.fov;

    if (cutscene.kind === 'eat') {
      const place =
        cutscene.place === 'own-cafe'
          ? 'own-cafe'
          : cutscene.place === 'npc-cafe'
            ? 'npc-cafe'
            : 'workshop';
      const stage = eatStageFor(place, cutscene.plotId);
      if (!stage) return false;
      this.eat = this.buildEat(cutscene, stage);
      this.rig.root.position.set(stage.seat.x, stage.seat.y, stage.seat.z);
      this.rig.root.rotation.y = stage.seat.yaw;
      this.rig.setStagePose({ kind: 'sit', high: stage.highTable });
      this.active = cutscene;
      this.elapsed = 0;
      this.applyCamera(this.eat.keys, this.eat.camCurve, this.eat.lookCurve, 0);
      return true;
    }

    const stage = createSleepStage(cutscene.variant === 'bunk' ? 'bunk' : 'bed');
    this.scene.add(stage.group);
    const origin: Anchor = { ...stage.origin, yaw: 0 };
    this.sleep = {
      stage,
      keys: stage.keys,
      camCurve: buildCurve(stage.keys, (key) => key.cam, origin),
      lookCurve: buildCurve(stage.keys, (key) => key.look, origin),
    };
    this.rig.root.position.set(
      stage.origin.x + stage.rig.x,
      stage.origin.y + stage.rig.y,
      stage.origin.z + stage.rig.z,
    );
    this.rig.root.rotation.y = 0;
    this.rig.setStagePose({ kind: 'lie' });
    this.active = cutscene;
    this.elapsed = 0;
    this.applyCamera(this.sleep.keys, this.sleep.camCurve, this.sleep.lookCurve, 0);
    return true;
  }

  update(dt: number): void {
    if (!this.active) return;
    this.elapsed += dt;
    const t = this.elapsed;

    if (this.eat) {
      const eat = this.eat;
      this.applyCamera(eat.keys, eat.camCurve, eat.lookCurve, t);
      const lifting = EAT_LIFT_WINDOWS.some(([from, to]) => t >= from && t <= to);
      const action = eat.variant === 'meal' ? 'eat' : 'drink';
      this.rig.setStagePose({
        kind: lifting ? action : 'sit',
        high: eat.stage.highTable,
      });
      eat.steam.update(t);
      if (t >= EAT_SCENE_SECONDS) this.completeNow();
      return;
    }

    if (this.sleep) {
      const sleep = this.sleep;
      this.applyCamera(sleep.keys, sleep.camCurve, sleep.lookCurve, t);
      sleep.stage.update(Math.min(t, SLEEP_SCENE_SECONDS), t);
      if (t >= SLEEP_SCENE_SECONDS) this.completeNow();
    }
  }

  /** Досрочно завершить сценку как по таймауту (пропуск из UI и отладки). */
  completeNow(): void {
    if (!this.active) return;
    this.cleanup();
    this.onComplete();
  }

  /** Отменить сценку без вызова onComplete (стор уже очистил cutscene). */
  cancel(): void {
    if (!this.active) return;
    this.cleanup();
  }

  getState(): CutsceneDebugState | null {
    if (!this.active) return null;
    const duration = cutsceneDuration(this.active.kind);
    const phase =
      this.elapsed < CUTSCENE_FADE
        ? 'fade-in'
        : this.elapsed >= duration - CUTSCENE_FADE
          ? 'fade-out'
          : 'scene';
    return {
      kind: this.active.kind,
      place: this.active.place,
      elapsed: this.elapsed,
      duration,
      phase,
    };
  }

  dispose(): void {
    this.cancel();
  }

  private applyCamera(
    keys: CameraKey[],
    camCurve: CatmullRomCurve3,
    lookCurve: CatmullRomCurve3,
    t: number,
  ): void {
    let index = 0;
    while (index < keys.length - 2 && t >= keys[index + 1].t) index += 1;
    const from = keys[index];
    const to = keys[index + 1] ?? from;
    const span = Math.max(0.0001, to.t - from.t);
    const raw = Math.min(1, Math.max(0, (t - from.t) / span));
    const eased = raw * raw * (3 - 2 * raw);
    const u = Math.min(1, Math.max(0, (index + eased) / (keys.length - 1)));
    const position = camCurve.getPoint(u);
    const target = lookCurve.getPoint(u);
    this.camera.position.copy(position);
    this.camera.lookAt(target);
    const fov = MathUtils.lerp(from.fov, to.fov, eased);
    if (Math.abs(this.camera.fov - fov) > 0.001) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
  }

  private buildEat(cutscene: CutsceneState, stage: EatStage): EatRuntime {
    const root = new Group();
    root.position.set(stage.seat.x, stage.seat.y, stage.seat.z);
    root.rotation.y = stage.seat.yaw;
    const tableHeight = stage.table.topY;

    if (stage.spawnTable) {
      const table = createBistroTable(stage.table.radius, tableHeight);
      table.position.set(stage.table.x, 0, stage.table.z);
      root.add(table);
    }
    if (stage.spawnChair) {
      root.add(createChair());
    }
    if (stage.spawnParasol) {
      const parasol = createParasol();
      parasol.position.set(stage.table.x, 0, stage.table.z);
      root.add(parasol);
    }

    const plateKind =
      cutscene.variant === 'meal'
        ? 'meal'
        : cutscene.variant === 'tea'
          ? 'tea'
          : 'snack';
    const plate = createPlate(plateKind);
    plate.position.set(
      stage.table.x - 0.16,
      tableHeight,
      stage.table.z - 0.08,
    );
    root.add(plate);

    if (cutscene.variant === 'meal') {
      const tableMug = createMug('coffee');
      tableMug.position.set(
        stage.table.x + 0.2,
        tableHeight,
        stage.table.z - 0.12,
      );
      root.add(tableMug);
    }

    const steam = createSteam();
    steam.group.position.set(
      stage.table.x - 0.16,
      tableHeight + 0.06,
      stage.table.z - 0.08,
    );
    root.add(steam.group);

    const held =
      cutscene.variant === 'meal'
        ? createFork()
        : createMug(cutscene.variant === 'tea' ? 'tea' : 'coffee');
    if (cutscene.variant === 'meal') {
      held.rotation.x = Math.PI * 0.5;
      held.position.set(0, -0.03, 0.05);
    } else {
      held.position.set(0, -0.075, 0.03);
    }
    this.rig.handAnchor.add(held);
    this.scene.add(root);

    const origin: Anchor = {
      x: stage.seat.x,
      y: stage.seat.y,
      z: stage.seat.z,
      yaw: stage.seat.yaw,
    };
    return {
      stage,
      root,
      held,
      steam,
      keys: stage.keys,
      variant: cutscene.variant,
      camCurve: buildCurve(stage.keys, (key) => key.cam, origin),
      lookCurve: buildCurve(stage.keys, (key) => key.look, origin),
    };
  }

  private cleanup(): void {
    this.rig.setStagePose(null);
    if (this.eat) {
      this.rig.handAnchor.remove(this.eat.held);
      disposeObject3D(this.eat.held);
      this.scene.remove(this.eat.root);
      disposeObject3D(this.eat.root);
      this.eat = null;
    }
    if (this.sleep) {
      this.scene.remove(this.sleep.stage.group);
      this.sleep.stage.dispose();
      this.sleep = null;
    }
    this.rig.root.position.copy(this.savedPos);
    this.rig.root.rotation.y = this.savedYaw;
    this.camera.fov = this.savedFov;
    this.camera.updateProjectionMatrix();
    this.active = null;
    this.elapsed = 0;
  }
}
```

- [x] **Step 2: Создать `src/ui/CutsceneOverlay.tsx`:**

```tsx
import { useEffect, useState } from 'react';
import {
  CUTSCENE_FADE,
  cutsceneCopy,
  cutsceneDuration,
} from '../data/cutscenes';
import type { CutsceneState } from '../data/types';
import { useGame } from '../store/gameStore';

export function CutsceneOverlay({ cutscene }: { cutscene: CutsceneState }) {
  const finishCutscene = useGame((state) => state.finishCutscene);
  const copy = cutsceneCopy(cutscene);
  const duration = cutsceneDuration(cutscene.kind);
  const [shaded, setShaded] = useState(true);

  useEffect(() => {
    setShaded(true);
    const reveal = window.setTimeout(
      () => setShaded(false),
      CUTSCENE_FADE * 1000,
    );
    const cover = window.setTimeout(
      () => setShaded(true),
      Math.max(CUTSCENE_FADE, duration - CUTSCENE_FADE) * 1000,
    );
    return () => {
      window.clearTimeout(reveal);
      window.clearTimeout(cover);
    };
  }, [cutscene.id, duration]);

  return (
    <div
      className={`cutscene-overlay cutscene-overlay--${cutscene.kind}`}
      data-cutscene={cutscene.kind}
      data-place={cutscene.place}
      onMouseDown={(event) => {
        event.preventDefault();
        finishCutscene();
      }}
    >
      <div className="cutscene-bars" aria-hidden="true">
        <i />
        <i />
      </div>
      <div className="cutscene-caption">
        <span className="eyebrow">
          {cutscene.kind === 'eat' ? 'Перерыв на еду' : 'Отдых'}
        </span>
        <strong>{copy.title}</strong>
        <span>{copy.reward}</span>
      </div>
      <button
        type="button"
        className="cutscene-skip"
        onMouseDown={(event) => {
          event.stopPropagation();
          event.preventDefault();
          finishCutscene();
        }}
      >
        Пропустить <kbd>Esc</kbd>
      </button>
      <div
        className={`cutscene-black ${shaded ? 'is-on' : ''}`}
        aria-hidden="true"
      />
    </div>
  );
}
```

- [x] **Step 3: Заменить `src/ui/GameView.tsx` целиком:**

```tsx
import { GameCanvas } from '../game/GameCanvas';
import { useGame } from '../store/gameStore';
import { AmbientSpeech } from './AmbientSpeech';
import { CutsceneOverlay } from './CutsceneOverlay';
import { DeathScreen } from './DeathScreen';
import { Hud } from './Hud';
import { InteractionHint } from './InteractionHint';

export function GameView() {
  const screen = useGame((state) => state.screen);
  const cutscene = useGame((state) => state.cutscene);
  return (
    <div className="game-view">
      <GameCanvas />
      {screen === 'game' && !cutscene && <Hud />}
      {screen === 'game' && !cutscene && <InteractionHint />}
      {screen === 'game' && !cutscene && <AmbientSpeech />}
      {screen === 'game' && cutscene && <CutsceneOverlay cutscene={cutscene} />}
      {screen === 'death' && <DeathScreen />}
    </div>
  );
}
```

- [x] **Step 4: Интегрировать директор в `src/game/Game.ts`:**
  1. Импорт: `import { CutsceneDirector } from './cinematics/CutsceneDirector';`
  2. Поля класса (рядом с `private readonly playerRig`): `private readonly cutsceneDirector: CutsceneDirector;` и `private lastCutsceneId = 0;`
  3. В `__VALLEY_SCENE__` (dev-блок): в тип добавить `getCutscene: () => ReturnType<CutsceneDirector['getState']>; skipCutscene: () => void;` и в объект:
```ts
        getCutscene: () => this.cutsceneDirector.getState(),
        skipCutscene: () => this.cutsceneDirector.completeNow(),
```
  4. После `this.scene.add(this.playerRig.root);` (строка ~270):
```ts
    this.cutsceneDirector = new CutsceneDirector(
      this.scene,
      this.camera,
      this.playerRig,
      () => useGame.getState().finishCutscene(),
    );
    this.lastCutsceneId = state.cutscene?.id ?? 0;
```
  5. Перед `this.unsubscribe = useGame.subscribe(...)` (после `applyQuality`) добавить:
```ts
    if (state.cutscene && !this.cutsceneDirector.play(state.cutscene)) {
      useGame.getState().finishCutscene();
    }
```
  6. В подписке `useGame.subscribe((next, previous) => { ... })` в начале тела:
```ts
      const nextCutsceneId = next.cutscene?.id ?? 0;
      if (nextCutsceneId !== this.lastCutsceneId) {
        this.lastCutsceneId = nextCutsceneId;
        this.keys.clear();
        if (next.cutscene) {
          if (!this.cutsceneDirector.play(next.cutscene)) {
            useGame.getState().finishCutscene();
          }
        } else {
          this.cutsceneDirector.cancel();
        }
      }
```
  7. В `update(dt)`:
     - начало:
```ts
    const state = useGame.getState();
    const cutsceneActive = state.cutscene !== null;
    const active = state.screen === 'game' && state.overlay === null && !cutsceneActive;
    this.cameraController.setEnabled(active);
```
     - блок позиции рига и камеры после `const after = useGame.getState();`:
```ts
    const afterCutscene = after.cutscene !== null;
    if (after.screen === 'death') {
      this.playerRig.setLie(true);
    } else {
      this.playerRig.setLie(false);
    }

    if (afterCutscene) {
      this.cutsceneDirector.update(dt);
    } else {
      this.playerRig.root.position.copy(this.controller.position);
      this.playerRig.root.rotation.y = this.controller.yaw;
    }
    this.playerRig.update(
      dt,
      after.screen === 'game' && !afterCutscene ? result.speed : 0,
      after.screen === 'game' && !afterCutscene && result.running,
    );
```
     - вызов камеры:
```ts
    if (!afterCutscene) {
      this.cameraController.update(dt, this.controller.position, this.blockers);
    }
```
     - условие пересчёта `nearby`:
```ts
      if (after.screen === 'game' && after.overlay === null && !afterCutscene) {
```
  8. В `updateSky(t, dt)`:
```ts
    this.lighting.update(
      t,
      this.controller.position.x,
      this.controller.position.z,
      this.cutsceneDirector.isSleeping(),
    );
```
и
```ts
    const current = useGame.getState();
    const torchActive =
      this.torchState.out &&
      current.screen === 'game' &&
      current.cutscene === null;
```
  9. Ввод и подсказки:
     - `onKeyDown` — первой строкой после проверки на поле ввода: `if (useGame.getState().cutscene) return;`
     - `onRequestLock`: `if (state.screen === 'game' && state.overlay === null && state.cutscene === null) { ... }`
     - `onReleaseLock`: `if (state.screen !== 'game' || state.overlay !== null || state.cutscene !== null) return;`
     - `updateLockHint`: `const active = state.screen === 'game' && state.overlay === null && state.cutscene === null;`
  10. В `dispose()`: добавить `this.cutsceneDirector.dispose();` (рядом с `this.playerRig.dispose();`).

- [x] **Step 5: Изменить `src/App.tsx`:**
  1. В `isGameplayActive`: добавить условие `state.cutscene === null &&`.
  2. В `App()`: `const cutsceneActive = useGame((state) => state.cutscene !== null);`
  3. Эффект захвата мыши:
```ts
  useEffect(() => {
    if (screen !== 'game' || overlay !== null || cutsceneActive) return;
    const timer = window.setTimeout(() => {
      document.dispatchEvent(new CustomEvent('valley:request-lock'));
    }, 0);
    return () => window.clearTimeout(timer);
  }, [screen, overlay, cutsceneActive]);
```
  4. В `onKeyDown` после `const state = useGame.getState();` и до обработки `Escape`:
```ts
      if (state.cutscene) {
        if (
          event.code === 'Escape' ||
          event.code === 'Space' ||
          event.code === 'Enter'
        ) {
          event.preventDefault();
          state.finishCutscene();
        }
        return;
      }
```

- [x] **Step 6: Дописать CSS сценок в конец `src/styles.css`:**

```css
/* ===== 1.0: сценки еды и сна ===== */
.cutscene-overlay {
  position: fixed;
  inset: 0;
  z-index: 45;
  cursor: pointer;
  user-select: none;
}

.cutscene-bars i {
  position: absolute;
  left: 0;
  right: 0;
  height: 6vh;
  background: #050806;
  pointer-events: none;
}

.cutscene-bars i:first-child {
  top: 0;
}

.cutscene-bars i:last-child {
  bottom: 0;
}

.cutscene-caption {
  position: absolute;
  left: clamp(18px, 4vw, 54px);
  bottom: calc(6vh + 18px);
  display: flex;
  flex-direction: column;
  gap: 4px;
  max-width: min(560px, 70vw);
  padding: 12px 16px;
  border: 1px solid var(--line);
  border-radius: 14px;
  background: rgba(8, 18, 13, 0.62);
  backdrop-filter: blur(8px);
}

.cutscene-caption strong {
  font-size: 16px;
}

.cutscene-caption > span:last-child {
  color: var(--gold-strong);
  font-size: 12px;
  font-weight: 600;
}

.cutscene-skip {
  position: absolute;
  right: clamp(18px, 4vw, 54px);
  bottom: calc(6vh + 22px);
  padding: 8px 12px;
  border: 1px solid rgba(244, 234, 209, 0.3);
  border-radius: 20px;
  background: rgba(8, 18, 13, 0.55);
  color: var(--cream-2);
  font-size: 11px;
}

.cutscene-skip kbd {
  margin-left: 6px;
  padding: 1px 5px;
  border: 1px solid rgba(244, 234, 209, 0.3);
  border-radius: 5px;
  font: inherit;
  font-size: 10px;
}

.cutscene-black {
  position: absolute;
  inset: 0;
  background: #050806;
  opacity: 0;
  transition: opacity 0.4s linear;
  pointer-events: none;
}

.cutscene-black.is-on {
  opacity: 1;
}

@media (max-width: 640px) {
  .cutscene-caption {
    right: 16px;
    left: 16px;
    max-width: none;
  }

  .cutscene-skip {
    display: none;
  }
}
```

- [x] **Step 7: Проверки**

Run: `npx tsc --noEmit && npm test`
Expected: чисто, юнит-тесты зелёные.

- [x] **Step 8: Визуальная калибровка сценок (обязательно, с реальным рендером)**

1. Запустить `npm run dev`. В консоли браузера: начать новую игру, выполнить `window.__VALLEY_GAME__.getState().updateSettings({ cutscenes: true })`.
2. **Кафе «Ключ»:** `openOverlay('cafe')` → «Обед». Подождать ~2.5 с, сделать скриншот. Проверить: герой сидит за высоким столиком у входа, чашка/вилка у рта, кафе и рынок в кадре, камера не внутри стойки/стены/зонта, в теле кадра нет обрезанных объектов. При необходимости подправить `EAT_KEYS_LEFT`/`EAT_KEYS_RIGHT`, `seat`/`table` в `src/game/cinematics/staging.ts` (числа, не интерфейсы) и повторить.
3. **Своя кофейня:** выставить на `p0` бизнес `cafe` (как в Task 4 Step 5, `constructionEndsCycle: null`) → `inspectPlot('p0')` → «Обед». Проверить посадку за встроенный столик, камеру перед фасадом, что камера не попадает в стену/дверь.
4. **Мастерская:** `questFlags.workshop = 'restore'`, `hunger: 40`, `openOverlay('workshop')` → «Чай с бутербродом». Проверить, что мастерская в кадре за героем, столик и стул стоят на земле, не пересекают дорожку.
5. **Отель и мастерская (сон):** `openOverlay('hotel')` → «Снять комнату и лечь спать», скриншот на ~2.8–3.5 с (лампа погасла, «Z» видны, комната читается, герой лежит на кровати под одеялом, голова на подушке); затем `sleepWorkshop` — проверить «чердачный» вариант и подпись. При необходимости подправить `SLEEP_KEYS`, `rig` или габариты кровати в `sleepStage.ts`.
6. Убедиться, что после сценки (пропуск и естественное завершение) камера и персонаж возвращаются в игровой режим, HUD снова виден, а в консоли нет ошибок.

- [x] **Step 9: Коммит**

```bash
git add src/game/cinematics/CutsceneDirector.ts src/ui/CutsceneOverlay.tsx src/ui/GameView.tsx src/game/Game.ts src/App.tsx src/styles.css
git commit -m "feat: play eat and sleep cutscenes in game"
```

---

### Task 13: E2E сценок и панели бизнеса; обновление `smoke.spec.ts`

**Файлы:**
- Изменить: `e2e/smoke.spec.ts` (строки ~210–220: еда и сон теперь идут через сценку)
- Создать: `e2e/cutscenes.spec.ts`

**Интерфейсы:**
- Использует: `window.__VALLEY_GAME__`, `window.__VALLEY_SCENE__.getCutscene()`, `window.__VALLEY_SCENE__.skipCutscene()`; UI-селекторы `.cutscene-overlay[data-cutscene="eat"|"sleep"]`, `.hud`, `dialog` сводки месяца.

- [x] **Step 1: Обновить `e2e/smoke.spec.ts`** — заменить блок еды и сна:

```ts
// было
    await openNearby(page, 'npc_cafe');
    await page.getByRole('button', { name: /Обед/ }).click();
    await page.getByRole('button', { name: 'Закрыть' }).click();

    state = await readState(page);
    expect(state.hunger).toBeGreaterThan(99.5);
    expect(state.cash).toBe(1460);

    await openNearby(page, 'npc_hotel');
    await page.getByRole('button', { name: /Снять комнату и лечь спать/ }).click();
    await expect(page.getByRole('dialog', { name: /Итоги месяца 1/ })).toBeVisible();
```

```ts
// стало
    await openNearby(page, 'npc_cafe');
    await page.getByRole('button', { name: /Обед/ }).click();
    await expect(page.locator('.cutscene-overlay[data-cutscene="eat"]')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('.cutscene-overlay')).toHaveCount(0);

    state = await readState(page);
    expect(state.hunger).toBeGreaterThan(99.5);
    expect(state.cash).toBe(1460);

    await openNearby(page, 'npc_hotel');
    await page.getByRole('button', { name: /Снять комнату и лечь спать/ }).click();
    await expect(page.locator('.cutscene-overlay[data-cutscene="sleep"]')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: /Итоги месяца 1/ })).toBeVisible();
```

- [x] **Step 2: Создать `e2e/cutscenes.spec.ts`:**

```ts
import { expect, test, type Page } from '@playwright/test';

declare global {
  interface Window {
    __VALLEY_GAME__?: { getState: () => any; setState: (partial: any) => void };
    __VALLEY_SCENE__?: {
      getStats: () => { assetsLoaded: number };
      getCutscene: () => {
        kind: string;
        place: string;
        elapsed: number;
        duration: number;
        phase: string;
      } | null;
      skipCutscene: () => void;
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

async function startNewGame(page: Page) {
  await page.getByRole('button', { name: 'Новая игра' }).click();
  await page.getByLabel('Имя персонажа').fill('Тестер');
  await page.getByRole('button', { name: 'Приехать в деревню' }).click();
  await expect(page.locator('.hud')).toBeVisible();
}

async function waitForScene(page: Page) {
  await page.waitForFunction(
    () => (window.__VALLEY_SCENE__?.getStats().assetsLoaded ?? 0) > 0,
    undefined,
    { timeout: 30_000 },
  );
}

test.describe('Сценки и панель бизнеса 1.0', () => {
  test('панель бизнеса: прогноз, причины недоступности, сотрудник и цена', async ({ page }) => {
    await resetStorage(page);
    await startNewGame(page);
    await page.evaluate(() => {
      const store = window.__VALLEY_GAME__!;
      const cur = store.getState();
      const business = {
        type: 'cafe',
        level: 1,
        condition: 80,
        employee: false,
        priceLevel: 'normal',
        open: true,
        constructionEndsCycle: null,
        revenueLastCycle: 420,
        expensesLastCycle: 180,
        pendingRevenue: 0,
        priceChangedCycle: null,
        shiftBonus: false,
      };
      store.setState({
        player: { ...cur.player, cash: 800, ap: 0, hunger: 15, energy: 100 },
        plots: {
          ...cur.plots,
          p0: { ...cur.plots.p0, ownerId: cur.player.id, business },
        },
        villageScore: 2,
      });
      store.getState().inspectPlot('p0');
    });
    const panel = page.locator('.overlay-panel');
    await expect(panel).toBeVisible();
    await expect(
      panel.getByRole('heading', { name: /Кофейня · участок №1/ }),
    ).toBeVisible();
    await expect(panel.getByText('Прогноз на конец месяца')).toBeVisible();
    await expect(panel.getByText('Бонус от партнёра')).toBeVisible();
    await expect(
      panel.getByText('Работает вполсилы: без сотрудника выручка вдвое меньше.'),
    ).toBeVisible();
    await expect(panel.getByText(/Голод ниже 20/)).toBeVisible();

    const upgrade = panel.getByRole('button', { name: /Улучшить до уровня 2/ });
    await expect(upgrade).toBeDisabled();
    await expect(panel.getByText(/Нужно 1 AP/).first()).toBeVisible();

    await panel.getByRole('button', { name: /Нанять сотрудника/ }).click();
    await expect(
      panel.getByText('Работает полный день — покупатели идут.'),
    ).toBeVisible();

    await panel.getByRole('button', { name: /Высокая/ }).click();
    await expect(
      panel.getByText('Цены уже меняли в этом месяце. Следующее изменение — после итогов.'),
    ).toBeVisible();

    const business = await page.evaluate(
      () => window.__VALLEY_GAME__!.getState().plots.p0.business,
    );
    expect(business.employee).toBe(true);
    expect(business.priceLevel).toBe('high');
  });

  test('сценка еды: запускается, пропускается с Esc, эффект сохраняется', async ({ page }) => {
    await resetStorage(page);
    await startNewGame(page);
    await waitForScene(page);
    await page.evaluate(() => {
      const store = window.__VALLEY_GAME__!;
      const cur = store.getState();
      store.setState({ player: { ...cur.player, hunger: 40, cash: 500 } });
      store.getState().openOverlay('cafe');
    });
    await page.getByRole('button', { name: /Обед/ }).click();
    const overlay = page.locator('.cutscene-overlay[data-cutscene="eat"]');
    await expect(overlay).toBeVisible();
    await expect(page.locator('.hud')).toHaveCount(0);
    await expect(overlay).toContainText('Обед в кафе «Ключ»');
    await expect(overlay).toContainText('Голод +100');
    const mid = await page.evaluate(() => window.__VALLEY_SCENE__!.getCutscene());
    expect(mid?.kind).toBe('eat');
    expect(mid?.place).toBe('npc-cafe');

    await page.keyboard.press('Escape');
    await expect(overlay).toHaveCount(0);
    await expect(page.locator('.hud')).toBeVisible();
    const state = await page.evaluate(() => {
      const s = window.__VALLEY_GAME__!.getState();
      return {
        hunger: s.player.hunger,
        cash: s.player.cash,
        cutscene: s.cutscene,
        overlay: s.overlay,
      };
    });
    expect(state.hunger).toBe(100);
    expect(state.cash).toBe(460);
    expect(state.cutscene).toBeNull();
    expect(state.overlay).toBeNull();

    await page.evaluate(() => {
      const store = window.__VALLEY_GAME__!;
      store.getState().updateSettings({ cutscenes: false });
      const cur = store.getState();
      store.setState({ player: { ...cur.player, hunger: 40, cash: 500 } });
      store.getState().openOverlay('cafe');
    });
    await page.getByRole('button', { name: /Перекус/ }).click();
    await expect(page.locator('.cutscene-overlay')).toHaveCount(0);
    await expect(page.locator('.overlay-panel')).toBeVisible();
    const hunger = await page.evaluate(
      () => window.__VALLEY_GAME__!.getState().player.hunger,
    );
    expect(hunger).toBe(90);
  });

  test('сценка ночёвки: доходит до конца и открывает сводку месяца', async ({ page }) => {
    test.setTimeout(120_000);
    await resetStorage(page);
    await startNewGame(page);
    await waitForScene(page);
    await page.evaluate(() => {
      const store = window.__VALLEY_GAME__!;
      const cur = store.getState();
      store.setState({ player: { ...cur.player, cash: 500, energy: 35 } });
      store.getState().openOverlay('hotel');
    });
    await page.getByRole('button', { name: /Снять комнату и лечь спать/ }).click();
    const overlay = page.locator('.cutscene-overlay[data-cutscene="sleep"]');
    await expect(overlay).toBeVisible();
    await expect(overlay).toContainText('Ночь в отеле «Тихий»');
    await expect(page.getByRole('dialog', { name: /Итоги месяца 1/ })).toHaveCount(0);
    const mid = await page.evaluate(() => window.__VALLEY_SCENE__!.getCutscene());
    expect(mid?.kind).toBe('sleep');
    expect(mid?.place).toBe('npc-hotel');

    // Досматриваем сценку без пропуска: сводка появляется сама.
    await expect(page.getByRole('dialog', { name: /Итоги месяца 1/ })).toBeVisible({
      timeout: 20_000,
    });
    await expect(overlay).toHaveCount(0);
    const state = await page.evaluate(() => {
      const s = window.__VALLEY_GAME__!.getState();
      return {
        cycle: s.cycle,
        ap: s.player.ap,
        energy: s.player.energy,
        cash: s.player.cash,
        cutscene: s.cutscene,
      };
    });
    expect(state.cycle).toBe(2);
    expect(state.ap).toBe(2);
    expect(state.energy).toBe(100);
    expect(state.cash).toBe(640);
    expect(state.cutscene).toBeNull();
  });
});
```

- [x] **Step 3: Запустить e2e-сценарии**

Run: `npx playwright test e2e/cutscenes.spec.ts e2e/smoke.spec.ts`
Expected: все тесты PASS. Если сценка сна не доходит до конца за 20 с — проверить, что `CutsceneDirector.update` вызывается в `Game.update` (см. Task 12) и что `useGame.getState().cutscene` очищается в `finishCutscene`.

- [x] **Step 4: Коммит**

```bash
git add e2e/smoke.spec.ts e2e/cutscenes.spec.ts
git commit -m "test: cover eat and sleep cutscenes and business forecast"
```

---

# Часть III. 3D-меню с пролётом

### Task 14: Маршрут пролёта и время суток (`flyover.ts`)

**Файлы:**
- Создать: `src/game/menu/flyover.ts`
- Создать: `tests/flyover.test.ts`

**Интерфейсы:**
- Использует: `CatmullRomCurve3`, `Vector3` из `three`; `terrainHeightAt` из `src/game/world/heightfield.ts`.
- Даёт: `FlyoverWaypoint`, `FLYOVER_LOOP_SECONDS = 75`, `FLYOVER_FOV = 55`, `FLYOVER_WAYPOINTS` (10 точек), `flyoverAt(elapsedSeconds) → { position, target, fov, dayPhase, u, waypointIndex, waypointId, waypointTitle }`.

- [x] **Step 1: Написать падающий тест** `tests/flyover.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import {
  FLYOVER_LOOP_SECONDS,
  FLYOVER_WAYPOINTS,
  flyoverAt,
} from '../src/game/menu/flyover';
import { terrainHeightAt } from '../src/game/world/heightfield';

describe('flyover: маршрут главного меню', () => {
  it('10 точек, положительные длительности, сумма 75 секунд', () => {
    expect(FLYOVER_WAYPOINTS).toHaveLength(10);
    expect(new Set(FLYOVER_WAYPOINTS.map((p) => p.id)).size).toBe(10);
    const total = FLYOVER_WAYPOINTS.reduce((sum, p) => sum + p.duration, 0);
    expect(total).toBe(FLYOVER_LOOP_SECONDS);
    expect(FLYOVER_LOOP_SECONDS).toBe(75);
    for (const point of FLYOVER_WAYPOINTS) {
      expect(point.duration).toBeGreaterThan(0);
      expect(point.title.length).toBeGreaterThan(3);
    }
  });

  it('в ключевые моменты камера, цель и фаза суток совпадают с точками', () => {
    let t = 0;
    FLYOVER_WAYPOINTS.forEach((waypoint, index) => {
      if (index > 0) t += waypoint.duration;
      const sample = flyoverAt(t);
      expect(sample.position.distanceTo(new Vector3(...waypoint.cam))).toBeLessThan(1e-3);
      expect(sample.target.distanceTo(new Vector3(...waypoint.look))).toBeLessThan(1e-3);
      expect(sample.dayPhase).toBeCloseTo(((waypoint.time % 1) + 1) % 1, 3);
      expect(sample.waypointId).toBe(waypoint.id);
      expect(sample.waypointTitle).toBe(waypoint.title);
    });
  });

  it('цикл замкнут: начало, конец и отрицательное время согласованы', () => {
    const start = flyoverAt(0);
    const loop = flyoverAt(FLYOVER_LOOP_SECONDS);
    const end = flyoverAt(FLYOVER_LOOP_SECONDS - 0.001);
    expect(loop.position.distanceTo(start.position)).toBeLessThan(1e-6);
    expect(loop.dayPhase).toBeCloseTo(start.dayPhase, 6);
    expect(end.position.distanceTo(start.position)).toBeLessThan(0.5);
    const negative = flyoverAt(-1);
    const wrapped = flyoverAt(FLYOVER_LOOP_SECONDS - 1);
    expect(negative.position.distanceTo(wrapped.position)).toBeLessThan(1e-6);
    expect(negative.dayPhase).toBeCloseTo(wrapped.dayPhase, 6);
  });

  it('параметр u растёт монотонно, а фаза суток за цикл прибавляет ровно 1', () => {
    let previousU = -1;
    let phase = flyoverAt(0).dayPhase;
    let phaseSum = 0;
    let previousPhase = phase;
    for (let t = 0; t < FLYOVER_LOOP_SECONDS - 0.05; t += 0.1) {
      const sample = flyoverAt(t);
      expect(sample.u).toBeGreaterThanOrEqual(previousU);
      previousU = sample.u;
      phase = sample.dayPhase;
      const delta = ((phase - previousPhase) % 1 + 1) % 1;
      phaseSum += delta;
      previousPhase = phase;
    }
    const last = flyoverAt(FLYOVER_LOOP_SECONDS - 0.05);
    phaseSum += ((last.dayPhase - previousPhase) % 1 + 1) % 1;
    expect(phaseSum).toBeCloseTo(1, 2);
  });

  it('камера всегда выше рельефа, FOV в разумных пределах, цель не совпадает с камерой', () => {
    for (let t = 0; t < FLYOVER_LOOP_SECONDS; t += 0.5) {
      const sample = flyoverAt(t);
      expect(sample.position.y).toBeGreaterThan(
        terrainHeightAt(sample.position.x, sample.position.z) + 2,
      );
      expect(sample.fov).toBeGreaterThanOrEqual(45);
      expect(sample.fov).toBeLessThanOrEqual(62);
      expect(sample.position.distanceTo(sample.target)).toBeGreaterThan(5);
    }
  });
});
```

- [x] **Step 2: Убедиться, что тест падает**

Run: `npx vitest run tests/flyover.test.ts`
Expected: FAIL — модуль не найден.

- [x] **Step 3: Создать `src/game/menu/flyover.ts`:**

```ts
import { CatmullRomCurve3, Vector3 } from 'three';
import { terrainHeightAt } from '../world/heightfield';

export interface FlyoverWaypoint {
  id: string;
  title: string;
  /** Абсолютная позиция камеры. */
  cam: [number, number, number];
  /** Точка, куда смотрит камера. */
  look: [number, number, number];
  /** Секунды от предыдущей точки до этой (у первой — замыкающий сегмент). */
  duration: number;
  /** Фаза суток 0..1 в этой точке; за цикл прибавляется ровно 1. */
  time: number;
  fov?: number;
}

export const FLYOVER_LOOP_SECONDS = 75;
export const FLYOVER_FOV = 55;

function above(x: number, z: number, height: number): [number, number, number] {
  return [x, terrainHeightAt(x, z) + height, z];
}

export const FLYOVER_WAYPOINTS: FlyoverWaypoint[] = [
  {
    id: 'workshop',
    title: 'Двор мастерской',
    cam: above(-40, -68, 7.5),
    look: above(-58, -84, 3.2),
    duration: 6,
    time: 0.02,
  },
  {
    id: 'square',
    title: 'Площадь и ратуша',
    cam: above(14, -30, 9.5),
    look: above(-3, -72, 2.8),
    duration: 8,
    time: 0.09,
  },
  {
    id: 'hotel-clinic',
    title: 'Отель и клиника',
    cam: above(4, -12, 10),
    look: above(19, -46, 3.2),
    duration: 8,
    time: 0.17,
  },
  {
    id: 'cafe-market',
    title: 'Кафе и рынок',
    cam: above(33, 9, 8),
    look: above(46.5, -4.5, 2.8),
    duration: 8,
    time: 0.27,
  },
  {
    id: 'bridge',
    title: 'Мост через реку',
    cam: above(35, 18.5, 6),
    look: [58, 2.6, 15.5],
    duration: 7,
    time: 0.35,
  },
  {
    id: 'lake-sunset',
    title: 'Озеро на закате',
    cam: above(-28, 86, 9),
    look: [-80, 1.2, 88],
    duration: 9,
    time: 0.4,
  },
  {
    id: 'valley-panorama',
    title: 'Панорама долины',
    cam: above(-18, 70, 34),
    look: above(2, -52, 2),
    duration: 8,
    time: 0.46,
  },
  {
    id: 'square-night',
    title: 'Ночная площадь',
    cam: above(9, -36, 7),
    look: above(-4, -74, 3),
    duration: 7,
    time: 0.6,
  },
  {
    id: 'moon-valley',
    title: 'Лунная долина',
    cam: above(-22, 24, 24),
    look: above(8, -58, 4),
    duration: 7,
    time: 0.74,
  },
  {
    id: 'workshop-dawn',
    title: 'Рассвет над мастерской',
    cam: above(-38, -66, 10),
    look: above(-58, -84, 3.5),
    duration: 7,
    time: 0.93,
  },
];

interface FlyoverTables {
  count: number;
  timeX: number[];
  uY: number[];
  phaseY: number[];
  fovY: number[];
  camCurve: CatmullRomCurve3;
  lookCurve: CatmullRomCurve3;
}

function buildTables(): FlyoverTables {
  const points = FLYOVER_WAYPOINTS;
  const count = points.length;
  const starts: number[] = [0];
  for (let i = 1; i < count; i += 1) {
    starts.push(starts[i - 1] + points[i].duration);
  }
  const total = starts[count - 1] + points[0].duration;
  const camPoints = points.map((p) => new Vector3(...p.cam));
  const lookPoints = points.map((p) => new Vector3(...p.look));
  return {
    count,
    timeX: [...starts, total],
    uY: [...points.map((_, i) => i / count), 1],
    phaseY: [...points.map((p) => p.time), points[0].time + 1],
    fovY: [
      ...points.map((p) => p.fov ?? FLYOVER_FOV),
      points[0].fov ?? FLYOVER_FOV,
    ],
    camCurve: new CatmullRomCurve3(camPoints, true, 'centripetal'),
    lookCurve: new CatmullRomCurve3(lookPoints, true, 'centripetal'),
  };
}

const TABLES = buildTables();

/** Монотонный кубический Эрмит (Фрич—Карлсон): без выбросов и с непрерывной скоростью. */
function pchip(xs: number[], ys: number[], x: number): number {
  const n = xs.length;
  const h: number[] = [];
  const delta: number[] = [];
  for (let i = 0; i < n - 1; i += 1) {
    h.push(xs[i + 1] - xs[i]);
    delta.push((ys[i + 1] - ys[i]) / h[i]);
  }
  const m: number[] = new Array<number>(n).fill(0);
  m[0] = delta[0];
  m[n - 1] = delta[n - 2];
  for (let i = 1; i < n - 1; i += 1) {
    if (delta[i - 1] * delta[i] <= 0) {
      m[i] = 0;
    } else {
      const w1 = 2 * h[i] + h[i - 1];
      const w2 = h[i] + 2 * h[i - 1];
      m[i] = (w1 + w2) / (w1 / delta[i - 1] + w2 / delta[i]);
    }
  }
  let i = 0;
  while (i < n - 2 && x > xs[i + 1]) i += 1;
  const t = Math.min(1, Math.max(0, (x - xs[i]) / h[i]));
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    (2 * t3 - 3 * t2 + 1) * ys[i] +
    (t3 - 2 * t2 + t) * h[i] * m[i] +
    (-2 * t3 + 3 * t2) * ys[i + 1] +
    (t3 - t2) * h[i] * m[i + 1]
  );
}

export interface FlyoverSample {
  position: Vector3;
  target: Vector3;
  fov: number;
  dayPhase: number;
  u: number;
  waypointIndex: number;
  waypointId: string;
  waypointTitle: string;
}

export function flyoverAt(elapsedSeconds: number): FlyoverSample {
  const loop =
    ((elapsedSeconds % FLYOVER_LOOP_SECONDS) + FLYOVER_LOOP_SECONDS) %
    FLYOVER_LOOP_SECONDS;
  const u = Math.min(
    1 - 1e-9,
    Math.max(0, pchip(TABLES.timeX, TABLES.uY, loop)),
  );
  const rawPhase = pchip(TABLES.timeX, TABLES.phaseY, loop);
  const dayPhase = ((rawPhase % 1) + 1) % 1;
  const fov = pchip(TABLES.timeX, TABLES.fovY, loop);
  let waypointIndex = 0;
  for (let i = 0; i < TABLES.count; i += 1) {
    if (loop >= TABLES.timeX[i]) waypointIndex = i;
  }
  const waypoint = FLYOVER_WAYPOINTS[waypointIndex];
  return {
    position: TABLES.camCurve.getPoint(u),
    target: TABLES.lookCurve.getPoint(u),
    fov,
    dayPhase,
    u,
    waypointIndex,
    waypointId: waypoint.id,
    waypointTitle: waypoint.title,
  };
}
```

- [x] **Step 4: Запустить тест**

Run: `npx vitest run tests/flyover.test.ts`
Expected: PASS (5 тестов).

- [x] **Step 5: Коммит**

```bash
git add src/game/menu/flyover.ts tests/flyover.test.ts
git commit -m "feat: add menu flyover route and day cycle"
```

---

### Task 15: `MenuScene` (живой мир в меню) и `MenuBackdrop`

**Файлы:**
- Создать: `src/game/menu/MenuScene.ts`
- Создать: `src/ui/MenuBackdrop.tsx`
- Изменить: `src/ui/MainMenu.tsx` (минимально: импорт и `<MenuBackdrop />` сразу после `<div className="menu-screen">`)
- Изменить: `src/styles.css` (базовый блок `.menu-backdrop`)

**Интерфейсы:**
- Использует: `loadWorldAssets()` из `src/game/assets/worldAssets.ts`, билдеры сцены (как в `Game`), `flyoverAt`, `FLYOVER_LOOP_SECONDS` (Task 14), `qualityPreset`, `useGame`.
- Даёт: `class MenuScene { constructor(container, assets); seek(seconds); getDebugState(); dispose(); }`; `window.__VALLEY_MENU__ = { ready: boolean; seek(seconds): void; getState(): MenuSceneDebugState }` (только dev); React-компонент `MenuBackdrop` (монтирует сцену, плавно проявляет, при ошибке оставляет CSS-арт, уважает `prefers-reduced-motion`).

- [x] **Step 1: Создать `src/game/menu/MenuScene.ts`:**

```ts
import {
  ACESFilmicToneMapping,
  Clock,
  Fog,
  PerspectiveCamera,
  Scene,
  WebGLRenderer,
  type Material,
  type Mesh,
  type Points,
  type Texture,
} from 'three';
import type { QualityLevel } from '../../data/types';
import { useGame } from '../../store/gameStore';
import type { WorldAssetLibrary } from '../assets/worldAssets';
import { AmbientLife } from '../scene/ambientLife';
import { AmbientNpcs } from '../scene/ambientNpcs';
import { PlotBuildings } from '../scene/buildings';
import { createBridge } from '../scene/bridge';
import { ContactShadows } from '../scene/contactShadows';
import { SceneEnvironment } from '../scene/environment';
import { Flora } from '../scene/flora';
import { createLamps } from '../scene/lamps';
import { Lighting } from '../scene/lighting';
import { createMountains } from '../scene/mountains';
import { createNature } from '../scene/nature';
import { ParticleEffects } from '../scene/particles';
import { createPaths } from '../scene/paths';
import { createPostFX, type PostFX } from '../scene/postprocessing';
import { createPuddles, type Puddles } from '../scene/puddles';
import { qualityPreset } from '../scene/quality';
import { createRoads } from '../scene/roads';
import { nightAmount, Sky } from '../scene/sky';
import { createTerrain } from '../scene/terrain';
import { createVillage } from '../scene/village';
import { createWater } from '../scene/water';
import type { WorldPart } from '../worldTypes';
import { FLYOVER_LOOP_SECONDS, flyoverAt } from './flyover';

const FLORA_DENSITY: Record<QualityLevel, number> = {
  low: 0.4,
  medium: 1,
  high: 1.4,
};

export interface MenuSceneDebugState {
  elapsed: number;
  dayPhase: number;
  waypointId: string;
  waypointTitle: string;
  live: boolean;
}

export class MenuScene {
  private readonly container: HTMLElement;
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera: PerspectiveCamera;
  private readonly clock = new Clock();
  private readonly sky: Sky;
  private readonly lighting: Lighting;
  private readonly environment: SceneEnvironment;
  private readonly terrain: WorldPart;
  private readonly roads: WorldPart;
  private readonly paths: WorldPart;
  private readonly puddles: Puddles = createPuddles();
  private readonly effects: ParticleEffects;
  private readonly water: WorldPart;
  private readonly bridge: WorldPart;
  private readonly mountains: WorldPart;
  private readonly nature: WorldPart;
  private readonly flora: Flora;
  private readonly lamps: ReturnType<typeof createLamps>;
  private readonly village: WorldPart;
  private readonly ambientLife: AmbientLife;
  private readonly ambientNpcs: AmbientNpcs;
  private readonly buildings = new PlotBuildings();
  private readonly contactShadows: ContactShadows;
  private readonly unsubscribe: () => void;
  private readonly resizeObserver: ResizeObserver | null;
  private postfx: PostFX | null = null;
  private lastQuality: QualityLevel = 'medium';
  private elapsed = 0;
  private raf = 0;
  private disposed = false;
  private live = false;

  constructor(container: HTMLElement, assets: WorldAssetLibrary) {
    this.container = container;
    const state = useGame.getState();
    this.renderer = new WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(
      Math.max(1, container.clientWidth),
      Math.max(1, container.clientHeight),
    );
    this.renderer.shadowMap.enabled = true;
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.renderer.domElement.className = 'menu-canvas-element';
    container.appendChild(this.renderer.domElement);

    this.camera = new PerspectiveCamera(
      55,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.1,
      460,
    );

    const preset = qualityPreset(state.settings.quality);
    this.terrain = createTerrain();
    this.roads = createRoads();
    this.paths = createPaths();
    this.water = createWater();
    this.bridge = createBridge();
    this.mountains = createMountains();
    this.nature = createNature(assets);
    this.flora = new Flora(assets, {
      streamNear: preset.streamNear,
      streamFar: preset.streamFar,
    });
    this.lamps = createLamps();
    this.village = createVillage(assets);
    this.ambientLife = new AmbientLife();
    this.ambientNpcs = new AmbientNpcs();
    this.effects = new ParticleEffects(this.puddles.spots);

    this.sky = new Sky(this.scene);
    this.lighting = new Lighting(this.scene);
    this.environment = new SceneEnvironment(this.renderer, this.scene);

    this.scene.add(
      this.terrain.group,
      this.roads.group,
      this.paths.group,
      this.puddles.group,
      this.effects.group,
      this.water.group,
      this.bridge.group,
      this.mountains.group,
      this.nature.group,
      this.flora.group,
      this.lamps.group,
      this.village.group,
      this.ambientLife.group,
      this.ambientNpcs.group,
      this.buildings.root,
    );
    this.buildings.update(state.plots);
    this.ambientLife.syncBusinesses(state.plots);
    this.contactShadows = new ContactShadows([
      ...this.ambientNpcs.getContactAnchors(),
      ...this.ambientLife.getContactAnchors(),
    ]);
    this.scene.add(this.contactShadows.group);

    this.applyQuality(state.settings.quality, true);

    this.unsubscribe = useGame.subscribe((next, previous) => {
      if (next.settings.quality !== previous.settings.quality) {
        this.applyQuality(next.settings.quality);
      }
    });

    this.resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => this.onResize())
        : null;
    this.resizeObserver?.observe(container);
    window.addEventListener('resize', this.onResize);

    if (import.meta.env.DEV) {
      (
        window as Window & {
          __VALLEY_MENU__?: {
            ready: boolean;
            seek: (seconds: number) => void;
            getState: () => MenuSceneDebugState;
          };
        }
      ).__VALLEY_MENU__ = {
        ready: false,
        seek: (seconds) => this.seek(seconds),
        getState: () => this.getDebugState(),
      };
    }

    this.clock.start();
    this.loop();
  }

  seek(seconds: number): void {
    if (this.disposed) return;
    this.elapsed =
      ((seconds % FLYOVER_LOOP_SECONDS) + FLYOVER_LOOP_SECONDS) %
      FLYOVER_LOOP_SECONDS;
    this.update(0.016);
    this.renderFrame();
  }

  getDebugState(): MenuSceneDebugState {
    const sample = flyoverAt(this.elapsed);
    return {
      elapsed: this.elapsed,
      dayPhase: sample.dayPhase,
      waypointId: sample.waypointId,
      waypointTitle: sample.waypointTitle,
      live: this.live,
    };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.unsubscribe();
    this.resizeObserver?.disconnect();
    window.removeEventListener('resize', this.onResize);
    const debug = (
      window as Window & { __VALLEY_MENU__?: { ready?: boolean } }
    ).__VALLEY_MENU__;
    if (debug) debug.ready = false;
    this.postfx?.dispose();
    this.postfx = null;
    this.buildings.dispose();
    this.lamps.dispose();
    this.contactShadows.dispose();
    this.effects.dispose();
    this.sky.dispose();
    this.lighting.dispose();
    this.environment.dispose();
    this.flora.dispose();
    this.ambientLife.dispose();
    this.ambientNpcs.dispose();
    this.disposeSceneResources();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }

  private loop = (): void => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    const dt = Math.min(this.clock.getDelta(), 0.05);
    if (document.visibilityState === 'hidden') return;
    this.update(dt);
    this.renderFrame();
    if (!this.live) {
      this.live = true;
      const debug = (
        window as Window & { __VALLEY_MENU__?: { ready: boolean } }
      ).__VALLEY_MENU__;
      if (debug) debug.ready = true;
    }
  };

  private renderFrame(): void {
    this.renderer.info.reset();
    if (this.postfx) this.postfx.render();
    else this.renderer.render(this.scene, this.camera);
  }

  private update(dt: number): void {
    this.elapsed = (this.elapsed + dt) % FLYOVER_LOOP_SECONDS;
    const sample = flyoverAt(this.elapsed);
    this.camera.position.copy(sample.position);
    this.camera.lookAt(sample.target);
    if (Math.abs(this.camera.fov - sample.fov) > 0.001) {
      this.camera.fov = sample.fov;
      this.camera.updateProjectionMatrix();
    }
    const phase = sample.dayPhase;
    this.sky.update(phase, this.scene, dt);
    this.lighting.update(phase, sample.target.x, sample.target.z);
    this.environment.update(phase);
    const night = nightAmount(phase);
    this.lamps.update(night, this.elapsed);
    this.village.setNight?.(night);
    this.buildings.setNight(night);
    this.flora.update(sample.position.x, sample.position.z, dt);
    this.ambientNpcs.update(dt, this.elapsed);
    this.ambientLife.setViewer(sample.target.x, sample.target.z);
    this.ambientLife.update(dt, this.elapsed, night);
    this.water.update?.(dt);
    this.puddles.update?.(dt);
    this.nature.update?.(dt);
    this.effects.setViewport(this.renderer.domElement.height, this.camera.fov);
    this.effects.update(dt, this.elapsed);
    this.contactShadows.update();
  }

  private applyQuality(level: QualityLevel, force = false): void {
    if (!force && level === this.lastQuality) return;
    this.lastQuality = level;
    const preset = qualityPreset(level);
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.renderer.setPixelRatio(
      Math.min(window.devicePixelRatio, preset.pixelRatio),
    );
    this.renderer.shadowMap.enabled = preset.shadows;
    this.lighting.setShadowMapSize(preset.shadowMapSize);
    this.scene.traverse((object) => {
      const material = (object as Mesh).material as
        | Material
        | Material[]
        | undefined;
      if (!material) return;
      for (const item of Array.isArray(material) ? material : [material]) {
        item.needsUpdate = true;
      }
    });
    this.flora.setStreamThresholds({
      streamNear: preset.streamNear,
      streamFar: preset.streamFar,
    });
    this.flora.setDensity(FLORA_DENSITY[level]);
    this.ambientLife.setRatio(preset.ambientRatio);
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
    if (this.postfx) this.postfx.setPixelRatio(this.renderer.getPixelRatio());
    this.renderer.setSize(width, height);
    this.onResize();
  }

  private onResize = (): void => {
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.postfx?.setSize(width, height);
  };

  private disposeSceneResources(): void {
    this.scene.traverse((object) => {
      const mesh = object as Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      const material = (object as Mesh).material as
        | Material
        | Material[]
        | undefined;
      if (!material) return;
      const materials = Array.isArray(material) ? material : [material];
      for (const item of materials) {
        const shared = Boolean(
          (item as Material & { userData?: { shared?: boolean } }).userData
            ?.shared,
        );
        if (shared) continue;
        const map = (item as Material & { map?: Texture }).map;
        if (map) map.dispose();
        item.dispose();
      }
    });
    const stars = this.scene.children.find(
      (child) => (child as Points).isPoints,
    ) as Points | undefined;
    if (stars) {
      stars.geometry.dispose();
      (stars.material as Material).dispose();
    }
  }
}
```

- [x] **Step 2: Создать `src/ui/MenuBackdrop.tsx`:**

```tsx
import { useEffect, useRef, useState } from 'react';

interface MenuSceneHandle {
  dispose: () => void;
}

export function MenuBackdrop() {
  const containerRef = useRef<HTMLDivElement>(null);
  const [live, setLive] = useState(false);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const reduced =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;

    let cancelled = false;
    let scene: MenuSceneHandle | null = null;
    void (async () => {
      try {
        const [{ loadWorldAssets }, { MenuScene }] = await Promise.all([
          import('../game/assets/worldAssets'),
          import('../game/menu/MenuScene'),
        ]);
        const assets = await loadWorldAssets();
        if (cancelled) return;
        scene = new MenuScene(container, assets);
        requestAnimationFrame(() => {
          if (!cancelled) setLive(true);
        });
      } catch {
        // Нет WebGL или сцена не собралась — остаётся CSS-арт подложки.
        scene?.dispose();
        scene = null;
      }
    })();

    return () => {
      cancelled = true;
      scene?.dispose();
      scene = null;
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className={`menu-backdrop ${live ? 'is-live' : ''}`}
      aria-hidden="true"
    />
  );
}
```

- [x] **Step 3: Подключить `MenuBackdrop` в `src/ui/MainMenu.tsx`** (до Task 16 — минимально):
  - добавить `import { MenuBackdrop } from './MenuBackdrop';`
  - сразу после `<div className="menu-screen">` вставить `<MenuBackdrop />`.

- [x] **Step 4: Добавить базовые стили в конец `src/styles.css`:**

```css
/* ===== 1.0: 3D-подложка меню ===== */
.menu-backdrop {
  position: absolute;
  inset: 0;
  z-index: 1;
  overflow: hidden;
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.7s ease;
}

.menu-backdrop.is-live {
  opacity: 1;
}

.menu-backdrop canvas {
  display: block;
  width: 100%;
  height: 100%;
}
```

- [x] **Step 5: Проверка в браузере**

Run: `npm run dev`, открыть `http://127.0.0.1:5173`.
Expected: поверх старого меню появляется живой 3D-пролёт (старый текст пока читается поверх, т.к. новый UI ещё не готов); в консоли `__VALLEY_MENU__.ready === true`, `__VALLEY_MENU__.getState().live === true`; `__VALLEY_MENU__.seek(42)` переключает на закатное озеро; после нажатия «Новая игра» → «Приехать в деревню» сцена меню исчезает, игра запускается; ошибок в консоли нет. Если пролёт не появляется — проверить вкладку Console/Network (ошибка динамического импорта или WebGL).

- [x] **Step 6: Коммит**

```bash
git add src/game/menu/MenuScene.ts src/ui/MenuBackdrop.tsx src/ui/MainMenu.tsx src/styles.css
git commit -m "feat: add live 3d backdrop scene for main menu"
```

---

### Task 16: Минималистичный `MainMenu` и модалка «Как играть»

**Файлы:**
- Заменить целиком: `src/ui/MainMenu.tsx`
- Изменить: `src/styles.css` (дописать блок `/* ===== 1.0: главное меню ===== */`)

**Интерфейсы:**
- Использует: `MenuBackdrop` (Task 15), прежние стор-хуки (`saveExists`, `saveLabel`, `menuBusy`, `continueGame`, `startNewGame`, `deleteSave`, `openOverlay`), `platform`, `DURATION_OPTIONS`, `PLOT_DEFS`.
- Даёт: кнопки с доступными именами «Продолжить», «Новая игра», «Как играть», «Настройки», «Управление», «Удалить сохранение»; `.menu-tags` с «40 участков» и «5 бизнесов»; модалка `role="dialog" aria-label="Как играть"` с кнопкой «Понятно»; прежняя модалка «Новая игра» без изменений логики.

- [x] **Step 1: Заменить `src/ui/MainMenu.tsx` целиком:**

```tsx
import { useEffect, useRef, useState } from 'react';
import { DURATION_OPTIONS } from '../data/balance';
import { PLOT_DEFS } from '../data/plots';
import type { Character, DeathMode } from '../data/types';
import { platform } from '../platform';
import { useGame } from '../store/gameStore';
import { MenuBackdrop } from './MenuBackdrop';

const HOW_TO_STEPS = [
  {
    number: '01',
    title: 'Найдите Никиту',
    text: 'Он передаст письмо деда и первый задаток.',
  },
  {
    number: '02',
    title: 'Купите участок',
    text: 'Земля и недвижимость — основа вашего капитала.',
  },
  {
    number: '03',
    title: 'Постройте бизнес',
    text: 'Кофейня, магазин, отель, пекарня или бар. Наймите сотрудника.',
  },
  {
    number: '04',
    title: 'Доживите до итогов',
    text: 'Ешьте, спите и завершайте месяц. Доход придёт в конце.',
  },
];

export function MainMenu() {
  const saveExists = useGame((state) => state.saveExists);
  const saveLabel = useGame((state) => state.saveLabel);
  const menuBusy = useGame((state) => state.menuBusy);
  const continueGame = useGame((state) => state.continueGame);
  const startNewGame = useGame((state) => state.startNewGame);
  const deleteSave = useGame((state) => state.deleteSave);
  const openOverlay = useGame((state) => state.openOverlay);

  const [newGameOpen, setNewGameOpen] = useState(false);
  const [howToOpen, setHowToOpen] = useState(false);
  const [deleteArmed, setDeleteArmed] = useState(false);
  const [name, setName] = useState('Игрок');
  const nameTouched = useRef(false);
  const [character, setCharacter] = useState<Character>('male');
  const [deathMode, setDeathMode] = useState<DeathMode>('soft');
  const [years, setYears] = useState<2 | 5 | 10>(2);

  useEffect(() => {
    let cancelled = false;
    void platform
      .init()
      .then(() => platform.getPlayerName())
      .then((playerName) => {
        if (cancelled || !playerName || nameTouched.current) return;
        const trimmed = playerName.trim().slice(0, 18);
        if (!trimmed) return;
        setName((current) =>
          current === 'Игрок' || !current.trim() ? trimmed : current,
        );
      })
      .catch(() => {
        // Имя с платформы не критично — остаётся значение по умолчанию.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!newGameOpen && !howToOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code !== 'Escape') return;
      event.preventDefault();
      if (howToOpen) setHowToOpen(false);
      else setNewGameOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [newGameOpen, howToOpen]);

  const start = () => {
    startNewGame({
      name: name.trim() || 'Игрок',
      character,
      deathMode,
      years,
    });
  };

  return (
    <div className="menu-screen">
      <div className="menu-art" aria-hidden="true">
        <div className="menu-sun" />
        <div className="menu-cloud menu-cloud--one" />
        <div className="menu-cloud menu-cloud--two" />
        <div className="menu-hill menu-hill--back" />
        <div className="menu-hill menu-hill--mid" />
        <div className="menu-hill menu-hill--front" />
        <div className="menu-village">
          <span className="menu-house menu-house--1" />
          <span className="menu-house menu-house--2" />
          <span className="menu-house menu-house--3" />
          <span className="menu-house menu-house--4" />
          <span className="menu-house menu-house--5" />
          <span className="menu-church" />
        </div>
        <div className="menu-mist" />
      </div>
      <MenuBackdrop />
      <div className="menu-scrim" aria-hidden="true" />

      <div className="menu-ui">
        <header className="menu-topbar">
          <div className="menu-brand">
            <span className="menu-brand__mark">ДМ</span>
            <span>Долина Магнатов</span>
          </div>
          <span className="menu-phase">Релиз 1.0</span>
        </header>

        <main className="menu-stage">
          <section className="menu-hero">
            <p className="eyebrow">Экономическая песочница в деревне</p>
            <h1>
              Долина <em>Магнатов</em>
            </h1>
            <p className="menu-lead">
              Вы получили в наследство старую мастерскую. Деревня вымирает, земля
              дешевеет, а у вас есть две руки, $1 500 и целая долина возможностей.
            </p>
            <div className="menu-tags">
              <span>{PLOT_DEFS.length} участков</span>
              <span>5 бизнесов</span>
              <span>8 минут = месяц</span>
              <span>2 AP в месяц</span>
            </div>

            <div className="menu-actions">
              {saveExists && (
                <button
                  type="button"
                  className="button button--primary button--large"
                  disabled={menuBusy}
                  onClick={() => void continueGame()}
                >
                  <span>{menuBusy ? 'Загрузка…' : 'Продолжить'}</span>
                  <small>{saveLabel}</small>
                </button>
              )}
              <button
                type="button"
                className={`button button--large ${
                  saveExists ? 'button--glass' : 'button--primary'
                }`}
                onClick={() => setNewGameOpen(true)}
              >
                Новая игра
              </button>
            </div>

            <div className="menu-links">
              <button
                type="button"
                className="button button--glass"
                onClick={() => setHowToOpen(true)}
              >
                Как играть
              </button>
              <button
                type="button"
                className="button button--glass"
                onClick={() => openOverlay('settings')}
              >
                Настройки
              </button>
              <button
                type="button"
                className="button button--glass"
                onClick={() => openOverlay('controls')}
              >
                Управление
              </button>
            </div>

            {saveExists && (
              <button
                type="button"
                className={`text-button ${deleteArmed ? 'text-button--danger' : ''}`}
                onClick={() => {
                  if (!deleteArmed) {
                    setDeleteArmed(true);
                    return;
                  }
                  setDeleteArmed(false);
                  void deleteSave();
                }}
                onBlur={() => setDeleteArmed(false)}
              >
                {deleteArmed
                  ? 'Нажмите ещё раз, чтобы удалить сохранение'
                  : 'Удалить сохранение'}
              </button>
            )}
          </section>
        </main>

        <footer className="menu-footer">
          <span>Долина Магнатов · v1.0.0</span>
          <span>Кликните, чтобы включить звук · Three.js · React</span>
        </footer>
      </div>

      {howToOpen && (
        <div
          className="menu-modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setHowToOpen(false);
          }}
        >
          <section
            className="menu-modal menu-modal--howto"
            role="dialog"
            aria-modal="true"
            aria-label="Как играть"
          >
            <header className="menu-modal__header">
              <div>
                <p className="eyebrow">Как играть</p>
                <h2>Тихие Ключи ждут хозяина</h2>
              </div>
              <button
                type="button"
                className="icon-button"
                onClick={() => setHowToOpen(false)}
                aria-label="Закрыть"
              >
                ×
              </button>
            </header>
            <div className="menu-modal__body">
              <ol className="menu-steps">
                {HOW_TO_STEPS.map((step) => (
                  <li key={step.number}>
                    <span>{step.number}</span>
                    <div>
                      <strong>{step.title}</strong>
                      <p>{step.text}</p>
                    </div>
                  </li>
                ))}
              </ol>
              <div className="menu-note">
                <span className="menu-note__icon">!</span>
                <p>
                  Прогресс сохраняется автоматически. Один месяц длится 8 реальных
                  минут — игру можно продолжать по вечерам.
                </p>
              </div>
            </div>
            <footer className="menu-modal__footer">
              <p>
                Старт: $1 500, 2 AP, 100% здоровья, голода и энергии.
              </p>
              <button
                type="button"
                className="button button--primary"
                onClick={() => setHowToOpen(false)}
              >
                Понятно
              </button>
            </footer>
          </section>
        </div>
      )}

      {newGameOpen && (
        <div
          className="menu-modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setNewGameOpen(false);
          }}
        >
          <section
            className="menu-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Новая игра"
          >
            <header className="menu-modal__header">
              <div>
                <p className="eyebrow">Новая партия</p>
                <h2>Кем вы приедете в Тихие Ключи?</h2>
              </div>
              <button
                type="button"
                className="icon-button"
                onClick={() => setNewGameOpen(false)}
                aria-label="Закрыть"
              >
                ×
              </button>
            </header>

            <div className="menu-modal__body">
              <label className="field">
                <span>Имя персонажа</span>
                <input
                  value={name}
                  maxLength={18}
                  onChange={(event) => {
                    nameTouched.current = true;
                    setName(event.target.value);
                  }}
                  placeholder="Игрок"
                />
              </label>

              <div className="field">
                <span>Персонаж</span>
                <div className="choice-grid choice-grid--two">
                  <button
                    type="button"
                    className={`choice-card ${character === 'male' ? 'is-active' : ''}`}
                    onClick={() => setCharacter('male')}
                  >
                    <span className="avatar avatar--male">
                      <i className="avatar__head" />
                      <i className="avatar__body" />
                    </span>
                    <strong>Алексей</strong>
                    <small>Мужской персонаж</small>
                  </button>
                  <button
                    type="button"
                    className={`choice-card ${character === 'female' ? 'is-active' : ''}`}
                    onClick={() => setCharacter('female')}
                  >
                    <span className="avatar avatar--female">
                      <i className="avatar__head" />
                      <i className="avatar__body" />
                    </span>
                    <strong>Анна</strong>
                    <small>Женский персонаж</small>
                  </button>
                </div>
              </div>

              <div className="field">
                <span>Длительность партии</span>
                <div className="segmented">
                  {DURATION_OPTIONS.map((option) => (
                    <button
                      type="button"
                      key={option.years}
                      className={years === option.years ? 'is-active' : ''}
                      onClick={() => setYears(option.years)}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </div>

              {saveExists && (
                <div className="callout callout--danger">
                  <strong>Текущее сохранение будет заменено.</strong> Новая партия
                  начнётся с чистого листа, а прогресс «{saveLabel}» нельзя будет
                  вернуть.
                </div>
              )}

              <div className="field">
                <span>Смерть</span>
                <div className="choice-grid choice-grid--two">
                  <button
                    type="button"
                    className={`choice-card choice-card--compact ${
                      deathMode === 'soft' ? 'is-active' : ''
                    }`}
                    onClick={() => setDeathMode('soft')}
                  >
                    <strong>Мягкая</strong>
                    <small>Можно очнуться, потеряв деньги на руках.</small>
                  </button>
                  <button
                    type="button"
                    className={`choice-card choice-card--compact ${
                      deathMode === 'hard' ? 'is-active' : ''
                    }`}
                    onClick={() => setDeathMode('hard')}
                  >
                    <strong>Хардкор</strong>
                    <small>Смерть означает полный вайп партии.</small>
                  </button>
                </div>
              </div>
            </div>

            <footer className="menu-modal__footer">
              <p>
                Старт: $1 500, 2 AP, 100% здоровья, голода и энергии.
              </p>
              <button
                type="button"
                className="button button--primary"
                onClick={start}
              >
                Приехать в деревню
              </button>
            </footer>
          </section>
        </div>
      )}
    </div>
  );
}
```

- [x] **Step 2: Дописать CSS меню в конец `src/styles.css`:**

```css
/* ===== 1.0: главное меню ===== */
.menu-scrim {
  position: absolute;
  inset: 0;
  z-index: 2;
  pointer-events: none;
  background:
    radial-gradient(
      ellipse 72% 62% at 50% 46%,
      rgba(7, 16, 12, 0.66) 0%,
      rgba(7, 16, 12, 0.36) 46%,
      rgba(7, 16, 12, 0.1) 78%
    ),
    linear-gradient(
      to bottom,
      rgba(7, 16, 12, 0.55),
      transparent 22%,
      transparent 72%,
      rgba(7, 16, 12, 0.62)
    );
}

.menu-ui {
  position: relative;
  z-index: 3;
  display: flex;
  flex-direction: column;
  min-height: 100%;
}

.menu-stage {
  display: flex;
  flex: 1;
  align-items: center;
  justify-content: center;
  padding: 8px 24px 36px;
}

.menu-hero {
  display: flex;
  flex-direction: column;
  align-items: center;
  max-width: 880px;
  text-align: center;
}

.menu-hero h1 {
  margin: 12px 0 16px;
  font-size: clamp(52px, 8.2vw, 116px);
  line-height: 0.9;
  letter-spacing: -0.05em;
  text-wrap: balance;
  text-shadow: 0 22px 60px rgba(0, 0, 0, 0.55);
}

.menu-hero h1 em {
  display: inline-block;
  font-style: normal;
  color: var(--gold-strong);
}

.menu-hero .eyebrow {
  color: var(--gold-strong);
  letter-spacing: 0.16em;
  text-shadow: 0 2px 14px rgba(0, 0, 0, 0.6);
}

.menu-lead {
  max-width: 640px;
  color: var(--cream);
  font-size: 15px;
  line-height: 1.65;
  text-shadow: 0 2px 16px rgba(0, 0, 0, 0.7);
  opacity: 0.94;
}

.menu-hero .menu-tags {
  justify-content: center;
  margin: 18px 0 24px;
}

.menu-hero .menu-tags span {
  border-color: rgba(244, 234, 209, 0.24);
  background: rgba(8, 18, 13, 0.5);
  font-size: 11px;
  backdrop-filter: blur(8px);
}

.menu-hero .menu-actions {
  justify-content: center;
  gap: 10px;
  margin-bottom: 12px;
}

.menu-hero .menu-actions .button--large {
  min-height: 56px;
  padding: 0 28px;
  font-size: 15px;
}

.menu-hero .menu-actions .button--primary {
  align-items: center;
  min-width: 0;
}

.menu-hero .menu-actions .button--primary small {
  opacity: 0.8;
}

.menu-links {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 8px;
  margin-top: 4px;
}

.button--glass {
  min-height: 42px;
  padding: 0 18px;
  border: 1px solid rgba(244, 234, 209, 0.26);
  border-radius: 12px;
  background: rgba(8, 18, 13, 0.46);
  color: var(--cream);
  font-size: 13px;
  font-weight: 600;
  backdrop-filter: blur(9px);
  transition: background 150ms ease, border-color 150ms ease;
}

.button--glass:hover {
  border-color: rgba(244, 234, 209, 0.45);
  background: rgba(244, 234, 209, 0.12);
}

.menu-hero .text-button {
  margin-top: 14px;
  color: var(--cream-2);
  text-shadow: 0 2px 10px rgba(0, 0, 0, 0.7);
}

.menu-ui .menu-footer {
  position: relative;
  z-index: 3;
  display: flex;
  justify-content: space-between;
  gap: 12px;
  width: 100%;
  max-width: 1320px;
  margin: 0 auto;
  padding: 0 44px 20px;
  color: rgba(244, 234, 209, 0.66);
  font-size: 10px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.menu-modal--howto {
  width: min(680px, 100%);
}

@media (max-width: 760px) {
  .menu-topbar {
    padding: 18px 20px;
  }

  .menu-hero h1 {
    font-size: clamp(40px, 12vw, 64px);
  }

  .menu-lead {
    font-size: 13px;
  }

  .menu-hero .menu-actions {
    flex-direction: column;
    width: 100%;
    max-width: 320px;
  }

  .menu-hero .menu-actions .button {
    width: 100%;
  }

  .menu-ui .menu-footer {
    flex-direction: column;
    align-items: center;
    padding: 0 20px 16px;
    text-align: center;
  }
}
```

- [x] **Step 3: Визуальная проверка меню**

Run: `npm run dev`; открыть меню; дождаться `__VALLEY_MENU__.ready`.
Проверить: 3D-пролёт на весь экран, по центру заголовок, лид, чипы, кнопки; текст читаем на дневных (`seek(5)`), закатных (`seek(42)`) и ночных (`seek(57)`) кадрах; «Как играть» открывает и закрывает модалку (крестик, клик по фону, Esc, «Понятно»); «Новая игра» открывает прежнюю модалку; «Настройки» и «Управление» открывают оверлеи; при возврате в меню после финала/выхода из паузы сцена создаётся заново. На ширине 720×900 вёрстка не ломается. При необходимости поправить градиенты/размеры в блоке `/* ===== 1.0: главное меню ===== */`.

- [x] **Step 4: Коммит**

```bash
git add src/ui/MainMenu.tsx src/styles.css
git commit -m "feat: redesign main menu around live valley flyover"
```

---

### Task 17: E2E меню и обновление скрипта скриншотов

**Файлы:**
- Создать: `e2e/menu.spec.ts`
- Изменить: `scripts/capture-screenshots.mjs` (блок меню в начале и блок сценок перед смерти-скриншотом)

**Интерфейсы:**
- Использует: `window.__VALLEY_MENU__` (`ready`, `seek`, `getState`), `.menu-backdrop.is-live`, `.menu-backdrop canvas`, кнопки меню.
- Даёт: e2e-покрытие 3D-меню; скриншоты `01-main-menu.png` (обновлён), `19-menu-sunset.png`, `20-menu-night.png`, `21-cutscene-eat.png`, `22-cutscene-sleep.png`.

- [x] **Step 1: Создать `e2e/menu.spec.ts`:**

```ts
import { expect, test, type Page } from '@playwright/test';

declare global {
  interface Window {
    __VALLEY_GAME__?: { getState: () => any; setState: (partial: any) => void };
    __VALLEY_SCENE__?: { getStats: () => { assetsLoaded: number } };
    __VALLEY_MENU__?: {
      ready: boolean;
      seek: (seconds: number) => void;
      getState: () => {
        elapsed: number;
        dayPhase: number;
        waypointId: string;
        waypointTitle: string;
        live: boolean;
      };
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

test.describe('Главное меню 1.0', () => {
  test('3D-пролёт оживает, фазы переключаются, «Как играть» работает', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(String(error)));
    await resetStorage(page);
    await page.waitForFunction(() => window.__VALLEY_MENU__?.ready === true, undefined, {
      timeout: 45_000,
    });
    await expect(page.locator('.menu-backdrop.is-live')).toBeVisible();
    await expect(page.locator('.menu-backdrop canvas')).toBeVisible();
    await page.waitForFunction(() => window.__VALLEY_MENU__?.getState().live === true);

    const morning = await page.evaluate(() => {
      window.__VALLEY_MENU__!.seek(3);
      return window.__VALLEY_MENU__!.getState();
    });
    expect(morning.waypointId).toBe('workshop');

    const sunset = await page.evaluate(() => {
      window.__VALLEY_MENU__!.seek(42);
      return window.__VALLEY_MENU__!.getState();
    });
    expect(sunset.waypointId).toBe('lake-sunset');
    expect(sunset.dayPhase).toBeGreaterThan(0.3);

    const night = await page.evaluate(() => {
      window.__VALLEY_MENU__!.seek(57);
      return window.__VALLEY_MENU__!.getState();
    });
    expect(night.waypointId).toBe('square-night');
    expect(night.dayPhase).toBeGreaterThan(0.55);

    await page.getByRole('button', { name: 'Как играть' }).click();
    const dialog = page.getByRole('dialog', { name: 'Как играть' });
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText('Найдите Никиту');
    await dialog.getByRole('button', { name: 'Понятно' }).click();
    await expect(dialog).toHaveCount(0);

    await page.getByRole('button', { name: 'Новая игра' }).click();
    await expect(page.getByRole('dialog', { name: 'Новая игра' })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('из меню можно начать игру, а сцена меню освобождается', async ({ page }) => {
    await resetStorage(page);
    await page.waitForFunction(() => window.__VALLEY_MENU__?.ready === true, undefined, {
      timeout: 45_000,
    });
    await page.getByRole('button', { name: 'Новая игра' }).click();
    await page.getByLabel('Имя персонажа').fill('Тестер');
    await page.getByRole('button', { name: 'Приехать в деревню' }).click();
    await expect(page.locator('.hud')).toBeVisible();
    await expect(page.locator('.menu-backdrop')).toHaveCount(0);
    await page.waitForFunction(
      () => (window.__VALLEY_SCENE__?.getStats().assetsLoaded ?? 0) > 0,
      undefined,
      { timeout: 30_000 },
    );
    expect(await page.evaluate(() => window.__VALLEY_MENU__?.ready)).toBe(false);
  });
});
```

- [x] **Step 2: Обновить начало `scripts/capture-screenshots.mjs`** — заменить
```js
  await page.waitForSelector('.menu-screen');
  await shot(page, '01-main-menu');
```
на:
```js
  await page.waitForSelector('.menu-screen');
  await page.waitForFunction(
    () => window.__VALLEY_MENU__?.ready === true,
    undefined,
    { timeout: 45_000 },
  );
  await page.evaluate(() => window.__VALLEY_MENU__.seek(1.2));
  await page.waitForTimeout(500);
  await shot(page, '01-main-menu');
  await page.evaluate(() => window.__VALLEY_MENU__.seek(42));
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(OUT_DIR, '19-menu-sunset.png') });
  console.log('  ✓ 19-menu-sunset.png');
  await page.evaluate(() => window.__VALLEY_MENU__.seek(57));
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(OUT_DIR, '20-menu-night.png') });
  console.log('  ✓ 20-menu-night.png');
```

- [x] **Step 3: Добавить блок сценок в `scripts/capture-screenshots.mjs`** — вставить перед блоком
```js
  await page.evaluate(() => {
    const state = window.__VALLEY_GAME__.getState();
    state.closeOverlay();
    state.triggerDeath();
  });
```
(после снимка `17-ambient-npc`):

```js
  // 21–22. Сценки еды и ночёвки (1.0).
  await page.evaluate(() => {
    const store = window.__VALLEY_GAME__;
    store.getState().closeOverlay();
    store.getState().updateSettings({ cutscenes: true });
    const cur = store.getState();
    store.setState({
      player: { ...cur.player, hunger: 40, cash: 900, energy: 40 },
    });
    store.getState().openOverlay('cafe');
  });
  await page.getByRole('button', { name: /Обед/ }).click();
  await page.waitForSelector('.cutscene-overlay[data-cutscene="eat"]');
  await page.waitForTimeout(2600);
  await page.screenshot({ path: path.join(OUT_DIR, '21-cutscene-eat.png') });
  console.log('  ✓ 21-cutscene-eat.png');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);

  await page.evaluate(() => {
    const store = window.__VALLEY_GAME__;
    const cur = store.getState();
    store.setState({
      player: { ...cur.player, hunger: 100, cash: 900, energy: 40 },
    });
    store.getState().openOverlay('hotel');
  });
  await page.getByRole('button', { name: /Снять комнату и лечь спать/ }).click();
  await page.waitForSelector('.cutscene-overlay[data-cutscene="sleep"]');
  await page.waitForTimeout(3200);
  await page.screenshot({ path: path.join(OUT_DIR, '22-cutscene-sleep.png') });
  console.log('  ✓ 22-cutscene-sleep.png');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
```

- [x] **Step 4: Запустить e2e**

Run: `npx playwright test`
Expected: все тесты зелёные (прежние 23 + новые в `cutscenes.spec.ts` и `menu.spec.ts`). Если `menu.spec.ts` падает по таймауту `__VALLEY_MENU__.ready` — открыть вкладку Network/Console, проверить ошибки динамического импорта; если падает `cutscenes.spec.ts` на сне — проверить, что сводка открывается после `finishCutscene`.

- [x] **Step 5: Коммит**

```bash
git add e2e/menu.spec.ts scripts/capture-screenshots.mjs
git commit -m "test: cover live menu and capture 1.0 screenshots"
```

---

# Часть IV. Релиз 1.0.0

### Task 18: Версия, документация, скриншоты, перфоманс и релизная сборка

**Файлы:**
- Изменить: `package.json` (`"version": "1.0.0"`)
- Изменить: `README.md`, `docs/DECISIONS.md`, `docs/GDD.md`, `docs/CREDITS.md`
- Изменить: `docs/superpowers/plans/2026-12-30-ui-atmosphere.md` (отметить чекбоксы, добавить раздел «Итог» с фактическими числами)
- Обновить: `docs/screenshots/*` (скрипт `npm run screenshots`)

**Интерфейсы:**
- Использует: все предыдущие задачи.
- Даёт: релиз 1.0.0 с зелёными тестами, свежими скриншотами и собранным архивом Яндекс.Игр.

- [x] **Step 1: Поднять версию** в `package.json`: `"version": "1.0.0"` (и `package-lock.json` — `npm install --package-lock-only` или `npm version 1.0.0 --no-git-tag-version`).

- [x] **Step 2: Обновить `README.md`:**
  - в первом абзаце добавить предложение о 1.0.0: живое 3D-меню с пролётом по долине, панель бизнеса с прогнозом прибыли, сценки еды и ночёвки с пропуском и тумблером в настройках;
  - строку «**Статус:** версия `0.9.0` …» заменить на `1.0.0` и дописать «+ „Интерфейс и атмосфера“ (1.0.0)»;
  - после строки с `![Главное меню]` добавить подпись/скриншоты `19-menu-sunset.png`, `20-menu-night.png`, `21-cutscene-eat.png`, `22-cutscene-sleep.png`;
  - добавить раздел `## Интерфейс и атмосфера (1.0.0)` (после блока «Что уже есть» или перед «Посадка мира»): 8–12 пунктов о меню (`MenuScene`, маршрут 75 с, фазы суток, fallback), панели бизнеса (два столбца, `forecastBusiness`, «Бонус от партнёра», причины недоступности), панелях услуг/стройки, сценках (еда в мире, диорама сна, `CutsceneDirector`, тайминги 6.4/6.8 с, пропуск, `settings.cutscenes`), тестах и перфомансе (фактические числа после прогона);
  - в разделе «Управление» добавить строку: `Esc / Space / Enter` — пропустить сценку еды или ночёвки.

- [x] **Step 3: Обновить `docs/DECISIONS.md`** — добавить раздел `## §15. Интерфейс и атмосфера (1.0.0)` с подпунктами:
  - 15.1. Меню как отдельная сцена `MenuScene`, а не режим `Game`: игра не тянет меню-логику, сцена освобождается при старте; мир собирается теми же билдерами; при ошибке/`prefers-reduced-motion` остаётся CSS-арт.
  - 15.2. Маршрут и время суток — замкнутые `CatmullRomCurve3` + монотонный PCHIP по ключевым кадрам; инварианты в `tests/flyover.test.ts`.
  - 15.3. Прогноз бизнеса — `forecastBusiness` поверх `businessMonthlyResult`/`synergyForBusiness`; совпадает с `endMonth`; окупаемость — `projectBusinessAtFullLoad`.
  - 15.4. Сценки: `cutscene` в сторе (не сохраняется), `finishCutscene`; еда применяется сразу, сон откладывает `finishMonth`; `settings.cutscenes`.
  - 15.5. `CutsceneDirector` управляет камерой/позами/реквизитом; диорама спальни под землёй в `(0, -46, -100)`, глобальный свет приглушается флагом `dim` в `Lighting.update`; реквизит освобождается.
  - 15.6. Скилл `brag` и растровые генерации не используются (обоснование: промо-видео ≠ внутриигровые анимации; процедурный toon-стиль).
  - 15.7. Результаты проверок: `tsc`, `npm test` (число), `playwright` (число), `check:perf` (FPS/p95/draw calls/треугольники), `release:yandex` (файлов/размер).

- [x] **Step 4: Обновить `docs/GDD.md`** — добавить в конец раздел `## 1.0.0. Интерфейс и атмосфера` (2–3 абзаца: меню, панель, сценки, настройки) со ссылкой на `docs/superpowers/specs/2026-12-30-ui-atmosphere-design.md`; в `docs/CREDITS.md` добавить строку «1.0.0 — новых внешних ассетов нет: реквизит и диорама процедурные».

- [x] **Step 5: Полный прогон проверок (по очереди, dev-сервер не должен висеть в фоне):**

```bash
npx tsc --noEmit
npm test
npx playwright test
npm run build
npm run check:perf
npm run screenshots
npm run release:yandex
```

Ожидается: `tsc` — чисто; `npm test` — все тесты зелёные (было 223 юнит-теста + новые из задач 1, 2, 6–10, 14); `playwright` — все тесты зелёные (было 23 + новые из задач 13 и 17); `build` — успешно; `check:perf` — в порогах (45 FPS / 34 мс / 360 draw calls / 500k треугольников; зафиксировать фактические числа); `screenshots` — 22 снимка, визуально проверить `01-main-menu.png`, `08-business-panel.png`, `19-menu-sunset.png`, `20-menu-night.png`, `21-cutscene-eat.png`, `22-cutscene-sleep.png`; `release:yandex` — архив ≤ 20 МБ, новых внешних файлов нет.

- [x] **Step 6: Заполнить раздел «Итог» в этом плане** (фактические числа тестов, перфоманса, размер архива, список коммитов), отметить все чекбоксы.

- [x] **Step 7: Финальный коммит**

```bash
git add package.json package-lock.json README.md docs/DECISIONS.md docs/GDD.md docs/CREDITS.md docs/screenshots docs/superpowers/plans/2026-12-30-ui-atmosphere.md
git commit -m "docs: release interface and atmosphere 1.0.0"
```

---

## Итог

**Дата:** 30.12.2026. **Релиз:** 1.0.0 «Интерфейс и атмосфера» на ветке `feat/ui-atmosphere`.

**Выполнено:** все задачи 1–18 + fix wave (`ab9fc1d` — синхронизация затемнения оверлея сценок с часами режиссёра, e2e и скриншоты) + финальная fix wave по итогам ревью ветки (коммит `fix: close final review findings for 1.0 release`: целостность сохранений `cutscenes`/сон, циклические касательные PCHIP, копирайт стройки, процент улучшения, удаление мёртвого кода зонта, тосты поверх сценок, уточнение доков и спеки). Задачи 1–17 закоммичены `de581c5..ab9fc1d`; задача 18 — финальный коммит `docs: release interface and atmosphere 1.0.0` (версия 1.0.0, README, DECISIONS §15, GDD, CREDITS, PUBLISHING, 22 скриншота, этот план).

**Ключевые коммиты (`git log --oneline de581c5..HEAD`):**

- `0991f0f` feat: add business forecast helpers
- `70a1061` feat: add human business copy helpers
- `4417b57` feat: humanize business notifications
- `75e0832` feat: redesign business management panel
- `92b8679` feat: refresh build and service panels
- `b7d1996` feat: add cutscenes setting
- `257da24` feat: add cutscene data and copy
- `fa399b4` feat: wire eat and sleep cutscenes into store
- `d7e2755` feat: add staged character poses for cutscenes
- `8d3c7f3` feat: add cutscene staging and props
- `7a5958c` feat: add sleep diorama stage and light dimming
- `21625c0` feat: play eat and sleep cutscenes in game
- `b788c6a` test: cover eat and sleep cutscenes and business forecast
- `0eba0e1` feat: add menu flyover route and day cycle
- `a2a7bdf` feat: add live 3d backdrop scene for main menu
- `b60031d` fix: drive menu postfx day cycle and debug state
- `c7c1a5f` feat: redesign main menu around live valley flyover
- `c886f02` test: cover live menu and capture 1.0 screenshots
- `ab9fc1d` fix: sync cutscene overlay with director time and polish e2e
- `docs: release interface and atmosphere 1.0.0` — финальный коммит задачи 18

**Фактические числа (30.12.2026):**

- `npx tsc --noEmit` — чисто.
- `npm test` — **41 файл / 267 тестов**; новые `forecast` (8), `businessCopy` (7), `cutscenes` (4), `cutsceneStore` (12), `characterRig` (4), `cinematics` (4), `flyover` (6), обновлённые `synergy`, `settings` и др.; существующие тесты `lighting` остаются зелёными, `dim` проверен визуально.
- `npx playwright test` — **28/28** за 3.5 мин (0 ретраев, 0 падений).
- `npm run build` — успешно (4.10 с; `MenuScene` — отдельный чанк 8.71 КБ / 3.49 КБ gzip).
- `npm run check:perf` (1920×1080, Medium, ~12 с) — средний FPS **58.6**, p95 кадра **16.8 мс** (710 кадров), максимум **263 draw call** (порог 360), максимум **302 596 треугольников** (порог 500 000), чанки built 47 / near 6 / far 35 / culled 10, ассеты 111, fallback нет.
- `npm run release:yandex` — **187 файлов**, **3.06 МБ** распакованными, архив **1.50 МБ** (1 576 719 байт) при лимите 20 МБ.
- `npm run screenshots` — **22 снимка** в `docs/screenshots` (21 игровой кадр + `18-village-plan.png`).

**Обновлённые скриншоты:** пересняты все 21 игровой кадр (`01-main-menu.png`, `02-village-hud.png` … `17-ambient-npc.png`, `12-death.png`) и добавлены новые `19-menu-sunset.png`, `20-menu-night.png`, `21-cutscene-eat.png`, `22-cutscene-sleep.png`; `18-village-plan.png` не менялся. Визуально проверены `01-main-menu.png`, `08-business-panel.png`, `19-menu-sunset.png`, `20-menu-night.png`, `21-cutscene-eat.png`, `22-cutscene-sleep.png` (а также `02-village-hud.png`, `06-build-options.png`): сцены корректные, тоста в `21-cutscene-eat.png` нет, чёрных кадров нет.

**Отклонения от плана:**

- Калибровки при визуальной проверке: `EAT_KEYS_CAFE` (отдельный набор камеры для кафе «Ключ», чтобы не заходить в зонт и прилавки), `EAT_KEYS_RIGHT`/`EAT_KEYS_LEFT`, `SLEEP_KEYS` (общий план → лампа гаснет → отъезд), `FLYOVER_WAYPOINTS` для `square`, `hotel-clinic`, `square-night` (ракурсы и высоты уточнены относительно стартовой таблицы спеки); высоты точек меню считаются от рельефа через `above()`.
- Dev-хуки: `__VALLEY_SCENE__` расширен `getCutscene()` (с `phase` и `elapsed`) и `skipCutscene()` (вызывает `CutsceneDirector.completeNow()`), `__VALLEY_MENU__` — `ready`, `seek(seconds)`, `getState()`; оба только в DEV-сборке. `__VALLEY_GAME__` в скрипте скриншотов дополнительно очищает тосты.
- Затемнение оверлея сценок: вместо настенных таймеров `CutsceneOverlay` слушает события `valley:cutscene-phase` (`fade-in`/`scene`/`fade-out`) от `CutsceneDirector` (fix wave `ab9fc1d`) — синхронизация с часами режиссёра в headless.
- `MenuBackdrop`: `.menu-backdrop` и `.menu-scrim` закреплены `position: fixed`, чтобы сцена и скрим занимали весь вьюпорт независимо от потока `.menu-screen`; `MenuScene` синхронизирует постобработку с фазой суток через `postfx.setTime(phase)` (`b60031d`).
- В `MenuScene` вместе с `AmbientNpcs` в кадр попадают именные NPC с табличками имён («Фёдор», «Лиза» и др.) — оставлены как часть живого мира, хотя спека упоминала отсутствие имён NPC в меню.
- `scripts/capture-screenshots.mjs`: перед кадрами сценок добавлена очистка тостов (`clearToasts(page)`), чтобы `21-cutscene-eat.png` снимался без тоста заказа; кроме того, `Toasts` теперь не рендерятся при активной сценке (финальная fix wave).
- `MainMenu`: бейдж «Релиз 1.0», футер `v1.0.0`; `MenuScene` вынесена в отдельный ленивый чанк (8.71 КБ).
- Публикация: в `docs/PUBLISHING.md` обновлены только актуальные упоминания версии и чисел (версия 1.0.0, 267 тестов, 28 e2e, ориентиры сборки 1.0.0); исторические разделы и релиз-ноты 0.7–0.9 не переписаны.

