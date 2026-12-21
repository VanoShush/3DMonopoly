import { describe, expect, it } from 'vitest';
import { CYCLE_SECONDS } from '../src/data/balance';
import {
  MUSIC_BPM,
  MUSIC_STEP_COUNT,
  MusicPlayer,
  buildMusicBars,
  moodAllowsMelody,
  musicDuckFactor,
  musicMood,
  musicMoodGain,
  musicTargetGain,
} from '../src/systems/music';

describe('настроение музыки', () => {
  it('в меню и на экране смерти звучит тема меню', () => {
    expect(musicMood('menu', 0)).toBe('menu');
    expect(musicMood('menu', CYCLE_SECONDS * 0.8)).toBe('menu');
    expect(musicMood('death', 0)).toBe('menu');
  });

  it('в игре настроение следует за временем суток', () => {
    expect(musicMood('game', 0)).toBe('day');
    expect(musicMood('game', CYCLE_SECONDS * 0.17)).toBe('day');
    expect(musicMood('game', CYCLE_SECONDS * 0.4)).toBe('day');
    expect(musicMood('game', CYCLE_SECONDS * 0.5)).toBe('evening');
    expect(musicMood('game', CYCLE_SECONDS * 0.61)).toBe('evening');
    expect(musicMood('game', CYCLE_SECONDS * 0.62)).toBe('night');
    expect(musicMood('game', CYCLE_SECONDS * 0.8)).toBe('night');
  });

  it('ночью музыка тише, чем вечером, а вечером тише, чем днём', () => {
    expect(musicMoodGain('night')).toBeLessThan(musicMoodGain('evening'));
    expect(musicMoodGain('evening')).toBeLessThan(musicMoodGain('day'));
    expect(musicMoodGain('day')).toBe(1);
    expect(musicMoodGain('menu')).toBe(1);
  });

  it('открытая панель приглушает музыку', () => {
    expect(musicDuckFactor(true)).toBeLessThan(musicDuckFactor(false));
    expect(musicDuckFactor(false)).toBe(1);
    expect(musicDuckFactor(true)).toBeGreaterThan(0);
  });

  it('итоговая громкость учитывает настроение, приглушение и ограничена', () => {
    expect(musicTargetGain(0.4, 'day', false)).toBeCloseTo(0.4);
    expect(musicTargetGain(0.4, 'night', false)).toBeCloseTo(0.4 * 0.55);
    expect(musicTargetGain(0.4, 'day', true)).toBeCloseTo(0.4 * 0.35);
    expect(musicTargetGain(0, 'day', false)).toBe(0);
    expect(musicTargetGain(5, 'day', false)).toBe(1);
    expect(musicTargetGain(-1, 'day', false)).toBe(0);
  });

  it('мелодия отключается ночью', () => {
    expect(moodAllowsMelody('night')).toBe(false);
    expect(moodAllowsMelody('day')).toBe(true);
    expect(moodAllowsMelody('menu')).toBe(true);
    expect(moodAllowsMelody('evening')).toBe(true);
  });
});

describe('структура музыкального паттерна', () => {
  it('темп 84 BPM, 32 шага и 4 такта Am–F–C–G', () => {
    expect(MUSIC_BPM).toBe(84);
    expect(MUSIC_STEP_COUNT).toBe(32);
    const bars = buildMusicBars();
    expect(bars).toHaveLength(4);
    expect(bars.map((bar) => bar.chord)).toEqual(['Am', 'F', 'C', 'G']);
    for (const bar of bars) {
      expect(bar.pad).toHaveLength(3);
      expect(typeof bar.bass).toBe('number');
      expect(bar.bassSteps).toEqual([0, 4]);
      expect(bar.melody).toHaveLength(8);
      expect(bar.melody.some((note) => note !== null)).toBe(true);
    }
  });

  it('новый плеер не создаёт AudioContext до запуска', () => {
    const player = new MusicPlayer();
    expect(player.getDebugState()).toMatchObject({ started: false, volume: 0 });
    player.setMood('night');
    player.setVolume(0.4);
    expect(player.getDebugState().mood).toBe('night');
    expect(player.getDebugState().volume).toBeCloseTo(0.4 * 0.55);
  });

  it('setVolume(0) обнуляет целевую громкость, setDucked её снижает', () => {
    const player = new MusicPlayer();
    player.setMood('day');
    player.setVolume(0.5);
    expect(player.getDebugState().volume).toBeCloseTo(0.5);
    player.setDucked(true);
    expect(player.getDebugState().volume).toBeCloseTo(0.5 * 0.35);
    player.setDucked(false);
    player.setVolume(0);
    expect(player.getDebugState().volume).toBe(0);
    player.stop();
    expect(player.getDebugState().started).toBe(false);
  });
});
