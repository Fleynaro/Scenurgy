import { canonicalJson, ContractFault, type DurableId } from "@scenurgy/contracts";
import { InstalledLayoutRegistry, type InstalledLayoutRegistryOptions } from "@scenurgy/generation";
import { siteRoot, type Cell } from "@scenurgy/settlement-pack";
import { restoreSite, type SiteInstallation } from "@scenurgy/settlement-pack/specialists";
import {
  decodeIndexedLiteralSiteAperture,
  literalRoadCapability,
  literalRoadDraft,
  nominateIndexedLiteralSiteAperture,
  probeLiteralRoad,
  projectIndexedLiteralSiteAperture,
  restoreLiteralRoadGroup,
  type LiteralRoadPorts,
  type LiteralTerminalRequirement,
} from "@scenurgy/settlement-pack/transport/literal-world";
import { WorldFault, type WorldJournal } from "@scenurgy/world";
import { siteForLock } from "../site-installation";
import { gradeReplayCatalog } from "../site/grade-replay.edition";
import { readIndexedRoadSite } from "./grade-replay";

/** @param journal - Current verified World. @param kit - Exact compiled grade
 * installation. @param observe - Optional private optical capture, never
 * a World or physical scope grant. @returns Compiled read-only resolver shared by review, F11 and
 * cold replay. The literal registry authenticates complete occupied membership
 * and exact accepted historical receipts before calling it. */
export function indexedLiteralReader(
  journal: WorldJournal,
  kit: SiteInstallation,
  observe?: (verified: NonNullable<Awaited<ReturnType<typeof readIndexedRoadSite>>>) => void,
): LiteralRoadPorts {
  return {
    permit: () => false,
    async observe(selection, origin, signal) {
      const { snapshot, source } = origin;
      const aperture = decodeIndexedLiteralSiteAperture(selection.aperture);
      if (!aperture || selection.source !== source.owner) return;
      const current = () =>
        !signal.aborted && journal.head() === snapshot.head && journal.read() === snapshot.view;
      const verified = await readIndexedRoadSite(journal, kit, current, signal);
      if (!verified) return;
      const proposed = projectIndexedLiteralSiteAperture(
        verified.plan,
        aperture,
        selection.gradePermille,
      );
      if (!proposed) return;
      const { min, max, literal } = proposed;
      if (
        verified.obstructions.some(
          ({ span }) =>
            span.min[0] <= max[0] &&
            span.max[0] >= min[0] &&
            span.min[2] <= max[1] &&
            span.max[2] >= min[1],
        )
      )
        return;
      observe?.(verified);
      return {
        ...literal,
        pavement: { id: source.owner, frame: source.frame, ...verified.sheets.path },
        soil: { id: source.owner, frame: source.frame, kind: "soil", ...verified.sheets.ground },
        obstacles: [],
      };
    },
  };
}

export interface ReviewedIndexedLiteralTerminal {
  readonly command: string;
  readonly hash: string;
  readonly station: Cell;
}
type Approval = NonNullable<Awaited<ReturnType<typeof probeLiteralRoad>>>;
const issued = new WeakMap<
  ReviewedIndexedLiteralTerminal,
  {
    readonly journal: WorldJournal;
    readonly kit: SiteInstallation;
    readonly approval: Approval;
    readonly source: DurableId;
    readonly aperture: string;
    readonly signal: AbortSignal;
  }
>();

/** @param journal - Fresh exact v2 root, not a Continue fork. @param command -
 * New durable command identity. @param goal - Finite terminal request. @param
 * signal - Review lifetime. @returns Exact immutable review only after real
 * physical verification of both new owners, or no unambiguous support. */
export async function reviewIndexedLiteralTerminal(
  journal: WorldJournal,
  command: DurableId,
  goal: LiteralTerminalRequirement,
  signal: AbortSignal,
) {
  const snapshot = journal.snapshot();
  const { head, view } = snapshot;
  const live = () => !signal.aborted && journal.head() === head && journal.read() === view;
  if (head.parent || head.catalog !== gradeReplayCatalog) return;
  const input = {
    ...goal,
    ...(goal.station && { station: [goal.station[0], goal.station[1]] as const }),
  };
  signal.throwIfAborted();
  const kit = await siteForLock(head.catalog);
  if (!live()) return;
  const [source, other] = view.byType(siteRoot, undefined, 2);
  if (!source || other || source.status !== "live") return;
  try {
    const { plan } = await restoreSite(journal, undefined, kit);
    if (!live()) return;
    const aperture = nominateIndexedLiteralSiteAperture(plan, input);
    if (!aperture) return;
    const { key } = aperture;
    const wire = canonicalJson(
      literalRoadDraft(head, command, {
        source: source.id,
        aperture: key,
        gradePermille: input.gradePermille,
      }),
    );
    const approval = await probeLiteralRoad(
      journal,
      kit,
      wire,
      indexedLiteralReader(journal, kit),
      signal,
    );
    if (!approval || !live()) return;
    const result = Object.freeze({
      command: wire,
      hash: approval.hash,
      station: Object.freeze(aperture.at),
    });
    issued.set(result, { journal, kit, approval, source: source.id, aperture: key, signal });
    return result;
  } catch (error) {
    signal.throwIfAborted();
    if (error instanceof ContractFault || error instanceof WorldFault) return;
    throw error;
  }
}

/** @param journal - Same root author. @param reviewed - The explicitly approved
 * exact issued review, not packet data. @param signal - Delivery lifetime.
 * @returns The existing literal coordinator's fully independently checked
 * transaction. No second writer or way for Continue to gain permissions. */
export async function applyReviewedIndexedLiteralTerminal(
  journal: WorldJournal,
  reviewed: ReviewedIndexedLiteralTerminal,
  signal: AbortSignal,
  tracing?: InstalledLayoutRegistryOptions,
) {
  signal.throwIfAborted();
  const pin = issued.get(reviewed);
  if (pin?.journal !== journal) return { kind: "Unresolved", reason: "Unsupported" } as const;
  issued.delete(reviewed);
  const live = () =>
    !pin.signal.aborted &&
    journal.head() === pin.approval.head &&
    journal.read() === pin.approval.view;
  if (!live()) return { kind: "Unresolved", reason: "Stale" } as const;
  const reader = indexedLiteralReader(journal, pin.kit);
  const selected: LiteralRoadPorts["permit"] = (selection) =>
    live() && selection.source === pin.source && selection.aperture === pin.aperture;
  const capability = literalRoadCapability(
    pin.kit,
    { ...reader, permit: selected },
    (row) => row.source === pin.source && row.aperture === pin.aperture,
  );
  return new InstalledLayoutRegistry([capability], tracing).handle(
    journal,
    reviewed.command,
    AbortSignal.any([signal, pin.signal]),
    pin.approval,
  );
}

/** @param journal - Exact installed read-only Continue fork. @param owner -
 * Recorded original wedge owner. @param signal - Cold read lifetime.
 * @returns Both exact certified prefix pieces with no runtime approval callback. */
export async function restoreIndexedLiteralPrefix(
  journal: WorldJournal,
  owner: DurableId,
  signal: AbortSignal,
) {
  const { head, view } = journal.snapshot();
  if (!head.parent || head.catalog !== gradeReplayCatalog) return;
  signal.throwIfAborted();
  const kit = await siteForLock(head.catalog);
  if (journal.head() !== head || journal.read() !== view) return;
  return restoreLiteralRoadGroup(journal, kit, owner, indexedLiteralReader(journal, kit), signal);
}

/** Open the original signed geometry and the exact terminal pair for a
 * bounded optical lease. The shared literal verifier checks both complete
 * source streams and no prior or later owner is silently dropped. This read
 * cannot authorize or replay a command in either a root or a Continue fork. */
export async function readIndexedLiteralView(
  journal: WorldJournal,
  kit: SiteInstallation,
  owner: DurableId,
  signal: AbortSignal,
) {
  const { head, view } = journal.snapshot();
  if (head.catalog !== gradeReplayCatalog || head.catalog !== kit.metadata.lock) return;
  const current = () => !signal.aborted && journal.head() === head && journal.read() === view;
  const capture: { verified?: NonNullable<Awaited<ReturnType<typeof readIndexedRoadSite>>> } = {};
  const stock = await restoreLiteralRoadGroup(
    journal,
    kit,
    owner,
    indexedLiteralReader(journal, kit, (verified) => {
      capture.verified = verified;
    }),
    signal,
  );
  if (stock && capture.verified && current()) return { stock, original: capture.verified, current };
  return undefined;
}
