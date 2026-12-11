import { canonicalJson } from "@scenurgy/contracts";
import { GenerationCoordinator } from "@scenurgy/generation";
import type { GenerationCoordinatorOptions, GenerationExecution } from "@scenurgy/generation";
import { LogicalSession, unknown } from "@scenurgy/solver";
import { WorldProtocol } from "@scenurgy/world";
import type {
  Attempt,
  EntityRecord,
  PlanarReservation,
  Proposal,
  WorldEvent,
  WorldHead,
  WorldJournal,
  WorldView,
} from "@scenurgy/world";
import {
  hallAnchor,
  hallBounds,
  hallContext,
  hallDefinitions,
  hallEdges,
  hallFootprint,
  hallIds,
  hallRoles,
  installedHall,
} from "./design";
import type { HallRole } from "./design";
import { captureHallMeasurements, hallOperations, readHallRequirements } from "./requirements";
import type { HallMeasurements, HallRequirements } from "./requirements";
import { constructHall, surveyHall } from "./specialist";
import type { HallObserver, HallSurvey } from "./specialist";

export { hallDraft, hallIds, hallOps, installedHall } from "./design";
export type { HallDraftOptions } from "./design";
export { surveyHall } from "./specialist";
export type { HallMeasurements, HallSurvey };

export interface HallGenerationOptions {
  /** Compact optional worker port. The exact result cannot authorize any durable mutation. */
  readonly survey?: HallSurvey;
  /** Finite search cap for this fixture; exhaustion never counts as impossibility. */
  readonly maxSolverNodes?: number;
  /** Parent OpenTelemetry factory propagated through specialist and solver operations. */
  readonly observe?: GenerationCoordinatorOptions["observe"];
}

const noOp = { finish: () => {} };
const unresolved = (
  reason: "Unsupported" | "IncompleteContext" | "BudgetExceeded" | "RejectedAssignment",
) => ({ kind: "Unresolved" as const, reason });

/** @param key - Catalog offer, not a caller-supplied local ID.
 * @returns Durable uncommitted genesis declaration. */
const entity = (key: HallRole): Omit<EntityRecord, "status"> => ({
  id: hallIds[key],
  types: [hallDefinitions[key].type],
  design: hallDefinitions[key].design,
});

/** @param head - Commit predecessor or independently recovered lock.
 * @param witness - Digest of the detached, freshly measured compound geometry.
 * @param revision - Exact revision whose publication verified this reservation.
 * @returns One exclusion reservation protecting both the building and its exterior apron. */
function claim(
  head: Pick<WorldHead, "catalog">,
  witness: string,
  revision: number,
): PlanarReservation {
  return {
    id: hallIds.claim,
    owner: hallIds.hall,
    obligation: hallIds.obligation,
    frame: hallAnchor.frame,
    bounds: hallFootprint,
    witness,
    verifiedRevision: revision,
    catalog: head.catalog,
  };
}

/** @param head - Predecessor whose exact revision and authority the coordinator must hold.
 * @param req - Caller role names after normalized admission.
 * @param witness - Candidate compound proof, rechecked independently at F11.
 * @returns The complete single journal delta, not events staged one role at a time. */
function proposal(head: WorldHead, req: HallRequirements, witness: string): Proposal {
  const events: WorldEvent[] = hallRoles.map((k) => ({
    kind: "Entity.Genesis",
    entity: entity(k),
  }));
  for (const edge of hallEdges) events.push({ kind: "Relation.Add", edge });
  events.push({ kind: "Reservation.Claim", reservation: claim(head, witness, head.revision + 1) });
  return { events, bindings: Object.fromEntries(hallRoles.map((k) => [req.roles[k], hallIds[k]])) };
}

/** @param view - Immutable root read, not mutable solver state.
 * @param head - Lock shared by the reservation and geometry providers.
 * @param witness - Exact digest: IDs alone never prove a navigable shell.
 * @param revision - Verification revision recorded in the reservation.
 * @returns Whether the required live entities, written edges and complete reservation are present. */
function projects(
  view: WorldView,
  head: Pick<WorldHead, "catalog">,
  witness: string,
  revision: number,
) {
  const reserved = view.reservation(hallIds.claim);
  if (!reserved || canonicalJson(reserved) !== canonicalJson(claim(head, witness, revision)))
    return false;
  return (
    hallRoles.every((k) => {
      const actual = view.entity(hallIds[k]);
      return (
        actual !== undefined &&
        canonicalJson(actual) === canonicalJson({ ...entity(k), status: "live" })
      );
    }) &&
    hallEdges.every(({ from, relation, to }) =>
      view.relations(from, relation, "out", undefined, 100).some((r) => r.to === to),
    )
  );
}

const exceeds = (req: HallRequirements, m: HallMeasurements) =>
  req.clearWidthM > m.clearWidthM || req.headroomM > m.headroomM;
const measured = (
  geometry: NonNullable<Awaited<ReturnType<typeof constructHall>>>,
): HallMeasurements => ({
  witness: geometry.witness,
  clearWidthM: geometry.route.clearWidthM,
  headroomM: geometry.route.headroomM,
});

/** Open one ordinary public coordinator for the finite reference hall, apron and stair.
 * @param journal - Active authoritative writer, pinned to this edition.
 * @param options - Optional bounded worker and observation ports.
 * @returns A coordinator using shared roles, exact revision fencing, and atomic F11 publication. */
export async function hallGeneration(journal: WorldJournal, options: HallGenerationOptions = {}) {
  const { catalog, metadata } = await installedHall(),
    head = journal.head();
  if (head.catalog !== catalog) throw Error("Installed reference hall catalog unavailable");
  const maxNodes = options.maxSolverNodes ?? 32;
  if (!Number.isSafeInteger(maxNodes) || maxNodes < 0) throw RangeError("Invalid hall solver cap");
  const protocol = new WorldProtocol(journal, metadata, {
    generation: {
      world: head.world,
      timeline: head.timeline,
      seed: head.seed,
      catalogId: catalog,
      context: hallContext,
      scope: hallBounds,
      allowPartial: false,
    },
    read: {
      world: head.world,
      timeline: head.timeline,
      ...hallContext,
      entities: hallRoles.map((k) => hallIds[k]),
      subjects: [],
      relations: hallEdges.map((e) => ({ owner: e.from, relation: e.relation, direction: "out" })),
    },
    canGenerate: true,
  });
  const predicted = new WeakMap<Attempt, HallMeasurements>(),
    survey = options.survey ?? surveyHall;
  const execution: GenerationExecution = {
    authorize: ({ ir }) => ({
      world: head.world,
      timeline: head.timeline,
      continuity: hallContext.continuity,
      genesisTypes: hallRoles.map((k) => hallDefinitions[k].type),
      subjectGenesis: [],
      destroyIds: [],
      roles: ir.entities.length === hallRoles.length ? ir.entities.map((e) => e.id) : [],
      relationWrites: hallEdges,
      planarClaims: [
        {
          owner: hallIds.hall,
          obligation: hallIds.obligation,
          frame: hallAnchor.frame,
          bounds: hallFootprint,
        },
      ],
    }),
    solve: async ({ ticket, attempt, snapshot, signal, observe }) => {
      const ir = ticket.ir;
      if (ir.constraints.length > 16 || maxNodes === 0) return unresolved("BudgetExceeded");
      const req = readHallRequirements(ir);
      if (!req) return unresolved("Unsupported");
      // Our single finite offer is spent once committed. Non-virgin/parent scopes otherwise
      // require a real spatial enumeration capability this edition does not claim to provide.
      if (snapshot.view.entity(hallIds.hall)) return unresolved("RejectedAssignment");
      if (snapshot.head.revision !== 0 || snapshot.head.parent)
        return unresolved("IncompleteContext");
      const scopeObserve: HallObserver | undefined = observe
        ? (p) => observe(p) ?? noOp
        : undefined;
      const facts = captureHallMeasurements(await survey(snapshot.head.seed, signal, scopeObserve));
      signal.throwIfAborted();
      if (!facts) return unresolved("IncompleteContext");
      const solver = new LogicalSession(
        ir,
        snapshot.head,
        snapshot.view,
        metadata,
        hallRoles.map((k) => ({
          role: req.roles[k],
          existing: [],
          existingComplete: true,
          fresh: [entity(k)],
          freshComplete: true,
        })),
        {
          operations: hallOperations(facts),
          environment: (roles) => ({
            roles,
            shapes: ir.shapes,
            read: () => unknown("UnscopedHallProperty"),
            members: () => ({ members: [], complete: false }),
          }),
        },
        {
          maxNodes: Math.min(maxNodes, 32),
          maxChecks: 256,
          maxConstraints: 20,
          maxVariables: 3,
          maxValues: 3,
        },
        512,
        scopeObserve ? { instrumentation: { start: scopeObserve } } : {},
      );
      const answer = solver.step(512, signal);
      signal.throwIfAborted();
      // The only spatial magnitudes available are constructive lower bounds. No negative
      // worker report can refute viability beyond the certified dimensions.
      if (answer.kind !== "Witness")
        return unresolved(
          answer.kind === "Running" ||
            (answer.kind === "Unresolved" && answer.reasons.some((r) => r.includes("Budget")))
            ? "BudgetExceeded"
            : "IncompleteContext",
        );
      if (hallRoles.some((k) => answer.assignment[req.roles[k]] !== hallIds[k]))
        return unresolved("IncompleteContext");
      predicted.set(attempt, facts);
      return { kind: "Candidate", proposal: proposal(snapshot.head, req, facts.witness) };
    },
    verify: async (candidate, { ticket, attempt, snapshot, signal, observe }) => {
      const suspect = predicted.get(attempt),
        req = readHallRequirements(ticket.ir);
      if (
        !suspect ||
        !req ||
        candidate.before !== snapshot.view ||
        candidate.resultingCatalog !== catalog
      )
        return false;
      const trace: HallObserver | undefined = observe ? (p) => observe(p) ?? noOp : undefined;
      const truth = await constructHall(snapshot.head.seed, signal, trace);
      if (
        !truth ||
        exceeds(req, measured(truth)) ||
        canonicalJson(measured(truth)) !== canonicalJson(suspect)
      )
        return false;
      // Rebuild, do not replay the worker's event list: correct geometry for the wrong role,
      // root, relation or witness must fail before the journal's one writer barrier.
      return (
        canonicalJson(candidate.proposal) ===
          canonicalJson(proposal(snapshot.head, req, truth.witness)) &&
        projects(candidate.after, snapshot.head, truth.witness, snapshot.head.revision + 1)
      );
    },
  };
  return new GenerationCoordinator(protocol, journal, execution, {
    maxAttempts: 2,
    ...(options.observe ? { observe: options.observe } : {}),
  });
}

/** @param journal - Recovered immutable read source; never performs another World.Generate.
 * @param signal - Cancels costly reconstruction without replacing the saved proof.
 * @returns Cold render/collision and route evidence for exactly the committed compound, or undefined. */
export async function restoreHall(journal: WorldJournal, signal: AbortSignal) {
  const { head, view } = journal.snapshot(),
    { catalog } = await installedHall();
  signal.throwIfAborted();
  const saved = view.reservation(hallIds.claim);
  if (head.catalog !== catalog || !saved || !projects(view, head, saved.witness, 1))
    return undefined;
  const actual = await constructHall(head.seed, signal);
  return actual && actual.witness === saved.witness
    ? { revision: head.revision, ...actual }
    : undefined;
}
