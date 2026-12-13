import { AssetRegistry, createSurfacePalette, type SurfaceLookup } from "@scenurgy/asset-runtime";
import {
  placedFloorSupportQuery,
  sealAssetRecipe,
  validatePreparedAsset,
  type BuiltAsset,
  type AssetBounds,
  type ProviderData,
  type ProviderInput,
} from "@scenurgy/asset-sdk";
import {
  canonicalJson,
  ContractFault,
  GenerationGateway,
  parseLocalId,
  type DurableId,
  type GenerationIR,
  type LocalId,
} from "@scenurgy/contracts";
import {
  measureStaticPlacement,
  readPlacedFloorUse,
  verifyJoinedPlacedFloorBinding,
  type GenerationCoordinatorOptions,
  type GenerationExecution,
  type GenerationSnapshot,
  type GenerationUnresolved,
  type InstalledLayoutRegistry,
  type PlacedFloorUse,
  type PlacedFloorUseLease,
} from "@scenurgy/generation";
import { supportRelation } from "@scenurgy/settlement-pack";
import {
  restoreSite,
  siteAuthority,
  siteContext,
  siteGeneration,
  type SiteInstallation,
} from "@scenurgy/settlement-pack/specialists";
import type {
  AssetBinding,
  Attempt,
  EventBatch,
  MutationGrant,
  Proposal,
  RelationRecord,
  WorldHistoryReader,
  WorldJournal,
} from "@scenurgy/world";
import {
  floorRecipientOwner,
  floorRecipientRequest,
  wantsFloorRecipient,
  type FloorRecipientProgram,
  type FloorRecipientReceiver,
  type FloorRecipientRequest,
} from "./floor-recipient-contract";
import { readRoomFloorForRecipient } from "./floor-recipient-support";

type Operation = ReturnType<AssetRegistry["open"]>;
interface Prepared {
  readonly proposal: Proposal;
  readonly asset: AssetBinding;
  readonly edge: RelationRecord;
  readonly receiver: Operation;
  readonly job: ProviderInput<ProviderData>;
  readonly site: Awaited<ReturnType<typeof restoreSite>>;
  readonly dependency: Extract<Awaited<ReturnType<typeof readPlacedFloorUse>>, { kind: "Witness" }>;
  readonly lease?: PlacedFloorUseLease;
  readonly actual?: MeasuredRecipient;
}

/** @param reason - Classified absence of proof. @returns No publishable candidate. */
const refuse = (reason: GenerationUnresolved["reason"]): GenerationUnresolved => ({
  kind: "Unresolved",
  reason,
});

/** @param source - Immutable reader presently under evaluation. @param snap - Same
 * observed physical World. @returns False for a different writer, catalog or live view. */
function current(source: WorldHistoryReader, snap: GenerationSnapshot) {
  const head = source.head();
  return (
    source.read() === snap.view &&
    head.world === snap.head.world &&
    head.timeline === snap.head.timeline &&
    head.catalog === snap.head.catalog &&
    head.revision === snap.head.revision &&
    head.writerEpoch === snap.head.writerEpoch
  );
}

/** @param kit - Exact Site installation. @param link - Trusted deployment and support reader.
 * @returns A bounded registry under this one frozen lock, never uploaded code or a fallback catalog. */
function installed(kit: SiteInstallation, link: FloorRecipientProgram) {
  const { metadata } = kit;
  const family = "receivers" in link;
  const receivers: readonly FloorRecipientReceiver[] = Object.freeze(
    (family ? link.receivers : [link]).map((receiver) => Object.freeze({ ...receiver })),
  );
  if (
    !receivers.length ||
    receivers.length > 4 ||
    new Set(receivers.map((r) => r.provider)).size !== receivers.length ||
    receivers.some((r) => {
      const ns = r.operation.pin.namespace + ":";
      return (
        r.operation.id !== r.provider ||
        ![r.provider, r.output, r.sourceField].every((x) => x.startsWith(ns)) ||
        !metadata.hasActiveProviderOutput(r.provider, r.output, siteContext)
      );
    }) ||
    (!family && !link.clearance.startsWith(link.operation.pin.namespace + ":")) ||
    metadata.resolve(link.clearance, "operation", siteContext, "/floor/keep-clear").signature?.args
      .length !== 2 ||
    metadata.resolve(supportRelation, "operation", siteContext, "/floor/service").signature
      ?.relation?.traversal !== "direct"
  )
    throw Error("Wrong placed-use recipient installation");
  return {
    family,
    receivers,
    registry: new AssetRegistry(
      metadata,
      receivers.map((r) => r.operation),
    ),
    support: family ? link.support : readRoomFloorForRecipient,
  };
}

/** @param request - Original strict IR and decoded bounded hard operands.
 * @param snapshot - Exact before-publication state. @param kit - Installed catalog.
 * @param link - Exact nominated capability. @param intent - Original admitted hash.
 * @returns Original live donor and fresh receiver or no writing authority. */
function subjects(
  request: FloorRecipientRequest,
  snapshot: GenerationSnapshot,
  kit: SiteInstallation,
  link: FloorRecipientReceiver,
  intent: string,
) {
  const { old, fresh, ir } = request;
  const { head, view } = snapshot;
  const id = floorRecipientOwner(link, intent);
  const donor = view.asset(old.worldRef);
  const types = view.entity(old.worldRef)?.types;
  if (
    !donor ||
    view.entity(old.worldRef)?.status !== "live" ||
    !types?.some((type) => kit.metadata.isSubtype(type, old.type)) ||
    !kit.metadata.isSubtype(link.output, fresh.type) ||
    donor.frame !== ir.scope.frame ||
    view.entity(id) ||
    view.asset(id) ||
    head.catalog !== kit.metadata.lock ||
    ir.expectedRevision !== head.revision
  )
    return;
  const edge: RelationRecord = { from: donor.owner, to: id, relation: supportRelation };
  return { donor, id, edge };
}

/** The prepared body never migrates to a different height or retained owner.
 * @param evaluation - Exact admitted scope, donor view and scoped runtime services.
 * @param link - One already-installed candidate. @param seen - Original verified Site.
 * @returns Native recipe and lease or a classified negative for this candidate. */
async function prepareOne(
  evaluation: Preparation,
  link: FloorRecipientReceiver,
  seen: Awaited<ReturnType<typeof restoreSite>>,
): Promise<Prepared | GenerationUnresolved> {
  const { journal, source, snapshot, request, intent, kit, linked, signal, live, boundary } =
    evaluation;
  const subjectsOn = subjects(request, snapshot, kit, link, intent);
  if (!subjectsOn) return refuse("RejectedAssignment");
  const { donor, id, edge } = subjectsOn;

  /** @param v - Original absolute body or aisle. @returns Its full height above the pinned datum. */
  const volume = (v: FloorRecipientRequest["body"]) => ({
    min: [v.min[0], v.min[2]] as const,
    max: [v.max[0], v.max[2]] as const,
    height: v.max[1] - v.min[1],
  });
  const use: PlacedFloorUse = {
    reader: { provider: link.provider, outputType: link.output },
    body: volume(request.body),
    keepClear: request.keepClear.map(volume),
  };
  // The opted-in geometry takes exact authored XYZ windows. Do not move a
  // body or its standing volume vertically to make a bad placement pass.
  const height = request.body.min[1];
  if ([request.body, ...request.keepClear].some((v) => height + (v.max[1] - height) !== v.max[1]))
    return refuse("Unsupported");
  const measured = await linked.support({
    journal,
    source,
    live,
    ...(boundary && { boundary }),
    site: seen,
    kit,
    donor,
    recipient: id,
    scope: request.ir.scope,
    use,
    signal,
  });
  if (measured.kind !== "Witness") return measured;
  const { demand, lease } = measured;
  if (measured.height !== height) return refuse("RejectedAssignment");
  if (live !== (lease !== undefined)) return refuse("IncompleteContext");

  const dependency = await readPlacedFloorUse(
    journal,
    snapshot,
    { metadata: kit.metadata, context: siteContext },
    demand,
    height,
    use,
  );
  if (dependency.kind !== "Witness") return dependency;
  signal.throwIfAborted();
  if (!current(source, snapshot)) return refuse("Stale");

  const receiver = linked.registry.open(
    linked.family ? link.output : request.fresh.type,
    link.provider,
    siteContext,
  );
  const { scope } = dependency;
  const { head } = snapshot;
  const job: ProviderInput<ProviderData> = {
    outputType: receiver.outputType,
    catalog: head.catalog,
    seed: head.seed,
    feature: id,
    frame: scope.frame,
    scope: { min: scope.min, max: scope.max },
    params: {},
    reads: [],
    dependencyFingerprint: dependency.fingerprint,
    budget: { bytes: 1_048_576, triangles: 12_000, work: 128 },
    token: {
      world: head.world,
      timeline: head.timeline,
      revision: head.revision,
      writerEpoch: head.writerEpoch,
      session: id,
      branch: parseLocalId("placed", ""),
      job: parseLocalId("support", ""),
    },
  };
  // Only the exact live issuer may lend this scoped SDK observation. Cold
  // preparation gets the same portable values after independent reconstruction.
  if (lease) {
    const bound = await lease.support.bind(job, receiver, [placedFloorSupportQuery]);
    if (bound.kind !== "Witness") return refuse(bound.reason);
    if (bound.fingerprint !== dependency.fingerprint) return refuse("RejectedAssignment");
  }
  const made = await receiver.prepare({ ...job, reads: [dependency.read] }, { signal });
  if (made.kind !== "Witness")
    return refuse(
      made.kind === "Unknown" && made.reason === "BudgetExceeded"
        ? "BudgetExceeded"
        : "IncompleteContext",
    );
  signal.throwIfAborted();
  if (!current(source, snapshot)) return refuse("Stale");
  const { digest: preparedDigest, ...prepared } = made.value;
  if (!preparedDigest || Object.hasOwn(prepared, link.sourceField))
    return refuse("RejectedAssignment");
  // Own preparation and normalize the exact allowed request. This is an
  // independently checked, namespaced provider extension, not a success flag.
  const recipe = await sealAssetRecipe({ ...prepared, [link.sourceField]: request.wire });
  const asset: AssetBinding = {
    schemaVersion: 1,
    owner: id,
    frame: scope.frame,
    pose: {
      rotation: [0, 0, 0, 1],
      position: [(scope.min[0] + scope.max[0]) / 2, height, (scope.min[2] + scope.max[2]) / 2],
    },
    recipe,
  };
  const proposal: Proposal = {
    bindings: { [request.old.id]: donor.owner, [request.fresh.id]: id },
    events: [
      { kind: "Entity.Genesis", entity: { id, types: [receiver.outputType] } },
      { kind: "Asset.Bind", binding: asset },
      { kind: "Relation.Add", edge },
    ],
  };
  return { asset, edge, site: seen, dependency, job, receiver, proposal, ...(lease && { lease }) };
}

/** One ordinary evaluation, not a replay of saved success indicators. */
interface Preparation {
  readonly journal: WorldJournal;
  readonly source: WorldHistoryReader;
  readonly snapshot: GenerationSnapshot;
  readonly request: FloorRecipientRequest;
  readonly intent: string;
  readonly kit: SiteInstallation;
  readonly linked: ReturnType<typeof installed>;
  readonly signal: AbortSignal;
  readonly live: boolean;
  readonly boundary?: EventBatch;
  readonly readback?: Parameters<typeof restoreSite>[4];
  /** The same existing F11 trial and attempt, never a second writer. */
  readonly trial?: (candidate: Prepared) => Promise<true | GenerationUnresolved>;
}

/** @param evaluation - The exact materialized before-view and admitted command.
 * @returns The first eligible receiver under installed priority, not the type
 * a saved output wants. A budget failure or stale read cannot authorize fallback. */
async function prepare(evaluation: Preparation): Promise<Prepared | GenerationUnresolved> {
  const { request, snapshot, kit, linked, intent, source, signal, readback } = evaluation;
  const candidates = linked.receivers.filter((link) =>
    subjects(request, snapshot, kit, link, intent),
  );
  if (!candidates.length) return refuse("RejectedAssignment");
  const seen = await restoreSite(source, undefined, kit, undefined, readback);
  if (!current(source, snapshot)) return refuse("Stale");
  let failure = refuse("RejectedAssignment");
  for (const link of candidates) {
    signal.throwIfAborted();
    const checked = await prepareOne(evaluation, link, seen);
    let rejected: GenerationUnresolved;
    if ("kind" in checked) rejected = checked;
    else if (evaluation.trial) {
      const verdict = await evaluation.trial(checked);
      if (verdict === true) return checked;
      rejected = verdict;
    } else if (linked.family) {
      // Historical choice is reconstructed, not read from the saved output.
      // Recheck the real reference mesh for every otherwise eligible option.
      const actual = await measurePrepared(checked, signal);
      if (!("kind" in actual)) return { ...checked, actual };
      rejected = actual;
    } else return checked;
    if (rejected.reason !== "RejectedAssignment" && rejected.reason !== "IncompleteContext")
      return rejected;
    if (rejected.reason === "IncompleteContext") failure = rejected;
  }
  return failure;
}

/** @param journal - Original World writer. @param kit - Pinned opted-in Site.
 * @param link - Genuine independent SDK operation or alternative family.
 * @param controls - Common coordinator diagnostics and optional live Player worker/review policy.
 * @returns Existing World.Generate coordinator with a bounded, optional exact
 * registered branch. Ordinary genesis still uses its ordinary Site path. */
export function joinedFloorGeneration(
  journal: WorldJournal,
  kit: SiteInstallation,
  link: FloorRecipientProgram,
  controls: Pick<GenerationCoordinatorOptions, "trace" | "observe"> & {
    readonly operation?: Parameters<typeof siteGeneration>[1];
    readonly ports?: Pick<
      NonNullable<Parameters<typeof siteGeneration>[2]>,
      "inspect" | "course" | "walkApproach"
    >;
    readonly explicitReview?: true;
  } = {},
) {
  const linked = installed(kit, link);
  const staged = new WeakMap<Attempt, Prepared>();
  const { operation, ports, explicitReview, ...options } = controls;
  return siteGeneration(journal, operation, {
    ...options,
    ...ports,
    installation: kit,
    ...(explicitReview && {
      requireGenerationReview: (ticket) => wantsFloorRecipient(ticket.ir, link),
      finalizeUnpublishedReview: (ticket) => wantsFloorRecipient(ticket.ir, link),
    }),
    compose(base): GenerationExecution {
      return {
        specialist: "site:joinedFloorRecipient",
        authorize(ticket, snapshot, delivery) {
          if (!wantsFloorRecipient(ticket.ir, link))
            return base.authorize(ticket, snapshot, delivery);
          const request = floorRecipientRequest(ticket.ir, link);
          if (!request || snapshot.head.parent) return;
          if (
            linked.receivers.some((receiver) =>
              snapshot.view.byType(receiver.output, undefined, 100).some((owner) => {
                const asset = snapshot.view.asset(owner.id);
                return (
                  asset?.frame === request.ir.scope.frame &&
                  Object.hasOwn(asset.recipe, receiver.sourceField)
                );
              }),
            )
          )
            return;
          const choices = linked.receivers.flatMap((receiver): MutationGrant[] => {
            const exact = subjects(request, snapshot, kit, receiver, ticket.intent.hash);
            if (!exact) return [];
            return [
              {
                world: snapshot.head.world,
                timeline: snapshot.head.timeline,
                continuity: ticket.ir.context.continuity,
                genesisTypes: [receiver.output],
                subjectGenesis: [],
                destroyIds: [],
                roles: [request.old.id, request.fresh.id],
                relationWrites: [exact.edge],
                assetBindings: [
                  {
                    owner: exact.id,
                    frame: exact.donor.frame,
                    provider: receiver.provider,
                    packageDigest: receiver.operation.pin.digest,
                  },
                ],
              },
            ];
          });
          // The journal must match ONE entire alternative. It never mixes
          // one member's output grant with a different provider or edge.
          const [first, ...alternatives] = choices;
          return first && (alternatives.length ? { ...first, alternatives } : first);
        },
        async solve(ctx) {
          if (!wantsFloorRecipient(ctx.ticket.ir, link)) return base.solve(ctx);
          const request = floorRecipientRequest(ctx.ticket.ir, link);
          if (!request) return refuse("Unsupported");
          const source = await new GenerationGateway(
            kit.metadata,
            siteAuthority(ctx.snapshot.head, kit),
          ).admit(request.wire);
          if (source.kind !== "Admitted" || source.hash !== ctx.ticket.intent.hash)
            return refuse("RejectedAssignment");
          const verifier = ctx.checkCandidate;
          if (linked.family && !verifier) return refuse("Unsupported");
          const checked = await prepare({
            journal,
            source: journal,
            snapshot: ctx.snapshot,
            request,
            intent: source.hash,
            kit,
            linked,
            signal: ctx.signal,
            live: true,
            ...(linked.family &&
              verifier && {
                trial(candidate: Prepared) {
                  staged.set(ctx.attempt, candidate);
                  return verifier(candidate.proposal);
                },
              }),
          });
          if ("kind" in checked) {
            staged.delete(ctx.attempt);
            return checked;
          }
          staged.set(ctx.attempt, checked);
          return { kind: "Candidate", proposal: checked.proposal };
        },
        async verify(candidate, ctx) {
          if (!wantsFloorRecipient(ctx.ticket.ir, link)) return base.verify(candidate, ctx);
          const checked = staged.get(ctx.attempt);
          const request = floorRecipientRequest(ctx.ticket.ir, link);
          if (
            !checked?.lease ||
            !request ||
            canonicalJson(checked.proposal) !== canonicalJson(candidate.proposal)
          )
            return refuse("IncompleteContext");
          return verifyJoinedPlacedFloorBinding(
            candidate,
            checked.lease,
            { role: request.fresh.id, job: checked.job, reader: checked.receiver },
            checked.edge,
            { signal: ctx.signal },
          );
        },
        committed(outcome, ctx) {
          if (!wantsFloorRecipient(ctx.ticket.ir, link)) return base.committed?.(outcome, ctx);
        },
      };
    },
  });
}

/** Immutable, per-recipe presentation resolved only for an independently
 * retained recipient. Authority, physical contact and part opticity are unchanged. */
interface JoinedFloorFinish {
  readonly factors: SurfaceLookup;
  readonly opacity: (appearance: string) => number | undefined;
}

/** @param receiver - Exact selected installation, after whole-event comparison.
 * @param binding - Independently rebuilt and matched native World actor.
 * @returns A complete listed appearance lookup, or absence of safe presentation. */
function joinedFloorFinish(
  receiver: FloorRecipientReceiver,
  binding: AssetBinding,
): JoinedFloorFinish | undefined {
  if (!receiver.surfaceProfiles || receiver.operation.pin.digest !== binding.recipe.packageDigest)
    return;
  try {
    const prepared = validatePreparedAsset(binding.recipe);
    const appearances = new Set<string>(
      prepared.construction.slots.map(({ appearance }) => appearance),
    );
    const surfaces = receiver.surfaceProfiles(prepared);
    if (!appearances.size || surfaces.length !== appearances.size || surfaces.length > 64) return;
    const opacity = new Map<string, number>();
    const profiles = surfaces.map(({ opacity: alpha, ...profile }) => {
      // Deleting the exact matching key catches both unrelated entries and
      // duplicates, even when the lengths coincide. No built-in alias is tried.
      if (!appearances.delete(profile.appearance)) throw RangeError("Foreign joined appearance");
      if (alpha !== undefined) {
        if (!Number.isFinite(alpha) || alpha < 0 || alpha > 1)
          throw RangeError("Invalid joined appearance opacity");
        opacity.set(profile.appearance, alpha);
      }
      return profile;
    });
    return Object.freeze({
      factors: createSurfacePalette(profiles),
      opacity: (appearance: string) => opacity.get(appearance),
    });
  } catch (error) {
    if (error instanceof RangeError || error instanceof ContractFault) return;
    throw error;
  }
}

/** Verified actual render data and contact labels, not a native runtime body. */
export interface JoinedFloorDisplayProof {
  readonly asset: AssetBinding;
  readonly edge: RelationRecord;
  readonly contacts: readonly LocalId[];
  readonly geometry: BuiltAsset;
  readonly bounds: AssetBounds;
  readonly site: Awaited<ReturnType<typeof restoreSite>>;
  readonly finishes?: JoinedFloorFinish;
}

type MeasuredRecipient = Pick<JoinedFloorDisplayProof, "geometry" | "bounds" | "contacts">;

const displays = new WeakMap<JoinedFloorDisplayProof, () => boolean>();

/** @param proof - Exact reader-issued display, not a saved object with similar fields.
 * @returns Whether the original verified actor and Site may still be displayed. */
export const joinedFloorDisplayCurrent = (proof: JoinedFloorDisplayProof) =>
  displays.get(proof)?.() === true;

/** @param checked - Reprepared receiver with its exact authorized native bearing evidence.
 * @param signal - Current proof lifetime. @returns Actual contact and geometry or equivalent F11 failure. */
async function measurePrepared(
  checked: Prepared,
  signal: AbortSignal,
): Promise<MeasuredRecipient | GenerationUnresolved> {
  const binding = checked.asset;
  const prepared = validatePreparedAsset(binding.recipe);
  if (!prepared.construction.supports.some((p) => p.required && p.mode === "requiresSupport"))
    return refuse("RejectedAssignment");
  const built = await checked.receiver.build(
    { prepared, level: 0, token: checked.job.token, budget: checked.job.budget },
    { signal },
  );
  if (built.kind !== "Witness")
    return refuse(
      built.kind === "RejectedAssignment"
        ? "RejectedAssignment"
        : built.kind === "Unknown" &&
            (built.reason === "BudgetExceeded" || built.reason === "Unsupported")
          ? built.reason
          : "IncompleteContext",
    );
  const measured = measureStaticPlacement(
    prepared,
    built.value,
    {
      frame: binding.frame,
      pose: binding.pose,
      scope: checked.dependency.scope,
      floor: checked.dependency.evidence.floor,
    },
    { signal },
  );
  return measured.kind === "Witness"
    ? { geometry: built.value, bounds: measured.bounds, contacts: measured.contacts }
    : refuse(measured.kind === "Unknown" ? measured.reason : "RejectedAssignment");
}

export type JoinedFloorReview = NonNullable<Parameters<InstalledLayoutRegistry["handle"]>[3]> & {
  readonly ir: GenerationIR;
  readonly edge: RelationRecord;
  readonly contacts: readonly LocalId[];
  readonly outputLabel: string;
};

/** @param journal - Exact live opted-in Player World, not a recovered fork.
 * @param kit - Same trusted catalog. @param link - Installed sender/receiver contract.
 * @param command - Original plain JSON with independently checked World identity.
 * @param signal - Review lifetime, no World mutation.
 * @returns Same ordinary review envelope plus the measured recipient contact/edge. */
export async function reviewJoinedFloorRecipient(
  journal: WorldJournal,
  kit: SiteInstallation,
  link: FloorRecipientProgram,
  command: string,
  signal: AbortSignal,
): Promise<JoinedFloorReview | undefined> {
  const snap = journal.snapshot();
  const stillCurrent = () => journal.head() === snap.head && current(journal, snap);
  signal.throwIfAborted();
  if (snap.head.parent || snap.head.catalog !== kit.metadata.lock || command.length > 16_384)
    return;
  const admitted = await new GenerationGateway(kit.metadata, siteAuthority(snap.head, kit)).admit(
    command,
  );
  if (admitted.kind !== "Admitted" || journal.receipt(admitted.ir.commandId) || !stillCurrent())
    return;
  const request = floorRecipientRequest(admitted.ir, link);
  const linked = installed(kit, link);
  if (!request || !linked.receivers.some((r) => subjects(request, snap, kit, r, admitted.hash)))
    return;
  const reconstructed = await new GenerationGateway(
    kit.metadata,
    siteAuthority(snap.head, kit),
  ).admit(request.wire);
  if (reconstructed.kind !== "Admitted" || reconstructed.hash !== admitted.hash) return;
  const checked = await prepare({
    journal,
    source: journal,
    snapshot: snap,
    request,
    intent: admitted.hash,
    kit,
    linked,
    signal,
    live: false,
  });
  if ("kind" in checked) return;
  const actual = checked.actual ?? (await measurePrepared(checked, signal));
  signal.throwIfAborted();
  if ("kind" in actual || !stillCurrent()) return;
  return Object.freeze({
    ...snap,
    hash: admitted.hash,
    ir: admitted.ir,
    edge: Object.freeze(checked.edge),
    contacts: Object.freeze([...actual.contacts]),
    outputLabel: kit.metadata.resolve(checked.receiver.outputType, "type", siteContext, "/type")
      .label,
  });
}

/** @param journal - Fully recovered original World. @param kit - Same installed lock.
 * @param link - Same independent receiver contract. @param id - Published actor.
 * @param signal - Cold verification lifetime.
 * @param readback - Optional ordinary near readback of the exact retained Site.
 * @returns The restored actor and exact joined relation after rechecking both
 * independent geometries. No retained site edge is ignored; the full recent
 * batch must equal the three proven events over the original checked Site. */
export async function restoreJoinedFloorRecipient(
  journal: WorldJournal,
  kit: SiteInstallation,
  link: FloorRecipientProgram,
  id: DurableId,
  signal: AbortSignal,
  readback?: Parameters<typeof restoreSite>[4],
): Promise<JoinedFloorDisplayProof | undefined> {
  signal.throwIfAborted();
  const full = journal.snapshot();
  const birth = journal.birthBatch(id);
  const binding = full.view.asset(id);
  if (
    !binding ||
    !birth ||
    full.head.catalog !== kit.metadata.lock ||
    birth.revision !== full.head.revision
  )
    return;
  const before = journal.readPublicationBoundary(birth, "before");
  const linked = installed(kit, link);
  const declared =
    "receivers" in link
      ? linked.receivers.find(
          (x) => x.provider === binding.recipe.provider && x.output === binding.recipe.outputType,
        )
      : link;
  const value: unknown =
    declared && Object.entries(binding.recipe).find(([key]) => key === declared.sourceField)?.[1];
  if (!before || !declared || typeof value !== "string" || value.length > 16_384) return;
  const beforeSnapshot = before.source.snapshot();
  const gateway = new GenerationGateway(kit.metadata, siteAuthority(beforeSnapshot.head, kit));
  let original;
  try {
    original = await gateway.admit(value);
  } catch (error) {
    if (error instanceof ContractFault) return;
    throw error;
  }
  if (
    original.kind !== "Admitted" ||
    original.hash !== before.receipt.outcome.hash ||
    original.ir.commandId !== before.receipt.outcome.commandId
  )
    return;
  const request = floorRecipientRequest(original.ir, link);
  if (!request || request.wire !== value || floorRecipientOwner(declared, original.hash) !== id)
    return;

  const checked = await prepare({
    journal,
    source: before.source,
    snapshot: beforeSnapshot,
    request,
    intent: original.hash,
    kit,
    linked,
    signal,
    live: false,
    boundary: birth,
    ...(readback && { readback }),
  });
  if (
    "kind" in checked ||
    canonicalJson(checked.proposal.events) !== canonicalJson(birth.events) ||
    canonicalJson(checked.proposal.bindings) !== canonicalJson(birth.outcome.bindings) ||
    canonicalJson(checked.asset) !== canonicalJson(binding)
  )
    return;
  const actual = checked.actual ?? (await measurePrepared(checked, signal));
  if (
    "kind" in actual ||
    !full.view
      .relations(checked.edge.from, supportRelation, "out", undefined, 100)
      .some((edge) => edge.to === id) ||
    !current(journal, full)
  )
    return;
  const finishes = joinedFloorFinish(declared, binding);
  if (declared.surfaceProfiles && !finishes) return;
  const proof = Object.freeze({
    asset: binding,
    edge: Object.freeze(checked.edge),
    site: checked.site,
    ...actual,
    contacts: Object.freeze([...actual.contacts]),
    ...(finishes && { finishes }),
  });
  displays.set(
    proof,
    () => !signal.aborted && journal.head() === full.head && current(journal, full),
  );
  return proof;
}
