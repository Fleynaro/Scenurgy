import { expect, it } from "vitest";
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
