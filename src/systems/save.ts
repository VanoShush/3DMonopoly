import Dexie, { type Table } from 'dexie';
import { DEFAULT_SAVE_SLOT, GAME_VERSION } from '../data/balance';
import type { GameSnapshot } from '../data/types';
import { calculateCapital } from './economy';
import { formatMoney, monthLabel } from '../utils/format';

export interface SaveRecord {
  id: string;
  savedAt: number;
  label: string;
  snapshot: GameSnapshot;
}

class ValleyDatabase extends Dexie {
  saves!: Table<SaveRecord, string>;

  constructor() {
    super('valley-of-tycoons');
    this.version(1).stores({
      saves: 'id, savedAt',
    });
  }
}

let database: ValleyDatabase | null = null;
const FALLBACK_KEY = 'valley-of-tycoons-save-v1';

function getDatabase(): ValleyDatabase | null {
  if (typeof window === 'undefined' || typeof indexedDB === 'undefined') {
    return null;
  }
  if (!database) database = new ValleyDatabase();
  return database;
}

export function makeSaveLabel(snapshot: GameSnapshot): string {
  const capital = calculateCapital(snapshot.player.cash, snapshot.plots);
  const prefix = snapshot.partyCompleted ? 'Партия завершена · ' : '';
  return `${prefix}${monthLabel(snapshot.cycle)} · ${formatMoney(capital)}`;
}

export async function saveGameRecord(snapshot: GameSnapshot): Promise<void> {
  const record: SaveRecord = {
    id: DEFAULT_SAVE_SLOT,
    savedAt: Date.now(),
    label: makeSaveLabel(snapshot),
    snapshot,
  };
  try {
    const db = getDatabase();
    if (db) await db.saves.put(record);
    localStorage.setItem(FALLBACK_KEY, JSON.stringify(record));
  } catch (error) {
    console.warn('Не удалось сохранить игру в IndexedDB, использую localStorage.', error);
    try {
      localStorage.setItem(FALLBACK_KEY, JSON.stringify(record));
    } catch {
      // Сохранение недоступно — игра продолжит работать без него.
    }
  }
}

function isValidSnapshot(value: unknown): value is GameSnapshot {
  if (!value || typeof value !== 'object') return false;
  const snapshot = value as Partial<GameSnapshot>;
  return (
    snapshot.version === GAME_VERSION &&
    typeof snapshot.cycle === 'number' &&
    typeof snapshot.time === 'number' &&
    !!snapshot.player &&
    typeof snapshot.player.cash === 'number' &&
    !!snapshot.plots &&
    typeof snapshot.plots === 'object'
  );
}

export async function loadGameRecord(): Promise<SaveRecord | null> {
  try {
    const db = getDatabase();
    if (db) {
      const record = await db.saves.get(DEFAULT_SAVE_SLOT);
      if (record && isValidSnapshot(record.snapshot)) return record;
    }
  } catch (error) {
    console.warn('Не удалось прочитать IndexedDB.', error);
  }
  try {
    const raw = localStorage.getItem(FALLBACK_KEY);
    if (!raw) return null;
    const record = JSON.parse(raw) as SaveRecord;
    if (isValidSnapshot(record.snapshot)) return record;
  } catch {
    // Повреждённый запасной слот игнорируем.
  }
  return null;
}

export async function hasSaveRecord(): Promise<boolean> {
  const record = await loadGameRecord();
  return record !== null;
}

export async function deleteGameRecord(): Promise<void> {
  try {
    const db = getDatabase();
    if (db) await db.saves.delete(DEFAULT_SAVE_SLOT);
  } catch {
    // Игнорируем ошибку удаления.
  }
  try {
    localStorage.removeItem(FALLBACK_KEY);
  } catch {
    // Игнорируем.
  }
}
