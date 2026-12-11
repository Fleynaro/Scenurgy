import {
  canonicalJson,
  deriveSeedDigest,
  freezeData,
  parseLocalId,
  parseSymbol,
} from "@scenurgy/contracts";
import { hashAssetRecipe } from "@scenurgy/asset-sdk";
import { GenerationCoordinator } from "@scenurgy/generation";
import type {
  GenerationCoordinatorOptions,
  GenerationExecution,
  GenerationUnresolved,
} from "@scenurgy/generation";
import {
  siteBuilder,
  pairStations,
  siteUses,
  sitePose,
  siteRoot,
  siteRules,
  siteStock,
  siteApproach,
  siteType,
  solveSite,
  supportRelation,
  verifySite,
} from "@scenurgy/settlement-pack";
import type { SitePlan, SitePlacement, SiteRequest, SiteResult } from "@scenurgy/settlement-pack";
import { strongerTrialFailure, searchProviderAlternatives } from "@scenurgy/solver";
import type { ProviderTrial, RuleSupport } from "@scenurgy/solver";
import { WorldProtocol } from "@scenurgy/world";
import type {
  AssetBinding,
  Attempt,
  MutationGrant,
  GenerationTicket,
  Proposal,
  RelationRecord,
  WorldJournal,
  WorldView,
} from "@scenurgy/world";
import { checkSiteDecisions } from "./decisions";
import type { SiteDecision } from "./decisions";
import { sitePopulations } from "./populations";
import { goalAlternativesPlanner } from "../planning/goals";
import type { GenerationEvidence } from "../planning/inspection";
import { inspectSite } from "./inspection";
import type { SiteBranchEvidence } from "./inspection";
import { installedSite, siteAuthority, siteContext, siteFrame } from "./catalog";
import { concreteTypes, owner, projectSite } from "./planning";
import type { Offer } from "./planning";
import { ProjectionFault, type ProjectionBudget } from "./survey";

/** A worker can propose one bounded layout. It never supplies a grant, receipt or binding. */
export type SiteOperation = (request: SiteRequest, signal: AbortSignal) => Promise<SiteResult>;
/** Inspection may complete asynchronously and cannot block publication or readback. */
type SiteObserver = (evidence: GenerationEvidence) => void | Promise<void>;
/** Data retained by the surface recipe and checked against the committed owners on restore. */
export interface SiteRecord {
  readonly request: SiteRequest;
  readonly decisions: readonly SiteDecision[];
  readonly plan: SitePlan;
  readonly edges: readonly RelationRecord[];
}
interface CheckedSite extends SiteRecord {
  readonly proposal: Proposal;
  readonly assets: readonly AssetBinding[];
}
/** Use exact quarter turns. Avoid tiny nonzero cos(pi/2) differences across replay hosts. */
const rotations = [
  [0, 0, 0, 1],
  [0, Math.SQRT1_2, 0, Math.SQRT1_2],
  [0, 1, 0, 0],
  [0, -Math.SQRT1_2, 0, Math.SQRT1_2],
] as const;
/** @param role - Ground or stock owner. @param data - Checked shared terrain and footprint witness.
 * @param fingerprint - Intent dependency. @param piece - Omitted only for the terrain owner.
 * @returns A durable recipe with no worker objects, transient geometry or camera state. */
async function bind(
  role: string,
  data: SiteRecord,
  fingerprint: string,
  piece?: SitePlacement,
): Promise<AssetBinding> {
  const { metadata, pin } = await installedSite();
  const form = piece?.form ?? "surface",
    step = data.plan.cellSize;
  const transform = piece && sitePose(piece, step);
  const raw = {
    provider: parseSymbol(siteBuilder(form), ""),
    outputType: parseSymbol(siteType(form), ""),
    catalog: metadata.lock,
    packageDigest: pin.digest,
    recipeVersion: 1,
    dependencyFingerprint: fingerprint,
    construction: piece ? { form, style: piece.style, floors: piece.floors, cellSize: step } : data,
  };
  return {
    schemaVersion: 1,
    frame: siteFrame,
    owner: owner(role),
    recipe: { ...raw, digest: await hashAssetRecipe(raw) },
    pose:
      piece && transform
        ? {
            position: [transform.x, piece.y, transform.z],
            rotation: rotations[transform.turn],
          }
        : { position: [0, 0, 0], rotation: rotations[0] },
  };
}
/** @param ground - Scope role. @param data - Independently checked plan. @param fingerprint - Command hash.
 * @returns One detached event batch irrespective of how many proposals were rejected. */
async function prepareBatch(
  ground: string,
  data: SiteRecord,
  fingerprint: string,
): Promise<CheckedSite> {
  const assets = await Promise.all([
    bind(ground, data, fingerprint),
    ...data.plan.placed.map((piece) => bind(piece.id, data, fingerprint, piece)),
  ]);
  const proposal: Proposal = {
    bindings: Object.fromEntries(assets.map((b) => [b.owner.slice(5), b.owner])),
    events: [
      ...assets.map((b) => ({
        kind: "Entity.Genesis" as const,
        entity: { id: b.owner, types: [b.recipe.outputType ?? ""] },
      })),
      ...data.edges.map((edge) => ({ kind: "Relation.Add" as const, edge })),
      ...assets.map((binding) => ({ kind: "Asset.Bind" as const, binding })),
    ],
  };
  return freezeData({ ...data, proposal, assets });
}
/** @param view - Joined writer state or recovered checkpoint. @param trial - Exact expected records.
 * @returns Whether each concrete identity, pose, recipe and relationship can be read back. */
function matches(view: WorldView, trial: CheckedSite) {
  if (!verifySite(trial.request, trial.plan)) return false;
  const expected = new Set(trial.edges.map((e) => canonicalJson(e)));
  for (const binding of trial.assets) {
    const entity = view.entity(binding.owner),
      actual = view.asset(binding.owner);
    if (
      !actual ||
      entity?.status !== "live" ||
      entity.types.length !== 1 ||
      entity.types[0] !== binding.recipe.outputType ||
      canonicalJson(binding) !== canonicalJson(actual)
    )
      return false;
    for (const edge of view.relations(binding.owner, supportRelation, "out", undefined, 82))
      if (!expected.delete(canonicalJson(edge))) return false;
  }
  return expected.size === 0;
}
/** @param journal - Integrity-checked command/event history.
 * @param inspect - Optional read-only observer of the surviving decisions and actual bindings.
 * @returns Checked original construction.
 * Cold recovery validates the same stock, cells and joins without invoking a placement search. */
export async function restoreSite(
  journal: WorldJournal,
  inspect?: SiteObserver,
): Promise<SiteRecord> {
  const { metadata } = await installedSite(),
    { view, head } = journal.snapshot();
  const roots = view.byType(siteRoot, undefined, 2),
    root = roots[0],
    binding = root && view.asset(root.id);
  if (head.catalog !== metadata.lock) throw Error("Unsupported site edition");
  if (!root || !binding || roots.length !== 1 || head.revision !== 1)
    throw Error("Missing site root");
  const ground = parseLocalId(root.id.slice(5), "");
  const data = binding.recipe.construction as SiteRecord;
  if (
    !Array.isArray(data.edges) ||
    data.edges.length > 6400 ||
    !verifySite(data.request, data.plan) ||
    !checkSiteDecisions(metadata, data.request, data.decisions, data.edges)
  )
    throw Error("Invalid site survey");
  const decisions = new Map(data.decisions.map((d) => [d.id, d]));
  for (const item of data.request.items) {
    parseLocalId(item.id, "");
    const stock = siteStock.find((s) => s.form === item.form),
      decision = decisions.get(item.id);
    if (
      !stock ||
      stock.width !== item.width ||
      stock.depth !== item.depth ||
      item.floors > stock.maxFloors ||
      !decision ||
      siteApproach(stock, decision.requested, decision.uses) !== item.entrance ||
      stock.water !== (item.support === "water")
    )
      throw Error("Invalid site construction");
  }
  // Index positive supports once. A densely linked input must not turn cold
  // recovery into a scan of the entire relation product per service edge.
  const near = new Set(
    data.request.links
      .filter((l) => l.kind === "near" && l.distance <= 5)
      .map((l) => owner(l.from) + "/" + owner(l.to)),
  );
  const services = new Set<string>();
  for (const edge of data.edges as readonly RelationRecord[]) {
    const key = edge.from + "/" + edge.to;
    if (edge.relation !== supportRelation || !near.has(key) || services.has(key))
      throw Error("Missing service witness");
    services.add(key);
  }
  const fitted = pairStations(
    data.request.items,
    data.edges.map((e: RelationRecord) => ({
      from: e.from.slice(5),
      to: e.to.slice(5),
      kind: "near" as const,
      distance: 5,
    })),
    data.request.cellSize,
  );
  if (typeof fitted === "string" || canonicalJson(fitted) !== canonicalJson(data.request.items))
    throw Error("Invalid service interface");
  const batch = journal.batches(undefined, 1)[0];
  if (!batch || batch.outcome.hash !== binding.recipe.dependencyFingerprint)
    throw Error("Site intent mismatch");
  const checked = await prepareBatch(ground, data, batch.outcome.hash);
  if (
    batch.events.length !== checked.proposal.events.length ||
    canonicalJson(batch.outcome.bindings) !== canonicalJson(checked.proposal.bindings) ||
    !matches(view, checked) ||
    journal.read() !== view ||
    journal.head().writerEpoch !== head.writerEpoch
  )
    throw Error("Site readback failed");
  if (inspect) {
    try {
      void Promise.resolve(inspectSite(checked, checked.assets))
        .then(inspect)
        .catch(() => {});
    } catch {
      // A diagnostic consumer cannot invalidate an independently verified historical World.
    }
  }
  return { request: data.request, plan: data.plan, decisions: data.decisions, edges: data.edges };
}
/** @param journal - Fenced empty root, shared with other World protocols.
 * @param operation - Disposable placement port. The browser uses the compute pool.
 * @param options - Trace observation, coordinator limits and optional post-commit inspection.
 * @returns The installed World.Generate endpoint. Every branch must pass the same verification. */
export async function siteGeneration(
  journal: WorldJournal,
  operation: SiteOperation = (r, signal) => Promise.resolve(solveSite(r, { signal })),
  options: GenerationCoordinatorOptions & { inspect?: SiteObserver } = {},
) {
  const { metadata, pin } = await installedSite(),
    head = journal.head();
  if (head.catalog !== metadata.lock) throw Error("Unsupported site edition");
  const protocol = new WorldProtocol(journal, metadata, {
    generation: siteAuthority(head),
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
  const expand = goalAlternativesPlanner(metadata, siteRules, 81, 100000, {
    requiredInterfaces: new Map(siteUses.map(({ operation, type }) => [operation, type])),
    coverDeclaredInterfaces: true,
  });
  type Plan = Extract<ReturnType<typeof projectSite>, { kind: "Ready" }>;
  type Trial = CheckedSite & { readonly branch?: SiteBranchEvidence };
  type Reason = GenerationUnresolved["reason"];
  const resources = new WeakMap<object, { grounding: number; survey: ProjectionBudget }>();
  const plans = new WeakMap<GenerationTicket, { choices: Plan[]; reason?: Reason }>(),
    trials = new WeakMap<Attempt, Trial>(),
    spent = new WeakMap<object, number>();
  // A collision rejects one assignment only. Preserve uncertainty about omitted
  // branches and missing observations when no candidate has a verified witness.
  const stronger = (a: Reason | undefined, b: Reason) =>
    strongerTrialFailure(a ?? "RejectedAssignment", b);
  const grant = (plan?: Plan): MutationGrant => {
    const offers = plan?.domains.flat() ?? [];
    return {
      world: head.world,
      timeline: head.timeline,
      continuity: siteContext.continuity,
      genesisTypes: [...new Set(offers.map((o) => o.type))],
      roles: [...new Set(offers.map((o) => o.role))],
      subjectGenesis: [],
      destroyIds: [],
      relationWrites: plan?.edges ?? [],
      assetBindings: offers.map((o) => ({
        owner: owner(o.role),
        frame: siteFrame,
        provider: o.provider,
        packageDigest: o.packageDigest,
      })),
    };
  };
  const execution: GenerationExecution = {
    authorize(ticket, _snapshot, delivery) {
      const choices: Plan[] = [];
      let reason: Reason | undefined;
      let examined = 0;
      try {
        const cost = resources.get(delivery) ?? {
          grounding: 100000,
          survey: { remaining: 2000000, regions: new WeakMap() },
        };
        resources.set(delivery, cost);
        const debit = (units: number) => {
          cost.grounding -= units;
          if (cost.grounding < 0) throw new ProjectionFault("BudgetExceeded");
        };
        for (const inventory of sitePopulations(ticket.ir, metadata, cost.survey, debit)) {
          if (examined >= 32) {
            reason = stronger(reason, "BudgetExceeded");
            break;
          }
          // Reserve room for different counts when a population also has many
          // potential service assignments. Both axes share the same delivery budget.
          const varying = inventory.groups.some((g) => g.min !== g.max);
          const batch = expand(
            inventory.ir,
            delivery,
            concreteTypes,
            Math.min(32 - examined, varying ? 4 : 32),
          );
          examined += Math.max(1, batch.attempts);
          if (batch.reason) reason = stronger(reason, batch.reason);
          for (const expansion of batch.alternatives) {
            const plan = projectSite(expansion, metadata, inventory.groups, cost.survey);
            if (plan.kind === "Ready") choices.push(plan);
            else reason = stronger(reason, plan.reason);
          }
        }
      } catch (error) {
        if (!(error instanceof ProjectionFault)) throw error;
        reason = stronger(reason, error.reason);
      }
      plans.set(ticket, { choices, ...(reason && { reason }) });
      return {
        ...grant(choices[0]),
        ...(choices.length > 1 && { alternatives: choices.slice(1).map(grant) }),
      };
    },
    async solve({ ticket, attempt, snapshot, delivery, signal, observe }) {
      const prepared = plans.get(ticket);
      if (!prepared || snapshot.head.revision !== 0 || snapshot.head.parent)
        return { kind: "Unresolved", reason: "IncompleteContext" };
      if (!prepared.choices.length)
        return { kind: "Unresolved", reason: prepared.reason ?? "BudgetExceeded" };
      const key = delivery ?? attempt,
        span = observe?.("generation.site.solve");
      let reason: GenerationUnresolved["reason"] | undefined;
      try {
        const seed = parseInt(
          (
            await deriveSeedDigest(ticket.ir.effectiveSeed, {
              feature: siteFrame,
              providerVersion: pin.version,
              purpose: "land-and-placement",
              candidate: "0",
            })
          ).slice(0, 8),
          16,
        );
        let pending = prepared.reason;
        for (const [index, plan] of prepared.choices.entries()) {
          const check = async (rows: readonly Offer[]): Promise<ProviderTrial<Trial>> => {
            spent.set(key, (spent.get(key) ?? 0) + 1);
            try {
              const matched: RuleSupport[] | undefined = options.inspect ? [] : undefined;
              const request = plan.request(rows, seed, matched);
              const result = await operation(request, signal);
              signal.throwIfAborted();
              if (result.kind === "Unresolved")
                return { kind: "Unresolved", reason: result.reason };
              const layout = freezeData(result.plan);
              if (!verifySite(request, layout))
                return { kind: "Unresolved", reason: "RejectedAssignment" };
              const value = await prepareBatch(
                plan.ground,
                { request, plan: layout, edges: plan.edges, decisions: plan.decisions },
                ticket.intent.hash,
              );
              // Inspection belongs to this trial, outside the recipe and its content address.
              return {
                kind: "Witness",
                value: matched ? { ...value, branch: { expanded: plan.expanded, matched } } : value,
              };
            } catch (error) {
              if (error instanceof ProjectionFault)
                return { kind: "Unresolved", reason: error.reason };
              throw error;
            }
          };
          const selected = await searchProviderAlternatives(
            plan.domains,
            Math.ceil((32 - (spent.get(key) ?? 0)) / (prepared.choices.length - index)),
            signal,
            check,
            "spread",
          );
          if (selected.kind === "Unresolved") {
            pending = stronger(pending, selected.reason);
            continue;
          }
          trials.set(attempt, selected.value);
          return { kind: "Candidate", proposal: selected.value.proposal };
        }
        reason = pending ?? "SearchExhausted";
        return { kind: "Unresolved", reason };
      } finally {
        span?.finish(signal.aborted ? "cancelled" : reason ? "error" : "ok", reason ?? "Measured", {
          "scenurgy.site.roles": trials.get(attempt)?.request.items.length ?? 0,
          "scenurgy.site.inventories": prepared.choices.length,
          "scenurgy.site.trials": spent.get(key) ?? 0,
        });
      }
    },
    verify: ({ before, after, proposal, resultingCatalog }, { attempt, snapshot, signal }) => {
      const trial = trials.get(attempt);
      signal.throwIfAborted();
      return Promise.resolve(
        !!trial &&
          snapshot.view === before &&
          resultingCatalog === metadata.lock &&
          canonicalJson(trial.proposal) === canonicalJson(proposal) &&
          checkSiteDecisions(metadata, trial.request, trial.decisions, trial.edges) &&
          matches(after, trial),
      );
    },
    committed(_outcome, { attempt }) {
      const winner = trials.get(attempt);
      if (!winner?.branch || !options.inspect) return;
      return Promise.resolve(inspectSite(winner, winner.assets, winner.branch)).then(
        options.inspect,
      );
    },
  };
  return new GenerationCoordinator(protocol, journal, execution, options);
}
