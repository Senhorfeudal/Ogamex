import type { EquipmentCategory, EquipmentDef, EquipmentRarity, ResourceBundle } from "../types";

export const EQUIPMENT_DEFS: Record<string, EquipmentDef> = {
  // ---------------- ARMAS (WEAPONS) ----------------
  wep_pulse_laser_1: {
    id: "wep_pulse_laser_1",
    name: "Canhão Laser de Pulso Mk.I",
    shortName: "Laser Pulso I",
    category: "weapon",
    rarity: "common",
    description: "Aumenta poder ofensivo e precisão em combate tático (+18% Atq, +40 Atq fixo).",
    cost: { metal: 1200, crystal: 900, deuterium: 200 },
    sellValue: { metal: 600, crystal: 450, deuterium: 100 },
    bonuses: { flatAttack: 40, attackPct: 0.18, critPct: 0.04 },
    dropWeight: 25,
  },
  wep_kinetic_autocannon: {
    id: "wep_kinetic_autocannon",
    name: "Autocanhão Cinético Rápido",
    shortName: "Autocanhão",
    category: "weapon",
    rarity: "common",
    description: "Dispara salvas contínuas contra interceptadores e caças (+15% Fogo Rápido, +55 Atq).",
    cost: { metal: 1600, crystal: 500, deuterium: 150 },
    sellValue: { metal: 800, crystal: 250, deuterium: 75 },
    bonuses: { flatAttack: 55, attackPct: 0.12, rapidfireBonus: 0.15 },
    dropWeight: 22,
  },
  wep_ion_disruptor: {
    id: "wep_ion_disruptor",
    name: "Disruptor de Íons Tático",
    shortName: "Disrup. Íons",
    category: "weapon",
    rarity: "uncommon",
    description: "Perfura barreiras energéticas e amplia disparos críticos (+25% Perf. Escudo, +22% Atq).",
    cost: { metal: 2200, crystal: 2400, deuterium: 600 },
    sellValue: { metal: 1100, crystal: 1200, deuterium: 300 },
    bonuses: { flatAttack: 90, attackPct: 0.22, shieldPiercePct: 0.25, critPct: 0.06 },
    dropWeight: 16,
  },
  wep_railgun_gauss: {
    id: "wep_railgun_gauss",
    name: "Canhão Railgun Gauss",
    shortName: "Railgun Gauss",
    category: "weapon",
    rarity: "rare",
    description: "Acelerador magnético devastador para naves de médio e grande porte (+35% Atq, +180 Atq).",
    cost: { metal: 5500, crystal: 3800, deuterium: 1400 },
    sellValue: { metal: 2750, crystal: 1900, deuterium: 700 },
    bonuses: { flatAttack: 180, attackPct: 0.35, critPct: 0.1, shieldPiercePct: 0.15 },
    dropWeight: 10,
  },
  wep_plasma_torpedo: {
    id: "wep_plasma_torpedo",
    name: "Lançador de Torpedos de Plasma",
    shortName: "Torp. Plasma",
    category: "weapon",
    rarity: "rare",
    description: "Ogivas superaquecidas que derretem cascos espessos (+32% Atq, +220 Atq, +8% Crit).",
    cost: { metal: 4800, crystal: 4800, deuterium: 2200 },
    sellValue: { metal: 2400, crystal: 2400, deuterium: 1100 },
    bonuses: { flatAttack: 220, attackPct: 0.32, critPct: 0.08, rapidfireBonus: 0.12 },
    dropWeight: 9,
  },
  wep_flak_battery: {
    id: "wep_flak_battery",
    name: "Bateria Flak Estelar",
    shortName: "Bateria Flak",
    category: "weapon",
    rarity: "uncommon",
    description: "Nuvem de estilhaços ideal para varrer enxames (+28% Fogo Rápido, +20% Atq).",
    cost: { metal: 2800, crystal: 1400, deuterium: 500 },
    sellValue: { metal: 1400, crystal: 700, deuterium: 250 },
    bonuses: { flatAttack: 85, attackPct: 0.2, rapidfireBonus: 0.28 },
    dropWeight: 15,
  },
  wep_antimatter_lance: {
    id: "wep_antimatter_lance",
    name: "Lança de Antimatéria",
    shortName: "Lança Antim.",
    category: "weapon",
    rarity: "epic",
    description: "Feixe de aniquilação capaz de atravessar metade do escudo inimigo (+48% Atq, +40% Perf.).",
    cost: { metal: 11000, crystal: 9500, deuterium: 4500 },
    costDarkMatter: 90,
    sellValue: { metal: 5500, crystal: 4750, deuterium: 2250 },
    bonuses: { flatAttack: 360, attackPct: 0.48, shieldPiercePct: 0.4, critPct: 0.12 },
    dropWeight: 5,
  },
  wep_solar_annihilator: {
    id: "wep_solar_annihilator",
    name: "Canhão Singularity Ômega",
    shortName: "Singularity",
    category: "weapon",
    rarity: "legendary",
    description: "Armamento ancestral de poder incomparável (+70% Atq, +550 Atq, +20% Crit).",
    cost: { metal: 22000, crystal: 18000, deuterium: 9000 },
    costDarkMatter: 180,
    sellValue: { metal: 11000, crystal: 9000, deuterium: 4500 },
    bonuses: { flatAttack: 550, attackPct: 0.7, critPct: 0.2, shieldPiercePct: 0.45, lifestealPct: 0.1 },
    dropWeight: 2,
  },

  // ---------------- BLINDAGEM & ESCUDOS (ARMOR) ----------------
  arm_titanium_plates: {
    id: "arm_titanium_plates",
    name: "Placas de Titânio Reforçado",
    shortName: "Pl. Titânio",
    category: "armor",
    rarity: "common",
    description: "Revestimento estrutural que eleva o casco e reduz impactos (+20% Casco, +18 Arm.).",
    cost: { metal: 1500, crystal: 500, deuterium: 100 },
    sellValue: { metal: 750, crystal: 250, deuterium: 50 },
    bonuses: { hullPct: 0.2, armorFlat: 18 },
    dropWeight: 25,
  },
  arm_deflector_coil: {
    id: "arm_deflector_coil",
    name: "Bobina Defletora Orbital",
    shortName: "Bobina Defl.",
    category: "armor",
    rarity: "common",
    description: "Amplia capacidade e recarga inicial dos escudos da nave (+30% Escudo, +6% Regen).",
    cost: { metal: 800, crystal: 1400, deuterium: 300 },
    sellValue: { metal: 400, crystal: 700, deuterium: 150 },
    bonuses: { shieldPct: 0.3, shieldRegenPct: 0.06 },
    dropWeight: 22,
  },
  arm_reactive_carapace: {
    id: "arm_reactive_carapace",
    name: "Carapaça Reativa Explosiva",
    shortName: "Carap. Reativa",
    category: "armor",
    rarity: "uncommon",
    description: "Amortece impactos diretos pesados e fortifica a fuselagem (+32% Casco, +36 Arm.).",
    cost: { metal: 3400, crystal: 1500, deuterium: 500 },
    sellValue: { metal: 1700, crystal: 750, deuterium: 250 },
    bonuses: { hullPct: 0.32, armorFlat: 36, shieldPct: 0.12 },
    dropWeight: 15,
  },
  arm_quantum_barrier: {
    id: "arm_quantum_barrier",
    name: "Barreira Quântica Regenerativa",
    shortName: "Barr. Quânt.",
    category: "armor",
    rarity: "rare",
    description: "Escudo harmônico com alta recarga automática a cada rodada (+55% Escudo, +14% Regen).",
    cost: { metal: 3200, crystal: 5800, deuterium: 1800 },
    sellValue: { metal: 1600, crystal: 2900, deuterium: 900 },
    bonuses: { shieldPct: 0.55, shieldRegenPct: 0.14, armorFlat: 22 },
    dropWeight: 10,
  },
  arm_nanocarbon_hull: {
    id: "arm_nanocarbon_hull",
    name: "Casco de Nanocarbono Vivo",
    shortName: "Nanocarbono",
    category: "armor",
    rarity: "rare",
    description: "Malha de nanocarbono ultra resistente e leve (+42% Casco, +45 Arm., +5% Evasão).",
    cost: { metal: 6200, crystal: 3600, deuterium: 1600 },
    sellValue: { metal: 3100, crystal: 1800, deuterium: 800 },
    bonuses: { hullPct: 0.42, armorFlat: 45, evasionPct: 0.05 },
    dropWeight: 9,
  },
  arm_aegis_fortress: {
    id: "arm_aegis_fortress",
    name: "Escudo Égide de Singularidade",
    shortName: "Égide Singul.",
    category: "armor",
    rarity: "epic",
    description: "Proteção máxima para naves de linha de frente (+65% Casco, +75% Escudo, +65 Arm.).",
    cost: { metal: 12000, crystal: 10000, deuterium: 4000 },
    costDarkMatter: 95,
    sellValue: { metal: 6000, crystal: 5000, deuterium: 2000 },
    bonuses: { hullPct: 0.65, shieldPct: 0.75, armorFlat: 65, shieldRegenPct: 0.16 },
    dropWeight: 5,
  },
  arm_astral_bulwark: {
    id: "arm_astral_bulwark",
    name: "Bastião Astral Eterno",
    shortName: "Bastião Astral",
    category: "armor",
    rarity: "legendary",
    description: "Blindagem lendária quase impenetrável com regeneração massiva (+95% Casco/Escudo, +110 Arm.).",
    cost: { metal: 24000, crystal: 20000, deuterium: 8000 },
    costDarkMatter: 185,
    sellValue: { metal: 12000, crystal: 10000, deuterium: 4000 },
    bonuses: { hullPct: 0.95, shieldPct: 0.95, armorFlat: 110, shieldRegenPct: 0.22 },
    dropWeight: 2,
  },

  // ---------------- ITENS & MÓDULOS TÁTICOS (ITEMS) ----------------
  itm_targeting_cpu: {
    id: "itm_targeting_cpu",
    name: "Computador de Mira Tática",
    shortName: "CPU Mira",
    category: "item",
    rarity: "common",
    description: "Ajusta trajetória para ataques iniciais mais letais (+15 Iniciativa, +10% Crit).",
    cost: { metal: 900, crystal: 1400, deuterium: 350 },
    sellValue: { metal: 450, crystal: 700, deuterium: 175 },
    bonuses: { initiative: 15, critPct: 0.1, attackPct: 0.08 },
    dropWeight: 22,
  },
  itm_afterburner_thruster: {
    id: "itm_afterburner_thruster",
    name: "Propulsor Pós-Combustor",
    shortName: "Pós-Combust.",
    category: "item",
    rarity: "common",
    description: "Aumenta agilidade e prioridade de disparo (+22 Iniciativa, +14% Evasão).",
    cost: { metal: 1200, crystal: 900, deuterium: 600 },
    sellValue: { metal: 600, crystal: 450, deuterium: 300 },
    bonuses: { initiative: 22, evasionPct: 0.14 },
    dropWeight: 20,
  },
  itm_repair_drones: {
    id: "itm_repair_drones",
    name: "Módulo de Drones Reparadores",
    shortName: "Drones Reparo",
    category: "item",
    rarity: "uncommon",
    description: "Drena energia de abate e regenera a nave em batalha (+16% Dreno/Cura, +15% Casco).",
    cost: { metal: 2200, crystal: 2400, deuterium: 900 },
    sellValue: { metal: 1100, crystal: 1200, deuterium: 450 },
    bonuses: { lifestealPct: 0.16, hullPct: 0.15 },
    dropWeight: 14,
  },
  itm_overcharge_core: {
    id: "itm_overcharge_core",
    name: "Núcleo de Sobrecarga Béllica",
    shortName: "Núc. Sobrec.",
    category: "item",
    rarity: "rare",
    description: "Canaliza energia do reator para armas e disparos extras (+26% Atq, +20% Fogo Rápido).",
    cost: { metal: 4200, crystal: 4500, deuterium: 2000 },
    sellValue: { metal: 2100, crystal: 2250, deuterium: 1000 },
    bonuses: { attackPct: 0.26, rapidfireBonus: 0.2, initiative: 12 },
    dropWeight: 10,
  },
  itm_stealth_matrix: {
    id: "itm_stealth_matrix",
    name: "Matriz Furtiva Subespacial",
    shortName: "Matriz Stealth",
    category: "item",
    rarity: "rare",
    description: "Distorce sensores hostis e aumenta acertos surpresa (+24% Evasão, +14% Crit, +18 Inic.).",
    cost: { metal: 3600, crystal: 5400, deuterium: 2200 },
    sellValue: { metal: 1800, crystal: 2700, deuterium: 1100 },
    bonuses: { evasionPct: 0.24, critPct: 0.14, initiative: 18 },
    dropWeight: 9,
  },
  itm_command_beacon: {
    id: "itm_command_beacon",
    name: "Amplificador de Comando de Frota",
    shortName: "Amp. Comando",
    category: "item",
    rarity: "epic",
    description: "Concede aura ofensiva e defensiva para toda a esquadra (+16% Aura Frota, +20% Escudo).",
    cost: { metal: 8500, crystal: 11000, deuterium: 4500 },
    costDarkMatter: 90,
    sellValue: { metal: 4250, crystal: 5500, deuterium: 2250 },
    bonuses: { teamAuraPct: 0.16, shieldPct: 0.2, initiative: 16 },
    dropWeight: 5,
  },
  itm_cargo_compressor: {
    id: "itm_cargo_compressor",
    name: "Compressor Hiperespacial de Carga",
    shortName: "Compr. Carga",
    category: "item",
    rarity: "uncommon",
    description: "Expande porões e reforça escudos durante saques (+80% Carga, +20% Escudo).",
    cost: { metal: 2000, crystal: 2200, deuterium: 700 },
    sellValue: { metal: 1000, crystal: 1100, deuterium: 350 },
    bonuses: { cargoPct: 0.8, shieldPct: 0.2, evasionPct: 0.08 },
    dropWeight: 14,
  },
  itm_chronos_relay: {
    id: "itm_chronos_relay",
    name: "Relé Cronométrico Tático",
    shortName: "Relé Cronos",
    category: "item",
    rarity: "legendary",
    description: "Módulo supremo que acelera toda a frota e maximiza poder crítico (+35 Inic., +25% Crit, +25% Aura).",
    cost: { metal: 18000, crystal: 22000, deuterium: 9000 },
    costDarkMatter: 180,
    sellValue: { metal: 9000, crystal: 11000, deuterium: 4500 },
    bonuses: { initiative: 35, critPct: 0.25, teamAuraPct: 0.25, attackPct: 0.25, evasionPct: 0.15 },
    dropWeight: 2,
  },
};

export const EQUIPMENT_ORDER = Object.keys(EQUIPMENT_DEFS);

export function getEquipmentRarityLabel(r: EquipmentRarity): string {
  switch (r) {
    case "common":
      return "Comum";
    case "uncommon":
      return "Incomum";
    case "rare":
      return "Raro";
    case "epic":
      return "Épico";
    case "legendary":
      return "Lendário";
  }
}

export function getEquipmentRarityColor(r: EquipmentRarity): string {
  switch (r) {
    case "common":
      return "#cbd5e1";
    case "uncommon":
      return "#4ade80";
    case "rare":
      return "#38bdf8";
    case "epic":
      return "#c084fc";
    case "legendary":
      return "#fbbf24";
  }
}

export function getEquipmentCategoryLabel(c: EquipmentCategory): string {
  switch (c) {
    case "weapon":
      return "Arma";
    case "armor":
      return "Blindagem";
    case "item":
      return "Item Tático";
  }
}

export function rollRandomEquipmentDrop(
  opts: { minRarity?: EquipmentRarity; rng?: () => number; bonusRareWeight?: number } = {},
): EquipmentDef {
  const rng = opts.rng ?? Math.random;
  const rarityRank: Record<EquipmentRarity, number> = {
    common: 1,
    uncommon: 2,
    rare: 3,
    epic: 4,
    legendary: 5,
  };
  const minRank = rarityRank[opts.minRarity ?? "common"];
  const pool = EQUIPMENT_ORDER.map((id) => EQUIPMENT_DEFS[id]).filter(
    (d) => rarityRank[d.rarity] >= minRank,
  );
  const candidates = pool.length > 0 ? pool : Object.values(EQUIPMENT_DEFS);
  const bonus = opts.bonusRareWeight ?? 0;

  let totalWeight = 0;
  const weights = candidates.map((c) => {
    const w = c.dropWeight + (rarityRank[c.rarity] >= 3 ? bonus : 0);
    totalWeight += w;
    return w;
  });

  let roll = rng() * Math.max(1, totalWeight);
  for (let i = 0; i < candidates.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return candidates[i];
  }
  return candidates[0];
}

export function applyDiscountToCost(cost: ResourceBundle, discountPct: number): ResourceBundle {
  const factor = Math.max(0.4, 1 - discountPct / 100);
  return {
    metal: Math.round(cost.metal * factor),
    crystal: Math.round(cost.crystal * factor),
    deuterium: Math.round(cost.deuterium * factor),
  };
}
