import {
  CityBuildingId,
  Era,
  FactionId,
  TechRow,
  UnitBlueprint,
  UnitProgressionTier,
  UnitSlot,
  WonderId,
} from '../game/types';

export interface UnitProgressionTierDef {
  tier: UnitProgressionTier;
  roman: 'I' | 'II' | 'III';
  label: string;
  techErasLabel: string;
}

export const UNIT_PROGRESSION_TIERS: Record<UnitProgressionTier, UnitProgressionTierDef> = {
  1: {
    tier: 1,
    roman: 'I',
    label: 'Ancient / Feudal',
    techErasLabel: 'Era I',
  },
  2: {
    tier: 2,
    roman: 'II',
    label: 'Arcane / Steel',
    techErasLabel: 'Eras II–III',
  },
  3: {
    tier: 3,
    roman: 'III',
    label: 'Mythic / Industrial',
    techErasLabel: 'Eras IV–V',
  },
};

export function getUnitProgressionTier(era: Era): UnitProgressionTierDef {
  if (era <= 1) return UNIT_PROGRESSION_TIERS[1];
  if (era <= 3) return UNIT_PROGRESSION_TIERS[2];
  return UNIT_PROGRESSION_TIERS[3];
}

export interface CityBuildingDef {
  id: CityBuildingId;
  name: string;
  cost: number;
  goldPerTurn: number;
  sciencePerTurn: number;
  goldPctBonus?: number;
  cityDefensePct?: number;
  summary: string;
  unlockedByTechId: string;
  uniqueFaction?: FactionId;
}

export interface TechNodeEffect {
  unlocksSlot?: UnitSlot;
  unlocksEraUnit?: Era;
  unlocksBuilding?: CityBuildingId;
  unlocksUniqueUnit?: boolean;
  unlocksBridgeBuilding?: boolean;
  unlocksWaterEmbarkation?: boolean;
  unlocksMountainTraversal?: boolean;
  fastTerrain?: boolean;
  ignoreAllTerrain?: boolean;
  meleeAtkPct?: number;
  meleeDefBonus?: number;
  cavalryAtkPct?: number;
  cavalryMoveBonus?: number;
  allGroundMoveBonus?: number;
  rangedAtkPct?: number;
  rangedRangeBonus?: number;
  siegeAtkPct?: number;
  cityDefensePct?: number;
  cityMaxHpBonus?: number;
  goldPerTurnBonus?: number;
  sciencePerTurnBonus?: number;
  turnHealBonus?: number;
  unlocksAscensionProject?: boolean;
  unlocksWonder?: WonderId;
}

export interface TechNodeDef {
  id: string;
  era: Era;
  row: TechRow;
  rowLabel: string;
  name: string;
  description: string;
  scienceCost: number;
  requires: string[];
  iconKey:
    | 'infantry'
    | 'cavalry'
    | 'ranged'
    | 'siege'
    | 'economy'
    | 'logistics'
    | 'heritage';
  effectSummary: string[];
  effect: TechNodeEffect;
  factionVariants?: Record<
    FactionId,
    {
      name: string;
      description: string;
      effectSummary: string[];
      unlocksBuilding?: CityBuildingId;
    }
  >;
}

export const TECH_ROW_LABELS: Record<TechRow, string> = {
  1: 'Infantry & Armor',
  2: 'Cavalry & Mobility',
  3: 'Ranged & Arcana',
  4: 'Siege & Fortification',
  5: 'Commerce & Science',
  6: 'Navigation & Logistics',
  7: 'Faction Heritage',
};

export const CITY_BUILDINGS: Record<CityBuildingId, CityBuildingDef> = {
  market: {
    id: 'market',
    name: 'Market',
    cost: 65,
    goldPerTurn: 12,
    sciencePerTurn: 0,
    summary: '+12 Gold/t from local trade.',
    unlockedByTechId: 't_e1_economy',
  },
  library: {
    id: 'library',
    name: 'Library',
    cost: 85,
    goldPerTurn: 0,
    sciencePerTurn: 12,
    summary: '+12 Science/t from scholarly archives.',
    unlockedByTechId: 't_e2_economy',
  },
  bank: {
    id: 'bank',
    name: 'Bank',
    cost: 125,
    goldPerTurn: 22,
    sciencePerTurn: 6,
    summary: '+22 Gold/t and +6 Science/t.',
    unlockedByTechId: 't_e3_economy',
  },
  academy: {
    id: 'academy',
    name: 'Academy',
    cost: 160,
    goldPerTurn: 10,
    sciencePerTurn: 24,
    summary: '+24 Science/t and +10 Gold/t.',
    unlockedByTechId: 't_e4_economy',
  },
  grand_foundry: {
    id: 'grand_foundry',
    name: 'Grand Foundry',
    cost: 210,
    goldPerTurn: 30,
    sciencePerTurn: 20,
    cityDefensePct: 15,
    summary: '+30 Gold/t, +20 Science/t, and +15% City Defense.',
    unlockedByTechId: 't_e5_economy',
  },

  // Unique Faction Buildings (unlocked in Era 2 Row 7)
  grand_citadel: {
    id: 'grand_citadel',
    name: 'Grand Citadel',
    cost: 110,
    goldPerTurn: 10,
    sciencePerTurn: 6,
    goldPctBonus: 25,
    summary: '+25% City Gold output and +1 starting Veterancy rank for units recruited here.',
    unlockedByTechId: 't_e2_heritage',
    uniqueFaction: 'terran',
  },
  deep_runeforge: {
    id: 'deep_runeforge',
    name: 'Deep Runeforge',
    cost: 110,
    goldPerTurn: 18,
    sciencePerTurn: 8,
    summary: '+18 Gold/t (+8 extra near Mountains) and +25% Siege damage near mountains.',
    unlockedByTechId: 't_e2_heritage',
    uniqueFaction: 'ironforge',
  },
  spawning_hive: {
    id: 'spawning_hive',
    name: 'Spawning Hive',
    cost: 110,
    goldPerTurn: 8,
    sciencePerTurn: 8,
    summary: '-25% unit Gold cost here and +10 HP/turn regeneration for nearby Hive units.',
    unlockedByTechId: 't_e2_heritage',
    uniqueFaction: 'devourer',
  },
  moonwell_sanctuary: {
    id: 'moonwell_sanctuary',
    name: 'Moonwell Sanctuary',
    cost: 110,
    goldPerTurn: 6,
    sciencePerTurn: 18,
    summary: '+18 Science/t and +5 Forest stealth defense for Sylvan units.',
    unlockedByTechId: 't_e2_heritage',
    uniqueFaction: 'sylvan',
  },
  soul_ossuary: {
    id: 'soul_ossuary',
    name: 'Soul Ossuary',
    cost: 110,
    goldPerTurn: 8,
    sciencePerTurn: 12,
    summary: '+12 Science/t and harvests +12 Gold & +10 Science whenever units die within 3 hexes.',
    unlockedByTechId: 't_e2_heritage',
    uniqueFaction: 'necropolis',
  },
  magma_altar: {
    id: 'magma_altar',
    name: 'Magma Altar',
    cost: 110,
    goldPerTurn: 12,
    sciencePerTurn: 8,
    summary: '+12 Gold/t and +20% Attack for units trained in this city.',
    unlockedByTechId: 't_e2_heritage',
    uniqueFaction: 'draconic',
  },
};

export const FACTION_UNIQUE_UNITS: Record<FactionId, UnitBlueprint> = {
  terran: {
    slot: 'unique',
    name: 'Royal Paladin',
    roleLabel: 'Aura Champion',
    isRanged: false,
    maxHp: 215,
    attack: 62,
    defense: 28,
    range: 1,
    move: 3,
    cost: 130,
    attackVisual: 'sword',
    silhouette: 'terran_paladin',
    isUnique: true,
    healAura: 10,
  },
  ironforge: {
    slot: 'unique',
    name: 'Ironbreaker Golem',
    roleLabel: 'Runic Bulwark',
    isRanged: false,
    maxHp: 265,
    attack: 58,
    defense: 40,
    range: 1,
    move: 2,
    cost: 140,
    attackVisual: 'sword',
    silhouette: 'dwarf_golem',
    isUnique: true,
    rangedResist: 0.5,
  },
  devourer: {
    slot: 'unique',
    name: 'Brood Queen',
    roleLabel: 'Swarm Matriarch',
    isRanged: true,
    maxHp: 195,
    attack: 60,
    defense: 22,
    range: 2,
    move: 4,
    cost: 120,
    attackVisual: 'acid',
    silhouette: 'hive_queen',
    flying: true,
    isUnique: true,
    activeAbility: 'spawn_broodling',
    abilityCooldown: 3,
  },
  sylvan: {
    slot: 'unique',
    name: 'Arcane Dryad',
    roleLabel: 'Eldritch Binder',
    isRanged: true,
    maxHp: 175,
    attack: 64,
    defense: 20,
    range: 3,
    move: 3,
    cost: 130,
    attackVisual: 'arcane',
    silhouette: 'sylvan_archmage',
    isUnique: true,
    armorPierce: 0.5,
    rootsTarget: true,
  },
  necropolis: {
    slot: 'unique',
    name: 'Banshee Wraith',
    roleLabel: 'Phantom Stalker',
    isRanged: true,
    maxHp: 170,
    attack: 65,
    defense: 20,
    range: 2,
    move: 4,
    cost: 125,
    attackVisual: 'necrotic',
    silhouette: 'necro_banshee',
    flying: true,
    isUnique: true,
    ignoresTerrain: true,
  },
  draconic: {
    slot: 'unique',
    name: 'Elder Dragon',
    roleLabel: 'Inferno Sovereign',
    isRanged: true,
    maxHp: 260,
    attack: 74,
    defense: 28,
    range: 2,
    move: 4,
    cost: 175,
    attackVisual: 'fire',
    silhouette: 'drake_fire',
    flying: true,
    isUnique: true,
    aoeSplash: 0.5,
  },
};

export const TECH_TREE_NODES: TechNodeDef[] = [
  // ================= ERA 1 (7 Nodes) =================
  {
    id: 't_e1_infantry',
    era: 1,
    row: 1,
    rowLabel: TECH_ROW_LABELS[1],
    name: 'Iron Forging',
    description: 'Tempered steel shields and heavy infantry drills strengthen frontline legions.',
    scienceCost: 35,
    requires: [],
    iconKey: 'infantry',
    effectSummary: ['+12% Melee Attack', '+3 Melee Defense'],
    effect: { meleeAtkPct: 12, meleeDefBonus: 3 },
  },
  {
    id: 't_e1_cavalry',
    era: 1,
    row: 2,
    rowLabel: TECH_ROW_LABELS[2],
    name: 'Stirrups & Saddles',
    description: 'Heavy war-saddles enable decisive flanking charges across open plains.',
    scienceCost: 40,
    requires: [],
    iconKey: 'cavalry',
    effectSummary: ['Unlocks Era I Cavalry', '+12% Cavalry Attack'],
    effect: { unlocksSlot: 'cavalry', unlocksEraUnit: 1, cavalryAtkPct: 12 },
  },
  {
    id: 't_e1_ranged',
    era: 1,
    row: 3,
    rowLabel: TECH_ROW_LABELS[3],
    name: 'Fletching & Runes',
    description: 'Balanced shafts and etched sights sharpen volley accuracy.',
    scienceCost: 35,
    requires: [],
    iconKey: 'ranged',
    effectSummary: ['+12% Ranged Attack'],
    effect: { rangedAtkPct: 12 },
  },
  {
    id: 't_e1_siege',
    era: 1,
    row: 4,
    rowLabel: TECH_ROW_LABELS[4],
    name: 'Timber Siegecraft',
    description: 'Counterweight engines and stone-reinforced ramparts break fortified holds.',
    scienceCost: 45,
    requires: [],
    iconKey: 'siege',
    effectSummary: ['Unlocks Era I Siege', '+12% City Defense'],
    effect: { unlocksSlot: 'siege', unlocksEraUnit: 1, cityDefensePct: 12 },
  },
  {
    id: 't_e1_economy',
    era: 1,
    row: 5,
    rowLabel: TECH_ROW_LABELS[5],
    name: 'Currency & Markets',
    description: 'Standardized coinage and guild halls turn frontier towns into trade hubs.',
    scienceCost: 35,
    requires: [],
    iconKey: 'economy',
    effectSummary: ['Unlocks Market Building (+12 Gold/t)', '+5 Kingdom Gold/t'],
    effect: { unlocksBuilding: 'market', goldPerTurnBonus: 5 },
  },
  {
    id: 't_e1_logistics',
    era: 1,
    row: 6,
    rowLabel: TECH_ROW_LABELS[6],
    name: 'Bridge Engineering',
    description: 'Pioneers span rivers with timber-and-stone causeways.',
    scienceCost: 40,
    requires: [],
    iconKey: 'logistics',
    effectSummary: ['Unlocks Bridge Building on adjacent water hexes'],
    effect: { unlocksBridgeBuilding: true },
  },
  {
    id: 't_e1_heritage',
    era: 1,
    row: 7,
    rowLabel: TECH_ROW_LABELS[7],
    name: 'Ancestral Doctrine',
    description: 'Awaken your faction’s ancient traditions and scholarly orders.',
    scienceCost: 40,
    requires: [],
    iconKey: 'heritage',
    effectSummary: ['Unlocks Wonder: Sunstone Monolith', '+6 Gold/t & +6 Science/t'],
    effect: { goldPerTurnBonus: 6, sciencePerTurnBonus: 6, unlocksWonder: 'sunstone_monolith' },
    factionVariants: {
      terran: {
        name: 'Imperial Charter',
        description: 'Royal decrees unify tax collectors and garrison captains.',
        effectSummary: ['Unlocks Wonder: Sunstone Monolith', '+8 Gold/t & +5 Science/t'],
      },
      ironforge: {
        name: 'Clan Runelore',
        description: 'Runesmiths carve enduring wards into mountain holds.',
        effectSummary: ['Unlocks Wonder: Sunstone Monolith', '+6 Gold/t & +6 Science/t'],
      },
      devourer: {
        name: 'Synaptic Awakening',
        description: 'The Overmind accelerates brood adaptation.',
        effectSummary: ['Unlocks Wonder: Sunstone Monolith', '+6 Gold/t & +6 Science/t'],
      },
      sylvan: {
        name: 'Starlight Groves',
        description: 'Ancient elders attune forest shrines to the arcane weave.',
        effectSummary: ['Unlocks Wonder: Sunstone Monolith', '+4 Gold/t & +8 Science/t'],
      },
      necropolis: {
        name: 'Covenant of Ash',
        description: 'Bound liches catalog forgotten tombs and soul-ledgers.',
        effectSummary: ['Unlocks Wonder: Sunstone Monolith', '+5 Gold/t & +7 Science/t'],
      },
      draconic: {
        name: 'Wyrmblood Pact',
        description: 'Tribute tithes feed the dragonflight forges.',
        effectSummary: ['Unlocks Wonder: Sunstone Monolith', '+8 Gold/t & +5 Science/t'],
      },
    },
  },

  // ================= ERA 2 (7 Nodes) =================
  {
    id: 't_e2_infantry',
    era: 2,
    row: 1,
    rowLabel: TECH_ROW_LABELS[1],
    name: 'Plate & Halberd',
    description: 'Interlocking steel harnesses and polearms advance your kingdom to Era II.',
    scienceCost: 75,
    requires: ['t_e1_infantry'],
    iconKey: 'infantry',
    effectSummary: ['Unlocks Era II Melee/Vanguard', '+15% Melee Attack', '+3 Defense'],
    effect: { unlocksEraUnit: 2, meleeAtkPct: 15, meleeDefBonus: 3 },
  },
  {
    id: 't_e2_cavalry',
    era: 2,
    row: 2,
    rowLabel: TECH_ROW_LABELS[2],
    name: 'Shock Lances',
    description: 'Armored destriers shatter pike formations on impact.',
    scienceCost: 80,
    requires: ['t_e1_cavalry'],
    iconKey: 'cavalry',
    effectSummary: ['Unlocks Era II Cavalry', '+15% Cavalry Attack'],
    effect: { unlocksEraUnit: 2, cavalryAtkPct: 15 },
  },
  {
    id: 't_e2_ranged',
    era: 2,
    row: 3,
    rowLabel: TECH_ROW_LABELS[3],
    name: 'Blackpowder & Weave',
    description: 'Matchlocks and channeled runecasting pierce heavy shields.',
    scienceCost: 80,
    requires: ['t_e1_ranged'],
    iconKey: 'ranged',
    effectSummary: ['Unlocks Era II Ranged/Caster', '+15% Ranged Attack'],
    effect: { unlocksEraUnit: 2, rangedAtkPct: 15 },
  },
  {
    id: 't_e2_siege',
    era: 2,
    row: 4,
    rowLabel: TECH_ROW_LABELS[4],
    name: 'Bastion Masonry',
    description: 'Star-fortress curtains and bronze siege batteries reshape siege warfare.',
    scienceCost: 85,
    requires: ['t_e1_siege'],
    iconKey: 'siege',
    effectSummary: [
      'Unlocks Era II Siege',
      'Unlocks Wonder: Grand Colosseum',
      '+25 City Max HP',
      '+15% Siege Damage',
    ],
    effect: {
      unlocksEraUnit: 2,
      cityMaxHpBonus: 25,
      siegeAtkPct: 15,
      unlocksWonder: 'grand_colosseum',
    },
  },
  {
    id: 't_e2_economy',
    era: 2,
    row: 5,
    rowLabel: TECH_ROW_LABELS[5],
    name: 'Scholastic Libraries',
    description: 'Civic archives multiply kingdom-wide research output.',
    scienceCost: 75,
    requires: ['t_e1_economy'],
    iconKey: 'economy',
    effectSummary: ['Unlocks Library Building (+12 Science/t)', '+6 Kingdom Science/t'],
    effect: { unlocksBuilding: 'library', sciencePerTurnBonus: 6 },
  },
  {
    id: 't_e2_logistics',
    era: 2,
    row: 6,
    rowLabel: TECH_ROW_LABELS[6],
    name: 'Coastal Embarkation',
    description: 'Shallow-draft barges allow armies to cross lakes and rivers without bridges.',
    scienceCost: 85,
    requires: ['t_e1_logistics'],
    iconKey: 'logistics',
    effectSummary: ['Unlocks Shallow-Water Embarkation for all ground units'],
    effect: { unlocksWaterEmbarkation: true },
  },
  {
    id: 't_e2_heritage',
    era: 2,
    row: 7,
    rowLabel: TECH_ROW_LABELS[7],
    name: 'Unique Sanctum',
    description: 'Construct your faction’s signature monument inside owned cities.',
    scienceCost: 90,
    requires: ['t_e1_heritage', 't_e1_economy'],
    iconKey: 'heritage',
    effectSummary: ['Unlocks Unique Faction Building'],
    effect: {},
    factionVariants: {
      terran: {
        name: 'Grand Citadel Charter',
        description: 'Unlocks Grand Citadel (+25% Gold, +1 starting unit rank).',
        effectSummary: ['Unlocks Building: Grand Citadel'],
        unlocksBuilding: 'grand_citadel',
      },
      ironforge: {
        name: 'Deep Runeforge Rite',
        description: 'Unlocks Deep Runeforge (+Gold & +25% Siege damage near mountains).',
        effectSummary: ['Unlocks Building: Deep Runeforge'],
        unlocksBuilding: 'deep_runeforge',
      },
      devourer: {
        name: 'Spawning Hive Evolution',
        description: 'Unlocks Spawning Hive (-25% unit Gold cost, +10 regen/t).',
        effectSummary: ['Unlocks Building: Spawning Hive'],
        unlocksBuilding: 'spawning_hive',
      },
      sylvan: {
        name: 'Moonwell Sanctuary',
        description: 'Unlocks Moonwell Sanctuary (+18 Science/t, Forest stealth defense).',
        effectSummary: ['Unlocks Building: Moonwell Sanctuary'],
        unlocksBuilding: 'moonwell_sanctuary',
      },
      necropolis: {
        name: 'Soul Ossuary Rite',
        description: 'Unlocks Soul Ossuary (harvests Gold & Science when nearby units die).',
        effectSummary: ['Unlocks Building: Soul Ossuary'],
        unlocksBuilding: 'soul_ossuary',
      },
      draconic: {
        name: 'Magma Altar Consecration',
        description: 'Unlocks Magma Altar (+20% Attack for units trained here).',
        effectSummary: ['Unlocks Building: Magma Altar'],
        unlocksBuilding: 'magma_altar',
      },
    },
  },

  // ================= ERA 3 (7 Nodes) =================
  {
    id: 't_e3_infantry',
    era: 3,
    row: 1,
    rowLabel: TECH_ROW_LABELS[1],
    name: 'Steam-Forged Plate',
    description: 'Heavy steam-driven armor carries vanguard troops through lethal crossfire.',
    scienceCost: 135,
    requires: ['t_e2_infantry'],
    iconKey: 'infantry',
    effectSummary: ['Unlocks Era III Melee/Armor', '+15% Melee Attack', '+3 Defense'],
    effect: { unlocksEraUnit: 3, meleeAtkPct: 15, meleeDefBonus: 3 },
  },
  {
    id: 't_e3_cavalry',
    era: 3,
    row: 2,
    rowLabel: TECH_ROW_LABELS[2],
    name: 'Dragoons & Barding',
    description: 'Rapid outriders outmaneuver artillery lines across the battlefield.',
    scienceCost: 140,
    requires: ['t_e2_cavalry'],
    iconKey: 'cavalry',
    effectSummary: ['+1 Cavalry Movement', '+15% Cavalry Attack'],
    effect: { unlocksEraUnit: 3, cavalryMoveBonus: 1, cavalryAtkPct: 15 },
  },
  {
    id: 't_e3_ranged',
    era: 3,
    row: 3,
    rowLabel: TECH_ROW_LABELS[3],
    name: 'Rifling & Prisms',
    description: 'Precision barrels and crystal lenses extend lethal firing lines.',
    scienceCost: 140,
    requires: ['t_e2_ranged'],
    iconKey: 'ranged',
    effectSummary: ['Unlocks Era III Ranged', '+15% Ranged Attack'],
    effect: { unlocksEraUnit: 3, rangedAtkPct: 15 },
  },
  {
    id: 't_e3_siege',
    era: 3,
    row: 4,
    rowLabel: TECH_ROW_LABELS[4],
    name: 'Ironclad Batteries',
    description: 'Heavy bombard carriages and skyships crush entrenched strongholds.',
    scienceCost: 150,
    requires: ['t_e2_siege', 't_e2_ranged'],
    iconKey: 'siege',
    effectSummary: ['Unlocks Era III Siege', '+25 City Max HP', '+20% Siege Damage'],
    effect: { unlocksEraUnit: 3, cityMaxHpBonus: 25, siegeAtkPct: 20 },
  },
  {
    id: 't_e3_economy',
    era: 3,
    row: 5,
    rowLabel: TECH_ROW_LABELS[5],
    name: 'Chartered Banking',
    description: 'National banks finance standing armies and advanced research.',
    scienceCost: 135,
    requires: ['t_e2_economy'],
    iconKey: 'economy',
    effectSummary: [
      'Unlocks Bank Building (+22 Gold/t, +6 Sci/t)',
      'Unlocks Wonder: Golden Bazaar',
      '+10 Kingdom Gold/t',
    ],
    effect: { unlocksBuilding: 'bank', goldPerTurnBonus: 10, unlocksWonder: 'golden_bazaar' },
  },
  {
    id: 't_e3_logistics',
    era: 3,
    row: 6,
    rowLabel: TECH_ROW_LABELS[6],
    name: 'Alpine Passages',
    description: 'Surveyed switchbacks and mountaineer gear open high peaks to all forces.',
    scienceCost: 145,
    requires: ['t_e2_logistics'],
    iconKey: 'logistics',
    effectSummary: ['Unlocks Mountain Traversal for all ground units'],
    effect: { unlocksMountainTraversal: true },
  },
  {
    id: 't_e3_heritage',
    era: 3,
    row: 7,
    rowLabel: TECH_ROW_LABELS[7],
    name: 'Paragon Awakening',
    description: 'Summon your faction’s legendary Unique Unit onto the field of battle.',
    scienceCost: 160,
    requires: ['t_e2_heritage'],
    iconKey: 'heritage',
    effectSummary: ['Unlocks Unique Faction Unit'],
    effect: { unlocksUniqueUnit: true },
    factionVariants: {
      terran: {
        name: 'Order of the Royal Paladin',
        description: 'Unlocks Royal Paladin (heals adjacent allies +10 HP at turn start).',
        effectSummary: ['Unlocks Unique Unit: Royal Paladin'],
      },
      ironforge: {
        name: 'Awaken Ironbreaker Golem',
        description: 'Unlocks Ironbreaker Golem (massive armor, 50% reduced damage from Ranged attacks).',
        effectSummary: ['Unlocks Unique Unit: Ironbreaker Golem'],
      },
      devourer: {
        name: 'Brood Queen Genesis',
        description: 'Unlocks Brood Queen ("Spawn Broodling" every 3 turns to summon a Melee swarm unit).',
        effectSummary: ['Unlocks Unique Unit: Brood Queen'],
      },
      sylvan: {
        name: 'Dryad Binding',
        description: 'Unlocks Arcane Dryad (ignores 50% defense & applies 1-turn Root).',
        effectSummary: ['Unlocks Unique Unit: Arcane Dryad'],
      },
      necropolis: {
        name: 'Banshee Manifestation',
        description: 'Unlocks Banshee Wraith (ignores terrain penalties; crosses mountains & water freely).',
        effectSummary: ['Unlocks Unique Unit: Banshee Wraith'],
      },
      draconic: {
        name: 'Elder Dragon Flight',
        description: 'Unlocks Elder Dragon (attacks deal 50% splash fire damage to adjacent enemies).',
        effectSummary: ['Unlocks Unique Unit: Elder Dragon'],
      },
    },
  },

  // ================= ERA 4 (7 Nodes) =================
  {
    id: 't_e4_infantry',
    era: 4,
    row: 1,
    rowLabel: TECH_ROW_LABELS[1],
    name: 'Composite Plating',
    description: 'Layered alloys and heavy battle armor dominate the modern front.',
    scienceCost: 205,
    requires: ['t_e3_infantry'],
    iconKey: 'infantry',
    effectSummary: ['Unlocks Era IV Melee/Armor', '+15% Melee Attack', '+4 Defense'],
    effect: { unlocksEraUnit: 4, meleeAtkPct: 15, meleeDefBonus: 4 },
  },
  {
    id: 't_e4_cavalry',
    era: 4,
    row: 2,
    rowLabel: TECH_ROW_LABELS[2],
    name: 'Turbine Thrust',
    description: 'High-speed strike wings and armored pursuit divisions.',
    scienceCost: 215,
    requires: ['t_e3_cavalry'],
    iconKey: 'cavalry',
    effectSummary: ['+1 Cavalry Movement', '+20% Cavalry Attack'],
    effect: { unlocksEraUnit: 4, cavalryMoveBonus: 1, cavalryAtkPct: 20 },
  },
  {
    id: 't_e4_ranged',
    era: 4,
    row: 3,
    rowLabel: TECH_ROW_LABELS[3],
    name: 'Arcane Artillery',
    description: 'Long-range tempest casters and precision strike ordnance.',
    scienceCost: 215,
    requires: ['t_e3_ranged'],
    iconKey: 'ranged',
    effectSummary: ['Unlocks Era IV Ranged', '+15% Ranged Attack'],
    effect: { unlocksEraUnit: 4, rangedAtkPct: 15 },
  },
  {
    id: 't_e4_siege',
    era: 4,
    row: 4,
    rowLabel: TECH_ROW_LABELS[4],
    name: 'Thermal Bombardment',
    description: 'Siege thermals and reinforced citadels withstand cataclysmic blasts.',
    scienceCost: 225,
    requires: ['t_e3_siege'],
    iconKey: 'siege',
    effectSummary: ['Unlocks Era IV Siege', '+30 City Max HP', '+20% Siege Damage'],
    effect: { unlocksEraUnit: 4, cityMaxHpBonus: 30, siegeAtkPct: 20 },
  },
  {
    id: 't_e4_economy',
    era: 4,
    row: 5,
    rowLabel: TECH_ROW_LABELS[5],
    name: 'Royal Academies',
    description: 'Grand research campuses accelerate the path toward Singularity.',
    scienceCost: 210,
    requires: ['t_e3_economy'],
    iconKey: 'economy',
    effectSummary: [
      'Unlocks Academy Building (+24 Sci/t, +10 Gold/t)',
      'Unlocks Wonder: Aether Spire',
      '+12 Kingdom Science/t',
    ],
    effect: { unlocksBuilding: 'academy', sciencePerTurnBonus: 12, unlocksWonder: 'aether_spire' },
  },
  {
    id: 't_e4_logistics',
    era: 4,
    row: 6,
    rowLabel: TECH_ROW_LABELS[6],
    name: 'Imperial Highways',
    description: 'Paved logistics corridors reduce water and mountain crossing cost to 1.',
    scienceCost: 220,
    requires: ['t_e3_logistics'],
    iconKey: 'logistics',
    effectSummary: ['Water & Mountain cost reduced to 1', '+8 Turn Regeneration'],
    effect: { fastTerrain: true, turnHealBonus: 8 },
  },
  {
    id: 't_e4_heritage',
    era: 4,
    row: 7,
    rowLabel: TECH_ROW_LABELS[7],
    name: 'Heritage Mastery',
    description: 'Magnify your faction’s ancestral power across every stronghold.',
    scienceCost: 235,
    requires: ['t_e3_heritage'],
    iconKey: 'heritage',
    effectSummary: ['+15% All Unit Attack', '+12 Gold/t & +12 Science/t'],
    effect: {
      meleeAtkPct: 15,
      rangedAtkPct: 15,
      goldPerTurnBonus: 12,
      sciencePerTurnBonus: 12,
    },
  },

  // ================= ERA 5 (7 Nodes) =================
  {
    id: 't_e5_infantry',
    era: 5,
    row: 1,
    rowLabel: TECH_ROW_LABELS[1],
    name: 'Titan Exosuits',
    description: 'Apex powered armor renders frontline champions nearly impervious.',
    scienceCost: 295,
    requires: ['t_e4_infantry'],
    iconKey: 'infantry',
    effectSummary: ['Unlocks Era V Melee/Vanguard', '+20% Melee Attack', '+5 Defense'],
    effect: { unlocksEraUnit: 5, meleeAtkPct: 20, meleeDefBonus: 5 },
  },
  {
    id: 't_e5_cavalry',
    era: 5,
    row: 2,
    rowLabel: TECH_ROW_LABELS[2],
    name: 'Supersonic Maneuver',
    description: 'Kinetic thrusters grant sweeping battlefield mobility to every division.',
    scienceCost: 300,
    requires: ['t_e4_cavalry', 't_e4_logistics'],
    iconKey: 'cavalry',
    effectSummary: ['+1 Movement for ALL ground units', '+20% Cavalry Attack'],
    effect: { unlocksEraUnit: 5, allGroundMoveBonus: 1, cavalryAtkPct: 20 },
  },
  {
    id: 't_e5_ranged',
    era: 5,
    row: 3,
    rowLabel: TECH_ROW_LABELS[3],
    name: 'Singularity Beams',
    description: 'Focused astral and particle beams strike from beyond the horizon.',
    scienceCost: 305,
    requires: ['t_e4_ranged'],
    iconKey: 'ranged',
    effectSummary: ['Unlocks Era V Ranged', '+20% Ranged Attack', '+1 Range (Ranged)'],
    effect: { unlocksEraUnit: 5, rangedAtkPct: 20, rangedRangeBonus: 1 },
  },
  {
    id: 't_e5_siege',
    era: 5,
    row: 4,
    rowLabel: TECH_ROW_LABELS[4],
    name: 'Doomsday Ordnance',
    description: 'World-shaking siege engines shatter capitals in single salvos.',
    scienceCost: 315,
    requires: ['t_e4_siege'],
    iconKey: 'siege',
    effectSummary: ['Unlocks Era V Siege', '+40 City Max HP', '+25% Siege Damage'],
    effect: { unlocksEraUnit: 5, cityMaxHpBonus: 40, siegeAtkPct: 25 },
  },
  {
    id: 't_e5_economy',
    era: 5,
    row: 5,
    rowLabel: TECH_ROW_LABELS[5],
    name: 'Grand Foundries',
    description: 'Automated mega-forges fuel unstoppable late-game production.',
    scienceCost: 295,
    requires: ['t_e4_economy'],
    iconKey: 'economy',
    effectSummary: ['Unlocks Grand Foundry (+30G/t, +20S/t, +15% City Def)'],
    effect: { unlocksBuilding: 'grand_foundry', goldPerTurnBonus: 15, sciencePerTurnBonus: 15 },
  },
  {
    id: 't_e5_logistics',
    era: 5,
    row: 6,
    rowLabel: TECH_ROW_LABELS[6],
    name: 'Dimensional Transit',
    description: 'All armies glide effortlessly over forests, marshes, mountains, and seas.',
    scienceCost: 310,
    requires: ['t_e4_logistics'],
    iconKey: 'logistics',
    effectSummary: ['All units ignore terrain movement penalties', '+12 Turn Regeneration'],
    effect: { ignoreAllTerrain: true, turnHealBonus: 12 },
  },
  {
    id: 't_e5_heritage',
    era: 5,
    row: 7,
    rowLabel: TECH_ROW_LABELS[7],
    name: 'Heritage Apotheosis',
    description: 'Your faction ascends to mythic supremacy across Thalmorin.',
    scienceCost: 340,
    requires: ['t_e4_heritage'],
    iconKey: 'heritage',
    effectSummary: [
      'Unlocks Arcane Ascension Monument (Science Victory)',
      'Unlocks Wonder: Crown of Thalmorin',
      '+25% All Attack',
      '+6 All Defense',
      '+15% City Defense',
    ],
    effect: {
      unlocksAscensionProject: true,
      unlocksWonder: 'crown_of_thalmorin',
      meleeAtkPct: 25,
      rangedAtkPct: 25,
      cavalryAtkPct: 25,
      siegeAtkPct: 25,
      meleeDefBonus: 6,
      cityDefensePct: 15,
    },
  },
];

export const TECH_NODE_MAP: Record<string, TechNodeDef> = Object.fromEntries(
  TECH_TREE_NODES.map((n) => [n.id, n])
);

export function getResolvedTechNode(
  techId: string,
  factionId: FactionId
): TechNodeDef | null {
  const base = TECH_NODE_MAP[techId];
  if (!base) return null;
  const variant = base.factionVariants?.[factionId];
  if (!variant) return base;
  return {
    ...base,
    name: variant.name,
    description: variant.description,
    effectSummary: variant.effectSummary,
    effect: {
      ...base.effect,
      unlocksBuilding: variant.unlocksBuilding ?? base.effect.unlocksBuilding,
    },
  };
}

export function getTechRushGoldCost(tech: TechNodeDef, currentProgress: number): number {
  const remaining = Math.max(1, tech.scienceCost - currentProgress);
  return Math.max(25, Math.ceil(remaining * 2.2));
}
