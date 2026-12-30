import { CatmullRomCurve3, Vector3 } from 'three';
import { terrainHeightAt } from '../world/heightfield';

export interface FlyoverWaypoint {
  id: string;
  title: string;
  /** Абсолютная позиция камеры. */
  cam: [number, number, number];
  /** Точка, куда смотрит камера. */
  look: [number, number, number];
  /** Секунды от предыдущей точки до этой (у первой — замыкающий сегмент). */
  duration: number;
  /** Фаза суток 0..1 в этой точке; за цикл прибавляется ровно 1. */
  time: number;
  fov?: number;
}

export const FLYOVER_LOOP_SECONDS = 75;
export const FLYOVER_FOV = 55;

function above(x: number, z: number, height: number): [number, number, number] {
  return [x, terrainHeightAt(x, z) + height, z];
}

export const FLYOVER_WAYPOINTS: FlyoverWaypoint[] = [
  {
    id: 'workshop',
    title: 'Двор мастерской',
    cam: above(-40, -68, 7.5),
    look: above(-58, -84, 3.2),
    duration: 6,
    time: 0.02,
  },
  {
    id: 'square',
    title: 'Площадь и ратуша',
    cam: above(-12, -44, 8.5),
    look: above(0, -78, 2.8),
    duration: 8,
    time: 0.09,
  },
  {
    id: 'hotel-clinic',
    title: 'Отель и клиника',
    cam: above(-14, -20, 11),
    look: above(12, -37, 3.2),
    duration: 8,
    time: 0.17,
  },
  {
    id: 'cafe-market',
    title: 'Кафе и рынок',
    cam: above(33, 9, 8),
    look: above(46.5, -4.5, 2.8),
    duration: 8,
    time: 0.27,
  },
  {
    id: 'bridge',
    title: 'Мост через реку',
    cam: above(35, 18.5, 6),
    look: [58, 2.6, 15.5],
    duration: 7,
    time: 0.35,
  },
  {
    id: 'lake-sunset',
    title: 'Озеро на закате',
    cam: above(-28, 86, 9),
    look: [-80, 1.2, 88],
    duration: 9,
    time: 0.4,
  },
  {
    id: 'valley-panorama',
    title: 'Панорама долины',
    cam: above(-18, 70, 34),
    look: above(2, -52, 2),
    duration: 8,
    time: 0.46,
  },
  {
    id: 'square-night',
    title: 'Ночная площадь',
    cam: above(0, -44, 8.5),
    look: above(-3, -77, 3),
    duration: 7,
    time: 0.6,
  },
  {
    id: 'moon-valley',
    title: 'Лунная долина',
    cam: above(-22, 24, 24),
    look: above(8, -58, 4),
    duration: 7,
    time: 0.74,
  },
  {
    id: 'workshop-dawn',
    title: 'Рассвет над мастерской',
    cam: above(-38, -66, 10),
    look: above(-58, -84, 3.5),
    duration: 7,
    time: 0.93,
  },
];

interface FlyoverTables {
  count: number;
  timeX: number[];
  uY: number[];
  phaseY: number[];
  fovY: number[];
  camCurve: CatmullRomCurve3;
  lookCurve: CatmullRomCurve3;
}

function buildTables(): FlyoverTables {
  const points = FLYOVER_WAYPOINTS;
  const count = points.length;
  const starts: number[] = [0];
  for (let i = 1; i < count; i += 1) {
    starts.push(starts[i - 1] + points[i].duration);
  }
  const total = starts[count - 1] + points[0].duration;
  const camPoints = points.map((p) => new Vector3(...p.cam));
  const lookPoints = points.map((p) => new Vector3(...p.look));
  return {
    count,
    timeX: [...starts, total],
    uY: [...points.map((_, i) => i / count), 1],
    phaseY: [...points.map((p) => p.time), points[0].time + 1],
    fovY: [
      ...points.map((p) => p.fov ?? FLYOVER_FOV),
      points[0].fov ?? FLYOVER_FOV,
    ],
    camCurve: new CatmullRomCurve3(camPoints, true, 'centripetal'),
    lookCurve: new CatmullRomCurve3(lookPoints, true, 'centripetal'),
  };
}

const TABLES = buildTables();

/** Монотонный кубический Эрмит (Фрич—Карлсон): без выбросов и с непрерывной скоростью. */
function pchip(xs: number[], ys: number[], x: number): number {
  const n = xs.length;
  const h: number[] = [];
  const delta: number[] = [];
  for (let i = 0; i < n - 1; i += 1) {
    h.push(xs[i + 1] - xs[i]);
    delta.push((ys[i + 1] - ys[i]) / h[i]);
  }
  const m: number[] = new Array<number>(n).fill(0);
  const cyclicTangent = (
    hPrev: number,
    dPrev: number,
    hNext: number,
    dNext: number,
  ): number => {
    if (dPrev * dNext <= 0) return 0;
    const w1 = 2 * hNext + hPrev;
    const w2 = hNext + 2 * hPrev;
    return (w1 + w2) / (w1 / dPrev + w2 / dNext);
  };
  m[0] = cyclicTangent(h[n - 2], delta[n - 2], h[0], delta[0]);
  m[n - 1] = m[0];
  for (let i = 1; i < n - 1; i += 1) {
    if (delta[i - 1] * delta[i] <= 0) {
      m[i] = 0;
    } else {
      const w1 = 2 * h[i] + h[i - 1];
      const w2 = h[i] + 2 * h[i - 1];
      m[i] = (w1 + w2) / (w1 / delta[i - 1] + w2 / delta[i]);
    }
  }
  let i = 0;
  while (i < n - 2 && x > xs[i + 1]) i += 1;
  const t = Math.min(1, Math.max(0, (x - xs[i]) / h[i]));
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    (2 * t3 - 3 * t2 + 1) * ys[i] +
    (t3 - 2 * t2 + t) * h[i] * m[i] +
    (-2 * t3 + 3 * t2) * ys[i + 1] +
    (t3 - t2) * h[i] * m[i + 1]
  );
}

export interface FlyoverSample {
  position: Vector3;
  target: Vector3;
  fov: number;
  dayPhase: number;
  u: number;
  waypointIndex: number;
  waypointId: string;
  waypointTitle: string;
}

export function flyoverAt(elapsedSeconds: number): FlyoverSample {
  const loop =
    ((elapsedSeconds % FLYOVER_LOOP_SECONDS) + FLYOVER_LOOP_SECONDS) %
    FLYOVER_LOOP_SECONDS;
  const u = Math.min(
    1 - 1e-9,
    Math.max(0, pchip(TABLES.timeX, TABLES.uY, loop)),
  );
  const rawPhase = pchip(TABLES.timeX, TABLES.phaseY, loop);
  const dayPhase = ((rawPhase % 1) + 1) % 1;
  const fov = pchip(TABLES.timeX, TABLES.fovY, loop);
  let waypointIndex = 0;
  for (let i = 0; i < TABLES.count; i += 1) {
    if (loop >= TABLES.timeX[i]) waypointIndex = i;
  }
  const waypoint = FLYOVER_WAYPOINTS[waypointIndex];
  return {
    position: TABLES.camCurve.getPoint(u),
    target: TABLES.lookCurve.getPoint(u),
    fov,
    dayPhase,
    u,
    waypointIndex,
    waypointId: waypoint.id,
    waypointTitle: waypoint.title,
  };
}
