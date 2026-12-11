import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { PhysicsMotionType } from "@babylonjs/core/Physics/v2/IPhysicsEnginePlugin";
import { HavokPlugin } from "@babylonjs/core/Physics/v2/Plugins/havokPlugin";
import { PhysicsBody } from "@babylonjs/core/Physics/v2/physicsBody";
import { PhysicsEngine } from "@babylonjs/core/Physics/v2/physicsEngine";
import { Scene } from "@babylonjs/core/scene";
import HavokPhysics from "@babylonjs/havok";
import { canonicalHash, canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { sealNumericMeshBuffer } from "@scenurgy/generation";
import { WorldJournal } from "@scenurgy/world";
import {
  installedTerrainPortals,
  restoreTerrainPortal,
  terrainPortalDraft,
  terrainPortalGeneration,
  portalScope,
} from "@scenurgy/world-host/terrain-portals";
import { describe, expect, it } from "vitest";
import {
  activateStaticContacts,
  retainedStaticContactPin,
} from "../../../apps/client/physics/static-contacts";
import type { StaticContactPayload } from "../../../apps/client/physics/static-contacts";
import { createSolidRayQuery } from "../../../apps/client/physics/physical-ray";
import { createGroundedTraversal } from "../../../apps/client/physics/traversal";

/** This visitor may await publication, hashing or cancellation. Keep the real WASM world alive
 * until it settles; a NullEngine replaces rendering only, never the contact backend. */
async function native(test: (s: Scene, e: PhysicsEngine) => Promise<void>): Promise<void> {
  const bytes = await readFile(
    join(process.cwd(), "node_modules/@babylonjs/havok/lib/esm/HavokPhysics.wasm"),
  );
  const module = await HavokPhysics({ wasmBinary: new Uint8Array(bytes).buffer }),
    engine = new NullEngine(),
    scene = new Scene(engine);
  try {
    scene.useRightHandedSystem = true;
    expect(scene.enablePhysics(Vector3.Zero(), new HavokPlugin(false, module))).toBe(true);
    const active = scene.getPhysicsEngine();
    if (!(active instanceof PhysicsEngine)) throw Error("Expected real Havok V2");
    await test(scene, active);
  } finally {
    scene.dispose();
    engine.dispose();
  }
}
const frame = parseDurableId("tests:static-contact", ""),
  owner = parseDurableId("tests:independent-floor", "");
const stamp = { frame, epoch: 9, tick: 41 },
  covered = { min: [-3, -2, -3], max: [4, 3, 4] } as const;
const profile = {
  radius: 0.35,
  height: 1.8,
  stepMetres: 0.125,
  maxGrade: 0.125,
  skinMetres: 0.02,
  groundSearchMetres: 0.25,
  endpointError: 1e-5,
};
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
  it("installs a recovered World contact pin, not the drawn surface or a provider-proposed hash, and walks into the real mouth", async () => {
    const { catalog } = await installedTerrainPortals(),
      signal = new AbortController().signal;
    const base = {
      world: parseDurableId("tests:contact-lease", ""),
      timeline: parseDurableId("tests:root", ""),
      catalog,
      seed: parseWorldSeed(41007),
      revision: 0,
      nextSequence: 1,
      writerEpoch: 1,
    };
    const journal = new WorldJournal(base),
      host = await terrainPortalGeneration(journal);
    expect(
      await host.handle(
        canonicalJson(
          terrainPortalDraft(journal.head(), {
            from: [9, 2],
            to: [9, 11],
            widthM: 2,
            headroomM: 2,
          }),
        ),
        signal,
      ),
    ).toMatchObject({ kind: "Committed" });
    const cold = WorldJournal.recover(base, {
      head: journal.head(),
      batches: journal.batches(undefined, 2),
      receipts: journal.commandReceipts(undefined, 2),
    });
    const portal = await restoreTerrainPortal(cold, signal);
    if (!portal) throw Error("Missing retained physical section");
    const binding = cold.read().asset(portal.owner);
    if (!binding) throw Error("Missing checked asset binding");
    const pin = retainedStaticContactPin(binding),
      s = { frame: portal.frame, epoch: 1, tick: 7 };
    const grant = { ...s, covered: { min: portalScope.min, max: portalScope.max }, pins: [pin] };
    expect(() =>
      retainedStaticContactPin({ ...binding, pose: { ...binding.pose, position: [1, 0, 0] } }),
    ).toThrow(/frame-local/);
    await native(async (scene, e) => {
      // Visible faces and native contact are independently indexed. Swapping in the actual
      // legitimate rendered mesh must fail despite its equivalent visible boundary.
      await expect(
        activateStaticContacts(
          scene,
          grant,
          [{ ...pin, collision: portal.mesh.geometry }],
          () => s,
        ),
      ).rejects.toMatchObject({ code: "InvalidAsset" });
      expect(e.getBodies()).toHaveLength(0);
      const lease = await activateStaticContacts(
        scene,
        grant,
        [{ ...pin, collision: portal.mesh.collision }],
        () => s,
      );
      if (lease.kind !== "Activated") throw Error("Expected verified native contacts");
      const walk = createGroundedTraversal(scene, lease.current, profile);
      try {
        expect(lease.bodies).toBe(1);
        expect(lease.triangles).toBe(portal.mesh.collision.indices.length / 3);
        expect(scene.meshes).toHaveLength(0); // No rendering geometry can satisfy these physical probes.
        expect(walk.reset(s, [9, portal.metrics.floorMm / 1000 + 1, 2.5]).kind).toBe("Placed");
        for (let i = 0; i < 48; i++) expect(walk.step(s, [0, 1]).kind).toBe("Moved");
        expect(walk.snapshot()?.centre[2]).toBeCloseTo(8.5, 4);
        for (let i = 0; i < 32; i++) walk.step(s, [0, 1]);
        expect(walk.step(s, [0, 1])).toMatchObject({
          kind: "Blocked",
          reason: "obstacle",
          owner: pin.owner,
        });
      } finally {
        walk.dispose();
        lease.dispose();
        lease.dispose();
      }
      expect(e.getBodies()).toHaveLength(0);
      expect(scene.transformNodes).toHaveLength(0);
      expect(lease.current().covered).toBeUndefined();
    });
    expect(cold.head().commandCursor).toBe(1);
  });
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
