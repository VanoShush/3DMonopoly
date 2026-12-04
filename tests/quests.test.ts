import { describe, expect, it } from 'vitest';
import { QUEST_REWARDS } from '../src/data/balance';
import {
  chooseWorkshop,
  completeFirstDeal,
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
