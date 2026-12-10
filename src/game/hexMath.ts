import { AbyssalRiftPortal, CityData, DiplomacyRelation, Era, FactionId, HexCoord, HexTile, UnitInstance } from './types';
import { computeTechBonuses, getEffectiveBlueprint } from './factions';

export const GRID_COLS = 16;
export const GRID_ROWS = 12;
export const HEX_RADIUS = 44;
export const TILT_Y = 0.69;
export const HEX_WIDTH = Math.sqrt(3) * HEX_RADIUS;
export const HEX_HEIGHT = 2 * HEX_RADIUS * TILT_Y;

export function getDiplomacyKey(a: FactionId, b: FactionId): string {
  return a < b ? `${a}__${b}` : `${b}__${a}`;
}

export function areFactionsAtWar(
  diplomacy: Record<string, DiplomacyRelation> | undefined,
  a: FactionId,
  b: FactionId
): boolean {
  if (a === b) return false;
  if (!diplomacy) return true;
  return diplomacy[getDiplomacyKey(a, b)]?.status === 'war';
}

export function areUnitsAllied(a: UnitInstance, b: UnitInstance): boolean {
  if (a.isRogue && b.isRogue) return true;
  if (a.isRogue || b.isRogue) return false;
  return a.factionId === b.factionId;
}

export function areUnitsHostile(
  diplomacy: Record<string, DiplomacyRelation> | undefined,
  a: UnitInstance,
  b: UnitInstance
): boolean {
  if (a.isRogue && b.isRogue) return false;
  if (Boolean(a.isRogue) !== Boolean(b.isRogue)) return true;
  return areFactionsAtWar(diplomacy, a.factionId, b.factionId);
}

export function isCivilianUnit(u: Pick<UnitInstance, 'isCivilian' | 'slot'>): boolean {
  return Boolean(
    u.isCivilian ||
      u.slot === 'settler' ||
      u.slot === 'builder' ||
      u.slot === 'caravan' ||
      u.slot === 'trade_ship'
  );
}

export function isTraderUnit(u: Pick<UnitInstance, 'slot'>): boolean {
  return u.slot === 'caravan' || u.slot === 'trade_ship';
}

export function canEnterFactionTerritory(
  diplomacy: Record<string, DiplomacyRelation> | undefined,
  unitFaction: FactionId,
  tileOwner: FactionId | null | undefined,
  isRogue = false,
  isTrader = false
): boolean {
  if (isRogue) return true;
  if (!tileOwner || tileOwner === unitFaction || !diplomacy) return true;
  const rel = diplomacy[getDiplomacyKey(unitFaction, tileOwner)];
  if (!rel) return isTrader;
  if (isTrader) return rel.status === 'peace';
  return Boolean(rel.status === 'war' || rel.openBorders);
}

export function isMovementTrespass(
  diplomacy: Record<string, DiplomacyRelation> | undefined,
  unit: Pick<UnitInstance, 'factionId' | 'isRogue' | 'slot'>,
  tileOwner: FactionId | null | undefined
): FactionId | null {
  if (unit.isRogue || isTraderUnit(unit) || !tileOwner || tileOwner === unit.factionId || !diplomacy) {
    return null;
  }
  const rel = diplomacy[getDiplomacyKey(unit.factionId, tileOwner)];
  if (!rel || (rel.status === 'peace' && !rel.openBorders)) {
    return tileOwner;
  }
  return null;
}

export function hexKey(col: number, row: number): string {
  return `${col},${row}`;
}

export function hexToPixel(col: number, row: number): { x: number; y: number } {
  const x = HEX_WIDTH * (col + (row & 1 ? 0.5 : 0));
  const y = 1.5 * HEX_RADIUS * row * TILT_Y;
  return { x, y };
}

function oddrToCube(col: number, row: number): { x: number; y: number; z: number } {
  const x = col - ((row - (row & 1)) >> 1);
  const z = row;
  const y = -x - z;
  return { x, y, z };
}

function cubeToOddr(x: number, z: number): HexCoord {
  const col = x + ((z - (z & 1)) >> 1);
  const row = z;
  return { col, row };
}

function cubeRound(fx: number, fy: number, fz: number): { x: number; y: number; z: number } {
  let rx = Math.round(fx);
  let ry = Math.round(fy);
  let rz = Math.round(fz);

  const xDiff = Math.abs(rx - fx);
  const yDiff = Math.abs(ry - fy);
  const zDiff = Math.abs(rz - fz);

  if (xDiff > yDiff && xDiff > zDiff) {
    rx = -ry - rz;
  } else if (yDiff > zDiff) {
    ry = -rx - rz;
  } else {
    rz = -rx - ry;
  }

  return { x: rx, y: ry, z: rz };
}

export function pixelToHex(px: number, py: number): HexCoord | null {
  const unTiltedY = py / TILT_Y;
  const q = ((Math.sqrt(3) / 3) * px - (1 / 3) * unTiltedY) / HEX_RADIUS;
  const r = ((2 / 3) * unTiltedY) / HEX_RADIUS;
  const cube = cubeRound(q, -q - r, r);
  const { col, row } = cubeToOddr(cube.x, cube.z);
  if (col < 0 || col >= GRID_COLS || row < 0 || row >= GRID_ROWS) {
    return null;
  }
  return { col, row };
}

export function hexDistance(a: HexCoord, b: HexCoord): number {
  const ac = oddrToCube(a.col, a.row);
  const bc = oddrToCube(b.col, b.row);
  return Math.max(Math.abs(ac.x - bc.x), Math.abs(ac.y - bc.y), Math.abs(ac.z - bc.z));
}

const EVEN_ROW_DIRS: [number, number][] = [
  [+1, 0],
  [0, -1],
  [-1, -1],
  [-1, 0],
  [-1, +1],
  [0, +1],
];

const ODD_ROW_DIRS: [number, number][] = [
  [+1, 0],
  [+1, -1],
  [0, -1],
  [-1, 0],
  [0, +1],
  [+1, +1],
];

export function getNeighbors(col: number, row: number): HexCoord[] {
  const dirs = row & 1 ? ODD_ROW_DIRS : EVEN_ROW_DIRS;
  const out: HexCoord[] = [];
  for (const [dc, dr] of dirs) {
    const nc = col + dc;
    const nr = row + dr;
    if (nc >= 0 && nc < GRID_COLS && nr >= 0 && nr < GRID_ROWS) {
      out.push({ col: nc, row: nr });
    }
  }
  return out;
}

export function isCityCoastal(grid: HexTile[][], city: Pick<CityData, 'col' | 'row'>): boolean {
  return getNeighbors(city.col, city.row).some((nb) => grid[nb.row]?.[nb.col]?.terrain === 'water');
}

export function getTerrainDefenseBonus(terrain: HexTile['terrain']): number {
  switch (terrain) {
    case 'forest':
      return 5;
    case 'marsh':
      return 0;
    case 'mountain':
      return 6;
    case 'city':
      return 7;
    case 'water':
      return 0;
    case 'plains':
    default:
      return 0;
  }
}

export function getTerrainDefensePct(terrain: HexTile['terrain']): number {
  switch (terrain) {
    case 'forest':
      return 25;
    case 'mountain':
      return 25;
    case 'city':
      return 25;
    case 'marsh':
      return -15;
    case 'water':
    case 'plains':
    default:
      return 0;
  }
}

export function isHexOccupiedByMilitary(
  units: UnitInstance[],
  col: number,
  row: number,
  excludeUnitId?: string
): boolean {
  return units.some(
    (u) =>
      u.hp > 0 &&
      u.id !== excludeUnitId &&
      !isCivilianUnit(u) &&
      u.col === col &&
      u.row === row
  );
}

export function getEnemyZocHexes(
  unit: UnitInstance,
  units: UnitInstance[],
  diplomacy?: Record<string, DiplomacyRelation>
): Set<string> {
  const zoc = new Set<string>();
  for (const u of units) {
    if (u.hp <= 0 || isCivilianUnit(u) || u.attack <= 0) continue;
    if (!areUnitsHostile(diplomacy, unit, u)) continue;
    for (const nb of getNeighbors(u.col, u.row)) {
      zoc.add(hexKey(nb.col, nb.row));
    }
  }
  return zoc;
}

export function getUnitMoveCost(
  tile: HexTile,
  unit: UnitInstance,
  era: Era,
  researchedTechIds?: string[],
  grid?: HexTile[][]
): number {
  const hasPathfinder = Boolean(unit.promotions?.includes('pathfinder'));

  if (unit.isVoid) {
    const isDreadlord = unit.voidTier === 'dreadlord';
    if (tile.terrain === 'water') return tile.hasBridge ? 1 : isDreadlord ? 2 : Infinity;
    if (tile.terrain === 'mountain') return isDreadlord ? 1 : 2;
    return 1;
  }

  if (unit.isRogue) {
    if (tile.terrain === 'water') return tile.hasBridge ? 1 : Infinity;
    if (tile.terrain === 'mountain') return Infinity;
    if (tile.terrain === 'forest' || tile.terrain === 'marsh') {
      return hasPathfinder ? 1 : 2;
    }
    return 1;
  }

  // Trade Ship moves exclusively across Water tiles and Coastal City ports
  if (unit.slot === 'trade_ship') {
    if (tile.terrain === 'water') return 1;
    if (tile.terrain === 'city') {
      if (!grid || isCityCoastal(grid, tile)) return 1;
    }
    return Infinity;
  }

  // Built Roads reduce land movement cost to 0.5 for friendly units
  const isFriendlyRoad =
    Boolean(tile.hasRoad) &&
    tile.terrain !== 'water' &&
    tile.terrain !== 'mountain' &&
    (!tile.roadFactionId ||
      tile.roadFactionId === unit.factionId ||
      tile.owner === unit.factionId);
  if (isFriendlyRoad) {
    return 0.5;
  }

  const bp = getEffectiveBlueprint(unit.factionId, era, unit.slot, researchedTechIds);
  const bonuses = researchedTechIds
    ? computeTechBonuses(unit.factionId, researchedTechIds)
    : null;
  const isFlying = Boolean(bp.flying);
  const ignoresTerrain =
    isFlying ||
    Boolean(bp.ignoresTerrain) ||
    (unit.factionId === 'draconic' && era >= 3) ||
    Boolean(bonuses?.ignoreAllTerrain);

  if (tile.terrain === 'water') {
    if (tile.hasBridge || ignoresTerrain) return 1;
    if (bonuses?.canEmbarkWater) return bonuses.fastTerrain ? 1 : 2;
    return Infinity;
  }
  if (tile.terrain === 'mountain') {
    if (unit.factionId === 'ironforge' || ignoresTerrain) return 1;
    if (unit.slot === 'builder') return bonuses?.fastTerrain ? 1 : 2;
    if (bonuses?.canTraverseMountains) return bonuses.fastTerrain ? 1 : 2;
    return Infinity;
  }
  if (tile.terrain === 'forest') {
    if (unit.factionId === 'sylvan' || ignoresTerrain || hasPathfinder) return 1;
    return 2;
  }
  if (tile.terrain === 'marsh') {
    if (
      unit.factionId === 'devourer' ||
      unit.factionId === 'sylvan' ||
      ignoresTerrain ||
      hasPathfinder
    ) {
      return 1;
    }
    return 2;
  }
  return 1;
}

export function getReachableHexesWithMeta(
  unit: UnitInstance,
  era: Era,
  grid: HexTile[][],
  units: UnitInstance[],
  cities: CityData[],
  researchedTechIds?: string[],
  diplomacy?: Record<string, DiplomacyRelation>,
  rifts?: AbyssalRiftPortal[],
  allowTrespass = false
): { reachable: Map<string, number>; zocStopKeys: Set<string> } {
  const result = new Map<string, number>();
  const zocStopKeys = new Set<string>();
  if (unit.movesLeft <= 0 || unit.rooted) return { reachable: result, zocStopKeys };

  const isCiv = isCivilianUnit(unit);
  const isTrader = isTraderUnit(unit);

  const activeRiftSet = new Set<string>();
  if (rifts) {
    for (const r of rifts) {
      if (r.hp > 0) activeRiftSet.add(hexKey(r.col, r.row));
    }
  }

  const occupiedByFriend = new Set<string>();
  const occupiedByOther = new Set<string>();
  const occupiedByHostileTrader = new Set<string>();
  const guardedByHostileMilitary = new Set<string>();

  for (const u of units) {
    if (u.id === unit.id || u.hp <= 0) continue;
    const k = hexKey(u.col, u.row);
    if (areUnitsAllied(unit, u)) {
      occupiedByFriend.add(k);
    } else {
      occupiedByOther.add(k);
      if (areUnitsHostile(diplomacy, unit, u) && isTraderUnit(u)) {
        occupiedByHostileTrader.add(k);
      } else {
        guardedByHostileMilitary.add(k);
      }
    }
  }

  const neutralCitySet = new Set<string>();
  const rivalCitySet = new Set<string>();
  for (const c of cities) {
    const ck = hexKey(c.col, c.row);
    if (unit.isRogue) {
      rivalCitySet.add(ck);
    } else if (c.owner === null) {
      neutralCitySet.add(ck);
    } else if (c.owner !== unit.factionId) {
      if (isTrader && !areFactionsAtWar(diplomacy, unit.factionId, c.owner)) {
        // Traders at peace can navigate to peaceful rival city ports
      } else {
        rivalCitySet.add(ck);
      }
    }
  }

  const enemyZocHexes = getEnemyZocHexes(unit, units, diplomacy);

  // Dijkstra for movement points (supports 0.5 road steps & Zone of Control)
  const bestCost = new Map<string, number>();
  const startKey = hexKey(unit.col, unit.row);
  bestCost.set(startKey, 0);

  const queue: { col: number; row: number; cost: number }[] = [
    { col: unit.col, row: unit.row, cost: 0 },
  ];

  while (queue.length > 0) {
    queue.sort((a, b) => a.cost - b.cost);
    const curr = queue.shift()!;
    const cKey = hexKey(curr.col, curr.row);
    if (curr.cost > (bestCost.get(cKey) ?? Infinity)) continue;
    const currInEnemyZoc = enemyZocHexes.has(cKey);

    for (const nb of getNeighbors(curr.col, curr.row)) {
      const nKey = hexKey(nb.col, nb.row);
      if (rivalCitySet.has(nKey) || activeRiftSet.has(nKey)) continue; // cannot enter hostile city center or live Abyssal Rift portal

      const isPlunderTarget =
        !isCiv &&
        unit.attack > 0 &&
        occupiedByHostileTrader.has(nKey) &&
        !guardedByHostileMilitary.has(nKey);

      if (occupiedByOther.has(nKey) && !isPlunderTarget) continue; // blocked unless plundering unguarded hostile trader

      if (isCiv && !isTrader && neutralCitySet.has(nKey)) continue; // settlers/builders cannot capture cities

      const tile = grid[nb.row][nb.col];
      const canEnter = canEnterFactionTerritory(
        diplomacy,
        unit.factionId,
        tile.owner,
        Boolean(unit.isRogue),
        isTrader
      );
      const isTrespassHex = allowTrespass && !canEnter && !isTrader && !unit.isRogue;
      if (!canEnter && !isTrespassHex) {
        continue; // requires War or Open Borders (or Peace for Traders) to enter rival cultural territory
      }

      const stepCost = getUnitMoveCost(tile, unit, era, researchedTechIds, grid);
      if (!Number.isFinite(stepCost)) continue;

      const rawNextCost = Math.round((curr.cost + stepCost) * 100) / 100;
      const canStepOne = curr.cost === 0 && unit.movesLeft === unit.move && Number.isFinite(stepCost);
      if (rawNextCost > unit.movesLeft + 1e-6 && !canStepOne) continue;

      // Zone of Control: moving from a tile adjacent to a hostile military unit to another
      // tile adjacent to a hostile military unit immediately expends all remaining movement.
      const nextInEnemyZoc = enemyZocHexes.has(nKey);
      const zocLocked = currInEnemyZoc && nextInEnemyZoc;
      const nextCost = zocLocked ? Math.max(rawNextCost, unit.movesLeft) : rawNextCost;

      if (nextCost < (bestCost.get(nKey) ?? Infinity)) {
        bestCost.set(nKey, nextCost);
        if (!occupiedByFriend.has(nKey)) {
          result.set(nKey, nextCost);
          if (zocLocked) {
            zocStopKeys.add(nKey);
          } else {
            zocStopKeys.delete(nKey);
          }
        }
        // Moving onto a neutral city, plundering a hostile trader, trespassing, or triggering ZoC stops traversal
        if (!neutralCitySet.has(nKey) && !isPlunderTarget && !isTrespassHex && !zocLocked) {
          queue.push({ col: nb.col, row: nb.row, cost: nextCost });
        }
      }
    }
  }

  return { reachable: result, zocStopKeys };
}

export function getReachableHexes(
  unit: UnitInstance,
  era: Era,
  grid: HexTile[][],
  units: UnitInstance[],
  cities: CityData[],
  researchedTechIds?: string[],
  diplomacy?: Record<string, DiplomacyRelation>,
  rifts?: AbyssalRiftPortal[],
  allowTrespass = false
): Map<string, number> {
  return getReachableHexesWithMeta(
    unit,
    era,
    grid,
    units,
    cities,
    researchedTechIds,
    diplomacy,
    rifts,
    allowTrespass
  ).reachable;
}

export function getAttackableTargets(
  unit: UnitInstance,
  units: UnitInstance[],
  cities: CityData[],
  diplomacy?: Record<string, DiplomacyRelation>,
  rifts?: AbyssalRiftPortal[]
): { enemyUnitKeys: Set<string>; enemyCityKeys: Set<string>; enemyRiftKeys: Set<string> } {
  const enemyUnitKeys = new Set<string>();
  const enemyCityKeys = new Set<string>();
  const enemyRiftKeys = new Set<string>();
  if (
    unit.hasAttacked ||
    unit.attack <= 0 ||
    isCivilianUnit(unit)
  ) {
    return { enemyUnitKeys, enemyCityKeys, enemyRiftKeys };
  }

  const unitPosMap = new Map<string, UnitInstance>();
  for (const u of units) {
    if (u.hp > 0) unitPosMap.set(hexKey(u.col, u.row), u);
  }

  for (const u of units) {
    if (u.hp <= 0) continue;
    if (!areUnitsHostile(diplomacy, unit, u)) continue;
    const dist = hexDistance({ col: unit.col, row: unit.row }, { col: u.col, row: u.row });
    if (dist <= unit.range && dist >= 1) {
      enemyUnitKeys.add(hexKey(u.col, u.row));
    }
  }

  if (!unit.isRogue) {
    for (const c of cities) {
      if (c.owner === unit.factionId) continue;
      if (c.owner !== null && !areFactionsAtWar(diplomacy, unit.factionId, c.owner)) continue;

      const cKey = hexKey(c.col, c.row);
      // If an enemy unit is garrisoned on the city, targeting that hex attacks the unit first
      const garrison = unitPosMap.get(cKey);
      if (garrison) continue;

      const dist = hexDistance({ col: unit.col, row: unit.row }, { col: c.col, row: c.row });
      if (dist <= unit.range && dist >= 1) {
        enemyCityKeys.add(cKey);
      }
    }

    if (rifts) {
      for (const r of rifts) {
        if (r.hp <= 0) continue;
        const rKey = hexKey(r.col, r.row);
        if (unitPosMap.get(rKey)) continue;
        const dist = hexDistance({ col: unit.col, row: unit.row }, { col: r.col, row: r.row });
        if (dist <= unit.range && dist >= 1) {
          enemyRiftKeys.add(rKey);
        }
      }
    }
  }

  return { enemyUnitKeys, enemyCityKeys, enemyRiftKeys };
}

export function getFactionTerrainTag(factionId: FactionId): string {
  switch (factionId) {
    case 'sylvan':
      return 'Forest Strider';
    case 'ironforge':
      return 'Mountaineer';
    case 'draconic':
      return 'Skybound Era III+';
    default:
      return '';
  }
}
