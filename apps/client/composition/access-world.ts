import { canonicalJson, parseLocalId } from "@scenurgy/contracts";
import type { Catalog, DurableId, GenerationDraft, GenerationIR, Vec3 } from "@scenurgy/contracts";
import { buildFiniteLayoutProposal, GenerationCoordinator } from "@scenurgy/generation";
import type { OperationObservation } from "@scenurgy/telemetry";
import type {
  GenerationCoordinatorOptions,
  GenerationExecution,
  GenerationSnapshot,
} from "@scenurgy/generation";
import { goalPlanner } from "@scenurgy/world-host/planning";
import type { GoalExpansion } from "@scenurgy/world-host/planning";
import { accessGoalIds, accessPolicyIds } from "@scenurgy/settlement-pack";
import { known, LogicalSession, unknown } from "@scenurgy/solver";
import type { EvidenceValue, OperationEvaluator } from "@scenurgy/solver";
import { WorldProtocol } from "@scenurgy/world";
import type {
  Attempt,
  GenerationTicket,
  PlanarReservation,
  WorldHead,
  WorldJournal,
} from "@scenurgy/world";
import { accessEnvironment, accessRoles } from "../semantics/access";
import type { AccessRoles } from "../semantics/access";
import {
  accessAreaId,
  accessClaimId,
  accessContext,
  accessScope,
  accessWitness,
  prepareAccess,
} from "./access-evidence";
import type { AccessOffer } from "./access-evidence";

import { installedAccess, installedGoalAccess } from "./access-catalog";
import type { AccessInstallation } from "./access-catalog";
import type { InstalledLayoutCapability } from "@scenurgy/generation";
export { installedAccess, installedGoalAccess } from "./access-catalog";
/** @param lock - Exact journal catalog. @returns A locally linked edition for validation.
 * An unknown lock is still rejected by the caller's equality guard. */
async function accessForLock(lock: string) {
  const prior = await installedAccess();
  return prior.catalog === lock ? prior : installedGoalAccess();
}
const area = { id: accessAreaId, types: [accessPolicyIds.area] };
const entity = (v: AccessOffer) => ({
  id: v.id,
  types: [v.type],
  design: v.design,
});
const edge = (to: DurableId) => ({ from: accessAreaId, relation: accessPolicyIds.member, to });
const boundedRefusal = (
  reason: "Unsupported" | "IncompleteContext" | "BudgetExceeded" | "RejectedAssignment",
) => ({
  kind: "Unresolved" as const,
  reason,
});
const unknownFact = () => unknown("NoScopedPassageEvidence");
// The two internal hard checks cover joint identity and all scoped catalog rules.
// Keep the solver's existing 64-check input envelope, including those two checks.
const maxAccessHardRoots = 62;

/** Same request shape for every terrain situation. The author declares identities and envelope,
 * never 'dry', 'bridge', or any provider. Hard catalog obligations apply without a local rule list. */
export function accessDraft(head: WorldHead, min: Vec3, max: Vec3): GenerationDraft {
  return {
    schemaVersion: 1,
    op: "World.Generate",
    commandId: "access:generate",
    world: head.world,
    timeline: head.timeline,
    catalog: head.catalog,
    context: accessContext,
    scope: { frame: accessScope.frame, min, max, unit: "m" },
    commit: { extent: "declaredRoles", evidence: "staticGeometry", allowPartial: false },
    entities: [
      { id: "area", type: accessPolicyIds.area, reuse: "new" },
      { id: "passage", type: accessPolicyIds.passage, reuse: "new" },
    ],
    constraints: [],
  };
}

type Scope = GenerationIR["scope"];
const bounds = (scope: Scope) => ({
  min: [scope.min[0], scope.min[2]] as const,
  max: [scope.max[0], scope.max[2]] as const,
});
const guard = (scope: Scope) =>
  scope.frame === accessScope.frame &&
  scope.min[1] === accessScope.min[1] &&
  scope.max[1] === accessScope.max[1];

/** Only the exact certified candidate supports these operation reads. Water predicate is
 * independent survey evidence. Other owners/worlds or incomplete reads are never borrowed. */
function operations(offer: AccessOffer, wet: boolean): ReadonlyMap<string, OperationEvaluator> {
  const isPassage = (v: EvidenceValue | undefined) => v?.kind === "known" && v.value === offer.id;
  const supported =
    (op: string): OperationEvaluator =>
    ([v]) =>
      isPassage(v) && offer.facts.includes(op) ? known(true) : unknownFact();
  return new Map<string, OperationEvaluator>([
    [accessPolicyIds.overWater, ([v]) => (isPassage(v) ? known(wet) : unknownFact())],
    [accessPolicyIds.support, supported(accessPolicyIds.support)],
    [accessPolicyIds.crossing, supported(accessPolicyIds.crossing)],
    [
      accessPolicyIds.member,
      ([u, v]) =>
        u?.kind === "known" && u.value === area.id && isPassage(v) ? known(true) : unknownFact(),
    ],
    [
      accessPolicyIds.within,
      ([v, space]) => {
        if (
          !isPassage(v) ||
          space?.kind !== "known" ||
          typeof space.value !== "object" ||
          !("kind" in space.value) ||
          space.value.kind !== "volume"
        )
          return unknownFact();
        const { min, max } = space.value;
        for (const buffer of [
          offer.physical.mesh.geometry.positions,
          offer.physical.mesh.collision.positions,
        ]) {
          for (let i = 0; i < buffer.length; i++) {
            const x = buffer[i],
              lo = min[i % 3],
              hi = max[i % 3];
            if (x === undefined || lo === undefined || hi === undefined) return unknownFact();
            if (x < lo || x > hi) return known(false);
          }
        }
        return known(true);
      },
    ],
  ]);
}

function measure(
  snapshot: GenerationSnapshot,
  scope: Scope,
  roles: AccessRoles,
  installation: AccessInstallation,
  signal: AbortSignal,
  observe?: (phase: string) => OperationObservation | undefined,
  selected?: DurableId,
) {
  const { head } = snapshot;
  return prepareAccess(
    {
      ...accessContext,
      scope,
      world: head.world,
      timeline: head.timeline,
      catalog: head.catalog,
      revision: head.revision,
      seed: head.seed,
    },
    roles,
    installation,
    signal,
    observe ? (phase) => observe(phase) ?? { finish: () => {} } : undefined,
    selected,
  );
}
function reservation(
  head: WorldHead,
  scope: Scope,
  owner: DurableId,
  witness: string,
): PlanarReservation {
  return {
    id: accessClaimId,
    obligation: accessClaimId,
    owner,
    frame: scope.frame,
    bounds: bounds(scope),
    catalog: head.catalog,
    verifiedRevision: head.revision + 1,
    witness,
  };
}
function proposal(
  head: WorldHead,
  scope: Scope,
  roles: AccessRoles,
  offer: AccessOffer,
  witness: string,
) {
  return buildFiniteLayoutProposal({
    roles: [
      { role: roles.area, entity: area },
      { role: roles.passage, entity: entity(offer) },
    ],
    relations: [edge(offer.id)],
    reservations: [reservation(head, scope, offer.id, witness)],
  });
}

/** Evaluate the actual requested constraints as well as the catalog obligations. F11 calls the
 * same logical protocol with an independently reconstructed singleton domain, never cached facts. */
function evaluateAccess(
  ir: GenerationIR,
  snapshot: GenerationSnapshot,
  roles: AccessRoles,
  metadata: Catalog,
  programs: NonNullable<Awaited<ReturnType<typeof prepareAccess>>>["inferred"]["programs"],
  required: readonly string[],
  overlapsWater: boolean,
  offers: readonly AccessOffer[],
  complete: boolean,
  signal: AbortSignal,
  observe?: (phase: string) => OperationObservation | undefined,
) {
  const composed = new Map<string, OperationEvaluator>();
  const measured = new Map<string, ReadonlyMap<string, OperationEvaluator>>(
    offers.map((offer) => [offer.id, operations(offer, overlapsWater)]),
  );
  // Route-argument position belongs to the typed predicate, not a story. No callback
  // enters another owner's branch. This world has exactly one allowed owner.
  for (const key of [
    accessPolicyIds.overWater,
    accessPolicyIds.support,
    accessPolicyIds.crossing,
    accessPolicyIds.member,
    accessPolicyIds.within,
  ]) {
    composed.set(key, (args) => {
      const target = args[key === accessPolicyIds.member ? 1 : 0];
      if (target?.kind !== "known" || typeof target.value !== "string") return unknownFact();
      return measured.get(target.value)?.get(key)?.(args) ?? unknownFact();
    });
  }
  // A scoped existence claim needs a physically supported offer in this exact
  // survey. The ordered member edge and per-passage rules separately check the
  // selected identity. F11 repeats this query with the selected offer alone.
  const connected =
    required.length > 0 &&
    offers.some((offer) => required.every((predicate) => offer.facts.includes(predicate)));
  composed.set(accessGoalIds.connect, () => (connected ? known(true) : unknownFact()));
  composed.set(accessGoalIds.serve, ([owner]) =>
    connected && owner?.kind === "known" && owner.value === area.id ? known(true) : unknownFact(),
  );
  const run = new LogicalSession(
    ir,
    snapshot.head,
    snapshot.view,
    metadata,
    [
      {
        role: roles.area,
        existing: [],
        existingComplete: true,
        fresh: [area],
        freshComplete: true,
      },
      {
        role: roles.passage,
        existing: [],
        existingComplete: true,
        fresh: offers.map(entity),
        freshComplete: complete,
      },
    ],
    {
      operations: composed,
      catalogRules: programs,
      environment: (bound) => ({ ...accessEnvironment(roles, bound, true), shapes: ir.shapes }),
    },
    {
      maxNodes: 32,
      maxChecks: 300,
      maxConstraints: maxAccessHardRoots + 2,
      maxVariables: 2,
      maxValues: 16,
    },
    512,
    observe ? { instrumentation: { start: (p) => observe(p) ?? { finish: () => {} } } } : {},
  );
  return run.step(512, signal);
}

/** The narrow first open access slice. Existing recorded plans remain on their original catalog;
 * this entry runs the same rule-driven process for dry support or a verified spanning capability. */
export async function accessGeneration(
  journal: WorldJournal,
  options: Pick<GenerationCoordinatorOptions, "observe"> = {},
  configured?: AccessInstallation,
) {
  const { head } = journal.snapshot(),
    installation = configured ?? (await accessForLock(head.catalog)),
    { catalog, metadata } = installation,
    passageIds = installation.providers.map((p) => p.owner);
  if (head.catalog !== catalog)
    throw Error("Access capabilities are not installed at this World catalog");
  const protocol = new WorldProtocol(journal, metadata, {
    generation: {
      world: head.world,
      timeline: head.timeline,
      seed: head.seed,
      catalogId: catalog,
      context: accessContext,
      scope: accessScope,
      allowPartial: false,
    },
    read: {
      world: head.world,
      timeline: head.timeline,
      ...accessContext,
      entities: [area.id, ...passageIds],
      subjects: [],
      relations: [{ owner: area.id, relation: accessPolicyIds.member, direction: "out" }],
    },
    canGenerate: true,
  });
  const predictions = new WeakMap<Attempt, { readonly id: DurableId; readonly witness: string }>();
  const genesisTypes = [
    accessPolicyIds.area,
    ...new Set(installation.providers.map((p) => p.outputType)),
  ];
  const planGoals = goalPlanner(metadata, installation.goals, 128, 4096);
  const attempts = new WeakMap<GenerationTicket, ReturnType<GoalExpansion>>();
  const execution: GenerationExecution = {
    authorize: (ticket, _snapshot, delivery) => {
      const closure = planGoals(ticket, delivery)(genesisTypes);
      attempts.set(ticket, closure);
      const ir = closure.kind === "Expanded" ? closure.ir : ticket.ir;
      return {
        world: head.world,
        timeline: head.timeline,
        continuity: accessContext.continuity,
        genesisTypes,
        subjectGenesis: [],
        destroyIds: [],
        roles: ir.entities.map((r) => r.id),
        relationWrites: passageIds.map(edge),
        planarClaims: passageIds.map((owner) => ({
          owner,
          obligation: accessClaimId,
          frame: ir.scope.frame,
          bounds: bounds(ir.scope),
        })),
      };
    },
    solve: async ({ ticket, snapshot, attempt, signal, observe }) => {
      const closure = attempts.get(ticket);
      if (!closure) return boundedRefusal("IncompleteContext");
      if (closure.kind === "Unresolved") return closure;
      const { ir } = closure,
        roles = accessRoles(ir, metadata);
      if (!roles || !guard(ir.scope)) return boundedRefusal("Unsupported");
      if (ir.constraints.filter((c) => c.strength === "hard").length > maxAccessHardRoots)
        return boundedRefusal("BudgetExceeded");
      // No complete occupied-space inventory has been granted to this first family. Do not
      // silently read or consume protected facts outside the captured fresh survey.
      if (snapshot.head.revision !== 0 || snapshot.head.parent)
        return boundedRefusal("IncompleteContext");
      const plan = await measure(snapshot, ir.scope, roles, installation, signal, observe);
      if (!plan || plan.context.overlapsWater === undefined)
        return boundedRefusal("IncompleteContext");
      if (!plan.prepared.offers.length) {
        const issues = plan.prepared.issues;
        if (!issues.length && roles.design !== undefined)
          return boundedRefusal("RejectedAssignment");
        if (
          issues.some(
            (i) =>
              i.kind === "BudgetExceeded" ||
              (i.kind === "ProviderUnknown" && i.reason === "BudgetExceeded"),
          )
        )
          return boundedRefusal("BudgetExceeded");
        return boundedRefusal(
          issues.some((i) => i.kind === "Unsupported") ? "Unsupported" : "IncompleteContext",
        );
      }
      const { overlapsWater } = plan.context,
        offers = plan.prepared.offers.map((x) => x.value);
      const answer = evaluateAccess(
        ir,
        snapshot,
        roles,
        metadata,
        { ...plan.inferred.programs, constructive: closure },
        plan.inferred.requiredOperations,
        overlapsWater,
        offers,
        plan.prepared.complete,
        signal,
        observe,
      );
      if (answer.kind !== "Witness")
        return boundedRefusal(
          answer.kind === "Running" ||
            (answer.kind === "Unresolved" &&
              answer.reasons.some((reason) => reason.includes("Budget")))
            ? "BudgetExceeded"
            : "IncompleteContext",
        );
      const accepted = offers.find((o) => o.id === answer.assignment[roles.passage]);
      if (!accepted || answer.assignment[roles.area] !== area.id)
        return boundedRefusal("IncompleteContext");
      const witness = await accessWitness(plan, accepted);
      signal.throwIfAborted();
      predictions.set(attempt, { id: accepted.id, witness });
      return {
        kind: "Candidate",
        proposal: proposal(snapshot.head, ir.scope, roles, accepted, witness),
      };
    },
    verify: async (candidate, { snapshot, ticket, attempt, signal, observe }) => {
      const closure = attempts.get(ticket);
      if (closure?.kind !== "Expanded") return false;
      const predicted = predictions.get(attempt),
        { ir } = closure,
        roles = accessRoles(ir, metadata);
      if (
        !predicted ||
        !roles ||
        candidate.before !== snapshot.view ||
        candidate.resultingCatalog !== catalog
      )
        return false;
      const plan = await measure(
        snapshot,
        ir.scope,
        roles,
        installation,
        signal,
        observe,
        predicted.id,
      );
      const actual = plan?.prepared.offers.find((x) => x.value.id === predicted.id)?.value;
      if (
        !plan ||
        !actual ||
        plan.context.overlapsWater === undefined ||
        (await accessWitness(plan, actual)) !== predicted.witness
      )
        return false;
      // Recheck this concrete binding, not a search over different possible alternatives.
      const checked = evaluateAccess(
        ir,
        snapshot,
        roles,
        metadata,
        { ...plan.inferred.programs, constructive: closure },
        plan.inferred.requiredOperations,
        plan.context.overlapsWater,
        [actual],
        false,
        signal,
        observe,
      );
      if (
        checked.kind !== "Witness" ||
        checked.assignment[roles.area] !== area.id ||
        checked.assignment[roles.passage] !== actual.id
      )
        return false;
      signal.throwIfAborted();
      const expected = proposal(snapshot.head, ir.scope, roles, actual, predicted.witness);
      const saved = candidate.after.reservation(accessClaimId);
      return (
        canonicalJson(expected) === canonicalJson(candidate.proposal) &&
        saved?.witness === predicted.witness &&
        candidate.after
          .relations(area.id, accessPolicyIds.member, "out", undefined, 2)
          .some((e) => e.to === actual.id)
      );
    },
  };
  return new GenerationCoordinator(protocol, journal, execution, options);
}

/** Reconstruct the retained exact access result. A different lineage/catalog/seed or mutated
 * association cannot reuse the signed evidence. No World mutation is attempted by this reader. */
export async function restoreAccess(
  journal: WorldJournal,
  signal: AbortSignal,
  configured?: AccessInstallation,
) {
  const snapshot = journal.snapshot(),
    saved = snapshot.view.reservation(accessClaimId),
    { head, view } = snapshot;
  const installation = configured ?? (await accessForLock(head.catalog));
  const { catalog } = installation;
  if (
    !saved ||
    head.parent ||
    head.catalog !== catalog ||
    saved.catalog !== catalog ||
    saved.frame !== accessScope.frame ||
    saved.verifiedRevision !== 1 ||
    // Historical edges and reservations survive deletion. A current spatial projection
    // requires both endpoints to remain live on the World root being rendered.
    view.entity(area.id)?.status !== "live" ||
    view.entity(saved.owner)?.status !== "live" ||
    !view
      .relations(area.id, accessPolicyIds.member, "out", undefined, 2)
      .some((e) => e.to === saved.owner)
  )
    return undefined;
  const scope: Scope = {
    frame: saved.frame,
    min: [saved.bounds.min[0], accessScope.min[1], saved.bounds.min[1]],
    max: [saved.bounds.max[0], accessScope.max[1], saved.bounds.max[1]],
  };
  const roles = { area: parseLocalId("area", ""), passage: parseLocalId("passage", "") };
  const plan = await measure(
    { ...snapshot, head: { ...head, revision: 0 } },
    scope,
    roles,
    installation,
    signal,
    undefined,
    saved.owner,
  );
  const found = plan?.prepared.offers.find((x) => x.value.id === saved.owner)?.value;
  if (
    !plan ||
    !found ||
    view.entity(found.id)?.design !== found.design ||
    !view.entity(found.id)?.types.includes(found.type) ||
    (await accessWitness(plan, found)) !== saved.witness
  )
    return undefined;
  signal.throwIfAborted();
  return {
    revision: saved.verifiedRevision,
    terrain: plan.tile,
    water: plan.water,
    mesh: found.physical.mesh,
    proof: found.physical.proof,
    obligations: plan.inferred.requiredOperations,
    witness: saved.witness,
    design: found.design,
  };
}

/** @param installation - Exact verified metadata and trusted physical operations.
 * @returns Public dispatcher link. Each journal opens its own coordinator under this installation. */
export function accessLayoutCapability(
  installation: AccessInstallation,
): InstalledLayoutCapability {
  return {
    catalog: installation.catalog,
    open: (journal, options) => accessGeneration(journal, options, installation),
  };
}
