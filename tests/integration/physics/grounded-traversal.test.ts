import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import type { Vec3 } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import {
  installedTerrainPortals,
  restoreTerrainPortal,
  terrainPortalDraft,
  terrainPortalGeneration,
} from "@scenurgy/world-host/terrain-portals";
import { describe, expect, it } from "vitest";
import { createGroundedTraversal } from "../../../apps/client/physics/traversal";
import type { TraversalProfile } from "../../../apps/client/physics/traversal";
import { withNativeContacts } from "./native-contact-chamber";
import type { IndexedContact } from "./native-contact-chamber";

const actor: TraversalProfile = {
  radius: 0.35,
  height: 1.8,
  stepMetres: 0.125,
  maxGrade: 1 / 8,
  skinMetres: 0.02,
  groundSearchMetres: 0.25,
  endpointError: 1e-5,
};
const frame = parseDurableId("tests:ground-frame", ""),
  owner = parseDurableId("tests:support", "");
const cover = { min: [-6, -2, -6], max: [14, 8, 14] } as const;
const probe = { ...actor, maxDistance: 12 };
const signal = new AbortController().signal;

type Rect = readonly [number, number, number, number];
/** Actual upward-facing support triangles: a narrow gap, grade or ledge is in the native
 * geometry itself, independent of the controller's step/slope/support calculations. */
function floor(rect: Rect, height: (x: number) => number): IndexedContact {
  const [x0, z0, x1, z1] = rect;
  return {
    positions: new Float32Array([
      x0,
      height(x0),
      z0,
      x0,
      height(x0),
      z1,
      x1,
      height(x1),
      z1,
      x1,
      height(x1),
      z0,
    ]),
    indices: new Uint16Array([0, 1, 2, 0, 2, 3]),
  };
}

describe("grounded traversal in the actual static Havok snapshot", () => {
  it.each([
    {
      demand: { from: [2, 9.5] as const, to: [10, 9.5] as const, widthM: 3, headroomM: 3 },
      direction: [1, 0] as const,
    },
    {
      demand: { from: [9, 2] as const, to: [9, 11] as const, widthM: 2, headroomM: 2 },
      direction: [0, 1] as const,
    },
  ])(
    "walks a recovered aperture, stops before its solid backing, resets and walks back: $direction",
    async ({ demand, direction }) => {
      const { catalog } = await installedTerrainPortals();
      const genesis = {
        world: parseDurableId("tests:native-walker", ""),
        timeline: parseDurableId("tests:root", ""),
        catalog,
        seed: parseWorldSeed(41007),
        revision: 0,
        nextSequence: 1,
        writerEpoch: 1,
      };
      const journal = new WorldJournal(genesis);
      const operation = await terrainPortalGeneration(journal);
      expect(
        await operation.handle(canonicalJson(terrainPortalDraft(journal.head(), demand)), signal),
      ).toMatchObject({ kind: "Committed" });
      const cold = WorldJournal.recover(genesis, {
        head: journal.head(),
        batches: journal.batches(undefined, 2),
        receipts: journal.commandReceipts(undefined, 2),
      });
      const real = await restoreTerrainPortal(cold, signal);
      if (!real) throw Error("Missing restored terrain contact");
      const k = direction[0] === 1 ? 0 : 2;
      await withNativeContacts(
        {
          frame: real.frame,
          covered: { min: [0, -2, 0], max: [12, 7, 12] },
          bodies: [{ owner: real.owner, contact: real.mesh.collision }],
          profile: probe,
        },
        (_independent, { scene, domain }) => {
          const walker = createGroundedTraversal(scene, () => domain, actor);
          const from: Vec3 = [
            demand.from[0] + direction[0] * 0.5,
            real.metrics.floorMm / 1000 + 1,
            demand.from[1] + direction[1] * 0.5,
          ];
          try {
            expect(walker.reset(domain, from)).toMatchObject({
              kind: "Placed",
              pose: { support: real.owner },
            });
            for (let step = 0; step < 48; step++)
              expect(walker.step(domain, direction).kind).toBe("Moved");
            const inside = walker.snapshot();
            if (!inside) throw Error("Expected accepted interior centre");
            expect(inside.centre[k]).toBeCloseTo(8.5, 4);
            expect(inside.centre[1]).toBeCloseTo(real.metrics.floorMm / 1000 + 0.92, 4);
            // There is no key/magic name for a wall. Further user input meets the actual slab in
            // either orientation, despite the commanded direction staying valid and unbounded in time.
            let hits = 0;
            for (let more = 0; more < 32; more++) {
              const before = walker.snapshot(),
                advance = walker.step(domain, direction);
              if (advance.kind === "Blocked") {
                expect(advance).toMatchObject({ reason: "obstacle", owner: real.owner });
                expect(walker.snapshot()).toBe(before);
                hits++;
              }
            }
            expect(hits).toBeGreaterThan(0);
            const axisEnd = k === 0 ? demand.to[0] : demand.to[1];
            expect(walker.snapshot()?.centre[k]).toBeLessThanOrEqual(axisEnd - actor.radius + 1e-4);
            // A cold player controller is a new lease. It may not trust an old support ID or
            // native epoch, nor does repositioning it mutate/resubmit the saved World.
            const resumed = createGroundedTraversal(scene, () => domain, actor);
            try {
              expect(resumed.restore(domain, inside)).toEqual({ kind: "Placed", pose: inside });
              for (let step = 0; step < 48; step++)
                expect(resumed.step(domain, [-direction[0], -direction[1]]).kind).toBe("Moved");
              expect(resumed.snapshot()?.centre[k]).toBeCloseTo(from[k], 4);
            } finally {
              resumed.dispose();
            }
            expect(cold.head().commandCursor).toBe(1);
          } finally {
            walker.dispose();
          }
        },
      );
    },
  );

  it("holds on an unsupported edge or a discontinuous riser and does not commit even a good first half", async () => {
    const other = parseDurableId("tests:ledge", "");
    // The starting foot ends at x=.15, so the next step from .0625 has a supported midpoint
    // and an unsupported endpoint. The visually plausible destination beyond the gap is irrelevant.
    const beds = [
      { owner, contact: floor([-3, -3, 0.15, 3], () => 0) },
      { owner: other, contact: floor([0.5, -3, 3, 3], () => 0.18) },
    ];
    await withNativeContacts(
      { frame, covered: cover, bodies: beds, profile: probe },
      (_, { scene, domain }) => {
        const walker = createGroundedTraversal(scene, () => domain, actor);
        try {
          expect(walker.reset(domain, [0.0625, 1, 1]).kind).toBe("Placed");
          const last = walker.snapshot();
          expect(walker.step(domain, [1, 0])).toEqual({ kind: "Blocked", reason: "unsupported" });
          expect(walker.snapshot()).toBe(last);
          // A legitimate reset onto a separately supported surface is not evidence the gap was walked.
          expect(walker.reset(domain, [1.2, 1.18, 1])).toMatchObject({
            kind: "Placed",
            pose: { support: other },
          });
          const atop = walker.snapshot();
          expect(walker.reset(domain, [0.32, 1, 1])).toEqual({
            kind: "Blocked",
            reason: "unsupported",
          });
          expect(walker.snapshot()).toBe(atop);
        } finally {
          walker.dispose();
        }
      },
    );
    // Even with no horizontal gap an over-height riser is not a shallow ramp simply because
    // its up-facing top and the start are level planes. The slope bound applies to the transition.
    const ledges = [
      { owner, contact: floor([-3, -3, 0.15, 3], () => 0) },
      { owner: other, contact: floor([0.15, -3, 3, 3], () => 0.18) },
    ];
    await withNativeContacts(
      { frame, covered: cover, bodies: ledges, profile: probe },
      (_, { scene, domain }) => {
        const walker = createGroundedTraversal(scene, () => domain, actor);
        try {
          expect(walker.reset(domain, [-0.5, 1, 1]).kind).toBe("Placed");
          for (let i = 0; i < 9; i++) walker.step(domain, [1, 0]);
          // The capsule may hit the ledge's edge even before the foot ray changes floors.
          expect(walker.snapshot()?.centre[0]).toBeLessThan(0.15);
        } finally {
          walker.dispose();
        }
      },
    );
  });

  it("supports an inclined native plane, rejects steep ground, and caps diagonal speed across 120 signed input variants", async () => {
    const slope = 0.08;
    await withNativeContacts(
      {
        frame,
        covered: cover,
        bodies: [{ owner, contact: floor([-4, -4, 5, 5], (x) => slope * x) }],
        profile: probe,
      },
      (_, { scene, domain }) => {
        const walker = createGroundedTraversal(scene, () => domain, actor);
        try {
          // Each direction starts from the same real pose. Distances are independently measured
          // from returned centres, not copied from the controller's direction/normal calculations.
          for (let i = 0; i < 120; i++) {
            expect(walker.reset(domain, [0, 1.05, 0]).kind).toBe("Placed");
            const a = (2 * Math.PI * i) / 120,
              input: readonly [number, number] = [Math.cos(a), Math.sin(a)];
            const moved = walker.step(domain, input);
            expect(moved.kind).toBe("Moved");
            if (moved.kind !== "Moved") throw Error("Expected motion");
            const [x, y, z] = moved.pose.centre;
            expect(Math.hypot(x, z)).toBeCloseTo(actor.stepMetres, 6);
            expect(y - slope * x).toBeCloseTo(
              actor.height / 2 +
                actor.skinMetres +
                actor.radius * (Math.sqrt(1 + slope * slope) - 1),
              4,
            );
          }
          expect(walker.reset(domain, [0, 1.05, 0]).kind).toBe("Placed");
          const diagonal = walker.step(domain, [1, -1]);
          if (diagonal.kind !== "Moved") throw Error("Expected bounded diagonal advance");
          expect(Math.hypot(diagonal.pose.centre[0], diagonal.pose.centre[2])).toBeCloseTo(
            actor.stepMetres,
          );
        } finally {
          walker.dispose();
        }
      },
    );
    await withNativeContacts(
      {
        frame,
        covered: cover,
        bodies: [{ owner, contact: floor([-4, -4, 5, 5], (x) => 0.4 * x) }],
        profile: probe,
      },
      (_, { scene, domain }) => {
        const walker = createGroundedTraversal(scene, () => domain, actor);
        try {
          expect(walker.reset(domain, [0, 1, 0])).toMatchObject({
            kind: "Blocked",
            reason: "grade",
            owner,
          });
        } finally {
          walker.dispose();
        }
      },
    );
  });
  it("keeps the exact last pose across foreign frames, partial residency, unattributed hits, stale native steps and observer failures", async () => {
    await withNativeContacts(
      {
        frame,
        covered: cover,
        bodies: [{ owner, contact: floor([-4, -4, 4, 4], () => 0) }],
        profile: probe,
      },
      (_, { scene, domain }) => {
        let live = domain,
          reads = 0,
          expireAt = Infinity;
        const summaries: unknown[] = [];
        const walker = createGroundedTraversal(
          scene,
          () => {
            // Simulate a coherent host replacement between two sub-queries of the same input.
            // It must roll back a ready first half rather than publishing a mixed-epoch pose.
            if (++reads === expireAt) live = { ...live, epoch: live.epoch + 1 };
            return live;
          },
          actor,
          {
            finish(outcome, reason, counts) {
              summaries.push({ outcome, reason, counts });
              throw Error("Exporter unavailable");
            },
          },
        );
        try {
          expect(walker.step(domain, [1, 0])).toEqual({ kind: "Incomplete", reason: "unplaced" });
          expect(walker.reset(domain, [-1, 1, 0]).kind).toBe("Placed");
          const old = walker.snapshot();
          if (!old) throw Error("Expected real supported start");
          expect(Object.isFrozen(old)).toBe(true);
          expect(Object.isFrozen(old.centre)).toBe(true);
          expect(walker.step(domain, [0, 0])).toEqual({ kind: "Idle", pose: old });
          // Both the input and the entire volume swept by the capsule must still fit,
          // even if the centreline ray itself can read the floor.
          live = { ...domain, covered: { min: [-1.1, -2, -2], max: [4, 5, 4] } };
          expect(walker.step(domain, [1, 0])).toEqual({ kind: "Incomplete", reason: "coverage" });
          live = { ...domain, owners: new Map() };
          expect(walker.step(domain, [1, 0])).toEqual({
            kind: "Incomplete",
            reason: "attribution",
          });
          live = domain;
          expect(
            walker.restore(domain, {
              frame: parseDurableId("tests:foreign", ""),
              centre: old.centre,
            }),
          ).toEqual({ kind: "Incomplete", reason: "stale" });
          expect(walker.reset(domain, [-1, 0.8, 0])).toEqual({
            kind: "Blocked",
            reason: "transition",
          });
          expect(() => walker.step(domain, [1, NaN])).toThrow(/axes/);
          expect(walker.snapshot()).toBe(old);
          reads = 0;
          expireAt = 6;
          expect(walker.step(domain, [1, 0])).toEqual({ kind: "Incomplete", reason: "stale" });
          expect(walker.snapshot()).toBe(old);
          // A fresh caller stamp alone cannot launder a pose into the replaced collision epoch.
          expect(walker.step(live, [1, 0])).toEqual({ kind: "Incomplete", reason: "stale" });
          expect(walker.restore(live, old)).toMatchObject({ kind: "Placed", pose: { epoch: 2 } });
          expect(walker.step(live, [1, 0]).kind).toBe("Moved");
          const fresh = walker.snapshot();
          live = { ...live, tick: live.tick + 1 };
          expect(walker.step({ ...live, tick: 1 }, [1, 0])).toEqual({
            kind: "Incomplete",
            reason: "stale",
          });
          expect(walker.step(live, [Number.MIN_VALUE, 0])).toEqual({
            kind: "Incomplete",
            reason: "precision",
          });
          expect(walker.snapshot()).toBe(fresh);
          expect(summaries).toEqual([]);
        } finally {
          walker.dispose();
          walker.dispose();
        }
        expect(walker.snapshot()).toBeUndefined();
        expect(() => walker.step(live, [1, 0])).toThrow(/Released/);
        expect(summaries).toEqual([
          {
            outcome: "ok",
            reason: "disposed",
            counts: {
              "physics.traversal.moves": 1,
              "physics.traversal.blocked": 1,
              "physics.traversal.incomplete": 8,
            },
          },
        ]);
        expect(() =>
          createGroundedTraversal(scene, () => domain, { ...actor, stepMetres: actor.radius }),
        ).toThrow(/profile/);
        const errors: string[] = [];
        expect(() =>
          createGroundedTraversal(
            scene,
            () => domain,
            { ...actor, skinMetres: 0 },
            {
              finish(outcome) {
                errors.push(outcome);
              },
            },
          ),
        ).toThrow(/profile/);
        expect(errors).toEqual(["error"]);
      },
    );
  });
});
