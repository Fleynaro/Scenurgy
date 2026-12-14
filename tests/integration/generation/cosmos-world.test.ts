import { describe, expect, it, vi } from "vitest";
import { hashAssetRecipe, validatePreparedAsset } from "@scenurgy/asset-sdk";
import {
  canonicalHash,
  canonicalJson,
  GenerationGateway,
  parseDurableId,
  parseWorldSeed,
} from "@scenurgy/contracts";
import type { GenerationDraft } from "@scenurgy/contracts";
import gallery from "@scenurgy/cosmos-pack/gallery";
import {
  cosmosWorld,
  cosmosDraft,
  cosmosAuthority,
  cosmosIds,
  cosmosPresentation,
  cosmosCapability,
  restoreCosmos,
  readCosmosLayout,
  decodeSpaceLayout,
} from "@scenurgy/cosmos-pack/world";
import type { CosmosMaterializer, SpaceLayout } from "@scenurgy/cosmos-pack/world";
import { InstalledLayoutRegistry } from "@scenurgy/generation";
import { WorldJournal } from "@scenurgy/world";
import type { WorldEvent } from "@scenurgy/world";

const signal = new AbortController().signal;
const layout: SpaceLayout = {
  metresPerUnit: 5000,
  originM: [8e16, -50, 80],
  minimumGapM: 100,
  sky: { preset: 2 },
  atlas: { referenceRadiusM: 2000, referenceSize: 0.8, distancePower: 0.6, sizePower: 0.3 },
  bodies: [
    {
      id: "follower",
      builder: "small-body",
      radiusM: 390,
      parent: "anchor",
      rotationDeg: [0, 45, 36],
      orbit: { semiMajorAxisM: 14000, eccentricity: 0.25, meanAnomalyDeg: 0, centralMassKg: 2e16 },
    },
    {
      id: "anchor",
      builder: "small-body",
      radiusM: 2200,
      atM: [8e16, -50, 80],
      values: { seed: 33 },
    },
  ],
};
async function fresh() {
  const { catalog } = await cosmosWorld();
  const genesis = {
    world: parseDurableId("world:celestial", ""),
    timeline: parseDurableId("timeline:root", ""),
    catalog,
    seed: parseWorldSeed("29874928374092837409283749028374412"),
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  };
  return { genesis, journal: new WorldJournal(genesis) };
}
async function installed(materializer?: CosmosMaterializer) {
  return new InstalledLayoutRegistry([await cosmosCapability(materializer)]);
}
async function publish(input: SpaceLayout = layout) {
  const local = await fresh(),
    service = await installed();
  const draft = cosmosDraft(local.genesis, input);
  const result = await service.handle(local.journal, canonicalJson(draft), signal);
  expect(result.kind).toBe("Committed");
  return { ...local, service, draft, cut: local.journal.captureRootCheckpoint() };
}
async function cancel(journal: WorldJournal, id: string) {
  const { world, timeline, catalog, writerEpoch } = journal.head();
  const commandId = parseDurableId(id, "");
  const intent = { world, timeline, catalog, commandId, hash: await canonicalHash({ commandId }) };
  const claimed = journal.begin(intent, {
    world,
    timeline,
    continuity: cosmosIds.continuity,
    roles: [],
    genesisTypes: [],
    subjectGenesis: [],
    destroyIds: [],
  });
  expect(claimed.kind).toBe("Attempt");
  journal.cancelCommand(intent, { ...intent, writerEpoch });
}

describe("Authoritative astronomical arrangement", () => {
  it("admits one explicit hard request and commits exactly one entity and binding under the reviewed hash", async () => {
    const { genesis, journal } = await fresh();
    const { metadata, packageDigest } = await cosmosWorld(),
      service = await installed();
    const draft = cosmosDraft(genesis, layout);
    const renamed: GenerationDraft = {
      ...draft,
      entities: [{ id: "field", type: cosmosIds.type, reuse: "new" }],
      constraints: [
        {
          id: "position",
          op: cosmosIds.operation,
          args: [{ ref: "field" }, canonicalJson(layout)],
        },
      ],
    };
    const command = canonicalJson(renamed);
    const admitted = await new GenerationGateway(metadata, cosmosAuthority(genesis)).admit(command);
    if (admitted.kind !== "Admitted") throw Error("Not admitted");
    expect(admitted.ir.expectedRevision).toBe(0);
    expect(readCosmosLayout(admitted.ir)).toEqual(layout);
    const result = await service.handle(journal, command, signal, {
      ...journal.snapshot(),
      hash: admitted.hash,
    });
    expect(result).toMatchObject({
      kind: "Committed",
      outcome: { hash: admitted.hash, revision: 1, bindings: { field: cosmosIds.owner } },
    });
    const birth = journal.birthBatch(cosmosIds.owner);
    expect(birth?.events.map((e) => e.kind)).toEqual(["Entity.Genesis", "Asset.Bind"]);
    expect(journal.head()).toMatchObject({ revision: 1, commandCursor: 1, nextSequence: 3 });
    const binding = journal.read().asset(cosmosIds.owner);
    if (!binding) throw Error("No celestial binding");
    expect(binding).toMatchObject({
      frame: cosmosIds.frame,
      owner: cosmosIds.owner,
      pose: { position: layout.originM },
      recipe: {
        catalog: genesis.catalog,
        provider: cosmosIds.provider,
        worldSeed: genesis.seed,
        packageDigest,
      },
    });
    const assembly = validatePreparedAsset(binding.recipe).construction;
    expect(assembly.parts.map((p) => p.id)).toEqual(["anchor", "follower"]);
    expect(assembly.parts[1]?.pose.position).toEqual([10500, 0, 0]);
    expect(assembly.colliders).toEqual([]);
    expect(assembly.lods[0]?.maxTriangles).toBeGreaterThan(0);
    const read = await restoreCosmos(journal, signal);
    expect(read?.placements[1]?.relativeM).toEqual([10500, 0, 0]);
    expect(read?.placements[1]?.displayCenter[0]).toBeCloseTo(2.1 ** 0.6);
    expect(read?.measurements).toHaveLength(2);
    expect(
      read?.measurements.every(
        (m) =>
          m.triangles > 0 && m.bytes > 0 && m.outerRadiusM > 0 && m.geometryDigest.length === 64,
      ),
    ).toBe(true);
    expect(read?.layout.seed).toBeTypeOf("number");
    const checkpoint = journal.captureRootCheckpoint();
    expect(await service.handle(journal, command, signal)).toMatchObject({
      kind: "GenerationFinalized",
    });
    expect(journal.captureRootCheckpoint()).toEqual(checkpoint);
    await expect(
      service.handle(journal, cosmosDraft(genesis, layout, "cosmos:second"), signal),
    ).rejects.toMatchObject({ code: "StaleRevision" });
  });

  it("retains SI geometry across a cold root, two inherited timelines and a receipt-only command", async () => {
    const { genesis, journal } = await fresh();
    await cancel(journal, "cosmos:cancelled");
    const draft = cosmosDraft(genesis, { ...layout, seed: 0 });
    const service = await installed();
    expect((await service.handle(journal, draft, signal)).kind).toBe("Committed");
    const freshRead = await restoreCosmos(journal, signal);
    expect(freshRead?.layout.seed).toBe(0);
    const cold = WorldJournal.recover(genesis, structuredClone(journal.captureRootCheckpoint()));
    const branch = cold.fork(parseDurableId("branch:one", ""));
    const nested = branch.fork(parseDurableId("branch:two", ""));
    const reopened = WorldJournal.recoverFork(branch, {
      head: nested.head(),
      batches: [],
      receipts: [],
    });
    const before = reopened.head();
    const restored = await restoreCosmos(reopened, signal);
    expect(restored).toEqual(freshRead);
    expect(restored?.provenance).toMatchObject({
      timeline: genesis.timeline,
      commandCursor: 2,
      revision: 1,
      firstSequence: 1,
    });
    expect(reopened.head()).toBe(before);
    await expect(
      service.handle(reopened, cosmosDraft(before, layout, "cosmos:fork"), signal),
    ).rejects.toMatchObject({ code: "Unauthorized" });
    expect(reopened.head()).toBe(before);
  });

  it("checks the real Sun and eight planets without treating guides, atlas coordinates or sky as physical evidence", async () => {
    const solar = gallery.find((b) => b.id === "space-system")?.presets[0]?.values.layout;
    if (typeof solar !== "string") throw Error("Missing Solar example");
    const { journal } = await publish(decodeSpaceLayout(solar));
    const read = await restoreCosmos(journal, signal);
    if (!read) throw Error("No remeasured Solar assembly");
    expect(cosmosPresentation(read.layout)).toMatchObject({
      projection: "atlas",
      showOrbits: true,
      starfield: true,
    });
    expect(read.measurements).toHaveLength(9);
    expect(read.measurements.find((m) => m.id === "Earth")?.primaryRadiusM).toBe(6_371_000);
    const neptune = read.placements.find((p) => p.id === "Neptune");
    if (!neptune) throw Error("Missing Neptune");
    expect(Math.hypot(...neptune.centerM)).toBeGreaterThan(4e12);
    expect(Math.hypot(...neptune.displayCenter)).toBeLessThan(10);
    const binding = journal.read().asset(cosmosIds.owner);
    if (!binding) throw Error("No solar binding");
    expect(
      validatePreparedAsset(binding.recipe).construction.parts.find((p) => p.id === "Neptune")?.pose
        .position,
    ).toEqual(neptune.centerM);
  }, 15000);

  it("rejects unsupported commands, malformed placement, cycles, bad child controls and geometric conflicts before publication", async () => {
    const { genesis, journal } = await fresh(),
      service = await installed();
    const valid = cosmosDraft(genesis, layout);
    const { expectedRevision, ...unfenced } = valid;
    expect(expectedRevision).toBe(0);
    const invalid = (text: string) => ({
      ...valid,
      constraints: [{ id: "a", op: cosmosIds.operation, args: [{ ref: "system" }, text] }],
    });
    const alone = { id: "a", builder: "small-body", atM: [0, 0, 0], radiusM: 50 };
    const cases = [
      unfenced,
      invalid("null"),
      invalid('{"bodies":[],"bodies":[]}'),
      invalid(canonicalJson({ metresPerUnit: 1, bodies: [{ ...alone, atM: [1, 2] }] })),
      invalid(canonicalJson({ metresPerUnit: 1, bodies: [{ ...alone, parent: "a" }] })),
      invalid(canonicalJson({ metresPerUnit: 1, bodies: [{ ...alone, builder: "unknown" }] })),
      invalid(canonicalJson({ metresPerUnit: 1, bodies: [{ ...alone, values: { missing: 1 } }] })),
      invalid(
        canonicalJson({ metresPerUnit: 1, minimumGapM: 0, bodies: [alone, { ...alone, id: "b" }] }),
      ),
    ];
    for (const [i, rejected] of cases.entries()) {
      const command = { ...rejected, commandId: "test:invalid-" + String(i) };
      const before = journal.snapshot();
      expect((await service.handle(journal, command, signal)).kind).toBe("Unresolved");
      expect(journal.snapshot()).toEqual(before);
      expect(journal.receipt(parseDurableId(command.commandId, ""))).toBeUndefined();
    }
    await expect(restoreCosmos(journal, signal)).resolves.toBeUndefined();
    expect(() => cosmosDraft(genesis, { ...layout, originM: [NaN, 0, 1] })).toThrow();
  });

  it("drops a valid but modified worker result at F11, without publishing a partial root or minting a receipt", async () => {
    const { genesis, journal } = await fresh(),
      command = cosmosDraft(genesis, layout);
    const before = journal.snapshot(),
      service = await installed(shifted);
    await expect(service.handle(journal, command, signal)).rejects.toMatchObject({
      code: "InvalidProposal",
    });
    expect(journal.snapshot()).toEqual(before);
    expect(journal.birthBatch(cosmosIds.owner)).toBeUndefined();
    expect(journal.read().asset(cosmosIds.owner)).toBeUndefined();
    expect(journal.receipt(parseDurableId(command.commandId, ""))).toBeUndefined();
    // The standard coordinator retires the failed attempt but retains its command hash.
    // An unresolved claim must block checkpointing until a matching retry or cancellation.
    expect(() => journal.captureRootCheckpoint()).toThrow(/unresolved/);
    const ordinary = await installed();
    expect((await ordinary.handle(journal, command, signal)).kind).toBe("Committed");
    expect(await restoreCosmos(journal, signal, shifted)).toBeUndefined();
    expect(await restoreCosmos(journal, signal, worker)).toEqual(
      await restoreCosmos(journal, signal),
    );
  });

  it("keeps projection scale, display tier overrides and star shell out of body-local SI evidence", async () => {
    const alternative: SpaceLayout = {
      ...layout,
      metresPerUnit: 3000,
      sky: { preset: 1 },
      atlas: { distancePower: 0.4, sizePower: 0.8, referenceRadiusM: 300, referenceSize: 0.1 },
      bodies: layout.bodies.map((b) => ({ ...b, values: { ...b.values, lod: "far" } })),
    };
    const original = await publish(),
      other = await publish(alternative);
    const a = await restoreCosmos(original.journal, signal),
      b = await restoreCosmos(other.journal, signal);
    if (!a || !b) throw Error("Missing astronomical samples");
    expect(a.placements.map((p) => p.centerM)).toEqual(b.placements.map((p) => p.centerM));
    expect(a.placements.map((p) => p.displayCenter)).not.toEqual(
      b.placements.map((p) => p.displayCenter),
    );
    expect(a.measurements).toEqual(b.measurements);
    expect(a.recipeDigest).not.toBe(b.recipeDigest);
  });

  it("fails closed on missing receipt evidence, altered binding or a different birth address", async () => {
    const { genesis, cut } = await publish();
    const legacy = WorldJournal.replay(genesis, cut.batches, cut.head.writerEpoch);
    expect(await restoreCosmos(legacy, signal)).toBeUndefined();
    const graft = {
      world: parseDurableId("other:world", ""),
      timeline: parseDurableId("other:timeline", ""),
    };
    const moved = WorldJournal.recover(
      { ...genesis, ...graft },
      {
        head: { ...cut.head, ...graft },
        batches: cut.batches.map((b) => ({ ...b, ...graft })),
        receipts: cut.receipts.map((r) => ({ ...r, ...graft })),
      },
    );
    expect(await restoreCosmos(moved, signal)).toBeUndefined();
    const batch = cut.batches[0];
    if (!batch) throw Error("No birth");
    const altered: WorldEvent[] = [];
    for (const e of batch.events) {
      if (e.kind !== "Asset.Bind") {
        altered.push(e);
        continue;
      }
      // A structurally valid, freshly hashed recipe is not proof of the accepted layout.
      const replace = { ...e.binding.recipe, layout: { ...layout, seed: 21 } };
      const { digest, ...data } = replace;
      const next = await hashAssetRecipe(data);
      expect(next).not.toBe(digest);
      altered.push({
        kind: "Asset.Bind",
        binding: { ...e.binding, recipe: { ...data, digest: next } },
      });
    }
    const cold = WorldJournal.recover(genesis, {
      ...cut,
      batches: [{ ...batch, events: altered }],
    });
    expect(cold.read().entity(cosmosIds.owner)?.status).toBe("live");
    expect(await restoreCosmos(cold, signal)).toBeUndefined();
  });

  it("fences stale reads and a fork with an obsolete receipt cursor even when the semantic revision is unchanged", async () => {
    const { genesis, journal } = await publish();
    const stale = restoreCosmos(journal, signal);
    journal.acquireWriter();
    expect(await stale).toBeUndefined();
    const earlier = journal.captureRootCheckpoint(),
      branch = journal.fork(parseDurableId("branch:before", ""));
    await cancel(journal, "cosmos:later-cancellation");
    const later = journal.captureRootCheckpoint();
    expect(later.head.revision).toBe(earlier.head.revision);
    expect(later.head.commandCursor).toBe(earlier.head.commandCursor + 1);
    expect(() =>
      WorldJournal.recoverFork(WorldJournal.recover(genesis, later), {
        head: branch.head(),
        batches: [],
        receipts: [],
      }),
    ).toThrow(/cursor/);
    expect(await restoreCosmos(WorldJournal.recover(genesis, later), signal)).toBeDefined();
  });

  it("cancels speculative work and refuses an uninstalled recipient before invoking another provider", async () => {
    const { genesis, journal } = await fresh(),
      draft = cosmosDraft(genesis, layout),
      stop = new AbortController();
    const build = vi.fn<CosmosMaterializer>((id, values, life) => {
      stop.abort();
      return worker(id, values, life);
    });
    const service = await installed(build);
    await expect(service.handle(journal, draft, stop.signal)).rejects.toThrow();
    expect(journal.head()).toMatchObject({ revision: 0, commandCursor: 0 });
    expect(build).toHaveBeenCalledTimes(1);
    const foreign = new WorldJournal({ ...genesis, catalog: "f".repeat(64) });
    expect(
      await service.handle(foreign, { ...draft, catalog: foreign.head().catalog }, signal),
    ).toMatchObject({ kind: "Unresolved", reason: "Unsupported" });
    expect(build).toHaveBeenCalledTimes(1);
  });
});

const worker: CosmosMaterializer = (id, values, life) => {
  life.throwIfAborted();
  const builder = gallery.find((b) => b.id === id);
  if (!builder) throw Error("Provider not present");
  return builder.build(values);
};
const shifted: CosmosMaterializer = async (id, values, life) => {
  const source = await worker(id, values, life);
  return {
    ...source,
    meshes: source.meshes.map((m) => ({ ...m, positions: m.positions.map((x) => x * 1.02) })),
  };
};
