import {
  CITY_BUILDINGS,
  CityBuildingDef,
  getResolvedTechNode,
  getTechRushGoldCost,
  TECH_NODE_MAP,
  TECH_TREE_NODES,
} from '../data/techTreeData';
import {
  CIVILIAN_BLUEPRINTS,
  computeTechBonuses,
  FACTION_LIST,
  FACTIONS,
  getEffectiveBlueprint,
} from './factions';
import {
  areFactionsAtWar,
  areUnitsAllied,
  areUnitsHostile,
  getDiplomacyKey,
  getNeighbors,
  getTerrainDefenseBonus,
  getTerrainDefensePct,
  getUnitMoveCost,
  GRID_COLS,
  GRID_ROWS,
  hexDistance,
  hexKey,
} from './hexMath';
import { generateBattleMap } from './mapGen';
import {
  CityBuildingId,
  CityData,
  DiplomacyRelation,
  Era,
  FactionId,
  FactionState,
  HexTile,
  PromotionId,
  RuinDiscoveryResult,
  RuinRewardType,
  TileImprovementType,
  UnitBlueprint,
  UnitInstance,
  UnitSlot,
  VictoryOutcome,
  VisibilityState,
} from './types';

let uidCounter = 1;
export function nextId(prefix: string): string {
  uidCounter += 1;
  return `${prefix}_${uidCounter}`;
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
  for (const c of world.cities) scan(c.id);
  for (const u of world.units) scan(u.id);
  uidCounter = maxNum + 10;
}

export const BRIDGE_BUILD_GOLD_COST = 20;
export const ASCENSION_GOLD_COST = 400;
export const ASCENSION_SCIENCE_COST = 250;
export const ECONOMIC_VICTORY_GOLD = 2500;
export const ECONOMIC_VICTORY_INCOME = 150;

export interface WorldState {
  turn: number;
  seedCode: string;
  playerFaction: FactionId;
  aiFactions: [FactionId, FactionId];
  grid: HexTile[][];
  cities: CityData[];
  units: UnitInstance[];
  factions: Record<FactionId, FactionState>;
  visibility: Partial<Record<FactionId, VisibilityState[][]>>;
  diplomacy: Record<string, DiplomacyRelation>;
  victoryResult: VictoryOutcome | null;
  sandboxContinued: boolean;
}

export interface CityRecruitOption {
  blueprint: UnitBlueprint;
  sourceEra: Era;
  unlocked: boolean;
  requiredTechId?: string;
  requiredTechName?: string;
}

export function pickAiFactions(playerFaction: FactionId): [FactionId, FactionId] {
  const others = FACTION_LIST.filter((f) => f.id !== playerFaction).map((f) => f.id);
  for (let i = others.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [others[i], others[j]] = [others[j], others[i]];
  }
  return [others[0], others[1]];
}

export function getCityUnitCost(baseCost: number, city?: CityData | null): number {
  if (city?.building === 'spawning_hive') {
    return Math.max(10, Math.round(baseCost * 0.75));
  }
  return baseCost;
}

export function createUnitFromBlueprint(
  factionId: FactionId,
  slot: UnitSlot,
  col: number,
  row: number,
  era: Era,
  isMinion = false,
  researchedTechIds?: string[],
  city?: CityData | null
): UnitInstance {
  if (isMinion) {
    const bonuses = researchedTechIds ? computeTechBonuses(factionId, researchedTechIds) : null;
    const meleeMult = 1 + (bonuses?.meleeAtkPct ?? 0) / 100;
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
      defense: 6 + (era - 1) * 3 + (bonuses?.meleeDefBonus ?? 0),
      range: 1,
      move: 2 + (bonuses?.allGroundMoveBonus ?? 0),
      movesLeft: 0,
      hasAttacked: true,
      kills: 0,
      veterancy: 0,
      xp: 0,
      promotions: [],
      pendingPromotionChoices: null,
      isMinion: true,
      isFortified: false,
      rooted: false,
    };
  }

  const bp = getEffectiveBlueprint(factionId, era, slot, researchedTechIds);
  const startVet =
    !bp.isCivilian && city?.building === 'grand_citadel' && factionId === 'terran' ? 1 : 0;
  const atkMult =
    !bp.isCivilian && city?.building === 'magma_altar' && factionId === 'draconic' ? 1.2 : 1.0;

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
    move: bp.move,
    movesLeft: bp.move,
    hasAttacked: false,
    kills: 0,
    veterancy: startVet,
    xp: 0,
    promotions: [],
    pendingPromotionChoices: null,
    isMinion: false,
    isCivilian: Boolean(bp.isCivilian),
    chargesLeft: bp.maxCharges,
    isFortified: false,
    rooted: false,
    abilityCooldown: 0,
    atkTrainingMult: atkMult > 1 ? atkMult : undefined,
  };
}

export function createRogueBanditUnit(col: number, row: number, turn = 1): UnitInstance {
  const tier = turn >= 18 ? 3 : turn >= 9 ? 2 : 1;
  const maxHp = 52 + (tier - 1) * 16;
  return {
    id: nextId('rogue'),
    factionId: 'terran',
    isRogue: true,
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
    rooted: false,
  };
}

export function createInitialWorld(
  playerFaction: FactionId,
  seed: string | number = '#9X4B2-7'
): WorldState {
  const aiFactions = pickAiFactions(playerFaction);
  const { seedCode, grid, cities } = generateBattleMap(playerFaction, aiFactions, seed);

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
      kills: 0,
      citiesCaptured: 0,
      citiesFounded: 0,
      ascensionCityId: null,
      ascensionProgress: 0,
      ascensionCompleted: false,
    };
  }

  const units: UnitInstance[] = [];
  const activeIds: FactionId[] = [playerFaction, aiFactions[0], aiFactions[1]];
  for (const fid of activeIds) {
    const cap = cities.find((c) => c.owner === fid && c.isCapital);
    if (!cap) continue;
    const u1 = createUnitFromBlueprint(fid, 'melee', cap.col, cap.row, 1);
    units.push(u1);

    const nbs = getNeighbors(cap.col, cap.row);
    for (const nb of nbs) {
      const t = grid[nb.row][nb.col];
      const occupied = units.some((u) => u.col === nb.col && u.row === nb.row);
      if (!occupied && t.terrain !== 'mountain' && (t.terrain !== 'water' || t.hasBridge)) {
        const u2 = createUnitFromBlueprint(fid, 'ranged', nb.col, nb.row, 1);
        units.push(u2);
        break;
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
    playerFaction,
    aiFactions,
    grid,
    cities,
    units,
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

export function isAdjacentToTerrain(
  grid: HexTile[][],
  col: number,
  row: number,
  terrain: HexTile['terrain']
): boolean {
  return getNeighbors(col, row).some((nb) => grid[nb.row][nb.col].terrain === terrain);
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

function getImprovementBonusMapForCities(
  grid: HexTile[][],
  cities: CityData[],
  factionId: FactionId
): Map<string, { gold: number; science: number; food: number }> {
  const map = new Map<string, { gold: number; science: number; food: number }>();
  const ownedCities = cities.filter((c) => c.owner === factionId);
  if (ownedCities.length === 0) return map;

  for (let r = 0; r < grid.length; r++) {
    for (let c = 0; c < grid[r].length; c++) {
      const tile = grid[r][c];
      if (!tile.improvement) continue;

      const ownedHere = tile.owner === factionId;
      const adjacentToOwned =
        !tile.owner &&
        (getNeighbors(c, r).some((nb) => grid[nb.row][nb.col].owner === factionId) ||
          ownedCities.some((city) => hexDistance({ col: c, row: r }, city) <= 2));

      if (!ownedHere && !adjacentToOwned) continue;

      let targetCity =
        tile.ownerCityId ? ownedCities.find((oc) => oc.id === tile.ownerCityId) : undefined;
      if (!targetCity) {
        let bestDist = Infinity;
        for (const oc of ownedCities) {
          const d = hexDistance({ col: c, row: r }, oc);
          if (d < bestDist) {
            bestDist = d;
            targetCity = oc;
          }
        }
      }
      if (!targetCity) continue;

      const cur = map.get(targetCity.id) ?? { gold: 0, science: 0, food: 0 };
      if (tile.improvement === 'farm') {
        cur.food += 3;
        cur.gold += 1;
      } else if (tile.improvement === 'mine') {
        cur.gold += 4;
      } else if (tile.improvement === 'mana_shrine') {
        cur.science += 3;
        cur.gold += 1;
      }
      map.set(targetCity.id, cur);
    }
  }
  return map;
}

export function getCityOutput(
  city: CityData,
  factionId: FactionId,
  grid?: HexTile[][],
  cities?: CityData[]
): { gold: number; science: number; food: number } {
  const pop = city.population ?? 1;
  let gold = (city.isCapital ? 26 : 18) + (city.goldLevel - 1) * 12 + pop * 2;
  let science = (city.isCapital ? 14 : 8) + pop * 1;
  let food = city.isCapital ? 4 : 3;
  let goldPctBonus = 0;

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

  if (grid && cities) {
    const impMap = getImprovementBonusMapForCities(grid, cities, factionId);
    const imp = impMap.get(city.id);
    if (imp) {
      gold += imp.gold;
      science += imp.science;
      food += imp.food;
    }
  }

  const factionMult = factionId === 'terran' ? 1.15 : 1;
  const buildingMult = 1 + goldPctBonus / 100;
  return {
    gold: Math.round(gold * factionMult * buildingMult),
    science,
    food,
  };
}

export function getFactionIncome(
  world: WorldState,
  factionId: FactionId
): { gold: number; science: number } {
  const fState = world.factions[factionId];
  const bonuses = computeTechBonuses(factionId, fState?.researchedTechIds ?? []);
  let gold = bonuses.goldPerTurnBonus;
  let science = bonuses.sciencePerTurnBonus;

  for (const c of world.cities) {
    if (c.owner === factionId) {
      const out = getCityOutput(c, factionId, world.grid, world.cities);
      gold += out.gold;
      science += out.science;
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
  factionId: FactionId,
  newEra?: Era
) {
  const fState = world.factions[factionId];
  for (const u of world.units) {
    if (u.isRogue || u.factionId !== factionId || u.hp <= 0) continue;
    const prevEra = u.era ?? fState.era;
    const targetEra = newEra && newEra > prevEra ? newEra : prevEra;
    const eraChanged = targetEra !== prevEra;
    u.era = targetEra;

    if (u.isCivilian || u.slot === 'settler' || u.slot === 'builder') {
      continue;
    }

    const promos = u.promotions ?? [];
    const hasBattleHardened = promos.includes('battle_hardened');
    const hasIronGuard = promos.includes('iron_guard');
    const hasPathfinder = promos.includes('pathfinder');

    if (u.isMinion) {
      const bonuses = computeTechBonuses(factionId, fState.researchedTechIds);
      const meleeMult = 1 + bonuses.meleeAtkPct / 100;
      const oldMax = u.maxHp;
      const newMax = 55 + (targetEra - 1) * 14 + (hasIronGuard ? 15 : 0);
      u.maxHp = newMax;
      if (eraChanged) {
        u.hp = Math.min(u.maxHp, Math.round((u.hp / Math.max(1, oldMax)) * u.maxHp) + 12);
      }
      u.attack = Math.round((20 + (targetEra - 1) * 6) * meleeMult * (hasBattleHardened ? 1.2 : 1));
      u.defense = Math.round(
        (6 + (targetEra - 1) * 3 + bonuses.meleeDefBonus) * (hasIronGuard ? 1.25 : 1)
      );
      u.move = 2 + bonuses.allGroundMoveBonus + (hasPathfinder ? 1 : 0);
      continue;
    }

    const bp = getEffectiveBlueprint(factionId, targetEra, u.slot, fState.researchedTechIds);
    const prevMax = u.maxHp;
    const prevMove = u.move;
    const newMaxHp = bp.maxHp + (hasIronGuard ? 15 : 0);
    u.maxHp = newMaxHp;
    if (eraChanged) {
      u.hp = Math.min(newMaxHp, Math.round((u.hp / Math.max(1, prevMax)) * newMaxHp) + 25);
    }
    u.attack = Math.round(bp.attack * (u.atkTrainingMult ?? 1) * (hasBattleHardened ? 1.2 : 1));
    u.defense = Math.round(bp.defense * (hasIronGuard ? 1.25 : 1));
    u.range = bp.range;
    const newMove = bp.move + (hasPathfinder ? 1 : 0);
    u.move = newMove;
    if (newMove > prevMove) {
      u.movesLeft += newMove - prevMove;
    }
  }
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

  let eraAdvancedTo: Era | null = null;
  if (node.era > fState.era) {
    fState.era = node.era;
    eraAdvancedTo = node.era;
  }

  syncFactionUnitsWithTechAndEra(world, factionId, eraAdvancedTo ?? undefined);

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
  if (!bDef || fState.gold < bDef.cost) return false;

  fState.gold -= bDef.cost;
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

export function getBridgeableWaterHexes(world: WorldState, unit: UnitInstance): Set<string> {
  const out = new Set<string>();
  const fState = world.factions[unit.factionId];
  if (!fState || unit.rooted) return out;

  if (unit.slot === 'builder') {
    if ((unit.chargesLeft ?? 0) <= 0 || unit.hasAttacked) return out;
  } else if (unit.movesLeft <= 0) {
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

export function foundCityWithSettler(
  world: WorldState,
  settler: UnitInstance
): CityData | null {
  if (!canSettlerFoundCity(world, settler).ok) return null;

  const usedNames = new Set(world.cities.map((c) => c.name));
  const chosenName =
    FOUNDED_CITY_NAMES.find((n) => !usedNames.has(n)) ??
    `New Hold ${world.cities.length + 1}`;

  const newCity: CityData = {
    id: nextId('city'),
    name: chosenName,
    col: settler.col,
    row: settler.row,
    owner: settler.factionId,
    hp: 100,
    maxHp: 100,
    goldLevel: 1,
    defenseLevel: 1,
    population: 1,
    food: 0,
    foodNeeded: getFoodNeededForPop(1),
    building: null,
    isCapital: false,
  };

  const tile = world.grid[settler.row][settler.col];
  tile.terrain = 'city';
  tile.elevation = 1;
  tile.hasBridge = false;
  tile.improvement = null;
  tile.owner = settler.factionId;
  tile.ownerCityId = newCity.id;

  settler.hp = 0;
  settler.movesLeft = 0;
  settler.hasAttacked = true;
  world.factions[settler.factionId].citiesFounded += 1;
  world.cities.push(newCity);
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
  if (tile.owner === factionId) return true;
  if (world.cities.some((c) => c.owner === factionId && hexDistance({ col, row }, c) <= 1)) {
    return true;
  }
  return getNeighbors(col, row).some((nb) => world.grid[nb.row][nb.col].owner === factionId);
}

export interface BuilderTileAction {
  type: TileImprovementType;
  label: string;
  yieldSummary: string;
}

export function getBuilderTileImprovementOption(
  world: WorldState,
  unit: UnitInstance
): BuilderTileAction | null {
  if (
    unit.slot !== 'builder' ||
    unit.hp <= 0 ||
    (unit.chargesLeft ?? 0) <= 0 ||
    unit.hasAttacked
  ) {
    return null;
  }
  const tile = world.grid[unit.row]?.[unit.col];
  if (!tile || tile.improvement || tile.terrain === 'city' || tile.terrain === 'water') {
    return null;
  }
  if (!isTileInOrAdjacentToFriendlyTerritory(world, unit.factionId, unit.col, unit.row)) {
    return null;
  }

  if (tile.terrain === 'plains' || tile.terrain === 'marsh') {
    return {
      type: 'farm',
      label: 'Build Farm',
      yieldSummary: '+3 Food/t, +1 Gold/t',
    };
  }
  if (tile.terrain === 'mountain') {
    return {
      type: 'mine',
      label: 'Build Mine',
      yieldSummary: '+4 Gold/t',
    };
  }
  if (tile.terrain === 'forest') {
    return {
      type: 'mana_shrine',
      label: 'Build Mana Shrine',
      yieldSummary: '+3 Science/t, +1 Gold/t',
    };
  }
  return null;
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

export function getSpawnBroodlingHexes(world: WorldState, unit: UnitInstance): Set<string> {
  const out = new Set<string>();
  const fState = world.factions[unit.factionId];
  if (!fState || unit.hp <= 0 || (unit.abilityCooldown ?? 0) > 0) return out;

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
  city?: CityData | null
): CityRecruitOption[] {
  const bonuses = computeTechBonuses(state.id, state.researchedTechIds);
  const options: CityRecruitOption[] = [];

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
      const bp = getEffectiveBlueprint(state.id, 1, slot, state.researchedTechIds);
      const reqId = SLOT_ERA1_TECH_ID[slot as 'cavalry' | 'siege'];
      const reqNode = getResolvedTechNode(reqId, state.id);
      options.push({
        blueprint: { ...bp, cost: getCityUnitCost(bp.cost, city) },
        sourceEra: 1,
        unlocked: false,
        requiredTechId: reqId,
        requiredTechName: reqNode?.name ?? 'Research Tech',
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

    const bp = getEffectiveBlueprint(state.id, bestEra, slot, state.researchedTechIds);
    options.push({
      blueprint: { ...bp, cost: getCityUnitCost(bp.cost, city) },
      sourceEra: bestEra,
      unlocked: true,
    });
  }

  if (bonuses.uniqueUnitUnlocked || state.era >= 3) {
    const uBp = getEffectiveBlueprint(state.id, state.era, 'unique', state.researchedTechIds);
    const reqNode = getResolvedTechNode('t_e3_heritage', state.id);
    options.push({
      blueprint: { ...uBp, cost: getCityUnitCost(uBp.cost, city) },
      sourceEra: state.era,
      unlocked: bonuses.uniqueUnitUnlocked,
      requiredTechId: bonuses.uniqueUnitUnlocked ? undefined : 't_e3_heritage',
      requiredTechName: bonuses.uniqueUnitUnlocked ? undefined : reqNode?.name ?? 'Paragon Awakening',
    });
  }

  options.push({
    blueprint: { ...CIVILIAN_BLUEPRINTS.builder },
    sourceEra: 1,
    unlocked: true,
  });
  options.push({
    blueprint: { ...CIVILIAN_BLUEPRINTS.settler },
    sourceEra: 1,
    unlocked: true,
  });

  return options;
}

export function getUnitBlueprintForUnit(
  unit: UnitInstance,
  era: Era,
  researchedTechIds?: string[]
): UnitBlueprint {
  if (unit.isRogue) {
    return {
      slot: 'melee',
      name: 'Rogue Bandit',
      roleLabel: 'Outlaw Raider',
      isRanged: false,
      maxHp: unit.maxHp,
      attack: unit.attack,
      defense: unit.defense,
      range: unit.range,
      move: unit.move,
      cost: 0,
      attackVisual: 'sword',
      silhouette: 'rogue_bandit',
    };
  }
  const effectiveEra = unit.era ?? era;
  const bp = getEffectiveBlueprint(unit.factionId, effectiveEra, unit.slot, researchedTechIds);
  if (unit.isMinion) {
    if (unit.factionId === 'devourer') {
      return {
        ...bp,
        name: 'Swarm Broodling',
        roleLabel: 'Brood Swarm',
        isRanged: false,
        maxHp: unit.maxHp,
        attack: unit.attack,
        defense: unit.defense,
        range: 1,
        move: unit.move,
        attackVisual: 'acid',
      };
    }
    return {
      ...bp,
      name: 'Risen Undead Minion',
      roleLabel: 'Raised Thrall',
      isRanged: false,
      maxHp: unit.maxHp,
      attack: unit.attack,
      defense: unit.defense,
      range: 1,
      move: unit.move,
      attackVisual: 'necrotic',
    };
  }
  return bp;
}

export interface PromotionDef {
  id: PromotionId;
  name: string;
  shortLabel: string;
  summary: string;
}

export const PROMOTION_DEFS: Record<PromotionId, PromotionDef> = {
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

const ALL_PROMOTION_IDS: PromotionId[] = ['battle_hardened', 'iron_guard', 'pathfinder'];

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
  } else if (promoId === 'pathfinder') {
    unit.move += 1;
    unit.movesLeft += 1;
  }

  unit.hp = Math.min(unit.maxHp, unit.hp + 30);
  // Also keep sync accurate if faction exists
  if (world.factions[unit.factionId]) {
    unit.veterancy = Math.min(3, Math.max(unit.veterancy, unit.promotions.length));
  }
  return true;
}

function awardUnitXp(world: WorldState, unit: UnitInstance, amount: number): PromotionId | null {
  if (unit.hp <= 0 || unit.isCivilian || unit.isRogue) return null;
  const owned = unit.promotions ?? [];
  if (owned.length >= ALL_PROMOTION_IDS.length) {
    unit.xp = Math.min(100, (unit.xp ?? 0) + amount);
    return null;
  }

  unit.xp = (unit.xp ?? 0) + amount;
  if (unit.xp < 100) return null;

  const available = ALL_PROMOTION_IDS.filter((p) => !owned.includes(p));
  if (available.length === 0) return null;

  // Shuffle available promotions to offer 2 distinct choices
  const shuffled = [...available].sort(() => Math.random() - 0.5);
  const c1 = shuffled[0];
  const c2 = shuffled[1] ?? shuffled[0];

  if (unit.factionId !== world.playerFaction) {
    applyUnitPromotion(world, unit, c1);
    return c1;
  }

  if (!unit.pendingPromotionChoices) {
    unit.pendingPromotionChoices = [c1, c2];
  }
  return null;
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
        fState.researchedTechIds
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

export interface CombatModifierTag {
  label: string;
  valueText: string;
  kind: 'positive' | 'negative' | 'neutral';
}

export interface CombatPreview {
  targetType: 'unit' | 'city';
  targetName: string;
  targetFactionName: string;
  targetHp: number;
  targetMaxHp: number;
  expectedDamage: number;
  expectedCounterDamage: number;
  attackerWillDie: boolean;
  targetWillDieOrCapture: boolean;
  flankingAlliesCount: number;
  flankingBonusPct: number;
  terrainDefensePct: number;
  terrainName: string;
  modifiers: CombatModifierTag[];
}

export interface CombatOutcome {
  damageToTarget: number;
  counterDamage: number;
  targetKilled: boolean;
  attackerKilled: boolean;
  cityCaptured: boolean;
  raisedMinion: UnitInstance | null;
  spawnedSwarm: UnitInstance | null;
  rootedTarget: boolean;
  aoeHits: { col: number; row: number; dmg: number; killed: boolean }[];
  soulHarvested: { col: number; row: number } | null;
  clearedCampGold: number;
  discoveredRuin: RuinDiscoveryResult | null;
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

function applyElderDragonSplash(
  world: WorldState,
  attacker: UnitInstance,
  attackerBp: UnitBlueprint,
  targetCol: number,
  targetRow: number,
  baseDamage: number,
  primaryDefenderId: string | null
): {
  aoeHits: { col: number; row: number; dmg: number; killed: boolean }[];
  soulHarvested: { col: number; row: number } | null;
} {
  const aoeHits: { col: number; row: number; dmg: number; killed: boolean }[] = [];
  let soulHarvested: { col: number; row: number } | null = null;
  if (!attackerBp.aoeSplash) return { aoeHits, soulHarvested };

  const splashBase = Math.max(5, Math.round(baseDamage * attackerBp.aoeSplash));
  for (const other of world.units) {
    if (
      other.id === primaryDefenderId ||
      other.hp <= 0 ||
      !areUnitsHostile(world.diplomacy, attacker, other)
    ) {
      continue;
    }
    if (hexDistance({ col: targetCol, row: targetRow }, { col: other.col, row: other.row }) === 1) {
      const otherFState = other.isRogue ? null : world.factions[other.factionId];
      const otherBp = getUnitBlueprintForUnit(
        other,
        other.era ?? otherFState?.era ?? 1,
        otherFState?.researchedTechIds
      );
      const splashDmg =
        attackerBp.isRanged && otherBp.rangedResist
          ? Math.max(4, Math.round(splashBase * (1 - otherBp.rangedResist)))
          : splashBase;

      other.hp = Math.max(0, other.hp - splashDmg);
      const killed = other.hp <= 0;
      if (killed) {
        attacker.kills += 1;
        attacker.veterancy = Math.min(3, attacker.kills);
        if (!attacker.isRogue) {
          world.factions[attacker.factionId].kills += 1;
        }
        const sh = grantSoulOssuaryHarvest(world, other.col, other.row);
        if (sh) soulHarvested = sh;
      }
      aoeHits.push({ col: other.col, row: other.row, dmg: splashDmg, killed });
    }
  }
  return { aoeHits, soulHarvested };
}

export function calculateCombatPreview(
  world: WorldState,
  attacker: UnitInstance,
  targetCol: number,
  targetRow: number
): CombatPreview | null {
  const defender = world.units.find(
    (u) => u.hp > 0 && u.col === targetCol && u.row === targetRow
  );
  const targetCity = world.cities.find((c) => c.col === targetCol && c.row === targetRow);
  if (!defender && !targetCity) return null;

  const dist = hexDistance({ col: attacker.col, row: attacker.row }, { col: targetCol, row: targetRow });
  const tile = world.grid[targetRow]?.[targetCol];
  if (!tile) return null;

  const attackerFState = attacker.isRogue ? null : world.factions[attacker.factionId];
  const attackerEra = attacker.era ?? attackerFState?.era ?? 1;
  const attackerBp = getUnitBlueprintForUnit(
    attacker,
    attackerEra,
    attackerFState?.researchedTechIds
  );

  const hasIronforgeRuneforgeBonus =
    !attacker.isRogue &&
    attacker.factionId === 'ironforge' &&
    attacker.slot === 'siege' &&
    (isAdjacentToTerrain(world.grid, attacker.col, attacker.row, 'mountain') ||
      world.cities.some(
        (c) =>
          c.owner === 'ironforge' &&
          c.building === 'deep_runeforge' &&
          isAdjacentToTerrain(world.grid, c.col, c.row, 'mountain')
      ));

  const flankingAlliesCount = world.units.filter(
    (u) =>
      u.id !== attacker.id &&
      u.hp > 0 &&
      !u.isCivilian &&
      areUnitsAllied(attacker, u) &&
      hexDistance({ col: u.col, row: u.row }, { col: targetCol, row: targetRow }) === 1
  ).length;
  const flankingBonusPct = flankingAlliesCount * 15;

  const terrainDefensePct = getTerrainDefensePct(tile.terrain);
  const terrainName =
    tile.terrain === 'mountain'
      ? 'Mountain'
      : tile.terrain === 'forest'
      ? 'Forest'
      : tile.terrain === 'marsh'
      ? 'Swamp'
      : tile.terrain === 'city'
      ? 'City'
      : 'Plains';

  const modifiers: CombatModifierTag[] = [];

  if (defender) {
    const defenderFState = defender.isRogue ? null : world.factions[defender.factionId];
    const defenderEra = defender.era ?? defenderFState?.era ?? 1;
    const defenderBp = getUnitBlueprintForUnit(
      defender,
      defenderEra,
      defenderFState?.researchedTechIds
    );
    const defenderBonuses = defenderFState
      ? computeTechBonuses(defender.factionId, defenderFState.researchedTechIds)
      : null;

    let rawAtk = attacker.attack * (1 + attacker.veterancy * 0.1);
    if (flankingBonusPct > 0) {
      rawAtk *= 1 + flankingBonusPct / 100;
      modifiers.push({
        label: `Flanking (${flankingAlliesCount} ally${flankingAlliesCount > 1 ? 'ies' : ''})`,
        valueText: `+${flankingBonusPct}% Atk`,
        kind: 'positive',
      });
    }
    if ((attackerBp.flankBonus || attacker.slot === 'cavalry') && flankingAlliesCount > 0) {
      rawAtk *= 1.15;
      modifiers.push({
        label: 'Cavalry Charge',
        valueText: '+15% Atk',
        kind: 'positive',
      });
    }

    const defenderIsFortified =
      Boolean(defender.isFortified) || tile.terrain === 'city' || tile.terrain === 'mountain';
    if ((attackerBp.siegeBonus || attacker.slot === 'siege') && defenderIsFortified) {
      const sMult = attackerBp.siegeBonus ?? 1.65;
      rawAtk *= sMult;
      modifiers.push({
        label: 'Siege Assault',
        valueText: `+${Math.round((sMult - 1) * 100)}% Atk`,
        kind: 'positive',
      });
    }
    if (hasIronforgeRuneforgeBonus) {
      rawAtk *= 1.25;
      modifiers.push({ label: 'Deep Runeforge', valueText: '+25% Atk', kind: 'positive' });
    }

    if (terrainDefensePct > 0) {
      modifiers.push({
        label: `${terrainName} Cover`,
        valueText: `+${terrainDefensePct}% Def`,
        kind: 'negative',
      });
    }
    if (defender.isFortified) {
      modifiers.push({ label: 'Fortified', valueText: '+6 Def', kind: 'negative' });
    }

    const fortifiedDefBonus = defender.isFortified ? 6 : 0;
    const cityGarrisonBonus =
      targetCity && !defender.isRogue && targetCity.owner === defender.factionId && defenderBonuses
        ? Math.round((defenderBonuses.cityDefensePct / 100) * 18) + (targetCity.defenseLevel - 1) * 4
        : 0;
    const moonwellForestBonus =
      !defender.isRogue &&
      defender.factionId === 'sylvan' &&
      tile.terrain === 'forest' &&
      world.cities.some((c) => c.owner === 'sylvan' && c.building === 'moonwell_sanctuary')
        ? 5
        : 0;

    const baseTerrainDef = getTerrainDefenseBonus(tile.terrain);
    const totalRawDef =
      (defender.defense + fortifiedDefBonus + cityGarrisonBonus + moonwellForestBonus + baseTerrainDef) *
      (1 + terrainDefensePct / 100);
    const effectiveDefense = totalRawDef * (1 - (attackerBp.armorPierce ?? 0));

    const mitigation = 100 / (100 + Math.max(0, effectiveDefense));
    let dmg = Math.max(8, Math.round(rawAtk * mitigation));

    if (defenderBp.rangedResist && (dist > 1 || attackerBp.isRanged)) {
      dmg = Math.max(4, Math.round(dmg * (1 - defenderBp.rangedResist)));
      modifiers.push({
        label: 'Ranged Ward',
        valueText: `-${Math.round(defenderBp.rangedResist * 100)}% Dmg`,
        kind: 'negative',
      });
    }
    if (defender.isCivilian) {
      dmg = Math.max(dmg, defender.hp);
    }

    const targetWillDie = dmg >= defender.hp;
    let counterDmg = 0;
    if (!targetWillDie && dist <= defender.range && dist === 1 && defender.attack > 0 && !defender.isCivilian) {
      const atkTile = world.grid[attacker.row][attacker.col];
      const atkTerrainPct = getTerrainDefensePct(atkTile.terrain);
      const atkTerrainDef = getTerrainDefenseBonus(atkTile.terrain);
      const rawCounter = defender.attack * 0.55 * (1 + defender.veterancy * 0.1);
      const atkDefTotal = (attacker.defense + atkTerrainDef) * (1 + atkTerrainPct / 100);
      const atkMit = 100 / (100 + Math.max(0, atkDefTotal));
      counterDmg = Math.max(5, Math.round(rawCounter * atkMit));
    }

    return {
      targetType: 'unit',
      targetName: defenderBp.name,
      targetFactionName: defender.isRogue ? 'Rogue Raiders' : FACTIONS[defender.factionId].name,
      targetHp: defender.hp,
      targetMaxHp: defender.maxHp,
      expectedDamage: dmg,
      expectedCounterDamage: counterDmg,
      attackerWillDie: counterDmg >= attacker.hp,
      targetWillDieOrCapture: targetWillDie,
      flankingAlliesCount,
      flankingBonusPct,
      terrainDefensePct,
      terrainName,
      modifiers,
    };
  }

  if (targetCity) {
    let rawAtk = attacker.attack * (1 + attacker.veterancy * 0.1);
    if (flankingBonusPct > 0) {
      rawAtk *= 1 + flankingBonusPct / 100;
      modifiers.push({
        label: `Flanking (${flankingAlliesCount} ally${flankingAlliesCount > 1 ? 'ies' : ''})`,
        valueText: `+${flankingBonusPct}% Atk`,
        kind: 'positive',
      });
    }
    if (attackerBp.siegeBonus || attacker.slot === 'siege') {
      const sMult = attackerBp.siegeBonus ?? 1.65;
      rawAtk *= sMult;
      modifiers.push({
        label: 'Siege Bonus',
        valueText: `+${Math.round((sMult - 1) * 100)}% Atk`,
        kind: 'positive',
      });
    }
    if (hasIronforgeRuneforgeBonus) {
      rawAtk *= 1.25;
      modifiers.push({ label: 'Deep Runeforge', valueText: '+25% Atk', kind: 'positive' });
    }

    const ownerBonuses = targetCity.owner
      ? computeTechBonuses(targetCity.owner, world.factions[targetCity.owner]?.researchedTechIds ?? [])
      : null;
    const foundryDefPct =
      targetCity.building === 'grand_foundry' ? CITY_BUILDINGS.grand_foundry.cityDefensePct ?? 0 : 0;
    const totalCityDefPct = (ownerBonuses?.cityDefensePct ?? 0) + foundryDefPct + terrainDefensePct;
    modifiers.push({
      label: 'Fortress Walls',
      valueText: `+${totalCityDefPct}% Def`,
      kind: 'negative',
    });

    const wallMitigation =
      100 / (100 + totalCityDefPct * 1.05 + (targetCity.defenseLevel - 1) * 14);
    const dmg = Math.max(10, Math.round(rawAtk * 0.95 * wallMitigation));

    return {
      targetType: 'city',
      targetName: targetCity.name,
      targetFactionName: targetCity.owner ? FACTIONS[targetCity.owner].name : 'Neutral Fortress',
      targetHp: targetCity.hp,
      targetMaxHp: targetCity.maxHp,
      expectedDamage: dmg,
      expectedCounterDamage: 0,
      attackerWillDie: false,
      targetWillDieOrCapture: dmg >= targetCity.hp,
      flankingAlliesCount,
      flankingBonusPct,
      terrainDefensePct,
      terrainName,
      modifiers,
    };
  }

  return null;
}

export function resolveUnitAttack(
  world: WorldState,
  attacker: UnitInstance,
  targetCol: number,
  targetRow: number
): CombatOutcome {
  const preview = calculateCombatPreview(world, attacker, targetCol, targetRow);
  const defender = world.units.find(
    (u) => u.hp > 0 && u.col === targetCol && u.row === targetRow
  );
  const targetCity = world.cities.find((c) => c.col === targetCol && c.row === targetRow);
  const dist = hexDistance({ col: attacker.col, row: attacker.row }, { col: targetCol, row: targetRow });

  attacker.hasAttacked = true;
  attacker.movesLeft = 0;
  attacker.isFortified = false;

  const attackerFState = attacker.isRogue ? null : world.factions[attacker.factionId];
  const attackerEra = attacker.era ?? attackerFState?.era ?? 1;
  const attackerBp = getUnitBlueprintForUnit(
    attacker,
    attackerEra,
    attackerFState?.researchedTechIds
  );

  if (defender && preview) {
    const dmg = preview.expectedDamage;
    defender.hp = Math.max(0, defender.hp - dmg);

    let rootedTarget = false;
    const targetKilled = defender.hp <= 0;
    if (!targetKilled && attackerBp.rootsTarget) {
      defender.rooted = true;
      rootedTarget = true;
    }

    let counterDmg = 0;
    let attackerKilled = false;

    if (targetKilled) {
      attacker.kills += 1;
      attacker.veterancy = Math.min(3, attacker.kills);
      if (!attacker.isRogue) {
        world.factions[attacker.factionId].kills += 1;
      }
      awardUnitXp(world, attacker, 55);
    } else {
      awardUnitXp(world, attacker, 35);
      if (preview.expectedCounterDamage > 0) {
        counterDmg = preview.expectedCounterDamage;
        attacker.hp = Math.max(0, attacker.hp - counterDmg);
        if (attacker.hp <= 0) {
          attackerKilled = true;
          defender.kills += 1;
          defender.veterancy = Math.min(3, defender.kills);
          if (!defender.isRogue) {
            world.factions[defender.factionId].kills += 1;
          }
          awardUnitXp(world, defender, 45);
        } else {
          awardUnitXp(world, defender, 25);
        }
      } else {
        awardUnitXp(world, defender, 20);
      }
    }

    const splashRes = applyElderDragonSplash(
      world,
      attacker,
      attackerBp,
      targetCol,
      targetRow,
      dmg,
      defender.id
    );
    const aoeHits = splashRes.aoeHits;
    let soulHarvested = splashRes.soulHarvested;

    if (targetKilled) {
      const sh = grantSoulOssuaryHarvest(world, targetCol, targetRow);
      if (sh) soulHarvested = sh;
    }
    if (attackerKilled) {
      const sh = grantSoulOssuaryHarvest(world, attacker.col, attacker.row);
      if (sh) soulHarvested = sh;
    }

    let raisedMinion: UnitInstance | null = null;
    if (targetKilled && !attacker.isRogue && attacker.factionId === 'necropolis') {
      const hexOccupied = world.units.some(
        (u) => u.hp > 0 && u.col === targetCol && u.row === targetRow
      );
      if (!hexOccupied) {
        const necState = world.factions.necropolis;
        raisedMinion = createUnitFromBlueprint(
          'necropolis',
          'melee',
          targetCol,
          targetRow,
          necState.era,
          true,
          necState.researchedTechIds
        );
        world.units.push(raisedMinion);
      }
    }

    let spawnedSwarm: UnitInstance | null = null;
    if (targetKilled && !attacker.isRogue && attackerBp.spawnsSwarm) {
      const openHex = findOpenAdjacentHex(world, targetCol, targetRow);
      if (openHex) {
        const devState = world.factions[attacker.factionId];
        spawnedSwarm = createUnitFromBlueprint(
          attacker.factionId,
          'melee',
          openHex.col,
          openHex.row,
          devState.era,
          true,
          devState.researchedTechIds
        );
        world.units.push(spawnedSwarm);
      }
    }

    // If a melee non-rogue unit killed the last defender on a Rogue Encampment (or advances on kill), clear camp
    let clearedCampGold = 0;
    let discoveredRuin: RuinDiscoveryResult | null = null;
    if (
      targetKilled &&
      !attacker.isRogue &&
      !attackerKilled &&
      dist === 1 &&
      !raisedMinion
    ) {
      const targetTile = world.grid[targetRow]?.[targetCol];
      const occupiedAfter = world.units.some(
        (u) => u.hp > 0 && u.id !== attacker.id && u.col === targetCol && u.row === targetRow
      );
      const isHostileCity = Boolean(targetCity && targetCity.owner !== attacker.factionId);
      if (!occupiedAfter && !isHostileCity && targetTile && (targetTile.rogueCamp || targetTile.hasRuin)) {
        const moveCost = getUnitMoveCost(
          targetTile,
          attacker,
          attackerEra,
          attackerFState?.researchedTechIds
        );
        if (Number.isFinite(moveCost)) {
          attacker.col = targetCol;
          attacker.row = targetRow;
          const campRes = clearRogueCampIfPresent(world, attacker);
          if (campRes?.cleared) clearedCampGold += campRes.goldAwarded;
          discoveredRuin = checkAndTriggerAncientRuin(world, attacker);
        }
      }
    }

    return {
      damageToTarget: dmg,
      counterDamage: counterDmg,
      targetKilled,
      attackerKilled,
      cityCaptured: false,
      raisedMinion,
      spawnedSwarm,
      rootedTarget,
      aoeHits,
      soulHarvested,
      clearedCampGold,
      discoveredRuin,
    };
  }

  if (targetCity && preview && !attacker.isRogue) {
    const dmg = preview.expectedDamage;
    targetCity.hp = Math.max(0, targetCity.hp - dmg);
    let cityCaptured = false;

    if (targetCity.hp <= 0) {
      const prevOwner = targetCity.owner;
      if (prevOwner) {
        const prevState = world.factions[prevOwner];
        if (prevState && prevState.ascensionCityId === targetCity.id && !prevState.ascensionCompleted) {
          prevState.ascensionCityId = null;
          prevState.ascensionProgress = 0;
        }
      }
      targetCity.owner = attacker.factionId;
      targetCity.hp = Math.round(targetCity.maxHp * 0.65);
      transferCityTerritoryOwnership(world, targetCity, attacker.factionId);
      world.factions[attacker.factionId].citiesCaptured += 1;
      cityCaptured = true;
      awardUnitXp(world, attacker, 55);
      const hexOccupied = world.units.some(
        (u) => u.hp > 0 && u.id !== attacker.id && u.col === targetCol && u.row === targetRow
      );
      if (dist === 1 && !hexOccupied) {
        attacker.col = targetCol;
        attacker.row = targetRow;
      }
    } else {
      awardUnitXp(world, attacker, 30);
    }

    const splashRes = applyElderDragonSplash(
      world,
      attacker,
      attackerBp,
      targetCol,
      targetRow,
      dmg,
      null
    );

    return {
      damageToTarget: dmg,
      counterDamage: 0,
      targetKilled: false,
      attackerKilled: false,
      cityCaptured,
      raisedMinion: null,
      spawnedSwarm: null,
      rootedTarget: false,
      aoeHits: splashRes.aoeHits,
      soulHarvested: splashRes.soulHarvested,
      clearedCampGold: 0,
      discoveredRuin: null,
    };
  }

  return {
    damageToTarget: 0,
    counterDamage: 0,
    targetKilled: false,
    attackerKilled: false,
    cityCaptured: false,
    raisedMinion: null,
    spawnedSwarm: null,
    rootedTarget: false,
    aoeHits: [],
    soulHarvested: null,
    clearedCampGold: 0,
    discoveredRuin: null,
  };
}

export interface TurnStartOutcome {
  healedUnits: UnitInstance[];
  completedTechName: string | null;
  eraAdvancedTo: Era | null;
  ascensionCompletedNow: boolean;
  grewCities: { city: CityData; claimedHex: { col: number; row: number } | null }[];
}

export function startFactionTurn(
  world: WorldState,
  factionId: FactionId
): TurnStartOutcome {
  const healedUnits: UnitInstance[] = [];
  const grewCities: { city: CityData; claimedHex: { col: number; row: number } | null }[] = [];
  const fState = world.factions[factionId];
  const income = getFactionIncome(world, factionId);
  fState.gold += income.gold;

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
      fState.ascensionProgress += scienceAvailableForTech;
      if (fState.ascensionProgress >= ASCENSION_SCIENCE_COST) {
        scienceAvailableForTech = fState.ascensionProgress - ASCENSION_SCIENCE_COST;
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
  const cityHealPerTurn = 12 + Math.round((bonuses.cityDefensePct / 100) * 20);
  const garrisonHealPerTurn = 15 + bonuses.turnHealBonus;

  const cityByPos = new Map<string, CityData>();
  const spawningHives: CityData[] = [];
  for (const c of world.cities) {
    if (c.owner === factionId) {
      c.hp = Math.min(c.maxHp, c.hp + cityHealPerTurn);
      cityByPos.set(hexKey(c.col, c.row), c);
      if (c.building === 'spawning_hive') {
        spawningHives.push(c);
      }

      // Accumulate Food & Population Growth
      const cOut = getCityOutput(c, factionId, world.grid, world.cities);
      c.food = (c.food ?? 0) + cOut.food;
      c.foodNeeded = c.foodNeeded ?? getFoodNeededForPop(c.population ?? 1);
      while (c.food >= c.foodNeeded) {
        c.food -= c.foodNeeded;
        c.population = (c.population ?? 1) + 1;
        c.foodNeeded = getFoodNeededForPop(c.population);
        let claimedHex: { col: number; row: number } | null = null;
        if (c.population % 2 === 0) {
          claimedHex = claimNextBorderHexForCity(world, c);
        }
        grewCities.push({ city: c, claimedHex });
      }
    }
  }

  const paladins: { col: number; row: number; healAura: number; id: string }[] = [];
  for (const u of world.units) {
    if (u.isRogue || u.factionId !== factionId || u.hp <= 0) continue;
    const bp = getEffectiveBlueprint(factionId, u.era ?? fState.era, u.slot, fState.researchedTechIds);
    if (bp.healAura) {
      paladins.push({ col: u.col, row: u.row, healAura: bp.healAura, id: u.id });
    }
  }

  for (const u of world.units) {
    if (u.isRogue || u.factionId !== factionId || u.hp <= 0) continue;
    u.movesLeft = u.rooted ? 0 : u.move;
    u.hasAttacked = false;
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

    if (heal > 0 && u.hp < u.maxHp) {
      u.hp = Math.min(u.maxHp, u.hp + heal);
      healedUnits.push(u);
    }
  }

  return { healedUnits, completedTechName, eraAdvancedTo, ascensionCompletedNow, grewCities };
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
      totalScore: 0,
    };
  }
  const ownedCities = world.cities.filter((c) => c.owner === factionId);
  const citiesCount = ownedCities.length;
  const totalPopulation = ownedCities.reduce((sum, c) => sum + (c.population ?? 1), 0);
  const techsCount = fState.researchedTechIds.length;
  const militaryPower = getFactionMilitaryStrength(world, factionId);
  const totalScore =
    citiesCount * 100 + totalPopulation * 25 + techsCount * 30 + militaryPower;

  return {
    citiesCount,
    totalPopulation,
    techsCount,
    militaryPower,
    totalScore,
  };
}

export function evaluateVictoryConditions(world: WorldState): VictoryOutcome | null {
  const activeIds: FactionId[] = [world.playerFaction, ...world.aiFactions];
  const aliveIds = activeIds.filter((fid) => !world.factions[fid]?.isEliminated);

  // 1. Domination Victory: All original starting capitals controlled by 1 faction, or last faction with cities
  const startingCapitals = world.cities.filter((c) => c.isCapital);
  for (const fid of aliveIds) {
    if (
      startingCapitals.length > 0 &&
      startingCapitals.every((cap) => cap.owner === fid)
    ) {
      const fName = FACTIONS[fid].name;
      const isPlayer = fid === world.playerFaction;
      return {
        outcome: isPlayer ? 'VICTORY' : 'DEFEAT',
        victoryType: 'domination',
        winnerFaction: fid,
        reason: isPlayer
          ? `${fName} seized every starting capital across Thalmorin.`
          : `${fName} conquered all starting capitals of Thalmorin.`,
      };
    }
  }

  const factionsWithCities = activeIds.filter((fid) =>
    world.cities.some((c) => c.owner === fid)
  );
  if (factionsWithCities.length === 1) {
    const soleFid = factionsWithCities[0];
    const fName = FACTIONS[soleFid].name;
    const isPlayer = soleFid === world.playerFaction;
    return {
      outcome: isPlayer ? 'VICTORY' : 'DEFEAT',
      victoryType: 'domination',
      winnerFaction: soleFid,
      reason: isPlayer
        ? `${fName} stands as the sole surviving empire with cities in Thalmorin.`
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

  // 4. Player Defeat: Lost all cities or completely eliminated
  const playerHasCity = world.cities.some((c) => c.owner === world.playerFaction);
  if (world.factions[world.playerFaction].isEliminated || !playerHasCity) {
    return {
      outcome: 'DEFEAT',
      victoryType: 'eliminated',
      winnerFaction: null,
      reason: `${FACTIONS[world.playerFaction].name} has lost all of its strongholds.`,
    };
  }

  return null;
}

export function pruneDeadAndCheckVictory(world: WorldState): 'PLAYING' | 'VICTORY' | 'DEFEAT' {
  world.units = world.units.filter((u) => u.hp > 0);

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

  for (const city of world.cities) {
    if (city.owner === factionId) {
      revealRadius(city.col, city.row, 3);
    }
  }

  for (const u of world.units) {
    if (!u.isRogue && u.factionId === factionId && u.hp > 0) {
      const tile = world.grid[u.row]?.[u.col];
      const sightRadius = tile?.terrain === 'mountain' ? 3 : 2;
      revealRadius(u.col, u.row, sightRadius);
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
    };
  }
  return world.diplomacy[key];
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
  const pStr = getFactionMilitaryStrength(world, proposer);
  const tStr = getFactionMilitaryStrength(world, target);
  const pCities = world.cities.filter((c) => c.owner === proposer).length;
  const tCities = world.cities.filter((c) => c.owner === target).length;

  let tributeCost = 40;
  let aiWillAccept = true;
  let reason: string | undefined;

  if (pStr >= tStr * 1.15 || pCities > tCities || tCities <= 1) {
    tributeCost = 0;
    aiWillAccept = true;
  } else if (pStr >= tStr * 0.78) {
    tributeCost = 40;
    aiWillAccept = true;
  } else {
    tributeCost = 75;
    aiWillAccept = turnsAtWar >= 5;
    if (!aiWillAccept) {
      reason = 'Rival holds military advantage (fight longer or weaken their forces)';
    }
  }

  const canOffer = turnsAtWar >= 3;
  if (!canOffer) {
    reason = `Available after 3 turns of war (${turnsAtWar}/3)`;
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
