import { author, ContractFault, GenerationGateway } from "@scenurgy/contracts";
import type { DurableId, GenerationDraft } from "@scenurgy/contracts";
import { GenerationCoordinator, InstalledLayoutRegistry } from "@scenurgy/generation";
import type {
  GenerationUnresolved,
  InstalledLayoutCapability,
  InstalledLayoutRegistryOptions,
} from "@scenurgy/generation";
import { siteAuthority, siteContext } from "@scenurgy/settlement-pack/specialists";
import { proposeGroundedDistrictRoads } from "@scenurgy/settlement-pack/transport/grounded-district";
import { WorldFault, WorldProtocol, type WorldJournal } from "@scenurgy/world";
import type { PrepareRoadSeats } from "../../compute/road-seats";
import { layeredRoadExecution } from "../../rendering/site/transport/execute";
import type { RoadRecoveryPorts } from "../../rendering/site/transport/road-group";
import {
  restoreRoadGroup,
  roadSourceLeaseCurrent,
  type RoadGroupScope,
} from "../../rendering/site/transport/source";
import {
  discoverInstalledRoadOutlets,
  inspectInstalledRoadOutlet,
  openInstalledRoadOutlet,
  type InstalledRoadOutlet,
} from "../road-sources";
import {
  crossingPageAperture,
  crossingRequirement,
  prepareCrossingSurvey,
  projectCrossing,
  surveyCrossing,
  type CrossingProjection,
} from "./road-crossing-plan";

/** Ordinary admitted request and stable retained owner for the review UI. The
 * live writer grant and exact captured journal never leave the trusted host. */
export interface ReviewedLayeredRoadCrossing {
  readonly kind: "Reviewed";
  readonly command: string;
  readonly hash: string;
  readonly sourceOwner: DurableId;
  readonly port: string;
}
const refusals = (reason: GenerationUnresolved["reason"]): GenerationUnresolved => ({
  kind: "Unresolved",
  reason,
});
type GenerationReview = NonNullable<Parameters<InstalledLayoutRegistry["handle"]>[3]>;
const approvals = new WeakMap<
  ReviewedLayeredRoadCrossing,
  {
    readonly journal: WorldJournal;
    readonly outlet: InstalledRoadOutlet;
    readonly review: GenerationReview;
    readonly projection: CrossingProjection;
    readonly lifetime: AbortSignal;
  }
>();

/** @returns A goal and existing outlet, not its geometry, support members or
 * station topology. The current installed journal owns the address. */
export function roadCrossingDraft(
  journal: WorldJournal,
  outlet: InstalledRoadOutlet,
  commandId: DurableId,
  maximumGradePermille: number,
): GenerationDraft | undefined {
  const nomination = inspectInstalledRoadOutlet(journal, outlet);
  if (!nomination) return;
  const head = journal.head();
  const { scope } = siteAuthority(head, nomination.kit);
  return {
    schemaVersion: 1,
    op: "World.Generate",
    world: head.world,
    timeline: head.timeline,
    catalog: head.catalog,
    commandId,
    expectedRevision: head.revision,
    context: siteContext,
    scope: { ...scope, unit: "m" },
    commit: { extent: "declaredRoles", evidence: "staticGeometry", allowPartial: false },
    entities: [],
    constraints: [author.require("crossing", "roads:crossing", outlet.port, maximumGradePermille)],
  };
}

/** @param journal - Current original survey. @param option - Exact issued option.
 * @returns Whether the approved one-page profile can even be projected.
 * An aperture is not a review, stock availability, or an invitation to write. */
export function hasInstalledCrossingAperture(journal: WorldJournal, option: InstalledRoadOutlet) {
  const nomination = inspectInstalledRoadOutlet(journal, option);
  return !!nomination?.kit.layeredRoads && !!crossingPageAperture(option, nomination);
}

/** Admit the exact conventional command bytes for explicit approval. A reviewed
 * shape is not approval, publication, or a claim that its planned deck can fit. */
export async function reviewLayeredRoadCrossing(
  journal: WorldJournal,
  outlet: InstalledRoadOutlet,
  command: string,
  signal: AbortSignal,
): Promise<ReviewedLayeredRoadCrossing | GenerationUnresolved> {
  signal.throwIfAborted();
  const snapshot = journal.snapshot();
  const nomination = inspectInstalledRoadOutlet(journal, outlet);
  if (!nomination?.kit.layeredRoads) return refusals("Unsupported");
  const { kit } = nomination;
  try {
    const admitted = await new GenerationGateway(
      kit.metadata,
      siteAuthority(snapshot.head, kit),
    ).admit(command);
    signal.throwIfAborted();
    if (
      journal.head() !== snapshot.head ||
      journal.read() !== snapshot.view ||
      !inspectInstalledRoadOutlet(journal, outlet)
    )
      return refusals("Stale");
    if (admitted.kind !== "Admitted") return refusals("Unsupported");
    const { ir, hash } = admitted;
    const projection = projectCrossing(
      outlet,
      nomination,
      {
        ir,
        intent: {
          world: ir.world,
          timeline: ir.timeline,
          catalog: ir.catalog,
          commandId: ir.commandId,
          hash,
        },
        priorRevision: snapshot.head.revision,
      },
      snapshot,
    );
    if (!projection) return refusals("Unsupported");
    const result = Object.freeze({
      kind: "Reviewed" as const,
      command,
      hash,
      sourceOwner: nomination.scope.owner,
      port: outlet.port,
    });
    approvals.set(result, {
      journal,
      outlet,
      review: { ...snapshot, hash },
      projection,
      lifetime: AbortSignal.any([signal, nomination.lifetime]),
    });
    return result;
  } catch (error) {
    if (error instanceof ContractFault)
      return refusals(error.code === "BudgetExceeded" ? "BudgetExceeded" : "Unsupported");
    throw error;
  }
}

/** Advisory stock feasibility for one existing exact review. It does not
 * establish a grant, hold the page, publish or supply a durable witness. */
export type RoadCrossingProbe = { readonly kind: "Feasible" } | GenerationUnresolved;

/** Observe the currently reviewed outlet on the exact immutable World before
 * asking a director to select or approve it. Uses the ordinary fixed-scope
 * planning algorithm and present both-stream geometry, but never begins a
 * command or changes what the later independent World barrier must verify. */
export async function probeReviewedLayeredRoadCrossing(
  journal: WorldJournal,
  approved: ReviewedLayeredRoadCrossing,
  signal: AbortSignal,
  prepareSeats?: PrepareRoadSeats,
): Promise<RoadCrossingProbe> {
  signal.throwIfAborted();
  const issued = approvals.get(approved);
  if (issued?.journal !== journal) return refusals("Unsupported");
  const { review, projection, outlet } = issued;
  const stop = AbortSignal.any([signal, issued.lifetime]);
  const current = () =>
    !stop.aborted &&
    approvals.get(approved) === issued &&
    journal.head() === review.head &&
    journal.read() === review.view;
  if (!current()) return refusals("Stale");
  try {
    // This existing reader observes real occupancy, original lineage and the
    // signed road/soil streams. Do not use the outlet's mere coordinates.
    const opened = await openInstalledRoadOutlet(journal, outlet, stop);
    if (!current()) return refusals("Stale");
    if (opened.kind === "Rejected") {
      const { reason } = opened;
      return refusals(
        reason === "Stale" || reason === "BudgetExceeded" ? reason : "IncompleteContext",
      );
    }
    const { source } = opened;
    const { demand } = projection.plan;
    const survey = prepareSeats
      ? await prepareCrossingSurvey(projection, source, demand, stop, prepareSeats)
      : surveyCrossing(projection, source, demand, stop);
    if (!current() || !roadSourceLeaseCurrent(source)) return refusals("Stale");
    if (!survey) return refusals("IncompleteContext");
    const found = proposeGroundedDistrictRoads(demand, survey, stop);
    if (!current() || !roadSourceLeaseCurrent(source)) return refusals("Stale");
    return found.kind === "Proposed"
      ? { kind: "Feasible" }
      : refusals(found.kind === "Unknown" ? found.reason : "RejectedAssignment");
  } catch (error) {
    signal.throwIfAborted();
    if (!current()) return refusals("Stale");
    if (error instanceof ContractFault && error.code === "BudgetExceeded")
      return refusals("BudgetExceeded");
    throw error;
  }
}

/** The active editor's optional bounded, submit-only seat preparation. */
export interface ReviewedLayeredRoadOptions extends InstalledLayoutRegistryOptions {
  readonly prepareSeats?: PrepareRoadSeats;
}

/** Call only after the host obtains approval of the reviewed bytes. Admission,
 * physical proposals and independent World publication still run through the
 * ordinary installed registry and coordinator, not through the selection UI. */
export async function applyReviewedLayeredRoadCrossing(
  journal: WorldJournal,
  approved: ReviewedLayeredRoadCrossing,
  signal: AbortSignal,
  { prepareSeats, ...options }: ReviewedLayeredRoadOptions = {},
) {
  signal.throwIfAborted();
  const issued = approvals.get(approved);
  // Continue can review an inherited survey but is not the live root editor.
  if (issued?.journal !== journal || journal.head().parent) return refusals("Unsupported");
  approvals.delete(approved);
  const { projection, outlet, review, lifetime } = issued;
  const interrupted = () => lifetime.aborted;
  const nomination = inspectInstalledRoadOutlet(journal, outlet);
  if (
    interrupted() ||
    !nomination ||
    journal.head() !== review.head ||
    journal.read() !== review.view
  )
    return refusals("Stale");
  const { kit } = nomination;
  // Existing occupancy is a refusal before admitting a one-shot command claim.
  // The actual reader still checks this page and the retained frame at F11.
  try {
    const page = review.view.occupancy(projection.plan.fence.frame, 1);
    if (page.assets.length || page.reservations.length) return refusals("IncompleteContext");
  } catch (error) {
    if (error instanceof WorldFault && error.code === "BudgetExceeded")
      return refusals("IncompleteContext");
    throw error;
  }
  const capability: InstalledLayoutCapability = {
    catalog: kit.metadata.lock,
    open(recipient, tracing) {
      const head = recipient.head();
      const protocol = new WorldProtocol(recipient, kit.metadata, {
        canGenerate: true,
        generation: siteAuthority(head, kit),
        read: {
          world: head.world,
          timeline: head.timeline,
          ...siteContext,
          entities: [],
          subjects: [],
          relations: [],
        },
      });
      const writer = layeredRoadExecution(recipient, {
        site: kit,
        project: (ticket) => (ticket.intent.hash === review.hash ? projection.plan : undefined),
        survey: (source, demand, stop) => surveyCrossing(projection, source, demand, stop),
        ...(prepareSeats && {
          prepareSurvey: (source, demand, stop) =>
            prepareCrossingSurvey(projection, source, demand, stop, prepareSeats),
        }),
      });
      return new GenerationCoordinator(
        protocol,
        recipient,
        {
          ...writer,
          async solve(context) {
            const pending = await writer.solve(context);
            if (pending.kind === "Candidate" && context.checkCandidate) {
              const verdict = await context.checkCandidate(pending.proposal);
              if (verdict !== true) return verdict;
            }
            return pending;
          },
        },
        // A reviewed port is deliberately single-use. Close only its exact
        // uncommitted claim, including a stop before the solver callback.
        { ...tracing, finalizeUnpublishedReview: true },
      );
    },
  };
  try {
    return await new InstalledLayoutRegistry([capability], options).handle(
      journal,
      approved.command,
      AbortSignal.any([signal, lifetime]),
      review,
    );
  } catch (error) {
    signal.throwIfAborted();
    if (
      interrupted() ||
      (error instanceof WorldFault &&
        ["StaleWriter", "StaleRevision", "StaleObservation"].includes(error.code))
    )
      return refusals("Stale");
    throw error;
  }
}

/** @returns The original independently remeasured stock, not a new search
 * or append. A restored writer receives a new option list for its own lineage. */
export async function restoreInstalledRoadCrossing(
  journal: WorldJournal,
  scope: RoadGroupScope,
  signal: AbortSignal,
) {
  const available = await discoverInstalledRoadOutlets(journal, signal);
  if (available.kind !== "Discovered") {
    const reason = available.reason;
    return refusals(reason === "InvalidSource" ? "IncompleteContext" : reason);
  }
  const options = new Map(available.outlets.map((outlet) => [outlet.port, outlet]));
  const first = available.outlets[0];
  const kit = first && inspectInstalledRoadOutlet(journal, first)?.kit;
  if (!kit) return refusals("IncompleteContext");
  let projection: CrossingProjection | undefined;
  const ports: RoadRecoveryPorts = {
    site: kit,
    project(original, current) {
      const request = crossingRequirement(original.ir);
      const outlet = request && options.get(request.port);
      const context = outlet && inspectInstalledRoadOutlet(journal, outlet);
      projection =
        outlet && context && context.kit === kit
          ? projectCrossing(outlet, context, original, current)
          : undefined;
      return projection?.plan;
    },
    survey: (source, demand, stop) =>
      projection && surveyCrossing(projection, source, demand, stop),
  };
  return restoreRoadGroup(journal, ports, scope, signal);
}
