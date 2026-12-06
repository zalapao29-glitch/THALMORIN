import { Coins, FlaskConical, Volume2, VolumeX, ArrowUpCircle, RotateCcw, Compass } from 'lucide-react';
import { ERA_ADVANCE_COST, ERA_NAMES, ERA_ROMAN, FACTIONS } from '../game/factions';
import { FactionState } from '../game/types';
import { canAdvanceEra } from '../game/engine';

interface TopHudProps {
  turn: number;
  seedCode: string;
  playerState: FactionState;
  goldIncome: number;
  scienceIncome: number;
  muted: boolean;
  isAiTurn: boolean;
  onToggleMute: () => void;
  onAdvanceEra: () => void;
  onRegenerateMap: () => void;
  onNewCampaign: () => void;
}

export function TopHud({
  turn,
  seedCode,
  playerState,
  goldIncome,
  scienceIncome,
  muted,
  isAiTurn,
  onToggleMute,
  onAdvanceEra,
  onRegenerateMap,
  onNewCampaign,
}: TopHudProps) {
  const faction = FACTIONS[playerState.id];
  const nextCost = ERA_ADVANCE_COST[playerState.era];
  const canAdvance = !isAiTurn && canAdvanceEra(playerState);

  return (
    <header className="relative h-14 w-full shrink-0 iron-panel border-x-0 border-t-0 border-b-2 border-b-[#785e30] px-5 flex items-center justify-between gap-4 z-20 select-none">
      {/* Subtle bronze filigree hairline */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0.5 h-px bg-gradient-to-r from-transparent via-[#e2be73]/45 to-transparent" />

      {/* Left: Brand & Faction Banner */}
      <div className="flex items-center gap-3.5 min-w-0">
        <span className="font-display font-extrabold text-lg tracking-[0.16em] text-[#f0d699] drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)] whitespace-nowrap shrink-0">
          VALDRIS
        </span>

        <div className="h-5 w-px bg-[#594726]" />

        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className="w-3.5 h-3.5 rounded-xs shrink-0 border border-[#c59b49]/70"
            style={{ backgroundColor: faction.color }}
          />
          <span className="font-display text-sm font-bold tracking-wide text-[#f3ecdd] truncate">
            {faction.name}
          </span>
        </div>
      </div>

      {/* Center: Turn, Gold, Science, Era */}
      <div className="flex items-center gap-4 md:gap-5 text-xs md:text-sm filigree-inset px-4 py-1.5 rounded-xs">
        <div className="flex items-center gap-2 whitespace-nowrap">
          <span className="font-display text-[#b8a98a] text-[11px] uppercase tracking-wider">Turn</span>
          <span className="font-mono-num font-semibold text-[#f3ecdd] text-sm">{turn}</span>
        </div>

        <div className="h-4 w-px bg-[#4a3b20]" />

        <div className="flex items-center gap-1.5 whitespace-nowrap">
          <Coins className="w-4 h-4 text-[#e2be73]" />
          <span className="font-mono-num font-semibold text-[#f3ecdd]">{playerState.gold}</span>
          <span className="font-mono-num text-xs text-[#9ca3af]">+{goldIncome}/t</span>
        </div>

        <div className="h-4 w-px bg-[#4a3b20]" />

        <div className="flex items-center gap-1.5 whitespace-nowrap">
          <FlaskConical className="w-4 h-4 text-[#60a5fa]" />
          <span className="font-mono-num font-semibold text-[#f3ecdd]">{playerState.science}</span>
          <span className="font-mono-num text-xs text-[#9ca3af]">+{scienceIncome}/t</span>
        </div>

        <div className="h-4 w-px bg-[#4a3b20] hidden md:block" />

        <div className="hidden md:flex items-center gap-2 whitespace-nowrap">
          <span className="font-display font-bold text-[#e2be73]">
            Era {ERA_ROMAN[playerState.era]}
          </span>
          <span className="text-[#7a6439]" aria-hidden="true">·</span>
          <span className="font-display text-xs text-[#d6cbb3]">{ERA_NAMES[playerState.era]}</span>
        </div>
      </div>

      {/* Right: Advance Era CTA, New Map Seed & Controls */}
      <div className="flex items-center gap-2 shrink-0">
        {nextCost ? (
          <button
            type="button"
            disabled={!canAdvance}
            onClick={onAdvanceEra}
            className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xs text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
              canAdvance
                ? 'bg-gradient-to-b from-[#d9b25f] to-[#9b7123] text-[#0c0f14] border border-[#f5d78e] shadow-[0_0_16px_rgba(197,155,73,0.4)] hover:brightness-110 cursor-pointer'
                : 'bg-[#171b23] text-[#7c8594] border border-[#433722] cursor-not-allowed'
            }`}
          >
            <ArrowUpCircle className="w-3.5 h-3.5 shrink-0" />
            <span className="font-display tracking-wider uppercase">Advance Era</span>
            <span className="font-mono-num opacity-90">
              ({nextCost.science}S · {nextCost.gold}G)
            </span>
          </button>
        ) : (
          <span className="font-display text-xs font-bold text-[#e2be73] tracking-wider uppercase px-2 whitespace-nowrap">
            Max Era V
          </span>
        )}

        <button
          type="button"
          disabled={isAiTurn}
          onClick={onRegenerateMap}
          title={`Generate New Map (Current Seed ${seedCode})`}
          className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xs border border-[#594726] bg-[#13171f] text-xs text-[#d6cbb3] hover:border-[#c59b49] hover:text-white disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Compass className="w-3.5 h-3.5 text-[#e2be73] shrink-0" />
          <span className="font-display text-[11px] uppercase tracking-wider">New Map</span>
          <span className="font-mono-num text-[11px] text-[#a89f8c] hidden xl:inline">
            {seedCode}
          </span>
        </button>

        <button
          type="button"
          onClick={onToggleMute}
          title={muted ? 'Unmute Sound' : 'Mute Sound'}
          aria-label={muted ? 'Unmute Sound' : 'Mute Sound'}
          className="p-2 rounded-xs border border-[#594726] bg-[#13171f] text-[#d6cbb3] hover:border-[#c59b49] hover:text-white transition-colors cursor-pointer"
        >
          {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>

        <button
          type="button"
          onClick={onNewCampaign}
          title="Return to Faction Select"
          aria-label="New Campaign"
          className="p-2 rounded-xs border border-[#594726] bg-[#13171f] text-[#d6cbb3] hover:border-[#c59b49] hover:text-white transition-colors cursor-pointer"
        >
          <RotateCcw className="w-4 h-4" />
        </button>
      </div>
    </header>
  );
}
