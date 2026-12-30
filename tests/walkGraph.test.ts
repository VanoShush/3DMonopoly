import { describe, expect, it } from 'vitest';
import { BUSINESS_FOOTPRINTS } from '../src/data/businesses';
import { BOARD_LIST } from '../src/data/boards';
import { PLOT_DEFS, PLOT_BY_ID, plotLocalToWorld } from '../src/data/plots';
import type { BusinessType } from '../src/data/types';
import {
  buildWalkGraph,
  pathLength,
  plotEntrance,
  routeBetween,
} from '../src/systems/walkGraph';

describe('граф дорог для жителей', () => {
  const graph = buildWalkGraph();

  it('строит узлы и находит ближайший узел', () => {
    expect(graph.nodes.length).toBeGreaterThan(80);
    for (const board of BOARD_LIST) {
      const index = graph.nearest(board.x, board.z);
      const node = graph.nodes[index];
      expect(Math.hypot(node.x - board.x, node.z - board.z)).toBeLessThan(25);
    }
  });

  it('plotEntrance стоит перед фасадом с учётом поворота участка', () => {
    const p30 = PLOT_BY_ID.p30;
    const expected = plotLocalToWorld(p30, 0, BUSINESS_FOOTPRINTS.cafe.depth / 2 + 1.8);
    expect(plotEntrance('p30', 'cafe')).toEqual(expected);
    expect(plotEntrance('p30', 'cafe').z).toBeLessThan(p30.z); // p30 развёрнут к площади (север)
    expect(plotEntrance('p30', null)).toEqual(plotLocalToWorld(p30, 0, 5.5 + 1.8));
  });

  it('маршрут есть от каждой доски до каждого участка, длина не меньше прямой', () => {
    for (const plot of PLOT_DEFS) {
      const entrance = plotEntrance(plot.id, null);
      for (const board of BOARD_LIST) {
        const origin = { x: board.x, z: board.z + 2 };
        const path = routeBetween(graph, origin, entrance);
        expect(path.length).toBeGreaterThanOrEqual(2);
        const straight = Math.hypot(entrance.x - origin.x, entrance.z - origin.z);
        expect(pathLength(path)).toBeGreaterThanOrEqual(straight - 0.01);
        const last = path[path.length - 1];
        expect(last.x).toBeCloseTo(entrance.x, 5);
        expect(last.z).toBeCloseTo(entrance.z, 5);
      }
    }
  });

  it('маршрут начинается в источнике, заканчивается точно в цели и без склеек', () => {
    for (const plot of PLOT_DEFS) {
      const entrance = plotEntrance(plot.id, null);
      for (const board of BOARD_LIST) {
        const origin = { x: board.x, z: board.z + 2 };
        const path = routeBetween(graph, origin, entrance);
        expect(path[0]).toEqual(origin);
        expect(path[0]).not.toBe(origin);
        expect(path[path.length - 1]).toEqual(entrance);
        expect(path[path.length - 1]).not.toBe(entrance);
        for (let i = 1; i < path.length; i += 1) {
          const gap = Math.hypot(path[i].x - path[i - 1].x, path[i].z - path[i - 1].z);
          expect(gap).toBeGreaterThan(0.05);
        }
        // Перевёрнутый маршрут имеет ту же длину: граф неориентированный.
        const back = routeBetween(graph, entrance, origin);
        expect(pathLength(back)).toBeCloseTo(pathLength(path), 5);
      }
    }
  });

  it('путь детерминирован, симметричен и не портится изменением результата', () => {
    const a = graph.nearest(8.6, -70); // площадь
    const b = graph.nearest(-17, 60); // западная улица, другая компонента дорог
    const ab = graph.path(a, b);
    expect(ab[0]).toEqual(graph.nodes[a]);
    expect(ab[ab.length - 1]).toEqual(graph.nodes[b]);
    expect(graph.path(a, b)).toEqual(ab);
    expect(pathLength(graph.path(b, a))).toBeCloseTo(pathLength(ab), 6);
    expect(ab.length).toBeGreaterThan(5); // путь идёт через пешеходный мостик площади

    const snapshot = graph.path(a, b);
    ab[0].x = 9999;
    expect(ab[0].x).toBe(9999);
    expect(graph.path(a, b)).toEqual(snapshot);
    expect(graph.path(a, b)[0]).toEqual(graph.nodes[a]);
    expect(graph.path(a, a)).toEqual([graph.nodes[a]]);
  });

  it('routeBetween обрабатывает совпадающие, близкие и узловые точки', () => {
    const point = { x: 0, z: -60 };
    expect(routeBetween(graph, point, { ...point })).toEqual([point]);

    const near = { x: point.x + 0.02, z: point.z };
    const shortRoute = routeBetween(graph, point, near);
    expect(shortRoute[0]).toEqual(point);
    expect(shortRoute[shortRoute.length - 1]).toEqual(near);

    const target = graph.nodes[graph.nearest(-20, 70)];
    const origin = { x: target.x + 30, z: target.z + 30 };
    const exact = routeBetween(graph, origin, target);
    expect(exact[0]).toEqual(origin);
    expect(exact[exact.length - 1]).toEqual(target);
    for (let i = 1; i < exact.length; i += 1) {
      expect(
        Math.hypot(exact[i].x - exact[i - 1].x, exact[i].z - exact[i - 1].z),
      ).toBeGreaterThan(0.05);
    }
  });

  it('отклоняет некорректные узлы, пустой и несвязный графы', () => {
    expect(() => graph.path(-1, 0)).toThrow(RangeError);
    expect(() => graph.path(0, graph.nodes.length)).toThrow(RangeError);
    expect(() => graph.path(0.5, 1)).toThrow(RangeError);
    expect(() => buildWalkGraph(undefined, 0)).toThrow();
    expect(() => buildWalkGraph(undefined, 3, -1)).toThrow();
    expect(buildWalkGraph([{ id: 'empty', kind: 'dirt', width: 2, points: [] }]).nodes).toEqual([]);

    const islands = buildWalkGraph(
      [
        { id: 'a', kind: 'dirt', width: 2, points: [[0, 0], [0, 20]] },
        { id: 'b', kind: 'dirt', width: 2, points: [[500, 0], [500, 20]] },
      ],
    );
    expect(islands.path(0, 1)).toHaveLength(2);
    expect(() => islands.path(0, islands.nodes.length - 1)).toThrow('недостижим');
    expect(() => routeBetween(islands, { x: 0, z: 0 }, { x: 500, z: 20 })).toThrow(
      'недостижим',
    );

    const empty = buildWalkGraph([]);
    expect(empty.nodes).toEqual([]);
    expect(() => empty.nearest(0, 0)).toThrow();
  });

  it('plotEntrance учитывает футпринт каждого типа бизнеса и отвергает неизвестный участок', () => {
    const plot = PLOT_BY_ID.p12;
    const types: BusinessType[] = ['cafe', 'hotel', 'shop', 'bakery', 'bar'];
    for (const type of types) {
      expect(plotEntrance(plot.id, type)).toEqual(
        plotLocalToWorld(plot, 0, BUSINESS_FOOTPRINTS[type].depth / 2 + 1.8),
      );
    }
    expect(plotEntrance(plot.id)).toEqual(plotLocalToWorld(plot, 0, 5.5 + 1.8));
    expect(plotEntrance(plot.id, null)).toEqual(plotLocalToWorld(plot, 0, 5.5 + 1.8));
    expect(() => plotEntrance('unknown')).toThrow('Неизвестный участок');
  });

  it('pathLength считает длину ломаной и устойчив к пустым спискам', () => {
    expect(pathLength([])).toBe(0);
    expect(pathLength([{ x: 1, z: 2 }])).toBe(0);
    expect(
      pathLength([
        { x: 0, z: 0 },
        { x: 3, z: 4 },
        { x: 3, z: 10 },
      ]),
    ).toBeCloseTo(11, 10);
  });

  it('строит граф быстро', () => {
    const started = performance.now();
    const rebuilt = buildWalkGraph();
    const elapsed = performance.now() - started;
    expect(rebuilt.nodes).toHaveLength(graph.nodes.length);
    expect(elapsed).toBeLessThan(500);
  });
});
