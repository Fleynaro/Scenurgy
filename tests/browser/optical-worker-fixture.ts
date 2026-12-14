import { Telemetry } from "@scenurgy/telemetry";
import { createBrowserComputePool } from "../../apps/client/compute/compute-browser";
import { installWorkerOptics } from "../../apps/client/perception/worker/client";
import { createStaticOpticalRays } from "../../apps/client/perception/static-rays";
import {
  box,
  full,
  glass,
  identity,
  segment,
  sheet,
  stamp,
  wood,
} from "../integration/perception/optical-fixture";

/** Exercise the shipping module worker and a separately constructed numeric reference. A changed tick,
 * cancelled request, lost realm and evicted token must not publish an old opaque object's identity. */
export async function exerciseOpticalWorker() {
  const pool = createBrowserComputePool(),
    telemetry = new Telemetry("optics.browser-fixture", false),
    lifetime = new AbortController();
  const a = sheet("pane-left", -0.5, glass),
    b = sheet("pane-right", 0.3, glass, true),
    wall = sheet("wall", 0.5, wood);
  const instances = [
    a.instance,
    b.instance,
    { ...wall.instance, pose: { position: [2, 0, 0.5] as const, rotation: identity.rotation } },
  ];
  let live = { ...stamp };
  try {
    const authority = { stamp, covered: full, instances };
    const reference = createStaticOpticalRays(stamp, full, instances);
    const rays = [segment(), segment(1.5), segment(-1.5)];
    const expected = rays.map((query) => reference(query));
    const segments = rays.map(({ from, to }) => ({ from, to }));
    const central = segments[0];
    if (!central) throw Error("Missing central test ray");
    const installing = installWorkerOptics(pool, telemetry, authority, () => live, lifetime.signal);
    // Overwrite a source immediately after submission. Worker receives a detached transfer
    // copy, independent of both the caller's mutable arrays and its CPU reference service.
    a.batch.positions.fill(0);
    const lease = await installing;
    const observed = await lease.query(segments);
    const inFlight = lease.query(Array.from({ length: 64 }, () => central));
    live = { ...stamp, tick: stamp.tick + 1 };
    const late = await inFlight;
    // This deliberately unchanged historical stamp is selected only for the eviction control;
    // a real host must advance epochs when geometry changes. Equal IDs alone cannot recover a lease.
    live = { ...stamp };
    const cancelled = new AbortController();
    const abandoned = lease.query(segments, cancelled.signal);
    cancelled.abort();
    const aborted = await abandoned;
    const next = await installWorkerOptics(
      pool,
      telemetry,
      { stamp, instances: [wall.instance], covered: [box(-2, -1), box(1, 2)] },
      () => live,
      lifetime.signal,
    );
    const evicted = await lease.query(segments);
    lease.dispose();
    const coldGap = await next.query([central]);
    pool.dispose();
    const lost = await next.query([central]);
    next.dispose();
    return {
      expected,
      observed,
      late,
      aborted,
      evicted,
      coldGap,
      lost,
      originalBytes: a.batch.positions.byteLength,
    };
  } finally {
    lifetime.abort();
    pool.dispose();
    await telemetry.shutdown();
  }
}
