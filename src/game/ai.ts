import { getEffectiveBlueprint } from './factions';
import {
  advanceFactionEra,
  canAdvanceEra,
  CombatOutcome,
  createUnitFromBlueprint,
  getCityGoldUpgradeCost,
  getCityScienceUpgradeCost,
  resolveUnitAttack,
  startFactionTurn,
  WorldState,
} from './engine';
import {
  getAttackableTargets,
  getReachableHexes,
  hexDistance,
  hexKey,
} from './hexMath';
import { FactionId, UnitInstance } from './types';

export interface AiEvent {
  type: 'era' | 'recruit' | 'move' | 'attack' | 'capture';
  factionId: FactionId;
  unit?: UnitInstance;
  fromCol?: number;
  fromRow?: number;
  toCol: number;
  toRow: number;
  afterCol?: number;
  afterRow?: number;
  outcome?: CombatOutcome;
}

/**
 * Computes and applies a single AI faction's turn on `world`, returning an ordered list
 * of visual events so the UI can animate them smoothly one-by-one.
 */
export function executeAiFactionTurn(world: WorldState, aiId: FactionId): AiEvent[] {
  const events: AiEvent[] = [];
  const fState = world.factions[aiId];
  if (!fState || fState.isEliminated) return events;

  startFactionTurn(world, aiId);

  // 1. Advance Era if affordable
  if (canAdvanceEra(fState)) {
    advanceFactionEra(world, aiId);
    const cap = world.cities.find((c) => c.owner === aiId);
    if (cap) {
      events.push({
        type: 'era',
        factionId: aiId,
        toCol: cap.col,
        toRow: cap.row,
      });
    }
  }

  // 2. Recruit or Upgrade in owned cities
  const ownedCities = world.cities.filter((c) => c.owner === aiId);
  const currentUnits = world.units.filter((u) => u.factionId === aiId && u.hp > 0);

  for (const city of ownedCities) {
    const occupied = world.units.some(
      (u) => u.hp > 0 && u.col === city.col && u.row === city.row
    );

    // Choose slot balancing melee & ranged
    const primaryCount = currentUnits.filter((u) => u.slot === 'primary').length;
    const secondaryCount = currentUnits.filter((u) => u.slot === 'secondary').length;
    const slotIdx: 0 | 1 = primaryCount <= secondaryCount ? 0 : 1;
    const bp = getEffectiveBlueprint(aiId, fState.era, slotIdx);

    if (!occupied && fState.gold >= bp.cost && currentUnits.length < 10) {
      fState.gold -= bp.cost;
      const newUnit = createUnitFromBlueprint(
        aiId,
        slotIdx === 0 ? 'primary' : 'secondary',
        city.col,
        city.row,
        fState.era
      );
      // Newly recruited units wait 1 turn before moving (consistent with player)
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
    } else if (fState.gold >= getCityScienceUpgradeCost(city) + 45 && city.scienceLevel < 3) {
      fState.gold -= getCityScienceUpgradeCost(city);
      city.scienceLevel += 1;
    } else if (fState.gold >= getCityGoldUpgradeCost(city) + 45 && city.goldLevel < 3) {
      fState.gold -= getCityGoldUpgradeCost(city);
      city.goldLevel += 1;
    }
  }

  // 3. Move & Attack for each ready AI unit
  const aiUnits = world.units.filter(
    (u) => u.factionId === aiId && u.hp > 0 && (u.movesLeft > 0 || !u.hasAttacked)
  );

  for (const unit of aiUnits) {
    if (unit.hp <= 0) continue;

    // First check if an immediate attack target is in range
    let targets = getAttackableTargets(unit, world.units, world.cities);

    if (targets.enemyUnitKeys.size === 0 && targets.enemyCityKeys.size === 0 && unit.movesLeft > 0) {
      // Find reachable hexes
      const reachable = getReachableHexes(unit, fState.era, world.grid, world.units, world.cities);
      if (reachable.size > 0) {
        // Pick best destination
        let bestMove: { col: number; row: number; score: number } | null = null;

        const enemyUnits = world.units.filter((u) => u.hp > 0 && u.factionId !== aiId);
        const nonOwnedCities = world.cities.filter((c) => c.owner !== aiId);

        reachable.forEach((_cost, key) => {
          const [cStr, rStr] = key.split(',');
          const col = Number(cStr);
          const row = Number(rStr);
          let score = 0;

          // Huge bonus for walking onto an unguarded neutral city
          const neutralCity = nonOwnedCities.find(
            (c) =>
              c.owner === null &&
              c.col === col &&
              c.row === row &&
              !enemyUnits.some((eu) => eu.col === col && eu.row === row)
          );
          if (neutralCity) {
            score += 400;
          }

          // Bonus for getting within attack range of weakest enemy unit or city
          let minEnemyDist = Infinity;
          for (const eu of enemyUnits) {
            const d = hexDistance({ col, row }, { col: eu.col, row: eu.row });
            if (d < minEnemyDist) minEnemyDist = d;
            if (d <= unit.range && d >= 1) {
              // Ranged prefers max range; melee prefers adjacent
              score += 120 + (1 - eu.hp / eu.maxHp) * 60 + (unit.range > 1 && d === unit.range ? 25 : 0);
            }
          }

          for (const c of nonOwnedCities) {
            const d = hexDistance({ col, row }, { col: c.col, row: c.row });
            if (d <= unit.range && d >= 1) {
              score += 105;
            }
            score -= d * 9;
          }

          if (Number.isFinite(minEnemyDist)) {
            score -= minEnemyDist * 7;
          }

          // Slight terrain defense preference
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

          events.push({
            type: 'move',
            factionId: aiId,
            unit,
            fromCol,
            fromRow,
            toCol: chosen.col,
            toRow: chosen.row,
          });

          // Check neutral city capture on march-in
          const landedCity = world.cities.find(
            (c) => c.owner === null && c.col === chosen.col && c.row === chosen.row
          );
          if (landedCity) {
            landedCity.owner = aiId;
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

    // Re-evaluate attack targets after movement
    targets = getAttackableTargets(unit, world.units, world.cities);
    let chosenTargetKey: string | null = null;
    let bestTargetScore = -Infinity;

    targets.enemyUnitKeys.forEach((key) => {
      const [cStr, rStr] = key.split(',');
      const col = Number(cStr);
      const row = Number(rStr);
      const target = world.units.find((u) => u.hp > 0 && u.col === col && u.row === row);
      if (!target) return;
      const score = 150 - target.hp + (target.factionId === world.playerFaction ? 15 : 0);
      if (score > bestTargetScore) {
        bestTargetScore = score;
        chosenTargetKey = key;
      }
    });

    if (!chosenTargetKey) {
      targets.enemyCityKeys.forEach((key) => {
        const [cStr, rStr] = key.split(',');
        const col = Number(cStr);
        const row = Number(rStr);
        const city = world.cities.find((c) => c.col === col && c.row === row);
        if (!city) return;
        const score = 130 - city.hp;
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

  return events;
}

export function getOwnedCityKeySet(world: WorldState, factionId: FactionId): Set<string> {
  const s = new Set<string>();
  for (const c of world.cities) {
    if (c.owner === factionId) s.add(hexKey(c.col, c.row));
  }
  return s;
}
