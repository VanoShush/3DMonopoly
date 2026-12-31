import { describe, expect, it } from 'vitest';
import { emptyBoards } from '../src/data/boards';
import { RESIDENTS } from '../src/data/residents';
import type { BoardsState, BusinessState } from '../src/data/types';
import {
  boardBoostFor,
  capacityFor,
  clientsBreakdown,
  clientsNote,
  distancePointToSegment,
  hashSeed,
  inviteRoll,
  passByCount,
  passByPlan,
  plotTraffic,
  promoterPlan,
  promoterTargets,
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
    expect(plotTraffic('nope')).toEqual({
      tier: 'quiet',
      passBys: 3,
      expected: 0.75,
      district: null,
    });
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
    expect(trafficCopy(plotTraffic('p30')).detail).toContain('~2,5 визита');
    expect(trafficCopy(plotTraffic('p16')).detail).toContain('~1,25 визитов');
    expect(trafficCopy(plotTraffic('p17')).detail).toContain('~0,75 визитов');
  });
});

describe('distancePointToSegment', () => {
  it('проецирует внутрь отрезка, зажимает концы и обрабатывает нулевой отрезок', () => {
    expect(distancePointToSegment(5, 3, 0, 0, 10, 0)).toBeCloseTo(3);
    expect(distancePointToSegment(0, 10, 0, 0, 10, 10)).toBeCloseTo(Math.SQRT1_2 * 10);
    expect(distancePointToSegment(-4, 3, 0, 0, 10, 0)).toBeCloseTo(5);
    expect(distancePointToSegment(14, 3, 0, 0, 10, 0)).toBeCloseTo(5);
    expect(distancePointToSegment(3, 4, 0, 0, 0, 0)).toBeCloseTo(5);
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

  it('promoterTargets: визуально идут только те успешные цели, что вошли в servedPromoter', () => {
    const cycle = 7;
    const b = business({ promoter: 'salary', invitedVisits: 8 });
    const targets = promoterTargets({ cycle, plotId: 'p30', business: b, villageScore: 0 });
    expect(targets).toHaveLength(6);
    const clients = clientsBreakdown({ cycle, plotId: 'p30', business: b, villageScore: 0 });
    expect(targets.filter((t) => t.willGo)).toHaveLength(clients.servedPromoter);
    expect(
      promoterTargets({ cycle, plotId: 'p30', business: business(), villageScore: 0 }),
    ).toEqual([]);
  });

  it('promoterTargets: вместимость отсекает часть успешных, закрытый бизнес — пусто', () => {
    const cycle = 7;
    const b = business({ promoter: 'salary', invitedVisits: 4 });
    const input = { cycle, plotId: 'p30', business: b, villageScore: 0 };
    const clients = clientsBreakdown(input);
    const plan = promoterPlan(cycle, 'p30');
    const targets = promoterTargets(input);
    expect(targets.map((t) => t.npcId)).toEqual(plan.map((p) => p.npcId));
    const willGo = targets.filter((t) => t.willGo);
    const successful = plan.filter((p) => p.success);
    expect(willGo).toHaveLength(clients.servedPromoter);
    expect(willGo.length).toBeGreaterThan(0);
    expect(willGo.length).toBeLessThan(successful.length);
    for (const target of willGo) {
      expect(plan.find((p) => p.npcId === target.npcId)?.success).toBe(true);
    }
    expect(
      promoterTargets({ ...input, business: { ...b, open: false } }),
    ).toEqual([]);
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

  it('boardBoostFor суммирует активные плакаты только этого участка и фильтрует по типу', () => {
    const boards: BoardsState = emptyBoards();
    expect(boardBoostFor(boards, 'p30')).toBe(0);
    boards.square.current = { plotId: 'p30', type: 'cafe', name: 'Кофейня', bonus: 0.35 };
    boards.west.current = { plotId: 'p30', type: 'cafe', name: 'Кофейня', bonus: 0.2 };
    boards.river.next = { plotId: 'p30', type: 'cafe', name: 'Кофейня', bonus: 0.2 };
    expect(boardBoostFor(boards, 'p30')).toBeCloseTo(0.55);
    expect(boardBoostFor(boards, 'p30', 'cafe')).toBeCloseTo(0.55);
    expect(boardBoostFor(boards, 'p30', 'bar')).toBe(0);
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

  it('extra-визиты обслуживаются и попадают в примечание', () => {
    const boards = emptyBoards();
    boards.square.current = { plotId: 'p30', type: 'cafe', name: 'Кофейня', bonus: 0.35 };
    // cycle 7, p30: base = 1, invited = 8, promoter = null → raw 9, wanted round(12.15) = 12.
    const clients = clientsBreakdown({
      cycle: 7,
      plotId: 'p30',
      business: business({ level: 2, invitedVisits: 8, promoter: null }),
      boards,
      villageScore: 0,
    });
    expect(clients.raw).toBe(9);
    expect(clients.extra).toBeGreaterThan(0);
    expect(clients.capacity).toBe(12);
    expect(clients.served).toBe(12);
    expect(clients.servedExtra).toBe(clients.extra);
    expect(clients.servedExtra).toBe(3);
    expect(
      clients.servedBase + clients.servedInvited + clients.servedPromoter + clients.servedExtra,
    ).toBe(clients.served);
    expect(clients.lost).toBe(0);
    expect(clientsNote(clients)).toContain(`реклама/цена/репутация +${clients.servedExtra}`);
  });

  it('плакат другого типа бизнеса не даёт бонус участку', () => {
    const boards = emptyBoards();
    boards.square.current = { plotId: 'p30', type: 'cafe', name: 'Кофейня', bonus: 0.35 };
    const cafeAdForBar = clientsBreakdown({
      cycle: 7,
      plotId: 'p30',
      business: business({ type: 'bar' }),
      boards,
      villageScore: 0,
    });
    expect(cafeAdForBar.adBoost).toBe(0);

    const cafeAdForCafe = clientsBreakdown({
      cycle: 7,
      plotId: 'p30',
      business: business({ type: 'cafe' }),
      boards,
      villageScore: 0,
    });
    expect(cafeAdForCafe.adBoost).toBeCloseTo(0.35);

    boards.square.current = { plotId: 'p30', type: 'bar', name: 'Бар', bonus: 0.35 };
    const barAdForBar = clientsBreakdown({
      cycle: 7,
      plotId: 'p30',
      business: business({ type: 'bar' }),
      boards,
      villageScore: 0,
    });
    expect(barAdForBar.adBoost).toBeCloseTo(0.35);
  });

  it('настроение деревни множит поток в пределах 0.9–1.2', () => {
    const boards = emptyBoards();
    boards.square.current = { plotId: 'p30', type: 'cafe', name: 'Кофейня', bonus: 0.35 };

    const high = clientsBreakdown({
      cycle: 7,
      plotId: 'p30',
      business: business({ invitedVisits: 5, priceLevel: 'low' }),
      boards,
      villageScore: 200,
    });
    expect(high.villageBonus).toBe(1.2);
    expect(high.priceTraffic).toBe(1.25);
    expect(high.adBoost).toBeCloseTo(0.35);
    expect(high.wanted).toBe(Math.round(high.raw * 1.2 * (1 + 0.35) * 1.25));

    const low = clientsBreakdown({
      cycle: 7,
      plotId: 'p30',
      business: business({ invitedVisits: 5 }),
      villageScore: -500,
    });
    expect(low.villageBonus).toBe(0.9);
    expect(low.wanted).toBe(Math.round(low.raw * 0.9 * 1 * 1));
    expect(low.wanted).toBeLessThan(low.raw);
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

  it('закрытый бизнес не собирает клиентов, но показывает множители', () => {
    const boards = emptyBoards();
    boards.square.current = { plotId: 'p30', type: 'cafe', name: 'Кофейня', bonus: 0.35 };
    const clients = clientsBreakdown({
      cycle: 12,
      plotId: 'p30',
      business: business({ open: false, invitedVisits: 5, priceLevel: 'low' }),
      boards,
      villageScore: 200,
    });
    expect(clients.passBys).toBe(10);
    expect(clients.capacity).toBe(8);
    expect(clients.raw).toBe(0);
    expect(clients.base).toBe(0);
    expect(clients.promoter).toBe(0);
    expect(clients.wanted).toBe(0);
    expect(clients.served).toBe(0);
    expect(clients.lost).toBe(0);
    expect(clients.villageBonus).toBe(1.2);
    expect(clients.priceTraffic).toBe(1.25);
    expect(clients.adBoost).toBeCloseTo(0.35);
  });
});
