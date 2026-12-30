import type {
  BusinessState,
  BusinessType,
  PlotState,
  PlayerState,
} from '../src/data/types';

export function makeTestPlayer(overrides: Partial<PlayerState> = {}): PlayerState {
  return {
    id: 'player',
    name: 'Тестер',
    character: 'male',
    cash: 1500,
    ap: 2,
    health: 100,
    hunger: 100,
    energy: 100,
    x: 0,
    z: -84,
    yaw: Math.PI,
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
    tutorialStep: 7,
    rewardedAdCycle: null,
    invites: { cycle: -1, npcIds: [] },
    ...overrides,
  };
}

export function makeBusiness(
  type: BusinessType = 'cafe',
  overrides: Partial<BusinessState> = {},
): BusinessState {
  return {
    type,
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
    promoter: null,
    invitedVisits: 0,
    invitedNames: [],
    lastClients: null,
    ...overrides,
  };
}

export function makeOwnedPlot(
  id: string,
  business: BusinessState | null = null,
): PlotState {
  return {
    id,
    ownerId: 'player',
    business,
    listedPrice: null,
  };
}

export function makeFreePlot(id: string): PlotState {
  return {
    id,
    ownerId: null,
    business: null,
    listedPrice: null,
  };
}
