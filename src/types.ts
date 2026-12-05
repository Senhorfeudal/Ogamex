export type CreationCategory = "vehicle" | "creature" | "building" | "prop" | "aircraft" | "watercraft";
export type ScaleClass = "tiny" | "small" | "medium" | "large" | "colossal";

export type VoxelPartKind =
  | "wheel"
  | "spinY"
  | "spinZ"
  | "spinX"
  | "bob"
  | "swingX"
  | "swingY"
  | "swingZ";

export type VoxelOp =
  | { op: "plinth"; sizeX: number; heightY: number; sizeZ: number; base: string; top: string; corner: string }
  | { op: "box"; x0: number; y0: number; z0: number; x1: number; y1: number; z1: number; color: string; emit?: number; mirrorX?: boolean }
  | { op: "roundedBox"; x0: number; y0: number; z0: number; x1: number; y1: number; z1: number; radius: number; color: string; emit?: number; mirrorX?: boolean }
  | { op: "clear"; x0: number; y0: number; z0: number; x1: number; y1: number; z1: number; mirrorX?: boolean }
  | { op: "hollowBox"; x0: number; y0: number; z0: number; x1: number; y1: number; z1: number; wall: number; color: string; trim?: string }
  | { op: "pillars"; x0: number; y0: number; z0: number; x1: number; y1: number; z1: number; color: string }
  | {
      op: "cylinder";
      axis?: "x" | "y" | "z";
      cx?: number;
      cy?: number;
      cz?: number;
      x0?: number;
      x1?: number;
      y0?: number;
      y1?: number;
      z0?: number;
      z1?: number;
      radius: number;
      color?: string;
      carve?: boolean;
      emit?: number;
      mirrorX?: boolean;
    }
  | {
      op: "ring";
      axis?: "x" | "y" | "z";
      cx?: number;
      cy?: number;
      cz?: number;
      x0?: number;
      x1?: number;
      y0?: number;
      y1?: number;
      z0?: number;
      z1?: number;
      outerR: number;
      innerR: number;
      color: string;
      emit?: number;
      mirrorX?: boolean;
    }
  | { op: "cone"; cx: number; y0: number; y1: number; cz: number; rBottom: number; rTop: number; color: string; emit?: number; mirrorX?: boolean }
  | { op: "sphere"; cx: number; cy: number; cz: number; rx: number; ry: number; rz: number; color?: string; carve?: boolean; emit?: number; mirrorX?: boolean }
  | { op: "dome"; cx: number; yBase: number; cz: number; radius: number; color: string; emit?: number; mirrorX?: boolean }
  | { op: "roofGable"; x0: number; yBase: number; z0: number; x1: number; z1: number; rise: number; axis: "x" | "z"; color: string; trim?: string }
  | { op: "roofPyramid"; x0: number; yBase: number; z0: number; x1: number; z1: number; color: string; trim?: string }
  | { op: "stairs"; x0: number; y0: number; z0: number; steps: number; width: number; dir: "+z" | "-z" | "+x" | "-x"; color: string }
  | { op: "arch"; cx: number; y0: number; cz: number; halfSpan: number; height: number; depth: number; axis: "x" | "z"; color: string }
  | { op: "line"; x0: number; y0: number; z0: number; x1: number; y1: number; z1: number; radius: number; color: string; emit?: number; mirrorX?: boolean }
  | { op: "voxels"; list: [number, number, number, string, number?][]; mirrorX?: boolean };

export interface VoxelPart {
  name: string;
  kind: VoxelPartKind;
  speed: number;
  amp?: number;
  phase?: number;
  pivot: [number, number, number];
  ops: VoxelOp[];
}

export interface VoxelBlueprint {
  version: 1;
  name: string;
  description: string;
  category: CreationCategory;
  scaleClass: ScaleClass;
  palette: Record<string, string>;
  ops: VoxelOp[];
  parts: VoxelPart[];
}

// ---------------- Multiplayer Hub Types ----------------

export type MultiplayerMode = "walk" | "aerial";
export type MultiplayerAnim = "idle" | "walk" | "run" | "jump" | "ride" | "sit" | "wave";
export type MultiplayerEmoteKind = "wave" | "jump" | "cheer";

export interface MultiplayerAppearance {
  skin: string;
  hairStyle: string;
  hairColor: string;
  hatStyle: string;
  hatColor: string;
  eyeStyle: string;
  accessory: string;
  accessoryColor: string;
  topStyle: string;
  topColor: string;
  bottomStyle: string;
  bottomColor: string;
  shoeColor: string;
}

export interface MultiplayerPose {
  mode: MultiplayerMode;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  vx: number;
  vz: number;
  anim: MultiplayerAnim;
  ride: string | null;
  seat: number;
  room: string | null;
}

export interface MultiplayerPlayerState extends MultiplayerPose {
  id: string;
  name: string;
  appearance: MultiplayerAppearance;
}

export interface MultiplayerSocketAttachment extends MultiplayerPlayerState {
  joined: boolean;
  connectedAt: number;
  lastSeenAt: number;
}

export type MultiplayerClientMessage =
  | ({
      t: "hello";
      name?: string;
      appearance?: Partial<MultiplayerAppearance>;
    } & Partial<MultiplayerPose>)
  | ({
      t: "pose";
    } & Partial<MultiplayerPose>)
  | {
      t: "profile";
      name?: string;
      appearance?: Partial<MultiplayerAppearance>;
    }
  | {
      t: "emote";
      kind: MultiplayerEmoteKind;
    };

export type MultiplayerServerMessage =
  | {
      type: "mp_welcome";
      selfId: string;
      onlineCount: number;
      players: MultiplayerPlayerState[];
    }
  | {
      type: "mp_join";
      onlineCount: number;
      player: MultiplayerPlayerState;
    }
  | ({
      type: "mp_pose";
      id: string;
    } & MultiplayerPose)
  | {
      type: "mp_profile";
      id: string;
      name: string;
      appearance: MultiplayerAppearance;
    }
  | {
      type: "mp_emote";
      id: string;
      kind: MultiplayerEmoteKind;
    }
  | {
      type: "mp_leave";
      id: string;
      onlineCount: number;
    };

// ---------------- OGame Domain Types ----------------

export type BuildingId =
  | "metal_mine"
  | "crystal_mine"
  | "deuterium_synthesizer"
  | "dark_matter_mine"
  | "solar_plant"
  | "fusion_reactor"
  | "metal_storage"
  | "crystal_storage"
  | "deuterium_tank"
  | "robotics_factory"
  | "shipyard"
  | "research_lab"
  | "nanite_factory"
  | "missile_silo";

export type TechId =
  | "energy_tech"
  | "laser_tech"
  | "ion_tech"
  | "hyperspace_tech"
  | "plasma_tech"
  | "combustion_drive"
  | "impulse_drive"
  | "hyperspace_drive"
  | "espionage_tech"
  | "computer_tech"
  | "astrophysics"
  | "weapons_tech"
  | "shielding_tech"
  | "armour_tech";

export type ShipId =
  // 14 Classic & Utility/Core Hulls
  | "small_cargo"
  | "large_cargo"
  | "light_fighter"
  | "heavy_fighter"
  | "cruiser"
  | "battleship"
  | "battlecruiser"
  | "bomber"
  | "destroyer"
  | "deathstar"
  | "recycler"
  | "espionage_probe"
  | "colony_ship"
  | "solar_satellite"
  // 86 Specialized 4X Combat Ships (Total = 100 Models)
  | "interceptor_dart"
  | "interceptor_wasp"
  | "interceptor_spark"
  | "interceptor_raptor"
  | "interceptor_vortex"
  | "interceptor_phantom"
  | "interceptor_needle"
  | "interceptor_nova"
  | "interceptor_talon"
  | "interceptor_specter"
  | "corvette_lance"
  | "corvette_aegis"
  | "corvette_pulse"
  | "corvette_viper"
  | "corvette_hydra"
  | "corvette_siren"
  | "corvette_cobalt"
  | "corvette_mirage"
  | "corvette_scarab"
  | "corvette_tempest"
  | "frigate_sentinel"
  | "frigate_halberd"
  | "frigate_bastion"
  | "frigate_ionis"
  | "frigate_valkyrie"
  | "frigate_gladius"
  | "frigate_ember"
  | "frigate_prism"
  | "frigate_spectre"
  | "frigate_warden"
  | "destroyer_hammer"
  | "destroyer_reaper"
  | "destroyer_kraken"
  | "destroyer_zenith"
  | "destroyer_hellfire"
  | "destroyer_tempest"
  | "destroyer_maelstrom"
  | "destroyer_typhoon"
  | "destroyer_sabre"
  | "destroyer_monolith"
  | "cruiser_sovereign"
  | "cruiser_centurion"
  | "cruiser_nebula"
  | "cruiser_aurora"
  | "cruiser_nemesis"
  | "cruiser_helios"
  | "cruiser_phalanx"
  | "cruiser_orion"
  | "cruiser_paladin"
  | "cruiser_chronos"
  | "carrier_hive"
  | "carrier_nexus"
  | "carrier_matrix"
  | "carrier_swarmlord"
  | "carrier_ark"
  | "carrier_prowler"
  | "carrier_horizon"
  | "carrier_celestis"
  | "battleship_goliath"
  | "battleship_sovereign"
  | "battleship_prometheus"
  | "battleship_odin"
  | "battleship_hyperion"
  | "battleship_atlas"
  | "battleship_leonidas"
  | "battleship_imperator"
  | "dreadnought_colossus"
  | "dreadnought_behemoth"
  | "dreadnought_leviathan"
  | "dreadnought_apocalypse"
  | "dreadnought_nemesis"
  | "dreadnought_omega"
  | "dreadnought_abyss"
  | "dreadnought_judgment"
  | "support_medic"
  | "support_relay"
  | "support_jammer"
  | "support_recharge"
  | "support_tactician"
  | "support_beacon"
  | "siege_tremor"
  | "siege_quasar"
  | "siege_cataclysm"
  | "siege_sunburst"
  | "siege_annihilator"
  | "siege_oblivion";

export type ShipClass =
  | "utility"
  | "interceptor"
  | "corvette"
  | "frigate"
  | "destroyer"
  | "cruiser"
  | "carrier"
  | "battleship"
  | "dreadnought"
  | "support"
  | "siege";

export type EquipmentCategory = "weapon" | "armor" | "item";

export type EquipmentRarity = "common" | "uncommon" | "rare" | "epic" | "legendary";

export type TacticalStance =
  | "auto_balanced"
  | "auto_aggressive"
  | "auto_defensive"
  | "semi_focus_weak"
  | "semi_focus_heavy"
  | "semi_flank"
  | "semi_support";

export type FormationRow = "front" | "mid" | "back";

export interface EquipmentBonuses {
  flatAttack?: number;
  attackPct?: number;
  hullPct?: number;
  shieldPct?: number;
  armorFlat?: number;
  shieldRegenPct?: number;
  initiative?: number;
  critPct?: number;
  evasionPct?: number;
  shieldPiercePct?: number;
  rapidfireBonus?: number;
  teamAuraPct?: number;
  lifestealPct?: number;
  cargoPct?: number;
}

export interface EquipmentDef {
  id: string;
  name: string;
  shortName: string;
  category: EquipmentCategory;
  rarity: EquipmentRarity;
  description: string;
  cost: ResourceBundle;
  costDarkMatter?: number;
  sellValue: ResourceBundle;
  bonuses: EquipmentBonuses;
  dropWeight: number;
}

export interface OwnedEquipmentItem {
  uid: string;
  defId: string;
  acquiredAt: number;
  source: "market" | "expedition" | "recycle" | "combat" | "starter";
}

export interface OwnedShipInstance {
  id: string;
  shipId: ShipId;
  serial: number;
  planetId: string;
  level: number;
  maxSlots: number;
  equippedItemUids: string[];
  stance: TacticalStance;
  row: FormationRow;
  inFlightFleetId?: string | null;
  battles?: number;
  kills?: number;
  createdAt: number;
}

export interface MarketEquipmentOffer {
  offerId: string;
  defId: string;
  discountPct: number;
  stock: number;
}

export type DefenseId =
  | "rocket_launcher"
  | "light_laser"
  | "heavy_laser"
  | "gauss_cannon"
  | "ion_cannon"
  | "plasma_turret"
  | "small_shield_dome"
  | "large_shield_dome";

export type PlanetBiome = "terran" | "oceanic" | "volcanic" | "ice" | "desert" | "crystal";

export type NpcTier = "abandoned" | "pirate" | "imperial";

export type NpcArchetype =
  | "ruin"
  | "raider"
  | "warlord"
  | "industrialist"
  | "scientist"
  | "turtle"
  | "opportunist"
  | "zealot";

export type NpcMood =
  | "calm"
  | "confident"
  | "cautious"
  | "vengeful"
  | "opportunistic"
  | "cornered";

export interface NpcTraits {
  aggression: number;
  greed: number;
  caution: number;
  curiosity: number;
  honor: number;
  patience: number;
}

export interface NpcFocus {
  economy: number;
  research: number;
  military: number;
  defense: number;
}

export interface NpcTargetMemory {
  targetPlayerId: string;
  encounters: number;
  wins: number;
  losses: number;
  lastLoot: number;
  lastOutcome: "win" | "loss" | "draw";
  threat: number;
  lastAt: number;
}

export interface NpcMemory {
  raidsWon: number;
  raidsLost: number;
  defensesWon: number;
  defensesLost: number;
  looted: number;
  lostValue: number;
  xp: number;
  mood: NpcMood;
  lastAction: string;
  lastActionAt: number;
  nextActionAt: number;
  grudgePlayerId?: string;
  grudgeUntil?: number;
  targets: NpcTargetMemory[];
}

export interface NpcProfile {
  archetype: NpcArchetype;
  traits: NpcTraits;
  focus: NpcFocus;
  likes: string[];
  dislikes: string[];
  quote: string;
  memory: NpcMemory;
}

export interface NpcBattleLearning {
  role: "attacker" | "defender";
  outcome: "attacker_win" | "defender_win" | "draw";
  lootValue: number;
  lostValue: number;
  opponentId: string | null;
  now: number;
}

export interface NpcDossierView {
  id: string;
  name: string;
  planetName: string;
  coords: Coordinates;
  tier: NpcTier;
  tierLabel: string;
  archetype: NpcArchetype;
  archetypeLabel: string;
  title: string;
  quote: string;
  likes: string[];
  dislikes: string[];
  mood: NpcMood;
  moodLabel: string;
  traits: NpcTraits;
  focus: NpcFocus;
  xp: number;
  learningStage: string;
  raidsWon: number;
  raidsLost: number;
  defensesWon: number;
  defensesLost: number;
  looted: number;
  lostValue: number;
  grudgeName: string | null;
  lastAction: string;
  points: number;
  honor: number;
  active: boolean;
}

export interface Coordinates {
  galaxy: number;
  system: number;
  position: number;
}

export interface ResourceBundle {
  metal: number;
  crystal: number;
  deuterium: number;
}

export interface BuildingQueueItem {
  buildingId: BuildingId;
  targetLevel: number;
  startedAt: number;
  finishesAt: number;
}

export interface ResearchQueueItem {
  techId: TechId;
  planetId: string;
  targetLevel: number;
  startedAt: number;
  finishesAt: number;
}

export interface ShipyardQueueItem {
  kind: "ship" | "defense";
  unitId: ShipId | DefenseId;
  quantity: number;
  unitDurationMs: number;
  nextUnitAt: number;
}

export interface PlanetState {
  id: string;
  ownerId: string;
  ownerName: string;
  isNpc: boolean;
  name: string;
  coords: Coordinates;
  biome: PlanetBiome;
  temperatureMax: number;
  diameterKm: number;
  fieldsUsed: number;
  fieldsMax: number;
  hasMoon: boolean;
  resources: ResourceBundle;
  lastResourceUpdateAt: number;
  buildings: Record<BuildingId, number>;
  ships: Record<ShipId, number>;
  defenses: Record<DefenseId, number>;
  buildingQueue: BuildingQueueItem | null;
  shipyardQueue: ShipyardQueueItem[];
  npcTier?: NpcTier;
}

export type FleetMissionKind =
  | "attack"
  | "espionage"
  | "transport"
  | "deploy"
  | "recycle"
  | "colonize"
  | "expedition";

export interface FleetMission {
  id: string;
  ownerId: string;
  ownerName: string;
  mission: FleetMissionKind;
  originPlanetId: string;
  originCoords: Coordinates;
  originName: string;
  targetCoords: Coordinates;
  targetPlanetId: string | null;
  targetName: string;
  ships: Partial<Record<ShipId, number>>;
  shipInstanceIds?: string[];
  tacticalMode?: "auto" | "semi_auto";
  priorityTarget?: ShipClass | "weakest" | "strongest" | "balanced";
  cargo: ResourceBundle;
  fuelUsed: number;
  departedAt: number;
  arrivalAt: number;
  returnAt: number | null;
  phase: "outbound" | "returning";
}

export interface DebrisField {
  metal: number;
  crystal: number;
}

export interface GalaxySlotView {
  position: number;
  planetId: string | null;
  name: string | null;
  ownerId: string | null;
  ownerName: string | null;
  isNpc: boolean;
  isOwn: boolean;
  npcArchetypeLabel?: string;
  biome: PlanetBiome | null;
  hasMoon: boolean;
  diameterKm: number | null;
  temperatureMax: number | null;
  debris: DebrisField | null;
  points: number;
}

export interface CombatRoundSummary {
  round: number;
  attackerShots: number;
  attackerPower: number;
  defenderShots: number;
  defenderPower: number;
  attackerRemainingCount: number;
  defenderRemainingCount: number;
  tacticalEvents?: string[];
}

export interface UniverseReport {
  id: string;
  kind: "combat" | "espionage" | "expedition" | "transport" | "colonize" | "recycle" | "alert";
  title: string;
  createdAt: number;
  read: boolean;
  coords: Coordinates;
  summary: string;
  outcome?: "attacker_win" | "defender_win" | "draw";
  loot?: ResourceBundle;
  lootedEquipment?: string[];
  tacticalMode?: "auto" | "semi_auto";
  tacticalHighlights?: string[];
  debrisCreated?: DebrisField;
  attackerLosses?: ResourceBundle;
  defenderLosses?: ResourceBundle;
  rounds?: CombatRoundSummary[];
  espionageData?: {
    targetName: string;
    ownerName: string;
    resources: ResourceBundle;
    buildings?: Partial<Record<BuildingId, number>>;
    ships?: Partial<Record<ShipId, number>>;
    defenses?: Partial<Record<DefenseId, number>>;
  };
}

export interface PlanetRates {
  metalPerHour: number;
  crystalPerHour: number;
  deuteriumPerHour: number;
  darkMatterPerHour: number;
  energyProduced: number;
  energyConsumed: number;
  energyFactor: number;
  storageCap: ResourceBundle;
}

export type DarkMarketItemId =
  | "instant_build"
  | "instant_research"
  | "instant_shipyard"
  | "pack_metal"
  | "pack_crystal"
  | "pack_deuterium"
  | "squad_fighters"
  | "terraform_fields";

export interface DarkMarketItemDef {
  id: DarkMarketItemId;
  name: string;
  description: string;
  costDarkMatter: number;
  category: "boost" | "resource" | "fleet" | "planet";
}

export interface PlayerEmpireState {
  id: string;
  commanderName: string;
  darkMatter: number;
  points: number;
  techs: Record<TechId, number>;
  researchQueue: ResearchQueueItem | null;
  planetIds: string[];
  fleetRoster?: OwnedShipInstance[];
  equipmentInventory?: OwnedEquipmentItem[];
  marketOffers?: MarketEquipmentOffer[];
  marketRefreshAt?: number;
  nextShipSerial?: number;
  reports: UniverseReport[];
  isNpc?: boolean;
  honor?: number;
  economyPoints?: number;
  researchPoints?: number;
  militaryPoints?: number;
  npcNextAttackAt?: number;
  npcProfile?: NpcProfile;
}

export interface AttackLogEntry {
  attackerId: string;
  targetPlanetId: string;
  at: number;
}

export interface NoobProtectionStatus {
  active: boolean;
  factor: number;
  bandMax: number | null;
}

export type RankingCategory = "total" | "economy" | "research" | "military" | "honor";

export interface RankingEntry {
  id: string;
  commanderName: string;
  isNpc: boolean;
  points: number;
  economyPoints: number;
  researchPoints: number;
  militaryPoints: number;
  honor: number;
  honorTitle: string;
}

export interface IncomingFleetView {
  id: string;
  ownerId: string;
  ownerName: string;
  originCoords: Coordinates;
  targetCoords: Coordinates;
  targetPlanetId: string | null;
  targetName: string;
  arrivalAt: number;
  mission: FleetMissionKind;
  totalShips: number;
  isNpc: boolean;
}

export interface OgameClientSnapshot {
  serverTime: number;
  universeSpeed: number;
  player: PlayerEmpireState;
  planets: (PlanetState & { rates: PlanetRates })[];
  activeSystem: {
    galaxy: number;
    system: number;
    slots: GalaxySlotView[];
  };
  fleets: FleetMission[];
  galaxyFleets: FleetMission[];
  incomingFleets: IncomingFleetView[];
  rankings: RankingEntry[];
  npcDossiers: NpcDossierView[];
  protection: NoobProtectionStatus;
  visitorToken?: string;
}
