import { canonicalJson, freezeData, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import type { Cell } from "@scenurgy/settlement-pack";
import {
  discoverySide,
  planRegionalCrossingScope,
  regionalCrossingCapability,
  siteDiscoveryPartition,
  type DiscoveryAnchor,
  type RegionalDiscoveryPolicy,
} from "@scenurgy/settlement-pack/regional-discovery";
import { siteFrame } from "@scenurgy/settlement-pack/specialists/input";
import { record } from "./wire";

export interface CrossingPreviewInput {
  readonly entrance: Cell;
  readonly axis: 0 | 1;
  /** Exact signed station ordinate of a shared sixteen-station region border. */
  readonly cut: number;
  readonly gradePermille?: number;
}

interface ReviewHead {
  readonly timeline: DiscoveryAnchor["world"];
  readonly writerEpoch: number;
  readonly revision: number;
  readonly nextSequence: number;
  readonly commandCursor: number;
}

export const crossingOutputBytes = 3 * 1024 * 1024;
export const crossingBufferLimit = 64;
const maxCoordinate = 2 ** 31 - 32;
const signed = (n: unknown): n is number =>
  typeof n === "number" && Number.isSafeInteger(n) && Math.abs(n) <= maxCoordinate;
const positive = (n: unknown): n is number =>
  typeof n === "number" && Number.isSafeInteger(n) && n >= 1;

/** @param anchor - Exact host-retained terrain context. @param head - Live revision fence.
 * @param input - Explicit requirement, never camera coordinates.
 * @returns The only authority a Standard preview may serialize: two regions, fixed caps. */
export function crossingIntent(
  anchor: DiscoveryAnchor,
  head: ReviewHead,
  input: CrossingPreviewInput,
) {
  const { axis, cut, gradePermille } = input;
  const [x, z] = input.entrance;
  if (
    !signed(x) ||
    !signed(z) ||
    !signed(cut) ||
    !Number.isInteger(cut / discoverySide) ||
    (gradePermille !== undefined &&
      (!Number.isInteger(gradePermille) || gradePermille < 0 || gradePermille > 1000)) ||
    !positive(head.revision) ||
    !positive(head.writerEpoch) ||
    !positive(head.nextSequence) ||
    !positive(head.commandCursor)
  )
    return;
  const edgeRegion = cut / discoverySide;
  const lateral = Math.floor((axis === 0 ? z : x) / discoverySide);
  const adjacent = (along: number): Cell => (axis === 0 ? [along, lateral] : [lateral, along]);
  const min = adjacent(edgeRegion - 1),
    upper = adjacent(edgeRegion);
  const policy: RegionalDiscoveryPolicy = {
    world: anchor.world,
    frame: anchor.frame,
    catalog: anchor.catalog,
    seed: anchor.seed,
    partition: siteDiscoveryPartition,
    capability: regionalCrossingCapability,
    mode: "discover",
    regions: { min, end: [upper[0] + 1, upper[1] + 1] },
    blocked: [],
    maxSamples: 1000,
    maxPages: 3,
    maxBytes: crossingOutputBytes,
  };
  const scope = planRegionalCrossingScope(policy, anchor, regionalCrossingCapability, [min, upper]);
  if (
    scope.kind !== "Scoped" ||
    x < scope.bounds.min[0] ||
    x >= scope.bounds.end[0] ||
    z < scope.bounds.min[1] ||
    z >= scope.bounds.end[1]
  )
    return;
  return {
    scope,
    document: freezeData({
      version: 1 as const,
      // This opcode has no World gateway recipient. An exact review authorizes
      // inspection only, not a resident page, actor, event or writer ticket.
      op: "Application.PreviewRegionalCrossing" as const,
      head: {
        timeline: head.timeline,
        writerEpoch: head.writerEpoch,
        revision: head.revision,
        nextSequence: head.nextSequence,
        commandCursor: head.commandCursor,
      },
      request: {
        entrance: [x, z] as Cell,
        axis,
        cut,
        ...(gradePermille !== undefined && { gradePermille }),
      },
      policy,
    }),
  };
}

export type CrossingIntent = NonNullable<ReturnType<typeof crossingIntent>>;

/** @param raw - Already bounded JSON. @param catalog - Independently linked worker catalog.
 * @returns The recomputed scope. Extra clauses cannot change its budget, audience or anchors. */
export function readCrossingIntent(raw: unknown, catalog: string): CrossingIntent {
  if (!record(raw) || !record(raw.head) || !record(raw.request) || !record(raw.policy))
    throw Error("Malformed crossing review");
  const { head, request, policy } = raw;
  const { entrance, axis, cut, gradePermille } = request;
  if (
    !Array.isArray(entrance) ||
    entrance.length !== 2 ||
    !signed(entrance[0]) ||
    !signed(entrance[1]) ||
    (axis !== 0 && axis !== 1) ||
    !signed(cut) ||
    (gradePermille !== undefined && typeof gradePermille !== "number") ||
    !positive(head.revision) ||
    !positive(head.writerEpoch) ||
    !positive(head.nextSequence) ||
    !positive(head.commandCursor)
  )
    throw Error("Malformed crossing requirement");
  const intent = crossingIntent(
    {
      world: parseDurableId(policy.world, "/policy/world"),
      frame: siteFrame,
      catalog,
      seed: parseWorldSeed(policy.seed),
    },
    {
      timeline: parseDurableId(head.timeline, "/head/timeline"),
      writerEpoch: head.writerEpoch,
      revision: head.revision,
      nextSequence: head.nextSequence,
      commandCursor: head.commandCursor,
    },
    {
      entrance: [entrance[0], entrance[1]],
      axis,
      cut,
      ...(gradePermille !== undefined && { gradePermille }),
    },
  );
  if (!intent || canonicalJson(raw) !== canonicalJson(intent.document))
    throw Error("Foreign crossing scope");
  return intent;
}
