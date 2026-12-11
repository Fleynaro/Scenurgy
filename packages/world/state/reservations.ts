import { planarOverlaps, planarTicks } from "@scenurgy/contracts";
import type { DurableId, PlanarBounds, PlanarTicks } from "@scenurgy/contracts";
import { PersistentIndex } from "../access/index-tree";
import { WorldFault } from "./model";

/** Durable exclusive resource backing one constructive planar obligation. */
export interface PlanarReservation {
  /** Stable reservation identity within the World lineage. */
  readonly id: DurableId;
  /** Stable obligation consuming the resource. One obligation can reserve several footprints. */
  readonly obligation: DurableId;
  /** Live committed owner at the batch's publication barrier. */
  readonly owner: DurableId;
  /** Shared physical plane in which the footprint's XZ coordinates are measured. */
  readonly frame: DurableId;
  /** Exclusive interior of the rectangle; exact boundary contact is allowed. */
  readonly bounds: PlanarBounds;
  /** Checked World revision established by the event batch. */
  readonly verifiedRevision: number;
  /** Exact catalog under which the witness was checked. */
  readonly catalog: string;
  /** SHA-256 address of the host-verified constructive evidence. */
  readonly witness: string;
}

/** Independent host authority to claim one obligation's resources in a plane. */
export interface PlanarReservationGrant {
  /** Obligation that may protect resources. */ readonly obligation: DurableId;
  /** Entity hosting the obligation. */ readonly owner: DurableId;
  /** Exact frame approved by the host. */ readonly frame: DurableId;
  /** Inclusive permitted footprint envelope. */ readonly bounds: PlanarBounds;
}

/** One immutable indexed record, with validated coordinates converted once. */
interface Interval {
  /** Same immutable record as the identity index, retained for bounded frame inspection. */
  readonly reservation: PlanarReservation;
  /** Exact lattice coordinates used for conflict checks only. */ readonly ticks: PlanarTicks;
}

/** Independent frame index with a conservative search margin for long intervals. */
interface Plane {
  /** Reservations keyed by lower X and stable ID. */ readonly intervals: PersistentIndex<Interval>;
  /** Largest interval width in ticks, including any unusually wide footprint. */ readonly widest: bigint;
}

// Safe signed endpoints span at most 17 decimal digits after offsetting them.
const signedOffset = BigInt(Number.MAX_SAFE_INTEGER);
// Preparation can defer a large closure instead of declaring an unchecked
// footprint available. Replay uses the same work bound as admission.
const pairBudget = 4096;
const pageSize = 64;

/** @param tick - Safe signed X or an earlier search anchor. @returns Monotonically ordered key prefix. */
function orderedX(tick: bigint): string {
  return String(tick < -signedOffset ? 0n : tick + signedOffset).padStart(17, "0");
}

/**
 * Path-copy indexes for exact lookup and local conflict checks. Each World
 * snapshot and fork can retain its immutable index without copying records.
 */
export class ReservationIndex {
  /** @param ids - Stable lookup. @param planes - Immutable interval roots by physical frame. */
  private constructor(
    private readonly ids: PersistentIndex<PlanarReservation>,
    private readonly planes: PersistentIndex<Plane>,
  ) {}

  /** @returns Empty reservation projection. */
  public static empty(): ReservationIndex {
    return new ReservationIndex(PersistentIndex.empty(), PersistentIndex.empty());
  }

  /** @param id - Stable reservation ID. @returns Immutable record or undefined. */
  public get(id: DurableId): PlanarReservation | undefined {
    return this.ids.get(id);
  }

  /** @param frame - Authorized coordinate frame. @param limit - Remaining inventory budget.
   * @returns Every exclusive claim in this frame, including claims surviving owner destruction.
   * A single lookahead row prevents a partial survey from being treated as available space. */
  public inFrame(frame: DurableId, limit: number): readonly PlanarReservation[] {
    const rows = this.planes.get(frame)?.intervals.page("", undefined, limit + 1) ?? [];
    if (rows.length > limit) throw new WorldFault("BudgetExceeded", "Reservation survey exceeds budget");
    return Object.freeze(rows.map(([, interval]) => interval.reservation));
  }

  /**
   * Compare a joined batch against existing resources and earlier records in
   * that same batch. Failure discards all new index roots.
   * @param reservations - Detached claims verified against the proposal head.
   * @returns New indexes, sharing untouched branches with the current view.
   */
  public add(reservations: readonly PlanarReservation[]): ReservationIndex {
    if (reservations.length === 0) return this;
    let ids = this.ids;
    let planes = this.planes;
    let visits = 0;
    for (const reservation of reservations) {
      const { id, frame, bounds } = reservation;
      if (ids.get(id) !== undefined)
        throw new WorldFault("InvalidProposal", "Reservation ID already claimed");
      const ticks = planarTicks(bounds, "/reservation/bounds");
      const plane = planes.get(frame);
      if (plane !== undefined) {
        for (const existing of overlappingX(plane, ticks)) {
          if (++visits > pairBudget)
            throw new WorldFault("BudgetExceeded", "Reservation comparison budget exhausted");
          if (planarOverlaps(existing.ticks, ticks))
            throw new WorldFault(
              "ReservationConflict",
              "Exclusive reservation overlaps protected area",
            );
        }
      }
      const width = BigInt(ticks.x1) - BigInt(ticks.x0);
      const intervals = plane?.intervals ?? PersistentIndex.empty<Interval>();
      // The pure reducer can be called directly by a trusted adapter. Detach
      // its input as the journal's wire decoder would, including both tuples.
      const stored = Object.freeze({
        ...reservation,
        bounds: Object.freeze({
          min: Object.freeze([...bounds.min] as const),
          max: Object.freeze([...bounds.max] as const),
        }),
      });
      planes = planes.set(frame, {
        intervals: intervals.set(orderedX(BigInt(ticks.x0)) + "\0" + id, { ticks, reservation: stored }),
        widest: plane !== undefined && plane.widest > width ? plane.widest : width,
      });
      ids = ids.set(id, stored);
    }
    return new ReservationIndex(ids, planes);
  }
}

/**
 * A contender starting at or before `x0 - widest` cannot reach the queried
 * interior. Stop at the first start at or beyond `x1`. Retain the inclusive
 * starting prefix so all entries keyed at the exact threshold are visited.
 * @param plane - Same-frame persistent interval index and maximum width.
 * @param ticks - Query bounds in signed millimetres.
 * @yields Intervals in the conservative overlap window, in key order.
 */
function* overlappingX(plane: Plane, ticks: PlanarTicks): Iterable<Interval> {
  let cursor = orderedX(BigInt(ticks.x0) - plane.widest);
  for (;;) {
    const page = plane.intervals.page("", cursor, pageSize);
    for (const [key, value] of page) {
      if (value.ticks.x0 >= ticks.x1) return;
      cursor = key;
      // Charge conservative visits even when the right edge misses. A wide
      // historical interval can otherwise hide an unbounded prefix scan.
      yield value;
    }
    if (page.length < pageSize) return;
  }
}
