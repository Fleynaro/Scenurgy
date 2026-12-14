import type { Vec3 } from "@scenurgy/contracts";
import { circulationUses, q } from "../../semantics/rules/circulation.rules";
import type { Demand, Edge } from "./demand";
import type { PlacementRecord } from "./placement";
import type { PartSize } from "./parts";
import { joinPorts } from "./joins";

/** Each role stores only its assigned pose, dimensions, outgoing joins and measured digest.
 * Bounded runtime checks precede any use of a recovered record in a geometry algorithm. */
export interface StoredPart {
  readonly demand: Demand;
  readonly at: PlacementRecord;
  readonly size: PartSize;
  readonly outgoing: readonly Edge[];
  readonly geometry: string;
}
const record = (v: unknown): v is Readonly<Record<string, unknown>> =>
  !!v && typeof v === "object" && !Array.isArray(v);
const metric = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const vec = (v: unknown): v is Vec3 => Array.isArray(v) && v.length === 3 && v.every(metric);
const size = (v: unknown, partial: boolean) =>
  record(v) &&
  ["length", "width"].every(
    (k) => (partial && v[k] === undefined) || (metric(v[k]) && v[k] > 0 && v[k] <= 64000),
  );
/** @param value - Opaque construction from the decoded journal recipe. @param role - Receipt-local identity.
 * @returns Original data only after confirming the complete bounded shape used by the reader. */
export function readStored(value: unknown, role?: string): StoredPart | undefined {
  if (
    !record(value) ||
    !size(value.size, false) ||
    !record(value.at) ||
    typeof value.at.role !== "string" ||
    !/^[A-Za-z][A-Za-z0-9_.-]{0,127}$/u.test(value.at.role) ||
    (role !== undefined && value.at.role !== role) ||
    !metric(value.at.x) ||
    !metric(value.at.z)
  )
    return;
  const d = value.demand,
    edges: unknown = value.outgoing;
  if (
    !record(d) ||
    d.role !== value.at.role ||
    !record(d.bounds) ||
    !vec(d.bounds.min) ||
    !vec(d.bounds.max) ||
    !size(d.size, true) ||
    (d.point !== undefined && !vec(d.point)) ||
    !metric(d.setback) ||
    d.setback < 0 ||
    !Array.isArray(d.uses) ||
    d.uses.length > circulationUses.length ||
    !d.uses.every((use: unknown) => circulationUses.some((u) => use === q(u.use)))
  )
    return;
  if (
    !Array.isArray(edges) ||
    edges.length > 128 ||
    !edges.every(
      (e: unknown) =>
        record(e) &&
        e.from === d.role &&
        typeof e.to === "string" &&
        typeof e.kind === "string" &&
        Object.hasOwn(joinPorts, e.kind),
    ) ||
    typeof value.geometry !== "string" ||
    !/^[a-f0-9]{64}$/u.test(value.geometry)
  )
    return;
  return value as unknown as StoredPart;
}
