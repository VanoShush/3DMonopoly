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
  extraGuestsNote,
  guestsLabel,
  lastMonthSummary,
  lostGuestsWarning,
  lowNeedsWarning,
  priceOption,
} from '../src/ui/businessCopy';
import { clientsBreakdown } from '../src/systems/demand';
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
    expect(businessStatusPhrase(makeBusiness('cafe', { open: false }))).toContain(
      'содержание и налоги',
    );
    expect(businessStatusPhrase(makeBusiness('cafe', { employee: true }))).toContain('полный день');
    expect(businessStatusPhrase(makeBusiness('cafe', { employee: false }))).toContain('вполсилы');
  });

  it('статус и состояние говорят о гостях и среднем чеке', () => {
    expect(businessStatusPhrase(makeBusiness('cafe', { employee: true }))).toContain(
      'до 8 гостей',
    );
    expect(businessStatusPhrase(makeBusiness('cafe', { employee: false }))).toContain(
      'до 4 гостей',
    );
    expect(
      businessStatusPhrase(makeBusiness('cafe', { level: 2, employee: false })),
    ).toContain('до 6 гостей');
    expect(businessStatusPhrase(makeBusiness('cafe', { open: false }))).toContain(
      'содержание и налоги',
    );
    expect(
      businessStatusPhrase(makeBusiness('cafe', { level: 2, employee: true })),
    ).toContain('до 12 гостей');
    expect(
      businessStatusPhrase(makeBusiness('cafe', { level: 3, employee: true })),
    ).toContain('до 16 гостей');
    expect(conditionSummary(70)).toContain('средний чек');
    expect(conditionSummary(100)).toContain('средний чек полный');
  });

  it('склоняет гостей в подсказках про необслуженных и дополнительных гостей', () => {
    expect(guestsLabel(1)).toBe('1 гость');
    expect(guestsLabel(2)).toBe('2 гостя');
    expect(guestsLabel(4)).toBe('4 гостя');
    expect(guestsLabel(5)).toBe('5 гостей');
    expect(guestsLabel(8)).toBe('8 гостей');
    expect(guestsLabel(11)).toBe('11 гостей');
    expect(guestsLabel(21)).toBe('21 гость');

    expect(lostGuestsWarning(1)).toBe(
      'Не обслужено 1 гость: мест не хватило — повысьте уровень или наймите сотрудника.',
    );
    expect(lostGuestsWarning(2)).toContain('Не обслужено 2 гостя:');
    expect(lostGuestsWarning(5)).toContain('Не обслужено 5 гостей:');
    expect(lostGuestsWarning(21)).toContain('Не обслужено 21 гость:');
    expect(lostGuestsWarning(3, true)).toBe(
      'Не обслужено 3 гостя: мест не хватило — повысьте уровень бизнеса.',
    );
    expect(lostGuestsWarning(3, true, 2)).toBe(
      'Не обслужено 3 гостя: мест не хватило — повысьте уровень бизнеса.',
    );
    expect(lostGuestsWarning(4, true, 3)).toBe(
      'Не обслужено 4 гостя: мест не хватило — это максимальная вместимость (16); мест больше не будет.',
    );
    expect(lostGuestsWarning(4, false, 3)).toBe(
      'Не обслужено 4 гостя: мест не хватило — наймите сотрудника.',
    );
    expect(lostGuestsWarning(4, false, 2)).toBe(
      'Не обслужено 4 гостя: мест не хватило — повысьте уровень или наймите сотрудника.',
    );
    expect(lostGuestsWarning(2, true, 3)).not.toContain('повысьте уровень');

    expect(extraGuestsNote(1)).toBe(
      'Реклама, цена и настроение деревни: плюс 1 гость.',
    );
    expect(extraGuestsNote(2)).toContain('плюс 2 гостя');
    expect(extraGuestsNote(5)).toContain('плюс 5 гостей');
    expect(extraGuestsNote(21)).toContain('плюс 21 гость');
  });

  it('считает ярлык, тон и потерю среднего чека от износа', () => {
    expect(conditionInfo(100)).toEqual({ label: 'Отличное', tone: 'great', lossPercent: 0 });
    expect(conditionInfo(60)).toEqual({ label: 'Хорошее', tone: 'good', lossPercent: 20 });
    expect(conditionInfo(30)).toEqual({ label: 'Изношенное', tone: 'worn', lossPercent: 35 });
    expect(conditionInfo(10)).toEqual({ label: 'Аварийное', tone: 'critical', lossPercent: 45 });
    expect(conditionSummary(100)).toBe('Состояние 100% — отличное, средний чек полный');
    expect(conditionSummary(60)).toBe('Состояние 60% — хорошее, средний чек снижен на 20%');
  });
});

describe('businessCopy: цены, отчёт, предупреждения, стройка', () => {
  it('даёт три варианта цены с прогнозируемым эффектом', () => {
    expect(PRICE_OPTIONS.map((item) => item.level)).toEqual(['low', 'normal', 'high']);
    expect(priceOption('low').short).toBe('Чек −25% · поток +25% · деревня +1');
    expect(priceOption('normal').short).toBe('Без бонусов и штрафов');
    expect(priceOption('high').short).toBe('Чек +35% · поток −20% · деревня −1');
    expect(priceOption('high').effect).toContain('+35%');
  });

  it('цены описывают чек и поток', () => {
    expect(priceOption('low').short).toContain('−25%');
    expect(priceOption('low').short).toContain('+25%');
    expect(priceOption('high').short).toContain('+35%');
    expect(priceOption('high').short).toContain('−20%');
    expect(priceOption('low').effect).toContain('−25%');
    expect(priceOption('high').effect).toContain('+35%');
  });

  it('описывает прошлый месяц и отсутствие данных', () => {
    expect(lastMonthSummary(makeBusiness('cafe'))).toContain('Пока нет данных');
    expect(
      lastMonthSummary(makeBusiness('cafe', { revenueLastCycle: 420, expensesLastCycle: 180 })),
    ).toBe('$420 доход · $180 расход');
  });

  it('прошлый месяц показывает гостей и источники', () => {
    const clients = clientsBreakdown({
      cycle: 1,
      plotId: 'p30',
      business: makeBusiness('cafe', { invitedVisits: 1 }),
      villageScore: 0,
    });
    const text = lastMonthSummary(
      makeBusiness('cafe', {
        revenueLastCycle: 630,
        expensesLastCycle: 415,
        lastClients: clients,
      }),
    );
    expect(text).toContain('гост');
    expect(text).toContain('$630');
    expect(text).toContain('$415');
  });

  it('прошлый месяц без гостей показывает ноль гостей и деньги', () => {
    const closedClients = clientsBreakdown({
      cycle: 1,
      plotId: 'p30',
      business: makeBusiness('cafe', { open: false }),
      villageScore: 0,
    });
    expect(
      lastMonthSummary(
        makeBusiness('cafe', {
          open: false,
          revenueLastCycle: 0,
          expensesLastCycle: 88,
          lastClients: closedClients,
        }),
      ),
    ).toBe('0 гостей · $0 доход · $88 расход');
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
