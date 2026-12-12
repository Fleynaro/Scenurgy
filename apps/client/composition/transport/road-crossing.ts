import { author, ContractFault, GenerationGateway } from "@scenurgy/contracts";
import type { DurableId, GenerationDraft } from "@scenurgy/contracts";
import { GenerationCoordinator, InstalledLayoutRegistry } from "@scenurgy/generation";
import type {
  GenerationUnresolved,
  InstalledLayoutCapability,
  InstalledLayoutRegistryOptions,
} from "@scenurgy/generation";
import { siteAuthority, siteContext } from "@scenurgy/settlement-pack/specialists";
import { WorldFault, WorldProtocol, type WorldJournal } from "@scenurgy/world";
import { layeredRoadExecution } from "../../rendering/site/transport/execute";
import type { RoadRecoveryPorts } from "../../rendering/site/transport/road-group";
import { restoreRoadGroup, type RoadGroupScope } from "../../rendering/site/transport/source";
import {
  discoverInstalledRoadOutlets,
  inspectInstalledRoadOutlet,
  type InstalledRoadOutlet,
} from "../road-sources";
import {
  crossingRequirement,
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

/** Call only after the host obtains approval of the reviewed bytes. Admission,
 * physical proposals and independent World publication still run through the
 * ordinary installed registry and coordinator, not through the selection UI. */
export async function applyReviewedLayeredRoadCrossing(
  journal: WorldJournal,
  approved: ReviewedLayeredRoadCrossing,
  signal: AbortSignal,
  options: InstalledLayoutRegistryOptions = {},
) {
  signal.throwIfAborted();
  const issued = approvals.get(approved);
  if (issued?.journal !== journal) return refusals("Unsupported");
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
      });
      return new GenerationCoordinator(
        protocol,
        recipient,
        {
          ...writer,
          async solve(context) {
            const pending = await writer.solve(context);
            const result =
              pending.kind === "Candidate" &&
              context.checkCandidate &&
              !(await context.checkCandidate(pending.proposal))
                ? refusals("RejectedAssignment")
                : pending;
            if (
              result.kind === "Unresolved" &&
              result.reason !== "Stale" &&
              !context.signal.aborted &&
              recipient.head() === review.head &&
              recipient.read() === review.view
            ) {
              // This review has no automatic retry. Retire the exact owned
              // command via the ordinary terminal barrier, without a geometry
              // event, so a negative physical trial cannot hold Save open.
              const { world, timeline, commandId } = context.ticket.intent;
              protocol.cancelGeneration(context.ticket.intent, {
                world,
                timeline,
                commandId,
                writerEpoch: review.head.writerEpoch,
              });
            }
            return result;
          },
        },
        tracing,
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
