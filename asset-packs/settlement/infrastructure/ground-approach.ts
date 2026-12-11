import { ContractFault, parseDurableId } from "@scenurgy/contracts";
import type { DurableId } from "@scenurgy/contracts";
import type { OperationObservation } from "@scenurgy/telemetry";

/** Index in a finite frame-local ground lattice; this is not a streamed World tile. */
export interface ApproachCell {
  readonly x: number;
  readonly z: number;
}
export type GridHeading = "+x" | "+z" | "-x" | "-z";

/** Every coordinate in these closed no-go rectangles is protected; grazing counts. */
export interface ProtectedRect {
  readonly minXmm: number;
  readonly minZmm: number;
  readonly maxXmm: number;
  readonly maxZmm: number;
}

/** Survey evidence for one surface only. Never connect stacked routes by matching X/Z. */
export interface GroundHeightGrid {
  readonly frame: DurableId;
  /** Host pin of the immutable survey including its reservations and coordinate convention. */
  readonly sourceDigest: string;
  readonly columns: number;
  readonly rows: number;
  readonly originXmm: number;
  readonly originZmm: number;
  readonly spacingMm: number;
  /** Known elevations in mm, row-major Z then X. Null is an explicit survey gap. Grade is piecewise linear on each cardinal edge. */
  readonly heightsMm: readonly (number | null)[];
  /** When false there may be unreported reservations; a purported clear corridor is not evidence. */
  readonly protectedComplete: boolean;
  readonly protected: readonly ProtectedRect[];
}

/** Departure and arrival headings are both directions of travel, not outward socket normals. */
export interface GroundApproach {
  readonly start: ApproachCell;
  readonly end: ApproachCell;
  readonly departure: GridHeading;
  readonly arrival: GridHeading;
  /** Positive half-width of the axis-aligned corridor, with square caps unless a frontage domain trims the receiving cap. */
  readonly halfWidthMm: number;
  /** Absolute longitudinal rise/fall per 1000 horizontal mm. No smoothing or grading is assumed. */
  readonly maxGradePermille: number;
}
export interface GroundApproachLimits {
  readonly maxSamples: number;
  readonly maxProtected: number;
  /** Dequeues across both searches combined, not separately for every retry. */
  readonly maxExpansions: number;
  readonly observe?: (name: "transport.ground.approach") => Pick<OperationObservation, "finish">;
}
/** Geometric domain for a butt-ended frontage approach. A veto can never override a hard
 * river/obstacle, grade or heading test. Hosts must supply a pure constant-time predicate.
 * Ordinary ground routes omit this and retain their original square caps at both ends. */
export interface GroundArrivalDomain {
  readonly admits: (sweep: ProtectedRect, isArrival: boolean) => boolean;
}
export interface SurveyedStation {
  readonly xMm: number;
  readonly yMm: number;
  readonly zMm: number;
}
interface SearchCounters {
  readonly expansions: number;
}
export type GroundApproachResult = SearchCounters &
  (
    | {
        readonly kind: "Planned";
        readonly frame: DurableId;
        readonly sourceDigest: string;
        readonly stations: readonly SurveyedStation[];
        readonly horizontalLengthMm: number;
        /** Largest absolute elevation change on a single fixed-spacing interval, in millimetres. */
        readonly maxRiseMm: number;
      }
    | { readonly kind: "NoGridRoute" }
    | { readonly kind: "Unknown"; readonly reason: "Heights" | "Reservations" }
    | {
        readonly kind: "BudgetExceeded";
        readonly reason: "Samples" | "Reservations" | "Expansions";
      }
  );

// Hard ceilings also bound validation and retained memory when a host passes generous policy limits.
// With signed 31-bit local positions and grade <= 1000, every integer comparison is exact in binary64.
const MAX_SAMPLES = 65_536,
  MAX_RECTS = 64,
  MAX_COORD = 2_147_483_647;
const moves = [
  { dx: 1, dz: 0, heading: "+x" },
  { dx: 0, dz: 1, heading: "+z" },
  { dx: -1, dz: 0, heading: "-x" },
  { dx: 0, dz: -1, heading: "-z" },
] as const;
function validInteger(n: number, min: number, max: number): boolean {
  return Number.isSafeInteger(n) && n >= min && n <= max;
}
/** Bounds and dense storage were checked before search; never treat a missing value as a valid number. */
function entry<T>(values: ArrayLike<T>, index: number): T {
  const item = values[index];
  if (item === undefined) throw Error("Invalid dense survey/search storage");
  return item;
}
function invalid(what: string): never {
  throw new ContractFault("InvalidRequirement", "/transport/approach", what);
}

/**
 * Search the supplied finite cardinal graph. This is a dry-ground alignment candidate,
 * not a road mesh, bridge, reservation write, controller or proof of physical support.
 * @param grid - Trusted, pinned single-layer ground and protected-footprint snapshot.
 * @param request - Fixed one-edge approaches, corridor width and longitudinal grade.
 * @param limits - Host-owned work/memory limits; telemetry is optional and never per edge.
 * @param domain - Optional frontage boundary; only its final square cap is trimmed to the endpoint.
 * @returns A known surveyed route, conservative failure, unknown evidence or a spent budget.
 */
export function planGroundApproach(
  grid: GroundHeightGrid,
  request: GroundApproach,
  limits: GroundApproachLimits,
  domain?: GroundArrivalDomain,
): GroundApproachResult {
  let observation: Pick<OperationObservation, "finish"> | undefined;
  try {
    observation = limits.observe?.("transport.ground.approach");
  } catch {
    /* best-effort exporter */
  }
  let result: GroundApproachResult | undefined;
  try {
    result = search(grid, request, limits, domain);
    return result;
  } finally {
    try {
      observation?.finish(result ? "ok" : "error", result?.kind ?? "Invalid", {
        "scenurgy.transport.expansions": result?.expansions ?? 0,
      });
    } catch {
      /* A broken diagnostic sink must not change the chosen alignment. */
    }
  }
}

/** Shared preflight for the cardinal survey reader and independent frontage verification.
 * It checks limits before traversing caller-owned arrays or allocating search storage. */
export function checkGroundSurvey(
  grid: GroundHeightGrid,
  limits: GroundApproachLimits,
): Extract<GroundApproachResult, { kind: "BudgetExceeded" }> | undefined {
  const { columns, rows, spacingMm: step, originXmm: ox, originZmm: oz, heightsMm: heights } = grid;
  if (
    ![limits.maxSamples, limits.maxProtected, limits.maxExpansions].every((n) =>
      validInteger(n, 0, Number.MAX_SAFE_INTEGER),
    )
  )
    throw new RangeError("Invalid transport limits");
  parseDurableId(grid.frame, "/transport/frame");
  if (!/^[a-f0-9]{64}$/.test(grid.sourceDigest) || typeof grid.protectedComplete !== "boolean")
    invalid("Invalid survey provenance");
  if (!validInteger(columns, 1, MAX_COORD) || !validInteger(rows, 1, MAX_COORD))
    invalid("Invalid grid dimensions");
  // Check bounds before accessing any externally provided record or allocating a queue.
  if (columns > Math.floor(Math.min(MAX_SAMPLES, limits.maxSamples) / rows))
    return { kind: "BudgetExceeded", reason: "Samples", expansions: 0 };
  const n = columns * rows;
  if (grid.protected.length > Math.min(limits.maxProtected, MAX_RECTS))
    return { kind: "BudgetExceeded", reason: "Reservations", expansions: 0 };
  if (
    heights.length !== n ||
    !validInteger(step, 1, MAX_COORD) ||
    ![ox, oz, ox + (columns - 1) * step, oz + (rows - 1) * step].every((v) =>
      validInteger(v, -MAX_COORD, MAX_COORD),
    )
  )
    invalid("Invalid survey extent, step or heights");
  for (const h of heights)
    if (h !== null && !validInteger(h, -MAX_COORD, MAX_COORD)) invalid("Invalid surveyed height");
  for (const r of grid.protected)
    if (
      ![r.minXmm, r.maxXmm, r.minZmm, r.maxZmm].every((v) =>
        validInteger(v, -MAX_COORD, MAX_COORD),
      ) ||
      r.minXmm > r.maxXmm ||
      r.minZmm > r.maxZmm
    )
      invalid("Invalid protected extent");
  return undefined;
}

function search(
  grid: GroundHeightGrid,
  request: GroundApproach,
  limits: GroundApproachLimits,
  domain?: GroundArrivalDomain,
): GroundApproachResult {
  const refusal = checkGroundSurvey(grid, limits);
  if (refusal) return refusal;
  const { columns, rows, spacingMm: step, originXmm: ox, originZmm: oz, heightsMm: heights } = grid;
  const { halfWidthMm: w, start, end } = request;
  const n = columns * rows;
  if (!validInteger(w, 1, Math.floor(step / 2)) || !validInteger(request.maxGradePermille, 0, 1000))
    invalid("Invalid approach width or grade");
  if (
    ![start, end].every(
      (p) => validInteger(p.x, 0, columns - 1) && validInteger(p.z, 0, rows - 1),
    ) ||
    ![request.departure, request.arrival].every((d) => moves.some((m) => m.heading === d))
  )
    invalid("Invalid approach ports");
  const source = start.z * columns + start.x,
    target = end.z * columns + end.x;
  if (source === target) invalid("Distinct approach ports required");
  if (!grid.protectedComplete) return { kind: "Unknown", reason: "Reservations", expansions: 0 };
  const parents = new Int32Array(n),
    queue = new Uint32Array(n);
  let expansions = 0,
    encounteredGap = false;
  // Try known-only paths first; the first unknown must not hide a usable alternative. After
  // failure, an optimistic search can rule out paths even with all missing heights granted.
  for (const optimistic of [false, true]) {
    if (optimistic && !encounteredGap) break;
    parents.fill(-1);
    parents[source] = source;
    queue[0] = source;
    let head = 0,
      tail = 1;
    while (head < tail) {
      if (expansions >= limits.maxExpansions)
        return { kind: "BudgetExceeded", reason: "Expansions", expansions };
      expansions += 1;
      const a = entry(queue, head++);
      const ax = a % columns,
        az = Math.floor(a / columns);
      for (const m of moves) {
        if (a === source && m.heading !== request.departure) continue;
        const bx = ax + m.dx,
          bz = az + m.dz;
        if (bx < 0 || bx >= columns || bz < 0 || bz >= rows) continue;
        const b = bz * columns + bx;
        if (parents[b] !== -1 || (b === target && m.heading !== request.arrival)) continue;
        // For a cardinal edge the swept axis-aligned square footprint is exactly this
        // closed rectangle. Unlike centre/node tests this catches small mid-edge reserves.
        let minX = ox + Math.min(ax, bx) * step - w,
          maxX = ox + Math.max(ax, bx) * step + w;
        let minZ = oz + Math.min(az, bz) * step - w,
          maxZ = oz + Math.max(az, bz) * step + w;
        if (domain !== undefined) {
          // A joining strip ends AT the frontage, not half a road-width inside the lot.
          // The origin and interior turns retain their full square caps. Keep the original
          // allocation-free hot path for searches that do not request a frontage domain.
          if (b === target) {
            if (m.dx === 1) maxX -= w;
            else if (m.dx === -1) minX += w;
            else if (m.dz === 1) maxZ -= w;
            else minZ += w;
          }
          if (
            !domain.admits({ minXmm: minX, maxXmm: maxX, minZmm: minZ, maxZmm: maxZ }, b === target)
          )
            continue;
        }
        if (
          grid.protected.some(
            (r) => minX <= r.maxXmm && maxX >= r.minXmm && minZ <= r.maxZmm && maxZ >= r.minZmm,
          )
        )
          continue;
        const ah = entry(heights, a),
          bh = entry(heights, b);
        if (ah === null || bh === null) {
          encounteredGap = true;
          if (!optimistic) continue;
        } else if (Math.abs(bh - ah) * 1000 > request.maxGradePermille * step) continue;
        parents[b] = a;
        if (b !== target) {
          queue[tail++] = b;
          continue;
        }
        if (optimistic) return { kind: "Unknown", reason: "Heights", expansions };
        // The known-only parent chain is a simple route since each node was visited once.
        const reversed: SurveyedStation[] = [];
        let current = b,
          maxRiseMm = 0;
        for (;;) {
          const height = heights[current];
          if (typeof height !== "number") throw Error("Missing height on accepted route");
          reversed.push({
            xMm: ox + (current % columns) * step,
            yMm: height,
            zMm: oz + Math.floor(current / columns) * step,
          });
          if (current === source) break;
          const previous = entry(parents, current),
            previousHeight = entry(heights, previous);
          if (previousHeight === null) throw Error("Gap in accepted grade witness");
          maxRiseMm = Math.max(maxRiseMm, Math.abs(height - previousHeight));
          current = previous;
        }
        return {
          kind: "Planned",
          frame: grid.frame,
          sourceDigest: grid.sourceDigest,
          stations: reversed.reverse(),
          horizontalLengthMm: (reversed.length - 1) * step,
          maxRiseMm,
          expansions,
        };
      }
    }
  }
  return { kind: "NoGridRoute", expansions };
}
