import { assert, expect, it } from "vitest";
import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import {
  buildSiteGeometry,
  verifyBuiltDryLanding,
  type SiteSketch,
} from "@scenurgy/settlement-pack";
import {
  restoreSite,
  siteDraft,
  siteLayoutCapability,
  type WalkApproachJob,
} from "@scenurgy/settlement-pack/specialists";
import { Telemetry } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { bundledSite, siteForLock } from "../../../apps/client/composition/site-installation";
import { walkApproachCatalog } from "../../../apps/client/composition/site/walk-approach.edition";
import { workerWalkApproach } from "../../../apps/client/compute/walk-approach";
import {
  walkContactBytes,
  walkCredit,
  walkGeometryBytes,
  walkInput,
  walkProfile,
  walkTransferLimit,
  type WalkWork,
} from "../../../apps/client/compute/walk-approach/wire";
import { walkBuffers } from "../../../apps/client/compute/walk-approach/reply";
import { geometryBytes, packetHash } from "../../../apps/client/compute/site/packet";
import type { DeferredComputeJob } from "../../../apps/client/compute/compute-pool";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { companionWorkerTransport } from "../settlement/companion-worker-transport";
import { excursion, front, route } from "../settlement/site-footpath";

const stop = new AbortController().signal;

const survey: SiteSketch = {
  size: 20,
  cellSize: 6.25,
  relief: 1.1,
  vegetation: 0.1,
  rivers: 0,
  lakes: 0,
  style: { period: 0.78, richness: 0.64, hue: 173.3 },
  samples: [],
  items: [
    { id: "offices", form: "built:Shop", pin: [11, 5], floors: 2 },
    { id: "arbor", form: "civic-fixtures:ShadeStructure", region: [8, 12, 13, 16] },
    { id: "rest", form: "street-fixtures:WaitingPlace", pin: [4, 11] },
  ],
  links: [
    { from: "offices", to: "arbor", kind: "connect", distance: 1 },
    { from: "arbor", to: "rest", kind: "connect", distance: 1 },
  ],
};

it("reopens the exact physical walk through one real bounded Worker, with no stale or cancelled byte adoption", async () => {
  const kit = await siteForLock(walkApproachCatalog);
  const standard = await bundledSite();
  expect(kit.metadata.lock).toBe(walkApproachCatalog);
  expect(standard.metadata.lock).not.toBe(walkApproachCatalog);
  expect(standard.stock.hasWalkApproach).toBe(false);
  const root = {
    world: parseDurableId("walkworker:world", ""),
    timeline: parseDurableId("walkworker:initial", ""),
    seed: parseWorldSeed(81057),
    catalog: kit.metadata.lock,
    revision: 0,
    writerEpoch: 1,
    nextSequence: 1,
  };
  const world = new WorldJournal(root);
  const starting = world.snapshot();
  const staged: unknown[] = [];
  const real = companionWorkerTransport(1, (output) => staged.push(output));
  const telemetry = new Telemetry("test.walk.worker", false);
  const span = telemetry.start("initial-and-cold");
  const trace = telemetry.inject(span);
  const credits: number[] = [];
  const reserve = {
    submitDeferred<T>(job: DeferredComputeJob<T>) {
      credits.push(job.reserveBytes);
      return real.pool.submitDeferred(job);
    },
  };
  const freshReader = workerWalkApproach(
    reserve,
    telemetry,
    trace,
    () => world.head() === starting.head && world.read() === starting.view,
  );
  let issued: WalkApproachJob | undefined;
  const command = canonicalJson({ ...siteDraft(root, survey), expectedRevision: 0 });
  try {
    const host = await installedWorldGeneration({}, [
      siteLayoutCapability(kit, undefined, {
        async walkApproach(job, signal) {
          issued = job;
          return freshReader(job, signal);
        },
      }),
    ]);
    const result = await host.handle(world, command, stop);
    assert(result.kind === "Committed", canonicalJson(result));
    assert(issued);
    expect(real.dispatched).toHaveLength(1);
    expect(real.dispatched[0]?.thread).toBeGreaterThan(0);
    expect(staged[0]).toMatchObject({
      kind: "site.walk-approach.result",
      catalog: walkApproachCatalog,
      source: issued.ground.recipe.digest,
      subject: issued.subject.recipe.digest,
    });
    expect(credits).toEqual([walkCredit]);
    expect(walkCredit).toBeLessThan(real.pool.byteLimit);
    expect(real.dispatched[0]?.input).toBeLessThanOrEqual(walkInput.maxBytes);

    const saved = world.captureRootCheckpoint();
    const cold = WorldJournal.recover(root, structuredClone(saved));
    const frozen = cold.snapshot();
    const { plan, request, readback } = await restoreSite(cold, undefined, kit, undefined, {
      detail: "near",
      maxBytes: 2 * 1024 * 1024,
      signal: stop,
    });
    const ground = cold.read().asset(issued.ground.owner),
      subject = cold.read().asset(issued.subject.owner);
    assert(ground && subject);
    const job = { ...issued, ground, subject, plan, request };
    let live = true;
    const current = () => live && frozen.head === cold.head() && frozen.view === cold.read();
    const read = workerWalkApproach(reserve, telemetry, trace, current);
    const collected = await read(job, stop);
    assert(collected && collected.job === job);
    expect(real.dispatched).toHaveLength(2);
    expect(credits).toEqual([walkCredit, walkCredit]);
    expect(new Set(real.dispatched.map((row) => row.thread)).size).toBe(1);
    const data = collected.source;
    const buffers = walkBuffers(data);
    expect(buffers.length).toBeLessThanOrEqual(walkTransferLimit);
    expect(geometryBytes(data.near.batches)).toBeLessThanOrEqual(walkGeometryBytes.near);
    expect(geometryBytes(data.far.batches)).toBeLessThanOrEqual(walkGeometryBytes.far);
    expect(
      data.contacts.reduce((n, c) => n + c.positions.byteLength + c.indices.byteLength, 0),
    ).toBeLessThanOrEqual(walkContactBytes);
    expect(await freshReader(issued, stop)).toBeUndefined();
    expect(await read({ ...job, catalog: standard.metadata.lock }, stop)).toBeUndefined();
    expect(real.dispatched).toHaveLength(2);
    expect(verifyBuiltDryLanding(plan, data, job.local, job.profile).kind).toBe("Measured");
    const lease = readback?.open(request, plan, kit.metadata.lock, "near", stop);
    assert(lease);
    lease.accept(0, data.near);
    expect(lease.finish(data.near)).toBeGreaterThan(0);
    const physical = await readSiteSurfaces(data.near, plan, stop);
    assert(physical);
    expect(physical.contacts).toEqual(data.contacts);
    expect(data.near.batches).toEqual(
      buildSiteGeometry(plan, "near", 0, plan.size, undefined, kit.stock).batches,
    );
    expect(data.far.batches).toEqual(
      buildSiteGeometry(plan, "far", 0, plan.size, undefined, kit.stock).batches,
    );

    const from = plan.placed.find((p) => p.id === "offices"),
      to = plan.placed.find((p) => p.id === job.local);
    assert(from && to);
    const begin = front(from),
      end = front(to);
    await excursion(plan, physical, stop, begin, 0, ({ move, point }) => {
      for (const p of route(plan, begin, end)) move(point(p));
      move(point(to.at));
      move(point(end));
      for (const p of route(plan, end, begin)) move(point(p));
    });

    const staleGate = real.holdNext("other");
    const staleRead = read(job, stop);
    const staleReply = await Promise.race([staleGate, staleRead.then(() => undefined)]);
    assert(staleReply);
    live = false;
    staleReply.deliver();
    expect(await staleRead).toBeUndefined();
    live = true;

    const abort = new AbortController();
    const cancelGate = real.holdNext("other");
    const cancelled = read(job, abort.signal);
    const cancelledReply = await Promise.race([cancelGate, cancelled.then(() => undefined)]);
    assert(cancelledReply);
    const rejected = expect(cancelled).rejects.toMatchObject({ name: "AbortError" });
    abort.abort();
    try {
      await rejected;
    } finally {
      cancelledReply.deliver();
    }

    // Re-hash new payloads so the production Worker cannot reject these
    // cases merely because a copied transport hash was stale.
    const raw = { catalog: walkApproachCatalog, ground, subject, nonce: [8, 14, 43, 92] };
    const transmit = async (packet: ArrayBuffer) => {
      const input: WalkWork = {
        kind: "site.walk-approach",
        version: 1,
        profile: walkProfile,
        trace,
        hash: await packetHash(packet),
        packet,
      };
      return real.pool.submit({
        key: "site.walk-approach.invalid",
        priority: 0,
        reserveBytes: walkCredit,
        signal: stop,
        input,
        transfer: [packet],
        decode: (output) => output,
      });
    };
    const encoded = (v: unknown) => new TextEncoder().encode(canonicalJson(v, walkInput)).buffer;
    await expect(transmit(encoded({ ...raw, catalog: standard.metadata.lock }))).rejects.toThrow();
    await expect(
      transmit(
        encoded({
          ...raw,
          subject: { ...subject, pose: { ...subject.pose, position: [1, 1, 1] } },
        }),
      ),
    ).rejects.toThrow();
    const oversized = new ArrayBuffer(walkInput.maxBytes + 1);
    await expect(transmit(oversized)).rejects.toThrow();
    expect(await read(job, stop)).toBeDefined();
    expect(cold.captureRootCheckpoint()).toEqual(saved);
    expect(world.captureRootCheckpoint()).toEqual(saved);
  } finally {
    real.pool.dispose();
    telemetry.finish(span, "ok");
  }
}, 90_000);
