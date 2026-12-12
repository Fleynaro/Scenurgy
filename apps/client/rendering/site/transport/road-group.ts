import { hashAssetRecipe } from "@scenurgy/asset-sdk";
import {
  canonicalHash,
  canonicalJson,
  defaultInputLimits,
  freezeData,
  parseDurableId,
} from "@scenurgy/contracts";
import type { DurableId, GenerationIR } from "@scenurgy/contracts";
import type { GenerationSnapshot } from "@scenurgy/generation";
import { siteContext, siteFrame } from "@scenurgy/settlement-pack/specialists";
import type { AssetBinding, CommandIntent, EventBatch, WorldJournal } from "@scenurgy/world";
import type { LayeredRoadPlan, LayeredRoadPorts } from "./execute";
import { roadChoiceAppendix } from "./publication";

/** Address of one exact publication in an integrity-checked journal. Neither
 * the desired owner list nor the geometry comes from this data selector. */
export interface RoadGroupScope {
  readonly world: DurableId;
  /** The current reader's timeline, not a restamp of a parent receipt. */
  readonly timeline: DurableId;
  readonly catalog: string;
  /** Existing terrain subject to which the writer appended this evidence. */
  readonly owner: DurableId;
  /** Road decision, not the earlier terrain's sourceRevision. */
  readonly revision: number;
  /** Original terminal receipt (cancellations can advance this independently). */
  readonly commandCursor: number;
}

/** A replay projector consumes an already published, normalized instruction.
 * It does not impersonate a pending GenerationTicket or rewind the live view. */
export interface RoadRecoveryPorts extends Pick<LayeredRoadPorts, "site" | "survey"> {
  /** @param origin - Original typed instruction and immutable journal coordinates.
   * @param current - Checked current root, possibly on a continuation timeline.
   * @returns Re-derived scope, permissions and requirements, never adjusted
   * to fit the saved winning members. No historical pre-state is implied. */
  project(
    origin: {
      readonly ir: GenerationIR;
      readonly intent: CommandIntent;
      readonly priorRevision: number;
    },
    current: GenerationSnapshot,
  ): LayeredRoadPlan | undefined;
}

const same = (a: unknown, b: unknown) => canonicalJson(a) === canonicalJson(b);
const hash = (v: unknown): v is string => typeof v === "string" && /^[a-f0-9]{64}$/u.test(v);
const record = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const limits = { ...defaultInputLimits, maxBytes: 64 * 1024 };
// Match the detached choice ceiling even before invoking its stricter decoder.
const choiceLimits = { ...defaultInputLimits, maxBytes: 96 * 1024 };

/** @param journal - Current host. @param selected - Exact independent receipt and event coordinates.
 * @param current - Captured before any yield. @returns The original publication only
 * if both indices belong to this reader's actual history, including the ancestor's
 * exact prefix. A local receipt on a fork must lie strictly after that prefix. */
function publication(
  journal: WorldJournal,
  selected: RoadGroupScope,
  { head }: GenerationSnapshot,
) {
  const { world, timeline, catalog, revision, commandCursor } = selected;
  if (
    world !== head.world ||
    timeline !== head.timeline ||
    catalog !== head.catalog ||
    !Number.isSafeInteger(revision) ||
    revision < 2 ||
    revision > head.revision ||
    !Number.isSafeInteger(commandCursor) ||
    commandCursor < revision ||
    commandCursor > head.commandCursor
  )
    return;
  const batch = journal.batchAtRevision(revision);
  if (
    !batch ||
    batch.catalog !== catalog ||
    batch.world !== world ||
    batch.revision !== revision ||
    batch.priorRevision + 1 !== revision ||
    batch.nextSequence !== batch.firstSequence + batch.events.length
  )
    return;
  const { commandId } = batch.outcome;
  const local = batch.timeline === timeline;
  const receipt = local
    ? journal.receipt(commandId)
    : journal.inheritedReceipt(batch.timeline, commandId);
  const prefix = local ? head : head.parent;
  if (
    !prefix ||
    prefix.revision < revision ||
    prefix.commandCursor < commandCursor ||
    prefix.nextSequence < batch.nextSequence ||
    (local &&
      head.parent &&
      (head.parent.revision >= revision ||
        head.parent.commandCursor >= commandCursor ||
        head.parent.nextSequence > batch.firstSequence)) ||
    receipt?.kind !== "Committed" ||
    receipt.world !== world ||
    receipt.timeline !== batch.timeline ||
    receipt.catalog !== catalog ||
    receipt.writerEpoch !== batch.writerEpoch ||
    receipt.cursor !== commandCursor ||
    !receipt.admission ||
    !same(receipt.admission, { schemaVersion: 1, normalizerVersion: 1 }) ||
    receipt.firstSequence !== batch.firstSequence ||
    receipt.outcome !== batch.outcome ||
    journal.commandReceipts(commandCursor - 1, 1)[0] !== receipt
  )
    return;
  return batch;
}

/** @param command - Data whose complete canonical hash must also equal the
 * admitted v1 receipt. @param batch - Immutable issuing action. @param current -
 * Context still installed. @returns Header consistency for that normalized IR;
 * this is NOT a decoder accepting new input. The trusted projector owns its
 * supported operators and must reject any unsupported terms or permissions. */
function matches(
  command: unknown,
  batch: EventBatch,
  current: GenerationSnapshot,
): command is GenerationIR {
  return (
    record(command) &&
    command.schemaVersion === 1 &&
    command.op === "World.Generate" &&
    command.world === batch.world &&
    command.timeline === batch.timeline &&
    command.catalog === batch.catalog &&
    command.commandId === batch.outcome.commandId &&
    command.effectiveSeed === current.head.seed &&
    (command.expectedRevision === undefined || command.expectedRevision === batch.priorRevision) &&
    record(command.scope) &&
    command.scope.frame === siteFrame &&
    same(command.context, siteContext) &&
    record(command.commit) &&
    Array.isArray(command.constraints) &&
    Array.isArray(command.entities) &&
    Array.isArray(command.rules) &&
    Array.isArray(command.overrides) &&
    record(command.shapes)
  );
}

/** @param journal - Current host. @param current - Captured after-state.
 * @param plan - Trusted assignment domains, including unselected alternatives.
 * @param batch - Exact birth batch. @param choice - Sole shared layout digest.
 * @param members - Ordered owner pins from the original appendix.
 * @param check - Retire the read between individual SDK rehashes.
 * @returns Only a complete live assignment in writer order. No caller permits
 * a subset, and no merely historical/tombstoned binding supplies a body. */
async function bindings(
  journal: WorldJournal,
  current: GenerationSnapshot,
  plan: LayeredRoadPlan,
  batch: EventBatch,
  choice: string,
  members: unknown,
  check: () => void,
) {
  const { fence } = plan;
  const roles = Object.keys(batch.outcome.bindings);
  if (
    !Array.isArray(members) ||
    members.length !== roles.length ||
    batch.events.length !== 2 * members.length + 1 ||
    fence.members.length > 32 ||
    fence.assignments.length > 32 ||
    new Set(fence.members.map((s) => s.role)).size !== fence.members.length ||
    new Set(fence.members.map((s) => s.owner)).size !== fence.members.length ||
    !fence.assignments.some(
      (a) =>
        a.length === roles.length &&
        new Set(a).size === roles.length &&
        a.every((role) => roles.includes(role)),
    )
  )
    return;
  const rows: AssetBinding[] = [];
  for (let i = 0; i < members.length; i++) {
    const birth = batch.events[i],
      event = batch.events[members.length + 1 + i];
    if (birth?.kind !== "Entity.Genesis" || event?.kind !== "Asset.Bind") return;
    const binding = event.binding;
    const { owner, recipe } = binding;
    const slot = fence.members.find((s) => s.owner === owner);
    const { digest, ...unsealed } = recipe;
    const body = recipe.construction;
    const stock = "roadStock" in body ? body.roadStock : undefined;
    if (
      !slot ||
      owner === fence.sourceOwner ||
      batch.outcome.bindings[slot.role] !== owner ||
      !same(birth.entity, { id: owner, types: [slot.output], design: slot.provider }) ||
      journal.birthBatch(owner) !== batch ||
      current.view.asset(owner) !== binding ||
      current.view.entity(owner)?.status !== "live" ||
      binding.frame !== fence.frame ||
      !same(binding.pose.rotation, [0, 0, 0, 1]) ||
      recipe.catalog !== batch.catalog ||
      recipe.recipeVersion !== 1 ||
      recipe.packageDigest !== fence.packageDigest ||
      recipe.provider !== slot.provider ||
      recipe.outputType !== slot.output ||
      recipe.dependencyFingerprint !== batch.outcome.hash ||
      !record(stock) ||
      stock.version !== 1 ||
      stock.choice !== choice ||
      stock.member !== owner ||
      stock.kind !== slot.kind ||
      !hash(stock.partDigest) ||
      !same(members[i], { owner, recipe: digest }) ||
      (await hashAssetRecipe(unsealed)) !== digest
    )
      return;
    check();
    rows.push(binding);
  }
  return rows;
}

/** @param journal - Integrity-checked host. @param ports - Trusted installed edition.
 * @param selector - Address only. @param current - Current immutable view/fence.
 * @param check - Reject cancellation or a changed writer while validating pins.
 * @returns Bounded proof for one page. No mesh is opened here. The complete
 * current occupancy is independently checked again at the source gate. */
export async function readRoadGroup(
  journal: WorldJournal,
  ports: RoadRecoveryPorts,
  selector: RoadGroupScope,
  current: GenerationSnapshot,
  check: () => void,
) {
  const { site } = ports,
    { owner, commandCursor } = selector;
  if (!site.layeredRoads || site.metadata.lock !== current.head.catalog) return;
  const batch = publication(journal, selector, current);
  if (!batch) return;
  const n = (batch.events.length - 1) / 2;
  const append = batch.events[n];
  if (!Number.isInteger(n) || n < 1 || n > 32 || append?.kind !== "Constraint.Append") return;
  // Match the writer's total ceiling first, not 32 independent recipe limits.
  canonicalJson({ events: batch.events, bindings: batch.outcome.bindings }, defaultInputLimits);
  const pin = append.constraint;
  const { command, source, layout, choice, members } = pin.data;
  if (
    pin.owner !== owner ||
    pin.type !== roadChoiceAppendix ||
    pin.catalog !== batch.catalog ||
    pin.intent !== batch.outcome.hash ||
    pin.revision !== batch.revision ||
    Object.keys(pin.data).length !== 5 ||
    !hash(choice) ||
    !record(source) ||
    !hash(source.survey) ||
    !record(layout) ||
    !same(layout.scope, { intent: pin.intent, survey: source.survey }) ||
    !matches(command, batch, current) ||
    (await canonicalHash(command, limits)) !== pin.intent ||
    (await canonicalHash(pin.data)) !== pin.digest ||
    (await canonicalHash(layout, choiceLimits)) !== choice
  )
    return;
  check();
  const intent: CommandIntent = {
    world: batch.world,
    timeline: batch.timeline,
    catalog: batch.catalog,
    commandId: batch.outcome.commandId,
    hash: pin.intent,
    ...(command.expectedRevision === undefined
      ? {}
      : { expectedRevision: command.expectedRevision }),
  };
  const projected = ports.project(
    { ir: command, intent, priorRevision: batch.priorRevision },
    current,
  );
  if (!projected) return;
  const plan = freezeData(structuredClone(projected));
  const { fence, demand, source: address } = plan;
  const birth = journal.birthBatch(owner);
  if (
    !birth ||
    birth.revision > batch.priorRevision ||
    address.sourceRevision !== birth.revision ||
    address.owner !== owner ||
    address.world !== batch.world ||
    address.catalog !== batch.catalog ||
    address.timeline !== current.head.timeline ||
    !same(source, { ...address, timeline: birth.timeline, survey: source.survey }) ||
    fence.sourceOwner !== owner ||
    fence.packageDigest !== site.metadata.packPin("roads")?.digest ||
    fence.continuity !== command.context.continuity ||
    demand.frame !== fence.frame ||
    fence.frame !== parseDurableId(["road-page", ...address.cell].join(":"), "")
  )
    return;
  const rows = await bindings(journal, current, plan, batch, choice, members, check);
  if (!rows) return;
  return {
    batch,
    rows,
    plan,
    commandCursor,
    choice,
    layout: canonicalJson(layout),
    survey: source.survey,
  };
}
