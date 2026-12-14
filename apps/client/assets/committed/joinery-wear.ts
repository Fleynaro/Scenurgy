import {
  type AssetBounds,
  type AssetOperation,
  type BuildRequest,
  type PreparedAsset,
  type ProviderBudget,
  type ProviderControl,
} from "@scenurgy/asset-sdk";
import {
  prepareFlatFracture,
  projectJoineryFracture,
  type FlatFractureInput,
  type FlatFracturePlan,
  type JoineryFractureRequest,
  type JoineryFractureView,
} from "@scenurgy/asset-runtime";
import {
  canonicalHash,
  canonicalJson,
  decodeStrictJson,
  parseDurableId,
  parseLocalId,
  type DurableId,
  type QualifiedSymbol,
} from "@scenurgy/contracts";
import { measureStaticPlacement, type FloorEvidence } from "@scenurgy/generation";
import {
  WorldFault,
  type CommandIntent,
  type CommandOutcome,
  type ConstraintWitness,
  type Proposal,
  type WorldJournal,
} from "@scenurgy/world";
import {
  exactRecord,
  joineryWearLanguage,
  readRetainedJoineryWear,
  readWearPredecessor,
  wearDigest,
  type JoineryWearRecord,
  type RetainedJoineryWear,
  type WearPredecessor,
  type WearSnapshot,
} from "./joinery-wear-record";

export { joineryWearLanguage, readRetainedJoineryWear } from "./joinery-wear-record";

/** Exact pre-approved owner and installed provider identity. This is trusted host input,
 * never decoded from the command. An ordinary genesis or asset-bind grant cannot create it. */
export interface JoineryWearGrant {
  readonly world: DurableId;
  readonly timeline: DurableId;
  readonly continuity: DurableId;
  readonly owner: DurableId;
  readonly catalog: string;
  readonly provider: QualifiedSymbol;
  readonly packageDigest: string;
  readonly assetRecipe: string;
}

/** Deliberate host command, not a composer rule, physical action, public RPC route or mesh edit. */
export interface RecordJoineryWear {
  readonly op: "Asset.RecordJoineryWear";
  readonly schemaVersion: 1;
  readonly commandId: DurableId;
  readonly owner: DurableId;
  readonly world: DurableId;
  readonly timeline: DurableId;
  readonly catalog: string;
  readonly assetRecipe: string;
  readonly expectedRevision: number;
  readonly expectedWriterEpoch: number;
  readonly expectedWear: WearPredecessor | null;
  readonly amount: number;
  readonly target: FlatFractureInput["target"];
}

/** Host-present static evidence. Neither supports nor poses are accepted from the command.
 * The floor and read scope must be owned stable observations of this exact immutable snapshot.
 * A preview layout is prospective, not measured post-simulation motion. */
export interface JoineryWearEvidence {
  readonly source: Pick<AssetOperation, "build">;
  readonly floor: FloorEvidence;
  readonly scope: AssetBounds;
  readonly preview?: Pick<JoineryFractureRequest, "aperture" | "move">;
}

export interface JoineryWearPorts {
  /** Bound the total local preparation work and each reference materialization. */
  readonly budget: ProviderBudget;
  /** @param retained - Exact original binding and current wear. @param snapshot - Captured World.
   * @param signal - Owning delivery. @returns Trusted exact installed materializer/static floor,
   * with a checked prospective geometry query if this effect separates an island. */
  read(
    retained: RetainedJoineryWear,
    snapshot: WearSnapshot,
    signal: AbortSignal,
  ): Promise<JoineryWearEvidence | undefined>;
}

type Reason = "Unsupported" | "IncompleteContext" | "BudgetExceeded" | "Cancelled" | "Stale";
type Unknown = { readonly kind: "Unknown"; readonly reason: Reason };
export type JoineryWearResult =
  | { readonly kind: "Committed" | "Duplicate"; readonly outcome: CommandOutcome }
  | { readonly kind: "NoChange" | "Active" | "Cancelled" }
  | Unknown;

const maxLocalBonds = 256;
const recordKeys = [
  "op",
  "schemaVersion",
  "commandId",
  "owner",
  "world",
  "timeline",
  "catalog",
  "assetRecipe",
  "expectedRevision",
  "expectedWriterEpoch",
  "expectedWear",
  "amount",
  "target",
] as const;

const unknown = (reason: Reason): Unknown => ({ kind: "Unknown", reason });
const invalid = (): never => {
  throw new WorldFault("InvalidProposal", "Invalid scoped joinery wear command");
};

/** @param signal - Owning lease. @returns A live cancellation check across asynchronous phases. */
const aborted = (signal: AbortSignal): boolean => signal.aborted;

/** @param raw - Canonical decoded field. @returns Exact normalized amount. */
function fraction(raw: unknown): number {
  if (typeof raw !== "number" || !Number.isFinite(raw) || raw < 0 || raw > 1) return invalid();
  return raw;
}

/** @param raw - Bounded wire target. @returns Exact canonical bond weights, independent of order. */
function target(raw: unknown): FlatFractureInput["target"] {
  if (exactRecord(raw, ["kind"])?.kind === "whole") return { kind: "whole" };
  const row = exactRecord(raw, ["kind", "weights"]);
  if (
    !row ||
    row.kind !== "local" ||
    !Array.isArray(row.weights) ||
    row.weights.length > maxLocalBonds
  )
    return invalid();
  const entries: readonly unknown[] = row.weights;
  const weights = entries.map((p) => {
    const w = exactRecord(p, ["bond", "weight"]);
    if (!w) return invalid();
    return { bond: parseLocalId(w.bond, "/joineryWear/target/bond"), weight: fraction(w.weight) };
  });
  weights.sort((a, b) => (a.bond < b.bond ? -1 : a.bond > b.bond ? 1 : 0));
  if (weights.some((p, i) => i > 0 && weights[i - 1]?.bond === p.bond)) return invalid();
  return { kind: "local", weights };
}

/** @param value - Typed host data. @returns Closed canonical command data detached before awaits. */
function decode(value: RecordJoineryWear): RecordJoineryWear {
  const data = exactRecord(decodeStrictJson(canonicalJson(value)), recordKeys);
  if (
    !data ||
    data.op !== "Asset.RecordJoineryWear" ||
    data.schemaVersion !== 1 ||
    typeof data.expectedRevision !== "number" ||
    data.expectedRevision < 1 ||
    !Number.isSafeInteger(data.expectedRevision) ||
    typeof data.expectedWriterEpoch !== "number" ||
    data.expectedWriterEpoch < 1 ||
    !Number.isSafeInteger(data.expectedWriterEpoch) ||
    !wearDigest(data.catalog) ||
    !wearDigest(data.assetRecipe)
  )
    return invalid();
  const prior = readWearPredecessor(data.expectedWear);
  if (prior === undefined || (prior !== null && prior.revision > data.expectedRevision))
    return invalid();
  return {
    op: data.op,
    schemaVersion: 1,
    commandId: parseDurableId(data.commandId, "/joineryWear/command"),
    owner: parseDurableId(data.owner, "/joineryWear/owner"),
    world: parseDurableId(data.world, "/joineryWear/world"),
    timeline: parseDurableId(data.timeline, "/joineryWear/timeline"),
    catalog: data.catalog,
    assetRecipe: data.assetRecipe,
    expectedRevision: data.expectedRevision,
    expectedWriterEpoch: data.expectedWriterEpoch,
    expectedWear: prior,
    amount: fraction(data.amount),
    target: target(data.target),
  };
}

interface MeasuredWear {
  readonly kind: "Measured";
  readonly plan: FlatFracturePlan;
  readonly projection?: JoineryFractureView;
}

/**
 * Use the regular SDK, floor measurement and joinery projector. The provider supplies no
 * authoritative wear facts. Its privately rebuilt original CPU buffers are also the source for
 * the optional physical check, so a review does not allocate a second copy of the same stock.
 * @param retained - Original owner recipe and validated sparse state.
 * @param snap - Immutable authority cut and scope of prepared observations.
 * @param operation - Scoped trusted read port.
 * @param task - Stable opaque per-command id for resource fences, not geometry.
 * @param amount - Given hit severity, or zero for a cold read.
 * @param hit - Approved weighted local joints or the entire local graph.
 * @param signal - Reader lifetime.
 * @returns Measured cumulative wear or a classified refusal.
 */
async function measure(
  retained: RetainedJoineryWear,
  snap: WearSnapshot,
  operation: JoineryWearPorts,
  task: DurableId,
  amount: number,
  hit: FlatFractureInput["target"],
  signal: AbortSignal,
): Promise<MeasuredWear | Unknown> {
  const { prepared, binding } = retained;
  const graph = prepared.construction.fracture;
  if (graph.kind !== "local") return unknown("Unsupported");
  const observed = await operation.read(retained, snap, signal);
  if (!observed || observed.floor.frame !== binding.frame) return unknown("IncompleteContext");
  const floor = structuredClone(observed.floor);
  const scope = structuredClone(observed.scope);
  const preview = observed.preview && structuredClone(observed.preview);
  const budget: ProviderBudget = {
    bytes: Math.min(operation.budget.bytes, 4 * 1024 * 1024),
    triangles: Math.min(operation.budget.triangles, 12000),
    work: Math.min(operation.budget.work, 2_000_000),
  };
  if (Object.values(budget).some((n) => !Number.isSafeInteger(n) || n < 1))
    return unknown("BudgetExceeded");
  // Reserve disjoint absolute work slices for the reference call and floor check;
  // then charge the graph's measured record reservation before a projection can run.
  const originalWork =
    4 * prepared.construction.parts.length + 2 * prepared.construction.colliders.length;
  const floorWork = Math.floor(budget.work / 4);
  const graphWork = budget.work - originalWork - floorWork;
  if (floorWork < 1 || graphWork < 1) return unknown("BudgetExceeded");
  const { world, timeline, revision, writerEpoch } = snap.head;
  const build = {
    prepared,
    level: 0,
    budget,
    token: {
      world,
      timeline,
      revision,
      writerEpoch,
      session: task,
      branch: parseLocalId("wear", ""),
      job: parseLocalId("reference", ""),
    },
  } satisfies BuildRequest<PreparedAsset>;
  const control = { signal };
  const original = await observed.source.build(
    { ...build, budget: { ...budget, work: originalWork } },
    control,
  );
  if (original.kind !== "Witness")
    return unknown(original.kind === "Unknown" ? original.reason : "IncompleteContext");
  if (original.value.level !== 0) return unknown("IncompleteContext");
  const actual = measureStaticPlacement(
    prepared,
    original.value,
    {
      frame: binding.frame,
      pose: binding.pose,
      scope,
      floor,
    },
    { signal, maxWork: floorWork },
  );
  if (actual.kind !== "Witness")
    return unknown(actual.kind === "Unknown" ? actual.reason : "IncompleteContext");

  // A declaration that a piece needs support is not proof. This static slice
  // certifies only ports that the common optical/solid floor measurement found.
  const fixed = new Set(actual.contacts);
  const supports = [...new Set(graph.pieces.flatMap((p) => p.supports))].flatMap((port) =>
    fixed.has(port) ? [{ port, state: "fixed" as const }] : [],
  );
  const effect = {
    owner: binding.owner,
    amount,
    target: hit,
    supports,
    ...(retained.state === undefined ? {} : { previous: retained.state }),
  };
  const plan = await prepareFlatFracture(prepared, effect, { work: graphWork }, control);
  if (plan.kind !== "Witness") return unknown(plan.reason);
  if (plan.value.islands.length === 1) return { kind: "Measured", plan: plan.value };
  if (!preview) return unknown("IncompleteContext");

  const retainedStock = {
    build(request: BuildRequest<PreparedAsset>, next: ProviderControl) {
      next.signal.throwIfAborted();
      if (request.prepared !== prepared || request.level !== 0)
        return Promise.resolve({ kind: "Unknown", reason: "IncompleteContext" } as const);
      // Projector independently rechecks mesh, limits, exact pin, gaps and cap
      // attribution. Worker output or this local alias cannot certify itself.
      return Promise.resolve(original);
    },
  };
  const projected = await projectJoineryFracture(
    retainedStock,
    { ...build, budget: { ...budget, work: graphWork - plan.value.work } },
    { ...preview, effect },
    control,
  );
  return projected.kind === "Witness"
    ? { kind: "Measured", plan: plan.value, projection: projected.value }
    : unknown(projected.reason);
}

/** @param journal - Normal World writer, no additional journal or mutation defaults.
 * @param grant - Explicit installed scope. @param ports - Static rematerialization and measurement host.
 * @returns A trusted non-RPC command endpoint for this exact one owner and asset. */
export function openJoineryWear(
  journal: WorldJournal,
  grant: JoineryWearGrant,
  ports: JoineryWearPorts,
) {
  const permit = Object.freeze({ ...grant });
  const assigned: JoineryWearPorts = Object.freeze({
    budget: Object.freeze({ ...ports.budget }),
    read: (...args: Parameters<JoineryWearPorts["read"]>) => ports.read(...args),
  });
  return Object.freeze({
    /**
     * Preflight on the captured sealed original before taking an ordinary F11 claim. Only
     * an independently checked changed state proposes an append. A raced writer can still
     * retire the uncommitted ordinary claim; the original journal owns retry/cancellation.
     * @param value - Explicit raw host action (not a generation rule).
     * @param signal - Delivery lifetime. @returns Durable receipt or a scoped no-write result.
     */
    handle: async (value: RecordJoineryWear, signal: AbortSignal): Promise<JoineryWearResult> => {
      const cmd = decode(value);
      const active = journal.head();
      if (
        cmd.world !== permit.world ||
        cmd.world !== active.world ||
        cmd.timeline !== permit.timeline ||
        cmd.timeline !== active.timeline ||
        cmd.catalog !== permit.catalog ||
        cmd.owner !== permit.owner ||
        cmd.assetRecipe !== permit.assetRecipe
      )
        throw new WorldFault("Unauthorized", "Joinery wear command outside explicit asset grant");
      const hash = await canonicalHash(["asset.RecordJoineryWear.v1", cmd]);
      const intent = {
        world: cmd.world,
        timeline: cmd.timeline,
        catalog: cmd.catalog,
        commandId: cmd.commandId,
        hash,
        expectedRevision: cmd.expectedRevision,
      } satisfies CommandIntent;
      /** @returns Matching terminal outcome before stale checks; redelivery never runs an effect. */
      async function finished(): Promise<JoineryWearResult | undefined> {
        const receipt = journal.receipt(cmd.commandId);
        if (!receipt) return;
        if (receipt.catalog !== intent.catalog || receipt.outcome.hash !== hash)
          throw new WorldFault(
            "CommandConflict",
            "Wear command ID reused with another normalized action",
          );
        if (receipt.kind === "Cancelled") return { kind: "Cancelled" };
        const batch = journal.batchAtRevision(receipt.outcome.revision);
        const append = batch?.events[0];
        if (
          !batch ||
          batch.outcome.commandId !== cmd.commandId ||
          batch.events.length !== 1 ||
          receipt.firstSequence !== batch.firstSequence ||
          receipt.outcome.bindings.stock !== cmd.owner ||
          append?.kind !== "Constraint.Append" ||
          append.constraint.type !== joineryWearLanguage ||
          append.constraint.owner !== cmd.owner ||
          append.constraint.intent !== hash ||
          append.constraint.data.assetRecipe !== permit.assetRecipe ||
          append.constraint.digest !== (await canonicalHash(append.constraint.data))
        )
          throw new WorldFault("InvalidProposal", "Wear receipt missing its exact paired append");
        return { kind: "Duplicate", outcome: receipt.outcome };
      }
      const duplicate = await finished();
      if (duplicate) return duplicate;
      if (aborted(signal)) return unknown("Cancelled");
      const snapshot = journal.snapshot();
      const { head, view } = snapshot;
      if (
        head.catalog !== permit.catalog ||
        head.revision !== cmd.expectedRevision ||
        head.writerEpoch !== cmd.expectedWriterEpoch
      )
        return unknown("Stale");
      const retained = await readRetainedJoineryWear(journal, snapshot, cmd.owner);
      if (journal.head() !== head || journal.read() !== view) return unknown("Stale");
      if (!retained) return unknown("Unsupported");
      const { binding, prepared, predecessor } = retained;
      if (
        prepared.digest !== permit.assetRecipe ||
        prepared.packageDigest !== permit.packageDigest ||
        prepared.provider !== permit.provider
      )
        throw new WorldFault("Unauthorized", "Cannot redirect wear to another installed asset");
      if (canonicalJson(predecessor) !== canonicalJson(cmd.expectedWear)) return unknown("Stale");
      if (!cmd.amount) return { kind: "NoChange" };

      try {
        const result = await measure(
          retained,
          snapshot,
          assigned,
          cmd.commandId,
          cmd.amount,
          cmd.target,
          signal,
        );
        const repeat = await finished();
        if (repeat) return repeat;
        if (journal.head() !== head || journal.read() !== view) return unknown("Stale");
        if (aborted(signal)) return unknown("Cancelled");
        if (result.kind === "Unknown") return result;
        if (canonicalJson(result.plan.state.wear) === canonicalJson(retained.state?.wear ?? []))
          return { kind: "NoChange" };
        const wear = result.plan.state;
        const data = {
          version: 1,
          provider: prepared.provider,
          packageDigest: prepared.packageDigest,
          assetRecipe: wear.assetRecipe,
          fractureRecipe: wear.fractureRecipe,
          prior: predecessor,
          wear: wear.wear,
        } satisfies JoineryWearRecord;
        const witness = {
          schemaVersion: 1,
          owner: cmd.owner,
          type: joineryWearLanguage,
          catalog: head.catalog,
          revision: head.revision + 1,
          intent: hash,
          digest: await canonicalHash(data),
          data,
        } satisfies ConstraintWitness;
        const proposal = {
          events: [{ kind: "Constraint.Append", constraint: witness }],
          bindings: { stock: cmd.owner },
        } satisfies Proposal;
        const finalized = await finished();
        if (finalized) return finalized;
        if (aborted(signal)) return unknown("Cancelled");
        if (journal.head() !== head || journal.read() !== view) return unknown("Stale");
        const claim = journal.begin(
          intent,
          {
            world: permit.world,
            timeline: permit.timeline,
            continuity: permit.continuity,
            roles: ["stock"],
            genesisTypes: [],
            subjectGenesis: [],
            destroyIds: [],
            constraintWrites: [{ owner: permit.owner, type: joineryWearLanguage }],
          },
          head,
        );
        if (claim.kind === "Duplicate") {
          const won = await finished();
          if (won) return won;
          throw new WorldFault("InvalidProposal", "Committed wear receipt unavailable");
        }
        if (claim.kind !== "Attempt") return { kind: claim.kind };
        try {
          const pending = await journal.prepare(claim.attempt, proposal, (checked) => {
            const accepted = checked.after.lastConstraint(cmd.owner, joineryWearLanguage);
            // The independent stock and floor check above is useful only for this exact captured
            // owner and prior wear. The writer verifies detached bytes and rejects any sibling event.
            return (
              !aborted(signal) &&
              checked.head === head &&
              checked.before === view &&
              checked.resultingCatalog === permit.catalog &&
              checked.before.asset(cmd.owner) === binding &&
              checked.after.asset(cmd.owner) === binding &&
              checked.after.entity(cmd.owner)?.status === "live" &&
              canonicalJson(checked.proposal) === canonicalJson(proposal) &&
              accepted?.digest === witness.digest
            );
          });
          if (aborted(signal)) return unknown("Cancelled");
          return { kind: "Committed", outcome: journal.commit(pending, head) };
        } finally {
          journal.cancel(claim.attempt);
        }
      } catch (error) {
        if (aborted(signal)) return unknown("Cancelled");
        if (
          error instanceof WorldFault &&
          (error.code === "StaleRevision" ||
            error.code === "StaleWriter" ||
            error.code === "StaleObservation")
        )
          return unknown("Stale");
        throw error;
      }
    },
  });
}

/** Rebuild a checked static view from retained wear and a fresh explicitly supplied local layout.
 * Access to the canonical asset and scoped static observations belongs to the host. No mutation,
 * action replay, automatic motion or installed-world optical change occurs.
 * @param journal - Recovered/live World at a coherent read boundary. @param owner - Exact retained owner.
 * @param ports - Fresh static layout and authorized original asset provider. @param signal - View lifetime.
 * @returns Cold checked geometry for a separated island, or no available projection. */
export async function readJoineryWearProjection(
  journal: WorldJournal,
  owner: DurableId,
  ports: JoineryWearPorts,
  signal: AbortSignal,
): Promise<JoineryFractureView | undefined> {
  const snap = journal.snapshot();
  const retained = await readRetainedJoineryWear(journal, snap, owner);
  if (!retained?.state || aborted(signal)) return;
  const result = await measure(retained, snap, ports, owner, 0, { kind: "whole" }, signal);
  return result.kind === "Measured" &&
    !aborted(signal) &&
    journal.head() === snap.head &&
    journal.read() === snap.view
    ? result.projection
    : undefined;
}
