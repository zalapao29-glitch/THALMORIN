import { useEffect, useMemo, useState } from 'react';
import {
  Anchor,
  BookOpen,
  Castle,
  Check,
  Coins,
  Crown,
  FlaskConical,
  Lock,
  Shield,
  Sparkles,
  Swords,
  Wind,
  X,
} from 'lucide-react';
import {
  FACTION_UNIQUE_UNITS,
  getResolvedTechNode,
  getTechRushGoldCost,
  getUnitProgressionTier,
  TECH_ROW_LABELS,
  TECH_TREE_NODES,
  TechNodeDef,
} from '../data/techTreeData';
import { isTechAvailable } from '../game/engine';
import { ERA_NAMES, ERA_ROMAN, FACTIONS, getEffectiveBlueprint } from '../game/factions';
import { Era, FactionState, TechRow } from '../game/types';
import { UnitPortraitCanvas } from './UnitPortraitCanvas';

interface TechTreeModalProps {
  open: boolean;
  playerState: FactionState;
  goldIncome: number;
  scienceIncome: number;
  isAiTurn: boolean;
  onClose: () => void;
  onSelectTech: (techId: string) => void;
  onRushTech: (techId: string) => void;
}

const COL_W = 198;
const COL_GAP = 54;
const COL_STEP = COL_W + COL_GAP;
const ROW_H = 66;
const ROW_GAP = 14;
const ROW_STEP = ROW_H + ROW_GAP;
const PAD_X = 24;
const PAD_TOP = 48;
const PAD_BOT = 24;

const CANVAS_W = PAD_X * 2 + 5 * COL_W + 4 * COL_GAP;
const CANVAS_H = PAD_TOP + 7 * ROW_H + 6 * ROW_GAP + PAD_BOT;

function getNodePos(era: Era, row: TechRow) {
  return {
    x: PAD_X + (era - 1) * COL_STEP,
    y: PAD_TOP + (row - 1) * ROW_STEP,
  };
}

function TechRowIcon({ iconKey, className }: { iconKey: TechNodeDef['iconKey']; className?: string }) {
  switch (iconKey) {
    case 'infantry':
      return <Shield className={className} />;
    case 'cavalry':
      return <Wind className={className} />;
    case 'ranged':
      return <Sparkles className={className} />;
    case 'siege':
      return <Castle className={className} />;
    case 'economy':
      return <Coins className={className} />;
    case 'logistics':
      return <Anchor className={className} />;
    case 'heritage':
      return <Crown className={className} />;
    default:
      return <Swords className={className} />;
  }
}

export function TechTreeModal({
  open,
  playerState,
  goldIncome,
  scienceIncome,
  isAiTurn,
  onClose,
  onSelectTech,
  onRushTech,
}: TechTreeModalProps) {
  const [selectedTechId, setSelectedTechId] = useState<string>('t_e1_infantry');

  const faction = FACTIONS[playerState.id];

  const resolvedNodes = useMemo(
    () =>
      TECH_TREE_NODES.map((n) => getResolvedTechNode(n.id, playerState.id)!).filter(Boolean),
    [playerState.id]
  );

  // Focus active or first available tech whenever modal opens
  useEffect(() => {
    if (!open) return;
    if (playerState.activeTechId) {
      setSelectedTechId(playerState.activeTechId);
      return;
    }
    const firstAvail = resolvedNodes.find((n) => isTechAvailable(playerState, n.id));
    if (firstAvail) {
      setSelectedTechId(firstAvail.id);
    }
  }, [open, playerState.activeTechId, playerState.researchedTechIds.length]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const selectedNode =
    resolvedNodes.find((n) => n.id === selectedTechId) ?? resolvedNodes[0];

  const isSelectedResearched = playerState.researchedTechIds.includes(selectedNode.id);
  const isSelectedActive = playerState.activeTechId === selectedNode.id;
  const isSelectedAvailable = isTechAvailable(playerState, selectedNode.id);

  const effectiveProgress = isSelectedActive
    ? playerState.activeTechProgress + playerState.science
    : isSelectedAvailable && playerState.activeTechId === null
    ? playerState.science
    : 0;
  const rushGoldCost = getTechRushGoldCost(selectedNode, effectiveProgress);
  const canRush = !isAiTurn && isSelectedAvailable && playerState.gold >= rushGoldCost;
  const canStartResearch = !isAiTurn && isSelectedAvailable && !isSelectedActive;
  const willAdvanceEra = selectedNode.era > playerState.era;

  const missingPrereqNames = selectedNode.requires
    .filter((req) => !playerState.researchedTechIds.includes(req))
    .map((req) => resolvedNodes.find((n) => n.id === req)?.name ?? req);

  const activeNode = playerState.activeTechId
    ? resolvedNodes.find((n) => n.id === playerState.activeTechId) ?? null
    : null;

  const uniqueBlueprint = selectedNode.effect.unlocksUniqueUnit
    ? getEffectiveBlueprint(
        playerState.id,
        selectedNode.era,
        'unique',
        playerState.researchedTechIds
      ) ?? FACTION_UNIQUE_UNITS[playerState.id]
    : null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/82 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-6xl h-[92dvh] max-h-[860px] iron-panel border-2 border-[#8c6b32] rounded-sm shadow-[0_24px_80px_rgba(0,0,0,0.9)] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Modal Header */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5 border-b border-[#594726] bg-gradient-to-r from-[#12161e] via-[#171d27] to-[#12161e]">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-[#e2be73] shrink-0" />
              <h2 className="font-display text-sm sm:text-lg font-extrabold tracking-[0.12em] text-[#f4d791] uppercase truncate">
                {faction.name} · Tech Tree
              </h2>
            </div>
            <p className="text-[11px] sm:text-xs text-[#b0a48e] mt-0.5">
              Era {ERA_ROMAN[playerState.era]} ({ERA_NAMES[playerState.era]}) · Researching a tech in a higher Era advances your kingdom automatically.
            </p>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3 ml-auto">
            <div className="flex items-center gap-2.5 px-3 py-1.5 rounded-xs filigree-inset text-xs font-mono-num">
              <span className="inline-flex items-center gap-1 text-[#f3ecdd]">
                <Coins className="w-3.5 h-3.5 text-[#e2be73]" />
                {playerState.gold}
                <span className="text-[#9ca3af] text-[11px]">+{goldIncome}</span>
              </span>
              <span className="h-3.5 w-px bg-[#4a3b20]" />
              <span className="inline-flex items-center gap-1 text-[#7dd3fc]">
                <FlaskConical className="w-3.5 h-3.5 text-[#38bdf8]" />
                +{scienceIncome}/t
              </span>
              <span className="hidden sm:inline h-3.5 w-px bg-[#4a3b20]" />
              <span className="hidden sm:inline text-[#d6cbb3]">
                {playerState.researchedTechIds.length}/35
              </span>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close Tech Tree"
              className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-xs border border-[#594726] bg-[#13171f] text-[#d6cbb3] hover:border-[#e2be73] hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Active Research Banner (if active or banked) */}
        <div className="shrink-0 px-4 py-1.5 sm:px-5 bg-[#0e1219] border-b border-[#3a2f1d] flex flex-wrap items-center justify-between gap-2 text-xs">
          {activeNode ? (
            <div className="flex items-center gap-3 flex-1 min-w-0">
              <span className="font-display text-[11px] uppercase tracking-wider text-[#38bdf8] shrink-0">
                Active Research:
              </span>
              <span className="font-display font-bold text-[#f3ecdd] truncate">
                {activeNode.name}
              </span>
              <div className="flex-1 max-w-[200px] h-2 bg-[#07090d] rounded-xs border border-[#2d3e54] overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#0284c7] to-[#38bdf8] transition-all"
                  style={{
                    width: `${Math.min(
                      100,
                      Math.round((playerState.activeTechProgress / activeNode.scienceCost) * 100)
                    )}%`,
                  }}
                />
              </div>
              <span className="font-mono-num text-[#7dd3fc] shrink-0">
                {playerState.activeTechProgress}/{activeNode.scienceCost} Sci
              </span>
            </div>
          ) : (
            <div className="text-[#e2be73] font-medium">
              No active research selected — click any glowing node below to begin accumulating Science.
              {playerState.science > 0 && (
                <span className="font-mono-num text-[#7dd3fc] ml-2">
                  ({playerState.science} banked Science ready)
                </span>
              )}
            </div>
          )}
        </div>

        {/* Horizontal & Vertical Scrollable 5-Era x 7-Row Tree Grid */}
        <div className="flex-1 min-h-0 overflow-auto bg-[#0a0d12]">
          <div
            className="relative select-none"
            style={{ width: CANVAS_W, height: CANVAS_H }}
          >
            {/* Era Column Vertical Separators & Headers */}
            {([1, 2, 3, 4, 5] as Era[]).map((era) => {
              const colX = PAD_X + (era - 1) * COL_STEP;
              const isCurrentEra = era === playerState.era;
              const isPastEra = era < playerState.era;
              return (
                <div
                  key={`era-col-${era}`}
                  className={`absolute top-2 bottom-2 rounded-xs border ${
                    isCurrentEra
                      ? 'bg-[#131924]/70 border-[#8c6b32]/65'
                      : isPastEra
                      ? 'bg-[#0e1218]/50 border-[#283140]/50'
                      : 'bg-[#0b0e14]/40 border-[#1f2633]/50'
                  }`}
                  style={{ left: colX - 8, width: COL_W + 16 }}
                >
                  <div className="px-2.5 py-1.5 border-b border-[#2a3242]/70 flex items-center justify-between gap-1">
                    <span
                      className={`font-display text-xs font-extrabold tracking-wider uppercase shrink-0 ${
                        isCurrentEra ? 'text-[#f4d791]' : 'text-[#b8a98a]'
                      }`}
                    >
                      Era {ERA_ROMAN[era]}
                    </span>
                    <span className="text-[10px] text-[#8b816f] truncate">
                      {getUnitProgressionTier(era).name}
                    </span>
                  </div>
                </div>
              );
            })}

            {/* SVG Bezier Prerequisite Connectors */}
            <svg
              className="absolute inset-0 pointer-events-none"
              width={CANVAS_W}
              height={CANVAS_H}
            >
              {resolvedNodes.map((node) => {
                const targetPos = getNodePos(node.era, node.row);
                const endX = targetPos.x;
                const endY = targetPos.y + ROW_H / 2;
                const targetDone = playerState.researchedTechIds.includes(node.id);
                const targetActive = playerState.activeTechId === node.id;
                const targetAvail = isTechAvailable(playerState, node.id);

                return node.requires.map((reqId) => {
                  const reqNode = resolvedNodes.find((r) => r.id === reqId);
                  if (!reqNode) return null;
                  const srcPos = getNodePos(reqNode.era, reqNode.row);
                  const startX = srcPos.x + COL_W;
                  const startY = srcPos.y + ROW_H / 2;
                  const midX = (startX + endX) / 2;
                  const reqDone = playerState.researchedTechIds.includes(reqId);

                  let stroke = '#2b3444';
                  let strokeWidth = 1.5;
                  let dash: string | undefined = '4 4';

                  if (reqDone && targetDone) {
                    stroke = '#e2be73';
                    strokeWidth = 2.4;
                    dash = undefined;
                  } else if (reqDone && targetActive) {
                    stroke = '#38bdf8';
                    strokeWidth = 2.5;
                    dash = undefined;
                  } else if (reqDone && targetAvail) {
                    stroke = '#c59b49';
                    strokeWidth = 2;
                    dash = undefined;
                  }

                  return (
                    <path
                      key={`${reqId}->${node.id}`}
                      d={`M ${startX} ${startY} C ${midX} ${startY}, ${midX} ${endY}, ${endX} ${endY}`}
                      fill="none"
                      stroke={stroke}
                      strokeWidth={strokeWidth}
                      strokeDasharray={dash}
                    />
                  );
                });
              })}
            </svg>

            {/* 35 Tech Node Cards */}
            {resolvedNodes.map((node) => {
              const pos = getNodePos(node.era, node.row);
              const done = playerState.researchedTechIds.includes(node.id);
              const active = playerState.activeTechId === node.id;
              const avail = isTechAvailable(playerState, node.id);
              const isSelected = selectedTechId === node.id;
              const pct = active
                ? Math.min(100, Math.round((playerState.activeTechProgress / node.scienceCost) * 100))
                : 0;

              let cardClasses =
                'border-[#272f3d] bg-[#0d1016] text-[#7c8596] opacity-75 hover:opacity-95';
              if (done) {
                cardClasses =
                  'border-[#c59b49] bg-gradient-to-b from-[#1e1b14] to-[#13120e] text-[#f3ecdd]';
              } else if (active) {
                cardClasses =
                  'border-[#38bdf8] bg-gradient-to-b from-[#122030] to-[#0d1520] text-[#f3ecdd] shadow-[0_0_16px_rgba(56,189,248,0.28)]';
              } else if (avail) {
                cardClasses =
                  'border-[#8c6b32] bg-[#151b26] text-[#f3ecdd] hover:border-[#e2be73] hover:bg-[#1b2331]';
              }

              return (
                <button
                  key={node.id}
                  type="button"
                  onClick={() => setSelectedTechId(node.id)}
                  style={{
                    left: pos.x,
                    top: pos.y,
                    width: COL_W,
                    height: ROW_H,
                  }}
                  className={`absolute rounded-xs border px-2.5 py-2 text-left flex flex-col justify-between transition-all cursor-pointer ${cardClasses} ${
                    isSelected ? 'ring-2 ring-[#f5d78e] ring-offset-1 ring-offset-[#0a0d12]' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-1.5 min-w-0">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <TechRowIcon
                        iconKey={node.iconKey}
                        className={`w-3.5 h-3.5 shrink-0 ${
                          done
                            ? 'text-[#e2be73]'
                            : active
                            ? 'text-[#38bdf8]'
                            : avail
                            ? 'text-[#d6cbb3]'
                            : 'text-[#64748b]'
                        }`}
                      />
                      <span className="font-display text-[11px] font-bold leading-tight truncate">
                        {node.name}
                      </span>
                      {node.effect.unlocksAscensionProject && (
                        <span className="px-1 py-0.5 rounded-xs text-[8px] font-display font-bold uppercase bg-[#1b2f45] text-[#7dd3fc] border border-[#38bdf8]/60 shrink-0">
                          Victory
                        </span>
                      )}
                    </div>

                    <div className="shrink-0">
                      {done ? (
                        <Check className="w-3.5 h-3.5 text-[#34d399]" />
                      ) : active ? (
                        <span className="font-mono-num text-[10px] font-bold text-[#38bdf8]">
                          {pct}%
                        </span>
                      ) : avail ? (
                        <span className="font-mono-num text-[10px] text-[#7dd3fc]">
                          {node.scienceCost}S
                        </span>
                      ) : (
                        <Lock className="w-3 h-3 text-[#64748b]" />
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 min-w-0">
                    {node.effect.unlocksUniqueUnit && (
                      <div className="shrink-0">
                        <UnitPortraitCanvas
                          factionId={playerState.id}
                          era={node.era}
                          slot="unique"
                          size={30}
                        />
                      </div>
                    )}
                    <div className="text-[10px] text-[#b0a48e] truncate">
                      {node.effectSummary[0]}
                    </div>
                  </div>

                  {active && (
                    <div className="w-full h-1 bg-[#080b10] rounded-xs overflow-hidden">
                      <div
                        className="h-full bg-[#38bdf8]"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Bottom Sticky Detail & Action Drawer */}
        <div className="shrink-0 border-t-2 border-[#785e30] bg-[#10141c] px-4 py-3 sm:px-5 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0 flex-1">
            {uniqueBlueprint && (
              <div className="p-0.5 rounded-xs border border-[#c59b49] bg-[#0b0e14] shrink-0">
                <UnitPortraitCanvas
                  factionId={playerState.id}
                  era={selectedNode.era}
                  slot="unique"
                  size={60}
                />
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <TechRowIcon iconKey={selectedNode.iconKey} className="w-4 h-4 text-[#e2be73] shrink-0" />
                <h3 className="font-display text-sm sm:text-base font-bold text-[#f4d791]">
                  {selectedNode.name}
                </h3>
                <span className="text-xs text-[#9ca3af] font-mono-num">
                  Era {ERA_ROMAN[selectedNode.era]} · {TECH_ROW_LABELS[selectedNode.row]} · {selectedNode.scienceCost} Science
                </span>
                {willAdvanceEra && !isSelectedResearched && (
                  <span className="text-[11px] font-semibold text-[#fbbf24]">
                    · Advances Kingdom to Era {ERA_ROMAN[selectedNode.era]}
                  </span>
                )}
              </div>

              <p className="text-xs text-[#c5bca8] mt-1">
                {selectedNode.description}
              </p>

              {uniqueBlueprint && (
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 mt-1 text-[11px] font-mono-num text-[#f3ecdd]">
                  <span className="font-display font-bold text-[#f4d791]">{uniqueBlueprint.name}</span>
                  <span className="text-[#9ca3af]">·</span>
                  <span>HP {uniqueBlueprint.maxHp}</span>
                  <span>·</span>
                  <span>ATK {uniqueBlueprint.attack}</span>
                  <span>·</span>
                  <span>DEF {uniqueBlueprint.defense}</span>
                  <span>·</span>
                  <span>RNG {uniqueBlueprint.range}</span>
                  <span>·</span>
                  <span>MOV {uniqueBlueprint.move}</span>
                  <span>·</span>
                  <span className="text-[#e2be73]">{uniqueBlueprint.cost}G</span>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1.5 text-[11px] text-[#e2be73]">
                {selectedNode.effectSummary.map((line) => (
                  <span key={line} className="inline-flex items-center gap-1">
                    <span>•</span>
                    <span>{line}</span>
                  </span>
                ))}
                {!isSelectedResearched && !isSelectedAvailable && missingPrereqNames.length > 0 && (
                  <span className="text-[#f87171]">
                    Requires: {missingPrereqNames.join(', ')}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isSelectedResearched ? (
              <div className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xs border border-[#34d399]/50 bg-[#0f241c] text-xs font-display font-bold text-[#34d399] uppercase tracking-wider">
                <Check className="w-4 h-4" />
                <span>Researched</span>
              </div>
            ) : isSelectedAvailable ? (
              <>
                <button
                  type="button"
                  disabled={!canStartResearch}
                  onClick={() => onSelectTech(selectedNode.id)}
                  className={`min-h-[44px] px-4 py-2 rounded-xs font-display text-xs font-bold uppercase tracking-wider transition-all whitespace-nowrap ${
                    isSelectedActive
                      ? 'border border-[#38bdf8] bg-[#132638] text-[#7dd3fc] cursor-default'
                      : canStartResearch
                      ? 'border border-[#38bdf8] bg-[#15283a] text-[#e0f2fe] hover:bg-[#1b3650] cursor-pointer'
                      : 'border border-[#333c4d] bg-[#141820] text-[#64748b] cursor-not-allowed'
                  }`}
                >
                  {isSelectedActive
                    ? `Researching (${playerState.activeTechProgress}/${selectedNode.scienceCost})`
                    : playerState.science >= selectedNode.scienceCost
                    ? 'Complete with Banked Sci'
                    : 'Start Research'}
                </button>

                <button
                  type="button"
                  disabled={!canRush}
                  onClick={() => onRushTech(selectedNode.id)}
                  title={`Finish ${selectedNode.name} immediately with Gold`}
                  className={`min-h-[44px] px-4 py-2 rounded-xs font-display text-xs font-bold uppercase tracking-wider transition-all whitespace-nowrap inline-flex items-center gap-1.5 ${
                    canRush
                      ? 'bg-gradient-to-b from-[#d9b25f] to-[#9b7123] text-[#0c0f14] border border-[#f5d78e] hover:brightness-110 cursor-pointer'
                      : 'border border-[#423622] bg-[#14161c] text-[#78716c] cursor-not-allowed'
                  }`}
                >
                  <Coins className="w-3.5 h-3.5 shrink-0" />
                  <span>Rush ({rushGoldCost}G)</span>
                </button>
              </>
            ) : (
              <div className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xs border border-[#323a48] bg-[#11151d] text-xs font-display font-bold text-[#7c8596] uppercase tracking-wider">
                <Lock className="w-3.5 h-3.5" />
                <span>Prerequisites Locked</span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
