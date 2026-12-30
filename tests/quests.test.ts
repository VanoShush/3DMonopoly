import { describe, expect, it } from 'vitest';
import { FINAL_CAPITAL_TARGET, QUEST_REWARDS } from '../src/data/balance';
import { activeQuest } from '../src/data/quests';
import {
  chooseWorkshop,
  completeFirstDeal,
  completeSecondBusiness,
  completeSpecialty,
  completeTycoon,
  markWorkshopSnack,
  talkToNikita,
  workshopFoodAvailable,
} from '../src/systems/quests';
import { makeTestPlayer } from './fixtures';

describe('talkToNikita', () => {
  it('gives the letter reward and advances to stage 1', () => {
    const player = makeTestPlayer({ cash: 500 });
    const result = talkToNikita(player);

    expect(result.ok).toBe(true);
    expect(result.completed).toBe(true);
    expect(result.reward).toBe(QUEST_REWARDS.letter);
    expect(result.player.cash).toBe(500 + QUEST_REWARDS.letter);
    expect(result.player.questStage).toBe(1);
    expect(result.player.questFlags.letter).toBe('done');
    expect(player.cash).toBe(500);
    expect(player.questStage).toBe(0);
  });

  it('does nothing after the letter has been received', () => {
    const player = makeTestPlayer({ questStage: 1 });
    const result = talkToNikita(player);
    expect(result.ok).toBe(false);
    expect(result.player).toBe(player);
    expect(result.message).toContain('уже рассказал');
  });
});

describe('chooseWorkshop', () => {
  it('restores the workshop for cash and grants its perks', () => {
    const player = makeTestPlayer({ cash: 1000, questStage: 1 });
    const result = chooseWorkshop(player, 'restore');

    expect(result.ok).toBe(true);
    expect(result.player.cash).toBe(1000 - QUEST_REWARDS.workshopRestoreCost);
    expect(result.player.freeRoom).toBe(true);
    expect(result.player.repairDiscount).toBe(true);
    expect(result.player.questFlags.workshop).toBe('restore');
    expect(result.player.questStage).toBe(2);
  });

  it('refuses restoration without enough cash', () => {
    const player = makeTestPlayer({ cash: 100, questStage: 1 });
    const result = chooseWorkshop(player, 'restore');

    expect(result.ok).toBe(false);
    expect(result.player).toBe(player);
    expect(result.message).toContain('Не хватает денег');
  });

  it('sells the workshop materials and advances', () => {
    const player = makeTestPlayer({ cash: 100, questStage: 1 });
    const result = chooseWorkshop(player, 'sell');

    expect(result.ok).toBe(true);
    expect(result.player.cash).toBe(100 + QUEST_REWARDS.workshopSell);
    expect(result.player.freeRoom).toBe(false);
    expect(result.player.repairDiscount).toBe(false);
    expect(result.player.questFlags.workshop).toBe('sell');
    expect(result.player.questStage).toBe(2);
  });

  it('only allows the choice during stage 1', () => {
    const player = makeTestPlayer({ questStage: 2 });
    const result = chooseWorkshop(player, 'sell');
    expect(result.ok).toBe(false);
    expect(result.player).toBe(player);
  });
});

describe('completeFirstDeal', () => {
  it('rewards the first owned plot with cash and a free license', () => {
    const player = makeTestPlayer({ cash: 400, questStage: 2 });
    const result = completeFirstDeal(player, true);

    expect(result.ok).toBe(true);
    expect(result.player.cash).toBe(400 + QUEST_REWARDS.firstDeal);
    expect(result.player.freeLicense).toBe(true);
    expect(result.player.questFlags.firstDeal).toBe('done');
    expect(result.player.questStage).toBe(3);
    expect(result.message).toContain('Марины');
  });

  it('requires a plot and the correct stage', () => {
    const noPlot = completeFirstDeal(makeTestPlayer({ questStage: 2 }), false);
    expect(noPlot.ok).toBe(false);
    expect(noPlot.message).toContain('участок');

    const wrongStage = completeFirstDeal(
      makeTestPlayer({ questStage: 1 }),
      true,
    );
    expect(wrongStage.ok).toBe(false);
    expect(wrongStage.message).toContain('предыдущий квест');
  });
});

describe('workshop snacks', () => {
  it('are available once per cycle after restoration', () => {
    const player = makeTestPlayer({
      questStage: 2,
      questFlags: { workshop: 'restore' },
    });
    expect(workshopFoodAvailable(player, 4)).toBe(true);

    const marked = markWorkshopSnack(player, 4);
    expect(workshopFoodAvailable(marked, 4)).toBe(false);
    expect(workshopFoodAvailable(marked, 5)).toBe(true);
    expect(player.questFlags.workshopSnackCycle).toBeUndefined();
  });

  it('are unavailable when the workshop was sold or not visited', () => {
    expect(
      workshopFoodAvailable(
        makeTestPlayer({ questFlags: { workshop: 'sell' } }),
        4,
      ),
    ).toBe(false);
    expect(workshopFoodAvailable(makeTestPlayer(), 4)).toBe(false);
  });
});

describe('квесты 3–5', () => {
  it('принимает пекарню или бар на стадии 3 и платит $1 200', () => {
    const bakery = completeSpecialty(
      makeTestPlayer({ cash: 500, questStage: 3 }),
      'bakery',
    );
    expect(bakery.ok).toBe(true);
    expect(bakery.player.cash).toBe(500 + QUEST_REWARDS.specialty);
    expect(bakery.player.questStage).toBe(4);
    expect(bakery.player.questFlags.specialty).toBe('bakery');

    const bar = completeSpecialty(
      makeTestPlayer({ cash: 500, questStage: 3 }),
      'bar',
    );
    expect(bar.ok).toBe(true);
    expect(bar.player.questFlags.specialty).toBe('bar');
    expect(bar.player.questStage).toBe(4);
  });

  it('не двигает квест от кофейни, магазина или отеля', () => {
    for (const type of ['cafe', 'shop', 'hotel'] as const) {
      const result = completeSpecialty(
        makeTestPlayer({ questStage: 3 }),
        type,
      );
      expect(result.ok).toBe(false);
      expect(result.player.questStage).toBe(3);
    }
  });

  it('принимает второй новый бизнес в любом порядке', () => {
    const afterBakery = completeSecondBusiness(
      makeTestPlayer({
        cash: 100,
        questStage: 4,
        questFlags: { specialty: 'bakery' },
      }),
      'bar',
    );
    expect(afterBakery.ok).toBe(true);
    expect(afterBakery.player.cash).toBe(100 + QUEST_REWARDS.secondBusiness);
    expect(afterBakery.player.questStage).toBe(5);
    expect(afterBakery.player.questFlags.secondBusiness).toBe('done');

    const afterBar = completeSecondBusiness(
      makeTestPlayer({
        cash: 100,
        questStage: 4,
        questFlags: { specialty: 'bar' },
      }),
      'bakery',
    );
    expect(afterBar.ok).toBe(true);
    expect(afterBar.player.questStage).toBe(5);
  });

  it('не принимает повторную стройку того же типа', () => {
    const result = completeSecondBusiness(
      makeTestPlayer({
        questStage: 4,
        questFlags: { specialty: 'bakery' },
      }),
      'bakery',
    );
    expect(result.ok).toBe(false);
    expect(result.player.questStage).toBe(4);
    expect(result.message).toContain('второй');
  });

  it('даёт награду за капитал только на стадии 5 и при $10 000', () => {
    const early = completeTycoon(
      makeTestPlayer({ questStage: 4 }),
      20000,
    );
    expect(early.ok).toBe(false);

    const poor = completeTycoon(
      makeTestPlayer({ cash: 100, questStage: 5 }),
      FINAL_CAPITAL_TARGET - 1,
    );
    expect(poor.ok).toBe(false);
    expect(poor.player.questStage).toBe(5);

    const rich = completeTycoon(
      makeTestPlayer({ cash: 100, questStage: 5 }),
      FINAL_CAPITAL_TARGET,
    );
    expect(rich.ok).toBe(true);
    expect(rich.player.cash).toBe(100 + QUEST_REWARDS.tycoon);
    expect(rich.player.questStage).toBe(6);
    expect(rich.player.questFlags.tycoon).toBe('done');
  });

  it('показывает старый сейв на стадии 3 как новый квест', () => {
    expect(activeQuest(3)?.id).toBe('specialty');
    expect(activeQuest(4)?.id).toBe('second_business');
    expect(activeQuest(5)?.id).toBe('tycoon');
  });
});
