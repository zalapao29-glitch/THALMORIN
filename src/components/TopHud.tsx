import { BookOpen, Coins, Compass, Crown, FlaskConical, Frown, Handshake, Hourglass, Landmark, RotateCcw, Save, Smile, Sparkles, Trophy, Volume2, VolumeX } from 'lucide-react';
import { getDifficultyConfig } from '../data/difficulty';
import { DOCTRINES, getDoctrineTierForEra, IDEOLOGIES } from '../data/doctrines';
import { getResolvedTechNode } from '../data/techTreeData';
import type { FactionHappinessSummary, FactionResourceSummary } from '../game/engine';
import { ERA_NAMES, ERA_ROMAN, FACTIONS } from '../game/factions';
import { DifficultyTier, FactionState } from '../game/types';

interface TopHudProps {
  turn: number;
  seedCode: string;
  difficulty?: DifficultyTier;
  playerState: FactionState;
  goldIncome: number;
  scienceIncome: number;
  happinessSummary: FactionHappinessSummary;
  resourceSummary: FactionResourceSummary;
  activeWarsCount: number;
  discoveredRivalsCount: number;
  wondersBuiltCount: number;
  activeWondersCount: number;
  ideologyUnlocked?: boolean;
  muted: boolean;
  isAiTurn: boolean;
  onToggleMute: () => void;
  onOpenResearch: () => void;
  onOpenDoctrine: () => void;
  onOpenWonders: () => void;
  onOpenDiplomacy: () => void;
  onOpenRankings: () => void;
  onOpenSaveLoad: () => void;
  onRegenerateMap: () => void;
  onNewCampaign: () => void;
}

export function TopHud({
  turn,
  seedCode,
  difficulty,
  playerState,
  goldIncome,
  scienceIncome,
  happinessSummary,
  resourceSummary,
  activeWarsCount,
  discoveredRivalsCount,
  wondersBuiltCount,
  activeWondersCount,
  ideologyUnlocked = false,
  muted,
  isAiTurn,
  onToggleMute,
  onOpenResearch,
  onOpenDoctrine,
  onOpenWonders,
  onOpenDiplomacy,
  onOpenRankings,
  onOpenSaveLoad,
  onRegenerateMap,
  onNewCampaign,
}: TopHudProps) {
  const faction = FACTIONS[playerState.id];
  const diffCfg = getDifficultyConfig(difficulty);
  const activeNode = playerState.activeTechId
    ? getResolvedTechNode(playerState.activeTechId, playerState.id)
    : null;
  const activePct = activeNode
    ? Math.min(100, Math.round((playerState.activeTechProgress / activeNode.scienceCost) * 100))
    : 0;
  const allResearched = playerState.researchedTechIds.length >= 35;
  const doctrineReady = playerState.era >= 2 && playerState.doctrine === null;
  const ideologyReady = ideologyUnlocked && !playerState.ideology;
  const freeTenets = playerState.freeIdeologyTenets ?? 0;
  const policyAttention = doctrineReady || ideologyReady || freeTenets > 0;
  const activeDoctrine = playerState.doctrine ? DOCTRINES[playerState.doctrine] : null;
  const activeIdeology = playerState.ideology ? IDEOLOGIES[playerState.ideology] : null;
  const activeDoctrineTier = playerState.doctrine ? getDoctrineTierForEra(playerState.era) : 0;
  const tierRoman =
    activeDoctrineTier === 3 ? 'III' : activeDoctrineTier === 2 ? 'II' : activeDoctrineTier === 1 ? 'I' : '';

  const happinessBreakdownText = [
    ...happinessSummary.sources.map(
      (s) => `${s.label}: ${s.delta >= 0 ? `+${s.delta}` : s.delta}`
    ),
    happinessSummary.isUnhappy
      ? `Penalty: ${happinessSummary.unhappyLabel}`
      : happinessSummary.isGoldenAge
      ? `Golden Age Active (${happinessSummary.goldenAgeTurns}t left): +20% Gold & +20% Production`
      : `Golden Age Progress: ${happinessSummary.goldenAgePoints}/${happinessSummary.goldenAgeTarget}`,
  ].join(' | ');

  const happinessTextColor =
    happinessSummary.unhappyTier === 3
      ? 'text-[#f87171]'
      : happinessSummary.unhappyTier === 2
      ? 'text-[#fb923c]'
      : happinessSummary.unhappyTier === 1
      ? 'text-[#facc15]'
      : 'text-[#6ee7b7]';
  const happinessIconColor =
    happinessSummary.unhappyTier === 3
      ? 'text-[#f87171]'
      : happinessSummary.unhappyTier === 2
      ? 'text-[#fb923c]'
      : happinessSummary.unhappyTier === 1
      ? 'text-[#facc15]'
      : 'text-[#34d399]';
  const happinessWrapClass =
    happinessSummary.unhappyTier === 3
      ? 'px-1.5 py-0.5 rounded-xs border border-[#ef4444]/80 bg-[#3a1215]/90 animate-pulse'
      : happinessSummary.unhappyTier === 2
      ? 'px-1.5 py-0.5 rounded-xs border border-[#fb923c]/60 bg-[#2a150b]/80'
      : happinessSummary.unhappyTier === 1
      ? 'px-1.5 py-0.5 rounded-xs border border-[#facc15]/45 bg-[#241e0b]/75'
      : '';

  return (
    <header className="relative w-full shrink-0 iron-panel border-x-0 border-t-0 border-b-2 border-b-[#785e30] px-2.5 py-1.5 2xl:py-0 2xl:h-14 2xl:px-5 flex flex-wrap 2xl:flex-nowrap items-center justify-between gap-x-3 gap-y-1.5 z-20 select-none">
      {/* Subtle bronze filigree hairline */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0.5 h-px bg-gradient-to-r from-transparent via-[#e2be73]/45 to-transparent" />

      {/* Left: Brand, Faction Name & Difficulty */}
      <div className="order-1 flex items-center gap-2 sm:gap-2.5 min-w-0 max-w-full sm:max-w-[46%] 2xl:max-w-none shrink">
        <span className="font-display font-extrabold text-sm sm:text-base xl:text-lg tracking-[0.12em] sm:tracking-[0.15em] text-[#f0d699] drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)] whitespace-nowrap shrink-0">
          THALMORIN
        </span>

        <div className="h-4 sm:h-5 w-px bg-[#594726] shrink-0" />

        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <span
            className="w-3 h-3 sm:w-3.5 sm:h-3.5 rounded-xs shrink-0 border border-[#c59b49]/70"
            style={{ backgroundColor: faction.color }}
          />
          <span className="font-display text-xs sm:text-sm font-bold tracking-wide text-[#f3ecdd] truncate">
            {faction.name}
          </span>
          <span
            className="px-1.5 py-0.5 rounded-xs border text-[10px] sm:text-[11px] font-display font-bold tracking-wide whitespace-nowrap shrink-0"
            style={{
              color: diffCfg.accentHex,
              borderColor: `${diffCfg.borderHex}80`,
              backgroundColor: diffCfg.surfaceHex,
            }}
            title={`${diffCfg.name} Difficulty (AI ${diffCfg.aiYieldPct}% Yields${
              diffCfg.aiCombatPct > 0 ? `, +${diffCfg.aiCombatPct}% Combat` : ''
            })`}
          >
            {diffCfg.name}
          </span>
        </div>
      </div>

      {/* Utility Controls (Row 1 right on tablet/laptop, far right on 2xl+) */}
      <div className="order-2 2xl:order-4 w-full sm:w-auto flex flex-wrap sm:flex-nowrap items-center justify-between sm:justify-end gap-1.5 shrink-0">
        <button
          type="button"
          onClick={onOpenDoctrine}
          title={
            doctrineReady
              ? 'Era II Reached! Choose your permanent Kingdom Doctrine'
              : ideologyReady
              ? 'Ideology Unlocked! Choose Freedom, Order, or Autocracy'
              : freeTenets > 0
              ? `${freeTenets} Free Ideology Tenet Pick${freeTenets > 1 ? 's' : ''} Available!`
              : activeDoctrine && activeIdeology
              ? `${activeDoctrine.name} (Tier ${tierRoman}) · Ideology: ${activeIdeology.name} (${playerState.ideologyTenets?.length ?? 0}/4 Tenets)`
              : activeDoctrine
              ? `${activeDoctrine.name} (Tier ${tierRoman}) · Ideologies unlock in Era III or 3 Buildings`
              : 'Doctrines (Era II) & Ideologies (Era III / 3 Buildings)'
          }
          aria-label="Open Doctrines and Ideologies"
          style={
            !policyAttention && activeDoctrine
              ? {
                  borderColor: activeDoctrine.borderHex,
                  backgroundColor: activeDoctrine.surfaceHex,
                  color: activeDoctrine.accentHex,
                }
              : undefined
          }
          className={`inline-flex items-center justify-center gap-1.5 min-w-[36px] min-h-[36px] px-2 lg:px-2.5 py-1.5 rounded-xs border text-xs transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            policyAttention
              ? 'border-[#f5d78e] bg-gradient-to-b from-[#d9b25f] to-[#9b7123] text-[#0c0f14] font-bold shadow-[0_0_14px_rgba(226,190,115,0.45)] hover:brightness-110'
              : activeDoctrine
              ? 'hover:brightness-115'
              : 'border-[#594726] bg-[#13171f] text-[#9ca3af] hover:border-[#c59b49] hover:text-white'
          }`}
        >
          <Crown
            className="w-4 h-4 sm:w-3.5 sm:h-3.5 shrink-0"
            style={
              policyAttention
                ? { color: '#0c0f14' }
                : activeDoctrine
                ? { color: activeDoctrine.accentHex }
                : { color: '#b8a98a' }
            }
          />
          <span className="hidden lg:inline font-display text-[11px] uppercase tracking-wider">
            {doctrineReady
              ? 'Doctrine!'
              : ideologyReady
              ? 'Ideology!'
              : freeTenets > 0
              ? `Tenet (${freeTenets})!`
              : activeIdeology
              ? activeIdeology.name
              : activeDoctrine
              ? activeDoctrine.name.split(' ')[0]
              : 'Policies'}
          </span>
          {activeDoctrine && tierRoman && !policyAttention && (
            <span className="font-mono-num px-1 py-0.5 rounded-xs text-[10px] font-bold leading-none bg-[#0b0e14]/80 border border-current/30">
              {tierRoman}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={onOpenWonders}
          title={`World Wonders (${wondersBuiltCount}/5 claimed${activeWondersCount > 0 ? ` · ${activeWondersCount} in progress` : ''})`}
          aria-label="Open World Wonders"
          className={`inline-flex items-center justify-center gap-1.5 min-w-[36px] min-h-[36px] px-2 lg:px-2.5 py-1.5 rounded-xs border text-xs transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            activeWondersCount > 0
              ? 'border-[#e2be73] bg-[#211b10] text-[#f5d78e] hover:brightness-115'
              : 'border-[#594726] bg-[#13171f] text-[#d6cbb3] hover:border-[#c59b49] hover:text-white'
          }`}
        >
          <Landmark className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-[#e2be73] shrink-0" />
          <span className="hidden lg:inline font-display text-[11px] uppercase tracking-wider">
            Wonders
          </span>
          <span className="font-mono-num px-1 py-0.5 rounded-xs text-[10px] font-bold leading-none bg-[#0b0e14]/80 border border-[#594726] text-[#f4d791]">
            {wondersBuiltCount}/5
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenRankings}
          title="World Rankings & Victory Progress"
          aria-label="Open World Rankings and Victory Progress"
          className="inline-flex items-center justify-center gap-1.5 min-w-[36px] min-h-[36px] px-2 lg:px-2.5 py-1.5 rounded-xs border border-[#6b532b] bg-[#161a21] text-xs text-[#f4d791] hover:border-[#e2be73] hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Trophy className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-[#e2be73] shrink-0" />
          <span className="hidden lg:inline font-display text-[11px] uppercase tracking-wider">
            Rankings
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenDiplomacy}
          title={
            activeWarsCount > 0
              ? `Diplomacy (${activeWarsCount} active war${activeWarsCount > 1 ? 's' : ''})`
              : `Diplomacy (${discoveredRivalsCount} discovered)`
          }
          aria-label="Open Diplomacy"
          className={`relative inline-flex items-center justify-center gap-1.5 min-w-[36px] min-h-[36px] px-2 lg:px-2.5 py-1.5 rounded-xs border text-xs transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            activeWarsCount > 0
              ? 'border-[#b91c1c] bg-[#2a1215] text-[#fecaca] hover:border-[#f87171]'
              : 'border-[#594726] bg-[#13171f] text-[#d6cbb3] hover:border-[#c59b49] hover:text-white'
          }`}
        >
          <Handshake
            className={`w-4 h-4 sm:w-3.5 sm:h-3.5 shrink-0 ${
              activeWarsCount > 0 ? 'text-[#f87171]' : 'text-[#e2be73]'
            }`}
          />
          <span className="hidden lg:inline font-display text-[11px] uppercase tracking-wider">
            Diplomacy
          </span>
          {activeWarsCount > 0 ? (
            <span className="font-mono-num px-1.5 py-0.5 rounded-xs text-[10px] font-bold leading-none bg-[#dc2626] text-white">
              {activeWarsCount}
            </span>
          ) : discoveredRivalsCount > 0 ? (
            <span className="font-mono-num px-1.5 py-0.5 rounded-xs text-[10px] font-bold leading-none bg-[#0b0e14] text-[#34d399] border border-[#1f4f3c]">
              {discoveredRivalsCount}
            </span>
          ) : null}
        </button>

        <button
          type="button"
          disabled={isAiTurn}
          onClick={onRegenerateMap}
          title={`Generate New Map (Current Seed ${seedCode})`}
          aria-label="Generate New Map"
          className="inline-flex items-center justify-center gap-1.5 min-w-[36px] min-h-[36px] px-2 lg:px-2.5 py-1.5 rounded-xs border border-[#594726] bg-[#13171f] text-xs text-[#d6cbb3] hover:border-[#c59b49] hover:text-white disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Compass className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-[#e2be73] shrink-0" />
          <span className="hidden lg:inline font-display text-[11px] uppercase tracking-wider">
            New Map
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenSaveLoad}
          title="Save or Load Campaign"
          aria-label="Open Save and Load Menu"
          className="inline-flex items-center justify-center gap-1.5 min-w-[36px] min-h-[36px] px-2 lg:px-2.5 py-1.5 rounded-xs border border-[#594726] bg-[#13171f] text-xs text-[#d6cbb3] hover:border-[#c59b49] hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Save className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-[#e2be73] shrink-0" />
          <span className="hidden lg:inline font-display text-[11px] uppercase tracking-wider">
            Saves
          </span>
        </button>

        <button
          type="button"
          onClick={onToggleMute}
          title={muted ? 'Unmute Sound' : 'Mute Sound'}
          aria-label={muted ? 'Unmute Sound' : 'Mute Sound'}
          className="inline-flex items-center justify-center min-w-[36px] min-h-[36px] p-2 rounded-xs border border-[#594726] bg-[#13171f] text-[#d6cbb3] hover:border-[#c59b49] hover:text-white transition-colors cursor-pointer shrink-0"
        >
          {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>

        <button
          type="button"
          onClick={onNewCampaign}
          title="Return to Faction Select"
          aria-label="New Campaign"
          className="inline-flex items-center justify-center min-w-[36px] min-h-[36px] p-2 rounded-xs border border-[#594726] bg-[#13171f] text-[#d6cbb3] hover:border-[#c59b49] hover:text-white transition-colors cursor-pointer shrink-0"
        >
          <RotateCcw className="w-4 h-4" />
        </button>
      </div>

      {/* Row 2 below 2xl: Explicit TURN counter + Resource Counters + Tech Tree CTA */}
      <div className="order-3 w-full 2xl:w-auto flex items-center justify-between gap-2 2xl:contents">
        {/* Center: TURN [N], Gold, Science, Happiness, Golden Age, Strategic Resources, Era */}
        <div className="2xl:order-2 flex-1 2xl:flex-initial flex items-center justify-between sm:justify-center gap-2 sm:gap-2.5 2xl:gap-3 text-xs md:text-sm filigree-inset px-2.5 py-1.5 2xl:px-3 rounded-xs min-w-0 overflow-x-auto">
          <div
            className="flex items-center gap-1.5 px-2 py-0.5 rounded-xs border border-[#785e30]/70 bg-[#18140d] whitespace-nowrap shrink-0"
            title={`Campaign Turn ${turn}`}
            aria-label={`Turn ${turn}`}
          >
            <Hourglass className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#e2be73] shrink-0" />
            <span className="font-display font-bold text-[#e2be73] text-[11px] sm:text-xs uppercase tracking-wider">
              TURN{' '}
              <span className="font-mono-num text-[#fef3c7] text-xs sm:text-sm font-extrabold">
                {turn}
              </span>
            </span>
          </div>

          <div className="h-3.5 sm:h-4 w-px bg-[#4a3b20] shrink-0" />

          <div className="flex items-center gap-1 whitespace-nowrap shrink-0">
            <Coins className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#e2be73] shrink-0" />
            <span className="font-mono-num font-semibold text-[#f3ecdd]">{playerState.gold}</span>
            <span className="font-mono-num text-[11px] sm:text-xs text-[#9ca3af]">
              +{goldIncome}
              <span className="hidden sm:inline">/t</span>
            </span>
          </div>

          <div className="h-3.5 sm:h-4 w-px bg-[#4a3b20] shrink-0" />

          <div
            className="flex items-center gap-1 whitespace-nowrap shrink-0"
            title={
              activeNode
                ? `Active Research: ${activeNode.name} (${playerState.activeTechProgress}/${activeNode.scienceCost})`
                : `${playerState.science} banked Science`
            }
          >
            <FlaskConical className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#38bdf8] shrink-0" />
            <span className="font-mono-num font-semibold text-[#7dd3fc]">
              +{scienceIncome}
              <span className="hidden sm:inline">/t</span>
            </span>
          </div>

          <div className="h-3.5 sm:h-4 w-px bg-[#4a3b20] shrink-0" />

          {/* Empire Happiness & Golden Age Meter */}
          <div
            className={`flex items-center gap-1.5 whitespace-nowrap shrink-0 ${happinessWrapClass}`}
            title={happinessBreakdownText}
            aria-label={`Empire Happiness ${happinessSummary.netHappiness}`}
          >
            {happinessSummary.isUnhappy ? (
              <Frown className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${happinessIconColor} shrink-0`} />
            ) : (
              <Smile className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${happinessIconColor} shrink-0`} />
            )}
            <span className={`font-mono-num font-bold ${happinessTextColor}`}>
              {happinessSummary.netHappiness >= 0
                ? `+${happinessSummary.netHappiness}`
                : happinessSummary.netHappiness}
            </span>
            {happinessSummary.unhappyTier >= 2 && (
              <span className={`hidden sm:inline font-display text-[10px] font-bold uppercase ${happinessTextColor}`}>
                {happinessSummary.unhappyTier === 3 ? 'Revolt!' : 'Very Unhappy'}
              </span>
            )}
            {happinessSummary.isGoldenAge ? (
              <span className="inline-flex items-center gap-1 font-mono-num text-[11px] font-bold text-[#fbbf24]">
                <Sparkles className="w-3 h-3 shrink-0" />
                <span>GA {happinessSummary.goldenAgeTurns}t</span>
              </span>
            ) : (
              <span className="hidden sm:inline font-mono-num text-[11px] text-[#e2be73]">
                {happinessSummary.goldenAgePoints}/100
              </span>
            )}
          </div>

          {/* Strategic Resources Available */}
          <div className="h-3.5 sm:h-4 w-px bg-[#4a3b20] hidden lg:block shrink-0" />
          <div
            className="hidden lg:flex items-center gap-2 font-mono-num text-[11px] whitespace-nowrap shrink-0"
            title={`Strategic Resources Available — Warhorses: ${resourceSummary.strategic.warhorses.available}/${resourceSummary.strategic.warhorses.supply} | Iron: ${resourceSummary.strategic.iron.available}/${resourceSummary.strategic.iron.supply} | Mithril: ${resourceSummary.strategic.mithril.available}/${resourceSummary.strategic.mithril.supply}`}
          >
            <span className="text-[#fbbf24]">
              Horses {resourceSummary.strategic.warhorses.available}/{resourceSummary.strategic.warhorses.supply}
            </span>
            <span className="text-[#cbd5e1]">
              Iron {resourceSummary.strategic.iron.available}/{resourceSummary.strategic.iron.supply}
            </span>
            <span className="text-[#7dd3fc]">
              Mithril {resourceSummary.strategic.mithril.available}/{resourceSummary.strategic.mithril.supply}
            </span>
          </div>

          <div className="h-4 w-px bg-[#4a3b20] hidden md:block shrink-0" />

          <div className="hidden md:flex items-center gap-2 whitespace-nowrap shrink-0">
            <span className="font-display font-bold text-[#e2be73]">
              Era {ERA_ROMAN[playerState.era]}
            </span>
            <span className="text-[#7a6439] hidden xl:inline" aria-hidden="true">·</span>
            <span className="font-display text-xs text-[#d6cbb3] hidden xl:inline">
              {ERA_NAMES[playerState.era]}
            </span>
          </div>
        </div>

        {/* Tech Tree CTA with Active Progress */}
        <div className="2xl:order-3 shrink-0">
          <button
            type="button"
            onClick={onOpenResearch}
            title={
              activeNode
                ? `Active: ${activeNode.name} (${playerState.activeTechProgress}/${activeNode.scienceCost} Science)`
                : 'Open 5-Era Tech Tree'
            }
            className={`relative overflow-hidden inline-flex items-center justify-center gap-1.5 sm:gap-2 min-h-[36px] px-2.5 sm:px-3.5 py-1.5 rounded-xs text-[11px] sm:text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              !activeNode && !allResearched
                ? 'bg-gradient-to-b from-[#d9b25f] to-[#9b7123] text-[#0c0f14] border border-[#f5d78e] shadow-[0_0_16px_rgba(197,155,73,0.4)] hover:brightness-110'
                : 'bg-[#161c26] text-[#f3ecdd] border border-[#5a7594] hover:border-[#38bdf8] hover:bg-[#1a2432]'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5 shrink-0" />
            <span className="font-display tracking-wider uppercase truncate max-w-[105px] sm:max-w-[155px]">
              {activeNode ? activeNode.name : allResearched ? 'Tech Tree' : 'Select Tech'}
            </span>
            {activeNode ? (
              <span className="font-mono-num px-1.5 py-0.5 rounded-xs text-[10px] sm:text-[11px] font-bold leading-none bg-[#0b0e14] text-[#7dd3fc] border border-[#2d455e]">
                {playerState.activeTechProgress}/{activeNode.scienceCost}
              </span>
            ) : (
              <span
                className={`font-mono-num px-1.5 py-0.5 rounded-xs text-[10px] sm:text-[11px] font-bold leading-none ${
                  !allResearched
                    ? 'bg-[#0c0f14]/20 text-[#0c0f14]'
                    : 'bg-[#0b0e14] text-[#e2be73] border border-[#4a3b20]'
                }`}
              >
                {playerState.researchedTechIds.length}/35
              </span>
            )}
            {activeNode && (
              <span
                className="absolute left-0 bottom-0 h-0.5 bg-[#38bdf8] transition-all"
                style={{ width: `${activePct}%` }}
              />
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
