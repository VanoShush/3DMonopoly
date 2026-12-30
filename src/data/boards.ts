import type { BoardId, BoardsState } from './types';

export interface BoardDef {
  id: BoardId;
  name: string;
  price: number;
  bonus: number;
  blurb: string;
  x: number;
  z: number;
  yaw: number;
  radius: number;
}

// Координаты — стартовые кандидаты; Task 10 проверяет зазоры и при необходимости
// заменяет их (тест villageLayout12 + скрипт подбора).
export const BOARD_DEFS: Record<BoardId, BoardDef> = {
  square: {
    id: 'square',
    name: 'Доска на площади',
    price: 180,
    bonus: 0.35,
    blurb: 'Самая проходимая: сюда смотрят жители площади.',
    // Совпадает с существующей доской объявлений NOTICE_BOARD в villageLayout.ts
    x: 8.6,
    z: -72.0,
    yaw: 0.22,
    radius: 3.6,
  },
  west: {
    id: 'west',
    name: 'Доска на западной улице',
    price: 100,
    bonus: 0.2,
    blurb: 'Жители западной улицы читают её по пути домой.',
    x: -18.5,
    z: -39,
    yaw: Math.PI,
    radius: 3.6,
  },
  river: {
    id: 'river',
    name: 'Доска на речной улице',
    price: 100,
    bonus: 0.2,
    blurb: 'Жители речной улицы заглядывают к ней на прогулке.',
    x: 101.5,
    z: -16,
    yaw: Math.PI / 2,
    radius: 3.6,
  },
};

export const BOARD_LIST: BoardDef[] = [
  BOARD_DEFS.square,
  BOARD_DEFS.west,
  BOARD_DEFS.river,
];

export const BOARD_BY_ID: Record<BoardId, BoardDef> = Object.fromEntries(
  BOARD_LIST.map((board) => [board.id, board]),
) as Record<BoardId, BoardDef>;

export function emptyBoards(): BoardsState {
  return {
    square: { current: null, next: null },
    west: { current: null, next: null },
    river: { current: null, next: null },
  };
}
