import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Anchor,
  BookOpen,
  Castle,
  Check,
  Coins,
  Crown,
  FlaskConical,
  Landmark,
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
import { getWondersForTech, WONDER_BY_ID } from '../data/wonders';
import { isTechAvailable } from '../game/engine';
import { ERA_NAMES, ERA_ROMAN, FACTIONS, getEffectiveBlueprint } from '../game/factions';
import { Era, FactionState } from '../game/types';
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

const ERAS: Era[] = [1, 2, 3, 4, 5];
const COL_W = 224;
const COL_GAP = 56;
const COL_STEP = COL_W + COL_GAP;
const PAD_X = 24;
const ERA_HEADER_H = 38;
const CANVAS_PAD_BOT = 10;

const CANVAS_W = PAD_X * 2 + 5 * COL_W + 4 * COL_GAP;

interface NodeLayoutRect {
  x: number;
  y: number;
  width: number;
  height: number;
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
  const [viewportHeight, setViewportHeight] = useState<number>(520);
  const [isDragging, setIsDragging] = useState<boolean>(false);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{
    active: boolean;
    startX: number;
    startScrollLeft: number;
    didMove: boolean;
  }>({
    active: false,
    startX: 0,
    startScrollLeft: 0,
    didMove: false,
  });

  const faction = FACTIONS[playerState.id];

  const resolvedNodes = useMemo(
    () =>
      TECH_TREE_NODES.map((n) => getResolvedTechNode(n.id, playerState.id)!).filter(Boolean),
    [playerState.id]
  );

  // Group nodes per Era column sorted by row so Y-coordinates can dynamically fit viewport height
  const nodesByEra = useMemo(() => {
    const grouped: Record<Era, TechNodeDef[]> = { 1: [], 2: [], 3: [], 4: [], 5: [] };
    for (const node of resolvedNodes) {
      grouped[node.era].push(node);
    }
    for (const era of ERAS) {
      grouped[era].sort((a, b) => a.row - b.row);
    }
    return grouped;
  }, [resolvedNodes]);

  const maxRowsInAnyEra = useMemo(
    () => Math.max(1, ...ERAS.map((era) => nodesByEra[era].length)),
    [nodesByEra]
  );

  // Measure actual scrollable container height so all rows fit with zero vertical scroll
  useEffect(() => {
    if (!open) return;
    const el = scrollRef.current;
    if (!el) return;

    const updateSize = () => {
      if (el.clientHeight > 0) {
        setViewportHeight(el.clientHeight);
      }
    };

    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, [open]);

  // Compute dynamic Y-coordinates & compact card height for every node so everything fits vertically
  const { nodeLayoutMap, canvasHeight } = useMemo(() => {
    const h = Math.max(320, viewportHeight);
    const usableH = Math.max(220, h - ERA_HEADER_H - CANVAS_PAD_BOT);
    const minGap = 6;
    // Uniform compact card height fitted to the densest Era column
    const cardHeight = Math.min(
      68,
      Math.max(40, Math.floor((usableH - minGap * (maxRowsInAnyEra - 1)) / maxRowsInAnyEra))
    );

    const map = new Map<string, NodeLayoutRect>();
    for (const era of ERAS) {
      const colNodes = nodesByEra[era];
      const count = colNodes.length;
      const x = PAD_X + (era - 1) * COL_STEP;
      const totalCardsH = count * cardHeight;
      const leftover = Math.max(0, usableH - totalCardsH);
      const gap = count > 1 ? Math.min(18, leftover / (count - 1)) : 0;
      const blockH = totalCardsH + Math.max(0, count - 1) * gap;
      const startY = ERA_HEADER_H + Math.max(0, (usableH - blockH) / 2);

      colNodes.forEach((node, idx) => {
        map.set(node.id, {
          x,
          y: Math.round(startY + idx * (cardHeight + gap)),
          width: COL_W,
          height: cardHeight,
        });
      });
    }

    return { nodeLayoutMap: map, canvasHeight: h };
  }, [viewportHeight, maxRowsInAnyEra, nodesByEra]);

  // Focus active or first available tech whenever modal opens, and auto-scroll horizontally to it
  useEffect(() => {
    if (!open) return;
    let targetId = selectedTechId;
    if (playerState.activeTechId) {
      targetId = playerState.activeTechId;
      setSelectedTechId(targetId);
    } else {
      const firstAvail = resolvedNodes.find((n) => isTechAvailable(playerState, n.id));
      if (firstAvail) {
        targetId = firstAvail.id;
        setSelectedTechId(targetId);
      }
    }

    const el = scrollRef.current;
    const targetNode = resolvedNodes.find((n) => n.id === targetId);
    if (el && targetNode) {
      const targetX = PAD_X + (targetNode.era - 1) * COL_STEP;
      const desiredLeft = Math.max(0, targetX - Math.max(40, (el.clientWidth - COL_W) / 2));
      el.scrollTo({ left: desiredLeft, behavior: 'smooth' });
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

  // Global mousemove/mouseup handlers for smooth drag-to-pan across the canvas
  useEffect(() => {
    if (!open) return;
    const onMouseMove = (e: MouseEvent) => {
      const drag = dragStateRef.current;
      const el = scrollRef.current;
      if (!drag.active || !el) return;
      const dx = e.clientX - drag.startX;
      if (Math.abs(dx) > 4) {
        drag.didMove = true;
      }
      el.scrollLeft = drag.startScrollLeft - dx;
    };
    const onMouseUp = () => {
      if (dragStateRef.current.active) {
        dragStateRef.current.active = false;
        setIsDragging(false);
        // Reset didMove right after click event tick
        window.setTimeout(() => {
          dragStateRef.current.didMove = false;
        }, 0);
      }
    };
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
  }, [open]);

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

  const selectedWonder = selectedNode.effect.unlocksWonder
    ? WONDER_BY_ID[selectedNode.effect.unlocksWonder]
    : getWondersForTech(selectedNode.id)[0] ?? null;

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    const el = scrollRef.current;
    if (!el) return;
    const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
    if (delta !== 0) {
      el.scrollLeft += delta;
    }
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0 || !scrollRef.current) return;
    dragStateRef.current = {
      active: true,
      startX: e.clientX,
      startScrollLeft: scrollRef.current.scrollLeft,
      didMove: false,
    };
    setIsDragging(true);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/82 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-[95vw] max-w-[1460px] h-[88vh] iron-panel border-2 border-[#8c6b32] rounded-sm shadow-[0_24px_80px_rgba(0,0,0,0.9)] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Modal Header */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-5 border-b border-[#594726] bg-gradient-to-r from-[#12161e] via-[#171d27] to-[#12161e]">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-[#e2be73] shrink-0" />
              <h2 className="font-display text-sm sm:text-lg font-extrabold tracking-[0.12em] text-[#f4d791] uppercase truncate">
                {faction.name} · Tech Tree
              </h2>
            </div>
            <p className="text-[11px] sm:text-xs text-[#b0a48e] mt-0.5 truncate">
              Era {ERA_ROMAN[playerState.era]} ({ERA_NAMES[playerState.era]}) · Scroll wheel or drag horizontally to browse Eras I–V.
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
              className="min-w-[38px] min-h-[38px] inline-flex items-center justify-center rounded-xs border border-[#594726] bg-[#13171f] text-[#d6cbb3] hover:border-[#e2be73] hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Active Research Banner */}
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
            <div className="text-[#e2be73] font-medium truncate">
              No active research selected — click any glowing node below to begin accumulating Science.
              {playerState.science > 0 && (
                <span className="font-mono-num text-[#7dd3fc] ml-2">
                  ({playerState.science} banked Science ready)
                </span>
              )}
            </div>
          )}
        </div>

        {/* Civ V-style Horizontal-Only Tech Tree Canvas (Zero Vertical Scroll) */}
        <div
          ref={scrollRef}
          onWheel={handleWheel}
          onMouseDown={handleMouseDown}
          className={`flex-1 min-h-0 h-full overflow-y-hidden overflow-x-auto bg-[#0a0d12] tech-tree-scroll ${
            isDragging ? 'cursor-grabbing' : 'cursor-grab'
          }`}
        >
          <div
            className="relative h-full select-none"
            style={{ width: CANVAS_W, height: '100%' }}
          >
            {/* Full-Height Era Column Backgrounds & Headers */}
            {ERAS.map((era) => {
              const colX = PAD_X + (era - 1) * COL_STEP;
              const isCurrentEra = era === playerState.era;
              const isPastEra = era < playerState.era;
              return (
                <div
                  key={`era-col-${era}`}
                  className={`absolute top-1.5 bottom-1.5 rounded-xs border ${
                    isCurrentEra
                      ? 'bg-[#131924]/75 border-[#8c6b32]/70'
                      : isPastEra
                      ? 'bg-[#0e1218]/55 border-[#283140]/55'
                      : 'bg-[#0b0e14]/45 border-[#1f2633]/55'
                  }`}
                  style={{ left: colX - 10, width: COL_W + 20 }}
                >
                  <div className="px-2.5 py-1.5 border-b border-[#2a3242]/75 flex items-center justify-between gap-1.5">
                    <span
                      className={`font-display text-xs font-extrabold tracking-wider uppercase shrink-0 ${
                        isCurrentEra ? 'text-[#f4d791]' : 'text-[#b8a98a]'
                      }`}
                    >
                      Era {ERA_ROMAN[era]}
                    </span>
                    <span className="text-[10px] text-[#8b816f] truncate">
                      {getUnitProgressionTier(era).label}
                    </span>
                  </div>
                </div>
              );
            })}

            {/* Full-Height SVG Bezier Prerequisite Connectors */}
            <svg
              className="absolute inset-0 w-full h-full pointer-events-none"
              width={CANVAS_W}
              height={canvasHeight}
              viewBox={`0 0 ${CANVAS_W} ${canvasHeight}`}
              preserveAspectRatio="none"
            >
              {resolvedNodes.map((node) => {
                const targetRect = nodeLayoutMap.get(node.id);
                if (!targetRect) return null;
                const endX = targetRect.x;
                const endY = targetRect.y + targetRect.height / 2;
                const targetDone = playerState.researchedTechIds.includes(node.id);
                const targetActive = playerState.activeTechId === node.id;
                const targetAvail = isTechAvailable(playerState, node.id);

                return node.requires.map((reqId) => {
                  const srcRect = nodeLayoutMap.get(reqId);
                  if (!srcRect) return null;
                  const startX = srcRect.x + srcRect.width;
                  const startY = srcRect.y + srcRect.height / 2;
                  const midX = (startX + endX) / 2;
                  const reqDone = playerState.researchedTechIds.includes(reqId);

                  let stroke = '#2d3748';
                  let strokeWidth = 1.6;
                  let dash: string | undefined = '5 4';

                  if (reqDone && targetDone) {
                    stroke = '#e2be73';
                    strokeWidth = 2.4;
                    dash = undefined;
                  } else if (reqDone && targetActive) {
                    stroke = '#38bdf8';
                    strokeWidth = 2.6;
                    dash = undefined;
                  } else if (reqDone && targetAvail) {
                    stroke = '#c59b49';
                    strokeWidth = 2.1;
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

            {/* Dynamically Positioned Compact Horizontal Tech Cards */}
            {resolvedNodes.map((node) => {
              const rect = nodeLayoutMap.get(node.id);
              if (!rect) return null;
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
                  'border-[#c59b49] bg-gradient-to-r from-[#1e1b14] to-[#13120e] text-[#f3ecdd]';
              } else if (active) {
                cardClasses =
                  'border-[#38bdf8] bg-gradient-to-r from-[#122030] to-[#0d1520] text-[#f3ecdd] shadow-[0_0_16px_rgba(56,189,248,0.28)]';
              } else if (avail) {
                cardClasses =
                  'border-[#8c6b32] bg-[#151b26] text-[#f3ecdd] hover:border-[#e2be73] hover:bg-[#1b2331]';
              }

              const nodeWonder = node.effect.unlocksWonder
                ? WONDER_BY_ID[node.effect.unlocksWonder]
                : getWondersForTech(node.id)[0] ?? null;
              const tooltipText = nodeWonder
                ? `${node.name} — Unlocks World Wonder: ${nodeWonder.name} (${nodeWonder.effectsSummary.join(' · ')})`
                : `${node.name} — ${node.effectSummary.join(' · ')}`;

              return (
                <button
                  key={node.id}
                  type="button"
                  onClick={() => {
                    if (dragStateRef.current.didMove) return;
                    setSelectedTechId(node.id);
                  }}
                  title={tooltipText}
                  style={{
                    left: rect.x,
                    top: rect.y,
                    width: rect.width,
                    height: rect.height,
                  }}
                  className={`group absolute rounded-xs border px-2 py-1 text-left flex items-center gap-2 transition-colors cursor-pointer ${cardClasses} ${
                    isSelected ? 'ring-2 ring-[#f5d78e] ring-offset-1 ring-offset-[#0a0d12]' : ''
                  }`}
                >
                  {/* Left Icon / Unique Portrait */}
                  {node.effect.unlocksUniqueUnit ? (
                    <div className="shrink-0 rounded-xs border border-[#594726] bg-[#090c11] overflow-hidden">
                      <UnitPortraitCanvas
                        factionId={playerState.id}
                        era={node.era}
                        slot="unique"
                        size={32}
                      />
                    </div>
                  ) : (
                    <div
                      className={`w-8 h-8 rounded-xs border flex items-center justify-center shrink-0 ${
                        done
                          ? 'border-[#c59b49]/60 bg-[#231d11]'
                          : active
                          ? 'border-[#38bdf8]/60 bg-[#102235]'
                          : avail
                          ? 'border-[#6b532b]/70 bg-[#1a202c]'
                          : 'border-[#252c38] bg-[#0a0d13]'
                      }`}
                    >
                      <TechRowIcon
                        iconKey={node.iconKey}
                        className={`w-4 h-4 ${
                          done
                            ? 'text-[#e2be73]'
                            : active
                            ? 'text-[#38bdf8]'
                            : avail
                            ? 'text-[#d6cbb3]'
                            : 'text-[#64748b]'
                        }`}
                      />
                    </div>
                  )}

                  {/* Right Content: Title + Badges + Cost + Compact Effect */}
                  <div className="flex-1 min-w-0 flex flex-col justify-center gap-0.5">
                    <div className="flex items-center justify-between gap-1 min-w-0">
                      <div className="flex items-center gap-1 min-w-0">
                        <span className="font-display text-[11px] font-bold leading-tight truncate">
                          {node.name}
                        </span>
                        {nodeWonder && (
                          <span
                            className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded-xs text-[8px] font-display font-bold uppercase bg-[#2a1f0b] text-[#fbbf24] border border-[#f59e0b]/60 shrink-0"
                            title={`Unlocks World Wonder: ${nodeWonder.name}`}
                          >
                            <Landmark className="w-2.5 h-2.5 shrink-0" />
                          </span>
                        )}
                        {node.effect.unlocksAscensionProject && (
                          <span className="px-1 py-0.5 rounded-xs text-[8px] font-display font-bold uppercase bg-[#1b2f45] text-[#7dd3fc] border border-[#38bdf8]/60 shrink-0">
                            Vic
                          </span>
                        )}
                      </div>

                      <div className="shrink-0 pl-0.5">
                        {done ? (
                          <Check className="w-3.5 h-3.5 text-[#34d399]" />
                        ) : active ? (
                          <span className="font-mono-num text-[10px] font-bold text-[#38bdf8]">
                            {pct}%
                          </span>
                        ) : avail ? (
                          <span className="font-mono-num text-[10px] font-semibold text-[#7dd3fc]">
                            {node.scienceCost}S
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-0.5 font-mono-num text-[9px] text-[#64748b]">
                            <Lock className="w-2.5 h-2.5" />
                            <span>{node.scienceCost}S</span>
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="text-[10px] text-[#b0a48e] leading-tight truncate">
                      {nodeWonder ? `Wonder: ${nodeWonder.name}` : node.effectSummary[0]}
                    </div>

                    {active && (
                      <div className="w-full h-1 mt-0.5 bg-[#080b10] rounded-xs overflow-hidden">
                        <div className="h-full bg-[#38bdf8]" style={{ width: `${pct}%` }} />
                      </div>
                    )}
                  </div>

                  {/* Wonder Rich Hover Tooltip */}
                  {nodeWonder && (
                    <div
                      className={`pointer-events-none hidden group-hover:block absolute ${
                        node.era >= 5 ? 'right-0' : 'left-0'
                      } ${
                        node.row <= 2 ? 'top-full mt-1.5' : 'bottom-full mb-1.5'
                      } z-30 w-60 rounded-xs border border-[#c59b49] bg-[#0d1118]/98 px-2.5 py-2 shadow-[0_12px_28px_rgba(0,0,0,0.92)] text-left`}
                    >
                      <div className="flex items-center gap-1.5 text-[11px] font-display font-bold text-[#fbbf24]">
                        <Landmark className="w-3.5 h-3.5 shrink-0" />
                        <span>Unlocks {nodeWonder.name}</span>
                      </div>
                      <div className="text-[10px] text-[#9ca3af] mt-0.5">
                        {nodeWonder.goldCost}G · {nodeWonder.buildTurns} turns
                      </div>
                      <div className="mt-1 space-y-0.5 text-[10px] text-[#f3ecdd]">
                        {nodeWonder.effectsSummary.map((eff) => (
                          <div key={eff}>• {eff}</div>
                        ))}
                      </div>
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Bottom Sticky Detail & Action Drawer */}
        <div className="shrink-0 border-t-2 border-[#785e30] bg-[#10141c] px-4 py-2.5 sm:px-5 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0 flex-1">
            {uniqueBlueprint && (
              <div className="p-0.5 rounded-xs border border-[#c59b49] bg-[#0b0e14] shrink-0">
                <UnitPortraitCanvas
                  factionId={playerState.id}
                  era={selectedNode.era}
                  slot="unique"
                  size={56}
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

              <p className="text-xs text-[#c5bca8] mt-0.5 line-clamp-2">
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

              {selectedWonder && (
                <div className="mt-1 px-2.5 py-1 rounded-xs border border-[#c59b49]/60 bg-[#1a150b] flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px]">
                  <span className="inline-flex items-center gap-1 font-display font-bold text-[#fbbf24]">
                    <Landmark className="w-3.5 h-3.5 shrink-0" />
                    <span>World Wonder: {selectedWonder.name}</span>
                  </span>
                  <span className="font-mono-num text-[#e2be73]">
                    {selectedWonder.goldCost}G · {selectedWonder.buildTurns}t
                  </span>
                  <span className="text-[#f3ecdd]">
                    {selectedWonder.effectsSummary.join(' · ')}
                  </span>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 mt-1 text-[11px] text-[#e2be73]">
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
              <div className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 rounded-xs border border-[#34d399]/50 bg-[#0f241c] text-xs font-display font-bold text-[#34d399] uppercase tracking-wider">
                <Check className="w-4 h-4" />
                <span>Researched</span>
              </div>
            ) : isSelectedAvailable ? (
              <>
                <button
                  type="button"
                  disabled={!canStartResearch}
                  onClick={() => onSelectTech(selectedNode.id)}
                  className={`min-h-[42px] px-4 py-2 rounded-xs font-display text-xs font-bold uppercase tracking-wider transition-all whitespace-nowrap ${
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
                  className={`min-h-[42px] px-4 py-2 rounded-xs font-display text-xs font-bold uppercase tracking-wider transition-all whitespace-nowrap inline-flex items-center gap-1.5 ${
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
              <div className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 rounded-xs border border-[#323a48] bg-[#11151d] text-xs font-display font-bold text-[#7c8596] uppercase tracking-wider">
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
