import { sealAssetRecipe, validateBuiltAsset, validatePreparedAsset } from "@scenurgy/asset-sdk";
import {
  canonicalHash,
  canonicalJson,
  ContractFault,
  freezeData,
  GenerationGateway,
  parseDurableId,
} from "@scenurgy/contracts";
import type { DurableId } from "@scenurgy/contracts";
import type {
  GenerationExecution,
  GenerationSnapshot,
  InstalledLayoutCapability,
} from "@scenurgy/generation";
import { occupiedAssetBounds, WorldFault } from "@scenurgy/world";
import type {
  AssetBinding,
  GenerationTicket,
  Proposal,
  WorldEvent,
  WorldJournal,
} from "@scenurgy/world";
import { siteContext } from "../../specialists/site/catalog";
import { siteHistoryPageSize } from "../../specialists/site/history";
import type { SiteInstallation } from "../../specialists/site/installation";
import type { GroundedDistrictRequest, GroundedDistrictSurvey } from "../grounded-district";
import { proposeLiteralElevatedApproach } from "../literal-approach";
import { captureRoadChoice } from "../road-choice";
import { projectRoadStock } from "../road-stock";
import { frame, ids, literalAuthority, literalPin, literalRoadMembers } from "./catalog";
import {
  linkedLiteralEdition,
  retainedLiteralForElevation,
  type LiteralRoadObservation,
  type LiteralRoadPorts,
} from "./index";
import {
  fixedGradeReader,
  installLiteralElevation,
  installReplayableLiteralElevation,
  liftLimit,
  liftRoles,
  liftStockPin,
  witnessForGrade,
  literalLiftDraft,
  literalLiftMembers,
  readLiftSelection,
} from "./lift-catalog";
import type { LiteralLiftRole, LiteralLiftSelection } from "./lift-catalog";
import { readLiftAppend, type LiftRecord } from "./lift-history";
import { captureFixedGradePlan, fixedGradeDistrict, type FixedGradePlan } from "./replay-plan";
import { indexedCrossingSelection } from "./site-grade";

export {
  installLiteralElevation,
  installReplayableLiteralElevation,
  literalLiftDraft,
  literalLiftMembers,
};
export { fixedGradeDistrict, type FixedGradeReader, type FixedGradePlan } from "./replay-plan";
export {
  indexedGradeRoles,
  indexedUpperGradeSearch,
  normalizeIndexedSiteGrade,
  projectIndexedSiteGrade,
  type IndexedSiteGradeNomination,
  type LiteralGradeRequirement,
  type MeasuredGradeApron,
} from "./site-grade";
export type { LiteralLiftRole, LiteralLiftSelection };
/** Selection can see a recorded append without treating the marker as proof. */
export { witnessForGrade as literalGradeWitness } from "./lift-catalog";

type Confirmed = NonNullable<Awaited<ReturnType<typeof retainedLiteralForElevation>>>;
type Slot = ReturnType<typeof literalLiftMembers>[number];

interface Retained {
  readonly source: AssetBinding;
  readonly wedge: AssetBinding;
  readonly landing: AssetBinding;
}
export interface LiftRead extends Retained {
  readonly snapshot: GenerationSnapshot;
  /** Newly indexed originals at the same snapshot. Nothing here is written to World. */
  readonly observation: LiteralRoadObservation;
}
export interface LiftPlan {
  readonly exit: DurableId;
  readonly destination: DurableId;
  /** Exact nominated topology, no alternative lane or unpinned station on cold replay. */
  readonly district: GroundedDistrictRequest;
  readonly survey: GroundedDistrictSurvey;
  /** Selected, re-measurable evidence policy. Old surveys leave it absent. */
  readonly clearance?: FixedGradePlan["clearance"];
}

export interface LiteralLiftPorts {
  readonly literal: LiteralRoadPorts;
  /** Grant these *exact* new role slots on this unchanged retained triple; never a region-wide grant. */
  permit(
    selection: LiteralLiftSelection,
    snapshot: GenerationSnapshot,
    retained: Retained,
  ): readonly LiteralLiftRole[] | undefined;
  /** Reopen the host-reviewed corridor and independent footing/obstruction evidence every time.
   * For recovery, resolve the original nomination using the retained history, never ask for permission. */
  observe(
    selection: LiteralLiftSelection,
    prior: LiftRead,
    slots: readonly Slot[],
    signal: AbortSignal,
  ): Promise<LiftPlan | undefined>;
}

const current = (journal: WorldJournal, snapshot: GenerationSnapshot) =>
  journal.head() === snapshot.head && journal.read() === snapshot.view;

function priorAt(
  journal: WorldJournal,
  snapshot: GenerationSnapshot,
  kit: SiteInstallation,
  owner: DurableId,
): Retained | undefined {
  const birth = journal.birthBatch(owner);
  const pin = literalPin(kit);
  if (
    !birth ||
    !pin ||
    snapshot.head.revision >= siteHistoryPageSize ||
    snapshot.head.revision !== birth.revision ||
    snapshot.view.lastConstraint(owner, witnessForGrade(kit))
  )
    return;
  const names = literalRoadMembers(birth.outcome.hash);
  const wedge = snapshot.view.asset(owner);
  const landing = snapshot.view.asset(names.landing);
  if (
    names.wedge !== owner ||
    !wedge ||
    !landing ||
    wedge.recipe.provider !== ids.wedge.provider ||
    landing.recipe.provider !== ids.landing.provider ||
    wedge.recipe.packageDigest !== pin.digest ||
    landing.recipe.packageDigest !== pin.digest ||
    journal.birthBatch(landing.owner) !== birth
  )
    return;
  const room = snapshot.view.occupancy(frame, liftLimit + 3);
  const roots = room.assets.filter(({ owner: id }) => id !== wedge.owner && id !== landing.owner);
  const source = roots[0];
  if (!source || roots.length !== 1 || room.assets.length !== 3 || room.reservations.length) return;
  // This is only an authority nomination. Before preparing any output, the reader also
  // authenticates the actual original Site birth, exact prior group, and both physical streams.
  return { source, wedge, landing };
}

/** Compose the pinned prefix with freshly measured new material, then seal the ordinary road
 * providers in one batch. A cold operation may only remeasure, never replan alternatives. */
async function prepareLift(
  journal: WorldJournal,
  kit: SiteInstallation,
  ports: LiteralLiftPorts,
  prior: Confirmed,
  selection: LiteralLiftSelection,
  roles: readonly LiteralLiftRole[],
  intent: string,
  revision: number,
  signal: AbortSignal,
) {
  const pin = liftStockPin(kit);
  if (!pin) return;
  const { snapshot, source } = prior.original;
  const { head } = snapshot;
  const [wedge, landing] = prior.stock;
  const slots = freezeData(literalLiftMembers(intent, roles));
  const observed = prior.observed;
  // The independently read prefix may not be changed by its downstream survey provider.
  // These already bounded buffers are disposable; the proof below keeps its own streams.
  const forSurvey = structuredClone(observed);
  const lifted = await ports.observe(
    selection,
    { snapshot, source, wedge: wedge.asset, landing: landing.asset, observation: forSurvey },
    slots,
    signal,
  );
  signal.throwIfAborted();
  if (!lifted || !current(journal, snapshot)) return;
  const { district, survey, exit, destination, clearance } = lifted;
  if (clearance !== undefined && (!fixedGradeReader(kit) || !indexedCrossingSelection(selection)))
    return;
  const lanes = new Set(slots.filter(({ kind }) => kind === "lane").map(({ owner }) => owner));
  const bearings = new Set(
    slots.filter(({ kind }) => kind === "bearing").map(({ owner }) => owner),
  );
  if (
    district.frame !== frame ||
    district.gradePermille !== selection.gradePermille ||
    district.headroomMm < observed.headroomMm ||
    district.stations.some(({ candidates }) => candidates.length !== 1) ||
    district.corridors.length !== lanes.size ||
    district.corridors.some(({ required, lane }) => !required || !lanes.has(lane.id)) ||
    district.junctions.length ||
    !bearings.size ||
    !observed.obstacles
  )
    return;

  const found = proposeLiteralElevatedApproach(
    {
      transition: {
        frame,
        owner: wedge.asset.owner,
        fromM: observed.fromM,
        toMm: observed.toMm,
        widthMm: observed.widthMm,
        headroomMm: observed.headroomMm,
        gradePermille: prior.selection.gradePermille,
        bedM: observed.bedM,
      },
      entry: parseDurableId("gradejoin:" + intent + ":entry-station", ""),
      exit: { id: exit, atMm: observed.landingEndMm },
      destination,
      landingThicknessMm: observed.landingThicknessMm,
      ...(clearance && { protectedCrossing: true }),
      district: {
        ...district,
        forbidden: [...(district.forbidden ?? []), { from: destination, to: exit }],
      },
    },
    {
      retained: {
        from: observed.pavement,
        to: { frame, id: landing.asset.owner, ...landing.mesh },
        foundation: observed.soil,
        obstacles: observed.obstacles,
      },
      wedge: { frame, id: wedge.asset.owner, ...wedge.mesh },
      elevated: {
        ...survey,
        candidates(lane, network) {
          const candidates = survey.candidates(lane, network);
          return candidates.every(({ request, pinned }) => pinned && bearings.has(request.id))
            ? candidates
            : [];
        },
      },
    },
    signal,
  );
  if (found.kind !== "Verified") return;

  const prefix = await canonicalHash({
    bindings: [source, wedge.asset, landing.asset].map(({ owner, recipe }) => [
      owner,
      recipe.digest,
    ]),
    literalIntent: prior.birth.outcome.hash,
    review: selection.review,
  });
  const scope = { intent, survey: prefix };
  const locked = await captureRoadChoice(found.district, scope);
  if (!locked) return;
  const stock = await projectRoadStock(found.district, scope, locked.digest, signal);
  if (stock?.length !== slots.length || !current(journal, snapshot)) return;
  const byOwner = new Map(stock.map((piece) => [piece.owner, piece]));
  const bindings: AssetBinding[] = [];
  for (const slot of slots) {
    signal.throwIfAborted();
    const part = byOwner.get(slot.owner);
    if (
      !part ||
      part.kind !== slot.kind ||
      part.provider !== slot.provider ||
      part.outputType !== slot.type ||
      part.frame !== frame
    )
      return;
    const recipe = await sealAssetRecipe({
      provider: part.provider,
      outputType: part.outputType,
      catalog: head.catalog,
      packageDigest: pin.digest,
      recipeVersion: 1,
      dependencyFingerprint: intent,
      construction: part.construction,
    });
    validateBuiltAsset(validatePreparedAsset(recipe), {
      schemaVersion: 1,
      recipe: recipe.digest,
      level: 0,
      geometry: [part.geometry],
    });
    const binding: AssetBinding = {
      schemaVersion: 1,
      owner: part.owner,
      frame,
      pose: part.pose,
      recipe,
    };
    const bounds = occupiedAssetBounds(binding);
    if (bounds.min.some((n) => n < -64) || bounds.max.some((n) => n > 64)) return;
    bindings.push(binding);
  }
  const common = { selection, roles, prefix, choice: locked.digest };
  const fixed = fixedGradeReader(kit);
  const replay =
    fixed &&
    captureFixedGradePlan(
      source.owner,
      observed,
      exit,
      destination,
      district,
      found.district,
      clearance,
    );
  if (fixed && !replay) return;
  const record: LiftRecord = replay ? { ...common, version: 2, replay } : { ...common, version: 1 };
  const events: WorldEvent[] = bindings.map((b) => ({
    kind: "Entity.Genesis",
    entity: { id: b.owner, types: [b.recipe.outputType ?? ""], design: b.recipe.provider },
  }));
  const type = witnessForGrade(kit);
  events.push({
    kind: "Constraint.Append",
    constraint: {
      schemaVersion: 1,
      owner: selection.wedge,
      type,
      catalog: head.catalog,
      revision,
      intent,
      data: { ...record },
      digest: await canonicalHash(record),
    },
  });
  for (const binding of bindings) events.push({ kind: "Asset.Bind", binding });
  signal.throwIfAborted();
  if (!current(journal, snapshot)) return;
  const proposal: Proposal = freezeData({
    events,
    bindings: Object.fromEntries(slots.map((s) => [s.role, s.owner])),
  });
  canonicalJson(proposal); // Apply the aggregate journal limit, not just each asset's cap.
  return { proposal, stock, record, path: found.path };
}

/** Review the same registered grade proposal without claiming a command or
 * consulting the permission port. Only the trusted root host calls this with
 * its provider's finite role declaration; World write/F11 remain separate. */
export async function probeLiteralElevation(
  journal: WorldJournal,
  kit: SiteInstallation,
  command: string,
  ports: LiteralLiftPorts,
  nominated: readonly LiteralLiftRole[],
  signal: AbortSignal,
) {
  const snapshot = journal.snapshot();
  const { head } = snapshot;
  signal.throwIfAborted();
  if (!fixedGradeReader(kit) || head.parent || head.catalog !== kit.metadata.lock) return;
  const admitted = await new GenerationGateway(kit.metadata, literalAuthority(head)).admit(command);
  if (admitted.kind !== "Admitted" || admitted.ir.expectedRevision !== head.revision) return;
  const selection = readLiftSelection(admitted.ir);
  const roles = liftRoles(nominated);
  if (!selection || !roles || !priorAt(journal, snapshot, kit, selection.wedge)) return;
  const prior = await retainedLiteralForElevation(
    journal,
    kit,
    selection.wedge,
    ports.literal,
    signal,
    "exclusive",
  );
  if (
    !prior ||
    prior.original.snapshot.head !== head ||
    prior.original.snapshot.view !== snapshot.view
  )
    return;
  const fresh = await prepareLift(
    journal,
    kit,
    ports,
    prior,
    selection,
    roles,
    admitted.hash,
    head.revision + 1,
    signal,
  );
  if (fresh?.record.version !== 2) return;
  return Object.freeze({
    approval: Object.freeze({ ...snapshot, hash: admitted.hash }),
    fixed: freezeData(fresh.record.replay),
  });
}

/** Actual opt-in installed append writer. No user draft can pass a provider, role table or survey. */
export function literalElevationCapability(
  kit: SiteInstallation,
  ports: LiteralLiftPorts,
): InstalledLayoutCapability {
  const pin = liftStockPin(kit);
  if (!pin) throw Error("Unlinked gradejoin edition");
  return linkedLiteralEdition(kit, ports.literal, (journal) => {
    const allowed = new WeakMap<
      GenerationTicket,
      { selection: LiteralLiftSelection; roles: readonly LiteralLiftRole[]; old: Retained }
    >();
    // Capture only the exact normalized nomination chosen by solve. In v2
    // F11 does not call the live review provider a second time; it must measure
    // against the independently installed source program and current World.
    const recordedPlan = new WeakMap<GenerationTicket, FixedGradePlan>();
    const candidate = async ({
      ticket,
      snapshot,
      signal,
    }: Parameters<GenerationExecution["solve"]>[0]) => {
      const grant = allowed.get(ticket);
      if (!grant || !current(journal, snapshot)) return;
      const prior = await retainedLiteralForElevation(
        journal,
        kit,
        grant.selection.wedge,
        ports.literal,
        signal,
        "exclusive",
      );
      if (
        !prior ||
        prior.original.snapshot.head !== snapshot.head ||
        prior.original.snapshot.view !== snapshot.view
      )
        return;
      return prepareLift(
        journal,
        kit,
        ports,
        prior,
        grant.selection,
        grant.roles,
        ticket.intent.hash,
        snapshot.head.revision + 1,
        signal,
      );
    };
    const execution: GenerationExecution = {
      specialist: "settlement:gradejoin",
      authorize(ticket, snapshot) {
        const selection = readLiftSelection(ticket.ir);
        if (!selection || ticket.ir.expectedRevision !== snapshot.head.revision) return;
        const old = priorAt(journal, snapshot, kit, selection.wedge);
        if (!old) return;
        const roles = liftRoles(ports.permit(selection, snapshot, old));
        if (!roles || !current(journal, snapshot)) return;
        const owners = literalLiftMembers(ticket.intent.hash, roles);
        if (owners.some((slot) => snapshot.view.entity(slot.owner))) return;
        allowed.set(ticket, { old, selection, roles: freezeData(roles) });
        return {
          world: snapshot.head.world,
          timeline: snapshot.head.timeline,
          continuity: siteContext.continuity,
          genesisTypes: [...new Set(owners.map(({ type }) => type))],
          roles: owners.map(({ role }) => role),
          subjectGenesis: [],
          destroyIds: [],
          constraintWrites: [{ owner: selection.wedge, type: witnessForGrade(kit) }],
          assetBindings: owners.map(({ owner, provider }) => ({
            owner,
            provider,
            frame,
            packageDigest: pin.digest,
          })),
        };
      },
      async solve(context) {
        const fresh = await candidate(context);
        if (fresh?.record.version === 2) recordedPlan.set(context.ticket, fresh.record.replay);
        return fresh
          ? { kind: "Candidate", proposal: fresh.proposal }
          : {
              kind: "Unresolved",
              reason: current(journal, context.snapshot) ? "IncompleteContext" : "Stale",
            };
      },
      async verify(checked, context) {
        const grant = allowed.get(context.ticket);
        if (
          !grant ||
          checked.before !== context.snapshot.view ||
          checked.head !== context.snapshot.head ||
          checked.resultingCatalog !== kit.metadata.lock ||
          Object.values(grant.old).some(
            (old: AssetBinding) => checked.after.asset(old.owner) !== old,
          )
        )
          return false;
        if (!fixedGradeReader(kit)) {
          const fresh = await candidate(context);
          return !!fresh && canonicalJson(fresh.proposal) === canonicalJson(checked.proposal);
        }

        // A callback (or an old receipt) saying "no obstacles" cannot publish
        // by itself. Gated v2 publication always reruns the independent
        // footprint and seat checks before the World barrier.
        const { ticket, snapshot, signal } = context;
        const fixed = recordedPlan.get(ticket);
        if (!fixed) return false;
        const replayed = await fixedPorts(
          journal,
          kit,
          snapshot,
          grant.selection,
          grant.roles,
          ticket.intent.hash,
          fixed,
          signal,
        );
        if (!replayed) return false;
        const prior = await retainedLiteralForElevation(
          journal,
          kit,
          grant.selection.wedge,
          replayed.literal,
          signal,
          "exclusive",
        );
        if (!prior || !current(journal, snapshot)) return false;
        const independent = await prepareLift(
          journal,
          kit,
          replayed,
          prior,
          grant.selection,
          grant.roles,
          ticket.intent.hash,
          snapshot.head.revision + 1,
          signal,
        );
        return (
          !!independent && canonicalJson(independent.proposal) === canonicalJson(checked.proposal)
        );
      },
    };
    return {
      accepts: (ticket) => readLiftSelection(ticket.ir) !== undefined,
      execution,
      // An exact reviewed fixed-source grade is a one-shot delivery.
      // Legacy and retryable unreviewed requests retain the existing policy.
      singleUseReview: fixedGradeReader(kit) !== undefined,
    };
  });
}

/** Bind only the installed program to the retained normalized plan. Neither mode
 * grants stock: the surrounding coordinator or archived receipt owns exact membership. */
async function fixedPorts(
  journal: WorldJournal,
  kit: SiteInstallation,
  snapshot: GenerationSnapshot,
  selection: LiteralLiftSelection,
  roles: readonly LiteralLiftRole[],
  intent: string,
  plan: FixedGradePlan,
  signal: AbortSignal,
): Promise<LiteralLiftPorts | undefined> {
  const provider = fixedGradeReader(kit);
  const birth = journal.birthBatch(selection.wedge);
  if (!provider || !birth || !current(journal, snapshot)) return;
  const members = literalRoadMembers(birth.outcome.hash);
  if (members.wedge !== selection.wedge) return;
  const prior = [plan.source, members.wedge, members.landing];
  const suffix = literalLiftMembers(intent, roles).map(({ owner }) => owner);
  const source = await provider.read(journal, kit, snapshot, plan, prior, suffix, signal);
  if (!source || !current(journal, snapshot)) return;
  return {
    literal: {
      permit: () => false,
      observe: (selected, origin) =>
        Promise.resolve(
          selected.source === plan.source &&
            origin.snapshot.head === snapshot.head &&
            origin.snapshot.view === snapshot.view &&
            current(journal, snapshot)
            ? structuredClone(source.source)
            : undefined,
        ),
    },
    permit: () => undefined,
    observe: (selected, origin) =>
      Promise.resolve(
        canonicalJson(selected) === canonicalJson(selection) &&
          origin.snapshot.head === snapshot.head &&
          origin.snapshot.view === snapshot.view &&
          current(journal, snapshot)
          ? {
              exit: plan.exit,
              destination: plan.destination,
              district: fixedGradeDistrict(plan),
              survey: source.survey,
              ...(plan.clearance && { clearance: plan.clearance }),
            }
          : undefined,
      ),
  };
}

/** Legacy explicit host callback reader. The separately pinned v2 cannot use this path. */
export function restoreLiteralElevation(
  journal: WorldJournal,
  kit: SiteInstallation,
  wedge: DurableId,
  ports: LiteralLiftPorts,
  signal: AbortSignal,
) {
  return fixedGradeReader(kit)
    ? Promise.resolve(undefined)
    : restoreLift(journal, kit, wedge, signal, ports);
}

/** The exact installed v2 receipt resolver. No out-of-band geometry, planner or author grant. */
export function restoreRecordedLiteralElevation(
  journal: WorldJournal,
  kit: SiteInstallation,
  wedge: DurableId,
  signal: AbortSignal,
) {
  return fixedGradeReader(kit)
    ? restoreLift(journal, kit, wedge, signal)
    : Promise.resolve(undefined);
}

async function restoreLift(
  journal: WorldJournal,
  kit: SiteInstallation,
  wedge: DurableId,
  signal: AbortSignal,
  legacy?: LiteralLiftPorts,
) {
  signal.throwIfAborted();
  try {
    const snapshot = journal.snapshot();
    const envelope = legacy ? undefined : await readLiftAppend(journal, snapshot, kit, wedge);
    const ports =
      legacy ??
      (envelope?.record.version === 2
        ? await fixedPorts(
            journal,
            kit,
            snapshot,
            envelope.record.selection,
            envelope.record.roles,
            envelope.batch.outcome.hash,
            envelope.record.replay,
            signal,
          )
        : undefined);
    if (!ports) return undefined;
    const prior = await retainedLiteralForElevation(
      journal,
      kit,
      wedge,
      ports.literal,
      signal,
      "append",
    );
    const appended = prior?.extension;
    if (!prior || !appended) return;
    const { batch, record } = appended;
    const basis = {
      ...snapshot.head,
      timeline: batch.timeline,
      revision: batch.priorRevision,
      writerEpoch: batch.writerEpoch,
      nextSequence: batch.firstSequence,
    };
    const read = await new GenerationGateway(kit.metadata, literalAuthority(basis)).admit(
      literalLiftDraft(basis, batch.outcome.commandId, record.selection),
    );
    if (read.kind !== "Admitted" || read.hash !== batch.outcome.hash || !current(journal, snapshot))
      return;
    const result = await prepareLift(
      journal,
      kit,
      ports,
      prior,
      record.selection,
      record.roles,
      read.hash,
      batch.revision,
      signal,
    );
    if (
      !result ||
      canonicalJson(result.record) !== canonicalJson(record) ||
      canonicalJson(result.proposal.events) !== canonicalJson(batch.events) ||
      canonicalJson(result.proposal.bindings) !== canonicalJson(batch.outcome.bindings) ||
      !current(journal, snapshot)
    )
      return;
    return {
      prior: prior.stock,
      stock: result.stock,
      observation: prior.observed,
      path: result.path,
      choice: result.record.choice,
    };
  } catch (error) {
    signal.throwIfAborted();
    if (
      error instanceof ContractFault ||
      error instanceof WorldFault ||
      error instanceof RangeError
    )
      return;
    throw error;
  }
}
