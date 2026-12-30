import { describe, expect, it } from 'vitest';
import { WORKSHOP_SLEEPS_PER_YEAR } from '../src/data/balance';
import {
  canSleepWorkshop,
  recordWorkshopSleep,
  sanitizeWorkshopSleep,
  workshopSleepsLeft,
  workshopSleepsUsed,
  workshopSleepYear,
} from '../src/systems/workshopSleep';

describe('лимит сна в мастерской', () => {
  it('делит циклы на игровые годы по 12 месяцев', () => {
    expect(workshopSleepYear(1)).toBe(0);
    expect(workshopSleepYear(12)).toBe(0);
    expect(workshopSleepYear(13)).toBe(1);
    expect(workshopSleepYear(24)).toBe(1);
    expect(workshopSleepYear(25)).toBe(2);
  });

  it('разрешает две ночёвки в год и блокирует третью', () => {
    let state = { year: 0, count: 0 };
    expect(workshopSleepsLeft(state, 1)).toBe(2);
    state = recordWorkshopSleep(state, 1);
    expect(workshopSleepsLeft(state, 2)).toBe(1);
    state = recordWorkshopSleep(state, 2);
    expect(canSleepWorkshop(state, 3)).toBe(false);
    expect(workshopSleepsLeft(state, 3)).toBe(0);
    expect(recordWorkshopSleep(state, 3).count).toBe(WORKSHOP_SLEEPS_PER_YEAR);
  });

  it('сбрасывает счётчик в новом игровом году', () => {
    const used = { year: 0, count: 2 };
    expect(workshopSleepsUsed(used, 12)).toBe(2);
    expect(workshopSleepsUsed(used, 13)).toBe(0);
    expect(workshopSleepsLeft(used, 13)).toBe(2);
    expect(recordWorkshopSleep(used, 13)).toEqual({ year: 1, count: 1 });
  });

  it('терпимо читает старые и повреждённые значения', () => {
    expect(sanitizeWorkshopSleep(undefined)).toEqual({ year: 0, count: 0 });
    expect(sanitizeWorkshopSleep({ year: -5, count: 99 })).toEqual({ year: 0, count: 2 });
    expect(sanitizeWorkshopSleep('bad')).toEqual({ year: 0, count: 0 });
  });
});
