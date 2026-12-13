import { SpatialBudget } from "@scenurgy/spatial-solver";
import { denseProofWork } from "../../site/regions/dense-proof";
import {
  denseReadOnly,
  installedDenseAuthor,
  installedUrbanPairs,
} from "../../site/regions/connection-identity";
import { checkDistricts } from "../../site/regions/binding";
import { executeSiteOperation } from "./operation";
import { verifyPassage, type CourseReader } from "../course/activation";
import { requestedPassage } from "../course/demand";
import { courseDomain } from "../course/domain";
import { recoverCourseTerminals } from "../course/terminals";
import { supportsRelationalSiteSource } from "./relational-source-edition";
import {
  admitSiteSource,
  allowsCountedSiteSource,
  checkSiteCoreProjection,
  checkSiteSource,
  needsSiteSource,
  siteSeed,
} from "./typed-source";
import { hasRetainedSourceCore } from "./source-core";
import { canonicalJson, freezeData } from "@scenurgy/contracts";
import { GenerationCoordinator } from "@scenurgy/generation";
import type {
  GenerationCoordinatorOptions,
  GenerationExecution,
  GenerationUnresolved,
} from "@scenurgy/generation";
import { verifySite, preservesSite } from "@scenurgy/settlement-pack";
import type { SiteObservation, SitePlan, SiteRequest, SiteResult } from "@scenurgy/settlement-pack";
import { retainedConstructiveChoices, strongerTrialFailure } from "@scenurgy/solver";
import type { RuleSupport } from "@scenurgy/solver";
import { WorldProtocol } from "@scenurgy/world";
import type { MutationGrant, WorldJournal } from "@scenurgy/world";
import {
  siteObligations,
  fitsSiteHistory,
  matches,
  prepareBatch,
  restoreSite,
  type CheckedSite,
} from "./history";
import { availableSurvey, occupiedSite, siteIdentities, siteEdges, joinSite } from "./additions";
export { restoreSite } from "./history";
export type { SiteRecord } from "./history";
import { checkSiteDecisions } from "./decisions";
import { sitePopulations } from "./populations";
import { siteConstructiveAuthority, siteLogicalLimit } from "./constructive";
import { goalAlternativesPlanner, resolveAlternatives } from "@scenurgy/generation/planning";
import type { GenerationEvidence } from "@scenurgy/generation/planning";
import { inspectSite } from "./inspection";
import type { SiteBranchEvidence } from "./inspection";
import type { SiteInstallation } from "./installation";
import { installedSite, siteAuthority, siteContext, siteFrame } from "./catalog";
import { owner, projectSite } from "./planning";
import type { Offer } from "./planning";
import { ProjectionFault, type ProjectionBudget } from "./survey";
import { checkWalkApproach, type WalkApproachReader } from "./walk-approach";

/** A worker can propose one bounded layout. It never supplies a grant, receipt or binding. */
export type SiteOperation = (
  request: SiteRequest,
  signal: AbortSignal,
  observation?: SiteObservation,
) => Promise<SiteResult>;
/** Inspection may complete asynchronously and cannot block publication or readback. */
export type SiteObserver = (evidence: GenerationEvidence) => void | Promise<void>;
/** @param journal - Fenced world journal, shared with other World protocols.
 * @param operation - Disposable placement port. The browser uses the compute pool.
 * @param options - Trace observation, coordinator limits and optional post-commit inspection.
 * @returns The installed World.Generate endpoint. Every branch must pass the same verification. */
export async function siteGeneration(
  journal: WorldJournal,
  operation?: SiteOperation,
  options: GenerationCoordinatorOptions & {
    inspect?: SiteObserver;
    /** Trusted fresh inspection frame, supplied by the opt-in host only. */
    course?: CourseReader;
    /** Trusted read of the published provider’s initial dry approach. */
    walkApproach?: WalkApproachReader;
    installation?: SiteInstallation;
    /** Only the installed writer may authorize persistent constraints on an existing subject.
     * A geometry operation or director request can never opt itself into this grant. */
    recordConstraints?: boolean;
    /** An explicit host-composed edition can add an independently admitted
     * execution without opening a second World writer for the same lock. */
    compose?: (site: GenerationExecution) => GenerationExecution;
  } = {},
) {
  const kit = options.installation ?? (await installedSite());
  const { metadata, pin, stock } = kit,
    head = journal.head();
  if (head.catalog !== metadata.lock) throw Error("Unsupported site edition");
  const realize: SiteOperation =
    operation ?? ((r, signal, observation) => executeSiteOperation(kit, r, signal, observation));
  const logic = siteConstructiveAuthority(stock);
  const standaloneRelational = supportsRelationalSiteSource(metadata);
  const successor = hasRetainedSourceCore(metadata);
  const countedRelational = allowsCountedSiteSource(metadata);
  const protocol = new WorldProtocol(journal, metadata, {
    generation: siteAuthority(head, kit),
    canGenerate: !head.parent,
    read: {
      world: head.world,
      timeline: head.timeline,
      ...siteContext,
      entities: [],
      subjects: [],
      relations: [],
    },
  });
  const expand = goalAlternativesPlanner(metadata, logic.rules, logic.maxRoles, siteLogicalLimit, {
    ...logic.interfaces,
    ...((standaloneRelational || successor) && { retainChoices: true as const }),
  });
  type Plan = Extract<ReturnType<typeof projectSite>, { kind: "Ready" }>;
  type Trial = CheckedSite & {
    readonly branch?: SiteBranchEvidence;
    readonly observation?: SiteObservation;
    readonly workflow?: Readonly<Record<string, number>>;
  };
  type Reason = GenerationUnresolved["reason"];
  const resources = new WeakMap<object, { grounding: number; survey: ProjectionBudget }>();
  // A collision rejects one assignment only. Preserve uncertainty about omitted
  // branches and missing observations when no candidate has a verified witness.
  const stronger = (a: Reason | undefined, b: Reason) =>
    strongerTrialFailure(a ?? "RejectedAssignment", b);
  const grant = (plan?: Plan): MutationGrant => {
    const offers = plan?.domains.flat() ?? [];
    const ids = plan?.identities;
    const fresh = ids
      ? offers.filter((o) => o.role !== plan.ground && !ids.fixed.has(o.role))
      : offers;
    return {
      world: head.world,
      timeline: head.timeline,
      continuity: siteContext.continuity,
      genesisTypes: [...new Set(fresh.map((o) => o.type))],
      roles: [...new Set(offers.map((o) => o.role))],
      subjectGenesis: [],
      destroyIds: [],
      relationWrites: siteEdges(plan?.edges ?? [], ids),
      ...(ids &&
        !fresh.length &&
        options.recordConstraints && {
          constraintWrites: [{ owner: owner(ids.site.ground), type: siteObligations }],
        }),
      // A supply offer may own several disjoint placement/parameter branches.
      // Their grants are identical; bind that asset operation once, not once per variant.
      assetBindings: [
        ...new Map(
          fresh.map((o) => {
            const id = ids?.bindings[o.role] ?? owner(o.role);
            return [
              id + "/" + o.provider,
              {
                owner: id,
                frame: siteFrame,
                provider: o.provider,
                packageDigest: o.packageDigest,
              },
            ];
          }),
        ).values(),
      ],
    };
  };
  const inspections = new WeakMap<object, number>();
  const pageAudits = new WeakMap<object, SpatialBudget>();
  const execution = resolveAlternatives<Offer, Plan, number, Trial>({
    specialist: "settlement:site",
    maxTrials: 32,
    traversal: "spread",
    operation: () => "generation.site.solve",
    metrics: (_branch, choices, trials, proof) => ({
      "scenurgy.site.roles": proof?.request.items.length ?? 0,
      "scenurgy.site.retained_roles": proof?.observation?.plan.placed.length ?? 0,
      "scenurgy.site.inventories": choices.length,
      "scenurgy.site.installed_offers": stock.rows.length,
      ...(proof?.request.crossings && {
        "scenurgy.site.requested_decks": proof.request.crossings.length,
      }),
      "scenurgy.site.trials": trials,
    }),
    grant,
    expand(ticket, snapshot, delivery) {
      const choices: Plan[] = [];
      let reason: Reason | undefined;
      let examined = 0;
      try {
        const cost = resources.get(delivery) ?? {
          grounding: siteLogicalLimit,
          survey: { remaining: 2000000, regions: new WeakMap() },
        };
        resources.set(delivery, cost);
        const debit = (units: number) => {
          cost.grounding -= units;
          if (cost.grounding < 0) throw new ProjectionFault("BudgetExceeded");
        };
        const relational = standaloneRelational || (successor && snapshot.head.revision === 0);
        const { pairedMeasurement, freshScopeAlternative, fittedContacts } = admitSiteSource(
          ticket.ir,
          kit,
          snapshot.head.revision,
        );
        const exactClosure = stock.hasMeasuredRules || pairedMeasurement;
        // The independent host must refuse an authoring bypass even if an
        // embedding supplies a successful placement for a reader-only lock.
        if (denseReadOnly(kit)) throw new ProjectionFault("Unsupported");
        const passage = kit.promenades && requestedPassage(ticket.ir);
        // These readers cover genesis. An appendix cannot rebind a past
        // entrance, occupancy interval or inherited station to a newer mask.
        if (
          ((kit.promenades ||
            kit.packedFloors ||
            kit.strata ||
            kit.walkNetworks ||
            stock.hasMeasuredRules) &&
            snapshot.head.revision !== 0) ||
          (passage && !options.course)
        )
          throw new ProjectionFault("Unsupported");
        // Only the authenticated root clause is reserved for late physical
        // measurement. The inventory sees ALL companion relationships, road
        // paths and stock roles. A new clause added by a rule cannot escape
        // the ordinary unsupported-operation check in geometric projection.
        const basis = passage
          ? {
              ...ticket.ir,
              constraints: ticket.ir.constraints.filter(
                (c) => !(c.expression.kind === "call" && c.expression.op === "promenade:along"),
              ),
            }
          : ticket.ir;
        const context = occupiedSite(snapshot, journal);
        if ((stock.hasMeasurements || successor) && snapshot.head.revision !== 0 && !context)
          throw new ProjectionFault("IncompleteContext");
        for (const inventory of sitePopulations(basis, metadata, stock, cost.survey, debit)) {
          if (examined >= 32) {
            reason = stronger(reason, "BudgetExceeded");
            break;
          }
          // Reserve room for different counts when a population also has many
          // potential service assignments. Both axes share the same delivery budget.
          const varying = inventory.groups.some((g) => g.min !== g.max);
          // An exact counted source can re-ground the canonical roster. No
          // other rewrite (removed journey, invented scope or route) is admitted.
          if (
            relational &&
            (inventory.groups.length
              ? !countedRelational || basis !== ticket.ir
              : inventory.ir !== ticket.ir)
          )
            throw new ProjectionFault("Unsupported");
          const batch = exactClosure
            ? (() => {
                // Cold proof uses the exact receipt, not an inventory guess. Refuse an
                // optional projection that rewrites those roots until it has its own reader.
                if (inventory.groups.length || inventory.ir !== ticket.ir)
                  throw new ProjectionFault("Unsupported");
                const branch = logic.replay(ticket.ir, metadata, cost.grounding, debit);
                return { alternatives: [branch], attempts: 1, reason: undefined };
              })()
            : expand(
                inventory.ir,
                delivery,
                logic.genesisTypes,
                Math.min(32 - examined, varying ? 4 : 32),
                undefined,
                relational ? cost.grounding : undefined,
                freshScopeAlternative && inventory.ir === ticket.ir && !inventory.groups.length,
              );
          if (relational && "work" in batch) debit(batch.work);
          examined += Math.max(1, batch.attempts);
          if (batch.reason) reason = stronger(reason, batch.reason);
          for (const expansion of batch.alternatives) {
            if (successor && context && expansion.ir !== ticket.ir)
              throw new ProjectionFault("Unsupported");
            const before = choices.length;
            for (const ids of siteIdentities(expansion, ticket.ir, context, snapshot, kit, debit)) {
              if (choices.length >= 32) {
                reason = stronger(reason, "BudgetExceeded");
                break;
              }
              const plan = projectSite(
                expansion,
                metadata,
                stock,
                inventory.groups,
                cost.survey,
                ids,
                fittedContacts,
              );
              if (plan.kind === "Ready") {
                if (successor && ids && plan.decisions.some((d) => d.supports.length))
                  throw new ProjectionFault("Unsupported");
                choices.push(plan);
                if (plan.offerGap) reason = stronger(reason, plan.offerGap);
              } else reason = stronger(reason, plan.reason);
            }
            if (before === choices.length) reason = stronger(reason, "RejectedAssignment");
          }
        }
      } catch (error) {
        if (!(error instanceof ProjectionFault)) throw error;
        reason = stronger(reason, error.reason);
      }
      return {
        branches: choices,
        reason: reason ?? (choices.length ? undefined : "BudgetExceeded"),
      };
    },
    async begin({ ticket, snapshot }, first) {
      if (snapshot.head.parent) return { kind: "Unresolved", reason: "IncompleteContext" };
      if (first.identities) {
        // Check the committed receipt chain once on the exact writer snapshot. A stale
        // verifier will be retried through the same coordinator, never merged into a head.
        try {
          const source = await restoreSite(journal, undefined, kit);
          if (snapshot.view !== journal.read()) return { kind: "Unresolved", reason: "Stale" };
          return { kind: "Witness", value: source.request.seed };
        } catch {
          return { kind: "Unresolved", reason: "IncompleteContext" };
        }
      }
      const seed = await siteSeed(ticket.ir.effectiveSeed, pin.version);
      return { kind: "Witness", value: seed };
    },
    async evaluate({ signal, ticket, trace, snapshot, delivery }, plan, rows, seed) {
      const key = delivery ?? ticket;
      let budget: SpatialBudget | undefined;
      try {
        const matched: RuleSupport[] | undefined = options.inspect ? [] : undefined;
        const ids = plan.identities;
        const branch = {
          request: plan.request(rows, seed, matched),
          edges: plan.edges,
          decisions: plan.decisions,
        };
        const joined = ids ? joinSite(branch, ids, stock) : branch;
        const request = joined.request;
        if (successor) checkSiteCoreProjection(ticket.ir, request, kit, !ids);
        // Ordinary signed streets must not pay the whole-graph subdivision
        // charge. When authorized, retries share their original work account.
        if (
          installedDenseAuthor(kit, metadata.lock) ||
          (installedUrbanPairs(kit, metadata.lock) && request.frontages?.some((z) => z.subdivide))
        ) {
          budget = pageAudits.get(key) ?? new SpatialBudget(denseProofWork);
          pageAudits.set(key, budget);
        }
        const observation = ids?.site.observation;
        if (!ids && !availableSurvey(snapshot, request))
          return { kind: "Unresolved", reason: "RejectedAssignment" };
        if (request.crossings && !kit.reaches) throw new ProjectionFault("Unsupported");
        // Only search sees the narrower course domain. Never replace the
        // author's masks in verification, durable data, or native readback.
        const domain =
          kit.promenades && request.crossings ? courseDomain(ticket.ir, request) : undefined;
        const result = await realize(domain?.search ?? request, signal, observation);
        signal.throwIfAborted();
        if (result.kind === "Unresolved") return { kind: "Unresolved", reason: result.reason };
        const proposed = freezeData(result.plan);
        const accepts = (candidate: SitePlan) =>
          !Object.hasOwn(candidate, "siteSource") &&
          checkDistricts(request, candidate, kit, budget && { budget, signal }) &&
          (!observation || preservesSite(request, candidate, observation, stock)) &&
          checkSiteDecisions(metadata, stock, request, joined.decisions, joined.edges);
        const floorObservation = stock.reportFittedGaps ? { missing: false } : undefined;
        const socketUnavailable = floorObservation
          ? () => {
              floorObservation.missing = true;
            }
          : undefined;
        if (
          !verifySite(request, proposed, stock, undefined, undefined, socketUnavailable) ||
          !accepts(proposed)
        )
          return {
            kind: "Unresolved",
            reason: floorObservation?.missing ? "IncompleteContext" : "RejectedAssignment",
          };
        // The realizer cannot choose whether a terminal is free. Inspect the
        // source and the complete constructive closure on this exact attempt.
        // No observed roster, saved pose or assigned deck can be rewritten.
        const retry =
          domain && !ids && snapshot.head.revision === 0
            ? recoverCourseTerminals(
                {
                  command: ticket.ir,
                  expanded: plan.expanded.ir,
                  request,
                  stock,
                  proposed,
                  road: domain,
                  serves: (id) =>
                    joined.edges.some(({ from, to }) => from === owner(id) || to === owner(id)),
                },
                resources.get(delivery ?? ticket)?.survey,
                signal,
                accepts,
                (detail) =>
                  trace?.({
                    specialist: "settlement:site.entrances",
                    phase: "specialist",
                    outcome: "considered",
                    detail,
                  }),
              )
            : undefined;
        signal.throwIfAborted();
        const layout = retry?.candidate ?? proposed;
        // Source authority is copied from this writer ticket, never from a
        // placement reply. Confirm a future reader can reproject it before publication.
        const ground = ids?.site.ground ?? plan.ground;
        const relational = standaloneRelational || (successor && !ids);
        const choices = relational ? retainedConstructiveChoices(plan.expanded) : undefined;
        if (relational && !choices) throw new ProjectionFault("IncompleteContext");
        const siteSource = needsSiteSource(request, kit, !ids)
          ? {
              ir: ticket.ir,
              priorRevision: snapshot.head.revision,
              ground,
              ...(choices && { choices }),
            }
          : undefined;
        if (siteSource) {
          const account = resources.get(key);
          await checkSiteSource(
            siteSource,
            request,
            {
              ...ticket.intent,
              ground,
              seed: snapshot.head.seed,
              priorRevision: snapshot.head.revision,
            },
            kit,
            joined,
            account && {
              remaining: account.grounding,
              debit: (units) => {
                account.grounding -= units;
              },
            },
            ids && {
              revision: snapshot.head.revision + 1,
              bindings: ids.bindings,
              before: { ...ids.site.record, assets: ids.site.assets },
            },
            account?.survey,
          );
        }
        const value = await prepareBatch(
          kit,
          ground,
          { ...joined, plan: layout, ...(siteSource && { siteSource }) },
          ticket.intent.hash,
          ids && { ...ids.site.record, assets: ids.site.assets },
          ids && {
            revision: snapshot.head.revision + 1,
            bindings: ids.bindings,
            blocked: ids.site.observation.blocked,
          },
          options.recordConstraints,
        );
        if (!fitsSiteHistory(snapshot, value.proposal))
          return { kind: "Unresolved", reason: "BudgetExceeded" };
        // Heavy readback comes last, charged across retries of this delivery.
        // The station-only screen in verifyPassage cannot authorize a witness.
        const course = kit.promenades
          ? await verifyPassage(value, kit, ticket.intent.hash, options.course, signal, () => {
              const key = delivery ?? ticket;
              const spent = inspections.get(key) ?? 0;
              if (spent >= 2) throw new ProjectionFault("BudgetExceeded");
              inspections.set(key, spent + 1);
            })
          : undefined;
        // Inspection belongs to this trial, outside the recipe and its content address.
        return {
          kind: "Witness",
          value: {
            ...value,
            ...(observation && { observation }),
            ...(matched && { branch: { expanded: plan.expanded, matched } }),
            ...(trace && {
              workflow: {
                cellSizeMetres: layout.cellSize,
                measuredCells: layout.tiles.length,
                ...course,
                ...retry?.detail,
                placements: layout.placed.length,
                ...(layout.districts && { signedPremises: layout.districts.length }),
                ...(layout.feeders && { signedApproaches: layout.feeders.length }),
                ...(layout.avenue && { signedStreetStations: layout.avenue.cells.length - 2 }),
                ...(layout.tributary && {
                  signedSpringStations: layout.tributary.cells.length - 1,
                }),
                retainedPlacements: observation?.plan.placed.length ?? 0,
                streams: layout.rivers.length,
                basins: layout.lakes.length,
                requiredLinks: request.links.length,
                serviceEdges: plan.edges.length,
              },
            }),
          },
        };
      } catch (error) {
        if (budget && error === budget.exhausted)
          return { kind: "Unresolved", reason: "BudgetExceeded" };
        if (error instanceof ProjectionFault) return { kind: "Unresolved", reason: error.reason };
        throw error;
      }
    },
    async verify(
      { before, after, proposal, resultingCatalog },
      { ticket, snapshot, signal },
      trial,
    ) {
      signal.throwIfAborted();
      if (
        snapshot.view !== before ||
        resultingCatalog !== metadata.lock ||
        canonicalJson(trial.proposal) !== canonicalJson(proposal) ||
        !checkSiteDecisions(metadata, stock, trial.request, trial.decisions, trial.edges) ||
        !(trial.observation
          ? preservesSite(trial.request, trial.plan, trial.observation, stock)
          : availableSurvey(snapshot, trial.request))
      )
        return false;
      const floorObservation = stock.reportFittedGaps ? { missing: false } : undefined;
      const socketUnavailable = floorObservation
        ? () => {
            floorObservation.missing = true;
          }
        : undefined;
      if (!matches(after, trial, kit, undefined, undefined, socketUnavailable))
        return floorObservation?.missing
          ? { kind: "Unresolved", reason: "IncompleteContext" }
          : false;
      return checkWalkApproach(kit, snapshot, ticket.ir, trial, options.walkApproach, signal);
    },
    committed(_outcome, _context, winner) {
      if (!winner.branch || !options.inspect) return;
      return Promise.resolve(inspectSite(winner, winner.assets, winner.branch)).then(
        options.inspect,
      );
    },
  });
  return new GenerationCoordinator(
    protocol,
    journal,
    options.compose?.(execution) ?? execution,
    options,
  );
}
