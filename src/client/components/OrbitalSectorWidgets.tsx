import React from "react";
import {
  BUILDING_DEFS,
  BUILDING_ORDER,
  biomeLabel,
  checkRequirements,
  DARK_MARKET_ITEMS,
  DARK_MARKET_ORDER,
  DEFENSE_DEFS,
  DEFENSE_ORDER,
  formatCoords,
  GALAXY_COUNT,
  getBuildingBuildDurationMs,
  getBuildingUpgradeCost,
  getResearchDurationMs,
  getTechUpgradeCost,
  getUnitBuildDurationMs,
  SHIP_DEFS,
  SHIP_ORDER,
  SYSTEMS_PER_GALAXY,
  TECH_DEFS,
  TECH_ORDER,
} from "../../shared/ogame_catalog";
import { honorTitle, rankingValue } from "../../shared/ogame_protection";
import type {
  BuildingId,
  DarkMarketItemId,
  DefenseId,
  FleetMissionKind,
  NpcDossierView,
  NpcTier,
  OgameClientSnapshot,
  PlanetRates,
  PlanetState,
  RankingCategory,
  ShipId,
  TechId,
} from "../../types";
import type { DockTab } from "./orbitalLayout";

export interface OrbitalCardDescriptor {
  key: string;
  title: string;
  shortTitle?: string;
  badge?: string;
  highlighted?: boolean;
  locked?: boolean;
  purple?: boolean;
  widthKind?: "compact" | "standard" | "wide";
  collapsible?: boolean;
  expanded?: boolean;
  content: React.ReactNode;
}

const BUILDING_COMPACT_LABELS: Record<BuildingId, string> = {
  metal_mine: "M. Metal",
  crystal_mine: "M. Cristal",
  deuterium_synthesizer: "Sint. Deut.",
  dark_matter_mine: "Mina MN",
  solar_plant: "Pl. Solar",
  fusion_reactor: "R. Fusão",
  metal_storage: "Arm. Metal",
  crystal_storage: "Arm. Crist.",
  deuterium_tank: "Tq. Deut.",
  robotics_factory: "Robôs",
  shipyard: "Hangar",
  research_lab: "Lab. Pesq.",
  nanite_factory: "Nanites",
  missile_silo: "Silo Míss.",
};

const TECH_COMPACT_LABELS: Record<TechId, string> = {
  energy_tech: "T. Energia",
  laser_tech: "T. Laser",
  ion_tech: "T. Íons",
  hyperspace_tech: "T. Hiperesp.",
  plasma_tech: "T. Plasma",
  combustion_drive: "M. Combust.",
  impulse_drive: "M. Impulso",
  hyperspace_drive: "P. Hiperesp.",
  espionage_tech: "T. Espion.",
  computer_tech: "T. Comput.",
  astrophysics: "Astrofís.",
  weapons_tech: "T. Militar",
  shielding_tech: "T. Escudos",
  armour_tech: "T. Blind.",
};

const SHIP_COMPACT_LABELS: Record<ShipId, string> = {
  small_cargo: "C. Peq.",
  large_cargo: "C. Grd.",
  light_fighter: "Caça Lig.",
  heavy_fighter: "Caça Pes.",
  cruiser: "Cruzador",
  battleship: "N. Batalha",
  battlecruiser: "Interc.",
  bomber: "Bombard.",
  destroyer: "Destr.",
  deathstar: "Est. Morte",
  recycler: "Reciclador",
  espionage_probe: "Sonda",
  colony_ship: "Coloniz.",
  solar_satellite: "Sat. Solar",
};

const DEFENSE_COMPACT_LABELS: Record<DefenseId, string> = {
  rocket_launcher: "L. Mísseis",
  light_laser: "Laser Lig.",
  heavy_laser: "Laser Pes.",
  gauss_cannon: "C. Gauss",
  ion_cannon: "C. Íons",
  plasma_turret: "T. Plasma",
  small_shield_dome: "Esc. Peq.",
  large_shield_dome: "Esc. Grd.",
};

const DARK_COMPACT_LABELS: Record<DarkMarketItemId, string> = {
  instant_build: "Acel. Obra",
  instant_research: "Prot. Cient.",
  instant_shipyard: "Sobr. Hang.",
  pack_metal: "Cont. Metal",
  pack_crystal: "Núc. Crist.",
  pack_deuterium: "Cél. Deut.",
  squad_fighters: "5 Caças",
  terraform_fields: "Terraf. +10",
};

export interface OrbitalMenuBuildResult {
  widgets: OrbitalCardDescriptor[];
  totalItems: number;
  totalPages: number;
  safePage: number;
  filterChips?: Array<{ id: string; label: string; active: boolean; onClick: () => void }>;
  extraBarAction?: React.ReactNode;
}

export interface SectorBuilderParams {
  activeMenu: DockTab;
  snapshot: OgameClientSnapshot;
  activePlanet: PlanetState & { rates: PlanetRates };
  nowMs: number;
  isCompactViewport: boolean;
  page: number;
  subFilter: string;
  setSubFilter: (f: string) => void;
  liveResources: { metal: number; crystal: number; deuterium: number };
  liveDarkMatter: number;
  totalDarkMatterPerHour: number;
  globeFillStats: { fillRatio: number; globeScale: number };
  highlightedBuilding: BuildingId | null;
  expandedCards: Record<string, boolean>;
  unreadReports: number;
  nameFormHidden: boolean;
  commanderInput: string;
  setCommanderInput: (v: string) => void;
  planetNameInput: string;
  setPlanetNameInput: (v: string) => void;
  unitQuantities: Record<string, number>;
  setUnitQuantities: React.Dispatch<React.SetStateAction<Record<string, number>>>;
  fleetShips: Partial<Record<ShipId, number>>;
  setFleetShips: React.Dispatch<React.SetStateAction<Partial<Record<ShipId, number>>>>;
  targetGalaxy: number;
  setTargetGalaxy: (g: number) => void;
  targetSystem: number;
  setTargetSystem: (s: number) => void;
  targetPosition: number;
  setTargetPosition: (p: number) => void;
  fleetMission: FleetMissionKind;
  setFleetMission: (m: FleetMissionKind) => void;
  fleetSpeedPct: number;
  setFleetSpeedPct: (v: number) => void;
  fleetCargo: { metal: number; crystal: number; deuterium: number };
  setFleetCargo: React.Dispatch<
    React.SetStateAction<{ metal: number; crystal: number; deuterium: number }>
  >;
  fleetPreviewMetrics: { durationMs: number; fuel: number; cargoCap: number; minSpeed: number };
  rankingCategory: RankingCategory;
  setRankingCategory: (c: RankingCategory) => void;
  npcTierFilter: "all" | NpcTier;
  setNpcTierFilter: (t: "all" | NpcTier) => void;
  galaxyId: number;
  galaxySystem: number;
  formatNumber: (n: number) => string;
  formatDuration: (ms: number) => string;
  missionLabel: (m: FleetMissionKind) => string;
  postAction: (path: string, body: Record<string, unknown>, successMsg?: string) => Promise<boolean>;
  onFocusBuilding: (bId: BuildingId) => void;
  onFocusUnit3D: (kind: "ship" | "defense", unitId: ShipId | DefenseId) => void;
  onOpenDarkMarket: () => void;
  onSaveProfile: () => void;
  onSwitchGalaxy: (g: number) => void;
  onSwitchSystem: (s: number, g?: number) => void;
  onSwitchView: (mode: "planet" | "galaxy") => void;
  onFocusGalaxySlot: (pos: number, sys?: number) => void;
  onQuickMissionFromGalaxy: (pos: number, mission: FleetMissionKind) => void;
  onPlayClick: () => void;
  onPlayBuildStart: () => void;
  onPlayFleetLaunch: () => void;
}

function paginate<T>(items: T[], page: number, perPage: number) {
  const totalPages = Math.max(1, Math.ceil(items.length / perPage));
  const safePage = Math.max(0, Math.min(totalPages - 1, page));
  const slice = items.slice(safePage * perPage, safePage * perPage + perPage);
  return { slice, totalPages, safePage };
}

export function buildSectorWidgets(p: SectorBuilderParams): OrbitalMenuBuildResult {
  const {
    activeMenu,
    snapshot,
    activePlanet,
    nowMs,
    isCompactViewport,
    page,
    liveResources,
    liveDarkMatter,
    totalDarkMatterPerHour,
    globeFillStats,
    formatNumber,
    formatDuration,
    postAction,
  } = p;

  const cardCap = isCompactViewport ? 4 : 6;

  if (activeMenu === "overview") {
    const bq = activePlanet.buildingQueue;
    const rq = snapshot.player.researchQueue;
    const shipCount = Object.values(activePlanet.ships).reduce((a, b) => a + (b || 0), 0);
    const defCount = Object.values(activePlanet.defenses).reduce((a, b) => a + (b || 0), 0);

    const widgets: OrbitalCardDescriptor[] = [
      {
        key: "ov_colony",
        title: "Colônia & Comandante",
        badge: formatCoords(activePlanet.coords),
        widthKind: "standard",
        content: (
          <div className="orbital-widget-stack">
            <div className="stat-line">
              <span>Comandante</span>
              <strong>{snapshot.player.commanderName}</strong>
            </div>
            <div className="stat-line">
              <span>Planeta</span>
              <strong>{activePlanet.name}</strong>
            </div>
            <div className="stat-line">
              <span>Bioma / Temp.</span>
              <strong>
                {biomeLabel(activePlanet.biome)} · {activePlanet.temperatureMax}°C
              </strong>
            </div>
            <div className="stat-line">
              <span>Diâmetro / Campos</span>
              <strong style={{ fontFamily: "var(--font-mono)" }}>
                {formatNumber(activePlanet.diameterKm)} km · {activePlanet.fieldsUsed}/
                {activePlanet.fieldsMax}
              </strong>
            </div>
            <div className="stat-line">
              <span>Pontuação / MN</span>
              <strong style={{ fontFamily: "var(--font-mono)", color: "var(--accent-amber)" }}>
                {formatNumber(snapshot.player.points)} pts ·{" "}
                <button type="button" className="inline-link-mn" onClick={p.onOpenDarkMarket}>
                  {formatNumber(liveDarkMatter)} MN
                </button>
              </strong>
            </div>
            <div className="stat-line">
              <span>Honra</span>
              <strong
                style={{
                  color: (snapshot.player.honor ?? 0) < 0 ? "#fca5a5" : "var(--accent-amber)",
                }}
              >
                {honorTitle(snapshot.player.honor ?? 0)} · {(snapshot.player.honor ?? 0) > 0 ? "+" : ""}
                {formatNumber(snapshot.player.honor ?? 0)}
              </strong>
            </div>
            {!p.nameFormHidden && (
              <div className="inline-form" style={{ marginTop: 6 }}>
                <input
                  type="text"
                  className="text-input"
                  maxLength={24}
                  value={p.commanderInput}
                  onChange={(e) => p.setCommanderInput(e.target.value)}
                  placeholder="Comandante"
                />
                <input
                  type="text"
                  className="text-input"
                  maxLength={24}
                  value={p.planetNameInput}
                  onChange={(e) => p.setPlanetNameInput(e.target.value)}
                  placeholder="Planeta"
                />
                <button type="button" className="secondary-action" onClick={p.onSaveProfile}>
                  Salvar
                </button>
              </div>
            )}
          </div>
        ),
      },
      {
        key: "ov_production",
        title: "Produção & Armazéns",
        badge: `${Math.round(activePlanet.rates.energyFactor * 100)}% Energ.`,
        widthKind: "standard",
        content: (
          <div className="orbital-widget-stack">
            <div className="stat-line">
              <span>Metal (+{formatNumber(activePlanet.rates.metalPerHour)}/h)</span>
              <strong style={{ fontFamily: "var(--font-mono)" }}>
                {formatNumber(liveResources.metal)} /{" "}
                {formatNumber(activePlanet.rates.storageCap.metal)}
              </strong>
            </div>
            <div className="stat-line">
              <span>Cristal (+{formatNumber(activePlanet.rates.crystalPerHour)}/h)</span>
              <strong style={{ fontFamily: "var(--font-mono)" }}>
                {formatNumber(liveResources.crystal)} /{" "}
                {formatNumber(activePlanet.rates.storageCap.crystal)}
              </strong>
            </div>
            <div className="stat-line">
              <span>Deutério (+{formatNumber(activePlanet.rates.deuteriumPerHour)}/h)</span>
              <strong style={{ fontFamily: "var(--font-mono)" }}>
                {formatNumber(liveResources.deuterium)} /{" "}
                {formatNumber(activePlanet.rates.storageCap.deuterium)}
              </strong>
            </div>
            <div className="stat-line">
              <span>Espaço / Globo 3D</span>
              <strong style={{ fontFamily: "var(--font-mono)", color: "var(--accent-cyan)" }}>
                {Math.round(globeFillStats.fillRatio * 100)}% ·{" "}
                {globeFillStats.globeScale.toFixed(2)}×
              </strong>
            </div>
            <div className="stat-line">
              <span>Guarnição Orbital</span>
              <strong>
                {shipCount} naves · {defCount} defesas
              </strong>
            </div>
            <div className="stat-line">
              <span>Noob Protection</span>
              <strong style={{ fontFamily: "var(--font-mono)", fontSize: 10.5 }}>
                {snapshot.protection.active
                  ? `Até ${formatNumber(snapshot.protection.bandMax ?? 0)} pts (1:${snapshot.protection.factor})`
                  : "Sem proteção"}
              </strong>
            </div>
          </div>
        ),
      },
      {
        key: "ov_ops",
        title: "Operações Ativas",
        badge: bq || rq ? "Ativo" : "Livre",
        widthKind: "standard",
        content: (
          <div className="orbital-widget-stack">
            {bq ? (
              <div>
                <div style={{ fontSize: 11.5, fontWeight: 700 }}>
                  Obra: {BUILDING_DEFS[bq.buildingId].shortName} Nv.{bq.targetLevel}
                </div>
                <div
                  style={{
                    fontSize: 10.5,
                    fontFamily: "var(--font-mono)",
                    color: "var(--accent-cyan)",
                  }}
                >
                  Restante: {formatDuration(bq.finishesAt - nowMs)}
                </div>
                <div className="progress-track">
                  <div
                    className="progress-fill"
                    style={{
                      width: `${Math.min(
                        100,
                        Math.max(
                          4,
                          ((nowMs - bq.startedAt) / Math.max(1, bq.finishesAt - bq.startedAt)) * 100,
                        ),
                      )}%`,
                    }}
                  />
                </div>
              </div>
            ) : (
              <div className="card-desc">Nenhuma obra planetária em curso.</div>
            )}

            {rq ? (
              <div>
                <div style={{ fontSize: 11.5, fontWeight: 700 }}>
                  Pesquisa: {TECH_DEFS[rq.techId].name} Nv.{rq.targetLevel}
                </div>
                <div
                  style={{
                    fontSize: 10.5,
                    fontFamily: "var(--font-mono)",
                    color: "var(--accent-purple)",
                  }}
                >
                  Restante: {formatDuration(rq.finishesAt - nowMs)}
                </div>
              </div>
            ) : (
              <div className="card-desc">Laboratório ocioso.</div>
            )}

            <div className="stat-line">
              <span>Categorias</span>
              <strong style={{ fontFamily: "var(--font-mono)", fontSize: 10.5 }}>
                E {formatNumber(snapshot.player.economyPoints ?? 0)} · P{" "}
                {formatNumber(snapshot.player.researchPoints ?? 0)} · M{" "}
                {formatNumber(snapshot.player.militaryPoints ?? 0)}
              </strong>
            </div>

            <div className="card-desc">
              Clique nos blocos 3D do planeta ou arraste os widgets ao redor para organizar.
            </div>
          </div>
        ),
      },
    ];

    return { widgets, totalItems: widgets.length, totalPages: 1, safePage: 0 };
  }

  if (activeMenu === "resources" || activeMenu === "facilities") {
    const category = activeMenu === "resources" ? "resource" : "facility";
    const allCategoryBuildings = BUILDING_ORDER.filter(
      (id) => BUILDING_DEFS[id].category === category,
    );
    const resFilter = activeMenu === "resources" ? p.subFilter || "all" : "all";
    const RESOURCE_FILTER_MAP: Record<string, BuildingId[]> = {
      metal: ["metal_mine", "metal_storage"],
      crystal: ["crystal_mine", "crystal_storage"],
      deuterium: ["deuterium_synthesizer", "deuterium_tank"],
      dark_matter: ["dark_matter_mine"],
      energy: ["solar_plant", "fusion_reactor"],
      space: ["metal_storage", "crystal_storage", "deuterium_tank"],
    };
    const list =
      activeMenu === "resources" && resFilter !== "all" && RESOURCE_FILTER_MAP[resFilter]
        ? RESOURCE_FILTER_MAP[resFilter]
        : allCategoryBuildings;
    const activeBuild = activePlanet.buildingQueue;
    const { slice, totalPages, safePage } = paginate(list, page, cardCap);

    const filterChips =
      activeMenu === "resources"
        ? [
            { id: "all", label: "Todos" },
            { id: "metal", label: "Metal" },
            { id: "crystal", label: "Cristal" },
            { id: "deuterium", label: "Deutério" },
            { id: "energy", label: "Energia" },
            { id: "space", label: "Armazéns" },
            { id: "dark_matter", label: "MN" },
          ].map((c) => ({
            id: c.id,
            label: c.label,
            active: resFilter === c.id,
            onClick: () => {
              p.onPlayClick();
              p.setSubFilter(c.id);
            },
          }))
        : undefined;

    const extraBarAction =
      activeMenu === "resources" && resFilter === "dark_matter" ? (
        <button
          type="button"
          className="ctrl-btn is-purple is-active"
          onClick={p.onOpenDarkMarket}
        >
          Comércio MN →
        </button>
      ) : undefined;

    const widgets: OrbitalCardDescriptor[] = slice.map((bId) => {
      const def = BUILDING_DEFS[bId];
      const level = activePlanet.buildings[bId] ?? 0;
      const cost = getBuildingUpgradeCost(bId, level);
      const req = checkRequirements(def.requires, activePlanet.buildings, snapshot.player.techs);
      const durMs = getBuildingBuildDurationMs(
        cost,
        activePlanet.buildings.robotics_factory ?? 0,
        activePlanet.buildings.nanite_factory ?? 0,
        snapshot.universeSpeed,
      );
      const canM = liveResources.metal >= cost.metal;
      const canC = liveResources.crystal >= cost.crystal;
      const canD = liveResources.deuterium >= cost.deuterium;
      const isThisBuilding = activeBuild?.buildingId === bId;
      const fieldsOk = activePlanet.fieldsUsed < activePlanet.fieldsMax;
      const canStart = req.met && !activeBuild && fieldsOk && canM && canC && canD;

      const key = `bld_${bId}`;
      const isExpanded = Boolean(p.expandedCards[key]);

      return {
        key,
        title: def.name,
        shortTitle: BUILDING_COMPACT_LABELS[bId] ?? def.shortName,
        badge: `Nv. ${level}`,
        highlighted: p.highlightedBuilding === bId,
        locked: !req.met,
        widthKind: "compact",
        collapsible: true,
        expanded: isExpanded,
        content: (
          <div className="orbital-widget-stack">
            {isExpanded && (
              <>
                <div className="card-desc" style={{ marginTop: 0 }}>
                  {def.description}
                </div>
                <div className="cost-row">
                  {cost.metal > 0 && (
                    <span className={`cost-tag ${!canM ? "is-missing" : ""}`}>
                      M: {formatNumber(cost.metal)}
                    </span>
                  )}
                  {cost.crystal > 0 && (
                    <span className={`cost-tag ${!canC ? "is-missing" : ""}`}>
                      C: {formatNumber(cost.crystal)}
                    </span>
                  )}
                  {cost.deuterium > 0 && (
                    <span className={`cost-tag ${!canD ? "is-missing" : ""}`}>
                      D: {formatNumber(cost.deuterium)}
                    </span>
                  )}
                </div>
                {!req.met && (
                  <div className="card-desc" style={{ color: "#fca5a5" }}>
                    Requer: {req.missing.join(", ")}
                  </div>
                )}
              </>
            )}
            <div className="card-actions" style={{ marginTop: isExpanded ? 2 : 0 }}>
              <button
                type="button"
                className="secondary-action"
                style={{ padding: "5px 8px", fontSize: 11 }}
                onClick={() => {
                  p.onPlayClick();
                  p.onFocusBuilding(bId);
                }}
                title="Focar construção no planeta 3D"
              >
                Ver 3D
              </button>
              <button
                type="button"
                className="primary-action"
                disabled={!canStart}
                onClick={() => {
                  p.onPlayBuildStart();
                  p.onFocusBuilding(bId);
                  void postAction(
                    "/api/ogame/build",
                    { planetId: activePlanet.id, buildingId: bId },
                    `Construção iniciada: ${def.shortName} Nv.${level + 1}`,
                  );
                }}
              >
                {isThisBuilding
                  ? "Em obra"
                  : !fieldsOk
                    ? "Sem Campos"
                    : isExpanded
                      ? `Evoluir Nv.${level + 1}`
                      : "Evoluir"}
              </button>
            </div>
            <div className={`card-build-time ${isThisBuilding ? "is-active" : ""}`}>
              {isThisBuilding
                ? `Restante: ${formatDuration((activeBuild?.finishesAt ?? nowMs) - nowMs)}`
                : `⏱ ${formatDuration(durMs)}`}
            </div>
          </div>
        ),
      };
    });

    return {
      widgets,
      totalItems: list.length,
      totalPages,
      safePage,
      filterChips,
      extraBarAction,
    };
  }

  if (activeMenu === "research") {
    const labLevel = activePlanet.buildings.research_lab ?? 0;
    const rq = snapshot.player.researchQueue;
    const filter = p.subFilter || "all";
    const filtered = TECH_ORDER.filter((tId) =>
      filter === "all" ? true : TECH_DEFS[tId].category === filter,
    );
    const { slice, totalPages, safePage } = paginate(filtered, page, cardCap);

    const filterChips = [
      { id: "all", label: "Todas" },
      { id: "basic", label: "Básicas" },
      { id: "drive", label: "Propulsão" },
      { id: "advanced", label: "Avançadas" },
      { id: "combat", label: "Combate" },
    ].map((c) => ({
      id: c.id,
      label: c.label,
      active: filter === c.id,
      onClick: () => {
        p.onPlayClick();
        p.setSubFilter(c.id);
      },
    }));

    const widgets: OrbitalCardDescriptor[] = slice.map((tId: TechId) => {
      const def = TECH_DEFS[tId];
      const level = snapshot.player.techs[tId] ?? 0;
      const cost = getTechUpgradeCost(tId, level);
      const req = checkRequirements(def.requires, activePlanet.buildings, snapshot.player.techs);
      const durMs = getResearchDurationMs(cost, Math.max(1, labLevel), snapshot.universeSpeed);
      const canM = liveResources.metal >= cost.metal;
      const canC = liveResources.crystal >= cost.crystal;
      const canD = liveResources.deuterium >= cost.deuterium;
      const isThis = rq?.techId === tId;
      const canStart = req.met && !rq && canM && canC && canD;
      const key = `tech_${tId}`;
      const isExpanded = Boolean(p.expandedCards[key]);

      return {
        key,
        title: def.name,
        shortTitle: TECH_COMPACT_LABELS[tId] ?? def.name,
        badge: `Nv. ${level}`,
        locked: !req.met,
        widthKind: "compact",
        collapsible: true,
        expanded: isExpanded,
        content: (
          <div className="orbital-widget-stack">
            {isExpanded && (
              <>
                <div className="card-desc" style={{ marginTop: 0 }}>
                  {def.description}
                </div>
                <div className="cost-row">
                  {cost.metal > 0 && (
                    <span className={`cost-tag ${!canM ? "is-missing" : ""}`}>
                      M: {formatNumber(cost.metal)}
                    </span>
                  )}
                  {cost.crystal > 0 && (
                    <span className={`cost-tag ${!canC ? "is-missing" : ""}`}>
                      C: {formatNumber(cost.crystal)}
                    </span>
                  )}
                  {cost.deuterium > 0 && (
                    <span className={`cost-tag ${!canD ? "is-missing" : ""}`}>
                      D: {formatNumber(cost.deuterium)}
                    </span>
                  )}
                </div>
                <div className="card-desc">Laboratório Nv.{labLevel}</div>
                {!req.met && (
                  <div className="card-desc" style={{ color: "#fca5a5" }}>
                    Requer: {req.missing.join(", ")}
                  </div>
                )}
              </>
            )}
            <div className="card-actions" style={{ marginTop: isExpanded ? 2 : 0 }}>
              <button
                type="button"
                className="secondary-action"
                style={{ padding: "5px 8px", fontSize: 11 }}
                onClick={() => {
                  p.onPlayClick();
                  p.onFocusBuilding("research_lab");
                }}
                title="Focar Laboratório de Pesquisas no planeta 3D"
              >
                Ver 3D
              </button>
              <button
                type="button"
                className="primary-action"
                disabled={!canStart}
                onClick={() => {
                  p.onPlayBuildStart();
                  void postAction(
                    "/api/ogame/research",
                    { planetId: activePlanet.id, techId: tId },
                    `Pesquisa iniciada: ${def.name} Nv.${level + 1}`,
                  );
                }}
              >
                {isThis
                  ? "Pesquisando"
                  : isExpanded
                    ? `Evoluir Nv.${level + 1}`
                    : "Evoluir"}
              </button>
            </div>
            <div className={`card-build-time ${isThis ? "is-active" : ""}`}>
              {isThis
                ? `Restante: ${formatDuration((rq?.finishesAt ?? nowMs) - nowMs)}`
                : `⏱ ${formatDuration(durMs)}`}
            </div>
          </div>
        ),
      };
    });

    return { widgets, totalItems: filtered.length, totalPages, safePage, filterChips };
  }

  if (activeMenu === "shipyard" || activeMenu === "defense") {
    const kind = activeMenu === "shipyard" ? "ship" : "defense";
    const ids = kind === "ship" ? SHIP_ORDER : DEFENSE_ORDER;
    const { slice, totalPages, safePage } = paginate(ids, page, cardCap);

    const widgets: OrbitalCardDescriptor[] = slice.map((uId) => {
      const isShip = kind === "ship";
      const def = isShip ? SHIP_DEFS[uId as ShipId] : DEFENSE_DEFS[uId as DefenseId];
      const owned = isShip
        ? activePlanet.ships[uId as ShipId] ?? 0
        : activePlanet.defenses[uId as DefenseId] ?? 0;
      const req = checkRequirements(def.requires, activePlanet.buildings, snapshot.player.techs);
      const qty = Math.max(1, p.unitQuantities[uId] ?? 1);
      const totalM = def.cost.metal * qty;
      const totalC = def.cost.crystal * qty;
      const totalD = def.cost.deuterium * qty;
      const canM = liveResources.metal >= totalM;
      const canC = liveResources.crystal >= totalC;
      const canD = liveResources.deuterium >= totalD;
      const unitMs = getUnitBuildDurationMs(
        def.cost,
        activePlanet.buildings.shipyard ?? 0,
        activePlanet.buildings.nanite_factory ?? 0,
        snapshot.universeSpeed,
      );
      const activeUnitJob = activePlanet.shipyardQueue.find(
        (j) => j.kind === kind && j.unitId === uId,
      );
      const maxAllowed = !isShip ? DEFENSE_DEFS[uId as DefenseId].maxCount : undefined;
      const atCap = maxAllowed !== undefined && owned >= maxAllowed;
      const key = `${kind}_${uId}`;
      const isExpanded = Boolean(p.expandedCards[key]);

      return {
        key,
        title: def.name,
        shortTitle: isShip
          ? (SHIP_COMPACT_LABELS[uId as ShipId] ?? def.shortName)
          : (DEFENSE_COMPACT_LABELS[uId as DefenseId] ?? def.shortName),
        badge: `${owned} un.`,
        locked: !req.met,
        widthKind: "compact",
        collapsible: true,
        expanded: isExpanded,
        content: (
          <div className="orbital-widget-stack">
            {isExpanded && (
              <>
                <div className="card-desc" style={{ marginTop: 0 }}>
                  {def.description}
                </div>
                <div className="card-desc" style={{ fontFamily: "var(--font-mono)", fontSize: 10 }}>
                  Atq {def.stats.attack} · Esc {def.stats.shield} · Cas {def.stats.hull}
                  {isShip ? ` · Carga ${SHIP_DEFS[uId as ShipId].cargo}` : ""}
                </div>
                <div className="cost-row">
                  {totalM > 0 && (
                    <span className={`cost-tag ${!canM ? "is-missing" : ""}`}>
                      M: {formatNumber(totalM)}
                    </span>
                  )}
                  {totalC > 0 && (
                    <span className={`cost-tag ${!canC ? "is-missing" : ""}`}>
                      C: {formatNumber(totalC)}
                    </span>
                  )}
                  {totalD > 0 && (
                    <span className={`cost-tag ${!canD ? "is-missing" : ""}`}>
                      D: {formatNumber(totalD)}
                    </span>
                  )}
                </div>
                {!req.met && (
                  <div className="card-desc" style={{ color: "#fca5a5" }}>
                    Requer: {req.missing.join(", ")}
                  </div>
                )}
                {maxAllowed === 1 ? (
                  <div className="card-desc">Máximo permitido: 1 unidade</div>
                ) : (
                  <div className="qty-controls">
                    <input
                      type="number"
                      min={1}
                      max={999}
                      className="qty-input"
                      value={qty}
                      onChange={(e) =>
                        p.setUnitQuantities((prev) => ({
                          ...prev,
                          [uId]: Math.max(1, Math.min(999, Number(e.target.value) || 1)),
                        }))
                      }
                    />
                    <button
                      type="button"
                      className="secondary-action"
                      style={{ padding: "4px 6px", fontSize: 10.5 }}
                      onClick={() =>
                        p.setUnitQuantities((prev) => ({ ...prev, [uId]: Math.min(999, qty + 5) }))
                      }
                    >
                      +5
                    </button>
                  </div>
                )}
              </>
            )}
            <div className="card-actions" style={{ marginTop: isExpanded ? 2 : 0 }}>
              <button
                type="button"
                className="secondary-action"
                style={{ padding: "5px 8px", fontSize: 11 }}
                onClick={() => {
                  p.onPlayClick();
                  p.onFocusUnit3D(kind, uId as ShipId | DefenseId);
                }}
                title="Inspecionar modelo 3D em órbita"
              >
                Ver 3D
              </button>
              <button
                type="button"
                className="primary-action"
                disabled={!req.met || atCap || !canM || !canC || !canD}
                onClick={() => {
                  p.onPlayBuildStart();
                  void postAction(
                    "/api/ogame/shipyard",
                    {
                      planetId: activePlanet.id,
                      kind,
                      unitId: uId,
                      quantity: maxAllowed === 1 ? 1 : qty,
                    },
                    `Produção iniciada: ${maxAllowed === 1 ? 1 : qty}× ${def.shortName}`,
                  );
                }}
              >
                {atCap ? "Construído" : "Evoluir"}
              </button>
            </div>
            <div className={`card-build-time ${activeUnitJob ? "is-active" : ""}`}>
              {activeUnitJob
                ? `Fila (${activeUnitJob.quantity}×): ${formatDuration(activeUnitJob.nextUnitAt - nowMs)}`
                : qty > 1 && isExpanded
                  ? `⏱ ${formatDuration(unitMs)}/un (${formatDuration(unitMs * qty)})`
                  : `⏱ ${formatDuration(unitMs)}`}
            </div>
          </div>
        ),
      };
    });

    const extraBarAction =
      activePlanet.shipyardQueue.length > 0 ? (
        <span className="queue-chip">
          Fila: {activePlanet.shipyardQueue[0].quantity}× (
          {formatDuration(activePlanet.shipyardQueue[0].nextUnitAt - nowMs)})
        </span>
      ) : undefined;

    return { widgets, totalItems: ids.length, totalPages, safePage, extraBarAction };
  }

  if (activeMenu === "dark_market") {
    const categoryLabel: Record<"boost" | "resource" | "fleet" | "planet", string> = {
      boost: "Aceleração",
      resource: "Suprimento",
      fleet: "Frota",
      planet: "Expansão",
    };
    const { slice, totalPages, safePage } = paginate(DARK_MARKET_ORDER, page, cardCap);

    const widgets: OrbitalCardDescriptor[] = slice.map((itemId: DarkMarketItemId) => {
      const item = DARK_MARKET_ITEMS[itemId];
      const canAfford = liveDarkMatter >= item.costDarkMatter;
      let precondError: string | null = null;
      if (itemId === "instant_build" && !activePlanet.buildingQueue) {
        precondError = "Sem obra ativa neste planeta";
      } else if (itemId === "instant_research" && !snapshot.player.researchQueue) {
        precondError = "Sem pesquisa ativa";
      } else if (itemId === "instant_shipyard" && activePlanet.shipyardQueue.length === 0) {
        precondError = "Fila do hangar vazia";
      }
      const key = `mn_${itemId}`;
      const isExpanded = Boolean(p.expandedCards[key]);

      return {
        key,
        title: item.name,
        shortTitle: DARK_COMPACT_LABELS[itemId] ?? item.name,
        badge: `${formatNumber(item.costDarkMatter)} MN`,
        locked: !canAfford,
        purple: true,
        widthKind: "compact",
        collapsible: true,
        expanded: isExpanded,
        content: (
          <div className="orbital-widget-stack">
            {isExpanded && (
              <>
                <div className="card-desc" style={{ marginTop: 0 }}>
                  {item.description}
                </div>
                <div className="cost-row">
                  <span className="cost-tag">{categoryLabel[item.category]}</span>
                  <span
                    className={`cost-tag ${!canAfford ? "is-missing" : ""}`}
                    style={canAfford ? { color: "#e9d5ff", fontWeight: 700 } : undefined}
                  >
                    Exclusivo: {formatNumber(item.costDarkMatter)} MN
                  </span>
                </div>
                {precondError && (
                  <div className="card-desc" style={{ color: "#fbbf24" }}>
                    {precondError}
                  </div>
                )}
              </>
            )}
            <div className="card-actions" style={{ marginTop: isExpanded ? 2 : 0 }}>
              <button
                type="button"
                className="secondary-action"
                style={{ padding: "5px 8px", fontSize: 11 }}
                onClick={() => {
                  p.onPlayClick();
                  p.onFocusBuilding("dark_matter_mine");
                }}
                title="Visualizar Mina de Matéria Negra no planeta 3D"
              >
                Ver 3D
              </button>
              <button
                type="button"
                className="primary-action mn-buy-btn"
                disabled={!canAfford || Boolean(precondError)}
                onClick={() => {
                  p.onPlayBuildStart();
                  void postAction("/api/ogame/dark-market", {
                    planetId: activePlanet.id,
                    itemId,
                  });
                }}
              >
                {isExpanded ? `Evoluir (${formatNumber(item.costDarkMatter)} MN)` : "Evoluir"}
              </button>
            </div>
            <div className="card-build-time">⚡ Instantâneo</div>
          </div>
        ),
      };
    });

    const extraBarAction = (
      <span className="queue-chip" style={{ color: "#d8b4fe" }}>
        Saldo: {formatNumber(liveDarkMatter)} MN (+{formatNumber(totalDarkMatterPerHour)}/h)
      </span>
    );

    return {
      widgets,
      totalItems: DARK_MARKET_ORDER.length,
      totalPages,
      safePage,
      extraBarAction,
    };
  }

  if (activeMenu === "fleet") {
    const travelableShips = SHIP_ORDER.filter((s) => s !== "solar_satellite");
    const maxFleets = 1 + (snapshot.player.techs.computer_tech ?? 0);

    const widgets: OrbitalCardDescriptor[] = [
      {
        key: "flt_ships",
        title: "Naves Disponíveis",
        badge: `${snapshot.fleets.length}/${maxFleets} slots`,
        widthKind: "standard",
        content: (
          <div className="orbital-scroll-list">
            {travelableShips.map((sId) => {
              const avail = activePlanet.ships[sId] ?? 0;
              const picked = p.fleetShips[sId] ?? 0;
              return (
                <div key={sId} className="fleet-ship-mini-row">
                  <div style={{ fontSize: 11 }}>
                    <div style={{ fontWeight: 600 }}>{SHIP_DEFS[sId].shortName}</div>
                    <div style={{ fontSize: 10, color: "var(--text-muted)" }}>Disp: {avail}</div>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 3 }}>
                    <input
                      type="number"
                      min={0}
                      max={avail}
                      className="qty-input"
                      style={{ width: 46, padding: "2px 4px" }}
                      value={picked}
                      disabled={avail === 0}
                      onChange={(e) =>
                        p.setFleetShips((prev) => ({
                          ...prev,
                          [sId]: Math.max(0, Math.min(avail, Number(e.target.value) || 0)),
                        }))
                      }
                    />
                    <button
                      type="button"
                      className="secondary-action"
                      style={{ padding: "2px 6px", fontSize: 10 }}
                      disabled={avail === 0}
                      onClick={() =>
                        p.setFleetShips((prev) => ({
                          ...prev,
                          [sId]: picked === avail ? 0 : avail,
                        }))
                      }
                    >
                      Máx
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ),
      },
      {
        key: "flt_target",
        title: "Destino & Missão",
        badge: `[${p.targetGalaxy}:${p.targetSystem}:${p.fleetMission === "expedition" ? 16 : p.targetPosition}]`,
        widthKind: "standard",
        content: (
          <div className="orbital-widget-stack">
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 6 }}>
              <label style={{ fontSize: 10.5, color: "var(--text-muted)" }}>
                Galáxia
                <input
                  type="number"
                  min={1}
                  max={GALAXY_COUNT}
                  className="text-input"
                  style={{ width: "100%", marginTop: 2 }}
                  value={p.targetGalaxy}
                  onChange={(e) => {
                    const nextGal = Math.max(
                      1,
                      Math.min(GALAXY_COUNT, Number(e.target.value) || 1),
                    );
                    p.setTargetGalaxy(nextGal);
                    p.onSwitchSystem(p.targetSystem, nextGal);
                  }}
                />
              </label>
              <label style={{ fontSize: 10.5, color: "var(--text-muted)" }}>
                Sistema
                <input
                  type="number"
                  min={1}
                  max={SYSTEMS_PER_GALAXY}
                  className="text-input"
                  style={{ width: "100%", marginTop: 2 }}
                  value={p.targetSystem}
                  onChange={(e) => {
                    const nextSys = Math.max(
                      1,
                      Math.min(SYSTEMS_PER_GALAXY, Number(e.target.value) || 1),
                    );
                    p.setTargetSystem(nextSys);
                    p.onSwitchSystem(nextSys, p.targetGalaxy);
                  }}
                />
              </label>
              <label style={{ fontSize: 10.5, color: "var(--text-muted)" }}>
                Posição
                <input
                  type="number"
                  min={1}
                  max={15}
                  className="text-input"
                  style={{ width: "100%", marginTop: 2 }}
                  value={p.targetPosition}
                  disabled={p.fleetMission === "expedition"}
                  onChange={(e) => {
                    const nextPos = Math.max(1, Math.min(15, Number(e.target.value) || 1));
                    p.setTargetPosition(nextPos);
                  }}
                />
              </label>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1.4fr 1fr", gap: 6 }}>
              <label style={{ fontSize: 10.5, color: "var(--text-muted)" }}>
                Missão
                <select
                  className="planet-select"
                  style={{ width: "100%", marginTop: 2 }}
                  value={p.fleetMission}
                  onChange={(e) => p.setFleetMission(e.target.value as FleetMissionKind)}
                >
                  <option value="attack">Atacar</option>
                  <option value="espionage">Espionar</option>
                  <option value="transport">Transportar</option>
                  <option value="deploy">Transferir</option>
                  <option value="recycle">Reciclar Destroços</option>
                  <option value="colonize">Colonizar</option>
                  <option value="expedition">Expedição</option>
                </select>
              </label>
              <label style={{ fontSize: 10.5, color: "var(--text-muted)" }}>
                Velocidade
                <select
                  className="planet-select"
                  style={{ width: "100%", marginTop: 2 }}
                  value={p.fleetSpeedPct}
                  onChange={(e) => p.setFleetSpeedPct(Number(e.target.value))}
                >
                  {[100, 90, 80, 70, 60, 50, 30, 10].map((v) => (
                    <option key={v} value={v}>
                      {v}%
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <button
              type="button"
              className="secondary-action"
              onClick={() => {
                p.onPlayClick();
                p.onSwitchSystem(p.targetSystem, p.targetGalaxy);
                p.onSwitchView("galaxy");
                p.onFocusGalaxySlot(
                  p.fleetMission === "expedition" ? 16 : p.targetPosition,
                  p.targetSystem,
                );
              }}
            >
              Visualizar Destino na Galáxia 3D
            </button>
          </div>
        ),
      },
      {
        key: "flt_launch",
        title: "Carga & Lançamento",
        badge: p.missionLabel(p.fleetMission),
        widthKind: "standard",
        content: (
          <div className="orbital-widget-stack">
            {(p.fleetMission === "transport" ||
              p.fleetMission === "deploy" ||
              p.fleetMission === "colonize") && (
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 5 }}>
                <input
                  type="number"
                  min={0}
                  className="text-input"
                  placeholder="Metal"
                  value={p.fleetCargo.metal || ""}
                  onChange={(e) =>
                    p.setFleetCargo((c) => ({
                      ...c,
                      metal: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                />
                <input
                  type="number"
                  min={0}
                  className="text-input"
                  placeholder="Cristal"
                  value={p.fleetCargo.crystal || ""}
                  onChange={(e) =>
                    p.setFleetCargo((c) => ({
                      ...c,
                      crystal: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                />
                <input
                  type="number"
                  min={0}
                  className="text-input"
                  placeholder="Deut."
                  value={p.fleetCargo.deuterium || ""}
                  onChange={(e) =>
                    p.setFleetCargo((c) => ({
                      ...c,
                      deuterium: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                />
              </div>
            )}

            <div className="cost-row">
              <span className="cost-tag">Ida: {formatDuration(p.fleetPreviewMetrics.durationMs)}</span>
              <span
                className={`cost-tag ${liveResources.deuterium < p.fleetPreviewMetrics.fuel ? "is-missing" : ""}`}
              >
                Comb: {formatNumber(p.fleetPreviewMetrics.fuel)} D
              </span>
              <span className="cost-tag">
                Carga: {formatNumber(p.fleetPreviewMetrics.cargoCap)}
              </span>
            </div>

            <button
              type="button"
              className="primary-action"
              disabled={
                p.fleetPreviewMetrics.durationMs === 0 ||
                liveResources.deuterium < p.fleetPreviewMetrics.fuel
              }
              onClick={() => {
                void postAction(
                  "/api/ogame/fleet",
                  {
                    planetId: activePlanet.id,
                    targetCoords: {
                      galaxy: p.targetGalaxy,
                      system: p.targetSystem,
                      position: p.fleetMission === "expedition" ? 16 : p.targetPosition,
                    },
                    mission: p.fleetMission,
                    ships: p.fleetShips,
                    cargo: p.fleetCargo,
                    speedPct: p.fleetSpeedPct,
                  },
                  `Frota lançada em missão de ${p.missionLabel(p.fleetMission)}!`,
                ).then((ok) => {
                  if (ok) {
                    p.onPlayFleetLaunch();
                    p.setFleetShips({});
                    p.setFleetCargo({ metal: 0, crystal: 0, deuterium: 0 });
                  }
                });
              }}
            >
              Enviar Frota
            </button>
          </div>
        ),
      },
      {
        key: "flt_active",
        title: "Frotas em Movimento",
        badge: `${snapshot.fleets.length}`,
        widthKind: "standard",
        content:
          snapshot.fleets.length === 0 ? (
            <div className="card-desc">Nenhuma frota em trânsito no momento.</div>
          ) : (
            <div className="orbital-scroll-list">
              {snapshot.fleets.map((f) => {
                const eta =
                  f.phase === "outbound" ? f.arrivalAt - nowMs : (f.returnAt ?? nowMs) - nowMs;
                const shipCount = Object.values(f.ships).reduce((a, b) => a + (b || 0), 0);
                return (
                  <div
                    key={f.id}
                    style={{
                      background: "#0a1220",
                      border: "1px solid rgba(56,189,248,0.22)",
                      borderRadius: 7,
                      padding: "6px 8px",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 6,
                    }}
                  >
                    <div>
                      <div style={{ fontSize: 11.5, fontWeight: 700 }}>
                        {p.missionLabel(f.mission)} · {shipCount} nave(s)
                      </div>
                      <div
                        style={{
                          fontSize: 10,
                          color: "var(--text-muted)",
                          fontFamily: "var(--font-mono)",
                        }}
                      >
                        {formatCoords(f.originCoords)} → {formatCoords(f.targetCoords)} (
                        {f.phase === "outbound" ? "Ida" : "Ret."})
                      </div>
                      <div
                        style={{
                          fontSize: 11,
                          color: "var(--accent-cyan)",
                          fontFamily: "var(--font-mono)",
                        }}
                      >
                        ETA: {formatDuration(eta)}
                      </div>
                    </div>
                    {f.phase === "outbound" && (
                      <button
                        type="button"
                        className="secondary-action"
                        style={{ padding: "4px 7px", fontSize: 10.5 }}
                        onClick={() => {
                          p.onPlayClick();
                          void postAction(
                            "/api/ogame/fleet/recall",
                            { fleetId: f.id },
                            "Frota chamada de volta!",
                          );
                        }}
                      >
                        Recolher
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          ),
      },
    ];

    return { widgets, totalItems: widgets.length, totalPages: 1, safePage: 0 };
  }

  if (activeMenu === "ranking") {
    const categories: Array<[RankingCategory, string]> = [
      ["total", "Total"],
      ["economy", "Economia"],
      ["research", "Pesquisa"],
      ["military", "Militar"],
      ["honor", "Honra"],
    ];
    const sorted = [...snapshot.rankings].sort(
      (a, b) => rankingValue(b, p.rankingCategory) - rankingValue(a, p.rankingCategory),
    );
    const selfIdx = sorted.findIndex((e) => e.id === snapshot.player.id);
    const selfEntry = selfIdx >= 0 ? sorted[selfIdx] : null;

    const filterChips = categories.map(([id, label]) => ({
      id,
      label,
      active: p.rankingCategory === id,
      onClick: () => {
        p.onPlayClick();
        p.setRankingCategory(id);
      },
    }));

    const widgets: OrbitalCardDescriptor[] = [
      {
        key: "rnk_board",
        title: "Ranking do Universo",
        badge: `${snapshot.rankings.length} comandantes`,
        widthKind: "wide",
        content: (
          <div className="orbital-scroll-list">
            <table className="galaxy-table" style={{ minWidth: 300, fontSize: 11 }}>
              <thead>
                <tr>
                  <th>#</th>
                  <th>Comandante</th>
                  <th>Pts</th>
                  <th>Honra</th>
                </tr>
              </thead>
              <tbody>
                {sorted.map((entry, idx) => (
                  <tr
                    key={entry.id}
                    className={entry.id === snapshot.player.id ? "ranking-self" : undefined}
                  >
                    <td style={{ fontFamily: "var(--font-mono)", fontWeight: 700 }}>{idx + 1}</td>
                    <td>
                      <span style={{ fontWeight: 700 }}>
                        {entry.commanderName}
                        {entry.id === snapshot.player.id ? " (você)" : ""}
                      </span>
                      {entry.isNpc && (
                        <span className="cost-tag" style={{ marginLeft: 5, fontSize: 9.5 }}>
                          NPC
                        </span>
                      )}
                    </td>
                    <td style={{ fontFamily: "var(--font-mono)" }}>
                      {formatNumber(rankingValue(entry, p.rankingCategory))}
                    </td>
                    <td
                      style={{
                        fontFamily: "var(--font-mono)",
                        color: entry.honor < 0 ? "#fca5a5" : "var(--accent-amber)",
                      }}
                    >
                      {entry.honor > 0 ? "+" : ""}
                      {formatNumber(entry.honor)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ),
      },
      {
        key: "rnk_self",
        title: "Posição Imperial",
        badge: selfIdx >= 0 ? `#${selfIdx + 1}` : "—",
        widthKind: "standard",
        content: selfEntry ? (
          <div className="orbital-widget-stack">
            <div className="stat-line">
              <span>Comandante</span>
              <strong>{selfEntry.commanderName}</strong>
            </div>
            <div className="stat-line">
              <span>Título de Honra</span>
              <strong style={{ color: "var(--accent-amber)" }}>{selfEntry.honorTitle}</strong>
            </div>
            <div className="stat-line">
              <span>Economia</span>
              <strong style={{ fontFamily: "var(--font-mono)" }}>
                {formatNumber(selfEntry.economyPoints)}
              </strong>
            </div>
            <div className="stat-line">
              <span>Pesquisa</span>
              <strong style={{ fontFamily: "var(--font-mono)" }}>
                {formatNumber(selfEntry.researchPoints)}
              </strong>
            </div>
            <div className="stat-line">
              <span>Militar</span>
              <strong style={{ fontFamily: "var(--font-mono)" }}>
                {formatNumber(selfEntry.militaryPoints)}
              </strong>
            </div>
            <div className="stat-line">
              <span>Total Geral</span>
              <strong style={{ fontFamily: "var(--font-mono)", color: "var(--accent-cyan)" }}>
                {formatNumber(selfEntry.points)} pts
              </strong>
            </div>
          </div>
        ) : (
          <div className="card-desc">Calculando classificação...</div>
        ),
      },
    ];

    return { widgets, totalItems: widgets.length, totalPages: 1, safePage: 0, filterChips };
  }

  if (activeMenu === "npcs") {
    const filters: Array<["all" | NpcTier, string]> = [
      ["all", "Todos"],
      ["pirate", "Piratas"],
      ["imperial", "Impérios"],
      ["abandoned", "Abandonados"],
    ];
    const dossiers = snapshot.npcDossiers.filter(
      (d) => p.npcTierFilter === "all" || d.tier === p.npcTierFilter,
    );
    const { slice, totalPages, safePage } = paginate(dossiers, page, 4);

    const filterChips = filters.map(([id, label]) => ({
      id,
      label,
      active: p.npcTierFilter === id,
      onClick: () => {
        p.onPlayClick();
        p.setNpcTierFilter(id);
      },
    }));

    const traitLabels: Array<[keyof NpcDossierView["traits"], string]> = [
      ["aggression", "Agressiv."],
      ["greed", "Ganância"],
      ["caution", "Cautela"],
      ["honor", "Honra"],
    ];

    const widgets: OrbitalCardDescriptor[] = slice.map((d) => ({
      key: `npc_${d.id}`,
      title: d.name,
      badge: d.tierLabel,
      locked: !d.active,
      widthKind: "standard",
      content: (
        <div className="orbital-widget-stack">
          <div style={{ fontSize: 10.5, color: "var(--accent-cyan)" }}>
            {d.archetypeLabel} · {d.title}
          </div>
          <div className="npc-dossier-meta">
            <span>{formatCoords(d.coords)}</span>
            <span>{d.moodLabel}</span>
            <span>{formatNumber(d.points)} pts</span>
          </div>
          <p className="npc-dossier-quote" style={{ fontSize: 10.5 }}>
            “{d.quote}”
          </p>
          <div className="npc-bar-group">
            {traitLabels.map(([key, label]) => (
              <div key={key} className="npc-bar-row">
                <span>{label}</span>
                <div className="npc-bar-track">
                  <div
                    className="npc-bar-fill"
                    style={{ width: `${Math.round(d.traits[key] * 100)}%` }}
                  />
                </div>
                <b>{Math.round(d.traits[key] * 100)}</b>
              </div>
            ))}
          </div>
          <div className="npc-dossier-learning">
            <span className="npc-learning-badge">
              {d.learningStage} ({formatNumber(d.xp)} XP)
            </span>
            <span>
              Raides {d.raidsWon}V/{d.raidsLost}D
            </span>
          </div>
          <div style={{ display: "flex", gap: 5, marginTop: 2 }}>
            <button
              type="button"
              className="secondary-action"
              style={{ flex: 1, padding: "4px 6px", fontSize: 10.5 }}
              onClick={() => {
                p.onPlayClick();
                p.onSwitchSystem(d.coords.system, d.coords.galaxy);
                p.onSwitchView("galaxy");
                p.onFocusGalaxySlot(d.coords.position, d.coords.system);
              }}
            >
              Ver Galáxia
            </button>
          </div>
        </div>
      ),
    }));

    return { widgets, totalItems: dossiers.length, totalPages, safePage, filterChips };
  }

  if (activeMenu === "reports") {
    const reports = snapshot.player.reports;
    const { slice, totalPages, safePage } = paginate(reports, page, cardCap);

    const widgets: OrbitalCardDescriptor[] =
      slice.length === 0
        ? [
            {
              key: "rep_empty",
              title: "Sem Relatórios",
              widthKind: "compact",
              content: (
                <div className="card-desc">
                  Nenhum relatório de combate, espionagem ou expedição registrado ainda.
                </div>
              ),
            },
          ]
        : slice.map((rep) => ({
            key: `rep_${rep.id}`,
            title: rep.title,
            badge: new Date(rep.createdAt).toLocaleTimeString("pt-BR", {
              hour: "2-digit",
              minute: "2-digit",
            }),
            highlighted: !rep.read,
            widthKind: "standard",
            content: (
              <div className="orbital-widget-stack">
                <div className="card-desc" style={{ color: "#e2e8f0", marginTop: 0 }}>
                  {rep.summary}
                </div>
                {rep.rounds && rep.rounds.length > 0 && (
                  <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                    {rep.rounds.map((r) => (
                      <span key={r.round} className="cost-tag" style={{ fontSize: 10 }}>
                        R{r.round}: {r.attackerRemainingCount}×{r.defenderRemainingCount}
                      </span>
                    ))}
                  </div>
                )}
                {rep.espionageData?.ships && (
                  <div style={{ fontSize: 10.5, color: "var(--text-muted)" }}>
                    <strong>Frota:</strong>{" "}
                    {Object.entries(rep.espionageData.ships)
                      .filter(([, c]) => (c ?? 0) > 0)
                      .map(([k, c]) => `${SHIP_DEFS[k as ShipId]?.shortName ?? k}: ${c}`)
                      .join(", ") || "Nenhuma nave"}
                  </div>
                )}
              </div>
            ),
          }));

    const extraBarAction =
      p.unreadReports > 0 ? (
        <button
          type="button"
          className="secondary-action"
          style={{ padding: "4px 9px", fontSize: 11 }}
          onClick={() =>
            void postAction("/api/ogame/reports/read", {}, "Relatórios marcados como lidos.")
          }
        >
          Marcar lidos ({p.unreadReports})
        </button>
      ) : undefined;

    return {
      widgets,
      totalItems: reports.length,
      totalPages,
      safePage,
      extraBarAction,
    };
  }

  // Fallback for "galaxy" table widget when toggled via Lista button
  const galSlots = snapshot.activeSystem.slots;
  const widgets: OrbitalCardDescriptor[] = [
    {
      key: "gal_table",
      title: `Sistema [${p.galaxyId}:${p.galaxySystem}]`,
      badge: `${galSlots.filter((s) => s.planetId).length} planetas`,
      widthKind: "wide",
      content: (
        <div className="orbital-scroll-list">
          <table className="galaxy-table" style={{ minWidth: 360, fontSize: 11 }}>
            <thead>
              <tr>
                <th>Pos</th>
                <th>Planeta</th>
                <th>Comandante</th>
                <th>Ações</th>
              </tr>
            </thead>
            <tbody>
              {galSlots.map((slot) => (
                <tr key={slot.position}>
                  <td style={{ fontFamily: "var(--font-mono)", fontWeight: 700 }}>
                    {slot.position}
                  </td>
                  <td>
                    {slot.planetId ? (
                      <span
                        style={{
                          fontWeight: 700,
                          color: slot.isOwn ? "var(--accent-emerald)" : "#f8fafc",
                        }}
                      >
                        {slot.name} {slot.hasMoon ? "🌙" : ""}
                      </span>
                    ) : (
                      <span style={{ color: "var(--text-muted)" }}>— Livre —</span>
                    )}
                  </td>
                  <td>{slot.ownerName ?? "—"}</td>
                  <td>
                    <div style={{ display: "flex", gap: 4 }}>
                      {slot.planetId && !slot.isOwn && (
                        <>
                          <button
                            type="button"
                            className="secondary-action"
                            style={{ padding: "2px 6px", fontSize: 10 }}
                            onClick={() => p.onQuickMissionFromGalaxy(slot.position, "espionage")}
                          >
                            Esp.
                          </button>
                          <button
                            type="button"
                            className="secondary-action"
                            style={{
                              padding: "2px 6px",
                              fontSize: 10,
                              borderColor: "rgba(239,68,68,0.45)",
                              color: "#fca5a5",
                            }}
                            onClick={() => p.onQuickMissionFromGalaxy(slot.position, "attack")}
                          >
                            Atq.
                          </button>
                        </>
                      )}
                      {!slot.planetId && (
                        <button
                          type="button"
                          className="secondary-action"
                          style={{ padding: "2px 6px", fontSize: 10 }}
                          onClick={() => p.onQuickMissionFromGalaxy(slot.position, "colonize")}
                        >
                          Col.
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ),
    },
  ];

  return { widgets, totalItems: 1, totalPages: 1, safePage: 0 };
}
