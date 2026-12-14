import { expect, it } from "vitest";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { createMechanismState } from "@scenurgy/asset-runtime/mechanisms";
import { mechanismFrame } from "../../../apps/client/rendering/mechanism-frame";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Scene } from "@babylonjs/core/scene";
import { Telemetry } from "@scenurgy/telemetry";
import {
  InstalledWorldMechanisms,
  openInstalledWorldAccess,
} from "@scenurgy/world-host/world-access";
import { WorldJournal } from "@scenurgy/world";
import { parseDurableId } from "@scenurgy/contracts";
import {
  authoringTools,
  resolvePlayerCatalog,
} from "../../../apps/client/player/capabilities/registry";
import { registration } from "../../../apps/client/player/capabilities/furniture.player";
import { receiveFurniture } from "../../../apps/client/player/capabilities/furniture/session";
import { controlAddress } from "../../../apps/client/player/mechanism-motion";
import { mountMechanismDraws } from "../../../apps/client/rendering/mechanism-draws";
import * as pack from "@scenurgy/furniture-pack/world/scenario";

const kit = {
  installation: pack.dresserWorldInstallation,
  authority: pack.dresserWorldAuthority,
  capability: pack.dresserWorldCapability,
  draft: pack.dresserWorldDraft,
  demand: pack.readDresserWorldDemand,
  restore: pack.restoreDresserWorld,
};
const seed = "2719";
const suffix = "025ef6e4-9978-4de4-a820-946bfb28fdb0";
const capability = registration.capability;
const fields = new Map(capability.parameters.map((p) => [p.id, p.initial]));
fields.set("rows", "5");
fields.set("columns", "2");
fields.set("split", "3");
fields.set("open", "0.3");
const signal = new AbortController().signal;

it("a child command moves real retained material ranges, not its siblings, and replays the exact intermediate pose", async () => {
  const telemetry = new Telemetry("test", false);
  const observe = (phase: string) => telemetry.observe(phase);
  const engine = new NullEngine();
  const scene = new Scene(engine);
  try {
    const request = await capability.author(seed, suffix, fields);
    const live = await receiveFurniture(kit, { kind: "fresh", request }, signal, observe);
    const { journal, binding, motion, model } = live;
    expect(model.mechanisms.controls).toHaveLength(11);
    const selected = model.mechanisms.controls.find((c) => c.path?.join("/") === "drawer/tier/2/1");
    if (!selected) throw Error("Missing independent right drawer");
    const parts = new Set(selected.outputs.map((output) => output.part));
    const project = mountMechanismDraws(scene, model);
    project(motion.poses());
    const draws = scene.meshes
      .filter((mesh): mesh is Mesh => mesh instanceof Mesh)
      .map((mesh) => ({
        mesh,
        position: mesh.position.clone(),
        material: mesh.material,
        geometry: mesh.getVertexBuffer("position"),
      }));
    const access = openInstalledWorldAccess(journal, [await kit.capability()], {
      installed: new InstalledWorldMechanisms([live.provider]),
      authorize: () => true,
      tick: motion.tick,
    });
    const { world, timeline, catalog } = journal.head();
    await expect(
      access.handle(
        {
          schemaVersion: 1,
          op: "World.Interact",
          world,
          timeline,
          catalog,
          expectedRevision: 1,
          commandId: parseDurableId("player:oneSlide", ""),
          address: controlAddress(binding.owner, selected),
          action: { kind: "target", target: 1 },
        },
        signal,
      ),
    ).resolves.toMatchObject({ kind: "Committed" });
    for (let i = 0; i < 15; i++) project(motion.advance());
    expect(motion.at(selected).current).toBeCloseTo(0.5, 5);
    const changed = draws.filter((d) => !d.position.equals(d.mesh.position));
    // Front, pull and liner need not be distinct draws; different materials
    // still must move as one tray without reallocating geometry or paints.
    expect(changed.length).toBeGreaterThan(1);
    expect(changed.length).toBeLessThan(draws.length);
    for (const { mesh, position, material, geometry } of draws) {
      expect(mesh.material).toBe(material);
      expect(mesh.getVertexBuffer("position")).toBe(geometry);
      expect(!mesh.position.equals(position)).toBe(parts.has(mesh.name));
    }
    const saved = motion.snapshot();
    const cold = WorldJournal.recover(
      await capability.genesis(request),
      structuredClone(journal.captureRootCheckpoint()),
    ).fork(parseDurableId("player:resume-test", ""));
    const resumed = await receiveFurniture(
      kit,
      { kind: "restored", journal: cold, simulation: saved },
      signal,
      observe,
    );
    expect(resumed.binding.recipe.digest).toBe(binding.recipe.digest);
    expect(resumed.motion.poses()).toEqual(motion.poses());
    expect(resumed.motion.tick()).toBe(15);
    expect(resumed.motion.advance()).toEqual(motion.advance());
    expect(cold.head().revision).toBe(2);
  } finally {
    scene.dispose();
    engine.dispose();
    await telemetry.shutdown();
  }
});
it("refuses unreviewed commands, unparseable dials, a changed approval hash and a retired launch", async () => {
  const telemetry = new Telemetry("test", false);
  const observe = (phase: string) => telemetry.observe(phase);
  try {
    const request = await capability.author(seed, suffix, fields);
    await expect(
      capability.author(seed, suffix, new Map(fields).set("rows", " ")),
    ).rejects.toThrow();
    await expect(
      capability.review(request, request.command.replace("World.Generate", "World.Interact")),
    ).rejects.toThrow();
    await expect(
      receiveFurniture(
        kit,
        { kind: "fresh", request: { ...request, hash: "f".repeat(64) } },
        signal,
        observe,
      ),
    ).rejects.toThrow();
    await expect(
      receiveFurniture(kit, { kind: "fresh", request }, AbortSignal.abort(), observe),
    ).rejects.toMatchObject({ name: "AbortError" });
  } finally {
    await telemetry.shutdown();
  }
});

/** Cross-check the analytic camera envelope against the actual rendered
 * vertex positions, including intermediate hinge extrema. No cached form
 * dimensions, whole-mesh names or builder-specific opening axes. */
function checkFraming(model: Awaited<ReturnType<typeof receiveFurniture>>["model"]) {
  const frame = mechanismFrame(model);
  const state = createMechanismState(model.mechanisms);
  const engine = new NullEngine();
  const scene = new Scene(engine);
  try {
    const project = mountMechanismDraws(scene, model);
    const controls = model.mechanisms.controls;
    const duration = Math.max(...controls.map((c) => c.durationTicks));
    for (const control of controls) state.setTarget(control, 0, 0);
    for (const control of controls) state.setTarget(control, 1, duration);
    const point = new Vector3();
    let outside = -Infinity;
    for (let step = 0; step <= 12; step++) {
      project(state.poses(duration + Math.round((duration * step) / 12)));
      for (const mesh of scene.meshes) {
        if (step && mesh.isWorldMatrixFrozen) continue;
        const matrix = mesh.computeWorldMatrix(true);
        const p = mesh.getVerticesData("position");
        const indices = mesh.getIndices();
        if (!p || !indices) throw Error("Missing inspection geometry");
        for (const index of indices) {
          const n = index * 3;
          Vector3.TransformCoordinatesFromFloatsToRef(
            Number(p[n]),
            Number(p[n + 1]),
            Number(p[n + 2]),
            matrix,
            point,
          );
          outside = Math.max(
            outside,
            Math.abs(point.x - frame.center[0]) - frame.size[0] / 2,
            Math.abs(point.y - frame.center[1]) - frame.size[1] / 2,
            Math.abs(point.z - frame.center[2]) - frame.size[2] / 2,
          );
        }
      }
    }
    expect(outside).toBeLessThan(0.00001);
    expect(Number.isFinite(outside)).toBe(true);
  } finally {
    scene.dispose();
    engine.dispose();
  }
}

const tools = authoringTools(capability) ?? [];
it("exposes every certified editor under the same World type without reusing catalog grants", async () => {
  expect(capability.id).toBe("furniture-dresser");
  expect(capability.title).toBe("Dresser with interactions");
  expect(tools.map(({ label }) => label)).toEqual(
    pack.furnitureWorldScenarios.map(({ label }) => label),
  );
  const chest = tools.find(({ label }) => label === "Linen chest")?.capability;
  if (!chest) throw Error("Missing hinged editor");
  const values = new Map(chest.parameters.map((p) => [p.id, p.initial]));
  const request = await chest.author(seed, suffix, values);
  const genesis = await chest.genesis(request);
  expect((await resolvePlayerCatalog(genesis.catalog, request)).capability).toBe(chest);
  expect(genesis.catalog).not.toEqual((await capability.genesis(request)).catalog);
  await expect(capability.review(request, request.command)).rejects.toThrow();
  await expect(chest.author(seed, suffix, values.set("opening", "1.5"))).rejects.toThrow();
  await expect(chest.author(seed, suffix, values.set("opening", "106"))).rejects.toThrow();
}, 30000);

for (const item of pack.furnitureWorldScenarios) {
  it(
    "delivers the actual " + item.label + " editor through its signed World installation",
    async () => {
      const tool = tools.find(({ label }) => label === item.label)?.capability;
      if (!tool) throw Error("Unregistered editor");
      expect(tool.id).toBe(capability.id);
      expect(tool.parameters.map(({ id }) => id)).toEqual(item.fields.map(({ id }) => id));
      const values = new Map(tool.parameters.map((p) => [p.id, p.initial]));
      const telemetry = new Telemetry("test", false);
      try {
        const request = await tool.author(seed, suffix, values);
        const { model, motion, binding, journal } = await receiveFurniture(
          item,
          { kind: "fresh", request },
          signal,
          (phase) => telemetry.observe(phase),
        );
        expect(binding.owner).toEqual(item.scenario.owner);
        expect(journal.head().catalog).toBe((await item.installation()).metadata.lock);
        expect(model.meshes.length).toBeGreaterThan(0);
        checkFraming(model);
        expect(model.mechanisms.controls.length).toBeGreaterThan(0);
        for (const control of model.mechanisms.controls)
          expect(motion.at(control).current).toBeCloseTo(control.initial);
      } finally {
        await telemetry.shutdown();
      }
    },
  );
}

it("frames a slide / hinge / retract chain from a nonzero authored position, refusing ambiguous phases", async () => {
  const telemetry = new Telemetry("test", false);
  try {
    const request = await capability.author(seed, suffix, fields);
    const { model } = await receiveFurniture(kit, { kind: "fresh", request }, signal, (phase) =>
      telemetry.observe(phase),
    );
    const member = model.mechanisms.controls[0]?.outputs[0]?.part;
    if (!member) throw Error("Missing moving mesh");
    // Deliberately use a non-catalog chain on real retained material ranges.
    // No extra signed access: only this camera and NullEngine see the overlay.
    const fixture = (start: number) => ({
      ...model,
      mechanisms: {
        schemaVersion: 1,
        controls: [
          {
            id: "fold",
            label: "Fold",
            initial: 0.68,
            durationTicks: 192,
            outputs: [
              { part: member, kind: "translate", delta: [0, 1.9, 0], phase: [0, 0.25] },
              {
                part: member,
                kind: "hinge",
                axis: [0, 0, 1],
                pivot: [0.17, 0.3, 0.4],
                radians: Math.PI * 1.15,
                phase: [start, 0.75],
              },
              { part: member, kind: "translate", delta: [0, 0, -1.17], phase: [0.75, 1] },
            ],
          },
        ],
      } as const,
    });
    checkFraming(fixture(0.25));
    expect(() => mechanismFrame(fixture(0.19))).toThrow("Uncertified inspection travel");
  } finally {
    await telemetry.shutdown();
  }
});
