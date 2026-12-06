import { ERA_ROMAN, FACTIONS } from './factions';
import {
  getNeighbors,
  GRID_COLS,
  GRID_ROWS,
  HEX_RADIUS,
  HEX_WIDTH,
  hexKey,
  hexToPixel,
  TILT_Y,
} from './hexMath';
import { getCitySprite, getTileTexture } from './spriteLoader';
import {
  CityData,
  FactionState,
  FloatingText,
  HexCoord,
  HexTile,
  ImpactFlash,
  MoveAnim,
  ProjectileAnim,
  UnitInstance,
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
  selectedHex: HexCoord | null;
  hoveredHex: HexCoord | null;
  reachableHexes: Map<string, number>;
  attackableUnitKeys: Set<string>;
  attackableCityKeys: Set<string>;
  moveAnims: Map<string, MoveAnim>;
  aiHiddenUnitIds?: Set<string>;
  aiDisplayPos?: Map<string, HexCoord>;
  projectiles: ProjectileAnim[];
  impactFlashes: ImpactFlash[];
  floatingTexts: FloatingText[];
  camera: CameraState;
  timeMs: number;
}

let cachedNoisePattern: CanvasPattern | null = null;
function getGrainPattern(ctx: CanvasRenderingContext2D): CanvasPattern | null {
  if (cachedNoisePattern) return cachedNoisePattern;
  if (typeof document === 'undefined') return null;
  const off = document.createElement('canvas');
  off.width = 64;
  off.height = 64;
  const octx = off.getContext('2d');
  if (!octx) return null;
  let s = 4242;
  for (let y = 0; y < 64; y += 2) {
    for (let x = 0; x < 64; x += 2) {
      s = (s * 1664525 + 1013904223) >>> 0;
      const v = (s & 255) > 128 ? 255 : 0;
      octx.fillStyle = `rgba(${v},${v},${v},0.036)`;
      octx.fillRect(x, y, 2, 2);
    }
  }
  cachedNoisePattern = ctx.createPattern(off, 'repeat');
  return cachedNoisePattern;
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

  // War Table Slab Shadow & Weathered Bronze/Iron Frame
  ctx.save();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
  ctx.beginPath();
  ctx.roundRect(boardX - 10, boardY - 6, boardW + 24, boardH + 26, 16);
  ctx.fill();

  const slabGrad = ctx.createLinearGradient(boardX, boardY, boardX, boardY + boardH);
  slabGrad.addColorStop(0, '#323a25');
  slabGrad.addColorStop(0.5, '#272f1d');
  slabGrad.addColorStop(1, '#1d2416');
  ctx.fillStyle = slabGrad;
  ctx.strokeStyle = '#6f5932';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(boardX, boardY, boardW, boardH, 12);
  ctx.fill();
  ctx.stroke();

  ctx.clip();

  const grain = getGrainPattern(ctx);
  if (grain) {
    ctx.fillStyle = grain;
    ctx.fillRect(boardX, boardY, boardW, boardH);
  }

  // PASS 1: Texture-Tiled / Seamless Blended Terrain Ground Patches
  for (let row = 0; row < GRID_ROWS; row++) {
    for (let col = 0; col < GRID_COLS; col++) {
      const tile = data.grid[row][col];
      const { x, y } = hexToPixel(col, row);
      drawTileGround(ctx, tile, x, y, data.timeMs);
    }
  }

  // PASS 2: Winding Organic Steel-Blue Rivers & Stone Bridges
  drawOrganicRivers(ctx, data.grid, data.timeMs);

  // PASS 3: Faint Translucent Hex Grid (rgba(255, 255, 255, 0.08))
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 0.85;
  for (let row = 0; row < GRID_ROWS; row++) {
    for (let col = 0; col < GRID_COLS; col++) {
      const { x, y } = hexToPixel(col, row);
      traceTiltedHexPath(ctx, x, y, HEX_RADIUS);
      ctx.stroke();
    }
  }
  ctx.restore();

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

  // PASS 5: Mountain Cast Shadows extending onto neighboring east/southeast tiles
  for (let row = 0; row < GRID_ROWS; row++) {
    for (let col = 0; col < GRID_COLS; col++) {
      if (data.grid[row][col].terrain === 'mountain') {
        const { x, y } = hexToPixel(col, row);
        ctx.save();
        const shGrad = ctx.createRadialGradient(x + 24, y + 6, 4, x + 26, y + 6, 44);
        shGrad.addColorStop(0, 'rgba(6, 8, 12, 0.56)');
        shGrad.addColorStop(1, 'rgba(6, 8, 12, 0)');
        ctx.fillStyle = shGrad;
        ctx.beginPath();
        ctx.ellipse(x + 25, y + 7, 42, 21, 0.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  ctx.restore(); // End board slab clip so overhanging trees, mountain peaks, castles, and units overlap naturally

  // PASS 6: 2.5D Depth-Sorted Overhanging Terrain Features, Castles, and Standing Units
  type DrawProp = { sortY: number; draw: () => void };
  const props: DrawProp[] = [];

  const cityByPos = new Map<string, CityData>();
  for (const city of data.cities) {
    cityByPos.set(hexKey(city.col, city.row), city);
    const { x, y } = hexToPixel(city.col, city.row);
    const ownerEra = city.owner && data.factions[city.owner] ? data.factions[city.owner].era : 1;
    props.push({
      sortY: y,
      draw: () => drawCityCastle(ctx, city, x, y, ownerEra, data.timeMs),
    });
  }

  for (let row = 0; row < GRID_ROWS; row++) {
    for (let col = 0; col < GRID_COLS; col++) {
      const tile = data.grid[row][col];
      if (tile.terrain === 'forest') {
        const { x, y } = hexToPixel(col, row);
        props.push({
          sortY: y - 4,
          draw: () => drawForestOverhang(ctx, tile, x, y),
        });
      } else if (tile.terrain === 'mountain') {
        const { x, y } = hexToPixel(col, row);
        props.push({
          sortY: y - 2,
          draw: () => drawMountainOverhang(ctx, tile, x, y),
        });
      }
    }
  }

  // Absolute Hex Snapping for every Unit
  for (const u of data.units) {
    if (u.hp <= 0 || data.aiHiddenUnitIds?.has(u.id)) continue;
    const disp = data.aiDisplayPos?.get(u.id) ?? { col: u.col, row: u.row };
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
    const fEra = data.factions[u.factionId]?.era ?? 1;
    const inCity = !isAnimatingMove && cityByPos.has(hexKey(disp.col, disp.row));

    props.push({
      sortY: drawY + (inCity ? 8 : 3),
      draw: () =>
        drawUnitToken(
          ctx,
          drawX,
          drawY + (inCity ? 4 : -4),
          u,
          fEra,
          isSelected,
          data.timeMs,
          inCity ? 0.9 : 1.12,
          inCity
        ),
    });
  }

  props.sort((a, b) => a.sortY - b.sortY);
  for (const p of props) {
    p.draw();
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

function drawTileGround(
  ctx: CanvasRenderingContext2D,
  tile: HexTile,
  x: number,
  y: number,
  timeMs: number
) {
  const tex = getTileTexture(tile.terrain);
  if (tex) {
    // Draw seamless external tile texture clipped to tilted hex with slight overlap
    ctx.save();
    traceTiltedHexPath(ctx, x, y, HEX_RADIUS + 1.5);
    ctx.clip();
    const w = HEX_WIDTH * 1.06;
    const h = HEX_RADIUS * 2 * TILT_Y * 1.06;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(tex, x - w / 2, y - h / 2, w, h);
    ctx.restore();
    return;
  }

  // Multi-layered Procedural Canvas Fallbacks
  ctx.save();
  if (tile.terrain === 'plains') {
    const g = ctx.createRadialGradient(x, y, 4, x, y, HEX_RADIUS * 1.15);
    g.addColorStop(0, 'rgba(72, 86, 48, 0.45)');
    g.addColorStop(0.65, 'rgba(54, 66, 36, 0.22)');
    g.addColorStop(1, 'rgba(54, 66, 36, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(x, y, HEX_RADIUS * 1.15, HEX_RADIUS * 1.15 * TILT_Y, 0, 0, Math.PI * 2);
    ctx.fill();

    if (tile.seed % 3 === 0) {
      ctx.fillStyle = 'rgba(76, 62, 42, 0.28)';
      ctx.beginPath();
      ctx.ellipse(x + ((tile.seed % 11) - 5), y + 2, 16, 8, 0.3, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.strokeStyle = 'rgba(155, 175, 110, 0.13)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.ellipse(x + ((tile.seed % 9) - 4), y + 2, 22, 9, 0.2, 0, Math.PI * 1.3);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(130, 152, 84, 0.4)';
    ctx.lineWidth = 1;
    const gx = x + ((tile.seed % 19) - 9);
    const gy = y + (((tile.seed >> 4) % 11) - 5);
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    ctx.lineTo(gx - 2, gy - 4);
    ctx.moveTo(gx, gy);
    ctx.lineTo(gx + 2, gy - 3.5);
    ctx.stroke();
  } else if (tile.terrain === 'forest') {
    const g = ctx.createRadialGradient(x, y, 6, x, y, HEX_RADIUS * 1.24);
    g.addColorStop(0, 'rgba(20, 34, 18, 0.92)');
    g.addColorStop(0.65, 'rgba(24, 38, 21, 0.55)');
    g.addColorStop(1, 'rgba(24, 38, 21, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(x, y, HEX_RADIUS * 1.24, HEX_RADIUS * 1.24 * TILT_Y, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (tile.terrain === 'mountain') {
    const g = ctx.createRadialGradient(x, y, 8, x, y, HEX_RADIUS * 1.24);
    g.addColorStop(0, 'rgba(46, 52, 60, 0.94)');
    g.addColorStop(0.65, 'rgba(38, 44, 52, 0.58)');
    g.addColorStop(1, 'rgba(38, 44, 52, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(x, y, HEX_RADIUS * 1.24, HEX_RADIUS * 1.24 * TILT_Y, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (tile.terrain === 'marsh') {
    // Swamp / Marsh: Silt, boggy pools, algae sheen & reeds
    const mg = ctx.createRadialGradient(x, y, 4, x, y, HEX_RADIUS * 1.22);
    mg.addColorStop(0, 'rgba(42, 52, 34, 0.92)');
    mg.addColorStop(0.65, 'rgba(34, 44, 30, 0.58)');
    mg.addColorStop(1, 'rgba(34, 44, 30, 0)');
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.ellipse(x, y, HEX_RADIUS * 1.22, HEX_RADIUS * 1.22 * TILT_Y, 0, 0, Math.PI * 2);
    ctx.fill();

    // Murky water puddles
    const px = x + ((tile.seed % 11) - 5);
    const py = y + (((tile.seed >> 3) % 7) - 3);
    ctx.fillStyle = 'rgba(24, 52, 56, 0.82)';
    ctx.strokeStyle = 'rgba(72, 92, 64, 0.45)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(px, py + 3, 18, 8.5, 0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = 'rgba(18, 40, 44, 0.78)';
    ctx.beginPath();
    ctx.ellipse(x - 12, y - 7, 10, 4.5, -0.2, 0, Math.PI * 2);
    ctx.fill();

    // Subtle bog shimmer
    const mistAlpha = 0.14 + 0.08 * Math.sin(timeMs * 0.002 + tile.seed);
    ctx.fillStyle = `rgba(110, 155, 130, ${mistAlpha})`;
    ctx.beginPath();
    ctx.ellipse(px - 3, py + 2, 7, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Boggy cattail reeds
    ctx.strokeStyle = '#627345';
    ctx.lineWidth = 1.2;
    [
      { rx: x - 14, ry: y + 4 },
      { rx: x - 11, ry: y + 6 },
      { rx: x + 13, ry: y - 4 },
      { rx: x + 16, ry: y - 2 },
    ].forEach((r) => {
      ctx.beginPath();
      ctx.moveTo(r.rx, r.ry);
      ctx.lineTo(r.rx - 1, r.ry - 9);
      ctx.stroke();
      ctx.fillStyle = '#4a3525';
      ctx.fillRect(r.rx - 1.8, r.ry - 9.5, 1.8, 3.2);
    });
  } else if (tile.terrain === 'city') {
    const g = ctx.createRadialGradient(x, y, 8, x, y, HEX_RADIUS * 1.15);
    g.addColorStop(0, 'rgba(78, 70, 58, 0.9)');
    g.addColorStop(0.7, 'rgba(58, 52, 43, 0.45)');
    g.addColorStop(1, 'rgba(58, 52, 43, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(x, y, HEX_RADIUS * 1.15, HEX_RADIUS * 1.15 * TILT_Y, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawOrganicRivers(ctx: CanvasRenderingContext2D, grid: HexTile[][], timeMs: number) {
  const waterTiles: HexTile[] = [];
  for (let row = 0; row < GRID_ROWS; row++) {
    for (let col = 0; col < GRID_COLS; col++) {
      if (grid[row][col].terrain === 'water') {
        waterTiles.push(grid[row][col]);
      }
    }
  }
  if (waterTiles.length === 0) return;

  const waterTex = getTileTexture('water');

  const segments: { x1: number; y1: number; x2: number; y2: number }[] = [];
  const isolated: { x: number; y: number }[] = [];

  for (const wt of waterTiles) {
    const p1 = hexToPixel(wt.col, wt.row);
    const nbs = getNeighbors(wt.col, wt.row);
    let hasWaterNeighbor = false;
    for (const nb of nbs) {
      if (grid[nb.row][nb.col].terrain === 'water') {
        hasWaterNeighbor = true;
        if (nb.row > wt.row || (nb.row === wt.row && nb.col > wt.col)) {
          const p2 = hexToPixel(nb.col, nb.row);
          segments.push({ x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y });
        }
      }
    }
    if (!hasWaterNeighbor) {
      isolated.push({ x: p1.x, y: p1.y });
    }
  }

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Muddy/Stony Banks
  ctx.strokeStyle = '#1b201c';
  ctx.lineWidth = 35;
  for (const s of segments) {
    ctx.beginPath();
    ctx.moveTo(s.x1, s.y1);
    ctx.quadraticCurveTo((s.x1 + s.x2) / 2 + 5, (s.y1 + s.y2) / 2, s.x2, s.y2);
    ctx.stroke();
  }
  for (const l of isolated) {
    ctx.fillStyle = '#1b201c';
    ctx.beginPath();
    ctx.ellipse(l.x, l.y, 34, 34 * TILT_Y, 0.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Shoreline Foam
  ctx.strokeStyle = 'rgba(130, 170, 198, 0.28)';
  ctx.lineWidth = 28;
  for (const s of segments) {
    ctx.beginPath();
    ctx.moveTo(s.x1, s.y1);
    ctx.quadraticCurveTo((s.x1 + s.x2) / 2 + 5, (s.y1 + s.y2) / 2, s.x2, s.y2);
    ctx.stroke();
  }

  // Steel-Blue Water Channel (using tiles/water.png pattern if loaded)
  if (waterTex) {
    const pat = ctx.createPattern(waterTex, 'repeat');
    ctx.strokeStyle = pat ?? '#122c49';
    ctx.fillStyle = pat ?? '#122c49';
  } else {
    ctx.strokeStyle = '#122c49';
    ctx.fillStyle = '#143152';
  }
  ctx.lineWidth = 24;
  for (const s of segments) {
    ctx.beginPath();
    ctx.moveTo(s.x1, s.y1);
    ctx.quadraticCurveTo((s.x1 + s.x2) / 2 + 5, (s.y1 + s.y2) / 2, s.x2, s.y2);
    ctx.stroke();
  }
  for (const l of isolated) {
    ctx.beginPath();
    ctx.ellipse(l.x, l.y, 28, 28 * TILT_Y, 0.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Animated Flowing Water Shimmer
  const flowDashOffset = -(timeMs * 0.018) % 24;
  ctx.strokeStyle = 'rgba(147, 197, 253, 0.26)';
  ctx.lineWidth = 2.2;
  ctx.setLineDash([8, 16]);
  ctx.lineDashOffset = flowDashOffset;
  for (const s of segments) {
    ctx.beginPath();
    ctx.moveTo(s.x1, s.y1);
    ctx.quadraticCurveTo((s.x1 + s.x2) / 2 + 5, (s.y1 + s.y2) / 2, s.x2, s.y2);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.restore();

  // Arched Stone Bridges
  for (const wt of waterTiles) {
    if (!wt.hasBridge) continue;
    const { x, y } = hexToPixel(wt.col, wt.row);
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath();
    ctx.roundRect(x - 28, y - 6, 56, 17, 3);
    ctx.fill();

    ctx.fillStyle = '#5c5549';
    ctx.strokeStyle = '#1c1917';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(x - 28, y - 9, 56, 15, 2);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#38322a';
    ctx.lineWidth = 1;
    for (let px = -22; px <= 22; px += 7.5) {
      ctx.beginPath();
      ctx.moveTo(x + px, y - 8);
      ctx.lineTo(x + px, y + 5);
      ctx.stroke();
    }

    ctx.fillStyle = '#92897a';
    ctx.fillRect(x - 28, y - 11, 56, 2.8);
    ctx.fillRect(x - 28, y + 4.5, 56, 2.8);
    ctx.restore();
  }
}

function drawForestOverhang(ctx: CanvasRenderingContext2D, tile: HexTile, x: number, y: number) {
  const forestTex = getTileTexture('forest');
  if (forestTex) {
    // Draw overhanging forest texture slightly above top hex boundary for 2.5D canopy depth
    const w = HEX_WIDTH * 1.06;
    const h = HEX_RADIUS * 2 * TILT_Y * 1.28;
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(forestTex, x - w / 2, y - h * 0.64, w, h);
    ctx.restore();
    return;
  }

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

function drawMountainOverhang(ctx: CanvasRenderingContext2D, tile: HexTile, x: number, y: number) {
  const mtnTex = getTileTexture('mountain');
  if (mtnTex) {
    const w = HEX_WIDTH * 1.08;
    const h = HEX_RADIUS * 2 * TILT_Y * 1.38;
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(mtnTex, x - w / 2, y - h * 0.68, w, h);
    ctx.restore();
    return;
  }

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
  timeMs: number
) {
  ctx.save();
  ctx.translate(x, y);

  const ownerColor = city.owner ? FACTIONS[city.owner].color : '#94a3b8';

  const shGrad = ctx.createRadialGradient(0, 12, 4, 0, 12, 32);
  shGrad.addColorStop(0, 'rgba(0, 0, 0, 0.78)');
  shGrad.addColorStop(0.65, 'rgba(0, 0, 0, 0.38)');
  shGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = shGrad;
  ctx.beginPath();
  ctx.ellipse(2, 12, 30, 13, 0, 0, Math.PI * 2);
  ctx.fill();

  const citySprite = getCitySprite(city.owner);
  if (citySprite) {
    const spriteH = 66;
    const aspect = citySprite.naturalWidth / Math.max(1, citySprite.naturalHeight);
    const spriteW = spriteH * aspect;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(citySprite, -spriteW / 2, 14 - spriteH, spriteW, spriteH);
  } else {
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

  const label = city.name;
  ctx.font = '600 9.5px "Cinzel", serif';
  const textW = Math.max(54, ctx.measureText(label).width + 20);

  ctx.fillStyle = 'rgba(10, 13, 18, 0.92)';
  ctx.strokeStyle = city.owner ? ownerColor : '#57534e';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.roundRect(-textW / 2, 16, textW, 13.5, 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#f0eadb';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 5, 23);

  ctx.fillStyle = '#e2be73';
  ctx.font = '700 8px "Cinzel", serif';
  ctx.fillText(city.owner ? ERA_ROMAN[era as 1 | 2 | 3 | 4 | 5] : '•', -textW / 2 + 9, 23);

  if (city.hp < city.maxHp) {
    const bw = 38;
    const ratio = Math.max(0, city.hp / city.maxHp);
    ctx.fillStyle = '#090c10';
    ctx.fillRect(-bw / 2 - 1, 31, bw + 2, 4.2);
    ctx.fillStyle = ownerColor;
    ctx.fillRect(-bw / 2, 32, bw * ratio, 2.5);
  }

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
