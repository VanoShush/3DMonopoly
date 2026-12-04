import { describe, expect, it } from 'vitest';
import {
  businessCapitalValue,
  canBuildOnPlot,
  licenseCost,
  playerMealPrice,
  playerSleepPrice,
  priceLabel,
  propertyValue,
  repairCost,
  upgradeCost,
} from '../src/data/businesses';
import { LICENSE_BASE } from '../src/data/balance';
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
