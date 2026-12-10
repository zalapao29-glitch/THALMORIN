import { useEffect, useState } from 'react';
import {
  Check,
  Coins,
  Crown,
  Flame,
  Lock,
  Shield,
  Sparkles,
  Swords,
  X,
} from 'lucide-react';
import {
  DOCTRINE_ORDER,
  DOCTRINES,
  getDoctrineTierForEra,
} from '../data/doctrines';
import { ERA_ROMAN } from '../game/factions';
import { DoctrineId, FactionState } from '../game/types';

interface DoctrineModalProps {
  open: boolean;
  playerState: FactionState;
  isAiTurn: boolean;
  onClose: () => void;
  onSelectDoctrine: (doctrineId: DoctrineId) => void;
}

const TIER_ROMAN: Record<1 | 2 | 3, string> = {
  1: 'I',
  2: 'II',
  3: 'III',
};

function DoctrineIcon({ id, color }: { id: DoctrineId; color: string }) {
  const props = { className: 'w-5 h-5 shrink-0', style: { color } };
  switch (id) {
    case 'crimson_crusade':
      return <Swords {...props} />;
    case 'arcane_ascendancy':
      return <Sparkles {...props} />;
    case 'golden_mercantile':
      return <Coins {...props} />;
    case 'iron_bastion':
      return <Shield {...props} />;
  }
}

export function DoctrineModal({
  open,
  playerState,
  isAiTurn,
  onClose,
  onSelectDoctrine,
}: DoctrineModalProps) {
  const canChoose = playerState.era >= 2 && playerState.doctrine === null && !isAiTurn;
  const activeTier = getDoctrineTierForEra(playerState.era);
  const [focusedId, setFocusedId] = useState<DoctrineId>(
    playerState.doctrine ?? 'crimson_crusade'
  );

  useEffect(() => {
    if (open) {
      setFocusedId(playerState.doctrine ?? 'crimson_crusade');
    }
  }, [open, playerState.doctrine]);

  if (!open) return null;

  const focusedDef = DOCTRINES[focusedId];
  const chosenDef = playerState.doctrine ? DOCTRINES[playerState.doctrine] : null;

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4">
      <div className="iron-panel gold-frame rounded-md max-w-5xl w-full max-h-[92dvh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5 sm:py-3.5 border-b border-[#4a3b20] bg-[#0e1218]/95 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Crown className="w-5 h-5 text-[#e2be73] shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="font-display text-base sm:text-lg font-extrabold tracking-wider text-[#f3ecdd] uppercase">
                  Realm Doctrines &amp; Ideologies
                </h2>
                <span className="font-mono-num text-[11px] font-semibold text-[#e2be73]">
                  Era {ERA_ROMAN[playerState.era]}
                </span>
              </div>
              <p className="text-[11px] sm:text-xs text-[#9ca3af] truncate">
                {chosenDef
                  ? `Committed to ${chosenDef.name} (Tier ${TIER_ROMAN[activeTier as 1 | 2 | 3] || 'I'}) · Upgrades automatically in Era III & Era IV+`
                  : playerState.era >= 2
                  ? 'Select 1 permanent Doctrine to guide your empire through Era V. Kindred realms gain +30 Relations & +35% Trade.'
                  : 'Doctrines unlock upon entering Era II. Preview each ideology and its 3 Era-scaling tiers.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Doctrines"
            className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded border border-[#4a3b20] bg-[#141820] text-[#cbd5e1] hover:border-[#c59b49] hover:text-white transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Status Callout Bar */}
        <div className="px-4 py-2 sm:px-5 bg-[#11151d] border-b border-[#3a3122] flex flex-wrap items-center justify-between gap-2 text-[11px] sm:text-xs shrink-0">
          <div className="flex items-center gap-2 text-[#d6cbb3] flex-wrap">
            {playerState.era < 2 ? (
              <span className="inline-flex items-center gap-1.5 text-[#fbbf24] font-semibold">
                <Lock className="w-3.5 h-3.5 shrink-0" />
                Advance to Era II by completing your first Era II technology to adopt a Doctrine.
              </span>
            ) : chosenDef ? (
              <span className="inline-flex items-center gap-1.5 font-semibold" style={{ color: chosenDef.accentHex }}>
                <Check className="w-3.5 h-3.5 shrink-0" />
                Active Doctrine: {chosenDef.name} · Opposed to {DOCTRINES[chosenDef.opposedTo].name} (-25 Relations)
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-[#f5d78e] font-semibold">
                <Flame className="w-3.5 h-3.5 text-[#e2be73] shrink-0" />
                Doctrine Choice Ready — Tap a card below and confirm your permanent path.
              </span>
            )}
          </div>
          <div className="text-[11px] font-mono-num text-[#9ca3af] flex items-center gap-2">
            <span className="text-[#6ee7b7]">Kindred: +30 Rel · +35% Trade</span>
            <span aria-hidden="true">·</span>
            <span className="text-[#fca5a5]">Opposed: -25 Rel</span>
          </div>
        </div>

        {/* 4 Doctrine Cards Grid */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-4 grid grid-cols-1 md:grid-cols-2 gap-3">
          {DOCTRINE_ORDER.map((docId) => {
            const def = DOCTRINES[docId];
            const opposedDef = DOCTRINES[def.opposedTo];
            const isChosen = playerState.doctrine === docId;
            const isLockedOut = playerState.doctrine !== null && !isChosen;
            const isSelectedDraft = canChoose && focusedId === docId;

            return (
              <div
                key={docId}
                role={canChoose ? 'button' : undefined}
                tabIndex={canChoose ? 0 : undefined}
                onClick={canChoose ? () => setFocusedId(docId) : undefined}
                onKeyDown={
                  canChoose
                    ? (e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setFocusedId(docId);
                        }
                      }
                    : undefined
                }
                style={{
                  borderColor:
                    isChosen || isSelectedDraft
                      ? def.accentHex
                      : isLockedOut
                      ? '#252b35'
                      : '#4a3b20',
                  backgroundColor: isChosen || isSelectedDraft ? def.surfaceHex : '#10141c',
                  boxShadow:
                    isChosen || isSelectedDraft ? `0 0 22px ${def.glowRgba}` : undefined,
                }}
                className={`rounded border p-3.5 flex flex-col gap-2.5 transition-all ${
                  canChoose ? 'cursor-pointer hover:brightness-110' : ''
                } ${isLockedOut ? 'opacity-45' : ''}`}
              >
                {/* Card Header */}
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className="w-10 h-10 rounded border flex items-center justify-center shrink-0"
                      style={{
                        borderColor: def.borderHex,
                        backgroundColor: 'rgba(10, 13, 18, 0.78)',
                      }}
                    >
                      <DoctrineIcon id={docId} color={def.accentHex} />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-display text-sm sm:text-base font-extrabold tracking-wide text-[#f3ecdd]">
                          {def.name}
                        </h3>
                        {isChosen && (
                          <span
                            className="px-1.5 py-0.5 rounded-xs text-[10px] font-display font-bold uppercase tracking-wider border leading-none"
                            style={{
                              borderColor: def.accentHex,
                              color: def.accentHex,
                              backgroundColor: 'rgba(9,12,18,0.85)',
                            }}
                          >
                            Active · Tier {TIER_ROMAN[activeTier as 1 | 2 | 3] || 'I'}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 text-[11px] mt-0.5 flex-wrap">
                        <span className="font-semibold" style={{ color: def.accentHex }}>
                          {def.subtitle}
                        </span>
                        <span className="text-[#6b7280]" aria-hidden="true">·</span>
                        <span className="text-[#9ca3af]">
                          Opposes <span className="text-[#fca5a5]">{opposedDef.name}</span>
                        </span>
                      </div>
                    </div>
                  </div>

                  {canChoose && (
                    <div
                      className={`w-5 h-5 rounded-xs border flex items-center justify-center shrink-0 mt-0.5 ${
                        isSelectedDraft ? 'bg-[#0b0e14]' : 'border-[#4b5563] bg-[#0b0e14]/70'
                      }`}
                      style={isSelectedDraft ? { borderColor: def.accentHex } : undefined}
                    >
                      {isSelectedDraft && (
                        <Check className="w-3.5 h-3.5" style={{ color: def.accentHex }} />
                      )}
                    </div>
                  )}
                </div>

                <p className="text-xs text-[#cbd5e1] leading-relaxed">{def.description}</p>

                {/* 3-Tier Progression List */}
                <div className="space-y-1.5 mt-0.5">
                  {def.tiers.map((tierDef) => {
                    const tierUnlocked = isChosen && activeTier >= tierDef.tier;
                    const tierNext = isChosen && activeTier + 1 === tierDef.tier;
                    return (
                      <div
                        key={tierDef.tier}
                        className={`rounded-xs border px-2.5 py-2 transition-colors ${
                          tierUnlocked
                            ? 'bg-[#0b1017]/90'
                            : tierNext
                            ? 'border-[#594726] bg-[#0d1118]/85'
                            : 'border-[#252c38] bg-[#0b0e14]/75'
                        }`}
                        style={tierUnlocked ? { borderColor: def.borderHex } : undefined}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span
                              className="font-display text-[10px] font-bold uppercase tracking-wider shrink-0"
                              style={{ color: tierUnlocked ? def.accentHex : '#e2be73' }}
                            >
                              Tier {TIER_ROMAN[tierDef.tier]}
                            </span>
                            <span className="text-[#6b7280]" aria-hidden="true">·</span>
                            <span className="font-display text-xs font-bold text-[#f3ecdd] truncate">
                              {tierDef.title}
                            </span>
                          </div>
                          <span
                            className={`font-mono-num text-[10px] font-semibold shrink-0 ${
                              tierUnlocked
                                ? 'text-[#6ee7b7]'
                                : tierNext
                                ? 'text-[#fbbf24]'
                                : 'text-[#9ca3af]'
                            }`}
                          >
                            {tierUnlocked
                              ? 'Active'
                              : `${tierDef.unlockLabel}`}
                          </span>
                        </div>

                        <div className="mt-1 flex flex-wrap gap-x-2.5 gap-y-0.5 text-[11px] font-mono-num text-[#d6cbb3]">
                          {tierDef.effects.map((eff) => (
                            <span key={eff} className="inline-flex items-center gap-1">
                              <span style={{ color: def.accentHex }}>▪</span>
                              <span>{eff}</span>
                            </span>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer CTA */}
        <div className="px-4 py-3 sm:px-5 border-t border-[#4a3b20] bg-[#0e1218]/95 flex flex-wrap items-center justify-between gap-3 shrink-0">
          {canChoose ? (
            <>
              <div className="min-w-0 text-xs text-[#d6cbb3]">
                Selected:{' '}
                <strong className="font-display" style={{ color: focusedDef.accentHex }}>
                  {focusedDef.name}
                </strong>{' '}
                <span className="text-[#9ca3af] hidden sm:inline">
                  (Permanent choice · Tier I active immediately)
                </span>
              </div>
              <div className="flex items-center gap-2 ml-auto">
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[42px] px-3.5 py-2 rounded-xs border border-[#4a3b20] bg-[#141820] text-xs font-semibold text-[#cbd5e1] hover:border-[#c59b49] cursor-pointer"
                >
                  Decide Later
                </button>
                <button
                  type="button"
                  onClick={() => onSelectDoctrine(focusedId)}
                  className="min-h-[42px] px-4 py-2 rounded-xs border border-[#f5d78e] bg-gradient-to-b from-[#d9b25f] to-[#9b7123] text-xs font-display font-extrabold uppercase tracking-wider text-[#0c0f14] hover:brightness-110 shadow-[0_0_16px_rgba(197,155,73,0.38)] cursor-pointer"
                >
                  Adopt {focusedDef.name}
                </button>
              </div>
            </>
          ) : (
            <div className="w-full flex items-center justify-between gap-3">
              <span className="text-xs text-[#9ca3af]">
                {chosenDef
                  ? `Tiers II & III unlock automatically upon reaching Era III and Era IV.`
                  : 'Reach Era II to adopt your permanent realm Doctrine.'}
              </span>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[40px] px-4 py-1.5 rounded-xs border border-[#6b532b] bg-[#161a21] text-xs font-display font-bold uppercase tracking-wider text-[#f3ecdd] hover:border-[#e2be73] cursor-pointer shrink-0"
              >
                Close
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
