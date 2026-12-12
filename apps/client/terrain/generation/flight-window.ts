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
  /** Overlap bounded independent decode and presentation work. The surface must
   * serialize any single-credit external transfer until actual settlement. */
  readonly pipeline?: boolean;
  /** @param centre - Candidate signed origin. @param visible - Complete charged population.
   * @returns Whether synchronous physical handoff succeeded. Refusal leaves existing leases intact. */
  admit?(centre: SurfaceCell, visible: readonly T[]): boolean;
  /** Optional one-step rewind, local to this exact World and this flight. A
   * parked item is still charged and not disposed, but no longer observable. */
  readonly turnaround?: {
    /** @param value - Withdraw this item from drawing, inspection and picking immediately. */
    hide(value: T): void;
    /** @param values - Inactive items needed again. @returns Whether their bytes,
     * host and prepared resources are still valid. Never replaces admission. */
    verify(values: readonly T[]): Promise<boolean>;
  };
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

// The common diagonal two-block reversal exposes 16 original cells. Do not
// keep a whole disjoint frame, or a small number of disproportionately heavy
// pages. These limits apply to measured charges *within* the existing budget.
const rewindUnits = 16;
const rewindBytes = 8 * 1024 * 1024;
type Leased<T> = DetailLease<DetailResource<T>>;
interface Display<T> {
  readonly centre: SurfaceCell;
  readonly lease: Leased<T>;
  readonly entries: ReadonlyMap<DurableId, DetailResource<T>>;
}
/**
 * Two windows can overlap in any direction. Share their immutable resources via DetailResidency:
 * an axial step needs only five new tiles; a diagonal one needs nine. Retired work that ignores
 * cancellation stays charged against both concurrency and memory until it really settles.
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
  let peakRunning = 0,
    running = 0;
  // Exactly one prospective shift may be waiting for old transport receipts.
  // Reversing again wakes it as Retired, rather than appending another listener.
  let waiting: (() => void) | undefined;
  function resume() {
    const next = waiting;
    waiting = undefined;
    next?.();
  }
  // Retain the actual measured charge with each borrowed handle. The host
  // cannot change the rewind size by supplying new metadata after display.
  const residency = new DetailResidency<DetailResource<T>>(
    {
      lookup: (id) => slots.get(id)?.unit,
      load: async (unit, signal) => {
        const entry = slots.get(unit.id);
        if (!entry || entry.unit.recipe !== unit.recipe) throw Error("Retired flight cell");
        peakRunning = Math.max(peakRunning, ++running);
        try {
          const { value, bytes } = await surface.load(entry.cell, signal);
          return { value: { value, bytes }, bytes };
        } finally {
          if (--running <= 1) resume();
        }
      },
      dispose: ({ value }) => {
        surface.dispose(value.value);
      },
      ...(surface.observe && { observe: surface.observe }),
    },
    {
      maxLeases: 2,
      maxRunning: surface.pipeline ? 3 : 1,
      maxReads: flightCellCount,
      maxUnits,
      maxBytes: maxUnits * cellBytes,
    },
  );
  let active: Display<T> | undefined;
  let staged: Leased<T> | undefined;
  let checking: Promise<boolean> | undefined;
  let parked: { display: Display<T>; hidden: T[]; bytes: number } | undefined;
  let turns = 0,
    resumed = 0;
  let epoch = 0;
  let closed = false;
  // Reversing into the currently displayed window must cancel staged work too;
  // a new materializer need not be requested just to supersede a returning job.
  function retire() {
    ++epoch;
    resume();
    staged?.release();
    staged = undefined;
    parked?.display.lease.release();
    parked = undefined;
  }
  // Keep the previous lease only when the inactive tail fits both caps.
  // Overlapping handles are borrowed once, never hidden or charged twice.
  function display(next: Display<T>): boolean {
    const items = Array.from(next.entries.values(), (r) => r.value);
    if (surface.admit && !surface.admit(next.centre, items)) return false;
    const old = active;
    if (old && surface.turnaround) {
      const hidden: T[] = [];
      let bytes = 0;
      for (const [id, resource] of old.entries) {
        if (next.entries.has(id)) continue;
        surface.turnaround.hide(resource.value);
        hidden.push(resource.value);
        bytes += resource.bytes;
      }
      if (hidden.length && hidden.length <= rewindUnits && bytes < rewindBytes) {
        parked = { display: old, hidden, bytes };
      }
    }
    surface.show(next.centre, items);
    active = next;
    if (!parked) old?.lease.release();
    return true;
  }
  function finish(lease: Leased<T>) {
    if (staged === lease) staged = undefined;
    if (active?.lease !== lease) lease.release();
  }
  /** @param target - Bounded signed centre. @returns Current handoff status. Invalid coverage,
   * worker refusal or cancellation leaves a previous window active until explicit close. */
  async function shift(target: SurfaceCell): Promise<"Ready" | "Failed" | "Retired"> {
    if (closed || !surface.current()) {
      retire();
      return "Retired";
    }
    const centre = { x: target.x, z: target.z };
    const plan = planSurfaceDemand(
      { frame, min: { x: -limit, z: -limit }, maxExclusive: { x: limit, z: limit } },
      [centre],
      radius,
      { maxInputs: 1, maxVisits: flightCellCount, maxCells: flightCellCount },
    );
    if (plan.kind !== "Planned" || plan.clippedHalo) return "Failed";
    // Consume the exact prior footprint, or drop it before reserving even
    // one incoming cell. At most two leases coexist, including verification.
    const back = parked?.display.centre;
    const previous = back && back.x === centre.x && back.z === centre.z ? parked : undefined;
    if (previous) parked = undefined;
    retire();
    const ticket = epoch;
    const live = () => ticket === epoch && surface.current();
    // A byte digest cannot be cancelled. Keep its lease charged until the
    // reader settles; a superseding flight may invalidate, but not spend,
    // that reservation before the old verification lets go.
    if (checking) {
      await checking;
      if (!live()) return "Retired";
    }
    if (previous && surface.turnaround) {
      const { lease } = previous.display;
      try {
        checking = surface.turnaround.verify(previous.hidden).catch(() => false);
        const valid = await checking;
        if (!live()) return "Retired";
        if (!valid || !lease.isReady() || !display(previous.display)) return "Failed";
        ++turns;
        resumed += previous.hidden.length;
        return "Ready";
      } finally {
        checking = undefined;
        finish(lease);
      }
    }
    // The fixed 51-slot ceiling fits two wholly disjoint windows plus
    // exactly ONE retired producer. Never open another 25-page reservation
    // behind two outstanding uncooperative receipts. The async owner digest
    // below also lets the scheduler finalize the last surrendered charges.
    if (running > 1) {
      await new Promise<void>((resolve) => {
        waiting = resolve;
      });
      if (!live()) return "Retired";
    }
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
      const next = new Map<DurableId, DetailResource<T>>();
      for (const { unit } of entries) {
        const resource = lease.read(unit);
        if (resource?.value === undefined) return "Failed";
        next.set(unit.id, resource);
      }
      return display({ centre, lease, entries: next }) ? "Ready" : "Failed";
    } finally {
      finish(lease);
    }
  }
  return {
    shift,
    retire,
    stats: () => {
      const stats = residency.stats(),
        visibleUnits = active?.lease.units ?? 0,
        parkedUnits = parked?.hidden.length ?? 0;
      return {
        ...stats,
        peakRunning,
        visibleUnits,
        parkedUnits,
        // A retired non-cooperative provider stays charged here as well.
        pendingUnits: stats.units - visibleUnits - parkedUnits,
        parkedBytes: parked?.bytes ?? 0,
        turns,
        resumed,
      };
    },
    close: () => {
      closed = true;
      ++epoch;
      resume();
      slots.clear();
      active = staged = parked = undefined;
      const done = residency.close();
      return checking ? Promise.all([done, checking]).then(() => {}) : done;
    },
  };
}
