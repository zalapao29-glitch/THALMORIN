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
  getDiplomacyKey,
  getNeighbors,
  getTerrainDefenseBonus,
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
  TileImprovementType,
  UnitBlueprint,
  UnitInstance,
  UnitSlot,
  VisibilityState,
} from './types';

let uidCounter = 1;
export function nextId(prefix: string): string {
  uidCounter += 1;
  return `${prefix}_${uidCounter}`;
}

export const BRIDGE_BUILD_GOLD_COST = 20;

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
    isMinion: false,
    isCivilian: Boolean(bp.isCivilian),
    chargesLeft: bp.maxCharges,
    isFortified: false,
    rooted: false,
    abilityCooldown: 0,
    atkTrainingMult: atkMult > 1 ? atkMult : undefined,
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
  };

  for (const fid of activeIds) {
    recomputeFactionVisibility(world, fid);
  }
  syncAllDiscoveries(world);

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
    if (u.factionId !== factionId || u.hp <= 0) continue;
    const prevEra = u.era ?? fState.era;
    const targetEra = newEra && newEra > prevEra ? newEra : prevEra;
    const eraChanged = targetEra !== prevEra;
    u.era = targetEra;

    if (u.isCivilian || u.slot === 'settler' || u.slot === 'builder') {
      continue;
    }

    if (u.isMinion) {
      const bonuses = computeTechBonuses(factionId, fState.researchedTechIds);
      const meleeMult = 1 + bonuses.meleeAtkPct / 100;
      const oldMax = u.maxHp;
      u.maxHp = 55 + (targetEra - 1) * 14;
      if (eraChanged) {
        u.hp = Math.min(u.maxHp, Math.round((u.hp / oldMax) * u.maxHp) + 12);
      }
      u.attack = Math.round((20 + (targetEra - 1) * 6) * meleeMult);
      u.defense = 6 + (targetEra - 1) * 3 + bonuses.meleeDefBonus;
      u.move = 2 + bonuses.allGroundMoveBonus;
      continue;
    }

    const bp = getEffectiveBlueprint(factionId, targetEra, u.slot, fState.researchedTechIds);
    const prevMax = u.maxHp;
    const prevMove = u.move;
    u.maxHp = bp.maxHp;
    if (eraChanged) {
      u.hp = Math.min(bp.maxHp, Math.round((u.hp / Math.max(1, prevMax)) * bp.maxHp) + 25);
    }
    u.attack = Math.round(bp.attack * (u.atkTrainingMult ?? 1));
    u.defense = bp.defense;
    u.range = bp.range;
    u.move = bp.move;
    if (bp.move > prevMove) {
      u.movesLeft += bp.move - prevMove;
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
      other.factionId === attacker.factionId ||
      other.hp <= 0 ||
      !areFactionsAtWar(world.diplomacy, attacker.factionId, other.factionId)
    ) {
      continue;
    }
    if (hexDistance({ col: targetCol, row: targetRow }, { col: other.col, row: other.row }) === 1) {
      const otherFState = world.factions[other.factionId];
      const otherBp = getEffectiveBlueprint(
        other.factionId,
        other.era ?? otherFState.era,
        other.slot,
        otherFState.researchedTechIds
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
        world.factions[attacker.factionId].kills += 1;
        const sh = grantSoulOssuaryHarvest(world, other.col, other.row);
        if (sh) soulHarvested = sh;
      }
      aoeHits.push({ col: other.col, row: other.row, dmg: splashDmg, killed });
    }
  }
  return { aoeHits, soulHarvested };
}

export function resolveUnitAttack(
  world: WorldState,
  attacker: UnitInstance,
  targetCol: number,
  targetRow: number
): CombatOutcome {
  const defender = world.units.find(
    (u) => u.hp > 0 && u.col === targetCol && u.row === targetRow
  );
  const targetCity = world.cities.find((c) => c.col === targetCol && c.row === targetRow);

  const dist = hexDistance({ col: attacker.col, row: attacker.row }, { col: targetCol, row: targetRow });
  const tile = world.grid[targetRow][targetCol];
  const terrainDef = getTerrainDefenseBonus(tile.terrain);

  attacker.hasAttacked = true;
  attacker.movesLeft = 0;
  attacker.isFortified = false;

  const attackerFState = world.factions[attacker.factionId];
  const attackerEra = attacker.era ?? attackerFState.era;
  const attackerBp = getEffectiveBlueprint(
    attacker.factionId,
    attackerEra,
    attacker.slot,
    attackerFState.researchedTechIds
  );

  const hasIronforgeRuneforgeBonus =
    attacker.factionId === 'ironforge' &&
    attacker.slot === 'siege' &&
    (isAdjacentToTerrain(world.grid, attacker.col, attacker.row, 'mountain') ||
      world.cities.some(
        (c) =>
          c.owner === 'ironforge' &&
          c.building === 'deep_runeforge' &&
          isAdjacentToTerrain(world.grid, c.col, c.row, 'mountain')
      ));

  if (defender) {
    const defenderFState = world.factions[defender.factionId];
    const defenderEra = defender.era ?? defenderFState.era;
    const defenderBp = getEffectiveBlueprint(
      defender.factionId,
      defenderEra,
      defender.slot,
      defenderFState.researchedTechIds
    );
    const defenderBonuses = computeTechBonuses(defender.factionId, defenderFState.researchedTechIds);

    let rawAtk = attacker.attack * (1 + attacker.veterancy * 0.1);

    // Cavalry flanking bonus when an ally is adjacent to the enemy target
    if (attackerBp.flankBonus || attacker.slot === 'cavalry') {
      const hasFlankingAlly = world.units.some(
        (u) =>
          u.id !== attacker.id &&
          u.factionId === attacker.factionId &&
          u.hp > 0 &&
          hexDistance({ col: u.col, row: u.row }, { col: targetCol, row: targetRow }) === 1
      );
      if (hasFlankingAlly) {
        rawAtk *= attackerBp.flankBonus ?? 1.35;
      }
    }

    // Siege bonus against fortified units or defenders stationed on fortifications/cities
    const defenderIsFortified =
      Boolean(defender.isFortified) || tile.terrain === 'city' || tile.terrain === 'mountain';
    if ((attackerBp.siegeBonus || attacker.slot === 'siege') && defenderIsFortified) {
      rawAtk *= attackerBp.siegeBonus ?? 1.65;
    }
    if (hasIronforgeRuneforgeBonus) {
      rawAtk *= 1.25;
    }

    const fortifiedDefBonus = defender.isFortified ? 6 : 0;
    const cityGarrisonBonus =
      targetCity && targetCity.owner === defender.factionId
        ? Math.round((defenderBonuses.cityDefensePct / 100) * 18) + (targetCity.defenseLevel - 1) * 4
        : 0;
    const moonwellForestBonus =
      defender.factionId === 'sylvan' &&
      tile.terrain === 'forest' &&
      world.cities.some((c) => c.owner === 'sylvan' && c.building === 'moonwell_sanctuary')
        ? 5
        : 0;

    const effectiveDefense =
      (defender.defense + fortifiedDefBonus + cityGarrisonBonus + moonwellForestBonus + terrainDef * 2.2) *
      (1 - (attackerBp.armorPierce ?? 0));

    const mitigation = 100 / (100 + Math.max(0, effectiveDefense));
    let dmg = Math.max(8, Math.round(rawAtk * mitigation));

    if (defenderBp.rangedResist && (dist > 1 || attackerBp.isRanged)) {
      dmg = Math.max(4, Math.round(dmg * (1 - defenderBp.rangedResist)));
    }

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
      world.factions[attacker.factionId].kills += 1;
    } else if (dist <= defender.range && dist === 1 && defender.attack > 0 && !defender.isCivilian) {
      const atkTile = world.grid[attacker.row][attacker.col];
      const atkTerrainDef = getTerrainDefenseBonus(atkTile.terrain);
      const rawCounter = defender.attack * 0.55 * (1 + defender.veterancy * 0.1);
      const atkMit = 100 / (100 + attacker.defense + atkTerrainDef * 2.2);
      counterDmg = Math.max(5, Math.round(rawCounter * atkMit));
      attacker.hp = Math.max(0, attacker.hp - counterDmg);
      if (attacker.hp <= 0) {
        attackerKilled = true;
        defender.kills += 1;
        defender.veterancy = Math.min(3, defender.kills);
        world.factions[defender.factionId].kills += 1;
      }
    }

    // Elder Dragon 50% Splash Fire Damage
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
    if (targetKilled && attacker.factionId === 'necropolis') {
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
    if (targetKilled && attackerBp.spawnsSwarm) {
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
    };
  }

  if (targetCity) {
    let rawAtk = attacker.attack * (1 + attacker.veterancy * 0.1);
    if (attackerBp.siegeBonus || attacker.slot === 'siege') {
      rawAtk *= attackerBp.siegeBonus ?? 1.65;
    }
    if (hasIronforgeRuneforgeBonus) {
      rawAtk *= 1.25;
    }

    const ownerBonuses = targetCity.owner
      ? computeTechBonuses(targetCity.owner, world.factions[targetCity.owner]?.researchedTechIds ?? [])
      : null;
    const foundryDefPct =
      targetCity.building === 'grand_foundry' ? CITY_BUILDINGS.grand_foundry.cityDefensePct ?? 0 : 0;
    const totalCityDefPct = (ownerBonuses?.cityDefensePct ?? 0) + foundryDefPct;

    const wallMitigation =
      100 / (100 + totalCityDefPct * 1.15 + (targetCity.defenseLevel - 1) * 14);
    const dmg = Math.max(10, Math.round(rawAtk * 0.95 * wallMitigation));
    targetCity.hp = Math.max(0, targetCity.hp - dmg);
    let cityCaptured = false;

    if (targetCity.hp <= 0) {
      targetCity.owner = attacker.factionId;
      targetCity.hp = Math.round(targetCity.maxHp * 0.65);
      transferCityTerritoryOwnership(world, targetCity, attacker.factionId);
      world.factions[attacker.factionId].citiesCaptured += 1;
      cityCaptured = true;
      const hexOccupied = world.units.some(
        (u) => u.hp > 0 && u.id !== attacker.id && u.col === targetCol && u.row === targetRow
      );
      if (dist === 1 && !hexOccupied) {
        attacker.col = targetCol;
        attacker.row = targetRow;
      }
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
  };
}

export interface TurnStartOutcome {
  healedUnits: UnitInstance[];
  completedTechName: string | null;
  eraAdvancedTo: Era | null;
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

  // Advance active Science research
  let completedTechName: string | null = null;
  let eraAdvancedTo: Era | null = null;
  if (fState.activeTechId) {
    fState.activeTechProgress += income.science;
    const node = getResolvedTechNode(fState.activeTechId, factionId);
    if (node && fState.activeTechProgress >= node.scienceCost) {
      const overflow = fState.activeTechProgress - node.scienceCost;
      const res = completeTechResearch(world, factionId, fState.activeTechId, true);
      fState.science += overflow;
      completedTechName = res.techName;
      eraAdvancedTo = res.eraAdvancedTo;
    }
  } else {
    fState.science += income.science;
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
    if (u.factionId !== factionId || u.hp <= 0) continue;
    const bp = getEffectiveBlueprint(factionId, u.era ?? fState.era, u.slot, fState.researchedTechIds);
    if (bp.healAura) {
      paladins.push({ col: u.col, row: u.row, healAura: bp.healAura, id: u.id });
    }
  }

  for (const u of world.units) {
    if (u.factionId !== factionId || u.hp <= 0) continue;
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

  return { healedUnits, completedTechName, eraAdvancedTo, grewCities };
}

export function endFactionTurn(world: WorldState, factionId: FactionId) {
  for (const u of world.units) {
    if (u.factionId === factionId && u.rooted) {
      u.rooted = false;
    }
  }
}

export function pruneDeadAndCheckVictory(world: WorldState): 'PLAYING' | 'VICTORY' | 'DEFEAT' {
  world.units = world.units.filter((u) => u.hp > 0);

  const activeIds: FactionId[] = [world.playerFaction, ...world.aiFactions];
  for (const fid of activeIds) {
    const hasCity = world.cities.some((c) => c.owner === fid);
    const hasUnit = world.units.some((u) => u.factionId === fid && u.hp > 0);
    if (!hasCity && !hasUnit) {
      world.factions[fid].isEliminated = true;
    }
  }

  if (world.factions[world.playerFaction].isEliminated) {
    return 'DEFEAT';
  }
  const allAiEliminated = world.aiFactions.every((ai) => world.factions[ai].isEliminated);
  if (allAiEliminated) {
    return 'VICTORY';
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
    if (u.factionId === factionId && u.hp > 0) {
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
          (world.units.some((u) => u.hp > 0 && u.factionId === b && visA[u.row]?.[u.col] === 'visible') ||
            world.cities.some((c) => c.owner === b && visA[c.row]?.[c.col] === 'visible'))
      );
      const bSpotsA = Boolean(
        visB &&
          (world.units.some((u) => u.hp > 0 && u.factionId === a && visB[u.row]?.[u.col] === 'visible') ||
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
    if (u.factionId !== factionId || u.hp <= 0 || u.isCivilian) continue;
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
