import { canonicalHash, canonicalJson } from "@scenurgy/contracts";
import type { AssetRecipeRecord } from "@scenurgy/asset-sdk";
import { siteRoot } from "@scenurgy/settlement-pack";
import type { RegionalCrossingTrial } from "@scenurgy/settlement-pack/regional-discovery";
import { siteFrame } from "@scenurgy/settlement-pack/specialists/input";
import type { WorldJournal } from "@scenurgy/world";
import {
  crossingIntent,
  type CrossingIntent,
  type CrossingPreviewInput,
} from "../compute/site/crossing-intent";
export type { CrossingPreviewInput } from "../compute/site/crossing-intent";

export interface CrossingPreviewReview {
  readonly command: string;
  readonly hash: string;
}

/** A review can only borrow computation against its exact current source. */
export type ComputeCrossingPreview = (
  intent: CrossingIntent,
  hash: string,
  recipe: AssetRecipeRecord,
  signal: AbortSignal,
  current: () => boolean,
) => Promise<RegionalCrossingTrial>;

const approvals = new WeakMap<
  CrossingPreviewReview,
  {
    readonly journal: WorldJournal;
    readonly current: () => boolean;
    readonly intent: CrossingIntent;
    readonly recipe: AssetRecipeRecord;
  }
>();

/** @param journal - Live displayed World, not constructed from draft text.
 * @param input - Explicit application requirement parsed from editable fields.
 * @param signal - Review lifetime. @returns An immutable nonwriting approval to inspect only.
 * Region, axis and exact entrance are never inferred from the camera or a bookmark. */
export async function reviewCrossingPreview(
  journal: WorldJournal,
  input: CrossingPreviewInput,
  signal: AbortSignal,
): Promise<CrossingPreviewReview | undefined> {
  signal.throwIfAborted();
  const { head, view } = journal.snapshot();
  const ground = view.byType(siteRoot, undefined, 2),
    { assets, reservations } = view.occupancy(siteFrame, 100),
    [carrier] = assets;
  // This exact live frame, not an empty result guessed from a distant page,
  // grants inspection of its original terrain recipe. No World history crosses the wire.
  if (
    !carrier ||
    ground.length !== 1 ||
    carrier.owner !== ground[0]?.id ||
    assets.length !== 1 ||
    reservations.length
  )
    return;
  const current = () => journal.head() === head && journal.read() === view;
  const approval = crossingIntent(
    { world: head.world, frame: siteFrame, catalog: head.catalog, seed: head.seed },
    head,
    input,
  );
  if (!approval) return;
  const result = Object.freeze({
    command: canonicalJson(approval.document),
    hash: await canonicalHash(approval.document),
  });
  signal.throwIfAborted();
  if (!current()) return;
  approvals.set(result, { journal, current, intent: approval, recipe: carrier.recipe });
  return result;
}

/** @param journal - Same displayed root or fork which issued the review.
 * @param review - Exact original approval object, never copied text or hash.
 * @returns Live snapshot fence used independently by planning and presentation. */
export function crossingPreviewCurrent(journal: WorldJournal, review: CrossingPreviewReview) {
  const proof = approvals.get(review);
  return proof?.journal === journal && proof.current();
}

/** @param journal - Displayed snapshot owner. @param review - Exact review.
 * @param signal - Preview lifetime. @param compute - Existing viewport's scheduled worker loan.
 * @returns Detached candidate or refusal. Nothing submits an event. */
export async function prepareCrossingPreview(
  journal: WorldJournal,
  review: CrossingPreviewReview,
  signal: AbortSignal,
  compute: ComputeCrossingPreview,
): Promise<RegionalCrossingTrial> {
  signal.throwIfAborted();
  const proof = approvals.get(review);
  if (proof?.journal !== journal || !proof.current()) return { kind: "Refused", reason: "Stale" };
  const result = await compute(proof.intent, review.hash, proof.recipe, signal, proof.current);
  signal.throwIfAborted();
  return proof.current() ? result : { kind: "Refused", reason: "Stale" };
}
