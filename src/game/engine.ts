import { ERA_ADVANCE_COST, FACTION_LIST, FACTIONS, getEffectiveBlueprint } from './factions';
import { getNeighbors, getTerrainDefenseBonus, hexDistance, hexKey } from './hexMath';
import { generateBattleMap } from './mapGen';
import {
  CityData,
  Era,
  FactionId,
  FactionState,
  HexTile,
  UnitBlueprint,
  UnitInstance,
  UnitSlot,
} from './types';

let uidCounter = 1;
export function nextId(prefix: string): string {
  uidCounter += 1;
  return `${prefix}_${uidCounter}`;
}

export interface WorldState {
  turn: number;
  seedCode: string;
  playerFaction: FactionId;
  aiFactions: [FactionId, FactionId];
  grid: HexTile[][];
  cities: CityData[];
  units: UnitInstance[];
  factions: Record<FactionId, FactionState>;
}

export function pickAiFactions(playerFaction: FactionId): [FactionId, FactionId] {
  const others = FACTION_LIST.filter((f) => f.id !== playerFaction).map((f) => f.id);
  // Shuffle deterministically or randomly
  for (let i = others.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [others[i], others[j]] = [others[j], others[i]];
  }
  return [others[0], others[1]];
}

export function createUnitFromBlueprint(
  factionId: FactionId,
  slot: UnitSlot,
  col: number,
  row: number,
  era: Era,
  isMinion = false
): UnitInstance {
  if (isMinion) {
    const maxHp = 55 + (era - 1) * 14;
    return {
      id: nextId('unit'),
      factionId,
      slot: 'primary',
      col,
      row,
      hp: maxHp,
      maxHp,
      attack: 20 + (era - 1) * 6,
      defense: 6 + (era - 1) * 3,
      range: 1,
      move: 2,
      movesLeft: 0,
      hasAttacked: true,
      kills: 0,
      veterancy: 0,
      isMinion: true,
    };
  }

  const bp = getEffectiveBlueprint(factionId, era, slot === 'primary' ? 0 : 1);
  return {
    id: nextId('unit'),
    factionId,
    slot,
    col,
    row,
    hp: bp.maxHp,
    maxHp: bp.maxHp,
    attack: bp.attack,
    defense: bp.defense,
    range: bp.range,
    move: bp.move,
    movesLeft: bp.move,
    hasAttacked: false,
    kills: 0,
    veterancy: 0,
    isMinion: false,
  };
}

export function createInitialWorld(
  playerFaction: FactionId,
  seed: string | number = '#9X4B2-7'
): WorldState {
  const aiFactions = pickAiFactions(playerFaction);
  const { seedCode, grid, cities } = generateBattleMap(playerFaction, aiFactions, seed);

  const factions = {} as Record<FactionId, FactionState>;
  for (const f of FACTION_LIST) {
    const active = f.id === playerFaction || aiFactions.includes(f.id);
    factions[f.id] = {
      id: f.id,
      isPlayer: f.id === playerFaction,
      isEliminated: !active,
      era: 1,
      gold: 130,
      science: 20,
      kills: 0,
      citiesCaptured: 0,
    };
  }

  const units: UnitInstance[] = [];
  // Spawn starting vanguard + ranged/support unit near each capital
  const activeIds: FactionId[] = [playerFaction, aiFactions[0], aiFactions[1]];
  for (const fid of activeIds) {
    const cap = cities.find((c) => c.owner === fid && c.isCapital);
    if (!cap) continue;
    const u1 = createUnitFromBlueprint(fid, 'primary', cap.col, cap.row, 1);
    units.push(u1);

    // Find an open passable neighbor for second starting unit
    const nbs = getNeighbors(cap.col, cap.row);
    for (const nb of nbs) {
      const t = grid[nb.row][nb.col];
      const occupied = units.some((u) => u.col === nb.col && u.row === nb.row);
      if (!occupied && t.terrain !== 'mountain' && (t.terrain !== 'water' || t.hasBridge)) {
        const u2 = createUnitFromBlueprint(fid, 'secondary', nb.col, nb.row, 1);
        units.push(u2);
        break;
      }
    }
  }

  return {
    turn: 1,
    seedCode,
    playerFaction,
    aiFactions,
    grid,
    cities,
    units,
    factions,
  };
}

export function getCityOutput(city: CityData, factionId: FactionId): { gold: number; science: number } {
  const baseGold = (city.isCapital ? 26 : 18) + (city.goldLevel - 1) * 12;
  const baseScience = (city.isCapital ? 14 : 9) + (city.scienceLevel - 1) * 7;
  const gold = factionId === 'terran' ? Math.round(baseGold * 1.15) : baseGold;
  return { gold, science: baseScience };
}

export function getFactionIncome(world: WorldState, factionId: FactionId): { gold: number; science: number } {
  let gold = 0;
  let science = 0;
  for (const c of world.cities) {
    if (c.owner === factionId) {
      const out = getCityOutput(c, factionId);
      gold += out.gold;
      science += out.science;
    }
  }
  return { gold, science };
}

export function canAdvanceEra(state: FactionState): boolean {
  const cost = ERA_ADVANCE_COST[state.era];
  if (!cost) return false;
  return state.science >= cost.science && state.gold >= cost.gold;
}

export function advanceFactionEra(world: WorldState, factionId: FactionId): boolean {
  const fState = world.factions[factionId];
  const cost = ERA_ADVANCE_COST[fState.era];
  if (!cost || fState.science < cost.science || fState.gold < cost.gold) {
    return false;
  }

  fState.science -= cost.science;
  fState.gold -= cost.gold;
  const nextEra = (fState.era + 1) as Era;
  fState.era = nextEra;

  // Evolve all existing units of this faction
  for (const u of world.units) {
    if (u.factionId !== factionId || u.hp <= 0) continue;
    if (u.isMinion) {
      const oldMax = u.maxHp;
      u.maxHp = 55 + (nextEra - 1) * 14;
      u.hp = Math.min(u.maxHp, Math.round((u.hp / oldMax) * u.maxHp) + 12);
      u.attack = 20 + (nextEra - 1) * 6;
      u.defense = 6 + (nextEra - 1) * 3;
      continue;
    }
    const bp = getEffectiveBlueprint(factionId, nextEra, u.slot === 'primary' ? 0 : 1);
    const ratio = u.hp / u.maxHp;
    u.maxHp = bp.maxHp;
    u.hp = Math.min(bp.maxHp, Math.round(ratio * bp.maxHp) + 25);
    u.attack = bp.attack;
    u.defense = bp.defense;
    u.range = bp.range;
    u.move = bp.move;
    u.movesLeft = Math.max(u.movesLeft, bp.move);
  }

  return true;
}

export function getUnitBlueprintForUnit(unit: UnitInstance, era: Era): UnitBlueprint {
  const bp = getEffectiveBlueprint(unit.factionId, era, unit.slot === 'primary' ? 0 : 1);
  if (unit.isMinion) {
    return {
      ...bp,
      name: 'Risen Undead Minion',
      roleLabel: 'Raised Thrall',
      isRanged: false,
      maxHp: unit.maxHp,
      attack: unit.attack,
      defense: unit.defense,
      range: 1,
      move: 2,
      attackVisual: 'necrotic',
    };
  }
  return bp;
}

export interface CombatOutcome {
  damageToTarget: number;
  counterDamage: number;
  targetKilled: boolean;
  attackerKilled: boolean;
  cityCaptured: boolean;
  raisedMinion: UnitInstance | null;
}

export function resolveUnitAttack(
  world: WorldState,
  attacker: UnitInstance,
  targetCol: number,
  targetRow: number
): CombatOutcome {
  const defender = world.units.find(
    (u) => u.hp > 0 && u.col === targetCol && u.row === targetRow
  );
  const targetCity = world.cities.find((c) => c.col === targetCol && c.row === targetRow);

  const dist = hexDistance({ col: attacker.col, row: attacker.row }, { col: targetCol, row: targetRow });
  const tile = world.grid[targetRow][targetCol];
  const terrainDef = getTerrainDefenseBonus(tile.terrain);

  attacker.hasAttacked = true;
  attacker.movesLeft = 0;

  if (defender) {
    const rawAtk = attacker.attack * (1 + attacker.veterancy * 0.1);
    const mitigation = 100 / (100 + defender.defense + terrainDef * 2.2);
    const dmg = Math.max(8, Math.round(rawAtk * mitigation));
    defender.hp = Math.max(0, defender.hp - dmg);

    let counterDmg = 0;
    let attackerKilled = false;
    const targetKilled = defender.hp <= 0;

    if (targetKilled) {
      attacker.kills += 1;
      attacker.veterancy = Math.min(3, attacker.kills);
      world.factions[attacker.factionId].kills += 1;
    } else if (dist <= defender.range && dist === 1) {
      // Melee counterattack
      const atkTile = world.grid[attacker.row][attacker.col];
      const atkTerrainDef = getTerrainDefenseBonus(atkTile.terrain);
      const rawCounter = defender.attack * 0.55 * (1 + defender.veterancy * 0.1);
      const atkMit = 100 / (100 + attacker.defense + atkTerrainDef * 2.2);
      counterDmg = Math.max(5, Math.round(rawCounter * atkMit));
      attacker.hp = Math.max(0, attacker.hp - counterDmg);
      if (attacker.hp <= 0) {
        attackerKilled = true;
        defender.kills += 1;
        defender.veterancy = Math.min(3, defender.kills);
        world.factions[defender.factionId].kills += 1;
      }
    }

    // Necropolis Soul Harvest trait (only raise if hex has no living unit)
    let raisedMinion: UnitInstance | null = null;
    if (targetKilled && attacker.factionId === 'necropolis') {
      const hexOccupied = world.units.some(
        (u) => u.hp > 0 && u.col === targetCol && u.row === targetRow
      );
      if (!hexOccupied) {
        const fEra = world.factions.necropolis.era;
        raisedMinion = createUnitFromBlueprint('necropolis', 'primary', targetCol, targetRow, fEra, true);
        world.units.push(raisedMinion);
      }
    }

    return {
      damageToTarget: dmg,
      counterDamage: counterDmg,
      targetKilled,
      attackerKilled,
      cityCaptured: false,
      raisedMinion,
    };
  }

  if (targetCity) {
    const rawAtk = attacker.attack * (1 + attacker.veterancy * 0.1);
    const dmg = Math.max(12, Math.round(rawAtk * 0.95));
    targetCity.hp = Math.max(0, targetCity.hp - dmg);
    let cityCaptured = false;

    if (targetCity.hp <= 0) {
      targetCity.owner = attacker.factionId;
      targetCity.hp = Math.round(targetCity.maxHp * 0.65);
      world.factions[attacker.factionId].citiesCaptured += 1;
      cityCaptured = true;
      // Melee capture moves onto the city if unoccupied
      const hexOccupied = world.units.some(
        (u) => u.hp > 0 && u.id !== attacker.id && u.col === targetCol && u.row === targetRow
      );
      if (dist === 1 && !hexOccupied) {
        attacker.col = targetCol;
        attacker.row = targetRow;
      }
    }

    return {
      damageToTarget: dmg,
      counterDamage: 0,
      targetKilled: false,
      attackerKilled: false,
      cityCaptured,
      raisedMinion: null,
    };
  }

  return {
    damageToTarget: 0,
    counterDamage: 0,
    targetKilled: false,
    attackerKilled: false,
    cityCaptured: false,
    raisedMinion: null,
  };
}

export function startFactionTurn(world: WorldState, factionId: FactionId): { healedUnits: UnitInstance[] } {
  const healedUnits: UnitInstance[] = [];
  const income = getFactionIncome(world, factionId);
  const fState = world.factions[factionId];
  fState.gold += income.gold;
  fState.science += income.science;

  const cityByPos = new Map<string, CityData>();
  for (const c of world.cities) {
    if (c.owner === factionId) {
      c.hp = Math.min(c.maxHp, c.hp + 12);
      cityByPos.set(hexKey(c.col, c.row), c);
    }
  }

  for (const u of world.units) {
    if (u.factionId !== factionId || u.hp <= 0) continue;
    u.movesLeft = u.move;
    u.hasAttacked = false;

    let heal = 0;
    if (factionId === 'devourer') {
      heal += 15;
    }
    if (cityByPos.has(hexKey(u.col, u.row))) {
      heal += 15;
    }
    if (heal > 0 && u.hp < u.maxHp) {
      u.hp = Math.min(u.maxHp, u.hp + heal);
      healedUnits.push(u);
    }
  }

  return { healedUnits };
}

export function pruneDeadAndCheckVictory(world: WorldState): 'PLAYING' | 'VICTORY' | 'DEFEAT' {
  world.units = world.units.filter((u) => u.hp > 0);

  const activeIds: FactionId[] = [world.playerFaction, ...world.aiFactions];
  for (const fid of activeIds) {
    const hasCity = world.cities.some((c) => c.owner === fid);
    const hasUnit = world.units.some((u) => u.factionId === fid && u.hp > 0);
    if (!hasCity && !hasUnit) {
      world.factions[fid].isEliminated = true;
    }
  }

  if (world.factions[world.playerFaction].isEliminated) {
    return 'DEFEAT';
  }
  const allAiEliminated = world.aiFactions.every((ai) => world.factions[ai].isEliminated);
  if (allAiEliminated) {
    return 'VICTORY';
  }
  return 'PLAYING';
}

export function getCityGoldUpgradeCost(city: CityData): number {
  return 45 + (city.goldLevel - 1) * 35;
}

export function getCityScienceUpgradeCost(city: CityData): number {
  return 45 + (city.scienceLevel - 1) * 35;
}

export function getFactionSummaryText(factionId: FactionId): string {
  return FACTIONS[factionId].traitDescription;
}
