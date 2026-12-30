export const QUEST_CARD_KEY = 'valley-quest-card-hidden';

export function readQuestCardHidden(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(QUEST_CARD_KEY) === '1';
  } catch {
    return false;
  }
}

export function writeQuestCardHidden(hidden: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(QUEST_CARD_KEY, hidden ? '1' : '0');
  } catch {
    // Настройка интерфейса не критична для игры.
  }
}
