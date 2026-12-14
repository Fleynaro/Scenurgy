import { ContractFault, freezeData } from "@scenurgy/contracts";
import type { GenerationExecution, GenerationSnapshot } from "@scenurgy/generation";
import type { SiteInstallation } from "@scenurgy/settlement-pack/specialists";
import {
  proposeGroundedDistrictRoads,
  type GroundedDistrictRequest,
  type GroundedDistrictSurvey,
} from "@scenurgy/settlement-pack/transport/grounded-district";
import { recoverRoadChoice } from "@scenurgy/settlement-pack/transport/road-choice";
import type { GenerationTicket, WorldJournal } from "@scenurgy/world";
import {
  assembleTransport,
  authorizeTransport,
  type TransportGrant,
  verifyTransportProjection,
} from "./publication";
import {
  inheritedRoadOrigin,
  openRoadSource,
  roadSourceCurrent,
  type RoadSource,
  type RoadSourceScope,
} from "./source";

/** A data-only projection of the gateway ticket. Choose unknown geometry
 * through survey and stock, and do not return a caller-owned callback. */
export interface LayeredRoadPlan {
  readonly fence: TransportGrant;
  readonly source: RoadSourceScope;
  readonly demand: GroundedDistrictRequest;
}

/** An installed edition provides the normalizer and independent physical
 * checks against authoritative stock. These functions never enter Director JSON. */
export interface LayeredRoadPorts {
  readonly site: SiteInstallation;
  project(ticket: GenerationTicket, snapshot: GenerationSnapshot): LayeredRoadPlan | undefined;
  // Must resolve the actual original road/soil, protected bodies and required
  // clearance. Receipt authority alone cannot establish that geometrical fact.
  survey(
    source: RoadSource,
    demand: GroundedDistrictRequest,
    signal: AbortSignal,
  ): GroundedDistrictSurvey | undefined;
  /** Optional one-way planner preparation, never used during independent readback. */
  prepareSurvey?(
    source: RoadSource,
    demand: GroundedDistrictRequest,
    signal: AbortSignal,
  ): Promise<GroundedDistrictSurvey | undefined>;
}

/** Normal bounded generation execution, with independent source renewal and
 * fixed proposal reconstruction at the ordinary World publication barrier.
 * The installation is responsible for linking an exact catalog and its ports. */
export function layeredRoadExecution(
  journal: WorldJournal,
  ports: LayeredRoadPorts,
): GenerationExecution {
  const accepted = new WeakMap<GenerationTicket, LayeredRoadPlan>();
  async function open(plan: LayeredRoadPlan, signal: AbortSignal) {
    const pin = inheritedRoadOrigin(journal, ports.site, plan.source);
    return openRoadSource(journal, ports.site, plan.source, signal, {}, pin);
  }
  return {
    specialist: "settlement:layered-road",
    authorize(ticket, snapshot) {
      if (!ports.site.layeredRoads || ports.site.metadata.lock !== snapshot.head.catalog) return;
      const projected = ports.project(ticket, snapshot);
      if (
        !projected ||
        projected.source.world !== snapshot.head.world ||
        projected.source.timeline !== snapshot.head.timeline ||
        projected.source.catalog !== snapshot.head.catalog ||
        projected.fence.sourceOwner !== projected.source.owner ||
        projected.fence.frame !== projected.demand.frame ||
        projected.fence.packageDigest !== ports.site.metadata.packPin("roads")?.digest
      )
        return;
      const plan = freezeData(structuredClone(projected));
      const result = authorizeTransport(plan.fence, snapshot);
      if (result) accepted.set(ticket, plan);
      return result;
    },
    async solve(context) {
      const plan = accepted.get(context.ticket);
      if (!plan) return { kind: "Unresolved", reason: "Unsupported" };
      const opened = await open(plan, context.signal);
      if (opened.kind === "Rejected")
        return {
          kind: "Unresolved",
          reason:
            opened.reason === "Stale" || opened.reason === "BudgetExceeded"
              ? opened.reason
              : "IncompleteContext",
        };
      const source = opened.source;
      if (source.frame !== plan.demand.frame)
        return { kind: "Unresolved", reason: "RejectedAssignment" };
      try {
        const survey = ports.prepareSurvey
          ? await ports.prepareSurvey(source, plan.demand, context.signal)
          : ports.survey(source, plan.demand, context.signal);
        if (!roadSourceCurrent(source, journal, ports.site))
          return { kind: "Unresolved", reason: "Stale" };
        if (!survey) return { kind: "Unresolved", reason: "IncompleteContext" };
        const found = proposeGroundedDistrictRoads(plan.demand, survey, context.signal);
        if (!roadSourceCurrent(source, journal, ports.site))
          return { kind: "Unresolved", reason: "Stale" };
        if (found.kind !== "Proposed")
          return {
            kind: "Unresolved",
            reason: found.kind === "Unknown" ? found.reason : "RejectedAssignment",
          };
        const ready = await assembleTransport(
          plan.fence,
          { snapshot: context.snapshot, intent: context.ticket.intent, ir: context.ticket.ir },
          source,
          found,
          context.signal,
        );
        if (!roadSourceCurrent(source, journal, ports.site))
          return { kind: "Unresolved", reason: "Stale" };
        return ready
          ? { kind: "Candidate", proposal: ready }
          : { kind: "Unresolved", reason: "RejectedAssignment" };
      } catch (error) {
        context.signal.throwIfAborted();
        if (!roadSourceCurrent(source, journal, ports.site))
          return { kind: "Unresolved", reason: "Stale" };
        if (error instanceof ContractFault && error.code === "BudgetExceeded")
          return { kind: "Unresolved", reason: "BudgetExceeded" };
        throw error;
      }
    },
    async verify(candidate, context) {
      const plan = accepted.get(context.ticket);
      if (!plan) return false;
      const opened = await open(plan, context.signal);
      if (opened.kind !== "Ready") return false;
      const source = opened.source;
      if (source.frame !== plan.demand.frame) return false;
      try {
        const survey = ports.survey(source, plan.demand, context.signal);
        if (!survey) return false;
        const result = await verifyTransportProjection(
          candidate,
          { snapshot: context.snapshot, intent: context.ticket.intent, ir: context.ticket.ir },
          plan.fence,
          source,
          (wire, digest) =>
            recoverRoadChoice(
              wire,
              digest,
              plan.demand,
              { intent: context.ticket.intent.hash, survey: source.survey },
              survey,
              context.signal,
            ),
          context.signal,
        );
        return result && roadSourceCurrent(source, journal, ports.site);
      } catch (error) {
        if (error instanceof ContractFault && error.code === "BudgetExceeded") return false;
        throw error;
      }
    },
  };
}
