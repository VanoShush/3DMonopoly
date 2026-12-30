import { describe, expect, it } from 'vitest';
import {
  CUTSCENE_FADE,
  EAT_SCENE_SECONDS,
  SLEEP_SCENE_SECONDS,
  cutsceneCopy,
  cutsceneDuration,
  makeEatCutscene,
  makeSleepCutscene,
} from '../src/data/cutscenes';

describe('данные сценок', () => {
  it('тайминги согласованы', () => {
    expect(CUTSCENE_FADE).toBeGreaterThan(0);
    expect(CUTSCENE_FADE * 2).toBeLessThan(EAT_SCENE_SECONDS);
    expect(CUTSCENE_FADE * 2).toBeLessThan(SLEEP_SCENE_SECONDS);
    expect(cutsceneDuration('eat')).toBe(EAT_SCENE_SECONDS);
    expect(cutsceneDuration('sleep')).toBe(SLEEP_SCENE_SECONDS);
  });

  it('подписи еды зависят от места и блюда', () => {
    expect(cutsceneCopy(makeEatCutscene('npc-cafe', 'snack'))).toEqual({
      title: 'Перекус в кафе «Ключ»',
      reward: 'Голод +50',
    });
    expect(cutsceneCopy(makeEatCutscene('npc-cafe', 'meal'))).toEqual({
      title: 'Обед в кафе «Ключ»',
      reward: 'Голод +100',
    });
    expect(cutsceneCopy(makeEatCutscene('own-cafe', 'meal', 'p0'))).toEqual({
      title: 'Обед в своей кофейне',
      reward: 'Голод +100 · оплата вернулась в выручку',
    });
    expect(cutsceneCopy(makeEatCutscene('workshop', 'tea'))).toEqual({
      title: 'Чай с бутербродом в мастерской',
      reward: 'Голод +30',
    });
  });

  it('подписи ночёвки зависят от места', () => {
    expect(cutsceneCopy(makeSleepCutscene('npc-hotel', 100))).toEqual({
      title: 'Ночь в отеле «Тихий»',
      reward: 'Энергия 100 · месяц завершён',
    });
    expect(cutsceneCopy(makeSleepCutscene('own-hotel', 100, 'p0'))).toEqual({
      title: 'Ночь в своём отеле',
      reward: 'Энергия 100 · месяц завершён',
    });
    expect(cutsceneCopy(makeSleepCutscene('workshop', 60))).toEqual({
      title: 'Ночлег в мастерской',
      reward: 'Энергия +60 · месяц завершён',
    });
  });

  it('фабрики заполняют вариант, энергию и plotId', () => {
    expect(makeEatCutscene('own-cafe', 'snack', 'p1')).toEqual({
      kind: 'eat',
      place: 'own-cafe',
      variant: 'snack',
      plotId: 'p1',
      sleepEnergy: null,
    });
    expect(makeSleepCutscene('workshop', 70)).toEqual({
      kind: 'sleep',
      place: 'workshop',
      variant: 'bunk',
      plotId: undefined,
      sleepEnergy: 70,
    });
    expect(makeSleepCutscene('own-hotel', 100, 'p2')).toMatchObject({
      variant: 'bed',
      plotId: 'p2',
      sleepEnergy: 100,
    });
    expect(makeEatCutscene('workshop', 'tea').variant).toBe('tea');
  });
});
