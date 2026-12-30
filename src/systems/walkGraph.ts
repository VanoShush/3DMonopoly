import { BUSINESS_FOOTPRINTS } from '../data/businesses';
import { PLOT_BY_ID, plotLocalToWorld } from '../data/plots';
import { ROADS, type RoadDef } from '../data/world';
import type { BusinessType } from '../data/types';

export interface WalkNode {
  x: number;
  z: number;
}

export interface WalkGraph {
  nodes: WalkNode[];
  nearest(x: number, z: number): number;
  path(fromNode: number, toNode: number): WalkNode[];
}

interface Edge {
  to: number;
  cost: number;
}

/** Максимальный зазор между компонентами дорог, который считаем пешеходным проходом. */
const MAX_BRIDGE_GAP = 40;

/** Два узла ближе этого расстояния считаются одной и той же точкой маршрута. */
const SAME_POINT_EPSILON = 0.05;

function sampleRoad(road: RoadDef, step: number): WalkNode[] {
  if (road.points.length === 0) return [];
  const points: WalkNode[] = [];
  for (let i = 0; i < road.points.length - 1; i += 1) {
    const [ax, az] = road.points[i];
    const [bx, bz] = road.points[i + 1];
    const length = Math.hypot(bx - ax, bz - az);
    const count = Math.max(1, Math.round(length / step));
    for (let k = 0; k < count; k += 1) {
      const t = k / count;
      points.push({ x: ax + (bx - ax) * t, z: az + (bz - az) * t });
    }
  }
  const last = road.points[road.points.length - 1];
  points.push({ x: last[0], z: last[1] });
  return points;
}

export function buildWalkGraph(
  roads: RoadDef[] = ROADS,
  step = 3.2,
  connectRadius = 4.5,
): WalkGraph {
  if (!(step > 0)) throw new Error('Шаг выборки дорог должен быть положительным');
  if (!(connectRadius >= 0)) {
    throw new Error('Радиус соединения дорог не может быть отрицательным');
  }

  const nodes: WalkNode[] = [];
  const adjacency: Edge[][] = [];
  const perRoad: number[][] = [];

  const addEdge = (a: number, b: number): void => {
    if (a === b) return;
    const cost = Math.hypot(nodes[a].x - nodes[b].x, nodes[a].z - nodes[b].z);
    if (!adjacency[a].some((edge) => edge.to === b)) adjacency[a].push({ to: b, cost });
    if (!adjacency[b].some((edge) => edge.to === a)) adjacency[b].push({ to: a, cost });
  };

  for (const road of roads) {
    const sampled = sampleRoad(road, step);
    const ids: number[] = [];
    for (const point of sampled) {
      const id = nodes.length;
      nodes.push(point);
      adjacency.push([]);
      ids.push(id);
    }
    for (let i = 0; i < ids.length - 1; i += 1) addEdge(ids[i], ids[i + 1]);
    perRoad.push(ids);
  }

  const radiusSq = connectRadius * connectRadius;
  for (let r1 = 0; r1 < perRoad.length; r1 += 1) {
    for (let r2 = r1 + 1; r2 < perRoad.length; r2 += 1) {
      for (const a of perRoad[r1]) {
        for (const b of perRoad[r2]) {
          const dx = nodes[a].x - nodes[b].x;
          const dz = nodes[a].z - nodes[b].z;
          if (dx * dx + dz * dz <= radiusSq) addEdge(a, b);
        }
      }
    }
  }

  // Дорожная сеть деревни распадается на две компоненты: восточную (главная
  // дорога и речная улица) и западную (западная улица с холмом). Между ними
  // лежит открытая площадь, по которой жители ходят напрямую. Сшиваем
  // компоненты кратчайшими пешеходными рёбрами в пределах разумного зазора
  // (сейчас это ~34 м через площадь), чтобы маршрут существовал от любой
  // доски до любого участка. Слишком далёкие «острова» не соединяем: ходить
  // по воде или через полкарты напрямую жители не должны.
  const component = new Array<number>(nodes.length).fill(-1);
  const labelComponents = (): number => {
    component.fill(-1);
    let total = 0;
    for (let start = 0; start < nodes.length; start += 1) {
      if (component[start] !== -1) continue;
      const stack = [start];
      component[start] = total;
      while (stack.length > 0) {
        const current = stack.pop() as number;
        for (const edge of adjacency[current]) {
          if (component[edge.to] === -1) {
            component[edge.to] = total;
            stack.push(edge.to);
          }
        }
      }
      total += 1;
    }
    return total;
  };

  const maxBridgeSq = MAX_BRIDGE_GAP * MAX_BRIDGE_GAP;
  let componentCount = labelComponents();
  while (componentCount > 1) {
    let bestA = -1;
    let bestB = -1;
    let bestDistanceSq = maxBridgeSq + 1;
    for (let a = 0; a < nodes.length; a += 1) {
      for (let b = a + 1; b < nodes.length; b += 1) {
        if (component[a] === component[b]) continue;
        const dx = nodes[a].x - nodes[b].x;
        const dz = nodes[a].z - nodes[b].z;
        const distanceSq = dx * dx + dz * dz;
        if (distanceSq <= maxBridgeSq && distanceSq < bestDistanceSq) {
          bestDistanceSq = distanceSq;
          bestA = a;
          bestB = b;
        }
      }
    }
    if (bestA === -1) break;
    addEdge(bestA, bestB);
    componentCount = labelComponents();
  }

  const nearest = (x: number, z: number): number => {
    if (nodes.length === 0) throw new Error('Граф дорог пуст');
    let best = 0;
    let bestDistanceSq = Number.POSITIVE_INFINITY;
    for (let i = 0; i < nodes.length; i += 1) {
      const dx = nodes[i].x - x;
      const dz = nodes[i].z - z;
      const distanceSq = dx * dx + dz * dz;
      if (distanceSq < bestDistanceSq) {
        bestDistanceSq = distanceSq;
        best = i;
      }
    }
    return best;
  };

  const cache = new Map<string, WalkNode[]>();
  const count = nodes.length;

  const path = (fromNode: number, toNode: number): WalkNode[] => {
    if (
      !Number.isInteger(fromNode) ||
      !Number.isInteger(toNode) ||
      fromNode < 0 ||
      toNode < 0 ||
      fromNode >= count ||
      toNode >= count
    ) {
      throw new RangeError(`Недопустимый узел графа: ${fromNode} → ${toNode}`);
    }
    if (fromNode === toNode) return [{ ...nodes[fromNode] }];
    const key = `${fromNode}:${toNode}`;
    const cached = cache.get(key);
    if (cached) return cached.map((node) => ({ ...node }));

    const dist = new Array<number>(count).fill(Number.POSITIVE_INFINITY);
    const prev = new Array<number>(count).fill(-1);
    const done = new Array<boolean>(count).fill(false);
    dist[fromNode] = 0;
    for (let iteration = 0; iteration < count; iteration += 1) {
      let current = -1;
      let best = Number.POSITIVE_INFINITY;
      for (let i = 0; i < count; i += 1) {
        if (!done[i] && dist[i] < best) {
          best = dist[i];
          current = i;
        }
      }
      if (current === -1 || current === toNode) break;
      done[current] = true;
      for (const edge of adjacency[current]) {
        const nextDistance = dist[current] + edge.cost;
        if (nextDistance < dist[edge.to]) {
          dist[edge.to] = nextDistance;
          prev[edge.to] = current;
        }
      }
    }
    if (prev[toNode] === -1) {
      throw new Error(`Узел ${toNode} недостижим из узла ${fromNode}`);
    }
    const result: WalkNode[] = [];
    let cursor = toNode;
    while (cursor !== -1) {
      result.push({ ...nodes[cursor] });
      if (cursor === fromNode) break;
      cursor = prev[cursor];
    }
    result.reverse();
    cache.set(key, result);
    return result.map((node) => ({ ...node }));
  };

  return { nodes, nearest, path };
}

export function routeBetween(graph: WalkGraph, from: WalkNode, to: WalkNode): WalkNode[] {
  const straight = Math.hypot(to.x - from.x, to.z - from.z);
  if (straight === 0) return [{ ...from }];
  if (straight <= SAME_POINT_EPSILON) return [{ ...from }, { ...to }];
  const fromNode = graph.nearest(from.x, from.z);
  const toNode = graph.nearest(to.x, to.z);
  const core = graph.path(fromNode, toNode);
  const result: WalkNode[] = [{ ...from }];
  for (const node of core) {
    const last = result[result.length - 1];
    if (Math.hypot(last.x - node.x, last.z - node.z) > SAME_POINT_EPSILON) {
      result.push({ ...node });
    }
  }
  const last = result[result.length - 1];
  if (Math.hypot(last.x - to.x, last.z - to.z) <= SAME_POINT_EPSILON) {
    // Последний узел почти совпал с целью — заменяем его точной целью,
    // чтобы маршрут заканчивался ровно в точке назначения.
    if (result.length >= 2) result[result.length - 1] = { ...to };
    else result.push({ ...to });
  } else {
    result.push({ ...to });
  }
  return result;
}

export function plotEntrance(plotId: string, type?: BusinessType | null): WalkNode {
  const plot = PLOT_BY_ID[plotId];
  if (!plot) throw new Error(`Неизвестный участок: ${plotId}`);
  const depth = type ? BUSINESS_FOOTPRINTS[type].depth : 11;
  return plotLocalToWorld(plot, 0, depth / 2 + 1.8);
}

export function pathLength(points: WalkNode[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i += 1) {
    total += Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z);
  }
  return total;
}
