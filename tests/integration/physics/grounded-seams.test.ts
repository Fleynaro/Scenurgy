import { Vector3, Quaternion } from "@babylonjs/core/Maths/math.vector";
import { PhysicsShapeBox } from "@babylonjs/core/Physics/v2/physicsShape";
import { expect, it } from "vitest";
import { parseDurableId } from "@scenurgy/contracts";
import { createGroundedTraversal } from "../../../apps/client/physics/traversal";
import { withNativeContacts } from "./native-contact-chamber";

const actor = {
  radius: 0.28,
  height: 1.72,
  stepMetres: 0.105,
  maxGrade: 0.58,
  skinMetres: 0.022,
  groundSearchMetres: 0.43,
  endpointError: 1e-5,
};
const owner = parseDurableId("site:gate", ""),
  frame = parseDurableId("site:aisle", "");
/** @param x - Shared edge. @param y - Height at the joint. @param z - Centreline.
 * @param dl - Rise of the first strip. @param dr - Rise of the second.
 * @returns Two welded, 625 mm-long strips with separately measured face normals.
 * A single native body avoids any dependence on ownership tie-breaking. */
function ramp(x: number, y: number, z: number, dl: number, dr: number) {
  return {
    positions: new Float32Array([
      x - 0.625,
      y - dl,
      z - 1.5,
      x - 0.625,
      y - dl,
      z + 1.5,
      x,
      y,
      z - 1.5,
      x,
      y,
      z + 1.5,
      x + 0.625,
      y + dr,
      z - 1.5,
      x + 0.625,
      y + dr,
      z + 1.5,
    ]),
    indices: new Uint16Array([0, 1, 3, 0, 3, 2, 2, 3, 5, 2, 5, 4]),
  };
}

const covered = { min: [-4, -4, -4], max: [6, 6, 6] } as const,
  profile = { ...actor, maxDistance: 10 };

it("walks off a welded edge in either direction by remeasuring the same native support ray at each tick", async () => {
  // These modest adjacent grades differ by 1/320. At their common edge the
  // pinned native engine may return either legitimate triangle when only
  // the ray's Y origin changes. Identical contact coordinates can then lift
  // the spherical foot by two different amounts, despite stationary ground.
  const contact = ramp(1, -1, 1, 55 / 512, 56 / 512);
  await withNativeContacts(
    { frame, covered, profile, bodies: [{ owner, contact }] },
    ({ ray }, { scene, domain }) => {
      let live = domain;
      const walker = createGroundedTraversal(scene, () => live, actor);
      const next = () => (live = { ...live, tick: live.tick + 1 });
      try {
        const proposed: [number, number, number] = [1, -1 + 0.97, 1];
        const a = walker.reset(live, proposed);
        if (a.kind !== "Placed") throw Error("Missing edge");
        const hit = (nominal: number) => {
          const foot = nominal - actor.height / 2 - actor.skinMetres;
          const r = ray(
            [1, foot + actor.groundSearchMetres, 1],
            [1, foot - actor.groundSearchMetres, 1],
          );
          if (r.kind !== "Hit") throw Error("Missing welded joint");
          expect(r.owner).toBe(owner);
          expect(r.position[1]).toBeCloseTo(-1, 6);
          return actor.radius * (Math.hypot(...r.normal) / r.normal[1] - 1);
        };
        // This control deliberately reproduces the former failure. The fix
        // must not increase the endpoint budget to accommodate it.
        expect(Math.abs(hit(proposed[1]) - hit(a.pose.centre[1]))).toBeGreaterThan(
          actor.endpointError * 2 + 1e-6,
        );
        proposed[1] = 99;
        expect(walker.step(next(), [-1, 0]).kind).toBe("Moved");
        for (const sign of [1, -1]) {
          expect(walker.reset(next(), [1 - sign * actor.stepMetres, 0.1, 1]).kind).toBe("Placed");
          const seam = walker.step(next(), [sign, 0]);
          if (seam.kind !== "Moved") throw Error("Could not reach edge");
          expect(seam.pose.centre[0]).toBeCloseTo(1, 9);
          expect(walker.reset(next(), [3, 0.1, 1])).toEqual({
            kind: "Blocked",
            reason: "unsupported",
          });
          expect(walker.snapshot()).toBe(seam.pose);
          const crossed = walker.step(next(), [sign, 0]);
          if (crossed.kind !== "Moved")
            throw Error("Could not leave edge: " + JSON.stringify(crossed));
          expect(crossed.pose.centre[0]).toBeCloseTo(1 + sign * actor.stepMetres, 9);
        }
      } finally {
        walker.dispose();
      }
    },
  );
});

it("rejects a relabelled, removed or 0.15 mm displaced floor under an unchanged pose", async () => {
  const contact = ramp(1, 0, 1, 0, 0);
  await withNativeContacts(
    { frame, covered, profile, bodies: [{ owner, contact }] },
    (_, { scene, domain }) => {
      const body = scene.getMeshByName(owner)?.physicsBody;
      if (!body?.shape) throw Error("Missing native support body");
      const original = body.shape;
      const moved = (y: number) =>
        new PhysicsShapeBox(
          new Vector3(1, y - 0.5, 1),
          Quaternion.Identity(),
          new Vector3(2, 1, 2),
          scene,
        );
      const lower = moved(-1),
        raised = moved(0.00015);
      let live = domain;
      const walker = createGroundedTraversal(scene, () => live, actor);
      try {
        expect(walker.reset(live, [1, 1, 1]).kind).toBe("Placed");
        const before = walker.snapshot();
        live = { ...domain, tick: 2, owners: { get: () => parseDurableId("site:other", "") } };
        expect(walker.step(live, [1, 0])).toMatchObject({ kind: "Blocked", reason: "transition" });
        live = { ...domain, tick: 3 };
        body.shape = lower;
        expect(walker.step(live, [1, 0])).toEqual({ kind: "Blocked", reason: "unsupported" });
        live = { ...domain, tick: 4 };
        body.shape = raised;
        expect(walker.step(live, [1, 0])).toMatchObject({ kind: "Blocked", reason: "transition" });
        expect(walker.snapshot()).toBe(before);
        live = { ...domain, tick: 5 };
        body.shape = original;
        expect(walker.step(live, [1, 0]).kind).toBe("Moved");
      } finally {
        body.shape = original;
        raised.dispose();
        lower.dispose();
        walker.dispose();
      }
    },
  );
});
