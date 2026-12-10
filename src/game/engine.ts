import { getDifficultyConfig } from '../data/difficulty';
import {
  canFactionUnlockIdeology,
  computeDoctrineBonuses,
  computeIdeologyBonuses,
  getDoctrineAlignment,
  getDoctrineTierForEra,
  getIdeologyAlignment,
  IDEOLOGIES,
  IDEOLOGY_TENET_GOLD_COST,
} from '../data/doctrines';
import {
  CITY_BUILDINGS,
  CityBuildingDef,
  getResolvedTechNode,
  getTechRushGoldCost,
  getUnitProgressionTier,
  TECH_NODE_MAP,
  TECH_TREE_NODES,
  UnitProgressionTierDef,
} from '../data/techTreeData';
import { WONDER_BY_ID, WORLD_WONDERS, WonderDef } from '../data/wonders';
import {
  CIVILIAN_BLUEPRINTS,
  computeTechBonuses,
  FACTION_LIST,
  FACTIONS,
  getEffectiveBlueprint,
} from './factions';
import {
  areFactionsAtWar,
  areUnitsHostile,
  getDiplomacyKey,
  getNeighbors,
  getUnitMoveCost,
  GRID_COLS,
  GRID_ROWS,
  hexDistance,
  hexKey,
  isCityCoastal,
  isCivilianUnit,
  isTraderUnit,
} from './hexMath';
import {
  calculateCombatPreview,
  CombatModifierTag,
  CombatOutcome,
  CombatPreview,
  computeFactionWonderBonuses,
  FactionWonderBonuses,
  FLANKING_BONUS_PCT,
  getUnitBlueprintForUnit,
  isAdjacentToTerrain,
  PlunderOutcome,
  plunderTraderOnHex,
  registerCombatWorldHooks,
  resolveUnitAttack,
  RIFT_DESTROY_GOLD,
  RIFT_DESTROY_SCIENCE,
  RIFT_DESTROY_SCORE,
} from './combatSystem';
import {
  BUILDING_HAPPINESS_BONUS,
  buyTileForCity,
  COURTHOUSE_GOLD_COST,
  FactionHappinessSummary,
  FactionResourceSummary,
  getBuyableTilesForCity,
  getFactionHappinessSummary,
  getFactionHappinessSummaryFromParts,
  getFactionResourceSummary,
  getFactionResourceSummaryFromParts,
  getTileYields,
  getUnitStrategicRequirement,
  GOLDEN_AGE_DURATION_TURNS,
  GOLDEN_AGE_TARGET_POINTS,
  isCityOccupiedUnpacified,
  resetCityCitizenLocks,
  resolveCityWorkedTiles,
  resolveCityWorkedTilesFromGrid,
  RESOURCE_DEFS,
  setCityFocus,
  toggleCityCitizenLock,
  UnhappinessTier,
} from './citySystem';
import { CAPITAL_NAMES, generateBattleMap } from './mapGen';
import {
  AbyssalRiftPortal,
  CityBuildingId,
  CityData,
  CityFocus,
  CompletedWonderRecord,
  DifficultyTier,
  DiplomacyRelation,
  DoctrineId,
  DoctrineTier,
  EndgameCrisisState,
  Era,
  FactionId,
  FactionState,
  GlobalAnnouncement,
  HexCoord,
  HexTile,
  IdeologyId,
  PromotionId,
  RuinDiscoveryResult,
  RuinRewardType,
  StrategicResourceId,
  TileImprovementType,
  TradeRoute,
  UnitBlueprint,
  UnitInstance,
  UnitSlot,
  VictoryOutcome,
  VisibilityState,
  WonderId,
  WorldState,
} from './types';

export type {
  CombatModifierTag,
  CombatOutcome,
  CombatPreview,
  FactionHappinessSummary,
  FactionResourceSummary,
  FactionWonderBonuses,
  PlunderOutcome,
  UnhappinessTier,
  WorldState,
};
export {
  BUILDING_HAPPINESS_BONUS,
  buyTileForCity,
  calculateCombatPreview,
  computeFactionWonderBonuses,
  COURTHOUSE_GOLD_COST,
  FLANKING_BONUS_PCT,
  getBuyableTilesForCity,
  getFactionHappinessSummary,
  getFactionResourceSummary,
  getTileYields,
  getUnitBlueprintForUnit,
  getUnitStrategicRequirement,
  GOLDEN_AGE_DURATION_TURNS,
  GOLDEN_AGE_TARGET_POINTS,
  isAdjacentToTerrain,
  isCityOccupiedUnpacified,
  plunderTraderOnHex,
  resetCityCitizenLocks,
  resolveCityWorkedTiles,
  resolveCityWorkedTilesFromGrid,
  resolveUnitAttack,
  RESOURCE_DEFS,
  RIFT_DESTROY_GOLD,
  RIFT_DESTROY_SCIENCE,
  RIFT_DESTROY_SCORE,
  setCityFocus,
  toggleCityCitizenLock,
};

let uidCounter = 1;
export function nextId(prefix: string): string {
  uidCounter += 1;
  return `${prefix}_${uidCounter}`;
}

export function createEmptyCrisisState(): EndgameCrisisState {
  return {
    triggered: false,
    resolved: false,
    triggeredTurn: null,
    initialCount: 0,
    portals: [],
  };
}

export function syncIdCounterFromWorld(world: WorldState) {
  let maxNum = uidCounter;
  const scan = (id: string) => {
    const match = /(\d+)$/.exec(id);
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  };
  for (const c of world.cities) {
    scan(c.id);
    if (!c.cityFocus) c.cityFocus = 'balanced';
    if (!Array.isArray(c.lockedCitizenKeys)) c.lockedCitizenKeys = [];
    if (!Array.isArray(c.purchasedTileKeys)) c.purchasedTileKeys = [];
    if (c.hasCourthouse === undefined) c.hasCourthouse = false;
  }
  for (const u of world.units) scan(u.id);
  if (!Array.isArray(world.tradeRoutes)) {
    world.tradeRoutes = [];
  }
  if (!Array.isArray(world.wonders)) {
    world.wonders = [];
  }
  if (!Array.isArray(world.adoptedIdeologies)) {
    world.adoptedIdeologies = [];
  }
  if (!world.crisis) {
    world.crisis = createEmptyCrisisState();
  }
  if (!world.difficulty) {
    world.difficulty = 'knight';
  }
  for (const tr of world.tradeRoutes) {
    scan(tr.id);
    if (tr.tradeScienceYield === undefined) tr.tradeScienceYield = 0;
    if (tr.targetSciencePerTurn === undefined) tr.targetSciencePerTurn = 0;
    if (tr.techDiffCount === undefined) tr.techDiffCount = 0;
    if (tr.senderAheadCount === undefined) tr.senderAheadCount = 0;
  }
  for (const p of world.crisis.portals ?? []) scan(p.id);
  for (const fid of Object.keys(world.factions) as FactionId[]) {
    const fs = world.factions[fid];
    if (fs) {
      if (fs.doctrine === undefined) fs.doctrine = null;
      if (fs.ideology === undefined) fs.ideology = null;
      if (!Array.isArray(fs.ideologyTenets)) fs.ideologyTenets = [];
      if (fs.freeIdeologyTenets === undefined) fs.freeIdeologyTenets = 0;
      if (fs.riftsDestroyed === undefined) fs.riftsDestroyed = 0;
      if (fs.goldenAgePoints === undefined) fs.goldenAgePoints = 0;
      if (fs.goldenAgeTurns === undefined) fs.goldenAgeTurns = 0;
      if (fs.warmongerPenalty === undefined) fs.warmongerPenalty = 0;
      if (!Array.isArray(fs.denouncedBy)) fs.denouncedBy = [];
      if (!Array.isArray(fs.coalitionWith)) fs.coalitionWith = [];
    }
  }
  uidCounter = maxNum + 10;
}

export const BRIDGE_BUILD_GOLD_COST = 20;
export const ASCENSION_GOLD_COST = 400;
export const ASCENSION_SCIENCE_COST = 250;
export const ECONOMIC_VICTORY_GOLD = 2500;
export const ECONOMIC_VICTORY_INCOME = 150;
export const CARAVAN_TRADE_RANGE = 6;
export const TRADE_SHIP_RANGE = 10;
export const CRISIS_TRIGGER_TURN = 80;
export const CRISIS_COMMON_THREAT_BONUS = 40;

export interface CityRecruitOption {
  blueprint: UnitBlueprint;
  sourceEra: Era;
  unlocked: boolean;
  requiredTechId?: string;
  requiredTechName?: string;
  strategicReq?: { resource: StrategicResourceId; amount: number };
  strategicAvailable?: number;
  hasStrategicResource?: boolean;
}

export function pickAiFactions(playerFaction: FactionId): [FactionId, FactionId] {
  const others = FACTION_LIST.filter((f) => f.id !== playerFaction).map((f) => f.id);
  for (let i = others.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [others[i], others[j]] = [others[j], others[i]];
  }
  return [others[0], others[1]];
}

export function getCityProductionBonus(
  city?: CityData | null,
  tradeRoutes?: TradeRoute[],
  fState?: FactionState | null,
  grid?: HexTile[][],
  happinessSummary?: FactionHappinessSummary | null
): number {
  let total = city ? 1 : 0;
  if (city && grid) {
    const worked = resolveCityWorkedTilesFromGrid(grid, city);
    total += worked.workedYields.production;
  }
  if (city && tradeRoutes && tradeRoutes.length > 0) {
    for (const r of tradeRoutes) {
      if (r.originCityId === city.id && r.owner === city.owner) {
        total += r.productionPerTurn;
      }
    }
  }
  if (fState?.doctrine) {
    total += computeDoctrineBonuses(fState.doctrine, fState.era).cityProductionBonus;
  }
  if (fState?.ideology) {
    total += computeIdeologyBonuses(fState.ideology, fState.ideologyTenets).cityProductionBonus;
  }
  if ((fState?.goldenAgeTurns ?? 0) > 0) {
    total = Math.round(total * 1.2);
  }
  if (happinessSummary && happinessSummary.productionPenaltyPct > 0) {
    total = Math.floor(total * (1 - happinessSummary.productionPenaltyPct / 100));
  }
  return total;
}

export function applyProductionDiscount(baseCost: number, production: number): number {
  if (production <= 0) return baseCost;
  const maxDiscount = Math.floor(baseCost * 0.45);
  const discount = Math.min(maxDiscount, production);
  return Math.max(10, baseCost - discount);
}

export function getCityBuildingOrCivilianCost(
  baseCost: number,
  city?: CityData | null,
  tradeRoutes?: TradeRoute[],
  fState?: FactionState | null,
  grid?: HexTile[][],
  happinessSummary?: FactionHappinessSummary | null
): number {
  let cost = baseCost;
  if (fState?.doctrine) {
    const discPct = computeDoctrineBonuses(fState.doctrine, fState.era).buildingCivilianDiscountPct;
    if (discPct > 0) {
      cost = Math.max(10, Math.round(cost * (1 - discPct / 100)));
    }
  }
  const prod = getCityProductionBonus(city, tradeRoutes, fState, grid, happinessSummary);
  return applyProductionDiscount(cost, prod);
}

export function getCityCourthouseCost(
  city?: CityData | null,
  tradeRoutes?: TradeRoute[],
  fState?: FactionState | null,
  grid?: HexTile[][],
  happinessSummary?: FactionHappinessSummary | null
): number {
  return getCityBuildingOrCivilianCost(
    COURTHOUSE_GOLD_COST,
    city,
    tradeRoutes,
    fState,
    grid,
    happinessSummary
  );
}

export function buildCityCourthouse(world: WorldState, city: CityData): boolean {
  if (!city.owner || !isCityOccupiedUnpacified(city, city.owner)) return false;
  const fState = world.factions[city.owner];
  if (!fState) return false;
  const hap = getFactionHappinessSummary(world, city.owner);
  const cost = getCityCourthouseCost(city, world.tradeRoutes, fState, world.grid, hap);
  if (fState.gold < cost) return false;
  fState.gold -= cost;
  city.hasCourthouse = true;
  return true;
}

export function getCityUnitCost(
  baseCost: number,
  city?: CityData | null,
  tradeRoutes?: TradeRoute[],
  fState?: FactionState | null,
  grid?: HexTile[][],
  happinessSummary?: FactionHappinessSummary | null
): number {
  let cost = baseCost;
  if (city?.building === 'spawning_hive') {
    cost = Math.max(10, Math.round(cost * 0.75));
  }
  if (fState?.doctrine) {
    const milDiscPct = computeDoctrineBonuses(fState.doctrine, fState.era).militaryCostDiscountPct;
    if (milDiscPct > 0) {
      cost = Math.max(10, Math.round(cost * (1 - milDiscPct / 100)));
    }
  }
  if (fState?.ideology) {
    const ideoDiscPct = computeIdeologyBonuses(
      fState.ideology,
      fState.ideologyTenets
    ).militaryDiscountPct;
    if (ideoDiscPct > 0) {
      cost = Math.max(10, Math.round(cost * (1 - ideoDiscPct / 100)));
    }
  }
  const prod = getCityProductionBonus(city, tradeRoutes, fState, grid, happinessSummary);
  return applyProductionDiscount(cost, prod);
}

export function createUnitFromBlueprint(
  factionId: FactionId,
  slot: UnitSlot,
  col: number,
  row: number,
  era: Era,
  isMinion = false,
  researchedTechIds?: string[],
  city?: CityData | null,
  doctrine?: DoctrineId | null,
  factionEra: Era = era,
  readyOnSpawn = false,
  ideology?: IdeologyId | null,
  ideologyTenets?: string[] | null
): UnitInstance {
  const ideoBonuses = computeIdeologyBonuses(ideology, ideologyTenets);
  if (isMinion) {
    const bonuses = researchedTechIds ? computeTechBonuses(factionId, researchedTechIds) : null;
    const docBonuses = computeDoctrineBonuses(doctrine, factionEra);
    const meleeMult = (1 + (bonuses?.meleeAtkPct ?? 0) / 100) * (1 + docBonuses.unitAtkPct / 100);
    const maxHp = 55 + (era - 1) * 14;
    return {
      id: nextId('unit'),
      factionId,
      era,
      slot: 'melee',
      col,
      row,
      hp: maxHp,
      maxHp,
      attack: Math.round((20 + (era - 1) * 6) * meleeMult),
      defense: 6 + (era - 1) * 3 + (bonuses?.meleeDefBonus ?? 0) + docBonuses.unitDefBonus,
      range: 1,
      move: 2 + (bonuses?.allGroundMoveBonus ?? 0) + docBonuses.unitMoveBonus,
      movesLeft: 0,
      hasAttacked: true,
      kills: 0,
      veterancy: 0,
      xp: 0,
      promotions: [],
      pendingPromotionChoices: null,
      isMinion: true,
      isFortified: false,
      hasSkipped: false,
      rooted: false,
    };
  }

  const bp = getEffectiveBlueprint(factionId, era, slot, researchedTechIds, doctrine, factionEra);
  const startVet =
    !bp.isCivilian && city?.building === 'grand_citadel' && factionId === 'terran' ? 1 : 0;
  const atkMult =
    !bp.isCivilian && city?.building === 'magma_altar' && factionId === 'draconic' ? 1.2 : 1.0;
  const cavMoveBonus = slot === 'cavalry' ? ideoBonuses.cavalryMoveBonus : 0;
  const unitMove = bp.move + cavMoveBonus;

  return {
    id: nextId('unit'),
    factionId,
    era,
    slot,
    col,
    row,
    hp: bp.maxHp,
    maxHp: bp.maxHp,
    attack: Math.round(bp.attack * atkMult),
    defense: bp.defense,
    range: bp.range,
    move: unitMove,
    movesLeft: readyOnSpawn ? unitMove : 0,
    hasAttacked: !readyOnSpawn,
    kills: 0,
    veterancy: startVet,
    xp: !bp.isCivilian ? ideoBonuses.unitStartingXp : 0,
    promotions: [],
    pendingPromotionChoices: null,
    isMinion: false,
    isCivilian: Boolean(bp.isCivilian),
    chargesLeft: bp.maxCharges,
    isFortified: false,
    hasSkipped: !readyOnSpawn,
    rooted: false,
    abilityCooldown: 0,
    atkTrainingMult: atkMult > 1 ? atkMult : undefined,
  };
}

export function createRogueBanditUnit(
  col: number,
  row: number,
  turn = 1,
  isRebel = false
): UnitInstance {
  const tier = turn >= 18 ? 3 : turn >= 9 ? 2 : 1;
  const maxHp = 52 + (tier - 1) * 16;
  return {
    id: nextId('rogue'),
    factionId: 'terran',
    isRogue: true,
    isRebel,
    era: (tier >= 3 ? 2 : 1) as Era,
    slot: 'melee',
    col,
    row,
    hp: maxHp,
    maxHp,
    attack: 18 + (tier - 1) * 5,
    defense: 6 + (tier - 1) * 3,
    range: 1,
    move: 2,
    movesLeft: 2,
    hasAttacked: false,
    kills: 0,
    veterancy: 0,
    xp: 0,
    promotions: [],
    pendingPromotionChoices: null,
    isMinion: false,
    isCivilian: false,
    isFortified: false,
    hasSkipped: false,
    rooted: false,
  };
}

export function createVoidDemonUnit(
  col: number,
  row: number,
  tier: 'fiend' | 'dreadlord' = 'fiend',
  turn = 80
): UnitInstance {
  const extraSteps = Math.max(0, Math.floor((turn - 75) / 10));
  const isDreadlord = tier === 'dreadlord';
  const maxHp = (isDreadlord ? 145 : 95) + extraSteps * (isDreadlord ? 12 : 8);
  return {
    id: nextId('void'),
    factionId: 'necropolis',
    isRogue: true,
    isVoid: true,
    voidTier: tier,
    era: (isDreadlord ? 5 : 4) as Era,
    slot: isDreadlord ? 'ranged' : 'melee',
    col,
    row,
    hp: maxHp,
    maxHp,
    attack: (isDreadlord ? 46 : 34) + extraSteps * 3,
    defense: (isDreadlord ? 16 : 11) + extraSteps,
    range: isDreadlord ? 2 : 1,
    move: isDreadlord ? 2 : 3,
    movesLeft: isDreadlord ? 2 : 3,
    hasAttacked: false,
    kills: 0,
    veterancy: 0,
    xp: 0,
    promotions: [],
    pendingPromotionChoices: null,
    isMinion: false,
    isCivilian: false,
    isFortified: false,
    hasSkipped: false,
    rooted: false,
  };
}

export function createInitialWorld(
  playerFaction: FactionId,
  seed: string | number = '#9X4B2-7',
  difficulty: DifficultyTier = 'knight'
): WorldState {
  const aiFactions = pickAiFactions(playerFaction);
  const { seedCode, grid, cities, startingSpawns } = generateBattleMap(
    playerFaction,
    aiFactions,
    seed
  );
  const diffCfg = getDifficultyConfig(difficulty);

  const factions = {} as Record<FactionId, FactionState>;
  for (const f of FACTION_LIST) {
    const active = f.id === playerFaction || aiFactions.includes(f.id);
    factions[f.id] = {
      id: f.id,
      isPlayer: f.id === playerFaction,
      isEliminated: !active,
      era: 1,
      gold: 130,
      science: 0,
      activeTechId: null,
      activeTechProgress: 0,
      researchedTechIds: [],
      doctrine: null,
      ideology: null,
      ideologyTenets: [],
      freeIdeologyTenets: 0,
      kills: 0,
      citiesCaptured: 0,
      citiesFounded: 0,
      riftsDestroyed: 0,
      ascensionCityId: null,
      ascensionProgress: 0,
      ascensionCompleted: false,
      goldenAgePoints: 0,
      goldenAgeTurns: 0,
      warmongerPenalty: 0,
      denouncedBy: [],
      coalitionWith: [],
    };
  }

  const units: UnitInstance[] = [];
  const findOpenSpawnNearCoord = (originCol: number, originRow: number): HexCoord | null => {
    for (const nb of getNeighbors(originCol, originRow)) {
      const t = grid[nb.row]?.[nb.col];
      if (!t) continue;
      const occupied = units.some((u) => u.col === nb.col && u.row === nb.row);
      if (!occupied && t.terrain !== 'mountain' && (t.terrain !== 'water' || t.hasBridge)) {
        return nb;
      }
    }
    for (let r = 0; r < grid.length; r++) {
      for (let c = 0; c < grid[r].length; c++) {
        if (hexDistance({ col: c, row: r }, { col: originCol, row: originRow }) !== 2) continue;
        const t = grid[r][c];
        const occupied = units.some((u) => u.col === c && u.row === r);
        const isCityTile = cities.some((ct) => ct.col === c && ct.row === r);
        if (!occupied && !isCityTile && t.terrain !== 'mountain' && (t.terrain !== 'water' || t.hasBridge)) {
          return { col: c, row: r };
        }
      }
    }
    return null;
  };

  const activeIds: FactionId[] = [playerFaction, aiFactions[0], aiFactions[1]];
  for (const fid of activeIds) {
    const spawn = startingSpawns.find((s) => s.owner === fid);
    if (!spawn) continue;

    // Nomadic Start: 1 Settler, 1 Melee, and 1 Ranged unit ready on Turn 1
    units.push(
      createUnitFromBlueprint(fid, 'settler', spawn.col, spawn.row, 1, false, [], null, null, 1, true)
    );

    const meleeSpot = findOpenSpawnNearCoord(spawn.col, spawn.row);
    if (meleeSpot) {
      units.push(
        createUnitFromBlueprint(fid, 'melee', meleeSpot.col, meleeSpot.row, 1, false, [], null, null, 1, true)
      );
    }

    const rangedSpot = findOpenSpawnNearCoord(spawn.col, spawn.row);
    if (rangedSpot) {
      units.push(
        createUnitFromBlueprint(fid, 'ranged', rangedSpot.col, rangedSpot.row, 1, false, [], null, null, 1, true)
      );
    }

    if (fid !== playerFaction) {
      for (let i = 0; i < diffCfg.extraAiBuilders; i++) {
        const spot = findOpenSpawnNearCoord(spawn.col, spawn.row);
        if (spot) {
          units.push(
            createUnitFromBlueprint(fid, 'builder', spot.col, spot.row, 1, false, [], null, null, 1, true)
          );
        }
      }
      for (let i = 0; i < diffCfg.extraAiSettlers; i++) {
        const spot = findOpenSpawnNearCoord(spawn.col, spawn.row);
        if (spot) {
          units.push(
            createUnitFromBlueprint(fid, 'settler', spot.col, spot.row, 1, false, [], null, null, 1, true)
          );
        }
      }
      for (const extraSlot of diffCfg.extraAiMilitary) {
        const spot = findOpenSpawnNearCoord(spawn.col, spawn.row);
        if (spot) {
          units.push(
            createUnitFromBlueprint(fid, extraSlot, spot.col, spot.row, 1, false, [], null, null, 1, true)
          );
        }
      }
    }
  }

  const visibility: Partial<Record<FactionId, VisibilityState[][]>> = {};
  const diplomacy: Record<string, DiplomacyRelation> = {};
  for (const fid of activeIds) {
    visibility[fid] = Array.from({ length: GRID_ROWS }, () =>
      Array.from({ length: GRID_COLS }, (): VisibilityState => 'unexplored')
    );
  }
  for (let i = 0; i < activeIds.length; i++) {
    for (let j = i + 1; j < activeIds.length; j++) {
      diplomacy[getDiplomacyKey(activeIds[i], activeIds[j])] = {
        status: 'peace',
        discovered: false,
        warStartTurn: null,
        peaceSignedTurn: null,
        openBorders: false,
      };
    }
  }

  const world: WorldState = {
    turn: 1,
    seedCode,
    difficulty,
    playerFaction,
    aiFactions,
    grid,
    cities,
    units,
    tradeRoutes: [],
    wonders: [],
    adoptedIdeologies: [],
    crisis: createEmptyCrisisState(),
    factions,
    visibility,
    diplomacy,
    victoryResult: null,
    sandboxContinued: false,
  };

  for (const fid of activeIds) {
    recomputeFactionVisibility(world, fid);
  }
  syncAllDiscoveries(world);

  // Spawn an initial Bandit guard at each Rogue Encampment
  for (let r = 0; r < grid.length; r++) {
    for (let c = 0; c < grid[r].length; c++) {
      if (grid[r][c].rogueCamp) {
        const occupied = units.some((u) => u.col === c && u.row === r);
        if (!occupied) {
          units.push(createRogueBanditUnit(c, r, 1));
        }
      }
    }
  }

  return world;
}

export function getFoodNeededForPop(pop: number): number {
  return 12 + Math.max(0, pop - 1) * 10;
}

export function transferCityTerritoryOwnership(
  world: WorldState,
  city: CityData,
  newOwner: FactionId
) {
  world.grid[city.row][city.col].owner = newOwner;
  world.grid[city.row][city.col].ownerCityId = city.id;
  for (let r = 0; r < world.grid.length; r++) {
    for (let c = 0; c < world.grid[r].length; c++) {
      const tile = world.grid[r][c];
      if (tile.ownerCityId === city.id) {
        tile.owner = newOwner;
      }
    }
  }
}

export function claimNextBorderHexForCity(
  world: WorldState,
  city: CityData
): { col: number; row: number } | null {
  if (!city.owner) return null;

  const ownedCoords: { col: number; row: number }[] = [{ col: city.col, row: city.row }];
  for (let r = 0; r < world.grid.length; r++) {
    for (let c = 0; c < world.grid[r].length; c++) {
      const t = world.grid[r][c];
      if (t.ownerCityId === city.id && t.owner === city.owner) {
        ownedCoords.push({ col: c, row: r });
      }
    }
  }

  const seen = new Set<string>();
  const candidates: HexTile[] = [];
  for (const oc of ownedCoords) {
    for (const nb of getNeighbors(oc.col, oc.row)) {
      const k = hexKey(nb.col, nb.row);
      if (seen.has(k)) continue;
      seen.add(k);
      const tile = world.grid[nb.row][nb.col];
      if (tile.owner || tile.terrain === 'water') continue;
      candidates.push(tile);
    }
  }

  if (candidates.length === 0) return null;

  candidates.sort((a, b) => {
    const da = hexDistance(a, city);
    const db = hexDistance(b, city);
    if (da !== db) return da - db;
    const mA = a.terrain === 'mountain' ? 1 : 0;
    const mB = b.terrain === 'mountain' ? 1 : 0;
    if (mA !== mB) return mA - mB;
    const impA = a.improvement ? 0 : 1;
    const impB = b.improvement ? 0 : 1;
    return impA - impB;
  });

  const chosen = candidates[0];
  chosen.owner = city.owner;
  chosen.ownerCityId = city.id;
  return { col: chosen.col, row: chosen.row };
}

export function getCityOutput(
  city: CityData,
  factionId: FactionId,
  grid?: HexTile[][],
  cities?: CityData[],
  tradeRoutes?: TradeRoute[],
  fState?: FactionState | null,
  wonders?: CompletedWonderRecord[],
  happinessSummary?: FactionHappinessSummary | null
): { gold: number; science: number; food: number; production: number } {
  const pop = city.population ?? 1;
  let gold = (city.isCapital ? 16 : 10) + (city.goldLevel - 1) * 12;
  let science = city.isCapital ? 10 : 6;
  let food = city.isCapital ? 2 : 1;
  let production = 1;
  let goldPctBonus = 0;

  if (grid) {
    const worked = resolveCityWorkedTilesFromGrid(grid, city);
    gold += worked.workedYields.gold;
    science += worked.workedYields.science;
    food += worked.workedYields.food;
    production += worked.workedYields.production;
  } else {
    gold += pop * 2;
    science += pop;
    food += 2;
    production += 2;
  }

  if (city.building) {
    const bDef = CITY_BUILDINGS[city.building];
    if (bDef) {
      gold += bDef.goldPerTurn;
      science += bDef.sciencePerTurn;
      goldPctBonus += bDef.goldPctBonus ?? 0;
      if (
        city.building === 'deep_runeforge' &&
        grid &&
        isAdjacentToTerrain(grid, city.col, city.row, 'mountain')
      ) {
        gold += 8;
      }
    }
  }

  if (fState?.doctrine) {
    const doc = computeDoctrineBonuses(fState.doctrine, fState.era);
    science += doc.cityScienceBonus;
    food += doc.cityFoodBonus;
    production += doc.cityProductionBonus;
  }

  const ideoBonuses = computeIdeologyBonuses(fState?.ideology, fState?.ideologyTenets);
  if (fState?.ideology) {
    production += ideoBonuses.cityProductionBonus;
    food += ideoBonuses.cityFoodBonus;
    science += ideoBonuses.culturalCityScience;
    if (city.building !== null && ideoBonuses.buildingCitySciencePct > 0) {
      science = Math.round(science * (1 + ideoBonuses.buildingCitySciencePct / 100));
    }
    if (pop >= 5 && ideoBonuses.tallCityYieldPct > 0) {
      gold = Math.round(gold * (1 + ideoBonuses.tallCityYieldPct / 100));
      science = Math.round(science * (1 + ideoBonuses.tallCityYieldPct / 100));
    }
  }

  const wBonuses = computeFactionWonderBonuses(wonders, factionId);
  food += wBonuses.foodAllCities;

  const factionMult = factionId === 'terran' ? 1.15 : 1;
  const buildingMult = 1 + goldPctBonus / 100;
  let finalGold = Math.round(gold * factionMult * buildingMult);

  if (tradeRoutes && tradeRoutes.length > 0) {
    for (const r of tradeRoutes) {
      if (r.owner === factionId && r.originCityId === city.id) {
        finalGold += r.goldPerTurn;
        science += r.sciencePerTurn;
        food += r.foodPerTurn;
        production += r.productionPerTurn;
      }
    }
  }

  const hap =
    happinessSummary ??
    (grid && cities
      ? getFactionHappinessSummaryFromParts(grid, cities, factionId, fState, wonders)
      : null);

  const isGoldenAge = hap ? hap.isGoldenAge : (fState?.goldenAgeTurns ?? 0) > 0;

  if (isGoldenAge) {
    finalGold = Math.round(finalGold * 1.2);
    production = Math.round(production * 1.2);
  }
  if (hap && hap.growthPenaltyPct > 0) {
    food = Math.max(0, Math.floor(food * (1 - hap.growthPenaltyPct / 100)));
  }
  if (hap && hap.productionPenaltyPct > 0) {
    production = Math.floor(production * (1 - hap.productionPenaltyPct / 100));
  }

  return {
    gold: finalGold,
    science,
    food,
    production,
  };
}

export function getFactionIncome(
  world: WorldState,
  factionId: FactionId
): { gold: number; science: number } {
  const fState = world.factions[factionId];
  const bonuses = computeTechBonuses(factionId, fState?.researchedTechIds ?? []);
  const docBonuses = computeDoctrineBonuses(fState?.doctrine, fState?.era ?? 1);
  const wBonuses = computeFactionWonderBonuses(world.wonders, factionId);
  let gold = bonuses.goldPerTurnBonus + wBonuses.flatGold;
  let science = bonuses.sciencePerTurnBonus + wBonuses.flatScience;

  const hap = getFactionHappinessSummary(world, factionId);
  for (const c of world.cities) {
    if (c.owner === factionId) {
      const out = getCityOutput(
        c,
        factionId,
        world.grid,
        world.cities,
        world.tradeRoutes,
        fState,
        world.wonders,
        hap
      );
      gold += out.gold;
      science += out.science;
    }
  }

  // Incoming International Trade Route Science Leak (+1 Science/t when sender is ahead in tech)
  for (const r of world.tradeRoutes ?? []) {
    if (r.owner === factionId) continue;
    const destCity = world.cities.find((c) => c.id === r.destCityId);
    if (destCity?.owner === factionId) {
      const leak = computeTradeScienceLeak(world, r.owner, factionId);
      science += leak.targetSciencePerTurn;
    }
  }

  const goldPctTotal = docBonuses.kingdomGoldPct + Math.round(wBonuses.goldIncomeMult * 100);
  const sciPctTotal = docBonuses.kingdomSciencePct + Math.round(wBonuses.scienceIncomeMult * 100);
  if (goldPctTotal > 0) {
    gold = Math.round(gold * (1 + goldPctTotal / 100));
  }
  if (sciPctTotal > 0) {
    science = Math.round(science * (1 + sciPctTotal / 100));
  }

  if (fState && !fState.isPlayer) {
    const diffCfg = getDifficultyConfig(world.difficulty);
    if (diffCfg.aiYieldMult !== 1) {
      gold = Math.max(1, Math.round(gold * diffCfg.aiYieldMult));
      science = Math.max(1, Math.round(science * diffCfg.aiYieldMult));
    }
  }

  return { gold, science };
}

export function getFactionGoldIncome(world: WorldState, factionId: FactionId): number {
  return getFactionIncome(world, factionId).gold;
}

export function getFactionScienceIncome(world: WorldState, factionId: FactionId): number {
  return getFactionIncome(world, factionId).science;
}

export function isTechAvailable(state: FactionState, techId: string): boolean {
  if (state.researchedTechIds.includes(techId)) return false;
  const node = TECH_NODE_MAP[techId];
  if (!node) return false;
  return node.requires.every((req) => state.researchedTechIds.includes(req));
}

export function getAvailableTechIds(state: FactionState): string[] {
  return TECH_TREE_NODES.filter((n) => isTechAvailable(state, n.id)).map((n) => n.id);
}

function syncFactionUnitsWithTechAndEra(
  world: WorldState,
  factionId: FactionId
) {
  const fState = world.factions[factionId];
  const docBonuses = computeDoctrineBonuses(fState.doctrine, fState.era);
  for (const u of world.units) {
    if (u.isRogue || u.factionId !== factionId || u.hp <= 0) continue;
    // Preserve unit's current equipment era so units upgrade intentionally with Gold
    const unitEra = u.era ?? fState.era;
    u.era = unitEra;

    if (isCivilianUnit(u)) {
      continue;
    }

    const promos = u.promotions ?? [];
    const hasBattleHardened = promos.includes('battle_hardened');
    const hasIronGuard = promos.includes('iron_guard');
    const hasCover = promos.includes('cover');
    const hasPathfinder = promos.includes('pathfinder');
    const promoMaxHpBonus = (hasIronGuard ? 15 : 0) + (hasCover ? 15 : 0);

    if (u.isMinion) {
      const minionEra = Math.max(unitEra, fState.era) as Era;
      u.era = minionEra;
      const bonuses = computeTechBonuses(factionId, fState.researchedTechIds);
      const meleeMult = (1 + bonuses.meleeAtkPct / 100) * (1 + docBonuses.unitAtkPct / 100);
      u.maxHp = 55 + (minionEra - 1) * 14 + promoMaxHpBonus;
      u.hp = Math.min(u.maxHp, u.hp);
      u.attack = Math.round((20 + (minionEra - 1) * 6) * meleeMult * (hasBattleHardened ? 1.2 : 1));
      u.defense = Math.round(
        (6 + (minionEra - 1) * 3 + bonuses.meleeDefBonus + docBonuses.unitDefBonus) *
          (hasIronGuard ? 1.25 : 1)
      );
      const prevMinionMove = u.move;
      const nextMinionMove =
        2 + bonuses.allGroundMoveBonus + docBonuses.unitMoveBonus + (hasPathfinder ? 1 : 0);
      u.move = nextMinionMove;
      if (nextMinionMove > prevMinionMove) {
        u.movesLeft += nextMinionMove - prevMinionMove;
        if (u.movesLeft >= 0.1) {
          u.hasSkipped = false;
        }
      }
      continue;
    }

    const bp = getEffectiveBlueprint(
      factionId,
      unitEra,
      u.slot,
      fState.researchedTechIds,
      fState.doctrine,
      fState.era
    );
    const prevMove = u.move;
    const newMaxHp = bp.maxHp + promoMaxHpBonus;
    u.maxHp = newMaxHp;
    u.hp = Math.min(newMaxHp, u.hp);
    u.attack = Math.round(bp.attack * (u.atkTrainingMult ?? 1) * (hasBattleHardened ? 1.2 : 1));
    u.defense = Math.round(bp.defense * (hasIronGuard ? 1.25 : 1));
    u.range = bp.range;
    const ideoCavMove =
      u.slot === 'cavalry'
        ? computeIdeologyBonuses(fState.ideology, fState.ideologyTenets).cavalryMoveBonus
        : 0;
    const newMove = bp.move + (hasPathfinder ? 1 : 0) + ideoCavMove;
    u.move = newMove;
    if (newMove > prevMove) {
      u.movesLeft += newMove - prevMove;
      if (u.movesLeft >= 0.1) {
        u.hasSkipped = false;
      }
    }
  }
}

export function selectFactionDoctrine(
  world: WorldState,
  factionId: FactionId,
  doctrineId: DoctrineId
): { ok: boolean; tier: DoctrineTier } {
  const fState = world.factions[factionId];
  if (!fState || fState.isEliminated || fState.era < 2 || fState.doctrine !== null) {
    return { ok: false, tier: fState ? getDoctrineTierForEra(fState.era) : 0 };
  }

  fState.doctrine = doctrineId;
  if (doctrineId === 'iron_bastion' && fState.era >= 4) {
    for (const c of world.cities) {
      if (c.owner === factionId) {
        c.maxHp += 50;
        c.hp = Math.min(c.maxHp, c.hp + 50);
      }
    }
  }
  syncFactionUnitsWithTechAndEra(world, factionId);
  return { ok: true, tier: getDoctrineTierForEra(fState.era) };
}

export function adoptFactionIdeology(
  world: WorldState,
  factionId: FactionId,
  ideologyId: IdeologyId
): {
  ok: boolean;
  isFirstAdopter: boolean;
  freeTenets: number;
  announcement?: GlobalAnnouncement;
  reason?: string;
} {
  const fState = world.factions[factionId];
  if (!fState || fState.isEliminated) {
    return { ok: false, isFirstAdopter: false, freeTenets: 0, reason: 'Invalid realm' };
  }
  if (fState.ideology) {
    return { ok: false, isFirstAdopter: false, freeTenets: 0, reason: 'Ideology already adopted' };
  }
  const check = canFactionUnlockIdeology(fState, world.cities);
  if (!check.unlocked) {
    return { ok: false, isFirstAdopter: false, freeTenets: 0, reason: check.reason };
  }

  if (!Array.isArray(world.adoptedIdeologies)) {
    world.adoptedIdeologies = [];
  }
  const alreadyAdoptedGlobally =
    world.adoptedIdeologies.includes(ideologyId) ||
    Object.values(world.factions).some((fs) => fs.ideology === ideologyId);
  const isFirstAdopter = !alreadyAdoptedGlobally;

  fState.ideology = ideologyId;
  if (!Array.isArray(fState.ideologyTenets)) fState.ideologyTenets = [];
  const freeTenets = 1 + (isFirstAdopter ? 1 : 0) + (fState.era >= 4 ? 1 : 0) + (fState.era >= 5 ? 1 : 0);
  fState.freeIdeologyTenets = Math.min(4, freeTenets);
  if (isFirstAdopter) {
    world.adoptedIdeologies.push(ideologyId);
  }
  syncFactionUnitsWithTechAndEra(world, factionId);

  const cap = world.cities.find((c) => c.owner === factionId);
  const ideoDef = IDEOLOGIES[ideologyId];
  const factionName = FACTIONS[factionId].name;
  return {
    ok: true,
    isFirstAdopter,
    freeTenets: fState.freeIdeologyTenets,
    announcement: {
      id: nextId('news'),
      kind: 'ideology_adopted',
      title: `${factionName} Embraced ${ideoDef.name}!`,
      subtitle: isFirstAdopter
        ? `First Adopter in Thalmorin — gained +1 Bonus Free Tenet (${ideoDef.subtitle}).`
        : `Adopted the ${ideoDef.subtitle} ideology.`,
      factionId,
      col: cap?.col,
      row: cap?.row,
      turn: world.turn,
    },
  };
}

export function unlockIdeologyTenet(
  world: WorldState,
  factionId: FactionId,
  tenetId: string,
  allowGoldPurchase = true
): { ok: boolean; spentFreePick: boolean; goldSpent: number; reason?: string } {
  const fState = world.factions[factionId];
  if (!fState || !fState.ideology || fState.isEliminated) {
    return { ok: false, spentFreePick: false, goldSpent: 0, reason: 'No Ideology adopted' };
  }
  const ideoDef = IDEOLOGIES[fState.ideology];
  const validTenet = ideoDef.tenets.some((t) => t.id === tenetId);
  if (!validTenet) {
    return { ok: false, spentFreePick: false, goldSpent: 0, reason: 'Invalid Tenet' };
  }
  if (!Array.isArray(fState.ideologyTenets)) fState.ideologyTenets = [];
  if (fState.ideologyTenets.includes(tenetId)) {
    return { ok: false, spentFreePick: false, goldSpent: 0, reason: 'Tenet already active' };
  }

  let spentFreePick = false;
  let goldSpent = 0;
  if ((fState.freeIdeologyTenets ?? 0) > 0) {
    fState.freeIdeologyTenets = Math.max(0, (fState.freeIdeologyTenets ?? 0) - 1);
    spentFreePick = true;
  } else if (allowGoldPurchase) {
    if (fState.gold < IDEOLOGY_TENET_GOLD_COST) {
      return {
        ok: false,
        spentFreePick: false,
        goldSpent: 0,
        reason: `Requires ${IDEOLOGY_TENET_GOLD_COST} Gold`,
      };
    }
    fState.gold -= IDEOLOGY_TENET_GOLD_COST;
    goldSpent = IDEOLOGY_TENET_GOLD_COST;
  } else {
    return { ok: false, spentFreePick: false, goldSpent: 0, reason: 'No free Tenet picks remaining' };
  }

  fState.ideologyTenets.push(tenetId);

  if (tenetId === 'freedom_avant_garde') {
    for (const c of world.cities) {
      if (c.owner === factionId && c.activeWonder) {
        c.activeWonder.turnsRequired = Math.max(
          c.activeWonder.turnsDone + 1,
          Math.round(c.activeWonder.turnsRequired * 0.75)
        );
      }
    }
  }
  syncFactionUnitsWithTechAndEra(world, factionId);
  return { ok: true, spentFreePick, goldSpent };
}

export function completeTechResearch(
  world: WorldState,
  factionId: FactionId,
  techId: string,
  clearActiveIfMatch = true
): { eraAdvancedTo: Era | null; techName: string } {
  const fState = world.factions[factionId];
  const node = getResolvedTechNode(techId, factionId);
  if (!fState || !node) {
    return { eraAdvancedTo: null, techName: '' };
  }

  if (!fState.researchedTechIds.includes(techId)) {
    fState.researchedTechIds.push(techId);
  }

  if (clearActiveIfMatch && fState.activeTechId === techId) {
    fState.activeTechId = null;
    fState.activeTechProgress = 0;
  }

  if (node.effect.cityMaxHpBonus) {
    const bonus = node.effect.cityMaxHpBonus;
    for (const c of world.cities) {
      if (c.owner === factionId) {
        c.maxHp += bonus;
        c.hp = Math.min(c.maxHp, c.hp + bonus);
      }
    }
  }

  const prevEra = fState.era;
  let eraAdvancedTo: Era | null = null;
  if (node.era > fState.era) {
    fState.era = node.era;
    eraAdvancedTo = node.era;
    if (fState.ideology && node.era >= 4) {
      const gainedSlots = (node.era >= 5 && prevEra < 4 ? 2 : 1);
      const remaining = Math.max(0, 4 - (fState.ideologyTenets?.length ?? 0) - (fState.freeIdeologyTenets ?? 0));
      fState.freeIdeologyTenets = (fState.freeIdeologyTenets ?? 0) + Math.min(remaining, gainedSlots);
    }
  }

  if (fState.doctrine === 'iron_bastion' && prevEra < 4 && fState.era >= 4) {
    for (const c of world.cities) {
      if (c.owner === factionId) {
        c.maxHp += 50;
        c.hp = Math.min(c.maxHp, c.hp + 50);
      }
    }
  }

  syncFactionUnitsWithTechAndEra(world, factionId);

  return { eraAdvancedTo, techName: node.name };
}

export function setActiveTech(
  world: WorldState,
  factionId: FactionId,
  techId: string
): {
  started: boolean;
  completedImmediately: boolean;
  eraAdvancedTo: Era | null;
  techName: string;
} {
  const fState = world.factions[factionId];
  if (!fState || !isTechAvailable(fState, techId)) {
    return { started: false, completedImmediately: false, eraAdvancedTo: null, techName: '' };
  }
  const node = getResolvedTechNode(techId, factionId);
  if (!node) {
    return { started: false, completedImmediately: false, eraAdvancedTo: null, techName: '' };
  }

  if (fState.activeTechId === techId) {
    return { started: true, completedImmediately: false, eraAdvancedTo: null, techName: node.name };
  }

  // Pour any banked overflow science into the newly selected active tech
  const carried = fState.activeTechId !== null ? fState.activeTechProgress : 0;
  const combined = carried + fState.science;
  fState.science = 0;
  fState.activeTechId = techId;
  fState.activeTechProgress = combined;

  if (fState.activeTechProgress >= node.scienceCost) {
    const overflow = fState.activeTechProgress - node.scienceCost;
    const res = completeTechResearch(world, factionId, techId, true);
    fState.science += overflow;
    return {
      started: true,
      completedImmediately: true,
      eraAdvancedTo: res.eraAdvancedTo,
      techName: res.techName,
    };
  }

  return { started: true, completedImmediately: false, eraAdvancedTo: null, techName: node.name };
}

export function rushTechWithGold(
  world: WorldState,
  factionId: FactionId,
  techId: string
): { ok: boolean; eraAdvancedTo: Era | null; techName: string; goldSpent: number } {
  const fState = world.factions[factionId];
  if (!fState || !isTechAvailable(fState, techId)) {
    return { ok: false, eraAdvancedTo: null, techName: '', goldSpent: 0 };
  }
  const node = getResolvedTechNode(techId, factionId);
  if (!node) {
    return { ok: false, eraAdvancedTo: null, techName: '', goldSpent: 0 };
  }

  const currentProgress =
    fState.activeTechId === techId ? fState.activeTechProgress + fState.science : fState.science;
  const goldCost = getTechRushGoldCost(node, currentProgress);
  if (fState.gold < goldCost) {
    return { ok: false, eraAdvancedTo: null, techName: '', goldSpent: 0 };
  }

  fState.gold -= goldCost;
  if (fState.activeTechId === techId || fState.activeTechId === null) {
    fState.science = 0;
  }

  const res = completeTechResearch(world, factionId, techId, true);
  return {
    ok: true,
    eraAdvancedTo: res.eraAdvancedTo,
    techName: res.techName,
    goldSpent: goldCost,
  };
}

export function getUnlockedBuildings(state: FactionState): CityBuildingDef[] {
  const bonuses = computeTechBonuses(state.id, state.researchedTechIds);
  return bonuses.unlockedBuildings
    .map((id) => CITY_BUILDINGS[id])
    .filter((b): b is CityBuildingDef => Boolean(b));
}

export function constructCityBuilding(
  world: WorldState,
  city: CityData,
  buildingId: CityBuildingId
): boolean {
  if (!city.owner || city.building !== null) return false;
  const fState = world.factions[city.owner];
  if (!fState) return false;

  const bonuses = computeTechBonuses(city.owner, fState.researchedTechIds);
  if (!bonuses.unlockedBuildings.includes(buildingId)) return false;

  const bDef = CITY_BUILDINGS[buildingId];
  if (!bDef) return false;
  const cost = getCityBuildingOrCivilianCost(bDef.cost, city, world.tradeRoutes, fState, world.grid);
  if (fState.gold < cost) return false;

  fState.gold -= cost;
  city.building = buildingId;
  return true;
}

export function startAscensionMonument(
  world: WorldState,
  factionId: FactionId,
  city: CityData
): { ok: boolean; completedImmediately: boolean } {
  if (city.owner !== factionId) return { ok: false, completedImmediately: false };
  const fState = world.factions[factionId];
  if (!fState || fState.isEliminated || fState.ascensionCompleted || fState.ascensionCityId) {
    return { ok: false, completedImmediately: false };
  }
  const bonuses = computeTechBonuses(factionId, fState.researchedTechIds);
  if (!bonuses.ascensionProjectUnlocked) {
    return { ok: false, completedImmediately: false };
  }
  if (fState.gold < ASCENSION_GOLD_COST) {
    return { ok: false, completedImmediately: false };
  }

  fState.gold -= ASCENSION_GOLD_COST;
  fState.ascensionCityId = city.id;
  if (fState.science > 0) {
    fState.ascensionProgress += fState.science;
    fState.science = 0;
  }

  let completedImmediately = false;
  if (fState.ascensionProgress >= ASCENSION_SCIENCE_COST) {
    const overflow = fState.ascensionProgress - ASCENSION_SCIENCE_COST;
    fState.ascensionProgress = ASCENSION_SCIENCE_COST;
    fState.ascensionCompleted = true;
    fState.science += overflow;
    completedImmediately = true;
  }

  return { ok: true, completedImmediately };
}

export function canCityBuildWonder(
  world: WorldState,
  city: CityData,
  wonderId: WonderId
): {
  ok: boolean;
  reason?: string;
  def: WonderDef;
  techUnlocked: boolean;
  requiredTechName: string;
  builtRecord: CompletedWonderRecord | null;
} {
  const def = WONDER_BY_ID[wonderId];
  const factionForLabel = city.owner ?? world.playerFaction;
  const resolvedTech =
    getResolvedTechNode(def.requiredTechId, factionForLabel) ?? TECH_NODE_MAP[def.requiredTechId];
  const requiredTechName = resolvedTech?.name ?? def.requiredTechId;
  const builtRecord = (world.wonders ?? []).find((w) => w.wonderId === wonderId) ?? null;

  if (!city.owner) {
    return {
      ok: false,
      reason: 'Unowned city',
      def,
      techUnlocked: false,
      requiredTechName,
      builtRecord,
    };
  }
  const fState = world.factions[city.owner];
  if (!fState) {
    return {
      ok: false,
      reason: 'Invalid faction',
      def,
      techUnlocked: false,
      requiredTechName,
      builtRecord,
    };
  }

  const techUnlocked = fState.researchedTechIds.includes(def.requiredTechId);

  if (builtRecord) {
    return {
      ok: false,
      reason: `Built by ${FACTIONS[builtRecord.owner].name} in ${builtRecord.cityName}`,
      def,
      techUnlocked,
      requiredTechName,
      builtRecord,
    };
  }
  if (city.activeWonder) {
    return {
      ok: false,
      reason: 'City already constructing a Wonder',
      def,
      techUnlocked,
      requiredTechName,
      builtRecord: null,
    };
  }
  if (world.cities.some((c) => c.owner === city.owner && c.activeWonder?.wonderId === wonderId)) {
    return {
      ok: false,
      reason: 'Already under construction in another city',
      def,
      techUnlocked,
      requiredTechName,
      builtRecord: null,
    };
  }
  if (!techUnlocked) {
    return {
      ok: false,
      reason: `Requires Tech: ${requiredTechName}`,
      def,
      techUnlocked: false,
      requiredTechName,
      builtRecord: null,
    };
  }
  if (fState.gold < def.goldCost) {
    return {
      ok: false,
      reason: `Requires ${def.goldCost} Gold`,
      def,
      techUnlocked: true,
      requiredTechName,
      builtRecord: null,
    };
  }
  return {
    ok: true,
    def,
    techUnlocked: true,
    requiredTechName,
    builtRecord: null,
  };
}

export function startWonderConstruction(
  world: WorldState,
  city: CityData,
  wonderId: WonderId
): { ok: boolean; reason?: string; announcement?: GlobalAnnouncement } {
  const check = canCityBuildWonder(world, city, wonderId);
  if (!check.ok || !city.owner) {
    return { ok: false, reason: check.reason };
  }
  const fState = world.factions[city.owner];
  fState.gold -= check.def.goldCost;
  const wonderSpeedPct = computeIdeologyBonuses(
    fState.ideology,
    fState.ideologyTenets
  ).wonderSpeedPct;
  const turnsRequired =
    wonderSpeedPct > 0
      ? Math.max(2, Math.round(check.def.buildTurns * (1 - wonderSpeedPct / 100)))
      : check.def.buildTurns;
  city.activeWonder = {
    wonderId,
    turnsDone: 0,
    turnsRequired,
    goldInvested: check.def.goldCost,
  };
  const factionName = FACTIONS[city.owner].name;
  return {
    ok: true,
    announcement: {
      id: nextId('news'),
      kind: 'wonder_started',
      title: `${factionName} Began ${check.def.name}`,
      subtitle: `Construction underway in ${city.name} (${turnsRequired} turns).`,
      factionId: city.owner,
      wonderId,
      col: city.col,
      row: city.row,
      turn: world.turn,
    },
  };
}

function findWonderLandmarkHex(
  world: WorldState,
  city: CityData,
  wonderId: WonderId
): { col: number; row: number } {
  const riftKeys = new Set(
    (world.crisis?.portals ?? []).filter((p) => p.hp > 0).map((p) => hexKey(p.col, p.row))
  );
  const candidates: HexTile[] = [];
  for (let r = 0; r < GRID_ROWS; r++) {
    for (let c = 0; c < GRID_COLS; c++) {
      const t = world.grid[r][c];
      const d = hexDistance({ col: c, row: r }, city);
      if (d < 1 || d > 2) continue;
      if (t.terrain === 'water' || t.terrain === 'mountain' || t.terrain === 'city') continue;
      if (t.wonderId || t.rogueCamp || t.hasRuin) continue;
      if (riftKeys.has(hexKey(c, r))) continue;
      if (t.owner && t.owner !== city.owner) continue;
      candidates.push(t);
    }
  }
  candidates.sort((a, b) => {
    const da = hexDistance(a, city);
    const db = hexDistance(b, city);
    if (da !== db) return da - db;
    const ownA = a.owner === city.owner ? 0 : 1;
    const ownB = b.owner === city.owner ? 0 : 1;
    if (ownA !== ownB) return ownA - ownB;
    const impA = a.improvement ? 1 : 0;
    const impB = b.improvement ? 1 : 0;
    return impA - impB;
  });

  if (candidates.length > 0) {
    const picked = candidates[0];
    picked.owner = city.owner;
    picked.ownerCityId = city.id;
    picked.wonderId = wonderId;
    return { col: picked.col, row: picked.row };
  }

  world.grid[city.row][city.col].wonderId = wonderId;
  return { col: city.col, row: city.row };
}

export function completeWonderForCity(
  world: WorldState,
  city: CityData
): GlobalAnnouncement[] {
  const proj = city.activeWonder;
  if (!proj || !city.owner) return [];
  if (!Array.isArray(world.wonders)) world.wonders = [];

  const announcements: GlobalAnnouncement[] = [];
  const def = WONDER_BY_ID[proj.wonderId];
  const owner = city.owner;
  const ownerName = FACTIONS[owner].name;

  // Guard against duplicate race edge case
  if (world.wonders.some((w) => w.wonderId === proj.wonderId)) {
    const refund = Math.round(proj.goldInvested * 0.5);
    world.factions[owner].gold += refund;
    city.activeWonder = null;
    announcements.push({
      id: nextId('news'),
      kind: 'wonder_refund',
      title: `${def.name} Halted`,
      subtitle: `${ownerName} recovered +${refund} Gold (50% refund).`,
      factionId: owner,
      wonderId: proj.wonderId,
      col: city.col,
      row: city.row,
      turn: world.turn,
    });
    return announcements;
  }

  const pos = findWonderLandmarkHex(world, city, proj.wonderId);
  world.wonders.push({
    wonderId: proj.wonderId,
    owner,
    cityId: city.id,
    cityName: city.name,
    col: pos.col,
    row: pos.row,
    completedTurn: world.turn,
  });
  city.activeWonder = null;

  announcements.push({
    id: nextId('news'),
    kind: 'wonder_completed',
    title: `${ownerName} Completed ${def.name}!`,
    subtitle: `Raised in ${city.name}: ${def.effectsSummary[0]}`,
    factionId: owner,
    wonderId: proj.wonderId,
    col: pos.col,
    row: pos.row,
    turn: world.turn,
  });

  if (def.sightBonus > 0) {
    recomputeFactionVisibility(world, owner);
  }

  // Cancel rival constructions of the same Wonder and refund 50% Gold
  for (const otherCity of world.cities) {
    if (
      otherCity.id !== city.id &&
      otherCity.owner &&
      otherCity.activeWonder?.wonderId === proj.wonderId
    ) {
      const rival = otherCity.owner;
      const refund = Math.round(otherCity.activeWonder.goldInvested * 0.5);
      world.factions[rival].gold += refund;
      otherCity.activeWonder = null;
      announcements.push({
        id: nextId('news'),
        kind: 'wonder_refund',
        title: `${def.name} Claimed Elsewhere`,
        subtitle: `${FACTIONS[rival].name} canceled work in ${otherCity.name} (+${refund} Gold refunded).`,
        factionId: rival,
        wonderId: proj.wonderId,
        col: otherCity.col,
        row: otherCity.row,
        turn: world.turn,
      });
    }
  }

  return announcements;
}

export function checkAndTriggerAbyssalCrisis(
  world: WorldState
): GlobalAnnouncement | null {
  if (!world.crisis) {
    world.crisis = createEmptyCrisisState();
  }
  if (world.crisis.triggered) return null;

  const activeIds = [world.playerFaction, ...world.aiFactions].filter(
    (fid) => !world.factions[fid]?.isEliminated
  );
  const era4Reached = activeIds.some((fid) => (world.factions[fid]?.era ?? 1) >= 4);
  if (!era4Reached && world.turn < CRISIS_TRIGGER_TURN) {
    return null;
  }

  const occupiedUnits = new Set(
    world.units.filter((u) => u.hp > 0).map((u) => hexKey(u.col, u.row))
  );
  const cityCoords = world.cities.map((c) => ({ col: c.col, row: c.row }));

  const scoreTile = (minCityDist: number, minPortalDist: number): HexTile[] => {
    const list: HexTile[] = [];
    for (let r = 0; r < GRID_ROWS; r++) {
      for (let c = 0; c < GRID_COLS; c++) {
        const t = world.grid[r][c];
        if (t.terrain === 'water' || t.terrain === 'mountain' || t.terrain === 'city') continue;
        if (t.wonderId || t.rogueCamp) continue;
        if (occupiedUnits.has(hexKey(c, r))) continue;
        const nearestCity = Math.min(...cityCoords.map((cc) => hexDistance({ col: c, row: r }, cc)));
        if (nearestCity < minCityDist) continue;
        list.push(t);
      }
    }
    // Prefer neutral/wilderness tiles first, with slight jitter for natural spread
    list.sort((a, b) => {
      const ownA = a.owner ? 1 : 0;
      const ownB = b.owner ? 1 : 0;
      if (ownA !== ownB) return ownA - ownB;
      return Math.random() - 0.5;
    });
    const picked: HexTile[] = [];
    for (const cand of list) {
      if (picked.every((p) => hexDistance(p, cand) >= minPortalDist)) {
        picked.push(cand);
        if (picked.length >= 4) break;
      }
    }
    return picked;
  };

  let chosenTiles = scoreTile(3, 4);
  if (chosenTiles.length < 3) {
    chosenTiles = scoreTile(2, 3);
  }
  if (chosenTiles.length < 3) {
    chosenTiles = scoreTile(1, 2);
  }
  if (chosenTiles.length === 0) return null;

  const portals: AbyssalRiftPortal[] = [];
  for (let i = 0; i < chosenTiles.length; i++) {
    const t = chosenTiles[i];
    t.hasRuin = false;
    t.improvement = null;
    const portal: AbyssalRiftPortal = {
      id: nextId('rift'),
      col: t.col,
      row: t.row,
      hp: 160,
      maxHp: 160,
      defense: 14,
      lastSpawnTurn: world.turn,
      totalSpawned: 1,
    };
    portals.push(portal);

    // Reveal the Rift hex across active factions so realms spot the eruption
    for (const fid of activeIds) {
      const vis = world.visibility[fid];
      if (vis && vis[t.row]?.[t.col] === 'unexplored') {
        vis[t.row][t.col] = 'explored';
      }
    }

    // Spawn initial vanguard Demon on an open adjacent tile (or atop portal if boxed in)
    const openAdj = findOpenAdjacentHexForRift(world, t.col, t.row, portals);
    const tier: 'fiend' | 'dreadlord' = i === 0 ? 'dreadlord' : 'fiend';
    if (openAdj) {
      world.units.push(createVoidDemonUnit(openAdj.col, openAdj.row, tier, world.turn));
    } else if (!occupiedUnits.has(hexKey(t.col, t.row))) {
      world.units.push(createVoidDemonUnit(t.col, t.row, tier, world.turn));
    }
  }

  world.crisis = {
    triggered: true,
    resolved: false,
    triggeredTurn: world.turn,
    initialCount: portals.length,
    portals,
  };

  return {
    id: nextId('news'),
    kind: 'crisis_erupted',
    title: 'Endgame Crisis: The Abyssal Rift!',
    subtitle: `${portals.length} Void Rifts tore open across Thalmorin (+40 Common Threat diplomacy).`,
    col: portals[0].col,
    row: portals[0].row,
    turn: world.turn,
  };
}

export function findOpenAdjacentHexForRift(
  world: WorldState,
  col: number,
  row: number,
  portals: AbyssalRiftPortal[] = world.crisis?.portals ?? []
): { col: number; row: number } | null {
  const occupied = new Set(world.units.filter((u) => u.hp > 0).map((u) => hexKey(u.col, u.row)));
  const livePortals = new Set(portals.filter((p) => p.hp > 0).map((p) => hexKey(p.col, p.row)));
  for (const nb of getNeighbors(col, row)) {
    const k = hexKey(nb.col, nb.row);
    if (occupied.has(k) || livePortals.has(k)) continue;
    const t = world.grid[nb.row]?.[nb.col];
    if (!t || t.terrain === 'mountain' || t.terrain === 'city' || (t.terrain === 'water' && !t.hasBridge)) {
      continue;
    }
    return nb;
  }
  return null;
}

export function getBridgeableWaterHexes(world: WorldState, unit: UnitInstance): Set<string> {
  const out = new Set<string>();
  const fState = world.factions[unit.factionId];
  if (!fState || unit.rooted) return out;

  if (unit.slot === 'builder') {
    if ((unit.chargesLeft ?? 0) <= 0 || unit.hasAttacked) return out;
  } else if (unit.movesLeft <= 0 || unit.hasAttacked) {
    return out;
  }

  const bonuses = computeTechBonuses(unit.factionId, fState.researchedTechIds);
  if (!bonuses.canBuildBridges) return out;

  for (const nb of getNeighbors(unit.col, unit.row)) {
    const tile = world.grid[nb.row][nb.col];
    if (tile.terrain === 'water' && !tile.hasBridge) {
      out.add(hexKey(nb.col, nb.row));
    }
  }
  return out;
}

export function buildBridgeOnHex(
  world: WorldState,
  unit: UnitInstance,
  col: number,
  row: number
): boolean {
  const fState = world.factions[unit.factionId];
  const isBuilder = unit.slot === 'builder';
  if (!fState || (!isBuilder && fState.gold < BRIDGE_BUILD_GOLD_COST)) return false;
  const targets = getBridgeableWaterHexes(world, unit);
  if (!targets.has(hexKey(col, row))) return false;

  if (isBuilder) {
    unit.chargesLeft = Math.max(0, (unit.chargesLeft ?? 3) - 1);
    if (unit.chargesLeft <= 0) {
      unit.hp = 0;
    }
  } else {
    fState.gold -= BRIDGE_BUILD_GOLD_COST;
  }
  world.grid[row][col].hasBridge = true;
  unit.movesLeft = 0;
  unit.hasAttacked = true;
  unit.isFortified = false;
  return true;
}

const FOUNDED_CITY_NAMES = [
  'Silverkeep',
  'Dawnwatch',
  'Emberhold',
  'Thornspire',
  'Highreach',
  'Sunhaven',
  'Valecrest',
  'Oakheart',
  'Stonehearth',
  'Valkenreach',
  'Starfall',
  'Frostford',
  'Glimmervale',
  'Brightwater',
  'Crownholme',
  'Runewatch',
  'Duskwood',
  'Goldenhill',
  'Wyrmrest',
  'Shadowfen',
  'Ironvale',
  'Solace',
  'Alderford',
  'Stormcrest',
];

export function canSettlerFoundCity(
  world: WorldState,
  unit: UnitInstance
): { ok: boolean; reason?: string } {
  if (unit.slot !== 'settler' || unit.hp <= 0) {
    return { ok: false, reason: 'Not a Settler' };
  }
  if (unit.rooted) {
    return { ok: false, reason: 'Unit is rooted' };
  }
  if (unit.hasAttacked) {
    return { ok: false, reason: 'Ready next turn' };
  }
  const tile = world.grid[unit.row]?.[unit.col];
  if (!tile || (tile.terrain !== 'plains' && tile.terrain !== 'forest' && tile.terrain !== 'marsh')) {
    return { ok: false, reason: 'Must stand on Plains, Forest, or Swamp' };
  }
  if (world.cities.some((c) => c.col === unit.col && c.row === unit.row)) {
    return { ok: false, reason: 'Tile already has a city' };
  }
  const tooClose = world.cities.some((c) => hexDistance(unit, c) < 3);
  if (tooClose) {
    return { ok: false, reason: 'Must be 3+ hexes from any existing city' };
  }
  return { ok: true };
}

export function getCityBorderGain(cityOut: {
  food: number;
  gold: number;
  science: number;
}): number {
  return Math.max(2, cityOut.food + Math.round(cityOut.gold * 0.45) + cityOut.science);
}

export function foundCityWithSettler(
  world: WorldState,
  settler: UnitInstance
): CityData | null {
  if (!canSettlerFoundCity(world, settler).ok) return null;

  const isFirstCapital =
    !world.cities.some((c) => c.originalOwner === settler.factionId) &&
    (world.factions[settler.factionId]?.citiesFounded ?? 0) === 0;

  const usedNames = new Set(world.cities.map((c) => c.name));
  const preferredCapitalName = CAPITAL_NAMES[settler.factionId];
  const chosenName =
    isFirstCapital && !usedNames.has(preferredCapitalName)
      ? preferredCapitalName
      : FOUNDED_CITY_NAMES.find((n) => !usedNames.has(n)) ??
        `New Hold ${world.cities.length + 1}`;

  const settlerState = world.factions[settler.factionId];
  const baseCityHp = isFirstCapital ? 150 : 100;
  const bastionCityHp =
    settlerState?.doctrine === 'iron_bastion' && settlerState.era >= 4
      ? Math.max(150, baseCityHp)
      : baseCityHp;
  const bonusPop = computeIdeologyBonuses(
    settlerState?.ideology,
    settlerState?.ideologyTenets
  ).newCityBonusPop;
  const startPop = 1 + bonusPop;

  const newCity: CityData = {
    id: nextId('city'),
    name: chosenName,
    col: settler.col,
    row: settler.row,
    owner: settler.factionId,
    hp: bastionCityHp,
    maxHp: bastionCityHp,
    goldLevel: 1,
    defenseLevel: 1,
    population: startPop,
    food: 0,
    foodNeeded: getFoodNeededForPop(startPop),
    borderProgress: 0,
    borderNeeded: 45,
    building: null,
    isCapital: isFirstCapital,
    originalOwner: settler.factionId,
    hasCourthouse: true,
    cityFocus: 'balanced',
    lockedCitizenKeys: [],
    workedTileKeys: [],
    purchasedTileKeys: [],
  };

  const tile = world.grid[settler.row][settler.col];
  tile.terrain = 'city';
  tile.elevation = 1;
  tile.hasBridge = false;
  tile.improvement = null;
  tile.owner = settler.factionId;
  tile.ownerCityId = newCity.id;

  // Claim full 1-tile radius ring around the newly founded city
  for (const nb of getNeighbors(settler.col, settler.row)) {
    const nbTile = world.grid[nb.row]?.[nb.col];
    if (nbTile && !nbTile.owner) {
      nbTile.owner = settler.factionId;
      nbTile.ownerCityId = newCity.id;
    }
  }

  settler.hp = 0;
  settler.movesLeft = 0;
  settler.hasAttacked = true;
  world.factions[settler.factionId].citiesFounded += 1;
  world.cities.push(newCity);
  resolveCityWorkedTiles(world, newCity);
  return newCity;
}

export function isTileInOrAdjacentToFriendlyTerritory(
  world: WorldState,
  factionId: FactionId,
  col: number,
  row: number
): boolean {
  const tile = world.grid[row]?.[col];
  if (!tile) return false;
  return tile.owner === factionId;
}

export interface BuilderTileAction {
  type: TileImprovementType;
  label: string;
  yieldSummary: string;
}

export interface BuilderImprovementStatus {
  action: BuilderTileAction | null;
  disabledReason?: string;
}

export function getBuilderTileImprovementStatus(
  world: WorldState,
  unit: UnitInstance
): BuilderImprovementStatus {
  if (
    unit.slot !== 'builder' ||
    unit.hp <= 0 ||
    unit.rooted ||
    (unit.chargesLeft ?? 0) <= 0 ||
    unit.hasAttacked
  ) {
    return { action: null };
  }
  const tile = world.grid[unit.row]?.[unit.col];
  if (!tile || tile.improvement || tile.terrain === 'city' || tile.terrain === 'water') {
    return { action: null };
  }

  let action: BuilderTileAction | null = null;
  if (
    tile.terrain === 'mountain' ||
    tile.resource === 'iron' ||
    tile.resource === 'mithril' ||
    tile.resource === 'gemstones'
  ) {
    action = {
      type: 'mine',
      label: 'Build Mine',
      yieldSummary: '+3 Prod/t, +3 Gold/t',
    };
  } else if (tile.terrain === 'plains' || tile.terrain === 'marsh') {
    action = {
      type: 'farm',
      label: 'Build Farm',
      yieldSummary: '+3 Food/t, +1 Gold/t',
    };
  } else if (tile.terrain === 'forest') {
    action = {
      type: 'mana_shrine',
      label: 'Build Mana Shrine',
      yieldSummary: '+3 Science/t, +1 Gold/t',
    };
  }
  if (!action) return { action: null };

  if (tile.owner !== unit.factionId) {
    return {
      action,
      disabledReason: 'Must stand inside your own owned territory',
    };
  }

  return { action };
}

export function getBuilderTileImprovementOption(
  world: WorldState,
  unit: UnitInstance
): BuilderTileAction | null {
  const status = getBuilderTileImprovementStatus(world, unit);
  if (!status.action || status.disabledReason) return null;
  return status.action;
}

export function buildTileImprovement(
  world: WorldState,
  builder: UnitInstance
): { ok: boolean; type?: TileImprovementType; consumedBuilder?: boolean } {
  const opt = getBuilderTileImprovementOption(world, builder);
  if (!opt) return { ok: false };

  const tile = world.grid[builder.row][builder.col];
  tile.improvement = opt.type;
  builder.chargesLeft = Math.max(0, (builder.chargesLeft ?? 3) - 1);
  builder.movesLeft = 0;
  builder.hasAttacked = true;
  builder.isFortified = false;
  const consumedBuilder = builder.chargesLeft <= 0;
  if (consumedBuilder) {
    builder.hp = 0;
  }
  return { ok: true, type: opt.type, consumedBuilder };
}

export function canBuilderBuildRoad(
  world: WorldState,
  unit: UnitInstance
): { ok: boolean; reason?: string } {
  if (unit.slot !== 'builder' || unit.hp <= 0) {
    return { ok: false, reason: 'Not a Builder' };
  }
  if (unit.rooted) {
    return { ok: false, reason: 'Unit is rooted' };
  }
  if (unit.movesLeft <= 0 || unit.hasAttacked) {
    return { ok: false, reason: 'No moves remaining this turn' };
  }
  const tile = world.grid[unit.row]?.[unit.col];
  if (!tile || tile.terrain === 'water' || tile.terrain === 'mountain' || tile.terrain === 'city') {
    return { ok: false, reason: 'Requires Plains, Forest, or Swamp hex' };
  }
  if (tile.owner && tile.owner !== unit.factionId) {
    return { ok: false, reason: 'Cannot build road in foreign territory' };
  }
  if (tile.hasRoad) {
    return { ok: false, reason: 'Road already built here' };
  }
  return { ok: true };
}

export function buildRoadWithBuilder(world: WorldState, builder: UnitInstance): boolean {
  const check = canBuilderBuildRoad(world, builder);
  if (!check.ok) return false;
  const tile = world.grid[builder.row][builder.col];
  tile.hasRoad = true;
  tile.roadFactionId = builder.factionId;
  builder.movesLeft = 0;
  builder.hasAttacked = true;
  builder.isFortified = false;
  return true;
}

export function getSpawnBroodlingHexes(world: WorldState, unit: UnitInstance): Set<string> {
  const out = new Set<string>();
  const fState = world.factions[unit.factionId];
  if (
    !fState ||
    unit.hp <= 0 ||
    unit.rooted ||
    unit.hasAttacked ||
    unit.movesLeft <= 0 ||
    (unit.abilityCooldown ?? 0) > 0
  ) {
    return out;
  }

  const bp = getEffectiveBlueprint(
    unit.factionId,
    unit.era ?? fState.era,
    unit.slot,
    fState.researchedTechIds
  );
  if (bp.activeAbility !== 'spawn_broodling') return out;

  const probeMelee: UnitInstance = {
    ...unit,
    id: '__probe_broodling',
    slot: 'melee',
    isMinion: true,
    rooted: false,
  };

  for (const nb of getNeighbors(unit.col, unit.row)) {
    const occupied = world.units.some((u) => u.hp > 0 && u.col === nb.col && u.row === nb.row);
    if (occupied) continue;

    const city = world.cities.find((c) => c.col === nb.col && c.row === nb.row);
    if (city && city.owner !== unit.factionId) continue;

    const tile = world.grid[nb.row][nb.col];
    if (Number.isFinite(getUnitMoveCost(tile, probeMelee, fState.era, fState.researchedTechIds))) {
      out.add(hexKey(nb.col, nb.row));
    }
  }
  return out;
}

export function spawnBroodlingOnHex(
  world: WorldState,
  queen: UnitInstance,
  col: number,
  row: number
): UnitInstance | null {
  const validHexes = getSpawnBroodlingHexes(world, queen);
  if (!validHexes.has(hexKey(col, row))) return null;

  const fState = world.factions[queen.factionId];
  const bp = getEffectiveBlueprint(
    queen.factionId,
    queen.era ?? fState.era,
    queen.slot,
    fState.researchedTechIds
  );
  const broodling = createUnitFromBlueprint(
    queen.factionId,
    'melee',
    col,
    row,
    fState.era,
    true,
    fState.researchedTechIds
  );
  queen.abilityCooldown = bp.abilityCooldown ?? 3;
  queen.movesLeft = 0;
  queen.hasAttacked = true;
  world.units.push(broodling);
  return broodling;
}

const SLOT_TECH_ROW: Record<'melee' | 'cavalry' | 'ranged' | 'siege', 1 | 2 | 3 | 4> = {
  melee: 1,
  cavalry: 2,
  ranged: 3,
  siege: 4,
};

const SLOT_ERA1_TECH_ID: Record<'cavalry' | 'siege', string> = {
  cavalry: 't_e1_cavalry',
  siege: 't_e1_siege',
};

/**
 * Computes recruitable unit buttons for a city:
 * - Melee & Ranged start unlocked in Era 1 and upgrade automatically as Row 1/3 techs complete.
 * - Cavalry & Siege unlock via Row 2/4 Era 1 techs and upgrade in higher eras.
 * - Faction Unique Unit appears in Era 3+ (or once unlocked in Row 7 Era 3).
 */
export function getCityRecruitOptions(
  state: FactionState,
  city?: CityData | null,
  grid?: HexTile[][],
  tradeRoutes?: TradeRoute[],
  resourceSummary?: FactionResourceSummary | null,
  happinessSummary?: FactionHappinessSummary | null
): CityRecruitOption[] {
  const bonuses = computeTechBonuses(state.id, state.researchedTechIds);
  const options: CityRecruitOption[] = [];

  const attachStrategic = (slot: UnitSlot) => {
    const req = getUnitStrategicRequirement(slot);
    if (!req) {
      return { hasStrategicResource: true };
    }
    if (!resourceSummary) {
      return { strategicReq: req, hasStrategicResource: true };
    }
    const avail = resourceSummary.strategic[req.resource]?.available ?? 0;
    return {
      strategicReq: req,
      strategicAvailable: avail,
      hasStrategicResource: avail >= req.amount,
    };
  };

  const standardSlots: ('melee' | 'ranged' | 'cavalry' | 'siege')[] = [
    'melee',
    'ranged',
    'cavalry',
    'siege',
  ];

  for (const slot of standardSlots) {
    const row = SLOT_TECH_ROW[slot];
    const maxUnlockedEra = Math.min(state.era, bonuses.unlockedRowEras[row]);

    if (maxUnlockedEra === 0) {
      const bp = getEffectiveBlueprint(
        state.id,
        1,
        slot,
        state.researchedTechIds,
        state.doctrine,
        state.era
      );
      const reqId = SLOT_ERA1_TECH_ID[slot as 'cavalry' | 'siege'];
      const reqNode = getResolvedTechNode(reqId, state.id);
      options.push({
        blueprint: {
          ...bp,
          cost: getCityUnitCost(bp.cost, city, tradeRoutes, state, grid, happinessSummary),
        },
        sourceEra: 1,
        unlocked: false,
        requiredTechId: reqId,
        requiredTechName: reqNode?.name ?? 'Research Tech',
        ...attachStrategic(slot),
      });
      continue;
    }

    let bestEra: Era = 1;
    for (let e = maxUnlockedEra; e >= 1; e--) {
      const roster = FACTIONS[state.id].units[e as Era];
      if (roster.some((u) => u.slot === slot)) {
        bestEra = e as Era;
        break;
      }
    }

    const bp = getEffectiveBlueprint(
      state.id,
      bestEra,
      slot,
      state.researchedTechIds,
      state.doctrine,
      state.era
    );
    options.push({
      blueprint: {
        ...bp,
        cost: getCityUnitCost(bp.cost, city, tradeRoutes, state, grid, happinessSummary),
      },
      sourceEra: bestEra,
      unlocked: true,
      ...attachStrategic(slot),
    });
  }

  if (bonuses.uniqueUnitUnlocked || state.era >= 3) {
    const uBp = getEffectiveBlueprint(
      state.id,
      state.era,
      'unique',
      state.researchedTechIds,
      state.doctrine,
      state.era
    );
    const reqNode = getResolvedTechNode('t_e3_heritage', state.id);
    options.push({
      blueprint: {
        ...uBp,
        cost: getCityUnitCost(uBp.cost, city, tradeRoutes, state, grid, happinessSummary),
      },
      sourceEra: state.era,
      unlocked: bonuses.uniqueUnitUnlocked,
      requiredTechId: bonuses.uniqueUnitUnlocked ? undefined : 't_e3_heritage',
      requiredTechName: bonuses.uniqueUnitUnlocked ? undefined : reqNode?.name ?? 'Paragon Awakening',
      ...attachStrategic('unique'),
    });
  }

  options.push({
    blueprint: {
      ...CIVILIAN_BLUEPRINTS.builder,
      cost: getCityBuildingOrCivilianCost(
        CIVILIAN_BLUEPRINTS.builder.cost,
        city,
        tradeRoutes,
        state,
        grid,
        happinessSummary
      ),
    },
    sourceEra: 1,
    unlocked: true,
    hasStrategicResource: true,
  });
  const settlersAllowed = happinessSummary ? happinessSummary.canTrainSettlers : true;
  options.push({
    blueprint: {
      ...CIVILIAN_BLUEPRINTS.settler,
      cost: getCityBuildingOrCivilianCost(
        CIVILIAN_BLUEPRINTS.settler.cost,
        city,
        tradeRoutes,
        state,
        grid,
        happinessSummary
      ),
    },
    sourceEra: 1,
    unlocked: settlersAllowed,
    requiredTechName: settlersAllowed ? undefined : 'Happiness > -10 (Very Unhappy)',
    hasStrategicResource: true,
  });
  options.push({
    blueprint: {
      ...CIVILIAN_BLUEPRINTS.caravan,
      cost: getCityBuildingOrCivilianCost(
        CIVILIAN_BLUEPRINTS.caravan.cost,
        city,
        tradeRoutes,
        state,
        grid,
        happinessSummary
      ),
    },
    sourceEra: 1,
    unlocked: true,
    hasStrategicResource: true,
  });
  const coastalOk = !grid || !city || isCityCoastal(grid, city);
  options.push({
    blueprint: {
      ...CIVILIAN_BLUEPRINTS.trade_ship,
      cost: getCityBuildingOrCivilianCost(
        CIVILIAN_BLUEPRINTS.trade_ship.cost,
        city,
        tradeRoutes,
        state,
        grid,
        happinessSummary
      ),
    },
    sourceEra: 1,
    unlocked: coastalOk,
    requiredTechName: coastalOk ? undefined : 'Coastal City',
    hasStrategicResource: true,
  });

  return options;
}

export interface PromotionDef {
  id: PromotionId;
  name: string;
  shortLabel: string;
  summary: string;
}

export const MAX_UNIT_PROMOTIONS = 4;

export const PROMOTION_DEFS: Record<PromotionId, PromotionDef> = {
  shock: {
    id: 'shock',
    name: 'Shock',
    shortLabel: '+20% Melee Atk',
    summary: '+20% Attack in Melee combat (range 1) & +30 HP heal',
  },
  accuracy: {
    id: 'accuracy',
    name: 'Accuracy',
    shortLabel: '+20% Ranged · +15% Injured',
    summary: '+20% Ranged/Siege Attack, +15% vs damaged targets & +30 HP heal',
  },
  cover: {
    id: 'cover',
    name: 'Cover',
    shortLabel: '+30% Ranged Def · +15 HP',
    summary: '+30% Defense vs Ranged/Siege fire, +15 Max HP & +30 HP heal',
  },
  medic: {
    id: 'medic',
    name: 'Medic',
    shortLabel: '+10 Aura Heal/t',
    summary: 'Heals self & adjacent friendly units +10 HP every turn & +30 HP heal',
  },
  battle_hardened: {
    id: 'battle_hardened',
    name: 'Battle-Hardened',
    shortLabel: '+20% Atk',
    summary: '+20% Attack Damage & +30 HP heal',
  },
  iron_guard: {
    id: 'iron_guard',
    name: 'Iron Guard',
    shortLabel: '+25% Def · +15 HP',
    summary: '+25% Defense, +15 Max HP & +30 HP heal',
  },
  pathfinder: {
    id: 'pathfinder',
    name: 'Pathfinder',
    shortLabel: '+1 Move · Woods/Swamp',
    summary: '+1 Move Speed, ignores Forest/Swamp penalty & +30 HP heal',
  },
};

const MELEE_PROMOTION_POOL: PromotionId[] = [
  'shock',
  'cover',
  'medic',
  'iron_guard',
  'battle_hardened',
  'pathfinder',
];

const RANGED_PROMOTION_POOL: PromotionId[] = [
  'accuracy',
  'cover',
  'medic',
  'pathfinder',
  'battle_hardened',
  'iron_guard',
];

export function applyUnitPromotion(
  world: WorldState,
  unit: UnitInstance,
  promoId: PromotionId
): boolean {
  if (unit.hp <= 0 || unit.isCivilian || unit.isRogue) return false;
  const owned = unit.promotions ?? [];
  if (owned.includes(promoId)) return false;

  unit.promotions = [...owned, promoId];
  unit.pendingPromotionChoices = null;
  unit.xp = Math.max(0, (unit.xp ?? 100) - 100);

  if (promoId === 'battle_hardened') {
    unit.attack = Math.round(unit.attack * 1.2);
  } else if (promoId === 'iron_guard') {
    unit.defense = Math.round(unit.defense * 1.25);
    unit.maxHp += 15;
    unit.hp += 15;
  } else if (promoId === 'cover') {
    unit.maxHp += 15;
    unit.hp += 15;
  } else if (promoId === 'pathfinder') {
    unit.move += 1;
    unit.movesLeft += 1;
    if (unit.movesLeft >= 0.1) {
      unit.hasSkipped = false;
    }
  }

  unit.hp = Math.min(unit.maxHp, unit.hp + 30);
  if (world.factions[unit.factionId]) {
    unit.veterancy = Math.min(3, Math.max(unit.veterancy, unit.promotions.length));
  }
  return true;
}

function awardUnitXp(world: WorldState, unit: UnitInstance, amount: number): PromotionId | null {
  if (unit.hp <= 0 || unit.isCivilian || unit.isRogue) return null;
  const owned = unit.promotions ?? [];
  if (owned.length >= MAX_UNIT_PROMOTIONS) {
    unit.xp = Math.min(100, (unit.xp ?? 0) + amount);
    return null;
  }

  unit.xp = (unit.xp ?? 0) + amount;
  if (unit.xp < 100) return null;

  const isRangedRole = unit.slot === 'ranged' || unit.slot === 'siege' || unit.range > 1;
  const pool = isRangedRole ? RANGED_PROMOTION_POOL : MELEE_PROMOTION_POOL;
  const available = pool.filter((p) => !owned.includes(p));
  if (available.length === 0) return null;

  // Prefer signature Civ V tactical promotions early while keeping variety
  const topCandidates = available.slice(0, Math.min(4, available.length));
  const shuffled = [...topCandidates].sort(() => Math.random() - 0.5);
  const c1 = shuffled[0];
  const c2 = shuffled[1] ?? available.find((p) => p !== c1) ?? c1;

  if (unit.factionId !== world.playerFaction) {
    applyUnitPromotion(world, unit, c1);
    return c1;
  }

  if (!unit.pendingPromotionChoices) {
    unit.pendingPromotionChoices = [c1, c2];
  }
  return null;
}

export interface UnitUpgradeInfo {
  canUpgrade: boolean;
  reason?: string;
  currentEra: Era;
  nextEra: Era;
  currentTier: UnitProgressionTierDef;
  nextTier: UnitProgressionTierDef;
  currentBp: UnitBlueprint;
  nextBp: UnitBlueprint;
  goldCost: number;
  inFriendlyTerritory: boolean;
}

export function getUnitUpgradeInfo(
  world: WorldState,
  unit: UnitInstance
): UnitUpgradeInfo | null {
  if (
    unit.hp <= 0 ||
    unit.isRogue ||
    unit.isVoid ||
    unit.isCivilian ||
    unit.isMinion ||
    unit.slot === 'unique'
  ) {
    return null;
  }
  if (
    unit.slot !== 'melee' &&
    unit.slot !== 'ranged' &&
    unit.slot !== 'cavalry' &&
    unit.slot !== 'siege'
  ) {
    return null;
  }
  const fState = world.factions[unit.factionId];
  if (!fState || fState.isEliminated) return null;

  const currEra = (unit.era ?? 1) as Era;
  const bonuses = computeTechBonuses(unit.factionId, fState.researchedTechIds);
  const row = SLOT_TECH_ROW[unit.slot];
  const maxUnlockedEra = Math.min(fState.era, bonuses.unlockedRowEras[row]);

  let bestEra: Era | null = null;
  for (let e = maxUnlockedEra; e > currEra; e--) {
    const roster = FACTIONS[unit.factionId].units[e as Era];
    if (roster?.some((bp) => bp.slot === unit.slot)) {
      bestEra = e as Era;
      break;
    }
  }
  if (!bestEra) return null;

  const currentBp = getEffectiveBlueprint(
    unit.factionId,
    currEra,
    unit.slot,
    fState.researchedTechIds,
    fState.doctrine,
    fState.era
  );
  const nextBp = getEffectiveBlueprint(
    unit.factionId,
    bestEra,
    unit.slot,
    fState.researchedTechIds,
    fState.doctrine,
    fState.era
  );
  if (nextBp.name === currentBp.name && nextBp.attack <= currentBp.attack) {
    return null;
  }

  const baseGoldCost = Math.max(35, Math.round((nextBp.cost - currentBp.cost) * 1.15 + 25));
  const upgradeDiscPct = computeIdeologyBonuses(
    fState.ideology,
    fState.ideologyTenets
  ).militaryDiscountPct;
  const goldCost =
    upgradeDiscPct > 0
      ? Math.max(20, Math.round(baseGoldCost * (1 - upgradeDiscPct / 100)))
      : baseGoldCost;
  const tile = world.grid[unit.row]?.[unit.col];
  const inFriendlyCity = world.cities.some(
    (c) => c.owner === unit.factionId && c.col === unit.col && c.row === unit.row
  );
  const inFriendlyTerritory = Boolean(tile?.owner === unit.factionId || inFriendlyCity);

  let canUpgrade = true;
  let reason: string | undefined;
  if (!inFriendlyTerritory) {
    canUpgrade = false;
    reason = 'Move inside friendly territory to upgrade';
  } else if (unit.movesLeft <= 0 || unit.hasAttacked || unit.rooted) {
    canUpgrade = false;
    reason = 'Needs remaining actions this turn';
  } else if (fState.gold < goldCost) {
    canUpgrade = false;
    reason = `Requires ${goldCost} Gold`;
  }

  return {
    canUpgrade,
    reason,
    currentEra: currEra,
    nextEra: bestEra,
    currentTier: getUnitProgressionTier(currEra),
    nextTier: getUnitProgressionTier(bestEra),
    currentBp,
    nextBp,
    goldCost,
    inFriendlyTerritory,
  };
}

export function upgradeUnitToNextEra(
  world: WorldState,
  unit: UnitInstance
): {
  ok: boolean;
  reason?: string;
  oldName?: string;
  newName?: string;
  goldCost?: number;
  nextTier?: UnitProgressionTierDef;
} {
  const info = getUnitUpgradeInfo(world, unit);
  if (!info) {
    return { ok: false, reason: 'No Era upgrade available yet' };
  }
  if (!info.canUpgrade) {
    return { ok: false, reason: info.reason };
  }
  const fState = world.factions[unit.factionId];
  if (!fState) return { ok: false, reason: 'Invalid faction' };

  fState.gold -= info.goldCost;
  const oldMaxHp = Math.max(1, unit.maxHp);
  unit.era = info.nextEra;

  const promos = unit.promotions ?? [];
  const hasBattleHardened = promos.includes('battle_hardened');
  const hasIronGuard = promos.includes('iron_guard');
  const hasCover = promos.includes('cover');
  const hasPathfinder = promos.includes('pathfinder');

  const newMaxHp = info.nextBp.maxHp + (hasIronGuard ? 15 : 0) + (hasCover ? 15 : 0);
  unit.maxHp = newMaxHp;
  unit.hp = Math.min(newMaxHp, Math.max(1, Math.round((unit.hp / oldMaxHp) * newMaxHp) + 15));
  unit.attack = Math.round(
    info.nextBp.attack * (unit.atkTrainingMult ?? 1) * (hasBattleHardened ? 1.2 : 1)
  );
  unit.defense = Math.round(info.nextBp.defense * (hasIronGuard ? 1.25 : 1));
  unit.range = info.nextBp.range;
  unit.move = info.nextBp.move + (hasPathfinder ? 1 : 0);
  unit.movesLeft = 0;
  unit.hasAttacked = true;
  unit.isFortified = false;

  return {
    ok: true,
    oldName: info.currentBp.name,
    newName: info.nextBp.name,
    goldCost: info.goldCost,
    nextTier: info.nextTier,
  };
}

export function clearRogueCampIfPresent(
  world: WorldState,
  unit: UnitInstance
): { cleared: boolean; goldAwarded: number; col: number; row: number } | null {
  if (unit.isRogue || unit.hp <= 0) return null;
  const tile = world.grid[unit.row]?.[unit.col];
  if (!tile || !tile.rogueCamp) return null;

  tile.rogueCamp = null;
  const fState = world.factions[unit.factionId];
  if (fState) {
    fState.gold += 50;
  }
  return { cleared: true, goldAwarded: 50, col: unit.col, row: unit.row };
}

export function checkAndTriggerAncientRuin(
  world: WorldState,
  unit: UnitInstance
): RuinDiscoveryResult | null {
  if (unit.isRogue || unit.hp <= 0) return null;
  const tile = world.grid[unit.row]?.[unit.col];
  if (!tile || !tile.hasRuin) return null;

  tile.hasRuin = false;
  const fState = world.factions[unit.factionId];
  if (!fState) return null;

  const rewards: RuinRewardType[] = [
    'lost_treasury',
    'forgotten_scrolls',
    'wandering_artisan',
    'vantage_map',
  ];
  let chosen = rewards[Math.floor(Math.random() * rewards.length)];

  if (chosen === 'wandering_artisan') {
    const openHex = findOpenAdjacentHexForArtisan(world, unit.col, unit.row);
    if (openHex) {
      const builder = createUnitFromBlueprint(
        unit.factionId,
        'builder',
        openHex.col,
        openHex.row,
        fState.era,
        false,
        fState.researchedTechIds,
        null,
        fState.doctrine,
        fState.era,
        true
      );
      world.units.push(builder);
      return {
        rewardType: 'wandering_artisan',
        title: 'Wandering Artisan',
        description: 'A skilled Builder joins your empire on an adjacent hex!',
        col: unit.col,
        row: unit.row,
        factionId: unit.factionId,
        spawnedUnit: builder,
      };
    }
    chosen = 'lost_treasury';
  }

  if (chosen === 'lost_treasury') {
    fState.gold += 80;
    return {
      rewardType: 'lost_treasury',
      title: 'Lost Treasury',
      description: 'Recovered ancient bullion worth +80 Gold!',
      col: unit.col,
      row: unit.row,
      factionId: unit.factionId,
    };
  }

  if (chosen === 'forgotten_scrolls') {
    if (fState.activeTechId) {
      fState.activeTechProgress += 60;
      const node = getResolvedTechNode(fState.activeTechId, unit.factionId);
      if (node && fState.activeTechProgress >= node.scienceCost) {
        const overflow = fState.activeTechProgress - node.scienceCost;
        completeTechResearch(world, unit.factionId, fState.activeTechId, true);
        fState.science += overflow;
      }
    } else {
      fState.science += 60;
    }
    return {
      rewardType: 'forgotten_scrolls',
      title: 'Forgotten Scrolls',
      description: 'Deciphered lost arcana for +60 Science!',
      col: unit.col,
      row: unit.row,
      factionId: unit.factionId,
    };
  }

  // Vantage Map: Reveals Fog of War in a 5-hex radius
  const vis =
    world.visibility[unit.factionId] ?? recomputeFactionVisibility(world, unit.factionId);
  for (let r = 0; r < GRID_ROWS; r++) {
    for (let c = 0; c < GRID_COLS; c++) {
      if (hexDistance({ col: unit.col, row: unit.row }, { col: c, row: r }) <= 5) {
        vis[r][c] = 'visible';
      }
    }
  }
  syncAllDiscoveries(world);

  return {
    rewardType: 'vantage_map',
    title: 'Vantage Map',
    description: 'Ancient cartography revealed a 5-hex radius across the realm!',
    col: unit.col,
    row: unit.row,
    factionId: unit.factionId,
  };
}

function findOpenAdjacentHexForArtisan(
  world: WorldState,
  col: number,
  row: number
): { col: number; row: number } | null {
  const occupied = new Set(world.units.filter((u) => u.hp > 0).map((u) => hexKey(u.col, u.row)));
  for (const nb of getNeighbors(col, row)) {
    if (occupied.has(hexKey(nb.col, nb.row))) continue;
    const t = world.grid[nb.row]?.[nb.col];
    if (!t) continue;
    if (t.terrain !== 'mountain' && (t.terrain !== 'water' || t.hasBridge)) {
      return nb;
    }
  }
  return null;
}

export interface TradeDestinationOption {
  city: CityData;
  isDomestic: boolean;
  isNeutral: boolean;
  isNaval: boolean;
  hasDoctrineSynergy?: boolean;
  distance: number;
  diversityCount: number;
  diversityTags: string[];
  path: HexCoord[];
  goldPerTurn: number;
  sciencePerTurn: number;
  tradeScienceYield: number;
  targetSciencePerTurn: number;
  techDiffCount: number;
  senderAheadCount: number;
  foodPerTurn: number;
  productionPerTurn: number;
}

export function computeTradeScienceLeak(
  world: WorldState,
  senderId: FactionId,
  targetId: FactionId | null | undefined
): {
  techDiffCount: number;
  senderAheadCount: number;
  tradeScienceYield: number;
  targetSciencePerTurn: number;
} {
  if (!targetId || senderId === targetId) {
    return { techDiffCount: 0, senderAheadCount: 0, tradeScienceYield: 0, targetSciencePerTurn: 0 };
  }
  const senderTechs = new Set(world.factions[senderId]?.researchedTechIds ?? []);
  const targetTechs = new Set(world.factions[targetId]?.researchedTechIds ?? []);

  let techDiffCount = 0;
  targetTechs.forEach((tid) => {
    if (!senderTechs.has(tid)) techDiffCount += 1;
  });

  let senderAheadCount = 0;
  senderTechs.forEach((tid) => {
    if (!targetTechs.has(tid)) senderAheadCount += 1;
  });

  const tradeScienceYield = techDiffCount > 0 ? Math.max(1, Math.ceil(techDiffCount / 2)) : 0;
  const targetSciencePerTurn = senderAheadCount > 0 ? 1 : 0;

  return {
    techDiffCount,
    senderAheadCount,
    tradeScienceYield,
    targetSciencePerTurn,
  };
}

export function getTradeRouteForUnit(
  world: WorldState,
  unitId: string
): TradeRoute | null {
  if (!Array.isArray(world.tradeRoutes)) return null;
  return world.tradeRoutes.find((r) => r.unitId === unitId) ?? null;
}

export function cancelTradeRoute(world: WorldState, routeId: string): boolean {
  if (!Array.isArray(world.tradeRoutes)) return false;
  const idx = world.tradeRoutes.findIndex((r) => r.id === routeId);
  if (idx === -1) return false;
  const [removed] = world.tradeRoutes.splice(idx, 1);
  const unit = world.units.find((u) => u.id === removed.unitId);
  if (unit) {
    unit.activeTradeRouteId = null;
  }
  return true;
}

export function getOriginCityForTrader(
  world: WorldState,
  trader: UnitInstance
): CityData | null {
  if (trader.isRogue || !isTraderUnit(trader) || trader.hp <= 0) return null;
  const onCity = world.cities.find(
    (c) => c.owner === trader.factionId && c.col === trader.col && c.row === trader.row
  );
  if (onCity) return onCity;

  const activeRoute = getTradeRouteForUnit(world, trader.id);
  if (activeRoute) {
    const routeOrigin = world.cities.find(
      (c) => c.id === activeRoute.originCityId && c.owner === trader.factionId
    );
    if (routeOrigin) return routeOrigin;
  }

  const tile = world.grid[trader.row]?.[trader.col];
  if (tile?.owner === trader.factionId && tile.ownerCityId) {
    const territoryCity = world.cities.find(
      (c) => c.id === tile.ownerCityId && c.owner === trader.factionId
    );
    if (territoryCity) {
      if (trader.slot !== 'trade_ship' || isCityCoastal(world.grid, territoryCity)) {
        return territoryCity;
      }
    }
  }

  let bestCity: CityData | null = null;
  let bestDist = Infinity;
  for (const c of world.cities) {
    if (c.owner !== trader.factionId) continue;
    if (trader.slot === 'trade_ship' && !isCityCoastal(world.grid, c)) continue;
    const d = hexDistance(trader, c);
    if (d <= 2 && d < bestDist) {
      bestDist = d;
      bestCity = c;
    }
  }
  return bestCity;
}

function findTradePath(
  world: WorldState,
  originCity: CityData,
  destCity: CityData,
  traderSlot: 'caravan' | 'trade_ship',
  ownerFactionId: FactionId
): HexCoord[] | null {
  const fState = world.factions[ownerFactionId];
  const rangeBonus = fState?.doctrine
    ? computeDoctrineBonuses(fState.doctrine, fState.era).tradeRangeBonus
    : 0;
  const maxDist =
    (traderSlot === 'trade_ship' ? TRADE_SHIP_RANGE : CARAVAN_TRADE_RANGE) + rangeBonus;
  if (traderSlot === 'trade_ship') {
    if (!isCityCoastal(world.grid, originCity) || !isCityCoastal(world.grid, destCity)) {
      return null;
    }
  }

  const startKey = hexKey(originCity.col, originCity.row);
  const goalKey = hexKey(destCity.col, destCity.row);
  const visited = new Set<string>([startKey]);
  const parent = new Map<string, string>();
  const queue: { col: number; row: number; dist: number }[] = [
    { col: originCity.col, row: originCity.row, dist: 0 },
  ];

  while (queue.length > 0) {
    const curr = queue.shift()!;
    const currKey = hexKey(curr.col, curr.row);
    if (currKey === goalKey) {
      const path: HexCoord[] = [];
      let trace: string | undefined = goalKey;
      while (trace) {
        const [cStr, rStr] = trace.split(',');
        path.push({ col: Number(cStr), row: Number(rStr) });
        trace = parent.get(trace);
      }
      path.reverse();
      return path;
    }
    if (curr.dist >= maxDist) continue;

    const neighbors = getNeighbors(curr.col, curr.row);
    // Slightly prefer existing roads or open plains so caravans trace sensible corridors
    neighbors.sort((a, b) => {
      const ta = world.grid[a.row][a.col];
      const tb = world.grid[b.row][b.col];
      const ra = ta.hasRoad ? 0 : 1;
      const rb = tb.hasRoad ? 0 : 1;
      if (ra !== rb) return ra - rb;
      return hexDistance(a, destCity) - hexDistance(b, destCity);
    });

    for (const nb of neighbors) {
      const nbKey = hexKey(nb.col, nb.row);
      if (visited.has(nbKey)) continue;
      const tile = world.grid[nb.row][nb.col];

      if (nbKey !== goalKey) {
        if (
          tile.owner &&
          tile.owner !== ownerFactionId &&
          areFactionsAtWar(world.diplomacy, ownerFactionId, tile.owner)
        ) {
          continue;
        }
        if (traderSlot === 'trade_ship') {
          const passableWaterOrPort =
            tile.terrain === 'water' ||
            (tile.terrain === 'city' && isCityCoastal(world.grid, tile));
          if (!passableWaterOrPort) continue;
        } else {
          const passableLand =
            tile.terrain !== 'mountain' && (tile.terrain !== 'water' || Boolean(tile.hasBridge));
          if (!passableLand) continue;
        }
      }

      visited.add(nbKey);
      parent.set(nbKey, currKey);
      queue.push({ col: nb.col, row: nb.row, dist: curr.dist + 1 });
    }
  }

  return null;
}

function computeRouteDiversity(
  world: WorldState,
  originCity: CityData,
  destCity: CityData
): { count: number; tags: string[] } {
  const tags = new Set<string>();
  const scanCityArea = (city: CityData) => {
    const coords = [{ col: city.col, row: city.row }, ...getNeighbors(city.col, city.row)];
    for (const pt of coords) {
      const t = world.grid[pt.row]?.[pt.col];
      if (!t) continue;
      if (t.terrain === 'plains') tags.add('Plains Grain');
      else if (t.terrain === 'forest') tags.add('Sylvan Timber');
      else if (t.terrain === 'marsh') tags.add('Mire Herbs');
      else if (t.terrain === 'mountain') tags.add('Highland Ore');
      else if (t.terrain === 'water') tags.add('Waterway');

      if (t.improvement === 'farm') tags.add('Granary Farms');
      else if (t.improvement === 'mine') tags.add('Deep Mines');
      else if (t.improvement === 'mana_shrine') tags.add('Mana Crystals');
      if (t.hasBridge) tags.add('Bridge Tollway');
    }
  };

  scanCityArea(originCity);
  scanCityArea(destCity);
  const tagList = Array.from(tags);
  return { count: tagList.length, tags: tagList };
}

export function getValidTradeDestinations(
  world: WorldState,
  originCity: CityData,
  trader: UnitInstance,
  ignoreVisibility = false
): TradeDestinationOption[] {
  if (!isTraderUnit(trader) || originCity.owner !== trader.factionId) return [];
  const traderSlot = trader.slot as 'caravan' | 'trade_ship';
  const isNaval = traderSlot === 'trade_ship';
  const mult = isNaval ? 1.5 : 1.0;
  const traderState = world.factions[trader.factionId];
  const docBonuses = computeDoctrineBonuses(traderState?.doctrine, traderState?.era ?? 1);
  const yieldMult = mult * (1 + docBonuses.tradeYieldPct / 100);
  const fVis = world.visibility[trader.factionId];
  const results: TradeDestinationOption[] = [];

  for (const dest of world.cities) {
    if (dest.id === originCity.id) continue;
    if (dest.owner !== null && dest.owner !== originCity.owner) {
      if (areFactionsAtWar(world.diplomacy, trader.factionId, dest.owner)) continue;
      if (!ignoreVisibility && !getRelation(world, trader.factionId, dest.owner).discovered) {
        continue;
      }
    }
    if (!ignoreVisibility && fVis && fVis[dest.row]?.[dest.col] === 'unexplored') {
      continue;
    }

    const path = findTradePath(world, originCity, dest, traderSlot, trader.factionId);
    if (!path || path.length < 2) continue;

    const distance = path.length - 1;
    const diversity = computeRouteDiversity(world, originCity, dest);
    const isDomestic = dest.owner === originCity.owner;
    const isNeutral = dest.owner === null;

    let goldPerTurn = 0;
    let sciencePerTurn = 0;
    let tradeScienceYield = 0;
    let targetSciencePerTurn = 0;
    let techDiffCount = 0;
    let senderAheadCount = 0;
    let foodPerTurn = 0;
    let productionPerTurn = 0;
    let hasDoctrineSynergy = false;

    if (isDomestic) {
      foodPerTurn = Math.round((3 + Math.floor(distance / 2) + Math.floor(diversity.count / 3)) * yieldMult);
      productionPerTurn = Math.round((4 + Math.floor(distance * 0.8) + diversity.count) * yieldMult);
    } else if (isNeutral) {
      goldPerTurn = Math.round((8 + distance * 2 + diversity.count * 2) * yieldMult);
      sciencePerTurn = Math.round((2 + Math.floor(distance / 2) + Math.floor(diversity.count / 2)) * yieldMult);
    } else {
      goldPerTurn = Math.round((11 + distance * 2.5 + diversity.count * 2.5) * yieldMult);
      const baseForeignSci = Math.round((3 + Math.floor(distance * 0.5) + Math.floor(diversity.count / 2)) * yieldMult);
      const leak = computeTradeScienceLeak(world, trader.factionId, dest.owner);
      techDiffCount = leak.techDiffCount;
      senderAheadCount = leak.senderAheadCount;
      tradeScienceYield = leak.tradeScienceYield;
      targetSciencePerTurn = leak.targetSciencePerTurn;
      sciencePerTurn = baseForeignSci + tradeScienceYield;
      const destState = dest.owner ? world.factions[dest.owner] : null;
      if (getDoctrineAlignment(traderState?.doctrine, destState?.doctrine) === 'same') {
        goldPerTurn = Math.round(goldPerTurn * 1.35);
        sciencePerTurn = Math.round(sciencePerTurn * 1.35);
        hasDoctrineSynergy = true;
      }
    }

    if (docBonuses.tradeRouteExtraProd > 0) {
      productionPerTurn += docBonuses.tradeRouteExtraProd;
    }

    const wBonuses = computeFactionWonderBonuses(world.wonders, trader.factionId);
    if (wBonuses.tradeGoldMult > 0 && goldPerTurn > 0) {
      goldPerTurn = Math.round(goldPerTurn * (1 + wBonuses.tradeGoldMult));
    }

    results.push({
      city: dest,
      isDomestic,
      isNeutral,
      isNaval,
      hasDoctrineSynergy,
      distance,
      diversityCount: diversity.count,
      diversityTags: diversity.tags,
      path,
      goldPerTurn,
      sciencePerTurn,
      tradeScienceYield,
      targetSciencePerTurn,
      techDiffCount,
      senderAheadCount,
      foodPerTurn,
      productionPerTurn,
    });
  }

  results.sort((a, b) => {
    const scoreA = a.goldPerTurn + a.sciencePerTurn * 1.4 + a.foodPerTurn * 1.2 + a.productionPerTurn;
    const scoreB = b.goldPerTurn + b.sciencePerTurn * 1.4 + b.foodPerTurn * 1.2 + b.productionPerTurn;
    return scoreB - scoreA;
  });

  return results;
}

export function establishTradeRoute(
  world: WorldState,
  trader: UnitInstance,
  originCity: CityData,
  destCityId: string
): TradeRoute | null {
  if (trader.hp <= 0 || trader.rooted || trader.hasAttacked) return null;
  if (!Array.isArray(world.tradeRoutes)) world.tradeRoutes = [];
  const candidates = getValidTradeDestinations(world, originCity, trader, true);
  const chosen = candidates.find((c) => c.city.id === destCityId);
  if (!chosen) return null;

  const existing = getTradeRouteForUnit(world, trader.id);
  if (existing) {
    cancelTradeRoute(world, existing.id);
  }

  // Locate closest waypoint index matching trader's current hex
  let startIdx = 0;
  let minD = Infinity;
  for (let i = 0; i < chosen.path.length; i++) {
    const d = hexDistance(trader, chosen.path[i]);
    if (d < minD) {
      minD = d;
      startIdx = i;
    }
  }

  const route: TradeRoute = {
    id: nextId('route'),
    owner: trader.factionId,
    unitId: trader.id,
    originCityId: originCity.id,
    destCityId: chosen.city.id,
    isNaval: chosen.isNaval,
    isDomestic: chosen.isDomestic,
    path: chosen.path,
    pathIndex: startIdx,
    direction: startIdx >= chosen.path.length - 1 ? -1 : 1,
    goldPerTurn: chosen.goldPerTurn,
    sciencePerTurn: chosen.sciencePerTurn,
    tradeScienceYield: chosen.tradeScienceYield,
    targetSciencePerTurn: chosen.targetSciencePerTurn,
    techDiffCount: chosen.techDiffCount,
    senderAheadCount: chosen.senderAheadCount,
    foodPerTurn: chosen.foodPerTurn,
    productionPerTurn: chosen.productionPerTurn,
    distance: chosen.distance,
    diversityCount: chosen.diversityCount,
    establishedTurn: world.turn,
  };

  world.tradeRoutes.push(route);
  trader.activeTradeRouteId = route.id;
  trader.movesLeft = 0;
  trader.hasAttacked = true;
  return route;
}

function grantSoulOssuaryHarvest(world: WorldState, deadCol: number, deadRow: number): { col: number; row: number } | null {
  const ossuaryCity = world.cities.find(
    (c) =>
      c.owner === 'necropolis' &&
      c.building === 'soul_ossuary' &&
      hexDistance({ col: c.col, row: c.row }, { col: deadCol, row: deadRow }) <= 3
  );
  if (!ossuaryCity) return null;

  const necState = world.factions.necropolis;
  if (!necState || necState.isEliminated) return null;

  necState.gold += 12;
  if (necState.activeTechId) {
    necState.activeTechProgress += 10;
    const node = getResolvedTechNode(necState.activeTechId, 'necropolis');
    if (node && necState.activeTechProgress >= node.scienceCost) {
      const overflow = necState.activeTechProgress - node.scienceCost;
      completeTechResearch(world, 'necropolis', necState.activeTechId, true);
      necState.science += overflow;
    }
  } else {
    necState.science += 10;
  }

  return { col: ossuaryCity.col, row: ossuaryCity.row };
}

function findOpenAdjacentHex(
  world: WorldState,
  col: number,
  row: number
): { col: number; row: number } | null {
  const occupied = new Set(world.units.filter((u) => u.hp > 0).map((u) => hexKey(u.col, u.row)));
  if (!occupied.has(hexKey(col, row))) {
    return { col, row };
  }
  for (const nb of getNeighbors(col, row)) {
    if (occupied.has(hexKey(nb.col, nb.row))) continue;
    const tile = world.grid[nb.row][nb.col];
    if (tile.terrain !== 'mountain' && (tile.terrain !== 'water' || tile.hasBridge)) {
      return nb;
    }
  }
  return null;
}

registerCombatWorldHooks({
  awardUnitXp,
  grantSoulOssuaryHarvest,
  createUnitFromBlueprint,
  findOpenAdjacentHex,
  clearRogueCampIfPresent,
  checkAndTriggerAncientRuin,
  transferCityTerritoryOwnership,
  completeTechResearch,
  getTradeRouteForUnit,
  cancelTradeRoute,
  recordCityCaptureWarmonger,
});

export interface TradeMarchEvent {
  unit: UnitInstance;
  fromCol: number;
  fromRow: number;
  toCol: number;
  toRow: number;
  roadsBuilt: HexCoord[];
}

export interface TurnStartOutcome {
  healedUnits: UnitInstance[];
  completedTechName: string | null;
  eraAdvancedTo: Era | null;
  ascensionCompletedNow: boolean;
  grewCities: { city: CityData; claimedHex: { col: number; row: number } | null }[];
  tradeMarches: TradeMarchEvent[];
  wonderAnnouncements: GlobalAnnouncement[];
  rebelAnnouncements: GlobalAnnouncement[];
  rebelSpawns: UnitInstance[];
  goldenAgeStarted: boolean;
  goldenAgeTurnsRemaining: number;
}

function findRebelSpawnTilesNearCity(
  world: WorldState,
  targetCity: CityData,
  count: number
): HexCoord[] {
  const occupied = new Set(world.units.filter((u) => u.hp > 0).map((u) => hexKey(u.col, u.row)));
  const cityCoords = new Set(world.cities.map((c) => hexKey(c.col, c.row)));
  const unownedResults: HexCoord[] = [];
  const fallbackResults: HexCoord[] = [];

  for (let radius = 1; radius <= 3; radius++) {
    for (let r = 0; r < GRID_ROWS; r++) {
      for (let c = 0; c < GRID_COLS; c++) {
        if (hexDistance({ col: c, row: r }, targetCity) !== radius) continue;
        const k = hexKey(c, r);
        if (occupied.has(k) || cityCoords.has(k)) continue;
        const t = world.grid[r][c];
        if (!t || t.terrain === 'mountain' || (t.terrain === 'water' && !t.hasBridge)) continue;
        if (!t.owner) {
          unownedResults.push({ col: c, row: r });
        } else if (radius <= 2) {
          fallbackResults.push({ col: c, row: r });
        }
      }
    }
    if (unownedResults.length >= count) break;
  }

  const chosen: HexCoord[] = [];
  for (const pos of [...unownedResults, ...fallbackResults]) {
    if (!chosen.some((p) => p.col === pos.col && p.row === pos.row)) {
      chosen.push(pos);
      if (chosen.length >= count) break;
    }
  }
  return chosen;
}

export function startFactionTurn(
  world: WorldState,
  factionId: FactionId
): TurnStartOutcome {
  const healedUnits: UnitInstance[] = [];
  const grewCities: { city: CityData; claimedHex: { col: number; row: number } | null }[] = [];
  const tradeMarches: TradeMarchEvent[] = [];
  const wonderAnnouncements: GlobalAnnouncement[] = [];
  const rebelAnnouncements: GlobalAnnouncement[] = [];
  const rebelSpawns: UnitInstance[] = [];
  const fState = world.factions[factionId];

  // Natural Warmonger decay (-2 per turn)
  if ((fState.warmongerPenalty ?? 0) > 0) {
    fState.warmongerPenalty = Math.max(0, (fState.warmongerPenalty ?? 0) - 2);
  }

  // Progress active World Wonders in owned cities first so new Wonder yields apply immediately on completion
  for (const c of world.cities) {
    if (c.owner === factionId && c.activeWonder) {
      c.activeWonder.turnsDone += 1;
      if (c.activeWonder.turnsDone >= c.activeWonder.turnsRequired) {
        const anns = completeWonderForCity(world, c);
        wonderAnnouncements.push(...anns);
      }
    }
  }

  // Validate active Trade Routes & refresh International Science Leak values
  if (!Array.isArray(world.tradeRoutes)) world.tradeRoutes = [];
  const deadRoutes: string[] = [];
  for (const r of world.tradeRoutes) {
    if (r.owner !== factionId) continue;
    const tUnit = world.units.find((u) => u.id === r.unitId && u.hp > 0 && u.factionId === factionId);
    const origin = world.cities.find((c) => c.id === r.originCityId && c.owner === factionId);
    const dest = world.cities.find((c) => c.id === r.destCityId);
    const destAtWar = Boolean(
      dest?.owner && dest.owner !== factionId && areFactionsAtWar(world.diplomacy, factionId, dest.owner)
    );
    if (!tUnit || !origin || !dest || destAtWar) {
      deadRoutes.push(r.id);
      continue;
    }
    if (!r.isDomestic && dest.owner && dest.owner !== factionId) {
      const prevLeak = r.tradeScienceYield ?? 0;
      const leak = computeTradeScienceLeak(world, factionId, dest.owner);
      const baseSci = Math.max(0, r.sciencePerTurn - prevLeak);
      r.tradeScienceYield = leak.tradeScienceYield;
      r.targetSciencePerTurn = leak.targetSciencePerTurn;
      r.techDiffCount = leak.techDiffCount;
      r.senderAheadCount = leak.senderAheadCount;
      r.sciencePerTurn = baseSci + leak.tradeScienceYield;
    }
  }
  for (const rid of deadRoutes) {
    cancelTradeRoute(world, rid);
  }

  // Progress Empire Happiness & Golden Age state before computing yields
  const hapBefore = getFactionHappinessSummary(world, factionId);
  const ideoBonuses = computeIdeologyBonuses(fState.ideology, fState.ideologyTenets);
  let goldenAgeStarted = false;
  if ((fState.goldenAgeTurns ?? 0) > 0) {
    fState.goldenAgeTurns = Math.max(0, (fState.goldenAgeTurns ?? 0) - 1);
  } else if (hapBefore.netHappiness > 0 && world.cities.some((c) => c.owner === factionId)) {
    const gaGain = Math.round(
      hapBefore.netHappiness * (1 + ideoBonuses.goldenAgeGainPct / 100)
    );
    fState.goldenAgePoints = (fState.goldenAgePoints ?? 0) + gaGain;
    if (fState.goldenAgePoints >= GOLDEN_AGE_TARGET_POINTS) {
      fState.goldenAgePoints -= GOLDEN_AGE_TARGET_POINTS;
      fState.goldenAgeTurns = GOLDEN_AGE_DURATION_TURNS;
      goldenAgeStarted = true;
    }
  }

  const docBonuses = computeDoctrineBonuses(fState.doctrine, fState.era);
  const income = getFactionIncome(world, factionId);
  fState.gold += income.gold;

  // Apply Production bonuses toward Arcane Ascension Monument if building in a Domestic-boosted city
  if (fState.ascensionCityId && !fState.ascensionCompleted) {
    const monCity = world.cities.find(
      (c) => c.id === fState.ascensionCityId && c.owner === factionId
    );
    if (monCity) {
      const prodBonus = getCityProductionBonus(
        monCity,
        world.tradeRoutes,
        fState,
        world.grid,
        hapBefore
      );
      if (prodBonus > 0) {
        fState.ascensionProgress += Math.ceil(prodBonus * 0.5);
      }
    }
  }

  // Channel Science into Arcane Ascension Monument if active, otherwise active Tech research
  let completedTechName: string | null = null;
  let eraAdvancedTo: Era | null = null;
  let ascensionCompletedNow = false;
  let scienceAvailableForTech = income.science;

  if (fState.ascensionCityId && !fState.ascensionCompleted) {
    const monCity = world.cities.find(
      (c) => c.id === fState.ascensionCityId && c.owner === factionId
    );
    if (!monCity) {
      fState.ascensionCityId = null;
      fState.ascensionProgress = 0;
    } else {
      const ascGain =
        docBonuses.ascensionSpeedPct > 0
          ? Math.round(scienceAvailableForTech * (1 + docBonuses.ascensionSpeedPct / 100))
          : scienceAvailableForTech;
      fState.ascensionProgress += ascGain;
      if (fState.ascensionProgress >= ASCENSION_SCIENCE_COST) {
        scienceAvailableForTech = Math.max(0, fState.ascensionProgress - ASCENSION_SCIENCE_COST);
        fState.ascensionProgress = ASCENSION_SCIENCE_COST;
        fState.ascensionCompleted = true;
        ascensionCompletedNow = true;
      } else {
        scienceAvailableForTech = 0;
      }
    }
  }

  if (scienceAvailableForTech > 0) {
    if (fState.activeTechId) {
      fState.activeTechProgress += scienceAvailableForTech;
      const node = getResolvedTechNode(fState.activeTechId, factionId);
      if (node && fState.activeTechProgress >= node.scienceCost) {
        const overflow = fState.activeTechProgress - node.scienceCost;
        const res = completeTechResearch(world, factionId, fState.activeTechId, true);
        fState.science += overflow;
        completedTechName = res.techName;
        eraAdvancedTo = res.eraAdvancedTo;
      }
    } else {
      fState.science += scienceAvailableForTech;
    }
  }

  const bonuses = computeTechBonuses(factionId, fState.researchedTechIds);
  const cityHealPerTurn =
    12 + Math.round(((bonuses.cityDefensePct + docBonuses.cityDefensePct) / 100) * 20);
  const garrisonHealPerTurn = 15 + bonuses.turnHealBonus;

  const hapNow = getFactionHappinessSummary(world, factionId);
  const cityByPos = new Map<string, CityData>();
  const spawningHives: CityData[] = [];
  for (const c of world.cities) {
    if (c.owner === factionId) {
      const cOut = getCityOutput(
        c,
        factionId,
        world.grid,
        world.cities,
        world.tradeRoutes,
        fState,
        world.wonders,
        hapNow
      );
      const prodRepair = cOut.production > 0 ? Math.ceil(cOut.production * 0.5) : 0;
      c.hp = Math.min(c.maxHp, c.hp + cityHealPerTurn + prodRepair);
      cityByPos.set(hexKey(c.col, c.row), c);
      if (c.building === 'spawning_hive') {
        spawningHives.push(c);
      }

      // Accumulate Food & Population Growth
      c.food = (c.food ?? 0) + cOut.food;
      c.foodNeeded = c.foodNeeded ?? getFoodNeededForPop(c.population ?? 1);
      let didGrow = false;
      while (c.food >= c.foodNeeded) {
        c.food -= c.foodNeeded;
        c.population = (c.population ?? 1) + 1;
        c.foodNeeded = getFoodNeededForPop(c.population);
        didGrow = true;
      }

      // Accumulate Resource-Based Cultural Border Expansion (scaled by Food, Gold, and Science output)
      const borderGain = getCityBorderGain(cOut);
      c.borderProgress = (c.borderProgress ?? 0) + borderGain;
      c.borderNeeded = c.borderNeeded ?? 45;
      let claimedHex: { col: number; row: number } | null = null;
      while (c.borderProgress >= c.borderNeeded) {
        c.borderProgress -= c.borderNeeded;
        const claimed = claimNextBorderHexForCity(world, c);
        c.borderNeeded += 25;
        if (claimed) {
          claimedHex = claimed;
        }
      }

      if (didGrow || claimedHex) {
        resolveCityWorkedTiles(world, c);
        grewCities.push({ city: c, claimedHex });
      }
    }
  }

  const paladins: { col: number; row: number; healAura: number; id: string }[] = [];
  const medics: { col: number; row: number; id: string }[] = [];
  for (const u of world.units) {
    if (u.isRogue || u.factionId !== factionId || u.hp <= 0) continue;
    const bp = getEffectiveBlueprint(
      factionId,
      u.era ?? fState.era,
      u.slot,
      fState.researchedTechIds,
      fState.doctrine,
      fState.era
    );
    if (bp.healAura) {
      paladins.push({ col: u.col, row: u.row, healAura: bp.healAura, id: u.id });
    }
    if ((u.promotions ?? []).includes('medic')) {
      medics.push({ col: u.col, row: u.row, id: u.id });
    }
  }

  const activeRouteUnitIds = new Set(
    world.tradeRoutes.filter((r) => r.owner === factionId).map((r) => r.unitId)
  );

  for (const u of world.units) {
    if (u.isRogue || u.factionId !== factionId || u.hp <= 0) continue;
    u.movesLeft = u.rooted || activeRouteUnitIds.has(u.id) ? 0 : u.move;
    u.hasAttacked = false;
    u.hasSkipped = false;
    if ((u.abilityCooldown ?? 0) > 0) {
      u.abilityCooldown = Math.max(0, (u.abilityCooldown ?? 0) - 1);
    }

    let heal = bonuses.turnHealBonus;
    if (factionId === 'devourer') {
      heal += 15;
    }
    if (cityByPos.has(hexKey(u.col, u.row))) {
      heal += garrisonHealPerTurn;
    }
    if (
      docBonuses.friendlyHealBonus > 0 &&
      (world.grid[u.row]?.[u.col]?.owner === factionId || cityByPos.has(hexKey(u.col, u.row)))
    ) {
      heal += docBonuses.friendlyHealBonus;
    }
    if (
      spawningHives.some(
        (hc) => hexDistance({ col: hc.col, row: hc.row }, { col: u.col, row: u.row }) <= 1
      )
    ) {
      heal += 10;
    }
    for (const pal of paladins) {
      if (pal.id !== u.id && hexDistance({ col: pal.col, row: pal.row }, { col: u.col, row: u.row }) <= 1) {
        heal += pal.healAura;
      }
    }
    if (
      medics.some(
        (med) => hexDistance({ col: med.col, row: med.row }, { col: u.col, row: u.row }) <= 1
      )
    ) {
      heal += 10;
    }

    if (heal > 0 && u.hp < u.maxHp) {
      u.hp = Math.min(u.maxHp, u.hp + heal);
      healedUnits.push(u);
    }
  }

  // Advance physical Caravan & Trade Ship units along active Trade Routes (roads are built manually by Workers)
  for (const route of world.tradeRoutes) {
    if (route.owner !== factionId || route.path.length < 2) continue;
    const trader = world.units.find((u) => u.id === route.unitId && u.hp > 0);
    if (!trader || trader.rooted) continue;

    const fromCol = trader.col;
    const fromRow = trader.row;
    const roadsBuilt: HexCoord[] = [];

    const steps = trader.move;
    for (let s = 0; s < steps; s++) {
      let nextIdx = route.pathIndex + route.direction;
      if (nextIdx >= route.path.length) {
        route.direction = -1;
        nextIdx = Math.max(0, route.path.length - 2);
      } else if (nextIdx < 0) {
        route.direction = 1;
        nextIdx = Math.min(route.path.length - 1, 1);
      }

      const nextCoord = route.path[nextIdx];
      const blockedByHostile = world.units.some(
        (other) =>
          other.hp > 0 &&
          other.id !== trader.id &&
          other.col === nextCoord.col &&
          other.row === nextCoord.row &&
          areUnitsHostile(world.diplomacy, trader, other)
      );
      if (blockedByHostile) {
        break;
      }

      route.pathIndex = nextIdx;
      trader.col = nextCoord.col;
      trader.row = nextCoord.row;
    }

    if (trader.col !== fromCol || trader.row !== fromRow) {
      tradeMarches.push({
        unit: trader,
        fromCol,
        fromRow,
        toCol: trader.col,
        toRow: trader.row,
        roadsBuilt,
      });
    }
  }

  // Tier 3 Unhappiness Revolt (-20 or lower): every 4 turns, 50% chance to spawn 1-2 hostile Rebel units
  if (hapNow.rebelRisk && world.turn % 4 === 0 && Math.random() < 0.5) {
    const ownedCitiesNow = world.cities.filter((c) => c.owner === factionId);
    if (ownedCitiesNow.length > 0) {
      const targetCity =
        ownedCitiesNow.find((c) => isCityOccupiedUnpacified(c, factionId)) ??
        ownedCitiesNow.find((c) => c.isCapital) ??
        [...ownedCitiesNow].sort((a, b) => (b.population ?? 1) - (a.population ?? 1))[0];
      const spawnQty = Math.random() < 0.5 ? 1 : 2;
      const spots = findRebelSpawnTilesNearCity(world, targetCity, spawnQty);
      for (const spot of spots) {
        const rebel = createRogueBanditUnit(spot.col, spot.row, world.turn, true);
        rebel.movesLeft = 0;
        rebel.hasAttacked = true;
        world.units.push(rebel);
        rebelSpawns.push(rebel);
      }
      if (rebelSpawns.length > 0) {
        rebelAnnouncements.push({
          id: nextId('news'),
          kind: 'rebel_uprising',
          title: `${FACTIONS[factionId].name} Faces Civil Revolt!`,
          subtitle: `${rebelSpawns.length} hostile Rebel Insurgent${rebelSpawns.length > 1 ? 's' : ''} rose near ${targetCity.name} (${hapNow.netHappiness} Happiness).`,
          factionId,
          col: rebelSpawns[0].col,
          row: rebelSpawns[0].row,
          turn: world.turn,
        });
      }
    }
  }

  return {
    healedUnits,
    completedTechName,
    eraAdvancedTo,
    ascensionCompletedNow,
    grewCities,
    tradeMarches,
    wonderAnnouncements,
    rebelAnnouncements,
    rebelSpawns,
    goldenAgeStarted,
    goldenAgeTurnsRemaining: fState.goldenAgeTurns ?? 0,
  };
}

export function endFactionTurn(world: WorldState, factionId: FactionId) {
  for (const u of world.units) {
    if (!u.isRogue && u.factionId === factionId && u.rooted) {
      u.rooted = false;
    }
  }
}

export interface FactionScoreBreakdown {
  citiesCount: number;
  totalPopulation: number;
  techsCount: number;
  militaryPower: number;
  wondersCount: number;
  wondersScore: number;
  riftsDestroyed: number;
  riftsScore: number;
  totalScore: number;
}

export function getFactionScoreBreakdown(
  world: WorldState,
  factionId: FactionId
): FactionScoreBreakdown {
  const fState = world.factions[factionId];
  if (!fState || fState.isEliminated) {
    return {
      citiesCount: 0,
      totalPopulation: 0,
      techsCount: fState?.researchedTechIds.length ?? 0,
      militaryPower: 0,
      wondersCount: 0,
      wondersScore: 0,
      riftsDestroyed: 0,
      riftsScore: 0,
      totalScore: 0,
    };
  }
  const ownedCities = world.cities.filter((c) => c.owner === factionId);
  const citiesCount = ownedCities.length;
  const totalPopulation = ownedCities.reduce((sum, c) => sum + (c.population ?? 1), 0);
  const techsCount = fState.researchedTechIds.length;
  const militaryPower = getFactionMilitaryStrength(world, factionId);
  const wBonuses = computeFactionWonderBonuses(world.wonders, factionId);
  const riftsDestroyed = fState.riftsDestroyed ?? 0;
  const riftsScore = riftsDestroyed * RIFT_DESTROY_SCORE;
  const totalScore =
    citiesCount * 100 +
    totalPopulation * 25 +
    techsCount * 30 +
    militaryPower +
    wBonuses.wonderScore +
    riftsScore;

  return {
    citiesCount,
    totalPopulation,
    techsCount,
    militaryPower,
    wondersCount: wBonuses.wonderCount,
    wondersScore: wBonuses.wonderScore,
    riftsDestroyed,
    riftsScore,
    totalScore,
  };
}

export function evaluateVictoryConditions(world: WorldState): VictoryOutcome | null {
  const activeIds: FactionId[] = [world.playerFaction, ...world.aiFactions];
  const aliveIds = activeIds.filter((fid) => !world.factions[fid]?.isEliminated);

  // Check if any active non-eliminated realm is still nomadic (has Settlers but no cities yet)
  const anyAliveNomadic = aliveIds.some(
    (fid) =>
      !world.cities.some((c) => c.owner === fid) &&
      world.units.some((u) => !u.isRogue && u.factionId === fid && u.hp > 0 && u.slot === 'settler')
  );

  // 1. Domination Victory: All founded capitals controlled by 1 faction, or last surviving empire
  const startingCapitals = world.cities.filter((c) => c.isCapital);
  for (const fid of aliveIds) {
    if (
      startingCapitals.length >= 2 &&
      !anyAliveNomadic &&
      startingCapitals.every((cap) => cap.owner === fid)
    ) {
      const fName = FACTIONS[fid].name;
      const isPlayer = fid === world.playerFaction;
      return {
        outcome: isPlayer ? 'VICTORY' : 'DEFEAT',
        victoryType: 'domination',
        winnerFaction: fid,
        reason: isPlayer
          ? `${fName} seized every capital across Thalmorin.`
          : `${fName} conquered all capitals of Thalmorin.`,
      };
    }
  }

  if (aliveIds.length === 1) {
    const soleFid = aliveIds[0];
    const fName = FACTIONS[soleFid].name;
    const isPlayer = soleFid === world.playerFaction;
    return {
      outcome: isPlayer ? 'VICTORY' : 'DEFEAT',
      victoryType: 'domination',
      winnerFaction: soleFid,
      reason: isPlayer
        ? `${fName} stands as the sole surviving empire in Thalmorin.`
        : `${fName} stands as the last surviving empire in Thalmorin.`,
    };
  }

  // 2. Science Victory: Arcane Ascension Monument completed
  for (const fid of aliveIds) {
    if (world.factions[fid].ascensionCompleted) {
      const fName = FACTIONS[fid].name;
      const isPlayer = fid === world.playerFaction;
      return {
        outcome: isPlayer ? 'VICTORY' : 'DEFEAT',
        victoryType: 'science',
        winnerFaction: fid,
        reason: isPlayer
          ? `${fName} completed the Arcane Ascension Monument and transcended the mortal age.`
          : `${fName} completed the Arcane Ascension Monument before your realm.`,
      };
    }
  }

  // 3. Economic Victory: 2,500+ Gold in treasury AND +150+ Gold/turn net income
  for (const fid of aliveIds) {
    const fState = world.factions[fid];
    const income = getFactionIncome(world, fid);
    if (fState.gold >= ECONOMIC_VICTORY_GOLD && income.gold >= ECONOMIC_VICTORY_INCOME) {
      const fName = FACTIONS[fid].name;
      const isPlayer = fid === world.playerFaction;
      return {
        outcome: isPlayer ? 'VICTORY' : 'DEFEAT',
        victoryType: 'economic',
        winnerFaction: fid,
        reason: isPlayer
          ? `${fName} amassed ${fState.gold.toLocaleString()} Gold with +${income.gold}/turn net income.`
          : `${fName} achieved Golden Hegemony (${fState.gold.toLocaleString()}G & +${income.gold}/turn).`,
      };
    }
  }

  // 4. Player Defeat: Lost all cities and has no live Settler left
  const playerHasCity = world.cities.some((c) => c.owner === world.playerFaction);
  const playerHasSettler = world.units.some(
    (u) => !u.isRogue && u.factionId === world.playerFaction && u.hp > 0 && u.slot === 'settler'
  );
  if (world.factions[world.playerFaction].isEliminated || (!playerHasCity && !playerHasSettler)) {
    return {
      outcome: 'DEFEAT',
      victoryType: 'eliminated',
      winnerFaction: null,
      reason: `${FACTIONS[world.playerFaction].name} has lost all of its strongholds and settlers.`,
    };
  }

  return null;
}

export function pruneDeadAndCheckVictory(world: WorldState): 'PLAYING' | 'VICTORY' | 'DEFEAT' {
  world.units = world.units.filter((u) => u.hp > 0);
  if (!Array.isArray(world.tradeRoutes)) {
    world.tradeRoutes = [];
  } else {
    const aliveIdsSet = new Set(world.units.map((u) => u.id));
    world.tradeRoutes = world.tradeRoutes.filter((r) => aliveIdsSet.has(r.unitId));
  }

  const activeIds: FactionId[] = [world.playerFaction, ...world.aiFactions];
  for (const fid of activeIds) {
    const hasCity = world.cities.some((c) => c.owner === fid);
    const hasUnit = world.units.some((u) => !u.isRogue && u.factionId === fid && u.hp > 0);
    if (!hasCity && !hasUnit) {
      world.factions[fid].isEliminated = true;
    }
  }

  if (world.sandboxContinued) {
    return 'PLAYING';
  }

  const victory = evaluateVictoryConditions(world);
  if (victory) {
    world.victoryResult = victory;
    return victory.outcome;
  }

  return 'PLAYING';
}

export function getCityGoldUpgradeCost(city: CityData): number {
  return 45 + (city.goldLevel - 1) * 35;
}

export function getCityDefenseUpgradeCost(city: CityData): number {
  return 45 + (city.defenseLevel - 1) * 35;
}

export function getFactionSummaryText(factionId: FactionId): string {
  return FACTIONS[factionId].traitDescription;
}

export function recomputeFactionVisibility(world: WorldState, factionId: FactionId): VisibilityState[][] {
  let vis = world.visibility[factionId];
  if (!vis) {
    vis = Array.from({ length: GRID_ROWS }, () =>
      Array.from({ length: GRID_COLS }, (): VisibilityState => 'unexplored')
    );
    world.visibility[factionId] = vis;
  }

  for (let r = 0; r < GRID_ROWS; r++) {
    for (let c = 0; c < GRID_COLS; c++) {
      if (vis[r][c] === 'visible') {
        vis[r][c] = 'explored';
      }
    }
  }

  const revealRadius = (centerCol: number, centerRow: number, radius: number) => {
    const minR = Math.max(0, centerRow - radius);
    const maxR = Math.min(GRID_ROWS - 1, centerRow + radius);
    const minC = Math.max(0, centerCol - radius);
    const maxC = Math.min(GRID_COLS - 1, centerCol + radius);
    for (let r = minR; r <= maxR; r++) {
      for (let c = minC; c <= maxC; c++) {
        if (hexDistance({ col: centerCol, row: centerRow }, { col: c, row: r }) <= radius) {
          vis[r][c] = 'visible';
        }
      }
    }
  };

  const wSightBonus = computeFactionWonderBonuses(world.wonders, factionId).sightBonus;

  for (const city of world.cities) {
    if (city.owner === factionId) {
      revealRadius(city.col, city.row, 3 + wSightBonus);
    }
  }

  for (const u of world.units) {
    if (!u.isRogue && u.factionId === factionId && u.hp > 0) {
      const tile = world.grid[u.row]?.[u.col];
      const sightRadius = (tile?.terrain === 'mountain' ? 3 : 2) + wSightBonus;
      revealRadius(u.col, u.row, sightRadius);
    }
  }

  // Keep live Abyssal Rift tiles at least explored so realms can track active threats
  if (world.crisis?.triggered && !world.crisis.resolved) {
    for (const p of world.crisis.portals) {
      if (p.hp > 0 && vis[p.row]?.[p.col] === 'unexplored') {
        vis[p.row][p.col] = 'explored';
      }
    }
  }

  return vis;
}

export function getPlayerVisibility(world: WorldState): VisibilityState[][] {
  return world.visibility[world.playerFaction] ?? recomputeFactionVisibility(world, world.playerFaction);
}

export function getRelation(
  world: WorldState,
  a: FactionId,
  b: FactionId
): DiplomacyRelation {
  const key = getDiplomacyKey(a, b);
  if (!world.diplomacy[key]) {
    world.diplomacy[key] = {
      status: 'peace',
      discovered: false,
      warStartTurn: null,
      peaceSignedTurn: null,
      openBorders: false,
      trespassPenalty: 0,
    };
  }
  return world.diplomacy[key];
}

export function commitBorderTrespass(
  world: WorldState,
  trespasser: FactionId,
  victim: FactionId
): { warDeclared: boolean; penaltyAdded: number } {
  const rel = getRelation(world, trespasser, victim);
  rel.discovered = true;
  rel.trespassPenalty = (rel.trespassPenalty ?? 0) + 40;
  const warDeclared = declareWarBetween(world, trespasser, victim);
  return { warDeclared, penaltyAdded: 40 };
}

/**
 * Checks whether any active faction spots an undiscovered rival's unit or city.
 * Returns any newly discovered AI factions for the player so First Contact modals can appear.
 */
export function syncAllDiscoveries(world: WorldState): FactionId[] {
  const activeIds: FactionId[] = [world.playerFaction, ...world.aiFactions].filter(
    (fid) => !world.factions[fid]?.isEliminated
  );
  const newlyDiscoveredForPlayer: FactionId[] = [];

  for (let i = 0; i < activeIds.length; i++) {
    for (let j = i + 1; j < activeIds.length; j++) {
      const a = activeIds[i];
      const b = activeIds[j];
      const rel = getRelation(world, a, b);
      if (rel.discovered) continue;

      const visA = world.visibility[a];
      const visB = world.visibility[b];
      const aSpotsB = Boolean(
        visA &&
          (world.units.some(
            (u) => !u.isRogue && u.hp > 0 && u.factionId === b && visA[u.row]?.[u.col] === 'visible'
          ) ||
            world.cities.some((c) => c.owner === b && visA[c.row]?.[c.col] === 'visible'))
      );
      const bSpotsA = Boolean(
        visB &&
          (world.units.some(
            (u) => !u.isRogue && u.hp > 0 && u.factionId === a && visB[u.row]?.[u.col] === 'visible'
          ) ||
            world.cities.some((c) => c.owner === a && visB[c.row]?.[c.col] === 'visible'))
      );

      if (aSpotsB || bSpotsA) {
        rel.discovered = true;
        if (a === world.playerFaction) {
          newlyDiscoveredForPlayer.push(b);
        } else if (b === world.playerFaction) {
          newlyDiscoveredForPlayer.push(a);
        }
      }
    }
  }

  return newlyDiscoveredForPlayer;
}

export function getWarmongerThreatLabel(penalty: number): {
  label: 'None' | 'Low' | 'Moderate' | 'Severe' | 'Pariah';
  badgeClass: string;
} {
  if (penalty >= 85) {
    return { label: 'Pariah', badgeClass: 'border-red-500/60 bg-red-950/70 text-red-200' };
  }
  if (penalty >= 55) {
    return { label: 'Severe', badgeClass: 'border-rose-500/50 bg-rose-950/60 text-rose-200' };
  }
  if (penalty >= 28) {
    return { label: 'Moderate', badgeClass: 'border-amber-500/50 bg-amber-950/60 text-amber-200' };
  }
  if (penalty >= 8) {
    return { label: 'Low', badgeClass: 'border-yellow-500/40 bg-yellow-950/50 text-yellow-200' };
  }
  return { label: 'None', badgeClass: 'border-emerald-500/30 bg-emerald-950/40 text-emerald-200' };
}

export function recordCityCaptureWarmonger(
  world: WorldState,
  conqueror: FactionId,
  prevOwner: FactionId | null,
  city: CityData
) {
  const conqState = world.factions[conqueror];
  if (!conqState || !prevOwner || prevOwner === conqueror) return;
  const victimPenalty = world.factions[prevOwner]?.warmongerPenalty ?? 0;
  // Capturing cities from a notorious warmonger carries reduced global outrage
  const mult = victimPenalty >= 45 ? 0.55 : 1;
  const base = city.isCapital ? 55 : 32;
  conqState.warmongerPenalty = Math.min(150, (conqState.warmongerPenalty ?? 0) + Math.round(base * mult));
}

export function denounceFaction(
  world: WorldState,
  actor: FactionId,
  target: FactionId
): { ok: boolean; cancelledRoutes: number } {
  if (actor === target) return { ok: false, cancelledRoutes: 0 };
  const aState = world.factions[actor];
  const tState = world.factions[target];
  if (!aState || !tState || aState.isEliminated || tState.isEliminated) {
    return { ok: false, cancelledRoutes: 0 };
  }
  const rel = getRelation(world, actor, target);
  rel.discovered = true;
  rel.openBorders = false;

  if (!Array.isArray(tState.denouncedBy)) tState.denouncedBy = [];
  const already = tState.denouncedBy.includes(actor);
  if (!already) {
    tState.denouncedBy.push(actor);
  }

  // Sever any defensive coalition pact between them
  if (Array.isArray(aState.coalitionWith)) {
    aState.coalitionWith = aState.coalitionWith.filter((id) => id !== target);
  }
  if (Array.isArray(tState.coalitionWith)) {
    tState.coalitionWith = tState.coalitionWith.filter((id) => id !== actor);
  }

  // Cancel all Trade Routes between actor and target
  let cancelledRoutes = 0;
  if (Array.isArray(world.tradeRoutes)) {
    const brokenIds = world.tradeRoutes
      .filter((r) => {
        const origin = world.cities.find((c) => c.id === r.originCityId);
        const dest = world.cities.find((c) => c.id === r.destCityId);
        const oOwner = origin?.owner;
        const dOwner = dest?.owner;
        return (
          (oOwner === actor && dOwner === target) ||
          (oOwner === target && dOwner === actor)
        );
      })
      .map((r) => r.id);
    for (const rid of brokenIds) {
      if (cancelTradeRoute(world, rid)) cancelledRoutes += 1;
    }
  }

  return { ok: !already, cancelledRoutes };
}

export function formDefensiveCoalition(
  world: WorldState,
  a: FactionId,
  b: FactionId
): boolean {
  if (a === b) return false;
  const fA = world.factions[a];
  const fB = world.factions[b];
  if (!fA || !fB || fA.isEliminated || fB.isEliminated) return false;
  const rel = getRelation(world, a, b);
  if (rel.status === 'war') return false;

  if (!Array.isArray(fA.coalitionWith)) fA.coalitionWith = [];
  if (!Array.isArray(fB.coalitionWith)) fB.coalitionWith = [];
  if (fA.coalitionWith.includes(b) && fB.coalitionWith.includes(a)) {
    return false;
  }

  if (!fA.coalitionWith.includes(b)) fA.coalitionWith.push(b);
  if (!fB.coalitionWith.includes(a)) fB.coalitionWith.push(a);
  rel.discovered = true;
  rel.openBorders = true;
  return true;
}

export function declareWarBetween(
  world: WorldState,
  initiator: FactionId,
  target: FactionId
): boolean {
  if (initiator === target) return false;
  const rel = getRelation(world, initiator, target);
  rel.discovered = true;
  if (rel.status === 'war') return false;
  rel.status = 'war';
  rel.warStartTurn = world.turn;
  rel.openBorders = false;

  const fInit = world.factions[initiator];
  const fTarget = world.factions[target];
  if (fInit?.coalitionWith) {
    fInit.coalitionWith = fInit.coalitionWith.filter((id) => id !== target);
  }
  if (fTarget?.coalitionWith) {
    fTarget.coalitionWith = fTarget.coalitionWith.filter((id) => id !== initiator);
  }

  // Sever any active trade routes between warring kingdoms
  if (Array.isArray(world.tradeRoutes)) {
    const brokenIds = world.tradeRoutes
      .filter((r) => {
        const origin = world.cities.find((c) => c.id === r.originCityId);
        const dest = world.cities.find((c) => c.id === r.destCityId);
        const oOwner = origin?.owner;
        const dOwner = dest?.owner;
        return (
          (oOwner === initiator && dOwner === target) ||
          (oOwner === target && dOwner === initiator)
        );
      })
      .map((r) => r.id);
    for (const rid of brokenIds) {
      cancelTradeRoute(world, rid);
    }
  }
  return true;
}

export function greetInPeace(
  world: WorldState,
  player: FactionId,
  target: FactionId
): number {
  const rel = getRelation(world, player, target);
  rel.discovered = true;
  rel.status = 'peace';
  rel.peaceSignedTurn = world.turn;
  const bonus = 15;
  world.factions[player].gold += bonus;
  return bonus;
}

export function toggleOpenBordersBetween(
  world: WorldState,
  a: FactionId,
  b: FactionId
): boolean {
  const rel = getRelation(world, a, b);
  if (!rel.discovered || rel.status !== 'peace') return false;
  rel.openBorders = !rel.openBorders;
  return rel.openBorders;
}

export function getFactionMilitaryStrength(world: WorldState, factionId: FactionId): number {
  const fState = world.factions[factionId];
  if (!fState || fState.isEliminated) return 0;

  let power = 0;
  for (const u of world.units) {
    if (u.isRogue || u.factionId !== factionId || u.hp <= 0 || u.isCivilian) continue;
    power += u.attack * 2 + u.defense + u.hp * 0.35 + ((u.era ?? fState.era) - 1) * 12;
  }
  const cityCount = world.cities.filter((c) => c.owner === factionId).length;
  power += cityCount * 45;
  return Math.round(power);
}

export function getRelativeStrengthLabel(
  world: WorldState,
  player: FactionId,
  target: FactionId
): 'Stronger' | 'Even' | 'Weaker' {
  const pStr = getFactionMilitaryStrength(world, player);
  const tStr = getFactionMilitaryStrength(world, target);
  if (pStr >= tStr * 1.18) return 'Stronger';
  if (pStr <= tStr * 0.82) return 'Weaker';
  return 'Even';
}

export interface DiplomaticRelationshipSummary {
  score: number;
  label: 'Cordial' | 'Warm' | 'Neutral' | 'Tense' | 'Hostile';
  doctrineAlignment: 'same' | 'opposed' | 'neutral';
  doctrineDelta: number;
  ideologyAlignment: 'same' | 'different' | 'neutral';
  ideologyDelta: number;
  factors: { label: string; delta: number }[];
}

export function getDiplomaticRelationship(
  world: WorldState,
  factionA: FactionId,
  factionB: FactionId
): DiplomaticRelationshipSummary {
  const fA = world.factions[factionA];
  const fB = world.factions[factionB];
  const rel = getRelation(world, factionA, factionB);
  const doctrineAlignment = getDoctrineAlignment(fA?.doctrine, fB?.doctrine);
  const ideologyAlignment = getIdeologyAlignment(fA?.ideology, fB?.ideology);
  const factors: { label: string; delta: number }[] = [];
  let score = 0;

  let doctrineDelta = 0;
  if (doctrineAlignment === 'same') {
    doctrineDelta = 30;
    score += 30;
    factors.push({ label: 'Kindred Doctrine', delta: 30 });
  } else if (doctrineAlignment === 'opposed') {
    doctrineDelta = -25;
    score -= 25;
    factors.push({ label: 'Opposing Doctrine', delta: -25 });
  }

  let ideologyDelta = 0;
  if (ideologyAlignment === 'same') {
    ideologyDelta = 25;
    score += 25;
    factors.push({ label: 'Brothers in Ideology', delta: 25 });
  } else if (ideologyAlignment === 'different') {
    ideologyDelta = -35;
    score -= 35;
    factors.push({ label: 'Ideological Rival', delta: -35 });
  }

  if (rel.status === 'war') {
    score -= 40;
    factors.push({ label: 'Active War', delta: -40 });
  } else if (rel.openBorders) {
    score += 10;
    factors.push({ label: 'Open Borders', delta: 10 });
  }

  if ((rel.trespassPenalty ?? 0) > 0) {
    const pen = rel.trespassPenalty!;
    score -= pen;
    factors.push({ label: 'Border Trespass', delta: -pen });
  }

  const hasMutualTrade = (world.tradeRoutes ?? []).some((r) => {
    const originOwner = world.cities.find((c) => c.id === r.originCityId)?.owner;
    const destOwner = world.cities.find((c) => c.id === r.destCityId)?.owner;
    return (
      (originOwner === factionA && destOwner === factionB) ||
      (originOwner === factionB && destOwner === factionA)
    );
  });
  if (hasMutualTrade) {
    score += 12;
    factors.push({ label: 'Trade Charter', delta: 12 });
  }

  if (world.crisis?.triggered && !world.crisis.resolved) {
    score += CRISIS_COMMON_THREAT_BONUS;
    factors.push({ label: 'Common Threat (Abyssal Rift)', delta: CRISIS_COMMON_THREAT_BONUS });
  }

  const targetWarmonger = fB?.warmongerPenalty ?? 0;
  if (targetWarmonger > 0) {
    const sens = FACTIONS[factionA]?.personality.warmongerSensitivity ?? 1;
    const wmPenalty = Math.round((targetWarmonger * sens) / 2);
    if (wmPenalty >= 4) {
      score -= wmPenalty;
      factors.push({ label: 'Warmonger Threat', delta: -wmPenalty });
    }
  }

  const isDenounced =
    Boolean(fB?.denouncedBy?.includes(factionA)) ||
    Boolean(fA?.denouncedBy?.includes(factionB));
  if (isDenounced) {
    score -= 25;
    factors.push({ label: 'Denounced', delta: -25 });
  }

  if (fA?.coalitionWith?.includes(factionB)) {
    score += 25;
    factors.push({ label: 'Defensive Coalition', delta: 25 });
  }

  const label: DiplomaticRelationshipSummary['label'] =
    score >= 30
      ? 'Cordial'
      : score >= 10
      ? 'Warm'
      : score <= -30
      ? 'Hostile'
      : score <= -10
      ? 'Tense'
      : 'Neutral';

  return {
    score,
    label,
    doctrineAlignment,
    doctrineDelta,
    ideologyAlignment,
    ideologyDelta,
    factors,
  };
}

export interface PeaceTreatyTerms {
  canOffer: boolean;
  turnsAtWar: number;
  tributeCost: number;
  aiWillAccept: boolean;
  reason?: string;
}

export function getPeaceTreatyTerms(
  world: WorldState,
  proposer: FactionId,
  target: FactionId
): PeaceTreatyTerms {
  const rel = getRelation(world, proposer, target);
  if (rel.status !== 'war') {
    return { canOffer: false, turnsAtWar: 0, tributeCost: 0, aiWillAccept: false, reason: 'Already at peace' };
  }

  const turnsAtWar = Math.max(0, world.turn - (rel.warStartTurn ?? world.turn));
  const crisisActive = Boolean(world.crisis?.triggered && !world.crisis.resolved);
  const pStr = getFactionMilitaryStrength(world, proposer);
  const tStr = getFactionMilitaryStrength(world, target);
  const pCities = world.cities.filter((c) => c.owner === proposer).length;
  const tCities = world.cities.filter((c) => c.owner === target).length;
  const docAlign = getDoctrineAlignment(
    world.factions[proposer]?.doctrine,
    world.factions[target]?.doctrine
  );

  let tributeCost = 40;
  let aiWillAccept = true;
  let reason: string | undefined;

  if (pStr >= tStr * 1.15 || pCities > tCities || tCities <= 1) {
    tributeCost = docAlign === 'opposed' ? 15 : 0;
    aiWillAccept = true;
  } else if (pStr >= tStr * 0.78) {
    tributeCost = docAlign === 'same' ? 20 : docAlign === 'opposed' ? 65 : 40;
    aiWillAccept = true;
  } else {
    tributeCost = docAlign === 'same' ? 35 : docAlign === 'opposed' ? 100 : 75;
    const minTurns = crisisActive ? 2 : docAlign === 'same' ? 3 : docAlign === 'opposed' ? 6 : 5;
    aiWillAccept = turnsAtWar >= minTurns;
    if (!aiWillAccept) {
      reason =
        docAlign === 'opposed'
          ? 'Opposing Doctrine rival demands prolonged war or stronger forces'
          : 'Rival holds military advantage (fight longer or weaken their forces)';
    }
  }

  if (crisisActive) {
    tributeCost = Math.floor((tributeCost * 0.5) / 5) * 5;
    if (turnsAtWar >= 2) {
      aiWillAccept = true;
      reason = undefined;
    }
  }

  const minOfferTurns = crisisActive ? 2 : 3;
  const canOffer = turnsAtWar >= minOfferTurns;
  if (!canOffer) {
    reason = `Available after ${minOfferTurns} turns of war (${turnsAtWar}/${minOfferTurns})`;
  }

  return { canOffer, turnsAtWar, tributeCost, aiWillAccept, reason };
}

export function offerPeaceTreaty(
  world: WorldState,
  proposer: FactionId,
  target: FactionId
): { ok: boolean; accepted: boolean; tributePaid: number; reason?: string } {
  const terms = getPeaceTreatyTerms(world, proposer, target);
  if (!terms.canOffer) {
    return { ok: false, accepted: false, tributePaid: 0, reason: terms.reason };
  }
  const fState = world.factions[proposer];
  if (fState.gold < terms.tributeCost) {
    return {
      ok: false,
      accepted: false,
      tributePaid: 0,
      reason: `Requires ${terms.tributeCost} Gold tribute`,
    };
  }
  if (!terms.aiWillAccept) {
    return { ok: true, accepted: false, tributePaid: 0, reason: terms.reason };
  }

  fState.gold -= terms.tributeCost;
  if (terms.tributeCost > 0) {
    world.factions[target].gold += terms.tributeCost;
  }
  const rel = getRelation(world, proposer, target);
  rel.status = 'peace';
  rel.warStartTurn = null;
  rel.peaceSignedTurn = world.turn;
  return { ok: true, accepted: true, tributePaid: terms.tributeCost };
}

export function isUnitIdle(unit: UnitInstance, factionId: FactionId): boolean {
  return (
    !unit.isRogue &&
    unit.factionId === factionId &&
    unit.hp > 0 &&
    !unit.rooted &&
    unit.movesLeft >= 0.1 &&
    !unit.hasSkipped &&
    !unit.isFortified
  );
}
