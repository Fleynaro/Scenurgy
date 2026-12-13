import { collectInteriorReceipt } from "./interior-receipt";
import { collectFlights } from "./steps";
import type { SitePlan, SiteRequest, SitePlacement } from "../../site/model";
import type { SiteDetail } from "../../builders/site/stream";
import type { StockObservation, SiteStockRegistry } from "../../builders/site/stock";
import { hasFrontage } from "../../builders/site/frontage";
import { siteOrdinals, type Delivered } from "../../builders/site/attribution";
import { siteOptics } from "../../builders/site/optics";
import { owner } from "./planning";
import type { CheckedSite } from "./history";

export interface ReadbackDemand {
  readonly detail: SiteDetail;
  readonly maxBytes: number;
  readonly signal: AbortSignal;
}

/** A single delivery after terminal journal verification, never serializable
 * authority or a render handle. Ordinary optical labels attest ordinals,
 * not position. Only opted-in contact groups add a coordinate check. */
export interface SiteReadback {
  readonly open: (
    request: SiteRequest,
    plan: SitePlan,
    catalog: string | undefined,
    detail: SiteDetail,
    signal: AbortSignal,
  ) => {
    readonly check: () => void;
    readonly accept: (firstSurface: number, chunk: Delivered) => void;
    /** Finalize the exact zero-copy join. Returns logical metadata bytes, not heap usage. */
    readonly finish: (joined: Delivered) => number;
  };
}

/** @param checked - Proposed restoration. Its asset bindings must still pass matches().
 * @param catalog - Checked installation lock. @param demand - One receiver and detail.
 * @param current - Exact issuer snapshot and writer-epoch guard.
 * @param stock - Trusted motion and surface capabilities.
 * @returns A staging observer. Only seal *after* the real grant, journal, role,
 * placement, provider, recipe and local indexed mesh readbacks have succeeded. */
export function collectReadback(
  checked: CheckedSite,
  catalog: string,
  demand: ReadbackDemand,
  current: () => boolean,
  stock: SiteStockRegistry,
) {
  const { signal, maxBytes, detail } = demand;
  const { request, plan } = checked;
  const bindings = new Map(checked.assets.map((b) => [b.owner, b.recipe]));
  const placed = plan.placed.map((p) => {
    const asset = bindings.get(owner(p.id));
    if (!asset || asset.catalog !== catalog) throw Error("Missing verified stock binding");
    return Object.freeze({
      id: p.id,
      row: p.at[1],
      provider: asset.provider,
      digest: asset.digest,
    });
  });
  const source = Object.freeze({
    catalog,
    detail,
    size: plan.size,
    cellSize: plan.cellSize,
    placed: Object.freeze(placed),
  });
  const issued = new Map(placed.map((row) => [row.id, row]));
  const stairs = collectFlights(plan, stock, detail);
  const remaining = maxBytes - (stairs?.bytes ?? 0);
  const interiors = collectInteriorReceipt(plan, stock, detail, remaining);
  const ledger = siteOrdinals(source, remaining);
  const optics = siteOptics(remaining);
  let failure: Error | undefined;
  function check() {
    signal.throwIfAborted();
    if (!current()) throw Error("Retired site readback");
    if (failure !== undefined) throw failure;
  }
  check();

  /** @param p - Independently matched placement. The reservation probe always
   * constructs the maximum connected envelope. Only the emitter can designate
   * faces conditional on an actual, supported dry terminal. */
  function observe(p: SitePlacement): StockObservation {
    const binding = issued.get(p.id);
    if (!binding) throw Error("Missing measured owner");
    const access = hasFrontage(p, plan);
    const record: StockObservation = (
      part,
      points,
      level,
      material,
      approachOnly,
      optical,
      solid,
      flightRole,
    ) => {
      if (level !== detail || (approachOnly && !access)) return;
      try {
        ledger.record(binding, level, material, {
          owner: p.id,
          part,
          faceCount: points.length - 2,
        });
        stairs?.record(binding.id, part, points, flightRole);
        interiors?.record(binding.id, material, points);
        if (optical) optics.observe(binding.id, material, part, points.length - 2, optical, solid);
      } catch (error) {
        // Keep the reason even if a failing supplier is classified by verifySite.
        failure =
          error instanceof Error ? error : new Error("Site attribution failed", { cause: error });
        throw error;
      }
    };
    return Object.assign(record, { slotDetail: detail });
  }

  function seal(): SiteReadback {
    check();
    const bindSteps = stairs?.seal();
    const cursor = ledger.seal();
    const labels = optics.seal(cursor.bytes + (interiors?.bytes ?? 0));
    let used = false;
    return Object.freeze({
      open(
        r: SiteRequest,
        p: SitePlan,
        lock: string | undefined,
        level: SiteDetail,
        lifetime: AbortSignal,
      ) {
        if (used) throw Error("Consumed site readback");
        used = true;
        check();
        if (
          r !== request ||
          p !== plan ||
          catalog !== lock ||
          level !== detail ||
          lifetime !== signal
        )
          throw Error("Wrong site readback source");
        return {
          check,
          accept(firstSurface: number, chunk: Delivered) {
            check();
            cursor.accept(source, firstSurface, chunk);
            try {
              labels.accept(chunk);
            } catch (error) {
              // The ordinal cursor may already have consumed this strip.
              // A failed optical charge must retire the entire issue too.
              failure =
                error instanceof Error ? error : new Error("Site optics failed", { cause: error });
              throw error;
            }
          },
          finish(joined: Delivered) {
            check();
            cursor.finish(source);
            const issueSteps = bindSteps?.(joined);
            const issueInteriors = interiors?.bind(joined);
            const bytes = labels.finish(joined);
            issueSteps?.();
            issueInteriors?.();
            return bytes + (stairs?.bytes ?? 0);
          },
        };
      },
    });
  }

  return { observe, seal, check };
}
