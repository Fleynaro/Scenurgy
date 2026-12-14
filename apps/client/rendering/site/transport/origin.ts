import type { DurableId } from "@scenurgy/contracts";
import { siteRoot, type Cell } from "@scenurgy/settlement-pack";
import { frontierSide, type FrontierPort } from "@scenurgy/settlement-pack/frontier";
import { siteFrame, type SiteInstallation } from "@scenurgy/settlement-pack/specialists";
import type { WorldJournal } from "@scenurgy/world";

/** Shared original-survey envelope for nomination, first read and group recovery. */
export const roadSourceHistoryLimit = 100;

/** @param port - Verified original boundary station and the unit cardinal
 * direction of its continuation. @returns The signed block containing the
 * first exterior station. Floor division is essential on the negative rim. */
export function roadOutletCell({ at, out }: Pick<FrontierPort, "at" | "out">): Cell {
  return [Math.floor((at[0] + out[0]) / frontierSide), Math.floor((at[1] + out[1]) / frontierSide)];
}

/** Selector for one pre-existing Site. These fields convey no permission.
 * Host-owned journal and installation references are never decoded from input. */
export interface RoadSourceScope {
  readonly world: DurableId;
  /** Current requesting timeline, not a caller-provided ancestor. */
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

/** @param input - Signed address. @returns True only for a complete integer pair. */
const validCell = (input: unknown) =>
  Array.isArray(input) &&
  input.length === 2 &&
  [input[0], input[1]].every(
    (n) => typeof n === "number" && Number.isSafeInteger(n) && Math.abs(n) < 2 ** 31,
  );

/** @param journal - Live host history. @param kit - Host-selected installation.
 * @param scope - Untrusted data selector. @returns Checked immutable publication and
 * captured snapshot, or nothing. No terrain construction or ancestor search occurs.
 * In particular a caller cannot submit a parent stamp instead of a real receipt. */
function publication(journal: WorldJournal, kit: SiteInstallation, scope: RoadSourceScope) {
  const { head, view } = journal.snapshot();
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
    return;
  const cell: Cell = Object.freeze([scope.cell[0], scope.cell[1]] as const);
  const roots = view.byType(siteRoot, undefined, 2);
  if (roots.length !== 1 || roots[0]?.id !== owner || roots[0].status !== "live") return;
  const birth = journal.birthBatch(owner),
    binding = view.asset(owner);
  if (
    !birth ||
    birth.revision !== sourceRevision ||
    birth.world !== world ||
    journal.batchAtRevision(sourceRevision) !== birth ||
    birth.catalog !== catalog ||
    !binding ||
    binding.frame !== siteFrame ||
    binding.recipe.catalog !== catalog ||
    binding.recipe.dependencyFingerprint !== birth.outcome.hash
  )
    return;

  // The installed Site protocol cannot publish a fresh Site on a fork.
  // Require inherited, not simulated local, history on every continuation.
  // The actual issuer may predate the immediate parent by many generations.
  const inherited = head.parent !== undefined;
  const receipt = inherited
    ? journal.inheritedReceipt(birth.timeline, birth.outcome.commandId)
    : journal.receipt(birth.outcome.commandId);
  const prefix = head.parent ?? head;
  if (
    receipt?.kind !== "Committed" ||
    receipt.world !== birth.world ||
    receipt.timeline !== birth.timeline ||
    receipt.catalog !== birth.catalog ||
    receipt.writerEpoch !== birth.writerEpoch ||
    receipt.firstSequence !== birth.firstSequence ||
    receipt.outcome !== birth.outcome ||
    birth.priorRevision + 1 !== sourceRevision ||
    birth.nextSequence !== birth.firstSequence + birth.events.length ||
    prefix.revision < sourceRevision ||
    prefix.nextSequence < birth.nextSequence ||
    prefix.commandCursor < receipt.cursor ||
    journal.commandReceipts(receipt.cursor - 1, 1)[0] !== receipt
  )
    return;
  const stamp = { world, timeline, catalog, sourceRevision, owner, port, cell };
  return { journal, kit, head, view, binding, birth, receipt, stamp, inherited };
}

/** Diagnostic coordinates only. A copy is not another origin read. */
export interface InheritedRoadOrigin {
  /** Original author timeline. Never the later reader's writer scope. */
  readonly sourceTimeline: DurableId;
  /** Publication revision and terminal receipt cursor are separate counters. */
  readonly sourceRevision: number;
  readonly commandCursor: number;
}
const origins = new WeakMap<InheritedRoadOrigin, NonNullable<ReturnType<typeof publication>>>();

/** @param journal - Host-selected, integrity-verified continuation.
 * @param kit - Exact linked installation. @param scope - Current child selector.
 * @returns A host-only origin pin or undefined. The operation does not issue a
 * placement grant or a surface: the actual read still checks occupancy, Site
 * history, physical membership, outlet and page limits. Never persist this pin. */
export function inheritedRoadOrigin(
  journal: WorldJournal,
  kit: SiteInstallation,
  scope: RoadSourceScope,
): InheritedRoadOrigin | undefined {
  const origin = publication(journal, kit, scope);
  if (!origin?.inherited) return;
  const proof = Object.freeze({
    sourceTimeline: origin.birth.timeline,
    sourceRevision: origin.birth.revision,
    commandCursor: origin.receipt.cursor,
  });
  origins.set(proof, origin);
  return proof;
}

/** @param journal - Current host writer. @param kit - Exact linked installation.
 * @param scope - Live query within this host. @param pin - Separate origin
 * credential required only for inherited surveys. @returns A coherent verified
 * read stamp, or nothing for a replayed, stale or retargeted authority. */
export function roadPublication(
  journal: WorldJournal,
  kit: SiteInstallation,
  scope: RoadSourceScope,
  pin?: InheritedRoadOrigin,
) {
  const result = publication(journal, kit, scope);
  if (!result) return;
  if (!result.inherited) return pin === undefined ? result : undefined;
  const proof = pin && origins.get(pin);
  // Two siblings may share the exact same receipt, binding and immutable
  // projection. Neither is the other one's current host or pays its budget.
  if (
    !proof ||
    proof.journal !== journal ||
    proof.kit !== kit ||
    proof.head !== result.head ||
    proof.view !== result.view ||
    proof.birth !== result.birth ||
    proof.receipt !== result.receipt ||
    proof.binding !== result.binding ||
    proof.stamp.owner !== result.stamp.owner ||
    proof.stamp.port !== result.stamp.port ||
    proof.stamp.cell[0] !== result.stamp.cell[0] ||
    proof.stamp.cell[1] !== result.stamp.cell[1]
  )
    return;
  return result;
}
