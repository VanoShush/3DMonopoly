import { PLOT_PRICES, PLOT_SIZE_METERS } from './balance';
import type { PlotDef, PlotSize, Zone } from './types';

const COLUMNS = [-75, -45, -15, 15, 45, 75];
const ROWS = [-55, -25, 5, 35, 65];
const SIZES_BY_COLUMN: PlotSize[] = ['S', 'S', 'M', 'M', 'L', 'L'];

export const PLOT_DEFS: PlotDef[] = ROWS.flatMap((z, rowIndex) =>
  COLUMNS.map((x, colIndex) => {
    const size = SIZES_BY_COLUMN[colIndex];
    const index = rowIndex * COLUMNS.length + colIndex;
    return {
      id: `p${index}`,
      index,
      x,
      z,
      size,
      zone: 'core' as Zone,
      price: PLOT_PRICES[size],
    };
  }),
);

export const PLOT_BY_ID: Record<string, PlotDef> = Object.fromEntries(
  PLOT_DEFS.map((plot) => [plot.id, plot]),
);

export const VILLAGE_BOUNDS = {
  minX: -105,
  maxX: 105,
  minZ: -125,
  maxZ: 85,
};

export const SQUARE = { x: 0, z: -90, size: 40 };
export const TOWN_HALL_POSITION = { x: 0, z: -108 };
export const WORKSHOP_POSITION = { x: -25, z: -90 };
export const NPC_CAFE_POSITION = { x: 25, z: -90 };
export const NPC_HOTEL_POSITION = { x: 0, z: -72 };
export const CLINIC_POSITION = { x: 25, z: -106 };
export const SPAWN_POSITION = { x: 0, z: -84, yaw: Math.PI };

export const PLOT_SIGN_OFFSET = PLOT_SIZE_METERS / 2 + 1;

export function plotCenter(plot: PlotDef): { x: number; z: number } {
  return { x: plot.x, z: plot.z };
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
