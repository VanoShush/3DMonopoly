export type SoundName =
  | 'click'
  | 'cash'
  | 'build'
  | 'quest'
  | 'eat'
  | 'sleep'
  | 'error'
  | 'step'
  | 'jump'
  | 'land'
  | 'death'
  | 'month'
  | 'upgrade'
  | 'repair'
  | 'map'
  | 'notify';

let context: AudioContext | null = null;
let masterGain: GainNode | null = null;
let muted = false;

export function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctor) return null;
  if (!context) {
    context = new Ctor();
    masterGain = context.createGain();
    masterGain.gain.value = muted ? 0 : 1;
    masterGain.connect(context.destination);
  }
  if (context.state === 'suspended') {
    void context.resume();
  }
  return context;
}

export function getMasterGain(ctx: AudioContext): GainNode {
  if (!masterGain) {
    masterGain = ctx.createGain();
    masterGain.gain.value = muted ? 0 : 1;
    masterGain.connect(ctx.destination);
  }
  return masterGain;
}

export function setAudioMuted(value: boolean): void {
  muted = value;
  if (context && masterGain) {
    const now = context.currentTime;
    masterGain.gain.cancelScheduledValues(now);
    masterGain.gain.setTargetAtTime(value ? 0 : 1, now, 0.02);
  }
}

export function isAudioMuted(): boolean {
  return muted;
}

interface ToneOptions {
  frequency: number;
  endFrequency?: number;
  duration: number;
  type?: OscillatorType;
  gain?: number;
  delay?: number;
}

function tone(ctx: AudioContext, options: ToneOptions, volume: number): void {
  const now = ctx.currentTime + (options.delay ?? 0);
  const oscillator = ctx.createOscillator();
  const envelope = ctx.createGain();
  oscillator.type = options.type ?? 'sine';
  oscillator.frequency.setValueAtTime(options.frequency, now);
  if (options.endFrequency) {
    oscillator.frequency.exponentialRampToValueAtTime(
      Math.max(30, options.endFrequency),
      now + options.duration,
    );
  }
  const peak = Math.max(0.0001, (options.gain ?? 0.08) * volume);
  envelope.gain.setValueAtTime(0.0001, now);
  envelope.gain.exponentialRampToValueAtTime(peak, now + 0.012);
  envelope.gain.exponentialRampToValueAtTime(0.0001, now + options.duration);
  oscillator.connect(envelope);
  envelope.connect(getMasterGain(ctx));
  oscillator.start(now);
  oscillator.stop(now + options.duration + 0.03);
}

export function playSound(name: SoundName, volume = 0.5): void {
  if (volume <= 0 || muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  const v = Math.max(0, Math.min(1, volume));

  switch (name) {
    case 'click':
      tone(ctx, { frequency: 620, endFrequency: 480, duration: 0.06, type: 'square', gain: 0.025 }, v);
      break;
    case 'cash':
      tone(ctx, { frequency: 880, duration: 0.09, type: 'triangle', gain: 0.06 }, v);
      tone(ctx, { frequency: 1320, duration: 0.14, type: 'triangle', gain: 0.05, delay: 0.07 }, v);
      break;
    case 'build':
      tone(ctx, { frequency: 160, endFrequency: 90, duration: 0.16, type: 'square', gain: 0.05 }, v);
      tone(ctx, { frequency: 220, endFrequency: 120, duration: 0.2, type: 'triangle', gain: 0.05, delay: 0.12 }, v);
      break;
    case 'quest':
      tone(ctx, { frequency: 523, duration: 0.16, type: 'triangle', gain: 0.06 }, v);
      tone(ctx, { frequency: 659, duration: 0.16, type: 'triangle', gain: 0.06, delay: 0.12 }, v);
      tone(ctx, { frequency: 784, duration: 0.24, type: 'triangle', gain: 0.06, delay: 0.24 }, v);
      break;
    case 'eat':
      tone(ctx, { frequency: 340, endFrequency: 420, duration: 0.08, type: 'triangle', gain: 0.05 }, v);
      tone(ctx, { frequency: 440, endFrequency: 520, duration: 0.1, type: 'triangle', gain: 0.04, delay: 0.09 }, v);
      break;
    case 'sleep':
      tone(ctx, { frequency: 420, endFrequency: 180, duration: 0.5, type: 'sine', gain: 0.05 }, v);
      tone(ctx, { frequency: 300, endFrequency: 140, duration: 0.55, type: 'sine', gain: 0.04, delay: 0.2 }, v);
      break;
    case 'error':
      tone(ctx, { frequency: 190, endFrequency: 130, duration: 0.16, type: 'sawtooth', gain: 0.04 }, v);
      break;
    case 'step':
      tone(ctx, { frequency: 95, endFrequency: 70, duration: 0.045, type: 'sine', gain: 0.025 }, v);
      break;
    case 'jump':
      tone(ctx, { frequency: 260, endFrequency: 430, duration: 0.12, type: 'triangle', gain: 0.035 }, v);
      break;
    case 'land':
      tone(ctx, { frequency: 120, endFrequency: 65, duration: 0.11, type: 'sine', gain: 0.04 }, v);
      break;
    case 'death':
      tone(ctx, { frequency: 300, endFrequency: 80, duration: 0.9, type: 'sine', gain: 0.06 }, v);
      tone(ctx, { frequency: 150, endFrequency: 55, duration: 1.1, type: 'triangle', gain: 0.05, delay: 0.15 }, v);
      break;
    case 'month':
      tone(ctx, { frequency: 392, duration: 0.2, type: 'triangle', gain: 0.05 }, v);
      tone(ctx, { frequency: 523, duration: 0.2, type: 'triangle', gain: 0.05, delay: 0.16 }, v);
      tone(ctx, { frequency: 659, duration: 0.35, type: 'triangle', gain: 0.05, delay: 0.32 }, v);
      break;
    case 'upgrade':
      tone(ctx, { frequency: 523, duration: 0.14, type: 'triangle', gain: 0.055 }, v);
      tone(ctx, { frequency: 659, duration: 0.14, type: 'triangle', gain: 0.055, delay: 0.09 }, v);
      tone(ctx, { frequency: 880, duration: 0.24, type: 'triangle', gain: 0.055, delay: 0.18 }, v);
      break;
    case 'repair':
      tone(ctx, { frequency: 180, endFrequency: 110, duration: 0.06, type: 'square', gain: 0.05 }, v);
      tone(ctx, { frequency: 220, endFrequency: 140, duration: 0.08, type: 'triangle', gain: 0.045, delay: 0.12 }, v);
      break;
    case 'map':
      tone(ctx, { frequency: 520, endFrequency: 760, duration: 0.12, type: 'sine', gain: 0.035 }, v);
      tone(ctx, { frequency: 680, endFrequency: 920, duration: 0.1, type: 'sine', gain: 0.03, delay: 0.06 }, v);
      break;
    case 'notify':
      tone(ctx, { frequency: 660, duration: 0.1, type: 'triangle', gain: 0.045 }, v);
      tone(ctx, { frequency: 880, duration: 0.14, type: 'triangle', gain: 0.04, delay: 0.08 }, v);
      break;
  }
}

export function resumeAudio(): void {
  getAudioContext();
}
