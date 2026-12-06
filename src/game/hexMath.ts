import { CityData, Era, FactionId, HexCoord, HexTile, UnitInstance } from './types';
import { getEffectiveBlueprint } from './factions';

export const GRID_COLS = 16;
export const GRID_ROWS = 12;
export const HEX_RADIUS = 44;
export const TILT_Y = 0.69;
export const HEX_WIDTH = Math.sqrt(3) * HEX_RADIUS;
export const HEX_HEIGHT = 2 * HEX_RADIUS * TILT_Y;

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

export function getTerrainDefenseBonus(terrain: HexTile['terrain']): number {
  switch (terrain) {
    case 'forest':
      return 5;
    case 'marsh':
      return 3;
    case 'mountain':
      return 8;
    case 'city':
      return 7;
    case 'water':
      return 0;
    case 'plains':
    default:
      return 0;
  }
}

export function getUnitMoveCost(
  tile: HexTile,
  unit: UnitInstance,
  era: Era
): number {
  const bp = getEffectiveBlueprint(unit.factionId, era, unit.slot === 'primary' ? 0 : 1);
  const isFlying = Boolean(bp.flying);
  const ignoresTerrain =
    isFlying || (unit.factionId === 'draconic' && era >= 3);

  if (tile.terrain === 'water') {
    if (tile.hasBridge || ignoresTerrain) return 1;
    return Infinity;
  }
  if (tile.terrain === 'mountain') {
    if (unit.factionId === 'ironforge' || ignoresTerrain) return 1;
    return Infinity;
  }
  if (tile.terrain === 'forest') {
    if (unit.factionId === 'sylvan' || ignoresTerrain) return 1;
    return 2;
  }
  if (tile.terrain === 'marsh') {
    if (unit.factionId === 'devourer' || unit.factionId === 'sylvan' || ignoresTerrain) return 1;
    return 2;
  }
  return 1;
}

export function getReachableHexes(
  unit: UnitInstance,
  era: Era,
  grid: HexTile[][],
  units: UnitInstance[],
  cities: CityData[]
): Map<string, number> {
  const result = new Map<string, number>();
  if (unit.movesLeft <= 0) return result;

  const occupiedByFriend = new Set<string>();
  const occupiedByEnemy = new Set<string>();
  for (const u of units) {
    if (u.id === unit.id || u.hp <= 0) continue;
    if (u.factionId === unit.factionId) occupiedByFriend.add(hexKey(u.col, u.row));
    else occupiedByEnemy.add(hexKey(u.col, u.row));
  }

  const enemyCitySet = new Set<string>();
  for (const c of cities) {
    if (c.owner !== unit.factionId) {
      enemyCitySet.add(hexKey(c.col, c.row));
    }
  }

  // Dijkstra for movement points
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

    for (const nb of getNeighbors(curr.col, curr.row)) {
      const nKey = hexKey(nb.col, nb.row);
      if (occupiedByEnemy.has(nKey)) continue; // cannot walk onto occupied enemy hex

      const tile = grid[nb.row][nb.col];
      const stepCost = getUnitMoveCost(tile, unit, era);
      if (!Number.isFinite(stepCost)) continue;

      const nextCost = curr.cost + stepCost;
      // Allow moving at least 1 hex if unit has full movesLeft and terrain cost <= movesLeft
      if (nextCost > unit.movesLeft) continue;

      if (nextCost < (bestCost.get(nKey) ?? Infinity)) {
        bestCost.set(nKey, nextCost);
        // You cannot stop on a friendly unit, though you can pass through it
        if (!occupiedByFriend.has(nKey)) {
          result.set(nKey, nextCost);
        }
        // Moving onto an enemy/neutral city captures or stops movement there if unguarded
        if (!enemyCitySet.has(nKey)) {
          queue.push({ col: nb.col, row: nb.row, cost: nextCost });
        }
      }
    }
  }

  return result;
}

export function getAttackableTargets(
  unit: UnitInstance,
  units: UnitInstance[],
  cities: CityData[]
): { enemyUnitKeys: Set<string>; enemyCityKeys: Set<string> } {
  const enemyUnitKeys = new Set<string>();
  const enemyCityKeys = new Set<string>();
  if (unit.hasAttacked) return { enemyUnitKeys, enemyCityKeys };

  const unitPosMap = new Map<string, UnitInstance>();
  for (const u of units) {
    if (u.hp > 0) unitPosMap.set(hexKey(u.col, u.row), u);
  }

  for (const u of units) {
    if (u.hp <= 0 || u.factionId === unit.factionId) continue;
    const dist = hexDistance({ col: unit.col, row: unit.row }, { col: u.col, row: u.row });
    if (dist <= unit.range && dist >= 1) {
      enemyUnitKeys.add(hexKey(u.col, u.row));
    }
  }

  for (const c of cities) {
    if (c.owner === unit.factionId) continue;
    const cKey = hexKey(c.col, c.row);
    // If an enemy unit is garrisoned on the city, targeting that hex attacks the unit first
    const garrison = unitPosMap.get(cKey);
    if (garrison && garrison.factionId !== unit.factionId) continue;
    if (garrison && garrison.factionId === unit.factionId) continue;

    const dist = hexDistance({ col: unit.col, row: unit.row }, { col: c.col, row: c.row });
    if (dist <= unit.range && dist >= 1) {
      enemyCityKeys.add(cKey);
    }
  }

  return { enemyUnitKeys, enemyCityKeys };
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
