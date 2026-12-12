import { canonicalHash, ContractFault, parseDurableId, type DurableId } from "@scenurgy/contracts";
import { siteRoot, type Cell } from "@scenurgy/settlement-pack";
import {
  restoreSite,
  siteFrame,
  type SiteInstallation,
} from "@scenurgy/settlement-pack/specialists";
import {
  frontierSide,
  planSiteFrontier,
  type FrontierMouth,
} from "@scenurgy/settlement-pack/frontier";
import type { RoadBearingRequest } from "@scenurgy/settlement-pack/transport/bearing";
import {
  extractBearingSource,
  type BearingSource,
} from "@scenurgy/settlement-pack/transport/bearing-source";
import { WorldFault, type WorldJournal } from "@scenurgy/world";
import { siteOutputBytes } from "../../../compute/site/packet";
import { measureRoadSource } from "./evidence";
import { copySheet, sheetBytes, type RoadPart, type Sheet } from "./streams";

/** Selector for one pre-existing Site. These fields convey no permission.
 * Host-owned journal and installation references are never decoded from input. */
export interface RoadSourceScope {
  readonly world: DurableId;
  readonly timeline: DurableId;
  readonly catalog: string;
  /** Sole live Site terrain owner and its immutable birth revision. This is
   * not a replacement for the applying writer's current revision fence. */
  readonly owner: DurableId;
  readonly sourceRevision: number;
  /** One signed page and exact public street outlet ID on the original survey. */
  readonly cell: Cell;
  readonly port: string;
}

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
/** @param input - Signed address. @returns True only for a complete integer pair. */
const validCell = (input: unknown) =>
  Array.isArray(input) &&
  input.length === 2 &&
  [input[0], input[1]].every(
    (n) => typeof n === "number" && Number.isSafeInteger(n) && Math.abs(n) < 2 ** 31,
  );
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
  bearing(request: RoadBearingRequest): BearingSource;
}
type Reject = Failure | "Occupied" | "InvalidSource" | "Port" | "Frame" | "Physical";
export type RoadSourceResult =
  | { readonly kind: "Ready"; readonly source: RoadSource }
  | Refusal<Reject>;
const refuse = <T extends Reject>(reason: T): Refusal<T> => ({ kind: "Rejected", reason });
const issued = new WeakMap<
  RoadSource,
  { journal: WorldJournal; kit: SiteInstallation; current: () => boolean }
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
): RoadSource {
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
  return Object.freeze({ ...details, surface, bearing });
}

/** @param journal - Trusted host authority with integrity-checked history.
 * @param kit - Immutable installation selected by that host, not a path or wire value.
 * @param scope - Selector only, validated against the actual retained surface.
 * @param signal - Lifetime of both preparation and successful lookups. Aborts throw
 * during preparation. @param budget - Optional narrower ceilings and scheduler.
 * @returns One bounded stock read, never a write, placement right or absence proof.
 * No reader of this edition can silently rewind an extension to the birth recipe. */
export async function openRoadSource(
  journal: WorldJournal,
  kit: SiteInstallation,
  scope: RoadSourceScope,
  signal: AbortSignal,
  budget: RoadSourceBudget = {},
): Promise<RoadSourceResult> {
  signal.throwIfAborted();
  const { head, view } = journal.snapshot();
  const current = () => !signal.aborted && journal.head() === head && journal.read() === view;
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
  // Copy the selector before the first yield. Neither a live UI array nor a
  // changed catalog label may retarget the page after admission.
  const { world, timeline, catalog, sourceRevision, owner, port } = scope;
  if (
    world !== head.world ||
    timeline !== head.timeline ||
    catalog !== head.catalog ||
    catalog !== kit.metadata.lock ||
    !Number.isSafeInteger(sourceRevision) ||
    sourceRevision < 1 ||
    sourceRevision > head.revision ||
    !validCell(scope.cell) ||
    typeof port !== "string" ||
    port.length > 192
  )
    return refuse("Scope");
  const cell: Cell = Object.freeze([scope.cell[0], scope.cell[1]] as const);
  const roots = view.byType(siteRoot, undefined, 2);
  if (roots.length !== 1 || roots[0]?.id !== owner || roots[0].status !== "live")
    return refuse("Scope");
  const birth = journal.birthBatch(owner),
    binding = view.asset(owner);
  if (
    !birth ||
    birth.revision !== sourceRevision ||
    birth.world !== world ||
    birth.timeline !== timeline ||
    birth.catalog !== catalog ||
    !binding ||
    binding.frame !== siteFrame ||
    binding.recipe.catalog !== catalog ||
    binding.recipe.dependencyFingerprint !== birth.outcome.hash
  )
    return refuse("Scope");
  if (head.revision > 100) return refuse("BudgetExceeded");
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
    if (
      old.reservations.length ||
      old.assets.some((a) => !locals.has(a.owner)) ||
      page.assets.length ||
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
    if (
      !edge ||
      cell[0] !== Math.floor((edge.at[0] + edge.out[0]) / frontierSide) ||
      cell[1] !== Math.floor((edge.at[1] + edge.out[1]) / frontierSide)
    )
      return refuse("Port");
    const pause = async () => {
      if (yieldHost) await yieldHost();
      check();
    };
    const data = await measureRoadSource(field, kit, {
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
    const stamp = { world, timeline, catalog, sourceRevision, owner, port, cell };
    // Fence current epoch by identity, but do not write a session epoch into
    // durable geometry identity. A verified cold host can reproduce this hash.
    const survey = await canonicalHash({
      version: "site:road-source/v1",
      ...stamp,
      seed: head.seed,
      command: birth.outcome.commandId,
      intent: birth.outcome.hash,
      recipe: binding.recipe.digest,
      evidence: data.evidence,
    });
    check();
    const source = lease(
      {
        ...stamp,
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
    issued.set(source, { journal, kit, current });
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
