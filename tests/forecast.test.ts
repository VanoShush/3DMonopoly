import { describe, expect, it } from 'vitest';
import { BUSINESS_DEFS } from '../src/data/balance';
import { emptyBoards } from '../src/data/boards';
import { PLOT_BY_ID } from '../src/data/plots';
import type { BusinessType, PlotState } from '../src/data/types';
import {
  endMonth,
  forecastBusiness,
  projectBusinessAtFullLoad,
  propertyTaxForPlot,
} from '../src/systems/economy';
import {
  makeBusiness,
  makeFreePlot,
  makeOwnedPlot,
  makeTestPlayer,
} from './fixtures';

const P0 = PLOT_BY_ID.p0;
const P30 = PLOT_BY_ID.p30;

function ctx(cycle = 1) {
  return { cycle, boards: emptyBoards() };
}

function plotsWith(
  business = makeBusiness('cafe'),
  extra: Record<string, PlotState> = {},
): Record<string, PlotState> {
  return { p0: makeOwnedPlot('p0', business), ...extra };
}

function monthLine(
  plots: Record<string, PlotState>,
  villageScore = 0,
  index = 0,
  cycle = 1,
) {
  const result = endMonth({
    cycle,
    player: makeTestPlayer({ cash: 5000 }),
    plots,
    villageScore,
    slept: false,
    boards: emptyBoards(),
  });
  return result.summary.lines[index];
}

describe('forecastBusiness', () => {
  it('совпадает с итогом месяца для открытого бизнеса', () => {
    const plots = plotsWith(makeBusiness('cafe', { invitedVisits: 3 }));
    const forecast = forecastBusiness(P0, plots.p0.business!, plots, 0, 'player', ctx())!;
    const line = monthLine(plots);
    expect(forecast.revenue).toBe(line.revenue);
    expect(forecast.expenses).toBe(line.expenses);
    expect(forecast.net).toBe(line.net);
    expect(forecast.clients.served).toBeGreaterThan(0);
    expect(forecast.synergyApplied).toBe(false);
  });

  it('прогноз совпадает с endMonth по выручке, расходам и net (промоутер, село, доски)', () => {
    const cycle = 5;
    const business = makeBusiness('cafe', {
      employee: true,
      promoter: 'share',
      invitedVisits: 2,
    });
    const plots = { p30: makeOwnedPlot('p30', business) };
    const forecast = forecastBusiness(P30, business, plots, 12, 'player', {
      cycle,
      boards: emptyBoards(),
    })!;
    const result = endMonth({
      cycle,
      player: makeTestPlayer({ cash: 1000 }),
      plots,
      villageScore: 12,
      slept: true,
      boards: emptyBoards(),
    });
    const line = result.summary.lines[0];
    expect(forecast.revenue).toBe(line.revenue);
    expect(forecast.expenses).toBe(line.expenses);
    expect(forecast.net).toBe(line.net);
    expect(line.note).toBeDefined();
  });

  it('учитывает бонус от партнёра и не считает чужие заведения', () => {
    const business = makeBusiness('cafe', { invitedVisits: 4 });
    const withBakery = plotsWith(business, {
      p1: makeOwnedPlot('p1', makeBusiness('bakery')),
      p2: makeFreePlot('p2'),
    });
    const alone = plotsWith(business, {
      p1: makeOwnedPlot('p1', makeBusiness('bakery', { open: false })),
    });
    const forecast = forecastBusiness(P0, business, withBakery, 0, 'player', ctx())!;
    const solo = forecastBusiness(P0, business, alone, 0, 'player', ctx())!;
    expect(forecast.averageCheck).toBe(99);
    expect(solo.averageCheck).toBe(90);
    expect(forecast.revenue).toBeGreaterThan(solo.revenue);
    expect(forecast.synergyApplied).toBe(true);
    expect(forecast.net).toBe(monthLine(withBakery, 0, 0).net);
    // Закрытая пекарня бонуса не даёт.
    expect(forecastBusiness(P0, business, alone, 0, 'player', ctx())!.synergyApplied).toBe(false);
  });

  it('для закрытого бизнеса показывает только содержание и налоги', () => {
    const business = makeBusiness('cafe', { open: false });
    const forecast = forecastBusiness(P0, business, plotsWith(business), 0, 'player', ctx())!;
    const upkeep = BUSINESS_DEFS.cafe.upkeep + propertyTaxForPlot(P0, business);
    expect(upkeep).toBe(85);
    expect(forecast.revenue).toBe(0);
    expect(forecast.expenses).toBe(upkeep);
    expect(forecast.upkeep).toBe(upkeep);
    expect(forecast.net).toBe(-upkeep);
    expect(forecast.net).toBe(monthLine(plotsWith(business)).net);
  });

  it('возвращает null для строящегося объекта', () => {
    const business = makeBusiness('cafe', { constructionEndsCycle: 1 });
    expect(
      forecastBusiness(P0, business, plotsWith(business), 0, 'player', ctx()),
    ).toBeNull();
  });

  it('override показывает эффект улучшения, ремонта, сотрудника, цены и подработки', () => {
    const business = makeBusiness('cafe', {
      condition: 60,
      employee: false,
      pendingRevenue: 30,
      invitedVisits: 8,
    });
    const plots = plotsWith(business);
    const base = forecastBusiness(P0, business, plots, 0, 'player', ctx())!;
    const upgraded = forecastBusiness(P0, business, plots, 0, 'player', ctx(), { level: 2 })!;
    const repaired = forecastBusiness(P0, business, plots, 0, 'player', ctx(), { condition: 100 })!;
    const hired = forecastBusiness(P0, business, plots, 0, 'player', ctx(), { employee: true })!;
    const low = forecastBusiness(P0, business, plots, 0, 'player', ctx(), { priceLevel: 'low' })!;
    const high = forecastBusiness(P0, business, plots, 0, 'player', ctx(), { priceLevel: 'high' })!;
    const shifted = forecastBusiness(P0, business, plots, 0, 'player', ctx(), { shiftBonus: true })!;
    // База: 4 места × чек 72 + 30 отложенных = 318, расходы 80 + 85 = 165, net 153.
    expect(base.averageCheck).toBe(72);
    expect(base.revenue).toBe(318);
    expect(base.net).toBe(153);
    expect(upgraded.clients.capacity).toBe(6);
    expect(upgraded.net).toBeGreaterThan(base.net);
    expect(repaired.net).toBeGreaterThan(base.net);
    expect(hired.clients.capacity).toBe(8);
    expect(hired.net).toBeGreaterThan(base.net);
    expect(high.revenue).toBeGreaterThan(low.revenue);
    expect(shifted.net).toBeGreaterThan(base.net);
    // pendingRevenue сохраняется при override.
    expect(upgraded.revenue).toBeGreaterThanOrEqual(30);
    // Исходный объект не мутируется.
    expect(business.level).toBe(1);
    expect(business.employee).toBe(false);
    expect(business.invitedVisits).toBe(8);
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
    expect(projection.net).toBe(projection.revenue - projection.expenses);
    expect(projection.net).toBe(302);
  });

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
      makeBusiness(type, {
        condition: 100,
        employee: true,
        priceLevel: 'normal',
        invitedVisits: 8,
      }),
      {},
      0,
      'player',
      ctx(),
      { pendingRevenue: 0 },
    )!;
    expect(expected.clients.served).toBe(8);
    expect(expected.revenue).toBe(720);
    expect(expected.net).toBe(305);
    expect(projection.net).toBe(expected.net);
    expect(projection.paybackMonths).toBe(Math.ceil(setupCost / expected.net));
    expect(projection.paybackMonths).toBe(8);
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
    expect(solo.avgCheck).toBe(90);
    expect(withBakery.avgCheck).toBe(99);
    expect(solo.net).toBe(305);
    expect(withBakery.net).toBe(359);
    expect(withBakery.net).toBeGreaterThan(solo.net);
    expect(withBakery.paybackMonths!).toBeLessThanOrEqual(solo.paybackMonths!);
  });

  it('отель при полной загрузке окупается и даёт $529 на L-участке', () => {
    const projection = projectBusinessAtFullLoad(
      PLOT_BY_ID.p4,
      'hotel',
      0,
      new Set<BusinessType>(),
      5000,
    );
    expect(projection.revenue).toBe(1200);
    expect(projection.upkeep).toBe(181);
    expect(projection.expenses).toBe(671);
    expect(projection.net).toBe(529);
    expect(projection.paybackMonths).toBe(Math.ceil(5000 / projection.net));
    expect(projection.paybackMonths).toBe(10);
  });

  it('не показывает срок окупаемости при нулевой стартовой стоимости', () => {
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
