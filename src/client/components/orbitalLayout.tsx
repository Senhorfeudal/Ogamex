import React from "react";
import { getOrbitalArenaGeometry } from "../../shared/orbital_arena";

export type DockTab =
  | "overview"
  | "resources"
  | "facilities"
  | "research"
  | "shipyard"
  | "defense"
  | "fleet"
  | "galaxy"
  | "ranking"
  | "npcs"
  | "reports"
  | "dark_market";

export interface NavTabMeta {
  id: DockTab;
  label: string;
  shortLabel: string;
  accent?: "purple";
}

export const NAV_TABS: NavTabMeta[] = [
  { id: "overview", label: "Visão Geral", shortLabel: "Visão" },
  { id: "resources", label: "Recursos", shortLabel: "Recursos" },
  { id: "facilities", label: "Instalações", shortLabel: "Instal." },
  { id: "research", label: "Pesquisa", shortLabel: "Pesquisa" },
  { id: "shipyard", label: "Hangar", shortLabel: "Hangar" },
  { id: "defense", label: "Defesa", shortLabel: "Defesa" },
  { id: "fleet", label: "Frota", shortLabel: "Frota" },
  { id: "galaxy", label: "Galáxia", shortLabel: "Galáxia" },
  { id: "ranking", label: "Ranking", shortLabel: "Ranking" },
  { id: "npcs", label: "IA NPCs", shortLabel: "NPCs" },
  { id: "reports", label: "Relatórios", shortLabel: "Relat." },
  { id: "dark_market", label: "Comércio MN", shortLabel: "Comércio", accent: "purple" },
];

export const RESOURCE_WIDGET_KEYS = [
  "res_metal",
  "res_crystal",
  "res_deuterium",
  "res_dark_matter",
  "res_energy",
  "res_space",
] as const;

export interface WidgetNormPos {
  nx: number;
  ny: number;
}

export interface WidgetSize {
  w: number;
  h: number;
}

export type OrbitalWidgetLayoutMap = Record<string, Record<string, WidgetNormPos>>;
export type OrbitalWidgetSizeMap = Record<string, Record<string, WidgetSize>>;

export const ORBITAL_LAYOUT_STORAGE_KEY = "ogamex_orbital_widgets_v3";
export const ORBITAL_SIZE_STORAGE_KEY = "ogamex_orbital_sizes_v1";

export function loadOrbitalLayouts(): OrbitalWidgetLayoutMap {
  try {
    if (typeof localStorage === "undefined") return {};
    const raw = localStorage.getItem(ORBITAL_LAYOUT_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return {};
    return parsed as OrbitalWidgetLayoutMap;
  } catch {
    return {};
  }
}

export function saveOrbitalLayouts(layouts: OrbitalWidgetLayoutMap): void {
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(ORBITAL_LAYOUT_STORAGE_KEY, JSON.stringify(layouts));
    }
  } catch {
    // Ignore storage quota / sandbox restrictions
  }
}

export function loadOrbitalSizes(): OrbitalWidgetSizeMap {
  try {
    if (typeof localStorage === "undefined") return {};
    const raw = localStorage.getItem(ORBITAL_SIZE_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return {};
    return parsed as OrbitalWidgetSizeMap;
  } catch {
    return {};
  }
}

export function saveOrbitalSizes(sizes: OrbitalWidgetSizeMap): void {
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(ORBITAL_SIZE_STORAGE_KEY, JSON.stringify(sizes));
    }
  } catch {
    // Ignore storage quota / sandbox restrictions
  }
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function getCardAngles(total: number, isPortrait: boolean): number[] {
  if (isPortrait) {
    if (total <= 1) return [-Math.PI / 2];
    if (total === 2) return [-Math.PI / 2, Math.PI / 2];
    if (total === 3) return [-Math.PI * 0.72, -Math.PI * 0.28, Math.PI * 0.5];
    if (total === 4) {
      return [-Math.PI * 0.74, -Math.PI * 0.26, Math.PI * 0.26, Math.PI * 0.74];
    }
    if (total === 5) {
      return [-Math.PI / 2, -Math.PI * 0.78, -Math.PI * 0.22, Math.PI * 0.25, Math.PI * 0.75];
    }
    if (total === 6) {
      return [
        -Math.PI * 0.8,
        -Math.PI / 2,
        -Math.PI * 0.2,
        Math.PI * 0.2,
        Math.PI / 2,
        Math.PI * 0.8,
      ];
    }
  }
  if (total <= 1) return [Math.PI];
  if (total === 2) return [Math.PI, 0];
  if (total === 3) return [(-Math.PI * 3) / 4, -Math.PI / 4, Math.PI / 2];
  if (total === 4) {
    return [(-Math.PI * 3) / 4, -Math.PI / 4, Math.PI / 4, (Math.PI * 3) / 4];
  }
  if (total === 5) {
    return [Math.PI, (-Math.PI * 2) / 3, -Math.PI / 3, Math.PI / 5, (Math.PI * 4) / 5];
  }
  return Array.from(
    { length: total },
    (_, i) => -Math.PI / 2 + Math.PI / total + (i / total) * Math.PI * 2,
  );
}

/**
 * Aligns all sector buttons and menu option cards strictly along the outer
 * circumference around the 3D planet center `(arena.cx, arena.cy)` so the
 * planet remains unobstructed in the center.
 */
export function computeRingSlotPosition(
  index: number,
  total: number,
  stageW: number,
  stageH: number,
  variant: "sector" | "card",
): WidgetNormPos {
  const safeTotal = Math.max(1, total);
  const arena = getOrbitalArenaGeometry(stageW, stageH);

  if (variant === "sector") {
    const angle = -Math.PI / 2 + (index / safeTotal) * Math.PI * 2;
    const x = arena.cx + Math.cos(angle) * arena.sectorRadius;
    const y = arena.cy + Math.sin(angle) * arena.sectorRadius;
    return {
      nx: clamp(x / arena.width, 0.06, 0.94),
      ny: clamp(y / arena.height, (arena.topReserve + 18) / arena.height, 0.94),
    };
  }

  const angles = getCardAngles(safeTotal, arena.width < 680);
  const angle = angles[index % angles.length];
  const x = arena.cx + Math.cos(angle) * arena.cardRadiusX;
  const y = arena.cy + Math.sin(angle) * arena.cardRadiusY;
  return {
    nx: clamp(x / arena.width, 0.08, 0.92),
    ny: clamp(y / arena.height, (arena.topReserve + 44) / arena.height, 0.89),
  };
}

export interface TopControlSpec {
  key: string;
  estWidth: number;
}

/**
 * Computes default non-overlapping positions strictly above the planet menu
 * circumference for the Empire selector, Control buttons, and all 6 Resources.
 */
export function computeTopWidgetDefaultPositions(
  stageW: number,
  stageH: number,
  controls: TopControlSpec[],
): Record<string, WidgetNormPos> {
  const W = Math.max(320, stageW);
  const H = Math.max(320, stageH);
  const out: Record<string, WidgetNormPos> = {};

  if (W >= 960) {
    // Row 1: Empire widget on top-left, Control button widgets cleanly aligned top-right
    out.top_empire = {
      nx: clamp(190 / W, 0.08, 0.35),
      ny: clamp(24 / H, 0.03, 0.14),
    };

    const row1Y = clamp(24 / H, 0.03, 0.14);
    let cursorRight = W - 14;
    for (let i = controls.length - 1; i >= 0; i--) {
      const c = controls[i];
      const cx = cursorRight - c.estWidth / 2;
      out[c.key] = {
        nx: clamp(cx / W, 0.34, 0.96),
        ny: row1Y,
      };
      cursorRight -= c.estWidth + 7;
    }

    // Row 2: 6 independent Resource widgets centered cleanly above the orbital menu circle
    const resY = clamp(72 / H, 0.07, 0.22);
    const stepX = Math.min(134, (W - 44) / 6);
    RESOURCE_WIDGET_KEYS.forEach((key, idx) => {
      const x = W / 2 + (idx - 2.5) * stepX;
      out[key] = {
        nx: clamp(x / W, 0.07, 0.93),
        ny: resY,
      };
    });
    return out;
  }

  // Tablet / Mobile (< 960px): compact stacked header strictly above arena.topReserve
  out.top_empire = {
    nx: 0.5,
    ny: clamp(22 / H, 0.03, 0.12),
  };

  if (W >= 560) {
    const ctrlY = clamp(58 / H, 0.06, 0.16);
    const span = Math.max(240, W - 28);
    controls.forEach((c, idx) => {
      const x = 14 + ((idx + 0.5) / Math.max(1, controls.length)) * span;
      out[c.key] = {
        nx: clamp(x / W, 0.08, 0.92),
        ny: ctrlY,
      };
    });

    const resY = clamp(98 / H, 0.1, 0.24);
    const stepX = Math.min(118, (W - 24) / 6);
    RESOURCE_WIDGET_KEYS.forEach((key, idx) => {
      const x = W / 2 + (idx - 2.5) * stepX;
      out[key] = {
        nx: clamp(x / W, 0.08, 0.92),
        ny: resY,
      };
    });
    return out;
  }

  // Portrait Mobile (< 560px): tidy control row + 3x2 resource grid above 168px ring reserve
  const ctrlY = clamp(58 / H, 0.06, 0.14);
  const ctrlSpan = Math.max(200, W - 20);
  controls.forEach((c, idx) => {
    const x = 10 + ((idx + 0.5) / Math.max(1, controls.length)) * ctrlSpan;
    out[c.key] = {
      nx: clamp(x / W, 0.08, 0.92),
      ny: ctrlY,
    };
  });

  const resRowAY = clamp(98 / H, 0.11, 0.22);
  const resRowBY = clamp(136 / H, 0.16, 0.28);
  const colPositions = [0.18, 0.5, 0.82];
  RESOURCE_WIDGET_KEYS.forEach((key, idx) => {
    out[key] = {
      nx: colPositions[idx % 3],
      ny: idx < 3 ? resRowAY : resRowBY,
    };
  });

  return out;
}

export function renderNavIcon(tabId: DockTab, size = 15): React.ReactNode {
  const props = {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };
  switch (tabId) {
    case "overview":
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="7" />
          <ellipse cx="12" cy="12" rx="11" ry="4" transform="rotate(-22 12 12)" />
        </svg>
      );
    case "resources":
      return (
        <svg {...props}>
          <polygon points="12 2 20 7 20 17 12 22 4 17 4 7" />
          <line x1="12" y1="22" x2="12" y2="12" />
          <line x1="20" y1="7" x2="12" y2="12" />
          <line x1="4" y1="7" x2="12" y2="12" />
        </svg>
      );
    case "facilities":
      return (
        <svg {...props}>
          <path d="M3 21h18" />
          <path d="M5 21V9l5 3V9l5 3V5h4v16" />
        </svg>
      );
    case "research":
      return (
        <svg {...props}>
          <path d="M9 3h6" />
          <path d="M10 3v5l-5 9a2 2 0 0 0 1.7 3h10.6a2 2 0 0 0 1.7-3l-5-9V3" />
        </svg>
      );
    case "shipyard":
      return (
        <svg {...props}>
          <path d="M12 2l5 10-5 3-5-3z" />
          <path d="M7 15l-3 5h4l4-2 4 2h4l-3-5" />
        </svg>
      );
    case "defense":
      return (
        <svg {...props}>
          <path d="M12 2l8 4v6c0 5-3.5 9-8 10-4.5-1-8-5-8-10V6z" />
        </svg>
      );
    case "fleet":
      return (
        <svg {...props}>
          <polygon points="3 11 22 2 13 21 11 13 3 11" />
        </svg>
      );
    case "galaxy":
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="2.5" />
          <circle cx="12" cy="12" r="7" strokeDasharray="3 3" />
          <circle cx="19" cy="9" r="1.5" />
          <circle cx="6" cy="16" r="1.5" />
        </svg>
      );
    case "ranking":
      return (
        <svg {...props}>
          <path d="M8 21h8" />
          <path d="M12 17v4" />
          <path d="M7 4h10v5a5 5 0 0 1-10 0z" />
          <path d="M7 6H4a2 2 0 0 0 0 4h3" />
          <path d="M17 6h3a2 2 0 0 1 0 4h-3" />
        </svg>
      );
    case "npcs":
      return (
        <svg {...props}>
          <rect x="4" y="6" width="16" height="12" rx="3" />
          <circle cx="9" cy="12" r="1.5" />
          <circle cx="15" cy="12" r="1.5" />
          <path d="M12 2v4" />
        </svg>
      );
    case "reports":
      return (
        <svg {...props}>
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <polyline points="14 2 14 8 20 8" />
          <line x1="8" y1="13" x2="16" y2="13" />
          <line x1="8" y1="17" x2="13" y2="17" />
        </svg>
      );
    case "dark_market":
      return (
        <svg {...props}>
          <polygon points="12 2 19 9 12 22 5 9" />
          <line x1="5" y1="9" x2="19" y2="9" />
        </svg>
      );
  }
}
