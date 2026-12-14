import { expect, it } from "vitest";
import { staticFloorSupportQuery } from "@scenurgy/asset-sdk";
import type {
  AssetProviderPack,
  ProviderData,
  ProviderInput,
  ProviderResult,
} from "@scenurgy/asset-sdk";
import {
  author,
  canonicalHash,
  canonicalJson,
  parseDurableId,
  parseSymbol,
} from "@scenurgy/contracts";
import { InstalledLayoutRegistry } from "@scenurgy/generation";
import { floorPolicy as p } from "@scenurgy/interior-pack";
import {
  floorContext,
  furnishingCapability,
  installedFurnishing,
  restoreFurnishing,
} from "@scenurgy/interior-pack/specialists";
import type { FloorOperations, StockJob } from "@scenurgy/interior-pack/specialists";
import { Telemetry } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import { planFloor } from "../../../apps/client/assets/committed/floor-work";
import { bundledAssetPacks } from "../../../apps/client/assets/committed/installed-packs";
import { runStaticAsset } from "../../../apps/client/assets/committed/static-asset-client";
import { installPlayerFloor } from "../../../apps/client/player/capabilities/floor-installation";
import { worker } from "../perception/floor-worker";
import { floorFixture } from "./floor-fixture";
import { settlePack, settleProvider, settleType } from "./reading-settle";

type Probe = ProviderResult<ProviderData>;
type Step = "plan" | "prepare" | "build";

/** @param pack - Independently installed real timber and its pinned linked reference recipe.
 * @param run - The advisory phase this provider requires before fresh preparation.
 * @param actions - Observed SDK calls without substituting the prepare or build implementations.
 * @param checkPrepare - Optional observer of the exact planning reads handed off to preparation.
 * @returns The same provider edition with observable public planning in this test realm only. */
function planningPack(
  pack: AssetProviderPack,
  run: (input: ProviderInput<ProviderData>) => Probe,
  actions: Step[],
  checkPrepare?: (input: ProviderInput<ProviderData>) => void,
): AssetProviderPack {
  return {
    ...pack,
    current: {
      ...pack.current,
      async link(pin) {
        return (await pack.current.link(pin)).map((linked) => ({
          ...linked,
          open() {
            const real = linked.open();
            return {
              plan(input, control) {
                actions.push("plan");
                control.signal.throwIfAborted();
                expect(input.outputType).toBe(settleType);
                return Promise.resolve(run(input));
              },
              prepare(input, control) {
                actions.push("prepare");
                checkPrepare?.(input);
                return real.prepare(input, control);
              },
              build(input, control) {
                actions.push("build");
                return real.build(input, control);
              },
            };
          },
        }));
      },
    },
  };
}

it("does not publish an enrolled provider when its declared fresh plan cannot be bound", async () => {
  const installation = await installedFurnishing();
  const timber = settlePack(installation.pin);
  const legacy = [...bundledAssetPacks, timber];
  const edition = await installPlayerFloor(legacy);
  const { base, genesis } = await floorFixture(edition);
  const signal = new AbortController().signal;
  const telemetry = new Telemetry("test.furnishing-provider-plan", false),
    parent = telemetry.start("test.fresh-stock-step");
  const trace = telemetry.inject(parent);
  const command = canonicalJson({
    ...base,
    entities: [
      { id: "desk", type: p.station, reuse: "new" },
      { id: "reader", type: settleType, reuse: "new" },
    ],
    constraints: [
      author.require("assign", p.assigned, author.ref("desk"), author.ref("reader")),
      author.require("working", p.seatedUse, author.ref("desk")),
    ],
  });
  const steps: Step[] = [];
  let decision: Probe | undefined = {
    kind: "NeedsDependencies",
    reads: [
      {
        key: "bearing",
        contract: parseSymbol("guild:loadBearingFloor", ""),
        request: { height: 0 },
      },
    ],
  };
  const enabled = [
    ...bundledAssetPacks,
    planningPack(
      timber,
      (input) => {
        expect(input.reads).toEqual([]);
        if (!decision) throw Error("A retained recipe must not reopen an old plan");
        return decision;
      },
      steps,
    ),
  ];

  /** @param packs - Realm-local trusted execution only; manifests and World are unchanged.
   * @returns A real worker/host for fresh and cold operations on the same lock. */
  function createHost(packs: readonly AssetProviderPack[], lifetime = signal) {
    const pool = worker(telemetry, lifetime, packs);
    const packets: string[] = [];
    const negative: string[] = [];
    const operations: FloorOperations = {
      propose: (plan, stop) => planFloor(pool, plan, telemetry, trace, stop),
      async measure(job, stop) {
        const measured = await runStaticAsset(
          pool,
          { ...job, setting: floorContext.setting, manifests: edition.manifests },
          telemetry,
          stop,
          trace,
        );
        packets.push(canonicalJson([job.provider, job.retained !== undefined, measured]));
        if (job.provider === settleProvider && measured.kind === "Unknown")
          negative.push(measured.reason);
        return measured;
      },
    };
    return {
      operations,
      packets,
      negative,
      service: new InstalledLayoutRegistry([furnishingCapability(edition, operations)]),
      dispose: () => {
        pool.dispose();
      },
    };
  }
  const enrolled = createHost(enabled);
  const unplanned = createHost(legacy);
  try {
    /** @param reason - Exact bounded worker response; no World facts or receipts may be created. */
    async function refuse(reason: string) {
      steps.length = 0;
      const denied = new WorldJournal(genesis);
      const original = denied.snapshot();
      expect(await enrolled.service.handle(denied, command, signal)).toMatchObject({
        kind: "Unresolved",
      });
      expect(steps).toEqual(["plan"]);
      expect(enrolled.negative.at(-1)).toBe(reason);
      expect(denied.head()).toBe(original.head);
      expect(denied.read()).toBe(original.view);
      expect(denied.batches(undefined, 2)).toEqual([]);
      expect(denied.commandReceipts(undefined, 2)).toEqual([]);
    }
    await refuse("IncompleteContext");

    // A real hint has no read/plan-data binding on this static path. It
    // must not be quietly discarded, and the registry is not a new writer.
    decision = { kind: "Witness", value: { protectedAisleMetres: 0.9 } };
    await refuse("IncompleteContext");
    decision = { kind: "Unknown", reason: "BudgetExceeded" };
    await refuse("BudgetExceeded");

    // Payload-free authorization affects scheduling only. Exact native
    // evidence, recipes, bindings and the original saved bytes must agree.
    decision = { kind: "Witness", value: null };
    enrolled.packets.length = steps.length = 0;
    const former = new WorldJournal(genesis),
      current = new WorldJournal(genesis);
    const expected = await unplanned.service.handle(former, command, signal);
    const result = await enrolled.service.handle(current, command, signal);
    expect(expected.kind, canonicalJson(expected)).toBe("Committed");
    expect(result).toEqual(expected);
    expect(steps.slice(0, 3)).toEqual(["plan", "prepare", "build"]);
    expect(enrolled.packets).toEqual(unplanned.packets);
    const saved = current.captureRootCheckpoint();
    expect(canonicalJson(saved)).toBe(canonicalJson(former.captureRootCheckpoint()));

    // Disable planning outright for this exact recovered operation. The
    // real cold receiver must instead build from the retained recipe.
    decision = undefined;
    steps.length = 0;
    const cold = WorldJournal.recover(genesis, structuredClone(saved));
    const roles = await restoreFurnishing(
      cold,
      {
        ...enrolled.operations,
        propose() {
          throw Error("Cold publication must not select a new placement");
        },
      },
      signal,
      edition,
    );
    expect(roles).toHaveLength(2);
    expect(steps).toEqual(["build"]);
    for (const { owner } of roles)
      expect(cold.read().asset(owner)).toEqual(current.read().asset(owner));

    // Even an about-to-succeed prerequisite cannot dispatch preparation
    // when the same attempt retires inside the installed planning operation.
    const stop = new AbortController();
    const cancelled: Step[] = [];
    const cancelling = createHost(
      [
        ...bundledAssetPacks,
        planningPack(
          timber,
          () => {
            stop.abort();
            return { kind: "Witness", value: null };
          },
          cancelled,
        ),
      ],
      stop.signal,
    );
    try {
      const sealed = new WorldJournal(genesis);
      const original = sealed.snapshot();
      await expect(cancelling.service.handle(sealed, command, stop.signal)).rejects.toMatchObject({
        name: "AbortError",
      });
      await new Promise<void>((ready) => setImmediate(ready));
      expect(cancelled).toEqual(["plan"]);
      expect(sealed.head()).toBe(original.head);
      expect(sealed.read()).toBe(original.view);
      expect(sealed.commandReceipts(undefined, 2)).toEqual([]);
    } finally {
      cancelling.dispose();
    }
  } finally {
    enrolled.dispose();
    unplanned.dispose();
    telemetry.finish(parent, "ok");
    await telemetry.shutdown();
  }
}, 15000);

it("grants one room-scoped plan continuation and cold-verifies its independently installed recipe", async () => {
  const baseEdition = await installedFurnishing();
  const timber = settlePack(baseEdition.pin);
  const surveyed: AssetProviderPack = {
    current: {
      ...timber.current,
      manifest: {
        ...timber.current.manifest,
        version: "1.1.0",
        symbols: timber.current.manifest.symbols.map((row) =>
          row.id === settleProvider
            ? { ...row, planReads: [staticFloorSupportQuery.contract] }
            : row,
        ),
      },
    },
    retained: [timber.current],
  };
  const steps: Step[] = [];
  const planWork: number[] = [];
  const trials: StockJob[] = [];
  const negatives: string[] = [];
  const floor = {
    frame: parseDurableId("layout:floor", ""),
    min: [-4, -4],
    max: [4, 4],
    height: 0,
  } as const;
  const preciseRead = {
    key: staticFloorSupportQuery.key,
    contract: staticFloorSupportQuery.contract,
    coverage: "complete",
    value: floor,
  };
  const query: Probe = { kind: "NeedsDependencies", reads: [staticFloorSupportQuery] };
  let mode: "ready" | "repeat" | "wrong-query" | "cold" = "ready";
  let alter: ((stock: StockJob) => StockJob) | undefined;
  const packs = [
    ...bundledAssetPacks,
    planningPack(
      surveyed,
      (input) => {
        if (mode === "cold") throw Error("Cold measurement must not replan");
        planWork.push(input.budget.work);
        if (mode === "wrong-query")
          return {
            kind: "NeedsDependencies",
            reads: [{ ...staticFloorSupportQuery, request: { frame: "neighbour:floor" } }],
          };
        if (!input.reads.length || mode === "repeat") return query;
        expect(input.reads).toEqual([preciseRead]);
        return { kind: "Witness", value: null };
      },
      steps,
      (input) => {
        expect(mode).toBe("ready");
        expect(input.reads).toEqual([preciseRead]);
        expect(input.budget.work).toBe(128);
      },
    ),
  ];
  const edition = await installPlayerFloor(packs);
  const { base, genesis } = await floorFixture(edition);
  expect(edition.metadata.packPin("guild")).toMatchObject({ version: "1.1.0" });
  expect(edition.metadata.lock).not.toBe(baseEdition.metadata.lock);
  const lifetime = new AbortController();
  const signal = lifetime.signal;
  const telemetry = new Telemetry("test.furnishing-scoped-floor", false);
  const parent = telemetry.start("test.furnishing-scoped-floor");
  const trace = telemetry.inject(parent);
  let pool = worker(telemetry, signal, packs);
  const operations: FloorOperations = {
    propose: (plan, stop) => planFloor(pool, plan, telemetry, trace, stop),
    async measure(job, stop) {
      const chosen = job.provider === settleProvider;
      if (chosen) trials.push(job);
      const result = await runStaticAsset(
        pool,
        {
          ...(chosen && alter ? alter(job) : job),
          setting: floorContext.setting,
          manifests: edition.manifests,
        },
        telemetry,
        stop,
        trace,
      );
      if (chosen && result.kind === "Unknown") negatives.push(result.reason);
      if (chosen && result.kind === "Witness") {
        expect(result.placement.contacts.length).toBeGreaterThanOrEqual(4);
        expect(result.placement.bounds.max[1]).toBeGreaterThan(1.1);
      }
      return result;
    },
  };
  const service = new InstalledLayoutRegistry([furnishingCapability(edition, operations)]);
  /** @param owner - Fresh exact member id. @returns An ordinary World.Generate request payload. */
  function request(owner: string) {
    return canonicalJson({
      ...base,
      entities: [
        { id: "desk", type: p.station, reuse: "new" },
        { id: owner, type: settleType, reuse: "new" },
      ],
      constraints: [
        author.require("assign", p.assigned, author.ref("desk"), author.ref(owner)),
        author.require("working", p.seatedUse, author.ref("desk")),
      ],
    });
  }
  const journal = new WorldJournal(genesis);
  const original = journal.snapshot();
  const command = request("reader");
  /** @param count - Maximum real provider plan calls. @param reason - Expected worker refusal. */
  async function refuse(count: number, reason: string) {
    steps.length = planWork.length = 0;
    expect(await service.handle(journal, command, signal)).toMatchObject({ kind: "Unresolved" });
    expect(steps).toEqual(Array.from({ length: count }, () => "plan"));
    expect(negatives.at(-1)).toBe(reason);
    expect(journal.head()).toBe(original.head);
    expect(journal.read()).toBe(original.view);
    expect(journal.batches(undefined, 2)).toEqual([]);
    expect(journal.commandReceipts(undefined, 2)).toEqual([]);
  }
  try {
    mode = "wrong-query";
    await refuse(1, "IncompleteContext");
    mode = "repeat";
    await refuse(2, "IncompleteContext");
    expect(planWork).toEqual([64, 64]);
    mode = "ready";

    // A structurally valid private packet is insufficient: the worker checks
    // the host grant, the exact owner and the catalog-bound physical observation.
    alter = ({ readFloor, ...job }) => {
      expect(readFloor).toBe(true);
      return job;
    };
    await refuse(0, "IncompleteContext");
    alter = (job) => ({
      ...job,
      operation: { ...job.operation, reads: [{ ...preciseRead, coverage: "complete" }] },
    });
    await refuse(0, "IncompleteContext");
    alter = (job) => ({
      ...job,
      placement: { ...job.placement, floor: { ...job.placement.floor, height: 0.0625 } },
    });
    await refuse(0, "IncompleteContext");
    alter = (job) => ({
      ...job,
      operation: { ...job.operation, budget: { ...job.operation.budget, work: 1 } },
    });
    await refuse(0, "BudgetExceeded");

    alter = undefined;
    trials.length = 0;
    // Same command, same still-empty root: failed attempts did not consume a
    // receipt or publish the simultaneously prepared table. The normal pool
    // has one Worker and must make progress without a nested task.
    expect(await service.handle(journal, command, signal)).toMatchObject({ kind: "Committed" });
    expect(steps).toEqual(["plan", "plan", "prepare", "build", "plan", "plan", "prepare", "build"]);
    expect(planWork).toEqual([64, 64, 64, 64]);
    expect(trials).toHaveLength(2);
    const first = trials[0];
    if (!first) throw Error("Missing static prerequisite trial");
    const owner = parseDurableId("layout:reader", "");
    const expected = await canonicalHash([
      staticFloorSupportQuery.contract,
      genesis.catalog,
      genesis.world,
      genesis.seed,
      owner,
      settleProvider,
      settleType,
      floor.frame,
      { min: [-4, 0, -4], max: [4, 3, 4] },
      floor,
    ]);
    expect(
      trials.every((job) => job.readFloor && job.operation.dependencyFingerprint === expected),
    ).toBe(true);
    expect(journal.read().asset(owner)?.recipe.dependencyFingerprint).toBe(expected);
    const archive = journal.captureRootCheckpoint();

    // Obtain a genuine identical native supplier recipe for another durable
    // owner, rather than hand-editing its digest or provider construction.
    const other = new WorldJournal(genesis);
    expect(await service.handle(other, request("other"), signal)).toMatchObject({
      kind: "Committed",
    });
    const borrowed = other.read().asset(parseDurableId("layout:other", ""))?.recipe;
    if (!borrowed) throw Error("Missing independent owner recipe");
    expect(borrowed.provider).toBe(settleProvider);
    expect(borrowed.dependencyFingerprint).not.toBe(expected);

    mode = "cold";
    steps.length = trials.length = 0;
    pool.dispose();
    pool = worker(telemetry, signal, packs);
    const recovered = WorldJournal.recover(genesis, structuredClone(archive));
    const coldOperations: FloorOperations = {
      ...operations,
      propose() {
        throw Error("Cold support must not run placement search");
      },
    };
    const roles = await restoreFurnishing(recovered, coldOperations, signal, edition);
    expect(roles).toHaveLength(2);
    expect(steps).toEqual(["build"]);
    expect(trials[0]?.retained?.dependencyFingerprint).toBe(expected);
    expect(recovered.captureRootCheckpoint()).toEqual(archive);

    const crossed = WorldJournal.recover(genesis, {
      ...archive,
      batches: archive.batches.map((batch) => ({
        ...batch,
        events: batch.events.map((event) =>
          event.kind === "Asset.Bind" && event.binding.owner === owner
            ? { ...event, binding: { ...event.binding, recipe: borrowed } }
            : event,
        ),
      })),
    });
    steps.length = trials.length = 0;
    await expect(restoreFurnishing(crossed, coldOperations, signal, edition)).rejects.toThrow(
      "Floor readback incomplete: IncompleteContext",
    );
    expect(steps).toEqual([]);
    expect(trials).toEqual([]);
  } finally {
    pool.dispose();
    telemetry.finish(parent, "ok");
    await telemetry.shutdown();
  }
}, 15000);
