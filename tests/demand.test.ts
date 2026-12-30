import { describe, expect, it } from 'vitest';
import { emptyBoards } from '../src/data/boards';
import { RESIDENTS } from '../src/data/residents';
import type { BoardsState, BusinessState } from '../src/data/types';
import {
  boardBoostFor,
  capacityFor,
  clientsBreakdown,
  clientsNote,
  hashSeed,
  inviteRoll,
  passByCount,
  passByPlan,
  plotTraffic,
  promoterPlan,
  seededUnit,
  trafficCopy,
} from '../src/systems/demand';
import { makeBusiness } from './fixtures';

function business(overrides: Partial<BusinessState> = {}): BusinessState {
  return makeBusiness('cafe', overrides);
}

describe('детерминированные броски', () => {
  it('seededUnit воспроизводим и лежит в [0,1)', () => {
    expect(hashSeed('a', 1)).toBe(hashSeed('a', 1));
    expect(hashSeed('a', 1)).not.toBe(hashSeed('a', 2));
    for (let i = 0; i < 50; i += 1) {
      const value = seededUnit('test', i);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
      expect(seededUnit('test', i)).toBe(value);
    }
  });
});

describe('оживлённость места', () => {
  it('распределяет участки по оживлённости 10/7/5/3', () => {
    expect(plotTraffic('p30')).toMatchObject({ tier: 'square', passBys: 10, district: 'square' });
    expect(plotTraffic('p2')).toMatchObject({ tier: 'street', passBys: 7, district: 'west' });
    expect(plotTraffic('p11')).toMatchObject({ tier: 'street', passBys: 7, district: 'river' });
    expect(plotTraffic('p16')).toMatchObject({ tier: 'moderate', passBys: 5 });
    expect(plotTraffic('p17')).toMatchObject({ tier: 'quiet', passBys: 3, district: null });
    expect(passByCount('p30')).toBe(10);
    expect(passByCount('p17')).toBe(3);
  });

  it('все четыре градации встречаются на карте', () => {
    const tiers = new Set(Array.from({ length: 40 }, (_, i) => plotTraffic(`p${i}`).tier));
    expect(tiers).toEqual(new Set(['square', 'street', 'moderate', 'quiet']));
  });

  it('trafficCopy даёт понятные подписи', () => {
    expect(trafficCopy(plotTraffic('p30')).title).toBe('Оживлённое место (площадь)');
    expect(trafficCopy(plotTraffic('p2')).title).toBe('Оживлённое место (улица)');
    expect(trafficCopy(plotTraffic('p16')).title).toBe('Проходное место');
    expect(trafficCopy(plotTraffic('p17')).title).toBe('Тихое место');
    expect(trafficCopy(plotTraffic('p30')).detail).toContain('10');
    expect(trafficCopy(plotTraffic('p30')).detail).toContain('25%');
  });
});

describe('планы визитов', () => {
  it('passByPlan: нужное число разных жителей, местные для оживлённых мест', () => {
    const plan = passByPlan(3, 'p30');
    expect(plan).toHaveLength(10);
    expect(new Set(plan.map((e) => e.npcId)).size).toBe(10);
    const squareIds = new Set(RESIDENTS.filter((r) => r.district === 'square').map((r) => r.id));
    expect(plan.every((e) => squareIds.has(e.npcId))).toBe(true);
    expect(passByPlan(3, 'p30')).toEqual(plan);
    const quiet = passByPlan(3, 'p17');
    expect(quiet).toHaveLength(3);
    expect(quiet.every((e) => RESIDENTS.some((r) => r.id === e.npcId))).toBe(true);
  });

  it('доля успешных проходов около 25%, промоутера — около 75%', () => {
    let passTotal = 0;
    let passOk = 0;
    let promTotal = 0;
    let promOk = 0;
    for (let cycle = 1; cycle <= 300; cycle += 1) {
      const pass = passByPlan(cycle, 'p30');
      passTotal += pass.length;
      passOk += pass.filter((e) => e.success).length;
      const prom = promoterPlan(cycle, 'p30');
      promTotal += prom.length;
      promOk += prom.filter((e) => e.success).length;
      expect(prom).toHaveLength(6);
      expect(new Set(prom.map((e) => e.npcId)).size).toBe(6);
    }
    expect(passOk / passTotal).toBeGreaterThan(0.21);
    expect(passOk / passTotal).toBeLessThan(0.29);
    expect(promOk / promTotal).toBeGreaterThan(0.70);
    expect(promOk / promTotal).toBeLessThan(0.80);
  });

  it('inviteRoll детерминирован и даёт ~45% согласий', () => {
    expect(inviteRoll(4, 'klava', 'p30')).toBe(inviteRoll(4, 'klava', 'p30'));
    let ok = 0;
    let total = 0;
    for (let cycle = 1; cycle <= 100; cycle += 1) {
      for (const npc of ['klava', 'egor', 'res-0', 'res-5', 'res-12']) {
        total += 1;
        if (inviteRoll(cycle, npc, 'p30')) ok += 1;
      }
    }
    expect(ok / total).toBeGreaterThan(0.38);
    expect(ok / total).toBeLessThan(0.52);
  });
});

describe('вместимость и реклама', () => {
  it('capacityFor: 8/12/16 с сотрудником и 4/6/8 без', () => {
    expect(capacityFor(1, true)).toBe(8);
    expect(capacityFor(2, true)).toBe(12);
    expect(capacityFor(3, true)).toBe(16);
    expect(capacityFor(1, false)).toBe(4);
    expect(capacityFor(2, false)).toBe(6);
    expect(capacityFor(3, false)).toBe(8);
  });

  it('boardBoostFor суммирует активные плакаты только этого участка', () => {
    const boards: BoardsState = emptyBoards();
    expect(boardBoostFor(boards, 'p30')).toBe(0);
    boards.square.current = { plotId: 'p30', type: 'cafe', name: 'Кофейня', bonus: 0.35 };
    boards.west.current = { plotId: 'p30', type: 'cafe', name: 'Кофейня', bonus: 0.2 };
    boards.river.next = { plotId: 'p30', type: 'cafe', name: 'Кофейня', bonus: 0.2 };
    expect(boardBoostFor(boards, 'p30')).toBeCloseTo(0.55);
    expect(boardBoostFor(boards, 'p3')).toBe(0);
  });
});

describe('clientsBreakdown', () => {
  it('собирает поток из проходов, приглашений и промоутера', () => {
    const cycle = 7;
    const b = business({ invitedVisits: 1, promoter: 'salary' });
    const clients = clientsBreakdown({ cycle, plotId: 'p30', business: b, villageScore: 0 });
    const base = passByPlan(cycle, 'p30').filter((e) => e.success).length;
    const promoter = promoterPlan(cycle, 'p30').filter((e) => e.success).length;
    expect(clients.passBys).toBe(10);
    expect(clients.base).toBe(base);
    expect(clients.invited).toBe(1);
    expect(clients.promoter).toBe(promoter);
    expect(clients.raw).toBe(base + 1 + promoter);
    expect(clients.capacity).toBe(8);
    expect(clients.served + clients.lost).toBe(clients.wanted);
    expect(clients.servedBase + clients.servedInvited + clients.servedPromoter + clients.servedExtra).toBe(clients.served);
  });

  it('приглашённые обслуживаются первыми, излишек теряется', () => {
    const b = business({ invitedVisits: 12, promoter: 'share' });
    const clients = clientsBreakdown({ cycle: 5, plotId: 'p30', business: b, villageScore: 0 });
    expect(clients.served).toBe(8);
    expect(clients.servedInvited).toBe(8);
    expect(clients.servedBase).toBe(0);
    expect(clients.lost).toBe(clients.wanted - 8);
  });

  it('реклама и низкая цена добавляют extra-визиты, высокая — уменьшают поток', () => {
    const boards = emptyBoards();
    boards.square.current = { plotId: 'p30', type: 'cafe', name: 'Кофейня', bonus: 0.35 };
    const withAd = clientsBreakdown({
      cycle: 7,
      plotId: 'p30',
      business: business({ invitedVisits: 8 }),
      boards,
      villageScore: 0,
    });
    expect(withAd.raw).toBe(withAd.base + 8);
    expect(withAd.wanted).toBe(Math.round(withAd.raw * 1.35));
    expect(withAd.extra).toBe(withAd.wanted - withAd.raw);
    expect(withAd.servedExtra).toBe(Math.min(withAd.extra, withAd.served - Math.min(withAd.served, withAd.raw)));

    const high = clientsBreakdown({
      cycle: 7,
      plotId: 'p30',
      business: business({ invitedVisits: 8, priceLevel: 'high' }),
      villageScore: 0,
    });
    expect(high.priceTraffic).toBe(0.8);
    expect(high.extra).toBe(0);
    expect(high.wanted).toBe(Math.round(high.raw * 0.8));
    expect(high.wanted).toBeLessThan(high.raw);
  });

  it('clientsNote перечисляет источники и потери', () => {
    // В 12-м цикле на p30 5 успешных прохожих + 5 приглашений = 10 > вместимости 8.
    const clients = clientsBreakdown({
      cycle: 12,
      plotId: 'p30',
      business: business({ invitedVisits: 5 }),
      villageScore: 0,
    });
    expect(clients.lost).toBeGreaterThan(0);
    const note = clientsNote(clients);
    expect(note).toContain('прохожие');
    expect(note).toContain('приглашения 5');
    expect(note).toMatch(/не обслужено/);

    const noLoss = clientsNote(
      clientsBreakdown({
        cycle: 1,
        plotId: 'p30',
        business: business({ invitedVisits: 2 }),
        villageScore: 0,
      }),
    );
    expect(noLoss).not.toMatch(/не обслужено/);
  });

  it('закрытый бизнес не собирает клиентов', () => {
    const clients = clientsBreakdown({
      cycle: 12,
      plotId: 'p30',
      business: business({ open: false, invitedVisits: 5 }),
      villageScore: 0,
    });
    expect(clients.passBys).toBe(10);
    expect(clients.capacity).toBe(8);
    expect(clients.raw).toBe(0);
    expect(clients.served).toBe(0);
    expect(clients.lost).toBe(0);
  });
});
