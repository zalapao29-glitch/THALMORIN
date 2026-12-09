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
import sylvanRangedUrl from '../assets/sprites/sylvan_era1_ranged.png.png';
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

type SpriteStatus = 'loading' | 'loaded' | 'missing';

interface SpriteEntry {
  drawable: SpriteDrawable;
  status: SpriteStatus;
}

const spriteCache = new Map<string, SpriteEntry>();
const assetReadyListeners = new Set<() => void>();

export function onSpriteAssetsReady(listener: () => void): () => void {
  assetReadyListeners.add(listener);
  return () => {
    assetReadyListeners.delete(listener);
  };
}

function notifyAssetsReady() {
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

// Explicit static imports for all 30 uploaded city & Era 1 unit PNGs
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

// Also discover any additional PNGs dropped into src/assets/sprites/ (e.g. cavalry/siege)
const SPRITE_MODULE_URLS = import.meta.glob<string>('../assets/sprites/*.png', {
  eager: true,
  import: 'default',
});

const BUNDLED_SPRITE_URLS = new Map<string, string>(Object.entries(STATIC_SPRITE_URLS));
for (const [modulePath, assetUrl] of Object.entries(SPRITE_MODULE_URLS)) {
  const fileName = modulePath.split('/').pop();
  if (fileName) {
    const key = fileName.replace(/(\.png)+$/i, '');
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

/**
 * If an RGB PNG (no alpha channel, e.g. city_devourer.png) has a solid white outer backdrop,
 * flood-fills only border-connected near-white pixels to transparent so it composites cleanly.
 */
function stripOpaqueWhiteBorderIfNeeded(img: HTMLImageElement): SpriteDrawable {
  if (typeof document === 'undefined' || img.naturalWidth === 0 || img.naturalHeight === 0) {
    return img;
  }

  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return img;

  ctx.drawImage(img, 0, 0);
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
    return img;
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

function requestSprite(url: string, stripWhiteBg = false): SpriteDrawable | null {
  if (typeof Image === 'undefined' || !url) return null;
  const existing = spriteCache.get(url);
  if (existing) {
    if (existing.status === 'loaded') {
      if (isSpriteReady(existing.drawable)) {
        return existing.drawable;
      }
      existing.status = 'missing';
    }
    return null;
  }

  const img = new Image();
  const entry: SpriteEntry = { drawable: img, status: 'loading' };
  spriteCache.set(url, entry);

  const finalize = () => {
    if (img.complete && img.naturalWidth > 0 && img.naturalHeight > 0) {
      let processed: SpriteDrawable = img;
      if (stripWhiteBg) {
        try {
          processed = stripOpaqueWhiteBorderIfNeeded(img);
        } catch {
          processed = img;
        }
      }
      if (isSpriteReady(processed)) {
        entry.drawable = processed;
        entry.status = 'loaded';
        notifyAssetsReady();
        return;
      }
    }
    entry.status = 'missing';
  };

  img.onload = finalize;
  img.onerror = () => {
    entry.status = 'missing';
  };
  img.src = url;
  if (img.complete) {
    if (img.naturalWidth > 0 && img.naturalHeight > 0) {
      finalize();
      return entry.status === 'loaded' && isSpriteReady(entry.drawable) ? entry.drawable : null;
    }
    entry.status = 'missing';
    return null;
  }
  return null;
}

// Preload all 5 custom isometric hex tile PNGs, water texture, and all bundled sprite PNGs immediately
if (typeof Image !== 'undefined') {
  Object.values(TILE_ASSET_URLS).forEach((url) => {
    requestSprite(url, false);
  });
  requestSprite(WATER_TEXTURE_URL, false);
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
 * Returns loaded seamless 2.5D pixel-art water texture from `src/assets/sprites/`.
 */
export function getWaterTexture(): HTMLImageElement | null {
  const drawable = requestSprite(WATER_TEXTURE_URL, false);
  return drawable instanceof HTMLImageElement && isSpriteReady(drawable) ? drawable : null;
}

/**
 * Returns loaded custom isometric hex tile PNG from `src/assets/tiles/`.
 */
export function getTileTexture(terrain: TerrainType): HTMLImageElement | null {
  const key: Exclude<TerrainType, 'city'> = terrain === 'city' ? 'plains' : terrain;
  const drawable = requestSprite(TILE_ASSET_URLS[key], false);
  return drawable instanceof HTMLImageElement && isSpriteReady(drawable) ? drawable : null;
}

/**
 * Resolves unit sprite from `src/assets/sprites/`.
 */
export function getUnitSprite(
  factionId: FactionId,
  era: Era,
  slot: UnitSlot,
  isRanged: boolean
): SpriteDrawable | null {
  const mappedFaction = mapFactionToSpriteKey(factionId);

  if (slot === 'unique') {
    const uniqueKey = `${mappedFaction}_unique`;
    const uniqueUrl = BUNDLED_SPRITE_URLS.get(uniqueKey);
    if (uniqueUrl) {
      return requestSprite(uniqueUrl, true);
    }
  }

  if (slot === 'settler' || slot === 'builder') {
    const civUrl =
      BUNDLED_SPRITE_URLS.get(`${mappedFaction}_${slot}`) ?? BUNDLED_SPRITE_URLS.get(slot);
    return civUrl ? requestSprite(civUrl, true) : null;
  }

  const slotKey = `${mappedFaction}_era${era}_${slot}`;
  const bundledSlotUrl = BUNDLED_SPRITE_URLS.get(slotKey);
  if (bundledSlotUrl) {
    return requestSprite(bundledSlotUrl, true);
  }

  // Only fall back within the exact same era when a bundled unit sprite exists for that era
  const semanticType = isRanged ? 'ranged' : 'melee';
  const semanticKey = `${mappedFaction}_era${era}_${semanticType}`;
  const bundledSemanticUrl = BUNDLED_SPRITE_URLS.get(semanticKey);
  if (bundledSemanticUrl) {
    return requestSprite(bundledSemanticUrl, true);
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
    return requestSprite(bundledUrl, true);
  }
  return null;
}
