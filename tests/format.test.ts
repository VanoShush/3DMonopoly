import { describe, expect, it } from 'vitest';
import { formatMoney, formatSignedMoney, monthLabel, plural } from '../src/utils/format';

describe('formatMoney', () => {
  it('formats dollars with non-breaking thousands separators', () => {
    expect(formatMoney(0)).toBe('$0');
    expect(formatMoney(1500)).toBe('$1\u00A0500');
    expect(formatMoney(-420)).toBe('−$420');
  });

  it('formats signed values', () => {
    expect(formatSignedMoney(0)).toBe('$0');
    expect(formatSignedMoney(250)).toBe('+$250');
    expect(formatSignedMoney(-90)).toBe('−$90');
  });
});

describe('monthLabel', () => {
  it('maps cycles to months and years', () => {
    expect(monthLabel(1)).toBe('Январь · год 1');
    expect(monthLabel(12)).toBe('Декабрь · год 1');
    expect(monthLabel(13)).toBe('Январь · год 2');
  });
});

describe('plural', () => {
  it('picks the Russian plural form', () => {
    expect(plural(1, 'участок', 'участка', 'участков')).toBe('участок');
    expect(plural(2, 'участок', 'участка', 'участков')).toBe('участка');
    expect(plural(5, 'участок', 'участка', 'участков')).toBe('участков');
    expect(plural(11, 'участок', 'участка', 'участков')).toBe('участков');
    expect(plural(21, 'участок', 'участка', 'участков')).toBe('участок');
  });
});
