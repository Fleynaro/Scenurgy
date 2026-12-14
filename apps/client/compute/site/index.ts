import type { CourseJob } from "@scenurgy/settlement-pack/specialists/course";
import {
  installedBlockStreets,
  installedConnector,
  installedTributary,
  planSiteFrontier,
  siteFrontierVersion,
  type SiteFrontier,
} from "@scenurgy/settlement-pack/frontier";
import type { SiteInstallation } from "@scenurgy/settlement-pack/specialists/input";
import { deliverSignedPages } from "./frontier-delivery";
import { issuedSpringField } from "./spring-source";
import { bundledSite } from "../../composition/site-installation";
import {
  record,
  regionalPageCredit,
  regionalPageInputLimits,
  regionalPageProfile,
  regionalWindowProfile,
  type SiteJob,
} from "./wire";
import type { RegionalPageIntent } from "./regional-page-intent";
import type { RegionalWindowIntent } from "./regional-window-intent";
import type { CapturedRegionalWindows } from "./regional-window-plan";
import { receiveRegionalWindow } from "./regional-window-reply";
import { readRegionalPageReply, type RegionalPageResult } from "./regional-page-output";
import { canonicalHash, canonicalJson, defaultInputLimits, freezeData } from "@scenurgy/contracts";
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
import type { AssetRecipeRecord } from "@scenurgy/asset-sdk";
import {
  regionalCrossingIdentity,
  type RegionalCrossingTrial,
} from "@scenurgy/settlement-pack/regional-discovery";
import { crossingOutputBytes, type CrossingIntent } from "./crossing-intent";
import { crossingReply } from "./crossing-readback";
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
export { installedBlockStreets };
export { openSpringSource } from "./spring-source";
export { siteOutputBytes };

/** Direct submission for self-contained callers; browser site work prepares
 * only after acquiring the common realm's bounded admission. */
export type SiteCompute =
  | Pick<ComputePool, "submit">
  | { readonly prepareAfterAdmission: Pick<ComputePool, "submitDeferred"> };

interface SignedDelivery {
  readonly maxPageBytes: number;
  readonly onDispatch: () => void;
  readonly slots?: 2 | 3;
  readonly width?: 2 | 3;
}

/** @param pool - Persistent client compute budget. @param input - Complete operation identity.
 * @param telemetry - Host telemetry. @param trace - Explicit generation parent. @param signal - Attempt.
 * @param catalog - Exact retained lock when playing a pinned edition; otherwise the active kit.
 * @param onDispatch - Optional aggregate counter at the actual worker slot.
 * @param connector - Host-local receiver for paired roads or a signed spring.
 * @param check - Extra live display fence. Cannot grant authority.
 * @param prepareSource - Optional cold signed digest preparation, charged with its full bind.
 * @param decode - Reply schema for this operation. @returns Checked result under this digest and trace. */
async function dispatch<T>(
  pool: SiteCompute,
  input: SitePayload,
  telemetry: Telemetry,
  trace: TraceCarrier,
  signal: AbortSignal,
  decode: (v: unknown) => T,
  catalog?: string,
  onDispatch?: () => void,
  connector?: SiteInstallation,
  check?: () => void,
  prepareSource?: (signal: AbortSignal) => Promise<void>,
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
    } else if (
      (connector || (plan?.feeders !== undefined && plan.avenue !== undefined)) &&
      !roads &&
      !(input.op === "plan" && installedBlockStreets(connector, catalog))
    )
      throw Error("Unlinked connector receiver");
    const expected = span.spanContext().traceId;
    // Account for one worker-resident signed source alongside this operation's
    // packet, decoding allowance and output, even while replacing that source.
    const shared = "prepareAfterAdmission" in pool;
    // An ordinary compact read contains two digests, its version and two
    // bounded coordinates, no retained request. Cap the actual encoder too.
    const profile =
      input.op === "frontier.regional-page"
        ? regionalPageProfile
        : input.op === "frontier.regional-window"
          ? regionalWindowProfile
          : undefined;
    const limits = profile
      ? regionalPageInputLimits
      : shared && (input.op === "frontier.read" || input.op === "frontier.group")
        ? { ...defaultInputLimits, maxBytes: 1024 }
        : defaultInputLimits;
    const fixedBytes =
      defaultInputLimits.maxBytes +
      (input.op === "plan"
        ? 1024 * 1024
        : input.op === "frontier.crossing"
          ? crossingOutputBytes
          : siteOutputBytes);
    /** @param lifetime - The caller or its combined shared-pool preparation scope.
     * @returns One bounded packet plus its exact correlated receiver. */
    const prepare = async (lifetime: AbortSignal) => {
      const lock = catalog ?? (await bundledSite()).metadata.lock;
      lifetime.throwIfAborted();
      check?.();
      if (prepareSource) await prepareSource(lifetime);
      // canonicalJson applies the UTF-8 input cap before allocation of the
      // worker packet. Until promotion the shared path retains only the existing
      // request, frozen plan and their readback, not a string or wire buffer.
      const packet = new TextEncoder().encode(
        canonicalJson({ ...input, catalog: lock }, limits),
      ).buffer;
      const hash = await packetHash(packet);
      // Hashing was asynchronous. A retired source cannot enqueue a job or
      // earn another full bind on the back of a legitimate compact miss.
      lifetime.throwIfAborted();
      check?.();
      const child = telemetry.inject(span);
      const job: SiteJob = {
        kind: "site.work",
        version: 1,
        ...(profile && { profile }),
        trace: child,
        hash,
        packet,
      };
      return {
        input: job,
        transfer: [packet],
        observe: () => {
          onDispatch?.();
          return telemetry.observe("compute.dispatch", telemetry.extract(child));
        },
        decode: (v: unknown) => {
          check?.();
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
      };
    };
    const admission = {
      key: "site." + input.op,
      priority: input.op === "frontier.crossing" ? -1 : 0,
      signal,
      ...((input.op === "frontier.crossing" || profile) && { portable: true as const }),
    };
    let result: T;
    if (shared) {
      // Declare the bound, not an already allocated packet. The credit spans
      // preparation, transfer and decode, including for a replacement source.
      result = await pool.prepareAfterAdmission.submitDeferred({
        ...admission,
        reserveBytes: profile ? regionalPageCredit : fixedBytes + limits.maxBytes * 2,
        prepare,
      });
    } else {
      const job = await prepare(signal);
      result = await pool.submit({
        ...admission,
        ...job,
        reserveBytes: profile ? regionalPageCredit : fixedBytes + job.input.packet.byteLength * 2,
      });
    }
    signal.throwIfAborted();
    check?.();
    status = "ok";
    return result;
  } catch (error) {
    // The pool deliberately hides exceptions thrown by a result decoder.
    // Recheck only host-owned state here: a retired lease is not corrupt
    // worker output, even when its arriving transport packet was also invalid.
    signal.throwIfAborted();
    check?.();
    throw error;
  } finally {
    telemetry.finish(span, signal.aborted ? "cancelled" : status);
  }
}

/** @param pool - Existing shared compute admission. @param input - Exact restored
 * terrain pair and original immutable recipe, never an entire journal or mesh.
 * @param intent - Scoped approved application requirement. @param reviewHash - Its digest.
 * @param telemetry - Existing viewport trace. @param trace - Parent propagation.
 * @param signal - Attempt lifetime. @param current - Exact view/read/approval fence.
 * @returns Detached stock admitted on both sides; renderer still decides physical pass. */
export async function previewRegionalCrossing(
  pool: SiteCompute,
  input: {
    readonly request: SiteRequest;
    readonly plan: SitePlan;
    readonly kit: SiteInstallation;
    readonly recipe: AssetRecipeRecord;
  },
  intent: CrossingIntent,
  reviewHash: string,
  telemetry: Telemetry,
  trace: TraceCarrier,
  signal: AbortSignal,
  current: () => boolean,
): Promise<RegionalCrossingTrial> {
  const { recipe, kit, request, plan } = input;
  const check = () => {
    signal.throwIfAborted();
    if (!current()) throw new DOMException("Retired crossing review", "AbortError");
  };
  const trial = await dispatch(
    pool,
    {
      op: "frontier.crossing",
      version: siteFrontierVersion,
      recipe,
      review: intent.document,
      reviewHash,
    },
    telemetry,
    trace,
    signal,
    (value) => {
      const field = planSiteFrontier(request, plan, kit.stock, kit);
      if (field.kind !== "Planned") throw Error("Invalid retained crossing source");
      return crossingReply(value, recipe.digest, reviewHash, intent, field, signal);
    },
    kit.metadata.lock,
    undefined,
    undefined,
    check,
  );
  if (trial.kind === "Candidate") {
    const { digest, edgeKey } = await regionalCrossingIdentity(
      intent.scope,
      recipe.digest,
      intent.document.request,
      trial,
    );
    if (trial.digest !== digest || trial.edgeKey !== edgeKey)
      throw Error("Foreign crossing witness");
  }
  check();
  return trial;
}
/** Dispatch one separately scoped cold terrain page. Only the ordinary pool
 * issues credit; a moved/expired read cannot accept even an honest late page.
 * @param pool - Existing deferred compute port. @param recipe - Exact original signed carrier.
 * @param field - Host's verified current original, never installed on the Worker.
 * @param intent - One reviewed page and read stamp. @param telemetry - Diagnostic owner.
 * @param trace - Explicit parent. @param signal - Attempt lifetime.
 * @param current - Local World/view fence. @returns Independently measured page or byte refusal. */
export async function readPortableRegionalPage(
  pool: Extract<SiteCompute, { readonly prepareAfterAdmission: unknown }>,
  recipe: AssetRecipeRecord,
  field: SiteFrontier,
  intent: RegionalPageIntent,
  telemetry: Telemetry,
  trace: TraceCarrier,
  signal: AbortSignal,
  current: () => boolean,
): Promise<RegionalPageResult> {
  const check = () => {
    signal.throwIfAborted();
    if (!current()) throw new DOMException("Retired portable regional page", "AbortError");
  };
  check();
  const intentHash = await canonicalHash(intent, regionalPageInputLimits);
  check();
  return dispatch(
    pool,
    { op: "frontier.regional-page", version: regionalPageProfile, recipe, intent, intentHash },
    telemetry,
    trace,
    signal,
    (reply) => readRegionalPageReply(reply, recipe.digest, intentHash, intent, field, signal),
    intent.scope.origin.catalog,
    undefined,
    undefined,
    check,
  );
}

/** One separately dispatched window, charged on the same portable Site lane
 * as an ownerless single terrain page. No realm affinity or camera activation. */
export async function readPortableRegionalWindow(
  pool: Extract<SiteCompute, { readonly prepareAfterAdmission: unknown }>,
  recipe: AssetRecipeRecord,
  intent: RegionalWindowIntent,
  window: CapturedRegionalWindows,
  telemetry: Telemetry,
  trace: TraceCarrier,
  signal: AbortSignal,
  current: () => boolean,
) {
  const check = () => {
    signal.throwIfAborted();
    if (!current()) throw new DOMException("Retired portable regional window", "AbortError");
  };
  check();
  const intentHash = await canonicalHash(intent, regionalPageInputLimits);
  check();
  return dispatch(
    pool,
    { op: "frontier.regional-window", version: regionalWindowProfile, recipe, intent, intentHash },
    telemetry,
    trace,
    signal,
    (reply) => receiveRegionalWindow(reply, recipe.digest, intentHash, window),
    intent.origin.catalog,
    undefined,
    undefined,
    check,
  );
}

/** @param pool - Shared bounded worker. @param request - Admitted spatial input. @param telemetry - Diagnostics.
 * @param catalog - Exact edition of this World.
 * @param connector - Optional receiver installed locally by the host; never transferred.
 * @param trace - Explicit coordinator parent. @param signal - Attempt fence. @returns Witness or classified absence. */
export function planSite(
  pool: SiteCompute,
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
  pool: SiteCompute,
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
  let joined: SiteGeometry | undefined;
  /** @param begin - Inclusive admitted row. @param end - Exclusive row.
   * @param firstSurface - Continuation point within a single row. */
  const build = async (begin: number, end: number, firstSurface = 0): Promise<void> => {
    let refusal: Error | undefined;
    const chunk = await dispatch(
      pool,
      { op: "geometry", request, plan, detail, begin, end, firstSurface },
      telemetry,
      trace,
      signal,
      (reply) => {
        const piece = geometryReply(reply);
        try {
          if (piece === "split") {
            if (end - begin <= 1) throw Error("Invalid split reply");
          } else {
            const c = piece.coverage;
            if (
              piece.detail !== detail ||
              c.size !== plan.size ||
              c.cellSize !== plan.cellSize ||
              c.firstRow !== begin ||
              c.endRow !== end
            )
              throw Error("Incorrect site strip or LOD");
            if (
              piece.nextSurface !== undefined &&
              (end - begin !== 1 || piece.nextSurface <= firstSurface)
            )
              throw Error("Invalid geometry page continuation");
            // Validate actual labelled draws while the result is still charged.
            // No sibling producer can take the credit during readback. The last
            // receipt also verifies completeness of the zero-copy join.
            reader?.accept(firstSurface, piece);
            strips.push(piece);
            if (end === plan.size && piece.nextSurface === undefined) {
              const terminal = join(strips, detail, plan);
              reader?.finish(terminal);
              joined = terminal;
            }
          }
        } catch (error) {
          // Preserve local readback diagnostics after the pool classifies the
          // rejected decoder. Raw worker errors never enter this exception path.
          if (error instanceof Error) refusal = error;
          throw error;
        }
        return piece;
      },
      catalog,
      undefined,
      connector,
      reader?.check,
    ).catch((error: unknown) => {
      // A previously observed local attribution fault cannot revive or
      // override the current read lease after an intervening writer change.
      signal.throwIfAborted();
      reader?.check();
      throw refusal ?? error;
    });
    if (chunk === "split") {
      const mid = (begin + end) >>> 1;
      await build(begin, mid);
      await build(mid, end);
    } else if (chunk.nextSurface !== undefined) await build(begin, end, chunk.nextSurface);
  };
  // Start with a bounded working band on large surveys. Expensive per-owner construction
  // may require narrower bands. Every retry preserves the same coordinates and stock keys.
  const rows = plan.size > 32 ? 8 : plan.size;
  for (let begin = 0; begin < plan.size; begin += rows)
    await build(begin, Math.min(plan.size, begin + rows));
  // A terminal join is still private while the final dispatch settles.
  signal.throwIfAborted();
  reader?.check();
  if (!joined) throw Error("Missing terminal site geometry");
  return joined;
}

/** Open an immutable source channel. The initial block sends everything; later blocks
 * send a content address and coordinates. A different worker or an eviction requires
 * a new full verification, never an unchecked constructor or an unbounded retry.
 * @param pool - Existing World worker. @param request - Admitted survey inputs.
 * @param frontier - Host-verified field, including the full retained plan.
 * @param telemetry - Diagnostic scope. @param trace - Parent. @param catalog - Retained lock.
 * @param delivery - Optional two or three independently charged slots and one stateful carrier.
 * @param connector - Optional realm-local installation; every full bind needs the same authority.
 * @param current - Additional live lease fence supplied by the borrowing display.
 * @returns One explicitly scoped reader. Caller mutation cannot replace any captured role. */
export function openFrontierReader(
  pool: SiteCompute,
  request: SiteRequest,
  frontier: SiteFrontier,
  telemetry: Telemetry,
  trace: TraceCarrier,
  catalog: string,
  delivery?: SignedDelivery,
  connector?: SiteInstallation,
  current?: () => boolean,
) {
  const check =
    current &&
    (() => {
      if (!current()) throw Error("Retired signed flight read");
    });
  return readPages(pool, request, frontier, telemetry, trace, catalog, delivery, connector, check);
}

/** @param current - Additional lease and World liveness, never an issuer.
 * @returns A viewport reader for an already verified spring. The private
 * fence follows every compact, grouped and retry job, not just the final
 * decoded page. Independent read-only pack clients retain their ordinary
 * API without acquiring the viewport's native handoff authority. */
export function springPageReader(current: () => boolean): typeof openFrontierReader {
  return (pool, request, field, telemetry, trace, catalog, delivery, kit) => {
    const check = () => {
      if (!current() || !kit || issuedSpringField(kit, catalog, request, field.plan) !== field)
        throw Error("Retired or unissued spring reader");
    };
    check();
    return readPages(pool, request, field, telemetry, trace, catalog, delivery, kit, check);
  };
}

async function readPages(
  pool: SiteCompute,
  request: SiteRequest,
  frontier: SiteFrontier,
  telemetry: Telemetry,
  trace: TraceCarrier,
  catalog: string,
  delivery?: SignedDelivery,
  connector?: SiteInstallation,
  check?: () => void,
) {
  const shared = "prepareAfterAdmission" in pool;
  /** Applying a per-demand check never cancels the other group members' transport.
   * It prevents a retired compact receipt from re-admitting or decoding a source
   * after the current view no longer needs any part of that receipt. */
  const fence = (demand?: () => boolean) =>
    demand
      ? () => {
          check?.();
          if (!demand()) throw new DOMException("Retired signed page demand", "AbortError");
        }
      : check;
  const snapshot = freezeData(structuredClone({ request, plan: frontier.plan }));
  const identify = () => frontierSource(catalog, snapshot.request, snapshot.plan);
  // The privately linked channel retains its original eager identity. A shared
  // forward read waits before serializing the cold source as well as its packet.
  let source = shared ? undefined : await identify();
  let warm = false;
  const individual = async (cell: Cell, signal: AbortSignal, demand?: () => boolean) => {
    const address: Cell = [cell[0], cell[1]];
    const current = fence(demand);
    /** @param lifetime - Exact charged cold binding. An abandoned demand cannot
     * install a host source pin or enable a compact request. */
    const prepareSource = async (lifetime: AbortSignal) => {
      if (source !== undefined) return;
      const identity = await identify();
      lifetime.throwIfAborted();
      current?.();
      source = identity;
    };
    const decode = (raw: unknown) => {
      if (!record(raw) || raw.source !== source) throw Error("Foreign continuation source");
      return frontierReply(raw, frontier, address);
    };
    if (warm && source) {
      const block = await dispatch(
        pool,
        { op: "frontier.read", source, cell: address, version: siteFrontierVersion },
        telemetry,
        trace,
        signal,
        (raw) => (raw === "source-missing" ? undefined : decode(raw)),
        catalog,
        delivery?.onDispatch,
        connector,
        current,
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
      delivery?.onDispatch,
      connector,
      current,
      source === undefined ? prepareSource : undefined,
    );
    warm = true;
    return block;
  };
  if (!delivery) return individual;
  return deliverSignedPages(
    individual,
    () => warm,
    async (cells, signal, demand) => {
      // The first individual handoff, not opening this reader, paid for and
      // authenticated the exact signed source. Group work still uses the same
      // primary realm; portable cell lanes may not consume its memo.
      const walkSource = source;
      if (!walkSource) throw Error("Missing linked walking source");
      const result = await dispatch(
        pool,
        { op: "frontier.group", source: walkSource, cells, version: siteFrontierVersion },
        telemetry,
        trace,
        signal,
        (raw) => frontierGroupReply(raw, walkSource, frontier, cells),
        catalog,
        delivery.onDispatch,
        connector,
        fence(demand),
      );
      if (result === "source-missing") warm = false;
      return result;
    },
    delivery.maxPageBytes,
    delivery.slots,
    delivery.width,
  );
}

/** @param pool - Trusted, linked compute pool. @param job - Fresh complete course binding.
 * @param telemetry - Host diagnostics. @param trace - Owning request. @param signal - Local lease.
 * @returns One exact near packet and worker digest. No support claim, fallback or paging. */
export function coursePacket(
  pool: SiteCompute,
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
