import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AMBIENT_NPCS } from '../src/data/ambientNpcs';
import { useGame } from '../src/store/gameStore';

const klava = AMBIENT_NPCS.find((npc) => npc.id === 'klava')!;
const egor = AMBIENT_NPCS.find((npc) => npc.id === 'egor')!;

const storage = new Map<string, string>();
const holder = globalThis as { localStorage?: unknown };
let originalStorage: unknown;

function installStorage() {
  storage.clear();
  originalStorage = holder.localStorage;
  holder.localStorage = {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => {
      storage.set(key, value);
    },
    removeItem: (key: string) => {
      storage.delete(key);
    },
  };
}

function restoreStorage() {
  if (originalStorage === undefined) delete holder.localStorage;
  else holder.localStorage = originalStorage;
}

function reset() {
  const state = useGame.getState();
  useGame.setState({
    screen: 'game',
    overlay: null,
    ambientSpeech: null,
    nearby: null,
    dialogue: null,
    selectedPlotId: null,
    summary: null,
    summaryFinal: false,
    toasts: [],
    player: {
      ...state.player,
      cash: 1500,
      ap: 2,
      questStage: 0,
      tutorialStep: 0,
      questFlags: {},
    },
  });
}

function speak(npcId: string) {
  useGame.getState().setNearby({
    kind: 'ambientNpc',
    npcId,
    label: `${npcId} · поговорить`,
  });
  useGame.getState().interact();
}

describe('реплики именных NPC в сторе', () => {
  beforeEach(() => {
    installStorage();
    reset();
  });

  afterEach(() => {
    restoreStorage();
  });

  it('первый E запускает реплику 0, повторный листает по кругу', () => {
    speak('klava');
    expect(useGame.getState().ambientSpeech).toEqual({
      npcId: 'klava',
      speaker: klava.name,
      text: klava.lines[0],
      lineIndex: 0,
    });
    expect(useGame.getState().overlay).toBeNull();
    speak('klava');
    expect(useGame.getState().ambientSpeech?.lineIndex).toBe(1);
    expect(useGame.getState().ambientSpeech?.text).toBe(klava.lines[1]);
    speak('klava');
    expect(useGame.getState().ambientSpeech?.lineIndex).toBe(2);
    speak('klava');
    expect(useGame.getState().ambientSpeech?.lineIndex).toBe(0);
    expect(useGame.getState().ambientSpeech?.text).toBe(klava.lines[0]);
  });

  it('другой NPC начинает с нулевой реплики, dismiss скрывает и сбрасывает цикл', () => {
    speak('klava');
    speak('klava');
    expect(useGame.getState().ambientSpeech?.lineIndex).toBe(1);
    speak('egor');
    expect(useGame.getState().ambientSpeech).toMatchObject({
      npcId: 'egor',
      speaker: egor.name,
      text: egor.lines[0],
      lineIndex: 0,
    });
    useGame.getState().dismissAmbientSpeech();
    expect(useGame.getState().ambientSpeech).toBeNull();
    speak('klava');
    expect(useGame.getState().ambientSpeech?.lineIndex).toBe(0);
  });

  it('движение, уход из радиуса, смена NPC, оверлей и смена экрана скрывают облачко', () => {
    speak('klava');
    useGame.getState().advance(0.05, { moving: true, running: false, x: -9, z: -74, yaw: 0 });
    expect(useGame.getState().ambientSpeech).toBeNull();

    speak('klava');
    useGame.getState().setNearby({ kind: 'none', label: '' });
    expect(useGame.getState().ambientSpeech).toBeNull();

    speak('klava');
    useGame.getState().setNearby({ kind: 'ambientNpc', npcId: 'egor', label: 'Егор' });
    expect(useGame.getState().ambientSpeech).toBeNull();

    speak('klava');
    useGame.getState().openOverlay('journal');
    expect(useGame.getState().ambientSpeech).toBeNull();
    useGame.getState().closeOverlay();

    speak('klava');
    useGame.getState().leaveToMenu();
    expect(useGame.getState().ambientSpeech).toBeNull();
  });

  it('разговор не меняет деньги, квесты и обучение и не открывает оверлей', () => {
    speak('klava');
    speak('klava');
    const after = useGame.getState();
    expect(after.player.cash).toBe(1500);
    expect(after.player.ap).toBe(2);
    expect(after.player.questStage).toBe(0);
    expect(after.player.tutorialStep).toBe(0);
    expect(after.overlay).toBeNull();
    expect(after.screen).toBe('game');
    expect(after.dialogue).toBeNull();
  });

  it('снимок сохранения не содержит ambientSpeech и текста реплики', async () => {
    speak('klava');
    expect(useGame.getState().ambientSpeech).not.toBeNull();
    await useGame.getState().saveNow();
    const raw = storage.get('valley-of-tycoons-save-v1');
    expect(raw).toBeTruthy();
    const record = JSON.parse(raw!);
    expect(record.snapshot.player.cash).toBe(1500);
    expect(record.snapshot).not.toHaveProperty('ambientSpeech');
    expect(JSON.stringify(record.snapshot)).not.toContain('ambientSpeech');
    expect(JSON.stringify(record.snapshot)).not.toContain(klava.lines[0]);
  });
});
