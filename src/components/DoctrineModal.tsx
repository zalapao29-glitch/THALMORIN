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
  canFactionUnlockIdeology,
  DOCTRINE_ORDER,
  DOCTRINES,
  getDoctrineTierForEra,
  IDEOLOGIES,
  IDEOLOGY_BUILDING_UNLOCK_COUNT,
  IDEOLOGY_ORDER,
  IDEOLOGY_TENET_GOLD_COST,
} from '../data/doctrines';
import { ERA_ROMAN } from '../game/factions';
import { CityData, DoctrineId, FactionState, IdeologyId } from '../game/types';

interface DoctrineModalProps {
  open: boolean;
  playerState: FactionState;
  ownedCities?: CityData[];
  adoptedIdeologies?: IdeologyId[];
  initialTab?: 'doctrine' | 'ideology';
  isAiTurn: boolean;
  onClose: () => void;
  onSelectDoctrine: (doctrineId: DoctrineId) => void;
  onAdoptIdeology?: (ideologyId: IdeologyId) => void;
  onUnlockTenet?: (tenetId: string) => void;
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

function IdeologyIcon({ id, color }: { id: IdeologyId; color: string }) {
  const props = { className: 'w-5 h-5 shrink-0', style: { color } };
  switch (id) {
    case 'freedom':
      return <Sparkles {...props} />;
    case 'order':
      return <Shield {...props} />;
    case 'autocracy':
      return <Swords {...props} />;
  }
}

export function DoctrineModal({
  open,
  playerState,
  ownedCities = [],
  adoptedIdeologies = [],
  initialTab = 'doctrine',
  isAiTurn,
  onClose,
  onSelectDoctrine,
  onAdoptIdeology,
  onUnlockTenet,
}: DoctrineModalProps) {
  const canChooseDoctrine = playerState.era >= 2 && playerState.doctrine === null && !isAiTurn;
  const activeTier = getDoctrineTierForEra(playerState.era);
  const ideologyUnlock = canFactionUnlockIdeology(playerState, ownedCities);
  const canAdoptIdeology = ideologyUnlock.unlocked && !playerState.ideology && !isAiTurn;
  const freeTenets = playerState.freeIdeologyTenets ?? 0;
  const activeTenets = playerState.ideologyTenets ?? [];

  const [activeTab, setActiveTab] = useState<'doctrine' | 'ideology'>(initialTab);
  const [focusedDoctrineId, setFocusedDoctrineId] = useState<DoctrineId>(
    playerState.doctrine ?? 'crimson_crusade'
  );
  const [focusedIdeologyId, setFocusedIdeologyId] = useState<IdeologyId>(
    playerState.ideology ?? 'freedom'
  );

  useEffect(() => {
    if (open) {
      setFocusedDoctrineId(playerState.doctrine ?? 'crimson_crusade');
      setFocusedIdeologyId(playerState.ideology ?? 'freedom');
      if (initialTab === 'ideology') {
        setActiveTab('ideology');
      } else if (playerState.doctrine && ideologyUnlock.unlocked && (!playerState.ideology || freeTenets > 0)) {
        setActiveTab('ideology');
      } else {
        setActiveTab('doctrine');
      }
    }
  }, [open, initialTab, playerState.doctrine, playerState.ideology, ideologyUnlock.unlocked, freeTenets]);

  if (!open) return null;

  const focusedDef = DOCTRINES[focusedDoctrineId];
  const chosenDef = playerState.doctrine ? DOCTRINES[playerState.doctrine] : null;
  const focusedIdeoDef = IDEOLOGIES[focusedIdeologyId];
  const chosenIdeoDef = playerState.ideology ? IDEOLOGIES[playerState.ideology] : null;

  const doctrineNeedsAttention = playerState.era >= 2 && playerState.doctrine === null;
  const ideologyNeedsAttention = (ideologyUnlock.unlocked && !playerState.ideology) || freeTenets > 0;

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
                {activeTab === 'doctrine'
                  ? chosenDef
                    ? `Committed to ${chosenDef.name} (Tier ${TIER_ROMAN[activeTier as 1 | 2 | 3] || 'I'}) · Upgrades automatically in Era III & Era IV+`
                    : playerState.era >= 2
                    ? 'Select 1 permanent Doctrine to guide your empire through Era V. Kindred realms gain +30 Relations & +35% Trade.'
                    : 'Doctrines unlock upon entering Era II. Preview each Doctrine and its 3 Era-scaling tiers.'
                  : chosenIdeoDef
                  ? `${chosenIdeoDef.name} (${activeTenets.length}/4 Tenets) · ${freeTenets > 0 ? `${freeTenets} Free Pick${freeTenets > 1 ? 's' : ''} ready` : `Unlock more Tenets for ${IDEOLOGY_TENET_GOLD_COST}G each`}`
                  : `Ideologies unlock at Era III or ${IDEOLOGY_BUILDING_UNLOCK_COUNT} City Buildings · +25 Same Ideology / -35 Rival Ideology`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Doctrines and Ideologies"
            className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded border border-[#4a3b20] bg-[#141820] text-[#cbd5e1] hover:border-[#c59b49] hover:text-white transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Sub-Navigation Tabs */}
        <div className="px-4 pt-2.5 pb-0 sm:px-5 bg-[#0e1218] border-b border-[#3a3122] flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('doctrine')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-display font-bold uppercase tracking-wider border-b-2 transition-colors cursor-pointer ${
              activeTab === 'doctrine'
                ? 'border-[#e2be73] text-[#f5d78e] bg-[#171b24]'
                : 'border-transparent text-[#9ca3af] hover:text-[#f3ecdd]'
            }`}
          >
            <span>Kingdom Doctrines (Era II+)</span>
            {doctrineNeedsAttention && (
              <span className="px-1.5 py-0.5 rounded-xs bg-[#e2be73] text-[#0c0f14] text-[10px] font-extrabold leading-none">
                Ready
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('ideology')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-display font-bold uppercase tracking-wider border-b-2 transition-colors cursor-pointer ${
              activeTab === 'ideology'
                ? 'border-[#38bdf8] text-[#bae6fd] bg-[#111c28]'
                : 'border-transparent text-[#9ca3af] hover:text-[#f3ecdd]'
            }`}
          >
            <span>Late-Game Ideologies (Era III / 3 Buildings)</span>
            {ideologyNeedsAttention ? (
              <span className="px-1.5 py-0.5 rounded-xs bg-[#38bdf8] text-[#08121c] text-[10px] font-extrabold leading-none">
                {freeTenets > 0 ? `${freeTenets} Free` : 'Choose!'}
              </span>
            ) : chosenIdeoDef ? (
              <span className="px-1.5 py-0.5 rounded-xs bg-[#16202b] border border-[#38bdf8]/40 text-[#7dd3fc] text-[10px] font-mono-num leading-none">
                {activeTenets.length}/4
              </span>
            ) : null}
          </button>
        </div>

        {activeTab === 'doctrine' ? (
          <>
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
                const isSelectedDraft = canChooseDoctrine && focusedDoctrineId === docId;

                return (
                  <div
                    key={docId}
                    role={canChooseDoctrine ? 'button' : undefined}
                    tabIndex={canChooseDoctrine ? 0 : undefined}
                    onClick={canChooseDoctrine ? () => setFocusedDoctrineId(docId) : undefined}
                    onKeyDown={
                      canChooseDoctrine
                        ? (e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setFocusedDoctrineId(docId);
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
                      canChooseDoctrine ? 'cursor-pointer hover:brightness-110' : ''
                    } ${isLockedOut ? 'opacity-45' : ''}`}
                  >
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

                      {canChooseDoctrine && (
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
                                {tierUnlocked ? 'Active' : tierDef.unlockLabel}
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

            {/* Doctrine Footer */}
            <div className="px-4 py-3 sm:px-5 border-t border-[#4a3b20] bg-[#0e1218]/95 flex flex-wrap items-center justify-between gap-3 shrink-0">
              {canChooseDoctrine ? (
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
                      onClick={() => onSelectDoctrine(focusedDoctrineId)}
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
                      ? 'Tiers II & III unlock automatically upon reaching Era III and Era IV.'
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
          </>
        ) : (
          <>
            {/* Ideology Status Bar */}
            <div className="px-4 py-2 sm:px-5 bg-[#101620] border-b border-[#3a3122] flex flex-wrap items-center justify-between gap-2 text-[11px] sm:text-xs shrink-0">
              <div className="flex items-center gap-2 text-[#d6cbb3] flex-wrap">
                {!ideologyUnlock.unlocked ? (
                  <span className="inline-flex items-center gap-1.5 text-[#fbbf24] font-semibold">
                    <Lock className="w-3.5 h-3.5 shrink-0" />
                    {ideologyUnlock.reason}
                  </span>
                ) : chosenIdeoDef ? (
                  <span className="inline-flex items-center gap-2 font-semibold flex-wrap">
                    <span style={{ color: chosenIdeoDef.accentHex }} className="inline-flex items-center gap-1">
                      <Check className="w-3.5 h-3.5 shrink-0" />
                      Active Ideology: {chosenIdeoDef.name}
                    </span>
                    {freeTenets > 0 ? (
                      <span className="px-2 py-0.5 rounded-xs border border-[#38bdf8]/60 bg-[#0e2234] text-[#bae6fd] font-mono-num">
                        {freeTenets} Free Tenet Pick{freeTenets > 1 ? 's' : ''} Available
                      </span>
                    ) : (
                      <span className="text-[#9ca3af]">
                        · Next free Tenet at Era IV &amp; Era V (or unlock now for {IDEOLOGY_TENET_GOLD_COST}G)
                      </span>
                    )}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-[#7dd3fc] font-semibold">
                    <Flame className="w-3.5 h-3.5 text-[#38bdf8] shrink-0" />
                    Ideology Unlocked! Choose Freedom, Order, or Autocracy. First adopter gains +1 Bonus Free Tenet!
                  </span>
                )}
              </div>
              <div className="text-[11px] font-mono-num text-[#9ca3af] flex items-center gap-2">
                <span className="text-[#6ee7b7]">Shared: +25 Rel</span>
                <span aria-hidden="true">·</span>
                <span className="text-[#fca5a5]">Rival: -35 Rel</span>
              </div>
            </div>

            {/* 3 Polarizing Ideologies Grid */}
            <div className="flex-1 overflow-y-auto p-3 sm:p-4 grid grid-cols-1 lg:grid-cols-3 gap-3">
              {IDEOLOGY_ORDER.map((ideoId) => {
                const def = IDEOLOGIES[ideoId];
                const isChosen = playerState.ideology === ideoId;
                const isLockedOut = Boolean(playerState.ideology) && !isChosen;
                const isSelectedDraft = canAdoptIdeology && focusedIdeologyId === ideoId;
                const firstAdopterAvailable = !adoptedIdeologies.includes(ideoId);

                return (
                  <div
                    key={ideoId}
                    role={canAdoptIdeology ? 'button' : undefined}
                    tabIndex={canAdoptIdeology ? 0 : undefined}
                    onClick={canAdoptIdeology ? () => setFocusedIdeologyId(ideoId) : undefined}
                    onKeyDown={
                      canAdoptIdeology
                        ? (e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setFocusedIdeologyId(ideoId);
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
                      canAdoptIdeology ? 'cursor-pointer hover:brightness-110' : ''
                    } ${isLockedOut ? 'opacity-45' : ''}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className="w-10 h-10 rounded border flex items-center justify-center shrink-0"
                          style={{
                            borderColor: def.borderHex,
                            backgroundColor: 'rgba(10, 13, 18, 0.78)',
                          }}
                        >
                          <IdeologyIcon id={ideoId} color={def.accentHex} />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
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
                                Active
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] font-semibold mt-0.5" style={{ color: def.accentHex }}>
                            {def.archetypeTag}
                          </div>
                        </div>
                      </div>

                      {canAdoptIdeology && (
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

                    {!playerState.ideology && firstAdopterAvailable && (
                      <div className="inline-flex items-center gap-1.5 self-start px-2 py-0.5 rounded-xs border border-[#fbbf24]/60 bg-[#241c0c] text-[10px] font-display font-bold uppercase tracking-wider text-[#fde68a]">
                        <Sparkles className="w-3 h-3 text-[#fbbf24]" />
                        <span>First Adopter: +1 Bonus Free Tenet</span>
                      </div>
                    )}

                    <p className="text-xs text-[#cbd5e1] leading-relaxed">{def.description}</p>

                    {/* 4 Tenets List */}
                    <div className="space-y-2 mt-0.5">
                      {def.tenets.map((tenet) => {
                        const isTenetActive = isChosen && activeTenets.includes(tenet.id);
                        const canUseFree = isChosen && !isTenetActive && freeTenets > 0 && !isAiTurn;
                        const canBuyGold =
                          isChosen &&
                          !isTenetActive &&
                          freeTenets === 0 &&
                          playerState.gold >= IDEOLOGY_TENET_GOLD_COST &&
                          !isAiTurn;
                        const canUnlock = Boolean(onUnlockTenet && (canUseFree || canBuyGold));

                        return (
                          <div
                            key={tenet.id}
                            className={`rounded-xs border px-2.5 py-2 transition-colors ${
                              isTenetActive
                                ? 'bg-[#0b1017]/95'
                                : 'border-[#252c38] bg-[#0b0e14]/80'
                            }`}
                            style={isTenetActive ? { borderColor: def.borderHex } : undefined}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="font-display text-xs font-bold text-[#f3ecdd]">
                                    {tenet.name}
                                  </span>
                                  <span
                                    className="font-mono-num text-[10px] font-semibold"
                                    style={{ color: def.accentHex }}
                                  >
                                    {tenet.effectBadge}
                                  </span>
                                </div>
                                <p className="text-[11px] text-[#9ca3af] mt-0.5 leading-snug">
                                  {tenet.summary}
                                </p>
                              </div>

                              {isChosen && (
                                isTenetActive ? (
                                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-xs border border-[#34d399]/60 bg-[#0d241b] text-[10px] font-display font-bold text-[#6ee7b7] shrink-0">
                                    <Check className="w-3 h-3" /> Active
                                  </span>
                                ) : onUnlockTenet ? (
                                  <button
                                    type="button"
                                    disabled={!canUnlock}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onUnlockTenet(tenet.id);
                                    }}
                                    className={`px-2 py-1 rounded-xs border font-mono-num text-[10px] font-bold whitespace-nowrap shrink-0 transition-colors ${
                                      canUseFree
                                        ? 'border-[#38bdf8] bg-[#0f293e] text-[#bae6fd] hover:brightness-115 cursor-pointer'
                                        : canBuyGold
                                        ? 'border-[#c59b49] bg-[#241c0d] text-[#f5d78e] hover:border-[#fde68a] cursor-pointer'
                                        : 'border-[#2c3340] bg-[#101319] text-[#6b7280] cursor-not-allowed'
                                    }`}
                                  >
                                    {canUseFree ? 'Free Pick' : `${IDEOLOGY_TENET_GOLD_COST}G`}
                                  </button>
                                ) : null
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Ideology Footer */}
            <div className="px-4 py-3 sm:px-5 border-t border-[#4a3b20] bg-[#0e1218]/95 flex flex-wrap items-center justify-between gap-3 shrink-0">
              {canAdoptIdeology && onAdoptIdeology ? (
                <>
                  <div className="min-w-0 text-xs text-[#d6cbb3]">
                    Selected Ideology:{' '}
                    <strong className="font-display" style={{ color: focusedIdeoDef.accentHex }}>
                      {focusedIdeoDef.name}
                    </strong>{' '}
                    <span className="text-[#9ca3af] hidden sm:inline">
                      ({!adoptedIdeologies.includes(focusedIdeologyId)
                        ? 'First Adopter Bonus: 2+ Free Tenets'
                        : 'Grants 1+ Free Tenet immediately'}
                      )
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
                      onClick={() => onAdoptIdeology(focusedIdeologyId)}
                      className="min-h-[42px] px-4 py-2 rounded-xs border border-[#7dd3fc] bg-gradient-to-b from-[#0284c7] to-[#075985] text-xs font-display font-extrabold uppercase tracking-wider text-white hover:brightness-110 shadow-[0_0_16px_rgba(56,189,248,0.35)] cursor-pointer"
                    >
                      Embrace {focusedIdeoDef.name}
                    </button>
                  </div>
                </>
              ) : (
                <div className="w-full flex items-center justify-between gap-3">
                  <span className="text-xs text-[#9ca3af]">
                    {chosenIdeoDef
                      ? `Treasury: ${playerState.gold}G · Tenet cost ${IDEOLOGY_TENET_GOLD_COST}G (or free on Era IV & V).`
                      : `Unlock Ideologies at Era III or ${IDEOLOGY_BUILDING_UNLOCK_COUNT} built cities.`}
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
          </>
        )}
      </div>
    </div>
  );
}
