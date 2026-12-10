import { Crown, Handshake, Swords } from 'lucide-react';
import { DOCTRINES, getDoctrineAlignment, getDoctrineTierForEra } from '../data/doctrines';
import { FACTIONS } from '../game/factions';
import { FactionId, FactionState } from '../game/types';
import { FactionSpritePreview } from './FactionSpritePreview';

interface FirstContactModalProps {
  factionId: FactionId | null;
  playerState?: FactionState;
  targetState?: FactionState;
  onDeclareWar: (factionId: FactionId) => void;
  onGreetInPeace: (factionId: FactionId) => void;
}

const FACTION_GREETINGS: Record<FactionId, string> = {
  terran:
    '“Our scouts have charted your banners on the horizon. Will you sign an imperial trade charter, or test your steel against our legions?”',
  sylvan:
    '“The ancient boughs whispered of your approach. Tread gently upon these woods, stranger, and peace may flourish between our realms.”',
  devourer:
    '“Chitinous heralds emerge from the mire, sizing up your strongholds. Tribute of gold will stay the swarm—for now.”',
  ironforge:
    '“From the deep holds of stone and rune, we greet your envoys. Honour our mountain borders, and trade caravans shall roll.”',
  necropolis:
    '“Cold winds carry word of your living empire. Offer peaceful passage, or swell the silent ranks of the undying.”',
  draconic:
    '“Winged sentinels circle high above your borderlands. Speak wisely—our wyrms respect strength and golden tribute alike.”',
};

export function FirstContactModal({
  factionId,
  playerState,
  targetState,
  onDeclareWar,
  onGreetInPeace,
}: FirstContactModalProps) {
  if (!factionId) return null;
  const faction = FACTIONS[factionId];
  const docDef = targetState?.doctrine ? DOCTRINES[targetState.doctrine] : null;
  const docTier = targetState?.doctrine ? getDoctrineTierForEra(targetState.era) : 0;
  const docAlign = getDoctrineAlignment(playerState?.doctrine, targetState?.doctrine);

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="iron-panel gold-frame rounded-md max-w-md w-full max-h-[90dvh] overflow-y-auto p-5 sm:p-6">
        <div className="text-center">
          <span className="font-display text-[11px] font-bold uppercase tracking-[0.2em] text-[#e2be73]">
            First Contact Established
          </span>
          <h2 className="font-display text-xl sm:text-2xl font-extrabold tracking-wide text-[#f3ecdd] mt-1">
            {faction.name}
          </h2>
          <p className="text-xs text-[#9ca3af] mt-0.5">{faction.subtitle}</p>
        </div>

        <div className="mt-4 flex items-center gap-3.5 bg-[#0e1218] border border-[#3a301d] rounded p-3.5">
          <FactionSpritePreview
            factionId={factionId}
            glowColor={faction.colorGlow}
            softColor={faction.colorSoft}
            size={74}
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span
                className="w-2.5 h-2.5 rounded-xs shrink-0 border border-black/60"
                style={{ backgroundColor: faction.color }}
              />
              <span className="font-display text-xs font-bold text-[#e2be73]">
                {faction.traitTitle}
              </span>
            </div>
            <p className="text-xs text-[#cbd5e1] mt-1 leading-relaxed">
              {faction.traitDescription}
            </p>
            {docDef && (
              <div className="mt-2 flex items-center gap-2 flex-wrap">
                <span
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-xs text-[10px] font-display font-bold uppercase tracking-wider border"
                  style={{
                    borderColor: docDef.borderHex,
                    backgroundColor: docDef.surfaceHex,
                    color: docDef.accentHex,
                  }}
                >
                  <Crown className="w-3 h-3 shrink-0" />
                  <span>
                    {docDef.name} · Tier {docTier === 3 ? 'III' : docTier === 2 ? 'II' : 'I'}
                  </span>
                </span>
                {docAlign === 'same' && (
                  <span className="text-[10px] font-semibold text-[#6ee7b7]">
                    +30 Kindred Doctrine
                  </span>
                )}
                {docAlign === 'opposed' && (
                  <span className="text-[10px] font-semibold text-[#fca5a5]">
                    -25 Opposing Doctrine
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        <blockquote className="mt-3.5 text-xs sm:text-sm italic text-[#d6cbb3] bg-[#0b0e14]/80 border-l-2 border-[#c59b49] px-3 py-2.5 rounded-r leading-relaxed">
          {FACTION_GREETINGS[factionId]}
        </blockquote>

        <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => onDeclareWar(factionId)}
            className="inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded font-display font-bold text-xs tracking-wider uppercase bg-[#3b1216] text-[#fecaca] border border-[#dc2626] hover:bg-[#4e181d] hover:border-[#f87171] transition-colors cursor-pointer"
          >
            <Swords className="w-4 h-4 text-[#f87171] shrink-0" />
            <span>Declare War</span>
          </button>

          <button
            type="button"
            onClick={() => onGreetInPeace(factionId)}
            className="inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded font-display font-bold text-xs tracking-wider uppercase bg-gradient-to-b from-[#d4ab57] to-[#a97f2c] text-[#0c0f14] border border-[#f2d28a] hover:brightness-110 transition-all cursor-pointer"
          >
            <Handshake className="w-4 h-4 shrink-0" />
            <span>Greet in Peace (+15G)</span>
          </button>
        </div>
      </div>
    </div>
  );
}
