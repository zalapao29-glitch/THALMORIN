import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { BottomPanel } from './components/BottomPanel';
import { FactionSelect } from './components/FactionSelect';
import { TopHud } from './components/TopHud';
import { VictoryModal } from './components/VictoryModal';
import { AiEvent, executeAiFactionTurn } from './game/ai';
import { soundEngine } from './game/audio';
import { CameraState, renderGameCanvas } from './game/canvasRenderer';
import {
  advanceFactionEra,
  createInitialWorld,
  createUnitFromBlueprint,
  getCityGoldUpgradeCost,
  getCityScienceUpgradeCost,
  getFactionIncome,
  getUnitBlueprintForUnit,
  nextId,
  pruneDeadAndCheckVictory,
  resolveUnitAttack,
  startFactionTurn,
  WorldState,
} from './game/engine';
import { ERA_ROMAN, FACTIONS, getEffectiveBlueprint } from './game/factions';
import {
  getAttackableTargets,
  getReachableHexes,
  GRID_COLS,
  GRID_ROWS,
  hexKey,
  hexToPixel,
  pixelToHex,
} from './game/hexMath';
import { generateRandomSeedCode } from './game/mapGen';
import {
  AttackVisualType,
  CityData,
  FactionId,
  FloatingText,
  GamePhase,
  HexCoord,
  ImpactFlash,
  MoveAnim,
  ProjectileAnim,
  UnitInstance,
} from './game/types';

export default function App() {
  const [phase, setPhase] = useState<GamePhase>('FACTION_SELECT');
  const [chosenFaction, setChosenFaction] = useState<FactionId>('terran');
  const [mapSeed, setMapSeed] = useState<string>(() => generateRandomSeedCode());
  const [muted, setMuted] = useState<boolean>(false);

  const [selectedHex, setSelectedHex] = useState<HexCoord | null>(null);
  const [isAiTurn, setIsAiTurn] = useState<boolean>(false);
  const [activeAiName, setActiveAiName] = useState<string | null>(null);
  const [mobileLegendOpen, setMobileLegendOpen] = useState<boolean>(false);
  const [, setUiTick] = useState<number>(0);
  const bumpUi = useCallback(() => setUiTick((t) => t + 1), []);

  const worldRef = useRef<WorldState | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const hoveredHexRef = useRef<HexCoord | null>(null);
  const selectedHexRef = useRef<HexCoord | null>(null);

  const moveAnimsRef = useRef<Map<string, MoveAnim>>(new Map());
  const aiDisplayPosRef = useRef<Map<string, HexCoord>>(new Map());
  const aiHiddenUnitIdsRef = useRef<Set<string>>(new Set());
  const projectilesRef = useRef<ProjectileAnim[]>([]);
  const flashesRef = useRef<ImpactFlash[]>([]);
  const floatingTextsRef = useRef<FloatingText[]>([]);
  const shakeRef = useRef<number>(0);

  const cameraRef = useRef<CameraState>({
    panX: 0,
    panY: 0,
    zoom: 1,
    shakeX: 0,
    shakeY: 0,
  });

  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const gestureRef = useRef<{
    mode: 'none' | 'pan' | 'pinch';
    startX: number;
    startY: number;
    origPanX: number;
    origPanY: number;
    maxMoveDist: number;
    didPinch: boolean;
    pinchStartDist: number;
    pinchStartZoom: number;
    pinchStartMidX: number;
    pinchStartMidY: number;
    pinchOrigPanX: number;
    pinchOrigPanY: number;
  }>({
    mode: 'none',
    startX: 0,
    startY: 0,
    origPanX: 0,
    origPanY: 0,
    maxMoveDist: 0,
    didPinch: false,
    pinchStartDist: 1,
    pinchStartZoom: 1,
    pinchStartMidX: 0,
    pinchStartMidY: 0,
    pinchOrigPanX: 0,
    pinchOrigPanY: 0,
  });
  const lastCanvasSizeRef = useRef<{ width: number; height: number }>({ width: 0, height: 0 });

  const aiTimersRef = useRef<number[]>([]);

  const clearAiTimers = useCallback(() => {
    for (const id of aiTimersRef.current) {
      window.clearTimeout(id);
    }
    aiTimersRef.current = [];
  }, []);

  useEffect(() => {
    selectedHexRef.current = selectedHex;
  }, [selectedHex]);

  useEffect(() => {
    return () => clearAiTimers();
  }, [clearAiTimers]);

  const clampCamera = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const last = hexToPixel(GRID_COLS - 1, GRID_ROWS - 1);
    const cam = cameraRef.current;
    const centerWorldX = last.x / 2;
    const centerWorldY = last.y / 2;
    const maxPanOffsetX = Math.max(rect.width * 0.38, centerWorldX * cam.zoom + 120);
    const maxPanOffsetY = Math.max(rect.height * 0.38, centerWorldY * cam.zoom + 120);
    const basePanX = -centerWorldX * cam.zoom;
    const basePanY = -centerWorldY * cam.zoom;
    cam.panX = Math.max(basePanX - maxPanOffsetX, Math.min(basePanX + maxPanOffsetX, cam.panX));
    cam.panY = Math.max(basePanY - maxPanOffsetY, Math.min(basePanY + maxPanOffsetY, cam.panY));
  }, []);

  const centerCameraToMap = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    lastCanvasSizeRef.current = { width: rect.width, height: rect.height };
    const last = hexToPixel(GRID_COLS - 1, GRID_ROWS - 1);
    const mapW = last.x + 130;
    const mapH = last.y + 150;

    const fitZoom = Math.min(
      1.18,
      Math.max(0.34, Math.min(rect.width / mapW, rect.height / mapH) * 0.94)
    );

    cameraRef.current.zoom = fitZoom;
    cameraRef.current.panX = -(last.x / 2) * fitZoom;
    cameraRef.current.panY = -(last.y / 2) * fitZoom;
  }, []);

  const spawnFloatingText = useCallback((col: number, row: number, text: string, color: string) => {
    const { x, y } = hexToPixel(col, row);
    floatingTextsRef.current.push({
      id: nextId('ft'),
      x,
      y: y - 16,
      text,
      color,
      elapsed: 0,
      duration: 1150,
    });
  }, []);

  const spawnCombatFx = useCallback(
    (
      fromCol: number,
      fromRow: number,
      toCol: number,
      toRow: number,
      color: string,
      visual: AttackVisualType,
      heavyHit: boolean
    ) => {
      const from = hexToPixel(fromCol, fromRow);
      const to = hexToPixel(toCol, toRow);

      projectilesRef.current.push({
        id: nextId('proj'),
        fromX: from.x,
        fromY: from.y - 6,
        toX: to.x,
        toY: to.y - 6,
        progress: 0,
        duration: visual === 'laser' ? 180 : 230,
        color,
        visual,
      });

      flashesRef.current.push({
        id: nextId('flash'),
        x: to.x,
        y: to.y - 4,
        color,
        visual,
        elapsed: 0,
        duration: 320,
      });

      if (heavyHit) {
        shakeRef.current = Math.max(shakeRef.current, 6);
      }
      soundEngine.playAttack(visual);
    },
    []
  );

  const startMoveAnim = useCallback(
    (unitId: string, fromCol: number, fromRow: number, toCol: number, toRow: number) => {
      if (fromCol === toCol && fromRow === toRow) return;
      const from = hexToPixel(fromCol, fromRow);
      const to = hexToPixel(toCol, toRow);
      moveAnimsRef.current.set(unitId, {
        unitId,
        fromX: from.x,
        fromY: from.y,
        toX: to.x,
        toY: to.y,
        elapsed: 0,
        duration: 190,
      });
    },
    []
  );

  const launchWorldWithSeed = useCallback(
    (seed: string) => {
      clearAiTimers();
      const world = createInitialWorld(chosenFaction, seed);
      worldRef.current = world;
      moveAnimsRef.current.clear();
      aiDisplayPosRef.current.clear();
      aiHiddenUnitIdsRef.current.clear();
      projectilesRef.current = [];
      flashesRef.current = [];
      floatingTextsRef.current = [];
      shakeRef.current = 0;
      setIsAiTurn(false);
      setActiveAiName(null);
      setPhase('PLAYING');

      // Select player's capital initially
      const cap = world.cities.find((c) => c.owner === chosenFaction && c.isCapital);
      setSelectedHex(cap ? { col: cap.col, row: cap.row } : null);
      bumpUi();

      requestAnimationFrame(() => {
        centerCameraToMap();
      });
    },
    [chosenFaction, clearAiTimers, bumpUi, centerCameraToMap]
  );

  const startCampaign = useCallback(() => {
    launchWorldWithSeed(mapSeed);
  }, [launchWorldWithSeed, mapSeed]);

  const handleRegenerateMap = useCallback(() => {
    if (isAiTurn) return;
    soundEngine.playUiClick();
    const freshSeed = generateRandomSeedCode();
    setMapSeed(freshSeed);
    launchWorldWithSeed(freshSeed);
  }, [isAiTurn, launchWorldWithSeed]);

  // Derived selection state
  const world = worldRef.current;

  const selectedUnit = useMemo(() => {
    if (!world || !selectedHex) return null;
    return (
      world.units.find(
        (u) => u.hp > 0 && u.col === selectedHex.col && u.row === selectedHex.row
      ) ?? null
    );
  }, [world, selectedHex, phase, isAiTurn, /* eslint-disable-line */ world?.units.length]);

  const selectedCity = useMemo(() => {
    if (!world || !selectedHex) return null;
    return (
      world.cities.find(
        (c) => c.col === selectedHex.col && c.row === selectedHex.row
      ) ?? null
    );
  }, [world, selectedHex]);

  const selectedTile = useMemo(() => {
    if (!world || !selectedHex) return null;
    return world.grid[selectedHex.row]?.[selectedHex.col] ?? null;
  }, [world, selectedHex]);

  const reachableHexes = useMemo(() => {
    if (!world || !selectedUnit || selectedUnit.factionId !== world.playerFaction || isAiTurn) {
      return new Map<string, number>();
    }
    const era = world.factions[world.playerFaction].era;
    return getReachableHexes(selectedUnit, era, world.grid, world.units, world.cities);
  }, [world, selectedUnit, isAiTurn]);

  const attackTargets = useMemo(() => {
    if (!world || !selectedUnit || selectedUnit.factionId !== world.playerFaction || isAiTurn) {
      return { enemyUnitKeys: new Set<string>(), enemyCityKeys: new Set<string>() };
    }
    return getAttackableTargets(selectedUnit, world.units, world.cities);
  }, [world, selectedUnit, isAiTurn]);

  // Keep refs of reachable & attackable hexes for fast canvas render loop
  const overlayRef = useRef({
    reachableHexes,
    attackableUnitKeys: attackTargets.enemyUnitKeys,
    attackableCityKeys: attackTargets.enemyCityKeys,
  });

  useEffect(() => {
    overlayRef.current = {
      reachableHexes,
      attackableUnitKeys: attackTargets.enemyUnitKeys,
      attackableCityKeys: attackTargets.enemyCityKeys,
    };
  }, [reachableHexes, attackTargets]);

  // Main High-DPI Canvas Animation Loop
  useEffect(() => {
    if (phase === 'FACTION_SELECT') return;
    let rafId = 0;
    let lastTime = performance.now();

    const frame = (now: number) => {
      const dt = Math.min(50, now - lastTime);
      lastTime = now;

      const canvas = canvasRef.current;
      const w = worldRef.current;
      if (canvas && w) {
        const rect = canvas.getBoundingClientRect();
        const dpr = window.devicePixelRatio || 1;
        const targetW = Math.max(1, Math.round(rect.width * dpr));
        const targetH = Math.max(1, Math.round(rect.height * dpr));
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }

        const ctx = canvas.getContext('2d');
        if (ctx) {
          // Advance timed move animations and snap strictly upon completion
          moveAnimsRef.current.forEach((anim, id) => {
            anim.elapsed += dt;
            if (anim.elapsed >= anim.duration) {
              moveAnimsRef.current.delete(id);
            }
          });

          // Update screen shake
          if (shakeRef.current > 0.1) {
            cameraRef.current.shakeX = (Math.random() - 0.5) * shakeRef.current * 2;
            cameraRef.current.shakeY = (Math.random() - 0.5) * shakeRef.current * 2;
            shakeRef.current *= Math.pow(0.85, dt / 16);
          } else {
            shakeRef.current = 0;
            cameraRef.current.shakeX = 0;
            cameraRef.current.shakeY = 0;
          }

          // Update projectiles
          projectilesRef.current = projectilesRef.current.filter((p) => {
            p.progress += dt / p.duration;
            return p.progress < 1;
          });

          // Update impact flashes
          flashesRef.current = flashesRef.current.filter((f) => {
            f.elapsed += dt;
            return f.elapsed < f.duration;
          });

          // Update floating texts
          floatingTextsRef.current = floatingTextsRef.current.filter((ft) => {
            ft.elapsed += dt;
            return ft.elapsed < ft.duration;
          });

          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          renderGameCanvas(ctx, rect.width, rect.height, {
            grid: w.grid,
            cities: w.cities,
            units: w.units,
            factions: w.factions,
            selectedHex: selectedHexRef.current,
            hoveredHex: hoveredHexRef.current,
            reachableHexes: overlayRef.current.reachableHexes,
            attackableUnitKeys: overlayRef.current.attackableUnitKeys,
            attackableCityKeys: overlayRef.current.attackableCityKeys,
            moveAnims: moveAnimsRef.current,
            aiHiddenUnitIds: aiHiddenUnitIdsRef.current,
            aiDisplayPos: aiDisplayPosRef.current,
            projectiles: projectilesRef.current,
            impactFlashes: flashesRef.current,
            floatingTexts: floatingTextsRef.current,
            camera: cameraRef.current,
            timeMs: now,
          });
        }
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);

    const handleResize = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const prev = lastCanvasSizeRef.current;
      if (Math.abs(rect.width - prev.width) > 30 || Math.abs(rect.height - prev.height) > 100) {
        centerCameraToMap();
      } else {
        clampCamera();
      }
    };
    window.addEventListener('resize', handleResize);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
    };
  }, [phase, centerCameraToMap, clampCamera]);

  // Convert client screen coordinates to world hex coordinate
  const screenToHex = useCallback((clientX: number, clientY: number): HexCoord | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    const cam = cameraRef.current;
    const wx = (sx - rect.width / 2 - cam.panX) / cam.zoom;
    const wy = (sy - rect.height / 2 - cam.panY) / cam.zoom;
    return pixelToHex(wx, wy);
  }, []);

  const handleHexClick = useCallback(
    (coord: HexCoord | null) => {
      const w = worldRef.current;
      if (!w || isAiTurn || phase !== 'PLAYING') return;
      if (!coord) {
        setSelectedHex(null);
        return;
      }

      const clickedKey = hexKey(coord.col, coord.row);
      const curSelected = selectedHexRef.current;
      const activeUnit = curSelected
        ? w.units.find(
            (u) =>
              u.hp > 0 &&
              u.col === curSelected.col &&
              u.row === curSelected.row &&
              u.factionId === w.playerFaction
          )
        : null;

      // 1. If we have a friendly unit selected and clicked an attack target -> Attack!
      if (activeUnit && !activeUnit.hasAttacked) {
        const targets = getAttackableTargets(activeUnit, w.units, w.cities);
        if (targets.enemyUnitKeys.has(clickedKey) || targets.enemyCityKeys.has(clickedKey)) {
          const fEra = w.factions[activeUnit.factionId].era;
          const bp = getUnitBlueprintForUnit(activeUnit, fEra);
          const factionColor = FACTIONS[activeUnit.factionId].colorGlow;
          const preCol = activeUnit.col;
          const preRow = activeUnit.row;

          const outcome = resolveUnitAttack(w, activeUnit, coord.col, coord.row);
          if (activeUnit.col !== preCol || activeUnit.row !== preRow) {
            startMoveAnim(activeUnit.id, preCol, preRow, activeUnit.col, activeUnit.row);
          }
          spawnCombatFx(
            preCol,
            preRow,
            coord.col,
            coord.row,
            factionColor,
            bp.attackVisual,
            outcome.damageToTarget >= 30 || outcome.targetKilled || outcome.cityCaptured
          );

          spawnFloatingText(coord.col, coord.row, `-${outcome.damageToTarget}`, '#f87171');
          if (outcome.counterDamage > 0) {
            spawnFloatingText(preCol, preRow, `-${outcome.counterDamage}`, '#fb923c');
          }
          if (outcome.cityCaptured) {
            soundEngine.playCityCapture();
            spawnFloatingText(coord.col, coord.row, 'CAPTURED!', '#f2d28a');
          }
          if (outcome.raisedMinion) {
            spawnFloatingText(coord.col, coord.row, 'RAISED!', '#2dd4bf');
          }

          const result = pruneDeadAndCheckVictory(w);
          if (result !== 'PLAYING') {
            setPhase(result);
          }

          // Keep selection on attacker if alive, else clear
          if (activeUnit.hp > 0) {
            setSelectedHex({ col: activeUnit.col, row: activeUnit.row });
          } else {
            setSelectedHex(null);
          }
          bumpUi();
          return;
        }

        // 2. If we clicked a reachable movement hex -> Move!
        const reach = getReachableHexes(
          activeUnit,
          w.factions[w.playerFaction].era,
          w.grid,
          w.units,
          w.cities
        );
        if (reach.has(clickedKey)) {
          const cost = reach.get(clickedKey) ?? 1;
          const oldCol = activeUnit.col;
          const oldRow = activeUnit.row;
          activeUnit.col = coord.col;
          activeUnit.row = coord.row;
          activeUnit.movesLeft = Math.max(0, activeUnit.movesLeft - cost);
          startMoveAnim(activeUnit.id, oldCol, oldRow, coord.col, coord.row);
          soundEngine.playMarch();

          // Check neutral city capture on march-in
          const landedNeutral = w.cities.find(
            (c) => c.owner === null && c.col === coord.col && c.row === coord.row
          );
          if (landedNeutral) {
            landedNeutral.owner = w.playerFaction;
            w.factions[w.playerFaction].citiesCaptured += 1;
            activeUnit.movesLeft = 0;
            soundEngine.playCityCapture();
            spawnFloatingText(coord.col, coord.row, 'CAPTURED!', '#f2d28a');
          }

          setSelectedHex({ col: coord.col, row: coord.row });
          bumpUi();
          return;
        }
      }

      // 3. Otherwise select the clicked hex (unit or city or terrain)
      soundEngine.playUiClick();
      setSelectedHex(coord);
      bumpUi();
    },
    [isAiTurn, phase, startMoveAnim, spawnCombatFx, spawnFloatingText, bumpUi]
  );

  // Multi-touch Pointer & Wheel Handlers
  const beginPinchFromActivePointers = (canvas: HTMLCanvasElement) => {
    const pointers = Array.from(activePointersRef.current.values());
    if (pointers.length < 2) return;
    const [p1, p2] = pointers;
    const rect = canvas.getBoundingClientRect();
    const g = gestureRef.current;
    g.mode = 'pinch';
    g.didPinch = true;
    hoveredHexRef.current = null;
    g.pinchStartDist = Math.max(10, Math.hypot(p2.x - p1.x, p2.y - p1.y));
    g.pinchStartZoom = cameraRef.current.zoom;
    g.pinchStartMidX = (p1.x + p2.x) / 2 - (rect.left + rect.width / 2);
    g.pinchStartMidY = (p1.y + p2.y) / 2 - (rect.top + rect.height / 2);
    g.pinchOrigPanX = cameraRef.current.panX;
    g.pinchOrigPanY = cameraRef.current.panY;
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore capture errors on synthetic pointers
    }

    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointersRef.current.size === 1) {
      gestureRef.current = {
        ...gestureRef.current,
        mode: 'pan',
        startX: e.clientX,
        startY: e.clientY,
        origPanX: cameraRef.current.panX,
        origPanY: cameraRef.current.panY,
        maxMoveDist: 0,
        didPinch: false,
      };
    } else if (activePointersRef.current.size >= 2) {
      beginPinchFromActivePointers(e.currentTarget);
    }
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activePointersRef.current.has(e.pointerId)) {
      activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    const g = gestureRef.current;
    if (activePointersRef.current.size >= 2 && g.mode === 'pinch') {
      const pointers = Array.from(activePointersRef.current.values());
      const [p1, p2] = pointers;
      const rect = e.currentTarget.getBoundingClientRect();
      const currDist = Math.max(10, Math.hypot(p2.x - p1.x, p2.y - p1.y));
      const currMidX = (p1.x + p2.x) / 2 - (rect.left + rect.width / 2);
      const currMidY = (p1.y + p2.y) / 2 - (rect.top + rect.height / 2);

      const newZoom = Math.min(2.4, Math.max(0.3, g.pinchStartZoom * (currDist / g.pinchStartDist)));
      const worldMidX = (g.pinchStartMidX - g.pinchOrigPanX) / g.pinchStartZoom;
      const worldMidY = (g.pinchStartMidY - g.pinchOrigPanY) / g.pinchStartZoom;

      cameraRef.current.panX = currMidX - worldMidX * newZoom;
      cameraRef.current.panY = currMidY - worldMidY * newZoom;
      cameraRef.current.zoom = newZoom;
      clampCamera();
      return;
    }

    if (activePointersRef.current.size === 1 && g.mode === 'pan') {
      const dx = e.clientX - g.startX;
      const dy = e.clientY - g.startY;
      const dist = Math.hypot(dx, dy);
      g.maxMoveDist = Math.max(g.maxMoveDist, dist);
      if (g.maxMoveDist >= 6) {
        cameraRef.current.panX = g.origPanX + dx;
        cameraRef.current.panY = g.origPanY + dy;
        clampCamera();
      }
    }

    if (e.pointerType === 'mouse' && g.mode !== 'pinch') {
      hoveredHexRef.current = screenToHex(e.clientX, e.clientY);
    }
  };

  const finishPointer = (e: React.PointerEvent<HTMLCanvasElement>, allowTap: boolean) => {
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore release errors
    }

    activePointersRef.current.delete(e.pointerId);
    const g = gestureRef.current;

    if (activePointersRef.current.size === 0) {
      if (allowTap && g.mode === 'pan' && !g.didPinch && g.maxMoveDist < 10) {
        const hex = screenToHex(e.clientX, e.clientY);
        handleHexClick(hex);
      }
      g.mode = 'none';
      g.maxMoveDist = 0;
      g.didPinch = false;
    } else if (activePointersRef.current.size === 1) {
      const remaining = activePointersRef.current.values().next().value;
      if (remaining) {
        g.mode = 'pan';
        g.startX = remaining.x;
        g.startY = remaining.y;
        g.origPanX = cameraRef.current.panX;
        g.origPanY = cameraRef.current.panY;
        g.maxMoveDist = 10;
      }
    } else if (activePointersRef.current.size >= 2) {
      beginPinchFromActivePointers(e.currentTarget);
    }
  };

  const onPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    finishPointer(e, true);
  };

  const onPointerCancel = (e: React.PointerEvent<HTMLCanvasElement>) => {
    finishPointer(e, false);
  };

  const onWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left - rect.width / 2;
    const sy = e.clientY - rect.top - rect.height / 2;

    const cam = cameraRef.current;
    const oldZoom = cam.zoom;
    const factor = e.deltaY < 0 ? 1.1 : 0.91;
    const newZoom = Math.min(2.4, Math.max(0.3, oldZoom * factor));

    cam.panX = sx - ((sx - cam.panX) * newZoom) / oldZoom;
    cam.panY = sy - ((sy - cam.panY) * newZoom) / oldZoom;
    cam.zoom = newZoom;
    clampCamera();
  };

  // Player Actions
  const handleAdvanceEra = () => {
    const w = worldRef.current;
    if (!w || isAiTurn) return;
    if (advanceFactionEra(w, w.playerFaction)) {
      soundEngine.playEraHorn();
      const newEra = w.factions[w.playerFaction].era;
      const cap = w.cities.find((c) => c.owner === w.playerFaction);
      if (cap) {
        spawnFloatingText(cap.col, cap.row, `ERA ${ERA_ROMAN[newEra]}!`, '#f2d28a');
      }
      shakeRef.current = 4;
      bumpUi();
    }
  };

  const handleRecruitUnit = (city: CityData, slotIndex: 0 | 1) => {
    const w = worldRef.current;
    if (!w || isAiTurn || city.owner !== w.playerFaction) return;
    const occupied = w.units.some((u) => u.hp > 0 && u.col === city.col && u.row === city.row);
    if (occupied) return;

    const fState = w.factions[w.playerFaction];
    const bp = getEffectiveBlueprint(w.playerFaction, fState.era, slotIndex);
    if (fState.gold < bp.cost) return;

    fState.gold -= bp.cost;
    const unit = createUnitFromBlueprint(
      w.playerFaction,
      slotIndex === 0 ? 'primary' : 'secondary',
      city.col,
      city.row,
      fState.era
    );
    w.units.push(unit);
    soundEngine.playUiClick();
    spawnFloatingText(city.col, city.row, bp.name, FACTIONS[w.playerFaction].colorGlow);
    setSelectedHex({ col: city.col, row: city.row });
    bumpUi();
  };

  const handleUpgradeCity = (city: CityData, type: 'gold' | 'science') => {
    const w = worldRef.current;
    if (!w || isAiTurn || city.owner !== w.playerFaction) return;
    const fState = w.factions[w.playerFaction];
    const cost = type === 'gold' ? getCityGoldUpgradeCost(city) : getCityScienceUpgradeCost(city);
    if (fState.gold < cost) return;

    fState.gold -= cost;
    if (type === 'gold') {
      city.goldLevel += 1;
      spawnFloatingText(city.col, city.row, '+12 GOLD/T', '#e2be73');
    } else {
      city.scienceLevel += 1;
      spawnFloatingText(city.col, city.row, '+7 SCI/T', '#60a5fa');
    }
    soundEngine.playUiClick();
    bumpUi();
  };

  const handleFortifyUnit = (unit: UnitInstance) => {
    const w = worldRef.current;
    if (!w || isAiTurn || unit.factionId !== w.playerFaction) return;
    unit.movesLeft = 0;
    unit.hasAttacked = true;
    const before = unit.hp;
    unit.hp = Math.min(unit.maxHp, unit.hp + 15);
    const healed = unit.hp - before;
    soundEngine.playUiClick();
    spawnFloatingText(unit.col, unit.row, healed > 0 ? `+${healed} HP` : 'FORTIFIED', '#34d399');
    bumpUi();
  };

  const handleCycleReadyUnit = () => {
    const w = worldRef.current;
    if (!w) return;
    const ready = w.units.filter(
      (u) =>
        u.factionId === w.playerFaction &&
        u.hp > 0 &&
        (u.movesLeft > 0 || !u.hasAttacked)
    );
    if (ready.length === 0) return;

    const curIdx = selectedUnit ? ready.findIndex((u) => u.id === selectedUnit.id) : -1;
    const next = ready[(curIdx + 1) % ready.length];
    soundEngine.playUiClick();
    setSelectedHex({ col: next.col, row: next.row });
    bumpUi();
  };

  // End Turn & Sequential AI Playback
  const handleEndTurn = () => {
    const w = worldRef.current;
    if (!w || isAiTurn || phase !== 'PLAYING') return;

    soundEngine.playEndTurn();
    setIsAiTurn(true);
    setSelectedHex(null);

    // Snapshot pre-AI unit positions so units don't teleport before their event animates
    aiDisplayPosRef.current.clear();
    aiHiddenUnitIdsRef.current.clear();
    for (const u of w.units) {
      if (u.hp > 0) {
        aiDisplayPosRef.current.set(u.id, { col: u.col, row: u.row });
      }
    }

    // Pre-compute AI events for each non-eliminated AI faction
    const aiQueue: { aiId: FactionId; events: AiEvent[] }[] = [];
    for (const aiId of w.aiFactions) {
      if (!w.factions[aiId].isEliminated) {
        const evs = executeAiFactionTurn(w, aiId);
        for (const ev of evs) {
          if (ev.type === 'recruit' && ev.unit) {
            aiHiddenUnitIdsRef.current.add(ev.unit.id);
          }
          if (ev.type === 'attack' && ev.outcome?.raisedMinion) {
            aiHiddenUnitIdsRef.current.add(ev.outcome.raisedMinion.id);
          }
        }
        aiQueue.push({ aiId, events: evs });
      }
    }

    let delay = 200;
    for (const entry of aiQueue) {
      const fName = FACTIONS[entry.aiId].name;
      const startTid = window.setTimeout(() => {
        setActiveAiName(fName);
      }, delay);
      aiTimersRef.current.push(startTid);

      for (const ev of entry.events) {
        const tid = window.setTimeout(() => {
          const fColor = FACTIONS[ev.factionId].colorGlow;
          if (ev.type === 'era') {
            soundEngine.playEraHorn();
            spawnFloatingText(ev.toCol, ev.toRow, `ERA ${ERA_ROMAN[w.factions[ev.factionId].era]}`, fColor);
          } else if (ev.type === 'recruit' && ev.unit) {
            aiHiddenUnitIdsRef.current.delete(ev.unit.id);
            aiDisplayPosRef.current.set(ev.unit.id, { col: ev.toCol, row: ev.toRow });
            spawnFloatingText(ev.toCol, ev.toRow, 'RECRUITED', fColor);
          } else if (ev.type === 'move' && ev.unit && ev.fromCol !== undefined && ev.fromRow !== undefined) {
            aiDisplayPosRef.current.set(ev.unit.id, { col: ev.toCol, row: ev.toRow });
            startMoveAnim(ev.unit.id, ev.fromCol, ev.fromRow, ev.toCol, ev.toRow);
            soundEngine.playMarch();
          } else if (ev.type === 'capture') {
            soundEngine.playCityCapture();
            spawnFloatingText(ev.toCol, ev.toRow, 'CAPTURED!', fColor);
          } else if (ev.type === 'attack' && ev.unit && ev.outcome) {
            const fEra = w.factions[ev.factionId].era;
            const bp = getUnitBlueprintForUnit(ev.unit, fEra);
            const fromCol = ev.fromCol ?? ev.unit.col;
            const fromRow = ev.fromRow ?? ev.unit.row;

            if (
              ev.afterCol !== undefined &&
              ev.afterRow !== undefined &&
              (ev.afterCol !== fromCol || ev.afterRow !== fromRow)
            ) {
              aiDisplayPosRef.current.set(ev.unit.id, { col: ev.afterCol, row: ev.afterRow });
              startMoveAnim(ev.unit.id, fromCol, fromRow, ev.afterCol, ev.afterRow);
            }

            spawnCombatFx(
              fromCol,
              fromRow,
              ev.toCol,
              ev.toRow,
              fColor,
              bp.attackVisual,
              ev.outcome.damageToTarget >= 30 || ev.outcome.targetKilled || ev.outcome.cityCaptured
            );
            spawnFloatingText(ev.toCol, ev.toRow, `-${ev.outcome.damageToTarget}`, '#f87171');
            if (ev.outcome.counterDamage > 0) {
              spawnFloatingText(fromCol, fromRow, `-${ev.outcome.counterDamage}`, '#fb923c');
            }
            if (ev.outcome.cityCaptured) {
              soundEngine.playCityCapture();
              spawnFloatingText(ev.toCol, ev.toRow, 'CAPTURED!', fColor);
            }
            if (ev.outcome.raisedMinion) {
              aiHiddenUnitIdsRef.current.delete(ev.outcome.raisedMinion.id);
              aiDisplayPosRef.current.set(ev.outcome.raisedMinion.id, {
                col: ev.outcome.raisedMinion.col,
                row: ev.outcome.raisedMinion.row,
              });
              spawnFloatingText(ev.toCol, ev.toRow, 'RAISED!', '#2dd4bf');
            }
          }
          bumpUi();
        }, delay);
        aiTimersRef.current.push(tid);
        delay += ev.type === 'attack' ? 320 : 180;
      }
      delay += 240;
    }

    // Finish AI turn & start next Player turn
    const finishTid = window.setTimeout(() => {
      aiDisplayPosRef.current.clear();
      aiHiddenUnitIdsRef.current.clear();

      const result = pruneDeadAndCheckVictory(w);
      if (result !== 'PLAYING') {
        setIsAiTurn(false);
        setActiveAiName(null);
        setPhase(result);
        bumpUi();
        return;
      }

      w.turn += 1;
      const { healedUnits } = startFactionTurn(w, w.playerFaction);
      for (const hu of healedUnits) {
        spawnFloatingText(hu.col, hu.row, '+HP', '#34d399');
      }

      setIsAiTurn(false);
      setActiveAiName(null);
      bumpUi();
    }, delay);

    aiTimersRef.current.push(finishTid);
  };

  if (phase === 'FACTION_SELECT' || !world) {
    return (
      <FactionSelect
        selectedFaction={chosenFaction}
        onSelectFaction={setChosenFaction}
        onStartCampaign={startCampaign}
        mapSeed={mapSeed}
        onRegenerateSeed={() => setMapSeed(generateRandomSeedCode())}
      />
    );
  }

  const playerState = world.factions[world.playerFaction];
  const income = getFactionIncome(world, world.playerFaction);
  const ownedCities = world.cities.filter((c) => c.owner === world.playerFaction);
  const readyUnitsCount = world.units.filter(
    (u) =>
      u.factionId === world.playerFaction &&
      u.hp > 0 &&
      (u.movesLeft > 0 || !u.hasAttacked)
  ).length;
  const garrisonedUnit = selectedCity
    ? world.units.find((u) => u.hp > 0 && u.col === selectedCity.col && u.row === selectedCity.row) ??
      null
    : null;

  return (
    <div className="h-dvh w-screen overflow-hidden flex flex-col bg-[#080a0e]">
      <TopHud
        turn={world.turn}
        seedCode={world.seedCode}
        playerState={playerState}
        goldIncome={income.gold}
        scienceIncome={income.science}
        muted={muted}
        isAiTurn={isAiTurn}
        onToggleMute={() => {
          const next = !muted;
          soundEngine.muted = next;
          setMuted(next);
        }}
        onAdvanceEra={handleAdvanceEra}
        onRegenerateMap={handleRegenerateMap}
        onNewCampaign={() => {
          clearAiTimers();
          setIsAiTurn(false);
          setPhase('FACTION_SELECT');
        }}
      />

      {/* Main Tactical Hex Canvas */}
      <main className="relative flex-1 min-h-0 w-full overflow-hidden">
        <canvas
          ref={canvasRef}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerCancel}
          onPointerLeave={(e) => {
            if (e.pointerType === 'mouse') {
              hoveredHexRef.current = null;
            }
          }}
          onWheel={onWheel}
          className="block w-full h-full cursor-grab active:cursor-grabbing touch-none select-none"
        />

        {/* Forged-Iron Faction Legend in top-left corner of map (collapsible on mobile) */}
        <div className="absolute top-2 left-2 sm:top-3 sm:left-3 iron-panel rounded-xs px-2.5 py-1.5 sm:px-3 sm:py-2 text-[10px] sm:text-[11px] max-w-[calc(100%-16px)] sm:pointer-events-none">
          <button
            type="button"
            onClick={() => setMobileLegendOpen((prev) => !prev)}
            className="sm:hidden flex items-center gap-1.5 font-display font-bold text-[#e2be73] tracking-wider uppercase cursor-pointer"
          >
            <span>Realms</span>
            {mobileLegendOpen ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </button>

          <div
            className={`${
              mobileLegendOpen ? 'flex mt-1.5' : 'hidden'
            } sm:flex flex-col gap-1 sm:gap-1.5`}
          >
            {[world.playerFaction, ...world.aiFactions].map((fid) => {
              const fs = world.factions[fid];
              const fDef = FACTIONS[fid];
              const cityCount = world.cities.filter((c) => c.owner === fid).length;
              const unitCount = world.units.filter((u) => u.factionId === fid && u.hp > 0).length;
              return (
                <div
                  key={fid}
                  className={`flex items-center gap-1.5 sm:gap-2 ${
                    fs.isEliminated ? 'opacity-40 line-through' : ''
                  }`}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-xs shrink-0 border border-black/60"
                    style={{ backgroundColor: fDef.color }}
                  />
                  <span className="font-display font-bold text-[#efe8d8] truncate max-w-[110px] sm:max-w-none">
                    {fDef.name}
                    {fs.isPlayer ? ' (You)' : ''}
                  </span>
                  <span className="text-[#a89f8c] font-mono-num ml-auto pl-2 shrink-0">
                    Era {ERA_ROMAN[fs.era]} · {cityCount}C · {unitCount}U
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </main>

      <BottomPanel
        playerFaction={world.playerFaction}
        playerState={playerState}
        selectedTile={selectedTile}
        selectedUnit={selectedUnit}
        selectedCity={selectedCity}
        garrisonedUnit={garrisonedUnit}
        factions={world.factions}
        ownedCities={ownedCities}
        readyUnitsCount={readyUnitsCount}
        isAiTurn={isAiTurn}
        activeAiName={activeAiName}
        onRecruitUnit={handleRecruitUnit}
        onUpgradeCity={handleUpgradeCity}
        onFortifyUnit={handleFortifyUnit}
        onSelectCity={(city) => {
          soundEngine.playUiClick();
          setSelectedHex({ col: city.col, row: city.row });
          bumpUi();
        }}
        onCycleReadyUnit={handleCycleReadyUnit}
        onEndTurn={handleEndTurn}
      />

      {(phase === 'VICTORY' || phase === 'DEFEAT') && (
        <VictoryModal
          outcome={phase}
          playerFaction={world.playerFaction}
          stats={{
            turns: world.turn,
            battlesWon: playerState.kills,
            citiesCaptured: playerState.citiesCaptured,
            finalEra: playerState.era,
          }}
          onPlayAgain={() => {
            clearAiTimers();
            setMapSeed(generateRandomSeedCode());
            setPhase('FACTION_SELECT');
          }}
        />
      )}
    </div>
  );
}
