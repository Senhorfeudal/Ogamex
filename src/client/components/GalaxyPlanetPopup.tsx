import React from "react";
import { biomeLabel } from "../../shared/ogame_catalog";
import type {
  FleetMissionKind,
  GalaxySlotView,
  NpcDossierView,
  OgameClientSnapshot,
} from "../../types";
import type { GalaxyPlanetOverlayTarget } from "../ogame_engine";

interface GalaxyPlanetPopupProps {
  snapshot: OgameClientSnapshot;
  galaxyOverlay: GalaxyPlanetOverlayTarget;
  slot: GalaxySlotView;
  npc: NpcDossierView | null;
  traffic: { enemyCount: number; ownCount: number; nearestArrivalAt: number | null } | null;
  nowMs: number;
  formatNumber: (n: number) => string;
  formatDuration: (ms: number) => string;
  onClose: () => void;
  onQuickMission: (pos: number, mission: FleetMissionKind) => void;
  onInspectOwnPlanet: (planetId: string) => void;
}

export function GalaxyPlanetPopup({
  snapshot,
  galaxyOverlay,
  slot,
  npc,
  traffic,
  nowMs,
  formatNumber,
  formatDuration,
  onClose,
  onQuickMission,
  onInspectOwnPlanet,
}: GalaxyPlanetPopupProps) {
  const winW = typeof window !== "undefined" ? window.innerWidth : 1200;
  const winH = typeof window !== "undefined" ? window.innerHeight : 800;
  const cardW = winW < 640 ? Math.min(266, winW - 32) : 292;
  const leftSafe = 14;
  const fitsRight = galaxyOverlay.screenX + 28 + cardW <= winW - 14;
  const cardLeft = fitsRight
    ? Math.max(leftSafe, Math.min(winW - cardW - 14, galaxyOverlay.screenX + 28))
    : Math.max(leftSafe, galaxyOverlay.screenX - cardW - 28);
  const cardTop = Math.max(106, Math.min(winH - 310, galaxyOverlay.screenY - 90));
  const ownedPlanet = slot.isOwn
    ? snapshot.planets.find((p) => p.id === slot.planetId)
    : undefined;

  return (
    <aside
      className={`galaxy-planet-popup hud-interactive ${fitsRight ? "is-right" : "is-left"}`}
      style={{
        left: Math.round(cardLeft),
        top: Math.round(cardTop),
        width: cardW,
      }}
      aria-label={`Informações do planeta ${slot.name ?? slot.position}`}
    >
      <div className="galaxy-popup-head">
        <div style={{ minWidth: 0 }}>
          <div className="galaxy-popup-title">
            {slot.planetId ? `${slot.name}${slot.hasMoon ? " 🌙" : ""}` : "Espaço Livre"}
          </div>
          <div className="galaxy-popup-coords">
            [{snapshot.activeSystem.galaxy}:{snapshot.activeSystem.system}:{slot.position}]
            {slot.biome ? ` · ${biomeLabel(slot.biome)}` : ""}
            {slot.temperatureMax !== null ? ` · ${slot.temperatureMax}°C` : ""}
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
          <span className="galaxy-popup-reason">
            {galaxyOverlay.reason === "proximity" ? "Proximidade" : "Selecionado"}
          </span>
          <button
            type="button"
            className="galaxy-popup-close"
            aria-label="Fechar painel do planeta"
            onClick={onClose}
          >
            ✕
          </button>
        </div>
      </div>

      {traffic && (
        <div
          className={`galaxy-popup-traffic ${
            traffic.enemyCount > 0 && traffic.ownCount > 0
              ? "is-combat"
              : traffic.enemyCount > 0
                ? "is-enemy"
                : "is-own"
          }`}
        >
          <span>
            {traffic.enemyCount > 0 && traffic.ownCount > 0
              ? `⚔️ ${traffic.enemyCount} inim. · ${traffic.ownCount} própr.`
              : traffic.enemyCount > 0
                ? `⚠️ ${traffic.enemyCount} frota(s) inimiga(s)`
                : `🚀 ${traffic.ownCount} frota(s) em rota`}
          </span>
          {traffic.nearestArrivalAt !== null && (
            <span style={{ fontFamily: "var(--font-mono)" }}>
              {formatDuration(traffic.nearestArrivalAt - nowMs)}
            </span>
          )}
        </div>
      )}

      {slot.debris && (
        <div className="galaxy-popup-debris">
          Destroços: {formatNumber(slot.debris.metal)}M · {formatNumber(slot.debris.crystal)}C
        </div>
      )}

      {slot.planetId && !npc && (
        <div className="galaxy-popup-owner">
          <span>{slot.isOwn ? "Sua Colônia" : slot.ownerName ?? "Comandante"}</span>
          <span style={{ fontFamily: "var(--font-mono)", color: "var(--accent-amber)" }}>
            {formatNumber(slot.points)} pts
          </span>
        </div>
      )}

      {npc && (
        <div className="galaxy-popup-npc">
          <div className="galaxy-popup-npc-head">
            <div>
              <div style={{ fontWeight: 700, fontSize: 12.5, color: "#f8fafc" }}>{npc.name}</div>
              <div style={{ fontSize: 10.5, color: "var(--accent-cyan)" }}>
                {npc.archetypeLabel} · {npc.title}
              </div>
            </div>
            <span className={`npc-tier-badge is-${npc.tier}`}>{npc.tierLabel}</span>
          </div>

          <div className="galaxy-popup-npc-stats">
            <span>{formatNumber(npc.points)} pts</span>
            <span>Humor: {npc.moodLabel}</span>
            <span>
              Honra {npc.honor >= 0 ? "+" : ""}
              {formatNumber(npc.honor)}
            </span>
          </div>

          <div className="galaxy-popup-npc-stats">
            <span style={{ color: "#fde68a", fontWeight: 700 }}>
              {npc.learningStage} ({formatNumber(npc.xp)} XP)
            </span>
            <span>
              Raides {npc.raidsWon}V/{npc.raidsLost}D
            </span>
          </div>

          <div className="galaxy-popup-traits">
            {(
              [
                ["Agressiv.", npc.traits.aggression],
                ["Ganância", npc.traits.greed],
                ["Cautela", npc.traits.caution],
                ["Honra", npc.traits.honor],
              ] as const
            ).map(([label, val]) => (
              <div key={label} className="npc-bar-row">
                <span>{label}</span>
                <div className="npc-bar-track">
                  <div className="npc-bar-fill" style={{ width: `${Math.round(val * 100)}%` }} />
                </div>
                <b>{Math.round(val * 100)}</b>
              </div>
            ))}
          </div>

          <p className="galaxy-popup-quote">“{npc.quote}”</p>
          <div className="galaxy-popup-last">
            {npc.lastAction}
            {npc.grudgeName ? ` · Rancor: ${npc.grudgeName}` : ""}
          </div>
        </div>
      )}

      <div className="galaxy-popup-actions">
        {slot.planetId && !slot.isOwn && (
          <>
            <button
              type="button"
              className="secondary-action"
              onClick={() => onQuickMission(slot.position, "espionage")}
            >
              Espionar
            </button>
            <button
              type="button"
              className="primary-action"
              style={{
                background: "#b91c1c",
                borderColor: "rgba(248, 113, 113, 0.65)",
              }}
              onClick={() => onQuickMission(slot.position, "attack")}
            >
              Atacar
            </button>
          </>
        )}

        {slot.isOwn && (
          <>
            <button
              type="button"
              className="secondary-action"
              onClick={() => onQuickMission(slot.position, "transport")}
            >
              Transportar
            </button>
            <button
              type="button"
              className="secondary-action"
              onClick={() => onQuickMission(slot.position, "deploy")}
            >
              Transferir
            </button>
            {ownedPlanet && (
              <button
                type="button"
                className="primary-action"
                onClick={() => onInspectOwnPlanet(ownedPlanet.id)}
              >
                Ver Planeta
              </button>
            )}
          </>
        )}

        {!slot.planetId && (
          <>
            <button
              type="button"
              className="primary-action"
              onClick={() => onQuickMission(slot.position, "colonize")}
            >
              Colonizar
            </button>
            <button
              type="button"
              className="secondary-action"
              onClick={() => onQuickMission(slot.position, "expedition")}
            >
              Expedição
            </button>
          </>
        )}

        {slot.debris && (
          <button
            type="button"
            className="secondary-action"
            style={{ borderColor: "rgba(245,158,11,0.55)", color: "#fde68a" }}
            onClick={() => onQuickMission(slot.position, "recycle")}
          >
            Reciclar
          </button>
        )}
      </div>
    </aside>
  );
}
