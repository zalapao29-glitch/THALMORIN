import { Anchor, ArrowRight, Compass, Coins, Flame, MapPin, ShieldAlert, Sprout, X } from 'lucide-react';
import {
  CARAVAN_TRADE_RANGE,
  getOriginCityForTrader,
  getTradeRouteForUnit,
  getValidTradeDestinations,
  TRADE_SHIP_RANGE,
  WorldState,
} from '../game/engine';
import { FACTIONS } from '../game/factions';
import { CityData, UnitInstance } from '../game/types';

interface TradeRouteModalProps {
  open: boolean;
  world: WorldState;
  trader: UnitInstance | null;
  isAiTurn: boolean;
  onClose: () => void;
  onEstablishRoute: (trader: UnitInstance, originCity: CityData, destCityId: string) => void;
  onCancelRoute: (routeId: string) => void;
}

export function TradeRouteModal({
  open,
  world,
  trader,
  isAiTurn,
  onClose,
  onEstablishRoute,
  onCancelRoute,
}: TradeRouteModalProps) {
  if (!open || !trader || trader.hp <= 0) return null;

  const isNaval = trader.slot === 'trade_ship';
  const maxRange = isNaval ? TRADE_SHIP_RANGE : CARAVAN_TRADE_RANGE;
  const activeRoute = getTradeRouteForUnit(world, trader.id);
  const originCity = getOriginCityForTrader(world, trader);
  const destinations = originCity ? getValidTradeDestinations(world, originCity, trader) : [];
  const activeDestCity = activeRoute
    ? world.cities.find((c) => c.id === activeRoute.destCityId) ?? null
    : null;
  const activeOriginCity = activeRoute
    ? world.cities.find((c) => c.id === activeRoute.originCityId) ?? originCity
    : originCity;
  const cannotEstablishNow = !activeRoute && (trader.hasAttacked || trader.rooted);

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="iron-panel gold-frame rounded-md max-w-2xl w-full max-h-[88dvh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 sm:px-5 sm:py-3.5 border-b border-[#4a3b20] bg-[#0e1218]/90 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            {isNaval ? (
              <Anchor className="w-5 h-5 text-[#38bdf8] shrink-0" />
            ) : (
              <Compass className="w-5 h-5 text-[#f5c85a] shrink-0" />
            )}
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-lg font-extrabold tracking-wider text-[#f3ecdd] uppercase truncate">
                {isNaval ? 'Maritime Trade Route' : 'Caravan Trade Route'}
              </h2>
              <p className="text-[11px] text-[#9ca3af] truncate">
                {isNaval
                  ? `Range ${maxRange} · Water & Coastal Ports · 1.5x Yield Multiplier`
                  : `Range ${maxRange} · Overland Corridors · Uses Builder Roads (0.5 Move Cost)`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Trade Route Selection"
            className="p-1.5 rounded border border-[#4a3b20] bg-[#141820] text-[#cbd5e1] hover:border-[#c59b49] hover:text-white transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Active Route Status Banner */}
        {activeRoute && activeOriginCity && activeDestCity && (
          <div className="px-4 py-2.5 sm:px-5 bg-[#121c26] border-b border-[#3a4b5e] flex flex-wrap items-center justify-between gap-2.5 shrink-0">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-display font-bold text-[#f5d78e]">
                <span>Active Route:</span>
                <span className="text-[#f3ecdd]">{activeOriginCity.name}</span>
                <ArrowRight className="w-3.5 h-3.5 text-[#38bdf8]" />
                <span className="text-[#f3ecdd]">{activeDestCity.name}</span>
              </div>
              <div className="flex items-center gap-2 text-[11px] font-mono-num text-[#cbd5e1] mt-0.5 flex-wrap">
                {activeRoute.isDomestic ? (
                  <>
                    <span className="text-[#6ee7b7]">+{activeRoute.foodPerTurn} Food/t</span>
                    <span className="text-[#fbbf24]">+{activeRoute.productionPerTurn} Prod/t</span>
                  </>
                ) : (
                  <>
                    <span className="text-[#facc15]">+{activeRoute.goldPerTurn} Gold/t</span>
                    <span
                      title={
                        (activeRoute.techDiffCount ?? 0) > 0
                          ? `Science Leak: Target knows ${activeRoute.techDiffCount} technologies you haven't discovered yet (+${activeRoute.tradeScienceYield ?? 0} Science/t).`
                          : 'International route base Science output (no undiscovered tech disparity).'
                      }
                      className="text-[#7dd3fc] underline decoration-dotted underline-offset-2"
                    >
                      +{activeRoute.sciencePerTurn} Science/t
                    </span>
                    {(activeRoute.tradeScienceYield ?? 0) > 0 && (
                      <span
                        title={`Science Leak: Target knows ${activeRoute.techDiffCount} technologies you haven't discovered yet.`}
                        className="px-1.5 py-0.5 rounded-xs border border-[#38bdf8]/50 bg-[#0e2230] text-[10px] text-[#bae6fd]"
                      >
                        +{activeRoute.tradeScienceYield}S Leak
                      </span>
                    )}
                  </>
                )}
                <span className="text-[#9ca3af]">
                  · {activeRoute.distance} Hexes · {activeRoute.diversityCount} Resources
                </span>
              </div>
            </div>
            <button
              type="button"
              disabled={isAiTurn}
              onClick={() => onCancelRoute(activeRoute.id)}
              className="px-2.5 py-1.5 rounded-xs border border-[#7f1d1d] bg-[#2a1215] text-[11px] font-semibold text-[#fecaca] hover:border-[#ef4444] disabled:opacity-45 cursor-pointer whitespace-nowrap"
            >
              Cancel Route
            </button>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-3.5 sm:p-5 space-y-3">
          {!originCity ? (
            <div className="p-4 rounded border border-[#594726] bg-[#12161e] text-xs text-[#d6cbb3] flex items-start gap-2.5">
              <ShieldAlert className="w-4 h-4 text-[#fbbf24] shrink-0 mt-0.5" />
              <div>
                <p className="font-display font-bold text-[#f3ecdd]">No Origin City in Range</p>
                <p className="mt-1 text-[#9ca3af]">
                  {isNaval
                    ? 'Move this Trade Ship into or adjacent to one of your coastal cities to originate a sea trade route.'
                    : 'Move this Caravan into or adjacent to one of your cities (within 2 hexes) to establish a trade route.'}
                </p>
              </div>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2 text-xs pb-1 border-b border-[#3a3122]">
                <div className="flex items-center gap-1.5 text-[#d6cbb3]">
                  <MapPin className="w-3.5 h-3.5 text-[#e2be73]" />
                  <span>Origin:</span>
                  <span className="font-display font-bold text-[#f3ecdd]">{originCity.name}</span>
                  <span className="text-[#9ca3af]">(Pop {originCity.population ?? 1})</span>
                </div>
                <div className="text-[11px] text-[#9ca3af]">
                  {destinations.length} Destination{destinations.length === 1 ? '' : 's'} Found
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] text-[#b0a48e]">
                <div className="px-2.5 py-1.5 rounded-xs border border-[#2d4a3c] bg-[#0e1d17]">
                  <span className="font-semibold text-[#6ee7b7]">Domestic Routes:</span> Boost{' '}
                  {originCity.name} with <span className="text-[#6ee7b7]">Food</span> (faster Pop
                  growth) &amp; <span className="text-[#fbbf24]">Production</span> (unit/building
                  gold discount &amp; wall repair).
                </div>
                <div className="px-2.5 py-1.5 rounded-xs border border-[#594726] bg-[#17150f]">
                  <span className="font-semibold text-[#facc15]">International &amp; Science Leak:</span>{' '}
                  Generate <span className="text-[#facc15]">Gold</span> &amp;{' '}
                  <span className="text-[#7dd3fc]">Science</span> from distance, diversity, and
                  research disparities with foreign realms.
                </div>
              </div>

              {destinations.length === 0 ? (
                <div className="p-5 rounded border border-[#3a3122] bg-[#0e1218] text-center text-xs text-[#9ca3af]">
                  {isNaval
                    ? `No peaceful discovered coastal cities reachable within ${maxRange} sea hexes from ${originCity.name}.`
                    : `No peaceful discovered cities reachable within ${maxRange} land hexes from ${originCity.name}.`}
                </div>
              ) : (
                <div className="space-y-2.5">
                  {destinations.map((opt) => {
                    const isCurrentDest = activeRoute?.destCityId === opt.city.id;
                    const ownerDef = opt.city.owner ? FACTIONS[opt.city.owner] : null;
                    const ownerLabel = opt.isDomestic
                      ? 'Domestic City'
                      : opt.isNeutral
                      ? 'Free Neutral City'
                      : ownerDef?.name ?? 'Partner Realm';

                    return (
                      <div
                        key={opt.city.id}
                        className={`p-3 rounded border transition-colors ${
                          isCurrentDest
                            ? 'border-[#38bdf8] bg-[#112232]'
                            : 'border-[#4a3b20] bg-[#12161f] hover:border-[#c59b49]'
                        }`}
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-display text-sm font-bold text-[#f3ecdd]">
                                {opt.city.name}
                              </span>
                              <span
                                className={`px-1.5 py-0.5 rounded-xs text-[10px] font-semibold border leading-none ${
                                  opt.isDomestic
                                    ? 'border-[#34d399]/60 bg-[#0d241b] text-[#6ee7b7]'
                                    : opt.isNeutral
                                    ? 'border-[#c59b49]/60 bg-[#231b0e] text-[#fde68a]'
                                    : 'border-[#38bdf8]/60 bg-[#0f2436] text-[#bae6fd]'
                                }`}
                              >
                                {ownerLabel}
                              </span>
                              <span className="font-mono-num text-[11px] text-[#9ca3af]">
                                {opt.distance} Hexes · {opt.diversityCount} Resources
                              </span>
                            </div>

                            {/* Yields Preview */}
                            <div className="flex items-center gap-3 mt-1.5 text-xs font-mono-num flex-wrap">
                              {opt.isDomestic ? (
                                <>
                                  <span className="inline-flex items-center gap-1 text-[#6ee7b7] font-semibold">
                                    <Sprout className="w-3.5 h-3.5" /> +{opt.foodPerTurn} Food/t
                                  </span>
                                  <span className="inline-flex items-center gap-1 text-[#fbbf24] font-semibold">
                                    <Flame className="w-3.5 h-3.5" /> +{opt.productionPerTurn} Prod/t
                                  </span>
                                </>
                              ) : (
                                <>
                                  <span className="inline-flex items-center gap-1 text-[#facc15] font-semibold">
                                    <Coins className="w-3.5 h-3.5" /> +{opt.goldPerTurn} Gold/t
                                  </span>
                                  <span
                                    title={
                                      (opt.techDiffCount ?? 0) > 0
                                        ? `Science Leak: Target knows ${opt.techDiffCount} technologies you haven't discovered yet.`
                                        : opt.isNeutral
                                        ? 'Free Neutral City route Science bonus.'
                                        : 'Partner knows no undiscovered technologies you lack.'
                                    }
                                    className="inline-flex items-center gap-1 text-[#7dd3fc] font-semibold underline decoration-dotted underline-offset-2"
                                  >
                                    <Compass className="w-3.5 h-3.5" /> +{opt.sciencePerTurn} Science/t
                                  </span>
                                </>
                              )}
                              {!opt.isDomestic && (opt.tradeScienceYield ?? 0) > 0 && (
                                <span
                                  title={`Science Leak: Target knows ${opt.techDiffCount} technologies you haven't discovered yet.`}
                                  className="px-1.5 py-0.5 rounded-xs border border-[#38bdf8]/50 bg-[#0e2230] text-[10px] text-[#bae6fd] font-semibold"
                                >
                                  Science Leak +{opt.tradeScienceYield}S ({opt.techDiffCount} tech)
                                </span>
                              )}
                              {!opt.isDomestic && (opt.senderAheadCount ?? 0) > 0 && (
                                <span
                                  title={`You know ${opt.senderAheadCount} technologies ahead of ${ownerLabel}, leaking +1 Science/t to them.`}
                                  className="text-[10px] text-[#94a3b8]"
                                >
                                  Partner +{opt.targetSciencePerTurn ?? 1}S/t
                                </span>
                              )}
                              {opt.isNaval && (
                                <span className="text-[10px] text-[#38bdf8] font-semibold">
                                  1.5x Naval Bonus
                                </span>
                              )}
                              {opt.hasDoctrineSynergy && (
                                <span className="text-[10px] text-[#6ee7b7] font-semibold">
                                  · +35% Kindred Doctrine
                                </span>
                              )}
                            </div>

                            {/* Diversity Resource Tags */}
                            {opt.diversityTags.length > 0 && (
                              <div className="flex flex-wrap gap-1 mt-1.5">
                                {opt.diversityTags.slice(0, 6).map((tag) => (
                                  <span
                                    key={tag}
                                    className="px-1.5 py-0.5 rounded-xs bg-[#0b0e14] border border-[#2c3340] text-[10px] text-[#b0a48e]"
                                  >
                                    {tag}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>

                          <button
                            type="button"
                            disabled={isAiTurn || isCurrentDest || cannotEstablishNow}
                            onClick={() => onEstablishRoute(trader, originCity, opt.city.id)}
                            className={`min-h-[36px] px-3 py-1.5 rounded-xs border text-xs font-display font-bold uppercase tracking-wider shrink-0 transition-colors ${
                              isCurrentDest
                                ? 'border-[#38bdf8]/60 bg-[#0e2234] text-[#7dd3fc] cursor-default'
                                : cannotEstablishNow
                                ? 'border-[#332c20] bg-[#10131a] text-[#78716c] cursor-not-allowed'
                                : 'border-[#e2be73] bg-gradient-to-b from-[#3d2e14] to-[#261c0b] text-[#fef3c7] hover:brightness-115 cursor-pointer'
                            }`}
                          >
                            {isCurrentDest
                              ? 'Active Route'
                              : cannotEstablishNow
                              ? 'Ready Next Turn'
                              : activeRoute
                              ? 'Switch Route'
                              : 'Establish Route'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
