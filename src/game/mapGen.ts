import { CityData, FactionId, HexTile, TerrainType } from './types';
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

const NEUTRAL_CITY_NAMES = [
  'Ashenvale Hold',
  'Blackcrag Keep',
  'Oakhaven Bastion',
  'Cinderwatch',
  'Frostspire',
  'Greyfort',
  'Stormgate',
  'Ravenhall',
  'Mirewatch',
  'Ironcross',
];

const CAPITAL_NAMES: Record<FactionId, string> = {
  terran: 'Valengrad',
  sylvan: 'Aethelgard',
  devourer: 'Gorgon Maw',
  ironforge: 'Kazad-Barak',
  necropolis: 'Mor-Thalor',
  draconic: 'Pyrepeak',
};

export interface GeneratedMap {
  seedCode: string;
  grid: HexTile[][];
  cities: CityData[];
}

export function generateBattleMap(
  playerFaction: FactionId,
  aiFactions: [FactionId, FactionId],
  seedInput: string | number = generateRandomSeedCode()
): GeneratedMap {
  const seedCode = typeof seedInput === 'string' ? seedInput : `#${seedInput}`;
  const numericSeed = hashSeedCode(seedCode);
  const rand = seededRandom(numericSeed);

  // Pick a balanced triangular capital layout variant based on seed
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
  const capitalCoords: { col: number; row: number; owner: FactionId }[] = [
    { ...chosenLayout[0], owner: playerFaction },
    { ...chosenLayout[1], owner: aiFactions[0] },
    { ...chosenLayout[2], owner: aiFactions[1] },
  ];

  const cityCoords = new Set<string>(capitalCoords.map((c) => hexKey(c.col, c.row)));
  const cities: CityData[] = capitalCoords.map((cap, idx) => ({
    id: `city_cap_${idx}`,
    name: CAPITAL_NAMES[cap.owner],
    col: cap.col,
    row: cap.row,
    owner: cap.owner,
    hp: 150,
    maxHp: 150,
    goldLevel: 1,
    defenseLevel: 1,
    population: 1,
    food: 0,
    foodNeeded: 12,
    building: null,
    isCapital: true,
    originalOwner: cap.owner,
  }));

  // Shuffle neutral city names & place 6 well-spaced neutral fortresses
  const shuffledNames = [...NEUTRAL_CITY_NAMES];
  for (let i = shuffledNames.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [shuffledNames[i], shuffledNames[j]] = [shuffledNames[j], shuffledNames[i]];
  }

  let attempts = 0;
  let neutralIdx = 0;
  while (neutralIdx < 6 && attempts < 240) {
    attempts++;
    const col = 2 + Math.floor(rand() * (GRID_COLS - 4));
    const row = 1 + Math.floor(rand() * (GRID_ROWS - 2));
    const k = hexKey(col, row);
    if (cityCoords.has(k)) continue;
    const tooClose = cities.some((c) => hexDistance({ col, row }, { col: c.col, row: c.row }) < 3);
    if (tooClose) continue;

    cityCoords.add(k);
    cities.push({
      id: `city_neu_${neutralIdx}`,
      name: shuffledNames[neutralIdx % shuffledNames.length],
      col,
      row,
      owner: null,
      hp: 100,
      maxHp: 100,
      goldLevel: 1,
      defenseLevel: 1,
      population: 1,
      food: 0,
      foodNeeded: 12,
      building: null,
      isCapital: false,
    });
    neutralIdx++;
  }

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
    if (!cityCoords.has(k)) {
      grid[row][riverCol].terrain = 'water';
      grid[row][riverCol].elevation = -1;
      riverCoords.push({ col: riverCol, row });
    }

    const drift = rand();
    if (drift < 0.36 && riverCol > 3) {
      riverCol--;
      // Connect corner step diagonally/horizontally so river renders as continuous path
      if (!cityCoords.has(hexKey(riverCol, row)) && rand() < 0.6) {
        grid[row][riverCol].terrain = 'water';
        grid[row][riverCol].elevation = -1;
        riverCoords.push({ col: riverCol, row });
      }
    } else if (drift > 0.64 && riverCol < GRID_COLS - 4) {
      riverCol++;
      if (!cityCoords.has(hexKey(riverCol, row)) && rand() < 0.6) {
        grid[row][riverCol].terrain = 'water';
        grid[row][riverCol].elevation = -1;
        riverCoords.push({ col: riverCol, row });
      }
    }
  }

  // Spawn natural Marsh wetlands & Forest fringes adjacent to the river
  for (const rc of riverCoords) {
    for (const nb of getNeighbors(rc.col, rc.row)) {
      if (cityCoords.has(hexKey(nb.col, nb.row))) continue;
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
  if (!cityCoords.has(hexKey(lakeCol, lakeRow))) {
    grid[lakeRow][lakeCol].terrain = 'water';
    grid[lakeRow][lakeCol].elevation = -1;
    for (const nb of getNeighbors(lakeCol, lakeRow)) {
      if (!cityCoords.has(hexKey(nb.col, nb.row)) && grid[nb.row][nb.col].terrain === 'plains' && rand() < 0.45) {
        grid[nb.row][nb.col].terrain = 'marsh';
      }
    }
  }

  // Place cities & ensure capitals are well-opened
  for (const city of cities) {
    grid[city.row][city.col].terrain = 'city';
    grid[city.row][city.col].elevation = 1;
    grid[city.row][city.col].hasBridge = false;
    grid[city.row][city.col].owner = city.owner;
    grid[city.row][city.col].ownerCityId = city.id;

    if (city.isCapital) {
      let openCount = 0;
      const nbs = getNeighbors(city.col, city.row);
      for (const nb of nbs) {
        const t = grid[nb.row][nb.col];
        if (t.terrain !== 'mountain' && (t.terrain !== 'water' || t.hasBridge)) {
          openCount++;
        }
      }
      if (openCount < 3) {
        for (const nb of nbs) {
          if (cityCoords.has(hexKey(nb.col, nb.row))) continue;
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

  // Guarantee full land connectivity across all cities via BFS
  const start = cities[0];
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

  for (const c of cities) {
    if (visited.has(hexKey(c.col, c.row))) continue;
    let cur = { col: start.col, row: start.row };
    let safety = 0;
    while ((cur.col !== c.col || cur.row !== c.row) && safety < 48) {
      safety++;
      const nbs = getNeighbors(cur.col, cur.row);
      nbs.sort((a, b) => hexDistance(a, c) - hexDistance(b, c));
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

  // Spawn 2-3 neutral Rogue Encampments in remote corners / edges away from starting capitals
  const startingCapitals = cities.filter((c) => c.isCapital);
  const campCandidates: { col: number; row: number; score: number }[] = [];
  for (let row = 0; row < GRID_ROWS; row++) {
    for (let col = 0; col < GRID_COLS; col++) {
      const tile = grid[row][col];
      if (tile.terrain !== 'plains' && tile.terrain !== 'forest' && tile.terrain !== 'marsh') continue;
      if (cities.some((c) => hexDistance({ col, row }, c) < 2)) continue;
      const minCapDist = Math.min(
        ...startingCapitals.map((cap) => hexDistance({ col, row }, cap))
      );
      if (minCapDist < 4) continue;

      const edgeScore =
        (col <= 2 || col >= GRID_COLS - 3 ? 3 : 0) +
        (row <= 1 || row >= GRID_ROWS - 2 ? 3 : 0) +
        minCapDist * 0.6 +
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
      if (cities.some((c) => c.col === col && c.row === row)) continue;
      const minCapDist = Math.min(
        ...startingCapitals.map((cap) => hexDistance({ col, row }, cap))
      );
      if (minCapDist < 3) continue;
      ruinCandidates.push({ col, row, randKey: rand(), capDist: minCapDist });
    }
  }
  // Prefer unexplored tiles (distance >= 4 from capitals) first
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

  return { seedCode, grid, cities };
}
