import { useMemo } from 'react';
import {
  Building2,
  CheckCircle2,
  Coins,
  FlaskConical,
  Hammer,
  Landmark,
  Lock,
  MapPin,
  RotateCcw,
  Sparkles,
  Sprout,
  Unlock,
  Users,
  X,
} from 'lucide-react';
import { CITY_BUILDINGS } from '../data/techTreeData';
import { WONDER_BY_ID, WORLD_WONDERS } from '../data/wonders';
import {
  BuyableTileOption,
  getBuyableTilesForCity,
  getTileYields,
  isCityOccupiedUnpacified,
  resolveCityWorkedTilesFromGrid,
  RESOURCE_DEFS,
} from '../game/citySystem';
import {
  canCityBuildWonder,
  FactionHappinessSummary,
  FactionResourceSummary,
  getCityCourthouseCost,
  getCityOutput,
  WorldState,
} from '../game/engine';
import { FACTIONS } from '../game/factions';
import { GRID_COLS, GRID_ROWS, hexDistance, hexKey, hexToPixel, TILT_Y } from '../game/hexMath';
import {
  CityData,
  CityFocus,
  CompletedWonderRecord,
  FactionId,
  FactionState,
  HexTile,
  TradeRoute,
  WonderId,
} from '../game/types';

interface CityViewModalProps {
  city: CityData;
  grid: HexTile[][];
  allCities: CityData[];
  playerFaction: FactionId;
  playerState: FactionState;
  tradeRoutes: TradeRoute[];
  wonders: CompletedWonderRecord[];
  happinessSummary: FactionHappinessSummary;
  resourceSummary: FactionResourceSummary;
  isAiTurn: boolean;
  onToggleCitizenLock: (city: CityData, col: number, row: number) => void;
  onResetCitizenLocks: (city: CityData) => void;
  onChangeCityFocus: (city: CityData, focus: CityFocus) => void;
  onBuyTile: (city: CityData, col: number, row: number) => void;
  onBuildWonder?: (cityId: string, wonderId: WonderId) => void;
  onBuildCourthouse?: (city: CityData) => void;
  onOpenWonders?: () => void;
  onClose: () => void;
}

const FOCUS_OPTIONS: { id: CityFocus; label: string; hint: string }[] = [
  { id: 'balanced', label: 'Balanced', hint: 'Prioritizes overall Food, Production, Gold & Science' },
  { id: 'food', label: 'Food', hint: 'Maximizes Food for rapid Population growth' },
  { id: 'production', label: 'Production', hint: 'Maximizes Production for faster discounts & repairs' },
  { id: 'gold', label: 'Gold', hint: 'Maximizes Gold income for treasury & rush-buying' },
  { id: 'science', label: 'Science', hint: 'Maximizes Mana & Science research output' },
];

const TERRAIN_COLORS: Record<HexTile['terrain'], { fill: string; stroke: string; label: string }> = {
  plains: { fill: '#2a3423', stroke: '#4d5c3e', label: 'Plains' },
  forest: { fill: '#182b20', stroke: '#2f573d', label: 'Forest' },
  mountain: { fill: '#2c303a', stroke: '#525a6b', label: 'Mountain' },
  marsh: { fill: '#1b2a2d', stroke: '#355459', label: 'Marsh' },
  water: { fill: '#122436', stroke: '#26496b', label: 'Water' },
  city: { fill: '#352a18', stroke: '#e2be73', label: 'City' },
};

const HEX_R_LOCAL = 42;

function getLocalHexPolygonPoints(cx: number, cy: number, radius: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 180) * (60 * i - 30);
    const px = cx + radius * Math.cos(angle);
    const py = cy + radius * Math.sin(angle) * TILT_Y;
    pts.push(`${px.toFixed(1)},${py.toFixed(1)}`);
  }
  return pts.join(' ');
}

export function CityViewModal({
  city,
  grid,
  allCities,
  playerFaction,
  playerState,
  tradeRoutes,
  wonders,
  happinessSummary,
  resourceSummary,
  isAiTurn,
  onToggleCitizenLock,
  onResetCitizenLocks,
  onChangeCityFocus,
  onBuyTile,
  onBuildWonder,
  onBuildCourthouse,
  onOpenWonders,
  onClose,
}: CityViewModalProps) {
  const workedState = useMemo(() => resolveCityWorkedTilesFromGrid(grid, city), [grid, city]);
  const workedSet = useMemo(() => new Set(workedState.workedKeys), [workedState.workedKeys]);
  const lockedSet = useMemo(() => new Set(workedState.lockedKeys), [workedState.lockedKeys]);

  const buyableList = useMemo(
    () =>
      getBuyableTilesForCity(
        {
          grid,
          cities: allCities,
          factions: { [playerFaction]: playerState },
        } as Parameters<typeof getBuyableTilesForCity>[0],
        city
      ),
    [grid, allCities, playerFaction, playerState, city]
  );

  const buyableMap = useMemo(() => {
    const m = new Map<string, BuyableTileOption>();
    for (const b of buyableList) {
      m.set(hexKey(b.tile.col, b.tile.row), b);
    }
    return m;
  }, [buyableList]);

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

  const pop = city.population ?? 1;
  const food = city.food ?? 0;
  const foodNeeded = city.foodNeeded ?? 12;
  const foodPct = Math.min(100, Math.round((food / Math.max(1, foodNeeded)) * 100));
  const turnsToGrow = cityOut.food > 0 ? Math.max(1, Math.ceil((foodNeeded - food) / cityOut.food)) : null;
  const currentFocus: CityFocus = city.cityFocus ?? 'balanced';
  const buildingDef = city.building ? CITY_BUILDINGS[city.building] : null;
  const isOccupiedAnnexed = isCityOccupiedUnpacified(city, playerFaction);
  const courthouseCost = isOccupiedAnnexed
    ? getCityCourthouseCost(city, tradeRoutes, playerState, grid, happinessSummary)
    : 0;

  // Build local hex grid centered around city within distance <= 2 (or owned/buyable dist 3)
  const centerPx = hexToPixel(city.col, city.row);
  const localScale = HEX_R_LOCAL / 42;
  const localHexes = useMemo(() => {
    const items: {
      tile: HexTile;
      lx: number;
      ly: number;
      dist: number;
      key: string;
    }[] = [];
    for (let r = 0; r < GRID_ROWS; r++) {
      for (let c = 0; c < GRID_COLS; c++) {
        const dist = hexDistance({ col: c, row: r }, city);
        if (dist > 3) continue;
        const tile = grid[r][c];
        const k = hexKey(c, r);
        const ownedByCity = tile.owner === city.owner && (!tile.ownerCityId || tile.ownerCityId === city.id);
        if (dist === 3 && !ownedByCity && !buyableMap.has(k)) continue;
        const px = hexToPixel(c, r);
        items.push({
          tile,
          lx: (px.x - centerPx.x) * localScale * 1.16,
          ly: (px.y - centerPx.y) * localScale * 1.16,
          dist,
          key: k,
        });
      }
    }
    return items;
  }, [grid, city, centerPx.x, centerPx.y, localScale, buyableMap]);

  const cityResourceTiles = useMemo(() => {
    return localHexes
      .map((item) => item.tile)
      .filter((t) => t.owner === city.owner && (!t.ownerCityId || t.ownerCityId === city.id) && Boolean(t.resource));
  }, [localHexes, city.owner, city.id]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/75 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="iron-panel w-full max-w-5xl max-h-[92vh] flex flex-col rounded-xs border-2 border-[#785e30] shadow-[0_24px_64px_rgba(0,0,0,0.85)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-[#4a3b20] bg-[#10141c]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xs border border-[#c59b49] bg-[#1e180f] flex items-center justify-center shrink-0">
              <Building2 className="w-4 h-4 text-[#e2be73]" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="font-display text-sm sm:text-base font-bold tracking-wide text-[#f3ecdd] truncate">
                  {city.name}
                </h2>
                <span className="font-mono-num text-xs font-semibold text-[#6ee7b7]">
                  Pop {pop}
                </span>
                <span className="text-[#6b7280]" aria-hidden="true">·</span>
                <span className="text-xs text-[#b8a98a] truncate">
                  {FACTIONS[playerFaction].name}
                </span>
                {happinessSummary.isGoldenAge && (
                  <>
                    <span className="text-[#6b7280]" aria-hidden="true">·</span>
                    <span className="text-xs font-semibold text-[#fbbf24] inline-flex items-center gap-1">
                      <Sparkles className="w-3.5 h-3.5" />
                      Golden Age (+20% Gold &amp; Prod)
                    </span>
                  </>
                )}
                {happinessSummary.isUnhappy && (
                  <>
                    <span className="text-[#6b7280]" aria-hidden="true">·</span>
                    <span
                      className={`text-xs font-semibold ${
                        happinessSummary.unhappyTier === 3
                          ? 'text-[#f87171]'
                          : happinessSummary.unhappyTier === 2
                          ? 'text-[#fb923c]'
                          : 'text-[#facc15]'
                      }`}
                    >
                      {happinessSummary.unhappyLabel}
                    </span>
                  </>
                )}
                {isOccupiedAnnexed && onBuildCourthouse && (
                  <button
                    type="button"
                    disabled={isAiTurn || playerState.gold < courthouseCost}
                    onClick={() => onBuildCourthouse(city)}
                    title="Construct a Courthouse to eliminate occupied city unhappiness (-5 -> -3 city, -1.34 -> -1/pop)"
                    className={`ml-1 px-2 py-0.5 rounded-xs border text-[11px] font-semibold transition-colors ${
                      !isAiTurn && playerState.gold >= courthouseCost
                        ? 'border-[#fbbf24] bg-[#2a210f] text-[#fde68a] hover:brightness-115 cursor-pointer'
                        : 'border-[#3a3122] bg-[#14171f] text-[#6b7280] cursor-not-allowed'
                    }`}
                  >
                    Build Courthouse ({courthouseCost}G)
                  </button>
                )}
              </div>
              <p className="text-[11px] sm:text-xs text-[#9ca3af] truncate">
                Click owned tiles to assign or pin Citizens ({workedState.workedKeys.length}/{pop} working) · Click adjacent dashed hexes to Buy Tiles
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="hidden sm:flex items-center gap-1.5 text-xs font-mono-num text-[#e2be73]">
              <Coins className="w-3.5 h-3.5" />
              <span>{playerState.gold}G Treasury</span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close City Management"
              className="inline-flex items-center justify-center min-w-[36px] min-h-[36px] px-2.5 py-1.5 rounded-xs border border-[#594726] bg-[#141820] text-[#d6cbb3] hover:border-[#e2be73] hover:text-white transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body: Left Hex Citizen Grid + Right Yield & Focus Controls */}
        <div className="flex-1 min-h-0 overflow-y-auto grid grid-cols-1 lg:grid-cols-12">
          {/* Left: Interactive Surrounding Hexes */}
          <div className="lg:col-span-7 p-3 sm:p-4 bg-[#090c11] border-b lg:border-b-0 lg:border-r border-[#3b301c] flex flex-col justify-between gap-3">
            <div className="relative w-full aspect-[16/11] min-h-[290px] sm:min-h-[360px] rounded-xs border border-[#2f2718] bg-[radial-gradient(circle_at_center,#141b26_0%,#080b10_75%)] overflow-hidden flex items-center justify-center">
              <svg
                viewBox="-230 -165 460 330"
                className="w-full h-full select-none"
                role="img"
                aria-label={`${city.name} surrounding territory hexes`}
              >
                {localHexes.map((item) => {
                  const { tile, lx, ly, key } = item;
                  const isCenter = tile.col === city.col && tile.row === city.row;
                  const isOwnedHere =
                    tile.owner === city.owner && (!tile.ownerCityId || tile.ownerCityId === city.id);
                  const isForeign = Boolean(tile.owner && !isOwnedHere);
                  const isWorked = workedSet.has(key);
                  const isLocked = lockedSet.has(key);
                  const buyOpt = buyableMap.get(key);
                  const canAffordBuy = Boolean(buyOpt && playerState.gold >= buyOpt.cost && !isAiTurn);
                  const yields = getTileYields(tile);
                  const tc = TERRAIN_COLORS[tile.terrain];
                  const resDef = tile.resource ? RESOURCE_DEFS[tile.resource] : null;

                  const strokeColor = isCenter
                    ? '#f5d78e'
                    : isLocked
                    ? '#fbbf24'
                    : isWorked
                    ? '#34d399'
                    : buyOpt
                    ? canAffordBuy
                      ? '#e2be73'
                      : '#785e30'
                    : isOwnedHere
                    ? '#526075'
                    : '#252c38';

                  const strokeWidth = isCenter || isLocked || isWorked ? 2.4 : buyOpt ? 1.8 : 1.1;
                  const isClickable = !isAiTurn && !isCenter && (isOwnedHere || canAffordBuy);

                  return (
                    <g
                      key={key}
                      transform={`translate(${lx.toFixed(1)}, ${ly.toFixed(1)})`}
                      className={isClickable ? 'cursor-pointer group' : 'cursor-default'}
                      onClick={() => {
                        if (isAiTurn || isCenter) return;
                        if (isOwnedHere) {
                          onToggleCitizenLock(city, tile.col, tile.row);
                        } else if (canAffordBuy) {
                          onBuyTile(city, tile.col, tile.row);
                        }
                      }}
                    >
                      <polygon
                        points={getLocalHexPolygonPoints(0, 0, HEX_R_LOCAL * 0.94)}
                        fill={tc.fill}
                        fillOpacity={isForeign ? 0.35 : isOwnedHere || isCenter ? 0.96 : 0.65}
                        stroke={strokeColor}
                        strokeWidth={strokeWidth}
                        strokeDasharray={buyOpt ? '4 3' : undefined}
                      />

                      {/* Subtle worked glow */}
                      {(isWorked || isCenter) && (
                        <polygon
                          points={getLocalHexPolygonPoints(0, 0, HEX_R_LOCAL * 0.85)}
                          fill="none"
                          stroke={isCenter ? '#f5d78e' : isLocked ? '#fbbf24' : '#34d399'}
                          strokeOpacity={0.35}
                          strokeWidth={1.2}
                        />
                      )}

                      {/* Terrain & Improvement Label */}
                      <text
                        x="0"
                        y="-16"
                        textAnchor="middle"
                        className="font-display text-[8.5px] font-bold fill-[#e5dec9] pointer-events-none"
                      >
                        {isCenter ? 'CITY' : tc.label.toUpperCase()}
                      </text>

                      {/* Resource or Improvement Tag */}
                      {resDef ? (
                        <text
                          x="0"
                          y="-5"
                          textAnchor="middle"
                          fill={resDef.glowColor}
                          className="text-[8.5px] font-bold pointer-events-none"
                        >
                          {resDef.shortLabel}
                          {tile.improvement ? ' ★' : ''}
                        </text>
                      ) : tile.improvement ? (
                        <text
                          x="0"
                          y="-5"
                          textAnchor="middle"
                          className="text-[8px] font-semibold fill-[#6ee7b7] pointer-events-none"
                        >
                          {tile.improvement === 'farm'
                            ? 'Farm'
                            : tile.improvement === 'mine'
                            ? 'Mine'
                            : 'Mana Shrine'}
                        </text>
                      ) : null}

                      {/* Tile Yields Row */}
                      <text
                        x="0"
                        y="7"
                        textAnchor="middle"
                        className="font-mono-num text-[8.5px] font-bold fill-[#f3ecdd] pointer-events-none"
                      >
                        {[
                          yields.food > 0 ? `${yields.food}F` : '',
                          yields.production > 0 ? `${yields.production}P` : '',
                          yields.gold > 0 ? `${yields.gold}G` : '',
                          yields.science > 0 ? `${yields.science}S` : '',
                        ]
                          .filter(Boolean)
                          .join(' ')}
                      </text>

                      {/* Bottom Status Badge inside hex */}
                      {isCenter ? (
                        <text
                          x="0"
                          y="19"
                          textAnchor="middle"
                          className="text-[7.5px] font-bold fill-[#f5d78e] pointer-events-none"
                        >
                          FREE WORKED
                        </text>
                      ) : isWorked ? (
                        <g transform="translate(0, 17)">
                          <rect
                            x="-22"
                            y="-6.5"
                            width="44"
                            height="12"
                            rx="2"
                            fill={isLocked ? '#332208' : '#0b291e'}
                            stroke={isLocked ? '#fbbf24' : '#34d399'}
                            strokeWidth="0.9"
                          />
                          <text
                            x="0"
                            y="2"
                            textAnchor="middle"
                            fill={isLocked ? '#fde68a' : '#6ee7b7'}
                            className="font-mono-num text-[7.5px] font-bold pointer-events-none"
                          >
                            {isLocked ? 'PINNED' : 'WORKED'}
                          </text>
                        </g>
                      ) : buyOpt ? (
                        <g transform="translate(0, 17)">
                          <rect
                            x="-23"
                            y="-6.5"
                            width="46"
                            height="12"
                            rx="2"
                            fill="#1d160b"
                            stroke={canAffordBuy ? '#e2be73' : '#594726'}
                            strokeWidth="0.9"
                          />
                          <text
                            x="0"
                            y="2"
                            textAnchor="middle"
                            fill={canAffordBuy ? '#f5d78e' : '#9ca3af'}
                            className="font-mono-num text-[7.5px] font-bold pointer-events-none"
                          >
                            BUY {buyOpt.cost}G
                          </text>
                        </g>
                      ) : isOwnedHere ? (
                        <text
                          x="0"
                          y="19"
                          textAnchor="middle"
                          className="text-[7px] font-medium fill-[#94a3b8] pointer-events-none"
                        >
                          IDLE · ASSIGN
                        </text>
                      ) : isForeign ? (
                        <text
                          x="0"
                          y="19"
                          textAnchor="middle"
                          className="text-[7px] fill-[#64748b] pointer-events-none"
                        >
                          RIVAL
                        </text>
                      ) : null}
                    </g>
                  );
                })}
              </svg>
            </div>

            {/* Legend Row */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#9ca3af] px-1">
              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs border border-[#34d399] bg-[#0b291e]" />
                  <span>Auto-Worked</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs border border-[#fbbf24] bg-[#332208]" />
                  <span>Pinned Citizen</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs border border-dashed border-[#e2be73] bg-[#1d160b]" />
                  <span>Buyable Tile</span>
                </span>
              </div>
              <span className="font-mono-num text-[#cbd5e1]">
                F=Food · P=Prod · G=Gold · S=Science
              </span>
            </div>
          </div>

          {/* Right Sidebar: Yields, Focus, Buy Tile List & Resources */}
          <div className="lg:col-span-5 p-3.5 sm:p-4 flex flex-col gap-3.5 bg-[#0e1219]">
            {/* City Output Summary Grid */}
            <div className="filigree-inset p-3 rounded-xs">
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="font-display text-xs font-bold uppercase tracking-wider text-[#e2be73]">
                  City Output Per Turn
                </span>
                {buildingDef && (
                  <span className="text-[11px] text-[#6ee7b7] truncate">
                    {buildingDef.name}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-2">
                <div className="px-2.5 py-2 rounded-xs border border-[#2a3b33] bg-[#0b1512]">
                  <div className="flex items-center gap-1.5 text-[11px] text-[#9ca3af]">
                    <Sprout className="w-3.5 h-3.5 text-[#34d399]" />
                    <span>Food</span>
                  </div>
                  <div className="font-mono-num text-sm font-bold text-[#6ee7b7] mt-0.5">
                    +{cityOut.food}/t
                  </div>
                </div>

                <div className="px-2.5 py-2 rounded-xs border border-[#42341c] bg-[#17130c]">
                  <div className="flex items-center gap-1.5 text-[11px] text-[#9ca3af]">
                    <Hammer className="w-3.5 h-3.5 text-[#fbbf24]" />
                    <span>Production</span>
                  </div>
                  <div className="font-mono-num text-sm font-bold text-[#fcd34d] mt-0.5">
                    +{cityOut.production}/t
                  </div>
                </div>

                <div className="px-2.5 py-2 rounded-xs border border-[#4a3b20] bg-[#16120b]">
                  <div className="flex items-center gap-1.5 text-[11px] text-[#9ca3af]">
                    <Coins className="w-3.5 h-3.5 text-[#e2be73]" />
                    <span>Gold</span>
                  </div>
                  <div className="font-mono-num text-sm font-bold text-[#f4d791] mt-0.5">
                    +{cityOut.gold}/t
                  </div>
                </div>

                <div className="px-2.5 py-2 rounded-xs border border-[#273d52] bg-[#0d1620]">
                  <div className="flex items-center gap-1.5 text-[11px] text-[#9ca3af]">
                    <FlaskConical className="w-3.5 h-3.5 text-[#38bdf8]" />
                    <span>Science</span>
                  </div>
                  <div className="font-mono-num text-sm font-bold text-[#7dd3fc] mt-0.5">
                    +{cityOut.science}/t
                  </div>
                </div>
              </div>

              {/* Population Growth Bar */}
              <div className="mt-2.5 pt-2.5 border-t border-[#2d261a]">
                <div className="flex items-center justify-between text-[11px] mb-1">
                  <span className="text-[#d6cbb3]">Population Growth</span>
                  <span className="font-mono-num text-[#6ee7b7]">
                    {food}/{foodNeeded} Food {turnsToGrow ? `(${turnsToGrow}t)` : ''}
                  </span>
                </div>
                <div className="h-2 w-full rounded-xs bg-[#090c11] border border-[#2d261a] overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-[#059669] to-[#34d399] transition-all"
                    style={{ width: `${foodPct}%` }}
                  />
                </div>
                <p className="text-[11px] text-[#9ca3af] mt-1.5">
                  Production discounts Gold recruitment/building costs by up to 45% and repairs walls (+{Math.ceil(cityOut.production * 0.5)} HP/t).
                </p>
              </div>
            </div>

            {/* Citizen Focus & Allocation */}
            <div className="filigree-inset p-3 rounded-xs">
              <div className="flex items-center justify-between gap-2 mb-2">
                <div className="flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-[#e2be73]" />
                  <span className="font-display text-xs font-bold uppercase tracking-wider text-[#e2be73]">
                    Citizen Focus
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono-num text-[11px] text-[#cbd5e1]">
                    {workedState.workedKeys.length}/{pop} Working
                    {workedState.lockedKeys.length > 0 ? ` · ${workedState.lockedKeys.length} Pinned` : ''}
                  </span>
                  {workedState.lockedKeys.length > 0 && (
                    <button
                      type="button"
                      disabled={isAiTurn}
                      onClick={() => onResetCitizenLocks(city)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-xs border border-[#594726] bg-[#141820] text-[11px] text-[#e2be73] hover:border-[#f5d78e] disabled:opacity-45 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Reset Auto</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-5 gap-1">
                {FOCUS_OPTIONS.map((opt) => {
                  const active = currentFocus === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={isAiTurn}
                      onClick={() => onChangeCityFocus(city, opt.id)}
                      title={opt.hint}
                      className={`min-h-[36px] px-1.5 py-1 rounded-xs border text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'border-[#e2be73] bg-[#261f12] text-[#f5d78e]'
                          : 'border-[#333945] bg-[#12161f] text-[#9ca3af] hover:border-[#6b532b] hover:text-[#e8e1d1]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              {/* Worked & Owned Tiles Quick Toggle List */}
              <div className="mt-2.5 max-h-32 overflow-y-auto flex flex-col gap-1 pr-0.5">
                {workedState.workableTiles.map((tile) => {
                  const k = hexKey(tile.col, tile.row);
                  const isWorked = workedSet.has(k);
                  const isLocked = lockedSet.has(k);
                  const y = getTileYields(tile);
                  const resDef = tile.resource ? RESOURCE_DEFS[tile.resource] : null;
                  return (
                    <button
                      key={k}
                      type="button"
                      disabled={isAiTurn}
                      onClick={() => onToggleCitizenLock(city, tile.col, tile.row)}
                      className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xs border text-left text-xs transition-colors cursor-pointer ${
                        isLocked
                          ? 'border-[#fbbf24] bg-[#211a0c] text-[#fef3c7]'
                          : isWorked
                          ? 'border-[#2c5c48] bg-[#0e1f18] text-[#d1fae5]'
                          : 'border-[#252c38] bg-[#11151d] text-[#9ca3af] hover:border-[#594726]'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        {isLocked ? (
                          <Lock className="w-3.5 h-3.5 text-[#fbbf24] shrink-0" />
                        ) : (
                          <Unlock className="w-3.5 h-3.5 text-[#64748b] shrink-0" />
                        )}
                        <span className="truncate font-medium">
                          {TERRAIN_COLORS[tile.terrain].label}
                          {resDef ? ` · ${resDef.shortLabel}` : ''}
                          {tile.improvement ? ` (${tile.improvement.replace('_', ' ')})` : ''}
                        </span>
                      </div>
                      <span className="font-mono-num text-[11px] shrink-0">
                        {y.food}F · {y.production}P · {y.gold}G · {y.science}S
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Buy Adjacent Tiles & Local Resources */}
            <div className="filigree-inset p-3 rounded-xs flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#e2be73]" />
                  <span className="font-display text-xs font-bold uppercase tracking-wider text-[#e2be73]">
                    Buy Territory Tiles
                  </span>
                </div>
                <span className="font-mono-num text-[11px] text-[#9ca3af]">
                  {buyableList.length} available
                </span>
              </div>

              {buyableList.length === 0 ? (
                <p className="text-xs text-[#9ca3af]">
                  No unowned tiles remain within this city&apos;s reach.
                </p>
              ) : (
                <div className="max-h-32 overflow-y-auto flex flex-col gap-1 pr-0.5">
                  {buyableList.slice(0, 8).map((opt) => {
                    const k = hexKey(opt.tile.col, opt.tile.row);
                    const canBuy = !isAiTurn && playerState.gold >= opt.cost;
                    const resDef = opt.tile.resource ? RESOURCE_DEFS[opt.tile.resource] : null;
                    return (
                      <div
                        key={k}
                        className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xs border border-[#2d261a] bg-[#10141c] text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-medium text-[#e8e1d1] truncate">
                            {TERRAIN_COLORS[opt.tile.terrain].label}
                            {resDef && (
                              <span style={{ color: resDef.glowColor }}>
                                {' '}· {resDef.name}
                              </span>
                            )}
                          </div>
                          <div className="font-mono-num text-[11px] text-[#9ca3af]">
                            {opt.yields.food}F · {opt.yields.production}P · {opt.yields.gold}G · {opt.yields.science}S
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={!canBuy}
                          onClick={() => onBuyTile(city, opt.tile.col, opt.tile.row)}
                          className={`min-h-[34px] px-2.5 py-1 rounded-xs border font-mono-num text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${
                            canBuy
                              ? 'border-[#c59b49] bg-[#211a0e] text-[#f5d78e] hover:border-[#fde68a] cursor-pointer'
                              : 'border-[#2c3340] bg-[#12161e] text-[#6b7280] cursor-not-allowed'
                          }`}
                        >
                          Buy {opt.cost}G
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {cityResourceTiles.length > 0 && (
                <div className="pt-2 border-t border-[#2d261a] text-[11px] text-[#cbd5e1] flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="text-[#9ca3af]">Controlled Deposits:</span>
                  {cityResourceTiles.map((rt) => {
                    const def = RESOURCE_DEFS[rt.resource!];
                    return (
                      <span
                        key={hexKey(rt.col, rt.row)}
                        style={{ color: def.glowColor }}
                        title={def.description}
                        className="font-medium"
                      >
                        {def.name}
                        {def.category === 'strategic'
                          ? ` (${resourceSummary.strategic[rt.resource as 'iron' | 'mithril' | 'warhorses']?.available ?? 0} free)`
                          : ' (+4 Happy)'}
                      </span>
                    );
                  })}
                </div>
              )}
            </div>

            {/* World Wonders Production (Tech-Gated) */}
            <div className="filigree-inset p-3 rounded-xs flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <Landmark className="w-3.5 h-3.5 text-[#fbbf24]" />
                  <span className="font-display text-xs font-bold uppercase tracking-wider text-[#e2be73]">
                    World Wonders
                  </span>
                </div>
                {onOpenWonders && (
                  <button
                    type="button"
                    onClick={onOpenWonders}
                    className="text-[11px] font-semibold text-[#fbbf24] hover:text-[#fde68a] cursor-pointer"
                  >
                    Open Wonder Codex
                  </button>
                )}
              </div>

              {city.activeWonder && WONDER_BY_ID[city.activeWonder.wonderId] && (
                <div className="px-2.5 py-2 rounded-xs border border-[#e2be73]/60 bg-[#211a0c] text-xs">
                  <div className="flex items-center justify-between gap-2 font-semibold text-[#f5d78e]">
                    <span>Constructing: {WONDER_BY_ID[city.activeWonder.wonderId].name}</span>
                    <span className="font-mono-num">
                      {city.activeWonder.turnsDone}/{city.activeWonder.turnsRequired}t
                    </span>
                  </div>
                </div>
              )}

              <div className="max-h-40 overflow-y-auto flex flex-col gap-1.5 pr-0.5">
                {WORLD_WONDERS.map((wd) => {
                  const check = canCityBuildWonder(
                    {
                      grid,
                      cities: allCities,
                      factions: { [playerFaction]: playerState },
                      wonders,
                      playerFaction,
                    } as unknown as WorldState,
                    city,
                    wd.id
                  );
                  const builtRec = check.builtRecord;
                  const activeInCity =
                    city.activeWonder?.wonderId === wd.id ? city.activeWonder : null;
                  const activeElsewhere =
                    !activeInCity
                      ? allCities.find(
                          (c) => c.owner === playerFaction && c.activeWonder?.wonderId === wd.id
                        )?.activeWonder ?? null
                      : null;
                  const canQueue = Boolean(onBuildWonder && check.ok && !isAiTurn);
                  return (
                    <div
                      key={wd.id}
                      className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xs border border-[#2d261a] bg-[#10141c] text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-display font-bold text-[#f3ecdd] truncate">
                          {wd.name}
                        </div>
                        {builtRec ? (
                          <div className="text-[10px] text-[#9ca3af] truncate">
                            Built by {FACTIONS[builtRec.owner].name} in {builtRec.cityName}
                          </div>
                        ) : activeInCity || activeElsewhere ? (
                          <div className="text-[10px] text-[#fbbf24]">
                            Under Construction ({(activeInCity ?? activeElsewhere)!.turnsDone}/
                            {(activeInCity ?? activeElsewhere)!.turnsRequired}t)
                          </div>
                        ) : check.techUnlocked ? (
                          <div className="inline-flex items-center gap-1 text-[10px] text-emerald-400">
                            <CheckCircle2 className="w-3 h-3 shrink-0" />
                            <span>Available to Build</span>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1 text-[10px] text-amber-300/90">
                            <Lock className="w-3 h-3 shrink-0" />
                            <span>Requires Tech: {check.requiredTechName}</span>
                          </div>
                        )}
                      </div>

                      {!builtRec && onBuildWonder && (
                        <button
                          type="button"
                          disabled={!canQueue}
                          onClick={() => {
                            if (canQueue) onBuildWonder(city.id, wd.id);
                          }}
                          className={`min-h-[30px] px-2.5 py-1 rounded-xs border font-mono-num text-[11px] font-bold whitespace-nowrap shrink-0 transition-colors ${
                            canQueue
                              ? 'border-[#c59b49] bg-[#241c0d] text-[#f5d78e] hover:border-[#fde68a] cursor-pointer'
                              : 'border-[#2c3340] bg-[#12161e] text-[#6b7280] cursor-not-allowed'
                          }`}
                        >
                          {activeInCity || activeElsewhere
                            ? 'Building'
                            : check.techUnlocked
                            ? `${wd.goldCost}G · ${wd.buildTurns}t`
                            : 'Locked'}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 px-4 py-2.5 border-t border-[#4a3b20] bg-[#10141c]">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-5 py-1.5 rounded-xs border border-[#c59b49] bg-[#1f190e] font-display text-xs font-bold uppercase tracking-wider text-[#f5d78e] hover:brightness-115 transition-all cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
