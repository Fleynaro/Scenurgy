import { canonicalJson, ContractFault, type DurableId } from "@scenurgy/contracts";
import { InstalledLayoutRegistry, type InstalledLayoutRegistryOptions } from "@scenurgy/generation";
import type { SiteInstallation } from "@scenurgy/settlement-pack/specialists";
import {
  fixedGradeDistrict,
  indexedGradeRoles,
  indexedUpperGradeSearch,
  literalElevationCapability,
  literalLiftDraft,
  normalizeIndexedSiteGrade,
  probeLiteralElevation,
  projectIndexedSiteGrade,
  type FixedGradePlan,
  type LiteralGradeRequirement,
  type LiteralLiftPorts,
  type LiteralLiftSelection,
  type MeasuredGradeApron,
} from "@scenurgy/settlement-pack/transport/literal-elevation";
import { WorldFault, type AssetBinding, type WorldJournal } from "@scenurgy/world";
import { gradeReplayCatalog } from "../site/grade-replay.edition";
import { siteForLock } from "../site-installation";
import { measureGradeTraffic, measureIndexedGrade, type IndexedRoadTraffic } from "./grade-replay";
import { indexedLiteralReader } from "./literal-site";

type Captured = ReturnType<WorldJournal["snapshot"]>;
type Goal = NonNullable<ReturnType<typeof normalizeIndexedSiteGrade>>;
type Probe = NonNullable<Awaited<ReturnType<typeof probeLiteralElevation>>>;
type SearchSource = {
  readonly apron: MeasuredGradeApron;
  readonly carrier: AssetBinding;
  readonly site: IndexedRoadTraffic;
};
const maxGradeReviewTrials = 4;

/** Host-only budget: lowering it may leave the review unresolved. It is
 * neither a wire field nor permission to skip the exact physical check. */
export interface IndexedGradeReviewBudget {
  readonly maxTrials?: number;
}

/** Immutable user review. Exact selected owners and all mesh evidence remain
 * private to the host; copying this description cannot grant a command. */
export interface ReviewedIndexedLiteralGrade {
  readonly command: string;
  readonly hash: string;
  readonly wedge: DurableId;
  readonly riseMm: number;
  readonly rampRunMm: number;
  readonly upperRunMm: number;
}
const issued = new WeakMap<
  ReviewedIndexedLiteralGrade,
  {
    readonly journal: WorldJournal;
    readonly kit: SiteInstallation;
    readonly selection: LiteralLiftSelection;
    readonly proof: Probe;
    readonly signal: AbortSignal;
  }
>();
const same = (a: Captured, b: Captured) => a.head === b.head && a.view === b.view;

/** Use the original local signed frame, verified literal pair and installed
 * indexed ground/range census for both the advisory candidate and exact solve.
 * Only the immutable reviewed plan can be supplied on explicit application. */
function liftPorts(
  journal: WorldJournal,
  kit: SiteInstallation,
  snapshot: Captured,
  selection: LiteralLiftSelection,
  lifetime: AbortSignal,
  plan:
    | { readonly goal: Goal; readonly capture?: (source: SearchSource) => void }
    | { readonly fixed: FixedGradePlan },
): LiteralLiftPorts {
  const current = (captured: Captured) =>
    !lifetime.aborted &&
    same(captured, snapshot) &&
    journal.head() === captured.head &&
    journal.read() === captured.view;
  const matches = (asked: LiteralLiftSelection) =>
    asked.wedge === selection.wedge &&
    asked.review === selection.review &&
    asked.gradePermille === selection.gradePermille;
  const capture = "goal" in plan ? plan.capture : undefined;
  let indexed: IndexedRoadTraffic | undefined;
  return {
    literal: indexedLiteralReader(
      journal,
      kit,
      capture &&
        (({ plan, sheets, obstructions }) => {
          indexed = { plan, sheets, obstructions };
        }),
    ),
    permit: (asked, captured) =>
      "fixed" in plan && matches(asked) && current(captured) ? indexedGradeRoles : undefined,
    async observe(asked, prior, slots, signal) {
      if (!matches(asked) || !current(prior.snapshot)) return;
      // The ranker borrows only the original survey from the initial
      // authenticated prefix. No candidate or F11 can consume that borrow.
      if (indexed && capture) {
        const { toMm, landingEndMm, widthMm, headroomMm } = prior.observation;
        capture({
          apron: { toMm, landingEndMm, widthMm, headroomMm },
          carrier: prior.source,
          site: indexed,
        });
        indexed = undefined;
      }
      const shape = "goal" in plan ? projectIndexedSiteGrade(prior, plan.goal, slots) : plan.fixed;
      if (!shape) return;
      const observed = await measureIndexedGrade(
        journal,
        kit,
        prior.snapshot,
        shape,
        [prior.source.owner, prior.wedge.owner, prior.landing.owner],
        slots.map(({ owner }) => owner),
        signal,
      );
      if (!observed || !current(prior.snapshot)) return;
      const { fixed, survey } = observed;
      return {
        exit: fixed.exit,
        destination: fixed.destination,
        district: fixedGradeDistrict(fixed),
        survey,
        ...(fixed.clearance && { clearance: fixed.clearance }),
      };
    },
  };
}

/** Reduce the captured original to detached scalar nominees before another
 * full proof opens. The retained indexed buffers never enter the review. */
function rankedUpperLengths({ apron, carrier, site }: SearchSource, goal: Goal) {
  const pitch = site.plan.cellSize * 1000;
  const window = indexedUpperGradeSearch(
    apron,
    goal,
    Math.floor((site.plan.size * pitch) / 2),
    Math.ceil(pitch),
  );
  if (!window) return [];
  const lower = measureGradeTraffic(site, carrier, {
    minMm: window.minMm,
    maxMm: window.maxMm,
    headroomMm: apron.headroomMm,
  });
  return lower.kind === "Measured"
    ? window.lengths(lower.regions.filter(({ kind }) => kind === "Pavement"))
    : [];
}

/** @param journal - Current writable exact installed v2 Site and literal pair.
 * @param command - Fresh durable command identity to approve. @param wedge -
 * Retained prefix ID. @param requirement - Relative stock demand, never
 * authority or geometry. @param signal - Review lifetime. @param budget -
 * Optional reduced host candidate cap. @returns One fully measured review,
 * or undefined (no verified witness, not a proof of infeasibility). */
export async function reviewIndexedLiteralGrade(
  journal: WorldJournal,
  command: DurableId,
  wedge: DurableId,
  requirement: LiteralGradeRequirement,
  signal: AbortSignal,
  budget: IndexedGradeReviewBudget = {},
) {
  signal.throwIfAborted();
  const snapshot = journal.snapshot();
  if (snapshot.head.parent || snapshot.head.catalog !== gradeReplayCatalog) return;
  const goal = normalizeIndexedSiteGrade(requirement);
  const maxTrials = budget.maxTrials ?? maxGradeReviewTrials;
  if (
    !goal ||
    !Number.isSafeInteger(maxTrials) ||
    maxTrials < 1 ||
    maxTrials > maxGradeReviewTrials
  )
    return;
  const automatic = goal.protect && requirement.upperRunMm === undefined && maxTrials > 1;
  const current = () =>
    !signal.aborted && journal.head() === snapshot.head && journal.read() === snapshot.view;
  const search: { captured?: SearchSource } = {};
  try {
    const kit = await siteForLock(snapshot.head.catalog);
    signal.throwIfAborted();
    if (!current()) return;

    /** All nominees use normal exact admission. The measured winner alone
     * supplies command bytes, allocated owners and fixed placement to Apply. */
    async function preview(choice: Goal, capture?: (source: SearchSource) => void) {
      signal.throwIfAborted();
      if (!current()) return;
      const selection = { wedge, review: choice.key, gradePermille: choice.gradePermille };
      const wire = canonicalJson(literalLiftDraft(snapshot.head, command, selection));
      const proof = await probeLiteralElevation(
        journal,
        kit,
        wire,
        liftPorts(journal, kit, snapshot, selection, signal, {
          goal: choice,
          ...(capture && { capture }),
        }),
        indexedGradeRoles,
        signal,
      );
      if (!proof || !same(snapshot, proof.approval) || !current()) return;
      return { wire, selection, proof, choice };
    }

    let selected = await preview(
      goal,
      automatic
        ? (captured) => {
            search.captured = captured;
          }
        : undefined,
    );
    const lengths =
      !selected && search.captured && current() ? rankedUpperLengths(search.captured, goal) : [];
    delete search.captured;
    for (const upperRunMm of lengths.slice(0, maxTrials - 1)) {
      signal.throwIfAborted();
      if (!current()) return;
      const next = normalizeIndexedSiteGrade({
        riseMm: goal.riseMm,
        gradePermille: goal.gradePermille,
        rampRunMm: goal.rampRunMm,
        upperRunMm,
        protectRetainedCrossing: true,
      });
      if (!next) continue;
      selected = await preview(next);
      if (selected) break;
    }
    signal.throwIfAborted();
    if (!selected || !current()) return;
    const { wire, selection, proof, choice } = selected;
    const result = Object.freeze({
      command: wire,
      hash: proof.approval.hash,
      wedge,
      riseMm: choice.riseMm,
      rampRunMm: choice.rampRunMm,
      upperRunMm: choice.upperRunMm,
    });
    issued.set(result, { journal, kit, selection, proof, signal });
    return result;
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

/** @param journal - Same original authoring root. @param approved - Exact
 * immutable approved review from this host. @param signal - Delivery lifetime.
 * @returns The installed coordinator's ordinary single-use F11 result. */
export async function applyReviewedIndexedLiteralGrade(
  journal: WorldJournal,
  approved: ReviewedIndexedLiteralGrade,
  signal: AbortSignal,
  tracing?: InstalledLayoutRegistryOptions,
) {
  signal.throwIfAborted();
  const pin = issued.get(approved);
  if (pin?.journal !== journal) return { kind: "Unresolved", reason: "Unsupported" } as const;
  issued.delete(approved);
  const { kit, selection, proof } = pin;
  if (pin.signal.aborted || !same(proof.approval, journal.snapshot()))
    return { kind: "Unresolved", reason: "Stale" } as const;
  const lifetime = AbortSignal.any([signal, pin.signal]);
  const ports = liftPorts(journal, kit, proof.approval, selection, lifetime, {
    fixed: proof.fixed,
  });
  return new InstalledLayoutRegistry([literalElevationCapability(kit, ports)], tracing).handle(
    journal,
    approved.command,
    lifetime,
    proof.approval,
  );
}
