import { author, canonicalJson, parseDurableId, parseSymbol } from "@scenurgy/contracts";
import type { GenerationDraft, GenerationIR, GenerationAuthority } from "@scenurgy/contracts";
import { GenerationCoordinator } from "@scenurgy/generation";
import type { GenerationExecution, GenerationCoordinatorOptions } from "@scenurgy/generation";
import { known, unknown, LogicalSession } from "@scenurgy/solver";
import type { OperationEvaluator } from "@scenurgy/solver";
import { ReliefSampler } from "@scenurgy/nature-pack";
import { columnConflict, surveyColumns, WorldProtocol } from "@scenurgy/world";
import type { WorldJournal, WorldHead, Attempt } from "@scenurgy/world";
import {
  installedTerrain,
  reliefPredicate,
  terrainDesign,
  terrainFrame,
  terrainOwner,
  terrainRecipe,
} from "./terrain-design";
import {
  measureEmittedRelief,
  reliefCells,
  surveyReferenceRelief,
} from "./terrain-relief-specialist";
import type { ReliefRange, TerrainSurvey } from "./terrain-relief-specialist";

const bounds = { frame: terrainFrame, min: [-64, -24, 0], max: [128, 24, 64] } as const;
const context = {
  setting: parseSymbol("nature:uplands", ""),
  continuity: parseDurableId("terrain:continuity", ""),
};
const type = parseSymbol("nature:Terrain", "");
/** @param head - Host-owned candidate address. @returns The shared preview and execution authority. */
export function terrainInputAuthority(
  head: Pick<WorldHead, "world" | "timeline" | "seed" | "catalog">,
): GenerationAuthority {
  return {
    world: head.world,
    timeline: head.timeline,
    seed: head.seed,
    catalogId: head.catalog,
    context,
    scope: bounds,
    allowPartial: false,
  };
}

export interface TerrainGenerationOptions {
  /** At most three fixed-size cells are surveyed; smaller grants refuse before any provider call. */
  readonly maxSurveyCells?: number;
  /** Node budget for the actual LogicalSession. Failure never publishes a partial witness. */
  readonly maxSolverNodes?: number;
  /** Optional bounded scheduler adapter. The default runs the small data-only port in process. */
  readonly survey?: TerrainSurvey;
  readonly trace?: GenerationCoordinatorOptions["trace"];
  readonly observe?: GenerationCoordinatorOptions["observe"];
  /** Runs only after publication of the independently checked reference triangulation. */
  readonly onRelief?: (proof: ConfirmedRelief) => void;
}
/** Exact reference-mesh extrema and the hard thresholds verified for this command. */
export interface ConfirmedRelief extends ReliefRange {
  readonly minima: readonly { readonly constraint: string; readonly minimumM: number }[];
}
/** @param head - Real World/timeline/catalog; no director field can grant access to a different one.
 * @param minimumRelief - Inclusive reference relief, either metres or an explicit length quantity. The default 0.001m
 * requires non-flat land without prescribing a particular seed, feature arrangement or amplitude.
 * @returns Ordinary public wire data; GUI, authored TS, and director JSON share exactly one gateway. */
export function terrainGenerationDraft(
  head: WorldHead,
  minimumRelief: number | { readonly value: number; readonly unit: string } = 0.001,
): GenerationDraft {
  return {
    schemaVersion: 1,
    op: "World.Generate",
    commandId: "terrain:admit",
    world: head.world,
    timeline: head.timeline,
    catalog: head.catalog,
    context,
    scope: { ...bounds, unit: "m" },
    commit: { extent: "declaredRoles", evidence: "staticGeometry", allowPartial: false },
    entities: [{ id: "region", type, design: terrainDesign, reuse: "new" }],
    constraints: [
      author.require(
        "relief",
        reliefPredicate,
        author.ref("region"),
        typeof minimumRelief === "number" ? { value: minimumRelief, unit: "m" } : minimumRelief,
      ),
    ],
  };
}

/** Reserve this execution for an actual static witness under exactly the declared roles.
 * Use an open string boundary here so extending the generic IR in the future cannot silently
 * make this specialist capable of proving a stronger timing, evidence or extent contract. */
function verifiesCommit(commit: { readonly extent: string; readonly evidence: string }): boolean {
  return commit.extent === "declaredRoles" && commit.evidence === "staticGeometry";
}
/** Interpret only the registered, measured hard-predicate form, after admission has normalized aliases,
 * units and scope. Never drop an extra operation, soft preference or declared future obligation. */
function requirements(ir: GenerationIR): ConfirmedRelief["minima"] | undefined {
  const role = ir.entities[0];
  if (
    !role ||
    ir.entities.length !== 1 ||
    role.type !== type ||
    role.subject !== undefined ||
    (role.design !== undefined && role.design !== terrainDesign) ||
    canonicalJson(ir.scope) !== canonicalJson(bounds) ||
    Object.keys(ir.shapes).length ||
    ir.rules.length ||
    ir.overrides.length ||
    !verifiesCommit(ir.commit) ||
    ir.commit.allowPartial ||
    ir.commit.groups?.length
  )
    return undefined;
  const minima: { constraint: string; minimumM: number }[] = [];
  for (const c of ir.constraints) {
    const t = c.expression;
    if (c.strength !== "hard" || t.kind !== "call" || t.op !== reliefPredicate) return undefined;
    const [target, n] = t.args;
    if (
      target?.kind !== "role" ||
      target.ref !== role.id ||
      target.path.length ||
      n?.kind !== "quantity" ||
      n.value.unit !== "m" ||
      n.value.value < 0
    )
      return undefined;
    minima.push({ constraint: c.id, minimumM: n.value.value });
  }
  return minima;
}
/** @param range - Attempt-local measured specialist output in metres.
 * @returns Trusted evaluator for the one catalog signature. Unknowns are never coerced to zero. */
function reliefOperation(range: ReliefRange): OperationEvaluator {
  return ([owner, minimum]) => {
    if (
      owner?.kind !== "known" ||
      owner.value !== terrainOwner ||
      minimum?.kind !== "known" ||
      typeof minimum.value !== "object" ||
      !("value" in minimum.value) ||
      !("unit" in minimum.value) ||
      minimum.value.unit !== "m"
    )
      return unknown("ReliefEvidenceMissing");
    return known(range.highM - range.lowM >= minimum.value.value);
  };
}

/** @param journal - Authoritative writer for the already installed catalog lock.
 * @param options - Host-owned diagnostic, work and sampling ports; never read from director data.
 * @returns A coordinator dispatching original JSON or typed data. The bounded upland design
 * can be established in a free column or independently remeasured at an already committed owner. */
export async function terrainGeneration(
  journal: WorldJournal,
  options: TerrainGenerationOptions = {},
): Promise<GenerationCoordinator> {
  const { metadata, catalog } = await installedTerrain(),
    head = journal.head();
  if (head.catalog !== catalog) throw new Error("Installed terrain generation catalog unavailable");
  const authority = terrainInputAuthority(head);
  const protocol = new WorldProtocol(journal, metadata, {
    generation: authority,
    read: {
      world: head.world,
      timeline: head.timeline,
      ...context,
      entities: [terrainOwner],
      relations: [],
      subjects: [],
    },
    canGenerate: true,
  });
  const maxCells = options.maxSurveyCells ?? 3,
    maxNodes = options.maxSolverNodes ?? 32;
  if (
    !Number.isSafeInteger(maxCells) ||
    maxCells < 0 ||
    !Number.isSafeInteger(maxNodes) ||
    maxNodes < 0
  )
    throw new RangeError("Invalid terrain generation work cap");
  const survey = options.survey ?? surveyReferenceRelief;
  const records = new WeakMap<
    Attempt,
    { readonly sampler: ReliefSampler; readonly prediction: ReliefRange }
  >();
  const execution: GenerationExecution = {
    specialist: "nature:elevation",
    authorize: ({ ir }, snapshot) => ({
      world: head.world,
      timeline: head.timeline,
      continuity: context.continuity,
      genesisTypes:
        !snapshot.view.entity(terrainOwner) &&
        ir.entities[0]?.reuse !== "existing-only" &&
        !ir.entities[0]?.worldRef
          ? [type]
          : [],
      roles:
        ir.entities.length === 1 && ir.entities[0]?.type === type
          ? ir.entities.map((role) => role.id)
          : [],
      subjectGenesis: [],
      destroyIds: [],
    }),
    solve: async ({ ticket, attempt, snapshot, signal, observe }) => {
      const ir = ticket.ir,
        role = ir.entities[0],
        minima = requirements(ir);
      if (!role || !minima) return { kind: "Unresolved", reason: "Unsupported" };
      const cells = reliefCells();
      if (cells.length > maxCells || maxNodes === 0 || minima.length > 16)
        return { kind: "Unresolved", reason: "BudgetExceeded" };
      const retained = snapshot.view.entity(terrainOwner);
      const entity = { id: terrainOwner, types: [type], design: terrainDesign };
      if (
        (role.worldRef && role.worldRef !== terrainOwner) ||
        (!retained && (role.reuse === "existing-only" || role.worldRef)) ||
        (retained &&
          (role.reuse === "new" ||
            canonicalJson(retained) !== canonicalJson({ ...entity, status: "live" })))
      )
        return { kind: "Unresolved", reason: "RejectedAssignment" };
      if (!retained) {
        const inventory = surveyColumns(snapshot.view, terrainFrame, 100);
        if (inventory.kind === "BudgetExceeded")
          return { kind: "Unresolved", reason: inventory.kind };
        const footprint = {
          min: [bounds.min[0], bounds.min[2]],
          max: [bounds.max[0], bounds.max[2]],
        } as const;
        if (inventory.columns.some((row) => columnConflict(footprint, row.bounds)))
          return { kind: "Unresolved", reason: "RejectedAssignment" };
      } else {
        // Earlier terrain editions persisted the pinned design on genesis. Require its actual
        // role-bearing publication at this catalog before offering that identity for reuse.
        const origin = journal.birthBatch(terrainOwner);
        if (
          !origin ||
          origin.catalog !== catalog ||
          !Object.values(origin.outcome.bindings).includes(terrainOwner) ||
          !origin.events.some(
            (e) => e.kind === "Entity.Genesis" && canonicalJson(e.entity) === canonicalJson(entity),
          )
        )
          return { kind: "Unresolved", reason: "IncompleteContext" };
      }
      const sampler = await ReliefSampler.prepare(terrainRecipe(snapshot.head.seed));
      let lowM = Infinity,
        highM = -Infinity;
      for (const c of cells) {
        signal.throwIfAborted();
        const part = await survey(sampler, c, signal);
        if (
          !part ||
          !Number.isFinite(part.lowM) ||
          !Number.isFinite(part.highM) ||
          part.lowM > part.highM
        )
          return { kind: "Unresolved", reason: "IncompleteContext" };
        lowM = Math.min(lowM, part.lowM);
        highM = Math.max(highM, part.highM);
      }
      const prediction = { lowM, highM };
      // Logical search binds the request's role and evaluates each admitted hard expression with
      // the finite, granted new offer. This is not direct genesis with a predicate merely logged.
      const session = new LogicalSession(
        ir,
        snapshot.head,
        snapshot.view,
        metadata,
        [
          {
            role: role.id,
            existing: retained ? [terrainOwner] : [],
            existingComplete: true,
            fresh: retained ? [] : [entity],
            freshComplete: true,
          },
        ],
        {
          operations: new Map([[reliefPredicate, reliefOperation(prediction)]]),
          environment: (roles) => ({
            roles,
            shapes: ir.shapes,
            read: () => unknown("UnscopedProperty"),
            members: () => ({ members: [], complete: false }),
          }),
        },
        {
          maxNodes: Math.min(maxNodes, 32),
          maxChecks: 64,
          maxVariables: 1,
          maxValues: 1,
          maxConstraints: 20,
        },
        128,
        observe
          ? { instrumentation: { start: (phase) => observe(phase) ?? { finish: () => {} } } }
          : {},
      );
      const result = session.step(128, signal);
      signal.throwIfAborted();
      if (result.kind === "Refuted") {
        // A faulty or incomplete specialist must not manufacture a proof of impossibility.
        const actual = measureEmittedRelief(sampler, signal);
        return {
          kind: "Unresolved",
          reason:
            actual.lowM === lowM &&
            actual.highM === highM &&
            minima.some((m) => actual.highM - actual.lowM < m.minimumM)
              ? "RejectedAssignment"
              : "IncompleteContext",
        };
      }
      if (result.kind !== "Witness" || result.assignment[role.id] !== terrainOwner)
        return {
          kind: "Unresolved",
          reason:
            result.kind === "Running" ||
            (result.kind === "Unresolved" && result.reasons.some((r) => r.includes("Budget")))
              ? "BudgetExceeded"
              : "IncompleteContext",
        };
      records.set(attempt, { sampler, prediction });
      return {
        kind: "Candidate",
        proposal: {
          events: retained ? [] : [{ kind: "Entity.Genesis", entity }],
          bindings: { [role.id]: terrainOwner },
        },
      };
    },
    verify: (
      { before, after, proposal, resultingCatalog },
      { attempt, ticket, snapshot, signal },
    ) => {
      const record = records.get(attempt),
        role = ticket.ir.entities[0],
        minima = requirements(ticket.ir);
      if (
        !record ||
        !role ||
        !minima ||
        resultingCatalog !== catalog ||
        before !== snapshot.view ||
        after.entity(terrainOwner)?.status !== "live" ||
        after.entity(terrainOwner)?.design !== terrainDesign ||
        after.entity(terrainOwner)?.types[0] !== type ||
        proposal.bindings[role.id] !== terrainOwner ||
        (before.entity(terrainOwner)
          ? after !== before || proposal.events.length !== 0
          : canonicalJson(proposal.events) !==
            canonicalJson([
              {
                kind: "Entity.Genesis",
                entity: { id: terrainOwner, types: [type], design: terrainDesign },
              },
            ]))
      )
        return false;
      // Only the writer's independent verification phase can release this attempt. A mismatching
      // prediction fails publication; replay can reconstruct the same surface from immutable pins.
      const actual = measureEmittedRelief(record.sampler, signal);
      return (
        actual.lowM === record.prediction.lowM &&
        actual.highM === record.prediction.highM &&
        actual.lowM >= bounds.min[1] &&
        actual.highM <= bounds.max[1] &&
        minima.every((m) => actual.highM - actual.lowM >= m.minimumM)
      );
    },
    committed(_outcome, { attempt, ticket }) {
      if (!options.onRelief) return;
      const accepted = records.get(attempt),
        minima = requirements(ticket.ir);
      if (!accepted || !minima) return;
      return Promise.resolve({ ...accepted.prediction, minima }).then(options.onRelief);
    },
  };
  return new GenerationCoordinator(protocol, journal, execution, {
    maxAttempts: 2,
    ...(options.trace && { trace: options.trace }),
    ...(options.observe ? { observe: options.observe } : {}),
  });
}
