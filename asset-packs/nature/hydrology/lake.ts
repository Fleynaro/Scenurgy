import type { DurableId } from "@scenurgy/contracts";
import type { OperationObservation } from "@scenurgy/telemetry";
import type { DrainageField, DrainageGrid, DrainageOutlet } from "./drainage";
import { neighbors } from "./drainage";

/** A connected wet component is sampled evidence, not a claim of mesh area, volume or live water. */
export interface LakeWitness {
  readonly kind: "Lake";
  readonly frame: DurableId;
  readonly grid: Readonly<DrainageGrid>;
  readonly surfaceDigest: string;
  readonly seed: number;
  readonly waterLevelMm: number;
  readonly maxDepthMm: number;
  /** Sorted stable row-major indices strictly below the seed's local minimum spill level. */
  readonly wetCells: readonly number[];
  /** Boundary contact makes the scope particularly important: no unobserved shore is inferred. */
  readonly touchesWindowBoundary: boolean;
  /** Last submerged sample and the adjacent, exactly level saddle on the chosen drain path. */
  readonly fromWet: number;
  readonly saddle: number;
  /** Ordered points from saddle to declared boundary outlet, inclusive. Coarse spill head never rises. */
  readonly outflow: readonly number[];
  readonly outlet: DrainageOutlet;
}
export type LakeResult =
  | LakeWitness
  | { readonly kind: "Dry"; readonly reason: "NoPositiveDepth" }
  | { readonly kind: "BudgetExceeded"; readonly reason: "WetCells" | "RouteNodes" };
export interface LakeOptions {
  /** Maximum retained wet cells. Neighbor inspection is at most four per accepted cell. */
  readonly maxWetCells?: number;
  /** Total traced drainage nodes including the seed, even before the saddle is encountered. */
  readonly maxRouteNodes?: number;
  readonly observe?: (phase: "nature.hydrology.lake") => Pick<OperationObservation, "finish">;
}

/** @param field - Completed, fully observed local D4 catchment (not an arbitrary global water level).
 * @param seed - Stable row-major index of the requested depression.
 * @param options - Limits on both basin size and the independent drain-witness path.
 * @returns Only water connected to the seed by strictly submerged cells, with a local outflow witness. */
export function traceSpillLake(
  field: DrainageField,
  seed: number,
  options: LakeOptions = {},
): LakeResult {
  let span: Pick<OperationObservation, "finish"> | undefined;
  try {
    span = options.observe?.("nature.hydrology.lake");
  } catch {
    /* Diagnostics never decide the lake footprint. */
  }
  let result: LakeResult | undefined;
  try {
    result = trace(field, seed, options);
    return result;
  } finally {
    try {
      span?.finish(
        result ? "ok" : "error",
        result?.kind === "Lake" ? "Lake" : (result?.reason ?? "InvalidInput"),
        result?.kind === "Lake"
          ? {
              "scenurgy.hydrology.wet_cells": result.wetCells.length,
              "scenurgy.hydrology.outflow_nodes": result.outflow.length,
            }
          : {},
      );
    } catch {
      /* Preserve success, classified refusal or original error from the physics-independent query. */
    }
  }
}

function trace(field: DrainageField, seed: number, options: LakeOptions): LakeResult {
  const wetLimit = options.maxWetCells ?? 65_536,
    routeLimit = options.maxRouteNodes ?? 65_536;
  if (
    !Number.isSafeInteger(wetLimit) ||
    wetLimit < 0 ||
    !Number.isSafeInteger(routeLimit) ||
    routeLimit < 0
  )
    throw new RangeError("Invalid lake extraction budget");
  const root = field.sample(seed),
    waterLevelMm = root.spillMm;
  if (root.baseMm >= waterLevelMm) return { kind: "Dry", reason: "NoPositiveDepth" };
  if (!wetLimit) return { kind: "BudgetExceeded", reason: "WetCells" };

  // The same spill height can occur in two disconnected depressions. A lookup
  // of all nodes with that height (or of all low nodes) would merge their lakes.
  const width = field.grid.columns,
    height = field.grid.rows,
    seen = new Set([seed]),
    wetCells = [seed];
  let maxDepthMm = 0,
    touchesWindowBoundary = false;
  for (let at = 0; at < wetCells.length; at++) {
    const i = wetCells[at];
    if (i === undefined) throw new Error("Invalid lake frontier");
    const x = i % width,
      z = Math.floor(i / width);
    touchesWindowBoundary ||= x === 0 || x === width - 1 || z === 0 || z === height - 1;
    maxDepthMm = Math.max(maxDepthMm, waterLevelMm - field.sample(i).baseMm);
    const budget = { full: false };
    neighbors(i, width, field.size, (n) => {
      if (seen.has(n) || field.sample(n).baseMm >= waterLevelMm) return;
      if (seen.size === wetLimit) {
        budget.full = true;
        return;
      }
      seen.add(n);
      wetCells.push(n);
    });
    if (budget.full) return { kind: "BudgetExceeded", reason: "WetCells" };
  }
  let i = seed,
    fromWet = seed,
    saddle: number | undefined,
    visited = 0;
  const outflow: number[] = [];
  for (;;) {
    if (visited++ >= routeLimit) return { kind: "BudgetExceeded", reason: "RouteNodes" };
    const here = field.sample(i);
    if (saddle === undefined) {
      if (seen.has(i)) fromWet = i;
      else {
        // The first un-wetted step cannot be higher (the selected path never
        // exceeds the seed's spill) or lower (it would still be in the component).
        if (here.baseMm !== waterLevelMm) throw new Error("Drainage lost the sampled lake saddle");
        saddle = i;
      }
    }
    if (saddle !== undefined) outflow.push(i);
    if (here.downstream === null) break;
    i = here.downstream;
  }
  if (saddle === undefined) throw new Error("Positive-depth lake has no spill witness");
  // Outlet metadata is sorted by the field. A lake with a short route should
  // not linearly rescan every outlet in a much larger drainage window.
  let lo = 0,
    hi = field.outlets.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1,
      o = field.outlets[mid];
    if (!o) throw new Error("Missing outlet metadata");
    if (o.z * width + o.x < i) lo = mid + 1;
    else hi = mid;
  }
  const outlet = field.outlets[lo];
  if (!outlet || outlet.z * width + outlet.x !== i)
    throw new Error("Drainage ended without a declared outlet");
  return Object.freeze({
    kind: "Lake",
    grid: field.grid,
    frame: field.grid.frame,
    surfaceDigest: field.surfaceDigest,
    seed,
    waterLevelMm,
    maxDepthMm,
    wetCells: Object.freeze(wetCells.sort((a, b) => a - b)),
    touchesWindowBoundary,
    fromWet,
    saddle,
    outflow: Object.freeze(outflow),
    outlet,
  });
}
