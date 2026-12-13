import { freezeData, parseSymbol } from "@scenurgy/contracts";
import type { DurableId, WorldSeed } from "@scenurgy/contracts";
import type { Cell } from "../model";
import type { StationBox } from "./contracts";

/** Future partitions can use the same scope model, not reinterpret this lattice. */
export const siteDiscoveryPartition = "site:sparse-region/v1";
export const discoverySide = 16;

export interface DiscoveryAnchor {
  readonly world: DurableId;
  readonly frame: DurableId;
  readonly catalog: string;
  readonly seed: WorldSeed;
}

/** Host-only policy for a detached provider trial. Not a wire vocabulary, a
 * World writer ticket, or a proof that space outside a grant is empty. */
export interface RegionalDiscoveryPolicy extends DiscoveryAnchor {
  readonly partition: typeof siteDiscoveryPartition;
  readonly capability: string;
  /** Preserve exact authored/committed state; allow bounded search; or deny discovery. */
  readonly mode: "preserve" | "discover" | "forbid";
  /** Authorized half-open coarse region addresses, not detail page indices. */
  readonly regions: StationBox;
  /** Independent protected station boxes. These also narrow a permitted region. */
  readonly blocked: readonly StationBox[];
  readonly maxSamples: number;
  readonly maxPages: number;
  readonly maxBytes: number;
}

export type DiscoveryEdgeInput = readonly [Cell, Cell];

const integer = (n: unknown, limit: number) =>
  typeof n === "number" && Number.isSafeInteger(n) && Math.abs(n) < limit;
const pair = (value: unknown): value is readonly [unknown, unknown] =>
  Array.isArray(value) && value.length === 2;
const position = (p: unknown, limit: number): p is Cell =>
  pair(p) && integer(p[0], limit) && integer(p[1], limit);
const regionLimit = 2 ** 27;
const stationLimit = regionLimit * discoverySide;
function box(value: unknown, limit: number) {
  if (value === null || typeof value !== "object" || !("min" in value) || !("end" in value))
    return false;
  const { min, end } = value;
  return position(min, limit) && position(end, limit) && min[0] < end[0] && min[1] < end[1];
}
const copy = ([x, z]: Cell): Cell => [x || 0, z || 0];
export const includesDiscoveryCell = ({ min, end }: StationBox, [x, z]: Cell) =>
  x >= min[0] && x < end[0] && z >= min[1] && z < end[1];

/** @param input - Two untrusted coarse addresses in either traversal order.
 * @returns The same finite oriented edge used by all discovery readers, if adjacent. */
export function canonicalDiscoveryEdge(input: unknown) {
  if (!pair(input)) return undefined;
  const [a, b] = input;
  if (
    !position(a, regionLimit) ||
    !position(b, regionLimit) ||
    Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) !== 1
  )
    return undefined;
  const axis = a[0] !== b[0] ? 0 : 1;
  const [low, high] = a[axis] < b[axis] ? [a, b] : [b, a];
  return { axis, lower: copy(low), upper: copy(high), cut: high[axis] * discoverySide } as const;
}

function snapshotBox(b: StationBox): StationBox {
  return { min: copy(b.min), end: copy(b.end) };
}

/** @param policy - Trusted host declaration, not a selector obtained from a
 * camera. @param anchor - Independent current journal and frame.
 * @param capability - Actual recipient declared by the provider.
 * @param edge - Two incident regions in either order.
 * @returns A bounded, canonical read contract or a classified scope refusal.
 * No method in this module mints an admitted semantic requirement. */
export function scopeDiscovery(
  policy: RegionalDiscoveryPolicy,
  anchor: DiscoveryAnchor,
  capability: string,
  edge: DiscoveryEdgeInput,
) {
  if (
    policy.world !== anchor.world ||
    policy.frame !== anchor.frame ||
    policy.catalog !== anchor.catalog ||
    policy.seed !== anchor.seed ||
    !Object.is(policy.partition, siteDiscoveryPartition) ||
    policy.capability !== capability ||
    !["preserve", "discover", "forbid"].includes(policy.mode) ||
    !box(policy.regions, regionLimit) ||
    !Array.isArray(policy.blocked) ||
    policy.blocked.length > 16 ||
    !policy.blocked.every((b) => box(b, stationLimit)) ||
    !Number.isSafeInteger(policy.maxSamples) ||
    policy.maxSamples < 1 ||
    policy.maxSamples > 2048 ||
    !Number.isSafeInteger(policy.maxPages) ||
    policy.maxPages < 1 ||
    policy.maxPages > 4 ||
    !Number.isSafeInteger(policy.maxBytes) ||
    policy.maxBytes < 4096 ||
    policy.maxBytes > 3 * 1024 * 1024 ||
    !pair(edge)
  )
    return { kind: "Refused", reason: "Scope" } as const;
  parseSymbol(capability, "/capability");
  const aligned = canonicalDiscoveryEdge(edge);
  if (
    !aligned ||
    !includesDiscoveryCell(policy.regions, aligned.lower) ||
    !includesDiscoveryCell(policy.regions, aligned.upper)
  )
    return { kind: "Refused", reason: "Scope" } as const;
  if (policy.mode !== "discover")
    return {
      kind: "Refused",
      reason: policy.mode === "preserve" ? "Preserved" : "Forbidden",
    } as const;
  const { lower, upper } = aligned;
  const min: Cell = [lower[0] * discoverySide, lower[1] * discoverySide];
  const end: Cell = [(upper[0] + 1) * discoverySide, (upper[1] + 1) * discoverySide];
  // Take only declared fields before async source recovery. No mutable host
  // scope, array ordering, negative zero, or extra selector fields survive.
  const blocked = policy.blocked
    .map(snapshotBox)
    .sort(
      (p, q) =>
        p.min[0] - q.min[0] || p.min[1] - q.min[1] || p.end[0] - q.end[0] || p.end[1] - q.end[1],
    );
  return freezeData({
    kind: "Scoped" as const,
    origin: {
      world: anchor.world,
      frame: anchor.frame,
      catalog: anchor.catalog,
      seed: anchor.seed,
    },
    capability,
    partition: siteDiscoveryPartition,
    edge: aligned,
    bounds: { min, end },
    regions: snapshotBox(policy.regions),
    blocked,
    maxSamples: policy.maxSamples,
    maxPages: policy.maxPages,
    maxBytes: policy.maxBytes,
  });
}

export type DiscoveryScope = Extract<
  ReturnType<typeof scopeDiscovery>,
  { readonly kind: "Scoped" }
>;
