import "@babylonjs/core/Physics/v2/physicsEngineComponent";
import { expect, it } from "vitest";
import type { Cell } from "@scenurgy/settlement-pack";
import { Telemetry } from "@scenurgy/telemetry";
import { materializeSite, openFrontierReader } from "../../../apps/client/compute/site";
import { siteOutputBytes } from "../../../apps/client/compute/site/packet";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import {
  frontierContacts,
  prepareFrontierSolids,
} from "../../../apps/client/rendering/site/frontier-contact";
import {
  belongsToSurvey,
  enterSiteGround,
  installSiteGround,
} from "../../../apps/client/rendering/site/native-ground";
import { transport } from "../assets/site-transport";
import { native } from "../physics/static-contact-scene";
import { pavedFront } from "../settlement/site-footpath";
import { northLease, pageLimit } from "./north-lease";
import { northMotion } from "./north-motion";
import { openTrade } from "./spring-trade-world";
import { tradeKit, springGrant } from "./spring-trade";
import { springRoute } from "./spring-trade-route";
import { inspectExit } from "./spring-trade-exit";
import { checkLiveBanks } from "./spring-trade-banks";

const key = (p: Cell) => p.join(":");

it("takes one cold walker over the named deck to the commissioned tributary and back to the survey", async () => {
  const signal = new AbortController().signal;
  const trade = await openTrade(true, signal);
  const trip = springRoute(trade);
  const { at, root, field, receiver, request, cold, saved } = trade;
  const { plan } = field;
  expect(plan).not.toBe(trade.plan);
  expect(plan).toEqual(trade.plan);
  expect(Object.isFrozen(plan)).toBe(true);
  const head = cold.read();
  const current = () => !signal.aborted && cold.read() === head;
  const t = new Telemetry("test.spring.native", false),
    span = t.start("spring.travel"),
    trace = t.inject(span);
  const client = transport(t, await tradeKit(springGrant(true), true));
  let dispatches = 0,
    ok = false;
  try {
    const mesh = await materializeSite(
      client.pool,
      request,
      plan,
      t,
      trace,
      signal,
      "near",
      root.catalog,
      receiver,
    );
    const surfaces = await readSiteSurfaces(mesh, plan, signal);
    if (!surfaces) throw Error("Missing retained stock");
    const reader = await openFrontierReader(
      client.pool,
      request,
      field,
      t,
      trace,
      root.catalog,
      {
        maxPageBytes: pageLimit,
        onDispatch: () => {
          dispatches++;
        },
      },
      receiver,
    );
    await native(async (home) => {
      // The immutable projection detaches the command recipe. A walker
      // on the exact same geometry but its *old* identity may not cross.
      const other = await readSiteSurfaces(mesh, trade.plan, signal);
      if (!other) throw Error("Missing original receipt");
      const wrong = await installSiteGround(home, trade.plan, other, signal);
      if (!wrong) throw Error("No real foreign lease");
      try {
        expect(belongsToSurvey(wrong, trade.plan, mesh)).toBe(true);
        expect(belongsToSurvey(wrong, plan, mesh)).toBe(false);
        await native(async (scene, physics) => {
          const base = await prepareFrontierSolids(scene, field, mesh, signal);
          try {
            expect(() => frontierContacts(scene, field, base, current, wrong)).toThrow(
              "Foreign survey walker",
            );
            expect(physics.getBodies()).toHaveLength(0);
          } finally {
            base.dispose();
          }
        });
      } finally {
        wrong.dispose();
      }
      const local = await installSiteGround(home, plan, surfaces, signal);
      if (!local) throw Error("No local player");
      try {
        expect(belongsToSurvey(local, plan, mesh)).toBe(true);
        expect(belongsToSurvey(local, trade.plan, mesh)).toBe(false);
        const start = enterSiteGround(plan, local);
        if (!start) throw Error("No supported natural spawn");
        const station = (x: number) => Math.round(x / plan.cellSize + plan.size / 2 - 0.5);
        const spawn: Cell = [station(start.pose.centre[0]), station(start.pose.centre[2])];
        // Rotate a round trip around the actual spawn. Never move the
        // initial pose to fit the claimed route or the desired camera.
        const cycle = [...trip.way, ...trip.way.slice(1, -1).reverse()];
        const j = cycle.map(key).indexOf(key(spawn));
        if (j < 0) throw Error("Spawn off licensed walk: " + key(spawn));
        const way = [...cycle.slice(j), ...cycle.slice(0, j + 1)];
        const motion = northMotion(field);
        const visits = { lodge: 0, market: 0, deck: 0, light: 0, water: 0 };
        await native(async (scene, physics) => {
          const lease = await northLease(scene, field, mesh, local, current, reader, signal);
          try {
            for (const [i, here] of way.entries()) {
              const active = await lease.open(here);
              motion.check(active, here);
              if (i > 0) {
                for (const [door, id] of [
                  [trip.a, "lodge"],
                  [trip.b, "market"],
                ] as const)
                  if (key(door) === key(here)) {
                    motion.visit(active, here, pavedFront(mesh, id), "site:" + id, (p) => {
                      expect(surfaces.inspect(p, [0, -1, 0], 1.4)).toMatchObject({
                        owner: id,
                        part: "frontage.walk",
                      });
                    });
                    visits[id]++;
                  }
                const pose = motion.here(active);
                if (key(here) === key(trip.deck)) {
                  const hit = surfaces.inspect(pose.centre, [0, -1, 0], 1.5);
                  expect(hit?.owner).toBeNull();
                  expect(["bridge-deck", "deck-plank"]).toContain(hit?.part);
                  visits.deck++;
                }
                if (key(here) === key(at(26, 7))) {
                  const [u, v] = at(1, 0);
                  expect(
                    surfaces.inspect(pose.centre, [u, 0, v], plan.cellSize + 0.1),
                  ).toMatchObject({ owner: "lamp", part: "shaft" });
                  visits.light++;
                }
                if (key(here) === trip.way.at(-1)?.join(":")) {
                  const water = await checkLiveBanks(trade, scene, active, lease, signal);
                  expect(active.centre).toEqual([-2, 3]);
                  expect(water).toMatchObject({ wet: 8, dry: 9, pages: 3 });
                  expect(water.peak).toBeLessThan(0.004);
                  visits.water++;
                }
              }
              const next = way[i + 1];
              if (next) motion.road(active, here, next);
            }
            // Observations from the frozen command, never spawn/route inputs.
            expect(spawn).toEqual([14, 9]);
            expect(way).toHaveLength(137);
            expect(lease.evidence).toEqual({
              rebases: 22,
              rebuilt: 77,
              retired: 110,
              requests: 135,
            });
            expect(visits).toEqual({ lodge: 1, market: 2, deck: 2, light: 2, water: 1 });
            expect(lease.evidence.rebuilt).toBeGreaterThan(0);
            // Explicit linked installations do not populate the global
            // worker cache. Each miss has to re-prove the same source.
            expect(dispatches).toBeGreaterThan(lease.evidence.requests);
            expect(lease.contacts.ready?.ground.current().tick).toBe(motion.ticks);
            expect(motion.ticks).toBe(5678);
            const next = way[1];
            if (!next) throw Error("Missing departure");
            const exit = inspectExit(motion, lease, local, spawn, next);
            expect(exit).toMatchObject({ n: 40, signed: 5718, prior: 0, local: 40 });
            expect(exit.d).toBeCloseTo(plan.cellSize, 7);
            expect(physics.getBodies()).toHaveLength(0);
          } finally {
            lease.dispose();
          }
        });
      } finally {
        local.dispose();
      }
    });
    expect(client.detached()).toBe(true);
    expect(client.packets.every((n) => n <= siteOutputBytes)).toBe(true);
    expect(cold.captureRootCheckpoint()).toEqual(saved);
    ok = true;
  } finally {
    client.pool.dispose();
    t.finish(span, ok ? "ok" : "error");
  }
}, 120000);
