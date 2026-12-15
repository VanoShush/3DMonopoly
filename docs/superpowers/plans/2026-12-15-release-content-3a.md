# Release Content 3A Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Добавить пекарню, бар, синергию, 10 новых участков и три новых квеста, доведя игру до 40 участков и 5 бизнесов без поломки старых сохранений.

**Architecture:** Данные бизнесов, участков и квестов расширяются в `src/data`, чистые расчёты — в `src/systems`, интеграция действий — в Zustand-store, отображение — в `src/ui` и `src/game/scene`. Синергия считается один раз в `endMonth` по множеству активных типов бизнеса игрока; квесты 3–5 двигаются из `buildBusiness` и `finishMonth`.

**Tech Stack:** TypeScript, React 18, Zustand, Three.js, Vitest, Playwright, Vite.

**Спека:** `docs/superpowers/specs/2026-12-15-release-content-design.md`

## Global Constraints

- Платформа — Яндекс.Игры, веб-версия для ПК. Мультиплеер, обучение, музыка, Yandex SDK и монетизация в 3A не входят.
- Первые 30 участков `p0`–`p29` не меняются: те же ID, координаты, размеры, цены, районы и повороты.
- Всего 40 участков; новые `p30`–`p39` имеют зону `expansion`.
- Пекарня: S, стройка $2 600, базовая выручка $700, снабжение 27%, зарплата $160, 3 очка, `+10%` кофейням.
- Бар: M, стройка $3 400, базовая выручка $850, снабжение 30%, зарплата $200, 4 очка, `+10%` отелям.
- Синергия не складывается от нескольких пекарен/баров и работает только для построенного, открытого и принадлежащего игроку поддерживающего бизнеса.
- Награды квестов: $1 200 за пекарню или бар, $1 500 за второй тип, $2 500 за капитал $10 000.
- Стадии: 3 — `specialty`, 4 — `second_business`, 5 — `tycoon`, 6 — всё выполнено.
- Не добавлять внешние ассеты, новые источники света и новые проходы постобработки.
- Билд остаётся ниже 20 МБ; цель — 60 FPS в 1920×1080 на Medium, не ниже 55 в замере.
- После каждого задания: `npm test` зелёный, отдельный коммит.
- В конце: `npm test`, `npm run build`, `npm run test:e2e` зелёные.

## Execution Prerequisites

- Работать в отдельной ветке: `git switch -c feat/release-content-3a` от `main`.
- Если существует незакоммиченный `tests/tmp-verify.test.ts`, удалить его в Task 4 перед коммитом.
- Ветка `main` содержит коммиты `a7190f5` и `9336cf8` со спекой и закреплённой раскладкой.

---

### Task 1: Данные пекарни, бара и синергии

**Files:**
- Modify: `src/data/types.ts:2`, `src/data/types.ts:58-69`
- Modify: `src/data/balance.ts:1`, `src/data/balance.ts:40-77`, `src/data/balance.ts:131-135`, `src/data/balance.ts:140-145`
- Modify: `src/data/businesses.ts:94`
- Test: `tests/businesses.test.ts`

**Interfaces:**
- Consumes: существующий `BusinessDef`, `PlotSize`, `PriceLevel`.
- Produces:
  - `type BusinessType = 'cafe' | 'hotel' | 'shop' | 'bakery' | 'bar'`
  - `interface BusinessSynergy { target: BusinessType; rate: number; label: string }`
  - `BusinessDef.synergy?: BusinessSynergy`
  - `BUSINESS_DEFS.bakery` и `BUSINESS_DEFS.bar`
  - `QUEST_REWARDS.specialty = 1200`, `QUEST_REWARDS.secondBusiness = 1500`, `QUEST_REWARDS.tycoon = 2500`
  - `BUSINESS_TYPE_ORDER = ['cafe', 'shop', 'hotel', 'bakery', 'bar']`

- [ ] **Step 1: Написать падающие тесты данных**

В `tests/businesses.test.ts` заменить импорт баланса на:

```ts
import { BUSINESS_DEFS, BUSINESS_LIST, LICENSE_BASE } from '../src/data/balance';
```

Добавить в конец файла:

```ts
describe('пекарня и бар', () => {
  it('задаёт размеры, экономику и синергию', () => {
    expect(BUSINESS_LIST.map((item) => item.type)).toEqual([
      'cafe',
      'hotel',
      'shop',
      'bakery',
      'bar',
    ]);
    expect(BUSINESS_DEFS.bakery).toMatchObject({
      name: 'Пекарня',
      size: 'S',
      buildCost: 2600,
      baseRevenue: 700,
      supplyRate: 0.27,
      salary: 160,
      points: 3,
      synergy: {
        target: 'cafe',
        rate: 0.1,
        label: '+10% выручки кофейням',
      },
    });
    expect(BUSINESS_DEFS.bar).toMatchObject({
      name: 'Бар',
      size: 'M',
      buildCost: 3400,
      baseRevenue: 850,
      supplyRate: 0.3,
      salary: 200,
      points: 4,
      synergy: {
        target: 'hotel',
        rate: 0.1,
        label: '+10% выручки отелям',
      },
    });
  });

  it('разрешает пекарню на S/M/L, а бар — только на M/L', () => {
    expect(canBuildOnPlot('bakery', SMALL)).toBe(true);
    expect(canBuildOnPlot('bakery', MEDIUM)).toBe(true);
    expect(canBuildOnPlot('bakery', LARGE)).toBe(true);
    expect(canBuildOnPlot('bar', SMALL)).toBe(false);
    expect(canBuildOnPlot('bar', MEDIUM)).toBe(true);
    expect(canBuildOnPlot('bar', LARGE)).toBe(true);
  });

  it('считает улучшения, ремонт и стоимость имущества', () => {
    expect(upgradeCost('bakery', 1)).toBe(1560);
    expect(upgradeCost('bakery', 2)).toBe(2600);
    expect(upgradeCost('bar', 1)).toBe(2040);
    expect(repairCost('bakery', 50)).toBe(195);
    expect(repairCost('bar', 50)).toBe(255);
    expect(propertyValue(SMALL, makeBusiness('bakery'))).toBe(
      SMALL.price + 2600,
    );
    expect(businessCapitalValue(makeBusiness('bakery'))).toBe(2600);
    expect(
      businessCapitalValue(makeBusiness('bar', { level: 3, condition: 100 })),
    ).toBe(3400 + 2040 + 3400);
  });
});
```

- [ ] **Step 2: Запустить тест и убедиться, что он падает**

Run: `npx vitest run tests/businesses.test.ts`
Expected: FAIL — `BUSINESS_DEFS.bakery` равен `undefined`, `BUSINESS_LIST` содержит 3 элемента.

- [ ] **Step 3: Минимально реализовать данные**

В `src/data/types.ts` заменить строку 2:

```ts
export type BusinessType = 'cafe' | 'hotel' | 'shop' | 'bakery' | 'bar';
```

Перед `BusinessDef` добавить:

```ts
export interface BusinessSynergy {
  target: BusinessType;
  rate: number;
  label: string;
}
```

В `BusinessDef` после `accent` добавить:

```ts
  synergy?: BusinessSynergy;
```

В `src/data/balance.ts` заменить импорт типов:

```ts
import type { BusinessDef, BusinessType, PlotSize, PriceLevel } from './types';
```

Заменить `BUSINESS_DEFS` на:

```ts
export const BUSINESS_DEFS: Record<BusinessType, BusinessDef> = {
  cafe: {
    type: 'cafe',
    name: 'Кофейня',
    size: 'S',
    buildCost: 2000,
    baseRevenue: 600,
    supplyRate: 0.25,
    salary: 150,
    points: 2,
    color: 0xc98b5e,
    accent: 0xf2d7a6,
  },
  hotel: {
    type: 'hotel',
    name: 'Отель',
    size: 'L',
    buildCost: 5000,
    baseRevenue: 1000,
    supplyRate: 0.2,
    salary: 250,
    points: 5,
    color: 0x6f8fa8,
    accent: 0xd9e7f2,
  },
  shop: {
    type: 'shop',
    name: 'Магазин',
    size: 'M',
    buildCost: 2500,
    baseRevenue: 700,
    supplyRate: 0.25,
    salary: 160,
    points: 3,
    color: 0x8a9a5b,
    accent: 0xe8edc9,
  },
  bakery: {
    type: 'bakery',
    name: 'Пекарня',
    size: 'S',
    buildCost: 2600,
    baseRevenue: 700,
    supplyRate: 0.27,
    salary: 160,
    points: 3,
    color: 0xd9a05b,
    accent: 0xffe1a8,
    synergy: {
      target: 'cafe',
      rate: 0.1,
      label: '+10% выручки кофейням',
    },
  },
  bar: {
    type: 'bar',
    name: 'Бар',
    size: 'M',
    buildCost: 3400,
    baseRevenue: 850,
    supplyRate: 0.3,
    salary: 200,
    points: 4,
    color: 0x355b63,
    accent: 0x8fd3c7,
    synergy: {
      target: 'hotel',
      rate: 0.1,
      label: '+10% выручки отелям',
    },
  },
};
```

Заменить `VILLAGE_SCORE_POINTS` на:

```ts
export const VILLAGE_SCORE_POINTS: Record<BusinessType, number> = {
  cafe: 2,
  hotel: 5,
  shop: 3,
  bakery: 3,
  bar: 4,
};
```

В `QUEST_REWARDS` добавить три ключа:

```ts
export const QUEST_REWARDS = {
  letter: 1000,
  firstDeal: 700,
  workshopRestoreCost: 300,
  workshopSell: 800,
  specialty: 1200,
  secondBusiness: 1500,
  tycoon: 2500,
};
```

В `src/data/businesses.ts` заменить строку 94:

```ts
export const BUSINESS_TYPE_ORDER: BusinessType[] = [
  'cafe',
  'shop',
  'hotel',
  'bakery',
  'bar',
];
```

- [ ] **Step 4: Запустить тесты и убедиться, что они проходят**

Run: `npx vitest run tests/businesses.test.ts`
Expected: PASS — все тесты файла зелёные.

- [ ] **Step 5: Коммит**

```bash
git add src/data/types.ts src/data/balance.ts src/data/businesses.ts tests/businesses.test.ts
git commit -m "feat: add bakery and bar business data"
```

---

### Task 2: Синергия в экономике и строка награды в сводке

**Files:**
- Modify: `src/systems/economy.ts:14-94`, `src/systems/economy.ts:135-309`
- Test: `tests/economy.test.ts`

**Interfaces:**
- Consumes: `BUSINESS_DEFS`, `BUSINESS_LIST`, `BusinessType`, `PlotState`.
- Produces:
  - `BusinessMonthlyResult.synergyApplied: boolean`
  - `businessMonthlyResult(plotDef, business, villageScore, synergyMultiplier = 1): BusinessMonthlyResult`
  - `activeBusinessTypes(plots: Record<string, PlotState>, ownerId: string): Set<BusinessType>`
  - `synergyForBusiness(type: BusinessType, activeTypes: ReadonlySet<BusinessType>): { multiplier: number; support: BusinessType | null; rate: number }`
  - `withQuestReward(summary, reward, label, capital): MonthSummary`

- [ ] **Step 1: Написать падающие тесты синергии**

В `tests/economy.test.ts` заменить импорт из `../src/systems/economy` на:

```ts
import {
  activeBusinessTypes,
  businessMonthlyResult,
  calculateCapital,
  calculateVillageScore,
  conditionMultiplier,
  endMonth,
  levelMultiplier,
  propertyTaxForPlot,
  synergyForBusiness,
  villageTrafficBonus,
  withQuestReward,
} from '../src/systems/economy';
```

Добавить импорт типа:

```ts
import type { BusinessType, MonthSummary } from '../src/data/types';
```

Добавить после блока `describe('businessMonthlyResult', ...)`:

```ts
describe('синергия бизнесов', () => {
  it('даёт кофейне +10% только при активной пекарне', () => {
    const withBakery = businessMonthlyResult(
      P0,
      makeBusiness('cafe'),
      0,
      synergyForBusiness('cafe', new Set<BusinessType>(['bakery'])).multiplier,
    );
    const withoutBakery = businessMonthlyResult(
      P0,
      makeBusiness('cafe'),
      0,
      synergyForBusiness('cafe', new Set<BusinessType>(['bar'])).multiplier,
    );
    expect(withBakery.revenue).toBe(792);
    expect(withBakery.synergyApplied).toBe(true);
    expect(withoutBakery.revenue).toBe(720);
    expect(withoutBakery.synergyApplied).toBe(false);
  });

  it('не складывает бонус от двух пекарен', () => {
    const plots = {
      p0: makeOwnedPlot('p0', makeBusiness('bakery')),
      p1: makeOwnedPlot('p1', makeBusiness('bakery')),
    };
    const active = activeBusinessTypes(plots, 'player');
    expect(active.size).toBe(1);
    expect(synergyForBusiness('cafe', active).multiplier).toBeCloseTo(1.1);
  });

  it('не считает закрытую или строящуюся пекарню активной', () => {
    const plots = {
      p0: makeOwnedPlot('p0', makeBusiness('bakery', { open: false })),
      p1: makeOwnedPlot(
        'p1',
        makeBusiness('bakery', { constructionEndsCycle: 2 }),
      ),
      p2: makeOwnedPlot('p2', makeBusiness('bar')),
    };
    expect([...activeBusinessTypes(plots, 'player')]).toEqual(['bar']);
  });

  it('усиливает отель баром, но не кофейню, и не усиливает сам себя', () => {
    expect(
      synergyForBusiness('hotel', new Set<BusinessType>(['bar'])).multiplier,
    ).toBeCloseTo(1.1);
    expect(
      synergyForBusiness('cafe', new Set<BusinessType>(['bar'])).multiplier,
    ).toBe(1);
    expect(
      synergyForBusiness('bakery', new Set<BusinessType>(['bakery'])).multiplier,
    ).toBe(1);
    expect(
      synergyForBusiness('bar', new Set<BusinessType>(['bar'])).multiplier,
    ).toBe(1);
  });

  it('добавляет суффикс синергии в строку итогов месяца', () => {
    const result = endMonth({
      cycle: 1,
      player: makeTestPlayer({ cash: 1000 }),
      plots: {
        p0: makeOwnedPlot('p0', makeBusiness('cafe')),
        p1: makeOwnedPlot('p1', makeBusiness('bakery')),
      },
      villageScore: 0,
      slept: true,
      sleepEnergy: 100,
    });
    const cafeLine = result.summary.lines.find((line) =>
      line.name.startsWith('Кофейня'),
    );
    const bakeryLine = result.summary.lines.find((line) =>
      line.name.startsWith('Пекарня'),
    );
    expect(cafeLine?.name).toBe('Кофейня — ур. 1 · пекарня +10%');
    expect(cafeLine?.revenue).toBe(792);
    expect(bakeryLine?.name).not.toContain('+10%');
  });

  it('считает очки деревни для новых бизнесов', () => {
    const plots = {
      p0: makeOwnedPlot('p0', makeBusiness('bakery')),
      p2: makeOwnedPlot('p2', makeBusiness('bar')),
    };
    expect(calculateVillageScore(plots)).toBe(7);
  });
});

describe('withQuestReward', () => {
  it('добавляет строку награды и пересчитывает итоги', () => {
    const summary: MonthSummary = {
      cycle: 1,
      lines: [],
      allowance: 200,
      totalRevenue: 0,
      totalExpenses: 0,
      net: 0,
      capital: 0,
      penaltyApplied: false,
      message: 'Месяц завершён.',
    };
    const rewarded = withQuestReward(summary, 2500, 'Квест', 12500);
    expect(rewarded.lines).toEqual([
      { name: 'Квест', revenue: 2500, expenses: 0, net: 2500 },
    ]);
    expect(rewarded.totalRevenue).toBe(2500);
    expect(rewarded.totalExpenses).toBe(0);
    expect(rewarded.net).toBe(2500);
    expect(rewarded.capital).toBe(12500);
    expect(summary.lines).toHaveLength(0);
  });
});
```

- [ ] **Step 2: Запустить тесты и убедиться, что они падают**

Run: `npx vitest run tests/economy.test.ts`
Expected: FAIL — экспорт `activeBusinessTypes` отсутствует, `synergyApplied` равен `undefined`.

- [ ] **Step 3: Реализовать синергию и награду**

В `src/systems/economy.ts` добавить `BUSINESS_LIST` в импорт баланса и `BusinessType` в импорт типов.

После `propertyTaxForPlot` добавить:

```ts
export interface SynergyApplication {
  multiplier: number;
  support: BusinessType | null;
  rate: number;
}

export function activeBusinessTypes(
  plots: Record<string, PlotState>,
  ownerId: string,
): Set<BusinessType> {
  const types = new Set<BusinessType>();
  for (const plot of Object.values(plots)) {
    if (plot.ownerId !== ownerId || !plot.business) continue;
    if (
      plot.business.constructionEndsCycle !== null ||
      !plot.business.open
    ) {
      continue;
    }
    types.add(plot.business.type);
  }
  return types;
}

export function synergyForBusiness(
  type: BusinessType,
  activeTypes: ReadonlySet<BusinessType>,
): SynergyApplication {
  let best: SynergyApplication = {
    multiplier: 1,
    support: null,
    rate: 0,
  };
  for (const support of BUSINESS_LIST) {
    const synergy = support.synergy;
    if (!synergy || synergy.target !== type || support.type === type) {
      continue;
    }
    if (!activeTypes.has(support.type)) continue;
    if (synergy.rate > best.rate) {
      best = {
        multiplier: 1 + synergy.rate,
        support: support.type,
        rate: synergy.rate,
      };
    }
  }
  return best;
}
```

В интерфейс `BusinessMonthlyResult` добавить:

```ts
  synergyApplied: boolean;
```

Заменить сигнатуру и тело `businessMonthlyResult`:

```ts
export function businessMonthlyResult(
  plotDef: PlotDef,
  business: BusinessState,
  villageScore: number,
  synergyMultiplier = 1,
): BusinessMonthlyResult {
  const def = BUSINESS_DEFS[business.type];
  const propertyTax = propertyTaxForPlot(plotDef, business);
  if (!business.open) {
    return {
      revenue: 0,
      expenses: propertyTax,
      net: -propertyTax,
      propertyTax,
      synergyApplied: false,
    };
  }
  const price = PRICE_MULTIPLIERS[business.priceLevel];
  const employeeFactor = business.employee ? 1 : NO_EMPLOYEE_REVENUE_FACTOR;
  const baseRevenue =
    def.baseRevenue *
    levelMultiplier(business.level) *
    conditionMultiplier(business.condition) *
    price.price *
    price.traffic *
    employeeFactor *
    CORE_TRAFFIC *
    villageTrafficBonus(villageScore) *
    (business.shiftBonus ? 1.1 : 1) *
    synergyMultiplier;
  const revenue = baseRevenue + business.pendingRevenue;
  const expenses =
    revenue * def.supplyRate +
    (business.employee ? def.salary : 0) +
    revenue * SALES_TAX_RATE +
    propertyTax;
  return {
    revenue: Math.round(revenue),
    expenses: Math.round(expenses),
    net: Math.round(revenue - expenses),
    propertyTax,
    synergyApplied: synergyMultiplier > 1,
  };
}
```

В `endMonth` сразу после клонирования данных добавить:

```ts
  const activeTypes = activeBusinessTypes(plots, player.id);
```

В ветке открытого бизнеса заменить расчёт:

```ts
      } else {
        const synergy = synergyForBusiness(business.type, activeTypes);
        const result = businessMonthlyResult(
          def,
          business,
          input.villageScore,
          synergy.multiplier,
        );
        const suffix =
          result.synergyApplied && synergy.support
            ? ` · ${BUSINESS_DEFS[synergy.support].name.toLowerCase()} +${Math.round(
                synergy.rate * 100,
              )}%`
            : '';
        line = {
          name: `${businessDef.name} — ур. ${business.level}${suffix}`,
          revenue: result.revenue,
          expenses: result.expenses,
          net: result.net,
        };
```

После `endMonth` перед `MonthSummary` добавить:

```ts
export function withQuestReward(
  summary: MonthSummary,
  reward: number,
  label: string,
  capital: number,
): MonthSummary {
  return {
    ...summary,
    lines: [
      ...summary.lines,
      {
        name: label,
        revenue: reward,
        expenses: 0,
        net: reward,
      },
    ],
    totalRevenue: summary.totalRevenue + reward,
    net: summary.net + reward,
    capital,
  };
}
```

- [ ] **Step 4: Запустить тесты и убедиться, что они проходят**

Run: `npx vitest run tests/economy.test.ts`
Expected: PASS — все тесты файла зелёные.

- [ ] **Step 5: Коммит**

```bash
git add src/systems/economy.ts tests/economy.test.ts
git commit -m "feat: add business synergy and quest reward lines"
```

---

### Task 3: Квесты 3–5 и тексты Марины

**Files:**
- Modify: `src/data/quests.ts`
- Modify: `src/systems/quests.ts`
- Test: `tests/quests.test.ts`

**Interfaces:**
- Consumes: `QUEST_REWARDS`, `FINAL_CAPITAL_TARGET`, `BusinessType`, `PlayerState`.
- Produces:
  - `QUEST_STAGE_SPECIALTY = 3`, `QUEST_STAGE_SECOND_BUSINESS = 4`, `QUEST_STAGE_CAPITAL = 5`, `QUEST_STAGE_DONE = 6`
  - `QUESTS` из 6 записей с ID `letter`, `inheritance`, `first_deal`, `specialty`, `second_business`, `tycoon`
  - `completeSpecialty(player, type): QuestResult`
  - `completeSecondBusiness(player, type): QuestResult`
  - `completeTycoon(player, capital): QuestResult`

- [ ] **Step 1: Написать падающие тесты квестов**

В `tests/quests.test.ts` заменить импорт из `../src/systems/quests` на:

```ts
import {
  chooseWorkshop,
  completeFirstDeal,
  completeSecondBusiness,
  completeSpecialty,
  completeTycoon,
  markWorkshopSnack,
  talkToNikita,
  workshopFoodAvailable,
} from '../src/systems/quests';
```

Добавить импорт:

```ts
import { activeQuest } from '../src/data/quests';
```

Добавить в конец файла:

```ts
describe('квесты 3–5', () => {
  it('принимает пекарню или бар на стадии 3 и платит $1 200', () => {
    const bakery = completeSpecialty(
      makeTestPlayer({ cash: 500, questStage: 3 }),
      'bakery',
    );
    expect(bakery.ok).toBe(true);
    expect(bakery.player.cash).toBe(500 + QUEST_REWARDS.specialty);
    expect(bakery.player.questStage).toBe(4);
    expect(bakery.player.questFlags.specialty).toBe('bakery');

    const bar = completeSpecialty(
      makeTestPlayer({ cash: 500, questStage: 3 }),
      'bar',
    );
    expect(bar.ok).toBe(true);
    expect(bar.player.questFlags.specialty).toBe('bar');
    expect(bar.player.questStage).toBe(4);
  });

  it('не двигает квест от кофейни, магазина или отеля', () => {
    for (const type of ['cafe', 'shop', 'hotel'] as const) {
      const result = completeSpecialty(
        makeTestPlayer({ questStage: 3 }),
        type,
      );
      expect(result.ok).toBe(false);
      expect(result.player.questStage).toBe(3);
    }
  });

  it('принимает второй новый бизнес в любом порядке', () => {
    const afterBakery = completeSecondBusiness(
      makeTestPlayer({
        cash: 100,
        questStage: 4,
        questFlags: { specialty: 'bakery' },
      }),
      'bar',
    );
    expect(afterBakery.ok).toBe(true);
    expect(afterBakery.player.cash).toBe(100 + QUEST_REWARDS.secondBusiness);
    expect(afterBakery.player.questStage).toBe(5);
    expect(afterBakery.player.questFlags.secondBusiness).toBe('done');

    const afterBar = completeSecondBusiness(
      makeTestPlayer({
        cash: 100,
        questStage: 4,
        questFlags: { specialty: 'bar' },
      }),
      'bakery',
    );
    expect(afterBar.ok).toBe(true);
    expect(afterBar.player.questStage).toBe(5);
  });

  it('не принимает повторную стройку того же типа', () => {
    const result = completeSecondBusiness(
      makeTestPlayer({
        questStage: 4,
        questFlags: { specialty: 'bakery' },
      }),
      'bakery',
    );
    expect(result.ok).toBe(false);
    expect(result.player.questStage).toBe(4);
    expect(result.message).toContain('второй');
  });

  it('даёт награду за капитал только на стадии 5 и при $10 000', () => {
    const early = completeTycoon(
      makeTestPlayer({ questStage: 4 }),
      20000,
    );
    expect(early.ok).toBe(false);

    const poor = completeTycoon(
      makeTestPlayer({ cash: 100, questStage: 5 }),
      FINAL_CAPITAL_TARGET - 1,
    );
    expect(poor.ok).toBe(false);
    expect(poor.player.questStage).toBe(5);

    const rich = completeTycoon(
      makeTestPlayer({ cash: 100, questStage: 5 }),
      FINAL_CAPITAL_TARGET,
    );
    expect(rich.ok).toBe(true);
    expect(rich.player.cash).toBe(100 + QUEST_REWARDS.tycoon);
    expect(rich.player.questStage).toBe(6);
    expect(rich.player.questFlags.tycoon).toBe('done');
  });

  it('показывает старый сейв на стадии 3 как новый квест', () => {
    expect(activeQuest(3)?.id).toBe('specialty');
    expect(activeQuest(4)?.id).toBe('second_business');
    expect(activeQuest(5)?.id).toBe('tycoon');
  });
});
```

В начало файла добавить `FINAL_CAPITAL_TARGET` в импорт баланса:

```ts
import { FINAL_CAPITAL_TARGET, QUEST_REWARDS } from '../src/data/balance';
```

- [ ] **Step 2: Запустить тест и убедиться, что он падает**

Run: `npx vitest run tests/quests.test.ts`
Expected: FAIL — экспорты `completeSpecialty`, `completeSecondBusiness`, `completeTycoon` отсутствуют.

- [ ] **Step 3: Реализовать данные и переходы квестов**

Заменить `src/data/quests.ts` целиком на:

```ts
export const QUEST_STAGE_TALK_NIKITA = 0;
export const QUEST_STAGE_WORKSHOP = 1;
export const QUEST_STAGE_BUY_PLOT = 2;
export const QUEST_STAGE_SPECIALTY = 3;
export const QUEST_STAGE_SECOND_BUSINESS = 4;
export const QUEST_STAGE_CAPITAL = 5;
export const QUEST_STAGE_DONE = 6;

export interface QuestDef {
  id: string;
  title: string;
  description: string;
  objective: string;
  rewardText: string;
}

export const QUESTS: QuestDef[] = [
  {
    id: 'letter',
    title: 'Письмо из Тихого Ключа',
    description: 'Поговорите с Никитой на центральной площади.',
    objective: 'Найдите Никиту у площади',
    rewardText: '$1 000',
  },
  {
    id: 'inheritance',
    title: 'Наследство',
    description: 'Осмотрите мастерскую деда и решите, что с ней делать.',
    objective: 'Подойдите к мастерской',
    rewardText: 'Комната или $800',
  },
  {
    id: 'first_deal',
    title: 'Первая сделка',
    description: 'Купите любой участок у деревни.',
    objective: 'Купите участок',
    rewardText: '$700 + бесплатная лицензия',
  },
  {
    id: 'specialty',
    title: 'Свежий хлеб или вечерний свет',
    description: 'Постройте пекарню или бар — деревне нужна новая точка притяжения.',
    objective: 'Постройте пекарню или бар',
    rewardText: '$1 200',
  },
  {
    id: 'second_business',
    title: 'Вторая точка',
    description: 'Постройте второй из двух новых бизнесов: пекарню после бара или бар после пекарни.',
    objective: 'Постройте второй новый бизнес',
    rewardText: '$1 500',
  },
  {
    id: 'tycoon',
    title: 'Хозяин долины',
    description: 'Достигните капитала $10 000 и закрепите успех.',
    objective: 'Достигните капитала $10 000',
    rewardText: '$2 500',
  },
];

export function activeQuest(stage: number): QuestDef | null {
  return QUESTS[stage] ?? null;
}

export function questTitle(stage: number): string {
  return activeQuest(stage)?.title ?? 'Все квесты выполнены';
}

export function questObjective(stage: number): string {
  return activeQuest(stage)?.objective ?? 'Стройте долину и зарабатывайте капитал';
}

export const NIKITA_LINES = [
  'Здравствуй. Ты внук Михаила? Он оставил тебе мастерскую и это письмо.',
  'Деревня у нас тихая, но земля хорошая. Если возьмёшься за дело — здесь можно подняться.',
  'Начни с малого: купи участок да поставь кафе. Люди ходят голодные, а кормить их некому.',
];

export const WORKSHOP_LINES = [
  'Старая мастерская деда. Пахнет стружкой и пылью.',
  'Можно восстановить: $300, зато будет где спать и чинить вещи со скидкой.',
  'Или продать материалы: $800 сразу, но комнаты не будет.',
];

export const MARINA_LINES = [
  'Я Марина, помощница мэра. Слежу за лицензиями и участками.',
  'Купишь участок — получишь лицензию на первый бизнес бесплатно. Дальше лицензии дорожают.',
  'Если построишь кофейню, люди потянутся. Ну а отель — это уже серьёзно.',
  'Пекарня снабжает кофейни свежей выпечкой: их выручка растёт на 10%.',
  'Бар собирает вечерних гостей, а отели рядом получают +10% выручки.',
];
```

В `src/systems/quests.ts` заменить первый импорт:

```ts
import {
  FINAL_CAPITAL_TARGET,
  QUEST_REWARDS,
  WORKSHOP_RESTORE_COST,
} from '../data/balance';
import {
  QUEST_STAGE_CAPITAL,
  QUEST_STAGE_DONE,
  QUEST_STAGE_SECOND_BUSINESS,
  QUEST_STAGE_SPECIALTY,
} from '../data/quests';
import type { BusinessType, PlayerState } from '../data/types';
```

После `noChange` добавить:

```ts
type SpecialtyBusiness = 'bakery' | 'bar';

function isSpecialtyBusiness(type: BusinessType): type is SpecialtyBusiness {
  return type === 'bakery' || type === 'bar';
}
```

После `completeFirstDeal` добавить:

```ts
export function completeSpecialty(
  player: PlayerState,
  type: BusinessType,
): QuestResult {
  if (player.questStage !== QUEST_STAGE_SPECIALTY) {
    return noChange(player, 'Сейчас этот квест не активен.');
  }
  if (!isSpecialtyBusiness(type)) {
    return noChange(player, 'Для квеста нужна пекарня или бар.');
  }
  const next = clonePlayer(player);
  next.cash += QUEST_REWARDS.specialty;
  next.questStage = QUEST_STAGE_SECOND_BUSINESS;
  next.questFlags = { ...next.questFlags, specialty: type };
  return {
    ok: true,
    player: next,
    reward: QUEST_REWARDS.specialty,
    message: `Новый бизнес построен. Награда $${QUEST_REWARDS.specialty}.`,
    completed: true,
  };
}

export function completeSecondBusiness(
  player: PlayerState,
  type: BusinessType,
): QuestResult {
  if (player.questStage !== QUEST_STAGE_SECOND_BUSINESS) {
    return noChange(player, 'Сейчас этот квест не активен.');
  }
  const first = player.questFlags.specialty;
  if (first !== 'bakery' && first !== 'bar') {
    return noChange(player, 'Сначала постройте пекарню или бар.');
  }
  if (!isSpecialtyBusiness(type)) {
    return noChange(player, 'Для квеста нужен второй новый бизнес.');
  }
  if (type === first) {
    return noChange(
      player,
      'Нужен второй новый бизнес: постройте бар после пекарни или пекарню после бара.',
    );
  }
  const next = clonePlayer(player);
  next.cash += QUEST_REWARDS.secondBusiness;
  next.questStage = QUEST_STAGE_CAPITAL;
  next.questFlags = { ...next.questFlags, secondBusiness: 'done' };
  return {
    ok: true,
    player: next,
    reward: QUEST_REWARDS.secondBusiness,
    message: `Вторая точка открыта. Награда $${QUEST_REWARDS.secondBusiness}.`,
    completed: true,
  };
}

export function completeTycoon(
  player: PlayerState,
  capital: number,
): QuestResult {
  if (player.questStage !== QUEST_STAGE_CAPITAL) {
    return noChange(player, 'Квест на капитал ещё не активен.');
  }
  if (capital < FINAL_CAPITAL_TARGET) {
    return noChange(
      player,
      `Нужен капитал $${FINAL_CAPITAL_TARGET}. Сейчас: $${Math.round(capital)}.`,
    );
  }
  const next = clonePlayer(player);
  next.cash += QUEST_REWARDS.tycoon;
  next.questStage = QUEST_STAGE_DONE;
  next.questFlags = { ...next.questFlags, tycoon: 'done' };
  return {
    ok: true,
    player: next,
    reward: QUEST_REWARDS.tycoon,
    message: `Капитал $${FINAL_CAPITAL_TARGET} достигнут. Награда $${QUEST_REWARDS.tycoon}.`,
    completed: true,
  };
}
```

- [ ] **Step 4: Запустить тесты и убедиться, что они проходят**

Run: `npx vitest run tests/quests.test.ts`
Expected: PASS — все тесты файла зелёные.

- [ ] **Step 5: Коммит**

```bash
git add src/data/quests.ts src/systems/quests.ts tests/quests.test.ts
git commit -m "feat: add specialty and tycoon quests"
```

---

### Task 4: 40 участков и перенос декораций

**Files:**
- Modify: `src/data/plots.ts:18-84`
- Modify: `src/data/world.ts:239`, `src/data/world.ts:241`
- Modify: `tests/world.test.ts`
- Modify: `tests/economy.test.ts:228-232`
- Delete: `tests/tmp-verify.test.ts` (если существует)

**Interfaces:**
- Consumes: `PLOT_SIDES`, `PLOT_PRICES`, `Zone`.
- Produces:
  - `PLOT_DEFS` длиной 40, ID `p0`–`p39`.
  - `p30`–`p39` с зоной `expansion` и точными координатами из спеки.
  - `PLATFORMS` с `boulder-meadow` в `(-40, 32)` и `hay-bales` в `(26, -3)`.

- [ ] **Step 1: Написать падающие тесты раскладки**

В `tests/world.test.ts` расширить импорт из `../src/data/plots`:

```ts
import {
  CLINIC_POSITION,
  NPC_CAFE_POSITION,
  NPC_HOTEL_POSITION,
  PLOT_DEFS,
  PLOT_SIDES,
  SQUARE,
  TOWN_HALL_POSITION,
  WORKSHOP_POSITION,
  plotCorners,
  plotLocalToWorld,
} from '../src/data/plots';
import type { District, PlotSize } from '../src/data/types';
import {
  BRIDGE,
  LAKE,
  PLATFORMS,
  RIVER,
  ROADS,
  WATER_LEVEL,
  WORLD_BOUNDS,
} from '../src/data/world';
```

Перед `describe('раскладка мира', ...)` добавить:

```ts
interface LayoutRow {
  id: string;
  x: number;
  z: number;
  size: PlotSize;
  district: District;
  rotation: number;
  price: number;
}

const FIRST_THIRTY: LayoutRow[] = [
  { id: 'p0', x: -38, z: -98, size: 'S', district: 'center', rotation: 15, price: 500 },
  { id: 'p1', x: 44, z: -110, size: 'S', district: 'center', rotation: -15, price: 500 },
  { id: 'p2', x: -42, z: -64, size: 'M', district: 'center', rotation: 80, price: 750 },
  { id: 'p3', x: 42, z: -68, size: 'M', district: 'center', rotation: -80, price: 750 },
  { id: 'p4', x: -40, z: -38, size: 'L', district: 'center', rotation: 165, price: 1100 },
  { id: 'p5', x: 40, z: -40, size: 'L', district: 'center', rotation: -165, price: 1100 },
  { id: 'p6', x: -34, z: -10, size: 'S', district: 'center', rotation: 95, price: 500 },
  { id: 'p7', x: 14, z: -12, size: 'S', district: 'center', rotation: -95, price: 500 },
  { id: 'p8', x: 100, z: -118, size: 'M', district: 'river', rotation: 82, price: 750 },
  { id: 'p9', x: 98, z: -86, size: 'M', district: 'river', rotation: 95, price: 750 },
  { id: 'p10', x: 98, z: -56, size: 'L', district: 'river', rotation: 88, price: 1100 },
  { id: 'p11', x: 94, z: -26, size: 'L', district: 'river', rotation: 92, price: 1100 },
  { id: 'p12', x: 88, z: 0, size: 'S', district: 'river', rotation: 84, price: 500 },
  { id: 'p13', x: 78, z: 30, size: 'S', district: 'river', rotation: 74, price: 500 },
  { id: 'p14', x: 66, z: 52, size: 'M', district: 'river', rotation: 62, price: 750 },
  { id: 'p15', x: 40, z: 64, size: 'M', district: 'river', rotation: 52, price: 750 },
  { id: 'p16', x: -66, z: -102, size: 'L', district: 'hill', rotation: -10, price: 1100 },
  { id: 'p17', x: -98, z: -94, size: 'L', district: 'hill', rotation: -25, price: 1100 },
  { id: 'p18', x: -68, z: -70, size: 'S', district: 'hill', rotation: 20, price: 500 },
  { id: 'p19', x: -96, z: -58, size: 'S', district: 'hill', rotation: 25, price: 500 },
  { id: 'p20', x: -74, z: -38, size: 'M', district: 'hill', rotation: -10, price: 750 },
  { id: 'p21', x: -104, z: -26, size: 'M', district: 'hill', rotation: 30, price: 750 },
  { id: 'p22', x: -62, z: -14, size: 'L', district: 'hill', rotation: 8, price: 1100 },
  { id: 'p23', x: -90, z: -2, size: 'L', district: 'hill', rotation: -15, price: 1100 },
  { id: 'p24', x: -34, z: 18, size: 'S', district: 'meadow', rotation: 15, price: 500 },
  { id: 'p25', x: 18, z: 24, size: 'S', district: 'meadow', rotation: -10, price: 500 },
  { id: 'p26', x: -56, z: 40, size: 'M', district: 'meadow', rotation: 25, price: 750 },
  { id: 'p27', x: -30, z: 52, size: 'M', district: 'meadow', rotation: 5, price: 750 },
  { id: 'p28', x: 22, z: -126, size: 'L', district: 'meadow', rotation: -5, price: 1100 },
  { id: 'p29', x: -34, z: -128, size: 'L', district: 'meadow', rotation: 10, price: 1100 },
];

const NEW_TEN: LayoutRow[] = [
  { id: 'p30', x: -5, z: -30, size: 'M', district: 'center', rotation: 0, price: 750 },
  { id: 'p31', x: -20, z: -89, size: 'S', district: 'center', rotation: 0, price: 500 },
  { id: 'p32', x: 98, z: 37, size: 'L', district: 'river', rotation: -15, price: 1100 },
  { id: 'p33', x: 62, z: -123, size: 'S', district: 'river', rotation: -15, price: 500 },
  { id: 'p34', x: -86, z: -120, size: 'L', district: 'hill', rotation: -15, price: 1100 },
  { id: 'p35', x: -56, z: 8, size: 'M', district: 'hill', rotation: 0, price: 750 },
  { id: 'p36', x: -106, z: -72, size: 'S', district: 'hill', rotation: 30, price: 500 },
  { id: 'p37', x: 0, z: 8, size: 'L', district: 'meadow', rotation: -15, price: 1100 },
  { id: 'p38', x: -6, z: 30, size: 'M', district: 'meadow', rotation: -15, price: 750 },
  { id: 'p39', x: 24, z: 8, size: 'S', district: 'meadow', rotation: -15, price: 500 },
];

function layoutRow(plot: (typeof PLOT_DEFS)[number]) {
  return {
    id: plot.id,
    x: plot.x,
    z: plot.z,
    size: plot.size,
    district: plot.district,
    rotation: Math.round(((plot.rotation * 180) / Math.PI) * 10000) / 10000,
    price: plot.price,
    index: plot.index,
  };
}
```

Заменить первый тест `сохраняет 30 участков...` на два теста:

```ts
  it('содержит 40 участков и сохраняет первые 30 без изменений', () => {
    expect(PLOT_DEFS).toHaveLength(40);
    expect(PLOT_DEFS.map((plot) => plot.id)).toEqual(
      Array.from({ length: 40 }, (_, index) => `p${index}`),
    );
    expect(PLOT_DEFS.map(layoutRow)).toEqual(
      [...FIRST_THIRTY, ...NEW_TEN].map((row, index) => ({
        ...row,
        index,
      })),
    );
    expect(PLOT_DEFS.slice(0, 30).every((plot) => plot.zone === 'core')).toBe(
      true,
    );
    expect(
      PLOT_DEFS.slice(30).every((plot) => plot.zone === 'expansion'),
    ).toBe(true);
    for (const plot of PLOT_DEFS) {
      expect(plot.width).toBe(PLOT_SIDES[plot.size]);
      expect(plot.depth).toBe(PLOT_SIDES[plot.size]);
    }
  });

  it('сохраняет прежний паттерн размеров S/S/M/M/L/L у первых 30', () => {
    for (const plot of PLOT_DEFS.slice(0, 30)) {
      const expected = ['S', 'S', 'M', 'M', 'L', 'L'][plot.index % 6];
      expect(plot.size).toBe(expected);
      expect(plot.price).toBeGreaterThan(0);
      expect(plot.rotation).toBeTypeOf('number');
    }
  });
```

Добавить после теста `дороги не проходят через участки`:

```ts
  it('переносит декоративные площадки и не пересекает ими участки и дороги', () => {
    const moved = ['boulder-meadow', 'hay-bales'];
    const expected = {
      'boulder-meadow': { x: -40, z: 32 },
      'hay-bales': { x: 26, z: -3 },
    } as const;

    for (const id of moved) {
      const platform = PLATFORMS.find((item) => item.id === id);
      expect(platform, `площадка ${id}`).toBeDefined();
      expect(platform).toMatchObject(expected[id as keyof typeof expected]);

      for (const plot of PLOT_DEFS) {
        expect(
          rectanglesOverlap(aabbCorners(platform!), plotCorners(plot)),
          `${id} пересекает ${plot.id}`,
        ).toBe(false);
      }

      const half = Math.hypot(platform!.width, platform!.depth) / 2;
      for (const road of ROADS) {
        for (let i = 0; i < road.points.length - 1; i += 1) {
          const [ax, az] = road.points[i];
          const [bx, bz] = road.points[i + 1];
          const distance = distanceToSegment(
            platform!.x,
            platform!.z,
            ax,
            az,
            bx,
            bz,
          );
          expect(
            distance,
            `${id} пересекает дорогу ${road.id}`,
          ).toBeGreaterThan(half + road.width / 2 + 0.5);
        }
      }
    }
  });
```

- [ ] **Step 2: Запустить тесты и убедиться, что они падают**

Run: `npx vitest run tests/world.test.ts`
Expected: FAIL — `PLOT_DEFS` содержит 30 элементов, координаты декораций старые.

- [ ] **Step 3: Добавить участки и перенести декорации**

В `src/data/plots.ts` в интерфейс `PlotSeed` добавить поле:

```ts
  zone?: Zone;
```

В `PLOT_DEFS` заменить строку зоны на:

```ts
    zone: seed.zone ?? 'core',
```

В конец массива `SEEDS` после существующих 30 записей добавить:

```ts
  // Расширение 3A: свободные карманы вдоль существующих улиц.
  { x: -5, z: -30, size: 'M', district: 'center', rotation: 0, zone: 'expansion' },
  { x: -20, z: -89, size: 'S', district: 'center', rotation: 0, zone: 'expansion' },
  { x: 98, z: 37, size: 'L', district: 'river', rotation: -15, zone: 'expansion' },
  { x: 62, z: -123, size: 'S', district: 'river', rotation: -15, zone: 'expansion' },
  { x: -86, z: -120, size: 'L', district: 'hill', rotation: -15, zone: 'expansion' },
  { x: -56, z: 8, size: 'M', district: 'hill', rotation: 0, zone: 'expansion' },
  { x: -106, z: -72, size: 'S', district: 'hill', rotation: 30, zone: 'expansion' },
  { x: 0, z: 8, size: 'L', district: 'meadow', rotation: -15, zone: 'expansion' },
  { x: -6, z: 30, size: 'M', district: 'meadow', rotation: -15, zone: 'expansion' },
  { x: 24, z: 8, size: 'S', district: 'meadow', rotation: -15, zone: 'expansion' },
```

В `src/data/world.ts` заменить две строки:

```ts
  { id: 'boulder-meadow', kind: 'boulder', x: -40, z: 32, width: 3.4, depth: 3, offset: 1.1 },
```

и

```ts
  { id: 'hay-bales', kind: 'hay', x: 26, z: -3, width: 4.4, depth: 2.6, offset: 0.8 },
```

В `tests/economy.test.ts` обновить старый тест на увольнение сотрудников под 40 участков:

```ts
    // 40 plots × $25 property tax exceeds allowance and cash
    expect(result.player.cash).toBe(0);
    expect(result.plots.p0.business?.employee).toBe(false);
    expect(result.plots.p0.business?.open).toBe(false);
    expect(result.summary.message).toContain('Сотрудники уволились: 40');
```

- [ ] **Step 4: Удалить временный тест и запустить тесты мира**

```bash
if (Test-Path tests/tmp-verify.test.ts) { Remove-Item tests/tmp-verify.test.ts }
npx vitest run tests/world.test.ts
```

Expected: PASS — 40 участков, первые 30 совпадают со снимком, новые участки и декорации проходят проверки.

- [ ] **Step 5: Прогнать все юнит-тесты**

Run: `npm test`
Expected: PASS — все тесты.

- [ ] **Step 6: Коммит**

```bash
git add src/data/plots.ts src/data/world.ts tests/world.test.ts
git commit -m "feat: expand village to 40 plots"
```

---

### Task 5: Интеграция квестов в store

**Files:**
- Modify: `src/store/gameStore.ts:41`, `src/store/gameStore.ts:58-71`, `src/store/gameStore.ts:952-1004`, `src/store/gameStore.ts:1407-1435`
- Modify: `e2e/smoke.spec.ts`

**Interfaces:**
- Consumes: `completeSpecialty`, `completeSecondBusiness`, `completeTycoon`, `withQuestReward`, `calculateCapital`, `QUEST_STAGE_SPECIALTY`, `QUEST_STAGE_SECOND_BUSINESS`.
- Produces: успешная стройка двигает стадии 3→4→5; конец месяца с капиталом `>= FINAL_CAPITAL_TARGET` двигает 5→6 и добавляет строку награды.

- [ ] **Step 1: Написать падающий e2e-сценарий квестовой цепочки**

В `e2e/smoke.spec.ts` расширить глобальный тип стора, чтобы сценарий мог менять состояние:

```ts
    __VALLEY_GAME__?: {
      getState: () => any;
      setState: (partial: any) => void;
    };
```

После основного теста (перед закрывающей `});` блока `describe`) добавить:

```ts
  test('строит пекарню и бар, получает награды и завершает квест на капитал', async ({
    page,
  }) => {
    await resetStorage(page);
    await startNewGame(page);

    await page.evaluate(() => {
      const store = window.__VALLEY_GAME__!;
      const current = store.getState();
      store.setState({
        player: {
          ...current.player,
          cash: 9000,
          ap: 2,
          questStage: 3,
        },
        plots: {
          ...current.plots,
          p0: { ...current.plots.p0, ownerId: current.player.id },
          p2: { ...current.plots.p2, ownerId: current.player.id },
        },
      });
    });

    await page.evaluate(() => {
      window.__VALLEY_GAME__!.getState().inspectPlot('p0');
    });
    await page.getByRole('button', { name: 'Строить · $2 750' }).click();
    await expect(
      page.getByRole('heading', { name: 'Стройка идёт' }),
    ).toBeVisible();

    let result = await page.evaluate(() => {
      const state = window.__VALLEY_GAME__!.getState();
      return {
        stage: state.player.questStage,
        cash: state.player.cash,
        business: state.plots.p0.business?.type,
      };
    });
    expect(result).toEqual({
      stage: 4,
      cash: 7450,
      business: 'bakery',
    });

    await page.evaluate(() => {
      window.__VALLEY_GAME__!.getState().inspectPlot('p2');
    });
    await page.getByRole('button', { name: 'Строить · $3 700' }).click();

    result = await page.evaluate(() => {
      const state = window.__VALLEY_GAME__!.getState();
      return {
        stage: state.player.questStage,
        cash: state.player.cash,
        business: state.plots.p2.business?.type,
      };
    });
    expect(result).toEqual({
      stage: 5,
      cash: 5250,
      business: 'bar',
    });

    await page.evaluate(() => {
      const store = window.__VALLEY_GAME__!;
      const current = store.getState();
      store.setState({
        player: { ...current.player, cash: 10000 },
      });
      store.getState().finishMonth(true, 100);
    });

    await expect(
      page.getByRole('dialog', { name: /Итоги месяца/ }),
    ).toBeVisible();
    await expect(
      page.getByRole('cell', { name: /Хозяин долины/ }),
    ).toBeVisible();

    const summary = await page.evaluate(() => {
      const state = window.__VALLEY_GAME__!.getState();
      return {
        stage: state.player.questStage,
        reward: state.summary?.lines.find((line: { name: string }) =>
          line.name.includes('Хозяин долины'),
        ),
      };
    });
    expect(summary.stage).toBe(6);
    expect(summary.reward).toEqual({
      name: 'Квест «Хозяин долины» — награда',
      revenue: 2500,
      expenses: 0,
      net: 2500,
    });

    await page.getByRole('button', { name: 'Продолжить' }).click();
  });
```

- [ ] **Step 2: Запустить e2e и убедиться, что сценарий падает**

Run: `npx playwright test e2e/smoke.spec.ts --grep "строит пекарню и бар"`
Expected: FAIL — после стройки пекарни стадия остаётся 3, награда не начислена.

- [ ] **Step 3: Подключить квесты в `buildBusiness`**

В `src/store/gameStore.ts` заменить импорт из `../data/quests`:

```ts
import {
  MARINA_LINES,
  NIKITA_LINES,
  QUEST_STAGE_SECOND_BUSINESS,
  QUEST_STAGE_SPECIALTY,
  WORKSHOP_LINES,
} from '../data/quests';
```

Заменить импорт из `../systems/quests`:

```ts
import {
  chooseWorkshop,
  completeFirstDeal,
  completeSecondBusiness,
  completeSpecialty,
  completeTycoon,
  markWorkshopSnack,
  talkToNikita,
  workshopFoodAvailable,
  type WorkshopChoice,
} from '../systems/quests';
```

Заменить импорт из `../systems/economy`:

```ts
import {
  calculateCapital,
  calculateVillageScore,
  clamp,
  endMonth,
  withQuestReward,
} from '../systems/economy';
```

В `buildBusiness` заменить блок от `const business = createBusiness(...)` до `persist();`:

```ts
      const business = createBusiness(type, state.cycle);
      business.constructionEndsCycle = state.cycle;
      let player: PlayerState = {
        ...state.player,
        cash: state.player.cash - total,
        ap: state.player.ap - 1,
        freeLicense: false,
      };
      let questMessage: string | null = null;
      if (player.questStage === QUEST_STAGE_SPECIALTY) {
        const quest = completeSpecialty(player, type);
        if (quest.ok) {
          player = quest.player;
          questMessage = quest.message;
        }
      } else if (player.questStage === QUEST_STAGE_SECOND_BUSINESS) {
        const quest = completeSecondBusiness(player, type);
        if (quest.ok) {
          player = quest.player;
          questMessage = quest.message;
        }
      }
      const plots: Record<string, PlotState> = {
        ...state.plots,
        [plotId]: {
          ...plot,
          business,
        },
      };
      set({ player, ...withScore(plots), selectedPlotId: plotId });
      notify(
        `${businessDef.name}: стройка началась. Объект откроется в следующем месяце.`,
        'good',
      );
      sfx('build');
      if (questMessage) {
        notify(questMessage, 'quest');
        sfx('quest');
      }
      persist();
```

- [ ] **Step 4: Подключить награду за капитал в `finishMonth`**

Заменить блок `finishMonth` от `const result = endMonth({` до `persist();`:

```ts
      const result = endMonth({
        cycle: state.cycle,
        player: state.player,
        plots: state.plots,
        villageScore: state.villageScore,
        slept,
        sleepEnergy,
      });
      let player = result.player;
      let summary = result.summary;
      const tycoon = completeTycoon(player, summary.capital);
      if (tycoon.ok) {
        player = tycoon.player;
        summary = withQuestReward(
          summary,
          tycoon.reward,
          'Квест «Хозяин долины» — награда',
          calculateCapital(player.cash, result.plots),
        );
      }
      const final = state.cycle >= state.maxCycles;
      set({
        cycle: final ? state.cycle : state.cycle + 1,
        cycleTime: 0,
        player,
        plots: result.plots,
        villageScore: result.villageScore,
        summary,
        summaryFinal: final,
        overlay: 'summary',
        dialogue: null,
        nearby: null,
        selectedPlotId: null,
      });
      resetRuntime();
      sfx('month');
      if (tycoon.ok) {
        notify(tycoon.message, 'quest');
        sfx('quest');
      }
      persist();
```

- [ ] **Step 5: Запустить e2e-сценарий**

Run: `npx playwright test e2e/smoke.spec.ts --grep "строит пекарню и бар"`
Expected: PASS — стадии 4, 5 и 6, строка награды в сводке, деньги списаны и начислены ровно один раз.

- [ ] **Step 6: Прогнать юнит-тесты и сборку**

```bash
npm test
npm run build
```

Expected: PASS — TypeScript не ругается на новые поля, сборка успешна.

- [ ] **Step 7: Коммит**

```bash
git add src/store/gameStore.ts e2e/smoke.spec.ts
git commit -m "feat: wire quest progression into game store"
```

---

### Task 6: UI синергии, 40 участков и новые буквы на карте

**Files:**
- Create: `src/ui/synergyText.ts`
- Create: `src/ui/businessVisuals.ts`
- Modify: `src/ui/BuildPanel.tsx`
- Modify: `src/ui/BusinessPanel.tsx`
- Modify: `src/ui/MapScreen.tsx:44`, `src/ui/MapScreen.tsx:468`, `src/ui/MapScreen.tsx:489`
- Modify: `src/ui/Hud.tsx:2`, `src/ui/Hud.tsx:10`, `src/ui/Hud.tsx:183-189`, `src/ui/Hud.tsx:348`
- Modify: `src/ui/MainMenu.tsx:2`, `src/ui/MainMenu.tsx:72-73`, `src/ui/MainMenu.tsx:155`
- Modify: `src/ui/QuestJournal.tsx:5-9`
- Modify: `src/styles.css:2082`, `src/styles.css:2364`
- Modify: `e2e/smoke.spec.ts`
- Test: `tests/synergy.test.ts` (create)

**Interfaces:**
- Consumes: `activeBusinessTypes`, `BUSINESS_DEFS`, `BusinessType`.
- Produces:
  - `synergyCopy(type, activeTypes): { title: string; detail: string; active: boolean } | null`
  - `BUSINESS_LETTER: Record<BusinessType, string>` с `П` и `Б`
  - `BUSINESS_MAP_COLOR: Record<BusinessType, string>`
  - Динамические `PLOT_DEFS.length` вместо числа 30.

- [ ] **Step 1: Написать падающий тест текстов синергии**

Создать `tests/synergy.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import type { BusinessType } from '../src/data/types';
import { synergyCopy } from '../src/ui/synergyText';

const set = (...types: BusinessType[]) => new Set(types);

describe('тексты синергии', () => {
  it('показывает бонус пекарни и его статус', () => {
    expect(synergyCopy('bakery', set())).toMatchObject({
      title: 'Бонус: +10% выручки кофейням',
      active: false,
    });
    expect(synergyCopy('bakery', set('cafe'))).toMatchObject({
      title: 'Бонус: +10% выручки кофейням',
      detail: 'Бонус активен: есть открытая кофейня.',
      active: true,
    });
  });

  it('показывает бонус бара и его статус', () => {
    expect(synergyCopy('bar', set())).toMatchObject({
      title: 'Бонус: +10% выручки отелям',
      active: false,
    });
    expect(synergyCopy('bar', set('hotel'))).toMatchObject({
      title: 'Бонус: +10% выручки отелям',
      detail: 'Бонус активен: есть открытый отель.',
      active: true,
    });
  });

  it('объясняет кофейне и отелю, кого не хватает', () => {
    expect(synergyCopy('cafe', set())?.title).toBe('Нужна пекарня для +10%');
    expect(synergyCopy('cafe', set('bakery'))?.title).toBe(
      'Пекарня работает: +10%',
    );
    expect(synergyCopy('hotel', set())?.title).toBe('Нужен бар для +10%');
    expect(synergyCopy('hotel', set('bar'))?.title).toBe('Бар работает: +10%');
  });

  it('не показывает блок магазину', () => {
    expect(synergyCopy('shop', set('bakery', 'bar'))).toBeNull();
  });
});
```

- [ ] **Step 2: Запустить тест и убедиться, что он падает**

Run: `npx vitest run tests/synergy.test.ts`
Expected: FAIL — модуль `src/ui/synergyText.ts` не существует.

- [ ] **Step 3: Создать общие тексты и визуальные константы**

Создать `src/ui/synergyText.ts`:

```ts
import { BUSINESS_DEFS } from '../data/balance';
import type { BusinessType } from '../data/types';

export interface SynergyCopy {
  title: string;
  detail: string;
  active: boolean;
}

const BOOSTED_DETAILS: Partial<
  Record<BusinessType, { active: string; inactive: string }>
> = {
  cafe: {
    active: 'Бонус активен: есть открытая кофейня.',
    inactive: 'Постройте и откройте кофейню, чтобы включить бонус.',
  },
  hotel: {
    active: 'Бонус активен: есть открытый отель.',
    inactive: 'Постройте и откройте отель, чтобы включить бонус.',
  },
};

const NEED_TITLE: Partial<Record<BusinessType, string>> = {
  cafe: 'Нужна пекарня для +10%',
  hotel: 'Нужен бар для +10%',
};

const ACTIVE_TITLE: Partial<Record<BusinessType, string>> = {
  cafe: 'Пекарня работает: +10%',
  hotel: 'Бар работает: +10%',
};

export function synergyCopy(
  type: BusinessType,
  activeTypes: ReadonlySet<BusinessType>,
): SynergyCopy | null {
  const def = BUSINESS_DEFS[type];
  if (def.synergy) {
    const active = activeTypes.has(def.synergy.target);
    const details = BOOSTED_DETAILS[def.synergy.target];
    return {
      title: `Бонус: ${def.synergy.label}`,
      detail: active
        ? details?.active ?? 'Бонус активен.'
        : details?.inactive ?? 'Нужен партнёр, чтобы включить бонус.',
      active,
    };
  }

  const support: BusinessType | null =
    type === 'cafe' ? 'bakery' : type === 'hotel' ? 'bar' : null;
  if (!support) return null;

  const supportDef = BUSINESS_DEFS[support];
  const active = activeTypes.has(support);
  return {
    title: active
      ? ACTIVE_TITLE[type] ?? '+10%'
      : NEED_TITLE[type] ?? 'Нужен партнёр для +10%',
    detail: active
      ? 'Бонус учтён в выручке этого бизнеса.'
      : `Постройте и откройте ${supportDef.name.toLowerCase()}.`,
    active,
  };
}
```

Создать `src/ui/businessVisuals.ts`:

```ts
import type { BusinessType } from '../data/types';

export const BUSINESS_LETTER: Record<BusinessType, string> = {
  cafe: 'К',
  shop: 'М',
  hotel: 'О',
  bakery: 'П',
  bar: 'Б',
};

export const BUSINESS_MAP_COLOR: Record<BusinessType, string> = {
  cafe: '#e2b065',
  shop: '#b9cd84',
  hotel: '#a9c7df',
  bakery: '#d9a05b',
  bar: '#8fd3c7',
};
```

- [ ] **Step 4: Показать синергию в панели стройки**

В `src/ui/BuildPanel.tsx` добавить импорты:

```ts
import { activeBusinessTypes } from '../systems/economy';
import { synergyCopy } from './synergyText';
```

После `const plot = plots[plotId];` добавить:

```ts
  const activeTypes = activeBusinessTypes(plots, player.id);
```

Внутри `BUSINESS_LIST.map` после `const reason = ...` добавить:

```ts
          const synergy = synergyCopy(business.type, activeTypes);
```

После абзаца с описанием бизнеса и перед `<dl className="mini-stats">` вставить:

```tsx
                {synergy && (
                  <p
                    className={`build-card__synergy ${
                      synergy.active ? 'is-active' : ''
                    }`}
                  >
                    <strong>{synergy.title}</strong> {synergy.detail}
                  </p>
                )}
```

- [ ] **Step 5: Показать синергию в панели бизнеса**

В `src/ui/BusinessPanel.tsx` добавить импорты:

```ts
import { activeBusinessTypes } from '../systems/economy';
import { synergyCopy } from './synergyText';
```

После `const player = useGame(...)` добавить:

```ts
  const plots = useGame((state) => state.plots);
```

После `const canSleep = ...` добавить:

```ts
  const synergy = synergyCopy(
    business.type,
    activeBusinessTypes(plots, player.id),
  );
```

После блока `{constructing && (...)}` вставить:

```tsx
      {synergy && (
        <div
          className={`business-synergy ${
            synergy.active ? 'is-active' : ''
          }`}
        >
          <div>
            <p className="eyebrow">Синергия</p>
            <h4>{synergy.title}</h4>
            <p className="muted">{synergy.detail}</p>
          </div>
          <span
            className={`business-synergy__state ${
              synergy.active ? 'is-active' : ''
            }`}
          >
            {synergy.active ? 'активна' : 'не активна'}
          </span>
        </div>
      )}
```

- [ ] **Step 6: Убрать хардкоды 30/3 и добавить буквы**

В `src/ui/MapScreen.tsx` удалить локальную строку:

```ts
const BUSINESS_LETTER = { cafe: 'К', shop: 'М', hotel: 'О' } as const;
```

Добавить импорт:

```ts
import { BUSINESS_LETTER } from './businessVisuals';
```

Заменить подпись под картой:

```tsx
              Phase 1 · {PLOT_DEFS.length} участков · {cycle} месяц
```

Заменить счётчик владений:

```tsx
              <b>{owned.length} / {PLOT_DEFS.length}</b>
```

В `src/ui/Hud.tsx` заменить импорт квестов:

```ts
import { QUESTS, activeQuest } from '../data/quests';
```

Добавить импорт:

```ts
import { BUSINESS_MAP_COLOR } from './businessVisuals';
```

Заменить ветку цвета бизнеса на мини-карте:

```ts
          context.fillStyle = BUSINESS_MAP_COLOR[plot.business.type];
```

Заменить счётчик квестов:

```tsx
              {Math.min(QUESTS.length, player.questStage + 1)}/{QUESTS.length}
```

В `src/ui/MainMenu.tsx` добавить импорт:

```ts
import { PLOT_DEFS } from '../data/plots';
```

Заменить теги:

```tsx
            <span>{PLOT_DEFS.length} участков</span>
            <span>5 бизнесов</span>
```

Заменить текст шага 03:

```tsx
                  <p>Кофейня, магазин, отель, пекарня или бар. Наймите сотрудника.</p>
```

В `src/ui/QuestJournal.tsx` заменить `QUEST_PLACES` на:

```ts
const QUEST_PLACES = [
  'Никита · центральная площадь',
  'Мастерская деда · запад площади',
  'Любой свободный участок · карта',
  'Любой участок · пекарня или бар',
  'Второй новый бизнес · карта',
  'Долина · капитал $10 000',
];
```

- [ ] **Step 7: Добавить стили карточек и блока синергии**

В `src/styles.css` после `.build-card__model--hotel::before` добавить:

```css
.build-card__model--bakery {
  width: 88px;
  height: 58px;
  background: #d9a05b;
}

.build-card__model--bakery::before {
  background: #9a5f35;
}

.build-card__model--bakery::after {
  background: #ffe1a8;
  box-shadow:
    30px 0 0 #ffe1a8,
    0 0 14px rgba(255, 225, 168, 0.38),
    30px 0 14px rgba(255, 225, 168, 0.3);
}

.build-card__model--bar {
  width: 92px;
  height: 58px;
  background: #355b63;
}

.build-card__model--bar::before {
  top: -10px;
  left: -4%;
  width: 108%;
  height: 12px;
  background: #223c42;
  clip-path: none;
}

.build-card__model--bar::after {
  background: #8fd3c7;
  box-shadow:
    30px 0 0 #8fd3c7,
    0 0 14px rgba(143, 211, 199, 0.4),
    30px 0 14px rgba(143, 211, 199, 0.32);
}
```

После `.build-card__body > p` добавить:

```css
.build-card__synergy {
  margin: 0 0 10px;
  color: var(--muted);
  font-size: 10px;
  line-height: 1.45;
}

.build-card__synergy strong {
  color: var(--cream-2);
  font-weight: 600;
}

.build-card__synergy.is-active {
  color: #b9dfae;
}

.build-card__synergy.is-active strong {
  color: #d8f0c8;
}
```

После `.business-service .muted` добавить:

```css
.business-synergy {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
  margin-top: 15px;
  padding: 14px;
  border: 1px solid rgba(143, 211, 199, 0.28);
  border-radius: 12px;
  background: rgba(143, 211, 199, 0.06);
}

.business-synergy h4 {
  margin-top: 3px;
  font-size: 16px;
}

.business-synergy .muted {
  max-width: 430px;
  margin-top: 3px;
  font-size: 10px;
}

.business-synergy.is-active {
  border-color: rgba(143, 211, 199, 0.55);
  background: rgba(143, 211, 199, 0.1);
}

.business-synergy__state {
  flex: none;
  padding: 4px 9px;
  border: 1px solid rgba(244, 234, 209, 0.22);
  border-radius: 20px;
  color: var(--muted-2);
  font-size: 9px;
  text-transform: uppercase;
  letter-spacing: 0.08em;
}

.business-synergy__state.is-active {
  border-color: rgba(143, 211, 199, 0.55);
  color: #b9dfae;
}
```

- [ ] **Step 8: Добавить e2e-проверку объёма интерфейса**

В `e2e/smoke.spec.ts` после теста квестовой цепочки добавить:

```ts
  test('меню, карта и журнал показывают новый объём', async ({ page }) => {
    await resetStorage(page);
    await expect(page.locator('.menu-tags')).toContainText('40 участков');
    await expect(page.locator('.menu-tags')).toContainText('5 бизнесов');
    await startNewGame(page);

    await page.evaluate(() => {
      const store = window.__VALLEY_GAME__!;
      const current = store.getState();
      store.setState({
        plots: {
          ...current.plots,
          p0: { ...current.plots.p0, ownerId: current.player.id },
        },
      });
    });

    await page.getByRole('button', { name: /Карта/ }).click();
    await expect(page.locator('.map-stats')).toContainText('1 / 40');
    await expect(page.getByText(/Phase 1 · 40 участков/)).toBeVisible();
    await page.getByRole('button', { name: /Вернуться в деревню/ }).click();

    await page.getByRole('button', { name: /Журнал/ }).click();
    await expect(page.getByText('Выполнено: 0 из 6')).toBeVisible();
    await expect(page.getByText('Хозяин долины')).toBeVisible();
  });
```

Run: `npx playwright test e2e/smoke.spec.ts --grep "меню, карта и журнал"`
Expected: PASS — меню показывает 40 участков и 5 бизнесов, карта считает `1 / 40`, журнал показывает 6 квестов.

- [ ] **Step 9: Запустить тест текстов и все юнит-тесты**

```bash
npx vitest run tests/synergy.test.ts
npm test
```

Expected: PASS — тексты синергии и остальные тесты зелёные.

- [ ] **Step 10: Проверить сборку**

Run: `npm run build`
Expected: PASS — TypeScript не ругается на `Record<BusinessType, string>` и новые пропсы.

- [ ] **Step 11: Коммит**

```bash
git add src/ui/synergyText.ts src/ui/businessVisuals.ts src/ui/BuildPanel.tsx src/ui/BusinessPanel.tsx src/ui/MapScreen.tsx src/ui/Hud.tsx src/ui/MainMenu.tsx src/ui/QuestJournal.tsx src/styles.css tests/synergy.test.ts e2e/smoke.spec.ts
git commit -m "feat: show synergy and expanded village in UI"
```

### Task 7: Модели пекарни и бара, коллайдеры

**Files:**
- Modify: `src/data/businesses.ts:94`
- Modify: `src/game/scene/palette.ts:1-31`
- Modify: `src/game/scene/buildings.ts:25`, `src/game/scene/buildings.ts:638-642`, `src/game/scene/buildings.ts:902-916`
- Test: `tests/businesses.test.ts`

**Interfaces:**
- Consumes: `BusinessType`, `BusinessState`, `PALETTE`, помощники `roundedBox`, `gableRoof`, `windowRow`, `awning`, `facadeSign`, `rooftopSign`, `wallLantern`, `createBarrel`.
- Produces:
  - `interface BusinessFootprint { width: number; depth: number }`
  - `BUSINESS_FOOTPRINTS: Record<BusinessType, BusinessFootprint>`
  - `businessFootprint(type): BusinessFootprint`
  - `bakeryModel(business)` и `barModel(business)` с тремя уровнями.
  - Коллайдеры бизнесов берутся из `BUSINESS_FOOTPRINTS`, а не из вложенных тернарников.

- [ ] **Step 1: Написать падающий тест габаритов**

В `tests/businesses.test.ts` добавить `businessFootprint` в импорт из `../src/data/businesses`:

```ts
import {
  businessCapitalValue,
  businessFootprint,
  canBuildOnPlot,
  licenseCost,
  playerMealPrice,
  playerSleepPrice,
  priceLabel,
  propertyValue,
  repairCost,
  upgradeCost,
} from '../src/data/businesses';
```

Добавить в конец файла:

```ts
describe('габариты моделей бизнесов', () => {
  it('задаёт ширину и глубину для всех пяти типов', () => {
    expect(businessFootprint('cafe')).toEqual({ width: 7.2, depth: 4.8 });
    expect(businessFootprint('bakery')).toEqual({ width: 7.2, depth: 4.8 });
    expect(businessFootprint('shop')).toEqual({ width: 8.6, depth: 5.6 });
    expect(businessFootprint('bar')).toEqual({ width: 8.4, depth: 5.2 });
    expect(businessFootprint('hotel')).toEqual({ width: 11, depth: 7 });
  });
});
```

- [ ] **Step 2: Запустить тест и убедиться, что он падает**

Run: `npx vitest run tests/businesses.test.ts`
Expected: FAIL — `businessFootprint` не экспортируется.

- [ ] **Step 3: Добавить карту габаритов**

В `src/data/businesses.ts` после `BUSINESS_TYPE_ORDER` добавить:

```ts
export interface BusinessFootprint {
  width: number;
  depth: number;
}

export const BUSINESS_FOOTPRINTS: Record<BusinessType, BusinessFootprint> = {
  cafe: { width: 7.2, depth: 4.8 },
  shop: { width: 8.6, depth: 5.6 },
  hotel: { width: 11, depth: 7 },
  bakery: { width: 7.2, depth: 4.8 },
  bar: { width: 8.4, depth: 5.2 },
};

export function businessFootprint(type: BusinessType): BusinessFootprint {
  return BUSINESS_FOOTPRINTS[type];
}
```

- [ ] **Step 4: Добавить цвета в палитру**

В `src/game/scene/palette.ts` перед `nightTop` добавить:

```ts
  bakeryWall: 0xf2cf94,
  bakeryRoof: 0xb85f3f,
  barWall: 0x3d6668,
  barRoof: 0x223a40,
  barNeon: 0x8fd3c7,
```

- [ ] **Step 5: Нарисовать модели пекарни и бара**

В `src/game/scene/buildings.ts` добавить импорт:

```ts
import { BUSINESS_FOOTPRINTS } from '../../data/businesses';
```

Перед `businessModel` добавить две функции:

```ts
function bakeryModel(business: BusinessState): Group {
  const group = new Group();
  const wall = makeMaterial(
    conditionTint(PALETTE.bakeryWall, business.condition),
  );
  const trim = makeMaterial(PALETTE.woodDark);
  const roof = makeMaterial(PALETTE.bakeryRoof, roofTexture());

  roundedBox(group, 7.2, 3.6, 4.8, wall, 0, 1.8, 0, 0.22);
  box(group, 7.5, 0.32, 5.1, makeMaterial(PALETTE.stoneDark), 0, 0.16, 0);
  gableRoof(group, 7.8, 5.4, 3.65, 1.7, roof);
  gableWall(group, 7.8, 3.62, 1.68, 2.72, wall);
  gableWall(group, 7.8, 3.62, 1.68, -2.72, wall, true);
  box(group, 7.5, 0.22, 5, trim, 0, 3.62, 0);

  door(group, 0, 2.46, PALETTE.woodDark, 1.05, 2);
  windowRow(
    group,
    [-2.25, 2.25],
    1.95,
    2.46,
    business.open,
    0.95,
    1,
    business.level >= 2,
  );
  awning(group, 5.2, 3, 2.95, PALETTE.mustard, PALETTE.wallWhite);
  facadeSign(
    group,
    business.level >= 3 ? 'ХЛЕБОБУЛОЧНАЯ' : 'ПЕКАРНЯ',
    4,
    0.8,
    3.35,
    2.5,
  );
  chimney(group, 2.35, 4.85, -0.9);

  basket(group, -2.45, 3.35);
  basket(group, 2.45, 3.35);

  if (business.level >= 2) {
    rooftopSign(group, 'СВЕЖАЯ ВЫПЕЧКА', 4.4, 0.62, 6.05, 0.8);
  }
  if (business.level >= 3) {
    signBacking(group, 4, 0.8, 3.35, 2.5);
    const pretzel = new Mesh(
      new TorusGeometry(0.42, 0.12, 5, 12),
      toonMaterial(PALETTE.mustard, {
        emissive: PALETTE.mustard,
        emissiveIntensity: 0.3,
      }),
    );
    pretzel.position.set(0, 4.6, 2.62);
    group.add(pretzel);
  }
  return group;
}

function barModel(business: BusinessState): Group {
  const group = new Group();
  const wall = makeMaterial(conditionTint(PALETTE.barWall, business.condition));
  const trim = makeMaterial(PALETTE.woodDark);
  const roof = makeMaterial(PALETTE.barRoof);

  roundedBox(group, 8.4, 4.2, 5.2, wall, 0, 2.1, 0, 0.18);
  box(group, 8.7, 0.32, 5.5, makeMaterial(PALETTE.stoneDark), 0, 0.16, 0);
  box(group, 8.8, 0.3, 5.6, roof, 0, 4.35, 0);
  box(group, 8.8, 0.5, 0.22, trim, 0, 4.75, 2.7);
  box(group, 8.8, 0.5, 0.22, trim, 0, 4.75, -2.7);
  box(group, 0.22, 0.5, 5.4, trim, -4.35, 4.75, 0);
  box(group, 0.22, 0.5, 5.4, trim, 4.35, 4.75, 0);

  door(group, 0, 2.72, PALETTE.woodDark, 1.3, 2.25);
  windowRow(
    group,
    [-2.55, 2.55],
    1.9,
    2.72,
    business.open,
    1.35,
    1.35,
  );
  awning(group, 6.4, 3, 2.85, PALETTE.teal, PALETTE.woodDark);
  facadeSign(
    group,
    business.level >= 3 ? 'НОЧНОЙ БАР' : 'БАР',
    4.2,
    0.85,
    3.55,
    2.76,
  );
  wallLantern(group, -3.55, 2.55, 2.72);
  wallLantern(group, 3.55, 2.55, 2.72);

  const barrelLeft = createBarrel();
  barrelLeft.position.set(-3.65, 0, 3.3);
  group.add(barrelLeft);
  const barrelRight = createBarrel();
  barrelRight.position.set(3.65, 0, 3.3);
  group.add(barrelRight);

  for (const x of [-2.1, 2.1]) {
    cylinder(group, 0.46, 0.46, 0.08, makeMaterial(PALETTE.wood), x, 0.78, 3.5);
    cylinder(group, 0.06, 0.09, 0.74, makeMaterial(PALETTE.woodDark), x, 0.39, 3.5);
    cylinder(
      group,
      0.3,
      0.36,
      0.07,
      makeMaterial(PALETTE.stoneDark),
      x,
      0.035,
      3.5,
    );
    cylinder(
      group,
      0.24,
      0.24,
      0.08,
      makeMaterial(PALETTE.teal),
      x + 0.85,
      0.48,
      3.2,
    );
    cylinder(
      group,
      0.05,
      0.06,
      0.46,
      makeMaterial(PALETTE.woodDark),
      x + 0.85,
      0.24,
      3.2,
    );
  }

  if (business.level >= 2) {
    box(group, 4.2, 0.12, 1.5, makeMaterial(PALETTE.teal), 0, 4.66, 1.9);
    for (const x of [-1.9, 1.9]) {
      box(group, 0.08, 0.9, 0.08, trim, x, 5.12, 2.55);
    }
    box(group, 4.2, 0.08, 0.08, trim, 0, 5.55, 2.55);
  }
  if (business.level >= 3) {
    signBacking(group, 4.2, 0.85, 3.55, 2.76);
    const neon = new Mesh(
      new TorusGeometry(0.55, 0.09, 5, 14),
      toonMaterial(PALETTE.barNeon, {
        emissive: PALETTE.barNeon,
        emissiveIntensity: 0.8,
      }),
    );
    neon.position.set(0, 4.95, 2.72);
    group.add(neon);
  }
  return group;
}
```

Заменить `businessModel`:

```ts
function businessModel(type: BusinessType, business: BusinessState): Group {
  if (type === 'cafe') return cafeModel(business);
  if (type === 'shop') return shopModel(business);
  if (type === 'hotel') return hotelModel(business);
  if (type === 'bakery') return bakeryModel(business);
  return barModel(business);
}
```

- [ ] **Step 6: Перевести коллайдеры на общую карту габаритов**

В `update` заменить блок от `const type = state.business.type;` до `this.colliders.push(rotatedCollider(plot, width, depth));`:

```ts
        const footprint = constructing
          ? { width: 11, depth: 11 }
          : BUSINESS_FOOTPRINTS[state.business.type];
        this.colliders.push(
          rotatedCollider(plot, footprint.width, footprint.depth),
        );
```

- [ ] **Step 7: Запустить тесты, сборку и e2e**

```bash
npx vitest run tests/businesses.test.ts
npm test
npm run build
npm run test:e2e
```

Expected: PASS — габариты совпадают, сборка без ошибок, сценарий с пекарней и баром рендерится без ошибок консоли. Открыть `test-results/visual-day.png` после e2e: новые здания не выглядят как отель и не выходят за участок.

- [ ] **Step 8: Коммит**

```bash
git add src/data/businesses.ts src/game/scene/palette.ts src/game/scene/buildings.ts tests/businesses.test.ts
git commit -m "feat: add bakery and bar building models"
```

---

### Task 8: Баланс, документация и финальная проверка

**Files:**
- Create: `tests/balance.test.ts`
- Modify: `README.md:3-19`
- Modify: `docs/GDD.md:3-5`, `docs/GDD.md:41`, `docs/GDD.md:129-168`, `docs/GDD.md:340-350`, `docs/GDD.md:484-499`
- Modify: `docs/DECISIONS.md:12`, `docs/DECISIONS.md:79-83`, `docs/DECISIONS.md:94-118`, `docs/DECISIONS.md:141`

**Interfaces:**
- Consumes: `BUSINESS_DEFS`, `QUEST_REWARDS`, `PLOT_BY_ID`, `businessMonthlyResult`, `makeBusiness`.
- Produces: зафиксированный баланс новых бизнесов и документация, совпадающая с реализацией.

- [ ] **Step 1: Зафиксировать баланс тестом**

Создать `tests/balance.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { QUEST_REWARDS } from '../src/data/balance';
import { PLOT_BY_ID } from '../src/data/plots';
import { businessMonthlyResult } from '../src/systems/economy';
import { makeBusiness } from './fixtures';

describe('баланс новых бизнесов', () => {
  it('пекарня приносит $380 в месяц на S-участке', () => {
    const result = businessMonthlyResult(
      PLOT_BY_ID.p0,
      makeBusiness('bakery'),
      0,
    );
    expect(result).toMatchObject({ revenue: 840, expenses: 460, net: 380 });
  });

  it('бар приносит $421 в месяц на M-участке', () => {
    const result = businessMonthlyResult(
      PLOT_BY_ID.p2,
      makeBusiness('bar'),
      0,
    );
    expect(result).toMatchObject({ revenue: 1020, expenses: 599, net: 421 });
  });

  it('три новых квеста дают $5 200', () => {
    expect(
      QUEST_REWARDS.specialty +
        QUEST_REWARDS.secondBusiness +
        QUEST_REWARDS.tycoon,
    ).toBe(5200);
  });
});
```

Run: `npx vitest run tests/balance.test.ts`
Expected: PASS — фактические доходы совпадают с утверждённым балансом; таблица GDD ниже использует базовую выручку без общего множителя трафика, как и для старых бизнесов.

- [ ] **Step 2: Обновить README**

Заменить:

```md
Игрок начинает с $1 500, покупает участки, строит кофейни, магазины и отели и пытается обогнать соседей-магнатов за выбранный срок.
```

на:

```md
Игрок начинает с $1 500, покупает участки, строит кофейни, пекарни, магазины, бары и отели и пытается обогнать соседей-магнатов за выбранный срок.
```

Заменить статус:

```md
**Статус:** Phase 1 — играбельный одиночный вертикальный срез с мультяшным toon-рендером. Мультиплеер, сервер и лес отложены до Phase 2.
```

на:

```md
**Статус:** Phase 1 — играбельный одиночный срез с мультяшным toon-рендером: 40 участков, 5 бизнесов и 6 квестов. Мультиплеер, сервер и лес отложены до Phase 2.
```

Заменить первые два пункта списка «Что уже есть»:

```md
- 40 участков в четырёх районах (Центр, Речная улица, Холм, Луга), 5 типов бизнеса (кофейня, пекарня, магазин, бар, отель), покупка, стройка, улучшения и ремонт.
- Экономика: выручка, закупки, зарплаты, налоги, лицензии, пособие, износ, капитал и продажа банку. Синергия: открытая пекарня даёт +10% кофейням, открытый бар — +10% отелям.
```

Заменить пункт про квесты:

```md
- Три квеста с диалогами и выборами: письмо Никиты, наследство мастерской, первая сделка.
```

на:

```md
- Шесть квестов с диалогами и выборами: письмо Никиты, наследство мастерской, первая сделка, пекарня или бар, второй новый бизнес и капитал $10 000.
```

- [ ] **Step 3: Обновить GDD**

В шапке заменить версию и статус:

```md
**Версия:** 0.4 (Phase 1: мультяшный визуальный оверхаул, новое освещение, пресеты качества)
**Статус:** вертикальный срез готов; мультиплеер и расширение контента — Phase 2
```

на:

```md
**Версия:** 0.5 (Phase 1: релизный контент — 40 участков, пекарня, бар, синергия и 6 квестов)
**Статус:** контентный пакет 3A готов; мультиплеер, лес и расширение до 50/75 участков — Phase 2
```

В таблице концепции заменить строку масштаба:

```md
| Масштаб | 30 / 50 / 75 участков для 2 / 5 / 10 лет |
```

на:

```md
| Масштаб | 40 участков в релизной сборке; 50 / 75 — Phase 2 |
```

В разделе «Мир» заменить:

```md
**Долина «Тихие Ключи»** — примерно 250×250 м игровой площади, окружённой горами. В Phase 1 доступно одно центральное кольцо: площадь, изогнутые улицы и 30 участков в четырёх районах.
```

на:

```md
**Долина «Тихие Ключи»** — примерно 250×250 м игровой площади, окружённой горами. В релизной сборке доступны 40 участков в четырёх районах: 30 участков ядра `p0`–`p29` и 10 участков расширения `p30`–`p39` (2 в Центре, 2 на Речной, 3 на Холме, 3 в Лугах).
```

После абзаца про кольца добавить:

```md
В сборке 3A кольца 50/75 ещё не открываются: все 40 участков доступны сразу, а расширение `p30`–`p39` вписано в свободные карманы вдоль существующих улиц. Это сохраняет первые 30 участков и старые сохранения без миграции.
```

В таблице районов заменить счётчики:

```md
| Центр | 10 | Кольцо вокруг площади и южный въезд; ратуша, клиника, отель, кафе |
| Речная улица | 10 | Восточный берег, дома с видом на воду, выход к мосту |
| Холм | 11 | Западный склон, террасы, мастерская и смотровая площадка |
| Луга | 9 | Северный въезд, открытые луга у реки и озера |
```

В таблице типов участков заменить колонку «Что можно строить»:

```md
| Центр S | 16×16 | $500 | 1,2 | Кофейня, пекарня |
| Центр M | 19×19 | $750 | 1,2 | Магазин, кофейня, пекарня, бар |
| Центр L | 23×23 | $1 100 | 1,2 | Отель, магазин, кофейня, пекарня, бар |
```

В таблице бизнесов заменить строки пекарни и бара:

```md
| Пекарня | S | $2 600 | $700 | $189 | $160 | $35 | $31 | **$285** | 11,4 мес |
| Бар | M | $3 400 | $850 | $255 | $200 | $43 | $42 | **$310** | 13,9 мес |
```

После таблицы бизнесов добавить:

```md
**Синергия.** Открытая пекарня даёт +10% выручки всем кофейням игрока, открытый бар — +10% всем отелям. Бонус не складывается от нескольких пекарен или баров, не применяется к самому поддерживающему бизнесу и не работает, пока бизнес строится или закрыт. В строке итогов месяца бонус отображается суффиксом «пекарня +10%» или «бар +10%».
```

В разделе «Сюжет и квесты» заменить заголовок и таблицу:

```md
**6 квестов релизной сборки:**

| № | Квест | Задача | Награда | Чему учит |
|---|---|---|---|---|
| 1 | Письмо из Тихого Ключа | Приехать, поговорить с Никитой | $1 000 | Диалоги, маркеры |
| 2 | Наследство | Осмотреть мастерскую, выбрать: восстановить за $300 или продать материалы за $800 | Комната для сна + скидка 10% на ремонт **или** $800 | Выбор с последствиями |
| 3 | Первая сделка | Купить любой участок | $700 + первая лицензия бесплатно | Покупка земли |
| 4 | Свежий хлеб или вечерний свет | Построить пекарню или бар | $1 200 | Новые бизнесы |
| 5 | Вторая точка | Построить второй из двух новых бизнесов | $1 500 | Связки бизнесов |
| 6 | Хозяин долины | Достичь капитала $10 000 | $2 500 | Капитал и итоги месяца |

Лес, «Кедр», ярмарка, мельница и финальный выбор — Phase 2.
```

- [ ] **Step 4: Обновить DECISIONS**

В таблице объёма заменить:

```md
| Контент | 30 участков, 3 бизнеса, 3 линейных квеста, мастерская, клиника и NPC |
```

на:

```md
| Контент | 40 участков, 5 бизнесов, 6 линейных квестов, мастерская, клиника и NPC |
```

В разделе «Участки и мир» заменить первый пункт и добавить второй:

```md
- Первые 30 участков сохраняют ID `p0`–`p29`, координаты, размеры, цены и повороты — это держит налоги, правила стройки и совместимость сохранений.
- Новые участки `p30`–`p39` имеют зону `expansion` и вписаны в свободные карманы: 2 в Центре, 2 на Речной, 3 на Холме, 3 в Лугах. Первые 30 участков не двигались, `hydratePlots` автоматически добавляет новые пустые участки в старые сохранения.
```

В правилах стройки заменить:

```md
- Строить можно только на своём участке. Отель требует размер L, магазин — M или L, кофейня — любой.
```

на:

```md
- Строить можно только на своём участке. Отель требует размер L, магазин и бар — M или L, кофейня и пекарня — любой.
```

В таблицу бизнесов добавить строки:

```md
| Пекарня | $2 600 | $700 | 27% | $160 | 3 |
| Бар | $3 400 | $850 | 30% | $200 | 4 |
```

После таблицы добавить:

```md
- Пекарня даёт +10% выручки открытым кофейням, бар — +10% открытым отелям. Бонус фиксированный, не складывается и не действует для строящегося или закрытого поддерживающего бизнеса.
```

В таблицу квестов добавить строки 4–6:

```md
| 4 | Свежий хлеб или вечерний свет | Построить пекарню или бар | $1 200 |
| 5 | Вторая точка | Построить второй новый бизнес | $1 500 |
| 6 | Хозяин долины | Достичь капитала $10 000 в конце месяца | $2 500 |
```

Заменить:

```md
- После третьего квеста сюжет завершён, но экономическая песочница продолжается до конца выбранного срока.
```

на:

```md
- После шестого квеста сюжет завершён, но экономическая песочница продолжается до конца выбранного срока.
- Старые сохранения на третьей стадии автоматически видят квест «Свежий хлеб или вечерний свет»; отдельная миграция не нужна.
```

В разделе сохранений заменить пункт миграции:

```md
- Старые сохранения мигрируют: координаты игрока проверяются по новым границам и воде. Если точка вне мира или в глубокой воде, игрок появляется на стартовой площади; высота всегда пересчитывается по рельефу.
```

на:

```md
- Старые сохранения мигрируют: координаты игрока проверяются по новым границам и воде. Если точка вне мира или в глубокой воде, игрок появляется на стартовой площади; высота всегда пересчитывается по рельефу. Сохранение с 30 участками при загрузке получает 10 новых пустых участков.
```

- [ ] **Step 5: Финальная проверка**

```bash
npm test
npm run build
npm run test:e2e
```

Expected: PASS — все юнит-тесты, сборка и 12 e2e-тестов зелёные.

Проверить размер сборки и чистоту дерева:

```bash
(Get-ChildItem -Recurse dist | Measure-Object -Property Length -Sum).Sum / 1MB
git status --short
```

Expected: размер меньше 20 МБ; в `git status` только файлы этого задания.

- [ ] **Step 6: Коммит**

```bash
git add tests/balance.test.ts README.md docs/GDD.md docs/DECISIONS.md
git commit -m "docs: record release content and balance"
git status --short
```

Expected: чистое дерево, ветка `feat/release-content-3a` готова к ревью.

---

## Self-Review

- **Покрытие спеки:** данные и синергия — Task 1–2; квесты и триггеры — Task 3, 5; участки и перенос декораций — Task 4; UI и тексты — Task 6; визуал зданий — Task 7; баланс и документация — Task 8.
- **Совместимость:** первые 30 участков зафиксированы снимком в Task 4; `hydratePlots` не меняется; старый сейв на стадии 3 покрыт тестом в Task 3.
- **Порядок:** Task 5 опирается на Task 2 и 3; Task 6 опирается на Task 1 и 2; Task 7 опирается на Task 1; Task 8 идёт последним.
- **Проверки:** после каждого задания юнит-тесты; e2e-сценарий квестовой цепочки в Task 5 и полный прогон в Task 7–8; размер `dist` проверяется в Task 8.


