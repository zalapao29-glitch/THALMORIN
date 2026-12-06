export type FactionId =
  | 'terran'
  | 'sylvan'
  | 'devourer'
  | 'ironforge'
  | 'necropolis'
  | 'draconic';

export type Era = 1 | 2 | 3 | 4 | 5;

export type TerrainType = 'plains' | 'forest' | 'mountain' | 'water' | 'marsh' | 'city';

export type UnitSlot = 'primary' | 'secondary';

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
  units: Record<Era, [UnitBlueprint, UnitBlueprint]>;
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
  scienceLevel: number;
  isCapital: boolean;
}

export interface HexTile {
  col: number;
  row: number;
  terrain: TerrainType;
  elevation: number;
  hasBridge?: boolean;
  seed: number;
}

export interface UnitInstance {
  id: string;
  factionId: FactionId;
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
  isMinion?: boolean;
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
  science: number;
  kills: number;
  citiesCaptured: number;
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

export type GamePhase = 'FACTION_SELECT' | 'PLAYING' | 'VICTORY' | 'DEFEAT';

export interface GameStats {
  turns: number;
  battlesWon: number;
  citiesCaptured: number;
  finalEra: Era;
}
