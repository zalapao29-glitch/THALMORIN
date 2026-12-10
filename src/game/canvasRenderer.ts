import { RESOURCE_DEFS } from './citySystem';
import type { CombatPreview } from './combatSystem';
import { ERA_ROMAN, FACTIONS } from './factions';
import {
  areUnitsAllied,
  GRID_COLS,
  GRID_ROWS,
  HEX_HEIGHT,
  HEX_RADIUS,
  HEX_WIDTH,
  hexDistance,
  hexKey,
  hexToPixel,
  isCivilianUnit,
  TILT_Y,
} from './hexMath';
import {
  getCitySprite,
  getSpriteAssetVersion,
  getSpriteDimensions,
  getTileTexture,
  getWaterTexture,
  isSpriteReady,
} from './spriteLoader';
import {
  AbyssalRiftPortal,
  CityData,
  FactionId,
  FactionState,
  FloatingText,
  HexCoord,
  HexTile,
  ImpactFlash,
  MoveAnim,
  ProjectileAnim,
  ResourceId,
  TradeRoute,
  UnitInstance,
  VisibilityState,
  WonderId,
} from './types';
import { drawUnitToken } from './unitRenderer';

export interface CameraState {
  panX: number;
  panY: number;
  zoom: number;
  shakeX: number;
  shakeY: number;
}

export interface RenderContextData {
  grid: HexTile[][];
  cities: CityData[];
  units: UnitInstance[];
  factions: Record<string, FactionState>;
  playerFaction: FactionId;
  visibility?: VisibilityState[][];
  selectedHex: HexCoord | null;
  hoveredHex: HexCoord | null;
  reachableHexes: Map<string, number>;
  zocStopKeys?: Set<string>;
  attackableUnitKeys: Set<string>;
  attackableCityKeys: Set<string>;
  attackableRiftKeys?: Set<string>;
  plunderTargetKeys?: Set<string>;
  bridgeTargetKeys?: Set<string>;
  spawnTargetKeys?: Set<string>;
  trespassTargetKeys?: Set<string>;
  selectedUnitCoord?: HexCoord | null;
  hoveredAttackTarget?: HexCoord | null;
  hoveredAttackPreview?: CombatPreview | null;
  tradeRoutes?: TradeRoute[];
  rifts?: AbyssalRiftPortal[];
  moveAnims: Map<string, MoveAnim>;
  aiHiddenUnitIds?: Set<string>;
  aiDisplayPos?: Map<string, HexCoord>;
  projectiles: ProjectileAnim[];
  impactFlashes: ImpactFlash[];
  floatingTexts: FloatingText[];
  camera: CameraState;
  timeMs: number;
}

function getTileVisibility(
  visibility: VisibilityState[][] | undefined,
  col: number,
  row: number
): VisibilityState {
  return visibility?.[row]?.[col] ?? 'visible';
}


function traceTiltedHexPath(ctx: CanvasRenderingContext2D, cx: number, cy: number, radius: number) {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 180) * (60 * i - 30);
    const px = cx + radius * Math.cos(angle);
    const py = cy + radius * Math.sin(angle) * TILT_Y;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

interface CullBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

interface SortedTileEntry {
  tile: HexTile;
  x: number;
  y: number;
}

interface TerrainCacheState {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  pixelW: number;
  pixelH: number;
  dpr: number;
  panX: number;
  panY: number;
  zoom: number;
  spriteVersion: number;
  terrainHash: number;
}

let terrainCache: TerrainCacheState | null = null;

export function invalidateTerrainCache(): void {
  if (terrainCache) {
    terrainCache.terrainHash = NaN;
  }
}

function computeCullBounds(width: number, height: number, camera: CameraState): CullBounds {
  const zoom = Math.max(0.1, camera.zoom);
  const halfViewW = width / (2 * zoom);
  const halfViewH = height / (2 * zoom);
  const centerX = -camera.panX / zoom;
  const centerY = -camera.panY / zoom;

  // Strict viewport culling with a 2-tile buffer (+ overhang room for tall 2.5D mountains/castles)
  const bufferX = HEX_WIDTH * 2;
  const bufferYTop = HEX_HEIGHT * 2 + 56;
  const bufferYBottom = HEX_HEIGHT * 2 + 32;

  return {
    minX: centerX - halfViewW - bufferX,
    maxX: centerX + halfViewW + bufferX,
    minY: centerY - halfViewH - bufferYTop,
    maxY: centerY + halfViewH + bufferYBottom,
  };
}

function isPointInBounds(x: number, y: number, bounds: CullBounds): boolean {
  return x >= bounds.minX && x <= bounds.maxX && y >= bounds.minY && y <= bounds.maxY;
}

function getTerrainCode(terrain: HexTile['terrain']): number {
  switch (terrain) {
    case 'plains':
      return 1;
    case 'forest':
      return 2;
    case 'mountain':
      return 3;
    case 'water':
      return 4;
    case 'marsh':
      return 5;
    case 'city':
      return 6;
    default:
      return 0;
  }
}

function getOwnerCode(owner: FactionId | null | undefined): number {
  switch (owner) {
    case 'terran':
      return 1;
    case 'ironforge':
      return 2;
    case 'devourer':
      return 3;
    case 'sylvan':
      return 4;
    case 'necropolis':
      return 5;
    case 'draconic':
      return 6;
    default:
      return 0;
  }
}

function getVisibilityCode(vis: VisibilityState): number {
  switch (vis) {
    case 'visible':
      return 2;
    case 'explored':
      return 1;
    default:
      return 0;
  }
}

function computeTerrainCacheHash(
  grid: HexTile[][],
  visibility: VisibilityState[][] | undefined
): number {
  const rows = grid.length;
  const cols = grid[0]?.length ?? 0;
  let hash = 2166136261;
  hash = Math.imul(hash ^ rows, 16777619);
  hash = Math.imul(hash ^ cols, 16777619);

  for (let r = 0; r < rows; r++) {
    const rowTiles = grid[r];
    const visRow = visibility?.[r];
    for (let c = 0; c < rowTiles.length; c++) {
      const tile = rowTiles[c];
      const visCode = visRow ? getVisibilityCode(visRow[c] ?? 'visible') : 2;
      const packed =
        getTerrainCode(tile.terrain) |
        (getOwnerCode(tile.owner) << 4) |
        ((tile.hasRoad ? 1 : 0) << 8) |
        ((tile.hasBridge ? 1 : 0) << 9) |
        (visCode << 10);
      hash = Math.imul(hash ^ packed, 16777619);
    }
  }
  return hash >>> 0;
}

function getVisibleSortedTiles(
  grid: HexTile[][],
  bounds: CullBounds
): SortedTileEntry[] {
  const rows = grid.length;
  const cols = grid[0]?.length ?? 0;
  const rowStep = 1.5 * HEX_RADIUS * TILT_Y;
  const minRow = Math.max(0, Math.floor(bounds.minY / rowStep) - 1);
  const maxRow = Math.min(rows - 1, Math.ceil(bounds.maxY / rowStep) + 1);
  const minCol = Math.max(0, Math.floor(bounds.minX / HEX_WIDTH) - 1);
  const maxCol = Math.min(cols - 1, Math.ceil(bounds.maxX / HEX_WIDTH) + 1);

  const visibleTiles: SortedTileEntry[] = [];
  for (let row = minRow; row <= maxRow; row++) {
    const rowTiles = grid[row];
    for (let col = minCol; col <= maxCol; col++) {
      const tile = rowTiles[col];
      const { x, y } = hexToPixel(col, row);
      if (isPointInBounds(x, y, bounds)) {
        visibleTiles.push({ tile, x, y });
      }
    }
  }
  visibleTiles.sort((a, b) => a.y - b.y || a.x - b.x);
  return visibleTiles;
}

function renderStaticTerrainToContext(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  data: RenderContextData,
  visibleTiles: SortedTileEntry[]
) {
  ctx.save();
  ctx.translate(width / 2 + data.camera.panX, height / 2 + data.camera.panY);
  ctx.scale(data.camera.zoom, data.camera.zoom);

  const lastHex = hexToPixel(GRID_COLS - 1, GRID_ROWS - 1);
  const boardX = -HEX_RADIUS * 1.15;
  const boardY = -HEX_RADIUS * TILT_Y * 1.25;
  const boardW = lastHex.x + HEX_RADIUS * 2.3;
  const boardH = lastHex.y + HEX_RADIUS * TILT_Y * 2.5;

  // Ambient War Table Drop Shadow underneath the 3D Hex Island
  ctx.save();
  const tableShadow = ctx.createRadialGradient(
    boardX + boardW * 0.5,
    boardY + boardH * 0.52,
    Math.min(boardW, boardH) * 0.2,
    boardX + boardW * 0.5,
    boardY + boardH * 0.52,
    Math.max(boardW, boardH) * 0.68
  );
  tableShadow.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  tableShadow.addColorStop(0.75, 'rgba(0, 0, 0, 0.42)');
  tableShadow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = tableShadow;
  ctx.fillRect(boardX - 60, boardY - 50, boardW + 120, boardH + 120);
  ctx.restore();

  // PASS 1: Top-to-Bottom Depth-Sorted Isometric Hex Tiles (viewport-culled)
  for (const entry of visibleTiles) {
    const vis = getTileVisibility(data.visibility, entry.tile.col, entry.tile.row);
    if (vis === 'unexplored') {
      drawUnexploredBaseTile(ctx, data.grid, entry.tile, entry.x, entry.y);
    } else {
      drawIsometricHexTile(ctx, data.grid, entry.tile, entry.x, entry.y, 0);
    }
  }

  // PASS 2b: Subtle Paved Roads constructed by Builders (viewport-culled)
  drawRoads(ctx, data.grid, visibleTiles, data.visibility);

  // PASS 3: Faint Translucent Hex Grid aligned flush with tile bases
  ctx.save();
  ctx.lineWidth = 0.85;
  for (const entry of visibleTiles) {
    const vis = getTileVisibility(data.visibility, entry.tile.col, entry.tile.row);
    if (vis === 'unexplored') {
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.035)';
      traceTiltedHexPath(ctx, entry.x, entry.y, HEX_RADIUS);
      ctx.stroke();
      continue;
    }
    if (entry.tile.terrain !== 'water') {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
      traceTiltedHexPath(ctx, entry.x, entry.y, HEX_RADIUS);
      ctx.stroke();
    } else {
      const verts = getTiltedHexVertices(entry.x, entry.y, HEX_RADIUS);
      for (let e = 0; e < 6; e++) {
        const nb = getEdgeNeighborTile(data.grid, entry.tile.col, entry.tile.row, e);
        if (nb && nb.terrain === 'water') {
          if (e < 3) {
            const a = verts[e];
            const b = verts[(e + 1) % 6];
            ctx.strokeStyle = 'rgba(175, 220, 245, 0.028)';
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
        } else if (nb === null) {
          const a = verts[e];
          const b = verts[(e + 1) % 6];
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
      }
    }
  }
  ctx.restore();

  // PASS 3b: Cultural Territory Borders for Explored & Visible Owned City Hexes
  drawCulturalTerritoryBorders(ctx, data.grid, visibleTiles, data.visibility);

  // PASS 5: Subtle Ambient Mountain Shadows onto neighboring explored/visible tiles
  for (const entry of visibleTiles) {
    const vis = getTileVisibility(data.visibility, entry.tile.col, entry.tile.row);
    if (vis === 'unexplored') continue;
    if (entry.tile.terrain === 'mountain') {
      const { x, y } = entry;
      ctx.save();
      const shGrad = ctx.createRadialGradient(x + 22, y + 5, 4, x + 24, y + 5, 40);
      shGrad.addColorStop(0, 'rgba(6, 8, 12, 0.34)');
      shGrad.addColorStop(1, 'rgba(6, 8, 12, 0)');
      ctx.fillStyle = shGrad;
      ctx.beginPath();
      ctx.ellipse(x + 23, y + 6, 38, 18, 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  ctx.restore();
}

function getOrUpdateTerrainCache(
  width: number,
  height: number,
  dpr: number,
  data: RenderContextData,
  visibleTiles: SortedTileEntry[]
): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const pixelW = Math.max(1, Math.round(width * dpr));
  const pixelH = Math.max(1, Math.round(height * dpr));

  if (!terrainCache) {
    const canvas = document.createElement('canvas');
    canvas.width = pixelW;
    canvas.height = pixelH;
    const offCtx = canvas.getContext('2d');
    if (!offCtx) return null;
    terrainCache = {
      canvas,
      ctx: offCtx,
      pixelW,
      pixelH,
      dpr,
      panX: NaN,
      panY: NaN,
      zoom: NaN,
      spriteVersion: -1,
      terrainHash: NaN,
    };
  }

  if (terrainCache.pixelW !== pixelW || terrainCache.pixelH !== pixelH) {
    terrainCache.canvas.width = pixelW;
    terrainCache.canvas.height = pixelH;
    terrainCache.pixelW = pixelW;
    terrainCache.pixelH = pixelH;
    terrainCache.terrainHash = NaN;
  }

  const spriteVersion = getSpriteAssetVersion();
  const terrainHash = computeTerrainCacheHash(data.grid, data.visibility);
  const needsRedraw =
    terrainCache.dpr !== dpr ||
    terrainCache.panX !== data.camera.panX ||
    terrainCache.panY !== data.camera.panY ||
    terrainCache.zoom !== data.camera.zoom ||
    terrainCache.spriteVersion !== spriteVersion ||
    terrainCache.terrainHash !== terrainHash;

  if (needsRedraw) {
    const offCtx = terrainCache.ctx;
    offCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    offCtx.clearRect(0, 0, width, height);
    renderStaticTerrainToContext(offCtx, width, height, data, visibleTiles);

    terrainCache.dpr = dpr;
    terrainCache.panX = data.camera.panX;
    terrainCache.panY = data.camera.panY;
    terrainCache.zoom = data.camera.zoom;
    terrainCache.spriteVersion = spriteVersion;
    terrainCache.terrainHash = terrainHash;
  }

  return terrainCache.canvas;
}

export function renderGameCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  data: RenderContextData
) {
  const currentTransform = typeof ctx.getTransform === 'function' ? ctx.getTransform() : null;
  const dpr = currentTransform && currentTransform.a > 0 ? currentTransform.a : 1;

  const bgGrad = ctx.createRadialGradient(
    width * 0.5,
    height * 0.45,
    60,
    width * 0.5,
    height * 0.5,
    Math.max(width, height) * 0.78
  );
  bgGrad.addColorStop(0, '#141921');
  bgGrad.addColorStop(1, '#06080b');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  const cullBounds = computeCullBounds(width, height, data.camera);
  const visibleTiles = getVisibleSortedTiles(data.grid, cullBounds);

  // Offscreen static terrain cache: only redrawn when camera pans/zooms, viewport resizes, sprites load, or terrain/visibility changes
  const cachedTerrain = getOrUpdateTerrainCache(width, height, dpr, data, visibleTiles);

  ctx.save();
  if (cachedTerrain) {
    ctx.drawImage(cachedTerrain, data.camera.shakeX, data.camera.shakeY, width, height);
  } else {
    ctx.save();
    ctx.translate(data.camera.shakeX, data.camera.shakeY);
    renderStaticTerrainToContext(ctx, width, height, data, visibleTiles);
    ctx.restore();
  }

  ctx.translate(
    width / 2 + data.camera.panX + data.camera.shakeX,
    height / 2 + data.camera.panY + data.camera.shakeY
  );
  ctx.scale(data.camera.zoom, data.camera.zoom);

  // PASS 2: Bridges spanning across connected water channels (viewport-culled)
  drawWaterBridges(ctx, data.grid, visibleTiles, data.timeMs, data.visibility);

  // PASS 4: Interactive Glow Overlays (Move, Attack, Hover, Selected — viewport-culled)
  const pulse = 0.55 + 0.35 * Math.sin(data.timeMs * 0.006);

  data.reachableHexes.forEach((_cost, key) => {
    const [cStr, rStr] = key.split(',');
    const { x, y } = hexToPixel(Number(cStr), Number(rStr));
    if (!isPointInBounds(x, y, cullBounds)) return;
    const isTrespass = data.trespassTargetKeys?.has(key) ?? false;
    const isZocStop = !isTrespass && (data.zocStopKeys?.has(key) ?? false);
    ctx.save();
    traceTiltedHexPath(ctx, x, y, HEX_RADIUS - 1.5);
    if (isTrespass) {
      ctx.fillStyle = `rgba(234, 88, 12, ${0.18 + pulse * 0.1})`;
      ctx.fill();
      ctx.strokeStyle = `rgba(249, 115, 22, ${0.84 + pulse * 0.16})`;
      ctx.lineWidth = 2.2;
      ctx.setLineDash([5, 3]);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (isZocStop) {
      ctx.fillStyle = `rgba(251, 146, 60, ${0.15 + pulse * 0.08})`;
      ctx.fill();
      ctx.strokeStyle = `rgba(251, 146, 60, ${0.78 + pulse * 0.18})`;
      ctx.lineWidth = 1.9;
      ctx.setLineDash([4, 3]);
      ctx.stroke();
      ctx.setLineDash([]);
    } else {
      ctx.fillStyle = `rgba(56, 189, 248, ${0.14 + pulse * 0.08})`;
      ctx.fill();
      ctx.strokeStyle = `rgba(226, 190, 115, ${0.72 + pulse * 0.25})`;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.restore();
  });

  const drawTargetOverlay = (key: string) => {
    const [cStr, rStr] = key.split(',');
    const { x, y } = hexToPixel(Number(cStr), Number(rStr));
    if (!isPointInBounds(x, y, cullBounds)) return;
    ctx.save();
    traceTiltedHexPath(ctx, x, y, HEX_RADIUS - 1.5);
    ctx.fillStyle = `rgba(220, 38, 38, ${0.22 + pulse * 0.14})`;
    ctx.fill();
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 2.4;
    ctx.stroke();

    ctx.strokeStyle = '#fca5a5';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(x, y, 20 + pulse * 2.5, (20 + pulse * 2.5) * TILT_Y, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  };

  data.attackableUnitKeys.forEach(drawTargetOverlay);
  data.attackableCityKeys.forEach(drawTargetOverlay);
  if (data.attackableRiftKeys && data.attackableRiftKeys.size > 0) {
    data.attackableRiftKeys.forEach((key) => {
      const [cStr, rStr] = key.split(',');
      const { x, y } = hexToPixel(Number(cStr), Number(rStr));
      if (!isPointInBounds(x, y, cullBounds)) return;
      ctx.save();
      traceTiltedHexPath(ctx, x, y, HEX_RADIUS - 1.5);
      ctx.fillStyle = `rgba(168, 85, 247, ${0.24 + pulse * 0.14})`;
      ctx.fill();
      ctx.strokeStyle = '#e879f9';
      ctx.lineWidth = 2.6;
      ctx.stroke();

      ctx.strokeStyle = '#fda4af';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(x, y, 21 + pulse * 2.5, (21 + pulse * 2.5) * TILT_Y, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    });
  }

  if (data.plunderTargetKeys && data.plunderTargetKeys.size > 0) {
    data.plunderTargetKeys.forEach((key) => {
      const [cStr, rStr] = key.split(',');
      const { x, y } = hexToPixel(Number(cStr), Number(rStr));
      if (!isPointInBounds(x, y, cullBounds)) return;
      ctx.save();
      traceTiltedHexPath(ctx, x, y, HEX_RADIUS - 1.5);
      ctx.fillStyle = `rgba(245, 158, 11, ${0.22 + pulse * 0.14})`;
      ctx.fill();
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2.4;
      ctx.stroke();

      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(x, y, 19 + pulse * 2, (19 + pulse * 2) * TILT_Y, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#fef3c7';
      ctx.font = '800 8.5px "Cinzel", serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('PLUNDER', x, y + 18);
      ctx.restore();
    });
  }

  if (data.bridgeTargetKeys && data.bridgeTargetKeys.size > 0) {
    data.bridgeTargetKeys.forEach((key) => {
      const [cStr, rStr] = key.split(',');
      const { x, y } = hexToPixel(Number(cStr), Number(rStr));
      if (!isPointInBounds(x, y, cullBounds)) return;
      ctx.save();
      traceTiltedHexPath(ctx, x, y, HEX_RADIUS - 1.5);
      ctx.fillStyle = `rgba(245, 158, 11, ${0.22 + pulse * 0.14})`;
      ctx.fill();
      ctx.strokeStyle = '#f5d78e';
      ctx.lineWidth = 2.4;
      ctx.stroke();

      // Bridge plank icon indicator
      ctx.fillStyle = '#fef3c7';
      ctx.font = '700 10px "Cinzel", serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('BRIDGE', x, y);
      ctx.restore();
    });
  }

  if (data.spawnTargetKeys && data.spawnTargetKeys.size > 0) {
    data.spawnTargetKeys.forEach((key) => {
      const [cStr, rStr] = key.split(',');
      const { x, y } = hexToPixel(Number(cStr), Number(rStr));
      if (!isPointInBounds(x, y, cullBounds)) return;
      ctx.save();
      traceTiltedHexPath(ctx, x, y, HEX_RADIUS - 1.5);
      ctx.fillStyle = `rgba(168, 85, 247, ${0.22 + pulse * 0.14})`;
      ctx.fill();
      ctx.strokeStyle = '#c084fc';
      ctx.lineWidth = 2.4;
      ctx.stroke();

      ctx.fillStyle = '#f3e8ff';
      ctx.font = '700 9.5px "Cinzel", serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('SPAWN', x, y);
      ctx.restore();
    });
  }

  if (data.hoveredHex) {
    const { x, y } = hexToPixel(data.hoveredHex.col, data.hoveredHex.row);
    if (isPointInBounds(x, y, cullBounds)) {
      ctx.save();
      traceTiltedHexPath(ctx, x, y, HEX_RADIUS - 1);
      ctx.strokeStyle = 'rgba(242, 210, 138, 0.65)';
      ctx.lineWidth = 1.9;
      ctx.stroke();
      ctx.restore();
    }
  }

  if (data.selectedHex) {
    const { x, y } = hexToPixel(data.selectedHex.col, data.selectedHex.row);
    if (isPointInBounds(x, y, cullBounds)) {
      ctx.save();
      traceTiltedHexPath(ctx, x, y, HEX_RADIUS - 1);
      ctx.strokeStyle = '#f5d78e';
      ctx.lineWidth = 2.8;
      ctx.stroke();
      ctx.restore();
    }
  }

  // PASS 5b: Active Trade Route Paths (respecting Fog of War & viewport culling)
  if (data.tradeRoutes && data.tradeRoutes.length > 0) {
    drawTradeRoutePaths(ctx, data.tradeRoutes, data.playerFaction, data.visibility, data.timeMs, cullBounds);
  }

  // PASS 6: 2.5D Depth-Sorted Castles, Standing Units, and Procedural Overhang Fallbacks
  type DrawProp = { sortY: number; draw: () => void };
  const props: DrawProp[] = [];

  const cityByPos = new Map<string, CityData>();
  const garrisonByPos = new Map<string, UnitInstance>();
  for (const u of data.units) {
    if (u.hp <= 0 || data.aiHiddenUnitIds?.has(u.id)) continue;
    const disp = data.aiDisplayPos?.get(u.id) ?? { col: u.col, row: u.row };
    const isFriendlyToPlayer = !u.isRogue && u.factionId === data.playerFaction;
    if (!isFriendlyToPlayer && getTileVisibility(data.visibility, disp.col, disp.row) !== 'visible') {
      continue;
    }
    const anim = data.moveAnims.get(u.id);
    const isAnimatingMove = Boolean(anim && anim.elapsed < anim.duration);
    if (!isAnimatingMove) {
      garrisonByPos.set(hexKey(disp.col, disp.row), u);
    }
  }

  for (const city of data.cities) {
    const cKey = hexKey(city.col, city.row);
    cityByPos.set(cKey, city);
    const vis = getTileVisibility(data.visibility, city.col, city.row);
    if (vis === 'unexplored') continue;
    const { x, y } = hexToPixel(city.col, city.row);
    if (!isPointInBounds(x, y, cullBounds)) continue;
    const ownerEra = city.owner && data.factions[city.owner] ? data.factions[city.owner].era : 1;
    const garrisonUnit = garrisonByPos.get(cKey) ?? null;
    props.push({
      sortY: y,
      draw: () => drawCityCastle(ctx, city, x, y, ownerEra, data.timeMs, garrisonUnit),
    });
  }

  // Only draw procedural forest/mountain overhangs if their tile PNG is not loaded yet, plus Tile Improvements, Ruins & Rogue Camps (viewport-culled)
  for (const entry of visibleTiles) {
    const { tile, x, y } = entry;
    if (getTileVisibility(data.visibility, tile.col, tile.row) === 'unexplored') continue;
    if (tile.terrain === 'forest' && !getTileTexture('forest')) {
      props.push({
        sortY: y - 4,
        draw: () => drawForestOverhangFallback(ctx, tile, x, y),
      });
    } else if (tile.terrain === 'mountain' && !getTileTexture('mountain')) {
      props.push({
        sortY: y - 2,
        draw: () => drawMountainOverhangFallback(ctx, tile, x, y),
      });
    }
    if (tile.improvement) {
      props.push({
        sortY: y - 1,
        draw: () => drawTileImprovement(ctx, tile, x, y, data.timeMs),
      });
    }
    if (tile.wonderId) {
      const wId = tile.wonderId;
      const onCityTile = tile.terrain === 'city';
      props.push({
        sortY: onCityTile ? y - 7 : y - 0.35,
        draw: () =>
          drawWorldWonderLandmark(
            ctx,
            wId,
            onCityTile ? x + 22 : x,
            onCityTile ? y - 10 : y,
            data.timeMs,
            onCityTile ? 0.78 : 1.0
          ),
      });
    }
    if (tile.hasRuin) {
      props.push({
        sortY: y - 0.5,
        draw: () => drawAncientRuin(ctx, tile, x, y, data.timeMs),
      });
    }
    if (tile.rogueCamp) {
      props.push({
        sortY: y - 0.4,
        draw: () => drawRogueEncampment(ctx, tile, x, y, data.timeMs),
      });
    }
    if (tile.resource && tile.terrain !== 'city') {
      const resId = tile.resource;
      props.push({
        sortY: y + 0.5,
        draw: () => drawResourceDeposit(ctx, tile, resId, x, y, data.timeMs),
      });
    }
  }

  if (data.rifts && data.rifts.length > 0) {
    for (const portal of data.rifts) {
      if (portal.hp <= 0) continue;
      if (getTileVisibility(data.visibility, portal.col, portal.row) === 'unexplored') continue;
      const { x, y } = hexToPixel(portal.col, portal.row);
      if (!isPointInBounds(x, y, cullBounds)) continue;
      props.push({
        sortY: y - 0.2,
        draw: () => drawAbyssalRiftPortal(ctx, portal, x, y, data.timeMs),
      });
    }
  }

  // Absolute Hex Snapping for every Unit (hide enemy/rogue units outside active sight & viewport bounds)
  for (const u of data.units) {
    if (u.hp <= 0 || data.aiHiddenUnitIds?.has(u.id)) continue;
    const disp = data.aiDisplayPos?.get(u.id) ?? { col: u.col, row: u.row };
    const vis = getTileVisibility(data.visibility, disp.col, disp.row);
    const isFriendlyToPlayer = !u.isRogue && u.factionId === data.playerFaction;
    if (!isFriendlyToPlayer && vis !== 'visible') continue;

    const anim = data.moveAnims.get(u.id);
    const exact = hexToPixel(disp.col, disp.row);
    let drawX = exact.x;
    let drawY = exact.y;
    const isAnimatingMove = Boolean(anim && anim.elapsed < anim.duration);
    if (anim && isAnimatingMove) {
      const t = easeOutCubic(Math.max(0, Math.min(1, anim.elapsed / anim.duration)));
      drawX = anim.fromX + (anim.toX - anim.fromX) * t;
      drawY = anim.fromY + (anim.toY - anim.fromY) * t;
    }
    if (!isPointInBounds(drawX, drawY, cullBounds)) continue;

    const isSelected =
      data.selectedHex !== null &&
      data.selectedHex.col === disp.col &&
      data.selectedHex.row === disp.row;
    const uEra = u.era ?? data.factions[u.factionId]?.era ?? 1;
    const inCity = !isAnimatingMove && cityByPos.has(hexKey(disp.col, disp.row));
    const isUnique = u.slot === 'unique';

    props.push({
      sortY: drawY + (inCity ? 8 : 3),
      draw: () => {
        if (isUnique) {
          ctx.save();
          const halo = ctx.createRadialGradient(drawX, drawY + 6, 4, drawX, drawY + 6, 30);
          halo.addColorStop(0, 'rgba(245, 215, 142, 0.34)');
          halo.addColorStop(1, 'rgba(245, 215, 142, 0)');
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.ellipse(drawX, drawY + 6, 30, 14, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        drawUnitToken(
          ctx,
          drawX,
          drawY + (inCity ? 2 : -2),
          u,
          uEra,
          isSelected,
          data.timeMs,
          inCity ? 0.8 : 1.0,
          false
        );
      },
    });
  }

  props.sort((a, b) => a.sortY - b.sortY);
  for (const p of props) {
    p.draw();
  }

  // PASS 6b: 3-State Fog of War & Soft-Edged Atmospheric Unexplored Mist (viewport-culled)
  if (data.visibility) {
    drawFogOfWarOverlay(ctx, data.grid, visibleTiles, data.visibility, data.timeMs);
  }

  // PASS 7: Combat Projectiles, Impact Flashes & Floating Numbers (viewport-culled)
  for (const proj of data.projectiles) {
    if (
      !isPointInBounds(proj.fromX, proj.fromY, cullBounds) &&
      !isPointInBounds(proj.toX, proj.toY, cullBounds)
    ) {
      continue;
    }
    drawProjectile(ctx, proj);
  }
  for (const flash of data.impactFlashes) {
    if (!isPointInBounds(flash.x, flash.y, cullBounds)) continue;
    drawImpactFlash(ctx, flash);
  }
  for (const ft of data.floatingTexts) {
    if (!isPointInBounds(ft.x, ft.y, cullBounds)) continue;
    const t = Math.min(1, ft.elapsed / ft.duration);
    const alpha = t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3;
    const riseY = ft.y - t * 32;
    ctx.save();
    ctx.globalAlpha = Math.max(0, alpha);
    ctx.font = '700 13px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.lineWidth = 3.6;
    ctx.strokeStyle = '#07090d';
    ctx.strokeText(ft.text, ft.x, riseY);
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, ft.x, riseY);
    ctx.restore();
  }

  // PASS 7b: Interactive Tactical Combat Trajectory, Flanking Rings & Projected Damage Pill
  if (
    data.hoveredAttackPreview &&
    data.hoveredAttackTarget &&
    data.selectedUnitCoord
  ) {
    const preview = data.hoveredAttackPreview;
    const fromCoord = data.selectedUnitCoord;
    const targetCoord = data.hoveredAttackTarget;
    const fromPt = hexToPixel(fromCoord.col, fromCoord.row);
    const toPt = hexToPixel(targetCoord.col, targetCoord.row);

    const attackerUnit = data.units.find(
      (u) =>
        !u.isRogue &&
        u.hp > 0 &&
        u.col === fromCoord.col &&
        u.row === fromCoord.row &&
        u.factionId === data.playerFaction
    );

    // Highlight allied flanking military units adjacent to target
    if (attackerUnit && preview.flankingAlliesCount > 0) {
      for (const ally of data.units) {
        if (ally.hp <= 0 || ally.id === attackerUnit.id || isCivilianUnit(ally) || ally.attack <= 0) {
          continue;
        }
        if (!areUnitsAllied(attackerUnit, ally)) continue;
        if (hexDistance(ally, targetCoord) !== 1) continue;

        const aPt = hexToPixel(ally.col, ally.row);
        ctx.save();
        ctx.strokeStyle = `rgba(52, 211, 153, ${0.72 + pulse * 0.25})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(aPt.x, aPt.y + 4, 18 + pulse * 2, (18 + pulse * 2) * TILT_Y, 0, 0, Math.PI * 2);
        ctx.stroke();

        ctx.font = '800 8.5px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#07090d';
        ctx.strokeText('FLANK +15%', aPt.x, aPt.y - 26);
        ctx.fillStyle = '#6ee7b7';
        ctx.fillText('FLANK +15%', aPt.x, aPt.y - 26);
        ctx.restore();
      }
    }

    // Draw dashed curved tactical attack arc from attacker to target
    const midX = (fromPt.x + toPt.x) * 0.5;
    const dist = Math.hypot(toPt.x - fromPt.x, toPt.y - fromPt.y);
    const arcLift = Math.min(44, Math.max(18, dist * 0.22));
    const midY = (fromPt.y + toPt.y) * 0.5 - arcLift;

    ctx.save();
    ctx.strokeStyle = preview.targetWillDieOrCapture
      ? 'rgba(52, 211, 153, 0.92)'
      : 'rgba(248, 113, 113, 0.92)';
    ctx.lineWidth = 2.4;
    ctx.setLineDash([6, 4]);
    ctx.lineDashOffset = -(data.timeMs * 0.03) % 20;
    ctx.beginPath();
    ctx.moveTo(fromPt.x, fromPt.y - 8);
    ctx.quadraticCurveTo(midX, midY, toPt.x, toPt.y - 10);
    ctx.stroke();
    ctx.setLineDash([]);

    // Arrowhead tangent at end of quadratic curve (derivative at t=1 is P2 - P1)
    const tx = toPt.x - midX;
    const ty = toPt.y - 10 - midY;
    const angle = Math.atan2(ty, tx);
    const headLen = 8;
    ctx.fillStyle = preview.targetWillDieOrCapture ? '#6ee7b7' : '#fca5a5';
    ctx.beginPath();
    ctx.moveTo(toPt.x, toPt.y - 10);
    ctx.lineTo(
      toPt.x - headLen * Math.cos(angle - Math.PI / 6),
      toPt.y - 10 - headLen * Math.sin(angle - Math.PI / 6)
    );
    ctx.lineTo(
      toPt.x - headLen * Math.cos(angle + Math.PI / 6),
      toPt.y - 10 - headLen * Math.sin(angle + Math.PI / 6)
    );
    ctx.closePath();
    ctx.fill();

    // Compact projected damage pill above target hex
    const dmgLabel = preview.targetWillDieOrCapture
      ? preview.targetType === 'city'
        ? `CAPTURE (-${preview.expectedDamage})`
        : preview.targetType === 'rift'
        ? `SEAL (-${preview.expectedDamage})`
        : `LETHAL (-${preview.expectedDamage})`
      : `-${preview.expectedDamage} DMG`;
    const counterLabel =
      preview.expectedCounterDamage > 0 ? ` · -${preview.expectedCounterDamage} RET` : '';
    const fullText = `${dmgLabel}${counterLabel}`;

    ctx.font = '700 10px "JetBrains Mono", monospace';
    const textW = ctx.measureText(fullText).width;
    const pillW = textW + 14;
    const pillH = 18;
    const pillX = toPt.x - pillW / 2;
    const pillY = toPt.y - 44;

    ctx.fillStyle = 'rgba(11, 14, 20, 0.92)';
    ctx.strokeStyle = preview.targetWillDieOrCapture ? '#34d399' : '#f87171';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(pillX, pillY, pillW, pillH, 3);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = preview.targetWillDieOrCapture ? '#a7f3d0' : '#fecaca';
    ctx.fillText(fullText, toPt.x, pillY + pillH / 2 + 0.5);
    ctx.restore();
  }

  ctx.restore();
}

const EDGE_DIRS_EVEN: [number, number][] = [
  [+1, 0],  // 0: East (-30 to +30)
  [0, +1],  // 1: South-East (+30 to +90)
  [-1, +1], // 2: South-West (+90 to +150)
  [-1, 0],  // 3: West (+150 to +210)
  [-1, -1], // 4: North-West (+210 to +270)
  [0, -1],  // 5: North-East (+270 to -30)
];

const EDGE_DIRS_ODD: [number, number][] = [
  [+1, 0],  // 0: East
  [+1, +1], // 1: South-East
  [0, +1],  // 2: South-West
  [-1, 0],  // 3: West
  [0, -1],  // 4: North-West
  [+1, -1], // 5: North-East
];

function getEdgeNeighborTile(grid: HexTile[][], col: number, row: number, edgeIdx: number): HexTile | null {
  const dirs = row & 1 ? EDGE_DIRS_ODD : EDGE_DIRS_EVEN;
  const [dc, dr] = dirs[edgeIdx];
  const nc = col + dc;
  const nr = row + dr;
  if (nc < 0 || nc >= GRID_COLS || nr < 0 || nr >= GRID_ROWS) {
    return null;
  }
  return grid[nr][nc];
}

function getTiltedHexVertices(cx: number, cy: number, radius: number): { x: number; y: number }[] {
  const verts: { x: number; y: number }[] = [];
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 180) * (60 * i - 30);
    verts.push({
      x: cx + radius * Math.cos(angle),
      y: cy + radius * Math.sin(angle) * TILT_Y,
    });
  }
  return verts;
}

function drawIsometricHexTile(
  ctx: CanvasRenderingContext2D,
  grid: HexTile[][],
  tile: HexTile,
  x: number,
  y: number,
  timeMs: number
) {
  if (tile.terrain === 'water') {
    drawSeamlessWaterTile(ctx, grid, tile, x, y, timeMs);
    return;
  }

  const tex = getTileTexture(tile.terrain);
  if (isSpriteReady(tex)) {
    // Anchor each isometric tile by its bottom hex base so peaks, pine trees, and reeds protrude upward without clipping
    const { width: texW, height: texH } = getSpriteDimensions(tex);
    const drawW = HEX_WIDTH * 1.022;
    const drawH = drawW * (texH / Math.max(1, texW));
    const rimOffset = drawW * 0.055; // Beveled 3D slab edge height beneath the hex base
    const bottomY = y + HEX_HEIGHT / 2 + rimOffset;
    const drawX = x - drawW / 2;
    const drawY = bottomY - drawH;

    try {
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(tex, drawX, drawY, drawW, drawH);
      ctx.restore();
      return;
    } catch {
      ctx.restore();
    }
  }

  // Multi-layered Procedural Canvas Fallbacks (shown only if PNG not yet decoded)
  ctx.save();
  traceTiltedHexPath(ctx, x, y, HEX_RADIUS);
  ctx.fillStyle = '#272f1d';
  ctx.fill();

  if (tile.terrain === 'plains') {
    const g = ctx.createRadialGradient(x, y, 4, x, y, HEX_RADIUS * 1.15);
    g.addColorStop(0, 'rgba(72, 86, 48, 0.55)');
    g.addColorStop(0.65, 'rgba(54, 66, 36, 0.3)');
    g.addColorStop(1, 'rgba(54, 66, 36, 0)');
    ctx.fillStyle = g;
    ctx.fill();
  } else if (tile.terrain === 'forest') {
    const g = ctx.createRadialGradient(x, y, 6, x, y, HEX_RADIUS * 1.2);
    g.addColorStop(0, 'rgba(20, 34, 18, 0.92)');
    g.addColorStop(1, 'rgba(24, 38, 21, 0)');
    ctx.fillStyle = g;
    ctx.fill();
  } else if (tile.terrain === 'mountain') {
    const g = ctx.createRadialGradient(x, y, 8, x, y, HEX_RADIUS * 1.2);
    g.addColorStop(0, 'rgba(46, 52, 60, 0.94)');
    g.addColorStop(1, 'rgba(38, 44, 52, 0)');
    ctx.fillStyle = g;
    ctx.fill();
  } else if (tile.terrain === 'marsh') {
    const mg = ctx.createRadialGradient(x, y, 4, x, y, HEX_RADIUS * 1.2);
    mg.addColorStop(0, 'rgba(42, 52, 34, 0.92)');
    mg.addColorStop(1, 'rgba(34, 44, 30, 0)');
    ctx.fillStyle = mg;
    ctx.fill();

    const mistAlpha = 0.14 + 0.08 * Math.sin(timeMs * 0.002 + tile.seed);
    ctx.fillStyle = `rgba(110, 155, 130, ${mistAlpha})`;
    ctx.beginPath();
    ctx.ellipse(x, y + 2, 14, 6, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (tile.terrain === 'city') {
    const g = ctx.createRadialGradient(x, y, 8, x, y, HEX_RADIUS * 1.15);
    g.addColorStop(0, 'rgba(78, 70, 58, 0.9)');
    g.addColorStop(1, 'rgba(58, 52, 43, 0)');
    ctx.fillStyle = g;
    ctx.fill();
  }
  ctx.restore();
}

function drawSeamlessWaterTile(
  ctx: CanvasRenderingContext2D,
  grid: HexTile[][],
  tile: HexTile,
  x: number,
  y: number,
  timeMs: number
) {
  const neighbors: (HexTile | null)[] = [];
  const isWaterEdge: boolean[] = [];
  const isLandEdge: boolean[] = [];

  for (let e = 0; e < 6; e++) {
    const nb = getEdgeNeighborTile(grid, tile.col, tile.row, e);
    neighbors.push(nb);
    isWaterEdge.push(nb !== null && nb.terrain === 'water');
    isLandEdge.push(nb !== null && nb.terrain !== 'water');
  }

  const verts = getTiltedHexVertices(x, y, HEX_RADIUS);

  // Outer 3D island rim only on bottom edges exposed off the board edge
  const rimH = HEX_WIDTH * 0.055;
  for (const edgeIdx of [1, 2]) {
    if (neighbors[edgeIdx] === null) {
      const a = verts[edgeIdx];
      const b = verts[(edgeIdx + 1) % 6];
      ctx.save();
      const rimGrad = ctx.createLinearGradient(0, a.y, 0, Math.max(a.y, b.y) + rimH);
      rimGrad.addColorStop(0, '#1e2833');
      rimGrad.addColorStop(1, '#0d131a');
      ctx.fillStyle = rimGrad;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.lineTo(b.x, b.y + rimH);
      ctx.lineTo(a.x, a.y + rimH);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  // Build water fill path, expanding slightly (+0.85px) only on shared water vertices to prevent hairline seams
  const waterVerts = verts.map((v, i) => {
    const prevEdgeIsWater = isWaterEdge[(i + 5) % 6];
    const nextEdgeIsWater = isWaterEdge[i];
    if (!prevEdgeIsWater && !nextEdgeIsWater) return v;
    const dx = v.x - x;
    const dy = v.y - y;
    const len = Math.hypot(dx, dy) || 1;
    const expand = prevEdgeIsWater && nextEdgeIsWater ? 0.95 : 0.45;
    return { x: v.x + (dx / len) * expand, y: v.y + (dy / len) * expand };
  });

  const traceWaterPath = () => {
    ctx.beginPath();
    waterVerts.forEach((v, idx) => {
      if (idx === 0) ctx.moveTo(v.x, v.y);
      else ctx.lineTo(v.x, v.y);
    });
    ctx.closePath();
  };

  // Resolve seamless pixel-art CanvasPattern with gentle animated drift
  const waterTex = getWaterTexture();
  let waterFill: string | CanvasGradient | CanvasPattern | null = null;
  if (isSpriteReady(waterTex)) {
    const pattern = ctx.createPattern(waterTex, 'repeat');
    if (pattern) {
      // Scale pixel-art tile to ~152 world px so pixel density matches the map tiles cleanly
      const { width: waterTexW } = getSpriteDimensions(waterTex);
      const worldTileSize = 152;
      const texScale = worldTileSize / Math.max(1, waterTexW);
      const driftX = (timeMs * 0.0055) % worldTileSize;
      const driftY = Math.sin(timeMs * 0.00085) * 3.0 + ((timeMs * 0.0021) % worldTileSize);
      if (typeof DOMMatrix !== 'undefined' && typeof pattern.setTransform === 'function') {
        pattern.setTransform(new DOMMatrix().translate(driftX, driftY).scale(texScale, texScale));
      }
      waterFill = pattern;
    }
  }

  // Fallback gradient while water texture image is still decoding
  if (!waterFill) {
    const lastHex = hexToPixel(GRID_COLS - 1, GRID_ROWS - 1);
    const fallbackGrad = ctx.createLinearGradient(
      -HEX_WIDTH * 0.5,
      -HEX_HEIGHT * 0.5,
      lastHex.x + HEX_WIDTH * 0.5,
      lastHex.y + HEX_HEIGHT * 0.5
    );
    fallbackGrad.addColorStop(0, '#142738');
    fallbackGrad.addColorStop(0.5, '#193247');
    fallbackGrad.addColorStop(1, '#112130');
    waterFill = fallbackGrad;
  }

  ctx.save();
  traceWaterPath();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'medium';
  ctx.fillStyle = waterFill;
  ctx.fill();

  // Seal shared water-to-water edges with the same seamless pattern so adjacent hexes have zero seam
  ctx.strokeStyle = waterFill;
  ctx.lineWidth = 1.9;
  ctx.lineCap = 'round';
  for (let e = 0; e < 6; e++) {
    if (isWaterEdge[e]) {
      const a = verts[e];
      const b = verts[(e + 1) % 6];
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
  }

  // Clip sunken shoreline shadows & pixel foam strictly inside the water hex
  traceWaterPath();
  ctx.clip();

  // Dark earthen/mossy shoreline shadow & subtle pixel foam border ONLY along edges bordering land hexes
  for (let e = 0; e < 6; e++) {
    if (!isLandEdge[e]) continue;
    const p1 = verts[e];
    const p2 = verts[(e + 1) % 6];
    const mx = (p1.x + p2.x) * 0.5;
    const my = (p1.y + p2.y) * 0.5;
    const toCenterX = x - mx;
    const toCenterY = y - my;
    const dist = Math.hypot(toCenterX, toCenterY) || 1;
    const nx = toCenterX / dist;
    const ny = toCenterY / dist;

    // Upper edges (NW=4, NE=5) cast deeper earthen/mossy bank shadows so water looks sunken below terrain
    const isUpperBank = e === 4 || e === 5;
    const isSideBank = e === 0 || e === 3;
    const bankDepth = isUpperBank ? 14.5 : isSideBank ? 11.5 : 9.5;

    const startIsCornerWithWater = isWaterEdge[(e + 5) % 6];
    const endIsCornerWithWater = isWaterEdge[(e + 1) % 6];
    const startDepth = startIsCornerWithWater ? 2.5 : bankDepth;
    const endDepth = endIsCornerWithWater ? 2.5 : bankDepth;

    const i1x = p1.x + nx * startDepth;
    const i1y = p1.y + ny * startDepth;
    const i2x = p2.x + nx * endDepth;
    const i2y = p2.y + ny * endDepth;

    // 1. Sunken earthen/mossy shoreline shadow gradient
    const bankGrad = ctx.createLinearGradient(mx, my, mx + nx * bankDepth, my + ny * bankDepth);
    bankGrad.addColorStop(0, isUpperBank ? 'rgba(28, 25, 18, 0.92)' : 'rgba(36, 33, 24, 0.84)');
    bankGrad.addColorStop(0.28, 'rgba(34, 41, 28, 0.62)');
    bankGrad.addColorStop(0.62, 'rgba(13, 24, 34, 0.34)');
    bankGrad.addColorStop(1, 'rgba(13, 24, 34, 0)');

    ctx.fillStyle = bankGrad;
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.lineTo(i2x, i2y);
    ctx.quadraticCurveTo(mx + nx * (bankDepth * 1.12), my + ny * (bankDepth * 1.12), i1x, i1y);
    ctx.closePath();
    ctx.fill();

    // Crisp dark mossy rim right against the terrain edge for recessed 2.5D depth
    ctx.strokeStyle = isUpperBank ? 'rgba(18, 17, 12, 0.85)' : 'rgba(26, 24, 18, 0.68)';
    ctx.lineWidth = isUpperBank ? 2.6 : 1.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();

    // 2. Subtle pixel-art shoreline foam border tucked just off the shadowed bank
    const edgeDx = p2.x - p1.x;
    const edgeDy = p2.y - p1.y;
    const foamDepth = isUpperBank ? 5.2 : 3.8;
    const foamPulse = 0.22 + 0.08 * Math.sin(timeMs * 0.0022 + e * 1.3 + tile.seed * 0.01);
    const steps = 7;
    for (let s = 0; s < steps; s++) {
      if (s === 0 && startIsCornerWithWater) continue;
      if (s === steps - 1 && endIsCornerWithWater) continue;
      const t = (s + 0.5) / steps;
      const jitter = (((tile.seed + e * 23 + s * 11) % 5) - 2) * 0.45;
      const fx = p1.x + edgeDx * t + nx * (foamDepth + jitter);
      const fy = p1.y + edgeDy * t + ny * (foamDepth + jitter);
      const pixelW = s % 2 === 0 ? 3.2 : 2.0;
      const pixelH = 1.6;
      ctx.fillStyle =
        s % 3 === 0
          ? `rgba(196, 230, 245, ${foamPulse})`
          : `rgba(128, 182, 210, ${foamPulse * 0.72})`;
      ctx.fillRect(Math.round(fx - pixelW / 2), Math.round(fy - pixelH / 2), pixelW, pixelH);
    }

    // Subtle earthen pebbles tucked into the bank shadow
    for (let k = 0; k < 3; k++) {
      const t = 0.2 + k * 0.3 + (((tile.seed + e * 17 + k * 31) % 7) - 3) * 0.02;
      const sx = p1.x + edgeDx * t + nx * 2.1;
      const sy = p1.y + edgeDy * t + ny * 2.1;
      ctx.fillStyle = k % 2 === 0 ? 'rgba(54, 52, 42, 0.8)' : 'rgba(32, 34, 24, 0.8)';
      ctx.fillRect(Math.round(sx - 1.5), Math.round(sy - 1), 3, 2);
    }
  }

  ctx.restore();
}

function getBridgeAngle(grid: HexTile[][], tile: HexTile): number {
  const isWater = (e: number) => {
    const nb = getEdgeNeighborTile(grid, tile.col, tile.row, e);
    return nb !== null && nb.terrain === 'water';
  };

  const diagAngle = Math.atan2(1.5 * HEX_RADIUS * TILT_Y, 0.5 * HEX_WIDTH); // ~50 deg in tilted isometric space

  // Prefer crossing directly between two opposing non-water land banks
  if (!isWater(0) && !isWater(3)) return 0; // East-West span across N-S river
  if (!isWater(1) && !isWater(4)) return diagAngle; // NW-SE span
  if (!isWater(2) && !isWater(5)) return -diagAngle; // SW-NE span

  // Fallback: orient perpendicular to average water channel direction
  let wx = 0;
  let wy = 0;
  for (let e = 0; e < 6; e++) {
    if (isWater(e)) {
      const a = (Math.PI / 180) * (60 * e);
      wx += Math.cos(a);
      wy += Math.sin(a) * TILT_Y;
    }
  }
  if (Math.hypot(wx, wy) > 0.05) {
    let perp = Math.atan2(-wx, wy);
    if (perp > Math.PI / 2) perp -= Math.PI;
    if (perp <= -Math.PI / 2) perp += Math.PI;
    return perp;
  }
  return 0;
}

function drawWaterBridges(
  ctx: CanvasRenderingContext2D,
  grid: HexTile[][],
  visibleTiles: SortedTileEntry[],
  timeMs: number,
  visibility?: VisibilityState[][]
) {
  for (const entry of visibleTiles) {
    const wt = entry.tile;
    if (wt.terrain !== 'water' || !wt.hasBridge) continue;
    if (getTileVisibility(visibility, wt.col, wt.row) === 'unexplored') continue;

    const { x, y } = entry;
    const angle = getBridgeAngle(grid, wt);
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);

      const pilingPositions = [
        { u: -17, v: -6.5 },
        { u: 0, v: -6.5 },
        { u: 17, v: -6.5 },
        { u: -17, v: 6.5 },
        { u: 0, v: 6.5 },
        { u: 17, v: 6.5 },
      ];

      // 1. Water ripples and submerged timber pilings standing vertically in the water
      const drawPilings = (vSign: number) => {
        for (const p of pilingPositions) {
          if (Math.sign(p.v) !== vSign) continue;
          const archLift = (1 - (p.u / 30) * (p.u / 30)) * 3.5;
          const topX = x + p.u * cosA - p.v * sinA;
          const topY = y + p.u * sinA + p.v * cosA - archLift;
          const waterY = topY + 11.5;

          // Water foam ring around submerged piling base
          const rippleR = 4.6 + 0.5 * Math.sin(timeMs * 0.003 + p.u);
          ctx.save();
          ctx.strokeStyle = 'rgba(186, 220, 238, 0.36)';
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.ellipse(topX, waterY + 1.5, rippleR, rippleR * 0.45, 0, 0, Math.PI * 2);
          ctx.stroke();

          // Submerged lower piling fading into deep water
          const subGrad = ctx.createLinearGradient(topX, waterY - 1, topX, waterY + 6.5);
          subGrad.addColorStop(0, 'rgba(30, 42, 46, 0.85)');
          subGrad.addColorStop(1, 'rgba(16, 32, 46, 0)');
          ctx.fillStyle = subGrad;
          ctx.fillRect(topX - 2.2, waterY - 1, 4.4, 7.5);

          // Above-water timber piling
          ctx.fillStyle = '#4a311e';
          ctx.strokeStyle = '#18110b';
          ctx.lineWidth = 1;
          ctx.fillRect(topX - 2.3, topY, 4.6, waterY - topY);
          ctx.strokeRect(topX - 2.3, topY, 4.6, waterY - topY);

          // Subtle lit edge on piling
          ctx.fillStyle = 'rgba(176, 132, 92, 0.35)';
          ctx.fillRect(topX - 1.5, topY + 0.5, 1.3, waterY - topY - 1);
          ctx.restore();
        }
      };

      // Back pilings behind the deck
      drawPilings(-1);

      // 2. Soft drop shadow onto water underneath bridge span
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.fillStyle = 'rgba(4, 10, 18, 0.5)';
      ctx.beginPath();
      ctx.roundRect(-31, -2, 62, 16, 4);
      ctx.fill();
      ctx.restore();

      // Front pilings tucked under front edge of deck
      drawPilings(1);

      // 3. Arched stone & timber bridge deck spanning cleanly across the water channel
      ctx.save();
      ctx.translate(x, y - 3);
      ctx.rotate(angle);

      // Stone shore abutments at left and right ends
      ctx.fillStyle = '#524b40';
      ctx.strokeStyle = '#1a1714';
      ctx.lineWidth = 1.2;
      ctx.fillRect(-35, -8, 8, 16);
      ctx.strokeRect(-35, -8, 8, 16);
      ctx.fillRect(27, -8, 8, 16);
      ctx.strokeRect(27, -8, 8, 16);

      // Arched timber roadway
      const deckGrad = ctx.createLinearGradient(0, -10, 0, 7);
      deckGrad.addColorStop(0, '#785a3c');
      deckGrad.addColorStop(0.55, '#62482f');
      deckGrad.addColorStop(1, '#422f1e');
      ctx.fillStyle = deckGrad;
      ctx.strokeStyle = '#1c1510';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(-31, -6.5);
      ctx.quadraticCurveTo(0, -10.5, 31, -6.5);
      ctx.lineTo(31, 6.5);
      ctx.quadraticCurveTo(0, 3.2, -31, 6.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Individual deck plank lines
      ctx.strokeStyle = 'rgba(26, 18, 11, 0.62)';
      ctx.lineWidth = 0.95;
      for (let px = -25; px <= 25; px += 6.25) {
        const lift = (1 - (px / 31) * (px / 31)) * 3.3;
        ctx.beginPath();
        ctx.moveTo(px, -6.3 - lift);
        ctx.lineTo(px, 6.2 - lift);
        ctx.stroke();
      }

      // Top & bottom parapet rails + wooden rail posts
      ctx.strokeStyle = '#9c7c57';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-32, -7.2);
      ctx.quadraticCurveTo(0, -11.2, 32, -7.2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-32, 6.6);
      ctx.quadraticCurveTo(0, 3.1, 32, 6.6);
      ctx.stroke();

      ctx.fillStyle = '#5c4228';
      ctx.strokeStyle = '#18110b';
      ctx.lineWidth = 0.9;
      for (const postX of [-29, -15, 0, 15, 29]) {
        const lift = (1 - (postX / 31) * (postX / 31)) * 3.3;
        ctx.fillRect(postX - 1.4, -8.5 - lift, 2.8, 3.2);
        ctx.strokeRect(postX - 1.4, -8.5 - lift, 2.8, 3.2);
        ctx.fillRect(postX - 1.4, 5.2 - lift, 2.8, 3.2);
        ctx.strokeRect(postX - 1.4, 5.2 - lift, 2.8, 3.2);
      }

      ctx.restore();
  }
}

function drawForestOverhangFallback(ctx: CanvasRenderingContext2D, tile: HexTile, x: number, y: number) {
  ctx.save();
  const trees = [
    { dx: -15, dy: -16, s: 0.9 },
    { dx: 11, dy: -17, s: 0.95 },
    { dx: -20, dy: 0, s: 0.92 },
    { dx: 0, dy: -19, s: 1.06 },
    { dx: 17, dy: -1, s: 0.96 },
    { dx: -6, dy: 4, s: 1.12 },
    { dx: 8, dy: 11, s: 0.92 },
  ];
  const jitter = ((tile.seed % 5) - 2) * 1.2;

  for (const tr of trees) {
    const tx = x + tr.dx + jitter;
    const ty = y + tr.dy * TILT_Y;

    ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
    ctx.beginPath();
    ctx.ellipse(tx + 3, ty + 5.5 * tr.s, 8 * tr.s, 3.6 * tr.s, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#3b291d';
    ctx.fillRect(tx - 1.3 * tr.s, ty + 1.5 * tr.s, 2.6 * tr.s, 4.5 * tr.s);

    ctx.fillStyle = '#132816';
    ctx.strokeStyle = '#09120a';
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.moveTo(tx, ty - 13 * tr.s);
    ctx.lineTo(tx + 8.5 * tr.s, ty + 3.5 * tr.s);
    ctx.lineTo(tx - 8.5 * tr.s, ty + 3.5 * tr.s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#1f3f23';
    ctx.beginPath();
    ctx.moveTo(tx, ty - 18 * tr.s);
    ctx.lineTo(tx + 6.8 * tr.s, ty - 2 * tr.s);
    ctx.lineTo(tx - 6.8 * tr.s, ty - 2 * tr.s);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#2e5c33';
    ctx.beginPath();
    ctx.moveTo(tx, ty - 22 * tr.s);
    ctx.lineTo(tx + 4.2 * tr.s, ty - 9 * tr.s);
    ctx.lineTo(tx - 4.2 * tr.s, ty - 9 * tr.s);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawMountainOverhangFallback(ctx: CanvasRenderingContext2D, tile: HexTile, x: number, y: number) {
  ctx.save();
  const peaks = [
    { dx: -15, dy: 4, w: 16, h: 32 },
    { dx: 15, dy: 6, w: 15, h: 29 },
    { dx: 0, dy: 9, w: 20, h: 44 },
  ];
  const off = ((tile.seed % 5) - 2) * 0.8;

  for (const pk of peaks) {
    const px = x + pk.dx + off;
    const py = y + pk.dy * TILT_Y;

    ctx.fillStyle = '#7b8594';
    ctx.beginPath();
    ctx.moveTo(px, py - pk.h);
    ctx.lineTo(px - pk.w, py);
    ctx.lineTo(px - 1, py + 3);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#2b313a';
    ctx.beginPath();
    ctx.moveTo(px, py - pk.h);
    ctx.lineTo(px + pk.w, py);
    ctx.lineTo(px - 1, py + 3);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.moveTo(px, py - pk.h);
    ctx.lineTo(px - pk.w * 0.42, py - pk.h * 0.56);
    ctx.lineTo(px - pk.w * 0.05, py - pk.h * 0.65);
    ctx.lineTo(px + pk.w * 0.36, py - pk.h * 0.52);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#12151a';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(px - pk.w, py);
    ctx.lineTo(px, py - pk.h);
    ctx.lineTo(px + pk.w, py);
    ctx.stroke();
  }
  ctx.restore();
}

function drawCityCastle(
  ctx: CanvasRenderingContext2D,
  city: CityData,
  x: number,
  y: number,
  era: number,
  timeMs: number,
  garrisonUnit: UnitInstance | null
) {
  ctx.save();
  ctx.translate(x, y);

  const ownerColor = city.owner ? FACTIONS[city.owner].color : '#94a3b8';

  // Subtle grounded drop shadow beneath the castle
  const shGrad = ctx.createRadialGradient(0, 10, 4, 0, 10, 31);
  shGrad.addColorStop(0, 'rgba(0, 0, 0, 0.56)');
  shGrad.addColorStop(0.65, 'rgba(0, 0, 0, 0.28)');
  shGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = shGrad;
  ctx.beginPath();
  ctx.ellipse(1, 10, 29, 12, 0, 0, Math.PI * 2);
  ctx.fill();

  const citySprite = getCitySprite(city.owner);
  let drewCitySprite = false;
  if (isSpriteReady(citySprite)) {
    const { width: natW, height: natH } = getSpriteDimensions(citySprite);
    const maxW = HEX_WIDTH * 0.85; // ~85% of hex width
    const maxH = HEX_WIDTH * 0.96;
    const aspect = natW / Math.max(1, natH);
    let drawW = maxW;
    let drawH = drawW / Math.max(0.1, aspect);
    if (drawH > maxH) {
      drawH = maxH;
      drawW = drawH * aspect;
    }
    try {
      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.5)';
      ctx.shadowBlur = 5;
      ctx.shadowOffsetY = 2;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(citySprite, -drawW / 2, 12 - drawH, drawW, drawH);
      ctx.restore();
      drewCitySprite = true;
    } catch {
      ctx.restore();
      drewCitySprite = false;
    }
  }
  if (!drewCitySprite) {
    ctx.fillStyle = '#57534e';
    ctx.strokeStyle = '#141210';
    ctx.lineWidth = 1.3;
    ctx.fillRect(-11, -28, 22, 34);
    ctx.strokeRect(-11, -28, 22, 34);

    ctx.fillStyle = city.owner ? ownerColor : '#475569';
    ctx.beginPath();
    ctx.moveTo(-13, -28);
    ctx.lineTo(0, -40);
    ctx.lineTo(13, -28);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    [-24, 14].forEach((tx) => {
      ctx.fillStyle = '#78716c';
      ctx.fillRect(tx, -19, 10, 29);
      ctx.strokeRect(tx, -19, 10, 29);
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.moveTo(tx - 1.5, -19);
      ctx.lineTo(tx + 5, -29);
      ctx.lineTo(tx + 11.5, -19);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    });

    ctx.fillStyle = '#68625d';
    ctx.fillRect(-21, -4, 42, 15);
    ctx.strokeRect(-21, -4, 42, 15);
    ctx.fillStyle = '#a8a29e';
    for (let bx = -20; bx <= 16; bx += 8) {
      ctx.fillRect(bx, -7, 4.8, 3);
    }

    ctx.fillStyle = '#120f0d';
    ctx.beginPath();
    ctx.arc(0, 11, 6, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.arc(-9, 3, 1.5, 0, Math.PI * 2);
    ctx.arc(9, 3, 1.5, 0, Math.PI * 2);
    ctx.fill();

    const smokePhase = (timeMs * 0.0014 + city.col) % 1;
    ctx.fillStyle = `rgba(203, 213, 225, ${0.42 * (1 - smokePhase)})`;
    ctx.beginPath();
    ctx.arc(11 + Math.sin(timeMs * 0.003) * 2.2, -31 - smokePhase * 14, 2.2 + smokePhase * 2, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#e7e5e4';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, -40);
    ctx.lineTo(0, -51);
    ctx.stroke();

    const wave = Math.sin(timeMs * 0.0065 + city.row) * 2;
    ctx.fillStyle = ownerColor;
    ctx.beginPath();
    ctx.moveTo(0, -51);
    ctx.lineTo(14, -47 + wave);
    ctx.lineTo(0, -42.5);
    ctx.closePath();
    ctx.fill();
  }

  // Clean Single City Banner: [Pop Badge] [Era Numeral] [City Name] + right-aligned garrison shield count
  const garrisonCount = garrisonUnit ? 1 : 0;
  const popVal = city.population ?? 1;
  const popText = String(popVal);
  const eraText = city.owner ? ERA_ROMAN[era as 1 | 2 | 3 | 4 | 5] : '•';

  ctx.font = '700 8px "Cinzel", serif';
  const eraW = Math.max(9, ctx.measureText(eraText).width);

  ctx.font = '600 9.5px "Cinzel", serif';
  const nameW = ctx.measureText(city.name).width;

  const padX = 6;
  const popBoxW = 14;
  const popGap = 5;
  const eraGap = 4;
  const garrisonBlockW = garrisonCount > 0 ? 19 : 0;
  const garrisonGap = garrisonCount > 0 ? 7 : 0;
  const bannerW = Math.max(
    68,
    padX + popBoxW + popGap + eraW + eraGap + nameW + garrisonGap + garrisonBlockW + padX
  );
  const bannerH = 16;
  const bannerX = -bannerW / 2;
  const bannerY = 16;
  const centerY = bannerY + bannerH / 2 + 0.5;

  ctx.fillStyle = 'rgba(10, 13, 18, 0.94)';
  ctx.strokeStyle = city.owner ? ownerColor : '#57534e';
  ctx.lineWidth = 1.15;
  ctx.beginPath();
  ctx.roundRect(bannerX, bannerY, bannerW, bannerH, 2.5);
  ctx.fill();
  ctx.stroke();

  // Left: Population Badge
  const popX = bannerX + 3;
  const popY = bannerY + 2;
  ctx.fillStyle = city.owner ? '#10261e' : '#1b1f26';
  ctx.strokeStyle = city.owner ? '#34d399' : '#64748b';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(popX, popY, popBoxW, bannerH - 4, 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = city.owner ? '#6ee7b7' : '#cbd5e1';
  ctx.font = '700 8.5px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(popText, popX + popBoxW / 2, centerY);

  // Era Numeral
  const eraStartX = popX + popBoxW + popGap;
  ctx.fillStyle = '#e2be73';
  ctx.font = '700 8px "Cinzel", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(eraText, eraStartX + eraW / 2, centerY);

  // Middle: City Name
  ctx.fillStyle = '#f3ecdd';
  ctx.font = '600 9.5px "Cinzel", serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(city.name, eraStartX + eraW + eraGap, centerY);

  // Right: Garrison Shield Icon & Count (never overlaps city name)
  if (garrisonCount > 0 && garrisonUnit) {
    const gColor = FACTIONS[garrisonUnit.factionId].color;
    const shieldX = bannerX + bannerW - padX - 13.5;
    const shieldY = bannerY + bannerH / 2;

    ctx.fillStyle = gColor;
    ctx.strokeStyle = '#e2be73';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(shieldX - 3.2, shieldY - 3.5);
    ctx.lineTo(shieldX + 3.2, shieldY - 3.5);
    ctx.lineTo(shieldX + 3.2, shieldY + 0.2);
    ctx.lineTo(shieldX, shieldY + 4);
    ctx.lineTo(shieldX - 3.2, shieldY + 0.2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#f3ecdd';
    ctx.font = '700 8.5px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(garrisonCount), shieldX + 5.5, centerY);
  }

  if (city.hp < city.maxHp) {
    const bw = 42;
    const ratio = Math.max(0, city.hp / city.maxHp);
    const hpY = bannerY + bannerH + 2.5;
    ctx.fillStyle = '#090c10';
    ctx.fillRect(-bw / 2 - 1, hpY - 0.5, bw + 2, 4.2);
    ctx.fillStyle = ownerColor;
    ctx.fillRect(-bw / 2, hpY + 0.4, bw * ratio, 2.5);
  }

  ctx.restore();
}

function drawCulturalTerritoryBorders(
  ctx: CanvasRenderingContext2D,
  grid: HexTile[][],
  sortedTiles: { tile: HexTile; x: number; y: number }[],
  visibility?: VisibilityState[][]
) {
  ctx.save();
  for (const entry of sortedTiles) {
    if (getTileVisibility(visibility, entry.tile.col, entry.tile.row) === 'unexplored') continue;
    const owner = entry.tile.owner;
    if (!owner) continue;
    const fDef = FACTIONS[owner];
    if (!fDef) continue;

    // Subtle territory wash (~15% alpha) so underlying terrain texture stays crisp
    traceTiltedHexPath(ctx, entry.x, entry.y, HEX_RADIUS - 1);
    ctx.fillStyle = hexToRgba(fDef.color, 0.15);
    ctx.fill();

    // Crisp cultural perimeter lines only on edges bordering different/unowned hexes
    const verts = getTiltedHexVertices(entry.x, entry.y, HEX_RADIUS - 1.5);
    for (let e = 0; e < 6; e++) {
      const nb = getEdgeNeighborTile(grid, entry.tile.col, entry.tile.row, e);
      if (nb && nb.owner === owner) continue;
      const a = verts[e];
      const b = verts[(e + 1) % 6];

      // Outer dark halo for contrast on snow/plains
      ctx.strokeStyle = 'rgba(7, 10, 14, 0.72)';
      ctx.lineWidth = 4.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();

      // Faction cultural border line
      ctx.strokeStyle = fDef.colorGlow;
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawUnexploredBaseTile(
  ctx: CanvasRenderingContext2D,
  grid: HexTile[][],
  tile: HexTile,
  x: number,
  y: number
) {
  const verts = getTiltedHexVertices(x, y, HEX_RADIUS + 0.6);
  const rimH = HEX_WIDTH * 0.055;
  for (const edgeIdx of [1, 2]) {
    const nb = getEdgeNeighborTile(grid, tile.col, tile.row, edgeIdx);
    if (nb === null) {
      const a = verts[edgeIdx];
      const b = verts[(edgeIdx + 1) % 6];
      ctx.save();
      ctx.fillStyle = '#0c0a08';
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.lineTo(b.x, b.y + rimH);
      ctx.lineTo(a.x, a.y + rimH);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  ctx.save();
  traceTiltedHexPath(ctx, x, y, HEX_RADIUS + 0.6);
  ctx.fillStyle = '#13100c';
  ctx.fill();

  // Subtle dark parchment cartography hatching
  ctx.clip();
  ctx.strokeStyle = 'rgba(197, 155, 73, 0.05)';
  ctx.lineWidth = 0.7;
  if ((tile.col + tile.row) % 2 === 0) {
    ctx.beginPath();
    ctx.moveTo(x - 18, y - 9);
    ctx.lineTo(x + 18, y + 9);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(x - 16, y + 8);
    ctx.lineTo(x + 16, y - 8);
    ctx.stroke();
  }
  ctx.restore();
}

function drawFogOfWarOverlay(
  ctx: CanvasRenderingContext2D,
  grid: HexTile[][],
  sortedTiles: { tile: HexTile; x: number; y: number }[],
  visibility: VisibilityState[][],
  timeMs: number
) {
  ctx.save();

  // 1. Explored (Shrouded): Desaturated sepia/dimmed veil preserving terrain & city layouts while hiding enemy unit movements
  const exploredTiles = sortedTiles.filter(
    (entry) => getTileVisibility(visibility, entry.tile.col, entry.tile.row) === 'explored'
  );

  if (exploredTiles.length > 0) {
    // 1a. Real-time desaturation pass over explored tiles
    ctx.save();
    ctx.globalCompositeOperation = 'saturation';
    ctx.fillStyle = 'rgba(128, 128, 128, 0.72)';
    for (const { x, y } of exploredTiles) {
      traceTiltedHexPath(ctx, x, y, HEX_RADIUS + 0.45);
      ctx.fill();
    }

    // 1b. Warm sepia tint pass over desaturated terrain & explored cities
    ctx.globalCompositeOperation = 'color';
    ctx.fillStyle = 'rgba(134, 104, 68, 0.34)';
    for (const { x, y } of exploredTiles) {
      traceTiltedHexPath(ctx, x, y, HEX_RADIUS + 0.45);
      ctx.fill();
    }
    ctx.restore();

    // 1c. Dimmed parchment shadow & soft edge transition toward vibrant Visible tiles
    for (const { tile, x, y } of exploredTiles) {
      traceTiltedHexPath(ctx, x, y, HEX_RADIUS + 0.45);
      ctx.fillStyle = 'rgba(15, 11, 8, 0.36)';
      ctx.fill();

      // Gently dim 2.5D castle spires or mountain peaks extending slightly above hex top
      if (tile.terrain === 'city' || tile.terrain === 'mountain' || tile.wonderId) {
        const tallShroud = ctx.createRadialGradient(x, y - 14, 4, x, y - 14, 30);
        tallShroud.addColorStop(0, 'rgba(22, 17, 12, 0.42)');
        tallShroud.addColorStop(1, 'rgba(22, 17, 12, 0)');
        ctx.fillStyle = tallShroud;
        ctx.beginPath();
        ctx.ellipse(x, y - 14, 28, 22, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Soft warm transition along borders shared with active Visible tiles
      const verts = getTiltedHexVertices(x, y, HEX_RADIUS);
      for (let e = 0; e < 6; e++) {
        const nb = getEdgeNeighborTile(grid, tile.col, tile.row, e);
        if (!nb || getTileVisibility(visibility, nb.col, nb.row) !== 'visible') continue;
        const a = verts[e];
        const b = verts[(e + 1) % 6];
        const mx = (a.x + b.x) * 0.5;
        const my = (a.y + b.y) * 0.5;
        const dx = x - mx;
        const dy = y - my;
        const len = Math.hypot(dx, dy) || 1;
        const nx = dx / len;
        const ny = dy / len;

        const softGrad = ctx.createLinearGradient(mx - nx * 8, my - ny * 8, mx + nx * 8, my + ny * 8);
        softGrad.addColorStop(0, 'rgba(18, 14, 10, 0)');
        softGrad.addColorStop(0.55, 'rgba(18, 14, 10, 0.22)');
        softGrad.addColorStop(1, 'rgba(18, 14, 10, 0)');
        ctx.strokeStyle = softGrad;
        ctx.lineWidth = 13;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    }
  }

  // 2. Unexplored Shroud: Stylized dark parchment & drifting layered clouds
  for (const entry of sortedTiles) {
    const { tile, x, y } = entry;
    const vis = getTileVisibility(visibility, tile.col, tile.row);
    if (vis !== 'unexplored') continue;

    const verts = getTiltedHexVertices(x, y, HEX_RADIUS + 0.85);
    ctx.beginPath();
    verts.forEach((v, idx) => {
      if (idx === 0) ctx.moveTo(v.x, v.y);
      else ctx.lineTo(v.x, v.y);
    });
    ctx.closePath();

    const driftX = Math.sin(timeMs * 0.0005 + tile.seed * 0.13) * 5.5;
    const driftY = Math.cos(timeMs * 0.0004 + tile.seed * 0.09) * 3.2;
    const parchmentGrad = ctx.createRadialGradient(
      x + driftX * 0.4,
      y + driftY * 0.4,
      3,
      x,
      y,
      HEX_RADIUS * 1.1
    );
    parchmentGrad.addColorStop(0, 'rgba(29, 23, 17, 0.96)');
    parchmentGrad.addColorStop(0.65, 'rgba(19, 15, 12, 0.98)');
    parchmentGrad.addColorStop(1, 'rgba(12, 10, 8, 0.99)');
    ctx.fillStyle = parchmentGrad;
    ctx.fill();

    // Stylized drifting cloud puffs across the dark parchment
    const puffOffX = ((tile.seed * 17) % 14) - 7 + driftX;
    const puffOffY = ((tile.seed * 11) % 8) - 4 + driftY;
    const cloudPuff = ctx.createRadialGradient(
      x + puffOffX,
      y + puffOffY - 2,
      2,
      x + puffOffX,
      y + puffOffY,
      22
    );
    cloudPuff.addColorStop(0, 'rgba(68, 56, 42, 0.26)');
    cloudPuff.addColorStop(0.55, 'rgba(42, 34, 26, 0.16)');
    cloudPuff.addColorStop(1, 'rgba(18, 14, 10, 0)');
    ctx.fillStyle = cloudPuff;
    ctx.beginPath();
    ctx.ellipse(x + puffOffX, y + puffOffY, 22, 12.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Faint cartographic contour line on dark parchment
    if ((tile.col * 3 + tile.row * 5) % 4 === 0) {
      ctx.strokeStyle = 'rgba(180, 146, 92, 0.075)';
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.arc(x, y, 9, 0.25, Math.PI * 1.25);
      ctx.stroke();
    }

    // Soft rolling cloud plumes along frontier edges bordering Explored or Visible terrain
    for (let e = 0; e < 6; e++) {
      const nb = getEdgeNeighborTile(grid, tile.col, tile.row, e);
      if (!nb || getTileVisibility(visibility, nb.col, nb.row) === 'unexplored') continue;
      const a = verts[e];
      const b = verts[(e + 1) % 6];
      const mx = (a.x + b.x) * 0.5;
      const my = (a.y + b.y) * 0.5;
      const outX = mx - x;
      const outY = my - y;
      const len = Math.hypot(outX, outY) || 1;
      const nx = outX / len;
      const ny = outY / len;

      const edgeGrad = ctx.createLinearGradient(mx - nx * 4, my - ny * 4, mx + nx * 16, my + ny * 16);
      edgeGrad.addColorStop(0, 'rgba(16, 13, 10, 0.92)');
      edgeGrad.addColorStop(0.45, 'rgba(28, 22, 17, 0.54)');
      edgeGrad.addColorStop(1, 'rgba(28, 22, 17, 0)');

      ctx.strokeStyle = edgeGrad;
      ctx.lineWidth = 22;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();

      for (let w = 0; w < 2; w++) {
        const t = w === 0 ? 0.32 : 0.68;
        const wx = a.x + (b.x - a.x) * t + Math.sin(timeMs * 0.0008 + tile.seed + w * 2) * 2.8;
        const wy = a.y + (b.y - a.y) * t + Math.cos(timeMs * 0.00065 + tile.col + w) * 1.6;
        const wisp = ctx.createRadialGradient(wx, wy, 2, wx, wy, 18);
        wisp.addColorStop(0, 'rgba(48, 39, 30, 0.45)');
        wisp.addColorStop(1, 'rgba(24, 19, 15, 0)');
        ctx.fillStyle = wisp;
        ctx.beginPath();
        ctx.ellipse(wx, wy, 18, 11.5, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  ctx.restore();
}

function drawTileImprovement(
  ctx: CanvasRenderingContext2D,
  tile: HexTile,
  x: number,
  y: number,
  timeMs: number
) {
  ctx.save();
  ctx.translate(x, y);

  if (tile.improvement === 'farm') {
    // Tilled dark-earth plot with neat rows of golden wheat + cozy timber barn
    ctx.fillStyle = 'rgba(84, 58, 28, 0.88)';
    ctx.strokeStyle = '#3b2814';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-22, 2);
    ctx.lineTo(2, -10);
    ctx.lineTo(24, 1);
    ctx.lineTo(0, 13);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Golden wheat furrows waving softly
    const sway = Math.sin(timeMs * 0.0025 + tile.col) * 0.9;
    ctx.strokeStyle = '#eab308';
    ctx.lineWidth = 1.6;
    for (let row = -2; row <= 2; row++) {
      const rx = row * 3.8;
      const ry = row * 2.1;
      for (let s = -2; s <= 2; s++) {
        const sx = rx + s * 4.5;
        const sy = ry - s * 2.2;
        ctx.beginPath();
        ctx.moveTo(sx, sy + 2);
        ctx.lineTo(sx + sway, sy - 4);
        ctx.stroke();
      }
    }

    // Small red-roofed timber granary barn on upper-left corner of plot
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.beginPath();
    ctx.ellipse(-11, -3, 9, 4, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#78502e';
    ctx.strokeStyle = '#1c120a';
    ctx.lineWidth = 1;
    ctx.fillRect(-18, -12, 12, 8);
    ctx.strokeRect(-18, -12, 12, 8);

    ctx.fillStyle = '#99342b';
    ctx.beginPath();
    ctx.moveTo(-19.5, -12);
    ctx.lineTo(-12, -18);
    ctx.lineTo(-4.5, -12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (tile.improvement === 'mine') {
    // Timber A-frame mine entrance + iron rail tracks + gold-filled ore cart
    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.beginPath();
    ctx.ellipse(0, 4, 20, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    // Dark excavated shaft mouth
    ctx.fillStyle = '#111318';
    ctx.strokeStyle = '#3f3b36';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(-8, -2, 8, Math.PI, 0);
    ctx.lineTo(0, 4);
    ctx.lineTo(-16, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Heavy timber support beams
    ctx.strokeStyle = '#7c532e';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-16, 4);
    ctx.lineTo(-13, -10);
    ctx.lineTo(-3, -10);
    ctx.lineTo(0, 4);
    ctx.stroke();

    // Rail tracks extending forward
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-9, 3);
    ctx.lineTo(13, 11);
    ctx.moveTo(-5, 1);
    ctx.lineTo(17, 9);
    ctx.stroke();

    // Iron ore cart loaded with shimmering gold ore
    ctx.fillStyle = '#475569';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1;
    ctx.fillRect(4, -2, 13, 8);
    ctx.strokeRect(4, -2, 13, 8);

    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(8, -3, 2.8, 0, Math.PI * 2);
    ctx.arc(13, -2.5, 2.5, 0, Math.PI * 2);
    ctx.arc(10.5, -4.5, 2.3, 0, Math.PI * 2);
    ctx.fill();
  } else if (tile.improvement === 'mana_shrine') {
    // Runic stone dais + hovering glowing cyan/violet arcane crystal
    const bob = Math.sin(timeMs * 0.003 + tile.seed) * 1.8;
    const glowAlpha = 0.25 + 0.14 * Math.sin(timeMs * 0.004 + tile.row);

    const aura = ctx.createRadialGradient(0, -6, 2, 0, -6, 20);
    aura.addColorStop(0, `rgba(56, 189, 248, ${glowAlpha + 0.2})`);
    aura.addColorStop(0.55, `rgba(168, 85, 247, ${glowAlpha})`);
    aura.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.ellipse(0, 0, 22, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    // Stone dais pedestal
    ctx.fillStyle = '#475569';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.ellipse(0, 3, 13, 6.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#64748b';
    ctx.beginPath();
    ctx.ellipse(0, 0.5, 9, 4.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Floating crystal obelisk
    ctx.fillStyle = '#38bdf8';
    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, -19 + bob);
    ctx.lineTo(5.5, -9 + bob);
    ctx.lineTo(0, -1 + bob);
    ctx.lineTo(-5.5, -9 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Crystal facet highlight
    ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.beginPath();
    ctx.moveTo(0, -18 + bob);
    ctx.lineTo(-4, -9 + bob);
    ctx.lineTo(0, -9 + bob);
    ctx.closePath();
    ctx.fill();
  }

  ctx.restore();
}

function drawAncientRuin(
  ctx: CanvasRenderingContext2D,
  tile: HexTile,
  x: number,
  y: number,
  timeMs: number
) {
  ctx.save();
  ctx.translate(x, y);

  const pulse = 0.55 + 0.35 * Math.sin(timeMs * 0.004 + tile.seed);
  const aura = ctx.createRadialGradient(0, -4, 3, 0, -4, 22);
  aura.addColorStop(0, `rgba(245, 200, 90, ${0.32 * pulse})`);
  aura.addColorStop(1, 'rgba(245, 200, 90, 0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.ellipse(0, 2, 22, 11, 0, 0, Math.PI * 2);
  ctx.fill();

  // Cracked moss-stone foundation plinth
  ctx.fillStyle = '#475569';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.ellipse(0, 4, 15, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Broken weathered pillars + arch lintel
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(-11, -13, 5, 16);
  ctx.strokeRect(-11, -13, 5, 16);
  ctx.fillRect(6, -11, 5, 14);
  ctx.strokeRect(6, -11, 5, 14);

  // Tilted stone lintel
  ctx.fillStyle = '#cbd5e1';
  ctx.beginPath();
  ctx.moveTo(-14, -13);
  ctx.lineTo(13, -10.5);
  ctx.lineTo(12, -15.5);
  ctx.lineTo(-13, -17.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Glowing golden rune crystal hovering inside the arch
  const bob = Math.sin(timeMs * 0.004 + tile.col) * 1.5;
  ctx.fillStyle = '#fde047';
  ctx.strokeStyle = '#fef9c3';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(0, -10 + bob);
  ctx.lineTo(3.5, -4 + bob);
  ctx.lineTo(0, 2 + bob);
  ctx.lineTo(-3.5, -4 + bob);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

function drawRogueEncampment(
  ctx: CanvasRenderingContext2D,
  tile: HexTile,
  x: number,
  y: number,
  timeMs: number
) {
  ctx.save();
  ctx.translate(x, y);

  // Scorched dirt clearing
  ctx.fillStyle = 'rgba(30, 16, 14, 0.72)';
  ctx.beginPath();
  ctx.ellipse(0, 3, 21, 10, 0, 0, Math.PI * 2);
  ctx.fill();

  // Sharpened dark-timber palisade stakes around back rim
  ctx.fillStyle = '#452719';
  ctx.strokeStyle = '#090b0f';
  ctx.lineWidth = 1;
  for (const sx of [-16, -10, -4, 4, 10, 16]) {
    const sy = -6 + Math.abs(sx) * 0.25;
    ctx.beginPath();
    ctx.moveTo(sx - 2, sy + 6);
    ctx.lineTo(sx, sy - 6);
    ctx.lineTo(sx + 2, sy + 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Crimson & black raider tent
  ctx.fillStyle = '#7f1d1d';
  ctx.strokeStyle = '#090b0f';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-13, 5);
  ctx.lineTo(-1, -14);
  ctx.lineTo(12, 5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#18181b';
  ctx.beginPath();
  ctx.moveTo(-3, 5);
  ctx.lineTo(-1, -5);
  ctx.lineTo(3, 5);
  ctx.closePath();
  ctx.fill();

  // Flickering campfire glow
  const flicker = 0.8 + 0.3 * Math.sin(timeMs * 0.012 + tile.seed);
  ctx.fillStyle = '#f97316';
  ctx.beginPath();
  ctx.arc(-9, 6, 3.2 * flicker, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fde047';
  ctx.beginPath();
  ctx.arc(-9, 6, 1.5 * flicker, 0, Math.PI * 2);
  ctx.fill();

  // Skull war-standard
  ctx.strokeStyle = '#78350f';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(12, 5);
  ctx.lineTo(12, -18);
  ctx.stroke();

  ctx.fillStyle = '#dc2626';
  ctx.beginPath();
  ctx.moveTo(12, -18);
  ctx.lineTo(22, -14);
  ctx.lineTo(12, -10);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

function drawProjectile(ctx: CanvasRenderingContext2D, proj: ProjectileAnim) {
  const t = Math.min(1, proj.progress);
  const x = proj.fromX + (proj.toX - proj.fromX) * t;
  const y = proj.fromY + (proj.toY - proj.fromY) * t - Math.sin(t * Math.PI) * 18;

  ctx.save();
  if (proj.visual === 'laser') {
    ctx.strokeStyle = proj.color;
    ctx.lineWidth = 4.5 * (1 - t * 0.5);
    ctx.shadowColor = proj.color;
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.moveTo(proj.fromX, proj.fromY);
    ctx.lineTo(proj.toX, proj.toY);
    ctx.stroke();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.6;
    ctx.stroke();
  } else if (proj.visual === 'fire' || proj.visual === 'arcane' || proj.visual === 'necrotic' || proj.visual === 'acid') {
    ctx.fillStyle = proj.color;
    ctx.shadowColor = proj.color;
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(x, y, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x, y, 2.4, 0, Math.PI * 2);
    ctx.fill();
  } else if (proj.visual === 'cannon') {
    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(x, y, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    const angle = Math.atan2(proj.toY - proj.fromY, proj.toX - proj.fromX);
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-9, 0);
    ctx.lineTo(9, 0);
    ctx.stroke();
  }
  ctx.restore();
}

function drawImpactFlash(ctx: CanvasRenderingContext2D, flash: ImpactFlash) {
  const t = Math.min(1, flash.elapsed / flash.duration);
  const alpha = 1 - t;
  ctx.save();
  ctx.translate(flash.x, flash.y);
  ctx.globalAlpha = Math.max(0, alpha);

  if (flash.visual === 'sword') {
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(0, 0, 18, -0.9 + t * 0.4, 0.9 + t * 0.4);
    ctx.stroke();
  } else {
    ctx.strokeStyle = flash.color;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, 0, 9 + t * 25, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = flash.color;
    ctx.globalAlpha = alpha * 0.35;
    ctx.fill();
  }
  ctx.restore();
}

function drawRoads(
  ctx: CanvasRenderingContext2D,
  grid: HexTile[][],
  sortedTiles: { tile: HexTile; x: number; y: number }[],
  visibility?: VisibilityState[][]
) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (const entry of sortedTiles) {
    const { tile, x, y } = entry;
    if (!tile.hasRoad || tile.terrain === 'water' || tile.terrain === 'mountain') continue;
    if (getTileVisibility(visibility, tile.col, tile.row) === 'unexplored') continue;

    let hasConnection = false;
    const segments: { tx: number; ty: number }[] = [];

    for (let e = 0; e < 6; e++) {
      const nb = getEdgeNeighborTile(grid, tile.col, tile.row, e);
      if (!nb) continue;
      if (getTileVisibility(visibility, nb.col, nb.row) === 'unexplored') continue;
      const nbConnects = Boolean(nb.hasRoad || nb.terrain === 'city' || nb.hasBridge);
      if (!nbConnects) continue;

      hasConnection = true;
      const nbPx = hexToPixel(nb.col, nb.row);
      // Extend half-way to adjacent roads (which draw the other half) and 75% into city/bridge approaches
      const reachFrac = nb.hasRoad ? 0.52 : 0.72;
      segments.push({
        tx: x + (nbPx.x - x) * reachFrac,
        ty: y + (nbPx.y - y) * reachFrac,
      });
    }

    if (!hasConnection) {
      // Single isolated tile road stone/earth pad
      ctx.fillStyle = 'rgba(64, 47, 29, 0.52)';
      ctx.beginPath();
      ctx.ellipse(x, y + 1, 8.5, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(176, 152, 114, 0.56)';
      ctx.beginPath();
      ctx.ellipse(x, y + 1, 5.2, 2.8, 0, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }

    // 1. Packed earthen verge
    ctx.strokeStyle = 'rgba(56, 40, 24, 0.54)';
    ctx.lineWidth = 6.2;
    ctx.beginPath();
    for (const seg of segments) {
      ctx.moveTo(x, y);
      ctx.lineTo(seg.tx, seg.ty);
    }
    ctx.stroke();

    // 2. Subtle sandy cobblestone surface
    ctx.strokeStyle = 'rgba(178, 154, 114, 0.6)';
    ctx.lineWidth = 3.0;
    ctx.beginPath();
    for (const seg of segments) {
      ctx.moveTo(x, y);
      ctx.lineTo(seg.tx, seg.ty);
    }
    ctx.stroke();

    // 3. Faint cobblestone grain dashes
    ctx.strokeStyle = 'rgba(222, 202, 162, 0.36)';
    ctx.lineWidth = 1.4;
    ctx.setLineDash([2.2, 4.2]);
    ctx.beginPath();
    for (const seg of segments) {
      ctx.moveTo(x, y);
      ctx.lineTo(seg.tx, seg.ty);
    }
    ctx.stroke();
    ctx.setLineDash([]);
  }

  ctx.restore();
}

function drawTradeRoutePaths(
  ctx: CanvasRenderingContext2D,
  tradeRoutes: TradeRoute[],
  playerFaction: FactionId,
  visibility: VisibilityState[][] | undefined,
  timeMs: number,
  cullBounds: CullBounds
) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (const route of tradeRoutes) {
    if (!route.path || route.path.length < 2) continue;
    const isPlayerRoute = route.owner === playerFaction;

    const visibleSegs: { x1: number; y1: number; x2: number; y2: number }[] = [];
    for (let i = 0; i < route.path.length - 1; i++) {
      const a = route.path[i];
      const b = route.path[i + 1];
      const va = getTileVisibility(visibility, a.col, a.row);
      const vb = getTileVisibility(visibility, b.col, b.row);
      if (!isPlayerRoute && va !== 'visible' && vb !== 'visible') {
        continue;
      }
      if (va === 'unexplored' && vb === 'unexplored') continue;
      const pa = hexToPixel(a.col, a.row);
      const pb = hexToPixel(b.col, b.row);
      if (!isPointInBounds(pa.x, pa.y, cullBounds) && !isPointInBounds(pb.x, pb.y, cullBounds)) {
        continue;
      }
      visibleSegs.push({ x1: pa.x, y1: pa.y + 3, x2: pb.x, y2: pb.y + 3 });
    }

    if (visibleSegs.length === 0) continue;

    // Dark outline halo for legibility on snow/water/forest
    ctx.strokeStyle = isPlayerRoute ? 'rgba(6, 9, 14, 0.56)' : 'rgba(6, 9, 14, 0.42)';
    ctx.lineWidth = isPlayerRoute ? 4.4 : 3.4;
    ctx.setLineDash([]);
    ctx.beginPath();
    for (const seg of visibleSegs) {
      ctx.moveTo(seg.x1, seg.y1);
      ctx.lineTo(seg.x2, seg.y2);
    }
    ctx.stroke();

    // Animated trade dash stream
    const mainColor = route.isNaval
      ? isPlayerRoute
        ? 'rgba(56, 189, 248, 0.88)'
        : 'rgba(56, 189, 248, 0.5)'
      : route.isDomestic
      ? isPlayerRoute
        ? 'rgba(245, 200, 90, 0.86)'
        : 'rgba(245, 200, 90, 0.48)'
      : isPlayerRoute
      ? 'rgba(251, 191, 36, 0.92)'
      : 'rgba(251, 191, 36, 0.5)';

    ctx.strokeStyle = mainColor;
    ctx.lineWidth = isPlayerRoute ? 2.2 : 1.7;
    ctx.setLineDash([7, 6]);
    ctx.lineDashOffset = -(timeMs * 0.016) * (route.direction || 1);
    ctx.beginPath();
    for (const seg of visibleSegs) {
      ctx.moveTo(seg.x1, seg.y1);
      ctx.lineTo(seg.x2, seg.y2);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    // Origin & Destination subtle beacon dots on player routes
    if (isPlayerRoute) {
      const startNode = route.path[0];
      const endNode = route.path[route.path.length - 1];
      for (const ep of [startNode, endNode]) {
        if (getTileVisibility(visibility, ep.col, ep.row) === 'unexplored') continue;
        const epPx = hexToPixel(ep.col, ep.row);
        if (!isPointInBounds(epPx.x, epPx.y, cullBounds)) continue;
        ctx.fillStyle = route.isNaval ? '#38bdf8' : '#facc15';
        ctx.strokeStyle = '#07090d';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(epPx.x, epPx.y + 3, 3.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
  }

  ctx.restore();
}

function drawWorldWonderLandmark(
  ctx: CanvasRenderingContext2D,
  wonderId: WonderId,
  x: number,
  y: number,
  timeMs: number,
  scale = 1.0
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  // Ground contact shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
  ctx.beginPath();
  ctx.ellipse(0, 9, 25, 10.5, 0, 0, Math.PI * 2);
  ctx.fill();

  const pulse = 0.72 + 0.28 * Math.sin(timeMs * 0.004);
  const floatBob = Math.sin(timeMs * 0.0038) * 1.6;

  if (wonderId === 'sunstone_monolith') {
    // Warm radiant atmospheric bloom behind the obelisk apex
    const sunAura = ctx.createRadialGradient(0, -40, 2, 0, -40, 24);
    sunAura.addColorStop(0, `rgba(254, 240, 138, ${0.42 * pulse})`);
    sunAura.addColorStop(0.55, `rgba(245, 158, 11, ${0.18 * pulse})`);
    sunAura.addColorStop(1, 'rgba(245, 158, 11, 0)');
    ctx.fillStyle = sunAura;
    ctx.beginPath();
    ctx.arc(0, -40, 24, 0, Math.PI * 2);
    ctx.fill();

    // 3-tier stepped limestone ziggurat plinth with stone bevels
    const drawPlinth = (w: number, h: number, topY: number, fillTop: string, fillFront: string) => {
      ctx.fillStyle = fillFront;
      ctx.strokeStyle = '#090b0f';
      ctx.lineWidth = 1.15;
      ctx.beginPath();
      ctx.roundRect(-w / 2, topY, w, h, 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = fillTop;
      ctx.fillRect(-w / 2 + 1, topY + 0.6, w - 2, 2.2);
    };
    drawPlinth(34, 6.5, 1.5, '#d97706', '#78350f');
    drawPlinth(26, 5.5, -3.5, '#f59e0b', '#92400e');
    drawPlinth(18, 4.5, -7.5, '#fbbf24', '#b45309');

    // Carved center stone stairway
    ctx.fillStyle = '#451a03';
    ctx.fillRect(-4, -3, 8, 10.5);
    ctx.fillStyle = '#fcd34d';
    for (let sy = -2; sy <= 6; sy += 2.2) {
      ctx.fillRect(-3.5, sy, 7, 1);
    }

    // Flanking twin flame braziers
    for (const bx of [-13.5, 13.5]) {
      ctx.fillStyle = '#57534e';
      ctx.strokeStyle = '#090b0f';
      ctx.lineWidth = 1;
      ctx.fillRect(bx - 2, -6, 4, 7.5);
      ctx.strokeRect(bx - 2, -6, 4, 7.5);
      ctx.fillStyle = '#fb923c';
      ctx.beginPath();
      ctx.arc(bx, -8, 2.3 * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(bx, -8.3, 1.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Dual-faceted 3D Obelisk shaft (lit left face + shaded right face)
    ctx.strokeStyle = '#090b0f';
    ctx.lineWidth = 1.2;
    const leftFacet = ctx.createLinearGradient(-7, -36, 0, -7);
    leftFacet.addColorStop(0, '#fef3c7');
    leftFacet.addColorStop(0.55, '#f59e0b');
    leftFacet.addColorStop(1, '#b45309');
    ctx.fillStyle = leftFacet;
    ctx.beginPath();
    ctx.moveTo(-7.2, -7.5);
    ctx.lineTo(-4.2, -35);
    ctx.lineTo(0, -35);
    ctx.lineTo(0, -7.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    const rightFacet = ctx.createLinearGradient(0, -36, 7, -7);
    rightFacet.addColorStop(0, '#d97706');
    rightFacet.addColorStop(1, '#451a03');
    ctx.fillStyle = rightFacet;
    ctx.beginPath();
    ctx.moveTo(0, -7.5);
    ctx.lineTo(0, -35);
    ctx.lineTo(4.2, -35);
    ctx.lineTo(7.2, -7.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Glowing runic sun-glyphs etched along the obelisk center spine
    ctx.fillStyle = `rgba(254, 249, 195, ${0.75 + 0.25 * pulse})`;
    for (let gy = -30; gy <= -12; gy += 5.5) {
      ctx.fillRect(-1, gy, 2, 2.5);
    }

    // Electrum Pyramidion capstone
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.moveTo(-4.4, -35);
    ctx.lineTo(0, -43.5);
    ctx.lineTo(4.4, -35);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Rotating segmented solar ring + hovering sunstone orb
    const rot = timeMs * 0.0014;
    ctx.strokeStyle = `rgba(253, 224, 71, ${0.78 * pulse})`;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, -47.5 + floatBob * 0.6, 7.8, rot, rot + Math.PI * 1.45);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -47.5 + floatBob * 0.6, 7.8, rot + Math.PI, rot + Math.PI * 2.45);
    ctx.stroke();

    ctx.fillStyle = '#fffbeb';
    ctx.beginPath();
    ctx.arc(0, -47.5 + floatBob * 0.6, 3.3, 0, Math.PI * 2);
    ctx.fill();
  } else if (wonderId === 'grand_colosseum') {
    // Travertine stone foundation skirt
    ctx.fillStyle = '#57422d';
    ctx.strokeStyle = '#090b0f';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.ellipse(0, 1.5, 25.5, 13.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Upper rim bowl & recessed seating tiers
    const bowlGrad = ctx.createLinearGradient(0, -23, 0, 3);
    bowlGrad.addColorStop(0, '#e7d5b8');
    bowlGrad.addColorStop(1, '#a68963');
    ctx.fillStyle = bowlGrad;
    ctx.beginPath();
    ctx.ellipse(0, -10.5, 23.5, 11.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Stepped inner spectator seating rings
    ctx.fillStyle = '#8b6e4b';
    ctx.beginPath();
    ctx.ellipse(0, -9.5, 18.5, 8.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(41, 28, 18, 0.55)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(0, -8.5, 15.5, 7, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Sunken sand arena floor with combat ring
    ctx.fillStyle = '#5c4028';
    ctx.beginPath();
    ctx.ellipse(0, -7.5, 12.5, 5.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.35)';
    ctx.beginPath();
    ctx.ellipse(0, -7.5, 6.2, 2.7, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Sweeping sculpted front facade wall (2 tiers of Romanesque arches)
    const wallGrad = ctx.createLinearGradient(-24, -10, 24, 6);
    wallGrad.addColorStop(0, '#f3e5cc');
    wallGrad.addColorStop(0.55, '#d6be96');
    wallGrad.addColorStop(1, '#947752');
    ctx.fillStyle = wallGrad;
    ctx.strokeStyle = '#090b0f';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(0, -10.5, 23.5, 11.5, 0, 0, Math.PI);
    ctx.lineTo(-24.5, 2);
    ctx.ellipse(0, 1.5, 24.5, 12.5, 0, Math.PI, 0, true);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Horizontal stone stringcourse & gilded cornice band
    ctx.strokeStyle = '#785a36';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.ellipse(0, -4.5, 24, 11.8, 0, 0.1, Math.PI - 0.1);
    ctx.stroke();

    // Two tiers of shadowed arches wrapping around the curved front facade
    for (let i = -3; i <= 3; i++) {
      const ang = Math.PI * 0.5 + i * 0.35;
      const ax = Math.cos(ang) * 20.8;
      const topY = -8.5 + Math.sin(ang) * 9.8;
      const botY = -2.2 + Math.sin(ang) * 10.2;
      const archW = Math.max(2.1, 3.6 - Math.abs(i) * 0.4);
      ctx.fillStyle = '#24160d';
      ctx.beginPath();
      ctx.roundRect(ax - archW / 2, topY, archW, 4.4, [2, 2, 0, 0]);
      ctx.fill();
      ctx.beginPath();
      ctx.roundRect(ax - archW / 2, botY, archW, 4.8, [2, 2, 0, 0]);
      ctx.fill();
    }

    // Flanking crimson imperial banners on gilded poles
    for (const bx of [-19, 19]) {
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(bx, -14);
      ctx.lineTo(bx, -26);
      ctx.stroke();
      ctx.fillStyle = '#dc2626';
      ctx.strokeStyle = '#090b0f';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(bx, -25.5);
      ctx.lineTo(bx + (bx < 0 ? -7 : 7), -23.5);
      ctx.lineTo(bx, -20.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  } else if (wonderId === 'golden_bazaar') {
    // Merchant sandstone terrace with front steps
    ctx.fillStyle = '#78350f';
    ctx.strokeStyle = '#090b0f';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(-22, -3, 44, 9.5, 2.5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#d97706';
    ctx.fillRect(-21, -2.5, 42, 2);
    ctx.fillStyle = '#451a03';
    ctx.fillRect(-5, 0, 10, 6.5);

    // Flanking turquoise & crimson silk merchant awnings
    const drawAwning = (x1: number, x2: number, stripeA: string, stripeB: string) => {
      ctx.fillStyle = stripeA;
      ctx.strokeStyle = '#090b0f';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(x1, -3);
      ctx.lineTo(x1 < 0 ? x1 + 3 : x1 - 3, -12.5);
      ctx.lineTo(x2, -12.5);
      ctx.lineTo(x2, -3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Vertical silk stripe accent
      const midX = (x1 + x2) * 0.5;
      ctx.fillStyle = stripeB;
      ctx.fillRect(midX - 2, -11.5, 4, 8);
      // Warm market lantern glow
      ctx.fillStyle = `rgba(253, 224, 71, ${0.85 * pulse})`;
      ctx.beginPath();
      ctx.arc(midX, -5.5, 1.8, 0, Math.PI * 2);
      ctx.fill();
    };
    drawAwning(-23, -11.5, '#0d9488', '#fef08a');
    drawAwning(23, 11.5, '#ea580c', '#fef3c7');

    // Flanking twin turquoise minaret spires
    for (const mx of [-13.5, 13.5]) {
      ctx.fillStyle = '#efe0c0';
      ctx.strokeStyle = '#090b0f';
      ctx.lineWidth = 1.1;
      ctx.fillRect(mx - 2.6, -24, 5.2, 21);
      ctx.strokeRect(mx - 2.6, -24, 5.2, 21);
      ctx.fillStyle = '#0f766e';
      ctx.fillRect(mx - 3.3, -25.5, 6.6, 2.2);
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.moveTo(mx - 2.6, -25.5);
      ctx.lineTo(mx, -32);
      ctx.lineTo(mx + 2.6, -25.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Central marble bazaar pavilion + recessed Moorish archway
    const hallGrad = ctx.createLinearGradient(-11, -17, 11, -1);
    hallGrad.addColorStop(0, '#fffbeb');
    hallGrad.addColorStop(1, '#e7d2a8');
    ctx.fillStyle = hallGrad;
    ctx.strokeStyle = '#090b0f';
    ctx.lineWidth = 1.2;
    ctx.fillRect(-11.5, -18, 23, 16.5);
    ctx.strokeRect(-11.5, -18, 23, 16.5);

    ctx.fillStyle = '#291709';
    ctx.beginPath();
    ctx.roundRect(-4.5, -12, 9, 10.5, [5, 5, 0, 0]);
    ctx.fill();
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 1.1;
    ctx.stroke();

    // Turquoise mosaic drum collar
    ctx.fillStyle = '#0f766e';
    ctx.strokeStyle = '#090b0f';
    ctx.fillRect(-12, -20.5, 24, 3);
    ctx.strokeRect(-12, -20.5, 24, 3);

    // Grand ribbed gilded onion dome
    const domeGrad = ctx.createRadialGradient(-3, -30, 2, 0, -28, 16);
    domeGrad.addColorStop(0, '#fef9c3');
    domeGrad.addColorStop(0.45, '#facc15');
    domeGrad.addColorStop(1, '#92400e');
    ctx.fillStyle = domeGrad;
    ctx.beginPath();
    ctx.moveTo(-12.5, -20.5);
    ctx.bezierCurveTo(-15, -30, -5, -35.5, 0, -39);
    ctx.bezierCurveTo(5, -35.5, 15, -30, 12.5, -20.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Ribbed dome highlight arcs
    ctx.strokeStyle = 'rgba(120, 53, 15, 0.45)';
    ctx.lineWidth = 0.9;
    for (const rx of [-5, 0, 5]) {
      ctx.beginPath();
      ctx.moveTo(rx, -20.5);
      ctx.quadraticCurveTo(rx * 0.6, -30, 0, -39);
      ctx.stroke();
    }

    // Crescent finial
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.moveTo(0, -39);
    ctx.lineTo(0, -45.5);
    ctx.stroke();
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(0, -46.5, 1.9, 0, Math.PI * 2);
    ctx.fill();
  } else if (wonderId === 'aether_spire') {
    // Arcane cyan radial aura
    const arcAura = ctx.createRadialGradient(0, -26, 4, 0, -26, 26);
    arcAura.addColorStop(0, `rgba(56, 189, 248, ${0.38 * pulse})`);
    arcAura.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = arcAura;
    ctx.beginPath();
    ctx.arc(0, -26, 26, 0, Math.PI * 2);
    ctx.fill();

    // Obsidian hexagonal pedestal with glowing arcane rune circle
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = '#020617';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.ellipse(0, 1, 18.5, 8.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = `rgba(56, 189, 248, ${0.72 * pulse})`;
    ctx.lineWidth = 1.15;
    ctx.beginPath();
    ctx.ellipse(0, 0.5, 14.5, 5.8, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Left sunlit crystal facet + right deep indigo crystal facet
    const leftCrystal = ctx.createLinearGradient(-9, -42, 0, 0);
    leftCrystal.addColorStop(0, '#e0f2fe');
    leftCrystal.addColorStop(0.45, '#38bdf8');
    leftCrystal.addColorStop(1, '#0369a1');
    ctx.fillStyle = leftCrystal;
    ctx.strokeStyle = '#090b0f';
    ctx.lineWidth = 1.15;
    ctx.beginPath();
    ctx.moveTo(-10, -1);
    ctx.lineTo(-5.5, -34);
    ctx.lineTo(0, -45);
    ctx.lineTo(0, -1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    const rightCrystal = ctx.createLinearGradient(0, -42, 9, 0);
    rightCrystal.addColorStop(0, '#0284c7');
    rightCrystal.addColorStop(1, '#1e1b4b');
    ctx.fillStyle = rightCrystal;
    ctx.beginPath();
    ctx.moveTo(0, -1);
    ctx.lineTo(0, -45);
    ctx.lineTo(5.5, -34);
    ctx.lineTo(10, -1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Twin side crystal buttress shards
    for (const sx of [-12, 12]) {
      ctx.fillStyle = sx < 0 ? '#7dd3fc' : '#1d4ed8';
      ctx.beginPath();
      ctx.moveTo(sx * 0.55, -1);
      ctx.lineTo(sx, -17);
      ctx.lineTo(sx * 1.18, -1);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Glowing arcane spire slit windows
    ctx.fillStyle = '#e0f2fe';
    for (let wy = -33; wy <= -11; wy += 6.5) {
      ctx.fillRect(-1.1, wy, 2.2, 3.6);
    }

    // Counter-rotating gilded & sapphire armillary astrolabe rings
    const rot = timeMs * 0.0018;
    ctx.strokeStyle = `rgba(56, 189, 248, ${0.9 * pulse})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(0, -25, 17.5, 6, rot * 0.42, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = `rgba(250, 204, 21, ${0.85 * pulse})`;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.ellipse(0, -25, 15, 5.2, -rot * 0.52, 0, Math.PI * 2);
    ctx.stroke();

    // Orbiting energy node on the astrolabe ring
    const orbX = Math.cos(rot * 1.4) * 16.5;
    const orbY = -25 + Math.sin(rot * 1.4) * 5.2;
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(orbX, orbY, 2.1, 0, Math.PI * 2);
    ctx.fill();

    // Levitating faceted diamond summit prism
    const gemY = -50 + floatBob;
    ctx.fillStyle = '#f0f9ff';
    ctx.strokeStyle = '#0284c7';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, gemY - 5);
    ctx.lineTo(3.8, gemY);
    ctx.lineTo(0, gemY + 5);
    ctx.lineTo(-3.8, gemY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    // Crown of Thalmorin: Imperial marble triumphal citadel + floating sovereign crown
    const royalAura = ctx.createRadialGradient(0, -34, 3, 0, -34, 24);
    royalAura.addColorStop(0, `rgba(250, 204, 21, ${0.35 * pulse})`);
    royalAura.addColorStop(0.6, `rgba(192, 132, 252, ${0.18 * pulse})`);
    royalAura.addColorStop(1, 'rgba(192, 132, 252, 0)');
    ctx.fillStyle = royalAura;
    ctx.beginPath();
    ctx.arc(0, -34, 24, 0, Math.PI * 2);
    ctx.fill();

    // Stepped marble fortress dais & crimson royal stair runner
    ctx.fillStyle = '#334155';
    ctx.strokeStyle = '#090b0f';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.roundRect(-22, -3, 44, 10, 2.5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(-21, -2.5, 42, 2);
    ctx.fillStyle = '#be123c';
    ctx.fillRect(-4, -2, 8, 9);

    // Twin royal white-marble flanking towers with sapphire spire roofs
    for (const tx of [-13.5, 13.5]) {
      const twGrad = ctx.createLinearGradient(tx - 5, -24, tx + 5, -2);
      twGrad.addColorStop(0, '#f8fafc');
      twGrad.addColorStop(1, '#94a3b8');
      ctx.fillStyle = twGrad;
      ctx.strokeStyle = '#090b0f';
      ctx.lineWidth = 1.15;
      ctx.fillRect(tx - 4.8, -24, 9.6, 22);
      ctx.strokeRect(tx - 4.8, -24, 9.6, 22);

      // Gold tower belt + sapphire pointed roof
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(tx - 5.4, -25.5, 10.8, 2.2);
      ctx.fillStyle = '#1e3a8a';
      ctx.beginPath();
      ctx.moveTo(tx - 5.2, -25.5);
      ctx.lineTo(tx, -34.5);
      ctx.lineTo(tx + 5.2, -25.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Central gilded sanctuary cathedral hall + royal violet portal
    const sanctGrad = ctx.createLinearGradient(-8, -22, 8, -2);
    sanctGrad.addColorStop(0, '#fde047');
    sanctGrad.addColorStop(0.55, '#d97706');
    sanctGrad.addColorStop(1, '#78350f');
    ctx.fillStyle = sanctGrad;
    ctx.strokeStyle = '#090b0f';
    ctx.lineWidth = 1.15;
    ctx.fillRect(-8.8, -22, 17.6, 20);
    ctx.strokeRect(-8.8, -22, 17.6, 20);

    // Rose window & arched royal gate
    ctx.fillStyle = '#c084fc';
    ctx.strokeStyle = '#090b0f';
    ctx.lineWidth = 1.15;
    ctx.beginPath();
    ctx.arc(0, -17.2, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#2e1065';
    ctx.beginPath();
    ctx.roundRect(-4.2, -13, 8.4, 11, [4.2, 4.2, 0, 0]);
    ctx.fill();

    // Floating Bejeweled Sovereign Crown above the citadel
    const crownY = -39 + floatBob;
    ctx.fillStyle = '#fef08a';
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 1.15;
    ctx.beginPath();
    ctx.moveTo(-10.5, crownY + 5.5);
    ctx.lineTo(-12.5, crownY - 5);
    ctx.lineTo(-5.5, crownY - 0.5);
    ctx.lineTo(0, crownY - 8.5);
    ctx.lineTo(5.5, crownY - 0.5);
    ctx.lineTo(12.5, crownY - 5);
    ctx.lineTo(10.5, crownY + 5.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Crown jewels (amethyst + sapphire + ruby)
    ctx.fillStyle = '#a855f7';
    ctx.beginPath();
    ctx.arc(0, crownY + 1.2, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(-5.5, crownY + 1.8, 1.4, 0, Math.PI * 2);
    ctx.arc(5.5, crownY + 1.8, 1.4, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawAbyssalRiftPortal(
  ctx: CanvasRenderingContext2D,
  portal: AbyssalRiftPortal,
  x: number,
  y: number,
  timeMs: number
) {
  ctx.save();
  ctx.translate(x, y);

  const pulse = 0.72 + 0.28 * Math.sin(timeMs * 0.006 + portal.col);
  const spin = timeMs * 0.003;

  // Scorched abyssal crater & magma-violet fissures
  const craterGrad = ctx.createRadialGradient(0, 3, 2, 0, 3, 28);
  craterGrad.addColorStop(0, 'rgba(192, 38, 211, 0.58)');
  craterGrad.addColorStop(0.55, 'rgba(30, 8, 44, 0.88)');
  craterGrad.addColorStop(1, 'rgba(10, 5, 16, 0)');
  ctx.fillStyle = craterGrad;
  ctx.beginPath();
  ctx.ellipse(0, 3, 27, 13, 0, 0, Math.PI * 2);
  ctx.fill();

  // Jagged obsidian monolith fangs flanking the tear
  ctx.fillStyle = '#1e102f';
  ctx.strokeStyle = '#9333ea';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(-19, 3);
  ctx.lineTo(-14, -14);
  ctx.lineTo(-8, 1);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(19, 3);
  ctx.lineTo(14, -14);
  ctx.lineTo(8, 1);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Swirling dimensional Rift vortex
  const vortexGrad = ctx.createRadialGradient(0, -14, 2, 0, -14, 17);
  vortexGrad.addColorStop(0, '#fdf4ff');
  vortexGrad.addColorStop(0.32, '#e879f9');
  vortexGrad.addColorStop(0.68, '#7e22ce');
  vortexGrad.addColorStop(1, '#1e0538');
  ctx.fillStyle = vortexGrad;
  ctx.strokeStyle = `rgba(244, 114, 182, ${0.85 * pulse})`;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(0, -14, 11.5 * (0.94 + 0.08 * pulse), 18.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Orbiting rune shards
  ctx.fillStyle = '#f0abfc';
  for (let i = 0; i < 3; i++) {
    const a = spin + (i * Math.PI * 2) / 3;
    const sx = Math.cos(a) * 15;
    const sy = -14 + Math.sin(a) * 6;
    ctx.beginPath();
    ctx.arc(sx, sy, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Rift Portal HP Bar
  const bw = 38;
  const bh = 4.6;
  const bx = -bw / 2;
  const by = -38;
  const ratio = Math.max(0, Math.min(1, portal.hp / portal.maxHp));
  ctx.fillStyle = '#07040c';
  ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
  ctx.fillStyle = '#2e104d';
  ctx.fillRect(bx, by, bw, bh);
  ctx.fillStyle = '#e879f9';
  ctx.fillRect(bx, by, bw * ratio, bh);

  ctx.restore();
}

function drawResourceDeposit(
  ctx: CanvasRenderingContext2D,
  tile: HexTile,
  resourceId: ResourceId,
  x: number,
  y: number,
  timeMs: number
) {
  const def = RESOURCE_DEFS[resourceId];
  const pulse = 0.72 + 0.28 * Math.sin(timeMs * 0.0038 + tile.seed * 0.17);
  ctx.save();

  // Subtle ambient deposit details on terrain when unimproved
  if (!tile.improvement) {
    ctx.save();
    ctx.translate(x - 10, y + 4);
    if (resourceId === 'iron') {
      ctx.fillStyle = '#475569';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-6, 3);
      ctx.lineTo(-2, -4);
      ctx.lineTo(5, -2);
      ctx.lineTo(7, 3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(-1, -2, 2.5, 2);
    } else if (resourceId === 'mithril') {
      ctx.fillStyle = `rgba(56, 189, 248, ${0.26 * pulse})`;
      ctx.beginPath();
      ctx.ellipse(0, 1, 9, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#7dd3fc';
      ctx.strokeStyle = '#0c4a6e';
      ctx.lineWidth = 0.9;
      for (const [cx, h] of [[-4, 7], [0, 10], [4, 6]] as const) {
        ctx.beginPath();
        ctx.moveTo(cx - 2, 2);
        ctx.lineTo(cx, 2 - h);
        ctx.lineTo(cx + 2, 2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    } else if (resourceId === 'warhorses') {
      // Twin small grazing silhouette steeds
      for (const [hx, hy] of [[-4, 1], [4, -1]] as const) {
        ctx.fillStyle = '#78350f';
        ctx.strokeStyle = '#1c1008';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.ellipse(hx, hy, 4.2, 2.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(hx + 2.5, hy - 1);
        ctx.lineTo(hx + 4.5, hy - 4.2);
        ctx.lineTo(hx + 6, hy - 3);
        ctx.lineTo(hx + 4, hy);
        ctx.closePath();
        ctx.fill();
      }
    } else if (resourceId === 'elven_wine') {
      ctx.strokeStyle = '#4d2c19';
      ctx.lineWidth = 1.3;
      for (const vx of [-4, 3]) {
        ctx.beginPath();
        ctx.moveTo(vx, 3);
        ctx.lineTo(vx, -5);
        ctx.stroke();
        ctx.fillStyle = '#15803d';
        ctx.beginPath();
        ctx.arc(vx, -5, 3.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#e11d48';
        ctx.beginPath();
        ctx.arc(vx - 1, -4, 1.1, 0, Math.PI * 2);
        ctx.arc(vx + 1.2, -3.5, 1.1, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (resourceId === 'gemstones') {
      ctx.fillStyle = '#10b981';
      ctx.strokeStyle = '#064e3b';
      ctx.lineWidth = 0.9;
      for (const [gx, gy, s] of [[-4, 2, 3.2], [1, 0, 4.2], [5, 2, 2.8]] as const) {
        ctx.beginPath();
        ctx.moveTo(gx, gy - s);
        ctx.lineTo(gx + s * 0.7, gy);
        ctx.lineTo(gx, gy + s * 0.6);
        ctx.lineTo(gx - s * 0.7, gy);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    } else if (resourceId === 'silk') {
      ctx.fillStyle = `rgba(192, 132, 252, ${0.24 * pulse})`;
      ctx.beginPath();
      ctx.ellipse(0, 0, 9, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#c084fc';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-6, -3);
      ctx.quadraticCurveTo(0, -7, 6, -3);
      ctx.moveTo(-5, 1);
      ctx.quadraticCurveTo(0, -3, 5, 1);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Crisp Resource Medallion at lower-right of hex (always legible even beneath units)
  const bx = x + 17;
  const by = y + 9;
  const isStrategic = def.category === 'strategic';

  ctx.fillStyle = 'rgba(7, 10, 15, 0.92)';
  ctx.strokeStyle = isStrategic ? '#94a3b8' : '#d4af37';
  ctx.lineWidth = 1.35;
  ctx.beginPath();
  ctx.arc(bx, by, 7.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = hexToRgba(def.color, 0.24);
  ctx.beginPath();
  ctx.arc(bx, by, 5.6, 0, Math.PI * 2);
  ctx.fill();

  // Vector icon inside medallion
  ctx.translate(bx, by);
  if (resourceId === 'iron') {
    // Anvil / Iron ingot silhouette
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(-3.6, -2.5, 7.2, 2.2);
    ctx.fillRect(-1.8, -0.3, 3.6, 2);
    ctx.fillRect(-3.2, 1.5, 6.4, 1.5);
  } else if (resourceId === 'mithril') {
    // 4-point azure star crystal
    ctx.fillStyle = '#bae6fd';
    ctx.beginPath();
    ctx.moveTo(0, -4.5);
    ctx.lineTo(1.5, -1.5);
    ctx.lineTo(4.5, 0);
    ctx.lineTo(1.5, 1.5);
    ctx.lineTo(0, 4.5);
    ctx.lineTo(-1.5, 1.5);
    ctx.lineTo(-4.5, 0);
    ctx.lineTo(-1.5, -1.5);
    ctx.closePath();
    ctx.fill();
  } else if (resourceId === 'warhorses') {
    // Golden steed head silhouette
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.moveTo(-2.8, 3.4);
    ctx.lineTo(-2.2, -1.5);
    ctx.lineTo(-0.2, -4);
    ctx.lineTo(3.4, -1.6);
    ctx.lineTo(2.4, 0.4);
    ctx.lineTo(0.4, 0.2);
    ctx.lineTo(1.4, 3.4);
    ctx.closePath();
    ctx.fill();
  } else if (resourceId === 'elven_wine') {
    // Crimson goblet
    ctx.fillStyle = '#fb7185';
    ctx.beginPath();
    ctx.moveTo(-3.2, -3.5);
    ctx.lineTo(3.2, -3.5);
    ctx.lineTo(2.2, 0.2);
    ctx.lineTo(-2.2, 0.2);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(-0.8, 0.2, 1.6, 2.4);
    ctx.fillRect(-2.4, 2.4, 4.8, 1.2);
  } else if (resourceId === 'gemstones') {
    // Faceted emerald gem
    ctx.fillStyle = '#34d399';
    ctx.beginPath();
    ctx.moveTo(-2.2, -3.4);
    ctx.lineTo(2.2, -3.4);
    ctx.lineTo(4.0, -0.6);
    ctx.lineTo(0, 3.8);
    ctx.lineTo(-4.0, -0.6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#a7f3d0';
    ctx.beginPath();
    ctx.moveTo(-1.4, -2.8);
    ctx.lineTo(0.8, -2.8);
    ctx.lineTo(0, -0.6);
    ctx.lineTo(-2.4, -0.6);
    ctx.closePath();
    ctx.fill();
  } else if (resourceId === 'silk') {
    // Violet silk spool / ribbon
    ctx.fillStyle = '#d8b4fe';
    ctx.fillRect(-3.2, -3.4, 6.4, 1.3);
    ctx.fillRect(-3.2, 2.1, 6.4, 1.3);
    ctx.fillStyle = '#a855f7';
    ctx.fillRect(-2.2, -2.1, 4.4, 4.2);
  }

  ctx.restore();
}


