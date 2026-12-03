import type {
  AttackLogEntry,
  NoobProtectionStatus,
  RankingCategory,
  RankingEntry,
} from "../types";

/**
 * Regras de Noob Protection do OGame (universos atuais):
 * - até 50.000 pontos: fator 1:5
 * - de 50.001 até 500.000 pontos: fator 1:10
 * - acima de 500.000 pontos: sem proteção
 *
 * A faixa é aplicada ao jogador com menos pontos (o protegido). Ataques fora
 * da faixa são bloqueados nos dois sentidos para evitar tanto farmar novatos
 * quanto usar uma conta pequena para bater em alvos muito maiores.
 */
export const NOOB_PROTECTION_LOW_MAX = 50_000;
export const NOOB_PROTECTION_HIGH_MAX = 500_000;
export const NOOB_PROTECTION_LOW_FACTOR = 5;
export const NOOB_PROTECTION_HIGH_FACTOR = 10;

/** OGame: no máximo 6 ataques por planeta a cada 24 horas, por atacante. */
export const BASHING_MAX_ATTACKS = 6;
export const BASHING_WINDOW_MS = 24 * 60 * 60 * 1000;

/** Mantém um dia extra no log para o cálculo da janela móvel. */
export const ATTACK_LOG_RETENTION_MS = 48 * 60 * 60 * 1000;

export function noobProtectionFactor(points: number): number {
  const clean = Math.max(1, Math.floor(points));
  if (clean <= NOOB_PROTECTION_LOW_MAX) return NOOB_PROTECTION_LOW_FACTOR;
  if (clean <= NOOB_PROTECTION_HIGH_MAX) return NOOB_PROTECTION_HIGH_FACTOR;
  return Number.POSITIVE_INFINITY;
}

export function isWithinNoobBand(pointsA: number, pointsB: number): boolean {
  const a = Math.max(1, Math.floor(pointsA));
  const b = Math.max(1, Math.floor(pointsB));
  const lower = Math.min(a, b);
  const higher = Math.max(a, b);
  const factor = noobProtectionFactor(lower);
  return higher <= lower * factor;
}

export function noobProtectionStatus(points: number): NoobProtectionStatus {
  const factor = noobProtectionFactor(points);
  const active = Number.isFinite(factor);
  return {
    active,
    factor: active ? factor : 0,
    bandMax: active ? Math.max(1, Math.floor(points)) * factor : null,
  };
}

export function countRecentAttacks(
  log: readonly AttackLogEntry[],
  attackerId: string,
  targetPlanetId: string,
  now: number,
): number {
  const cutoff = now - BASHING_WINDOW_MS;
  let count = 0;
  for (const entry of log) {
    if (
      entry.at >= cutoff &&
      entry.attackerId === attackerId &&
      entry.targetPlanetId === targetPlanetId
    ) {
      count++;
    }
  }
  return count;
}

export function isBashingBlocked(
  log: readonly AttackLogEntry[],
  attackerId: string,
  targetPlanetId: string,
  now: number,
): boolean {
  return countRecentAttacks(log, attackerId, targetPlanetId, now) >= BASHING_MAX_ATTACKS;
}

export function pruneAttackLog(log: readonly AttackLogEntry[], now: number): AttackLogEntry[] {
  const cutoff = now - ATTACK_LOG_RETENTION_MS;
  return log.filter((entry) => entry.at >= cutoff);
}

/**
 * Títulos de honra inspirados no sistema do OGame. A honra do defensor nunca
 * diminui: ele só ganha ao repelir uma invasão.
 */
export const HONOR_TITLE_STEPS: ReadonlyArray<{ min: number; title: string }> = [
  { min: 15_000, title: "Grande Imperador" },
  { min: 2_500, title: "Imperador" },
  { min: 500, title: "Senhor Estelar" },
  { min: -499, title: "Recruta" },
  { min: -2_499, title: "Bandido" },
  { min: -14_999, title: "Senhor Bandido" },
  { min: Number.NEGATIVE_INFINITY, title: "Rei Bandido" },
];

export function honorTitle(honor: number): string {
  const clean = Number.isFinite(honor) ? honor : 0;
  for (const step of HONOR_TITLE_STEPS) {
    if (clean >= step.min) return step.title;
  }
  return "Rei Bandido";
}

export function rankingValue(entry: RankingEntry, category: RankingCategory): number {
  switch (category) {
    case "economy":
      return entry.economyPoints;
    case "research":
      return entry.researchPoints;
    case "military":
      return entry.militaryPoints;
    case "honor":
      return entry.honor;
    case "total":
    default:
      return entry.points;
  }
}

/**
 * Calcula a variação de honra de uma batalha. O atacante ganha honra ao
 * destruir valor de um alvo equivalente ou maior e perde ao farmar alvos
 * muito menores. O defensor só ganha (nunca perde).
 */
export function combatHonorDelta(params: {
  role: "attacker" | "defender";
  outcome: "attacker_win" | "defender_win" | "draw";
  attackerPoints: number;
  defenderPoints: number;
  destroyedValue: number;
}): number {
  const { role, outcome, attackerPoints, defenderPoints, destroyedValue } = params;

  if (role === "defender") {
    if (outcome !== "defender_win") return 0;
    const base = Math.floor(Math.pow(Math.max(0, destroyedValue), 0.9) / 1000);
    return Math.min(50, Math.max(1, base));
  }

  if (outcome !== "attacker_win") {
    return outcome === "draw" ? 0 : -1;
  }

  const base = Math.min(100, Math.floor(Math.pow(Math.max(0, destroyedValue), 0.9) / 1000));
  if (base <= 0) return 0;

  const ratio = defenderPoints / Math.max(1, attackerPoints);
  if (ratio >= 1) return base;
  if (ratio >= 0.5) return Math.floor(base / 2);
  return -base;
}
