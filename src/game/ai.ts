import {
  canFactionUnlockIdeology,
  computeDoctrineBonuses,
  DOCTRINES,
  getDoctrineAlignment,
  getIdeologyAlignment,
  IDEOLOGIES,
} from '../data/doctrines';
import { getResolvedTechNode, getTechRushGoldCost, TECH_NODE_MAP } from '../data/techTreeData';
import { WORLD_WONDERS } from '../data/wonders';
import { isCityOccupiedUnpacified } from './citySystem';
import {
  calculateCombatPreview,
  CombatOutcome,
  plunderTraderOnHex,
  resolveUnitAttack,
} from './combatSystem';
import {
  adoptFactionIdeology,
  ASCENSION_GOLD_COST,
  BRIDGE_BUILD_GOLD_COST,
  buildBridgeOnHex,
  buildCityCourthouse,
  buildRoadWithBuilder,
  buildTileImprovement,
  buyTileForCity,
  canBuilderBuildRoad,
  canCityBuildWonder,
  canSettlerFoundCity,
  CARAVAN_TRADE_RANGE,
  checkAndTriggerAncientRuin,
  clearRogueCampIfPresent,
  constructCityBuilding,
  createRogueBanditUnit,
  createUnitFromBlueprint,
  createVoidDemonUnit,
  declareWarBetween,
  denounceFaction,
  ECONOMIC_VICTORY_GOLD,
  ECONOMIC_VICTORY_INCOME,
  endFactionTurn,
  establishTradeRoute,
  findOpenAdjacentHexForRift,
  formDefensiveCoalition,
  foundCityWithSettler,
  getAvailableTechIds,
  getBridgeableWaterHexes,
  getBuilderTileImprovementOption,
  getBuyableTilesForCity,
  getCityBuildingOrCivilianCost,
  getCityCourthouseCost,
  getCityDefenseUpgradeCost,
  getCityGoldUpgradeCost,
  getCityRecruitOptions,
  getDiplomaticRelationship,
  getFactionHappinessSummary,
  getFactionIncome,
  getFactionMilitaryStrength,
  getFactionResourceSummary,
  getOriginCityForTrader,
  getRelation,
  getSpawnBroodlingHexes,
  getUnitUpgradeInfo,
  getUnlockedBuildings,
  getValidTradeDestinations,
  nextId,
  recomputeFactionVisibility,
  rushTechWithGold,
  selectFactionDoctrine,
  setActiveTech,
  setCityFocus,
  spawnBroodlingOnHex,
  startAscensionMonument,
  startFactionTurn,
  startWonderConstruction,
  syncAllDiscoveries,
  TRADE_SHIP_RANGE,
  transferCityTerritoryOwnership,
  unlockIdeologyTenet,
  upgradeUnitToNextEra,
  WorldState,
} from './engine';
import { CIVILIAN_BLUEPRINTS, computeTechBonuses, FACTIONS } from './factions';
import {
  areFactionsAtWar,
  areUnitsHostile,
  getAttackableTargets,
  getNeighbors,
  getReachableHexes,
  hexDistance,
  hexKey,
  isCityCoastal,
  isCivilianUnit,
  isTraderUnit,
} from './hexMath';
import {
  DoctrineId,
  FactionId,
  GlobalAnnouncement,
  IdeologyId,
  TileImprovementType,
  UnitInstance,
} from './types';

export interface AiEvent {
  type:
    | 'era'
    | 'doctrine'
    | 'ideology'
    | 'rebel_uprising'
    | 'research'
    | 'building'
    | 'ascension'
    | 'wonder_started'
    | 'wonder_completed'
    | 'wonder_refund'
    | 'recruit'
    | 'upgrade'
    | 'spawn'
    | 'move'
    | 'attack'
    | 'capture'
    | 'improve'
    | 'found_city'
    | 'growth'
    | 'war_declared'
    | 'peace_signed'
    | 'denounce'
    | 'coalition'
    | 'trade_route'
    | 'plunder';
  factionId: FactionId;
  targetFactionId?: FactionId;
  targetFactionName?: string;
  techName?: string;
  doctrineName?: string;
  ideologyName?: string;
  buildingName?: string;
  unitName?: string;
  cityName?: string;
  destCityName?: string;
  traderName?: string;
  goldAwarded?: number;
  announcement?: GlobalAnnouncement;
  improvementType?: TileImprovementType;
  unit?: UnitInstance;
  fromCol?: number;
  fromRow?: number;
  toCol: number;
  toRow: number;
  afterCol?: number;
  afterRow?: number;
  outcome?: CombatOutcome;
}

type AiVictoryGoal = 'science' | 'economic' | 'domination';

function evaluateAiVictoryGoal(world: WorldState, aiId: FactionId): AiVictoryGoal {
  const fState = world.factions[aiId];
  const personality = FACTIONS[aiId].personality;
  const bonuses = computeTechBonuses(aiId, fState.researchedTechIds);
  const income = getFactionIncome(world, aiId);
  const ownedCities = world.cities.filter((c) => c.owner === aiId);
  const aiStr = getFactionMilitaryStrength(world, aiId);
  const activeRivals = [world.playerFaction, ...world.aiFactions].filter(
    (fid) => fid !== aiId && !world.factions[fid]?.isEliminated
  );
  const maxRivalStr = activeRivals.reduce(
    (mx, fid) => Math.max(mx, getFactionMilitaryStrength(world, fid)),
    0
  );

  // If already unlocked or building Ascension Monument, commit to Science Victory
  if (bonuses.ascensionProjectUnlocked || fState.ascensionCityId) {
    return 'science';
  }
  // If close to Economic Victory (high gold or high gold/turn), commit to Economic Victory
  if (
    fState.gold >= 1200 ||
    income.gold >= 115 ||
    (personality.tradeWeight >= 1.15 && income.gold >= 80 && ownedCities.length >= 2)
  ) {
    return 'economic';
  }
  // If high era / science output, pursue Science Victory
  if (fState.era >= 4 && income.science >= 55 && aiStr >= maxRivalStr * 0.8) {
    return 'science';
  }
  // If militarily ahead or holding 2+ capitals, press Domination
  const heldCapitals = world.cities.filter((c) => c.isCapital && c.owner === aiId).length;
  if (heldCapitals >= 2 || (aiStr > maxRivalStr * 1.12 && personality.aggression >= 0.95)) {
    return 'domination';
  }
  if (personality.scienceWeight >= 1.2) return 'science';
  if (personality.tradeWeight >= 1.25 && ownedCities.length >= 2) return 'economic';
  return 'domination';
}

function chooseAiDoctrine(
  world: WorldState,
  aiId: FactionId,
  goal: AiVictoryGoal
): DoctrineId {
  // Match Doctrine primarily to each faction's core identity/personality,
  // with tactical adaptation for Terran's versatile kingdom.
  if (aiId === 'draconic' || aiId === 'devourer') {
    return 'crimson_crusade';
  }
  if (aiId === 'sylvan' || aiId === 'necropolis') {
    return 'arcane_ascendancy';
  }
  if (aiId === 'ironforge') {
    return 'iron_bastion';
  }
  // Terran Commonwealth: Golden Mercantile by default, or Iron Bastion if threatened in war
  const activeWars = [world.playerFaction, ...world.aiFactions].filter(
    (fid) => fid !== aiId && areFactionsAtWar(world.diplomacy, aiId, fid)
  ).length;
  if (goal === 'domination' && activeWars >= 1) {
    return 'iron_bastion';
  }
  return 'golden_mercantile';
}

function chooseAiIdeology(
  world: WorldState,
  aiId: FactionId,
  goal: AiVictoryGoal
): IdeologyId {
  const personality = FACTIONS[aiId].personality;
  const ownedCities = world.cities.filter((c) => c.owner === aiId);
  if (
    aiId === 'draconic' ||
    aiId === 'necropolis' ||
    personality.aggression >= 1.15 ||
    (goal === 'domination' && personality.tradeWeight < 1.15)
  ) {
    return 'autocracy';
  }
  if (aiId === 'ironforge' || aiId === 'devourer' || ownedCities.length >= 4) {
    return 'order';
  }
  if (
    aiId === 'sylvan' ||
    aiId === 'terran' ||
    goal === 'science' ||
    goal === 'economic' ||
    personality.wonderWeight >= 1.15
  ) {
    return 'freedom';
  }
  return ownedCities.length >= 3 ? 'order' : 'freedom';
}

function getPreferredAiTenets(ideology: IdeologyId, goal: AiVictoryGoal): string[] {
  if (ideology === 'freedom') {
    return goal === 'science'
      ? [
          'freedom_creative_expression',
          'freedom_civil_society',
          'freedom_universal_suffrage',
          'freedom_avant_garde',
        ]
      : [
          'freedom_avant_garde',
          'freedom_civil_society',
          'freedom_universal_suffrage',
          'freedom_creative_expression',
        ];
  }
  if (ideology === 'order') {
    return goal === 'science'
      ? [
          'order_workers_faculties',
          'order_socialist_realism',
          'order_five_year_plan',
          'order_resettlement',
        ]
      : [
          'order_socialist_realism',
          'order_five_year_plan',
          'order_workers_faculties',
          'order_resettlement',
        ];
  }
  return [
    'autocracy_total_war',
    'autocracy_lightning_warfare',
    'autocracy_mobilization',
    'autocracy_police_state',
  ];
}

function getTechPrereqAncestors(techId: string): Set<string> {
  const ancestors = new Set<string>();
  const stack = [...(TECH_NODE_MAP[techId]?.requires ?? [])];
  while (stack.length > 0) {
    const cur = stack.pop()!;
    if (ancestors.has(cur)) continue;
    ancestors.add(cur);
    const node = TECH_NODE_MAP[cur];
    if (node) {
      for (const req of node.requires) {
        if (!ancestors.has(req)) stack.push(req);
      }
    }
  }
  return ancestors;
}

function chooseBestNextTech(
  world: WorldState,
  aiId: FactionId,
  goal: AiVictoryGoal = 'domination'
): string | null {
  const fState = world.factions[aiId];
  const personality = FACTIONS[aiId].personality;
  const available = getAvailableTechIds(fState);
  if (available.length === 0) return null;

  const builtWonderIds = new Set((world.wonders ?? []).map((w) => w.wonderId));
  const unclaimedWonders = WORLD_WONDERS.filter((w) => !builtWonderIds.has(w.id));
  const unclaimedWonderByTech = new Map<string, (typeof WORLD_WONDERS)[number]>();
  const wonderPrereqTechs = new Set<string>();
  for (const w of unclaimedWonders) {
    unclaimedWonderByTech.set(w.requiredTechId, w);
    for (const anc of getTechPrereqAncestors(w.requiredTechId)) {
      wonderPrereqTechs.add(anc);
    }
  }
  const isWonderBuilder =
    personality.archetype === 'wonder_builder' || personality.wonderWeight >= 1.25;

  const ownedCitiesCount = world.cities.filter((c) => c.owner === aiId).length;
  const scored = available.map((id) => {
    const node = TECH_NODE_MAP[id];
    let score = 0;
    // Prefer lower/current-era techs first, then push into next era
    score += (6 - node.era) * 20;
    if (node.era > fState.era) {
      score += 24 * personality.scienceWeight; // Eager to unlock next Era tier when ready
    }

    // Prioritize technologies that unlock unclaimed World Wonders (or lead toward them)
    const directWonder = unclaimedWonderByTech.get(id);
    if (directWonder) {
      const wonderBonusBase = isWonderBuilder ? 64 : 26;
      score += Math.round(wonderBonusBase * personality.wonderWeight);
    } else if (wonderPrereqTechs.has(id)) {
      const prereqBonusBase = isWonderBuilder ? 30 : 10;
      score += Math.round(prereqBonusBase * personality.wonderWeight);
    }

    if (node.row === 5 && node.era <= fState.era + 1) {
      score += Math.round((goal === 'economic' ? 36 : goal === 'science' ? 24 : 18) * personality.tradeWeight);
    }
    if (node.row === 7) {
      score += Math.round((goal === 'science' ? 42 : node.era === 2 || node.era === 3 ? 28 : 16) * personality.scienceWeight);
    }
    if (id === 't_e5_heritage' && goal === 'science') {
      score += 55;
    }
    if (node.row === 1 || node.row === 3) {
      score += Math.round((goal === 'domination' ? 22 : 14) * personality.aggression);
    }
    if (node.row === 2 || node.row === 4) {
      score += Math.round((ownedCitiesCount >= 2 ? 15 : 9) * (0.6 + personality.aggression * 0.4));
    }
    if (node.row === 6 && node.era <= 3) score += Math.round(11 * personality.wonderWeight);

    if (fState.doctrine === 'crimson_crusade' && (node.row === 1 || node.row === 3 || node.row === 6)) {
      score += 14;
    } else if (fState.doctrine === 'arcane_ascendancy' && (node.row === 7 || node.row === 2)) {
      score += 14;
    } else if (fState.doctrine === 'golden_mercantile' && (node.row === 5 || node.row === 6)) {
      score += 14;
    } else if (fState.doctrine === 'iron_bastion' && (node.row === 4 || node.row === 5)) {
      score += 14;
    }

    score += Math.random() * 8;
    return { id, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored[0]?.id ?? null;
}

function tryBuildAiWonder(
  world: WorldState,
  aiId: FactionId,
  ownedCities: WorldState['cities'],
  capitalOrFirstCity: WorldState['cities'][number] | undefined,
  victoryGoal: AiVictoryGoal,
  savingForAscension: boolean,
  savingForEconomic: boolean,
  events: AiEvent[]
): boolean {
  const fState = world.factions[aiId];
  const personality = FACTIONS[aiId].personality;
  const aiBuildingWonder = ownedCities.some((c) => Boolean(c.activeWonder));
  const aiCombatCountForWonder = world.units.filter(
    (u) => !u.isRogue && u.factionId === aiId && u.hp > 0 && !isCivilianUnit(u)
  ).length;

  if (
    aiBuildingWonder ||
    savingForAscension ||
    savingForEconomic ||
    aiCombatCountForWonder < 2 ||
    ownedCities.length === 0
  ) {
    return false;
  }

  const isWonderBuilder =
    personality.archetype === 'wonder_builder' || personality.wonderWeight >= 1.25;

  // Wonder builders strongly favor commissioning in their capital first
  const candidateCities = (
    isWonderBuilder && capitalOrFirstCity
      ? [capitalOrFirstCity, ...ownedCities.filter((c) => c.id !== capitalOrFirstCity.id)]
      : [
          ...(capitalOrFirstCity ? [capitalOrFirstCity] : []),
          ...ownedCities.filter((c) => c.id !== capitalOrFirstCity?.id),
        ]
  ).filter((c) => !c.activeWonder && c.id !== fState.ascensionCityId);

  const wonderBuffer = isWonderBuilder
    ? 10
    : world.difficulty === 'emperor' || world.difficulty === 'warlord'
    ? 20
    : 40;
  const baseWonderChance =
    world.difficulty === 'emperor' ? 0.92 : world.difficulty === 'warlord' ? 0.86 : 0.78;
  const wonderChance = isWonderBuilder
    ? 1.0
    : Math.min(0.98, baseWonderChance * personality.wonderWeight);

  for (const candidateCity of candidateCities) {
    const buildableWonders = WORLD_WONDERS.filter(
      (w) => canCityBuildWonder(world, candidateCity, w.id).ok && fState.gold >= w.goldCost + wonderBuffer
    );
    if (buildableWonders.length === 0) continue;

    buildableWonders.sort((a, b) => {
      const goalScore = (wId: string, eraVal: number) => {
        let s = eraVal * 18;
        if (victoryGoal === 'economic' && wId === 'golden_bazaar') s += 45;
        if (victoryGoal === 'science' && (wId === 'aether_spire' || wId === 'sunstone_monolith')) s += 45;
        if (victoryGoal === 'domination' && (wId === 'grand_colosseum' || wId === 'crown_of_thalmorin')) s += 45;
        if (fState.doctrine === 'golden_mercantile' && wId === 'golden_bazaar') s += 20;
        if (fState.doctrine === 'arcane_ascendancy' && wId === 'aether_spire') s += 20;
        if (fState.doctrine === 'crimson_crusade' && wId === 'grand_colosseum') s += 20;
        return s;
      };
      return goalScore(b.id, b.era) - goalScore(a.id, a.era);
    });

    const chosenWonder = buildableWonders[0];
    if (chosenWonder && Math.random() < wonderChance) {
      const wRes = startWonderConstruction(world, candidateCity, chosenWonder.id);
      if (wRes.ok && wRes.announcement) {
        events.push({
          type: 'wonder_started',
          factionId: aiId,
          buildingName: chosenWonder.name,
          announcement: wRes.announcement,
          toCol: candidateCity.col,
          toRow: candidateCity.row,
        });
        return true;
      }
    }
  }
  return false;
}

function findImprovableTargets(world: WorldState, aiId: FactionId): { col: number; row: number; score: number }[] {
  const targets: { col: number; row: number; score: number }[] = [];
  for (let r = 0; r < world.grid.length; r++) {
    for (let c = 0; c < world.grid[r].length; c++) {
      const tile = world.grid[r][c];
      if (tile.improvement || tile.terrain === 'city' || tile.terrain === 'water') continue;
      if (tile.owner !== aiId) continue;
      const occupiedByOther = world.units.some((u) => u.hp > 0 && u.col === c && u.row === r);
      if (occupiedByOther) continue;

      let score = 10;
      if (tile.terrain === 'mountain') score = 18;
      else if (tile.terrain === 'plains' || tile.terrain === 'marsh') score = 16;
      else if (tile.terrain === 'forest') score = 15;
      targets.push({ col: c, row: r, score });
    }
  }
  return targets;
}

function findValidSettleSites(world: WorldState, aiId: FactionId): { col: number; row: number; score: number }[] {
  const ownedCities = world.cities.filter((c) => c.owner === aiId);
  const enemyCities = world.cities.filter((c) => c.owner !== aiId);
  const sites: { col: number; row: number; score: number }[] = [];

  for (let r = 0; r < world.grid.length; r++) {
    for (let c = 0; c < world.grid[r].length; c++) {
      const tile = world.grid[r][c];
      if (tile.terrain !== 'plains' && tile.terrain !== 'forest' && tile.terrain !== 'marsh') continue;
      if (world.cities.some((city) => hexDistance({ col: c, row: r }, city) < 3)) continue;
      const occupied = world.units.some((u) => u.hp > 0 && u.col === c && u.row === r);
      if (occupied) continue;

      let nearestOwned = Infinity;
      for (const oc of ownedCities) {
        nearestOwned = Math.min(nearestOwned, hexDistance({ col: c, row: r }, oc));
      }
      let nearestOther = Infinity;
      for (const ec of enemyCities) {
        nearestOther = Math.min(nearestOther, hexDistance({ col: c, row: r }, ec));
      }
      // Prefer safe expansion sites 3-6 hexes from friendly cities and not pressed right against enemies
      const score =
        (tile.terrain === 'plains' ? 12 : tile.terrain === 'forest' ? 10 : 7) -
        nearestOwned * 4 +
        Math.min(6, nearestOther) * 2;
      sites.push({ col: c, row: r, score });
    }
  }

  sites.sort((a, b) => b.score - a.score);
  return sites;
}

/**
 * Computes and applies a single AI faction's turn on `world`, returning an ordered list
 * of visual events so the UI can animate them smoothly one-by-one.
 */
export function executeAiFactionTurn(world: WorldState, aiId: FactionId): AiEvent[] {
  const events: AiEvent[] = [];
  const fState = world.factions[aiId];
  if (!fState || fState.isEliminated) return events;

  const turnOutcome = startFactionTurn(world, aiId);
  recomputeFactionVisibility(world, aiId);
  syncAllDiscoveries(world);
  const ownedCities = world.cities.filter((c) => c.owner === aiId);
  const capitalOrFirstCity = ownedCities.find((c) => c.isCapital) ?? ownedCities[0];

  if (turnOutcome.completedTechName && capitalOrFirstCity) {
    events.push({
      type: 'research',
      factionId: aiId,
      techName: turnOutcome.completedTechName,
      toCol: capitalOrFirstCity.col,
      toRow: capitalOrFirstCity.row,
    });
  }
  if (turnOutcome.eraAdvancedTo && capitalOrFirstCity) {
    events.push({
      type: 'era',
      factionId: aiId,
      toCol: capitalOrFirstCity.col,
      toRow: capitalOrFirstCity.row,
    });
  }
  for (const g of turnOutcome.grewCities) {
    events.push({
      type: 'growth',
      factionId: aiId,
      cityName: g.city.name,
      toCol: g.city.col,
      toRow: g.city.row,
    });
  }

  if (turnOutcome.ascensionCompletedNow && capitalOrFirstCity) {
    events.push({
      type: 'ascension',
      factionId: aiId,
      buildingName: 'Arcane Ascension Monument Complete!',
      toCol: capitalOrFirstCity.col,
      toRow: capitalOrFirstCity.row,
    });
  }

  for (const ann of turnOutcome.wonderAnnouncements) {
    events.push({
      type: ann.kind === 'wonder_refund' ? 'wonder_refund' : 'wonder_completed',
      factionId: ann.factionId ?? aiId,
      buildingName: ann.title,
      announcement: ann,
      toCol: ann.col ?? capitalOrFirstCity?.col ?? 0,
      toRow: ann.row ?? capitalOrFirstCity?.row ?? 0,
    });
  }

  for (const ann of turnOutcome.rebelAnnouncements) {
    events.push({
      type: 'rebel_uprising',
      factionId: aiId,
      announcement: ann,
      toCol: ann.col ?? capitalOrFirstCity?.col ?? 0,
      toRow: ann.row ?? capitalOrFirstCity?.row ?? 0,
    });
  }
  for (const rebel of turnOutcome.rebelSpawns) {
    events.push({
      type: 'spawn',
      factionId: aiId,
      unit: rebel,
      toCol: rebel.col,
      toRow: rebel.row,
    });
  }

  for (const tm of turnOutcome.tradeMarches) {
    if (tm.toCol !== tm.fromCol || tm.toRow !== tm.fromRow) {
      events.push({
        type: 'move',
        factionId: aiId,
        unit: tm.unit,
        fromCol: tm.fromCol,
        fromRow: tm.fromRow,
        toCol: tm.toCol,
        toRow: tm.toRow,
      });
    }
  }
  if (turnOutcome.tradeMarches.length > 0) {
    recomputeFactionVisibility(world, aiId);
    syncAllDiscoveries(world);
  }

  let victoryGoal = evaluateAiVictoryGoal(world, aiId);

  const ensureAiDoctrine = () => {
    if (fState.era >= 2 && !fState.doctrine) {
      const picked = chooseAiDoctrine(world, aiId, victoryGoal);
      const docRes = selectFactionDoctrine(world, aiId, picked);
      if (docRes.ok && capitalOrFirstCity) {
        events.push({
          type: 'doctrine',
          factionId: aiId,
          doctrineName: DOCTRINES[picked].name,
          toCol: capitalOrFirstCity.col,
          toRow: capitalOrFirstCity.row,
        });
      }
    }
    const ownedNow = world.cities.filter((c) => c.owner === aiId);
    if (!fState.ideology && canFactionUnlockIdeology(fState, ownedNow).unlocked) {
      const pickedIdeo = chooseAiIdeology(world, aiId, victoryGoal);
      const ideoRes = adoptFactionIdeology(world, aiId, pickedIdeo);
      if (ideoRes.ok) {
        events.push({
          type: 'ideology',
          factionId: aiId,
          ideologyName: IDEOLOGIES[pickedIdeo].name,
          announcement: ideoRes.announcement,
          toCol: capitalOrFirstCity?.col ?? 0,
          toRow: capitalOrFirstCity?.row ?? 0,
        });
      }
    }
    if (fState.ideology && (fState.freeIdeologyTenets ?? 0) > 0) {
      const activeTenets = new Set(fState.ideologyTenets ?? []);
      const prefs = getPreferredAiTenets(fState.ideology, victoryGoal);
      for (const tId of prefs) {
        if ((fState.freeIdeologyTenets ?? 0) <= 0) break;
        if (!activeTenets.has(tId)) {
          const tRes = unlockIdeologyTenet(world, aiId, tId, false);
          if (tRes.ok) activeTenets.add(tId);
        }
      }
    }
  };
  ensureAiDoctrine();

  const bonuses = computeTechBonuses(aiId, fState.researchedTechIds);
  const currentIncome = getFactionIncome(world, aiId);

  // 0. Science Victory Priority: Commission Arcane Ascension Monument if Era V Capstone unlocked
  if (
    bonuses.ascensionProjectUnlocked &&
    !fState.ascensionCompleted &&
    !fState.ascensionCityId &&
    ownedCities.length > 0 &&
    fState.gold >= ASCENSION_GOLD_COST
  ) {
    const targetCity = capitalOrFirstCity ?? ownedCities[0];
    const ascRes = startAscensionMonument(world, aiId, targetCity);
    if (ascRes.ok) {
      events.push({
        type: 'ascension',
        factionId: aiId,
        buildingName: ascRes.completedImmediately
          ? 'Arcane Ascension Monument Complete!'
          : 'Arcane Ascension Monument Started',
        toCol: targetCity.col,
        toRow: targetCity.row,
      });
    }
  }

  victoryGoal = evaluateAiVictoryGoal(world, aiId);
  const savingForAscension =
    bonuses.ascensionProjectUnlocked &&
    !fState.ascensionCompleted &&
    !fState.ascensionCityId &&
    fState.gold < ASCENSION_GOLD_COST;
  const savingForEconomic =
    victoryGoal === 'economic' &&
    !savingForAscension &&
    (currentIncome.gold >= ECONOMIC_VICTORY_INCOME || fState.gold >= 1350) &&
    fState.gold < ECONOMIC_VICTORY_GOLD;

  // 1. Tech Tree Strategy: Pick an active research target & occasionally Rush with surplus Gold
  if (!fState.activeTechId) {
    const nextTechId = chooseBestNextTech(world, aiId, victoryGoal);
    if (nextTechId) {
      const res = setActiveTech(world, aiId, nextTechId);
      if (res.completedImmediately && capitalOrFirstCity) {
        events.push({
          type: 'research',
          factionId: aiId,
          techName: res.techName,
          toCol: capitalOrFirstCity.col,
          toRow: capitalOrFirstCity.row,
        });
        if (res.eraAdvancedTo) {
          events.push({
            type: 'era',
            factionId: aiId,
            toCol: capitalOrFirstCity.col,
            toRow: capitalOrFirstCity.row,
          });
          ensureAiDoctrine();
        }
        const followUp = chooseBestNextTech(world, aiId, victoryGoal);
        if (followUp) {
          setActiveTech(world, aiId, followUp);
        }
      }
    }
  }

  let currentUnits = world.units.filter((u) => !u.isRogue && u.factionId === aiId && u.hp > 0);
  if (
    !savingForAscension &&
    !savingForEconomic &&
    fState.activeTechId &&
    currentUnits.length >= 2
  ) {
    const activeNode = getResolvedTechNode(fState.activeTechId, aiId);
    if (activeNode) {
      const rushCost = getTechRushGoldCost(activeNode, fState.activeTechProgress + fState.science);
      if (fState.gold >= rushCost + 95) {
        const rushed = rushTechWithGold(world, aiId, fState.activeTechId);
        if (rushed.ok && capitalOrFirstCity) {
          events.push({
            type: 'research',
            factionId: aiId,
            techName: rushed.techName,
            toCol: capitalOrFirstCity.col,
            toRow: capitalOrFirstCity.row,
          });
          if (rushed.eraAdvancedTo) {
            events.push({
              type: 'era',
              factionId: aiId,
              toCol: capitalOrFirstCity.col,
              toRow: capitalOrFirstCity.row,
            });
            ensureAiDoctrine();
          }
          const nextPick = chooseBestNextTech(world, aiId, victoryGoal);
          if (nextPick) setActiveTech(world, aiId, nextPick);
        }
      }
    }
  }

  // 2. Unit Upgrades (Gold Era Advancement inside friendly borders) & City Management
  const personality = FACTIONS[aiId].personality;
  currentUnits = world.units.filter((u) => !u.isRogue && u.factionId === aiId && u.hp > 0);
  if (!savingForAscension && !savingForEconomic) {
    const upgradableUnits = currentUnits
      .filter((u) => !isCivilianUnit(u) && !u.isMinion)
      .sort((a, b) => b.veterancy - a.veterancy || (b.xp ?? 0) - (a.xp ?? 0));
    for (const u of upgradableUnits) {
      const upInfo = getUnitUpgradeInfo(world, u);
      if (upInfo?.canUpgrade && fState.gold >= upInfo.goldCost + 35) {
        const upRes = upgradeUnitToNextEra(world, u);
        if (upRes.ok) {
          events.push({
            type: 'upgrade',
            factionId: aiId,
            unit: u,
            unitName: upRes.newName,
            toCol: u.col,
            toRow: u.row,
          });
        }
      }
    }
  }

  const unlockedBuildings = getUnlockedBuildings(fState);
  const maxAiCities = Math.max(3, Math.min(5, Math.round(2.5 + personality.expansion * 1.4)));
  const maxAiCombatUnits = Math.min(14, Math.round(9 + personality.aggression * 2.5));

  // Wonder-builder leaders prioritize commissioning unlocked Wonders in their capital before optional gold spending
  if (personality.archetype === 'wonder_builder' || personality.wonderWeight >= 1.25) {
    tryBuildAiWonder(
      world,
      aiId,
      ownedCities,
      capitalOrFirstCity,
      victoryGoal,
      savingForAscension,
      savingForEconomic,
      events
    );
  }

  for (const city of ownedCities) {
    let aiHap = getFactionHappinessSummary(world, aiId);
    if (aiHap.isUnhappy && isCityOccupiedUnpacified(city, aiId)) {
      const chCost = getCityCourthouseCost(city, world.tradeRoutes, fState, world.grid, aiHap);
      if (fState.gold >= chCost + 25 && buildCityCourthouse(world, city)) {
        events.push({
          type: 'building',
          factionId: aiId,
          buildingName: 'Courthouse',
          toCol: city.col,
          toRow: city.row,
        });
        aiHap = getFactionHappinessSummary(world, aiId);
      }
    }

    if (
      !savingForAscension &&
      !savingForEconomic &&
      city.building === null &&
      unlockedBuildings.length > 0 &&
      currentUnits.length >= 2
    ) {
      const sortedBuildings = [...unlockedBuildings].sort((a, b) => {
        if (victoryGoal === 'economic') {
          const goldDiff = b.goldPerTurn - a.goldPerTurn;
          if (goldDiff !== 0) return goldDiff;
        }
        if (victoryGoal === 'science') {
          const sciDiff = b.sciencePerTurn - a.sciencePerTurn;
          if (sciDiff !== 0) return sciDiff;
        }
        const aUnique = a.uniqueFaction === aiId ? 1 : 0;
        const bUnique = b.uniqueFaction === aiId ? 1 : 0;
        if (aUnique !== bUnique) return bUnique - aUnique;
        return b.sciencePerTurn + b.goldPerTurn - (a.sciencePerTurn + a.goldPerTurn);
      });
      const targetB = sortedBuildings[0];
      const buildingCost = targetB
        ? getCityBuildingOrCivilianCost(targetB.cost, city, world.tradeRoutes, fState, world.grid, aiHap)
        : 0;
      if (targetB && fState.gold >= buildingCost + 45) {
        if (constructCityBuilding(world, city, targetB.id)) {
          events.push({
            type: 'building',
            factionId: aiId,
            buildingName: targetB.name,
            toCol: city.col,
            toRow: city.row,
          });
          ensureAiDoctrine();
        }
      }
    }

    // AI Citizen Focus & Strategic/Luxury Tile Purchase
    aiHap = getFactionHappinessSummary(world, aiId);
    const aiRes = getFactionResourceSummary(world, aiId);
    if (aiHap.isUnhappy || (city.population ?? 1) < 3) {
      setCityFocus(world, city, 'food');
    } else if (victoryGoal === 'economic') {
      setCityFocus(world, city, 'gold');
    } else if (victoryGoal === 'science') {
      setCityFocus(world, city, 'science');
    } else {
      setCityFocus(world, city, 'balanced');
    }

    if (fState.gold >= 135 && !savingForAscension) {
      const buyOpts = getBuyableTilesForCity(world, city).filter((opt) => {
        const res = opt.tile.resource;
        if (!res) return false;
        if (res === 'iron' || res === 'mithril' || res === 'warhorses') {
          return (aiRes.strategic[res]?.supply ?? 0) < 3;
        }
        return aiHap.netHappiness <= 4 && (aiRes.luxuries[res] ?? 0) === 0;
      });
      if (buyOpts.length > 0 && fState.gold >= buyOpts[0].cost + 75) {
        buyTileForCity(world, city, buyOpts[0].tile.col, buyOpts[0].tile.row);
      }
    }

    const occupied = world.units.some(
      (u) => u.hp > 0 && u.col === city.col && u.row === city.row
    );

    const combatUnitsCount = currentUnits.filter((u) => !isCivilianUnit(u)).length;
    const activeBuilders = currentUnits.filter((u) => u.slot === 'builder').length;
    const activeSettlers = currentUnits.filter((u) => u.slot === 'settler').length;
    const activeTraders = currentUnits.filter((u) => isTraderUnit(u)).length;
    const docBonuses = computeDoctrineBonuses(fState.doctrine, fState.era);
    const builderCost = getCityBuildingOrCivilianCost(
      CIVILIAN_BLUEPRINTS.builder.cost,
      city,
      world.tradeRoutes,
      fState,
      world.grid,
      aiHap
    );
    const settlerCost = getCityBuildingOrCivilianCost(
      CIVILIAN_BLUEPRINTS.settler.cost,
      city,
      world.tradeRoutes,
      fState,
      world.grid,
      aiHap
    );
    const caravanCost = getCityBuildingOrCivilianCost(
      CIVILIAN_BLUEPRINTS.caravan.cost,
      city,
      world.tradeRoutes,
      fState,
      world.grid,
      aiHap
    );
    const tradeShipCost = getCityBuildingOrCivilianCost(
      CIVILIAN_BLUEPRINTS.trade_ship.cost,
      city,
      world.tradeRoutes,
      fState,
      world.grid,
      aiHap
    );

    const shipMaxRange = TRADE_SHIP_RANGE + docBonuses.tradeRangeBonus;
    const landMaxRange = CARAVAN_TRADE_RANGE + docBonuses.tradeRangeBonus;

    const canCoastalTrade =
      isCityCoastal(world.grid, city) &&
      world.cities.some(
        (other) =>
          other.id !== city.id &&
          isCityCoastal(world.grid, other) &&
          hexDistance(city, other) <= shipMaxRange &&
          (other.owner === null ||
            other.owner === aiId ||
            (!areFactionsAtWar(world.diplomacy, aiId, other.owner) &&
              getRelation(world, aiId, other.owner).discovered))
      );
    const canLandTrade = world.cities.some(
      (other) =>
        other.id !== city.id &&
        hexDistance(city, other) <= landMaxRange &&
        (other.owner === null ||
          other.owner === aiId ||
          (!areFactionsAtWar(world.diplomacy, aiId, other.owner) &&
            getRelation(world, aiId, other.owner).discovered))
    );

    let recruitedThisCity = false;

    const maxAiTraderCap = Math.min(6, Math.max(2, Math.round(ownedCities.length + personality.tradeWeight)));
    const traderGoldCushion =
      fState.doctrine === 'golden_mercantile' || victoryGoal === 'economic' || personality.tradeWeight >= 1.2
        ? 15
        : 28;
    const minDefendersForTrade = activeTraders === 0 ? 1 : 2;

    // Prioritize a Builder if cities need tile improvements and military is established
    if (
      !occupied &&
      combatUnitsCount >= 2 &&
      activeBuilders < Math.min(2, ownedCities.length) &&
      fState.gold >= builderCost + 35 &&
      findImprovableTargets(world, aiId).length > 0
    ) {
      fState.gold -= builderCost;
      const newBuilder = createUnitFromBlueprint(
        aiId,
        'builder',
        city.col,
        city.row,
        fState.era,
        false,
        fState.researchedTechIds,
        city,
        fState.doctrine,
        fState.era,
        false,
        fState.ideology,
        fState.ideologyTenets
      );
      newBuilder.movesLeft = 0;
      newBuilder.hasAttacked = true;
      world.units.push(newBuilder);
      currentUnits.push(newBuilder);
      events.push({
        type: 'recruit',
        factionId: aiId,
        unit: newBuilder,
        toCol: city.col,
        toRow: city.row,
      });
      recruitedThisCity = true;
    } else if (
      !occupied &&
      aiHap.canTrainSettlers &&
      combatUnitsCount >= 2 &&
      activeSettlers === 0 &&
      ownedCities.length < maxAiCities &&
      fState.gold >= settlerCost + 45 &&
      findValidSettleSites(world, aiId).length > 0
    ) {
      fState.gold -= settlerCost;
      const newSettler = createUnitFromBlueprint(
        aiId,
        'settler',
        city.col,
        city.row,
        fState.era,
        false,
        fState.researchedTechIds,
        city,
        fState.doctrine,
        fState.era,
        false,
        fState.ideology,
        fState.ideologyTenets
      );
      newSettler.movesLeft = 0;
      newSettler.hasAttacked = true;
      world.units.push(newSettler);
      currentUnits.push(newSettler);
      events.push({
        type: 'recruit',
        factionId: aiId,
        unit: newSettler,
        toCol: city.col,
        toRow: city.row,
      });
      recruitedThisCity = true;
    } else if (
      !occupied &&
      !savingForAscension &&
      !savingForEconomic &&
      combatUnitsCount >= minDefendersForTrade &&
      activeTraders < maxAiTraderCap &&
      ((canCoastalTrade && fState.gold >= tradeShipCost + traderGoldCushion) ||
        (canLandTrade && fState.gold >= caravanCost + traderGoldCushion))
    ) {
      const recruitSlot: 'trade_ship' | 'caravan' =
        canCoastalTrade && fState.gold >= tradeShipCost + traderGoldCushion
          ? 'trade_ship'
          : 'caravan';
      const costToPay = recruitSlot === 'trade_ship' ? tradeShipCost : caravanCost;
      fState.gold -= costToPay;
      const newTrader = createUnitFromBlueprint(
        aiId,
        recruitSlot,
        city.col,
        city.row,
        fState.era,
        false,
        fState.researchedTechIds,
        city,
        fState.doctrine,
        fState.era,
        false,
        fState.ideology,
        fState.ideologyTenets
      );
      newTrader.movesLeft = 0;
      newTrader.hasAttacked = true;
      world.units.push(newTrader);
      currentUnits.push(newTrader);
      events.push({
        type: 'recruit',
        factionId: aiId,
        unit: newTrader,
        toCol: city.col,
        toRow: city.row,
      });
      recruitedThisCity = true;
    }

    const skipNonEssentialSpend =
      (savingForAscension || savingForEconomic) && combatUnitsCount >= 3;

    if (!recruitedThisCity && !skipNonEssentialSpend) {
      const resourceSummaryNow = getFactionResourceSummary(world, aiId);
      const recruitOptions = getCityRecruitOptions(
        fState,
        city,
        world.grid,
        world.tradeRoutes,
        resourceSummaryNow,
        aiHap
      ).filter((opt) => opt.unlocked && opt.hasStrategicResource !== false && !opt.blueprint.isCivilian);

      const frontlineCount = currentUnits.filter((u) => !isCivilianUnit(u) && u.range === 1).length;
      const backlineCount = currentUnits.filter((u) => !isCivilianUnit(u) && u.range > 1).length;

      const sortedOptions = [...recruitOptions].sort((a, b) => {
        if (a.blueprint.slot === 'unique' && !currentUnits.some((u) => u.slot === 'unique')) return -1;
        if (b.blueprint.slot === 'unique' && !currentUnits.some((u) => u.slot === 'unique')) return 1;
        // Maintain healthy frontline/backline balance (~55% melee/cavalry, ~45% ranged/siege)
        const aNeedFront = a.blueprint.range === 1 && frontlineCount <= backlineCount;
        const bNeedFront = b.blueprint.range === 1 && frontlineCount <= backlineCount;
        if (aNeedFront !== bNeedFront) return aNeedFront ? -1 : 1;
        if (a.sourceEra !== b.sourceEra) return b.sourceEra - a.sourceEra;
        const countA = currentUnits.filter((u) => u.slot === a.blueprint.slot).length;
        const countB = currentUnits.filter((u) => u.slot === b.blueprint.slot).length;
        return countA - countB || a.blueprint.cost - b.blueprint.cost;
      });

      const chosenOpt =
        sortedOptions.find((cand) => fState.gold >= cand.blueprint.cost) ?? sortedOptions[0];

      const preferGoldUpgradeForEcon =
        victoryGoal === 'economic' &&
        getFactionIncome(world, aiId).gold < ECONOMIC_VICTORY_INCOME &&
        city.goldLevel < 4 &&
        combatUnitsCount >= 4 &&
        fState.gold >= getCityGoldUpgradeCost(city) + 40;

      if (preferGoldUpgradeForEcon) {
        fState.gold -= getCityGoldUpgradeCost(city);
        city.goldLevel += 1;
      } else if (!occupied && chosenOpt && fState.gold >= chosenOpt.blueprint.cost && combatUnitsCount < maxAiCombatUnits) {
        fState.gold -= chosenOpt.blueprint.cost;
        const newUnit = createUnitFromBlueprint(
          aiId,
          chosenOpt.blueprint.slot,
          city.col,
          city.row,
          chosenOpt.sourceEra,
          false,
          fState.researchedTechIds,
          city,
          fState.doctrine,
          fState.era,
          false,
          fState.ideology,
          fState.ideologyTenets
        );
        newUnit.movesLeft = 0;
        newUnit.hasAttacked = true;
        world.units.push(newUnit);
        currentUnits.push(newUnit);
        events.push({
          type: 'recruit',
          factionId: aiId,
          unit: newUnit,
          toCol: city.col,
          toRow: city.row,
        });
      } else if (fState.gold >= getCityGoldUpgradeCost(city) + 75 && city.goldLevel < 3) {
        fState.gold -= getCityGoldUpgradeCost(city);
        city.goldLevel += 1;
      } else if (
        fState.gold >= getCityDefenseUpgradeCost(city) + 95 &&
        city.defenseLevel < 2 &&
        city.hp < city.maxHp
      ) {
        fState.gold -= getCityDefenseUpgradeCost(city);
        city.defenseLevel += 1;
        city.maxHp += 25;
        city.hp = Math.min(city.maxHp, city.hp + 30);
      }
    }
  }

  // 2a. World Wonder Construction: Actively compete for unclaimed tech-unlocked Wonders
  tryBuildAiWonder(
    world,
    aiId,
    ownedCities,
    capitalOrFirstCity,
    victoryGoal,
    savingForAscension,
    savingForEconomic,
    events
  );

  // 2b. Diplomacy Evaluation: Warmonger Denouncements, Defensive Coalitions, Personality-Driven War & Peace
  const crisisActive = Boolean(world.crisis?.triggered && !world.crisis.resolved);
  const activeRivals = [world.playerFaction, ...world.aiFactions].filter(
    (fid) => fid !== aiId && !world.factions[fid]?.isEliminated
  );
  const aiCombatCount = world.units.filter(
    (u) => !u.isRogue && u.factionId === aiId && u.hp > 0 && !u.isCivilian
  ).length;
  const aiStr = getFactionMilitaryStrength(world, aiId);

  for (const rivalId of activeRivals) {
    const rel = getRelation(world, aiId, rivalId);
    if (!rel.discovered) continue;
    const rivalState = world.factions[rivalId];
    const docAlign = getDoctrineAlignment(fState.doctrine, rivalState?.doctrine);
    const ideoAlign = getIdeologyAlignment(fState.ideology, rivalState?.ideology);
    const rivalWarmonger = rivalState?.warmongerPenalty ?? 0;
    const perceivedThreat = rivalWarmonger * personality.warmongerSensitivity;
    const dipSummary = getDiplomaticRelationship(world, aiId, rivalId);

    if (rel.status === 'peace') {
      // Denounce severe warmongers (cancels mutual Trade Routes & Open Borders)
      if (
        !(rivalState?.denouncedBy ?? []).includes(aiId) &&
        (perceivedThreat >= 32 || (rivalWarmonger >= 22 && dipSummary.score <= -28))
      ) {
        const denRes = denounceFaction(world, aiId, rivalId);
        if (denRes.ok && capitalOrFirstCity) {
          const actorName = FACTIONS[aiId].name;
          const targetName = FACTIONS[rivalId].name;
          events.push({
            type: 'denounce',
            factionId: aiId,
            targetFactionId: rivalId,
            targetFactionName: targetName,
            toCol: capitalOrFirstCity.col,
            toRow: capitalOrFirstCity.row,
            announcement: {
              id: nextId('news'),
              kind: 'denouncement',
              title: `${actorName} Denounced ${targetName}`,
              subtitle:
                denRes.cancelledRoutes > 0
                  ? `Warmongering condemned — ${denRes.cancelledRoutes} trade route(s) & borders severed.`
                  : 'Diplomatic ties severed over territorial aggression.',
              factionId: aiId,
              col: capitalOrFirstCity.col,
              row: capitalOrFirstCity.row,
              turn: world.turn,
            },
          });
        }
      }

      // Form Defensive Coalitions against mutual threats / notorious warmongers
      const commonThreatExists = activeRivals.some(
        (otherId) =>
          otherId !== rivalId &&
          ((world.factions[otherId]?.warmongerPenalty ?? 0) >= 40 ||
            areFactionsAtWar(world.diplomacy, aiId, otherId) ||
            areFactionsAtWar(world.diplomacy, rivalId, otherId))
      );
      const isDenouncedEither =
        Boolean(rivalState?.denouncedBy?.includes(aiId)) ||
        Boolean(fState.denouncedBy?.includes(rivalId));

      if (
        commonThreatExists &&
        !isDenouncedEither &&
        perceivedThreat < 24 &&
        (dipSummary.score >= 5 || docAlign === 'same' || ideoAlign === 'same' || crisisActive) &&
        !(fState.coalitionWith ?? []).includes(rivalId) &&
        Math.random() < 0.72
      ) {
        if (formDefensiveCoalition(world, aiId, rivalId) && capitalOrFirstCity) {
          const actorName = FACTIONS[aiId].name;
          const partnerName = FACTIONS[rivalId].name;
          events.push({
            type: 'coalition',
            factionId: aiId,
            targetFactionId: rivalId,
            targetFactionName: partnerName,
            toCol: capitalOrFirstCity.col,
            toRow: capitalOrFirstCity.row,
            announcement: {
              id: nextId('news'),
              kind: 'coalition_formed',
              title: `Defensive Coalition: ${actorName} & ${partnerName}`,
              subtitle: 'United pact forged with Open Borders to deter warmongers.',
              factionId: aiId,
              col: capitalOrFirstCity.col,
              row: capitalOrFirstCity.row,
              turn: world.turn,
            },
          });
        }
      }

      if (
        !isDenouncedEither &&
        (docAlign === 'same' || ideoAlign === 'same' || crisisActive) &&
        !rel.openBorders &&
        Math.random() < 0.65
      ) {
        rel.openBorders = true;
      }

      const peaceCooldownOk =
        rel.peaceSignedTurn === null || world.turn - rel.peaceSignedTurn >= 4;
      if (!peaceCooldownOk || aiCombatCount < 3) continue;

      const rivalStr = getFactionMilitaryStrength(world, rivalId);
      const rivalCities = world.cities.filter((c) => c.owner === rivalId);
      const borderThreshold = docAlign === 'opposed' || ideoAlign === 'different' ? 6 : 5;
      const expandedTooClose =
        !crisisActive &&
        docAlign !== 'same' &&
        ideoAlign !== 'same' &&
        !(fState.coalitionWith ?? []).includes(rivalId) &&
        ownedCities.some((oc) =>
          rivalCities.some((rc) => hexDistance(oc, rc) <= borderThreshold)
        );
      const alreadyAtWar = activeRivals.some((other) => areFactionsAtWar(world.diplomacy, aiId, other));

      // Coalition partners join defensive wars against aggressors
      const coalitionPartnerAtWar = (fState.coalitionWith ?? []).some(
        (partnerId) =>
          !world.factions[partnerId]?.isEliminated &&
          areFactionsAtWar(world.diplomacy, partnerId, rivalId)
      );
      const warmongerContainmentWar =
        perceivedThreat >= 52 && aiStr >= rivalStr * 0.85 && !alreadyAtWar;

      const aggrFactor = Math.max(0.65, Math.min(1.45, personality.aggression));
      const ideoStrMult = ideoAlign === 'different' ? 0.85 : ideoAlign === 'same' ? 1.35 : 1;
      const strRatioNeeded =
        ((docAlign === 'same' ? 1.9 : docAlign === 'opposed' ? 1.0 : 1.28) * ideoStrMult) /
        aggrFactor;

      const rivalLooksWeak = crisisActive
        ? (docAlign === 'opposed' || ideoAlign === 'different') &&
          aiStr > rivalStr * 1.75 &&
          !alreadyAtWar
        : !(fState.coalitionWith ?? []).includes(rivalId) &&
          aiStr > rivalStr * strRatioNeeded &&
          !alreadyAtWar;

      const baseLateTurn =
        (docAlign === 'same' ? 28 : docAlign === 'opposed' ? 10 : 14) +
        (ideoAlign === 'different' ? -4 : ideoAlign === 'same' ? 8 : 0);
      const lateTurnThreshold = Math.max(6, Math.round(baseLateTurn / aggrFactor));
      const lateGamePush =
        !crisisActive &&
        !(fState.coalitionWith ?? []).includes(rivalId) &&
        personality.aggression >= 0.85 &&
        world.turn >= lateTurnThreshold &&
        !alreadyAtWar;

      if (
        coalitionPartnerAtWar ||
        warmongerContainmentWar ||
        expandedTooClose ||
        rivalLooksWeak ||
        lateGamePush
      ) {
        if (declareWarBetween(world, aiId, rivalId) && capitalOrFirstCity) {
          events.push({
            type: 'war_declared',
            factionId: aiId,
            targetFactionId: rivalId,
            toCol: capitalOrFirstCity.col,
            toRow: capitalOrFirstCity.row,
          });
        }
      }
    } else if (rel.status === 'war' && rivalId !== world.playerFaction) {
      const rivalStr = getFactionMilitaryStrength(world, rivalId);
      const turnsAtWar = world.turn - (rel.warStartTurn ?? world.turn);
      const isHostileAlignment = docAlign === 'opposed' || ideoAlign === 'different';
      const isFriendlyAlignment = docAlign === 'same' || ideoAlign === 'same';
      const shouldSettle = crisisActive
        ? turnsAtWar >= 2 && (!isHostileAlignment || aiStr < rivalStr * 1.15)
        : isFriendlyAlignment
        ? turnsAtWar >= 3 && (ownedCities.length <= 1 || aiStr < rivalStr * 0.78)
        : isHostileAlignment
        ? ownedCities.length <= 1 && aiStr < rivalStr * 0.45 && turnsAtWar >= 6
        : ownedCities.length <= 1 && aiStr < rivalStr * 0.55 && turnsAtWar >= 4;

      if (shouldSettle && capitalOrFirstCity) {
        rel.status = 'peace';
        rel.warStartTurn = null;
        rel.peaceSignedTurn = world.turn;
        events.push({
          type: 'peace_signed',
          factionId: aiId,
          targetFactionId: rivalId,
          toCol: capitalOrFirstCity.col,
          toRow: capitalOrFirstCity.row,
        });
      }
    }
  }

  // 3. Move, Civilian Expansion/Improvements, Active Abilities & Attack
  const activeRiftsGlobal = crisisActive
    ? (world.crisis?.portals ?? []).filter((p) => p.hp > 0)
    : [];

  // Designate a Crisis Rift Strike Force (nearest healthy combat units to active Abyssal Rifts)
  const riftHunterIds = new Set<string>();
  if (activeRiftsGlobal.length > 0) {
    const healthyCombat = world.units.filter(
      (u) => !u.isRogue && u.factionId === aiId && u.hp >= u.maxHp * 0.4 && !isCivilianUnit(u)
    );
    const maxHunters = Math.max(1, Math.ceil(healthyCombat.length * 0.55));
    const sortedForRift = [...healthyCombat].sort((a, b) => {
      const distA = Math.min(...activeRiftsGlobal.map((r) => hexDistance(a, r)));
      const distB = Math.min(...activeRiftsGlobal.map((r) => hexDistance(b, r)));
      return distA - distB;
    });
    for (const u of sortedForRift.slice(0, maxHunters)) {
      riftHunterIds.add(u.id);
    }
  }

  const aiUnits = world.units
    .filter(
      (u) =>
        !u.isRogue &&
        u.factionId === aiId &&
        u.hp > 0 &&
        (u.movesLeft > 0 || !u.hasAttacked || (u.abilityCooldown ?? 0) === 0)
    )
    .sort((a, b) => {
      const rank = (u: UnitInstance) => {
        if (u.slot === 'settler') return -1;
        if (isTraderUnit(u) || u.slot === 'builder') return 0;
        if (u.hp < u.maxHp * 0.35) return 1; // Wounded units retreat first to clear space
        if (u.range === 1) return 2; // Frontline melee/cavalry position ahead of ranged
        return 3; // Ranged/siege fire behind frontline & finish low-HP targets
      };
      return rank(a) - rank(b);
    });

  for (const unit of aiUnits) {
    if (unit.hp <= 0) continue;

    // 3.0. Trader AI (Caravan & Trade Ship): Establish route if idle, otherwise skip manual moves
    if (isTraderUnit(unit)) {
      if (unit.activeTradeRouteId) {
        continue;
      }
      const originCity = getOriginCityForTrader(world, unit);
      if (originCity) {
        const destOptions = getValidTradeDestinations(world, originCity, unit);
        if (destOptions.length > 0) {
          const sorted = [...destOptions].sort((a, b) => {
            if (victoryGoal === 'economic') {
              return b.goldPerTurn * 1.5 + b.sciencePerTurn - (a.goldPerTurn * 1.5 + a.sciencePerTurn);
            }
            const sa = a.goldPerTurn + a.sciencePerTurn * 1.4 + a.foodPerTurn * 1.3 + a.productionPerTurn;
            const sb = b.goldPerTurn + b.sciencePerTurn * 1.4 + b.foodPerTurn * 1.3 + b.productionPerTurn;
            return sb - sa;
          });
          const pick = sorted[0];
          const route = establishTradeRoute(world, unit, originCity, pick.city.id);
          if (route) {
            events.push({
              type: 'trade_route',
              factionId: aiId,
              unit,
              cityName: originCity.name,
              destCityName: pick.city.name,
              toCol: unit.col,
              toRow: unit.row,
            });
            continue;
          }
        }
      }
      if (unit.movesLeft > 0) {
        const reachable = getReachableHexes(
          unit,
          fState.era,
          world.grid,
          world.units,
          world.cities,
          fState.researchedTechIds,
          world.diplomacy,
          world.crisis?.portals
        );
        const homeTarget =
          ownedCities.find(
            (c) => unit.slot !== 'trade_ship' || isCityCoastal(world.grid, c)
          ) ?? capitalOrFirstCity;
        if (reachable.size > 0 && homeTarget) {
          let bestStep: { col: number; row: number; d: number } | null = null;
          reachable.forEach((_cost, key) => {
            const [cStr, rStr] = key.split(',');
            const col = Number(cStr);
            const row = Number(rStr);
            const d = hexDistance({ col, row }, homeTarget);
            if (!bestStep || d < bestStep.d) {
              bestStep = { col, row, d };
            }
          });
          if (bestStep) {
            const chosen = bestStep as { col: number; row: number; d: number };
            const fromCol = unit.col;
            const fromRow = unit.row;
            unit.col = chosen.col;
            unit.row = chosen.row;
            unit.movesLeft = 0;
            events.push({
              type: 'move',
              factionId: aiId,
              unit,
              fromCol,
              fromRow,
              toCol: chosen.col,
              toRow: chosen.row,
            });
          }
        }
      }
      continue;
    }

    // 3a. Settler AI: Found a city on valid tile or march toward nearest valid settle site
    if (unit.slot === 'settler') {
      if (canSettlerFoundCity(world, unit).ok) {
        const newCity = foundCityWithSettler(world, unit);
        if (newCity) {
          recomputeFactionVisibility(world, aiId);
          events.push({
            type: 'found_city',
            factionId: aiId,
            cityName: newCity.name,
            toCol: newCity.col,
            toRow: newCity.row,
          });
        }
        continue;
      }

      if (unit.movesLeft > 0) {
        const reachable = getReachableHexes(
          unit,
          fState.era,
          world.grid,
          world.units,
          world.cities,
          fState.researchedTechIds,
          world.diplomacy,
          world.crisis?.portals
        );
        const sites = findValidSettleSites(world, aiId);
        const targetSite = sites[0];
        if (reachable.size > 0 && targetSite) {
          let bestStep: { col: number; row: number; score: number } | null = null;
          reachable.forEach((_cost, key) => {
            const [cStr, rStr] = key.split(',');
            const col = Number(cStr);
            const row = Number(rStr);
            const tile = world.grid[row][col];
            const isSettleReady =
              (tile.terrain === 'plains' || tile.terrain === 'forest' || tile.terrain === 'marsh') &&
              !world.cities.some((c) => hexDistance({ col, row }, c) < 3);
            const d = hexDistance({ col, row }, targetSite);
            const score = (isSettleReady ? 200 : 0) - d * 12;
            if (!bestStep || score > bestStep.score) {
              bestStep = { col, row, score };
            }
          });
          if (bestStep) {
            const chosen = bestStep as { col: number; row: number; score: number };
            const fromCol = unit.col;
            const fromRow = unit.row;
            unit.col = chosen.col;
            unit.row = chosen.row;
            unit.movesLeft = 0;
            events.push({
              type: 'move',
              factionId: aiId,
              unit,
              fromCol,
              fromRow,
              toCol: chosen.col,
              toRow: chosen.row,
            });
            if (canSettlerFoundCity(world, unit).ok) {
              const newCity = foundCityWithSettler(world, unit);
              if (newCity) {
                recomputeFactionVisibility(world, aiId);
                events.push({
                  type: 'found_city',
                  factionId: aiId,
                  cityName: newCity.name,
                  toCol: newCity.col,
                  toRow: newCity.row,
                });
              }
            }
          }
        }
      }
      continue;
    }

    // 3b. Builder AI: Construct Farm/Mine/Mana Shrine or Roads on owned territory tiles
    if (unit.slot === 'builder') {
      const curAction = getBuilderTileImprovementOption(world, unit);
      if (curAction) {
        const res = buildTileImprovement(world, unit);
        if (res.ok && res.type) {
          events.push({
            type: 'improve',
            factionId: aiId,
            improvementType: res.type,
            unit,
            toCol: unit.col,
            toRow: unit.row,
          });
        }
        continue;
      }

      if (unit.movesLeft > 0) {
        const reachable = getReachableHexes(
          unit,
          fState.era,
          world.grid,
          world.units,
          world.cities,
          fState.researchedTechIds,
          world.diplomacy,
          world.crisis?.portals
        );
        const improvableTargets = findImprovableTargets(world, aiId);
        if (reachable.size > 0 && improvableTargets.length > 0) {
          let bestMove: { col: number; row: number; score: number; cost: number } | null = null;
          reachable.forEach((cost, key) => {
            const [cStr, rStr] = key.split(',');
            const col = Number(cStr);
            const row = Number(rStr);
            const direct = improvableTargets.find((t) => t.col === col && t.row === row);
            let minDist = Infinity;
            for (const t of improvableTargets) {
              minDist = Math.min(minDist, hexDistance({ col, row }, t));
            }
            const score = (direct ? 180 + direct.score : 0) - minDist * 14;
            if (!bestMove || score > bestMove.score) {
              bestMove = { col, row, score, cost };
            }
          });
          if (bestMove) {
            const chosen = bestMove as { col: number; row: number; score: number; cost: number };
            const fromCol = unit.col;
            const fromRow = unit.row;
            unit.col = chosen.col;
            unit.row = chosen.row;
            unit.movesLeft = Math.max(0, Number((unit.movesLeft - chosen.cost).toFixed(2)));
            events.push({
              type: 'move',
              factionId: aiId,
              unit,
              fromCol,
              fromRow,
              toCol: chosen.col,
              toRow: chosen.row,
            });
            const afterAction = getBuilderTileImprovementOption(world, unit);
            if (afterAction) {
              const res = buildTileImprovement(world, unit);
              if (res.ok && res.type) {
                events.push({
                  type: 'improve',
                  factionId: aiId,
                  improvementType: res.type,
                  unit,
                  toCol: unit.col,
                  toRow: unit.row,
                });
              }
            } else if (
              world.grid[unit.row]?.[unit.col]?.owner === aiId &&
              canBuilderBuildRoad(world, unit).ok
            ) {
              buildRoadWithBuilder(world, unit);
            }
          }
        } else if (
          world.grid[unit.row]?.[unit.col]?.owner === aiId &&
          canBuilderBuildRoad(world, unit).ok
        ) {
          buildRoadWithBuilder(world, unit);
        } else if (reachable.size > 0) {
          // Move toward an unroaded owned land hex to build a road
          let bestRoadStep: { col: number; row: number; score: number; cost: number } | null = null;
          reachable.forEach((cost, key) => {
            const [cStr, rStr] = key.split(',');
            const col = Number(cStr);
            const row = Number(rStr);
            const t = world.grid[row]?.[col];
            if (!t || t.owner !== aiId || t.hasRoad) return;
            if (t.terrain !== 'plains' && t.terrain !== 'forest' && t.terrain !== 'marsh') return;
            const score = 50 - (capitalOrFirstCity ? hexDistance({ col, row }, capitalOrFirstCity) : 0);
            if (!bestRoadStep || score > bestRoadStep.score) {
              bestRoadStep = { col, row, score, cost };
            }
          });
          if (bestRoadStep) {
            const chosen = bestRoadStep as { col: number; row: number; score: number; cost: number };
            const fromCol = unit.col;
            const fromRow = unit.row;
            unit.col = chosen.col;
            unit.row = chosen.row;
            unit.movesLeft = Math.max(0, Number((unit.movesLeft - chosen.cost).toFixed(2)));
            events.push({
              type: 'move',
              factionId: aiId,
              unit,
              fromCol,
              fromRow,
              toCol: chosen.col,
              toRow: chosen.row,
            });
            if (canBuilderBuildRoad(world, unit).ok) {
              buildRoadWithBuilder(world, unit);
            }
          }
        }
      }
      continue;
    }

    // Brood Queen Active Ability: Spawn Broodling on nearest open adjacent tile toward enemy
    const spawnTargets = getSpawnBroodlingHexes(world, unit);
    if (spawnTargets.size > 0 && currentUnits.length < 13) {
      const enemies = world.units.filter((u) => u.hp > 0 && (u.isRogue || u.factionId !== aiId));
      const nonOwned = world.cities.filter((c) => c.owner !== aiId);
      let bestSpawn: { col: number; row: number; dist: number } | null = null;
      spawnTargets.forEach((key) => {
        const [cStr, rStr] = key.split(',');
        const col = Number(cStr);
        const row = Number(rStr);
        let minDist = Infinity;
        for (const e of enemies) {
          minDist = Math.min(minDist, hexDistance({ col, row }, e));
        }
        for (const c of nonOwned) {
          minDist = Math.min(minDist, hexDistance({ col, row }, c));
        }
        if (!bestSpawn || minDist < bestSpawn.dist) {
          bestSpawn = { col, row, dist: minDist };
        }
      });
      if (bestSpawn) {
        const chosen = bestSpawn as { col: number; row: number; dist: number };
        const broodling = spawnBroodlingOnHex(world, unit, chosen.col, chosen.row);
        if (broodling) {
          currentUnits.push(broodling);
          events.push({
            type: 'spawn',
            factionId: aiId,
            unit: broodling,
            toCol: chosen.col,
            toRow: chosen.row,
          });
        }
      }
    }

    // 3c-1. Low-HP Retreat & Heal (<35% HP): Move toward friendly territory/cities and fortify
    const isCriticallyWounded = !isCivilianUnit(unit) && unit.hp < unit.maxHp * 0.35;
    if (isCriticallyWounded) {
      const aiVisRetreat = recomputeFactionVisibility(world, aiId);
      const nearbyThreats = world.units.filter(
        (eu) =>
          eu.hp > 0 &&
          !isCivilianUnit(eu) &&
          areUnitsHostile(world.diplomacy, unit, eu) &&
          aiVisRetreat[eu.row]?.[eu.col] === 'visible'
      );
      const minThreatNow = nearbyThreats.reduce(
        (mn, eu) => Math.min(mn, hexDistance(unit, eu)),
        Infinity
      );
      const curTile = world.grid[unit.row]?.[unit.col];
      const inFriendlyCityNow = ownedCities.some(
        (c) => c.col === unit.col && c.row === unit.row
      );
      const inSafeFriendlyTerritoryNow =
        inFriendlyCityNow || (curTile?.owner === aiId && minThreatNow >= 2);

      if (!inSafeFriendlyTerritoryNow && unit.movesLeft > 0 && ownedCities.length > 0) {
        const retreatReach = getReachableHexes(
          unit,
          fState.era,
          world.grid,
          world.units,
          world.cities,
          fState.researchedTechIds,
          world.diplomacy,
          world.crisis?.portals
        );
        if (retreatReach.size > 0) {
          const friendlyMedics = world.units.filter(
            (mu) =>
              mu.id !== unit.id &&
              !mu.isRogue &&
              mu.factionId === aiId &&
              mu.hp > 0 &&
              ((mu.promotions ?? []).includes('medic') || mu.slot === 'unique')
          );
          let bestRetreat: { col: number; row: number; score: number } | null = null;
          retreatReach.forEach((_cost, key) => {
            const [cStr, rStr] = key.split(',');
            const col = Number(cStr);
            const row = Number(rStr);
            const t = world.grid[row]?.[col];
            const isFriendlyCity = ownedCities.some((c) => c.col === col && c.row === row);
            const minHomeDist = Math.min(
              ...ownedCities.map((c) => hexDistance({ col, row }, c))
            );
            const minEnemyDist = nearbyThreats.reduce(
              (mn, eu) => Math.min(mn, hexDistance({ col, row }, eu)),
              12
            );
            const nearMedic = friendlyMedics.some(
              (mu) => hexDistance({ col, row }, mu) <= 1
            );
            let score =
              (isFriendlyCity ? 245 : 0) +
              (nearMedic ? 85 : 0) +
              (t?.owner === aiId ? 115 : 0) +
              Math.min(6, minEnemyDist) * 20 -
              minHomeDist * 16;
            if (minEnemyDist <= 1) score -= 140;
            if (t?.terrain === 'forest') score += 14;
            if (t?.terrain === 'mountain') score += 18;
            if (!bestRetreat || score > bestRetreat.score) {
              bestRetreat = { col, row, score };
            }
          });
          if (bestRetreat) {
            const chosen = bestRetreat as { col: number; row: number; score: number };
            const fromCol = unit.col;
            const fromRow = unit.row;
            unit.col = chosen.col;
            unit.row = chosen.row;
            unit.movesLeft = 0;
            unit.isFortified = false;
            recomputeFactionVisibility(world, aiId);
            events.push({
              type: 'move',
              factionId: aiId,
              unit,
              fromCol,
              fromRow,
              toCol: chosen.col,
              toRow: chosen.row,
            });
          }
        }
      }

      // Fortify & heal in place once retreated or if already inside friendly borders
      const afterTile = world.grid[unit.row]?.[unit.col];
      const minThreatAfter = nearbyThreats.reduce(
        (mn, eu) => Math.min(mn, hexDistance(unit, eu)),
        Infinity
      );
      if (
        ownedCities.some((c) => c.col === unit.col && c.row === unit.row) ||
        afterTile?.owner === aiId ||
        minThreatAfter >= 2
      ) {
        unit.isFortified = true;
        unit.movesLeft = 0;
        unit.hasAttacked = true;
        unit.hp = Math.min(unit.maxHp, unit.hp + 15);
      }
      continue;
    }

    let targets = getAttackableTargets(
      unit,
      world.units,
      world.cities,
      world.diplomacy,
      world.crisis?.portals
    );

    // Ranged/Siege repositioning: if a ranged unit is dangerously adjacent (d===1) to an enemy it cannot one-shot, step back to range before firing
    if (unit.range > 1 && unit.movesLeft > 0) {
      const adjacentThreat = world.units.find(
        (eu) =>
          eu.hp > 0 &&
          !isCivilianUnit(eu) &&
          areUnitsHostile(world.diplomacy, unit, eu) &&
          hexDistance(unit, eu) === 1
      );
      if (adjacentThreat) {
        const inPlacePreview = calculateCombatPreview(world, unit, adjacentThreat.col, adjacentThreat.row);
        if (!inPlacePreview?.targetWillDieOrCapture) {
          targets = {
            enemyUnitKeys: new Set<string>(),
            enemyCityKeys: new Set<string>(),
            enemyRiftKeys: new Set<string>(),
          };
        }
      } else if (
        targets.enemyUnitKeys.size > 0 ||
        targets.enemyCityKeys.size > 0 ||
        targets.enemyRiftKeys.size > 0
      ) {
        // Even at range 2+, if an unscreened ranged/siege unit stands ahead of friendly melee/cavalry, tuck behind the frontline while keeping a target in range
        const frontline = world.units.filter(
          (fu) =>
            fu.id !== unit.id &&
            !fu.isRogue &&
            fu.factionId === aiId &&
            fu.hp >= fu.maxHp * 0.35 &&
            !isCivilianUnit(fu) &&
            fu.range === 1
        );
        const visibleThreats = world.units.filter(
          (eu) =>
            eu.hp > 0 &&
            !isCivilianUnit(eu) &&
            areUnitsHostile(world.diplomacy, unit, eu)
        );
        if (frontline.length > 0 && visibleThreats.length > 0) {
          const nearestThreat = [...visibleThreats].sort(
            (a, b) => hexDistance(unit, a) - hexDistance(unit, b)
          )[0];
          const curThreatDist = hexDistance(unit, nearestThreat);
          const alreadyScreened = frontline.some(
            (ff) =>
              hexDistance(unit, ff) <= 2 &&
              hexDistance(ff, nearestThreat) < curThreatDist
          );
          if (!alreadyScreened) {
            const screenReach = getReachableHexes(
              unit,
              fState.era,
              world.grid,
              world.units,
              world.cities,
              fState.researchedTechIds,
              world.diplomacy,
              world.crisis?.portals
            );
            let bestScreenHex: { col: number; row: number; score: number } | null = null;
            screenReach.forEach((_cost, key) => {
              const [cStr, rStr] = key.split(',');
              const col = Number(cStr);
              const row = Number(rStr);
              const dThreat = hexDistance({ col, row }, nearestThreat);
              if (dThreat < 2 || dThreat > unit.range) return;
              const isScreened = frontline.some(
                (ff) =>
                  hexDistance({ col, row }, ff) <= 2 &&
                  hexDistance(ff, nearestThreat) < dThreat
              );
              if (!isScreened) return;
              const minAnyThreat = visibleThreats.reduce(
                (mn, eu) => Math.min(mn, hexDistance({ col, row }, eu)),
                Infinity
              );
              if (minAnyThreat <= 1) return;
              const t = world.grid[row]?.[col];
              const score =
                dThreat * 20 +
                (t?.terrain === 'forest' ? 12 : 0) +
                (t?.terrain === 'city' ? 16 : 0);
              if (!bestScreenHex || score > bestScreenHex.score) {
                bestScreenHex = { col, row, score };
              }
            });
            if (bestScreenHex) {
              const chosenScreen = bestScreenHex as { col: number; row: number; score: number };
              const fromCol = unit.col;
              const fromRow = unit.row;
              unit.col = chosenScreen.col;
              unit.row = chosenScreen.row;
              unit.movesLeft = 0;
              unit.isFortified = false;
              recomputeFactionVisibility(world, aiId);
              events.push({
                type: 'move',
                factionId: aiId,
                unit,
                fromCol,
                fromRow,
                toCol: chosenScreen.col,
                toRow: chosenScreen.row,
              });
              targets = getAttackableTargets(
                unit,
                world.units,
                world.cities,
                world.diplomacy,
                world.crisis?.portals
              );
            }
          }
        }
      }
    }

    // Check if an exposed enemy Trader is directly plunderable within reach right now
    const aiVisNow = recomputeFactionVisibility(world, aiId);
    const hasExposedReachableTrader =
      unit.movesLeft > 0 &&
      !isCivilianUnit(unit) &&
      unit.attack > 0 &&
      (() => {
        const quickReach = getReachableHexes(
          unit,
          fState.era,
          world.grid,
          world.units,
          world.cities,
          fState.researchedTechIds,
          world.diplomacy,
          world.crisis?.portals
        );
        return world.units.some(
          (u) =>
            u.hp > 0 &&
            isTraderUnit(u) &&
            areUnitsHostile(world.diplomacy, unit, u) &&
            aiVisNow[u.row]?.[u.col] === 'visible' &&
            quickReach.has(hexKey(u.col, u.row))
        );
      })();

    // If blocked by a river and Bridge Engineering is unlocked, consider building a bridge toward neutral/war targets
    if (
      targets.enemyUnitKeys.size === 0 &&
      targets.enemyCityKeys.size === 0 &&
      targets.enemyRiftKeys.size === 0 &&
      unit.movesLeft > 0 &&
      fState.gold >= BRIDGE_BUILD_GOLD_COST + 55
    ) {
      const bridgeHexes = getBridgeableWaterHexes(world, unit);
      if (bridgeHexes.size > 0) {
        const goalCities = world.cities.filter(
          (c) => c.owner === null || (c.owner !== aiId && areFactionsAtWar(world.diplomacy, aiId, c.owner))
        );
        const nearestGoal = goalCities.sort((a, b) => hexDistance(unit, a) - hexDistance(unit, b))[0];
        if (nearestGoal) {
          let bestBridge: { col: number; row: number; d: number } | null = null;
          bridgeHexes.forEach((key) => {
            const [cStr, rStr] = key.split(',');
            const col = Number(cStr);
            const row = Number(rStr);
            const d = hexDistance({ col, row }, nearestGoal);
            if (d < hexDistance(unit, nearestGoal) && (!bestBridge || d < bestBridge.d)) {
              bestBridge = { col, row, d };
            }
          });
          if (bestBridge && Math.random() < 0.5) {
            const chosenBridge = bestBridge as { col: number; row: number; d: number };
            if (buildBridgeOnHex(world, unit, chosenBridge.col, chosenBridge.row)) {
              continue;
            }
          }
        }
      }
    }

    if (
      (hasExposedReachableTrader ||
        (targets.enemyUnitKeys.size === 0 &&
          targets.enemyCityKeys.size === 0 &&
          targets.enemyRiftKeys.size === 0)) &&
      unit.movesLeft > 0
    ) {
      const reachable = getReachableHexes(
        unit,
        fState.era,
        world.grid,
        world.units,
        world.cities,
        fState.researchedTechIds,
        world.diplomacy,
        world.crisis?.portals
      );
      if (reachable.size > 0) {
        let bestMove: { col: number; row: number; score: number } | null = null;
        const aiVis = aiVisNow;

        const visibleWarEnemies = world.units.filter(
          (u) =>
            u.hp > 0 &&
            (u.isVoid ||
              u.isRogue ||
              (!u.isRogue && areFactionsAtWar(world.diplomacy, aiId, u.factionId))) &&
            aiVis[u.row]?.[u.col] === 'visible'
        );
        const visibleEnemyTraders = visibleWarEnemies.filter((u) => isTraderUnit(u));
        const activeRifts = (world.crisis?.portals ?? []).filter((p) => p.hp > 0);
        const isRiftHunter = riftHunterIds.has(unit.id) && activeRifts.length > 0;
        const visibleOrKnownGoalCities = world.cities.filter(
          (c) =>
            (c.owner === null || (c.owner !== aiId && areFactionsAtWar(world.diplomacy, aiId, c.owner))) &&
            aiVis[c.row]?.[c.col] !== 'unexplored'
        );

        const friendlyFrontline = world.units.filter(
          (u) =>
            u.id !== unit.id &&
            !u.isRogue &&
            u.factionId === aiId &&
            u.hp >= u.maxHp * 0.35 &&
            !isCivilianUnit(u) &&
            u.range === 1
        );
        const friendlyBackline = world.units.filter(
          (u) =>
            u.id !== unit.id &&
            !u.isRogue &&
            u.factionId === aiId &&
            u.hp > 0 &&
            !isCivilianUnit(u) &&
            u.range > 1
        );

        // Find unexplored frontier tiles to scout if no immediate war targets are visible
        let nearestUnexplored: { col: number; row: number } | null = null;
        if (visibleWarEnemies.length === 0 && visibleOrKnownGoalCities.length === 0 && activeRifts.length === 0) {
          let bestUnexpDist = Infinity;
          for (let r = 0; r < world.grid.length; r++) {
            for (let c = 0; c < world.grid[r].length; c++) {
              if (aiVis[r][c] === 'unexplored' && world.grid[r][c].terrain !== 'water') {
                const d = hexDistance(unit, { col: c, row: r });
                if (d < bestUnexpDist) {
                  bestUnexpDist = d;
                  nearestUnexplored = { col: c, row: r };
                }
              }
            }
          }
        }

        reachable.forEach((_cost, key) => {
          const [cStr, rStr] = key.split(',');
          const col = Number(cStr);
          const row = Number(rStr);
          let score = 0;

          const neutralCity = world.cities.find(
            (c) =>
              c.owner === null &&
              c.col === col &&
              c.row === row &&
              !world.units.some((eu) => eu.hp > 0 && eu.col === col && eu.row === row)
          );
          if (neutralCity) {
            score += 420;
          }

          const plunderableTrader = world.units.find(
            (u) =>
              u.hp > 0 &&
              u.col === col &&
              u.row === row &&
              isTraderUnit(u) &&
              areUnitsHostile(world.diplomacy, unit, u)
          );
          if (plunderableTrader) {
            score += 340;
          }

          // Pursuit bonus toward nearby exposed enemy trade routes (even 2-5 tiles away)
          for (const tr of visibleEnemyTraders) {
            const dTr = hexDistance({ col, row }, tr);
            if (dTr <= 6) {
              score += Math.max(0, 145 - dTr * 22);
            }
          }

          let minEnemyDist = Infinity;
          let nearestEnemy: UnitInstance | null = null;
          for (const eu of visibleWarEnemies) {
            const d = hexDistance({ col, row }, { col: eu.col, row: eu.row });
            if (d < minEnemyDist) {
              minEnemyDist = d;
              nearestEnemy = eu;
            }
            if (d <= unit.range && d >= 1) {
              const lowHpBonus = (1 - eu.hp / eu.maxHp) * 95;
              const flankSetup =
                unit.range === 1 &&
                friendlyFrontline.some((ff) => hexDistance(ff, eu) === 1)
                  ? 45
                  : 0;
              score +=
                125 +
                (eu.isVoid ? 45 : 0) +
                lowHpBonus +
                flankSetup +
                (unit.range > 1 && d === unit.range ? 45 : 0);
            }
            // Ranged/Siege units strongly avoid stepping adjacent to hostile combat units
            if (unit.range > 1 && d === 1 && !isCivilianUnit(eu)) {
              score -= 175;
            }
          }

          // Formation positioning: Melee/Cavalry form a protective front screen; Ranged/Siege shelter behind
          if (unit.range === 1 && nearestEnemy) {
            const myDistToEnemy = hexDistance({ col, row }, nearestEnemy);
            if (friendlyBackline.length > 0) {
              const screensBackline = friendlyBackline.some(
                (fb) =>
                  hexDistance({ col, row }, fb) <= 2 &&
                  myDistToEnemy < hexDistance(fb, nearestEnemy!)
              );
              if (screensBackline) score += 75;
              const hidesBehindRanged = friendlyBackline.some(
                (fb) =>
                  hexDistance({ col, row }, fb) <= 2 &&
                  myDistToEnemy > hexDistance(fb, nearestEnemy!)
              );
              if (hidesBehindRanged) score -= 30;
            }
            const adjacentShieldWall = friendlyFrontline.some(
              (ff) => hexDistance({ col, row }, ff) === 1
            );
            if (adjacentShieldWall) score += 28;
          } else if (unit.range > 1 && nearestEnemy && friendlyFrontline.length > 0) {
            const myDistToEnemy = hexDistance({ col, row }, nearestEnemy);
            const hasFrontScreen = friendlyFrontline.some(
              (ff) =>
                hexDistance({ col, row }, ff) <= 2 &&
                hexDistance(ff, nearestEnemy!) < myDistToEnemy
            );
            if (hasFrontScreen && myDistToEnemy >= 2) score += 85;
          }

          for (const rift of activeRifts) {
            const d = hexDistance({ col, row }, { col: rift.col, row: rift.row });
            if (d < minEnemyDist) minEnemyDist = d;
            const hunterMult = isRiftHunter ? 1.6 : 1.0;
            if (d <= unit.range && d >= 1) {
              score += Math.round((155 + (unit.slot === 'siege' ? 45 : 0)) * hunterMult);
            }
            score -= Math.round(d * (isRiftHunter ? 16 : 6));
          }

          for (const c of visibleOrKnownGoalCities) {
            const d = hexDistance({ col, row }, { col: c.col, row: c.row });
            const capitalBonus = c.isCapital ? (victoryGoal === 'domination' ? 65 : 30) : 0;
            if (d <= unit.range && d >= 1) {
              score += 105 + capitalBonus;
            }
            score -= d * (c.isCapital && victoryGoal === 'domination' ? 12 : 9);
          }

          if (Number.isFinite(minEnemyDist)) {
            score -= unit.range > 1 ? Math.max(0, minEnemyDist - unit.range) * 9 : minEnemyDist * 7;
          } else if (nearestUnexplored) {
            score -= hexDistance({ col, row }, nearestUnexplored) * 8;
          }

          if (aiVis[row]?.[col] === 'unexplored') {
            score += 16;
          }

          const tile = world.grid[row][col];
          if (tile.terrain === 'forest') score += 6;
          if (tile.terrain === 'city') score += 10;
          if (tile.hasRuin) score += 35;
          if (tile.rogueCamp) score += 45;

          if (!bestMove || score > bestMove.score) {
            bestMove = { col, row, score };
          }
        });

        if (bestMove) {
          const chosen = bestMove as { col: number; row: number; score: number };
          const fromCol = unit.col;
          const fromRow = unit.row;
          const plundered = plunderTraderOnHex(world, unit, chosen.col, chosen.row);
          if (plundered) {
            recomputeFactionVisibility(world, aiId);
            events.push({
              type: 'plunder',
              factionId: aiId,
              targetFactionId: plundered.victimFaction,
              traderName: plundered.traderName,
              goldAwarded: plundered.goldAwarded,
              unit,
              fromCol,
              fromRow,
              toCol: chosen.col,
              toRow: chosen.row,
            });
          } else {
            unit.col = chosen.col;
            unit.row = chosen.row;
            unit.movesLeft = 0;
            unit.isFortified = false;
            clearRogueCampIfPresent(world, unit);
            checkAndTriggerAncientRuin(world, unit);
            recomputeFactionVisibility(world, aiId);

            events.push({
              type: 'move',
              factionId: aiId,
              unit,
              fromCol,
              fromRow,
              toCol: chosen.col,
              toRow: chosen.row,
            });

            const landedCity = world.cities.find(
              (c) => c.owner === null && c.col === chosen.col && c.row === chosen.row
            );
            if (landedCity && !unit.isCivilian) {
              landedCity.owner = aiId;
              transferCityTerritoryOwnership(world, landedCity, aiId);
              recomputeFactionVisibility(world, aiId);
              fState.citiesCaptured += 1;
              events.push({
                type: 'capture',
                factionId: aiId,
                toCol: chosen.col,
                toRow: chosen.row,
              });
            }
          }
        }
      }
    }

    targets = getAttackableTargets(
      unit,
      world.units,
      world.cities,
      world.diplomacy,
      world.crisis?.portals
    );
    let chosenTargetKey: string | null = null;
    let bestTargetScore = -Infinity;

    targets.enemyUnitKeys.forEach((key) => {
      const [cStr, rStr] = key.split(',');
      const col = Number(cStr);
      const row = Number(rStr);
      const target = world.units.find((u) => u.hp > 0 && u.col === col && u.row === row);
      if (!target) return;

      const preview = calculateCombatPreview(world, unit, col, row);
      const expectedDmg = preview?.expectedDamage ?? unit.attack;
      const lethalBonus = preview?.targetWillDieOrCapture ? 235 : 0;
      const suicidePenalty = preview?.attackerWillDie && !preview?.targetWillDieOrCapture ? -130 : 0;
      const lowHpFocusBonus = Math.round((1 - target.hp / target.maxHp) * 145) + (target.hp < target.maxHp ? 45 : 0);
      const traderBonus = isTraderUnit(target) ? 200 : 0;

      const engagedAllies = world.units.filter(
        (ally) =>
          ally.id !== unit.id &&
          !ally.isRogue &&
          ally.factionId === aiId &&
          ally.hp > 0 &&
          hexDistance({ col: ally.col, row: ally.row }, { col, row }) <= Math.max(1, ally.range)
      ).length;
      const focusClusterBonus = engagedAllies * 24;

      const flankBonusScore =
        unit.slot === 'cavalry' &&
        world.units.some(
          (ally) =>
            ally.id !== unit.id &&
            !ally.isRogue &&
            ally.factionId === aiId &&
            ally.hp > 0 &&
            hexDistance({ col: ally.col, row: ally.row }, { col, row }) === 1
        )
          ? 35
          : 0;
      const siegeTargetBonus =
        unit.slot === 'siege' &&
        (target.isFortified || world.grid[row][col].terrain === 'city')
          ? 45
          : 0;

      const score =
        140 +
        expectedDmg * 1.4 +
        lethalBonus +
        suicidePenalty +
        lowHpFocusBonus +
        focusClusterBonus +
        traderBonus +
        flankBonusScore +
        siegeTargetBonus +
        (target.isVoid ? 45 : 0) +
        (target.factionId === world.playerFaction ? 15 : 0);

      if (score > bestTargetScore) {
        bestTargetScore = score;
        chosenTargetKey = key;
      }
    });

    targets.enemyCityKeys.forEach((key) => {
      const [cStr, rStr] = key.split(',');
      const col = Number(cStr);
      const row = Number(rStr);
      const city = world.cities.find((c) => c.col === col && c.row === row);
      if (!city) return;
      const preview = calculateCombatPreview(world, unit, col, row);
      const captureBonus = preview?.targetWillDieOrCapture ? 320 : 0;
      const capitalBonus = city.isCapital ? (victoryGoal === 'domination' ? 55 : 25) : 0;
      const score =
        (unit.slot === 'siege' ? 225 : 135) +
        captureBonus +
        capitalBonus +
        (preview?.expectedDamage ?? 0) -
        city.hp * 0.5;
      if (score > bestTargetScore) {
        bestTargetScore = score;
        chosenTargetKey = key;
      }
    });

    targets.enemyRiftKeys.forEach((key) => {
      const [cStr, rStr] = key.split(',');
      const col = Number(cStr);
      const row = Number(rStr);
      const rift = world.crisis?.portals?.find((p) => p.hp > 0 && p.col === col && p.row === row);
      if (!rift) return;
      const preview = calculateCombatPreview(world, unit, col, row);
      const sealBonus = preview?.targetWillDieOrCapture ? 340 : 0;
      const score =
        (unit.slot === 'siege' ? 250 : 195) +
        sealBonus +
        (preview?.expectedDamage ?? 0) -
        Math.round(rift.hp * 0.35);
      if (score > bestTargetScore) {
        bestTargetScore = score;
        chosenTargetKey = key;
      }
    });

    if (chosenTargetKey) {
      const [cStr, rStr] = (chosenTargetKey as string).split(',');
      const tCol = Number(cStr);
      const tRow = Number(rStr);
      const preCol = unit.col;
      const preRow = unit.row;
      const outcome = resolveUnitAttack(world, unit, tCol, tRow);
      recomputeFactionVisibility(world, aiId);
      events.push({
        type: 'attack',
        factionId: aiId,
        unit,
        fromCol: preCol,
        fromRow: preRow,
        toCol: tCol,
        toRow: tRow,
        afterCol: unit.col,
        afterRow: unit.row,
        outcome,
      });
    }
  }

  recomputeFactionVisibility(world, aiId);
  syncAllDiscoveries(world);
  endFactionTurn(world, aiId);
  return events;
}

export interface RogueEvent {
  type: 'spawn' | 'move' | 'attack' | 'plunder';
  unit: UnitInstance;
  fromCol?: number;
  fromRow?: number;
  toCol: number;
  toRow: number;
  goldAwarded?: number;
  traderName?: string;
  outcome?: CombatOutcome;
}

export function executeRogueBanditsTurn(world: WorldState): RogueEvent[] {
  const events: RogueEvent[] = [];

  // 1. Periodically spawn new Bandits from surviving Rogue Encampments
  const activeBandits = world.units.filter((u) => u.isRogue && !u.isVoid && u.hp > 0);
  for (let r = 0; r < world.grid.length; r++) {
    for (let c = 0; c < world.grid[r].length; c++) {
      const camp = world.grid[r][c].rogueCamp;
      if (!camp) continue;
      if (activeBandits.length >= 5) break;
      if (world.turn - camp.lastSpawnTurn < 3) continue;

      const campOccupied = world.units.some((u) => u.hp > 0 && u.col === c && u.row === r);
      let spawnPos: { col: number; row: number } | null = !campOccupied ? { col: c, row: r } : null;
      if (!spawnPos) {
        for (const nb of getNeighbors(c, r)) {
          const tile = world.grid[nb.row]?.[nb.col];
          if (!tile) continue;
          if (tile.terrain === 'mountain' || (tile.terrain === 'water' && !tile.hasBridge)) continue;
          if (world.cities.some((city) => city.col === nb.col && city.row === nb.row)) continue;
          if (world.units.some((u) => u.hp > 0 && u.col === nb.col && u.row === nb.row)) continue;
          spawnPos = nb;
          break;
        }
      }
      if (spawnPos) {
        const bandit = createRogueBanditUnit(spawnPos.col, spawnPos.row, world.turn);
        bandit.movesLeft = 0;
        bandit.hasAttacked = true;
        world.units.push(bandit);
        activeBandits.push(bandit);
        camp.lastSpawnTurn = world.turn;
        events.push({
          type: 'spawn',
          unit: bandit,
          toCol: spawnPos.col,
          toRow: spawnPos.row,
        });
      }
    }
  }

  // 1b. Periodically spawn Abyssal Void/Demon forces from live Rift portals during Endgame Crisis
  if (world.crisis?.triggered && !world.crisis.resolved) {
    const livePortals = world.crisis.portals.filter((p) => p.hp > 0);
    const activeVoids = world.units.filter((u) => u.isVoid && u.hp > 0);
    const maxVoids = Math.max(4, livePortals.length * 2 + 1);
    for (const portal of livePortals) {
      if (activeVoids.length >= maxVoids) break;
      if (world.turn - portal.lastSpawnTurn < 2) continue;

      const openHex = findOpenAdjacentHexForRift(world, portal.col, portal.row, livePortals);
      const portalOccupied = world.units.some(
        (u) => u.hp > 0 && u.col === portal.col && u.row === portal.row
      );
      const spawnPos = openHex ?? (!portalOccupied ? { col: portal.col, row: portal.row } : null);
      if (!spawnPos) continue;

      const tier: 'fiend' | 'dreadlord' = portal.totalSpawned % 3 === 0 ? 'dreadlord' : 'fiend';
      const demon = createVoidDemonUnit(spawnPos.col, spawnPos.row, tier, world.turn);
      demon.movesLeft = 0;
      demon.hasAttacked = true;
      world.units.push(demon);
      activeVoids.push(demon);
      portal.lastSpawnTurn = world.turn;
      portal.totalSpawned += 1;
      events.push({
        type: 'spawn',
        unit: demon,
        toCol: spawnPos.col,
        toRow: spawnPos.row,
      });
    }
  }

  // 2. Roam & ambush Traders, Settlers, Builders, or exposed faction armies
  const banditsToAct = world.units.filter((u) => u.isRogue && u.hp > 0);
  for (const bandit of banditsToAct) {
    if (bandit.hp <= 0) continue;
    bandit.movesLeft = bandit.rooted ? 0 : bandit.move;
    bandit.hasAttacked = false;
    bandit.rooted = false;

    let targets = getAttackableTargets(
      bandit,
      world.units,
      world.cities,
      world.diplomacy,
      world.crisis?.portals
    );
    if (targets.enemyUnitKeys.size === 0 && bandit.movesLeft > 0) {
      const reachable = getReachableHexes(
        bandit,
        bandit.era ?? 1,
        world.grid,
        world.units,
        world.cities,
        undefined,
        world.diplomacy,
        world.crisis?.portals
      );
      if (reachable.size > 0) {
        const civilians = world.units.filter(
          (u) => !u.isRogue && u.hp > 0 && isCivilianUnit(u)
        );
        const soldiers = world.units.filter(
          (u) => !u.isRogue && u.hp > 0 && !isCivilianUnit(u)
        );
        let bestMove: { col: number; row: number; score: number } | null = null;
        reachable.forEach((_cost, key) => {
          const [cStr, rStr] = key.split(',');
          const col = Number(cStr);
          const row = Number(rStr);
          let score = Math.random() * 4;

          const directTrader = civilians.find(
            (civ) => isTraderUnit(civ) && civ.col === col && civ.row === row
          );
          if (directTrader) {
            score += bandit.isVoid ? 380 : 320;
          }

          for (const civ of civilians) {
            const d = hexDistance({ col, row }, civ);
            if (d === 1) score += isTraderUnit(civ) ? (bandit.isVoid ? 245 : 210) : 180;
            else if (d <= 7) score += (bandit.isVoid && isTraderUnit(civ) ? 65 : 45) - d * 6;
          }
          for (const sol of soldiers) {
            const d = hexDistance({ col, row }, sol);
            if (d <= bandit.range && d >= 1) {
              score += (bandit.isVoid ? 120 : 85) + (1 - sol.hp / sol.maxHp) * 45;
            } else if (d <= (bandit.isVoid ? 6 : 4)) {
              score += (bandit.isVoid ? 36 : 20) - d * 4;
            }
          }
          if (!bestMove || score > bestMove.score) {
            bestMove = { col, row, score };
          }
        });
        if (bestMove) {
          const chosen = bestMove as { col: number; row: number; score: number };
          const fromCol = bandit.col;
          const fromRow = bandit.row;
          const plundered = plunderTraderOnHex(world, bandit, chosen.col, chosen.row);
          if (plundered) {
            events.push({
              type: 'plunder',
              unit: bandit,
              fromCol,
              fromRow,
              toCol: chosen.col,
              toRow: chosen.row,
              goldAwarded: plundered.goldAwarded,
              traderName: plundered.traderName,
            });
          } else {
            bandit.col = chosen.col;
            bandit.row = chosen.row;
            bandit.movesLeft = 0;
            events.push({
              type: 'move',
              unit: bandit,
              fromCol,
              fromRow,
              toCol: chosen.col,
              toRow: chosen.row,
            });
          }
        }
      }
    }

    targets = bandit.hasAttacked
      ? { enemyUnitKeys: new Set(), enemyCityKeys: new Set(), enemyRiftKeys: new Set() }
      : getAttackableTargets(
          bandit,
          world.units,
          world.cities,
          world.diplomacy,
          world.crisis?.portals
        );
    if (targets.enemyUnitKeys.size > 0) {
      let bestKey: string | null = null;
      let bestScore = -Infinity;
      targets.enemyUnitKeys.forEach((key) => {
        const [cStr, rStr] = key.split(',');
        const col = Number(cStr);
        const row = Number(rStr);
        const target = world.units.find((u) => u.hp > 0 && u.col === col && u.row === row);
        if (!target) return;
        const traderBonus = isTraderUnit(target) ? 185 : 0;
        const civBonus = target.isCivilian || target.slot === 'settler' || target.slot === 'builder' ? 140 : 0;
        const score = 100 + traderBonus + civBonus - target.hp;
        if (score > bestScore) {
          bestScore = score;
          bestKey = key;
        }
      });
      if (bestKey) {
        const [cStr, rStr] = (bestKey as string).split(',');
        const tCol = Number(cStr);
        const tRow = Number(rStr);
        const preCol = bandit.col;
        const preRow = bandit.row;
        const outcome = resolveUnitAttack(world, bandit, tCol, tRow);
        events.push({
          type: 'attack',
          unit: bandit,
          fromCol: preCol,
          fromRow: preRow,
          toCol: tCol,
          toRow: tRow,
          outcome,
        });
      }
    }
  }

  return events;
}

export function getOwnedCityKeySet(world: WorldState, factionId: FactionId): Set<string> {
  const s = new Set<string>();
  for (const c of world.cities) {
    if (c.owner === factionId) s.add(hexKey(c.col, c.row));
  }
  return s;
}
