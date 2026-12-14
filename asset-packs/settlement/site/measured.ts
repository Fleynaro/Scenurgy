import { parseLocalId, parseSymbol } from "@scenurgy/contracts";
import type { SpatialBudget } from "@scenurgy/spatial-solver";
import type { StockObservation } from "../builders/site/stock";
import type { SiteBounds } from "../builders/site/stream";
import type { SitePlacement } from "./model";

/** Installed local survey profile. The assessor owns the meaning of its
 * hard length predicate; this link identifies the admissible bodies only. */
export interface SiteMeasuredOperation {
  /** Owned Boolean operation: (entity, length) or (entity, entity, length). */
  readonly operation: string;
  /** Type interface required of the actual selected owner. */
  readonly ownerType: string;
  /** Second required type for an ordered two-body operation. Both entities
   * must resolve to different actual owners in the same surveyed frame. */
  readonly peerType?: string;
}

/** Canonical detached requirement, without a callback, grant or asserted observation. */
export interface SiteMeasuredDemand {
  readonly operation: string;
  readonly role: string;
  readonly peer?: string;
  readonly metres: number;
}

/** Bounds of referenced vertices in one actual emitted detail. Absence of
 * native solid or opaque surfaces is distinct from a zero-width envelope. */
export interface SiteObservedEnvelope {
  readonly visible: SiteBounds;
  readonly solid?: SiteBounds;
  readonly opaque?: SiteBounds;
}
export type SiteObservedGeometry = Readonly<Record<"near" | "far", SiteObservedEnvelope>>;

/** Stable demand paired with local emitted geometry observed at each provider LOD. */
export interface SiteMeasuredTarget extends SiteMeasuredDemand {
  /** Final Boolean witness key reserved to the installed operation owner. */
  readonly key: string;
  /** Complete actual stock envelope in each emitted local frame, excluding approach-only strips. */
  readonly bounds: Readonly<Record<"near" | "far", SiteBounds>>;
  /** Optional ordered pair of real tier envelopes in the shared, centred
   * survey frame, including the actual grade, orientation and joined inset.
   * This is not a sweep or a proof of travel through an overlapping AABB. */
  readonly common?: { readonly owner: SiteObservedGeometry; readonly peer: SiteObservedGeometry };
}
export const siteMeasuredLimit = 64;
/** Combined bounded work for actual vertices, corners and local slot input. */
export const siteMeasurementWork = 200_000;

/** @param demand - Exact normalized declaration. @returns A collision-free job key. */
export function measuredSiteKey({ operation, role, peer, metres }: SiteMeasuredDemand): string {
  return (
    "site-measured/" +
    operation +
    "/" +
    role +
    "/" +
    (peer === undefined ? "" : peer + "/") +
    String(metres)
  );
}

/** @param before - Prior obligations in their published order. @param more - Newly authorized
 * observations rewritten to durable local owner names. @returns Cumulative unique requirements. */
export function mergeSiteMeasurements(
  before: readonly SiteMeasuredDemand[] = [],
  more: readonly SiteMeasuredDemand[] = [],
) {
  return [
    ...new Map([...before, ...more].map((demand) => [measuredSiteKey(demand), demand])).values(),
  ];
}

/** @param value - Wire or independently retained projection. @returns Its bounded structural eligibility,
 * not permission to run. The receiver still checks exact installation and actual owner types. */
export function validSiteMeasurements(value: unknown): value is readonly SiteMeasuredDemand[] {
  if (!Array.isArray(value) || value.length < 1 || value.length > siteMeasuredLimit) return false;
  const entries: readonly unknown[] = value;
  const keys = new Set<string>();
  try {
    for (const entry of entries) {
      if (typeof entry !== "object" || !entry || Array.isArray(entry)) return false;
      const row = entry as Readonly<Record<string, unknown>>;
      const { operation, role, peer, metres } = row;
      const paired = Object.hasOwn(row, "peer");
      if (
        !["operation", "role", "metres"].every((key) => Object.hasOwn(row, key)) ||
        Object.keys(row).length !== (paired ? 4 : 3) ||
        (paired && peer === role) ||
        typeof metres !== "number" ||
        !Number.isFinite(metres) ||
        metres < 0 ||
        metres > 1024
      )
        return false;
      const key = measuredSiteKey({
        operation: parseSymbol(operation, "/site/measurements/operation"),
        role: parseLocalId(role, "/site/measurements/role"),
        ...(paired && { peer: parseLocalId(peer, "/site/measurements/peer") }),
        metres,
      });
      if (keys.has(key)) return false;
      keys.add(key);
    }
  } catch {
    return false;
  }
  return true;
}

class Envelope {
  private readonly min: [number, number, number] = [Infinity, Infinity, Infinity];
  private readonly max: [number, number, number] = [-Infinity, -Infinity, -Infinity];

  /** @param points - Actual indexed corners in this provider's local frame. */
  public add(points: readonly (readonly [number, number, number])[]): void {
    for (const point of points)
      for (const j of [0, 1, 2] as const) {
        this.min[j] = Math.min(this.min[j], point[j]);
        this.max[j] = Math.max(this.max[j], point[j]);
      }
  }

  /** @returns Detached readback only when a real surface was observed. */
  public read(): SiteBounds | undefined {
    if (!Number.isFinite(this.min[0])) return;
    return { min: [...this.min], max: [...this.max] };
  }
}

/** @param wanted - Only the bounded owner roles needing independent measurement.
 * @param downstream - Existing unrelated physical probes, preserved as-is.
 * @param budget - Shared search budget when this is a provisional solve.
 * @returns Bounded observer and checked per-LOD reads. No second build, mesh copy or nominal dimensions. */
export function observeSiteMeasurements(
  wanted: readonly SiteMeasuredDemand[],
  downstream: ((placement: SitePlacement) => StockObservation | undefined) | undefined,
  budget: SpatialBudget | undefined,
) {
  const roles = new Map(
    wanted.map((row) => [row.role, { near: new Envelope(), far: new Envelope() }]),
  );
  let remaining = siteMeasurementWork;
  let exhausted = false;
  function debit(units: number) {
    if (exhausted || remaining < units) {
      exhausted = true;
      return false;
    }
    budget?.spend(units);
    remaining -= units;
    return true;
  }
  return {
    debit,
    /** @param placement - Checked local stock owner currently being reconstructed. @returns Combined leaf observer. */
    observe: (placement: SitePlacement): StockObservation | undefined => {
      const external = downstream?.(placement);
      const role = roles.get(placement.id);
      if (!role) return external;
      const collect: StockObservation = (...args) => {
        external?.(...args);
        const [, points, detail, , approachOnly] = args;
        if (!approachOnly && debit(points.length)) role[detail].add(points);
      };
      if (external?.slotDetail !== undefined)
        Object.defineProperty(collect, "slotDetail", { value: external.slotDetail });
      return collect;
    },
    /** @param role - Exact requested owner. @returns Both fully measured levels or no evidence. */
    read: (role: string): SiteMeasuredTarget["bounds"] | undefined => {
      if (exhausted) return;
      const envelope = roles.get(role);
      const near = envelope?.near.read(),
        far = envelope?.far.read();
      if (near && far) return { near, far };
      return undefined;
    },
    /** @returns Whether the independent observation envelope stopped at its cap. */
    exhausted: () => exhausted,
  };
}
