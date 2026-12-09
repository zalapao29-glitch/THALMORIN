import { Compass, Handshake, LockOpen, Shield, Swords, X } from 'lucide-react';
import {
  getPeaceTreatyTerms,
  getRelation,
  getRelativeStrengthLabel,
  WorldState,
} from '../game/engine';
import { ERA_ROMAN, FACTIONS } from '../game/factions';
import { FactionId } from '../game/types';
import { FactionSpritePreview } from './FactionSpritePreview';

interface DiplomacyModalProps {
  open: boolean;
  world: WorldState;
  isAiTurn: boolean;
  feedbackMsg: string | null;
  onClose: () => void;
  onDeclareWar: (targetId: FactionId) => void;
  onOfferPeace: (targetId: FactionId) => void;
  onToggleOpenBorders: (targetId: FactionId) => void;
}

export function DiplomacyModal({
  open,
  world,
  isAiTurn,
  feedbackMsg,
  onClose,
  onDeclareWar,
  onOfferPeace,
  onToggleOpenBorders,
}: DiplomacyModalProps) {
  if (!open) return null;

  const playerState = world.factions[world.playerFaction];

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="iron-panel gold-frame rounded-md max-w-2xl w-full max-h-[88dvh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 sm:px-5 sm:py-3.5 border-b border-[#4a3b20] bg-[#0e1218]/90 shrink-0">
          <div className="flex items-center gap-2.5">
            <Handshake className="w-5 h-5 text-[#e2be73] shrink-0" />
            <div>
              <h2 className="font-display text-base sm:text-lg font-extrabold tracking-wider text-[#f3ecdd] uppercase">
                Realm Diplomacy
              </h2>
              <p className="text-[11px] text-[#9ca3af]">
                Manage war, peace treaties, and open borders with discovered kingdoms.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Diplomacy"
            className="p-1.5 rounded border border-[#4a3b20] bg-[#141820] text-[#cbd5e1] hover:border-[#c59b49] hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Feedback Banner */}
        {feedbackMsg && (
          <div className="px-4 py-2 bg-[#16202b] border-b border-[#2d455e] text-xs text-[#bae6fd] font-medium shrink-0">
            {feedbackMsg}
          </div>
        )}

        {/* Rival List */}
        <div className="flex-1 overflow-y-auto p-3.5 sm:p-5 space-y-3">
          {world.aiFactions.map((fid) => {
            const fState = world.factions[fid];
            const fDef = FACTIONS[fid];
            const rel = getRelation(world, world.playerFaction, fid);
            const cityCount = world.cities.filter((c) => c.owner === fid).length;

            if (fState.isEliminated) {
              return (
                <div
                  key={fid}
                  className="flex items-center justify-between gap-3 p-3 rounded border border-[#2a2f3a] bg-[#0c0f14]/70 opacity-55"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded bg-[#090b10] border border-[#2a2f3a] flex items-center justify-center shrink-0">
                      <Shield className="w-5 h-5 text-[#6b7280]" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-display text-sm font-bold text-[#9ca3af] line-through truncate">
                        {fDef.name}
                      </div>
                      <div className="text-[11px] text-[#6b7280]">Realm Defeated</div>
                    </div>
                  </div>
                </div>
              );
            }

            if (!rel.discovered) {
              return (
                <div
                  key={fid}
                  className="flex items-center justify-between gap-3 p-3.5 rounded border border-[#2a303d] bg-[#0d1118]/80"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-12 h-12 rounded bg-[#080a0e] border border-[#323a4a] flex items-center justify-center shrink-0">
                      <Compass className="w-5 h-5 text-[#64748b]" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-display text-sm font-bold text-[#94a3b8]">
                        Undiscovered Realm
                      </div>
                      <p className="text-xs text-[#64748b] mt-0.5">
                        Scout Fog of War to locate this kingdom and open diplomacy.
                      </p>
                    </div>
                  </div>
                </div>
              );
            }

            const isAtWar = rel.status === 'war';
            const strengthLabel = getRelativeStrengthLabel(world, world.playerFaction, fid);
            const peaceTerms = isAtWar
              ? getPeaceTreatyTerms(world, world.playerFaction, fid)
              : null;
            const canAffordPeace = peaceTerms ? playerState.gold >= peaceTerms.tributeCost : false;

            const strengthColor =
              strengthLabel === 'Stronger'
                ? 'text-[#34d399]'
                : strengthLabel === 'Weaker'
                ? 'text-[#f87171]'
                : 'text-[#e2be73]';

            return (
              <div
                key={fid}
                className={`p-3.5 rounded border transition-colors ${
                  isAtWar
                    ? 'border-[#7f1d1d] bg-[#190e12]/90'
                    : 'border-[#4a3b20] bg-[#10151e]/95'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  {/* Left: Faction Portrait + Stats */}
                  <div className="flex items-center gap-3 min-w-0">
                    <FactionSpritePreview
                      factionId={fid}
                      glowColor={fDef.colorGlow}
                      softColor={fDef.colorSoft}
                      size={52}
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-display text-sm sm:text-base font-bold text-[#f3ecdd] truncate">
                          {fDef.name}
                        </h3>
                        <span
                          className={`px-2 py-0.5 rounded-xs text-[10px] font-display font-bold uppercase tracking-wider border ${
                            isAtWar
                              ? 'border-[#dc2626] bg-[#3f1215] text-[#fca5a5]'
                              : 'border-[#10b981]/60 bg-[#0d261e] text-[#6ee7b7]'
                          }`}
                        >
                          {isAtWar ? 'At War' : 'At Peace'}
                        </span>
                        {!isAtWar && rel.openBorders && (
                          <span className="px-2 py-0.5 rounded-xs text-[10px] font-display font-bold uppercase tracking-wider border border-[#38bdf8]/60 bg-[#0e2230] text-[#7dd3fc]">
                            Open Borders
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2 text-[11px] sm:text-xs text-[#9ca3af] font-mono-num mt-1 flex-wrap">
                        <span className="text-[#e2be73]">Era {ERA_ROMAN[fState.era]}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {cityCount} {cityCount === 1 ? 'City' : 'Cities'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          You are <strong className={strengthColor}>{strengthLabel}</strong>
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Right: Diplomatic Actions */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {!isAtWar ? (
                      <>
                        <button
                          type="button"
                          disabled={isAiTurn}
                          onClick={() => onToggleOpenBorders(fid)}
                          title="Toggle mutual permission to march units through each other's territory during Peace"
                          className={`inline-flex items-center gap-1.5 min-h-[34px] px-2.5 py-1.5 rounded-xs border text-xs font-semibold transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                            rel.openBorders
                              ? 'border-[#38bdf8] bg-[#122a3a] text-[#bae6fd] hover:bg-[#173549]'
                              : 'border-[#4b5563] bg-[#151b24] text-[#d1d5db] hover:border-[#38bdf8] hover:text-white'
                          }`}
                        >
                          <LockOpen className="w-3.5 h-3.5 shrink-0" />
                          <span>{rel.openBorders ? 'Borders: Open' : 'Open Borders'}</span>
                        </button>

                        <button
                          type="button"
                          disabled={isAiTurn}
                          onClick={() => onDeclareWar(fid)}
                          className="inline-flex items-center gap-1.5 min-h-[34px] px-2.5 py-1.5 rounded-xs border border-[#dc2626] bg-[#3b1216] text-xs font-semibold text-[#fecaca] hover:bg-[#52181d] hover:border-[#f87171] transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                        >
                          <Swords className="w-3.5 h-3.5 text-[#f87171] shrink-0" />
                          <span>Declare War</span>
                        </button>
                      </>
                    ) : (
                      peaceTerms && (
                        <div className="flex flex-col items-end gap-1">
                          <button
                            type="button"
                            disabled={isAiTurn || !peaceTerms.canOffer || !canAffordPeace}
                            onClick={() => onOfferPeace(fid)}
                            title={
                              peaceTerms.reason ??
                              (peaceTerms.tributeCost > 0
                                ? `Offer Peace Treaty for ${peaceTerms.tributeCost} Gold tribute`
                                : 'Offer unconditional Peace Treaty')
                            }
                            className="inline-flex items-center gap-1.5 min-h-[34px] px-3 py-1.5 rounded-xs border border-[#10b981] bg-[#0f2920] text-xs font-semibold text-[#a7f3d0] hover:bg-[#14382b] hover:border-[#6ee7b7] transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                          >
                            <Handshake className="w-3.5 h-3.5 text-[#34d399] shrink-0" />
                            <span>
                              Offer Peace (
                              {peaceTerms.tributeCost === 0
                                ? 'Free'
                                : `${peaceTerms.tributeCost}G`}
                              )
                            </span>
                          </button>
                          <span className="text-[10px] font-mono-num text-[#9ca3af]">
                            {!peaceTerms.canOffer
                              ? `War ${peaceTerms.turnsAtWar}/3 turns`
                              : peaceTerms.reason
                              ? peaceTerms.reason
                              : peaceTerms.tributeCost === 0
                              ? 'Rival respects your strength'
                              : `Requires ${peaceTerms.tributeCost}G tribute`}
                          </span>
                        </div>
                      )
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
