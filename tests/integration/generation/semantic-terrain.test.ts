import { author, canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import type { GenerationDraft } from "@scenurgy/contracts";
import { ReliefSampler, TerrainTileBuilder } from "@scenurgy/nature-pack";
import { Telemetry } from "@scenurgy/telemetry";
import { terrainWorkerSurvey } from "../../../apps/client/terrain/generation/terrain-worker-survey";
import { ComputePool } from "../../../apps/client/compute/compute-pool";
import {
  isTerrainWork,
  runTerrainWork,
} from "../../../apps/client/terrain/generation/terrain-work";
import { WorldJournal } from "@scenurgy/world";
import { describe, expect, it, vi } from "vitest";
import {
  terrainGeneration,
  terrainGenerationDraft,
} from "@scenurgy/nature-pack/elevation/terrain-generation";
import {
  installedTerrain,
  reliefPredicate,
  terrainRecipe,
  terrainOwner,
} from "@scenurgy/nature-pack/elevation/terrain-design";
import type { TerrainGenerationOptions } from "@scenurgy/nature-pack/elevation/terrain-generation";
import type { ConfirmedRelief } from "@scenurgy/nature-pack/elevation/terrain-generation";
import {
  inspectTerrainRegion,
  readTerrainRegion,
} from "../../../apps/client/terrain/terrain-region";
const signal = new AbortController().signal;
/** Fresh authority for each schedule: no materialized preview, World seed change or direct Genesis. */
async function fresh(opts: TerrainGenerationOptions = {}) {
  const { catalog } = await installedTerrain(),
    seed = parseWorldSeed(41017),
    genesis = {
      world: parseDurableId("test:terrain-world", ""),
      timeline: parseDurableId("test:main", ""),
      seed,
      catalog,
      revision: 0,
      nextSequence: 1,
      writerEpoch: 1,
    };
  const journal = new WorldJournal(genesis),
    run = await terrainGeneration(journal, opts);
  return { genesis, journal, run, draft: terrainGenerationDraft(journal.head()) };
}
/** Independent acceptance oracle from actual triangle faces across all granted regions. Do not
 * use the survey function or declared amplitudes. Every interior point is a convex combination
 * of projected vertex heights, so the most distant pair realizes the exact relief span. */
async function oracle(): Promise<number> {
  const sampler = await ReliefSampler.prepare(terrainRecipe(parseWorldSeed(41017)));
  const heights: number[] = [];
  for (const x of [-1, 0, 1]) {
    const tile = new TerrainTileBuilder(sampler).build({ x, z: 0 }, 8);
    for (let i = 1; i < tile.geometry.positions.length; i += 3)
      heights.push(Number(tile.geometry.positions[i]));
  }
  return Math.max(...heights) - Math.min(...heights);
}
describe("World.Generate upland admitted/solved/checked on true relief", () => {
  it("binds an authored role, reuses its normalized JSON receipt, and reconstructs the published decision", async () => {
    const phases: string[] = [];
    const proofs: ConfirmedRelief[] = [];
    const observation = (phase: string) => {
      phases.push(phase);
      return { child: observation, finish: () => {} };
    };
    const { journal, genesis, run, draft } = await fresh({
        observe: observation,
        onRelief: (proof) => proofs.push(proof),
      }),
      minimum = 5;
    expect(await oracle()).toBeGreaterThan(minimum);
    const wire: GenerationDraft = {
      ...draft,
      entities: [{ id: "land", type: "nature:Terrain", reuse: "new" }],
      constraints: [
        author.require("relief", reliefPredicate, author.ref("land"), { value: 5000, unit: "mm" }),
      ],
    };
    expect(await run.handle(canonicalJson(wire), signal)).toMatchObject({
      kind: "Committed",
      outcome: { revision: 1, bindings: { land: terrainOwner } },
    });
    expect(
      await run.handle(
        {
          ...wire,
          constraints: [
            author.require("relief", reliefPredicate, author.ref("land"), {
              value: minimum,
              unit: "m",
            }),
          ],
        },
        signal,
      ),
    ).toMatchObject({ kind: "GenerationFinalized", receipt: { kind: "Committed" } });
    const restored = WorldJournal.recover(
      genesis,
      structuredClone({
        head: journal.head(),
        batches: journal.batches(undefined, 2),
        receipts: journal.commandReceipts(undefined, 2),
      }),
    );
    expect(restored.head()).toMatchObject({ revision: 1, commandCursor: 1 });
    expect(restored.read().entity(terrainOwner)).toMatchObject({
      status: "live",
      types: ["nature:Terrain"],
      design: "nature:upland-v1",
    });
    expect(proofs).toHaveLength(1);
    const authority = await readTerrainRegion(restored);
    const live = await inspectTerrainRegion(restored, authority, signal, proofs[0]);
    const cold = await inspectTerrainRegion(restored, authority, signal);
    const reliefM = await oracle();
    expect(live.entities).toMatchObject([
      {
        role: "land",
        owner: terrainOwner,
        detail: { reliefM, verifiedThresholds: [{ constraint: "relief", minimumM: 5 }] },
      },
    ]);
    expect(cold).toMatchObject({
      partial: true,
      effects: [],
      entities: [
        { role: "land", detail: { reliefM, lowM: proofs[0]?.lowM, highM: proofs[0]?.highM } },
      ],
    });
    expect(cold.entities[0]?.detail).not.toHaveProperty("verifiedThresholds");
    expect(phases).toEqual(
      expect.arrayContaining([
        "generation.execute",
        "solver.logical.prepare",
        "solver.logical.slice",
      ]),
    );
  });
  it("schedules exactly three pinned, fenced worker reads and can fulfill a plain static terrain role", async () => {
    const logs: number[] = [],
      telemetry = new Telemetry("test.relief", false),
      span = telemetry.start("test.terrain");
    let receive: (payload: unknown) => void = () => {
      throw new Error("Reply before listen");
    };
    const pool = new ComputePool(
      () => ({
        listen: (sink) => {
          receive = sink;
        },
        dispose: () => {},
        send: (command) => {
          if (command.kind !== "compute.run" || !isTerrainWork(command.input))
            throw new Error("Unexpected worker survey");
          const task = command.input;
          expect(task.detail).toBe(8);
          expect(task.resource).toBeUndefined();
          logs.push(task.cell.x);
          void runTerrainWork(task, telemetry, signal).then(
            ({ output, transfer }) => {
              receive({
                kind: "compute.completed",
                version: 1,
                id: command.id,
                output: structuredClone(output, { transfer }),
              });
            },
            () => {
              receive({ kind: "compute.failed", version: 1, id: command.id });
            },
          );
        },
      }),
      { jobs: 1, bytes: 128 * 1024, watchdogMs: 2000 },
    );
    try {
      const { run, draft, journal } = await fresh({
        survey: terrainWorkerSurvey(pool, parseWorldSeed(41017), telemetry, telemetry.inject(span)),
      });
      // Zero explicit predicates is a deliberate static design request: the independent coverage
      // and scope verifier still runs on its triangle buffers before the single identity is born.
      expect(await run.handle({ ...draft, constraints: [] }, signal)).toMatchObject({
        kind: "Committed",
      });
      expect(logs).toEqual([-1, 0, 1]);
      expect(journal.head().commandCursor).toBe(1);
    } finally {
      pool.dispose();
      telemetry.finish(span, "ok");
      await telemetry.shutdown();
    }
  });
  it("retires a queued semantic survey on viewer release and rejects a late worker completion", async () => {
    const controller = new AbortController(),
      telemetry = new Telemetry("test.cancel-survey", false);
    const span = telemetry.start("test.semantic-view");
    let receive: (payload: unknown) => void = () => {
        throw new Error("Reply before listen");
      },
      began: (id: number) => void = () => {
        throw new Error("Missing dispatch latch");
      },
      cancelled = 0;
    const started = new Promise<number>((resolve) => {
      began = resolve;
    });
    const pool = new ComputePool(
      () => ({
        listen: (sink) => {
          receive = sink;
        },
        dispose: () => {},
        send: (command) => {
          if (command.kind === "compute.run") began(command.id);
          else {
            cancelled++;
            // A running worker can race cancellation instead of honoring it in time. Even a
            // malformed completed envelope must never reach the decoder after its lease retired.
            receive({
              kind: "compute.completed",
              version: 1,
              id: command.id,
              output: { not: "a terrain tile" },
            });
          }
        },
      }),
      { jobs: 1, bytes: 128 * 1024, watchdogMs: 2000 },
    );
    try {
      const { journal, run, draft } = await fresh({
        survey: terrainWorkerSurvey(pool, parseWorldSeed(41017), telemetry, telemetry.inject(span)),
      });
      const pending = run.handle(draft, controller.signal);
      expect(await started).toBeGreaterThan(0);
      controller.abort();
      await expect(pending).rejects.toMatchObject({ name: "AbortError" });
      expect(cancelled).toBe(1);
      expect(journal.head()).toMatchObject({ revision: 0, commandCursor: 0 });
      // Abandoning a projection is not a terminal cancellation receipt; the identical authorized
      // intent can be redelivered with a fresh live lease, no alternate command ID required.
      const retry = await terrainGeneration(journal);
      expect(await retry.handle(draft, signal)).toMatchObject({ kind: "Committed" });
    } finally {
      pool.dispose();
      telemetry.finish(span, "ok");
      await telemetry.shutdown();
    }
  });
  it("keeps an independently impossible fixed-range assignment distinct from unknown and budget refusal", async () => {
    const range = await oracle(),
      { journal, run } = await fresh();
    // Make the span miss by a millimetre. Metadata's amplitude envelope is a much looser upper bound.
    const justAbove = terrainGenerationDraft(journal.head(), range + 0.001);
    expect(await run.handle(justAbove, signal)).toEqual({
      kind: "Unresolved",
      reason: "RejectedAssignment",
    });
    expect(journal.head()).toMatchObject({ revision: 0, commandCursor: 0 });
    expect(
      await run.handle(
        { ...terrainGenerationDraft(journal.head(), range), commandId: "test:exact" },
        signal,
      ),
    ).toMatchObject({ kind: "Committed" });
    const missing = await fresh({ survey: () => Promise.resolve(undefined) });
    expect(await missing.run.handle(missing.draft, signal)).toEqual({
      kind: "Unresolved",
      reason: "IncompleteContext",
    });
    const spy = vi.fn(() => Promise.resolve(undefined)),
      lowBudget = await fresh({ maxSurveyCells: 2, survey: spy });
    expect(await lowBudget.run.handle(lowBudget.draft, signal)).toEqual({
      kind: "Unresolved",
      reason: "BudgetExceeded",
    });
    expect(spy).not.toHaveBeenCalled();
    const small = await fresh({ maxSolverNodes: 1 });
    expect(await small.run.handle(small.draft, signal)).toEqual({
      kind: "Unresolved",
      reason: "BudgetExceeded",
    });
    for (const v of [missing, lowBudget, small])
      expect(v.journal.head()).toMatchObject({ revision: 0, commandCursor: 0 });
  });
  it("refuses unverified specialist optimism and pessimism without mutating the World", async () => {
    const liar = await fresh({ survey: () => Promise.resolve({ lowM: -30, highM: 30 }) });
    // The F11 gate independently materializes the *actual* indexed meshes. A well-shaped
    // reply with a larger relief span must not publish even when logical search accepts it.
    await expect(
      liar.run.handle(terrainGenerationDraft(liar.journal.head(), 50), signal),
    ).rejects.toMatchObject({ code: "InvalidProposal" });
    const falseNegative = await fresh({ survey: () => Promise.resolve({ lowM: 0, highM: 0 }) });
    expect(await falseNegative.run.handle(falseNegative.draft, signal)).toEqual({
      kind: "Unresolved",
      reason: "IncompleteContext",
    });
    for (const v of [liar, falseNegative])
      expect(v.journal.read().entity(terrainOwner)).toBeUndefined();
  });
  it("reuses the measured terrain after a different genesis and recovers the actual owner provenance", async () => {
    const { genesis, journal, run, draft } = await fresh();
    const { world, timeline, catalog } = genesis;
    const owner = parseDurableId("other:logical-owner", "");
    const other = journal.begin(
      {
        world,
        timeline,
        catalog,
        commandId: parseDurableId("other:prior", ""),
        hash: "a".repeat(64),
      },
      {
        world,
        timeline,
        continuity: parseDurableId("other:story", ""),
        roles: [],
        genesisTypes: ["other:Marker"],
        destroyIds: [],
        subjectGenesis: [],
      },
    );
    if (other.kind !== "Attempt") throw Error("Expected marker command");
    journal.commit(
      await journal.prepare(
        other.attempt,
        {
          bindings: {},
          events: [{ kind: "Entity.Genesis", entity: { id: owner, types: ["other:Marker"] } }],
        },
        ({ after }) => after.entity(owner)?.status === "live",
      ),
    );
    expect(await run.handle(draft, signal)).toMatchObject({
      kind: "Committed",
      outcome: { revision: 2 },
    });
    const before = journal.snapshot();
    const reused = {
      ...draft,
      commandId: "test:measure-again",
      entities: [
        { id: "region", type: "nature:Terrain", reuse: "existing-only", worldRef: terrainOwner },
      ],
    };
    expect(await run.handle(reused, signal)).toMatchObject({
      kind: "Committed",
      outcome: { revision: 2 },
    });
    expect(journal.read()).toBe(before.view);
    const cold = WorldJournal.recover(genesis, journal.captureRootCheckpoint());
    const details = await inspectTerrainRegion(cold, await readTerrainRegion(cold), signal);
    expect(details.entities[0]?.detail).toMatchObject({
      provenance: { commandId: draft.commandId, revision: 2 },
    });
    expect(cold.birthBatch(terrainOwner)?.revision).toBe(2);
    expect(await (await terrainGeneration(cold)).handle(reused, signal)).toMatchObject({
      kind: "GenerationFinalized",
    });
  });
  it("does not silently treat rivers, plots, requested shapes, or existing-only roles as terrain", async () => {
    for (const term of ["nature:River", "settlement:Plot"]) {
      const { draft, run, journal } = await fresh();
      await expect(
        run.handle(
          { ...draft, entities: [...draft.entities, { id: "extra", type: term, reuse: "new" }] },
          signal,
        ),
      ).rejects.toMatchObject({ code: "UnknownVocabulary" });
      expect(journal.head().revision).toBe(0);
    }
    const { run, draft, journal } = await fresh();
    expect(
      await run.handle(
        { ...draft, entities: [{ id: "region", type: "nature:Terrain", reuse: "existing-only" }] },
        signal,
      ),
    ).toEqual({ kind: "Unresolved", reason: "RejectedAssignment" });
    expect(
      await run.handle(
        { ...draft, commandId: "test:subregion", scope: { ...draft.scope, max: [64, 24, 64] } },
        signal,
      ),
    ).toEqual({ kind: "Unresolved", reason: "Unsupported" });
    // Even raw JSON asking for stronger evidence/extent is rejected by the shared gateway
    // before it can reach the narrower static verifier. Future supported vocabulary must not
    // broaden this execution when it is added to that gateway.
    for (const commit of [
      { ...draft.commit, evidence: "runtimeReady" },
      { ...draft.commit, extent: "entireWorld" },
    ]) {
      await expect(
        run.handle(canonicalJson({ ...draft, commandId: "test:wrong-tier", commit }), signal),
      ).rejects.toMatchObject({ code: "InvalidRequirement" });
    }
    expect(journal.head().commandCursor).toBe(0);
  });
});
