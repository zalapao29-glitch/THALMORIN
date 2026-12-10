import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Coins,
  Compass,
  Crown,
  FlaskConical,
  HelpCircle,
  Sparkles,
  Swords,
  Trophy,
  X,
} from 'lucide-react';
import {
  ASCENSION_GOLD_COST,
  ASCENSION_SCIENCE_COST,
  ECONOMIC_VICTORY_GOLD,
  ECONOMIC_VICTORY_INCOME,
  getFactionIncome,
  getFactionScoreBreakdown,
  getPlayerVisibility,
  getRelation,
  WorldState,
} from '../game/engine';
import { computeTechBonuses, ERA_NAMES, ERA_ROMAN, FACTIONS } from '../game/factions';
import { FactionId } from '../game/types';
import { FactionSpritePreview } from './FactionSpritePreview';

type RankingTab = 'score' | 'domination' | 'science' | 'economic';

interface VictoryProgressModalProps {
  open: boolean;
  world: WorldState;
  onClose: () => void;
}

export function VictoryProgressModal({
  open,
  world,
  onClose,
}: VictoryProgressModalProps) {
  const [activeTab, setActiveTab] = useState<RankingTab>('score');

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const activeIds: FactionId[] = [world.playerFaction, ...world.aiFactions];
  const playerVisibility = getPlayerVisibility(world);

  const isFactionKnown = (fid: FactionId): boolean => {
    if (fid === world.playerFaction) return true;
    return getRelation(world, world.playerFaction, fid).discovered;
  };

  const startingCapitals = world.cities.filter((c) => c.isCapital);

  // Build sorted entries for Score tab (known alive sorted by score, then known eliminated, then unknown)
  const scoreEntries = activeIds
    .map((fid) => {
      const fState = world.factions[fid];
      const known = isFactionKnown(fid);
      const breakdown = getFactionScoreBreakdown(world, fid);
      return { fid, fState, known, breakdown };
    })
    .sort((a, b) => {
      if (a.known !== b.known) return a.known ? -1 : 1;
      if (a.fState.isEliminated !== b.fState.isEliminated) {
        return a.fState.isEliminated ? 1 : -1;
      }
      return b.breakdown.totalScore - a.breakdown.totalScore;
    });

  // Sort for Science & Economic tabs (player & known factions first, unknown at bottom)
  const orderedFactions = [...activeIds].sort((a, b) => {
    const aKnown = isFactionKnown(a);
    const bKnown = isFactionKnown(b);
    if (aKnown !== bKnown) return aKnown ? -1 : 1;
    if (a === world.playerFaction) return -1;
    if (b === world.playerFaction) return 1;
    return 0;
  });

  const tabs: { id: RankingTab; label: string; icon: typeof Trophy }[] = [
    { id: 'score', label: 'Overall Score', icon: Trophy },
    { id: 'domination', label: 'Domination', icon: Swords },
    { id: 'science', label: 'Science', icon: FlaskConical },
    { id: 'economic', label: 'Economic', icon: Coins },
  ];

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4"
      onClick={onClose}
    >
      <div
        className="iron-panel gold-frame rounded-md max-w-3xl w-full max-h-[90dvh] flex flex-col overflow-hidden shadow-[0_24px_80px_rgba(0,0,0,0.9)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5 sm:py-3.5 border-b border-[#594726] bg-[#0e1218]/95 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xs border border-[#c59b49]/60 bg-[#1a1610] flex items-center justify-center shrink-0">
              <Crown className="w-5 h-5 text-[#e2be73]" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-sm sm:text-lg font-extrabold tracking-[0.1em] text-[#f4d791] uppercase truncate">
                World Rankings &amp; Victory Progress
              </h2>
              <p className="text-[11px] text-[#9ca3af] truncate">
                Turn {world.turn} · Track Empire Score and all 3 paths to Supremacy.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close World Rankings"
            className="min-w-[38px] min-h-[38px] inline-flex items-center justify-center rounded-xs border border-[#4a3b20] bg-[#141820] text-[#cbd5e1] hover:border-[#c59b49] hover:text-white transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 4 Touch-Friendly Tabs */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 px-3 py-2.5 sm:px-5 border-b border-[#3a2f1d] bg-[#0b0e14] shrink-0">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center justify-center gap-1.5 min-h-[40px] px-2.5 py-1.5 rounded-xs border text-xs font-display font-bold uppercase tracking-wider transition-all cursor-pointer ${
                  active
                    ? 'border-[#e2be73] bg-gradient-to-b from-[#2b2314] to-[#1a150d] text-[#f5d78e] shadow-[0_0_14px_rgba(197,155,73,0.22)]'
                    : 'border-[#2c3342] bg-[#12161e] text-[#9ca3af] hover:border-[#6b532b] hover:text-[#e8e1d1]'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Tab Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-3.5 sm:p-5 space-y-3 bg-[#0a0d12]">
          {activeTab === 'score' && (
            <>
              <div className="px-3.5 py-2.5 rounded-xs border border-[#3a3020] bg-[#11151d] text-xs text-[#b8a98a] flex flex-wrap items-center justify-between gap-2">
                <span>
                  Empire Score = <strong className="text-[#f3ecdd]">Cities</strong> (×100) +{' '}
                  <strong className="text-[#f3ecdd]">Pop</strong> (×25) +{' '}
                  <strong className="text-[#f3ecdd]">Techs</strong> (×30) +{' '}
                  <strong className="text-[#f3ecdd]">Military</strong> +{' '}
                  <strong className="text-[#f4d791]">Wonders</strong> (+150–300) +{' '}
                  <strong className="text-[#d8b4fe]">Rifts</strong> (×200)
                </span>
              </div>

              <div className="space-y-2.5">
                {scoreEntries.map((entry, idx) => {
                  const fDef = FACTIONS[entry.fid];
                  const isPlayer = entry.fid === world.playerFaction;

                  if (!entry.known) {
                    return (
                      <div
                        key={entry.fid}
                        className="p-3.5 rounded-xs border border-[#2a3140] bg-[#0f131b] flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="font-mono-num text-sm font-bold text-[#64748b] w-6 text-center shrink-0">
                            ?
                          </span>
                          <div className="w-11 h-11 rounded-xs bg-[#090c11] border border-[#323a4a] flex items-center justify-center shrink-0">
                            <Compass className="w-5 h-5 text-[#64748b]" />
                          </div>
                          <div className="min-w-0">
                            <div className="font-display text-sm font-bold text-[#94a3b8]">
                              Unknown Realm
                            </div>
                            <div className="text-[11px] text-[#64748b]">
                              Scout Fog of War to reveal this empire&apos;s standings.
                            </div>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="font-display text-xs font-bold text-[#64748b] uppercase">
                            Unknown
                          </div>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={entry.fid}
                      className={`p-3.5 rounded-xs border transition-colors ${
                        entry.fState.isEliminated
                          ? 'border-[#292d36] bg-[#0c0e13] opacity-55'
                          : isPlayer
                          ? 'border-[#c59b49] bg-gradient-to-r from-[#1c1810] to-[#12161e]'
                          : 'border-[#3d3424] bg-[#111620]'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className={`font-mono-num text-sm font-extrabold w-6 text-center shrink-0 ${
                              idx === 0 && !entry.fState.isEliminated
                                ? 'text-[#f5d78e]'
                                : 'text-[#9ca3af]'
                            }`}
                          >
                            #{idx + 1}
                          </span>
                          <FactionSpritePreview
                            factionId={entry.fid}
                            glowColor={fDef.colorGlow}
                            softColor={fDef.colorSoft}
                            size={46}
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-display text-sm sm:text-base font-bold text-[#f3ecdd] truncate">
                                {fDef.name}
                              </span>
                              {isPlayer && (
                                <span className="px-1.5 py-0.5 rounded-xs text-[10px] font-display font-bold uppercase bg-[#2a2211] text-[#f4d791] border border-[#8c6b32]">
                                  You
                                </span>
                              )}
                              {entry.fState.isEliminated && (
                                <span className="px-1.5 py-0.5 rounded-xs text-[10px] font-display font-bold uppercase bg-[#2c1215] text-[#fca5a5] border border-[#7f1d1d]">
                                  Eliminated
                                </span>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 mt-1 text-[11px] font-mono-num text-[#b0a48e]">
                              <span>Cities: {entry.breakdown.citiesCount}</span>
                              <span>Pop: {entry.breakdown.totalPopulation}</span>
                              <span>Techs: {entry.breakdown.techsCount}/35</span>
                              <span>Military: {entry.breakdown.militaryPower}</span>
                              <span className="text-[#f4d791]">
                                Wonders: {entry.breakdown.wondersCount}
                                {entry.breakdown.wondersScore > 0 ? ` (+${entry.breakdown.wondersScore})` : ''}
                              </span>
                              <span className="text-[#d8b4fe]">
                                Rifts: {entry.breakdown.riftsDestroyed}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex sm:flex-col items-center sm:items-end justify-between sm:justify-center border-t sm:border-t-0 pt-2 sm:pt-0 border-[#28303d] shrink-0">
                          <span className="text-[10px] font-display uppercase tracking-wider text-[#9ca3af]">
                            Empire Score
                          </span>
                          <span className="font-mono-num text-lg sm:text-xl font-bold text-[#f4d791]">
                            {entry.breakdown.totalScore.toLocaleString()}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {activeTab === 'domination' && (
            <>
              <div className="px-3.5 py-2.5 rounded-xs border border-[#593326] bg-[#191113] text-xs text-[#e5c9c2]">
                <strong className="font-display uppercase tracking-wider text-[#fca5a5]">
                  Domination Victory:
                </strong>{' '}
                {startingCapitals.length > 0
                  ? `Control all ${startingCapitals.length} realm capitals (or be the last realm holding cities).`
                  : 'Found your Capital first, then capture all realm capitals (or eliminate all rival realms).'}
              </div>

              {startingCapitals.length === 0 && (
                <div className="p-4 rounded-xs border border-[#333a48] bg-[#10141c] text-xs text-[#b0a48e]">
                  No capitals have been founded yet. Command your starting Settler to establish your realm&apos;s Capital.
                </div>
              )}

              {/* Capital Holdings Breakdown */}
              <div className="space-y-2.5">
                {startingCapitals.map((cap) => {
                  const tileVis = playerVisibility[cap.row]?.[cap.col] ?? 'unexplored';
                  const capHexKnown = tileVis !== 'unexplored';
                  const origOwner = cap.originalOwner ?? null;
                  const origKnown = origOwner ? isFactionKnown(origOwner) : false;
                  const currOwner = cap.owner;
                  const currKnown = currOwner ? isFactionKnown(currOwner) : false;

                  const showCapName = capHexKnown || origKnown;
                  const showCurrOwner = currOwner !== null && (currKnown || capHexKnown);

                  const currDef = currOwner ? FACTIONS[currOwner] : null;
                  const origDef = origOwner ? FACTIONS[origOwner] : null;
                  const isPlayerHeld = currOwner === world.playerFaction;

                  return (
                    <div
                      key={cap.id}
                      className={`p-3.5 rounded-xs border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        isPlayerHeld
                          ? 'border-[#c59b49] bg-gradient-to-r from-[#1d1910] to-[#12161e]'
                          : 'border-[#333a48] bg-[#10141c]'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {showCurrOwner && currDef ? (
                          <FactionSpritePreview
                            factionId={currDef.id}
                            glowColor={currDef.colorGlow}
                            softColor={currDef.colorSoft}
                            size={44}
                          />
                        ) : (
                          <div className="w-11 h-11 rounded-xs bg-[#090c11] border border-[#323a4a] flex items-center justify-center shrink-0">
                            <HelpCircle className="w-5 h-5 text-[#64748b]" />
                          </div>
                        )}

                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <Crown className="w-3.5 h-3.5 text-[#e2be73] shrink-0" />
                            <span className="font-display text-sm sm:text-base font-bold text-[#f3ecdd] truncate">
                              {showCapName ? cap.name : 'Unknown Capital'}
                            </span>
                          </div>
                          <div className="text-[11px] text-[#9ca3af] mt-0.5">
                            Original Seat:{' '}
                            <span className="text-[#d6cbb3]">
                              {origKnown && origDef ? origDef.name : 'Unknown'}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 sm:justify-end shrink-0">
                        <span className="text-[11px] text-[#9ca3af]">Held by:</span>
                        {showCurrOwner && currDef ? (
                          <span
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xs border text-xs font-display font-bold"
                            style={{
                              borderColor: currDef.color,
                              backgroundColor: currDef.colorSoft,
                              color: '#f3ecdd',
                            }}
                          >
                            <span
                              className="w-2 h-2 rounded-xs shrink-0"
                              style={{ backgroundColor: currDef.color }}
                            />
                            {currDef.name}
                            {isPlayerHeld ? ' (You)' : ''}
                          </span>
                        ) : (
                          <span className="px-2.5 py-1 rounded-xs border border-[#323a4a] bg-[#0b0e14] text-xs font-display font-bold text-[#94a3b8]">
                            Unknown
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Capital Control Summary per Faction */}
              <div className="pt-2 border-t border-[#2a3140]">
                <div className="text-[11px] font-display uppercase tracking-wider text-[#b8a98a] mb-2">
                  Capitals Controlled
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {orderedFactions.map((fid) => {
                    const known = isFactionKnown(fid);
                    const fDef = FACTIONS[fid];
                    const held = startingCapitals.filter((c) => c.owner === fid).length;
                    const totalCities = world.cities.filter((c) => c.owner === fid).length;
                    return (
                      <div
                        key={`dom-sum-${fid}`}
                        className="px-3 py-2 rounded-xs border border-[#2d3544] bg-[#11151d] flex items-center justify-between gap-2 text-xs"
                      >
                        <span className="font-display font-bold text-[#e8e1d1] truncate">
                          {known ? fDef.name : 'Unknown'}
                        </span>
                        <span className="font-mono-num font-bold text-[#e2be73] shrink-0">
                          {known
                            ? `${held}/${startingCapitals.length} (${totalCities}C)`
                            : 'Unknown'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {activeTab === 'science' && (
            <>
              <div className="px-3.5 py-2.5 rounded-xs border border-[#264b63] bg-[#0f1a24] text-xs text-[#bae6fd]">
                <strong className="font-display uppercase tracking-wider text-[#7dd3fc]">
                  Science Victory:
                </strong>{' '}
                Research Era V Capstone (<em>Heritage Apotheosis</em>) and complete the{' '}
                <strong className="text-white">Arcane Ascension Monument</strong> ({ASCENSION_GOLD_COST}G + {ASCENSION_SCIENCE_COST} Science) in any city.
              </div>

              <div className="space-y-2.5">
                {orderedFactions.map((fid) => {
                  const known = isFactionKnown(fid);
                  const fState = world.factions[fid];
                  const fDef = FACTIONS[fid];
                  const isPlayer = fid === world.playerFaction;

                  if (!known) {
                    return (
                      <div
                        key={`sci-${fid}`}
                        className="p-3.5 rounded-xs border border-[#2a3140] bg-[#0f131b] flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-11 h-11 rounded-xs bg-[#090c11] border border-[#323a4a] flex items-center justify-center shrink-0">
                            <Compass className="w-5 h-5 text-[#64748b]" />
                          </div>
                          <div>
                            <div className="font-display text-sm font-bold text-[#94a3b8]">
                              Unknown Realm
                            </div>
                            <div className="text-[11px] text-[#64748b] mt-0.5">
                              Era: Unknown · Techs: Unknown · Monument: Unknown
                            </div>
                          </div>
                        </div>
                        <span className="font-display text-xs font-bold text-[#64748b] uppercase">
                          Unknown
                        </span>
                      </div>
                    );
                  }

                  const techCount = fState.researchedTechIds.length;
                  const techPct = Math.min(100, Math.round((techCount / 35) * 100));
                  const bonuses = computeTechBonuses(fid, fState.researchedTechIds);
                  const monPct = fState.ascensionCompleted
                    ? 100
                    : Math.min(100, Math.round((fState.ascensionProgress / ASCENSION_SCIENCE_COST) * 100));

                  const monCity = fState.ascensionCityId
                    ? world.cities.find((c) => c.id === fState.ascensionCityId)
                    : null;
                  const monCityVisible =
                    monCity &&
                    (isPlayer ||
                      (playerVisibility[monCity.row]?.[monCity.col] ?? 'unexplored') !== 'unexplored');

                  let monumentStatus = 'Locked (Needs Era V Capstone)';
                  if (fState.ascensionCompleted) {
                    monumentStatus = 'Completed!';
                  } else if (fState.ascensionCityId) {
                    monumentStatus = `Constructing${monCityVisible && monCity ? ` in ${monCity.name}` : ''}: ${fState.ascensionProgress}/${ASCENSION_SCIENCE_COST} Sci`;
                  } else if (bonuses.ascensionProjectUnlocked) {
                    monumentStatus = `Unlocked — Ready to Build (${ASCENSION_GOLD_COST}G)`;
                  }

                  return (
                    <div
                      key={`sci-${fid}`}
                      className={`p-3.5 rounded-xs border ${
                        fState.isEliminated
                          ? 'border-[#292d36] bg-[#0c0e13] opacity-55'
                          : isPlayer
                          ? 'border-[#38bdf8]/75 bg-gradient-to-r from-[#101c28] to-[#12161e]'
                          : 'border-[#2d3a4b] bg-[#10151e]'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                        <div className="flex items-center gap-3 min-w-0">
                          <FactionSpritePreview
                            factionId={fid}
                            glowColor={fDef.colorGlow}
                            softColor={fDef.colorSoft}
                            size={44}
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-display text-sm sm:text-base font-bold text-[#f3ecdd] truncate">
                                {fDef.name}
                              </span>
                              {isPlayer && (
                                <span className="px-1.5 py-0.5 rounded-xs text-[10px] font-display font-bold uppercase bg-[#122a3a] text-[#7dd3fc] border border-[#38bdf8]/60">
                                  You
                                </span>
                              )}
                              {fState.isEliminated && (
                                <span className="px-1.5 py-0.5 rounded-xs text-[10px] font-display font-bold uppercase bg-[#2c1215] text-[#fca5a5] border border-[#7f1d1d]">
                                  Eliminated
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] font-mono-num text-[#cbd5e1] mt-0.5">
                              Era {ERA_ROMAN[fState.era]} ({ERA_NAMES[fState.era]}) ·{' '}
                              <span className="text-[#7dd3fc] font-semibold">{techCount}/35 Techs</span>
                            </div>
                          </div>
                        </div>

                        <div className="text-left sm:text-right shrink-0">
                          <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#e2be73]">
                            <Sparkles className="w-3.5 h-3.5 text-[#38bdf8] shrink-0" />
                            <span>{monumentStatus}</span>
                          </div>
                        </div>
                      </div>

                      {/* Dual Progress Bars: Techs & Monument */}
                      <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <div className="flex items-center justify-between text-[10px] font-mono-num text-[#9ca3af] mb-1">
                            <span>Technologies Researched</span>
                            <span className="text-[#7dd3fc]">{techCount}/35 ({techPct}%)</span>
                          </div>
                          <div className="h-2 bg-[#07090d] rounded-xs border border-[#243447] overflow-hidden">
                            <div
                              className="h-full bg-gradient-to-r from-[#0284c7] to-[#38bdf8] transition-all"
                              style={{ width: `${techPct}%` }}
                            />
                          </div>
                        </div>

                        <div>
                          <div className="flex items-center justify-between text-[10px] font-mono-num text-[#9ca3af] mb-1">
                            <span>Arcane Ascension Monument</span>
                            <span className="text-[#f4d791]">
                              {fState.ascensionCompleted
                                ? '250/250 (Complete)'
                                : `${fState.ascensionProgress}/${ASCENSION_SCIENCE_COST} Sci`}
                            </span>
                          </div>
                          <div className="h-2 bg-[#07090d] rounded-xs border border-[#3a3020] overflow-hidden">
                            <div
                              className="h-full bg-gradient-to-r from-[#a855f7] via-[#38bdf8] to-[#f5d78e] transition-all"
                              style={{ width: `${monPct}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {activeTab === 'economic' && (
            <>
              <div className="px-3.5 py-2.5 rounded-xs border border-[#6b532b] bg-[#19150d] text-xs text-[#f5e6c4]">
                <strong className="font-display uppercase tracking-wider text-[#f4d791]">
                  Economic Victory:
                </strong>{' '}
                Hold <strong className="text-white">{ECONOMIC_VICTORY_GOLD.toLocaleString()} Gold</strong> in treasury AND maintain{' '}
                <strong className="text-white">+{ECONOMIC_VICTORY_INCOME} Gold/turn</strong> net income simultaneously.
              </div>

              <div className="space-y-2.5">
                {orderedFactions.map((fid) => {
                  const known = isFactionKnown(fid);
                  const fState = world.factions[fid];
                  const fDef = FACTIONS[fid];
                  const isPlayer = fid === world.playerFaction;

                  if (!known) {
                    return (
                      <div
                        key={`econ-${fid}`}
                        className="p-3.5 rounded-xs border border-[#2a3140] bg-[#0f131b] flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-11 h-11 rounded-xs bg-[#090c11] border border-[#323a4a] flex items-center justify-center shrink-0">
                            <Compass className="w-5 h-5 text-[#64748b]" />
                          </div>
                          <div>
                            <div className="font-display text-sm font-bold text-[#94a3b8]">
                              Unknown Realm
                            </div>
                            <div className="text-[11px] text-[#64748b] mt-0.5">
                              Treasury: Unknown · Net Income: Unknown
                            </div>
                          </div>
                        </div>
                        <span className="font-display text-xs font-bold text-[#64748b] uppercase">
                          Unknown
                        </span>
                      </div>
                    );
                  }

                  const income = getFactionIncome(world, fid);
                  const goldPct = Math.min(
                    100,
                    Math.round((fState.gold / ECONOMIC_VICTORY_GOLD) * 100)
                  );
                  const incPct = Math.min(
                    100,
                    Math.round((income.gold / ECONOMIC_VICTORY_INCOME) * 100)
                  );
                  const goldMet = fState.gold >= ECONOMIC_VICTORY_GOLD;
                  const incMet = income.gold >= ECONOMIC_VICTORY_INCOME;

                  return (
                    <div
                      key={`econ-${fid}`}
                      className={`p-3.5 rounded-xs border ${
                        fState.isEliminated
                          ? 'border-[#292d36] bg-[#0c0e13] opacity-55'
                          : isPlayer
                          ? 'border-[#c59b49] bg-gradient-to-r from-[#1c1810] to-[#12161e]'
                          : 'border-[#3d3424] bg-[#111620]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <FactionSpritePreview
                            factionId={fid}
                            glowColor={fDef.colorGlow}
                            softColor={fDef.colorSoft}
                            size={44}
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-display text-sm sm:text-base font-bold text-[#f3ecdd] truncate">
                                {fDef.name}
                              </span>
                              {isPlayer && (
                                <span className="px-1.5 py-0.5 rounded-xs text-[10px] font-display font-bold uppercase bg-[#2a2211] text-[#f4d791] border border-[#8c6b32]">
                                  You
                                </span>
                              )}
                              {fState.isEliminated && (
                                <span className="px-1.5 py-0.5 rounded-xs text-[10px] font-display font-bold uppercase bg-[#2c1215] text-[#fca5a5] border border-[#7f1d1d]">
                                  Eliminated
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] font-mono-num text-[#d6cbb3] mt-0.5">
                              Treasury: <span className="text-[#f4d791] font-semibold">{fState.gold.toLocaleString()}G</span> · Income:{' '}
                              <span className="text-[#34d399] font-semibold">+{income.gold}G/t</span>
                            </div>
                          </div>
                        </div>

                        {goldMet && incMet && (
                          <span className="inline-flex items-center gap-1 px-2 py-1 rounded-xs bg-[#13291e] border border-[#34d399] text-[11px] font-display font-bold text-[#6ee7b7] shrink-0">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Ready</span>
                          </span>
                        )}
                      </div>

                      <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <div className="flex items-center justify-between text-[10px] font-mono-num text-[#9ca3af] mb-1">
                            <span className="inline-flex items-center gap-1">
                              {goldMet && <CheckCircle2 className="w-3 h-3 text-[#34d399]" />}
                              Gold Treasury
                            </span>
                            <span className={goldMet ? 'text-[#34d399] font-bold' : 'text-[#f4d791]'}>
                              {fState.gold.toLocaleString()} / {ECONOMIC_VICTORY_GOLD.toLocaleString()}g ({goldPct}%)
                            </span>
                          </div>
                          <div className="h-2 bg-[#07090d] rounded-xs border border-[#3a3020] overflow-hidden">
                            <div
                              className={`h-full transition-all ${
                                goldMet
                                  ? 'bg-[#34d399]'
                                  : 'bg-gradient-to-r from-[#9b7123] to-[#f4d791]'
                              }`}
                              style={{ width: `${goldPct}%` }}
                            />
                          </div>
                        </div>

                        <div>
                          <div className="flex items-center justify-between text-[10px] font-mono-num text-[#9ca3af] mb-1">
                            <span className="inline-flex items-center gap-1">
                              {incMet && <CheckCircle2 className="w-3 h-3 text-[#34d399]" />}
                              Net Gold / Turn
                            </span>
                            <span className={incMet ? 'text-[#34d399] font-bold' : 'text-[#e2be73]'}>
                              +{income.gold} / +{ECONOMIC_VICTORY_INCOME}/turn ({incPct}%)
                            </span>
                          </div>
                          <div className="h-2 bg-[#07090d] rounded-xs border border-[#3a3020] overflow-hidden">
                            <div
                              className={`h-full transition-all ${
                                incMet
                                  ? 'bg-[#34d399]'
                                  : 'bg-gradient-to-r from-[#059669] to-[#34d399]'
                              }`}
                              style={{ width: `${incPct}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
