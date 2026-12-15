import { describe, expect, it } from 'vitest';
import {
  AP_PER_CYCLE,
  BUSINESS_DEFS,
  CORE_TRAFFIC,
  MONTHLY_ALLOWANCE,
  PROPERTY_TAX_RATE,
} from '../src/data/balance';
import { PLOT_BY_ID, PLOT_DEFS } from '../src/data/plots';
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
import type { BusinessType, MonthSummary } from '../src/data/types';
import { makeBusiness, makeFreePlot, makeOwnedPlot, makeTestPlayer } from './fixtures';

const P0 = PLOT_BY_ID.p0;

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
  it('calculates cafe revenue, expenses and net at normal price', () => {
    const result = businessMonthlyResult(P0, makeBusiness('cafe'), 0);
    const revenue = BUSINESS_DEFS.cafe.baseRevenue * CORE_TRAFFIC;
    const expenses =
      revenue * BUSINESS_DEFS.cafe.supplyRate +
      BUSINESS_DEFS.cafe.salary +
      revenue * 0.05 +
      propertyTaxForPlot(P0, makeBusiness('cafe'));
    expect(result.revenue).toBe(Math.round(revenue));
    expect(result.expenses).toBe(Math.round(expenses));
    expect(result.net).toBe(Math.round(revenue - expenses));
    expect(result.propertyTax).toBe(25);
  });

  it('halves revenue without an employee', () => {
    const withStaff = businessMonthlyResult(P0, makeBusiness('cafe'), 0);
    const solo = businessMonthlyResult(
      P0,
      makeBusiness('cafe', { employee: false }),
      0,
    );
    expect(solo.revenue).toBeLessThan(withStaff.revenue);
    expect(solo.revenue).toBe(Math.round(withStaff.revenue / 2));
  });

  it('charges only property tax while closed', () => {
    const result = businessMonthlyResult(
      P0,
      makeBusiness('cafe', { open: false }),
      0,
    );
    expect(result.revenue).toBe(0);
    expect(result.expenses).toBe(25);
    expect(result.net).toBe(-25);
  });

  it('adds pending shift revenue and applies shift bonus', () => {
    const plain = businessMonthlyResult(P0, makeBusiness('cafe'), 0);
    const shift = businessMonthlyResult(
      P0,
      makeBusiness('cafe', { pendingRevenue: 150, shiftBonus: true }),
      0,
    );
    expect(shift.revenue).toBeGreaterThan(plain.revenue + 150);
  });
});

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
  it('pays income, resets AP, wears the business and autosaves summary data', () => {
    const player = makeTestPlayer({ cash: 1000, ap: 0 });
    const plots = { p0: makeOwnedPlot('p0', makeBusiness('cafe')) };
    const result = endMonth({
      cycle: 1,
      player,
      plots,
      villageScore: 0,
      slept: true,
      sleepEnergy: 100,
    });

    expect(result.player.cash).toBe(1000 + 329 + MONTHLY_ALLOWANCE);
    expect(result.player.ap).toBe(AP_PER_CYCLE);
    expect(result.plots.p0.business?.condition).toBe(98);
    expect(result.plots.p0.business?.revenueLastCycle).toBe(720);
    expect(result.summary.net).toBe(329 + MONTHLY_ALLOWANCE);
    expect(result.summary.totalRevenue).toBe(720);
    expect(result.summary.capital).toBe(
      calculateCapital(result.player.cash, result.plots),
    );
    expect(result.summary.penaltyApplied).toBe(false);
    expect(player.cash).toBe(1000);
    expect(plots.p0.business?.condition).toBe(100);
  });

  it('completes construction, charges tax and starts revenue next month', () => {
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
    });

    expect(result.plots.p0.business?.constructionEndsCycle).toBeNull();
    expect(result.plots.p0.business?.condition).toBe(98);
    expect(result.summary.totalRevenue).toBe(0);
    expect(result.summary.totalExpenses).toBe(25);
    expect(result.player.cash).toBe(1000 - 25 + MONTHLY_ALLOWANCE);
    expect(
      result.summary.lines.some((line) => line.name.includes('стройка завершена')),
    ).toBe(true);
  });

  it('applies hunger and fatigue penalty to business profit', () => {
    const player = makeTestPlayer({ cash: 1000, hunger: 10, energy: 10 });
    const plots = { p0: makeOwnedPlot('p0', makeBusiness('cafe')) };
    const result = endMonth({
      cycle: 1,
      player,
      plots,
      villageScore: 0,
      slept: false,
    });

    // 10% hunger + 10% fatigue of 329 net profit = 66 (rounded)
    expect(result.summary.penaltyApplied).toBe(true);
    expect(result.summary.totalExpenses).toBe(391 + 66);
    expect(result.player.energy).toBe(0);
  });

  it('fires employees and closes businesses when cash goes negative', () => {
    const player = makeTestPlayer({ cash: 0 });
    const plots = Object.fromEntries(
      PLOT_DEFS.map((def) => [
        def.id,
        makeOwnedPlot(
          def.id,
          makeBusiness('cafe', {
            condition: 10,
            employee: true,
            open: false,
          }),
        ),
      ]),
    );
    const result = endMonth({
      cycle: 1,
      player,
      plots,
      villageScore: 0,
      slept: true,
    });

    // 30 plots × $25 property tax exceeds allowance and cash
    expect(result.player.cash).toBe(0);
    expect(result.plots.p0.business?.employee).toBe(false);
    expect(result.plots.p0.business?.open).toBe(false);
    expect(result.summary.message).toContain('Сотрудники уволились: 30');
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
    });
    expect(result.summary.lines).toHaveLength(0);
    expect(result.player.cash).toBe(500 + MONTHLY_ALLOWANCE);
  });
});
