import { CityData, FactionId, HexTile, ResourceId, TerrainType } from './types';
import { getNeighbors, GRID_COLS, GRID_ROWS, hexDistance, hexKey } from './hexMath';

const SEED_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateRandomSeedCode(): string {
  let code = '#';
  for (let i = 0; i < 5; i++) {
    code += SEED_ALPHABET[Math.floor(Math.random() * SEED_ALPHABET.length)];
  }
  const suffix = Math.floor(Math.random() * 9) + 1;
  return `${code}-${suffix}`;
}

export function hashSeedCode(seed: string | number): number {
  const str = String(seed).trim().toUpperCase();
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h === 0 ? 123456789 : h;
}

function seededRandom(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function hash2D(ix: number, iy: number, seed: number): number {
  let h = (ix * 374761393 + iy * 668265263 + seed * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = h ^ (h >>> 16);
  return (h >>> 0) / 4294967296;
}

function smoothstep(t: number): number {
  return t * t * (3 - 2 * t);
}

function valueNoise2D(x: number, y: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = smoothstep(x - ix);
  const fy = smoothstep(y - iy);

  const a = hash2D(ix, iy, seed);
  const b = hash2D(ix + 1, iy, seed);
  const c = hash2D(ix, iy + 1, seed);
  const d = hash2D(ix + 1, iy + 1, seed);

  const top = a + (b - a) * fx;
  const bot = c + (d - c) * fx;
  return top + (bot - top) * fy;
}

function fbm2D(x: number, y: number, seed: number): number {
  const n1 = valueNoise2D(x, y, seed) * 0.58;
  const n2 = valueNoise2D(x * 2.1 + 7.3, y * 2.1 + 3.1, seed ^ 0x9e3779b9) * 0.28;
  const n3 = valueNoise2D(x * 4.3 + 13.7, y * 4.3 + 19.2, seed ^ 0x85ebca6b) * 0.14;
  return n1 + n2 + n3;
}

export const CAPITAL_NAMES: Record<FactionId, string> = {
  terran: 'Valengrad',
  sylvan: 'Aethelgard',
  devourer: 'Gorgon Maw',
  ironforge: 'Kazad-Barak',
  necropolis: 'Mor-Thalor',
  draconic: 'Pyrepeak',
};

export interface StartingSpawn {
  owner: FactionId;
  col: number;
  row: number;
}

export interface GeneratedMap {
  seedCode: string;
  grid: HexTile[][];
  cities: CityData[];
  startingSpawns: StartingSpawn[];
}

export function generateBattleMap(
  playerFaction: FactionId,
  aiFactions: [FactionId, FactionId],
  seedInput: string | number = generateRandomSeedCode()
): GeneratedMap {
  const seedCode = typeof seedInput === 'string' ? seedInput : `#${seedInput}`;
  const numericSeed = hashSeedCode(seedCode);
  const rand = seededRandom(numericSeed);

  // Pick a balanced triangular nomadic spawn layout variant based on seed
  const layouts: [{ col: number; row: number }, { col: number; row: number }, { col: number; row: number }][] = [
    [
      { col: 1, row: 9 },
      { col: 14, row: 2 },
      { col: 13, row: 10 },
    ],
    [
      { col: 1, row: 2 },
      { col: 14, row: 9 },
      { col: 12, row: 1 },
    ],
    [
      { col: 2, row: 10 },
      { col: 14, row: 5 },
      { col: 7, row: 1 },
    ],
    [
      { col: 1, row: 6 },
      { col: 14, row: 1 },
      { col: 13, row: 10 },
    ],
  ];

  const chosenLayout = layouts[Math.floor(rand() * layouts.length)];
  const startingSpawns: StartingSpawn[] = [
    { ...chosenLayout[0], owner: playerFaction },
    { ...chosenLayout[1], owner: aiFactions[0] },
    { ...chosenLayout[2], owner: aiFactions[1] },
  ];

  const spawnCoords = new Set<string>(startingSpawns.map((s) => hexKey(s.col, s.row)));
  const cities: CityData[] = [];

  // Smooth FBM Elevation & Moisture Biomes
  const elevOffsetX = rand() * 50;
  const elevOffsetY = rand() * 50;
  const moistOffsetX = rand() * 50;
  const moistOffsetY = rand() * 50;

  const grid: HexTile[][] = [];
  for (let row = 0; row < GRID_ROWS; row++) {
    const rowTiles: HexTile[] = [];
    for (let col = 0; col < GRID_COLS; col++) {
      const elev = fbm2D(col * 0.28 + elevOffsetX, row * 0.28 + elevOffsetY, numericSeed);
      const moist = fbm2D(
        col * 0.31 + moistOffsetX,
        row * 0.31 + moistOffsetY,
        numericSeed ^ 0x517cc1b7
      );

      let terrain: TerrainType = 'plains';
      if (elev > 0.65) {
        terrain = 'mountain';
      } else if (elev < 0.38 && moist > 0.54) {
        terrain = 'marsh';
      } else if (moist > 0.54) {
        terrain = 'forest';
      } else {
        terrain = 'plains';
      }

      rowTiles.push({
        col,
        row,
        terrain,
        elevation: terrain === 'mountain' ? 2 : terrain === 'forest' ? 1 : 0,
        seed: Math.floor(rand() * 100000),
      });
    }
    grid.push(rowTiles);
  }

  // Carve an organic meandering main river from north to south
  let riverCol = 5 + Math.floor(rand() * 6);
  const riverCoords: { col: number; row: number }[] = [];
  for (let row = 0; row < GRID_ROWS; row++) {
    const k = hexKey(riverCol, row);
    if (!spawnCoords.has(k)) {
      grid[row][riverCol].terrain = 'water';
      grid[row][riverCol].elevation = -1;
      riverCoords.push({ col: riverCol, row });
    }

    const drift = rand();
    if (drift < 0.36 && riverCol > 3) {
      riverCol--;
      if (!spawnCoords.has(hexKey(riverCol, row)) && rand() < 0.6) {
        grid[row][riverCol].terrain = 'water';
        grid[row][riverCol].elevation = -1;
        riverCoords.push({ col: riverCol, row });
      }
    } else if (drift > 0.64 && riverCol < GRID_COLS - 4) {
      riverCol++;
      if (!spawnCoords.has(hexKey(riverCol, row)) && rand() < 0.6) {
        grid[row][riverCol].terrain = 'water';
        grid[row][riverCol].elevation = -1;
        riverCoords.push({ col: riverCol, row });
      }
    }
  }

  // Spawn natural Marsh wetlands & Forest fringes adjacent to the river
  for (const rc of riverCoords) {
    for (const nb of getNeighbors(rc.col, rc.row)) {
      if (spawnCoords.has(hexKey(nb.col, nb.row))) continue;
      const t = grid[nb.row][nb.col];
      if (t.terrain === 'plains' && rand() < 0.34) {
        t.terrain = rand() < 0.62 ? 'marsh' : 'forest';
        t.elevation = t.terrain === 'forest' ? 1 : 0;
      }
    }
  }

  // Optional secondary marshy lake pocket (generated before bridge placement)
  const lakeCol = 2 + Math.floor(rand() * (GRID_COLS - 4));
  const lakeRow = 2 + Math.floor(rand() * (GRID_ROWS - 4));
  if (!spawnCoords.has(hexKey(lakeCol, lakeRow))) {
    grid[lakeRow][lakeCol].terrain = 'water';
    grid[lakeRow][lakeCol].elevation = -1;
    for (const nb of getNeighbors(lakeCol, lakeRow)) {
      if (
        !spawnCoords.has(hexKey(nb.col, nb.row)) &&
        grid[nb.row][nb.col].terrain === 'plains' &&
        rand() < 0.45
      ) {
        grid[nb.row][nb.col].terrain = 'marsh';
      }
    }
  }

  // Ensure nomadic spawn hexes are settleable land and surrounded by open terrain for starting units
  for (const sp of startingSpawns) {
    const centerTile = grid[sp.row][sp.col];
    if (centerTile.terrain === 'water' || centerTile.terrain === 'mountain') {
      centerTile.terrain = 'plains';
      centerTile.elevation = 0;
      centerTile.hasBridge = false;
    }

    let openCount = 0;
    const nbs = getNeighbors(sp.col, sp.row);
    for (const nb of nbs) {
      const t = grid[nb.row][nb.col];
      if (t.terrain !== 'mountain' && t.terrain !== 'water') {
        openCount++;
      }
    }
    if (openCount < 4) {
      for (const nb of nbs) {
        const t = grid[nb.row][nb.col];
        if (t.terrain === 'mountain' || t.terrain === 'water') {
          t.terrain = 'plains';
          t.elevation = 0;
          t.hasBridge = false;
          openCount++;
          if (openCount >= 4) break;
        }
      }
    }
  }

  // Helper: true only when a water hex is a narrow crossing connecting two passable land hexes on opposite sides
  const EDGE_EVEN: [number, number][] = [
    [+1, 0],
    [0, +1],
    [-1, +1],
    [-1, 0],
    [-1, -1],
    [0, -1],
  ];
  const EDGE_ODD: [number, number][] = [
    [+1, 0],
    [+1, +1],
    [0, +1],
    [-1, 0],
    [0, -1],
    [+1, -1],
  ];
  const getEdgeTile = (c: number, r: number, e: number): HexTile | null => {
    const [dc, dr] = (r & 1 ? EDGE_ODD : EDGE_EVEN)[e];
    const nc = c + dc;
    const nr = r + dr;
    if (nc < 0 || nc >= GRID_COLS || nr < 0 || nr >= GRID_ROWS) return null;
    return grid[nr][nc];
  };
  const isPassableLand = (t: HexTile | null): boolean =>
    t !== null && t.terrain !== 'water' && t.terrain !== 'mountain';
  const isNarrowRiverCrossing = (c: number, r: number): boolean => {
    const tile = grid[r]?.[c];
    if (!tile || tile.terrain !== 'water') return false;
    let hasWaterNeighbor = false;
    let hasOppositeLandPair = false;
    for (let e = 0; e < 6; e++) {
      const nb = getEdgeTile(c, r, e);
      if (nb?.terrain === 'water') hasWaterNeighbor = true;
    }
    for (let e = 0; e < 3; e++) {
      const sideA = getEdgeTile(c, r, e);
      const sideB = getEdgeTile(c, r, e + 3);
      if (isPassableLand(sideA) && isPassableLand(sideB)) {
        hasOppositeLandPair = true;
        break;
      }
    }
    return hasWaterNeighbor && hasOppositeLandPair;
  };

  // Place 3-4 strategic bridges ONLY on narrow river crossings between opposite land banks
  const bridgeRows = [2, 5, 8, 10];
  for (const br of bridgeRows) {
    const candidateRows = [br, br - 1, br + 1].filter((r) => r >= 0 && r < GRID_ROWS);
    let placed = false;
    for (const r of candidateRows) {
      if (placed) break;
      const rowWater = riverCoords.filter((rc) => rc.row === r);
      for (const rc of rowWater) {
        if (!isNarrowRiverCrossing(rc.col, rc.row)) continue;
        const nearExistingBridge = getNeighbors(rc.col, rc.row).some(
          (nb) => grid[nb.row][nb.col].hasBridge
        );
        if (nearExistingBridge) continue;
        grid[rc.row][rc.col].hasBridge = true;
        placed = true;
        break;
      }
    }
  }

  // Guarantee full land connectivity across all starting spawn zones via BFS
  const start = startingSpawns[0];
  const visited = new Set<string>([hexKey(start.col, start.row)]);
  const queue = [{ col: start.col, row: start.row }];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const nb of getNeighbors(cur.col, cur.row)) {
      const k = hexKey(nb.col, nb.row);
      if (visited.has(k)) continue;
      const t = grid[nb.row][nb.col];
      if (t.terrain === 'mountain') continue;
      if (t.terrain === 'water' && !t.hasBridge) continue;
      visited.add(k);
      queue.push(nb);
    }
  }

  for (const sp of startingSpawns) {
    if (visited.has(hexKey(sp.col, sp.row))) continue;
    let cur = { col: start.col, row: start.row };
    let safety = 0;
    while ((cur.col !== sp.col || cur.row !== sp.row) && safety < 48) {
      safety++;
      const nbs = getNeighbors(cur.col, cur.row);
      nbs.sort((a, b) => hexDistance(a, sp) - hexDistance(b, sp));
      const next = nbs[0];
      const tile = grid[next.row][next.col];
      if (tile.terrain === 'mountain') {
        tile.terrain = 'plains';
        tile.elevation = 0;
      } else if (tile.terrain === 'water' && !tile.hasBridge) {
        if (isNarrowRiverCrossing(next.col, next.row)) {
          tile.hasBridge = true;
        } else {
          tile.terrain = 'plains';
          tile.elevation = 0;
        }
      }
      cur = next;
    }
  }

  // Spawn 2-3 neutral Rogue Encampments in remote corners / edges away from starting spawns
  const campCandidates: { col: number; row: number; score: number }[] = [];
  for (let row = 0; row < GRID_ROWS; row++) {
    for (let col = 0; col < GRID_COLS; col++) {
      const tile = grid[row][col];
      if (tile.terrain !== 'plains' && tile.terrain !== 'forest' && tile.terrain !== 'marsh') continue;
      const minSpawnDist = Math.min(
        ...startingSpawns.map((sp) => hexDistance({ col, row }, sp))
      );
      if (minSpawnDist < 4) continue;

      const edgeScore =
        (col <= 2 || col >= GRID_COLS - 3 ? 3 : 0) +
        (row <= 1 || row >= GRID_ROWS - 2 ? 3 : 0) +
        minSpawnDist * 0.6 +
        rand() * 1.5;
      campCandidates.push({ col, row, score: edgeScore });
    }
  }
  campCandidates.sort((a, b) => b.score - a.score);
  const placedCamps: { col: number; row: number }[] = [];
  for (const cand of campCandidates) {
    if (placedCamps.length >= 3) break;
    if (placedCamps.some((p) => hexDistance(p, cand) < 5)) continue;
    grid[cand.row][cand.col].rogueCamp = {
      id: `camp_${placedCamps.length}`,
      col: cand.col,
      row: cand.row,
      lastSpawnTurn: 1,
    };
    placedCamps.push({ col: cand.col, row: cand.row });
  }

  // Scatter 6 Ancient Ruins across unexplored land hexes
  const ruinCandidates: { col: number; row: number; randKey: number; capDist: number }[] = [];
  for (let row = 0; row < GRID_ROWS; row++) {
    for (let col = 0; col < GRID_COLS; col++) {
      const tile = grid[row][col];
      if (tile.terrain !== 'plains' && tile.terrain !== 'forest' && tile.terrain !== 'marsh') continue;
      if (tile.rogueCamp) continue;
      if (spawnCoords.has(hexKey(col, row))) continue;
      const minSpawnDist = Math.min(
        ...startingSpawns.map((sp) => hexDistance({ col, row }, sp))
      );
      if (minSpawnDist < 3) continue;
      ruinCandidates.push({ col, row, randKey: rand(), capDist: minSpawnDist });
    }
  }
  ruinCandidates.sort((a, b) => {
    const aUnexp = a.capDist >= 4 ? 1 : 0;
    const bUnexp = b.capDist >= 4 ? 1 : 0;
    if (aUnexp !== bUnexp) return bUnexp - aUnexp;
    return a.randKey - b.randKey;
  });
  const placedRuins: { col: number; row: number }[] = [];
  for (const cand of ruinCandidates) {
    if (placedRuins.length >= 6) break;
    if (placedRuins.some((p) => hexDistance(p, cand) < 3)) continue;
    if (placedCamps.some((p) => hexDistance(p, cand) < 2)) continue;
    grid[cand.row][cand.col].hasRuin = true;
    placedRuins.push({ col: cand.col, row: cand.row });
  }

  // Scatter Strategic & Luxury Resources across the map
  const placedResourceCoords: { col: number; row: number; resource: ResourceId }[] = [];
  const canPlaceResource = (t: HexTile, minOtherResourceDist: number): boolean => {
    if (t.terrain === 'water' || t.terrain === 'city') return false;
    if (t.hasRuin || t.rogueCamp || t.resource) return false;
    if (spawnCoords.has(hexKey(t.col, t.row))) return false;
    if (
      placedResourceCoords.some(
        (p) => hexDistance({ col: p.col, row: p.row }, { col: t.col, row: t.row }) < minOtherResourceDist
      )
    ) {
      return false;
    }
    return true;
  };

  const placeNearSpawn = (
    sp: StartingSpawn,
    resource: ResourceId,
    preferredTerrains: TerrainType[],
    minDist: number,
    maxDist: number
  ): boolean => {
    const candidates: HexTile[] = [];
    for (let row = 0; row < GRID_ROWS; row++) {
      for (let col = 0; col < GRID_COLS; col++) {
        const d = hexDistance({ col, row }, sp);
        if (d < minDist || d > maxDist) continue;
        const tile = grid[row][col];
        if (!preferredTerrains.includes(tile.terrain)) continue;
        if (!canPlaceResource(tile, 2)) continue;
        candidates.push(tile);
      }
    }
    if (candidates.length === 0) return false;
    candidates.sort((a, b) => {
      const da = hexDistance(a, sp);
      const db = hexDistance(b, sp);
      if (da !== db) return da - db;
      return rand() - 0.5;
    });
    const picked = candidates[0];
    picked.resource = resource;
    placedResourceCoords.push({ col: picked.col, row: picked.row, resource });
    return true;
  };

  // Guarantee each starting region has Warhorses, Iron, and a Luxury within reach (dist 1..4)
  const luxuryCycle: ResourceId[] = ['elven_wine', 'gemstones', 'silk'];
  startingSpawns.forEach((sp, idx) => {
    placeNearSpawn(sp, 'warhorses', ['plains'], 1, 3) ||
      placeNearSpawn(sp, 'warhorses', ['plains', 'forest'], 1, 4);
    placeNearSpawn(sp, 'iron', ['mountain', 'plains'], 1, 4);
    const lux = luxuryCycle[idx % luxuryCycle.length];
    const luxTerrains: TerrainType[] =
      lux === 'elven_wine'
        ? ['plains', 'forest']
        : lux === 'gemstones'
        ? ['mountain', 'plains']
        : ['forest', 'marsh', 'plains'];
    placeNearSpawn(sp, lux, luxTerrains, 2, 4);
  });

  // Scatter remaining Strategic (Mithril, Iron, Warhorses) & Luxury deposits across the realm
  const scatterResource = (
    resource: ResourceId,
    allowedTerrains: TerrainType[],
    targetTotal: number,
    minSpawnDist: number,
    minResSpacing: number
  ) => {
    let existing = placedResourceCoords.filter((p) => p.resource === resource).length;
    const pool: { tile: HexTile; weight: number }[] = [];
    for (let row = 0; row < GRID_ROWS; row++) {
      for (let col = 0; col < GRID_COLS; col++) {
        const tile = grid[row][col];
        if (!allowedTerrains.includes(tile.terrain)) continue;
        if (tile.hasRuin || tile.rogueCamp || tile.resource) continue;
        if (spawnCoords.has(hexKey(col, row))) continue;
        const dSpawn = Math.min(...startingSpawns.map((sp) => hexDistance({ col, row }, sp)));
        if (dSpawn < minSpawnDist) continue;
        pool.push({ tile, weight: rand() });
      }
    }
    pool.sort((a, b) => a.weight - b.weight);
    for (const item of pool) {
      if (existing >= targetTotal) break;
      if (!canPlaceResource(item.tile, minResSpacing)) continue;
      item.tile.resource = resource;
      placedResourceCoords.push({ col: item.tile.col, row: item.tile.row, resource });
      existing += 1;
    }
  };

  scatterResource('mithril', ['mountain'], 4, 3, 3);
  // Fallback if map generated fewer than 3 unclaimed mountain hexes
  scatterResource('mithril', ['mountain', 'plains'], 3, 3, 3);
  scatterResource('iron', ['mountain', 'plains'], 6, 2, 2);
  scatterResource('warhorses', ['plains'], 6, 2, 2);
  scatterResource('elven_wine', ['plains', 'forest'], 4, 2, 2);
  scatterResource('gemstones', ['mountain', 'plains'], 4, 2, 2);
  scatterResource('silk', ['forest', 'marsh'], 4, 2, 2);

  return { seedCode, grid, cities, startingSpawns };
}
