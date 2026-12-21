import { CYCLE_SECONDS } from '../data/balance';
import type { Screen } from '../data/types';
import { getAudioContext, getMasterGain } from './audio';

export type MusicMood = 'menu' | 'day' | 'evening' | 'night';

export const MUSIC_BPM = 84;
export const MUSIC_STEP_COUNT = 32;
const STEPS_PER_BAR = 8;

export type MusicChord = 'Am' | 'F' | 'C' | 'G';

export interface MusicBarDef {
  chord: MusicChord;
  /** Ноты пэда (MIDI) — трезвучие аккорда. */
  pad: [number, number, number];
  /** Корень баса (MIDI). */
  bass: number;
  /** Шаги внутри такта, на которых звучит бас. */
  bassSteps: number[];
  /** Мелодия по шагам такта: MIDI-нота или пауза. */
  melody: Array<number | null>;
}

export function buildMusicBars(): MusicBarDef[] {
  return [
    {
      chord: 'Am',
      pad: [57, 60, 64],
      bass: 45,
      bassSteps: [0, 4],
      melody: [76, null, 72, 69, null, 72, 76, null],
    },
    {
      chord: 'F',
      pad: [53, 57, 60],
      bass: 41,
      bassSteps: [0, 4],
      melody: [72, null, 69, 65, null, 69, 72, null],
    },
    {
      chord: 'C',
      pad: [60, 64, 67],
      bass: 48,
      bassSteps: [0, 4],
      melody: [79, null, 76, 72, null, 76, 79, null],
    },
    {
      chord: 'G',
      pad: [55, 59, 62],
      bass: 43,
      bassSteps: [0, 4],
      melody: [74, null, 71, 67, null, 71, 74, null],
    },
  ];
}

const MUSIC_BARS = buildMusicBars();

export function musicMood(screen: Screen, cycleTime: number): MusicMood {
  if (screen !== 'game') return 'menu';
  const fraction = (cycleTime % CYCLE_SECONDS) / CYCLE_SECONDS;
  if (fraction < 0.45) return 'day';
  if (fraction < 0.62) return 'evening';
  return 'night';
}

export function musicMoodGain(mood: MusicMood): number {
  switch (mood) {
    case 'menu':
    case 'day':
      return 1;
    case 'evening':
      return 0.75;
    case 'night':
      return 0.55;
  }
}

export function musicDuckFactor(overlayOpen: boolean): number {
  return overlayOpen ? 0.35 : 1;
}

export function moodAllowsMelody(mood: MusicMood): boolean {
  return mood !== 'night';
}

export function musicTargetGain(
  volume: number,
  mood: MusicMood,
  ducked: boolean,
): number {
  const clamped = Math.max(0, Math.min(1, Number.isFinite(volume) ? volume : 0));
  return clamped * musicMoodGain(mood) * musicDuckFactor(ducked);
}

function midiToFreq(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12);
}

export interface MusicDebugState {
  started: boolean;
  mood: MusicMood;
  volume: number;
  ducked: boolean;
}

export class MusicPlayer {
  private ctx: AudioContext | null = null;
  private musicGain: GainNode | null = null;
  private delay: DelayNode | null = null;
  private timer: number | null = null;
  private nextStepTime = 0;
  private stepIndex = 0;
  private started = false;
  private mood: MusicMood = 'menu';
  private volume = 0;
  private ducked = false;

  start(): void {
    if (this.started) return;
    const ctx = getAudioContext();
    if (!ctx) return;
    const master = getMasterGain(ctx);
    const musicGain = ctx.createGain();
    musicGain.gain.value = this.targetGain();
    musicGain.connect(master);
    this.ctx = ctx;
    this.musicGain = musicGain;

    const delay = ctx.createDelay(1);
    delay.delayTime.value = 0.32;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.25;
    const wet = ctx.createGain();
    wet.gain.value = 0.3;
    delay.connect(feedback);
    feedback.connect(delay);
    delay.connect(wet);
    wet.connect(musicGain);
    this.delay = delay;

    this.started = true;
    this.stepIndex = 0;
    this.nextStepTime = ctx.currentTime + 0.08;
    this.timer = window.setInterval(() => this.tick(), 100);
    this.tick();
  }

  stop(): void {
    if (this.timer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.timer);
    }
    this.timer = null;
    if (this.delay) {
      try {
        this.delay.disconnect();
      } catch {
        // Узел уже отключён.
      }
    }
    if (this.musicGain) {
      try {
        this.musicGain.disconnect();
      } catch {
        // Узел уже отключён.
      }
    }
    this.ctx = null;
    this.musicGain = null;
    this.delay = null;
    this.started = false;
  }

  setMood(mood: MusicMood): void {
    if (this.mood === mood) return;
    this.mood = mood;
    this.applyGain();
  }

  setVolume(volume: number): void {
    const clamped = Math.max(0, Math.min(1, Number.isFinite(volume) ? volume : 0));
    if (this.volume === clamped) return;
    this.volume = clamped;
    this.applyGain();
  }

  setDucked(ducked: boolean): void {
    if (this.ducked === ducked) return;
    this.ducked = ducked;
    this.applyGain();
  }

  getDebugState(): MusicDebugState {
    return {
      started: this.started,
      mood: this.mood,
      volume: this.targetGain(),
      ducked: this.ducked,
    };
  }

  private targetGain(): number {
    return musicTargetGain(this.volume, this.mood, this.ducked);
  }

  private applyGain(): void {
    if (!this.ctx || !this.musicGain) return;
    const now = this.ctx.currentTime;
    const gain = this.musicGain.gain;
    gain.cancelScheduledValues(now);
    gain.setTargetAtTime(this.targetGain(), now, 0.08);
  }

  private tick(): void {
    const ctx = this.ctx;
    if (!ctx || !this.started) return;
    const now = ctx.currentTime;
    const stepDuration = 60 / MUSIC_BPM / 2;
    if (this.nextStepTime < now - 0.25) {
      this.nextStepTime = now + 0.08;
    }
    const horizon = now + 0.25;
    while (this.nextStepTime < horizon) {
      if (this.targetGain() > 0.0001) {
        this.scheduleStep(this.stepIndex, this.nextStepTime, stepDuration);
      }
      this.stepIndex = (this.stepIndex + 1) % MUSIC_STEP_COUNT;
      this.nextStepTime += stepDuration;
    }
  }

  private scheduleStep(step: number, time: number, stepDuration: number): void {
    const barIndex = Math.floor(step / STEPS_PER_BAR) % MUSIC_BARS.length;
    const local = step % STEPS_PER_BAR;
    const bar = MUSIC_BARS[barIndex];
    if (local === 0) {
      this.schedulePad(bar, time, stepDuration * STEPS_PER_BAR);
    }
    if (bar.bassSteps.includes(local)) {
      this.scheduleBass(bar.bass, time, stepDuration * 2.4);
    }
    if (!moodAllowsMelody(this.mood)) return;
    const note = bar.melody[local];
    if (note === null) return;
    if (this.mood === 'evening' && local % 4 !== 0) return;
    this.scheduleMelody(note, time, this.mood === 'evening' ? 0.65 : 1);
  }

  private schedulePad(bar: MusicBarDef, time: number, duration: number): void {
    const ctx = this.ctx;
    const bus = this.musicGain;
    if (!ctx || !bus) return;
    const attackEnd = time + 0.5;
    const releaseStart = time + duration * 0.72;
    const end = time + duration + 0.3;
    for (const midi of bar.pad) {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = midiToFreq(midi);
      const env = ctx.createGain();
      const peak = 0.028;
      env.gain.setValueAtTime(0.0001, time);
      env.gain.linearRampToValueAtTime(peak, attackEnd);
      env.gain.setValueAtTime(peak, Math.max(attackEnd, releaseStart));
      env.gain.linearRampToValueAtTime(0.0001, end);
      osc.connect(env);
      env.connect(bus);
      osc.start(time);
      osc.stop(end + 0.05);
    }
  }

  private scheduleBass(midi: number, time: number, duration: number): void {
    const ctx = this.ctx;
    const bus = this.musicGain;
    if (!ctx || !bus) return;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = midiToFreq(midi);
    const env = ctx.createGain();
    const peak = 0.085;
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(peak, time + 0.025);
    env.gain.exponentialRampToValueAtTime(0.0001, time + duration);
    osc.connect(env);
    env.connect(bus);
    osc.start(time);
    osc.stop(time + duration + 0.05);
  }

  private scheduleMelody(midi: number, time: number, velocity: number): void {
    const ctx = this.ctx;
    const bus = this.musicGain;
    if (!ctx || !bus) return;
    const duration = 0.5;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = midiToFreq(midi);
    const env = ctx.createGain();
    const peak = 0.055 * velocity;
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(peak, time + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, time + duration);
    osc.connect(env);
    env.connect(bus);
    if (this.delay) env.connect(this.delay);
    osc.start(time);
    osc.stop(time + duration + 0.05);
  }
}

export const musicPlayer = new MusicPlayer();
