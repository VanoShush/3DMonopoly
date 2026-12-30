import type { CutsceneKind, CutsceneState } from './types';

/** Длительность затемнения в начале и в конце сценки, секунды. */
export const CUTSCENE_FADE = 0.4;
export const EAT_SCENE_SECONDS = 6.4;
export const SLEEP_SCENE_SECONDS = 6.8;
/** Подземная точка, где собирается диорама спальни (вне видимости из мира). */
export const SLEEP_STAGE_ORIGIN = { x: 0, y: -46, z: -100 } as const;

export interface CutsceneCopy {
  title: string;
  reward: string;
}

type EatPlace = 'npc-cafe' | 'own-cafe' | 'workshop';
type SleepPlace = 'npc-hotel' | 'own-hotel' | 'workshop';

export function cutsceneDuration(kind: CutsceneKind): number {
  return kind === 'eat' ? EAT_SCENE_SECONDS : SLEEP_SCENE_SECONDS;
}

export function makeEatCutscene(
  place: EatPlace,
  variant: 'snack' | 'meal' | 'tea',
  plotId?: string,
): Omit<CutsceneState, 'id'> {
  return { kind: 'eat', place, variant, plotId, sleepEnergy: null };
}

export function makeSleepCutscene(
  place: SleepPlace,
  sleepEnergy: number,
  plotId?: string,
): Omit<CutsceneState, 'id'> {
  return {
    kind: 'sleep',
    place,
    variant: place === 'workshop' ? 'bunk' : 'bed',
    plotId,
    sleepEnergy,
  };
}

export function cutsceneCopy(
  cutscene: Pick<CutsceneState, 'kind' | 'place' | 'variant'>,
): CutsceneCopy {
  if (cutscene.kind === 'eat') {
    if (cutscene.place === 'npc-cafe') {
      return cutscene.variant === 'meal'
        ? { title: 'Обед в кафе «Ключ»', reward: 'Голод +100' }
        : { title: 'Перекус в кафе «Ключ»', reward: 'Голод +50' };
    }
    if (cutscene.place === 'own-cafe') {
      return cutscene.variant === 'meal'
        ? {
            title: 'Обед в своей кофейне',
            reward: 'Голод +100 · оплата вернулась в выручку',
          }
        : {
            title: 'Перекус в своей кофейне',
            reward: 'Голод +50 · оплата вернулась в выручку',
          };
    }
    return { title: 'Чай с бутербродом в мастерской', reward: 'Голод +30' };
  }
  if (cutscene.place === 'npc-hotel') {
    return { title: 'Ночь в отеле «Тихий»', reward: 'Энергия 100 · месяц завершён' };
  }
  if (cutscene.place === 'own-hotel') {
    return { title: 'Ночь в своём отеле', reward: 'Энергия 100 · месяц завершён' };
  }
  return { title: 'Ночлег в мастерской', reward: 'Энергия +60 · месяц завершён' };
}
