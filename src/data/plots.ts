import { PLOT_PRICES } from './balance';
import type { District, PlotDef, PlotSize, Zone } from './types';
import { WORLD_BOUNDS } from './world';

export const PLOT_SIDES: Record<PlotSize, number> = {
  S: 16,
  M: 19,
  L: 23,
};

export const DISTRICT_LABELS: Record<District, string> = {
  center: 'Центр',
  river: 'Речная улица',
  hill: 'Холм',
  meadow: 'Луга',
};

interface PlotSeed {
  x: number;
  z: number;
  size: PlotSize;
  district: District;
  rotation: number;
  zone?: Zone;
}

// Ручная раскладка: четыре района вдоль изогнутых улиц.
// rotation — угол поворота участка в градусах, 0 = фасадом на юг (+Z).
// Размеры повторяют прежнюю сетку S,S,M,M,L,L — цены и баланс не меняются.
const SEEDS: PlotSeed[] = [
  // Центр: кольцо вокруг площади и южный въезд.
  { x: -38, z: -98, size: 'S', district: 'center', rotation: 15 },
  { x: 44, z: -110, size: 'S', district: 'center', rotation: -15 },
  { x: -42, z: -64, size: 'M', district: 'center', rotation: 80 },
  { x: 42, z: -68, size: 'M', district: 'center', rotation: -80 },
  { x: -40, z: -38, size: 'L', district: 'center', rotation: 165 },
  { x: 40, z: -40, size: 'L', district: 'center', rotation: -165 },
  { x: -34, z: -10, size: 'S', district: 'center', rotation: 95 },
  { x: 14, z: -12, size: 'S', district: 'center', rotation: -95 },

  // Речная улица: восточный берег, дома с видом на воду.
  { x: 100, z: -118, size: 'M', district: 'river', rotation: 82 },
  { x: 98, z: -86, size: 'M', district: 'river', rotation: 95 },
  { x: 98, z: -56, size: 'L', district: 'river', rotation: 88 },
  { x: 94, z: -26, size: 'L', district: 'river', rotation: 92 },
  { x: 88, z: 0, size: 'S', district: 'river', rotation: 84 },
  { x: 78, z: 30, size: 'S', district: 'river', rotation: 74 },
  { x: 66, z: 52, size: 'M', district: 'river', rotation: 62 },
  { x: 40, z: 64, size: 'M', district: 'river', rotation: 52 },

  // Холм: террасы западного склона.
  { x: -66, z: -102, size: 'L', district: 'hill', rotation: -10 },
  { x: -98, z: -94, size: 'L', district: 'hill', rotation: -25 },
  { x: -68, z: -70, size: 'S', district: 'hill', rotation: 20 },
  { x: -96, z: -58, size: 'S', district: 'hill', rotation: 25 },
  { x: -74, z: -38, size: 'M', district: 'hill', rotation: -10 },
  { x: -104, z: -26, size: 'M', district: 'hill', rotation: 30 },
  { x: -62, z: -14, size: 'L', district: 'hill', rotation: 8 },
  { x: -90, z: -2, size: 'L', district: 'hill', rotation: -15 },

  // Луга и северный въезд.
  { x: -34, z: 18, size: 'S', district: 'meadow', rotation: 15 },
  { x: 18, z: 24, size: 'S', district: 'meadow', rotation: -10 },
  { x: -56, z: 40, size: 'M', district: 'meadow', rotation: 25 },
  { x: -30, z: 52, size: 'M', district: 'meadow', rotation: 5 },
  { x: 22, z: -126, size: 'L', district: 'meadow', rotation: -5 },
  { x: -34, z: -128, size: 'L', district: 'meadow', rotation: 10 },

  // Расширение 3A: свободные карманы вдоль существующих улиц.
  { x: -5, z: -30, size: 'M', district: 'center', rotation: 0, zone: 'expansion' },
  { x: -20, z: -89, size: 'S', district: 'center', rotation: 0, zone: 'expansion' },
  { x: 98, z: 37, size: 'L', district: 'river', rotation: -15, zone: 'expansion' },
  { x: 62, z: -123, size: 'S', district: 'river', rotation: -15, zone: 'expansion' },
  { x: -86, z: -120, size: 'L', district: 'hill', rotation: -15, zone: 'expansion' },
  { x: -56, z: 8, size: 'M', district: 'hill', rotation: 0, zone: 'expansion' },
  { x: -106, z: -72, size: 'S', district: 'hill', rotation: 30, zone: 'expansion' },
  { x: 0, z: 8, size: 'L', district: 'meadow', rotation: -15, zone: 'expansion' },
  { x: -6, z: 30, size: 'M', district: 'meadow', rotation: -15, zone: 'expansion' },
  { x: 24, z: 8, size: 'S', district: 'meadow', rotation: -15, zone: 'expansion' },
];

export const PLOT_DEFS: PlotDef[] = SEEDS.map((seed, index) => {
  const side = PLOT_SIDES[seed.size];
  return {
    id: `p${index}`,
    index,
    x: seed.x,
    z: seed.z,
    size: seed.size,
    zone: seed.zone ?? 'core',
    district: seed.district,
    price: PLOT_PRICES[seed.size],
    width: side,
    depth: side,
    rotation: (seed.rotation * Math.PI) / 180,
  };
});

export const PLOT_BY_ID: Record<string, PlotDef> = Object.fromEntries(
  PLOT_DEFS.map((plot) => [plot.id, plot]),
);

export const VILLAGE_BOUNDS = WORLD_BOUNDS;

export const SQUARE = {
  x: 0,
  z: -60,
  width: 46,
  depth: 40,
};

export const TOWN_HALL_POSITION = { x: 0, z: -86 };
export const WORKSHOP_POSITION = { x: -58, z: -84 };
export const NPC_CAFE_POSITION = { x: 44, z: -4 };
export const NPC_HOTEL_POSITION = { x: 18, z: -30 };
export const CLINIC_POSITION = { x: 27, z: -56 };
export const SPAWN_POSITION = { x: 0, z: -46, yaw: Math.PI };

export function plotLocalToWorld(
  plot: PlotDef,
  localX: number,
  localZ: number,
): { x: number; z: number } {
  const cos = Math.cos(plot.rotation);
  const sin = Math.sin(plot.rotation);
  return {
    x: plot.x + localX * cos + localZ * sin,
    z: plot.z - localX * sin + localZ * cos,
  };
}

export function plotHalfExtents(plot: PlotDef): { x: number; z: number } {
  const cos = Math.abs(Math.cos(plot.rotation));
  const sin = Math.abs(Math.sin(plot.rotation));
  return {
    x: (plot.width / 2) * cos + (plot.depth / 2) * sin,
    z: (plot.width / 2) * sin + (plot.depth / 2) * cos,
  };
}

export function plotCorners(plot: PlotDef): Array<{ x: number; z: number }> {
  const hw = plot.width / 2;
  const hd = plot.depth / 2;
  return [
    plotLocalToWorld(plot, -hw, -hd),
    plotLocalToWorld(plot, hw, -hd),
    plotLocalToWorld(plot, hw, hd),
    plotLocalToWorld(plot, -hw, hd),
  ];
}

export function plotAabb(plot: PlotDef): {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
} {
  const half = plotHalfExtents(plot);
  return {
    minX: plot.x - half.x,
    maxX: plot.x + half.x,
    minZ: plot.z - half.z,
    maxZ: plot.z + half.z,
  };
}

export function nearestPlot(x: number, z: number, maxDistance = 14): PlotDef | null {
  let best: PlotDef | null = null;
  let bestDistance = maxDistance;
  for (const plot of PLOT_DEFS) {
    const distance = Math.hypot(plot.x - x, plot.z - z);
    if (distance < bestDistance) {
      best = plot;
      bestDistance = distance;
    }
  }
  return best;
}
