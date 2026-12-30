import { describe, expect, it } from 'vitest';
import type { PlayerState, Settings } from '../src/data/types';
import {
  DEFAULT_SETTINGS,
  hydratePlayer,
  makePlayer,
  sanitizeSettings,
} from '../src/store/gameStore';

describe('sanitizeSettings и миграция настроек', () => {
  it('добивает старые настройки громкостью музыки и обучением', () => {
    const legacy = { sensitivity: 1.5, volume: 0.2, quality: 'low' } as Partial<Settings>;
    expect(sanitizeSettings(legacy)).toEqual({
      sensitivity: 1.5,
      volume: 0.2,
      musicVolume: 0.4,
      quality: 'low',
      tutorialEnabled: true,
      cutscenes: true,
    });
  });

  it('ограничивает громкости и чувствительность допустимыми диапазонами', () => {
    const result = sanitizeSettings({
      sensitivity: 99,
      volume: -2,
      musicVolume: 7,
      quality: 'high',
      tutorialEnabled: true,
    });
    expect(result).toEqual({
      sensitivity: 2.5,
      volume: 0,
      musicVolume: 1,
      quality: 'high',
      tutorialEnabled: true,
      cutscenes: true,
    });

    const low = sanitizeSettings({ sensitivity: 0.01, volume: 4, musicVolume: -1 });
    expect(low.sensitivity).toBe(0.25);
    expect(low.volume).toBe(1);
    expect(low.musicVolume).toBe(0);
  });

  it('сохраняет отключённые подсказки и превращает мусор в значения по умолчанию', () => {
    expect(sanitizeSettings({ tutorialEnabled: false }).tutorialEnabled).toBe(false);
    expect(
      sanitizeSettings({ tutorialEnabled: 'нет' as unknown as boolean }).tutorialEnabled,
    ).toBe(true);
    expect(sanitizeSettings({ cutscenes: false }).cutscenes).toBe(false);
    expect(
      sanitizeSettings({ cutscenes: 'нет' as unknown as boolean }).cutscenes,
    ).toBe(true);
    expect(
      sanitizeSettings({ musicVolume: Number.NaN, volume: Infinity }).musicVolume,
    ).toBe(0.4);
    expect(sanitizeSettings({ musicVolume: Number.NaN, volume: Infinity }).volume).toBe(0.45);
  });

  it('DEFAULT_SETTINGS содержит все шесть полей', () => {
    expect(DEFAULT_SETTINGS).toEqual({
      sensitivity: 1,
      volume: 0.45,
      musicVolume: 0.4,
      quality: 'medium',
      tutorialEnabled: true,
      cutscenes: true,
    });
  });
});

describe('hydratePlayer и новые поля игрока', () => {
  const legacyPlayer = {
    id: 'player',
    name: 'Старый',
    character: 'male',
    cash: 5000,
    ap: 3,
    health: 80,
    hunger: 70,
    energy: 60,
    x: 0,
    z: -84,
    yaw: Math.PI,
    questStage: 4,
    questFlags: {},
    freeLicense: false,
    freeRoom: false,
    repairDiscount: false,
    workedCycle: null,
    deaths: 1,
  } as unknown as PlayerState;

  it('старый снимок без полей обучения и рекламы получает обучение пройденным', () => {
    const hydrated = hydratePlayer(legacyPlayer);
    expect(hydrated.tutorialStep).toBe(7);
    expect(hydrated.rewardedAdCycle).toBeNull();
    expect(hydrated.cash).toBe(5000);
    expect(hydrated.questStage).toBe(10);
    expect(hydrated.questStageId).toBe('second_business');
    expect(hydrated.licenses).toBe(0);
    expect(hydrated.workshopSleep).toEqual({ year: 0, count: 0 });
  });

  it('новый игрок начинает с нулевого шага обучения и без рекламного лимита', () => {
    const player = makePlayer({ name: 'Новичок', character: 'female', deathMode: 'soft', years: 2 });
    expect(player.tutorialStep).toBe(0);
    expect(player.rewardedAdCycle).toBeNull();
    expect(player.name).toBe('Новичок');
  });

  it('гидратация сохраняет валидные значения и чистит мусор', () => {
    const hydrated = hydratePlayer({
      ...legacyPlayer,
      tutorialStep: 2,
      rewardedAdCycle: 5,
    });
    expect(hydrated.tutorialStep).toBe(2);
    expect(hydrated.rewardedAdCycle).toBe(5);

    const garbage = hydratePlayer({
      ...legacyPlayer,
      tutorialStep: 'abc',
      rewardedAdCycle: 'нет',
    } as unknown as PlayerState);
    expect(garbage.tutorialStep).toBe(7);
    expect(garbage.rewardedAdCycle).toBeNull();

    const rich = hydratePlayer({
      ...legacyPlayer,
      licenses: 2,
      workshopSleep: { year: 1, count: 1 },
      questStageId: 'lookout',
      questStage: 8,
    });
    expect(rich.licenses).toBe(2);
    expect(rich.workshopSleep).toEqual({ year: 1, count: 1 });
    expect(rich.questStage).toBe(8);
    expect(rich.questStageId).toBe('lookout');
  });
});
