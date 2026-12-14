import { assert, expect, it } from "vitest";
import { hashAssetRecipe, type AssetRecipeRecord } from "@scenurgy/asset-sdk";
import { canonicalHash, canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import type { Cell } from "@scenurgy/settlement-pack";
import { planSiteFrontier } from "@scenurgy/settlement-pack/frontier";
import { canonicalDiscoveryEdge } from "@scenurgy/settlement-pack/regional-discovery";
import {
  restoreSite,
  siteDraft,
  siteFrame,
  siteGeneration,
} from "@scenurgy/settlement-pack/specialists";
import { Telemetry } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import { bundledSite, siteForLock } from "../../../apps/client/composition/site-installation";
import { scopedContinuationPreviewCatalog } from "../../../apps/client/composition/site/scoped-continuation.edition";
import {
  planPortableRegionalWindows,
  readRegionalWindowSource,
  regionalWindowLimits,
  scoutPortableRegionalWindows,
  type RegionalWindow,
  type SignedRegionalWindowPlan,
} from "../../../apps/client/composition/site/regional-window";
import {
  defaultComputePoolLimits,
  type DeferredComputeJob,
} from "../../../apps/client/compute/compute-pool";
import {
  regionalReconnaissanceEdition,
  type RegionalReconnaissance,
} from "../../../apps/client/compute/site/regional-reconnaissance";
import {
  record,
  regionalPageCredit,
  regionalPageInputLimits,
  regionalPageOutputBytes,
} from "../../../apps/client/compute/site/wire";
import { readPortableRegionalWindow } from "../../../apps/client/compute/site";
import { packetHash } from "../../../apps/client/compute/site/packet";
import { regionalWindowIntent } from "../../../apps/client/compute/site/regional-window-intent";
import { captureRegionalWindows } from "../../../apps/client/compute/site/regional-window-plan";
import { executeSiteWork } from "../../../apps/client/compute/site/worker";
import { regionalWindowProfile } from "../../../apps/client/compute/site/wire";
import { companionWorkerTransport } from "./companion-worker-transport";

const id = (name: string) => parseDurableId("plain-sparse-terrain:" + name, "");
const unit = ([x, z]: Cell): RegionalWindow => ({ min: [x, z], end: [x + 1, z + 1] });
const op = "frontier.regional-window";
const policy = {
  kind: regionalReconnaissanceEdition,
  transverseProbes: 3,
  gradePermille: 215,
} as const;
const left: Cell = [-34_009, 64_012],
  right: Cell = [-34_008, 64_012];
const low: Cell = [37_415, -77_204],
  high: Cell = [37_415, -77_203];
const forward = [unit(left), unit(low)],
  reverse = [unit(high), unit(right)];

it("scouts unpainted opposite remote edges through the bounded worker without authorizing or building any feature", async () => {
  const signal = new AbortController().signal;
  const kit = await bundledSite();
  const root = {
    world: id("held-out-a"),
    timeline: id("original"),
    catalog: kit.metadata.lock,
    seed: parseWorldSeed(702601),
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  };
  const pitch = 4.125;
  const world = new WorldJournal(root),
    writer = await siteGeneration(world, undefined, { installation: kit });
  const admitted = await writer.handle(
    siteDraft(root, {
      size: 24,
      cellSize: pitch,
      relief: 0.37,
      vegetation: 0.12,
      rivers: 0,
      lakes: 0,
      style: { hue: 42, period: 0.71, richness: 0.31 },
      items: [],
      links: [],
      samples: [],
    }),
    signal,
  );
  assert(admitted.kind === "Committed", JSON.stringify(admitted));
  const saved = world.captureRootCheckpoint();
  const original = await restoreSite(world, undefined, kit);
  const field = planSiteFrontier(original.request, original.plan, kit.stock, kit);
  assert(field.kind === "Planned");
  expect(original.continuationPolicies).toBeUndefined();
  expect(original.continuation).toBeUndefined();
  expect(original.request.samples).toEqual([]);
  const bytes: number[] = [];
  const real = companionWorkerTransport(2, (output) => {
    if (record(output) && record(output.value) && output.value.packed instanceof ArrayBuffer)
      bytes.push(output.value.packed.byteLength);
  });
  const cold = companionWorkerTransport(1, () => {});
  const telemetry = new Telemetry("test.regional-reconnaissance", false),
    span = telemetry.start("unchartered.terrain.scout"),
    trace = telemetry.inject(span);
  const credits: number[] = [];
  const reader = {
    pool: {
      prepareAfterAdmission: {
        submitDeferred<T>(job: DeferredComputeJob<T>) {
          credits.push(job.reserveBytes);
          return real.pool.submitDeferred(job);
        },
      },
    },
    telemetry,
    trace,
  };
  const examine = (
    queries: readonly RegionalWindow[],
    lifetime = signal,
    criteria: RegionalReconnaissance = policy,
  ) =>
    scoutPortableRegionalWindows(
      world,
      kit,
      queries,
      regionalWindowLimits,
      criteria,
      reader,
      lifetime,
    );
  try {
    await expect(
      planPortableRegionalWindows(world, kit, forward, regionalWindowLimits, reader, signal),
    ).resolves.toEqual({ kind: "Refused", reason: "NeedsInput" });
    const foreign = {
      ...policy,
      kind: "site:regional-window/v1",
    } as unknown as RegionalReconnaissance;
    await expect(examine(forward, signal, foreign)).resolves.toEqual({
      kind: "Refused",
      reason: "Scope",
    });
    await expect(
      scoutPortableRegionalWindows(
        world,
        kit,
        forward,
        { ...regionalWindowLimits, samples: 95 },
        policy,
        reader,
        signal,
      ),
    ).resolves.toEqual({ kind: "Refused", reason: "BudgetExceeded" });
    expect(real.dispatched).toHaveLength(0);
    const reply = real.holdNext(op);
    const first = examine(forward);
    await expect.poll(() => real.dispatched.length, { timeout: 10_000 }).toBe(1);
    const second = examine(reverse);
    const pending = await Promise.race([reply, first.then(() => undefined)]);
    assert(pending);
    let b: Awaited<typeof second>;
    try {
      b = await second;
      expect(real.log).toHaveLength(1);
      expect(real.log[0]?.thread).not.toBe(pending.sent.thread);
      expect(credits).toEqual([regionalPageCredit, regionalPageCredit]);
      expect(credits.reduce((a, n) => a + n)).toBeLessThan(defaultComputePoolLimits.bytes);
    } finally {
      pending.deliver();
    }
    const a = await first;
    assert(
      a.kind === "TerrainReconnaissance" && b.kind === "TerrainReconnaissance",
      JSON.stringify([a.kind, b.kind]),
    );
    expect(a.source).toEqual(b.source);
    for (const report of [a, b]) {
      expect(report.usage).toMatchObject({
        cells: 2,
        edges: 8,
        samples: 96,
        detailPages: 0,
        reservedSamples: 96,
      });
      expect(report.usage.bytes).toBeLessThan(report.usage.reservedBytes);
      const statuses = report.edges.flatMap(({ runs }) => runs.map(({ status }) => status));
      expect(statuses).toEqual(Array.from({ length: 24 }, () => "DrySample"));
      expect(report.edges.every(({ kind }) => kind === "DrySampleOpportunity")).toBe(true);
      for (const edge of report.edges) {
        expect(new Set(edge.runs.map(({ station }) => station)).size).toBe(3);
        for (const candidate of edge.runs) {
          expect(candidate.profile).toHaveLength(4);
          for (const p of candidate.profile) {
            expect(Math.min(Math.abs(p.at[0]), Math.abs(p.at[1])) * pitch).toBeGreaterThan(
              2_000_000,
            );
            const savedStation = field.sample(...p.at);
            expect(p).toMatchObject({
              yMm: Math.round(savedStation.y * 1000),
              wet: savedStation.water,
              retained: false,
            });
          }
        }
      }
    }
    for (const { endpoints, cutMm } of [
      { endpoints: [left, right], cutMm: -2_244_577_500 },
      { endpoints: [high, low], cutMm: -5_095_447_500 },
    ]) {
      const edge = canonicalDiscoveryEdge(endpoints);
      assert(edge);
      const row = a.edges.find(({ edge: got }) => canonicalJson(got) === canonicalJson(edge));
      assert(row);
      expect(row.cutMm).toBe(cutMm);
      expect(b.edges.find(({ id: got }) => got === row.id)).toEqual(row);
    }
    expect(
      new Set(
        [...a.edges, ...b.edges].flatMap(({ id, runs }) =>
          runs.map(({ station }) => id + ":" + String(station)),
        ),
      ).size,
    ).toBe(42);
    expect(real.report().geometry).toBe(0);
    expect(real.report().jobs).toEqual({ [op]: 2 });
    expect(bytes).toHaveLength(2);
    expect(bytes.every((n) => n > 0 && n <= regionalPageOutputBytes)).toBe(true);
    expect(real.dispatched.every(({ input }) => input <= regionalPageInputLimits.maxBytes)).toBe(
      true,
    );
    expect(
      readRegionalWindowSource(world, kit, {
        ...a,
        kind: "PlanningOnly",
      } as unknown as SignedRegionalWindowPlan),
    ).toBeUndefined();

    const [carrier] = world.read().occupancy(siteFrame, 2).assets;
    assert(carrier);
    expect(Object.hasOwn(carrier.recipe.construction, "siteSource")).toBe(false);
    // The unchanged transport cannot decode the exact same plain recipe
    // as a chartered read: mode selection is independently verified there.
    const clock = world.head();
    const anchor = {
      world: clock.world,
      catalog: clock.catalog,
      seed: clock.seed,
      frame: siteFrame,
    };
    const send = (recipe: AssetRecipeRecord, criteria?: RegionalReconnaissance) => {
      const wanted = captureRegionalWindows(forward, regionalWindowLimits, criteria);
      assert(wanted.kind === "Captured");
      return readPortableRegionalWindow(
        { prepareAfterAdmission: real.pool },
        recipe,
        regionalWindowIntent(anchor, clock, wanted),
        wanted,
        telemetry,
        trace,
        signal,
        () => world.head() === clock,
      );
    };
    await expect(send(carrier.recipe)).rejects.toThrow();
    await expect(
      send({ ...carrier.recipe, dependencyFingerprint: "0".repeat(64) }, policy),
    ).rejects.toThrow();
    expect(world.captureRootCheckpoint()).toEqual(saved);

    // Recover two independent immutable Worlds and demand in reverse order
    // on a single real Worker, without an earlier page bind or a local memo.
    for (const [queried, expected] of [
      [reverse, b],
      [forward, a],
    ] as const) {
      const restored = WorldJournal.recover(root, structuredClone(saved));
      await expect(
        scoutPortableRegionalWindows(
          restored,
          kit,
          [...queried].reverse(),
          regionalWindowLimits,
          policy,
          { ...reader, pool: { prepareAfterAdmission: cold.pool } },
          signal,
        ),
      ).resolves.toEqual(expected);
      expect(restored.captureRootCheckpoint()).toEqual(saved);
    }
    expect(cold.report()).toMatchObject({ workers: 1, jobs: { [op]: 2 }, geometry: 0 });

    const stricter = await examine(forward, signal, { ...policy, gradePermille: 0 });
    assert(stricter.kind === "TerrainReconnaissance");
    expect(
      stricter.edges.every(
        ({ kind, runs }) =>
          kind === "NoSupportedSample" && runs.every(({ status }) => status === "Grade"),
      ),
    ).toBe(true);
    expect(
      stricter.edges.map(({ id, runs }) => [
        id,
        runs.map(({ station, profile }) => [station, profile]),
      ]),
    ).toEqual(
      a.edges.map(({ id, runs }) => [id, runs.map(({ station, profile }) => [station, profile])]),
    );
    const inside = await examine([unit([0, 0])]);
    assert(inside.kind === "TerrainReconnaissance");
    const boundary = inside.edges.find(({ edge }) => edge.cut === 0);
    assert(boundary);
    expect(boundary.kind).toBe("NoSupportedSample");
    expect(boundary.runs.every(({ status }) => status === "Preserve")).toBe(true);

    // Alter a genuine terminal Worker's body while retaining its source,
    // answer envelope and original correlation hash. Even a newly hashed
    // compact body cannot replace the host's independent measurement.
    const tamper = real.holdNext(op);
    const altered = examine(forward);
    const shot = await tamper;
    const out = shot.output;
    assert(record(out) && record(out.value) && out.value.packed instanceof ArrayBuffer);
    const decoded = JSON.parse(new TextDecoder().decode(out.value.packed)) as typeof a;
    const changed = { ...decoded.source, recipe: "0".repeat(64) };
    out.value.packed = new TextEncoder().encode(
      canonicalJson({
        ...decoded,
        source: changed,
        digest: await canonicalHash({
          source: changed,
          policy: decoded.policy,
          edges: decoded.edges,
        }),
      }),
    ).buffer;
    shot.deliver();
    await expect(altered).resolves.toEqual({ kind: "Refused", reason: "IncompleteContext" });

    const cancel = new AbortController();
    const stop = real.holdNext(op);
    const cancelled = expect(examine(forward, cancel.signal)).rejects.toMatchObject({
      name: "AbortError",
    });
    const suspended = await stop;
    cancel.abort();
    suspended.deliver();
    await cancelled;
    expect(world.captureRootCheckpoint()).toEqual(saved);
    const defer = real.holdNext(op);
    const stale = examine(reverse);
    const delayed = await defer;
    world.acquireWriter();
    delayed.deliver();
    await expect(stale).resolves.toEqual({ kind: "Refused", reason: "Stale" });
    expect(world.captureRootCheckpoint().batches).toEqual(saved.batches);
    expect(world.captureRootCheckpoint().receipts).toEqual(saved.receipts);
    expect(world.read().occupancy(siteFrame, 2)).toMatchObject({
      assets: [expect.anything()],
      reservations: [],
    });
  } finally {
    real.pool.dispose();
    cold.pool.dispose();
    telemetry.finish(span, "ok");
  }
}, 90_000);

it("does not use reconnaissance to bypass an admitted original Director scope", async () => {
  const signal = new AbortController().signal;
  const kit = await siteForLock(scopedContinuationPreviewCatalog);
  const root = {
    world: id("authored-zone"),
    timeline: id("signed"),
    catalog: kit.metadata.lock,
    seed: parseWorldSeed(499703),
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  };
  const world = new WorldJournal(root),
    writer = await siteGeneration(world, undefined, { installation: kit });
  const base = siteDraft(root, {
    size: 24,
    cellSize: 4.5,
    relief: 0.17,
    vegetation: 0,
    rivers: 0,
    lakes: 0,
    style: { hue: 66, period: 0.4, richness: 0.5 },
    items: [],
    links: [],
    samples: [],
  });
  const committed = await writer.handle(
    {
      ...base,
      shapes: {
        ...base.shapes,
        region: { kind: "volume", min: [90, -64, -54], max: [162, 256, 90] },
      },
      constraints: [
        ...base.constraints,
        {
          id: "original.scope",
          op: "continuation:region",
          args: [{ shape: "region" }, "built:Dwelling", 1, 1, 1, 2, 2500],
        },
      ],
    },
    signal,
  );
  assert(committed.kind === "Committed", JSON.stringify(committed));
  const initial = world.captureRootCheckpoint();
  const telemetry = new Telemetry("test.reconnaissance.no-charter-bypass", false),
    span = telemetry.start("charter.control");
  try {
    const services = {
      pool: {
        prepareAfterAdmission: {
          submitDeferred<T>(): Promise<T> {
            throw Error("Typed original was sent to unchartered scout");
          },
        },
      },
      telemetry,
      trace: telemetry.inject(span),
    };
    for (const region of [[2, 0], left] as const) {
      await expect(
        scoutPortableRegionalWindows(
          world,
          kit,
          [unit(region)],
          regionalWindowLimits,
          policy,
          services,
          signal,
        ),
      ).resolves.toEqual({ kind: "Refused", reason: "Scope" });
    }
    const [carrier] = world.read().occupancy(siteFrame, 2).assets;
    const expected = world.head();
    const wanted = captureRegionalWindows([unit([2, 0])], regionalWindowLimits, policy);
    assert(carrier && wanted.kind === "Captured");
    const intent = regionalWindowIntent(
      {
        world: expected.world,
        catalog: expected.catalog,
        seed: expected.seed,
        frame: siteFrame,
      },
      expected,
      wanted,
    );
    const read = async (recipe: AssetRecipeRecord) => {
      const packet = new TextEncoder().encode(
        canonicalJson(
          {
            catalog: expected.catalog,
            op,
            version: regionalWindowProfile,
            recipe,
            intent,
            intentHash: await canonicalHash(intent),
          },
          regionalPageInputLimits,
        ),
      ).buffer;
      return executeSiteWork(
        {
          kind: "site.work",
          version: 1,
          profile: regionalWindowProfile,
          packet,
          hash: await packetHash(packet),
          trace: services.trace,
        },
        telemetry,
        signal,
        kit,
      );
    };
    await expect(read(carrier.recipe)).rejects.toThrow("Unchartered terrain scout conflicts");
    // Removing the required typed carrier and recomputing the asset hash
    // must not smuggle a formerly directed scope through the plain reader.
    const { digest: originalDigest, ...metadata } = carrier.recipe;
    assert(record(metadata.construction));
    const { siteSource: removed, ...construction } = metadata.construction;
    expect(removed).toBeDefined();
    const bare = { ...metadata, construction };
    const digest = await hashAssetRecipe(bare);
    expect(digest).not.toBe(originalDigest);
    await expect(read({ ...bare, digest })).rejects.toThrow(
      "Portable read requires a bounded original terrain carrier",
    );
    expect(world.captureRootCheckpoint()).toEqual(initial);
  } finally {
    telemetry.finish(span, "ok");
  }
});
