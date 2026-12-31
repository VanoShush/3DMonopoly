import { describe, expect, it } from 'vitest';
import { INVITE_LIMIT_PER_CYCLE } from '../src/data/balance';
import {
  inviteBlockCopy,
  inviteBlockReason,
  inviteBusinessCheck,
  invitesLeft,
  invitesUsed,
  isNpcInvited,
  openBusinessesOf,
  recordInvite,
} from '../src/systems/invites';
import { makeBusiness, makeFreePlot, makeOwnedPlot, makeTestPlayer } from './fixtures';

describe('приглашения жителей — правила', () => {
  const plots = {
    p30: makeOwnedPlot('p30', makeBusiness('cafe')),
    p31: makeOwnedPlot('p31', makeBusiness('bar', { constructionEndsCycle: 2 })),
    p32: makeOwnedPlot('p32', makeBusiness('shop', { open: false })),
    p33: makeFreePlot('p33'),
  };

  it('openBusinessesOf возвращает только открытые не-стройки в порядке участков', () => {
    expect(openBusinessesOf(plots, 'player')).toEqual([{ plotId: 'p30', type: 'cafe' }]);
    const two = {
      ...plots,
      p34: makeOwnedPlot('p34', makeBusiness('hotel')),
    };
    const ordered = openBusinessesOf(two, 'player');
    expect(ordered).toHaveLength(2);
    expect(ordered).toEqual([
      { plotId: 'p30', type: 'cafe' },
      { plotId: 'p34', type: 'hotel' },
    ]);
    expect(openBusinessesOf(plots, 'npc')).toEqual([]);
  });

  it('лимит 5 в месяц и один житель раз в месяц', () => {
    let player = makeTestPlayer();
    expect(invitesLeft(player, 3)).toBe(5);
    for (const npcId of ['klava', 'egor', 'res-0', 'res-1', 'res-2']) {
      player = recordInvite(player, 3, npcId);
    }
    expect(invitesUsed(player, 3)).toBe(5);
    expect(invitesLeft(player, 3)).toBe(0);
    expect(isNpcInvited(player, 'klava', 3)).toBe(true);
    expect(isNpcInvited(player, 'klava', 4)).toBe(false);
    expect(inviteBlockReason(player, 3, 'res-3', plots, 'player').reason).toBe('limit');
    expect(inviteBlockReason(player, 3, 'klava', plots, 'player').reason).toBe('already-invited');
    expect(invitesUsed(player, 4)).toBe(0);
    expect(inviteBlockReason(player, 4, 'res-3', plots, 'player').ok).toBe(true);
  });

  it('recordInvite сбрасывает список при смене цикла и не мутирует игрока', () => {
    const base = makeTestPlayer();
    const first = recordInvite(base, 3, 'klava');
    expect(first).not.toBe(base);
    expect(base.invites).toEqual({ cycle: -1, npcIds: [] });
    expect(first.invites).toEqual({ cycle: 3, npcIds: ['klava'] });

    const second = recordInvite(first, 3, 'egor');
    expect(second.invites).toEqual({ cycle: 3, npcIds: ['klava', 'egor'] });
    expect(first.invites.npcIds).toEqual(['klava']);

    const nextCycle = recordInvite(second, 4, 'klava');
    expect(nextCycle.invites).toEqual({ cycle: 4, npcIds: ['klava'] });
    expect(invitesUsed(nextCycle, 4)).toBe(1);
    // состояние хранит только один цикл, поэтому для прошлого цикла счётчик обнулён
    expect(invitesUsed(nextCycle, 3)).toBe(0);
  });

  it('corrupt-состояние приглашений: лимит зажимается, чужой цикл игнорируется', () => {
    const over = makeTestPlayer({
      invites: { cycle: 2, npcIds: ['klava', 'egor', 'res-0', 'res-1', 'res-2', 'res-3', 'res-4'] },
    });
    expect(invitesUsed(over, 2)).toBe(5);
    expect(invitesLeft(over, 2)).toBe(0);
    expect(inviteBlockReason(over, 2, 'res-5', plots, 'player').reason).toBe('limit');
    expect(invitesUsed(over, 3)).toBe(0);
    expect(invitesLeft(over, 3)).toBe(5);
    expect(isNpcInvited(over, 'klava', 3)).toBe(false);

    const noInvites = makeTestPlayer({ invites: undefined as never });
    expect(invitesUsed(noInvites, 1)).toBe(0);
    expect(invitesLeft(noInvites, 1)).toBe(5);
    expect(isNpcInvited(noInvites, 'klava', 1)).toBe(false);
    expect(recordInvite(noInvites, 1, 'klava').invites).toEqual({ cycle: 1, npcIds: ['klava'] });

    const badIds = makeTestPlayer({ invites: { cycle: 1, npcIds: null as never } });
    expect(invitesUsed(badIds, 1)).toBe(0);
    expect(invitesLeft(badIds, 1)).toBe(5);
    expect(isNpcInvited(badIds, 'klava', 1)).toBe(false);
    expect(recordInvite(badIds, 1, 'klava').invites).toEqual({ cycle: 1, npcIds: ['klava'] });
    expect(inviteBlockReason(badIds, 1, 'klava', plots, 'player').ok).toBe(true);
  });

  it('без открытого бизнеса и для неизвестного жителя приглашать нельзя', () => {
    const player = makeTestPlayer();
    expect(inviteBlockReason(player, 1, 'klava', {}, 'player').reason).toBe('no-business');
    expect(inviteBlockReason(player, 1, 'ghost', plots, 'player').reason).toBe('unknown-npc');
    expect(inviteBlockReason(player, 1, 'ghost', {}, 'player').reason).toBe('unknown-npc');
    expect(inviteBlockReason(player, 1, 'klava', plots, 'npc').reason).toBe('no-business');
    expect(inviteBusinessCheck(player, 1, 'klava', 'p31', plots, 'player').reason).toBe('not-open');
    expect(inviteBusinessCheck(player, 1, 'klava', 'p33', plots, 'player').reason).toBe('not-open');
    expect(inviteBusinessCheck(player, 1, 'klava', 'p30', plots, 'player').ok).toBe(true);
  });

  it('inviteBusinessCheck: чужие участки, неизвестный участок и ошибки базы', () => {
    const player = makeTestPlayer();
    expect(inviteBusinessCheck(player, 1, 'klava', 'missing', plots, 'player')).toEqual({
      ok: false,
      reason: 'not-open',
    });
    expect(inviteBusinessCheck(player, 1, 'klava', 'p32', plots, 'player').reason).toBe('not-open');
    // открытый бизнес чужого владельца не считается
    expect(inviteBusinessCheck(player, 1, 'klava', 'p30', plots, 'npc').reason).toBe('no-business');
    // участок, принадлежащий чужому владельцу (при валидной базе), — not-open
    const foreignPlots = {
      ...plots,
      p35: { ...makeOwnedPlot('p35', makeBusiness('cafe')), ownerId: 'npc' },
      p36: makeOwnedPlot('p36', null),
    };
    expect(openBusinessesOf(foreignPlots, 'player')).toEqual([{ plotId: 'p30', type: 'cafe' }]);
    expect(inviteBusinessCheck(player, 1, 'klava', 'p35', foreignPlots, 'player').reason).toBe('not-open');
    // свой участок без бизнеса — not-open
    expect(inviteBusinessCheck(player, 1, 'klava', 'p36', foreignPlots, 'player').reason).toBe('not-open');
    // базовые ошибки имеют приоритет над проверкой участка
    expect(inviteBusinessCheck(player, 1, 'ghost', 'p30', plots, 'player').reason).toBe('unknown-npc');
    expect(inviteBusinessCheck(player, 1, 'klava', 'p31', {}, 'player').reason).toBe('no-business');
    const full = makeTestPlayer({
      invites: { cycle: 1, npcIds: ['klava', 'egor', 'res-0', 'res-1', 'res-2'] },
    });
    expect(inviteBusinessCheck(full, 1, 'res-3', 'p30', plots, 'player').reason).toBe('limit');
    expect(inviteBusinessCheck(full, 1, 'klava', 'p31', plots, 'player').reason).toBe('already-invited');
  });

  it('inviteBlockCopy возвращает осмысленный текст для каждой причины', () => {
    expect(inviteBlockCopy('unknown-npc')).toMatch(/жител/i);
    expect(inviteBlockCopy('no-business')).toMatch(/бизнес/i);
    expect(inviteBlockCopy('already-invited')).toMatch(/уже приглаш/i);
    expect(inviteBlockCopy('limit')).toMatch(/лимит/i);
    expect(inviteBlockCopy('limit')).toContain(String(INVITE_LIMIT_PER_CYCLE));
    expect(inviteBlockCopy('unknown-business')).toMatch(/не найден/i);
    expect(inviteBlockCopy('not-open')).toMatch(/закрыт|стро/i);
  });
});
