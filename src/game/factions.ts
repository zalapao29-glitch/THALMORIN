import { Era, FactionDef, FactionId, UnitBlueprint } from './types';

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

export const ERA_ADVANCE_COST: Record<Era, { science: number; gold: number } | null> = {
  1: { science: 45, gold: 90 },
  2: { science: 80, gold: 150 },
  3: { science: 130, gold: 240 },
  4: { science: 200, gold: 360 },
  5: null,
};

function makeEraPair(
  era: Era,
  p: {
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
  },
  s: {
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
  }
): [UnitBlueprint, UnitBlueprint] {
  const baseHp = 85 + (era - 1) * 42;
  const baseAtk = 26 + (era - 1) * 14;
  const baseDef = 10 + (era - 1) * 7;
  const baseCost = 45 + (era - 1) * 28;

  const primary: UnitBlueprint = {
    slot: 'primary',
    name: p.name,
    roleLabel: p.roleLabel,
    isRanged: p.isRanged,
    maxHp: Math.round(baseHp * (p.hpMod ?? 1.1)),
    attack: Math.round(baseAtk * (p.atkMod ?? 1.0)),
    defense: Math.round(baseDef * (p.defMod ?? 1.15)),
    range: p.range,
    move: p.move,
    cost: Math.round(baseCost * (p.costMod ?? 1.0)),
    attackVisual: p.attackVisual,
    silhouette: p.silhouette,
    flying: p.flying,
  };

  const secondary: UnitBlueprint = {
    slot: 'secondary',
    name: s.name,
    roleLabel: s.roleLabel,
    isRanged: s.isRanged,
    maxHp: Math.round(baseHp * (s.hpMod ?? 0.88)),
    attack: Math.round(baseAtk * (s.atkMod ?? 1.12)),
    defense: Math.round(baseDef * (s.defMod ?? 0.85)),
    range: s.range,
    move: s.move,
    cost: Math.round(baseCost * (s.costMod ?? 1.1)),
    attackVisual: s.attackVisual,
    silhouette: s.silhouette,
    flying: s.flying,
  };

  return [primary, secondary];
}

export const FACTIONS: Record<FactionId, FactionDef> = {
  terran: {
    id: 'terran',
    name: 'The Terran Empire',
    subtitle: 'Tech & War Machines',
    color: '#3b82f6',
    colorSoft: 'rgba(59, 130, 246, 0.22)',
    colorGlow: '#60a5fa',
    traitTitle: 'Imperial Treasury',
    traitDescription: '+15% Gold income from all cities.',
    units: {
      1: makeEraPair(
        1,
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
        }
      ),
      2: makeEraPair(
        2,
        {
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
        }
      ),
      3: makeEraPair(
        3,
        {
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
        }
      ),
      4: makeEraPair(
        4,
        {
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
        }
      ),
      5: makeEraPair(
        5,
        {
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
        }
      ),
    },
  },

  sylvan: {
    id: 'sylvan',
    name: 'Sylvan Highborn',
    subtitle: 'Pure Arcane & Nature',
    color: '#10b981',
    colorSoft: 'rgba(16, 185, 129, 0.22)',
    colorGlow: '#34d399',
    traitTitle: 'Canopy Mastery',
    traitDescription: 'No Forest movement penalty; +20% Ranged attack.',
    units: {
      1: makeEraPair(
        1,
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
          name: 'Ancient Treant',
          roleLabel: 'Grove Warden',
          isRanged: false,
          range: 1,
          move: 2,
          hpMod: 1.35,
          defMod: 1.35,
          atkMod: 1.0,
          attackVisual: 'sword',
          silhouette: 'sylvan_treant',
        }
      ),
      2: makeEraPair(
        2,
        {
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
          name: 'Runewood Golem',
          roleLabel: 'Living Sentinel',
          isRanged: false,
          range: 1,
          move: 2,
          hpMod: 1.35,
          defMod: 1.3,
          attackVisual: 'sword',
          silhouette: 'sylvan_golem',
        }
      ),
      3: makeEraPair(
        3,
        {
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
        }
      ),
      4: makeEraPair(
        4,
        {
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
        }
      ),
      5: makeEraPair(
        5,
        {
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
        }
      ),
    },
  },

  devourer: {
    id: 'devourer',
    name: 'The Devourer Hive',
    subtitle: 'Bio-Swarm & Mutation',
    color: '#a855f7',
    colorSoft: 'rgba(168, 85, 247, 0.22)',
    colorGlow: '#c084fc',
    traitTitle: 'Rapid Swarm',
    traitDescription: 'Units heal +15 HP at turn start and cost 20% less.',
    units: {
      1: makeEraPair(
        1,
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
        }
      ),
      2: makeEraPair(
        2,
        {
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
        }
      ),
      3: makeEraPair(
        3,
        {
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
          name: 'Spine Mortar',
          roleLabel: 'Living Artillery',
          isRanged: true,
          range: 3,
          move: 2,
          hpMod: 0.95,
          atkMod: 1.26,
          attackVisual: 'acid',
          silhouette: 'hive_mortar',
        }
      ),
      4: makeEraPair(
        4,
        {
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
          name: 'Plague Sporebeast',
          roleLabel: 'Blight Bombardier',
          isRanged: true,
          range: 3,
          move: 2,
          hpMod: 1.1,
          atkMod: 1.28,
          attackVisual: 'acid',
          silhouette: 'hive_sporebeast',
        }
      ),
      5: makeEraPair(
        5,
        {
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
        }
      ),
    },
  },

  ironforge: {
    id: 'ironforge',
    name: 'Ironforge Dwarves',
    subtitle: 'Rune Engineering',
    color: '#f59e0b',
    colorSoft: 'rgba(245, 158, 11, 0.22)',
    colorGlow: '#fbbf24',
    traitTitle: 'Mountain Bastion',
    traitDescription: '+25% Defense; traverse Mountains without penalty.',
    units: {
      1: makeEraPair(
        1,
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
        }
      ),
      2: makeEraPair(
        2,
        {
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
          name: 'Steam Mortar',
          roleLabel: 'Siege Crew',
          isRanged: true,
          range: 3,
          move: 2,
          hpMod: 0.95,
          atkMod: 1.24,
          attackVisual: 'cannon',
          silhouette: 'dwarf_mortar',
        }
      ),
      3: makeEraPair(
        3,
        {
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
          name: 'Rail Cannon',
          roleLabel: 'Runic Battery',
          isRanged: true,
          range: 3,
          move: 2,
          hpMod: 1.0,
          atkMod: 1.32,
          attackVisual: 'cannon',
          silhouette: 'dwarf_rail',
        }
      ),
      4: makeEraPair(
        4,
        {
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
          name: 'Thermal Siege Cannon',
          roleLabel: 'Magma Artillery',
          isRanged: true,
          range: 4,
          move: 2,
          hpMod: 1.05,
          atkMod: 1.38,
          attackVisual: 'fire',
          silhouette: 'dwarf_thermal',
        }
      ),
      5: makeEraPair(
        5,
        {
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
        }
      ),
    },
  },

  necropolis: {
    id: 'necropolis',
    name: 'The Necropolis',
    subtitle: 'Dark Necromancy',
    color: '#14b8a6',
    colorSoft: 'rgba(20, 184, 166, 0.22)',
    colorGlow: '#2dd4bf',
    traitTitle: 'Soul Harvest',
    traitDescription: 'Killing an enemy unit raises an Undead Minion on that hex.',
    units: {
      1: makeEraPair(
        1,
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
          name: 'Armored Ghoul',
          roleLabel: 'Flesh Ripper',
          isRanged: false,
          range: 1,
          move: 3,
          hpMod: 1.1,
          atkMod: 1.12,
          attackVisual: 'sword',
          silhouette: 'necro_ghoul',
        }
      ),
      2: makeEraPair(
        2,
        {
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
          name: 'Death Rider',
          roleLabel: 'Dread Cavalry',
          isRanged: false,
          range: 1,
          move: 3,
          hpMod: 1.18,
          atkMod: 1.18,
          attackVisual: 'sword',
          silhouette: 'necro_rider',
        }
      ),
      3: makeEraPair(
        3,
        {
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
          name: 'Plague Hearse',
          roleLabel: 'Soul Wagon',
          isRanged: true,
          range: 3,
          move: 3,
          hpMod: 1.05,
          atkMod: 1.24,
          attackVisual: 'necrotic',
          silhouette: 'necro_hearse',
        }
      ),
      4: makeEraPair(
        4,
        {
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
        }
      ),
      5: makeEraPair(
        5,
        {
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
        }
      ),
    },
  },

  draconic: {
    id: 'draconic',
    name: 'Draconic Ascendancy',
    subtitle: 'Divine Bloodline',
    color: '#ef4444',
    colorSoft: 'rgba(239, 68, 68, 0.22)',
    colorGlow: '#f87171',
    traitTitle: 'Apex Bloodline',
    traitDescription: 'Units cost +40% Gold, gain +50% HP/Attack, ignore terrain Era 3+.',
    units: {
      1: makeEraPair(
        1,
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
          name: 'Lesser Wyvern',
          roleLabel: 'Winged Predator',
          isRanged: true,
          range: 2,
          move: 3,
          hpMod: 1.0,
          atkMod: 1.12,
          attackVisual: 'fire',
          silhouette: 'drake_wyvern',
          flying: true,
        }
      ),
      2: makeEraPair(
        2,
        {
          name: 'Drake Knight',
          roleLabel: 'Lance Rider',
          isRanged: false,
          range: 1,
          move: 3,
          hpMod: 1.22,
          atkMod: 1.18,
          attackVisual: 'sword',
          silhouette: 'drake_knight',
        },
        {
          name: 'Flame Pyromancer',
          roleLabel: 'Cinder Evoker',
          isRanged: true,
          range: 3,
          move: 2,
          hpMod: 0.92,
          atkMod: 1.24,
          attackVisual: 'fire',
          silhouette: 'drake_pyro',
        }
      ),
      3: makeEraPair(
        3,
        {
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
        }
      ),
      4: makeEraPair(
        4,
        {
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
          name: 'Cataclysm Drake',
          roleLabel: 'Siege Dragon',
          isRanged: true,
          range: 2,
          move: 3,
          hpMod: 1.45,
          atkMod: 1.38,
          attackVisual: 'fire',
          silhouette: 'drake_cataclysm',
          flying: true,
        }
      ),
      5: makeEraPair(
        5,
        {
          name: 'World-Eater Dragon',
          roleLabel: 'Apex Calamity',
          isRanged: true,
          range: 3,
          move: 4,
          hpMod: 1.55,
          atkMod: 1.48,
          attackVisual: 'fire',
          silhouette: 'drake_worldeater',
          flying: true,
        },
        {
          name: 'Primordial Avatar',
          roleLabel: 'God-Flame Incarnate',
          isRanged: true,
          range: 4,
          move: 4,
          hpMod: 1.4,
          atkMod: 1.52,
          attackVisual: 'fire',
          silhouette: 'drake_avatar',
          flying: true,
        }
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

/**
 * Returns effective unit stats after applying faction passive modifiers.
 */
export function getEffectiveBlueprint(factionId: FactionId, era: Era, slotIndex: 0 | 1): UnitBlueprint {
  const raw = FACTIONS[factionId].units[era][slotIndex];
  let maxHp = raw.maxHp;
  let attack = raw.attack;
  let defense = raw.defense;
  let cost = raw.cost;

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

  return {
    ...raw,
    maxHp,
    attack,
    defense,
    cost,
  };
}
