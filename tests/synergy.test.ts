import { describe, expect, it } from 'vitest';
import type { BusinessType } from '../src/data/types';
import { synergyCopy } from '../src/ui/synergyText';

const set = (...types: BusinessType[]) => new Set(types);

describe('тексты синергии', () => {
  it('показывает бонус пекарни и его статус', () => {
    expect(synergyCopy('bakery', set())).toMatchObject({
      title: 'Бонус: +10% выручки кофейням',
      active: false,
    });
    expect(synergyCopy('bakery', set('cafe'))).toMatchObject({
      title: 'Бонус: +10% выручки кофейням',
      detail: 'Бонус активен: есть открытая кофейня.',
      active: true,
    });
  });

  it('показывает бонус бара и его статус', () => {
    expect(synergyCopy('bar', set())).toMatchObject({
      title: 'Бонус: +10% выручки отелям',
      active: false,
    });
    expect(synergyCopy('bar', set('hotel'))).toMatchObject({
      title: 'Бонус: +10% выручки отелям',
      detail: 'Бонус активен: есть открытый отель.',
      active: true,
    });
  });

  it('объясняет кофейне и отелю, кого не хватает', () => {
    expect(synergyCopy('cafe', set())?.title).toBe('Нужна пекарня для +10%');
    expect(synergyCopy('cafe', set('bakery'))?.title).toBe(
      'Пекарня работает: +10%',
    );
    expect(synergyCopy('hotel', set())?.title).toBe('Нужен бар для +10%');
    expect(synergyCopy('hotel', set('bar'))?.title).toBe('Бар работает: +10%');
  });

  it('не показывает блок магазину', () => {
    expect(synergyCopy('shop', set('bakery', 'bar'))).toBeNull();
  });
});
