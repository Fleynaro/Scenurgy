import { canonicalJson, parseLocalId } from "@scenurgy/contracts";
import type { Catalog, DurableId, GenerationDraft, GenerationIR, Vec3 } from "@scenurgy/contracts";
import { GenerationCoordinator } from "@scenurgy/generation";
import type { OperationObservation } from "@scenurgy/telemetry";
import type {
  GenerationCoordinatorOptions,
  GenerationSnapshot,
  PreparedCapabilityOffers,
} from "@scenurgy/generation";
import { goalPlanner, resolveAlternatives } from "@scenurgy/generation/planning";
import type { GoalExpansion } from "@scenurgy/generation/planning";
import { accessGoalIds, accessPolicyIds } from "../../semantics/access-vocabulary";
import { known, LogicalSession, unknown } from "@scenurgy/solver";
import type { EvidenceValue, LogicalResult, OperationEvaluator } from "@scenurgy/solver";
import { surveyColumns, WorldProtocol } from "@scenurgy/world";
import type { PlanarReservation, Proposal, WorldHead, WorldJournal } from "@scenurgy/world";
import { accessEnvironment, accessRoles } from "./observations";
import type { AccessRoles } from "./observations";
import { accessAreaId, accessClaimId, accessContext, accessScope, accessWitness } from "./evidence";
import type { AccessOffer, prepareAccess } from "./evidence";
import { measure, readClaim } from "./materialization";
import type { HeldPassage } from "./materialization";
import { accessAddresses, accessBounds as bounds, membershipLimit } from "./occupancy";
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

/** @param prepared - Complete or partial inspection of the exact eligible providers.
 * @param pinned - The only allowed physical realization was selected by the request or trial.
 * @returns A missing proof is distinct from exhaustively rejecting a pinned provider. */
function noPassage(prepared: PreparedCapabilityOffers<AccessOffer>, pinned: boolean) {
  const { issues } = prepared;
  if (!issues.length && prepared.complete && pinned) return boundedRefusal("RejectedAssignment");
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

/** @param result - Bounded typed check with no usable witness.
 * @returns Only exhaustion is elevated above missing evidence here. A caller
 * independently checking one exact pinned tuple can identify refutation. */
function logicalGap(result: Exclude<LogicalResult, { kind: "Witness" }>) {
  return boundedRefusal(
    result.kind === "Running" ||
      (result.kind === "Unresolved" && result.reasons.some((r) => r.includes("Budget")))
      ? "BudgetExceeded"
      : "IncompleteContext",
  );
}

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
  // supplies facts for a different passage, including neighbors outside this request's footprint.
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
        const survey = surveyColumns(view, accessScope.frame, 100);
        if (survey.kind === "BudgetExceeded") return { entities: [], subjects: [], relations: [] };
        const passages = survey.columns.flatMap(({ claim }) => {
          const r = claim && view.reservation(claim);
          return r && r.obligation === accessClaimId && view.entity(r.owner)?.status === "live"
            ? [r.owner]
            : [];
        });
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
  const genesisTypes = [
    accessPolicyIds.area,
    ...new Set(installation.providers.map((p) => p.outputType)),
  ];
  const planGoals = goalPlanner(metadata, installation.goals, 128, 4096);
  type Branch = {
    readonly domains: readonly [];
    readonly closure: Extract<ReturnType<GoalExpansion>, { kind: "Expanded" }>;
    readonly address: AccessAddress;
    readonly roles: AccessRoles;
  };
  type Proof = {
    readonly proposal: Proposal;
    readonly branch: Branch;
    readonly id: DurableId;
    readonly witness: string;
  };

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
    const survey = surveyColumns(snapshot.view, accessScope.frame, 100);
    if (survey.kind === "BudgetExceeded") return;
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
        survey.columns,
        observe,
      );
      if (!peer) return;
      peers.push(peer);
    }
    const plan = address.retained
      ? (
          await readClaim(
            journal,
            snapshot,
            address.retained,
            roles,
            installation,
            signal,
            survey.columns,
            observe,
          )
        )?.plan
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
  const execution = resolveAlternatives<never, Branch, undefined, Proof>({
    specialist: "settlement:access",
    maxTrials: membershipLimit + 1,
    operation: () => "generation.access.resolve",
    metrics: (branch, alternatives, trials) => ({
      "scenurgy.access.area_alternatives": alternatives.length,
      "scenurgy.access.trials": trials,
      "scenurgy.access.retained_members": branch.address.members.length,
      "scenurgy.access.retained_passage": Number(!!branch.address.retained),
    }),
    expand(ticket, snapshot, delivery) {
      const closure = planGoals(ticket, delivery)(genesisTypes);
      if (closure.kind !== "Expanded") return { branches: [], reason: closure.reason };
      const { ir } = closure,
        roles = accessRoles(ir, metadata);
      if (!roles || !guard(ir.scope)) return { branches: [], reason: "Unsupported" };
      if (ir.constraints.filter((c) => c.strength === "hard").length > maxAccessHardRoots)
        return { branches: [], reason: "BudgetExceeded" };
      if (snapshot.head.parent) return { branches: [], reason: "IncompleteContext" };
      const candidates = accessAddresses(snapshot.view, ir, roles, installation);
      return typeof candidates === "string"
        ? { branches: [], reason: candidates }
        : {
            branches: candidates.alternatives.map((address) => ({
              roles,
              closure,
              address,
              domains: [] as const,
            })),
            reason: candidates.reason,
          };
    },
    grant(branch, ticket) {
      const ir = branch?.closure.ir ?? ticket.ir;
      const active = branch?.address;
      const ids = active ? [...new Set(active.owners.values())] : [];
      return {
        world: head.world,
        timeline: head.timeline,
        continuity: accessContext.continuity,
        genesisTypes: active
          ? [
              ...(active.freshArea ? [accessPolicyIds.area] : []),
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
    begin: () => Promise.resolve({ kind: "Witness", value: undefined }),
    async evaluate({ snapshot, signal, observe, trace }, branch) {
      const { address, closure, roles } = branch,
        { ir } = closure;
      trace?.({
        specialist: "settlement:access",
        phase: "specialist",
        outcome: "considered",
        detail: { retainedPassage: !!address.retained, retainedMembers: address.members.length },
      });
      const prepared = await material(snapshot, ir, roles, address, signal, observe);
      if (!prepared) return boundedRefusal("IncompleteContext");
      const { plan, peers, wet } = prepared;
      if (!plan.prepared.offers.length) return noPassage(plan.prepared, roles.design !== undefined);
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
      if (answer.kind !== "Witness") return logicalGap(answer);
      const accepted = offers.find((o) => o.id === answer.assignment[roles.passage]);
      if (!accepted || answer.assignment[roles.area] !== address.area)
        return boundedRefusal("IncompleteContext");
      const witness = address.retained?.witness ?? (await accessWitness(plan, accepted));
      signal.throwIfAborted();
      return {
        kind: "Witness",
        value: {
          branch,
          id: accepted.id,
          witness,
          proposal: proposal(snapshot, ir.scope, roles, accepted, witness, address),
        },
      };
    },
    verify: async (candidate, { snapshot, signal, observe }, predicted) => {
      const { closure, roles, address } = predicted.branch,
        { ir } = closure;
      if (candidate.before !== snapshot.view || candidate.resultingCatalog !== catalog)
        return false;
      const prepared = await material(snapshot, ir, roles, address, signal, observe, predicted.id);
      if (!prepared) return boundedRefusal("IncompleteContext");
      const { plan, peers, wet } = prepared,
        actual = plan.prepared.offers.find((x) => x.value.id === predicted.id)?.value;
      // A newly unavailable sensor or exhausted dependent measure invalidates the
      // attempted witness, but does not refute the exact author pin or reservation.
      if (!actual) return noPassage(plan.prepared, true);
      if ((await accessWitness(plan, actual)) !== predicted.witness) return false;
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
      if (checked.kind !== "Witness")
        return checked.kind === "Refuted" ? false : logicalGap(checked);
      if (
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
  });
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
  const survey = surveyColumns(view, accessScope.frame, 100);
  if (survey.kind === "BudgetExceeded") return;
  const saved =
    owner === undefined
      ? view.reservation(accessClaimId)
      : survey.columns.flatMap(({ claim }) => {
          const record = claim && view.reservation(claim);
          return record && record.owner === owner && record.obligation === accessClaimId
            ? [record]
            : [];
        })[0];
  if (!saved) return;
  const roles = { area: parseLocalId("area", ""), passage: parseLocalId("passage", "") };
  const result = await readClaim(
    journal,
    snapshot,
    saved,
    roles,
    installation,
    signal,
    survey.columns,
  );
  signal.throwIfAborted();
  const live = journal.head();
  if (
    !result ||
    view !== journal.read() ||
    head.timeline !== live.timeline ||
    head.catalog !== live.catalog ||
    head.revision !== live.revision ||
    head.writerEpoch !== live.writerEpoch
  )
    return;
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
