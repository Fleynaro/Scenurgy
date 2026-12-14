import {
  canonicalJson,
  ContractFault,
  GenerationGateway,
  parseDurableId,
  type DurableId,
} from "@scenurgy/contracts";
import {
  GenerationCoordinator,
  type GenerationExecution,
  type GenerationSnapshot,
  type InstalledLayoutCapability,
} from "@scenurgy/generation";
import {
  WorldFault,
  WorldProtocol,
  type AssetBinding,
  type EventBatch,
  type GenerationTicket,
  type Proposal,
  type WorldJournal,
} from "@scenurgy/world";
import { siteRoot } from "../../semantics/site-stock";
import { siteContext } from "../../specialists/site/catalog";
import type { SiteInstallation } from "../../specialists/site/installation";
import {
  frame,
  ids,
  literalAuthority,
  literalPin,
  literalRoadDraft,
  literalRoadMembers,
  readLiteralSelection,
  type LiteralRoadMembers,
  type LiteralRoadSelection,
} from "./catalog";
import { measureLiteralGroup, type LiteralRoadObservation } from "./stock";
import { readLiftAppend, type LiftAppend } from "./lift-history";

export { installLiteralRoads, literalRoadDraft, literalRoadMembers } from "./catalog";
export type { LiteralRoadSelection } from "./catalog";
export type { LiteralRoadObservation } from "./stock";
export {
  decodeIndexedLiteralSiteAperture,
  nominateIndexedLiteralSiteAperture,
  opposedSiteStubs,
  projectIndexedLiteralSiteAperture,
  type LiteralTerminalRequirement,
} from "./site-terminal";

/** The indexed World type of the actual retained free-end connector. */
export const literalTransitionType = ids.wedge.type;
export const literalLandingType = ids.landing.type;

export interface LiteralRoadOrigin {
  readonly snapshot: GenerationSnapshot;
  readonly source: AssetBinding;
  readonly birth: EventBatch;
}

/** Host-owned physical read and explicit grant, completely separate from the
 * public wire format. Recovery may remeasure but never asks for new write authority. */
export interface LiteralRoadPorts {
  /** @param selection - Exact nominated source/aperture, not its proposed geometry.
   * @param origin - Current independently pinned terrain carrier.
   * @returns Whether this installed host approves both new members in this scope. */
  permit(selection: LiteralRoadSelection, origin: LiteralRoadOrigin): boolean;
  /** @param selection - Admitted symbolic nomination.
   * @param origin - Original unchanged signed source plus the reader's current snapshot.
   * @param signal - Operation lifetime, checked before reenabling the source.
   * @returns Real retained pavement/soil and a compatible short landing allowed by this host.
   * Reopen the actual source on each call; missing occupant/soil coverage is not empty. */
  observe(
    selection: LiteralRoadSelection,
    origin: LiteralRoadOrigin,
    signal: AbortSignal,
  ): Promise<LiteralRoadObservation | undefined>;
}

const historyLimit = 100;
const hash = (value: unknown): value is string =>
  typeof value === "string" && /^[0-9a-f]{64}$/u.test(value);
const identity = { position: [0, 0, 0], rotation: [0, 0, 0, 1] };

/** @param journal - Same verified writer or restored journal.
 * @param latched - Captured read-only world snapshot. @param source - Requested live terrain.
 * @param members - Exact known pair only during restoration, never reusable authorization.
 * @returns Original immutable Site provenance for an otherwise exclusive frame. */
function origin(
  journal: WorldJournal,
  latched: GenerationSnapshot,
  source: DurableId,
  members?: LiteralRoadMembers,
  extension?: LiftAppend,
): LiteralRoadOrigin | undefined {
  const { head, view } = latched;
  const [root, extra] = view.byType(siteRoot, undefined, 2);
  const asset = view.asset(source),
    birth = journal.birthBatch(source);
  if (
    head.revision > historyLimit ||
    !root ||
    extra ||
    root.id !== source ||
    root.status !== "live" ||
    !asset ||
    asset.frame !== frame ||
    asset.recipe.catalog !== head.catalog ||
    canonicalJson(asset.pose) !== canonicalJson(identity) ||
    !birth ||
    birth.catalog !== head.catalog ||
    birth.world !== head.world ||
    journal.batchAtRevision(birth.revision) !== birth ||
    !birth.events.some(
      (e) =>
        e.kind === "Asset.Bind" &&
        e.binding.owner === source &&
        canonicalJson(e.binding) === canonicalJson(asset),
    )
  )
    return;
  const receipt =
    birth.timeline === head.timeline
      ? journal.receipt(birth.outcome.commandId)
      : journal.inheritedReceipt(birth.timeline, birth.outcome.commandId);
  if (
    receipt?.kind !== "Committed" ||
    receipt.firstSequence !== birth.firstSequence ||
    receipt.cursor > head.commandCursor ||
    canonicalJson(receipt.outcome) !== canonicalJson(birth.outcome)
  )
    return;
  const room = view.occupancy(frame, historyLimit);
  const owners = new Set(members ? [source, members.wedge, members.landing] : [source]);
  if (extension) {
    if (
      !members ||
      extension.snapshot !== latched ||
      extension.record.selection.wedge !== members.wedge
    )
      return;
    for (const extra of extension.slots) owners.add(extra.owner);
  }
  // This is an explicitly exclusive opt-in edition, not a new reservation
  // inference about abandoned/mechanically moving/unmeasured Site occupants.
  if (
    room.reservations.length ||
    room.assets.length !== owners.size ||
    room.assets.some((candidate) => !owners.has(candidate.owner))
  )
    return;
  return { snapshot: latched, source: asset, birth };
}

/** @param group - Exactly two independently remeasured SDK bindings. @returns One atomic normal delta. */
function proposal(group: NonNullable<Awaited<ReturnType<typeof measureLiteralGroup>>>): Proposal {
  const [wedge, landing] = group;
  const joined = [wedge.asset, landing.asset];
  return {
    events: [
      ...joined.map((asset) => ({
        kind: "Entity.Genesis" as const,
        entity: {
          id: asset.owner,
          types: [asset.recipe.outputType ?? ""],
          design: asset.recipe.provider,
        },
      })),
      ...joined.map((binding) => ({ kind: "Asset.Bind" as const, binding })),
    ],
    bindings: { [ids.wedge.role]: wedge.asset.owner, [ids.landing.role]: landing.asset.owner },
  };
}

/** @param journal - Actual current immutable root, not a request URL.
 * @param receipt - Newly validated terrain origin for this epoch.
 * @returns Whether both writer state and immutable facts are still the captured ones. */
function current(journal: WorldJournal, receipt: LiteralRoadOrigin) {
  return journal.head() === receipt.snapshot.head && journal.read() === receipt.snapshot.view;
}

/** @param pin - Exact installed recipe package hash. @param intent - Old or currently admitted hash.
 * @param selection - The narrowly authorized pair selection. @param original - Exact source.
 * @param journal - Active read host. @param ports - Trusted independent observations.
 * @param signal - Operation lifetime. @returns Fresh measured output or a normal refusal. */
async function remeasure(
  pin: string,
  intent: string,
  selection: LiteralRoadSelection,
  original: LiteralRoadOrigin,
  journal: WorldJournal,
  ports: LiteralRoadPorts,
  signal: AbortSignal,
) {
  try {
    const observed = await ports.observe(selection, original, signal);
    if (!observed || !current(journal, original)) return;
    const measured = await measureLiteralGroup(
      original.snapshot.head,
      intent,
      pin,
      selection,
      original.source.recipe.digest,
      observed,
      signal,
    );
    return measured && current(journal, original) ? { stock: measured, observed } : undefined;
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

/** @param journal - Exact current root. @param kit - Installed literal provider.
 * @param command - Original normalized-review input. @param ports - Trusted source
 * read; this function never asks for its grant. @param signal - Review lifetime.
 * @returns The common pinned approval baseline only after checking the actual
 * proposed connector and landing. No claim, World mutation or reusable mesh. */
export async function probeLiteralRoad(
  journal: WorldJournal,
  kit: SiteInstallation,
  command: string,
  ports: LiteralRoadPorts,
  signal: AbortSignal,
) {
  const snapshot = journal.snapshot();
  const { head } = snapshot;
  const pin = literalPin(kit);
  signal.throwIfAborted();
  if (!pin || head.parent || head.catalog !== kit.metadata.lock) return;
  const result = await new GenerationGateway(kit.metadata, literalAuthority(head)).admit(command);
  if (result.kind !== "Admitted" || result.ir.expectedRevision !== head.revision) return;
  const selection = readLiteralSelection(result.ir);
  const original = selection && origin(journal, snapshot, selection.source);
  if (!selection || !original || !current(journal, original)) return;
  const proof = await remeasure(
    pin.digest,
    result.hash,
    selection,
    original,
    journal,
    ports,
    signal,
  );
  return proof ? Object.freeze({ ...snapshot, hash: result.hash }) : undefined;
}

/** @param kit - Exact explicitly linked non-cell edition.
 * @param ports - Independent host approval and physical read. @param oneShot -
 * The exact reviewed selector the host no longer offers to retry after Stop.
 * @returns The normal registry capability. No new planner or mutable source. */
export function literalRoadCapability(
  kit: SiteInstallation,
  ports: LiteralRoadPorts,
  oneShot?: (selection: LiteralRoadSelection) => boolean,
): InstalledLayoutCapability {
  return linkedLiteralEdition(kit, ports, undefined, oneShot);
}

/** Optional separately installed operation on the same gateway and journal. */
interface AdditionalLiteralOperation {
  readonly accepts: (ticket: GenerationTicket) => boolean;
  readonly execution: GenerationExecution;
  /** Close only exact reviewed deliveries of this operation, not the underlying join. */
  readonly singleUseReview?: boolean;
}

/** Links the bounded operations without duplicate registry entries for one catalog lock. */
export function linkedLiteralEdition(
  kit: SiteInstallation,
  ports: LiteralRoadPorts,
  link?: (journal: WorldJournal) => AdditionalLiteralOperation,
  oneShot?: (selection: LiteralRoadSelection) => boolean,
): InstalledLayoutCapability {
  const pin = literalPin(kit);
  if (!pin) throw Error("Unlinked literal-road edition");
  return {
    catalog: kit.metadata.lock,
    open(journal, tracing) {
      const head = journal.head();
      if (head.catalog !== kit.metadata.lock) throw Error("Uninstalled literal-road catalog");
      const protocol = new WorldProtocol(journal, kit.metadata, {
        canGenerate: true,
        generation: literalAuthority(head),
        read: {
          world: head.world,
          timeline: head.timeline,
          ...siteContext,
          entities: [],
          subjects: [],
          relations: [],
        },
      });
      const execution: GenerationExecution = {
        specialist: "settlement:literal-road",
        authorize(ticket, snapshot) {
          const selected = readLiteralSelection(ticket.ir);
          if (!selected || ticket.ir.expectedRevision !== snapshot.head.revision) return;
          const original = origin(journal, snapshot, selected.source);
          if (!original || !ports.permit(selected, original) || !current(journal, original)) return;
          const members = literalRoadMembers(ticket.intent.hash);
          if (snapshot.view.entity(members.wedge) || snapshot.view.entity(members.landing)) return;
          return {
            world: snapshot.head.world,
            timeline: snapshot.head.timeline,
            continuity: siteContext.continuity,
            genesisTypes: [ids.wedge.type, ids.landing.type],
            roles: [ids.wedge.role, ids.landing.role],
            subjectGenesis: [],
            destroyIds: [],
            assetBindings: [
              {
                owner: members.wedge,
                frame,
                provider: ids.wedge.provider,
                packageDigest: pin.digest,
              },
              {
                owner: members.landing,
                frame,
                provider: ids.landing.provider,
                packageDigest: pin.digest,
              },
            ],
          };
        },
        async solve({ ticket, snapshot, signal }) {
          const selected = readLiteralSelection(ticket.ir);
          const original = selected && origin(journal, snapshot, selected.source);
          if (!selected || !original) return { kind: "Unresolved", reason: "IncompleteContext" };
          const found = await remeasure(
            pin.digest,
            ticket.intent.hash,
            selected,
            original,
            journal,
            ports,
            signal,
          );
          return found
            ? { kind: "Candidate", proposal: proposal(found.stock) }
            : {
                kind: "Unresolved",
                reason: current(journal, original) ? "IncompleteContext" : "Stale",
              };
        },
        async verify(candidate, { ticket, snapshot, signal }) {
          const selected = readLiteralSelection(ticket.ir);
          const original = selected && origin(journal, snapshot, selected.source);
          if (
            !selected ||
            !original ||
            candidate.before !== snapshot.view ||
            candidate.head !== snapshot.head ||
            candidate.resultingCatalog !== pinCatalog(journal, kit) ||
            candidate.after.asset(selected.source) !== original.source
          )
            return false;
          const found = await remeasure(
            pin.digest,
            ticket.intent.hash,
            selected,
            original,
            journal,
            ports,
            signal,
          );
          return (
            !!found && canonicalJson(candidate.proposal) === canonicalJson(proposal(found.stock))
          );
        },
      };
      const linked = link?.(journal);
      const route = (ticket: GenerationTicket) =>
        linked?.accepts(ticket) ? linked.execution : execution;
      const combined: GenerationExecution = linked
        ? {
            specialist: "settlement:literal-layout",
            authorize: (ticket, snapshot, delivery) =>
              route(ticket).authorize(ticket, snapshot, delivery),
            solve: (context) => route(context.ticket).solve(context),
            verify: (candidate, context) => route(context.ticket).verify(candidate, context),
          }
        : execution;
      return new GenerationCoordinator(protocol, journal, combined, {
        ...tracing,
        maxAttempts: 1,
        // Match the exact reviewed operation, not just the installation.
        // Unreviewed and historical opaque joins keep their original retry policy.
        ...((linked?.singleUseReview || oneShot) && {
          finalizeUnpublishedReview(ticket: GenerationTicket) {
            if (linked?.accepts(ticket)) return linked.singleUseReview === true;
            const selected = readLiteralSelection(ticket.ir);
            return !!(selected && oneShot?.(selected));
          },
        }),
      });
    },
  };
}

/** @param journal - Actual host. @param kit - Exact linked installation. @returns No lock on a moved host. */
function pinCatalog(journal: WorldJournal, kit: SiteInstallation) {
  return journal.head().catalog === kit.metadata.lock ? kit.metadata.lock : undefined;
}

/** @param value - Canonical object at a common Asset envelope. @returns A checked compact v1 record. */
function readRecord(value: object) {
  if (!("roadJoin" in value)) return;
  const raw = value.roadJoin;
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) return;
  const fields = raw as Readonly<Record<string, unknown>>;
  const { version, source, aperture, gradePermille, sourceRecipe, witness } = fields;
  if (
    Object.keys(fields).length !== 6 ||
    version !== 1 ||
    typeof source !== "string" ||
    typeof aperture !== "string" ||
    !aperture.trim() ||
    aperture.length > 96 ||
    typeof gradePermille !== "number" ||
    !Number.isSafeInteger(gradePermille) ||
    gradePermille < 1 ||
    gradePermille > 1000 ||
    !hash(sourceRecipe) ||
    !hash(witness)
  )
    return;
  return {
    version,
    source: parseDurableId(source, "/roadJoin/source"),
    aperture,
    gradePermille,
    sourceRecipe,
    witness,
  };
}

/** @param journal - Verified current root or fork. @param kit - Original linked installation.
 * @param owner - Exact connector identity (not an arbitrary asset selector).
 * @param ports - Never used to write. @param signal - Cold read fence.
 * @returns Both newly remeasured original stock bodies; a failure changes no saved facts. */
async function readLiteralGroup(
  journal: WorldJournal,
  kit: SiteInstallation,
  owner: DurableId,
  ports: LiteralRoadPorts,
  signal: AbortSignal,
  mode: "exclusive" | "append",
) {
  signal.throwIfAborted();
  const snapshot = journal.snapshot(),
    { head, view } = snapshot;
  const pin = literalPin(kit);
  const asset = view.asset(owner),
    birth = journal.birthBatch(owner);
  if (
    !pin ||
    head.catalog !== kit.metadata.lock ||
    !asset ||
    !birth ||
    !hash(birth.outcome.hash) ||
    journal.batchAtRevision(birth.revision) !== birth ||
    birth.world !== head.world ||
    birth.catalog !== head.catalog ||
    view.entity(owner)?.status !== "live" ||
    asset.recipe.provider !== ids.wedge.provider ||
    asset.recipe.packageDigest !== pin.digest ||
    asset.owner !== owner ||
    asset.recipe.dependencyFingerprint !== birth.outcome.hash
  )
    return;
  try {
    const intent = birth.outcome.hash,
      members = literalRoadMembers(intent);
    if (
      members.wedge !== owner ||
      journal.birthBatch(members.landing) !== birth ||
      view.entity(members.landing)?.status !== "live"
    )
      return;
    const receipt =
      birth.timeline === head.timeline
        ? journal.receipt(birth.outcome.commandId)
        : journal.inheritedReceipt(birth.timeline, birth.outcome.commandId);
    if (
      receipt?.kind !== "Committed" ||
      !receipt.admission ||
      receipt.firstSequence !== birth.firstSequence ||
      receipt.cursor > head.commandCursor ||
      receipt.world !== head.world ||
      receipt.catalog !== head.catalog ||
      canonicalJson(receipt.outcome) !== canonicalJson(birth.outcome)
    )
      return;
    const record = readRecord(asset.recipe.construction);
    if (!record) return;
    const extension =
      mode === "append" ? await readLiftAppend(journal, snapshot, kit, owner) : undefined;
    if (mode === "append" && !extension) return;
    const original = origin(journal, snapshot, record.source, members, extension);
    if (
      !original ||
      original.birth.revision >= birth.revision ||
      original.source.recipe.digest !== record.sourceRecipe
    )
      return;
    // Do not expose recovery-only witness fields to the live observation contract.
    const { source, aperture, gradePermille } = record;
    const selection: LiteralRoadSelection = { source, aperture, gradePermille };
    const basis = {
      ...head,
      timeline: birth.timeline,
      revision: birth.priorRevision,
      writerEpoch: birth.writerEpoch,
      nextSequence: birth.firstSequence,
    };
    const admitted = await new GenerationGateway(kit.metadata, literalAuthority(basis)).admit(
      literalRoadDraft(basis, birth.outcome.commandId, selection),
    );
    if (admitted.kind !== "Admitted" || admitted.hash !== intent || !current(journal, original))
      return;
    const found = await remeasure(pin.digest, intent, selection, original, journal, ports, signal);
    if (!found) return;
    const wanted = proposal(found.stock);
    if (
      canonicalJson(wanted.events) !== canonicalJson(birth.events) ||
      canonicalJson(wanted.bindings) !== canonicalJson(birth.outcome.bindings) ||
      !found.stock.every(
        (member) =>
          canonicalJson(view.asset(member.asset.owner) ?? null) === canonicalJson(member.asset),
      ) ||
      !current(journal, original)
    )
      return;
    return { ...found, original, selection, extension, birth };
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

/** Ordinary recovery deliberately keeps the exclusive frame rule. */
export async function restoreLiteralRoadGroup(
  journal: WorldJournal,
  kit: SiteInstallation,
  owner: DurableId,
  ports: LiteralRoadPorts,
  signal: AbortSignal,
) {
  return (await readLiteralGroup(journal, kit, owner, ports, signal, "exclusive"))?.stock;
}

/** Internal lift writer/replay facade. The only nonexclusive read refers to the
 * exact preceding prefix of an already pinned append, never arbitrary owner IDs. */
export function retainedLiteralForElevation(
  journal: WorldJournal,
  kit: SiteInstallation,
  owner: DurableId,
  ports: LiteralRoadPorts,
  signal: AbortSignal,
  mode: "exclusive" | "append",
) {
  return readLiteralGroup(journal, kit, owner, ports, signal, mode);
}
