import { author, canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import type { GenerationDraft } from "@scenurgy/contracts";
import * as settlement from "@scenurgy/settlement-pack";
import { WorldJournal } from "@scenurgy/world";
import type { WorldEvent, WorldReplayCheckpoint } from "@scenurgy/world";
import { describe, expect, it, vi } from "vitest";
import {
  hallDraft,
  hallGeneration,
  hallIds,
  installedHall,
  restoreHall,
  surveyHall,
} from "../../../apps/client/hall/generation";
import {
  mutateFirstProposal,
  openPublicationFixture,
  publishedPrefix,
  staticPublicationCases,
} from "../generation/publication-fence-fixture";
import type { StaticEditionFixture } from "../generation/publication-fence-fixture";

const signal = new AbortController().signal;
const edition = {
  catalog: async () => (await installedHall()).catalog,
  draft: hallDraft,
  open: hallGeneration,
  seed: 41017,
  roles: 3,
} satisfies StaticEditionFixture;

/** @param base - Actual World address, catalog and bounded reference scope; there are no test grants.
 * @param millimetres - Author in mm to exercise contract normalization rather than a special hall UI.
 * @returns A director request with no design pins or example role names. The orchestrator must bind
 * all three roles from their types, then honor the topology and both hard length predicates. */
function directorsHall(base: GenerationDraft, millimetres: boolean): GenerationDraft {
  const unit = millimetres ? "mm" : "m";
  const manor = author.ref("manor");
  return {
    ...base,
    commandId: "acceptance:manor",
    entities: [
      { id: "porch", type: "settlement:EntryApron", reuse: "new" },
      { id: "manor", type: "settlement:Hall", reuse: "new" },
      { id: "flight", type: "settlement:StairFlight", reuse: "new" },
    ],
    constraints: [
      author.require("staircase", "settlement:stairsWithin", author.ref("flight"), manor),
      author.require("entrance", "settlement:entryFrom", manor, author.ref("porch")),
      author.require("unblockedWidth", "settlement:routeWidthAtLeast", manor, {
        value: millimetres ? 700 : 0.7,
        unit,
      }),
      author.require("unblockedHeight", "settlement:routeHeadroomAtLeast", manor, {
        value: millimetres ? 1800 : 1.8,
        unit,
      }),
    ],
  };
}

/** @param checkpoint - Detached, already committed root prefix.
 * @param rewrite - Mutation to one event's data, not its sequence stamp or terminal receipt.
 * @returns A structurally well-formed prefix. Such test inputs deliberately bypass the production
 * storage authenticity boundary; a durable ID alone still must not authorize materialization. */
function replaceEvent(
  checkpoint: WorldReplayCheckpoint,
  rewrite: (event: WorldEvent) => WorldEvent,
): WorldReplayCheckpoint {
  return {
    ...checkpoint,
    batches: checkpoint.batches.map((batch) => ({ ...batch, events: batch.events.map(rewrite) })),
  };
}

/** Render vertices are face-local and collision vertices may be welded. Rewrite each referenced
 * vertex exactly once and preserve all normals, index counts, part attribution and surface names.
 * @param layer - Either actual render or actual physical triangle buffers.
 * @param range - Existing upper deck bordering the open stairwell at Z = -2.5 m.
 * @param centerZmm - Convert world coordinates at this fixture's build anchor.
 * @returns Fresh buffers with the deck crossing the well; the layout metadata remains untouched. */
function coverWell<
  L extends { readonly positions: Float32Array; readonly indices: Uint16Array | Uint32Array },
>(
  layer: L,
  range: { readonly firstIndex: number; readonly indexCount: number },
  centerZmm: number,
): L {
  const positions = layer.positions.slice(),
    minZ = centerZmm / 1000 - 2.5,
    indices = layer.indices.subarray(range.firstIndex, range.firstIndex + range.indexCount);
  let moved = 0;
  for (const index of new Set(indices)) {
    if (positions[3 * index + 2] === minZ) {
      positions[3 * index + 2] = minZ - 2;
      moved++;
    }
  }
  // An input-shape change must fail the oracle, not silently turn the bad-world case into a
  // second run of the good world. Four corners or their unwelded face copies cross the aperture.
  expect(moved).toBeGreaterThanOrEqual(4);
  return { ...layer, positions };
}

describe("T08 semantic hall: independent publication and cold proof", () => {
  // These races hold a real F11 certificate at the publication barrier. They cover both exact
  // and retryable competing commands, cancellation/reacquisition and wrong offered design.
  staticPublicationCases(edition);

  it("binds caller roles, persists both directed links, and replays equivalent SI input once", async () => {
    const { genesis, journal, run, draft } = await openPublicationFixture(edition);
    expect(await restoreHall(journal, signal)).toBeUndefined();
    const mm = directorsHall(draft, true),
      metres = directorsHall(draft, false);
    const result = await run.handle(canonicalJson(mm), signal);
    if (result.kind !== "Committed") throw Error("Semantic-only reference hall did not commit");
    const { manor, flight, porch } = result.outcome.bindings;
    if (!manor || !flight || !porch) throw Error("Missing caller's role bindings");
    expect(new Set([manor, flight, porch]).size).toBe(3);
    expect(Object.keys(result.outcome.bindings).sort()).toEqual(["flight", "manor", "porch"]);

    const saved = publishedPrefix(journal),
      cold = WorldJournal.recover(genesis, saved),
      service = await hallGeneration(cold);
    expect(saved.head).toMatchObject({ revision: 1, nextSequence: 7, commandCursor: 1 });
    expect(saved.batches).toHaveLength(1);
    expect(saved.receipts).toHaveLength(1);
    expect(saved.batches[0]?.events.map((e) => e.kind).sort()).toEqual([
      "Entity.Genesis",
      "Entity.Genesis",
      "Entity.Genesis",
      "Relation.Add",
      "Relation.Add",
      "Reservation.Claim",
    ]);

    // Reordering both independent declarations and hard clauses must preserve the normalized
    // command identity. Cold replay serves its receipt without starting a new writer lease.
    const begin = vi.spyOn(cold, "begin");
    try {
      expect(
        await service.handle(
          {
            ...metres,
            entities: [...metres.entities].reverse(),
            constraints: [...metres.constraints].reverse(),
          },
          signal,
        ),
      ).toEqual({ kind: "GenerationFinalized", receipt: saved.receipts[0] });
      expect(begin).not.toHaveBeenCalled();
    } finally {
      begin.mockRestore();
    }
    for (const [owner, relation, target] of [
      [flight, "settlement:stairsWithin", manor],
      [manor, "settlement:entryFrom", porch],
    ] as const) {
      const answer = await service.handle(
        {
          schemaVersion: 1,
          op: "World.Query",
          world: saved.head.world,
          timeline: saved.head.timeline,
          revision: 1,
          catalog: saved.head.catalog,
          selector: { kind: "members", owner, relation, direction: "out" },
        },
        signal,
      );
      if (answer.kind !== "Query") throw Error("Public projection did not return members");
      expect(answer.entities.map((e) => e.id)).toEqual([target]);
    }
    const built = await restoreHall(cold, signal);
    if (!built) throw Error("No hall materialized from independently replayed history");
    const reservation = cold.read().reservation(hallIds.claim);
    if (!reservation) throw Error("No durable footprint protects the recovered hall");
    expect(reservation).toMatchObject({
      owner: manor,
      verifiedRevision: 1,
      catalog: saved.head.catalog,
      witness: built.witness,
    });
    expect(built.route).toMatchObject({ kind: "Verified", clearWidthM: 0.7, headroomM: 1.8 });
    // The occupied area must include the actual exterior threshold and protruding roof as well
    // as the floor: a reservation equal to the nominal 16 × 14 m wall rectangle is insufficient.
    // Only indexed vertices are physical/rendered; orphaned storage cannot enlarge the evidence.
    for (const product of [built.shell, built.stair, built.exterior]) {
      for (const mesh of [product.geometry, product.collision]) {
        expect(mesh.indices.length).toBeGreaterThan(0);
        for (const [coordinate, lower, upper] of [
          [0, reservation.bounds.min[0], reservation.bounds.max[0]],
          [2, reservation.bounds.min[1], reservation.bounds.max[1]],
        ] as const) {
          const values = Array.from(mesh.indices, (i) => mesh.positions[i * 3 + coordinate] ?? NaN);
          expect(Math.min(...values)).toBeGreaterThanOrEqual(lower);
          expect(Math.max(...values)).toBeLessThanOrEqual(upper);
        }
      }
    }
    expect(publishedPrefix(cold)).toEqual(saved);
  });

  it.each([
    "settlement:stairsWithin",
    "settlement:entryFrom",
    "settlement:routeWidthAtLeast",
    "settlement:routeHeadroomAtLeast",
  ])("does not invent an omitted hard clause: %s", async (op) => {
    const { journal, draft } = await openPublicationFixture(edition);
    const before = publishedPrefix(journal),
      survey = vi.fn(surveyHall);
    const run = await hallGeneration(journal, { survey });
    const valid = directorsHall(draft, true);
    const submitted = { ...valid, constraints: valid.constraints.filter((c) => c.op !== op) };
    expect(await run.handle(submitted, signal)).toEqual({
      kind: "Unresolved",
      reason: "Unsupported",
    });
    expect(survey).not.toHaveBeenCalled();
    expect(publishedPrefix(journal)).toEqual(before);
  });

  it.each([{ minimumClearWidthM: 0.701 }, { minimumHeadroomM: 1.801 }])(
    "claims no impossibility beyond the certified walker envelope: %o",
    async (minimum) => {
      const { journal, run } = await openPublicationFixture(edition);
      const before = publishedPrefix(journal);
      // Both quantities are lower bounds certified along one route, not global maxima. A millimetre
      // outside that proof can neither produce a World nor justify a definitive rejection.
      expect(await run.handle(hallDraft(journal.head(), minimum), signal)).toEqual({
        kind: "Unresolved",
        reason: "IncompleteContext",
      });
      expect(publishedPrefix(journal)).toEqual(before);
    },
  );

  it("refuses optimistic and pessimistic worker claims without consuming any roles", async () => {
    const { journal } = await openPublicationFixture(edition);
    const actual = await surveyHall(journal.head().seed, signal);
    if (!actual) throw Error("Expected real certified route measurements");
    const before = publishedPrefix(journal);
    // A dishonest positive worker keeps the correct geometry witness, but quietly inflates
    // one measured minimum. The resulting solver candidate must reach, then fail, independent F11.
    const inflated = await hallGeneration(journal, {
      survey: () => Promise.resolve({ ...actual, headroomM: actual.headroomM + 1 }),
    });
    const wider = {
      ...hallDraft(journal.head(), { minimumHeadroomM: actual.headroomM + 0.01 }),
      commandId: "hall:optimism",
    };
    await expect(inflated.handle(wider, signal)).rejects.toMatchObject({ code: "InvalidProposal" });
    expect(publishedPrefix(journal)).toEqual(before);
    // Conversely an under-report is absence of sufficient evidence; it must not become a logical
    // impossibility proof. Both failed deliveries leave the ordinary honest allocation available.
    const understated = await hallGeneration(journal, {
      survey: () => Promise.resolve({ ...actual, clearWidthM: 0.1 }),
    });
    expect(
      await understated.handle(
        { ...hallDraft(journal.head()), commandId: "hall:pessimism" },
        signal,
      ),
    ).toEqual({
      kind: "Unresolved",
      reason: "IncompleteContext",
    });
    expect(publishedPrefix(journal)).toEqual(before);
    expect(
      await (await hallGeneration(journal)).handle(hallDraft(journal.head()), signal),
    ).toMatchObject({ kind: "Committed" });
  });

  it("never turns missing worker measurements or an exhausted node budget into World facts", async () => {
    const { journal, draft } = await openPublicationFixture(edition);
    const before = publishedPrefix(journal);
    // A typed worker may still deliver non-finite numbers at runtime. Validate before constructing
    // solver predicates; NaN must not be interpreted as satisfied, nor as an impossible building.
    const malformed = vi.fn(() =>
      Promise.resolve({
        witness: "a".repeat(64),
        clearWidthM: 0.7,
        headroomM: NaN,
      }),
    );
    const limited = await hallGeneration(journal, { survey: malformed, maxSolverNodes: 0 });
    expect(await limited.handle({ ...draft, commandId: "hall:budget" }, signal)).toEqual({
      kind: "Unresolved",
      reason: "BudgetExceeded",
    });
    expect(malformed).not.toHaveBeenCalled();
    const run = await hallGeneration(journal, { survey: malformed });
    expect(await run.handle(draft, signal)).toEqual({
      kind: "Unresolved",
      reason: "IncompleteContext",
    });
    expect(malformed).toHaveBeenCalledTimes(1);
    expect(publishedPrefix(journal)).toEqual(before);
  });

  it("keeps a broken OTEL exporter out of the independent route decision", async () => {
    const { journal, draft } = await openPublicationFixture(edition);
    const opened: string[] = [],
      closed: string[] = [];
    const observe = (phase: string) => {
      opened.push(phase);
      return {
        child: observe,
        finish: () => {
          closed.push(phase);
          if (phase === "generation.hall.reconstruct") throw Error("Test exporter offline");
        },
      };
    };
    const run = await hallGeneration(journal, { observe });
    expect(await run.handle(draft, signal)).toMatchObject({ kind: "Committed" });
    // Expect one build for prediction and another for authoritative verification. No diagnostic
    // label or broken exporter may effectively upgrade a survey into an F11 certificate.
    for (const phase of ["generation.hall.reconstruct", "settlement.hall.verify_route"]) {
      expect(opened.filter((s) => s === phase)).toHaveLength(2);
      expect(closed.filter((s) => s === phase)).toHaveLength(2);
    }
    expect(journal.commandReceipts(undefined, 2)).toHaveLength(1);
  });

  it("keeps inherited context unknown and does not mutate the parent", async () => {
    const { journal } = await openPublicationFixture(edition);
    const parentBefore = publishedPrefix(journal),
      fork = journal.fork(parseDurableId("hall:fork", ""));
    const forkBefore = publishedPrefix(fork),
      child = await hallGeneration(fork);
    // Even when no hall is visible, a branch is not equivalent to the edition's bounded virgin
    // root offer. The static specialist cannot assume complete planar ownership on that branch.
    expect(await child.handle(hallDraft(fork.head()), signal)).toEqual({
      kind: "Unresolved",
      reason: "IncompleteContext",
    });
    expect(publishedPrefix(fork)).toEqual(forkBefore);
    expect(publishedPrefix(journal)).toEqual(parentBefore);
  });

  it("requires the actual stair edge in the prepared projection, not just geometry and bindings", async () => {
    const { journal, run, draft } = await openPublicationFixture(edition);
    const before = publishedPrefix(journal);
    const gate = mutateFirstProposal(journal, (proposal) => ({
      ...proposal,
      events: proposal.events.filter(
        (event) =>
          event.kind !== "Relation.Add" || event.edge.relation !== "settlement:stairsWithin",
      ),
    }));
    try {
      // Dropping one authorized edge leaves a structurally admissible proposal and three valid
      // role owners. A generic World validation error before the edition verifier would not count.
      await expect(run.handle(draft, signal)).rejects.toMatchObject({ code: "InvalidProposal" });
      expect(gate.checked()).toBe(1);
      expect(publishedPrefix(journal)).toEqual(before);
    } finally {
      gate.restore();
    }
  });

  it.each(["geometry", "collision"] as const)(
    "rejects an upper slab actually covering the stair in %s at F11",
    async (layer) => {
      const { journal, run, draft } = await openPublicationFixture(edition);
      const before = publishedPrefix(journal),
        prepare = journal.prepare.bind(journal);
      let rewritten = 0;
      const gate = vi
        .spyOn(journal, "prepare")
        .mockImplementationOnce((attempt, proposal, verify) =>
          prepare(attempt, proposal, async (candidate) => {
            // Leave the solver's ordinary good survey untouched. Interpose only on the installed
            // provider's independent reconstruction at F11, never on the verifier's decision.
            const build = settlement.buildHallShell;
            const hook = vi.spyOn(settlement, "buildHallShell").mockImplementation((...args) => {
              const shell = build(...args);
              const ranges = layer === "geometry" ? shell.parts : shell.collision.solids;
              const north = ranges.find((p) => p.id === "upper-north");
              if (!north) throw Error("Upper deck oracle no longer matches the installed edition");
              rewritten++;
              return { ...shell, [layer]: coverWell(shell[layer], north, args[0].centerZmm) };
            });
            try {
              return await verify(candidate);
            } finally {
              hook.mockRestore();
            }
          }),
        );
      try {
        await expect(run.handle(draft, signal)).rejects.toMatchObject({ code: "InvalidProposal" });
        expect(rewritten).toBeGreaterThan(0);
        expect(publishedPrefix(journal)).toEqual(before);
      } finally {
        gate.mockRestore();
      }
    },
  );

  it("does not render replay with an altered stair target, reservation witness or world seed", async () => {
    const { genesis, journal, run, draft } = await openPublicationFixture(edition);
    expect(await run.handle(draft, signal)).toMatchObject({ kind: "Committed" });
    const saved = publishedPrefix(journal);
    const wrongTarget = replaceEvent(saved, (event) =>
      event.kind === "Relation.Add" && event.edge.relation === "settlement:stairsWithin"
        ? { ...event, edge: { ...event.edge, to: hallIds.apron } }
        : event,
    );
    const wrongWitness = replaceEvent(saved, (event) =>
      event.kind === "Reservation.Claim"
        ? { ...event, reservation: { ...event.reservation, witness: "0".repeat(64) } }
        : event,
    );
    const foreignSeed = parseWorldSeed(edition.seed + 1);
    // The structural history is intact: all owners exist and counters/receipts still match. Cold
    // scene construction must separately recheck both topology and seed-bound geometric evidence.
    for (const recovered of [
      WorldJournal.recover(genesis, wrongTarget),
      WorldJournal.recover(genesis, wrongWitness),
      WorldJournal.recover(
        { ...genesis, seed: foreignSeed },
        { ...saved, head: { ...saved.head, seed: foreignSeed } },
      ),
    ]) {
      const prefix = publishedPrefix(recovered);
      expect(await restoreHall(recovered, signal)).toBeUndefined();
      expect(publishedPrefix(recovered)).toEqual(prefix);
    }
    // An already cancelled consumer cannot start geometric projection. Its receipt remains usable.
    const stopped = new AbortController();
    stopped.abort();
    await expect(restoreHall(journal, stopped.signal)).rejects.toMatchObject({
      name: "AbortError",
    });
    expect(publishedPrefix(journal)).toEqual(saved);
  });
});
