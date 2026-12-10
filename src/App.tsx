import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, ChevronDown, ChevronUp, Flame, Landmark, MapPin, Shield, Sparkles, Swords, X } from 'lucide-react';
import { BottomPanel, SmartTurnAction } from './components/BottomPanel';
import { CityViewModal } from './components/CityViewModal';
import { DiplomacyModal } from './components/DiplomacyModal';
import { DoctrineModal } from './components/DoctrineModal';
import { FactionSelect } from './components/FactionSelect';
import { FirstContactModal } from './components/FirstContactModal';
import { SaveLoadModal } from './components/SaveLoadModal';
import { TechTreeModal } from './components/TechTreeModal';
import { TopHud } from './components/TopHud';
import { TradeRouteModal } from './components/TradeRouteModal';
import { VictoryModal } from './components/VictoryModal';
import { VictoryProgressModal } from './components/VictoryProgressModal';
import { WondersModal } from './components/WondersModal';
import { getDifficultyConfig } from './data/difficulty';
import { canFactionUnlockIdeology, DOCTRINES, IDEOLOGIES } from './data/doctrines';
import { CITY_BUILDINGS } from './data/techTreeData';
import { WORLD_WONDERS } from './data/wonders';
import { AiEvent, executeAiFactionTurn, executeRogueBanditsTurn, RogueEvent } from './game/ai';
import { soundEngine } from './game/audio';
import { CameraState, renderGameCanvas } from './game/canvasRenderer';
import {
  calculateCombatPreview,
  CombatPreview,
  getUnitBlueprintForUnit,
  plunderTraderOnHex,
  resolveUnitAttack,
} from './game/combatSystem';
import {
  adoptFactionIdeology,
  applyUnitPromotion,
  ASCENSION_GOLD_COST,
  buildBridgeOnHex,
  buildCityCourthouse,
  buildRoadWithBuilder,
  buildTileImprovement,
  buyTileForCity,
  canBuilderBuildRoad,
  canCityBuildWonder,
  cancelTradeRoute,
  canSettlerFoundCity,
  checkAndTriggerAbyssalCrisis,
  checkAndTriggerAncientRuin,
  clearRogueCampIfPresent,
  commitBorderTrespass,
  constructCityBuilding,
  createInitialWorld,
  createUnitFromBlueprint,
  declareWarBetween,
  denounceFaction,
  endFactionTurn,
  establishTradeRoute,
  foundCityWithSettler,
  getAvailableTechIds,
  getBridgeableWaterHexes,
  getBuilderTileImprovementStatus,
  getCityBuildingOrCivilianCost,
  getCityDefenseUpgradeCost,
  getCityGoldUpgradeCost,
  getCityUnitCost,
  getFactionHappinessSummary,
  getFactionIncome,
  getFactionResourceSummary,
  getFactionScoreBreakdown,
  getOriginCityForTrader,
  getPlayerVisibility,
  getRelation,
  getSpawnBroodlingHexes,
  getUnitUpgradeInfo,
  getUnlockedBuildings,
  greetInPeace,
  isUnitIdle,
  nextId,
  offerPeaceTreaty,
  pruneDeadAndCheckVictory,
  recomputeFactionVisibility,
  resetCityCitizenLocks,
  rushTechWithGold,
  selectFactionDoctrine,
  setActiveTech,
  setCityFocus,
  spawnBroodlingOnHex,
  startAscensionMonument,
  startFactionTurn,
  startWonderConstruction,
  syncAllDiscoveries,
  syncIdCounterFromWorld,
  toggleCityCitizenLock,
  toggleOpenBordersBetween,
  unlockIdeologyTenet,
  upgradeUnitToNextEra,
  WorldState,
} from './game/engine';
import { computeTechBonuses, ERA_ROMAN, FACTIONS, getEffectiveBlueprint } from './game/factions';
import {
  areUnitsHostile,
  getAttackableTargets,
  getReachableHexesWithMeta,
  GRID_COLS,
  GRID_ROWS,
  hexDistance,
  hexKey,
  hexToPixel,
  isCityCoastal,
  isCivilianUnit,
  isMovementTrespass,
  isTraderUnit,
  pixelToHex,
} from './game/hexMath';
import { generateRandomSeedCode } from './game/mapGen';
import {
  getAutoSaveSummary,
  loadAutoCampaign,
  saveAutoCampaign,
  SavedCampaign,
  SaveMetadata,
} from './game/saveLoad';
import {
  AttackVisualType,
  CityBuildingId,
  CityData,
  CityFocus,
  DifficultyTier,
  DoctrineId,
  Era,
  FactionId,
  FloatingText,
  GamePhase,
  GlobalAnnouncement,
  HexCoord,
  IdeologyId,
  ImpactFlash,
  MoveAnim,
  ProjectileAnim,
  PromotionId,
  RuinDiscoveryResult,
  UnitInstance,
  UnitSlot,
  WonderId,
} from './game/types';

export default function App() {
  const [phase, setPhase] = useState<GamePhase>('FACTION_SELECT');
  const [chosenFaction, setChosenFaction] = useState<FactionId>('terran');
  const [chosenDifficulty, setChosenDifficulty] = useState<DifficultyTier>('knight');
  const [mapSeed, setMapSeed] = useState<string>(() => generateRandomSeedCode());
  const [muted, setMuted] = useState<boolean>(false);
  const [autoSaveMeta, setAutoSaveMeta] = useState<SaveMetadata | null>(() => getAutoSaveSummary());

  const [selectedHex, setSelectedHex] = useState<HexCoord | null>(null);
  const [bridgeModeUnitId, setBridgeModeUnitId] = useState<string | null>(null);
  const [spawnModeUnitId, setSpawnModeUnitId] = useState<string | null>(null);
  const [tradeModalUnitId, setTradeModalUnitId] = useState<string | null>(null);
  const [isAiTurn, setIsAiTurn] = useState<boolean>(false);
  const [activeAiName, setActiveAiName] = useState<string | null>(null);
  const [mobileLegendOpen, setMobileLegendOpen] = useState<boolean>(false);
  const [researchOpen, setResearchOpen] = useState<boolean>(false);
  const [doctrineOpen, setDoctrineOpen] = useState<boolean>(false);
  const [doctrineInitialTab, setDoctrineInitialTab] = useState<'doctrine' | 'ideology'>('doctrine');
  const [wondersOpen, setWondersOpen] = useState<boolean>(false);
  const [diplomacyOpen, setDiplomacyOpen] = useState<boolean>(false);
  const [rankingsOpen, setRankingsOpen] = useState<boolean>(false);
  const [saveLoadOpen, setSaveLoadOpen] = useState<boolean>(false);
  const [cityViewCityId, setCityViewCityId] = useState<string | null>(null);
  const [diplomacyFeedback, setDiplomacyFeedback] = useState<string | null>(null);
  const [firstContactQueue, setFirstContactQueue] = useState<FactionId[]>([]);
  const [ruinToast, setRuinToast] = useState<RuinDiscoveryResult | null>(null);
  const [announcements, setAnnouncements] = useState<GlobalAnnouncement[]>([]);
  const [crisisBannerDismissed, setCrisisBannerDismissed] = useState<boolean>(false);
  const [pendingTrespassMove, setPendingTrespassMove] = useState<{
    unitId: string;
    toCol: number;
    toRow: number;
    cost: number;
    targetFactionId: FactionId;
  } | null>(null);
  const [attackPreview, setAttackPreview] = useState<
    (CombatPreview & { screenX: number; screenY: number; key: string }) | null
  >(null);
  const [skippedUnitIds, setSkippedUnitIds] = useState<Set<string>>(() => new Set());
  const [dismissedProdCityIds, setDismissedProdCityIds] = useState<Set<string>>(() => new Set());
  const [forceCityPanelToken, setForceCityPanelToken] = useState<number>(0);
  const [, setUiTick] = useState<number>(0);
  const bumpUi = useCallback(() => setUiTick((t) => t + 1), []);

  const worldRef = useRef<WorldState | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const hoveredHexRef = useRef<HexCoord | null>(null);
  const selectedHexRef = useRef<HexCoord | null>(null);
  const selectedUnitCoordRef = useRef<HexCoord | null>(null);
  const attackPreviewKeyRef = useRef<string | null>(null);
  const attackPreviewTargetRef = useRef<{ coord: HexCoord; preview: CombatPreview } | null>(null);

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
  const cameraTargetRef = useRef<{ panX: number; panY: number } | null>(null);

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
    attackPreviewKeyRef.current = null;
    attackPreviewTargetRef.current = null;
    setAttackPreview(null);
  }, [selectedHex]);

  useEffect(() => {
    if (!ruinToast) return;
    const tid = window.setTimeout(() => setRuinToast(null), 5500);
    return () => window.clearTimeout(tid);
  }, [ruinToast]);

  useEffect(() => {
    if (announcements.length === 0) return;
    const oldestId = announcements[announcements.length - 1].id;
    const tid = window.setTimeout(() => {
      setAnnouncements((prev) => prev.filter((a) => a.id !== oldestId));
    }, 6500);
    return () => window.clearTimeout(tid);
  }, [announcements]);

  const pushAnnouncement = useCallback((ann?: GlobalAnnouncement | null) => {
    if (!ann) return;
    setAnnouncements((prev) => {
      if (prev.some((p) => p.id === ann.id)) return prev;
      return [ann, ...prev].slice(0, 3);
    });
  }, []);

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

  const focusCameraOnHex = useCallback(
    (col: number, row: number) => {
      cameraTargetRef.current = null;
      const pt = hexToPixel(col, row);
      const cam = cameraRef.current;
      cam.panX = -pt.x * cam.zoom;
      cam.panY = -pt.y * cam.zoom;
      clampCamera();
      setSelectedHex({ col, row });
    },
    [clampCamera]
  );

  const smoothPanToHex = useCallback((col: number, row: number) => {
    const pt = hexToPixel(col, row);
    const cam = cameraRef.current;
    cameraTargetRef.current = {
      panX: -pt.x * cam.zoom,
      panY: -pt.y * cam.zoom,
    };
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

  const refreshPlayerVisibilityAndContacts = useCallback((w: WorldState) => {
    recomputeFactionVisibility(w, w.playerFaction);
    const newlyMet = syncAllDiscoveries(w);
    if (newlyMet.length > 0) {
      setFirstContactQueue((prev) => {
        const additions = newlyMet.filter((id) => !prev.includes(id));
        return additions.length > 0 ? [...prev, ...additions] : prev;
      });
    }
  }, []);

  const triggerRuinCelebration = useCallback(
    (ruin: RuinDiscoveryResult) => {
      soundEngine.playRuinDiscovery();
      const ftText =
        ruin.rewardType === 'lost_treasury'
          ? '+80 GOLD!'
          : ruin.rewardType === 'forgotten_scrolls'
          ? '+60 SCIENCE!'
          : ruin.rewardType === 'wandering_artisan'
          ? '+BUILDER!'
          : 'MAP REVEALED!';
      const ftColor =
        ruin.rewardType === 'lost_treasury'
          ? '#facc15'
          : ruin.rewardType === 'forgotten_scrolls'
          ? '#38bdf8'
          : ruin.rewardType === 'wandering_artisan'
          ? '#6ee7b7'
          : '#c084fc';
      spawnFloatingText(ruin.col, ruin.row, ftText, ftColor);
      setRuinToast(ruin);
    },
    [spawnFloatingText]
  );

  const launchWorldWithSeed = useCallback(
    (seed: string) => {
      clearAiTimers();
      const world = createInitialWorld(chosenFaction, seed, chosenDifficulty);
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
      setBridgeModeUnitId(null);
      setSpawnModeUnitId(null);
      setTradeModalUnitId(null);
      setResearchOpen(false);
      setDoctrineOpen(false);
      setWondersOpen(false);
      setDiplomacyOpen(false);
      setRankingsOpen(false);
      setSaveLoadOpen(false);
      setCityViewCityId(null);
      setDiplomacyFeedback(null);
      setFirstContactQueue([]);
      setRuinToast(null);
      setAnnouncements([]);
      setCrisisBannerDismissed(false);
      setPendingTrespassMove(null);
      setAttackPreview(null);
      setSkippedUnitIds(new Set());
      setDismissedProdCityIds(new Set());
      cameraTargetRef.current = null;
      refreshPlayerVisibilityAndContacts(world);
      setPhase('PLAYING');

      // Nomadic start: select player's starting Settler (or first unit / capital)
      const startSettler = world.units.find(
        (u) => !u.isRogue && u.factionId === chosenFaction && u.slot === 'settler'
      );
      const startUnit = world.units.find((u) => !u.isRogue && u.factionId === chosenFaction);
      const cap = world.cities.find((c) => c.owner === chosenFaction && c.isCapital);
      const focus = startSettler ?? startUnit ?? cap;
      setSelectedHex(focus ? { col: focus.col, row: focus.row } : null);
      soundEngine.playTurnStart();
      bumpUi();

      requestAnimationFrame(() => {
        centerCameraToMap();
      });
    },
    [chosenFaction, chosenDifficulty, clearAiTimers, bumpUi, centerCameraToMap, refreshPlayerVisibilityAndContacts]
  );

  const loadCampaignWorld = useCallback(
    (saved: SavedCampaign) => {
      clearAiTimers();
      const world = saved.world;
      syncIdCounterFromWorld(world);
      worldRef.current = world;
      moveAnimsRef.current.clear();
      aiDisplayPosRef.current.clear();
      aiHiddenUnitIdsRef.current.clear();
      projectilesRef.current = [];
      flashesRef.current = [];
      floatingTextsRef.current = [];
      shakeRef.current = 0;
      setChosenFaction(world.playerFaction);
      setChosenDifficulty(world.difficulty ?? 'knight');
      setMapSeed(world.seedCode);
      setIsAiTurn(false);
      setActiveAiName(null);
      setBridgeModeUnitId(null);
      setSpawnModeUnitId(null);
      setTradeModalUnitId(null);
      setResearchOpen(false);
      setDoctrineOpen(false);
      setWondersOpen(false);
      setDiplomacyOpen(false);
      setRankingsOpen(false);
      setSaveLoadOpen(false);
      setCityViewCityId(null);
      setDiplomacyFeedback(null);
      setFirstContactQueue([]);
      setRuinToast(null);
      setAnnouncements([]);
      setCrisisBannerDismissed(Boolean(world.crisis?.resolved));
      setPendingTrespassMove(null);
      setAttackPreview(null);
      setSkippedUnitIds(new Set());
      setDismissedProdCityIds(new Set());
      cameraTargetRef.current = null;
      refreshPlayerVisibilityAndContacts(world);
      setPhase(
        world.victoryResult && !world.sandboxContinued ? world.victoryResult.outcome : 'PLAYING'
      );

      const ready = world.units.find((u) => isUnitIdle(u, world.playerFaction));
      const cap = world.cities.find((c) => c.owner === world.playerFaction && c.isCapital);
      const focus = ready ?? cap ?? world.cities.find((c) => c.owner === world.playerFaction);
      setSelectedHex(focus ? { col: focus.col, row: focus.row } : null);
      bumpUi();

      requestAnimationFrame(() => {
        centerCameraToMap();
      });
    },
    [clearAiTimers, bumpUi, centerCameraToMap, refreshPlayerVisibilityAndContacts]
  );

  const handleContinueCampaign = useCallback(() => {
    const saved = loadAutoCampaign();
    if (saved) {
      loadCampaignWorld(saved);
    } else {
      setAutoSaveMeta(null);
    }
  }, [loadCampaignWorld]);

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
  const playerVisibility = world ? getPlayerVisibility(world) : null;
  const selectedTileVisibility =
    selectedHex && playerVisibility
      ? playerVisibility[selectedHex.row]?.[selectedHex.col] ?? 'unexplored'
      : undefined;

  const selectedUnit = useMemo(() => {
    if (!world || !selectedHex) return null;
    const u = world.units.find(
      (item) => item.hp > 0 && item.col === selectedHex.col && item.row === selectedHex.row
    );
    if (!u) return null;
    if ((u.isRogue || u.factionId !== world.playerFaction) && selectedTileVisibility !== 'visible') {
      return null;
    }
    return u;
  }, [world, selectedHex, selectedTileVisibility, phase, isAiTurn, /* eslint-disable-line */ world?.units.length]);

  useEffect(() => {
    selectedUnitCoordRef.current =
      selectedUnit && world && !selectedUnit.isRogue && selectedUnit.factionId === world.playerFaction
        ? { col: selectedUnit.col, row: selectedUnit.row }
        : null;
  }, [selectedUnit, world]);

  const selectedCity = useMemo(() => {
    if (!world || !selectedHex || selectedTileVisibility === 'unexplored') return null;
    return (
      world.cities.find(
        (c) => c.col === selectedHex.col && c.row === selectedHex.row
      ) ?? null
    );
  }, [world, selectedHex, selectedTileVisibility]);

  const selectedTile = useMemo(() => {
    if (!world || !selectedHex) return null;
    return world.grid[selectedHex.row]?.[selectedHex.col] ?? null;
  }, [world, selectedHex]);

  const bridgeableHexesForSelected = useMemo(() => {
    if (
      !world ||
      !selectedUnit ||
      selectedUnit.isRogue ||
      selectedUnit.factionId !== world.playerFaction ||
      isAiTurn
    ) {
      return new Set<string>();
    }
    return getBridgeableWaterHexes(world, selectedUnit);
  }, [world, selectedUnit, isAiTurn]);

  const isBridgeMode =
    bridgeModeUnitId !== null &&
    selectedUnit !== null &&
    selectedUnit.id === bridgeModeUnitId &&
    bridgeableHexesForSelected.size > 0;

  const spawnableHexesForSelected = useMemo(() => {
    if (
      !world ||
      !selectedUnit ||
      selectedUnit.isRogue ||
      selectedUnit.factionId !== world.playerFaction ||
      isAiTurn
    ) {
      return new Set<string>();
    }
    return getSpawnBroodlingHexes(world, selectedUnit);
  }, [world, selectedUnit, isAiTurn]);

  const isSpawnMode =
    spawnModeUnitId !== null &&
    selectedUnit !== null &&
    selectedUnit.id === spawnModeUnitId &&
    spawnableHexesForSelected.size > 0;

  const reachableMeta = useMemo(() => {
    if (
      !world ||
      !selectedUnit ||
      selectedUnit.isRogue ||
      selectedUnit.factionId !== world.playerFaction ||
      isAiTurn ||
      isBridgeMode ||
      isSpawnMode
    ) {
      return { reachable: new Map<string, number>(), zocStopKeys: new Set<string>() };
    }
    const fState = world.factions[world.playerFaction];
    return getReachableHexesWithMeta(
      selectedUnit,
      fState.era,
      world.grid,
      world.units,
      world.cities,
      fState.researchedTechIds,
      world.diplomacy,
      world.crisis?.portals,
      true
    );
  }, [world, selectedUnit, isAiTurn, isBridgeMode, isSpawnMode]);

  const reachableHexes = reachableMeta.reachable;
  const zocStopKeys = reachableMeta.zocStopKeys;

  const trespassTargetKeys = useMemo(() => {
    const out = new Set<string>();
    if (
      !world ||
      !selectedUnit ||
      selectedUnit.isRogue ||
      selectedUnit.factionId !== world.playerFaction ||
      reachableHexes.size === 0
    ) {
      return out;
    }
    reachableHexes.forEach((_cost, key) => {
      const [cStr, rStr] = key.split(',');
      const tile = world.grid[Number(rStr)]?.[Number(cStr)];
      if (tile && isMovementTrespass(world.diplomacy, selectedUnit, tile.owner)) {
        out.add(key);
      }
    });
    return out;
  }, [world, selectedUnit, reachableHexes]);

  const attackTargets = useMemo(() => {
    if (
      !world ||
      !selectedUnit ||
      selectedUnit.isRogue ||
      selectedUnit.factionId !== world.playerFaction ||
      isAiTurn ||
      isBridgeMode ||
      isSpawnMode
    ) {
      return {
        enemyUnitKeys: new Set<string>(),
        enemyCityKeys: new Set<string>(),
        enemyRiftKeys: new Set<string>(),
      };
    }
    return getAttackableTargets(
      selectedUnit,
      world.units,
      world.cities,
      world.diplomacy,
      world.crisis?.portals
    );
  }, [world, selectedUnit, isAiTurn, isBridgeMode, isSpawnMode]);

  const plunderTargetKeys = useMemo(() => {
    const out = new Set<string>();
    if (
      !world ||
      !selectedUnit ||
      selectedUnit.isRogue ||
      isCivilianUnit(selectedUnit) ||
      selectedUnit.attack <= 0 ||
      reachableHexes.size === 0
    ) {
      return out;
    }
    for (const u of world.units) {
      if (u.hp <= 0 || !isTraderUnit(u) || !areUnitsHostile(world.diplomacy, selectedUnit, u)) {
        continue;
      }
      const k = hexKey(u.col, u.row);
      if (reachableHexes.has(k)) {
        out.add(k);
      }
    }
    return out;
  }, [world, selectedUnit, reachableHexes]);

  // Keep refs of reachable, attackable, plunder, bridge-target & spawn-target hexes for fast canvas render loop
  const filteredAttackableUnitKeys = useMemo(() => {
    if (plunderTargetKeys.size === 0) return attackTargets.enemyUnitKeys;
    const out = new Set<string>();
    attackTargets.enemyUnitKeys.forEach((k) => {
      if (!plunderTargetKeys.has(k)) out.add(k);
    });
    return out;
  }, [attackTargets.enemyUnitKeys, plunderTargetKeys]);

  const overlayRef = useRef({
    reachableHexes,
    zocStopKeys,
    attackableUnitKeys: filteredAttackableUnitKeys,
    attackableCityKeys: attackTargets.enemyCityKeys,
    attackableRiftKeys: attackTargets.enemyRiftKeys,
    plunderTargetKeys,
    trespassTargetKeys,
    bridgeTargetKeys: isBridgeMode ? bridgeableHexesForSelected : new Set<string>(),
    spawnTargetKeys: isSpawnMode ? spawnableHexesForSelected : new Set<string>(),
  });

  useEffect(() => {
    overlayRef.current = {
      reachableHexes,
      zocStopKeys,
      attackableUnitKeys: filteredAttackableUnitKeys,
      attackableCityKeys: attackTargets.enemyCityKeys,
      attackableRiftKeys: attackTargets.enemyRiftKeys,
      plunderTargetKeys,
      trespassTargetKeys,
      bridgeTargetKeys: isBridgeMode ? bridgeableHexesForSelected : new Set<string>(),
      spawnTargetKeys: isSpawnMode ? spawnableHexesForSelected : new Set<string>(),
    };
  }, [
    reachableHexes,
    zocStopKeys,
    filteredAttackableUnitKeys,
    attackTargets,
    plunderTargetKeys,
    trespassTargetKeys,
    isBridgeMode,
    bridgeableHexesForSelected,
    isSpawnMode,
    spawnableHexesForSelected,
  ]);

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
          moveAnimsRef.current.forEach((anim, id) => {
            anim.elapsed += dt;
            if (anim.elapsed >= anim.duration) {
              moveAnimsRef.current.delete(id);
            }
          });

          if (cameraTargetRef.current) {
            const target = cameraTargetRef.current;
            const cam = cameraRef.current;
            const dx = target.panX - cam.panX;
            const dy = target.panY - cam.panY;
            if (Math.hypot(dx, dy) < 0.75) {
              cam.panX = target.panX;
              cam.panY = target.panY;
              cameraTargetRef.current = null;
            } else {
              const factor = 1 - Math.exp(-dt * 0.014);
              cam.panX += dx * factor;
              cam.panY += dy * factor;
            }
            clampCamera();
          }

          if (shakeRef.current > 0.1) {
            cameraRef.current.shakeX = (Math.random() - 0.5) * shakeRef.current * 2;
            cameraRef.current.shakeY = (Math.random() - 0.5) * shakeRef.current * 2;
            shakeRef.current *= Math.pow(0.85, dt / 16);
          } else {
            shakeRef.current = 0;
            cameraRef.current.shakeX = 0;
            cameraRef.current.shakeY = 0;
          }

          projectilesRef.current = projectilesRef.current.filter((p) => {
            p.progress += dt / p.duration;
            return p.progress < 1;
          });

          flashesRef.current = flashesRef.current.filter((f) => {
            f.elapsed += dt;
            return f.elapsed < f.duration;
          });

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
            playerFaction: w.playerFaction,
            visibility: getPlayerVisibility(w),
            selectedHex: selectedHexRef.current,
            hoveredHex: hoveredHexRef.current,
            reachableHexes: overlayRef.current.reachableHexes,
            zocStopKeys: overlayRef.current.zocStopKeys,
            attackableUnitKeys: overlayRef.current.attackableUnitKeys,
            attackableCityKeys: overlayRef.current.attackableCityKeys,
            attackableRiftKeys: overlayRef.current.attackableRiftKeys,
            plunderTargetKeys: overlayRef.current.plunderTargetKeys,
            trespassTargetKeys: overlayRef.current.trespassTargetKeys,
            bridgeTargetKeys: overlayRef.current.bridgeTargetKeys,
            spawnTargetKeys: overlayRef.current.spawnTargetKeys,
            selectedUnitCoord: selectedUnitCoordRef.current,
            hoveredAttackTarget: attackPreviewTargetRef.current?.coord ?? null,
            hoveredAttackPreview: attackPreviewTargetRef.current?.preview ?? null,
            tradeRoutes: w.tradeRoutes,
            rifts: w.crisis?.portals,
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
        setBridgeModeUnitId(null);
        setSpawnModeUnitId(null);
        setSelectedHex(null);
        return;
      }

      const clickedKey = hexKey(coord.col, coord.row);
      const curSelected = selectedHexRef.current;
      const activeUnit = curSelected
        ? w.units.find(
            (u) =>
              !u.isRogue &&
              u.hp > 0 &&
              u.col === curSelected.col &&
              u.row === curSelected.row &&
              u.factionId === w.playerFaction
          )
        : null;

      // 0a. If Brood Queen Spawn Broodling mode is active -> Summon Swarm Broodling!
      if (activeUnit && spawnModeUnitId === activeUnit.id) {
        const spawnTargets = getSpawnBroodlingHexes(w, activeUnit);
        if (spawnTargets.has(clickedKey)) {
          const broodling = spawnBroodlingOnHex(w, activeUnit, coord.col, coord.row);
          if (broodling) {
            soundEngine.playUiClick();
            spawnFloatingText(coord.col, coord.row, 'BROODLING!', '#c084fc');
            refreshPlayerVisibilityAndContacts(w);
            setSpawnModeUnitId(null);
            bumpUi();
            return;
          }
        }
        setSpawnModeUnitId(null);
      }

      // 0b. If Bridge Building mode is active on the selected unit -> Build Bridge!
      if (activeUnit && bridgeModeUnitId === activeUnit.id) {
        const bridgeTargets = getBridgeableWaterHexes(w, activeUnit);
        if (bridgeTargets.has(clickedKey)) {
          if (buildBridgeOnHex(w, activeUnit, coord.col, coord.row)) {
            soundEngine.playUiClick();
            spawnFloatingText(coord.col, coord.row, 'BRIDGE BUILT', '#f5d78e');
            pruneDeadAndCheckVictory(w);
            setBridgeModeUnitId(null);
            bumpUi();
            return;
          }
        }
        setBridgeModeUnitId(null);
      }

      // 1. If we have a friendly unit selected and clicked a reachable plunder target OR attack target
      if (activeUnit && !activeUnit.hasAttacked) {
        const fState = w.factions[w.playerFaction];
        const { reachable: reach } = getReachableHexesWithMeta(
          activeUnit,
          fState.era,
          w.grid,
          w.units,
          w.cities,
          fState.researchedTechIds,
          w.diplomacy,
          w.crisis?.portals,
          true
        );

        if (reach.has(clickedKey) && !isCivilianUnit(activeUnit) && activeUnit.attack > 0) {
          const oldCol = activeUnit.col;
          const oldRow = activeUnit.row;
          const plundered = plunderTraderOnHex(w, activeUnit, coord.col, coord.row);
          if (plundered) {
            attackPreviewKeyRef.current = null;
            attackPreviewTargetRef.current = null;
            setAttackPreview(null);
            startMoveAnim(activeUnit.id, oldCol, oldRow, coord.col, coord.row);
            soundEngine.playCoins();
            spawnFloatingText(
              coord.col,
              coord.row,
              `+${plundered.goldAwarded}G PLUNDERED!`,
              '#facc15'
            );
            refreshPlayerVisibilityAndContacts(w);
            const res = pruneDeadAndCheckVictory(w);
            if (res !== 'PLAYING') {
              setPhase(res);
            }
            setSelectedHex({ col: coord.col, row: coord.row });
            bumpUi();
            return;
          }
        }

        const targets = getAttackableTargets(
          activeUnit,
          w.units,
          w.cities,
          w.diplomacy,
          w.crisis?.portals
        );
        if (
          targets.enemyUnitKeys.has(clickedKey) ||
          targets.enemyCityKeys.has(clickedKey) ||
          targets.enemyRiftKeys.has(clickedKey)
        ) {
          attackPreviewKeyRef.current = null;
          attackPreviewTargetRef.current = null;
          setAttackPreview(null);
          const bp = getUnitBlueprintForUnit(
            activeUnit,
            fState.era,
            fState.researchedTechIds,
            fState.doctrine,
            fState.era
          );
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
            outcome.damageToTarget >= 30 ||
              outcome.targetKilled ||
              outcome.cityCaptured ||
              Boolean(outcome.riftDestroyed)
          );

          spawnFloatingText(coord.col, coord.row, `-${outcome.damageToTarget}`, '#f87171');
          for (const aoe of outcome.aoeHits) {
            const aoePt = hexToPixel(aoe.col, aoe.row);
            flashesRef.current.push({
              id: nextId('flash'),
              x: aoePt.x,
              y: aoePt.y - 4,
              color: '#fb923c',
              visual: 'fire',
              elapsed: 0,
              duration: 320,
            });
            spawnFloatingText(aoe.col, aoe.row, `-${aoe.dmg}`, '#fb923c');
          }
          if (outcome.rootedTarget) {
            spawnFloatingText(coord.col, coord.row, 'ROOTED!', '#34d399');
          }
          if (outcome.counterDamage > 0) {
            spawnFloatingText(preCol, preRow, `-${outcome.counterDamage}`, '#fb923c');
          }
          if (outcome.killHealed && outcome.killHealed > 0) {
            spawnFloatingText(activeUnit.col, activeUnit.row, `+${outcome.killHealed} HP`, '#34d399');
          }
          if (outcome.cityCaptured) {
            soundEngine.playCityCapture();
            spawnFloatingText(coord.col, coord.row, 'CAPTURED!', '#f2d28a');
          }
          if (outcome.raisedMinion) {
            spawnFloatingText(coord.col, coord.row, 'RAISED!', '#2dd4bf');
          }
          if (outcome.spawnedSwarm) {
            spawnFloatingText(
              outcome.spawnedSwarm.col,
              outcome.spawnedSwarm.row,
              'SWARM!',
              '#c084fc'
            );
          }
          if (outcome.soulHarvested) {
            spawnFloatingText(
              outcome.soulHarvested.col,
              outcome.soulHarvested.row,
              '+12G +10S',
              '#2dd4bf'
            );
          }
          if (outcome.clearedCampGold > 0) {
            soundEngine.playCoins();
            spawnFloatingText(coord.col, coord.row, `+${outcome.clearedCampGold}G CAMP CLEARED!`, '#facc15');
          }
          if (outcome.plunderedTraderGold && outcome.plunderedTraderGold > 0) {
            soundEngine.playCoins();
            spawnFloatingText(coord.col, coord.row, `+${outcome.plunderedTraderGold}G PLUNDERED!`, '#facc15');
          }
          if (outcome.discoveredRuin) {
            triggerRuinCelebration(outcome.discoveredRuin);
          }
          if (outcome.riftDestroyed) {
            soundEngine.playEraHorn();
            soundEngine.playCoins();
            shakeRef.current = Math.max(shakeRef.current, 7);
            spawnFloatingText(
              outcome.riftDestroyed.col,
              outcome.riftDestroyed.row,
              `+${outcome.riftDestroyed.goldAwarded}G +${outcome.riftDestroyed.scienceAwarded}S!`,
              '#c084fc'
            );
            pushAnnouncement({
              id: nextId('news'),
              kind: outcome.riftDestroyed.crisisResolved ? 'crisis_resolved' : 'rift_sealed',
              title: outcome.riftDestroyed.crisisResolved
                ? 'Abyssal Crisis Ended!'
                : `${FACTIONS[w.playerFaction].name} Sealed a Rift!`,
              subtitle: outcome.riftDestroyed.crisisResolved
                ? `All Abyssal Rifts destroyed! (+${outcome.riftDestroyed.goldAwarded}G, +${outcome.riftDestroyed.scienceAwarded}S, +${outcome.riftDestroyed.scoreAwarded} Score)`
                : `+${outcome.riftDestroyed.goldAwarded}G, +${outcome.riftDestroyed.scienceAwarded}S, +${outcome.riftDestroyed.scoreAwarded} Score`,
              factionId: w.playerFaction,
              col: outcome.riftDestroyed.col,
              row: outcome.riftDestroyed.row,
              turn: w.turn,
            });
          }

          refreshPlayerVisibilityAndContacts(w);
          const result = pruneDeadAndCheckVictory(w);
          if (result !== 'PLAYING') {
            setPhase(result);
          }

          if (activeUnit.hp > 0) {
            setSelectedHex({ col: activeUnit.col, row: activeUnit.row });
          } else {
            setSelectedHex(null);
          }
          bumpUi();
          return;
        }
      }

      // 2. If we clicked a reachable movement hex -> Plunder Trader, Check Trespass, or Move!
      if (activeUnit) {
        const fState = w.factions[w.playerFaction];
        const { reachable: reach, zocStopKeys: stepZocStops } = getReachableHexesWithMeta(
          activeUnit,
          fState.era,
          w.grid,
          w.units,
          w.cities,
          fState.researchedTechIds,
          w.diplomacy,
          w.crisis?.portals,
          true
        );
        if (reach.has(clickedKey)) {
          attackPreviewKeyRef.current = null;
          attackPreviewTargetRef.current = null;
          setAttackPreview(null);
          const oldCol = activeUnit.col;
          const oldRow = activeUnit.row;

          const plundered = plunderTraderOnHex(w, activeUnit, coord.col, coord.row);
          if (plundered) {
            startMoveAnim(activeUnit.id, oldCol, oldRow, coord.col, coord.row);
            soundEngine.playCoins();
            spawnFloatingText(
              coord.col,
              coord.row,
              `+${plundered.goldAwarded}G PLUNDERED!`,
              '#facc15'
            );
            refreshPlayerVisibilityAndContacts(w);
            const res = pruneDeadAndCheckVictory(w);
            if (res !== 'PLAYING') {
              setPhase(res);
            }
            setSelectedHex({ col: coord.col, row: coord.row });
            bumpUi();
            return;
          }

          const cost = reach.get(clickedKey) ?? 1;
          const trespassTarget = isMovementTrespass(
            w.diplomacy,
            activeUnit,
            w.grid[coord.row][coord.col].owner
          );
          if (trespassTarget) {
            soundEngine.playUiClick();
            setPendingTrespassMove({
              unitId: activeUnit.id,
              toCol: coord.col,
              toRow: coord.row,
              cost,
              targetFactionId: trespassTarget,
            });
            return;
          }

          const hitZocStop = stepZocStops.has(clickedKey);
          activeUnit.col = coord.col;
          activeUnit.row = coord.row;
          const remainingMoves = hitZocStop
            ? 0
            : Math.max(0, Number((activeUnit.movesLeft - cost).toFixed(2)));
          activeUnit.movesLeft = remainingMoves < 0.1 ? 0 : remainingMoves;
          if (activeUnit.movesLeft <= 0) {
            activeUnit.hasSkipped = true;
          }
          activeUnit.isFortified = false;
          startMoveAnim(activeUnit.id, oldCol, oldRow, coord.col, coord.row);
          soundEngine.playMarch(activeUnit.slot);
          if (hitZocStop) {
            spawnFloatingText(coord.col, coord.row, 'ZONE OF CONTROL!', '#fb923c');
          }

          const campRes = clearRogueCampIfPresent(w, activeUnit);
          if (campRes?.cleared) {
            soundEngine.playCoins();
            spawnFloatingText(coord.col, coord.row, `+${campRes.goldAwarded}G CAMP CLEARED!`, '#facc15');
          }
          const ruinRes = checkAndTriggerAncientRuin(w, activeUnit);
          if (ruinRes) {
            triggerRuinCelebration(ruinRes);
          }

          refreshPlayerVisibilityAndContacts(w);
          setSelectedHex({ col: coord.col, row: coord.row });
          bumpUi();
          return;
        }
      }

      // 3. Otherwise select the clicked hex (unit or city or terrain)
      soundEngine.playUiClick();
      setBridgeModeUnitId(null);
      setSpawnModeUnitId(null);
      const clickedOwnedCity = w.cities.find(
        (c) => c.col === coord.col && c.row === coord.row && c.owner === w.playerFaction
      );
      const unitOnHex = w.units.find(
        (u) => u.hp > 0 && u.col === coord.col && u.row === coord.row
      );
      const alreadySelectedThisHex =
        selectedHexRef.current?.col === coord.col && selectedHexRef.current?.row === coord.row;
      if (clickedOwnedCity && (!unitOnHex || alreadySelectedThisHex)) {
        setCityViewCityId(clickedOwnedCity.id);
      }
      setSelectedHex(coord);
      bumpUi();
    },
    [
      isAiTurn,
      phase,
      bridgeModeUnitId,
      spawnModeUnitId,
      startMoveAnim,
      spawnCombatFx,
      spawnFloatingText,
      triggerRuinCelebration,
      refreshPlayerVisibilityAndContacts,
      pushAnnouncement,
      bumpUi,
    ]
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
    cameraTargetRef.current = null;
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
      const hex = screenToHex(e.clientX, e.clientY);
      hoveredHexRef.current = hex;

      const w = worldRef.current;
      const sel = selectedHexRef.current;
      const ov = overlayRef.current;
      if (w && sel && hex && !isAiTurn && phase === 'PLAYING' && g.maxMoveDist < 6) {
        const key = hexKey(hex.col, hex.row);
        if (
          ov.attackableUnitKeys.has(key) ||
          ov.attackableCityKeys.has(key) ||
          ov.attackableRiftKeys.has(key)
        ) {
          const activeUnit = w.units.find(
            (u) =>
              !u.isRogue &&
              u.hp > 0 &&
              u.col === sel.col &&
              u.row === sel.row &&
              u.factionId === w.playerFaction
          );
          if (activeUnit && !activeUnit.hasAttacked) {
            const preview = calculateCombatPreview(w, activeUnit, hex.col, hex.row);
            if (preview) {
              const rect = e.currentTarget.getBoundingClientRect();
              attackPreviewKeyRef.current = key;
              attackPreviewTargetRef.current = {
                coord: { col: hex.col, row: hex.row },
                preview,
              };
              setAttackPreview({
                ...preview,
                screenX: e.clientX - rect.left,
                screenY: e.clientY - rect.top,
                key,
              });
              return;
            }
          }
        }
      }
      if (attackPreviewKeyRef.current !== null) {
        attackPreviewKeyRef.current = null;
        attackPreviewTargetRef.current = null;
        setAttackPreview(null);
      }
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
    cameraTargetRef.current = null;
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
  const handleSelectTech = (techId: string) => {
    const w = worldRef.current;
    if (!w || isAiTurn) return;
    const res = setActiveTech(w, w.playerFaction, techId);
    if (res.started) {
      soundEngine.playUiClick();
      const cap = w.cities.find((c) => c.owner === w.playerFaction);
      if (res.completedImmediately) {
        soundEngine.playTechResearched();
        if (cap) {
          spawnFloatingText(cap.col, cap.row, `TECH: ${res.techName.toUpperCase()}`, '#38bdf8');
        }
        if (res.eraAdvancedTo) {
          soundEngine.playEraHorn();
          shakeRef.current = 4;
          if (cap) {
            spawnFloatingText(cap.col, cap.row, `ERA ${ERA_ROMAN[res.eraAdvancedTo]}!`, '#f2d28a');
          }
          if (res.eraAdvancedTo >= 2 && !w.factions[w.playerFaction].doctrine) {
            setResearchOpen(false);
            setDoctrineOpen(true);
          }
          if (res.eraAdvancedTo >= 4) {
            const crisisAnn = checkAndTriggerAbyssalCrisis(w);
            if (crisisAnn) {
              soundEngine.playEraHorn();
              shakeRef.current = 7;
              setCrisisBannerDismissed(false);
              pushAnnouncement(crisisAnn);
            }
          }
        }
      }
      bumpUi();
    }
  };

  const handleRushTech = (techId: string) => {
    const w = worldRef.current;
    if (!w || isAiTurn) return;
    const res = rushTechWithGold(w, w.playerFaction, techId);
    if (res.ok) {
      soundEngine.playTechResearched();
      const cap = w.cities.find((c) => c.owner === w.playerFaction);
      if (cap) {
        spawnFloatingText(cap.col, cap.row, `TECH: ${res.techName.toUpperCase()}`, '#e2be73');
      }
      if (res.eraAdvancedTo) {
        soundEngine.playEraHorn();
        shakeRef.current = 4;
        if (cap) {
          spawnFloatingText(cap.col, cap.row, `ERA ${ERA_ROMAN[res.eraAdvancedTo]}!`, '#f2d28a');
        }
        if (res.eraAdvancedTo >= 2 && !w.factions[w.playerFaction].doctrine) {
          setResearchOpen(false);
          setDoctrineOpen(true);
        }
        if (res.eraAdvancedTo >= 4) {
          const crisisAnn = checkAndTriggerAbyssalCrisis(w);
          if (crisisAnn) {
            soundEngine.playEraHorn();
            shakeRef.current = 7;
            setCrisisBannerDismissed(false);
            pushAnnouncement(crisisAnn);
          }
        }
      }
      bumpUi();
    }
  };

  const handleBuildWonder = (cityId: string, wonderId: WonderId) => {
    const w = worldRef.current;
    if (!w || isAiTurn) return;
    const city = w.cities.find((c) => c.id === cityId && c.owner === w.playerFaction);
    if (!city) return;
    const res = startWonderConstruction(w, city, wonderId);
    if (res.ok) {
      soundEngine.playUiClick();
      spawnFloatingText(city.col, city.row, 'WONDER STARTED!', '#f5d78e');
      pushAnnouncement(res.announcement);
      saveAutoCampaign(w);
      setAutoSaveMeta(getAutoSaveSummary());
      bumpUi();
    }
  };

  const handleSelectDoctrine = (doctrineId: DoctrineId) => {
    const w = worldRef.current;
    if (!w || isAiTurn) return;
    const res = selectFactionDoctrine(w, w.playerFaction, doctrineId);
    if (res.ok) {
      soundEngine.playEraHorn();
      shakeRef.current = 3;
      const docDef = DOCTRINES[doctrineId];
      const cap = w.cities.find((c) => c.owner === w.playerFaction);
      if (cap) {
        spawnFloatingText(cap.col, cap.row, docDef.name.toUpperCase(), docDef.accentHex);
      }
      setDoctrineOpen(false);
      saveAutoCampaign(w);
      setAutoSaveMeta(getAutoSaveSummary());
      bumpUi();
    }
  };

  const handleAdoptIdeology = (ideologyId: IdeologyId) => {
    const w = worldRef.current;
    if (!w || isAiTurn) return;
    const res = adoptFactionIdeology(w, w.playerFaction, ideologyId);
    if (res.ok) {
      soundEngine.playEraHorn();
      shakeRef.current = 4;
      const ideoDef = IDEOLOGIES[ideologyId];
      const cap = w.cities.find((c) => c.owner === w.playerFaction);
      if (cap) {
        spawnFloatingText(
          cap.col,
          cap.row,
          res.isFirstAdopter ? `${ideoDef.name.toUpperCase()} (+1 BONUS TENET!)` : ideoDef.name.toUpperCase(),
          ideoDef.accentHex
        );
      }
      pushAnnouncement(res.announcement);
      saveAutoCampaign(w);
      setAutoSaveMeta(getAutoSaveSummary());
      bumpUi();
    }
  };

  const handleUnlockTenet = (tenetId: string) => {
    const w = worldRef.current;
    if (!w || isAiTurn) return;
    const res = unlockIdeologyTenet(w, w.playerFaction, tenetId, true);
    if (res.ok) {
      soundEngine.playPromotion();
      const cap = w.cities.find((c) => c.owner === w.playerFaction);
      const ideo = w.factions[w.playerFaction].ideology;
      const tenetName = ideo ? IDEOLOGIES[ideo].tenets.find((t) => t.id === tenetId)?.name : undefined;
      if (cap) {
        spawnFloatingText(cap.col, cap.row, (tenetName ?? 'TENET').toUpperCase(), '#7dd3fc');
      }
      saveAutoCampaign(w);
      setAutoSaveMeta(getAutoSaveSummary());
      bumpUi();
    }
  };

  const handleBuildCourthouse = (city: CityData) => {
    const w = worldRef.current;
    if (!w || isAiTurn || city.owner !== w.playerFaction) return;
    if (buildCityCourthouse(w, city)) {
      soundEngine.playConstructionComplete();
      spawnFloatingText(city.col, city.row, 'COURTHOUSE PACIFIED!', '#fde68a');
      saveAutoCampaign(w);
      setAutoSaveMeta(getAutoSaveSummary());
      bumpUi();
    }
  };

  const handleRecruitUnit = (city: CityData, slot: UnitSlot, sourceEra: Era) => {
    const w = worldRef.current;
    if (!w || isAiTurn || city.owner !== w.playerFaction) return;
    if (slot === 'trade_ship' && !isCityCoastal(w.grid, city)) return;
    const hapNow = getFactionHappinessSummary(w, w.playerFaction);
    if (slot === 'settler' && !hapNow.canTrainSettlers) return;
    const occupied = w.units.some((u) => u.hp > 0 && u.col === city.col && u.row === city.row);
    if (occupied) return;

    const fState = w.factions[w.playerFaction];
    const bp = getEffectiveBlueprint(
      w.playerFaction,
      sourceEra,
      slot,
      fState.researchedTechIds,
      fState.doctrine,
      fState.era
    );
    if (bp.strategicResourceReq) {
      const resSummary = getFactionResourceSummary(w, w.playerFaction);
      const avail = resSummary.strategic[bp.strategicResourceReq.resource]?.available ?? 0;
      if (avail < bp.strategicResourceReq.amount) return;
    }
    const finalCost = bp.isCivilian
      ? getCityBuildingOrCivilianCost(bp.cost, city, w.tradeRoutes, fState, w.grid, hapNow)
      : getCityUnitCost(bp.cost, city, w.tradeRoutes, fState, w.grid, hapNow);
    if (fState.gold < finalCost) return;

    fState.gold -= finalCost;
    const unit = createUnitFromBlueprint(
      w.playerFaction,
      slot,
      city.col,
      city.row,
      sourceEra,
      false,
      fState.researchedTechIds,
      city,
      fState.doctrine,
      fState.era,
      false,
      fState.ideology,
      fState.ideologyTenets
    );
    w.units.push(unit);
    soundEngine.playUiClick();
    spawnFloatingText(city.col, city.row, bp.name, FACTIONS[w.playerFaction].colorGlow);
    refreshPlayerVisibilityAndContacts(w);
    setSelectedHex({ col: city.col, row: city.row });
    bumpUi();
  };

  const handleEstablishTradeRoute = (
    trader: UnitInstance,
    originCity: CityData,
    destCityId: string
  ) => {
    const w = worldRef.current;
    if (!w || isAiTurn || trader.factionId !== w.playerFaction) return;
    const route = establishTradeRoute(w, trader, originCity, destCityId);
    if (!route) return;
    soundEngine.playCoins();
    const label = route.isDomestic
      ? `+${route.foodPerTurn} FOOD +${route.productionPerTurn} PROD/T`
      : `+${route.goldPerTurn}G +${route.sciencePerTurn}S/T`;
    spawnFloatingText(originCity.col, originCity.row, label, '#facc15');
    setTradeModalUnitId(null);
    bumpUi();
  };

  const handleCancelTradeRoute = (routeId: string) => {
    const w = worldRef.current;
    if (!w || isAiTurn) return;
    if (cancelTradeRoute(w, routeId)) {
      soundEngine.playUiClick();
      bumpUi();
    }
  };

  const handleUpgradeCity = (city: CityData, type: 'gold' | 'defense') => {
    const w = worldRef.current;
    if (!w || isAiTurn || city.owner !== w.playerFaction) return;
    const fState = w.factions[w.playerFaction];
    const cost = type === 'gold' ? getCityGoldUpgradeCost(city) : getCityDefenseUpgradeCost(city);
    if (fState.gold < cost) return;

    fState.gold -= cost;
    if (type === 'gold') {
      city.goldLevel += 1;
      soundEngine.playCoins();
      spawnFloatingText(city.col, city.row, '+12 GOLD/T', '#e2be73');
    } else {
      city.defenseLevel += 1;
      city.maxHp += 25;
      city.hp = Math.min(city.maxHp, city.hp + 30);
      soundEngine.playConstructionComplete();
      spawnFloatingText(city.col, city.row, '+WALLS & +30 HP', '#34d399');
    }
    bumpUi();
  };

  const handleConstructBuilding = (city: CityData, buildingId: CityBuildingId) => {
    const w = worldRef.current;
    if (!w || isAiTurn || city.owner !== w.playerFaction) return;
    if (constructCityBuilding(w, city, buildingId)) {
      soundEngine.playConstructionComplete();
      const bDef = CITY_BUILDINGS[buildingId];
      spawnFloatingText(city.col, city.row, bDef.name.toUpperCase(), '#e2be73');
      bumpUi();
    }
  };

  const handleStartAscensionMonument = (city: CityData) => {
    const w = worldRef.current;
    if (!w || isAiTurn || city.owner !== w.playerFaction) return;
    const res = startAscensionMonument(w, w.playerFaction, city);
    if (res.ok) {
      soundEngine.playEraHorn();
      shakeRef.current = 4;
      spawnFloatingText(
        city.col,
        city.row,
        res.completedImmediately ? 'ASCENSION COMPLETE!' : 'ASCENSION MONUMENT!',
        '#38bdf8'
      );
      bumpUi();
    }
  };

  const handleToggleCitizenLock = (city: CityData, col: number, row: number) => {
    const w = worldRef.current;
    if (!w || isAiTurn || city.owner !== w.playerFaction) return;
    const res = toggleCityCitizenLock(w, city, col, row);
    if (res.ok) {
      soundEngine.playUiClick();
      bumpUi();
    }
  };

  const handleResetCitizenLocks = (city: CityData) => {
    const w = worldRef.current;
    if (!w || isAiTurn || city.owner !== w.playerFaction) return;
    resetCityCitizenLocks(w, city);
    soundEngine.playUiClick();
    bumpUi();
  };

  const handleChangeCityFocus = (city: CityData, focus: CityFocus) => {
    const w = worldRef.current;
    if (!w || isAiTurn || city.owner !== w.playerFaction) return;
    setCityFocus(w, city, focus);
    soundEngine.playUiClick();
    bumpUi();
  };

  const handleBuyCityTile = (city: CityData, col: number, row: number) => {
    const w = worldRef.current;
    if (!w || isAiTurn || city.owner !== w.playerFaction) return;
    const res = buyTileForCity(w, city, col, row);
    if (res.ok) {
      soundEngine.playCoins();
      spawnFloatingText(col, row, 'TILE CLAIMED', '#e2be73');
      refreshPlayerVisibilityAndContacts(w);
      bumpUi();
    }
  };

  const handleFortifyUnit = (unit: UnitInstance) => {
    const w = worldRef.current;
    if (!w || isAiTurn || unit.isRogue || unit.factionId !== w.playerFaction) return;
    setBridgeModeUnitId(null);
    setSpawnModeUnitId(null);
    unit.movesLeft = 0;
    unit.hasAttacked = true;
    unit.hasSkipped = true;
    unit.isFortified = true;
    const before = unit.hp;
    unit.hp = Math.min(unit.maxHp, unit.hp + 15);
    const healed = unit.hp - before;
    soundEngine.playUiClick();
    spawnFloatingText(unit.col, unit.row, healed > 0 ? `+${healed} HP` : 'FORTIFIED', '#34d399');
    bumpUi();
  };

  const handlePromoteUnit = (unit: UnitInstance, promoId: PromotionId) => {
    const w = worldRef.current;
    if (!w || isAiTurn || unit.isRogue || unit.factionId !== w.playerFaction) return;
    if (applyUnitPromotion(w, unit, promoId)) {
      if (promoId === 'pathfinder' && unit.movesLeft >= 0.1) {
        setSkippedUnitIds((prev) => {
          if (!prev.has(unit.id)) return prev;
          const next = new Set(prev);
          next.delete(unit.id);
          return next;
        });
      }
      soundEngine.playPromotion();
      spawnFloatingText(unit.col, unit.row, 'PROMOTED! +30 HP', '#f5d78e');
      bumpUi();
    }
  };

  const handleUpgradeUnit = (unit: UnitInstance) => {
    const w = worldRef.current;
    if (!w || isAiTurn || unit.isRogue || unit.factionId !== w.playerFaction) return;
    const res = upgradeUnitToNextEra(w, unit);
    if (res.ok) {
      soundEngine.playPromotion();
      spawnFloatingText(
        unit.col,
        unit.row,
        `UPGRADED: ${(res.newName ?? 'UNIT').toUpperCase()}`,
        '#38bdf8'
      );
      bumpUi();
    }
  };

  const handleFoundCity = (unit: UnitInstance) => {
    const w = worldRef.current;
    if (!w || isAiTurn || unit.factionId !== w.playerFaction) return;
    const newCity = foundCityWithSettler(w, unit);
    if (!newCity) return;
    pruneDeadAndCheckVictory(w);
    setBridgeModeUnitId(null);
    setSpawnModeUnitId(null);
    soundEngine.playCityCapture();
    spawnFloatingText(newCity.col, newCity.row, `FOUNDED: ${newCity.name.toUpperCase()}!`, '#f5d78e');
    refreshPlayerVisibilityAndContacts(w);
    setSelectedHex({ col: newCity.col, row: newCity.row });
    bumpUi();
  };

  const handleBuildImprovement = (unit: UnitInstance) => {
    const w = worldRef.current;
    if (!w || isAiTurn || unit.factionId !== w.playerFaction) return;
    const res = buildTileImprovement(w, unit);
    if (!res.ok || !res.type) return;
    setBridgeModeUnitId(null);
    setSpawnModeUnitId(null);
    soundEngine.playConstructionComplete();
    if (res.type === 'farm') {
      spawnFloatingText(unit.col, unit.row, '+3 FOOD +1G', '#6ee7b7');
    } else if (res.type === 'mine') {
      spawnFloatingText(unit.col, unit.row, '+4 GOLD', '#facc15');
    } else if (res.type === 'mana_shrine') {
      spawnFloatingText(unit.col, unit.row, '+3 SCI +1G', '#38bdf8');
    }
    if (res.consumedBuilder) {
      pruneDeadAndCheckVictory(w);
    }
    bumpUi();
  };

  const handleBuildRoad = (unit: UnitInstance) => {
    const w = worldRef.current;
    if (!w || isAiTurn || unit.factionId !== w.playerFaction) return;
    if (!buildRoadWithBuilder(w, unit)) return;
    setBridgeModeUnitId(null);
    setSpawnModeUnitId(null);
    soundEngine.playConstructionComplete();
    spawnFloatingText(unit.col, unit.row, 'ROAD BUILT', '#d6b472');
    bumpUi();
  };

  const handleConfirmTrespass = () => {
    const w = worldRef.current;
    const pending = pendingTrespassMove;
    setPendingTrespassMove(null);
    if (!w || !pending) return;
    const unit = w.units.find(
      (u) => u.id === pending.unitId && u.hp > 0 && u.factionId === w.playerFaction
    );
    if (!unit) return;

    const trespassRes = commitBorderTrespass(w, w.playerFaction, pending.targetFactionId);
    if (trespassRes.warDeclared) {
      soundEngine.playWarDeclaration();
      shakeRef.current = Math.max(shakeRef.current, 4);
      spawnFloatingText(
        pending.toCol,
        pending.toRow,
        `WAR: ${FACTIONS[pending.targetFactionId].name.toUpperCase()}`,
        '#f87171'
      );
    }

    const oldCol = unit.col;
    const oldRow = unit.row;
    unit.col = pending.toCol;
    unit.row = pending.toRow;
    const remainingMoves = Math.max(0, Number((unit.movesLeft - pending.cost).toFixed(2)));
    unit.movesLeft = remainingMoves < 0.1 ? 0 : remainingMoves;
    if (unit.movesLeft <= 0) {
      unit.hasSkipped = true;
    }
    unit.isFortified = false;
    startMoveAnim(unit.id, oldCol, oldRow, pending.toCol, pending.toRow);
    soundEngine.playMarch(unit.slot);

    const campRes = clearRogueCampIfPresent(w, unit);
    if (campRes?.cleared) {
      soundEngine.playCoins();
      spawnFloatingText(pending.toCol, pending.toRow, `+${campRes.goldAwarded}G CAMP CLEARED!`, '#facc15');
    }
    const ruinRes = checkAndTriggerAncientRuin(w, unit);
    if (ruinRes) {
      triggerRuinCelebration(ruinRes);
    }

    refreshPlayerVisibilityAndContacts(w);
    setSelectedHex({ col: pending.toCol, row: pending.toRow });
    bumpUi();
  };

  const handleFirstContactWar = (fid: FactionId) => {
    const w = worldRef.current;
    if (!w) return;
    declareWarBetween(w, w.playerFaction, fid);
    soundEngine.playWarDeclaration();
    const cap = w.cities.find((c) => c.owner === w.playerFaction);
    if (cap) {
      spawnFloatingText(cap.col, cap.row, `WAR: ${FACTIONS[fid].name.toUpperCase()}`, '#f87171');
    }
    setFirstContactQueue((prev) => prev.filter((id) => id !== fid));
    bumpUi();
  };

  const handleFirstContactPeace = (fid: FactionId) => {
    const w = worldRef.current;
    if (!w) return;
    const bonus = greetInPeace(w, w.playerFaction, fid);
    soundEngine.playCoins();
    const cap = w.cities.find((c) => c.owner === w.playerFaction);
    if (cap) {
      spawnFloatingText(cap.col, cap.row, `PEACE TREATY +${bonus}G`, '#34d399');
    }
    setFirstContactQueue((prev) => prev.filter((id) => id !== fid));
    bumpUi();
  };

  const handleDeclareWar = (targetId: FactionId) => {
    const w = worldRef.current;
    if (!w || isAiTurn) return;
    if (declareWarBetween(w, w.playerFaction, targetId)) {
      soundEngine.playWarDeclaration();
      setDiplomacyFeedback(`War declared on ${FACTIONS[targetId].name}!`);
      const cap = w.cities.find((c) => c.owner === w.playerFaction);
      if (cap) {
        spawnFloatingText(cap.col, cap.row, 'WAR DECLARED!', '#f87171');
      }
      bumpUi();
    }
  };

  const handleOfferPeace = (targetId: FactionId) => {
    const w = worldRef.current;
    if (!w || isAiTurn) return;
    const res = offerPeaceTreaty(w, w.playerFaction, targetId);
    if (res.accepted) {
      soundEngine.playUiClick();
      setDiplomacyFeedback(
        res.tributePaid > 0
          ? `Peace treaty signed with ${FACTIONS[targetId].name} (${res.tributePaid}G tribute).`
          : `Peace treaty signed with ${FACTIONS[targetId].name}.`
      );
      const cap = w.cities.find((c) => c.owner === w.playerFaction);
      if (cap) {
        spawnFloatingText(cap.col, cap.row, 'PEACE SIGNED', '#34d399');
      }
      bumpUi();
    } else {
      soundEngine.playUiClick();
      setDiplomacyFeedback(res.reason ?? `${FACTIONS[targetId].name} refused peace.`);
    }
  };

  const handleToggleOpenBorders = (targetId: FactionId) => {
    const w = worldRef.current;
    if (!w || isAiTurn) return;
    const nowOpen = toggleOpenBordersBetween(w, w.playerFaction, targetId);
    soundEngine.playUiClick();
    setDiplomacyFeedback(
      nowOpen
        ? `Open Borders agreed with ${FACTIONS[targetId].name}.`
        : `Open Borders closed with ${FACTIONS[targetId].name}.`
    );
    bumpUi();
  };

  const handleDenounce = (targetId: FactionId) => {
    const w = worldRef.current;
    if (!w || isAiTurn) return;
    const res = denounceFaction(w, w.playerFaction, targetId);
    if (res.ok) {
      soundEngine.playWarDeclaration();
      setDiplomacyFeedback(
        res.cancelledRoutes > 0
          ? `Denounced ${FACTIONS[targetId].name}! Severed ${res.cancelledRoutes} trade route(s).`
          : `Publicly denounced ${FACTIONS[targetId].name}! (-25 Relations)`
      );
      const cap = w.cities.find((c) => c.owner === w.playerFaction);
      if (cap) {
        spawnFloatingText(cap.col, cap.row, `DENOUNCED ${FACTIONS[targetId].name.toUpperCase()}`, '#fb923c');
      }
      bumpUi();
    }
  };

  const handleCycleReadyUnit = () => {
    const w = worldRef.current;
    if (!w) return;
    const ready = w.units.filter(
      (u) => isUnitIdle(u, w.playerFaction) && !skippedUnitIds.has(u.id)
    );
    const pool =
      ready.length > 0
        ? ready
        : w.units.filter(
            (u) =>
              !u.isRogue &&
              u.factionId === w.playerFaction &&
              u.hp > 0 &&
              !u.rooted &&
              u.movesLeft >= 0.1 &&
              !u.isFortified
          );
    if (pool.length === 0) return;

    const curIdx = selectedUnit ? pool.findIndex((u) => u.id === selectedUnit.id) : -1;
    const next = pool[(curIdx + 1) % pool.length];
    soundEngine.playUiClick();
    setBridgeModeUnitId(null);
    setSpawnModeUnitId(null);
    setSelectedHex({ col: next.col, row: next.row });
    smoothPanToHex(next.col, next.row);
    bumpUi();
  };

  const handleSkipUnit = (unit: UnitInstance) => {
    const w = worldRef.current;
    if (!w || isAiTurn || phase !== 'PLAYING' || unit.isRogue || unit.factionId !== w.playerFaction) {
      return;
    }
    soundEngine.playUiClick();
    unit.hasSkipped = true;
    const nextSkipped = new Set(skippedUnitIds);
    nextSkipped.add(unit.id);
    setSkippedUnitIds(nextSkipped);

    const nextRemaining = w.units.filter(
      (u) => u.id !== unit.id && isUnitIdle(u, w.playerFaction) && !nextSkipped.has(u.id)
    );
    if (nextRemaining.length > 0) {
      const nextFocus = nextRemaining[0];
      setBridgeModeUnitId(null);
      setSpawnModeUnitId(null);
      setSelectedHex({ col: nextFocus.col, row: nextFocus.row });
      smoothPanToHex(nextFocus.col, nextFocus.row);
    }
    bumpUi();
  };

  // End Turn & Sequential AI Playback
  const handleEndTurn = () => {
    const w = worldRef.current;
    if (!w || isAiTurn || phase !== 'PLAYING') return;

    soundEngine.playEndTurn();
    setBridgeModeUnitId(null);
    setSpawnModeUnitId(null);
    setIsAiTurn(true);
    setSelectedHex(null);
    endFactionTurn(w, w.playerFaction);

    const playerTurnEndResult = pruneDeadAndCheckVictory(w);
    if (playerTurnEndResult !== 'PLAYING') {
      setIsAiTurn(false);
      setActiveAiName(null);
      setPhase(playerTurnEndResult);
      bumpUi();
      return;
    }

    aiDisplayPosRef.current.clear();
    aiHiddenUnitIdsRef.current.clear();
    for (const u of w.units) {
      if (u.hp > 0) {
        aiDisplayPosRef.current.set(u.id, { col: u.col, row: u.row });
      }
    }

    const wasDiscovered = new Map<FactionId, boolean>();
    for (const aiId of w.aiFactions) {
      wasDiscovered.set(aiId, getRelation(w, w.playerFaction, aiId).discovered);
    }

    const aiQueue: { aiId: FactionId; events: AiEvent[] }[] = [];
    for (const aiId of w.aiFactions) {
      if (!w.factions[aiId].isEliminated) {
        const evs = executeAiFactionTurn(w, aiId);
        for (const ev of evs) {
          if ((ev.type === 'recruit' || ev.type === 'spawn') && ev.unit) {
            aiHiddenUnitIdsRef.current.add(ev.unit.id);
          }
          if (ev.type === 'attack' && ev.outcome?.raisedMinion) {
            aiHiddenUnitIdsRef.current.add(ev.outcome.raisedMinion.id);
          }
          if (ev.type === 'attack' && ev.outcome?.spawnedSwarm) {
            aiHiddenUnitIdsRef.current.add(ev.outcome.spawnedSwarm.id);
          }
        }
        aiQueue.push({ aiId, events: evs });
      }
    }

    const rogueEvents: RogueEvent[] = executeRogueBanditsTurn(w);
    for (const rev of rogueEvents) {
      if (rev.type === 'spawn') {
        aiHiddenUnitIdsRef.current.add(rev.unit.id);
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
          const pVis = getPlayerVisibility(w);
          const isHexVis = (c: number, r: number) => pVis[r]?.[c] === 'visible';
          const playerCap = w.cities.find((c) => c.owner === w.playerFaction);

          if (ev.type === 'war_declared') {
            if (ev.targetFactionId === w.playerFaction) {
              soundEngine.playWarDeclaration();
              shakeRef.current = Math.max(shakeRef.current, 4);
              const alertCol = isHexVis(ev.toCol, ev.toRow)
                ? ev.toCol
                : playerCap?.col ?? ev.toCol;
              const alertRow = isHexVis(ev.toCol, ev.toRow)
                ? ev.toRow
                : playerCap?.row ?? ev.toRow;
              spawnFloatingText(
                alertCol,
                alertRow,
                `${FACTIONS[ev.factionId].name.toUpperCase()} DECLARED WAR!`,
                '#f87171'
              );
            } else if (isHexVis(ev.toCol, ev.toRow)) {
              spawnFloatingText(ev.toCol, ev.toRow, 'WAR DECLARED!', '#f87171');
            }
          } else if (ev.type === 'peace_signed') {
            if (ev.targetFactionId === w.playerFaction || isHexVis(ev.toCol, ev.toRow)) {
              const col = isHexVis(ev.toCol, ev.toRow)
                ? ev.toCol
                : playerCap?.col ?? ev.toCol;
              const row = isHexVis(ev.toCol, ev.toRow)
                ? ev.toRow
                : playerCap?.row ?? ev.toRow;
              spawnFloatingText(col, row, 'PEACE SIGNED', '#34d399');
            }
          } else if (ev.type === 'era') {
            if (isHexVis(ev.toCol, ev.toRow)) {
              soundEngine.playEraHorn();
              spawnFloatingText(ev.toCol, ev.toRow, `ERA ${ERA_ROMAN[w.factions[ev.factionId].era]}`, fColor);
            }
          } else if (ev.type === 'doctrine' && ev.doctrineName) {
            if (isHexVis(ev.toCol, ev.toRow)) {
              soundEngine.playUiClick();
              spawnFloatingText(ev.toCol, ev.toRow, `DOCTRINE: ${ev.doctrineName.toUpperCase()}`, fColor);
            }
          } else if (ev.type === 'ideology' && ev.ideologyName) {
            pushAnnouncement(ev.announcement);
            if (isHexVis(ev.toCol, ev.toRow)) {
              soundEngine.playEraHorn();
              spawnFloatingText(ev.toCol, ev.toRow, `IDEOLOGY: ${ev.ideologyName.toUpperCase()}`, fColor);
            }
          } else if (ev.type === 'rebel_uprising' && ev.announcement) {
            pushAnnouncement(ev.announcement);
            if (isHexVis(ev.toCol, ev.toRow)) {
              soundEngine.playWarDeclaration();
              spawnFloatingText(ev.toCol, ev.toRow, 'REBEL UPRISING!', '#f87171');
            }
          } else if (ev.type === 'research' && ev.techName) {
            if (isHexVis(ev.toCol, ev.toRow)) {
              soundEngine.playUiClick();
              spawnFloatingText(ev.toCol, ev.toRow, `TECH: ${ev.techName.toUpperCase()}`, fColor);
            }
          } else if (ev.type === 'building' && ev.buildingName) {
            if (isHexVis(ev.toCol, ev.toRow)) {
              soundEngine.playUiClick();
              spawnFloatingText(ev.toCol, ev.toRow, ev.buildingName.toUpperCase(), fColor);
            }
          } else if (ev.type === 'ascension' && ev.buildingName) {
            if (isHexVis(ev.toCol, ev.toRow)) {
              soundEngine.playEraHorn();
              spawnFloatingText(ev.toCol, ev.toRow, ev.buildingName.toUpperCase(), '#38bdf8');
            }
          } else if (ev.type === 'wonder_started' && ev.announcement) {
            pushAnnouncement(ev.announcement);
            if (isHexVis(ev.toCol, ev.toRow)) {
              soundEngine.playUiClick();
              spawnFloatingText(ev.toCol, ev.toRow, 'WONDER STARTED', '#f5d78e');
            }
          } else if (ev.type === 'wonder_completed' && ev.announcement) {
            pushAnnouncement(ev.announcement);
            soundEngine.playWonderComplete();
            if (isHexVis(ev.toCol, ev.toRow)) {
              spawnFloatingText(ev.toCol, ev.toRow, 'WONDER BUILT!', '#f5d78e');
            }
          } else if (ev.type === 'wonder_refund' && ev.announcement) {
            pushAnnouncement(ev.announcement);
            if (ev.factionId === w.playerFaction) {
              soundEngine.playCoins();
              spawnFloatingText(ev.toCol, ev.toRow, '+50% WONDER REFUND', '#facc15');
            }
          } else if (ev.type === 'denounce' && ev.announcement) {
            pushAnnouncement(ev.announcement);
            if (ev.targetFactionId === w.playerFaction) {
              soundEngine.playWarDeclaration();
              const alertCol = playerCap?.col ?? ev.toCol;
              const alertRow = playerCap?.row ?? ev.toRow;
              spawnFloatingText(
                alertCol,
                alertRow,
                `${FACTIONS[ev.factionId].name.toUpperCase()} DENOUNCED YOU!`,
                '#fb923c'
              );
            } else if (isHexVis(ev.toCol, ev.toRow)) {
              soundEngine.playUiClick();
              spawnFloatingText(ev.toCol, ev.toRow, 'DENOUNCED!', '#fb923c');
            }
          } else if (ev.type === 'coalition' && ev.announcement) {
            pushAnnouncement(ev.announcement);
            soundEngine.playUiClick();
            if (isHexVis(ev.toCol, ev.toRow)) {
              spawnFloatingText(ev.toCol, ev.toRow, 'COALITION PACT!', '#38bdf8');
            }
          } else if (ev.type === 'upgrade') {
            if (isHexVis(ev.toCol, ev.toRow)) {
              soundEngine.playPromotion();
              spawnFloatingText(
                ev.toCol,
                ev.toRow,
                `UPGRADED: ${(ev.unitName ?? 'UNIT').toUpperCase()}`,
                '#38bdf8'
              );
            }
          } else if (ev.type === 'recruit' && ev.unit) {
            aiHiddenUnitIdsRef.current.delete(ev.unit.id);
            aiDisplayPosRef.current.set(ev.unit.id, { col: ev.toCol, row: ev.toRow });
            if (isHexVis(ev.toCol, ev.toRow)) {
              spawnFloatingText(ev.toCol, ev.toRow, 'RECRUITED', fColor);
            }
          } else if (ev.type === 'spawn' && ev.unit) {
            aiHiddenUnitIdsRef.current.delete(ev.unit.id);
            aiDisplayPosRef.current.set(ev.unit.id, { col: ev.toCol, row: ev.toRow });
            if (isHexVis(ev.toCol, ev.toRow)) {
              soundEngine.playUiClick();
              spawnFloatingText(
                ev.toCol,
                ev.toRow,
                ev.unit.isRebel ? 'REBEL INSURGENT!' : 'BROODLING!',
                ev.unit.isRebel ? '#f87171' : '#c084fc'
              );
            }
          } else if (ev.type === 'move' && ev.unit && ev.fromCol !== undefined && ev.fromRow !== undefined) {
            aiDisplayPosRef.current.set(ev.unit.id, { col: ev.toCol, row: ev.toRow });
            if (isHexVis(ev.fromCol, ev.fromRow) || isHexVis(ev.toCol, ev.toRow)) {
              startMoveAnim(ev.unit.id, ev.fromCol, ev.fromRow, ev.toCol, ev.toRow);
              soundEngine.playMarch(ev.unit.slot);
            }
          } else if (ev.type === 'capture') {
            if (isHexVis(ev.toCol, ev.toRow)) {
              soundEngine.playCityCapture();
              spawnFloatingText(ev.toCol, ev.toRow, 'CAPTURED!', fColor);
            }
          } else if (ev.type === 'found_city') {
            if (isHexVis(ev.toCol, ev.toRow)) {
              soundEngine.playCityCapture();
              spawnFloatingText(
                ev.toCol,
                ev.toRow,
                `FOUNDED: ${(ev.cityName ?? 'CITY').toUpperCase()}`,
                fColor
              );
            }
          } else if (ev.type === 'improve') {
            if (isHexVis(ev.toCol, ev.toRow)) {
              soundEngine.playUiClick();
              const label =
                ev.improvementType === 'mine'
                  ? 'MINE BUILT'
                  : ev.improvementType === 'mana_shrine'
                  ? 'SHRINE BUILT'
                  : 'FARM BUILT';
              spawnFloatingText(ev.toCol, ev.toRow, label, fColor);
            }
          } else if (ev.type === 'growth') {
            if (isHexVis(ev.toCol, ev.toRow)) {
              spawnFloatingText(ev.toCol, ev.toRow, 'POP +1!', '#6ee7b7');
            }
          } else if (ev.type === 'trade_route') {
            if (ev.unit) {
              aiHiddenUnitIdsRef.current.delete(ev.unit.id);
              aiDisplayPosRef.current.set(ev.unit.id, { col: ev.toCol, row: ev.toRow });
            }
            if (isHexVis(ev.toCol, ev.toRow)) {
              soundEngine.playCoins();
              spawnFloatingText(
                ev.toCol,
                ev.toRow,
                `TRADE -> ${(ev.destCityName ?? 'CITY').toUpperCase()}`,
                '#facc15'
              );
            }
          } else if (ev.type === 'plunder') {
            if (ev.unit && ev.fromCol !== undefined && ev.fromRow !== undefined) {
              aiDisplayPosRef.current.set(ev.unit.id, { col: ev.toCol, row: ev.toRow });
              if (isHexVis(ev.fromCol, ev.fromRow) || isHexVis(ev.toCol, ev.toRow)) {
                startMoveAnim(ev.unit.id, ev.fromCol, ev.fromRow, ev.toCol, ev.toRow);
              }
            }
            if (isHexVis(ev.toCol, ev.toRow)) {
              soundEngine.playCoins();
              spawnFloatingText(
                ev.toCol,
                ev.toRow,
                `+${ev.goldAwarded ?? 50}G PLUNDERED!`,
                '#fbbf24'
              );
            }
          } else if (ev.type === 'attack' && ev.unit && ev.outcome) {
            const fState = w.factions[ev.factionId];
            const bp = getUnitBlueprintForUnit(
              ev.unit,
              fState.era,
              fState.researchedTechIds,
              fState.doctrine,
              fState.era
            );
            const fromCol = ev.fromCol ?? ev.unit.col;
            const fromRow = ev.fromRow ?? ev.unit.row;
            const visibleBattle = isHexVis(fromCol, fromRow) || isHexVis(ev.toCol, ev.toRow);

            if (
              ev.afterCol !== undefined &&
              ev.afterRow !== undefined &&
              (ev.afterCol !== fromCol || ev.afterRow !== fromRow)
            ) {
              aiDisplayPosRef.current.set(ev.unit.id, { col: ev.afterCol, row: ev.afterRow });
              if (visibleBattle || isHexVis(ev.afterCol, ev.afterRow)) {
                startMoveAnim(ev.unit.id, fromCol, fromRow, ev.afterCol, ev.afterRow);
              }
            }

            if (visibleBattle) {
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
              for (const aoe of ev.outcome.aoeHits) {
                const aoePt = hexToPixel(aoe.col, aoe.row);
                flashesRef.current.push({
                  id: nextId('flash'),
                  x: aoePt.x,
                  y: aoePt.y - 4,
                  color: '#fb923c',
                  visual: 'fire',
                  elapsed: 0,
                  duration: 320,
                });
                spawnFloatingText(aoe.col, aoe.row, `-${aoe.dmg}`, '#fb923c');
              }
              if (ev.outcome.rootedTarget) {
                spawnFloatingText(ev.toCol, ev.toRow, 'ROOTED!', '#34d399');
              }
              if (ev.outcome.counterDamage > 0) {
                spawnFloatingText(fromCol, fromRow, `-${ev.outcome.counterDamage}`, '#fb923c');
              }
              if (ev.outcome.cityCaptured) {
                soundEngine.playCityCapture();
                spawnFloatingText(ev.toCol, ev.toRow, 'CAPTURED!', fColor);
              }
            }
            if (ev.outcome.raisedMinion) {
              aiHiddenUnitIdsRef.current.delete(ev.outcome.raisedMinion.id);
              aiDisplayPosRef.current.set(ev.outcome.raisedMinion.id, {
                col: ev.outcome.raisedMinion.col,
                row: ev.outcome.raisedMinion.row,
              });
              if (visibleBattle) {
                spawnFloatingText(ev.toCol, ev.toRow, 'RAISED!', '#2dd4bf');
              }
            }
            if (ev.outcome.spawnedSwarm) {
              aiHiddenUnitIdsRef.current.delete(ev.outcome.spawnedSwarm.id);
              aiDisplayPosRef.current.set(ev.outcome.spawnedSwarm.id, {
                col: ev.outcome.spawnedSwarm.col,
                row: ev.outcome.spawnedSwarm.row,
              });
              if (visibleBattle) {
                spawnFloatingText(
                  ev.outcome.spawnedSwarm.col,
                  ev.outcome.spawnedSwarm.row,
                  'SWARM!',
                  '#c084fc'
                );
              }
            }
            if (ev.outcome.riftDestroyed) {
              soundEngine.playEraHorn();
              if (visibleBattle) {
                spawnFloatingText(
                  ev.outcome.riftDestroyed.col,
                  ev.outcome.riftDestroyed.row,
                  'RIFT SEALED!',
                  '#c084fc'
                );
              }
              pushAnnouncement({
                id: nextId('news'),
                kind: ev.outcome.riftDestroyed.crisisResolved ? 'crisis_resolved' : 'rift_sealed',
                title: ev.outcome.riftDestroyed.crisisResolved
                  ? 'Abyssal Crisis Ended!'
                  : `${FACTIONS[ev.factionId].name} Sealed a Rift!`,
                subtitle: ev.outcome.riftDestroyed.crisisResolved
                  ? 'All Abyssal Rifts have been destroyed across Thalmorin.'
                  : `${FACTIONS[ev.factionId].name} claimed +${ev.outcome.riftDestroyed.goldAwarded}G & +${ev.outcome.riftDestroyed.scienceAwarded}S.`,
                factionId: ev.factionId,
                col: ev.outcome.riftDestroyed.col,
                row: ev.outcome.riftDestroyed.row,
                turn: w.turn,
              });
            }
          }
          bumpUi();
        }, delay);
        aiTimersRef.current.push(tid);
        delay += ev.type === 'attack' ? 320 : 180;
      }
      delay += 240;
    }

    if (rogueEvents.length > 0) {
      const rogueStartTid = window.setTimeout(() => {
        setActiveAiName(
          rogueEvents.some((rev) => rev.unit.isVoid) ? 'Abyssal Rift' : 'Rogue Raiders'
        );
      }, delay);
      aiTimersRef.current.push(rogueStartTid);

      for (const rev of rogueEvents) {
        const tid = window.setTimeout(() => {
          const pVis = getPlayerVisibility(w);
          const isHexVis = (c: number, r: number) => pVis[r]?.[c] === 'visible';
          if (rev.type === 'spawn') {
            aiHiddenUnitIdsRef.current.delete(rev.unit.id);
            aiDisplayPosRef.current.set(rev.unit.id, { col: rev.toCol, row: rev.toRow });
            if (isHexVis(rev.toCol, rev.toRow)) {
              soundEngine.playEraHorn();
              spawnFloatingText(
                rev.toCol,
                rev.toRow,
                rev.unit.isVoid ? 'VOID DEMON!' : 'BANDITS!',
                rev.unit.isVoid ? '#c084fc' : '#f87171'
              );
            }
          } else if (rev.type === 'move' && rev.fromCol !== undefined && rev.fromRow !== undefined) {
            aiDisplayPosRef.current.set(rev.unit.id, { col: rev.toCol, row: rev.toRow });
            if (isHexVis(rev.fromCol, rev.fromRow) || isHexVis(rev.toCol, rev.toRow)) {
              startMoveAnim(rev.unit.id, rev.fromCol, rev.fromRow, rev.toCol, rev.toRow);
              soundEngine.playMarch(rev.unit.slot);
            }
          } else if (rev.type === 'plunder' && rev.fromCol !== undefined && rev.fromRow !== undefined) {
            aiDisplayPosRef.current.set(rev.unit.id, { col: rev.toCol, row: rev.toRow });
            if (isHexVis(rev.fromCol, rev.fromRow) || isHexVis(rev.toCol, rev.toRow)) {
              startMoveAnim(rev.unit.id, rev.fromCol, rev.fromRow, rev.toCol, rev.toRow);
              soundEngine.playCoins();
              spawnFloatingText(rev.toCol, rev.toRow, 'TRADE PLUNDERED!', '#f87171');
            }
          } else if (rev.type === 'attack' && rev.outcome) {
            const fromCol = rev.fromCol ?? rev.unit.col;
            const fromRow = rev.fromRow ?? rev.unit.row;
            const visibleBattle = isHexVis(fromCol, fromRow) || isHexVis(rev.toCol, rev.toRow);
            if (visibleBattle) {
              spawnCombatFx(
                fromCol,
                fromRow,
                rev.toCol,
                rev.toRow,
                '#f87171',
                'sword',
                rev.outcome.damageToTarget >= 25 || rev.outcome.targetKilled
              );
              spawnFloatingText(rev.toCol, rev.toRow, `-${rev.outcome.damageToTarget}`, '#f87171');
              if (rev.outcome.counterDamage > 0) {
                spawnFloatingText(fromCol, fromRow, `-${rev.outcome.counterDamage}`, '#fb923c');
              }
            }
          }
          bumpUi();
        }, delay);
        aiTimersRef.current.push(tid);
        delay += rev.type === 'attack' ? 280 : 140;
      }
      delay += 180;
    }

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
      const turnRes = startFactionTurn(w, w.playerFaction);
      const crisisAnn = checkAndTriggerAbyssalCrisis(w);
      recomputeFactionVisibility(w, w.playerFaction);
      syncAllDiscoveries(w);

      for (const ann of turnRes.wonderAnnouncements) {
        pushAnnouncement(ann);
        if (ann.kind === 'wonder_completed') {
          soundEngine.playWonderComplete();
          shakeRef.current = Math.max(shakeRef.current, 4);
          if (ann.col !== undefined && ann.row !== undefined) {
            spawnFloatingText(ann.col, ann.row, 'WONDER COMPLETE!', '#f5d78e');
          }
        } else if (ann.kind === 'wonder_refund') {
          soundEngine.playCoins();
          if (ann.col !== undefined && ann.row !== undefined) {
            spawnFloatingText(ann.col, ann.row, '50% WONDER REFUND', '#facc15');
          }
        }
      }

      for (const ann of turnRes.rebelAnnouncements) {
        pushAnnouncement(ann);
        soundEngine.playWarDeclaration();
        shakeRef.current = Math.max(shakeRef.current, 5);
        if (ann.col !== undefined && ann.row !== undefined) {
          spawnFloatingText(ann.col, ann.row, 'REBEL UPRISING!', '#f87171');
        }
      }

      if (crisisAnn) {
        soundEngine.playEraHorn();
        shakeRef.current = Math.max(shakeRef.current, 7);
        setCrisisBannerDismissed(false);
        pushAnnouncement(crisisAnn);
      }

      const newlyDiscovered: FactionId[] = [];
      for (const aiId of w.aiFactions) {
        if (!w.factions[aiId].isEliminated) {
          const rel = getRelation(w, w.playerFaction, aiId);
          if (rel.discovered && !wasDiscovered.get(aiId)) {
            newlyDiscovered.push(aiId);
          }
        }
      }
      if (newlyDiscovered.length > 0) {
        setFirstContactQueue((prev) => {
          const additions = newlyDiscovered.filter((id) => !prev.includes(id));
          return additions.length > 0 ? [...prev, ...additions] : prev;
        });
      }

      for (const hu of turnRes.healedUnits) {
        spawnFloatingText(hu.col, hu.row, '+HP', '#34d399');
      }
      for (const tm of turnRes.tradeMarches) {
        if (tm.toCol !== tm.fromCol || tm.toRow !== tm.fromRow) {
          startMoveAnim(tm.unit.id, tm.fromCol, tm.fromRow, tm.toCol, tm.toRow);
        }
        for (const rb of tm.roadsBuilt) {
          spawnFloatingText(rb.col, rb.row, 'ROAD BUILT', '#d6b472');
        }
      }
      for (const g of turnRes.grewCities) {
        spawnFloatingText(g.city.col, g.city.row, `POP ${g.city.population}!`, '#6ee7b7');
        if (g.claimedHex) {
          spawnFloatingText(g.claimedHex.col, g.claimedHex.row, 'BORDER EXPANDED', '#e2be73');
        }
      }
      const cap = w.cities.find((c) => c.owner === w.playerFaction);
      if (turnRes.goldenAgeStarted) {
        soundEngine.playEraHorn();
        shakeRef.current = Math.max(shakeRef.current, 4);
        if (cap) {
          spawnFloatingText(cap.col, cap.row, 'GOLDEN AGE! +20% GOLD & PROD', '#fbbf24');
        }
      }
      if (turnRes.ascensionCompletedNow && cap) {
        soundEngine.playEraHorn();
        shakeRef.current = 5;
        spawnFloatingText(cap.col, cap.row, 'ASCENSION COMPLETE!', '#38bdf8');
      }
      if (turnRes.completedTechName && cap) {
        soundEngine.playTechResearched();
        spawnFloatingText(cap.col, cap.row, `TECH: ${turnRes.completedTechName.toUpperCase()}`, '#38bdf8');
      }
      if (turnRes.eraAdvancedTo) {
        soundEngine.playEraHorn();
        shakeRef.current = 4;
        if (cap) {
          spawnFloatingText(cap.col, cap.row, `ERA ${ERA_ROMAN[turnRes.eraAdvancedTo]}!`, '#f2d28a');
        }
        if (turnRes.eraAdvancedTo >= 2 && !w.factions[w.playerFaction].doctrine) {
          setDoctrineOpen(true);
        }
      }

      const afterStartResult = pruneDeadAndCheckVictory(w);
      if (afterStartResult !== 'PLAYING') {
        setIsAiTurn(false);
        setActiveAiName(null);
        setPhase(afterStartResult);
        bumpUi();
        return;
      }

      saveAutoCampaign(w);
      setAutoSaveMeta(getAutoSaveSummary());

      setSkippedUnitIds(new Set());
      setDismissedProdCityIds(new Set());
      setIsAiTurn(false);
      setActiveAiName(null);
      soundEngine.playTurnStart();
      bumpUi();
    }, delay);

    aiTimersRef.current.push(finishTid);
  };

  if (phase === 'FACTION_SELECT' || !world) {
    return (
      <FactionSelect
        selectedFaction={chosenFaction}
        onSelectFaction={setChosenFaction}
        selectedDifficulty={chosenDifficulty}
        onSelectDifficulty={setChosenDifficulty}
        onStartCampaign={startCampaign}
        autoSaveMeta={autoSaveMeta}
        onContinueCampaign={handleContinueCampaign}
        mapSeed={mapSeed}
        onRegenerateSeed={() => setMapSeed(generateRandomSeedCode())}
      />
    );
  }

  const playerState = world.factions[world.playerFaction];
  const income = getFactionIncome(world, world.playerFaction);
  const happinessSummary = getFactionHappinessSummary(world, world.playerFaction);
  const resourceSummary = getFactionResourceSummary(world, world.playerFaction);
  const activeCityViewCity = cityViewCityId
    ? world.cities.find((c) => c.id === cityViewCityId && c.owner === world.playerFaction) ?? null
    : null;
  const ownedCities = world.cities.filter((c) => c.owner === world.playerFaction);
  const pendingOrderUnits = world.units.filter(
    (u) => isUnitIdle(u, world.playerFaction) && !skippedUnitIds.has(u.id)
  );
  const readyUnitsCount = pendingOrderUnits.length;

  const ideologyUnlockStatus = canFactionUnlockIdeology(playerState, ownedCities);
  const unlockedBuildings = getUnlockedBuildings(playerState);
  const techBonusesForTurn = computeTechBonuses(world.playerFaction, playerState.researchedTechIds);
  const cityNeedingProduction =
    ownedCities.find((city) => {
      if (dismissedProdCityIds.has(city.id)) return false;
      if (city.building !== null || city.activeWonder || playerState.ascensionCityId === city.id) {
        return false;
      }
      const canAffordBuilding = unlockedBuildings.some(
        (b) =>
          playerState.gold >=
          getCityBuildingOrCivilianCost(
            b.cost,
            city,
            world.tradeRoutes,
            playerState,
            world.grid,
            happinessSummary
          )
      );
      if (canAffordBuilding) return true;
      const canAffordWonder = WORLD_WONDERS.some(
        (wd) => canCityBuildWonder(world, city, wd.id).ok
      );
      if (canAffordWonder) return true;
      if (
        techBonusesForTurn.ascensionProjectUnlocked &&
        !playerState.ascensionCompleted &&
        !playerState.ascensionCityId &&
        playerState.gold >= ASCENSION_GOLD_COST
      ) {
        return true;
      }
      return false;
    }) ?? null;

  const availableTechsCount = getAvailableTechIds(playerState).length;
  const needsResearch = !playerState.activeTechId && availableTechsCount > 0;
  const needsDoctrine = playerState.era >= 2 && playerState.doctrine === null;

  let smartTurnAction: SmartTurnAction;
  if (needsResearch) {
    smartTurnAction = {
      kind: 'choose_research',
      labelTop: 'ACTION NEEDED',
      labelBottom: 'Choose Research',
      tooltip: 'Select a new technology to research before ending your turn.',
    };
  } else if (cityNeedingProduction) {
    smartTurnAction = {
      kind: 'choose_production',
      labelTop: cityNeedingProduction.name,
      labelBottom: 'Choose Production',
      tooltip: `Construct a building or Wonder in ${cityNeedingProduction.name} (or Skip).`,
      cityId: cityNeedingProduction.id,
    };
  } else if (needsDoctrine) {
    smartTurnAction = {
      kind: 'choose_doctrine',
      labelTop: `ERA ${ERA_ROMAN[playerState.era]} UNLOCKED`,
      labelBottom: 'Choose Doctrine',
      tooltip: 'Select an imperial Doctrine policy for your realm.',
    };
  } else if (pendingOrderUnits.length > 0) {
    smartTurnAction = {
      kind: 'unit_orders',
      labelTop: `${pendingOrderUnits.length} IDLE`,
      labelBottom: 'Unit Needs Orders',
      tooltip: 'Focus the next idle unit that still has remaining moves.',
      count: pendingOrderUnits.length,
      unitId: pendingOrderUnits[0].id,
    };
  } else {
    smartTurnAction = {
      kind: 'next_turn',
      labelTop: `TURN ${world.turn}`,
      labelBottom: 'Next Turn',
      tooltip: 'End your turn and resolve rival AI moves.',
    };
  }

  const handleSmartTurnAction = () => {
    if (isAiTurn || phase !== 'PLAYING') return;
    if (smartTurnAction.kind === 'choose_research') {
      soundEngine.playUiClick();
      setResearchOpen(true);
      return;
    }
    if (smartTurnAction.kind === 'choose_production' && cityNeedingProduction) {
      soundEngine.playUiClick();
      setBridgeModeUnitId(null);
      setSpawnModeUnitId(null);
      setSelectedHex({ col: cityNeedingProduction.col, row: cityNeedingProduction.row });
      smoothPanToHex(cityNeedingProduction.col, cityNeedingProduction.row);
      setForceCityPanelToken((t) => t + 1);
      bumpUi();
      return;
    }
    if (smartTurnAction.kind === 'choose_doctrine') {
      soundEngine.playUiClick();
      setDoctrineOpen(true);
      return;
    }
    if (smartTurnAction.kind === 'unit_orders' && pendingOrderUnits.length > 0) {
      const curIdx = selectedUnit
        ? pendingOrderUnits.findIndex((u) => u.id === selectedUnit.id)
        : -1;
      const target = pendingOrderUnits[(curIdx + 1) % pendingOrderUnits.length];
      soundEngine.playUiClick();
      setBridgeModeUnitId(null);
      setSpawnModeUnitId(null);
      setSelectedHex({ col: target.col, row: target.row });
      smoothPanToHex(target.col, target.row);
      bumpUi();
      return;
    }
    handleEndTurn();
  };

  const handleSkipSmartAction = () => {
    if (isAiTurn || phase !== 'PLAYING') return;
    soundEngine.playUiClick();
    if (smartTurnAction.kind === 'choose_production' && cityNeedingProduction) {
      setDismissedProdCityIds((prev) => {
        const next = new Set(prev);
        next.add(cityNeedingProduction.id);
        return next;
      });
      return;
    }
    if (smartTurnAction.kind === 'unit_orders' && pendingOrderUnits.length > 0) {
      const targetToSkip =
        selectedUnit && pendingOrderUnits.some((u) => u.id === selectedUnit.id)
          ? selectedUnit
          : pendingOrderUnits[0];
      targetToSkip.hasSkipped = true;
      const nextRemaining = pendingOrderUnits.filter((u) => u.id !== targetToSkip.id);
      setSkippedUnitIds((prev) => {
        const next = new Set(prev);
        next.add(targetToSkip.id);
        return next;
      });
      if (nextRemaining.length > 0) {
        const nextFocus = nextRemaining[0];
        setBridgeModeUnitId(null);
        setSpawnModeUnitId(null);
        setSelectedHex({ col: nextFocus.col, row: nextFocus.row });
        smoothPanToHex(nextFocus.col, nextFocus.row);
      }
      bumpUi();
    }
  };
  const activeWarsCount = world.aiFactions.filter(
    (fid) => !world.factions[fid].isEliminated && getRelation(world, world.playerFaction, fid).status === 'war'
  ).length;
  const discoveredRivalsCount = world.aiFactions.filter(
    (fid) => !world.factions[fid].isEliminated && getRelation(world, world.playerFaction, fid).discovered
  ).length;
  const wondersBuiltCount = world.wonders?.length ?? 0;
  const activeWondersCount = world.cities.filter(
    (c) => c.owner === world.playerFaction && Boolean(c.activeWonder)
  ).length;

  const crisis = world.crisis;
  const livePortals = (crisis?.portals ?? []).filter((p) => p.hp > 0);
  const showCrisisBanner = Boolean(
    crisis?.triggered && (!crisis.resolved || !crisisBannerDismissed)
  );

  const rawGarrison = selectedCity
    ? world.units.find((u) => u.hp > 0 && u.col === selectedCity.col && u.row === selectedCity.row) ??
      null
    : null;
  const garrisonedUnit =
    rawGarrison &&
    ((!rawGarrison.isRogue && rawGarrison.factionId === world.playerFaction) ||
      selectedTileVisibility === 'visible')
      ? rawGarrison
      : null;

  const canFoundCity =
    selectedUnit && !selectedUnit.isRogue && selectedUnit.factionId === world.playerFaction && !isAiTurn
      ? canSettlerFoundCity(world, selectedUnit)
      : { ok: false };
  const builderStatus =
    selectedUnit && !selectedUnit.isRogue && selectedUnit.factionId === world.playerFaction && !isAiTurn
      ? getBuilderTileImprovementStatus(world, selectedUnit)
      : { action: null };
  const canBuildRoad =
    selectedUnit && !selectedUnit.isRogue && selectedUnit.factionId === world.playerFaction && !isAiTurn
      ? canBuilderBuildRoad(world, selectedUnit)
      : { ok: false };
  const unitUpgradeInfo =
    selectedUnit && !selectedUnit.isRogue && selectedUnit.factionId === world.playerFaction && !isAiTurn
      ? getUnitUpgradeInfo(world, selectedUnit)
      : null;

  const activeFirstContact =
    phase === 'PLAYING' && !isAiTurn && firstContactQueue.length > 0
      ? firstContactQueue[0]
      : null;

  return (
    <div className="h-dvh w-screen overflow-hidden flex flex-col bg-[#080a0e]">
      <TopHud
        turn={world.turn}
        seedCode={world.seedCode}
        difficulty={world.difficulty}
        playerState={playerState}
        goldIncome={income.gold}
        scienceIncome={income.science}
        happinessSummary={happinessSummary}
        resourceSummary={resourceSummary}
        activeWarsCount={activeWarsCount}
        discoveredRivalsCount={discoveredRivalsCount}
        wondersBuiltCount={wondersBuiltCount}
        activeWondersCount={activeWondersCount}
        ideologyUnlocked={ideologyUnlockStatus.unlocked}
        muted={muted}
        isAiTurn={isAiTurn}
        onToggleMute={() => {
          const next = !muted;
          soundEngine.muted = next;
          setMuted(next);
        }}
        onOpenResearch={() => {
          soundEngine.playUiClick();
          setResearchOpen(true);
        }}
        onOpenDoctrine={() => {
          soundEngine.playUiClick();
          setDoctrineInitialTab(
            playerState.doctrine !== null && ideologyUnlockStatus.unlocked ? 'ideology' : 'doctrine'
          );
          setDoctrineOpen(true);
        }}
        onOpenWonders={() => {
          soundEngine.playUiClick();
          setWondersOpen(true);
        }}
        onOpenDiplomacy={() => {
          soundEngine.playUiClick();
          setDiplomacyFeedback(null);
          setDiplomacyOpen(true);
        }}
        onOpenRankings={() => {
          soundEngine.playUiClick();
          setRankingsOpen(true);
        }}
        onOpenSaveLoad={() => {
          soundEngine.playUiClick();
          setSaveLoadOpen(true);
        }}
        onRegenerateMap={handleRegenerateMap}
        onNewCampaign={() => {
          clearAiTimers();
          setIsAiTurn(false);
          setResearchOpen(false);
          setDoctrineOpen(false);
          setWondersOpen(false);
          setDiplomacyOpen(false);
          setRankingsOpen(false);
          setSaveLoadOpen(false);
          setCityViewCityId(null);
          setDiplomacyFeedback(null);
          setFirstContactQueue([]);
          setRuinToast(null);
          setAnnouncements([]);
          setCrisisBannerDismissed(false);
          setPendingTrespassMove(null);
          setAttackPreview(null);
          setBridgeModeUnitId(null);
          setSpawnModeUnitId(null);
          setTradeModalUnitId(null);
          setAutoSaveMeta(getAutoSaveSummary());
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
              if (attackPreviewKeyRef.current !== null) {
                attackPreviewKeyRef.current = null;
                attackPreviewTargetRef.current = null;
                setAttackPreview(null);
              }
            }
          }}
          onWheel={onWheel}
          className="block w-full h-full cursor-grab active:cursor-grabbing touch-none select-none"
        />

        {/* Top-Center HUD Stack: Crisis Status Tracker, Global Announcements, & Ruin Toast */}
        {(showCrisisBanner || announcements.length > 0 || ruinToast) && (
          <div className="pointer-events-none absolute top-2.5 left-1/2 -translate-x-1/2 z-30 flex flex-col items-center gap-2 w-[min(92vw,460px)]">
            {showCrisisBanner && crisis && (
              <div
                className={`pointer-events-auto w-full iron-panel rounded-xs border-2 px-3 py-2 shadow-[0_12px_34px_rgba(0,0,0,0.88)] ${
                  crisis.resolved
                    ? 'border-[#10b981] bg-[#0d1f18]/95'
                    : 'border-[#9333ea] bg-[#160e24]/95'
                }`}
              >
                <div className="flex items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <div
                      className={`p-1.5 rounded-xs border shrink-0 ${
                        crisis.resolved
                          ? 'border-[#34d399]/60 bg-[#0b2b1f]'
                          : 'border-[#c084fc]/60 bg-[#2a1242]'
                      }`}
                    >
                      <Flame
                        className={`w-4 h-4 ${
                          crisis.resolved ? 'text-[#34d399]' : 'text-[#e879f9]'
                        }`}
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`font-display text-xs font-extrabold uppercase tracking-wider ${
                            crisis.resolved ? 'text-[#6ee7b7]' : 'text-[#f3e8ff]'
                          }`}
                        >
                          {crisis.resolved ? 'Abyssal Rift Sealed' : 'The Abyssal Rift'}
                        </span>
                        {!crisis.resolved ? (
                          <span className="font-mono-num text-[11px] font-bold text-[#fca5a5]">
                            {livePortals.length}/{crisis.initialCount} Rifts Active
                          </span>
                        ) : (
                          <span className="font-mono-num text-[11px] font-semibold text-[#a7f3d0]">
                            Peace Restored
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-[#d8b4fe] truncate">
                        {crisis.resolved
                          ? 'All Void portals were shattered across Thalmorin.'
                          : '+40 Common Threat diplomacy · Seal Rifts for +250G & +150S'}
                      </div>
                    </div>
                  </div>

                  {!crisis.resolved && livePortals.length > 0 ? (
                    <button
                      type="button"
                      onClick={() => {
                        const playerCap = world.cities.find((c) => c.owner === world.playerFaction);
                        const sorted = [...livePortals].sort((a, b) => {
                          if (!playerCap) return 0;
                          return hexDistance(a, playerCap) - hexDistance(b, playerCap);
                        });
                        soundEngine.playUiClick();
                        focusCameraOnHex(sorted[0].col, sorted[0].row);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xs border border-[#c084fc]/60 bg-[#281340] hover:bg-[#361a57] text-[11px] font-display font-bold uppercase tracking-wider text-[#f3e8ff] cursor-pointer shrink-0"
                    >
                      <MapPin className="w-3 h-3 text-[#e879f9]" />
                      <span>Locate Rift</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setCrisisBannerDismissed(true)}
                      aria-label="Dismiss Crisis Banner"
                      className="p-1 text-[#9ca3af] hover:text-white cursor-pointer shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            )}

            {announcements.map((ann) => {
              const isCrisis =
                ann.kind === 'crisis_erupted' ||
                ann.kind === 'rift_sealed' ||
                ann.kind === 'crisis_resolved';
              const isDenouncement = ann.kind === 'denouncement' || ann.kind === 'rebel_uprising';
              const isCoalition = ann.kind === 'coalition_formed' || ann.kind === 'ideology_adopted';
              const isRefund = ann.kind === 'wonder_refund';
              const borderClass = isCrisis
                ? 'border-[#a855f7]'
                : ann.kind === 'rebel_uprising'
                ? 'border-[#ef4444]'
                : isDenouncement || isRefund
                ? 'border-[#fb923c]'
                : isCoalition
                ? 'border-[#38bdf8]'
                : 'border-[#e2be73]';
              return (
                <div
                  key={ann.id}
                  className={`pointer-events-auto w-full iron-panel rounded-xs border ${borderClass} px-3 py-2 shadow-[0_12px_32px_rgba(0,0,0,0.85)]`}
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div
                      className={`flex items-start gap-2 min-w-0 flex-1 ${
                        ann.col !== undefined && ann.row !== undefined ? 'cursor-pointer' : ''
                      }`}
                      onClick={() => {
                        if (ann.col !== undefined && ann.row !== undefined) {
                          soundEngine.playUiClick();
                          focusCameraOnHex(ann.col, ann.row);
                        }
                      }}
                    >
                      <div className="mt-0.5 p-1 rounded-xs border border-[#594726] bg-[#141820] shrink-0">
                        {isCrisis ? (
                          <Flame className="w-3.5 h-3.5 text-[#c084fc]" />
                        ) : isDenouncement ? (
                          <AlertTriangle className="w-3.5 h-3.5 text-[#fb923c]" />
                        ) : isCoalition ? (
                          <Shield className="w-3.5 h-3.5 text-[#38bdf8]" />
                        ) : (
                          <Landmark className="w-3.5 h-3.5 text-[#e2be73]" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="font-display text-xs font-bold text-[#f5e6c4] truncate">
                          {ann.title}
                        </div>
                        <p className="text-[11px] text-[#cbd5e1] leading-snug">{ann.subtitle}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setAnnouncements((prev) => prev.filter((item) => item.id !== ann.id))
                      }
                      aria-label="Dismiss Announcement"
                      className="p-1 text-[#9ca3af] hover:text-white cursor-pointer shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}

            {/* Celebratory Ancient Ruin Discovery Toast */}
            {ruinToast && (
              <div className="pointer-events-auto w-full iron-panel rounded-xs border-2 border-[#38bdf8] px-3.5 py-2.5 shadow-[0_14px_38px_rgba(0,0,0,0.85)]">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <div className="mt-0.5 p-1.5 rounded-xs border border-[#38bdf8]/60 bg-[#0f2436] shrink-0">
                      <Sparkles className="w-4 h-4 text-[#7dd3fc]" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-display text-[10px] font-bold uppercase tracking-widest text-[#7dd3fc]">
                        Ancient Ruin Discovery
                      </div>
                      <div className="font-display text-sm font-bold text-[#f5e6c4] truncate">
                        {ruinToast.title}
                      </div>
                      <p className="text-xs text-[#d6cbb3] mt-0.5 leading-snug">
                        {ruinToast.description}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setRuinToast(null)}
                    aria-label="Dismiss Ruin Notification"
                    className="p-1 text-[#9ca3af] hover:text-white cursor-pointer shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Civ V-Style Interactive Combat Preview Tooltip */}
        {attackPreview && !isAiTurn && (
          <div
            className="pointer-events-none absolute z-30 w-[280px] iron-panel rounded-xs border border-[#c59b49] p-2.5 text-xs shadow-[0_14px_36px_rgba(0,0,0,0.92)]"
            style={{
              left: Math.min(
                Math.max(12, attackPreview.screenX + 18),
                Math.max(12, (lastCanvasSizeRef.current.width || 800) - 294)
              ),
              top: Math.min(
                Math.max(12, attackPreview.screenY - 14),
                Math.max(12, (lastCanvasSizeRef.current.height || 500) - 220)
              ),
            }}
          >
            {/* Attacker vs Defender Header */}
            <div className="flex items-start justify-between gap-2 pb-1.5 border-b border-[#4a3b20]">
              <div className="min-w-0">
                <div className="text-[10px] font-display uppercase tracking-wider text-[#e2be73] truncate">
                  {attackPreview.attackerName} → {attackPreview.targetName}
                </div>
                <div className="text-[10px] text-[#a89f8c] truncate mt-0.5">
                  {attackPreview.targetFactionName} · {attackPreview.terrainName}
                </div>
              </div>
              <span className="font-mono-num text-[10px] font-semibold text-[#fca5a5] shrink-0 text-right">
                {attackPreview.targetHp} →{' '}
                {Math.max(0, attackPreview.targetHp - attackPreview.expectedDamage)} HP
              </span>
            </div>

            {/* Deterministic Damage & Counter-Damage Breakdown */}
            <div className="grid grid-cols-2 gap-2 py-1.5 font-mono-num">
              <div className="rounded-xs border border-[#7f1d1d]/70 bg-[#1f1013] px-2 py-1">
                <div className="text-[9px] uppercase tracking-wider text-[#fca5a5]/80">
                  Expected Damage
                </div>
                <div className="flex items-center gap-1.5 text-sm font-bold text-[#f87171]">
                  <Swords className="w-3.5 h-3.5 text-[#f87171] shrink-0" />
                  <span>-{attackPreview.expectedDamage}</span>
                </div>
              </div>
              <div className="rounded-xs border border-[#7c2d12]/70 bg-[#1d140f] px-2 py-1 text-right">
                <div className="text-[9px] uppercase tracking-wider text-[#fdba74]/80">
                  Counter-Damage
                </div>
                <div className="flex items-center justify-end gap-1.5 text-sm font-bold text-[#fb923c]">
                  <Shield className="w-3.5 h-3.5 text-[#fb923c] shrink-0" />
                  <span>
                    {attackPreview.expectedCounterDamage > 0
                      ? `-${attackPreview.expectedCounterDamage}`
                      : '0 (Safe)'}
                  </span>
                </div>
              </div>
            </div>

            {/* Attacker HP Bar & Outcome Badges */}
            <div className="flex items-center justify-between gap-2 pb-1.5 text-[10px] font-mono-num text-[#cbd5e1]">
              <span>
                Your HP: {attackPreview.attackerHp} →{' '}
                <strong className={attackPreview.attackerWillDie ? 'text-[#f87171]' : 'text-[#e2e8f0]'}>
                  {Math.max(0, attackPreview.attackerHp - attackPreview.expectedCounterDamage)}
                </strong>
                /{attackPreview.attackerMaxHp}
              </span>
              {attackPreview.flankingAlliesCount > 0 && (
                <span className="text-[#6ee7b7] font-semibold">
                  Flanking +{attackPreview.flankingBonusPct}%
                </span>
              )}
            </div>

            {(attackPreview.targetWillDieOrCapture || attackPreview.attackerWillDie) && (
              <div className="flex items-center gap-1.5 pb-1.5">
                {attackPreview.targetWillDieOrCapture && (
                  <span className="px-1.5 py-0.5 rounded-xs bg-[#14532d] border border-[#34d399]/60 text-[10px] font-display font-bold uppercase text-[#a7f3d0]">
                    {attackPreview.targetType === 'city'
                      ? 'Captures City!'
                      : attackPreview.targetType === 'rift'
                      ? 'Seals Rift!'
                      : 'Lethal Strike!'}
                  </span>
                )}
                {attackPreview.attackerWillDie && (
                  <span className="px-1.5 py-0.5 rounded-xs bg-[#7f1d1d] border border-[#f87171]/60 text-[10px] font-display font-bold uppercase text-[#fecaca]">
                    Unit At Risk
                  </span>
                )}
              </div>
            )}

            {/* Active Combat Modifiers */}
            {attackPreview.modifiers.length > 0 && (
              <div className="pt-1.5 border-t border-[#3a3122] flex flex-wrap gap-1">
                {attackPreview.modifiers.map((mod, idx) => (
                  <span
                    key={`${mod.label}-${idx}`}
                    className={`px-1.5 py-0.5 rounded-xs text-[10px] font-mono-num leading-tight border ${
                      mod.kind === 'positive'
                        ? 'border-[#34d399]/50 bg-[#0d241b] text-[#6ee7b7]'
                        : mod.kind === 'negative'
                        ? 'border-[#f87171]/50 bg-[#2a1215] text-[#fca5a5]'
                        : 'border-[#594726] bg-[#161b23] text-[#e2be73]'
                    }`}
                  >
                    {mod.label} {mod.valueText}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Forged-Iron Faction Legend in top-left corner of map (collapsible on mobile) */}
        <div className="absolute top-2 left-2 sm:top-3 sm:left-3 iron-panel rounded-xs px-2.5 py-1.5 sm:px-3 sm:py-2 text-[10px] sm:text-[11px] max-w-[calc(100%-16px)] sm:pointer-events-none">
          <button
            type="button"
            onClick={() => setMobileLegendOpen((prev) => !prev)}
            className="sm:hidden flex items-center gap-1.5 font-display font-bold text-[#e2be73] tracking-wider uppercase cursor-pointer"
          >
            <span>Realms · {getDifficultyConfig(world.difficulty).name}</span>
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
              const isPlayerRow = fid === world.playerFaction;
              const rel = isPlayerRow ? null : getRelation(world, world.playerFaction, fid);
              const isUndiscovered = Boolean(rel && !rel.discovered && !fs.isEliminated);
              const isWar = Boolean(rel && rel.status === 'war' && !fs.isEliminated);
              const cityCount = world.cities.filter((c) => c.owner === fid).length;
              const unitCount = world.units.filter((u) => !u.isRogue && u.factionId === fid && u.hp > 0).length;
              return (
                <div
                  key={fid}
                  className={`flex items-center gap-1.5 sm:gap-2 ${
                    fs.isEliminated ? 'opacity-40 line-through' : isUndiscovered ? 'opacity-60' : ''
                  }`}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-xs shrink-0 border border-black/60"
                    style={{ backgroundColor: isUndiscovered ? '#475569' : fDef.color }}
                  />
                  <span className="font-display font-bold text-[#efe8d8] truncate max-w-[110px] sm:max-w-none">
                    {isUndiscovered ? 'Undiscovered' : fDef.name}
                    {fs.isPlayer ? ' (You)' : ''}
                  </span>
                  {isWar && (
                    <span className="px-1 py-0.5 rounded-xs text-[9px] font-display font-bold bg-[#7f1d1d] text-[#fecaca] leading-none">
                      WAR
                    </span>
                  )}
                  <span className="text-[#a89f8c] font-mono-num ml-auto pl-2 shrink-0">
                    {isUndiscovered
                      ? '???'
                      : `Era ${ERA_ROMAN[fs.era]} · ${cityCount}C · ${unitCount}U`}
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
        happinessSummary={happinessSummary}
        resourceSummary={resourceSummary}
        grid={world.grid}
        allCities={world.cities}
        selectedTile={selectedTile}
        selectedTileVisibility={selectedTileVisibility}
        selectedUnit={selectedUnit}
        selectedCity={selectedCity}
        garrisonedUnit={garrisonedUnit}
        factions={world.factions}
        ownedCities={ownedCities}
        tradeRoutes={world.tradeRoutes}
        wonders={world.wonders}
        rifts={world.crisis?.portals}
        originCityForTrader={
          selectedUnit && !selectedUnit.isRogue && selectedUnit.factionId === world.playerFaction && isTraderUnit(selectedUnit)
            ? getOriginCityForTrader(world, selectedUnit)
            : null
        }
        readyUnitsCount={readyUnitsCount}
        smartTurnAction={smartTurnAction}
        forceCityPanelToken={forceCityPanelToken}
        bridgeableCount={bridgeableHexesForSelected.size}
        isBridgeMode={isBridgeMode}
        spawnableCount={spawnableHexesForSelected.size}
        isSpawnMode={isSpawnMode}
        canFoundCity={canFoundCity}
        builderStatus={builderStatus}
        canBuildRoad={canBuildRoad}
        unitUpgradeInfo={unitUpgradeInfo}
        isAiTurn={isAiTurn}
        activeAiName={activeAiName}
        onRecruitUnit={handleRecruitUnit}
        onUpgradeCity={handleUpgradeCity}
        onConstructBuilding={handleConstructBuilding}
        onBuildCourthouse={handleBuildCourthouse}
        onStartAscensionMonument={handleStartAscensionMonument}
        onFortifyUnit={handleFortifyUnit}
        onPromoteUnit={handlePromoteUnit}
        onUpgradeUnit={handleUpgradeUnit}
        onFoundCity={handleFoundCity}
        onBuildImprovement={handleBuildImprovement}
        onBuildRoad={handleBuildRoad}
        onOpenTradeModal={(unit) => {
          soundEngine.playUiClick();
          setTradeModalUnitId(unit.id);
        }}
        onCancelTradeRoute={handleCancelTradeRoute}
        onToggleBridgeMode={() => {
          if (!selectedUnit) return;
          soundEngine.playUiClick();
          setSpawnModeUnitId(null);
          setBridgeModeUnitId((prev) => (prev === selectedUnit.id ? null : selectedUnit.id));
        }}
        onToggleSpawnMode={() => {
          if (!selectedUnit) return;
          soundEngine.playUiClick();
          setBridgeModeUnitId(null);
          setSpawnModeUnitId((prev) => (prev === selectedUnit.id ? null : selectedUnit.id));
        }}
        onSelectCity={(city) => {
          soundEngine.playUiClick();
          setBridgeModeUnitId(null);
          setSpawnModeUnitId(null);
          setSelectedHex({ col: city.col, row: city.row });
          smoothPanToHex(city.col, city.row);
          bumpUi();
        }}
        onOpenCityView={(city) => {
          soundEngine.playUiClick();
          setCityViewCityId(city.id);
        }}
        onOpenResearch={() => {
          soundEngine.playUiClick();
          setResearchOpen(true);
        }}
        onOpenWonders={() => {
          soundEngine.playUiClick();
          setWondersOpen(true);
        }}
        onCycleReadyUnit={handleCycleReadyUnit}
        onSkipUnit={handleSkipUnit}
        onSmartTurnAction={handleSmartTurnAction}
        onSkipSmartAction={handleSkipSmartAction}
      />

      {activeCityViewCity && (
        <CityViewModal
          city={activeCityViewCity}
          grid={world.grid}
          allCities={world.cities}
          playerFaction={world.playerFaction}
          playerState={playerState}
          tradeRoutes={world.tradeRoutes}
          wonders={world.wonders ?? []}
          happinessSummary={happinessSummary}
          resourceSummary={resourceSummary}
          isAiTurn={isAiTurn}
          onToggleCitizenLock={handleToggleCitizenLock}
          onResetCitizenLocks={handleResetCitizenLocks}
          onChangeCityFocus={handleChangeCityFocus}
          onBuyTile={handleBuyCityTile}
          onBuildWonder={handleBuildWonder}
          onBuildCourthouse={handleBuildCourthouse}
          onOpenWonders={() => {
            soundEngine.playUiClick();
            setCityViewCityId(null);
            setWondersOpen(true);
          }}
          onClose={() => setCityViewCityId(null)}
        />
      )}

      <TechTreeModal
        open={researchOpen}
        playerState={playerState}
        goldIncome={income.gold}
        scienceIncome={income.science}
        isAiTurn={isAiTurn}
        onClose={() => setResearchOpen(false)}
        onSelectTech={handleSelectTech}
        onRushTech={handleRushTech}
      />

      <DoctrineModal
        open={doctrineOpen}
        playerState={playerState}
        ownedCities={ownedCities}
        adoptedIdeologies={world.adoptedIdeologies ?? []}
        initialTab={doctrineInitialTab}
        isAiTurn={isAiTurn}
        onClose={() => setDoctrineOpen(false)}
        onSelectDoctrine={handleSelectDoctrine}
        onAdoptIdeology={handleAdoptIdeology}
        onUnlockTenet={handleUnlockTenet}
      />

      {wondersOpen && (
        <WondersModal
          world={world}
          initialCityId={selectedCity?.owner === world.playerFaction ? selectedCity.id : null}
          onBuildWonder={handleBuildWonder}
          onFocusHex={(col, row) => {
            soundEngine.playUiClick();
            focusCameraOnHex(col, row);
          }}
          onClose={() => setWondersOpen(false)}
        />
      )}

      <TradeRouteModal
        open={tradeModalUnitId !== null}
        world={world}
        trader={
          tradeModalUnitId
            ? world.units.find(
                (u) => u.id === tradeModalUnitId && u.hp > 0 && u.factionId === world.playerFaction
              ) ?? null
            : null
        }
        isAiTurn={isAiTurn}
        onClose={() => setTradeModalUnitId(null)}
        onEstablishRoute={handleEstablishTradeRoute}
        onCancelRoute={handleCancelTradeRoute}
      />

      <DiplomacyModal
        open={diplomacyOpen}
        world={world}
        isAiTurn={isAiTurn}
        feedbackMsg={diplomacyFeedback}
        onClose={() => setDiplomacyOpen(false)}
        onDeclareWar={handleDeclareWar}
        onOfferPeace={handleOfferPeace}
        onToggleOpenBorders={handleToggleOpenBorders}
        onDenounce={handleDenounce}
      />

      <VictoryProgressModal
        open={rankingsOpen}
        world={world}
        onClose={() => setRankingsOpen(false)}
      />

      <SaveLoadModal
        open={saveLoadOpen}
        world={world}
        isAiTurn={isAiTurn}
        onClose={() => setSaveLoadOpen(false)}
        onLoadWorld={loadCampaignWorld}
      />

      <FirstContactModal
        factionId={activeFirstContact}
        playerState={playerState}
        targetState={activeFirstContact ? world.factions[activeFirstContact] : undefined}
        onDeclareWar={handleFirstContactWar}
        onGreetInPeace={handleFirstContactPeace}
      />

      {pendingTrespassMove && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="trespass-modal-title"
        >
          <div className="iron-panel w-full max-w-md rounded-xs border-2 border-[#c2410c] p-5 shadow-[0_24px_64px_rgba(0,0,0,0.9)]">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-xs border border-[#ea580c]/60 bg-[#2a1409] shrink-0">
                <AlertTriangle className="w-5 h-5 text-[#fb923c]" />
              </div>
              <div className="min-w-0 flex-1">
                <h2
                  id="trespass-modal-title"
                  className="font-display text-base sm:text-lg font-extrabold tracking-wide text-[#fef3c7]"
                >
                  Border Sovereignty Warning
                </h2>
                <p className="mt-1.5 text-xs sm:text-sm text-[#d6cbb3] leading-relaxed">
                  Entering the territory of{' '}
                  <span
                    className="font-display font-bold"
                    style={{ color: FACTIONS[pendingTrespassMove.targetFactionId].colorGlow }}
                  >
                    {FACTIONS[pendingTrespassMove.targetFactionId].name}
                  </span>{' '}
                  (even friendly or allied realms) without an active Open Borders treaty violates their sovereignty!
                </p>
                <div className="mt-3 filigree-inset px-3 py-2 rounded-xs text-xs text-[#fca5a5] space-y-1">
                  <div>• Immediate <span className="font-mono-num font-bold">-40 Diplomatic Relationship</span> penalty</div>
                  <div>• Provokes an instant <span className="font-bold">Declaration of War</span></div>
                </div>
              </div>
            </div>

            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  setPendingTrespassMove(null);
                }}
                className="min-h-[38px] px-3.5 py-2 rounded-xs border border-[#594726] bg-[#141820] text-xs font-semibold text-[#e8e1d1] hover:border-[#c59b49] hover:text-white transition-colors cursor-pointer"
              >
                Hold Position
              </button>
              <button
                type="button"
                onClick={handleConfirmTrespass}
                className="inline-flex items-center gap-1.5 min-h-[38px] px-4 py-2 rounded-xs border border-[#ef4444] bg-gradient-to-b from-[#b91c1c] to-[#7f1d1d] text-xs font-display font-bold tracking-wider uppercase text-white hover:brightness-110 transition-all cursor-pointer"
              >
                <Swords className="w-3.5 h-3.5 shrink-0" />
                <span>Cross Borders (War)</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {(phase === 'VICTORY' || phase === 'DEFEAT') && (
        <VictoryModal
          outcome={phase}
          victoryResult={world.victoryResult}
          playerFaction={world.playerFaction}
          stats={{
            turns: world.turn,
            battlesWon: playerState.kills,
            citiesFounded: playerState.citiesFounded,
            citiesCaptured: playerState.citiesCaptured,
            techsUnlocked: playerState.researchedTechIds.length,
            finalScore: getFactionScoreBreakdown(world, world.playerFaction).totalScore,
            finalEra: playerState.era,
          }}
          onOneMoreTurn={() => {
            soundEngine.playUiClick();
            world.sandboxContinued = true;
            setPhase('PLAYING');
            bumpUi();
          }}
          onNewCampaign={() => {
            clearAiTimers();
            cameraTargetRef.current = null;
            setSkippedUnitIds(new Set());
            setDismissedProdCityIds(new Set());
            setMapSeed(generateRandomSeedCode());
            setPhase('FACTION_SELECT');
          }}
        />
      )}
    </div>
  );
}
