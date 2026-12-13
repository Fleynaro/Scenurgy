import { hasScopedReleaseWriter } from "./regional-window-write-contract";
import {
  author,
  canonicalHash,
  canonicalJson,
  freezeData,
  GenerationGateway,
  parseLocalId,
  parseSymbol,
  planarOverlaps,
  planarTicks,
  type DurableId,
  type GenerationDraft,
  type GenerationIR,
  type LocalId,
} from "@scenurgy/contracts";
import type { GenerationExecution, GenerationSnapshot } from "@scenurgy/generation";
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
  type PlanarReservationUse,
  type Proposal,
  type WorldHead,
  type WorldJournal,
} from "@scenurgy/world";
import { routeConnect } from "../transport/native-connect-contract";
import type { RegionalBearingServices } from "./regional-bearing";
import {
  bindMeasuredRegionalLot,
  regionalLotEdition,
  regionalLotMate,
  houseRole,
  servedParcel,
  type MeasuredLot,
} from "./regional-lot-binding";
import { measureRegionalLot } from "./regional-lot-stock";
import { hasEmbeddedBearing } from "./regional-grade";
import type { retainedRegionalPairEdition } from "./regional-pair-profile";
import {
  raisedLotEdition,
  readRaisedLotLimits,
  type RaisedLotLimits,
} from "./regional-lot-bearing";

const namespace = "regionparcel";
const version = "1.0.0";
const op = parseSymbol(namespace + ":realize", "");
const obligation = parseLocalId("serve", "");
const role = parseLocalId("road", "");

export const regionalLotSitePack: SiteProviderPack = freezeData({
  namespace,
  version,
  recipes: [],
  symbols: [
    {
      id: op,
      kind: "operation",
      label: "Realize one exact held parcel against a live owned frontage",
      signature: {
        args: [{ kind: "entity" }, { kind: "entity" }, { kind: "text" }],
        result: { kind: "boolean" },
      },
    },
    { id: servedParcel, kind: "type", label: "Parcel committed at an existing adopted road port" },
    {
      id: regionalLotMate,
      kind: "value",
      label: "Physically supported road-to-building apron interface",
    },
  ],
});
const available = (kit: SiteInstallation) =>
  kit.metadata.packPin(namespace)?.version.startsWith(version + "-") === true;
const object = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === "object" && !Array.isArray(v);
const fail = (reason: "Stale" | "Unsupported" | "IncompleteContext" | "RejectedAssignment") =>
  ({ kind: "Unresolved", reason }) as const;
const wants = (ir: GenerationIR) =>
  ir.constraints.some(({ expression }) => expression.kind === "call" && expression.op === op);
const current = (journal: WorldJournal, before: GenerationSnapshot, signal: AbortSignal) =>
  !signal.aborted && journal.head() === before.head && journal.read() === before.view;

/** The same registered lot requirement can depend on a retained or a
 * jointly prepared native road. This declaration grants neither operation. */
export function regionalLotRequirement(roadRole: LocalId, seal: string) {
  return author.require(obligation, op, author.ref(houseRole), author.ref(roadRole), seal);
}

function draft(head: WorldHead, commandId: DurableId, ready: MeasuredLot): GenerationDraft {
  return {
    schemaVersion: 1,
    op: "World.Generate",
    world: head.world,
    timeline: head.timeline,
    seed: head.seed,
    catalog: head.catalog,
    commandId,
    expectedRevision: head.revision,
    context: siteContext,
    scope: {
      frame: ready.road.frame,
      unit: "m",
      min: [ready.use.min[0], -64, ready.use.min[1]],
      max: [ready.use.max[0], 256, ready.use.max[1]],
    },
    entities: [
      { id: role, type: routeConnect.type, reuse: "existing-only", worldRef: ready.road.owner },
      { id: houseRole, type: ready.row.type, reuse: "new" },
    ],
    commit: { extent: "declaredRoles", evidence: "staticGeometry", allowPartial: false },
    constraints: [regionalLotRequirement(role, ready.seal)],
  };
}

/** Common physical bind and prior-footprint use; standalone and jointly
 * born roads differ only in how the enclosing F11 witness is attached. */
export async function assembleRegionalLotUse(
  kit: SiteInstallation,
  head: WorldHead,
  intent: string,
  ready: MeasuredLot,
  joint?: typeof retainedRegionalPairEdition,
) {
  const shape = await bindMeasuredRegionalLot(head, kit, ready, intent, joint);
  if (!shape) return;
  const { asset } = shape;
  const { lot, use, old, claims } = ready;
  const footprint = planarTicks(use, "/regional/lot/bounds");
  if (planarOverlaps(footprint, planarTicks(old.bounds, "/regional/lot/road"))) return;
  const actual = occupiedAssetBounds(asset);
  if (
    actual.min[0] < use.min[0] ||
    actual.max[0] > use.max[0] ||
    actual.min[2] < use.min[1] ||
    actual.max[2] > use.max[1]
  )
    return;
  const cited = claims
    .filter((c) => planarOverlaps(footprint, planarTicks(c.bounds, "/regional/lot/claims")))
    .map((c) => c.id)
    .sort();
  if (!cited.length || cited.length > 8) return;
  const used: PlanarReservationUse = {
    id: lot,
    obligation: old.obligation,
    frame: asset.frame,
    bounds: use,
    claims: cited,
    witness: old.witness,
    recipe: asset.recipe.digest,
    catalog: head.catalog,
    verifiedRevision: head.revision + 1,
  };
  return { ...shape, used };
}

async function assembly(
  kit: SiteInstallation,
  head: WorldHead,
  intent: string,
  ready: MeasuredLot,
) {
  const shape = await assembleRegionalLotUse(kit, head, intent, ready);
  if (!shape) return;
  const { asset, used } = shape;
  const { road, lot, port, seal } = ready;
  const data = freezeData({
    edition: ready.retaining ? raisedLotEdition : regionalLotEdition,
    ...(ready.retaining && {
      retaining: {
        limits: ready.retaining.limits,
        section: ready.retaining.section,
        bedMm: ready.retaining.bedMm,
      },
    }),
    road: road.owner,
    port: port.digest,
    lot,
    recipe: asset.recipe.digest,
    sourceRecipe: road.recipe.digest,
    seal,
  });
  const witness = {
    schemaVersion: 1 as const,
    owner: road.owner,
    type: servedParcel,
    catalog: head.catalog,
    revision: used.verifiedRevision,
    intent,
    data,
    digest: await canonicalHash(data),
  };
  const proposal: Proposal = {
    bindings: { [role]: road.owner, [houseRole]: lot },
    events: [
      { kind: "Reservation.Use", use: used },
      { kind: "Entity.Genesis", entity: { id: lot, types: [ready.row.type] } },
      { kind: "Asset.Bind", binding: asset },
      { kind: "Constraint.Append", constraint: witness },
    ],
  };
  return { ...shape, used, witness, proposal };
}

export interface RegionalLotReview {
  readonly kind: "Review";
  readonly owner: DurableId;
  readonly road: DurableId;
  readonly command: string;
  readonly hash: string;
}

const reviewed = new WeakMap<
  RegionalLotReview,
  {
    readonly journal: WorldJournal;
    readonly kit: SiteInstallation;
    readonly before: GenerationSnapshot;
    readonly branch: (base: GenerationExecution) => GenerationExecution;
  }
>();

/** Host review is explicit and appoints no other lot, no other port and no
 * interior traversal permission. The unchanged Coordinator commits only the
 * exact retained road and evidenced physically reachable house. An explicit
 * separate raised profile accepts only the matching retained raised port. */
export async function reviewRegionalLot(
  journal: WorldJournal,
  kit: SiteInstallation,
  road: DurableId,
  commandId: DurableId,
  services: RegionalBearingServices,
  signal: AbortSignal,
  raised?: RaisedLotLimits,
) {
  if (hasScopedReleaseWriter(kit.metadata)) return fail("Unsupported");
  const retaining = readRaisedLotLimits(raised);
  if (raised !== undefined && (!retaining || !hasEmbeddedBearing(kit))) return fail("Unsupported");
  const before = journal.snapshot(),
    { head, view } = before;
  if (head.parent || kit.metadata.lock !== head.catalog || !available(kit))
    return fail("Unsupported");
  const requested = await measureRegionalLot(
    journal,
    kit,
    road,
    services,
    signal,
    undefined,
    retaining,
  );
  if (!current(journal, before, signal)) return fail("Stale");
  if (
    requested.kind !== "Measured" ||
    view.entity(requested.lot) ||
    view.lastConstraint(road, servedParcel)
  )
    return fail("IncompleteContext");
  const input = draft(head, commandId, requested);
  const checked = await new GenerationGateway(kit.metadata, siteAuthority(head, kit)).admit(input);
  if (checked.kind !== "Admitted") return fail("Unsupported");
  const assembled = await assembly(kit, head, checked.hash, requested);
  if (!current(journal, before, signal)) return fail("Stale");
  if (!assembled) return fail("IncompleteContext");
  const { asset, used, proposal } = assembled;
  const outputType = parseSymbol(requested.row.type, "/regional/lot/output");
  const approval = freezeData({
    kind: "Review" as const,
    road,
    owner: asset.owner,
    hash: checked.hash,
    command: canonicalJson(input),
  });
  reviewed.set(approval, {
    journal,
    kit,
    before,
    branch: (base) => ({
      specialist: "regionparcel:checked",
      authorize(ticket, snapshot, delivery) {
        if (!wants(ticket.ir)) return base.authorize(ticket, snapshot, delivery);
        if (snapshot.head !== head || snapshot.view !== view || ticket.intent.hash !== checked.hash)
          return;
        const { id, obligation, frame, bounds, claims, witness, recipe } = used;
        const { provider, packageDigest } = asset.recipe;
        return {
          world: head.world,
          timeline: head.timeline,
          continuity: ticket.ir.context.continuity,
          roles: [role, houseRole],
          genesisTypes: [outputType],
          subjectGenesis: [],
          destroyIds: [],
          relationWrites: [],
          assetBindings: [{ owner: asset.owner, frame, provider, packageDigest }],
          planarUses: [{ id, obligation, frame, bounds, claims, witness, recipe }],
          constraintWrites: [{ owner: road, type: servedParcel }],
        };
      },
      async solve(context) {
        if (!wants(context.ticket.ir)) return base.solve(context);
        return current(journal, before, context.signal)
          ? { kind: "Candidate", proposal }
          : fail("Stale");
      },
      async verify(result, context) {
        if (!wants(context.ticket.ir)) return base.verify(result, context);
        if (result.before !== view || !current(journal, before, context.signal))
          return fail("Stale");
        if (result.resultingCatalog !== head.catalog) return fail("RejectedAssignment");
        const again = await measureRegionalLot(
          journal,
          kit,
          road,
          services,
          context.signal,
          undefined,
          retaining,
        );
        if (!current(journal, before, context.signal)) return fail("Stale");
        if (again.kind !== "Measured") return fail("IncompleteContext");
        const rebuilt = await assembly(kit, head, checked.hash, again);
        return rebuilt &&
          current(journal, before, context.signal) &&
          canonicalJson(result.proposal) === canonicalJson(rebuilt.proposal) &&
          canonicalJson(result.after.asset(asset.owner)) === canonicalJson(asset) &&
          canonicalJson(result.after.reservationUse(asset.owner)) === canonicalJson(used) &&
          result.before.asset(road) === result.after.asset(road) &&
          result.before.reservationUse(road) === result.after.reservationUse(road) &&
          used.claims.every((id) => result.before.reservation(id) === result.after.reservation(id))
          ? true
          : fail("RejectedAssignment");
      },
      committed(outcome, context) {
        if (!wants(context.ticket.ir)) return base.committed?.(outcome, context);
      },
    }),
  });
  return approval;
}

export async function submitRegionalLot(
  journal: WorldJournal,
  approval: RegionalLotReview,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  const verified = reviewed.get(approval);
  if (verified?.journal !== journal) return fail("Stale");
  const coordinator = await siteGeneration(journal, undefined, {
    installation: verified.kit,
    compose: verified.branch,
    finalizeUnpublishedReview: (ticket) => ticket.intent.hash === approval.hash,
  });
  try {
    return await coordinator.handle(approval.command, signal, {
      ...verified.before,
      hash: approval.hash,
    });
  } catch (error) {
    if (
      error instanceof WorldFault &&
      (error.code === "StaleRevision" || error.code === "StaleObservation")
    )
      return fail("Stale");
    throw error;
  }
}

export async function restoreRegionalLot(
  journal: WorldJournal,
  kit: SiteInstallation,
  owner: DurableId,
  services: RegionalBearingServices,
  signal: AbortSignal,
) {
  const before = journal.snapshot(),
    { head, view } = before;
  const house = view.asset(owner),
    born = journal.birthBatch(owner),
    use = view.reservationUse(owner);
  if (
    !house ||
    !born ||
    !use ||
    head.parent ||
    head.catalog !== kit.metadata.lock ||
    house.recipe.catalog !== head.catalog ||
    house.recipe.digest !== use.recipe ||
    born.revision !== use.verifiedRevision ||
    born.outcome.hash !== house.recipe.dependencyFingerprint ||
    view.entity(owner)?.status !== "live" ||
    born.outcome.bindings[houseRole] !== owner
  )
    return;
  const road = born.outcome.bindings[role];
  const earlier = road && view.asset(road);
  const saved = house.recipe.construction;
  const binding = road && view.lastConstraint(road, servedParcel);
  if (
    !road ||
    !earlier ||
    !binding ||
    !object(saved) ||
    !object(saved.regionalLot) ||
    saved.regionalLot.hold !== use.obligation ||
    saved.regionalLot.road !== road ||
    saved.regionalLot.routeRecipe !== earlier.recipe.digest ||
    binding.data.lot !== owner ||
    binding.data.recipe !== house.recipe.digest
  )
    return;
  const retaining = readRaisedLotLimits(saved.regionalLot.retaining);
  if (
    saved.regionalLot.edition === regionalLotEdition
      ? saved.regionalLot.retaining !== undefined
      : saved.regionalLot.edition !== raisedLotEdition || !hasEmbeddedBearing(kit) || !retaining
  )
    return;
  const checked = await measureRegionalLot(journal, kit, road, services, signal, house, retaining);
  if (checked.kind !== "Measured" || checked.lot !== owner || !current(journal, before, signal))
    return;
  const prior = { ...head, revision: born.priorRevision };
  const input = draft(prior, born.outcome.commandId, checked);
  const admitted = await new GenerationGateway(kit.metadata, siteAuthority(prior, kit)).admit(
    input,
  );
  if (admitted.kind !== "Admitted" || admitted.hash !== born.outcome.hash) return;
  const final = await assembly(kit, prior, admitted.hash, checked);
  if (
    final &&
    current(journal, before, signal) &&
    canonicalJson(final.proposal.events) === canonicalJson(born.events) &&
    canonicalJson(final.proposal.bindings) === canonicalJson(born.outcome.bindings) &&
    canonicalJson(final.asset) === canonicalJson(house)
  )
    return { ...final, checked };
  return undefined;
}
