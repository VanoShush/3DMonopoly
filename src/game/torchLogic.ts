export interface TorchState {
  /** Факел сейчас в руке. */
  out: boolean;
  /** Игрок убрал факел вручную — до следующей ночи не поднимаем автоматически. */
  suppressed: boolean;
  /** Предыдущий кадр был ночным. */
  wasNight: boolean;
}

export const initialTorchState: TorchState = {
  out: false,
  suppressed: false,
  wasNight: false,
};

/** Автоматически достаёт факел при входе в ночь и гасит на рассвете. */
export function updateTorchForNight(
  state: TorchState,
  isNight: boolean,
): TorchState {
  if (isNight && !state.wasNight) {
    return { out: true, suppressed: false, wasNight: true };
  }
  if (!isNight && state.wasNight) {
    return { out: false, suppressed: false, wasNight: false };
  }
  return state;
}

/** Ручное переключение: убранный факел не возвращается сам до следующей ночи. */
export function toggleTorch(state: TorchState): TorchState {
  if (state.out) {
    return { ...state, out: false, suppressed: true };
  }
  return { ...state, out: true, suppressed: false };
}
