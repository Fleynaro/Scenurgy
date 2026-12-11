import type { DurableId, Vec2 } from "@scenurgy/contracts";
import type { OperationObservation } from "@scenurgy/telemetry";

/** Zero-origin, right-handed, XZ, 64 m and half-open. Changing these rules requires a new key. */
export const surfaceGridVersion = "surface-xz-64m/v1";
/** Width of a v1 cell in metres; used by both ownership and border sampling. */
export const surfaceCellMetres = 64;

/** Signed cell indices, never metres. A cell has meaning only in one frame and grid version. */
export interface SurfaceCell {
  readonly x: number;
  readonly z: number;
}

/** Region of available cell coordinates, with an exclusive upper limit on both axes. */
export interface SurfaceCellDomain {
  readonly frame: DurableId;
  readonly min: SurfaceCell;
  readonly maxExclusive: SurfaceCell;
}

/** Each record occurs once; a halo read never acquires ownership merely by intersecting a cell. */
export interface SurfaceRead extends SurfaceCell {
  readonly role: "demand" | "halo";
}

/** A projection, not generation authority or proof of empty space. No partial lists on failure. */
export type SurfaceDemandResult =
  | {
      readonly kind: "Planned";
      readonly frame: DurableId;
      readonly grid: typeof surfaceGridVersion;
      readonly cells: readonly SurfaceRead[];
      /** At least one requested neighborhood extends beyond this declared domain. */
      readonly clippedHalo: boolean;
      /** All visits to in-domain cells, including overlap between different demands. */
      readonly visits: number;
    }
  | { readonly kind: "Invalid"; readonly reason: "Domain" | "OutsideDomain" | "Cell" | "Halo" }
  | { readonly kind: "BudgetExceeded"; readonly reason: "InputCount" | "Visits" | "Cells" };

/** Independent ceilings on incoming records, work, and retained memory. */
export interface SurfaceDemandOptions {
  readonly maxInputs?: number;
  readonly maxVisits?: number;
  readonly maxCells?: number;
  /** One low-cardinality observation for the entire demand; never a span per tile. */
  readonly observe?: (phase: "generation.surface.demand") => Pick<OperationObservation, "finish">;
}

// Signed 32-bit cell indices cover roughly 137 billion metres in either direction
// without sacrificing exact additions for halo arithmetic in JavaScript numbers.
const minCell = -(2 ** 31);
const maxCell = 2 ** 31 - 1;
const validIndex = (n: number, upper = maxCell): boolean =>
  Number.isInteger(n) && n >= minCell && n <= upper;

/** @returns Whether both coordinates belong to the versioned signed lattice. */
export function isSurfaceCell(cell: SurfaceCell): boolean {
  return validIndex(cell.x) && validIndex(cell.z);
}

/**
 * Resolve the unique owner of one continuous point in a particular local frame.
 * Division by a power of two is exact for normal binary64 results. A negative
 * subnormal may round to -0 on division: its owner is still cell -1, not 0.
 * @param point - Canonical X/Z metres in the caller's frame (not a snapped mesh vertex).
 * @returns Signed lattice indices; invalid or unsupported extents throw before planning.
 */
export function surfaceOwner(point: Vec2): SurfaceCell {
  const axis = (metres: number): number => {
    const quotient = metres / surfaceCellMetres;
    const index = quotient === 0 ? (metres < 0 ? -1 : 0) : Math.floor(quotient);
    if (!validIndex(index)) throw new RangeError("Coordinate outside the surface grid");
    return index;
  };
  return Object.freeze({ x: axis(point[0]), z: axis(point[1]) });
}

/**
 * Expand a finite surface demand without enumerating the region's empty cells.
 * Clip halo reads to the supplied domain and report clipping; a caller needing
 * geometry outside it must acquire additional context, not assume empty space.
 * @param domain - Named frame and half-open cell bounds, not a World mutation grant.
 * @param demand - Explicitly demanded cell indices in that frame.
 * @param halo - Chebyshev radius in cells.
 * @param options - Host work/memory limits and optional parented telemetry.
 * @returns Deterministically sorted unique cells, or a classified failure.
 */
export function planSurfaceDemand(
  domain: SurfaceCellDomain,
  demand: readonly SurfaceCell[],
  halo: number,
  options: SurfaceDemandOptions = {},
): SurfaceDemandResult {
  let observation: Pick<OperationObservation, "finish"> | undefined;
  try {
    observation = options.observe?.("generation.surface.demand");
  } catch {
    /* Telemetry cannot change the set of cells visited. */
  }
  let result: SurfaceDemandResult | undefined;
  try {
    result = expand(domain, demand, halo, options);
    return result;
  } finally {
    try {
      observation?.finish(
        result === undefined ? "error" : "ok",
        result?.kind === "Planned" ? "Planned" : (result?.reason ?? "InternalError"),
        {
          "scenurgy.surface.inputs": demand.length,
          ...(result?.kind === "Planned"
            ? {
                "scenurgy.surface.cells": result.cells.length,
                "scenurgy.surface.visits": result.visits,
              }
            : {}),
        },
      );
    } catch {
      /* A broken exporter must not replace an already computed result. */
    }
  }
}

/** Generate bounded integer ranges only after their complete visit cost fits. */
function expand(
  domain: SurfaceCellDomain,
  demand: readonly SurfaceCell[],
  halo: number,
  options: SurfaceDemandOptions,
): SurfaceDemandResult {
  const maxInputs = options.maxInputs ?? 2048;
  const maxVisits = options.maxVisits ?? 65_536;
  const maxCells = options.maxCells ?? 8192;
  for (const cap of [maxInputs, maxVisits, maxCells]) {
    if (!Number.isSafeInteger(cap) || cap < 0)
      throw new RangeError("Invalid surface planning budget");
  }
  if (demand.length > maxInputs) return { kind: "BudgetExceeded", reason: "InputCount" };
  if (!Number.isInteger(halo) || halo < 0 || halo > maxCell)
    return { kind: "Invalid", reason: "Halo" };
  const { min, maxExclusive: max } = domain;
  if (
    !validIndex(min.x) ||
    !validIndex(min.z) ||
    !validIndex(max.x, maxCell + 1) ||
    !validIndex(max.z, maxCell + 1) ||
    min.x >= max.x ||
    min.z >= max.z
  )
    return { kind: "Invalid", reason: "Domain" };

  const seeds = new Map<string, SurfaceCell>();
  for (const { x, z } of demand) {
    if (!validIndex(x) || !validIndex(z)) return { kind: "Invalid", reason: "Cell" };
    if (x < min.x || x >= max.x || z < min.z || z >= max.z)
      return { kind: "Invalid", reason: "OutsideDomain" };
    // Canonicalize signed zero even for callers supplying integer cells directly.
    seeds.set(String(x) + ":" + String(z), { x: x || 0, z: z || 0 });
  }
  const cells = new Map<string, SurfaceRead>();
  let clippedHalo = false;
  let visits = 0;
  // Canonical visit order also makes the first exhausted budget reproducible.
  for (const { x, z } of [...seeds.values()].sort((a, b) => a.x - b.x || a.z - b.z)) {
    const x0 = Math.max(min.x, x - halo),
      z0 = Math.max(min.z, z - halo);
    const x1 = Math.min(max.x - 1, x + halo),
      z1 = Math.min(max.z - 1, z + halo);
    if (x0 !== x - halo || x1 !== x + halo || z0 !== z - halo || z1 !== z + halo)
      clippedHalo = true;
    // Width and height fit exactly. A huge product cannot pass a safe-integer
    // visit cap; never enumerate such an area or allocate a domain-sized bitmap.
    const cost = (x1 - x0 + 1) * (z1 - z0 + 1);
    if (cost > maxVisits - visits) return { kind: "BudgetExceeded", reason: "Visits" };
    visits += cost;
    for (let cx = x0; cx <= x1; cx++)
      for (let cz = z0; cz <= z1; cz++) {
        const key = String(cx) + ":" + String(cz);
        if (cells.has(key)) continue;
        if (cells.size >= maxCells) return { kind: "BudgetExceeded", reason: "Cells" };
        cells.set(
          key,
          Object.freeze({ x: cx || 0, z: cz || 0, role: seeds.has(key) ? "demand" : "halo" }),
        );
      }
  }
  return Object.freeze({
    kind: "Planned",
    frame: domain.frame,
    grid: surfaceGridVersion,
    cells: Object.freeze([...cells.values()].sort((a, b) => a.x - b.x || a.z - b.z)),
    clippedHalo,
    visits,
  });
}
