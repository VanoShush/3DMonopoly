import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AMBIENT_NPCS } from '../src/data/ambientNpcs';
import { useGame } from '../src/store/gameStore';
import { makeBusiness, makeOwnedPlot } from './fixtures';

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
    plots: {},
    inviteNpcId: null,
    inviteResult: null,
    activeBoardId: null,
    inviteTrip: null,
    player: {
      ...state.player,
      cash: 1500,
      ap: 2,
      questStage: 0,
      tutorialStep: 0,
      questFlags: {},
      invites: { cycle: -1, npcIds: [] },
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

describe('именной NPC при открытом бизнесе', () => {
  beforeEach(() => {
    installStorage();
    reset();
  });

  afterEach(() => {
    restoreStorage();
  });

  it('при открытом бизнесе E открывает диалог с выбором действий', () => {
    useGame.setState({
      plots: { p30: makeOwnedPlot('p30', makeBusiness('cafe')) },
      overlay: null, dialogue: null, ambientSpeech: null, nearby: null, toasts: [],
    });
    useGame.getState().setNearby({ kind: 'ambientNpc', npcId: 'klava', label: 'Клава · поговорить' });
    useGame.getState().interact();
    const state = useGame.getState();
    expect(state.overlay).toBe('dialogue');
    expect(state.dialogue?.npcId).toBe('klava');
    expect(state.dialogue?.choices?.map((c) => c.id)).toEqual(['npc:invite', 'npc:talk', 'npc:leave']);
    expect(state.ambientSpeech).toBeNull();

    useGame.getState().chooseDialogue('npc:talk');
    expect(useGame.getState().overlay).toBeNull();
    expect(useGame.getState().ambientSpeech?.npcId).toBe('klava');

    // повторный E → «Пригласить в бизнес» открывает панель invite
    useGame.setState({ ambientSpeech: null });
    useGame.getState().interact();
    useGame.getState().chooseDialogue('npc:invite');
    expect(useGame.getState().overlay).toBe('invite');
    expect(useGame.getState().inviteNpcId).toBe('klava');
  });

  it('Гоша открывает диалог-объяснение и отвечает на вопросы', () => {
    useGame.getState().setNearby({ kind: 'promoterChief', label: 'Гоша · о промоутерах' });
    useGame.getState().interact();
    expect(useGame.getState().overlay).toBe('dialogue');
    expect(useGame.getState().dialogue?.speaker).toBe('Гоша');
    useGame.getState().chooseDialogue('chief:pay');
    expect(useGame.getState().dialogue?.lines[0]).toContain('150');
    useGame.getState().chooseDialogue('chief:menu');
    expect(useGame.getState().dialogue?.choices?.some((c) => c.id === 'chief:about')).toBe(true);
    useGame.getState().chooseDialogue('chief:bye');
    expect(useGame.getState().overlay).toBeNull();
  });

  it('фоновый житель открывает панель приглашения без диалога и реплики', () => {
    useGame.setState({
      plots: { p30: makeOwnedPlot('p30', makeBusiness('cafe')) },
      overlay: null, dialogue: null, ambientSpeech: null, nearby: null, toasts: [],
    });
    useGame.getState().setNearby({ kind: 'ambientNpc', npcId: 'res-0', label: 'Аня · пригласить' });
    useGame.getState().interact();
    const state = useGame.getState();
    expect(state.overlay).toBe('invite');
    expect(state.inviteNpcId).toBe('res-0');
    expect(state.dialogue).toBeNull();
    expect(state.ambientSpeech).toBeNull();
  });

  it('житель не открывает приглашение, если он неизвестен', () => {
    useGame.getState().setNearby({ kind: 'ambientNpc', npcId: 'nobody', label: 'Кто-то · пригласить' });
    useGame.getState().interact();
    const state = useGame.getState();
    expect(state.overlay).toBeNull();
    expect(state.dialogue).toBeNull();
    expect(state.ambientSpeech).toBeNull();
  });
});
