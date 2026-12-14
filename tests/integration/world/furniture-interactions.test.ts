import { expect, it } from "vitest";
import { readFile } from "node:fs/promises";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { HavokPlugin } from "@babylonjs/core/Physics/v2/Plugins/havokPlugin";
import { PhysicsEngine } from "@babylonjs/core/Physics/v2/physicsEngine";
import { Scene } from "@babylonjs/core/scene";
import HavokPhysics from "@babylonjs/havok";
import { applyPose, sealAssetRecipe } from "@scenurgy/asset-sdk";
import { createMechanismState } from "@scenurgy/asset-runtime/mechanisms";
import { canonicalHash, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { installFurnitureInteractions } from "@scenurgy/furniture-pack/world/interactions";
import { furnitureWorldScenarios } from "@scenurgy/furniture-pack/world/scenario";
import { sampleWorldMechanism, WorldJournal } from "@scenurgy/world";
import type { AssetPart } from "@scenurgy/asset-sdk";
import type { WorldGenesis } from "@scenurgy/world";
import { InstalledWorldMechanisms, WorldAccess } from "@scenurgy/world-host/world-access";
import type { WorldInteractionDraft } from "@scenurgy/world-host/world-access";
import { activateMechanismContacts } from "../../../apps/client/physics/mechanism-contacts";

const id = (key: string) => parseDurableId("furniture-test:" + key, "");
const owner = id("dresser");
const placement = { position: [2, 0, 4], rotation: [0, Math.SQRT1_2, 0, Math.SQRT1_2] } as const;
const signal = new AbortController().signal;
const edited = {
  width: 1.37,
  height: 1.12,
  depth: 0.57,
  rows: 5,
  split: 3,
  columns: 2,
  open: 0.51,
};

async function publish() {
  const installation = await installFurnitureInteractions();
  const { catalog, provider, packageDigest } = installation.interaction;
  const genesis: WorldGenesis = {
    world: id("world"),
    timeline: id("timeline"),
    catalog,
    seed: parseWorldSeed(123),
    revision: 0,
    writerEpoch: 1,
    nextSequence: 1,
  };
  const dependencyFingerprint = await canonicalHash({ category: "fitted drawers", units: "m" });
  const recipe = await installation.prepare(edited, dependencyFingerprint, signal);
  const journal = new WorldJournal(genesis);
  const granting = journal.begin(
    {
      world: genesis.world,
      timeline: genesis.timeline,
      catalog,
      commandId: id("birth"),
      hash: await canonicalHash(["dresser", edited]),
      expectedRevision: 0,
    },
    {
      world: genesis.world,
      timeline: genesis.timeline,
      continuity: genesis.world,
      roles: [],
      genesisTypes: [recipe.outputType],
      subjectGenesis: [],
      destroyIds: [],
      assetBindings: [{ owner, frame: genesis.world, provider, packageDigest }],
    },
  );
  if (granting.kind !== "Attempt") throw Error("Missing reviewed furniture grant");
  const prepared = await journal.prepare(
    granting.attempt,
    {
      events: [
        { kind: "Entity.Genesis", entity: { id: owner, types: [recipe.outputType] } },
        {
          kind: "Asset.Bind",
          binding: { schemaVersion: 1, owner, frame: genesis.world, pose: placement, recipe },
        },
      ],
      bindings: {},
    },
    async ({ after }) => {
      const actual = after.asset(owner);
      if (!actual) return false;
      const checked = await installation.build(actual.recipe, signal);
      return checked.prepared.digest === recipe.digest;
    },
  );
  journal.commit(prepared);
  return { installation, genesis, recipe, journal };
}

it("admits an exact installed Dresser v2 and cold-restores one commanded non-default drawer independently", async () => {
  const { installation, genesis, recipe, journal } = await publish();
  const active = recipe.mechanisms.controls.find(
    (control) => control.path?.join(".") === "drawer.tier.0.0",
  );
  const neighbor = recipe.mechanisms.controls.find(
    (control) => control.path?.join(".") === "drawer.tier.0.1",
  );
  if (!active?.path || !neighbor?.path) throw Error("Missing held-out drawer layout");
  expect(recipe.mechanisms.controls).toHaveLength(11);
  expect(active.initial).toBeCloseTo(0.51 / 0.75);
  expect(neighbor.initial).toBe(0);
  const boxes = new Set(recipe.construction.colliders.map((c) => c.part as string));
  expect(active.outputs.some(({ part }) => boxes.has(part))).toBe(true);
  expect(neighbor.outputs.some(({ part }) => boxes.has(part))).toBe(true);
  expect(boxes.has("cheek.left")).toBe(true);

  const request: WorldInteractionDraft = {
    op: "World.Interact",
    schemaVersion: 1,
    world: genesis.world,
    timeline: genesis.timeline,
    catalog: genesis.catalog,
    commandId: id("leftDrawer"),
    expectedRevision: 1,
    address: { owner, occurrencePath: active.path, controlId: active.id },
    action: { kind: "target", target: 1 },
  };
  const access = new WorldAccess(
    journal,
    () => Promise.reject(Error("Unexpected generation call")),
    {
      installed: new InstalledWorldMechanisms([installation.interaction]),
      authorize: (command) => command.address.owner === owner,
      tick: () => 5,
    },
  );
  await expect(access.handle(JSON.stringify(request), signal)).resolves.toMatchObject({
    kind: "Committed",
  });
  const cold = WorldJournal.recover(genesis, structuredClone(journal.captureRootCheckpoint()));
  const binding = cold.read().asset(owner);
  if (!binding) throw Error("Missing cold Dresser");
  const { prepared, built } = await installation.build(binding.recipe, signal);
  expect(built.recipe).toBe(recipe.digest);
  expect(binding.pose).toEqual(placement);
  const track = cold.read().mechanism(request.address);
  if (!track) throw Error("Missing persisted drawer command");
  expect(sampleWorldMechanism(track, 100)).toBe(1);
  expect(
    cold.read().mechanism({ owner, occurrencePath: neighbor.path, controlId: neighbor.id }),
  ).toBeUndefined();

  // Actual structural tray pieces are selected by stable joinery owner, not
  // by material, geometry order, or the fact two drawers share an opening.
  const state = createMechanismState(prepared.mechanisms, {
    schemaVersion: 1,
    tick: 100,
    changes: [
      {
        id: active.id,
        path: active.path,
        tick: track.startTick,
        from: track.from,
        target: track.to,
      },
    ],
  });
  const moving = new Set(active.outputs.map(({ part }) => part));
  const touched = state.poses(100).filter(({ translation }) => translation.some((v) => v !== 0));
  expect(touched.map(({ part }) => part)).toHaveLength(moving.size);
  expect(touched.every(({ part }) => moving.has(part))).toBe(true);
  expect(touched.some(({ part }) => part === "liner.tier.0.0.back")).toBe(true);
});

it("rejects rehashed cabinet metadata which is not the actual installed analytical joint", async () => {
  const { installation, recipe } = await publish();
  const { digest, ...original } = recipe;
  const forgery = await sealAssetRecipe({
    ...original,
    mechanisms: {
      schemaVersion: 1 as const,
      controls: recipe.mechanisms.controls.map((control, i) =>
        i === 0 ? { ...control, durationTicks: 1 } : control,
      ),
    },
  });
  expect(forgery.digest).not.toBe(digest);
  expect(() => installation.interaction.read(forgery)).toThrow("Wrong interactive recipe");
  await expect(installation.build(forgery, signal)).rejects.toThrow("Wrong interactive recipe");
  await expect(installation.build({ ...recipe, recipeVersion: 1 }, signal)).rejects.toThrow(
    "Wrong interactive recipe",
  );
});

it("moves only the selected installed native tray contacts in a rotated placement", async () => {
  const { prepared } = await installFurnitureInteractions().then(async (installation) => {
    const recipe = await installation.prepare(edited, await canonicalHash("contact"), signal);
    return installation.build(recipe, signal);
  });
  const state = createMechanismState(prepared.mechanisms);
  const active = prepared.mechanisms.controls.find(
    (control) => control.path?.join(".") === "drawer.tier.0.0",
  );
  const first = prepared.construction.parts.find((part) => part.id === "drawer.tier.0.0");
  const other = prepared.construction.parts.find((part) => part.id === "drawer.tier.0.1");
  if (!active || !first || !other) throw Error("Missing structural drawer parts");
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
    const lease = activateMechanismContacts(scene, {
      construction: prepared.construction,
      mechanisms: prepared.mechanisms,
      placement,
      initialPoses: state.poses(0),
      bounds: { min: [-8, -2, -8], max: [8, 8, 8] },
    });
    try {
      const hit = ({
        pose: {
          position: [x, y, z],
        },
      }: AssetPart) => {
        const start = Vector3.FromArray(applyPose([x, y, z + 0.045], placement));
        const end = Vector3.FromArray(applyPose([x, y, z - 0.045], placement));
        const ray = physics.raycast(start, end);
        return ray.hasHit && ray.body ? lease.colliderOf(ray.body) : undefined;
      };
      havok.executeStep(1 / 60, physics.getBodies());
      expect(lease.colliderIds).not.toContain("top.cap");
      expect(hit(first)).toBe(first.id);
      expect(hit(other)).toBe(other.id);
      state.setTarget(active, 1, 0);
      const update = state.poses(100);
      expect(lease.update(update)).toBeGreaterThan(1);
      havok.executeStep(1 / 60, physics.getBodies());
      lease.finishStep();
      expect(hit(first)).toBeUndefined();
      expect(hit(other)).toBe(other.id);
    } finally {
      lease.dispose();
    }
  } finally {
    scene.dispose();
    engine.dispose();
  }
});

it("leaves the solid angle behind a half-open wardrobe door empty, then closes the real native leaf", async () => {
  const wardrobe = furnitureWorldScenarios.find((item) => item.id === "wardrobe");
  if (!wardrobe) throw Error("Missing wardrobe installation");
  const kit = await wardrobe.installation();
  const prepared = await kit.prepare(
    { leaves: 1, opening: 45, width: 1.6, depth: 0.58 },
    await canonicalHash("a door put in at 45 degrees"),
    signal,
  );
  const state = createMechanismState(prepared.mechanisms);
  const control = prepared.mechanisms.controls[0];
  const panel = prepared.construction.parts.find((part) => part.id === "door.hanging.0");
  if (!control || !panel) throw Error("No hanging panel");
  const [x, y, z] = panel.pose.position;
  const bytes = await readFile("node_modules/@babylonjs/havok/lib/esm/HavokPhysics.wasm");
  const havok = new HavokPlugin(
    false,
    await HavokPhysics({ wasmBinary: new Uint8Array(bytes).buffer }),
  );
  const scene = new Scene(new NullEngine());
  try {
    scene.useRightHandedSystem = true;
    if (!scene.enablePhysics(Vector3.Zero(), havok)) throw Error("Physics required");
    const physics = scene.getPhysicsEngine();
    if (!(physics instanceof PhysicsEngine)) throw Error("Missing native adapter");
    const lease = activateMechanismContacts(scene, {
      construction: prepared.construction,
      mechanisms: prepared.mechanisms,
      placement: wardrobe.scenario.pose,
      initialPoses: state.poses(0),
      bounds: wardrobe.scenario.scope,
    });
    const hit = (u: number, w: number) => {
      const ray = physics.raycast(new Vector3(u, y, w - 0.05), new Vector3(u, y, w + 0.05));
      return ray.hasHit && ray.body ? lease.colliderOf(ray.body) : undefined;
    };
    try {
      havok.executeStep(1 / 60, physics.getBodies());
      expect(hit(x, z)).toBe(panel.id);
      // This point is in the envelope of the open slab but well outside
      // the actual rotated timber. An axis-aligned replacement blocks it.
      expect(hit(x + 0.22, z - 0.22)).toBeUndefined();
      expect(hit(0, 0.29)).toBeUndefined();
      state.setTarget(control, 0, 0);
      for (let t = 1; t <= control.durationTicks; t++) {
        lease.update(state.poses(t));
        havok.executeStep(1 / 60, physics.getBodies());
        lease.finishStep();
      }
      expect(hit(x, z)).toBeUndefined();
      expect(hit(0, 0.29)).toBe(panel.id);
    } finally {
      lease.dispose();
    }
  } finally {
    const engine = scene.getEngine();
    scene.dispose();
    engine.dispose();
  }
});

it("moves pivoting, sliding and rolling contacts off their original native hit, not the fittings", async () => {
  const bytes = await readFile("node_modules/@babylonjs/havok/lib/esm/HavokPhysics.wasm");
  const havok = new HavokPlugin(
    false,
    await HavokPhysics({ wasmBinary: new Uint8Array(bytes).buffer }),
  );
  const engine = new NullEngine();
  const scene = new Scene(engine);
  try {
    scene.useRightHandedSystem = true;
    if (!scene.enablePhysics(Vector3.Zero(), havok)) throw Error("Native physics unavailable");
    const physics = scene.getPhysicsEngine();
    if (!(physics instanceof PhysicsEngine)) throw Error("Missing native adapter");
    for (const [id, member, stationary, target, delta] of [
      ["task-chair", "headrest.pad", "piston.sleeve", 1, [0, 0.12, 0]],
      ["serving-trolley", "grip.bar", "post.left.left", 1, [0, 0.12, 0]],
      ["room-divider", "screen.3", "screen.1", 0, [0, 0, 0.12]],
      ["rolltop", "shutter.16", "back.panel", 0, [0, 0.021, 0.015]],
      ["rolltop", "shelf.writing", "top.desk", 1, [0, 0.04, 0]],
      ["leaf-table", "insert.0", "apron.long.left", 0, [0, 0.027, 0]],
    ] as const) {
      const item = furnitureWorldScenarios.find((s) => s.id === id);
      if (!item) throw Error("Missing native installation " + id);
      const kit = await item.installation();
      // Start the pull-out board flush: from its default partial projection,
      // its centre still overlaps the extended board by 1.5% of desk depth.
      const prepared = await kit.prepare(
        member === "shelf.writing" ? { pullout: 0 } : {},
        await canonicalHash(["physical-probe", id]),
        signal,
      );
      const state = createMechanismState(prepared.mechanisms);
      const control = prepared.mechanisms.controls.find((c) =>
        c.outputs.some((o) => o.part === member),
      );
      const panel = prepared.construction.parts.find((p) => p.id === member);
      if (!control || !panel) throw Error("Missing motion " + member);
      const lease = activateMechanismContacts(scene, {
        construction: prepared.construction,
        mechanisms: prepared.mechanisms,
        placement: item.scenario.pose,
        initialPoses: state.poses(0),
        bounds: item.scenario.scope,
      });
      try {
        const testRay = (p: typeof panel.pose.position) => {
          const centre = Vector3.FromArray(p),
            offset = Vector3.FromArray(delta);
          const result = physics.raycast(centre.add(offset), centre.subtract(offset));
          return result.hasHit && result.body ? lease.colliderOf(result.body) : undefined;
        };
        havok.executeStep(1 / 60, physics.getBodies());
        expect(lease.colliderIds).not.toContain(stationary);
        expect(testRay(panel.pose.position)).toBe(member);
        state.setTarget(control, target, 0);
        for (let tick = 1; tick <= control.durationTicks; tick++) {
          lease.update(state.poses(tick));
          havok.executeStep(1 / 60, physics.getBodies());
          lease.finishStep();
        }
        const moved = state.poses(control.durationTicks).find((p) => p.part === member);
        if (!moved) throw Error("Missing moved owner " + member);
        expect(testRay(panel.pose.position)).not.toBe(member);
        expect(
          testRay(
            applyPose(panel.pose.position, {
              position: moved.translation,
              rotation: moved.rotation,
            }),
          ),
        ).toBe(member);
      } finally {
        lease.dispose();
      }
    }
  } finally {
    scene.dispose();
    engine.dispose();
  }
});

it("moves the native floor contact down each rocker without retaining a static middle box", async () => {
  const bytes = await readFile("node_modules/@babylonjs/havok/lib/esm/HavokPhysics.wasm");
  const havok = new HavokPlugin(
    false,
    await HavokPhysics({ wasmBinary: new Uint8Array(bytes).buffer }),
  );
  const engine = new NullEngine();
  const scene = new Scene(engine);
  try {
    scene.useRightHandedSystem = true;
    if (!scene.enablePhysics(Vector3.Zero(), havok)) throw Error("Native physics unavailable");
    const physics = scene.getPhysicsEngine();
    if (!(physics instanceof PhysicsEngine)) throw Error("Missing native adapter");
    for (const id of ["rocking-chair", "rocking-cradle"]) {
      const item = furnitureWorldScenarios.find((s) => s.id === id);
      if (!item) throw Error("Missing installation " + id);
      const kit = await item.installation();
      const recipe = await kit.prepare({}, await canonicalHash(["rocker", id]), signal);
      const actor = createMechanismState(recipe.mechanisms);
      const control = recipe.mechanisms.controls[0];
      const start = recipe.construction.parts.find((p) => p.id === "rocker.left.8");
      if (!control || !start) throw Error("Missing central sole");
      const lease = activateMechanismContacts(scene, {
        construction: recipe.construction,
        mechanisms: recipe.mechanisms,
        placement: item.scenario.pose,
        initialPoses: actor.poses(0),
        bounds: item.scenario.scope,
      });
      try {
        expect(lease.colliderIds).toHaveLength(recipe.construction.colliders.length);
        const hit = (z: number) => {
          const x = start.pose.position[0];
          const ray = physics.raycast(new Vector3(x, -0.01, z), new Vector3(x, 0.003, z));
          return ray.hasHit && ray.body ? lease.colliderOf(ray.body) : undefined;
        };
        havok.executeStep(1 / 60, physics.getBodies());
        expect(hit(0)).toBe("rocker.left.8");
        const contacts = control.outputs.filter((o) => o.part === start.id && o.kind === "hinge");
        let tick = 0;
        for (const target of [0, 1]) {
          const event = target ? contacts.at(-1) : contacts[0];
          if (event?.kind !== "hinge") throw Error("Lost rolling edge");
          actor.setTarget(control, target, tick);
          const finish = tick + control.durationTicks * (target ? 1 : 0.5);
          while (tick < finish) {
            lease.update(actor.poses(++tick));
            havok.executeStep(1 / 60, physics.getBodies());
            lease.finishStep();
          }
          // Probe within the newly flattened sole, beyond the previous
          // pivot. A sphere, AABB, or rotating about the seat misses this.
          expect(hit(0)).toBeUndefined();
          expect(hit(event.pivot[2] + (target ? 0.01 : -0.01))).toBe(
            target ? "rocker.left.12" : "rocker.left.4",
          );
        }
      } finally {
        lease.dispose();
      }
    }
  } finally {
    scene.dispose();
    engine.dispose();
  }
});
