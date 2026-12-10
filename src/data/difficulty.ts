import { DifficultyTier, UnitSlot } from '../game/types';

export interface DifficultyConfig {
  id: DifficultyTier;
  name: string;
  subtitle: string;
  aiYieldMult: number;
  aiYieldPct: number;
  aiCombatPct: number;
  extraAiBuilders: number;
  extraAiSettlers: number;
  extraAiMilitary: UnitSlot[];
  startingSummary: string;
  accentHex: string;
  borderHex: string;
  surfaceHex: string;
}

export const DIFFICULTY_CONFIGS: Record<DifficultyTier, DifficultyConfig> = {
  squire: {
    id: 'squire',
    name: 'Squire',
    subtitle: 'Story & Exploration',
    aiYieldMult: 0.8,
    aiYieldPct: 80,
    aiCombatPct: 0,
    extraAiBuilders: 0,
    extraAiSettlers: 0,
    extraAiMilitary: [],
    startingSummary: 'Standard starting forces',
    accentHex: '#6ee7b7',
    borderHex: '#10b981',
    surfaceHex: '#0d2219',
  },
  knight: {
    id: 'knight',
    name: 'Knight',
    subtitle: 'Balanced Standard',
    aiYieldMult: 1.0,
    aiYieldPct: 100,
    aiCombatPct: 0,
    extraAiBuilders: 0,
    extraAiSettlers: 0,
    extraAiMilitary: [],
    startingSummary: 'Standard starting forces',
    accentHex: '#e2be73',
    borderHex: '#c59b49',
    surfaceHex: '#1d1810',
  },
  warlord: {
    id: 'warlord',
    name: 'Warlord',
    subtitle: 'Tactical Challenge',
    aiYieldMult: 1.3,
    aiYieldPct: 130,
    aiCombatPct: 10,
    extraAiBuilders: 1,
    extraAiSettlers: 0,
    extraAiMilitary: [],
    startingSummary: 'AI starts with +1 Builder',
    accentHex: '#fb923c',
    borderHex: '#ea580c',
    surfaceHex: '#27150d',
  },
  emperor: {
    id: 'emperor',
    name: 'Emperor',
    subtitle: 'Grand Conquest',
    aiYieldMult: 1.6,
    aiYieldPct: 160,
    aiCombatPct: 20,
    extraAiBuilders: 0,
    extraAiSettlers: 1,
    extraAiMilitary: ['melee', 'ranged'],
    startingSummary: 'AI starts with +1 Settler & +2 Troops',
    accentHex: '#f87171',
    borderHex: '#dc2626',
    surfaceHex: '#2a1114',
  },
};

export const DIFFICULTY_LIST: DifficultyConfig[] = [
  DIFFICULTY_CONFIGS.squire,
  DIFFICULTY_CONFIGS.knight,
  DIFFICULTY_CONFIGS.warlord,
  DIFFICULTY_CONFIGS.emperor,
];

export function getDifficultyConfig(tier?: DifficultyTier | null): DifficultyConfig {
  if (tier && DIFFICULTY_CONFIGS[tier]) {
    return DIFFICULTY_CONFIGS[tier];
  }
  return DIFFICULTY_CONFIGS.knight;
}
