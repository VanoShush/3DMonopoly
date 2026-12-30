import type {
  BusinessDef,
  BusinessType,
  PlotSize,
  PriceLevel,
  TrafficTier,
} from './types';

export const GAME_VERSION = 1;
export const CYCLE_SECONDS = 8 * 60;
export const CYCLES_PER_YEAR = 12;
export const AP_PER_CYCLE = 2;
export const DURATION_OPTIONS: Array<{ years: 2 | 5 | 10; cycles: number; label: string }> = [
  { years: 2, cycles: 24, label: '2 года · 24 месяца' },
  { years: 5, cycles: 60, label: '5 лет · 60 месяцев' },
  { years: 10, cycles: 120, label: '10 лет · 120 месяцев' },
];
export const START_CASH = 1500;
export const MONTHLY_ALLOWANCE = 200;
export const START_HEALTH = 100;
export const START_HUNGER = 100;
export const START_ENERGY = 100;
export const MAX_ENERGY_BASE = 100;
export const CORE_TRAFFIC = 1.2;
export const LICENSE_BASE = 150;
export const REPAIR_RATE = 0.15;
export const CONDITION_DECAY = 2;
export const UPGRADE_2_RATE = 0.6;
export const UPGRADE_3_RATE = 1.0;
export const FINAL_CAPITAL_TARGET = 10000;

export const PLOT_SIZE_METERS = 20;

export const PLOT_PRICES: Record<PlotSize, number> = {
  S: 500,
  M: 750,
  L: 1100,
};

export const PLOT_SIZE_RANK: Record<PlotSize, number> = {
  S: 0,
  M: 1,
  L: 2,
};

export const BUSINESS_DEFS: Record<BusinessType, BusinessDef> = {
  cafe: {
    type: 'cafe',
    name: 'Кофейня',
    size: 'S',
    buildCost: 2000,
    baseRevenue: 600,
    avgCheck: 90,
    upkeep: 60,
    supplyRate: 0.25,
    salary: 150,
    points: 2,
    color: 0xc98b5e,
    accent: 0xf2d7a6,
  },
  hotel: {
    type: 'hotel',
    name: 'Отель',
    size: 'L',
    buildCost: 5000,
    baseRevenue: 1000,
    avgCheck: 150,
    upkeep: 120,
    supplyRate: 0.2,
    salary: 250,
    points: 5,
    color: 0x6f8fa8,
    accent: 0xd9e7f2,
  },
  shop: {
    type: 'shop',
    name: 'Магазин',
    size: 'M',
    buildCost: 2500,
    baseRevenue: 700,
    avgCheck: 105,
    upkeep: 70,
    supplyRate: 0.25,
    salary: 160,
    points: 3,
    color: 0x8a9a5b,
    accent: 0xe8edc9,
  },
  bakery: {
    type: 'bakery',
    name: 'Пекарня',
    size: 'S',
    buildCost: 2600,
    baseRevenue: 700,
    avgCheck: 105,
    upkeep: 60,
    supplyRate: 0.27,
    salary: 160,
    points: 3,
    color: 0xd9a05b,
    accent: 0xffe1a8,
    synergy: {
      target: 'cafe',
      rate: 0.1,
      label: '+10% выручки кофейням',
    },
  },
  bar: {
    type: 'bar',
    name: 'Бар',
    size: 'M',
    buildCost: 3400,
    baseRevenue: 850,
    avgCheck: 125,
    upkeep: 90,
    supplyRate: 0.3,
    salary: 200,
    points: 4,
    color: 0x355b63,
    accent: 0x8fd3c7,
    synergy: {
      target: 'hotel',
      rate: 0.1,
      label: '+10% выручки отелям',
    },
  },
};

export const BUSINESS_LIST = Object.values(BUSINESS_DEFS);

export const PRICE_MULTIPLIERS: Record<PriceLevel, { price: number; traffic: number; label: string }> = {
  low: { price: 0.75, traffic: 1.25, label: 'Низкая' },
  normal: { price: 1, traffic: 1, label: 'Обычная' },
  high: { price: 1.35, traffic: 0.8, label: 'Высокая' },
};

export const NEED_RATES = {
  hungerWalkPerSec: 1 / 5,
  hungerRunPerSec: 1 / 3.5,
  energyWalkPerSec: 1 / 6,
  energyRunPerSec: 1 / 2.5,
  healthPerEmptyNeedPerMin: 5,
  lowNeedThreshold: 20,
  lowNeedSpeedPenalty: 0.15,
  lowEnergySpeedPenalty: 0.2,
  lowNeedIncomePenalty: 0.1,
  fatiguePenaltyEnergy: 30,
};

export const FOOD = {
  npcSnack: { label: 'Перекус', price: 25, hunger: 50 },
  npcMeal: { label: 'Обед', price: 40, hunger: 100 },
  playerSnack: { label: 'Перекус', priceFactor: 0.5, hunger: 50 },
  playerMeal: { label: 'Обед', hunger: 100 },
  workshopSnack: { label: 'Чай с бутербродом', price: 10, hunger: 30 },
};

export const SLEEP = {
  workshop: { label: 'Мастерская', price: 0, energy: 60 },
  npcHotel: { label: 'NPC-отель', price: 60, energy: 100 },
  playerHotel: { label: 'Отель игрока', price: 60, energy: 100 },
};

export const WORKSHOP_SLEEPS_PER_YEAR = 2;

export const PASS_BY_CHANCE = 0.25;
export const PASS_BY_COUNTS: Record<TrafficTier, number> = {
  square: 10,
  street: 7,
  moderate: 5,
  quiet: 3,
};
export const LIVELY_RADIUS = 35;
export const MODERATE_RADIUS = 65;
export const INVITE_LIMIT_PER_CYCLE = 5;
export const INVITE_CHANCE = 0.45;
export const PROMOTER_PITCHES = 6;
export const PROMOTER_CHANCE = 0.75;
export const PROMOTER_SALARY = 150;
export const PROMOTER_SHARE_RATE = 0.12;
export const CAPACITY_BY_LEVEL: Record<1 | 2 | 3, number> = { 1: 8, 2: 12, 3: 16 };
export const NO_EMPLOYEE_CAPACITY_FACTOR = 0.5;
export const MAX_VISIBLE_PROMOTERS = 6;

export const CLINIC_PRICE = 50;
export const CLINIC_HEAL = 50;
export const NPC_SNACK_PRICE = 25;
export const NPC_SNACK_HUNGER = 50;
export const NPC_MEAL_PRICE = 40;
export const NPC_MEAL_HUNGER = 100;
export const WORKSHOP_SNACK_PRICE = 10;
export const WORKSHOP_SNACK_HUNGER = 30;
export const NPC_HOTEL_PRICE = 60;
export const DEFAULT_SAVE_SLOT = 'main';

export const BUSINESS_SIZE_RANK: Record<PlotSize, number> = {
  S: 0,
  M: 1,
  L: 2,
};

export const VILLAGE_BONUS_MIN = 0.9;
export const VILLAGE_BONUS_MAX = 1.2;
export const VILLAGE_SCORE_DIVISOR = 1000;

export const VILLAGE_SCORE_POINTS: Record<BusinessType, number> = {
  cafe: 2,
  hotel: 5,
  shop: 3,
  bakery: 3,
  bar: 4,
};

export const CAPITAL_BUSINESS_CONDITION_BASE = 0.6;
export const CAPITAL_BUSINESS_CONDITION_SCALE = 0.4;

export const QUEST_REWARDS = {
  letter: 1000,
  firstDeal: 700,
  workshopRestoreCost: 300,
  workshopSell: 800,
  specialty: 1200,
  bridge: 350,
  fisherman: 400,
  shepherd: 400,
  mill: 400,
  lookout: 450,
  handyman: 350,
  secondBusiness: 1500,
  tycoon: 2500,
};
export const WORKSHOP_RESTORE_COST = QUEST_REWARDS.workshopRestoreCost;
export const WORKSHOP_SELL_REWARD = QUEST_REWARDS.workshopSell;

export const NO_EMPLOYEE_REVENUE_FACTOR = 0.5;
export const SALES_TAX_RATE = 0.05;
export const PROPERTY_TAX_RATE = 0.01;
