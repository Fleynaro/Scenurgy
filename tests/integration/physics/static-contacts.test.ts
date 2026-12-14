import { native } from "./static-contact-scene";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { PhysicsMotionType } from "@babylonjs/core/Physics/v2/IPhysicsEnginePlugin";
import { PhysicsBody } from "@babylonjs/core/Physics/v2/physicsBody";
import { canonicalHash, parseDurableId } from "@scenurgy/contracts";
import { sealNumericMeshBuffer } from "@scenurgy/asset-sdk";
import { describe, expect, it } from "vitest";
import { activateStaticContacts } from "../../../apps/client/physics/static-contacts";
import type { StaticContactPayload } from "../../../apps/client/physics/static-contacts";
import { createSolidRayQuery } from "../../../apps/client/physics/physical-ray";

const frame = parseDurableId("tests:static-contact", ""),
  owner = parseDurableId("tests:independent-floor", "");
const stamp = { frame, epoch: 9, tick: 41 },
  covered = { min: [-3, -2, -3], max: [4, 3, 4] } as const;
function floor(): StaticContactPayload {
  return {
    owner,
    frame,
    collision: {
      positions: new Float32Array([-2, 0, -2, -2, 0, 3, 3, 0, 3, 3, 0, -2]),
      indices: new Uint16Array([0, 1, 2, 0, 2, 3]),
    },
  };
}
async function floorPin() {
  // The trusted fixture author computes this independent resource identity before a candidate is even allocated.
  const f = floor().collision;
  return {
    frame,
    owner,
    digest: await canonicalHash({
      positions: await sealNumericMeshBuffer(f.positions),
      indices: await sealNumericMeshBuffer(f.indices),
    }),
  };
}
describe("all-or-nothing native static collision installation", () => {
  it("snapshots both pin and candidate before hashing, supports disjoint owners, revokes on new native membership and never destroys a caller's body", async () => {
    const first = await floorPin(),
      raisedOwner = parseDurableId("tests:raised", "");
    const raised = floor(),
      p = raised.collision.positions.map((v, i) => (i % 3 === 1 ? v + 1 : v));
    const exact = { positions: p, indices: raised.collision.indices },
      second = {
        frame,
        owner: raisedOwner,
        digest: await canonicalHash({
          positions: await sealNumericMeshBuffer(p),
          indices: await sealNumericMeshBuffer(exact.indices),
        }),
      };
    const pins = [{ ...second }, { ...first }],
      selected = floor();
    let tick = 41,
      lookups = 0;
    const high = { frame, owner: raisedOwner, collision: exact };
    await native(async (scene, e) => {
      const app = activateStaticContacts(
        scene,
        { ...stamp, covered, pins },
        [selected, high],
        () => {
          lookups++;
          return { ...stamp, tick };
        },
      );
      // Reusing transferred/source storage after submit cannot substitute even one bound.
      // No references to claimant arrays or to the mutable host pin are consulted after the first await.
      selected.collision.positions.fill(10);
      const mutable = pins[1];
      if (!mutable) throw Error("Missing floor pin");
      mutable.digest = "0".repeat(64);
      const r = await app;
      if (r.kind !== "Activated") throw Error("Complete grant failed");
      const ray = createSolidRayQuery(scene, r.current, 5, 1e-5);
      expect(ray({ ...stamp, from: [0, 2, 0], to: [0, -1, 0] })).toMatchObject({
        kind: "Hit",
        owner: raisedOwner,
      });
      expect(ray({ ...stamp, from: [0, 0.5, 0], to: [0, -1, 0] })).toMatchObject({
        kind: "Hit",
        owner,
      });
      tick++;
      expect(ray({ ...stamp, from: [0, 2, 0], to: [0, -1, 0] })).toEqual({
        kind: "Incomplete",
        reason: "stale",
      });
      // Add a foreign ambient body after activation. Missing attribution is unsafe even on a ray
      // far from the new body. Revocation latches; removing it requires a fresh host install.
      const root = new TransformNode("caller-root", scene),
        external = new PhysicsBody(root, PhysicsMotionType.STATIC, false, scene);
      expect(r.current().covered).toBeUndefined();
      const calls = lookups;
      r.dispose();
      r.dispose();
      expect(r.current().covered).toBeUndefined();
      expect(lookups).toBe(calls);
      expect(e.getBodies()).toEqual([external]);
      external.dispose();
      root.dispose();
    });
  });
  it("never publishes partial coverage for bad scope, malformed resource, substitute format, cancelled or stale work", async () => {
    const pin = await floorPin(),
      grant = { ...stamp, covered, pins: [pin] },
      good = floor();
    await native(async (scene, e) => {
      const bad = async (payload: StaticContactPayload, match: string) => {
        await expect(activateStaticContacts(scene, grant, [payload], () => stamp)).rejects.toThrow(
          match,
        );
        expect(e.getBodies()).toHaveLength(0);
        expect(scene.meshes).toHaveLength(0);
        expect(scene.transformNodes).toHaveLength(0);
      };
      await bad({ ...good, frame: parseDurableId("tests:foreign", "") }, "frame");
      await bad(
        {
          ...good,
          collision: { ...good.collision, indices: new Uint32Array(good.collision.indices) },
        },
        "pin",
      );
      await bad(
        {
          ...good,
          collision: { ...good.collision, indices: new Uint16Array([0, 1, 2, 0, 2, 10]) },
        },
        "index",
      );
      await bad(
        { ...good, collision: { ...good.collision, indices: new Uint16Array([0, 1, 1]) } },
        "Degenerate",
      );
      await bad(
        { ...good, collision: { ...good.collision, positions: new Float32Array(40002) } },
        "budget",
      );
      await expect(
        activateStaticContacts(scene, { ...grant, pins: [pin, pin] }, [good, good], () => stamp),
      ).rejects.toThrow(/duplicate/);
      expect(await activateStaticContacts(scene, grant, [good], () => undefined)).toEqual({
        kind: "Stale",
      });
      let live = true;
      const pending = activateStaticContacts(scene, grant, [good], () =>
        live ? stamp : undefined,
      );
      live = false;
      expect(await pending).toEqual({ kind: "Stale" });
      const controller = new AbortController(),
        notes: string[] = [];
      const cancelled = activateStaticContacts(scene, grant, [good], () => stamp, {
        signal: controller.signal,
        observation: {
          finish(outcome) {
            notes.push(outcome);
            throw Error("No exporter");
          },
        },
      });
      controller.abort(Error("stop"));
      await expect(cancelled).rejects.toThrow("stop");
      expect(notes).toEqual(["cancelled"]);
      expect(e.getBodies()).toHaveLength(0);
      // Lose the fence only after the full set has been installed: body/shape and identity root
      // must be rolled back. An empty array before allocation cannot prove correct rollback.
      let observations = 0;
      const raced = await activateStaticContacts(scene, grant, [good], () =>
        ++observations < 3 ? stamp : undefined,
      );
      expect(raced.kind).toBe("Stale");
      expect(e.getBodies()).toHaveLength(0);
      expect(scene.transformNodes).toHaveLength(0);
      scene.useRightHandedSystem = false;
      await expect(activateStaticContacts(scene, grant, [good], () => stamp)).rejects.toThrow(
        /right-handed/,
      );
      scene.useRightHandedSystem = true;
      const occupied = new TransformNode("external", scene);
      const body = new PhysicsBody(occupied, PhysicsMotionType.STATIC, false, scene);
      try {
        await expect(activateStaticContacts(scene, grant, [good], () => stamp)).rejects.toThrow(
          /exclusive/,
        );
        expect(e.getBodies()).toEqual([body]);
      } finally {
        body.dispose();
        occupied.dispose();
      }
    });
  });
});
