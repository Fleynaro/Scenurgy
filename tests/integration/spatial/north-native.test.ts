import "@babylonjs/core/Physics/v2/physicsEngineComponent";
import { expect, it } from "vitest";
import { Telemetry } from "@scenurgy/telemetry";
import type { Cell } from "@scenurgy/settlement-pack";
import { materializeSite, openFrontierReader } from "../../../apps/client/compute/site";
import { siteOutputBytes } from "../../../apps/client/compute/site/packet";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import {
  enterSiteGround,
  installSiteGround,
} from "../../../apps/client/rendering/site/native-ground";
import { transport } from "../assets/site-transport";
import { native } from "../physics/static-contact-scene";
import { openNorth } from "./north-world";
import { northRoot as root } from "./north-switchback";
import { northLease, pageLimit } from "./north-lease";
import { northMotion } from "./north-motion";
import { northVisits } from "./north-visits";
import { selectSeam, refuseNorthCut } from "./north-seam";

const signal = new AbortController().signal;
const key = (at: Cell) => at.join(":");
const edge = (a: Cell, b: Cell) => key(a) + ">" + key(b);

it("carries one cold player around both signed routes, past a shop and over the deck into the cavern and back", async () => {
  const { request, plan, field, trip, restored, checkpoint } = await openNorth(signal);
  const head = restored.read();
  const current = () => !signal.aborted && restored.read() === head;
  const telemetry = new Telemetry("test.north.cross", false),
    span = telemetry.start("test.north.travel"),
    trace = telemetry.inject(span);
  const cold = transport(telemetry);
  let ok = false,
    dispatches = 0;
  try {
    const mesh = await materializeSite(
      cold.pool,
      request,
      plan,
      telemetry,
      trace,
      signal,
      "near",
      root.catalog,
    );
    const surfaces = await readSiteSurfaces(mesh, plan, signal);
    if (!surfaces) throw Error("No survey surfaces");
    const reader = await openFrontierReader(
      cold.pool,
      request,
      field,
      telemetry,
      trace,
      root.catalog,
      {
        maxPageBytes: pageLimit,
        onDispatch: () => {
          dispatches++;
        },
      },
    );
    await native(async (home) => {
      const local = await installSiteGround(home, plan, surfaces, signal);
      if (!local) throw Error("No local player lease");
      try {
        const start = enterSiteGround(plan, local);
        if (!start) throw Error("No supported natural spawn");
        const station = (x: number) => Math.round(x / plan.cellSize + plan.size / 2 - 0.5);
        const spawn: Cell = [station(start.pose.centre[0]), station(start.pose.centre[2])];
        // Reach the remote junction via the old street, not an incidental
        // shortest route. Return by the new arc. Rotate the whole round trip
        // to the normal player spawn, never spawning at a convenient gate.
        const trunk = [...trip.inbound].reverse().concat([...trip.direct].reverse().slice(1));
        expect(trunk.length).toBe(trip.outbound.length);
        const way = [...trunk, ...trip.path.slice(trip.outbound.length)];
        const cycle = [...way, ...way.slice(1, -1).reverse()];
        const i = cycle.map(key).lastIndexOf(key(spawn));
        if (i < 0) throw Error("Actual actor starts off the licensed roads: " + key(spawn));
        const journey = [...cycle.slice(i), ...cycle.slice(0, i + 1)];
        expect(journey).toHaveLength(309);
        const seam = selectSeam(trip.branch);
        const traversed = new Set<string>();
        let passes = 0;
        const motion = northMotion(field);
        await native(async (scene, physics) => {
          const lease = await northLease(scene, field, mesh, local, current, reader, signal);
          try {
            const { visit, visits } = northVisits(
              scene,
              field,
              trip,
              lease,
              motion,
              mesh,
              surfaces,
              signal,
            );
            for (const [j, at] of journey.entries()) {
              const active = await lease.open(at);
              motion.check(active, at);
              if (j > 0) await visit(at, active);
              const next = journey[j + 1];
              if (!next) break;
              const atSeam = seam(at, next);
              if (atSeam) passes++;
              if (atSeam && passes === 2) {
                await refuseNorthCut(scene, field, lease, at, next, trip.direct, signal);
                expect(restored.captureRootCheckpoint()).toEqual(checkpoint);
              }
              motion.road(active, at, next);
              traversed.add(edge(at, next));
            }
            expect(passes).toBe(2);
            for (const route of [trip.branch, trip.direct])
              for (const [j, a] of route.entries()) {
                const b = route[j + 1];
                if (b) expect(traversed.has(edge(a, b)) && traversed.has(edge(b, a))).toBe(true);
              }
            expect(visits).toEqual({ house: 2, light: 2, shop: 2, deck: 2, cavern: 1 });
            expect(lease.evidence.rebuilt).toBeGreaterThan(0);
            expect(dispatches).toBeLessThan(lease.evidence.requests);
            expect(lease.contacts.ready?.ground.current().tick).toBe(motion.ticks);
            expect(lease.contacts.returnToSurvey()).toBe(true);
            expect(physics.getBodies()).toHaveLength(0);
            const end = local.controller.snapshot();
            expect(end?.support).toBe(start.pose.support);
            for (const axis of [0, 2] as const)
              expect(end?.centre[axis]).toBeCloseTo(start.pose.centre[axis], 7);
            // Observed regressions, not a spawn instruction or a time budget.
            expect(spawn).toEqual([22, 17]);
            expect(motion.ticks).toBe(14596);
            expect(lease.evidence).toEqual({
              rebases: 40,
              rebuilt: 137,
              retired: 200,
              requests: 225,
            });
          } finally {
            lease.dispose();
          }
        });
      } finally {
        local.dispose();
      }
    });
    expect(cold.detached()).toBe(true);
    expect(cold.packets.every((n) => n <= siteOutputBytes)).toBe(true);
    expect(restored.captureRootCheckpoint()).toEqual(checkpoint);
    ok = true;
  } finally {
    cold.pool.dispose();
    telemetry.finish(span, ok ? "ok" : "error");
  }
}, 120000);
