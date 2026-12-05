export interface OrbitalArenaGeometry {
  width: number;
  height: number;
  topReserve: number;
  bottomReserve: number;
  cx: number;
  cy: number;
  sectorRadius: number;
  cardRadiusX: number;
  cardRadiusY: number;
  planetClearRadius: number;
}

export function getOrbitalArenaGeometry(
  rawWidth: number,
  rawHeight: number,
): OrbitalArenaGeometry {
  const width = Math.max(320, rawWidth);
  const height = Math.max(320, rawHeight);

  const topReserve = width >= 960 ? 102 : width >= 560 ? 126 : 162;
  const bottomReserve = width >= 960 ? 40 : 44;

  const usableH = Math.max(220, height - topReserve - bottomReserve);
  const availHalfW = width / 2;
  const availHalfH = usableH / 2;

  const cx = width / 2;
  const cy = topReserve + availHalfH;

  const isNarrow = width < 680;
  const sectorRadius = Math.max(
    98,
    Math.min(availHalfW - (isNarrow ? 48 : 80), availHalfH - (isNarrow ? 20 : 24)),
  );

  // Place menu cards along an outer perimeter around the planet so they never overlap it
  const cardRadiusX = isNarrow
    ? Math.max(106, availHalfW - 76)
    : Math.max(220, Math.min(availHalfW - 96, Math.max(290, availHalfH * 1.48)));

  const cardRadiusY = isNarrow
    ? Math.max(178, availHalfH - 42)
    : Math.max(156, availHalfH - 44);

  const innerSectorClear = Math.max(70, sectorRadius - (isNarrow ? 42 : 56));
  const innerCardClear = isNarrow
    ? Math.max(84, cardRadiusY * 0.58 - 38)
    : Math.max(
        96,
        Math.hypot(Math.max(0, cardRadiusX * 0.5 - 88), Math.max(0, cardRadiusY * 0.866 - 38)),
      );

  const planetClearRadius = Math.min(innerSectorClear, innerCardClear);

  return {
    width,
    height,
    topReserve,
    bottomReserve,
    cx,
    cy,
    sectorRadius,
    cardRadiusX,
    cardRadiusY,
    planetClearRadius,
  };
}
