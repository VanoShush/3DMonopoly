/**
 * Генератор 2D-карты посадки деревни (вид сверху).
 *
 * Запуск: npx vite-node scripts/render-village-map.ts
 * Результат: docs/superpowers/specs/2026-12-29-village-plan.svg и
 *            docs/screenshots/18-village-plan.png
 *
 * Карта строится из тех же данных, что и 3D-мир: PLOT_DEFS, ROADS,
 * villageLayout (здания, фонари, тропинки, заборы, декор), NPCS/AMBIENT_NPCS.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';
import {
  PLOT_DEFS,
  SQUARE,
  plotCorners,
  plotLocalToWorld,
} from '../src/data/plots';
import {
  AMBIENT_NPCS,
} from '../src/data/ambientNpcs';
import { NPCS } from '../src/data/npcs';
import {
  BENCHES,
  BUILDINGS,
  BUILDING_LIST,
  CANOPIES,
  CART,
  CLOTHESLINES,
  FLOWER_BEDS,
  GARDEN_FENCES,
  LAMP_POSITIONS,
  NOTICE_BOARD,
  PADDOCK_CORNERS,
  PLOT_BACK_FENCE_OMIT,
  PATHS,
  PATH_PADS,
  POTTED_PLANTS,
  STALLS,
  WELL_POSITION,
  buildingChimneyWorld,
  buildingDoorWorld,
  buildingFootprint,
  localToWorld,
} from '../src/data/villageLayout';
import {
  BRIDGE,
  LAKE,
  RIVER,
  ROADS,
} from '../src/data/world';
import { terrainHeightAt } from '../src/game/world/heightfield';

const ROOT = path.resolve(import.meta.dirname, '..');
const SVG_OUT = path.join(ROOT, 'docs', 'superpowers', 'specs', '2026-12-29-village-plan.svg');
const PNG_OUT = path.join(ROOT, 'docs', 'screenshots', '18-village-plan.png');

const WIDTH = 1920;
const HEIGHT = 1520;
const MAP = { x: 24, y: 74, w: 1480, h: 1400 };
const VIEW = { minX: -108, maxX: 82, minZ: -116, maxZ: 64 };
const SCALE = Math.min(MAP.w / (VIEW.maxX - VIEW.minX), MAP.h / (VIEW.maxZ - VIEW.minZ));
const OFF_X = MAP.x + (MAP.w - (VIEW.maxX - VIEW.minX) * SCALE) / 2;
const OFF_Y = MAP.y + (MAP.h - (VIEW.maxZ - VIEW.minZ) * SCALE) / 2;

const px = (x: number): number => OFF_X + (x - VIEW.minX) * SCALE;
const py = (z: number): number => OFF_Y + (z - VIEW.minZ) * SCALE;
const f = (n: number): string => n.toFixed(1);

const ROAD_COLORS: Record<string, { surface: string; shoulder: string; dash?: string }> = {
  road: { surface: '#b7ad9f', shoulder: '#a39a8d' },
  lane: { surface: '#c4b6a1', shoulder: '#b3a48f' },
  dirt: { surface: '#c9aa7e', shoulder: '#b59467', dash: '#8f7049' },
};
const ROAD_NAMES: Record<string, string> = {
  main: 'Главная дорога',
  west: 'Западная улица',
  riverside: 'Речная улица',
  workshop: 'Подъезд к мастерской',
  'hill-loop': 'Холмовая петля',
  'hill-view': 'Тропа к обзорной',
  'hill-south': 'Южная тропа',
  draft: 'Черновая тропа',
};

const out: string[] = [];
const add = (line: string): void => { out.push(line); };

function polyline(points: Array<{ x: number; z: number }>): string {
  return points.map((p) => `${f(px(p.x))},${f(py(p.z))}`).join(' ');
}

function text(
  x: number,
  y: number,
  value: string,
  options: {
    size?: number;
    weight?: number;
    fill?: string;
    anchor?: string;
    halo?: string;
    haloWidth?: number;
    rotate?: number;
    opacity?: number;
    italic?: boolean;
  } = {},
): string {
  const attrs = [
    `x="${f(x)}"`,
    `y="${f(y)}"`,
    `font-size="${options.size ?? 12}"`,
    `font-weight="${options.weight ?? 500}"`,
    `fill="${options.fill ?? '#23331f'}"`,
    `text-anchor="${options.anchor ?? 'middle'}"`,
    options.halo ? `stroke="${options.halo}" stroke-width="${options.haloWidth ?? 3}" paint-order="stroke" stroke-linejoin="round"` : '',
    options.rotate ? `transform="rotate(${f(options.rotate)} ${f(x)} ${f(y)})"` : '',
    options.opacity !== undefined ? `opacity="${options.opacity}"` : '',
    options.italic ? 'font-style="italic"' : '',
  ].filter(Boolean).join(' ');
  const escaped = value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
  return `<text ${attrs}>${escaped}</text>`;
}

function catmull(points: Array<[number, number]>, samples = 16): Array<{ x: number; z: number }> {
  if (points.length < 2) return points.map(([x, z]) => ({ x, z }));
  const result: Array<{ x: number; z: number }> = [];
  const get = (i: number): [number, number] => {
    if (i < 0) return [2 * points[0][0] - points[1][0], 2 * points[0][1] - points[1][1]];
    if (i >= points.length) {
      const n = points.length;
      return [2 * points[n - 1][0] - points[n - 2][0], 2 * points[n - 1][1] - points[n - 2][1]];
    }
    return points[i];
  };
  for (let i = 0; i < points.length - 1; i += 1) {
    const p0 = get(i - 1);
    const p1 = get(i);
    const p2 = get(i + 1);
    const p3 = get(i + 2);
    for (let j = 0; j < samples; j += 1) {
      const t = j / samples;
      const t2 = t * t;
      const t3 = t2 * t;
      const x = 0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
      const z = 0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
      result.push({ x, z });
    }
  }
  const last = points[points.length - 1];
  result.push({ x: last[0], z: last[1] });
  return result;
}

function drawContours(): void {
  const levels = [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20];
  const step = 4;
  add('<g opacity="0.34" fill="none" stroke="#4e6b41" stroke-width="0.8">');
  for (const level of levels) {
    const segments: string[] = [];
    for (let z = VIEW.minZ; z < VIEW.maxZ; z += step) {
      for (let x = VIEW.minX; x < VIEW.maxX; x += step) {
        const h00 = terrainHeightAt(x, z);
        const h10 = terrainHeightAt(x + step, z);
        const h11 = terrainHeightAt(x + step, z + step);
        const h01 = terrainHeightAt(x, z + step);
        const pts: Array<{ x: number; z: number }> = [];
        const edge = (
          ax: number, az: number, ah: number,
          bx: number, bz: number, bh: number,
        ): void => {
          if ((ah < level && bh >= level) || (bh < level && ah >= level)) {
            const t = (level - ah) / (bh - ah);
            pts.push({ x: ax + (bx - ax) * t, z: az + (bz - az) * t });
          }
        };
        edge(x, z, h00, x + step, z, h10);
        edge(x + step, z, h10, x + step, z + step, h11);
        edge(x, z + step, h01, x + step, z + step, h11);
        edge(x, z, h00, x, z + step, h01);
        if (pts.length === 2) {
          segments.push(`M${f(px(pts[0].x))} ${f(py(pts[0].z))}L${f(px(pts[1].x))} ${f(py(pts[1].z))}`);
        } else if (pts.length === 4) {
          segments.push(`M${f(px(pts[0].x))} ${f(py(pts[0].z))}L${f(px(pts[1].x))} ${f(py(pts[1].z))}`);
          segments.push(`M${f(px(pts[2].x))} ${f(py(pts[2].z))}L${f(px(pts[3].x))} ${f(py(pts[3].z))}`);
        }
      }
    }
    if (segments.length) add(`<path d="${segments.join('')}"/>`);
  }
  add('</g>');
}

function drawWater(): void {
  add('<g clip-path="url(#map-clip)">');
  add(`<polyline points="${polyline(RIVER.points)}" fill="none" stroke="#8fb7c9" stroke-opacity="0.55" stroke-width="${RIVER.waterWidth * SCALE}" stroke-linejoin="round" stroke-linecap="round"/>`);
  add(`<polyline points="${polyline(RIVER.points)}" fill="none" stroke="#5f9bb8" stroke-opacity="0.72" stroke-width="${RIVER.width * SCALE}" stroke-linejoin="round" stroke-linecap="round"/>`);
  const lx = px(LAKE.x);
  const ly = py(LAKE.z);
  add(`<ellipse cx="${f(lx)}" cy="${f(ly)}" rx="${f(LAKE.rx * SCALE)}" ry="${f(LAKE.rz * SCALE)}" fill="#5f9bb8" fill-opacity="0.7"/>`);
  add('</g>');
}

function drawPlotBackFence(plot: (typeof PLOT_DEFS)[number]): void {
  if (PLOT_BACK_FENCE_OMIT.has(plot.id)) return;
  const backZ = -plot.depth / 2 + 0.7;
  const span = plot.width - 2.4;
  const a = plotLocalToWorld(plot, -span / 2, backZ);
  const b = plotLocalToWorld(plot, span / 2, backZ);
  add(`<line x1="${f(px(a.x))}" y1="${f(py(a.z))}" x2="${f(px(b.x))}" y2="${f(py(b.z))}" stroke="#7b5233" stroke-width="3" stroke-linecap="round"/>`);
  for (let i = 0; i <= 4; i += 1) {
    const t = i / 4;
    const p = plotLocalToWorld(plot, -span / 2 + span * t, backZ);
    add(`<circle cx="${f(px(p.x))}" cy="${f(py(p.z))}" r="1.9" fill="#5f3d24"/>`);
  }
}

function drawPlots(): void {
  add('<g id="plots" clip-path="url(#map-clip)">');
  for (const plot of PLOT_DEFS) {
    const corners = plotCorners(plot).map((p) => ({ x: px(p.x), z: py(p.z) }));
    const center = plotLocalToWorld(plot, 0, 0);
    const front = plotLocalToWorld(plot, 0, plot.depth / 2 + 2.4);
    const frontLeft = plotLocalToWorld(plot, -plot.width * 0.28, plot.depth / 2 + 0.15);
    const frontRight = plotLocalToWorld(plot, plot.width * 0.28, plot.depth / 2 + 0.15);
    const central = plot.district === 'center';
    add(`<polygon points="${corners.map((p) => `${f(p.x)},${f(p.z)}`).join(' ')}" fill="${central ? '#f0e8c6' : '#d7e7b6'}" fill-opacity="${central ? 0.8 : 0.62}" stroke="#38522d" stroke-width="1.8"/>`);
    add(`<line x1="${f(px(frontLeft.x))}" y1="${f(py(frontLeft.z))}" x2="${f(px(frontRight.x))}" y2="${f(py(frontRight.z))}" stroke="#2f7d55" stroke-width="4" stroke-linecap="round"/>`);
    add(`<line x1="${f(px(center.x))}" y1="${f(py(center.z))}" x2="${f(px(front.x))}" y2="${f(py(front.z))}" stroke="#2f7d55" stroke-width="1.7" stroke-dasharray="3 3"/>`);
    add(`<circle cx="${f(px(front.x))}" cy="${f(py(front.z))}" r="2.7" fill="#2f7d55"/>`);
    drawPlotBackFence(plot);
    add(`<circle cx="${f(px(center.x))}" cy="${f(py(center.z))}" r="17" fill="${central ? '#f6efd9' : '#edf4df'}" fill-opacity="0.8"/>`);
    add(text(px(center.x), py(center.z) - 1, `${plot.index + 1}`, {
      size: 15.5, weight: 800, fill: '#253a20',
    }));
    add(text(px(center.x), py(center.z) + 12, `${plot.size} · ${Math.round((plot.rotation * 180) / Math.PI)}°`, {
      size: 9.5, weight: 600, fill: '#39512f',
    }));
  }
  add('</g>');
}

function drawRoads(): void {
  add('<g id="roads" clip-path="url(#map-clip)">');
  for (const road of ROADS) {
    const pts = road.points.map(([x, z]) => ({ x, z }));
    const colors = ROAD_COLORS[road.kind];
    const shoulder = road.kind === 'dirt' ? 0 : 1.6;
    if (shoulder > 0) {
      add(`<polyline points="${polyline(pts)}" fill="none" stroke="${colors.shoulder}" stroke-width="${(road.width + shoulder) * SCALE}" stroke-linecap="round" stroke-linejoin="round"/>`);
    }
    add(`<polyline points="${polyline(pts)}" fill="none" stroke="${colors.surface}" stroke-width="${road.width * SCALE}" stroke-linecap="round" stroke-linejoin="round"/>`);
    if (colors.dash) {
      add(`<polyline points="${polyline(pts)}" fill="none" stroke="${colors.dash}" stroke-opacity="0.65" stroke-width="${Math.max(1.2, 0.16 * SCALE)}" stroke-dasharray="5 9" stroke-linecap="round" stroke-linejoin="round"/>`);
    }
  }
  add('</g>');
  // Подписи дорог.
  const labels: Array<[string, number, number, number]> = [
    ['Главная дорога', 14.4, -99, 66],
    ['Главная дорога', 20.4, -42, 76],
    ['Западная улица', -25.8, -33, 82],
    ['К мастерской', -35, -75.6, -18],
    ['Холмовая петля', -56, -110.5, -68],
  ];
  for (const [label, x, z, rot] of labels) {
    add(text(px(x), py(z), label, { size: 11.5, weight: 700, fill: '#5c4a35', halo: '#ede3cc', haloWidth: 4, rotate: rot }));
  }
}

function drawBridge(): void {
  add(`<g clip-path="url(#map-clip)">`);
  add(`<rect x="${f(px(BRIDGE.x - BRIDGE.width / 2))}" y="${f(py(BRIDGE.z - BRIDGE.depth / 2))}" width="${f(BRIDGE.width * SCALE)}" height="${f(BRIDGE.depth * SCALE)}" rx="3" fill="#b98e5f" stroke="#6d4c2f" stroke-width="3"/>`);
  for (let i = 1; i < 10; i += 1) {
    const x = px(BRIDGE.x - BRIDGE.width / 2 + (BRIDGE.width * i) / 10);
    add(`<line x1="${f(x)}" y1="${f(py(BRIDGE.z - BRIDGE.depth / 2))}" x2="${f(x)}" y2="${f(py(BRIDGE.z + BRIDGE.depth / 2))}" stroke="#8e693f" stroke-width="1.3"/>`);
  }
  add(`<rect x="${f(px(BRIDGE.x - BRIDGE.width / 2))}" y="${f(py(BRIDGE.z - BRIDGE.depth / 2))}" width="${f(BRIDGE.width * SCALE)}" height="${f(BRIDGE.depth * SCALE)}" rx="3" fill="none" stroke="#6d4c2f" stroke-width="3.2"/>`);
  add(`<rect x="${f(px(BRIDGE.x - BRIDGE.width / 2))}" y="${f(py(BRIDGE.z - BRIDGE.depth / 2 + 0.35))}" width="${f(BRIDGE.width * SCALE)}" height="${f(0.35 * SCALE)}" fill="#6d4c2f"/>`);
  add(`<rect x="${f(px(BRIDGE.x - BRIDGE.width / 2))}" y="${f(py(BRIDGE.z + BRIDGE.depth / 2 - 0.7))}" width="${f(BRIDGE.width * SCALE)}" height="${f(0.35 * SCALE)}" fill="#6d4c2f"/>`);
  add(`</g>`);
  add(text(px(BRIDGE.x), py(BRIDGE.z + 0.6), 'МОСТ', { size: 12, weight: 800, fill: '#4d3520', halo: '#d8bd97', haloWidth: 3 }));
}

function drawSquare(): void {
  add(`<rect x="${f(px(SQUARE.x - SQUARE.width / 2 - 1.2))}" y="${f(py(SQUARE.z - SQUARE.depth / 2 - 1.2))}" width="${f((SQUARE.width + 2.4) * SCALE)}" height="${f((SQUARE.depth + 2.4) * SCALE)}" rx="${f(7 * SCALE)}" fill="#a89c86" stroke="#6f6657" stroke-width="2.5"/>`);
  add(`<rect x="${f(px(SQUARE.x - SQUARE.width / 2))}" y="${f(py(SQUARE.z - SQUARE.depth / 2))}" width="${f(SQUARE.width * SCALE)}" height="${f(SQUARE.depth * SCALE)}" rx="${f(6 * SCALE)}" fill="url(#cobble)" stroke="#867862" stroke-width="2"/>`);
  add(`<rect x="${f(px(SQUARE.x - SQUARE.width / 2 + 6))}" y="${f(py(SQUARE.z - SQUARE.depth / 2 + 5.5))}" width="${f((SQUARE.width - 12) * SCALE)}" height="${f((SQUARE.depth - 11) * SCALE)}" rx="${f(7 * SCALE)}" fill="none" stroke="#b8ab92" stroke-width="2" stroke-dasharray="6 6"/>`);
  add(text(px(SQUARE.x), py(SQUARE.z + 1.8), 'ПЛОЩАДЬ', { size: 23, weight: 800, fill: '#6a5a44', opacity: 0.5 }));
  add(text(px(SQUARE.x), py(SQUARE.z + 4.4), `${SQUARE.width} × ${SQUARE.depth} м`, { size: 11.5, weight: 600, fill: '#6a5a44', opacity: 0.62 }));
}

function drawPaths(): void {
  add('<g id="paths" clip-path="url(#map-clip)">');
  for (const p of PATH_PADS) {
    add(`<circle cx="${f(px(p.x))}" cy="${f(py(p.z))}" r="${f(p.radius * SCALE)}" fill="${p.kind === 'stone' ? '#d8cdb6' : '#cdbb98'}" stroke="#9d917c" stroke-width="1.8"/>`);
  }
  for (const pathDef of PATHS) {
    const pts = catmull(pathDef.points);
    add(`<polyline points="${polyline(pts)}" fill="none" stroke="${pathDef.kind === 'stone' ? '#d8cdb6' : '#cdbb98'}" stroke-width="${pathDef.width * SCALE}" stroke-linecap="round" stroke-linejoin="round"/>`);
    add(`<polyline points="${polyline(pts)}" fill="none" stroke="#8f836e" stroke-opacity="0.7" stroke-width="1.5" stroke-dasharray="4 6" stroke-linecap="round" stroke-linejoin="round"/>`);
  }
  add('</g>');
}

function drawFences(): void {
  add('<g id="fences">');
  const drawRun = (corners: Array<{ x: number; z: number }>, dashed = false, width = 4): void => {
    add(`<polyline points="${polyline(corners)}" fill="none" stroke="#6f4829" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="${dashed ? '8 5' : 'none'}"/>`);
    for (const corner of corners) {
      add(`<circle cx="${f(px(corner.x))}" cy="${f(py(corner.z))}" r="${width * 0.7}" fill="#4d3019"/>`);
    }
  };
  for (const fence of GARDEN_FENCES) drawRun(fence.corners, false, 4.2);
  drawRun([...PADDOCK_CORNERS, PADDOCK_CORNERS[0]], true, 3.4);
  add(text(px(-92), py(48), 'ЗАГОН', { size: 11.5, weight: 700, fill: '#5e3d22', halo: '#d5e4b4', haloWidth: 3 }));
  add('</g>');
}

function drawBuildings(): void {
  add('<g id="buildings">');
  for (const def of BUILDING_LIST) {
    const corners = [
      [-def.width / 2, -def.depth / 2],
      [def.width / 2, -def.depth / 2],
      [def.width / 2, def.depth / 2],
      [-def.width / 2, def.depth / 2],
    ].map(([lx, lz]) => localToWorld(def, lx, lz));
    const polygon = corners.map((p) => `${f(px(p.x))},${f(py(p.z))}`).join(' ');
    add(`<polygon points="${polygon}" fill="${def.tone}" stroke="#3b2c1d" stroke-width="3.2" stroke-linejoin="round"/>`);
    // Конёк крыши вдоль локальной оси X.
    const ridgeA = localToWorld(def, -def.width / 2 + 0.8, 0);
    const ridgeB = localToWorld(def, def.width / 2 - 0.8, 0);
    add(`<line x1="${f(px(ridgeA.x))}" y1="${f(py(ridgeA.z))}" x2="${f(px(ridgeB.x))}" y2="${f(py(ridgeB.z))}" stroke="#3b2c1d" stroke-opacity="0.35" stroke-width="2"/>`);
    // Линия фасада и стрелка входа.
    const fw = def.width / 2 - 0.15;
    const fl = localToWorld(def, -fw, def.depth / 2);
    const fr = localToWorld(def, fw, def.depth / 2);
    add(`<line x1="${f(px(fl.x))}" y1="${f(py(fl.z))}" x2="${f(px(fr.x))}" y2="${f(py(fr.z))}" stroke="#1c7a4c" stroke-width="6" stroke-linecap="round"/>`);
    const door = buildingDoorWorld(def);
    const outDir = localToWorld(def, def.door.x, def.door.z + 2.6);
    const arrowBack = localToWorld(def, def.door.x, def.door.z - 0.5);
    const nx = px(outDir.x) - px(door.x);
    const nz = py(outDir.z) - py(door.z);
    const len = Math.hypot(nx, nz) || 1;
    const ux = nx / len;
    const uz = nz / len;
    const tipX = px(door.x) + ux * (len + 1.2 * SCALE);
    const tipY = py(door.z) + uz * (len + 1.2 * SCALE);
    const baseX = px(door.x) + ux * 0.2 * SCALE;
    const baseY = py(door.z) + uz * 0.2 * SCALE;
    add(`<line x1="${f(baseX)}" y1="${f(baseY)}" x2="${f(tipX)}" y2="${f(tipY)}" stroke="#ffd34d" stroke-width="5" stroke-linecap="round"/>`);
    add(`<circle cx="${f(px(arrowBack.x))}" cy="${f(py(arrowBack.z))}" r="4.5" fill="#ffd34d" stroke="#3b2c1d" stroke-width="1.6"/>`);
    add(`<path d="M${f(tipX)} ${f(tipY)} l${f(-ux * 12 - uz * 7)} ${f(-uz * 12 + ux * 7)} l${f(ux * 12 + uz * 12)} ${f(uz * 12 - ux * 12)} l${f(-uz * 7)} ${f(ux * 7)} z" fill="#ffd34d" stroke="#3b2c1d" stroke-width="1.4"/>`);
    // Труба.
    const chim = buildingChimneyWorld(def);
    add(`<rect x="${f(px(chim.x) - 4.5)}" y="${f(py(chim.z) - 4.5)}" width="9" height="9" fill="#6c5b4b" stroke="#2e241b" stroke-width="1.5" transform="rotate(45 ${f(px(chim.x))} ${f(py(chim.z))})"/>`);
    // Дверь.
    add(`<circle cx="${f(px(door.x))}" cy="${f(py(door.z))}" r="5.5" fill="#3b2c1d" stroke="#ffd34d" stroke-width="2"/>`);
  }
  // Подписи зданий.
  const labels: Array<[string, string, number, number]> = [
    [BUILDINGS['town-hall'].id, 'РАТУША', -3.0, -7.0],
    [BUILDINGS.workshop.id, 'МАСТЕРСКАЯ', 0.5, -7.0],
    [BUILDINGS['npc-cafe'].id, 'КАФЕ «КЛЮЧ»', 6.4, 4.0],
    [BUILDINGS['npc-hotel'].id, 'ОТЕЛЬ «ТИХИЙ»', -0.6, 7.3],
    [BUILDINGS.clinic.id, 'КЛИНИКА', 8.2, 0.0],
  ];
  add('<g id="building-labels">');
  for (const [id, label, dx, dz] of labels) {
    const def = BUILDINGS[id as keyof typeof BUILDINGS];
    const lx = px(def.x + dx);
    const ly = py(def.z + dz);
    const width = label.length * 9.2 + 20;
    add(`<rect x="${f(lx - width / 2)}" y="${f(ly - 14)}" width="${f(width)}" height="23" rx="8" fill="#203c31" stroke="#f0d79a" stroke-width="1.6" opacity="0.96"/>`);
    add(text(lx, ly + 2.3, label, { size: 12.5, weight: 800, fill: '#f8e8c2' }));
  }
  add('</g>');
  add('</g>');
}

function drawProps(): void {
  add('<g id="props">');
  // Клумбы.
  for (const bed of FLOWER_BEDS) {
    add(`<circle cx="${f(px(bed.x))}" cy="${f(py(bed.z))}" r="${f(1.25 * SCALE)}" fill="#e7a3a8" fill-opacity="0.72" stroke="#a65462" stroke-width="2"/>`);
    add(`<circle cx="${f(px(bed.x) - 4)}" cy="${f(py(bed.z) - 3)}" r="2.6" fill="#ffd86b"/><circle cx="${f(px(bed.x) + 4)}" cy="${f(py(bed.z) + 2)}" r="2.2" fill="#e2645a"/><circle cx="${f(px(bed.x) - 1)}" cy="${f(py(bed.z) + 5)}" r="2" fill="#fff1cb"/>`);
  }
  // Бельевые верёвки.
  for (const line of CLOTHESLINES) {
    const a = { x: line.x - Math.cos(line.rotation) * line.length / 2, z: line.z + Math.sin(line.rotation) * line.length / 2 };
    const b = { x: line.x + Math.cos(line.rotation) * line.length / 2, z: line.z - Math.sin(line.rotation) * line.length / 2 };
    add(`<line x1="${f(px(a.x))}" y1="${f(py(a.z))}" x2="${f(px(b.x))}" y2="${f(py(b.z))}" stroke="#694b37" stroke-width="2.4" stroke-dasharray="5 4"/>`);
    for (const p of [a, b]) add(`<circle cx="${f(px(p.x))}" cy="${f(py(p.z))}" r="3.2" fill="#4e3525"/>`);
  }
  // Колодец (отмостка нарисована в paths).
  const wp = WELL_POSITION;
  add(`<circle cx="${f(px(wp.x))}" cy="${f(py(wp.z))}" r="${f(1.85 * SCALE)}" fill="#7f96a3" stroke="#3f5260" stroke-width="3.5"/>`);
  add(`<circle cx="${f(px(wp.x))}" cy="${f(py(wp.z))}" r="${f(1.35 * SCALE)}" fill="#426c85" stroke="#d8cdb6" stroke-width="2.5"/>`);
  add(`<line x1="${f(px(wp.x) - 1.6 * SCALE)}" y1="${f(py(wp.z))}" x2="${f(px(wp.x) + 1.6 * SCALE)}" y2="${f(py(wp.z))}" stroke="#6b4a2f" stroke-width="4" stroke-linecap="round"/>`);
  add(text(px(wp.x), py(wp.z) - 2.9 * SCALE, 'КОЛОДЕЦ', { size: 11.5, weight: 800, fill: '#3c5060', halo: '#e7dfca', haloWidth: 4 }));
  // Доска объявлений.
  const nb = NOTICE_BOARD;
  add(`<g transform="rotate(${f((-nb.rotation * 180) / Math.PI)} ${f(px(nb.x))} ${f(py(nb.z))})"><rect x="${f(px(nb.x) - 1.7 * SCALE)}" y="${f(py(nb.z) - 0.35 * SCALE)}" width="${f(3.4 * SCALE)}" height="${f(0.7 * SCALE)}" rx="3" fill="#8c5f36" stroke="#4a311b" stroke-width="2"/></g>`);
  add(text(px(nb.x), py(nb.z) - 1.3 * SCALE, 'Доска объявлений', { size: 10.5, weight: 700, fill: '#5d3d21', halo: '#eee5d0', haloWidth: 3.5 }));
  // Скамейки.
  for (const bench of BENCHES) {
    const horizontal = Math.abs(Math.sin(bench.rotation)) < 0.5;
    const w = (horizontal ? 2.5 : 0.8) * SCALE;
    const h = (horizontal ? 0.8 : 2.5) * SCALE;
    add(`<rect x="${f(px(bench.x) - w / 2)}" y="${f(py(bench.z) - h / 2)}" width="${f(w)}" height="${f(h)}" rx="4" fill="#9b6c3f" stroke="#4f321c" stroke-width="2"/>`);
    add(`<line x1="${f(px(bench.x) - w / 2 + 3)}" y1="${f(py(bench.z) - h / 2 + (horizontal ? 4 : 3))}" x2="${f(px(bench.x) + w / 2 - 3)}" y2="${f(py(bench.z) - h / 2 + (horizontal ? 4 : 3))}" stroke="#e0b77d" stroke-width="2"/>`);
  }
  // Навесы.
  for (const canopy of CANOPIES) {
    const x = px(canopy.x) - 1.3 * SCALE;
    const y = py(canopy.z) - 0.85 * SCALE;
    const w = 2.6 * SCALE;
    const h = 1.7 * SCALE;
    add(`<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" rx="4" fill="#f1e3bf" stroke="#6b4a2f" stroke-width="2.5"/>`);
    const stripe = w / 4;
    for (let i = 0; i < 4; i += 1) {
      add(`<rect x="${f(x + i * stripe)}" y="${f(y + 2)}" width="${f(stripe - 1)}" height="${f(h * 0.32)}" fill="${i % 2 === 0 ? `#${canopy.colorA.toString(16).padStart(6, '0')}` : `#${canopy.colorB.toString(16).padStart(6, '0')}`}"/>`);
    }
    add(`<rect x="${f(x + w * 0.22)}" y="${f(y + h * 0.52)}" width="${f(w * 0.56)}" height="${f(h * 0.32)}" rx="2" fill="#b98554" stroke="#6b4a2f" stroke-width="1.4"/>`);
    add(text(px(canopy.x), py(canopy.z) - 1.4 * SCALE, 'навес', { size: 10, weight: 700, fill: '#6b4a2f', halo: '#efe7d4', haloWidth: 3 }));
  }
  // Прилавки.
  for (const stall of STALLS) {
    const dx = Math.cos(stall.rotation) * 0.85 * SCALE;
    const dy = -Math.sin(stall.rotation) * 0.85 * SCALE;
    const cx = px(stall.x);
    const cy = py(stall.z);
    add(`<g transform="rotate(${f((-stall.rotation * 180) / Math.PI)} ${f(cx)} ${f(cy)})">`);
    add(`<rect x="${f(cx - Math.hypot(dx, dy))}" y="${f(cy - 0.52 * SCALE)}" width="${f(Math.hypot(dx, dy) * 2)}" height="${f(1.04 * SCALE)}" rx="4" fill="#e7b66d" stroke="#7a4f27" stroke-width="2.2"/>`);
    add(`<rect x="${f(cx - Math.hypot(dx, dy) + 4)}" y="${f(cy - 0.52 * SCALE + 4)}" width="${f(Math.hypot(dx, dy) * 2 - 8)}" height="${f(1.04 * SCALE - 8)}" rx="2" fill="#f5dc9f" stroke="#7a4f27" stroke-width="1"/>`);
    add(`</g>`);
    for (let i = 0; i < 4; i += 1) {
      const along = -0.55 + i * 0.36;
      const ox = Math.cos(stall.rotation) * along + Math.sin(stall.rotation) * 0.12;
      const oz = -Math.sin(stall.rotation) * along + Math.cos(stall.rotation) * 0.12;
      const colors = ['#e8923d', '#ef7c4f', '#73a84b', '#d7c25f'];
      add(`<circle cx="${f(px(stall.x + ox))}" cy="${f(py(stall.z + oz))}" r="3.2" fill="${colors[i]}"/>`);
    }
  }
  // Телега.
  add(`<g transform="rotate(${f((-CART.rotation * 180) / Math.PI)} ${f(px(CART.x))} ${f(py(CART.z))})"><rect x="${f(px(CART.x) - 1.15 * SCALE)}" y="${f(py(CART.z) - 0.62 * SCALE)}" width="${f(2.3 * SCALE)}" height="${f(1.24 * SCALE)}" rx="4" fill="#9f7449" stroke="#54371f" stroke-width="2.5"/><circle cx="${f(px(CART.x) - 0.7 * SCALE)}" cy="${f(py(CART.z) + 0.62 * SCALE)}" r="${f(0.34 * SCALE)}" fill="#5a3d26"/><circle cx="${f(px(CART.x) + 0.7 * SCALE)}" cy="${f(py(CART.z) + 0.62 * SCALE)}" r="${f(0.34 * SCALE)}" fill="#5a3d26"/></g>`);
  add(text(px(CART.x), py(CART.z) + 1.45 * SCALE, 'телега', { size: 10, weight: 700, fill: '#5f4228', halo: '#efe7d4', haloWidth: 3 }));
  // Горшки у ратуши.
  for (const pot of POTTED_PLANTS) {
    add(`<circle cx="${f(px(pot.x))}" cy="${f(py(pot.z))}" r="${f(0.36 * SCALE)}" fill="#bf7a4b" stroke="#6f4326" stroke-width="1.6"/><circle cx="${f(px(pot.x))}" cy="${f(py(pot.z))}" r="${f(0.24 * SCALE)}" fill="#5e9c52"/>`);
  }
  add('</g>');
}

function drawLamps(): void {
  add('<g id="lamps">');
  for (const [x, z] of LAMP_POSITIONS) {
    const cx = px(x);
    const cy = py(z);
    add(`<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(0.95 * SCALE)}" fill="#ffd75e" opacity="0.22"/>`);
    add(`<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(0.42 * SCALE)}" fill="#ffd34d" stroke="#6f5416" stroke-width="2.2"/>`);
    add(`<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(0.17 * SCALE)}" fill="#fff6c9"/>`);
  }
  add('</g>');
}

function drawNpcs(): void {
  add('<g id="npcs">');
  for (const npc of NPCS) {
    const cx = px(npc.x);
    const cy = py(npc.z);
    add(`<circle cx="${f(cx)}" cy="${f(cy)}" r="9" fill="#e2694f" stroke="#fff7e8" stroke-width="2.6"/>`);
    add(`<line x1="${f(cx)}" y1="${f(cy)}" x2="${f(cx + Math.sin(npc.yaw) * 17)}" y2="${f(cy + Math.cos(npc.yaw) * 17)}" stroke="#8e2f1f" stroke-width="2.2" stroke-linecap="round"/>`);
    add(text(cx, cy + 20, npc.name, { size: 11, weight: 800, fill: '#7e2c1c', halo: '#f6eedf', haloWidth: 4 }));
  }
  for (const npc of AMBIENT_NPCS) {
    if (npc.x < VIEW.minX || npc.x > VIEW.maxX || npc.z < VIEW.minZ || npc.z > VIEW.maxZ) continue;
    const cx = px(npc.x);
    const cy = py(npc.z);
    add(`<circle cx="${f(cx)}" cy="${f(cy)}" r="7.5" fill="#8a6bd6" stroke="#f7f1ff" stroke-width="2.4"/>`);
    add(`<line x1="${f(cx)}" y1="${f(cy)}" x2="${f(cx + Math.sin(npc.yaw) * 14)}" y2="${f(cy + Math.cos(npc.yaw) * 14)}" stroke="#4b3294" stroke-width="2" stroke-linecap="round"/>`);
    add(text(cx, cy + 19, npc.name, { size: 10.5, weight: 700, fill: '#4a338f', halo: '#f4f0ff', haloWidth: 4 }));
  }
  add('</g>');
}

function drawLegend(): void {
  const x = 1532;
  const y = 74;
  const w = 364;
  add(`<rect x="${x}" y="${y}" width="${w}" height="1400" rx="22" fill="#1f352c" stroke="#4e6f5e" stroke-width="2"/>`);
  let cy = y + 42;
  add(text(x + 24, cy, 'ПОСАДКА ДЕРЕВНИ', { size: 21, weight: 800, fill: '#f4e6c6', anchor: 'start' }));
  cy += 24;
  add(text(x + 24, cy, 'Вид сверху · 1 клетка = 10 м', { size: 12.5, weight: 500, fill: '#a9c4b4', anchor: 'start' }));
  cy += 34;
  add(`<line x1="${x + 24}" y1="${cy}" x2="${x + w - 24}" y2="${cy}" stroke="#4e6f5e" stroke-width="1.5"/>`);
  cy += 28;
  add(text(x + 24, cy, 'ЗДАНИЯ И ФАСАДЫ', { size: 12, weight: 800, fill: '#e7c98b', anchor: 'start' }));
  cy += 12;

  const buildingRows: Array<[string, string, string]> = [
    ['Ратуша', 'фасад на юг — к площади', BUILDINGS['town-hall'].tone],
    ['Отель «Тихий»', 'фасад на север — к площади', BUILDINGS['npc-hotel'].tone],
    ['Клиника', 'фасад на запад — к площади и дороге', BUILDINGS.clinic.tone],
    ['Кафе «Ключ»', 'фасад на юго-запад — к дороге и мосту', BUILDINGS['npc-cafe'].tone],
    ['Мастерская', 'фасад на юг — к подъезду и двору', BUILDINGS.workshop.tone],
  ];
  for (const [name, desc, tone] of buildingRows) {
    cy += 20;
    add(`<rect x="${x + 24}" y="${cy - 14}" width="26" height="20" rx="4" fill="${tone}" stroke="#f1e5ce" stroke-width="1.4"/>`);
    add(`<line x1="${x + 24}" y1="${cy - 4}" x2="${x + 50}" y2="${cy - 4}" stroke="#1c7a4c" stroke-width="5" stroke-linecap="round"/>`);
    add(text(x + 60, cy, name, { size: 13, weight: 800, fill: '#f5ead2', anchor: 'start' }));
    cy += 15;
    add(text(x + 60, cy, desc, { size: 10.5, weight: 500, fill: '#a9c4b4', anchor: 'start' }));
  }
  // Пояснения к стрелке входа.
  cy += 28;
  add(`<line x1="${x + 24}" y1="${cy}" x2="${x + w - 24}" y2="${cy}" stroke="#4e6f5e" stroke-width="1.5"/>`);
  cy += 26;
  add(text(x + 24, cy, 'УСЛОВНЫЕ ОБОЗНАЧЕНИЯ', { size: 12, weight: 800, fill: '#e7c98b', anchor: 'start' }));
  cy += 12;
  const legendItems: Array<[string, string]> = [
    ['plot', 'Участок: номер, размер, поворот; зелёная линия — фасад'],
    ['front', 'Зелёная линия — фасад; жёлтая стрелка — вход'],
    ['backfence', 'Заборы: задние у пустых участков, садик клиники, загон'],
    ['path', 'Тропинки: камень (светлая) и гравий (тёплая)'],
    ['lamp', 'Фонарь (жёлтый) — 13 шт.'],
    ['well', 'Колодец с каменной отмосткой'],
    ['bench', 'Скамейки, навесы, прилавки, телега'],
    ['flower', 'Клумбы, бельевые верёвки, горшки'],
    ['npcs', 'Сюжетные NPC (оранжевые) и именные жители (сиреневые)'],
    ['fence', 'Заборы без пересечений с дорогами и входами'],
  ];
  for (const [icon, label] of legendItems) {
    cy += 27;
    const ix = x + 24;
    if (icon === 'plot') {
      add(`<rect x="${ix}" y="${cy - 15}" width="30" height="24" rx="3" fill="#f0e8c6" stroke="#38522d" stroke-width="1.5"/><line x1="${ix + 6}" y1="${cy + 6}" x2="${ix + 24}" y2="${cy + 6}" stroke="#1c7a4c" stroke-width="4" stroke-linecap="round"/>`);
    } else if (icon === 'front') {
      add(`<line x1="${ix}" y1="${cy}" x2="${ix + 28}" y2="${cy}" stroke="#1c7a4c" stroke-width="6" stroke-linecap="round"/><line x1="${ix + 14}" y1="${cy}" x2="${ix + 14}" y2="${cy - 12}" stroke="#ffd34d" stroke-width="4" stroke-linecap="round"/><circle cx="${ix + 14}" cy="${cy}" r="4" fill="#ffd34d" stroke="#3b2c1d" stroke-width="1.4"/>`);
    } else if (icon === 'backfence') {
      add(`<line x1="${ix}" y1="${cy}" x2="${ix + 30}" y2="${cy}" stroke="#6f4829" stroke-width="4" stroke-linecap="round"/><circle cx="${ix + 4}" cy="${cy}" r="3" fill="#4d3019"/><circle cx="${ix + 26}" cy="${cy}" r="3" fill="#4d3019"/>`);
    } else if (icon === 'path') {
      add(`<line x1="${ix}" y1="${cy}" x2="${ix + 30}" y2="${cy}" stroke="#d8cdb6" stroke-width="8" stroke-linecap="round"/><line x1="${ix}" y1="${cy + 8}" x2="${ix + 30}" y2="${cy + 8}" stroke="#cdbb98" stroke-width="6" stroke-linecap="round"/>`);
    } else if (icon === 'lamp') {
      add(`<circle cx="${ix + 14}" cy="${cy}" r="11" fill="#ffd75e" opacity="0.25"/><circle cx="${ix + 14}" cy="${cy}" r="6" fill="#ffd34d" stroke="#6f5416" stroke-width="1.8"/>`);
    } else if (icon === 'well') {
      add(`<circle cx="${ix + 14}" cy="${cy}" r="11" fill="#7f96a3" stroke="#3f5260" stroke-width="2"/><circle cx="${ix + 14}" cy="${cy}" r="6" fill="#426c85"/>`);
    } else if (icon === 'bench') {
      add(`<rect x="${ix}" y="${cy - 5}" width="28" height="10" rx="3" fill="#9b6c3f" stroke="#4f321c" stroke-width="1.5"/>`);
    } else if (icon === 'flower') {
      add(`<circle cx="${ix + 8}" cy="${cy}" r="7" fill="#e7a3a8" stroke="#a65462" stroke-width="1.5"/><circle cx="${ix + 22}" cy="${cy}" r="5" fill="#ffd86b"/>`);
    } else if (icon === 'npcs') {
      add(`<circle cx="${ix + 8}" cy="${cy}" r="6" fill="#e2694f" stroke="#fff7e8" stroke-width="2"/><circle cx="${ix + 24}" cy="${cy}" r="6" fill="#8a6bd6" stroke="#f7f1ff" stroke-width="2"/>`);
    } else {
      add(`<line x1="${ix}" y1="${cy}" x2="${ix + 30}" y2="${cy}" stroke="#6f4829" stroke-width="4" stroke-dasharray="7 4" stroke-linecap="round"/>`);
    }
    const words = wrapText(label, 34);
    words.forEach((line, index) => {
      add(text(x + 64, cy + 4 + index * 14 - (words.length - 1) * 7, line, { size: 10.5, weight: 500, fill: '#d6e4d9', anchor: 'start' }));
    });
    const extra = words.length > 1 ? (words.length - 1) * 14 : 0;
    cy += extra + 6;
  }
  // Компас и масштаб.
  cy = y + 1400 - 104;
  add(`<line x1="${x + 24}" y1="${cy}" x2="${x + w - 24}" y2="${cy}" stroke="#4e6f5e" stroke-width="1.5"/>`);
  add(`<g transform="translate(${x + 50} ${cy + 40})"><circle r="22" fill="#172a23" stroke="#e7c98b" stroke-width="1.5"/><path d="M0 -17 L7 6 L0 2 L-7 6 Z" fill="#ffd34d"/></g>`);
  add(text(x + 50, cy + 88, 'СЕВЕР', { size: 10.5, weight: 800, fill: '#e7c98b' }));
  add(text(x + 108, cy + 34, 'Длина линии — 20 м', { size: 11, weight: 700, fill: '#f5ead2', anchor: 'start' }));
  const barX = x + 108;
  const barY = cy + 45;
  add(`<rect x="${barX}" y="${barY}" width="${SCALE * 20}" height="7" fill="#f0d79a"/><rect x="${barX}" y="${barY}" width="${SCALE * 10}" height="7" fill="#4e6f5e"/>`);
  add(text(barX, barY + 23, '0', { size: 9.5, weight: 600, fill: '#a9c4b4', anchor: 'start' }));
  add(text(barX + SCALE * 20, barY + 23, '20 м', { size: 9.5, weight: 600, fill: '#a9c4b4', anchor: 'end' }));
  add(text(x + 24, y + 1400 - 6, 'Источник: src/data/villageLayout.ts + PLOT_DEFS + ROADS', { size: 9, weight: 500, fill: '#779486', anchor: 'start' }));
}

function wrapText(value: string, maxChars: number): string[] {
  const words = value.split(' ');
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    if (!current.length) {
      current = word;
    } else if ((current + ' ' + word).length <= maxChars) {
      current += ' ' + word;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function buildSvg(): string {
  add(`<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}" font-family="'Segoe UI', 'Rubik', Arial, sans-serif">`);
  add(`<defs>
    <linearGradient id="land" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#92ad73"/><stop offset="0.55" stop-color="#86a469"/><stop offset="1" stop-color="#7c9b63"/></linearGradient>
    <pattern id="cobble" width="22" height="22" patternUnits="userSpaceOnUse"><rect width="22" height="22" fill="#d9cfb8"/><rect x="1.5" y="1.5" width="8.5" height="8.5" rx="2" fill="#e7dfcb"/><rect x="12" y="1.5" width="8.5" height="8.5" rx="2" fill="#e2d8c1"/><rect x="1.5" y="12" width="8.5" height="8.5" rx="2" fill="#e2d8c1"/><rect x="12" y="12" width="8.5" height="8.5" rx="2" fill="#e7dfcb"/></pattern>
    <clipPath id="map-clip"><rect x="${MAP.x}" y="${MAP.y}" width="${MAP.w}" height="${MAP.h}" rx="24"/></clipPath>
    <filter id="shadow" x="-10%" y="-10%" width="120%" height="120%"><feDropShadow dx="0" dy="3" stdDeviation="5" flood-color="#13231b" flood-opacity="0.35"/></filter>
  </defs>`);
  add(`<rect width="${WIDTH}" height="${HEIGHT}" fill="#142820"/>`);
  add(text(28, 42, '«Долина Магнатов» — план посадки деревни', { size: 28, weight: 800, fill: '#f5e7c8', anchor: 'start' }));
  add(text(1430, 42, '2D-карта сверху · 0.9.0', { size: 15, weight: 600, fill: '#a9c4b4', anchor: 'end' }));
  add(`<rect x="${MAP.x}" y="${MAP.y}" width="${MAP.w}" height="${MAP.h}" rx="24" fill="url(#land)" filter="url(#shadow)"/>`);
  add(`<g clip-path="url(#map-clip)">`);
  add(`<rect x="${MAP.x}" y="${MAP.y}" width="${MAP.w}" height="${MAP.h}" fill="url(#land)"/>`);
  drawContours();
  drawWater();
  add('</g>');
  drawPlots();
  drawRoads();
  drawBridge();
  drawPaths();
  drawSquare();
  drawFences();
  drawBuildings();
  drawProps();
  drawLamps();
  drawNpcs();
  add(`<rect x="${MAP.x}" y="${MAP.y}" width="${MAP.w}" height="${MAP.h}" rx="24" fill="none" stroke="#f0d79a" stroke-opacity="0.5" stroke-width="2"/>`);
  drawLegend();
  add('</svg>');
  return out.join('\n');
}

async function main(): Promise<void> {
  mkdirSync(path.dirname(SVG_OUT), { recursive: true });
  mkdirSync(path.dirname(PNG_OUT), { recursive: true });
  const svg = buildSvg();
  writeFileSync(SVG_OUT, svg, 'utf8');
  console.log(`SVG: ${path.relative(ROOT, SVG_OUT)} (${(svg.length / 1024).toFixed(0)} КБ)`);

  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1 });
    await page.setContent(`<html><body style="margin:0;background:#142820">${svg}</body></html>`);
    await page.screenshot({ path: PNG_OUT, fullPage: false });
    console.log(`PNG: ${path.relative(ROOT, PNG_OUT)}`);
  } finally {
    await browser.close();
  }
}

await main();
