import { Era } from '../game/types';

export type WonderId =
  | 'sunstone_monolith'
  | 'grand_colosseum'
  | 'golden_bazaar'
  | 'aether_spire'
  | 'crown_of_thalmorin';

export interface WonderDef {
  id: WonderId;
  era: Era;
  requiredTechId: string;
  name: string;
  tagline: string;
  goldCost: number;
  buildTurns: number;
  scoreBonus: number;
  accentColor: string;
  flatGoldPerTurn: number;
  flatSciencePerTurn: number;
  foodAllCities: number;
  goldIncomeMult: number;
  scienceIncomeMult: number;
  tradeGoldMult: number;
  unitAttackMult: number;
  unitDefenseFlat: number;
  unitDefenseMult: number;
  sightBonus: number;
  effectsSummary: string[];
}

export const WORLD_WONDERS: WonderDef[] = [
  {
    id: 'sunstone_monolith',
    era: 1,
    requiredTechId: 't_e1_heritage',
    name: 'Sunstone Monolith',
    tagline: 'Ancient solar obelisk anchoring dawn-age arcane scholarship',
    goldCost: 180,
    buildTurns: 3,
    scoreBonus: 150,
    accentColor: '#f59e0b',
    flatGoldPerTurn: 8,
    flatSciencePerTurn: 6,
    foodAllCities: 1,
    goldIncomeMult: 0,
    scienceIncomeMult: 0,
    tradeGoldMult: 0,
    unitAttackMult: 0,
    unitDefenseFlat: 0,
    unitDefenseMult: 0,
    sightBonus: 0,
    effectsSummary: [
      '+8 Gold/t & +6 Science/t',
      '+1 Food/t in every owned city',
      '+150 Victory Score',
    ],
  },
  {
    id: 'grand_colosseum',
    era: 2,
    requiredTechId: 't_e2_siege',
    name: 'Grand Colosseum',
    tagline: 'Monumental arena forging fearless champions & civic morale',
    goldCost: 260,
    buildTurns: 3,
    scoreBonus: 180,
    accentColor: '#ef4444',
    flatGoldPerTurn: 0,
    flatSciencePerTurn: 0,
    foodAllCities: 2,
    goldIncomeMult: 0,
    scienceIncomeMult: 0,
    tradeGoldMult: 0,
    unitAttackMult: 0.15,
    unitDefenseFlat: 2,
    unitDefenseMult: 0,
    sightBonus: 0,
    effectsSummary: [
      '+15% Attack & +2 Defense for all units',
      '+2 Food/t in every owned city',
      '+180 Victory Score',
    ],
  },
  {
    id: 'golden_bazaar',
    era: 3,
    requiredTechId: 't_e3_economy',
    name: 'Golden Bazaar',
    tagline: 'Sovereign emporium linking every caravan & sea lane of the realm',
    goldCost: 340,
    buildTurns: 4,
    scoreBonus: 200,
    accentColor: '#eab308',
    flatGoldPerTurn: 18,
    flatSciencePerTurn: 0,
    foodAllCities: 0,
    goldIncomeMult: 0.25,
    scienceIncomeMult: 0,
    tradeGoldMult: 0.35,
    unitAttackMult: 0,
    unitDefenseFlat: 0,
    unitDefenseMult: 0,
    sightBonus: 0,
    effectsSummary: [
      '+25% Kingdom Gold Income & +18 Gold/t',
      '+35% Trade Route Gold yields',
      '+200 Victory Score',
    ],
  },
  {
    id: 'aether_spire',
    era: 4,
    requiredTechId: 't_e4_economy',
    name: 'Aether Spire',
    tagline: 'Astral observatory piercing the veil with arcana and far-sight',
    goldCost: 420,
    buildTurns: 4,
    scoreBonus: 220,
    accentColor: '#38bdf8',
    flatGoldPerTurn: 0,
    flatSciencePerTurn: 18,
    foodAllCities: 0,
    goldIncomeMult: 0,
    scienceIncomeMult: 0.35,
    tradeGoldMult: 0,
    unitAttackMult: 0,
    unitDefenseFlat: 0,
    unitDefenseMult: 0,
    sightBonus: 1,
    effectsSummary: [
      '+35% Kingdom Science & +18 Science/t',
      '+1 Sight Range for all units & cities',
      '+220 Victory Score',
    ],
  },
  {
    id: 'crown_of_thalmorin',
    era: 5,
    requiredTechId: 't_e5_heritage',
    name: 'Crown of Thalmorin',
    tagline: 'Supreme bastion uniting imperial might, wisdom, and prosperity',
    goldCost: 540,
    buildTurns: 5,
    scoreBonus: 300,
    accentColor: '#a855f7',
    flatGoldPerTurn: 25,
    flatSciencePerTurn: 25,
    foodAllCities: 2,
    goldIncomeMult: 0.15,
    scienceIncomeMult: 0.15,
    tradeGoldMult: 0,
    unitAttackMult: 0.2,
    unitDefenseFlat: 0,
    unitDefenseMult: 0.2,
    sightBonus: 0,
    effectsSummary: [
      '+20% Attack & +20% Defense for all units',
      '+25 Gold/t, +25 Science/t & +15% Yields',
      '+300 Victory Score',
    ],
  },
];

export const WONDER_BY_ID: Record<WonderId, WonderDef> = WORLD_WONDERS.reduce(
  (acc, w) => {
    acc[w.id] = w;
    return acc;
  },
  {} as Record<WonderId, WonderDef>
);

export function getWonderForEra(era: Era): WonderDef {
  return WORLD_WONDERS.find((w) => w.era === era) ?? WORLD_WONDERS[0];
}

export function getWondersForTech(techId: string): WonderDef[] {
  return WORLD_WONDERS.filter((w) => w.requiredTechId === techId);
}

export function getWonderForTech(techId: string): WonderDef | null {
  return WORLD_WONDERS.find((w) => w.requiredTechId === techId) ?? null;
}
