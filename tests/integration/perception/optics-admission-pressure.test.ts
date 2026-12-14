import { assert, expect, it } from "vitest";
import { parseDurableId, parseWorldSeed, type Vec3 } from "@scenurgy/contracts";
import { ReliefSampler } from "@scenurgy/nature-pack";
import { terrainRecipe } from "@scenurgy/nature-pack/elevation/terrain-design";
import { surveyReferenceRelief } from "@scenurgy/nature-pack/elevation/terrain-relief-specialist";
import { siteDraft, siteGeneration, restoreSite } from "@scenurgy/settlement-pack/specialists";
import { Telemetry } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import { materializeSite } from "../../../apps/client/compute/site";
import type { DeferredComputeJob } from "../../../apps/client/compute/compute-pool";
import { record, regionalPageCredit } from "../../../apps/client/compute/site/wire";
import { bundledSite } from "../../../apps/client/composition/site-installation";
import {
  regionalWindowLimits,
  scoutPortableRegionalWindows,
} from "../../../apps/client/composition/site/regional-window";
import { regionalReconnaissanceEdition } from "../../../apps/client/compute/site/regional-reconnaissance";
import { installWorkerOptics } from "../../../apps/client/perception/worker/client";
import { terrainWorkerSurvey } from "../../../apps/client/terrain/generation/terrain-worker-survey";
import { companionWorkerTransport } from "../settlement/companion-worker-transport";
import { opticalPortalSnapshot } from "./portal-snapshot";

/** Actual original Standard survey and exact prepared portal are separate
 * read owners. Only their capacity broker is shared, never World authority. */
async function standardSurvey(seed: number, signal: AbortSignal) {
  const kit = await bundledSite();
  const root = {
    world: parseDurableId("test:pressure-standard", ""),
    timeline: parseDurableId("test:main", ""),
    seed: parseWorldSeed(seed),
    catalog: kit.metadata.lock,
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  };
  const world = new WorldJournal(root);
  const writer = await siteGeneration(world, undefined, { installation: kit });
  const committed = await writer.handle(
    siteDraft(root, {
      size: 24,
      cellSize: 4.5,
      relief: 0.37,
      vegetation: 0.12,
      rivers: 0,
      lakes: 0,
      style: { hue: 49, period: 0.32, richness: 0.41 },
      items: [],
      links: [],
      samples: [],
    }),
    signal,
  );
  assert(committed.kind === "Committed", JSON.stringify(committed));
  const source = await restoreSite(world, undefined, kit);
  return { root, world, kit, source, before: world.captureRootCheckpoint() };
}

it.each([1, 2] as const)(
  "does not evict resident sight for a refused batch under real terrain→Site pressure (%s Worker configuration)",
  async (workers) => {
    const life = new AbortController();
    const { signal } = life;
    const outputTokens: { readonly action: string; readonly lease: string }[] = [];
    const work = companionWorkerTransport(workers, (out) => {
      if (record(out) && typeof out.action === "string" && typeof out.lease === "string")
        outputTokens.push({ action: out.action, lease: out.lease });
    });
    const telemetry = new Telemetry("test.real-pressure-optics", false),
      span = telemetry.start("on-demand.reads"),
      trace = telemetry.inject(span);
    const leases: Awaited<ReturnType<typeof installWorkerOptics>>[] = [];
    let waitForAdmission: ((request: DeferredComputeJob<unknown>) => void) | undefined;
    /** Witness the actual wired class and credit; never fake a room in the pool. */
    const pool = {
      prepareAfterAdmission: {
        submitDeferred<R>(job: DeferredComputeJob<R>) {
          const future = work.pool.submitDeferred(job);
          waitForAdmission?.(job);
          return future;
        },
      },
    };
    const services = { pool, telemetry, trace };
    try {
      const site = await standardSurvey(workers === 1 ? 702601 : 953421, signal);
      const portal = await opticalPortalSnapshot(signal);
      const expectedStamp = () => (portal.current() ? portal.snapshot.stamp : undefined);
      const original = await installWorkerOptics(
        work.pool,
        telemetry,
        portal.snapshot,
        expectedStamp,
        signal,
        trace,
      );
      leases.push(original);
      const from = portal.eye.eye,
        to: Vec3 = [from[0], from[1], from[2] + 2];
      const exact = await original.query([{ from, to }]);
      assert(exact.kind === "Observed");
      const nativeToken = outputTokens[0]?.lease;
      assert(nativeToken);
      const nativeWorker = work.dispatched[0]?.thread;

      const seed = parseWorldSeed(8173057);
      const sampler = await ReliefSampler.prepare(terrainRecipe(seed));
      const survey = terrainWorkerSurvey(work.pool, seed, telemetry, trace);
      const cell = { x: 1, z: 0 };
      const barrier = work.holdNext("terrain.tile");
      const tile = survey(sampler, cell, signal);
      const held = await Promise.race([barrier, tile.then(() => undefined)]);
      assert(held, "Actual terrain survey did not reach the hold");
      const queued = new Promise<DeferredComputeJob<unknown>>((notice) => {
        waitForAdmission = notice;
      });
      const geometry = materializeSite(
        pool,
        site.source.request,
        site.source.plan,
        telemetry,
        trace,
        signal,
        "near",
        site.root.catalog,
      );
      const admission = await Promise.race([queued, geometry.then(() => undefined)]);
      assert(admission, "Exact Site geometry did not reach deferred admission");
      waitForAdmission = undefined;
      expect(admission).toMatchObject({ key: "site.geometry", reserveBytes: 8 * 1024 * 1024 });
      expect(admission.reserveBytes).toBe(work.pool.byteLimit);
      // The input is refused before any optical dispatch (including release
      // or install). An unchanged live token remains after the terrain frees
      // the whole Site charge; no speculative retry/new reservation is needed.
      const during = work.dispatched.length;
      for (let i = 0; i < 3; i++)
        await expect(original.query([{ from, to }])).resolves.toEqual({
          kind: "Unknown",
          reason: "AdmissionBusy",
        });
      expect(work.dispatched).toHaveLength(during);
      expect(outputTokens.map(({ action }) => action)).toEqual(["install", "batch"]);
      held.deliver();
      const ready = await geometry;
      expect(ready.batches.length).toBeGreaterThan(0);
      expect(await tile).toEqual(await surveyReferenceRelief(sampler, cell, signal));
      await expect(original.query([{ from, to }])).resolves.toEqual(exact);
      expect(outputTokens.map(({ action, lease }) => [action, lease])).toEqual([
        ["install", nativeToken],
        ["batch", nativeToken],
        ["batch", nativeToken],
      ]);

      // Keep the genuine next optical reply running on realm zero. Read-only
      // terrain reconnaissance is portable and only charges 3 MiB. It can
      // complete on realm one, or queue and progress after cancellation on a
      // single-realm host. Neither inference can borrow the other's authority.
      const optic = work.holdNext("optics.batch"),
        moves = new AbortController();
      const gone = original.query([{ from, to }], moves.signal);
      const eye = await Promise.race([optic, gone.then(() => undefined)]);
      assert(eye, "Current optical batch never reached the hold");
      expect(eye.sent.thread).toBe(nativeWorker);
      const delegated = new Promise<DeferredComputeJob<unknown>>((notice) => {
        waitForAdmission = notice;
      });
      const address = { min: [64_101, -86_003], end: [64_102, -86_002] } as const;
      const scout = scoutPortableRegionalWindows(
        site.world,
        site.kit,
        [address],
        regionalWindowLimits,
        { kind: regionalReconnaissanceEdition, transverseProbes: 2, gradePermille: 175 },
        services,
        signal,
      );
      const scoutAdmission = await Promise.race([delegated, scout.then(() => undefined)]);
      assert(scoutAdmission, "Portable terrain reconnaissance did not enter the same queue");
      waitForAdmission = undefined;
      expect(scoutAdmission).toMatchObject({ reserveBytes: regionalPageCredit, portable: true });
      const scoutOp = "frontier.regional-window";
      if (workers === 2) {
        const result = await scout;
        expect(result).toMatchObject({
          kind: "TerrainReconnaissance",
          usage: { cells: 1, detailPages: 0 },
        });
        expect(work.log.at(-1)?.op).toBe(scoutOp);
        expect(work.log.at(-1)?.thread).not.toBe(nativeWorker);
      } else expect(work.dispatched.at(-1)?.op).toBe("optics.batch");
      moves.abort();
      await expect(gone).resolves.toEqual({ kind: "Unknown", reason: "Cancelled" });
      eye.deliver();
      await expect(scout).resolves.toMatchObject({
        kind: "TerrainReconnaissance",
        usage: { cells: 1, detailPages: 0 },
      });
      await expect(original.query([{ from, to }])).resolves.toEqual(exact);
      expect(work.report().workers).toBe(workers);
      expect(outputTokens.filter(({ action }) => action === "install")).toHaveLength(1);
      expect(outputTokens.every(({ lease }) => lease === nativeToken)).toBe(true);

      // Contrast transient host pressure with a real primary realm's index
      // replacement at the same World stamp. An obsolete query is unavailable,
      // and releasing its original token does not evict the current index.
      const replacement = await installWorkerOptics(
        work.pool,
        telemetry,
        portal.snapshot,
        expectedStamp,
        signal,
        trace,
      );
      leases.push(replacement);
      await expect(original.query([{ from, to }])).resolves.toEqual({
        kind: "Unknown",
        reason: "WorkerUnavailable",
      });
      original.dispose();
      await expect(replacement.query([{ from, to }])).resolves.toEqual(exact);
      expect(
        outputTokens.filter(({ action }) => action === "install").map(({ lease }) => lease),
      ).toHaveLength(2);
      expect(outputTokens.at(-1)?.lease).not.toBe(nativeToken);
      expect(site.world.captureRootCheckpoint()).toEqual(site.before);
    } finally {
      life.abort();
      for (const lease of leases) lease.dispose();
      work.pool.dispose();
      telemetry.finish(span, "ok");
    }
  },
  90_000,
);
