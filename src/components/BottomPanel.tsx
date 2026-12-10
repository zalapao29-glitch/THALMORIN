import { useEffect, useState } from 'react';
import {
  ArrowUpCircle,
  Award,
  Building2,
  Check,
  Compass,
  Construction,
  Crosshair,
  Crown,
  FlaskConical,
  Footprints,
  Hammer,
  HeartPulse,
  Hourglass,
  Landmark,
  Lock,
  Route,
  Shield,
  SkipForward,
  SlidersHorizontal,
  Sparkles,
  Sprout,
  Swords,
} from 'lucide-react';
import { CITY_BUILDINGS, getUnitProgressionTier } from '../data/techTreeData';
import { WONDER_BY_ID } from '../data/wonders';
import { isCityOccupiedUnpacified } from '../game/citySystem';
import {
  ASCENSION_GOLD_COST,
  ASCENSION_SCIENCE_COST,
  BRIDGE_BUILD_GOLD_COST,
  BuilderImprovementStatus,
  FactionHappinessSummary,
  FactionResourceSummary,
  getCityBorderGain,
  getCityBuildingOrCivilianCost,
  getCityCourthouseCost,
  getCityDefenseUpgradeCost,
  getCityGoldUpgradeCost,
  getCityOutput,
  getCityRecruitOptions,
  getTileYields,
  getUnitBlueprintForUnit,
  getUnlockedBuildings,
  MAX_UNIT_PROMOTIONS,
  PROMOTION_DEFS,
  RESOURCE_DEFS,
  RIFT_DESTROY_GOLD,
  RIFT_DESTROY_SCIENCE,
  RIFT_DESTROY_SCORE,
  UnitUpgradeInfo,
} from '../game/engine';
import { computeTechBonuses, ERA_ROMAN, FACTIONS } from '../game/factions';
import {
  getFactionTerrainTag,
  getTerrainDefenseBonus,
  getTerrainDefensePct,
  isCivilianUnit as checkIsCivilianUnit,
  isTraderUnit,
} from '../game/hexMath';
import {
  AbyssalRiftPortal,
  CityBuildingId,
  CityData,
  CompletedWonderRecord,
  Era,
  FactionId,
  FactionState,
  HexTile,
  PromotionId,
  TradeRoute,
  UnitInstance,
  UnitSlot,
  VisibilityState,
} from '../game/types';
import { UnitPortraitCanvas } from './UnitPortraitCanvas';

export type SmartTurnActionKind =
  | 'choose_research'
  | 'choose_production'
  | 'choose_doctrine'
  | 'unit_orders'
  | 'next_turn';

export interface SmartTurnAction {
  kind: SmartTurnActionKind;
  labelTop: string;
  labelBottom: string;
  tooltip: string;
  count?: number;
  cityId?: string;
  unitId?: string;
}

interface BottomPanelProps {
  playerFaction: FactionId;
  playerState: FactionState;
  happinessSummary: FactionHappinessSummary;
  resourceSummary: FactionResourceSummary;
  grid: HexTile[][];
  allCities: CityData[];
  selectedTile: HexTile | null;
  selectedTileVisibility?: VisibilityState;
  selectedUnit: UnitInstance | null;
  selectedCity: CityData | null;
  garrisonedUnit: UnitInstance | null;
  factions: Record<FactionId, FactionState>;
  ownedCities: CityData[];
  tradeRoutes: TradeRoute[];
  wonders?: CompletedWonderRecord[];
  rifts?: AbyssalRiftPortal[];
  originCityForTrader: CityData | null;
  readyUnitsCount: number;
  smartTurnAction: SmartTurnAction;
  forceCityPanelToken?: number;
  bridgeableCount: number;
  isBridgeMode: boolean;
  spawnableCount: number;
  isSpawnMode: boolean;
  canFoundCity: { ok: boolean; reason?: string };
  builderStatus: BuilderImprovementStatus;
  canBuildRoad: { ok: boolean; reason?: string };
  unitUpgradeInfo?: UnitUpgradeInfo | null;
  isAiTurn: boolean;
  activeAiName: string | null;
  onRecruitUnit: (city: CityData, slot: UnitSlot, sourceEra: Era) => void;
  onUpgradeCity: (city: CityData, type: 'gold' | 'defense') => void;
  onConstructBuilding: (city: CityData, buildingId: CityBuildingId) => void;
  onBuildCourthouse?: (city: CityData) => void;
  onStartAscensionMonument: (city: CityData) => void;
  onFortifyUnit: (unit: UnitInstance) => void;
  onPromoteUnit: (unit: UnitInstance, promoId: PromotionId) => void;
  onUpgradeUnit: (unit: UnitInstance) => void;
  onFoundCity: (unit: UnitInstance) => void;
  onBuildImprovement: (unit: UnitInstance) => void;
  onBuildRoad: (unit: UnitInstance) => void;
  onOpenTradeModal: (unit: UnitInstance) => void;
  onCancelTradeRoute: (routeId: string) => void;
  onToggleBridgeMode: () => void;
  onToggleSpawnMode: () => void;
  onSelectCity: (city: CityData) => void;
  onOpenCityView: (city: CityData) => void;
  onOpenResearch: () => void;
  onOpenWonders?: () => void;
  onCycleReadyUnit: () => void;
  onSkipUnit?: (unit: UnitInstance) => void;
  onSmartTurnAction: () => void;
  onSkipSmartAction: () => void;
}

export function BottomPanel({
  playerFaction,
  playerState,
  happinessSummary,
  resourceSummary,
  grid,
  allCities,
  selectedTile,
  selectedTileVisibility,
  selectedUnit,
  selectedCity,
  garrisonedUnit,
  factions,
  ownedCities,
  tradeRoutes,
  wonders,
  rifts,
  originCityForTrader,
  readyUnitsCount,
  smartTurnAction,
  forceCityPanelToken,
  bridgeableCount,
  isBridgeMode,
  spawnableCount,
  isSpawnMode,
  canFoundCity,
  builderStatus,
  canBuildRoad,
  unitUpgradeInfo,
  isAiTurn,
  activeAiName,
  onRecruitUnit,
  onUpgradeCity,
  onConstructBuilding,
  onBuildCourthouse,
  onStartAscensionMonument,
  onFortifyUnit,
  onPromoteUnit,
  onUpgradeUnit,
  onFoundCity,
  onBuildImprovement,
  onBuildRoad,
  onOpenTradeModal,
  onCancelTradeRoute,
  onToggleBridgeMode,
  onToggleSpawnMode,
  onSelectCity,
  onOpenCityView,
  onOpenResearch,
  onOpenWonders,
  onCycleReadyUnit,
  onSkipUnit,
  onSmartTurnAction,
  onSkipSmartAction,
}: BottomPanelProps) {
  const [preferCityView, setPreferCityView] = useState(false);

  useEffect(() => {
    setPreferCityView(false);
  }, [selectedUnit?.id, selectedCity?.id]);

  useEffect(() => {
    if (forceCityPanelToken && forceCityPanelToken > 0) {
      setPreferCityView(true);
    }
  }, [forceCityPanelToken]);

  const hasFriendlyCityUnderUnit =
    selectedUnit !== null && selectedCity !== null && selectedCity.owner === playerFaction;
  const showUnitDetails = selectedUnit !== null && !(hasFriendlyCityUnderUnit && preferCityView);
  const showFriendlyCity =
    !showUnitDetails && selectedCity !== null && selectedCity.owner === playerFaction;

  const renderUnitInfo = (unit: UnitInstance) => {
    const isRogue = Boolean(unit.isRogue);
    const isVoid = Boolean(unit.isVoid);
    const unitFaction = isRogue ? null : FACTIONS[unit.factionId];
    const unitFactionState = isRogue ? null : factions[unit.factionId];
    const unitEra = unit.era ?? unitFactionState?.era ?? 1;
    const bp = getUnitBlueprintForUnit(
      unit,
      unitEra,
      unitFactionState?.researchedTechIds,
      unitFactionState?.doctrine,
      unitFactionState?.era ?? unitEra
    );
    const isOwn = !isRogue && unit.factionId === playerFaction;
    const terrainTag = isRogue ? '' : getFactionTerrainTag(unit.factionId);
    const unitFactionName = isVoid
      ? 'Abyssal Rift Host'
      : isRogue
      ? 'Rogue Raiders'
      : unitFaction?.name ?? '';
    const unitColor = isVoid ? '#9333ea' : isRogue ? '#dc2626' : unitFaction?.color ?? '#c59b49';
    const unitGlowColor = isVoid
      ? '#d8b4fe'
      : isRogue
      ? '#f87171'
      : unitFaction?.colorGlow ?? '#f2d28a';
    const hpPct = Math.max(0, Math.min(100, Math.round((unit.hp / unit.maxHp) * 100)));
    const isCivilianUnit = checkIsCivilianUnit(unit);
    const isTrader = isTraderUnit(unit);
    const activeTraderRoute = isTrader ? tradeRoutes.find((r) => r.unitId === unit.id) ?? null : null;
    const activeRouteDestCity = activeTraderRoute
      ? allCities.find((c) => c.id === activeTraderRoute.destCityId) ?? null
      : null;
    const formatMoveVal = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1));
    const canFortify = isOwn && !isAiTurn && !isCivilianUnit && unit.movesLeft >= 0.1 && !unit.hasAttacked;
    const canSkipUnit =
      isOwn &&
      !isAiTurn &&
      !unit.rooted &&
      unit.movesLeft >= 0.1 &&
      !unit.hasSkipped &&
      !unit.isFortified;
    const canBuildBridge = isOwn && !isAiTurn && !isTrader && bridgeableCount > 0;
    const isBuilder = unit.slot === 'builder';
    const isSettler = unit.slot === 'settler';
    const showTradeControls = isOwn && !isAiTurn && isTrader;
    const canAffordBridge = isBuilder
      ? (unit.chargesLeft ?? 0) > 0
      : playerState.gold >= BRIDGE_BUILD_GOLD_COST;
    const hasSpawnAbility = isOwn && !isAiTurn && bp.activeAbility === 'spawn_broodling';
    const spawnCooldown = unit.abilityCooldown ?? 0;
    const canSpawnNow =
      hasSpawnAbility &&
      spawnCooldown === 0 &&
      !unit.rooted &&
      !unit.hasAttacked &&
      unit.movesLeft >= 0.1 &&
      spawnableCount > 0;
    const traderSummonDelay = isTrader && !activeTraderRoute && (unit.hasAttacked || unit.rooted);
    const showFoundCity = isOwn && !isAiTurn && isSettler;
    const showBuilderImprove = isOwn && !isAiTurn && isBuilder && builderStatus.action !== null;
    const showBuilderRoad = isOwn && !isAiTurn && isBuilder;
    const unitPromotions = unit.promotions ?? [];
    const pendingChoices =
      isOwn && !isAiTurn && unit.pendingPromotionChoices
        ? unit.pendingPromotionChoices[0] === unit.pendingPromotionChoices[1]
          ? [unit.pendingPromotionChoices[0]]
          : unit.pendingPromotionChoices
        : null;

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
              isRogue={isRogue}
              isVoid={isVoid}
              voidTier={unit.voidTier}
              size={50}
            />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
              <h3 className="font-display text-xs sm:text-sm md:text-base font-bold text-[#f3ecdd] truncate">
                {bp.name}
              </h3>
              <span
                className={`font-display text-[11px] sm:text-xs font-bold shrink-0 ${
                  isVoid ? 'text-[#d8b4fe]' : 'text-[#e2be73]'
                }`}
              >
                {isVoid
                  ? unit.voidTier === 'dreadlord'
                    ? 'Abyssal Dreadlord'
                    : 'Void Demon'
                  : isRogue
                  ? 'Hostile Raider'
                  : isCivilianUnit
                  ? 'Civilian'
                  : bp.isUnique
                  ? 'Unique'
                  : `Era ${ERA_ROMAN[unitEra]} · ${getUnitProgressionTier(unitEra).label}`}
              </span>
              {isBuilder && (
                <span className="text-[11px] sm:text-xs font-mono-num font-semibold text-[#34d399] shrink-0">
                  · {unit.chargesLeft ?? 0}/3 Charges
                </span>
              )}
              {unit.veterancy > 0 && (
                <span className="text-[11px] sm:text-xs font-mono-num text-[#f5c451] shrink-0">
                  {'★'.repeat(unit.veterancy)}
                </span>
              )}
              {!isRogue && !isCivilianUnit && unitPromotions.length < MAX_UNIT_PROMOTIONS && (
                <span className="text-[10px] sm:text-[11px] font-mono-num text-[#38bdf8] shrink-0">
                  · XP {unit.xp ?? 0}/100
                </span>
              )}
              {unit.rooted && (
                <span className="text-[11px] font-semibold text-[#f87171]">· Rooted</span>
              )}
            </div>
            <div className="flex items-center gap-1.5 sm:gap-2 text-[11px] sm:text-xs text-[#b0a48e] mt-0.5 flex-wrap">
              <span style={{ color: unitGlowColor }}>{unitFactionName}</span>
              <span aria-hidden="true">·</span>
              <span>{bp.roleLabel}</span>
              {unitPromotions.map((pid) => (
                <span
                  key={pid}
                  title={PROMOTION_DEFS[pid].summary}
                  className="px-1.5 py-0.5 rounded-xs border border-[#b48a3e]/70 bg-[#231b0e] text-[10px] font-semibold text-[#f5d78e] leading-none"
                >
                  {PROMOTION_DEFS[pid].name}
                </span>
              ))}
              {bp.flankBonus && (
                <span className="hidden sm:inline text-[#e2be73]">· +35% Flank</span>
              )}
              {bp.siegeBonus && (
                <span className="hidden sm:inline text-[#fb923c]">· +65% Siege</span>
              )}
              {bp.healAura && (
                <span className="hidden sm:inline text-[#34d399]">· Heal Aura +{bp.healAura}</span>
              )}
              {bp.rangedResist && (
                <span className="hidden sm:inline text-[#60a5fa]">· 50% Ranged Resist</span>
              )}
              {(bp.activeAbility === 'spawn_broodling' || bp.spawnsSwarm) && (
                <span className="hidden sm:inline text-[#c084fc]">
                  · Spawn Broodling (3T CD)
                </span>
              )}
              {bp.rootsTarget && (
                <span className="hidden sm:inline text-[#34d399]">· 50% Pierce &amp; Root</span>
              )}
              {bp.ignoresTerrain && (
                <span className="hidden sm:inline text-[#2dd4bf]">· Ignores Terrain</span>
              )}
              {bp.aoeSplash && (
                <span className="hidden sm:inline text-[#f87171]">· 50% AoE Fire</span>
              )}
              {unit.isFortified && (
                <span className="text-[#34d399]">· Fortified</span>
              )}
              {unit.slot === 'caravan' && (
                <span className="hidden sm:inline text-[#f5c85a]">
                  · Land Route · Range 6
                </span>
              )}
              {unit.slot === 'trade_ship' && (
                <span className="hidden sm:inline text-[#38bdf8]">
                  · 1.5x Sea Yield · Range 10
                </span>
              )}
              {activeTraderRoute && activeRouteDestCity && (
                <span className="text-[#6ee7b7]">· Route ⇄ {activeRouteDestCity.name}</span>
              )}
              {terrainTag && !isCivilianUnit && (
                <span className="hidden xl:inline">
                  <span aria-hidden="true"> · </span>
                  {terrainTag}
                </span>
              )}
            </div>
            <div className="mt-1.5 flex items-center gap-2 max-w-[260px]">
              <div className="flex-1 h-2 bg-[#090b10] rounded-xs overflow-hidden border border-[#594726]">
                <div
                  className="h-full transition-all duration-150"
                  style={{ width: `${hpPct}%`, backgroundColor: unitColor }}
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
                <Footprints className="w-3 h-3 text-[#34d399]" /> {formatMoveVal(unit.movesLeft)}/{unit.move}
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
              {formatMoveVal(unit.movesLeft)}/{unit.move}
            </span>
          </div>
        </div>

        {/* Unit Actions */}
        {(pendingChoices ||
          (isOwn && !isAiTurn && unitUpgradeInfo) ||
          showFoundCity ||
          showBuilderImprove ||
          showBuilderRoad ||
          showTradeControls ||
          canFortify ||
          canSkipUnit ||
          canBuildBridge ||
          hasSpawnAbility ||
          hasFriendlyCityUnderUnit) && (
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 shrink-0">
            {isOwn && !isAiTurn && unitUpgradeInfo && (
              <button
                type="button"
                disabled={!unitUpgradeInfo.canUpgrade}
                onClick={() => onUpgradeUnit(unit)}
                title={
                  unitUpgradeInfo.canUpgrade
                    ? `Upgrade to ${unitUpgradeInfo.nextBp.name} (${unitUpgradeInfo.nextTier.label}) for ${unitUpgradeInfo.goldCost}G · Keeps all XP & Promotions (ATK ${unitUpgradeInfo.nextBp.attack} · DEF ${unitUpgradeInfo.nextBp.defense} · HP ${unitUpgradeInfo.nextBp.maxHp})`
                    : `${unitUpgradeInfo.reason} — Upgrades to ${unitUpgradeInfo.nextBp.name} (${unitUpgradeInfo.goldCost}G)`
                }
                className={`inline-flex items-center justify-center gap-1.5 min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-xs border text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap ${
                  unitUpgradeInfo.canUpgrade
                    ? 'border-[#38bdf8] bg-[#0f2438] text-[#e0f2fe] hover:border-[#7dd3fc] hover:bg-[#163450] cursor-pointer'
                    : 'border-[#332c20] bg-[#10131a] text-[#78716c] cursor-not-allowed'
                }`}
              >
                <ArrowUpCircle className="w-3.5 h-3.5 text-[#38bdf8] shrink-0" />
                <span>
                  {unitUpgradeInfo.inFriendlyTerritory
                    ? `Upgrade → ${unitUpgradeInfo.nextBp.name} (${unitUpgradeInfo.goldCost}G)`
                    : `Upgrade (${unitUpgradeInfo.goldCost}G · Own Borders)`}
                </span>
              </button>
            )}
            {pendingChoices && (
              <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xs border border-[#f5d78e] bg-[#241c0d] shadow-[0_0_16px_rgba(245,215,142,0.28)]">
                <span className="inline-flex items-center gap-1 px-1.5 text-[10px] font-display font-bold uppercase tracking-wider text-[#f5d78e]">
                  <Award className="w-3.5 h-3.5 text-[#f5d78e]" />
                  <span>Promote!</span>
                </span>
                {pendingChoices.map((promoId) => {
                  const def = PROMOTION_DEFS[promoId];
                  return (
                    <button
                      key={promoId}
                      type="button"
                      onClick={() => onPromoteUnit(unit, promoId)}
                      title={def.summary}
                      className="inline-flex items-center gap-1 min-h-[36px] px-2.5 py-1 rounded-xs border border-[#e2be73] bg-gradient-to-b from-[#3d2e14] to-[#261c0b] text-[11px] font-semibold text-[#fef3c7] hover:brightness-115 cursor-pointer whitespace-nowrap"
                    >
                      <span className="font-display font-bold">{def.name}</span>
                      <span className="font-mono-num text-[10px] text-[#fcd34d]">
                        ({def.shortLabel})
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
            {showFoundCity && (
              <button
                type="button"
                disabled={!canFoundCity.ok}
                onClick={() => onFoundCity(unit)}
                title={
                  canFoundCity.ok
                    ? 'Consume Settler to found a new Population 1 city here'
                    : canFoundCity.reason
                }
                className={`inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3 py-1.5 sm:py-2 rounded-xs border text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap ${
                  canFoundCity.ok
                    ? 'border-[#e2be73] bg-[#2a2211] text-[#f5d78e] hover:border-[#f5d78e] hover:bg-[#382d16] cursor-pointer'
                    : 'border-[#332c20] bg-[#10131a] text-[#78716c] cursor-not-allowed'
                }`}
              >
                <Landmark className="w-3.5 h-3.5 text-[#e2be73] shrink-0" />
                <span>
                  {canFoundCity.ok
                    ? 'Found City'
                    : canFoundCity.reason === 'Ready next turn'
                    ? 'Found City (Next Turn)'
                    : canFoundCity.reason?.includes('3+')
                    ? 'Found City (<3 Hexes)'
                    : 'Found City (Invalid Tile)'}
                </span>
              </button>
            )}
            {showBuilderImprove && builderStatus.action && (
              <button
                type="button"
                disabled={Boolean(builderStatus.disabledReason)}
                onClick={() => onBuildImprovement(unit)}
                title={
                  builderStatus.disabledReason ??
                  `${builderStatus.action.label} (${builderStatus.action.yieldSummary}) — Uses 1 Build Charge`
                }
                className={`inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3 py-1.5 sm:py-2 rounded-xs border text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap ${
                  builderStatus.disabledReason
                    ? 'border-[#332c20] bg-[#10131a] text-[#78716c] cursor-not-allowed'
                    : 'border-[#34d399] bg-[#10261d] text-[#a7f3d0] hover:border-[#6ee7b7] hover:bg-[#143326] cursor-pointer'
                }`}
              >
                <Sprout className="w-3.5 h-3.5 text-[#34d399] shrink-0" />
                <span>
                  {builderStatus.disabledReason
                    ? `${builderStatus.action.label} (Own Territory)`
                    : `${builderStatus.action.label} (${builderStatus.action.yieldSummary})`}
                </span>
              </button>
            )}
            {showBuilderRoad && (
              <button
                type="button"
                disabled={!canBuildRoad.ok}
                onClick={() => onBuildRoad(unit)}
                title={
                  canBuildRoad.ok
                    ? 'Construct a permanent Road on this land hex (reduces movement cost to 0.5)'
                    : canBuildRoad.reason
                }
                className={`inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3 py-1.5 sm:py-2 rounded-xs border text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap ${
                  canBuildRoad.ok
                    ? 'border-[#e2be73] bg-[#211c11] text-[#f5d78e] hover:border-[#f5d78e] hover:bg-[#2d2515] cursor-pointer'
                    : 'border-[#332c20] bg-[#10131a] text-[#78716c] cursor-not-allowed'
                }`}
              >
                <Route className="w-3.5 h-3.5 text-[#e2be73] shrink-0" />
                <span>
                  {canBuildRoad.reason === 'Road already built here' ? 'Road Built' : 'Build Road'}
                </span>
              </button>
            )}
            {showTradeControls && (
              <>
                <button
                  type="button"
                  disabled={!activeTraderRoute && (!originCityForTrader || traderSummonDelay)}
                  onClick={() => onOpenTradeModal(unit)}
                  title={
                    activeTraderRoute
                      ? 'View or switch active trade route'
                      : traderSummonDelay
                      ? unit.rooted
                        ? 'Trader is rooted and cannot act this turn'
                        : 'Newly recruited unit — ready to establish route next turn'
                      : originCityForTrader
                      ? `Open trade destinations from ${originCityForTrader.name}`
                      : 'Move trader into or near a friendly city to establish a route'
                  }
                  className={`inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3 py-1.5 sm:py-2 rounded-xs border text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap ${
                    activeTraderRoute || (originCityForTrader && !traderSummonDelay)
                      ? 'border-[#e2be73] bg-[#2a2211] text-[#f5d78e] hover:border-[#f5d78e] hover:bg-[#382d16] cursor-pointer'
                      : 'border-[#332c20] bg-[#10131a] text-[#78716c] cursor-not-allowed'
                  }`}
                >
                  <Compass className="w-3.5 h-3.5 text-[#e2be73] shrink-0" />
                  <span>
                    {activeTraderRoute
                      ? 'Trade Route (Active)'
                      : traderSummonDelay
                      ? 'Ready Next Turn'
                      : originCityForTrader
                      ? 'Establish Trade Route'
                      : 'Move to City for Route'}
                  </span>
                </button>
                {activeTraderRoute && (
                  <button
                    type="button"
                    onClick={() => onCancelTradeRoute(activeTraderRoute.id)}
                    className="inline-flex items-center justify-center min-h-[38px] px-2.5 py-1.5 rounded-xs border border-[#7f1d1d] bg-[#261114] text-[11px] sm:text-xs font-semibold text-[#fecaca] hover:border-[#ef4444] cursor-pointer whitespace-nowrap"
                  >
                    Cancel Route
                  </button>
                )}
              </>
            )}
            {hasSpawnAbility && (
              <button
                type="button"
                disabled={!isSpawnMode && !canSpawnNow}
                onClick={onToggleSpawnMode}
                title={
                  spawnCooldown > 0
                    ? `Spawn Broodling on cooldown (${spawnCooldown} turns remaining)`
                    : unit.rooted
                    ? 'Unit is rooted and cannot summon this turn'
                    : unit.hasAttacked || unit.movesLeft < 0.1
                    ? 'No actions remaining this turn — ready next turn'
                    : spawnableCount === 0
                    ? 'No empty adjacent passable tile available'
                    : 'Summon a Melee Swarm Broodling on an adjacent empty tile (3-turn cooldown)'
                }
                className={`inline-flex items-center justify-center gap-1.5 min-h-[38px] px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xs border text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap ${
                  isSpawnMode
                    ? 'border-[#e879f9] bg-[#3b1754] text-[#fae8ff] cursor-pointer'
                    : canSpawnNow
                    ? 'border-[#a855f7] bg-[#21132e] text-[#e9d5ff] hover:border-[#d8b4fe] hover:bg-[#2b183d] cursor-pointer'
                    : 'border-[#332c20] bg-[#10131a] text-[#78716c] cursor-not-allowed'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 text-[#c084fc] shrink-0" />
                <span>
                  {isSpawnMode
                    ? 'Click Tile (Cancel)'
                    : spawnCooldown > 0
                    ? `Spawn Broodling (${spawnCooldown}T)`
                    : unit.hasAttacked || unit.movesLeft < 0.1 || unit.rooted
                    ? 'Spawn Broodling (Next Turn)'
                    : spawnableCount === 0
                    ? 'Spawn Broodling (Blocked)'
                    : 'Spawn Broodling'}
                </span>
              </button>
            )}
            {canBuildBridge && (
              <button
                type="button"
                disabled={!isBridgeMode && !canAffordBridge}
                onClick={onToggleBridgeMode}
                title={
                  isBuilder
                    ? 'Span an adjacent water hex with a stone-timber bridge (1 Build Charge)'
                    : `Span an adjacent water hex with a stone-timber bridge (${BRIDGE_BUILD_GOLD_COST}G)`
                }
                className={`inline-flex items-center justify-center gap-1.5 min-h-[38px] px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xs border text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap ${
                  isBridgeMode
                    ? 'border-[#f5d78e] bg-[#402d11] text-[#fef3c7] cursor-pointer'
                    : canAffordBridge
                    ? 'border-[#8c6b32] bg-[#161b23] text-[#e2be73] hover:border-[#f2d28a] cursor-pointer'
                    : 'border-[#332c20] bg-[#10131a] text-[#78716c] cursor-not-allowed'
                }`}
              >
                <Construction className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {isBridgeMode
                    ? 'Click Water Hex (Cancel)'
                    : isBuilder
                    ? 'Build Bridge (1 Charge)'
                    : `Build Bridge (${BRIDGE_BUILD_GOLD_COST}G)`}
                </span>
              </button>
            )}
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
            {canSkipUnit && (
              <button
                type="button"
                onClick={() => (onSkipUnit ? onSkipUnit(unit) : onSkipSmartAction())}
                title="Skip remaining movement for this unit this turn"
                className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xs border border-[#4a3b20] bg-[#12161e] text-[11px] sm:text-xs font-semibold text-[#b8a98a] hover:border-[#c59b49] hover:text-[#f3ecdd] transition-colors cursor-pointer whitespace-nowrap"
              >
                <SkipForward className="w-3.5 h-3.5 text-[#e2be73] shrink-0" />
                <span>Skip</span>
              </button>
            )}
            {hasFriendlyCityUnderUnit && selectedCity && (
              <>
                <button
                  type="button"
                  onClick={() => onOpenCityView(selectedCity)}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xs border border-[#34d399]/70 bg-[#0e2019] text-[11px] sm:text-xs font-semibold text-[#a7f3d0] hover:border-[#6ee7b7] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                  <span>City View</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreferCityView(true)}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xs border border-[#8c6b32] bg-[#191d25] text-[11px] sm:text-xs font-semibold text-[#e2be73] hover:border-[#f2d28a] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Building2 className="w-3.5 h-3.5 shrink-0" />
                  <span>Manage City</span>
                </button>
              </>
            )}
          </div>
        )}
      </div>
    );
  };

  const renderCityPanel = (city: CityData) => {
    const recruitOptions = getCityRecruitOptions(
      playerState,
      city,
      grid,
      tradeRoutes,
      resourceSummary,
      happinessSummary
    );
    const militaryOptions = recruitOptions.filter((o) => !o.blueprint.isCivilian);
    const civilianOptions = recruitOptions.filter((o) => o.blueprint.isCivilian);
    const cityOut = getCityOutput(
      city,
      playerFaction,
      grid,
      allCities,
      tradeRoutes,
      playerState,
      wonders,
      happinessSummary
    );
    const goldCost = getCityGoldUpgradeCost(city);
    const defCost = getCityDefenseUpgradeCost(city);
    const isOccupiedAnnexed = isCityOccupiedUnpacified(city, playerFaction);
    const courthouseCost = isOccupiedAnnexed
      ? getCityCourthouseCost(city, tradeRoutes, playerState, grid, happinessSummary)
      : 0;
    const isOccupied = garrisonedUnit !== null;
    const unlockedBuildings = getUnlockedBuildings(playerState);
    const techBonuses = computeTechBonuses(playerFaction, playerState.researchedTechIds);
    const ascensionUnlocked = techBonuses.ascensionProjectUnlocked;
    const isMonumentHere = playerState.ascensionCityId === city.id;
    const canStartMonument =
      ascensionUnlocked &&
      !playerState.ascensionCompleted &&
      !playerState.ascensionCityId &&
      !isAiTurn &&
      playerState.gold >= ASCENSION_GOLD_COST;
    const constructedBuilding = city.building ? CITY_BUILDINGS[city.building] : null;
    const activeWonderDef = city.activeWonder ? WONDER_BY_ID[city.activeWonder.wonderId] : null;
    const pop = city.population ?? 1;
    const food = city.food ?? 0;
    const foodNeeded = city.foodNeeded ?? 12;
    const borderProgress = city.borderProgress ?? 0;
    const borderNeeded = city.borderNeeded ?? 45;
    const borderGain = getCityBorderGain(cityOut);

    const slotTag = (slot: UnitSlot) => {
      switch (slot) {
        case 'melee':
          return 'Melee';
        case 'ranged':
          return 'Ranged';
        case 'cavalry':
          return 'Cavalry';
        case 'siege':
          return 'Siege';
        case 'unique':
          return 'Unique';
        case 'builder':
          return 'Builder';
        case 'settler':
          return 'Settler';
        case 'caravan':
          return 'Caravan';
        case 'trade_ship':
          return 'Trade Ship';
      }
    };

    const gridColsClass =
      militaryOptions.length >= 5
        ? 'grid-cols-2 lg:grid-cols-5'
        : militaryOptions.length > 2
        ? 'grid-cols-2 lg:grid-cols-4'
        : 'grid-cols-2';

    return (
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 md:gap-3.5 w-full min-w-0">
        <div className="flex flex-wrap md:flex-col items-center md:items-start justify-between gap-x-3 gap-y-1 md:min-w-[178px] shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 sm:gap-2">
              <span
                title={`City Population ${pop} (+${pop * 2}G, +${pop}S/t)`}
                className="inline-flex items-center justify-center min-w-[20px] h-[20px] px-1 rounded-xs border border-[#34d399] bg-[#0f261d] font-mono-num text-[11px] font-bold text-[#6ee7b7] shrink-0"
              >
                {pop}
              </span>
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
            <div className="text-[11px] text-[#9ca3af] font-mono-num mt-0.5 flex items-center gap-1.5 flex-wrap">
              <span>HP {city.hp}/{city.maxHp}</span>
              <span aria-hidden="true">·</span>
              <span className="text-[#e2be73]">+{cityOut.gold}G</span>
              <span aria-hidden="true">·</span>
              <span className="text-[#7dd3fc]">+{cityOut.science}S</span>
              <span aria-hidden="true">·</span>
              <span className="text-[#6ee7b7]" title="Food Growth Progress">
                Food {food}/{foodNeeded} (+{cityOut.food})
              </span>
              <span aria-hidden="true">·</span>
              <span
                className="text-[#c4b5fd]"
                title={`Cultural Border Expansion Progress (+${borderGain}/t from Food, Gold & Science)`}
              >
                Borders {borderProgress}/{borderNeeded} (+{borderGain})
              </span>
              {cityOut.production > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span
                    className="text-[#fbbf24]"
                    title="City Production: discounts unit & building gold costs and repairs walls"
                  >
                    +{cityOut.production}P
                  </span>
                </>
              )}
              {happinessSummary.isGoldenAge && (
                <span className="text-[#fcd34d]" title="Golden Age (+20% Gold & Production)">
                  · GA +20%
                </span>
              )}
              {happinessSummary.isUnhappy && (
                <span
                  className={
                    happinessSummary.unhappyTier === 3
                      ? 'text-[#f87171]'
                      : happinessSummary.unhappyTier === 2
                      ? 'text-[#fb923c]'
                      : 'text-[#facc15]'
                  }
                  title={happinessSummary.unhappyLabel}
                >
                  ·{' '}
                  {happinessSummary.unhappyTier === 3
                    ? 'Revolt!'
                    : happinessSummary.unhappyTier === 2
                    ? 'Very Unhappy'
                    : 'Unhappy -75% Food'}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center flex-wrap gap-1.5 md:mt-0.5">
            <button
              type="button"
              onClick={() => onOpenCityView(city)}
              title="Open City View: assign citizens to worked tiles, set focus, or buy territory hexes"
              className="inline-flex items-center gap-1 min-h-[34px] md:min-h-0 px-2.5 md:px-2 py-1 rounded-xs text-[11px] font-semibold border border-[#34d399]/70 bg-[#0e2019] text-[#a7f3d0] hover:border-[#6ee7b7] cursor-pointer whitespace-nowrap"
            >
              <SlidersHorizontal className="w-3 h-3 shrink-0" />
              <span>Citizens &amp; Tiles</span>
            </button>
            {isOccupiedAnnexed && onBuildCourthouse && (
              <button
                type="button"
                disabled={isAiTurn || playerState.gold < courthouseCost}
                onClick={() => onBuildCourthouse(city)}
                title="Pacify conquered city with a Courthouse (reduces city unhappiness from -5 to -3 and pop penalty from -1.34 to -1)"
                className="min-h-[34px] md:min-h-0 px-2.5 md:px-2 py-1 rounded-xs text-[11px] font-semibold border border-[#fbbf24]/80 bg-[#2a210f] text-[#fde68a] hover:border-[#fde68a] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
              >
                Courthouse ({courthouseCost}G)
              </button>
            )}
            <button
              type="button"
              disabled={isAiTurn || playerState.gold < goldCost}
              onClick={() => onUpgradeCity(city, 'gold')}
              title="Upgrade City Tax Hall (+12 base Gold/turn)"
              className="min-h-[34px] md:min-h-0 px-2.5 md:px-2 py-1 rounded-xs text-[11px] font-medium border border-[#594726] bg-[#141820] text-[#e8e1d1] hover:border-[#c59b49] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
            >
              +Gold ({goldCost}G)
            </button>
            <button
              type="button"
              disabled={isAiTurn || playerState.gold < defCost}
              onClick={() => onUpgradeCity(city, 'defense')}
              title="Reinforce City Walls (+25 Max HP, +30 HP & +14% Defense)"
              className="min-h-[34px] md:min-h-0 px-2.5 md:px-2 py-1 rounded-xs text-[11px] font-medium border border-[#594726] bg-[#141820] text-[#e8e1d1] hover:border-[#34d399] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
            >
              +Walls ({defCost}G)
            </button>
          </div>
        </div>

        {/* Center: Military Recruitment Grid + Civilian & Building Strip */}
        <div className="flex-1 min-w-0 flex flex-col gap-1.5">
          <div className={`grid gap-1.5 sm:gap-2 min-w-0 ${gridColsClass}`}>
            {militaryOptions.map((opt) => {
              const { blueprint: bp, sourceEra, unlocked, requiredTechName } = opt;

              if (!unlocked) {
                return (
                  <button
                    key={`locked-${sourceEra}-${bp.slot}-${bp.name}`}
                    type="button"
                    disabled={isAiTurn}
                    onClick={onOpenResearch}
                    title={`Research ${requiredTechName ?? 'Tech'} to unlock ${bp.name}`}
                    className="flex items-center gap-1.5 sm:gap-2 min-h-[44px] px-2 sm:px-2.5 py-1.5 rounded-xs border border-[#3a3122] bg-[#0e1118] text-left opacity-75 hover:opacity-100 hover:border-[#8c6b32] transition-all min-w-0 cursor-pointer"
                  >
                    <div className="hidden sm:flex w-[36px] h-[36px] rounded bg-[#0a0d13] border border-[#2d3542] items-center justify-center shrink-0">
                      <Lock className="w-4 h-4 text-[#b8a98a]" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-display text-[11px] sm:text-xs font-bold text-[#a89f8c] truncate">
                          {bp.name}
                        </span>
                        <Lock className="w-3 h-3 text-[#e2be73] sm:hidden shrink-0" />
                      </div>
                      <div className="text-[10px] text-[#e2be73] font-mono-num mt-0.5 truncate">
                        Needs {requiredTechName ?? 'Tech'}
                      </div>
                    </div>
                  </button>
                );
              }

              const hasResource = opt.hasStrategicResource !== false;
              const reqDef = opt.strategicReq ? RESOURCE_DEFS[opt.strategicReq.resource] : null;
              const affordable =
                hasResource && playerState.gold >= bp.cost && !isOccupied && !isAiTurn;
              return (
                <button
                  key={`${sourceEra}-${bp.slot}-${bp.name}`}
                  type="button"
                  disabled={!affordable}
                  onClick={() => onRecruitUnit(city, bp.slot, sourceEra)}
                  title={
                    !hasResource && reqDef && opt.strategicReq
                      ? `${bp.name} requires ${opt.strategicReq.amount} ${reqDef.name} deposit within your borders`
                      : reqDef && opt.strategicReq
                      ? `${bp.name} — ${bp.roleLabel} (Requires ${opt.strategicReq.amount} ${reqDef.name})`
                      : `${bp.name} — ${bp.roleLabel}`
                  }
                  className={`flex items-center gap-1.5 sm:gap-2 min-h-[44px] px-2 sm:px-2.5 py-1.5 rounded-xs border text-left transition-all min-w-0 ${
                    bp.isUnique
                      ? affordable
                        ? 'border-[#c59b49] bg-[#1e1a12] hover:border-[#f5d78e] hover:bg-[#272115] cursor-pointer'
                        : 'border-[#4a3b20] bg-[#14120e] opacity-55 cursor-not-allowed'
                      : affordable
                      ? 'border-[#6b532b] bg-[#151a23] hover:border-[#e2be73] hover:bg-[#1c2330] cursor-pointer'
                      : 'border-[#332c20] bg-[#10131a] opacity-55 cursor-not-allowed'
                  }`}
                >
                  <div className={bp.isUnique ? 'shrink-0' : 'hidden sm:block shrink-0'}>
                    <UnitPortraitCanvas
                      factionId={playerFaction}
                      era={sourceEra}
                      slot={bp.slot}
                      size={36}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-display text-[11px] sm:text-xs font-bold text-[#f3ecdd] truncate">
                        {bp.name}
                      </span>
                      <span className="font-mono-num text-[11px] sm:text-xs font-semibold text-[#e2be73] shrink-0">
                        {bp.cost}G
                      </span>
                    </div>
                    <div className="text-[10px] text-[#9ca3af] font-mono-num mt-0.5 truncate">
                      {!hasResource && reqDef && opt.strategicReq ? (
                        <span className="text-[#fca5a5] font-semibold">
                          Needs {opt.strategicReq.amount} {reqDef.shortLabel}
                        </span>
                      ) : (
                        <>
                          <span className="text-[#c59b49]">
                            {bp.isUnique ? '★' : `E${ERA_ROMAN[sourceEra]} `}
                            {slotTag(bp.slot)}
                          </span>
                          <span> · A{bp.attack}</span>
                          {reqDef && opt.strategicReq && (
                            <span className="hidden xl:inline text-[#d6cbb3]">
                              {' '}
                              · {opt.strategicReq.amount} {reqDef.shortLabel}
                            </span>
                          )}
                          <span className="hidden sm:inline"> · R{bp.range} · M{bp.move}</span>
                        </>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Civilians (Builder / Settler) & 1-Per-City Structure Strip */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            <span className="inline-flex items-center gap-1 text-[10px] font-display uppercase tracking-wider text-[#b8a98a] shrink-0">
              <span>Civilians:</span>
            </span>
            {civilianOptions.map((opt) => {
              const bp = opt.blueprint;
              const unlocked = opt.unlocked;
              const affordable = unlocked && playerState.gold >= bp.cost && !isOccupied && !isAiTurn;
              return (
                <button
                  key={`civ-${bp.slot}`}
                  type="button"
                  disabled={!affordable}
                  onClick={() => onRecruitUnit(city, bp.slot, opt.sourceEra)}
                  title={
                    unlocked
                      ? `${bp.name} — ${bp.roleLabel}`
                      : bp.slot === 'settler'
                      ? 'Cannot train Settlers while Empire is Very Unhappy (Happiness ≤ -10)'
                      : `${bp.name} requires ${opt.requiredTechName ?? 'Coastal City'}`
                  }
                  className={`inline-flex items-center gap-1.5 min-h-[28px] px-2 py-0.5 rounded-xs border text-[11px] transition-colors whitespace-nowrap shrink-0 ${
                    affordable
                      ? 'border-[#34d399]/60 bg-[#0e2019] text-[#d1fae5] hover:border-[#6ee7b7] cursor-pointer'
                      : 'border-[#2c3340] bg-[#101319] text-[#6b7280] cursor-not-allowed'
                  }`}
                >
                  <span className="font-display font-semibold">{bp.name}</span>
                  <span className="font-mono-num text-[#e2be73]">
                    {unlocked
                      ? `${bp.cost}G`
                      : bp.slot === 'settler'
                      ? 'Unhappy ≤-10'
                      : opt.requiredTechName ?? 'Locked'}
                  </span>
                </button>
              );
            })}

            <span className="h-3.5 w-px bg-[#4a3b20] mx-0.5 shrink-0" />

            <span className="inline-flex items-center gap-1 text-[10px] font-display uppercase tracking-wider text-[#b8a98a] shrink-0">
              <Hammer className="w-3 h-3 text-[#e2be73]" />
              <span>Building:</span>
            </span>

            {constructedBuilding ? (
              <div
                title={constructedBuilding.summary}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xs border border-[#34d399]/40 bg-[#0f1f1a] text-[11px] text-[#d1fae5] whitespace-nowrap"
              >
                <Check className="w-3 h-3 text-[#34d399] shrink-0" />
                <span className="font-display font-bold">{constructedBuilding.name}</span>
                <span className="text-[#9ca3af] hidden sm:inline">
                  — {constructedBuilding.summary}
                </span>
              </div>
            ) : unlockedBuildings.length > 0 ? (
              unlockedBuildings.map((b) => {
                const discountedCost = getCityBuildingOrCivilianCost(
                  b.cost,
                  city,
                  tradeRoutes,
                  playerState,
                  grid,
                  happinessSummary
                );
                const canBuild = !isAiTurn && playerState.gold >= discountedCost;
                return (
                  <button
                    key={b.id}
                    type="button"
                    disabled={!canBuild}
                    onClick={() => onConstructBuilding(city, b.id)}
                    title={b.summary}
                    className={`inline-flex items-center gap-1.5 min-h-[28px] px-2 py-0.5 rounded-xs border text-[11px] transition-colors whitespace-nowrap shrink-0 ${
                      b.uniqueFaction
                        ? canBuild
                          ? 'border-[#c59b49] bg-[#211b10] text-[#f4d791] hover:border-[#f5d78e] cursor-pointer'
                          : 'border-[#3e331f] bg-[#14120e] text-[#78716c] cursor-not-allowed'
                        : canBuild
                        ? 'border-[#594726] bg-[#141923] text-[#e8e1d1] hover:border-[#e2be73] cursor-pointer'
                        : 'border-[#2c3340] bg-[#101319] text-[#6b7280] cursor-not-allowed'
                    }`}
                  >
                    <span className="font-display font-semibold">{b.name}</span>
                    <span className="font-mono-num text-[#e2be73]">{discountedCost}G</span>
                  </button>
                );
              })
            ) : (
              <button
                type="button"
                onClick={onOpenResearch}
                className="text-[11px] text-[#9ca3af] hover:text-[#e2be73] cursor-pointer truncate"
              >
                Unlock Market, Library &amp; Unique Sanctums in Tech Tree
              </button>
            )}

            {ascensionUnlocked && (
              <>
                <span className="h-3.5 w-px bg-[#4a3b20] mx-0.5 shrink-0" />
                {playerState.ascensionCompleted ? (
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xs border border-[#38bdf8] bg-[#0f2433] text-[11px] text-[#bae6fd] whitespace-nowrap shrink-0">
                    <Sparkles className="w-3 h-3 text-[#7dd3fc]" />
                    <span className="font-display font-bold">Ascension Monument Complete</span>
                  </div>
                ) : isMonumentHere ? (
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xs border border-[#38bdf8] bg-[#102233] text-[11px] text-[#bae6fd] whitespace-nowrap shrink-0">
                    <Sparkles className="w-3 h-3 text-[#7dd3fc]" />
                    <span className="font-display font-bold">
                      Ascension Monument ({playerState.ascensionProgress}/{ASCENSION_SCIENCE_COST} Sci)
                    </span>
                  </div>
                ) : playerState.ascensionCityId ? (
                  <span className="text-[11px] font-mono-num text-[#7dd3fc] whitespace-nowrap shrink-0">
                    Ascension: {playerState.ascensionProgress}/{ASCENSION_SCIENCE_COST} Sci
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={!canStartMonument}
                    onClick={() => onStartAscensionMonument(city)}
                    title={`Commission Arcane Ascension Monument (${ASCENSION_GOLD_COST}G + ${ASCENSION_SCIENCE_COST} Science) for Science Victory`}
                    className={`inline-flex items-center gap-1.5 min-h-[28px] px-2.5 py-0.5 rounded-xs border text-[11px] transition-all whitespace-nowrap shrink-0 ${
                      canStartMonument
                        ? 'border-[#38bdf8] bg-gradient-to-b from-[#163149] to-[#102233] text-[#e0f2fe] hover:border-[#f5d78e] shadow-[0_0_12px_rgba(56,189,248,0.28)] cursor-pointer'
                        : 'border-[#2c3340] bg-[#101319] text-[#6b7280] cursor-not-allowed'
                    }`}
                  >
                    <Sparkles className="w-3 h-3 text-[#38bdf8] shrink-0" />
                    <span className="font-display font-bold">Arcane Ascension Monument</span>
                    <span className="font-mono-num text-[#f4d791]">{ASCENSION_GOLD_COST}G+{ASCENSION_SCIENCE_COST}S</span>
                  </button>
                )}
              </>
            )}

            {(city.activeWonder || onOpenWonders) && (
              <>
                <span className="h-3.5 w-px bg-[#4a3b20] mx-0.5 shrink-0" />
                {city.activeWonder && activeWonderDef ? (
                  <button
                    type="button"
                    onClick={onOpenWonders}
                    title={`Constructing ${activeWonderDef.name} (${city.activeWonder.turnsDone}/${city.activeWonder.turnsRequired} turns)`}
                    className="inline-flex items-center gap-1.5 min-h-[28px] px-2.5 py-0.5 rounded-xs border border-[#e2be73] bg-[#241c0d] text-[11px] text-[#f5d78e] hover:brightness-115 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Landmark className="w-3 h-3 text-[#f5d78e] shrink-0" />
                    <span className="font-display font-bold">{activeWonderDef.name}</span>
                    <span className="font-mono-num text-[#fcd34d]">
                      {city.activeWonder.turnsDone}/{city.activeWonder.turnsRequired}t
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={isAiTurn}
                    onClick={onOpenWonders}
                    title="Commission a global World Wonder in this city"
                    className="inline-flex items-center gap-1.5 min-h-[28px] px-2 py-0.5 rounded-xs border border-[#6b532b] bg-[#171920] text-[11px] font-display font-semibold text-[#e2be73] hover:border-[#f5d78e] hover:text-[#fef3c7] disabled:opacity-45 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Landmark className="w-3 h-3 text-[#e2be73] shrink-0" />
                    <span>World Wonders</span>
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        {isOccupied && (
          <span className="hidden 2xl:block text-[11px] text-[#b8a98a] max-w-[112px]">
            Move garrison off city hex to recruit.
          </span>
        )}
      </div>
    );
  };

  const renderOverview = () => {
    if (selectedTile && selectedTileVisibility === 'unexplored') {
      return (
        <div className="flex items-center justify-between gap-3 sm:gap-5 w-full min-w-0">
          <div className="min-w-0">
            <h3 className="font-display text-xs sm:text-sm font-bold text-[#cbd5e1]">
              Unexplored Mist
            </h3>
            <p className="text-[11px] sm:text-xs text-[#9ca3af] mt-0.5">
              Move units or expand cities to scout this shrouded region.
            </p>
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
    }

    const activeRift = selectedTile
      ? (rifts ?? []).find((r) => r.hp > 0 && r.col === selectedTile.col && r.row === selectedTile.row) ?? null
      : null;
    const tileWonder = selectedTile?.wonderId ? WONDER_BY_ID[selectedTile.wonderId] : null;
    const terrainLabel = selectedTile
      ? selectedTile.hasBridge
        ? 'Stone Bridge'
        : selectedTile.terrain.charAt(0).toUpperCase() + selectedTile.terrain.slice(1)
      : 'War Map';
    const defBonus = selectedTile ? getTerrainDefenseBonus(selectedTile.terrain) : 0;
    const defPct = selectedTile ? getTerrainDefensePct(selectedTile.terrain) : 0;
    const defPctLabel = defPct > 0 ? `+${defPct}%` : `${defPct}%`;
    const improvementInfo = selectedTile?.improvement
      ? selectedTile.improvement === 'farm'
        ? 'Farm (+3 Food, +1 Gold)'
        : selectedTile.improvement === 'mine'
        ? 'Mine (+3 Prod, +3 Gold)'
        : 'Mana Shrine (+3 Science, +1 Gold)'
      : null;
    const tileResourceDef = selectedTile?.resource ? RESOURCE_DEFS[selectedTile.resource] : null;
    const tileYields = selectedTile ? getTileYields(selectedTile) : null;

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
                  · Pop {selectedCity.population ?? 1} ·{' '}
                  {selectedCity.owner ? FACTIONS[selectedCity.owner].name : 'Neutral Fortress'}
                </span>
                {tileWonder && (
                  <span className="text-[11px] sm:text-xs font-semibold text-[#f5d78e]">
                    · Wonder: {tileWonder.name}
                  </span>
                )}
              </div>
              <p className="text-[11px] sm:text-xs text-[#9ca3af] font-mono-num mt-0.5 sm:mt-1">
                Fortress HP {selectedCity.hp}/{selectedCity.maxHp} · Defense Bonus +{defBonus}
              </p>
            </>
          ) : activeRift ? (
            <>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-display text-xs sm:text-sm font-bold text-[#e9d5ff]">
                  Abyssal Rift Portal
                </h3>
                <span className="text-[11px] sm:text-xs font-semibold text-[#f87171]">
                  · Spawns Void Demons · {terrainLabel}
                </span>
              </div>
              <p className="text-[11px] sm:text-xs text-[#d6cbb3] font-mono-num mt-0.5 sm:mt-1">
                Portal HP {activeRift.hp}/{activeRift.maxHp} · Def {activeRift.defense} · Seal Bounty: +{RIFT_DESTROY_GOLD}G, +{RIFT_DESTROY_SCIENCE}S, +{RIFT_DESTROY_SCORE} Score
              </p>
            </>
          ) : (
            <>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-display text-xs sm:text-sm font-bold text-[#f3ecdd]">
                  {terrainLabel}
                </h3>
                {tileResourceDef && (
                  <span
                    title={tileResourceDef.description}
                    className="text-[11px] sm:text-xs font-semibold"
                    style={{ color: tileResourceDef.color }}
                  >
                    · {tileResourceDef.name} (
                    {tileResourceDef.category === 'luxury' ? '+4 Happiness' : 'Strategic'})
                  </span>
                )}
                {tileWonder && (
                  <span className="text-[11px] sm:text-xs font-semibold text-[#f5d78e]">
                    · World Wonder: {tileWonder.name} ({tileWonder.effectsSummary[0]})
                  </span>
                )}
                {improvementInfo && (
                  <span className="text-[11px] sm:text-xs font-medium text-[#6ee7b7]">
                    · {improvementInfo}
                  </span>
                )}
                {selectedTile?.hasRuin && (
                  <span className="text-[11px] sm:text-xs font-semibold text-[#7dd3fc]">
                    · Ancient Ruins (Step onto hex for a discovery)
                  </span>
                )}
                {selectedTile?.rogueCamp && (
                  <span className="text-[11px] sm:text-xs font-semibold text-[#f87171]">
                    · Rogue Encampment (Clear for +50 Gold)
                  </span>
                )}
                {selectedTile?.owner && (
                  <span
                    className="text-[11px] sm:text-xs font-medium"
                    style={{ color: FACTIONS[selectedTile.owner].colorGlow }}
                  >
                    · {FACTIONS[selectedTile.owner].name} Territory
                  </span>
                )}
              </div>
              <p className="text-[11px] sm:text-xs text-[#9ca3af] font-mono-num mt-0.5">
                {selectedTile && tileYields ? (
                  <>
                    Yields {tileYields.food}F · {tileYields.production}P · {tileYields.gold}G · {tileYields.science}S
                    {' · '}Def {defPctLabel}
                    {defBonus > 0 ? ` (+${defBonus})` : ''}
                  </>
                ) : (
                  <>
                    <span className="hidden md:inline font-sans">
                      Select a unit to command or click a friendly city to open City View.
                    </span>
                    <span className="md:hidden font-sans">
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
    <footer className="relative min-h-[76px] md:min-h-[96px] w-full shrink-0 iron-panel border-x-0 border-b-0 border-t-2 border-t-[#785e30] px-2.5 py-2 md:py-1.5 md:px-5 flex items-center justify-between gap-2 md:gap-4 z-20 select-none">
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

      {/* Right Zone: Unit/Action Utilities & Smart Next-Turn Medallion */}
      <div className="flex flex-col-reverse sm:flex-row items-center justify-center gap-1.5 sm:gap-2.5 md:gap-3 pl-2 md:pl-4 border-l border-[#4a3b20] shrink-0">
        {!isAiTurn && (smartTurnAction.kind === 'choose_production' || smartTurnAction.kind === 'unit_orders') && (
          <div className="flex items-center gap-1.5">
            {readyUnitsCount > 0 && smartTurnAction.kind === 'unit_orders' && (
              <button
                type="button"
                onClick={onCycleReadyUnit}
                title="Focus Next Idle Unit"
                className="hidden sm:inline-flex items-center justify-center gap-1 min-h-[34px] px-2.5 py-1 rounded-xs border border-[#6b532b] bg-[#151a23] text-[11px] font-semibold text-[#e2be73] hover:border-[#f2d28a] transition-colors cursor-pointer whitespace-nowrap"
              >
                <SkipForward className="w-3 h-3 shrink-0" />
                <span className="font-mono-num">{readyUnitsCount} Idle</span>
              </button>
            )}
            <button
              type="button"
              onClick={onSkipSmartAction}
              title={
                smartTurnAction.kind === 'choose_production'
                  ? 'Dismiss this city production prompt for this turn'
                  : 'Skip orders for the current unit this turn'
              }
              className="inline-flex items-center justify-center min-h-[34px] px-2.5 py-1 rounded-xs border border-[#4a3b20] bg-[#12161e] text-[11px] font-medium text-[#b8a98a] hover:border-[#c59b49] hover:text-[#f3ecdd] transition-colors cursor-pointer whitespace-nowrap"
            >
              Skip
            </button>
          </div>
        )}

        {/* Circular Ornate Smart Action / Next Turn Medallion */}
        <div className="relative -mt-3 sm:-mt-4 md:-mt-6 flex items-center justify-center">
          <button
            type="button"
            disabled={isAiTurn}
            onClick={onSmartTurnAction}
            title={isAiTurn ? `${activeAiName ?? 'Rival'} is acting...` : smartTurnAction.tooltip}
            aria-label={
              isAiTurn
                ? `${activeAiName ?? 'Rival'} is acting`
                : `${smartTurnAction.labelTop} ${smartTurnAction.labelBottom}`
            }
            className={`w-[68px] h-[68px] sm:w-[80px] sm:h-[80px] md:w-[94px] md:h-[94px] rounded-full end-turn-medallion flex flex-col items-center justify-center text-center transition-all duration-150 shrink-0 px-1 ${
              isAiTurn
                ? 'opacity-70 cursor-wait'
                : smartTurnAction.kind === 'choose_research'
                ? '!border-[#38bdf8] shadow-[inset_0_0_0_3px_#101e2b,0_0_24px_rgba(56,189,248,0.42)] active:scale-95 cursor-pointer'
                : smartTurnAction.kind === 'choose_production'
                ? '!border-[#fbbf24] shadow-[inset_0_0_0_3px_#241b0d,0_0_24px_rgba(251,191,36,0.4)] active:scale-95 cursor-pointer'
                : smartTurnAction.kind === 'choose_doctrine'
                ? '!border-[#f5d78e] shadow-[inset_0_0_0_3px_#231b0e,0_0_24px_rgba(245,215,142,0.45)] active:scale-95 cursor-pointer'
                : smartTurnAction.kind === 'unit_orders'
                ? '!border-[#34d399] shadow-[inset_0_0_0_3px_#0e2119,0_0_22px_rgba(52,211,153,0.38)] active:scale-95 cursor-pointer'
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
                {smartTurnAction.kind === 'choose_research' ? (
                  <FlaskConical className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#7dd3fc] mb-0.5 shrink-0" />
                ) : smartTurnAction.kind === 'choose_production' ? (
                  <Hammer className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#fbbf24] mb-0.5 shrink-0" />
                ) : smartTurnAction.kind === 'choose_doctrine' ? (
                  <Crown className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#f5d78e] mb-0.5 shrink-0" />
                ) : smartTurnAction.kind === 'unit_orders' ? (
                  <Crosshair className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#6ee7b7] mb-0.5 shrink-0" />
                ) : (
                  <Hourglass className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#f4d791] mb-0.5 shrink-0" />
                )}
                <span
                  className={`font-display text-[9px] sm:text-[10px] md:text-[11px] font-extrabold tracking-[0.08em] leading-tight drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)] whitespace-nowrap ${
                    smartTurnAction.kind === 'choose_research'
                      ? 'text-[#bae6fd]'
                      : smartTurnAction.kind === 'choose_production'
                      ? 'text-[#fde68a]'
                      : smartTurnAction.kind === 'choose_doctrine'
                      ? 'text-[#fef3c7]'
                      : smartTurnAction.kind === 'unit_orders'
                      ? 'text-[#a7f3d0]'
                      : 'text-[#f4d791]'
                  }`}
                >
                  {smartTurnAction.labelTop}
                </span>
                <span
                  className={`font-display text-[9.5px] sm:text-[10.5px] md:text-[11.5px] font-extrabold tracking-[0.08em] leading-tight drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)] whitespace-nowrap ${
                    smartTurnAction.kind === 'choose_research'
                      ? 'text-[#7dd3fc]'
                      : smartTurnAction.kind === 'choose_production'
                      ? 'text-[#fbbf24]'
                      : smartTurnAction.kind === 'choose_doctrine'
                      ? 'text-[#f5d78e]'
                      : smartTurnAction.kind === 'unit_orders'
                      ? 'text-[#34d399]'
                      : 'text-[#f4d791]'
                  }`}
                >
                  {smartTurnAction.labelBottom}
                </span>
              </>
            )}
          </button>
        </div>
      </div>
    </footer>
  );
}
