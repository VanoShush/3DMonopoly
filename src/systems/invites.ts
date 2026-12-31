import { INVITE_LIMIT_PER_CYCLE } from '../data/balance';
import { PLOT_DEFS } from '../data/plots';
import { inviteNpcById } from '../data/residents';
import type { BusinessType, PlayerState, PlotState } from '../data/types';

export interface OpenBusinessRef {
  plotId: string;
  type: BusinessType;
}

function invitedIds(player: PlayerState, cycle: number): string[] {
  const invites = player.invites;
  if (!invites || invites.cycle !== cycle || !Array.isArray(invites.npcIds)) return [];
  return invites.npcIds;
}

export function invitesUsed(player: PlayerState, cycle: number): number {
  return Math.min(INVITE_LIMIT_PER_CYCLE, Math.max(0, invitedIds(player, cycle).length));
}

export function invitesLeft(player: PlayerState, cycle: number): number {
  return Math.max(0, INVITE_LIMIT_PER_CYCLE - invitesUsed(player, cycle));
}

export function isNpcInvited(player: PlayerState, npcId: string, cycle: number): boolean {
  return invitedIds(player, cycle).includes(npcId);
}

export function recordInvite(player: PlayerState, cycle: number, npcId: string): PlayerState {
  const current = invitedIds(player, cycle);
  return {
    ...player,
    invites: { cycle, npcIds: [...current, npcId] },
  };
}

export function openBusinessesOf(
  plots: Record<string, PlotState>,
  ownerId: string,
): OpenBusinessRef[] {
  const result: OpenBusinessRef[] = [];
  for (const def of PLOT_DEFS) {
    const plot = plots[def.id];
    const business = plot?.business;
    if (!plot || plot.ownerId !== ownerId || !business) continue;
    if (business.constructionEndsCycle !== null || !business.open) continue;
    result.push({ plotId: def.id, type: business.type });
  }
  return result;
}

export type InviteBlockCode =
  | 'unknown-npc'
  | 'no-business'
  | 'already-invited'
  | 'limit'
  | 'unknown-business'
  | 'not-open';

export interface InviteCheck {
  ok: boolean;
  reason: InviteBlockCode | null;
}

export function inviteBlockReason(
  player: PlayerState,
  cycle: number,
  npcId: string,
  plots: Record<string, PlotState>,
  ownerId: string,
): InviteCheck {
  if (!inviteNpcById(npcId)) return { ok: false, reason: 'unknown-npc' };
  if (openBusinessesOf(plots, ownerId).length === 0) {
    return { ok: false, reason: 'no-business' };
  }
  if (isNpcInvited(player, npcId, cycle)) return { ok: false, reason: 'already-invited' };
  if (invitesLeft(player, cycle) <= 0) return { ok: false, reason: 'limit' };
  return { ok: true, reason: null };
}

export function inviteBusinessCheck(
  player: PlayerState,
  cycle: number,
  npcId: string,
  plotId: string,
  plots: Record<string, PlotState>,
  ownerId: string,
): InviteCheck {
  const base = inviteBlockReason(player, cycle, npcId, plots, ownerId);
  if (!base.ok) return base;
  const plot = plots[plotId];
  const business = plot?.business;
  if (!plot || plot.ownerId !== ownerId || !business) {
    return { ok: false, reason: 'not-open' };
  }
  if (business.constructionEndsCycle !== null || !business.open) {
    return { ok: false, reason: 'not-open' };
  }
  return base;
}

export function inviteBlockCopy(reason: InviteBlockCode): string {
  switch (reason) {
    case 'unknown-npc':
      return 'Этот житель сейчас недоступен.';
    case 'no-business':
      return 'Нет открытого бизнеса — сначала постройте и откройте бизнес.';
    case 'already-invited':
      return 'Этот житель уже приглашён в этом месяце.';
    case 'limit':
      return `Лимит ${INVITE_LIMIT_PER_CYCLE} приглашений в этом месяце исчерпан.`;
    case 'unknown-business':
      return 'Бизнес не найден.';
    case 'not-open':
      return 'Бизнес закрыт или ещё строится — приглашать некуда.';
  }
}
