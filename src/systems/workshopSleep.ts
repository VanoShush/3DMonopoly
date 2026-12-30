import { CYCLES_PER_YEAR, WORKSHOP_SLEEPS_PER_YEAR } from '../data/balance';
import type { WorkshopSleepState } from '../data/types';

export function workshopSleepYear(cycle: number): number {
  return Math.floor((Math.max(1, Math.trunc(cycle)) - 1) / CYCLES_PER_YEAR);
}

export function sanitizeWorkshopSleep(raw: unknown): WorkshopSleepState {
  if (!raw || typeof raw !== 'object') return { year: 0, count: 0 };
  const value = raw as Partial<WorkshopSleepState>;
  const year =
    typeof value.year === 'number' && Number.isFinite(value.year)
      ? Math.max(0, Math.trunc(value.year))
      : 0;
  const count =
    typeof value.count === 'number' && Number.isFinite(value.count)
      ? Math.max(0, Math.min(WORKSHOP_SLEEPS_PER_YEAR, Math.trunc(value.count)))
      : 0;
  return { year, count };
}

export function workshopSleepsUsed(
  state: WorkshopSleepState | undefined,
  cycle: number,
): number {
  const sleep = sanitizeWorkshopSleep(state);
  if (sleep.year !== workshopSleepYear(cycle)) return 0;
  return sleep.count;
}

export function workshopSleepsLeft(
  state: WorkshopSleepState | undefined,
  cycle: number,
): number {
  return WORKSHOP_SLEEPS_PER_YEAR - workshopSleepsUsed(state, cycle);
}

export function canSleepWorkshop(
  state: WorkshopSleepState | undefined,
  cycle: number,
): boolean {
  return workshopSleepsLeft(state, cycle) > 0;
}

export function recordWorkshopSleep(
  state: WorkshopSleepState | undefined,
  cycle: number,
): WorkshopSleepState {
  return {
    year: workshopSleepYear(cycle),
    count: Math.min(
      WORKSHOP_SLEEPS_PER_YEAR,
      workshopSleepsUsed(state, cycle) + 1,
    ),
  };
}
