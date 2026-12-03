import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { OgameUniverseStore } from "../src/ogame_universe.ts";
import { GALAXY_COUNT, SYSTEMS_PER_GALAXY } from "../src/shared/ogame_catalog.ts";
import {
  combatHonorDelta,
  honorTitle,
  isWithinNoobBand,
  noobProtectionStatus,
} from "../src/shared/ogame_protection.ts";

type StoreInternals = { state: any };

function stateOf(store: OgameUniverseStore): any {
  return (store as unknown as StoreInternals).state;
}

function makeStore(): { store: OgameUniverseStore; cleanup: () => void } {
  const persistPath = path.join(
    os.tmpdir(),
    `ogamex-test-${Date.now()}-${Math.random().toString(36).slice(2)}.json`,
  );
  const store = new OgameUniverseStore({ persistPath });
  return {
    store,
    cleanup: () => {
      store.dispose();
      try {
        fs.unlinkSync(persistPath);
      } catch {
        // already removed
      }
    },
  };
}

function homePlanet(store: OgameUniverseStore, playerId: string) {
  const player = store.ensurePlayer(playerId);
  const planet = stateOf(store).planets[player.planetIds[0]];
  assert.ok(planet, "expected a home planet");
  return { player, planet };
}

const ABANDONED_TARGET = { galaxy: 1, system: 1, position: 5 };

function abandonedTarget(store: OgameUniverseStore): {
  planet: any;
  owner: any;
  coords: { galaxy: number; system: number; position: number };
} {
  const state = stateOf(store);
  const planet = Object.values(state.planets).find(
    (p: any) => p.npcTier === "abandoned",
  ) as any;
  assert.ok(planet, "expected a seeded abandoned NPC");
  const owner = state.players[planet.ownerId];
  return { planet, owner, coords: planet.coords };
}

function alignPointsForAttack(store: OgameUniverseStore, player: any, ownerPoints: number): void {
  player.points = ownerPoints;
}

test("combat distributes shots only among living targets", () => {
  const { store, cleanup } = makeStore();
  try {
    const { player } = homePlanet(store, "attacker_living");
    const target = { ships: { light_fighter: 2 }, defenses: {} };
    // Combat simulation is private; the regression test drives it directly.
    const result = (store as any).runOgameCombat(
      { light_fighter: 50 },
      player.techs,
      target,
      {},
    );

    assert.equal(result.outcome, "attacker_win");
    assert.equal(result.rounds[0].defenderRemainingCount, 0);
    // 50 shooters must not all count a shot at the two targets once they die.
    assert.ok(
      result.rounds[0].attackerShots < 30,
      `expected living-target shots, got ${result.rounds[0].attackerShots}`,
    );
  } finally {
    cleanup();
  }
});

test("attack on an abandoned NPC resolves, loots and returns", () => {
  const { store, cleanup } = makeStore();
  try {
    const { player, planet } = homePlanet(store, "player_attack");
    planet.ships.light_fighter = 40;
    const target = abandonedTarget(store);
    alignPointsForAttack(store, player, target.owner.points);

    const res = store.dispatchFleet(
      player.id,
      planet.id,
      target.coords,
      "attack",
      { light_fighter: 40 },
      { metal: 0, crystal: 0, deuterium: 0 },
      100,
    );
    assert.equal(res.ok, true);
    if (!res.ok) return;

    store.advanceUniverse(res.fleet.arrivalAt + 1);

    const report = player.reports.find((r) => r.kind === "combat");
    assert.ok(report, "expected a combat report");
    assert.equal(report.outcome, "attacker_win");
    const loot = report.loot ?? { metal: 0, crystal: 0, deuterium: 0 };
    assert.ok(loot.metal + loot.crystal + loot.deuterium > 0, "expected loot");
    const travelling = stateOf(store).fleets.find((f: { id: string }) => f.id === res.fleet.id);
    assert.equal(travelling?.phase, "returning");
  } finally {
    cleanup();
  }
});

test("recall cannot dodge an arrival that is already due", () => {
  const { store, cleanup } = makeStore();
  try {
    const { player, planet } = homePlanet(store, "player_recall");
    planet.ships.light_fighter = 10;
    const target = abandonedTarget(store);
    alignPointsForAttack(store, player, target.owner.points);

    const res = store.dispatchFleet(
      player.id,
      planet.id,
      target.coords,
      "attack",
      { light_fighter: 10 },
      { metal: 0, crystal: 0, deuterium: 0 },
      100,
    );
    assert.equal(res.ok, true);
    if (!res.ok) return;

    // Simulate the fleet arriving between two simulation ticks.
    res.fleet.arrivalAt = Date.now() - 1_000;

    const recall = store.recallFleet(player.id, res.fleet.id);
    assert.equal(recall.ok, false, "recall must fail after the arrival resolves");
    assert.ok(
      player.reports.some((r) => r.kind === "combat"),
      "combat should resolve before the recall is evaluated",
    );
  } finally {
    cleanup();
  }
});

test("espionage requires at least one probe", () => {
  const { store, cleanup } = makeStore();
  try {
    const { player, planet } = homePlanet(store, "player_spy");
    planet.ships.light_fighter = 1;
    planet.ships.espionage_probe = 1;
    const target = abandonedTarget(store);

    const withoutProbe = store.dispatchFleet(
      player.id,
      planet.id,
      target.coords,
      "espionage",
      { light_fighter: 1 },
      { metal: 0, crystal: 0, deuterium: 0 },
      100,
    );
    assert.equal(withoutProbe.ok, false);

    const withProbe = store.dispatchFleet(
      player.id,
      planet.id,
      target.coords,
      "espionage",
      { espionage_probe: 1 },
      { metal: 0, crystal: 0, deuterium: 0 },
      100,
    );
    assert.equal(withProbe.ok, true);
  } finally {
    cleanup();
  }
});

test("other players' galaxy fleets do not leak cargo or composition", () => {
  const { store, cleanup } = makeStore();
  try {
    const { player: viewer } = homePlanet(store, "player_viewer");
    const { player: enemy, planet: enemyHome } = homePlanet(store, "player_enemy");
    enemyHome.ships.light_fighter = 25;
    enemyHome.ships.small_cargo = 10;
    enemyHome.resources = { metal: 100_000, crystal: 100_000, deuterium: 100_000 };

    const res = store.dispatchFleet(
      enemy.id,
      enemyHome.id,
      ABANDONED_TARGET,
      "transport",
      { light_fighter: 25, small_cargo: 10 },
      { metal: 1000, crystal: 500, deuterium: 0 },
      100,
    );
    assert.equal(res.ok, true);

    const snapshot = store.getSnapshot(viewer.id, 1);
    const visible = snapshot.galaxyFleets.find((f) => f.ownerId === enemy.id);
    assert.ok(visible, "expected the enemy fleet in the galaxy view");

    const totalShips = Object.values(visible.ships).reduce((sum, n) => sum + (n ?? 0), 0);
    assert.equal(totalShips, 1, "only a single lead ship should be visible");
    assert.deepEqual(visible.cargo, { metal: 0, crystal: 0, deuterium: 0 });
    assert.equal(visible.fuelUsed, 0);
  } finally {
    cleanup();
  }
});

test("shipyard jobs run in order and catch up after time skips", () => {
  const { store, cleanup } = makeStore();
  try {
    const { player, planet } = homePlanet(store, "player_yard");
    planet.buildings.shipyard = 10;
    planet.resources = { metal: 10_000_000, crystal: 10_000_000, deuterium: 10_000_000 };
    player.techs.combustion_drive = 1;

    const first = store.buildShipyardUnit(player.id, planet.id, "ship", "light_fighter", 1);
    assert.equal(first.ok, true);
    const job1 = planet.shipyardQueue[0];

    const second = store.buildShipyardUnit(player.id, planet.id, "ship", "light_fighter", 1);
    assert.equal(second.ok, true);
    const job2 = planet.shipyardQueue[1];

    assert.equal(
      job2.nextUnitAt,
      job1.nextUnitAt + job1.unitDurationMs,
      "second job must start when the first one finishes",
    );

    // Jump past both completions in a single tick (offline/server-busy catch-up).
    store.advanceUniverse(job2.nextUnitAt + 1);

    assert.equal(planet.ships.light_fighter, 2);
    assert.equal(planet.shipyardQueue.length, 0);
  } finally {
    cleanup();
  }
});

test("universe speed only accepts supported values", () => {
  const { store, cleanup } = makeStore();
  try {
    const player = store.ensurePlayer("player_speed");

    assert.equal(store.setUniverseSpeed(300).speed, 300);
    assert.equal(store.getSnapshot(player.id).universeSpeed, 300);

    assert.equal(store.setUniverseSpeed(999).speed, 60);
    assert.equal(store.setUniverseSpeed(Number.NaN).speed, 60);
    assert.equal(store.setUniverseSpeed(0).speed, 60);
  } finally {
    cleanup();
  }
});

test("seed creates 3 galaxies with 40 NPCs and a full ranking", () => {
  const { store, cleanup } = makeStore();
  try {
    const player = store.ensurePlayer("player_seed");
    const state = stateOf(store);
    const npcs = Object.values(state.players).filter((p: any) => p.isNpc) as any[];

    assert.equal(npcs.length, 40);
    assert.equal(npcs.filter((p) => p.id.includes("abandoned")).length, 14);
    assert.equal(npcs.filter((p) => p.id.includes("pirate")).length, 13);
    assert.equal(npcs.filter((p) => p.id.includes("imperial")).length, 13);
    assert.equal(GALAXY_COUNT, 3);
    assert.ok(SYSTEMS_PER_GALAXY >= 99);

    const snapshot = store.getSnapshot(player.id, 1, 3);
    assert.equal(snapshot.activeSystem.galaxy, 3);
    assert.equal(snapshot.activeSystem.slots.length, 15);
    assert.ok(snapshot.rankings.length >= 41);
    assert.ok(snapshot.rankings.some((entry) => entry.id === player.id));
    assert.ok(snapshot.rankings.some((entry) => entry.isNpc && entry.points > 0));
  } finally {
    cleanup();
  }
});

test("noob protection blocks farming far outside the point band", () => {
  const { store, cleanup } = makeStore();
  try {
    const { player: small, planet: smallHome } = homePlanet(store, "player_small");
    const { player: big, planet: bigHome } = homePlanet(store, "player_big");
    smallHome.ships.light_fighter = 5;
    small.points = 100;
    big.points = 1_000_000;

    const blocked = store.dispatchFleet(
      small.id,
      smallHome.id,
      bigHome.coords,
      "attack",
      { light_fighter: 5 },
      { metal: 0, crystal: 0, deuterium: 0 },
      100,
    );
    assert.equal(blocked.ok, false);
    if (!blocked.ok) assert.match(blocked.error, /Noob Protection/);

    small.points = 1_000;
    big.points = 4_000;
    const allowed = store.dispatchFleet(
      small.id,
      smallHome.id,
      bigHome.coords,
      "attack",
      { light_fighter: 5 },
      { metal: 0, crystal: 0, deuterium: 0 },
      100,
    );
    assert.equal(allowed.ok, true);
  } finally {
    cleanup();
  }
});

test("bashing limit blocks the seventh attack on the same planet in 24h", () => {
  const { store, cleanup } = makeStore();
  try {
    const { player: attacker, planet: attackerHome } = homePlanet(store, "player_bash_a");
    const { player: defender, planet: defenderHome } = homePlanet(store, "player_bash_b");
    attackerHome.ships.light_fighter = 5;
    attacker.points = 1_000;
    defender.points = 4_000;

    const state = stateOf(store);
    const now = Date.now();
    state.attackLog = Array.from({ length: 6 }, () => ({
      attackerId: attacker.id,
      targetPlanetId: defenderHome.id,
      at: now,
    }));

    const res = store.dispatchFleet(
      attacker.id,
      attackerHome.id,
      defenderHome.coords,
      "attack",
      { light_fighter: 5 },
      { metal: 0, crystal: 0, deuterium: 0 },
      100,
    );
    assert.equal(res.ok, false);
    if (!res.ok) assert.match(res.error, /bashing/i);
  } finally {
    cleanup();
  }
});

test("noob protection and honor use the official 1:5 / 1:10 bands", () => {
  assert.equal(isWithinNoobBand(1_000, 5_000), true);
  assert.equal(isWithinNoobBand(1_000, 5_001), false);
  assert.equal(isWithinNoobBand(5_000, 1_000), true);

  assert.equal(noobProtectionStatus(100).factor, 5);
  assert.equal(noobProtectionStatus(50_000).factor, 5);
  assert.equal(noobProtectionStatus(50_001).factor, 10);
  assert.equal(noobProtectionStatus(500_000).factor, 10);
  assert.equal(noobProtectionStatus(500_001).active, false);

  assert.equal(honorTitle(15_000), "Grande Imperador");
  assert.equal(honorTitle(-20_000), "Rei Bandido");

  const goodAttack = combatHonorDelta({
    role: "attacker",
    outcome: "attacker_win",
    attackerPoints: 1_000,
    defenderPoints: 1_000,
    destroyedValue: 1_000_000,
  });
  assert.ok(goodAttack > 0);

  const farm = combatHonorDelta({
    role: "attacker",
    outcome: "attacker_win",
    attackerPoints: 10_000,
    defenderPoints: 100,
    destroyedValue: 1_000_000,
  });
  assert.ok(farm < 0);

  const defense = combatHonorDelta({
    role: "defender",
    outcome: "defender_win",
    attackerPoints: 1_000,
    defenderPoints: 1_000,
    destroyedValue: 1_000_000,
  });
  assert.ok(defense > 0);
  const defenseLoss = combatHonorDelta({
    role: "defender",
    outcome: "attacker_win",
    attackerPoints: 1_000,
    defenderPoints: 1_000,
    destroyedValue: 1_000_000,
  });
  assert.equal(defenseLoss, 0);
});

test("NPC attack creates an inbound fleet and an alert report", () => {
  const { store, cleanup } = makeStore();
  try {
    const human = store.ensurePlayer("player_npc_alert");
    const state = stateOf(store);
    const humanPlanet = state.planets[human.planetIds[0]];
    const pirate = (Object.values(state.players) as any[]).find(
      (p) => p.isNpc && p.id.includes("pirate"),
    );
    assert.ok(pirate);

    human.points = pirate.points;
    pirate.npcNextAttackAt = 0;
    const launched = (store as any).launchNpcAttack(
      pirate,
      humanPlanet,
      human,
      Date.now(),
    );
    assert.equal(launched, true);

    const fleet = state.fleets.find(
      (f: any) => f.ownerId === pirate.id && f.targetPlanetId === humanPlanet.id,
    );
    assert.ok(fleet, "expected an inbound NPC fleet");
    assert.equal(fleet.phase, "outbound");
    assert.ok(human.reports.some((r: any) => r.kind === "alert"));
  } finally {
    cleanup();
  }
});
