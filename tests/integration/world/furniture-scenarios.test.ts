import { expect, it } from "vitest";
import {
  GenerationGateway,
  parseDurableId,
  parseWorldSeed,
  canonicalJson,
} from "@scenurgy/contracts";
import {
  furnitureWorldFields,
  furnitureWorldCatalogs,
} from "@scenurgy/furniture-pack/world/fields";
import { furnitureWorldScenarios } from "@scenurgy/furniture-pack/world/scenario";
import { installFurnitureInteractions } from "@scenurgy/furniture-pack/world/interactions";
import {
  InstalledWorldMechanisms,
  openInstalledWorldAccess,
} from "@scenurgy/world-host/world-access";
import type { WorldInteractionDraft } from "@scenurgy/world-host/world-access";
import { WorldJournal, sampleWorldMechanism } from "@scenurgy/world";
import type { WorldGenesis } from "@scenurgy/world";

const id = (text: string) => parseDurableId("proof:" + text, "");
const signal = new AbortController().signal;
const genesis = (catalog: string): WorldGenesis => ({
  world: id("world"),
  timeline: id("timeline"),
  seed: parseWorldSeed(1),
  catalog,
  revision: 0,
  writerEpoch: 1,
  nextSequence: 1,
});

it("lists one light form per independently installed receiver and retains both published drawer locks", async () => {
  const sources = await Promise.all(furnitureWorldScenarios.map((item) => item.installation()));
  expect(new Set(sources.map((item) => item.metadata.lock)).size).toBe(furnitureWorldFields.length);
  expect(furnitureWorldScenarios.map(({ id, label, fields }) => ({ id, label, fields }))).toEqual(
    furnitureWorldFields,
  );
  expect(furnitureWorldFields.map(({ id }) => id)).toContain("sideboard");
  expect(
    Object.fromEntries(
      furnitureWorldScenarios.map(({ id }, index) => [id, sources[index]?.metadata.lock]),
    ),
  ).toEqual(furnitureWorldCatalogs);
  const original = furnitureWorldScenarios.find((item) => item.id === "dresser");
  if (!original) throw Error("Missing retained receiver");
  const kit = await original.installation();
  expect((await installFurnitureInteractions()).metadata.lock).toBe(
    "80e9948e51302318d49693efc64132c07f23ea5fd15fddb3c6802f6d4160393e",
  );
  expect(kit.metadata.lock).toBe(
    "8565418957960d038d7b07d2e32333202a8a4950d224bb1785a6e39f80ffb1b1",
  );
  const basis = genesis(kit.metadata.lock);
  const draft = await original.draft(basis, {}, signal);
  const result = await new GenerationGateway(kit.metadata, original.authority(basis)).admit(
    canonicalJson(draft),
  );
  expect(result).toMatchObject({
    kind: "Admitted",
    hash: "80343df2977987323ac8bc7422271ea00b7758735be12a5e1147085507922a3e",
  });
});

for (const item of furnitureWorldScenarios) {
  it(
    "generates, operates and cold-reverses an independently addressed " +
      item.id +
      " through the public receiver",
    async () => {
      const kit = await item.installation();
      const initial = genesis(kit.metadata.lock);
      const installed = new InstalledWorldMechanisms([kit.interaction]);
      const layouts = [await item.capability()];
      const journal = new WorldJournal(initial);
      const edits = Object.fromEntries(
        item.fields.map(({ id, min, max, initial }, i) => [
          id,
          i % 3 === 0 ? max : i % 3 === 1 ? min : Number(initial),
        ]),
      );
      const draft = await item.draft(journal.head(), edits, signal);
      const approval = await new GenerationGateway(kit.metadata, item.authority(initial)).admit(
        canonicalJson(draft),
      );
      if (approval.kind !== "Admitted") throw Error("Missing approved joinery");
      expect(item.demand(approval.ir, initial)).toMatchObject(edits);
      expect(
        item.demand(approval.ir, { ...initial, timeline: id("notThisSender") }),
      ).toBeUndefined();
      const { owner } = item.scenario;
      let tick = 120;
      const actor = { installed, authorize: () => true, tick: () => tick };
      const access = openInstalledWorldAccess(journal, layouts, actor, {
        ...journal.snapshot(),
        hash: approval.hash,
      });
      await expect(access.handle(draft, signal)).resolves.toMatchObject({ kind: "Committed" });
      const live = await item.restore(journal, signal);
      if (!live) throw Error("Unverified receiver");
      expect(live.prepared.parameters).toMatchObject(edits);
      const controls = live.prepared.mechanisms.controls;
      expect(controls.length).toBeGreaterThan(0);
      const persistent = new Set<string>(live.prepared.construction.colliders.map((c) => c.part));
      for (const control of controls)
        expect(control.outputs.some((o) => persistent.has(o.part))).toBe(true);
      const selected = controls.at(-1);
      if (!selected?.path) throw Error("Missing address");
      const address = { owner, occurrencePath: selected.path, controlId: selected.id };
      const target = selected.initial < 0.5 ? 1 : 0;
      const request: WorldInteractionDraft = {
        schemaVersion: 1,
        op: "World.Interact",
        commandId: id("operate"),
        catalog: initial.catalog,
        world: initial.world,
        timeline: initial.timeline,
        expectedRevision: 1,
        address,
        action: { kind: "target", target },
      };
      await expect(access.handle(request, signal)).resolves.toMatchObject({ kind: "Committed" });
      await expect(access.handle(request, signal)).resolves.toMatchObject({ kind: "Duplicate" });
      const cold = WorldJournal.recover(initial, structuredClone(journal.captureRootCheckpoint()));
      const fork = cold.fork(id("continued"));
      const track = fork.read().mechanism(address);
      if (!track) throw Error("Missing child after fork");
      tick += 6;
      const partial = sampleWorldMechanism(track, tick);
      expect(partial).not.toBe(target);
      expect(partial).not.toBe(selected.initial);
      const continued = openInstalledWorldAccess(fork, layouts, actor);
      await expect(
        continued.handle(
          {
            ...request,
            commandId: id("back"),
            timeline: fork.head().timeline,
            expectedRevision: 2,
            action: { kind: "target", target: selected.initial },
          },
          signal,
        ),
      ).resolves.toMatchObject({ kind: "Committed" });
      const resumed = WorldJournal.recoverFork(cold, structuredClone(fork.captureForkCheckpoint()));
      expect((await item.restore(resumed, signal))?.built.recipe).toBe(live.built.recipe);
      expect(resumed.read().mechanism(address)).toMatchObject({
        from: partial,
        to: selected.initial,
      });
      for (const other of controls.slice(0, -1)) {
        expect(
          resumed
            .read()
            .mechanism({ owner, occurrencePath: other.path ?? [], controlId: other.id }),
        ).toBeUndefined();
      }
      const unrelated = furnitureWorldScenarios.find((candidate) => candidate !== item);
      expect(await unrelated?.restore(resumed, signal)).toBeUndefined();
    },
    10000,
  );
}

it("denies an interactive scenario with all moving parts removed before taking a claim", async () => {
  const item = furnitureWorldScenarios.find((entry) => entry.id === "bookcase");
  if (!item) throw Error("Expected a cabinet with optional doors");
  const kit = await item.installation();
  const journal = new WorldJournal(genesis(kit.metadata.lock));
  const draft = await item.draft(journal.head(), { doors: 1 }, signal);
  const joinery = draft.constraints[0];
  if (!joinery || typeof joinery.args[1] !== "string") throw Error("Missing physical dimensions");
  const data = JSON.parse(joinery.args[1]) as Record<string, unknown>;
  const input = {
    ...draft,
    constraints: [{ ...joinery, args: [joinery.args[0], canonicalJson({ ...data, doors: 0 })] }],
  };
  const access = openInstalledWorldAccess(journal, [await item.capability()]);
  await expect(access.handle(input, signal)).rejects.toMatchObject({ code: "InvalidRequirement" });
  expect(journal.captureRootCheckpoint().receipts).toHaveLength(0);
  await expect(access.handle(draft, signal)).resolves.toMatchObject({ kind: "Committed" });
});
