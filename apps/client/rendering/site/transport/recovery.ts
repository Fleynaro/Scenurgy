import { sealAssetRecipe } from "@scenurgy/asset-sdk";
import { canonicalJson } from "@scenurgy/contracts";
import { recoverRoadChoice } from "@scenurgy/settlement-pack/transport/road-choice";
import {
  projectRoadStock,
  type RoadStockMember,
} from "@scenurgy/settlement-pack/transport/road-stock";
import type { RoadRecoveryPorts, readRoadGroup } from "./road-group";
import type { RoadSource } from "./source";

/** Current read of one exact installed group, not a new placement lease.
 * Local mesh arrays are detached, disposable outputs. They are not proofs of
 * continued byte identity and must be checked again at a runtime handoff. */
export interface RecoveredRoadGroup {
  readonly kind: "Ready";
  /** Original terrain survey in this particular host and reader epoch. */
  readonly source: RoadSource;
  /** One freshly built owner per retained, re-sealed World binding. */
  readonly stock: readonly RoadStockMember[];
  /** Digest authenticating the exact selected topology and suppliers. */
  readonly choice: string;
  /** Original group revision and terminal command cursor. */
  readonly revision: number;
  readonly commandCursor: number;
}

type Group = NonNullable<Awaited<ReturnType<typeof readRoadGroup>>>;

/** @param group - Compact, pre-checked World observations.
 * @param ports - Host-linked survey authority. @param source - Real renewed sheets.
 * @param signal - Host operation lifetime. @param check - Exact read fence.
 * @returns The same fixed topology and stock only. The original feet must
 * still fit; neither a cheaper replacement nor a nearby surface can repair it. */
export async function restockRoadGroup(
  group: Group,
  ports: RoadRecoveryPorts,
  source: RoadSource,
  signal: AbortSignal,
  check: () => void,
) {
  const { batch, plan, choice, layout, rows } = group;
  if (source.survey !== group.survey || source.frame !== plan.fence.frame) return;
  const survey = ports.survey(source, plan.demand, signal);
  check();
  if (!survey) return;
  const scope = { intent: batch.outcome.hash, survey: source.survey };
  const measured = await recoverRoadChoice(layout, choice, plan.demand, scope, survey, signal);
  check();
  if (!measured) return;
  const stock = await projectRoadStock(measured, scope, choice, signal);
  check();
  if (!stock || stock.length !== rows.length) return;
  for (const [index, part] of stock.entries()) {
    const row = rows[index];
    if (!row || part.owner !== row.owner || part.frame !== row.frame) return;
    const recipe = await sealAssetRecipe({
      provider: part.provider,
      outputType: part.outputType,
      catalog: batch.catalog,
      packageDigest: plan.fence.packageDigest,
      recipeVersion: 1,
      dependencyFingerprint: batch.outcome.hash,
      construction: part.construction,
    });
    check();
    // The original pose sits OUTSIDE recipe.digest. Rebuilding each measured
    // local body is essential, even for a translation with unchanged hashes.
    if (
      canonicalJson(row) !==
      canonicalJson({
        owner: part.owner,
        frame: part.frame,
        schemaVersion: 1,
        pose: part.pose,
        recipe,
      })
    )
      return;
  }
  return Object.freeze(stock.map((part) => Object.freeze(part)));
}
