import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AMBIENT_NPCS } from '../src/data/ambientNpcs';
import { emptyBoards } from '../src/data/boards';
import { INVITE_NPCS, RESIDENTS } from '../src/data/residents';
import type { GameSnapshot } from '../src/data/types';
import { inviteRoll } from '../src/systems/demand';
import { useGame } from '../src/store/gameStore';
import { makeBusiness, makeFreePlot, makeOwnedPlot, makeTestPlayer } from './fixtures';

const SAVE_KEY = 'valley-of-tycoons-save-v1';
const storage = new Map<string, string>();
const holder = globalThis as { localStorage?: unknown };
let originalStorage: unknown;

function installStorage() {
  storage.clear();
  originalStorage = holder.localStorage;
  holder.localStorage = {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => { storage.set(key, value); },
    removeItem: (key: string) => { storage.delete(key); },
  };
}
function restoreStorage() {
  if (originalStorage === undefined) delete holder.localStorage;
  else holder.localStorage = originalStorage;
}

function resetGame() {
  const state = useGame.getState();
  useGame.setState({
    screen: 'game',
    cycle: 4,
    cycleTime: 0,
    overlay: null,
    cutscene: null,
    dialogue: null,
    ambientSpeech: null,
    nearby: null,
    selectedPlotId: null,
    summary: null,
    summaryFinal: false,
    toasts: [],
    boards: emptyBoards(),
    inviteNpcId: null,
    inviteResult: null,
    activeBoardId: null,
    inviteTrip: null,
    player: makeTestPlayer({ cash: 2000, ap: 2 }),
    plots: {
      p30: makeOwnedPlot('p30', makeBusiness('cafe', { employee: true })),
      p31: makeFreePlot('p31'),
    },
    villageScore: 0,
    settings: { ...state.settings, cutscenes: true },
  });
}

function storedSnapshot(): GameSnapshot {
  const raw = storage.get(SAVE_KEY);
  expect(raw).toBeTruthy();
  return (JSON.parse(raw as string) as { snapshot: GameSnapshot }).snapshot;
}

describe('промоутер, приглашения и доски в сторе', () => {
  beforeEach(() => { installStorage(); resetGame(); });
  afterEach(() => { restoreStorage(); });

  it('hirePromoter нанимает за ЗП и за %, меняет режим и увольняет без траты ОД', () => {
    useGame.getState().hirePromoter('p30', 'salary');
    expect(useGame.getState().plots.p30.business?.promoter).toBe('salary');
    useGame.getState().hirePromoter('p30', 'share');
    expect(useGame.getState().plots.p30.business?.promoter).toBe('share');
    expect(useGame.getState().player.ap).toBe(2);
    useGame.getState().dismissPromoter('p30');
    expect(useGame.getState().plots.p30.business?.promoter).toBeNull();
  });

  it('повторный найм в том же режиме — no-op без лишнего тоста', () => {
    useGame.getState().hirePromoter('p30', 'salary');
    const toastsBefore = useGame.getState().toasts.length;
    useGame.getState().hirePromoter('p30', 'salary');
    expect(useGame.getState().plots.p30.business?.promoter).toBe('salary');
    expect(useGame.getState().toasts.length).toBe(toastsBefore);
  });

  it('нельзя нанять промоутера стройке и закрытому бизнесу', () => {
    useGame.setState({
      plots: {
        p30: makeOwnedPlot('p30', makeBusiness('cafe', { open: false })),
        p31: makeOwnedPlot('p31', makeBusiness('cafe', { constructionEndsCycle: 4 })),
      },
    });
    useGame.getState().hirePromoter('p30', 'salary');
    useGame.getState().hirePromoter('p31', 'share');
    expect(useGame.getState().plots.p30.business?.promoter).toBeNull();
    expect(useGame.getState().plots.p31.business?.promoter).toBeNull();
    expect(useGame.getState().toasts.at(-1)?.tone).toBe('bad');
  });

  it('нельзя нанять промоутера чужому участку или пустому участку', () => {
    useGame.setState({ plots: { p30: makeFreePlot('p30') } });
    useGame.getState().hirePromoter('p30', 'salary');
    useGame.getState().hirePromoter('p31', 'share');
    expect(useGame.getState().plots.p30.business).toBeNull();
    expect(useGame.getState().toasts.at(-1)?.tone).toBe('bad');
  });

  it('dismissPromoter сбрасывает режим и уведомляет без траты ОД', () => {
    useGame.getState().hirePromoter('p30', 'share');
    const toastsBefore = useGame.getState().toasts.length;
    useGame.getState().dismissPromoter('p30');
    expect(useGame.getState().plots.p30.business?.promoter).toBeNull();
    expect(useGame.getState().player.ap).toBe(2);
    expect(useGame.getState().toasts.length).toBe(toastsBefore + 1);
    expect(useGame.getState().toasts.at(-1)?.tone).toBe('info');
    // увольнение без промоутера — no-op
    useGame.getState().dismissPromoter('p30');
    expect(useGame.getState().toasts.length).toBe(toastsBefore + 1);
  });

  it('inviteNpc расходует лимит, при успехе добавляет визит и сигнал похода фоновому жителю', () => {
    useGame.getState().openInvite('res-0');
    expect(useGame.getState().overlay).toBe('invite');
    expect(useGame.getState().inviteNpcId).toBe('res-0');
    expect(useGame.getState().inviteResult).toBeNull();
    useGame.getState().inviteNpc('p30');
    const after = useGame.getState();
    expect(after.overlay).toBe('invite'); // результат показывается в панели
    expect(after.inviteResult).not.toBeNull();
    expect(after.inviteResult).toMatchObject({ npcId: 'res-0', plotId: 'p30' });
    expect(after.player.invites.cycle).toBe(4);
    expect(after.player.invites.npcIds).toEqual(['res-0']);
    const business = after.plots.p30.business!;
    if (after.inviteResult!.accepted) {
      expect(after.inviteResult!.counted).toBe(true);
      expect(business.invitedVisits).toBe(1);
      expect(business.invitedNames).toHaveLength(1);
      expect(after.inviteTrip).toMatchObject({ npcId: 'res-0', plotId: 'p30' });
    } else {
      expect(after.inviteResult!.counted).toBe(false);
      expect(business.invitedVisits).toBe(0);
      expect(after.inviteTrip).toBeNull();
    }
    // повторно того же жителя нельзя
    const invitesBefore = after.player.invites;
    useGame.getState().inviteNpc('p30');
    expect(useGame.getState().player.invites).toEqual(invitesBefore);
    expect(useGame.getState().toasts.at(-1)?.tone).toBe('bad');
  });

  it('именной NPC при согласии не создаёт inviteTrip', () => {
    useGame.getState().openInvite('klava');
    useGame.getState().inviteNpc('p30');
    const after = useGame.getState();
    if (after.inviteResult?.accepted) {
      expect(after.plots.p30.business?.invitedVisits).toBe(1);
    }
    expect(after.inviteTrip).toBeNull();
  });

  it('принятый фоновый житель создаёт inviteTrip, отклонённый — нет', () => {
    const acceptedId = RESIDENTS.find((resident) => inviteRoll(4, resident.id, 'p30'))?.id;
    const declinedId = RESIDENTS.find((resident) => !inviteRoll(4, resident.id, 'p30'))?.id;
    expect(acceptedId).toBeTruthy();
    expect(declinedId).toBeTruthy();

    useGame.getState().openInvite(acceptedId!);
    useGame.getState().inviteNpc('p30');
    let state = useGame.getState();
    expect(state.inviteResult).toEqual({
      npcId: acceptedId,
      plotId: 'p30',
      accepted: true,
      counted: true,
    });
    expect(state.plots.p30.business?.invitedVisits).toBe(1);
    expect(state.inviteTrip).toMatchObject({ id: 1, npcId: acceptedId, plotId: 'p30' });
    expect(state.toasts.at(-1)?.tone).toBe('good');

    state = useGame.getState();
    state.closeInvite();
    expect(useGame.getState().overlay).toBeNull();
    expect(useGame.getState().inviteNpcId).toBeNull();
    expect(useGame.getState().inviteResult).toBeNull();
    expect(useGame.getState().inviteTrip).not.toBeNull(); // закрытие панели не трогает поход

    useGame.getState().openInvite(declinedId!);
    useGame.getState().inviteNpc('p30');
    state = useGame.getState();
    expect(state.inviteResult).toEqual({
      npcId: declinedId,
      plotId: 'p30',
      accepted: false,
      counted: false,
    });
    expect(state.plots.p30.business?.invitedVisits).toBe(1);
    expect(state.plots.p30.business?.invitedNames).toHaveLength(1);
    expect(state.toasts.at(-1)?.tone).toBe('info');
    expect(state.inviteTrip?.npcId).toBe(acceptedId);
  });

  it('именной NPC при согласии добавляет визит и не создаёт inviteTrip', () => {
    const namedId = INVITE_NPCS.find(
      (npc) => npc.kind === 'named' && inviteRoll(4, npc.id, 'p30'),
    )?.id;
    expect(namedId).toBeTruthy();
    useGame.getState().openInvite(namedId!);
    useGame.getState().inviteNpc('p30');
    const state = useGame.getState();
    expect(state.inviteResult).toEqual({
      npcId: namedId,
      plotId: 'p30',
      accepted: true,
      counted: true,
    });
    expect(state.plots.p30.business?.invitedVisits).toBe(1);
    expect(state.inviteTrip).toBeNull();
  });

  it('приглашение сверх вместимости: принято, но гость не помещается — без inviteTrip', () => {
    const accepted = RESIDENTS.find((resident) => inviteRoll(4, resident.id, 'p30'));
    expect(accepted).toBeTruthy();
    const acceptedId = accepted!.id;
    useGame.setState({
      plots: {
        p30: makeOwnedPlot(
          'p30',
          makeBusiness('cafe', {
            level: 1,
            employee: false,
            invitedVisits: 4,
            invitedNames: ['Аня', 'Даша', 'Иван', 'Марья'],
          }),
        ),
      },
    });
    useGame.getState().openInvite(acceptedId);
    useGame.getState().inviteNpc('p30');
    const state = useGame.getState();
    expect(state.inviteResult).toEqual({
      npcId: acceptedId,
      plotId: 'p30',
      accepted: true,
      counted: false,
    });
    expect(state.inviteTrip).toBeNull();
    expect(state.plots.p30.business?.invitedVisits).toBe(5);
    expect(state.plots.p30.business?.invitedNames).toHaveLength(5);
    expect(state.player.invites).toEqual({ cycle: 4, npcIds: [acceptedId] });
    expect(state.toasts.at(-1)?.tone).toBe('info');
    expect(state.toasts.at(-1)?.text).toBe(
      `Приглашение принято: ${accepted!.name} придёт, но мест не хватает — в этом месяце гость не поместится (нужен сотрудник или уровень выше).`,
    );
  });

  it('отказ при лимите, отсутствии открытого бизнеса или закрытом бизнесе не пишет приглашение', () => {
    const target = RESIDENTS.find((resident) => inviteRoll(4, resident.id, 'p30'))?.id ?? 'res-0';

    // исчерпан лимит
    useGame.setState({
      player: makeTestPlayer({
        cash: 2000,
        invites: { cycle: 4, npcIds: ['res-0', 'res-1', 'res-2', 'res-3', 'res-4'] },
      }),
    });
    useGame.getState().openInvite(target);
    useGame.getState().inviteNpc('p30');
    let state = useGame.getState();
    expect(state.player.invites).toEqual({
      cycle: 4,
      npcIds: ['res-0', 'res-1', 'res-2', 'res-3', 'res-4'],
    });
    expect(state.inviteResult).toBeNull();
    expect(state.plots.p30.business?.invitedVisits).toBe(0);
    expect(state.overlay).toBe('invite');
    expect(state.toasts.at(-1)?.tone).toBe('bad');

    // нет открытого бизнеса
    resetGame();
    useGame.setState({ plots: { p30: makeOwnedPlot('p30', makeBusiness('cafe', { open: false })) } });
    useGame.getState().openInvite('res-0');
    useGame.getState().inviteNpc('p30');
    state = useGame.getState();
    expect(state.player.invites.npcIds).toEqual([]);
    expect(state.inviteResult).toBeNull();
    expect(state.toasts.at(-1)?.tone).toBe('bad');

    // выбран закрытый бизнес при наличии другого открытого
    resetGame();
    useGame.setState({
      plots: {
        p30: makeOwnedPlot('p30', makeBusiness('cafe')),
        p31: makeOwnedPlot('p31', makeBusiness('cafe', { open: false })),
      },
    });
    useGame.getState().openInvite('res-0');
    useGame.getState().inviteNpc('p31');
    state = useGame.getState();
    expect(state.player.invites.npcIds).toEqual([]);
    expect(state.inviteResult).toBeNull();
    expect(state.toasts.at(-1)?.tone).toBe('bad');
  });

  it('openInvite игнорируется при открытом оверлее, вне игры и для неизвестного NPC', () => {
    useGame.setState({ overlay: 'plot' });
    useGame.getState().openInvite('res-0');
    expect(useGame.getState().overlay).toBe('plot');
    expect(useGame.getState().inviteNpcId).toBeNull();

    resetGame();
    useGame.setState({ screen: 'menu' });
    useGame.getState().openInvite('res-0');
    expect(useGame.getState().overlay).toBeNull();

    resetGame();
    useGame.getState().openInvite('unknown-npc');
    expect(useGame.getState().overlay).toBeNull();
    expect(useGame.getState().inviteNpcId).toBeNull();
  });

  it('inviteNpc игнорируется, если оверлей не invite или NPC не выбран', () => {
    useGame.setState({ overlay: 'plot', inviteNpcId: 'res-0' });
    useGame.getState().inviteNpc('p30');
    expect(useGame.getState().player.invites.npcIds).toEqual([]);

    resetGame();
    useGame.getState().inviteNpc('p30');
    expect(useGame.getState().player.invites.npcIds).toEqual([]);
    expect(useGame.getState().inviteResult).toBeNull();
  });

  it('buyBoardAd списывает деньги, кладёт заказ в next и запрещает повторный заказ', () => {
    useGame.getState().openBoard('square');
    expect(useGame.getState().overlay).toBe('board');
    expect(useGame.getState().activeBoardId).toBe('square');
    useGame.getState().buyBoardAd('p30');
    expect(useGame.getState().player.cash).toBe(2000 - 180);
    expect(useGame.getState().boards.square.next).toMatchObject({ plotId: 'p30', bonus: 0.35 });
    expect(storedSnapshot().boards?.square.next).toMatchObject({ plotId: 'p30', bonus: 0.35 });
    useGame.getState().buyBoardAd('p30');
    expect(useGame.getState().player.cash).toBe(2000 - 180);
    expect(useGame.getState().toasts.at(-1)?.tone).toBe('bad');
  });

  it('buyBoardAd не хватает денег — деньги и доски не меняются', () => {
    useGame.setState({ player: makeTestPlayer({ cash: 100, ap: 2 }) });
    useGame.getState().openBoard('square');
    useGame.getState().buyBoardAd('p30');
    const state = useGame.getState();
    expect(state.player.cash).toBe(100);
    expect(state.boards).toEqual(emptyBoards());
    expect(state.toasts.at(-1)?.tone).toBe('bad');
  });

  it('buyBoardAd без активной доски, при другом оверлее или для закрытого бизнеса — no-op', () => {
    useGame.setState({ overlay: 'board', activeBoardId: null });
    useGame.getState().buyBoardAd('p30');
    expect(useGame.getState().player.cash).toBe(2000);

    resetGame();
    useGame.setState({ overlay: 'plot', activeBoardId: 'square' });
    useGame.getState().buyBoardAd('p30');
    expect(useGame.getState().player.cash).toBe(2000);

    resetGame();
    useGame.getState().openBoard('square');
    useGame.setState({ plots: { p31: makeOwnedPlot('p31', makeBusiness('cafe', { open: false })) } });
    useGame.getState().buyBoardAd('p31');
    expect(useGame.getState().player.cash).toBe(2000);
    expect(useGame.getState().boards).toEqual(emptyBoards());
    expect(useGame.getState().toasts.at(-1)?.tone).toBe('bad');
  });

  it('openBoard игнорируется при открытом оверлее, вне игры и для неизвестной доски', () => {
    useGame.setState({ overlay: 'plot' });
    useGame.getState().openBoard('square');
    expect(useGame.getState().overlay).toBe('plot');
    expect(useGame.getState().activeBoardId).toBeNull();

    resetGame();
    useGame.setState({ screen: 'menu' });
    useGame.getState().openBoard('square');
    expect(useGame.getState().overlay).toBeNull();

    resetGame();
    useGame.getState().openBoard('nope' as never);
    expect(useGame.getState().overlay).toBeNull();
    expect(useGame.getState().activeBoardId).toBeNull();
  });

  it('closeInvite и closeOverlay очищают переходные поля приглашения и доски', () => {
    useGame.getState().openInvite('res-0');
    useGame.getState().inviteNpc('p30');
    useGame.setState({ inviteTrip: { id: 3, npcId: 'res-0', plotId: 'p30' } });
    useGame.getState().closeInvite();
    let state = useGame.getState();
    expect(state.overlay).toBeNull();
    expect(state.inviteNpcId).toBeNull();
    expect(state.inviteResult).toBeNull();
    expect(state.inviteTrip).not.toBeNull();

    resetGame();
    useGame.getState().openBoard('square');
    useGame.getState().closeOverlay();
    state = useGame.getState();
    expect(state.overlay).toBeNull();
    expect(state.activeBoardId).toBeNull();

    resetGame();
    useGame.getState().openInvite('res-0');
    useGame.getState().closeOverlay();
    state = useGame.getState();
    expect(state.overlay).toBeNull();
    expect(state.inviteNpcId).toBeNull();
    expect(state.inviteResult).toBeNull();
  });

  it('finishMonth переносит плакат next → current и сбрасывает приглашения месяца', () => {
    useGame.setState({
      boards: {
        ...emptyBoards(),
        square: { current: null, next: { plotId: 'p30', type: 'cafe', name: 'Кофейня', bonus: 0.35 } },
      },
      plots: {
        p30: makeOwnedPlot('p30', makeBusiness('cafe', { invitedVisits: 2, invitedNames: ['Клава'] })),
      },
    });
    useGame.getState().finishMonth(true, 100);
    const state = useGame.getState();
    expect(state.boards.square.current?.plotId).toBe('p30');
    expect(state.boards.square.next).toBeNull();
    expect(state.plots.p30.business?.invitedVisits).toBe(0);
    expect(state.plots.p30.business?.invitedNames).toEqual([]);
    expect(state.cycle).toBe(5);
  });

  it('finishMonth сбрасывает переходные поля приглашений и доски и сохраняет доски в снимок', () => {
    useGame.setState({
      inviteNpcId: 'res-0',
      inviteResult: { npcId: 'res-0', plotId: 'p30', accepted: true, counted: true },
      activeBoardId: 'square',
      inviteTrip: { id: 2, npcId: 'res-0', plotId: 'p30' },
      boards: {
        ...emptyBoards(),
        square: { current: null, next: { plotId: 'p30', type: 'cafe', name: 'Кофейня', bonus: 0.35 } },
      },
    });
    useGame.getState().finishMonth(true, 100);
    const state = useGame.getState();
    expect(state.inviteNpcId).toBeNull();
    expect(state.inviteResult).toBeNull();
    expect(state.activeBoardId).toBeNull();
    expect(state.inviteTrip).toBeNull();
    const snapshot = storedSnapshot();
    expect(snapshot.boards?.square.current?.plotId).toBe('p30');
    expect(snapshot.boards?.square.next).toBeNull();
    expect('inviteNpcId' in snapshot).toBe(false);
    expect('inviteResult' in snapshot).toBe(false);
    expect('activeBoardId' in snapshot).toBe(false);
    expect('inviteTrip' in snapshot).toBe(false);
  });

  it('старое сохранение без новых полей загружается с пустыми досками и без промоутера', async () => {
    const legacyBusiness = {
      type: 'cafe',
      level: 1,
      condition: 100,
      employee: true,
      priceLevel: 'normal',
      open: true,
      constructionEndsCycle: null,
      revenueLastCycle: 0,
      expensesLastCycle: 0,
      pendingRevenue: 0,
      priceChangedCycle: null,
      shiftBonus: false,
      lastClients: null,
    };
    const legacyPlayer = {
      ...makeTestPlayer(),
      invites: undefined,
    };
    const legacy = {
      version: 1,
      cycle: 5,
      time: 60,
      player: legacyPlayer,
      plots: {
        p30: {
          id: 'p30',
          ownerId: 'player',
          listedPrice: null,
          business: legacyBusiness,
        },
      },
      deathMode: 'soft',
      villageScore: 0,
      durationYears: 2,
      maxCycles: 24,
      settings: {
        sensitivity: 1,
        volume: 0.45,
        musicVolume: 0.4,
        quality: 'medium',
        tutorialEnabled: true,
      },
      savedAt: 0,
    };
    storage.set(SAVE_KEY, JSON.stringify({ id: 'main', savedAt: 1, label: 'старое', snapshot: legacy }));
    await useGame.getState().continueGame();

    const state = useGame.getState();
    expect(state.screen).toBe('game');
    expect(state.overlay).toBeNull();
    expect(state.boards).toEqual(emptyBoards());
    expect(state.plots.p30.business?.promoter).toBeNull();
    expect(state.plots.p30.business?.invitedVisits).toBe(0);
    expect(state.plots.p30.business?.invitedNames).toEqual([]);
    expect(state.player.invites).toEqual({ cycle: -1, npcIds: [] });
    expect(state.inviteNpcId).toBeNull();
    expect(state.inviteResult).toBeNull();
    expect(state.activeBoardId).toBeNull();
    expect(state.inviteTrip).toBeNull();
  });
});

describe('диалоги и взаимодействия 1.2', () => {
  beforeEach(() => { installStorage(); resetGame(); });
  afterEach(() => { restoreStorage(); });

  it('именной NPC при открытом бизнесе: подсказка приглашения, «Уйти» и «Просто поговорить»', () => {
    const klava = AMBIENT_NPCS.find((npc) => npc.id === 'klava')!;
    useGame.getState().setNearby({ kind: 'ambientNpc', npcId: 'klava', label: 'Клава · поговорить' });
    useGame.getState().interact();
    let state = useGame.getState();
    expect(state.overlay).toBe('dialogue');
    expect(state.dialogue?.npcId).toBe('klava');
    expect(state.dialogue?.speaker).toBe('Клава');
    expect(state.dialogue?.lines).toEqual([klava.lines[0]]);
    const invite = state.dialogue?.choices?.find((c) => c.id === 'npc:invite');
    expect(invite).toMatchObject({
      disabled: false,
      hint: 'Осталось приглашений: 5 из 5',
    });
    expect(state.ambientSpeech).toBeNull();

    useGame.getState().chooseDialogue('npc:leave');
    state = useGame.getState();
    expect(state.overlay).toBeNull();
    expect(state.dialogue).toBeNull();
    expect(state.nearby).toBeNull();

    useGame.getState().setNearby({ kind: 'ambientNpc', npcId: 'klava', label: 'Клава · поговорить' });
    useGame.getState().interact();
    useGame.getState().chooseDialogue('npc:talk');
    state = useGame.getState();
    expect(state.overlay).toBeNull();
    expect(state.dialogue).toBeNull();
    expect(state.ambientSpeech).toEqual({
      npcId: 'klava',
      speaker: 'Клава',
      text: klava.lines[0],
      lineIndex: 0,
    });
  });

  it('уже приглашённый житель и исчерпанный лимит блокируют кнопку приглашения с причиной', () => {
    useGame.setState({
      player: makeTestPlayer({ cash: 2000, ap: 2, invites: { cycle: 4, npcIds: ['klava'] } }),
    });
    useGame.getState().setNearby({ kind: 'ambientNpc', npcId: 'klava', label: 'Клава · поговорить' });
    useGame.getState().interact();
    let invite = useGame.getState().dialogue?.choices?.find((c) => c.id === 'npc:invite');
    expect(invite?.disabled).toBe(true);
    expect(invite?.hint).toBe('Этот житель уже приглашён в этом месяце.');
    useGame.getState().chooseDialogue('npc:leave');

    useGame.setState({
      player: makeTestPlayer({
        cash: 2000,
        ap: 2,
        invites: { cycle: 4, npcIds: ['res-0', 'res-1', 'res-2', 'res-3', 'res-4'] },
      }),
    });
    useGame.getState().setNearby({ kind: 'ambientNpc', npcId: 'klava', label: 'Клава · поговорить' });
    useGame.getState().interact();
    invite = useGame.getState().dialogue?.choices?.find((c) => c.id === 'npc:invite');
    expect(invite?.disabled).toBe(true);
    expect(invite?.hint).toBe('Лимит 5 приглашений в этом месяце исчерпан.');
  });

  it('завершение квеста-путешествия через именного NPC при открытом бизнесе', () => {
    const semyon = AMBIENT_NPCS.find((npc) => npc.id === 'semyon')!;
    useGame.setState({
      player: makeTestPlayer({
        cash: 2000,
        ap: 2,
        questStage: 5,
        tutorialStep: 7,
        invites: { cycle: 4, npcIds: [] },
      }),
    });
    useGame.getState().setNearby({
      kind: 'ambientNpc',
      npcId: 'semyon',
      label: 'Семён · рассказать о заведении',
    });
    useGame.getState().interact();
    const state = useGame.getState();
    expect(state.overlay).toBe('dialogue');
    expect(state.dialogue?.npcId).toBe('semyon');
    expect(state.dialogue?.lines[0]).toContain('причалу');
    expect(state.dialogue?.choices?.map((c) => c.id)).toEqual(['npc:invite', 'npc:talk', 'npc:leave']);
    expect(state.player.questStage).toBe(6);
    expect(state.player.questFlags.fisherman).toBe('done');
    expect(state.player.cash).toBe(2400);
    expect(state.ambientSpeech).toBeNull();
    expect(state.toasts.at(-1)?.tone).toBe('quest');
    expect(state.toasts.at(-1)?.text).toBe('Семён обещал рассказать о вашем заведении. Награда $400.');
    expect(state.toasts.filter((toast) => toast.tone === 'quest')).toHaveLength(1);
    expect(storedSnapshot().player.questStage).toBe(6);
    const toastsAfterQuest = state.toasts.length;

    useGame.getState().chooseDialogue('npc:talk');
    const after = useGame.getState();
    expect(after.overlay).toBeNull();
    expect(after.ambientSpeech).toEqual({
      npcId: 'semyon',
      speaker: 'Семён',
      text: semyon.lines[0],
      lineIndex: 0,
    });
    // «Просто поговорить» после завершения квеста не награждает повторно.
    expect(after.player.cash).toBe(2400);
    expect(after.player.questStage).toBe(6);
    expect(after.toasts).toHaveLength(toastsAfterQuest);
    expect(after.toasts.filter((toast) => toast.tone === 'quest')).toHaveLength(1);
  });

  it('завершение квеста через именного NPC без открытого бизнеса сохраняет поведение 1.1', () => {
    useGame.setState({
      plots: { p30: makeOwnedPlot('p30', makeBusiness('cafe', { open: false })) },
      player: makeTestPlayer({
        cash: 2000,
        ap: 2,
        questStage: 5,
        tutorialStep: 7,
        invites: { cycle: 4, npcIds: [] },
      }),
    });
    useGame.getState().setNearby({
      kind: 'ambientNpc',
      npcId: 'semyon',
      label: 'Семён · рассказать о заведении',
    });
    useGame.getState().interact();
    const state = useGame.getState();
    expect(state.overlay).toBeNull();
    expect(state.dialogue).toBeNull();
    expect(state.ambientSpeech?.npcId).toBe('semyon');
    expect(state.ambientSpeech?.text).toContain('причалу');
    expect(state.player.questStage).toBe(6);
    expect(state.player.cash).toBe(2400);
    expect(state.toasts.at(-1)?.tone).toBe('quest');
    expect(state.toasts.at(-1)?.text).toBe('Семён обещал рассказать о вашем заведении. Награда $400.');
    expect(storedSnapshot().player.questStage).toBe(6);
  });

  it('доска объявлений открывает панель рекламы, Гоша — диалог', () => {
    useGame.getState().setNearby({
      kind: 'board',
      boardId: 'square',
      label: 'Доска на площади · реклама',
    });
    useGame.getState().interact();
    let state = useGame.getState();
    expect(state.overlay).toBe('board');
    expect(state.activeBoardId).toBe('square');
    expect(state.dialogue).toBeNull();
    useGame.getState().closeOverlay();
    expect(useGame.getState().overlay).toBeNull();

    useGame.getState().setNearby({ kind: 'promoterChief', label: 'Гоша · о промоутерах' });
    useGame.getState().interact();
    state = useGame.getState();
    expect(state.overlay).toBe('dialogue');
    expect(state.dialogue?.speaker).toBe('Гоша');
    expect(state.dialogue?.choices?.map((c) => c.id)).toEqual([
      'chief:about',
      'chief:pay',
      'chief:invite',
      'chief:ads',
      'chief:bye',
    ]);
    expect(state.ambientSpeech).toBeNull();
  });

  it('board без boardId и promoterChief при открытом оверлее игнорируются', () => {
    useGame.getState().setNearby({ kind: 'board', label: 'Доска' });
    useGame.getState().interact();
    let state = useGame.getState();
    expect(state.overlay).toBeNull();
    expect(state.activeBoardId).toBeNull();
    expect(state.dialogue).toBeNull();
    expect(state.ambientSpeech).toBeNull();

    useGame.setState({ overlay: 'plot' });
    useGame.getState().setNearby({ kind: 'promoterChief', label: 'Гоша · о промоутерах' });
    useGame.getState().interact();
    expect(useGame.getState().overlay).toBe('plot');
    expect(useGame.getState().dialogue).toBeNull();
  });
});
