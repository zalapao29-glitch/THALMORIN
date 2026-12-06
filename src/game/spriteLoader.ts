import { Era, FactionId, TerrainType, UnitSlot } from './types';

type SpriteStatus = 'loading' | 'loaded' | 'missing';

interface SpriteEntry {
  img: HTMLImageElement;
  status: SpriteStatus;
}

const spriteCache = new Map<string, SpriteEntry>();

function requestImage(url: string): HTMLImageElement | null {
  if (typeof Image === 'undefined') return null;
  const existing = spriteCache.get(url);
  if (existing) {
    return existing.status === 'loaded' ? existing.img : null;
  }

  const img = new Image();
  const entry: SpriteEntry = { img, status: 'loading' };
  spriteCache.set(url, entry);

  img.onload = () => {
    if (img.naturalWidth > 0) {
      entry.status = 'loaded';
    } else {
      entry.status = 'missing';
    }
  };
  img.onerror = () => {
    entry.status = 'missing';
  };
  img.src = url;
  return null;
}

/**
 * Loads seamless hex tile textures from `/tiles/[terrain].png`:
 * - `tiles/plains.png`
 * - `tiles/forest.png`
 * - `tiles/mountain.png`
 * - `tiles/water.png`
 * - `tiles/marsh.png`
 */
export function getTileTexture(terrain: TerrainType): HTMLImageElement | null {
  const key = terrain === 'city' ? 'plains' : terrain;
  return requestImage(`/tiles/${key}.png`);
}

/**
 * Loads `/sprites/[faction]_[era]_[type].png` (`melee` | `ranged` or `primary` | `secondary`).
 */
export function getUnitSprite(
  factionId: FactionId,
  era: Era,
  slot: UnitSlot,
  isRanged: boolean
): HTMLImageElement | null {
  const semanticType = isRanged ? 'ranged' : 'melee';
  const primaryUrl = `/sprites/${factionId}_${era}_${semanticType}.png`;
  const img = requestImage(primaryUrl);
  if (img) return img;

  const fallbackUrl = `/sprites/${factionId}_${era}_${slot}.png`;
  return requestImage(fallbackUrl);
}

/**
 * Loads `/sprites/city_[faction].png` (or `/sprites/city_neutral.png`).
 */
export function getCitySprite(owner: FactionId | null): HTMLImageElement | null {
  const url = owner ? `/sprites/city_${owner}.png` : '/sprites/city_neutral.png';
  return requestImage(url);
}
