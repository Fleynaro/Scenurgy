import { canonicalJson, freezeData, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import type { DurableId } from "@scenurgy/contracts";
import type { Cell } from "@scenurgy/settlement-pack";
import { frontierSide } from "@scenurgy/settlement-pack/frontier";
import {
  discoverySide,
  planRegionalDiscoveryScope,
  regionalSettlementCapability,
  siteDiscoveryPartition,
  type DiscoveryScope,
  type RegionalDiscoveryPolicy,
} from "@scenurgy/settlement-pack/regional-discovery";
import { siteFrame } from "@scenurgy/settlement-pack/specialists/input";
import { record, regionalPageProfile } from "./wire";

/** The exact live read stamp. A Worker only echoes this lifetime; the host
 * must still know whether it is current before and after each handoff. */
interface ReadHead {
  readonly timeline: DurableId;
  readonly writerEpoch: number;
  readonly revision: number;
  readonly nextSequence: number;
  readonly commandCursor: number;
}

const positive = (n: unknown): n is number =>
  typeof n === "number" && Number.isSafeInteger(n) && n >= 1;
const cell = (p: unknown): p is Cell =>
  Array.isArray(p) &&
  p.length === 2 &&
  p.every(
    (n: unknown) => typeof n === "number" && Number.isSafeInteger(n) && Math.abs(n) < 2 ** 28,
  );

/** @param scope - Already verified bounded Director region pair.
 * @param head - Exact current original head.
 * @param at - One signed page address in eight-station units.
 * @returns A detached, canonical page request, not a World command. */
export function regionalPageIntent(scope: DiscoveryScope, head: ReadHead, at: Cell) {
  if (
    !cell(at) ||
    !positive(head.writerEpoch) ||
    !positive(head.revision) ||
    !positive(head.nextSequence) ||
    !positive(head.commandCursor) ||
    scope.maxSamples < discoverySide ** 2 ||
    scope.maxBytes < 8 * 1024
  )
    return;
  // The rectangle is the page's owned half-open stations, not a camera
  // cone. The generating stencil's original read-only halo owns no faces.
  const x = at[0] * frontierSide,
    z = at[1] * frontierSide,
    endX = x + frontierSide,
    endZ = z + frontierSide;
  const { min, end } = scope.bounds;
  if (
    x < min[0] ||
    z < min[1] ||
    endX > end[0] ||
    endZ > end[1] ||
    scope.blocked.some((b) => x < b.end[0] && z < b.end[1] && endX > b.min[0] && endZ > b.min[1])
  )
    return;
  return freezeData({
    version: regionalPageProfile,
    head: {
      timeline: head.timeline,
      writerEpoch: head.writerEpoch,
      revision: head.revision,
      nextSequence: head.nextSequence,
      commandCursor: head.commandCursor,
    },
    scope,
    cell: [at[0] || 0, at[1] || 0] as Cell,
  });
}

export type RegionalPageIntent = NonNullable<ReturnType<typeof regionalPageIntent>>;

/** Rebuild the scoped request on the Worker from bounded canonical data.
 * @param raw - Bounded decoded intent. @param catalog - Realm's installed lock.
 * @returns The canonical request or throws on a widened/foreign envelope. */
export function readRegionalPageIntent(raw: unknown, catalog: string): RegionalPageIntent {
  if (!record(raw) || !record(raw.head) || !record(raw.scope) || !cell(raw.cell))
    throw Error("Malformed regional read scope");
  const { head, scope } = raw;
  if (
    !record(scope.origin) ||
    !record(scope.edge) ||
    !cell(scope.edge.lower) ||
    !cell(scope.edge.upper) ||
    !positive(scope.maxSamples) ||
    !positive(scope.maxPages) ||
    !positive(scope.maxBytes) ||
    !positive(head.writerEpoch) ||
    !positive(head.revision) ||
    !positive(head.nextSequence) ||
    !positive(head.commandCursor)
  )
    throw Error("Malformed regional read scope");
  const anchor = {
    world: parseDurableId(scope.origin.world, "/scope/origin/world"),
    frame: siteFrame,
    catalog,
    seed: parseWorldSeed(scope.origin.seed),
  };
  // The normal region authorizer validates the rectangles, original caps and
  // adjacency before returning the smaller canonical station rectangle.
  const narrowed = planRegionalDiscoveryScope(
    {
      ...anchor,
      partition: siteDiscoveryPartition,
      capability: regionalSettlementCapability,
      mode: "discover",
      regions: scope.regions as RegionalDiscoveryPolicy["regions"],
      blocked: scope.blocked as RegionalDiscoveryPolicy["blocked"],
      maxSamples: scope.maxSamples,
      maxPages: scope.maxPages,
      maxBytes: scope.maxBytes,
    },
    anchor,
    regionalSettlementCapability,
    [scope.edge.lower, scope.edge.upper],
  );
  const intent =
    narrowed.kind === "Scoped" &&
    regionalPageIntent(
      narrowed,
      {
        timeline: parseDurableId(head.timeline, "/head/timeline"),
        writerEpoch: head.writerEpoch,
        revision: head.revision,
        nextSequence: head.nextSequence,
        commandCursor: head.commandCursor,
      },
      raw.cell,
    );
  if (!intent || canonicalJson(intent) !== canonicalJson(raw))
    throw Error("Foreign regional read scope");
  return intent;
}
