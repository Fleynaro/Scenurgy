import "@babylonjs/core/Physics/v2/physicsEngineComponent";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { PhysicsBody } from "@babylonjs/core/Physics/v2/physicsBody";
import { expect, it, vi } from "vitest";
import type { Cell } from "@scenurgy/settlement-pack";
import { createSolidRayQuery } from "../../../apps/client/physics/physical-ray";
import {
  frontierContacts,
  type FrontierReady,
} from "../../../apps/client/rendering/site/frontier-contact";
import { siteWalker, type SiteGround } from "../../../apps/client/rendering/site/native-ground";
import { native } from "../physics/static-contact-scene";
import { read } from "./frontier-road-source";
import { withFramePages } from "./road-frame-pages";
import { roadHost } from "./road-stage-fixture";

const cases = [
  { seed: 70234381, yaw: 1, alternate: true, failure: "rollback" },
  { seed: 543906931, yaw: 2, alternate: false, failure: "retirement" },
] as const;

/** @param actor - Real survey or carried traveller. @param axes - Measured
 * mouth direction. @param steps - Number of ordinary input ticks. */
function walk(actor: SiteGround, axes: Cell, steps: number) {
  for (let k = 0; k < steps; k++) {
    actor.advance();
    const result = actor.controller.step(actor.current(), axes);
    if (result.kind !== "Moved") throw Error("Blocked before the measured crossing");
  }
}

it.each(cases)(
  "keeps an isolated road prospect unselected, including interrupted $failure, yaw $yaw",
  async (sample) => {
    const host = await roadHost(sample, true);
    const { anchor, group } = host;
    const { field, cell } = anchor;
    try {
      const original = await read(host.journal, sample, 0.125, host.kit);
      const out = original.mouth.out,
        [dx, dz] = out;
      const [x, , z] = original.at(0, 0.125, 0);
      const next: Cell = [cell[0] - dz, cell[1] + dx];
      await native((scene) =>
        withFramePages(host, scene, async (store, physics) => {
          const { local, regional, base, origin } = store;
          const start = local.controller.snapshot();
          if (!start) throw Error("Missing finite survey");
          const steps = Math.round(
            ((x + origin[0] - start.centre[0]) * dx + (z + origin[1] - start.centre[2]) * dz) /
              siteWalker.stepMetres,
          );
          walk(local, out, steps - 60);
          const first = (await store.window(cell)).map((p) => p.solids);
          const incoming = (await store.window(next)).map((p) => p.solids);
          const owner = frontierContacts(
            regional,
            field,
            base,
            () => !host.owner.signal.aborted,
            local,
            anchor,
          );
          const { paired } = owner;
          if (!paired) throw Error("Missing paired contact owner");
          const plugin = physics.getPhysicsPlugin();
          try {
            const initial = paired.prepare(cell, first);
            if (!initial) throw Error(owner.rejection);
            expect(owner.ready).toBeUndefined();
            expect(initial.current()).toBe(true);
            expect(initial.discard()).toBe(true);
            expect(physics.getBodies()).toHaveLength(0);
            expect(owner.admit(cell, first)).toBe(true);
            const old = owner.ready;
            if (!old) throw Error("No mounted window");
            expect(old.ground.current().epoch).toBe(initial.pose.epoch);
            walk(old.ground, out, 60);
            const pose = old.ground.controller.snapshot();
            if (!pose) throw Error("Lost crossing");
            expect(pose.support).toBe(group.source.landId);
            const prior = [...physics.getBodies()];
            const inspect = (selected: FrontierReady) => {
              expect(owner.ready).toBe(selected);
              const ground = selected.ground;
              const ray = createSolidRayQuery(
                regional,
                () => ground.current(),
                1,
                siteWalker.endpointError,
              );
              const u = x + origin[0] - selected.origin[0],
                v = z + origin[1] - selected.origin[1];
              for (const [y, id] of [
                [0.125, group.source.landId],
                [6.25, "quarry:terrace"],
              ] as const)
                expect(
                  ray({ ...ground.current(), from: [u, y + 0.04, v], to: [u, y - 0.04, v] }),
                ).toMatchObject({ kind: "Hit", owner: id });
            };
            const intact = () => {
              inspect(old);
              expect(old.ground.current().epoch).toBe(pose.epoch);
              expect(physics.getBodies()).toHaveLength(prior.length);
              expect(prior.every((b, i) => !b.isDisposed && physics.getBodies()[i] === b)).toBe(
                true,
              );
            };
            // Reenter during a real native transform read. Neither a second
            // prepare nor a publication/return may borrow this registration.
            const sync = plugin.syncTransform.bind(plugin);
            let reentered = false;
            const observing = vi.spyOn(plugin, "syncTransform").mockImplementation((body, node) => {
              sync(body, node);
              if (!reentered) {
                reentered = true;
                inspect(old);
                expect(paired.prepare(next, incoming)).toBeUndefined();
                expect(owner.admit(next, incoming)).toBe(false);
                expect(owner.returnToSurvey()).toBe(false);
              }
            });
            const review = paired.prepare(next, incoming);
            observing.mockRestore();
            if (!review) throw Error(owner.rejection);
            expect(reentered).toBe(true);
            expect(review).not.toHaveProperty("ground");
            expect(review).not.toHaveProperty("publish");
            expect(review.current()).toBe(true);
            expect(review.pose).toMatchObject({
              epoch: pose.epoch + 1,
              tick: pose.tick,
              support: pose.support,
            });
            expect(review.roads).toBeGreaterThan(0);
            expect(review.joined).toBeGreaterThan(0);
            expect(physics.getBodies()).toHaveLength(prior.length + review.bodies);
            expect(owner.admit(next, incoming)).toBe(false);
            expect(paired.prepare(cell, first)).toBeUndefined();
            expect(owner.returnToSurvey()).toBe(false);
            inspect(old);
            expect(old.ground.controller.snapshot()).toBe(pose);
            expect(review.discard()).toBe(true);
            intact();

            // Same actor, unchanged coordinates but different input clock.
            const idle = paired.prepare(next, incoming);
            if (!idle) throw Error(owner.rejection);
            expect(review.discard()).toBe(false);
            expect(review.current()).toBe(false);
            expect(idle.current()).toBe(true);
            old.ground.advance();
            expect(old.ground.controller.snapshot()).toBe(pose);
            expect(idle.current()).toBe(false);
            expect(idle.discard()).toBe(false);
            intact();

            // Same input tick as the previous read; even an equal-coordinate
            // successful placement is a new pose, not the original carrier.
            const changed = paired.prepare(next, incoming);
            if (!changed) throw Error(owner.rejection);
            expect(changed.pose.tick).toBe(pose.tick + 1);
            expect(old.ground.controller.adopt(old.ground.current(), pose).kind).toBe("Placed");
            expect(old.ground.controller.snapshot()).not.toBe(pose);
            expect(changed.current()).toBe(false);
            intact();
            const exact = old.ground.controller.snapshot();
            expect(exact).toEqual({ ...pose, tick: pose.tick + 1 });

            // A candidate with complete visual stock but a shifted real
            // backend shape is unacceptable even to nonpublishing preparation.
            const init = plugin.initBody.bind(plugin);
            const misplaced = vi
              .spyOn(plugin, "initBody")
              .mockImplementationOnce((body, motion, p, q) => {
                init(body, motion, p.add(new Vector3(0.25, 0, 0)), q);
              });
            try {
              expect(paired.prepare(next, incoming)).toBeUndefined();
              expect(owner.rejection).toMatch(/native placement/);
            } finally {
              misplaced.mockRestore();
            }
            expect(old.ground.controller.snapshot()).toBe(exact);
            intact();
            expect(paired.quarantine).toBeUndefined();

            // Babylon has already removed its public row at removeBody().
            // Fail on the LAST row of the retiring channel: its public count
            // will be identical to a successful cleanup. Its native body is
            // really still present and must not free this page's shape.
            const rollback = sample.failure === "rollback";
            let lost: PhysicsBody | undefined;
            const registered = new Set(prior);
            const remove = plugin.removeBody.bind(plugin);
            const removal = vi.spyOn(plugin, "removeBody").mockImplementation((body) => {
              if (
                !lost &&
                !physics.getBodies().some((b) => registered.has(b) === registered.has(body))
              ) {
                lost = body;
                throw Error("Backend did not release the last body");
              }
              remove(body);
            });
            const stop = rollback
              ? vi.spyOn(plugin, "syncTransform").mockImplementationOnce(() => {
                  throw Error("Interrupted after provisional registration");
                })
              : undefined;
            try {
              if (rollback) {
                expect(paired.prepare(next, incoming)).toBeUndefined();
                expect(old.ground.controller.snapshot()).toBe(exact);
                intact();
              } else {
                expect(owner.admit(next, incoming)).toBe(true);
                expect(owner.ready).not.toBe(old);
                expect(old.ground.current().covered).toBeUndefined();
                expect(owner.ready?.ground.current().epoch).toBe(review.pose.epoch);
                expect(owner.ready?.ground.controller.snapshot()).toEqual(changed.pose);
                expect(owner.ready).toMatchObject({
                  roads: review.roads,
                  water: review.water,
                  joined: review.joined,
                  bodies: review.bodies,
                });
              }
              if (!lost) throw Error("No interrupted native removal");
              expect(lost.isDisposed).toBe(false);
              expect(physics.getBodies().includes(lost)).toBe(false);
              const selected = owner.ready;
              if (!selected) throw Error("No selected bank");
              expect(physics.getBodies()).toHaveLength(selected.bodies);
              inspect(selected);
              const held = paired.quarantine;
              if (!held) throw Error("Dropped uncertain native charge");
              const inputs = [base, ...(rollback ? incoming : first)];
              expect(held.count).toBe(26);
              expect(held.bytes).toBe(inputs.reduce((n, b) => n + b.bytes, 0));
              expect(inputs.every((b) => held.owns(b))).toBe(true);
              expect((rollback ? first : incoming).filter((b) => held.owns(b))).toHaveLength(20);
              expect(owner.rejection).toMatch(/retirement/);
              expect(paired.prepare(next, incoming)).toBeUndefined();
              expect(owner.admit(cell, first)).toBe(false);
              expect(owner.returnToSurvey()).toBe(false);
              inspect(selected);
            } finally {
              stop?.mockRestore();
              removal.mockRestore();
              // Only the test injector knows that its failure PRECEDED
              // real removal. The owner must never guess and double-dispose.
              lost?.dispose();
            }
          } finally {
            owner.dispose();
          }
        }),
      );
    } finally {
      host.dispose();
    }
  },
  30000,
);
