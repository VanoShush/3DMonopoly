import { describe, expect, it } from 'vitest';
import { emptyBoards } from '../src/data/boards';
import {
  applyBoardOrder,
  boardBuyCheck,
  boardBuyErrorText,
  rolloverBoards,
} from '../src/systems/boards';
import { makeBusiness, makeFreePlot, makeOwnedPlot } from './fixtures';

describe('доски объявлений — правила', () => {
  const emptyPlots = {
    p30: makeOwnedPlot('p30', makeBusiness('cafe')),
    p31: makeOwnedPlot('p31', makeBusiness('cafe', { constructionEndsCycle: 3 })),
    p32: makeOwnedPlot('p32', makeBusiness('cafe', { open: false })),
    p33: makeFreePlot('p33'),
  };

  it('заказ на открытый бизнес списывает цену доски и кладёт плакат в next', () => {
    const boards = emptyBoards();
    const plots = { p30: makeOwnedPlot('p30', makeBusiness('cafe')) };
    const check = boardBuyCheck(boards, 'square', 'p30', plots, 'player', 500);
    expect(check.ok).toBe(true);
    expect(check.price).toBe(180);
    expect(check.bonus).toBe(0.35);
    expect(check.ad).toMatchObject({ plotId: 'p30', type: 'cafe', name: 'Кофейня', bonus: 0.35 });
    const next = applyBoardOrder(boards, 'square', check.ad!);
    expect(next.square.next?.plotId).toBe('p30');
    expect(next.square.current).toBeNull();
    expect(boards.square.next).toBeNull();
  });

  it('отклоняет чужие/пустые участки, стройку, закрытый бизнес, нехватку денег и повторный заказ', () => {
    const boards = emptyBoards();
    expect(boardBuyCheck(boards, 'square', 'p30', emptyPlots, 'player', 100).reason).toBe('no-cash');
    expect(boardBuyCheck(boards, 'square', 'p33', emptyPlots, 'player', 500).reason).toBe('no-business');
    expect(boardBuyCheck(boards, 'square', 'p31', emptyPlots, 'player', 500).reason).toBe('not-open');
    expect(boardBuyCheck(boards, 'square', 'p32', emptyPlots, 'player', 500).reason).toBe('not-open');
    expect(boardBuyCheck(boards, 'square', 'p30', emptyPlots, 'npc', 500).reason).toBe('no-business');
    expect(boardBuyCheck(boards, 'square', 'missing', emptyPlots, 'player', 500).reason).toBe('no-business');
    expect(boardBuyCheck(boards, 'nope' as never, 'p30', emptyPlots, 'player', 500).reason).toBe('unknown-board');

    const ordered = applyBoardOrder(boards, 'west', {
      plotId: 'p30', type: 'cafe', name: 'Кофейня', bonus: 0.2,
    });
    expect(boardBuyCheck(ordered, 'west', 'p30', emptyPlots, 'player', 500).reason).toBe('already-ordered');
  });

  it('текущий плакат не мешает новому заказу, а нехватка денег возвращает цену и бонус доски', () => {
    const boards = emptyBoards();
    boards.square.current = { plotId: 'p30', type: 'cafe', name: 'Кофейня', bonus: 0.35 };
    const check = boardBuyCheck(boards, 'square', 'p30', emptyPlots, 'player', 179);
    expect(check).toMatchObject({ ok: false, reason: 'no-cash', ad: null, price: 180, bonus: 0.35 });
    expect(boardBuyCheck(boards, 'square', 'p30', emptyPlots, 'player', 180).ok).toBe(true);
    const unknown = boardBuyCheck(boards, 'nope' as never, 'p30', emptyPlots, 'player', 500);
    expect(unknown).toMatchObject({ ok: false, reason: 'unknown-board', ad: null, price: 0, bonus: 0 });
  });

  it('applyBoardOrder не мутирует исходное состояние, сохраняет current и не трогает другие доски', () => {
    const boards = emptyBoards();
    const existingCurrent = { plotId: 'p30', type: 'cafe' as const, name: 'Кофейня', bonus: 0.2 };
    boards.west.current = existingCurrent;
    const ad = { plotId: 'p30', type: 'cafe' as const, name: 'Кофейня', bonus: 0.2 };
    const next = applyBoardOrder(boards, 'west', ad);
    expect(next).not.toBe(boards);
    expect(next.west).not.toBe(boards.west);
    expect(next.west.next).toEqual(ad);
    expect(next.west.current).toEqual(existingCurrent);
    expect(next.west.current).toBe(existingCurrent);
    expect(next.square).toEqual(boards.square);
    expect(next.river).toEqual(boards.river);
    expect(boards.west.next).toBeNull();
  });

  it('rollover: next становится current, старый плакат истекает, мёртвые заказы сгорают', () => {
    const boards = emptyBoards();
    boards.square.current = { plotId: 'p30', type: 'cafe', name: 'Кофейня', bonus: 0.35 };
    boards.square.next = { plotId: 'p30', type: 'cafe', name: 'Кофейня', bonus: 0.35 };
    boards.west.next = { plotId: 'p33', type: 'shop', name: 'Магазин', bonus: 0.2 };
    boards.river.next = { plotId: 'p32', type: 'bar', name: 'Бар', bonus: 0.2 };
    const plots = {
      p30: makeOwnedPlot('p30', makeBusiness('cafe')),
      p32: makeOwnedPlot('p32', makeBusiness('bar', { open: false })),
      p33: makeFreePlot('p33'),
    };
    const next = rolloverBoards(boards, plots);
    expect(next.square.current?.plotId).toBe('p30');
    expect(next.square.next).toBeNull();
    expect(next.west.current).toBeNull();
    expect(next.river.current).toBeNull();
    // исходное состояние не мутировано
    expect(boards.west.next?.plotId).toBe('p33');
    expect(boards.river.next?.plotId).toBe('p32');
  });

  it('rollover сгорает для неверного типа бизнеса, стройки и проданного участка', () => {
    const boards = emptyBoards();
    boards.square.next = { plotId: 'p30', type: 'cafe', name: 'Кофейня', bonus: 0.35 };
    boards.west.next = { plotId: 'p31', type: 'cafe', name: 'Кофейня', bonus: 0.2 };
    boards.river.next = { plotId: 'p32', type: 'bar', name: 'Бар', bonus: 0.2 };
    const plots = {
      p30: makeOwnedPlot('p30', makeBusiness('shop')),
      p31: makeOwnedPlot('p31', makeBusiness('cafe', { constructionEndsCycle: 2 })),
      p32: { ...makeOwnedPlot('p32', makeBusiness('bar')), ownerId: null },
    };
    const next = rolloverBoards(boards, plots);
    expect(next.square.current).toBeNull();
    expect(next.west.current).toBeNull();
    expect(next.river.current).toBeNull();

    const empty = rolloverBoards(emptyBoards(), {});
    expect(empty).toEqual(emptyBoards());
  });

  it('rollover толерантен к частичному состоянию досок и возвращает полную форму', () => {
    const validAd = { plotId: 'p30', type: 'cafe' as const, name: 'Кофейня', bonus: 0.35 };
    const partial = { square: { current: null, next: validAd } } as never;
    const plots = { p30: makeOwnedPlot('p30', makeBusiness('cafe')) };
    const next = rolloverBoards(partial, plots);
    expect(next).toEqual({
      square: { current: validAd, next: null },
      west: { current: null, next: null },
      river: { current: null, next: null },
    });
    expect(next.west).not.toBeUndefined();
    expect(next.river).not.toBeUndefined();
  });

  it('тексты ошибок покупки используют formatMoney для нехватки денег', () => {
    expect(boardBuyErrorText('unknown-board')).toMatch(/доска/i);
    expect(boardBuyErrorText('no-business')).toMatch(/бизнес/i);
    expect(boardBuyErrorText('not-open')).toMatch(/закрыт|стро/i);
    expect(boardBuyErrorText('already-ordered')).toMatch(/заказан/i);
    expect(boardBuyErrorText('no-cash', 120)).toBe('Не хватает $120');
    expect(boardBuyErrorText('no-cash', 1500)).toContain('1\u00A0500');
  });
});
