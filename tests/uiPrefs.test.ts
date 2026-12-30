import { afterEach, describe, expect, it } from 'vitest';
import {
  QUEST_CARD_KEY,
  readQuestCardHidden,
  writeQuestCardHidden,
} from '../src/systems/uiPrefs';

function fakeWindow() {
  const store = new Map<string, string>();
  (globalThis as { window?: unknown }).window = {
    localStorage: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => void store.set(key, value),
    },
  };
  return store;
}

afterEach(() => {
  delete (globalThis as { window?: unknown }).window;
});

describe('настройка скрытия карточки сюжета', () => {
  it('читает и пишет флаг в localStorage', () => {
    const store = fakeWindow();
    expect(readQuestCardHidden()).toBe(false);
    writeQuestCardHidden(true);
    expect(store.get(QUEST_CARD_KEY)).toBe('1');
    expect(readQuestCardHidden()).toBe(true);
    writeQuestCardHidden(false);
    expect(readQuestCardHidden()).toBe(false);
  });

  it('без window возвращает false и не падает', () => {
    expect(readQuestCardHidden()).toBe(false);
    expect(() => writeQuestCardHidden(true)).not.toThrow();
  });
});
