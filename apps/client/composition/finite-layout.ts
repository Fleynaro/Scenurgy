import { canonicalJson } from "@scenurgy/contracts";
import type {
  Catalog,
  GenerationAuthority,
  GenerationIR,
  LocalId,
  WorldSeed,
} from "@scenurgy/contracts";
import { buildFiniteLayoutProposal, GenerationCoordinator } from "@scenurgy/generation";
import type { GenerationCoordinatorOptions, GenerationExecution } from "@scenurgy/generation";
import { LogicalSession, unknown } from "@scenurgy/solver";
import type { OperationEvaluator } from "@scenurgy/solver";
import type { OperationObservation } from "@scenurgy/telemetry";
import { WorldProtocol } from "@scenurgy/world";
import type {
  Attempt,
  EntityRecord,
  PlanarReservation,
  RelationRecord,
  WorldHead,
  WorldJournal,
  WorldView,
} from "@scenurgy/world";

export type LayoutObserver = (phase: string) => Pick<OperationObservation, "finish">;
export type LayoutSurvey<Facts> = (
  seed: WorldSeed,
  signal: AbortSignal,
  observe?: LayoutObserver,
) => Promise<Facts | undefined>;
export interface FiniteLayoutOptions<Facts> {
  readonly survey?: LayoutSurvey<Facts>;
  readonly maxSolverNodes?: number;
  readonly observe?: GenerationCoordinatorOptions["observe"];
}
type EntityOffer = Omit<EntityRecord, "status">;
type Reservation = Pick<PlanarReservation, "id" | "owner" | "obligation" | "frame" | "bounds">;
type Manifest = { readonly catalog: string; readonly metadata: Catalog };
type Witness = { readonly witness: string };
type Roles<Key extends string> = { readonly roles: Readonly<Record<Key, LocalId>> };

/** A trusted finite assembly recipe. Callers supply semantics and independent specialist proofs;
 * the coordinator owns authority, role solving, freshness, publication and cold readback.
 * This port intentionally does not pick a recipe for arbitrary input or admit occupied worlds. */
export interface FiniteLayout<
  Key extends string,
  Req extends Roles<Key>,
  Facts extends Witness,
  Built extends Witness,
> {
  readonly install: () => Promise<Manifest>;
  readonly context: GenerationAuthority["context"];
  readonly scope: GenerationAuthority["scope"];
  readonly keys: readonly Key[];
  readonly offers: Readonly<Record<Key, EntityOffer>>;
  /** Type-compatible alternatives; the declared relations still determine the exact durable offer. */
  readonly compatibleOffers?: (role: Key) => readonly EntityOffer[];
  readonly relations: readonly RelationRecord[];
  readonly reservation: Reservation;
  readonly maxNodes: number;
  readonly maxValues: number;
  readonly read: (ir: GenerationIR) => Req | undefined;
  readonly capture: (value: unknown) => Facts | undefined;
  readonly operations: (facts: Facts) => ReadonlyMap<string, OperationEvaluator>;
  readonly survey: LayoutSurvey<Facts>;
  readonly construct: LayoutSurvey<Built>;
  readonly measure: (actual: Built) => Facts;
  readonly meets: (req: Req, facts: Facts) => boolean;
}
const noOp = { finish: () => {} };
const unresolved = (
  reason: "Unsupported" | "IncompleteContext" | "BudgetExceeded" | "RejectedAssignment",
) => ({ kind: "Unresolved" as const, reason });

/** The historical claim is content-pinned and records the exact revision whose provider rechecked it. */
function makeClaim(
  reservation: Reservation,
  head: Pick<WorldHead, "catalog">,
  witness: string,
  revision: number,
): PlanarReservation {
  return { ...reservation, witness, verifiedRevision: revision, catalog: head.catalog };
}

/** @param profile - The host-owned authorized topology.
 * @param view - An immutable World projection, either the prepared or recovered view.
 * @param head - World metadata carrying the catalog lock.
 * @param hash - Evidence independently produced by the installed recipe.
 * @param revision - Exact publication revision recorded in the reservation.
 * @returns True only for the complete accepted typed topology and claim. */
function projects<
  Key extends string,
  Req extends Roles<Key>,
  Facts extends Witness,
  Built extends Witness,
>(
  profile: FiniteLayout<Key, Req, Facts, Built>,
  view: WorldView,
  head: Pick<WorldHead, "catalog">,
  hash: string,
  revision: number,
): boolean {
  const saved = view.reservation(profile.reservation.id);
  if (
    !saved ||
    canonicalJson(saved) !== canonicalJson(makeClaim(profile.reservation, head, hash, revision))
  )
    return false;
  return (
    profile.keys.every((k) => {
      const offer = profile.offers[k],
        actual = view.entity(offer.id);
      return (
        actual !== undefined &&
        canonicalJson(actual) === canonicalJson({ ...offer, status: "live" })
      );
    }) &&
    profile.relations.every((e) =>
      view.relations(e.from, e.relation, "out", undefined, 100).some((x) => x.to === e.to),
    )
  );
}

/** Start the ordinary GenerationCoordinator with the supplied finite recipe. No branch in this
 * host knows a house, river, staircase, or any other domain type.
 * @param journal - Authoritative writer scoped to the selected installed edition.
 * @param profile - Trusted provider vocabulary, deterministic domains and verify/rebuild ports.
 * @param options - Explicit caps and optional advisory worker port.
 * @returns A coordinator capable of one complete F11 publication, never partial genesis. */
export async function openFiniteLayout<
  Key extends string,
  Req extends Roles<Key>,
  Facts extends Witness,
  Built extends Witness,
>(
  journal: WorldJournal,
  profile: FiniteLayout<Key, Req, Facts, Built>,
  options: FiniteLayoutOptions<Facts> = {},
) {
  const { catalog, metadata } = await profile.install(),
    head = journal.head();
  if (head.catalog !== catalog) throw Error("Installed finite layout catalog unavailable");
  const max = options.maxSolverNodes ?? profile.maxNodes;
  if (!Number.isSafeInteger(max) || max < 0) throw RangeError("Invalid finite layout solver cap");
  const { context, scope, keys, offers, relations, reservation } = profile;
  const survey = options.survey ?? profile.survey;
  const proposed = (before: WorldHead, req: Req, witness: string) =>
    buildFiniteLayoutProposal({
      roles: keys.map((k) => ({ role: req.roles[k], entity: offers[k] })),
      relations,
      reservations: [makeClaim(reservation, before, witness, before.revision + 1)],
    });
  const protocol = new WorldProtocol(journal, metadata, {
    generation: {
      world: head.world,
      timeline: head.timeline,
      seed: head.seed,
      catalogId: catalog,
      context,
      scope,
      allowPartial: false,
    },
    read: {
      world: head.world,
      timeline: head.timeline,
      ...context,
      entities: keys.map((k) => offers[k].id),
      subjects: [],
      relations: relations.map((e) => ({ owner: e.from, relation: e.relation, direction: "out" })),
    },
    canGenerate: true,
  });
  const predicted = new WeakMap<Attempt, Facts>();
  const execution: GenerationExecution = {
    authorize: ({ ir }) => ({
      world: head.world,
      timeline: head.timeline,
      continuity: context.continuity,
      genesisTypes: keys.flatMap((k) => offers[k].types),
      subjectGenesis: [],
      destroyIds: [],
      roles: ir.entities.length === keys.length ? ir.entities.map((e) => e.id) : [],
      relationWrites: relations,
      planarClaims: [
        {
          owner: reservation.owner,
          obligation: reservation.obligation,
          frame: reservation.frame,
          bounds: reservation.bounds,
        },
      ],
    }),
    solve: async ({ ticket, attempt, snapshot, signal, observe }) => {
      const ir = ticket.ir;
      if (ir.constraints.length > 16 || max === 0) return unresolved("BudgetExceeded");
      const req = profile.read(ir);
      if (!req) return unresolved("Unsupported");
      if (snapshot.view.entity(reservation.owner)) return unresolved("RejectedAssignment");
      // This host has no exhaustive ambient occupancy search. Never spend an unobserved or
      // inherited scope as if it were a virgin World, even with a correct geometry witness.
      if (snapshot.head.revision !== 0 || snapshot.head.parent)
        return unresolved("IncompleteContext");
      const trace: LayoutObserver | undefined = observe ? (p) => observe(p) ?? noOp : undefined;
      const facts = profile.capture(await survey(snapshot.head.seed, signal, trace));
      signal.throwIfAborted();
      if (!facts) return unresolved("IncompleteContext");
      const solver = new LogicalSession(
        ir,
        snapshot.head,
        snapshot.view,
        metadata,
        keys.map((k) => ({
          role: req.roles[k],
          existing: [],
          existingComplete: true,
          fresh: profile.compatibleOffers?.(k) ?? [offers[k]],
          freshComplete: true,
        })),
        {
          operations: profile.operations(facts),
          environment: (roles) => ({
            roles,
            shapes: ir.shapes,
            read: () => unknown("UnscopedFiniteLayoutProperty"),
            members: () => ({ members: [], complete: false }),
          }),
        },
        {
          maxNodes: Math.min(max, profile.maxNodes),
          maxChecks: 512,
          maxConstraints: 20,
          maxVariables: keys.length,
          maxValues: profile.maxValues,
        },
        1024,
        trace ? { instrumentation: { start: trace } } : {},
      );
      const answer = solver.step(1024, signal);
      signal.throwIfAborted();
      if (answer.kind !== "Witness")
        return unresolved(
          answer.kind === "Running" ||
            (answer.kind === "Unresolved" && answer.reasons.some((s) => s.includes("Budget")))
            ? "BudgetExceeded"
            : "IncompleteContext",
        );
      if (keys.some((k) => answer.assignment[req.roles[k]] !== offers[k].id))
        return unresolved("IncompleteContext");
      predicted.set(attempt, facts);
      return { kind: "Candidate", proposal: proposed(snapshot.head, req, facts.witness) };
    },
    verify: async (candidate, { ticket, attempt, snapshot, signal, observe }) => {
      const worker = predicted.get(attempt),
        req = profile.read(ticket.ir);
      if (
        !worker ||
        !req ||
        candidate.before !== snapshot.view ||
        candidate.resultingCatalog !== catalog
      )
        return false;
      const trace: LayoutObserver | undefined = observe ? (p) => observe(p) ?? noOp : undefined;
      const actual = await profile.construct(snapshot.head.seed, signal, trace);
      signal.throwIfAborted();
      if (!actual) return false;
      const proof = profile.measure(actual);
      // A valid mesh cannot lend authority to a mismatched proposal, edited evidence receipt or
      // the correct properties on a different role. Recompute each boundary from the same root.
      return (
        profile.meets(req, proof) &&
        canonicalJson(proof) === canonicalJson(worker) &&
        canonicalJson(candidate.proposal) ===
          canonicalJson(proposed(snapshot.head, req, actual.witness)) &&
        projects(
          profile,
          candidate.after,
          snapshot.head,
          actual.witness,
          snapshot.head.revision + 1,
        )
      );
    },
  };
  return new GenerationCoordinator(protocol, journal, execution, {
    maxAttempts: 2,
    ...(options.observe ? { observe: options.observe } : {}),
  });
}

/** Restore exactly the retained immutable layout instead of rerunning admission or writing.
 * @param journal - Authoritative immutable read view for the saved catalog.
 * @param profile - Host-installed verification recipe.
 * @param signal - Fences cold geometry materialization.
 * @returns Fresh transient geometry only when the recovered topology and witness both agree. */
export async function restoreFiniteLayout<
  Key extends string,
  Req extends Roles<Key>,
  Facts extends Witness,
  Built extends Witness,
>(journal: WorldJournal, profile: FiniteLayout<Key, Req, Facts, Built>, signal: AbortSignal) {
  const { head, view } = journal.snapshot(),
    { catalog } = await profile.install();
  signal.throwIfAborted();
  const saved = view.reservation(profile.reservation.id);
  if (head.catalog !== catalog || !saved || !projects(profile, view, head, saved.witness, 1))
    return undefined;
  const actual = await profile.construct(head.seed, signal);
  signal.throwIfAborted();
  return actual && actual.witness === saved.witness
    ? { revision: head.revision, ...actual }
    : undefined;
}
