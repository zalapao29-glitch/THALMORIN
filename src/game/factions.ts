import { computeDoctrineBonuses } from '../data/doctrines';
import {
  FACTION_UNIQUE_UNITS,
  getResolvedTechNode,
  getUnitProgressionTier,
} from '../data/techTreeData';
import { getUnitStrategicRequirement } from './citySystem';
import {
  CityBuildingId,
  DoctrineId,
  Era,
  FactionDef,
  FactionId,
  UnitBlueprint,
  UnitSlot,
} from './types';

export const ERA_NAMES: Record<Era, string> = {
  1: 'Age of Iron',
  2: 'Age of Gunpowder & Runes',
  3: 'Age of Steam & Steel',
  4: 'Age of Cataclysm',
  5: 'Age of Singularity',
};

export const ERA_ROMAN: Record<Era, string> = {
  1: 'I',
  2: 'II',
  3: 'III',
  4: 'IV',
  5: 'V',
};

interface UnitSpec {
  slot?: UnitSlot;
  name: string;
  roleLabel: string;
  isRanged: boolean;
  range: number;
  move: number;
  hpMod?: number;
  atkMod?: number;
  defMod?: number;
  costMod?: number;
  attackVisual: UnitBlueprint['attackVisual'];
  silhouette: string;
  flying?: boolean;
  flankBonus?: number;
  siegeBonus?: number;
}

function makeUnit(era: Era, defaultSlot: UnitSlot, spec: UnitSpec): UnitBlueprint {
  const baseHp = 85 + (era - 1) * 42;
  const baseAtk = 26 + (era - 1) * 14;
  const baseDef = 10 + (era - 1) * 7;
  const baseCost = 45 + (era - 1) * 28;
  const slot = spec.slot ?? defaultSlot;

  const defaultHpMod = slot === 'ranged' ? 0.88 : slot === 'siege' ? 1.05 : 1.1;
  const defaultAtkMod = slot === 'ranged' || slot === 'cavalry' ? 1.12 : slot === 'siege' ? 1.2 : 1.0;
  const defaultDefMod = slot === 'ranged' ? 0.85 : slot === 'siege' ? 0.8 : slot === 'cavalry' ? 1.0 : 1.15;
  const defaultCostMod = slot === 'ranged' ? 1.1 : slot === 'cavalry' ? 1.25 : slot === 'siege' ? 1.35 : 1.0;

  return {
    slot,
    name: spec.name,
    roleLabel: spec.roleLabel,
    isRanged: spec.isRanged,
    maxHp: Math.round(baseHp * (spec.hpMod ?? defaultHpMod)),
    attack: Math.round(baseAtk * (spec.atkMod ?? defaultAtkMod)),
    defense: Math.round(baseDef * (spec.defMod ?? defaultDefMod)),
    range: spec.range,
    move: spec.move,
    cost: Math.round(baseCost * (spec.costMod ?? defaultCostMod)),
    attackVisual: spec.attackVisual,
    silhouette: spec.silhouette,
    unitTier: getUnitProgressionTier(era).tier,
    flying: spec.flying,
    flankBonus: spec.flankBonus ?? (slot === 'cavalry' ? 1.35 : undefined),
    siegeBonus: spec.siegeBonus ?? (slot === 'siege' ? 1.65 : undefined),
    strategicResourceReq: getUnitStrategicRequirement(slot),
  };
}

function makeEraPair(era: Era, p: UnitSpec, s: UnitSpec, extra: UnitSpec[] = []): UnitBlueprint[] {
  const pSlot: UnitSlot = p.slot ?? (p.isRanged ? 'ranged' : 'melee');
  let sSlot: UnitSlot = s.slot ?? (s.isRanged ? 'ranged' : 'melee');
  if (sSlot === pSlot) {
    sSlot = pSlot === 'ranged' ? 'siege' : 'cavalry';
  }
  return [
    makeUnit(era, pSlot, p),
    makeUnit(era, sSlot, s),
    ...extra.map((ex) => makeUnit(era, ex.slot ?? (ex.isRanged ? 'ranged' : 'melee'), ex)),
  ];
}

function makeEra1Roster(
  melee: UnitSpec,
  ranged: UnitSpec,
  cavalry: UnitSpec,
  siege: UnitSpec
): UnitBlueprint[] {
  return [
    makeUnit(1, 'melee', { ...melee, slot: 'melee' }),
    makeUnit(1, 'ranged', { ...ranged, slot: 'ranged' }),
    makeUnit(1, 'cavalry', { ...cavalry, slot: 'cavalry' }),
    makeUnit(1, 'siege', { ...siege, slot: 'siege' }),
  ];
}

export const FACTIONS: Record<FactionId, FactionDef> = {
  terran: {
    id: 'terran',
    name: 'The Terran Empire',
    subtitle: 'Tech & War Machines',
    color: '#3b82f6',
    colorSoft: 'rgba(59, 130, 246, 0.15)',
    colorGlow: '#60a5fa',
    traitTitle: 'Imperial Treasury',
    traitDescription: '+15% Gold income from all cities.',
    personality: {
      archetype: 'diplomatic_trader',
      title: 'Diplomatic Trader',
      summary: 'Favors Caravans, Economic Hegemony, and strong trade treaties.',
      aggression: 0.72,
      expansion: 0.95,
      scienceWeight: 1.0,
      wonderWeight: 1.05,
      tradeWeight: 1.45,
      warmongerSensitivity: 1.25,
    },
    units: {
      1: makeEra1Roster(
        {
          name: 'Iron Swordsman',
          roleLabel: 'Heavy Infantry',
          isRanged: false,
          range: 1,
          move: 2,
          attackVisual: 'sword',
          silhouette: 'terran_sword',
        },
        {
          name: 'Longbowman',
          roleLabel: 'Marksman',
          isRanged: true,
          range: 2,
          move: 2,
          attackVisual: 'arrow',
          silhouette: 'terran_bow',
        },
        {
          name: 'Royal Lancer',
          roleLabel: 'Flanking Cavalry',
          isRanged: false,
          range: 1,
          move: 4,
          hpMod: 1.14,
          atkMod: 1.12,
          defMod: 1.0,
          costMod: 1.25,
          flankBonus: 1.35,
          attackVisual: 'sword',
          silhouette: 'terran_sword',
        },
        {
          name: 'Fire Catapult',
          roleLabel: 'Siege Engine',
          isRanged: true,
          range: 3,
          move: 1,
          hpMod: 1.05,
          atkMod: 1.18,
          defMod: 0.78,
          costMod: 1.35,
          siegeBonus: 1.65,
          attackVisual: 'cannon',
          silhouette: 'terran_cannon',
        }
      ),
      2: makeEraPair(
        2,
        {
          slot: 'ranged',
          name: 'Arquebusier',
          roleLabel: 'Line Musketeer',
          isRanged: true,
          range: 2,
          move: 2,
          hpMod: 1.0,
          atkMod: 1.08,
          attackVisual: 'bullet',
          silhouette: 'terran_musket',
        },
        {
          slot: 'siege',
          name: 'Field Cannon',
          roleLabel: 'Siege Battery',
          isRanged: true,
          range: 3,
          move: 2,
          hpMod: 0.9,
          atkMod: 1.25,
          costMod: 1.2,
          attackVisual: 'cannon',
          silhouette: 'terran_cannon',
        },
        [
          {
            slot: 'melee',
            name: 'Steel Halberdier',
            roleLabel: 'Armored Pikeman',
            isRanged: false,
            range: 1,
            move: 2,
            hpMod: 1.15,
            atkMod: 1.06,
            defMod: 1.2,
            attackVisual: 'sword',
            silhouette: 'terran_sword',
          },
          {
            slot: 'cavalry',
            name: 'Imperial Cuirassier',
            roleLabel: 'Steel Cavalry',
            isRanged: false,
            range: 1,
            move: 4,
            hpMod: 1.15,
            atkMod: 1.14,
            defMod: 1.08,
            attackVisual: 'sword',
            silhouette: 'terran_sword',
          },
        ]
      ),
      3: makeEraPair(
        3,
        {
          slot: 'melee',
          name: 'Steam Tank',
          roleLabel: 'Armored Crawler',
          isRanged: false,
          range: 1,
          move: 3,
          hpMod: 1.3,
          defMod: 1.35,
          attackVisual: 'cannon',
          silhouette: 'terran_steamtank',
        },
        {
          slot: 'ranged',
          name: 'War Airship',
          roleLabel: 'Sky Dreadnought',
          isRanged: true,
          range: 3,
          move: 3,
          hpMod: 1.05,
          atkMod: 1.22,
          attackVisual: 'cannon',
          silhouette: 'terran_airship',
          flying: true,
        },
        [
          {
            slot: 'cavalry',
            name: 'Clockwork Dragoon',
            roleLabel: 'Shock Outrider',
            isRanged: false,
            range: 1,
            move: 4,
            hpMod: 1.18,
            atkMod: 1.18,
            defMod: 1.1,
            attackVisual: 'bullet',
            silhouette: 'terran_musket',
          },
          {
            slot: 'siege',
            name: 'Siege Howitzer',
            roleLabel: 'Heavy Ordnance',
            isRanged: true,
            range: 3,
            move: 2,
            hpMod: 1.0,
            atkMod: 1.3,
            defMod: 0.9,
            attackVisual: 'cannon',
            silhouette: 'terran_cannon',
          },
        ]
      ),
      4: makeEraPair(
        4,
        {
          slot: 'ranged',
          name: 'Main Battle Tank',
          roleLabel: 'Heavy Armor',
          isRanged: true,
          range: 2,
          move: 3,
          hpMod: 1.35,
          atkMod: 1.2,
          defMod: 1.4,
          attackVisual: 'cannon',
          silhouette: 'terran_mbt',
        },
        {
          slot: 'siege',
          name: 'Strike Fighter',
          roleLabel: 'Interceptor Wing',
          isRanged: true,
          range: 3,
          move: 4,
          hpMod: 0.95,
          atkMod: 1.32,
          attackVisual: 'bullet',
          silhouette: 'terran_jet',
          flying: true,
        },
        [
          {
            slot: 'melee',
            name: 'Vanguard Exo-Guard',
            roleLabel: 'Powered Infantry',
            isRanged: false,
            range: 1,
            move: 3,
            hpMod: 1.3,
            atkMod: 1.18,
            defMod: 1.35,
            attackVisual: 'bullet',
            silhouette: 'terran_mech',
          },
          {
            slot: 'cavalry',
            name: 'Recon Hover-Lance',
            roleLabel: 'Armored Flanker',
            isRanged: false,
            range: 1,
            move: 5,
            hpMod: 1.22,
            atkMod: 1.24,
            defMod: 1.15,
            attackVisual: 'bullet',
            silhouette: 'terran_jet',
          },
        ]
      ),
      5: makeEraPair(
        5,
        {
          slot: 'ranged',
          name: 'Cyber Mech',
          roleLabel: 'Assault Walker',
          isRanged: true,
          range: 2,
          move: 3,
          hpMod: 1.4,
          atkMod: 1.3,
          defMod: 1.35,
          attackVisual: 'laser',
          silhouette: 'terran_mech',
        },
        {
          slot: 'siege',
          name: 'Railgun Titan',
          roleLabel: 'Orbital Artillery',
          isRanged: true,
          range: 4,
          move: 2,
          hpMod: 1.15,
          atkMod: 1.48,
          costMod: 1.3,
          attackVisual: 'laser',
          silhouette: 'terran_titan',
        },
        [
          {
            slot: 'melee',
            name: 'Aegis Colossus',
            roleLabel: 'Titan Vanguard',
            isRanged: false,
            range: 1,
            move: 3,
            hpMod: 1.5,
            atkMod: 1.32,
            defMod: 1.45,
            attackVisual: 'laser',
            silhouette: 'terran_mech',
          },
          {
            slot: 'cavalry',
            name: 'Valkyrie Interceptor',
            roleLabel: 'Supersonic Striker',
            isRanged: false,
            range: 1,
            move: 5,
            hpMod: 1.28,
            atkMod: 1.36,
            defMod: 1.2,
            attackVisual: 'laser',
            silhouette: 'terran_jet',
            flying: true,
          },
        ]
      ),
    },
  },

  sylvan: {
    id: 'sylvan',
    name: 'Sylvan Pact',
    subtitle: 'Pure Arcane & Nature',
    color: '#10b981',
    colorSoft: 'rgba(16, 185, 129, 0.15)',
    colorGlow: '#34d399',
    traitTitle: 'Canopy Mastery',
    traitDescription: 'No Forest movement penalty; +20% Ranged attack.',
    personality: {
      archetype: 'arcane_researcher',
      title: 'Arcane Researcher',
      summary: 'Prioritizes Science techs, Academies, and Arcane Ascension.',
      aggression: 0.68,
      expansion: 0.88,
      scienceWeight: 1.48,
      wonderWeight: 1.12,
      tradeWeight: 1.0,
      warmongerSensitivity: 1.3,
    },
    units: {
      1: makeEra1Roster(
        {
          name: 'Sylvan Bladedancer',
          roleLabel: 'Twin-Blade Guard',
          isRanged: false,
          range: 1,
          move: 2,
          hpMod: 1.15,
          defMod: 1.15,
          atkMod: 1.08,
          attackVisual: 'sword',
          silhouette: 'sylvan_treant',
        },
        {
          name: 'Sylvan Ranger',
          roleLabel: 'Forest Archer',
          isRanged: true,
          range: 2,
          move: 3,
          hpMod: 0.92,
          atkMod: 1.05,
          attackVisual: 'arrow',
          silhouette: 'sylvan_ranger',
        },
        {
          name: 'Stag Lancer',
          roleLabel: 'Flanking Cavalry',
          isRanged: false,
          range: 1,
          move: 4,
          hpMod: 1.1,
          atkMod: 1.12,
          defMod: 0.98,
          costMod: 1.25,
          flankBonus: 1.35,
          attackVisual: 'sword',
          silhouette: 'sylvan_spellblade',
        },
        {
          name: 'Ancient Treant',
          roleLabel: 'Siege Warden',
          isRanged: true,
          range: 3,
          move: 1,
          hpMod: 1.24,
          atkMod: 1.12,
          defMod: 1.1,
          costMod: 1.38,
          siegeBonus: 1.65,
          attackVisual: 'cannon',
          silhouette: 'sylvan_treant',
        }
      ),
      2: makeEraPair(
        2,
        {
          slot: 'ranged',
          name: 'Arcane Mage',
          roleLabel: 'Weave Caster',
          isRanged: true,
          range: 3,
          move: 2,
          hpMod: 0.85,
          atkMod: 1.15,
          attackVisual: 'arcane',
          silhouette: 'sylvan_mage',
        },
        {
          slot: 'melee',
          name: 'Runewood Golem',
          roleLabel: 'Living Sentinel',
          isRanged: false,
          range: 1,
          move: 2,
          hpMod: 1.35,
          defMod: 1.3,
          attackVisual: 'sword',
          silhouette: 'sylvan_golem',
        },
        [
          {
            slot: 'cavalry',
            name: 'Gale Outrider',
            roleLabel: 'Sylvan Lancer',
            isRanged: false,
            range: 1,
            move: 4,
            hpMod: 1.12,
            atkMod: 1.14,
            defMod: 1.02,
            attackVisual: 'arcane',
            silhouette: 'sylvan_spellblade',
          },
          {
            slot: 'siege',
            name: 'Elder Thorn-Caller',
            roleLabel: 'Living Siege',
            isRanged: true,
            range: 3,
            move: 2,
            hpMod: 1.2,
            atkMod: 1.2,
            defMod: 1.05,
            attackVisual: 'arcane',
            silhouette: 'sylvan_treant',
          },
        ]
      ),
      3: makeEraPair(
        3,
        {
          slot: 'melee',
          name: 'Spellblade Knight',
          roleLabel: 'Arcane Vanguard',
          isRanged: false,
          range: 1,
          move: 3,
          hpMod: 1.18,
          atkMod: 1.15,
          attackVisual: 'arcane',
          silhouette: 'sylvan_spellblade',
        },
        {
          slot: 'ranged',
          name: 'Mana Prism',
          roleLabel: 'Resonance Spire',
          isRanged: true,
          range: 3,
          move: 2,
          hpMod: 0.95,
          atkMod: 1.25,
          attackVisual: 'laser',
          silhouette: 'sylvan_prism',
          flying: true,
        },
        [
          {
            slot: 'cavalry',
            name: 'Moonbeam Pegasus',
            roleLabel: 'Sky Flanker',
            isRanged: false,
            range: 1,
            move: 5,
            hpMod: 1.16,
            atkMod: 1.2,
            defMod: 1.06,
            attackVisual: 'arcane',
            silhouette: 'sylvan_spellblade',
            flying: true,
          },
          {
            slot: 'siege',
            name: 'Astral Obelisk',
            roleLabel: 'Arcane Bombard',
            isRanged: true,
            range: 3,
            move: 2,
            hpMod: 1.1,
            atkMod: 1.28,
            attackVisual: 'laser',
            silhouette: 'sylvan_prism',
            flying: true,
          },
        ]
      ),
      4: makeEraPair(
        4,
        {
          slot: 'ranged',
          name: 'Starcaller Archmage',
          roleLabel: 'Astral Invoker',
          isRanged: true,
          range: 3,
          move: 3,
          hpMod: 0.98,
          atkMod: 1.3,
          attackVisual: 'arcane',
          silhouette: 'sylvan_archmage',
        },
        {
          slot: 'siege',
          name: 'Solar Phoenix',
          roleLabel: 'Immortal Flame',
          isRanged: true,
          range: 2,
          move: 4,
          hpMod: 1.2,
          atkMod: 1.28,
          attackVisual: 'fire',
          silhouette: 'sylvan_phoenix',
          flying: true,
        },
        [
          {
            slot: 'melee',
            name: 'Starwood Warden',
            roleLabel: 'Mythic Sentinel',
            isRanged: false,
            range: 1,
            move: 3,
            hpMod: 1.4,
            atkMod: 1.22,
            defMod: 1.38,
            attackVisual: 'arcane',
            silhouette: 'sylvan_golem',
          },
          {
            slot: 'cavalry',
            name: 'Zephyr Valkyrie',
            roleLabel: 'Astral Striker',
            isRanged: false,
            range: 1,
            move: 5,
            hpMod: 1.22,
            atkMod: 1.26,
            attackVisual: 'arcane',
            silhouette: 'sylvan_phoenix',
            flying: true,
          },
        ]
      ),
      5: makeEraPair(
        5,
        {
          slot: 'ranged',
          name: 'Avatar of Light',
          roleLabel: 'Radiant Paragon',
          isRanged: true,
          range: 2,
          move: 4,
          hpMod: 1.32,
          atkMod: 1.36,
          attackVisual: 'laser',
          silhouette: 'sylvan_avatar',
          flying: true,
        },
        {
          slot: 'siege',
          name: 'Astral Citadel',
          roleLabel: 'Floating Sanctum',
          isRanged: true,
          range: 4,
          move: 3,
          hpMod: 1.35,
          atkMod: 1.42,
          costMod: 1.28,
          attackVisual: 'arcane',
          silhouette: 'sylvan_citadel',
          flying: true,
        },
        [
          {
            slot: 'melee',
            name: 'Eternal Sunblade',
            roleLabel: 'Ascended Guard',
            isRanged: false,
            range: 1,
            move: 3,
            hpMod: 1.48,
            atkMod: 1.34,
            defMod: 1.42,
            attackVisual: 'laser',
            silhouette: 'sylvan_avatar',
            flying: true,
          },
          {
            slot: 'cavalry',
            name: 'Celestial Stag',
            roleLabel: 'Mythic Charger',
            isRanged: false,
            range: 1,
            move: 5,
            hpMod: 1.3,
            atkMod: 1.36,
            attackVisual: 'laser',
            silhouette: 'sylvan_spellblade',
            flying: true,
          },
        ]
      ),
    },
  },

  devourer: {
    id: 'devourer',
    name: 'The Devourer Hive',
    subtitle: 'Bio-Swarm & Mutation',
    color: '#a855f7',
    colorSoft: 'rgba(168, 85, 247, 0.15)',
    colorGlow: '#c084fc',
    traitTitle: 'Rapid Swarm',
    traitDescription: 'Units heal +15 HP at turn start and cost 20% less.',
    personality: {
      archetype: 'aggressive_expansionist',
      title: 'Aggressive Expansionist',
      summary: 'Expands rapidly with Settlers & cheap swarms; low tolerance for weak borders.',
      aggression: 1.35,
      expansion: 1.45,
      scienceWeight: 0.78,
      wonderWeight: 0.65,
      tradeWeight: 0.72,
      warmongerSensitivity: 0.35,
    },
    units: {
      1: makeEra1Roster(
        {
          name: 'Claw Ravager',
          roleLabel: 'Swarm Stalker',
          isRanged: false,
          range: 1,
          move: 3,
          hpMod: 1.05,
          atkMod: 1.05,
          attackVisual: 'sword',
          silhouette: 'hive_ravager',
        },
        {
          name: 'Acid Spitter',
          roleLabel: 'Venom Brood',
          isRanged: true,
          range: 2,
          move: 2,
          hpMod: 0.85,
          atkMod: 1.05,
          attackVisual: 'acid',
          silhouette: 'hive_spitter',
        },
        {
          name: 'Chitin Scorpion',
          roleLabel: 'Flanking Cavalry',
          isRanged: false,
          range: 1,
          move: 4,
          hpMod: 1.12,
          atkMod: 1.15,
          defMod: 0.96,
          costMod: 1.24,
          flankBonus: 1.35,
          attackVisual: 'acid',
          silhouette: 'hive_beetle',
        },
        {
          name: 'Bio-Cannon Beast',
          roleLabel: 'Siege Organism',
          isRanged: true,
          range: 3,
          move: 1,
          hpMod: 1.1,
          atkMod: 1.2,
          defMod: 0.86,
          costMod: 1.35,
          siegeBonus: 1.65,
          attackVisual: 'acid',
          silhouette: 'hive_mortar',
        }
      ),
      2: makeEraPair(
        2,
        {
          slot: 'melee',
          name: 'Bone Beetle',
          roleLabel: 'Chitin Juggernaut',
          isRanged: false,
          range: 1,
          move: 2,
          hpMod: 1.3,
          defMod: 1.3,
          attackVisual: 'sword',
          silhouette: 'hive_beetle',
        },
        {
          slot: 'ranged',
          name: 'Winged Screecher',
          roleLabel: 'Aerial Hunter',
          isRanged: true,
          range: 2,
          move: 4,
          hpMod: 0.9,
          atkMod: 1.15,
          attackVisual: 'acid',
          silhouette: 'hive_screecher',
          flying: true,
        },
        [
          {
            slot: 'cavalry',
            name: 'Raptor Locust',
            roleLabel: 'Swarm Flanker',
            isRanged: false,
            range: 1,
            move: 4,
            hpMod: 1.1,
            atkMod: 1.18,
            attackVisual: 'acid',
            silhouette: 'hive_ravager',
          },
          {
            slot: 'siege',
            name: 'Acid Bile-Hurler',
            roleLabel: 'Bio-Siege',
            isRanged: true,
            range: 3,
            move: 2,
            hpMod: 1.05,
            atkMod: 1.22,
            attackVisual: 'acid',
            silhouette: 'hive_mortar',
          },
        ]
      ),
      3: makeEraPair(
        3,
        {
          slot: 'melee',
          name: 'Tunnel Wyrm',
          roleLabel: 'Subterranean Maw',
          isRanged: false,
          range: 1,
          move: 3,
          hpMod: 1.28,
          atkMod: 1.22,
          attackVisual: 'acid',
          silhouette: 'hive_wyrm',
        },
        {
          slot: 'siege',
          name: 'Spine Mortar',
          roleLabel: 'Living Artillery',
          isRanged: true,
          range: 3,
          move: 2,
          hpMod: 0.95,
          atkMod: 1.26,
          attackVisual: 'acid',
          silhouette: 'hive_mortar',
        },
        [
          {
            slot: 'ranged',
            name: 'Venom Shrieker',
            roleLabel: 'Sky Spitter',
            isRanged: true,
            range: 2,
            move: 4,
            hpMod: 1.0,
            atkMod: 1.22,
            attackVisual: 'acid',
            silhouette: 'hive_screecher',
            flying: true,
          },
          {
            slot: 'cavalry',
            name: 'Dune Burrower',
            roleLabel: 'Ambush Striker',
            isRanged: false,
            range: 1,
            move: 5,
            hpMod: 1.18,
            atkMod: 1.24,
            attackVisual: 'acid',
            silhouette: 'hive_wyrm',
          },
        ]
      ),
      4: makeEraPair(
        4,
        {
          slot: 'melee',
          name: 'Bio-Kaiju',
          roleLabel: 'Apex Behemoth',
          isRanged: false,
          range: 1,
          move: 3,
          hpMod: 1.5,
          atkMod: 1.3,
          defMod: 1.3,
          attackVisual: 'sword',
          silhouette: 'hive_kaiju',
        },
        {
          slot: 'siege',
          name: 'Plague Sporebeast',
          roleLabel: 'Blight Bombardier',
          isRanged: true,
          range: 3,
          move: 2,
          hpMod: 1.1,
          atkMod: 1.28,
          attackVisual: 'acid',
          silhouette: 'hive_sporebeast',
        },
        [
          {
            slot: 'ranged',
            name: 'Miasma Leviathan',
            roleLabel: 'Acid Bombard',
            isRanged: true,
            range: 3,
            move: 3,
            hpMod: 1.18,
            atkMod: 1.3,
            attackVisual: 'acid',
            silhouette: 'hive_spitter',
          },
          {
            slot: 'cavalry',
            name: 'Apex Ripper',
            roleLabel: 'Swarm Interceptor',
            isRanged: false,
            range: 1,
            move: 5,
            hpMod: 1.25,
            atkMod: 1.32,
            attackVisual: 'acid',
            silhouette: 'hive_beetle',
          },
        ]
      ),
      5: makeEraPair(
        5,
        {
          slot: 'melee',
          name: 'World Leviathan',
          roleLabel: 'Colossus Organism',
          isRanged: false,
          range: 1,
          move: 3,
          hpMod: 1.65,
          atkMod: 1.4,
          defMod: 1.35,
          attackVisual: 'acid',
          silhouette: 'hive_leviathan',
        },
        {
          slot: 'ranged',
          name: 'Brood Queen',
          roleLabel: 'Hive Sovereign',
          isRanged: true,
          range: 3,
          move: 4,
          hpMod: 1.25,
          atkMod: 1.38,
          attackVisual: 'acid',
          silhouette: 'hive_queen',
          flying: true,
        },
        [
          {
            slot: 'cavalry',
            name: 'Abyssal Swarmwing',
            roleLabel: 'Mythic Flanker',
            isRanged: false,
            range: 1,
            move: 5,
            hpMod: 1.35,
            atkMod: 1.4,
            attackVisual: 'acid',
            silhouette: 'hive_screecher',
            flying: true,
          },
          {
            slot: 'siege',
            name: 'Omega Spore Titan',
            roleLabel: 'Cataclysm Artillery',
            isRanged: true,
            range: 4,
            move: 2,
            hpMod: 1.25,
            atkMod: 1.46,
            attackVisual: 'acid',
            silhouette: 'hive_sporebeast',
          },
        ]
      ),
    },
  },

  ironforge: {
    id: 'ironforge',
    name: 'Ironforge Dwarves',
    subtitle: 'Rune Engineering',
    color: '#f59e0b',
    colorSoft: 'rgba(245, 158, 11, 0.15)',
    colorGlow: '#fbbf24',
    traitTitle: 'Mountain Bastion',
    traitDescription: '+25% Defense; traverse Mountains without penalty.',
    personality: {
      archetype: 'wonder_builder',
      title: 'Wonder Builder',
      summary: 'Prized World Wonders, fortified mountain holds, and defensive coalitions.',
      aggression: 0.7,
      expansion: 0.9,
      scienceWeight: 1.05,
      wonderWeight: 1.55,
      tradeWeight: 1.15,
      warmongerSensitivity: 1.15,
    },
    units: {
      1: makeEra1Roster(
        {
          name: 'Ironbreaker Shield',
          roleLabel: 'Bulwark Guard',
          isRanged: false,
          range: 1,
          move: 2,
          hpMod: 1.25,
          defMod: 1.4,
          attackVisual: 'sword',
          silhouette: 'dwarf_shield',
        },
        {
          name: 'Axe Thrower',
          roleLabel: 'Skirmisher',
          isRanged: true,
          range: 2,
          move: 2,
          hpMod: 1.0,
          atkMod: 1.05,
          attackVisual: 'arrow',
          silhouette: 'dwarf_axethrower',
        },
        {
          name: 'Boar Rider',
          roleLabel: 'Flanking Cavalry',
          isRanged: false,
          range: 1,
          move: 4,
          hpMod: 1.2,
          atkMod: 1.1,
          defMod: 1.18,
          costMod: 1.28,
          flankBonus: 1.35,
          attackVisual: 'sword',
          silhouette: 'dwarf_runeplate',
        },
        {
          name: 'Rune Cannon',
          roleLabel: 'Siege Artillery',
          isRanged: true,
          range: 3,
          move: 1,
          hpMod: 1.08,
          atkMod: 1.22,
          defMod: 0.9,
          costMod: 1.38,
          siegeBonus: 1.65,
          attackVisual: 'cannon',
          silhouette: 'dwarf_mortar',
        }
      ),
      2: makeEraPair(
        2,
        {
          slot: 'melee',
          name: 'Rune-Plate Warrior',
          roleLabel: 'Runic Infantry',
          isRanged: false,
          range: 1,
          move: 2,
          hpMod: 1.28,
          defMod: 1.4,
          atkMod: 1.1,
          attackVisual: 'sword',
          silhouette: 'dwarf_runeplate',
        },
        {
          slot: 'siege',
          name: 'Steam Mortar',
          roleLabel: 'Siege Crew',
          isRanged: true,
          range: 3,
          move: 2,
          hpMod: 0.95,
          atkMod: 1.24,
          attackVisual: 'cannon',
          silhouette: 'dwarf_mortar',
        },
        [
          {
            slot: 'ranged',
            name: 'Runelock Rifleman',
            roleLabel: 'Rune Marksman',
            isRanged: true,
            range: 2,
            move: 2,
            hpMod: 1.02,
            atkMod: 1.12,
            defMod: 1.1,
            attackVisual: 'bullet',
            silhouette: 'dwarf_axethrower',
          },
          {
            slot: 'cavalry',
            name: 'Ironclad Ram-Rider',
            roleLabel: 'Armored Flanker',
            isRanged: false,
            range: 1,
            move: 4,
            hpMod: 1.22,
            atkMod: 1.12,
            defMod: 1.25,
            attackVisual: 'sword',
            silhouette: 'dwarf_runeplate',
          },
        ]
      ),
      3: makeEraPair(
        3,
        {
          slot: 'melee',
          name: 'Subterranean Drill Tank',
          roleLabel: 'Siege Breacher',
          isRanged: false,
          range: 1,
          move: 3,
          hpMod: 1.38,
          defMod: 1.45,
          atkMod: 1.18,
          attackVisual: 'cannon',
          silhouette: 'dwarf_drill',
        },
        {
          slot: 'siege',
          name: 'Rail Cannon',
          roleLabel: 'Runic Battery',
          isRanged: true,
          range: 3,
          move: 2,
          hpMod: 1.0,
          atkMod: 1.32,
          attackVisual: 'cannon',
          silhouette: 'dwarf_rail',
        },
        [
          {
            slot: 'ranged',
            name: 'Forge Flamer Crew',
            roleLabel: 'Heavy Ranged',
            isRanged: true,
            range: 2,
            move: 2,
            hpMod: 1.08,
            atkMod: 1.2,
            defMod: 1.2,
            attackVisual: 'fire',
            silhouette: 'dwarf_thermal',
          },
          {
            slot: 'cavalry',
            name: 'Steam Gyro-Cavalry',
            roleLabel: 'Armored Skirmisher',
            isRanged: false,
            range: 1,
            move: 4,
            hpMod: 1.24,
            atkMod: 1.2,
            defMod: 1.28,
            attackVisual: 'cannon',
            silhouette: 'dwarf_drill',
          },
        ]
      ),
      4: makeEraPair(
        4,
        {
          slot: 'melee',
          name: 'Mithril Golem',
          roleLabel: 'Rune Automaton',
          isRanged: false,
          range: 1,
          move: 2,
          hpMod: 1.5,
          defMod: 1.55,
          atkMod: 1.22,
          attackVisual: 'sword',
          silhouette: 'dwarf_golem',
        },
        {
          slot: 'siege',
          name: 'Thermal Siege Cannon',
          roleLabel: 'Magma Artillery',
          isRanged: true,
          range: 4,
          move: 2,
          hpMod: 1.05,
          atkMod: 1.38,
          attackVisual: 'fire',
          silhouette: 'dwarf_thermal',
        },
        [
          {
            slot: 'ranged',
            name: 'Runic Tesla Gunner',
            roleLabel: 'Arc Marksman',
            isRanged: true,
            range: 2,
            move: 2,
            hpMod: 1.15,
            atkMod: 1.28,
            defMod: 1.25,
            attackVisual: 'laser',
            silhouette: 'dwarf_rail',
          },
          {
            slot: 'cavalry',
            name: 'Mithril Tread-Strider',
            roleLabel: 'Heavy Flanker',
            isRanged: false,
            range: 1,
            move: 4,
            hpMod: 1.32,
            atkMod: 1.26,
            defMod: 1.35,
            attackVisual: 'cannon',
            silhouette: 'dwarf_drill',
          },
        ]
      ),
      5: makeEraPair(
        5,
        {
          slot: 'ranged',
          name: 'Walking Bastion',
          roleLabel: 'Mobile Fortress',
          isRanged: true,
          range: 2,
          move: 2,
          hpMod: 1.65,
          defMod: 1.65,
          atkMod: 1.3,
          attackVisual: 'cannon',
          silhouette: 'dwarf_bastion',
        },
        {
          slot: 'siege',
          name: 'Atom-Rune Artillery',
          roleLabel: 'Doomsday Engine',
          isRanged: true,
          range: 4,
          move: 2,
          hpMod: 1.1,
          atkMod: 1.55,
          costMod: 1.3,
          attackVisual: 'laser',
          silhouette: 'dwarf_atom',
        },
        [
          {
            slot: 'melee',
            name: 'Titan Runeguard',
            roleLabel: 'Colossus Phalanx',
            isRanged: false,
            range: 1,
            move: 3,
            hpMod: 1.62,
            defMod: 1.65,
            atkMod: 1.34,
            attackVisual: 'sword',
            silhouette: 'dwarf_golem',
          },
          {
            slot: 'cavalry',
            name: 'Thunder Forge Charger',
            roleLabel: 'Industrial Flanker',
            isRanged: false,
            range: 1,
            move: 4,
            hpMod: 1.4,
            atkMod: 1.35,
            defMod: 1.42,
            attackVisual: 'laser',
            silhouette: 'dwarf_rail',
          },
        ]
      ),
    },
  },

  necropolis: {
    id: 'necropolis',
    name: 'Dread Legion',
    subtitle: 'Dark Necromancy',
    color: '#14b8a6',
    colorSoft: 'rgba(20, 184, 166, 0.15)',
    colorGlow: '#2dd4bf',
    traitTitle: 'Soul Harvest',
    traitDescription: 'Killing an enemy unit raises an Undead Minion on that hex.',
    personality: {
      archetype: 'arcane_opportunist',
      title: 'Arcane Opportunist',
      summary: 'Balances dark scholarship with opportunistic strikes on weakened foes.',
      aggression: 1.08,
      expansion: 0.96,
      scienceWeight: 1.32,
      wonderWeight: 0.9,
      tradeWeight: 0.88,
      warmongerSensitivity: 0.65,
    },
    units: {
      1: makeEra1Roster(
        {
          name: 'Skeleton Legion',
          roleLabel: 'Risen Phalanx',
          isRanged: false,
          range: 1,
          move: 2,
          hpMod: 0.95,
          atkMod: 1.0,
          costMod: 0.85,
          attackVisual: 'sword',
          silhouette: 'necro_skeleton',
        },
        {
          name: 'Dread Acolyte',
          roleLabel: 'Soul Caster',
          isRanged: true,
          range: 2,
          move: 2,
          hpMod: 0.9,
          atkMod: 1.12,
          attackVisual: 'necrotic',
          silhouette: 'necro_banshee',
        },
        {
          name: 'Dread Knight',
          roleLabel: 'Flanking Cavalry',
          isRanged: false,
          range: 1,
          move: 4,
          hpMod: 1.12,
          atkMod: 1.14,
          defMod: 1.0,
          costMod: 1.25,
          flankBonus: 1.35,
          attackVisual: 'necrotic',
          silhouette: 'necro_rider',
        },
        {
          name: 'Bone Ballista',
          roleLabel: 'Siege Engine',
          isRanged: true,
          range: 3,
          move: 1,
          hpMod: 0.96,
          atkMod: 1.2,
          defMod: 0.78,
          costMod: 1.32,
          siegeBonus: 1.65,
          attackVisual: 'necrotic',
          silhouette: 'necro_hearse',
        }
      ),
      2: makeEraPair(
        2,
        {
          slot: 'ranged',
          name: 'Wailing Banshee',
          roleLabel: 'Spectral Caster',
          isRanged: true,
          range: 2,
          move: 3,
          hpMod: 0.88,
          atkMod: 1.18,
          attackVisual: 'necrotic',
          silhouette: 'necro_banshee',
          flying: true,
        },
        {
          slot: 'cavalry',
          name: 'Death Rider',
          roleLabel: 'Dread Cavalry',
          isRanged: false,
          range: 1,
          move: 4,
          hpMod: 1.18,
          atkMod: 1.18,
          attackVisual: 'sword',
          silhouette: 'necro_rider',
        },
        [
          {
            slot: 'melee',
            name: 'Armored Ghoul',
            roleLabel: 'Crypt Guard',
            isRanged: false,
            range: 1,
            move: 2,
            hpMod: 1.18,
            atkMod: 1.08,
            defMod: 1.16,
            attackVisual: 'sword',
            silhouette: 'necro_ghoul',
          },
          {
            slot: 'siege',
            name: 'Blight Catapult',
            roleLabel: 'Necrotic Siege',
            isRanged: true,
            range: 3,
            move: 2,
            hpMod: 1.0,
            atkMod: 1.22,
            attackVisual: 'necrotic',
            silhouette: 'necro_hearse',
          },
        ]
      ),
      3: makeEraPair(
        3,
        {
          slot: 'melee',
          name: 'Flesh Abomination',
          roleLabel: 'Stitched Titan',
          isRanged: false,
          range: 1,
          move: 2,
          hpMod: 1.45,
          atkMod: 1.2,
          defMod: 1.25,
          attackVisual: 'sword',
          silhouette: 'necro_abom',
        },
        {
          slot: 'siege',
          name: 'Plague Hearse',
          roleLabel: 'Soul Wagon',
          isRanged: true,
          range: 3,
          move: 3,
          hpMod: 1.05,
          atkMod: 1.24,
          attackVisual: 'necrotic',
          silhouette: 'necro_hearse',
        },
        [
          {
            slot: 'ranged',
            name: 'Soul Reaver',
            roleLabel: 'Necro Arcanist',
            isRanged: true,
            range: 2,
            move: 3,
            hpMod: 0.96,
            atkMod: 1.22,
            attackVisual: 'necrotic',
            silhouette: 'necro_banshee',
            flying: true,
          },
          {
            slot: 'cavalry',
            name: 'Phantom Charger',
            roleLabel: 'Spectral Cavalry',
            isRanged: false,
            range: 1,
            move: 4,
            hpMod: 1.22,
            atkMod: 1.22,
            attackVisual: 'necrotic',
            silhouette: 'necro_rider',
          },
        ]
      ),
      4: makeEraPair(
        4,
        {
          slot: 'ranged',
          name: 'Bone Dragon',
          roleLabel: 'Undead Wyrm',
          isRanged: true,
          range: 2,
          move: 4,
          hpMod: 1.32,
          atkMod: 1.32,
          attackVisual: 'necrotic',
          silhouette: 'necro_dragon',
          flying: true,
        },
        {
          slot: 'melee',
          name: 'Dread Death Knight',
          roleLabel: 'Grave Champion',
          isRanged: false,
          range: 1,
          move: 3,
          hpMod: 1.35,
          atkMod: 1.34,
          defMod: 1.35,
          attackVisual: 'necrotic',
          silhouette: 'necro_knight',
        },
        [
          {
            slot: 'cavalry',
            name: 'Abyssal Nightmare',
            roleLabel: 'Dread Lancer',
            isRanged: false,
            range: 1,
            move: 5,
            hpMod: 1.26,
            atkMod: 1.3,
            attackVisual: 'necrotic',
            silhouette: 'necro_knight',
          },
          {
            slot: 'siege',
            name: 'Crypt Colossus',
            roleLabel: 'Bone Artillery',
            isRanged: true,
            range: 3,
            move: 2,
            hpMod: 1.15,
            atkMod: 1.36,
            attackVisual: 'necrotic',
            silhouette: 'necro_citadel',
          },
        ]
      ),
      5: makeEraPair(
        5,
        {
          slot: 'siege',
          name: 'Soul Citadel',
          roleLabel: 'Floating Ossuary',
          isRanged: true,
          range: 3,
          move: 3,
          hpMod: 1.45,
          atkMod: 1.35,
          attackVisual: 'necrotic',
          silhouette: 'necro_citadel',
          flying: true,
        },
        {
          slot: 'ranged',
          name: 'Lich Sovereign',
          roleLabel: 'Arch-Necromancer',
          isRanged: true,
          range: 4,
          move: 3,
          hpMod: 1.15,
          atkMod: 1.5,
          attackVisual: 'necrotic',
          silhouette: 'necro_lich',
          flying: true,
        },
        [
          {
            slot: 'melee',
            name: 'Ebon Revenant',
            roleLabel: 'Immortal Guard',
            isRanged: false,
            range: 1,
            move: 3,
            hpMod: 1.45,
            atkMod: 1.38,
            defMod: 1.4,
            attackVisual: 'necrotic',
            silhouette: 'necro_knight',
          },
          {
            slot: 'cavalry',
            name: 'Frost Wyrm Rider',
            roleLabel: 'Mythic Flanker',
            isRanged: false,
            range: 1,
            move: 5,
            hpMod: 1.34,
            atkMod: 1.4,
            attackVisual: 'necrotic',
            silhouette: 'necro_dragon',
            flying: true,
          },
        ]
      ),
    },
  },

  draconic: {
    id: 'draconic',
    name: 'Ember Dominion',
    subtitle: 'Divine Bloodline',
    color: '#ef4444',
    colorSoft: 'rgba(239, 68, 68, 0.15)',
    colorGlow: '#f87171',
    traitTitle: 'Apex Bloodline',
    traitDescription: 'Units cost +40% Gold, gain +50% HP/Attack, ignore terrain Era 3+.',
    personality: {
      archetype: 'aggressive_conqueror',
      title: 'Aggressive Conqueror',
      summary: 'Trains elite warhosts and relentlessly seeks Domination Victory.',
      aggression: 1.45,
      expansion: 1.1,
      scienceWeight: 0.9,
      wonderWeight: 0.8,
      tradeWeight: 0.68,
      warmongerSensitivity: 0.3,
    },
    units: {
      1: makeEra1Roster(
        {
          name: 'Dragonborn Vanguard',
          roleLabel: 'Scaled Phalanx',
          isRanged: false,
          range: 1,
          move: 2,
          hpMod: 1.15,
          atkMod: 1.1,
          attackVisual: 'sword',
          silhouette: 'drake_vanguard',
        },
        {
          name: 'Ember Acolyte',
          roleLabel: 'Flame Invoker',
          isRanged: true,
          range: 2,
          move: 2,
          hpMod: 0.94,
          atkMod: 1.14,
          attackVisual: 'fire',
          silhouette: 'drake_pyro',
        },
        {
          name: 'Raptor Lancer',
          roleLabel: 'Flanking Cavalry',
          isRanged: false,
          range: 1,
          move: 4,
          hpMod: 1.16,
          atkMod: 1.15,
          defMod: 1.05,
          costMod: 1.28,
          flankBonus: 1.35,
          attackVisual: 'fire',
          silhouette: 'drake_knight',
        },
        {
          name: 'Siege Wyrm',
          roleLabel: 'Flame Artillery',
          isRanged: true,
          range: 3,
          move: 1,
          hpMod: 1.14,
          atkMod: 1.22,
          defMod: 0.9,
          costMod: 1.4,
          siegeBonus: 1.65,
          attackVisual: 'fire',
          silhouette: 'drake_fire',
        }
      ),
      2: makeEraPair(
        2,
        {
          slot: 'cavalry',
          name: 'Drake Knight',
          roleLabel: 'Lance Rider',
          isRanged: false,
          range: 1,
          move: 4,
          hpMod: 1.22,
          atkMod: 1.18,
          attackVisual: 'sword',
          silhouette: 'drake_knight',
        },
        {
          slot: 'ranged',
          name: 'Flame Pyromancer',
          roleLabel: 'Cinder Evoker',
          isRanged: true,
          range: 3,
          move: 2,
          hpMod: 0.92,
          atkMod: 1.24,
          attackVisual: 'fire',
          silhouette: 'drake_pyro',
        },
        [
          {
            slot: 'melee',
            name: 'Cinder Halberdier',
            roleLabel: 'Scaled Infantry',
            isRanged: false,
            range: 1,
            move: 2,
            hpMod: 1.22,
            atkMod: 1.12,
            defMod: 1.2,
            attackVisual: 'sword',
            silhouette: 'drake_vanguard',
          },
          {
            slot: 'siege',
            name: 'Young Flame Wyvern',
            roleLabel: 'Siege Drake',
            isRanged: true,
            range: 3,
            move: 2,
            hpMod: 1.12,
            atkMod: 1.24,
            attackVisual: 'fire',
            silhouette: 'drake_wyvern',
            flying: true,
          },
        ]
      ),
      3: makeEraPair(
        3,
        {
          slot: 'ranged',
          name: 'Adult Fire Dragon',
          roleLabel: 'Sky Tyrant',
          isRanged: true,
          range: 2,
          move: 4,
          hpMod: 1.35,
          atkMod: 1.3,
          attackVisual: 'fire',
          silhouette: 'drake_fire',
          flying: true,
        },
        {
          slot: 'melee',
          name: 'Golden Scale Guard',
          roleLabel: 'Royal Sentinel',
          isRanged: false,
          range: 1,
          move: 3,
          hpMod: 1.3,
          defMod: 1.4,
          atkMod: 1.2,
          attackVisual: 'sword',
          silhouette: 'drake_guard',
        },
        [
          {
            slot: 'cavalry',
            name: 'Sky Wyvern Lancer',
            roleLabel: 'Aerial Flanker',
            isRanged: false,
            range: 1,
            move: 5,
            hpMod: 1.26,
            atkMod: 1.24,
            attackVisual: 'fire',
            silhouette: 'drake_wyvern',
            flying: true,
          },
          {
            slot: 'siege',
            name: 'Magma Bombard Drake',
            roleLabel: 'Siege Wyrm',
            isRanged: true,
            range: 3,
            move: 3,
            hpMod: 1.24,
            atkMod: 1.32,
            attackVisual: 'fire',
            silhouette: 'drake_fire',
            flying: true,
          },
        ]
      ),
      4: makeEraPair(
        4,
        {
          slot: 'ranged',
          name: 'Elder Storm Wyrm',
          roleLabel: 'Tempest Sovereign',
          isRanged: true,
          range: 3,
          move: 4,
          hpMod: 1.4,
          atkMod: 1.36,
          attackVisual: 'laser',
          silhouette: 'drake_storm',
          flying: true,
        },
        {
          slot: 'siege',
          name: 'Cataclysm Drake',
          roleLabel: 'Siege Dragon',
          isRanged: true,
          range: 3,
          move: 3,
          hpMod: 1.45,
          atkMod: 1.38,
          attackVisual: 'fire',
          silhouette: 'drake_cataclysm',
          flying: true,
        },
        [
          {
            slot: 'melee',
            name: 'Obsidian Dragonkin',
            roleLabel: 'Mythic Vanguard',
            isRanged: false,
            range: 1,
            move: 3,
            hpMod: 1.44,
            atkMod: 1.3,
            defMod: 1.42,
            attackVisual: 'fire',
            silhouette: 'drake_guard',
          },
          {
            slot: 'cavalry',
            name: 'Stormwing Striker',
            roleLabel: 'Tempest Flanker',
            isRanged: false,
            range: 1,
            move: 5,
            hpMod: 1.32,
            atkMod: 1.34,
            attackVisual: 'laser',
            silhouette: 'drake_storm',
            flying: true,
          },
        ]
      ),
      5: makeEraPair(
        5,
        {
          slot: 'siege',
          name: 'World-Eater Dragon',
          roleLabel: 'Apex Calamity',
          isRanged: true,
          range: 4,
          move: 4,
          hpMod: 1.55,
          atkMod: 1.48,
          attackVisual: 'fire',
          silhouette: 'drake_worldeater',
          flying: true,
        },
        {
          slot: 'ranged',
          name: 'Primordial Avatar',
          roleLabel: 'God-Flame Incarnate',
          isRanged: true,
          range: 3,
          move: 4,
          hpMod: 1.4,
          atkMod: 1.52,
          attackVisual: 'fire',
          silhouette: 'drake_avatar',
          flying: true,
        },
        [
          {
            slot: 'melee',
            name: 'Sunfire Dragonlord',
            roleLabel: 'Apex Vanguard',
            isRanged: false,
            range: 1,
            move: 3,
            hpMod: 1.55,
            atkMod: 1.42,
            defMod: 1.5,
            attackVisual: 'fire',
            silhouette: 'drake_guard',
          },
          {
            slot: 'cavalry',
            name: 'Solar Comet Wyrm',
            roleLabel: 'Astral Charger',
            isRanged: false,
            range: 1,
            move: 5,
            hpMod: 1.42,
            atkMod: 1.44,
            attackVisual: 'fire',
            silhouette: 'drake_worldeater',
            flying: true,
          },
        ]
      ),
    },
  },
};

export const FACTION_LIST: FactionDef[] = [
  FACTIONS.terran,
  FACTIONS.sylvan,
  FACTIONS.devourer,
  FACTIONS.ironforge,
  FACTIONS.necropolis,
  FACTIONS.draconic,
];

export interface TechBonuses {
  meleeAtkPct: number;
  meleeDefBonus: number;
  cavalryAtkPct: number;
  cavalryMoveBonus: number;
  allGroundMoveBonus: number;
  rangedAtkPct: number;
  rangedRangeBonus: number;
  siegeAtkPct: number;
  cityDefensePct: number;
  cityMaxHpBonus: number;
  goldPerTurnBonus: number;
  sciencePerTurnBonus: number;
  turnHealBonus: number;
  canBuildBridges: boolean;
  canEmbarkWater: boolean;
  canTraverseMountains: boolean;
  fastTerrain: boolean;
  ignoreAllTerrain: boolean;
  uniqueUnitUnlocked: boolean;
  ascensionProjectUnlocked: boolean;
  unlockedBuildings: CityBuildingId[];
  unlockedRowEras: Record<1 | 2 | 3 | 4, number>;
}

export function computeTechBonuses(
  factionId: FactionId,
  researchedTechIds: string[] = []
): TechBonuses {
  const out: TechBonuses = {
    meleeAtkPct: 0,
    meleeDefBonus: 0,
    cavalryAtkPct: 0,
    cavalryMoveBonus: 0,
    allGroundMoveBonus: 0,
    rangedAtkPct: 0,
    rangedRangeBonus: 0,
    siegeAtkPct: 0,
    cityDefensePct: 0,
    cityMaxHpBonus: 0,
    goldPerTurnBonus: 0,
    sciencePerTurnBonus: 0,
    turnHealBonus: 0,
    canBuildBridges: false,
    canEmbarkWater: false,
    canTraverseMountains: false,
    fastTerrain: false,
    ignoreAllTerrain: false,
    uniqueUnitUnlocked: false,
    ascensionProjectUnlocked: false,
    unlockedBuildings: [],
    unlockedRowEras: {
      1: 1, // Melee starts unlocked in Era 1
      2: 0, // Cavalry locked until Stirrups & Saddles
      3: 1, // Ranged starts unlocked in Era 1
      4: 0, // Siege locked until Timber Siegecraft
    },
  };

  for (const tid of researchedTechIds) {
    const node = getResolvedTechNode(tid, factionId);
    if (!node) continue;
    const ef = node.effect;
    if (ef.meleeAtkPct) out.meleeAtkPct += ef.meleeAtkPct;
    if (ef.meleeDefBonus) out.meleeDefBonus += ef.meleeDefBonus;
    if (ef.cavalryAtkPct) out.cavalryAtkPct += ef.cavalryAtkPct;
    if (ef.cavalryMoveBonus) out.cavalryMoveBonus += ef.cavalryMoveBonus;
    if (ef.allGroundMoveBonus) out.allGroundMoveBonus += ef.allGroundMoveBonus;
    if (ef.rangedAtkPct) out.rangedAtkPct += ef.rangedAtkPct;
    if (ef.rangedRangeBonus) out.rangedRangeBonus += ef.rangedRangeBonus;
    if (ef.siegeAtkPct) out.siegeAtkPct += ef.siegeAtkPct;
    if (ef.cityDefensePct) out.cityDefensePct += ef.cityDefensePct;
    if (ef.cityMaxHpBonus) out.cityMaxHpBonus += ef.cityMaxHpBonus;
    if (ef.goldPerTurnBonus) out.goldPerTurnBonus += ef.goldPerTurnBonus;
    if (ef.sciencePerTurnBonus) out.sciencePerTurnBonus += ef.sciencePerTurnBonus;
    if (ef.turnHealBonus) out.turnHealBonus += ef.turnHealBonus;
    if (ef.unlocksBridgeBuilding) out.canBuildBridges = true;
    if (ef.unlocksWaterEmbarkation) out.canEmbarkWater = true;
    if (ef.unlocksMountainTraversal) out.canTraverseMountains = true;
    if (ef.fastTerrain) out.fastTerrain = true;
    if (ef.ignoreAllTerrain) out.ignoreAllTerrain = true;
    if (ef.unlocksUniqueUnit) out.uniqueUnitUnlocked = true;
    if (ef.unlocksAscensionProject) out.ascensionProjectUnlocked = true;
    if (ef.unlocksBuilding && !out.unlockedBuildings.includes(ef.unlocksBuilding)) {
      out.unlockedBuildings.push(ef.unlocksBuilding);
    }
    if (ef.unlocksEraUnit && (node.row === 1 || node.row === 2 || node.row === 3 || node.row === 4)) {
      out.unlockedRowEras[node.row] = Math.max(out.unlockedRowEras[node.row], ef.unlocksEraUnit);
    }
  }

  return out;
}

function applyFactionPassiveModifiers(
  factionId: FactionId,
  raw: UnitBlueprint,
  researchedTechIds?: string[],
  doctrine?: DoctrineId | null,
  factionEra: Era = 1
): UnitBlueprint {
  let maxHp = raw.maxHp;
  let attack = raw.attack;
  let defense = raw.defense;
  let range = raw.range;
  let move = raw.move;
  let cost = raw.cost;

  if (!raw.isUnique) {
    if (factionId === 'sylvan' && raw.isRanged) {
      attack = Math.round(attack * 1.2);
    }
    if (factionId === 'devourer') {
      cost = Math.round(cost * 0.8);
    }
    if (factionId === 'ironforge') {
      defense = Math.round(defense * 1.25);
    }
    if (factionId === 'draconic') {
      cost = Math.round(cost * 1.4);
      maxHp = Math.round(maxHp * 1.5);
      attack = Math.round(attack * 1.5);
    }
  }

  if (researchedTechIds && researchedTechIds.length > 0) {
    const bonuses = computeTechBonuses(factionId, researchedTechIds);
    if (raw.slot === 'melee') {
      attack = Math.round(attack * (1 + bonuses.meleeAtkPct / 100));
      defense += bonuses.meleeDefBonus;
    } else if (raw.slot === 'cavalry') {
      attack = Math.round(attack * (1 + bonuses.cavalryAtkPct / 100));
      move += bonuses.cavalryMoveBonus;
    } else if (raw.slot === 'ranged') {
      attack = Math.round(attack * (1 + bonuses.rangedAtkPct / 100));
      range += bonuses.rangedRangeBonus;
    } else if (raw.slot === 'siege') {
      attack = Math.round(attack * (1 + bonuses.siegeAtkPct / 100));
    } else if (raw.slot === 'unique') {
      const atkPct = raw.isRanged ? bonuses.rangedAtkPct : bonuses.meleeAtkPct;
      attack = Math.round(attack * (1 + atkPct / 100));
      defense += Math.round(bonuses.meleeDefBonus * 0.75);
    }

    if (!raw.flying) {
      move += bonuses.allGroundMoveBonus;
    }
  }

  if (doctrine && factionEra >= 2 && !raw.isCivilian) {
    const docBonuses = computeDoctrineBonuses(doctrine, factionEra);
    if (docBonuses.unitAtkPct > 0) {
      attack = Math.round(attack * (1 + docBonuses.unitAtkPct / 100));
    }
    if (docBonuses.rangedArcaneAtkPct > 0 && (raw.isRanged || raw.attackVisual === 'arcane')) {
      attack = Math.round(attack * (1 + docBonuses.rangedArcaneAtkPct / 100));
    }
    if (docBonuses.unitDefBonus > 0) {
      defense += docBonuses.unitDefBonus;
    }
    if (docBonuses.unitMoveBonus > 0) {
      move += docBonuses.unitMoveBonus;
    }
  }

  return {
    ...raw,
    maxHp,
    attack,
    defense,
    range,
    move,
    cost,
    strategicResourceReq: raw.strategicResourceReq ?? getUnitStrategicRequirement(raw.slot),
  };
}

/**
 * Returns all effective recruitable unit blueprints for a faction & era.
 */
export function getEraBlueprints(
  factionId: FactionId,
  era: Era,
  researchedTechIds?: string[],
  doctrine?: DoctrineId | null,
  factionEra: Era = era
): UnitBlueprint[] {
  return FACTIONS[factionId].units[era].map((raw) =>
    applyFactionPassiveModifiers(factionId, raw, researchedTechIds, doctrine, factionEra)
  );
}

export const CIVILIAN_BLUEPRINTS: Record<
  'settler' | 'builder' | 'caravan' | 'trade_ship',
  UnitBlueprint
> = {
  settler: {
    slot: 'settler',
    name: 'Settler',
    roleLabel: 'City Founder',
    isRanged: false,
    isCivilian: true,
    maxHp: 50,
    attack: 0,
    defense: 4,
    range: 0,
    move: 2,
    cost: 120,
    attackVisual: 'sword',
    silhouette: 'civilian_settler',
  },
  builder: {
    slot: 'builder',
    name: 'Builder',
    roleLabel: 'Artisan (3 Charges)',
    isRanged: false,
    isCivilian: true,
    maxCharges: 3,
    maxHp: 55,
    attack: 0,
    defense: 5,
    range: 0,
    move: 2,
    cost: 60,
    attackVisual: 'sword',
    silhouette: 'civilian_builder',
  },
  caravan: {
    slot: 'caravan',
    name: 'Caravan',
    roleLabel: 'Land Trader (Range 6)',
    isRanged: false,
    isCivilian: true,
    tradeRange: 6,
    tradeYieldMult: 1.0,
    maxHp: 50,
    attack: 0,
    defense: 4,
    range: 0,
    move: 2,
    cost: 65,
    attackVisual: 'sword',
    silhouette: 'civilian_caravan',
  },
  trade_ship: {
    slot: 'trade_ship',
    name: 'Trade Ship',
    roleLabel: 'Naval Trader (Range 10 · 1.5x Yield)',
    isRanged: false,
    isCivilian: true,
    tradeRange: 10,
    tradeYieldMult: 1.5,
    maxHp: 60,
    attack: 0,
    defense: 5,
    range: 0,
    move: 3,
    cost: 90,
    attackVisual: 'sword',
    silhouette: 'civilian_tradeship',
  },
};

/**
 * Returns effective unit stats after applying faction passive modifiers & researched tech bonuses.
 */
export function getEffectiveBlueprint(
  factionId: FactionId,
  era: Era,
  slot: UnitSlot,
  researchedTechIds?: string[],
  doctrine?: DoctrineId | null,
  factionEra: Era = era
): UnitBlueprint {
  if (
    slot === 'settler' ||
    slot === 'builder' ||
    slot === 'caravan' ||
    slot === 'trade_ship'
  ) {
    return CIVILIAN_BLUEPRINTS[slot];
  }

  if (slot === 'unique') {
    return applyFactionPassiveModifiers(
      factionId,
      FACTION_UNIQUE_UNITS[factionId],
      researchedTechIds,
      doctrine,
      factionEra
    );
  }

  const roster = FACTIONS[factionId].units[era];
  const exact = roster.find((u) => u.slot === slot);
  const raw =
    exact ??
    (slot === 'cavalry' || slot === 'melee'
      ? roster.find((u) => !u.isRanged) ?? roster[0]
      : roster.find((u) => u.isRanged) ?? roster[roster.length - 1]);

  return applyFactionPassiveModifiers(factionId, raw, researchedTechIds, doctrine, factionEra);
}
