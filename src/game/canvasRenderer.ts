import { ERA_ROMAN, FACTIONS } from './factions';
import {
  GRID_COLS,
  GRID_ROWS,
  HEX_HEIGHT,
  HEX_RADIUS,
  HEX_WIDTH,
  hexKey,
  hexToPixel,
  TILT_Y,
} from './hexMath';
import { getCitySprite, getSpriteDimensions, getTileTexture, getWaterTexture, isSpriteReady } from './spriteLoader';
import {
  CityData,
  FactionId,
  FactionState,
  FloatingText,
  HexCoord,
  HexTile,
  ImpactFlash,
  MoveAnim,
  ProjectileAnim,
  UnitInstance,
  VisibilityState,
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
  attackableUnitKeys: Set<string>;
  attackableCityKeys: Set<string>;
  bridgeTargetKeys?: Set<string>;
  spawnTargetKeys?: Set<string>;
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

export function renderGameCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  data: RenderContextData
) {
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

  ctx.save();
  ctx.translate(
    width / 2 + data.camera.panX + data.camera.shakeX,
    height / 2 + data.camera.panY + data.camera.shakeY
  );
  ctx.scale(data.camera.zoom, data.camera.zoom);

  const lastHex = hexToPixel(GRID_COLS - 1, GRID_ROWS - 1);
  const boardX = -HEX_RADIUS * 1.15;
  const boardY = -HEX_RADIUS * TILT_Y * 1.25;
  const boardW = lastHex.x + HEX_RADIUS * 2.3;
  const boardH = lastHex.y + HEX_RADIUS * TILT_Y * 2.5;

  // Ambient War Table Drop Shadow underneath the 3D Hex Island (no clip so peaks & trees never clip)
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

  // PASS 1: Top-to-Bottom Depth-Sorted Isometric Hex Tiles (anchored by bottom hex base)
  const sortedTiles: { tile: HexTile; x: number; y: number }[] = [];
  for (let row = 0; row < GRID_ROWS; row++) {
    for (let col = 0; col < GRID_COLS; col++) {
      const tile = data.grid[row][col];
      const { x, y } = hexToPixel(col, row);
      sortedTiles.push({ tile, x, y });
    }
  }
  sortedTiles.sort((a, b) => a.y - b.y || a.x - b.x);

  for (const entry of sortedTiles) {
    const vis = getTileVisibility(data.visibility, entry.tile.col, entry.tile.row);
    if (vis === 'unexplored') {
      drawUnexploredBaseTile(ctx, data.grid, entry.tile, entry.x, entry.y);
    } else {
      drawIsometricHexTile(ctx, data.grid, entry.tile, entry.x, entry.y, data.timeMs);
    }
  }

  // PASS 2: Bridges spanning across connected water channels with submerged wooden pilings
  drawWaterBridges(ctx, data.grid, data.timeMs, data.visibility);

  // PASS 3: Faint Translucent Hex Grid aligned flush with tile bases (very faint between connected water hexes)
  ctx.save();
  ctx.lineWidth = 0.85;
  for (const entry of sortedTiles) {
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
          // Draw shared water-to-water grid edge once, very faintly so rivers look continuous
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
  drawCulturalTerritoryBorders(ctx, data.grid, sortedTiles, data.visibility);

  // PASS 4: Interactive Glow Overlays (Move, Attack, Hover, Selected)
  const pulse = 0.55 + 0.35 * Math.sin(data.timeMs * 0.006);

  data.reachableHexes.forEach((_cost, key) => {
    const [cStr, rStr] = key.split(',');
    const { x, y } = hexToPixel(Number(cStr), Number(rStr));
    ctx.save();
    traceTiltedHexPath(ctx, x, y, HEX_RADIUS - 1.5);
    ctx.fillStyle = `rgba(56, 189, 248, ${0.14 + pulse * 0.08})`;
    ctx.fill();
    ctx.strokeStyle = `rgba(226, 190, 115, ${0.72 + pulse * 0.25})`;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  });

  const drawTargetOverlay = (key: string) => {
    const [cStr, rStr] = key.split(',');
    const { x, y } = hexToPixel(Number(cStr), Number(rStr));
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

  if (data.bridgeTargetKeys && data.bridgeTargetKeys.size > 0) {
    data.bridgeTargetKeys.forEach((key) => {
      const [cStr, rStr] = key.split(',');
      const { x, y } = hexToPixel(Number(cStr), Number(rStr));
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
    ctx.save();
    traceTiltedHexPath(ctx, x, y, HEX_RADIUS - 1);
    ctx.strokeStyle = 'rgba(242, 210, 138, 0.65)';
    ctx.lineWidth = 1.9;
    ctx.stroke();
    ctx.restore();
  }

  if (data.selectedHex) {
    const { x, y } = hexToPixel(data.selectedHex.col, data.selectedHex.row);
    ctx.save();
    traceTiltedHexPath(ctx, x, y, HEX_RADIUS - 1);
    ctx.strokeStyle = '#f5d78e';
    ctx.lineWidth = 2.8;
    ctx.stroke();
    ctx.restore();
  }

  // PASS 5: Subtle Ambient Mountain Shadows onto neighboring explored/visible tiles
  for (const entry of sortedTiles) {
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
    const ownerEra = city.owner && data.factions[city.owner] ? data.factions[city.owner].era : 1;
    const garrisonUnit = garrisonByPos.get(cKey) ?? null;
    props.push({
      sortY: y,
      draw: () => drawCityCastle(ctx, city, x, y, ownerEra, data.timeMs, garrisonUnit),
    });
  }

  // Only draw procedural forest/mountain overhangs if their tile PNG is not loaded yet, plus Tile Improvements, Ruins & Rogue Camps
  for (const entry of sortedTiles) {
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
  }

  // Absolute Hex Snapping for every Unit (hide enemy/rogue units outside active sight)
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

  // PASS 6b: 3-State Fog of War & Soft-Edged Atmospheric Unexplored Mist
  if (data.visibility) {
    drawFogOfWarOverlay(ctx, data.grid, sortedTiles, data.visibility, data.timeMs);
  }

  // PASS 7: Combat Projectiles, Impact Flashes & Floating Numbers
  for (const proj of data.projectiles) {
    drawProjectile(ctx, proj);
  }
  for (const flash of data.impactFlashes) {
    drawImpactFlash(ctx, flash);
  }
  for (const ft of data.floatingTexts) {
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
    const drawW = HEX_WIDTH * 1.022;
    const drawH = drawW * (tex.naturalHeight / Math.max(1, tex.naturalWidth));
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
  if (waterTex && waterTex.naturalWidth > 0) {
    const pattern = ctx.createPattern(waterTex, 'repeat');
    if (pattern) {
      // Scale ~2048px pixel-art tile to ~152 world px so pixel density matches the map tiles cleanly
      const worldTileSize = 152;
      const texScale = worldTileSize / Math.max(1, waterTex.naturalWidth);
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
  timeMs: number,
  visibility?: VisibilityState[][]
) {
  for (let row = 0; row < GRID_ROWS; row++) {
    for (let col = 0; col < GRID_COLS; col++) {
      if (getTileVisibility(visibility, col, row) === 'unexplored') continue;
      const wt = grid[row][col];
      if (wt.terrain !== 'water' || !wt.hasBridge) continue;

      const { x, y } = hexToPixel(wt.col, wt.row);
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

    // Subtle territory wash on claimed land hexes
    traceTiltedHexPath(ctx, entry.x, entry.y, HEX_RADIUS - 1);
    ctx.fillStyle = fDef.colorSoft;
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
      ctx.fillStyle = '#07090e';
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
  ctx.fillStyle = '#080b10';
  ctx.fill();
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

  // 1. Explored (Fog of War): Translucent dim shadow with soft gradient fades along visible edges
  for (const entry of sortedTiles) {
    const { tile, x, y } = entry;
    const vis = getTileVisibility(visibility, tile.col, tile.row);
    if (vis !== 'explored') continue;

    traceTiltedHexPath(ctx, x, y, HEX_RADIUS + 0.45);
    ctx.fillStyle = 'rgba(6, 9, 15, 0.54)';
    ctx.fill();

    // Soft transition glow along borders shared with active Visible tiles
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

      // Soft outward feathered veil spilling gently onto the visible edge
      const softGrad = ctx.createLinearGradient(mx - nx * 9, my - ny * 9, mx + nx * 8, my + ny * 8);
      softGrad.addColorStop(0, 'rgba(6, 9, 15, 0)');
      softGrad.addColorStop(0.55, 'rgba(6, 9, 15, 0.24)');
      softGrad.addColorStop(1, 'rgba(6, 9, 15, 0)');
      ctx.strokeStyle = softGrad;
      ctx.lineWidth = 14;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
  }

  // 2. Unexplored Shroud: Opaque dark mist + soft feathered clouds spilling over explored/visible frontier edges
  for (const entry of sortedTiles) {
    const { tile, x, y } = entry;
    const vis = getTileVisibility(visibility, tile.col, tile.row);
    if (vis !== 'unexplored') continue;

    const verts = getTiltedHexVertices(x, y, HEX_RADIUS + 0.8);
    ctx.beginPath();
    verts.forEach((v, idx) => {
      if (idx === 0) ctx.moveTo(v.x, v.y);
      else ctx.lineTo(v.x, v.y);
    });
    ctx.closePath();

    const driftX = Math.sin(timeMs * 0.00055 + tile.seed * 0.13) * 5;
    const driftY = Math.cos(timeMs * 0.00045 + tile.seed * 0.09) * 3;
    const mistGrad = ctx.createRadialGradient(
      x + driftX,
      y + driftY,
      4,
      x,
      y,
      HEX_RADIUS * 1.08
    );
    mistGrad.addColorStop(0, 'rgba(13, 18, 28, 0.96)');
    mistGrad.addColorStop(0.7, 'rgba(8, 11, 16, 0.98)');
    mistGrad.addColorStop(1, 'rgba(6, 8, 12, 0.99)');
    ctx.fillStyle = mistGrad;
    ctx.fill();

    // Soft misty cloud plumes ONLY along edges bordering Explored or Visible terrain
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

      // Soft feathered mist edge gradient fading smoothly into revealed map
      const edgeGrad = ctx.createLinearGradient(mx - nx * 4, my - ny * 4, mx + nx * 16, my + ny * 16);
      edgeGrad.addColorStop(0, 'rgba(8, 11, 16, 0.92)');
      edgeGrad.addColorStop(0.45, 'rgba(11, 16, 25, 0.56)');
      edgeGrad.addColorStop(1, 'rgba(11, 16, 25, 0)');

      ctx.strokeStyle = edgeGrad;
      ctx.lineWidth = 22;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();

      // Atmospheric mist wisp ellipses along the frontier
      for (let w = 0; w < 2; w++) {
        const t = w === 0 ? 0.32 : 0.68;
        const wx = a.x + (b.x - a.x) * t + Math.sin(timeMs * 0.0009 + tile.seed + w * 2) * 2.5;
        const wy = a.y + (b.y - a.y) * t + Math.cos(timeMs * 0.0007 + tile.col + w) * 1.5;
        const wisp = ctx.createRadialGradient(wx, wy, 2, wx, wy, 17);
        wisp.addColorStop(0, 'rgba(16, 22, 33, 0.52)');
        wisp.addColorStop(1, 'rgba(16, 22, 33, 0)');
        ctx.fillStyle = wisp;
        ctx.beginPath();
        ctx.ellipse(wx, wy, 17, 11, 0, 0, Math.PI * 2);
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
