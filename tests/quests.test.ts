import { describe, expect, it } from 'vitest';
import { FINAL_CAPITAL_TARGET, QUEST_REWARDS } from '../src/data/balance';
import {
  activeQuest,
  LEGACY_QUEST_STAGE_MAP,
  QUESTS,
  QUEST_IDS,
  questIdForStage,
  resolveQuestStage,
} from '../src/data/quests';
import {
  chooseWorkshop,
  completeBridge,
  completeFirstDeal,
  completeFisherman,
  completeHandyman,
  completeLookout,
  completeMill,
  completeSecondBusiness,
  completeShepherd,
  completeSpecialty,
  completeTycoon,
  markWorkshopSnack,
  talkToNikita,
  workshopFoodAvailable,
} from '../src/systems/quests';
import { makeTestPlayer } from './fixtures';

describe('данные цепочки квестов', () => {
  it('содержит 12 квестов в линейном порядке', () => {
    expect(QUESTS).toHaveLength(12);
    expect(QUESTS.map((quest) => quest.id)).toEqual([...QUEST_IDS]);
    expect(activeQuest(3)?.id).toBe('specialty');
    expect(activeQuest(4)?.id).toBe('bridge');
    expect(activeQuest(5)?.id).toBe('fisherman');
    expect(activeQuest(6)?.id).toBe('shepherd');
    expect(activeQuest(7)?.id).toBe('mill');
    expect(activeQuest(8)?.id).toBe('lookout');
    expect(activeQuest(9)?.id).toBe('handyman');
    expect(activeQuest(10)?.id).toBe('second_business');
    expect(activeQuest(11)?.id).toBe('tycoon');
    expect(activeQuest(12)).toBeNull();
  });

  it('мигрирует старые числовые стадии 0–6', () => {
    expect(LEGACY_QUEST_STAGE_MAP).toEqual({ 0: 0, 1: 1, 2: 2, 3: 3, 4: 10, 5: 11, 6: 12 });
    expect(resolveQuestStage(undefined, 4)).toBe(10);
    expect(resolveQuestStage(undefined, 5)).toBe(11);
    expect(resolveQuestStage(undefined, 6)).toBe(12);
    expect(resolveQuestStage('bridge', 3)).toBe(4);
    expect(resolveQuestStage('done', 0)).toBe(12);
    expect(resolveQuestStage('unknown', 99)).toBe(12);
    expect(questIdForStage(4)).toBe('bridge');
    expect(questIdForStage(12)).toBe('done');
  });
});

describe('talkToNikita и мастерская', () => {
  it('выдаёт письмо и двигает стадию с id', () => {
    const player = makeTestPlayer({ cash: 500 });
    const result = talkToNikita(player);
    expect(result.ok).toBe(true);
    expect(result.player.cash).toBe(500 + QUEST_REWARDS.letter);
    expect(result.player.questStage).toBe(1);
    expect(result.player.questStageId).toBe('inheritance');
    expect(result.player.questFlags.letter).toBe('done');
    expect(talkToNikita(result.player).ok).toBe(false);
  });

  it('восстанавливает и продаёт мастерскую', () => {
    const restore = chooseWorkshop(makeTestPlayer({ cash: 1000, questStage: 1 }), 'restore');
    expect(restore.ok).toBe(true);
    expect(restore.player.cash).toBe(1000 - QUEST_REWARDS.workshopRestoreCost);
    expect(restore.player.freeRoom).toBe(true);
    expect(restore.player.repairDiscount).toBe(true);
    expect(restore.player.questStage).toBe(2);
    expect(restore.player.questStageId).toBe('first_deal');

    const poor = chooseWorkshop(makeTestPlayer({ cash: 100, questStage: 1 }), 'restore');
    expect(poor.ok).toBe(false);

    const sell = chooseWorkshop(makeTestPlayer({ cash: 100, questStage: 1 }), 'sell');
    expect(sell.ok).toBe(true);
    expect(sell.player.cash).toBe(100 + QUEST_REWARDS.workshopSell);
    expect(sell.player.freeRoom).toBe(false);
    expect(sell.player.repairDiscount).toBe(false);
    expect(sell.player.questStage).toBe(2);
    expect(chooseWorkshop(makeTestPlayer({ questStage: 2 }), 'sell').ok).toBe(false);
  });

  it('перекус в мастерской доступен раз в месяц после восстановления', () => {
    const player = makeTestPlayer({ questFlags: { workshop: 'restore' } });
    expect(workshopFoodAvailable(player, 4)).toBe(true);
    const marked = markWorkshopSnack(player, 4);
    expect(workshopFoodAvailable(marked, 4)).toBe(false);
    expect(workshopFoodAvailable(marked, 5)).toBe(true);
    expect(workshopFoodAvailable(makeTestPlayer({ questFlags: { workshop: 'sell' } }), 4)).toBe(false);
  });
});

describe('первая сделка и специальность', () => {
  it('даёт $700 и бесплатную лицензию', () => {
    const result = completeFirstDeal(makeTestPlayer({ cash: 400, questStage: 2 }), true);
    expect(result.ok).toBe(true);
    expect(result.player.cash).toBe(400 + QUEST_REWARDS.firstDeal);
    expect(result.player.freeLicense).toBe(true);
    expect(result.player.questStage).toBe(3);
    expect(result.player.questStageId).toBe('specialty');
    expect(result.message).toContain('Марины');
    expect(completeFirstDeal(makeTestPlayer({ questStage: 2 }), false).ok).toBe(false);
    expect(completeFirstDeal(makeTestPlayer({ questStage: 1 }), true).ok).toBe(false);
  });

  it('принимает пекарню или бар и открывает путешествие к мосту', () => {
    const bakery = completeSpecialty(makeTestPlayer({ cash: 500, questStage: 3 }), 'bakery');
    expect(bakery.ok).toBe(true);
    expect(bakery.player.cash).toBe(500 + QUEST_REWARDS.specialty);
    expect(bakery.player.questStage).toBe(4);
    expect(bakery.player.questStageId).toBe('bridge');
    expect(bakery.player.questFlags.specialty).toBe('bakery');
    for (const type of ['cafe', 'shop', 'hotel'] as const) {
      expect(completeSpecialty(makeTestPlayer({ questStage: 3 }), type).ok).toBe(false);
    }
  });
});

describe('квесты-путешествия', () => {
  it('проводит по цепочке мост → Семён → Тихон → мельница → смотровая → Фёдор', () => {
    let player = makeTestPlayer({ cash: 0, questStage: 4 });
    const steps = [
      [completeBridge, 350, 'bridge'],
      [completeFisherman, 400, 'fisherman'],
      [completeShepherd, 400, 'shepherd'],
      [completeMill, 400, 'mill'],
      [completeLookout, 450, 'lookout'],
      [completeHandyman, 350, 'handyman'],
    ] as const;
    for (const [complete, reward, flag] of steps) {
      const result = complete(player);
      expect(result.ok).toBe(true);
      expect(result.reward).toBe(reward);
      expect(result.player.cash).toBe(player.cash + reward);
      expect(result.player.questFlags[flag]).toBe('done');
      expect(result.player.questStage).toBe(player.questStage + 1);
      expect(result.player.questStageId).toBe(activeQuest(result.player.questStage)?.id ?? 'done');
      expect(complete(result.player).ok).toBe(false);
      player = result.player;
    }
    expect(player.questStage).toBe(10);
    expect(player.questStageId).toBe('second_business');
  });
});

describe('вторая точка и капитал', () => {
  it('принимает второй новый бизнес в любом порядке', () => {
    const afterBakery = completeSecondBusiness(
      makeTestPlayer({ cash: 100, questStage: 10, questFlags: { specialty: 'bakery' } }),
      'bar',
    );
    expect(afterBakery.ok).toBe(true);
    expect(afterBakery.player.cash).toBe(100 + QUEST_REWARDS.secondBusiness);
    expect(afterBakery.player.questStage).toBe(11);
    expect(afterBakery.player.questStageId).toBe('tycoon');
    expect(afterBakery.player.questFlags.secondBusiness).toBe('done');

    const afterBar = completeSecondBusiness(
      makeTestPlayer({ cash: 100, questStage: 10, questFlags: { specialty: 'bar' } }),
      'bakery',
    );
    expect(afterBar.ok).toBe(true);
    expect(afterBar.player.questStage).toBe(11);

    expect(
      completeSecondBusiness(
        makeTestPlayer({ questStage: 10, questFlags: { specialty: 'bakery' } }),
        'bakery',
      ).ok,
    ).toBe(false);
  });

  it('даёт награду за капитал на стадии 11 и завершает цепочку', () => {
    expect(completeTycoon(makeTestPlayer({ questStage: 10 }), 20000).ok).toBe(false);
    expect(completeTycoon(makeTestPlayer({ questStage: 11 }), FINAL_CAPITAL_TARGET - 1).ok).toBe(false);
    const rich = completeTycoon(makeTestPlayer({ cash: 100, questStage: 11 }), FINAL_CAPITAL_TARGET);
    expect(rich.ok).toBe(true);
    expect(rich.player.cash).toBe(100 + QUEST_REWARDS.tycoon);
    expect(rich.player.questStage).toBe(12);
    expect(rich.player.questStageId).toBe('done');
    expect(rich.player.questFlags.tycoon).toBe('done');
  });
});
