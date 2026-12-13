import { canonicalJson, freezeData } from "@scenurgy/contracts";
import { GenerationCoordinator } from "@scenurgy/generation";
import type {
  GenerationAttemptContext,
  GenerationCoordinatorOptions,
  GenerationUnresolved,
  InstalledLayoutCapability,
} from "@scenurgy/generation";
import { goalAlternativesPlanner, resolveAlternatives } from "@scenurgy/generation/planning";
import { strongerTrialFailure } from "@scenurgy/solver";
import { WorldProtocol } from "@scenurgy/world";
import type { WorldJournal, WorldView, RelationRecord, Proposal } from "@scenurgy/world";
import { circulationRules, circulationUses, q } from "../../semantics/rules/circulation.rules";
import {
  circulationContext,
  circulationAuthority,
  circulationScope,
  installedCirculation,
  type CirculationInstallation,
} from "./catalog";
import { projectConstruction, refusals, type Edge, type Offer, type Plan } from "./demand";
import { placeConstruction, type Placed, type PlacementRecord } from "./placement";
import { surveyConstruction, type ConstructionSurvey, type SurveyObserver } from "./survey";
import { bindPart, identity, poseRow } from "./binding";
import { displayRole, inspectFrame, measureInventory, type MeasuredInventory } from "./inventory";
import { identityPlans } from "./identities";

function directed(e: Edge, rows: readonly Offer[]): RelationRecord {
  const from = rows.find((p) => p.role === e.from),
    to = rows.find((p) => p.role === e.to);
  if (!from || !to) throw Error("Missing authorized construction endpoint");
  return { from: identity(from), relation: e.kind, to: identity(to) };
}
const exists = (view: WorldView, edge: RelationRecord) =>
  view.relations(edge.from, edge.relation, "out", undefined, 13).some((e) => e.to === edge.to);
type Evidence = Awaited<ReturnType<typeof candidate>>;
type Trial = Evidence & {
  readonly plan: Plan;
  readonly rows: readonly Offer[];
  readonly pins: readonly PlacementRecord[];
};
type Context = { readonly survey: ConstructionSurvey; readonly inventory: MeasuredInventory };
/** Compile the winning joins against durable endpoints. Reused roles contribute bindings only.
 * Existing edges and unchanged geometry never need another genesis or mutable asset write. */
async function candidate(
  kit: CirculationInstallation,
  plan: Plan,
  placed: readonly Placed[],
  fingerprint: string,
  context: Context,
  view: WorldView,
  revision: number,
) {
  const parts = [...placed].sort((a, b) => (a.offer.role < b.offer.role ? -1 : 1));
  const rows = parts.map((p) => p.offer);
  const assets = await Promise.all(
    parts
      .filter((p) => !p.offer.fixed)
      .map(async (p) => {
        const demand = plan.demands.find((d) => d.role === p.offer.role);
        if (!demand) throw Error("Missing construction demand");
        return bindPart(
          kit,
          p,
          demand,
          plan.edges.filter((e) => e.from === p.offer.role),
          fingerprint,
          context.survey,
          2,
          revision + 1,
        );
      }),
  );
  const edges = plan.edges.map((e) => directed(e, rows));
  const proposal: Proposal = {
    events: [
      ...assets.map((b) => ({
        kind: "Entity.Genesis" as const,
        entity: {
          id: b.owner,
          types: [b.recipe.outputType ?? ""],
          design: b.recipe.provider + ".design",
        },
      })),
      ...edges
        .filter((e) => !exists(view, e))
        .map((edge) => ({ kind: "Relation.Add" as const, edge })),
      ...assets.map((binding) => ({ kind: "Asset.Bind" as const, binding })),
    ],
    bindings: Object.fromEntries(rows.map((r) => [r.role, identity(r)])),
  };
  return freezeData({ assets, edges, proposal });
}
/** The writer's projected graph may already contain other legitimate relationships. The entire
 * proposed delta must match independently regenerated events, and each promised binding must exist. */
function matches(view: WorldView, evidence: Evidence) {
  return (
    evidence.edges.every((e) => exists(view, e)) &&
    evidence.assets.every(
      (a) =>
        view.entity(a.owner)?.status === "live" &&
        canonicalJson(view.asset(a.owner)) === canonicalJson(a),
    )
  );
}
async function prepare(
  journal: WorldJournal,
  snapshot: ReturnType<WorldJournal["snapshot"]>,
  kit: CirculationInstallation,
  signal: AbortSignal,
  observe?: SurveyObserver,
) {
  const snapshotRows = inspectFrame(journal, snapshot.view, kit);
  if (snapshotRows.kind === "Unresolved") return snapshotRows;
  const survey = await surveyConstruction(snapshot.head.seed, signal, observe);
  if (!survey) return refusals("IncompleteContext");
  const inventory = await measureInventory(snapshotRows.value, kit, survey, signal, () => {
    // Receipt order is not a materialization dependency; the view and writer are.
    const live = journal.head();
    return (
      live.catalog === snapshot.head.catalog &&
      live.writerEpoch === snapshot.head.writerEpoch &&
      live.revision === snapshot.head.revision &&
      journal.read() === snapshot.view
    );
  });
  return inventory
    ? { kind: "Witness" as const, value: { survey, inventory } }
    : refusals("IncompleteContext");
}
const tracing = (observe?: GenerationAttemptContext["observe"]): SurveyObserver | undefined =>
  observe ? (name) => observe(name) ?? { finish: () => {} } : undefined;

/** @param journal - Authoritative writer. @param options - Cumulative delivery budgets and traces.
 * @param kit - Trusted installation. @returns One standard admission, planning and F11 handler. */
export async function circulationGeneration(
  journal: WorldJournal,
  options: GenerationCoordinatorOptions & {
    readonly maxTrials?: number;
    readonly maxPlacements?: number;
  } = {},
  kit?: CirculationInstallation,
) {
  const installation = kit ?? (await installedCirculation()),
    head = journal.head(),
    metadata = installation.metadata;
  const protocol = new WorldProtocol(journal, metadata, {
    canGenerate: true,
    generation: circulationAuthority(head, installation),
    read: {
      world: head.world,
      timeline: head.timeline,
      ...circulationContext,
      entities: [],
      subjects: [],
      relations: [],
    },
  });
  const logical = goalAlternativesPlanner(
    metadata,
    circulationRules.map((r) => r.constructive),
    12,
    20000,
    {
      requiredInterfaces: new Map(circulationUses.map((u) => [q(u.use), q(u.type)])),
      coverDeclaredInterfaces: true,
    },
  );
  const allowance = options.maxPlacements ?? 4096,
    spent = new WeakMap<object, number>();
  if (!Number.isSafeInteger(allowance) || allowance < 0 || allowance > 32768)
    throw RangeError("Invalid construction placement limit");
  const exec = resolveAlternatives<Offer, Plan, Context, Trial>({
    specialist: "settlement:circulation",
    maxTrials: options.maxTrials ?? 32,
    operation: () => "generation.circulation.solve",
    metrics: (_b, choices, trials, proof) => ({
      "scenurgy.circulation.roles": proof?.rows.length ?? 0,
      "scenurgy.circulation.closures": choices.length,
      "scenurgy.circulation.trials": trials,
    }),
    expand(ticket, snapshot, delivery) {
      const frame = inspectFrame(journal, snapshot.view, installation);
      if (frame.kind === "Unresolved") return { branches: [], reason: frame.reason };
      const work = { remaining: 4096 };
      const result = logical(
          ticket.ir,
          delivery,
          installation.links.map((p) => p.type),
          16,
        ),
        branches: Plan[] = [];
      let reason: GenerationUnresolved["reason"] | undefined = result.reason;
      for (const e of result.alternatives) {
        const plan = projectConstruction(e.ir, installation);
        if ("kind" in plan)
          reason = strongerTrialFailure(reason ?? "RejectedAssignment", plan.reason);
        else {
          if (plan.offerGap)
            reason = strongerTrialFailure(reason ?? "RejectedAssignment", plan.offerGap);
          const before = branches.length;
          for (const candidate of identityPlans(plan, e.ir, snapshot.view, frame.value, work)) {
            if (branches.length === 32) {
              reason = "BudgetExceeded";
              break;
            }
            branches.push(candidate);
          }
          if (before === branches.length && !reason) reason = "RejectedAssignment";
          if (work.remaining < 0) {
            reason = "BudgetExceeded";
            break;
          }
        }
      }
      return { branches, reason };
    },
    grant(plan) {
      const all = plan?.domains.flat() ?? [],
        offers = all.filter((row) => !row.fixed);
      return {
        world: head.world,
        timeline: head.timeline,
        continuity: circulationContext.continuity,
        roles: plan?.demands.map((d) => d.role) ?? [],
        genesisTypes: [...new Set(offers.map((o) => o.type))],
        destroyIds: [],
        subjectGenesis: [],
        relationWrites: plan?.edges.map((e) => directed(e, all)) ?? [],
        assetBindings: offers.map((o) => ({
          owner: identity(o),
          frame: circulationScope.frame,
          provider: o.provider,
          packageDigest: o.packageDigest,
        })),
      };
    },
    async begin({ snapshot, signal, delivery, attempt, observe }) {
      if ((spent.get(delivery ?? attempt) ?? 0) >= allowance) return refusals("BudgetExceeded");
      return prepare(journal, snapshot, installation, signal, tracing(observe));
    },
    async evaluate({ signal, delivery, attempt, ticket, observe, snapshot }, plan, rows, context) {
      const key = delivery ?? attempt,
        used = spent.get(key) ?? 0;
      const result = placeConstruction(
        plan,
        rows,
        context.survey,
        signal,
        Math.min(1024, allowance - used),
        tracing(observe),
        undefined,
        context.inventory,
      );
      spent.set(key, used + result.attempts);
      if (result.kind !== "Proposed") return refusals(result.reason);
      const evidence = await candidate(
        installation,
        plan,
        result.value,
        ticket.intent.hash,
        context,
        snapshot.view,
        snapshot.head.revision,
      );
      return {
        kind: "Witness",
        value: {
          ...evidence,
          plan,
          rows,
          pins: result.value.map(poseRow),
          workflow: { placements: result.attempts, backtracks: result.backtracks },
        },
      };
    },
    async verify(checked, { snapshot, signal, ticket, observe }, proof) {
      if (checked.before !== snapshot.view || checked.resultingCatalog !== metadata.lock)
        return false;
      const measured = await prepare(journal, snapshot, installation, signal, tracing(observe));
      if (measured.kind !== "Witness") return false;
      const context = measured.value;
      const actual = placeConstruction(
        proof.plan,
        proof.rows,
        context.survey,
        signal,
        12,
        tracing(observe),
        proof.pins,
        context.inventory,
      );
      if (actual.kind !== "Proposed") return false;
      const fresh = await candidate(
        installation,
        proof.plan,
        actual.value,
        ticket.intent.hash,
        context,
        snapshot.view,
        snapshot.head.revision,
      );
      return (
        canonicalJson(fresh.proposal) === canonicalJson(checked.proposal) &&
        matches(checked.after, fresh)
      );
    },
  });
  return new GenerationCoordinator(protocol, journal, exec, options);
}
export const circulationCapability = (kit: CirculationInstallation): InstalledLayoutCapability => ({
  catalog: kit.metadata.lock,
  open: (journal, options) => circulationGeneration(journal, options, kit),
});

/** Recover the live construction and joins across the complete bounded frame. Command-local
 * names can recur at later revisions. A camera receives a unique key for each surviving owner.
 * Terrain, streams and committed capacities come from independent physical readback. */
export async function restoreCirculation(
  journal: WorldJournal,
  signal: AbortSignal,
  kit?: CirculationInstallation,
) {
  const installation = kit ?? (await installedCirculation()),
    snapshot = journal.snapshot();
  if (snapshot.head.catalog !== installation.metadata.lock) return;
  const evidence = await prepare(journal, snapshot, installation, signal);
  if (
    evidence.kind !== "Witness" ||
    journal.head() !== snapshot.head ||
    !evidence.value.inventory.parts.length
  )
    return;
  const { survey, inventory } = evidence.value;
  return {
    parts: inventory.parts.map((p) => ({
      ...p,
      offer: { ...p.offer, role: displayRole(identity(p.offer)) },
    })),
    ...(inventory.transfers.length && { transfers: inventory.transfers }),
    terrain: survey.access.tile,
    water: survey.access.waters.map((w) => w.mesh),
    edges: inventory.edges.map((e) => ({
      from: displayRole(e.from),
      kind: e.relation,
      to: displayRole(e.to),
    })),
    revision: snapshot.head.revision,
  };
}
