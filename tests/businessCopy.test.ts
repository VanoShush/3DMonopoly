import { describe, expect, it } from 'vitest';
import {
  BUILD_LEAD,
  PRICE_OPTIONS,
  businessStatus,
  businessStatusHeading,
  businessStatusLabel,
  businessStatusPhrase,
  conditionInfo,
  conditionSummary,
  lastMonthSummary,
  lowNeedsWarning,
  priceOption,
} from '../src/ui/businessCopy';
import { makeBusiness } from './fixtures';

describe('businessCopy: статус и состояние', () => {
  it('различает стройку, открытый и закрытый бизнес', () => {
    const building = makeBusiness('cafe', { constructionEndsCycle: 3 });
    const open = makeBusiness('cafe');
    const closed = makeBusiness('cafe', { open: false });
    expect(businessStatus(building)).toBe('construction');
    expect(businessStatus(open)).toBe('open');
    expect(businessStatus(closed)).toBe('closed');
    expect(businessStatusLabel('construction')).toBe('Стройка');
    expect(businessStatusLabel('open')).toBe('Открыто');
    expect(businessStatusLabel('closed')).toBe('Закрыто');
    expect(businessStatusHeading('construction')).toBe('Стройка идёт');
    expect(businessStatusHeading('open')).toBe('Бизнес открыт');
    expect(businessStatusHeading('closed')).toBe('Бизнес закрыт');
  });

  it('объясняет статус человеческим языком', () => {
    expect(businessStatusPhrase(makeBusiness('cafe', { constructionEndsCycle: 3 }))).toContain(
      'откроется в следующем месяце',
    );
    expect(businessStatusPhrase(makeBusiness('cafe', { open: false }))).toContain('налог на имущество');
    expect(businessStatusPhrase(makeBusiness('cafe', { employee: true }))).toContain('полный день');
    expect(businessStatusPhrase(makeBusiness('cafe', { employee: false }))).toContain('вполсилы');
  });

  it('считает ярлык, тон и потерю выручки от износа', () => {
    expect(conditionInfo(100)).toEqual({ label: 'Отличное', tone: 'great', lossPercent: 0 });
    expect(conditionInfo(60)).toEqual({ label: 'Хорошее', tone: 'good', lossPercent: 20 });
    expect(conditionInfo(30)).toEqual({ label: 'Изношенное', tone: 'worn', lossPercent: 35 });
    expect(conditionInfo(10)).toEqual({ label: 'Аварийное', tone: 'critical', lossPercent: 45 });
    expect(conditionSummary(100)).toBe('Состояние 100% — отличное, выручка полная');
    expect(conditionSummary(60)).toBe('Состояние 60% — хорошее, выручка снижена на 20%');
  });
});

describe('businessCopy: цены, отчёт, предупреждения, стройка', () => {
  it('даёт три варианта цены с прогнозируемым эффектом', () => {
    expect(PRICE_OPTIONS.map((item) => item.level)).toEqual(['low', 'normal', 'high']);
    expect(priceOption('low').short).toBe('Выручка −6% · деревня +1');
    expect(priceOption('normal').short).toBe('Без бонусов и штрафов');
    expect(priceOption('high').short).toBe('Выручка +8% · деревня −1');
    expect(priceOption('high').effect).toContain('+8%');
  });

  it('описывает прошлый месяц и отсутствие данных', () => {
    expect(lastMonthSummary(makeBusiness('cafe'))).toContain('Пока нет данных');
    expect(
      lastMonthSummary(makeBusiness('cafe', { revenueLastCycle: 420, expensesLastCycle: 180 })),
    ).toBe('$420 доход · $180 расход');
  });

  it('предупреждает о низком голоде и усталости', () => {
    expect(lowNeedsWarning(100, 100)).toBeNull();
    expect(lowNeedsWarning(19, 100)).toContain('Голод ниже 20');
    expect(lowNeedsWarning(100, 5)).toContain('Усталость ниже 20');
    expect(lowNeedsWarning(10, 10)).toContain('Голод и усталость ниже 20');
    expect(lowNeedsWarning(10, 10)).toContain('10–20%');
  });

  it('описывает все пять типов заведений для карточки стройки', () => {
    expect(Object.keys(BUILD_LEAD).sort()).toEqual(['bakery', 'bar', 'cafe', 'hotel', 'shop']);
    expect(BUILD_LEAD.cafe).toContain('пекарн');
    expect(BUILD_LEAD.bar).toContain('отелей');
  });
});
