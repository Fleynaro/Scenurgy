import { assert, expect, it } from "vitest";
import { canonicalHash, canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import type { Cell } from "@scenurgy/settlement-pack";
import { centeredSiteClaimChart } from "@scenurgy/settlement-pack/frontier";
import { discoverySide } from "@scenurgy/settlement-pack/regional-discovery";
import {
  restoreSite,
  siteDraft,
  siteFrame,
  siteGeneration,
} from "@scenurgy/settlement-pack/specialists";
import { Telemetry } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import {
  defaultComputePoolLimits,
  type DeferredComputeJob,
} from "../../../apps/client/compute/compute-pool";
import { packetHash } from "../../../apps/client/compute/site/packet";
import { regionalWindowIntent } from "../../../apps/client/compute/site/regional-window-intent";
import { captureRegionalWindows } from "../../../apps/client/compute/site/regional-window-plan";
import {
  record,
  regionalPageCredit,
  regionalPageInputLimits,
  regionalPageOutputBytes,
  regionalWindowProfile,
  type SiteJob,
} from "../../../apps/client/compute/site/wire";
import { executeSiteWork } from "../../../apps/client/compute/site/worker";
import { siteForLock } from "../../../apps/client/composition/site-installation";
import {
  planPortableRegionalWindows,
  planSignedRegionalWindows,
  regionalWindowLimits,
  type RegionalWindow,
} from "../../../apps/client/composition/site/regional-window";
import { scopedContinuationPreviewCatalog } from "../../../apps/client/composition/site/scoped-continuation.edition";
import { transport } from "../assets/site-transport";
import { companionWorkerTransport } from "./companion-worker-transport";

const op = "frontier.regional-window";
const id = (p: string) => parseDurableId("window-worker:" + p, "");
const unit = ([x, z]: Cell): RegionalWindow => ({ min: [x, z], end: [x + 1, z + 1] });

it("scouts adjacent signed windows in opposite delivery order on two real cold workers, with one-worker fallback", async () => {
  const kit = await siteForLock(scopedContinuationPreviewCatalog),
    controller = new AbortController(),
    { signal } = controller;
  // Real remote source with one original dry survey, exact policy, and
  // tighter local override. No preselected edge, route or stock geometry.
  const root = {
    world: id("signed"),
    timeline: id("author"),
    catalog: kit.metadata.lock,
    seed: parseWorldSeed(601229),
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  };
  const x = -65_400,
    z = 64_313;
  const size = 24,
    cellSize = 4.75;
  const chart = centeredSiteClaimChart({ size, cellSize });
  assert(chart);
  const metre = (n: number, axis: 0 | 1) =>
    (chart.originMm[axis] + n * discoverySide * chart.pitchMm) / 1000;
  const volume = (x0: number, x1: number, z0: number, z1: number) => ({
    kind: "volume" as const,
    min: [metre(x0, 0), -64, metre(z0, 1)] as const,
    max: [metre(x1, 0), 256, metre(z1, 1)] as const,
  });
  const world = new WorldJournal(root);
  const draft = siteDraft(root, {
    size,
    cellSize,
    relief: 0.51,
    vegetation: 0.08,
    style: { hue: 51, period: 0.32, richness: 0.46 },
    rivers: 0,
    lakes: 0,
    samples: [],
    items: [],
    links: [],
  });
  const generation = await siteGeneration(world, undefined, { installation: kit });
  const born = await generation.handle(
    {
      ...draft,
      shapes: {
        ...draft.shapes,
        region: volume(x - 2, x + 12, z - 2, z + 6),
        local: volume(x, x + 2, z, z + 2),
      },
      constraints: [
        ...draft.constraints,
        {
          id: "scope.broad",
          op: "continuation:region",
          args: [{ shape: "region" }, "built:Housing", 1, 3, 1, 3, 2500],
        },
        {
          id: "scope.local",
          op: "continuation:override",
          args: [{ shape: "local" }, "built:Dwelling", 1, 1, 1, 2, 2500],
        },
      ],
    },
    signal,
  );
  assert(born.kind === "Committed", JSON.stringify(born));
  const checkpoint = world.captureRootCheckpoint();
  const left = unit([x, z]),
    right = unit([x + 1, z]),
    far = unit([x + 11, z]);
  const expected = await Promise.all([
    planSignedRegionalWindows(world, kit, [left, far], regionalWindowLimits, signal),
    planSignedRegionalWindows(world, kit, [right, far], regionalWindowLimits, signal),
  ]);
  assert(expected.every(({ kind }) => kind === "PlanningOnly"));
  const telemetry = new Telemetry("test.regional-window-worker", false),
    span = telemetry.start("portable.regional.windows"),
    trace = telemetry.inject(span);
  const bytes: number[] = [];
  const real = companionWorkerTransport(2, (message) => {
    if (record(message) && record(message.value) && message.value.packed instanceof ArrayBuffer)
      bytes.push(message.value.packed.byteLength);
  });
  const one = companionWorkerTransport(1, () => {});
  const services = (pool: Pick<typeof real.pool, "submitDeferred">) => ({
    pool: { prepareAfterAdmission: pool },
    telemetry,
    trace,
  });
  const charges: number[] = [];
  const observe = {
    submitDeferred<T>(job: DeferredComputeJob<T>) {
      charges.push(job.reserveBytes);
      return real.pool.submitDeferred(job);
    },
  };
  const read = (queries: readonly RegionalWindow[], lifetime: AbortSignal = signal) =>
    planPortableRegionalWindows(
      world,
      kit,
      queries,
      regionalWindowLimits,
      services(observe),
      lifetime,
    );
  try {
    const pending = real.holdNext(op);
    const after = read([left, far]);
    await expect.poll(() => real.dispatched.length, { timeout: 7000 }).toBe(1);
    const before = read([far, right]);
    const gate = await Promise.race([pending, after.then(() => undefined)]);
    assert(gate, "The first terminal reply did not cross the real Worker gate");
    let first: Awaited<typeof before>;
    try {
      first = await before;
      expect(real.log).toHaveLength(1);
      expect(real.log[0]?.thread).not.toBe(gate.sent.thread);
      expect(real.dispatched.map(({ op }) => op)).toEqual([op, op]);
      expect(real.pool.byteLimit).toBe(defaultComputePoolLimits.bytes);
      expect(charges).toEqual([regionalPageCredit, regionalPageCredit]);
      expect(charges.reduce((a, b) => a + b, 0)).toBeLessThan(real.pool.byteLimit);
      expect(
        real.dispatched.every(
          ({ input }) => input > 0 && input <= regionalPageInputLimits.maxBytes,
        ),
      ).toBe(true);
      expect(first).toEqual(expected[1]);
    } finally {
      gate.deliver();
    }
    const second = await after;
    assert(first.kind === "PlanningOnly" && second.kind === "PlanningOnly");
    expect(second).toEqual(expected[0]);
    const edge = second.plan.find(
      ({ edge }) => edge.axis === 0 && edge.lower[0] === x && edge.lower[1] === z,
    );
    assert(edge && edge.kind !== "OutsideCharter");
    expect(edge.clause).toBe("scope.local");
    expect(first.plan.find(({ id }) => id === edge.id)).toEqual(edge);
    expect(bytes).toHaveLength(2);
    expect(bytes.every((n) => n > 0 && n <= regionalPageOutputBytes)).toBe(true);

    const cold = WorldJournal.recover(root, structuredClone(checkpoint));
    await expect(
      planPortableRegionalWindows(
        cold,
        kit,
        [far, left],
        regionalWindowLimits,
        services(one.pool),
        signal,
      ),
    ).resolves.toEqual(second);
    await expect(
      planPortableRegionalWindows(
        cold,
        kit,
        [right, far],
        regionalWindowLimits,
        services(one.pool),
        signal,
      ),
    ).resolves.toEqual(first);
    expect(new Set(one.dispatched.map(({ thread }) => thread)).size).toBe(1);
    expect(one.dispatched.map(({ op }) => op)).toEqual([op, op]);
    expect(one.pool.parallelism).toBe(1);

    const old = real.dispatched.length;
    await expect(
      planPortableRegionalWindows(
        world,
        kit,
        [left, far],
        { ...regionalWindowLimits, samples: 1 },
        services(observe),
        signal,
      ),
    ).resolves.toEqual({ kind: "Refused", reason: "BudgetExceeded" });
    expect(real.dispatched).toHaveLength(old);
    const stopped = real.holdNext(op);
    const cancel = new AbortController();
    const cancelled = read([left], cancel.signal);
    const rejected = expect(cancelled).rejects.toMatchObject({ name: "AbortError" });
    const unseen = await stopped;
    cancel.abort();
    unseen.deliver();
    await rejected;
    expect(world.captureRootCheckpoint()).toEqual(checkpoint);

    // Rehashed raw source bytes still have to match the receiver's exact
    // retained recipe. A Worker does not trust a packet merely for using SHA.
    const [binding] = world.read().occupancy(siteFrame, 2).assets;
    const original = await restoreSite(world, undefined, kit);
    const authored = original.continuationPolicies;
    const window = captureRegionalWindows([left], regionalWindowLimits);
    assert(binding && authored && window.kind === "Captured");
    const intent = regionalWindowIntent(authored.origin, world.head(), window);
    const raw = {
      op,
      version: regionalWindowProfile,
      catalog: kit.metadata.lock,
      recipe: structuredClone(binding.recipe),
      intent,
      intentHash: await canonicalHash(intent),
    };
    const doc = raw.recipe.construction;
    assert(record(doc) && record(doc.plan) && Array.isArray(doc.plan.tiles));
    const ground: unknown = doc.plan.tiles[0];
    assert(record(ground) && typeof ground.y === "number");
    ground.y += 0.125;
    const packet = new TextEncoder().encode(canonicalJson(raw)).buffer;
    const work: SiteJob = {
      kind: "site.work",
      version: 1,
      profile: regionalWindowProfile,
      packet,
      hash: await packetHash(packet),
      trace,
    };
    await expect(executeSiteWork(work, telemetry, signal)).rejects.toThrow(
      "Changed portable survey",
    );
    await expect(
      executeSiteWork(
        { ...work, packet: new ArrayBuffer(regionalPageInputLimits.maxBytes + 1) },
        telemetry,
        signal,
      ),
    ).rejects.toThrow("exceeds its byte allowance");

    const corrupted = transport(telemetry, kit, (message) => {
      if (record(message) && record(message.value) && message.value.packed instanceof ArrayBuffer)
        message.value.packed = new TextEncoder().encode('{"kind":"PlanningOnly"}').buffer;
    });
    try {
      await expect(
        planPortableRegionalWindows(
          world,
          kit,
          [right],
          regionalWindowLimits,
          services(corrupted.pool),
          signal,
        ),
      ).resolves.toEqual({ kind: "Refused", reason: "IncompleteContext" });
    } finally {
      corrupted.pool.dispose();
    }
    const delayed = real.holdNext(op);
    const outdated = read([right]);
    const remote = await delayed;
    world.acquireWriter();
    remote.deliver();
    await expect(outdated).resolves.toEqual({ kind: "Refused", reason: "Stale" });
    expect(world.captureRootCheckpoint().batches).toEqual(checkpoint.batches);
    expect(world.captureRootCheckpoint().receipts).toEqual(checkpoint.receipts);
  } finally {
    controller.abort();
    real.pool.dispose();
    one.pool.dispose();
    telemetry.finish(span, "ok");
    await telemetry.shutdown();
  }
}, 75_000);
