import { create } from 'zustand';
import {
  AP_PER_CYCLE,
  BUSINESS_DEFS,
  CLINIC_HEAL,
  CLINIC_PRICE,
  CYCLE_SECONDS,
  DURATION_OPTIONS,
  INVITE_LIMIT_PER_CYCLE,
  NPC_HOTEL_PRICE,
  NPC_MEAL_HUNGER,
  NPC_MEAL_PRICE,
  NPC_SNACK_HUNGER,
  NPC_SNACK_PRICE,
  PROMOTER_PITCHES,
  PROMOTER_SALARY,
  PROMOTER_SHARE_RATE,
  START_CASH,
  START_ENERGY,
  START_HEALTH,
  START_HUNGER,
  WORKSHOP_SLEEPS_PER_YEAR,
  WORKSHOP_SNACK_HUNGER,
  WORKSHOP_SNACK_PRICE,
} from '../data/balance';
import {
  canBuildOnPlot,
  createBusiness,
  playerMealPrice,
  playerSleepPrice,
  propertyValue,
  repairCost,
  upgradeCost,
} from '../data/businesses';
import { AMBIENT_NPC_BY_ID, nextAmbientLine } from '../data/ambientNpcs';
import { BOARD_BY_ID, emptyBoards } from '../data/boards';
import { inviteNpcById } from '../data/residents';
import { makeEatCutscene, makeSleepCutscene } from '../data/cutscenes';
import { NPCS } from '../data/npcs';
import {
  CLINIC_POSITION,
  PLOT_BY_ID,
  PLOT_DEFS,
  SPAWN_POSITION,
  WORKSHOP_POSITION,
} from '../data/plots';
import { chiefPromoterDialogue } from '../data/promoterTalk';
import { WATER_LEVEL, WORLD_BOUNDS } from '../data/world';
import { isDeepWaterAt, terrainHeightAt } from '../game/world/heightfield';
import {
  NIKITA_LINES,
  QUEST_STAGE_SECOND_BUSINESS,
  QUEST_STAGE_SPECIALTY,
  activeQuest,
  questIdForStage,
  resolveQuestStage,
  WORKSHOP_LINES,
} from '../data/quests';
import { QUEST_LANDMARKS, questTarget } from '../data/questTargets';
import {
  TUTORIAL_COMPLETE,
  TUTORIAL_START,
  TUTORIAL_WALK_DISTANCE,
} from '../data/tutorial';
import type {
  AmbientSpeechState,
  BoardAd,
  BoardId,
  BoardsState,
  BusinessState,
  Character,
  ClientsBreakdown,
  CutsceneState,
  DeathMode,
  DialogueState,
  FoodSource,
  GameSnapshot,
  MonthSummary,
  Nearby,
  Overlay,
  PlayerState,
  PlotState,
  PromoterMode,
  Settings,
  SleepSource,
} from '../data/types';
import { playSound, type SoundName } from '../systems/audio';
import { platform } from '../platform';
import type { RewardedAdResult } from '../platform/types';
import {
  applyRewardedAp,
  canClaimRewardedAd,
  readAdHistory,
  recordFullscreenShown,
  resetAdHistory,
  saveAdHistory,
  shouldShowFullscreenAd,
} from '../systems/ads';
import {
  calculateCapital,
  calculateVillageScore,
  clamp,
  endMonth,
  withQuestReward,
} from '../systems/economy';
import {
  chooseWorkshop,
  completeBridge,
  completeFirstDeal,
  completeFisherman,
  completeHandyman,
  completeLookout,
  completeMill,
  completeSecondBusiness,
  completeShepherd,
  completeSpecialty,
  completeTycoon,
  markWorkshopSnack,
  talkToNikita,
  workshopFoodAvailable,
  type QuestResult,
  type WorkshopChoice,
} from '../systems/quests';
import {
  applyExtension,
  isPartyFinal,
  type ExtensionChoice,
} from '../systems/party';
import {
  applyBoardOrder,
  boardBuyCheck,
  boardBuyErrorText,
} from '../systems/boards';
import { capacityFor, clientsBreakdown, inviteRoll } from '../systems/demand';
import {
  inviteBlockCopy,
  inviteBlockReason,
  inviteBusinessCheck,
  invitesLeft,
  openBusinessesOf,
  recordInvite,
} from '../systems/invites';
import {
  deleteGameRecord,
  loadGameRecord,
  makeSaveLabel,
  saveGameRecord,
} from '../systems/save';
import { computeNearby, sameNearby } from '../systems/interaction';
import { invalidateLeaderboardCache } from '../systems/leaderboardCache';
import {
  buyLicense,
  claimFreeLicense,
  marinaAdviceDialogue,
  marinaDialogue,
  ownedBusinessCount,
} from '../systems/licenses';
import { resolveTutorialStep, sanitizeTutorialStep } from '../systems/tutorial';
import {
  canSleepWorkshop,
  recordWorkshopSleep,
  sanitizeWorkshopSleep,
  workshopSleepsLeft,
} from '../systems/workshopSleep';
import { formatMoney, plural } from '../utils/format';
import { resolveQuality } from '../game/scene/quality';
import { readQuestCardHidden, writeQuestCardHidden } from '../systems/uiPrefs';

const PLAYER_ID = 'player';
const SETTINGS_KEY = 'valley-of-tycoons-settings';

const NPC_QUEST_LINES: Record<string, string> = {
  semyon: 'К причалу рыбацкая артель уже подтягивается — заглянем к тебе всем двором!',
  tikhon: 'Пастухам в город за провизией — самое то; будем знать, куда идти.',
  fedor: 'Доброе дело затеял. Зайду, посмотрю, как обустроился.',
};

const NPC_QUEST_COMPLETIONS: Record<string, (player: PlayerState) => QuestResult> = {
  fisherman: completeFisherman,
  shepherd: completeShepherd,
  handyman: completeHandyman,
};

const LANDMARK_COMPLETIONS: Record<string, (player: PlayerState) => QuestResult> = {
  bridge: completeBridge,
  mill: completeMill,
  lookout: completeLookout,
};

export const DEFAULT_SETTINGS: Settings = {
  sensitivity: 1,
  volume: 0.45,
  musicVolume: 0.4,
  quality: 'medium',
  tutorialEnabled: true,
  cutscenes: true,
};

export interface NewGameOptions {
  name: string;
  character: Character;
  deathMode: DeathMode;
  years: 2 | 5 | 10;
}

export interface Toast {
  id: number;
  text: string;
  tone: 'info' | 'good' | 'bad' | 'quest';
}

let toastCounter = 0;
let cutsceneCounter = 0;
let pendingTime = 0;
let pendingHunger = 0;
let pendingEnergy = 0;
let flushTimer = 0;
let tutorialWalk = 0;
let tutorialLastX: number | null = null;
let tutorialLastZ: number | null = null;

function resetRuntime(): void {
  pendingTime = 0;
  pendingHunger = 0;
  pendingEnergy = 0;
  flushTimer = 0;
  tutorialWalk = 0;
  tutorialLastX = null;
  tutorialLastZ = null;
}

function finiteNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

export function sanitizeSettings(raw: Partial<Settings> | undefined): Settings {
  const sensitivity = finiteNumber(raw?.sensitivity);
  const volume = finiteNumber(raw?.volume);
  const musicVolume = finiteNumber(raw?.musicVolume);
  return {
    sensitivity:
      sensitivity !== null
        ? clamp(sensitivity, 0.25, 2.5)
        : DEFAULT_SETTINGS.sensitivity,
    volume:
      volume !== null ? clamp(volume, 0, 1) : DEFAULT_SETTINGS.volume,
    musicVolume:
      musicVolume !== null
        ? clamp(musicVolume, 0, 1)
        : DEFAULT_SETTINGS.musicVolume,
    quality: resolveQuality(raw?.quality),
    tutorialEnabled:
      typeof raw?.tutorialEnabled === 'boolean'
        ? raw.tutorialEnabled
        : DEFAULT_SETTINGS.tutorialEnabled,
    cutscenes:
      typeof raw?.cutscenes === 'boolean'
        ? raw.cutscenes
        : DEFAULT_SETTINGS.cutscenes,
  };
}

function readSettings(): Settings {
  if (typeof window === 'undefined') return { ...DEFAULT_SETTINGS };
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    return sanitizeSettings(JSON.parse(raw) as Partial<Settings>);
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

function makeEmptyPlots(): Record<string, PlotState> {
  const plots: Record<string, PlotState> = {};
  for (const plot of PLOT_DEFS) {
    plots[plot.id] = {
      id: plot.id,
      ownerId: null,
      business: null,
      listedPrice: null,
    };
  }
  return plots;
}

export function makePlayer(options?: Partial<NewGameOptions>): PlayerState {
  return {
    id: PLAYER_ID,
    name: options?.name?.trim() || 'Игрок',
    character: options?.character ?? 'male',
    cash: START_CASH,
    ap: AP_PER_CYCLE,
    health: START_HEALTH,
    hunger: START_HUNGER,
    energy: START_ENERGY,
    x: SPAWN_POSITION.x,
    z: SPAWN_POSITION.z,
    yaw: SPAWN_POSITION.yaw,
    questStage: 0,
    questFlags: {},
    freeLicense: false,
    licenses: 0,
    workshopSleep: { year: 0, count: 0 },
    questStageId: 'letter',
    freeRoom: false,
    repairDiscount: false,
    workedCycle: null,
    deaths: 0,
    tutorialStep: TUTORIAL_START,
    rewardedAdCycle: null,
    invites: { cycle: -1, npcIds: [] },
  };
}

function makeEmptyPlayer(): PlayerState {
  return makePlayer();
}

const CLIENT_BREAKDOWN_FIELDS: Array<keyof ClientsBreakdown> = [
  'passBys',
  'base',
  'invited',
  'promoter',
  'raw',
  'adBoost',
  'villageBonus',
  'priceTraffic',
  'wanted',
  'extra',
  'capacity',
  'served',
  'lost',
  'servedBase',
  'servedInvited',
  'servedPromoter',
  'servedExtra',
];

function hydrateClientsBreakdown(raw: unknown): ClientsBreakdown | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const record = raw as Record<string, unknown>;
  const result = {} as ClientsBreakdown;
  for (const field of CLIENT_BREAKDOWN_FIELDS) {
    const value = finiteNumber(record[field]);
    if (value === null) return null;
    result[field] = value;
  }
  return result;
}

function hydrateBusiness(raw: BusinessState): BusinessState {
  return {
    ...raw,
    pendingRevenue: raw.pendingRevenue ?? 0,
    priceChangedCycle: raw.priceChangedCycle ?? null,
    shiftBonus: raw.shiftBonus ?? false,
    revenueLastCycle: raw.revenueLastCycle ?? 0,
    expensesLastCycle: raw.expensesLastCycle ?? 0,
    employee: Boolean(raw.employee),
    open: Boolean(raw.open),
    promoter: raw.promoter === 'salary' || raw.promoter === 'share' ? raw.promoter : null,
    invitedVisits: Math.max(0, Math.trunc(finiteNumber(raw.invitedVisits) ?? 0)),
    invitedNames: Array.isArray(raw.invitedNames)
      ? raw.invitedNames.filter((item): item is string => typeof item === 'string')
      : [],
    lastClients: hydrateClientsBreakdown(raw.lastClients),
  };
}

function hydratePlots(raw: Record<string, PlotState>): Record<string, PlotState> {
  const plots = makeEmptyPlots();
  for (const def of PLOT_DEFS) {
    const state = raw[def.id];
    if (!state) continue;
    plots[def.id] = {
      id: def.id,
      ownerId: state.ownerId ?? null,
      business: state.business ? hydrateBusiness(state.business) : null,
      listedPrice: state.listedPrice ?? null,
    };
  }
  return plots;
}

function hydrateBoards(raw: BoardsState | undefined): BoardsState {
  const base = emptyBoards();
  if (!raw || typeof raw !== 'object') return base;
  for (const id of ['square', 'west', 'river'] as const) {
    const slot = (raw as Partial<BoardsState>)[id];
    if (!slot || typeof slot !== 'object') continue;
    base[id] = {
      current: hydrateBoardAd(slot.current),
      next: hydrateBoardAd(slot.next),
    };
  }
  return base;
}

function hydrateBoardAd(raw: BoardAd | null | undefined): BoardAd | null {
  if (!raw || typeof raw !== 'object') return null;
  if (typeof raw.plotId !== 'string' || typeof raw.type !== 'string') return null;
  if (!Object.hasOwn(BUSINESS_DEFS, raw.type)) return null;
  return {
    plotId: raw.plotId,
    type: raw.type as BoardAd['type'],
    name: typeof raw.name === 'string' ? raw.name : BUSINESS_DEFS[raw.type as BoardAd['type']].name,
    bonus:
      typeof raw.bonus === 'number' && Number.isFinite(raw.bonus) && raw.bonus >= 0
        ? raw.bonus
        : 0,
  };
}

export function hydratePlayer(raw: PlayerState): PlayerState {
  const base = makeEmptyPlayer();
  const x = Number(raw.x);
  const z = Number(raw.z);
  const inside =
    Number.isFinite(x) &&
    Number.isFinite(z) &&
    x > WORLD_BOUNDS.minX + 2 &&
    x < WORLD_BOUNDS.maxX - 2 &&
    z > WORLD_BOUNDS.minZ + 2 &&
    z < WORLD_BOUNDS.maxZ - 2;
  const blocked =
    !inside ||
    isDeepWaterAt(x, z) ||
    terrainHeightAt(x, z) < WATER_LEVEL + 0.2;
  const rewardedAdCycle = finiteNumber(raw.rewardedAdCycle);
  const questStage = resolveQuestStage(
    typeof raw.questStageId === 'string' ? raw.questStageId : undefined,
    finiteNumber(raw.questStage) ?? 0,
  );
  return {
    ...base,
    ...raw,
    x: blocked ? SPAWN_POSITION.x : x,
    z: blocked ? SPAWN_POSITION.z : z,
    questStage,
    questStageId: questIdForStage(questStage),
    questFlags: raw.questFlags ?? {},
    workedCycle: raw.workedCycle ?? null,
    freeLicense: Boolean(raw.freeLicense),
    licenses: Math.max(0, Math.trunc(finiteNumber(raw.licenses) ?? 0)),
    workshopSleep: sanitizeWorkshopSleep(raw.workshopSleep),
    freeRoom: Boolean(raw.freeRoom),
    repairDiscount: Boolean(raw.repairDiscount),
    health: clamp(raw.health ?? START_HEALTH, 1, 100),
    hunger: clamp(raw.hunger ?? START_HUNGER, 0, 100),
    energy: clamp(raw.energy ?? START_ENERGY, 0, 100),
    tutorialStep: sanitizeTutorialStep(raw.tutorialStep),
    rewardedAdCycle:
      rewardedAdCycle !== null ? Math.round(rewardedAdCycle) : null,
    invites: {
      cycle: finiteNumber(raw.invites?.cycle) ?? -1,
      npcIds: Array.isArray(raw.invites?.npcIds)
        ? raw.invites.npcIds.filter((item): item is string => typeof item === 'string')
        : [],
    },
  };
}

function snapshotOf(state: GameStore): GameSnapshot {
  const { cutscenes: _cutscenes, ...snapshotSettings } = state.settings;
  return {
    version: 1,
    cycle: state.cycle,
    time: state.cycleTime,
    player: state.player,
    plots: state.plots,
    deathMode: state.deathMode,
    villageScore: state.villageScore,
    durationYears: state.durationYears,
    maxCycles: state.maxCycles,
    settings: snapshotSettings,
    endless: state.endless,
    partyCompleted: state.partyCompleted,
    boards: state.boards,
    savedAt: Date.now(),
  };
}

function ownedPlotCount(plots: Record<string, PlotState>): number {
  return Object.values(plots).filter((plot) => plot.ownerId === PLAYER_ID).length;
}

export interface GameStore {
  screen: 'menu' | 'game' | 'death';
  cycle: number;
  cycleTime: number;
  durationYears: 2 | 5 | 10;
  maxCycles: number;
  player: PlayerState;
  plots: Record<string, PlotState>;
  deathMode: DeathMode;
  villageScore: number;
  overlay: Overlay;
  cutscene: CutsceneState | null;
  dialogue: DialogueState | null;
  ambientSpeech: AmbientSpeechState | null;
  nearby: Nearby | null;
  selectedPlotId: string | null;
  summary: MonthSummary | null;
  summaryFinal: boolean;
  partyCompleted: boolean;
  endless: boolean;
  settings: Settings;
  saveExists: boolean;
  saveLabel: string;
  lastSavedAt: number | null;
  menuBusy: boolean;
  toasts: Toast[];
  adBusy: boolean;
  audioMuted: boolean;
  questCardHidden: boolean;
  boards: BoardsState;
  inviteNpcId: string | null;
  inviteResult: {
    npcId: string;
    plotId: string;
    accepted: boolean;
    counted: boolean;
  } | null;
  activeBoardId: BoardId | null;
  inviteTrip: { id: number; npcId: string; plotId: string } | null;

  setAudioMuted: (muted: boolean) => void;
  setQuestCardHidden: (hidden: boolean) => void;
  requestRewardedAd: () => Promise<void>;
  completeTutorialStep: () => void;
  notify: (text: string, tone?: Toast['tone']) => void;
  refreshSaveInfo: () => Promise<void>;
  saveNow: () => Promise<void>;
  deleteSave: () => Promise<void>;
  updateSettings: (patch: Partial<Settings>) => void;

  startNewGame: (options: NewGameOptions) => void;
  continueGame: () => Promise<void>;
  leaveToMenu: () => void;
  extendParty: (choice: ExtensionChoice) => void;
  deleteCompletedParty: () => Promise<void>;

  advance: (
    dt: number,
    pose: { moving: boolean; running: boolean; x: number; z: number; yaw: number },
  ) => void;
  setNearby: (nearby: Nearby | null) => void;
  talkToAmbientNpc: (npcId: string) => void;
  dismissAmbientSpeech: () => void;
  interact: () => void;
  openOverlay: (overlay: Overlay) => void;
  closeOverlay: () => void;
  finishCutscene: () => void;
  togglePause: () => void;
  inspectPlot: (plotId: string) => void;
  advanceDialogue: () => void;
  chooseDialogue: (choiceId: string) => void;

  buyPlot: (plotId: string) => void;
  buildBusiness: (plotId: string, type: keyof typeof BUSINESS_DEFS) => void;
  upgradeBusiness: (plotId: string) => void;
  repairBusiness: (plotId: string) => void;
  toggleEmployee: (plotId: string) => void;
  hirePromoter: (plotId: string, mode: PromoterMode) => void;
  dismissPromoter: (plotId: string) => void;
  openInvite: (npcId: string) => void;
  inviteNpc: (plotId: string) => void;
  closeInvite: () => void;
  openBoard: (boardId: BoardId) => void;
  buyBoardAd: (plotId: string) => void;
  toggleOpen: (plotId: string) => void;
  changePrice: (
    plotId: string,
    level: 'low' | 'normal' | 'high',
  ) => void;
  sellToBank: (plotId: string) => void;
  workAtBusiness: (plotId: string) => void;
  takeNpcJob: () => void;

  eatNpc: (meal: 'snack' | 'meal') => void;
  eatAtCafe: (plotId: string, meal: 'snack' | 'meal') => void;
  eatWorkshopSnack: () => void;
  sleepNpcHotel: () => void;
  sleepAtHotel: (plotId: string) => void;
  sleepWorkshop: () => void;
  healAtClinic: () => void;

  finishMonth: (slept: boolean, sleepEnergy?: number) => void;
  wakeUp: () => void;
  restartAfterDeath: (confirmation: string) => void;
  triggerDeath: () => void;
}

export const useGame = create<GameStore>((set, get) => {
  function sfx(name: SoundName): void {
    playSound(name, get().settings.volume);
  }

  function notify(text: string, tone: Toast['tone'] = 'info'): void {
    const toast: Toast = { id: ++toastCounter, text, tone };
    set((state) => ({ toasts: [...state.toasts.slice(-3), toast] }));
    if (tone === 'info') sfx('notify');
    if (typeof window !== 'undefined') {
      window.setTimeout(() => {
        set((state) => ({
          toasts: state.toasts.filter((item) => item.id !== toast.id),
        }));
      }, tone === 'bad' ? 5200 : 4200);
    }
  }

  function fail(text: string): void {
    sfx('error');
    notify(text, 'bad');
  }

  function presentCutscene(next: Omit<CutsceneState, 'id'>): void {
    cutsceneCounter += 1;
    set({
      cutscene: { ...next, id: cutsceneCounter },
      overlay: null,
      dialogue: null,
      ambientSpeech: null,
      nearby: null,
    });
  }

  function refreshPlots(plots: Record<string, PlotState>): Record<string, PlotState> {
    return plots;
  }

  function persist(): void {
    void get().saveNow();
  }

  function withScore(plots: Record<string, PlotState>): {
    plots: Record<string, PlotState>;
    villageScore: number;
  } {
    return { plots: refreshPlots(plots), villageScore: calculateVillageScore(plots) };
  }

  function findPlayerBusiness(plotId: string): {
    plot: PlotState;
    business: BusinessState;
  } | null {
    const plot = get().plots[plotId];
    if (!plot || plot.ownerId !== PLAYER_ID || !plot.business) return null;
    return { plot, business: plot.business };
  }

  function updateBusiness(
    plotId: string,
    update: (business: BusinessState) => BusinessState,
  ): Record<string, PlotState> | null {
    const found = findPlayerBusiness(plotId);
    if (!found) return null;
    const plots = {
      ...get().plots,
      [plotId]: {
        ...found.plot,
        business: update(found.business),
      },
    };
    return plots;
  }

  function maybeFinishFirstDeal(player: PlayerState): {
    player: PlayerState;
    message: string | null;
  } {
    if (player.questStage !== 2) return { player, message: null };
    const owns = ownedPlotCount(get().plots) > 0;
    if (!owns) return { player, message: null };
    const result = completeFirstDeal(player, true);
    if (!result.ok) return { player, message: null };
    notify(result.message, 'quest');
    sfx('quest');
    return { player: result.player, message: result.message };
  }

  function withTutorial(player: PlayerState, walked = tutorialWalk): PlayerState {
    const plots = get().plots;
    const step = resolveTutorialStep(player.tutorialStep, {
      questStage: player.questStage,
      ownedPlots: ownedPlotCount(plots),
      ownedBusinesses: ownedBusinessCount(plots, PLAYER_ID),
      walked,
    });
    return step === player.tutorialStep ? player : { ...player, tutorialStep: step };
  }

  function resolveAmbientQuest(
    player: PlayerState,
    npcId: string,
  ): { player: PlayerState; done: boolean; lineText: string; message: string | null } {
    const active = activeQuest(player.questStage);
    const target = questTarget(active?.id);
    if (active && target?.kind === 'ambientNpc' && target.id === npcId) {
      const completion = NPC_QUEST_COMPLETIONS[active.id]?.(player);
      if (completion?.ok) {
        return {
          player: withTutorial(completion.player),
          done: true,
          lineText: NPC_QUEST_LINES[npcId] ?? completion.message,
          message: completion.message,
        };
      }
    }
    return { player, done: false, lineText: '', message: null };
  }

  return {
    screen: 'menu',
    cycle: 1,
    cycleTime: 0,
    durationYears: 2,
    maxCycles: 24,
    player: makeEmptyPlayer(),
    plots: makeEmptyPlots(),
    deathMode: 'soft',
    villageScore: 0,
    overlay: null,
    cutscene: null,
    dialogue: null,
    ambientSpeech: null,
    nearby: null,
    selectedPlotId: null,
    summary: null,
    summaryFinal: false,
    partyCompleted: false,
    endless: false,
    settings: readSettings(),
    saveExists: false,
    saveLabel: '',
    lastSavedAt: null,
    menuBusy: false,
    toasts: [],
    adBusy: false,
    audioMuted: false,
    questCardHidden: readQuestCardHidden(),
    boards: emptyBoards(),
    inviteNpcId: null,
    inviteResult: null,
    activeBoardId: null,
    inviteTrip: null,

    setAudioMuted: (muted) => {
      if (get().audioMuted === muted) return;
      set({ audioMuted: muted });
    },

    setQuestCardHidden: (hidden) => {
      set({ questCardHidden: hidden });
      writeQuestCardHidden(hidden);
    },

    requestRewardedAd: async () => {
      const state = get();
      if (state.screen !== 'game' || state.adBusy) return;
      if (!platform.isRewardedAvailable()) return;
      if (!canClaimRewardedAd(state.player, state.cycle)) return;
      const startCycle = state.cycle;
      set({ adBusy: true });
      let result: RewardedAdResult;
      try {
        result = await platform.showRewardedVideo();
      } catch {
        result = { rewarded: false, outcome: 'error' };
      }
      try {
        const current = get();
        if (
          result.rewarded &&
          result.outcome === 'rewarded' &&
          current.screen === 'game' &&
          current.cycle === startCycle &&
          canClaimRewardedAd(current.player, current.cycle)
        ) {
          set({ player: applyRewardedAp(current.player, current.cycle) });
          sfx('notify');
          notify('Награда за рекламу: +1 ОД.', 'good');
          persist();
        } else if (result.outcome === 'closed') {
          notify('Реклама закрыта без награды.', 'info');
        } else if (result.outcome === 'error' || result.outcome === 'unavailable') {
          notify('Реклама сейчас недоступна. Попробуйте позже.', 'bad');
        }
      } finally {
        set({ adBusy: false });
      }
    },

    completeTutorialStep: () => {
      const state = get();
      if (state.player.tutorialStep >= TUTORIAL_COMPLETE) return;
      const base: PlayerState = {
        ...state.player,
        tutorialStep: state.player.tutorialStep + 1,
      };
      const player = withTutorial(base, 0);
      tutorialWalk = 0;
      tutorialLastX = null;
      tutorialLastZ = null;
      set({ player });
      persist();
    },

    notify,

    refreshSaveInfo: async () => {
      const record = await loadGameRecord();
      set({
        saveExists: record !== null,
        saveLabel: record?.label ?? '',
        lastSavedAt: record?.savedAt ?? null,
      });
    },

    saveNow: async () => {
      const state = get();
      if (state.screen !== 'game' || state.cutscene !== null) return;
      const snapshot = snapshotOf(state);
      await saveGameRecord(snapshot);
      set({
        saveExists: true,
        lastSavedAt: snapshot.savedAt,
        saveLabel: makeSaveLabel(snapshot),
      });
    },

    deleteSave: async () => {
      await deleteGameRecord();
      set({ saveExists: false, saveLabel: '', lastSavedAt: null });
      notify('Сохранение удалено.', 'info');
    },

    updateSettings: (patch) => {
      const settings = sanitizeSettings({
        ...get().settings,
        ...patch,
      });
      set({ settings });
      try {
        localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
      } catch {
        // Настройки не критичны для игры.
      }
    },

    startNewGame: (options) => {
      const duration =
        DURATION_OPTIONS.find((item) => item.years === options.years) ??
        DURATION_OPTIONS[0];
      const player = makePlayer(options);
      resetRuntime();
      resetAdHistory();
      set({
        screen: 'game',
        cycle: 1,
        cycleTime: 0,
        durationYears: duration.years,
        maxCycles: duration.cycles,
        player,
        plots: makeEmptyPlots(),
        deathMode: options.deathMode,
        villageScore: 0,
        overlay: null,
        cutscene: null,
        dialogue: null,
        ambientSpeech: null,
        nearby: null,
        selectedPlotId: null,
        summary: null,
        summaryFinal: false,
        partyCompleted: false,
        endless: false,
        adBusy: false,
        toasts: [],
        boards: emptyBoards(),
        inviteNpcId: null,
        inviteResult: null,
        activeBoardId: null,
        inviteTrip: null,
      });
      notify(
        `${player.name}, добро пожаловать в Тихие Ключи. Никита ждёт на площади.`,
        'good',
      );
      sfx('quest');
      persist();
    },

    continueGame: async () => {
      set({ menuBusy: true });
      const record = await loadGameRecord();
      if (!record) {
        set({ menuBusy: false });
        fail('Сохранение не найдено.');
        return;
      }
      const snapshot = record.snapshot;
      const plots = hydratePlots(snapshot.plots);
      const player = hydratePlayer(snapshot.player);
      const partyCompleted = Boolean(snapshot.partyCompleted);
      const endless = Boolean(snapshot.endless);
      resetRuntime();
      set({
        screen: 'game',
        cycle: Math.max(1, snapshot.cycle),
        cycleTime: partyCompleted ? 0 : clamp(snapshot.time, 0, CYCLE_SECONDS),
        durationYears: snapshot.durationYears ?? 2,
        maxCycles:
          snapshot.maxCycles ??
          (snapshot.durationYears ?? 2) * 12,
        player,
        plots,
        deathMode: snapshot.deathMode ?? 'soft',
        villageScore: snapshot.villageScore ?? calculateVillageScore(plots),
        overlay: partyCompleted ? 'finale' : null,
        cutscene: null,
        dialogue: null,
        ambientSpeech: null,
        nearby: null,
        selectedPlotId: null,
        summary: null,
        summaryFinal: false,
        endless,
        partyCompleted,
        settings: {
          ...(snapshot.settings ? sanitizeSettings(snapshot.settings) : get().settings),
          cutscenes: get().settings.cutscenes,
        },
        saveExists: true,
        saveLabel: record.label,
        lastSavedAt: record.savedAt,
        menuBusy: false,
        adBusy: false,
        toasts: [],
        boards: hydrateBoards(snapshot.boards),
        inviteNpcId: null,
        inviteResult: null,
        activeBoardId: null,
        inviteTrip: null,
      });
      if (!partyCompleted) {
        notify('Партия загружена. Продолжайте с того же места.', 'good');
        sfx('notify');
      }
    },

    leaveToMenu: () => {
      if (get().screen === 'game') {
        void get().saveNow();
      }
      sfx('notify');
      set({
        screen: 'menu',
        overlay: null,
        cutscene: null,
        dialogue: null,
        ambientSpeech: null,
        nearby: null,
        selectedPlotId: null,
        summary: null,
        summaryFinal: false,
        partyCompleted: false,
        endless: false,
        adBusy: false,
        toasts: [],
        inviteNpcId: null,
        inviteResult: null,
        activeBoardId: null,
        inviteTrip: null,
      });
    },

    extendParty: (choice) => {
      const state = get();
      if (state.overlay !== 'finale') return;
      const next = applyExtension(
        {
          cycle: state.cycle,
          maxCycles: state.maxCycles,
          durationYears: state.durationYears,
          endless: state.endless,
        },
        choice,
      );
      const monthsLeft = Math.max(0, next.maxCycles - state.cycle);
      set({
        durationYears: next.durationYears,
        maxCycles: next.maxCycles,
        endless: next.endless,
        cycle: state.cycle + 1,
        cycleTime: 0,
        overlay: null,
        summary: null,
        summaryFinal: false,
        partyCompleted: false,
        nearby: null,
        selectedPlotId: null,
        inviteTrip: null,
      });
      notify(
        next.endless
          ? 'Бессрочная игра: развивайте долину в своём темпе.'
          : `Партия продолжена: впереди ещё ${monthsLeft} ${plural(monthsLeft, 'месяц', 'месяца', 'месяцев')}.`,
        'good',
      );
      sfx('quest');
      persist();
    },

    deleteCompletedParty: async () => {
      await deleteGameRecord();
      set({
        screen: 'menu',
        overlay: null,
        cutscene: null,
        dialogue: null,
        ambientSpeech: null,
        nearby: null,
        selectedPlotId: null,
        summary: null,
        summaryFinal: false,
        partyCompleted: false,
        endless: false,
        adBusy: false,
        saveExists: false,
        saveLabel: '',
        lastSavedAt: null,
        toasts: [],
        inviteNpcId: null,
        inviteResult: null,
        activeBoardId: null,
        inviteTrip: null,
        boards: emptyBoards(),
      });
      notify('Сохранение удалено. Долина ждёт новой истории.', 'info');
    },

    advance: (dt, pose) => {
      const initial = get();
      if (initial.screen !== 'game' || initial.overlay !== null || initial.cutscene !== null) return;
      const step = Math.min(dt, 0.1);
      if (step <= 0) return;
      if (initial.ambientSpeech && pose.moving) {
        set({ ambientSpeech: null });
      }

      if (initial.player.tutorialStep === 0) {
        if (tutorialLastX === null || tutorialLastZ === null) {
          tutorialLastX = pose.x;
          tutorialLastZ = pose.z;
        } else {
          const dx = pose.x - tutorialLastX;
          const dz = pose.z - tutorialLastZ;
          tutorialLastX = pose.x;
          tutorialLastZ = pose.z;
          if (pose.moving) {
            const distance = Math.hypot(dx, dz);
            if (distance < 5) tutorialWalk += distance;
          }
        }
        if (tutorialWalk >= TUTORIAL_WALK_DISTANCE) {
          const current = get();
          const next = withTutorial(current.player, tutorialWalk);
          if (next !== current.player) {
            set({ player: next });
            tutorialWalk = 0;
            tutorialLastX = pose.x;
            tutorialLastZ = pose.z;
          }
        }
      } else if (tutorialWalk !== 0 || tutorialLastX !== null || tutorialLastZ !== null) {
        tutorialWalk = 0;
        tutorialLastX = null;
        tutorialLastZ = null;
      }

      pendingTime += step;
      if (pose.moving) {
        pendingHunger += step * (pose.running ? 1 / 3.5 : 1 / 5);
        pendingEnergy += step * (pose.running ? 1 / 2.5 : 1 / 6);
      }
      flushTimer += step;
      if (flushTimer < 0.2) return;

      const state = get();
      if (state.screen !== 'game' || state.overlay !== null) {
        resetRuntime();
        return;
      }
      const elapsed = pendingTime;
      const hunger = clamp(state.player.hunger - pendingHunger, 0, 100);
      const energy = clamp(state.player.energy - pendingEnergy, 0, 100);
      const starving = hunger <= 0.001;
      const exhausted = energy <= 0.001;
      const healthRate = starving && exhausted ? 10 : starving || exhausted ? 5 : 0;
      let health = state.player.health;
      if (healthRate > 0) {
        health = clamp(health - (healthRate / 60) * elapsed, 0, 100);
      }
      const cycleTime = state.cycleTime + elapsed;
      const previousHunger = state.player.hunger;
      const previousEnergy = state.player.energy;
      const previousHealth = state.player.health;
      const player: PlayerState = {
        ...state.player,
        hunger,
        energy,
        health,
        x: pose.x,
        z: pose.z,
        yaw: pose.yaw,
      };

      pendingTime = 0;
      pendingHunger = 0;
      pendingEnergy = 0;
      flushTimer = 0;

      set({ player, cycleTime });

      if (previousHunger >= 20 && hunger < 20) {
        notify('Голод ниже 20: скорость и доход бизнесов падают.', 'bad');
        sfx('error');
      }
      if (previousEnergy >= 20 && energy < 20) {
        notify('Энергия ниже 20: бег недоступен, доход падает.', 'bad');
        sfx('error');
      }
      if (previousHealth > 25 && health <= 25 && health > 0) {
        notify('Здоровье на исходе. Загляните в клинику.', 'bad');
      }

      if (health <= 0) {
        get().triggerDeath();
        return;
      }
      if (cycleTime >= CYCLE_SECONDS) {
        get().finishMonth(false, energy);
      }
    },

    setNearby: (nearby) => {
      const state = get();
      const speech = state.ambientSpeech;
      if (
        speech &&
        (nearby?.kind !== 'ambientNpc' || nearby.npcId !== speech.npcId)
      ) {
        set({ ambientSpeech: null });
      }
      if (sameNearby(state.nearby, nearby)) return;
      set({ nearby });
    },

    talkToAmbientNpc: (npcId) => {
      const state = get();
      if (state.screen !== 'game' || state.overlay !== null) return;
      const npc = AMBIENT_NPC_BY_ID.get(npcId);
      if (!npc) return;
      const quest = resolveAmbientQuest(state.player, npcId);
      if (quest.done) {
        set({
          player: quest.player,
          ambientSpeech: {
            npcId,
            speaker: npc.name,
            text: quest.lineText,
            lineIndex: 0,
          },
          nearby: state.nearby,
        });
        notify(quest.message ?? quest.lineText, 'quest');
        sfx('quest');
        persist();
        return;
      }
      const current = state.ambientSpeech;
      const lineIndex =
        current && current.npcId === npcId
          ? nextAmbientLine(current.lineIndex, npc.lines.length)
          : 0;
      set({
        ambientSpeech: {
          npcId,
          speaker: npc.name,
          text: npc.lines[lineIndex],
          lineIndex,
        },
      });
      sfx('notify');
    },

    dismissAmbientSpeech: () => {
      if (get().ambientSpeech === null) return;
      set({ ambientSpeech: null });
    },

    interact: () => {
      const state = get();
      if (state.screen !== 'game' || state.overlay !== null) return;
      const nearby = state.nearby;
      if (!nearby) return;
      if (nearby.kind === 'ambientNpc') {
        const npcId = nearby.npcId;
        if (!npcId) return;
        const info = inviteNpcById(npcId);
        const named = AMBIENT_NPC_BY_ID.get(npcId);
        if (!info) return;
        if (info.kind === 'resident') {
          get().openInvite(npcId);
          return;
        }
        if (!named) return;
        const opens = openBusinessesOf(state.plots, state.player.id);
        if (opens.length === 0) {
          get().talkToAmbientNpc(npcId);
          return;
        }
        const quest = resolveAmbientQuest(state.player, npcId);
        const player = quest.player;
        const lineText = quest.done ? quest.lineText : named.lines[0];
        const check = inviteBlockReason(player, state.cycle, npcId, state.plots, player.id);
        const dialogue: DialogueState = {
          speaker: named.name,
          npcId,
          lines: [lineText],
          lineIndex: 0,
          choices: [
            {
              id: 'npc:invite',
              label: 'Пригласить в бизнес',
              hint: check.ok
                ? `Осталось приглашений: ${invitesLeft(player, state.cycle)} из ${INVITE_LIMIT_PER_CYCLE}`
                : inviteBlockCopy(check.reason ?? 'no-business'),
              disabled: !check.ok,
            },
            { id: 'npc:talk', label: 'Просто поговорить' },
            { id: 'npc:leave', label: 'Уйти' },
          ],
        };
        sfx('click');
        set({ player, overlay: 'dialogue', dialogue, ambientSpeech: null });
        if (quest.done) {
          notify(quest.message ?? lineText, 'quest');
          sfx('quest');
          persist();
        }
        return;
      }

      if (nearby.kind === 'landmark' && nearby.landmarkId) {
        const active = activeQuest(state.player.questStage);
        const target = questTarget(active?.id);
        const landmark =
          QUEST_LANDMARKS[nearby.landmarkId as keyof typeof QUEST_LANDMARKS];
        if (
          !active ||
          target?.kind !== 'landmark' ||
          target.id !== nearby.landmarkId ||
          !landmark
        ) {
          return;
        }
        const completion = LANDMARK_COMPLETIONS[active.id]?.(state.player);
        if (!completion?.ok) return;
        sfx('click');
        set({
          player: withTutorial(completion.player),
          overlay: 'dialogue',
          dialogue: {
            speaker: landmark.title,
            lines: [landmark.flavor, completion.message],
            lineIndex: 0,
          },
        });
        notify(completion.message, 'quest');
        sfx('quest');
        persist();
        return;
      }

      if (nearby.kind === 'board') {
        if (nearby.boardId) get().openBoard(nearby.boardId);
        return;
      }
      if (nearby.kind === 'promoterChief') {
        sfx('click');
        set({
          overlay: 'dialogue',
          dialogue: chiefPromoterDialogue(),
          ambientSpeech: null,
        });
        return;
      }

      sfx('click');

      if (nearby.kind === 'plot' && nearby.plotId) {
        set({ selectedPlotId: nearby.plotId, overlay: 'plot' });
        return;
      }
      if (nearby.kind === 'nikita') {
        const stage = state.player.questStage;
        if (stage === 0) {
          set({
            overlay: 'dialogue',
            dialogue: {
              speaker: 'Никита',
              lines: NIKITA_LINES,
              lineIndex: 0,
              choices: [
                {
                  id: 'quest1',
                  label: 'Взять письмо и задаток',
                  hint: `Награда ${formatMoney(1000)}`,
                },
              ],
            },
          });
        } else if (stage === 1) {
          set({
            overlay: 'dialogue',
            dialogue: {
              speaker: 'Никита',
              lines: [
                'Мастерская деда стоит у площади. Осмотри её: можно восстановить или продать материалы.',
              ],
              lineIndex: 0,
            },
          });
        } else if (stage === 2) {
          set({
            overlay: 'dialogue',
            dialogue: {
              speaker: 'Никита',
              lines: [
                'Земля в Тихом Ключе не пустует. Купи участок — и деревня поверит в тебя.',
              ],
              lineIndex: 0,
            },
          });
        } else {
          set({
            overlay: 'dialogue',
            dialogue: {
              speaker: 'Никита',
              lines: [
                'Ты уже сделал больше, чем я ожидал. Марина поможет с бумагами, а я пригляжу за площадью.',
              ],
              lineIndex: 0,
            },
          });
        }
        return;
      }
      if (nearby.kind === 'marina') {
        set({
          overlay: 'dialogue',
          dialogue: marinaDialogue(state.player, state.plots),
        });
        return;
      }
      if (nearby.kind === 'workshop') {
        if (state.player.questStage === 1) {
          set({
            overlay: 'dialogue',
            dialogue: {
              speaker: 'Мастерская деда',
              lines: WORKSHOP_LINES,
              lineIndex: 0,
              choices: [
                {
                  id: 'workshop-restore',
                  label: 'Восстановить мастерскую',
                  hint: `−${formatMoney(300)} · комната для сна и скидка на ремонт`,
                  disabled: state.player.cash < 300,
                },
                {
                  id: 'workshop-sell',
                  label: 'Продать материалы',
                  hint: `+${formatMoney(800)} · без комнаты`,
                },
              ],
            },
          });
        } else {
          set({ overlay: 'workshop' });
        }
        return;
      }
      if (nearby.kind === 'npc_cafe') {
        set({ overlay: 'cafe' });
        return;
      }
      if (nearby.kind === 'npc_hotel') {
        set({ overlay: 'hotel' });
        return;
      }
      if (nearby.kind === 'clinic') {
        set({ overlay: 'clinic' });
      }
    },

    openOverlay: (overlay) => {
      if (overlay === null) {
        set({ overlay: null });
        return;
      }
      sfx(overlay === 'map' ? 'map' : 'click');
      set({ overlay, ambientSpeech: null });
    },

    closeOverlay: () => {
      const state = get();
      if (state.overlay === 'finale') return;
      if (state.overlay === 'map') sfx('map');
      if (state.overlay === 'summary' && state.summaryFinal) {
        set({
          overlay: 'finale',
          summary: null,
          summaryFinal: false,
          nearby: null,
          dialogue: null,
          cycleTime: 0,
        });
        return;
      }
      if (state.overlay === 'summary') {
        if (state.adBusy) return;
        const summaryCycle = state.summary?.cycle ?? state.cycle;
        const history = readAdHistory();
        const shouldShow = shouldShowFullscreenAd(history, {
          summaryCycle,
          final: false,
          now: Date.now(),
        });
        if (!shouldShow) {
          set({ overlay: null, summary: null, nearby: null, cycleTime: 0 });
          return;
        }
        set({ adBusy: true });
        const finishSummary = (shown: boolean) => {
          if (shown) {
            saveAdHistory(
              recordFullscreenShown(readAdHistory(), summaryCycle, Date.now()),
            );
          }
          const current = get();
          if (current.overlay === 'summary' && !current.summaryFinal) {
            set({
              overlay: null,
              summary: null,
              nearby: null,
              cycleTime: 0,
              adBusy: false,
            });
          } else {
            set({ adBusy: false });
          }
        };
        void platform
          .showFullscreenAdv()
          .then((result) => finishSummary(result.shown))
          .catch(() => finishSummary(false));
        return;
      }
      if (state.overlay === 'settings' || state.overlay === 'controls') {
        set({ overlay: state.screen === 'menu' ? null : 'pause' });
        return;
      }
      if (state.overlay === 'pause') {
        set({ overlay: null });
        return;
      }
      set({
        overlay: null,
        dialogue: null,
        selectedPlotId: null,
        nearby: null,
        inviteNpcId: null,
        inviteResult: null,
        activeBoardId: null,
      });
    },

    togglePause: () => {
      const state = get();
      if (state.screen !== 'game') return;
      if (state.overlay === 'summary' || state.overlay === 'finale') return;
      if (state.overlay === 'pause') {
        set({ overlay: null });
        return;
      }
      if (state.overlay !== null) {
        get().closeOverlay();
        return;
      }
      set({ overlay: 'pause' });
      persist();
    },

    inspectPlot: (plotId) => {
      const state = get();
      if (state.screen !== 'game' || !state.plots[plotId]) return;
      sfx('click');
      set({ selectedPlotId: plotId, overlay: 'plot' });
    },

    advanceDialogue: () => {
      const dialogue = get().dialogue;
      if (!dialogue) return;
      if (dialogue.lineIndex < dialogue.lines.length - 1) {
        set({
          dialogue: { ...dialogue, lineIndex: dialogue.lineIndex + 1 },
        });
        return;
      }
      if (dialogue.choices && dialogue.choices.length > 0) return;
      set({ overlay: null, dialogue: null, nearby: null });
    },

    chooseDialogue: (choiceId) => {
      const state = get();
      const dialogue = state.dialogue;
      if (!dialogue) return;

      if (choiceId.startsWith('chief:')) {
        const topic = choiceId.slice('chief:'.length);
        if (topic === 'bye') {
          set({ overlay: null, dialogue: null, nearby: null });
          return;
        }
        set({ dialogue: chiefPromoterDialogue(topic === 'menu' ? undefined : topic) });
        return;
      }
      if (choiceId === 'npc:invite' || choiceId === 'npc:talk' || choiceId === 'npc:leave') {
        const npcId = dialogue.npcId;
        if (!npcId) return;
        if (choiceId === 'npc:leave') {
          set({ overlay: null, dialogue: null, nearby: null });
          return;
        }
        if (choiceId === 'npc:talk') {
          set({ overlay: null, dialogue: null, ambientSpeech: null });
          get().talkToAmbientNpc(npcId);
          return;
        }
        set({ overlay: null, dialogue: null });
        get().openInvite(npcId);
        return;
      }

      if (choiceId === 'quest1') {
        const result = talkToNikita(state.player);
        if (!result.ok) {
          fail(result.message);
          return;
        }
        set({
          player: withTutorial(result.player),
          dialogue: {
            speaker: 'Никита',
            lines: [
              'Вот письмо деда и задаток — $1 000. Мастерская у площади, ключ под крыльцом.',
              'Начни с малого. А если решишь остаться — деревня это заметит.',
            ],
            lineIndex: 0,
          },
        });
        notify(result.message, 'quest');
        sfx('quest');
        persist();
        return;
      }

      if (choiceId === 'marina-free') {
        const result = claimFreeLicense(state.player);
        if (!result.ok) {
          fail(result.message);
          return;
        }
        set({
          player: result.player,
          dialogue: marinaDialogue(result.player, state.plots, result.message),
        });
        notify(result.message, 'quest');
        sfx('quest');
        persist();
        return;
      }

      if (choiceId === 'marina-buy') {
        const result = buyLicense(state.player, state.plots);
        if (!result.ok) {
          fail(result.message);
          return;
        }
        set({
          player: result.player,
          dialogue: marinaDialogue(result.player, state.plots, result.message),
        });
        notify(result.message, 'good');
        sfx('cash');
        persist();
        return;
      }

      if (choiceId === 'marina-advice') {
        set({ dialogue: marinaAdviceDialogue() });
        return;
      }

      if (choiceId === 'workshop-restore' || choiceId === 'workshop-sell') {
        const choice: WorkshopChoice =
          choiceId === 'workshop-restore' ? 'restore' : 'sell';
        const result = chooseWorkshop(state.player, choice);
        if (!result.ok) {
          fail(result.message);
          return;
        }
        let player = result.player;
        const deal = maybeFinishFirstDeal(player);
        player = withTutorial(deal.player);
        const lines = [result.message];
        if (deal.message) lines.push(deal.message);
        if (choice === 'restore') {
          lines.push('Теперь в мастерской можно бесплатно спать и перекусывать раз в месяц.');
        } else {
          lines.push('Мастерская опустела. Зато в кармане стало тяжелее.');
        }
        set({
          player,
          villageScore: calculateVillageScore(get().plots),
          dialogue: {
            speaker: 'Мастерская деда',
            lines,
            lineIndex: 0,
          },
        });
        notify(result.message, choice === 'sell' ? 'good' : 'quest');
        sfx(choice === 'sell' ? 'cash' : 'quest');
        persist();
      }
    },

    buyPlot: (plotId) => {
      const state = get();
      const def = PLOT_BY_ID[plotId];
      const plot = state.plots[plotId];
      if (!def || !plot) return;
      if (plot.ownerId) {
        fail('Этот участок уже занят.');
        return;
      }
      if (state.player.ap < 1) {
        fail('Нужен 1 ОД: очки действий восстанавливаются в следующем месяце.');
        return;
      }
      if (state.player.cash < def.price) {
        fail(`Не хватает денег. Участок стоит ${formatMoney(def.price)}.`);
        return;
      }
      let player: PlayerState = {
        ...state.player,
        cash: state.player.cash - def.price,
        ap: state.player.ap - 1,
      };
      const plots: Record<string, PlotState> = {
        ...state.plots,
        [plotId]: {
          ...plot,
          ownerId: PLAYER_ID,
        },
      };
      set({
        player,
        ...withScore(plots),
        selectedPlotId: plotId,
        overlay: 'plot',
      });
      notify(
        `Участок №${def.index + 1} куплен за ${formatMoney(def.price)}. Теперь на нём можно построить бизнес.`,
        'good',
      );
      sfx('cash');
      const deal = maybeFinishFirstDeal(player);
      player = withTutorial(deal.player);
      if (player !== get().player) {
        set({ player });
      }
      persist();
    },

    buildBusiness: (plotId, type) => {
      const state = get();
      const def = PLOT_BY_ID[plotId];
      const plot = state.plots[plotId];
      const businessDef = BUSINESS_DEFS[type];
      if (!def || !plot || plot.ownerId !== PLAYER_ID) {
        fail('Строить можно только на своём участке.');
        return;
      }
      if (plot.business) {
        fail('На этом участке уже есть бизнес.');
        return;
      }
      if (!canBuildOnPlot(type, def)) {
        fail(`Для ${businessDef.name.toLowerCase()} нужен участок размера ${businessDef.size} или больше.`);
        return;
      }
      if (state.player.licenses < 1) {
        fail('Нужна лицензия на бизнес. Купите её у Марины на площади.');
        return;
      }
      if (state.player.ap < 1) {
        fail('Нужен 1 ОД: очки действий восстанавливаются в следующем месяце.');
        return;
      }
      const total = businessDef.buildCost;
      if (state.player.cash < total) {
        fail(`Не хватает денег на стройку: нужно ${formatMoney(total)}.`);
        return;
      }
      const business = createBusiness(type, state.cycle);
      business.constructionEndsCycle = state.cycle;
      let player: PlayerState = {
        ...state.player,
        cash: state.player.cash - total,
        ap: state.player.ap - 1,
        licenses: Math.max(0, state.player.licenses - 1),
      };
      let questMessage: string | null = null;
      if (player.questStage === QUEST_STAGE_SPECIALTY) {
        const quest = completeSpecialty(player, type);
        if (quest.ok) {
          player = quest.player;
          questMessage = quest.message;
        }
      } else if (player.questStage === QUEST_STAGE_SECOND_BUSINESS) {
        const quest = completeSecondBusiness(player, type);
        if (quest.ok) {
          player = quest.player;
          questMessage = quest.message;
        }
      }
      const plots: Record<string, PlotState> = {
        ...state.plots,
        [plotId]: {
          ...plot,
          business,
        },
      };
      set({ player, ...withScore(plots), selectedPlotId: plotId });
      const tutored = withTutorial(player);
      if (tutored !== player) {
        player = tutored;
        set({ player });
      }
      notify(
        `Стройка началась: ${businessDef.name.toLowerCase()} откроется в следующем месяце. Лицензия использована, в запасе осталось: ${player.licenses}.`,
        'good',
      );
      sfx('build');
      if (questMessage) {
        notify(questMessage, 'quest');
        sfx('quest');
      }
      persist();
    },

    upgradeBusiness: (plotId) => {
      const state = get();
      const found = findPlayerBusiness(plotId);
      if (!found) {
        fail('Здесь нечем управлять.');
        return;
      }
      const { business } = found;
      if (business.constructionEndsCycle !== null) {
        fail('Сначала дождитесь окончания стройки.');
        return;
      }
      if (business.level >= 3) {
        fail('Бизнес уже максимального уровня.');
        return;
      }
      if (state.player.ap < 1) {
        fail('Нужен 1 ОД: очки действий восстанавливаются в следующем месяце.');
        return;
      }
      const cost = upgradeCost(business.type, business.level);
      if (state.player.cash < cost) {
        fail(`Не хватает ${formatMoney(cost)} на улучшение.`);
        return;
      }
      const nextLevel = (business.level + 1) as 2 | 3;
      const plots = updateBusiness(plotId, (item) => ({
        ...item,
        level: nextLevel,
      }));
      if (!plots) return;
      set({
        player: { ...state.player, cash: state.player.cash - cost, ap: state.player.ap - 1 },
        ...withScore(plots),
      });
      const capacity = capacityFor(nextLevel, business.employee);
      notify(
        `${BUSINESS_DEFS[business.type].name} — теперь уровень ${nextLevel}. Вместимость выросла до ${capacity} ${plural(capacity, 'гость', 'гостя', 'гостей')}. Потрачено ${formatMoney(cost)} и 1 ОД.`,
        'good',
      );
      sfx('upgrade');
      persist();
    },

    repairBusiness: (plotId) => {
      const state = get();
      const found = findPlayerBusiness(plotId);
      if (!found) {
        fail('Здесь нечего ремонтировать.');
        return;
      }
      const { business } = found;
      if (business.condition >= 100) {
        fail('Бизнес и так в идеальном состоянии.');
        return;
      }
      if (state.player.ap < 1) {
        fail('Нужен 1 ОД: очки действий восстанавливаются в следующем месяце.');
        return;
      }
      const cost = repairCost(
        business.type,
        business.condition,
        state.player.repairDiscount,
      );
      if (state.player.cash < cost) {
        fail(`Не хватает ${formatMoney(cost)} на ремонт.`);
        return;
      }
      const plots = updateBusiness(plotId, (item) => ({
        ...item,
        condition: 100,
      }));
      if (!plots) return;
      set({
        player: { ...state.player, cash: state.player.cash - cost, ap: state.player.ap - 1 },
        ...withScore(plots),
      });
      notify(`Ремонт завершён: состояние 100%, потрачено ${formatMoney(cost)} и 1 ОД.`, 'good');
      sfx('repair');
      persist();
    },

    toggleEmployee: (plotId) => {
      const state = get();
      const found = findPlayerBusiness(plotId);
      if (!found) return;
      const hired = !found.business.employee;
      const plots = updateBusiness(plotId, (item) => ({
        ...item,
        employee: hired,
      }));
      if (!plots) return;
      set({ ...withScore(plots) });
      const salary = formatMoney(BUSINESS_DEFS[found.business.type].salary);
      const capacity = capacityFor(found.business.level, hired);
      notify(
        hired
          ? `Сотрудник нанят: вместимость выросла до ${capacity} ${plural(capacity, 'гость', 'гостя', 'гостей')}, зарплата ${salary} в месяц.`
          : `Сотрудник уволен: вместимость ${capacity} ${plural(capacity, 'гость', 'гостя', 'гостей')}, зарплата ${salary} больше не платится.`,
        hired ? 'good' : 'info',
      );
      persist();
    },

    hirePromoter: (plotId, mode) => {
      const found = findPlayerBusiness(plotId);
      if (!found) { fail('Здесь нечем управлять.'); return; }
      const { business } = found;
      if (business.constructionEndsCycle !== null) { fail('Сначала дождитесь окончания стройки.'); return; }
      if (!business.open) {
        fail('Бизнес закрыт — промоутер на паузе. Откройте бизнес, чтобы изменить оплату.');
        return;
      }
      if (business.promoter === mode) return;
      const plots = updateBusiness(plotId, (item) => ({ ...item, promoter: mode }));
      if (!plots) return;
      set({ ...withScore(plots) });
      const tail = `Он обойдёт ${PROMOTER_PITCHES} жителей; шанс, что житель согласится, — 75%.`;
      notify(
        mode === 'salary'
          ? `Промоутер нанят: фиксированная ЗП ${formatMoney(PROMOTER_SALARY)} в месяц. ${tail}`
          : `Промоутер нанят: ${Math.round(PROMOTER_SHARE_RATE * 100)}% от выручки бизнеса. ${tail}`,
        'good',
      );
      sfx('notify');
      persist();
    },

    dismissPromoter: (plotId) => {
      const found = findPlayerBusiness(plotId);
      if (!found || !found.business.promoter) return;
      const plots = updateBusiness(plotId, (item) => ({ ...item, promoter: null }));
      if (!plots) return;
      set({ ...withScore(plots) });
      notify('Промоутер уволен.', 'info');
      persist();
    },

    openInvite: (npcId) => {
      const state = get();
      if (state.screen !== 'game' || state.overlay !== null) return;
      if (!inviteNpcById(npcId)) return;
      sfx('click');
      set({ overlay: 'invite', inviteNpcId: npcId, inviteResult: null, dialogue: null, ambientSpeech: null });
    },

    inviteNpc: (plotId) => {
      const state = get();
      const npcId = state.inviteNpcId;
      if (state.screen !== 'game' || state.overlay !== 'invite' || !npcId) return;
      const npc = inviteNpcById(npcId);
      if (!npc) return;
      const check = inviteBusinessCheck(state.player, state.cycle, npcId, plotId, state.plots, state.player.id);
      if (!check.ok) {
        fail(inviteBlockCopy(check.reason ?? 'unknown-business'));
        return;
      }
      const plot = state.plots[plotId];
      const business = plot?.business;
      if (!business) return;
      const accepted = inviteRoll(state.cycle, npcId, plotId);
      const updatedBusiness: BusinessState = accepted
        ? {
            ...business,
            invitedVisits: business.invitedVisits + 1,
            invitedNames: [...business.invitedNames, npc.name],
          }
        : business;
      const plots = accepted
        ? {
            ...state.plots,
            [plotId]: { ...plot, business: updatedBusiness },
          }
        : state.plots;
      const breakdownBase = {
        cycle: state.cycle,
        plotId,
        boards: state.boards,
        villageScore: state.villageScore,
      };
      const counted =
        accepted &&
        clientsBreakdown({ ...breakdownBase, business: updatedBusiness }).servedInvited >
          clientsBreakdown({ ...breakdownBase, business }).servedInvited;
      const player = recordInvite(state.player, state.cycle, npcId);
      const nextTripId = (state.inviteTrip?.id ?? 0) + 1;
      const trip =
        accepted && counted && npc.kind === 'resident'
          ? { id: nextTripId, npcId, plotId }
          : state.inviteTrip;
      set({
        player,
        plots,
        inviteResult: { npcId, plotId, accepted, counted },
        inviteTrip: trip,
      });
      const def = BUSINESS_DEFS[business.type];
      if (accepted && counted) {
        notify(
          `Приглашение принято: ${npc.name} зайдёт в «${def.name}» (+1 гость в этом месяце).`,
          'good',
        );
        sfx('quest');
      } else if (accepted) {
        notify(
          `Приглашение принято: ${npc.name} придёт, но мест не хватает — в этом месяце гость не поместится (нужен сотрудник или уровень выше).`,
          'info',
        );
      } else {
        notify(`Приглашение отклонено: ${npc.name} в этом месяце не придёт.`, 'info');
      }
      persist();
    },

    closeInvite: () => {
      set({ overlay: null, inviteNpcId: null, inviteResult: null });
    },

    openBoard: (boardId) => {
      const state = get();
      if (state.screen !== 'game' || state.overlay !== null) return;
      if (!BOARD_BY_ID[boardId]) return;
      sfx('click');
      set({ overlay: 'board', activeBoardId: boardId });
    },

    buyBoardAd: (plotId) => {
      const state = get();
      const boardId = state.activeBoardId;
      if (state.screen !== 'game' || state.overlay !== 'board' || !boardId) return;
      const def = BOARD_BY_ID[boardId];
      if (!def) return;
      const check = boardBuyCheck(state.boards, boardId, plotId, state.plots, state.player.id, state.player.cash);
      if (!check.ok || !check.ad) {
        const missing = check.reason === 'no-cash' ? Math.max(0, def.price - state.player.cash) : 0;
        fail(boardBuyErrorText(check.reason ?? 'unknown-board', missing));
        return;
      }
      set({
        player: { ...state.player, cash: state.player.cash - check.price },
        boards: applyBoardOrder(state.boards, boardId, check.ad),
      });
      notify(
        `Плакат заказан: «${check.ad.name}» на доске «${def.name}» — +${Math.round(check.bonus * 100)}% к потоку в следующем месяце.`,
        'good',
      );
      sfx('cash');
      persist();
    },

    toggleOpen: (plotId) => {
      const state = get();
      const found = findPlayerBusiness(plotId);
      if (!found) return;
      const { business } = found;
      if (business.constructionEndsCycle !== null) {
        fail('Стройка ещё не завершена.');
        return;
      }
      if (!business.open && business.condition <= 25) {
        fail('Состояние слишком низкое. Сначала отремонтируйте бизнес.');
        return;
      }
      const plots = updateBusiness(plotId, (item) => ({
        ...item,
        open: !item.open,
      }));
      if (!plots) return;
      set({ ...withScore(plots) });
      notify(
        business.open
          ? 'Бизнес закрыт: доход остановлен; зарплаты, сырья и промоутера нет, но содержание и налоги остаются.'
          : 'Бизнес открыт: снова принимаете гостей.',
        'info',
      );
      persist();
    },

    changePrice: (plotId, level) => {
      const state = get();
      const found = findPlayerBusiness(plotId);
      if (!found) return;
      if (found.business.priceChangedCycle === state.cycle) {
        fail('Цену можно менять только раз в месяц.');
        return;
      }
      if (found.business.priceLevel === level) return;
      const plots = updateBusiness(plotId, (item) => ({
        ...item,
        priceLevel: level,
        priceChangedCycle: state.cycle,
      }));
      if (!plots) return;
      set({ ...withScore(plots) });
      const message =
        level === 'low'
          ? 'Цена снижена: чек −25%, поток +25%, деревня довольна на 1 балл больше.'
          : level === 'high'
            ? 'Цена повышена: чек +35%, поток −20%, деревня довольна на 1 балл меньше.'
            : 'Цена обычная: без бонусов и штрафов.';
      notify(message, 'info');
      persist();
    },

    sellToBank: (plotId) => {
      const state = get();
      const plot = state.plots[plotId];
      const def = PLOT_BY_ID[plotId];
      if (!plot || !def || plot.ownerId !== PLAYER_ID) {
        fail('Продать банку можно только своё имущество.');
        return;
      }
      const value = Math.round(propertyValue(def, plot.business) * 0.7);
      const plots: Record<string, PlotState> = {
        ...state.plots,
        [plotId]: {
          id: plotId,
          ownerId: null,
          business: null,
          listedPrice: null,
        },
      };
      set({
        player: { ...state.player, cash: state.player.cash + value },
        ...withScore(plots),
        overlay: null,
        selectedPlotId: null,
        nearby: null,
      });
      notify(
        `Банк выкупил участок с постройкой за ${formatMoney(value)} — это 70% стоимости. Участок снова свободен.`,
        'good',
      );
      sfx('cash');
      persist();
    },

    workAtBusiness: (plotId) => {
      const state = get();
      const found = findPlayerBusiness(plotId);
      if (!found) return;
      if (found.business.constructionEndsCycle !== null || !found.business.open) {
        fail('Смена доступна только в открытом бизнесе.');
        return;
      }
      if (state.player.workedCycle === state.cycle) {
        fail('Вы уже отработали смену в этом месяце.');
        return;
      }
      if (state.player.ap < 1) {
        fail('Нужен 1 ОД: очки действий восстанавливаются в следующем месяце.');
        return;
      }
      const plots = updateBusiness(plotId, (item) => ({
        ...item,
        shiftBonus: true,
      }));
      if (!plots) return;
      set({
        player: {
          ...state.player,
          cash: state.player.cash + 150,
          ap: state.player.ap - 1,
          workedCycle: state.cycle,
        },
        ...withScore(plots),
      });
      notify('Смена отработана: +$150 в карман и +10% к выручке бизнеса в этом месяце.', 'good');
      sfx('cash');
      persist();
    },

    takeNpcJob: () => {
      const state = get();
      if (ownedBusinessCount(state.plots, PLAYER_ID) > 0) {
        fail('Подработка у NPC доступна только без своего бизнеса.');
        return;
      }
      if (state.player.workedCycle === state.cycle) {
        fail('Вы уже работали в этом месяце.');
        return;
      }
      if (state.player.ap < 1) {
        fail('Нужен 1 ОД: очки действий восстанавливаются в следующем месяце.');
        return;
      }
      set({
        player: {
          ...state.player,
          cash: state.player.cash + 80,
          ap: state.player.ap - 1,
          workedCycle: state.cycle,
        },
      });
      notify('Подработка у NPC: +$80.', 'good');
      sfx('cash');
      persist();
    },

    eatNpc: (meal) => {
      const state = get();
      const price = meal === 'snack' ? NPC_SNACK_PRICE : NPC_MEAL_PRICE;
      const gain = meal === 'snack' ? NPC_SNACK_HUNGER : NPC_MEAL_HUNGER;
      if (state.player.hunger >= 100) {
        fail('Вы уже сыты.');
        return;
      }
      if (state.player.cash < price) {
        fail(`Не хватает ${formatMoney(price)}.`);
        return;
      }
      set({
        player: {
          ...state.player,
          cash: state.player.cash - price,
          hunger: clamp(state.player.hunger + gain, 0, 100),
        },
      });
      notify(`${meal === 'snack' ? 'Перекус' : 'Обед'} в кафе «Ключ»: ${formatMoney(price)}, голод +${gain}.`, 'good');
      sfx('eat');
      persist();
      if (state.settings.cutscenes) {
        presentCutscene(
          makeEatCutscene('npc-cafe', meal === 'snack' ? 'snack' : 'meal'),
        );
      }
    },

    eatAtCafe: (plotId, meal) => {
      const state = get();
      const found = findPlayerBusiness(plotId);
      if (!found || found.business.type !== 'cafe') {
        fail('Это не ваша кофейня.');
        return;
      }
      if (found.business.constructionEndsCycle !== null || !found.business.open) {
        fail('Кофейня закрыта.');
        return;
      }
      if (state.player.hunger >= 100) {
        fail('Вы уже сыты.');
        return;
      }
      const fullPrice = playerMealPrice(found.business.priceLevel);
      const price = meal === 'snack' ? Math.max(5, Math.round(fullPrice / 2)) : fullPrice;
      const gain = meal === 'snack' ? 50 : 100;
      const plots = updateBusiness(plotId, (item) => ({
        ...item,
        pendingRevenue: item.pendingRevenue + price,
      }));
      if (!plots) return;
      set({
        player: {
          ...state.player,
          hunger: clamp(state.player.hunger + gain, 0, 100),
        },
        ...withScore(plots),
      });
      notify(
        `${meal === 'snack' ? 'Перекус' : 'Обед'} в своей кофейне: ${formatMoney(price)} зачтено в выручку.`,
        'good',
      );
      sfx('eat');
      persist();
      if (state.settings.cutscenes) {
        presentCutscene(
          makeEatCutscene('own-cafe', meal === 'snack' ? 'snack' : 'meal', plotId),
        );
      }
    },

    eatWorkshopSnack: () => {
      const state = get();
      if (state.player.questFlags.workshop !== 'restore') {
        fail('В мастерской нечем перекусить.');
        return;
      }
      if (!workshopFoodAvailable(state.player, state.cycle)) {
        fail('Чай с бутербродом уже был в этом месяце.');
        return;
      }
      if (state.player.hunger >= 100) {
        fail('Вы уже сыты.');
        return;
      }
      if (state.player.cash < WORKSHOP_SNACK_PRICE) {
        fail('Не хватает $10.');
        return;
      }
      const player = markWorkshopSnack(
        {
          ...state.player,
          cash: state.player.cash - WORKSHOP_SNACK_PRICE,
          hunger: clamp(state.player.hunger + WORKSHOP_SNACK_HUNGER, 0, 100),
        },
        state.cycle,
      );
      set({ player });
      notify('Чай с бутербродом: $10, голод +30. Раз в месяц.', 'good');
      sfx('eat');
      persist();
      if (state.settings.cutscenes) {
        presentCutscene(makeEatCutscene('workshop', 'tea'));
      }
    },

    sleepNpcHotel: () => {
      const state = get();
      if (state.player.cash < NPC_HOTEL_PRICE) {
        fail('Не хватает $60 на ночь в отеле.');
        return;
      }
      set({
        player: { ...state.player, cash: state.player.cash - NPC_HOTEL_PRICE },
      });
      sfx('sleep');
      if (state.settings.cutscenes) {
        presentCutscene(makeSleepCutscene('npc-hotel', 100));
        return;
      }
      get().finishMonth(true, 100);
    },

    sleepAtHotel: (plotId) => {
      const state = get();
      const found = findPlayerBusiness(plotId);
      if (!found || found.business.type !== 'hotel') {
        fail('Это не ваш отель.');
        return;
      }
      if (found.business.constructionEndsCycle !== null || !found.business.open) {
        fail('Отель закрыт.');
        return;
      }
      const price = playerSleepPrice(found.business.priceLevel);
      const plots = updateBusiness(plotId, (item) => ({
        ...item,
        pendingRevenue: item.pendingRevenue + price,
      }));
      if (!plots) return;
      set({ ...withScore(plots) });
      notify(`Ночь в своём отеле: ${formatMoney(price)} зачтено в выручку.`, 'good');
      sfx('sleep');
      if (state.settings.cutscenes) {
        presentCutscene(makeSleepCutscene('own-hotel', 100, plotId));
        return;
      }
      get().finishMonth(true, 100);
    },

    sleepWorkshop: () => {
      const state = get();
      if (state.player.questFlags.workshop !== 'restore') {
        fail('В мастерской негде спать.');
        return;
      }
      const left = workshopSleepsLeft(state.player.workshopSleep, state.cycle);
      if (!canSleepWorkshop(state.player.workshopSleep, state.cycle)) {
        fail(
          `В этом году лимит ${WORKSHOP_SLEEPS_PER_YEAR} ночёвки в мастерской исчерпан. Переночуйте в отеле или ждите следующий год.`,
        );
        return;
      }
      const energy = clamp(state.player.energy + 60, 0, 100);
      set({
        player: {
          ...state.player,
          workshopSleep: recordWorkshopSleep(
            state.player.workshopSleep,
            state.cycle,
          ),
        },
      });
      notify(
        `Сон в мастерской: энергия +60. Бесплатных ночёвок в этом году осталось: ${left - 1} из ${WORKSHOP_SLEEPS_PER_YEAR}.`,
        'good',
      );
      sfx('sleep');
      if (state.settings.cutscenes) {
        presentCutscene(makeSleepCutscene('workshop', energy));
        return;
      }
      get().finishMonth(true, energy);
    },

    healAtClinic: () => {
      const state = get();
      if (state.player.health >= 100) {
        fail('Здоровье уже полное.');
        return;
      }
      if (state.player.cash < CLINIC_PRICE) {
        fail('Не хватает $50 на лечение.');
        return;
      }
      set({
        player: {
          ...state.player,
          cash: state.player.cash - CLINIC_PRICE,
          health: clamp(state.player.health + CLINIC_HEAL, 0, 100),
        },
      });
      notify(`Лечение в клинике: −$50, здоровье +${CLINIC_HEAL}.`, 'good');
      sfx('cash');
      persist();
    },

    finishCutscene: () => {
      const current = get().cutscene;
      if (!current) return;
      set({ cutscene: null });
      if (current.sleepEnergy !== null) {
        get().finishMonth(true, current.sleepEnergy);
      }
    },

    finishMonth: (slept, sleepEnergy) => {
      const state = get();
      if (state.overlay === 'summary') return;
      const result = endMonth({
        cycle: state.cycle,
        player: state.player,
        plots: state.plots,
        villageScore: state.villageScore,
        boards: state.boards,
        slept,
        sleepEnergy,
      });
      let player = result.player;
      let summary = result.summary;
      const tycoon = completeTycoon(player, summary.capital);
      if (tycoon.ok) {
        player = tycoon.player;
        summary = withQuestReward(
          summary,
          tycoon.reward,
          'Квест «Хозяин долины» — награда',
          calculateCapital(player.cash, result.plots),
        );
      }
      const final = isPartyFinal({
        cycle: state.cycle,
        maxCycles: state.maxCycles,
        durationYears: state.durationYears,
        endless: state.endless,
      });
      set({
        cycle: final ? state.cycle : state.cycle + 1,
        cycleTime: 0,
        player,
        plots: result.plots,
        boards: result.boards,
        villageScore: result.villageScore,
        summary,
        summaryFinal: final,
        partyCompleted: final ? true : state.partyCompleted,
        overlay: 'summary',
        cutscene: null,
        dialogue: null,
        ambientSpeech: null,
        nearby: null,
        selectedPlotId: null,
        inviteNpcId: null,
        inviteResult: null,
        activeBoardId: null,
        inviteTrip: null,
      });
      resetRuntime();
      const tutored = withTutorial(get().player);
      if (tutored !== get().player) set({ player: tutored });
      sfx('month');
      if (tycoon.ok) {
        notify(tycoon.message, 'quest');
        sfx('quest');
      }
      persist();
      void platform
        .submitScore(summary.capital)
        .then((accepted) => {
          if (accepted) invalidateLeaderboardCache(platform.kind);
        })
        .catch(() => {
          // Ошибки лидерборда не влияют на игру.
        });
    },

    wakeUp: () => {
      const state = get();
      if (state.deathMode === 'hard') {
        fail('В хардкорном режиме выбора нет — только начать заново.');
        return;
      }
      const player: PlayerState = {
        ...state.player,
        cash: 0,
        health: 50,
        hunger: 50,
        energy: 50,
        x: CLINIC_POSITION.x,
        z: CLINIC_POSITION.z + 7,
        yaw: Math.PI,
        deaths: state.player.deaths + 1,
      };
      resetRuntime();
      set({
        screen: 'game',
        player,
        overlay: null,
        cutscene: null,
        dialogue: null,
        ambientSpeech: null,
        nearby: null,
        selectedPlotId: null,
        inviteNpcId: null,
        inviteResult: null,
        activeBoardId: null,
        inviteTrip: null,
      });
      notify('Вы очнулись в клинике. Деньги потеряны, недвижимость сохранена.', 'bad');
      persist();
    },

    restartAfterDeath: (confirmation) => {
      if (confirmation.trim().toUpperCase() !== 'ПОТЕРЯТЬ') {
        fail('Введите слово ПОТЕРЯТЬ, чтобы подтвердить полный вайп.');
        return;
      }
      const state = get();
      const player = makePlayer({
        name: state.player.name,
        character: state.player.character,
        deathMode: state.deathMode,
        years: state.durationYears,
      });
      player.deaths = state.player.deaths + 1;
      resetRuntime();
      resetAdHistory();
      set({
        screen: 'game',
        player,
        plots: makeEmptyPlots(),
        villageScore: 0,
        overlay: null,
        cutscene: null,
        dialogue: null,
        ambientSpeech: null,
        nearby: null,
        selectedPlotId: null,
        adBusy: false,
        boards: emptyBoards(),
        inviteNpcId: null,
        inviteResult: null,
        activeBoardId: null,
        inviteTrip: null,
      });
      notify('Полный вайп. Деревня ждёт нового начала.', 'bad');
      sfx('death');
      persist();
    },

    triggerDeath: () => {
      const state = get();
      if (state.screen === 'death') return;
      set({
        screen: 'death',
        overlay: null,
        cutscene: null,
        dialogue: null,
        ambientSpeech: null,
        nearby: null,
        selectedPlotId: null,
        player: { ...state.player, health: 0 },
      });
      sfx('death');
    },
  };
});

export function computeCurrentNearby(): Nearby | null {
  const state = useGame.getState();
  return computeNearby({
    x: state.player.x,
    z: state.player.z,
    plots: state.plots,
    questStage: state.player.questStage,
    workshopChoice: state.player.questFlags.workshop,
  });
}

export function npcPosition(id: string): { x: number; z: number } | null {
  const npc = NPCS.find((item) => item.id === id);
  return npc ? { x: npc.x, z: npc.z } : null;
}

export { WORKSHOP_POSITION };
