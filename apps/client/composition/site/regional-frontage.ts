import { hasScopedReleaseWriter } from "./regional-window-write-contract";
import type { AttachmentPort } from "@scenurgy/asset-sdk";
import {
  author,
  canonicalHash,
  canonicalJson,
  freezeData,
  GenerationGateway,
  parseDurableId,
  parseLocalId,
  parseSymbol,
  planarOverlaps,
  planarTicks,
  type DurableId,
  type GenerationDraft,
  type GenerationIR,
  type LocalId,
  type PlanarBounds,
  type Vec3,
} from "@scenurgy/contracts";
import type { GenerationExecution, GenerationSnapshot } from "@scenurgy/generation";
import { siteRoot, type Cell } from "@scenurgy/settlement-pack";
import {
  readEmbeddedBearingLimits,
  type EmbeddedBearingLimits,
} from "@scenurgy/settlement-pack/transport/embedded-bearing";
import {
  siteAuthority,
  siteContext,
  siteGeneration,
  type SiteInstallation,
  type SiteProviderPack,
} from "@scenurgy/settlement-pack/specialists";
import {
  occupiedAssetBounds,
  WorldFault,
  type AssetBinding,
  type ConstraintWitness,
  type PlanarReservationUse,
  type Proposal,
  type WorldHead,
  type WorldJournal,
  type WorldHistoryReader,
} from "@scenurgy/world";
import { settlementHoldSitePack } from "../settlement-hold";
import { routeConnect } from "../transport/native-connect-contract";
import { bindNativeConnection } from "../transport/native-connect-stock";
import { inspectHeldSettlementBearing, type RegionalBearingServices } from "./regional-bearing";
import { hasEmbeddedBearing, raisedPavementSide, regionalEmbeddedEdition } from "./regional-grade";
import type { retainedRegionalPairEdition } from "./regional-pair-profile";
import type { ReceiveVerifiedRegionalPrior } from "./regional-sequence-contract";
import { regionalThroughSeamSitePack } from "./regional-seam";

const namespace = "regionfrontage";
const version = "1.0.0";
const edition = "site:held-frontage/v1";
const op = parseSymbol(namespace + ":realize", "");
const evidenceType = parseSymbol(namespace + ":OwnedEdge", "");
const contract = parseSymbol(namespace + ":DrySide", "");
const carrierRole = parseLocalId("carrier", "");
const pavement = parseLocalId("pavement", "");
const attachment = parseLocalId("frontage", "");

/** A dormant semantic capability, independent of any display, editor or
 * worker registration. The explicit host can link it to an installation
 * that already contains centered holds and checked native Routes stock. */
export const regionalFrontageSitePack: SiteProviderPack = freezeData({
  namespace,
  version,
  recipes: [],
  symbols: [
    {
      id: op,
      kind: "operation",
      label: "Realize an independently verified held regional frontage",
      signature: {
        args: [{ kind: "entity" }, { kind: "text" }, { kind: "text" }],
        result: { kind: "boolean" },
      },
    },
    { id: evidenceType, kind: "type", label: "Append-only owned regional edge evidence" },
    { id: contract, kind: "value", label: "Measured dry side pavement aperture" },
  ],
});
const unsupported = { kind: "Unresolved", reason: "Unsupported" } as const;
const incomplete = { kind: "Unresolved", reason: "IncompleteContext" } as const;
const stale = { kind: "Unresolved", reason: "Stale" } as const;
const rejected = { kind: "Unresolved", reason: "RejectedAssignment" } as const;
const object = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === "object" && !Array.isArray(v);
const available = (kit: SiteInstallation) =>
  !!kit.metadata.packPin(routeConnect.namespace) &&
  kit.metadata.packPin(namespace)?.version.startsWith(version + "-") === true &&
  kit.metadata
    .packPin(settlementHoldSitePack.namespace)
    ?.version.startsWith(settlementHoldSitePack.version + "-") === true;
const current = (world: WorldHistoryReader, read: GenerationSnapshot, signal: AbortSignal) =>
  !signal.aborted && world.head() === read.head && world.read() === read.view;
const wants = (ir: GenerationIR) =>
  ir.constraints.some(({ expression }) => expression.kind === "call" && expression.op === op);

type Checked = NonNullable<Awaited<ReturnType<typeof measure>>>;
async function measure(
  journal: WorldHistoryReader,
  kit: SiteInstallation,
  before: GenerationSnapshot,
  hold: DurableId,
  widthMm: number,
  services: RegionalBearingServices,
  signal: AbortSignal,
  {
    restored,
    lotSource,
    receiveVerifiedPrior,
    raisedLotSource,
    companion,
    embedded,
  }: {
    readonly restored?: AssetBinding;
    readonly lotSource?: true;
    readonly raisedLotSource?: true;
    readonly receiveVerifiedPrior?: ReceiveVerifiedRegionalPrior;
    readonly companion?: AssetBinding;
    readonly embedded?: EmbeddedBearingLimits;
  } = {},
) {
  if (!current(journal, before, signal) || (embedded && (!hasEmbeddedBearing(kit) || lotSource)))
    return;
  const through = kit.metadata
    .packPin(regionalThroughSeamSitePack.namespace)
    ?.version.startsWith(regionalThroughSeamSitePack.version + "-");
  const stock = await inspectHeldSettlementBearing(journal, kit, hold, widthMm, services, signal, {
    ...(restored && { restored }),
    ...(lotSource && { lotSource }),
    ...(raisedLotSource && { raisedLotSource }),
    ...(receiveVerifiedPrior && { receiveVerifiedPrior }),
    ...(through && { through: true }),
    ...(companion && { companion }),
    ...(embedded && { embedded }),
  });
  if (!current(journal, before, signal) || stock.kind !== "BearingCandidate") return;
  const { frontage, liveClaims, tract, evidence, seam } = stock;
  const [near, far] = stock.layouts;
  if (!frontage || !liveClaims || !tract || !near || !far || (through && !seam)) return;
  const source = before.view.asset(tract);
  if (!source || source.recipe.digest !== evidence.sourceRecipe) return;
  const key = await canonicalHash({ edition, catalog: before.head.catalog, tract, hold });
  const owner = parseDurableId(namespace + ":" + key, "");
  // This identity belongs to the edge, not to the Director dispatch nonce.
  // Reapplying an equal or narrower request cannot buy a second owner.
  if (
    !current(journal, before, signal) ||
    (restored ? restored.owner !== owner : !!before.view.entity(owner))
  )
    return;
  const { fromMm, toMm, edge } = evidence;
  const [x, z] = fromMm;
  const bounds: PlanarBounds =
    edge.axis === 0
      ? {
          min: [x / 1000, (z - widthMm / 2) / 1000],
          max: [toMm[0] / 1000, (z + widthMm / 2) / 1000],
        }
      : {
          min: [(x - widthMm / 2) / 1000, z / 1000],
          max: [(x + widthMm / 2) / 1000, toMm[1] / 1000],
        };
  const ticks = planarTicks(bounds, "/regional/frontage/bounds");
  const claims = liveClaims
    .filter((c) => planarOverlaps(ticks, planarTicks(c.bounds, "/regional/frontage/claim")))
    .map((c) => c.id)
    .sort();
  // Exact independently measured rectangle; the core journal's existing
  // Reservation.Use certifies cover and disjointness. This profile takes
  // at most eight contributing claims and never cites an incidental one.
  if (!claims.length || claims.length > 8) return;
  const point: Vec3 = [
    (frontage.worldMm[0] - evidence.originMm[0]) / 1000,
    frontage.worldMm[1] / 1000,
    (frontage.worldMm[2] - evidence.originMm[1]) / 1000,
  ];
  const [dx, dz] = frontage.outward;
  const q = Math.SQRT1_2;
  const port: AttachmentPort = {
    id: attachment,
    part: pavement,
    version: 1,
    contract: embedded ? raisedPavementSide : contract,
    required: true,
    tolerance: 0.001,
    pose: {
      position: point,
      rotation: dx ? [0, dx * q, 0, q] : dz > 0 ? [0, 0, 0, 1] : [0, 1, 0, 0],
    },
    clearance: {
      min: [-frontage.widthMm / 2000, 0, 0],
      max: [frontage.widthMm / 2000, frontage.headroomMm / 1000, 0.125],
    },
  };
  const proof = await canonicalHash({
    edition: embedded ? regionalEmbeddedEdition : edition,
    bearing: stock.digest,
    frontage,
    bounds,
    claims,
    port,
    ...(seam && { seam }),
  });
  if (!current(journal, before, signal)) return;
  return { stock, near, far, source, owner, claims, bounds, frontage, port, proof, seam };
}

export function regionalFrontageDraft(
  head: WorldHead,
  commandId: DurableId,
  hold: DurableId,
  checked: Pick<Checked, "source" | "bounds" | "proof">,
): GenerationDraft {
  const { source, bounds, proof } = checked;
  return {
    schemaVersion: 1,
    op: "World.Generate",
    world: head.world,
    timeline: head.timeline,
    catalog: head.catalog,
    commandId,
    seed: head.seed,
    expectedRevision: head.revision,
    context: siteContext,
    scope: {
      frame: source.frame,
      unit: "m",
      min: [bounds.min[0], -64, bounds.min[1]],
      max: [bounds.max[0], 256, bounds.max[1]],
    },
    commit: { extent: "declaredRoles", evidence: "staticGeometry", allowPartial: false },
    entities: [
      { id: carrierRole, type: siteRoot, reuse: "existing-only", worldRef: source.owner },
      { id: routeConnect.role, type: routeConnect.type, reuse: "new" },
    ],
    constraints: [author.require(attachment, op, author.ref(routeConnect.role), hold, proof)],
  };
}

async function bind(
  kit: SiteInstallation,
  head: WorldHead,
  intent: string,
  hold: DurableId,
  widthMm: number,
  checked: Checked,
  joint?: typeof retainedRegionalPairEdition,
) {
  const pin = kit.metadata.packPin(routeConnect.namespace);
  if (!pin) return;
  const { owner, near, far, source, stock, frontage, port, claims, bounds, proof, seam } = checked;
  const profile = stock.embedded;
  if (joint && !profile) return;
  const retainedEdition = joint ?? (profile ? regionalEmbeddedEdition : edition);
  const course = await bindNativeConnection(
    head,
    intent,
    pin.digest,
    owner,
    { parts: { [pavement]: { id: owner, ...near.stock.layer } }, fingerprint: stock.digest },
    {
      version: 1,
      source: source.owner,
      sourceRecipe: source.recipe.digest,
      demand: {
        edition: retainedEdition,
        hold,
        widthMm,
        frontage,
        ...(profile && { embedded: profile.limits }),
        ...(seam && { seam: { shared: seam.shared, edge: seam.edge, originMm: seam.originMm } }),
      },
      witness: proof,
    },
    routeConnect,
    {
      coarse: {
        parts: { [pavement]: { id: owner, ...far.stock.layer } },
        fingerprint: stock.digest,
      },
      ports: [port, ...(seam?.sides.map((s) => s.port) ?? [])],
    },
  );
  const [x, z] = stock.evidence.originMm;
  const asset: AssetBinding = {
    ...course.asset,
    pose: { position: [x / 1000, 0, z / 1000], rotation: [0, 0, 0, 1] },
  };
  const placed = occupiedAssetBounds(asset);
  if (
    [0, 2].some(
      (axis) =>
        Number(placed.min[axis]) < bounds.min[axis === 0 ? 0 : 1] ||
        Number(placed.max[axis]) > bounds.max[axis === 0 ? 0 : 1],
    )
  )
    return;
  const used: PlanarReservationUse = {
    id: owner,
    obligation: hold,
    frame: source.frame,
    bounds,
    claims,
    witness: stock.evidence.claimDigest,
    recipe: asset.recipe.digest,
    catalog: head.catalog,
    verifiedRevision: head.revision + 1,
  };
  // Constraint.Append requires a live prior subject. Record the new edge on
  // its original terrain owner, with the real road asset and typed aperture
  // bound atomically in the same batch rather than granting a dummy entity.
  const data = freezeData({
    edition: retainedEdition,
    hold,
    owner,
    road: asset.recipe.digest,
    frontage,
    ...(profile && { embedded: profile }),
    proof,
    ...(seam && { seam }),
  });
  const witness = {
    schemaVersion: 1 as const,
    owner: source.owner,
    type: evidenceType,
    catalog: head.catalog,
    revision: used.verifiedRevision,
    intent,
    data,
    digest: await canonicalHash(data),
  };
  const proposal: Proposal = {
    bindings: { [carrierRole]: source.owner, [routeConnect.role]: owner },
    events: [
      { kind: "Reservation.Use", use: used },
      { kind: "Entity.Genesis", entity: { id: owner, types: [routeConnect.type] } },
      { kind: "Asset.Bind", binding: asset },
      { kind: "Constraint.Append", constraint: witness },
    ],
  };
  return {
    ...course,
    asset,
    used,
    proposal,
    witness,
    pin,
    frontage,
    seam,
    ...(profile && { embedded: profile }),
  };
}

/** Exact host-held approval; typing or copying its command is not permission. */
export interface RegionalFrontageReview {
  readonly kind: "Review";
  /** Optional, explicitly reviewed co-born constituents of one release. */
  readonly companions?: readonly DurableId[];
  readonly hash: string;
  readonly command: string;
  readonly owner: DurableId;
  readonly hold: DurableId;
}
const reviews = new WeakMap<
  RegionalFrontageReview,
  {
    readonly journal: WorldJournal;
    readonly before: GenerationSnapshot;
    readonly kit: SiteInstallation;
    readonly specialize: (base: GenerationExecution) => GenerationExecution;
  }
>();

/** One mutually authenticated body proposed alongside the primary road. */
export interface MeasuredRegionalCompanion {
  /** Explicit new role in the admitted draft, not an existing entity slot. */
  readonly role: LocalId;
  /** Exact active output type advertised by its installed native provider. */
  readonly type: NonNullable<AssetBinding["recipe"]["outputType"]>;
  /** Durable binding sealed after independent physical readback. */
  readonly asset: AssetBinding;
  /** Its disjoint prescribed use of the same already-live obligation. */
  readonly used: PlanarReservationUse;
}

/** Common literal payload for the same held-road F11 authority. Concrete
 * optional profiles contribute bounded observations and a replay factory. */
export interface PreparedRegionalRoad
  extends Pick<Checked, "owner" | "source" | "bounds" | "claims" | "proof"> {
  readonly protect?: readonly AssetBinding[];
  /** Trusted composed draft; the original frontage operation must still be present. */
  readonly draft?: (head: WorldHead, commandId: DurableId, hold: DurableId) => GenerationDraft;
  readonly assemble: (
    head: WorldHead,
    intent: string,
  ) => Promise<
    | (Pick<
        NonNullable<Awaited<ReturnType<typeof bind>>>,
        "asset" | "used" | "proposal" | "pin" | "contacts" | "levels"
      > & {
        readonly witness: ConstraintWitness;
        readonly companions?: readonly MeasuredRegionalCompanion[];
      })
    | undefined
  >;
}

/** Verify routes and occupancy before requesting explicit approval, then
 * fence the exact same snapshot and remeasure during independent F11.
 * The optional retaining envelope needs its own immutable catalog and
 * exact numeric limits. Omission keeps the historic level profile. */
export function reviewRegionalFrontage(
  journal: WorldJournal,
  kit: SiteInstallation,
  hold: DurableId,
  widthMm: number,
  commandId: DurableId,
  services: RegionalBearingServices,
  signal: AbortSignal,
  retaining?: EmbeddedBearingLimits,
) {
  // This edition permits only the co-born road and dwelling from its
  // explicit live effect lease, never a road-only use of that hold.
  if (hasScopedReleaseWriter(kit.metadata)) return Promise.resolve(unsupported);
  const embedded = readEmbeddedBearingLimits(retaining);
  if (retaining !== undefined && (!embedded || !hasEmbeddedBearing(kit)))
    return Promise.resolve(unsupported);
  return reviewVerifiedRegionalRoad(
    journal,
    kit,
    hold,
    commandId,
    async (before, checkSignal) => {
      const checked = await measure(
        journal,
        kit,
        before,
        hold,
        widthMm,
        services,
        checkSignal,
        embedded && { embedded },
      );
      return (
        checked && {
          ...checked,
          assemble: (head, intent) => bind(kit, head, intent, hold, widthMm, checked),
        }
      );
    },
    signal,
  );
}

/** Same previously used journal writer, independently causal replay and
 * exact allow-list. A geometry specialist does not become a second writer.
 * @param journal - Live World. @param kit - Exact installed edition.
 * @param hold - Named source obligation. @param commandId - Explicit dispatch identity.
 * @param measurePrepared - Installed trusted geometry callback, not Director JSON.
 * @param signal - Review lifetime. @returns Exact review or a refusal. */
export async function reviewVerifiedRegionalRoad(
  journal: WorldJournal,
  kit: SiteInstallation,
  hold: DurableId,
  commandId: DurableId,
  measurePrepared: (
    before: GenerationSnapshot,
    signal: AbortSignal,
  ) => Promise<PreparedRegionalRoad | undefined>,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  const before = journal.snapshot();
  const { head, view } = before;
  if (!available(kit) || head.catalog !== kit.metadata.lock || head.parent) return unsupported;
  const checked = await measurePrepared(before, signal);
  signal.throwIfAborted();
  if (!current(journal, before, signal)) return stale;
  if (!checked) return incomplete;
  const draftInput = checked.draft
    ? checked.draft(head, commandId, hold)
    : regionalFrontageDraft(head, commandId, hold, checked);
  const admission = await new GenerationGateway(kit.metadata, siteAuthority(head, kit)).admit(
    draftInput,
  );
  if (!current(journal, before, signal)) return stale;
  if (admission.kind !== "Admitted" || !wants(admission.ir)) return unsupported;
  const assembled = await checked.assemble(head, admission.hash);
  if (!current(journal, before, signal)) return stale;
  if (!assembled) return incomplete;
  // Capture only the immutable draft, final events and exact grant. The
  // dropped verification buffers do not stay resident behind a review UI.
  const { owner, source } = checked;
  const { asset, used, proposal, witness, pin } = assembled;
  const companions = assembled.companions ?? [];
  const provenClaims = new Set(checked.claims);
  // A composed release may add only checked co-born bodies covered by
  // the very same live prior obligation. No second occupancy grant, prior
  // consumer ID, or unrelated dormant provider can leak into the allowlist.
  if (
    companions.length > 1 ||
    companions.some(
      (part) =>
        part.asset.owner === owner ||
        part.asset.owner !== part.used.id ||
        part.asset.recipe.outputType !== part.type ||
        part.asset.recipe.digest !== part.used.recipe ||
        part.asset.frame !== asset.frame ||
        part.used.frame !== used.frame ||
        part.used.obligation !== used.obligation ||
        part.used.witness !== used.witness ||
        part.used.catalog !== head.catalog ||
        part.asset.recipe.catalog !== head.catalog ||
        part.used.verifiedRevision !== used.verifiedRevision ||
        part.role === carrierRole ||
        part.role === routeConnect.role ||
        !admission.ir.entities.some(
          ({ id, reuse, type }) => id === part.role && reuse === "new" && type === part.type,
        ) ||
        !kit.metadata.hasActiveProviderOutput(
          part.asset.recipe.provider,
          part.type,
          admission.ir.context,
        ) ||
        kit.metadata.packPin(part.asset.recipe.provider.split(":")[0] ?? "")?.digest !==
          part.asset.recipe.packageDigest ||
        !part.used.claims.every((id) => provenClaims.has(id)) ||
        proposal.bindings[part.role] !== part.asset.owner ||
        !!view.entity(part.asset.owner),
    )
  )
    return rejected;
  const parts = [{ role: routeConnect.role, type: routeConnect.type, asset, used }, ...companions];
  const receipt = freezeData({
    kind: "Review" as const,
    owner,
    hold,
    hash: admission.hash,
    command: canonicalJson(draftInput),
    ...(companions.length && { companions: companions.map(({ asset }) => asset.owner) }),
  });
  reviews.set(receipt, {
    journal,
    before,
    kit,
    specialize: (base) => ({
      specialist: "regionfrontage:verified",
      authorize(ticket, snapshot, delivery) {
        if (!wants(ticket.ir)) return base.authorize(ticket, snapshot, delivery);
        if (
          ticket.intent.hash !== admission.hash ||
          snapshot.head !== head ||
          snapshot.view !== view
        )
          return;
        return {
          world: head.world,
          timeline: head.timeline,
          continuity: ticket.ir.context.continuity,
          genesisTypes: parts.map(({ type }) => type),
          subjectGenesis: [],
          destroyIds: [],
          roles: [carrierRole, ...parts.map(({ role }) => role)],
          relationWrites: [],
          assetBindings: parts.map(({ asset }, i) => ({
            owner: asset.owner,
            frame: asset.frame,
            provider: i === 0 ? routeConnect.provider : asset.recipe.provider,
            packageDigest: i === 0 ? pin.digest : asset.recipe.packageDigest,
          })),
          planarUses: parts.map(
            ({ used: { id, obligation, frame, bounds, claims, witness, recipe } }) => ({
              id,
              obligation,
              frame,
              bounds,
              claims,
              witness,
              recipe,
            }),
          ),
          constraintWrites: [{ owner: source.owner, type: witness.type }],
        };
      },
      async solve(context) {
        if (!wants(context.ticket.ir)) return base.solve(context);
        return current(journal, before, context.signal) ? { kind: "Candidate", proposal } : stale;
      },
      async verify(result, context) {
        if (!wants(context.ticket.ir)) return base.verify(result, context);
        if (result.before !== view || !current(journal, before, context.signal)) return stale;
        if (result.resultingCatalog !== head.catalog) return rejected;
        const again = await measurePrepared(context.snapshot, context.signal);
        if (!current(journal, before, context.signal)) return stale;
        if (!again) return incomplete;
        const replay = await again.assemble(head, admission.hash);
        if (!current(journal, before, context.signal)) return stale;
        return replay &&
          canonicalJson(result.proposal) === canonicalJson(replay.proposal) &&
          parts.every(({ asset, used }) => {
            const bound = result.after.asset(asset.owner);
            const fulfilled = result.after.reservationUse(asset.owner);
            return (
              bound !== undefined &&
              fulfilled !== undefined &&
              canonicalJson(bound) === canonicalJson(asset) &&
              canonicalJson(fulfilled) === canonicalJson(used)
            );
          }) &&
          result.before.asset(source.owner) === result.after.asset(source.owner) &&
          (again.protect ?? []).every(
            (prior) =>
              result.before.asset(prior.owner) === prior &&
              result.after.asset(prior.owner) === prior,
          ) &&
          again.claims.every(
            (id) => result.before.reservation(id) === result.after.reservation(id),
          ) &&
          [...provenClaims].every(
            (id) => result.before.reservation(id) === result.after.reservation(id),
          )
          ? true
          : rejected;
      },
      committed(outcome, context) {
        if (!wants(context.ticket.ir)) return base.committed?.(outcome, context);
      },
    }),
  });
  return receipt;
}

/** Explicit reviewed publication through the existing Site GenerationCoordinator. */
export async function submitRegionalFrontage(
  journal: WorldJournal,
  review: RegionalFrontageReview,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  const entry = reviews.get(review);
  if (entry?.journal !== journal) return stale;
  const handler = await siteGeneration(journal, undefined, {
    installation: entry.kit,
    compose: entry.specialize,
    finalizeUnpublishedReview: (ticket) => ticket.intent.hash === review.hash,
  });
  try {
    return await handler.handle(review.command, signal, { ...entry.before, hash: review.hash });
  } catch (error) {
    if (
      error instanceof WorldFault &&
      (error.code === "StaleRevision" || error.code === "StaleObservation")
    )
      return stale;
    throw error;
  }
}

/** Rebuild the exact historical admitted demand, both native tiers and the
 * receiver port before returning any runtime-ready asset. The option cannot
 * restore a copied route, establish vacant terrain, or admit a second writer. */
export function restoreRegionalFrontage(
  journal: WorldJournal,
  kit: SiteInstallation,
  owner: DurableId,
  services: RegionalBearingServices,
  signal: AbortSignal,
  lotSource?: true,
  companion?: AssetBinding,
) {
  return reopenRegionalFrontage(journal, kit, owner, services, signal, {
    ...(lotSource && { lotSource }),
    ...(companion && { companion }),
  });
}

/** Recover only the exact raised receiver and its original lot soil. The
 * old level-ramp or general Continue caller cannot acquire this profile
 * by supplying a truthy flag or an apparent world elevation.
 * @param journal - Authoritative current or replay view. @param kit - Exact producing catalog.
 * @param owner - Actual raised road. @param services - Shared signed reader. @param signal - Scope lifetime.
 * @param companion - An exact live already committed lot during readback, never a tentative owner. */
export function restoreRaisedFrontageForLot(
  journal: WorldJournal,
  kit: SiteInstallation,
  owner: DurableId,
  services: RegionalBearingServices,
  signal: AbortSignal,
  companion?: AssetBinding,
) {
  return reopenRegionalFrontage(journal, kit, owner, services, signal, {
    raisedLotSource: true,
    ...(companion && { companion }),
  });
}

async function reopenRegionalFrontage(
  journal: WorldJournal,
  kit: SiteInstallation,
  owner: DurableId,
  services: RegionalBearingServices,
  signal: AbortSignal,
  {
    lotSource,
    raisedLotSource,
    companion,
  }: {
    readonly lotSource?: true;
    readonly raisedLotSource?: true;
    readonly companion?: AssetBinding;
  },
) {
  const before = journal.snapshot();
  const { head, view } = before;
  const bound = view.asset(owner),
    used = view.reservationUse(owner),
    born = journal.birthBatch(owner);
  if (
    !available(kit) ||
    !bound ||
    !used ||
    !born ||
    head.parent ||
    head.catalog !== kit.metadata.lock ||
    bound.recipe.catalog !== head.catalog ||
    bound.recipe.provider !== routeConnect.provider ||
    bound.recipe.outputType !== routeConnect.type ||
    bound.recipe.dependencyFingerprint !== born.outcome.hash ||
    bound.recipe.digest !== used.recipe ||
    used.verifiedRevision !== born.revision ||
    view.entity(owner)?.status !== "live" ||
    born.outcome.bindings[routeConnect.role] !== owner
  )
    return;
  const stored = bound.recipe.construction;
  if (!object(stored) || !object(stored.routeConnect) || !object(stored.routeConnect.demand))
    return;
  const { edition: type, widthMm, hold } = stored.routeConnect.demand;
  if (hold !== used.obligation || typeof widthMm !== "number") return;
  const embedded = readEmbeddedBearingLimits(stored.routeConnect.demand.embedded);
  if (
    type === edition
      ? stored.routeConnect.demand.embedded !== undefined || raisedLotSource
      : type !== regionalEmbeddedEdition || !embedded || lotSource
  )
    return;
  const checked = await measure(journal, kit, before, used.obligation, widthMm, services, signal, {
    restored: bound,
    ...(lotSource && { lotSource }),
    ...(raisedLotSource && { raisedLotSource }),
    ...(companion && { companion }),
    ...(embedded && { embedded }),
  });
  if (!checked) return;
  const prior = { ...head, revision: born.priorRevision };
  const input = regionalFrontageDraft(prior, born.outcome.commandId, used.obligation, checked);
  const admitted = await new GenerationGateway(kit.metadata, siteAuthority(prior, kit)).admit(
    input,
  );
  if (admitted.kind !== "Admitted" || admitted.hash !== born.outcome.hash) return;
  const result = await bind(kit, prior, admitted.hash, used.obligation, widthMm, checked);
  if (
    result &&
    current(journal, before, signal) &&
    canonicalJson(result.proposal.events) === canonicalJson(born.events) &&
    canonicalJson(result.proposal.bindings) === canonicalJson(born.outcome.bindings) &&
    canonicalJson(result.asset) === canonicalJson(bound)
  )
    return {
      ...result,
      ...((lotSource || raisedLotSource) &&
        checked.stock.lotSource && {
          lotSource: checked.stock.lotSource,
          liveClaims: checked.stock.liveClaims,
          roadTiers: [checked.near.stock.layer, checked.far.stock.layer] as const,
          roadOriginMm: checked.stock.evidence.originMm,
          roadPages: checked.stock.evidence.pages,
        }),
    };
  return undefined;
}

/** A read-only preliminary refusal uses the exact current bound recipe,
 * never a caller supplied copy. A match is not proof; complete F11 cold
 * geometry and event reconstruction is still mandatory before any return.
 * @param input - Current recipe's optional seam discriminator.
 * @param region - Consumer's one coarse region. @param origin - Local X/Z millimetres.
 * @returns Whether it is worth reading the original scoped native pages. */
function couldReadSeam(input: unknown, region: Cell, origin: Cell) {
  if (!object(input) || !object(input.routeConnect) || !object(input.routeConnect.demand))
    return false;
  const { seam } = input.routeConnect.demand;
  if (!object(seam) || !object(seam.edge) || !Array.isArray(seam.originMm)) return false;
  const sameAddress = (at: unknown) =>
    Array.isArray(at) && at.length === 2 && at[0] === region[0] && at[1] === region[1];
  if (!sameAddress(seam.edge.lower) && !sameAddress(seam.edge.upper)) return false;
  const [x, , z] = seam.originMm as unknown[];
  const nearby = (point: unknown, local: number) =>
    typeof point === "number" && Number.isSafeInteger(point) && Math.abs(point - local) <= 64_000;
  return nearby(x, origin[0]) && nearby(z, origin[1]);
}

/** Reopen one actual adjacent region's through receipt without creating a
 * separate overlap owner. Only an already retained exact road and its
 * pinned original Terrain/claim/ports can qualify.
 * @param journal - Current or cold exact World.
 * @param kit - Pinned compatible seam installation.
 * @param road - Actual existing World road owner, not a selected candidate.
 * @param region - One incident coarse address; order cannot change the same cut.
 * @param originMm - Consumer frame origin in exact signed X/Z millimetres.
 * @param services - Existing scoped Worker, optional paired advisory seat jobs.
 * @param signal - Lifetime. @param companion - Optional exact existing same-hold dwelling.
 * @returns Small side-specific SDK receipt and common authority, or no result. */
export async function readRegionalThroughSeam(
  journal: WorldJournal,
  kit: SiteInstallation,
  road: DurableId,
  region: Cell,
  originMm: Cell,
  services: RegionalBearingServices,
  signal: AbortSignal,
  companion?: AssetBinding,
) {
  const localOrigin: Cell = [originMm[0], originMm[1]];
  const address: Cell = [region[0], region[1]];
  if (!localOrigin.every(Number.isSafeInteger) || !address.every(Number.isSafeInteger))
    return undefined;
  const before = journal.snapshot();
  if (!couldReadSeam(before.view.asset(road)?.recipe.construction, address, localOrigin))
    return undefined;
  const retained = await restoreRegionalFrontage(
    journal,
    kit,
    road,
    services,
    signal,
    undefined,
    companion,
  );
  if (!retained?.seam || !current(journal, before, signal)) return undefined;
  const seam = retained.seam;
  const side = seam.sides.find(
    ({ region }) => region[0] === address[0] && region[1] === address[1],
  );
  if (!side) return undefined;
  // Absolute WebGL/Havok positions are never narrowed. The two sides can
  // independently use different resident page anchors and meet at the same
  // physical World millimetres when their local translation is added back.
  const dx = seam.originMm[0] - localOrigin[0],
    dz = seam.originMm[2] - localOrigin[1];
  if (![dx, dz].every((n) => Number.isSafeInteger(n) && Math.abs(n) <= 64_000)) return undefined;
  const posM: Vec3 = [dx / 1000, seam.originMm[1] / 1000, dz / 1000];
  return freezeData({
    owner: road,
    recipe: retained.asset.recipe.digest,
    carrier: retained.witness.owner,
    commitment: retained.witness.digest,
    use: retained.used.id,
    seam: seam.shared,
    worldMm: seam.originMm,
    clearMm: seam.clearMm,
    region: side.region,
    page: side.page,
    terrain: side.originalTerrain,
    ownSupport: side.ground,
    direction: side.direction,
    localOrigin,
    port: { ...side.port, pose: { ...side.port.pose, position: posM } },
  });
}

/** Same physical preparation and binding used by the opted-in joint writer. */
export { measure as measureHeldRegionalFrontage, bind as bindHeldRegionalFrontage };
