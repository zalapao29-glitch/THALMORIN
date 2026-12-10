import {
  AlertTriangle,
  Award,
  Compass,
  Crown,
  Flame,
  Handshake,
  LockOpen,
  Megaphone,
  Shield,
  ShieldCheck,
  Swords,
  X,
} from 'lucide-react';
import { getDifficultyConfig } from '../data/difficulty';
import { DOCTRINES, getDoctrineTierForEra, IDEOLOGIES } from '../data/doctrines';
import {
  CRISIS_COMMON_THREAT_BONUS,
  getDiplomaticRelationship,
  getPeaceTreatyTerms,
  getRelation,
  getRelativeStrengthLabel,
  getWarmongerThreatLabel,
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
  onDenounce: (targetId: FactionId) => void;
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
  onDenounce,
}: DiplomacyModalProps) {
  if (!open) return null;

  const playerState = world.factions[world.playerFaction];
  const playerWarmonger = playerState.warmongerPenalty ?? 0;
  const playerWmBadge = getWarmongerThreatLabel(playerWarmonger);
  const crisisActive = Boolean(world.crisis?.triggered && !world.crisis.resolved);
  const diffCfg = getDifficultyConfig(world.difficulty);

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

        {/* Player Doctrine & Ideology Alignment Summary */}
        <div className="px-4 py-2 sm:px-5 bg-[#11151d] border-b border-[#3a3122] flex flex-wrap items-center justify-between gap-2 text-[11px] shrink-0">
          <div className="flex items-center gap-2 text-[#d6cbb3] flex-wrap">
            <Crown className="w-3.5 h-3.5 text-[#e2be73] shrink-0" />
            {playerState.doctrine ? (
              <span>
                Your Doctrine:{' '}
                <strong style={{ color: DOCTRINES[playerState.doctrine].accentHex }}>
                  {DOCTRINES[playerState.doctrine].name}
                </strong>{' '}
                <span className="text-[#9ca3af]">
                  (Opposes {DOCTRINES[DOCTRINES[playerState.doctrine].opposedTo].name})
                </span>
              </span>
            ) : (
              <span className="text-[#9ca3af]">
                {playerState.era >= 2
                  ? 'Adopt a Doctrine to gain +30 Relations & +35% Trade with Kindred realms.'
                  : 'Doctrines unlock in Era II (+30 Kindred Relations / -25 Opposing).'}
              </span>
            )}
            {playerState.ideology && (
              <>
                <span className="text-[#6b7280]" aria-hidden="true">·</span>
                <span>
                  Ideology:{' '}
                  <strong style={{ color: IDEOLOGIES[playerState.ideology].accentHex }}>
                    {IDEOLOGIES[playerState.ideology].name}
                  </strong>
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-2 font-mono-num whitespace-nowrap">
            {playerWarmonger > 0 && (
              <span
                title="Capturing rival cities increases your global Warmonger Threat, lowering AI relations and provoking denouncements or coalitions (-2 decay/turn)."
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-xs border text-[10px] font-bold ${playerWmBadge.badgeClass}`}
              >
                <AlertTriangle className="w-3 h-3 shrink-0" />
                <span>
                  Warmonger: {playerWmBadge.label} ({playerWarmonger})
                </span>
              </span>
            )}
            <div className="flex items-center gap-1.5">
              <Award className="w-3.5 h-3.5 shrink-0" style={{ color: diffCfg.accentHex }} />
              <span className="font-display font-bold" style={{ color: diffCfg.accentHex }}>
                {diffCfg.name}
              </span>
              <span className="text-[#9ca3af]">
                · AI {diffCfg.aiYieldPct}% Yields
                {diffCfg.aiCombatPct > 0 ? ` · +${diffCfg.aiCombatPct}% Combat` : ''}
              </span>
            </div>
          </div>
        </div>

        {/* Common Threat Banner during Endgame Crisis */}
        {crisisActive && (
          <div className="px-4 py-2 sm:px-5 bg-[#1b1029] border-b border-[#9333ea]/60 flex flex-wrap items-center justify-between gap-2 text-[11px] shrink-0">
            <div className="flex items-center gap-2 text-[#e9d5ff]">
              <Flame className="w-3.5 h-3.5 text-[#e879f9] shrink-0" />
              <span>
                <strong className="font-display uppercase tracking-wider text-[#f3e8ff]">
                  The Abyssal Rift:
                </strong>{' '}
                +{CRISIS_COMMON_THREAT_BONUS} Common Threat diplomacy across all realms (50% cheaper peace · 2-turn war minimum).
              </span>
            </div>
          </div>
        )}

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
            const relSummary = getDiplomaticRelationship(world, fid, world.playerFaction);
            const docDef = fState.doctrine ? DOCTRINES[fState.doctrine] : null;
            const ideoDef = fState.ideology ? IDEOLOGIES[fState.ideology] : null;
            const docTier = fState.doctrine ? getDoctrineTierForEra(fState.era) : 0;
            const tierLabel = docTier === 1 ? 'I' : docTier === 2 ? 'II' : docTier === 3 ? 'III' : '';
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

            const relBadgeColor =
              relSummary.score >= 25
                ? 'text-[#6ee7b7] border-[#10b981]/50 bg-[#0d241c]'
                : relSummary.score >= 5
                ? 'text-[#7dd3fc] border-[#38bdf8]/45 bg-[#0f2230]'
                : relSummary.score <= -25
                ? 'text-[#fca5a5] border-[#dc2626]/60 bg-[#2d1216]'
                : relSummary.score <= -5
                ? 'text-[#fdba74] border-[#ea580c]/50 bg-[#2b1810]'
                : 'text-[#cbd5e1] border-[#475569] bg-[#161c26]';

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
                        <span
                          title={
                            relSummary.factors.length > 0
                              ? relSummary.factors
                                  .map((fac) => `${fac.label} (${fac.delta >= 0 ? '+' : ''}${fac.delta})`)
                                  .join(' · ')
                              : 'Neutral diplomatic standing'
                          }
                          className={`px-2 py-0.5 rounded-xs text-[10px] font-mono-num font-bold border ${relBadgeColor}`}
                        >
                          {relSummary.label} ({relSummary.score >= 0 ? '+' : ''}
                          {relSummary.score})
                        </span>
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
                        <span aria-hidden="true">·</span>
                        <span
                          title={fDef.personality.summary}
                          className="text-[#d6cbb3] font-sans font-semibold"
                        >
                          {fDef.personality.title}
                        </span>
                      </div>

                      {/* Chosen Doctrine, Coalition, Warmonger & Alignment Badges */}
                      <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                        {docDef ? (
                          <span
                            className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-xs text-[10px] font-display font-bold uppercase tracking-wider border"
                            style={{
                              borderColor: docDef.borderHex,
                              backgroundColor: docDef.surfaceHex,
                              color: docDef.accentHex,
                            }}
                          >
                            <Crown className="w-3 h-3 shrink-0" />
                            <span>
                              {docDef.name} · Tier {tierLabel}
                            </span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-xs text-[10px] font-display uppercase tracking-wider border border-[#2d3542] bg-[#0c1017] text-[#64748b]">
                            No Doctrine
                          </span>
                        )}

                        {ideoDef && (
                          <span
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-xs text-[10px] font-display font-bold uppercase tracking-wider border"
                            style={{
                              borderColor: ideoDef.borderHex,
                              backgroundColor: ideoDef.surfaceHex,
                              color: ideoDef.accentHex,
                            }}
                          >
                            <span>{ideoDef.name}</span>
                          </span>
                        )}

                        {(playerState.coalitionWith ?? []).includes(fid) && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-xs text-[10px] font-display font-bold uppercase tracking-wider border border-[#38bdf8]/60 bg-[#0f2536] text-[#bae6fd]">
                            <ShieldCheck className="w-3 h-3 shrink-0" />
                            <span>Coalition Pact</span>
                          </span>
                        )}

                        {((fState.denouncedBy ?? []).includes(world.playerFaction) ||
                          (playerState.denouncedBy ?? []).includes(fid)) && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-xs text-[10px] font-display font-bold uppercase tracking-wider border border-[#fb923c]/60 bg-[#2d160c] text-[#fed7aa]">
                            <Megaphone className="w-3 h-3 shrink-0" />
                            <span>Denounced</span>
                          </span>
                        )}

                        {(fState.warmongerPenalty ?? 0) >= 8 && (() => {
                          const wm = getWarmongerThreatLabel(fState.warmongerPenalty ?? 0);
                          return (
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-xs text-[10px] font-mono-num font-bold border ${wm.badgeClass}`}
                            >
                              Warmonger: {wm.label} ({fState.warmongerPenalty})
                            </span>
                          );
                        })()}

                        {relSummary.doctrineAlignment === 'same' && (
                          <span className="text-[11px] font-semibold text-[#6ee7b7]">
                            +30 Kindred Doctrine · +35% Trade
                          </span>
                        )}
                        {relSummary.doctrineAlignment === 'opposed' && (
                          <span className="text-[11px] font-semibold text-[#fca5a5]">
                            -25 Opposing Doctrine
                          </span>
                        )}
                        {relSummary.ideologyAlignment === 'same' && (
                          <span className="text-[11px] font-semibold text-[#7dd3fc]">
                            +25 Brothers in Ideology
                          </span>
                        )}
                        {relSummary.ideologyAlignment === 'different' && (
                          <span className="text-[11px] font-semibold text-[#fda4af]">
                            -35 Ideological Rival
                          </span>
                        )}
                        {crisisActive && (
                          <span className="text-[11px] font-semibold text-[#d8b4fe]">
                            +{CRISIS_COMMON_THREAT_BONUS} Common Threat
                          </span>
                        )}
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
                          disabled={
                            isAiTurn || (fState.denouncedBy ?? []).includes(world.playerFaction)
                          }
                          onClick={() => onDenounce(fid)}
                          title="Publicly denounce this kingdom — severs Open Borders & active Trade Routes (-25 Relations)"
                          className="inline-flex items-center gap-1.5 min-h-[34px] px-2.5 py-1.5 rounded-xs border border-[#b45309] bg-[#2a1a0d] text-xs font-semibold text-[#fed7aa] hover:bg-[#3d2511] hover:border-[#fb923c] transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                        >
                          <Megaphone className="w-3.5 h-3.5 text-[#fb923c] shrink-0" />
                          <span>
                            {(fState.denouncedBy ?? []).includes(world.playerFaction)
                              ? 'Denounced'
                              : 'Denounce'}
                          </span>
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
                              ? `War ${peaceTerms.turnsAtWar}/${crisisActive ? 2 : 3} turns`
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
