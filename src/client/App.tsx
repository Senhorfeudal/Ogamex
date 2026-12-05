import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BUILDING_DEFS,
  BUILDING_ORDER,
  computeFlightMetrics,
  computePlanetResourceFillScale,
  GALAXY_COUNT,
  SYSTEMS_PER_GALAXY,
  TECH_DEFS,
} from "../shared/ogame_catalog";
import { getOrbitalArenaGeometry } from "../shared/orbital_arena";
import type {
  BuildingId,
  FleetMissionKind,
  NpcTier,
  OgameClientSnapshot,
  RankingCategory,
  ShipId,
} from "../types";
import { audioSynth } from "./audio_synth";
import { GalaxyPlanetPopup } from "./components/GalaxyPlanetPopup";
import {
  buildSectorWidgets,
  type OrbitalMenuBuildResult,
} from "./components/OrbitalSectorWidgets";
import { OrbitalWidget } from "./components/OrbitalWidget";
import {
  computeRingSlotPosition,
  type DockTab,
  loadOrbitalLayouts,
  loadOrbitalSizes,
  NAV_TABS,
  type OrbitalWidgetLayoutMap,
  type OrbitalWidgetSizeMap,
  renderNavIcon,
  saveOrbitalLayouts,
  saveOrbitalSizes,
  type WidgetNormPos,
  type WidgetSize,
} from "./components/orbitalLayout";
import { TopOrbitalWidgets } from "./components/TopOrbitalWidgets";
import {
  type GalaxyPlanetOverlayTarget,
  type HoverTargetInfo,
  OgameVoxelEngine,
  type ViewMode,
} from "./ogame_engine";
import { useOnlineStatus, usePWAInstall } from "./usePWAInstall";

const VISITOR_STORAGE_KEY = "ogamex_visitor_token_v1";
const NAME_SAVED_STORAGE_KEY = "ogamex_name_saved_v1";
const PLANET_SPIN_STORAGE_KEY = "ogamex_planet_spin_v1";

function formatNumber(n: number): string {
  return Math.floor(n).toLocaleString("pt-BR");
}

function formatDuration(ms: number): string {
  const sec = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) return `${h}h ${String(m).padStart(2, "0")}m ${String(s).padStart(2, "0")}s`;
  if (m > 0) return `${m}m ${String(s).padStart(2, "0")}s`;
  return `${s}s`;
}

function missionLabel(m: FleetMissionKind): string {
  switch (m) {
    case "attack":
      return "Atacar";
    case "espionage":
      return "Espionar";
    case "transport":
      return "Transportar";
    case "deploy":
      return "Transferir";
    case "recycle":
      return "Reciclar";
    case "colonize":
      return "Colonizar";
    case "expedition":
      return "Expedição";
  }
}

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<OgameVoxelEngine | null>(null);
  const orbitalStageRef = useRef<HTMLDivElement | null>(null);

  const [snapshot, setSnapshot] = useState<OgameClientSnapshot | null>(null);
  const [activePlanetId, setActivePlanetId] = useState<string>("");
  const [galaxySystem, setGalaxySystem] = useState<number>(1);
  const [galaxyId, setGalaxyId] = useState<number>(1);
  const [viewMode, setViewMode] = useState<ViewMode>("planet");

  // Orbital HUD Navigation State: null = root 12 Sector widgets around planet
  const [activeMenu, setActiveMenu] = useState<DockTab | null>(null);
  const [menuPage, setMenuPage] = useState<number>(0);
  const [menuSubFilter, setMenuSubFilter] = useState<string>("all");
  const [galaxyListOpen, setGalaxyListOpen] = useState<boolean>(false);

  // Organizable Widget Positions & Sizes
  const [organizeMode, setOrganizeMode] = useState<boolean>(false);
  const [orbitalLayouts, setOrbitalLayouts] = useState<OrbitalWidgetLayoutMap>(() =>
    loadOrbitalLayouts(),
  );
  const [orbitalSizes, setOrbitalSizes] = useState<OrbitalWidgetSizeMap>(() =>
    loadOrbitalSizes(),
  );
  const [stageSize, setStageSize] = useState<{ width: number; height: number }>({
    width: typeof window !== "undefined" ? window.innerWidth : 1200,
    height: typeof window !== "undefined" ? window.innerHeight : 800,
  });

  const [hudHidden, setHudHidden] = useState<boolean>(false);
  const [muted, setMuted] = useState<boolean>(false);
  const [planetAutoSpin, setPlanetAutoSpin] = useState<boolean>(() => {
    try {
      return (
        typeof localStorage !== "undefined" && localStorage.getItem(PLANET_SPIN_STORAGE_KEY) === "1"
      );
    } catch {
      return false;
    }
  });
  const [installGuideOpen, setInstallGuideOpen] = useState<boolean>(false);
  const [nameFormHidden, setNameFormHidden] = useState<boolean>(() => {
    try {
      return (
        typeof localStorage !== "undefined" && localStorage.getItem(NAME_SAVED_STORAGE_KEY) === "1"
      );
    } catch {
      return false;
    }
  });
  const [highlightedBuilding, setHighlightedBuilding] = useState<BuildingId | null>(null);
  const [expandedCards, setExpandedCards] = useState<Record<string, boolean>>({});
  const pwa = usePWAInstall();
  const isOnline = useOnlineStatus();

  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [hoverInfo, setHoverInfo] = useState<{
    info: HoverTargetInfo;
    x: number;
    y: number;
  } | null>(null);
  const [galaxyOverlay, setGalaxyOverlay] = useState<GalaxyPlanetOverlayTarget | null>(null);
  const [toast, setToast] = useState<{ text: string; isError?: boolean } | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Forms & Planners
  const [commanderInput, setCommanderInput] = useState<string>("");
  const [planetNameInput, setPlanetNameInput] = useState<string>("");
  const [unitQuantities, setUnitQuantities] = useState<Record<string, number>>({});
  const [fleetShips, setFleetShips] = useState<Partial<Record<ShipId, number>>>({});
  const [targetGalaxy, setTargetGalaxy] = useState<number>(1);
  const [targetSystem, setTargetSystem] = useState<number>(1);
  const [targetPosition, setTargetPosition] = useState<number>(3);
  const [fleetMission, setFleetMission] = useState<FleetMissionKind>("attack");
  const [fleetSpeedPct, setFleetSpeedPct] = useState<number>(100);
  const [rankingCategory, setRankingCategory] = useState<RankingCategory>("total");
  const [npcTierFilter, setNpcTierFilter] = useState<"all" | NpcTier>("all");
  const [fleetCargo, setFleetCargo] = useState<{
    metal: number;
    crystal: number;
    deuterium: number;
  }>({ metal: 0, crystal: 0, deuterium: 0 });

  const showToast = useCallback((text: string, isError = false) => {
    setToast({ text, isError });
    if (isError) audioSynth.playAlert();
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 3600);
  }, []);

  const visitorTokenRef = useRef<string>("");
  const playerIdRef = useRef<string>("");
  const galaxySystemRef = useRef<number>(1);
  const galaxyIdRef = useRef<number>(1);
  const stageSizeRef = useRef(stageSize);
  stageSizeRef.current = stageSize;

  const fetchInFlightRef = useRef<Promise<void> | null>(null);
  const lastWsSyncMsRef = useRef<number>(0);
  const incomingAlertIdsRef = useRef<Set<string>>(new Set());
  const [connError, setConnError] = useState<string | null>(null);

  const readVisitorToken = useCallback((): string => {
    if (visitorTokenRef.current) return visitorTokenRef.current;
    try {
      if (typeof localStorage !== "undefined") {
        const stored = localStorage.getItem(VISITOR_STORAGE_KEY) || "";
        if (stored) visitorTokenRef.current = stored;
        return stored;
      }
    } catch {
      // Blocked storage in sandboxed iframe
    }
    return "";
  }, []);

  const buildHeaders = useCallback(
    (isPost = false): HeadersInit => {
      const token = readVisitorToken();
      let tz = "America/Sao_Paulo";
      try {
        tz = Intl.DateTimeFormat().resolvedOptions().timeZone || tz;
      } catch {
        // ignore
      }
      const h: Record<string, string> = { "x-meadow-tz": tz };
      if (token) h["x-meadow-visitor"] = token;
      if (isPost) {
        h["content-type"] = "application/json";
        h["x-meadow-client"] = "1";
      }
      return h;
    },
    [readVisitorToken],
  );

  const applyServerSnapshot = useCallback(
    (data: OgameClientSnapshot & { visitorToken?: string }) => {
      if (data.visitorToken) {
        visitorTokenRef.current = data.visitorToken;
        try {
          if (typeof localStorage !== "undefined") {
            localStorage.setItem(VISITOR_STORAGE_KEY, data.visitorToken);
          }
        } catch {
          // ignore
        }
      }
      if (data.player?.id) playerIdRef.current = data.player.id;
      if (data.activeSystem) {
        galaxyIdRef.current = data.activeSystem.galaxy;
        galaxySystemRef.current = data.activeSystem.system;
        setGalaxyId(data.activeSystem.galaxy);
        setGalaxySystem(data.activeSystem.system);
      }
      setConnError(null);
      setSnapshot(data);
      setNowMs(Date.now());
      setActivePlanetId((prev) => {
        if (prev && data.planets.some((p) => p.id === prev)) return prev;
        return data.planets[0]?.id ?? "";
      });
      setCommanderInput((prev) => prev || data.player.commanderName);
    },
    [],
  );

  const fetchState = useCallback(
    async (sysOverride?: number, galaxyOverride?: number): Promise<void> => {
      if (
        fetchInFlightRef.current &&
        sysOverride === undefined &&
        galaxyOverride === undefined
      ) {
        return fetchInFlightRef.current;
      }
      const run = (async () => {
        try {
          const sys = sysOverride ?? galaxySystemRef.current;
          const gal = galaxyOverride ?? galaxyIdRef.current;
          const res = await fetch(`/api/ogame/state?system=${sys}&galaxy=${gal}`, {
            headers: buildHeaders(false),
            credentials: "same-origin",
          });
          const raw = await res.text();
          let data:
            | (OgameClientSnapshot & { ok?: boolean; error?: string; visitorToken?: string })
            | null = null;
          if (raw) {
            try {
              data = JSON.parse(raw);
            } catch {
              data = null;
            }
          }
          if (!res.ok || !data?.ok) {
            setConnError(data?.error || `Servidor estelar indisponível (HTTP ${res.status}).`);
            return;
          }
          applyServerSnapshot(data);
        } catch {
          setConnError("Erro de conexão com o servidor estelar. Tentando reconectar...");
        }
      })();
      if (sysOverride === undefined && galaxyOverride === undefined) {
        fetchInFlightRef.current = run;
      }
      try {
        await run;
      } finally {
        if (fetchInFlightRef.current === run) fetchInFlightRef.current = null;
      }
    },
    [applyServerSnapshot, buildHeaders],
  );

  const postAction = useCallback(
    async (path: string, body: Record<string, unknown>, successMsg?: string) => {
      let res: Response;
      try {
        res = await fetch(path, {
          method: "POST",
          headers: buildHeaders(true),
          credentials: "same-origin",
          body: JSON.stringify({
            ...body,
            system: galaxySystemRef.current,
            galaxy: galaxyIdRef.current,
          }),
        });
      } catch {
        showToast("Erro de conexão com o servidor estelar.", true);
        return false;
      }

      let raw = "";
      try {
        raw = await res.text();
      } catch {
        showToast("Falha ao ler resposta do servidor estelar.", true);
        return false;
      }

      let data:
        | (OgameClientSnapshot & {
            ok?: boolean;
            error?: string;
            message?: string;
            visitorToken?: string;
          })
        | null = null;
      if (raw) {
        try {
          data = JSON.parse(raw);
        } catch {
          data = null;
        }
      }

      if (!res.ok || !data?.ok) {
        showToast(data?.error || `Falha no servidor (HTTP ${res.status}).`, true);
        return false;
      }

      applyServerSnapshot(data);
      const toastMsg = successMsg || data.message;
      if (toastMsg) showToast(toastMsg);
      return true;
    },
    [applyServerSnapshot, buildHeaders, showToast],
  );

  const activePlanet = useMemo(() => {
    if (!snapshot) return null;
    return snapshot.planets.find((p) => p.id === activePlanetId) ?? snapshot.planets[0] ?? null;
  }, [snapshot, activePlanetId]);

  useEffect(() => {
    if (activePlanet) setPlanetNameInput(activePlanet.name);
  }, [activePlanet?.id, activePlanet?.name]);

  useEffect(() => {
    setFleetShips({});
    setFleetCargo({ metal: 0, crystal: 0, deuterium: 0 });
  }, [activePlanetId]);

  useEffect(
    () => () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
    },
    [],
  );

  useEffect(() => {
    galaxySystemRef.current = galaxySystem;
  }, [galaxySystem]);

  useEffect(() => {
    galaxyIdRef.current = galaxyId;
  }, [galaxyId]);

  // Measure orbital stage container for responsive circular & flank positioning
  useEffect(() => {
    const stageEl = orbitalStageRef.current;
    if (!stageEl || typeof ResizeObserver === "undefined") return;
    const measure = () => {
      const r = stageEl.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        setStageSize({ width: r.width, height: r.height });
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(stageEl);
    return () => ro.disconnect();
  }, [hudHidden]);

  // Mount Three.js engine once
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;
    const engine = new OgameVoxelEngine(mount, {
      onSelectBuilding: (bId) => {
        audioSynth.playClick();
        const def = BUILDING_DEFS[bId];
        const tab: DockTab = def.category === "resource" ? "resources" : "facilities";
        const catList = BUILDING_ORDER.filter((id) => BUILDING_DEFS[id].category === def.category);
        const idx = catList.indexOf(bId);
        const cap = stageSizeRef.current.width < 820 ? 4 : 6;
        setHighlightedBuilding(bId);
        setViewMode("planet");
        setActiveMenu(tab);
        setMenuPage(idx >= 0 ? Math.floor(idx / cap) : 0);
        setOrganizeMode(false);
        engine.setViewMode("planet");
        engine.focusBuilding(bId);
      },
      onSelectGalaxySlot: (pos) => {
        if (pos === null) {
          setGalaxyOverlay(null);
          return;
        }
        audioSynth.playClick();
        setViewMode("galaxy");
        setTargetGalaxy(galaxyIdRef.current);
        setTargetSystem(galaxySystemRef.current);
        setTargetPosition(pos);
        setActiveMenu("galaxy");
        setGalaxyListOpen(false);
        engine.focusGalaxySlot(pos, galaxySystemRef.current);
      },
      onGalaxyPlanetOverlayChange: (target) => {
        setGalaxyOverlay(target);
      },
      onHoverChange: (info, x, y) => {
        setHoverInfo(info ? { info, x, y } : null);
      },
      onCameraModeChange: () => {
        // Câmera acompanha automaticamente a visão ativa
      },
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (snapshot && engineRef.current) {
      engineRef.current.applySnapshot(snapshot, activePlanet);
    }
  }, [snapshot, activePlanet]);

  useEffect(() => {
    engineRef.current?.setHudHidden(hudHidden);
  }, [hudHidden]);

  useEffect(() => {
    engineRef.current?.setPlanetAutoSpin(planetAutoSpin);
  }, [planetAutoSpin]);

  // Initial fetch + polling + WebSocket live tick sync
  useEffect(() => {
    void fetchState(galaxySystemRef.current, galaxyIdRef.current);

    const pollTimer = window.setInterval(() => {
      void fetchState();
    }, 3500);

    let ws: WebSocket | null = null;
    try {
      const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
      ws = new WebSocket(`${proto}//${window.location.host}/ws`);
      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(String(ev.data)) as {
            type?: string;
            affectedPlayerIds?: string[];
          };
          if (msg?.type === "ogame_tick") {
            const myId = playerIdRef.current;
            if (
              !Array.isArray(msg.affectedPlayerIds) ||
              !myId ||
              msg.affectedPlayerIds.includes(myId)
            ) {
              const now = Date.now();
              if (now - lastWsSyncMsRef.current >= 900) {
                lastWsSyncMsRef.current = now;
                void fetchState();
              }
            }
          }
        } catch {
          // ignore
        }
      };
    } catch {
      // HTTP polling fallback
    }

    return () => {
      window.clearInterval(pollTimer);
      if (ws) ws.close();
    };
  }, [fetchState]);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 500);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key.toLowerCase() === "h") {
        setHudHidden((prev) => !prev);
      } else if (e.key === "Escape" && activeMenu !== null) {
        setActiveMenu(null);
        setViewMode("planet");
        engineRef.current?.setViewMode("planet");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [activeMenu]);

  const liveResources = useMemo(() => {
    if (!activePlanet || !snapshot) return { metal: 0, crystal: 0, deuterium: 0 };
    const elapsedHours = Math.max(0, Math.min(120_000, nowMs - snapshot.serverTime)) / 3600000;
    return {
      metal: Math.min(
        activePlanet.rates.storageCap.metal,
        activePlanet.resources.metal + activePlanet.rates.metalPerHour * elapsedHours,
      ),
      crystal: Math.min(
        activePlanet.rates.storageCap.crystal,
        activePlanet.resources.crystal + activePlanet.rates.crystalPerHour * elapsedHours,
      ),
      deuterium: Math.min(
        activePlanet.rates.storageCap.deuterium,
        activePlanet.resources.deuterium + activePlanet.rates.deuteriumPerHour * elapsedHours,
      ),
    };
  }, [activePlanet, snapshot, nowMs]);

  const totalDarkMatterPerHour = useMemo(() => {
    if (!snapshot) return 0;
    return snapshot.planets.reduce((sum, p) => sum + (p.rates.darkMatterPerHour ?? 0), 0);
  }, [snapshot]);

  const liveDarkMatter = useMemo(() => {
    if (!snapshot) return 0;
    const elapsedHours = Math.max(0, Math.min(120_000, nowMs - snapshot.serverTime)) / 3600000;
    return snapshot.player.darkMatter + totalDarkMatterPerHour * elapsedHours;
  }, [snapshot, totalDarkMatterPerHour, nowMs]);

  const globeFillStats = useMemo(() => {
    if (!activePlanet) {
      return { totalResources: 0, totalCapacity: 30000, fillRatio: 0, globeScale: 0.78 };
    }
    return computePlanetResourceFillScale(
      liveResources,
      activePlanet.rates.storageCap,
      activePlanet.fieldsUsed,
      activePlanet.fieldsMax,
    );
  }, [activePlanet, liveResources]);

  const unreadReports = useMemo(
    () => (snapshot ? snapshot.player.reports.filter((r) => !r.read).length : 0),
    [snapshot],
  );

  useEffect(() => {
    const current = new Set((snapshot?.incomingFleets ?? []).map((f) => f.id));
    let hasNew = false;
    for (const id of current) {
      if (!incomingAlertIdsRef.current.has(id)) {
        hasNew = true;
        break;
      }
    }
    incomingAlertIdsRef.current = current;
    if (hasNew) {
      audioSynth.playAlert();
      showToast("Frota inimiga a caminho! Verifique as defesas.", true);
    }
  }, [snapshot?.incomingFleets, showToast]);

  const fleetPreviewMetrics = useMemo(() => {
    if (!activePlanet || !snapshot) {
      return { durationMs: 0, fuel: 0, cargoCap: 0, minSpeed: 0 };
    }
    return computeFlightMetrics(
      fleetShips,
      activePlanet.coords,
      {
        galaxy: targetGalaxy,
        system: targetSystem,
        position: fleetMission === "expedition" ? 16 : targetPosition,
      },
      snapshot.player.techs,
      fleetSpeedPct,
      snapshot.universeSpeed,
    );
  }, [
    activePlanet,
    snapshot,
    fleetShips,
    targetGalaxy,
    targetSystem,
    targetPosition,
    fleetMission,
    fleetSpeedPct,
  ]);

  const handleSwitchView = useCallback((mode: ViewMode) => {
    setViewMode(mode);
    if (mode === "planet") setGalaxyOverlay(null);
    engineRef.current?.setViewMode(mode);
  }, []);

  const handleSwitchSystem = (sys: number, galaxyOverride?: number) => {
    const cleanGal = Math.max(1, Math.min(GALAXY_COUNT, galaxyOverride ?? galaxyId));
    const clean = Math.max(1, Math.min(SYSTEMS_PER_GALAXY, sys));
    galaxyIdRef.current = cleanGal;
    galaxySystemRef.current = clean;
    setGalaxyId(cleanGal);
    setGalaxySystem(clean);
    void fetchState(clean, cleanGal);
  };

  const handleSwitchGalaxy = (gal: number) => {
    const cleanGal = Math.max(1, Math.min(GALAXY_COUNT, gal));
    galaxyIdRef.current = cleanGal;
    setGalaxyId(cleanGal);
    void fetchState(galaxySystemRef.current, cleanGal);
  };

  const handleSelectSector = (tabId: DockTab) => {
    audioSynth.playClick();
    setMenuPage(0);
    setMenuSubFilter("all");
    setExpandedCards({});
    engineRef.current?.clear3DPreview();
    if (tabId === "galaxy") {
      setActiveMenu("galaxy");
      setGalaxyListOpen(false);
      setOrganizeMode(false);
      handleSwitchView("galaxy");
      return;
    }
    setActiveMenu(tabId);
    if (tabId === "fleet") {
      if (targetSystem !== galaxySystem) handleSwitchSystem(targetSystem);
      handleSwitchView("galaxy");
      engineRef.current?.focusGalaxySlot(
        fleetMission === "expedition" ? 16 : targetPosition,
        targetSystem,
      );
    } else {
      handleSwitchView("planet");
    }
  };

  const handleSelectResource = (
    resourceKey: "metal" | "crystal" | "deuterium" | "dark_matter" | "energy" | "space",
  ) => {
    audioSynth.playClick();
    setActiveMenu("resources");
    setMenuSubFilter(resourceKey);
    setMenuPage(0);
    setExpandedCards({});
    engineRef.current?.clear3DPreview();
    handleSwitchView("planet");
  };

  const handleBackToSectors = () => {
    audioSynth.playClick();
    setActiveMenu(null);
    setGalaxyListOpen(false);
    setExpandedCards({});
    engineRef.current?.clear3DPreview();
    handleSwitchView("planet");
  };

  const handleToggleCardExpand = useCallback((cardKey: string) => {
    setExpandedCards((prev) => {
      const nextExpanded = !prev[cardKey];
      if (nextExpanded) {
        audioSynth.playExpand();
      } else {
        audioSynth.playCollapse();
      }
      return { ...prev, [cardKey]: nextExpanded };
    });
  }, []);

  const handleQuickMissionFromGalaxy = (pos: number, mission: FleetMissionKind) => {
    if (!activePlanet) return;
    audioSynth.playClick();
    const galaxy = galaxyId;
    setTargetGalaxy(galaxy);
    setTargetSystem(galaxySystem);
    setTargetPosition(pos);
    setFleetMission(mission);
    handleSwitchView("galaxy");
    engineRef.current?.focusGalaxySlot(pos, galaxySystem);

    if (mission === "espionage" && (activePlanet.ships.espionage_probe ?? 0) >= 1) {
      void postAction(
        "/api/ogame/fleet",
        {
          planetId: activePlanet.id,
          targetCoords: { galaxy, system: galaxySystem, position: pos },
          mission: "espionage",
          ships: { espionage_probe: 1 },
          cargo: { metal: 0, crystal: 0, deuterium: 0 },
          speedPct: 100,
        },
        `Sonda de espionagem enviada para [${galaxy}:${galaxySystem}:${pos}]!`,
      ).then((ok) => {
        if (ok) audioSynth.playFleetLaunch();
      });
      return;
    }

    setActiveMenu("fleet");
    setMenuPage(0);
  };

  // Layout Helpers
  const layoutContextKey = activeMenu ?? "hub";
  const hasCustomChrome = Boolean(
    (orbitalLayouts.chrome && Object.keys(orbitalLayouts.chrome).length > 0) ||
      (orbitalSizes.chrome && Object.keys(orbitalSizes.chrome).length > 0),
  );
  const hasCustomMenu = Boolean(
    (orbitalLayouts[layoutContextKey] &&
      Object.keys(orbitalLayouts[layoutContextKey]).length > 0) ||
      (orbitalSizes[layoutContextKey] && Object.keys(orbitalSizes[layoutContextKey]).length > 0),
  );
  const hasCustomLayoutForContext = hasCustomChrome || hasCustomMenu;

  const handleMoveWidgetInContext = useCallback(
    (ctxKey: string, widgetKey: string, nextPos: WidgetNormPos) => {
      setOrbitalLayouts((prev) => {
        const next: OrbitalWidgetLayoutMap = {
          ...prev,
          [ctxKey]: {
            ...(prev[ctxKey] ?? {}),
            [widgetKey]: nextPos,
          },
        };
        saveOrbitalLayouts(next);
        return next;
      });
    },
    [],
  );

  const handleResizeWidgetInContext = useCallback(
    (ctxKey: string, widgetKey: string, nextSize: WidgetSize, nextPos: WidgetNormPos) => {
      setOrbitalSizes((prev) => {
        const next: OrbitalWidgetSizeMap = {
          ...prev,
          [ctxKey]: {
            ...(prev[ctxKey] ?? {}),
            [widgetKey]: nextSize,
          },
        };
        saveOrbitalSizes(next);
        return next;
      });
      setOrbitalLayouts((prev) => {
        const next: OrbitalWidgetLayoutMap = {
          ...prev,
          [ctxKey]: {
            ...(prev[ctxKey] ?? {}),
            [widgetKey]: nextPos,
          },
        };
        saveOrbitalLayouts(next);
        return next;
      });
    },
    [],
  );

  const handleMoveWidget = useCallback(
    (widgetKey: string, nextPos: WidgetNormPos) => {
      handleMoveWidgetInContext(layoutContextKey, widgetKey, nextPos);
    },
    [handleMoveWidgetInContext, layoutContextKey],
  );

  const handleResizeWidget = useCallback(
    (widgetKey: string, nextSize: WidgetSize, nextPos: WidgetNormPos) => {
      handleResizeWidgetInContext(layoutContextKey, widgetKey, nextSize, nextPos);
    },
    [handleResizeWidgetInContext, layoutContextKey],
  );

  const handleMoveTopWidget = useCallback(
    (widgetKey: string, nextPos: WidgetNormPos) => {
      handleMoveWidgetInContext("chrome", widgetKey, nextPos);
    },
    [handleMoveWidgetInContext],
  );

  const handleResizeTopWidget = useCallback(
    (widgetKey: string, nextSize: WidgetSize, nextPos: WidgetNormPos) => {
      handleResizeWidgetInContext("chrome", widgetKey, nextSize, nextPos);
    },
    [handleResizeWidgetInContext],
  );

  const handleResetLayout = useCallback(() => {
    audioSynth.playClick();
    setOrbitalLayouts((prev) => {
      const next = { ...prev };
      delete next.chrome;
      delete next[layoutContextKey];
      saveOrbitalLayouts(next);
      return next;
    });
    setOrbitalSizes((prev) => {
      const next = { ...prev };
      delete next.chrome;
      delete next[layoutContextKey];
      saveOrbitalSizes(next);
      return next;
    });
    engineRef.current?.resetDefaultZoom();
    showToast("Posição e tamanho padrão restaurados.");
  }, [layoutContextKey, showToast]);

  const energyNet = activePlanet
    ? activePlanet.rates.energyProduced - activePlanet.rates.energyConsumed
    : 0;
  const isCompactViewport = stageSize.width < 820;

  // Build Option Widgets around planet when a sector menu is active
  const sectorMenuResult: OrbitalMenuBuildResult | null = useMemo(() => {
    if (!activeMenu || !snapshot || !activePlanet) return null;
    if (activeMenu === "galaxy" && !galaxyListOpen) return null;

    return buildSectorWidgets({
      activeMenu,
      snapshot,
      activePlanet,
      nowMs,
      isCompactViewport,
      page: menuPage,
      subFilter: menuSubFilter,
      setSubFilter: (f) => {
        setMenuSubFilter(f);
        setMenuPage(0);
      },
      liveResources,
      liveDarkMatter,
      totalDarkMatterPerHour,
      globeFillStats,
      highlightedBuilding,
      expandedCards,
      unreadReports,
      nameFormHidden,
      commanderInput,
      setCommanderInput,
      planetNameInput,
      setPlanetNameInput,
      unitQuantities,
      setUnitQuantities,
      fleetShips,
      setFleetShips,
      targetGalaxy,
      setTargetGalaxy,
      targetSystem,
      setTargetSystem,
      targetPosition,
      setTargetPosition,
      fleetMission,
      setFleetMission,
      fleetSpeedPct,
      setFleetSpeedPct,
      fleetCargo,
      setFleetCargo,
      fleetPreviewMetrics,
      rankingCategory,
      setRankingCategory,
      npcTierFilter,
      setNpcTierFilter: (t) => {
        setNpcTierFilter(t);
        setMenuPage(0);
      },
      galaxyId,
      galaxySystem,
      formatNumber,
      formatDuration,
      missionLabel,
      postAction,
      onFocusBuilding: (bId) => {
        setHighlightedBuilding(bId);
        handleSwitchView("planet");
        engineRef.current?.focusBuilding(bId);
      },
      onFocusUnit3D: (kind, unitId) => {
        handleSwitchView("planet");
        engineRef.current?.focusUnit3D(kind, unitId);
      },
      onOpenDarkMarket: () => {
        handleSelectSector("dark_market");
      },
      onSaveProfile: () => {
        void postAction(
          "/api/ogame/profile",
          {
            planetId: activePlanet.id,
            commanderName: commanderInput,
            planetName: planetNameInput,
          },
          "Identificação atualizada!",
        ).then((ok) => {
          if (ok) {
            setNameFormHidden(true);
            try {
              if (typeof localStorage !== "undefined") {
                localStorage.setItem(NAME_SAVED_STORAGE_KEY, "1");
              }
            } catch {
              // ignore
            }
          }
        });
      },
      onSwitchGalaxy: handleSwitchGalaxy,
      onSwitchSystem: handleSwitchSystem,
      onSwitchView: handleSwitchView,
      onFocusGalaxySlot: (pos, sys) => engineRef.current?.focusGalaxySlot(pos, sys),
      onQuickMissionFromGalaxy: handleQuickMissionFromGalaxy,
      onPlayClick: () => audioSynth.playClick(),
      onPlayBuildStart: () => audioSynth.playBuildStart(),
      onPlayFleetLaunch: () => audioSynth.playFleetLaunch(),
    });
  }, [
    activeMenu,
    galaxyListOpen,
    snapshot,
    activePlanet,
    nowMs,
    isCompactViewport,
    menuPage,
    menuSubFilter,
    liveResources,
    liveDarkMatter,
    totalDarkMatterPerHour,
    globeFillStats,
    highlightedBuilding,
    expandedCards,
    unreadReports,
    nameFormHidden,
    commanderInput,
    planetNameInput,
    unitQuantities,
    fleetShips,
    targetGalaxy,
    targetSystem,
    targetPosition,
    fleetMission,
    fleetSpeedPct,
    fleetCargo,
    fleetPreviewMetrics,
    rankingCategory,
    npcTierFilter,
    galaxyId,
    galaxySystem,
    postAction,
    handleSwitchView,
  ]);

  const activeMenuLabel = activeMenu
    ? NAV_TABS.find((t) => t.id === activeMenu)?.label ?? null
    : null;

  // Galaxy Hover / Floating Beside-Planet NPC Popup Derivations
  const selectedOverlaySlot = useMemo(() => {
    if (viewMode !== "galaxy" || !galaxyOverlay?.visible || !snapshot) return null;
    return snapshot.activeSystem.slots.find((s) => s.position === galaxyOverlay.position) ?? null;
  }, [viewMode, galaxyOverlay, snapshot]);

  const selectedOverlayNpc = useMemo(() => {
    if (!selectedOverlaySlot || !selectedOverlaySlot.isNpc || !snapshot) return null;
    return (
      snapshot.npcDossiers.find((d) => d.id === selectedOverlaySlot.ownerId) ??
      snapshot.npcDossiers.find(
        (d) =>
          d.coords.galaxy === snapshot.activeSystem.galaxy &&
          d.coords.system === snapshot.activeSystem.system &&
          d.coords.position === selectedOverlaySlot.position,
      ) ??
      null
    );
  }, [selectedOverlaySlot, snapshot]);

  const selectedOverlayTraffic = useMemo(() => {
    if (!selectedOverlaySlot || !snapshot) return null;
    const gal = snapshot.activeSystem.galaxy;
    const sys = snapshot.activeSystem.system;
    const pos = selectedOverlaySlot.position;
    let enemyCount = 0;
    let ownCount = 0;
    let nearestArrivalAt: number | null = null;
    const seen = new Set<string>();

    for (const f of snapshot.incomingFleets ?? []) {
      if (f.targetCoords.galaxy === gal && f.targetCoords.system === sys && f.targetCoords.position === pos) {
        seen.add(f.id);
        enemyCount++;
        if (nearestArrivalAt === null || f.arrivalAt < nearestArrivalAt) nearestArrivalAt = f.arrivalAt;
      }
    }
    for (const f of snapshot.galaxyFleets ?? []) {
      if (seen.has(f.id)) continue;
      const matches =
        (f.phase === "outbound" &&
          f.targetCoords.galaxy === gal &&
          f.targetCoords.system === sys &&
          f.targetCoords.position === pos) ||
        (f.phase === "returning" &&
          f.originCoords.galaxy === gal &&
          f.originCoords.system === sys &&
          f.originCoords.position === pos);
      if (!matches) continue;
      seen.add(f.id);
      const eta = f.phase === "outbound" ? f.arrivalAt : (f.returnAt ?? f.arrivalAt);
      if (f.ownerId === snapshot.player.id) ownCount++;
      else enemyCount++;
      if (nearestArrivalAt === null || eta < nearestArrivalAt) nearestArrivalAt = eta;
    }
    for (const f of snapshot.fleets ?? []) {
      if (seen.has(f.id)) continue;
      const matches =
        (f.phase === "outbound" &&
          f.targetCoords.galaxy === gal &&
          f.targetCoords.system === sys &&
          f.targetCoords.position === pos) ||
        (f.phase === "returning" &&
          f.originCoords.galaxy === gal &&
          f.originCoords.system === sys &&
          f.originCoords.position === pos);
      if (!matches) continue;
      seen.add(f.id);
      const eta = f.phase === "outbound" ? f.arrivalAt : (f.returnAt ?? f.arrivalAt);
      ownCount++;
      if (nearestArrivalAt === null || eta < nearestArrivalAt) nearestArrivalAt = eta;
    }

    if (enemyCount === 0 && ownCount === 0) return null;
    return { enemyCount, ownCount, nearestArrivalAt };
  }, [selectedOverlaySlot, snapshot]);

  const hideHoverForOverlay =
    viewMode === "galaxy" &&
    Boolean(galaxyOverlay?.visible) &&
    Boolean(hoverInfo?.info.title.includes(`[${galaxyId}:${galaxySystem}:${galaxyOverlay?.position}]`));

  return (
    <div className="ogame-shell">
      <div ref={canvasMountRef} className="canvas-layer" />

      {hudHidden && (
        <button
          type="button"
          className="ctrl-btn show-hud-fab"
          onClick={() => setHudHidden(false)}
        >
          Mostrar Painel (H)
        </button>
      )}

      {hoverInfo && !hudHidden && !hideHoverForOverlay && (
        <div
          className="hover-tooltip"
          style={{
            left: Math.min(window.innerWidth - 270, hoverInfo.x + 14),
            top: Math.max(12, hoverInfo.y - 46),
          }}
        >
          <div className="hover-tooltip-title">{hoverInfo.info.title}</div>
          <div className="hover-tooltip-sub">{hoverInfo.info.subtitle}</div>
        </div>
      )}

      {viewMode === "galaxy" &&
        !hudHidden &&
        snapshot &&
        galaxyOverlay?.visible &&
        selectedOverlaySlot && (
          <GalaxyPlanetPopup
            snapshot={snapshot}
            galaxyOverlay={galaxyOverlay}
            slot={selectedOverlaySlot}
            npc={selectedOverlayNpc}
            traffic={selectedOverlayTraffic}
            nowMs={nowMs}
            formatNumber={formatNumber}
            formatDuration={formatDuration}
            onClose={() => {
              audioSynth.playClick();
              engineRef.current?.setSelectedGalaxySlot(null);
              setGalaxyOverlay(null);
            }}
            onQuickMission={handleQuickMissionFromGalaxy}
            onInspectOwnPlanet={(planetId) => {
              audioSynth.playClick();
              setActivePlanetId(planetId);
              setActiveMenu("overview");
              setMenuPage(0);
              handleSwitchView("planet");
            }}
          />
        )}

      {!isOnline && (
        <div className="offline-banner" role="status">
          Modo Offline — Exibindo dados em cache
        </div>
      )}

      {toast && (
        <div className={`toast-banner ${toast.isError ? "is-error" : ""}`} role="status">
          {toast.text}
        </div>
      )}

      {!hudHidden && snapshot && snapshot.incomingFleets.length > 0 && (
        <div className="incoming-alert" role="alert">
          <div className="incoming-alert-title">
            ⚠ Frota inimiga a caminho ({snapshot.incomingFleets.length})
          </div>
          {snapshot.incomingFleets.slice(0, 3).map((fleet) => (
            <div key={fleet.id} className="incoming-alert-line">
              <span>
                {fleet.isNpc ? "NPC" : "Jogador"} <strong>{fleet.ownerName}</strong> ·{" "}
                {fleet.targetName}
              </span>
              <span className="incoming-alert-eta">
                {formatDuration(fleet.arrivalAt - nowMs)}
              </span>
            </div>
          ))}
        </div>
      )}

      {!hudHidden && (
        <div className="hud-layer">
          <div ref={orbitalStageRef} className="orbital-stage">
            {viewMode === "planet" &&
              (() => {
                const arena = getOrbitalArenaGeometry(stageSize.width, stageSize.height);
                const rx = activeMenu === null ? arena.sectorRadius : arena.cardRadiusX;
                const ry = activeMenu === null ? arena.sectorRadius : arena.cardRadiusY;
                return (
                  <svg
                    className={`orbital-guide-svg ${organizeMode ? "is-organize" : ""}`}
                    width={arena.width}
                    height={arena.height}
                    viewBox={`0 0 ${arena.width} ${arena.height}`}
                    aria-hidden="true"
                  >
                    <ellipse
                      cx={arena.cx}
                      cy={arena.cy}
                      rx={rx}
                      ry={ry}
                      fill="none"
                      stroke="rgba(56, 189, 248, 0.16)"
                      strokeWidth="1.25"
                      strokeDasharray="6 6"
                    />
                  </svg>
                );
              })()}

            <TopOrbitalWidgets
              snapshot={snapshot}
              activePlanet={activePlanet}
              activeMenu={activeMenu}
              activeMenuLabel={activeMenuLabel}
              activeResourceFilter={menuSubFilter}
              viewMode={viewMode}
              stageWidth={stageSize.width}
              stageHeight={stageSize.height}
              topCustomPositions={orbitalLayouts.chrome ?? {}}
              topCustomSizes={orbitalSizes.chrome ?? {}}
              liveResources={liveResources}
              liveDarkMatter={liveDarkMatter}
              totalDarkMatterPerHour={totalDarkMatterPerHour}
              energyNet={energyNet}
              globeFillStats={globeFillStats}
              organizeMode={organizeMode}
              hasCustomLayout={hasCustomLayoutForContext}
              planetAutoSpin={planetAutoSpin}
              muted={muted}
              isInstalled={pwa.isInstalled}
              isInstallable={pwa.isInstallable}
              formatNumber={formatNumber}
              onMoveTopWidget={handleMoveTopWidget}
              onResizeTopWidget={handleResizeTopWidget}
              onSelectPlanet={(id) => {
                audioSynth.playClick();
                setActivePlanetId(id);
                handleSwitchView("planet");
              }}
              onChangeSpeed={(spd) =>
                void postAction(
                  "/api/ogame/speed",
                  { speed: spd },
                  `Velocidade ajustada para ${spd}x`,
                )
              }
              onBackToSectors={handleBackToSectors}
              onToggleOrganize={() => {
                audioSynth.playClick();
                setOrganizeMode((prev) => {
                  const next = !prev;
                  if (next) {
                    showToast("Arraste qualquer botão, recurso ou widget ao redor do planeta.");
                  }
                  return next;
                });
              }}
              onResetLayout={handleResetLayout}
              onSelectResource={handleSelectResource}
              onTogglePlanetSpin={() => {
                audioSynth.playClick();
                const next = !planetAutoSpin;
                setPlanetAutoSpin(next);
                try {
                  if (typeof localStorage !== "undefined") {
                    localStorage.setItem(PLANET_SPIN_STORAGE_KEY, next ? "1" : "0");
                  }
                } catch {
                  // ignore
                }
              }}
              onToggleMuted={() => {
                const next = !muted;
                setMuted(next);
                audioSynth.setMuted(next);
              }}
              onHideHud={() => setHudHidden(true)}
              onInstallApp={() => {
                if (pwa.isInstallable) void pwa.install();
                else setInstallGuideOpen(true);
              }}
            />

            {!snapshot || !activePlanet ? (
              <div className="orbital-sync-pill hud-interactive">
                <span>{connError || "Sincronizando com o setor orbital..."}</span>
                {connError && (
                  <button
                    type="button"
                    className="secondary-action"
                    onClick={() => void fetchState(galaxySystem)}
                  >
                    Reconectar
                  </button>
                )}
              </div>
            ) : activeMenu === null ? (
              /* Hub Mode: 12 Independent Organizable Sector Buttons Along Planet Circumference */
              <>
                {NAV_TABS.map((tab, index) => {
                  const pos =
                    orbitalLayouts.hub?.[tab.id] ??
                    computeRingSlotPosition(
                      index,
                      NAV_TABS.length,
                      stageSize.width,
                      stageSize.height,
                      "sector",
                    );
                  const badgeVal =
                    tab.id === "fleet" && snapshot.fleets.length > 0
                      ? snapshot.fleets.length
                      : tab.id === "reports" && unreadReports > 0
                        ? unreadReports
                        : null;
                  const hasActiveWork =
                    (tab.id === "resources" &&
                      activePlanet.buildingQueue &&
                      BUILDING_DEFS[activePlanet.buildingQueue.buildingId].category ===
                        "resource") ||
                    (tab.id === "facilities" &&
                      activePlanet.buildingQueue &&
                      BUILDING_DEFS[activePlanet.buildingQueue.buildingId].category ===
                        "facility") ||
                    (tab.id === "research" && Boolean(snapshot.player.researchQueue)) ||
                    (tab.id === "shipyard" && activePlanet.shipyardQueue.length > 0);

                  return (
                    <OrbitalWidget
                      key={tab.id}
                      widgetKey={tab.id}
                      position={pos}
                      customSize={orbitalSizes.hub?.[tab.id]}
                      stageWidth={stageSize.width}
                      stageHeight={stageSize.height}
                      organizeMode={organizeMode}
                      dragBehavior="anywhere"
                      minWidth={72}
                      minHeight={28}
                      className={`orbital-sector-node ${tab.accent === "purple" ? "is-purple" : ""} ${hasActiveWork ? "has-activity" : ""}`}
                      title={
                        organizeMode
                          ? `Arraste ${tab.label} para reorganizar ou pelas bordas para redimensionar`
                          : `Abrir ${tab.label} (arraste para mover ou pelas bordas para redimensionar)`
                      }
                      onMove={handleMoveWidget}
                      onResize={handleResizeWidget}
                      onActivate={() => handleSelectSector(tab.id)}
                    >
                      <span className="orbital-sector-grip" aria-hidden="true">
                        ⋮⋮
                      </span>
                      <span className="orbital-sector-icon">{renderNavIcon(tab.id, 15)}</span>
                      <span className="orbital-sector-label">
                        {stageSize.width < 640 ? tab.shortLabel : tab.label}
                      </span>
                      {badgeVal !== null && <span className="rail-badge">{badgeVal}</span>}
                      {hasActiveWork && <span className="orbital-activity-dot" />}
                    </OrbitalWidget>
                  );
                })}
              </>
            ) : (
              /* Active Menu Mode: Sector Options Aligned Around Planet Circumference */
              <>
                {sectorMenuResult?.widgets.map((w, index) => {
                  const pos =
                    orbitalLayouts[layoutContextKey]?.[w.key] ??
                    computeRingSlotPosition(
                      index,
                      sectorMenuResult.widgets.length,
                      stageSize.width,
                      stageSize.height,
                      "card",
                    );
                  return (
                    <OrbitalWidget
                      key={w.key}
                      widgetKey={w.key}
                      position={pos}
                      customSize={orbitalSizes[layoutContextKey]?.[w.key]}
                      stageWidth={stageSize.width}
                      stageHeight={stageSize.height}
                      organizeMode={organizeMode}
                      dragBehavior="handle"
                      minWidth={w.collapsible ? 140 : 170}
                      minHeight={w.collapsible ? 64 : 84}
                      className={`orbital-option-card is-${w.widthKind ?? "compact"} ${
                        w.collapsible
                          ? w.expanded
                            ? "is-collapsible is-expanded"
                            : "is-collapsible is-collapsed"
                          : ""
                      } ${w.highlighted ? "is-highlighted" : ""} ${
                        w.locked ? "is-locked" : ""
                      } ${w.purple ? "is-purple" : ""}`}
                      onMove={handleMoveWidget}
                      onResize={handleResizeWidget}
                    >
                      <div className="orbital-widget-handle" data-orbital-handle="true">
                        <span className="orbital-drag-grip" aria-hidden="true">
                          ⋮⋮
                        </span>
                        {w.collapsible ? (
                          <button
                            type="button"
                            className="orbital-widget-title-btn"
                            onClick={() => handleToggleCardExpand(w.key)}
                            aria-expanded={Boolean(w.expanded)}
                            title={
                              w.expanded
                                ? `${w.title} — clique para recolher`
                                : `${w.title} — clique para expandir nome completo e descrição`
                            }
                          >
                            <span className="orbital-widget-title-text">
                              {w.expanded ? w.title : (w.shortTitle ?? w.title)}
                            </span>
                            <span className="orbital-expand-chevron" aria-hidden="true">
                              {w.expanded ? "▾" : "▸"}
                            </span>
                          </button>
                        ) : (
                          <span className="orbital-widget-title" title={w.title}>
                            {w.shortTitle ?? w.title}
                          </span>
                        )}
                        {w.badge && <span className="orbital-widget-badge">{w.badge}</span>}
                      </div>
                      <div
                        className="orbital-widget-body"
                        onClick={
                          w.collapsible
                            ? (e) => {
                                const target = e.target as HTMLElement | null;
                                if (
                                  target?.closest(
                                    "button, input, select, textarea, a, label, [data-orbital-resize]",
                                  )
                                ) {
                                  return;
                                }
                                handleToggleCardExpand(w.key);
                              }
                            : undefined
                        }
                      >
                        {w.content}
                      </div>
                    </OrbitalWidget>
                  );
                })}

                {activeMenu !== "galaxy" && (
                  <div
                    className="orbital-sector-bar hud-interactive"
                    aria-label="Controles do setor ativo"
                  >
                    <button
                      type="button"
                      className="ctrl-btn is-active"
                      onClick={handleBackToSectors}
                    >
                      ← Setores
                    </button>
                    <span className="orbital-sector-bar-name">
                      {renderNavIcon(activeMenu, 13)}
                      {activeMenuLabel}
                    </span>

                    {sectorMenuResult?.filterChips?.map((chip) => (
                      <button
                        key={chip.id}
                        type="button"
                        className={`ctrl-btn ${chip.active ? "is-active" : ""}`}
                        onClick={chip.onClick}
                      >
                        {chip.label}
                      </button>
                    ))}

                    {sectorMenuResult && sectorMenuResult.totalPages > 1 && (
                      <div className="orbital-pager">
                        <button
                          type="button"
                          className="ctrl-btn"
                          disabled={sectorMenuResult.safePage <= 0}
                          onClick={() => {
                            audioSynth.playClick();
                            setMenuPage((p) => Math.max(0, p - 1));
                          }}
                          aria-label="Página anterior"
                        >
                          ◀
                        </button>
                        <span className="queue-chip">
                          {sectorMenuResult.safePage + 1}/{sectorMenuResult.totalPages}
                        </span>
                        <button
                          type="button"
                          className="ctrl-btn"
                          disabled={sectorMenuResult.safePage >= sectorMenuResult.totalPages - 1}
                          onClick={() => {
                            audioSynth.playClick();
                            setMenuPage((p) =>
                              Math.min(sectorMenuResult.totalPages - 1, p + 1),
                            );
                          }}
                          aria-label="Próxima página"
                        >
                          ▶
                        </button>
                      </div>
                    )}

                    {sectorMenuResult?.extraBarAction}

                    {activePlanet.buildingQueue && (
                      <span className="queue-chip">
                        Obra: {BUILDING_DEFS[activePlanet.buildingQueue.buildingId].shortName}{" "}
                        {formatDuration(activePlanet.buildingQueue.finishesAt - nowMs)}
                      </span>
                    )}
                    {snapshot.player.researchQueue && (
                      <span className="queue-chip" style={{ color: "#d8b4fe" }}>
                        Pesq: {TECH_DEFS[snapshot.player.researchQueue.techId].name}{" "}
                        {formatDuration(snapshot.player.researchQueue.finishesAt - nowMs)}
                      </span>
                    )}
                  </div>
                )}
              </>
            )}

            {viewMode === "galaxy" && (
              <div
                className="galaxy-quick-bar hud-interactive"
                aria-label="Navegação rápida da Galáxia"
              >
                <button
                  type="button"
                  className="ctrl-btn is-active"
                  onClick={handleBackToSectors}
                  title="Voltar ao Planeta 3D e setores orbitais"
                >
                  ← Setores
                </button>
                <span className="galaxy-quick-label">G:</span>
                {Array.from({ length: GALAXY_COUNT }, (_, i) => i + 1).map((g) => (
                  <button
                    key={g}
                    type="button"
                    className={`ctrl-btn ${galaxyId === g ? "is-active" : ""}`}
                    onClick={() => {
                      audioSynth.playClick();
                      handleSwitchGalaxy(g);
                      handleSwitchView("galaxy");
                    }}
                  >
                    {g}
                  </button>
                ))}
                <span className="galaxy-quick-label" style={{ marginLeft: 4 }}>
                  S:
                </span>
                <button
                  type="button"
                  className="ctrl-btn"
                  onClick={() => handleSwitchSystem(galaxySystem - 1)}
                  aria-label="Sistema anterior"
                >
                  ◀
                </button>
                <input
                  type="number"
                  min={1}
                  max={SYSTEMS_PER_GALAXY}
                  className="text-input"
                  style={{ width: 54, padding: "3px 6px", textAlign: "center" }}
                  value={galaxySystem}
                  onChange={(e) => handleSwitchSystem(Number(e.target.value) || 1)}
                  aria-label="Número do sistema estelar"
                />
                <button
                  type="button"
                  className="ctrl-btn"
                  onClick={() => handleSwitchSystem(galaxySystem + 1)}
                  aria-label="Próximo sistema"
                >
                  ▶
                </button>
                <button
                  type="button"
                  className={`ctrl-btn ${galaxyListOpen ? "is-active" : ""}`}
                  onClick={() => {
                    audioSynth.playClick();
                    setActiveMenu("galaxy");
                    setGalaxyListOpen((v) => !v);
                  }}
                  title="Alternar lista tabular do sistema estelar"
                >
                  Lista
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {installGuideOpen && (
        <div
          className="install-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="install-modal-title"
          onClick={() => setInstallGuideOpen(false)}
        >
          <div className="install-modal" onClick={(e) => e.stopPropagation()}>
            <h3 id="install-modal-title" className="panel-heading" style={{ fontSize: 15 }}>
              Instalar Ogamex Pro no Android
            </h3>
            {pwa.isIOS ? (
              <p className="card-desc" style={{ color: "#e2e8f0", marginTop: 6 }}>
                1. Toque em <strong>Compartilhar</strong> na barra do Safari.
                <br />
                2. Selecione <strong>Adicionar à Tela de Início</strong> para abrir em tela cheia.
              </p>
            ) : (
              <p className="card-desc" style={{ color: "#e2e8f0", marginTop: 6 }}>
                1. Abra este jogo no <strong>Google Chrome (Android)</strong>.
                <br />
                2. Toque no menu <strong>⋮</strong> (canto superior direito).
                <br />
                3. Escolha <strong>Instalar aplicativo</strong> ou{" "}
                <strong>Adicionar à tela inicial</strong> para rodar como App em tela cheia.
              </p>
            )}
            <div className="panel-box" style={{ marginTop: 10 }}>
              <div style={{ fontSize: 11.5, color: "var(--accent-cyan)", fontWeight: 700 }}>
                Controles Touch no Android
              </div>
              <div className="card-desc" style={{ marginTop: 4 }}>
                • 1 dedo: girar o planeta ou o sistema estelar 3D
                <br />• Pinça/arraste com 2 dedos: zoom no globo e mover na Galáxia 3D
                <br />• Arraste os widgets orbitais ao redor do planeta para organizar
                <br />• Toque nos edifícios 3D para evoluir ou nos planetas da Galáxia para atacar
              </div>
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 12 }}>
              {pwa.isInstallable && (
                <button
                  type="button"
                  className="primary-action"
                  onClick={() => {
                    void pwa.install();
                    setInstallGuideOpen(false);
                  }}
                >
                  Instalar Agora
                </button>
              )}
              <button
                type="button"
                className="secondary-action"
                onClick={() => setInstallGuideOpen(false)}
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
