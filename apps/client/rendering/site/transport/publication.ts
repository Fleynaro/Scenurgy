import { sealAssetRecipe, validatePreparedAsset } from "@scenurgy/asset-sdk";
import { canonicalHash, canonicalJson, defaultInputLimits, freezeData } from "@scenurgy/contracts";
import type { DurableId, GenerationIR, LocalId } from "@scenurgy/contracts";
import type { GenerationSnapshot } from "@scenurgy/generation";
import type { GroundedDistrictChoice } from "@scenurgy/settlement-pack/transport/grounded-district";
import { captureRoadChoice } from "@scenurgy/settlement-pack/transport/road-choice";
import {
  projectRoadStock,
  type RoadStockKind,
  type RoadStockMember,
} from "@scenurgy/settlement-pack/transport/road-stock";
import type {
  AssetBinding,
  CheckedProposal,
  CommandIntent,
  ConstraintWitness,
  MutationGrant,
  Proposal,
  WorldEvent,
} from "@scenurgy/world";
import type { RoadSource } from "./source";

/** One persistent topology/reference carrier on the original terrain entity.
 * No mesh, geometry job, signed site stamp or grants are embedded in each member. */
export const roadChoiceAppendix = "roads:InstalledLayout.v1";
const maxMembers = 32;
const sourceLimits = { ...defaultInputLimits, maxBytes: 64 * 1024 };
const hash = (value: string) => /^[0-9a-f]{64}$/u.test(value);

/** Before search, the installed writer allocates all permitted new owners.
 * The finite room for alternatives grants no right to emit them together. */
interface RoadMemberSlot {
  readonly role: LocalId;
  readonly owner: DurableId;
  readonly kind: RoadStockKind;
  readonly provider: RoadStockMember["provider"];
  readonly output: RoadStockMember["outputType"];
}

export interface TransportGrant {
  readonly sourceOwner: DurableId;
  readonly frame: DurableId;
  readonly continuity: DurableId;
  readonly packageDigest: string;
  readonly members: readonly RoadMemberSlot[];
  /** Exact role sets for the finite admissible alternatives. Never union
   * the members of multiple offers or authorize a missing selected arm. */
  readonly assignments: readonly (readonly LocalId[])[];
}

/** Initial data-only bridge from installed transport stock to the standard
 * journal proposal. An independent verifier must still reopen the retained
 * survey, remeasure the fixed choice and compare the entire projected delta. */
export function authorizeTransport(
  fence: TransportGrant,
  { head, view }: GenerationSnapshot,
): MutationGrant | undefined {
  const { sourceOwner, frame, packageDigest, continuity, members, assignments } = fence;
  if (
    view.entity(sourceOwner)?.status !== "live" ||
    !hash(packageDigest) ||
    !members.length ||
    members.length > maxMembers ||
    !assignments.length ||
    assignments.length > 32 ||
    new Set(assignments.map((a) => [...a].sort().join("\0"))).size !== assignments.length ||
    new Set(members.map((r) => r.role)).size !== members.length ||
    new Set(members.map((r) => r.owner)).size !== members.length ||
    members.some((r) => r.owner === sourceOwner || view.entity(r.owner))
  )
    return undefined;
  const byRole = new Map(members.map((m) => [m.role, m]));
  const grants: MutationGrant[] = [];
  for (const assignment of assignments) {
    if (
      !assignment.length ||
      assignment.length > maxMembers ||
      new Set(assignment).size !== assignment.length
    )
      return;
    const rows = assignment.map((role) => byRole.get(role));
    if (rows.some((m) => m === undefined)) return;
    const selected = rows.filter((m) => m !== undefined);
    grants.push({
      world: head.world,
      timeline: head.timeline,
      continuity,
      genesisTypes: [...new Set(selected.map((m) => m.output))],
      subjectGenesis: [],
      destroyIds: [],
      roles: [...assignment],
      constraintWrites: [{ owner: sourceOwner, type: roadChoiceAppendix }],
      assetBindings: selected.map(({ owner, provider }) => ({
        owner,
        provider,
        frame,
        packageDigest,
      })),
    });
  }
  const [primary, ...alternatives] = grants;
  return primary && freezeData(alternatives.length ? { ...primary, alternatives } : primary);
}

type VerifiedChoice = Extract<GroundedDistrictChoice, { kind: "Proposed" }>;

/** Bind exact input intent, retained survey, and all stock pins into one delta.
 * The caller independently resolves source authority and bounded scope both
 * before writer verification and on cold reopen. No glTF or raw native data. */
export async function assembleTransport(
  fence: TransportGrant,
  context: {
    readonly snapshot: GenerationSnapshot;
    readonly intent: CommandIntent;
    readonly ir: GenerationIR;
  },
  source: RoadSource,
  winner: VerifiedChoice,
  signal: AbortSignal,
): Promise<Proposal | undefined> {
  const { snapshot, intent, ir } = context;
  const { head } = snapshot;
  if (
    !authorizeTransport(fence, snapshot) ||
    ir.world !== intent.world ||
    ir.timeline !== intent.timeline ||
    ir.catalog !== intent.catalog ||
    ir.commandId !== intent.commandId ||
    intent.world !== head.world ||
    intent.timeline !== head.timeline ||
    intent.catalog !== head.catalog ||
    (intent.expectedRevision !== undefined && intent.expectedRevision !== head.revision) ||
    source.world !== head.world ||
    source.timeline !== head.timeline ||
    source.catalog !== head.catalog ||
    source.owner !== fence.sourceOwner ||
    source.frame !== fence.frame ||
    winner.value.network.frame !== fence.frame
  )
    return;
  signal.throwIfAborted();
  canonicalJson(ir, sourceLimits);
  const scope = { intent: intent.hash, survey: source.survey };
  const locked = await captureRoadChoice(winner, scope);
  if (!locked) return;
  const stock = await projectRoadStock(winner, scope, locked.digest, signal);
  if (!stock?.length || stock.length > fence.members.length) return;

  // Keep a fixed envelope even if a more permissive alternative later works.
  const allowed = new Map(fence.members.map((m) => [m.owner, m]));
  const bindings: AssetBinding[] = [];
  const roles: [LocalId, DurableId][] = [];
  for (const part of stock) {
    signal.throwIfAborted();
    const slot = allowed.get(part.owner);
    if (
      !slot ||
      slot.kind !== part.kind ||
      slot.output !== part.outputType ||
      slot.provider !== part.provider ||
      part.frame !== fence.frame
    )
      return;
    const recipe = await sealAssetRecipe({
      provider: part.provider,
      outputType: part.outputType,
      catalog: head.catalog,
      packageDigest: fence.packageDigest,
      recipeVersion: 1,
      dependencyFingerprint: intent.hash,
      construction: part.construction,
    });
    validatePreparedAsset(recipe);
    bindings.push({
      schemaVersion: 1,
      owner: part.owner,
      frame: part.frame,
      pose: part.pose,
      recipe,
    });
    roles.push([slot.role, part.owner]);
  }

  const selectedRoles = new Set(roles.map(([role]) => role));
  if (
    !fence.assignments.some(
      (a) => a.length === selectedRoles.size && a.every((role) => selectedRoles.has(role)),
    )
  )
    return;

  // This is the single compact authoritative choice carried by the journal.
  // The reader independently reopens the recorded origin and must verify every member.
  const data = {
    command: ir,
    source: {
      world: source.world,
      timeline: source.sourceTimeline,
      catalog: source.catalog,
      owner: source.owner,
      sourceRevision: source.sourceRevision,
      cell: source.cell,
      port: source.port,
      survey: source.survey,
    },
    layout: locked.record,
    choice: locked.digest,
    members: bindings.map((binding) => ({ owner: binding.owner, recipe: binding.recipe.digest })),
  };
  const events: WorldEvent[] = bindings.map((binding) => ({
    kind: "Entity.Genesis",
    entity: {
      id: binding.owner,
      types: [binding.recipe.outputType ?? ""],
      design: binding.recipe.provider,
    },
  }));
  const appendix: ConstraintWitness = {
    schemaVersion: 1,
    owner: fence.sourceOwner,
    type: roadChoiceAppendix,
    catalog: head.catalog,
    revision: head.revision + 1,
    intent: intent.hash,
    digest: await canonicalHash(data),
    data,
  };
  signal.throwIfAborted();
  events.push({ kind: "Constraint.Append", constraint: appendix });
  for (const binding of bindings) events.push({ kind: "Asset.Bind", binding });
  const proposal = { events, bindings: Object.fromEntries(roles) };
  // Apply default *total* proposal bounds, not only each member's bounds.
  canonicalJson(proposal, defaultInputLimits);
  return freezeData(proposal);
}

/** Cross-check the joined transaction. A fresh survey/planner adapter is
 * trusted installation code; no callback can be submitted through World IR.
 * On reload the same remeasurement is performed against durable receipt data,
 * not this short-lived candidate object. */
export async function verifyTransportProjection(
  candidate: CheckedProposal,
  context: {
    readonly snapshot: GenerationSnapshot;
    readonly intent: CommandIntent;
    readonly ir: GenerationIR;
  },
  fence: TransportGrant,
  source: RoadSource,
  reopen: (wire: string, expectedDigest: string) => Promise<VerifiedChoice | undefined>,
  signal: AbortSignal,
): Promise<boolean> {
  signal.throwIfAborted();
  if (
    candidate.head !== context.snapshot.head ||
    candidate.before !== context.snapshot.view ||
    candidate.resultingCatalog !== context.snapshot.head.catalog
  )
    return false;
  const [event, unexpected] = candidate.proposal.events.filter(
    (e) => e.kind === "Constraint.Append",
  );
  if (
    !event ||
    unexpected ||
    event.constraint.owner !== fence.sourceOwner ||
    event.constraint.type !== roadChoiceAppendix ||
    event.constraint.intent !== context.intent.hash
  )
    return false;
  const { choice, layout } = event.constraint.data;
  if (typeof choice !== "string" || !hash(choice) || !layout || typeof layout !== "object")
    return false;

  // This callback is deliberately fed only compact data. Neither the selected
  // triangle buffers nor candidate post-state claims are supplied to it.
  const measured = await reopen(canonicalJson(layout, defaultInputLimits), choice);
  signal.throwIfAborted();
  if (!measured) return false;
  const verified = await assembleTransport(fence, context, source, measured, signal);
  const appendix = candidate.after.lastConstraint(fence.sourceOwner, roadChoiceAppendix);
  if (
    !verified ||
    !appendix ||
    canonicalJson(candidate.proposal) !== canonicalJson(verified) ||
    canonicalJson(appendix) !== canonicalJson(event.constraint)
  )
    return false;
  for (const e of verified.events) {
    if (e.kind !== "Asset.Bind") continue;
    const asset = candidate.after.asset(e.binding.owner);
    if (
      !asset ||
      candidate.after.entity(e.binding.owner)?.status !== "live" ||
      canonicalJson(asset) !== canonicalJson(e.binding)
    )
      return false;
  }
  // A support group never replaces its original street's asset or authority.
  const old = candidate.before.asset(fence.sourceOwner);
  const retained = candidate.after.asset(fence.sourceOwner);
  return !!old && !!retained && canonicalJson(old) === canonicalJson(retained);
}
