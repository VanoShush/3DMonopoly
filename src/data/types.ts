export type Character = 'male' | 'female';
export type BusinessType = 'cafe' | 'hotel' | 'shop' | 'bakery' | 'bar';
export type PlotSize = 'S' | 'M' | 'L';
export type Zone = 'core' | 'expansion' | 'frontier' | 'forest';
export type District = 'center' | 'river' | 'hill' | 'meadow';
export type PriceLevel = 'low' | 'normal' | 'high';
export type PromoterMode = 'salary' | 'share';
export type BoardId = 'square' | 'west' | 'river';
export type DistrictId = 'square' | 'west' | 'river';
export type TrafficTier = 'square' | 'street' | 'moderate' | 'quiet';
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
  | 'finale'
  | 'invite'
  | 'board';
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
  npcId?: string;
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
  | 'landmark'
  | 'board'
  | 'promoterChief';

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
  avgCheck: number;
  upkeep: number;
  supplyRate: number;
  salary: number;
  points: number;
  color: number;
  accent: number;
  synergy?: BusinessSynergy;
}

export interface PlotTraffic {
  tier: TrafficTier;
  passBys: number;
  expected: number;
  district: DistrictId | null;
}

export interface ClientsBreakdown {
  passBys: number;
  base: number;
  invited: number;
  promoter: number;
  raw: number;
  adBoost: number;
  villageBonus: number;
  priceTraffic: number;
  wanted: number;
  extra: number;
  capacity: number;
  served: number;
  lost: number;
  servedBase: number;
  servedInvited: number;
  servedPromoter: number;
  servedExtra: number;
}

export interface BoardAd {
  plotId: string;
  type: BusinessType;
  name: string;
  bonus: number;
}

export interface BoardSlot {
  current: BoardAd | null;
  next: BoardAd | null;
}

export type BoardsState = Record<BoardId, BoardSlot>;

export interface InviteCycleState {
  cycle: number;
  npcIds: string[];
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
  promoter: PromoterMode | null;
  invitedVisits: number;
  invitedNames: string[];
  lastClients: ClientsBreakdown | null;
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
  invites: InviteCycleState;
}

export interface Nearby {
  kind: NearbyKind;
  plotId?: string;
  npcId?: string;
  landmarkId?: string;
  boardId?: BoardId;
  label: string;
}

export interface MonthLine {
  name: string;
  revenue: number;
  expenses: number;
  net: number;
  note?: string;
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
  boards?: BoardsState;
  savedAt: number;
}
