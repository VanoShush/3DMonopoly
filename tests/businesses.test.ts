import { describe, expect, it } from 'vitest';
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
import { BUSINESS_DEFS, BUSINESS_LIST, LICENSE_BASE } from '../src/data/balance';
import { PLOT_BY_ID } from '../src/data/plots';
import { makeBusiness } from './fixtures';

const SMALL = PLOT_BY_ID.p0;
const MEDIUM = PLOT_BY_ID.p2;
const LARGE = PLOT_BY_ID.p4;

describe('строительные ограничения', () => {
  it('разрешает кофейню на любом участке', () => {
    expect(canBuildOnPlot('cafe', SMALL)).toBe(true);
    expect(canBuildOnPlot('cafe', MEDIUM)).toBe(true);
    expect(canBuildOnPlot('cafe', LARGE)).toBe(true);
  });

  it('требует M или L для магазина и L для отеля', () => {
    expect(canBuildOnPlot('shop', SMALL)).toBe(false);
    expect(canBuildOnPlot('shop', MEDIUM)).toBe(true);
    expect(canBuildOnPlot('hotel', MEDIUM)).toBe(false);
    expect(canBuildOnPlot('hotel', LARGE)).toBe(true);
  });
});

describe('лицензии и улучшения', () => {
  it('считает лицензию от числа бизнесов и учитывает бесплатную', () => {
    expect(licenseCost(0, false)).toBe(LICENSE_BASE);
    expect(licenseCost(1, false)).toBe(LICENSE_BASE * 2);
    expect(licenseCost(5, false)).toBe(LICENSE_BASE * 6);
    expect(licenseCost(5, true)).toBe(0);
  });

  it('считает стоимость улучшений и запрещает улучшение выше 3 уровня', () => {
    expect(upgradeCost('cafe', 1)).toBe(1200);
    expect(upgradeCost('cafe', 2)).toBe(2000);
    expect(upgradeCost('cafe', 3)).toBe(0);
    expect(upgradeCost('hotel', 1)).toBe(3000);
  });
});

describe('ремонт и стоимость имущества', () => {
  it('учитывает состояние и скидку мастерской', () => {
    expect(repairCost('cafe', 100)).toBe(0);
    expect(repairCost('cafe', 50)).toBe(150);
    expect(repairCost('cafe', 50, true)).toBe(135);
    expect(repairCost('hotel', 0)).toBe(750);
  });

  it('включает участок, стройку и улучшения в стоимость имущества', () => {
    expect(propertyValue(SMALL, null)).toBe(SMALL.price);
    expect(propertyValue(SMALL, makeBusiness('cafe'))).toBe(SMALL.price + 2000);
    expect(propertyValue(SMALL, makeBusiness('cafe', { level: 3 }))).toBe(
      SMALL.price + 2000 + 1200 + 2000,
    );
  });

  it('амортизирует бизнес в капитале по состоянию', () => {
    expect(businessCapitalValue(makeBusiness('cafe'))).toBe(2000);
    expect(businessCapitalValue(makeBusiness('cafe', { condition: 50 }))).toBe(
      1600,
    );
    expect(
      businessCapitalValue(makeBusiness('cafe', { level: 3, condition: 100 })),
    ).toBe(5200);
  });
});

describe('сервисные цены', () => {
  it('масштабирует еду и сон от ценовой политики', () => {
    expect(priceLabel('low')).toBe('Низкая');
    expect(playerMealPrice('low')).toBe(20);
    expect(playerMealPrice('normal')).toBe(30);
    expect(playerMealPrice('high')).toBe(40);
    expect(playerSleepPrice('low')).toBe(40);
    expect(playerSleepPrice('normal')).toBe(60);
    expect(playerSleepPrice('high')).toBe(80);
  });
});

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
      avgCheck: 105,
      upkeep: 60,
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
      avgCheck: 125,
      upkeep: 90,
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

describe('габариты моделей бизнесов', () => {
  it('задаёт ширину и глубину для всех пяти типов', () => {
    expect(businessFootprint('cafe')).toEqual({ width: 7.2, depth: 4.8 });
    expect(businessFootprint('bakery')).toEqual({ width: 7.2, depth: 4.8 });
    expect(businessFootprint('shop')).toEqual({ width: 8.6, depth: 5.6 });
    expect(businessFootprint('bar')).toEqual({ width: 8.4, depth: 5.2 });
    expect(businessFootprint('hotel')).toEqual({ width: 11, depth: 7 });
  });
});
