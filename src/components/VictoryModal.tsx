import { Trophy, Skull } from 'lucide-react';
import { ERA_ROMAN, FACTIONS } from '../game/factions';
import { FactionId, GameStats } from '../game/types';

interface VictoryModalProps {
  outcome: 'VICTORY' | 'DEFEAT';
  playerFaction: FactionId;
  stats: GameStats;
  onPlayAgain: () => void;
}

export function VictoryModal({
  outcome,
  playerFaction,
  stats,
  onPlayAgain,
}: VictoryModalProps) {
  const faction = FACTIONS[playerFaction];
  const isVictory = outcome === 'VICTORY';

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="iron-panel gold-frame rounded-md max-w-md w-full max-h-[90dvh] overflow-y-auto p-5 sm:p-6 text-center">
        <div className="mx-auto w-12 h-12 rounded-md bg-[#1a212d] border border-[#c59b49]/50 flex items-center justify-center mb-4">
          {isVictory ? (
            <Trophy className="w-6 h-6 text-[#e2be73]" />
          ) : (
            <Skull className="w-6 h-6 text-[#ef4444]" />
          )}
        </div>

        <h2 className="font-display text-2xl font-extrabold tracking-[0.1em] text-[#f3ecdd]">
          {isVictory ? 'CAMPAIGN VICTORY' : 'EMPIRE FALLEN'}
        </h2>
        <p className="text-sm text-[#9ca3af] mt-1.5">
          {isVictory
            ? `${faction.name} stands supreme across the realm.`
            : `${faction.name} has been swept from the battlefield.`}
        </p>

        <div className="mt-5 grid grid-cols-2 gap-3 text-left bg-[#0e1218] border border-[#28303d] rounded p-3.5 text-xs">
          <div>
            <span className="text-[#8e98a8]">Turns Elapsed</span>
            <div className="font-mono-num font-semibold text-base text-[#f3ecdd] mt-0.5">
              {stats.turns}
            </div>
          </div>
          <div>
            <span className="text-[#8e98a8]">Final Era</span>
            <div className="font-display font-bold text-base text-[#e2be73] mt-0.5">
              Era {ERA_ROMAN[stats.finalEra]}
            </div>
          </div>
          <div>
            <span className="text-[#8e98a8]">Enemies Defeated</span>
            <div className="font-mono-num font-semibold text-base text-[#f3ecdd] mt-0.5">
              {stats.battlesWon}
            </div>
          </div>
          <div>
            <span className="text-[#8e98a8]">Cities Captured</span>
            <div className="font-mono-num font-semibold text-base text-[#f3ecdd] mt-0.5">
              {stats.citiesCaptured}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onPlayAgain}
          className="mt-6 w-full py-2.5 rounded font-display font-bold text-sm tracking-[0.08em] uppercase bg-gradient-to-b from-[#d4ab57] to-[#a97f2c] text-[#0c0f14] border border-[#f2d28a] hover:brightness-110 transition-all cursor-pointer"
        >
          Play Again
        </button>
      </div>
    </div>
  );
}
