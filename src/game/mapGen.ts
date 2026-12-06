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
    scienceLevel: 1,
    isCapital: true,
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
      scienceLevel: 1,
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

  // Place 3-4 strategic Stone Bridges across the river
  const bridgeRows = [2, 5, 8, 10];
  for (const br of bridgeRows) {
    const rowWater = riverCoords.filter((rc) => rc.row === br);
    if (rowWater.length > 0) {
      const target = rowWater[0];
      grid[target.row][target.col].hasBridge = true;
    }
  }

  // Optional secondary marshy lake pocket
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
        tile.hasBridge = true;
      }
      cur = next;
    }
  }

  return { seedCode, grid, cities };
}
