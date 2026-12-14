import type { GenerationDecision } from "@scenurgy/generation";
import type { WorldJournal } from "@scenurgy/world";
import type { GeneratedEntity, GenerationEvidence } from "@scenurgy/generation/planning";
import type { ReviewedPlayerRequest } from "../capabilities/contract";

/** One route-local snapshot. The command belongs to the reviewed generation,
 * even if the form has since changed or a retry acquired a different root. */
export interface InspectionRun {
  readonly trace?: readonly GenerationDecision[];
  readonly installation: string;
  readonly title: string;
  readonly phase: "Generating" | "Committed" | "Restored" | "Stopped" | "Cancelled" | "Draft";
  readonly request?: ReviewedPlayerRequest;
  readonly seed: string;
  readonly lock?: string;
  readonly revision?: number;
  readonly evidence?: GenerationEvidence;
  readonly notice?: string;
}

/** @param journal - Successfully displayed player World with one root publication.
 * @param evidence - Optional specialist readback for the same attempt.
 * @param restored - A resumed fork has no admitted command bytes.
 * @returns Detached display data. The general fallback also covers hosts with only
 * direct constraints. A successful predicate or a binding never implies a rule firing. */
export function readEvidence(
  journal: WorldJournal,
  evidence: GenerationEvidence | undefined,
  restored: boolean,
): GenerationEvidence {
  if (evidence) return evidence;
  const world = journal.read();
  const entities: GeneratedEntity[] = [];
  for (const batch of journal.batches(undefined, 1)) {
    for (const [role, owner] of Object.entries(batch.outcome.bindings)) {
      const entity = world.entity(owner),
        asset = world.asset(owner);
      if (entity?.status !== "live") continue;
      entities.push({
        role,
        owner,
        type: entity.types.join(", "),
        ...(asset && { provider: asset.recipe.provider }),
        detail: { entity, asset },
      });
    }
  }
  return { entities, effects: [], partial: restored };
}
