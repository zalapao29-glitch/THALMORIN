import { useEffect, useState } from 'react';
import { FolderOpen, Save, Sparkles, Trash2, X } from 'lucide-react';
import { getDifficultyConfig } from '../data/difficulty';
import { ERA_ROMAN, FACTIONS } from '../game/factions';
import { soundEngine } from '../game/audio';
import { WorldState } from '../game/engine';
import {
  deleteManualSlot,
  getAutoSaveSummary,
  listManualSaves,
  loadAutoCampaign,
  loadFromManualSlot,
  MAX_MANUAL_SLOTS,
  SavedCampaign,
  SaveMetadata,
  saveToManualSlot,
} from '../game/saveLoad';

interface SaveLoadModalProps {
  open: boolean;
  world: WorldState;
  isAiTurn: boolean;
  onClose: () => void;
  onLoadWorld: (saved: SavedCampaign) => void;
}

function formatSavedTime(ts: number): string {
  try {
    const d = new Date(ts);
    return d.toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return 'Saved';
  }
}

export function SaveLoadModal({
  open,
  world,
  isAiTurn,
  onClose,
  onLoadWorld,
}: SaveLoadModalProps) {
  const [autoMeta, setAutoMeta] = useState<SaveMetadata | null>(null);
  const [manualMetas, setManualMetas] = useState<(SaveMetadata | null)[]>([]);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const refreshSlots = () => {
    setAutoMeta(getAutoSaveSummary());
    setManualMetas(listManualSaves());
  };

  useEffect(() => {
    if (open) {
      refreshSlots();
      setStatusMsg(null);
    }
  }, [open]);

  if (!open) return null;

  const handleSaveSlot = (idx: number) => {
    if (isAiTurn) return;
    const saved = saveToManualSlot(idx, world);
    if (saved) {
      soundEngine.playUiClick();
      refreshSlots();
      setStatusMsg(`Saved Turn ${saved.turn} to Slot ${idx + 1}.`);
    } else {
      setStatusMsg('Could not save campaign (browser storage full).');
    }
  };

  const handleLoadSlot = (idx: number) => {
    if (isAiTurn) return;
    const loaded = loadFromManualSlot(idx);
    if (loaded) {
      soundEngine.playEraHorn();
      onLoadWorld(loaded);
      onClose();
    } else {
      setStatusMsg(`Slot ${idx + 1} could not be loaded.`);
    }
  };

  const handleDeleteSlot = (idx: number) => {
    soundEngine.playUiClick();
    deleteManualSlot(idx);
    refreshSlots();
    setStatusMsg(`Cleared Slot ${idx + 1}.`);
  };

  const handleLoadAuto = () => {
    if (isAiTurn) return;
    const loaded = loadAutoCampaign();
    if (loaded) {
      soundEngine.playEraHorn();
      onLoadWorld(loaded);
      onClose();
    } else {
      setStatusMsg('No valid auto-save found.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-3 sm:p-4 select-none"
      role="dialog"
      aria-modal="true"
      aria-label="Campaign Save and Load"
    >
      <div className="iron-panel rounded-xs border-2 border-[#785e30] w-full max-w-[560px] max-h-[90dvh] flex flex-col overflow-hidden shadow-[0_24px_64px_rgba(0,0,0,0.85)]">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#594726] bg-[#10141c]">
          <div className="flex items-center gap-2.5 min-w-0">
            <Save className="w-4 h-4 text-[#e2be73] shrink-0" />
            <div className="min-w-0">
              <h2 className="font-display text-sm sm:text-base font-bold tracking-wider uppercase text-[#f0d699] truncate">
                Campaign Chronology (Save / Load)
              </h2>
              <p className="text-[11px] text-[#9ca3af] font-mono-num">
                Active Difficulty:{' '}
                <strong style={{ color: getDifficultyConfig(world.difficulty).accentHex }}>
                  {getDifficultyConfig(world.difficulty).name}
                </strong>{' '}
                (AI {getDifficultyConfig(world.difficulty).aiYieldPct}% Yields
                {getDifficultyConfig(world.difficulty).aiCombatPct > 0
                  ? ` · +${getDifficultyConfig(world.difficulty).aiCombatPct}% Combat`
                  : ''}
                )
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Save and Load Modal"
            className="min-w-[34px] min-h-[34px] inline-flex items-center justify-center rounded-xs border border-[#594726] bg-[#141821] text-[#d6cbb3] hover:border-[#e2be73] hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 space-y-3.5 overflow-y-auto">
          {statusMsg && (
            <div className="px-3 py-2 rounded-xs border border-[#34d399]/50 bg-[#0d2219] text-xs text-[#a7f3d0]">
              {statusMsg}
            </div>
          )}

          {/* Auto-Save Banner */}
          <div className="filigree-inset rounded-xs p-3 border border-[#6b532b]">
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <div className="flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[#38bdf8]" />
                <span className="font-display text-xs font-bold uppercase tracking-wider text-[#bae6fd]">
                  Turn Auto-Save
                </span>
              </div>
              {autoMeta && (
                <span className="font-mono-num text-[11px] text-[#94a3b8]">
                  {formatSavedTime(autoMeta.savedAt)}
                </span>
              )}
            </div>

            {autoMeta ? (
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs text-[#f3ecdd]">
                    <span
                      className="w-2.5 h-2.5 rounded-xs shrink-0 border border-white/30"
                      style={{ backgroundColor: FACTIONS[autoMeta.factionId]?.color ?? '#c59b49' }}
                    />
                    <span className="font-display font-bold truncate">{autoMeta.factionName}</span>
                    <span className="font-mono-num text-[#e2be73]">
                      Turn {autoMeta.turn} · Era {ERA_ROMAN[autoMeta.era]}
                    </span>
                  </div>
                  <div className="text-[11px] text-[#a89f8c] font-mono-num mt-0.5">
                    {autoMeta.citiesCount} Strongholds · {getDifficultyConfig(autoMeta.difficulty).name} · Seed {autoMeta.seedCode}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={isAiTurn}
                  onClick={handleLoadAuto}
                  className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-xs border border-[#38bdf8] bg-[#102638] text-xs font-semibold text-[#e0f2fe] hover:border-[#7dd3fc] hover:bg-[#16334a] disabled:opacity-45 cursor-pointer"
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                  <span>Load Auto-Save</span>
                </button>
              </div>
            ) : (
              <p className="text-xs text-[#9ca3af]">
                Auto-saves automatically at the end of every turn.
              </p>
            )}
          </div>

          {/* Manual Save Slots */}
          <div className="space-y-2">
            <div className="text-[11px] font-display uppercase tracking-wider text-[#b8a98a]">
              Manual Save Slots ({MAX_MANUAL_SLOTS})
            </div>

            {Array.from({ length: MAX_MANUAL_SLOTS }, (_, idx) => {
              const meta = manualMetas[idx] ?? null;
              return (
                <div
                  key={idx}
                  className="rounded-xs p-3 border border-[#4a3b20] bg-[#11151d] flex flex-wrap items-center justify-between gap-2.5"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-display text-xs font-bold text-[#e2be73]">
                        Slot {idx + 1}
                      </span>
                      {meta ? (
                        <span className="font-mono-num text-[11px] text-[#94a3b8]">
                          {formatSavedTime(meta.savedAt)}
                        </span>
                      ) : (
                        <span className="text-[11px] text-[#6b7280]">Empty</span>
                      )}
                    </div>
                    {meta && (
                      <div className="mt-1 flex items-center gap-2 text-xs text-[#e8e1d1] flex-wrap">
                        <span
                          className="w-2.5 h-2.5 rounded-xs shrink-0"
                          style={{ backgroundColor: FACTIONS[meta.factionId]?.color ?? '#c59b49' }}
                        />
                        <span className="font-semibold">{meta.factionName}</span>
                        <span className="font-mono-num text-[#cbd5e1]">
                          Turn {meta.turn} · Era {ERA_ROMAN[meta.era]} · {meta.citiesCount}C · {getDifficultyConfig(meta.difficulty).name}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={isAiTurn}
                      onClick={() => handleSaveSlot(idx)}
                      className="inline-flex items-center gap-1 min-h-[36px] px-2.5 py-1.5 rounded-xs border border-[#8c6b32] bg-[#1d1810] text-xs font-semibold text-[#f4d791] hover:border-[#f5d78e] disabled:opacity-45 cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>{meta ? 'Overwrite' : 'Save'}</span>
                    </button>

                    {meta && (
                      <>
                        <button
                          type="button"
                          disabled={isAiTurn}
                          onClick={() => handleLoadSlot(idx)}
                          className="inline-flex items-center gap-1 min-h-[36px] px-2.5 py-1.5 rounded-xs border border-[#34d399]/70 bg-[#0e2119] text-xs font-semibold text-[#a7f3d0] hover:border-[#6ee7b7] disabled:opacity-45 cursor-pointer"
                        >
                          <FolderOpen className="w-3.5 h-3.5" />
                          <span>Load</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteSlot(idx)}
                          aria-label={`Delete Slot ${idx + 1}`}
                          title={`Clear Slot ${idx + 1}`}
                          className="inline-flex items-center justify-center min-w-[36px] min-h-[36px] rounded-xs border border-[#592626] bg-[#1f1215] text-[#fca5a5] hover:border-[#f87171] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
