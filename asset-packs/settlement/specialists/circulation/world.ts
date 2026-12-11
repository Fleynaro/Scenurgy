import {
  canonicalHash,
  canonicalJson,
  freezeData,
  parseLocalId,
  parseSymbol,
} from "@scenurgy/contracts";
import { hashAssetRecipe } from "@scenurgy/asset-sdk";
import { GenerationCoordinator, sealMeshLayer } from "@scenurgy/generation";
import type {
  GenerationAttemptContext,
  GenerationCoordinatorOptions,
  GenerationUnresolved,
  InstalledLayoutCapability,
} from "@scenurgy/generation";
import { goalAlternativesPlanner, resolveAlternatives } from "@scenurgy/generation/planning";
import { strongerTrialFailure } from "@scenurgy/solver";
import { WorldProtocol } from "@scenurgy/world";
import type {
  AssetBinding,
  Proposal,
  WorldJournal,
  WorldView,
  RelationRecord,
} from "@scenurgy/world";
import { circulationRules, circulationUses, q } from "../../semantics/rules/circulation.rules";
import {
  circulationContext,
  circulationScope,
  installedCirculation,
  type CirculationInstallation,
} from "./catalog";
import {
  owner,
  projectConstruction,
  refusals,
  type Demand,
  type Edge,
  type Offer,
  type Plan,
} from "./demand";
import { placeConstruction, type Placed, type PlacementRecord } from "./placement";
import { surveyConstruction, type ConstructionSurvey, type SurveyObserver } from "./survey";
import { joinPorts } from "./joins";
import { readStored, type StoredPart } from "./record";

const directed = (e: Edge): RelationRecord => ({
  from: owner(e.from),
  relation: e.kind,
  to: owner(e.to),
});
const order = (a: Placed, b: Placed) => (a.offer.role < b.offer.role ? -1 : 1);
const poseRow = (p: Placed): PlacementRecord => ({ role: p.offer.role, x: p.at.x, z: p.at.z });
type Evidence = Awaited<ReturnType<typeof candidate>>;
type Trial = Evidence & {
  readonly plan: Plan;
  readonly rows: readonly Offer[];
  readonly pins: readonly PlacementRecord[];
};

/** @param installation - Current immutable catalog. @param plan - Symbolic demands with
 * only the requested/derived edges. @param placed - Independently measured physical assignment.
 * @param fingerprint - Admitted command hash. @param survey - Current revision's terrain.
 * @returns A detached proposal. Every asset has its own bounds, pose, equipment and witness. */
async function candidate(
  installation: CirculationInstallation,
  plan: Pick<Plan, "edges" | "demands">,
  placed: readonly Placed[],
  fingerprint: string,
  survey: ConstructionSurvey,
) {
  const assets = await Promise.all(
    [...placed].sort(order).map(async (p): Promise<AssetBinding> => {
      const { offer, physical } = p,
        role = offer.role,
        demand = plan.demands.find((d) => d.role === role);
      if (!demand) throw Error("Missing role demand");
      const geometry = await canonicalHash({
        terrain: survey.grid.sourceDigest,
        material: physical.mesh ? await sealMeshLayer(physical.mesh) : physical.parcel,
      });
      const construction: StoredPart = {
        demand,
        at: poseRow(p),
        size: offer.size,
        outgoing: plan.edges.filter((e) => e.from === role),
        geometry,
      };
      const raw = {
        provider: parseSymbol(offer.provider, ""),
        outputType: parseSymbol(offer.type, ""),
        catalog: installation.metadata.lock,
        packageDigest: offer.packageDigest,
        recipeVersion: 1,
        dependencyFingerprint: fingerprint,
        construction,
      };
      return {
        schemaVersion: 1,
        owner: owner(role),
        frame: physical.frame,
        pose: {
          position: [p.at.x / 1000, physical.floor / 1000, p.at.z / 1000],
          rotation: [0, 0, 0, 1],
        },
        recipe: { ...raw, digest: await hashAssetRecipe(raw) },
      };
    }),
  );
  const edges = plan.edges.map(directed);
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
      ...edges.map((edge) => ({ kind: "Relation.Add" as const, edge })),
      ...assets.map((binding) => ({ kind: "Asset.Bind" as const, binding })),
    ],
    bindings: Object.fromEntries(placed.map((p) => [p.offer.role, owner(p.offer.role)])),
  };
  return freezeData({ proposal, assets, edges });
}
function matches(view: WorldView, evidence: Evidence): boolean {
  const edges = new Set(evidence.edges.map((e) => canonicalJson(e)));
  for (const asset of evidence.assets) {
    const entity = view.entity(asset.owner),
      actual = view.asset(asset.owner);
    if (
      !actual ||
      !entity ||
      entity.status !== "live" ||
      entity.design !== asset.recipe.provider + ".design" ||
      entity.types.length !== 1 ||
      entity.types[0] !== asset.recipe.outputType ||
      canonicalJson(actual) !== canonicalJson(asset)
    )
      return false;
    for (const op of Object.keys(joinPorts))
      for (const edge of view.relations(asset.owner, op, "out", undefined, 13))
        if (!edges.delete(canonicalJson(edge))) return false;
  }
  return !edges.size;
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
  if (head.catalog !== metadata.lock) throw Error("Unavailable circulation edition");
  const protocol = new WorldProtocol(journal, metadata, {
    canGenerate: true,
    generation: {
      world: head.world,
      timeline: head.timeline,
      seed: head.seed,
      catalogId: metadata.lock,
      context: circulationContext,
      scope: circulationScope,
      allowPartial: false,
    },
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
  const exec = resolveAlternatives<Offer, Plan, ConstructionSurvey, Trial>({
    specialist: "settlement:circulation",
    maxTrials: options.maxTrials ?? 32,
    operation: () => "generation.circulation.solve",
    metrics: (_b, choices, trials, proof) => ({
      "scenurgy.circulation.roles": proof?.rows.length ?? 0,
      "scenurgy.circulation.closures": choices.length,
      "scenurgy.circulation.trials": trials,
    }),
    expand(ticket, _snapshot, delivery) {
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
        else branches.push(plan);
      }
      return { branches, reason };
    },
    grant(plan) {
      const offers = plan?.domains.flat() ?? [];
      return {
        world: head.world,
        timeline: head.timeline,
        continuity: circulationContext.continuity,
        roles: plan?.demands.map((d) => d.role) ?? [],
        genesisTypes: [...new Set(offers.map((o) => o.type))],
        destroyIds: [],
        subjectGenesis: [],
        relationWrites: plan?.edges.map(directed) ?? [],
        assetBindings: offers.map((o) => ({
          owner: owner(o.role),
          frame: circulationScope.frame,
          provider: o.provider,
          packageDigest: o.packageDigest,
        })),
      };
    },
    async begin({ snapshot, signal, delivery, attempt, observe }) {
      if (snapshot.head.revision !== 0 || snapshot.head.parent)
        return refusals("IncompleteContext");
      if ((spent.get(delivery ?? attempt) ?? 0) >= allowance) return refusals("BudgetExceeded");
      const survey = await surveyConstruction(snapshot.head.seed, signal, tracing(observe));
      return survey ? { kind: "Witness", value: survey } : refusals("IncompleteContext");
    },
    async evaluate({ signal, delivery, attempt, ticket, observe }, plan, rows, survey) {
      const key = delivery ?? attempt,
        used = spent.get(key) ?? 0;
      const result = placeConstruction(
        plan,
        rows,
        survey,
        signal,
        Math.min(1024, allowance - used),
        tracing(observe),
      );
      spent.set(key, used + result.attempts);
      if (result.kind !== "Proposed") return refusals(result.reason);
      const evidence = await candidate(
        installation,
        plan,
        result.value,
        ticket.intent.hash,
        survey,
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
      const survey = await surveyConstruction(snapshot.head.seed, signal, tracing(observe));
      if (!survey) return false;
      const actual = placeConstruction(
        proof.plan,
        proof.rows,
        survey,
        signal,
        12,
        tracing(observe),
        proof.pins,
      );
      if (actual.kind !== "Proposed") return false;
      const fresh = await candidate(
        installation,
        proof.plan,
        actual.value,
        ticket.intent.hash,
        survey,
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

/** Recover solely from one successful receipt's pinned providers, constraints and measured poses.
 * Damaged streams, swapped roles, missing joins or a rewritten pose cannot borrow an old proof.
 * @param journal - Recovered journal. @param signal - Cancellation. @param kit - Exact linkage. */
export async function restoreCirculation(
  journal: WorldJournal,
  signal: AbortSignal,
  kit?: CirculationInstallation,
) {
  const installation = kit ?? (await installedCirculation()),
    { view, head } = journal.snapshot();
  const receipts = journal.commandReceipts(undefined, 2),
    receipt = receipts[0];
  if (
    head.catalog !== installation.metadata.lock ||
    receipt?.kind !== "Committed" ||
    receipts.length !== 1
  )
    return;
  const bindings = Object.entries(receipt.outcome.bindings);
  if (!bindings.length || bindings.length > 12) return;
  const rows: Offer[] = [],
    fixed: PlacementRecord[] = [],
    edges: Edge[] = [],
    demands: Demand[] = [];
  for (const [role, id] of bindings) {
    const binding = view.asset(id),
      link = installation.links.find((p) => p.id === binding?.recipe.provider);
    if (
      !binding ||
      !link ||
      id !== owner(role) ||
      binding.recipe.outputType !== link.type ||
      binding.recipe.dependencyFingerprint !== receipt.outcome.hash
    )
      return;
    const data = readStored(binding.recipe.construction, role);
    if (
      !data ||
      (["length", "width"] as const).some(
        (k) => data.size[k] !== link.size[k] && !link.parameters?.includes(k),
      )
    )
      return;
    rows.push({
      role: parseLocalId(role, ""),
      provider: parseSymbol(link.id, ""),
      type: parseSymbol(link.type, ""),
      cost: link.cost,
      link,
      packageDigest: installation.pin.digest,
      size: data.size,
    });
    demands.push(data.demand);
    fixed.push(data.at);
    edges.push(...data.outgoing);
  }
  const survey = await surveyConstruction(head.seed, signal);
  if (!survey) return;
  const physical = placeConstruction(
    { edges, demands },
    rows,
    survey,
    signal,
    12,
    undefined,
    fixed,
  );
  if (physical.kind !== "Proposed") return;
  const evidence = await candidate(
    installation,
    { edges, demands },
    physical.value,
    receipt.outcome.hash,
    survey,
  );
  if (!matches(view, evidence)) return;
  return {
    parts: physical.value,
    terrain: survey.access.tile,
    water: survey.access.waters.map((w) => w.mesh),
    edges,
    revision: head.revision,
  };
}
