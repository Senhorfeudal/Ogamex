import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { OgameUniverseStore } from "../src/ogame_universe.ts";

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

    const res = store.dispatchFleet(
      player.id,
      planet.id,
      ABANDONED_TARGET,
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

    const res = store.dispatchFleet(
      player.id,
      planet.id,
      ABANDONED_TARGET,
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

    const withoutProbe = store.dispatchFleet(
      player.id,
      planet.id,
      ABANDONED_TARGET,
      "espionage",
      { light_fighter: 1 },
      { metal: 0, crystal: 0, deuterium: 0 },
      100,
    );
    assert.equal(withoutProbe.ok, false);

    const withProbe = store.dispatchFleet(
      player.id,
      planet.id,
      ABANDONED_TARGET,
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
