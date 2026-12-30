import { describe, expect, it } from 'vitest';
import {
  AP_PER_CYCLE,
  BUSINESS_DEFS,
  MONTHLY_ALLOWANCE,
  PROPERTY_TAX_RATE,
} from '../src/data/balance';
import { emptyBoards } from '../src/data/boards';
import { PLOT_BY_ID, PLOT_DEFS } from '../src/data/plots';
import {
  activeBusinessTypes,
  businessMonthlyResult,
  calculateCapital,
  calculateVillageScore,
  conditionMultiplier,
  endMonth,
  levelMultiplier,
  projectBusinessAtFullLoad,
  propertyTaxForPlot,
  synergyForBusiness,
  villageTrafficBonus,
  withQuestReward,
} from '../src/systems/economy';
import { passByPlan, promoterPlan } from '../src/systems/demand';
import type { BusinessType, MonthSummary } from '../src/data/types';
import { makeBusiness, makeFreePlot, makeOwnedPlot, makeTestPlayer } from './fixtures';

const P0 = PLOT_BY_ID.p0;
const P30 = PLOT_BY_ID.p30;

function zeroBaseCycle(plotId: string): number {
  for (let cycle = 1; cycle < 800; cycle += 1) {
    if (passByPlan(cycle, plotId).every((entry) => !entry.success)) return cycle;
  }
  throw new Error('не найден цикл без прохожих');
}

// Цикл без прохожих и без удачных агитаций промоутера: нужен, чтобы
// промоутер не приносил гостей и бизнес гарантированно ушёл в минус.
function zeroClientCycle(plotId: string): number {
  for (let cycle = 1; cycle < 200000; cycle += 1) {
    if (
      passByPlan(cycle, plotId).every((entry) => !entry.success) &&
      promoterPlan(cycle, plotId).every((entry) => !entry.success)
    ) {
      return cycle;
    }
  }
  throw new Error('не найден цикл без гостей и промоутера');
}

const ZERO_CYCLE = zeroBaseCycle('p30');
const ZERO_CLIENT_CYCLE = zeroClientCycle('p30');

describe('economy helpers', () => {
  it('scales levels and condition predictably', () => {
    expect(levelMultiplier(1)).toBe(1);
    expect(levelMultiplier(2)).toBe(1.4);
    expect(levelMultiplier(3)).toBe(1.8);
    expect(conditionMultiplier(100)).toBe(1);
    expect(conditionMultiplier(0)).toBe(0.5);
    expect(conditionMultiplier(50)).toBe(0.75);
  });

  it('clamps village traffic bonus between 0.9 and 1.2', () => {
    expect(villageTrafficBonus(0)).toBe(1);
    expect(villageTrafficBonus(100)).toBeCloseTo(1.1);
    expect(villageTrafficBonus(1000)).toBe(1.2);
    expect(villageTrafficBonus(-500)).toBe(0.9);
  });

  it('computes property tax from plot, building and upgrades', () => {
    expect(propertyTaxForPlot(P0, null)).toBe(
      Math.round(P0.price * PROPERTY_TAX_RATE),
    );
    const cafe = makeBusiness('cafe');
    expect(propertyTaxForPlot(P0, cafe)).toBe(
      Math.round((P0.price + BUSINESS_DEFS.cafe.buildCost) * PROPERTY_TAX_RATE),
    );
    const upgraded = makeBusiness('cafe', { level: 3 });
    const value =
      P0.price +
      BUSINESS_DEFS.cafe.buildCost +
      Math.round(BUSINESS_DEFS.cafe.buildCost * 0.6) +
      Math.round(BUSINESS_DEFS.cafe.buildCost * 1.0);
    expect(propertyTaxForPlot(P0, upgraded)).toBe(
      Math.round(value * PROPERTY_TAX_RATE),
    );
  });
});

describe('businessMonthlyResult', () => {
  it('кофейня с сотрудником без гостей уходит в минус на зарплату и содержание', () => {
    const result = businessMonthlyResult(
      P30,
      makeBusiness('cafe', { invitedVisits: 0 }),
      0,
      1,
      { cycle: ZERO_CYCLE, plotId: 'p30' },
    );
    expect(result.revenue).toBe(0);
    expect(result.materials).toBe(0);
    expect(result.salary).toBe(150);
    expect(result.promoterPay).toBe(0);
    expect(result.upkeep).toBe(88); // 60 + 28 (налог на M-участке p30)
    expect(result.propertyTax).toBe(28);
    expect(result.averageCheck).toBe(90);
    expect(result.clients.served).toBe(0);
    expect(result.expenses).toBe(238);
    expect(result.net).toBe(-238);
    expect(result.synergyApplied).toBe(false);
  });

  it('полная загрузка 8 гостей даёт прежнюю выручку кофейни и положительный итог', () => {
    const result = businessMonthlyResult(
      P30,
      makeBusiness('cafe', { invitedVisits: 8 }),
      0,
      1,
      { cycle: ZERO_CYCLE, plotId: 'p30' },
    );
    expect(result.clients.served).toBe(8);
    expect(result.clients.lost).toBe(0);
    expect(result.averageCheck).toBe(90);
    expect(result.revenue).toBe(720);
    expect(result.materials).toBe(180);
    expect(result.salary).toBe(150);
    expect(result.promoterPay).toBe(0);
    expect(result.upkeep).toBe(88);
    expect(result.expenses).toBe(418);
    expect(result.net).toBe(302);
    expect(result.synergyApplied).toBe(false);
  });

  it('без сотрудника вместимость вдвое меньше: лишние гости не обслужены', () => {
    const solo = businessMonthlyResult(
      P30,
      makeBusiness('cafe', { employee: false, invitedVisits: 8 }),
      0,
      1,
      { cycle: ZERO_CYCLE, plotId: 'p30' },
    );
    expect(solo.clients.capacity).toBe(4);
    expect(solo.clients.served).toBe(4);
    expect(solo.clients.lost).toBe(4);
    expect(solo.revenue).toBe(360);
    expect(solo.materials).toBe(90);
    expect(solo.salary).toBe(0);
    expect(solo.expenses).toBe(178);
    expect(solo.net).toBe(182);
  });

  it('цена меняет чек и поток, состояние снижает чек', () => {
    const low = businessMonthlyResult(
      P30,
      makeBusiness('cafe', { priceLevel: 'low', invitedVisits: 8 }),
      0,
      1,
      { cycle: ZERO_CYCLE, plotId: 'p30' },
    );
    // Низкая цена: чек 67.5, поток ×1.25 => 10 желающих, но мест 8.
    expect(low.clients.wanted).toBe(10);
    expect(low.clients.served).toBe(8);
    expect(low.clients.lost).toBe(2);
    expect(low.averageCheck).toBe(68);
    expect(low.revenue).toBe(540);

    const high = businessMonthlyResult(
      P30,
      makeBusiness('cafe', { priceLevel: 'high', invitedVisits: 8 }),
      0,
      1,
      { cycle: ZERO_CYCLE, plotId: 'p30' },
    );
    // Высокая цена: чек 121.5, поток ×0.8 => 6 желающих.
    expect(high.clients.wanted).toBe(6);
    expect(high.clients.served).toBe(6);
    expect(high.averageCheck).toBe(122);
    expect(high.revenue).toBe(729);

    const worn = businessMonthlyResult(
      P30,
      makeBusiness('cafe', { condition: 50, invitedVisits: 8 }),
      0,
      1,
      { cycle: ZERO_CYCLE, plotId: 'p30' },
    );
    expect(worn.averageCheck).toBe(68); // 90 × 0.75
    expect(worn.revenue).toBe(540);
    expect(worn.materials).toBe(135);
    expect(worn.expenses).toBe(135 + 150 + 88);
    expect(worn.net).toBe(167);
  });

  it('промоутер: ЗП 150 или 12% выручки, у закрытого — 0 и только содержание', () => {
    const base = makeBusiness('cafe', { invitedVisits: 8 });
    const ctx = { cycle: ZERO_CYCLE, plotId: 'p30' };
    const salary = businessMonthlyResult(P30, { ...base, promoter: 'salary' }, 0, 1, ctx);
    const share = businessMonthlyResult(P30, { ...base, promoter: 'share' }, 0, 1, ctx);
    expect(salary.promoterPay).toBe(150);
    expect(share.promoterPay).toBe(86); // round(720 * 0.12)
    expect(salary.expenses).toBe(180 + 150 + 150 + 88);
    expect(share.expenses).toBe(180 + 150 + 86 + 88);
    expect(salary.net).toBe(share.net - (150 - 86));

    const zeroShare = businessMonthlyResult(
      P30,
      { ...base, invitedVisits: 0, promoter: 'share' },
      0,
      1,
      { cycle: ZERO_CLIENT_CYCLE, plotId: 'p30' },
    );
    expect(zeroShare.revenue).toBe(0);
    expect(zeroShare.promoterPay).toBe(0);
    expect(zeroShare.expenses).toBe(150 + 88);

    const closed = businessMonthlyResult(
      P30,
      { ...base, open: false, promoter: 'salary' },
      0,
      1,
      ctx,
    );
    expect(closed.revenue).toBe(0);
    expect(closed.salary).toBe(0);
    expect(closed.promoterPay).toBe(0);
    expect(closed.materials).toBe(0);
    expect(closed.expenses).toBe(60 + propertyTaxForPlot(P30, base));
    expect(closed.net).toBe(-closed.expenses);
    expect(closed.averageCheck).toBe(0);
    expect(closed.clients.served).toBe(0);
    expect(closed.synergyApplied).toBe(false);
  });

  it('добавляет отложенную выручку и множитель смены к чеку', () => {
    const ctx = { cycle: ZERO_CYCLE, plotId: 'p30' };
    const plain = businessMonthlyResult(
      P30,
      makeBusiness('cafe', { invitedVisits: 8 }),
      0,
      1,
      ctx,
    );
    expect(plain.revenue).toBe(720);

    const shifted = businessMonthlyResult(
      P30,
      makeBusiness('cafe', { invitedVisits: 8, shiftBonus: true }),
      0,
      1,
      ctx,
    );
    expect(shifted.revenue).toBe(792); // 8 × 99
    expect(shifted.materials).toBe(198);
    expect(shifted.expenses).toBe(198 + 150 + 88);
    expect(shifted.net).toBe(356);

    const pending = businessMonthlyResult(
      P30,
      makeBusiness('cafe', { invitedVisits: 8, pendingRevenue: 150 }),
      0,
      1,
      ctx,
    );
    expect(pending.revenue).toBe(870);
    expect(pending.materials).toBe(218); // round(217.5)
    expect(pending.expenses).toBe(218 + 150 + 88);
    expect(pending.net).toBe(414);

    const both = businessMonthlyResult(
      P30,
      makeBusiness('cafe', {
        invitedVisits: 8,
        pendingRevenue: 150,
        shiftBonus: true,
      }),
      0,
      1,
      ctx,
    );
    expect(both.revenue).toBe(942);
    expect(both.materials).toBe(236); // round(235.5)
    expect(both.expenses).toBe(236 + 150 + 88);
    expect(both.net).toBe(468);
  });
});

describe('синергия бизнесов', () => {
  it('даёт кофейне +10% только при активной пекарне (через средний чек)', () => {
    const withBakery = businessMonthlyResult(
      P0,
      makeBusiness('cafe', { invitedVisits: 8 }),
      0,
      synergyForBusiness('cafe', new Set<BusinessType>(['bakery'])).multiplier,
      { cycle: 1, plotId: 'p0' },
    );
    const withoutBakery = businessMonthlyResult(
      P0,
      makeBusiness('cafe', { invitedVisits: 8 }),
      0,
      synergyForBusiness('cafe', new Set<BusinessType>(['bar'])).multiplier,
      { cycle: 1, plotId: 'p0' },
    );
    expect(withBakery.averageCheck).toBe(99);
    expect(withBakery.revenue).toBe(792);
    expect(withBakery.materials).toBe(198);
    expect(withBakery.expenses).toBe(198 + 150 + 85);
    expect(withBakery.net).toBe(359);
    expect(withBakery.synergyApplied).toBe(true);
    expect(withoutBakery.averageCheck).toBe(90);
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
        p0: makeOwnedPlot(
          'p0',
          makeBusiness('cafe', { invitedVisits: 8, invitedNames: ['Клава'] }),
        ),
        p1: makeOwnedPlot('p1', makeBusiness('bakery')),
      },
      villageScore: 0,
      slept: true,
      sleepEnergy: 100,
      boards: emptyBoards(),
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

describe('projectBusinessAtFullLoad', () => {
  it('8 гостей, сотрудник, без промоутера', () => {
    const projection = projectBusinessAtFullLoad(P30, 'cafe', 0, new Set(), 2000);
    expect(projection.clients).toBe(8);
    expect(projection.avgCheck).toBe(90);
    expect(projection.revenue).toBe(720);
    expect(projection.upkeep).toBe(88);
    expect(projection.expenses).toBe(
      180 + 150 + 60 + propertyTaxForPlot(P30, makeBusiness('cafe')),
    );
    expect(projection.expenses).toBe(418);
    expect(projection.net).toBe(302);
    expect(projection.net).toBe(projection.revenue - projection.expenses);
    expect(projection.paybackMonths).toBe(Math.ceil(2000 / 302));
  });

  it('учитывает синергию через средний чек', () => {
    const solo = projectBusinessAtFullLoad(P30, 'cafe', 0, new Set(), 2000);
    const withBakery = projectBusinessAtFullLoad(
      P30,
      'cafe',
      0,
      new Set<BusinessType>(['bakery']),
      2000,
    );
    expect(solo.avgCheck).toBe(90);
    expect(withBakery.avgCheck).toBe(99);
    expect(solo.revenue).toBe(720);
    expect(withBakery.revenue).toBe(792);
    expect(withBakery.expenses).toBe(198 + 150 + 88);
    expect(withBakery.net).toBe(356);
    expect(withBakery.net).toBeGreaterThan(solo.net);
    expect(withBakery.paybackMonths!).toBeLessThanOrEqual(solo.paybackMonths!);
  });

  it('отель при полной загрузке: 8 × $150, содержание $181 на L-участке', () => {
    const projection = projectBusinessAtFullLoad(
      PLOT_BY_ID.p4,
      'hotel',
      0,
      new Set(),
      5000,
    );
    expect(projection.clients).toBe(8);
    expect(projection.avgCheck).toBe(150);
    expect(projection.revenue).toBe(1200);
    expect(projection.upkeep).toBe(181);
    expect(projection.expenses).toBe(671);
    expect(projection.net).toBe(529);
    expect(projection.paybackMonths).toBe(Math.ceil(5000 / 529));
  });

  it('не показывает срок окупаемости при нулевой стоимости запуска', () => {
    const impossible = projectBusinessAtFullLoad(P30, 'cafe', 0, new Set(), 0);
    expect(impossible.net).toBeGreaterThan(0);
    expect(impossible.paybackMonths).toBeNull();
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

describe('village score and capital', () => {
  it('counts only built businesses and respects price level', () => {
    const plots = {
      p0: makeOwnedPlot('p0', makeBusiness('cafe')),
      p1: makeOwnedPlot('p1', makeBusiness('cafe', { priceLevel: 'low' })),
      p2: makeOwnedPlot('p2', makeBusiness('cafe', { constructionEndsCycle: 3 })),
      p3: makeFreePlot('p3'),
    };
    // 2 + 2 + 1 (low price), construction and free plots excluded
    expect(calculateVillageScore(plots)).toBe(5);
  });

  it('includes cash, plots and depreciated buildings in capital', () => {
    const plots = { p0: makeOwnedPlot('p0', makeBusiness('cafe')) };
    expect(calculateCapital(1000, plots)).toBe(
      1000 + P0.price + Math.round(BUSINESS_DEFS.cafe.buildCost * 1),
    );
    plots.p0.business!.condition = 50;
    expect(calculateCapital(1000, plots)).toBe(
      1000 +
        P0.price +
        Math.round(BUSINESS_DEFS.cafe.buildCost * (0.6 + 0.4 * 0.5)),
    );
  });
});

describe('endMonth', () => {
  it('кофейня с сотрудником без гостей уходит в минус на зарплату и содержание', () => {
    const cycle = zeroBaseCycle('p30');
    const plots = {
      p30: makeOwnedPlot('p30', makeBusiness('cafe', { invitedVisits: 0 })),
    };
    const result = endMonth({
      cycle,
      player: makeTestPlayer({ cash: 1000 }),
      plots,
      villageScore: 0,
      slept: true,
      boards: emptyBoards(),
    });
    const tax = propertyTaxForPlot(PLOT_BY_ID.p30, plots.p30.business);
    const upkeep = BUSINESS_DEFS.cafe.upkeep + tax; // 60 + 28 = 88
    const line = result.summary.lines.find((l) => l.name.startsWith('Кофейня'))!;
    expect(upkeep).toBe(88);
    expect(line.revenue).toBe(0);
    expect(line.expenses).toBe(150 + upkeep);
    expect(line.net).toBe(-(150 + upkeep));
    expect(line.note).toBe('0 гостей: прохожие 0 · приглашения 0 · промоутер 0');
    expect(result.player.cash).toBe(1000 - (150 + upkeep) + 200);
    expect(result.plots.p30.business?.lastClients?.served).toBe(0);
    expect(result.plots.p30.business?.lastClients?.wanted).toBe(0);
    expect(result.plots.p30.business?.revenueLastCycle).toBe(0);
    expect(result.plots.p30.business?.expensesLastCycle).toBe(150 + upkeep);
  });

  it('полная загрузка 8 гостей даёт прежнюю выручку кофейни и положительный итог', () => {
    const cycle = zeroBaseCycle('p30');
    const plots = {
      p30: makeOwnedPlot('p30', makeBusiness('cafe', { invitedVisits: 8 })),
    };
    const result = endMonth({
      cycle,
      player: makeTestPlayer({ cash: 1000 }),
      plots,
      villageScore: 0,
      slept: true,
      boards: emptyBoards(),
    });
    const tax = propertyTaxForPlot(PLOT_BY_ID.p30, plots.p30.business);
    const line = result.summary.lines[0];
    expect(line.name).toBe('Кофейня — ур. 1');
    expect(line.revenue).toBe(720);
    expect(line.expenses).toBe(180 + 150 + 60 + tax);
    expect(line.net).toBe(720 - (180 + 150 + 60 + tax));
    expect(line.note).toBe('8 гостей: прохожие 0 · приглашения 8 · промоутер 0');
    expect(result.plots.p30.business?.lastClients?.served).toBe(8);
    expect(result.plots.p30.business?.invitedVisits).toBe(0); // сброшено после месяца
    expect(result.plots.p30.business?.revenueLastCycle).toBe(720);
    expect(result.plots.p30.business?.expensesLastCycle).toBe(418);
  });

  it('pays income, resets AP and pending shift state, wears the business and stores lastClients', () => {
    const player = makeTestPlayer({ cash: 1000, ap: 0 });
    const plots = {
      p30: makeOwnedPlot(
        'p30',
        makeBusiness('cafe', {
          invitedVisits: 8,
          invitedNames: ['Клава', 'Пётр'],
          pendingRevenue: 150,
        }),
      ),
    };
    const result = endMonth({
      cycle: ZERO_CYCLE,
      player,
      plots,
      villageScore: 0,
      slept: true,
      sleepEnergy: 100,
      boards: emptyBoards(),
    });

    // 8 гостей × 90 = 720 + 150 отложенной выручки = 870; расходы: 218 + 150 + 88 = 456
    expect(result.summary.totalRevenue).toBe(870);
    expect(result.summary.totalExpenses).toBe(456);
    expect(result.player.cash).toBe(1000 + 870 - 456 + MONTHLY_ALLOWANCE);
    expect(result.player.ap).toBe(AP_PER_CYCLE);
    expect(result.player.energy).toBe(100);
    expect(result.plots.p30.business?.condition).toBe(98);
    expect(result.plots.p30.business?.revenueLastCycle).toBe(870);
    expect(result.plots.p30.business?.expensesLastCycle).toBe(456);
    expect(result.plots.p30.business?.pendingRevenue).toBe(0);
    expect(result.plots.p30.business?.shiftBonus).toBe(false);
    expect(result.plots.p30.business?.invitedVisits).toBe(0);
    expect(result.plots.p30.business?.invitedNames).toEqual([]);
    expect(result.plots.p30.business?.lastClients?.served).toBe(8);
    expect(result.summary.net).toBe(870 - 456 + MONTHLY_ALLOWANCE);
    expect(result.summary.capital).toBe(
      calculateCapital(result.player.cash, result.plots),
    );
    expect(result.summary.penaltyApplied).toBe(false);
    expect(result.summary.message).toBe('Месяц завершён.');
    expect(result.boards).toEqual(emptyBoards());
    expect(player.cash).toBe(1000);
    expect(plots.p30.business?.condition).toBe(100);
    expect(plots.p30.business?.invitedVisits).toBe(8);
  });

  it('completes construction, charges upkeep and starts revenue next month', () => {
    const player = makeTestPlayer({ cash: 1000 });
    const plots = {
      p0: makeOwnedPlot(
        'p0',
        makeBusiness('cafe', { constructionEndsCycle: 1 }),
      ),
    };
    const result = endMonth({
      cycle: 1,
      player,
      plots,
      villageScore: 0,
      slept: true,
      boards: emptyBoards(),
    });

    expect(result.plots.p0.business?.constructionEndsCycle).toBeNull();
    expect(result.plots.p0.business?.condition).toBe(98);
    expect(result.summary.totalRevenue).toBe(0);
    expect(result.summary.totalExpenses).toBe(85);
    expect(result.player.cash).toBe(1000 - 85 + MONTHLY_ALLOWANCE);
    expect(
      result.summary.lines.some((line) => line.name.includes('стройка завершена')),
    ).toBe(true);
    const upkeepLine = result.summary.lines.find(
      (line) => line.name === 'Кофейня — содержание и налоги',
    );
    expect(upkeepLine).toMatchObject({ revenue: 0, expenses: 85, net: -85 });
  });

  it('во время стройки расходов нет и состояние не изнашивается', () => {
    const plots = {
      p30: makeOwnedPlot(
        'p30',
        makeBusiness('cafe', { constructionEndsCycle: 3, employee: true }),
      ),
    };
    const result = endMonth({
      cycle: 1,
      player: makeTestPlayer({ cash: 1000 }),
      plots,
      villageScore: 0,
      slept: true,
      boards: emptyBoards(),
    });
    expect(result.summary.lines).toEqual([
      { name: 'Кофейня — строится', revenue: 0, expenses: 0, net: 0 },
    ]);
    expect(result.summary.totalExpenses).toBe(0);
    expect(result.player.cash).toBe(1000 + MONTHLY_ALLOWANCE);
    expect(result.plots.p30.business?.constructionEndsCycle).toBe(3);
    expect(result.plots.p30.business?.condition).toBe(100);
  });

  it('закрытый бизнес платит только содержание и налоги и сбрасывает приглашения', () => {
    const plots = {
      p30: makeOwnedPlot(
        'p30',
        makeBusiness('cafe', {
          open: false,
          employee: true,
          promoter: 'salary',
          invitedVisits: 5,
          invitedNames: ['Клава'],
          shiftBonus: true,
          pendingRevenue: 40,
        }),
      ),
    };
    const result = endMonth({
      cycle: ZERO_CYCLE,
      player: makeTestPlayer({ cash: 1000 }),
      plots,
      villageScore: 0,
      slept: true,
      boards: emptyBoards(),
    });
    const line = result.summary.lines[0];
    expect(line.name).toBe('Кофейня — закрыто');
    expect(line.revenue).toBe(0);
    expect(line.expenses).toBe(88);
    expect(line.net).toBe(-88);
    expect(line.note).toBeUndefined();
    expect(result.summary.totalRevenue).toBe(0);
    expect(result.summary.totalExpenses).toBe(88);
    expect(result.player.cash).toBe(1000 - 88 + MONTHLY_ALLOWANCE);

    const after = result.plots.p30.business!;
    // Сотрудник и промоутер остаются в штате на паузе.
    expect(after.employee).toBe(true);
    expect(after.promoter).toBe('salary');
    expect(after.open).toBe(false);
    expect(after.shiftBonus).toBe(false);
    expect(after.invitedVisits).toBe(0);
    expect(after.invitedNames).toEqual([]);
    expect(after.pendingRevenue).toBe(40);
    expect(after.lastClients?.served).toBe(0);
    expect(after.lastClients?.capacity).toBe(8);
    expect(after.revenueLastCycle).toBe(0);
    expect(after.expensesLastCycle).toBe(88);
    expect(after.condition).toBe(98);
  });

  it('applies hunger and fatigue penalty to positive business profit', () => {
    const player = makeTestPlayer({ cash: 1000, hunger: 10, energy: 10 });
    const plots = {
      p30: makeOwnedPlot('p30', makeBusiness('cafe', { invitedVisits: 8 })),
    };
    const result = endMonth({
      cycle: ZERO_CYCLE,
      player,
      plots,
      villageScore: 0,
      slept: false,
      boards: emptyBoards(),
    });

    // 10% hunger + 10% fatigue of 302 net profit = 60
    expect(result.summary.penaltyApplied).toBe(true);
    expect(result.summary.totalExpenses).toBe(418 + 60);
    expect(
      result.summary.lines.some((line) => line.name === 'Штраф за голод/усталость'),
    ).toBe(true);
    expect(result.player.energy).toBe(0);
  });

  it('банкротство увольняет сотрудников и промоутеров и закрывает их бизнесы', () => {
    const cycle = ZERO_CLIENT_CYCLE;
    const business = makeBusiness('cafe', {
      employee: true,
      promoter: 'salary',
      invitedVisits: 0,
    });
    const plots = { p30: makeOwnedPlot('p30', business) };
    const result = endMonth({
      cycle,
      player: makeTestPlayer({ cash: 0 }),
      plots,
      villageScore: 0,
      slept: true,
      boards: emptyBoards(),
    });
    expect(result.player.cash).toBe(0);
    const after = result.plots.p30.business!;
    expect(after.employee).toBe(false);
    expect(after.promoter).toBeNull();
    expect(after.open).toBe(false);
    // 100 − 2 (износ за месяц) − 10 (банкротство) = 88
    expect(after.condition).toBe(88);
    expect(result.summary.message).toBe(
      'Не хватило денег на зарплаты и содержание. Сотрудники и промоутеры уволились, бизнесы закрыты: 1.',
    );
    // Входные данные не мутируются.
    expect(business.employee).toBe(true);
    expect(business.promoter).toBe('salary');
    expect(business.open).toBe(true);
  });

  it('банкротство увольняет промоутера даже без сотрудника', () => {
    const plots = {
      p30: makeOwnedPlot(
        'p30',
        makeBusiness('cafe', {
          employee: false,
          promoter: 'salary',
          invitedVisits: 0,
        }),
      ),
    };
    const result = endMonth({
      cycle: ZERO_CLIENT_CYCLE,
      player: makeTestPlayer({ cash: 0 }),
      plots,
      villageScore: 0,
      slept: true,
      boards: emptyBoards(),
    });
    // ЗП промоутера 150 + содержание 88 > 200 подъёмных.
    expect(result.player.cash).toBe(0);
    const after = result.plots.p30.business!;
    expect(after.employee).toBe(false);
    expect(after.promoter).toBeNull();
    expect(after.open).toBe(false);
    expect(after.condition).toBe(88);
    expect(result.summary.message).toBe(
      'Не хватило денег на зарплаты и содержание. Сотрудники и промоутеры уволились, бизнесы закрыты: 1.',
    );
  });

  it('банкротство без персонала сообщает, что денег не хватило на расходы', () => {
    const plots = Object.fromEntries(
      PLOT_DEFS.map((def) => [
        def.id,
        makeOwnedPlot(
          def.id,
          makeBusiness('cafe', { employee: false, promoter: null, open: false }),
        ),
      ]),
    );
    const result = endMonth({
      cycle: 1,
      player: makeTestPlayer({ cash: 0 }),
      plots,
      villageScore: 0,
      slept: true,
      boards: emptyBoards(),
    });
    // 40 закрытых кофеен: содержание 60 + налог на каждый участок > 200 подъёмных.
    expect(result.summary.totalExpenses).toBeGreaterThan(MONTHLY_ALLOWANCE);
    expect(result.player.cash).toBe(0);
    expect(result.plots.p0.business?.open).toBe(false);
    expect(result.summary.message).toBe(
      'Денег не хватило на расходы. Придётся подработать.',
    );
  });

  it('пустой участок платит только налог на участок', () => {
    const plots = { p30: makeOwnedPlot('p30', makeBusiness('cafe')) };
    plots.p30.business = null;
    const result = endMonth({
      cycle: 1,
      player: makeTestPlayer({ cash: 1000 }),
      plots,
      villageScore: 0,
      slept: true,
      boards: emptyBoards(),
    });
    expect(result.summary.lines).toEqual([
      { name: 'Участок 31 — налог', revenue: 0, expenses: 8, net: -8 },
    ]);
    expect(result.player.cash).toBe(1000 - 8 + MONTHLY_ALLOWANCE);
  });

  it('ignores free plots and does not mutate input state', () => {
    const player = makeTestPlayer({ cash: 500 });
    const plots = { p0: makeFreePlot('p0') };
    const result = endMonth({
      cycle: 1,
      player,
      plots,
      villageScore: 0,
      slept: true,
      boards: emptyBoards(),
    });
    expect(result.summary.lines).toHaveLength(0);
    expect(result.player.cash).toBe(500 + MONTHLY_ALLOWANCE);
  });

  it('доски: плакат в current увеличивает поток, next переносится в current после месяца', () => {
    const cycle = zeroBaseCycle('p30');
    const boards = emptyBoards();
    boards.square.current = { plotId: 'p30', type: 'cafe', name: 'Кофейня', bonus: 0.35 };
    boards.square.next = { plotId: 'p30', type: 'cafe', name: 'Кофейня', bonus: 0.35 };
    const result = endMonth({
      cycle,
      player: makeTestPlayer({ cash: 1000 }),
      plots: {
        p30: makeOwnedPlot('p30', makeBusiness('cafe', { invitedVisits: 4 })),
      },
      villageScore: 0,
      slept: true,
      boards,
    });
    // wanted = round(4 × 1.35) = 5, выручка 5 × 90 = 450
    expect(result.summary.lines[0].revenue).toBe(450);
    expect(result.summary.lines[0].note).toContain('реклама/цена/репутация +1');
    expect(result.summary.lines[0].note).toBe(
      '5 гостей: прохожие 0 · приглашения 4 · промоутер 0 · реклама/цена/репутация +1',
    );
    expect(result.boards.square.current?.plotId).toBe('p30');
    expect(result.boards.square.next).toBeNull();
  });

  it('доски: плакат только в next ещё не действует в текущем месяце', () => {
    const cycle = zeroBaseCycle('p30');
    const boards = emptyBoards();
    boards.square.next = { plotId: 'p30', type: 'cafe', name: 'Кофейня', bonus: 0.35 };
    const result = endMonth({
      cycle,
      player: makeTestPlayer({ cash: 1000 }),
      plots: {
        p30: makeOwnedPlot('p30', makeBusiness('cafe', { invitedVisits: 4 })),
      },
      villageScore: 0,
      slept: true,
      boards,
    });
    expect(result.summary.lines[0].revenue).toBe(360); // 4 × 90, без бонуса
    expect(result.boards.square.current?.plotId).toBe('p30');
    expect(result.boards.square.next).toBeNull();
  });
});
