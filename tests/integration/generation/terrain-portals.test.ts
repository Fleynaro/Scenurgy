import {
  canonicalHash,
  canonicalJson,
  GenerationGateway,
  parseDurableId,
  parseWorldSeed,
} from "@scenurgy/contracts";
import type { GenerationDraft, Vec3 } from "@scenurgy/contracts";
import { SubtractiveVolumeBuilder } from "@scenurgy/nature-pack";
import { WorldJournal } from "@scenurgy/world";
import {
  installedTerrainPortals,
  terrainPortalDraft,
  terrainPortalInputAuthority,
  terrainPortalGeneration,
  restoreTerrainPortal,
  portalIds,
} from "@scenurgy/nature-pack/portals";
import type { PortalDemand } from "@scenurgy/nature-pack/portals";
import { describe, expect, it } from "vitest";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { placeRemoteClaims } from "./occupied-fixture";
import { withNativeContacts } from "../physics/native-contact-chamber";
import { publishedPrefix, staticPublicationCases } from "./publication-fence-fixture";

const west: PortalDemand = { from: [2, 9.5], to: [10, 9.5], widthM: 3, headroomM: 3 };
const south: PortalDemand = { from: [9, 2], to: [9, 11], widthM: 2, headroomM: 2 };
const signal = new AbortController().signal;
async function fresh() {
  const { catalog } = await installedTerrainPortals();
  const genesis = {
    world: parseDurableId("test:rock", ""),
    timeline: parseDurableId("test:main", ""),
    catalog,
    seed: parseWorldSeed(41007),
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  };
  return { genesis, journal: new WorldJournal(genesis) };
}

describe("World.Generate: a checked durable terrain opening", () => {
  it.each([
    { axis: "x", demand: west },
    { axis: "z", demand: south },
  ] as const)(
    "reopens and traverses the independently recovered $axis passage without the original request",
    async ({ axis, demand }) => {
      const { genesis, journal } = await fresh(),
        draft = terrainPortalDraft(journal.head(), demand);
      // Local role/shape/constraint spelling is not an ID understood by the physical materializer.
      const renamed: GenerationDraft = {
        ...draft,
        entities: [{ id: "mine", type: portalIds.type, reuse: "new" }],
        shapes: { myOwnPath: { kind: "path", vertices: [demand.from, demand.to] } },
        constraints: [
          {
            id: "opening",
            op: portalIds.operation,
            args: [
              { ref: "mine" },
              { shape: "myOwnPath" },
              { value: 100 * demand.widthM, unit: "cm" },
              { value: demand.headroomM, unit: "m" },
            ],
          },
        ],
      };
      // GUI preview must use the exact same trusted address and catalog as the eventual writer,
      // while remaining incapable of creating even a command receipt on its own.
      const { metadata } = await installedTerrainPortals();
      const preview = new GenerationGateway(metadata, terrainPortalInputAuthority(genesis));
      const reviewed = await preview.admit(canonicalJson(renamed));
      if (reviewed.kind !== "Admitted") throw Error("Expected a canonical generation preview");
      expect(journal.head().commandCursor).toBe(0);
      const coordinator = await terrainPortalGeneration(journal);
      const result = await coordinator.handle(canonicalJson(renamed), signal);
      expect(result).toMatchObject({
        kind: "Committed",
        outcome: { revision: 1, hash: reviewed.hash, bindings: { mine: portalIds.owner } },
      });
      const prefix = publishedPrefix(journal);
      expect(prefix.batches[0]?.events.map((e) => e.kind)).toEqual([
        "Entity.Genesis",
        "Reservation.Claim",
        "Asset.Bind",
      ]);
      // The player opens a NEW writer after loading opaque root data. Rematerialize the actual
      // triangles from this continuation, not from the still-available root's request or mesh.
      const cold = WorldJournal.recover(genesis, prefix),
        fork = cold.fork(parseDurableId("test:resumed", "")),
        actual = await restoreTerrainPortal(fork, signal);
      if (!actual) throw Error("No recovered portal from paired durable history");
      expect(actual.provenance).toEqual({
        world: genesis.world,
        timeline: genesis.timeline,
        revision: 1,
        firstSequence: 1,
        commandCursor: 1,
        commandId: renamed.commandId,
      });
      expect(actual.placement).toEqual(demand);
      expect(actual.actualPath).toEqual({ kind: "path", vertices: [demand.from, demand.to] });
      expect(actual.passage.axis).toBe(axis);
      expect(actual.metrics).toMatchObject({
        portalPlaneMm: 5000,
        clearWidthMm: demand.widthM * 1000,
        headroomMm: demand.headroomM * 1000,
      });
      expect(actual.witness).toBe(cold.read().reservation(portalIds.claim)?.witness);
      const floor = actual.metrics.floorMm / 1000,
        mid = floor + 0.91;
      // One physical sweep crosses the gate using the *cold* welded collider. Omitted subdivisions,
      // an invisible plug or a lost roof are not covered by reading an earlier semantic receipt.
      await withNativeContacts(
        {
          frame: actual.frame,
          covered: { min: [0, -2, 0], max: [12, 7, 12] },
          bodies: [{ owner: actual.owner, contact: actual.mesh.collision }],
          profile: { radius: 0.35, height: 1.8, maxDistance: 11, endpointError: 1e-5 },
        },
        (probe) => {
          const point = (along: number, y: number): Vec3 =>
            axis === "x" ? [along, y, demand.from[1]] : [demand.from[0], y, along];
          const from = point(2.5, mid),
            to = point(9.5, mid);
          for (const hit of [probe.sweep(from, to), probe.sweep(to, from)])
            expect(hit.kind).toBe("Clear");
          for (const x of [3, 4.99, 5.01, 8])
            expect(probe.ray(point(x, floor + 0.25), point(x, floor - 0.25))).toMatchObject({
              kind: "Hit",
              owner: actual.owner,
            });
          const interior = probe.ray(point(7, floor + 1), point(7, floor + demand.headroomM + 0.5));
          expect(interior.kind).toBe("Hit");
          if (interior.kind === "Hit")
            expect(interior.position[1]).toBeCloseTo(floor + demand.headroomM, 4);
        },
      );
      const unchanged = publishedPrefix(fork);
      const child = await terrainPortalGeneration(fork);
      // Neither a copied parent command nor a correctly addressed, fresh ID can authorize a
      // write under this read-only family on the child. Historical receipts stay with the parent.
      for (const command of [renamed, terrainPortalDraft(fork.head(), demand, "rock:new")])
        await expect(child.handle(command, signal)).rejects.toMatchObject({ code: "Unauthorized" });
      expect(publishedPrefix(fork)).toEqual(unchanged);
      const retry = await terrainPortalGeneration(cold);
      expect(await retry.handle(renamed, signal)).toMatchObject({ kind: "GenerationFinalized" });
      expect(publishedPrefix(cold)).toEqual(prefix);
    },
  );
  it.each([false, true])(
    "surveys foreign occupied columns and preserves the original section on reuse (blocked %s)",
    async (blocked) => {
      const { genesis, journal } = await fresh();
      const { world, timeline, catalog } = genesis;
      const owner = parseDurableId("other:structure", ""),
        id = parseDurableId("other:claim", "");
      const draft = terrainPortalDraft(journal.head(), west);
      const frame = parseDurableId(draft.scope.frame, "");
      const bounds = { min: [blocked ? 11 : 12, 2], max: [14, 3] } as const;
      const witness = await canonicalHash([owner, bounds]);
      const claim = {
        id,
        obligation: id,
        owner,
        frame,
        bounds,
        witness,
        catalog,
        verifiedRevision: 1,
      };
      const prior = journal.begin(
        { world, timeline, catalog, hash: witness, commandId: parseDurableId("other:protect", "") },
        {
          world,
          timeline,
          continuity: portalIds.continuity,
          genesisTypes: ["other:Structure"],
          roles: [],
          subjectGenesis: [],
          destroyIds: [],
          planarClaims: [{ ...claim }],
        },
      );
      if (prior.kind !== "Attempt") throw Error("Expected foreign publication");
      journal.commit(
        await journal.prepare(
          prior.attempt,
          {
            bindings: {},
            events: [
              { kind: "Entity.Genesis", entity: { id: owner, types: ["other:Structure"] } },
              { kind: "Reservation.Claim", reservation: claim },
            ],
          },
          ({ after }) => canonicalJson(after.reservation(id)) === canonicalJson(claim),
        ),
      );
      const before = journal.snapshot();
      const run = await terrainPortalGeneration(journal);
      const result = await run.handle(draft, signal);
      if (blocked) {
        expect(result).toEqual({ kind: "Unresolved", reason: "RejectedAssignment" });
        expect(journal.snapshot()).toEqual(before);
        return;
      }
      expect(result).toMatchObject({ kind: "Committed", outcome: { revision: 2 } });
      const written = journal.snapshot();
      const compatible = terrainPortalDraft(
        written.head,
        { ...west, headroomM: 2 },
        "test:remeasure",
      );
      const reuse = {
        ...compatible,
        entities: [
          {
            id: "section",
            type: portalIds.type,
            reuse: "existing-only",
            worldRef: portalIds.owner,
          },
        ],
      };
      expect(await run.handle(reuse, signal)).toMatchObject({
        kind: "Committed",
        outcome: { revision: 2, bindings: { section: portalIds.owner } },
      });
      expect(journal.read()).toBe(written.view);
      expect(journal.head().commandCursor).toBe(3);
      const cold = WorldJournal.recover(genesis, journal.captureRootCheckpoint());
      const impossible = terrainPortalDraft(written.head, south, "test:other-direction");
      expect(await run.handle({ ...impossible, entities: reuse.entities }, signal)).toEqual({
        kind: "Unresolved",
        reason: "RejectedAssignment",
      });
      expect(journal.read().reservation(id)).toBe(before.view.reservation(id));
      expect(await restoreTerrainPortal(cold, signal)).toMatchObject({
        placement: west,
        provenance: { revision: 2, firstSequence: 3 },
      });
      expect(cold.batchAtRevision(2)).toEqual(journal.batchAtRevision(2));
      expect(await (await terrainPortalGeneration(cold)).handle(reuse, signal)).toMatchObject({
        kind: "GenerationFinalized",
      });
    },
  );
  it("uses the original receipt and event coordinates through successive forks, not the immediate parent", async () => {
    const { genesis, journal } = await fresh();
    const head = journal.head(),
      commandId = parseDurableId("test:discard", "");
    const discarded = {
      world: head.world,
      timeline: head.timeline,
      catalog: head.catalog,
      commandId,
      hash: await canonicalHash({ discarded: commandId }),
    };
    // A legitimate terminal cancellation consumes cursor one but no geometry/revision. The
    // original catalog/command receipt cannot be found by assuming revision === receipt cursor.
    const claim = journal.begin(discarded, {
      world: head.world,
      timeline: head.timeline,
      continuity: portalIds.continuity,
      roles: [],
      genesisTypes: [],
      subjectGenesis: [],
      destroyIds: [],
    });
    expect(claim.kind).toBe("Attempt");
    journal.cancelCommand(discarded, { ...discarded, writerEpoch: head.writerEpoch });
    const draft = terrainPortalDraft(head, west, "test:publish");
    expect(await (await terrainPortalGeneration(journal)).handle(draft, signal)).toMatchObject({
      kind: "Committed",
    });
    const root = WorldJournal.recover(genesis, journal.captureRootCheckpoint());
    const first = root.fork(parseDurableId("test:first", ""));
    const nested = first.fork(parseDurableId("test:next", ""));
    expect(
      nested.inheritedReceipt(first.head().timeline, parseDurableId(draft.commandId, "")),
    ).toBeUndefined();
    // Drop the nested writer too: recover its exact remote parent reference and empty local tail.
    const reopened = WorldJournal.recoverFork(first, {
      head: nested.head(),
      batches: [],
      receipts: [],
    });
    expect(await restoreTerrainPortal(reopened, signal)).toMatchObject({
      witness: root.read().reservation(portalIds.claim)?.witness,
      provenance: {
        timeline: genesis.timeline,
        revision: 1,
        commandCursor: 2,
        commandId: draft.commandId,
      },
    });
    expect(reopened.head().commandCursor).toBe(2);
  });

  it("rejects a plausible cross-world or cross-timeline archive and a reordered publication with the same live projection", async () => {
    const { genesis, journal } = await fresh();
    const draft = terrainPortalDraft(journal.head(), west);
    await (await terrainPortalGeneration(journal)).handle(draft, signal);
    const prefix = journal.captureRootCheckpoint();
    const grafts = [
      { world: genesis.world, timeline: parseDurableId("test:other-timeline", "") },
      { world: parseDurableId("test:other-world", ""), timeline: genesis.timeline },
    ];
    for (const address of grafts) {
      // The containers and receipt/batch pair agree; generic World recovery alone cannot
      // detect a material certificate from the old address. The physical witness must refuse.
      const graft = WorldJournal.recover(
        { ...genesis, ...address },
        {
          head: { ...prefix.head, ...address },
          receipts: prefix.receipts.map((r) => ({ ...r, ...address })),
          batches: prefix.batches.map((b) => ({ ...b, ...address })),
        },
      );
      const fork = graft.fork(parseDurableId("test:reader", ""));
      expect(fork.read().entity(portalIds.owner)?.status).toBe("live");
      expect(await restoreTerrainPortal(fork, signal)).toBeUndefined();
    }
    // The pure World reducer allows an owner and its binding/claim to appear in any order
    // in a single batch; this installation only vouches for its exact F11 transaction.
    const reordered = WorldJournal.recover(genesis, {
      ...prefix,
      batches: prefix.batches.map((b) => ({ ...b, events: [...b.events].reverse() })),
    });
    expect(reordered.read().reservation(portalIds.claim)).toEqual(
      journal.read().reservation(portalIds.claim),
    );
    expect(await restoreTerrainPortal(reordered, signal)).toBeUndefined();
  });

  it("does not release a stale mesh or turn retained recipe data on a tombstone into live geometry", async () => {
    const { genesis, journal } = await fresh();
    const draft = terrainPortalDraft(journal.head(), south);
    await (await terrainPortalGeneration(journal)).handle(draft, signal);
    const original = WorldJournal.recover(genesis, journal.captureRootCheckpoint());
    const child = original.fork(parseDurableId("test:changes", ""));
    const stale = restoreTerrainPortal(child, signal);
    child.acquireWriter(); // The hash/rebuild yields; a lease that started earlier no longer owns the result.
    expect(await stale).toBeUndefined();
    expect((await restoreTerrainPortal(child, signal))?.placement).toEqual(south);
    // An independently authorized World lifecycle command, NOT the portal adapter, can destroy
    // the owner; its historical recipe and immutable reservation still exist on the projection.
    const { world, timeline, catalog } = child.head();
    const deletion = {
      world,
      timeline,
      catalog,
      commandId: parseDurableId("test:remove", ""),
      hash: await canonicalHash({ deleted: portalIds.owner }),
    };
    const open = child.begin(deletion, {
      world,
      timeline,
      continuity: portalIds.continuity,
      genesisTypes: [],
      subjectGenesis: [],
      destroyIds: [portalIds.owner],
      roles: [],
    });
    if (open.kind !== "Attempt") throw Error("No new lifecycle command");
    const before = child.head().revision;
    child.commit(
      await child.prepare(
        open.attempt,
        {
          events: [{ kind: "Entity.Destroy", entity: portalIds.owner }],
          bindings: {},
        },
        (check) =>
          check.head.revision === before &&
          check.before.entity(portalIds.owner)?.status === "live" &&
          check.after.entity(portalIds.owner)?.status === "destroyed",
      ),
    );
    const frame = original.read().asset(portalIds.owner)?.frame;
    if (!frame) throw Error("Expected physical section");
    expect(child.read().occupancy(frame, 3)).toMatchObject({
      assets: [],
      reservations: [{ owner: portalIds.owner }],
    });
    expect(original.read().occupancy(frame, 3).assets).toHaveLength(1);
    expect(() => original.read().occupancy(frame, 1)).toThrow("budget");
    expect(child.read().asset(portalIds.owner)).toBeDefined();
    expect(child.read().reservation(portalIds.claim)).toBeDefined();
    expect(await restoreTerrainPortal(child, signal)).toBeUndefined();
    // A child tombstone must not suppress the still-live parent's independent read.
    expect((await restoreTerrainPortal(original, signal))?.placement).toEqual(south);
  });
  it("keeps a protected or physically capped excavation from becoming an authoritative fact", async () => {
    const { journal } = await fresh(),
      before = publishedPrefix(journal),
      good = await terrainPortalGeneration(journal);
    // The same declared area has a real protected pillar at the other site; the caller has not
    // authorized moving it aside, and a different path must not replace the requested one.
    const blocked = { ...west, from: [2, 6] as const, to: [10, 6] as const, widthM: 2 };
    expect(
      await good.handle(terrainPortalDraft(journal.head(), blocked, "rock:protected"), signal),
    ).toMatchObject({ kind: "Unresolved", reason: "RejectedAssignment" });
    const source = new SubtractiveVolumeBuilder();
    const compromised = await terrainPortalGeneration(journal, {
      prepare: (q, options) => {
        const open = source.build(q, options),
          closed = source.build({ ...q, voids: [] }, options);
        if (open.kind !== "Built" || closed.kind !== "Built")
          throw Error("Damaged fixture failed to produce its two solids");
        return { kind: "Built", mesh: { ...open.mesh, collision: closed.mesh.collision } };
      },
    });
    expect(
      await compromised.handle(terrainPortalDraft(journal.head(), west), signal),
    ).toMatchObject({ kind: "Unresolved", reason: "RejectedAssignment" });
    expect(publishedPrefix(journal)).toEqual(before);
  });
  it("requires exact independent F11 reconstruction even when alternative worker triangles describe the same volume", async () => {
    const { journal } = await fresh(),
      before = publishedPrefix(journal),
      source = new SubtractiveVolumeBuilder();
    const worker = await terrainPortalGeneration(journal, {
      prepare: (q, options) => {
        const result = source.build(q, options);
        if (result.kind !== "Built") return result;
        // The alternative quad diagonal has the same outward unit faces. The pack verifier accepts
        // this geometry, but the exact pinned writer output must not sign a worker's different bytes.
        const i = result.mesh.geometry.indices,
          [a, b, c, d] = [Number(i[0]), Number(i[1]), Number(i[2]), Number(i[5])];
        i.set([a, b, d, b, c, d], 0);
        return result;
      },
    });
    await expect(
      worker.handle(terrainPortalDraft(journal.head(), west), signal),
    ).rejects.toMatchObject({ code: "InvalidProposal" });
    expect(publishedPrefix(journal)).toEqual(before);
  });
  staticPublicationCases({
    catalog: async () => (await installedTerrainPortals()).catalog,
    draft: (h) => terrainPortalDraft(h, west),
    open: terrainPortalGeneration,
    seed: 41007,
    roles: 1,
  });
});

it.each([98, 99])(
  "reserves both portal records before publishing into a frame with %i prior claims",
  async (count) => {
    const { genesis, journal } = await fresh();
    const draft = terrainPortalDraft(journal.head(), west);
    await placeRemoteClaims(
      journal,
      portalIds.continuity,
      parseDurableId(draft.scope.frame, ""),
      count,
    );
    const before = journal.snapshot();
    const host = await installedWorldGeneration();
    const result = await host.handle(journal, draft, signal);
    if (count === 99) {
      expect(result).toMatchObject({ kind: "Unresolved", reason: "BudgetExceeded" });
      expect(journal.snapshot()).toEqual(before);
    } else {
      expect(result).toMatchObject({ kind: "Committed", outcome: { revision: 2 } });
      const cold = WorldJournal.recover(genesis, journal.captureRootCheckpoint());
      expect(await restoreTerrainPortal(cold, signal)).toMatchObject({
        owner: portalIds.owner,
        revision: 2,
      });
      expect(
        cold.read().occupancy(parseDurableId(draft.scope.frame, ""), 100).reservations,
      ).toHaveLength(99);
    }
  },
  30000,
);
