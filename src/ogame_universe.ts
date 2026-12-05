import nodeCrypto from "node:crypto";
import fs from "node:fs";
import fsPromises from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import url from "node:url";
import {
  applyDiscountToCost,
  BUILDING_DEFS,
  BUILDING_ORDER,
  checkRequirements,
  computeCoordsDistance,
  computeFlightMetrics,
  computePlanetRates,
  DARK_MARKET_ITEMS,
  DEFAULT_UNIVERSE_SPEED,
  DEFENSE_DEFS,
  DEFENSE_ORDER,
  EQUIPMENT_DEFS,
  EQUIPMENT_ORDER,
  formatCoords,
  GALAXY_COUNT,
  getBuildingBuildDurationMs,
  getBuildingUpgradeCost,
  getEquipmentRarityLabel,
  getResearchDurationMs,
  getShipSellRefund,
  getShipUpgradeLevelCost,
  getTechUpgradeCost,
  getUnitBuildDurationMs,
  isCombatFleetShip,
  MAX_FLEET_SHIPS,
  normalizeUniverseSpeed,
  rollRandomEquipmentDrop,
  SHIP_DEFS,
  SHIP_ORDER,
  SLOTS_PER_SYSTEM,
  SYSTEMS_PER_GALAXY,
  TECH_DEFS,
  TECH_ORDER,
} from "./shared/ogame_catalog";
import {
  computeShipInstanceStats,
  runTacticalAutoBattle,
} from "./shared/tactical_autobattler";
import {
  combatHonorDelta,
  honorTitle,
  isBashingBlocked,
  isWithinNoobBand,
  noobProtectionStatus,
  pruneAttackLog,
} from "./shared/ogame_protection";
import {
  applyNpcLearning,
  createNpcProfile,
  npcArchetypeLabel,
  npcArchetypeTitle,
  npcLearningStage,
  npcMoodLabel,
  npcTargetMemory,
  npcTierLabel,
  npcUnit,
} from "./shared/npc_ai";
import type {
  AttackLogEntry,
  BuildingId,
  CombatRoundSummary,
  Coordinates,
  DarkMarketItemId,
  DebrisField,
  DefenseId,
  FleetMission,
  FleetMissionKind,
  FormationRow,
  GalaxySlotView,
  IncomingFleetView,
  MarketEquipmentOffer,
  NpcBattleLearning,
  NpcDossierView,
  NpcProfile,
  NpcTier,
  OgameClientSnapshot,
  OwnedEquipmentItem,
  OwnedShipInstance,
  PlanetBiome,
  PlanetState,
  PlayerEmpireState,
  RankingEntry,
  ResourceBundle,
  ShipClass,
  ShipId,
  TacticalStance,
  TechId,
  UniverseReport,
} from "./types";

const MAX_GALAXIES = GALAXY_COUNT;
const MAX_SYSTEMS = SYSTEMS_PER_GALAXY;
const EXPEDITION_POSITION = 16;
const MARKET_REFRESH_INTERVAL_MS = 10 * 60_000;
const VALID_STANCES = new Set<TacticalStance>([
  "auto_balanced",
  "auto_aggressive",
  "auto_defensive",
  "semi_focus_weak",
  "semi_focus_heavy",
  "semi_flank",
  "semi_support",
]);
const VALID_ROWS = new Set<FormationRow>(["front", "mid", "back"]);

// Cadência da IA dos NPCs (tempo real). O limite diário por jogador evita que
// uma noite offline vire uma avalanche de ataques.
const NPC_AI_INTERVAL_MS = 20_000;
const NPC_ECONOMY_INTERVAL_MS = 24_000;
const NPC_ECONOMY_JITTER_MS = 18_000;
const NPC_ATTACK_INTERVAL_MS = 10 * 60_000;
const NPC_PER_NPC_COOLDOWN_MS = 20 * 60_000;
const NPC_MAX_ATTACKS_PER_PLAYER_PER_DAY = 6;
const NPC_MIN_LOOT_VALUE = 2_000;
const NPC_PIRATE_FLOOR_POINTS = 1_200;
const NPC_IMPERIAL_FLOOR_POINTS = 24_000;

// Persist next to the project (data/ is gitignored) so an offline game keeps
// its progress and universe speed across restarts. Override with
// WORLD_STATE_PATH when a different location is needed.
const MODULE_DIR = path.dirname(url.fileURLToPath(import.meta.url));
const DEFAULT_WORLD_STATE_PATH = path.join(MODULE_DIR, "..", "data", "universe.json");

function emptyBuildings(): Record<BuildingId, number> {
  const out = {} as Record<BuildingId, number>;
  for (const id of BUILDING_ORDER) out[id] = 0;
  return out;
}

function emptyTechs(): Record<TechId, number> {
  const out = {} as Record<TechId, number>;
  for (const id of TECH_ORDER) out[id] = 0;
  return out;
}

function emptyShips(): Record<ShipId, number> {
  const out = {} as Record<ShipId, number>;
  for (const id of SHIP_ORDER) out[id] = 0;
  return out;
}

function emptyDefenses(): Record<DefenseId, number> {
  const out = {} as Record<DefenseId, number>;
  for (const id of DEFENSE_ORDER) out[id] = 0;
  return out;
}

function coordKey(c: Coordinates): string {
  return `${c.galaxy}:${c.system}:${c.position}`;
}

function biomeForPosition(pos: number, seed: number): { biome: PlanetBiome; tempMax: number; diameter: number; fields: number } {
  const biomes: PlanetBiome[] =
    pos <= 3
      ? ["volcanic", "desert"]
      : pos <= 6
        ? ["terran", "oceanic"]
        : pos <= 10
          ? ["terran", "crystal", "desert"]
          : ["ice", "crystal", "oceanic"];
  const biome = biomes[(pos + seed) % biomes.length];
  const tempMax = Math.round(130 - pos * 11 + ((seed % 25) - 12));
  const diameter = 9600 + ((pos * 731 + seed * 313) % 5200);
  const fields = Math.round((diameter / 1000) ** 2 * 1.35);
  return { biome, tempMax, diameter, fields };
}

interface PersistedUniverse {
  version: number;
  universeSpeed: number;
  players: Record<string, PlayerEmpireState>;
  planets: Record<string, PlanetState>;
  debris: Record<string, DebrisField>;
  fleets: FleetMission[];
  attackLog?: AttackLogEntry[];
  lastNpcAiAt?: number;
  lastNpcAttackAt?: number;
}

const NPC_ROMAN = ["", "II", "III", "IV", "V", "VI"];

const NPC_TIER_DATA: Record<
  NpcTier,
  { names: string[]; planetNames: string[]; points: number[] }
> = {
  abandoned: {
    names: [
      "Colônia Antiga",
      "Mineradora Zeta",
      "Estação Silício",
      "Éden Esquecido",
      "Veio Dourado",
      "Cristália",
      "Ruínas de Orin",
      "Depósito K-7",
    ],
    planetNames: [
      "Éden Esquecido",
      "Veio Dourado",
      "Cristália",
      "Poeira de Órion",
      "Campo Fóssil",
      "Veio de Quartzo",
      "Relíquia Perdida",
      "Silo Abandonado",
    ],
    points: [
      190, 400, 800, 1_500, 3_000, 6_000, 12_000, 25_000, 50_000, 100_000,
      250_000, 600_000, 1_200_000, 2_400_000,
    ],
  },
  pirate: {
    names: [
      "Corsário Kael",
      "Sindicato Vex",
      "Frota Ferro",
      "Corsários Bruma",
      "Contrabandistas Íris",
      "Clã Obsidiana",
      "Bando de Nix",
      "Esmagadores",
      "Mercenários Talos",
      "Frota Cinza",
    ],
    planetNames: [
      "Ninho Sombrio",
      "Forja Rubra",
      "Cinturão IX",
      "Abismo Azul",
      "Porto Clandestino",
      "Doca Fantasma",
      "Covil de Nix",
      "Estaleiro Negro",
      "Base Talos",
      "Ancoradouro Cinza",
    ],
    points: [
      6_000, 12_000, 25_000, 50_000, 100_000, 200_000, 400_000, 800_000,
      1_600_000, 3_200_000, 6_400_000, 12_800_000, 25_600_000,
    ],
  },
  imperial: {
    names: [
      "Império Krynn",
      "Legião Solaris",
      "Arcontes Ômega",
      "Domínio Vhal",
      "Concílio Aurum",
      "Trono de Vidro",
      "Casa Sable",
      "Ordem do Eclipse",
      "Império Meridian",
      "Alta Corte de Aeth",
    ],
    planetNames: [
      "Bastilha Aurora",
      "Cidadela Alta",
      "Núcleo Prime",
      "Palácio de Vhal",
      "Cúpula Dourada",
      "Trono de Vidro",
      "Fortaleza Sable",
      "Eclipse Eterno",
      "Meridiano Zero",
      "Corte de Aeth",
    ],
    points: [
      120_000, 240_000, 480_000, 960_000, 1_920_000, 3_840_000, 7_680_000,
      15_360_000, 30_720_000, 61_440_000, 122_880_000, 245_760_000,
      491_520_000,
    ],
  },
};

function npcName(base: string[], index: number): string {
  const name = base[index % base.length];
  const cycle = Math.floor(index / base.length);
  return cycle > 0 ? `${name} ${NPC_ROMAN[Math.min(cycle, NPC_ROMAN.length - 1)]}` : name;
}

function pointBreakdown(points: number): { economy: number; research: number; military: number } {
  const economy = Math.floor(points * 0.4);
  const research = Math.floor(points * 0.2);
  return { economy, research, military: Math.max(0, points - economy - research) };
}

function npcAttackerFloor(tier: NpcTier): number {
  if (tier === "pirate") return NPC_PIRATE_FLOOR_POINTS;
  if (tier === "imperial") return NPC_IMPERIAL_FLOOR_POINTS;
  return Number.POSITIVE_INFINITY;
}

function isCombatShip(id: ShipId): boolean {
  return isCombatFleetShip(id);
}

function createEquipmentItem(
  defId: string,
  source: OwnedEquipmentItem["source"],
  now: number,
): OwnedEquipmentItem {
  return {
    uid: `eq_${nodeCrypto.randomBytes(5).toString("hex")}`,
    defId,
    acquiredAt: now,
    source,
  };
}

function generateMarketOffers(): MarketEquipmentOffer[] {
  const weapons = EQUIPMENT_ORDER.filter((id) => EQUIPMENT_DEFS[id].category === "weapon");
  const armors = EQUIPMENT_ORDER.filter((id) => EQUIPMENT_DEFS[id].category === "armor");
  const items = EQUIPMENT_ORDER.filter((id) => EQUIPMENT_DEFS[id].category === "item");
  const pickedIds = new Set<string>();

  const pickOne = (pool: string[]) => {
    if (pool.length === 0) return;
    const choice = pool[Math.floor(Math.random() * pool.length)];
    pickedIds.add(choice);
  };

  pickOne(weapons);
  pickOne(armors);
  pickOne(items);
  while (pickedIds.size < Math.min(6, EQUIPMENT_ORDER.length)) {
    const def = rollRandomEquipmentDrop({ bonusRareWeight: 4 });
    pickedIds.add(def.id);
  }

  return Array.from(pickedIds).map((defId) => ({
    offerId: `mkt_${nodeCrypto.randomBytes(4).toString("hex")}`,
    defId,
    discountPct: 10 + Math.floor(Math.random() * 16),
    stock: 1 + (Math.random() < 0.35 ? 1 : 0),
  }));
}

export interface UniverseUpdateEvent {
  type: "ogame_tick";
  affectedPlayerIds: string[];
  serverTime: number;
}

export class OgameUniverseStore {
  private state: PersistedUniverse;
  private persistPath: string;
  private persistTimer: ReturnType<typeof setTimeout> | null = null;
  private tickInterval: ReturnType<typeof setInterval> | null = null;
  private onUpdate?: (evt: UniverseUpdateEvent) => void;

  constructor(opts: { persistPath?: string; onUpdate?: (evt: UniverseUpdateEvent) => void } = {}) {
    this.persistPath =
      opts.persistPath ||
      process.env.WORLD_STATE_PATH ||
      DEFAULT_WORLD_STATE_PATH;
    try {
      const persistDir = path.dirname(this.persistPath);
      if (persistDir && persistDir !== ".") {
        fs.mkdirSync(persistDir, { recursive: true });
        fs.accessSync(persistDir, fs.constants.W_OK);
      }
    } catch {
      // Read-only runtime (e.g. Cloud Run): fall back to the temp directory.
      this.persistPath = path.join(os.tmpdir(), "ogamex_pro_universe_v1.json");
    }
    this.onUpdate = opts.onUpdate;
    this.state = this.loadOrSeed();
    this.tickInterval = setInterval(() => {
      const affected = this.advanceUniverse(Date.now());
      if (affected.length > 0) {
        this.schedulePersist();
        this.onUpdate?.({
          type: "ogame_tick",
          affectedPlayerIds: affected,
          serverTime: Date.now(),
        });
      }
    }, 1000);
  }

  dispose(): void {
    if (this.tickInterval) {
      clearInterval(this.tickInterval);
      this.tickInterval = null;
    }
    if (this.persistTimer) {
      clearTimeout(this.persistTimer);
      this.persistTimer = null;
    }
    this.flushPersistSync();
  }

  private loadOrSeed(): PersistedUniverse {
    try {
      if (fs.existsSync(this.persistPath)) {
        const raw = JSON.parse(fs.readFileSync(this.persistPath, "utf8")) as PersistedUniverse;
        if (raw && raw.players && raw.planets && raw.version === 2) {
          this.normalizeUniverse(raw);
          return raw;
        }
        if (raw && raw.players && raw.planets && raw.version === 1) {
          return this.migrateV1(raw);
        }
      }
    } catch {
      // fall through to fresh seed
    }
    return this.createSeedUniverse();
  }

  private normalizeUniverse(raw: PersistedUniverse): void {
    for (const planet of Object.values(raw.planets)) {
      planet.buildings = { ...emptyBuildings(), ...(planet.buildings ?? {}) };
      planet.ships = { ...emptyShips(), ...(planet.ships ?? {}) };
      planet.defenses = { ...emptyDefenses(), ...(planet.defenses ?? {}) };
    }
    const now = Date.now();
    for (const player of Object.values(raw.players)) {
      player.techs = { ...emptyTechs(), ...(player.techs ?? {}) };
      if (typeof player.darkMatter !== "number" || !Number.isFinite(player.darkMatter)) {
        player.darkMatter = 0;
      }
      if (typeof player.honor !== "number" || !Number.isFinite(player.honor)) {
        player.honor = 0;
      }
      player.isNpc = Boolean(player.isNpc);
      if (player.isNpc) {
        if (
          typeof player.economyPoints !== "number" ||
          typeof player.researchPoints !== "number" ||
          typeof player.militaryPoints !== "number"
        ) {
          const breakdown = pointBreakdown(player.points);
          player.economyPoints = breakdown.economy;
          player.researchPoints = breakdown.research;
          player.militaryPoints = breakdown.military;
        }
        if (!player.npcProfile) {
          const tier = this.npcTierFromState(raw, player) ?? "pirate";
          player.npcProfile = createNpcProfile(player.id, tier);
        }
      } else {
        this.ensureHumanFleetState(player, raw.planets, now);
      }
    }
    raw.attackLog = Array.isArray(raw.attackLog) ? raw.attackLog : [];
    raw.lastNpcAiAt = typeof raw.lastNpcAiAt === "number" ? raw.lastNpcAiAt : now;
    raw.lastNpcAttackAt =
      typeof raw.lastNpcAttackAt === "number" ? raw.lastNpcAttackAt : now;
  }

  private ensureHumanFleetState(
    player: PlayerEmpireState,
    planetsMap: Record<string, PlanetState>,
    now: number,
  ): void {
    if (player.isNpc) return;
    if (!Array.isArray(player.equipmentInventory)) {
      player.equipmentInventory = [
        createEquipmentItem("wep_pulse_laser_1", "starter", now),
        createEquipmentItem("arm_titanium_plates", "starter", now),
      ];
    }
    if (!Array.isArray(player.fleetRoster)) {
      player.fleetRoster = [];
      let serial = Math.max(1, player.nextShipSerial ?? 1);
      for (const pid of player.planetIds) {
        const p = planetsMap[pid];
        if (!p) continue;
        for (const sId of SHIP_ORDER) {
          if (!isCombatFleetShip(sId)) continue;
          const cnt = Math.max(0, p.ships[sId] ?? 0);
          for (let i = 0; i < cnt && player.fleetRoster.length < MAX_FLEET_SHIPS; i++) {
            const def = SHIP_DEFS[sId];
            player.fleetRoster.push({
              id: `shp_${nodeCrypto.randomBytes(5).toString("hex")}`,
              shipId: sId,
              serial: serial++,
              planetId: pid,
              level: 1,
              maxSlots: def.baseSlots,
              equippedItemUids: [],
              stance: "auto_balanced",
              row: def.preferredRow,
              inFlightFleetId: null,
              battles: 0,
              kills: 0,
              createdAt: now,
            });
          }
        }
      }
      player.nextShipSerial = serial;
    }
    if (typeof player.nextShipSerial !== "number" || !Number.isFinite(player.nextShipSerial)) {
      const maxSerial = player.fleetRoster.reduce((acc, s) => Math.max(acc, s.serial), 0);
      player.nextShipSerial = maxSerial + 1;
    }
    if (!Array.isArray(player.marketOffers) || now >= (player.marketRefreshAt ?? 0)) {
      player.marketOffers = generateMarketOffers();
      player.marketRefreshAt = now + MARKET_REFRESH_INTERVAL_MS;
    }
  }

  private getQueuedCombatShipsCount(player: PlayerEmpireState): number {
    let total = 0;
    for (const pid of player.planetIds) {
      const p = this.state.planets[pid];
      if (!p) continue;
      for (const job of p.shipyardQueue) {
        if (job.kind === "ship" && isCombatFleetShip(job.unitId as ShipId)) {
          total += job.quantity;
        }
      }
    }
    return total;
  }

  private spawnCombatShipInstance(
    player: PlayerEmpireState,
    planetId: string,
    shipId: ShipId,
    now: number,
  ): OwnedShipInstance | null {
    if (player.isNpc || !isCombatFleetShip(shipId)) return null;
    this.ensureHumanFleetState(player, this.state.planets, now);
    const roster = player.fleetRoster!;
    if (roster.length >= MAX_FLEET_SHIPS) return null;
    const def = SHIP_DEFS[shipId];
    const serial = player.nextShipSerial ?? 1;
    player.nextShipSerial = serial + 1;
    const inst: OwnedShipInstance = {
      id: `shp_${nodeCrypto.randomBytes(5).toString("hex")}`,
      shipId,
      serial,
      planetId,
      level: 1,
      maxSlots: def.baseSlots,
      equippedItemUids: [],
      stance: "auto_balanced",
      row: def.preferredRow,
      inFlightFleetId: null,
      battles: 0,
      kills: 0,
      createdAt: now,
    };
    roster.push(inst);
    return inst;
  }

  private migrateV1(raw: PersistedUniverse): PersistedUniverse {
    const npcPlanetIds = new Set<string>();
    const npcCoords = new Set<string>();
    for (const planet of Object.values(raw.planets)) {
      if (planet.isNpc || planet.ownerId.startsWith("npc_")) {
        npcPlanetIds.add(planet.id);
        npcCoords.add(coordKey(planet.coords));
      }
    }
    for (const [id, player] of Object.entries(raw.players)) {
      if (player.planetIds.some((pid) => npcPlanetIds.has(pid)) || id.startsWith("npc_")) {
        delete raw.players[id];
      }
    }
    for (const pid of npcPlanetIds) delete raw.planets[pid];
    for (const key of npcCoords) delete raw.debris[key];
    raw.fleets = raw.fleets.filter((fleet) => Boolean(raw.players[fleet.ownerId]));
    raw.attackLog = [];
    raw.version = 2;
    raw.lastNpcAiAt = Date.now();
    raw.lastNpcAttackAt = Date.now();

    // Recalcula a pontuação dos jogadores humanos com o novo detalhamento.
    this.state = raw;
    for (const player of Object.values(raw.players)) {
      if (!player.isNpc) {
        player.honor = 0;
        this.recalculatePlayerPoints(player);
      }
    }
    this.seedNpcsInto(raw);
    return raw;
  }

  private createSeedUniverse(): PersistedUniverse {
    const state: PersistedUniverse = {
      version: 2,
      universeSpeed: DEFAULT_UNIVERSE_SPEED,
      players: {},
      planets: {},
      debris: {},
      fleets: [],
      attackLog: [],
      lastNpcAiAt: Date.now(),
      lastNpcAttackAt: Date.now(),
    };
    this.seedNpcsInto(state);
    return state;
  }

  private findFreeNpcCoords(
    state: PersistedUniverse,
    galaxy: number,
    system: number,
    position: number,
  ): Coordinates {
    const occupied = new Set(Object.values(state.planets).map((p) => coordKey(p.coords)));
    let s = Math.max(1, Math.min(MAX_SYSTEMS, system));
    let p = Math.max(1, Math.min(SLOTS_PER_SYSTEM, position));
    for (let attempts = 0; attempts < SLOTS_PER_SYSTEM * MAX_SYSTEMS; attempts++) {
      const coords = { galaxy, system: s, position: p };
      if (!occupied.has(coordKey(coords))) return coords;
      p += 1;
      if (p > SLOTS_PER_SYSTEM) {
        p = 1;
        s += 1;
        if (s > MAX_SYSTEMS) s = 1;
      }
    }
    return { galaxy, system: 1, position: 1 };
  }

  private seedNpcsInto(state: PersistedUniverse): void {
    const now = Date.now();
    const tiers: NpcTier[] = ["abandoned", "pirate", "imperial"];
    let globalIndex = 0;

    for (const tier of tiers) {
      const data = NPC_TIER_DATA[tier];
      const galaxy = tier === "abandoned" ? 1 : tier === "pirate" ? 2 : 3;

      for (let i = 0; i < data.points.length; i++) {
        const points = data.points[i];
        const ownerId = `npc_${tier}_${i + 1}`;
        const name = npcName(data.names, i);
        const planetName = npcName(data.planetNames, i);
        const preferredSystem = 1 + Math.floor(i / 2) * 3;
        const preferredPosition = 2 + ((i * 5) % 14);
        const coords = this.findFreeNpcCoords(
          state,
          galaxy,
          preferredSystem,
          preferredPosition,
        );
        const techs = emptyTechs();
        const buildings = emptyBuildings();
        const ships = emptyShips();
        const defenses = emptyDefenses();
        const scale = 1 + Math.floor(i / 3);

        if (tier === "abandoned") {
          buildings.metal_mine = 5 + Math.floor(i / 2);
          buildings.crystal_mine = 4 + Math.floor(i / 2);
          buildings.deuterium_synthesizer = 2 + Math.floor(i / 3);
          buildings.solar_plant = 6 + Math.floor(i / 2);
          state.debris[coordKey(coords)] = {
            metal: 3_200 + i * 700,
            crystal: 1_800 + i * 400,
          };
        } else if (tier === "pirate") {
          techs.weapons_tech = 2 + Math.floor(i / 2);
          techs.shielding_tech = 2 + Math.floor(i / 3);
          techs.armour_tech = 2 + Math.floor(i / 3);
          buildings.metal_mine = 7 + Math.floor(i / 3);
          buildings.crystal_mine = 6 + Math.floor(i / 3);
          buildings.solar_plant = 8 + Math.floor(i / 3);
          buildings.shipyard = 4 + Math.floor(i / 4);
          ships.light_fighter = 8 * scale;
          ships.heavy_fighter = 2 * scale;
          ships.cruiser = scale;
          ships.small_cargo = 3 * scale;
          defenses.rocket_launcher = 8 * scale;
          defenses.light_laser = 6 * scale;
        } else {
          techs.weapons_tech = 5 + Math.floor(i / 2);
          techs.shielding_tech = 5 + Math.floor(i / 3);
          techs.armour_tech = 5 + Math.floor(i / 3);
          buildings.metal_mine = 11 + Math.floor(i / 3);
          buildings.crystal_mine = 9 + Math.floor(i / 3);
          buildings.deuterium_synthesizer = 7 + Math.floor(i / 4);
          buildings.solar_plant = 12 + Math.floor(i / 3);
          buildings.shipyard = 7 + Math.floor(i / 4);
          buildings.research_lab = 6 + Math.floor(i / 5);
          ships.light_fighter = 30 * scale;
          ships.cruiser = 8 * scale;
          ships.battleship = 4 * scale;
          ships.battlecruiser = 2 * scale;
          defenses.rocket_launcher = 30 * scale;
          defenses.light_laser = 20 * scale;
          defenses.heavy_laser = 8 * scale;
          defenses.small_shield_dome = 1;
          if (scale >= 3) defenses.large_shield_dome = 1;
        }

        const geo = biomeForPosition(coords.position, globalIndex + 7);
        const planetId = `p_${ownerId}`;
        const resources: ResourceBundle = {
          metal: Math.floor(5_000 + points * 4),
          crystal: Math.floor(3_000 + points * 2.5),
          deuterium: Math.floor(1_500 + points * 1.2),
        };

        state.planets[planetId] = {
          id: planetId,
          ownerId,
          ownerName: name,
          isNpc: true,
          name: planetName,
          coords,
          biome: geo.biome,
          temperatureMax: geo.tempMax,
          diameterKm: geo.diameter,
          fieldsUsed: Object.values(buildings).reduce((a, b) => a + b, 0),
          fieldsMax: Math.max(geo.fields, 120),
          hasMoon: tier === "imperial",
          resources,
          lastResourceUpdateAt: now,
          buildings,
          ships,
          defenses,
          buildingQueue: null,
          shipyardQueue: [],
          npcTier: tier,
        };

        const breakdown = pointBreakdown(points);
        state.players[ownerId] = {
          id: ownerId,
          commanderName: name,
          darkMatter: 0,
          points,
          techs,
          researchQueue: null,
          planetIds: [planetId],
          reports: [],
          isNpc: true,
          honor: 0,
          economyPoints: breakdown.economy,
          researchPoints: breakdown.research,
          militaryPoints: breakdown.military,
          npcNextAttackAt: now + NPC_PER_NPC_COOLDOWN_MS,
          npcProfile: createNpcProfile(ownerId, tier, `${ownerId}:${globalIndex}`, now),
        };
        globalIndex++;
      }
    }
  }

  private schedulePersist(): void {
    if (this.persistTimer) return;
    this.persistTimer = setTimeout(() => {
      this.persistTimer = null;
      void fsPromises
        .writeFile(this.persistPath, JSON.stringify(this.state), "utf8")
        .catch(() => {});
    }, 600);
  }

  private flushPersistSync(): void {
    try {
      fs.writeFileSync(this.persistPath, JSON.stringify(this.state), "utf8");
    } catch {
      // ignore
    }
  }

  private findFreeHomeworldSlot(): Coordinates {
    const occupied = new Set(Object.values(this.state.planets).map((p) => coordKey(p.coords)));
    for (let gal = 1; gal <= MAX_GALAXIES; gal++) {
      for (let sys = 1; sys <= MAX_SYSTEMS; sys++) {
        for (const pos of [4, 6, 7, 9, 10, 12, 5, 11, 8, 3, 13, 2, 14, 1, 15]) {
          const coords = { galaxy: gal, system: sys, position: pos };
          if (!occupied.has(coordKey(coords))) return coords;
        }
      }
    }
    return { galaxy: 1, system: 1, position: 4 };
  }

  ensurePlayer(playerId: string): PlayerEmpireState {
    const existing = this.state.players[playerId];
    if (existing) {
      const validPlanets = existing.planetIds.filter((pid) => Boolean(this.state.planets[pid]));
      if (validPlanets.length > 0) {
        existing.planetIds = validPlanets;
        return existing;
      }
    }

    const now = Date.now();
    const coords = this.findFreeHomeworldSlot();
    const planetId = `p_${nodeCrypto.randomBytes(5).toString("hex")}`;
    const numSuffix = (Object.keys(this.state.players).length % 900) + 100;
    const commanderName = `Comandante #${numSuffix}`;
    const buildings = emptyBuildings();
    const ships = emptyShips();
    const defenses = emptyDefenses();
    const techs = emptyTechs();

    const planet: PlanetState = {
      id: planetId,
      ownerId: playerId,
      ownerName: commanderName,
      isNpc: false,
      name: "Terra Nova",
      coords,
      biome: "terran",
      temperatureMax: 42,
      diameterKm: 12800,
      fieldsUsed: 0,
      fieldsMax: 185,
      hasMoon: false,
      resources: { metal: 950, crystal: 650, deuterium: 250 },
      lastResourceUpdateAt: now,
      buildings,
      ships,
      defenses,
      buildingQueue: null,
      shipyardQueue: [],
    };

    const player: PlayerEmpireState = {
      id: playerId,
      commanderName,
      darkMatter: 500,
      points: 10,
      techs,
      researchQueue: null,
      planetIds: [planetId],
      fleetRoster: [],
      equipmentInventory: [
        createEquipmentItem("wep_pulse_laser_1", "starter", now),
        createEquipmentItem("arm_titanium_plates", "starter", now),
      ],
      marketOffers: generateMarketOffers(),
      marketRefreshAt: now + MARKET_REFRESH_INTERVAL_MS,
      nextShipSerial: 1,
      reports: [
        {
          id: `rep_${nodeCrypto.randomBytes(4).toString("hex")}`,
          kind: "expedition",
          title: "Base Colonial Ativada",
          createdAt: now,
          read: false,
          coords,
          summary:
            "Bem-vindo ao Ogamex Pro 4X! Construa até 10 naves de combate únicas no Hangar, equipe armas/blindagens e explore ou batalhe pela Galáxia.",
        },
      ],
      isNpc: false,
      honor: 0,
      economyPoints: 0,
      researchPoints: 0,
      militaryPoints: 0,
    };

    this.state.planets[planetId] = planet;
    this.state.players[playerId] = player;
    this.schedulePersist();
    return player;
  }

  private accruePlanetResources(planet: PlanetState, now: number): void {
    const owner = this.state.players[planet.ownerId];
    if (!owner) return;
    const elapsedMs = Math.max(0, now - planet.lastResourceUpdateAt);
    if (elapsedMs < 50) return;

    const rates = computePlanetRates(planet, owner.techs, this.state.universeSpeed);
    const hours = elapsedMs / 3600000;

    if (rates.metalPerHour > 0 && planet.resources.metal < rates.storageCap.metal) {
      planet.resources.metal = Math.min(
        rates.storageCap.metal,
        planet.resources.metal + rates.metalPerHour * hours,
      );
    }
    if (rates.crystalPerHour > 0 && planet.resources.crystal < rates.storageCap.crystal) {
      planet.resources.crystal = Math.min(
        rates.storageCap.crystal,
        planet.resources.crystal + rates.crystalPerHour * hours,
      );
    }
    if (rates.deuteriumPerHour > 0 && planet.resources.deuterium < rates.storageCap.deuterium) {
      planet.resources.deuterium = Math.min(
        rates.storageCap.deuterium,
        planet.resources.deuterium + rates.deuteriumPerHour * hours,
      );
    }
    if (rates.darkMatterPerHour > 0) {
      owner.darkMatter = (owner.darkMatter ?? 0) + rates.darkMatterPerHour * hours;
    }
    planet.lastResourceUpdateAt = now;
  }

  private recalculatePlayerPoints(player: PlayerEmpireState): void {
    const isNpc =
      player.isNpc || player.planetIds.some((pid) => Boolean(this.state.planets[pid]?.isNpc));
    if (isNpc) {
      player.isNpc = true;
      if (
        typeof player.economyPoints !== "number" ||
        typeof player.researchPoints !== "number" ||
        typeof player.militaryPoints !== "number"
      ) {
        const breakdown = pointBreakdown(player.points);
        player.economyPoints = breakdown.economy;
        player.researchPoints = breakdown.research;
        player.militaryPoints = breakdown.military;
      }
      return;
    }

    let buildingSpent = 0;
    let researchSpent = 0;
    let militarySpent = 0;
    for (const pid of player.planetIds) {
      const p = this.state.planets[pid];
      if (!p) continue;
      for (const bId of BUILDING_ORDER) {
        const lvl = p.buildings[bId] ?? 0;
        for (let l = 0; l < lvl; l++) {
          const c = getBuildingUpgradeCost(bId, l);
          buildingSpent += c.metal + c.crystal + c.deuterium;
        }
      }
      for (const sId of SHIP_ORDER) {
        const cnt = p.ships[sId] ?? 0;
        if (cnt > 0) {
          const c = SHIP_DEFS[sId].cost;
          militarySpent += cnt * (c.metal + c.crystal + c.deuterium);
        }
      }
      for (const dId of DEFENSE_ORDER) {
        const cnt = p.defenses[dId] ?? 0;
        if (cnt > 0) {
          const c = DEFENSE_DEFS[dId].cost;
          militarySpent += cnt * (c.metal + c.crystal + c.deuterium);
        }
      }
    }
    for (const tId of TECH_ORDER) {
      const lvl = player.techs[tId] ?? 0;
      for (let l = 0; l < lvl; l++) {
        const c = getTechUpgradeCost(tId, l);
        researchSpent += c.metal + c.crystal + c.deuterium;
      }
    }
    player.economyPoints = Math.floor(buildingSpent / 1000);
    player.researchPoints = Math.floor(researchSpent / 1000);
    player.militaryPoints = Math.floor(militarySpent / 1000);
    player.points = Math.max(
      1,
      Math.floor((buildingSpent + researchSpent + militarySpent) / 1000),
    );
  }

  private pushReport(player: PlayerEmpireState, report: UniverseReport): void {
    if (player.isNpc) return;
    player.reports.unshift(report);
    if (player.reports.length > 40) {
      player.reports.length = 40;
    }
  }

  advanceUniverse(now = Date.now()): string[] {
    const affected = new Set<string>();

    for (const planet of Object.values(this.state.planets)) {
      this.accruePlanetResources(planet, now);

      if (planet.buildingQueue && now >= planet.buildingQueue.finishesAt) {
        const q = planet.buildingQueue;
        planet.buildings[q.buildingId] = q.targetLevel;
        planet.fieldsUsed = Object.values(planet.buildings).reduce((a, b) => a + b, 0);
        planet.buildingQueue = null;
        const owner = this.state.players[planet.ownerId];
        if (owner) {
          this.recalculatePlayerPoints(owner);
          affected.add(owner.id);
        }
      }

      while (planet.shipyardQueue.length > 0 && now >= planet.shipyardQueue[0].nextUnitAt) {
        const job = planet.shipyardQueue[0];
        const owner = this.state.players[planet.ownerId];
        if (job.kind === "ship") {
          const sId = job.unitId as ShipId;
          planet.ships[sId] = (planet.ships[sId] ?? 0) + 1;
          if (owner && !owner.isNpc && isCombatFleetShip(sId)) {
            this.spawnCombatShipInstance(owner, planet.id, sId, job.nextUnitAt);
          }
        } else {
          const dId = job.unitId as DefenseId;
          planet.defenses[dId] = (planet.defenses[dId] ?? 0) + 1;
        }
        job.quantity -= 1;
        if (job.quantity <= 0) {
          planet.shipyardQueue.shift();
          if (planet.shipyardQueue.length > 0) {
            // Start the next job exactly when this one finished so units queued
            // while the server was busy/offline still complete on schedule.
            planet.shipyardQueue[0].nextUnitAt =
              job.nextUnitAt + planet.shipyardQueue[0].unitDurationMs;
          }
        } else {
          job.nextUnitAt += job.unitDurationMs;
        }
        if (owner) {
          this.recalculatePlayerPoints(owner);
          affected.add(owner.id);
        }
      }
    }

    for (const player of Object.values(this.state.players)) {
      if (player.researchQueue && now >= player.researchQueue.finishesAt) {
        const rq = player.researchQueue;
        player.techs[rq.techId] = rq.targetLevel;
        player.researchQueue = null;
        this.recalculatePlayerPoints(player);
        affected.add(player.id);
      }
    }

    const remainingFleets: FleetMission[] = [];
    for (const fleet of this.state.fleets) {
      if (fleet.phase === "outbound" && now >= fleet.arrivalAt) {
        const keepFleet = this.resolveFleetArrival(fleet, now, affected);
        if (keepFleet) remainingFleets.push(keepFleet);
      } else if (fleet.phase === "returning" && fleet.returnAt && now >= fleet.returnAt) {
        this.resolveFleetReturn(fleet, affected);
      } else {
        remainingFleets.push(fleet);
      }
    }
    this.state.fleets = remainingFleets;
    this.state.attackLog = pruneAttackLog(this.state.attackLog ?? [], now);
    this.runNpcEconomy(now, affected);
    this.maybeLaunchNpcAttacks(now, affected);

    return Array.from(affected);
  }

  private npcTierFromState(
    state: PersistedUniverse,
    player: PlayerEmpireState,
  ): NpcTier | null {
    const planet = player.planetIds
      .map((pid) => state.planets[pid])
      .find((p) => Boolean(p));
    if (planet?.npcTier) return planet.npcTier;
    if (player.id.includes("pirate")) return "pirate";
    if (player.id.includes("imperial")) return "imperial";
    if (player.id.includes("abandoned")) return "abandoned";
    return null;
  }

  private npcTierOf(player: PlayerEmpireState): NpcTier | null {
    return this.npcTierFromState(this.state, player);
  }

  private ensureNpcProfile(player: PlayerEmpireState): NpcProfile | null {
    if (!player.isNpc) return null;
    if (!player.npcProfile) {
      const tier = this.npcTierOf(player) ?? "pirate";
      player.npcProfile = createNpcProfile(player.id, tier);
    }
    return player.npcProfile;
  }

  private countNpcAttacksAgainstPlayer(
    player: PlayerEmpireState,
    now: number,
  ): number {
    const cutoff = now - 24 * 60 * 60 * 1000;
    const planetIds = new Set(player.planetIds);
    return (this.state.attackLog ?? []).filter((entry) => {
      if (entry.at < cutoff) return false;
      if (!planetIds.has(entry.targetPlanetId)) return false;
      return Boolean(this.state.players[entry.attackerId]?.isNpc);
    }).length;
  }

  private pickNpcAttackShips(
    planet: PlanetState,
    profile: NpcProfile,
  ): Partial<Record<ShipId, number>> {
    const picked: Partial<Record<ShipId, number>> = {};
    let combatShips = 0;
    const ratio = Math.max(
      0.3,
      Math.min(0.9, 0.34 + profile.traits.aggression * 0.5 - profile.traits.caution * 0.12),
    );
    for (const sId of SHIP_ORDER) {
      if (!isCombatShip(sId)) continue;
      const available = planet.ships[sId] ?? 0;
      if (available <= 0) continue;
      const count = Math.max(1, Math.floor(available * ratio));
      picked[sId] = count;
      combatShips += count;
    }
    return combatShips > 0 ? picked : {};
  }

  private npcMilitaryValue(planet: PlanetState): number {
    let value = 0;
    for (const [sId, count] of Object.entries(planet.ships) as [ShipId, number][]) {
      if (!count) continue;
      const c = SHIP_DEFS[sId].cost;
      value += count * (c.metal + c.crystal + c.deuterium);
    }
    for (const [dId, count] of Object.entries(planet.defenses) as [DefenseId, number][]) {
      if (!count) continue;
      const c = DEFENSE_DEFS[dId].cost;
      value += count * (c.metal + c.crystal + c.deuterium);
    }
    return value;
  }

  private npcTargetScore(
    npc: PlayerEmpireState,
    profile: NpcProfile,
    targetPlayer: PlayerEmpireState,
    targetPlanet: PlanetState,
    origin: PlanetState,
    now: number,
  ): number {
    const metalWeight = profile.likes.includes("metal") ? 1.35 : 1;
    const crystalWeight = profile.likes.includes("cristal") ? 1.35 : 1.1;
    const deuteriumWeight = profile.likes.includes("deutério") ? 1.5 : 1.25;
    const lootValue =
      targetPlanet.resources.metal * metalWeight +
      targetPlanet.resources.crystal * crystalWeight +
      targetPlanet.resources.deuterium * deuteriumWeight;
    if (lootValue < NPC_MIN_LOOT_VALUE) return -Infinity;

    const attackShips = this.pickNpcAttackShips(origin, profile);
    const attackValue = Object.entries(attackShips).reduce((sum, [sId, count]) => {
      if (!count) return sum;
      const c = SHIP_DEFS[sId as ShipId].cost;
      return sum + count * (c.metal + c.crystal + c.deuterium);
    }, 0);
    if (attackValue <= 0) return -Infinity;

    const defenseValue = this.npcMilitaryValue(targetPlanet);
    const risk = defenseValue / Math.max(1, attackValue);
    const memory = npcTargetMemory(profile, targetPlayer.id);
    const grudge =
      profile.memory.grudgePlayerId === targetPlayer.id &&
      (profile.memory.grudgeUntil ?? 0) > now;

    let score = lootValue * (0.8 + profile.traits.greed * 0.6);
    score *= 1 + (memory?.wins ?? 0) * 0.08 - (memory?.losses ?? 0) * 0.18;
    score *= 1 - Math.min(0.8, profile.traits.caution * Math.max(0, risk - 0.5));
    const patienceRange = 60_000 + profile.traits.patience * 80_000;
    score *=
      1 -
      Math.min(
        0.45,
        computeCoordsDistance(origin.coords, targetPlanet.coords) / patienceRange,
      );
    if (grudge) score *= 1.5;
    if (risk > 1.15 && profile.traits.caution > 0.55) score *= 0.28;
    if (targetPlayer.points < npc.points * 0.4) {
      score *= 1 - profile.traits.honor * 0.3;
    }
    return score;
  }

  private launchNpcAttack(
    npc: PlayerEmpireState,
    targetPlanet: PlanetState,
    targetPlayer: PlayerEmpireState,
    now: number,
  ): boolean {
    const origin = npc.planetIds
      .map((pid) => this.state.planets[pid])
      .find((p): p is PlanetState => Boolean(p));
    if (!origin) return false;
    const profile = this.ensureNpcProfile(npc);
    if (!profile) return false;

    const ships = this.pickNpcAttackShips(origin, profile);
    const totalShips = Object.values(ships).reduce((a, b) => a + (b ?? 0), 0);
    if (totalShips <= 0) return false;

    const metrics = computeFlightMetrics(
      ships,
      origin.coords,
      targetPlanet.coords,
      npc.techs,
      100,
      this.state.universeSpeed,
    );

    for (const [sId, count] of Object.entries(ships) as [ShipId, number][]) {
      origin.ships[sId] = Math.max(0, (origin.ships[sId] ?? 0) - count);
    }
    origin.resources.deuterium = Math.max(0, origin.resources.deuterium - metrics.fuel);

    const fleet: FleetMission = {
      id: `flt_${nodeCrypto.randomBytes(5).toString("hex")}`,
      ownerId: npc.id,
      ownerName: npc.commanderName,
      mission: "attack",
      originPlanetId: origin.id,
      originCoords: { ...origin.coords },
      originName: origin.name,
      targetCoords: { ...targetPlanet.coords },
      targetPlanetId: targetPlanet.id,
      targetName: targetPlanet.name,
      ships,
      cargo: { metal: 0, crystal: 0, deuterium: 0 },
      fuelUsed: metrics.fuel,
      departedAt: now,
      arrivalAt: now + metrics.durationMs,
      returnAt: null,
      phase: "outbound",
    };
    this.state.fleets.push(fleet);

    this.state.attackLog = this.state.attackLog ?? [];
    this.state.attackLog.push({
      attackerId: npc.id,
      targetPlanetId: targetPlanet.id,
      at: now,
    });
    const cooldown =
      NPC_PER_NPC_COOLDOWN_MS *
      (1.15 -
        profile.traits.aggression * 0.45 +
        profile.traits.caution * 0.35 +
        profile.traits.patience * 0.15);
    npc.npcNextAttackAt = now + Math.max(8 * 60_000, Math.round(cooldown));
    profile.memory.lastAction = `Lançou um raide contra ${targetPlanet.name}`;
    profile.memory.lastActionAt = now;

    const etaSeconds = Math.max(1, Math.round(metrics.durationMs / 1000));
    this.pushReport(targetPlayer, {
      id: `rep_${nodeCrypto.randomBytes(4).toString("hex")}`,
      kind: "alert",
      title: `Frota hostil detectada — ${npc.commanderName}`,
      createdAt: now,
      read: false,
      coords: { ...targetPlanet.coords },
      summary: `${npc.commanderName} partiu de ${formatCoords(origin.coords)} rumo a ${targetPlanet.name}. Chegada em ~${etaSeconds}s. Reforce as defesas!`,
    });
    return true;
  }

  private maybeLaunchNpcAttacks(now: number, affected: Set<string>): void {
    const lastCheck = this.state.lastNpcAiAt ?? 0;
    if (!lastCheck) {
      this.state.lastNpcAiAt = now;
      return;
    }
    if (now - lastCheck < NPC_AI_INTERVAL_MS) return;
    this.state.lastNpcAiAt = now;

    const lastAttack = this.state.lastNpcAttackAt ?? 0;
    if (now - lastAttack < NPC_ATTACK_INTERVAL_MS) return;

    const humans = Object.values(this.state.players).filter(
      (p) => !p.isNpc && p.planetIds.length > 0,
    );
    if (humans.length === 0) return;

    const incomingNpcTargets = new Set(
      this.state.fleets
        .filter(
          (f) =>
            f.phase === "outbound" &&
            f.mission === "attack" &&
            Boolean(this.state.players[f.ownerId]?.isNpc),
        )
        .map((f) => this.state.planets[f.targetPlanetId ?? ""]?.ownerId)
        .filter((ownerId): ownerId is string => Boolean(ownerId)),
    );

    const npcs = Object.values(this.state.players).filter((p) => {
      if (!p.isNpc) return false;
      const tier = this.npcTierOf(p);
      return tier === "pirate" || tier === "imperial";
    });

    for (const human of humans) {
      if (incomingNpcTargets.has(human.id)) continue;
      if (this.countNpcAttacksAgainstPlayer(human, now) >= NPC_MAX_ATTACKS_PER_PLAYER_PER_DAY) {
        continue;
      }

      let best: {
        npc: PlayerEmpireState;
        planet: PlanetState;
        score: number;
      } | null = null;

      for (const npc of npcs) {
        if (npc.npcNextAttackAt && now < npc.npcNextAttackAt) continue;
        if (npc.planetIds.length === 0) continue;
        const tier = this.npcTierOf(npc);
        if (!tier || tier === "abandoned") continue;
        if (human.points < npcAttackerFloor(tier)) continue;
        if (!isWithinNoobBand(npc.points, human.points)) continue;

        const profile = this.ensureNpcProfile(npc);
        if (!profile) continue;
        const origin = npc.planetIds
          .map((pid) => this.state.planets[pid])
          .find((p): p is PlanetState => Boolean(p));
        if (!origin) continue;

        for (const pid of human.planetIds) {
          const planet = this.state.planets[pid];
          if (!planet) continue;
          if (isBashingBlocked(this.state.attackLog ?? [], npc.id, planet.id, now)) continue;
          const score = this.npcTargetScore(npc, profile, human, planet, origin, now);
          if (!Number.isFinite(score) || score <= 0) continue;
          if (!best || score > best.score) {
            best = { npc, planet, score };
          }
        }
      }

      if (!best) continue;

      const launched = this.launchNpcAttack(best.npc, best.planet, human, now);
      if (launched) {
        this.state.lastNpcAttackAt = now;
        affected.add(best.npc.id);
        affected.add(human.id);
        return;
      }
    }
  }

  /**
   * The economy AI is intentionally local and cheap: each active NPC may start
   * one action per interval. Building, research and hangar queues are separate,
   * but the NPC still only spends once per tick so it cannot outrun players.
   */
  private runNpcEconomy(now: number, affected: Set<string>): void {
    for (const npc of Object.values(this.state.players)) {
      if (!npc.isNpc) continue;
      const tier = this.npcTierOf(npc);
      if (tier !== "pirate" && tier !== "imperial") continue;
      const profile = this.ensureNpcProfile(npc);
      if (!profile) continue;
      if (now < (profile.memory.nextActionAt ?? 0)) continue;
      profile.memory.nextActionAt =
        now + NPC_ECONOMY_INTERVAL_MS + Math.floor(Math.random() * NPC_ECONOMY_JITTER_MS);

      const planet = npc.planetIds
        .map((pid) => this.state.planets[pid])
        .find((p): p is PlanetState => Boolean(p));
      if (!planet) continue;

      if (this.npcAct(npc, planet, profile, now)) {
        affected.add(npc.id);
        this.schedulePersist();
      }
    }
  }

  private npcAct(
    npc: PlayerEmpireState,
    planet: PlanetState,
    profile: NpcProfile,
    now: number,
  ): boolean {
    const rates = computePlanetRates(planet, npc.techs, this.state.universeSpeed);
    const options: Array<{ kind: "building" | "research" | "units"; score: number }> = [];
    const focus = profile.focus;

    if (!planet.buildingQueue) {
      let score = 2 + focus.economy * 8 + focus.research * 1.5;
      if (rates.energyFactor < 0.9) score += 6;
      if (
        planet.resources.metal > rates.storageCap.metal * 0.9 ||
        planet.resources.crystal > rates.storageCap.crystal * 0.9
      ) {
        score += 4;
      }
      score += npcUnit(npc.id, `act:building:${now}`) * 2;
      options.push({ kind: "building", score });
    }
    if (!npc.researchQueue) {
      const score =
        1 +
        focus.research * 9 +
        profile.traits.curiosity * 1.5 +
        npcUnit(npc.id, `act:research:${now}`) * 2;
      options.push({ kind: "research", score });
    }
    if (planet.shipyardQueue.length === 0) {
      const threat =
        profile.memory.defensesLost > profile.memory.defensesWon &&
        profile.memory.defensesLost > 0
          ? 2
          : 0;
      const score =
        1 +
        (focus.military + focus.defense) * 7 +
        threat +
        npcUnit(npc.id, `act:units:${now}`) * 2;
      options.push({ kind: "units", score });
    }

    options.sort((a, b) => b.score - a.score);
    for (const option of options) {
      if (option.kind === "building" && this.npcTryBuilding(npc, planet, profile, rates, now)) {
        return true;
      }
      if (option.kind === "research" && this.npcTryResearch(npc, planet, profile, now)) {
        return true;
      }
      if (option.kind === "units" && this.npcTryUnits(npc, planet, profile, now)) {
        return true;
      }
    }
    return false;
  }

  private npcReserve(profile: NpcProfile): ResourceBundle {
    const scale = 1 + profile.traits.greed * 2;
    return {
      metal: Math.round(1_200 * scale),
      crystal: Math.round(900 * scale),
      deuterium: Math.round(600 * scale),
    };
  }

  private npcCanAfford(planet: PlanetState, cost: ResourceBundle, profile: NpcProfile): boolean {
    const reserve = this.npcReserve(profile);
    return (
      planet.resources.metal - reserve.metal >= cost.metal &&
      planet.resources.crystal - reserve.crystal >= cost.crystal &&
      planet.resources.deuterium - reserve.deuterium >= cost.deuterium
    );
  }

  private npcSpend(planet: PlanetState, cost: ResourceBundle): void {
    planet.resources.metal = Math.max(0, planet.resources.metal - cost.metal);
    planet.resources.crystal = Math.max(0, planet.resources.crystal - cost.crystal);
    planet.resources.deuterium = Math.max(0, planet.resources.deuterium - cost.deuterium);
  }

  private npcAwardPoints(
    npc: PlayerEmpireState,
    kind: "economy" | "research" | "military",
    cost: ResourceBundle,
  ): void {
    const gained = Math.max(
      1,
      Math.floor((cost.metal + cost.crystal + cost.deuterium) / 1000),
    );
    if (kind === "economy") npc.economyPoints = (npc.economyPoints ?? 0) + gained;
    if (kind === "research") npc.researchPoints = (npc.researchPoints ?? 0) + gained;
    if (kind === "military") npc.militaryPoints = (npc.militaryPoints ?? 0) + gained;
    npc.points = Math.max(
      1,
      (npc.economyPoints ?? 0) + (npc.researchPoints ?? 0) + (npc.militaryPoints ?? 0),
    );
  }

  private npcApplyBattleLosses(npc: PlayerEmpireState, losses: ResourceBundle): void {
    const lostValue = losses.metal + losses.crystal + losses.deuterium;
    if (lostValue <= 0) return;
    const lost = Math.max(1, Math.floor(lostValue / 1000));
    npc.militaryPoints = Math.max(0, (npc.militaryPoints ?? 0) - lost);
    npc.points = Math.max(
      1,
      (npc.economyPoints ?? 0) + (npc.researchPoints ?? 0) + (npc.militaryPoints ?? 0),
    );
  }

  private npcTryBuilding(
    npc: PlayerEmpireState,
    planet: PlanetState,
    profile: NpcProfile,
    rates: ReturnType<typeof computePlanetRates>,
    now: number,
  ): boolean {
    if (planet.buildingQueue) return false;
    if (planet.fieldsUsed >= planet.fieldsMax) return false;

    const candidates: Array<{ id: BuildingId; score: number }> = [];
    const focus = profile.focus;
    const add = (id: BuildingId, base: number) => {
      const def = BUILDING_DEFS[id];
      if (!def) return;
      const level = planet.buildings[id] ?? 0;
      if (level >= 40) return;
      const req = checkRequirements(def.requires, planet.buildings, npc.techs);
      if (!req.met) return;
      const repeatPenalty = 1 / (1 + level * 0.045);
      const jitter = npcUnit(npc.id, `build:${id}:${level}`) * 1.2;
      candidates.push({ id, score: base * repeatPenalty + jitter });
    };

    if (rates.energyFactor < 0.92) {
      add("solar_plant", 12 + focus.economy * 4);
      add("fusion_reactor", 7 + focus.economy * 3);
    } else {
      add("solar_plant", 2 + focus.economy * 2);
      add("fusion_reactor", 1 + focus.economy * 2);
    }

    add("metal_mine", 4 + focus.economy * 6 + (profile.likes.includes("metal") ? 1.5 : 0));
    add(
      "crystal_mine",
      4 + focus.economy * 6 + (profile.likes.includes("cristal") ? 1.5 : 0),
    );
    add(
      "deuterium_synthesizer",
      4 + focus.economy * 6 + (profile.likes.includes("deutério") ? 1.5 : 0),
    );

    if (planet.resources.metal >= rates.storageCap.metal * 0.88) {
      add("metal_storage", 9);
    }
    if (planet.resources.crystal >= rates.storageCap.crystal * 0.88) {
      add("crystal_storage", 9);
    }
    if (planet.resources.deuterium >= rates.storageCap.deuterium * 0.88) {
      add("deuterium_tank", 8);
    }

    add("robotics_factory", 3 + focus.economy * 2 + focus.military * 2);
    add(
      "shipyard",
      2 + focus.military * 6 + (profile.archetype === "raider" ? 2 : 0),
    );
    add("research_lab", 2 + focus.research * 7);
    add("nanite_factory", 1 + focus.economy * 2 + focus.military * 1.5);
    add("missile_silo", 1 + focus.defense * 5);

    candidates.sort((a, b) => b.score - a.score);
    for (const candidate of candidates) {
      const level = planet.buildings[candidate.id] ?? 0;
      const cost = getBuildingUpgradeCost(candidate.id, level);
      if (!this.npcCanAfford(planet, cost, profile)) continue;

      this.npcSpend(planet, cost);
      const dur = getBuildingBuildDurationMs(
        cost,
        planet.buildings.robotics_factory ?? 0,
        planet.buildings.nanite_factory ?? 0,
        this.state.universeSpeed,
      );
      planet.buildingQueue = {
        buildingId: candidate.id,
        targetLevel: level + 1,
        startedAt: now,
        finishesAt: now + dur,
      };
      this.npcAwardPoints(npc, "economy", cost);
      profile.memory.lastAction = `Construiu ${BUILDING_DEFS[candidate.id].shortName} Nv.${level + 1}`;
      profile.memory.lastActionAt = now;
      return true;
    }
    return false;
  }

  private npcTryResearch(
    npc: PlayerEmpireState,
    planet: PlanetState,
    profile: NpcProfile,
    now: number,
  ): boolean {
    if (npc.researchQueue) return false;

    const candidates: Array<{ id: TechId; score: number }> = [];
    const focus = profile.focus;
    const traits = profile.traits;
    const add = (id: TechId, base: number) => {
      const def = TECH_DEFS[id];
      if (!def) return;
      const level = npc.techs[id] ?? 0;
      if (level >= 30) return;
      const req = checkRequirements(def.requires, planet.buildings, npc.techs);
      if (!req.met) return;
      const repeatPenalty = 1 / (1 + level * 0.08);
      const jitter = npcUnit(npc.id, `tech:${id}:${level}`) * 1.2;
      candidates.push({ id, score: base * repeatPenalty + jitter });
    };

    add("energy_tech", 3 + focus.economy * 3 + focus.research * 2);
    add("laser_tech", 1 + focus.research * 2 + focus.defense * 2);
    add("ion_tech", 1 + focus.research * 3 + focus.military);
    add("hyperspace_tech", 1 + focus.research * 3 + focus.military);
    add("plasma_tech", 1 + focus.research * 4 + focus.economy * 2);
    add("combustion_drive", 2 + focus.military * 2 + (profile.archetype === "raider" ? 2 : 0));
    add("impulse_drive", 2 + focus.military * 2 + (profile.archetype === "raider" ? 1 : 0));
    add("hyperspace_drive", 1 + focus.military * 2 + focus.research);
    add("espionage_tech", 0.5 + traits.curiosity * 4 + (profile.archetype === "raider" ? 1.5 : 0));
    add("computer_tech", 2 + focus.military + focus.research * 2);
    add("astrophysics", 0.5 + focus.research * 2 + focus.economy);
    add("weapons_tech", 1 + focus.military * 5 + (profile.archetype === "warlord" ? 2 : 0));
    add("shielding_tech", 1 + focus.defense * 4 + focus.military * 2);
    add("armour_tech", 1 + focus.defense * 3 + focus.military * 2);

    candidates.sort((a, b) => b.score - a.score);
    for (const candidate of candidates) {
      const level = npc.techs[candidate.id] ?? 0;
      const cost = getTechUpgradeCost(candidate.id, level);
      if (!this.npcCanAfford(planet, cost, profile)) continue;

      this.npcSpend(planet, cost);
      const dur = getResearchDurationMs(
        cost,
        planet.buildings.research_lab ?? 0,
        this.state.universeSpeed,
      );
      npc.researchQueue = {
        techId: candidate.id,
        planetId: planet.id,
        targetLevel: level + 1,
        startedAt: now,
        finishesAt: now + dur,
      };
      this.npcAwardPoints(npc, "research", cost);
      profile.memory.lastAction = `Pesquisou ${TECH_DEFS[candidate.id].name} Nv.${level + 1}`;
      profile.memory.lastActionAt = now;
      return true;
    }
    return false;
  }

  private npcTryUnits(
    npc: PlayerEmpireState,
    planet: PlanetState,
    profile: NpcProfile,
    now: number,
  ): boolean {
    if (planet.shipyardQueue.length > 0) return false;
    if ((planet.buildings.shipyard ?? 0) <= 0) return false;

    const candidates: Array<{
      kind: "ship" | "defense";
      unitId: ShipId | DefenseId;
      score: number;
    }> = [];
    const focus = profile.focus;
    const hasGrudge = Boolean(
      profile.memory.grudgePlayerId &&
        (profile.memory.grudgeUntil ?? 0) > now,
    );
    const urgency = Math.max(
      0,
      Math.min(
        1,
        focus.defense * 1.2 +
          profile.memory.defensesLost * 0.08 +
          (hasGrudge ? 0.15 : 0) +
          (profile.archetype === "turtle" ? 0.25 : 0) -
          profile.memory.defensesWon * 0.02,
      ),
    );

    const addDefense = (id: DefenseId, base: number) => {
      const def = DEFENSE_DEFS[id];
      if (!def) return;
      const req = checkRequirements(def.requires, planet.buildings, npc.techs);
      if (!req.met) return;
      const remaining = def.maxCount
        ? def.maxCount - (planet.defenses[id] ?? 0)
        : Infinity;
      if (remaining <= 0) return;
      candidates.push({
        kind: "defense",
        unitId: id,
        score:
          base *
          (0.5 + focus.defense * 2.5) *
          (0.5 + urgency) +
          npcUnit(npc.id, `def:${id}:${now}`),
      });
    };

    const addShip = (id: ShipId, base: number) => {
      const def = SHIP_DEFS[id];
      if (!def) return;
      const req = checkRequirements(def.requires, planet.buildings, npc.techs);
      if (!req.met) return;
      candidates.push({
        kind: "ship",
        unitId: id,
        score:
          base *
          (0.4 + focus.military * 2.5) +
          (id === "small_cargo" ? profile.traits.greed * 1.5 : 0) +
          npcUnit(npc.id, `ship:${id}:${now}`),
      });
    };

    addDefense("rocket_launcher", 1.4);
    addDefense("light_laser", 1.5);
    addDefense("heavy_laser", 1.6);
    addDefense("gauss_cannon", 1.4);
    addDefense("ion_cannon", 1.3);
    addDefense("plasma_turret", 1.5);
    addDefense("small_shield_dome", 0.7);
    addDefense("large_shield_dome", 0.58);

    addShip("light_fighter", 1.3);
    addShip("heavy_fighter", 1.25);
    addShip("cruiser", 1.2);
    addShip("battleship", 1.0);
    addShip("battlecruiser", 0.8);
    addShip("bomber", 0.65);
    addShip("destroyer", 0.6);
    addShip("deathstar", 0.2);
    addShip("small_cargo", 0.8);
    addShip("espionage_probe", 0.18);

    if (profile.archetype === "raider") {
      for (const c of candidates) {
        if (c.unitId === "light_fighter" || c.unitId === "cruiser") c.score *= 1.3;
      }
    }
    if (profile.archetype === "turtle") {
      for (const c of candidates) {
        if (c.kind === "defense") c.score *= 1.35;
      }
    }
    if (profile.archetype === "scientist") {
      for (const c of candidates) {
        if (c.unitId === "espionage_probe") c.score *= 2.5;
      }
    }

    candidates.sort((a, b) => b.score - a.score);
    for (const candidate of candidates) {
      const def =
        candidate.kind === "ship"
          ? SHIP_DEFS[candidate.unitId as ShipId]
          : DEFENSE_DEFS[candidate.unitId as DefenseId];
      if (!def) continue;

      const reserve = this.npcReserve(profile);
      const ratio = 0.28 + profile.traits.greed * 0.22;
      const budgetM = Math.max(0, (planet.resources.metal - reserve.metal) * ratio);
      const budgetC = Math.max(0, (planet.resources.crystal - reserve.crystal) * ratio);
      const budgetD = Math.max(0, (planet.resources.deuterium - reserve.deuterium) * ratio);
      const maxByResource = Math.min(
        def.cost.metal > 0 ? budgetM / def.cost.metal : Infinity,
        def.cost.crystal > 0 ? budgetC / def.cost.crystal : Infinity,
        def.cost.deuterium > 0 ? budgetD / def.cost.deuterium : Infinity,
      );
      let qty = Math.max(0, Math.min(100, Math.floor(maxByResource)));
      if (candidate.kind === "defense") {
        const dDef = DEFENSE_DEFS[candidate.unitId as DefenseId];
        if (dDef.maxCount) {
          const queued = planet.shipyardQueue
            .filter((q) => q.kind === "defense" && q.unitId === candidate.unitId)
            .reduce((a, q) => a + q.quantity, 0);
          qty = Math.min(
            qty,
            Math.max(0, dDef.maxCount - (planet.defenses[candidate.unitId as DefenseId] ?? 0) - queued),
          );
        }
      }
      if (qty <= 0) continue;

      const cost: ResourceBundle = {
        metal: def.cost.metal * qty,
        crystal: def.cost.crystal * qty,
        deuterium: def.cost.deuterium * qty,
      };
      if (!this.npcCanAfford(planet, cost, profile)) continue;

      this.npcSpend(planet, cost);
      const unitDurationMs = getUnitBuildDurationMs(
        def.cost,
        planet.buildings.shipyard ?? 0,
        planet.buildings.nanite_factory ?? 0,
        this.state.universeSpeed,
      );
      const prev = planet.shipyardQueue[planet.shipyardQueue.length - 1];
      const prevLastUnitAt = prev
        ? prev.nextUnitAt + Math.max(0, prev.quantity - 1) * prev.unitDurationMs
        : now;
      planet.shipyardQueue.push({
        kind: candidate.kind,
        unitId: candidate.unitId,
        quantity: qty,
        unitDurationMs,
        nextUnitAt: Math.max(now, prevLastUnitAt) + unitDurationMs,
      });
      this.npcAwardPoints(npc, "military", cost);
      profile.memory.lastAction = `Produziu ${qty}x ${def.name}`;
      profile.memory.lastActionAt = now;
      return true;
    }
    return false;
  }

  private findPlanetAtCoords(coords: Coordinates): PlanetState | null {
    for (const p of Object.values(this.state.planets)) {
      if (
        p.coords.galaxy === coords.galaxy &&
        p.coords.system === coords.system &&
        p.coords.position === coords.position
      ) {
        return p;
      }
    }
    return null;
  }

  private makeReturnFleet(fleet: FleetMission, now: number): FleetMission | null {
    const totalShips = Object.values(fleet.ships).reduce((a, b) => a + (b || 0), 0);
    if (totalShips <= 0) return null;
    const travelMs = Math.max(3000, fleet.arrivalAt - fleet.departedAt);
    return {
      ...fleet,
      phase: "returning",
      returnAt: now + travelMs,
    };
  }

  private resolveFleetReturn(fleet: FleetMission, affected: Set<string>): void {
    const home = this.state.planets[fleet.originPlanetId];
    const owner = this.state.players[fleet.ownerId];
    if (home) {
      for (const [sId, count] of Object.entries(fleet.ships) as [ShipId, number][]) {
        if (count > 0) home.ships[sId] = (home.ships[sId] ?? 0) + count;
      }
      home.resources.metal += fleet.cargo.metal;
      home.resources.crystal += fleet.cargo.crystal;
      home.resources.deuterium += fleet.cargo.deuterium;
    }
    if (owner && owner.fleetRoster) {
      for (const inst of owner.fleetRoster) {
        if (inst.inFlightFleetId === fleet.id) {
          inst.inFlightFleetId = null;
          if (home) inst.planetId = home.id;
        }
      }
    }
    if (owner) {
      this.recalculatePlayerPoints(owner);
      affected.add(owner.id);
    }
  }

  private resolveFleetArrival(
    fleet: FleetMission,
    now: number,
    affected: Set<string>,
  ): FleetMission | null {
    const attacker = this.state.players[fleet.ownerId];
    if (!attacker) return null;
    affected.add(attacker.id);

    const target = this.findPlanetAtCoords(fleet.targetCoords);

    if (fleet.mission === "transport") {
      if (target) {
        this.accruePlanetResources(target, now);
        target.resources.metal += fleet.cargo.metal;
        target.resources.crystal += fleet.cargo.crystal;
        target.resources.deuterium += fleet.cargo.deuterium;
        const targetOwner = this.state.players[target.ownerId];
        if (targetOwner) affected.add(targetOwner.id);
        this.pushReport(attacker, {
          id: `rep_${nodeCrypto.randomBytes(4).toString("hex")}`,
          kind: "transport",
          title: `Transporte entregue em ${target.name}`,
          createdAt: now,
          read: false,
          coords: fleet.targetCoords,
          summary: `Entregue: ${Math.floor(fleet.cargo.metal)} Metal, ${Math.floor(fleet.cargo.crystal)} Cristal, ${Math.floor(fleet.cargo.deuterium)} Deutério.`,
        });
      }
      fleet.cargo = { metal: 0, crystal: 0, deuterium: 0 };
      return this.makeReturnFleet(fleet, now);
    }

    if (fleet.mission === "deploy") {
      if (target && target.ownerId === attacker.id) {
        this.accruePlanetResources(target, now);
        for (const [sId, count] of Object.entries(fleet.ships) as [ShipId, number][]) {
          if (count > 0) target.ships[sId] = (target.ships[sId] ?? 0) + count;
        }
        if (attacker.fleetRoster) {
          for (const inst of attacker.fleetRoster) {
            if (inst.inFlightFleetId === fleet.id) {
              inst.planetId = target.id;
              inst.inFlightFleetId = null;
            }
          }
        }
        target.resources.metal += fleet.cargo.metal;
        target.resources.crystal += fleet.cargo.crystal;
        target.resources.deuterium += fleet.cargo.deuterium;
        this.pushReport(attacker, {
          id: `rep_${nodeCrypto.randomBytes(4).toString("hex")}`,
          kind: "transport",
          title: `Frota transferida para ${target.name}`,
          createdAt: now,
          read: false,
          coords: fleet.targetCoords,
          summary: `Frota estacionada com sucesso em ${formatCoords(fleet.targetCoords)}.`,
        });
        return null;
      }
      return this.makeReturnFleet(fleet, now);
    }

    if (fleet.mission === "colonize") {
      const maxColonies = 1 + Math.floor(((attacker.techs.astrophysics ?? 0) + 1) / 2);
      const colonyCount = fleet.ships.colony_ship ?? 0;
      if (!target && colonyCount >= 1 && attacker.planetIds.length < maxColonies) {
        const geo = biomeForPosition(fleet.targetCoords.position, attacker.planetIds.length + 3);
        const newId = `p_${nodeCrypto.randomBytes(5).toString("hex")}`;
        const newPlanet: PlanetState = {
          id: newId,
          ownerId: attacker.id,
          ownerName: attacker.commanderName,
          isNpc: false,
          name: `Colônia ${formatCoords(fleet.targetCoords)}`,
          coords: fleet.targetCoords,
          biome: geo.biome,
          temperatureMax: geo.tempMax,
          diameterKm: geo.diameter,
          fieldsUsed: 0,
          fieldsMax: geo.fields,
          hasMoon: false,
          resources: {
            metal: 500 + fleet.cargo.metal,
            crystal: 500 + fleet.cargo.crystal,
            deuterium: fleet.cargo.deuterium,
          },
          lastResourceUpdateAt: now,
          buildings: emptyBuildings(),
          ships: emptyShips(),
          defenses: emptyDefenses(),
          buildingQueue: null,
          shipyardQueue: [],
        };
        fleet.ships.colony_ship = colonyCount - 1;
        for (const [sId, count] of Object.entries(fleet.ships) as [ShipId, number][]) {
          if (count > 0) newPlanet.ships[sId] = (newPlanet.ships[sId] ?? 0) + count;
        }
        if (attacker.fleetRoster) {
          for (const inst of attacker.fleetRoster) {
            if (inst.inFlightFleetId === fleet.id) {
              inst.planetId = newId;
              inst.inFlightFleetId = null;
            }
          }
        }
        this.state.planets[newId] = newPlanet;
        attacker.planetIds.push(newId);
        this.recalculatePlayerPoints(attacker);
        this.pushReport(attacker, {
          id: `rep_${nodeCrypto.randomBytes(4).toString("hex")}`,
          kind: "colonize",
          title: `Nova Colônia fundada em ${formatCoords(fleet.targetCoords)}`,
          createdAt: now,
          read: false,
          coords: fleet.targetCoords,
          summary: `Planeta ${newPlanet.name} (${geo.fields} campos, ${geo.tempMax}°C) agora faz parte do seu império!`,
        });
        return null;
      }
      this.pushReport(attacker, {
        id: `rep_${nodeCrypto.randomBytes(4).toString("hex")}`,
        kind: "colonize",
        title: `Colonização falhou em ${formatCoords(fleet.targetCoords)}`,
        createdAt: now,
        read: false,
        coords: fleet.targetCoords,
        summary: target
          ? "A posição já estava ocupada por outro planeta."
          : `Limite de colônias atingido (${maxColonies}). Pesquise Astrofísica para expandir.`,
      });
      return this.makeReturnFleet(fleet, now);
    }

    if (fleet.mission === "recycle") {
      const dk = coordKey(fleet.targetCoords);
      const deb = this.state.debris[dk];
      const recCount = fleet.ships.recycler ?? 0;
      const cap = recCount * SHIP_DEFS.recycler.cargo;
      if (deb && cap > 0 && (deb.metal > 0 || deb.crystal > 0)) {
        const takeMetal = Math.min(deb.metal, Math.floor(cap * 0.6));
        const remCap = cap - takeMetal;
        const takeCrystal = Math.min(deb.crystal, remCap);
        const extraMetal = Math.min(deb.metal - takeMetal, cap - takeMetal - takeCrystal);
        const gotM = takeMetal + extraMetal;
        const gotC = takeCrystal;
        deb.metal -= gotM;
        deb.crystal -= gotC;
        if (deb.metal <= 0 && deb.crystal <= 0) delete this.state.debris[dk];
        fleet.cargo.metal += gotM;
        fleet.cargo.crystal += gotC;

        const lootedEquipment: string[] = [];
        if (!attacker.isNpc && gotM + gotC > 0) {
          this.ensureHumanFleetState(attacker, this.state.planets, now);
          const salvageChance = gotM + gotC >= 1500 ? 1 : Math.min(0.9, 0.55 + recCount * 0.08);
          if (Math.random() < salvageChance) {
            const drop = rollRandomEquipmentDrop({
              bonusRareWeight: Math.min(10, Math.floor((gotM + gotC) / 1000)),
            });
            attacker.equipmentInventory!.push(createEquipmentItem(drop.id, "recycle", now));
            lootedEquipment.push(`${drop.shortName} (${getEquipmentRarityLabel(drop.rarity)})`);
          }
        }

        const gearTxt =
          lootedEquipment.length > 0 ? ` · Peça resgatada: ${lootedEquipment.join(", ")}.` : "";
        this.pushReport(attacker, {
          id: `rep_${nodeCrypto.randomBytes(4).toString("hex")}`,
          kind: "recycle",
          title: `Coleta de Destroços em ${formatCoords(fleet.targetCoords)}`,
          createdAt: now,
          read: false,
          coords: fleet.targetCoords,
          summary: `Recicladores coletaram ${gotM} Metal e ${gotC} Cristal do campo orbital.${gearTxt}`,
          ...(lootedEquipment.length > 0 ? { lootedEquipment } : {}),
        });
      } else {
        this.pushReport(attacker, {
          id: `rep_${nodeCrypto.randomBytes(4).toString("hex")}`,
          kind: "recycle",
          title: `Nenhum destroço em ${formatCoords(fleet.targetCoords)}`,
          createdAt: now,
          read: false,
          coords: fleet.targetCoords,
          summary: "Não havia destroços recicláveis na órbita selecionada.",
        });
      }
      return this.makeReturnFleet(fleet, now);
    }

    if (fleet.mission === "espionage") {
      if (!target) {
        this.pushReport(attacker, {
          id: `rep_${nodeCrypto.randomBytes(4).toString("hex")}`,
          kind: "espionage",
          title: `Sonda retornou de ${formatCoords(fleet.targetCoords)}`,
          createdAt: now,
          read: false,
          coords: fleet.targetCoords,
          summary: "Espaço vazio — nenhum planeta detectado nesta coordenada.",
        });
        return this.makeReturnFleet(fleet, now);
      }
      this.accruePlanetResources(target, now);
      const defender = this.state.players[target.ownerId];
      const probes = fleet.ships.espionage_probe ?? 0;
      const diff = (attacker.techs.espionage_tech ?? 0) - (defender?.techs.espionage_tech ?? 0);
      const intelScore = diff + Math.floor(Math.sqrt(probes));

      const espData: UniverseReport["espionageData"] = {
        targetName: target.name,
        ownerName: target.ownerName,
        resources: {
          metal: Math.floor(target.resources.metal),
          crystal: Math.floor(target.resources.crystal),
          deuterium: Math.floor(target.resources.deuterium),
        },
        ...(intelScore >= 0 ? { ships: { ...target.ships } } : {}),
        ...(intelScore >= 1 ? { defenses: { ...target.defenses } } : {}),
        ...(intelScore >= 2 ? { buildings: { ...target.buildings } } : {}),
      };

      this.pushReport(attacker, {
        id: `rep_${nodeCrypto.randomBytes(4).toString("hex")}`,
        kind: "espionage",
        title: `Espionagem: ${target.name} ${formatCoords(fleet.targetCoords)}`,
        createdAt: now,
        read: false,
        coords: fleet.targetCoords,
        summary: `Recursos detectados: ${espData.resources.metal} Metal, ${espData.resources.crystal} Cristal, ${espData.resources.deuterium} Deutério.`,
        espionageData: espData,
      });
      return this.makeReturnFleet(fleet, now);
    }

    if (fleet.mission === "expedition") {
      if (!attacker.isNpc) {
        this.ensureHumanFleetState(attacker, this.state.planets, now);
      }
      const astro = attacker.techs.astrophysics ?? 0;
      const lootedEquipment: string[] = [];
      const grantDrop = (minRarity: "common" | "uncommon" | "rare" = "common") => {
        if (attacker.isNpc) return;
        const drop = rollRandomEquipmentDrop({
          minRarity,
          bonusRareWeight: astro * 2,
        });
        attacker.equipmentInventory!.push(createEquipmentItem(drop.id, "expedition", now));
        lootedEquipment.push(`${drop.shortName} (${getEquipmentRarityLabel(drop.rarity)})`);
      };

      const roll = Math.random();
      if (roll < 0.34) {
        const m = Math.round(700 + Math.random() * 2800);
        const c = Math.round(450 + Math.random() * 1700);
        fleet.cargo.metal += m;
        fleet.cargo.crystal += c;
        if (Math.random() < 0.65) grantDrop("common");
        const gearTxt =
          lootedEquipment.length > 0 ? ` · Equipamento: ${lootedEquipment.join(", ")}.` : "";
        this.pushReport(attacker, {
          id: `rep_${nodeCrypto.randomBytes(4).toString("hex")}`,
          kind: "expedition",
          title: `Expedição bem-sucedida em ${formatCoords(fleet.targetCoords)}`,
          createdAt: now,
          read: false,
          coords: fleet.targetCoords,
          summary: `Sua frota encontrou um cargueiro abandonado com ${m} Metal e ${c} Cristal.${gearTxt}`,
          ...(lootedEquipment.length > 0 ? { lootedEquipment } : {}),
        });
      } else if (roll < 0.68) {
        grantDrop(Math.random() < 0.35 ? "uncommon" : "common");
        if (Math.random() < 0.35 + astro * 0.04) {
          grantDrop("uncommon");
        }
        this.pushReport(attacker, {
          id: `rep_${nodeCrypto.randomBytes(4).toString("hex")}`,
          kind: "expedition",
          title: `Arsenal Perdido em ${formatCoords(fleet.targetCoords)}`,
          createdAt: now,
          read: false,
          coords: fleet.targetCoords,
          summary: `Sensores descobriram cápsulas bélicas intactas! Obtido: ${lootedEquipment.join(", ")}.`,
          lootedEquipment,
        });
      } else if (roll < 0.87) {
        const dm = Math.round(45 + Math.random() * 95);
        attacker.darkMatter += dm;
        if (Math.random() < 0.4) grantDrop("common");
        const gearTxt =
          lootedEquipment.length > 0 ? ` · Bônus: ${lootedEquipment.join(", ")}.` : "";
        this.pushReport(attacker, {
          id: `rep_${nodeCrypto.randomBytes(4).toString("hex")}`,
          kind: "expedition",
          title: `Anomalia de Matéria Negra em ${formatCoords(fleet.targetCoords)}`,
          createdAt: now,
          read: false,
          coords: fleet.targetCoords,
          summary: `Sensores coletaram +${dm} Matéria Negra de uma nebulosa instável.${gearTxt}`,
          ...(lootedEquipment.length > 0 ? { lootedEquipment } : {}),
        });
      } else {
        const usedRoster =
          (attacker.fleetRoster?.length ?? 0) + this.getQueuedCombatShipsCount(attacker);
        if (!attacker.isNpc && usedRoster < MAX_FLEET_SHIPS) {
          fleet.ships.light_fighter = (fleet.ships.light_fighter ?? 0) + 1;
          const spawned = this.spawnCombatShipInstance(
            attacker,
            fleet.originPlanetId,
            "light_fighter",
            now,
          );
          if (spawned) {
            spawned.inFlightFleetId = fleet.id;
            fleet.shipInstanceIds = [...(fleet.shipInstanceIds ?? []), spawned.id];
          }
          this.pushReport(attacker, {
            id: `rep_${nodeCrypto.randomBytes(4).toString("hex")}`,
            kind: "expedition",
            title: `Nave à deriva recuperada em ${formatCoords(fleet.targetCoords)}`,
            createdAt: now,
            read: false,
            coords: fleet.targetCoords,
            summary: `Engenheiros reativaram 1 Caça Ligeiro intacto que agora integra sua frota.`,
          });
        } else {
          grantDrop("rare");
          this.pushReport(attacker, {
            id: `rep_${nodeCrypto.randomBytes(4).toString("hex")}`,
            kind: "expedition",
            title: `Relíquia Tática em ${formatCoords(fleet.targetCoords)}`,
            createdAt: now,
            read: false,
            coords: fleet.targetCoords,
            summary: `Frota no limite (${MAX_FLEET_SHIPS}/${MAX_FLEET_SHIPS}) desmontou um cruzador antigo e recuperou: ${lootedEquipment.join(", ")}.`,
            lootedEquipment,
          });
        }
      }
      return this.makeReturnFleet(fleet, now);
    }

    if (fleet.mission === "attack") {
      if (!target) {
        this.pushReport(attacker, {
          id: `rep_${nodeCrypto.randomBytes(4).toString("hex")}`,
          kind: "combat",
          title: `Ataque cancelado em ${formatCoords(fleet.targetCoords)}`,
          createdAt: now,
          read: false,
          coords: fleet.targetCoords,
          summary: "Nenhum planeta alvo encontrado nesta coordenada.",
        });
        return this.makeReturnFleet(fleet, now);
      }

      this.accruePlanetResources(target, now);
      const defender = this.state.players[target.ownerId];
      if (defender) affected.add(defender.id);

      const attInstances =
        fleet.shipInstanceIds && fleet.shipInstanceIds.length > 0 && attacker.fleetRoster
          ? attacker.fleetRoster.filter((inst) => fleet.shipInstanceIds!.includes(inst.id))
          : undefined;

      const combat = this.runOgameCombat(
        fleet.ships,
        attacker.techs,
        target,
        defender?.techs ?? emptyTechs(),
        {
          attackerInstances: attInstances,
          attackerInventory: attacker.equipmentInventory,
          tacticalMode: fleet.tacticalMode,
          priorityTarget: fleet.priorityTarget,
        },
      );

      fleet.ships = combat.survivingAttackerShips;
      target.ships = combat.survivingDefenderShips;
      target.defenses = combat.repairedDefenderDefenses;

      // Sync attacker fleetRoster with surviving ships
      let recoveredPodNotice = "";
      if (fleet.shipInstanceIds && fleet.shipInstanceIds.length > 0 && attacker.fleetRoster) {
        const survivingSet = new Set(combat.survivingAttackerInstanceIds);
        const dispatchedSet = new Set(fleet.shipInstanceIds);
        const beforeLen = attacker.fleetRoster.length;
        attacker.fleetRoster = attacker.fleetRoster.filter((inst) => {
          if (!dispatchedSet.has(inst.id)) return true;
          if (survivingSet.has(inst.id)) {
            inst.battles = (inst.battles ?? 0) + 1;
            inst.kills = (inst.kills ?? 0) + (combat.killsByInstanceId[inst.id] ?? 0);
            return true;
          }
          return false;
        });
        fleet.shipInstanceIds = fleet.shipInstanceIds.filter((id) => survivingSet.has(id));
        const lostInstances = beforeLen - attacker.fleetRoster.length;
        if (lostInstances > 0) {
          recoveredPodNotice = ` Cápsulas resgataram os módulos de ${lostInstances} nave(s) abatida(s).`;
        }
      }

      if (combat.debris.metal > 0 || combat.debris.crystal > 0) {
        const dk = coordKey(fleet.targetCoords);
        const curDeb = this.state.debris[dk] ?? { metal: 0, crystal: 0 };
        this.state.debris[dk] = {
          metal: curDeb.metal + combat.debris.metal,
          crystal: curDeb.crystal + combat.debris.crystal,
        };
      }

      const loot: ResourceBundle = { metal: 0, crystal: 0, deuterium: 0 };
      const lootedEquipment: string[] = [];
      if (combat.outcome === "attacker_win") {
        let cap = 0;
        const hyperBonus = 1 + 0.05 * (attacker.techs.hyperspace_tech ?? 0);
        const survivingRoster =
          fleet.shipInstanceIds && attacker.fleetRoster
            ? attacker.fleetRoster.filter((inst) => fleet.shipInstanceIds!.includes(inst.id))
            : [];
        const coveredCombatCounts: Partial<Record<ShipId, number>> = {};
        for (const inst of survivingRoster) {
          coveredCombatCounts[inst.shipId] = (coveredCombatCounts[inst.shipId] ?? 0) + 1;
          cap += computeShipInstanceStats(
            inst.shipId,
            inst.level,
            inst.equippedItemUids,
            attacker.equipmentInventory ?? [],
            attacker.techs,
          ).cargo;
        }
        for (const [sId, cnt] of Object.entries(fleet.ships) as [ShipId, number][]) {
          const uncovered = Math.max(0, cnt - (coveredCombatCounts[sId] ?? 0));
          if (uncovered > 0) cap += SHIP_DEFS[sId].cargo * uncovered * hyperBonus;
        }
        const usedCap = fleet.cargo.metal + fleet.cargo.crystal + fleet.cargo.deuterium;
        const freeCap = Math.max(0, Math.floor(cap - usedCap));

        const availM = Math.floor(target.resources.metal * 0.5);
        const availC = Math.floor(target.resources.crystal * 0.5);
        const availD = Math.floor(target.resources.deuterium * 0.5);
        const totalAvail = availM + availC + availD;

        if (totalAvail > 0 && freeCap > 0) {
          const ratio = Math.min(1, freeCap / totalAvail);
          loot.metal = Math.floor(availM * ratio);
          loot.crystal = Math.floor(availC * ratio);
          loot.deuterium = Math.floor(availD * ratio);

          target.resources.metal = Math.max(0, target.resources.metal - loot.metal);
          target.resources.crystal = Math.max(0, target.resources.crystal - loot.crystal);
          target.resources.deuterium = Math.max(0, target.resources.deuterium - loot.deuterium);

          fleet.cargo.metal += loot.metal;
          fleet.cargo.crystal += loot.crystal;
          fleet.cargo.deuterium += loot.deuterium;
        }

        const destroyedDefenderPreVal =
          combat.defenderLosses.metal +
          combat.defenderLosses.crystal +
          combat.defenderLosses.deuterium;
        if (!attacker.isNpc && (destroyedDefenderPreVal >= 3000 || target.isNpc)) {
          this.ensureHumanFleetState(attacker, this.state.planets, now);
          if (Math.random() < (destroyedDefenderPreVal >= 12000 ? 0.75 : 0.45)) {
            const drop = rollRandomEquipmentDrop({
              minRarity: destroyedDefenderPreVal >= 30000 ? "uncommon" : "common",
              bonusRareWeight: Math.min(12, Math.floor(destroyedDefenderPreVal / 5000)),
            });
            attacker.equipmentInventory!.push(createEquipmentItem(drop.id, "combat", now));
            lootedEquipment.push(`${drop.shortName} (${getEquipmentRarityLabel(drop.rarity)})`);
          }
        }
      }

      if (defender) this.recalculatePlayerPoints(defender);
      this.recalculatePlayerPoints(attacker);

      const destroyedDefenderValue =
        combat.defenderLosses.metal +
        combat.defenderLosses.crystal +
        combat.defenderLosses.deuterium;
      const destroyedAttackerValue =
        combat.attackerLosses.metal +
        combat.attackerLosses.crystal +
        combat.attackerLosses.deuterium;

      if (!attacker.isNpc) {
        const delta = combatHonorDelta({
          role: "attacker",
          outcome: combat.outcome,
          attackerPoints: attacker.points,
          defenderPoints: defender?.points ?? target.resources.metal,
          destroyedValue: destroyedDefenderValue,
        });
        attacker.honor = (attacker.honor ?? 0) + delta;
      }
      if (defender && !defender.isNpc) {
        const delta = combatHonorDelta({
          role: "defender",
          outcome: combat.outcome,
          attackerPoints: attacker.points,
          defenderPoints: defender.points,
          destroyedValue: destroyedAttackerValue,
        });
        defender.honor = (defender.honor ?? 0) + delta;
      }

      const lootValue = loot.metal + loot.crystal + loot.deuterium;
      const attackerProfile = attacker.isNpc ? this.ensureNpcProfile(attacker) : null;
      if (attackerProfile) {
        const event: NpcBattleLearning = {
          role: "attacker",
          outcome: combat.outcome,
          lootValue,
          lostValue: destroyedAttackerValue,
          opponentId: defender?.id ?? null,
          now,
        };
        attacker.npcProfile = applyNpcLearning(attackerProfile, event);
        this.npcApplyBattleLosses(attacker, combat.attackerLosses);
      }
      if (defender?.isNpc) {
        const defenderProfile = this.ensureNpcProfile(defender);
        if (defenderProfile) {
          const event: NpcBattleLearning = {
            role: "defender",
            outcome: combat.outcome,
            lootValue,
            lostValue: destroyedDefenderValue,
            opponentId: attacker.id,
            now,
          };
          defender.npcProfile = applyNpcLearning(defenderProfile, event);
          this.npcApplyBattleLosses(defender, combat.defenderLosses);
        }
      }

      const outcomeText =
        combat.outcome === "attacker_win"
          ? "Vitória do Atacante!"
          : combat.outcome === "defender_win"
            ? "Vitória do Defensor!"
            : "Empate após 6 rodadas.";

      const reportBase = {
        createdAt: now,
        read: false,
        coords: fleet.targetCoords,
        outcome: combat.outcome,
        loot,
        debrisCreated: combat.debris,
        attackerLosses: combat.attackerLosses,
        defenderLosses: combat.defenderLosses,
        rounds: combat.rounds,
        tacticalMode: fleet.tacticalMode ?? "auto",
        tacticalHighlights: combat.tacticalHighlights,
      };

      const gearLootText =
        lootedEquipment.length > 0 ? ` · Espólio tático: ${lootedEquipment.join(", ")}.` : "";

      this.pushReport(attacker, {
        ...reportBase,
        id: `rep_${nodeCrypto.randomBytes(4).toString("hex")}`,
        kind: "combat",
        title: `Batalha em ${target.name} ${formatCoords(fleet.targetCoords)} — ${outcomeText}`,
        summary: `Saque: ${loot.metal} M, ${loot.crystal} C, ${loot.deuterium} D · Destroços: ${combat.debris.metal} M / ${combat.debris.crystal} C.${gearLootText}${recoveredPodNotice}`,
        ...(lootedEquipment.length > 0 ? { lootedEquipment } : {}),
      });

      if (defender && !target.isNpc) {
        this.pushReport(defender, {
          ...reportBase,
          id: `rep_${nodeCrypto.randomBytes(4).toString("hex")}`,
          kind: "combat",
          title: `Ataque sofrido em ${target.name} ${formatCoords(fleet.targetCoords)} — ${outcomeText}`,
          summary: `${attacker.commanderName} atacou ${target.name}. Perdas saqueadas: ${loot.metal} M, ${loot.crystal} C, ${loot.deuterium} D.`,
        });
      }

      return this.makeReturnFleet(fleet, now);
    }

    return this.makeReturnFleet(fleet, now);
  }

  private runOgameCombat(
    attackerShips: Partial<Record<ShipId, number>>,
    attackerTechs: Record<TechId, number>,
    targetPlanet: PlanetState,
    defenderTechs: Record<TechId, number>,
    tacticalOpts?: {
      attackerInstances?: OwnedShipInstance[];
      attackerInventory?: OwnedEquipmentItem[];
      tacticalMode?: "auto" | "semi_auto";
      priorityTarget?: ShipClass | "weakest" | "strongest" | "balanced";
    },
  ) {
    return runTacticalAutoBattle(
      {
        instances: tacticalOpts?.attackerInstances,
        inventory: tacticalOpts?.attackerInventory,
        ships: attackerShips,
        techs: attackerTechs,
        tacticalMode: tacticalOpts?.tacticalMode ?? "auto",
        priorityTarget: tacticalOpts?.priorityTarget ?? "balanced",
      },
      {
        ships: targetPlanet.ships,
        defenses: targetPlanet.defenses,
        techs: defenderTechs,
        tacticalMode: "auto",
        priorityTarget: "balanced",
      },
    );
  }

  getGalaxySystemView(playerId: string, galaxy: number, system: number): { galaxy: number; system: number; slots: GalaxySlotView[] } {
    const g = Math.max(1, Math.min(MAX_GALAXIES, Math.trunc(galaxy)));
    const s = Math.max(1, Math.min(MAX_SYSTEMS, Math.trunc(system)));
    const slots: GalaxySlotView[] = [];
    for (let pos = 1; pos <= SLOTS_PER_SYSTEM; pos++) {
      const c = { galaxy: g, system: s, position: pos };
      const planet = this.findPlanetAtCoords(c);
      const deb = this.state.debris[coordKey(c)] ?? null;
      const owner = planet ? this.state.players[planet.ownerId] : null;
      slots.push({
        position: pos,
        planetId: planet?.id ?? null,
        name: planet?.name ?? null,
        ownerId: planet?.ownerId ?? null,
        ownerName: planet?.ownerName ?? null,
        isNpc: planet?.isNpc ?? false,
        isOwn: planet?.ownerId === playerId,
        npcArchetypeLabel: owner?.npcProfile
          ? npcArchetypeLabel(owner.npcProfile.archetype)
          : undefined,
        biome: planet?.biome ?? null,
        hasMoon: planet?.hasMoon ?? false,
        diameterKm: planet?.diameterKm ?? null,
        temperatureMax: planet?.temperatureMax ?? null,
        debris: deb && (deb.metal > 0 || deb.crystal > 0) ? deb : null,
        points: owner?.points ?? 0,
      });
    }
    return { galaxy: g, system: s, slots };
  }

  /**
   * Galaxy view exposes fleet movement so other players can see traffic, but it
   * must not leak cargo or full ship composition of someone else's fleet.
   */
  private toGalaxyFleetView(fleet: FleetMission, viewerId: string): FleetMission {
    if (fleet.ownerId === viewerId) return fleet;
    const leadShip = SHIP_ORDER.find((sId) => (fleet.ships[sId] ?? 0) > 0);
    const ships: Partial<Record<ShipId, number>> = {};
    if (leadShip) ships[leadShip] = 1;
    return {
      ...fleet,
      ships,
      cargo: { metal: 0, crystal: 0, deuterium: 0 },
      fuelUsed: 0,
    };
  }

  private buildNpcDossiers(): NpcDossierView[] {
    const tierOrder: Record<NpcTier, number> = {
      abandoned: 0,
      pirate: 1,
      imperial: 2,
    };
    return Object.values(this.state.players)
      .filter((p) => p.isNpc)
      .map((npc): NpcDossierView | null => {
        const tier = this.npcTierOf(npc) ?? "pirate";
        const profile = this.ensureNpcProfile(npc) ?? createNpcProfile(npc.id, tier);
        const planet = npc.planetIds
          .map((pid) => this.state.planets[pid])
          .find((p): p is PlanetState => Boolean(p));
        if (!planet) return null;
        const grudge = profile.memory.grudgePlayerId
          ? this.state.players[profile.memory.grudgePlayerId]
          : null;
        return {
          id: npc.id,
          name: npc.commanderName,
          planetName: planet.name,
          coords: { ...planet.coords },
          tier,
          tierLabel: npcTierLabel(tier),
          archetype: profile.archetype,
          archetypeLabel: npcArchetypeLabel(profile.archetype),
          title: npcArchetypeTitle(profile.archetype),
          quote: profile.quote,
          likes: [...profile.likes],
          dislikes: [...profile.dislikes],
          mood: profile.memory.mood,
          moodLabel: npcMoodLabel(profile.memory.mood),
          traits: { ...profile.traits },
          focus: { ...profile.focus },
          xp: profile.memory.xp,
          learningStage: npcLearningStage(profile.memory),
          raidsWon: profile.memory.raidsWon,
          raidsLost: profile.memory.raidsLost,
          defensesWon: profile.memory.defensesWon,
          defensesLost: profile.memory.defensesLost,
          looted: profile.memory.looted,
          lostValue: profile.memory.lostValue,
          grudgeName: grudge?.commanderName ?? null,
          lastAction:
            tier === "abandoned"
              ? "Sinais inativos — ruínas à deriva"
              : profile.memory.lastAction,
          points: npc.points,
          honor: npc.honor ?? 0,
          active: tier !== "abandoned",
        };
      })
      .filter((d): d is NpcDossierView => Boolean(d))
      .sort((a, b) => {
        const byTier = tierOrder[a.tier] - tierOrder[b.tier];
        if (byTier !== 0) return byTier;
        return b.points - a.points;
      });
  }

  getSnapshot(
    playerId: string,
    requestedSystem?: number,
    requestedGalaxy?: number,
  ): OgameClientSnapshot {
    const now = Date.now();
    const player = this.ensurePlayer(playerId);
    this.ensureHumanFleetState(player, this.state.planets, now);
    this.advanceUniverse(now);

    const planets = player.planetIds
      .map((pid) => this.state.planets[pid])
      .filter((p): p is PlanetState => Boolean(p))
      .map((p) => ({
        ...p,
        resources: {
          metal: Math.floor(p.resources.metal),
          crystal: Math.floor(p.resources.crystal),
          deuterium: Math.floor(p.resources.deuterium),
        },
        rates: computePlanetRates(p, player.techs, this.state.universeSpeed),
      }));

    const sys = requestedSystem ?? planets[0]?.coords.system ?? 1;
    const gal = requestedGalaxy ?? planets[0]?.coords.galaxy ?? 1;
    const activeSystem = this.getGalaxySystemView(playerId, gal, sys);

    const playerPlanetIds = new Set(player.planetIds);
    const incomingFleets: IncomingFleetView[] = this.state.fleets
      .filter(
        (f) =>
          f.phase === "outbound" &&
          f.mission === "attack" &&
          f.ownerId !== playerId &&
          Boolean(f.targetPlanetId && playerPlanetIds.has(f.targetPlanetId)),
      )
      .map((f) => ({
        id: f.id,
        ownerId: f.ownerId,
        ownerName: f.ownerName,
        originCoords: { ...f.originCoords },
        targetCoords: { ...f.targetCoords },
        targetPlanetId: f.targetPlanetId,
        targetName: f.targetName,
        arrivalAt: f.arrivalAt,
        mission: f.mission,
        totalShips: Object.values(f.ships).reduce((a, b) => a + (b ?? 0), 0),
        isNpc: Boolean(this.state.players[f.ownerId]?.isNpc),
      }))
      .sort((a, b) => a.arrivalAt - b.arrivalAt);

    const rankings: RankingEntry[] = Object.values(this.state.players).map((p) => ({
      id: p.id,
      commanderName: p.commanderName,
      isNpc: Boolean(p.isNpc),
      points: p.points,
      economyPoints: p.economyPoints ?? 0,
      researchPoints: p.researchPoints ?? 0,
      militaryPoints: p.militaryPoints ?? 0,
      honor: p.honor ?? 0,
      honorTitle: honorTitle(p.honor ?? 0),
    }));

    return {
      serverTime: now,
      universeSpeed: this.state.universeSpeed,
      player: {
        ...player,
        darkMatter: Math.floor(player.darkMatter ?? 0),
      },
      planets,
      activeSystem,
      fleets: this.state.fleets.filter((f) => f.ownerId === playerId),
      galaxyFleets: this.state.fleets
        .filter(
          (f) =>
            (f.originCoords.galaxy === activeSystem.galaxy &&
              f.originCoords.system === activeSystem.system) ||
            (f.targetCoords.galaxy === activeSystem.galaxy &&
              f.targetCoords.system === activeSystem.system),
        )
        .map((f) => this.toGalaxyFleetView(f, playerId)),
      incomingFleets,
      rankings,
      npcDossiers: this.buildNpcDossiers(),
      protection: noobProtectionStatus(player.points),
    };
  }

  updateProfile(playerId: string, planetId: string, commanderName?: string, planetName?: string): { ok: true } | { ok: false; error: string } {
    const player = this.ensurePlayer(playerId);
    if (commanderName && commanderName.trim()) {
      const clean = commanderName.trim().slice(0, 24);
      player.commanderName = clean;
      for (const pid of player.planetIds) {
        const p = this.state.planets[pid];
        if (p) p.ownerName = clean;
      }
    }
    if (planetName && planetName.trim()) {
      const p = this.state.planets[planetId];
      if (!p || p.ownerId !== playerId) return { ok: false, error: "Planeta inválido." };
      p.name = planetName.trim().slice(0, 24);
    }
    this.schedulePersist();
    return { ok: true };
  }

  /**
   * Define a Velocidade do Universo. Valores fora da lista suportada caem para
   * o padrão (60x). A mudança é persistida junto com o restante do estado.
   */
  setUniverseSpeed(speed: number): { ok: true; speed: number } {
    const clean = normalizeUniverseSpeed(speed);
    this.advanceUniverse(Date.now());
    this.state.universeSpeed = clean;
    this.schedulePersist();
    return { ok: true, speed: clean };
  }

  startBuildingUpgrade(playerId: string, planetId: string, buildingId: BuildingId): { ok: true } | { ok: false; error: string } {
    const now = Date.now();
    this.advanceUniverse(now);
    const player = this.ensurePlayer(playerId);
    const planet = this.state.planets[planetId];
    if (!planet || planet.ownerId !== playerId) return { ok: false, error: "Planeta não encontrado." };
    if (!BUILDING_DEFS[buildingId]) return { ok: false, error: "Edifício inválido." };
    if (planet.buildingQueue) return { ok: false, error: "Já existe uma construção em andamento neste planeta." };
    if (planet.fieldsUsed >= planet.fieldsMax) return { ok: false, error: "Sem campos disponíveis no planeta." };

    const req = checkRequirements(BUILDING_DEFS[buildingId].requires, planet.buildings, player.techs);
    if (!req.met) return { ok: false, error: `Requer: ${req.missing.join(", ")}` };

    const curLvl = planet.buildings[buildingId] ?? 0;
    const cost = getBuildingUpgradeCost(buildingId, curLvl);
    if (
      planet.resources.metal < cost.metal ||
      planet.resources.crystal < cost.crystal ||
      planet.resources.deuterium < cost.deuterium
    ) {
      return { ok: false, error: "Recursos insuficientes." };
    }

    planet.resources.metal -= cost.metal;
    planet.resources.crystal -= cost.crystal;
    planet.resources.deuterium -= cost.deuterium;

    const dur = getBuildingBuildDurationMs(
      cost,
      planet.buildings.robotics_factory ?? 0,
      planet.buildings.nanite_factory ?? 0,
      this.state.universeSpeed,
    );

    planet.buildingQueue = {
      buildingId,
      targetLevel: curLvl + 1,
      startedAt: now,
      finishesAt: now + dur,
    };
    this.schedulePersist();
    return { ok: true };
  }

  startResearch(playerId: string, planetId: string, techId: TechId): { ok: true } | { ok: false; error: string } {
    const now = Date.now();
    this.advanceUniverse(now);
    const player = this.ensurePlayer(playerId);
    const planet = this.state.planets[planetId];
    if (!planet || planet.ownerId !== playerId) return { ok: false, error: "Planeta não encontrado." };
    if (!TECH_DEFS[techId]) return { ok: false, error: "Pesquisa inválida." };
    if (player.researchQueue) return { ok: false, error: "Já existe uma pesquisa em andamento." };

    const req = checkRequirements(TECH_DEFS[techId].requires, planet.buildings, player.techs);
    if (!req.met) return { ok: false, error: `Requer: ${req.missing.join(", ")}` };

    const curLvl = player.techs[techId] ?? 0;
    const cost = getTechUpgradeCost(techId, curLvl);
    if (
      planet.resources.metal < cost.metal ||
      planet.resources.crystal < cost.crystal ||
      planet.resources.deuterium < cost.deuterium
    ) {
      return { ok: false, error: "Recursos insuficientes neste planeta." };
    }

    planet.resources.metal -= cost.metal;
    planet.resources.crystal -= cost.crystal;
    planet.resources.deuterium -= cost.deuterium;

    const dur = getResearchDurationMs(
      cost,
      planet.buildings.research_lab ?? 0,
      this.state.universeSpeed,
    );

    player.researchQueue = {
      techId,
      planetId,
      targetLevel: curLvl + 1,
      startedAt: now,
      finishesAt: now + dur,
    };
    this.schedulePersist();
    return { ok: true };
  }

  buildShipyardUnit(
    playerId: string,
    planetId: string,
    kind: "ship" | "defense",
    unitId: ShipId | DefenseId,
    quantity: number,
  ): { ok: true } | { ok: false; error: string } {
    const now = Date.now();
    this.advanceUniverse(now);
    const player = this.ensurePlayer(playerId);
    this.ensureHumanFleetState(player, this.state.planets, now);
    const planet = this.state.planets[planetId];
    if (!planet || planet.ownerId !== playerId) return { ok: false, error: "Planeta não encontrado." };

    let qty = Math.max(1, Math.min(999, Math.trunc(quantity)));
    const def = kind === "ship" ? SHIP_DEFS[unitId as ShipId] : DEFENSE_DEFS[unitId as DefenseId];
    if (!def) return { ok: false, error: "Unidade inválida." };

    if (kind === "ship" && isCombatFleetShip(unitId as ShipId)) {
      if (qty > 1) {
        return {
          ok: false,
          error: "O hangar constrói apenas 1 nave de combate por ordem.",
        };
      }
      qty = 1;
      const ownedCount = player.fleetRoster?.length ?? 0;
      const queuedCount = this.getQueuedCombatShipsCount(player);
      if (ownedCount + queuedCount + 1 > MAX_FLEET_SHIPS) {
        return {
          ok: false,
          error: `Limite máximo de ${MAX_FLEET_SHIPS} naves de combate atingido (${ownedCount} na frota + ${queuedCount} em construção). Venda uma nave para liberar vaga.`,
        };
      }
    }

    if (kind === "defense") {
      const dDef = DEFENSE_DEFS[unitId as DefenseId];
      if (dDef.maxCount) {
        const queued = planet.shipyardQueue
          .filter((q) => q.kind === "defense" && q.unitId === unitId)
          .reduce((a, q) => a + q.quantity, 0);
        if ((planet.defenses[unitId as DefenseId] ?? 0) + queued + qty > dDef.maxCount) {
          return { ok: false, error: `Máximo de ${dDef.maxCount} unidade(s) permitido.` };
        }
      }
    }

    const req = checkRequirements(def.requires, planet.buildings, player.techs);
    if (!req.met) return { ok: false, error: `Requer: ${req.missing.join(", ")}` };

    const totalM = def.cost.metal * qty;
    const totalC = def.cost.crystal * qty;
    const totalD = def.cost.deuterium * qty;
    if (
      planet.resources.metal < totalM ||
      planet.resources.crystal < totalC ||
      planet.resources.deuterium < totalD
    ) {
      return { ok: false, error: "Recursos insuficientes." };
    }

    planet.resources.metal -= totalM;
    planet.resources.crystal -= totalC;
    planet.resources.deuterium -= totalD;

    const unitDurationMs = getUnitBuildDurationMs(
      def.cost,
      planet.buildings.shipyard ?? 0,
      planet.buildings.nanite_factory ?? 0,
      this.state.universeSpeed,
    );

    const prev = planet.shipyardQueue[planet.shipyardQueue.length - 1];
    const prevLastUnitAt = prev
      ? prev.nextUnitAt + Math.max(0, prev.quantity - 1) * prev.unitDurationMs
      : now;
    planet.shipyardQueue.push({
      kind,
      unitId,
      quantity: qty,
      unitDurationMs,
      nextUnitAt: Math.max(now, prevLastUnitAt) + unitDurationMs,
    });
    this.schedulePersist();
    return { ok: true };
  }

  upgradeShipInstance(
    playerId: string,
    planetId: string,
    instanceId: string,
  ): { ok: true; message: string } | { ok: false; error: string } {
    const now = Date.now();
    this.advanceUniverse(now);
    const player = this.ensurePlayer(playerId);
    this.ensureHumanFleetState(player, this.state.planets, now);
    const inst = player.fleetRoster?.find((s) => s.id === instanceId);
    if (!inst) return { ok: false, error: "Nave não encontrada na sua frota." };
    if (inst.inFlightFleetId) return { ok: false, error: "Não é possível evoluir uma nave em voo." };
    if (inst.level >= 10) return { ok: false, error: "Nave já está no nível máximo (Nv.10)." };

    const payPlanet = this.state.planets[planetId] ?? this.state.planets[inst.planetId];
    if (!payPlanet || payPlanet.ownerId !== playerId) {
      return { ok: false, error: "Planeta inválido para custear a melhoria." };
    }

    const cost = getShipUpgradeLevelCost(inst.shipId, inst.level);
    if (
      payPlanet.resources.metal < cost.metal ||
      payPlanet.resources.crystal < cost.crystal ||
      payPlanet.resources.deuterium < cost.deuterium
    ) {
      return { ok: false, error: "Recursos insuficientes para evoluir esta nave." };
    }

    payPlanet.resources.metal -= cost.metal;
    payPlanet.resources.crystal -= cost.crystal;
    payPlanet.resources.deuterium -= cost.deuterium;

    const def = SHIP_DEFS[inst.shipId];
    inst.level += 1;
    inst.maxSlots = Math.min(def.maxSlots, def.baseSlots + (inst.level - 1));
    this.recalculatePlayerPoints(player);
    this.schedulePersist();
    return {
      ok: true,
      message: `${def.shortName} #${inst.serial} evoluída para Nv.${inst.level} (${inst.maxSlots} slots)!`,
    };
  }

  sellShipInstance(
    playerId: string,
    instanceId: string,
  ): { ok: true; refund: ResourceBundle; message: string } | { ok: false; error: string } {
    const now = Date.now();
    this.advanceUniverse(now);
    const player = this.ensurePlayer(playerId);
    this.ensureHumanFleetState(player, this.state.planets, now);
    const roster = player.fleetRoster ?? [];
    const idx = roster.findIndex((s) => s.id === instanceId);
    if (idx === -1) return { ok: false, error: "Nave não encontrada na frota." };

    const inst = roster[idx];
    if (inst.inFlightFleetId) return { ok: false, error: "Recolha a nave antes de vendê-la." };

    const refund = getShipSellRefund(inst.shipId, inst.level);
    const dockPlanet =
      this.state.planets[inst.planetId] ?? this.state.planets[player.planetIds[0] ?? ""];
    if (dockPlanet) {
      dockPlanet.resources.metal += refund.metal;
      dockPlanet.resources.crystal += refund.crystal;
      dockPlanet.resources.deuterium += refund.deuterium;
      dockPlanet.ships[inst.shipId] = Math.max(0, (dockPlanet.ships[inst.shipId] ?? 0) - 1);
    }

    const def = SHIP_DEFS[inst.shipId];
    const returnedCount = inst.equippedItemUids.length;
    roster.splice(idx, 1);
    this.recalculatePlayerPoints(player);
    this.schedulePersist();
    return {
      ok: true,
      refund,
      message: `${def.shortName} #${inst.serial} vendida (+${refund.metal} M, +${refund.crystal} C, +${refund.deuterium} D).${returnedCount > 0 ? ` ${returnedCount} módulo(s) devolvido(s) ao arsenal.` : ""}`,
    };
  }

  configureShipInstance(
    playerId: string,
    instanceId: string,
    opts: {
      equipUid?: string;
      unequipUid?: string;
      stance?: TacticalStance;
      row?: FormationRow;
    },
  ): { ok: true } | { ok: false; error: string } {
    const now = Date.now();
    this.advanceUniverse(now);
    const player = this.ensurePlayer(playerId);
    this.ensureHumanFleetState(player, this.state.planets, now);
    const roster = player.fleetRoster ?? [];
    const inst = roster.find((s) => s.id === instanceId);
    if (!inst) return { ok: false, error: "Nave não encontrada." };
    if (inst.inFlightFleetId) {
      return { ok: false, error: "Não é possível reconfigurar uma nave durante missão." };
    }

    if (opts.unequipUid) {
      inst.equippedItemUids = inst.equippedItemUids.filter((u) => u !== opts.unequipUid);
    }

    if (opts.equipUid) {
      const owned = player.equipmentInventory?.find((i) => i.uid === opts.equipUid);
      if (!owned) return { ok: false, error: "Equipamento não encontrado no arsenal." };
      const alreadyHere = inst.equippedItemUids.includes(opts.equipUid);
      if (!alreadyHere) {
        const equippedElsewhere = roster.some(
          (other) => other.id !== inst.id && other.equippedItemUids.includes(opts.equipUid!),
        );
        if (equippedElsewhere) {
          return { ok: false, error: "Este item já está equipado em outra nave da frota." };
        }
        if (inst.equippedItemUids.length >= inst.maxSlots) {
          return {
            ok: false,
            error: `Limite de slots atingido (${inst.equippedItemUids.length}/${inst.maxSlots}). Evolua a nave para abrir novos slots.`,
          };
        }
        inst.equippedItemUids.push(opts.equipUid);
      }
    }

    if (opts.stance && VALID_STANCES.has(opts.stance)) {
      inst.stance = opts.stance;
    }
    if (opts.row && VALID_ROWS.has(opts.row)) {
      inst.row = opts.row;
    }

    this.schedulePersist();
    return { ok: true };
  }

  buyEquipmentOffer(
    playerId: string,
    planetId: string,
    offerIdOrDefId: string,
    useDarkMatter = false,
  ): { ok: true; item: OwnedEquipmentItem; message: string } | { ok: false; error: string } {
    const now = Date.now();
    this.advanceUniverse(now);
    const player = this.ensurePlayer(playerId);
    this.ensureHumanFleetState(player, this.state.planets, now);
    const planet = this.state.planets[planetId];
    if (!planet || planet.ownerId !== playerId) return { ok: false, error: "Planeta não encontrado." };

    const offer = player.marketOffers?.find((o) => o.offerId === offerIdOrDefId);
    const defId = offer ? offer.defId : offerIdOrDefId;
    const def = EQUIPMENT_DEFS[defId];
    if (!def) return { ok: false, error: "Equipamento inválido." };
    if (offer && offer.stock <= 0) return { ok: false, error: "Oferta esgotada." };

    if (useDarkMatter && def.costDarkMatter) {
      const dmCost = offer
        ? Math.max(15, Math.round(def.costDarkMatter * (1 - offer.discountPct / 100)))
        : def.costDarkMatter;
      if (Math.floor(player.darkMatter ?? 0) < dmCost) {
        return { ok: false, error: `Matéria Negra insuficiente (necessário ${dmCost} MN).` };
      }
      player.darkMatter -= dmCost;
    } else {
      const price = offer ? applyDiscountToCost(def.cost, offer.discountPct) : def.cost;
      if (
        planet.resources.metal < price.metal ||
        planet.resources.crystal < price.crystal ||
        planet.resources.deuterium < price.deuterium
      ) {
        return { ok: false, error: "Recursos insuficientes para comprar este módulo." };
      }
      planet.resources.metal -= price.metal;
      planet.resources.crystal -= price.crystal;
      planet.resources.deuterium -= price.deuterium;
    }

    if (offer) offer.stock -= 1;
    const item = createEquipmentItem(def.id, "market", now);
    player.equipmentInventory!.push(item);
    this.schedulePersist();
    return {
      ok: true,
      item,
      message: `${def.name} (${getEquipmentRarityLabel(def.rarity)}) adquirido para seu arsenal!`,
    };
  }

  sellEquipmentItem(
    playerId: string,
    planetId: string,
    itemUid: string,
  ): { ok: true; refund: ResourceBundle; message: string } | { ok: false; error: string } {
    const now = Date.now();
    this.advanceUniverse(now);
    const player = this.ensurePlayer(playerId);
    this.ensureHumanFleetState(player, this.state.planets, now);
    const planet = this.state.planets[planetId] ?? this.state.planets[player.planetIds[0] ?? ""];
    if (!planet || planet.ownerId !== playerId) return { ok: false, error: "Planeta inválido." };

    const inv = player.equipmentInventory ?? [];
    const idx = inv.findIndex((i) => i.uid === itemUid);
    if (idx === -1) return { ok: false, error: "Item não encontrado no inventário." };
    const item = inv[idx];

    const hostShip = player.fleetRoster?.find((s) => s.equippedItemUids.includes(itemUid));
    if (hostShip) {
      if (hostShip.inFlightFleetId) {
        return { ok: false, error: "Item está equipado em uma nave em missão." };
      }
      hostShip.equippedItemUids = hostShip.equippedItemUids.filter((u) => u !== itemUid);
    }

    const def = EQUIPMENT_DEFS[item.defId];
    const refund = def ? { ...def.sellValue } : { metal: 300, crystal: 150, deuterium: 50 };
    planet.resources.metal += refund.metal;
    planet.resources.crystal += refund.crystal;
    planet.resources.deuterium += refund.deuterium;
    inv.splice(idx, 1);
    this.schedulePersist();
    return {
      ok: true,
      refund,
      message: `${def?.shortName ?? "Módulo"} vendido (+${refund.metal} M, +${refund.crystal} C).`,
    };
  }

  refreshEquipmentMarket(
    playerId: string,
  ): { ok: true; message: string } | { ok: false; error: string } {
    const now = Date.now();
    const player = this.ensurePlayer(playerId);
    this.ensureHumanFleetState(player, this.state.planets, now);
    const costDm = 15;
    if (Math.floor(player.darkMatter ?? 0) < costDm) {
      return { ok: false, error: `Matéria Negra insuficiente (${costDm} MN).` };
    }
    player.darkMatter -= costDm;
    player.marketOffers = generateMarketOffers();
    player.marketRefreshAt = now + MARKET_REFRESH_INTERVAL_MS;
    this.schedulePersist();
    return { ok: true, message: "Vitrine do Mercado Tático atualizada com novos módulos!" };
  }

  dispatchFleet(
    playerId: string,
    originPlanetId: string,
    targetCoords: Coordinates,
    mission: FleetMissionKind,
    ships: Partial<Record<ShipId, number>>,
    cargo: Partial<ResourceBundle>,
    speedPct = 100,
    tacticalOpts?: {
      shipInstanceIds?: string[];
      tacticalMode?: "auto" | "semi_auto";
      priorityTarget?: ShipClass | "weakest" | "strongest" | "balanced";
    },
  ): { ok: true; fleet: FleetMission } | { ok: false; error: string } {
    const now = Date.now();
    this.advanceUniverse(now);
    const player = this.ensurePlayer(playerId);
    this.ensureHumanFleetState(player, this.state.planets, now);
    const origin = this.state.planets[originPlanetId];
    if (!origin || origin.ownerId !== playerId) return { ok: false, error: "Planeta de origem inválido." };

    const maxFleets = 1 + (player.techs.computer_tech ?? 0);
    const activeCount = this.state.fleets.filter((f) => f.ownerId === playerId).length;
    if (activeCount >= maxFleets) {
      return { ok: false, error: `Limite de frotas atingido (${activeCount}/${maxFleets}). Pesquise Computadores.` };
    }

    const cleanShips: Partial<Record<ShipId, number>> = {};
    const selectedInstances: OwnedShipInstance[] = [];
    let totalShips = 0;

    if (tacticalOpts?.shipInstanceIds && tacticalOpts.shipInstanceIds.length > 0) {
      const seen = new Set<string>();
      for (const id of tacticalOpts.shipInstanceIds) {
        if (seen.has(id)) continue;
        seen.add(id);
        const inst = player.fleetRoster?.find((s) => s.id === id);
        if (!inst) return { ok: false, error: "Uma das naves selecionadas não existe mais." };
        if (inst.inFlightFleetId) return { ok: false, error: `${SHIP_DEFS[inst.shipId].shortName} #${inst.serial} já está em voo.` };
        if (inst.planetId !== origin.id) return { ok: false, error: `${SHIP_DEFS[inst.shipId].shortName} #${inst.serial} está estacionada em outro planeta.` };
        selectedInstances.push(inst);
        cleanShips[inst.shipId] = (cleanShips[inst.shipId] ?? 0) + 1;
        totalShips += 1;
      }
      // Allow utility ships alongside selected combat instances
      for (const sId of SHIP_ORDER) {
        if (isCombatFleetShip(sId)) continue;
        const cnt = Math.max(0, Math.trunc(Number(ships[sId] ?? 0)));
        if (cnt > 0) {
          if (sId === "solar_satellite") return { ok: false, error: "Satélites Solares não viajam entre planetas." };
          if ((origin.ships[sId] ?? 0) < cnt) return { ok: false, error: `Naves insuficientes: ${SHIP_DEFS[sId].name}.` };
          cleanShips[sId] = cnt;
          totalShips += cnt;
        }
      }
    } else {
      for (const sId of SHIP_ORDER) {
        const cnt = Math.max(0, Math.trunc(Number(ships[sId] ?? 0)));
        if (cnt > 0) {
          if (sId === "solar_satellite") return { ok: false, error: "Satélites Solares não viajam entre planetas." };
          if ((origin.ships[sId] ?? 0) < cnt) return { ok: false, error: `Naves insuficientes: ${SHIP_DEFS[sId].name}.` };
          cleanShips[sId] = cnt;
          totalShips += cnt;
          if (isCombatFleetShip(sId) && player.fleetRoster) {
            const availInst = player.fleetRoster.filter(
              (inst) => inst.shipId === sId && inst.planetId === origin.id && !inst.inFlightFleetId,
            );
            for (let i = 0; i < Math.min(cnt, availInst.length); i++) {
              selectedInstances.push(availInst[i]);
            }
          }
        }
      }
    }
    if (totalShips <= 0) return { ok: false, error: "Selecione ao menos uma nave." };

    const g = Math.max(1, Math.min(MAX_GALAXIES, Math.trunc(targetCoords.galaxy || origin.coords.galaxy)));
    const s = Math.max(1, Math.min(MAX_SYSTEMS, Math.trunc(targetCoords.system || origin.coords.system)));
    const p =
      mission === "expedition"
        ? EXPEDITION_POSITION
        : Math.max(1, Math.min(SLOTS_PER_SYSTEM, Math.trunc(targetCoords.position || 1)));
    const cleanTarget: Coordinates = { galaxy: g, system: s, position: p };

    const targetPlanet = mission === "expedition" ? null : this.findPlanetAtCoords(cleanTarget);
    if (mission === "attack" && targetPlanet?.ownerId === playerId) {
      return { ok: false, error: "Você não pode atacar seu próprio planeta." };
    }
    if (mission === "attack" && targetPlanet) {
      const targetOwner = this.state.players[targetPlanet.ownerId];
      if (targetOwner && !isWithinNoobBand(player.points, targetOwner.points)) {
        return {
          ok: false,
          error: `Noob Protection: alvo fora da faixa (você ${player.points} pts, alvo ${targetOwner.points} pts).`,
        };
      }
      if (isBashingBlocked(this.state.attackLog ?? [], playerId, targetPlanet.id, now)) {
        return {
          ok: false,
          error: "Limite de bashing atingido: 6 ataques por planeta a cada 24h.",
        };
      }
    }
    if (mission === "deploy" && (!targetPlanet || targetPlanet.ownerId !== playerId)) {
      return { ok: false, error: "Transferir só pode ser enviado para outra colônia sua." };
    }
    if (mission === "colonize" && (cleanShips.colony_ship ?? 0) < 1) {
      return { ok: false, error: "Colonizar requer ao menos 1 Nave Colonizadora." };
    }
    if (mission === "recycle" && (cleanShips.recycler ?? 0) < 1) {
      return { ok: false, error: "Reciclar requer ao menos 1 Reciclador." };
    }
    if (mission === "espionage" && (cleanShips.espionage_probe ?? 0) < 1) {
      return { ok: false, error: "Espionar requer ao menos 1 Sonda de Espionagem." };
    }

    const metrics = computeFlightMetrics(
      cleanShips,
      origin.coords,
      cleanTarget,
      player.techs,
      speedPct,
      this.state.universeSpeed,
    );

    // Add cargo bonuses from equipped ship instances
    const hyperBonus = 1 + 0.05 * (player.techs.hyperspace_tech ?? 0);
    let extraCargo = 0;
    for (const inst of selectedInstances) {
      const baseCargo = SHIP_DEFS[inst.shipId].cargo * hyperBonus;
      const upgradedCargo = computeShipInstanceStats(
        inst.shipId,
        inst.level,
        inst.equippedItemUids,
        player.equipmentInventory ?? [],
        player.techs,
      ).cargo;
      extraCargo += Math.max(0, upgradedCargo - baseCargo);
    }
    const effectiveCargoCap = Math.floor(metrics.cargoCap + extraCargo);

    const cargoClean: ResourceBundle = {
      metal: Math.max(0, Math.floor(Number(cargo.metal ?? 0))),
      crystal: Math.max(0, Math.floor(Number(cargo.crystal ?? 0))),
      deuterium: Math.max(0, Math.floor(Number(cargo.deuterium ?? 0))),
    };
    const cargoSum = cargoClean.metal + cargoClean.crystal + cargoClean.deuterium;
    if (cargoSum > effectiveCargoCap) {
      return { ok: false, error: `Carga excede a capacidade da frota (${effectiveCargoCap}).` };
    }

    if (
      origin.resources.metal < cargoClean.metal ||
      origin.resources.crystal < cargoClean.crystal ||
      origin.resources.deuterium < cargoClean.deuterium + metrics.fuel
    ) {
      return { ok: false, error: `Recursos/Deutério insuficientes (combustível: ${metrics.fuel}).` };
    }

    for (const [sId, cnt] of Object.entries(cleanShips) as [ShipId, number][]) {
      origin.ships[sId] = Math.max(0, (origin.ships[sId] ?? 0) - cnt);
    }
    origin.resources.metal -= cargoClean.metal;
    origin.resources.crystal -= cargoClean.crystal;
    origin.resources.deuterium -= cargoClean.deuterium + metrics.fuel;

    const fleetId = `flt_${nodeCrypto.randomBytes(5).toString("hex")}`;
    for (const inst of selectedInstances) {
      inst.inFlightFleetId = fleetId;
    }

    const fleet: FleetMission = {
      id: fleetId,
      ownerId: playerId,
      ownerName: player.commanderName,
      mission,
      originPlanetId: origin.id,
      originCoords: { ...origin.coords },
      originName: origin.name,
      targetCoords: cleanTarget,
      targetPlanetId: targetPlanet?.id ?? null,
      targetName: targetPlanet?.name ?? (mission === "expedition" ? "Espaço Profundo" : `Posição ${formatCoords(cleanTarget)}`),
      ships: cleanShips,
      ...(selectedInstances.length > 0
        ? { shipInstanceIds: selectedInstances.map((i) => i.id) }
        : {}),
      tacticalMode: tacticalOpts?.tacticalMode ?? "auto",
      priorityTarget: tacticalOpts?.priorityTarget ?? "balanced",
      cargo: cargoClean,
      fuelUsed: metrics.fuel,
      departedAt: now,
      arrivalAt: now + metrics.durationMs,
      returnAt: null,
      phase: "outbound",
    };

    this.state.fleets.push(fleet);
    if (mission === "attack" && targetPlanet) {
      this.state.attackLog = this.state.attackLog ?? [];
      this.state.attackLog.push({
        attackerId: playerId,
        targetPlanetId: targetPlanet.id,
        at: now,
      });
    }
    this.schedulePersist();
    return { ok: true, fleet };
  }

  recallFleet(playerId: string, fleetId: string): { ok: true } | { ok: false; error: string } {
    const now = Date.now();
    // Resolve any arrival that is already due before allowing a recall, otherwise
    // a player could dodge an incoming combat by recalling at the exact arrival time.
    this.advanceUniverse(now);
    const fleet = this.state.fleets.find((f) => f.id === fleetId && f.ownerId === playerId);
    if (!fleet) return { ok: false, error: "Frota não encontrada." };
    if (fleet.phase === "returning") return { ok: false, error: "Frota já está retornando." };

    const elapsed = Math.max(2000, now - fleet.departedAt);
    fleet.phase = "returning";
    fleet.returnAt = now + elapsed;
    this.schedulePersist();
    return { ok: true };
  }

  markReportsRead(playerId: string): { ok: true } {
    const player = this.ensurePlayer(playerId);
    for (const r of player.reports) r.read = true;
    this.schedulePersist();
    return { ok: true };
  }

  buyDarkMarketItem(
    playerId: string,
    planetId: string,
    itemId: DarkMarketItemId,
  ): { ok: true; message: string } | { ok: false; error: string } {
    const now = Date.now();
    this.advanceUniverse(now);
    const player = this.ensurePlayer(playerId);
    this.ensureHumanFleetState(player, this.state.planets, now);
    const planet = this.state.planets[planetId];
    if (!planet || planet.ownerId !== playerId) {
      return { ok: false, error: "Planeta não encontrado." };
    }
    const item = DARK_MARKET_ITEMS[itemId];
    if (!item) {
      return { ok: false, error: "Item de Matéria Negra inválido." };
    }

    if (itemId === "instant_build" && !planet.buildingQueue) {
      return { ok: false, error: "Nenhuma construção em andamento neste planeta." };
    }
    if (itemId === "instant_research" && !player.researchQueue) {
      return { ok: false, error: "Nenhuma pesquisa em andamento no laboratório." };
    }
    if (itemId === "instant_shipyard" && planet.shipyardQueue.length === 0) {
      return { ok: false, error: "A fila do hangar está vazia neste planeta." };
    }
    if (itemId === "squad_fighters") {
      const used = (player.fleetRoster?.length ?? 0) + this.getQueuedCombatShipsCount(player);
      if (used + 5 > MAX_FLEET_SHIPS) {
        return {
          ok: false,
          error: `Espaço insuficiente na frota (${used}/${MAX_FLEET_SHIPS}). O esquadrão precisa de 5 vagas.`,
        };
      }
    }

    if (Math.floor(player.darkMatter ?? 0) < item.costDarkMatter) {
      return {
        ok: false,
        error: `Matéria Negra insuficiente (necessário ${item.costDarkMatter} MN).`,
      };
    }

    player.darkMatter -= item.costDarkMatter;
    let message = `${item.name} ativado!`;

    switch (itemId) {
      case "instant_build": {
        const q = planet.buildingQueue!;
        planet.buildings[q.buildingId] = q.targetLevel;
        planet.fieldsUsed = Object.values(planet.buildings).reduce((a, b) => a + b, 0);
        planet.buildingQueue = null;
        this.recalculatePlayerPoints(player);
        message = `${BUILDING_DEFS[q.buildingId].shortName} Nv.${q.targetLevel} concluído instantaneamente!`;
        break;
      }
      case "instant_research": {
        const rq = player.researchQueue!;
        player.techs[rq.techId] = rq.targetLevel;
        player.researchQueue = null;
        this.recalculatePlayerPoints(player);
        message = `${TECH_DEFS[rq.techId].name} Nv.${rq.targetLevel} concluída!`;
        break;
      }
      case "instant_shipyard": {
        for (const job of planet.shipyardQueue) {
          if (job.kind === "ship") {
            const sId = job.unitId as ShipId;
            planet.ships[sId] = (planet.ships[sId] ?? 0) + job.quantity;
            if (isCombatFleetShip(sId)) {
              for (let i = 0; i < job.quantity; i++) {
                this.spawnCombatShipInstance(player, planet.id, sId, now);
              }
            }
          } else {
            const dId = job.unitId as DefenseId;
            planet.defenses[dId] = (planet.defenses[dId] ?? 0) + job.quantity;
          }
        }
        planet.shipyardQueue = [];
        this.recalculatePlayerPoints(player);
        message = `Fila do hangar de ${planet.name} entregue imediatamente!`;
        break;
      }
      case "pack_metal": {
        planet.resources.metal += 15000;
        message = `+15.000 Metal entregues em ${planet.name}!`;
        break;
      }
      case "pack_crystal": {
        planet.resources.crystal += 10000;
        message = `+10.000 Cristal entregues em ${planet.name}!`;
        break;
      }
      case "pack_deuterium": {
        planet.resources.deuterium += 7500;
        message = `+7.500 Deutério entregues em ${planet.name}!`;
        break;
      }
      case "squad_fighters": {
        planet.ships.light_fighter = (planet.ships.light_fighter ?? 0) + 5;
        for (let i = 0; i < 5; i++) {
          this.spawnCombatShipInstance(player, planet.id, "light_fighter", now);
        }
        this.recalculatePlayerPoints(player);
        message = `+5 Caças Ligeiros comissionados em ${planet.name}!`;
        break;
      }
      case "terraform_fields": {
        planet.fieldsMax += 10;
        planet.diameterKm += 450;
        message = `${planet.name} expandido em +10 campos (${planet.fieldsMax} máx.)!`;
        break;
      }
    }

    this.schedulePersist();
    return { ok: true, message };
  }
}
