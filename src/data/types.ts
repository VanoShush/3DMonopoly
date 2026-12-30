export type Character = 'male' | 'female';
export type BusinessType = 'cafe' | 'hotel' | 'shop' | 'bakery' | 'bar';
export type PlotSize = 'S' | 'M' | 'L';
export type Zone = 'core' | 'expansion' | 'frontier' | 'forest';
export type District = 'center' | 'river' | 'hill' | 'meadow';
export type PriceLevel = 'low' | 'normal' | 'high';
export type DeathMode = 'soft' | 'hard';
export type Screen = 'menu' | 'game' | 'death';
export type Overlay =
  | null
  | 'pause'
  | 'map'
  | 'journal'
  | 'leaders'
  | 'settings'
  | 'controls'
  | 'plot'
  | 'cafe'
  | 'hotel'
  | 'workshop'
  | 'clinic'
  | 'dialogue'
  | 'summary'
  | 'finale';
export type FoodSource = 'npc' | 'player';
export type SleepSource = 'npc' | 'player';

export type CutsceneKind = 'eat' | 'sleep';
export type CutscenePlace =
  | 'npc-cafe'
  | 'own-cafe'
  | 'workshop'
  | 'npc-hotel'
  | 'own-hotel';
export type CutsceneVariant = 'snack' | 'meal' | 'tea' | 'bed' | 'bunk';

export interface CutsceneState {
  id: number;
  kind: CutsceneKind;
  place: CutscenePlace;
  variant: CutsceneVariant;
  plotId?: string;
  /** Энергия, с которой завершится месяц после сна; null для еды. */
  sleepEnergy: number | null;
}

export type QualityLevel = 'low' | 'medium' | 'high';

export interface Settings {
  sensitivity: number;
  volume: number;
  musicVolume: number;
  quality: QualityLevel;
  tutorialEnabled: boolean;
  cutscenes: boolean;
}

export interface DialogueChoice {
  id: string;
  label: string;
  hint?: string;
  disabled?: boolean;
}

export interface DialogueState {
  speaker: string;
  lines: string[];
  lineIndex: number;
  choices?: DialogueChoice[];
}
export interface AmbientSpeechState {
  npcId: string;
  speaker: string;
  text: string;
  lineIndex: number;
}
export type NearbyKind =
  | 'none'
  | 'plot'
  | 'nikita'
  | 'marina'
  | 'workshop'
  | 'npc_cafe'
  | 'npc_hotel'
  | 'clinic'
  | 'ambientNpc'
  | 'landmark';

export interface BusinessSynergy {
  target: BusinessType;
  rate: number;
  label: string;
}

export interface BusinessDef {
  type: BusinessType;
  name: string;
  size: PlotSize;
  buildCost: number;
  baseRevenue: number;
  supplyRate: number;
  salary: number;
  points: number;
  color: number;
  accent: number;
  synergy?: BusinessSynergy;
}

export interface BusinessState {
  type: BusinessType;
  level: 1 | 2 | 3;
  condition: number;
  employee: boolean;
  priceLevel: PriceLevel;
  open: boolean;
  constructionEndsCycle: number | null;
  revenueLastCycle: number;
  expensesLastCycle: number;
  pendingRevenue: number;
  priceChangedCycle: number | null;
  shiftBonus: boolean;
}

export interface PlotDef {
  id: string;
  index: number;
  x: number;
  z: number;
  size: PlotSize;
  zone: Zone;
  district: District;
  price: number;
  width: number;
  depth: number;
  rotation: number;
}

export interface PlotState {
  id: string;
  ownerId: string | null;
  business: BusinessState | null;
  listedPrice: number | null;
}

export interface WorkshopSleepState {
  year: number;
  count: number;
}

export interface PlayerState {
  id: string;
  name: string;
  character: Character;
  cash: number;
  ap: number;
  health: number;
  hunger: number;
  energy: number;
  x: number;
  z: number;
  yaw: number;
  questStage: number;
  questFlags: Record<string, string>;
  freeLicense: boolean;
  licenses: number;
  workshopSleep: WorkshopSleepState;
  questStageId: string;
  freeRoom: boolean;
  repairDiscount: boolean;
  workedCycle: number | null;
  deaths: number;
  tutorialStep: number;
  rewardedAdCycle: number | null;
}

export interface Nearby {
  kind: NearbyKind;
  plotId?: string;
  npcId?: string;
  landmarkId?: string;
  label: string;
}

export interface MonthLine {
  name: string;
  revenue: number;
  expenses: number;
  net: number;
}

export interface MonthSummary {
  cycle: number;
  lines: MonthLine[];
  allowance: number;
  totalRevenue: number;
  totalExpenses: number;
  net: number;
  capital: number;
  penaltyApplied: boolean;
  message: string;
}

export interface GameSnapshot {
  version: 1;
  cycle: number;
  time: number;
  player: PlayerState;
  plots: Record<string, PlotState>;
  deathMode: DeathMode;
  villageScore: number;
  durationYears: 2 | 5 | 10;
  maxCycles: number;
  settings: Omit<Settings, 'cutscenes'>;
  partyCompleted?: boolean;
  endless?: boolean;
  savedAt: number;
}
