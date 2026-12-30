import {
  FINAL_CAPITAL_TARGET,
  QUEST_REWARDS,
  WORKSHOP_RESTORE_COST,
} from '../data/balance';
import {
  QUEST_STAGE_BRIDGE,
  QUEST_STAGE_CAPITAL,
  QUEST_STAGE_DONE,
  QUEST_STAGE_FISHERMAN,
  QUEST_STAGE_HANDYMAN,
  QUEST_STAGE_LOOKOUT,
  QUEST_STAGE_MILL,
  QUEST_STAGE_SECOND_BUSINESS,
  QUEST_STAGE_SHEPHERD,
  QUEST_STAGE_SPECIALTY,
  questIdForStage,
} from '../data/quests';
import type { BusinessType, PlayerState } from '../data/types';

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

function setStage(player: PlayerState, stage: number): void {
  player.questStage = stage;
  player.questStageId = questIdForStage(stage);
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

type SpecialtyBusiness = 'bakery' | 'bar';

function isSpecialtyBusiness(type: BusinessType): type is SpecialtyBusiness {
  return type === 'bakery' || type === 'bar';
}

export function talkToNikita(player: PlayerState): QuestResult {
  if (player.questStage !== 0) {
    return noChange(player, 'Никита уже рассказал всё, что знал.');
  }
  const next = clonePlayer(player);
  next.cash += QUEST_REWARDS.letter;
  setStage(next, 1);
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
    setStage(next, 2);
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
  setStage(next, 2);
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
  setStage(next, 3);
  next.questFlags = { ...next.questFlags, firstDeal: 'done' };
  return {
    ok: true,
    player: next,
    reward: QUEST_REWARDS.firstDeal,
    message: `Сделка зарегистрирована. Награда $${QUEST_REWARDS.firstDeal} и бесплатная лицензия — заберите её у Марины на площади.`,
    completed: true,
  };
}

export function completeSpecialty(
  player: PlayerState,
  type: BusinessType,
): QuestResult {
  if (player.questStage !== QUEST_STAGE_SPECIALTY) {
    return noChange(player, 'Сейчас этот квест не активен.');
  }
  if (!isSpecialtyBusiness(type)) {
    return noChange(player, 'Для квеста нужна пекарня или бар.');
  }
  const next = clonePlayer(player);
  next.cash += QUEST_REWARDS.specialty;
  setStage(next, QUEST_STAGE_BRIDGE);
  next.questFlags = { ...next.questFlags, specialty: type };
  return {
    ok: true,
    player: next,
    reward: QUEST_REWARDS.specialty,
    message: `Новый бизнес построен. Награда $${QUEST_REWARDS.specialty}.`,
    completed: true,
  };
}

function completeTravelQuest(
  player: PlayerState,
  expectedStage: number,
  reward: number,
  flag: string,
  message: string,
): QuestResult {
  if (player.questStage !== expectedStage) {
    return noChange(player, 'Сейчас этот квест не активен.');
  }
  const next = clonePlayer(player);
  next.cash += reward;
  setStage(next, expectedStage + 1);
  next.questFlags = { ...next.questFlags, [flag]: 'done' };
  return { ok: true, player: next, reward, message, completed: true };
}

export function completeBridge(player: PlayerState): QuestResult {
  return completeTravelQuest(
    player,
    QUEST_STAGE_BRIDGE,
    QUEST_REWARDS.bridge,
    'bridge',
    `Мост перейдён. Награда $${QUEST_REWARDS.bridge}.`,
  );
}

export function completeFisherman(player: PlayerState): QuestResult {
  return completeTravelQuest(
    player,
    QUEST_STAGE_FISHERMAN,
    QUEST_REWARDS.fisherman,
    'fisherman',
    `Семён обещал рассказать о вашем заведении. Награда $${QUEST_REWARDS.fisherman}.`,
  );
}

export function completeShepherd(player: PlayerState): QuestResult {
  return completeTravelQuest(
    player,
    QUEST_STAGE_SHEPHERD,
    QUEST_REWARDS.shepherd,
    'shepherd',
    `Тихон обещал заглянуть с пастухами. Награда $${QUEST_REWARDS.shepherd}.`,
  );
}

export function completeMill(player: PlayerState): QuestResult {
  return completeTravelQuest(
    player,
    QUEST_STAGE_MILL,
    QUEST_REWARDS.mill,
    'mill',
    `Старая мельница осмотрена. Награда $${QUEST_REWARDS.mill}.`,
  );
}

export function completeLookout(player: PlayerState): QuestResult {
  return completeTravelQuest(
    player,
    QUEST_STAGE_LOOKOUT,
    QUEST_REWARDS.lookout,
    'lookout',
    `Со смотровой площадки видна вся долина. Награда $${QUEST_REWARDS.lookout}.`,
  );
}

export function completeHandyman(player: PlayerState): QuestResult {
  return completeTravelQuest(
    player,
    QUEST_STAGE_HANDYMAN,
    QUEST_REWARDS.handyman,
    'handyman',
    `Фёдор дал доброе напутствие. Награда $${QUEST_REWARDS.handyman}.`,
  );
}

export function completeSecondBusiness(
  player: PlayerState,
  type: BusinessType,
): QuestResult {
  if (player.questStage !== QUEST_STAGE_SECOND_BUSINESS) {
    return noChange(player, 'Сейчас этот квест не активен.');
  }
  const first = player.questFlags.specialty;
  if (first !== 'bakery' && first !== 'bar') {
    return noChange(player, 'Сначала постройте пекарню или бар.');
  }
  if (!isSpecialtyBusiness(type)) {
    return noChange(player, 'Для квеста нужен второй новый бизнес.');
  }
  if (type === first) {
    return noChange(
      player,
      'Нужен второй новый бизнес: постройте бар после пекарни или пекарню после бара.',
    );
  }
  const next = clonePlayer(player);
  next.cash += QUEST_REWARDS.secondBusiness;
  setStage(next, QUEST_STAGE_CAPITAL);
  next.questFlags = { ...next.questFlags, secondBusiness: 'done' };
  return {
    ok: true,
    player: next,
    reward: QUEST_REWARDS.secondBusiness,
    message: `Вторая точка открыта. Награда $${QUEST_REWARDS.secondBusiness}.`,
    completed: true,
  };
}

export function completeTycoon(
  player: PlayerState,
  capital: number,
): QuestResult {
  if (player.questStage !== QUEST_STAGE_CAPITAL) {
    return noChange(player, 'Квест на капитал ещё не активен.');
  }
  if (capital < FINAL_CAPITAL_TARGET) {
    return noChange(
      player,
      `Нужен капитал $${FINAL_CAPITAL_TARGET}. Сейчас: $${Math.round(capital)}.`,
    );
  }
  const next = clonePlayer(player);
  next.cash += QUEST_REWARDS.tycoon;
  setStage(next, QUEST_STAGE_DONE);
  next.questFlags = { ...next.questFlags, tycoon: 'done' };
  return {
    ok: true,
    player: next,
    reward: QUEST_REWARDS.tycoon,
    message: `Капитал $${FINAL_CAPITAL_TARGET} достигнут. Награда $${QUEST_REWARDS.tycoon}.`,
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
