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
