import { readFile } from "node:fs/promises";
import { expect, it } from "vitest";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { HavokPlugin } from "@babylonjs/core/Physics/v2/Plugins/havokPlugin";
import { PhysicsEngine } from "@babylonjs/core/Physics/v2/physicsEngine";
import { Scene } from "@babylonjs/core/scene";
import HavokPhysics from "@babylonjs/havok";
import { createMechanismState } from "@scenurgy/asset-runtime/mechanisms";
import { applyPose, composePoses, rotateVector, sealAssetRecipe } from "@scenurgy/asset-sdk";
import {
  canonicalJson,
  canonicalHash,
  GenerationGateway,
  parseDurableId,
  parseWorldSeed,
  type Vec3,
} from "@scenurgy/contracts";
import {
  fenceWorldCatalog,
  fenceWorldControl,
  fenceWorldFields,
  fenceWorldTargets,
} from "@scenurgy/streetscape-pack/world/fields";
import { fenceWorldScenario as fence } from "@scenurgy/streetscape-pack/world/scenario";
import { sampleWorldMechanism, WorldJournal, type WorldGenesis } from "@scenurgy/world";
import {
  InstalledWorldMechanisms,
  openInstalledWorldAccess,
  type WorldInteractionDraft,
} from "@scenurgy/world-host/world-access";
import { activateMechanismContacts } from "../../../apps/client/physics/mechanism-contacts";

const id = (key: string) => parseDurableId("yard:" + key, "");
const signal = new AbortController().signal;
const genesis: WorldGenesis = {
  world: id("world"),
  timeline: id("timeline"),
  catalog: fenceWorldCatalog,
  seed: parseWorldSeed(174),
  revision: 0,
  writerEpoch: 1,
  nextSequence: 1,
};
const shaped = {
  survey: "[[-2,0,-1],[0,0.2,-1],[1.7,0.5,0.6],[2.8,0.81,2],[4.3,1.04,2.8]]",
  opening: -27,
  gateAt: 0.64,
  postStock: "wood",
  picketStock: "metal",
  postRound: true,
  braces: true,
  plinth: 0.58,
  damage: 0.39,
};

it("pins the exact inventory of a signed, surveyed gate and cold-reverses the same occurrence", async () => {
  const kit = await fence.installation();
  expect(kit.metadata.lock).toBe(fenceWorldCatalog);
  expect(fence.fields).toEqual(fenceWorldFields.fields);
  expect(fenceWorldTargets.map(({ target }) => target)).toEqual([0, 0.5, 1]);
  const journal = new WorldJournal(genesis);
  const draft = await fence.draft(journal.head(), shaped, signal);
  const review = await new GenerationGateway(kit.metadata, fence.authority(genesis)).admit(
    canonicalJson(draft),
  );
  if (review.kind !== "Admitted") throw Error("Survey admission failed");
  expect(fence.demand(review.ir, genesis)).toMatchObject({ ...shaped, gate: true });
  const layouts = [await fence.capability()];
  let tick = 435;
  const actor = {
    installed: new InstalledWorldMechanisms([kit.interaction]),
    tick: () => tick,
    authorize: () => true,
  };
  const access = openInstalledWorldAccess(journal, layouts, actor, {
    ...journal.snapshot(),
    hash: review.hash,
  });
  await expect(access.handle(draft, signal)).resolves.toMatchObject({ kind: "Committed" });
  const live = await fence.restore(journal, signal);
  if (!live) throw Error("Incomplete fixture");
  const controller = live.prepared.mechanisms.controls[0];
  if (!controller?.path) throw Error("No installed hinge");
  expect(controller).toMatchObject({
    path: ["gate.2"],
    id: fenceWorldControl,
    initial: (95 - 27) / 190,
  });
  const owners = controller.outputs.map((o) => o.part);
  expect(owners).toContain("gate.2.stile.catch");
  expect(owners).toContain("gate.2.handle.grip");
  expect(owners).not.toContain("gate.2.hinge.tab.0");
  expect(owners).not.toContain("pier.2.post.shaft");
  expect(owners).toEqual([...owners].sort());
  const address = { owner: live.owner, occurrencePath: controller.path, controlId: controller.id };
  const request: WorldInteractionDraft = {
    op: "World.Interact",
    schemaVersion: 1,
    world: genesis.world,
    timeline: genesis.timeline,
    catalog: genesis.catalog,
    commandId: id("swing"),
    expectedRevision: 1,
    address,
    action: { kind: "target", target: 0.83 },
  };
  await expect(access.handle(request, signal)).resolves.toMatchObject({ kind: "Committed" });
  await expect(access.handle(request, signal)).resolves.toMatchObject({ kind: "Duplicate" });
  const cold = WorldJournal.recover(genesis, structuredClone(journal.captureRootCheckpoint()));
  const fork = cold.fork(id("reversal"));
  const partial = fork.read().mechanism(address);
  if (!partial) throw Error("Missing gate command");
  tick += 31;
  const before = sampleWorldMechanism(partial, tick);
  expect(before).toBeGreaterThan(0.5);
  expect(before).toBeLessThan(0.83);
  const resumed = openInstalledWorldAccess(fork, layouts, actor);
  await expect(
    resumed.handle(
      {
        ...request,
        commandId: id("close"),
        expectedRevision: 2,
        timeline: fork.head().timeline,
        action: { kind: "target", target: 0.5 },
      },
      signal,
    ),
  ).resolves.toMatchObject({ kind: "Committed" });
  const continued = WorldJournal.recoverFork(cold, structuredClone(fork.captureForkCheckpoint()));
  const rebuilt = await fence.restore(continued, signal);
  expect(rebuilt?.built.recipe).toBe(live.built.recipe);
  expect(continued.read().mechanism(address)).toMatchObject({ from: before, to: 0.5 });
  expect(continued.read().mechanism({ ...address, occurrencePath: ["gate.1"] })).toBeUndefined();
});

it("admits both extremes of the actual numeric editor while preserving the start axis", async () => {
  const kit = await fence.installation();
  for (const at of ["min", "max"] as const) {
    const edits = Object.fromEntries(fence.fields.map((field) => [field.id, field[at]]));
    const recipe = await kit.prepare(edits, await canonicalHash({ at }), signal);
    const result = await kit.build(recipe, signal);
    expect(result.prepared.parameters).toMatchObject({ ...edits, gate: true });
    const control = kit.interaction.read(recipe).controls[0];
    expect(control?.initial).toBe(at === "min" ? 0 : 1);
    expect(control?.stops).toBeUndefined();
    expect(result.built.geometry.length).toBeGreaterThan(0);
  }
});

it("does not issue a dynamic command for a fixed wall or change the authored hinge on replay", async () => {
  const kit = await fence.installation();
  const fingerprint = await canonicalHash("survey");
  await expect(kit.prepare({ gate: false }, fingerprint, signal)).rejects.toMatchObject({
    code: "InvalidAsset",
  });
  await expect(kit.prepare({ survey: "[[0,0,0],[9,0,0]]" }, fingerprint, signal)).rejects.toThrow();
  const original = await kit.prepare(shaped, fingerprint, signal);
  const { digest, ...data } = original;
  const changed = await sealAssetRecipe({
    ...data,
    mechanisms: {
      schemaVersion: 1,
      controls: data.mechanisms.controls.map((control) => ({ ...control, path: ["gate.0"] })),
    },
  });
  expect(changed.digest).not.toBe(digest);
  expect(() => kit.interaction.read(changed)).toThrow("Wrong interactive recipe");
  await expect(kit.build(changed, signal)).rejects.toThrow("Wrong interactive recipe");
});

it("leaves an empty passage at the old native hit and carries the rail to either side of closed", async () => {
  const kit = await fence.installation();
  const { construction, mechanisms } = await kit.prepare(
    { pickets: 0, medallions: 0, gateAt: 0.5 },
    await canonicalHash("lease"),
    signal,
  );
  const state = createMechanismState(mechanisms);
  const control = mechanisms.controls[0];
  const rail = construction.parts.find((p) => p.id === "gate.1.rail.0");
  if (!control || !rail) throw Error("Missing gate rail");
  const module = await readFile("node_modules/@babylonjs/havok/lib/esm/HavokPhysics.wasm");
  const havok = new HavokPlugin(
    false,
    await HavokPhysics({ wasmBinary: new Uint8Array(module).buffer }),
  );
  const engine = new NullEngine();
  const scene = new Scene(engine);
  try {
    scene.useRightHandedSystem = true;
    if (!scene.enablePhysics(Vector3.Zero(), havok)) throw Error("Native physics unavailable");
    const physics = scene.getPhysicsEngine();
    if (!(physics instanceof PhysicsEngine)) throw Error("Missing physics adapter");
    const placement = {
      position: [3, 0, -2],
      rotation: [0, Math.SQRT1_2, 0, Math.SQRT1_2],
    } as const;
    const lease = activateMechanismContacts(scene, {
      construction,
      mechanisms,
      placement,
      initialPoses: state.poses(0),
      bounds: fence.scenario.scope,
    });
    try {
      const hit = ([x, y, z]: Vec3, opened: boolean) => {
        const point = (offset: number) =>
          Vector3.FromArray(
            applyPose([x + (opened ? offset : 0), y, z + (opened ? 0 : offset)], placement),
          );
        const ray = physics.raycast(point(-0.06), point(0.06));
        return ray.hasHit && ray.body ? lease.colliderOf(ray.body) : undefined;
      };
      expect(lease.colliderIds).toContain(rail.id);
      expect(lease.colliderIds).not.toContain("gate.1.hinge.0");
      expect(lease.colliderIds).not.toContain("pier.1.post.shaft");
      havok.executeStep(1 / 60, physics.getBodies());
      expect(hit(rail.pose.position, false)).toBe(rail.id);
      let tick = 0;
      let previous: Vec3 | undefined;
      for (const target of [5 / 190, 185 / 190, 0.5]) {
        state.setTarget(control, target, tick);
        // Advance one authoritative tick per native step. A single 180°
        // teleport is not a physical target velocity or an occupancy proof.
        const finish = tick + control.durationTicks;
        let moved = 0;
        while (tick < finish) {
          moved += lease.update(state.poses(++tick));
          havok.executeStep(1 / 60, physics.getBodies());
          lease.finishStep();
        }
        expect(moved).toBeGreaterThan(1);
        const poses = state.poses(tick);
        const motion = poses.find((p) => p.part === rail.id);
        if (!motion) throw Error("Missing posed rail");
        const centre = applyPose(rail.pose.position, {
          position: motion.translation,
          rotation: motion.rotation,
        });
        expect(hit(centre, target !== 0.5)).toBe(rail.id);
        if (previous) expect(hit(previous, true)).toBeUndefined();
        if (target !== 0.5) {
          expect(hit(rail.pose.position, false)).toBeUndefined();
          expect(Math.sign(centre[2])).toBe(Math.sign(target - 0.5));
        }
        previous = centre;
      }
    } finally {
      lease.dispose();
    }
  } finally {
    scene.dispose();
    engine.dispose();
  }
});

it("bounds the actual oblique rails, sloped pickets and diagonal brace without filling their openings", async () => {
  const kit = await fence.installation();
  const recipe = await kit.prepare(
    { ...shaped, opening: 57, damage: 0 },
    await canonicalHash("contact-oracle"),
    signal,
  );
  const { built } = await kit.build(recipe, signal);
  const { colliders, parts } = recipe.construction;
  const active = new Set(recipe.mechanisms.controls.flatMap((c) => c.outputs.map((o) => o.part)));
  let excess = -Infinity;
  let samples = 0;
  let tilted = 0;
  for (const contact of colliders) {
    if (!active.has(contact.part)) continue;
    if (contact.response !== "solid" || contact.shape.kind !== "box")
      throw Error("Expected a supported solid box");
    const part = parts.find((p) => p.id === contact.part);
    if (!part) throw Error("Missing surveyed member");
    const {
      position,
      rotation: [x, y, z, w],
    } = composePoses(part.pose, contact.pose);
    const size = contact.shape.size;
    if (Math.abs(contact.pose.rotation[2]) > 1e-6) tilted++;
    for (const draw of built.geometry)
      for (const range of draw.surfaces) {
        if (range.slot !== contact.part) continue;
        for (const i of draw.indices.subarray(
          range.firstIndex,
          range.firstIndex + range.indexCount,
        )) {
          const at = (axis: 0 | 1 | 2) => (draw.positions[i * 3 + axis] ?? NaN) - position[axis];
          const local = rotateVector([at(0), at(1), at(2)], [-x, -y, -z, w]);
          for (const axis of [0, 1, 2] as const)
            excess = Math.max(excess, Math.abs(local[axis]) - size[axis] / 2);
          samples++;
        }
      }
  }
  expect(samples).toBeGreaterThan(1000);
  expect(tilted).toBeGreaterThanOrEqual(3);
  expect(excess).toBeLessThan(0.00001);
});
