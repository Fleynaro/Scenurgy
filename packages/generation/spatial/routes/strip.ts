import { covers } from "./coverage";
import type { FacePatch } from "./coverage";
import { obstructs } from "./mesh";
import type { Face, WalkBox } from "./mesh";

/** Already decoded triangles from one authoritative frame and one materialization stream.
 * The caller must separately decode the visible and collision streams. They cannot be pooled. */
export interface RouteSurface<K extends string> {
  readonly owner: K;
  readonly patch: FacePatch;
}

export interface RouteStrip<K extends string> {
  readonly support: RouteSurface<K>;
  /** A real oriented step face, when ascending into this strip needs one. */
  readonly riser?: RouteSurface<K>;
  readonly clearance: WalkBox;
}

export type RouteStripRefusal =
  | "BudgetExceeded"
  | "MissingSupport"
  | "MissingRiser"
  | "Obstruction";

/**
 * Prove one walk strip using the actual, already decoded triangles of every affected owner.
 * Named owners can witness only their own bearing and riser. They do not own the free space:
 * even a thin cap from another installed provider is an obstruction. Query bounds (number of
 * strips and owners) belong to the enclosing plan; here the underlying patch solver enforces
 * its own per-patch budget.
 * @param streams - Exactly one kind of materialization in a common frame.
 * @param strip - The requested, not asserted, geometric clearance/support.
 * @returns The first reason the candidate does not establish this strip, or no refusal.
 */
export function inspectRouteStrip<K extends string>(
  streams: ReadonlyMap<K, readonly Face[]>,
  strip: RouteStrip<K>,
): RouteStripRefusal | undefined {
  const support = covers(streams.get(strip.support.owner) ?? [], strip.support.patch);
  if (support !== "Covered") return support === "Budget" ? "BudgetExceeded" : "MissingSupport";
  if (strip.riser) {
    const riser = covers(streams.get(strip.riser.owner) ?? [], strip.riser.patch);
    if (riser !== "Covered") return riser === "Budget" ? "BudgetExceeded" : "MissingRiser";
  }
  for (const faces of streams.values())
    if (faces.some((face) => obstructs(face, strip.clearance))) return "Obstruction";
  return undefined;
}
