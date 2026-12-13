import {
  projectRegionalContinuation,
  type SiteRegionalContinuation,
  type SiteRegionalContinuationPolicies,
} from "./regional-continuation";
import { portalOperation, supportsPortalLinks } from "./portals";
import { ColdDistrictMeasurements } from "../../site/regions/cold-measurement";
import { checkDistricts } from "../../site/regions/binding";
import { verifyPassage, type CourseReader } from "../course/activation";
import {
  checkSiteSource,
  genesisSiteSource,
  needsSiteSource,
  type TypedSiteSource,
} from "./typed-source";
import { siteFacingOperation, supportsSiteOrientation } from "./orientation";
import { socketServiceKey } from "./socket-source";
import { supportsFittedContactSource } from "./relational-source-edition";
import { supportsSpatialPalette } from "./palette";
import { matchesParcel } from "../../site/parcel";
import {
  canonicalHash,
  canonicalJson,
  freezeData,
  parseLocalId,
  parseSymbol,
} from "@scenurgy/contracts";
import type { DurableId } from "@scenurgy/contracts";
import { hashAssetRecipe } from "@scenurgy/asset-sdk";
import type { GenerationSnapshot } from "@scenurgy/generation";
import { WorldFault } from "@scenurgy/world";
import {
  siteBuilder,
  pairStations,
  sitePose,
  siteRoot,
  siteApproach,
  siteType,
  supportRelation,
  verifySite,
  preservesSite,
} from "@scenurgy/settlement-pack";
import type { SitePlan, SitePlacement, SiteRequest } from "@scenurgy/settlement-pack";
import type {
  AssetBinding,
  ConstraintWitness,
  Proposal,
  RelationRecord,
  WorldHistoryReader,
  WorldJournal,
  WorldView,
} from "@scenurgy/world";
import { checkSiteDecisions, type SiteDecision } from "./decisions";
import { hasRetainedSourceCore } from "./source-core";
import { checkSourceCoreAppend } from "./source-core-append";
import { inspectSite } from "./inspection";
import type { SiteObserver } from "./generation";
import { owner } from "./planning";
import { collectReadback, type ReadbackDemand, type SiteReadback } from "./readback";
import { sealPlacedFloorUse } from "@scenurgy/generation";
import { measureSiteFloor, type SiteFloorDemand, type SiteFloorRead } from "./floor-support";
import {
  measureSiteClearance,
  type SiteFloorClearanceDemand,
  type SiteFloorClearanceOptions,
  type SiteFloorClearanceRead,
  type SiteFloorUseDemand,
  type SiteFloorUseRead,
} from "./floor-clearance";
import { installedSite, siteFrame, siteContext } from "./catalog";
import type { SiteInstallation } from "./installation";
import { ensure, ProjectionFault } from "./survey";

/** Protocol identifier for a retained survey without a fresh physical carrier. */
export const siteObligations = "site:Obligations";

/** Cold site recovery reads one complete page each of frame occupancy and domain batches. */
export const siteHistoryPageSize = 100;

/** @param snapshot - Exact pre-publication World, including other users of the site frame.
 * @param proposal - Actual events of this provider and identity assignment.
 * @returns Whether cold recovery can still read both complete source pages after this branch.
 * A new binding occupies one frame entry. A relation uses only a batch. A read receipt uses neither. */
export function fitsSiteHistory(snapshot: GenerationSnapshot, proposal: Proposal): boolean {
  const revision = snapshot.head.revision + Number(proposal.events.length > 0);
  if (revision > siteHistoryPageSize) return false;
  const added = proposal.events.filter(
    (e) =>
      (e.kind === "Asset.Bind" && e.binding.frame === siteFrame) ||
      (e.kind === "Reservation.Claim" && e.reservation.frame === siteFrame),
  );
  try {
    const { assets, reservations } = snapshot.view.occupancy(siteFrame, siteHistoryPageSize);
    return assets.length + reservations.length + added.length <= siteHistoryPageSize;
  } catch (error) {
    if (error instanceof WorldFault && error.code === "BudgetExceeded") return false;
    throw error;
  }
}

/** Data retained by the surface recipe and checked against the committed owners on restore. */
export interface SiteRecord {
  /** Exact root or amendment source retained by the applicable typed carrier. */
  readonly siteSource?: TypedSiteSource;
  readonly request: SiteRequest;
  readonly decisions: readonly SiteDecision[];
  readonly plan: SitePlan;
  readonly edges: readonly RelationRecord[];
}
export interface CheckedSite extends SiteRecord {
  readonly proposal: Proposal;
  readonly assets: readonly AssetBinding[];
}
/** Use exact quarter turns. Avoid tiny nonzero cos(pi/2) differences across replay hosts. */
const rotations = [
  [0, 0, 0, 1],
  [0, Math.SQRT1_2, 0, Math.SQRT1_2],
  [0, 1, 0, 0],
  [0, -Math.SQRT1_2, 0, Math.SQRT1_2],
] as const;
/** @param role - Ground or stock owner. @param data - Checked shared terrain and footprint witness.
 * @param fingerprint - Intent dependency. @param piece - Omitted only for the terrain owner.
 * @returns A durable recipe with no worker objects, transient geometry or camera state. */
async function bind(
  installation: SiteInstallation,
  role: string,
  data: SiteRecord,
  fingerprint: string,
  piece?: SitePlacement,
  delta?: SiteDelta,
): Promise<AssetBinding> {
  const { metadata, stock } = installation;
  const form = piece?.form ?? "surface",
    step = data.plan.cellSize;
  const transform = piece && sitePose(piece, step);
  const recipe = piece && stock.form(form);
  if (piece && !recipe) throw Error("Unlinked site recipe");
  const provider = recipe?.provider ?? stock.landscape?.provider ?? siteBuilder("surface");
  const pin = metadata.packPin(provider.split(":")[0] ?? "");
  if (!pin) throw Error("Missing site package");
  const raw = {
    provider: parseSymbol(provider, ""),
    outputType: parseSymbol(recipe?.type ?? siteType("surface"), ""),
    catalog: metadata.lock,
    packageDigest: pin.digest,
    recipeVersion: 1,
    dependencyFingerprint: fingerprint,
    construction: piece
      ? {
          form,
          style: piece.style,
          floors: piece.floors,
          cellSize: step,
          ...(delta && { siteAddition: { ...delta, record: data } }),
        }
      : data,
  };
  return {
    schemaVersion: 1,
    frame: siteFrame,
    owner: owner(role),
    recipe: { ...raw, digest: await hashAssetRecipe(raw) },
    pose:
      piece && transform
        ? {
            position: [transform.x, piece.y, transform.z],
            rotation: rotations[transform.turn],
          }
        : { position: [0, 0, 0], rotation: rotations[0] },
  };
}
/** @param ground - Scope role. @param data - Independently checked plan. @param fingerprint - Command hash.
 * @param recordConstraints - Whether the host grants a retained-only appendix on this exact root.
 * @returns One detached event batch irrespective of how many proposals were rejected. */
export async function prepareBatch(
  installation: SiteInstallation,
  ground: string,
  data: SiteRecord,
  fingerprint: string,
  previous?: Pick<CheckedSite, "assets" | keyof SiteRecord>,
  delta?: SiteDelta,
  recordConstraints = false,
): Promise<CheckedSite> {
  const existingOwners = new Set(previous?.assets.map((binding) => binding.owner));
  const fresh = data.plan.placed.filter((p) => !existingOwners.has(owner(p.id)));
  const added = await Promise.all([
    ...(previous ? [] : [bind(installation, ground, data, fingerprint)]),
    ...fresh.map((piece, index) =>
      bind(installation, piece.id, data, fingerprint, piece, index === 0 ? delta : undefined),
    ),
  ]);
  const assets = [...(previous?.assets ?? []), ...added];
  if (delta) {
    const owners = new Set(assets.map((b) => b.owner)),
      bound = Object.values(delta.bindings);
    if (bound.some((id) => !owners.has(id)) || added.some((b) => !bound.includes(b.owner)))
      throw Error("Invalid site owner mapping");
  }
  const priorEdges = new Set(previous?.edges.map((e) => canonicalJson(e)));
  const edges = data.edges.filter((e) => !priorEdges.has(canonicalJson(e)));
  // All-new commands retain the established recipe layout. On extension, one newly
  // bound body carries the joined witness; earlier entity/asset events remain immutable.
  let retained = data;
  let constraint: ConstraintWitness | undefined;
  if (previous && !fresh.length) {
    // An ordinary directed relation is already a durable fact with exact endpoints. Static
    // checks over immovable bodies remain true, but a new population/ceiling is a promise
    // about future additions and cannot be reconstructed from a relationship or read receipt.
    const restrictions = (r: SiteRequest) => [
      r.typeLimits ?? [],
      r.populations ?? [],
      r.features ?? [],
    ];
    const oldActivities = new Map(
      previous.decisions.map((d) => [d.id, new Set([d.requested, ...d.uses])]),
    );
    // Reuse a measured route whenever it meets the new goal. A worker can also
    // propose a different path, but that alone never authorizes a terrain change.
    const satisfied = verifySite(data.request, previous.plan, installation.stock);
    if (
      (installation.stock.hasMeasurements && data.siteSource !== undefined) ||
      canonicalJson(restrictions(data.request)) !== canonicalJson(restrictions(previous.request)) ||
      data.decisions.some((d) => d.uses.some((use) => !oldActivities.get(d.id)?.has(use))) ||
      !satisfied
    ) {
      if (!recordConstraints || !delta) throw new ProjectionFault("Unsupported");
      retained = satisfied ? { ...data, plan: previous.plan } : data;
      // Keep the pinned scope and the exact aliases together. Omitting one of them
      // would let a corrupted receipt retarget an otherwise valid physical proof.
      const body = encodeObligations(previous, retained, delta);
      constraint = {
        schemaVersion: 1,
        owner: owner(ground),
        type: siteObligations,
        catalog: installation.metadata.lock,
        revision: delta.revision,
        intent: fingerprint,
        data: body,
        digest: await canonicalHash(body),
      };
    } else retained = recordServiceFacts(previous, edges);
    validateRecord(retained, installation);
  }
  if (previous && hasRetainedSourceCore(installation.metadata)) {
    // Only the already supported sparse amendment can follow this narrower
    // birth mode. The old reader, not a serialized flag, authenticates it.
    ensure(delta && constraint, "RejectedAssignment");
    checkSourceCoreAppend(previous, retained, delta, ground);
  }
  const proposal: Proposal = {
    bindings: delta?.bindings ?? Object.fromEntries(assets.map((b) => [b.owner.slice(5), b.owner])),
    events: [
      ...added.map((b) => {
        const design = installation.stock.offer(
          b.recipe.provider,
          b.recipe.outputType ?? "",
        )?.design;
        return {
          kind: "Entity.Genesis" as const,
          entity: { id: b.owner, types: [b.recipe.outputType ?? ""], ...(design && { design }) },
        };
      }),
      ...edges.map((edge) => ({ kind: "Relation.Add" as const, edge })),
      ...(constraint ? [{ kind: "Constraint.Append" as const, constraint }] : []),
      ...added.map((binding) => ({ kind: "Asset.Bind" as const, binding })),
    ],
  };
  return freezeData({ ...retained, proposal, assets });
}
/** @param view - Joined writer state or recovered checkpoint. @param trial - Exact expected records.
 * @param cold - Optional independently measured readback of the same frozen restore.
 * @param socketUnavailable - Observe a missing required native floor at the writer fence.
 * @returns Whether each concrete identity, pose, recipe and relationship can be read back. */
export function matches(
  view: WorldView,
  trial: CheckedSite,
  installation: SiteInstallation,
  observe?: ReturnType<typeof collectReadback>["observe"],
  cold?: ColdDistrictMeasurements,
  socketUnavailable?: () => void,
) {
  if (
    !verifySite(
      trial.request,
      trial.plan,
      installation.stock,
      undefined,
      observe,
      socketUnavailable,
    ) ||
    !checkDistricts(trial.request, trial.plan, installation, undefined, cold)
  )
    return false;
  for (const event of trial.proposal.events) {
    if (event.kind !== "Constraint.Append") continue;
    const c = event.constraint;
    if (view.lastConstraint(c.owner, c.type)?.digest !== c.digest) return false;
  }
  const expected = new Set(trial.edges.map((e) => canonicalJson(e)));
  const incoming = new Set(expected);
  for (const binding of trial.assets) {
    const entity = view.entity(binding.owner),
      actual = view.asset(binding.owner);
    if (
      !actual ||
      entity?.status !== "live" ||
      entity.types.length !== 1 ||
      entity.types[0] !== binding.recipe.outputType ||
      canonicalJson(binding) !== canonicalJson(actual)
    )
      return false;
    for (const edge of view.relations(binding.owner, supportRelation, "out", undefined, 82))
      if (!expected.delete(canonicalJson(edge))) return false;
    for (const edge of view.relations(binding.owner, supportRelation, "in", undefined, 82))
      if (!incoming.delete(canonicalJson(edge))) return false;
  }
  return expected.size === 0 && incoming.size === 0;
}
/** Previously checked construction and optional legacy display/continuation capabilities. */
type RestoredSite = SiteRecord & {
  readonly readback?: SiteReadback;
  /** Checked original future scope, absent even on typed archives that never authored one. */
  readonly continuation?: SiteRegionalContinuation;
  /** No singleton fallback is exposed when it could ignore exact local refinements. */
  readonly continuationPolicies?: SiteRegionalContinuationPolicies;
};

/** @param journal - Integrity-checked command/event history.
 * @param inspect - Optional read-only observer of the surviving decisions and actual bindings.
 * @param installation - Exact trusted edition. @param course - Fresh cooked inspection, never a stored success flag.
 * @param demand - Optional one-shot display read of the already measured stock.
 * @returns Checked original construction.
 * Cold recovery validates the same stock, cells and joins without invoking a placement search. */
export function restoreSite(
  journal: WorldHistoryReader,
  inspect?: SiteObserver,
  installation?: SiteInstallation,
  course?: { readonly read: CourseReader; readonly signal: AbortSignal },
  demand?: ReadbackDemand,
): Promise<RestoredSite> {
  return recoverSite(journal, inspect, installation, course, demand);
}

/** @param journal - Current authoritative source; no mutation grant is issued.
 * @param installation - Exact existing source lock, not the receiver's type alias.
 * @param demand - Trusted single named support read, not command-supplied geometry.
 * @param signal - Optional attempt cancellation, never a persistent recipe field.
 * @returns A bounded producer lease from normal independent cold verification.
 * Normal display and historical archive shapes do not acquire this opt-in observation. */
export async function restoreSiteFloor(
  journal: WorldJournal,
  installation: SiteInstallation,
  demand: SiteFloorDemand,
  signal?: AbortSignal,
): Promise<SiteFloorRead> {
  signal?.throwIfAborted();
  const { floor } = await recoverSite(journal, undefined, installation, undefined, undefined, {
    kind: "Floor",
    journal,
    demand: freezeData(structuredClone(demand)),
    ...(signal && { signal }),
  });
  return floor ?? { kind: "Unresolved", reason: "IncompleteContext" };
}

/** @param source - Exact live World read or authenticated immutable publication boundary.
 * @param installation - The same complete Site edition used by the source.
 * @param demand - Trusted floor, recipient and floor-relative clearance queries.
 * @param options - Independent bounded replay and observation lifetime.
 * @returns Native free-space read or no evidence. This never issues a floor
 * lease or reinterprets how a foreign edge or body enters the existing World. */
export async function restoreSiteFloorClearance(
  source: WorldHistoryReader,
  installation: SiteInstallation,
  demand: SiteFloorClearanceDemand,
  options: SiteFloorClearanceOptions = {},
): Promise<SiteFloorClearanceRead> {
  const control = Object.freeze({ ...options });
  control.signal?.throwIfAborted();
  const { head, view } = source.snapshot();
  /** @returns Whether the selected reader still denotes the same physical
   * frame publication. Receipt-only settlement may move its separate clock. */
  function current() {
    const live = source.head();
    return (
      source.read() === view &&
      live.world === head.world &&
      live.timeline === head.timeline &&
      live.catalog === head.catalog &&
      live.revision === head.revision &&
      live.writerEpoch === head.writerEpoch
    );
  }
  try {
    const { clearance } = await recoverSite(source, undefined, installation, undefined, undefined, {
      kind: "Clearance",
      demand: freezeData(structuredClone(demand)),
      options: control,
      ...(control.signal && { signal: control.signal }),
    });
    if (!current()) return { kind: "Unresolved", reason: "Stale" };
    return clearance ?? { kind: "Unresolved", reason: "IncompleteContext" };
  } catch (error) {
    control.signal?.throwIfAborted();
    // Cold/worker observation can yield while the original writer retires.
    // Keep data errors on the owning view distinct from a classified stale read.
    if (!current()) return { kind: "Unresolved", reason: "Stale" };
    throw error;
  }
}

/** @param journal - Actual live World; a historical read does not acquire it.
 * @param installation - Exact installed providers owning the original local geometry.
 * @param demand - Trusted receiver and physically required small body/aisle prisms.
 * @param options - Bounded observation lifetime; no permission to mint an entity or edge.
 * @returns One clearance-bound support lease that can pass between independent
 * provider preparation periods while that same World context stays current. */
export async function restoreSiteFloorUse(
  journal: WorldJournal,
  installation: SiteInstallation,
  demand: SiteFloorUseDemand,
  options: SiteFloorClearanceOptions = {},
): Promise<SiteFloorUseRead> {
  const { signal } = options;
  signal?.throwIfAborted();
  const captured = journal.snapshot();
  const exact = freezeData(structuredClone(demand));
  if (!exact.keepClear.length || exact.keepClear.length > 3)
    return { kind: "Unresolved", reason: "Unsupported" };

  const clearance = await restoreSiteFloorClearance(
    journal,
    installation,
    { ...exact, clearances: [exact.body, ...exact.keepClear] },
    options,
  );
  if (clearance.kind !== "Witness") return clearance;
  signal?.throwIfAborted();
  return sealPlacedFloorUse(
    journal,
    captured,
    { metadata: installation.metadata, context: siteContext },
    exact,
    clearance.height,
    exact,
  );
}

type FloorRequest =
  | {
      readonly kind: "Floor";
      readonly journal: WorldJournal;
      readonly demand: SiteFloorDemand;
      readonly signal?: AbortSignal;
    }
  | {
      readonly kind: "Clearance";
      readonly demand: SiteFloorClearanceDemand;
      readonly options: SiteFloorClearanceOptions;
      readonly signal?: AbortSignal;
    };

/** @param journal - Source owning the authenticated history.
 * @param inspect - Optional diagnostics, not a second authority.
 * @param installation - Original edition resolved by the host.
 * @param course - Independent active course prerequisite.
 * @param demand - Optional display read, mutually exclusive with support.
 * @param support - Optional observation on the original verified floor. A
 * historical read facade may request clearance but never acquires a live lease.
 * @returns Original checked Site and at most one scoped observation. */
async function recoverSite(
  journal: WorldHistoryReader,
  inspect?: SiteObserver,
  installation?: SiteInstallation,
  course?: { readonly read: CourseReader; readonly signal: AbortSignal },
  demand?: ReadbackDemand,
  support?: FloorRequest,
): Promise<
  RestoredSite & { readonly floor?: SiteFloorRead; readonly clearance?: SiteFloorClearanceRead }
> {
  const kit = installation ?? (await installedSite());
  const { view, head } = journal.snapshot();
  if (head.catalog !== kit.metadata.lock) throw Error("Unsupported site edition");
  const survey = siteHistory(view, journal);
  if (!survey) throw Error("Missing site root");
  let checked: CheckedSite | undefined;
  let cold: ColdDistrictMeasurements | undefined;
  for (const entry of survey.entries) {
    support?.signal?.throwIfAborted();
    const batch = journal.batchAtRevision(entry.revision);
    if (!batch || batch.outcome.hash !== entry.fingerprint) throw Error("Site intent mismatch");
    cold = ColdDistrictMeasurements.open(entry.data.request, entry.data.plan, kit);
    const prior = checked;
    const pending = validateRecord(
      entry.data,
      kit,
      cold,
      !prior && supportsFittedContactSource(kit.metadata),
    );
    let contacts: ReadonlySet<string> | undefined;
    if (entry.data.siteSource !== undefined || needsSiteSource(entry.data.request, kit, !prior))
      contacts = await checkSiteSource(
        entry.data.siteSource,
        entry.data.request,
        {
          ground: survey.ground,
          priorRevision: batch.priorRevision,
          commandId: batch.outcome.commandId,
          hash: batch.outcome.hash,
          world: batch.world,
          timeline: batch.timeline,
          catalog: batch.catalog,
          seed: head.seed,
        },
        kit,
        entry.data,
        undefined,
        prior &&
          entry.delta && {
            revision: entry.delta.revision,
            bindings: entry.delta.bindings,
            before: prior,
          },
      );
    if (pending?.some((key) => !contacts?.has(key))) throw Error("Missing fitted service witness");
    if (
      prior &&
      (!entry.delta ||
        genesisSiteSource(prior.request, kit) ||
        genesisSiteSource(entry.data.request, kit) ||
        prior.request.frontages !== undefined ||
        entry.data.request.frontages !== undefined ||
        !keepsObligations(prior, entry.data) ||
        !preservesSite(
          entry.data.request,
          entry.data.plan,
          { plan: prior.plan, blocked: entry.delta.blocked },
          kit.stock,
        ))
    )
      throw Error("Changed retained geometry");
    checked = await prepareBatch(
      kit,
      survey.ground,
      entry.data,
      batch.outcome.hash,
      prior,
      entry.delta,
      true,
    );
    if (
      canonicalJson(batch.events) !== canonicalJson(checked.proposal.events) ||
      canonicalJson(batch.outcome.bindings) !== canonicalJson(checked.proposal.bindings)
    )
      throw Error("Site readback failed");
    if (kit.promenades) {
      // Do not ask a live observer to materialize a stale or foreign choice.
      // The same journal fence is checked again after asynchronous inspection.
      if (
        !matches(view, checked, kit) ||
        journal.read() !== view ||
        journal.head().writerEpoch !== head.writerEpoch
      )
        throw Error("Site readback failed");
      await verifyPassage(checked, kit, batch.outcome.hash, course?.read, course?.signal);
    }
  }
  support?.signal?.throwIfAborted();
  const current = () => journal.read() === view && journal.head().writerEpoch === head.writerEpoch;
  const delivery =
    demand && checked && collectReadback(checked, head.catalog, demand, current, kit.stock);
  if (!checked || !matches(view, checked, kit, delivery?.observe, cold) || !current()) {
    delivery?.check();
    throw Error("Site readback failed");
  }
  if (checked.request.frontages) {
    const owners = new Set(checked.assets.map((asset) => asset.owner));
    // The first charter is deliberately exclusive: no negative-space grant
    // can be inferred while another owner or reserve is present in the frame.
    if (
      survey.occupancy.reservations.length ||
      survey.occupancy.assets.some((asset) => !owners.has(asset.owner))
    )
      throw Error("Unverified external occupancy at signed frontage");
  }
  const data = checked;
  const continuation = data.siteSource
    ? projectRegionalContinuation(data.siteSource.ir, kit, data.request)
    : undefined;
  if (inspect) {
    try {
      void Promise.resolve(inspectSite(checked, checked.assets))
        .then(inspect)
        .catch(() => {});
    } catch {
      // A diagnostic consumer cannot invalidate an independently verified historical World.
    }
  }
  return {
    request: data.request,
    plan: data.plan,
    decisions: data.decisions,
    edges: data.edges,
    ...(continuation &&
      ("kind" in continuation ? { continuationPolicies: continuation } : { continuation })),
    ...(delivery && { readback: delivery.seal() }),
    ...(support?.kind === "Floor" && {
      floor: measureSiteFloor(
        checked,
        kit,
        support.demand,
        support.journal,
        { head, view },
        support.signal,
      ),
    }),
    ...(support?.kind === "Clearance" && {
      clearance: measureSiteClearance(
        checked,
        kit,
        owner(survey.ground),
        survey.occupancy,
        support.demand,
        support.options,
      ),
    }),
  };
}

/** Authoritative extension receipt data. Local command role IDs may differ from durable
 * geometry IDs, including a second new use authored with yesterday's role name. */
export interface SiteDelta {
  readonly revision: number;
  readonly bindings: Readonly<Record<string, DurableId>>;
  readonly blocked: readonly number[];
}
interface SiteEntry {
  readonly revision: number;
  readonly data: SiteRecord;
  readonly fingerprint: string;
  readonly delta?: SiteDelta;
}
/** @param view - One exact World revision. @returns Indexed records in publication order.
 * @param journal - Matching bounded event prefix (at most 100 domain revisions).
 * Each continuation is found through its original immutable binding, including after destruction. */
export function siteHistory(view: WorldView, journal: WorldHistoryReader) {
  const roots = view.byType(siteRoot, undefined, 2);
  const root = roots[0];
  if (!root || roots.length !== 1) return;
  const surface = view.asset(root.id);
  if (!surface || surface.frame !== siteFrame) return;
  const occupancy = view.occupancy(siteFrame, siteHistoryPageSize);
  // The first site command may follow unrelated authorized work. Receipts
  // without events and changes in other frames cannot determine its origin.
  const origin = journal.birthBatch(root.id);
  if (!origin) return;
  const entries: SiteEntry[] = [
    {
      revision: origin.revision,
      data: surface.recipe.construction as SiteRecord,
      fingerprint: surface.recipe.dependencyFingerprint,
    },
  ];
  const batches = journal.batches(undefined, siteHistoryPageSize);
  if (batches.at(-1)?.revision !== journal.head().revision)
    throw new ProjectionFault("BudgetExceeded");
  // Historical carriers remain authoritative even if their physical owner was destroyed.
  // A scan of live occupancy alone would silently rewind the site to an earlier survey.
  for (const batch of batches) {
    if (batch.revision <= origin.revision) continue;
    const previous = entries.at(-1);
    if (!previous) throw Error("Missing preceding site witness");
    if (
      batch.events.length &&
      batch.events.every((e) => e.kind === "Relation.Add" && e.edge.relation === supportRelation)
    ) {
      const facts = batch.events.flatMap((e) => (e.kind === "Relation.Add" ? [e.edge] : []));
      const locals = new Set(previous.data.plan.placed.map((piece) => owner(piece.id)));
      if (!facts.some((e) => locals.has(e.from) || locals.has(e.to))) continue;
      const data = recordServiceFacts(previous.data, facts);
      // No occupied body has moved and this batch creates no body. The original
      // relation events themselves are the audit trail; no extra entity owns them.
      entries.push({
        revision: batch.revision,
        data,
        fingerprint: batch.outcome.hash,
        delta: {
          revision: batch.revision,
          bindings: batch.outcome.bindings,
          blocked: [],
        },
      });
      continue;
    }
    // A site addition binds this exact surface and the new site-owned bodies in its receipt.
    // Other providers can use the same frame and the same private construction field name.
    const participants = new Set(Object.values(batch.outcome.bindings));
    let needsCarrier = true;
    for (const event of batch.events) {
      if (event.kind === "Constraint.Append") {
        const c = event.constraint;
        // A retagged site record must never turn into an apparently unrelated event.
        // The namespace inside the hashed body and outside in the grant must agree.
        if (c.type !== siteObligations && !Object.hasOwn(c.data, siteObligations)) continue;
        if (c.owner !== root.id || c.type !== siteObligations)
          throw Error("Misdirected site appendix");
        const { record, delta } = decodeObligations(previous.data, c);
        entries.push({ revision: batch.revision, data: record, fingerprint: c.intent, delta });
        continue;
      }
      if (event.kind !== "Asset.Bind" || event.binding.frame !== siteFrame) continue;
      const binding = event.binding;
      if (!binding.owner.startsWith("site:")) continue;
      const construction = binding.recipe.construction as {
        siteAddition?: SiteDelta & { record: SiteRecord };
      };
      const addition = construction.siteAddition;
      // Independent operations may bind both owners as well. Site stock always uses this
      // preparation format, including stock delivered by another package. An envelope that
      // explicitly declares both owners still fails if those stock fields were stripped.
      const stockFields = ["form", "style", "floors", "cellSize"];
      const stockRecipe =
        Object.keys(construction).length === stockFields.length + Number(addition !== undefined) &&
        stockFields.every((key) => Object.hasOwn(construction, key));
      const bound = participants.has(root.id) && participants.has(binding.owner);
      if (!bound || !stockRecipe) {
        const claimed = Object.values(addition?.bindings ?? {});
        if ((bound || stockRecipe) && claimed.includes(root.id) && claimed.includes(binding.owner))
          throw Error("Invalid site continuation");
        continue;
      }
      // prepareBatch stores the joined witness on the first new body. A missing or malformed
      // carrier must not silently rewind the site to its preceding revision.
      if (addition === undefined && !needsCarrier) continue;
      if (!needsCarrier || !addition || typeof addition !== "object")
        throw Error("Invalid site continuation");
      needsCarrier = false;
      const { record, ...delta } = addition;
      if (
        !Number.isSafeInteger(delta.revision) ||
        delta.revision <= 1 ||
        delta.revision !== batch.revision ||
        !Array.isArray(delta.blocked)
      )
        throw Error("Invalid site continuation");
      entries.push({
        revision: delta.revision,
        data: record,
        fingerprint: binding.recipe.dependencyFingerprint,
        delta,
      });
    }
  }
  entries.sort((a, b) => a.revision - b.revision);
  const latest = entries.at(-1);
  if (!latest || new Set(entries.map((e) => e.revision)).size !== entries.length)
    throw Error("Ambiguous site history");
  return { ground: parseLocalId(root.id.slice(5), ""), entries, data: latest.data, occupancy };
}
/** The original survey already owns every tile and body. Repeating those arrays on each
 * activity change would make a handful of small commands larger than a whole save slot. */
interface SurveyAppendix extends SiteDelta {
  /** Logical record only. A ceiling on the same surface does not repeat physical data. */
  readonly facts: Omit<SiteRecord, "plan">;
  /** Sorted, sparse road changes only. Recovery independently verifies routing and terrain. */
  readonly changes: readonly (readonly [number, SitePlan["tiles"][number]])[];
}

/** @param before - Verified prior plan. @param next - Verified extension with unchanged owners.
 * @param delta - Pinned command aliases and occupied cells. @returns Canonical scoped evidence. */
function encodeObligations(before: SiteRecord, next: SiteRecord, delta: SiteDelta) {
  const { request, edges, decisions, plan, siteSource } = next;
  const changes: (readonly [number, SitePlan["tiles"][number]])[] = [];
  // Exact historical reuse is the common path. Avoid even serializing terrain in that case.
  if (before.plan !== plan)
    plan.tiles.forEach((tile, i) => {
      if (canonicalJson(before.plan.tiles[i]) !== canonicalJson(tile)) changes.push([i, tile]);
    });
  const body: SurveyAppendix = {
    ...delta,
    facts: { request, edges, decisions, ...(siteSource && { siteSource }) },
    changes,
  };
  return { [siteObligations]: body };
}

/** @param before - Prior revision in journal order. @param c - Detached World envelope.
 * @returns Cumulative facts and the exact bindings for this publication. Re-encoding
 * later checks canonical order, all payload fields, the command identity and the digest. */
function decodeObligations(before: SiteRecord, c: ConstraintWitness) {
  const body = c.data[siteObligations] as SurveyAppendix | undefined;
  if (
    !body ||
    body.revision !== c.revision ||
    !Array.isArray(body.blocked) ||
    !Array.isArray(body.changes) ||
    body.changes.length > before.plan.tiles.length
  )
    throw Error("Invalid site appendix");
  const { revision, bindings, blocked, facts, changes } = body;
  let plan = before.plan;
  if (changes.length) {
    const tiles = [...plan.tiles];
    let previous = -1;
    for (const [i, tile] of changes as SurveyAppendix["changes"]) {
      if (!Number.isSafeInteger(i) || i <= previous || i >= tiles.length)
        throw Error("Invalid site tile change");
      tiles[i] = tile;
      previous = i;
    }
    plan = { ...plan, tiles };
  }
  return { record: { ...facts, plan }, delta: { revision, bindings, blocked } };
}

/** @param before - Last verified obligations. @param next - Later proposed cumulative state.
 * @returns Whether every published restriction, activation and service survives. A physical
 * snapshot can remain entirely valid after someone deletes a ceiling from a damaged save.
 * Geometry checks alone would then let a future addition exceed the original ceiling. */
function keepsObligations(before: SiteRecord, next: SiteRecord) {
  const retains = (prior: readonly unknown[] = [], later: readonly unknown[] = []) => {
    const keys = new Set(later.map((item) => canonicalJson(item)));
    return prior.every((item) => keys.has(canonicalJson(item)));
  };
  const a = before.request,
    b = next.request;
  const choices = new Map(next.decisions.map((d) => [d.id, d]));
  return (
    retains(a.items, b.items) &&
    retains(a.links, b.links) &&
    retains(a.samples, b.samples) &&
    retains(a.features, b.features) &&
    retains(a.featureLinks, b.featureLinks) &&
    retains(a.populations, b.populations) &&
    retains(a.typeLimits, b.typeLimits) &&
    retains(a.measurements, b.measurements) &&
    retains(before.edges, next.edges) &&
    before.decisions.every((d) => {
      const current = choices.get(d.id);
      return (
        current?.requested === d.requested &&
        retains(d.uses, current.uses) &&
        retains(d.supports, current.supports)
      );
    })
  );
}

/** @param before - Independently established poses and provider choices. @param facts - Newly
 * published service edges. @returns A survey reconstructed solely from physical records and
 * the durable relation endpoints. A service requires its host-defined five-cell reach whether
 * its consumer is new or already committed. Concrete joints/capacity are rechecked by the reader. */
function recordServiceFacts(before: SiteRecord, facts: readonly RelationRecord[]): SiteRecord {
  const members = new Set(before.request.items.map((p) => owner(p.id)));
  const edges = [...before.edges],
    known = new Set(edges.map((e) => canonicalJson(e)));
  const links = [...before.request.links];
  for (const edge of facts) {
    const key = canonicalJson(edge);
    if (
      edge.relation !== supportRelation ||
      !members.has(edge.from) ||
      !members.has(edge.to) ||
      known.has(key)
    )
      throw new ProjectionFault("RejectedAssignment");
    known.add(key);
    edges.push(edge);
    const from = edge.from.slice(5),
      to = edge.to.slice(5);
    if (!links.some((l) => l.kind === "near" && l.from === from && l.to === to && l.distance <= 5))
      links.push({ kind: "near", from, to, distance: 5 });
  }
  return {
    request: { ...before.request, links },
    plan: before.plan,
    decisions: before.decisions,
    edges,
  };
}
/** @param data - One retained complete survey. @param kit - Independently pinned evidence.
 * @param cold - Memo for the exact immutable record in one cold reader invocation.
 * @param deferFitted - Cold genesis with independent original contact source reading.
 * @returns The outstanding pairs to check before returning any scoped read.
 * Other callers still require proximity. */
function validateRecord(
  data: SiteRecord,
  kit: SiteInstallation,
  cold?: ColdDistrictMeasurements,
  deferFitted = false,
) {
  const { metadata, stock } = kit;
  const floorObservation = deferFitted ? { missing: false } : undefined;
  const socketUnavailable = floorObservation
    ? () => {
        floorObservation.missing = true;
      }
    : undefined;
  if (
    !Array.isArray(data.edges) ||
    data.edges.length > 6400 ||
    Object.hasOwn(data.plan, "siteSource") ||
    Object.hasOwn(data.request, "siteSource") ||
    !verifySite(data.request, data.plan, stock, undefined, undefined, socketUnavailable) ||
    !checkDistricts(data.request, data.plan, kit, undefined, cold) ||
    !checkSiteDecisions(metadata, stock, data.request, data.decisions, data.edges)
  )
    throw Error(floorObservation?.missing ? "IncompleteContext" : "Invalid site survey");
  // Historical catalogs cannot acquire the meaning of a new predicate from forged
  // worker data or a checkpoint carrying an otherwise well-shaped feature mask.
  if (data.request.links.some((l) => l.terminals !== undefined)) {
    if (!supportsPortalLinks(metadata)) throw Error("Unavailable named approaches");
    metadata.resolve(portalOperation, "operation", siteContext, "/site/links");
  }
  if (data.request.items.some((p) => p.facing !== undefined)) {
    if (!supportsSiteOrientation(metadata)) throw Error("Unavailable orientation authority");
    metadata.resolve(siteFacingOperation, "operation", siteContext, "/site/facing");
  }
  if (
    data.request.items.some((p) => p.centreMask !== undefined) &&
    !supportsSpatialPalette(metadata)
  )
    throw Error("Unavailable spatial palette authority");
  const reaches = new Set(data.request.crossings?.map((c) => c.id));
  if (reaches.size) {
    if (!kit.reaches) throw Error("Unavailable deck authority");
    metadata.resolve("reach:cross", "operation", siteContext, "/site/crossings");
    if (data.request.links.some((l) => l.via !== undefined && reaches.has(l.via)))
      metadata.resolve("reach:via", "operation", siteContext, "/site/links");
  }
  if (data.request.links.some((l) => l.via !== undefined && !reaches.has(l.via)))
    metadata.resolve("traverse:via", "operation", siteContext, "/site/links");
  for (const feature of data.request.features ?? []) {
    if (!feature.allowedCells) continue;
    const op =
      feature.kind !== "river"
        ? "district:contains"
        : feature.crossing
          ? "district:cross"
          : "district:through";
    metadata.resolve(op, "operation", siteContext, "/site/features");
  }
  const decisions = new Map(data.decisions.map((d) => [d.id, d]));
  for (const item of data.request.items) {
    parseLocalId(item.id, "");
    const row = stock.form(item.form),
      decision = decisions.get(item.id);
    if (
      !row ||
      !matchesParcel(row, item, data.request.cellSize) ||
      !decision ||
      siteApproach(row, decision.requested, decision.uses) !== item.entrance
    )
      throw Error("Invalid site construction");
  }
  // Index positive supports once. A densely linked input must not turn cold
  // recovery into a scan of the entire relation product per service edge.
  const near = new Set(
    data.request.links
      .filter((l) => l.kind === "near" && l.distance <= 5)
      .map((l) => owner(l.from) + "/" + owner(l.to)),
  );
  const services = new Set<string>();
  let pending: string[] | undefined;
  for (const edge of data.edges as readonly RelationRecord[]) {
    const key = edge.from + "/" + edge.to;
    if (edge.relation !== supportRelation || services.has(key))
      throw Error("Missing service witness");
    if (!near.has(key)) {
      if (!deferFitted) throw Error("Missing service witness");
      (pending ??= []).push(socketServiceKey(edge.from.slice(5), edge.to.slice(5)));
    }
    services.add(key);
  }
  const fitted = pairStations(
    data.request.items,
    data.edges.map((e: RelationRecord) => ({
      from: e.from.slice(5),
      to: e.to.slice(5),
      kind: "near" as const,
      distance: 5,
    })),
    data.request.cellSize,
    stock,
    data.request.links,
  );
  if (typeof fitted === "string" || canonicalJson(fitted) !== canonicalJson(data.request.items))
    throw Error("Invalid service interface");
  return pending;
}
