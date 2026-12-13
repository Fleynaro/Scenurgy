import { planarOverlaps, planarTicks } from "@scenurgy/contracts";
import type { DurableId, PlanarBounds, PlanarTicks } from "@scenurgy/contracts";
import { PersistentIndex } from "../access/index-tree";
import { WorldFault } from "./model";

/** Minimal indexed XZ extent. Claims and their built uses occupy separate indexes. */
interface PlanarFootprint {
  readonly id: DurableId;
  readonly frame: DurableId;
  readonly bounds: PlanarBounds;
}

/** Durable exclusive resource backing one constructive planar obligation. */
export interface PlanarReservation extends PlanarFootprint {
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

/** A bounded part of a held obligation has acquired its initial physical asset.
 * The old claims remain intact; unbuilt portions and historical uses stay occupied. */
export interface PlanarReservationUse extends PlanarFootprint {
  /** The actual World owner receiving an initial Asset.Bind in this batch. */
  readonly id: DurableId;
  readonly obligation: DurableId;
  /** Exact prior claims covering the offered rectangle, in canonical ID order. */
  readonly claims: readonly DurableId[];
  /** Common witness on the exact prior claims, not proof of physical construction. */
  readonly witness: string;
  /** Checked initial asset recipe, not a substitute for independent geometry verification. */
  readonly recipe: string;
  readonly catalog: string;
  readonly verifiedRevision: number;
}

/** Trusted logical authority is separate from the initial asset binding grant.
 * Publication still requires fresh host-owned physical verification. */
export type PlanarReservationUseGrant = Omit<PlanarReservationUse, "catalog" | "verifiedRevision">;

export const maxUseSources = 16;

/** Verify complete rectangle coverage against already exclusive prior claims.
 * BigInt area is exact on the signed lattice and does not walk individual stations.
 * No source may be incidental; every cited rectangle must contribute.
 * @param target - Checked offered construction column.
 * @param sources - Proven disjoint rectangles already accepted in the prior
 * snapshot or produced by the canonical exclusive lattice-footprint planner.
 * @returns Whether the union of source intersections contains the full rectangle. */
export function coveredByExclusiveClaims(target: PlanarTicks, sources: readonly Pick<PlanarReservation, "bounds">[]): boolean {
  const area = (x0: number, z0: number, x1: number, z1: number) =>
    (BigInt(x1) - BigInt(x0)) * (BigInt(z1) - BigInt(z0));
  let covered = 0n;
  for (const source of sources) {
    const s = planarTicks(source.bounds, "/reservation/use/source");
    const x0 = Math.max(s.x0, target.x0), x1 = Math.min(s.x1, target.x1);
    const z0 = Math.max(s.z0, target.z0), z1 = Math.min(s.z1, target.z1);
    if (x0 >= x1 || z0 >= z1) return false;
    covered += area(x0, z0, x1, z1);
  }
  return covered === area(target.x0, target.z0, target.x1, target.z1);
}

/** One immutable indexed record, with validated coordinates converted once. */
interface Interval<T extends PlanarFootprint> {
  /** Same immutable record as the identity index, retained for bounded frame inspection. */
  readonly footprint: T;
  /** Exact lattice coordinates used for conflict checks only. */ readonly ticks: PlanarTicks;
}

/** Independent frame index with a conservative search margin for long intervals. */
interface Plane<T extends PlanarFootprint> {
  /** Reservations keyed by lower X and stable ID. */ readonly intervals: PersistentIndex<Interval<T>>;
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
export class ReservationIndex<T extends PlanarFootprint> {
  /** @param ids - Stable lookup. @param planes - Immutable interval roots by physical frame. */
  private constructor(
    private readonly ids: PersistentIndex<T>,
    private readonly planes: PersistentIndex<Plane<T>>,
  ) {}

  /** @returns Empty reservation projection. */
  public static empty<T extends PlanarFootprint>(): ReservationIndex<T> {
    return new ReservationIndex(PersistentIndex.empty(), PersistentIndex.empty());
  }

  /** @param id - Stable reservation ID. @returns Immutable record or undefined. */
  public get(id: DurableId): T | undefined {
    return this.ids.get(id);
  }

  /** @param frame - Authorized coordinate frame. @param limit - Remaining inventory budget.
   * @returns Every exclusive claim in this frame, including claims surviving owner destruction.
   * A single lookahead row prevents a partial survey from being treated as available space. */
  public inFrame(frame: DurableId, limit: number): readonly T[] {
    const rows = this.planes.get(frame)?.intervals.page("", undefined, limit + 1) ?? [];
    if (rows.length > limit) throw new WorldFault("BudgetExceeded", "Reservation survey exceeds budget");
    return Object.freeze(rows.map(([, interval]) => interval.footprint));
  }

  /**
   * Compare a joined batch against existing resources and earlier records in
   * that same batch. Failure discards all new index roots.
   * @param reservations - Detached claims verified against the proposal head.
   * @returns New indexes, sharing untouched branches with the current view.
   */
  public add(reservations: readonly T[]): ReservationIndex<T> {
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
      const intervals = plane?.intervals ?? PersistentIndex.empty<Interval<T>>();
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
        intervals: intervals.set(orderedX(BigInt(ticks.x0)) + "\0" + id, { ticks, footprint: stored }),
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
function* overlappingX<T extends PlanarFootprint>(plane: Plane<T>, ticks: PlanarTicks): Iterable<Interval<T>> {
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
