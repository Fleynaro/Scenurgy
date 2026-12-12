import { canonicalJson, ContractFault, type DurableId } from "@scenurgy/contracts";
import { InstalledLayoutRegistry, type InstalledLayoutRegistryOptions } from "@scenurgy/generation";
import type { SiteInstallation } from "@scenurgy/settlement-pack/specialists";
import {
  fixedGradeDistrict,
  indexedGradeRoles,
  literalElevationCapability,
  literalLiftDraft,
  normalizeIndexedSiteGrade,
  probeLiteralElevation,
  projectIndexedSiteGrade,
  type FixedGradePlan,
  type LiteralGradeRequirement,
  type LiteralLiftPorts,
  type LiteralLiftSelection,
} from "@scenurgy/settlement-pack/transport/literal-elevation";
import { WorldFault, type WorldJournal } from "@scenurgy/world";
import { gradeReplayCatalog } from "../site/grade-replay.edition";
import { siteForLock } from "../site-installation";
import { measureIndexedGrade } from "./grade-replay";
import { indexedLiteralReader } from "./literal-site";

type Captured = ReturnType<WorldJournal["snapshot"]>;
type Goal = NonNullable<ReturnType<typeof normalizeIndexedSiteGrade>>;
type Probe = NonNullable<Awaited<ReturnType<typeof probeLiteralElevation>>>;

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
  plan: { readonly goal: Goal } | { readonly fixed: FixedGradePlan },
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
  return {
    literal: indexedLiteralReader(journal, kit),
    permit: (asked, captured) =>
      "fixed" in plan && matches(asked) && current(captured) ? indexedGradeRoles : undefined,
    async observe(asked, prior, slots, signal) {
      if (!matches(asked) || !current(prior.snapshot)) return;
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

/** @param journal - Current writable exact installed v2 Site and literal pair.
 * @param command - Fresh durable command identity to approve. @param wedge -
 * Retained prefix ID. @param requirement - Relative stock demand, never
 * authority or geometry. @param signal - Review lifetime. @returns A reviewed
 * fully measured candidate, or no witness. Does not claim or mutate World. */
export async function reviewIndexedLiteralGrade(
  journal: WorldJournal,
  command: DurableId,
  wedge: DurableId,
  requirement: LiteralGradeRequirement,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  const snapshot = journal.snapshot();
  if (snapshot.head.parent || snapshot.head.catalog !== gradeReplayCatalog) return;
  const goal = normalizeIndexedSiteGrade(requirement);
  if (!goal) return;
  const selection = { wedge, review: goal.key, gradePermille: goal.gradePermille };
  try {
    const kit = await siteForLock(snapshot.head.catalog);
    if (!same(snapshot, journal.snapshot())) return;
    const wire = canonicalJson(literalLiftDraft(snapshot.head, command, selection));
    const proof = await probeLiteralElevation(
      journal,
      kit,
      wire,
      liftPorts(journal, kit, snapshot, selection, signal, { goal }),
      indexedGradeRoles,
      signal,
    );
    if (!proof || !same(snapshot, proof.approval) || !same(snapshot, journal.snapshot())) return;
    signal.throwIfAborted();
    const result = Object.freeze({
      command: wire,
      hash: proof.approval.hash,
      wedge,
      riseMm: goal.riseMm,
      rampRunMm: goal.rampRunMm,
      upperRunMm: goal.upperRunMm,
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
