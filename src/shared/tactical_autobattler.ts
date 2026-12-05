import type {
  CombatRoundSummary,
  DebrisField,
  DefenseId,
  FormationRow,
  OwnedEquipmentItem,
  OwnedShipInstance,
  ResourceBundle,
  ShipClass,
  ShipId,
  TacticalStance,
  TechId,
} from "../types";
import { DEFENSE_DEFS, DEFENSE_ORDER } from "./ogame_catalog";
import { EQUIPMENT_DEFS } from "./equipment_catalog";
import { SHIP_DEFS, SHIP_ORDER } from "./ships_catalog_100";

export interface ComputedShipStats {
  hull: number;
  shield: number;
  attack: number;
  armor: number;
  initiative: number;
  critChance: number;
  evasion: number;
  shieldPierce: number;
  shieldRegen: number;
  lifesteal: number;
  rapidfireBonus: number;
  teamAuraPct: number;
  cargo: number;
  powerRating: number;
}

export function computeShipInstanceStats(
  shipId: ShipId,
  level: number,
  equippedItemUids: string[],
  inventory: OwnedEquipmentItem[],
  techs: Partial<Record<TechId, number>>,
): ComputedShipStats {
  const def = SHIP_DEFS[shipId];
  const invMap = new Map(inventory.map((i) => [i.uid, i]));

  let flatAttack = 0;
  let attackPct = 0;
  let hullPct = 0;
  let shieldPct = 0;
  let armorFlat = 0;
  let shieldRegenPct = 0;
  let initiativeBonus = 0;
  let critPct = 0;
  let evasionPct = 0;
  let shieldPiercePct = 0;
  let rapidfireBonus = 0;
  let teamAuraPct = 0;
  let lifestealPct = 0;
  let cargoPct = 0;

  for (const uid of equippedItemUids) {
    const owned = invMap.get(uid);
    if (!owned) continue;
    const eq = EQUIPMENT_DEFS[owned.defId];
    if (!eq) continue;
    const b = eq.bonuses;
    flatAttack += b.flatAttack ?? 0;
    attackPct += b.attackPct ?? 0;
    hullPct += b.hullPct ?? 0;
    shieldPct += b.shieldPct ?? 0;
    armorFlat += b.armorFlat ?? 0;
    shieldRegenPct += b.shieldRegenPct ?? 0;
    initiativeBonus += b.initiative ?? 0;
    critPct += b.critPct ?? 0;
    evasionPct += b.evasionPct ?? 0;
    shieldPiercePct += b.shieldPiercePct ?? 0;
    rapidfireBonus += b.rapidfireBonus ?? 0;
    teamAuraPct += b.teamAuraPct ?? 0;
    lifestealPct += b.lifestealPct ?? 0;
    cargoPct += b.cargoPct ?? 0;
  }

  const lvl = Math.max(1, level);
  const wTech = 1 + 0.1 * (techs.weapons_tech ?? 0);
  const sTech = 1 + 0.1 * (techs.shielding_tech ?? 0);
  const aTech = 1 + 0.1 * (techs.armour_tech ?? 0);
  const hTech = 1 + 0.05 * (techs.hyperspace_tech ?? 0);

  const hull = Math.round(def.stats.hull * aTech * (1 + (lvl - 1) * 0.15) * (1 + hullPct));
  const shield = Math.round(def.stats.shield * sTech * (1 + (lvl - 1) * 0.14) * (1 + shieldPct));
  const attack = Math.round((def.stats.attack + flatAttack) * wTech * (1 + (lvl - 1) * 0.16) * (1 + attackPct));
  const armor = Math.round((def.stats.armor ?? 0) + (lvl - 1) * 4 + armorFlat);
  const initiative = Math.round((def.stats.initiative ?? 50) + (lvl - 1) * 3 + initiativeBonus);
  const critChance = Math.min(0.75, (def.stats.critChance ?? 0.08) + critPct);
  const evasion = Math.min(0.68, (def.stats.evasion ?? 0.05) + evasionPct);
  const shieldPierce = Math.min(0.95, shieldPiercePct);
  const cargo = Math.round(def.cargo * hTech * (1 + (lvl - 1) * 0.1) * (1 + cargoPct));

  const powerRating = Math.round(attack * 2.1 + hull * 0.28 + shield * 0.65 + armor * 4 + critChance * 180);

  return {
    hull,
    shield,
    attack,
    armor,
    initiative,
    critChance,
    evasion,
    shieldPierce,
    shieldRegen: shieldRegenPct,
    lifesteal: lifestealPct,
    rapidfireBonus,
    teamAuraPct,
    cargo,
    powerRating,
  };
}

export interface CombatSideInput {
  instances?: OwnedShipInstance[];
  inventory?: OwnedEquipmentItem[];
  ships?: Partial<Record<ShipId, number>>;
  defenses?: Partial<Record<DefenseId, number>>;
  techs: Partial<Record<TechId, number>>;
  tacticalMode?: "auto" | "semi_auto";
  priorityTarget?: ShipClass | "weakest" | "strongest" | "balanced";
}

interface SimUnit {
  side: "A" | "D";
  kind: "ship" | "defense";
  unitId: ShipId | DefenseId;
  shipClass: ShipClass | "defense";
  instanceId?: string;
  label: string;
  row: FormationRow;
  stance: TacticalStance;
  hull: number;
  maxHull: number;
  shield: number;
  maxShield: number;
  armor: number;
  attack: number;
  initiative: number;
  critChance: number;
  evasion: number;
  shieldPierce: number;
  shieldRegen: number;
  lifesteal: number;
  rapidfireBonus: number;
  teamAuraPct: number;
  rapidfire?: Partial<Record<ShipId | DefenseId, number>>;
  specialty: {
    effectType: string;
    power: number;
    name: string;
  } | null;
  burnRemaining: number;
  stunned: boolean;
  dodgeFirstReady: boolean;
  critImmune: boolean;
  pierceImmune: boolean;
  shieldBurnPenalty: number;
  kills: number;
  dead: boolean;
}

export interface TacticalCombatOutput {
  outcome: "attacker_win" | "defender_win" | "draw";
  survivingAttackerShips: Partial<Record<ShipId, number>>;
  survivingAttackerInstanceIds: string[];
  survivingDefenderShips: Record<ShipId, number>;
  repairedDefenderDefenses: Record<DefenseId, number>;
  attackerLosses: ResourceBundle;
  defenderLosses: ResourceBundle;
  debris: DebrisField;
  rounds: CombatRoundSummary[];
  tacticalHighlights: string[];
  killsByInstanceId: Record<string, number>;
}

const SMALL_CLASSES = new Set<ShipClass | "defense">(["interceptor", "corvette", "utility"]);
const MID_CLASSES = new Set<ShipClass | "defense">(["corvette", "frigate", "destroyer"]);
const CAPITAL_CLASSES = new Set<ShipClass | "defense">(["cruiser", "battleship", "dreadnought", "carrier", "siege"]);

export function runTacticalAutoBattle(
  attacker: CombatSideInput,
  defender: CombatSideInput,
): TacticalCombatOutput {
  const attUnits: SimUnit[] = [];
  const defUnits: SimUnit[] = [];

  const aInv = attacker.inventory ?? [];
  const dInv = defender.inventory ?? [];

  const buildUnitFromInstance = (
    side: "A" | "D",
    inst: OwnedShipInstance,
    inv: OwnedEquipmentItem[],
    techs: Partial<Record<TechId, number>>,
  ): SimUnit => {
    const def = SHIP_DEFS[inst.shipId];
    const st = computeShipInstanceStats(inst.shipId, inst.level, inst.equippedItemUids, inv, techs);
    return {
      side,
      kind: "ship",
      unitId: inst.shipId,
      shipClass: def.shipClass,
      instanceId: inst.id,
      label: `${def.shortName} #${inst.serial}`,
      row: inst.row,
      stance: inst.stance,
      hull: st.hull,
      maxHull: st.hull,
      shield: st.shield,
      maxShield: st.shield,
      armor: st.armor,
      attack: st.attack,
      initiative: st.initiative,
      critChance: st.critChance,
      evasion: st.evasion,
      shieldPierce: st.shieldPierce,
      shieldRegen: st.shieldRegen,
      lifesteal: st.lifesteal,
      rapidfireBonus: st.rapidfireBonus,
      teamAuraPct: st.teamAuraPct,
      rapidfire: def.stats.rapidfire,
      specialty: {
        effectType: def.specialty.effectType,
        power: def.specialty.power,
        name: def.specialty.name,
      },
      burnRemaining: 0,
      stunned: false,
      dodgeFirstReady: def.specialty.effectType === "dodge_first",
      critImmune: def.specialty.effectType === "crit_immune",
      pierceImmune: def.specialty.effectType === "pierce_immune",
      shieldBurnPenalty: 1,
      kills: 0,
      dead: false,
    };
  };

  const buildUnitsFromMap = (
    side: "A" | "D",
    ships: Partial<Record<ShipId, number>> | undefined,
    defenses: Partial<Record<DefenseId, number>> | undefined,
    techs: Partial<Record<TechId, number>>,
    priorityTarget: CombatSideInput["priorityTarget"],
  ): SimUnit[] => {
    const out: SimUnit[] = [];
    const defaultStance: TacticalStance =
      priorityTarget === "weakest"
        ? "semi_focus_weak"
        : priorityTarget === "strongest"
          ? "semi_focus_heavy"
          : "auto_balanced";

    for (const [sId, rawCount] of Object.entries(ships ?? {}) as [ShipId, number][]) {
      const count = Math.max(0, Math.trunc(rawCount || 0));
      const def = SHIP_DEFS[sId];
      if (!def || count <= 0) continue;
      const st = computeShipInstanceStats(sId, 1, [], [], techs);
      for (let i = 0; i < count; i++) {
        out.push({
          side,
          kind: "ship",
          unitId: sId,
          shipClass: def.shipClass,
          label: def.shortName,
          row: def.preferredRow,
          stance: defaultStance,
          hull: st.hull,
          maxHull: st.hull,
          shield: st.shield,
          maxShield: st.shield,
          armor: st.armor,
          attack: st.attack,
          initiative: st.initiative,
          critChance: st.critChance,
          evasion: st.evasion,
          shieldPierce: st.shieldPierce,
          shieldRegen: st.shieldRegen,
          lifesteal: st.lifesteal,
          rapidfireBonus: st.rapidfireBonus,
          teamAuraPct: st.teamAuraPct,
          rapidfire: def.stats.rapidfire,
          specialty: {
            effectType: def.specialty.effectType,
            power: def.specialty.power,
            name: def.specialty.name,
          },
          burnRemaining: 0,
          stunned: false,
          dodgeFirstReady: def.specialty.effectType === "dodge_first",
          critImmune: def.specialty.effectType === "crit_immune",
          pierceImmune: def.specialty.effectType === "pierce_immune",
          shieldBurnPenalty: 1,
          kills: 0,
          dead: false,
        });
      }
    }

    const dWep = 1 + 0.1 * (techs.weapons_tech ?? 0);
    const dShd = 1 + 0.1 * (techs.shielding_tech ?? 0);
    const dArm = 1 + 0.1 * (techs.armour_tech ?? 0);
    for (const [dId, rawCount] of Object.entries(defenses ?? {}) as [DefenseId, number][]) {
      const count = Math.max(0, Math.trunc(rawCount || 0));
      const def = DEFENSE_DEFS[dId];
      if (!def || count <= 0) continue;
      for (let i = 0; i < count; i++) {
        out.push({
          side,
          kind: "defense",
          unitId: dId,
          shipClass: "defense",
          label: def.shortName,
          row: "front",
          stance: "auto_balanced",
          hull: def.stats.hull * dArm,
          maxHull: def.stats.hull * dArm,
          shield: def.stats.shield * dShd,
          maxShield: def.stats.shield * dShd,
          armor: dId === "large_shield_dome" || dId === "small_shield_dome" ? 45 : 14,
          attack: def.stats.attack * dWep,
          initiative: 40,
          critChance: 0.06,
          evasion: 0,
          shieldPierce: 0,
          shieldRegen: 0,
          lifesteal: 0,
          rapidfireBonus: 0,
          teamAuraPct: 0,
          rapidfire: def.stats.rapidfire,
          specialty: null,
          burnRemaining: 0,
          stunned: false,
          dodgeFirstReady: false,
          critImmune: false,
          pierceImmune: false,
          shieldBurnPenalty: 1,
          kills: 0,
          dead: false,
        });
      }
    }
    return out;
  };

  if (attacker.instances && attacker.instances.length > 0) {
    for (const inst of attacker.instances) {
      attUnits.push(buildUnitFromInstance("A", inst, aInv, attacker.techs));
    }
    // Also include any utility ships (cargo/probe/recycler) if mixed fleet dispatch happened
    const instanceCounts: Partial<Record<ShipId, number>> = {};
    for (const inst of attacker.instances) {
      instanceCounts[inst.shipId] = (instanceCounts[inst.shipId] ?? 0) + 1;
    }
    const extraMap: Partial<Record<ShipId, number>> = {};
    for (const [sId, total] of Object.entries(attacker.ships ?? {}) as [ShipId, number][]) {
      const rem = (total ?? 0) - (instanceCounts[sId] ?? 0);
      if (rem > 0) extraMap[sId] = rem;
    }
    if (Object.keys(extraMap).length > 0) {
      attUnits.push(...buildUnitsFromMap("A", extraMap, undefined, attacker.techs, attacker.priorityTarget));
    }
  } else {
    attUnits.push(...buildUnitsFromMap("A", attacker.ships, undefined, attacker.techs, attacker.priorityTarget));
  }

  if (defender.instances && defender.instances.length > 0) {
    for (const inst of defender.instances) {
      defUnits.push(buildUnitFromInstance("D", inst, dInv, defender.techs));
    }
    defUnits.push(...buildUnitsFromMap("D", undefined, defender.defenses, defender.techs, defender.priorityTarget));
  } else {
    defUnits.push(...buildUnitsFromMap("D", defender.ships, defender.defenses, defender.techs, defender.priorityTarget));
  }

  const highlights: string[] = [];
  const pushHighlight = (msg: string) => {
    if (highlights.length < 18 && !highlights.includes(msg)) {
      highlights.push(msg);
    }
  };

  // Pre-battle Auras & Formation Buffs
  const applySideAuras = (allies: SimUnit[], enemies: SimUnit[], sideName: string) => {
    let atkAura = 0;
    let evaAura = 0;
    let critAura = 0;
    let armorAura = 0;
    let frontAegis = 0;
    let frontHullAura = 0;
    let shieldMatrix = 0;
    let antiCritEnemy = 0;
    let reduceEnemyAtk = 0;
    let suppressEnemyEva = 0;

    for (const u of allies) {
      if (u.teamAuraPct > 0) atkAura += u.teamAuraPct;
      if (!u.specialty) continue;
      const sp = u.specialty;
      switch (sp.effectType) {
        case "team_attack_aura":
          atkAura += sp.power;
          pushHighlight(`${sideName} [${u.label}]: ${sp.name} (+${Math.round(sp.power * 100)}% Atq)`);
          break;
        case "team_evasion_aura":
          evaAura += sp.power;
          break;
        case "team_crit_aura":
          critAura += sp.power;
          break;
        case "team_armor_aura":
          armorAura += sp.power;
          break;
        case "front_aegis":
        case "colony_aura":
          frontAegis += sp.power;
          break;
        case "front_hull_aura":
          frontHullAura += sp.power;
          break;
        case "shield_matrix":
          shieldMatrix += sp.power;
          break;
        case "anti_crit_aura":
          antiCritEnemy += sp.power;
          break;
        case "reduce_enemy_atk":
          reduceEnemyAtk += sp.power;
          pushHighlight(`${sideName} [${u.label}]: ${sp.name} (-${Math.round(sp.power * 100)}% Atq inimigo)`);
          break;
        case "suppress_evasion":
          suppressEnemyEva += sp.power;
          break;
        case "flat_armor":
          u.armor += sp.power;
          break;
        case "front_bastion":
          if (u.row === "front") {
            u.armor += sp.power;
            u.maxHull = Math.round(u.maxHull * 1.25);
            u.hull = u.maxHull;
          }
          break;
        case "high_crit":
          u.critChance = Math.min(0.85, u.critChance + sp.power);
          break;
        case "evasion_boost":
        case "swarm_evasion":
          u.evasion = Math.min(0.75, u.evasion + sp.power * 0.5);
          break;
        case "line_salvo":
          if (u.row === "mid" || u.row === "back") {
            u.attack = Math.round(u.attack * (1 + sp.power));
          }
          break;
      }
    }

    const cappedAtkAura = Math.min(0.9, atkAura);
    const cappedEvaAura = Math.min(0.28, evaAura);
    const cappedCritAura = Math.min(0.35, critAura);
    const cappedArmorAura = Math.min(120, armorAura);
    const cappedFrontAegis = Math.min(0.6, frontAegis);
    const cappedFrontHull = Math.min(0.6, frontHullAura);
    const cappedMatrix = Math.min(0.65, shieldMatrix);

    for (const u of allies) {
      if (cappedAtkAura > 0) u.attack = Math.round(u.attack * (1 + cappedAtkAura));
      if (cappedEvaAura > 0) u.evasion = Math.min(0.75, u.evasion + cappedEvaAura);
      if (cappedCritAura > 0) u.critChance = Math.min(0.85, u.critChance + cappedCritAura);
      if (cappedArmorAura > 0) u.armor += cappedArmorAura;
      if (cappedMatrix > 0) {
        u.maxShield = Math.round(u.maxShield * (1 + cappedMatrix));
        u.shield = u.maxShield;
      }
      if (u.row === "front") {
        if (cappedFrontAegis > 0) {
          u.maxShield = Math.round(u.maxShield * (1 + cappedFrontAegis));
          u.shield = u.maxShield;
        }
        if (cappedFrontHull > 0) {
          u.maxHull = Math.round(u.maxHull * (1 + cappedFrontHull));
          u.hull = u.maxHull;
        }
      }
      if (u.stance === "auto_aggressive") {
        u.attack = Math.round(u.attack * 1.12);
        u.armor = Math.max(0, Math.round(u.armor * 0.85));
      } else if (u.stance === "auto_defensive") {
        u.maxShield = Math.round(u.maxShield * 1.15);
        u.shield = u.maxShield;
        u.armor = Math.round(u.armor * 1.18 + 8);
      }
    }

    const enemyAtkPenalty = Math.max(0.55, 1 - Math.min(0.45, reduceEnemyAtk));
    const enemyCritPenalty = Math.min(0.25, antiCritEnemy);
    const enemyEvaPenalty = Math.min(0.35, suppressEnemyEva);
    for (const e of enemies) {
      e.attack = Math.round(e.attack * enemyAtkPenalty);
      e.critChance = Math.max(0, e.critChance - enemyCritPenalty);
      e.evasion = Math.max(0, e.evasion - enemyEvaPenalty);
    }
  };

  applySideAuras(attUnits, defUnits, "Atacante");
  applySideAuras(defUnits, attUnits, "Defensor");

  const selectTarget = (
    shooter: SimUnit,
    candidates: SimUnit[],
    sidePriority: CombatSideInput["priorityTarget"],
  ): SimUnit | null => {
    const living = candidates.filter((t) => !t.dead);
    if (living.length === 0) return null;

    const spType = shooter.specialty?.effectType;
    const isFlank =
      shooter.stance === "semi_flank" || spType === "flank_backline";

    // Filter frontline barrier unless flanking or targeting priority
    let pool = living;
    if (!isFlank && shooter.stance !== "semi_focus_weak" && shooter.stance !== "semi_focus_heavy") {
      const front = living.filter((u) => u.row === "front");
      const mid = living.filter((u) => u.row === "mid");
      if (front.length > 0) pool = front;
      else if (mid.length > 0) pool = mid;
    } else if (isFlank) {
      const back = living.filter((u) => u.row === "back" || u.row === "mid");
      if (back.length > 0) pool = back;
    }

    // Semi-auto player tactical target priority or unit stance priority
    if (shooter.stance === "semi_focus_weak" || sidePriority === "weakest") {
      return pool.reduce((best, cur) =>
        cur.hull + cur.shield < best.hull + best.shield ? cur : best,
      );
    }
    if (shooter.stance === "semi_focus_heavy" || sidePriority === "strongest") {
      return pool.reduce((best, cur) => (cur.attack > best.attack ? cur : best));
    }
    if (sidePriority && sidePriority !== "balanced") {
      const classMatched = living.filter((u) => u.shipClass === sidePriority);
      if (classMatched.length > 0) {
        return classMatched[Math.floor(Math.random() * classMatched.length)];
      }
    }
    if (shooter.specialty?.effectType === "execute_low_hp") {
      const low = pool.filter((u) => u.hull / Math.max(1, u.maxHull) < 0.6);
      if (low.length > 0) {
        return low[Math.floor(Math.random() * low.length)];
      }
    }

    return pool[Math.floor(Math.random() * pool.length)];
  };

  const applyHit = (
    shooter: SimUnit,
    target: SimUnit,
    powerScale: number,
    round: number,
    allies: SimUnit[],
    enemies: SimUnit[],
    roundEvents: string[],
  ): number => {
    if (target.dead || shooter.attack <= 0) return 0;

    // Dodge first special
    if (target.dodgeFirstReady) {
      target.dodgeFirstReady = false;
      roundEvents.push(`${target.label} desviou (Escudo Ilusório)`);
      return 0;
    }

    // Evasion check (stealth bonus in R1)
    let effEvasion = target.evasion;
    if (round === 1 && target.specialty?.effectType === "stealth_recon") {
      effEvasion = Math.min(0.8, effEvasion + target.specialty.power * 0.5);
    }
    if (shooter.specialty?.effectType === "true_aim") {
      effEvasion = 0;
    }
    if (effEvasion > 0 && shooter.side !== target.side && Math.random() < effEvasion * 0.45) {
      return 0;
    }

    let dmg = shooter.attack * powerScale;
    const sp = shooter.specialty;

    if (sp) {
      if (sp.effectType === "anti_small" && SMALL_CLASSES.has(target.shipClass)) {
        dmg *= 1 + sp.power;
      } else if (sp.effectType === "anti_mid" && MID_CLASSES.has(target.shipClass)) {
        dmg *= 1 + sp.power;
      } else if (sp.effectType === "anti_capital" && CAPITAL_CLASSES.has(target.shipClass)) {
        dmg *= 1 + sp.power;
      } else if (sp.effectType === "siege_defense" && target.kind === "defense") {
        dmg *= 1 + sp.power;
      } else if (sp.effectType === "flank_backline" && target.row !== "front") {
        dmg *= 1 + sp.power;
      } else if (
        sp.effectType === "execute_low_hp" &&
        target.hull / Math.max(1, target.maxHull) < 0.55
      ) {
        dmg *= 1 + sp.power;
      } else if (sp.effectType === "berserk_low_hp" || sp.effectType === "last_stand") {
        const missingRatio = Math.max(0, 1 - shooter.hull / Math.max(1, shooter.maxHull));
        dmg *= 1 + missingRatio * sp.power;
      } else if (sp.effectType === "first_round_alpha" && round === 1) {
        dmg *= 1 + sp.power;
      } else if (sp.effectType === "doomsday_cycle" && round % 2 === 0) {
        dmg *= 1 + sp.power;
        roundEvents.push(`${shooter.label}: Canhão Doomsday!`);
      } else if (sp.effectType === "kill_stack") {
        dmg *= 1 + Math.min(1.0, shooter.kills * sp.power);
      } else if (sp.effectType === "vengeance") {
        const allyDead = (shooter.side === "A" ? attUnits : defUnits).filter((a) => a.dead).length;
        dmg *= 1 + Math.min(1.2, allyDead * sp.power);
      } else if (sp.effectType === "ramp_attack") {
        dmg *= 1 + (round - 1) * sp.power;
      }
    }

    // Critical hit
    let critRate = shooter.critChance;
    let critMult = sp?.effectType === "high_crit" ? 1.85 : 1.65;
    if (round === 1 && sp?.effectType === "first_strike_crit") {
      critRate = Math.min(0.9, critRate + sp.power);
    }
    if (sp?.effectType === "unshielded_crit" && target.shield <= 0) {
      critRate = 1.0;
      critMult = 1 + sp.power;
    }
    if (!target.critImmune && Math.random() < critRate) {
      dmg *= critMult;
    }

    // Intercept backline damage redirect
    if (target.row === "back") {
      const guard = (target.side === "A" ? allies : enemies).find(
        (a) => !a.dead && a !== target && a.specialty?.effectType === "intercept_backline",
      );
      if (guard) {
        const redirected = dmg * (guard.specialty?.power ?? 0.3);
        dmg -= redirected;
        guard.hull = Math.max(1, guard.hull - redirected * 0.65);
      }
    }

    // Armor mitigation & pierce
    let armorEff = target.armor;
    if (sp?.effectType === "corrode_armor") {
      target.armor = Math.max(0, Math.round(target.armor * (1 - sp.power)));
    }
    if (sp?.effectType === "armor_bypass") {
      armorEff *= 1 - sp.power;
    }
    const afterArmor = Math.max(dmg * 0.25, dmg - armorEff * 0.45);

    // Shield shatter / shield pierce
    let pierceRatio = shooter.shieldPierce;
    if (sp?.effectType === "armor_pierce") {
      pierceRatio = Math.max(pierceRatio, sp.power);
    }
    if (target.pierceImmune) pierceRatio = 0;

    if (sp?.effectType === "burn_plasma") {
      target.burnRemaining += Math.round(dmg * sp.power * 0.5);
    }
    if (sp?.effectType === "shield_burn") {
      target.shieldBurnPenalty = Math.max(0.3, 1 - sp.power);
    }
    if (sp?.effectType === "slow_target") {
      target.initiative = Math.max(1, target.initiative - sp.power);
    }
    if (sp?.effectType === "stun_chance" && Math.random() < sp.power) {
      target.stunned = true;
    }

    // Apply Shield + Hull damage (keeping OGame 1% bounce rule for tiny hits)
    if (afterArmor < target.maxShield * 0.01) {
      return afterArmor;
    }

    const directToHull = afterArmor * pierceRatio;
    const hitShieldPool = afterArmor - directToHull;

    if (target.shield > 0) {
      const shieldBonusMult = sp?.effectType === "shield_shatter" ? sp.power : 1;
      const effectiveOnShield = hitShieldPool * shieldBonusMult;
      if (target.shield >= effectiveOnShield) {
        target.shield -= effectiveOnShield;
      } else {
        const bleed = (effectiveOnShield - target.shield) / shieldBonusMult;
        target.shield = 0;
        target.hull -= bleed;
      }
    } else {
      target.hull -= hitShieldPool;
    }

    if (directToHull > 0) {
      target.hull -= directToHull;
    }

    // Lifesteal / shield drain
    if (shooter.lifesteal > 0) {
      shooter.hull = Math.min(shooter.maxHull, shooter.hull + afterArmor * shooter.lifesteal * 0.35);
    }
    if (sp?.effectType === "shield_lifesteal") {
      shooter.shield = Math.min(shooter.maxShield, shooter.shield + afterArmor * sp.power);
    }

    // Thorns reflect
    if (target.specialty?.effectType === "thorns_reflect" && afterArmor > 0) {
      shooter.hull -= afterArmor * target.specialty.power * 0.5;
      if (shooter.hull <= 0) shooter.dead = true;
    }

    // Adaptive armor
    if (target.specialty?.effectType === "adaptive_armor") {
      target.armor += Math.round(target.specialty.power * 0.5);
    }

    // Explosion check when below 70% hull
    if (target.hull <= 0) {
      target.dead = true;
    } else if (target.hull < target.maxHull * 0.7) {
      const explodeChance = (1 - target.hull / target.maxHull) * 0.72;
      if (Math.random() < explodeChance) {
        target.dead = true;
      }
    }

    if (target.dead) {
      shooter.kills += 1;
      if (target.specialty?.effectType === "death_nova") {
        const novaDmg = target.attack * target.specialty.power;
        const splashPool = allies.filter((a) => !a.dead);
        for (const spT of splashPool.slice(0, 2)) {
          spT.hull -= novaDmg * 0.5;
          if (spT.hull <= 0) spT.dead = true;
        }
        roundEvents.push(`${target.label}: Detonação Estelar!`);
      }
    }

    return afterArmor;
  };

  const rounds: CombatRoundSummary[] = [];
  let liveA = attUnits;
  let liveD = defUnits;

  for (let r = 1; r <= 6; r++) {
    if (liveA.length === 0 || liveD.length === 0) break;

    const roundEvents: string[] = [];

    // Regenerate shields at round start (modified by shieldRegen & shieldBurn)
    for (const u of liveA) {
      const baseRestore = u.maxShield * (0.8 + u.shieldRegen) * u.shieldBurnPenalty;
      u.shield = Math.min(u.maxShield, Math.max(u.shield, baseRestore));
      u.shieldBurnPenalty = 1;
    }
    for (const u of liveD) {
      const baseRestore = u.maxShield * (0.8 + u.shieldRegen) * u.shieldBurnPenalty;
      u.shield = Math.min(u.maxShield, Math.max(u.shield, baseRestore));
      u.shieldBurnPenalty = 1;
    }

    // Support / Carrier / Self-regen pre-round triggers
    const runSupportTriggers = (allies: SimUnit[]) => {
      for (const u of allies) {
        if (u.dead || !u.specialty) continue;
        const sp = u.specialty;
        if (sp.effectType === "heal_ally") {
          const hurt = allies
            .filter((a) => !a.dead && a.hull < a.maxHull)
            .sort((a, b) => a.hull / a.maxHull - b.hull / b.maxHull)[0];
          if (hurt) {
            hurt.hull = Math.min(hurt.maxHull, hurt.hull + hurt.maxHull * sp.power);
          }
        } else if (sp.effectType === "shield_ally") {
          const lowShield = allies
            .filter((a) => !a.dead && a.maxShield > 0 && a.shield < a.maxShield)
            .sort((a, b) => a.shield / a.maxShield - b.shield / b.maxShield)[0];
          if (lowShield) {
            lowShield.shield = Math.min(lowShield.maxShield, lowShield.shield + lowShield.maxShield * sp.power);
          }
        } else if (sp.effectType === "team_shield_regen") {
          for (const a of allies) {
            if (!a.dead) a.shield = Math.min(a.maxShield, a.shield + a.maxShield * sp.power);
          }
        } else if (sp.effectType === "self_hull_regen") {
          u.hull = Math.min(u.maxHull, u.hull + u.maxHull * sp.power);
        } else if (sp.effectType === "self_shield_regen") {
          u.shield = Math.min(u.maxShield, u.shield + u.maxShield * sp.power);
        }
      }
    };
    runSupportTriggers(liveA);
    runSupportTriggers(liveD);

    let aShots = 0;
    let aPower = 0;
    let dShots = 0;
    let dPower = 0;

    // Interleaved Initiative Turn Order
    const turnQueue = [...liveA, ...liveD].sort((a, b) => b.initiative - a.initiative);

    for (const shooter of turnQueue) {
      if (shooter.dead || shooter.attack <= 0) continue;
      if (shooter.stunned) {
        shooter.stunned = false;
        continue;
      }

      const allies = shooter.side === "A" ? liveA : liveD;
      const enemies = shooter.side === "A" ? liveD : liveA;
      const sidePriority = shooter.side === "A" ? attacker.priorityTarget : defender.priorityTarget;

      const executeAction = () => {
        const sp = shooter.specialty;
        const shotPatterns: number[] =
          sp?.effectType === "double_shot"
            ? [sp.power, sp.power]
            : sp?.effectType === "rotary_barrage"
              ? [sp.power, sp.power, sp.power]
              : sp?.effectType === "drone_swarm"
                ? [1.0, sp.power, sp.power, sp.power]
                : [1.0];

        let reaperTriggered = false;

        for (const scale of shotPatterns) {
          let keepFiring = true;
          let safety = 0;
          while (keepFiring && safety < 14) {
            safety++;
            const target = selectTarget(shooter, enemies, sidePriority);
            if (!target) break;

            const powerDone = applyHit(shooter, target, scale, r, allies, enemies, roundEvents);
            if (shooter.side === "A") {
              aShots++;
              aPower += powerDone;
            } else {
              dShots++;
              dPower += powerDone;
            }

            // Chain arc / Cleave secondary targets
            if (sp?.effectType === "chain_arc" || sp?.effectType === "cleave") {
              const extraTargets = enemies
                .filter((e) => !e.dead && e !== target)
                .slice(0, sp.effectType === "chain_arc" ? 1 : 2);
              for (const extra of extraTargets) {
                const subDmg = applyHit(
                  shooter,
                  extra,
                  scale * sp.power,
                  r,
                  allies,
                  enemies,
                  roundEvents,
                );
                if (shooter.side === "A") aPower += subDmg;
                else dPower += subDmg;
              }
            }

            if (target.dead && sp?.effectType === "reaper_reset" && !reaperTriggered) {
              reaperTriggered = true;
              roundEvents.push(`${shooter.label}: Colheita Contínua!`);
              keepFiring = true;
              continue;
            }

            const rf = shooter.rapidfire?.[target.unitId];
            const baseRfChance = rf && rf > 1 ? (rf - 1) / rf : 0;
            const bonusRf =
              shooter.rapidfireBonus +
              (sp?.effectType === "rapidfire_boost" ? sp.power : 0);
            const totalRfChance = Math.min(0.85, baseRfChance + (baseRfChance > 0 ? bonusRf * 0.5 : bonusRf * 0.35));
            keepFiring = totalRfChance > 0 && Math.random() < totalRfChance;
          }
        }
      };

      executeAction();
      if (
        !shooter.dead &&
        shooter.specialty?.effectType === "extra_turn" &&
        Math.random() < shooter.specialty.power
      ) {
        roundEvents.push(`${shooter.label}: Eco Hiperespacial (Turno Extra)`);
        executeAction();
      }
    }

    // Apply Burn damage at end of round
    for (const u of [...liveA, ...liveD]) {
      if (!u.dead && u.burnRemaining > 0) {
        u.hull -= u.burnRemaining;
        u.burnRemaining = Math.round(u.burnRemaining * 0.5);
        if (u.hull <= 0) u.dead = true;
      }
    }

    liveA = liveA.filter((u) => !u.dead);
    liveD = liveD.filter((u) => !u.dead);

    if (roundEvents.length > 0) {
      pushHighlight(`R${r}: ${roundEvents[0]}`);
    }

    rounds.push({
      round: r,
      attackerShots: aShots,
      attackerPower: Math.round(aPower),
      defenderShots: dShots,
      defenderPower: Math.round(dPower),
      attackerRemainingCount: liveA.length,
      defenderRemainingCount: liveD.length,
      tacticalEvents: roundEvents.slice(0, 4),
    });
  }

  const outcome: "attacker_win" | "defender_win" | "draw" =
    liveD.length === 0 && liveA.length > 0
      ? "attacker_win"
      : liveA.length === 0 && liveD.length > 0
        ? "defender_win"
        : "draw";

  const survivingAttackerShips: Partial<Record<ShipId, number>> = {};
  const survivingAttackerInstanceIds: string[] = [];
  const killsByInstanceId: Record<string, number> = {};

  for (const u of attUnits) {
    if (u.instanceId && u.kills > 0) {
      killsByInstanceId[u.instanceId] = u.kills;
    }
    if (!u.dead) {
      const sId = u.unitId as ShipId;
      survivingAttackerShips[sId] = (survivingAttackerShips[sId] ?? 0) + 1;
      if (u.instanceId) survivingAttackerInstanceIds.push(u.instanceId);
    }
  }

  const survivingDefenderShips = {} as Record<ShipId, number>;
  for (const sId of SHIP_ORDER) survivingDefenderShips[sId] = 0;

  const survivingDefenderDefenses = {} as Record<DefenseId, number>;
  for (const dId of DEFENSE_ORDER) survivingDefenderDefenses[dId] = 0;

  for (const u of liveD) {
    if (u.kind === "ship") {
      const sId = u.unitId as ShipId;
      survivingDefenderShips[sId] = (survivingDefenderShips[sId] ?? 0) + 1;
    } else {
      const dId = u.unitId as DefenseId;
      survivingDefenderDefenses[dId] = (survivingDefenderDefenses[dId] ?? 0) + 1;
    }
  }

  const attackerLosses: ResourceBundle = { metal: 0, crystal: 0, deuterium: 0 };
  const defenderLosses: ResourceBundle = { metal: 0, crystal: 0, deuterium: 0 };
  const debris: DebrisField = { metal: 0, crystal: 0 };

  const initialAttCounts: Partial<Record<ShipId, number>> = {};
  for (const u of attUnits) {
    const sId = u.unitId as ShipId;
    initialAttCounts[sId] = (initialAttCounts[sId] ?? 0) + 1;
  }
  const initialDefCounts: Partial<Record<ShipId, number>> = {};
  for (const u of defUnits) {
    if (u.kind === "ship") {
      const sId = u.unitId as ShipId;
      initialDefCounts[sId] = (initialDefCounts[sId] ?? 0) + 1;
    }
  }

  for (const sId of SHIP_ORDER) {
    const lost = Math.max(0, (initialAttCounts[sId] ?? 0) - (survivingAttackerShips[sId] ?? 0));
    if (lost > 0) {
      const c = SHIP_DEFS[sId].cost;
      attackerLosses.metal += lost * c.metal;
      attackerLosses.crystal += lost * c.crystal;
      attackerLosses.deuterium += lost * c.deuterium;
      debris.metal += Math.floor(lost * c.metal * 0.3);
      debris.crystal += Math.floor(lost * c.crystal * 0.3);
    }
    const defLost = Math.max(0, (initialDefCounts[sId] ?? 0) - (survivingDefenderShips[sId] ?? 0));
    if (defLost > 0) {
      const c = SHIP_DEFS[sId].cost;
      defenderLosses.metal += defLost * c.metal;
      defenderLosses.crystal += defLost * c.crystal;
      defenderLosses.deuterium += defLost * c.deuterium;
      debris.metal += Math.floor(defLost * c.metal * 0.3);
      debris.crystal += Math.floor(defLost * c.crystal * 0.3);
    }
  }

  const initialDefTurrets: Partial<Record<DefenseId, number>> = {};
  for (const u of defUnits) {
    if (u.kind === "defense") {
      const dId = u.unitId as DefenseId;
      initialDefTurrets[dId] = (initialDefTurrets[dId] ?? 0) + 1;
    }
  }

  const repairedDefenderDefenses = {} as Record<DefenseId, number>;
  for (const dId of DEFENSE_ORDER) {
    const orig = initialDefTurrets[dId] ?? 0;
    const surv = survivingDefenderDefenses[dId] ?? 0;
    const lost = Math.max(0, orig - surv);
    let repaired = 0;
    for (let i = 0; i < lost; i++) {
      if (Math.random() < 0.7) repaired++;
    }
    repairedDefenderDefenses[dId] = surv + repaired;
    const permLost = lost - repaired;
    if (permLost > 0) {
      const c = DEFENSE_DEFS[dId].cost;
      defenderLosses.metal += permLost * c.metal;
      defenderLosses.crystal += permLost * c.crystal;
      defenderLosses.deuterium += permLost * c.deuterium;
    }
  }

  return {
    outcome,
    survivingAttackerShips,
    survivingAttackerInstanceIds,
    survivingDefenderShips,
    repairedDefenderDefenses,
    attackerLosses,
    defenderLosses,
    debris,
    rounds,
    tacticalHighlights: highlights,
    killsByInstanceId,
  };
}
