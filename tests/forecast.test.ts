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
