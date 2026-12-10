import { computeDoctrineBonuses, computeIdeologyBonuses, IDEOLOGIES } from '../data/doctrines';
import { CITY_BUILDINGS } from '../data/techTreeData';
import { getNeighbors, GRID_COLS, GRID_ROWS, hexDistance, hexKey, isCivilianUnit } from './hexMath';
import {
  CityBuildingId,
  CityData,
  CityFocus,
  CompletedWonderRecord,
  FactionId,
  FactionState,
  HexTile,
  LuxuryResourceId,
  ResourceId,
  StrategicResourceId,
  TerrainType,
  TileImprovementType,
  TileYields,
  UnitInstance,
  UnitSlot,
  WorldState,
} from './types';

export interface ResourceDef {
  id: ResourceId;
  name: string;
  shortLabel: string;
  category: 'strategic' | 'luxury';
  color: string;
  glowColor: string;
  yields: TileYields;
  description: string;
}

export const STRATEGIC_RESOURCE_IDS: StrategicResourceId[] = ['iron', 'mithril', 'warhorses'];
export const LUXURY_RESOURCE_IDS: LuxuryResourceId[] = ['elven_wine', 'gemstones', 'silk'];

export const RESOURCE_DEFS: Record<ResourceId, ResourceDef> = {
  iron: {
    id: 'iron',
    name: 'Iron Ore',
    shortLabel: 'Iron',
    category: 'strategic',
    color: '#94a3b8',
    glowColor: '#cbd5e1',
    yields: { food: 0, production: 2, gold: 1, science: 0 },
    description: 'Strategic Ore (+2 Prod, +1 Gold). Supplies Siege engines (+2 capacity; +3 if mined).',
  },
  mithril: {
    id: 'mithril',
    name: 'Mithril Vein',
    shortLabel: 'Mithril',
    category: 'strategic',
    color: '#38bdf8',
    glowColor: '#7dd3fc',
    yields: { food: 0, production: 2, gold: 2, science: 1 },
    description: 'Rare Strategic Alloy (+2 Prod, +2 Gold, +1 Sci). Supplies Unique Champions (+2 capacity; +3 if mined).',
  },
  warhorses: {
    id: 'warhorses',
    name: 'Warhorses',
    shortLabel: 'Horses',
    category: 'strategic',
    color: '#d97706',
    glowColor: '#fbbf24',
    yields: { food: 1, production: 1, gold: 1, science: 0 },
    description: 'Strategic Steeds (+1 Food, +1 Prod, +1 Gold). Supplies Cavalry divisions (+2 capacity; +3 if farmed).',
  },
  elven_wine: {
    id: 'elven_wine',
    name: 'Elven Wine',
    shortLabel: 'Wine',
    category: 'luxury',
    color: '#e11d48',
    glowColor: '#fb7185',
    yields: { food: 1, production: 0, gold: 3, science: 0 },
    description: 'Luxury Vintage (+1 Food, +3 Gold). Grants +4 Empire Happiness for the first controlled source.',
  },
  gemstones: {
    id: 'gemstones',
    name: 'Gemstones',
    shortLabel: 'Gems',
    category: 'luxury',
    color: '#10b981',
    glowColor: '#34d399',
    yields: { food: 0, production: 0, gold: 4, science: 0 },
    description: 'Luxury Jewels (+4 Gold). Grants +4 Empire Happiness for the first controlled source.',
  },
  silk: {
    id: 'silk',
    name: 'Arcane Silk',
    shortLabel: 'Silk',
    category: 'luxury',
    color: '#a855f7',
    glowColor: '#c084fc',
    yields: { food: 0, production: 0, gold: 2, science: 2 },
    description: 'Luxury Fabric (+2 Gold, +2 Sci). Grants +4 Empire Happiness for the first controlled source.',
  },
};

export function getUnitStrategicRequirement(
  slot: UnitSlot
): { resource: StrategicResourceId; amount: number } | undefined {
  if (slot === 'cavalry') return { resource: 'warhorses', amount: 1 };
  if (slot === 'siege') return { resource: 'iron', amount: 1 };
  if (slot === 'unique') return { resource: 'mithril', amount: 1 };
  return undefined;
}

export function getTileBaseYields(terrain: TerrainType): TileYields {
  switch (terrain) {
    case 'plains':
      return { food: 2, production: 1, gold: 1, science: 0 };
    case 'forest':
      return { food: 1, production: 2, gold: 0, science: 1 };
    case 'mountain':
      return { food: 0, production: 2, gold: 1, science: 0 };
    case 'marsh':
      return { food: 1, production: 0, gold: 1, science: 2 };
    case 'water':
      return { food: 2, production: 0, gold: 1, science: 0 };
    case 'city':
      return { food: 2, production: 2, gold: 2, science: 1 };
  }
}

export function getImprovementYieldBonus(
  improvement: TileImprovementType | null | undefined
): TileYields {
  if (improvement === 'farm') return { food: 3, production: 0, gold: 1, science: 0 };
  if (improvement === 'mine') return { food: 0, production: 3, gold: 3, science: 0 };
  if (improvement === 'mana_shrine') return { food: 0, production: 0, gold: 1, science: 3 };
  return { food: 0, production: 0, gold: 0, science: 0 };
}

export function getTileYields(tile: HexTile): TileYields {
  const base = getTileBaseYields(tile.terrain);
  const imp = getImprovementYieldBonus(tile.improvement);
  const res = tile.resource ? RESOURCE_DEFS[tile.resource].yields : { food: 0, production: 0, gold: 0, science: 0 };
  return {
    food: base.food + imp.food + res.food,
    production: base.production + imp.production + res.production,
    gold: base.gold + imp.gold + res.gold,
    science: base.science + imp.science + res.science,
  };
}

export function scoreTileYieldsByFocus(y: TileYields, focus: CityFocus = 'balanced'): number {
  switch (focus) {
    case 'food':
      return y.food * 3.4 + y.production * 1.2 + y.gold * 1.0 + y.science * 1.1;
    case 'production':
      return y.production * 3.4 + y.food * 1.4 + y.gold * 1.0 + y.science * 1.1;
    case 'gold':
      return y.gold * 3.2 + y.food * 1.3 + y.production * 1.2 + y.science * 1.1;
    case 'science':
      return y.science * 3.4 + y.food * 1.3 + y.production * 1.2 + y.gold * 1.0;
    case 'balanced':
    default:
      return y.food * 2.1 + y.production * 2.0 + y.gold * 1.4 + y.science * 1.8;
  }
}

export function getCityWorkableTiles(grid: HexTile[][], city: CityData): HexTile[] {
  if (!city.owner) return [];
  const tiles: HexTile[] = [];
  for (let r = 0; r < grid.length; r++) {
    for (let c = 0; c < grid[r].length; c++) {
      if (c === city.col && r === city.row) continue;
      const t = grid[r][c];
      if (t.owner !== city.owner) continue;
      if (t.terrain === 'city') continue;
      if (t.ownerCityId && t.ownerCityId !== city.id) continue;
      const dist = hexDistance({ col: c, row: r }, city);
      if (!t.ownerCityId && dist > 2) continue;
      if (dist > 3) continue;
      tiles.push(t);
    }
  }
  return tiles;
}

export function resolveCityWorkedTilesFromGrid(
  grid: HexTile[][],
  city: CityData
): {
  workableTiles: HexTile[];
  workedTiles: HexTile[];
  workedKeys: string[];
  lockedKeys: string[];
  workedYields: TileYields;
} {
  const workableTiles = getCityWorkableTiles(grid, city);
  const workableMap = new Map<string, HexTile>();
  for (const t of workableTiles) {
    workableMap.set(hexKey(t.col, t.row), t);
  }

  const maxWorkers = Math.max(1, city.population ?? 1);
  const focus: CityFocus = city.cityFocus ?? 'balanced';

  const validLocked: string[] = [];
  for (const k of city.lockedCitizenKeys ?? []) {
    if (workableMap.has(k) && !validLocked.includes(k) && validLocked.length < maxWorkers) {
      validLocked.push(k);
    }
  }

  const workedSet = new Set<string>(validLocked);
  const workedTiles: HexTile[] = [];
  for (const k of validLocked) {
    const t = workableMap.get(k);
    if (t) workedTiles.push(t);
  }

  if (workedTiles.length < maxWorkers) {
    const remaining = workableTiles
      .filter((t) => !workedSet.has(hexKey(t.col, t.row)))
      .sort((a, b) => {
        const sA = scoreTileYieldsByFocus(getTileYields(a), focus);
        const sB = scoreTileYieldsByFocus(getTileYields(b), focus);
        if (sB !== sA) return sB - sA;
        return hexDistance(a, city) - hexDistance(b, city);
      });

    for (const t of remaining) {
      if (workedTiles.length >= maxWorkers) break;
      const k = hexKey(t.col, t.row);
      workedSet.add(k);
      workedTiles.push(t);
    }
  }

  const centerTile = grid[city.row]?.[city.col];
  const centerYield = centerTile ? getTileYields(centerTile) : getTileBaseYields('city');

  const workedYields: TileYields = {
    food: centerYield.food,
    production: centerYield.production,
    gold: centerYield.gold,
    science: centerYield.science,
  };
  for (const t of workedTiles) {
    const ty = getTileYields(t);
    workedYields.food += ty.food;
    workedYields.production += ty.production;
    workedYields.gold += ty.gold;
    workedYields.science += ty.science;
  }

  const workedKeys = workedTiles.map((t) => hexKey(t.col, t.row));
  city.lockedCitizenKeys = validLocked;
  city.workedTileKeys = workedKeys;

  return {
    workableTiles,
    workedTiles,
    workedKeys,
    lockedKeys: validLocked,
    workedYields,
  };
}

export function resolveCityWorkedTiles(world: WorldState, city: CityData) {
  return resolveCityWorkedTilesFromGrid(world.grid, city);
}

export function toggleCityCitizenLock(
  world: WorldState,
  city: CityData,
  col: number,
  row: number
): { ok: boolean; action: 'locked' | 'unlocked' | 'replaced'; reason?: string } {
  if (col === city.col && row === city.row) {
    return { ok: false, action: 'unlocked', reason: 'City center is always worked' };
  }
  const tile = world.grid[row]?.[col];
  if (!tile || tile.owner !== city.owner || (tile.ownerCityId && tile.ownerCityId !== city.id)) {
    return { ok: false, action: 'unlocked', reason: 'Tile is not owned by this city' };
  }
  const key = hexKey(col, row);
  const maxWorkers = Math.max(1, city.population ?? 1);
  const locked = [...(city.lockedCitizenKeys ?? [])];

  const existingIdx = locked.indexOf(key);
  if (existingIdx >= 0) {
    locked.splice(existingIdx, 1);
    city.lockedCitizenKeys = locked;
    resolveCityWorkedTiles(world, city);
    return { ok: true, action: 'unlocked' };
  }

  if (locked.length >= maxWorkers) {
    // Replace oldest locked citizen so single tap always feels responsive
    locked.shift();
    locked.push(key);
    city.lockedCitizenKeys = locked;
    resolveCityWorkedTiles(world, city);
    return { ok: true, action: 'replaced' };
  }

  locked.push(key);
  city.lockedCitizenKeys = locked;
  resolveCityWorkedTiles(world, city);
  return { ok: true, action: 'locked' };
}

export function resetCityCitizenLocks(world: WorldState, city: CityData) {
  city.lockedCitizenKeys = [];
  resolveCityWorkedTiles(world, city);
}

export function setCityFocus(world: WorldState, city: CityData, focus: CityFocus) {
  city.cityFocus = focus;
  resolveCityWorkedTiles(world, city);
}

export function getBuyTileCost(city: CityData, tile: HexTile): number {
  const dist = Math.max(1, hexDistance({ col: tile.col, row: tile.row }, city));
  const base = dist === 1 ? 40 : dist === 2 ? 65 : 95;
  const resourceSurcharge = tile.resource ? 20 : 0;
  const impSurcharge = tile.improvement ? 10 : 0;
  const boughtCount = city.purchasedTileKeys?.length ?? 0;
  return base + resourceSurcharge + impSurcharge + boughtCount * 5;
}

export interface BuyableTileOption {
  tile: HexTile;
  cost: number;
  yields: TileYields;
}

export function getBuyableTilesForCity(world: WorldState, city: CityData): BuyableTileOption[] {
  if (!city.owner) return [];
  const ownedTerritory = new Set<string>([hexKey(city.col, city.row)]);
  for (let r = 0; r < GRID_ROWS; r++) {
    for (let c = 0; c < GRID_COLS; c++) {
      const t = world.grid[r][c];
      if (t.owner === city.owner && (!t.ownerCityId || t.ownerCityId === city.id)) {
        ownedTerritory.add(hexKey(c, r));
      }
    }
  }

  const seen = new Set<string>();
  const results: BuyableTileOption[] = [];

  for (const okKey of ownedTerritory) {
    const [ocStr, orStr] = okKey.split(',');
    const oc = Number(ocStr);
    const or = Number(orStr);
    for (const nb of getNeighbors(oc, or)) {
      const nk = hexKey(nb.col, nb.row);
      if (seen.has(nk)) continue;
      seen.add(nk);
      const t = world.grid[nb.row]?.[nb.col];
      if (!t || t.owner || t.terrain === 'city') continue;
      const dist = hexDistance(nb, city);
      if (dist > 3) continue;
      // Allow water only if within range 2 (coastal fishing) and focus on land first
      if (t.terrain === 'water' && dist > 2) continue;
      results.push({
        tile: t,
        cost: getBuyTileCost(city, t),
        yields: getTileYields(t),
      });
    }
  }

  results.sort((a, b) => {
    const da = hexDistance(a.tile, city);
    const db = hexDistance(b.tile, city);
    if (da !== db) return da - db;
    const rA = a.tile.resource ? 0 : 1;
    const rB = b.tile.resource ? 0 : 1;
    if (rA !== rB) return rA - rB;
    return a.cost - b.cost;
  });

  return results;
}

export function buyTileForCity(
  world: WorldState,
  city: CityData,
  col: number,
  row: number
): { ok: boolean; cost: number; reason?: string } {
  if (!city.owner) return { ok: false, cost: 0, reason: 'City has no owner' };
  const fState = world.factions[city.owner];
  if (!fState) return { ok: false, cost: 0, reason: 'Invalid faction' };

  const buyable = getBuyableTilesForCity(world, city);
  const match = buyable.find((b) => b.tile.col === col && b.tile.row === row);
  if (!match) {
    return { ok: false, cost: 0, reason: 'Tile is not adjacent to city territory' };
  }
  if (fState.gold < match.cost) {
    return { ok: false, cost: match.cost, reason: `Need ${match.cost} Gold` };
  }

  fState.gold -= match.cost;
  match.tile.owner = city.owner;
  match.tile.ownerCityId = city.id;
  city.purchasedTileKeys = [...(city.purchasedTileKeys ?? []), hexKey(col, row)];
  resolveCityWorkedTiles(world, city);

  return { ok: true, cost: match.cost };
}

export interface StrategicStockpile {
  resource: StrategicResourceId;
  supply: number;
  used: number;
  available: number;
  tileCount: number;
}

export interface FactionResourceSummary {
  strategic: Record<StrategicResourceId, StrategicStockpile>;
  luxuries: Record<LuxuryResourceId, number>;
  uniqueLuxuryCount: number;
}

export function getFactionResourceSummaryFromParts(
  grid: HexTile[][],
  units: UnitInstance[],
  factionId: FactionId
): FactionResourceSummary {
  const strategicSupply: Record<StrategicResourceId, { supply: number; tileCount: number }> = {
    iron: { supply: 0, tileCount: 0 },
    mithril: { supply: 0, tileCount: 0 },
    warhorses: { supply: 0, tileCount: 0 },
  };
  const luxuries: Record<LuxuryResourceId, number> = {
    elven_wine: 0,
    gemstones: 0,
    silk: 0,
  };

  for (let r = 0; r < grid.length; r++) {
    for (let c = 0; c < grid[r].length; c++) {
      const tile = grid[r][c];
      if (tile.owner !== factionId || !tile.resource) continue;
      if (
        tile.resource === 'iron' ||
        tile.resource === 'mithril' ||
        tile.resource === 'warhorses'
      ) {
        const cap = tile.improvement ? 3 : 2;
        strategicSupply[tile.resource].supply += cap;
        strategicSupply[tile.resource].tileCount += 1;
      } else {
        luxuries[tile.resource] += 1;
      }
    }
  }

  const used: Record<StrategicResourceId, number> = {
    iron: 0,
    mithril: 0,
    warhorses: 0,
  };

  for (const u of units) {
    if (u.isRogue || u.isVoid || u.factionId !== factionId || u.hp <= 0) continue;
    const req = getUnitStrategicRequirement(u.slot);
    if (req) {
      used[req.resource] += req.amount;
    }
  }

  const strategic = {
    iron: {
      resource: 'iron' as const,
      supply: strategicSupply.iron.supply,
      used: used.iron,
      available: strategicSupply.iron.supply - used.iron,
      tileCount: strategicSupply.iron.tileCount,
    },
    mithril: {
      resource: 'mithril' as const,
      supply: strategicSupply.mithril.supply,
      used: used.mithril,
      available: strategicSupply.mithril.supply - used.mithril,
      tileCount: strategicSupply.mithril.tileCount,
    },
    warhorses: {
      resource: 'warhorses' as const,
      supply: strategicSupply.warhorses.supply,
      used: used.warhorses,
      available: strategicSupply.warhorses.supply - used.warhorses,
      tileCount: strategicSupply.warhorses.tileCount,
    },
  };

  const uniqueLuxuryCount = LUXURY_RESOURCE_IDS.filter((id) => luxuries[id] > 0).length;

  return {
    strategic,
    luxuries,
    uniqueLuxuryCount,
  };
}

export function getFactionResourceSummary(
  world: WorldState,
  factionId: FactionId
): FactionResourceSummary {
  return getFactionResourceSummaryFromParts(world.grid, world.units, factionId);
}

export const BUILDING_HAPPINESS_BONUS: Partial<Record<CityBuildingId, number>> = {
  market: 2,
  library: 1,
  bank: 3,
  academy: 2,
  grand_foundry: 3,
  grand_citadel: 3,
  deep_runeforge: 3,
  spawning_hive: 3,
  moonwell_sanctuary: 4,
  soul_ossuary: 3,
  magma_altar: 3,
};

export interface HappinessSourceLine {
  label: string;
  delta: number;
}

export type UnhappinessTier = 0 | 1 | 2 | 3;

export interface FactionHappinessSummary {
  netHappiness: number;
  isUnhappy: boolean;
  unhappyTier: UnhappinessTier;
  unhappyLabel: string;
  goldenAgePoints: number;
  goldenAgeTarget: number;
  goldenAgeTurns: number;
  isGoldenAge: boolean;
  growthPenaltyPct: number;
  productionPenaltyPct: number;
  canTrainSettlers: boolean;
  combatPenaltyPct: number;
  rebelRisk: boolean;
  occupiedCitiesCount: number;
  goldenAgeGoldBonusPct: number;
  goldenAgeProductionBonusPct: number;
  sources: HappinessSourceLine[];
}

export const GOLDEN_AGE_TARGET_POINTS = 100;
export const GOLDEN_AGE_DURATION_TURNS = 10;
export const COURTHOUSE_GOLD_COST = 80;

export function isCityOccupiedUnpacified(city: CityData, factionId: FactionId): boolean {
  return Boolean(
    city.owner === factionId &&
      city.originalOwner &&
      city.originalOwner !== factionId &&
      !city.hasCourthouse &&
      city.building !== 'grand_citadel'
  );
}

export function getFactionHappinessSummaryFromParts(
  grid: HexTile[][],
  cities: CityData[],
  factionId: FactionId,
  fState?: FactionState | null,
  wonders?: CompletedWonderRecord[],
  units?: UnitInstance[]
): FactionHappinessSummary {
  const ownedCities = cities.filter((c) => c.owner === factionId);
  const resSummary = getFactionResourceSummaryFromParts(grid, [], factionId);
  const ideologyBonuses = computeIdeologyBonuses(fState?.ideology, fState?.ideologyTenets);

  const sources: HappinessSourceLine[] = [];
  let net = 0;
  let occupiedCitiesCount = 0;

  if (ownedCities.length > 0) {
    net += 10;
    sources.push({ label: 'Realm Stability', delta: 10 });

    let normalCities = 0;
    let normalPop = 0;
    let occupiedPop = 0;

    for (const c of ownedCities) {
      const pop = c.population ?? 1;
      if (isCityOccupiedUnpacified(c, factionId)) {
        occupiedCitiesCount += 1;
        occupiedPop += pop;
      } else {
        normalCities += 1;
        normalPop += pop;
      }
    }

    if (normalCities > 0) {
      const cityPenalty = -normalCities * 3;
      net += cityPenalty;
      sources.push({
        label: `Cities (${normalCities} × -3)`,
        delta: cityPenalty,
      });
    }

    if (occupiedCitiesCount > 0) {
      const occCityPenalty = -occupiedCitiesCount * 5;
      net += occCityPenalty;
      sources.push({
        label: `Occupied Cities (${occupiedCitiesCount} × -5)`,
        delta: occCityPenalty,
      });
    }

    const rawNormalPopPenalty = normalPop * 1;
    const rawOccupiedPopPenalty = occupiedPop * 1.34;
    let totalPopPenalty = Math.round(rawNormalPopPenalty + rawOccupiedPopPenalty);
    if (ideologyBonuses.popUnhappinessReductionPct > 0 && totalPopPenalty > 0) {
      const reduced = Math.floor(
        totalPopPenalty * (1 - ideologyBonuses.popUnhappinessReductionPct / 100)
      );
      totalPopPenalty = reduced;
    }
    if (totalPopPenalty > 0) {
      net -= totalPopPenalty;
      sources.push({
        label:
          ideologyBonuses.popUnhappinessReductionPct > 0
            ? `Population (${normalPop + occupiedPop}, -${ideologyBonuses.popUnhappinessReductionPct}% Suffrage)`
            : occupiedPop > 0
            ? `Population (${normalPop} + ${occupiedPop} Occupied)`
            : `Population (${normalPop})`,
        delta: -totalPopPenalty,
      });
    }
  } else {
    net += 8;
    sources.push({ label: 'Nomadic Warband', delta: 8 });
  }

  if (resSummary.uniqueLuxuryCount > 0) {
    const luxBonus = resSummary.uniqueLuxuryCount * 4;
    net += luxBonus;
    sources.push({
      label: `Luxury Resources (${resSummary.uniqueLuxuryCount} unique × +4)`,
      delta: luxBonus,
    });
  }

  let buildingHappiness = 0;
  for (const c of ownedCities) {
    if (c.building) {
      buildingHappiness += BUILDING_HAPPINESS_BONUS[c.building] ?? 0;
    }
  }
  if (buildingHappiness > 0) {
    net += buildingHappiness;
    sources.push({ label: 'City Buildings', delta: buildingHappiness });
  }

  let wonderHappiness = 0;
  let ownedWonderCount = 0;
  for (const w of wonders ?? []) {
    if (w.owner !== factionId) continue;
    ownedWonderCount += 1;
    if (w.wonderId === 'grand_colosseum') wonderHappiness += 6;
    else if (w.wonderId === 'crown_of_thalmorin') wonderHappiness += 4;
    else if (w.wonderId === 'golden_bazaar') wonderHappiness += 3;
  }
  if (wonderHappiness > 0) {
    net += wonderHappiness;
    sources.push({ label: 'World Wonders', delta: wonderHappiness });
  }

  if (fState?.doctrine) {
    const docHappy = computeDoctrineBonuses(fState.doctrine, fState.era).happinessBonus;
    if (docHappy > 0) {
      net += docHappy;
      sources.push({ label: 'Kingdom Doctrine', delta: docHappy });
    }
  }

  if (fState?.ideology) {
    let ideologyHappy = 0;
    if (ideologyBonuses.wonderCulturalHappyEach > 0) {
      const culturalBuildingCount = ownedCities.filter(
        (c) =>
          c.building === 'library' ||
          c.building === 'academy' ||
          c.building === 'moonwell_sanctuary'
      ).length;
      ideologyHappy +=
        (ownedWonderCount + culturalBuildingCount) * ideologyBonuses.wonderCulturalHappyEach;
    }
    if (ideologyBonuses.buildingCityHappy > 0) {
      const builtCities = ownedCities.filter((c) => c.building !== null).length;
      ideologyHappy += builtCities * ideologyBonuses.buildingCityHappy;
    }
    if (ideologyBonuses.garrisonCityHappy > 0) {
      const fortifiedCities = ownedCities.filter((c) => {
        if (c.defenseLevel >= 2 || c.building === 'grand_citadel' || c.building === 'grand_foundry') {
          return true;
        }
        return Boolean(
          units?.some(
            (u) =>
              !u.isRogue &&
              u.factionId === factionId &&
              u.hp > 0 &&
              !isCivilianUnit(u) &&
              u.col === c.col &&
              u.row === c.row
          )
        );
      }).length;
      ideologyHappy += fortifiedCities * ideologyBonuses.garrisonCityHappy;
    }
    if (ideologyHappy > 0) {
      net += ideologyHappy;
      sources.push({
        label: `${IDEOLOGIES[fState.ideology].name} Tenets`,
        delta: ideologyHappy,
      });
    }
  }

  const goldenAgeTurns = fState?.goldenAgeTurns ?? 0;
  const goldenAgePoints = fState?.goldenAgePoints ?? 0;
  const isGoldenAge = goldenAgeTurns > 0;
  const isUnhappy = net < 0;

  let unhappyTier: UnhappinessTier = 0;
  let unhappyLabel = 'Content';
  let growthPenaltyPct = 0;
  let productionPenaltyPct = 0;
  let canTrainSettlers = true;
  let combatPenaltyPct = 0;
  let rebelRisk = false;

  if (net <= -20) {
    unhappyTier = 3;
    growthPenaltyPct = 75;
    productionPenaltyPct = 50;
    canTrainSettlers = false;
    combatPenaltyPct = Math.min(75, Math.abs(net) * 2);
    rebelRisk = true;
    unhappyLabel = `Tier 3 Revolt (-75% Growth, -50% Prod, No Settlers, -${combatPenaltyPct}% Combat, Rebels Spawning)`;
  } else if (net <= -10) {
    unhappyTier = 2;
    growthPenaltyPct = 75;
    productionPenaltyPct = 50;
    canTrainSettlers = false;
    combatPenaltyPct = Math.min(75, Math.abs(net) * 2);
    unhappyLabel = `Tier 2 Very Unhappy (-75% Growth, -50% Prod, No Settlers, -${combatPenaltyPct}% Combat)`;
  } else if (net <= -1) {
    unhappyTier = 1;
    growthPenaltyPct = 75;
    unhappyLabel = 'Tier 1 Unhappy (-75% City Food Growth)';
  }

  return {
    netHappiness: net,
    isUnhappy,
    unhappyTier,
    unhappyLabel,
    goldenAgePoints,
    goldenAgeTarget: GOLDEN_AGE_TARGET_POINTS,
    goldenAgeTurns,
    isGoldenAge,
    growthPenaltyPct,
    productionPenaltyPct,
    canTrainSettlers,
    combatPenaltyPct,
    rebelRisk,
    occupiedCitiesCount,
    goldenAgeGoldBonusPct: isGoldenAge ? 20 : 0,
    goldenAgeProductionBonusPct: isGoldenAge ? 20 : 0,
    sources,
  };
}

export function getFactionHappinessSummary(
  world: WorldState,
  factionId: FactionId
): FactionHappinessSummary {
  return getFactionHappinessSummaryFromParts(
    world.grid,
    world.cities,
    factionId,
    world.factions[factionId],
    world.wonders,
    world.units
  );
}

export function isCityHappinessEligibleBuilding(buildingId: CityBuildingId): boolean {
  return (BUILDING_HAPPINESS_BONUS[buildingId] ?? 0) > 0 && Boolean(CITY_BUILDINGS[buildingId]);
}
