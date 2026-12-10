import { CityData, DoctrineId, DoctrineTier, Era, FactionState, IdeologyId } from '../game/types';

export interface DoctrineTierDef {
  tier: 1 | 2 | 3;
  unlockEra: Era;
  unlockLabel: string;
  title: string;
  summary: string;
  effects: string[];
}

export interface DoctrineDef {
  id: DoctrineId;
  name: string;
  subtitle: string;
  description: string;
  opposedTo: DoctrineId;
  accentHex: string;
  borderHex: string;
  surfaceHex: string;
  glowRgba: string;
  tiers: [DoctrineTierDef, DoctrineTierDef, DoctrineTierDef];
}

export const DOCTRINE_ORDER: DoctrineId[] = [
  'crimson_crusade',
  'arcane_ascendancy',
  'golden_mercantile',
  'iron_bastion',
];

export const DOCTRINES: Record<DoctrineId, DoctrineDef> = {
  crimson_crusade: {
    id: 'crimson_crusade',
    name: 'Crimson Crusade',
    subtitle: 'Military Offense',
    description:
      'Relentless war doctrines forge shock legions, ruthless siege batteries, and rapid conquest across Thalmorin.',
    opposedTo: 'iron_bastion',
    accentHex: '#f87171',
    borderHex: '#dc2626',
    surfaceHex: '#251115',
    glowRgba: 'rgba(220, 38, 38, 0.32)',
    tiers: [
      {
        tier: 1,
        unlockEra: 2,
        unlockLabel: 'Era II',
        title: 'Blooded Vanguard',
        summary: 'Sharpens frontline strikes and lowers recruitment costs for warbands.',
        effects: ['+12% Unit Attack', '-10% Military Unit Gold Cost'],
      },
      {
        tier: 2,
        unlockEra: 3,
        unlockLabel: 'Era III',
        title: 'Shattering Charge',
        summary: 'Amplifies flanking maneuvers, siege assaults, and battle momentum.',
        effects: [
          '+20% Unit Attack (total)',
          '+15% Flanking & Siege Damage',
          '+15 HP healed on unit kill',
        ],
      },
      {
        tier: 3,
        unlockEra: 4,
        unlockLabel: 'Era IV+',
        title: 'Warlord Hegemony',
        summary: 'Unleashes unstoppable blitzkrieg marches and lethal shock breakthroughs.',
        effects: [
          '+30% Unit Attack (total)',
          '+25% Flanking & Siege Damage',
          '+1 Military Unit Movement · +20 HP on kill',
        ],
      },
    ],
  },

  arcane_ascendancy: {
    id: 'arcane_ascendancy',
    name: 'Arcane Ascendancy',
    subtitle: 'Science & Magic',
    description:
      'Grand academies and leyline conduits accelerate technological mastery, ranged spellcraft, and Ascension.',
    opposedTo: 'golden_mercantile',
    accentHex: '#38bdf8',
    borderHex: '#0284c7',
    surfaceHex: '#0f1e2e',
    glowRgba: 'rgba(56, 189, 248, 0.30)',
    tiers: [
      {
        tier: 1,
        unlockEra: 2,
        unlockLabel: 'Era II',
        title: 'Scholastic Concord',
        summary: 'Expands civic archives and funnels arcane lore into every stronghold.',
        effects: ['+15% Kingdom Science', '+2 Science/turn per City'],
      },
      {
        tier: 2,
        unlockEra: 3,
        unlockLabel: 'Era III',
        title: 'Aether Volley',
        summary: 'Empowers ranged regiments and mystic casters with amplified leyfire.',
        effects: [
          '+25% Kingdom Science (total)',
          '+4 Science/turn per City',
          '+15% Ranged & Arcane Attack',
        ],
      },
      {
        tier: 3,
        unlockEra: 4,
        unlockLabel: 'Era IV+',
        title: 'Astral Singularity',
        summary: 'Channels realm-wide scholarship directly toward ultimate Arcane Ascension.',
        effects: [
          '+40% Kingdom Science (total)',
          '+8 Science/turn per City',
          '+25% Ranged/Arcane Attack · +20% Ascension Speed',
        ],
      },
    ],
  },

  golden_mercantile: {
    id: 'golden_mercantile',
    name: 'Golden Mercantile',
    subtitle: 'Trade & Gold Synergy',
    description:
      'Chartered merchant leagues multiply caravan & maritime yields while financing rapid infrastructure.',
    opposedTo: 'arcane_ascendancy',
    accentHex: '#fbbf24',
    borderHex: '#d97706',
    surfaceHex: '#231b0d',
    glowRgba: 'rgba(245, 158, 11, 0.32)',
    tiers: [
      {
        tier: 1,
        unlockEra: 2,
        unlockLabel: 'Era II',
        title: 'Guild Charters',
        summary: 'Enriches treasury tithes and boosts yields across every trade corridor.',
        effects: ['+15% Kingdom Gold', '+25% Trade Route Yields'],
      },
      {
        tier: 2,
        unlockEra: 3,
        unlockLabel: 'Era III',
        title: 'Sovereign Exchange',
        summary: 'Extends trade reach and underwrites civic buildings and pioneer crews.',
        effects: [
          '+25% Kingdom Gold (total)',
          '+50% Trade Route Yields',
          '+2 Trade Route Range · -15% Building & Civilian Cost',
        ],
      },
      {
        tier: 3,
        unlockEra: 4,
        unlockLabel: 'Era IV+',
        title: 'Gilded Thalassocracy',
        summary: 'Turns every trade artery into an industrial and financial powerhouse.',
        effects: [
          '+35% Kingdom Gold (total)',
          '+75% Trade Route Yields · +1 Prod/Route',
          '+3 Trade Range · -25% Building & Civilian Cost',
        ],
      },
    ],
  },

  iron_bastion: {
    id: 'iron_bastion',
    name: 'Iron Bastion',
    subtitle: 'Defense & City Growth',
    description:
      'Unbreakable fortress masonry, granary logistics, and stalwart garrisons build an enduring empire.',
    opposedTo: 'crimson_crusade',
    accentHex: '#34d399',
    borderHex: '#059669',
    surfaceHex: '#0e221b',
    glowRgba: 'rgba(16, 185, 129, 0.30)',
    tiers: [
      {
        tier: 1,
        unlockEra: 2,
        unlockLabel: 'Era II',
        title: 'Bulwark & Granary',
        summary: 'Reinforces stronghold ramparts, troop armor, and urban harvests.',
        effects: ['+20% City Wall Defense', '+3 Unit Defense', '+2 Food/turn per City'],
      },
      {
        tier: 2,
        unlockEra: 3,
        unlockLabel: 'Era III',
        title: 'Civic Masonry',
        summary: 'Adds urban production and field triage across all friendly territory.',
        effects: [
          '+35% City Defense · +6 Unit Defense',
          '+4 Food & +4 Production/turn per City',
          '+8 HP/turn Unit Healing in Friendly Territory',
        ],
      },
      {
        tier: 3,
        unlockEra: 4,
        unlockLabel: 'Era IV+',
        title: 'Citadel Eternal',
        summary: 'Transforms every stronghold into a booming, near-impregnable bastion.',
        effects: [
          '+50% City Defense · +10 Unit Defense',
          '+7 Food & +8 Production/turn per City',
          '+50 City Max HP · +12 HP/turn Territory Healing',
        ],
      },
    ],
  },
};

export function getDoctrineTierForEra(era: Era): DoctrineTier {
  if (era < 2) return 0;
  if (era === 2) return 1;
  if (era === 3) return 2;
  return 3;
}

export interface DoctrineBonuses {
  tier: DoctrineTier;
  unitAtkPct: number;
  rangedArcaneAtkPct: number;
  flankSiegePct: number;
  unitMoveBonus: number;
  unitDefBonus: number;
  killHealBonus: number;
  friendlyHealBonus: number;
  militaryCostDiscountPct: number;
  buildingCivilianDiscountPct: number;
  kingdomGoldPct: number;
  kingdomSciencePct: number;
  cityScienceBonus: number;
  cityFoodBonus: number;
  cityProductionBonus: number;
  cityDefensePct: number;
  cityMaxHpBonus: number;
  tradeYieldPct: number;
  tradeRangeBonus: number;
  tradeRouteExtraProd: number;
  ascensionSpeedPct: number;
  happinessBonus: number;
}

export function computeDoctrineBonuses(
  doctrine: DoctrineId | null | undefined,
  era: Era
): DoctrineBonuses {
  const tier = doctrine ? getDoctrineTierForEra(era) : 0;
  const out: DoctrineBonuses = {
    tier,
    unitAtkPct: 0,
    rangedArcaneAtkPct: 0,
    flankSiegePct: 0,
    unitMoveBonus: 0,
    unitDefBonus: 0,
    killHealBonus: 0,
    friendlyHealBonus: 0,
    militaryCostDiscountPct: 0,
    buildingCivilianDiscountPct: 0,
    kingdomGoldPct: 0,
    kingdomSciencePct: 0,
    cityScienceBonus: 0,
    cityFoodBonus: 0,
    cityProductionBonus: 0,
    cityDefensePct: 0,
    cityMaxHpBonus: 0,
    tradeYieldPct: 0,
    tradeRangeBonus: 0,
    tradeRouteExtraProd: 0,
    ascensionSpeedPct: 0,
    happinessBonus: 0,
  };

  if (!doctrine || tier === 0) return out;

  if (doctrine === 'crimson_crusade') {
    out.militaryCostDiscountPct = 10;
    if (tier === 1) {
      out.unitAtkPct = 12;
    } else if (tier === 2) {
      out.unitAtkPct = 20;
      out.flankSiegePct = 15;
      out.killHealBonus = 15;
    } else {
      out.unitAtkPct = 30;
      out.flankSiegePct = 25;
      out.unitMoveBonus = 1;
      out.killHealBonus = 20;
    }
  } else if (doctrine === 'arcane_ascendancy') {
    if (tier === 1) {
      out.kingdomSciencePct = 15;
      out.cityScienceBonus = 2;
    } else if (tier === 2) {
      out.kingdomSciencePct = 25;
      out.cityScienceBonus = 4;
      out.rangedArcaneAtkPct = 15;
    } else {
      out.kingdomSciencePct = 40;
      out.cityScienceBonus = 8;
      out.rangedArcaneAtkPct = 25;
      out.ascensionSpeedPct = 20;
    }
  } else if (doctrine === 'golden_mercantile') {
    if (tier === 1) {
      out.kingdomGoldPct = 15;
      out.tradeYieldPct = 25;
    } else if (tier === 2) {
      out.kingdomGoldPct = 25;
      out.tradeYieldPct = 50;
      out.tradeRangeBonus = 2;
      out.buildingCivilianDiscountPct = 15;
    } else {
      out.kingdomGoldPct = 35;
      out.tradeYieldPct = 75;
      out.tradeRangeBonus = 3;
      out.buildingCivilianDiscountPct = 25;
      out.tradeRouteExtraProd = 1;
    }
  } else if (doctrine === 'iron_bastion') {
    if (tier === 1) {
      out.cityDefensePct = 20;
      out.unitDefBonus = 3;
      out.cityFoodBonus = 2;
      out.happinessBonus = 2;
    } else if (tier === 2) {
      out.cityDefensePct = 35;
      out.unitDefBonus = 6;
      out.cityFoodBonus = 4;
      out.cityProductionBonus = 4;
      out.friendlyHealBonus = 8;
      out.happinessBonus = 4;
    } else {
      out.cityDefensePct = 50;
      out.unitDefBonus = 10;
      out.cityFoodBonus = 7;
      out.cityProductionBonus = 8;
      out.friendlyHealBonus = 12;
      out.cityMaxHpBonus = 50;
      out.happinessBonus = 6;
    }
  }

  return out;
}

export function getDoctrineAlignment(
  a: DoctrineId | null | undefined,
  b: DoctrineId | null | undefined
): 'same' | 'opposed' | 'neutral' {
  if (!a || !b) return 'neutral';
  if (a === b) return 'same';
  if (DOCTRINES[a].opposedTo === b) return 'opposed';
  return 'neutral';
}

export interface IdeologyTenetDef {
  id: string;
  name: string;
  summary: string;
  effectBadge: string;
}

export interface IdeologyDef {
  id: IdeologyId;
  name: string;
  subtitle: string;
  archetypeTag: string;
  description: string;
  accentHex: string;
  borderHex: string;
  surfaceHex: string;
  glowRgba: string;
  tenets: IdeologyTenetDef[];
}

export const IDEOLOGY_ORDER: IdeologyId[] = ['freedom', 'order', 'autocracy'];

export const IDEOLOGY_TENET_GOLD_COST = 160;
export const IDEOLOGY_BUILDING_UNLOCK_COUNT = 3;

export const IDEOLOGIES: Record<IdeologyId, IdeologyDef> = {
  freedom: {
    id: 'freedom',
    name: 'Freedom',
    subtitle: 'Sovereign Liberty',
    archetypeTag: 'Tall Empires · Culture & Great People',
    description:
      'Champions civic liberty, thriving metropolises, cultural wonders, and flourishing Golden Ages.',
    accentHex: '#38bdf8',
    borderHex: '#0284c7',
    surfaceHex: '#0d1d2d',
    glowRgba: 'rgba(56, 189, 248, 0.32)',
    tenets: [
      {
        id: 'freedom_avant_garde',
        name: 'Avant-Garde',
        summary: '+25% Golden Age point generation and -25% World Wonder construction turns.',
        effectBadge: '+25% GA & Wonder Speed',
      },
      {
        id: 'freedom_universal_suffrage',
        name: 'Universal Suffrage',
        summary: 'Reduces empire-wide Unhappiness from Population by 50%.',
        effectBadge: '-50% Pop Unhappiness',
      },
      {
        id: 'freedom_creative_expression',
        name: 'Creative Expression',
        summary: '+4 Happiness per World Wonder or Cultural building (Library, Academy, Moonwell) & +4 Science/city.',
        effectBadge: '+4 Happy/Wonder & +4 Sci',
      },
      {
        id: 'freedom_civil_society',
        name: 'Civil Society',
        summary: '+25% Gold & Science in metropolises with Population 5+ and +2 Food per city.',
        effectBadge: '+25% Tall Yields · +2 Food',
      },
    ],
  },
  order: {
    id: 'order',
    name: 'Order',
    subtitle: 'Imperial Collectivism',
    archetypeTag: 'Wide Expansion · Production & Science',
    description:
      'Mobilizes centralized industry, state academies, and frontier resettlement across sprawling realms.',
    accentHex: '#fb7185',
    borderHex: '#e11d48',
    surfaceHex: '#271019',
    glowRgba: 'rgba(225, 29, 72, 0.30)',
    tenets: [
      {
        id: 'order_socialist_realism',
        name: 'Workers’ Guilds',
        summary: '+2 Empire Happiness for every city that has constructed a civic building.',
        effectBadge: '+2 Happy / Built City',
      },
      {
        id: 'order_workers_faculties',
        name: 'Workers’ Faculties',
        summary: '+25% Science output in every city with a constructed economic or industrial building.',
        effectBadge: '+25% City Science',
      },
      {
        id: 'order_five_year_plan',
        name: 'Five-Year Plan',
        summary: '+3 Production in every owned city, lowering all recruitment & construction costs.',
        effectBadge: '+3 Prod / City',
      },
      {
        id: 'order_resettlement',
        name: 'Resettlement',
        summary: 'Newly founded cities immediately start at Population 3 (+2 extra Citizens).',
        effectBadge: 'New Cities Start Pop 3',
      },
    ],
  },
  autocracy: {
    id: 'autocracy',
    name: 'Autocracy',
    subtitle: 'Iron Hegemony',
    archetypeTag: 'Total War · Military Upkeep & Conquest',
    description:
      'Forges an unstoppable war machine with discounted armies, elite training, and ruthless shock tactics.',
    accentHex: '#c084fc',
    borderHex: '#9333ea',
    surfaceHex: '#1f122d',
    glowRgba: 'rgba(168, 85, 247, 0.32)',
    tenets: [
      {
        id: 'autocracy_mobilization',
        name: 'Total Mobilization',
        summary: '-33% Gold cost for recruiting military units and upgrading units to higher Eras.',
        effectBadge: '-33% Military & Upgrade Cost',
      },
      {
        id: 'autocracy_lightning_warfare',
        name: 'Lightning Warfare',
        summary: '+25% Combat Strength when attacking wounded enemies and +1 Movement for Cavalry.',
        effectBadge: '+25% vs Wounded · +1 Cav Move',
      },
      {
        id: 'autocracy_police_state',
        name: 'Iron Garrison',
        summary: '+2 Happiness per city with fortified walls (Defense Lv 2+) or a garrisoned combat unit.',
        effectBadge: '+2 Happy / Fortified City',
      },
      {
        id: 'autocracy_total_war',
        name: 'Total War',
        summary: 'Newly trained combat units start with +15 XP and all armies gain +15% Attack.',
        effectBadge: '+15 Start XP · +15% Atk',
      },
    ],
  },
};

export interface IdeologyBonuses {
  ideology: IdeologyId | null;
  goldenAgeGainPct: number;
  wonderSpeedPct: number;
  popUnhappinessReductionPct: number;
  wonderCulturalHappyEach: number;
  culturalCityScience: number;
  tallCityYieldPct: number;
  cityFoodBonus: number;
  buildingCityHappy: number;
  buildingCitySciencePct: number;
  cityProductionBonus: number;
  newCityBonusPop: number;
  militaryDiscountPct: number;
  woundedEnemyAtkPct: number;
  cavalryMoveBonus: number;
  garrisonCityHappy: number;
  unitStartingXp: number;
  unitAtkPct: number;
}

export function computeIdeologyBonuses(
  ideology: IdeologyId | null | undefined,
  tenets: string[] | null | undefined
): IdeologyBonuses {
  const out: IdeologyBonuses = {
    ideology: ideology ?? null,
    goldenAgeGainPct: 0,
    wonderSpeedPct: 0,
    popUnhappinessReductionPct: 0,
    wonderCulturalHappyEach: 0,
    culturalCityScience: 0,
    tallCityYieldPct: 0,
    cityFoodBonus: 0,
    buildingCityHappy: 0,
    buildingCitySciencePct: 0,
    cityProductionBonus: 0,
    newCityBonusPop: 0,
    militaryDiscountPct: 0,
    woundedEnemyAtkPct: 0,
    cavalryMoveBonus: 0,
    garrisonCityHappy: 0,
    unitStartingXp: 0,
    unitAtkPct: 0,
  };
  if (!ideology || !Array.isArray(tenets) || tenets.length === 0) return out;
  const has = (id: string) => tenets.includes(id);

  if (ideology === 'freedom') {
    if (has('freedom_avant_garde')) {
      out.goldenAgeGainPct = 25;
      out.wonderSpeedPct = 25;
    }
    if (has('freedom_universal_suffrage')) {
      out.popUnhappinessReductionPct = 50;
    }
    if (has('freedom_creative_expression')) {
      out.wonderCulturalHappyEach = 4;
      out.culturalCityScience = 4;
    }
    if (has('freedom_civil_society')) {
      out.tallCityYieldPct = 25;
      out.cityFoodBonus = 2;
    }
  } else if (ideology === 'order') {
    if (has('order_socialist_realism')) {
      out.buildingCityHappy = 2;
    }
    if (has('order_workers_faculties')) {
      out.buildingCitySciencePct = 25;
    }
    if (has('order_five_year_plan')) {
      out.cityProductionBonus = 3;
    }
    if (has('order_resettlement')) {
      out.newCityBonusPop = 2;
    }
  } else if (ideology === 'autocracy') {
    if (has('autocracy_mobilization')) {
      out.militaryDiscountPct = 33;
    }
    if (has('autocracy_lightning_warfare')) {
      out.woundedEnemyAtkPct = 25;
      out.cavalryMoveBonus = 1;
    }
    if (has('autocracy_police_state')) {
      out.garrisonCityHappy = 2;
    }
    if (has('autocracy_total_war')) {
      out.unitStartingXp = 15;
      out.unitAtkPct = 15;
    }
  }

  return out;
}

export function getIdeologyAlignment(
  a: IdeologyId | null | undefined,
  b: IdeologyId | null | undefined
): 'same' | 'different' | 'neutral' {
  if (!a || !b) return 'neutral';
  return a === b ? 'same' : 'different';
}

export function getFactionBuiltCityCount(cities: CityData[], factionId: FactionState['id']): number {
  return cities.filter((c) => c.owner === factionId && c.building !== null).length;
}

export function canFactionUnlockIdeology(
  fState: FactionState | null | undefined,
  cities: CityData[]
): { unlocked: boolean; builtCount: number; reason: string } {
  if (!fState) {
    return { unlocked: false, builtCount: 0, reason: 'Invalid realm' };
  }
  const builtCount = getFactionBuiltCityCount(cities, fState.id);
  const unlocked = fState.era >= 3 || builtCount >= IDEOLOGY_BUILDING_UNLOCK_COUNT;
  return {
    unlocked,
    builtCount,
    reason: unlocked
      ? 'Ideology Unlocked'
      : `Reach Era III or construct ${IDEOLOGY_BUILDING_UNLOCK_COUNT} City Buildings (${builtCount}/${IDEOLOGY_BUILDING_UNLOCK_COUNT})`,
  };
}

export function getIdeologySlotCapForFaction(
  fState: FactionState,
  isFirstAdopter: boolean
): number {
  let cap = 1 + (isFirstAdopter ? 1 : 0);
  if (fState.era >= 4) cap += 1;
  if (fState.era >= 5) cap += 1;
  return Math.min(4, cap);
}
