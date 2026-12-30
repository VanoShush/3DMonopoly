import { describe, expect, it } from 'vitest';
import {
  AP_FULL,
  AP_SHORT,
  AP_TOOLTIP,
  apCostLabel,
  apHaveLabel,
  apReason,
} from '../src/ui/apCopy';

describe('тексты ОД', () => {
  it('использует русскую аббревиатуру и расшифровку', () => {
    expect(AP_SHORT).toBe('ОД');
    expect(AP_FULL).toBe('очки действия');
    expect(AP_TOOLTIP).toContain('Очки действий');
    expect(AP_TOOLTIP).toContain('+1 ОД');
    expect(apCostLabel()).toBe('1 ОД');
    expect(apCostLabel(2)).toBe('2 ОД');
  });

  it('показывает остаток и причину нехватки', () => {
    expect(apHaveLabel(2)).toBe('2 из 2');
    expect(apReason({ ap: 1 })).toBeNull();
    expect(apReason({ ap: 0 })).toBe(
      'Не хватает ОД: осталось 0 из 2 — восстановятся в следующем месяце.',
    );
    expect(apReason({ ap: 1 }, 2)).toBe(
      'Не хватает ОД: осталось 1 из 2 — восстановятся в следующем месяце.',
    );
  });
});
