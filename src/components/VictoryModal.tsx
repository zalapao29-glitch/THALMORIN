import { Coins, Crown, Play, RotateCcw, Skull, Sparkles, Swords, Trophy } from 'lucide-react';
import { ERA_ROMAN, FACTIONS } from '../game/factions';
import { FactionId, GameStats, VictoryOutcome } from '../game/types';
import { FactionSpritePreview } from './FactionSpritePreview';

interface VictoryModalProps {
  outcome: 'VICTORY' | 'DEFEAT';
  victoryResult: VictoryOutcome | null;
  playerFaction: FactionId;
  stats: GameStats;
  onOneMoreTurn: () => void;
  onNewCampaign: () => void;
}

export function VictoryModal({
  outcome,
  victoryResult,
  playerFaction,
  stats,
  onOneMoreTurn,
  onNewCampaign,
}: VictoryModalProps) {
  const playerDef = FACTIONS[playerFaction];
  const isVictory = outcome === 'VICTORY';
  const vType = victoryResult?.victoryType ?? (isVictory ? 'domination' : 'eliminated');
  const winnerDef = victoryResult?.winnerFaction ? FACTIONS[victoryResult.winnerFaction] : null;

  let title = isVictory ? 'CAMPAIGN VICTORY' : 'EMPIRE FALLEN';
  let subtitle = victoryResult?.reason ?? (
    isVictory
      ? `${playerDef.name} stands supreme across Thalmorin.`
      : `${playerDef.name} has been swept from the battlefield.`
  );
  let bannerBadge = 'Supremacy Achieved';
  let accentBorder = 'border-[#c59b49]';
  let bannerBg = 'from-[#2e2412] via-[#1c160d] to-[#11151d]';
  let Icon = Trophy;
  let iconColor = 'text-[#f4d791]';

  if (isVictory) {
    if (vType === 'domination') {
      title = 'DOMINATION TRIUMPH';
      bannerBadge = 'Military Conquest';
      accentBorder = 'border-[#dc2626]/80';
      bannerBg = 'from-[#331317] via-[#211114] to-[#11151d]';
      Icon = Swords;
      iconColor = 'text-[#fca5a5]';
    } else if (vType === 'science') {
      title = 'ARCANE ASCENSION';
      bannerBadge = 'Scientific Singularity';
      accentBorder = 'border-[#38bdf8]/80';
      bannerBg = 'from-[#102638] via-[#121c29] to-[#11151d]';
      Icon = Sparkles;
      iconColor = 'text-[#7dd3fc]';
    } else if (vType === 'economic') {
      title = 'GOLDEN HEGEMONY';
      bannerBadge = 'Economic Supremacy';
      accentBorder = 'border-[#f5d78e]/85';
      bannerBg = 'from-[#33260f] via-[#221a0d] to-[#11151d]';
      Icon = Coins;
      iconColor = 'text-[#f5d78e]';
    }
  } else {
    Icon = Skull;
    iconColor = 'text-[#f87171]';
    accentBorder = 'border-[#991b1b]';
    bannerBg = 'from-[#2d1014] via-[#1b0e12] to-[#101319]';
    if (vType === 'eliminated') {
      title = 'EMPIRE FALLEN';
      bannerBadge = 'Realm Shattered';
    } else if (vType === 'domination') {
      title = 'EMPIRE FALLEN';
      bannerBadge = `${winnerDef?.name ?? 'Rival'} — Domination Triumph`;
    } else if (vType === 'science') {
      title = 'EMPIRE ECLIPSED';
      bannerBadge = `${winnerDef?.name ?? 'Rival'} — Arcane Ascension`;
    } else if (vType === 'economic') {
      title = 'EMPIRE OUTBID';
      bannerBadge = `${winnerDef?.name ?? 'Rival'} — Golden Hegemony`;
    }
  }

  const featuredDef = isVictory ? playerDef : winnerDef ?? playerDef;

  return (
    <div className="fixed inset-0 z-50 bg-black/82 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className={`iron-panel border-2 ${accentBorder} rounded-md max-w-lg w-full max-h-[92dvh] overflow-y-auto shadow-[0_28px_90px_rgba(0,0,0,0.92)]`}>
        {/* Grand Banner Header */}
        <div className={`relative px-5 pt-6 pb-5 bg-gradient-to-b ${bannerBg} border-b border-[#4a3b20] text-center`}>
          <div className="flex items-center justify-center gap-3 mb-3">
            <div className={`w-12 h-12 rounded-md bg-[#0e1218] border ${accentBorder} flex items-center justify-center shadow-lg`}>
              <Icon className={`w-6 h-6 ${iconColor}`} />
            </div>
            <FactionSpritePreview
              factionId={featuredDef.id}
              glowColor={featuredDef.colorGlow}
              softColor={featuredDef.colorSoft}
              size={54}
            />
          </div>

          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-xs border border-[#c59b49]/40 bg-[#0b0e14]/80 text-[10px] font-display font-bold uppercase tracking-[0.14em] text-[#e2be73] mb-2">
            <Crown className="w-3 h-3" />
            <span>{bannerBadge}</span>
          </div>

          <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-[0.12em] text-[#f5ecd9] drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]">
            {title}
          </h2>
          <p className="text-xs sm:text-sm text-[#cbd5e1] mt-2 leading-relaxed max-w-md mx-auto">
            {subtitle}
          </p>
        </div>

        {/* Match Statistics Summary */}
        <div className="p-4 sm:p-5">
          <div className="text-[11px] font-display uppercase tracking-[0.12em] text-[#b8a98a] text-center mb-2.5">
            {playerDef.name} · Campaign Chronicle
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:gap-3 text-left bg-[#0c1016] border border-[#2b3342] rounded-xs p-3.5 text-xs">
            <div className="p-2 rounded-xs bg-[#111620] border border-[#222936]">
              <span className="text-[#8e98a8] text-[11px]">Total Turns Played</span>
              <div className="font-mono-num font-bold text-base sm:text-lg text-[#f3ecdd] mt-0.5">
                {stats.turns}
              </div>
            </div>

            <div className="p-2 rounded-xs bg-[#111620] border border-[#222936]">
              <span className="text-[#8e98a8] text-[11px]">Final Score</span>
              <div className="font-mono-num font-bold text-base sm:text-lg text-[#f4d791] mt-0.5">
                {stats.finalScore.toLocaleString()}
              </div>
            </div>

            <div className="p-2 rounded-xs bg-[#111620] border border-[#222936]">
              <span className="text-[#8e98a8] text-[11px]">Cities Founded / Captured</span>
              <div className="font-mono-num font-bold text-base sm:text-lg text-[#6ee7b7] mt-0.5">
                {stats.citiesFounded} / {stats.citiesCaptured}
              </div>
            </div>

            <div className="p-2 rounded-xs bg-[#111620] border border-[#222936]">
              <span className="text-[#8e98a8] text-[11px]">Technologies Unlocked</span>
              <div className="font-mono-num font-bold text-base sm:text-lg text-[#7dd3fc] mt-0.5">
                {stats.techsUnlocked}/35
              </div>
            </div>

            <div className="p-2 rounded-xs bg-[#111620] border border-[#222936]">
              <span className="text-[#8e98a8] text-[11px]">Final Era Reached</span>
              <div className="font-display font-bold text-sm sm:text-base text-[#e2be73] mt-0.5">
                Era {ERA_ROMAN[stats.finalEra]}
              </div>
            </div>

            <div className="p-2 rounded-xs bg-[#111620] border border-[#222936]">
              <span className="text-[#8e98a8] text-[11px]">Enemies Defeated</span>
              <div className="font-mono-num font-bold text-sm sm:text-base text-[#fca5a5] mt-0.5">
                {stats.battlesWon}
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onOneMoreTurn}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] py-2.5 px-4 rounded-xs font-display font-bold text-xs sm:text-sm tracking-[0.06em] uppercase border border-[#6b532b] bg-[#161b24] text-[#e8e1d1] hover:border-[#e2be73] hover:text-white transition-all cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 text-[#e2be73] shrink-0" />
              <span>One More Turn...</span>
            </button>

            <button
              type="button"
              onClick={onNewCampaign}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] py-2.5 px-4 rounded-xs font-display font-bold text-xs sm:text-sm tracking-[0.08em] uppercase bg-gradient-to-b from-[#d9b25f] to-[#9b7123] text-[#0c0f14] border border-[#f5d78e] hover:brightness-110 transition-all cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 shrink-0" />
              <span>New Campaign</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
