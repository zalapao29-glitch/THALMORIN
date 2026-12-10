import { getDifficultyConfig } from '../data/difficulty';
import { computeDoctrineBonuses, computeIdeologyBonuses } from '../data/doctrines';
import { CITY_BUILDINGS, getResolvedTechNode } from '../data/techTreeData';
import { WONDER_BY_ID } from '../data/wonders';
import { getFactionHappinessSummaryFromParts } from './citySystem';
import { computeTechBonuses, FACTIONS, getEffectiveBlueprint } from './factions';
import {
  areUnitsAllied,
  areUnitsHostile,
  getNeighbors,
  getTerrainDefenseBonus,
  getTerrainDefensePct,
  getUnitMoveCost,
  hexDistance,
  isCivilianUnit,
  isHexOccupiedByMilitary,
  isTraderUnit,
} from './hexMath';
import {
  CityData,
  CompletedWonderRecord,
  DoctrineId,
  Era,
  FactionId,
  HexTile,
  PromotionId,
  RuinDiscoveryResult,
  TradeRoute,
  UnitBlueprint,
  UnitInstance,
  UnitSlot,
  WorldState,
} from './types';

export const FLANKING_BONUS_PCT = 15;
export const RIFT_DESTROY_GOLD = 250;
export const RIFT_DESTROY_SCIENCE = 150;
export const RIFT_DESTROY_SCORE = 200;

export interface CombatModifierTag {
  label: string;
  valueText: string;
  kind: 'positive' | 'negative' | 'neutral';
}

export interface CombatPreview {
  targetType: 'unit' | 'city' | 'rift';
  attackerName: string;
  attackerFactionName: string;
  attackerHp: number;
  attackerMaxHp: number;
  targetName: string;
  targetFactionName: string;
  targetHp: number;
  targetMaxHp: number;
  expectedDamage: number;
  expectedCounterDamage: number;
  attackerWillDie: boolean;
  targetWillDieOrCapture: boolean;
  flankingAlliesCount: number;
  flankingBonusPct: number;
  terrainDefensePct: number;
  terrainName: string;
  modifiers: CombatModifierTag[];
}

export interface CombatOutcome {
  damageToTarget: number;
  counterDamage: number;
  targetKilled: boolean;
  attackerKilled: boolean;
  cityCaptured: boolean;
  raisedMinion: UnitInstance | null;
  spawnedSwarm: UnitInstance | null;
  rootedTarget: boolean;
  killHealed?: number;
  aoeHits: { col: number; row: number; dmg: number; killed: boolean }[];
  soulHarvested: { col: number; row: number } | null;
  clearedCampGold: number;
  plunderedTraderGold?: number;
  discoveredRuin: RuinDiscoveryResult | null;
  riftDestroyed?: {
    col: number;
    row: number;
    goldAwarded: number;
    scienceAwarded: number;
    scoreAwarded: number;
    crisisResolved: boolean;
  } | null;
}

export interface PlunderOutcome {
  plundered: boolean;
  goldAwarded: number;
  traderName: string;
  routeDestroyed: boolean;
  col: number;
  row: number;
  victimFaction: FactionId;
}

export interface FactionWonderBonuses {
  flatGold: number;
  flatScience: number;
  foodAllCities: number;
  goldIncomeMult: number;
  scienceIncomeMult: number;
  tradeGoldMult: number;
  unitAttackMult: number;
  unitDefenseFlat: number;
  unitDefenseMult: number;
  sightBonus: number;
  wonderCount: number;
  wonderScore: number;
}

export interface CombatWorldHooks {
  awardUnitXp: (world: WorldState, unit: UnitInstance, amount: number) => PromotionId | null;
  grantSoulOssuaryHarvest: (
    world: WorldState,
    deadCol: number,
    deadRow: number
  ) => { col: number; row: number } | null;
  createUnitFromBlueprint: (
    factionId: FactionId,
    slot: UnitSlot,
    col: number,
    row: number,
    era: Era,
    isMinion?: boolean,
    researchedTechIds?: string[]
  ) => UnitInstance;
  findOpenAdjacentHex: (
    world: WorldState,
    col: number,
    row: number
  ) => { col: number; row: number } | null;
  clearRogueCampIfPresent: (
    world: WorldState,
    unit: UnitInstance
  ) => { cleared: boolean; goldAwarded: number; col: number; row: number } | null;
  checkAndTriggerAncientRuin: (
    world: WorldState,
    unit: UnitInstance
  ) => RuinDiscoveryResult | null;
  transferCityTerritoryOwnership: (
    world: WorldState,
    city: CityData,
    newOwner: FactionId
  ) => void;
  completeTechResearch: (
    world: WorldState,
    factionId: FactionId,
    techId: string,
    grantInstantBonuses?: boolean
  ) => void;
  getTradeRouteForUnit: (world: WorldState, unitId: string) => TradeRoute | null;
  cancelTradeRoute: (world: WorldState, routeId: string) => boolean;
  recordCityCaptureWarmonger: (
    world: WorldState,
    conqueror: FactionId,
    prevOwner: FactionId | null,
    city: CityData
  ) => void;
}

let registeredHooks: CombatWorldHooks | null = null;

export function registerCombatWorldHooks(hooks: CombatWorldHooks) {
  registeredHooks = hooks;
}

export function isAdjacentToTerrain(
  grid: HexTile[][],
  col: number,
  row: number,
  terrain: HexTile['terrain']
): boolean {
  return getNeighbors(col, row).some((nb) => grid[nb.row]?.[nb.col]?.terrain === terrain);
}

export function computeFactionWonderBonuses(
  wonders: CompletedWonderRecord[] | undefined,
  factionId: FactionId
): FactionWonderBonuses {
  const res: FactionWonderBonuses = {
    flatGold: 0,
    flatScience: 0,
    foodAllCities: 0,
    goldIncomeMult: 0,
    scienceIncomeMult: 0,
    tradeGoldMult: 0,
    unitAttackMult: 0,
    unitDefenseFlat: 0,
    unitDefenseMult: 0,
    sightBonus: 0,
    wonderCount: 0,
    wonderScore: 0,
  };
  if (!wonders || wonders.length === 0) return res;
  for (const rec of wonders) {
    if (rec.owner !== factionId) continue;
    const def = WONDER_BY_ID[rec.wonderId];
    if (!def) continue;
    res.wonderCount += 1;
    res.wonderScore += def.scoreBonus;
    res.flatGold += def.flatGoldPerTurn;
    res.flatScience += def.flatSciencePerTurn;
    res.foodAllCities += def.foodAllCities;
    res.goldIncomeMult += def.goldIncomeMult;
    res.scienceIncomeMult += def.scienceIncomeMult;
    res.tradeGoldMult += def.tradeGoldMult;
    res.unitAttackMult += def.unitAttackMult;
    res.unitDefenseFlat += def.unitDefenseFlat;
    res.unitDefenseMult += def.unitDefenseMult;
    res.sightBonus += def.sightBonus;
  }
  return res;
}

export function getUnitBlueprintForUnit(
  unit: UnitInstance,
  era: Era,
  researchedTechIds?: string[],
  doctrine?: DoctrineId | null,
  factionEra: Era = era
): UnitBlueprint {
  if (unit.isVoid) {
    const isDreadlord = unit.voidTier === 'dreadlord';
    return {
      slot: isDreadlord ? 'ranged' : 'melee',
      name: isDreadlord ? 'Abyssal Dreadlord' : 'Void Fiend',
      roleLabel: isDreadlord ? 'Abyssal Sovereign' : 'Rift Ravager',
      isRanged: isDreadlord,
      maxHp: unit.maxHp,
      attack: unit.attack,
      defense: unit.defense,
      range: unit.range,
      move: unit.move,
      cost: 0,
      attackVisual: isDreadlord ? 'fire' : 'necrotic',
      silhouette: isDreadlord ? 'void_dreadlord' : 'void_fiend',
    };
  }
  if (unit.isRogue) {
    return {
      slot: 'melee',
      name: unit.isRebel ? 'Rebel Insurgent' : 'Rogue Bandit',
      roleLabel: unit.isRebel ? 'Civil War Rebel' : 'Outlaw Raider',
      isRanged: false,
      maxHp: unit.maxHp,
      attack: unit.attack,
      defense: unit.defense,
      range: unit.range,
      move: unit.move,
      cost: 0,
      attackVisual: 'sword',
      silhouette: 'rogue_bandit',
    };
  }
  const effectiveEra = unit.era ?? era;
  const bp = getEffectiveBlueprint(
    unit.factionId,
    effectiveEra,
    unit.slot,
    researchedTechIds,
    doctrine,
    factionEra
  );
  if (unit.isMinion) {
    if (unit.factionId === 'devourer') {
      return {
        ...bp,
        name: 'Swarm Broodling',
        roleLabel: 'Brood Swarm',
        isRanged: false,
        maxHp: unit.maxHp,
        attack: unit.attack,
        defense: unit.defense,
        range: 1,
        move: unit.move,
        attackVisual: 'acid',
      };
    }
    return {
      ...bp,
      name: 'Risen Undead Minion',
      roleLabel: 'Raised Thrall',
      isRanged: false,
      maxHp: unit.maxHp,
      attack: unit.attack,
      defense: unit.defense,
      range: 1,
      move: unit.move,
      attackVisual: 'necrotic',
    };
  }
  return bp;
}

export function getFlankingAlliesCount(
  world: WorldState,
  attacker: UnitInstance,
  targetCol: number,
  targetRow: number
): number {
  return world.units.filter(
    (u) =>
      u.id !== attacker.id &&
      u.hp > 0 &&
      !isCivilianUnit(u) &&
      u.attack > 0 &&
      areUnitsAllied(attacker, u) &&
      hexDistance({ col: u.col, row: u.row }, { col: targetCol, row: targetRow }) === 1
  ).length;
}

export function getTerrainDisplayName(terrain: HexTile['terrain']): string {
  switch (terrain) {
    case 'mountain':
      return 'Mountain';
    case 'forest':
      return 'Forest';
    case 'marsh':
      return 'Swamp';
    case 'city':
      return 'City';
    case 'water':
      return 'Water';
    case 'plains':
    default:
      return 'Plains';
  }
}

export function calculateCombatPreview(
  world: WorldState,
  attacker: UnitInstance,
  targetCol: number,
  targetRow: number
): CombatPreview | null {
  const defender = world.units.find(
    (u) => u.hp > 0 && u.col === targetCol && u.row === targetRow
  );
  const targetCity = world.cities.find((c) => c.col === targetCol && c.row === targetRow);
  const targetRift = world.crisis?.portals?.find(
    (p) => p.hp > 0 && p.col === targetCol && p.row === targetRow
  );
  if (!defender && !targetCity && !targetRift) return null;

  const dist = hexDistance(
    { col: attacker.col, row: attacker.row },
    { col: targetCol, row: targetRow }
  );
  const tile = world.grid[targetRow]?.[targetCol];
  if (!tile) return null;

  const attackerFState = attacker.isRogue ? null : world.factions[attacker.factionId];
  const attackerEra = attacker.era ?? attackerFState?.era ?? 1;
  const attackerBp = getUnitBlueprintForUnit(
    attacker,
    attackerEra,
    attackerFState?.researchedTechIds,
    attackerFState?.doctrine,
    attackerFState?.era ?? attackerEra
  );
  const attackerFactionName = attacker.isVoid
    ? 'The Abyss'
    : attacker.isRogue
    ? 'Rogue Raiders'
    : FACTIONS[attacker.factionId].name;
  const attackerDoc = attackerFState
    ? computeDoctrineBonuses(attackerFState.doctrine, attackerFState.era)
    : null;
  const attackerIdeology = attackerFState
    ? computeIdeologyBonuses(attackerFState.ideology, attackerFState.ideologyTenets)
    : null;
  const attackerHap =
    !attacker.isRogue && attackerFState
      ? getFactionHappinessSummaryFromParts(
          world.grid,
          world.cities,
          attacker.factionId,
          attackerFState,
          world.wonders,
          world.units
        )
      : null;
  const attackerWonders = !attacker.isRogue
    ? computeFactionWonderBonuses(world.wonders, attacker.factionId)
    : null;

  const hasIronforgeRuneforgeBonus =
    !attacker.isRogue &&
    attacker.factionId === 'ironforge' &&
    attacker.slot === 'siege' &&
    (isAdjacentToTerrain(world.grid, attacker.col, attacker.row, 'mountain') ||
      world.cities.some(
        (c) =>
          c.owner === 'ironforge' &&
          c.building === 'deep_runeforge' &&
          isAdjacentToTerrain(world.grid, c.col, c.row, 'mountain')
      ));

  const flankingAlliesCount = getFlankingAlliesCount(world, attacker, targetCol, targetRow);
  const flankingBonusPct = flankingAlliesCount * FLANKING_BONUS_PCT;

  const terrainDefensePct = getTerrainDefensePct(tile.terrain);
  const terrainName = getTerrainDisplayName(tile.terrain);

  const diffCfg = getDifficultyConfig(world.difficulty);
  const attackerAiCombatPct =
    !attacker.isRogue && attackerFState && !attackerFState.isPlayer ? diffCfg.aiCombatPct : 0;

  const modifiers: CombatModifierTag[] = [];

  if (defender) {
    const defenderFState = defender.isRogue ? null : world.factions[defender.factionId];
    const defenderEra = defender.era ?? defenderFState?.era ?? 1;
    const defenderBp = getUnitBlueprintForUnit(
      defender,
      defenderEra,
      defenderFState?.researchedTechIds,
      defenderFState?.doctrine,
      defenderFState?.era ?? defenderEra
    );
    const defenderBonuses = defenderFState
      ? computeTechBonuses(defender.factionId, defenderFState.researchedTechIds)
      : null;
    const defenderDoc = defenderFState
      ? computeDoctrineBonuses(defenderFState.doctrine, defenderFState.era)
      : null;
    const defenderIdeology = defenderFState
      ? computeIdeologyBonuses(defenderFState.ideology, defenderFState.ideologyTenets)
      : null;
    const defenderHap =
      !defender.isRogue && defenderFState
        ? getFactionHappinessSummaryFromParts(
            world.grid,
            world.cities,
            defender.factionId,
            defenderFState,
            world.wonders,
            world.units
          )
        : null;
    const defenderWonders = !defender.isRogue
      ? computeFactionWonderBonuses(world.wonders, defender.factionId)
      : null;

    const defenderPromos = defender.promotions ?? [];
    const attackerPromos = attacker.promotions ?? [];

    let rawAtk = attacker.attack * (1 + attacker.veterancy * 0.1);
    if (attackerPromos.includes('shock') && !attackerBp.isRanged && dist === 1) {
      rawAtk *= 1.2;
      modifiers.push({
        label: 'Shock Promo',
        valueText: '+20% Melee',
        kind: 'positive',
      });
    }
    if (attackerPromos.includes('accuracy') && attackerBp.isRanged) {
      rawAtk *= 1.2;
      modifiers.push({
        label: 'Accuracy Promo',
        valueText: '+20% Ranged',
        kind: 'positive',
      });
      if (defender.hp < defender.maxHp) {
        rawAtk *= 1.15;
        modifiers.push({
          label: 'Accuracy (Injured)',
          valueText: '+15% Atk',
          kind: 'positive',
        });
      }
    }
    if (attackerWonders && attackerWonders.unitAttackMult > 0) {
      rawAtk *= 1 + attackerWonders.unitAttackMult;
      modifiers.push({
        label: 'World Wonders',
        valueText: `+${Math.round(attackerWonders.unitAttackMult * 100)}% Atk`,
        kind: 'positive',
      });
    }
    if (flankingBonusPct > 0) {
      rawAtk *= 1 + flankingBonusPct / 100;
      modifiers.push({
        label: `Flanking (${flankingAlliesCount} ${flankingAlliesCount === 1 ? 'Ally' : 'Allies'})`,
        valueText: `+${flankingBonusPct}% Atk`,
        kind: 'positive',
      });
    }
    if ((attackerBp.flankBonus || attacker.slot === 'cavalry') && flankingAlliesCount > 0) {
      rawAtk *= 1.15;
      modifiers.push({
        label: 'Cavalry Charge',
        valueText: '+15% Atk',
        kind: 'positive',
      });
    }

    const defenderIsFortified =
      Boolean(defender.isFortified) || tile.terrain === 'city' || tile.terrain === 'mountain';
    if ((attackerBp.siegeBonus || attacker.slot === 'siege') && defenderIsFortified) {
      const sMult = attackerBp.siegeBonus ?? 1.65;
      rawAtk *= sMult;
      modifiers.push({
        label: 'Siege Assault',
        valueText: `+${Math.round((sMult - 1) * 100)}% Atk`,
        kind: 'positive',
      });
    }
    if (attackerDoc && attackerDoc.flankSiegePct > 0 && (flankingAlliesCount > 0 || defenderIsFortified)) {
      rawAtk *= 1 + attackerDoc.flankSiegePct / 100;
      modifiers.push({
        label: 'Crimson Crusade',
        valueText: `+${attackerDoc.flankSiegePct}% Atk`,
        kind: 'positive',
      });
    }
    if (hasIronforgeRuneforgeBonus) {
      rawAtk *= 1.25;
      modifiers.push({ label: 'Deep Runeforge', valueText: '+25% Atk', kind: 'positive' });
    }
    if (attackerIdeology && attackerIdeology.unitAtkPct > 0) {
      rawAtk *= 1 + attackerIdeology.unitAtkPct / 100;
      modifiers.push({
        label: 'Autocracy: Total War',
        valueText: `+${attackerIdeology.unitAtkPct}% Atk`,
        kind: 'positive',
      });
    }
    if (
      attackerIdeology &&
      attackerIdeology.woundedEnemyAtkPct > 0 &&
      defender.hp < defender.maxHp
    ) {
      rawAtk *= 1 + attackerIdeology.woundedEnemyAtkPct / 100;
      modifiers.push({
        label: 'Lightning Warfare',
        valueText: `+${attackerIdeology.woundedEnemyAtkPct}% vs Wounded`,
        kind: 'positive',
      });
    }
    if (attackerHap && attackerHap.combatPenaltyPct > 0) {
      rawAtk *= Math.max(0.25, 1 - attackerHap.combatPenaltyPct / 100);
      modifiers.push({
        label: attackerHap.unhappyTier === 3 ? 'Empire Revolt' : 'Very Unhappy',
        valueText: `-${attackerHap.combatPenaltyPct}% Combat`,
        kind: 'negative',
      });
    }
    if (attackerAiCombatPct > 0) {
      rawAtk *= 1 + attackerAiCombatPct / 100;
      modifiers.push({
        label: `${diffCfg.name} AI`,
        valueText: `+${attackerAiCombatPct}% Atk`,
        kind: 'positive',
      });
    }

    const defenderAiCombatPct =
      !defender.isRogue && defenderFState && !defenderFState.isPlayer ? diffCfg.aiCombatPct : 0;
    if (defenderAiCombatPct > 0) {
      modifiers.push({
        label: `${diffCfg.name} AI`,
        valueText: `+${defenderAiCombatPct}% Str`,
        kind: 'negative',
      });
    }

    if (terrainDefensePct > 0) {
      modifiers.push({
        label: `${terrainName} Terrain`,
        valueText: `+${terrainDefensePct}% Def`,
        kind: 'negative',
      });
    } else if (terrainDefensePct < 0) {
      modifiers.push({
        label: `${terrainName} Terrain`,
        valueText: `${terrainDefensePct}% Def`,
        kind: 'positive',
      });
    }
    if (defender.isFortified) {
      modifiers.push({ label: 'Fortification', valueText: '+6 Def', kind: 'negative' });
    }
    if (
      targetCity &&
      !defender.isRogue &&
      targetCity.owner === defender.factionId &&
      defenderDoc &&
      defenderDoc.cityDefensePct > 0
    ) {
      modifiers.push({
        label: 'Iron Bastion',
        valueText: `+${defenderDoc.cityDefensePct}% City Def`,
        kind: 'negative',
      });
    }
    if (defenderWonders && (defenderWonders.unitDefenseFlat > 0 || defenderWonders.unitDefenseMult > 0)) {
      modifiers.push({
        label: 'Wonder Aegis',
        valueText: `+${defenderWonders.unitDefenseFlat} / +${Math.round(defenderWonders.unitDefenseMult * 100)}% Def`,
        kind: 'negative',
      });
    }

    const fortifiedDefBonus = defender.isFortified ? 6 : 0;
    const cityGarrisonBonus =
      targetCity && !defender.isRogue && targetCity.owner === defender.factionId
        ? Math.round((((defenderBonuses?.cityDefensePct ?? 0) + (defenderDoc?.cityDefensePct ?? 0)) / 100) * 18) +
          (targetCity.defenseLevel - 1) * 4
        : 0;
    const moonwellForestBonus =
      !defender.isRogue &&
      defender.factionId === 'sylvan' &&
      tile.terrain === 'forest' &&
      world.cities.some((c) => c.owner === 'sylvan' && c.building === 'moonwell_sanctuary')
        ? 5
        : 0;

    const baseTerrainDef = getTerrainDefenseBonus(tile.terrain);
    const wonderDefMult = 1 + (defenderWonders?.unitDefenseMult ?? 0);
    const wonderDefFlat = defenderWonders?.unitDefenseFlat ?? 0;
    const defenderAiDefMult = 1 + defenderAiCombatPct / 100;
    const defenderHappyMult =
      defenderHap && defenderHap.combatPenaltyPct > 0
        ? Math.max(0.25, 1 - defenderHap.combatPenaltyPct / 100)
        : 1;
    if (defenderHap && defenderHap.combatPenaltyPct > 0) {
      modifiers.push({
        label: 'Target Unhappy',
        valueText: `-${defenderHap.combatPenaltyPct}% Str`,
        kind: 'positive',
      });
    }
    const terrainMult = Math.max(0.25, 1 + terrainDefensePct / 100);
    const totalRawDef =
      (defender.defense * wonderDefMult * defenderAiDefMult * defenderHappyMult +
        wonderDefFlat +
        fortifiedDefBonus +
        cityGarrisonBonus +
        moonwellForestBonus +
        baseTerrainDef) *
      terrainMult;
    const effectiveDefense = totalRawDef * (1 - (attackerBp.armorPierce ?? 0));

    const mitigation = 100 / (100 + Math.max(0, effectiveDefense));
    let dmg = Math.max(8, Math.round(rawAtk * mitigation));

    if (defenderBp.rangedResist && (dist > 1 || attackerBp.isRanged)) {
      dmg = Math.max(4, Math.round(dmg * (1 - defenderBp.rangedResist)));
      modifiers.push({
        label: 'Ranged Ward',
        valueText: `-${Math.round(defenderBp.rangedResist * 100)}% Dmg`,
        kind: 'negative',
      });
    }
    if (defenderPromos.includes('cover') && (dist > 1 || attackerBp.isRanged)) {
      dmg = Math.max(4, Math.round(dmg * 0.77));
      modifiers.push({
        label: 'Cover Promo',
        valueText: '+30% vs Ranged',
        kind: 'negative',
      });
    }
    if (defender.isCivilian) {
      dmg = Math.max(dmg, defender.hp);
    }

    const targetWillDie = dmg >= defender.hp;
    let counterDmg = 0;
    if (
      !targetWillDie &&
      dist <= defender.range &&
      dist === 1 &&
      defender.attack > 0 &&
      !defender.isCivilian
    ) {
      const atkTile = world.grid[attacker.row][attacker.col];
      const atkTerrainPct = getTerrainDefensePct(atkTile.terrain);
      const atkTerrainDef = getTerrainDefenseBonus(atkTile.terrain);
      const defenderIdeologyAtkMult = 1 + (defenderIdeology?.unitAtkPct ?? 0) / 100;
      const rawCounter =
        defender.attack *
        0.55 *
        (1 + defender.veterancy * 0.1) *
        (1 + (defenderWonders?.unitAttackMult ?? 0)) *
        defenderAiDefMult *
        defenderIdeologyAtkMult *
        defenderHappyMult;
      const atkWonderMult = 1 + (attackerWonders?.unitDefenseMult ?? 0);
      const atkWonderFlat = attackerWonders?.unitDefenseFlat ?? 0;
      const atkAiDefMult = 1 + attackerAiCombatPct / 100;
      const atkHappyMult =
        attackerHap && attackerHap.combatPenaltyPct > 0
          ? Math.max(0.25, 1 - attackerHap.combatPenaltyPct / 100)
          : 1;
      const atkTerrainMult = Math.max(0.25, 1 + atkTerrainPct / 100);
      const atkDefTotal =
        (attacker.defense * atkWonderMult * atkAiDefMult * atkHappyMult +
          atkWonderFlat +
          atkTerrainDef) *
        atkTerrainMult;
      const atkMit = 100 / (100 + Math.max(0, atkDefTotal));
      counterDmg = Math.max(5, Math.round(rawCounter * atkMit));
    }

    return {
      targetType: 'unit',
      attackerName: attackerBp.name,
      attackerFactionName,
      attackerHp: attacker.hp,
      attackerMaxHp: attacker.maxHp,
      targetName: defenderBp.name,
      targetFactionName: defender.isVoid
        ? 'The Abyss'
        : defender.isRogue
        ? 'Rogue Raiders'
        : FACTIONS[defender.factionId].name,
      targetHp: defender.hp,
      targetMaxHp: defender.maxHp,
      expectedDamage: dmg,
      expectedCounterDamage: counterDmg,
      attackerWillDie: counterDmg >= attacker.hp,
      targetWillDieOrCapture: targetWillDie,
      flankingAlliesCount,
      flankingBonusPct,
      terrainDefensePct,
      terrainName,
      modifiers,
    };
  }

  if (targetCity) {
    const attackerPromos = attacker.promotions ?? [];
    let rawAtk = attacker.attack * (1 + attacker.veterancy * 0.1);
    if (attackerPromos.includes('shock') && !attackerBp.isRanged && dist === 1) {
      rawAtk *= 1.2;
      modifiers.push({
        label: 'Shock Promo',
        valueText: '+20% Melee',
        kind: 'positive',
      });
    }
    if (attackerPromos.includes('accuracy') && attackerBp.isRanged) {
      rawAtk *= 1.2;
      modifiers.push({
        label: 'Accuracy Promo',
        valueText: '+20% Ranged',
        kind: 'positive',
      });
      if (targetCity.hp < targetCity.maxHp) {
        rawAtk *= 1.15;
        modifiers.push({
          label: 'Accuracy (Damaged)',
          valueText: '+15% Atk',
          kind: 'positive',
        });
      }
    }
    if (attackerWonders && attackerWonders.unitAttackMult > 0) {
      rawAtk *= 1 + attackerWonders.unitAttackMult;
      modifiers.push({
        label: 'World Wonders',
        valueText: `+${Math.round(attackerWonders.unitAttackMult * 100)}% Atk`,
        kind: 'positive',
      });
    }
    if (flankingBonusPct > 0) {
      rawAtk *= 1 + flankingBonusPct / 100;
      modifiers.push({
        label: `Flanking (${flankingAlliesCount} ${flankingAlliesCount === 1 ? 'Ally' : 'Allies'})`,
        valueText: `+${flankingBonusPct}% Atk`,
        kind: 'positive',
      });
    }
    if (attackerBp.siegeBonus || attacker.slot === 'siege') {
      const sMult = attackerBp.siegeBonus ?? 1.65;
      rawAtk *= sMult;
      modifiers.push({
        label: 'Siege Bonus',
        valueText: `+${Math.round((sMult - 1) * 100)}% Atk`,
        kind: 'positive',
      });
    }
    if (attackerDoc && attackerDoc.flankSiegePct > 0) {
      rawAtk *= 1 + attackerDoc.flankSiegePct / 100;
      modifiers.push({
        label: 'Crimson Crusade',
        valueText: `+${attackerDoc.flankSiegePct}% Siege`,
        kind: 'positive',
      });
    }
    if (hasIronforgeRuneforgeBonus) {
      rawAtk *= 1.25;
      modifiers.push({ label: 'Deep Runeforge', valueText: '+25% Atk', kind: 'positive' });
    }
    if (attackerIdeology && attackerIdeology.unitAtkPct > 0) {
      rawAtk *= 1 + attackerIdeology.unitAtkPct / 100;
      modifiers.push({
        label: 'Autocracy: Total War',
        valueText: `+${attackerIdeology.unitAtkPct}% Atk`,
        kind: 'positive',
      });
    }
    if (
      attackerIdeology &&
      attackerIdeology.woundedEnemyAtkPct > 0 &&
      targetCity.hp < targetCity.maxHp
    ) {
      rawAtk *= 1 + attackerIdeology.woundedEnemyAtkPct / 100;
      modifiers.push({
        label: 'Lightning Warfare',
        valueText: `+${attackerIdeology.woundedEnemyAtkPct}% vs Damaged`,
        kind: 'positive',
      });
    }
    if (attackerHap && attackerHap.combatPenaltyPct > 0) {
      rawAtk *= Math.max(0.25, 1 - attackerHap.combatPenaltyPct / 100);
      modifiers.push({
        label: attackerHap.unhappyTier === 3 ? 'Empire Revolt' : 'Very Unhappy',
        valueText: `-${attackerHap.combatPenaltyPct}% Combat`,
        kind: 'negative',
      });
    }
    if (attackerAiCombatPct > 0) {
      rawAtk *= 1 + attackerAiCombatPct / 100;
      modifiers.push({
        label: `${diffCfg.name} AI`,
        valueText: `+${attackerAiCombatPct}% Atk`,
        kind: 'positive',
      });
    }

    const ownerBonuses = targetCity.owner
      ? computeTechBonuses(targetCity.owner, world.factions[targetCity.owner]?.researchedTechIds ?? [])
      : null;
    const ownerDoc = targetCity.owner
      ? computeDoctrineBonuses(
          world.factions[targetCity.owner]?.doctrine,
          world.factions[targetCity.owner]?.era ?? 1
        )
      : null;
    const foundryDefPct =
      targetCity.building === 'grand_foundry' ? CITY_BUILDINGS.grand_foundry.cityDefensePct ?? 0 : 0;
    const totalCityDefPct =
      (ownerBonuses?.cityDefensePct ?? 0) +
      (ownerDoc?.cityDefensePct ?? 0) +
      foundryDefPct +
      terrainDefensePct;
    modifiers.push({
      label: 'Fortress Walls',
      valueText: `+${totalCityDefPct}% Def`,
      kind: 'negative',
    });

    const wallMitigation =
      100 / (100 + Math.max(0, totalCityDefPct * 1.05 + (targetCity.defenseLevel - 1) * 14));
    const dmg = Math.max(10, Math.round(rawAtk * 0.95 * wallMitigation));

    return {
      targetType: 'city',
      attackerName: attackerBp.name,
      attackerFactionName,
      attackerHp: attacker.hp,
      attackerMaxHp: attacker.maxHp,
      targetName: targetCity.name,
      targetFactionName: targetCity.owner ? FACTIONS[targetCity.owner].name : 'Neutral Fortress',
      targetHp: targetCity.hp,
      targetMaxHp: targetCity.maxHp,
      expectedDamage: dmg,
      expectedCounterDamage: 0,
      attackerWillDie: false,
      targetWillDieOrCapture: dmg >= targetCity.hp,
      flankingAlliesCount,
      flankingBonusPct,
      terrainDefensePct,
      terrainName,
      modifiers,
    };
  }

  if (targetRift && !attacker.isRogue) {
    const attackerPromos = attacker.promotions ?? [];
    let rawAtk = attacker.attack * (1 + attacker.veterancy * 0.1);
    if (attackerPromos.includes('shock') && !attackerBp.isRanged && dist === 1) {
      rawAtk *= 1.2;
      modifiers.push({
        label: 'Shock Promo',
        valueText: '+20% Melee',
        kind: 'positive',
      });
    }
    if (attackerPromos.includes('accuracy') && attackerBp.isRanged) {
      rawAtk *= 1.2;
      modifiers.push({
        label: 'Accuracy Promo',
        valueText: '+20% Ranged',
        kind: 'positive',
      });
      if (targetRift.hp < targetRift.maxHp) {
        rawAtk *= 1.15;
        modifiers.push({
          label: 'Accuracy (Damaged)',
          valueText: '+15% Atk',
          kind: 'positive',
        });
      }
    }
    if (attackerWonders && attackerWonders.unitAttackMult > 0) {
      rawAtk *= 1 + attackerWonders.unitAttackMult;
      modifiers.push({
        label: 'World Wonders',
        valueText: `+${Math.round(attackerWonders.unitAttackMult * 100)}% Atk`,
        kind: 'positive',
      });
    }
    if (flankingBonusPct > 0) {
      rawAtk *= 1 + flankingBonusPct / 100;
      modifiers.push({
        label: `Flanking (${flankingAlliesCount} ${flankingAlliesCount === 1 ? 'Ally' : 'Allies'})`,
        valueText: `+${flankingBonusPct}% Atk`,
        kind: 'positive',
      });
    }
    if (attackerBp.siegeBonus || attacker.slot === 'siege') {
      const sMult = attackerBp.siegeBonus ?? 1.65;
      rawAtk *= sMult;
      modifiers.push({
        label: 'Siege vs Rift',
        valueText: `+${Math.round((sMult - 1) * 100)}% Atk`,
        kind: 'positive',
      });
    }
    if (attackerIdeology && attackerIdeology.unitAtkPct > 0) {
      rawAtk *= 1 + attackerIdeology.unitAtkPct / 100;
      modifiers.push({
        label: 'Autocracy: Total War',
        valueText: `+${attackerIdeology.unitAtkPct}% Atk`,
        kind: 'positive',
      });
    }
    if (
      attackerIdeology &&
      attackerIdeology.woundedEnemyAtkPct > 0 &&
      targetRift.hp < targetRift.maxHp
    ) {
      rawAtk *= 1 + attackerIdeology.woundedEnemyAtkPct / 100;
      modifiers.push({
        label: 'Lightning Warfare',
        valueText: `+${attackerIdeology.woundedEnemyAtkPct}% vs Damaged`,
        kind: 'positive',
      });
    }
    if (attackerHap && attackerHap.combatPenaltyPct > 0) {
      rawAtk *= Math.max(0.25, 1 - attackerHap.combatPenaltyPct / 100);
      modifiers.push({
        label: attackerHap.unhappyTier === 3 ? 'Empire Revolt' : 'Very Unhappy',
        valueText: `-${attackerHap.combatPenaltyPct}% Combat`,
        kind: 'negative',
      });
    }
    if (attackerAiCombatPct > 0) {
      rawAtk *= 1 + attackerAiCombatPct / 100;
      modifiers.push({
        label: `${diffCfg.name} AI`,
        valueText: `+${attackerAiCombatPct}% Atk`,
        kind: 'positive',
      });
    }
    modifiers.push({
      label: 'Abyssal Ward',
      valueText: `+${targetRift.defense} Def`,
      kind: 'negative',
    });
    const riftMitigation =
      100 / (100 + Math.max(0, targetRift.defense * 2 + terrainDefensePct * 0.5));
    const dmg = Math.max(14, Math.round(rawAtk * riftMitigation));
    return {
      targetType: 'rift',
      attackerName: attackerBp.name,
      attackerFactionName,
      attackerHp: attacker.hp,
      attackerMaxHp: attacker.maxHp,
      targetName: 'Abyssal Rift Portal',
      targetFactionName: 'The Abyss',
      targetHp: targetRift.hp,
      targetMaxHp: targetRift.maxHp,
      expectedDamage: dmg,
      expectedCounterDamage: 0,
      attackerWillDie: false,
      targetWillDieOrCapture: dmg >= targetRift.hp,
      flankingAlliesCount,
      flankingBonusPct,
      terrainDefensePct,
      terrainName,
      modifiers,
    };
  }

  return null;
}

function getActiveHooks(overrides?: Partial<CombatWorldHooks>): CombatWorldHooks {
  return {
    awardUnitXp: overrides?.awardUnitXp ?? registeredHooks?.awardUnitXp ?? (() => null),
    grantSoulOssuaryHarvest:
      overrides?.grantSoulOssuaryHarvest ?? registeredHooks?.grantSoulOssuaryHarvest ?? (() => null),
    createUnitFromBlueprint:
      overrides?.createUnitFromBlueprint ??
      registeredHooks?.createUnitFromBlueprint ??
      (() => {
        throw new Error('CombatWorldHooks.createUnitFromBlueprint is not registered');
      }),
    findOpenAdjacentHex:
      overrides?.findOpenAdjacentHex ?? registeredHooks?.findOpenAdjacentHex ?? (() => null),
    clearRogueCampIfPresent:
      overrides?.clearRogueCampIfPresent ?? registeredHooks?.clearRogueCampIfPresent ?? (() => null),
    checkAndTriggerAncientRuin:
      overrides?.checkAndTriggerAncientRuin ??
      registeredHooks?.checkAndTriggerAncientRuin ??
      (() => null),
    transferCityTerritoryOwnership:
      overrides?.transferCityTerritoryOwnership ??
      registeredHooks?.transferCityTerritoryOwnership ??
      (() => {}),
    completeTechResearch:
      overrides?.completeTechResearch ?? registeredHooks?.completeTechResearch ?? (() => {}),
    getTradeRouteForUnit:
      overrides?.getTradeRouteForUnit ??
      registeredHooks?.getTradeRouteForUnit ??
      ((world, unitId) =>
        Array.isArray(world.tradeRoutes)
          ? world.tradeRoutes.find((r) => r.unitId === unitId) ?? null
          : null),
    cancelTradeRoute:
      overrides?.cancelTradeRoute ??
      registeredHooks?.cancelTradeRoute ??
      ((world, routeId) => {
        if (!Array.isArray(world.tradeRoutes)) return false;
        const idx = world.tradeRoutes.findIndex((r) => r.id === routeId);
        if (idx === -1) return false;
        const [removed] = world.tradeRoutes.splice(idx, 1);
        const u = world.units.find((unit) => unit.id === removed.unitId);
        if (u) u.activeTradeRouteId = null;
        return true;
      }),
    recordCityCaptureWarmonger:
      overrides?.recordCityCaptureWarmonger ?? registeredHooks?.recordCityCaptureWarmonger ?? (() => {}),
  };
}

function applyElderDragonSplash(
  world: WorldState,
  attacker: UnitInstance,
  attackerBp: UnitBlueprint,
  targetCol: number,
  targetRow: number,
  baseDamage: number,
  primaryDefenderId: string | null,
  hooks: CombatWorldHooks
): {
  aoeHits: { col: number; row: number; dmg: number; killed: boolean }[];
  soulHarvested: { col: number; row: number } | null;
} {
  const aoeHits: { col: number; row: number; dmg: number; killed: boolean }[] = [];
  let soulHarvested: { col: number; row: number } | null = null;
  if (!attackerBp.aoeSplash) return { aoeHits, soulHarvested };

  const splashBase = Math.max(5, Math.round(baseDamage * attackerBp.aoeSplash));
  for (const other of world.units) {
    if (
      other.id === primaryDefenderId ||
      other.hp <= 0 ||
      !areUnitsHostile(world.diplomacy, attacker, other)
    ) {
      continue;
    }
    if (hexDistance({ col: targetCol, row: targetRow }, { col: other.col, row: other.row }) === 1) {
      const otherFState = other.isRogue ? null : world.factions[other.factionId];
      const otherBp = getUnitBlueprintForUnit(
        other,
        other.era ?? otherFState?.era ?? 1,
        otherFState?.researchedTechIds
      );
      const splashDmg =
        attackerBp.isRanged && otherBp.rangedResist
          ? Math.max(4, Math.round(splashBase * (1 - otherBp.rangedResist)))
          : splashBase;

      other.hp = Math.max(0, other.hp - splashDmg);
      const killed = other.hp <= 0;
      if (killed) {
        attacker.kills += 1;
        attacker.veterancy = Math.min(3, attacker.kills);
        if (!attacker.isRogue) {
          world.factions[attacker.factionId].kills += 1;
        }
        const sh = hooks.grantSoulOssuaryHarvest(world, other.col, other.row);
        if (sh) soulHarvested = sh;
      }
      aoeHits.push({ col: other.col, row: other.row, dmg: splashDmg, killed });
    }
  }
  return { aoeHits, soulHarvested };
}

export function plunderTraderOnHex(
  world: WorldState,
  attacker: UnitInstance,
  targetCol: number,
  targetRow: number,
  hookOverrides?: Partial<CombatWorldHooks>
): PlunderOutcome | null {
  if (attacker.hp <= 0 || isCivilianUnit(attacker) || attacker.attack <= 0) return null;
  const trader = world.units.find(
    (u) =>
      u.hp > 0 &&
      u.col === targetCol &&
      u.row === targetRow &&
      isTraderUnit(u) &&
      areUnitsHostile(world.diplomacy, attacker, u)
  );
  if (!trader) return null;
  // Enforce 1UPT: cannot move onto a hex occupied by another military unit
  if (isHexOccupiedByMilitary(world.units, targetCol, targetRow, attacker.id)) return null;

  const hooks = getActiveHooks(hookOverrides);
  const route = hooks.getTradeRouteForUnit(world, trader.id);
  const routeValue = route
    ? route.goldPerTurn + route.sciencePerTurn + route.foodPerTurn + route.productionPerTurn
    : 0;
  const goldAwarded = 50 + Math.round(routeValue * 2);
  const traderName =
    getUnitBlueprintForUnit(trader, trader.era ?? 1).name ??
    (trader.slot === 'trade_ship' ? 'Trade Ship' : 'Caravan');

  let routeDestroyed = false;
  if (route) {
    routeDestroyed = hooks.cancelTradeRoute(world, route.id);
  }

  trader.hp = 0;
  trader.activeTradeRouteId = null;

  attacker.col = targetCol;
  attacker.row = targetRow;
  attacker.movesLeft = 0;
  attacker.hasAttacked = true;
  attacker.hasSkipped = true;
  attacker.isFortified = false;

  if (!attacker.isRogue) {
    const fState = world.factions[attacker.factionId];
    if (fState) {
      fState.gold += goldAwarded;
      fState.kills += 1;
    }
    attacker.kills += 1;
    attacker.veterancy = Math.min(3, attacker.kills);
    hooks.awardUnitXp(world, attacker, 35);
    hooks.clearRogueCampIfPresent(world, attacker);
    hooks.checkAndTriggerAncientRuin(world, attacker);
  }

  return {
    plundered: true,
    goldAwarded,
    traderName,
    routeDestroyed,
    col: targetCol,
    row: targetRow,
    victimFaction: trader.factionId,
  };
}

export function resolveUnitAttack(
  world: WorldState,
  attacker: UnitInstance,
  targetCol: number,
  targetRow: number,
  hookOverrides?: Partial<CombatWorldHooks>
): CombatOutcome {
  const hooks = getActiveHooks(hookOverrides);
  const preview = calculateCombatPreview(world, attacker, targetCol, targetRow);
  const defender = world.units.find(
    (u) => u.hp > 0 && u.col === targetCol && u.row === targetRow
  );
  const targetCity = world.cities.find((c) => c.col === targetCol && c.row === targetRow);
  const dist = hexDistance(
    { col: attacker.col, row: attacker.row },
    { col: targetCol, row: targetRow }
  );

  attacker.hasAttacked = true;
  attacker.movesLeft = 0;
  attacker.hasSkipped = true;
  attacker.isFortified = false;

  const attackerFState = attacker.isRogue ? null : world.factions[attacker.factionId];
  const attackerEra = attacker.era ?? attackerFState?.era ?? 1;
  const attackerBp = getUnitBlueprintForUnit(
    attacker,
    attackerEra,
    attackerFState?.researchedTechIds,
    attackerFState?.doctrine,
    attackerFState?.era ?? attackerEra
  );

  if (defender && preview) {
    const dmg = preview.expectedDamage;
    defender.hp = Math.max(0, defender.hp - dmg);

    let rootedTarget = false;
    const targetKilled = defender.hp <= 0;
    if (!targetKilled && attackerBp.rootsTarget) {
      defender.rooted = true;
      rootedTarget = true;
    }

    let counterDmg = 0;
    let attackerKilled = false;

    let plunderedTraderGold = 0;
    if (targetKilled) {
      attacker.kills += 1;
      attacker.veterancy = Math.min(3, attacker.kills);
      if (!attacker.isRogue) {
        world.factions[attacker.factionId].kills += 1;
      }
      if (isTraderUnit(defender)) {
        const activeRoute = hooks.getTradeRouteForUnit(world, defender.id);
        const routeVal = activeRoute
          ? activeRoute.goldPerTurn +
            activeRoute.sciencePerTurn +
            activeRoute.foodPerTurn +
            activeRoute.productionPerTurn
          : 0;
        const loot = 50 + Math.round(routeVal * 2);
        if (activeRoute) {
          hooks.cancelTradeRoute(world, activeRoute.id);
        }
        defender.activeTradeRouteId = null;
        if (!attacker.isRogue && world.factions[attacker.factionId]) {
          world.factions[attacker.factionId].gold += loot;
          plunderedTraderGold = loot;
        }
      }
      hooks.awardUnitXp(world, attacker, 55);
    } else {
      hooks.awardUnitXp(world, attacker, 35);
      if (preview.expectedCounterDamage > 0) {
        counterDmg = preview.expectedCounterDamage;
        attacker.hp = Math.max(0, attacker.hp - counterDmg);
        if (attacker.hp <= 0) {
          attackerKilled = true;
          defender.kills += 1;
          defender.veterancy = Math.min(3, defender.kills);
          if (!defender.isRogue) {
            world.factions[defender.factionId].kills += 1;
          }
          hooks.awardUnitXp(world, defender, 45);
        } else {
          hooks.awardUnitXp(world, defender, 25);
        }
      } else {
        hooks.awardUnitXp(world, defender, 20);
      }
    }

    const splashRes = applyElderDragonSplash(
      world,
      attacker,
      attackerBp,
      targetCol,
      targetRow,
      dmg,
      defender.id,
      hooks
    );
    const aoeHits = splashRes.aoeHits;
    let soulHarvested = splashRes.soulHarvested;

    if (targetKilled) {
      const sh = hooks.grantSoulOssuaryHarvest(world, targetCol, targetRow);
      if (sh) soulHarvested = sh;
    }
    if (attackerKilled) {
      const sh = hooks.grantSoulOssuaryHarvest(world, attacker.col, attacker.row);
      if (sh) soulHarvested = sh;
    }

    let raisedMinion: UnitInstance | null = null;
    if (targetKilled && !attacker.isRogue && attacker.factionId === 'necropolis') {
      const hexOccupied = world.units.some(
        (u) => u.hp > 0 && u.col === targetCol && u.row === targetRow
      );
      if (!hexOccupied) {
        const necState = world.factions.necropolis;
        raisedMinion = hooks.createUnitFromBlueprint(
          'necropolis',
          'melee',
          targetCol,
          targetRow,
          necState.era,
          true,
          necState.researchedTechIds
        );
        world.units.push(raisedMinion);
      }
    }

    let spawnedSwarm: UnitInstance | null = null;
    if (targetKilled && !attacker.isRogue && attackerBp.spawnsSwarm) {
      const openHex = hooks.findOpenAdjacentHex(world, targetCol, targetRow);
      if (openHex) {
        const devState = world.factions[attacker.factionId];
        spawnedSwarm = hooks.createUnitFromBlueprint(
          attacker.factionId,
          'melee',
          openHex.col,
          openHex.row,
          devState.era,
          true,
          devState.researchedTechIds
        );
        world.units.push(spawnedSwarm);
      }
    }

    // If a melee non-rogue unit killed the last defender on a Rogue Encampment or Ancient Ruin, advance & claim (respecting 1UPT)
    let clearedCampGold = 0;
    let discoveredRuin: RuinDiscoveryResult | null = null;
    if (
      targetKilled &&
      !attacker.isRogue &&
      !attackerKilled &&
      dist === 1 &&
      !raisedMinion
    ) {
      const targetTile = world.grid[targetRow]?.[targetCol];
      const occupiedAfter = world.units.some(
        (u) => u.hp > 0 && u.id !== attacker.id && u.col === targetCol && u.row === targetRow
      );
      const isHostileCity = Boolean(targetCity && targetCity.owner !== attacker.factionId);
      if (
        !occupiedAfter &&
        !isHostileCity &&
        targetTile &&
        (targetTile.rogueCamp || targetTile.hasRuin)
      ) {
        const moveCost = getUnitMoveCost(
          targetTile,
          attacker,
          attackerEra,
          attackerFState?.researchedTechIds
        );
        if (Number.isFinite(moveCost)) {
          attacker.col = targetCol;
          attacker.row = targetRow;
          const campRes = hooks.clearRogueCampIfPresent(world, attacker);
          if (campRes?.cleared) clearedCampGold += campRes.goldAwarded;
          discoveredRuin = hooks.checkAndTriggerAncientRuin(world, attacker);
        }
      }
    }

    let killHealed = 0;
    if (targetKilled && !attacker.isRogue && !attackerKilled && attackerFState) {
      const killHealBonus = computeDoctrineBonuses(
        attackerFState.doctrine,
        attackerFState.era
      ).killHealBonus;
      if (killHealBonus > 0 && attacker.hp < attacker.maxHp) {
        const beforeHp = attacker.hp;
        attacker.hp = Math.min(attacker.maxHp, attacker.hp + killHealBonus);
        killHealed = attacker.hp - beforeHp;
      }
    }

    return {
      damageToTarget: dmg,
      counterDamage: counterDmg,
      targetKilled,
      attackerKilled,
      cityCaptured: false,
      raisedMinion,
      spawnedSwarm,
      rootedTarget,
      killHealed,
      aoeHits,
      soulHarvested,
      clearedCampGold,
      plunderedTraderGold,
      discoveredRuin,
    };
  }

  if (targetCity && preview && !attacker.isRogue) {
    const dmg = preview.expectedDamage;
    targetCity.hp = Math.max(0, targetCity.hp - dmg);
    let cityCaptured = false;

    if (targetCity.hp <= 0) {
      const prevOwner = targetCity.owner;
      if (prevOwner) {
        const prevState = world.factions[prevOwner];
        if (prevState && prevState.ascensionCityId === targetCity.id && !prevState.ascensionCompleted) {
          prevState.ascensionCityId = null;
          prevState.ascensionProgress = 0;
        }
      }
      if (targetCity.activeWonder && prevOwner) {
        const refund = Math.round(targetCity.activeWonder.goldInvested * 0.5);
        world.factions[prevOwner].gold += refund;
        targetCity.activeWonder = null;
      }
      if (!targetCity.originalOwner && prevOwner) {
        targetCity.originalOwner = prevOwner;
      }
      targetCity.owner = attacker.factionId;
      targetCity.hasCourthouse = targetCity.originalOwner === attacker.factionId;
      targetCity.hp = Math.round(targetCity.maxHp * 0.65);
      hooks.transferCityTerritoryOwnership(world, targetCity, attacker.factionId);
      for (const w of world.wonders ?? []) {
        if (w.cityId === targetCity.id) {
          w.owner = attacker.factionId;
          const wt = world.grid[w.row]?.[w.col];
          if (wt) wt.owner = attacker.factionId;
        }
      }
      world.factions[attacker.factionId].citiesCaptured += 1;
      hooks.recordCityCaptureWarmonger(world, attacker.factionId, prevOwner, targetCity);
      cityCaptured = true;
      hooks.awardUnitXp(world, attacker, 55);
      const hexOccupied = world.units.some(
        (u) => u.hp > 0 && u.id !== attacker.id && u.col === targetCol && u.row === targetRow
      );
      if (dist === 1 && !hexOccupied) {
        attacker.col = targetCol;
        attacker.row = targetRow;
      }
    } else {
      hooks.awardUnitXp(world, attacker, 30);
    }

    const splashRes = applyElderDragonSplash(
      world,
      attacker,
      attackerBp,
      targetCol,
      targetRow,
      dmg,
      null,
      hooks
    );

    return {
      damageToTarget: dmg,
      counterDamage: 0,
      targetKilled: false,
      attackerKilled: false,
      cityCaptured,
      raisedMinion: null,
      spawnedSwarm: null,
      rootedTarget: false,
      aoeHits: splashRes.aoeHits,
      soulHarvested: splashRes.soulHarvested,
      clearedCampGold: 0,
      discoveredRuin: null,
    };
  }

  const targetRift = world.crisis?.portals?.find(
    (p) => p.hp > 0 && p.col === targetCol && p.row === targetRow
  );
  if (targetRift && preview && !attacker.isRogue) {
    const dmg = preview.expectedDamage;
    targetRift.hp = Math.max(0, targetRift.hp - dmg);
    let riftDestroyed: CombatOutcome['riftDestroyed'] = null;

    if (targetRift.hp <= 0) {
      const fState = world.factions[attacker.factionId];
      fState.gold += RIFT_DESTROY_GOLD;
      fState.riftsDestroyed = (fState.riftsDestroyed ?? 0) + 1;
      if (fState.activeTechId) {
        fState.activeTechProgress += RIFT_DESTROY_SCIENCE;
        const node = getResolvedTechNode(fState.activeTechId, attacker.factionId);
        if (node && fState.activeTechProgress >= node.scienceCost) {
          const overflow = fState.activeTechProgress - node.scienceCost;
          hooks.completeTechResearch(world, attacker.factionId, fState.activeTechId, true);
          fState.science += overflow;
        }
      } else {
        fState.science += RIFT_DESTROY_SCIENCE;
      }

      const anyLeft = world.crisis.portals.some((p) => p.hp > 0);
      if (!anyLeft) {
        world.crisis.resolved = true;
      }

      hooks.awardUnitXp(world, attacker, 75);
      riftDestroyed = {
        col: targetRift.col,
        row: targetRift.row,
        goldAwarded: RIFT_DESTROY_GOLD,
        scienceAwarded: RIFT_DESTROY_SCIENCE,
        scoreAwarded: RIFT_DESTROY_SCORE,
        crisisResolved: !anyLeft,
      };
    } else {
      hooks.awardUnitXp(world, attacker, 35);
    }

    const splashRes = applyElderDragonSplash(
      world,
      attacker,
      attackerBp,
      targetCol,
      targetRow,
      dmg,
      null,
      hooks
    );

    return {
      damageToTarget: dmg,
      counterDamage: 0,
      targetKilled: Boolean(riftDestroyed),
      attackerKilled: false,
      cityCaptured: false,
      raisedMinion: null,
      spawnedSwarm: null,
      rootedTarget: false,
      aoeHits: splashRes.aoeHits,
      soulHarvested: splashRes.soulHarvested,
      clearedCampGold: 0,
      discoveredRuin: null,
      riftDestroyed,
    };
  }

  return {
    damageToTarget: 0,
    counterDamage: 0,
    targetKilled: false,
    attackerKilled: false,
    cityCaptured: false,
    raisedMinion: null,
    spawnedSwarm: null,
    rootedTarget: false,
    aoeHits: [],
    soulHarvested: null,
    clearedCampGold: 0,
    discoveredRuin: null,
  };
}
