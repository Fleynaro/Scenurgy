import { canonicalHash, canonicalJson, parseDurableId } from "@scenurgy/contracts";
import type { DurableId } from "@scenurgy/contracts";
import type { GenerationSnapshot } from "@scenurgy/generation";
import type { WorldJournal } from "@scenurgy/world";
import type { SiteInstallation } from "../../specialists/site/installation";
import { frame } from "./catalog";
import {
  digest,
  fixedGradeReader,
  liftRoles,
  liftStockPin,
  literalLiftMembers,
  witnessForGrade,
} from "./lift-catalog";
import type { LiteralLiftRole, LiteralLiftSelection } from "./lift-catalog";
import { exactRecordedPlan, type FixedGradePlan } from "./replay-plan";

interface LiftBase {
  readonly selection: LiteralLiftSelection;
  readonly roles: readonly LiteralLiftRole[];
  /** Compound origin, wedge and landing recipe pins from the immediately prior batch. */
  readonly prefix: string;
  /** Complete grounded, directed and independently remeasured stock choice. */
  readonly choice: string;
}

export type LiftRecord = LiftBase &
  ({ readonly version: 1 } | { readonly version: 2; readonly replay: FixedGradePlan });

const object = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Validate the only exception to the literal reader's exclusive three-owner frame.
 * All extras must actually originate in one exact, immediately following retained batch.
 * This derives the prior membership from authenticated additions, not a caller whitelist.
 * Later semantic operations are outside this bounded prefix edition. */
export async function readLiftAppend(
  journal: WorldJournal,
  snapshot: GenerationSnapshot,
  kit: SiteInstallation,
  owner: DurableId,
) {
  const { head, view } = snapshot;
  const envelope = view.lastConstraint(owner, witnessForGrade(kit));
  const origin = journal.birthBatch(owner);
  const pin = liftStockPin(kit);
  if (
    !pin ||
    head.catalog !== kit.metadata.lock ||
    !origin ||
    !envelope ||
    envelope.revision !== head.revision ||
    envelope.revision !== origin.revision + 1 ||
    envelope.catalog !== head.catalog ||
    !digest(envelope.intent) ||
    envelope.owner !== owner ||
    view.entity(owner)?.status !== "live"
  )
    return;
  const batch = journal.batchAtRevision(envelope.revision);
  if (
    !batch ||
    batch.priorRevision !== origin.revision ||
    batch.catalog !== head.catalog ||
    batch.world !== head.world ||
    batch.outcome.hash !== envelope.intent
  )
    return;
  const receipt =
    batch.timeline === head.timeline
      ? journal.receipt(batch.outcome.commandId)
      : journal.inheritedReceipt(batch.timeline, batch.outcome.commandId);
  if (
    receipt?.kind !== "Committed" ||
    !receipt.admission ||
    receipt.world !== head.world ||
    receipt.catalog !== head.catalog ||
    receipt.cursor > head.commandCursor ||
    receipt.firstSequence !== batch.firstSequence ||
    canonicalJson(receipt.outcome) !== canonicalJson(batch.outcome)
  )
    return;

  const raw = envelope.data;
  const { version, selection, roles, prefix, choice } = raw;
  const fixed = fixedGradeReader(kit);
  const replay = fixed && exactRecordedPlan(raw.replay);
  if (
    Object.keys(raw).length !== (fixed ? 6 : 5) ||
    (fixed ? version !== 2 || !replay : version !== 1) ||
    !digest(prefix) ||
    !digest(choice) ||
    !object(selection) ||
    Object.keys(selection).length !== 3
  )
    return;
  const { wedge, review, gradePermille } = selection;
  const approved = liftRoles(roles);
  if (
    !approved ||
    canonicalJson(approved) !== canonicalJson(roles) ||
    typeof wedge !== "string" ||
    parseDurableId(wedge, "/gradejoin/wedge") !== owner ||
    typeof review !== "string" ||
    !review.trim() ||
    review.length > 96 ||
    typeof gradePermille !== "number" ||
    !Number.isSafeInteger(gradePermille) ||
    gradePermille < 1 ||
    gradePermille > 1000
  )
    return;
  if (envelope.digest !== (await canonicalHash(raw))) return;
  const slots = literalLiftMembers(envelope.intent, approved);
  if (batch.events.length !== 2 * slots.length + 1) return;
  const append = batch.events[slots.length];
  if (
    append?.kind !== "Constraint.Append" ||
    canonicalJson(append.constraint) !== canonicalJson(envelope)
  )
    return;
  const expected = Object.fromEntries(slots.map(({ role, owner: id }) => [role, id]));
  if (canonicalJson(batch.outcome.bindings) !== canonicalJson(expected)) return;
  for (const [i, spec] of slots.entries()) {
    const g = batch.events[i];
    const b = batch.events[slots.length + 1 + i];
    const retained = view.asset(spec.owner);
    if (
      !g ||
      g.kind !== "Entity.Genesis" ||
      g.entity.id !== spec.owner ||
      canonicalJson(g.entity.types) !== canonicalJson([spec.type]) ||
      g.entity.design !== spec.provider ||
      !b ||
      b.kind !== "Asset.Bind" ||
      !retained ||
      b.binding.owner !== spec.owner ||
      retained.frame !== frame ||
      retained.recipe.provider !== spec.provider ||
      retained.recipe.outputType !== spec.type ||
      retained.recipe.catalog !== head.catalog ||
      retained.recipe.packageDigest !== pin.digest ||
      retained.recipe.dependencyFingerprint !== envelope.intent ||
      journal.birthBatch(spec.owner) !== batch ||
      view.entity(spec.owner)?.status !== "live" ||
      canonicalJson(b.binding) !== canonicalJson(retained)
    )
      return;
  }
  if (journal.head() !== head || journal.read() !== view) return;
  const shared = {
    selection: { wedge: owner, review, gradePermille },
    roles: approved,
    prefix,
    choice,
  };
  const record: LiftRecord = replay ? { ...shared, version: 2, replay } : { ...shared, version: 1 };
  return { record, batch, slots, envelope, snapshot };
}

export type LiftAppend = NonNullable<Awaited<ReturnType<typeof readLiftAppend>>>;
