import { QUEST_REWARDS, WORKSHOP_RESTORE_COST } from '../data/balance';
import type { PlayerState } from '../data/types';

export type WorkshopChoice = 'restore' | 'sell';

export interface QuestResult {
  ok: boolean;
  player: PlayerState;
  reward: number;
  message: string;
  completed: boolean;
}

function clonePlayer(player: PlayerState): PlayerState {
  return structuredClone(player);
}

function noChange(player: PlayerState, message: string): QuestResult {
  return {
    ok: false,
    player,
    reward: 0,
    message,
    completed: false,
  };
}

export function talkToNikita(player: PlayerState): QuestResult {
  if (player.questStage !== 0) {
    return noChange(player, 'Никита уже рассказал всё, что знал.');
  }
  const next = clonePlayer(player);
  next.cash += QUEST_REWARDS.letter;
  next.questStage = 1;
  next.questFlags = { ...next.questFlags, letter: 'done' };
  return {
    ok: true,
    player: next,
    reward: QUEST_REWARDS.letter,
    message: `Никита передал письмо и задаток: $${QUEST_REWARDS.letter}.`,
    completed: true,
  };
}

export function chooseWorkshop(
  player: PlayerState,
  choice: WorkshopChoice,
): QuestResult {
  if (player.questStage !== 1) {
    return noChange(player, 'Сейчас мастерская не требует решения.');
  }
  const next = clonePlayer(player);
  if (choice === 'restore') {
    if (next.cash < WORKSHOP_RESTORE_COST) {
      return noChange(player, 'Не хватает денег на восстановление мастерской.');
    }
    next.cash -= WORKSHOP_RESTORE_COST;
    next.freeRoom = true;
    next.repairDiscount = true;
    next.questFlags = { ...next.questFlags, workshop: 'restore' };
    next.questStage = 2;
    return {
      ok: true,
      player: next,
      reward: 0,
      message: 'Мастерская восстановлена: есть где спать, ремонт дешевле на 10%.',
      completed: true,
    };
  }

  next.cash += QUEST_REWARDS.workshopSell;
  next.freeRoom = false;
  next.repairDiscount = false;
  next.questFlags = { ...next.questFlags, workshop: 'sell' };
  next.questStage = 2;
  return {
    ok: true,
    player: next,
    reward: QUEST_REWARDS.workshopSell,
    message: `Материалы проданы. Получено $${QUEST_REWARDS.workshopSell}.`,
    completed: true,
  };
}

export function completeFirstDeal(
  player: PlayerState,
  ownsPlot: boolean,
): QuestResult {
  if (player.questStage !== 2) {
    return noChange(player, 'Сначала нужно завершить предыдущий квест.');
  }
  if (!ownsPlot) {
    return noChange(player, 'Для квеста нужен хотя бы один купленный участок.');
  }
  const next = clonePlayer(player);
  next.cash += QUEST_REWARDS.firstDeal;
  next.freeLicense = true;
  next.questStage = 3;
  next.questFlags = { ...next.questFlags, firstDeal: 'done' };
  return {
    ok: true,
    player: next,
    reward: QUEST_REWARDS.firstDeal,
    message: `Сделка зарегистрирована. Награда $${QUEST_REWARDS.firstDeal} и бесплатная лицензия.`,
    completed: true,
  };
}

export function workshopFoodAvailable(
  player: PlayerState,
  cycle: number,
): boolean {
  if (player.questFlags.workshop !== 'restore') return false;
  return player.questFlags.workshopSnackCycle !== String(cycle);
}

export function markWorkshopSnack(player: PlayerState, cycle: number): PlayerState {
  const next = clonePlayer(player);
  next.questFlags = {
    ...next.questFlags,
    workshopSnackCycle: String(cycle),
  };
  return next;
}
