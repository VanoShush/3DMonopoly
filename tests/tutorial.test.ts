import { describe, expect, it } from 'vitest';
import {
  TUTORIAL_COMPLETE,
  TUTORIAL_STEPS,
  TUTORIAL_WALK_DISTANCE,
} from '../src/data/tutorial';
import type { PlayerState } from '../src/data/types';
import {
  isTutorialStepSatisfied,
  resolveTutorialStep,
  sanitizeTutorialStep,
  tutorialStepDef,
  type TutorialContext,
} from '../src/systems/tutorial';
import { hydratePlayer } from '../src/store/gameStore';

function ctx(overrides: Partial<TutorialContext> = {}): TutorialContext {
  return {
    questStage: 0,
    ownedPlots: 0,
    ownedBusinesses: 0,
    walked: 0,
    ...overrides,
  };
}

describe('данные обучения', () => {
  it('содержит ровно 7 шагов в правильном порядке', () => {
    expect(TUTORIAL_STEPS).toHaveLength(7);
    expect(TUTORIAL_STEPS.map((step) => step.id)).toEqual([
      'move',
      'talk_nikita',
      'workshop',
      'first_plot',
      'first_business',
      'second_business',
      'capital',
    ]);
    for (const step of TUTORIAL_STEPS) {
      expect(step.title.trim().length).toBeGreaterThan(0);
      expect(step.text.trim().length).toBeGreaterThan(0);
    }
    expect(TUTORIAL_COMPLETE).toBe(7);
    expect(TUTORIAL_WALK_DISTANCE).toBe(5);
  });

  it('шаг second_business рассказывает про промоутера и доски объявлений', () => {
    const step = TUTORIAL_STEPS.find((item) => item.id === 'second_business');
    expect(step?.text).toContain('промоутер');
    expect(step?.text.toLowerCase()).toContain('доск');
  });

  it('tutorialStepDef возвращает шаг или null', () => {
    expect(tutorialStepDef(0)?.id).toBe('move');
    expect(tutorialStepDef(6)?.id).toBe('capital');
    expect(tutorialStepDef(7)).toBeNull();
    expect(tutorialStepDef(-1)).toBeNull();
  });
});

describe('условия шагов обучения', () => {
  it('шаг move завершается после 5 м ходьбы или квеста Никиты', () => {
    expect(isTutorialStepSatisfied(0, ctx({ walked: 4.9 }))).toBe(false);
    expect(isTutorialStepSatisfied(0, ctx({ walked: 5 }))).toBe(true);
    expect(isTutorialStepSatisfied(0, ctx({ questStage: 1 }))).toBe(true);
  });

  it('остальные шаги следуют прогрессу квестов, участков и бизнесов', () => {
    expect(isTutorialStepSatisfied(1, ctx({ questStage: 0 }))).toBe(false);
    expect(isTutorialStepSatisfied(1, ctx({ questStage: 1 }))).toBe(true);
    expect(isTutorialStepSatisfied(2, ctx({ questStage: 1 }))).toBe(false);
    expect(isTutorialStepSatisfied(2, ctx({ questStage: 2 }))).toBe(true);
    expect(isTutorialStepSatisfied(3, ctx({ questStage: 2 }))).toBe(false);
    expect(isTutorialStepSatisfied(3, ctx({ questStage: 3 }))).toBe(true);
    expect(isTutorialStepSatisfied(3, ctx({ ownedPlots: 1 }))).toBe(true);
    expect(isTutorialStepSatisfied(4, ctx({ questStage: 3 }))).toBe(false);
    expect(isTutorialStepSatisfied(4, ctx({ questStage: 4 }))).toBe(true);
    expect(isTutorialStepSatisfied(4, ctx({ ownedBusinesses: 1 }))).toBe(true);
    expect(isTutorialStepSatisfied(5, ctx({ ownedBusinesses: 1 }))).toBe(false);
    expect(isTutorialStepSatisfied(5, ctx({ ownedBusinesses: 2 }))).toBe(true);
    expect(isTutorialStepSatisfied(5, ctx({ ownedBusinesses: 1, questStage: 10 }))).toBe(false);
    expect(isTutorialStepSatisfied(5, ctx({ ownedBusinesses: 1, questStage: 11 }))).toBe(true);
    expect(isTutorialStepSatisfied(6, ctx({ questStage: 11 }))).toBe(false);
    expect(isTutorialStepSatisfied(6, ctx({ questStage: 12 }))).toBe(true);
  });
});

describe('resolveTutorialStep', () => {
  it('с нулевым контекстом остаётся на первом шаге', () => {
    expect(resolveTutorialStep(0, ctx())).toBe(0);
    expect(resolveTutorialStep(3, ctx())).toBe(3);
  });

  it('автоматически пропускает уже выполненные шаги', () => {
    expect(resolveTutorialStep(0, ctx({ questStage: 1 }))).toBe(2);
    expect(resolveTutorialStep(0, ctx({ questStage: 2, ownedPlots: 0 }))).toBe(3);
    expect(resolveTutorialStep(0, ctx({ ownedPlots: 1, questStage: 3 }))).toBe(4);
    expect(resolveTutorialStep(0, ctx({ ownedBusinesses: 1, questStage: 3 }))).toBe(5);
    expect(resolveTutorialStep(0, ctx({ ownedBusinesses: 2, questStage: 4 }))).toBe(6);
    expect(resolveTutorialStep(0, ctx({ questStage: 12 }))).toBe(7);
  });

  it('ходьба на 5 м переводит с шага move на talk_nikita, 4.9 м — нет', () => {
    expect(resolveTutorialStep(0, ctx({ walked: 5 }))).toBe(1);
    expect(resolveTutorialStep(0, ctx({ walked: 4.9 }))).toBe(0);
  });

  it('шаг capital не завершается при questStage 11', () => {
    expect(resolveTutorialStep(6, ctx({ questStage: 11 }))).toBe(6);
    expect(resolveTutorialStep(5, ctx({ questStage: 11 }))).toBe(6);
  });

  it('после шага 6 возвращает TUTORIAL_COMPLETE', () => {
    expect(resolveTutorialStep(7, ctx())).toBe(7);
    expect(resolveTutorialStep(0, ctx({ questStage: 12 }))).toBe(TUTORIAL_COMPLETE);
  });
});

describe('sanitizeTutorialStep и миграция сейва', () => {
  it('отсутствующее или нечисловое значение считается пройденным обучением', () => {
    expect(sanitizeTutorialStep(undefined)).toBe(7);
    expect(sanitizeTutorialStep(null)).toBe(7);
    expect(sanitizeTutorialStep('abc')).toBe(7);
    expect(sanitizeTutorialStep(Number.NaN)).toBe(7);
    expect(sanitizeTutorialStep(Number.POSITIVE_INFINITY)).toBe(7);
  });

  it('числа округляются и ограничиваются диапазоном 0..7', () => {
    expect(sanitizeTutorialStep(0)).toBe(0);
    expect(sanitizeTutorialStep(7)).toBe(7);
    expect(sanitizeTutorialStep(-3)).toBe(0);
    expect(sanitizeTutorialStep(99)).toBe(7);
    expect(sanitizeTutorialStep(2.6)).toBe(3);
  });

  it('hydratePlayer для старого снимка помечает обучение пройденным', () => {
    const legacy = {
      id: 'player',
      name: 'Старый',
      character: 'male',
      cash: 1000,
      ap: 2,
      health: 100,
      hunger: 100,
      energy: 100,
      x: 0,
      z: -84,
      yaw: 0,
      questStage: 3,
      questFlags: {},
      freeLicense: false,
      freeRoom: false,
      repairDiscount: false,
      workedCycle: null,
      deaths: 0,
    } as unknown as PlayerState;
    const hydrated = hydratePlayer(legacy);
    expect(hydrated.tutorialStep).toBe(TUTORIAL_COMPLETE);
    expect(hydrated.rewardedAdCycle).toBeNull();
    expect(hydrated.questStageId).toBe('specialty');
  });
});
