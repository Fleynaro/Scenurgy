import type { CourseJob } from "@scenurgy/settlement-pack/specialists/course";
import {
  installedConnector,
  installedTributary,
  siteFrontierVersion,
  type SiteFrontier,
} from "@scenurgy/settlement-pack/frontier";
import type { SiteInstallation } from "@scenurgy/settlement-pack/specialists/input";
import { walkingDelivery } from "./frontier-delivery";
import { issuedSpringField } from "./spring-source";
import { bundledSite } from "../../composition/site-installation";
import { record, type SiteJob } from "./wire";
import { canonicalJson, defaultInputLimits, freezeData } from "@scenurgy/contracts";
import type {
  Cell,
  SiteBounds,
  SiteDetail,
  SiteGeometry,
  SiteReadback,
  SitePlan,
  SiteObservation,
  SitePoint,
  SiteRequest,
  SiteResult,
} from "@scenurgy/settlement-pack";
import type { Telemetry, TraceCarrier } from "@scenurgy/telemetry";
import type { ComputePool } from "../compute-pool";
import {
  frontierReply,
  frontierGroupReply,
  frontierSource,
  siteReply,
  geometryReply,
  packetHash,
  siteOutputBytes,
  type SitePayload,
} from "./packet";
export { openSpringSource } from "./spring-source";
export { siteOutputBytes };

/** @param pool - Persistent client compute budget. @param input - Complete operation identity.
 * @param telemetry - Host telemetry. @param trace - Explicit generation parent. @param signal - Attempt.
 * @param catalog - Exact retained lock when playing a pinned edition; otherwise the active kit.
 * @param onDispatch - Optional aggregate counter at the actual worker slot.
 * @param connector - Host-local receiver for paired roads or a signed spring.
 * @param check - Extra live display fence for a projected spring. Cannot grant authority.
 * @param decode - Reply schema for this operation. @returns Checked result under this digest and trace. */
async function dispatch<T>(
  pool: ComputePool,
  input: SitePayload,
  telemetry: Telemetry,
  trace: TraceCarrier,
  signal: AbortSignal,
  decode: (v: unknown) => T,
  catalog?: string,
  onDispatch?: () => void,
  connector?: SiteInstallation,
  check?: () => void,
): Promise<T> {
  const span = telemetry.start("site.dispatch", {}, telemetry.extract(trace));
  let status: "ok" | "error" = "error";
  try {
    signal.throwIfAborted();
    // Road connectors and signed springs have independent realm-local
    // authorities. A matching catalog alone cannot substitute for either.
    // Compact reads carry no plan: their digest was captured on the full
    // bind, and a miss must return through the same checks below.
    const plan = input.op === "frontier" || input.op === "geometry" ? input.plan : undefined;
    const roads = installedConnector(connector, catalog);
    const spring = installedTributary(connector, catalog);
    if (spring || plan?.tributary !== undefined) {
      if (
        !spring ||
        roads ||
        (plan &&
          (plan.tributary?.catalog !== catalog ||
            plan.feeders !== undefined ||
            plan.avenue !== undefined ||
            plan.districts !== undefined))
      )
        throw Error("Unlinked tributary receiver");
    } else if ((connector || (plan?.feeders !== undefined && plan.avenue !== undefined)) && !roads)
      throw Error("Unlinked connector receiver");
    const lock = catalog ?? (await bundledSite()).metadata.lock;
    const packet = new TextEncoder().encode(canonicalJson({ ...input, catalog: lock })).buffer,
      hash = await packetHash(packet),
      child = telemetry.inject(span);
    const job: SiteJob = { kind: "site.work", version: 1, trace: child, hash, packet };
    const expected = span.spanContext().traceId;
    // Hashing was asynchronous. A retired source cannot enqueue a job
    // or earn another full bind on the back of a legitimate compact miss.
    check?.();
    const result = await pool.submit({
      key: "site." + input.op,
      priority: 0,
      input: job,
      transfer: [packet],
      // The transport also accounts for one worker-resident signed source,
      // including on the replacement job before the prior source is retired.
      reserveBytes:
        defaultInputLimits.maxBytes +
        packet.byteLength * 2 +
        (input.op === "plan" ? 1024 * 1024 : siteOutputBytes),
      signal,
      observe: () => {
        onDispatch?.();
        return telemetry.observe("compute.dispatch", telemetry.extract(child));
      },
      decode: (v) => {
        if (
          !record(v) ||
          v.kind !== "site.result" ||
          v.version !== 1 ||
          v.hash !== hash ||
          v.traceId !== expected
        )
          throw Error("Uncorrelated site result");
        return decode(v.value);
      },
    });
    signal.throwIfAborted();
    check?.();
    status = "ok";
    return result;
  } finally {
    telemetry.finish(span, signal.aborted ? "cancelled" : status);
  }
}
/** @param pool - Shared bounded worker. @param request - Admitted spatial input. @param telemetry - Diagnostics.
 * @param catalog - Exact edition of this World.
 * @param connector - Optional receiver installed locally by the host; never transferred.
 * @param trace - Explicit coordinator parent. @param signal - Attempt fence. @returns Witness or classified absence. */
export function planSite(
  pool: ComputePool,
  request: SiteRequest,
  telemetry: Telemetry,
  trace: TraceCarrier,
  signal: AbortSignal,
  observation?: SiteObservation,
  catalog?: string,
  connector?: SiteInstallation,
): Promise<SiteResult> {
  return dispatch(
    pool,
    { op: "plan", request, ...(observation && { observation }) },
    telemetry,
    trace,
    signal,
    (reply) => siteReply(reply, request, connector, catalog),
    catalog,
    undefined,
    connector,
  );
}
/** Zero-copy join of separately budgeted native draws. @param strips - Complete ordered row coverage.
 * @param detail - Requested immutable stock LOD. @returns Whole measured geometry. */
function join(strips: readonly SiteGeometry[], detail: SiteDetail, plan: SitePlan): SiteGeometry {
  const p = (i: 0 | 1 | 2, key: keyof SiteBounds) => {
    const v = strips.map((s) => s.bounds[key][i]);
    return key === "min" ? Math.min(...v) : Math.max(...v);
  };
  const point = (key: keyof SiteBounds): SitePoint => [p(0, key), p(1, key), p(2, key)];
  const owners = new Map<string, SiteBounds>();
  for (const piece of strips)
    for (const { id, bounds } of piece.owners) {
      const old = owners.get(id);
      const merge = (k: keyof SiteBounds): SitePoint => {
        const f = k === "min" ? Math.min : Math.max;
        return [
          f(bounds[k][0], old?.[k][0] ?? bounds[k][0]),
          f(bounds[k][1], old?.[k][1] ?? bounds[k][1]),
          f(bounds[k][2], old?.[k][2] ?? bounds[k][2]),
        ];
      };
      owners.set(id, old ? { min: merge("min"), max: merge("max") } : bounds);
    }
  return {
    detail,
    coverage: { size: plan.size, cellSize: plan.cellSize, firstRow: 0, endRow: plan.size },
    bounds: { min: point("min"), max: point("max") },
    owners: [...owners].map(([id, bounds]) => ({ id, bounds })),
    batches: strips.flatMap((s) => s.batches),
  };
}
/** @param pool - Shared bounded worker. @param request - Admitted dependency input.
 * @param plan - Measured stock and surface recipe. @param telemetry - Diagnostics. @param trace - Explicit parent.
 * @param catalog - Exact edition, retained across every row split and resumed page.
 * @param connector - Local receiver required for paired roads or a signed spring.
 * @param readback - Optional one-shot observer from a live terminal recovery.
 * @param signal - Residency lease. @param detail - Provider LOD. @returns Transferable mesh streams. */
export async function materializeSite(
  pool: ComputePool,
  request: SiteRequest,
  plan: SitePlan,
  telemetry: Telemetry,
  trace: TraceCarrier,
  signal: AbortSignal,
  detail: SiteDetail = "near",
  catalog?: string,
  connector?: SiteInstallation,
  readback?: SiteReadback,
): Promise<SiteGeometry> {
  const reader = readback?.open(request, plan, catalog, detail, signal);
  const strips: SiteGeometry[] = [];
  const build = async (begin: number, end: number, firstSurface = 0): Promise<void> => {
    const chunk = await dispatch(
      pool,
      { op: "geometry", request, plan, detail, begin, end, firstSurface },
      telemetry,
      trace,
      signal,
      geometryReply,
      catalog,
      undefined,
      connector,
      reader?.check,
    );
    if (chunk === "split") {
      if (end - begin <= 1) throw Error("Invalid split reply");
      const mid = (begin + end) >>> 1;
      await build(begin, mid);
      await build(mid, end);
    } else {
      const c = chunk.coverage;
      if (
        chunk.detail !== detail ||
        c.size !== plan.size ||
        c.cellSize !== plan.cellSize ||
        c.firstRow !== begin ||
        c.endRow !== end
      )
        throw Error("Incorrect site strip or LOD");
      reader?.accept(firstSurface, chunk);
      strips.push(chunk);
      if (chunk.nextSurface !== undefined) {
        if (end - begin !== 1 || chunk.nextSurface <= firstSurface)
          throw Error("Invalid geometry page continuation");
        await build(begin, end, chunk.nextSurface);
      }
    }
  };
  // Start with a bounded working band on large surveys. Expensive per-owner construction
  // may require narrower bands. Every retry preserves the same coordinates and stock keys.
  const rows = plan.size > 32 ? 8 : plan.size;
  for (let begin = 0; begin < plan.size; begin += rows)
    await build(begin, Math.min(plan.size, begin + rows));
  const joined = join(strips, detail, plan);
  reader?.finish(joined);
  return joined;
}

/** Open an immutable source channel. The initial block sends everything; later blocks
 * send a content address and coordinates. A different worker or an eviction requires
 * a new full verification, never an unchecked constructor or an unbounded retry.
 * @param pool - Existing World worker. @param request - Admitted survey inputs.
 * @param frontier - Host-verified field, including the full retained plan.
 * @param telemetry - Diagnostic scope. @param trace - Parent. @param catalog - Retained lock.
 * @param walking - The caller has exactly three independently charged page slots and one carrier.
 * @param connector - Optional realm-local installation; every full bind needs the same authority.
 * @returns One explicitly scoped reader. Caller mutation cannot replace any captured role. */
export function openFrontierReader(
  pool: ComputePool,
  request: SiteRequest,
  frontier: SiteFrontier,
  telemetry: Telemetry,
  trace: TraceCarrier,
  catalog: string,
  walking?: { readonly maxPageBytes: number; readonly onDispatch: () => void },
  connector?: SiteInstallation,
) {
  return readPages(pool, request, frontier, telemetry, trace, catalog, walking, connector);
}

/** @param current - Additional lease and World liveness, never an issuer.
 * @returns A viewport reader for an already verified spring. The private
 * fence follows every compact, grouped and retry job, not just the final
 * decoded page. Independent read-only pack clients retain their ordinary
 * API without acquiring the viewport's native handoff authority. */
export function springPageReader(current: () => boolean): typeof openFrontierReader {
  return (pool, request, field, telemetry, trace, catalog, walking, kit) => {
    const check = () => {
      if (!current() || !kit || issuedSpringField(kit, catalog, request, field.plan) !== field)
        throw Error("Retired or unissued spring reader");
    };
    check();
    return readPages(pool, request, field, telemetry, trace, catalog, walking, kit, check);
  };
}

async function readPages(
  pool: ComputePool,
  request: SiteRequest,
  frontier: SiteFrontier,
  telemetry: Telemetry,
  trace: TraceCarrier,
  catalog: string,
  walking?: { readonly maxPageBytes: number; readonly onDispatch: () => void },
  connector?: SiteInstallation,
  check?: () => void,
) {
  const snapshot = freezeData(structuredClone({ request, plan: frontier.plan }));
  const source = await frontierSource(catalog, snapshot.request, snapshot.plan);
  let warm = false;
  const individual = async (cell: Cell, signal: AbortSignal) => {
    const address: Cell = [cell[0], cell[1]];
    const decode = (raw: unknown) => {
      if (!record(raw) || raw.source !== source) throw Error("Foreign continuation source");
      return frontierReply(raw, frontier, address);
    };
    if (warm) {
      const block = await dispatch(
        pool,
        { op: "frontier.read", source, cell: address, version: siteFrontierVersion },
        telemetry,
        trace,
        signal,
        (raw) => (raw === "source-missing" ? undefined : decode(raw)),
        catalog,
        walking?.onDispatch,
        connector,
        check,
      );
      if (block) return block;
      warm = false;
    }
    const block = await dispatch(
      pool,
      { op: "frontier", ...snapshot, cell: address, version: siteFrontierVersion },
      telemetry,
      trace,
      signal,
      decode,
      catalog,
      walking?.onDispatch,
      connector,
      check,
    );
    warm = true;
    return block;
  };
  if (!walking) return individual;
  return walkingDelivery(
    individual,
    () => warm,
    async (cells, signal) => {
      const result = await dispatch(
        pool,
        { op: "frontier.group", source, cells, version: siteFrontierVersion },
        telemetry,
        trace,
        signal,
        (raw) => frontierGroupReply(raw, source, frontier, cells),
        catalog,
        walking.onDispatch,
        connector,
        check,
      );
      if (result === "source-missing") warm = false;
      return result;
    },
    walking.maxPageBytes,
  );
}

/** @param pool - Trusted, linked compute pool. @param job - Fresh complete course binding.
 * @param telemetry - Host diagnostics. @param trace - Owning request. @param signal - Local lease.
 * @returns One exact near packet and worker digest. No support claim, fallback or paging. */
export function coursePacket(
  pool: ComputePool,
  job: CourseJob,
  telemetry: Telemetry,
  trace: TraceCarrier,
  signal: AbortSignal,
) {
  const { request, plan, challenge, catalog } = job;
  return dispatch(
    pool,
    {
      op: "geometry",
      request,
      plan,
      begin: 0,
      end: plan.size,
      firstSurface: 0,
      detail: "near",
      passage: challenge,
    },
    telemetry,
    trace,
    signal,
    (v) => {
      if (!record(v) || typeof v.digest !== "string" || !/^[0-9a-f]{64}$/.test(v.digest))
        throw Error("Missing course packet");
      const geometry = geometryReply(v.geometry);
      if (
        geometry === "split" ||
        geometry.nextSurface !== undefined ||
        geometry.detail !== "near" ||
        geometry.coverage.firstRow !== 0 ||
        geometry.coverage.endRow !== plan.size ||
        geometry.coverage.size !== plan.size ||
        geometry.coverage.cellSize !== plan.cellSize
      )
        throw Error("Incomplete course page");
      return { geometry, digest: v.digest };
    },
    catalog,
  );
}
