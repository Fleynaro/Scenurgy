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

/** @param centre - Proposed signed display focus.
 * @returns Whether both complete rings fit the half-open flight domain.
 * Its lowest legal centre is one farther from zero than its highest. */
export function isFlightCentre(centre: SurfaceCell): boolean {
  return [centre.x, centre.z].every((n) => Number.isInteger(n) && n >= minCentre && n <= maxCentre);
}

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
  /** Bound independent decode and presentation work. The surface must not exceed
   * its actual external transfer/worker admission, including during retirement. */
  readonly maxInFlight?: 1 | 2 | 3;
  /** @param centre - Candidate signed origin. @param visible - Complete charged population.
   * @param demand - Fence for this admission only, not for the installed window.
   * @returns Whether synchronous physical handoff succeeded. Reject a retired
   * demand before publishing native state. The candidate stays leased until return. */
  admit?(centre: SurfaceCell, visible: readonly T[], demand: () => boolean): boolean;
  /** Optional one-step rewind, local to this exact World and this flight. A
   * parked item is still charged and not disposed, but no longer observable. */
  readonly turnaround?: {
    /** @param values - Only the old-only or prefetch-only fringe. @param bytes - Its measured
     * charge, with overlap excluded. @returns Whether this consumer can keep that fringe parked. */
    canPark?(values: readonly T[], bytes: number): boolean;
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
interface PinnedCell {
  readonly cell: SurfaceCell;
  readonly unit: DetailUnit;
}
const noCells: ReadonlyMap<DurableId, PinnedCell> = new Map();
const noInputs = Object.freeze([]);
interface Display<T> {
  readonly centre: SurfaceCell;
  readonly lease: Leased<T>;
  readonly entries: ReadonlyMap<DurableId, DetailResource<T>>;
  /** Exact descriptors for this paid footprint only, never retired history. */
  readonly descriptors: ReadonlyMap<DurableId, PinnedCell>;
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
  const parallelism = surface.maxInFlight ?? 1;
  if (!Number.isSafeInteger(cellBytes) || cellBytes < 1 || cellBytes > 3 * 1024 * 1024)
    throw RangeError("Unsupported display block allowance");
  let slots = noCells;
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
      maxRunning: parallelism,
      maxReads: flightCellCount,
      maxUnits,
      maxBytes: maxUnits * cellBytes,
    },
  );
  let active: Display<T> | undefined;
  let staged: Leased<T> | undefined;
  // Reentrant cancellation revokes the permit immediately, but the native stack
  // still borrows these exact shapes until admission and any rollback return.
  let admitting: Leased<T> | undefined;
  let checking: Promise<boolean> | undefined;
  let parked: { display: Display<T>; hidden: T[]; bytes: number; ahead: boolean } | undefined;
  let prediction: { centre: SurfaceCell; prepared: Promise<boolean> } | undefined;
  // Explicit demand owns the digest-to-acquire gap as well as the lease.
  let demand: SurfaceCell | undefined;
  let turns = 0,
    resumed = 0,
    forecasts = 0,
    forecastHits = 0;
  const same = (a: SurfaceCell | undefined, b: SurfaceCell) => a?.x === b.x && a.z === b.z;
  let epoch = 0;
  let closed = false;
  // Reversing into the currently displayed window must cancel staged work too;
  // a new materializer need not be requested just to supersede a returning job.
  function retire() {
    ++epoch;
    prediction = undefined;
    resume();
    const incoming = staged,
      outgoing = parked;
    staged = parked = undefined;
    slots = active?.descriptors ?? noCells;
    if (incoming && incoming !== admitting) incoming.release();
    outgoing?.display.lease.release();
  }
  // A preview must fit exactly the same single inactive lease as a rewind.
  // It starts disabled, whereas displaced visible handles must be withdrawn.
  // Never hide or double-charge any handle shared with the current display.
  function park(candidate: Display<T>, visible: Display<T>, ahead: boolean): boolean {
    if (!surface.turnaround) return false;
    const hidden: T[] = [];
    let bytes = 0;
    for (const [id, resource] of candidate.entries) {
      if (visible.entries.has(id)) continue;
      hidden.push(resource.value);
      bytes += resource.bytes;
    }
    const allowed =
      hidden.length > 0 &&
      hidden.length <= rewindUnits &&
      bytes < rewindBytes &&
      surface.turnaround.canPark?.(hidden, bytes) !== false;
    // Evaluate the retention policy before changing the old presentation.
    // The old-only fringe must still hide on a successful swap if it will
    // be released rather than parked; compatible shared pages stay enabled.
    if (!ahead) for (const value of hidden) surface.turnaround.hide(value);
    if (!allowed) return false;
    parked = { display: candidate, hidden, bytes, ahead };
    return true;
  }
  /** @param next - The staged or independently re-verified retained window.
   * @param live - Fence for this exact demand and captured World scope.
   * @returns Retired if the host withdrew permission during native admission. */
  function display(next: Display<T>, live: () => boolean): "Ready" | "Failed" | "Retired" {
    if (!live() || !next.lease.isReady()) return "Retired";
    const items = Array.from(next.entries.values(), (r) => r.value);
    let admitted = true;
    if (surface.admit) {
      admitting = next.lease;
      try {
        admitted = surface.admit(next.centre, items, () => admitting === next.lease && live());
      } finally {
        admitting = undefined;
      }
    }
    // Admission may synchronously close the view or trigger another demand.
    // Re-check before hiding any supported tile or presenting released handles.
    if (!live() || !next.lease.isReady()) return "Retired";
    if (!admitted) return "Failed";
    const old = active;
    if (old) park(old, next, false);
    surface.show(next.centre, items);
    active = next;
    slots = next.descriptors;
    if (!parked) old?.lease.release();
    return "Ready";
  }
  function finish(lease: Leased<T>) {
    if (staged === lease) {
      staged = undefined;
      slots = active?.descriptors ?? noCells;
    }
    if (active?.lease !== lease && parked?.display.lease !== lease) lease.release();
  }
  async function acquire(
    target: SurfaceCell,
    ahead: boolean,
  ): Promise<"Ready" | "Failed" | "Retired"> {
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
    if (plan.kind !== "Planned" || plan.clippedHalo) {
      // Even a refused explicit demand supersedes a shift already in flight.
      // Parked leases and private hints cannot publish by themselves. A shift
      // waiting on a hint checks its demand identity before acquiring it.
      if (!ahead && !parked && !prediction) retire();
      return "Failed";
    }
    // Consume the exact prior footprint, or drop it before reserving even
    // one incoming cell. At most two leases coexist, including verification.
    const previous = !ahead && same(parked?.display.centre, centre) ? parked : undefined;
    if (previous) parked = undefined;
    retire();
    const ticket = epoch;
    const live = () => !closed && ticket === epoch && surface.current() && ticket === epoch;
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
        if (!valid) return "Failed";
        const status = display(previous.display, live);
        if (status !== "Ready") return status;
        if (previous.ahead) ++forecastHits;
        else {
          ++turns;
          resumed += previous.hidden.length;
        }
        return "Ready";
      } finally {
        checking = undefined;
        finish(lease);
      }
    }
    // The fixed 51-slot ceiling fits two wholly disjoint windows plus
    // exactly ONE retired producer. Never open another 25-page reservation
    // behind two outstanding uncooperative receipts. The Promise.all boundary
    // also lets the scheduler finalize surrendered charges on an all-reused shift.
    if (running > 1) {
      await new Promise<void>((resolve) => {
        waiting = resolve;
      });
      if (!live()) return "Retired";
    }
    // The World/scope recipe and byte allowance never change for this owner.
    // Reuse only already installed, independently paid address descriptors.
    // A failed proposal or unused forecast is not a cache of new authority.
    const retained = active?.lease.isReady() ? active.descriptors : noCells;
    const entries = await Promise.all(
      plan.cells.map(({ x, z }) => {
        const id = parseDurableId(["flight", x, z].join(":"), "/flight/cell");
        const present = retained.get(id);
        if (present) return present;
        return canonicalHash([surfaceGridVersion, owner, frame, recipe, x, z]).then(
          (pin): PinnedCell =>
            Object.freeze({
              cell: Object.freeze({ x, z }),
              unit: Object.freeze({
                id,
                owner,
                frame,
                recipe: pin,
                maxBytes: cellBytes,
                requires: noInputs,
              }),
            }),
        );
      }),
    );
    if (!live()) return "Retired";
    // Replace, never append: no historical cell map, even after kilometres of flying.
    const descriptors = new Map(entries.map((entry) => [entry.unit.id, entry] as const));
    slots = descriptors;
    const request = residency.acquire(
      entries.map(({ unit }) => unit),
      ahead ? "prefetch" : "visible",
    );
    if (request.kind !== "Leased") {
      slots = retained;
      return "Failed";
    }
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
      const candidate = { centre, lease, entries: next, descriptors };
      if (ahead) return active && park(candidate, active, true) ? "Ready" : "Failed";
      return display(candidate, live);
    } finally {
      finish(lease);
    }
  }
  /** @param target - Adjacent signed block about to enter demand.
   * @returns A preparation receipt only. It cannot publish a frame, rebase the
   * camera, bind a body or replace the old supported pose. A missed hint costs
   * at most one ordinary queued window; there is no history or speculative chain. */
  function forecast(target: SurfaceCell): Promise<boolean> | undefined {
    if (
      parallelism < 2 ||
      !surface.turnaround ||
      !active ||
      demand ||
      prediction ||
      checking ||
      staged ||
      running ||
      closed ||
      !surface.current() ||
      same(parked?.display.centre, target) ||
      !isFlightCentre(target) ||
      Math.max(Math.abs(target.x - active.centre.x), Math.abs(target.z - active.centre.z)) !== 1
    )
      return;
    const centre = { x: target.x, z: target.z };
    ++forecasts;
    const prepared = acquire(centre, true).then(
      (result) => result === "Ready",
      () => false,
    );
    prediction = { centre, prepared };
    return prepared;
  }
  /** @param target - Bounded signed centre. @returns Current handoff status. Invalid coverage,
   * worker refusal or cancellation leaves a previous window active until explicit close. */
  async function shift(target: SurfaceCell): Promise<"Ready" | "Failed" | "Retired"> {
    const next = { x: target.x, z: target.z };
    demand = next;
    try {
      const hint = prediction;
      if (hint && same(hint.centre, next)) {
        // Even if input catches up mid-transfer, the finished hidden pages
        // must pass the ordinary hash, authority and synchronous native gates.
        // Oversized tails cannot park; issue a fresh ordinary demand instead.
        await hint.prepared;
        if (hint !== prediction || demand !== next) return "Retired";
      }
      return await acquire(next, false);
    } finally {
      if (demand === next) demand = undefined;
    }
  }
  return {
    shift,
    forecast,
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
        forecasts,
        forecastHits,
      };
    },
    close: () => {
      closed = true;
      prediction = undefined;
      ++epoch;
      resume();
      slots = noCells;
      active = staged = parked = undefined;
      const verification = checking;
      const drain = () => {
        const done = residency.close();
        return verification ? Promise.all([done, verification]).then(() => {}) : done;
      };
      // A synchronous provider teardown runs only after the active native
      // callback returns. Ordinary closes still cancel outstanding work now.
      return admitting ? Promise.resolve().then(drain) : drain();
    },
  };
}
