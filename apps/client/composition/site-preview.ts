import { canonicalHash, canonicalJson, freezeData } from "@scenurgy/contracts";
import { siteRoot, type Cell } from "@scenurgy/settlement-pack";
import {
  discoverySide,
  planRegionalCrossingScope,
  regionalCrossingCapability,
  siteDiscoveryPartition,
  type DiscoveryEdgeInput,
  type RegionalDiscoveryPolicy,
  type RegionalCrossingTrial,
} from "@scenurgy/settlement-pack/regional-discovery";
import { siteFrame } from "@scenurgy/settlement-pack/specialists/input";
import type { WorldJournal } from "@scenurgy/world";
import { proposeSiteDiscovery } from "./site-discovery";

export interface CrossingPreviewInput {
  readonly entrance: Cell;
  readonly axis: 0 | 1;
  /** Exact signed station ordinate of a shared sixteen-station region border. */
  readonly cut: number;
  readonly gradePermille?: number;
}

export interface CrossingPreviewReview {
  readonly command: string;
  readonly hash: string;
}

const approvals = new WeakMap<
  CrossingPreviewReview,
  {
    readonly journal: WorldJournal;
    readonly current: () => boolean;
    readonly policy: RegionalDiscoveryPolicy;
    readonly edge: DiscoveryEdgeInput;
    readonly request: CrossingPreviewInput;
  }
>();

/** @param journal - The live displayed World, not constructed from draft text.
 * @param input - Explicit application requirement parsed from editable fields.
 * @param signal - Review lifetime. @returns An immutable, nonwriting review.
 * Region, axis and exact entrance are never inferred from the camera or a bookmark. */
export async function reviewCrossingPreview(
  journal: WorldJournal,
  input: CrossingPreviewInput,
  signal: AbortSignal,
): Promise<CrossingPreviewReview | undefined> {
  signal.throwIfAborted();
  const { axis, cut, gradePermille } = input;
  const [x, z] = input.entrance;
  if (
    ![x, z, cut].every(Number.isSafeInteger) ||
    !Number.isInteger(cut / discoverySide) ||
    ![0, 1].includes(axis) ||
    (gradePermille !== undefined &&
      (!Number.isInteger(gradePermille) || gradePermille < 0 || gradePermille > 1000))
  )
    return;
  const { head, view } = journal.snapshot();
  if (head.revision < 1 || view.byType(siteRoot, undefined, 2).length !== 1) return;
  const current = () => journal.head() === head && journal.read() === view;
  const edgeRegion = cut / discoverySide;
  const lateral = Math.floor((axis === 0 ? z : x) / discoverySide);
  const adjacent = (along: number): Cell => (axis === 0 ? [along, lateral] : [lateral, along]);
  const min = adjacent(edgeRegion - 1);
  const upper = adjacent(edgeRegion);
  const edge = freezeData([min, upper] as const);
  const anchor = { world: head.world, frame: siteFrame, catalog: head.catalog, seed: head.seed };
  const policy: RegionalDiscoveryPolicy = freezeData({
    ...anchor,
    partition: siteDiscoveryPartition,
    capability: regionalCrossingCapability,
    mode: "discover",
    regions: { min, end: [upper[0] + 1, upper[1] + 1] },
    blocked: [],
    maxSamples: 1000,
    maxPages: 3,
    maxBytes: 3 * 1024 * 1024,
  });
  const scoped = planRegionalCrossingScope(policy, anchor, regionalCrossingCapability, edge);
  if (
    scoped.kind !== "Scoped" ||
    x < scoped.bounds.min[0] ||
    x >= scoped.bounds.end[0] ||
    z < scoped.bounds.min[1] ||
    z >= scoped.bounds.end[1]
  )
    return;
  const request = freezeData({
    entrance: [x, z] as const,
    axis,
    cut,
    ...(gradePermille !== undefined && { gradePermille }),
  });
  const data = {
    version: 1,
    // This opcode has no World or Director gateway recipient. Approval can
    // authorize inspection only, even if somebody pastes these exact bytes.
    op: "Application.PreviewRegionalCrossing",
    revision: head.revision,
    request,
    policy,
  };
  const result = Object.freeze({ command: canonicalJson(data), hash: await canonicalHash(data) });
  signal.throwIfAborted();
  if (!current()) return;
  approvals.set(result, { journal, current, policy, edge, request });
  return result;
}

/** @param journal - Same displayed root or fork which issued the review.
 * @param review - Exact original approval object, never copied text or hash.
 * @returns The live snapshot fence used independently by planning and frame presentation. */
export function crossingPreviewCurrent(journal: WorldJournal, review: CrossingPreviewReview) {
  const proof = approvals.get(review);
  return proof?.journal === journal && proof.current();
}

/** @param journal - The displayed snapshot owner. @param review - Exact
 * application approval. @param signal - Preview lifetime. @returns A
 * detached candidate or a scoped refusal. Nothing submits an event. */
export async function prepareCrossingPreview(
  journal: WorldJournal,
  review: CrossingPreviewReview,
  signal: AbortSignal,
): Promise<RegionalCrossingTrial> {
  const proof = approvals.get(review);
  if (proof?.journal !== journal || !proof.current()) return { kind: "Refused", reason: "Stale" };
  const result = await proposeSiteDiscovery(
    journal,
    proof.policy,
    proof.edge,
    proof.request,
    signal,
  );
  return proof.current() ? result : { kind: "Refused", reason: "Stale" };
}
