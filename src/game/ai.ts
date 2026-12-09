import { getResolvedTechNode, getTechRushGoldCost, TECH_NODE_MAP } from '../data/techTreeData';
import {
  BRIDGE_BUILD_GOLD_COST,
  buildBridgeOnHex,
  buildTileImprovement,
  canSettlerFoundCity,
  CombatOutcome,
  constructCityBuilding,
  createUnitFromBlueprint,
  declareWarBetween,
  endFactionTurn,
  foundCityWithSettler,
  getAvailableTechIds,
  getBridgeableWaterHexes,
  getBuilderTileImprovementOption,
  getCityDefenseUpgradeCost,
  getCityGoldUpgradeCost,
  getCityRecruitOptions,
  getFactionMilitaryStrength,
  getRelation,
  getSpawnBroodlingHexes,
  getUnlockedBuildings,
  isTileInOrAdjacentToFriendlyTerritory,
  recomputeFactionVisibility,
  resolveUnitAttack,
  rushTechWithGold,
  setActiveTech,
  spawnBroodlingOnHex,
  startFactionTurn,
  syncAllDiscoveries,
  transferCityTerritoryOwnership,
  WorldState,
} from './engine';
import { CIVILIAN_BLUEPRINTS } from './factions';
import {
  areFactionsAtWar,
  getAttackableTargets,
  getReachableHexes,
  hexDistance,
  hexKey,
} from './hexMath';
import { FactionId, TileImprovementType, UnitInstance } from './types';

export interface AiEvent {
  type:
    | 'era'
    | 'research'
    | 'building'
    | 'recruit'
    | 'spawn'
    | 'move'
    | 'attack'
    | 'capture'
    | 'improve'
    | 'found_city'
    | 'growth'
    | 'war_declared'
    | 'peace_signed';
  factionId: FactionId;
  targetFactionId?: FactionId;
  techName?: string;
  buildingName?: string;
  cityName?: string;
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

function chooseBestNextTech(world: WorldState, aiId: FactionId): string | null {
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
    if (node.row === 5 && node.era <= fState.era + 1) score += 18; // Science & Gold buildings
    if (node.row === 7) score += node.era === 2 || node.era === 3 ? 28 : 14; // Unique building & unit
    if (node.row === 1 || node.row === 3) score += 16; // Core Infantry / Ranged
    if (node.row === 2 || node.row === 4) score += ownedCitiesCount >= 2 ? 15 : 9;
    if (node.row === 6 && node.era <= 3) score += 11; // Bridges / Embarkation / Mountains
    score += Math.random() * 10;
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
      if (!isTileInOrAdjacentToFriendlyTerritory(world, aiId, c, r)) continue;
      const occupiedByOther = world.units.some((u) => u.hp > 0 && u.col === c && u.row === r);
      if (occupiedByOther) continue;

      let score = 10;
      if (tile.terrain === 'mountain') score = 18;
      else if (tile.terrain === 'plains' || tile.terrain === 'marsh') score = 16;
      else if (tile.terrain === 'forest') score = 15;
      if (tile.owner === aiId) score += 4;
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

  // 1. Tech Tree Strategy: Pick an active research target & occasionally Rush with surplus Gold
  if (!fState.activeTechId) {
    const nextTechId = chooseBestNextTech(world, aiId);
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
        }
        const followUp = chooseBestNextTech(world, aiId);
        if (followUp) {
          setActiveTech(world, aiId, followUp);
        }
      }
    }
  }

  let currentUnits = world.units.filter((u) => u.factionId === aiId && u.hp > 0);
  if (fState.activeTechId && currentUnits.length >= 2) {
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
          }
          const nextPick = chooseBestNextTech(world, aiId);
          if (nextPick) setActiveTech(world, aiId, nextPick);
        }
      }
    }
  }

  // 2. City Management: Construct 1 unlocked Building per city, Recruit military & civilians, Upgrade Market/Walls
  currentUnits = world.units.filter((u) => u.factionId === aiId && u.hp > 0);
  const unlockedBuildings = getUnlockedBuildings(fState);

  for (const city of ownedCities) {
    if (city.building === null && unlockedBuildings.length > 0 && currentUnits.length >= 2) {
      const sortedBuildings = [...unlockedBuildings].sort((a, b) => {
        const aUnique = a.uniqueFaction === aiId ? 1 : 0;
        const bUnique = b.uniqueFaction === aiId ? 1 : 0;
        if (aUnique !== bUnique) return bUnique - aUnique;
        return b.sciencePerTurn + b.goldPerTurn - (a.sciencePerTurn + a.goldPerTurn);
      });
      const targetB = sortedBuildings[0];
      if (targetB && fState.gold >= targetB.cost + 45) {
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

    const combatUnitsCount = currentUnits.filter(
      (u) => !u.isCivilian && u.slot !== 'builder' && u.slot !== 'settler'
    ).length;
    const activeBuilders = currentUnits.filter((u) => u.slot === 'builder').length;
    const activeSettlers = currentUnits.filter((u) => u.slot === 'settler').length;

    let recruitedThisCity = false;

    // Prioritize a Builder if cities need tile improvements and military is established
    if (
      !occupied &&
      combatUnitsCount >= 2 &&
      activeBuilders < Math.min(2, ownedCities.length) &&
      fState.gold >= CIVILIAN_BLUEPRINTS.builder.cost + 35 &&
      findImprovableTargets(world, aiId).length > 0
    ) {
      fState.gold -= CIVILIAN_BLUEPRINTS.builder.cost;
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
      fState.gold >= CIVILIAN_BLUEPRINTS.settler.cost + 45 &&
      findValidSettleSites(world, aiId).length > 0
    ) {
      fState.gold -= CIVILIAN_BLUEPRINTS.settler.cost;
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
    }

    if (!recruitedThisCity) {
      const recruitOptions = getCityRecruitOptions(fState, city).filter(
        (opt) => opt.unlocked && !opt.blueprint.isCivilian
      );

      const sortedOptions = [...recruitOptions].sort((a, b) => {
        if (a.blueprint.slot === 'unique' && !currentUnits.some((u) => u.slot === 'unique')) return -1;
        if (b.blueprint.slot === 'unique' && !currentUnits.some((u) => u.slot === 'unique')) return 1;
        if (a.sourceEra !== b.sourceEra) return b.sourceEra - a.sourceEra;
        const countA = currentUnits.filter((u) => u.slot === a.blueprint.slot).length;
        const countB = currentUnits.filter((u) => u.slot === b.blueprint.slot).length;
        return countA - countB || a.blueprint.cost - b.blueprint.cost;
      });

      const chosenOpt =
        sortedOptions.find((cand) => fState.gold >= cand.blueprint.cost) ?? sortedOptions[0];

      if (!occupied && chosenOpt && fState.gold >= chosenOpt.blueprint.cost && combatUnitsCount < 11) {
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

  // 2b. Diplomacy Evaluation: Declare War on close or weaker discovered rivals; settle losing AI-vs-AI wars
  const activeRivals = [world.playerFaction, ...world.aiFactions].filter(
    (fid) => fid !== aiId && !world.factions[fid]?.isEliminated
  );
  const aiCombatCount = world.units.filter(
    (u) => u.factionId === aiId && u.hp > 0 && !u.isCivilian
  ).length;
  const aiStr = getFactionMilitaryStrength(world, aiId);

  for (const rivalId of activeRivals) {
    const rel = getRelation(world, aiId, rivalId);
    if (!rel.discovered) continue;

    if (rel.status === 'peace') {
      const peaceCooldownOk =
        rel.peaceSignedTurn === null || world.turn - rel.peaceSignedTurn >= 4;
      if (!peaceCooldownOk || aiCombatCount < 3) continue;

      const rivalStr = getFactionMilitaryStrength(world, rivalId);
      const rivalCities = world.cities.filter((c) => c.owner === rivalId);
      const expandedTooClose = ownedCities.some((oc) =>
        rivalCities.some((rc) => hexDistance(oc, rc) <= 5)
      );
      const alreadyAtWar = activeRivals.some((other) => areFactionsAtWar(world.diplomacy, aiId, other));
      const rivalLooksWeak = aiStr > rivalStr * 1.25 && !alreadyAtWar;
      const lateGamePush = world.turn >= 14 && !alreadyAtWar;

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
      if (ownedCities.length <= 1 && aiStr < rivalStr * 0.55 && turnsAtWar >= 4 && capitalOrFirstCity) {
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
  const aiUnits = world.units.filter(
    (u) => u.factionId === aiId && u.hp > 0 && (u.movesLeft > 0 || !u.hasAttacked || (u.abilityCooldown ?? 0) === 0)
  );

  for (const unit of aiUnits) {
    if (unit.hp <= 0) continue;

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
          world.diplomacy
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
          world.diplomacy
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
      const enemies = world.units.filter((u) => u.hp > 0 && u.factionId !== aiId);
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

    let targets = getAttackableTargets(unit, world.units, world.cities, world.diplomacy);

    // If blocked by a river and Bridge Engineering is unlocked, consider building a bridge toward neutral/war targets
    if (
      targets.enemyUnitKeys.size === 0 &&
      targets.enemyCityKeys.size === 0 &&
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
          if (bestBridge && Math.random() < 0.45) {
            const chosenBridge = bestBridge as { col: number; row: number; d: number };
            if (buildBridgeOnHex(world, unit, chosenBridge.col, chosenBridge.row)) {
              continue;
            }
          }
        }
      }
    }

    if (targets.enemyUnitKeys.size === 0 && targets.enemyCityKeys.size === 0 && unit.movesLeft > 0) {
      const reachable = getReachableHexes(
        unit,
        fState.era,
        world.grid,
        world.units,
        world.cities,
        fState.researchedTechIds,
        world.diplomacy
      );
      if (reachable.size > 0) {
        let bestMove: { col: number; row: number; score: number } | null = null;
        const aiVis = recomputeFactionVisibility(world, aiId);

        const visibleWarEnemies = world.units.filter(
          (u) =>
            u.hp > 0 &&
            areFactionsAtWar(world.diplomacy, aiId, u.factionId) &&
            aiVis[u.row]?.[u.col] === 'visible'
        );
        const visibleOrKnownGoalCities = world.cities.filter(
          (c) =>
            (c.owner === null || (c.owner !== aiId && areFactionsAtWar(world.diplomacy, aiId, c.owner))) &&
            aiVis[c.row]?.[c.col] !== 'unexplored'
        );

        // Find unexplored frontier tiles to scout if no immediate war targets are visible
        let nearestUnexplored: { col: number; row: number } | null = null;
        if (visibleWarEnemies.length === 0 && visibleOrKnownGoalCities.length === 0) {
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
            score += 400;
          }

          let minEnemyDist = Infinity;
          for (const eu of visibleWarEnemies) {
            const d = hexDistance({ col, row }, { col: eu.col, row: eu.row });
            if (d < minEnemyDist) minEnemyDist = d;
            if (d <= unit.range && d >= 1) {
              score +=
                120 + (1 - eu.hp / eu.maxHp) * 60 + (unit.range > 1 && d === unit.range ? 25 : 0);
            }
          }

          for (const c of visibleOrKnownGoalCities) {
            const d = hexDistance({ col, row }, { col: c.col, row: c.row });
            if (d <= unit.range && d >= 1) {
              score += 105;
            }
            score -= d * 9;
          }

          if (Number.isFinite(minEnemyDist)) {
            score -= minEnemyDist * 7;
          } else if (nearestUnexplored) {
            score -= hexDistance({ col, row }, nearestUnexplored) * 8;
          }

          if (aiVis[row]?.[col] === 'unexplored') {
            score += 16;
          }

          const tile = world.grid[row][col];
          if (tile.terrain === 'forest') score += 4;
          if (tile.terrain === 'city') score += 8;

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

    targets = getAttackableTargets(unit, world.units, world.cities, world.diplomacy);
    let chosenTargetKey: string | null = null;
    let bestTargetScore = -Infinity;

    targets.enemyUnitKeys.forEach((key) => {
      const [cStr, rStr] = key.split(',');
      const col = Number(cStr);
      const row = Number(rStr);
      const target = world.units.find((u) => u.hp > 0 && u.col === col && u.row === row);
      if (!target) return;
      const flankBonusScore =
        unit.slot === 'cavalry' &&
        world.units.some(
          (ally) =>
            ally.id !== unit.id &&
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
        150 -
        target.hp +
        flankBonusScore +
        siegeTargetBonus +
        (target.factionId === world.playerFaction ? 15 : 0);
      if (score > bestTargetScore) {
        bestTargetScore = score;
        chosenTargetKey = key;
      }
    });

    if (!chosenTargetKey || unit.slot === 'siege') {
      targets.enemyCityKeys.forEach((key) => {
        const [cStr, rStr] = key.split(',');
        const col = Number(cStr);
        const row = Number(rStr);
        const city = world.cities.find((c) => c.col === col && c.row === row);
        if (!city) return;
        const score = (unit.slot === 'siege' ? 210 : 130) - city.hp;
        if (score > bestTargetScore) {
          bestTargetScore = score;
          chosenTargetKey = key;
        }
      });
    }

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

export function getOwnedCityKeySet(world: WorldState, factionId: FactionId): Set<string> {
  const s = new Set<string>();
  for (const c of world.cities) {
    if (c.owner === factionId) s.add(hexKey(c.col, c.row));
  }
  return s;
}
