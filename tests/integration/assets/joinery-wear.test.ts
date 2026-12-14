import { expect, it, vi } from "vitest";
import { AssetRegistry } from "@scenurgy/asset-runtime";
import { composePoses, type LocalPose, type PreparedAsset } from "@scenurgy/asset-sdk";
import { author, canonicalHash, parseDurableId, parseLocalId } from "@scenurgy/contracts";
import { floorPolicy as p, linkInteriorChair, linkInteriorTable } from "@scenurgy/interior-pack";
import {
  floorContext,
  furnishingGeneration,
  installedFurnishing,
} from "@scenurgy/interior-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import {
  joineryWearLanguage,
  openJoineryWear,
  readJoineryWearProjection,
  readRetainedJoineryWear,
  type JoineryWearGrant,
  type JoineryWearPorts,
  type RecordJoineryWear,
} from "../../../apps/client/assets/committed/joinery-wear";
import { floorFixture } from "../generation/floor-fixture";

const signal = new AbortController().signal;
const identifier = (s: string) => parseDurableId("wear:" + s, "");
const role = (id: string, type: string) => ({ id, type, reuse: "new" as const });

/** @param recipe - Actual assigned stock in the normal writer. @param child - Loose local member.
 * @returns Local centre of that measured stock, before it moves. */
function centre(recipe: PreparedAsset, child: string) {
  const parts = new Map(recipe.construction.parts.map((part) => [String(part.id), part]));
  let name: string | undefined = child;
  let pose: LocalPose = { position: [0, 0, 0], rotation: [0, 0, 0, 1] };
  while (name !== undefined) {
    const part = parts.get(name);
    if (!part) throw Error("Missing authored member frame");
    pose = composePoses(part.pose, pose);
    name = part.parent;
  }
  return pose.position;
}

it.each([
  { concrete: p.member, roleId: "chair", loose: "lowerSlat" },
  { concrete: p.station, roleId: "table", loose: "stretcher" },
])(
  "publishes only exact cumulative $roleId bond wear and recovers its pinned cap view",
  async (asset) => {
    // Both entities are produced by the ordinary furnishing World.Generate.
    // Neither its rules nor its draft may mint an effect grant.
    const known = await installedFurnishing();
    const fixture = await floorFixture(known);
    const { base, genesis, journal } = fixture;
    const ordinary = await furnishingGeneration(journal, fixture.operations);
    const generated = await ordinary.handle(
      {
        ...base,
        entities: [role("chair", p.member), role("table", p.station)],
        constraints: [
          author.require("seat", p.assigned, author.ref("table"), author.ref("chair")),
          author.require("chairForm", p.style, author.ref("chair"), "ladder"),
          author.require("tableForm", p.style, author.ref("table"), "trestle"),
        ],
      },
      signal,
    );
    if (generated.kind !== "Committed") throw Error("Expected ordinary furnishing publication");
    const owner = generated.outcome.bindings[asset.roleId];
    const sibling = generated.outcome.bindings[asset.roleId === "chair" ? "table" : "chair"];
    if (!owner || !sibling) throw Error("Expected two real owners");
    const original = await readRetainedJoineryWear(journal, journal.snapshot(), owner);
    const exactSibling = journal.read().asset(sibling);
    if (!original) throw Error("Expected retained installed stock");
    expect(original.predecessor).toBeNull();
    const { binding, prepared } = original;
    const local = parseLocalId(asset.loose, "");
    const graph = prepared.construction.fracture;
    if (graph.kind !== "local") throw Error("Expected explicitly pinned local fracture");
    const weights = graph.bonds
      .filter((b) => b.pieces.includes(local))
      .map((b) => ({ bond: b.id, weight: 1 }));
    expect(weights).toHaveLength(2);
    const [x, y] = centre(prepared, local);

    /** @returns Normal exact provider reads (effect metadata is never accepted from wire input). */
    const staticPorts = (): JoineryWearPorts => {
      const registry = new AssetRegistry(known.metadata, [
        linkInteriorChair(known.pin),
        linkInteriorTable(known.pin),
      ]);
      return {
        budget: { triangles: 10000, bytes: 2 * 1024 * 1024, work: 1_900_000 },
        read: async (current, capture) => {
          await Promise.resolve();
          if (
            current.binding.recipe.digest !== binding.recipe.digest ||
            capture.view.asset(owner) !== current.binding
          )
            return;
          return {
            source: registry.open(asset.concrete, current.prepared.provider, floorContext),
            floor: { frame: binding.frame, min: [-4, -4], max: [4, 4], height: 0 },
            scope: { min: [-4, 0, -4], max: [4, 3, 4] },
            preview: {
              aperture: { min: [x - 0.012, y - 0.004, -0.4], max: [x + 0.012, y + 0.004, 0.4] },
              move: [{ firstPiece: local, offset: [0, 0, 1.8] }],
            },
          };
        },
      };
    };
    const grant: JoineryWearGrant = {
      owner,
      world: genesis.world,
      timeline: genesis.timeline,
      continuity: floorContext.continuity,
      catalog: genesis.catalog,
      provider: prepared.provider,
      packageDigest: prepared.packageDigest,
      assetRecipe: prepared.digest,
    };
    const openPorts = staticPorts();
    const read = vi.fn((...args: Parameters<JoineryWearPorts["read"]>) => openPorts.read(...args));
    const host = openJoineryWear(journal, grant, { ...openPorts, read });

    const draft = (
      name: string,
      amount: number,
      expectedWear: RecordJoineryWear["expectedWear"],
      source = journal,
    ): RecordJoineryWear => ({
      op: "Asset.RecordJoineryWear",
      schemaVersion: 1,
      commandId: identifier(name),
      owner,
      world: genesis.world,
      timeline: genesis.timeline,
      catalog: genesis.catalog,
      assetRecipe: binding.recipe.digest,
      expectedRevision: source.head().revision,
      expectedWriterEpoch: source.head().writerEpoch,
      expectedWear,
      amount,
      target: { kind: "local", weights },
    });
    const pulse = draft("first", 0.5, null);
    const first = await host.handle(pulse, signal);
    expect(first).toMatchObject({
      kind: "Committed",
      outcome: { revision: 2, bindings: { stock: owner } },
    });
    const firstRead = await readRetainedJoineryWear(journal, journal.snapshot(), owner);
    if (!firstRead?.state || !firstRead.predecessor) throw Error("No checked sparse wear");
    const half = weights
      .map(({ bond }) => ({ bond, wear: 0.5 }))
      .sort((a, b) => (a.bond < b.bond ? -1 : 1));
    expect(firstRead.state.wear).toEqual(half);
    expect(await readJoineryWearProjection(journal, owner, openPorts, signal)).toBeUndefined();
    const reads = read.mock.calls.length;
    expect(
      await host.handle(
        {
          ...pulse,
          target: { kind: "local", weights: [...weights].reverse() },
        },
        signal,
      ),
    ).toMatchObject({ kind: "Duplicate" });
    expect(read.mock.calls.length).toBe(reads);
    await expect(host.handle({ ...pulse, amount: 0.75 }, signal)).rejects.toMatchObject({
      code: "CommandConflict",
    });
    await expect(host.handle({ ...pulse, owner: sibling }, signal)).rejects.toMatchObject({
      code: "Unauthorized",
    });
    expect(await host.handle(draft("zero", 0, firstRead.predecessor), signal)).toEqual({
      kind: "NoChange",
    });
    expect(await host.handle(draft("wrong-prior", 0.5, null), signal)).toEqual({
      kind: "Unknown",
      reason: "Stale",
    });
    const weak = openJoineryWear(journal, grant, {
      ...openPorts,
      read: async (...args) => {
        const scoped = await openPorts.read(...args);
        if (!scoped) return;
        return { floor: scoped.floor, scope: scoped.scope, source: scoped.source };
      },
    });
    const second = draft("second", 0.5, firstRead.predecessor);
    expect(await weak.handle(second, signal)).toEqual({
      kind: "Unknown",
      reason: "IncompleteContext",
    });
    expect(journal.receipt(second.commandId)).toBeUndefined();
    expect(journal.head().revision).toBe(2);

    expect(await host.handle(second, signal)).toMatchObject({
      kind: "Committed",
      outcome: { revision: 3 },
    });
    expect(journal.read().asset(owner)).toBe(binding);
    expect(journal.read().asset(sibling)).toBe(exactSibling);
    expect(journal.read().lastConstraint(sibling, joineryWearLanguage)).toBeUndefined();
    const wearBatches = journal.batches(undefined, 9).slice(1);
    expect(wearBatches.map((batch) => batch.events.map((e) => e.kind))).toEqual([
      ["Constraint.Append"],
      ["Constraint.Append"],
    ]);
    const latest = journal.read().lastConstraint(owner, joineryWearLanguage);
    expect(latest?.data).toEqual({
      version: 1,
      provider: prepared.provider,
      packageDigest: prepared.packageDigest,
      assetRecipe: prepared.digest,
      fractureRecipe: graph.recipe,
      prior: firstRead.predecessor,
      wear: half.map((r) => ({ ...r, wear: 1 })),
    });
    const originalView = await readJoineryWearProjection(journal, owner, openPorts, signal);
    expect(originalView?.caps.map((c) => c.bond)).toEqual(half.map((r) => r.bond));

    const archive = structuredClone(journal.captureRootCheckpoint());
    const cold = WorldJournal.recover(genesis, archive);
    const stop = cold.snapshot();
    const coldStored = await readRetainedJoineryWear(cold, stop, owner);
    expect(coldStored?.binding).toEqual(binding);
    expect(coldStored?.state?.wear.every((r) => r.wear === 1)).toBe(true);
    expect(await readJoineryWearProjection(cold, owner, staticPorts(), signal)).toEqual(
      originalView,
    );
    const noReplay = openJoineryWear(cold, grant, {
      ...openPorts,
      read: () => {
        throw Error("Duplicate must never read stock");
      },
    });
    expect(await noReplay.handle(second, signal)).toMatchObject({ kind: "Duplicate" });
    expect(cold.head()).toBe(stop.head);
    const fork = cold.fork(identifier("after-wear"));
    expect((await readRetainedJoineryWear(fork, fork.snapshot(), owner))?.state).toEqual(
      coldStored?.state,
    );
    expect(await readJoineryWearProjection(fork, owner, staticPorts(), signal)).toEqual(
      originalView,
    );

    // Shape-valid tampering after replay is not wear: recompute its body hash
    // deliberately so only the installed reader's monotonicity check can reject it.
    const altered = await Promise.all(
      archive.batches.map(async (batch) => {
        if (batch.revision !== 3) return batch;
        const e = batch.events[0];
        if (e?.kind !== "Constraint.Append") throw Error("Expected one original event");
        const data = { ...e.constraint.data, wear: half.map((r) => ({ ...r, wear: 0.125 })) };
        return {
          ...batch,
          events: [
            { ...e, constraint: { ...e.constraint, data, digest: await canonicalHash(data) } },
          ],
        };
      }),
    );
    const corrupt = WorldJournal.recover(genesis, { ...archive, batches: altered });
    await expect(readRetainedJoineryWear(corrupt, corrupt.snapshot(), owner)).rejects.toMatchObject(
      { code: "InvalidProposal" },
    );

    // Suppress a write even if the source reader can produce the old shape but
    // the writer changes during the prospective evidence read.
    const staleDraft = draft("writer-race", 0.5, coldStored?.predecessor ?? null, cold);
    const raced = openJoineryWear(cold, grant, {
      ...openPorts,
      read: async (...args) => {
        const old = await openPorts.read(...args);
        cold.acquireWriter();
        return old;
      },
    });
    expect(await raced.handle(staleDraft, signal)).toEqual({ kind: "Unknown", reason: "Stale" });
    expect(cold.receipt(staleDraft.commandId)).toBeUndefined();
    expect(cold.captureRootCheckpoint().batches).toEqual(archive.batches);
    expect(cold.captureRootCheckpoint().receipts).toEqual(archive.receipts);
  },
);
