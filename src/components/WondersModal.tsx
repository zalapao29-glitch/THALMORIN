import React, { useMemo, useState } from 'react';
import { CheckCircle2, Crown, Landmark, Lock, MapPin, Sparkles, X } from 'lucide-react';
import { getResolvedTechNode, TECH_NODE_MAP } from '../data/techTreeData';
import { WORLD_WONDERS, WonderDef } from '../data/wonders';
import { canCityBuildWonder, WorldState } from '../game/engine';
import { ERA_ROMAN, FACTIONS } from '../game/factions';
import { WonderId } from '../game/types';

interface WondersModalProps {
  world: WorldState;
  initialCityId?: string | null;
  onBuildWonder: (cityId: string, wonderId: WonderId) => void;
  onFocusHex: (col: number, row: number) => void;
  onClose: () => void;
}

function WonderEmblem({ def }: { def: WonderDef }) {
  return (
    <div
      className="w-10 h-10 rounded flex items-center justify-center shrink-0 border"
      style={{
        backgroundColor: `${def.accentColor}1a`,
        borderColor: `${def.accentColor}66`,
      }}
    >
      {def.id === 'crown_of_thalmorin' ? (
        <Crown className="w-5 h-5" style={{ color: def.accentColor }} />
      ) : def.id === 'aether_spire' ? (
        <Sparkles className="w-5 h-5" style={{ color: def.accentColor }} />
      ) : (
        <Landmark className="w-5 h-5" style={{ color: def.accentColor }} />
      )}
    </div>
  );
}

export const WondersModal: React.FC<WondersModalProps> = ({
  world,
  initialCityId,
  onBuildWonder,
  onFocusHex,
  onClose,
}) => {
  const playerCities = useMemo(
    () => world.cities.filter((c) => c.owner === world.playerFaction),
    [world.cities, world.playerFaction]
  );

  const defaultCityId = useMemo(() => {
    if (initialCityId && playerCities.some((c) => c.id === initialCityId)) {
      return initialCityId;
    }
    const freeCity = playerCities.find((c) => !c.activeWonder);
    if (freeCity) return freeCity.id;
    return playerCities[0]?.id ?? '';
  }, [initialCityId, playerCities]);

  const [selectedCityId, setSelectedCityId] = useState<string>(defaultCityId);
  const targetCity =
    playerCities.find((c) => c.id === selectedCityId) ?? playerCities[0] ?? null;

  const builtCount = world.wonders?.length ?? 0;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[90vh] bg-[#10141c] border border-[#b48a42]/60 rounded-lg shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3 bg-[#151b26] border-b border-[#2c3444] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded bg-amber-500/15 border border-amber-400/50 flex items-center justify-center shrink-0">
              <Landmark className="w-5 h-5 text-amber-300" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-lg font-bold text-[#f5e7c6] tracking-wide truncate">
                World Wonders
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-400 truncate">
                Unique across all realms ({builtCount}/5 claimed) · Rivals refunded 50% Gold if beaten
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded bg-[#1b2230] hover:bg-[#273144] border border-[#323b4d] flex items-center justify-center text-slate-300 transition shrink-0"
            aria-label="Close Wonders Modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* City Picker Bar */}
        {playerCities.length > 0 && (
          <div className="px-4 py-2.5 bg-[#0d1118] border-b border-[#232b38] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Commission in:
              </span>
              {playerCities.map((c) => {
                const isActive = targetCity?.id === c.id;
                const busy = Boolean(c.activeWonder);
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedCityId(c.id)}
                    className={`px-2.5 py-1 rounded text-xs font-medium border transition ${
                      isActive
                        ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                        : 'bg-[#171e2a] border-[#2c3545] text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    {c.name}
                    {busy && (
                      <span className="ml-1.5 text-[10px] text-amber-300 font-mono-num">
                        ({c.activeWonder!.turnsDone}/{c.activeWonder!.turnsRequired}t)
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            <div className="text-xs text-amber-300 font-mono-num">
              Treasury: {world.factions[world.playerFaction].gold.toLocaleString()}g
            </div>
          </div>
        )}

        {/* Wonders Grid */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-4 grid grid-cols-1 md:grid-cols-2 gap-3">
          {WORLD_WONDERS.map((def) => {
            const builtRecord = world.wonders?.find((w) => w.wonderId === def.id) ?? null;
            const activeBuilders = world.cities.filter(
              (c) => c.owner && c.activeWonder?.wonderId === def.id
            );
            const playerBuildingThis = activeBuilders.some(
              (c) => c.owner === world.playerFaction
            );
            const check = targetCity
              ? canCityBuildWonder(world, targetCity, def.id)
              : {
                  ok: false,
                  reason: 'No owned cities',
                  def,
                  techUnlocked: world.factions[world.playerFaction].researchedTechIds.includes(
                    def.requiredTechId
                  ),
                  requiredTechName:
                    (
                      getResolvedTechNode(def.requiredTechId, world.playerFaction) ??
                      TECH_NODE_MAP[def.requiredTechId]
                    )?.name ?? def.requiredTechId,
                  builtRecord,
                };

            const ownerFaction = builtRecord ? FACTIONS[builtRecord.owner] : null;
            const techUnlocked = check.techUnlocked;
            const requiredTechName = check.requiredTechName;

            return (
              <div
                key={def.id}
                className={`rounded-lg border p-3.5 flex flex-col justify-between gap-3 transition ${
                  builtRecord
                    ? builtRecord.owner === world.playerFaction
                      ? 'bg-[#171d18] border-emerald-500/45'
                      : 'bg-[#14171f] border-[#2c3240] opacity-85'
                    : playerBuildingThis
                    ? 'bg-[#1b1912] border-amber-400/55'
                    : 'bg-[#141923] border-[#2d3646]'
                }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <WonderEmblem def={def} />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded border"
                            style={{
                              color: def.accentColor,
                              borderColor: `${def.accentColor}55`,
                              backgroundColor: `${def.accentColor}15`,
                            }}
                          >
                            Era {ERA_ROMAN[def.era]}
                          </span>
                          <h3 className="font-display text-sm sm:text-base font-bold text-[#f3ecdd] truncate">
                            {def.name}
                          </h3>
                        </div>
                        <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                          {def.tagline}
                        </p>
                      </div>
                    </div>

                    {!builtRecord && (
                      <div className="text-right shrink-0">
                        <div className="text-xs font-bold text-amber-300 font-mono-num">
                          {def.goldCost}g
                        </div>
                        <div className="text-[10px] text-slate-400 font-mono-num">
                          {def.buildTurns} turns
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Tech Prerequisite & Global Status Badge */}
                  <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded border text-[11px] bg-[#0b0f16] border-[#232b3a]">
                    <span className="text-slate-400 truncate">
                      Tech:{' '}
                      <span className="font-semibold text-slate-200">{requiredTechName}</span>
                    </span>
                    {builtRecord && ownerFaction ? (
                      <span className="font-semibold text-slate-300 shrink-0">
                        Built by {ownerFaction.name} in {builtRecord.cityName}
                      </span>
                    ) : techUnlocked ? (
                      <span className="inline-flex items-center gap-1 font-semibold text-emerald-400 shrink-0">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Available to Build</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 font-semibold text-amber-300/90 shrink-0">
                        <Lock className="w-3 h-3" />
                        <span>Requires Tech: {requiredTechName}</span>
                      </span>
                    )}
                  </div>

                  {/* Effects */}
                  <div className="bg-[#0c1017] border border-[#222a38] rounded p-2 space-y-1">
                    {def.effectsSummary.map((line, i) => (
                      <div key={i} className="text-[11px] text-slate-200 flex items-center gap-1.5">
                        <span
                          className="w-1.5 h-1.5 rounded-full shrink-0"
                          style={{ backgroundColor: def.accentColor }}
                        />
                        <span>{line}</span>
                      </div>
                    ))}
                  </div>

                  {/* Active Race Contenders */}
                  {!builtRecord && activeBuilders.length > 0 && (
                    <div className="text-[11px] bg-amber-950/35 border border-amber-500/35 rounded px-2.5 py-1.5 space-y-0.5">
                      <div className="font-semibold text-amber-200">
                        Active Construction Race:
                      </div>
                      {activeBuilders.map((bc) => {
                        const f = FACTIONS[bc.owner!];
                        const proj = bc.activeWonder!;
                        return (
                          <div key={bc.id} className="flex items-center justify-between text-slate-300">
                            <span style={{ color: f.colorGlow }}>
                              {f.name} ({bc.name})
                            </span>
                            <span className="font-mono-num text-amber-300">
                              {proj.turnsDone}/{proj.turnsRequired} turns
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Footer Action / Status */}
                <div className="pt-1 flex items-center justify-between gap-2 border-t border-[#222937]">
                  {builtRecord && ownerFaction ? (
                    <>
                      <div className="text-[11px] text-slate-300">
                        Built by{' '}
                        <span className="font-semibold" style={{ color: ownerFaction.colorGlow }}>
                          {ownerFaction.name}
                        </span>{' '}
                        in <span className="font-semibold text-slate-200">{builtRecord.cityName}</span>
                        <span className="text-slate-500 ml-1">(T{builtRecord.completedTurn})</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          onFocusHex(builtRecord.col, builtRecord.row);
                          onClose();
                        }}
                        className="px-2.5 py-1.5 rounded bg-[#1b2433] hover:bg-[#253145] border border-[#334155] text-[11px] font-semibold text-slate-200 flex items-center gap-1 shrink-0"
                      >
                        <MapPin className="w-3 h-3 text-amber-300" />
                        Locate
                      </button>
                    </>
                  ) : playerBuildingThis ? (
                    <div className="w-full text-center py-1.5 rounded bg-amber-500/15 border border-amber-400/40 text-xs font-semibold text-amber-200">
                      Under Construction by Your Realm
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={!check.ok || !targetCity || !techUnlocked}
                      onClick={() => {
                        if (targetCity && check.ok) {
                          onBuildWonder(targetCity.id, def.id);
                          onClose();
                        }
                      }}
                      className={`w-full py-2 px-3 rounded text-xs font-bold tracking-wide transition border ${
                        check.ok
                          ? 'bg-gradient-to-r from-amber-600 to-amber-500 hover:from-amber-500 hover:to-amber-400 border-amber-300/60 text-slate-950 shadow cursor-pointer'
                          : 'bg-[#181d27] border-[#2a3140] text-slate-400 cursor-not-allowed'
                      }`}
                    >
                      {check.ok
                        ? `Build in ${targetCity?.name} (${def.goldCost}g · ${def.buildTurns}t)`
                        : !techUnlocked
                        ? `Requires Tech: ${requiredTechName}`
                        : check.reason ?? 'Unavailable'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
