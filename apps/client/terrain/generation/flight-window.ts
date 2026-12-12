import {
  canonicalHash,
  parseDurableId,
  surfaceCellMetres,
  surfaceGridVersion,
} from "@scenurgy/contracts";
import type { DurableId, SurfaceCell, Vec2 } from "@scenurgy/contracts";
import { DetailResidency, planSurfaceDemand, surfaceOwner } from "@scenurgy/generation";
import type { DetailHost, DetailLease, DetailResource, DetailUnit } from "@scenurgy/generation";

// Two rings: even a full cell of directional look-ahead leaves the eye inside the window.
// Reserve one additional cell at the signed grid limit for cross-owner ecology reads.
const radius = 2;
const width = 2 * radius + 1;
const limit = 2 ** 31 - 1;
const minCentre = -limit + radius;
const maxCentre = limit - radius - 1;
export const flightCellCount = width * width;
/** Worker/host payload ceiling, including a tile's attributed vegetation and water. */
export const flightCellBytes = 512 * 1024;

/**
 * @param eye - Current or proposed X/Z position in *logical* frame metres.
 * @param travel - Horizontal motion (including reverse and strafing); supply gaze when idle.
 * @param previous - Last requested centre, never the last worker to finish.
 * @returns A prediction roughly one cell ahead. A Schmitt band of ±8 m prevents churn at seams.
 * Neither this decision nor the prediction participates in any feature seed or stored fact.
 */
export function flightCentre(eye: Vec2, travel: Vec2, previous?: SurfaceCell): SurfaceCell {
  const length = Math.hypot(...travel);
  if (!Number.isFinite(length)) throw new RangeError("Invalid flight direction");
  const projected = (position: number, motion: number, old?: number): number => {
    if (!Number.isFinite(position)) throw new RangeError("Invalid flight position");
    const next = position + (length === 0 ? 0 : (motion / length) * surfaceCellMetres);
    // A cell spans [n,n+1); no rounding to nearest. Test in metres for large signed origins.
    if (
      old !== undefined &&
      next >= (old - 1 / 8) * surfaceCellMetres &&
      next < (old + 1 + 1 / 8) * surfaceCellMetres
    )
      return old * surfaceCellMetres;
    return Math.max(minCentre * surfaceCellMetres, Math.min(maxCentre * surfaceCellMetres, next));
  };
  return surfaceOwner([
    projected(eye[0], travel[0], previous?.x),
    projected(eye[1], travel[1], previous?.z),
  ]);
}

/**
 * @param centre - Last fully installed window, not a pending or merely requested one.
 * @param eye - Proposed eye in logical X/Z metres.
 * @param width - Metres per block in this projection.
 * @param half - Survey centre offset in metres. Clip in native units to
 * avoid repeated division/multiplication drift at a non-dyadic cell pitch.
 * @returns Eye constrained to the inner footprint, retaining a quarter block of ground during
 * slow work. This is a spectator guard, not actor navigation, contact or permission to walk.
 */
export function guardFlight(
  centre: SurfaceCell,
  eye: Vec2,
  width: number = surfaceCellMetres,
  half = 0,
): Vec2 {
  const clip = (cell: number, proposed: number) =>
    Math.min(
      (cell + radius + 0.75) * width - half,
      Math.max((cell - radius + 0.25) * width - half, proposed),
    );
  return [clip(centre.x, eye[0]), clip(centre.z, eye[1])];
}

/** Bounded projection owner for one exact recipe, frame, World, timeline and writer scope. */
export interface FlightSurface<T> {
  /** Logical, versioned owner and reference system, never mesh IDs. */
  readonly owner: DurableId;
  readonly frame: DurableId;
  /** Exact seed, source, provider and relevant context digest captured at admission. */
  readonly recipe: string;
  /** Explicit budget for richer, independently bounded station blocks. */ readonly cellBytes?: number;
  /** @param centre - Candidate signed origin. @param visible - Complete charged population.
   * @returns Whether synchronous physical handoff succeeded. Refusal leaves existing leases intact. */
  admit?(centre: SurfaceCell, visible: readonly T[]): boolean;
  /** @returns False after World edits, close or supersession by another authority. */
  current(): boolean;
  /** @param cell - Stable spatial owner. @param signal - Individual lease fence.
   * @returns Disabled, measured, fully validated resource. Must clean up partial allocations. */
  load(cell: SurfaceCell, signal: AbortSignal): Promise<DetailResource<T>>;
  /** @param centre - New frame origin. @param visible - Exactly one ready lease per cell.
   * Apply synchronously, without throwing. Overlap resources are borrowed, not duplicated. */
  show(centre: SurfaceCell, visible: readonly T[]): void;
  /** @param value - Expired lease. Release exactly once, synchronously and without throwing. */
  dispose(value: T): void;
  /** Low-cardinality observations from the existing detail scheduler. */
  readonly observe?: NonNullable<DetailHost<T>["observe"]>;
}

/**
 * Two windows can overlap in any direction. Share their immutable resources via DetailResidency:
 * an axial step needs only five new tiles; a diagonal one needs nine. A single retired job that
 * ignores cancellation remains charged against both concurrency and memory until it settles.
 * @param surface - Scoped materializer and display capability, never a World writer.
 * @returns An atomic display handoff, bounded statistics and a final shutdown barrier.
 */
export function flightWindow<T>(surface: FlightSurface<T>) {
  const { owner, frame, recipe } = surface;
  const cellBytes = surface.cellBytes ?? flightCellBytes;
  if (!Number.isSafeInteger(cellBytes) || cellBytes < 1 || cellBytes > 3 * 1024 * 1024)
    throw RangeError("Unsupported display block allowance");
  const slots = new Map<DurableId, { unit: DetailUnit; cell: SurfaceCell }>();
  const maxUnits = 2 * flightCellCount + 1;
  const residency = new DetailResidency<T>(
    {
      lookup: (id) => slots.get(id)?.unit,
      load: (unit, signal) => {
        const entry = slots.get(unit.id);
        if (!entry || entry.unit.recipe !== unit.recipe) throw Error("Retired flight cell");
        return surface.load(entry.cell, signal);
      },
      dispose: ({ value }) => {
        surface.dispose(value);
      },
      ...(surface.observe && { observe: surface.observe }),
    },
    {
      maxLeases: 2,
      maxRunning: 1,
      maxReads: flightCellCount,
      maxUnits,
      maxBytes: maxUnits * cellBytes,
    },
  );
  let active: DetailLease<T> | undefined;
  let staged: DetailLease<T> | undefined;
  let epoch = 0;
  let closed = false;
  // Reversing into the currently displayed window must cancel staged work too;
  // a new materializer need not be requested just to supersede a returning job.
  function retire() {
    ++epoch;
    staged?.release();
    staged = undefined;
  }
  /** @param target - Bounded signed centre. @returns Current handoff status. Invalid coverage,
   * worker refusal or cancellation leaves a previous window active until explicit close. */
  async function shift(target: SurfaceCell): Promise<"Ready" | "Failed" | "Retired"> {
    if (closed || !surface.current()) return "Retired";
    const centre = { x: target.x, z: target.z };
    const plan = planSurfaceDemand(
      { frame, min: { x: -limit, z: -limit }, maxExclusive: { x: limit, z: limit } },
      [centre],
      radius,
      { maxInputs: 1, maxVisits: flightCellCount, maxCells: flightCellCount },
    );
    if (plan.kind !== "Planned" || plan.clippedHalo) return "Failed";
    retire();
    const ticket = epoch;
    const live = () => ticket === epoch && surface.current();
    const entries = await Promise.all(
      plan.cells.map(async ({ x, z }) => {
        const id = parseDurableId(["flight", x, z].join(":"), "/flight/cell");
        const pin = await canonicalHash([surfaceGridVersion, owner, frame, recipe, x, z]);
        return {
          cell: { x, z },
          unit: { id, owner, frame, recipe: pin, maxBytes: cellBytes, requires: [] },
        };
      }),
    );
    if (!live()) return "Retired";
    // Replace, never append: no historical cell map, even after kilometres of flying.
    slots.clear();
    for (const entry of entries) slots.set(entry.unit.id, entry);
    const request = residency.acquire(
      entries.map(({ unit }) => unit),
      "visible",
    );
    if (request.kind !== "Leased") return "Failed";
    const { lease } = request;
    staged = lease;
    try {
      const result = await lease.ready;
      if (!live()) return "Retired";
      if (result !== "Ready") return "Failed";
      const next: T[] = [];
      for (const { unit } of entries) {
        const value = lease.read(unit);
        if (value === undefined) return "Failed";
        next.push(value);
      }
      if (surface.admit && !surface.admit(centre, next)) return "Failed";
      surface.show(centre, next);
      const old = active;
      active = lease;
      old?.release();
      return "Ready";
    } finally {
      if (staged === lease) staged = undefined;
      if (active !== lease) lease.release();
    }
  }
  return {
    shift,
    retire,
    stats: () => residency.stats(),
    close: () => {
      closed = true;
      ++epoch;
      slots.clear();
      active = staged = undefined;
      return residency.close();
    },
  };
}
