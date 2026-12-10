import { Era, FactionId, TerrainType, UnitSlot } from './types';
import plainsTileUrl from '../assets/tiles/plains.png';
import forestTileUrl from '../assets/tiles/forest.png';
import mountainTileUrl from '../assets/tiles/mountain.png';
import waterTileUrl from '../assets/tiles/water.png';
import swampTileUrl from '../assets/tiles/swamp.png';

import cityTerranUrl from '../assets/sprites/city_terran.png';
import cityDwarfUrl from '../assets/sprites/city_dwarf.png';
import cityDevourerUrl from '../assets/sprites/city_devourer.png';
import citySylvanUrl from '../assets/sprites/city_sylvan.png';
import cityUndeadUrl from '../assets/sprites/city_undead.png';
import cityDraconianUrl from '../assets/sprites/city_draconian.png';
import cityNeutralUrl from '../assets/sprites/city_neutral.png';

import terranMeleeUrl from '../assets/sprites/terran_era1_melee.png';
import terranRangedUrl from '../assets/sprites/terran_era1_ranged.png';
import terranCavalryUrl from '../assets/sprites/terran_era1_cavalry.png';
import terranSiegeUrl from '../assets/sprites/terran_era1_siege.png';
import dwarfMeleeUrl from '../assets/sprites/dwarf_era1_melee.png';
import dwarfRangedUrl from '../assets/sprites/dwarf_era1_ranged.png';
import dwarfCavalryUrl from '../assets/sprites/dwarf_era1_cavalry.png';
import dwarfSiegeUrl from '../assets/sprites/dwarf_era1_siege.png';
import devourerMeleeUrl from '../assets/sprites/devourer_era1_melee.png';
import devourerRangedUrl from '../assets/sprites/devourer_era1_ranged.png';
import devourerCavalryUrl from '../assets/sprites/devourer_era1_cavalry.png';
import devourerSiegeUrl from '../assets/sprites/devourer_era1_siege.png';
import sylvanMeleeUrl from '../assets/sprites/sylvan_era1_melee.png';
import sylvanRangedUrl from '../assets/sprites/sylvan_era1_ranged.png';
import sylvanCavalryUrl from '../assets/sprites/sylvan_era1_cavalry.png';
import sylvanSiegeUrl from '../assets/sprites/sylvan_era1_siege.png';
import undeadMeleeUrl from '../assets/sprites/undead_era1_melee.png';
import undeadRangedUrl from '../assets/sprites/undead_era1_ranged.png';
import undeadCavalryUrl from '../assets/sprites/undead_era1_cavalry.png';
import undeadSiegeUrl from '../assets/sprites/undead_era1_siege.png';
import draconianMeleeUrl from '../assets/sprites/draconian_era1_melee.png';
import draconianRangedUrl from '../assets/sprites/draconian_era1_ranged.png';
import draconianCavalryUrl from '../assets/sprites/draconian_era1_cavalry.png';
import draconianSiegeUrl from '../assets/sprites/draconian_era1_siege.png';
import terranUniqueUrl from '../assets/sprites/terran_unique.png';
import dwarfUniqueUrl from '../assets/sprites/dwarf_unique.png';
import devourerUniqueUrl from '../assets/sprites/devourer_unique.png';
import sylvanUniqueUrl from '../assets/sprites/sylvan_unique.png';
import undeadUniqueUrl from '../assets/sprites/undead_unique.png';
import draconianUniqueUrl from '../assets/sprites/draconian_unique.png';
import waterTextureFallbackUrl from '../assets/sprites/Gemini_Generated_Image_cx4paqcx4paqcx4p.jpeg';

export type SpriteDrawable = HTMLImageElement | HTMLCanvasElement;

export const MAX_TEXTURE_SIZE = 256;

type SpriteStatus = 'loading' | 'loaded' | 'missing';

interface SpriteEntry {
  drawable: SpriteDrawable;
  status: SpriteStatus;
}

const spriteCache = new Map<string, SpriteEntry>();
const assetReadyListeners = new Set<() => void>();
let spriteAssetVersion = 0;

export function getSpriteAssetVersion(): number {
  return spriteAssetVersion;
}

export function onSpriteAssetsReady(listener: () => void): () => void {
  assetReadyListeners.add(listener);
  return () => {
    assetReadyListeners.delete(listener);
  };
}

function notifyAssetsReady() {
  spriteAssetVersion += 1;
  assetReadyListeners.forEach((fn) => fn());
}

export function isSpriteReady(drawable: SpriteDrawable | null | undefined): drawable is SpriteDrawable {
  if (!drawable) return false;
  if (drawable instanceof HTMLImageElement) {
    return drawable.complete && drawable.naturalWidth > 0 && drawable.naturalHeight > 0;
  }
  return drawable.width > 0 && drawable.height > 0;
}

export function getSpriteDimensions(drawable: SpriteDrawable): { width: number; height: number } {
  if (drawable instanceof HTMLImageElement) {
    return {
      width: Math.max(1, drawable.naturalWidth),
      height: Math.max(1, drawable.naturalHeight),
    };
  }
  return {
    width: Math.max(1, drawable.width),
    height: Math.max(1, drawable.height),
  };
}

// Vite static asset imports for all custom isometric hex tiles
const TILE_ASSET_URLS: Record<Exclude<TerrainType, 'city'>, string> = {
  plains: plainsTileUrl,
  forest: forestTileUrl,
  mountain: mountainTileUrl,
  water: waterTileUrl,
  marsh: swampTileUrl,
};

// Explicit static imports for all uploaded city & Era 1 / Unique unit PNGs
const STATIC_SPRITE_URLS: Record<string, string> = {
  city_terran: cityTerranUrl,
  city_dwarf: cityDwarfUrl,
  city_devourer: cityDevourerUrl,
  city_sylvan: citySylvanUrl,
  city_undead: cityUndeadUrl,
  city_draconian: cityDraconianUrl,
  city_neutral: cityNeutralUrl,
  terran_era1_melee: terranMeleeUrl,
  terran_era1_ranged: terranRangedUrl,
  terran_era1_cavalry: terranCavalryUrl,
  terran_era1_siege: terranSiegeUrl,
  dwarf_era1_melee: dwarfMeleeUrl,
  dwarf_era1_ranged: dwarfRangedUrl,
  dwarf_era1_cavalry: dwarfCavalryUrl,
  dwarf_era1_siege: dwarfSiegeUrl,
  devourer_era1_melee: devourerMeleeUrl,
  devourer_era1_ranged: devourerRangedUrl,
  devourer_era1_cavalry: devourerCavalryUrl,
  devourer_era1_siege: devourerSiegeUrl,
  sylvan_era1_melee: sylvanMeleeUrl,
  sylvan_era1_ranged: sylvanRangedUrl,
  sylvan_era1_cavalry: sylvanCavalryUrl,
  sylvan_era1_siege: sylvanSiegeUrl,
  undead_era1_melee: undeadMeleeUrl,
  undead_era1_ranged: undeadRangedUrl,
  undead_era1_cavalry: undeadCavalryUrl,
  undead_era1_siege: undeadSiegeUrl,
  draconian_era1_melee: draconianMeleeUrl,
  draconian_era1_ranged: draconianRangedUrl,
  draconian_era1_cavalry: draconianCavalryUrl,
  draconian_era1_siege: draconianSiegeUrl,
  terran_unique: terranUniqueUrl,
  dwarf_unique: dwarfUniqueUrl,
  devourer_unique: devourerUniqueUrl,
  sylvan_unique: sylvanUniqueUrl,
  undead_unique: undeadUniqueUrl,
  draconian_unique: draconianUniqueUrl,
};

// Also discover any additional PNGs dropped into src/assets/sprites/
const SPRITE_MODULE_URLS = import.meta.glob<string>('../assets/sprites/*.png', {
  eager: true,
  import: 'default',
});

const BUNDLED_SPRITE_URLS = new Map<string, string>(Object.entries(STATIC_SPRITE_URLS));
for (const [modulePath, assetUrl] of Object.entries(SPRITE_MODULE_URLS)) {
  const fileName = modulePath.split('/').pop();
  if (fileName) {
    const key = fileName.replace(/\.png$/i, '');
    BUNDLED_SPRITE_URLS.set(key, assetUrl);
  }
}

const WATER_TEXTURE_MODULES = import.meta.glob<string>(
  '../assets/sprites/*water_texture*.{png,jpg,jpeg,webp}',
  {
    eager: true,
    import: 'default',
  }
);
const WATER_TEXTURE_URL =
  Object.values(WATER_TEXTURE_MODULES)[0] ?? waterTextureFallbackUrl;

const FACTION_ACCENT_COLORS: Record<string, string> = {
  terran: '#d4af37',
  ironforge: '#f59e0b',
  dwarf: '#f59e0b',
  devourer: '#a855f7',
  sylvan: '#22c55e',
  necropolis: '#38bdf8',
  undead: '#38bdf8',
  draconic: '#ef4444',
  draconian: '#ef4444',
  neutral: '#94a3b8',
};

/**
 * Downscales oversized images onto an offscreen canvas (max 256x256 preserving aspect ratio)
 * to reduce GPU texture memory and speed up flood-fill border processing.
 */
function downscaleSpriteIfNeeded(
  img: HTMLImageElement,
  maxDim = MAX_TEXTURE_SIZE
): SpriteDrawable {
  if (typeof document === 'undefined' || img.naturalWidth === 0 || img.naturalHeight === 0) {
    return img;
  }
  const natW = img.naturalWidth;
  const natH = img.naturalHeight;
  if (natW <= maxDim && natH <= maxDim) {
    return img;
  }

  const scale = maxDim / Math.max(natW, natH);
  const targetW = Math.max(1, Math.round(natW * scale));
  const targetH = Math.max(1, Math.round(natH * scale));
  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return img;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, targetW, targetH);
  return canvas;
}

/**
 * If an RGB PNG (no alpha channel, e.g. city_devourer.png) has a solid white outer backdrop,
 * flood-fills only border-connected near-white pixels to transparent so it composites cleanly.
 */
function stripOpaqueWhiteBorderIfNeeded(drawable: SpriteDrawable): SpriteDrawable {
  if (typeof document === 'undefined' || !isSpriteReady(drawable)) {
    return drawable;
  }

  const { width: w, height: h } = getSpriteDimensions(drawable);
  let canvas: HTMLCanvasElement;
  let ctx: CanvasRenderingContext2D | null;

  if (drawable instanceof HTMLCanvasElement) {
    canvas = drawable;
    ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return drawable;
  } else {
    canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return drawable;
    ctx.drawImage(drawable, 0, 0, w, h);
  }

  const corners = [
    ctx.getImageData(0, 0, 1, 1).data,
    ctx.getImageData(w - 1, 0, 1, 1).data,
    ctx.getImageData(0, h - 1, 1, 1).data,
    ctx.getImageData(w - 1, h - 1, 1, 1).data,
  ];
  const hasOpaqueWhiteCorners = corners.every(
    (px) => px[3] === 255 && px[0] >= 240 && px[1] >= 240 && px[2] >= 240
  );
  if (!hasOpaqueWhiteCorners) {
    return drawable;
  }

  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;
  const total = w * h;
  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const isNearWhite = (idx: number) => {
    const p = idx * 4;
    const r = data[p];
    const g = data[p + 1];
    const b = data[p + 2];
    const minC = Math.min(r, g, b);
    const maxC = Math.max(r, g, b);
    return minC >= 224 && maxC - minC <= 24;
  };

  const trySeed = (x: number, y: number) => {
    const idx = y * w + x;
    if (visited[idx]) return;
    visited[idx] = 1;
    if (isNearWhite(idx)) {
      queue[tail++] = idx;
    }
  };

  for (let x = 0; x < w; x++) {
    trySeed(x, 0);
    trySeed(x, h - 1);
  }
  for (let y = 1; y < h - 1; y++) {
    trySeed(0, y);
    trySeed(w - 1, y);
  }

  while (head < tail) {
    const idx = queue[head++];
    data[idx * 4 + 3] = 0;
    const cx = idx % w;
    const cy = (idx - cx) / w;

    if (cx > 0) {
      const n = idx - 1;
      if (!visited[n]) {
        visited[n] = 1;
        if (isNearWhite(n)) queue[tail++] = n;
      }
    }
    if (cx < w - 1) {
      const n = idx + 1;
      if (!visited[n]) {
        visited[n] = 1;
        if (isNearWhite(n)) queue[tail++] = n;
      }
    }
    if (cy > 0) {
      const n = idx - w;
      if (!visited[n]) {
        visited[n] = 1;
        if (isNearWhite(n)) queue[tail++] = n;
      }
    }
    if (cy < h - 1) {
      const n = idx + w;
      if (!visited[n]) {
        visited[n] = 1;
        if (isNearWhite(n)) queue[tail++] = n;
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);
  return canvas;
}

function createFallbackWaterCanvas(): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, '#14293a');
  grad.addColorStop(0.5, '#1b364d');
  grad.addColorStop(1, '#102231');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(125, 196, 224, 0.14)';
  ctx.lineWidth = 1.5;
  for (let y = 16; y < size; y += 32) {
    ctx.beginPath();
    for (let x = 0; x <= size; x += 16) {
      const wy = y + Math.sin((x / size) * Math.PI * 2) * 3;
      if (x === 0) ctx.moveTo(x, wy);
      else ctx.lineTo(x, wy);
    }
    ctx.stroke();
  }
  return canvas;
}

function createFallbackTileCanvas(terrain: Exclude<TerrainType, 'city'>): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const w = 160;
  const h = 120;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const cx = w / 2;
  const cy = h - 42;
  const rx = 74;
  const ry = 36;
  const rim = 8;

  const verts: { x: number; y: number }[] = [];
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 180) * (60 * i - 30);
    verts.push({ x: cx + rx * Math.cos(a), y: cy + ry * Math.sin(a) });
  }

  // Beveled stone/earth slab rim
  ctx.fillStyle = '#1b1916';
  ctx.beginPath();
  ctx.moveTo(verts[0].x, verts[0].y);
  ctx.lineTo(verts[1].x, verts[1].y);
  ctx.lineTo(verts[2].x, verts[2].y);
  ctx.lineTo(verts[3].x, verts[3].y);
  ctx.lineTo(verts[3].x, verts[3].y + rim);
  ctx.lineTo(verts[2].x, verts[2].y + rim);
  ctx.lineTo(verts[1].x, verts[1].y + rim);
  ctx.lineTo(verts[0].x, verts[0].y + rim);
  ctx.closePath();
  ctx.fill();

  // Hex surface fill
  const palette: Record<Exclude<TerrainType, 'city'>, [string, string]> = {
    plains: ['#3c4b2b', '#26321b'],
    forest: ['#233b21', '#142415'],
    mountain: ['#4b5563', '#272e38'],
    water: ['#1a364d', '#0f2130'],
    marsh: ['#2d3d29', '#1b2619'],
  };
  const [cTop, cBot] = palette[terrain];
  const grad = ctx.createRadialGradient(cx, cy - 6, 8, cx, cy, rx);
  grad.addColorStop(0, cTop);
  grad.addColorStop(1, cBot);
  ctx.fillStyle = grad;
  ctx.beginPath();
  verts.forEach((v, idx) => (idx === 0 ? ctx.moveTo(v.x, v.y) : ctx.lineTo(v.x, v.y)));
  ctx.closePath();
  ctx.fill();

  return canvas;
}

function createFallbackCityCanvas(owner: FactionId | null): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const accent = FACTION_ACCENT_COLORS[owner ?? 'neutral'] ?? '#94a3b8';
  ctx.translate(size / 2, size - 20);

  ctx.fillStyle = '#4b4742';
  ctx.strokeStyle = '#111318';
  ctx.lineWidth = 3;
  ctx.fillRect(-34, -42, 68, 42);
  ctx.strokeRect(-34, -42, 68, 42);

  ctx.fillStyle = '#5c5750';
  ctx.fillRect(-18, -72, 36, 72);
  ctx.strokeRect(-18, -72, 36, 72);

  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.moveTo(-22, -72);
  ctx.lineTo(0, -94);
  ctx.lineTo(22, -72);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#15120f';
  ctx.beginPath();
  ctx.arc(0, 0, 12, Math.PI, 0);
  ctx.fill();

  return canvas;
}

function createFallbackUnitCanvas(
  factionId: string,
  slot: UnitSlot,
  isRanged: boolean
): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const accent = FACTION_ACCENT_COLORS[factionId] ?? '#cbd5e1';
  ctx.translate(size / 2, size / 2);

  // Heraldic token shield
  ctx.fillStyle = '#171c24';
  ctx.strokeStyle = accent;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(-34, -36);
  ctx.lineTo(34, -36);
  ctx.lineTo(34, 4);
  ctx.quadraticCurveTo(32, 34, 0, 48);
  ctx.quadraticCurveTo(-32, 34, -34, 4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Role glyph inside shield
  ctx.strokeStyle = '#f3ecdd';
  ctx.fillStyle = '#f3ecdd';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  if (slot === 'ranged' || (isRanged && slot !== 'siege')) {
    ctx.beginPath();
    ctx.arc(-6, 0, 20, -Math.PI * 0.42, Math.PI * 0.42);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-18, 0);
    ctx.lineTo(20, 0);
    ctx.stroke();
  } else if (slot === 'cavalry') {
    ctx.beginPath();
    ctx.moveTo(-18, 18);
    ctx.lineTo(18, -18);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(10, -10, 6, 0, Math.PI * 2);
    ctx.fill();
  } else if (slot === 'siege') {
    ctx.beginPath();
    ctx.arc(0, 6, 16, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-14, -14);
    ctx.lineTo(14, -14);
    ctx.stroke();
  } else {
    // Melee / unique / civilian crossed crest
    ctx.beginPath();
    ctx.moveTo(-16, 16);
    ctx.lineTo(16, -16);
    ctx.moveTo(16, 16);
    ctx.lineTo(-16, -16);
    ctx.stroke();
  }

  return canvas;
}

function requestSprite(
  url: string,
  stripWhiteBg = false,
  fallbackFactory?: () => HTMLCanvasElement | null
): SpriteDrawable | null {
  if (typeof Image === 'undefined' || !url) {
    return fallbackFactory ? fallbackFactory() : null;
  }
  const existing = spriteCache.get(url);
  if (existing) {
    if (existing.status === 'loaded') {
      if (isSpriteReady(existing.drawable)) {
        return existing.drawable;
      }
      existing.status = 'missing';
    }
    if (existing.status === 'missing' && fallbackFactory) {
      const fb = fallbackFactory();
      if (fb && isSpriteReady(fb)) {
        existing.drawable = fb;
        existing.status = 'loaded';
        notifyAssetsReady();
        return fb;
      }
    }
    return null;
  }

  const img = new Image();
  const entry: SpriteEntry = { drawable: img, status: 'loading' };
  spriteCache.set(url, entry);

  const applyFallback = () => {
    if (fallbackFactory) {
      const fb = fallbackFactory();
      if (fb && isSpriteReady(fb)) {
        entry.drawable = fb;
        entry.status = 'loaded';
        notifyAssetsReady();
        return true;
      }
    }
    entry.status = 'missing';
    return false;
  };

  const finalize = () => {
    if (img.complete && img.naturalWidth > 0 && img.naturalHeight > 0) {
      let processed: SpriteDrawable = downscaleSpriteIfNeeded(img, MAX_TEXTURE_SIZE);
      if (stripWhiteBg) {
        try {
          processed = stripOpaqueWhiteBorderIfNeeded(processed);
        } catch {
          // Keep downscaled drawable if pixel read fails
        }
      }
      if (isSpriteReady(processed)) {
        entry.drawable = processed;
        entry.status = 'loaded';
        notifyAssetsReady();
        return;
      }
    }
    applyFallback();
  };

  img.onload = finalize;
  img.onerror = () => {
    applyFallback();
  };
  img.src = url;
  if (img.complete) {
    if (img.naturalWidth > 0 && img.naturalHeight > 0) {
      finalize();
      return entry.status === 'loaded' && isSpriteReady(entry.drawable) ? entry.drawable : null;
    }
    applyFallback();
    return entry.status === 'loaded' && isSpriteReady(entry.drawable) ? entry.drawable : null;
  }
  return null;
}

// Preload all 5 custom isometric hex tile PNGs, water texture, and all bundled sprite PNGs immediately
if (typeof Image !== 'undefined') {
  (Object.entries(TILE_ASSET_URLS) as [Exclude<TerrainType, 'city'>, string][]).forEach(
    ([terrain, url]) => {
      requestSprite(url, false, () => createFallbackTileCanvas(terrain));
    }
  );
  requestSprite(WATER_TEXTURE_URL, false, createFallbackWaterCanvas);
  for (const url of BUNDLED_SPRITE_URLS.values()) {
    requestSprite(url, true);
  }
}

function mapFactionToSpriteKey(factionId: FactionId): string {
  switch (factionId) {
    case 'ironforge':
      return 'dwarf';
    case 'necropolis':
      return 'undead';
    case 'draconic':
      return 'draconian';
    default:
      return factionId;
  }
}

/**
 * Returns loaded seamless 2.5D pixel-art water texture (downscaled <= 256px or canvas fallback).
 */
export function getWaterTexture(): SpriteDrawable | null {
  const drawable = requestSprite(WATER_TEXTURE_URL, false, createFallbackWaterCanvas);
  return isSpriteReady(drawable) ? drawable : null;
}

/**
 * Returns loaded custom isometric hex tile texture (downscaled <= 256px or canvas fallback).
 */
export function getTileTexture(terrain: TerrainType): SpriteDrawable | null {
  const key: Exclude<TerrainType, 'city'> = terrain === 'city' ? 'plains' : terrain;
  const drawable = requestSprite(TILE_ASSET_URLS[key], false, () =>
    createFallbackTileCanvas(key)
  );
  return isSpriteReady(drawable) ? drawable : null;
}

/**
 * Resolves unit sprite from `src/assets/sprites/`.
 * Returns null when no bundled sprite exists for that era/slot so Era 2-5 procedural miniatures render.
 */
export function getUnitSprite(
  factionId: FactionId,
  era: Era,
  slot: UnitSlot,
  isRanged: boolean
): SpriteDrawable | null {
  const mappedFaction = mapFactionToSpriteKey(factionId);
  const unitFallback = () => createFallbackUnitCanvas(factionId, slot, isRanged);

  if (slot === 'unique') {
    const uniqueKey = `${mappedFaction}_unique`;
    const uniqueUrl = BUNDLED_SPRITE_URLS.get(uniqueKey);
    if (uniqueUrl) {
      return requestSprite(uniqueUrl, true, unitFallback);
    }
  }

  if (slot === 'settler' || slot === 'builder') {
    const civUrl =
      BUNDLED_SPRITE_URLS.get(`${mappedFaction}_${slot}`) ?? BUNDLED_SPRITE_URLS.get(slot);
    return civUrl ? requestSprite(civUrl, true, unitFallback) : null;
  }

  const slotKey = `${mappedFaction}_era${era}_${slot}`;
  const bundledSlotUrl = BUNDLED_SPRITE_URLS.get(slotKey);
  if (bundledSlotUrl) {
    return requestSprite(bundledSlotUrl, true, unitFallback);
  }

  // Only fall back within the exact same era when a bundled unit sprite exists for that era
  const semanticType = isRanged ? 'ranged' : 'melee';
  const semanticKey = `${mappedFaction}_era${era}_${semanticType}`;
  const bundledSemanticUrl = BUNDLED_SPRITE_URLS.get(semanticKey);
  if (bundledSemanticUrl) {
    return requestSprite(bundledSemanticUrl, true, unitFallback);
  }

  return null;
}

/**
 * Resolves city/fortress sprite from `src/assets/sprites/`.
 */
export function getCitySprite(owner: FactionId | null): SpriteDrawable | null {
  const cityKey = owner ? `city_${mapFactionToSpriteKey(owner)}` : 'city_neutral';
  const bundledUrl = BUNDLED_SPRITE_URLS.get(cityKey);
  if (bundledUrl) {
    return requestSprite(bundledUrl, true, () => createFallbackCityCanvas(owner));
  }
  return null;
}
