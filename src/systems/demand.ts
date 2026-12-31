import {
  CAPACITY_BY_LEVEL,
  INVITE_CHANCE,
  LIVELY_RADIUS,
  MODERATE_RADIUS,
  NO_EMPLOYEE_CAPACITY_FACTOR,
  PASS_BY_CHANCE,
  PASS_BY_COUNTS,
  PRICE_MULTIPLIERS,
  PROMOTER_CHANCE,
  PROMOTER_PITCHES,
} from '../data/balance';
import { clamp, villageTrafficBonus } from './villageBonus';
import { PLOT_BY_ID } from '../data/plots';
import {
  DISTRICTS,
  DISTRICT_DEFS,
  RESIDENTS,
  residentsOfDistrict,
} from '../data/residents';
import type {
  BoardsState,
  BusinessState,
  BusinessType,
  ClientsBreakdown,
  DistrictId,
  PlotTraffic,
  TrafficTier,
} from '../data/types';
import { plural } from '../utils/format';

export function hashSeed(...parts: Array<string | number>): number {
  // Склеиваем через '|': части не должны содержать этот символ (id и метки безопасны).
  const text = parts.map(String).join('|');
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function seededUnit(...parts: Array<string | number>): number {
  let t = (hashSeed(...parts) + 0x6d2b79f5) >>> 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function distancePointToSegment(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number,
): number {
  const dx = bx - ax;
  const dz = bz - az;
  const lengthSq = dx * dx + dz * dz;
  if (lengthSq === 0) return Math.hypot(px - ax, pz - az);
  const t = clamp(((px - ax) * dx + (pz - az) * dz) / lengthSq, 0, 1);
  return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
}

function distanceToRoute(px: number, pz: number, route: Array<[number, number]>): number {
  if (route.length === 0) return Number.POSITIVE_INFINITY;
  if (route.length === 1) {
    const [ax, az] = route[0];
    return distancePointToSegment(px, pz, ax, az, ax, az);
  }
  let best = Number.POSITIVE_INFINITY;
  for (let i = 0; i < route.length - 1; i += 1) {
    const [ax, az] = route[i];
    const [bx, bz] = route[i + 1];
    best = Math.min(best, distancePointToSegment(px, pz, ax, az, bx, bz));
  }
  return best;
}

function trafficForTier(tier: TrafficTier, district: DistrictId | null): PlotTraffic {
  const passBys = PASS_BY_COUNTS[tier];
  return { tier, passBys, expected: passBys * PASS_BY_CHANCE, district };
}

export function plotTrafficFor(px: number, pz: number): PlotTraffic {
  // При равном расстоянии до двух районов приоритет у идущего раньше в DISTRICTS (square первым).
  let bestDistance = Number.POSITIVE_INFINITY;
  let nearest: DistrictId = 'square';
  for (const district of DISTRICTS) {
    for (const route of DISTRICT_DEFS[district].routes) {
      const distance = distanceToRoute(px, pz, route);
      if (distance < bestDistance) {
        bestDistance = distance;
        nearest = district;
      }
    }
  }
  if (bestDistance <= LIVELY_RADIUS) {
    return trafficForTier(nearest === 'square' ? 'square' : 'street', nearest);
  }
  if (bestDistance <= MODERATE_RADIUS) {
    return trafficForTier('moderate', nearest);
  }
  return trafficForTier('quiet', null);
}

export function plotTraffic(plotId: string): PlotTraffic {
  const plot = PLOT_BY_ID[plotId];
  if (plot) return plotTrafficFor(plot.x, plot.z);
  return trafficForTier('quiet', null);
}

export function passByCount(plotId: string): number {
  return plotTraffic(plotId).passBys;
}

function expectedText(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  if (Number.isInteger(rounded)) return String(rounded);
  return rounded.toFixed(2).replace(/0+$/, '').replace('.', ',');
}

export function trafficCopy(traffic: PlotTraffic): { title: string; detail: string } {
  const title =
    traffic.tier === 'square'
      ? 'Оживлённое место (площадь)'
      : traffic.tier === 'street'
        ? 'Оживлённое место (улица)'
        : traffic.tier === 'moderate'
          ? 'Проходное место'
          : 'Тихое место';
  const chancePercent = Math.round(PASS_BY_CHANCE * 100);
  const detail = `${traffic.passBys} ${plural(traffic.passBys, 'проход', 'прохода', 'проходов')} мимо в месяц · шанс зайти ${chancePercent}% · в среднем ~${expectedText(
    traffic.expected,
  )} ${plural(traffic.expected, 'визит', 'визита', 'визитов')}`;
  return { title, detail };
}

function seededSample(
  pool: string[],
  count: number,
  ...seed: Array<string | number>
): string[] {
  const items = [...pool];
  for (let i = items.length - 1; i > 0; i -= 1) {
    const j = Math.floor(seededUnit(...seed, 'shuffle', i) * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items.slice(0, Math.min(count, items.length));
}

export interface PassByEntry {
  npcId: string;
  success: boolean;
}

export function passByPlan(cycle: number, plotId: string): PassByEntry[] {
  const traffic = plotTraffic(plotId);
  const pool =
    traffic.district && traffic.tier !== 'quiet'
      ? residentsOfDistrict(traffic.district).map((resident) => resident.id)
      : RESIDENTS.map((resident) => resident.id);
  return seededSample(pool, traffic.passBys, cycle, plotId, 'pass').map((npcId, index) => ({
    npcId,
    success: seededUnit(cycle, plotId, 'pass', index) < PASS_BY_CHANCE,
  }));
}

export interface PromoterEntry {
  npcId: string;
  success: boolean;
}

export function promoterPlan(cycle: number, plotId: string): PromoterEntry[] {
  const pool = RESIDENTS.map((resident) => resident.id);
  return seededSample(pool, PROMOTER_PITCHES, cycle, plotId, 'promoter').map((npcId, index) => ({
    npcId,
    success: seededUnit(cycle, plotId, 'promoter', index) < PROMOTER_CHANCE,
  }));
}

export interface PromoterTarget {
  npcId: string;
  willGo: boolean;
}

/**
 * Визуальные цели промоутера: идут только те успешные жители из плана,
 * что реально вошли в servedPromoter (с учётом вместимости и приглашений).
 */
export function promoterTargets(input: BreakdownInput): PromoterTarget[] {
  if (!input.business.open || !input.business.promoter) return [];
  const clients = clientsBreakdown(input);
  const plan = promoterPlan(input.cycle, input.plotId);
  let remaining = clients.servedPromoter;
  return plan.map((entry) => {
    const willGo = entry.success && remaining > 0;
    if (willGo) remaining -= 1;
    return { npcId: entry.npcId, willGo };
  });
}

export function inviteRoll(cycle: number, npcId: string, plotId: string): boolean {
  return seededUnit(cycle, 'invite', npcId, plotId) < INVITE_CHANCE;
}

export function capacityFor(level: 1 | 2 | 3, employee: boolean): number {
  return Math.round(
    CAPACITY_BY_LEVEL[level] * (employee ? 1 : NO_EMPLOYEE_CAPACITY_FACTOR),
  );
}

export function boardBoostFor(
  boards: BoardsState | undefined,
  plotId: string,
  type?: BusinessType,
): number {
  if (!boards) return 0;
  let boost = 0;
  for (const slot of Object.values(boards)) {
    const ad = slot?.current;
    if (!ad) continue;
    if (ad.plotId !== plotId) continue;
    if (type !== undefined && ad.type !== type) continue;
    boost += ad.bonus;
  }
  // Бонусы плакатов заданы с точностью до 3 знаков; округление убирает
  // накопленную ошибку сложения (например, 0.1 + 0.2 = 0.30000000000000004).
  return Math.round(boost * 1000) / 1000;
}

export interface BreakdownInput {
  cycle: number;
  plotId: string;
  business: BusinessState;
  boards?: BoardsState;
  villageScore: number;
}

function emptyBreakdown(
  passBys: number,
  capacity: number,
  villageBonus: number,
  priceTraffic: number,
  adBoost: number,
): ClientsBreakdown {
  return {
    passBys,
    base: 0,
    invited: 0,
    promoter: 0,
    raw: 0,
    adBoost,
    villageBonus,
    priceTraffic,
    wanted: 0,
    extra: 0,
    capacity,
    served: 0,
    lost: 0,
    servedBase: 0,
    servedInvited: 0,
    servedPromoter: 0,
    servedExtra: 0,
  };
}

export function clientsBreakdown(input: BreakdownInput): ClientsBreakdown {
  const { cycle, plotId, business } = input;
  const passBys = passByCount(plotId);
  const capacity = capacityFor(business.level, business.employee);
  const villageBonus = villageTrafficBonus(input.villageScore);
  const priceTraffic = PRICE_MULTIPLIERS[business.priceLevel].traffic;
  const adBoost = boardBoostFor(input.boards, plotId, business.type);
  if (!business.open) {
    return emptyBreakdown(passBys, capacity, villageBonus, priceTraffic, adBoost);
  }

  const base = passByPlan(cycle, plotId).filter((entry) => entry.success).length;
  const invited = Math.max(0, Math.trunc(business.invitedVisits));
  const promoter = business.promoter
    ? promoterPlan(cycle, plotId).filter((entry) => entry.success).length
    : 0;
  const raw = base + invited + promoter;
  const wanted = Math.round(raw * villageBonus * (1 + adBoost) * priceTraffic);
  const extra = Math.max(0, wanted - raw);
  const served = Math.min(wanted, capacity);
  const lost = wanted - served;

  let remaining = served;
  const servedInvited = Math.min(invited, remaining);
  remaining -= servedInvited;
  const servedBase = Math.min(base, remaining);
  remaining -= servedBase;
  const servedPromoter = Math.min(promoter, remaining);
  remaining -= servedPromoter;
  const servedExtra = Math.min(extra, remaining);

  return {
    passBys,
    base,
    invited,
    promoter,
    raw,
    adBoost,
    villageBonus,
    priceTraffic,
    wanted,
    extra,
    capacity,
    served,
    lost,
    servedBase,
    servedInvited,
    servedPromoter,
    servedExtra,
  };
}

export function clientsNote(clients: ClientsBreakdown): string {
  const guests = `${clients.served} ${plural(clients.served, 'гость', 'гостя', 'гостей')}`;
  const parts = [
    `прохожие ${clients.servedBase}`,
    `приглашения ${clients.servedInvited}`,
    `промоутер ${clients.servedPromoter}`,
  ];
  if (clients.servedExtra > 0) parts.push(`реклама/цена/репутация +${clients.servedExtra}`);
  const lost = clients.lost > 0 ? ` · не обслужено ${clients.lost}` : '';
  return `${guests}: ${parts.join(' · ')}${lost}`;
}
