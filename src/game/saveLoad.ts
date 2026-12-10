import { FACTIONS } from './factions';
import { WorldState } from './engine';
import { DifficultyTier, Era, FactionId } from './types';

const AUTO_SAVE_KEY = 'thalmorin_autosave_v1';
const MANUAL_SAVES_KEY = 'thalmorin_manual_saves_v1';
export const MAX_MANUAL_SLOTS = 3;

export interface SaveMetadata {
  slotId: string;
  label: string;
  factionId: FactionId;
  factionName: string;
  era: Era;
  turn: number;
  seedCode: string;
  citiesCount: number;
  difficulty?: DifficultyTier;
  savedAt: number;
}

export interface SavedCampaign {
  version: 1;
  meta: SaveMetadata;
  world: WorldState;
}

function buildMeta(world: WorldState, slotId: string, label: string): SaveMetadata {
  const fState = world.factions[world.playerFaction];
  const fDef = FACTIONS[world.playerFaction];
  const citiesCount = world.cities.filter((c) => c.owner === world.playerFaction).length;
  return {
    slotId,
    label,
    factionId: world.playerFaction,
    factionName: fDef.name,
    era: fState?.era ?? 1,
    turn: world.turn,
    seedCode: world.seedCode,
    citiesCount,
    difficulty: world.difficulty ?? 'knight',
    savedAt: Date.now(),
  };
}

function cloneWorldForSave(world: WorldState): WorldState {
  return JSON.parse(JSON.stringify(world)) as WorldState;
}

function isValidSavedCampaign(raw: unknown): raw is SavedCampaign {
  if (!raw || typeof raw !== 'object') return false;
  const obj = raw as Partial<SavedCampaign>;
  if (obj.version !== 1 || !obj.meta || !obj.world) return false;
  const w = obj.world as Partial<WorldState>;
  return (
    typeof w.turn === 'number' &&
    typeof w.playerFaction === 'string' &&
    Array.isArray(w.grid) &&
    Array.isArray(w.cities) &&
    Array.isArray(w.units) &&
    typeof w.factions === 'object' &&
    w.factions !== null
  );
}

export function saveAutoCampaign(world: WorldState): boolean {
  try {
    const payload: SavedCampaign = {
      version: 1,
      meta: buildMeta(world, 'auto', 'Auto-Save'),
      world: cloneWorldForSave(world),
    };
    window.localStorage.setItem(AUTO_SAVE_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function getAutoSaveSummary(): SaveMetadata | null {
  try {
    const raw = window.localStorage.getItem(AUTO_SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (!isValidSavedCampaign(parsed)) return null;
    return parsed.meta;
  } catch {
    return null;
  }
}

function normalizeSavedCampaign(saved: SavedCampaign): SavedCampaign {
  const world = saved.world;
  if (!Array.isArray(world.adoptedIdeologies)) {
    world.adoptedIdeologies = [];
  }
  if (world.factions) {
    for (const fState of Object.values(world.factions)) {
      if (!fState) continue;
      if (fState.ideology === undefined) fState.ideology = null;
      if (!Array.isArray(fState.ideologyTenets)) fState.ideologyTenets = [];
      if (typeof fState.freeIdeologyTenets !== 'number') fState.freeIdeologyTenets = 0;
      if (fState.ideology && !world.adoptedIdeologies.includes(fState.ideology)) {
        world.adoptedIdeologies.push(fState.ideology);
      }
    }
  }
  for (const city of world.cities) {
    if (city.owner && !city.originalOwner) {
      city.originalOwner = city.owner;
    }
    if (typeof city.hasCourthouse !== 'boolean') {
      city.hasCourthouse = !city.owner || city.originalOwner === city.owner;
    }
  }
  if (Array.isArray(world.tradeRoutes)) {
    for (const route of world.tradeRoutes) {
      if (typeof route.tradeScienceYield !== 'number') route.tradeScienceYield = 0;
      if (typeof route.targetSciencePerTurn !== 'number') route.targetSciencePerTurn = 0;
      if (typeof route.techDiffCount !== 'number') route.techDiffCount = 0;
      if (typeof route.senderAheadCount !== 'number') route.senderAheadCount = 0;
    }
  }
  return saved;
}

export function loadAutoCampaign(): SavedCampaign | null {
  try {
    const raw = window.localStorage.getItem(AUTO_SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    return isValidSavedCampaign(parsed) ? normalizeSavedCampaign(parsed) : null;
  } catch {
    return null;
  }
}

export function clearAutoSave(): void {
  try {
    window.localStorage.removeItem(AUTO_SAVE_KEY);
  } catch {
    // ignore storage errors
  }
}

function readManualSlotArray(): (SavedCampaign | null)[] {
  const empty: (SavedCampaign | null)[] = Array.from({ length: MAX_MANUAL_SLOTS }, () => null);
  try {
    const raw = window.localStorage.getItem(MANUAL_SAVES_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return empty;
    for (let i = 0; i < MAX_MANUAL_SLOTS; i++) {
      if (isValidSavedCampaign(parsed[i])) {
        empty[i] = parsed[i];
      }
    }
    return empty;
  } catch {
    return empty;
  }
}

function writeManualSlotArray(slots: (SavedCampaign | null)[]): boolean {
  try {
    window.localStorage.setItem(MANUAL_SAVES_KEY, JSON.stringify(slots));
    return true;
  } catch {
    return false;
  }
}

export function listManualSaves(): (SaveMetadata | null)[] {
  return readManualSlotArray().map((s) => (s ? s.meta : null));
}

export function saveToManualSlot(slotIdx: number, world: WorldState): SaveMetadata | null {
  if (slotIdx < 0 || slotIdx >= MAX_MANUAL_SLOTS) return null;
  const slots = readManualSlotArray();
  const meta = buildMeta(world, `slot_${slotIdx + 1}`, `Campaign Slot ${slotIdx + 1}`);
  slots[slotIdx] = {
    version: 1,
    meta,
    world: cloneWorldForSave(world),
  };
  return writeManualSlotArray(slots) ? meta : null;
}

export function loadFromManualSlot(slotIdx: number): SavedCampaign | null {
  if (slotIdx < 0 || slotIdx >= MAX_MANUAL_SLOTS) return null;
  const slots = readManualSlotArray();
  return slots[slotIdx] ? normalizeSavedCampaign(slots[slotIdx]!) : null;
}

export function deleteManualSlot(slotIdx: number): boolean {
  if (slotIdx < 0 || slotIdx >= MAX_MANUAL_SLOTS) return false;
  const slots = readManualSlotArray();
  slots[slotIdx] = null;
  return writeManualSlotArray(slots);
}
