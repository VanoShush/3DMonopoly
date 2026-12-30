import {
  QUEST_STAGE_BRIDGE,
  QUEST_STAGE_CAPITAL,
  QUEST_STAGE_DONE,
  QUEST_STAGE_SPECIALTY,
} from '../data/quests';
import {
  TUTORIAL_COMPLETE,
  TUTORIAL_STEPS,
  TUTORIAL_WALK_DISTANCE,
  type TutorialStepDef,
} from '../data/tutorial';

export interface TutorialContext {
  questStage: number;
  ownedPlots: number;
  ownedBusinesses: number;
  walked: number;
}

export function tutorialStepDef(step: number): TutorialStepDef | null {
  if (!Number.isInteger(step) || step < 0 || step >= TUTORIAL_STEPS.length) {
    return null;
  }
  return TUTORIAL_STEPS[step];
}

export function isTutorialStepSatisfied(step: number, ctx: TutorialContext): boolean {
  switch (step) {
    case 0:
      return ctx.walked >= TUTORIAL_WALK_DISTANCE || ctx.questStage >= 1;
    case 1:
      return ctx.questStage >= 1;
    case 2:
      return ctx.questStage >= 2;
    case 3:
      return ctx.questStage >= QUEST_STAGE_SPECIALTY || ctx.ownedPlots >= 1;
    case 4:
      return ctx.ownedBusinesses >= 1 || ctx.questStage >= QUEST_STAGE_BRIDGE;
    case 5:
      return ctx.ownedBusinesses >= 2 || ctx.questStage >= QUEST_STAGE_CAPITAL;
    case 6:
      return ctx.questStage >= QUEST_STAGE_DONE;
    default:
      return step >= TUTORIAL_COMPLETE;
  }
}

export function resolveTutorialStep(currentStep: number, ctx: TutorialContext): number {
  const safe = Number.isFinite(currentStep)
    ? Math.max(0, Math.min(TUTORIAL_COMPLETE, Math.trunc(currentStep)))
    : 0;
  let step = safe;
  while (step < TUTORIAL_COMPLETE && isTutorialStepSatisfied(step, ctx)) {
    step += 1;
  }
  return step;
}

export function sanitizeTutorialStep(raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return TUTORIAL_COMPLETE;
  return Math.max(0, Math.min(TUTORIAL_COMPLETE, Math.round(raw)));
}
