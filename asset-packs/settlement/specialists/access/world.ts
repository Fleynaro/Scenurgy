import { canonicalJson, parseLocalId } from "@scenurgy/contracts";
import type { Catalog, DurableId, GenerationDraft, GenerationIR, Vec3 } from "@scenurgy/contracts";
import { GenerationCoordinator } from "@scenurgy/generation";
import type { OperationObservation } from "@scenurgy/telemetry";
import type {
  GenerationCoordinatorOptions,
  GenerationExecution,
  GenerationSnapshot,
} from "@scenurgy/generation";
import { goalPlanner } from "@scenurgy/generation/planning";
import type { GoalExpansion } from "@scenurgy/generation/planning";
import { accessGoalIds, accessPolicyIds } from "../../semantics/access-vocabulary";
import { known, LogicalSession, unknown } from "@scenurgy/solver";
import type { EvidenceValue, OperationEvaluator } from "@scenurgy/solver";
import { WorldProtocol } from "@scenurgy/world";
import type {
  Attempt,
  GenerationTicket,
  PlanarReservation,
  Proposal,
  WorldHead,
  WorldJournal,
} from "@scenurgy/world";
import { accessEnvironment, accessRoles } from "./observations";
import type { AccessRoles } from "./observations";
import {
  accessAreaId,
  accessClaimId,
  accessContext,
  accessScope,
  accessWitness,
  prepareAccess,
} from "./evidence";
import type { AccessOffer } from "./evidence";
import { accessAddress, accessBounds as bounds, membershipLimit } from "./occupancy";
import type { AccessAddress } from "./occupancy";

import { installedAccess, installedGoalAccess } from "./catalog";
import type { AccessInstallation } from "./catalog";
import type { InstalledLayoutCapability } from "@scenurgy/generation";
export { installedAccess, installedGoalAccess } from "./catalog";
/** @param lock - Exact journal catalog. @returns A locally linked edition for validation.
 * An unknown lock is still rejected by the caller's equality guard. */
async function accessForLock(lock: string) {
  const prior = await installedAccess();
  return prior.catalog === lock ? prior : installedGoalAccess();
}
const areaEntity = (id: DurableId) => ({ id, types: [accessPolicyIds.area] });
const entity = (v: AccessOffer) => ({
  id: v.id,
  types: [v.type],
  design: v.design,
});
const edge = (from: DurableId, to: DurableId) => ({ from, relation: accessPolicyIds.member, to });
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
const guard = (scope: Scope) =>
  scope.frame === accessScope.frame &&
  scope.min[1] === accessScope.min[1] &&
  scope.max[1] === accessScope.max[1];

/** Only the exact certified candidate supports these operation reads. Water predicate is
 * independent survey evidence. Other owners/worlds or incomplete reads are never borrowed. */
function operations(
  offer: AccessOffer,
  wet: boolean,
  area: DurableId,
): ReadonlyMap<string, OperationEvaluator> {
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
        u?.kind === "known" && u.value === area && isPassage(v) ? known(true) : unknownFact(),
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
  owners?: ReadonlyMap<DurableId, DurableId>,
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
    owners,
  );
}
function reservation(
  head: WorldHead,
  scope: Scope,
  owner: DurableId,
  witness: string,
  id: DurableId,
): PlanarReservation {
  return {
    id,
    obligation: accessClaimId,
    owner,
    frame: scope.frame,
    bounds: bounds(scope),
    catalog: head.catalog,
    verifiedRevision: head.revision + 1,
    witness,
  };
}
/** @param snapshot - Preparation base. @param scope - Proven envelope. @param roles - Caller
 * names. @param offer - Independently measured passage. @param witness - Sealed physical
 * proof. @param address - Exact branch identities. @returns Only missing writes in historic
 * genesis, membership, reservation order. Reuse never issues a second claim for the same deck. */
function proposal(
  snapshot: GenerationSnapshot,
  scope: Scope,
  roles: AccessRoles,
  offer: AccessOffer,
  witness: string,
  address: AccessAddress,
): Proposal {
  const events: Array<Proposal["events"][number]> = [];
  if (!snapshot.view.entity(address.area))
    events.push({ kind: "Entity.Genesis", entity: areaEntity(address.area) });
  if (!address.retained) events.push({ kind: "Entity.Genesis", entity: entity(offer) });
  if (!address.members.some((member) => member.owner === offer.id))
    events.push({ kind: "Relation.Add", edge: edge(address.area, offer.id) });
  if (!address.retained)
    events.push({
      kind: "Reservation.Claim",
      reservation: reservation(snapshot.head, scope, offer.id, witness, address.claim),
    });
  return { bindings: { [roles.area]: address.area, [roles.passage]: offer.id }, events };
}

type AccessPlan = NonNullable<Awaited<ReturnType<typeof measure>>>;
/** Original proof and measured native geometry at the exact creation coordinates. */
interface HeldPassage {
  readonly offer: AccessOffer;
  readonly wet: boolean;
  readonly plan: AccessPlan;
}

/** @param journal - Authoritative history. @param snapshot - Captured revision.
 * @param held - Exact claim at this revision. @param roles - Scoped logical bindings.
 * @param installation - Trusted producer editions. @param signal - Cancellation fence.
 * @param observe - Optional diagnostics. @returns Proven live passage. The original revision,
 * timeline, design, member edge and measured mesh must all agree before a historical offer is used. */
async function readClaim(
  journal: WorldJournal,
  snapshot: GenerationSnapshot,
  held: PlanarReservation,
  roles: AccessRoles,
  installation: AccessInstallation,
  signal: AbortSignal,
  observe?: (phase: string) => OperationObservation | undefined,
): Promise<HeldPassage | undefined> {
  const { view, head } = snapshot;
  const origin = journal.batchAtRevision(held.verifiedRevision),
    actor = view.entity(held.owner);
  if (
    !origin ||
    origin.catalog !== installation.catalog ||
    held.catalog !== origin.catalog ||
    held.frame !== accessScope.frame ||
    held.obligation !== accessClaimId ||
    actor?.status !== "live" ||
    !origin.events.some(
      (e) => e.kind === "Reservation.Claim" && canonicalJson(e.reservation) === canonicalJson(held),
    ) ||
    !origin.events.some((e) => e.kind === "Entity.Genesis" && e.entity.id === held.owner) ||
    !origin.events.some(
      (e) =>
        e.kind === "Relation.Add" &&
        e.edge.relation === accessPolicyIds.member &&
        e.edge.to === held.owner,
    )
  )
    return;
  const memberships = view.relations(
    held.owner,
    accessPolicyIds.member,
    "in",
    undefined,
    membershipLimit + 1,
  );
  if (
    memberships.length > membershipLimit ||
    !memberships.some(
      (r) =>
        view.entity(r.from)?.status === "live" &&
        view.entity(r.from)?.types.includes(accessPolicyIds.area),
    )
  )
    return;
  const ownerMap = new Map(
    installation.providers
      .filter((p) => p.design === actor.design)
      .map((p) => [p.owner, held.owner]),
  );
  const scope: Scope = {
    frame: held.frame,
    min: [held.bounds.min[0], accessScope.min[1], held.bounds.min[1]],
    max: [held.bounds.max[0], accessScope.max[1], held.bounds.max[1]],
  };
  const plan = await measure(
    { view, head: { ...head, timeline: origin.timeline, revision: origin.priorRevision } },
    scope,
    roles,
    installation,
    signal,
    observe,
    held.owner,
    ownerMap,
  );
  const offer = plan?.prepared.offers.find((r) => r.value.id === held.owner)?.value;
  if (
    plan &&
    offer &&
    actor.types.length === 1 &&
    actor.types[0] === offer.type &&
    plan.context.overlapsWater !== undefined &&
    (await accessWitness(plan, offer)) === held.witness
  )
    return { plan, offer, wet: plan.context.overlapsWater };
  return undefined;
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
  address: AccessAddress,
  peers: readonly HeldPassage[],
  signal: AbortSignal,
  observe?: (phase: string) => OperationObservation | undefined,
) {
  const composed = new Map<string, OperationEvaluator>();
  const measured = new Map<string, ReadonlyMap<string, OperationEvaluator>>([
    ...peers.map(({ offer, wet }) => [offer.id, operations(offer, wet, address.area)] as const),
    ...offers.map((offer) => [offer.id, operations(offer, overlapsWater, address.area)] as const),
  ]);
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
    connected && owner?.kind === "known" && owner.value === address.area
      ? known(true)
      : unknownFact(),
  );
  const run = new LogicalSession(
    ir,
    snapshot.head,
    snapshot.view,
    metadata,
    [
      {
        role: roles.area,
        existing: snapshot.view.entity(address.area) ? [address.area] : [],
        existingComplete: true,
        fresh: snapshot.view.entity(address.area) ? [] : [areaEntity(address.area)],
        freshComplete: true,
      },
      {
        role: roles.passage,
        existing: address.retained ? offers.map((offer) => offer.id) : [],
        existingComplete: true,
        fresh: address.retained ? [] : offers.map(entity),
        freshComplete: complete,
      },
    ],
    {
      operations: composed,
      catalogRules: programs,
      environment: (bound) => ({
        ...accessEnvironment(
          roles,
          bound,
          true,
          peers.map((v) => v.offer.id),
        ),
        shapes: ir.shapes,
      }),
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
  const protocol = new WorldProtocol(
    journal,
    metadata,
    {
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
        entities: [accessAreaId, ...passageIds],
        subjects: [],
        relations: [{ owner: accessAreaId, relation: accessPolicyIds.member, direction: "out" }],
      },
      canGenerate: true,
    },
    undefined,
    {
      readVisibility: ({ view }) => {
        const areas = view.byType(accessPolicyIds.area, undefined, membershipLimit + 1);
        if (areas.length > membershipLimit) return { entities: [], subjects: [], relations: [] };
        const accepted = areas.filter((r) => r.status === "live").map((r) => r.id);
        const passages = view
          .occupancy(accessScope.frame, 100)
          .reservations.filter(
            (r) => r.obligation === accessClaimId && view.entity(r.owner)?.status === "live",
          )
          .map((r) => r.owner);
        return {
          entities: [accessAreaId, ...passageIds, ...accepted, ...passages],
          subjects: [],
          relations: [...new Set([accessAreaId, ...accepted])].map((owner) => ({
            owner,
            relation: accessPolicyIds.member,
            direction: "out" as const,
          })),
        };
      },
    },
  );
  const predictions = new WeakMap<Attempt, { readonly id: DurableId; readonly witness: string }>();
  const genesisTypes = [
    accessPolicyIds.area,
    ...new Set(installation.providers.map((p) => p.outputType)),
  ];
  const planGoals = goalPlanner(metadata, installation.goals, 128, 4096);
  const attempts = new WeakMap<GenerationTicket, ReturnType<GoalExpansion>>();
  const addresses = new WeakMap<GenerationTicket, ReturnType<typeof accessAddress>>();

  // Independently reproduce every existing member used by a scoped "every passage" rule,
  // with its own wet/dry observation. A sibling outside the new envelope can still be an
  // existing member but can never donate its width, crossing capability or proposed identity.
  const material = async (
    snapshot: GenerationSnapshot,
    ir: GenerationIR,
    roles: AccessRoles,
    address: AccessAddress,
    signal: AbortSignal,
    observe?: (phase: string) => OperationObservation | undefined,
    selected?: DurableId,
  ) => {
    const peers: HeldPassage[] = [];
    const generic = { area: roles.area, passage: roles.passage };
    for (const claim of address.members) {
      if (claim.id === address.retained?.id) continue;
      const peer = await readClaim(
        journal,
        snapshot,
        claim,
        generic,
        installation,
        signal,
        observe,
      );
      if (!peer) return;
      peers.push(peer);
    }
    const plan = address.retained
      ? (await readClaim(journal, snapshot, address.retained, roles, installation, signal, observe))
          ?.plan
      : await measure(
          snapshot,
          ir.scope,
          roles,
          installation,
          signal,
          observe,
          selected,
          address.owners,
        );
    return plan && plan.context.overlapsWater !== undefined
      ? { plan, peers, wet: plan.context.overlapsWater }
      : undefined;
  };
  const execution: GenerationExecution = {
    specialist: "settlement:access",
    authorize: (ticket, snapshot, delivery) => {
      const closure = planGoals(ticket, delivery)(genesisTypes);
      attempts.set(ticket, closure);
      const ir = closure.kind === "Expanded" ? closure.ir : ticket.ir;
      const roles = accessRoles(ir, metadata);
      const address =
        roles && guard(ir.scope)
          ? accessAddress(snapshot.view, ir, roles, installation)
          : "IncompleteContext";
      addresses.set(ticket, address);
      const active = typeof address === "object" ? address : undefined;
      const ids = active ? [...new Set(active.owners.values())] : [];
      return {
        world: head.world,
        timeline: head.timeline,
        continuity: accessContext.continuity,
        genesisTypes: active
          ? [
              ...(!snapshot.view.entity(active.area) ? [accessPolicyIds.area] : []),
              ...(!active.retained ? installation.providers.map((p) => p.outputType) : []),
            ]
          : [],
        subjectGenesis: [],
        destroyIds: [],
        roles: ir.entities.map((r) => r.id),
        relationWrites: active ? ids.map((id) => edge(active.area, id)) : [],
        planarClaims:
          active && !active.retained
            ? ids.map((owner) => ({
                owner,
                obligation: accessClaimId,
                frame: ir.scope.frame,
                bounds: bounds(ir.scope),
              }))
            : [],
      };
    },
    solve: async ({ ticket, snapshot, attempt, signal, observe, trace }) => {
      const closure = attempts.get(ticket);
      if (!closure) return boundedRefusal("IncompleteContext");
      if (closure.kind === "Unresolved") return closure;
      const { ir } = closure,
        roles = accessRoles(ir, metadata);
      if (!roles || !guard(ir.scope)) return boundedRefusal("Unsupported");
      if (ir.constraints.filter((c) => c.strength === "hard").length > maxAccessHardRoots)
        return boundedRefusal("BudgetExceeded");
      if (snapshot.head.parent) return boundedRefusal("IncompleteContext");
      const address = addresses.get(ticket);
      if (!address || typeof address === "string")
        return boundedRefusal(address ?? "IncompleteContext");
      trace?.({
        specialist: "settlement:access",
        phase: "specialist",
        outcome: "considered",
        detail: { retainedPassage: !!address.retained, retainedMembers: address.members.length },
      });
      const prepared = await material(snapshot, ir, roles, address, signal, observe);
      if (!prepared) return boundedRefusal("IncompleteContext");
      const { plan, peers, wet } = prepared;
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
      const offers = plan.prepared.offers.map((x) => x.value);
      const answer = evaluateAccess(
        ir,
        snapshot,
        roles,
        metadata,
        { ...plan.inferred.programs, constructive: closure },
        plan.inferred.requiredOperations,
        wet,
        offers,
        plan.prepared.complete,
        address,
        peers,
        signal,
        observe,
      );
      if (answer.kind !== "Witness")
        return boundedRefusal(
          answer.kind === "Running" ||
            (answer.kind === "Unresolved" && answer.reasons.some((r) => r.includes("Budget")))
            ? "BudgetExceeded"
            : "IncompleteContext",
        );
      const accepted = offers.find((o) => o.id === answer.assignment[roles.passage]);
      if (!accepted || answer.assignment[roles.area] !== address.area)
        return boundedRefusal("IncompleteContext");
      const witness = address.retained?.witness ?? (await accessWitness(plan, accepted));
      signal.throwIfAborted();
      predictions.set(attempt, { id: accepted.id, witness });
      return {
        kind: "Candidate",
        proposal: proposal(snapshot, ir.scope, roles, accepted, witness, address),
      };
    },
    verify: async (candidate, { snapshot, ticket, attempt, signal, observe }) => {
      const closure = attempts.get(ticket),
        predicted = predictions.get(attempt),
        address = addresses.get(ticket);
      if (
        closure?.kind !== "Expanded" ||
        !address ||
        typeof address === "string" ||
        !predicted ||
        candidate.before !== snapshot.view ||
        candidate.resultingCatalog !== catalog
      )
        return false;
      const { ir } = closure,
        roles = accessRoles(ir, metadata);
      if (!roles) return false;
      const prepared = await material(snapshot, ir, roles, address, signal, observe, predicted.id);
      if (!prepared) return false;
      const { plan, peers, wet } = prepared,
        actual = plan.prepared.offers.find((x) => x.value.id === predicted.id)?.value;
      if (!actual || (await accessWitness(plan, actual)) !== predicted.witness) return false;
      const checked = evaluateAccess(
        ir,
        snapshot,
        roles,
        metadata,
        { ...plan.inferred.programs, constructive: closure },
        plan.inferred.requiredOperations,
        wet,
        [actual],
        false,
        address,
        peers,
        signal,
        observe,
      );
      if (
        checked.kind !== "Witness" ||
        checked.assignment[roles.area] !== address.area ||
        checked.assignment[roles.passage] !== actual.id
      )
        return false;
      const expected = proposal(snapshot, ir.scope, roles, actual, predicted.witness, address);
      const after = candidate.after,
        saved = after.reservation(address.claim);
      signal.throwIfAborted();
      return (
        canonicalJson(expected) === canonicalJson(candidate.proposal) &&
        (!address.retained || saved === address.retained) &&
        saved?.witness === predicted.witness &&
        (!snapshot.view.entity(address.area) ||
          after.entity(address.area) === snapshot.view.entity(address.area)) &&
        (!address.retained || after.entity(actual.id) === snapshot.view.entity(actual.id)) &&
        (expected.events.length > 0 || after === candidate.before) &&
        after
          .relations(address.area, accessPolicyIds.member, "out", undefined, membershipLimit + 1)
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
  owner?: DurableId,
) {
  const snapshot = journal.snapshot(),
    { head, view } = snapshot;
  const installation = configured ?? (await accessForLock(head.catalog));
  if (head.catalog !== installation.catalog) return;
  const saved =
    owner === undefined
      ? view.reservation(accessClaimId)
      : view
          .occupancy(accessScope.frame, 100)
          .reservations.find(
            (claim) => claim.owner === owner && claim.obligation === accessClaimId,
          );
  if (!saved) return;
  const roles = { area: parseLocalId("area", ""), passage: parseLocalId("passage", "") };
  const result = await readClaim(journal, snapshot, saved, roles, installation, signal);
  signal.throwIfAborted();
  if (!result || view !== journal.read() || head.writerEpoch !== journal.head().writerEpoch) return;
  const { plan, offer } = result;
  return {
    revision: saved.verifiedRevision,
    owner: offer.id,
    terrain: plan.tile,
    water: plan.water,
    mesh: offer.physical.mesh,
    proof: offer.physical.proof,
    obligations: plan.inferred.requiredOperations,
    witness: saved.witness,
    design: offer.design,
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
