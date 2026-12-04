import { CYCLE_SECONDS, CYCLES_PER_YEAR } from '../data/balance';

const MONTHS = [
  'Январь',
  'Февраль',
  'Март',
  'Апрель',
  'Май',
  'Июнь',
  'Июль',
  'Август',
  'Сентябрь',
  'Октябрь',
  'Ноябрь',
  'Декабрь',
];

export function plural(
  count: number,
  one: string,
  few: string,
  many: string,
): string {
  const mod10 = Math.abs(count) % 10;
  const mod100 = Math.abs(count) % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}

export function formatMoney(value: number): string {
  const rounded = Math.round(value);
  const sign = rounded < 0 ? '−' : '';
  const digits = Math.abs(rounded)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '\u00A0');
  return `${sign}$${digits}`;
}

export function formatSignedMoney(value: number): string {
  if (value === 0) return formatMoney(0);
  return `${value > 0 ? '+' : '−'}$${Math.abs(Math.round(value))
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '\u00A0')}`;
}

export function monthLabel(cycle: number): string {
  const index = (cycle - 1) % CYCLES_PER_YEAR;
  const year = Math.floor((cycle - 1) / CYCLES_PER_YEAR) + 1;
  return `${MONTHS[index]} · год ${year}`;
}

export function shortMonthLabel(cycle: number): string {
  const index = (cycle - 1) % CYCLES_PER_YEAR;
  const year = Math.floor((cycle - 1) / CYCLES_PER_YEAR) + 1;
  return `${MONTHS[index].slice(0, 3)} ${year}`;
}

export function clockLabel(seconds: number): string {
  const dayMinutes = 8 * 60 + (seconds / CYCLE_SECONDS) * 24 * 60;
  const minutes = Math.floor(dayMinutes) % (24 * 60);
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return `${hours.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}`;
}

export function dayPart(seconds: number): string {
  const fraction = (seconds % CYCLE_SECONDS) / CYCLE_SECONDS;
  if (fraction < 0.18) return 'Утро';
  if (fraction < 0.45) return 'День';
  if (fraction < 0.62) return 'Вечер';
  return 'Ночь';
}

export function monthProgress(seconds: number): number {
  return Math.max(0, Math.min(1, seconds / CYCLE_SECONDS));
}
