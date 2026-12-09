export type FactionId =
  | 'terran'
  | 'sylvan'
  | 'devourer'
  | 'ironforge'
  | 'necropolis'
  | 'draconic';

export type Era = 1 | 2 | 3 | 4 | 5;

export type TerrainType = 'plains' | 'forest' | 'mountain' | 'water' | 'marsh' | 'city';

export type UnitSlot =
  | 'melee'
  | 'ranged'
  | 'cavalry'
  | 'siege'
  | 'unique'
  | 'settler'
  | 'builder';

export type TileImprovementType = 'farm' | 'mine' | 'mana_shrine';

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
  units: Record<Era, UnitBlueprint[]>;
}

export interface HexCoord {
  col: number;
  row: number;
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
  building: CityBuildingId | null;
  isCapital: boolean;
  originalOwner?: FactionId | null;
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

export type PromotionId = 'battle_hardened' | 'iron_guard' | 'pathfinder';

export interface HexTile {
  col: number;
  row: number;
  terrain: TerrainType;
  elevation: number;
  hasBridge?: boolean;
  owner?: FactionId | null;
  ownerCityId?: string | null;
  improvement?: TileImprovementType | null;
  hasRuin?: boolean;
  rogueCamp?: RogueCampData | null;
  seed: number;
}

export interface UnitInstance {
  id: string;
  factionId: FactionId;
  isRogue?: boolean;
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
  rooted?: boolean;
  abilityCooldown?: number;
  atkTrainingMult?: number;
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
  kills: number;
  citiesCaptured: number;
  citiesFounded: number;
  ascensionCityId: string | null;
  ascensionProgress: number;
  ascensionCompleted: boolean;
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
