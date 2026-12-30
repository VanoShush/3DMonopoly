import { describe, expect, it } from 'vitest';
import {
  BUSINESS_DEFS,
  CAPACITY_BY_LEVEL,
  INVITE_CHANCE,
  INVITE_LIMIT_PER_CYCLE,
  LIVELY_RADIUS,
  MODERATE_RADIUS,
  MAX_VISIBLE_PROMOTERS,
  NO_EMPLOYEE_CAPACITY_FACTOR,
  PASS_BY_CHANCE,
  PASS_BY_COUNTS,
  PROMOTER_CHANCE,
  PROMOTER_PITCHES,
  PROMOTER_SALARY,
  PROMOTER_SHARE_RATE,
  QUEST_REWARDS,
} from '../src/data/balance';
import { PLOT_BY_ID } from '../src/data/plots';
import { businessMonthlyResult } from '../src/systems/economy';
import { makeBusiness } from './fixtures';

describe('баланс новых бизнесов', () => {
  it('пекарня при полной загрузке приносит $362 в месяц на S-участке', () => {
    const result = businessMonthlyResult(
      PLOT_BY_ID.p0,
      makeBusiness('bakery', { invitedVisits: 8 }),
      0,
      1,
      { cycle: 1, plotId: 'p0' },
    );
    // 8 × 105 = 840; сырьё 227 + ЗП 160 + содержание 60 + налог 31 = 478.
    expect(result).toMatchObject({
      revenue: 840,
      materials: 227,
      salary: 160,
      upkeep: 91,
      expenses: 478,
      net: 362,
    });
  });

  it('бар при полной загрузке приносит $368 в месяц на M-участке', () => {
    const result = businessMonthlyResult(
      PLOT_BY_ID.p2,
      makeBusiness('bar', { invitedVisits: 8 }),
      0,
      1,
      { cycle: 1, plotId: 'p2' },
    );
    // 8 × 125 = 1000; сырьё 300 + ЗП 200 + содержание 90 + налог 42 = 632.
    expect(result).toMatchObject({
      revenue: 1000,
      materials: 300,
      salary: 200,
      upkeep: 132,
      expenses: 632,
      net: 368,
    });
  });

  it('три новых квеста дают $5 200', () => {
    expect(
      QUEST_REWARDS.specialty +
        QUEST_REWARDS.secondBusiness +
        QUEST_REWARDS.tycoon,
    ).toBe(5200);
  });

  it('константы спроса и промоутера 1.2 заданы в balance', () => {
    expect(PASS_BY_COUNTS).toEqual({ square: 10, street: 7, moderate: 5, quiet: 3 });
    expect(PASS_BY_CHANCE).toBe(0.25);
    expect(INVITE_LIMIT_PER_CYCLE).toBe(5);
    expect(INVITE_CHANCE).toBe(0.45);
    expect(PROMOTER_PITCHES).toBe(6);
    expect(PROMOTER_CHANCE).toBe(0.75);
    expect(PROMOTER_SALARY).toBe(150);
    expect(PROMOTER_SHARE_RATE).toBe(0.12);
    expect(CAPACITY_BY_LEVEL).toEqual({ 1: 8, 2: 12, 3: 16 });
    expect(BUSINESS_DEFS.cafe.avgCheck).toBe(90);
    expect(BUSINESS_DEFS.hotel.avgCheck).toBe(150);
    expect(BUSINESS_DEFS.cafe.upkeep).toBe(60);
    expect(BUSINESS_DEFS.hotel.upkeep).toBe(120);
  });

  it('радиусы оживлённости и лимиты промоутеров 1.2 заданы в balance', () => {
    expect(LIVELY_RADIUS).toBe(35);
    expect(MODERATE_RADIUS).toBe(65);
    expect(NO_EMPLOYEE_CAPACITY_FACTOR).toBe(0.5);
    expect(MAX_VISIBLE_PROMOTERS).toBe(6);
  });
});
