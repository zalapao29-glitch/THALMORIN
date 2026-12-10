import { BookOpen, Coins, Compass, Crown, FlaskConical, Handshake, Hourglass, Landmark, RotateCcw, Save, Trophy, Volume2, VolumeX } from 'lucide-react';
import { getDifficultyConfig } from '../data/difficulty';
import { DOCTRINES, getDoctrineTierForEra } from '../data/doctrines';
import { getResolvedTechNode } from '../data/techTreeData';
import { ERA_NAMES, ERA_ROMAN, FACTIONS } from '../game/factions';
import { DifficultyTier, FactionState } from '../game/types';

interface TopHudProps {
  turn: number;
  seedCode: string;
  difficulty?: DifficultyTier;
  playerState: FactionState;
  goldIncome: number;
  scienceIncome: number;
  activeWarsCount: number;
  discoveredRivalsCount: number;
  wondersBuiltCount: number;
  activeWondersCount: number;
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
  activeWarsCount,
  discoveredRivalsCount,
  wondersBuiltCount,
  activeWondersCount,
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
  const activeDoctrine = playerState.doctrine ? DOCTRINES[playerState.doctrine] : null;
  const activeDoctrineTier = playerState.doctrine ? getDoctrineTierForEra(playerState.era) : 0;
  const tierRoman =
    activeDoctrineTier === 3 ? 'III' : activeDoctrineTier === 2 ? 'II' : activeDoctrineTier === 1 ? 'I' : '';

  return (
    <header className="relative w-full shrink-0 iron-panel border-x-0 border-t-0 border-b-2 border-b-[#785e30] px-2.5 py-1.5 xl:py-0 xl:h-14 xl:px-5 flex flex-wrap xl:flex-nowrap items-center justify-between gap-x-3 gap-y-1.5 z-20 select-none">
      {/* Subtle bronze filigree hairline */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0.5 h-px bg-gradient-to-r from-transparent via-[#e2be73]/45 to-transparent" />

      {/* Left: Brand & Faction Banner */}
      <div className="order-1 flex items-center gap-2 sm:gap-2.5 min-w-0 flex-1 xl:flex-initial">
        <span className="font-display font-extrabold text-sm sm:text-base xl:text-lg tracking-[0.14em] xl:tracking-[0.16em] text-[#f0d699] drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)] whitespace-nowrap shrink-0">
          THALMORIN
        </span>

        <div className="h-4 sm:h-5 w-px bg-[#594726] shrink-0" />

        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <span
            className="w-3 h-3 sm:w-3.5 sm:h-3.5 rounded-xs shrink-0 border border-[#c59b49]/70"
            style={{ backgroundColor: faction.color }}
          />
          <span className="font-display text-xs sm:text-sm font-bold tracking-wide text-[#f3ecdd] truncate max-w-[95px] sm:max-w-[165px] xl:max-w-[140px] 2xl:max-w-none">
            {faction.name}
          </span>
          <span className="md:hidden font-display text-[11px] font-bold text-[#e2be73] whitespace-nowrap shrink-0">
            · Era {ERA_ROMAN[playerState.era]}
          </span>
          <span
            className="hidden sm:inline font-display text-[11px] font-bold tracking-wide whitespace-nowrap shrink-0"
            style={{ color: diffCfg.accentHex }}
            title={`${diffCfg.name} Difficulty (AI ${diffCfg.aiYieldPct}% Yields${
              diffCfg.aiCombatPct > 0 ? `, +${diffCfg.aiCombatPct}% Combat` : ''
            })`}
          >
            · {diffCfg.name}
          </span>
        </div>
      </div>

      {/* Utility Controls (Row 1 right below xl, far right on xl+) */}
      <div className="order-2 xl:order-4 flex items-center justify-end gap-1.5 shrink-0">
        <button
          type="button"
          onClick={onOpenDoctrine}
          title={
            doctrineReady
              ? 'Era II Reached! Choose your permanent Kingdom Doctrine'
              : activeDoctrine
              ? `${activeDoctrine.name} (Tier ${tierRoman})`
              : 'Doctrines & Ideologies (Unlocks in Era II)'
          }
          aria-label="Open Doctrines"
          style={
            activeDoctrine
              ? {
                  borderColor: activeDoctrine.borderHex,
                  backgroundColor: activeDoctrine.surfaceHex,
                  color: activeDoctrine.accentHex,
                }
              : undefined
          }
          className={`inline-flex items-center justify-center gap-1.5 min-w-[38px] min-h-[38px] sm:min-h-[36px] px-2 sm:px-2.5 py-1.5 rounded-xs border text-xs transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            doctrineReady
              ? 'border-[#f5d78e] bg-gradient-to-b from-[#d9b25f] to-[#9b7123] text-[#0c0f14] font-bold shadow-[0_0_14px_rgba(226,190,115,0.45)] hover:brightness-110'
              : activeDoctrine
              ? 'hover:brightness-115'
              : 'border-[#594726] bg-[#13171f] text-[#9ca3af] hover:border-[#c59b49] hover:text-white'
          }`}
        >
          <Crown
            className="w-4 h-4 sm:w-3.5 sm:h-3.5 shrink-0"
            style={
              doctrineReady
                ? { color: '#0c0f14' }
                : activeDoctrine
                ? { color: activeDoctrine.accentHex }
                : { color: '#b8a98a' }
            }
          />
          <span className="hidden sm:inline font-display text-[11px] uppercase tracking-wider">
            {doctrineReady ? 'Doctrine!' : activeDoctrine ? activeDoctrine.name.split(' ')[0] : 'Doctrine'}
          </span>
          {activeDoctrine && tierRoman && (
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
          className={`inline-flex items-center justify-center gap-1.5 min-w-[38px] min-h-[38px] sm:min-h-[36px] px-2 sm:px-2.5 py-1.5 rounded-xs border text-xs transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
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
          className="inline-flex items-center justify-center gap-1.5 min-w-[38px] min-h-[38px] sm:min-h-[36px] px-2 sm:px-2.5 py-1.5 rounded-xs border border-[#6b532b] bg-[#161a21] text-xs text-[#f4d791] hover:border-[#e2be73] hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Trophy className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-[#e2be73] shrink-0" />
          <span className="hidden sm:inline font-display text-[11px] uppercase tracking-wider">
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
          className={`relative inline-flex items-center justify-center gap-1.5 min-w-[38px] min-h-[38px] sm:min-h-[36px] px-2 sm:px-2.5 py-1.5 rounded-xs border text-xs transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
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
          <span className="hidden sm:inline font-display text-[11px] uppercase tracking-wider">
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
          className="inline-flex items-center justify-center gap-1.5 min-w-[38px] min-h-[38px] sm:min-h-[36px] px-2 sm:px-2.5 py-1.5 rounded-xs border border-[#594726] bg-[#13171f] text-xs text-[#d6cbb3] hover:border-[#c59b49] hover:text-white disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Compass className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-[#e2be73] shrink-0" />
          <span className="hidden sm:inline font-display text-[11px] uppercase tracking-wider">
            New Map
          </span>
          <span className="font-mono-num text-[11px] text-[#a89f8c] hidden xl:inline">
            {seedCode}
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenSaveLoad}
          title="Save or Load Campaign"
          aria-label="Open Save and Load Menu"
          className="inline-flex items-center justify-center gap-1.5 min-w-[38px] min-h-[38px] sm:min-h-[36px] px-2 sm:px-2.5 py-1.5 rounded-xs border border-[#594726] bg-[#13171f] text-xs text-[#d6cbb3] hover:border-[#c59b49] hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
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
          className="inline-flex items-center justify-center min-w-[38px] min-h-[38px] sm:min-h-[36px] sm:min-w-[36px] p-2 rounded-xs border border-[#594726] bg-[#13171f] text-[#d6cbb3] hover:border-[#c59b49] hover:text-white transition-colors cursor-pointer"
        >
          {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>

        <button
          type="button"
          onClick={onNewCampaign}
          title="Return to Faction Select"
          aria-label="New Campaign"
          className="inline-flex items-center justify-center min-w-[38px] min-h-[38px] sm:min-h-[36px] sm:min-w-[36px] p-2 rounded-xs border border-[#594726] bg-[#13171f] text-[#d6cbb3] hover:border-[#c59b49] hover:text-white transition-colors cursor-pointer"
        >
          <RotateCcw className="w-4 h-4" />
        </button>
      </div>

      {/* Row 2 below xl: Resources + Tech Tree CTA */}
      <div className="order-3 w-full flex items-center justify-between gap-2 xl:contents">
        {/* Center: Turn, Gold, Science, Era */}
        <div className="xl:order-2 flex-1 xl:flex-initial flex items-center justify-between sm:justify-center gap-2 sm:gap-3 xl:gap-3.5 text-xs md:text-sm filigree-inset px-2.5 py-1.5 xl:px-3.5 xl:py-1.5 rounded-xs min-w-0">
          <div
            className="flex items-center gap-1.5 whitespace-nowrap shrink-0"
            title={`Campaign Turn ${turn}`}
          >
            <Hourglass className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#e2be73] shrink-0" />
            <span className="font-display font-bold text-[#e2be73] text-[11px] sm:text-xs uppercase tracking-wider">
              TURN{' '}
              <span className="font-mono-num text-[#f3ecdd] text-xs sm:text-sm">{turn}</span>
            </span>
          </div>

          <div className="h-3.5 sm:h-4 w-px bg-[#4a3b20] shrink-0" />

          <div className="flex items-center gap-1 whitespace-nowrap">
            <Coins className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#e2be73] shrink-0" />
            <span className="font-mono-num font-semibold text-[#f3ecdd]">{playerState.gold}</span>
            <span className="font-mono-num text-[11px] sm:text-xs text-[#9ca3af]">
              +{goldIncome}
              <span className="hidden sm:inline">/t</span>
            </span>
          </div>

          <div className="h-3.5 sm:h-4 w-px bg-[#4a3b20] shrink-0" />

          <div
            className="flex items-center gap-1 whitespace-nowrap"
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

          <div className="h-4 w-px bg-[#4a3b20] hidden md:block" />

          <div className="hidden md:flex items-center gap-2 whitespace-nowrap">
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
        <div className="xl:order-3 shrink-0">
          <button
            type="button"
            onClick={onOpenResearch}
            title={
              activeNode
                ? `Active: ${activeNode.name} (${playerState.activeTechProgress}/${activeNode.scienceCost} Science)`
                : 'Open 5-Era Tech Tree'
            }
            className={`relative overflow-hidden inline-flex items-center justify-center gap-1.5 sm:gap-2 min-h-[38px] sm:min-h-[36px] px-3 sm:px-3.5 py-1.5 rounded-xs text-[11px] sm:text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              !activeNode && !allResearched
                ? 'bg-gradient-to-b from-[#d9b25f] to-[#9b7123] text-[#0c0f14] border border-[#f5d78e] shadow-[0_0_16px_rgba(197,155,73,0.4)] hover:brightness-110'
                : 'bg-[#161c26] text-[#f3ecdd] border border-[#5a7594] hover:border-[#38bdf8] hover:bg-[#1a2432]'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5 shrink-0" />
            <span className="font-display tracking-wider uppercase truncate max-w-[115px] sm:max-w-[155px]">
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
