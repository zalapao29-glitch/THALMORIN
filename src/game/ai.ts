import { computeDoctrineBonuses, DOCTRINES, getDoctrineAlignment } from '../data/doctrines';
import { getResolvedTechNode, getTechRushGoldCost, TECH_NODE_MAP } from '../data/techTreeData';
import { WORLD_WONDERS } from '../data/wonders';
import {
  ASCENSION_GOLD_COST,
  BRIDGE_BUILD_GOLD_COST,
  buildBridgeOnHex,
  buildRoadWithBuilder,
  buildTileImprovement,
  calculateCombatPreview,
  canBuilderBuildRoad,
  canCityBuildWonder,
  canSettlerFoundCity,
  CARAVAN_TRADE_RANGE,
  checkAndTriggerAncientRuin,
  clearRogueCampIfPresent,
  CombatOutcome,
  constructCityBuilding,
  createRogueBanditUnit,
  createUnitFromBlueprint,
  createVoidDemonUnit,
  declareWarBetween,
  ECONOMIC_VICTORY_GOLD,
  ECONOMIC_VICTORY_INCOME,
  endFactionTurn,
  establishTradeRoute,
  findOpenAdjacentHexForRift,
  foundCityWithSettler,
  getAvailableTechIds,
  getBridgeableWaterHexes,
  getBuilderTileImprovementOption,
  getCityBuildingOrCivilianCost,
  getCityDefenseUpgradeCost,
  getCityGoldUpgradeCost,
  getCityRecruitOptions,
  getFactionIncome,
  getFactionMilitaryStrength,
  getOriginCityForTrader,
  getRelation,
  getSpawnBroodlingHexes,
  getUnlockedBuildings,
  getValidTradeDestinations,
  plunderTraderOnHex,
  recomputeFactionVisibility,
  resolveUnitAttack,
  rushTechWithGold,
  selectFactionDoctrine,
  setActiveTech,
  spawnBroodlingOnHex,
  startAscensionMonument,
  startFactionTurn,
  startWonderConstruction,
  syncAllDiscoveries,
  TRADE_SHIP_RANGE,
  transferCityTerritoryOwnership,
  WorldState,
} from './engine';
import { CIVILIAN_BLUEPRINTS, computeTechBonuses } from './factions';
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
import { DoctrineId, FactionId, GlobalAnnouncement, TileImprovementType, UnitInstance } from './types';

export interface AiEvent {
  type:
    | 'era'
    | 'doctrine'
    | 'research'
    | 'building'
    | 'ascension'
    | 'wonder_started'
    | 'wonder_completed'
    | 'wonder_refund'
    | 'recruit'
    | 'spawn'
    | 'move'
    | 'attack'
    | 'capture'
    | 'improve'
    | 'found_city'
    | 'growth'
    | 'war_declared'
    | 'peace_signed'
    | 'trade_route'
    | 'plunder';
  factionId: FactionId;
  targetFactionId?: FactionId;
  techName?: string;
  doctrineName?: string;
  buildingName?: string;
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
    ((aiId === 'terran' || aiId === 'ironforge') && income.gold >= 85 && ownedCities.length >= 2)
  ) {
    return 'economic';
  }
  // If high era / science output, pursue Science Victory
  if (fState.era >= 4 && income.science >= 55 && aiStr >= maxRivalStr * 0.85) {
    return 'science';
  }
  // If militarily ahead or holding 2+ capitals, press Domination
  const heldCapitals = world.cities.filter((c) => c.isCapital && c.owner === aiId).length;
  if (heldCapitals >= 2 || aiStr > maxRivalStr * 1.15) {
    return 'domination';
  }
  return aiId === 'sylvan' || aiId === 'necropolis' ? 'science' : 'domination';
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

function chooseBestNextTech(
  world: WorldState,
  aiId: FactionId,
  goal: AiVictoryGoal = 'domination'
): string | null {
  const fState = world.factions[aiId];
  const available = getAvailableTechIds(fState);
  if (available.length === 0) return null;

  const ownedCitiesCount = world.cities.filter((c) => c.owner === aiId).length;
  const scored = available.map((id) => {
    const node = TECH_NODE_MAP[id];
    let score = 0;
    // Prefer lower/current-era techs first, then push into next era
    score += (6 - node.era) * 20;
    if (node.era > fState.era) {
      score += 26; // Eager to unlock next Era tier when ready
    }
    if (node.row === 5 && node.era <= fState.era + 1) {
      score += goal === 'economic' ? 36 : goal === 'science' ? 26 : 18;
    }
    if (node.row === 7) {
      score += goal === 'science' ? 42 : node.era === 2 || node.era === 3 ? 28 : 16;
    }
    if (id === 't_e5_heritage' && goal === 'science') {
      score += 55;
    }
    if (node.row === 1 || node.row === 3) score += goal === 'domination' ? 22 : 14;
    if (node.row === 2 || node.row === 4) score += ownedCitiesCount >= 2 ? 15 : 9;
    if (node.row === 6 && node.era <= 3) score += 11;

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

  // 2. City Management: Construct 1 unlocked Building per city, Recruit military & civilians, Upgrade Market/Walls
  currentUnits = world.units.filter((u) => !u.isRogue && u.factionId === aiId && u.hp > 0);
  const unlockedBuildings = getUnlockedBuildings(fState);

  for (const city of ownedCities) {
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
        ? getCityBuildingOrCivilianCost(targetB.cost, city, world.tradeRoutes, fState)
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
        }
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
      fState
    );
    const settlerCost = getCityBuildingOrCivilianCost(
      CIVILIAN_BLUEPRINTS.settler.cost,
      city,
      world.tradeRoutes,
      fState
    );
    const caravanCost = getCityBuildingOrCivilianCost(
      CIVILIAN_BLUEPRINTS.caravan.cost,
      city,
      world.tradeRoutes,
      fState
    );
    const tradeShipCost = getCityBuildingOrCivilianCost(
      CIVILIAN_BLUEPRINTS.trade_ship.cost,
      city,
      world.tradeRoutes,
      fState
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

    const maxAiTraderCap = Math.min(5, Math.max(2, ownedCities.length + 1));
    const traderGoldCushion =
      fState.doctrine === 'golden_mercantile' || victoryGoal === 'economic' ? 15 : 28;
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
        city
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
      combatUnitsCount >= 2 &&
      activeSettlers === 0 &&
      ownedCities.length < 4 &&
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
        city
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
        city
      );
      newTrader.movesLeft = 0;
      newTrader.hasAttacked = true;
      world.units.push(newTrader);
      currentUnits.push(newTrader);

      // Immediately commission the highest-yield valid trade route
      const destOptions = getValidTradeDestinations(world, city, newTrader);
      if (destOptions.length > 0) {
        const sortedDests = [...destOptions].sort((a, b) => {
          const scoreA = a.goldPerTurn * 1.4 + a.sciencePerTurn * 1.3 + a.foodPerTurn + a.productionPerTurn;
          const scoreB = b.goldPerTurn * 1.4 + b.sciencePerTurn * 1.3 + b.foodPerTurn + b.productionPerTurn;
          return scoreB - scoreA;
        });
        const bestDest = sortedDests[0];
        const route = establishTradeRoute(world, newTrader, city, bestDest.city.id);
        if (route) {
          events.push({
            type: 'trade_route',
            factionId: aiId,
            unit: newTrader,
            cityName: city.name,
            destCityName: bestDest.city.name,
            toCol: city.col,
            toRow: city.row,
          });
        }
      } else {
        events.push({
          type: 'recruit',
          factionId: aiId,
          unit: newTrader,
          toCol: city.col,
          toRow: city.row,
        });
      }
      recruitedThisCity = true;
    }

    const skipNonEssentialSpend =
      (savingForAscension || savingForEconomic) && combatUnitsCount >= 3;

    if (!recruitedThisCity && !skipNonEssentialSpend) {
      const recruitOptions = getCityRecruitOptions(
        fState,
        city,
        world.grid,
        world.tradeRoutes
      ).filter((opt) => opt.unlocked && !opt.blueprint.isCivilian);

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
      } else if (!occupied && chosenOpt && fState.gold >= chosenOpt.blueprint.cost && combatUnitsCount < 12) {
        fState.gold -= chosenOpt.blueprint.cost;
        const newUnit = createUnitFromBlueprint(
          aiId,
          chosenOpt.blueprint.slot,
          city.col,
          city.row,
          chosenOpt.sourceEra,
          false,
          fState.researchedTechIds,
          city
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

  // 2a. World Wonder Construction: Actively compete for unclaimed Era-appropriate Wonders
  const aiBuildingWonder = ownedCities.some((c) => Boolean(c.activeWonder));
  const aiCombatCountForWonder = world.units.filter(
    (u) => !u.isRogue && u.factionId === aiId && u.hp > 0 && !isCivilianUnit(u)
  ).length;
  if (
    !aiBuildingWonder &&
    !savingForAscension &&
    !savingForEconomic &&
    aiCombatCountForWonder >= 2 &&
    ownedCities.length > 0
  ) {
    const candidateCities = [
      ...(capitalOrFirstCity ? [capitalOrFirstCity] : []),
      ...ownedCities.filter((c) => c.id !== capitalOrFirstCity?.id),
    ].filter((c) => !c.activeWonder && c.id !== fState.ascensionCityId);

    const wonderBuffer =
      world.difficulty === 'emperor' || world.difficulty === 'warlord' ? 20 : 40;
    const wonderChance =
      world.difficulty === 'emperor' ? 0.96 : world.difficulty === 'warlord' ? 0.92 : 0.85;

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
          break;
        }
      }
    }
  }

  // 2b. Diplomacy Evaluation: Declare War on close or weaker discovered rivals; settle losing AI-vs-AI wars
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
    const docAlign = getDoctrineAlignment(fState.doctrine, world.factions[rivalId]?.doctrine);

    if (rel.status === 'peace') {
      if ((docAlign === 'same' || crisisActive) && !rel.openBorders && Math.random() < 0.65) {
        rel.openBorders = true;
      }

      const peaceCooldownOk =
        rel.peaceSignedTurn === null || world.turn - rel.peaceSignedTurn >= 4;
      if (!peaceCooldownOk || aiCombatCount < 3) continue;

      const rivalStr = getFactionMilitaryStrength(world, rivalId);
      const rivalCities = world.cities.filter((c) => c.owner === rivalId);
      const borderThreshold = docAlign === 'opposed' ? 6 : 5;
      const expandedTooClose =
        !crisisActive &&
        docAlign !== 'same' &&
        ownedCities.some((oc) =>
          rivalCities.some((rc) => hexDistance(oc, rc) <= borderThreshold)
        );
      const alreadyAtWar = activeRivals.some((other) => areFactionsAtWar(world.diplomacy, aiId, other));

      const rivalLooksWeak = crisisActive
        ? docAlign === 'opposed' && aiStr > rivalStr * 1.75 && !alreadyAtWar
        : docAlign === 'same'
        ? aiStr > rivalStr * 1.9 && world.turn >= 22 && !alreadyAtWar
        : docAlign === 'opposed'
        ? aiStr > rivalStr * 1.0 && !alreadyAtWar
        : aiStr > rivalStr * 1.25 && !alreadyAtWar;

      const lateGamePush =
        !crisisActive &&
        (docAlign === 'same'
          ? world.turn >= 28 && !alreadyAtWar
          : docAlign === 'opposed'
          ? world.turn >= 10 && !alreadyAtWar
          : world.turn >= 14 && !alreadyAtWar);

      if (expandedTooClose || rivalLooksWeak || lateGamePush) {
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
      const shouldSettle = crisisActive
        ? turnsAtWar >= 2 && (docAlign !== 'opposed' || aiStr < rivalStr * 1.15)
        : docAlign === 'same'
        ? turnsAtWar >= 3 && (ownedCities.length <= 1 || aiStr < rivalStr * 0.78)
        : docAlign === 'opposed'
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
        }
      }
      continue;
    }

    // 3b. Builder AI: Construct Farm/Mine/Mana Shrine on current tile or march to unimproved territory tile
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
          let bestMove: { col: number; row: number; score: number } | null = null;
          reachable.forEach((_cost, key) => {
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
              bestMove = { col, row, score };
            }
          });
          if (bestMove) {
            const chosen = bestMove as { col: number; row: number; score: number };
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
            let score =
              (isFriendlyCity ? 240 : 0) +
              (t?.owner === aiId ? 115 : 0) +
              Math.min(6, minEnemyDist) * 18 -
              minHomeDist * 16;
            if (minEnemyDist <= 1) score -= 120;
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
              score -= 115;
            }
          }

          // Formation positioning: Melee in front, Ranged/Siege behind
          if (unit.range === 1 && nearestEnemy && friendlyBackline.length > 0) {
            const myDistToEnemy = hexDistance({ col, row }, nearestEnemy);
            const screensBackline = friendlyBackline.some(
              (fb) =>
                hexDistance({ col, row }, fb) <= 2 &&
                myDistToEnemy < hexDistance(fb, nearestEnemy!)
            );
            if (screensBackline) score += 42;
          } else if (unit.range > 1 && nearestEnemy && friendlyFrontline.length > 0) {
            const myDistToEnemy = hexDistance({ col, row }, nearestEnemy);
            const hasFrontScreen = friendlyFrontline.some(
              (ff) =>
                hexDistance({ col, row }, ff) <= 2 &&
                hexDistance(ff, nearestEnemy!) <= myDistToEnemy
            );
            if (hasFrontScreen) score += 50;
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
