import { describe, expect, it } from 'vitest';
import { nightAmount } from '../src/game/scene/sky';
import {
  initialTorchState,
  toggleTorch,
  updateTorchForNight,
  type TorchState,
} from '../src/game/torchLogic';

describe('nightAmount', () => {
  it('равен нулю днём и единице глубокой ночью', () => {
    expect(nightAmount(0.12)).toBe(0);
    expect(nightAmount(0.7)).toBe(1);
    expect(nightAmount(0.75)).toBe(1);
  });

  it('включает свет постепенно в сумерках', () => {
    const dusk = nightAmount(0.42);
    expect(dusk).toBeGreaterThan(0);
    expect(dusk).toBeLessThan(1);
  });
});

describe('логика факела', () => {
  it('достаёт факел при входе в ночь и гасит на рассвете', () => {
    let state: TorchState = initialTorchState;
    state = updateTorchForNight(state, true);
    expect(state.out).toBe(true);
    expect(state.wasNight).toBe(true);

    state = updateTorchForNight(state, false);
    expect(state.out).toBe(false);
    expect(state.wasNight).toBe(false);
  });

  it('убранный вручную факел не возвращается в ту же ночь', () => {
    let state = updateTorchForNight(initialTorchState, true);
    state = toggleTorch(state);
    expect(state.out).toBe(false);
    expect(state.suppressed).toBe(true);

    for (let frame = 0; frame < 120; frame += 1) {
      state = updateTorchForNight(state, true);
    }
    expect(state.out).toBe(false);
  });

  it('следующей ночью факел появляется снова', () => {
    let state = updateTorchForNight(initialTorchState, true);
    state = toggleTorch(state);
    state = updateTorchForNight(state, false);
    expect(state.out).toBe(false);

    state = updateTorchForNight(state, true);
    expect(state.out).toBe(true);
    expect(state.suppressed).toBe(false);
  });

  it('F достаёт факел вручную и днём', () => {
    let state = updateTorchForNight(initialTorchState, false);
    state = toggleTorch(state);
    expect(state.out).toBe(true);
    expect(state.suppressed).toBe(false);
  });
});
