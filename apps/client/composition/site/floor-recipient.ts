import { AssetRegistry } from "@scenurgy/asset-runtime";
import {
  placedFloorSupportQuery,
  sealAssetRecipe,
  validatePreparedAsset,
  type ProviderData,
  type BuiltAsset,
  type AssetBounds,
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
  type InstalledLayoutRegistry,
  type GenerationUnresolved,
  type PlacedFloorUseLease,
} from "@scenurgy/generation";
import { supportRelation } from "@scenurgy/settlement-pack";
import {
  restoreSite,
  restoreSiteFloorClearance,
  restoreSiteFloorUse,
  siteAuthority,
  siteContext,
  siteFloorForReceiver,
  siteGeneration,
  type SiteFloorUseDemand,
  type SiteInstallation,
} from "@scenurgy/settlement-pack/specialists";
import type {
  AssetBinding,
  Attempt,
  Proposal,
  RelationRecord,
  WorldHistoryReader,
  WorldJournal,
} from "@scenurgy/world";
import {
  floorRecipientOwner,
  floorRecipientRequest,
  wantsFloorRecipient,
  type FloorRecipientLink,
  type FloorRecipientRequest,
} from "./floor-recipient-contract";

type Operation = ReturnType<AssetRegistry["open"]>;
interface Prepared {
  readonly proposal: Proposal;
  readonly asset: AssetBinding;
  readonly site: Awaited<ReturnType<typeof restoreSite>>;
  readonly edge: RelationRecord;
  readonly receiver: Operation;
  readonly job: ProviderInput<ProviderData>;
  readonly dependency: Extract<Awaited<ReturnType<typeof readPlacedFloorUse>>, { kind: "Witness" }>;
  readonly lease?: PlacedFloorUseLease;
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

/** @param kit - Exact Site installation. @param link - Namespace-owned declared capability.
 * @returns A registry under this one frozen lock, never uploaded code or a catalog fallback. */
function installed(kit: SiteInstallation, link: FloorRecipientLink) {
  const { metadata } = kit;
  const ns = link.operation.pin.namespace + ":";
  if (
    link.operation.id !== link.provider ||
    ![link.provider, link.output, link.clearance, link.sourceField].every((x) =>
      x.startsWith(ns),
    ) ||
    !metadata.hasActiveProviderOutput(link.provider, link.output, siteContext) ||
    metadata.resolve(link.clearance, "operation", siteContext, "/floor/keep-clear").signature?.args
      .length !== 2 ||
    metadata.resolve(supportRelation, "operation", siteContext, "/floor/service").signature
      ?.relation?.traversal !== "direct"
  )
    throw Error("Wrong placed floor recipient installation");
  return new AssetRegistry(metadata, [link.operation]);
}

/** @param request - Original strict IR and decoded bounded hard operands.
 * @param snapshot - Exact before-publication state. @param kit - Installed catalog.
 * @param link - Exact nominated capability. @param intent - Original admitted hash.
 * @returns Original live donor and fresh receiver or no writing authority. */
function subjects(
  request: FloorRecipientRequest,
  snapshot: GenerationSnapshot,
  kit: SiteInstallation,
  link: FloorRecipientLink,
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

/** @param journal - Actual authenticated event/receipt index; live generation uses it as the writer.
 * @param source - Live original read or genuine read-only before-publication projection.
 * @param snapshot - Same original physical slice. @param request - Source re-admitted to the same hash.
 * @param intent - Exact accepted command identity hash. @param kit - Same Site edition.
 * @param link - Declared receiver. @param registry - Pinned native SDK caller.
 * @param signal - Fenced attempt or historical verification lifetime.
 * @param readback - Optional usual native render receipt for the already verified original Site.
 * @param live - True only while the authoritative World can issue its live floor read.
 * @returns Prepared native receiver and complete exact candidate, or no evidence. */
async function prepare(
  journal: WorldJournal,
  source: WorldHistoryReader,
  snapshot: GenerationSnapshot,
  request: FloorRecipientRequest,
  intent: string,
  kit: SiteInstallation,
  link: FloorRecipientLink,
  registry: AssetRegistry,
  signal: AbortSignal,
  live: boolean,
  readback?: Parameters<typeof restoreSite>[4],
): Promise<Prepared | GenerationUnresolved> {
  const subjectsOn = subjects(request, snapshot, kit, link, intent);
  if (!subjectsOn) return refuse("RejectedAssignment");
  const { donor, id, edge } = subjectsOn;
  const seen = await restoreSite(source, undefined, kit, undefined, readback);
  if (!current(source, snapshot)) return refuse("Stale");
  const floor = siteFloorForReceiver(seen, kit, donor, id, request.ir.scope);
  if (!floor) return refuse("IncompleteContext");

  /** @param v - Original absolute body or aisle. @returns Its full height above the pinned datum. */
  const volume = (v: FloorRecipientRequest["body"]) => ({
    min: [v.min[0], v.min[2]] as const,
    max: [v.max[0], v.max[2]] as const,
    height: v.max[1] - v.min[1],
  });
  const use: SiteFloorUseDemand = {
    ...floor,
    reader: { provider: link.provider, outputType: link.output },
    body: volume(request.body),
    keepClear: request.keepClear.map(volume),
  };
  // The opted-in geometry takes exact authored XYZ windows. Do not move a
  // body or its standing volume vertically to make a bad placement pass.
  const height = request.body.min[1];
  if ([request.body, ...request.keepClear].some((v) => height + (v.max[1] - height) !== v.max[1]))
    return refuse("Unsupported");
  let lease: PlacedFloorUseLease | undefined;
  if (live) {
    const certified = await restoreSiteFloorUse(journal, kit, use, { signal });
    if (certified.kind !== "Witness") return certified;
    if (certified.value.scope.min[1] !== height) return refuse("RejectedAssignment");
    lease = certified.value;
  } else {
    const measured = await restoreSiteFloorClearance(
      source,
      kit,
      { ...use, clearances: [use.body, ...use.keepClear] },
      { signal },
    );
    if (measured.kind !== "Witness") return measured;
    if (measured.height !== height) return refuse("RejectedAssignment");
  }
  const dependency = await readPlacedFloorUse(
    journal,
    snapshot,
    { metadata: kit.metadata, context: siteContext },
    use,
    height,
    use,
  );
  if (dependency.kind !== "Witness") return dependency;
  signal.throwIfAborted();
  if (!current(source, snapshot)) return refuse("Stale");

  const receiver = registry.open(request.fresh.type, link.provider, siteContext);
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

/** @param journal - Original World writer. @param kit - Pinned opted-in Site.
 * @param link - Genuine independent SDK operation. @param controls - Common coordinator
 * diagnostics and optional live Player worker/review policy.
 * @returns Existing World.Generate coordinator with a bounded, optional exact
 * registered branch. Ordinary genesis still uses its ordinary Site path. */
export function joinedFloorGeneration(
  journal: WorldJournal,
  kit: SiteInstallation,
  link: FloorRecipientLink,
  controls: Pick<GenerationCoordinatorOptions, "trace" | "observe"> & {
    readonly operation?: Parameters<typeof siteGeneration>[1];
    readonly ports?: Pick<
      NonNullable<Parameters<typeof siteGeneration>[2]>,
      "inspect" | "course" | "walkApproach"
    >;
    readonly explicitReview?: true;
  } = {},
) {
  const registry = installed(kit, link);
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
          const exact = request && subjects(request, snapshot, kit, link, ticket.intent.hash);
          if (!request || !exact || snapshot.head.parent) return;
          if (
            snapshot.view.byType(link.output, undefined, 100).some((owner) => {
              const asset = snapshot.view.asset(owner.id);
              return (
                asset?.frame === exact.donor.frame && Object.hasOwn(asset.recipe, link.sourceField)
              );
            })
          )
            return;
          return {
            world: snapshot.head.world,
            timeline: snapshot.head.timeline,
            continuity: ticket.ir.context.continuity,
            genesisTypes: [link.output],
            subjectGenesis: [],
            destroyIds: [],
            roles: [request.old.id, request.fresh.id],
            relationWrites: [exact.edge],
            assetBindings: [
              {
                owner: exact.id,
                frame: exact.donor.frame,
                provider: link.provider,
                packageDigest: link.operation.pin.digest,
              },
            ],
          };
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
          const checked = await prepare(
            journal,
            journal,
            ctx.snapshot,
            request,
            source.hash,
            kit,
            link,
            registry,
            ctx.signal,
            true,
          );
          if ("kind" in checked) return checked;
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

/** Verified actual render data and contact labels, not a native runtime body. */
export interface JoinedFloorDisplayProof {
  readonly asset: AssetBinding;
  readonly edge: RelationRecord;
  readonly contacts: readonly LocalId[];
  readonly geometry: BuiltAsset;
  readonly bounds: AssetBounds;
  readonly site: Awaited<ReturnType<typeof restoreSite>>;
}

const displays = new WeakMap<JoinedFloorDisplayProof, () => boolean>();

/** @param proof - Exact reader-issued display, not a saved object with similar fields.
 * @returns Whether the original verified actor and Site may still be displayed. */
export const joinedFloorDisplayCurrent = (proof: JoinedFloorDisplayProof) =>
  displays.get(proof)?.() === true;

/** @param checked - Reprepared exact independent recipient and its native floor evidence.
 * @param signal - Current proof lifetime. @returns Actual support contacts and CPU-owned mesh. */
async function measurePrepared(checked: Prepared, signal: AbortSignal) {
  const binding = checked.asset;
  const prepared = validatePreparedAsset(binding.recipe);
  const built = await checked.receiver.build(
    { prepared, level: 0, token: checked.job.token, budget: checked.job.budget },
    { signal },
  );
  if (
    built.kind !== "Witness" ||
    !prepared.construction.supports.some((p) => p.required && p.mode === "requiresSupport")
  )
    return;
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
  if (measured.kind !== "Witness") return;
  return { geometry: built.value, bounds: measured.bounds, contacts: measured.contacts };
}

export type JoinedFloorReview = NonNullable<Parameters<InstalledLayoutRegistry["handle"]>[3]> & {
  readonly ir: GenerationIR;
  readonly edge: RelationRecord;
  readonly contacts: readonly LocalId[];
};

/** @param journal - Exact live opted-in Player World, not a recovered fork.
 * @param kit - Same trusted catalog. @param link - Installed sender/receiver contract.
 * @param command - Original plain JSON with independently checked World identity.
 * @param signal - Review lifetime, no World mutation.
 * @returns Same ordinary review envelope plus the measured recipient contact/edge. */
export async function reviewJoinedFloorRecipient(
  journal: WorldJournal,
  kit: SiteInstallation,
  link: FloorRecipientLink,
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
  if (!request || !subjects(request, snap, kit, link, admitted.hash)) return;
  const reconstructed = await new GenerationGateway(
    kit.metadata,
    siteAuthority(snap.head, kit),
  ).admit(request.wire);
  if (reconstructed.kind !== "Admitted" || reconstructed.hash !== admitted.hash) return;
  const checked = await prepare(
    journal,
    journal,
    snap,
    request,
    admitted.hash,
    kit,
    link,
    installed(kit, link),
    signal,
    false,
  );
  if ("kind" in checked) return;
  const actual = await measurePrepared(checked, signal);
  signal.throwIfAborted();
  if (!actual || !stillCurrent()) return;
  return Object.freeze({
    ...snap,
    hash: admitted.hash,
    ir: admitted.ir,
    edge: Object.freeze(checked.edge),
    contacts: Object.freeze([...actual.contacts]),
  });
}

/** @param journal - Fully recovered original World. @param kit - Same installed lock.
 * @param link - Same independent receiver contract. @param id - Published actor.
 * @param signal - Cold verification lifetime.
 * @param readback - Optional ordinary near readback of the verified retained Site.
 * @returns The restored actor and exact joined relation after rechecking both
 * independent geometries. No retained site edge is ignored; the full recent
 * batch must equal the three proven events over the original checked Site. */
export async function restoreJoinedFloorRecipient(
  journal: WorldJournal,
  kit: SiteInstallation,
  link: FloorRecipientLink,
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
  const value: unknown = Object.entries(binding.recipe).find(
    ([key]) => key === link.sourceField,
  )?.[1];
  if (!before || typeof value !== "string" || value.length > 16_384) return;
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
  if (!request || request.wire !== value || floorRecipientOwner(link, original.hash) !== id) return;

  const checked = await prepare(
    journal,
    before.source,
    beforeSnapshot,
    request,
    original.hash,
    kit,
    link,
    installed(kit, link),
    signal,
    false,
    readback,
  );
  if (
    "kind" in checked ||
    canonicalJson(checked.proposal.events) !== canonicalJson(birth.events) ||
    canonicalJson(checked.proposal.bindings) !== canonicalJson(birth.outcome.bindings) ||
    canonicalJson(checked.asset) !== canonicalJson(binding)
  )
    return;
  const actual = await measurePrepared(checked, signal);
  if (
    !actual ||
    !full.view
      .relations(checked.edge.from, supportRelation, "out", undefined, 100)
      .some((edge) => edge.to === id) ||
    !current(journal, full)
  )
    return;
  const proof = Object.freeze({
    asset: binding,
    edge: Object.freeze(checked.edge),
    site: checked.site,
    ...actual,
    contacts: Object.freeze([...actual.contacts]),
  });
  displays.set(
    proof,
    () => !signal.aborted && journal.head() === full.head && current(journal, full),
  );
  return proof;
}
