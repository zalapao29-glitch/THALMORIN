import { Era, FactionId, TerrainType, UnitSlot } from './types';
import plainsTileUrl from '../assets/tiles/plains.png';
import forestTileUrl from '../assets/tiles/forest.png';
import mountainTileUrl from '../assets/tiles/mountain.png';
import waterTileUrl from '../assets/tiles/water.png';
import swampTileUrl from '../assets/tiles/swamp.png';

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

// Vite static asset glob import for all individual sprite PNGs in src/assets/sprites/
const SPRITE_MODULE_URLS = import.meta.glob<string>('../assets/sprites/*.png', {
  eager: true,
  import: 'default',
});

const BUNDLED_SPRITE_URLS = new Map<string, string>();
for (const [modulePath, assetUrl] of Object.entries(SPRITE_MODULE_URLS)) {
  const fileName = modulePath.split('/').pop();
  if (fileName) {
    const key = fileName.replace(/\.png$/i, '');
    BUNDLED_SPRITE_URLS.set(key, assetUrl);
  }
}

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
  if (typeof Image === 'undefined') return null;
  const existing = spriteCache.get(url);
  if (existing) {
    return existing.status === 'loaded' ? existing.drawable : null;
  }

  const img = new Image();
  const entry: SpriteEntry = { drawable: img, status: 'loading' };
  spriteCache.set(url, entry);

  const finalize = () => {
    if (img.naturalWidth > 0) {
      entry.drawable = stripWhiteBg ? stripOpaqueWhiteBorderIfNeeded(img) : img;
      entry.status = 'loaded';
      notifyAssetsReady();
    } else {
      entry.status = 'missing';
    }
  };

  img.onload = finalize;
  img.onerror = () => {
    entry.status = 'missing';
  };
  img.src = url;
  if (img.complete && img.naturalWidth > 0) {
    finalize();
    return entry.drawable;
  }
  return null;
}

// Preload all 5 custom isometric hex tile PNGs and all bundled sprite PNGs immediately
if (typeof Image !== 'undefined') {
  Object.values(TILE_ASSET_URLS).forEach((url) => {
    requestSprite(url, false);
  });
  for (const [key, url] of BUNDLED_SPRITE_URLS.entries()) {
    requestSprite(url, key === 'city_devourer');
  }
}

function mapFactionToSpriteKey(factionId: FactionId): string {
  return factionId === 'ironforge' ? 'dwarf' : factionId;
}

/**
 * Returns loaded custom isometric hex tile PNG from `src/assets/tiles/`.
 */
export function getTileTexture(terrain: TerrainType): HTMLImageElement | null {
  const key: Exclude<TerrainType, 'city'> = terrain === 'city' ? 'plains' : terrain;
  const drawable = requestSprite(TILE_ASSET_URLS[key], false);
  return drawable instanceof HTMLImageElement ? drawable : null;
}

/**
 * Resolves unit sprite from `src/assets/sprites/` (or falls back to `/sprites/...`).
 */
export function getUnitSprite(
  factionId: FactionId,
  era: Era,
  slot: UnitSlot,
  isRanged: boolean
): SpriteDrawable | null {
  const semanticType = isRanged ? 'ranged' : 'melee';
  const mappedFaction = mapFactionToSpriteKey(factionId);

  const semanticKey = `${mappedFaction}_era${era}_${semanticType}`;
  const bundledSemanticUrl = BUNDLED_SPRITE_URLS.get(semanticKey);
  if (bundledSemanticUrl) {
    return requestSprite(bundledSemanticUrl, false);
  }

  const slotKey = `${mappedFaction}_era${era}_${slot}`;
  const bundledSlotUrl = BUNDLED_SPRITE_URLS.get(slotKey);
  if (bundledSlotUrl) {
    return requestSprite(bundledSlotUrl, false);
  }

  const primaryUrl = `/sprites/${factionId}_${era}_${semanticType}.png`;
  const img = requestSprite(primaryUrl, false);
  if (img) return img;

  const fallbackUrl = `/sprites/${factionId}_${era}_${slot}.png`;
  return requestSprite(fallbackUrl, false);
}

/**
 * Resolves city/fortress sprite from `src/assets/sprites/` (or falls back to `/sprites/...`).
 */
export function getCitySprite(owner: FactionId | null): SpriteDrawable | null {
  if (owner) {
    const mappedFaction = mapFactionToSpriteKey(owner);
    const cityKey = `city_${mappedFaction}`;
    const bundledUrl = BUNDLED_SPRITE_URLS.get(cityKey);
    if (bundledUrl) {
      return requestSprite(bundledUrl, cityKey === 'city_devourer');
    }
  }

  const url = owner ? `/sprites/city_${owner}.png` : '/sprites/city_neutral.png';
  return requestSprite(url, false);
}
