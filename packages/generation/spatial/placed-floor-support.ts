import { placedFloorSupportQuery, validatePreparedAsset } from "@scenurgy/asset-sdk";
import type {
  AssetOperation,
  PlacedFloorEvidence,
  PlacedFloorSource,
  ProviderControl,
  ProviderInput,
  ProviderRead,
} from "@scenurgy/asset-sdk";
import {
  canonicalHash,
  canonicalJson,
  freezeData,
  type Catalog,
  type CatalogScope,
  type DurableId,
  type LocalId,
  type QualifiedSymbol,
  type Vec2,
} from "@scenurgy/contracts";
import {
  WorldJournal,
  type AssetBinding,
  type CheckedProposal,
  type RelationRecord,
  type WorldEvent,
} from "@scenurgy/world";
import type { GenerationSnapshot, GenerationUnresolved } from "../execution/coordinator";
import type { FramedEvidenceScope } from "./framed-planar-evidence";
import { measureStaticPlacement } from "./static-placement";

/** A trusted host may narrow an existing geometric plane, never change its datum. */
export interface PlacedFloorDemand {
  /** The single provisional or retained consumer identity authorized by the host. */
  readonly recipient: DurableId;
  /** Expected authorized source, rejoined to the actual live binding before issue. */
  readonly source: PlacedFloorSource;
  /** Exact authorized dependency volume in the same frame. Only its XZ rectangle is support. */
  readonly scope: FramedEvidenceScope;
}

type Job = Pick<
  ProviderInput<unknown>,
  "catalog" | "seed" | "token" | "feature" | "frame" | "scope" | "reads"
>;

/** Projection of one manifest-resolved operation. Never take this declaration from a recipe. */
export interface PlacedFloorReader {
  /** Selected installed operation identity. */
  readonly provider: QualifiedSymbol;
  /** Exact concrete output, not merely an eligible abstract type. */
  readonly outputType: QualifiedSymbol;
  /** Read contracts taken from the operation’s verified manifest. */
  readonly planReads: readonly string[];
}

/** Floor-relative clear volume in one otherwise verified native frame. */
export interface PlacedFloorVolume {
  readonly min: Vec2;
  readonly max: Vec2;
  /** Whole unobstructed height above the observed floor surface. */
  readonly height: number;
}

/** Exact proposed physical use, separate from the wider granted floor pad. */
export interface PlacedFloorUse {
  /** Verified manifest output to which this observation may be transferred.
   * A different linked supplier must qualify using its own approved shape. */
  readonly reader: Pick<PlacedFloorReader, "provider" | "outputType">;
  /** Reference/contact geometry of the new member must fit entirely here. */
  readonly body: PlacedFloorVolume;
  /** One to three separately clear standing/through-aisle prisms. Their closed
   * footprints must stay disjoint from the proposed body's closed envelope. */
  readonly keepClear: readonly PlacedFloorVolume[];
}

/** Same SDK support protocol, narrowed to a previously checked clear body. */
export interface PlacedFloorUseLease {
  /** Exact receiver build/placement scope from the actual observed datum. */
  readonly scope: FramedEvidenceScope;
  /** Original lease. An old bearing-only lease cannot be promoted to this use. */
  readonly support: PlacedFloorLease;
}

type FloorInstallation = { readonly metadata: Catalog; readonly context: CatalogScope };

interface AdmittedUse {
  readonly reader: PlacedFloorUse["reader"];
  readonly packageDigest: string;
  readonly outer: FramedEvidenceScope;
  readonly keepClear: PlacedFloorUse["keepClear"];
  readonly origin: {
    readonly world: DurableId;
    readonly timeline: DurableId;
    readonly intent: string;
    readonly command: DurableId;
    readonly revision: number;
    readonly cursor: number;
  };
}

/** Read-only in-process evidence. Structured-cloned data alone cannot mint a new lease. */
export interface PlacedFloorLease {
  /** Original, immutable bearing projection for deriving a proposed pose. */
  readonly evidence: PlacedFloorEvidence;
  /** @returns Whether this exact live World view still owns the observation. */
  current(): boolean;
  /** @param job - Receiver's current scoped operation, with no injected reads.
   * @param reader - Manifest-resolved receiver.
   * @param requests - Exact local plan query; a retained recipe may only recheck this same known query.
   * @returns Scoped dependency input and its durable recipe fingerprint, or classified lack of evidence. */
  bind(
    job: Job,
    reader: PlacedFloorReader,
    requests: unknown,
  ): Promise<
    | {
        readonly kind: "Witness";
        readonly read: ProviderRead;
        readonly fingerprint: string;
      }
    | { readonly kind: "Unknown"; readonly reason: "IncompleteContext" | "Unsupported" | "Stale" }
  >;
}

/** Only an in-process issuer can associate the observation with the writer's exact view. */
const issued = new WeakMap<
  PlacedFloorLease,
  {
    readonly view: GenerationSnapshot["view"];
    readonly scope: FramedEvidenceScope;
    readonly boundedUse: boolean;
  }
>();

/** @param binding - Independently resolved original owner.
 * @param surface - Exact named, physically verified native slot.
 * @returns A detached source selector, not itself an observation or proof. */
export function placedFloorSource(binding: AssetBinding, surface: string): PlacedFloorSource {
  const { owner, frame, pose, recipe } = binding;
  return freezeData({
    owner,
    frame,
    pose: structuredClone(pose),
    provider: recipe.provider,
    packageDigest: recipe.packageDigest,
    recipeVersion: recipe.recipeVersion,
    recipeDigest: recipe.digest,
    surface,
  });
}

/** @param requests - Dependency requests from the selected installed operation.
 * @returns True only for one parameterless granted query. Lists with duplicates, extra authority
 * or a caller-supplied owner or room must not acquire the observation. */
function asksForPlacedFloor(requests: unknown): boolean {
  if (!Array.isArray(requests) || requests.length !== 1) return false;
  const entry: unknown = requests[0];
  return (
    typeof entry === "object" &&
    entry !== null &&
    Object.keys(entry).length === 3 &&
    "key" in entry &&
    entry.key === placedFloorSupportQuery.key &&
    "contract" in entry &&
    entry.contract === placedFloorSupportQuery.contract &&
    "request" in entry &&
    entry.request === null
  );
}

/** @param journal - Source bound to the native observation.
 * @param snapshot - Actual immutable World fence. @returns True after only
 * nonphysical receipt settlement, but never after an epoch/catalog or view change. */
function currentWorld(journal: WorldJournal, { view, head }: GenerationSnapshot) {
  const live = journal.head();
  return (
    journal.read() === view &&
    live.world === head.world &&
    live.timeline === head.timeline &&
    live.catalog === head.catalog &&
    live.revision === head.revision &&
    live.writerEpoch === head.writerEpoch
  );
}

/**
 * Seal a bounded plane proved by an installed physical issuer. This is not a geometry validator
 * and must never be called with a claimed floor from Director input, a raw worker proposal or an
 * unverified archive. The issuer proves complete native coverage first. This seam additionally
 * checks live ownership, recipe/pose, world, exact frame and operation scope.
 * @param journal - Authoritative owning journal; no writes are issued by this API.
 * @param snapshot - The exact view used by the physical verification, not a reconstructed token.
 * @param installation - Original authenticated catalog and active setting for both roles.
 * @param demand - Trusted recipient, source and authorized window independently matched by the issuer.
 * @param height - Observed native Y in the common metre frame.
 * @returns A frozen read lease or no authority; there is no unchecked whole-room fallback.
 */
export function sealPlacedFloor(
  journal: WorldJournal,
  snapshot: GenerationSnapshot,
  installation: FloorInstallation,
  demand: PlacedFloorDemand,
  height: number,
): PlacedFloorLease | undefined {
  return issueFloor(journal, snapshot, installation, demand, height);
}

/**
 * Bind a genuinely measured floor to the actual clearance it now offers.
 * The trusted emitter must already have checked its whole original occupied
 * frame, the body and all aisles. A save or caller-authored box is not evidence.
 * No World grant is minted; the existing F11 still owns the accepted body.
 * @param journal - Original live World, not a read-only historical facade.
 * @param snapshot - Same exact world/view/fence as the physical read.
 * @param installation - Original exact catalog and setting.
 * @param demand - Trusted source owner, recipient and checked outer domain.
 * @param height - Authoritatively observed floor datum in the common frame.
 * @param use - The already checked body and associated empty prisms; exact receiving output.
 * @returns A bounded ordinary support lease or classified lack of evidence.
 */
export function sealPlacedFloorUse(
  journal: WorldJournal,
  snapshot: GenerationSnapshot,
  installation: FloorInstallation,
  demand: PlacedFloorDemand,
  height: number,
  use: PlacedFloorUse,
): { readonly kind: "Witness"; readonly value: PlacedFloorUseLease } | GenerationUnresolved {
  if (!(journal instanceof WorldJournal)) return refuse("IncompleteContext");
  if (!currentWorld(journal, snapshot)) return refuse("Stale");
  const checked = checkedUse(journal, snapshot, installation, demand, height, use);
  if (checked.kind !== "Witness") return checked;
  const { scope, exact } = checked;
  const support = issueFloor(journal, snapshot, installation, { ...demand, scope }, height, exact);
  if (!support) return refuse("IncompleteContext");
  const owned = issued.get(support);
  if (!owned) return refuse("IncompleteContext");
  return { kind: "Witness", value: Object.freeze({ scope: owned.scope, support }) };
}

/**
 * Recreate the same portable preparation input from independently verified
 * geometry before an admitted publication. The immutable historical view
 * cannot issue a live lease or write. The supplied journal can authenticate
 * the donor's original admitted binding even after the new actor is present.
 * @param journal - Actual retained receipt index for the whole World.
 * @param snapshot - Authenticated before-publication view; no synthesized history.
 * @param installation - Same exact installed catalog/setting.
 * @param demand - Rejoined original physical source and recipient.
 * @param height - Independently remeasured old floor datum.
 * @param use - Actual rechecked body/aisles and authorized output.
 * @returns Ordinary deterministic dependency values, not a writer capability. */
export async function readPlacedFloorUse(
  journal: WorldJournal,
  snapshot: GenerationSnapshot,
  installation: FloorInstallation,
  demand: PlacedFloorDemand,
  height: number,
  use: PlacedFloorUse,
) {
  const checked = checkedUse(journal, snapshot, installation, demand, height, use);
  if (checked.kind !== "Witness") return checked;
  const { scope, exact, evidence } = checked;
  return {
    kind: "Witness" as const,
    scope,
    evidence,
    read: supportRead(evidence),
    fingerprint: await supportFingerprint(
      snapshot.head,
      demand.recipient,
      use.reader,
      scope,
      evidence,
      exact,
    ),
  };
}

/** @param journal - Owning receipt index. @param snapshot - Checked native view.
 * @param installation - Exact catalog. @param demand - Original scope and participants.
 * @param height - Actual physical datum. @param use - Positive clearance projection.
 * @returns Shared live/cold normalized use input, never a live lease. */
function checkedUse(
  journal: WorldJournal,
  snapshot: GenerationSnapshot,
  installation: FloorInstallation,
  demand: PlacedFloorDemand,
  height: number,
  use: PlacedFloorUse,
) {
  const { metadata, context } = installation;
  const { provider, outputType } = use.reader;
  const pin = metadata.packPin(provider.split(":")[0] ?? "");
  if (
    !pin ||
    !metadata.hasActiveProviderOutput(provider, outputType, context) ||
    !metadata
      .resolve(provider, "provider", context, "/floor/placed-use")
      .planReads?.includes(placedFloorSupportQuery.contract) ||
    !use.keepClear.length ||
    use.keepClear.length > 3
  )
    return refuse("Unsupported");
  const { scope: outer } = demand;
  if (
    ![...outer.min, ...outer.max, height].every(Number.isFinite) ||
    height < outer.min[1] ||
    height >= outer.max[1]
  )
    return refuse("RejectedAssignment");
  /** @param v - Already measured prism. @returns True inside the exact outer domain.
   * Checking every endpoint guards both up-axis height and body/aisle overhang. */
  const within = ({ min, max, height: h }: PlacedFloorVolume) =>
    [...min, ...max, h].every(Number.isFinite) &&
    h > 0 &&
    height + h > height &&
    height + h <= outer.max[1] &&
    outer.min[0] <= min[0] &&
    min[0] < max[0] &&
    max[0] <= outer.max[0] &&
    outer.min[2] <= min[1] &&
    min[1] < max[1] &&
    max[1] <= outer.max[2];
  const { body } = use;
  if (
    !within(body) ||
    use.keepClear.some(
      (a) =>
        !within(a) ||
        !(
          a.max[0] < body.min[0] ||
          body.max[0] < a.min[0] ||
          a.max[1] < body.min[1] ||
          body.max[1] < a.min[1]
        ),
    )
  )
    return refuse("RejectedAssignment");

  // The original donor's real admitted batch is a positive source, unlike
  // a synthetic event-only replay or a recipe whose shape merely looks right.
  const birth = journal.birthBatch(demand.source.owner);
  const admitted = birth && journal.admittedBatch(birth);
  if (
    !birth ||
    !admitted ||
    birth.revision > snapshot.head.revision ||
    !birth.events.some(
      (e) =>
        e.kind === "Asset.Bind" &&
        e.binding.owner === demand.source.owner &&
        canonicalJson(placedFloorSource(e.binding, demand.source.surface)) ===
          canonicalJson(demand.source),
    )
  )
    return refuse("IncompleteContext");
  const scope: FramedEvidenceScope = {
    frame: outer.frame,
    min: [body.min[0], height, body.min[1]],
    max: [body.max[0], height + body.height, body.max[1]],
  };
  const exact: AdmittedUse = freezeData(
    structuredClone({
      reader: { provider, outputType },
      packageDigest: pin.digest,
      outer,
      keepClear: use.keepClear,
      origin: {
        world: admitted.world,
        timeline: admitted.timeline,
        intent: admitted.outcome.hash,
        command: admitted.outcome.commandId,
        revision: admitted.outcome.revision,
        cursor: admitted.cursor,
      },
    }),
  );
  const source = snapshot.view.asset(demand.source.owner);
  if (
    !source ||
    demand.recipient === demand.source.owner ||
    snapshot.view.entity(source.owner)?.status !== "live" ||
    snapshot.head.catalog !== metadata.lock ||
    birth.world !== snapshot.head.world ||
    source.recipe.catalog !== snapshot.head.catalog ||
    metadata.packPin(source.recipe.provider.split(":")[0] ?? "")?.digest !==
      source.recipe.packageDigest ||
    source.frame !== scope.frame ||
    !demand.source.surface ||
    demand.source.surface.length > 128 ||
    canonicalJson(placedFloorSource(source, demand.source.surface)) !== canonicalJson(demand.source)
  )
    return refuse("IncompleteContext");
  const evidence: PlacedFloorEvidence = freezeData({
    source: placedFloorSource(source, demand.source.surface),
    floor: {
      frame: scope.frame,
      height,
      min: [body.min[0], body.min[1]],
      max: [body.max[0], body.max[1]],
    },
  });
  return { kind: "Witness" as const, scope: freezeData(scope), exact, evidence };
}

/** @param journal - Current physical owner. @param snapshot - Independently checked view.
 * @param installation - Expected catalog and setting. @param demand - Exact support scope.
 * @param height - Observed bearing datum. @param use - Optional clearance already checked by issuer.
 * @returns One immutable scoped read whose dependency fingerprint covers all admitted inputs. */
function issueFloor(
  journal: WorldJournal,
  snapshot: GenerationSnapshot,
  installation: FloorInstallation,
  demand: PlacedFloorDemand,
  height: number,
  use?: AdmittedUse,
): PlacedFloorLease | undefined {
  const { head, view } = snapshot;
  const { source, recipient } = demand;
  const { metadata } = installation;
  const context = freezeData({ ...installation.context });
  const scope = freezeData(structuredClone(demand.scope));
  /** @returns Whether the exact issuer still owns this immutable physical fact. */
  const current = () => currentWorld(journal, snapshot);
  const owner = view.asset(source.owner);
  if (
    !current() ||
    metadata.lock !== head.catalog ||
    !owner ||
    recipient === source.owner ||
    metadata.packPin(owner.recipe.provider.split(":")[0] ?? "")?.digest !==
      owner.recipe.packageDigest ||
    view.entity(source.owner)?.status !== "live" ||
    owner.recipe.catalog !== head.catalog ||
    source.frame !== scope.frame ||
    !source.surface ||
    source.surface.length > 128 ||
    canonicalJson(placedFloorSource(owner, source.surface)) !== canonicalJson(source) ||
    ![...scope.min, ...scope.max, height].every(Number.isFinite) ||
    !(scope.min[1] <= height && height < scope.max[1]) ||
    !(scope.min[0] < scope.max[0] && scope.min[2] < scope.max[2])
  )
    return;
  const evidence: PlacedFloorEvidence = freezeData({
    source: placedFloorSource(owner, source.surface),
    floor: {
      frame: scope.frame,
      height,
      min: [scope.min[0], scope.min[2]],
      max: [scope.max[0], scope.max[2]],
    },
  });
  const read = supportRead(evidence);
  const lease: PlacedFloorLease = Object.freeze({
    evidence,
    current,
    async bind(job: Job, reader: PlacedFloorReader, requests: unknown) {
      if (!current()) return { kind: "Unknown", reason: "Stale" } as const;
      if (
        (use &&
          (reader.provider !== use.reader.provider ||
            reader.outputType !== use.reader.outputType)) ||
        !reader.planReads.includes(placedFloorSupportQuery.contract) ||
        !metadata.hasActiveProviderOutput(reader.provider, reader.outputType, context) ||
        !metadata
          .resolve(reader.provider, "provider", context, "/floor/recipient")
          .planReads?.includes(placedFloorSupportQuery.contract)
      )
        return { kind: "Unknown", reason: "Unsupported" } as const;
      const { token, catalog, seed, feature, frame } = job;
      if (
        !asksForPlacedFloor(requests) ||
        job.reads.length ||
        frame !== scope.frame ||
        catalog !== head.catalog ||
        seed !== head.seed ||
        token.world !== head.world ||
        token.timeline !== head.timeline ||
        token.revision !== head.revision ||
        token.writerEpoch !== head.writerEpoch ||
        token.session !== recipient ||
        feature !== recipient ||
        canonicalJson(job.scope) !== canonicalJson({ min: scope.min, max: scope.max })
      )
        return { kind: "Unknown", reason: "IncompleteContext" } as const;
      // Reopen the same binding after cold recovery, never an old live lease.
      // Scheduling fence coordinates are checked above but not recipe content;
      // a valid cold rebuild may be scheduled under a different writer epoch.
      const fingerprint = await supportFingerprint(head, feature, reader, scope, evidence, use);
      if (!current()) return { kind: "Unknown", reason: "Stale" } as const;
      return { kind: "Witness", read, fingerprint } as const;
    },
  });
  issued.set(lease, { view, scope, boundedUse: use !== undefined });
  return lease;
}

/** @param evidence - Checked Native floor. @returns The original parameterless SDK read. */
function supportRead(evidence: PlacedFloorEvidence): ProviderRead {
  return freezeData({
    key: placedFloorSupportQuery.key,
    contract: placedFloorSupportQuery.contract,
    coverage: "complete",
    value: evidence,
  });
}

/** @param head - Catalog and World whose native geometry was observed.
 * @param feature - Exact receiver address. @param reader - Manifest-resolved operation.
 * @param scope - Actual finite body. @param evidence - Proven same-owner floor record.
 * @param use - Optional separately verified standing volumes/custody.
 * @returns The same recipe fingerprint on independently checked live/cold paths. */
function supportFingerprint(
  head: GenerationSnapshot["head"],
  feature: string,
  reader: PlacedFloorUse["reader"],
  scope: FramedEvidenceScope,
  evidence: PlacedFloorEvidence,
  use?: AdmittedUse,
) {
  return canonicalHash([
    placedFloorSupportQuery.contract,
    head.catalog,
    head.world,
    head.seed,
    feature,
    reader.provider,
    reader.outputType,
    scope,
    evidence,
    // Old bearing-only recipe fingerprints remain byte-exact.
    ...(use ? ["layout:boundedPlacedFloorUse/v1", use] : []),
  ]);
}

/** Existing mutation authority has already selected a receiver and issued its grant.
 * This contract only names its exact proof inputs; it can never issue a new grant. */
export interface PlacedFloorPublication {
  /** Local Director role that the checked proposal must bind to the chosen operation identity. */
  readonly role: LocalId;
  /** The scoped receiver job issued from the exact pre-publication attempt. */
  readonly job: ProviderInput<unknown>;
  /** Same pinned worker/build port used to independently reopen the checked recipe. */
  readonly reader: PlacedFloorReader & Pick<AssetOperation, "build">;
}

/** @param reason - Known scope of this failed consumption. @returns No evidence for publication. */
function refuse(reason: GenerationUnresolved["reason"]): GenerationUnresolved {
  return { kind: "Unresolved", reason };
}

/** @param event - Detached checked writer event. @param owner - Read-only donor.
 * @returns Whether this delta tries to add or remove donor-specific authority or facts.
 * Entity and asset identity are additionally compared on the complete writer projection. */
function editsDonor(event: WorldEvent, owner: DurableId): boolean {
  if (event.kind === "Relation.Add" || event.kind === "Relation.Remove")
    return event.edge.from === owner || event.edge.to === owner;
  if (event.kind === "Constraint.Append") return event.constraint.owner === owner;
  if (event.kind === "Scope.Close") return event.evidence.scope.owner === owner;
  if (event.kind === "Reservation.Claim") return event.reservation.owner === owner;
  if (event.kind === "Reservation.Use") return event.use.id === owner;
  return false;
}

/**
 * Verify one already-authorized fresh Asset.Bind in the ordinary F11 checked proposal.
 * Rejoin the read-only donor and independently rebuild the recipient's actual reference
 * geometry, rather than using the consumer's optimistic placement, a matching height,
 * or a successful plan callback as proof. This is deliberately not a relationship
 * verifier, occupancy policy, writer or cold authorization format.
 * @param candidate - Before/after and detached events produced by WorldJournal.prepare.
 * @param lease - Original, issuer-owned physical read on that exact before view.
 * @param grant - Independently linked recipient role, operation and trusted job bounds.
 * @param control - Current attempt lifetime and optional diagnostics.
 * @returns True or a classified refusal. No events, grants, cache or body changes.
 */
export async function verifyPlacedFloorBinding(
  candidate: CheckedProposal,
  lease: PlacedFloorLease,
  grant: PlacedFloorPublication,
  control: ProviderControl,
): Promise<true | GenerationUnresolved> {
  return verifyFloorBinding(candidate, lease, grant, control);
}

/** @param candidate - Original writer projection. @param lease - Exact support observation.
 * @param grant - Authorized receiver framework. @param control - Attempt lifetime.
 * @param acceptedEdge - At most one already verified exact joined relation.
 * @returns Independent native body placement evidence or a classified refusal. */
async function verifyFloorBinding(
  candidate: CheckedProposal,
  lease: PlacedFloorLease,
  grant: PlacedFloorPublication,
  control: ProviderControl,
  acceptedEdge?: RelationRecord,
): Promise<true | GenerationUnresolved> {
  control.signal.throwIfAborted();
  const owned = issued.get(lease);
  if (!owned || owned.view !== candidate.before) return refuse("IncompleteContext");
  if (!lease.current()) return refuse("Stale");

  const { before, after, proposal, resultingCatalog } = candidate;
  const { job, role, reader } = grant;
  const { source, floor } = lease.evidence;
  const id = proposal.bindings[role];
  if (
    !id ||
    id !== job.token.session ||
    before.entity(id) ||
    before.asset(id) ||
    before.entity(source.owner) !== after.entity(source.owner) ||
    before.asset(source.owner) !== after.asset(source.owner) ||
    proposal.events.some(
      (event) =>
        editsDonor(event, source.owner) &&
        !(
          acceptedEdge &&
          event.kind === "Relation.Add" &&
          event.edge.from === acceptedEdge.from &&
          event.edge.to === acceptedEdge.to &&
          event.edge.relation === acceptedEdge.relation
        ),
    )
  )
    return refuse("RejectedAssignment");
  const received = after.asset(id);
  const entity = after.entity(id);
  if (
    !received ||
    entity?.status !== "live" ||
    entity.types.length !== 1 ||
    entity.types[0] !== reader.outputType ||
    received.frame !== floor.frame ||
    received.recipe.provider !== reader.provider ||
    (received.recipe.outputType !== undefined &&
      received.recipe.outputType !== reader.outputType) ||
    resultingCatalog !== job.catalog ||
    received.recipe.catalog !== resultingCatalog
  )
    return refuse("RejectedAssignment");
  const proof = await lease.bind(job, reader, [placedFloorSupportQuery]);
  if (proof.kind !== "Witness") return refuse(proof.reason);
  if (received.recipe.dependencyFingerprint !== proof.fingerprint)
    return refuse("RejectedAssignment");
  control.signal.throwIfAborted();
  if (!lease.current()) return refuse("Stale");

  // The writer has independently validated the detached recipe digest and
  // its permitted pin. The selected registry operation must still decode it,
  // build real CPU geometry and expose an actual required support interface.
  const prepared = validatePreparedAsset(received.recipe);
  if (!prepared.construction.supports.some((p) => p.required && p.mode === "requiresSupport"))
    return refuse("RejectedAssignment");
  const built = await reader.build(
    { prepared, level: 0, token: job.token, budget: job.budget },
    control,
  );
  control.signal.throwIfAborted();
  if (!lease.current()) return refuse("Stale");
  if (built.kind !== "Witness")
    return refuse(
      built.kind === "RejectedAssignment"
        ? "RejectedAssignment"
        : built.kind === "Unknown" &&
            (built.reason === "BudgetExceeded" || built.reason === "Unsupported")
          ? built.reason
          : "IncompleteContext",
    );

  const checked = measureStaticPlacement(
    prepared,
    built.value,
    { frame: floor.frame, scope: owned.scope, pose: received.pose, floor },
    control,
  );
  if (!lease.current()) return refuse("Stale");
  return checked.kind === "Witness"
    ? true
    : refuse(checked.kind === "Unknown" ? checked.reason : "RejectedAssignment");
}

/** Independently recheck a receiver assignment where clear standing/working
 * volumes were required. The original immutable support object is the seal,
 * not a shaped description of a lease. F11 still checks contacts, authority,
 * writer fencing and the recipient's actual body against the narrower box.
 * @param candidate - Same ordinary World writer proposal.
 * @param lease - Issuer-owned clear body paired with its original support object.
 * @param grant - Existing exact receiver operation and trusted build parameters.
 * @param control - Fenced attempt's lifetime.
 * @returns True only after the usual independent physical verification. */
export function verifyPlacedFloorUseBinding(
  candidate: CheckedProposal,
  lease: PlacedFloorUseLease,
  grant: PlacedFloorPublication,
  control: ProviderControl,
): Promise<true | GenerationUnresolved> {
  control.signal.throwIfAborted();
  const owned = issued.get(lease.support);
  if (!owned?.boundedUse || owned.scope !== lease.scope || owned.view !== candidate.before)
    return Promise.resolve(refuse("IncompleteContext"));
  if (!lease.support.current()) return Promise.resolve(refuse("Stale"));
  const recipient = candidate.proposal.bindings[grant.role];
  // This certificate measures the old occupied view plus exactly one new
  // verified body. A second delta, even when allowed by an enclosing grant,
  // could consume the same aisle or change the evidence in the same batch.
  // A genuinely joint verifier must measure those additional effects.
  if (
    !recipient ||
    candidate.proposal.events.length !== 2 ||
    !candidate.proposal.events.some(
      (e) => e.kind === "Entity.Genesis" && e.entity.id === recipient,
    ) ||
    !candidate.proposal.events.some((e) => e.kind === "Asset.Bind" && e.binding.owner === recipient)
  )
    return Promise.resolve(refuse("RejectedAssignment"));
  return verifyPlacedFloorBinding(candidate, lease.support, grant, control);
}

/** @param candidate - Exact checked World projection. @param lease - Authentic placed-floor use.
 * @param grant - Already authorized receiver operation. @param relation - The already
 * authorized registered directed use, from the immutable donor to this fresh receiver.
 * @param control - Attempt lifetime. @returns Native body/contact and exact directional
 * edge proof. No other event or endpoint is authorized by this verifier. */
export function verifyJoinedPlacedFloorBinding(
  candidate: CheckedProposal,
  lease: PlacedFloorUseLease,
  grant: PlacedFloorPublication,
  relation: RelationRecord,
  control: ProviderControl,
): Promise<true | GenerationUnresolved> {
  control.signal.throwIfAborted();
  const owned = issued.get(lease.support);
  if (!owned?.boundedUse || owned.scope !== lease.scope || owned.view !== candidate.before)
    return Promise.resolve(refuse("IncompleteContext"));
  if (!lease.support.current()) return Promise.resolve(refuse("Stale"));
  if (
    candidate.proposal.events.length !== 3 ||
    relation.from !== lease.support.evidence.source.owner ||
    relation.to !== candidate.proposal.bindings[grant.role] ||
    !candidate.proposal.events.some(
      (e) =>
        e.kind === "Relation.Add" &&
        e.edge.from === relation.from &&
        e.edge.to === relation.to &&
        e.edge.relation === relation.relation,
    ) ||
    !candidate.proposal.events.some(
      (e) => e.kind === "Entity.Genesis" && e.entity.id === relation.to,
    ) ||
    !candidate.proposal.events.some(
      (e) => e.kind === "Asset.Bind" && e.binding.owner === relation.to,
    )
  )
    return Promise.resolve(refuse("RejectedAssignment"));
  return verifyFloorBinding(candidate, lease.support, grant, control, relation);
}
