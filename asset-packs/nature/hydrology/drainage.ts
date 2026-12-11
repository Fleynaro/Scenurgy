import { ContractFault, parseDurableId, parseLocalId } from "@scenurgy/contracts";
import type { DurableId, LocalId } from "@scenurgy/contracts";
import type { OperationObservation } from "@scenurgy/telemetry";
import { SpillQueue } from "./heap";

/** D4 grid, integer terrain elevations, minimax spill then row-major priority. */
export const drainageVersion = "nature:local-drainage/v1";
/** The first sample lies at the origin, not at half a cell offset. X varies fastest. */
export interface DrainageGrid {
  readonly frame: DurableId;
  readonly originXM: number;
  readonly originZM: number;
  readonly columns: number;
  readonly rows: number;
  readonly spacingM: number;
}
/** The named border node is a legal discharge point or an explicitly unfinished continuation. */
export interface DrainageOutlet {
  readonly id: LocalId;
  readonly x: number;
  readonly z: number;
  readonly kind: "terminal" | "frontier";
}
/** ReliefSampler satisfies this directly. An incomplete composite surface must return undefined for missing evidence. */
export interface DrainageSurface {
  readonly frame: DurableId;
  readonly digest: string;
  heightMm(xM: number, zM: number): number | undefined;
}
export interface DrainageOptions {
  /** Per-call count, independent from the absolute coarse-grid limit of 262,144. */ readonly maxCells?: number;
  /** Charges every in-bounds directed four-neighbor visit, not just new queue entries. */ readonly maxNeighborVisits?: number;
  /** One aggregate observation; no height samples, coordinates, seed or feature IDs go into telemetry. */
  readonly observe?: (phase: "nature.hydrology.drainage") => Pick<OperationObservation, "finish">;
}
/** No failed or incompletely sampled projection can be mistaken for a catchment. */
export type DrainageResult =
  | DrainageField
  | { readonly kind: "Unknown"; readonly reason: "NoDeclaredOutlet" | "MissingTerrain" }
  | { readonly kind: "BudgetExceeded"; readonly reason: "Cells" | "NeighborVisits" };
export interface DrainageSample {
  readonly baseMm: number;
  /** Lowest possible maximum terrain elevation on a local path to a declared outlet. */
  readonly spillMm: number;
  /** Row-major predecessor, or null only at a declared outlet. */
  readonly downstream: number | null;
  /** Count of contributing grid nodes (including this one), not projected flow in m³/s. */
  readonly contributors: number;
}
const unseen = -2,
  outlet = -1;
const cap = 262144;

/** Visit D4 neighbors without crossing row ends or discovering a fictitious exit at the rectangle edge. */
export function neighbors(
  at: number,
  columns: number,
  total: number,
  visit: (i: number) => void,
): void {
  const x = at % columns;
  if (x > 0) visit(at - 1);
  if (x + 1 < columns) visit(at + 1);
  if (at >= columns) visit(at - columns);
  if (at + columns < total) visit(at + columns);
}

/** Immutable scoped result. Its numeric buffers remain private and no operation writes to the supplied terrain. */
export class DrainageField {
  public readonly kind = "Routed";
  public readonly version = drainageVersion;
  readonly #base: Int32Array;
  readonly #levels: Int32Array;
  readonly #next: Int32Array;
  readonly #area: Uint32Array;
  private constructor(
    public readonly grid: Readonly<DrainageGrid>,
    public readonly surfaceDigest: string,
    public readonly outlets: readonly DrainageOutlet[],
    base: Int32Array,
    levels: Int32Array,
    next: Int32Array,
    area: Uint32Array,
  ) {
    this.#base = base;
    this.#levels = levels;
    this.#next = next;
    this.#area = area;
    Object.freeze(this);
  }
  /** Number of sampled nodes available for bounded queries. */
  public get size(): number {
    return this.#base.length;
  }
  /** @param i - Exact row-major cell index in this window. @returns Detached evidence, not a mutable view into the plan. */
  public sample(i: number): DrainageSample {
    if (!Number.isInteger(i) || i < 0 || i >= this.size)
      throw new RangeError("Invalid drainage cell index");
    const downstream = this.#next[i] ?? outlet;
    return {
      baseMm: this.#base[i] ?? 0,
      spillMm: this.#levels[i] ?? 0,
      downstream: downstream === outlet ? null : downstream,
      contributors: this.#area[i] ?? 0,
    };
  }
  /** @param surface - Pinned existing terrain or a bounded read adapter.
   * @param input - Rectangular local sampling lattice, never the extent of an entire World by default.
   * @param outlets - Explicitly authorized outlets on its outer boundary.
   * @param options - Capacity/work limits and optional OTel scope.
   * @returns Local minimax drainage forest, scoped incomplete status, or resource refusal. */
  public static plan(
    surface: DrainageSurface,
    input: DrainageGrid,
    outlets: readonly DrainageOutlet[],
    options: DrainageOptions = {},
  ): DrainageResult {
    let span: Pick<OperationObservation, "finish"> | undefined;
    try {
      span = options.observe?.("nature.hydrology.drainage");
    } catch {
      /* Preserve the geometry decision if tracing is unavailable. */
    }
    let result: DrainageResult | undefined;
    try {
      result = DrainageField.solve(surface, input, outlets, options);
      return result;
    } finally {
      try {
        span?.finish(
          result ? "ok" : "error",
          result?.kind === "Routed" ? "Routed" : (result?.reason ?? "InvalidInput"),
          result?.kind === "Routed"
            ? {
                "scenurgy.hydrology.cells": result.size,
                "scenurgy.hydrology.outlets": result.outlets.length,
              }
            : {},
        );
      } catch {
        /* Export failure is not a hydrology failure. */
      }
    }
  }

  /** Perform all dimension/work admission before reading terrain or allocating height arrays. */
  private static solve(
    surface: DrainageSurface,
    input: DrainageGrid,
    declared: readonly DrainageOutlet[],
    options: DrainageOptions,
  ): DrainageResult {
    const grid = Object.freeze({ ...input });
    const { columns: w, rows: h, spacingM: step, originXM: ox, originZM: oz } = grid;
    parseDurableId(grid.frame, "/frame");
    if (grid.frame !== surface.frame || !/^[0-9a-f]{64}$/u.test(surface.digest))
      throw new ContractFault(
        "InvalidRequirement",
        "/surface",
        "Expected exact framed surface pin",
      );
    const digest = surface.digest;
    if (
      !Number.isSafeInteger(w) ||
      w < 1 ||
      !Number.isSafeInteger(h) ||
      h < 1 ||
      !Number.isSafeInteger(step) ||
      step < 1 ||
      !Number.isSafeInteger(ox) ||
      !Number.isSafeInteger(oz)
    )
      throw new ContractFault("InvalidRequirement", "/grid", "Expected finite whole-metre grid");
    const maxCells = options.maxCells ?? 65536,
      maxVisits = options.maxNeighborVisits ?? 262144;
    if (
      !Number.isSafeInteger(maxCells) ||
      maxCells < 0 ||
      !Number.isSafeInteger(maxVisits) ||
      maxVisits < 0
    )
      throw new RangeError("Invalid drainage policy");
    const count = w * h;
    if (count > Math.min(cap, maxCells)) return { kind: "BudgetExceeded", reason: "Cells" };
    if (2 * ((w - 1) * h + (h - 1) * w) > maxVisits)
      return { kind: "BudgetExceeded", reason: "NeighborVisits" };
    // Reject a large intermediate offset too: adding a negative origin could
    // otherwise hide rounding in the product before the final coordinate check.
    for (const [n, origin] of [
      [w, ox],
      [h, oz],
    ] as const) {
      const span = (n - 1) * step;
      if (!Number.isSafeInteger(span) || !Number.isSafeInteger(origin + span))
        throw new ContractFault(
          "InvalidRequirement",
          "/grid",
          "Grid coordinate exceeds exact metre range",
        );
    }
    if (!declared.length) return { kind: "Unknown", reason: "NoDeclaredOutlet" };
    if (declared.length > count)
      throw new ContractFault("InvalidRequirement", "/outlets", "Too many declared outlets");
    const names = new Set<LocalId>(),
      roots = new Set<number>();
    const outlets = declared
      .map((record, i) => {
        const { x, z, kind } = record,
          id = parseLocalId(record.id, "/outlets/" + String(i) + "/id"),
          at = z * w + x;
        if (
          !Number.isInteger(x) ||
          !Number.isInteger(z) ||
          x < 0 ||
          z < 0 ||
          x >= w ||
          z >= h ||
          (x !== 0 && x !== w - 1 && z !== 0 && z !== h - 1) ||
          !["frontier", "terminal"].includes(kind) ||
          roots.has(at) ||
          names.has(id)
        )
          throw new ContractFault(
            "InvalidRequirement",
            "/outlets/" + String(i),
            "Expected unique named border outlet",
          );
        names.add(id);
        roots.add(at);
        return Object.freeze({ id, x, z, kind });
      })
      .sort((a, b) => (a.z - b.z) * w + a.x - b.x);
    const base = new Int32Array(count);
    for (let z = 0; z < h; z++)
      for (let x = 0; x < w; x++) {
        const level = surface.heightMm(ox + x * step, oz + z * step);
        if (level === undefined) return { kind: "Unknown", reason: "MissingTerrain" };
        if (!Number.isInteger(level) || level < -(2 ** 31) || level > 2 ** 31 - 1)
          throw new ContractFault(
            "InvalidRequirement",
            "/surface/height",
            "Expected signed 32-bit millimetre elevation",
          );
        base[z * w + x] = level;
      }

    const levels = new Int32Array(count),
      next = new Int32Array(count).fill(unseen),
      area = new Uint32Array(count).fill(1);
    const order = new Int32Array(count),
      queue = new SpillQueue(levels);
    for (const at of roots) {
      next[at] = outlet;
      levels[at] = base[at] ?? 0;
      queue.push(at);
    }
    let popped = 0,
      at = queue.pop();
    while (at !== undefined) {
      const parent = at,
        level = levels[parent] ?? 0;
      order[popped++] = parent;
      neighbors(parent, w, count, (i) => {
        if (next[i] !== unseen) return;
        // Four-neighbor travel pays max(old spill, entering ground). Since the
        // parent is the cheapest popped node, no later parent can offer a lower
        // value. Marking on enqueue is sound for THIS vertex-cost metric only.
        levels[i] = Math.max(level, base[i] ?? 0);
        next[i] = parent;
        queue.push(i);
      });
      at = queue.pop();
    }
    if (popped !== count) throw new Error("Connected hydrology window not covered by its outlets");
    // Predecessors always popped earlier, including on flats. Reverse order is
    // therefore a topological pass even where a numerical downhill sort ties.
    for (let n = popped - 1; n >= 0; n--) {
      const i = order[n] ?? 0,
        to = next[i] ?? outlet;
      if (to !== outlet) area[to] = (area[to] ?? 0) + (area[i] ?? 0);
    }
    return new DrainageField(grid, digest, Object.freeze(outlets), base, levels, next, area);
  }
}
