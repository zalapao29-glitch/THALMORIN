import { Shield, Swords, Sparkles, Compass, Play, Award } from 'lucide-react';
import { DIFFICULTY_LIST } from '../data/difficulty';
import { ERA_ROMAN, FACTION_LIST } from '../game/factions';
import { SaveMetadata } from '../game/saveLoad';
import { DifficultyTier, Era, FactionId } from '../game/types';
import { soundEngine } from '../game/audio';
import { FactionSpritePreview } from './FactionSpritePreview';

interface FactionSelectProps {
  selectedFaction: FactionId;
  onSelectFaction: (id: FactionId) => void;
  selectedDifficulty: DifficultyTier;
  onSelectDifficulty: (tier: DifficultyTier) => void;
  onStartCampaign: () => void;
  autoSaveMeta: SaveMetadata | null;
  onContinueCampaign: () => void;
  mapSeed: string;
  onRegenerateSeed: () => void;
}

export function FactionSelect({
  selectedFaction,
  onSelectFaction,
  selectedDifficulty,
  onSelectDifficulty,
  onStartCampaign,
  autoSaveMeta,
  onContinueCampaign,
  mapSeed,
  onRegenerateSeed,
}: FactionSelectProps) {
  const eras: Era[] = [1, 2, 3, 4, 5];

  return (
    <div className="h-dvh w-screen overflow-hidden bg-[#0a0d12] flex flex-col justify-between px-3.5 py-3 sm:px-6 sm:py-4 select-none">
      {/* Atmospheric subtle radial lighting */}
      <div
        className="pointer-events-none fixed inset-0 opacity-45"
        style={{
          background:
            'radial-gradient(circle at 50% 15%, rgba(197, 155, 73, 0.14), transparent 55%), radial-gradient(circle at 50% 100%, rgba(30, 41, 59, 0.35), transparent 60%)',
        }}
      />

      {/* Header */}
      <header className="relative z-10 flex items-end justify-between border-b border-[#594726]/70 pb-3 max-w-[1360px] w-full mx-auto shrink-0">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl md:text-4xl font-extrabold tracking-[0.16em] text-[#f0d699] drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]">
            THALMORIN
          </h1>
          <p className="text-xs md:text-sm text-[#a89f8c] mt-0.5 tracking-wide">
            Turn-Based Dark Fantasy Hex Strategy · 16×12 Procedural Realm · 5 Eras of War
          </p>
        </div>

        <div className="hidden sm:flex items-center gap-6 text-xs text-[#a89f8c]">
          <span className="flex items-center gap-1.5">
            <Swords className="w-3.5 h-3.5 text-[#c59b49]" />
            <span>1 Player vs 2 Rival AI Factions</span>
          </span>
          <span aria-hidden="true">·</span>
          <span className="flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-[#c59b49]" />
            <span>Conquer All Capitals &amp; Armies</span>
          </span>
        </div>
      </header>

      {/* Main Content: Difficulty Selector + 6 Factions Grid */}
      <main className="relative z-10 flex-1 min-h-0 max-w-[1360px] w-full mx-auto py-2.5 sm:py-3 flex flex-col gap-2.5 sm:gap-3 overflow-y-auto lg:overflow-hidden">
        {/* 4-Tier Difficulty Selector */}
        <section
          aria-label="Campaign Difficulty"
          className="shrink-0 iron-panel rounded-xs border border-[#594726] p-2 sm:p-2.5"
        >
          <div className="flex flex-col lg:flex-row lg:items-center gap-2 lg:gap-3">
            <div className="flex items-center gap-2 shrink-0 px-1">
              <Award className="w-4 h-4 text-[#e2be73] shrink-0" />
              <span className="font-display text-xs font-bold uppercase tracking-wider text-[#f0d699]">
                Difficulty
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 flex-1">
              {DIFFICULTY_LIST.map((tier) => {
                const active = selectedDifficulty === tier.id;
                return (
                  <button
                    key={tier.id}
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      onSelectDifficulty(tier.id);
                    }}
                    style={
                      active
                        ? {
                            borderColor: tier.borderHex,
                            backgroundColor: tier.surfaceHex,
                          }
                        : undefined
                    }
                    className={`min-h-[44px] px-2.5 py-1.5 rounded-xs border text-left transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-[#e2be73] ${
                      active
                        ? 'shadow-[0_0_14px_rgba(197,155,73,0.18)]'
                        : 'border-[#322c22] bg-[#10141c] hover:border-[#6b532b] hover:bg-[#151a24]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="font-display text-xs sm:text-sm font-bold tracking-wide whitespace-nowrap"
                        style={{ color: active ? tier.accentHex : '#e8e1d1' }}
                      >
                        {tier.name}
                      </span>
                      <span className="font-mono-num text-[10px] sm:text-[11px] font-semibold text-[#cbd5e1] whitespace-nowrap">
                        AI {tier.aiYieldPct}%
                        {tier.aiCombatPct > 0 ? ` · +${tier.aiCombatPct}% Str` : ''}
                      </span>
                    </div>
                    <div className="text-[10px] sm:text-[11px] text-[#9ca3af] truncate mt-0.5">
                      {tier.startingSummary}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-3 lg:flex-1 lg:min-h-0">
          {FACTION_LIST.map((faction) => {
            const isSelected = selectedFaction === faction.id;
            return (
              <button
                key={faction.id}
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  onSelectFaction(faction.id);
                }}
                className={`text-left rounded-xs p-3.5 sm:p-4 transition-all duration-150 flex flex-col justify-between cursor-pointer focus-visible:outline-2 focus-visible:outline-[#e2be73] ${
                  isSelected
                    ? 'iron-panel border-2 border-[#c59b49] shadow-[0_0_24px_rgba(197,155,73,0.22)]'
                    : 'bg-[#12161e]/95 border border-[#3a3326] hover:border-[#785e30] hover:bg-[#171d27]'
                }`}
              >
                <div>
                  {/* Faction Banner Title */}
                  <div className="flex items-center justify-between gap-2.5 pb-2 border-b border-[#3a3326]/80">
                    <div className="flex items-center gap-3 min-w-0">
                      <FactionSpritePreview
                        factionId={faction.id}
                        glowColor={faction.colorGlow}
                        softColor={faction.colorSoft}
                        size={48}
                      />
                      <div className="min-w-0">
                        <h2
                          className="font-display text-base font-bold tracking-wide truncate"
                          style={{ color: '#f2ebd9' }}
                        >
                          {faction.name}
                        </h2>
                        <span
                          className="text-[11px] font-semibold block truncate mt-0.5"
                          style={{ color: faction.colorGlow }}
                        >
                          {faction.subtitle}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Passive Trait */}
                  <div className="mt-2 flex items-start gap-2">
                    <Shield
                      className="w-3.5 h-3.5 mt-0.5 shrink-0"
                      style={{ color: faction.colorGlow }}
                    />
                    <p className="text-xs leading-snug text-[#d1d5db]">
                      <span className="font-semibold text-[#ede5d2]">{faction.traitTitle}:</span>{' '}
                      {faction.traitDescription}
                    </p>
                  </div>
                </div>

                {/* 5-Era Evolution Roster */}
                <div className="mt-2.5 pt-2 border-t border-[#312b21] space-y-1">
                  {eras.map((era) => {
                    const roster = faction.units[era];
                    const rosterNames = roster.map((u) => u.name).join(' / ');
                    return (
                      <div
                        key={era}
                        title={rosterNames}
                        className="flex items-center justify-between gap-2 text-[11px] leading-tight"
                      >
                        <span className="font-display font-bold text-[#c59b49] w-6 shrink-0">
                          {ERA_ROMAN[era]}
                        </span>
                        <span className="text-[#cbd5e1] truncate flex-1">
                          {roster.map((u, idx) => (
                            <span key={`${u.slot}-${u.name}`}>
                              {idx > 0 && <span className="text-[#64748b]"> / </span>}
                              {u.name}
                            </span>
                          ))}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </button>
            );
          })}
        </div>
      </main>

      {/* Footer Launch Bar */}
      <footer className="relative z-10 max-w-[1360px] w-full mx-auto pt-2.5 sm:pt-3 border-t border-[#594726]/70 flex items-center justify-between gap-3 sm:gap-4 shrink-0">
        <div className="flex items-center gap-2.5 sm:gap-3 text-xs text-[#b0a48e] min-w-0">
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiClick();
              onRegenerateSeed();
            }}
            className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-3 sm:px-3.5 py-2 rounded-xs border border-[#594726] bg-[#141922] text-[#e8e1d1] hover:border-[#c59b49] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
          >
            <Compass className="w-3.5 h-3.5 text-[#e2be73] shrink-0" />
            <span>Random Seed</span>
          </button>
          <span className="font-mono-num text-[#d6cbb3] hidden sm:inline truncate">
            Map Seed {mapSeed}
          </span>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          {autoSaveMeta && (
            <button
              type="button"
              onClick={() => {
                soundEngine.playEraHorn();
                onContinueCampaign();
              }}
              title={`Resume ${autoSaveMeta.factionName} · Turn ${autoSaveMeta.turn} · Era ${ERA_ROMAN[autoSaveMeta.era]}`}
              className="inline-flex items-center gap-1.5 min-h-[42px] px-3.5 sm:px-5 py-2 rounded-xs font-display font-bold text-xs sm:text-sm tracking-[0.06em] uppercase border border-[#38bdf8] bg-gradient-to-b from-[#16344a] to-[#0e2233] text-[#e0f2fe] hover:border-[#7dd3fc] hover:brightness-110 active:scale-[0.99] transition-all cursor-pointer whitespace-nowrap shrink-0"
            >
              <Play className="w-3.5 h-3.5 text-[#7dd3fc] fill-current shrink-0" />
              <span>Continue Campaign</span>
              <span className="hidden md:inline font-mono-num text-[11px] text-[#bae6fd] font-normal">
                · T{autoSaveMeta.turn}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              soundEngine.playEraHorn();
              onStartCampaign();
            }}
            className="min-h-[42px] px-5 sm:px-7 py-2.5 rounded-xs font-display font-bold text-xs sm:text-sm tracking-[0.1em] uppercase bg-gradient-to-b from-[#d9b25f] to-[#9b7123] text-[#0c0f14] border border-[#f5d78e] shadow-[0_4px_18px_rgba(197,155,73,0.35)] hover:brightness-110 active:scale-[0.99] transition-all cursor-pointer whitespace-nowrap shrink-0"
          >
            Start Campaign
          </button>
        </div>
      </footer>
    </div>
  );
}
