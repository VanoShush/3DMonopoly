import { describe, expect, it } from 'vitest';
import type { BusinessType } from '../src/data/types';
import { supportBonusState, synergyCopy } from '../src/ui/synergyText';

const set = (...types: BusinessType[]) => new Set(types);

describe('тексты бонуса от партнёра', () => {
  it('пекарня и бар объясняют, кому они помогают', () => {
    expect(synergyCopy('bakery', set())).toEqual({
      title: 'Бонус: +10% выручки кофейням',
      detail: 'Постройте и откройте кофейню, чтобы бонус заработал.',
      active: false,
    });
    expect(synergyCopy('bakery', set('cafe'))).toEqual({
      title: 'Бонус: +10% выручки кофейням',
      detail: 'У вас есть открытая кофейня — бонус уже работает.',
      active: true,
    });
    expect(supportBonusState('bakery', set())).toEqual({
      title: 'Помогает кофейням: +10% к выручке',
      detail: 'Постройте и откройте кофейню, чтобы бонус заработал.',
      active: false,
    });
    expect(supportBonusState('bakery', set('cafe'))).toEqual({
      title: 'Помогает кофейням: +10% к выручке',
      detail: 'У вас есть открытая кофейня — бонус уже работает.',
      active: true,
    });
    expect(supportBonusState('bar', set('hotel'))).toEqual({
      title: 'Помогает отелям: +10% к выручке',
      detail: 'У вас есть открытый отель — бонус уже работает.',
      active: true,
    });
  });

  it('кофейня и отель объясняют, кого не хватает', () => {
    expect(synergyCopy('cafe', set())).toMatchObject({
      title: 'Постройте и откройте пекарню — она добавит +10% к выручке',
      active: false,
    });
    expect(synergyCopy('cafe', set('bakery'))).toMatchObject({
      title: 'Пекарня работает: +10% к выручке',
      active: true,
    });
    expect(synergyCopy('hotel', set())?.title).toBe(
      'Постройте и откройте бар — он добавит +10% к выручке',
    );
    expect(synergyCopy('hotel', set('bar'))?.title).toBe('Бар работает: +10% к выручке');
  });

  it('магазину блок не показывается', () => {
    expect(synergyCopy('shop', set('bakery', 'bar'))).toBeNull();
    expect(supportBonusState('shop', set())).toBeNull();
  });
});
