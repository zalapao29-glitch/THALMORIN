import { useEffect, useState } from 'react';
import {
  Shield,
  Swords,
  Crosshair,
  Footprints,
  HeartPulse,
  SkipForward,
  Building2,
} from 'lucide-react';
import { ERA_ROMAN, FACTIONS, getEffectiveBlueprint } from '../game/factions';
import {
  getCityGoldUpgradeCost,
  getCityOutput,
  getCityScienceUpgradeCost,
  getUnitBlueprintForUnit,
} from '../game/engine';
import { getFactionTerrainTag, getTerrainDefenseBonus } from '../game/hexMath';
import { CityData, FactionId, FactionState, HexTile, UnitInstance } from '../game/types';
import { UnitPortraitCanvas } from './UnitPortraitCanvas';

interface BottomPanelProps {
  playerFaction: FactionId;
  playerState: FactionState;
  selectedTile: HexTile | null;
  selectedUnit: UnitInstance | null;
  selectedCity: CityData | null;
  garrisonedUnit: UnitInstance | null;
  factions: Record<FactionId, FactionState>;
  ownedCities: CityData[];
  readyUnitsCount: number;
  isAiTurn: boolean;
  activeAiName: string | null;
  onRecruitUnit: (city: CityData, slotIndex: 0 | 1) => void;
  onUpgradeCity: (city: CityData, type: 'gold' | 'science') => void;
  onFortifyUnit: (unit: UnitInstance) => void;
  onSelectCity: (city: CityData) => void;
  onCycleReadyUnit: () => void;
  onEndTurn: () => void;
}

export function BottomPanel({
  playerFaction,
  playerState,
  selectedTile,
  selectedUnit,
  selectedCity,
  garrisonedUnit,
  factions,
  ownedCities,
  readyUnitsCount,
  isAiTurn,
  activeAiName,
  onRecruitUnit,
  onUpgradeCity,
  onFortifyUnit,
  onSelectCity,
  onCycleReadyUnit,
  onEndTurn,
}: BottomPanelProps) {
  const [preferCityView, setPreferCityView] = useState(false);

  useEffect(() => {
    setPreferCityView(false);
  }, [selectedUnit?.id, selectedCity?.id]);

  const hasFriendlyCityUnderUnit =
    selectedUnit !== null && selectedCity !== null && selectedCity.owner === playerFaction;
  const showUnitDetails = selectedUnit !== null && !(hasFriendlyCityUnderUnit && preferCityView);
  const showFriendlyCity =
    !showUnitDetails && selectedCity !== null && selectedCity.owner === playerFaction;

  const renderUnitInfo = (unit: UnitInstance) => {
    const unitFaction = FACTIONS[unit.factionId];
    const unitEra = factions[unit.factionId].era;
    const bp = getUnitBlueprintForUnit(unit, unitEra);
    const isOwn = unit.factionId === playerFaction;
    const terrainTag = getFactionTerrainTag(unit.factionId);
    const hpPct = Math.max(0, Math.min(100, Math.round((unit.hp / unit.maxHp) * 100)));
    const canFortify = isOwn && !isAiTurn && unit.movesLeft > 0 && !unit.hasAttacked;

    return (
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 md:gap-5 w-full min-w-0">
        <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
          <div className="p-0.5 rounded-xs border border-[#785e30] bg-[#0b0e14] shrink-0">
            <UnitPortraitCanvas
              factionId={unit.factionId}
              era={unitEra}
              slot={unit.slot}
              hp={unit.hp}
              maxHp={unit.maxHp}
              veterancy={unit.veterancy}
              isMinion={unit.isMinion}
              size={50}
            />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
              <h3 className="font-display text-xs sm:text-sm md:text-base font-bold text-[#f3ecdd] truncate">
                {bp.name}
              </h3>
              <span className="font-display text-[11px] sm:text-xs font-bold text-[#e2be73] shrink-0">
                Era {ERA_ROMAN[unitEra]}
              </span>
              {unit.veterancy > 0 && (
                <span className="text-[11px] sm:text-xs font-mono-num text-[#f5c451] shrink-0">
                  {'★'.repeat(unit.veterancy)}
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5 sm:gap-2 text-[11px] sm:text-xs text-[#b0a48e] mt-0.5 truncate">
              <span style={{ color: unitFaction.colorGlow }}>{unitFaction.name}</span>
              <span aria-hidden="true">·</span>
              <span>{bp.roleLabel}</span>
              {terrainTag && (
                <span className="hidden sm:inline">
                  <span aria-hidden="true"> · </span>
                  {terrainTag}
                </span>
              )}
            </div>
            <div className="mt-1.5 flex items-center gap-2 max-w-[260px]">
              <div className="flex-1 h-2 bg-[#090b10] rounded-xs overflow-hidden border border-[#594726]">
                <div
                  className="h-full transition-all duration-150"
                  style={{ width: `${hpPct}%`, backgroundColor: unitFaction.color }}
                />
              </div>
              <span className="font-mono-num text-[11px] sm:text-xs text-[#e8e1d1] shrink-0">
                {unit.hp}/{unit.maxHp} HP
              </span>
            </div>

            {/* Compact Unit Stats Strip on Mobile & Tablet */}
            <div className="flex lg:hidden flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] font-mono-num text-[#d6cbb3] mt-1">
              <span className="inline-flex items-center gap-1">
                <Swords className="w-3 h-3 text-[#f87171]" /> {unit.attack}
              </span>
              <span className="inline-flex items-center gap-1">
                <Shield className="w-3 h-3 text-[#60a5fa]" /> {unit.defense}
              </span>
              <span className="inline-flex items-center gap-1">
                <Crosshair className="w-3 h-3 text-[#e2be73]" /> {unit.range}
              </span>
              <span className="inline-flex items-center gap-1">
                <Footprints className="w-3 h-3 text-[#34d399]" /> {unit.movesLeft}/{unit.move}
              </span>
            </div>
          </div>
        </div>

        {/* Forged-Iron Stat Strip (Desktop) */}
        <div className="hidden lg:flex items-center gap-5 text-xs border-l border-[#4a3b20] pl-5 shrink-0">
          <div className="flex flex-col">
            <span className="text-[#9ca3af] flex items-center gap-1">
              <Swords className="w-3.5 h-3.5 text-[#f87171]" /> Attack
            </span>
            <span className="font-mono-num font-semibold text-sm text-[#f3ecdd] mt-0.5">
              {unit.attack}
            </span>
          </div>
          <div className="flex flex-col">
            <span className="text-[#9ca3af] flex items-center gap-1">
              <Shield className="w-3.5 h-3.5 text-[#60a5fa]" /> Defense
            </span>
            <span className="font-mono-num font-semibold text-sm text-[#f3ecdd] mt-0.5">
              {unit.defense}
            </span>
          </div>
          <div className="flex flex-col">
            <span className="text-[#9ca3af] flex items-center gap-1">
              <Crosshair className="w-3.5 h-3.5 text-[#e2be73]" /> Range
            </span>
            <span className="font-mono-num font-semibold text-sm text-[#f3ecdd] mt-0.5">
              {unit.range}
            </span>
          </div>
          <div className="flex flex-col">
            <span className="text-[#9ca3af] flex items-center gap-1">
              <Footprints className="w-3.5 h-3.5 text-[#34d399]" /> Moves
            </span>
            <span className="font-mono-num font-semibold text-sm text-[#f3ecdd] mt-0.5">
              {unit.movesLeft}/{unit.move}
            </span>
          </div>
        </div>

        {/* Unit Actions */}
        {(canFortify || hasFriendlyCityUnderUnit) && (
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 shrink-0">
            {canFortify && (
              <button
                type="button"
                onClick={() => onFortifyUnit(unit)}
                className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xs border border-[#594726] bg-[#161b23] text-[11px] sm:text-xs font-semibold text-[#e8e1d1] hover:border-[#c59b49] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
              >
                <HeartPulse className="w-3.5 h-3.5 text-[#34d399] shrink-0" />
                <span>Fortify (+15 HP)</span>
              </button>
            )}
            {hasFriendlyCityUnderUnit && (
              <button
                type="button"
                onClick={() => setPreferCityView(true)}
                className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xs border border-[#8c6b32] bg-[#191d25] text-[11px] sm:text-xs font-semibold text-[#e2be73] hover:border-[#f2d28a] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Building2 className="w-3.5 h-3.5 shrink-0" />
                <span>Manage City</span>
              </button>
            )}
          </div>
        )}
      </div>
    );
  };

  const renderCityPanel = (city: CityData) => {
    const bp0 = getEffectiveBlueprint(playerFaction, playerState.era, 0);
    const bp1 = getEffectiveBlueprint(playerFaction, playerState.era, 1);
    const out = getCityOutput(city, playerFaction);
    const goldCost = getCityGoldUpgradeCost(city);
    const sciCost = getCityScienceUpgradeCost(city);
    const isOccupied = garrisonedUnit !== null;

    return (
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 md:gap-4 w-full min-w-0">
        <div className="flex flex-wrap md:flex-col items-center md:items-start justify-between gap-x-3 gap-y-1.5 md:min-w-[165px] shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 sm:gap-2">
              <Building2 className="w-4 h-4 text-[#e2be73] shrink-0" />
              <h3 className="font-display text-xs sm:text-sm font-bold text-[#f3ecdd] truncate">
                {city.name}
              </h3>
              {hasFriendlyCityUnderUnit && (
                <button
                  type="button"
                  onClick={() => setPreferCityView(false)}
                  className="text-[11px] text-[#e2be73] hover:underline cursor-pointer shrink-0 ml-1 min-h-[28px] px-1"
                >
                  Garrison
                </button>
              )}
            </div>
            <div className="text-[11px] sm:text-xs text-[#9ca3af] font-mono-num mt-0.5 flex items-center gap-1.5 sm:gap-2">
              <span>HP {city.hp}/{city.maxHp}</span>
              <span aria-hidden="true">·</span>
              <span className="text-[#e2be73]">+{out.gold}G</span>
              <span className="text-[#60a5fa]">+{out.science}S</span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 md:mt-1.5">
            <button
              type="button"
              disabled={isAiTurn || playerState.gold < goldCost}
              onClick={() => onUpgradeCity(city, 'gold')}
              className="min-h-[36px] md:min-h-0 px-2.5 md:px-2 py-1 rounded-xs text-[11px] font-medium border border-[#594726] bg-[#141820] text-[#e8e1d1] hover:border-[#c59b49] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
            >
              +Gold ({goldCost}G)
            </button>
            <button
              type="button"
              disabled={isAiTurn || playerState.gold < sciCost}
              onClick={() => onUpgradeCity(city, 'science')}
              className="min-h-[36px] md:min-h-0 px-2.5 md:px-2 py-1 rounded-xs text-[11px] font-medium border border-[#594726] bg-[#141820] text-[#e8e1d1] hover:border-[#60a5fa] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
            >
              +Sci ({sciCost}G)
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 md:flex items-center gap-1.5 sm:gap-2.5 md:gap-3 flex-1 min-w-0">
          {([
            { bp: bp0, slotIdx: 0 as const },
            { bp: bp1, slotIdx: 1 as const },
          ]).map(({ bp, slotIdx }) => {
            const affordable = playerState.gold >= bp.cost && !isOccupied && !isAiTurn;
            return (
              <button
                key={bp.name}
                type="button"
                disabled={!affordable}
                onClick={() => onRecruitUnit(city, slotIdx)}
                className={`flex items-center gap-2 sm:gap-2.5 min-h-[44px] px-2 sm:px-3 py-1.5 sm:py-2 rounded-xs border text-left transition-all flex-1 min-w-0 ${
                  affordable
                    ? 'border-[#6b532b] bg-[#151a23] hover:border-[#e2be73] hover:bg-[#1c2330] cursor-pointer'
                    : 'border-[#332c20] bg-[#10131a] opacity-55 cursor-not-allowed'
                }`}
              >
                <div className="hidden sm:block shrink-0">
                  <UnitPortraitCanvas
                    factionId={playerFaction}
                    era={playerState.era}
                    slot={bp.slot}
                    size={42}
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1.5 sm:gap-2">
                    <span className="font-display text-[11px] sm:text-xs font-bold text-[#f3ecdd] truncate">
                      {bp.name}
                    </span>
                    <span className="font-mono-num text-[11px] sm:text-xs font-semibold text-[#e2be73] shrink-0">
                      {bp.cost}G
                    </span>
                  </div>
                  <div className="text-[10px] sm:text-[11px] text-[#9ca3af] font-mono-num mt-0.5 truncate">
                    ATK {bp.attack} · HP {bp.maxHp}
                    <span className="hidden sm:inline"> · RNG {bp.range} · MOV {bp.move}</span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {isOccupied && (
          <span className="hidden xl:block text-[11px] text-[#b8a98a] max-w-[125px]">
            Move garrison off city hex to recruit.
          </span>
        )}
      </div>
    );
  };

  const renderOverview = () => {
    const terrainLabel = selectedTile
      ? selectedTile.hasBridge
        ? 'Stone Bridge'
        : selectedTile.terrain.charAt(0).toUpperCase() + selectedTile.terrain.slice(1)
      : 'War Map';
    const defBonus = selectedTile ? getTerrainDefenseBonus(selectedTile.terrain) : 0;

    return (
      <div className="flex items-center justify-between gap-3 sm:gap-5 w-full min-w-0">
        <div className="min-w-0">
          {selectedCity ? (
            <>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-display text-xs sm:text-sm font-bold text-[#f3ecdd] truncate">
                  {selectedCity.name}
                </h3>
                <span className="text-[11px] sm:text-xs text-[#b0a48e]">
                  · {selectedCity.owner ? FACTIONS[selectedCity.owner].name : 'Neutral Fortress'}
                </span>
              </div>
              <p className="text-[11px] sm:text-xs text-[#9ca3af] font-mono-num mt-0.5 sm:mt-1">
                Fortress HP {selectedCity.hp}/{selectedCity.maxHp} · Defense Bonus +{defBonus}
              </p>
            </>
          ) : (
            <>
              <h3 className="font-display text-xs sm:text-sm font-bold text-[#f3ecdd]">
                {terrainLabel}
              </h3>
              <p className="text-[11px] sm:text-xs text-[#9ca3af] mt-0.5">
                {selectedTile ? (
                  <>
                    Defense Bonus +{defBonus}
                    <span className="hidden md:inline"> · Drag map to pan, scroll to zoom</span>
                    <span className="md:hidden"> · Drag to pan · Pinch to zoom</span>
                  </>
                ) : (
                  <>
                    <span className="hidden md:inline">
                      Select a unit to command or click a friendly city to recruit.
                    </span>
                    <span className="md:hidden">
                      Tap a unit or city to command · Drag to pan · Pinch to zoom.
                    </span>
                  </>
                )}
              </p>
            </>
          )}
        </div>

        <div className="hidden md:flex items-center gap-2 overflow-hidden">
          <span className="font-display text-[11px] text-[#b8a98a] shrink-0">Strongholds:</span>
          {ownedCities.slice(0, 4).map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => onSelectCity(c)}
              className="px-2.5 py-1.5 rounded-xs border border-[#594726] bg-[#141820] text-xs text-[#e8e1d1] hover:border-[#e2be73] transition-colors cursor-pointer whitespace-nowrap truncate max-w-[140px]"
            >
              {c.name}
            </button>
          ))}
        </div>
      </div>
    );
  };

  return (
    <footer className="relative min-h-[76px] md:h-[88px] w-full shrink-0 iron-panel border-x-0 border-b-0 border-t-2 border-t-[#785e30] px-2.5 py-2 md:py-0 md:px-5 flex items-center justify-between gap-2 md:gap-4 z-20 select-none">
      {/* Subtle bronze filigree top hairline */}
      <div className="pointer-events-none absolute inset-x-0 top-0.5 h-px bg-gradient-to-r from-transparent via-[#e2be73]/45 to-transparent" />

      {/* Contextual Unit / City Command Panel */}
      <div className="flex-1 min-w-0 flex items-center pr-1 md:pr-2">
        {showUnitDetails
          ? renderUnitInfo(selectedUnit)
          : showFriendlyCity
          ? renderCityPanel(selectedCity)
          : renderOverview()}
      </div>

      {/* Right Zone: Ready Unit Cycle & Circular Ornate End Turn Medallion */}
      <div className="flex flex-col-reverse sm:flex-row items-center justify-center gap-1.5 sm:gap-3 md:gap-4 pl-2 md:pl-4 border-l border-[#4a3b20] shrink-0">
        {!isAiTurn && readyUnitsCount > 0 && (
          <button
            type="button"
            onClick={onCycleReadyUnit}
            title="Select Next Ready Unit"
            className="inline-flex items-center justify-center gap-1 sm:gap-1.5 min-h-[34px] sm:min-h-[38px] px-2 sm:px-3 py-1 sm:py-2 rounded-xs border border-[#6b532b] bg-[#151a23] text-[11px] sm:text-xs font-semibold text-[#e2be73] hover:border-[#f2d28a] transition-colors cursor-pointer whitespace-nowrap"
          >
            <SkipForward className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
            <span className="font-mono-num">{readyUnitsCount} Ready</span>
          </button>
        )}

        {/* Circular Ornate END TURN Medallion */}
        <div className="relative -mt-3 sm:-mt-4 md:-mt-6 flex items-center justify-center">
          <button
            type="button"
            disabled={isAiTurn}
            onClick={onEndTurn}
            className={`w-[66px] h-[66px] sm:w-[78px] sm:h-[78px] md:w-[92px] md:h-[92px] rounded-full end-turn-medallion flex flex-col items-center justify-center text-center transition-all duration-150 shrink-0 ${
              isAiTurn
                ? 'opacity-70 cursor-wait'
                : 'active:scale-95 cursor-pointer'
            }`}
          >
            {isAiTurn ? (
              <>
                <span className="font-display text-[9px] sm:text-[10px] font-bold tracking-widest text-[#cbd5e1] uppercase leading-tight px-1.5 truncate max-w-[60px] sm:max-w-[72px]">
                  {activeAiName ?? 'Rival'}
                </span>
                <span className="text-[8px] sm:text-[9px] text-[#94a3b8] uppercase tracking-wider mt-0.5">
                  Acting...
                </span>
              </>
            ) : (
              <>
                <span className="font-display text-[11px] sm:text-[12px] md:text-[13px] font-extrabold tracking-[0.1em] md:tracking-[0.12em] text-[#f4d791] leading-tight drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
                  END
                </span>
                <span className="font-display text-[11px] sm:text-[12px] md:text-[13px] font-extrabold tracking-[0.1em] md:tracking-[0.12em] text-[#f4d791] leading-tight drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
                  TURN
                </span>
              </>
            )}
          </button>
        </div>
      </div>
    </footer>
  );
}
