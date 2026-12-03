import type {
  NpcArchetype,
  NpcBattleLearning,
  NpcFocus,
  NpcMemory,
  NpcMood,
  NpcProfile,
  NpcTargetMemory,
  NpcTier,
  NpcTraits,
} from "../types";

interface ArchetypeMeta {
  label: string;
  title: string;
  quote: string;
  likes: string[];
  dislikes: string[];
  traits: NpcTraits;
  focus: NpcFocus;
  mood: NpcMood;
}

const ARCHETYPE_META: Record<NpcArchetype, ArchetypeMeta> = {
  ruin: {
    label: "Ruína",
    title: "Memória de um Império",
    quote: "O silêncio também guarda histórias de guerra.",
    likes: ["silêncio", "relíquias", "metal enferrujado"],
    dislikes: ["saqueadores", "pressa", "sensores ativos"],
    traits: { aggression: 0.05, greed: 0.2, caution: 0.8, curiosity: 0.2, honor: 0.5, patience: 0.9 },
    focus: { economy: 0.4, research: 0.2, military: 0.05, defense: 0.35 },
    mood: "calm",
  },
  raider: {
    label: "Predador",
    title: "Corsário das Rotas Externas",
    quote: "Se tem carga, tem destino. E o destino é meu porão.",
    likes: ["saques", "deutério", "frotas rápidas", "alvos descuidados"],
    dislikes: ["defesas pesadas", "espera", "frotas lentas"],
    traits: { aggression: 0.82, greed: 0.88, caution: 0.34, curiosity: 0.4, honor: 0.28, patience: 0.35 },
    focus: { economy: 0.18, research: 0.12, military: 0.5, defense: 0.2 },
    mood: "opportunistic",
  },
  warlord: {
    label: "Senhor da Guerra",
    title: "Conquistador de Setores",
    quote: "A paz é apenas o intervalo entre duas mobilizações.",
    likes: ["batalhas", "frotas pesadas", "honra militar", "vitórias"],
    dislikes: ["covardia", "defesa passiva", "negociação"],
    traits: { aggression: 0.86, greed: 0.44, caution: 0.3, curiosity: 0.3, honor: 0.7, patience: 0.55 },
    focus: { economy: 0.15, research: 0.05, military: 0.55, defense: 0.25 },
    mood: "confident",
  },
  industrialist: {
    label: "Magnata",
    title: "Arquiteto da Produção",
    quote: "Cada mina é uma promessa de poder que não precisa dormir.",
    likes: ["metal", "cristal", "indústria", "infraestrutura"],
    dislikes: ["desperdício", "guerras caras", "filas vazias"],
    traits: { aggression: 0.24, greed: 0.72, caution: 0.56, curiosity: 0.5, honor: 0.6, patience: 0.72 },
    focus: { economy: 0.5, research: 0.2, military: 0.12, defense: 0.18 },
    mood: "calm",
  },
  scientist: {
    label: "Pesquisador",
    title: "Mente da Fronteira",
    quote: "O universo não esconde segredos. Ele cobra o preço deles.",
    likes: ["tecnologia", "laboratórios", "cristal", "descobertas"],
    dislikes: ["ignorância", "guerras sem propósito", "pressa"],
    traits: { aggression: 0.3, greed: 0.34, caution: 0.56, curiosity: 0.96, honor: 0.56, patience: 0.8 },
    focus: { economy: 0.2, research: 0.55, military: 0.1, defense: 0.15 },
    mood: "calm",
  },
  turtle: {
    label: "Bastião",
    title: "Guardião do Último Círculo",
    quote: "Que venham. As muralhas já sabem o nome deles.",
    likes: ["defesas pesadas", "escudos", "silêncio", "estabilidade"],
    dislikes: ["risco", "raides", "perdas", "imprudência"],
    traits: { aggression: 0.14, greed: 0.3, caution: 0.88, curiosity: 0.34, honor: 0.66, patience: 0.76 },
    focus: { economy: 0.25, research: 0.1, military: 0.1, defense: 0.55 },
    mood: "cautious",
  },
  opportunist: {
    label: "Oportunista",
    title: "Negociante de Ventos",
    quote: "Não sou leal a lados. Sou leal ao próximo bom negócio.",
    likes: ["saques", "cristal", "boas rotas", "vantagem"],
    dislikes: ["compromissos longos", "perdas", "alvos fortes"],
    traits: { aggression: 0.56, greed: 0.8, caution: 0.56, curiosity: 0.55, honor: 0.34, patience: 0.45 },
    focus: { economy: 0.3, research: 0.15, military: 0.35, defense: 0.2 },
    mood: "opportunistic",
  },
  zealot: {
    label: "Fanático",
    title: "Voz da Cruzada Estelar",
    quote: "A dúvida é uma trincheira. Eu prefiro o assalto.",
    likes: ["guerra", "honra", "frotas pesadas", "sacrifício"],
    dislikes: ["hesitação", "defesa", "comércio", "covardia"],
    traits: { aggression: 0.9, greed: 0.38, caution: 0.2, curiosity: 0.25, honor: 0.86, patience: 0.6 },
    focus: { economy: 0.1, research: 0.15, military: 0.55, defense: 0.2 },
    mood: "confident",
  },
};

export const NPC_ARCHETYPE_LABELS: Record<NpcArchetype, string> = Object.fromEntries(
  Object.entries(ARCHETYPE_META).map(([id, meta]) => [id, meta.label]),
) as Record<NpcArchetype, string>;

export const NPC_ARCHETYPE_TITLES: Record<NpcArchetype, string> = Object.fromEntries(
  Object.entries(ARCHETYPE_META).map(([id, meta]) => [id, meta.title]),
) as Record<NpcArchetype, string>;

export const NPC_MOOD_LABELS: Record<NpcMood, string> = {
  calm: "Calmo",
  confident: "Confiante",
  cautious: "Cauteloso",
  vengeful: "Vingativo",
  opportunistic: "Oportunista",
  cornered: "Encurralado",
};

export const NPC_TIER_LABELS: Record<NpcTier, string> = {
  abandoned: "Abandonado",
  pirate: "Pirata",
  imperial: "Império",
};

const PIRATE_ARCHETYPES: NpcArchetype[] = [
  "raider",
  "raider",
  "warlord",
  "opportunist",
  "zealot",
  "industrialist",
];

const IMPERIAL_ARCHETYPES: NpcArchetype[] = [
  "warlord",
  "turtle",
  "scientist",
  "industrialist",
  "opportunist",
  "zealot",
];

const ACTIVE_LIKES = [
  "deutério",
  "cristal",
  "metal",
  "tecnologia",
  "frotas rápidas",
  "defesas pesadas",
  "saques",
  "honra",
  "pesquisa",
  "indústria",
  "boas rotas",
  "vitórias",
];

const ACTIVE_DISLIKES = [
  "farmar iniciantes",
  "perder naves",
  "defesas",
  "pesquisa lenta",
  "piratas",
  "impérios",
  "espera",
  "alvos fortes",
  "covardia",
  "desperdício",
];

function hashString(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/** Deterministic unit value in [0, 1) derived from a seed and salt. */
export function npcUnit(seed: string, salt: string): number {
  return hashString(`${seed}:${salt}`) / 0x1_0000_0000;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function jitter(base: number, seed: string, salt: string, amount = 0.08): number {
  return clamp(base + (npcUnit(seed, salt) * 2 - 1) * amount, 0.03, 0.97);
}

function normalizeFocus(focus: NpcFocus): NpcFocus {
  const total =
    Math.max(0.01, focus.economy) +
    Math.max(0.01, focus.research) +
    Math.max(0.01, focus.military) +
    Math.max(0.01, focus.defense);
  return {
    economy: Math.max(0.01, focus.economy) / total,
    research: Math.max(0.01, focus.research) / total,
    military: Math.max(0.01, focus.military) / total,
    defense: Math.max(0.01, focus.defense) / total,
  };
}

function pickUnique(
  source: string[],
  seed: string,
  salt: string,
  count: number,
): string[] {
  const pool = [...source];
  const picked: string[] = [];
  for (let i = 0; i < count && pool.length > 0; i++) {
    const index = Math.floor(npcUnit(seed, `${salt}:${i}`) * pool.length) % pool.length;
    picked.push(pool.splice(index, 1)[0]);
  }
  return picked;
}

function archetypeFor(tier: NpcTier, seed: string): NpcArchetype {
  if (tier === "abandoned") return "ruin";
  const pool = tier === "pirate" ? PIRATE_ARCHETYPES : IMPERIAL_ARCHETYPES;
  const index = Math.floor(npcUnit(seed, "archetype") * pool.length) % pool.length;
  return pool[index];
}

function emptyMemory(now: number, mood: NpcMood): NpcMemory {
  return {
    raidsWon: 0,
    raidsLost: 0,
    defensesWon: 0,
    defensesLost: 0,
    looted: 0,
    lostValue: 0,
    xp: 0,
    mood,
    lastAction: "Observando o setor",
    lastActionAt: 0,
    nextActionAt: 0,
    targets: [],
  };
}

/**
 * Creates a stable NPC personality from its id and tier. The same id always
 * yields the same archetype, tastes and starting temperament, so migrations
 * and server restarts do not rewrite who the NPC is.
 */
export function createNpcProfile(
  playerId: string,
  tier: NpcTier,
  seed = playerId,
  now = Date.now(),
): NpcProfile {
  const archetype = archetypeFor(tier, seed);
  const meta = ARCHETYPE_META[archetype];
  const traits: NpcTraits = {
    aggression: jitter(meta.traits.aggression, seed, "aggression"),
    greed: jitter(meta.traits.greed, seed, "greed"),
    caution: jitter(meta.traits.caution, seed, "caution"),
    curiosity: jitter(meta.traits.curiosity, seed, "curiosity"),
    honor: jitter(meta.traits.honor, seed, "honor"),
    patience: jitter(meta.traits.patience, seed, "patience"),
  };
  const focus = normalizeFocus({
    economy: jitter(meta.focus.economy, seed, "focus:economy", 0.04),
    research: jitter(meta.focus.research, seed, "focus:research", 0.04),
    military: jitter(meta.focus.military, seed, "focus:military", 0.04),
    defense: jitter(meta.focus.defense, seed, "focus:defense", 0.04),
  });

  return {
    archetype,
    traits,
    focus,
    likes:
      archetype === "ruin"
        ? pickUnique(meta.likes, seed, "likes", 2)
        : pickUnique([...meta.likes, ...ACTIVE_LIKES], seed, "likes", 3),
    dislikes:
      archetype === "ruin"
        ? pickUnique(meta.dislikes, seed, "dislikes", 2)
        : pickUnique([...meta.dislikes, ...ACTIVE_DISLIKES], seed, "dislikes", 2),
    quote: meta.quote,
    memory: {
      ...emptyMemory(now, meta.mood),
      nextActionAt:
        tier === "abandoned"
          ? 0
          : now + 5_000 + Math.floor(npcUnit(seed, "first-action") * 25_000),
    },
  };
}

export function npcLearningStage(memory: NpcMemory): string {
  if (memory.xp >= 1_200) return "Lendário";
  if (memory.xp >= 600) return "Veterano";
  if (memory.xp >= 250) return "Experiente";
  if (memory.xp >= 80) return "Adaptando";
  return "Iniciante";
}

export function npcMoodLabel(mood: NpcMood): string {
  return NPC_MOOD_LABELS[mood] ?? NPC_MOOD_LABELS.calm;
}

export function npcArchetypeLabel(archetype: NpcArchetype): string {
  return NPC_ARCHETYPE_LABELS[archetype] ?? archetype;
}

export function npcArchetypeTitle(archetype: NpcArchetype): string {
  return NPC_ARCHETYPE_TITLES[archetype] ?? NPC_ARCHETYPE_LABELS[archetype] ?? archetype;
}

export function npcTierLabel(tier: NpcTier): string {
  return NPC_TIER_LABELS[tier] ?? tier;
}

function updateTargetMemory(
  memory: NpcMemory,
  event: NpcBattleLearning,
  won: boolean,
  lost: boolean,
): void {
  if (!event.opponentId) return;
  let target = memory.targets.find((t) => t.targetPlayerId === event.opponentId);
  if (!target) {
    target = {
      targetPlayerId: event.opponentId,
      encounters: 0,
      wins: 0,
      losses: 0,
      lastLoot: 0,
      lastOutcome: "draw",
      threat: 0.1,
      lastAt: event.now,
    };
    memory.targets.push(target);
  }
  target.encounters += 1;
  if (won) target.wins += 1;
  if (lost) target.losses += 1;
  target.lastLoot = event.lootValue;
  target.lastOutcome = won ? "win" : lost ? "loss" : "draw";
  target.lastAt = event.now;
  target.threat = clamp(
    target.threat + (lost ? 0.18 : won ? -0.07 : 0.02),
    0,
    1,
  );
  memory.targets.sort((a, b) => b.lastAt - a.lastAt);
  memory.targets = memory.targets.slice(0, 20);
}

/**
 * Applies one combat outcome to an NPC. This is the local learning loop:
 * repeated wins make an NPC bolder and greedier; losses make it more cautious
 * and defensive, and the opponent is remembered (including grudges).
 */
export function applyNpcLearning(
  profile: NpcProfile,
  event: NpcBattleLearning,
): NpcProfile {
  const won =
    event.role === "attacker"
      ? event.outcome === "attacker_win"
      : event.outcome === "defender_win";
  const lost =
    event.role === "attacker"
      ? event.outcome === "defender_win"
      : event.outcome === "attacker_win";

  const traits: NpcTraits = { ...profile.traits };
  const focus: NpcFocus = { ...profile.focus };
  const memory: NpcMemory = {
    ...profile.memory,
    targets: profile.memory.targets.map((t) => ({ ...t })),
  };

  memory.xp += won ? 12 : lost ? 8 : 5;
  memory.xp += Math.min(40, Math.floor(event.lootValue / 5_000));
  memory.looted += Math.max(0, event.lootValue);
  memory.lostValue += Math.max(0, event.lostValue);
  memory.lastActionAt = event.now;

  if (event.role === "attacker") {
    if (won) {
      memory.raidsWon += 1;
      memory.lastAction = "Voltou vitorioso de um raide";
      traits.aggression = clamp(traits.aggression + 0.015 * (1 - traits.aggression), 0.05, 0.95);
      traits.greed = clamp(traits.greed + 0.01, 0.05, 0.95);
      traits.caution = clamp(traits.caution - 0.008, 0.05, 0.95);
      focus.military += 0.012;
      focus.defense -= 0.004;
    } else if (lost) {
      memory.raidsLost += 1;
      memory.lastAction = "Recuou após uma derrota";
      traits.aggression = clamp(traits.aggression - 0.02, 0.05, 0.95);
      traits.caution = clamp(traits.caution + 0.03, 0.05, 0.95);
      focus.military -= 0.012;
      focus.defense += 0.022;
    }
  } else {
    if (won) {
      memory.defensesWon += 1;
      memory.lastAction = "Repeliu uma frota invasora";
      traits.honor = clamp(traits.honor + 0.004, 0.05, 0.95);
      traits.caution = clamp(traits.caution - 0.004, 0.05, 0.95);
      focus.defense += 0.012;
      focus.economy -= 0.003;
    } else if (lost) {
      memory.defensesLost += 1;
      memory.lastAction = "Teve o planeta saqueado";
      traits.caution = clamp(traits.caution + 0.02, 0.05, 0.95);
      focus.defense += 0.03;
      focus.economy -= 0.006;
    }
  }

  if (!won && !lost) memory.lastAction = "Empate em combate";

  updateTargetMemory(memory, event, won, lost);

  if (lost && event.opponentId) {
    memory.grudgePlayerId = event.opponentId;
    memory.grudgeUntil = event.now + 6 * 60 * 60 * 1000;
  } else if (won && memory.grudgePlayerId === event.opponentId) {
    memory.grudgePlayerId = undefined;
    memory.grudgeUntil = undefined;
  }

  if (lost) {
    memory.mood = traits.honor > 0.65 ? "vengeful" : "cautious";
    if (memory.defensesLost >= 3 && event.role === "defender") memory.mood = "cornered";
  } else if (won) {
    memory.mood = event.lootValue > 0 ? "confident" : "opportunistic";
  } else {
    memory.mood = "cautious";
  }

  return {
    ...profile,
    traits,
    focus: normalizeFocus(focus),
    memory,
  };
}

export function npcTargetThreat(profile: NpcProfile, opponentId: string): number {
  const target = profile.memory.targets.find((t) => t.targetPlayerId === opponentId);
  return target?.threat ?? 0;
}

export function npcTargetMemory(
  profile: NpcProfile,
  opponentId: string,
): NpcTargetMemory | undefined {
  return profile.memory.targets.find((t) => t.targetPlayerId === opponentId);
}
