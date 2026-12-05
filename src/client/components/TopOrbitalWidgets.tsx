import React from "react";
import { formatCoords, UNIVERSE_SPEEDS } from "../../shared/ogame_catalog";
import type { OgameClientSnapshot, PlanetRates, PlanetState } from "../../types";
import type { ViewMode } from "../ogame_engine";
import { OrbitalWidget } from "./OrbitalWidget";
import {
  computeTopWidgetDefaultPositions,
  type DockTab,
  renderNavIcon,
  type TopControlSpec,
  type WidgetNormPos,
  type WidgetSize,
} from "./orbitalLayout";

interface TopOrbitalWidgetsProps {
  snapshot: OgameClientSnapshot | null;
  activePlanet: (PlanetState & { rates: PlanetRates }) | null;
  activeMenu: DockTab | null;
  activeMenuLabel: string | null;
  activeResourceFilter?: string;
  viewMode: ViewMode;
  stageWidth: number;
  stageHeight: number;
  topCustomPositions: Record<string, WidgetNormPos>;
  topCustomSizes?: Record<string, WidgetSize>;
  liveResources: { metal: number; crystal: number; deuterium: number };
  liveDarkMatter: number;
  totalDarkMatterPerHour: number;
  energyNet: number;
  globeFillStats: { fillRatio: number; globeScale: number };
  organizeMode: boolean;
  hasCustomLayout: boolean;
  planetAutoSpin: boolean;
  muted: boolean;
  isInstalled: boolean;
  isInstallable: boolean;
  formatNumber: (n: number) => string;
  onMoveTopWidget: (widgetKey: string, nextPos: WidgetNormPos) => void;
  onResizeTopWidget?: (widgetKey: string, nextSize: WidgetSize, nextPos: WidgetNormPos) => void;
  onSelectPlanet: (planetId: string) => void;
  onChangeSpeed: (speed: number) => void;
  onBackToSectors: () => void;
  onToggleOrganize: () => void;
  onResetLayout: () => void;
  onSelectResource: (
    resourceKey: "metal" | "crystal" | "deuterium" | "dark_matter" | "energy" | "space",
  ) => void;
  onTogglePlanetSpin: () => void;
  onToggleMuted: () => void;
  onHideHud: () => void;
  onInstallApp: () => void;
}

export function TopOrbitalWidgets({
  snapshot,
  activePlanet,
  activeMenu,
  activeMenuLabel,
  activeResourceFilter,
  viewMode,
  stageWidth,
  stageHeight,
  topCustomPositions,
  topCustomSizes,
  liveResources,
  liveDarkMatter,
  totalDarkMatterPerHour,
  energyNet,
  globeFillStats,
  organizeMode,
  hasCustomLayout,
  planetAutoSpin,
  muted,
  isInstalled,
  isInstallable,
  formatNumber,
  onMoveTopWidget,
  onResizeTopWidget,
  onSelectPlanet,
  onChangeSpeed,
  onBackToSectors,
  onToggleOrganize,
  onResetLayout,
  onSelectResource,
  onTogglePlanetSpin,
  onToggleMuted,
  onHideHud,
  onInstallApp,
}: TopOrbitalWidgetsProps) {
  const controlDefs: Array<
    TopControlSpec & {
      label: React.ReactNode;
      className?: string;
      title: string;
      allowActivateInOrganize?: boolean;
      onClick: () => void;
    }
  > = [];

  if (activeMenu !== null || viewMode === "galaxy") {
    controlDefs.push({
      key: "top_back",
      estWidth: activeMenuLabel ? 128 : 94,
      className: "is-active",
      title: "Voltar aos setores ao redor do planeta (ou arraste para mover)",
      label: (
        <>
          {activeMenu && (
            <span className="orbital-btn-icon">{renderNavIcon(activeMenu, 13)}</span>
          )}
          <span>← Setores</span>
        </>
      ),
      onClick: onBackToSectors,
    });
  }

  if (viewMode === "planet") {
    controlDefs.push({
      key: "top_organize",
      estWidth: 94,
      className: `is-amber ${organizeMode ? "is-active" : ""}`,
      allowActivateInOrganize: true,
      title: "Ativar/desativar modo de organização dos widgets",
      label: organizeMode ? "Concluir" : "Organizar",
      onClick: onToggleOrganize,
    });

    if (organizeMode || hasCustomLayout) {
      controlDefs.push({
        key: "top_reset",
        estWidth: 74,
        allowActivateInOrganize: true,
        title: "Restaurar todos os widgets para o anel orbital padrão",
        label: "Resetar",
        onClick: onResetLayout,
      });
    }

    controlDefs.push({
      key: "top_spin",
      estWidth: 98,
      className: `is-purple ${planetAutoSpin ? "is-active" : ""}`,
      title: "Ativar ou pausar giro orbital suave do planeta (ou arraste para mover)",
      label: planetAutoSpin ? "Giro Ativo" : "Giro Orbital",
      onClick: onTogglePlanetSpin,
    });
  }

  controlDefs.push({
    key: "top_sound",
    estWidth: 76,
    title: muted ? "Ativar áudio (ou arraste para mover)" : "Silenciar áudio (ou arraste para mover)",
    label: muted ? "Som Off" : "Som On",
    onClick: onToggleMuted,
  });

  controlDefs.push({
    key: "top_hide",
    estWidth: 72,
    title: "Ocultar painel (tecla H)",
    label: "Ocultar",
    onClick: onHideHud,
  });

  if (!isInstalled) {
    controlDefs.push({
      key: "top_install",
      estWidth: 98,
      className: "install-app-btn",
      title: "Instalar versão Android / App na tela inicial",
      label: isInstallable ? "Instalar App" : "App Android",
      onClick: onInstallApp,
    });
  }

  const defaults = computeTopWidgetDefaultPositions(stageWidth, stageHeight, controlDefs);
  const posOf = (key: string): WidgetNormPos =>
    topCustomPositions[key] ?? defaults[key] ?? { nx: 0.5, ny: 0.08 };

  const resourceItems: Array<{
    key: string;
    filterKey: "metal" | "crystal" | "deuterium" | "dark_matter" | "energy" | "space";
    label: string;
    swatch: string;
    value: string;
    rate: string;
    rateNegative?: boolean;
    isPurple?: boolean;
    title: string;
    onClick: () => void;
  }> = activePlanet
    ? [
        {
          key: "res_metal",
          filterKey: "metal",
          label: "Metal",
          swatch: "#94a3b8",
          value: formatNumber(liveResources.metal),
          rate: `+${formatNumber(activePlanet.rates.metalPerHour)}/h`,
          title: "Clique para abrir Mina e Armazém de Metal (ou arraste para organizar)",
          onClick: () => onSelectResource("metal"),
        },
        {
          key: "res_crystal",
          filterKey: "crystal",
          label: "Cristal",
          swatch: "#38bdf8",
          value: formatNumber(liveResources.crystal),
          rate: `+${formatNumber(activePlanet.rates.crystalPerHour)}/h`,
          title: "Clique para abrir Mina e Armazém de Cristal (ou arraste para organizar)",
          onClick: () => onSelectResource("crystal"),
        },
        {
          key: "res_deuterium",
          filterKey: "deuterium",
          label: "Deutério",
          swatch: "#2dd4bf",
          value: formatNumber(liveResources.deuterium),
          rate: `+${formatNumber(activePlanet.rates.deuteriumPerHour)}/h`,
          title: "Clique para abrir Sintetizador e Tanque de Deutério (ou arraste para organizar)",
          onClick: () => onSelectResource("deuterium"),
        },
        {
          key: "res_dark_matter",
          filterKey: "dark_matter",
          label: "Matéria Negra",
          swatch: "#a855f7",
          value: formatNumber(liveDarkMatter),
          rate:
            totalDarkMatterPerHour > 0
              ? `+${formatNumber(totalDarkMatterPerHour)}/h · Mina`
              : "Mina MN",
          isPurple: true,
          title: "Clique para abrir Mina de Matéria Negra (ou arraste para mover)",
          onClick: () => onSelectResource("dark_matter"),
        },
        {
          key: "res_energy",
          filterKey: "energy",
          label: "Energia",
          swatch: "#fbbf24",
          value: energyNet >= 0 ? `+${formatNumber(energyNet)}` : formatNumber(energyNet),
          rate: `${activePlanet.rates.energyProduced}/${activePlanet.rates.energyConsumed}`,
          rateNegative: energyNet < 0,
          title: "Clique para abrir Planta Solar e Reator de Fusão (ou arraste para organizar)",
          onClick: () => onSelectResource("energy"),
        },
        {
          key: "res_space",
          filterKey: "space",
          label: "Espaço",
          swatch: "#60a5fa",
          value: `${Math.round(globeFillStats.fillRatio * 100)}%`,
          rate: `${globeFillStats.globeScale.toFixed(2)}×`,
          title: "Clique para abrir Armazéns do planeta (ou arraste para organizar)",
          onClick: () => onSelectResource("space"),
        },
      ]
    : [];

  return (
    <>
      {/* Draggable & Resizable Empire / Colony / Speed Widget */}
      <OrbitalWidget
        widgetKey="top_empire"
        position={posOf("top_empire")}
        customSize={topCustomSizes?.top_empire}
        stageWidth={stageWidth}
        stageHeight={stageHeight}
        organizeMode={organizeMode}
        dragBehavior="handle"
        minWidth={170}
        minHeight={32}
        className="orbital-top-widget orbital-empire-pill is-top-layer"
        title="Arraste para mover ou pelas bordas para redimensionar"
        onMove={onMoveTopWidget}
        onResize={onResizeTopWidget}
      >
        <span className="orbital-sector-grip" data-orbital-handle="true" aria-hidden="true">
          ⋮⋮
        </span>
        <div className="brand-badge" data-orbital-handle="true">
          <div className="brand-mark">OX</div>
          <span className="brand-title">Ogamex Pro</span>
        </div>

        {snapshot && (
          <>
            <select
              className="planet-select"
              value={activePlanet?.id ?? ""}
              onChange={(e) => onSelectPlanet(e.target.value)}
              aria-label="Selecionar colônia"
            >
              {snapshot.planets.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} {formatCoords(p.coords)}
                </option>
              ))}
            </select>

            <div className="speed-group" title="Velocidade do Universo">
              {UNIVERSE_SPEEDS.map((spd) => (
                <button
                  key={spd}
                  type="button"
                  className={`speed-btn ${snapshot.universeSpeed === spd ? "is-active" : ""}`}
                  onClick={() => onChangeSpeed(spd)}
                >
                  {spd}x
                </button>
              ))}
            </div>
          </>
        )}
      </OrbitalWidget>

      {/* Independent Draggable Control Button Widgets */}
      {controlDefs.map((ctrl) => (
        <OrbitalWidget
          key={ctrl.key}
          widgetKey={ctrl.key}
          position={posOf(ctrl.key)}
          customSize={topCustomSizes?.[ctrl.key]}
          stageWidth={stageWidth}
          stageHeight={stageHeight}
          organizeMode={organizeMode}
          dragBehavior="anywhere"
          allowActivateInOrganize={ctrl.allowActivateInOrganize}
          minWidth={62}
          minHeight={26}
          className={`orbital-top-widget orbital-ctrl-widget is-top-layer ${ctrl.className ?? ""}`}
          title={ctrl.title}
          onMove={onMoveTopWidget}
          onResize={onResizeTopWidget}
          onActivate={ctrl.onClick}
        >
          <span className="orbital-mini-grip" aria-hidden="true">
            ⋮
          </span>
          <span className="orbital-ctrl-text">{ctrl.label}</span>
        </OrbitalWidget>
      ))}

      {/* Independent Draggable Resource Widgets Above Planet Circumference */}
      {resourceItems.map((res) => (
        <OrbitalWidget
          key={res.key}
          widgetKey={res.key}
          position={posOf(res.key)}
          customSize={topCustomSizes?.[res.key]}
          stageWidth={stageWidth}
          stageHeight={stageHeight}
          organizeMode={organizeMode}
          dragBehavior="anywhere"
          minWidth={84}
          minHeight={36}
          className={`orbital-top-widget orbital-res-widget is-top-layer is-resource-btn ${
            res.isPurple ? "is-interactive-btn" : ""
          } ${
            activeMenu === "resources" && activeResourceFilter === res.filterKey
              ? res.isPurple
                ? "is-purple-active"
                : "is-resource-active"
              : ""
          }`}
          title={res.title}
          onMove={onMoveTopWidget}
          onResize={onResizeTopWidget}
          onActivate={res.onClick}
        >
          <span className="res-swatch" style={{ background: res.swatch }} />
          <div className="res-meta">
            <span className="res-label">{res.label}</span>
            <span className="res-val" style={res.isPurple ? { color: "#e9d5ff" } : undefined}>
              {res.value}
            </span>
            <span
              className={`res-rate ${res.rateNegative ? "is-negative" : ""}`}
              style={res.isPurple ? { color: "#c084fc" } : undefined}
            >
              {res.rate}
            </span>
          </div>
        </OrbitalWidget>
      ))}
    </>
  );
}
