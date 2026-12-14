import {
  canonicalHash,
  ContractFault,
  parseDurableId,
  planarOverlaps,
  planarTicks,
  type DurableId,
} from "@scenurgy/contracts";
import type { Cell, SiteGeometry } from "@scenurgy/settlement-pack";
import {
  restoreSite,
  siteFrame,
  type SiteInstallation,
} from "@scenurgy/settlement-pack/specialists";
import { planSiteFrontier, type FrontierMouth } from "@scenurgy/settlement-pack/frontier";
import {
  measureBearingOffersFrom,
  type BearingOfferIdentity,
  type MeasuredBearingOffers,
} from "@scenurgy/settlement-pack/transport/bearing-offers";
import type { BearingPositions } from "@scenurgy/settlement-pack/transport/bearing-positions";
import {
  extractBearingSource,
  type BearingFootprint,
  type BearingSource,
} from "@scenurgy/settlement-pack/transport/bearing-source";
import {
  WorldFault,
  type AssetBinding,
  type EventBatch,
  type PlanarReservation,
  type WorldJournal,
  type WorldView,
} from "@scenurgy/world";
import { siteOutputBytes } from "../../../compute/site/packet";
import type { SiteContactSource } from "../physical-surfaces";
import { measureRoadSource } from "./evidence";
import {
  measureRoadClearance,
  type RoadClearanceProfile,
  type RoadClearanceRead,
} from "./clearance";
import {
  copySheet,
  sheetBytes,
  sheetHashes,
  splitRoadSheets,
  type RoadPart,
  type Sheet,
} from "./streams";

import { readRoadGroup, type RoadRecoveryPorts, type RoadGroupScope } from "./road-group";
import { restockRoadGroup, type RecoveredRoadGroup } from "./recovery";
import {
  inheritedRoadOrigin,
  roadPublication,
  roadOutletCell,
  roadSourceHistoryLimit,
  type InheritedRoadOrigin,
  type RoadSourceScope,
} from "./origin";
export type { RoadRecoveryPorts, RoadGroupScope } from "./road-group";
export type { RecoveredRoadGroup } from "./recovery";
export { inheritedRoadOrigin, type InheritedRoadOrigin, type RoadSourceScope } from "./origin";

/** Host-only work ceilings. Lowering these never changes returned geometry. */
export interface RoadSourceBudget {
  /** Combined near geometry bytes and, independently, cumulative lookup bytes.
   * Default and hard ceiling: the shared 5 MiB site response allowance. */
  readonly maxBytes?: number;
  /** Calls, including unsuccessful attempts on the same lease. Default/maximum 64. */
  readonly maxLookups?: number;
  /** Optional cooperative yield; concurrent writers invalidate the entire read. */
  readonly pause?: () => Promise<void>;
}
type Failure = "Scope" | "BudgetExceeded" | "Stale";
/** Runtime checks keep accidental JS selectors from indexing a private dictionary.
 * @param key - Proposed construction class. @returns True for survey stock only. */
const validPart = (key: unknown) => key === "ground" || key === "path";
type Refusal<T extends string> = { readonly kind: "Rejected"; readonly reason: T };
type Surface = Sheet & {
  readonly kind: "Surface";
  readonly id: DurableId;
  readonly frame: DurableId;
  readonly origin: Cell;
  readonly part: RoadPart;
};

/** Opaque read receipt. A copy of its fields is not another issuance. */
export interface RoadSource extends RoadSourceScope {
  /** Original Site publisher. Distinct from the active timeline on a fork. */
  readonly sourceTimeline: DurableId;
  /** Names local to this survey hash; never independent land ownership grants. */
  readonly landId: DurableId;
  readonly frame: DurableId;
  /** Signed page origin in the Site frame, metre spacing and unrounded local mouth. */
  readonly origin: Cell;
  readonly pitch: number;
  readonly mouth: FrontierMouth;
  /** Host-bound survey for detached road choices, NOT an authenticated author intent. */
  readonly survey: string;
  /** Combined actual near response charge; no GPU or worker allocation is claimed. */
  readonly bytes: number;
  /** @param owner - Either owner or landId. @param part - Soil or actual path.
   * @returns Detached owner-local streams plus their exact Site origin in metres,
   * or a classified failure. Never merge owners by rewriting Float32 positions. */
  surface(owner: DurableId, part: RoadPart): Surface | Refusal<Failure>;
  /** @param request - A proposed footing against the signed soil in this frame.
   * @returns A fresh measured excerpt or refusal. A retired lease reports Scope.
   * Contact, clearance, obstacle coverage and placement remain separate obligations. */
  bearing(footprint: BearingFootprint): BearingSource;
}
type Reject = Failure | "Occupied" | "InvalidSource" | "Port" | "Frame" | "Physical";
export type RoadSourceResult =
  | { readonly kind: "Ready"; readonly source: RoadSource }
  | Refusal<Reject>;
const refuse = <T extends Reject>(reason: T): Refusal<T> => ({ kind: "Rejected", reason });
const issued = new WeakMap<
  RoadSource,
  {
    journal: WorldJournal;
    kit: SiteInstallation;
    current: () => boolean;
    hashes: Measured["hashes"];
    clearance(profile: RoadClearanceProfile): RoadClearanceRead;
  }
>();

/** @param source - Private receipt, not its digest or a copied record.
 * @param journal - Hosting World. @param kit - Exact installation instance.
 * @returns True only for the issuing context at the same live head and view.
 * Every cold open mints a new receipt, even for byte-identical observations. */
export function roadSourceCurrent(
  source: RoadSource,
  journal: WorldJournal,
  kit: SiteInstallation,
) {
  const proof = issued.get(source);
  return proof?.journal === journal && proof.kit === kit && proof.current();
}

/** Same opaque lease, not a new scoped placement authorization. */
export function roadSourceLeaseCurrent(source: RoadSource) {
  return issued.get(source)?.current() === true;
}

/** Generate physically measured options through the issued source lease.
 * One operation charges the same shared call and byte meters as other
 * lookups, and an invalidated lease never returns a successful prefix. */
export function measureRoadSourceOffers(
  source: RoadSource,
  profile: BearingPositions,
  identify: (ordinal: number) => BearingOfferIdentity | undefined,
  signal?: AbortSignal,
): MeasuredBearingOffers | { readonly kind: "Stale" } {
  signal?.throwIfAborted();
  const proof = issued.get(source);
  if (!proof?.current()) return { kind: "Stale" };
  if (source.frame !== profile.frame || source.landId !== profile.foundationId)
    return { kind: "Invalid" };
  const result = measureBearingOffersFrom(
    profile,
    (footprint) => source.bearing(footprint),
    identify,
    signal,
  );
  signal?.throwIfAborted();
  return proof.current() ? result : { kind: "Stale" };
}

/** @param source - Exact issued receipt, never its clone or borrowed mesh streams.
 * @param profile - Bounded signed window and desired clearance above the actual path.
 * @returns A conservatively measured prerequisite, not a construction or land grant. */
export function readRoadClearance(
  source: RoadSource,
  profile: RoadClearanceProfile,
): RoadClearanceRead {
  return issued.get(source)?.clearance(profile) ?? { kind: "Unknown", reason: "Scope" };
}

type Measured = Extract<Awaited<ReturnType<typeof measureRoadSource>>, { kind: "Measured" }>;
type Details = Omit<RoadSource, "surface" | "bearing">;
/** @param details - Frozen/primitive identifiers only. @param data - Private streams.
 * @param current - Exact read fence. @param calls - Joint call ceiling.
 * @param bytes - Joint output ceiling. @returns An immutable, metered lookup.
 * The full readback buffers do not escape, including through a bearing excerpt. */
function lease(
  details: Details,
  data: Measured,
  current: () => boolean,
  calls: number,
  bytes: number,
) {
  const zero: Cell = Object.freeze([0, 0] as const);
  const surface: RoadSource["surface"] = (owner, part) => {
    if (!current()) return refuse("Stale");
    if (calls <= 0) return refuse("BudgetExceeded");
    calls--;
    const exterior = owner === details.landId;
    if ((!exterior && owner !== details.owner) || !validPart(part)) return refuse("Scope");
    const sheet = (exterior ? data.signed : data.retained)[part],
      charge = sheetBytes(sheet);
    if (charge > bytes) return refuse("BudgetExceeded");
    bytes -= charge;
    return {
      kind: "Surface",
      id: owner,
      part,
      frame: exterior ? details.frame : siteFrame,
      origin: exterior ? details.origin : zero,
      ...copySheet(sheet),
    };
  };
  const bearing: RoadSource["bearing"] = (request) => {
    if (!current()) return refuse("Scope");
    if (calls <= 0) return refuse("BudgetExceeded");
    calls--;
    const piece = extractBearingSource(request, {
      id: details.landId,
      frame: details.frame,
      kind: "soil",
      ...data.signed.ground,
    });
    if (piece.kind === "Patch") {
      const charge = sheetBytes(piece.foundation);
      if (charge > bytes) return refuse("BudgetExceeded");
      bytes -= charge;
    }
    return piece;
  };
  const clearance = (profile: RoadClearanceProfile): RoadClearanceRead => {
    if (!current()) return { kind: "Unknown", reason: "Stale" };
    if (calls <= 0) return { kind: "Unknown", reason: "BudgetExceeded" };
    calls--;
    const result = measureRoadClearance(
      {
        frame: details.frame,
        survey: details.survey,
        pitch: details.pitch,
        pages: [
          { ...data.signed, owner: details.landId, delta: [0, 0] },
          {
            ...data.retained,
            owner: details.owner,
            delta: [-details.origin[0], -details.origin[1]],
          },
        ],
      },
      profile,
    );
    if (result.kind === "Measured") {
      // Six doubles per measured region plus conservative bounded owner text.
      const charge = 64 + result.regions.reduce((n, row) => n + 56 + 2 * row.owner.length, 0);
      if (charge > bytes) return { kind: "Unknown", reason: "BudgetExceeded" };
      bytes -= charge;
    }
    return result;
  };
  return { source: Object.freeze({ ...details, surface, bearing }), clearance };
}

/** @param journal - Trusted host authority with integrity-checked history.
 * @param kit - Immutable installation selected by that host, not a path or wire value.
 * @param scope - Selector only, validated against the actual retained surface.
 * @param signal - Lifetime of both preparation and successful lookups. Aborts throw
 * during preparation. @param budget - Optional narrower ceilings and scheduler.
 * @param inherited - Optional host pin, mandatory only on inherited surfaces.
 * @returns One bounded stock read, never a write, placement right or absence proof.
 * No reader of this edition can silently rewind an extension to the birth recipe. */
export function openRoadSource(
  journal: WorldJournal,
  kit: SiteInstallation,
  scope: RoadSourceScope,
  signal: AbortSignal,
  budget: RoadSourceBudget = {},
  inherited?: InheritedRoadOrigin,
): Promise<RoadSourceResult> {
  // No extra arguments, permits or owner lists can change this placement read.
  return readSource(journal, kit, scope, signal, budget, inherited);
}

/** Narrow internal read mode for a caller about to verify one named existing
 * hold. It supplies live indexed World records, not IDs copied from a draft.
 * An optional already-used asset is for exact cold restoration only. */
export interface HeldRoadObservation {
  readonly claim: PlanarReservation;
  readonly restored?: AssetBinding;
}

function retainedHoldFits(
  view: WorldView,
  owner: DurableId,
  catalog: string,
  scope: HeldRoadObservation,
  inventory: readonly PlanarReservation[],
) {
  const { claim, restored } = scope;
  if (
    view.reservation(claim.id) !== claim ||
    claim.owner !== owner ||
    claim.catalog !== catalog ||
    claim.frame !== siteFrame
  )
    return false;
  const protectedArea = planarTicks(claim.bounds, "/road/held");
  // The complete frame survey is still mandatory. Other holds remain
  // immutable, and must not occupy any part of this exact held scope.
  if (
    inventory.some(
      (record) =>
        record !== claim &&
        planarOverlaps(protectedArea, planarTicks(record.bounds, "/road/other")),
    )
  )
    return false;
  if (!restored) return true;
  const use = view.reservationUse(restored.owner);
  return (
    view.asset(restored.owner) === restored &&
    view.entity(restored.owner)?.status === "live" &&
    use?.claims.length === 1 &&
    use.claims[0] === claim.id &&
    use.witness === claim.witness &&
    use.frame === claim.frame &&
    use.catalog === catalog &&
    use.recipe === restored.recipe.digest
  );
}

/** The original source has the same geometric proof. Only the named hold
 * and (during replay) its own exact used asset are admitted by this mode. */
export function openHeldRoadSource(
  journal: WorldJournal,
  kit: SiteInstallation,
  scope: RoadSourceScope,
  held: HeldRoadObservation,
  signal: AbortSignal,
): Promise<RoadSourceResult> {
  return readSource(journal, kit, scope, signal, {}, undefined, undefined, held);
}

/** The sole non-empty page admitted here is the exact, verified original
 * publication. This gate is private; its address cannot cross an RPC. */
async function readSource(
  journal: WorldJournal,
  kit: SiteInstallation,
  scope: RoadSourceScope,
  signal: AbortSignal,
  budget: RoadSourceBudget,
  inherited: InheritedRoadOrigin | undefined,
  group?: { readonly batch: EventBatch; readonly count: number; readonly active: () => boolean },
  held?: HeldRoadObservation,
): Promise<RoadSourceResult> {
  signal.throwIfAborted();
  const publication = roadPublication(journal, kit, scope, inherited);
  if (!publication) return refuse("Scope");
  const { head, view, birth, binding, stamp } = publication;
  const { cell, port } = stamp;
  const current = () =>
    (group?.active() ?? true) &&
    !signal.aborted &&
    journal.head() === head &&
    journal.read() === view;
  const check = () => {
    signal.throwIfAborted();
    if (!current()) throw Error("Retired road read");
  };
  const { maxBytes = siteOutputBytes, maxLookups = 64, pause: yieldHost } = budget;
  if (
    !Number.isSafeInteger(maxBytes) ||
    maxBytes < 4096 ||
    maxBytes > siteOutputBytes ||
    !Number.isSafeInteger(maxLookups) ||
    maxLookups < 1 ||
    maxLookups > 64
  )
    return refuse("BudgetExceeded");
  if (head.revision > roadSourceHistoryLimit) return refuse("BudgetExceeded");
  try {
    const frame = parseDurableId(["road-page", ...cell].join(":"), "");
    const landId = parseDurableId(["frontier", ...cell].join(":"), "");
    // Unknown occupancy in either coordinate domain must not disappear into
    // the selected sheets. The writer still needs independent obstacle authority
    // for other frames (and for the original stock not part of these sheets).
    const locals = new Set(
      birth.events.flatMap((e) => (e.kind === "Asset.Bind" ? [e.binding.owner] : [])),
    );
    const old = view.occupancy(siteFrame, 100),
      page = view.occupancy(frame, 100);
    if (held) {
      if (group || !retainedHoldFits(view, binding.owner, head.catalog, held, old.reservations))
        return refuse("Occupied");
      if (held.restored) locals.add(held.restored.owner);
    }
    if (
      (!held && old.reservations.length > 0) ||
      old.assets.some((a) => !locals.has(a.owner)) ||
      // The proof already matched each birth and live recipe in the same
      // immutable view. Matching cardinality and the sole birth batch now
      // excludes both a missing member and an unrelated replacement.
      page.assets.length !== (group?.count ?? 0) ||
      page.assets.some((asset) => journal.birthBatch(asset.owner) !== group?.batch) ||
      page.reservations.length
    )
      return refuse("Occupied");
    const { request, plan } = await restoreSite(journal, undefined, kit);
    check();
    const original = binding.recipe.construction;
    if (
      typeof original !== "object" ||
      !("plan" in original) ||
      !("request" in original) ||
      original.plan !== plan ||
      original.request !== request
    )
      return refuse("InvalidSource");
    // Compile the bounded boundary graph before asking it for a single sample.
    // A valid port on one face must not license even the next signed page.
    const field = planSiteFrontier(request, plan, kit.stock, kit);
    if (field.kind !== "Planned") return refuse("Port");
    const edge = field.ports.find((p) => p.kind === "road" && p.id === port);
    if (!edge) return refuse("Port");
    const [x, z] = roadOutletCell(edge);
    if (cell[0] !== x || cell[1] !== z) return refuse("Port");
    const pause = async () => {
      if (yieldHost) await yieldHost();
      check();
    };
    const data = await measureRoadSource(field, kit, {
      ...(group && { display: true }),
      cell,
      port,
      frame,
      landId,
      maxBytes,
      signal,
      check,
      pause,
    });
    check();
    if (data.kind !== "Measured") return data;
    // Fence current epoch by identity, but do not write a session epoch into
    // durable geometry identity. A verified cold host can reproduce this hash.
    const survey = await canonicalHash({
      version: "site:road-source/v1",
      ...stamp,
      // Preserve the original v1 terrain address across forks. The reader
      // still lives only in the child captured above; its token cannot move.
      timeline: birth.timeline,
      seed: head.seed,
      command: birth.outcome.commandId,
      intent: birth.outcome.hash,
      recipe: binding.recipe.digest,
      evidence: data.evidence,
    });
    check();
    const { source, clearance } = lease(
      {
        ...stamp,
        sourceTimeline: birth.timeline,
        frame,
        landId,
        survey,
        pitch: plan.cellSize,
        origin: data.origin,
        mouth: data.mouth,
        bytes: data.bytes,
      },
      data,
      current,
      maxLookups,
      maxBytes,
    );
    issued.set(source, { journal, kit, current, hashes: data.hashes, clearance });
    return { kind: "Ready", source };
  } catch (error) {
    signal.throwIfAborted();
    if (!current()) return refuse("Stale");
    if (
      (error instanceof WorldFault || error instanceof ContractFault) &&
      error.code === "BudgetExceeded"
    )
      return refuse("BudgetExceeded");
    return refuse("InvalidSource");
  }
}

const groups = new WeakSet<RecoveredRoadGroup>();
/** @param group - Original group object, never its copied digest. @param journal -
 * Host journal. @param kit - Exact linked installation. @returns Current issue
 * identity only; callers must independently verify mutable mesh bytes. */
export function roadGroupCurrent(
  group: RecoveredRoadGroup,
  journal: WorldJournal,
  kit: SiteInstallation,
) {
  return groups.has(group) && roadSourceCurrent(group.source, journal, kit);
}

/** @param group - Exact cold receipt, not a digest supplied by the caller.
 * @param journal - The same live World. @param kit - Its issuing installation.
 * @returns Full, immutable render witnesses from the independent cold build,
 * or no proof. These are not ownership tokens and never enter history. */
export function roadDisplayWitness(
  group: RecoveredRoadGroup,
  journal: WorldJournal,
  kit: SiteInstallation,
) {
  return roadGroupCurrent(group, journal, kit)
    ? issued.get(group.source)?.hashes.display
    : undefined;
}

/** @param group - Actual recovered group in this epoch. @param journal - Its host.
 * @param kit - The exact survey installation. @param cell - Omitted for the base.
 * @param geometry - Fresh near worker output. @param contact - Independently
 * measured ownerless faces from that same read. @returns Whether the materialized
 * soil and path have exactly the renewed render and contact indices AND positions.
 * No raw reference buffers leave the source and no lookup quota is replenished. */
export async function matchesRoadSurvey(
  group: RecoveredRoadGroup,
  journal: WorldJournal,
  kit: SiteInstallation,
  cell: Cell | undefined,
  geometry: SiteGeometry,
  contact: SiteContactSource,
) {
  if (!roadGroupCurrent(group, journal, kit)) return false;
  const { source } = group;
  const proof = issued.get(source);
  if (!proof || (cell && (cell[0] !== source.cell[0] || cell[1] !== source.cell[1]))) return false;
  const sheets = splitRoadSheets(geometry, contact);
  if (!sheets) return false;
  const actual = await Promise.all([sheetHashes(sheets.ground), sheetHashes(sheets.path)]);
  return (
    roadGroupCurrent(group, journal, kit) &&
    (cell ? proof.hashes.signed : proof.hashes.retained).every(
      (layer, i) => layer.length === 4 && layer.every((hash, k) => hash === actual[i]?.[k]),
    )
  );
}

/** @param journal - Integrity-checked World. @param ports - Trusted linked cold
 * projector and survey authority. @param scope - Exact group coordinates.
 * @param signal - Operation and lease lifetime. @param budget - Optional reduced
 * source ceilings. @returns Freshly remeasured original stock, or a refusal
 * without issuing any usable geometry. Never re-plan around missing members. */
export async function restoreRoadGroup(
  journal: WorldJournal,
  ports: RoadRecoveryPorts,
  scope: RoadGroupScope,
  signal: AbortSignal,
  budget: RoadSourceBudget = {},
): Promise<RecoveredRoadGroup | Refusal<Reject | "InvalidGroup">> {
  signal.throwIfAborted();
  const kit = ports.site,
    snapshot = journal.snapshot();
  if (snapshot.head.revision > roadSourceHistoryLimit) return refuse("BudgetExceeded");
  const current = () => journal.head() === snapshot.head && journal.read() === snapshot.view;
  const check = () => {
    signal.throwIfAborted();
    if (!current()) throw Error("Retired road group read");
  };
  let active = true,
    complete = false;
  try {
    const proof = await readRoadGroup(journal, ports, scope, snapshot, check);
    check();
    if (!proof) return { kind: "Rejected", reason: "InvalidGroup" };
    const address = proof.plan.source;
    const opened = await readSource(
      journal,
      kit,
      address,
      signal,
      budget,
      inheritedRoadOrigin(journal, kit, address),
      { batch: proof.batch, count: proof.rows.length, active: () => active },
    );
    check();
    if (opened.kind !== "Ready") return opened;
    const stock = await restockRoadGroup(proof, ports, opened.source, signal, check);
    check();
    if (!stock) return refuse("Physical");
    const ready: RecoveredRoadGroup = Object.freeze({
      kind: "Ready",
      stock,
      choice: proof.choice,
      source: opened.source,
      revision: proof.batch.revision,
      commandCursor: proof.commandCursor,
    });
    groups.add(ready);
    complete = true;
    return ready;
  } catch (error) {
    signal.throwIfAborted();
    if (!current()) return refuse("Stale");
    if (
      (error instanceof WorldFault || error instanceof ContractFault) &&
      error.code === "BudgetExceeded"
    )
      return refuse("BudgetExceeded");
    return { kind: "Rejected", reason: "InvalidGroup" };
  } finally {
    // A survey callback retaining a failed provisional source cannot reuse it.
    if (!complete) active = false;
  }
}
