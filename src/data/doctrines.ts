import { DoctrineId, DoctrineTier, Era } from '../game/types';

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
    } else if (tier === 2) {
      out.cityDefensePct = 35;
      out.unitDefBonus = 6;
      out.cityFoodBonus = 4;
      out.cityProductionBonus = 4;
      out.friendlyHealBonus = 8;
    } else {
      out.cityDefensePct = 50;
      out.unitDefBonus = 10;
      out.cityFoodBonus = 7;
      out.cityProductionBonus = 8;
      out.friendlyHealBonus = 12;
      out.cityMaxHpBonus = 50;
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
