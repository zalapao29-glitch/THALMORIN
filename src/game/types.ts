export type FactionId =
  | 'terran'
  | 'sylvan'
  | 'devourer'
  | 'ironforge'
  | 'necropolis'
  | 'draconic';

export type Era = 1 | 2 | 3 | 4 | 5;

export type DifficultyTier = 'squire' | 'knight' | 'warlord' | 'emperor';

export type WonderId =
  | 'sunstone_monolith'
  | 'grand_colosseum'
  | 'golden_bazaar'
  | 'aether_spire'
  | 'crown_of_thalmorin';

export type TerrainType = 'plains' | 'forest' | 'mountain' | 'water' | 'marsh' | 'city';

export type UnitSlot =
  | 'melee'
  | 'ranged'
  | 'cavalry'
  | 'siege'
  | 'unique'
  | 'settler'
  | 'builder'
  | 'caravan'
  | 'trade_ship';

export type TileImprovementType = 'farm' | 'mine' | 'mana_shrine';

export type StrategicResourceId = 'iron' | 'mithril' | 'warhorses';
export type LuxuryResourceId = 'elven_wine' | 'gemstones' | 'silk';
export type ResourceId = StrategicResourceId | LuxuryResourceId;

export interface TileYields {
  food: number;
  production: number;
  gold: number;
  science: number;
}

export type CityFocus = 'balanced' | 'food' | 'production' | 'gold' | 'science';

export type TechRow = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export type CityBuildingId =
  | 'market'
  | 'library'
  | 'bank'
  | 'academy'
  | 'grand_foundry'
  | 'grand_citadel'
  | 'deep_runeforge'
  | 'spawning_hive'
  | 'moonwell_sanctuary'
  | 'soul_ossuary'
  | 'magma_altar';

export type AttackVisualType =
  | 'sword'
  | 'arrow'
  | 'bullet'
  | 'cannon'
  | 'arcane'
  | 'fire'
  | 'acid'
  | 'laser'
  | 'necrotic';

export type UnitProgressionTier = 1 | 2 | 3;

export type AiPersonalityArchetype =
  | 'diplomatic_trader'
  | 'arcane_researcher'
  | 'aggressive_expansionist'
  | 'wonder_builder'
  | 'arcane_opportunist'
  | 'aggressive_conqueror';

export interface AiPersonalityProfile {
  archetype: AiPersonalityArchetype;
  title: string;
  summary: string;
  aggression: number; // 0.5 - 1.5
  expansion: number; // 0.5 - 1.5
  scienceWeight: number; // 0.5 - 1.5
  wonderWeight: number; // 0.5 - 1.5
  tradeWeight: number; // 0.5 - 1.5
  warmongerSensitivity: number; // 0.3 - 1.4
}

export interface UnitBlueprint {
  slot: UnitSlot;
  name: string;
  roleLabel: string;
  isRanged: boolean;
  maxHp: number;
  attack: number;
  defense: number;
  range: number;
  move: number;
  cost: number;
  attackVisual: AttackVisualType;
  silhouette: string;
  unitTier?: UnitProgressionTier;
  flying?: boolean;
  flankBonus?: number;
  siegeBonus?: number;
  isUnique?: boolean;
  isCivilian?: boolean;
  maxCharges?: number;
  healAura?: number;
  rangedResist?: number;
  spawnsSwarm?: boolean;
  activeAbility?: 'spawn_broodling';
  abilityCooldown?: number;
  armorPierce?: number;
  rootsTarget?: boolean;
  ignoresTerrain?: boolean;
  aoeSplash?: number;
  tradeRange?: number;
  tradeYieldMult?: number;
  strategicResourceReq?: {
    resource: StrategicResourceId;
    amount: number;
  };
}

export interface FactionDef {
  id: FactionId;
  name: string;
  subtitle: string;
  color: string;
  colorSoft: string;
  colorGlow: string;
  traitTitle: string;
  traitDescription: string;
  personality: AiPersonalityProfile;
  units: Record<Era, UnitBlueprint[]>;
}

export interface HexCoord {
  col: number;
  row: number;
}

export interface ActiveWonderProject {
  wonderId: WonderId;
  turnsDone: number;
  turnsRequired: number;
  goldInvested: number;
}

export interface CompletedWonderRecord {
  wonderId: WonderId;
  owner: FactionId;
  cityId: string;
  cityName: string;
  col: number;
  row: number;
  completedTurn: number;
}

export interface CityData {
  id: string;
  name: string;
  col: number;
  row: number;
  owner: FactionId | null; // null = neutral
  hp: number;
  maxHp: number;
  goldLevel: number;
  defenseLevel: number;
  population: number;
  food: number;
  foodNeeded: number;
  borderProgress?: number;
  borderNeeded?: number;
  building: CityBuildingId | null;
  activeWonder?: ActiveWonderProject | null;
  isCapital: boolean;
  originalOwner?: FactionId | null;
  hasCourthouse?: boolean;
  cityFocus?: CityFocus;
  lockedCitizenKeys?: string[];
  workedTileKeys?: string[];
  purchasedTileKeys?: string[];
}

export type RuinRewardType =
  | 'lost_treasury'
  | 'forgotten_scrolls'
  | 'wandering_artisan'
  | 'vantage_map';

export interface RuinDiscoveryResult {
  rewardType: RuinRewardType;
  title: string;
  description: string;
  col: number;
  row: number;
  factionId: FactionId;
  spawnedUnit?: UnitInstance | null;
}

export interface RogueCampData {
  id: string;
  col: number;
  row: number;
  lastSpawnTurn: number;
}

export type PromotionId =
  | 'battle_hardened'
  | 'iron_guard'
  | 'pathfinder'
  | 'cover'
  | 'shock'
  | 'accuracy'
  | 'medic';

export interface HexTile {
  col: number;
  row: number;
  terrain: TerrainType;
  elevation: number;
  hasBridge?: boolean;
  hasRoad?: boolean;
  roadFactionId?: FactionId | null;
  owner?: FactionId | null;
  ownerCityId?: string | null;
  improvement?: TileImprovementType | null;
  wonderId?: WonderId | null;
  hasRuin?: boolean;
  rogueCamp?: RogueCampData | null;
  resource?: ResourceId | null;
  seed: number;
}

export interface UnitInstance {
  id: string;
  factionId: FactionId;
  isRogue?: boolean;
  isRebel?: boolean;
  isVoid?: boolean;
  voidTier?: 'fiend' | 'dreadlord';
  era?: Era;
  slot: UnitSlot;
  col: number;
  row: number;
  hp: number;
  maxHp: number;
  attack: number;
  defense: number;
  range: number;
  move: number;
  movesLeft: number;
  hasAttacked: boolean;
  kills: number;
  veterancy: number; // 0, 1, 2, 3
  xp?: number;
  promotions?: PromotionId[];
  pendingPromotionChoices?: [PromotionId, PromotionId] | null;
  isMinion?: boolean;
  isCivilian?: boolean;
  chargesLeft?: number;
  isFortified?: boolean;
  hasSkipped?: boolean;
  rooted?: boolean;
  abilityCooldown?: number;
  atkTrainingMult?: number;
  activeTradeRouteId?: string | null;
}

export interface TradeRoute {
  id: string;
  owner: FactionId;
  unitId: string;
  originCityId: string;
  destCityId: string;
  isNaval: boolean;
  isDomestic: boolean;
  path: HexCoord[];
  pathIndex: number;
  direction: 1 | -1;
  goldPerTurn: number;
  sciencePerTurn: number;
  tradeScienceYield?: number;
  targetSciencePerTurn?: number;
  techDiffCount?: number;
  senderAheadCount?: number;
  foodPerTurn: number;
  productionPerTurn: number;
  distance: number;
  diversityCount: number;
  establishedTurn: number;
}

export interface MoveAnim {
  unitId: string;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  elapsed: number;
  duration: number;
}

export type DoctrineId =
  | 'crimson_crusade'
  | 'arcane_ascendancy'
  | 'golden_mercantile'
  | 'iron_bastion';

export type DoctrineTier = 0 | 1 | 2 | 3;

export type IdeologyId = 'freedom' | 'order' | 'autocracy';

export interface FactionState {
  id: FactionId;
  isPlayer: boolean;
  isEliminated: boolean;
  era: Era;
  gold: number;
  science: number; // Banked overflow science
  activeTechId: string | null;
  activeTechProgress: number;
  researchedTechIds: string[];
  doctrine: DoctrineId | null;
  ideology?: IdeologyId | null;
  ideologyTenets?: string[];
  freeIdeologyTenets?: number;
  kills: number;
  citiesCaptured: number;
  citiesFounded: number;
  riftsDestroyed?: number;
  ascensionCityId: string | null;
  ascensionProgress: number;
  ascensionCompleted: boolean;
  goldenAgePoints?: number;
  goldenAgeTurns?: number;
  warmongerPenalty?: number;
  denouncedBy?: FactionId[];
  coalitionWith?: FactionId[];
}

export interface AbyssalRiftPortal {
  id: string;
  col: number;
  row: number;
  hp: number;
  maxHp: number;
  defense: number;
  lastSpawnTurn: number;
  totalSpawned: number;
}

export interface EndgameCrisisState {
  triggered: boolean;
  resolved: boolean;
  triggeredTurn: number | null;
  initialCount: number;
  portals: AbyssalRiftPortal[];
}

export type GlobalAnnouncementKind =
  | 'wonder_started'
  | 'wonder_completed'
  | 'wonder_refund'
  | 'crisis_erupted'
  | 'rift_sealed'
  | 'crisis_resolved'
  | 'denouncement'
  | 'coalition_formed'
  | 'rebel_uprising'
  | 'ideology_adopted';

export interface GlobalAnnouncement {
  id: string;
  kind: GlobalAnnouncementKind;
  title: string;
  subtitle: string;
  factionId?: FactionId;
  wonderId?: WonderId;
  col?: number;
  row?: number;
  turn: number;
}

export interface ProjectileAnim {
  id: string;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  progress: number; // 0..1
  duration: number; // ms
  color: string;
  visual: AttackVisualType;
}

export interface FloatingText {
  id: string;
  x: number;
  y: number;
  text: string;
  color: string;
  elapsed: number;
  duration: number;
}

export interface ImpactFlash {
  id: string;
  x: number;
  y: number;
  color: string;
  visual: AttackVisualType;
  elapsed: number;
  duration: number;
}

export type VisibilityState = 'unexplored' | 'explored' | 'visible';

export type DiplomaticStatus = 'peace' | 'war';

export interface DiplomacyRelation {
  status: DiplomaticStatus;
  discovered: boolean;
  warStartTurn: number | null;
  peaceSignedTurn: number | null;
  openBorders: boolean;
  trespassPenalty?: number;
}

export type VictoryType = 'domination' | 'science' | 'economic';

export interface VictoryOutcome {
  outcome: 'VICTORY' | 'DEFEAT';
  victoryType: VictoryType | 'eliminated';
  winnerFaction: FactionId | null;
  reason: string;
}

export type GamePhase = 'FACTION_SELECT' | 'PLAYING' | 'VICTORY' | 'DEFEAT';

export interface GameStats {
  turns: number;
  battlesWon: number;
  citiesFounded: number;
  citiesCaptured: number;
  techsUnlocked: number;
  finalScore: number;
  finalEra: Era;
}

export interface WorldState {
  turn: number;
  seedCode: string;
  difficulty?: DifficultyTier;
  playerFaction: FactionId;
  aiFactions: [FactionId, FactionId];
  grid: HexTile[][];
  cities: CityData[];
  units: UnitInstance[];
  tradeRoutes: TradeRoute[];
  wonders: CompletedWonderRecord[];
  adoptedIdeologies?: IdeologyId[];
  crisis: EndgameCrisisState;
  factions: Record<FactionId, FactionState>;
  visibility: Partial<Record<FactionId, VisibilityState[][]>>;
  diplomacy: Record<string, DiplomacyRelation>;
  victoryResult: VictoryOutcome | null;
  sandboxContinued: boolean;
}
