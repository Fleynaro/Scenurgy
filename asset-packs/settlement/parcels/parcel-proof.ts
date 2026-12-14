import { ContractFault, parseDurableId, planarContains } from "@scenurgy/contracts";
import type { PlanarTicks } from "@scenurgy/contracts";
import type { OperationObservation } from "@scenurgy/telemetry";
import type { ProtectedRect } from "../infrastructure/ground-approach";
import type {
  ParcelGroundSurvey,
  ParcelSite,
  ParcelSiteLimits,
  ParcelSiteRequest,
  ParcelSiteResult,
} from "./parcel-site";

// Match the single-surface approach planner's signed local frame and admission limits.
// This is a finite planning window, not a World extent or streamed residency assumption.
const maxCoord = 2_147_483_647,
  maxNodes = 65_536,
  maxRects = 64;
type ProofMode = "plan" | "verify";
type Counters = { heights: number; exclusions: number };

/** @param n - Numeric contract field. @param lo - Inclusive lower limit. @param hi - Inclusive upper limit. */
function integer(n: number, lo: number, hi: number): boolean {
  return Number.isSafeInteger(n) && n >= lo && n <= hi;
}

/** @param detail - Low-cardinality diagnostic, never raw request content. */
function invalid(detail: string): never {
  throw new ContractFault("InvalidRequirement", "/settlement/parcel", detail);
}

/** @param pin - SHA-256 of an independently accepted snapshot; syntax alone never authenticates it. */
function validPin(pin: string): boolean {
  return pin.length === 64 && /^[0-9a-f]+$/u.test(pin);
}

/** @param r - Signed-mm rectangle in the approach/settlement geometry convention. @returns Exact canonical planar ticks. */
function ticks(r: ProtectedRect): PlanarTicks {
  return { x0: r.minXmm, z0: r.minZmm, x1: r.maxXmm, z1: r.maxZmm };
}

/** @param r - Footprint or possibly lower-dimensional protected extent. @param area - Whether it must contain positive area. */
function validRect(r: ProtectedRect, area: boolean): boolean {
  return (
    [r.minXmm, r.maxXmm, r.minZmm, r.maxZmm].every((n) => integer(n, -maxCoord, maxCoord)) &&
    (area
      ? r.minXmm < r.maxXmm && r.minZmm < r.maxZmm
      : r.minXmm <= r.maxXmm && r.minZmm <= r.maxZmm)
  );
}

/** @param a - Assigned lot. @param b - Actual geometry. @returns Exact same four boundaries, not just equal area. */
function sameRect(a: ProtectedRect, b: ProtectedRect): boolean {
  return (
    a.minXmm === b.minXmm && a.maxXmm === b.maxXmm && a.minZmm === b.minZmm && a.maxZmm === b.maxZmm
  );
}

/** @param a - Actual lot. @param b - Closed protected envelope. @returns Exact squared Euclidean distance in mm². */
function squaredGap(a: ProtectedRect, b: ProtectedRect): bigint {
  // Intervals separate independently along each axis; if they overlap that component is zero.
  // Differences of two signed millimetre coordinates are exact Numbers; their squares need not be.
  const dx = BigInt(Math.max(0, a.minXmm - b.maxXmm, b.minXmm - a.maxXmm));
  const dz = BigInt(Math.max(0, a.minZmm - b.maxZmm, b.minZmm - a.maxZmm));
  return dx * dx + dz * dz;
}

/** @param r - Proposed closed lot. @param q - Requested gate centre, outward direction and half-width. */
function fitsFrontage(r: ProtectedRect, q: ParcelSiteRequest): boolean {
  const { accessXmm: x, accessZmm: z, accessHalfWidthMm: w } = q;
  switch (q.frontage) {
    case "-x":
      return x === r.minXmm && z - w >= r.minZmm && z + w <= r.maxZmm;
    case "+x":
      return x === r.maxXmm && z - w >= r.minZmm && z + w <= r.maxZmm;
    case "-z":
      return z === r.minZmm && x - w >= r.minXmm && x + w <= r.maxXmm;
    case "+z":
      return z === r.maxZmm && x - w >= r.minXmm && x + w <= r.maxXmm;
  }
}

/**
 * @param mode - Distinguishes actual readback from proposal even if a caller omits the witness.
 * @param g - Host-accepted survey; labels cannot be upgraded by the proposed site.
 * @param q - Exact authoritative assignment and hard constraints.
 * @param candidate - Offered final geometry in verify mode; absent during planning.
 * @param limits - Operation limits and aggregate OTel hook.
 * @returns Measured site or a classified outcome, never a partial reservation.
 */
export function certifyParcel(
  mode: ProofMode,
  g: ParcelGroundSurvey,
  q: ParcelSiteRequest,
  candidate: ParcelSite | undefined,
  limits: ParcelSiteLimits,
): ParcelSiteResult {
  let span: Pick<OperationObservation, "finish"> | undefined;
  try {
    span = limits.observe?.(
      mode === "plan" ? "settlement.parcel.plan" : "settlement.parcel.verify",
    );
  } catch {
    /* Export availability has no authority over feasibility. */
  }
  const work: Counters = { heights: 0, exclusions: 0 };
  let result: ParcelSiteResult | undefined;
  try {
    result = measure(mode, g, q, candidate, limits, work);
    return result;
  } finally {
    try {
      span?.finish(result === undefined ? "error" : "ok", result?.kind ?? "Invalid", {
        "scenurgy.parcel.reason":
          result && result.kind !== "Verified" ? result.reason : (result?.kind ?? "Invalid"),
        "scenurgy.parcel.heights_read": work.heights,
        "scenurgy.parcel.envelopes_read": work.exclusions,
      });
    } catch {
      /* A failing exporter cannot suppress or confer a witness. */
    }
  }
}

/**
 * @param mode - Whether offered geometry must be present.
 * @param g - Single-frame survey including the complete protected scope.
 * @param q - One bound rectangle/port and constraints.
 * @param candidate - Actual footprint and measured station offered for independent readback.
 * @param limits - Caps checked before scanning the data.
 * @param work - Counters for bounded diagnostics, not used by any decision.
 * @returns Classification for this assignment only.
 */
function measure(
  mode: ProofMode,
  g: ParcelGroundSurvey,
  q: ParcelSiteRequest,
  candidate: ParcelSite | undefined,
  limits: ParcelSiteLimits,
  work: Counters,
): ParcelSiteResult {
  if (
    ![limits.maxSamples, limits.maxProtected].every((n) => integer(n, 0, Number.MAX_SAFE_INTEGER))
  )
    throw new RangeError("Invalid parcel proof budget");
  parseDurableId(g.frame, "/settlement/parcel/survey/frame");
  parseDurableId(q.frame, "/settlement/parcel/request/frame");
  if (
    !validPin(g.sourceDigest) ||
    !validPin(q.sourceDigest) ||
    typeof g.protectedComplete !== "boolean" ||
    !["unverified", "triangulatedCells"].includes(g.surface)
  )
    invalid("Invalid survey provenance or surface convention");
  const { columns, rows, originXmm: ox, originZmm: oz, spacingMm: step } = g;
  if (!integer(columns, 1, maxCoord) || !integer(rows, 1, maxCoord))
    invalid("Invalid survey dimensions");
  if (columns > Math.floor(Math.min(maxNodes, limits.maxSamples) / rows))
    return { kind: "BudgetExceeded", reason: "Samples" };
  if (g.protected.length > Math.min(maxRects, limits.maxProtected))
    return { kind: "BudgetExceeded", reason: "Reservations" };
  const ex = ox + (columns - 1) * step,
    ez = oz + (rows - 1) * step;
  if (
    !integer(step, 1, maxCoord) ||
    ![ox, oz, ex, ez].every((n) => integer(n, -maxCoord, maxCoord)) ||
    g.heightsMm.length !== columns * rows
  )
    invalid("Invalid survey extent or sample storage");
  if (
    !validRect(q.footprint, true) ||
    ![q.accessXmm, q.accessZmm].every((n) => integer(n, -maxCoord, maxCoord)) ||
    !integer(q.accessHalfWidthMm, 1, maxCoord) ||
    !integer(q.maxReliefMm, 0, 2 * maxCoord) ||
    !integer(q.minSetbackMm, 0, maxCoord) ||
    !["+x", "-x", "+z", "-z"].includes(q.frontage)
  )
    invalid("Invalid site footprint, gate or limits");

  if (
    g.frame !== q.frame ||
    g.sourceDigest !== q.sourceDigest ||
    (candidate !== undefined &&
      (candidate.frame !== g.frame || candidate.sourceDigest !== g.sourceDigest))
  )
    return { kind: "Unknown", reason: "Provenance" };
  // Never replace an absent/mismatched final geometry with the planner's expected rectangle.
  if (mode === "verify" && candidate === undefined) return { kind: "Rejected", reason: "Geometry" };
  const r = candidate === undefined ? q.footprint : candidate.footprint;
  if (!sameRect(r, q.footprint)) return { kind: "Rejected", reason: "Geometry" };
  if (
    !fitsFrontage(r, q) ||
    (candidate !== undefined &&
      (candidate.access.outward !== q.frontage ||
        candidate.access.halfWidthMm !== q.accessHalfWidthMm ||
        candidate.access.xMm !== q.accessXmm ||
        candidate.access.zMm !== q.accessZmm))
  )
    return { kind: "Rejected", reason: "Frontage" };

  const domain: PlanarTicks = { x0: ox, z0: oz, x1: ex, z1: ez },
    t = ticks(r),
    s = q.minSetbackMm;
  // Absence is a statement about a closed query window. A site just inside the last row can
  // still be too close to a reserve just OUTSIDE; its setback halo must be covered as well.
  if (!planarContains({ x0: t.x0 - s, z0: t.z0 - s, x1: t.x1 + s, z1: t.z1 + s }, domain))
    return { kind: "Unknown", reason: "Coverage" };
  if (!g.protectedComplete) return { kind: "Unknown", reason: "Reservations" };
  const setback2 = BigInt(s) ** 2n;
  let nearest: bigint | undefined;
  for (const exclusion of g.protected) {
    ++work.exclusions;
    if (!validRect(exclusion, false)) invalid("Invalid protected envelope");
    const d2 = squaredGap(r, exclusion);
    // Grazing/intersection is always forbidden; exact positive setback equality is allowed.
    if (d2 === 0n || d2 < setback2) return { kind: "Rejected", reason: "Setback" };
    if (nearest === undefined || d2 < nearest) nearest = d2;
  }

  if (g.surface !== "triangulatedCells") return { kind: "Unknown", reason: "Surface" };
  const x0 = (r.minXmm - ox) / step,
    x1 = (r.maxXmm - ox) / step,
    z0 = (r.minZmm - oz) / step,
    z1 = (r.maxZmm - oz) / step;
  const px = (q.accessXmm - ox) / step,
    pz = (q.accessZmm - oz) / step;
  // No rounding, interpolation across holes, or replacing off-grid geometry with a bounding box.
  if (![x0, x1, z0, z1, px, pz].every(Number.isInteger))
    return { kind: "Unknown", reason: "Resolution" };
  let low = Infinity,
    high = -Infinity,
    portY: number | undefined,
    gap = false;
  for (let z = z0; z <= z1; z++) {
    for (let x = x0; x <= x1; x++) {
      ++work.heights;
      const h = g.heightsMm[z * columns + x];
      if (h === null) {
        gap = true;
        continue;
      }
      if (h === undefined || !integer(h, -maxCoord, maxCoord)) invalid("Invalid surveyed height");
      low = Math.min(low, h);
      high = Math.max(high, h);
      if (x === px && z === pz) portY = h;
    }
  }
  // An affine function on each closed triangle attains both extrema at vertices. The aligned
  // rectangle contains whole cells, so this includes interior ridges, not just four lot corners.
  // Two known extremes already refute this assignment even if a different vertex is missing.
  if (high - low > q.maxReliefMm) return { kind: "Rejected", reason: "Relief" };
  if (gap || portY === undefined) return { kind: "Unknown", reason: "Heights" };
  if (candidate !== undefined && candidate.access.yMm !== portY)
    return { kind: "Rejected", reason: "AccessHeight" };
  // Kept witnesses cannot drift when the provider reuses its mutable request or geometry object.
  const site: ParcelSite = Object.freeze({
    frame: g.frame,
    sourceDigest: g.sourceDigest,
    footprint: Object.freeze({
      minXmm: r.minXmm,
      maxXmm: r.maxXmm,
      minZmm: r.minZmm,
      maxZmm: r.maxZmm,
    }),
    access: Object.freeze({
      xMm: q.accessXmm,
      yMm: portY,
      zMm: q.accessZmm,
      outward: q.frontage,
      halfWidthMm: q.accessHalfWidthMm,
    }),
  });
  return {
    kind: "Verified",
    site,
    minHeightMm: low,
    maxHeightMm: high,
    listedClearanceSquaredMm2: nearest?.toString() ?? null,
  };
}
