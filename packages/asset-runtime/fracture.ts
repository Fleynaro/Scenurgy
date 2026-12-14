import {
  hashAssetRecipe,
  validatePreparedAsset,
  type FractureBond,
  type FracturePiece,
  type PreparedAsset,
  type ProviderBudget,
  type ProviderControl,
  type ProviderResult,
} from "@scenurgy/asset-sdk";
import {
  ContractFault,
  parseDurableId,
  parseLocalId,
  type DurableId,
  type LocalId,
} from "@scenurgy/contracts";

/** Cumulative normalized wear for one prepared bond. A saturated row is the only broken-bond state. */
export interface BondWear {
  /** Bond identity in the exact local recipe. */
  readonly bond: LocalId;
  /** Nonzero normalized wear; absent bonds are intact. */
  readonly wear: number;
}

/** Provisional serializable state; only an authoritative effect may commit or advance it. */
export interface FlatFractureState {
  /** Version of the flat wear representation, not the provider's recipe version. */
  readonly version: 1;
  /** Exact instance; a sibling can share the recipe but must not inherit its damage. */
  readonly owner: DurableId;
  /** Full accepted asset recipe digest. */
  readonly assetRecipe: string;
  /** Local pinned fracture recipe digest carried in that asset recipe. */
  readonly fractureRecipe: string;
  /** One row per worn bond, sorted by canonical local key. */
  readonly wear: readonly BondWear[];
}

/** Bounded, already spatially resolved preparation input, not a Director or World command. */
export interface FlatFractureInput {
  /** Exact instance in the captured host view. */
  readonly owner: DurableId;
  /** Known prior wear. Omit only when the owning host knows this instance is intact. */
  readonly previous?: FlatFractureState;
  /** Normalized amount for this effect, not its fraction of shattered volume. */
  readonly amount: number;
  /** Whole recipe, or local bonds and weights from the independent target resolver. */
  readonly target:
    | { readonly kind: "whole" }
    | {
        readonly kind: "local";
        readonly weights: readonly { readonly bond: LocalId; readonly weight: number }[];
      };
  /** One resolution for every support referenced by the graph. A missing, moving or unresolved
   * contact must not be supplied as unbound; omit it to keep the preparation incomplete. */
  readonly supports: readonly {
    readonly port: LocalId;
    readonly state: "fixed" | "unbound";
  }[];
}

/** Mass and membership of one rigid island, not an installed or support-certified body. */
export interface FractureIsland {
  /** Exact sorted piece signature within the bound owner and recipe. */
  readonly pieces: readonly LocalId[];
  /** All stable construction parts belonging to this island. */
  readonly parts: readonly LocalId[];
  /** Sum of the prepared piece masses, in kg. */
  readonly massKg: number;
  /** Independently resolved fixed boundary ports; empty means an unconstrained island.
   * Connectivity to a port does not establish load capacity or clearance. */
  readonly fixedSupports: readonly LocalId[];
}

/** Checked in-memory proposal; nothing here installs geometry, reports an opening or commits an effect. */
export interface FlatFracturePlan {
  /** Next sparse wear, including retained saturated rows. */
  readonly state: FlatFractureState;
  /** Stable islands ordered by their least piece key. */
  readonly islands: readonly FractureIsland[];
  /** Detached references to every broken bond, including its cap slot. The cap may still
   * be covered by other geometry even though the bond is broken. */
  readonly brokenBonds: readonly Pick<FractureBond, "id" | "pieces" | "cap">[];
  /** Exactly those bonds that first saturated in this proposal. */
  readonly newlyBroken: readonly LocalId[];
  /** Deterministic record-work reservation spent by this call, not browser/frame time. */
  readonly work: number;
}

type PlanResult = Extract<ProviderResult<FlatFracturePlan>, { kind: "Witness" | "Unknown" }>;

const maxRecipeRecords = 8192;

/** @param fault - Wire pointer. @param reason - Invalid detached effect detail. @returns Never. */
function invalid(fault: string, reason: string): never {
  throw new ContractFault("InvalidRequirement", fault, reason);
}

/** @param value - Detached candidate data. @returns Whether it may be read as one record. */
function record(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** @param value - Detached sequence. @param max - Maximum allowable count.
 * @param path - Wire pointer. @returns Records still requiring element-level validation. */
function rows(value: unknown, max: number, path: string): readonly unknown[] {
  if (!Array.isArray(value) || value.length > max) invalid(path, "Expected bounded rows");
  return value;
}

/** @param value - Unit interval field. @param path - Wire pointer. @returns Normalized input. */
function normalized(value: unknown, path: string): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 1)
    invalid(path, "Expected normalized amount");
  return value;
}

/** @param a - Local key. @param b - Local key. @returns Locale-independent order across workers. */
const keyOrder = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/**
 * Prepare wear and graph components from a content-addressed SDK recipe. Use this in a
 * bounded worker after the host has independently resolved targets and fixed supports at
 * the effect tick. This function does not establish ownership/authority, deduplicate an
 * effect, dispatch physics or publish into World. The host must recheck those fences.
 * @param recipe - Exact retained PreparedAsset from the authorized provider.
 * @param input - Detached instance state, weighted bond selection and complete support projection.
 * @param budget - Trusted worker allowance for preparation record work, independent of GPU/body budgets.
 * @param control - Optional cooperative cancellation before giving the proposal back.
 * @returns A complete provisional plan or an ordinary Unknown/Incomplete/Budget/Cancelled outcome.
 * @throws ContractFault on malformed state/targets or damaged recipe bytes, not on missing evidence.
 */
export async function prepareFlatFracture(
  recipe: PreparedAsset,
  input: FlatFractureInput,
  budget: Pick<ProviderBudget, "work">,
  control?: Pick<ProviderControl, "signal">,
): Promise<PlanResult> {
  if (control?.signal.aborted) return { kind: "Unknown", reason: "Cancelled" };
  if (!Number.isSafeInteger(budget.work) || budget.work < 0)
    invalid("/budget/work", "Expected nonnegative integer record budget");
  try {
    validatePreparedAsset(recipe, { maxRecords: Math.min(maxRecipeRecords, budget.work) });
    const result = project(recipe, input, budget.work);
    if (result.kind !== "Witness") return result;
    // Canonical SHA reads the complete recipe before its first await. No output row borrows an
    // input array, so cancellation or later mutation of caller scratch cannot change this proposal.
    const { digest, ...body } = recipe;
    const actual = await hashAssetRecipe(body);
    if (control?.signal.aborted) return { kind: "Unknown", reason: "Cancelled" };
    if (actual !== digest)
      throw new ContractFault(
        "InvalidAsset",
        "/recipe/digest",
        "Prepared fracture asset digest differs",
      );
    return result;
  } catch (error) {
    if (error instanceof ContractFault && error.code === "BudgetExceeded")
      return { kind: "Unknown", reason: "BudgetExceeded" };
    throw error;
  }
}

/** @param recipe - Structurally checked asset. @param input - Detached effect input.
 * @param limit - Work reservation. @returns An independent projection before pin verification. */
function project(recipe: PreparedAsset, input: FlatFractureInput, limit: number): PlanResult {
  const c = recipe.construction;
  const graph = c.fracture;
  if (graph.kind !== "local") return { kind: "Unknown", reason: "Unsupported" };
  let oldWear: readonly unknown[] = [];
  const previous: unknown = input.previous;
  const owner = parseDurableId(input.owner, "/owner");
  if (previous !== undefined) {
    if (
      !record(previous) ||
      previous.version !== 1 ||
      previous.owner !== owner ||
      previous.assetRecipe !== recipe.digest ||
      previous.fractureRecipe !== graph.recipe
    )
      invalid("/previous", "Fracture state is not bound to this instance and exact recipe");
    // Missing imported wear never means intact. Only the absent entire state can
    // start a fresh instance, under the ownership checks of the hosting command.
    oldWear = rows(previous.wear, graph.bonds.length, "/previous/wear");
  }
  const amount = normalized(input.amount, "/amount");
  const target: unknown = input.target;
  if (!record(target) || (target.kind !== "whole" && target.kind !== "local"))
    invalid("/target", "Unsupported fracture target");
  const weights =
    target.kind === "local" ? rows(target.weights, graph.bonds.length, "/target/weights") : [];
  const observations = rows(input.supports, c.supports.length, "/supports");
  // Fixed worst-case visit reservations do not vary with input order, which edges a hit
  // breaks, or how a platform sorts the already size-capped tables. Include SDK LOD and
  // part references; even a tiny hit must not make an unbounded auxiliary projection.
  const neededPortCount =
    c.attachments.filter((p) => p.required).length + c.supports.filter((p) => p.required).length;
  let work =
    c.parts.length +
    c.slots.length +
    c.attachments.length +
    c.supports.length +
    c.colliders.length +
    c.lods.length +
    4 * graph.pieces.length +
    6 * graph.bonds.length +
    oldWear.length +
    weights.length +
    observations.length;
  for (const level of c.lods)
    work += level.exactParts.length + level.ports.length + neededPortCount;
  for (const piece of graph.pieces) work += 2 * (piece.parts.length + piece.supports.length);
  if (work > limit) return { kind: "Unknown", reason: "BudgetExceeded" };

  const bonds = [...graph.bonds].sort((a, b) => keyOrder(a.id, b.id));
  const bondKeys = new Set(bonds.map((bond) => bond.id));
  const wear = new Map<LocalId, number>();
  for (const row of oldWear) {
    if (!record(row)) invalid("/previous/wear", "Expected a sparse wear row");
    const bond = parseLocalId(row.bond, "/previous/wear/bond");
    const value = normalized(row.wear, "/previous/wear");
    if (!bondKeys.has(bond) || wear.has(bond) || value === 0)
      invalid("/previous/wear", "Unknown, repeated or zero sparse wear row");
    wear.set(bond, value);
  }
  const local = new Map<LocalId, number>();
  for (const row of weights) {
    if (!record(row)) invalid("/target/weights", "Expected a target weight row");
    const bond = parseLocalId(row.bond, "/target/weights/bond");
    const value = normalized(row.weight, "/target/weights");
    if (!bondKeys.has(bond) || local.has(bond))
      invalid("/target/weights", "Unknown or repeated target bond");
    local.set(bond, value);
  }

  const declared = new Map(c.supports.map((port) => [port.id, port.part]));
  const referenced = new Set<LocalId>();
  for (const piece of graph.pieces) {
    const parts = new Set(piece.parts);
    for (const port of piece.supports) {
      const part = declared.get(port);
      if (part === undefined || !parts.has(part))
        throw new ContractFault(
          "InvalidAsset",
          "/construction/fracture/pieces",
          "Support belongs to another piece",
        );
      referenced.add(port);
    }
  }
  const observed = new Set<LocalId>();
  const fixed = new Set<LocalId>();
  for (const row of observations) {
    if (!record(row)) invalid("/supports", "Expected a support observation");
    const port = parseLocalId(row.port, "/supports/port");
    if (
      !referenced.has(port) ||
      observed.has(port) ||
      (row.state !== "fixed" && row.state !== "unbound")
    )
      invalid("/supports", "Unknown, repeated or unclassified support observation");
    observed.add(port);
    if (row.state === "fixed") fixed.add(port);
  }
  if (observed.size !== referenced.size) return { kind: "Unknown", reason: "IncompleteContext" };

  const adjacent = new Map<LocalId, LocalId[]>(graph.pieces.map((piece) => [piece.id, []]));
  const preparedWear: BondWear[] = [],
    brokenBonds: FlatFracturePlan["brokenBonds"][number][] = [],
    newlyBroken: LocalId[] = [];
  for (const bond of bonds) {
    const old = wear.get(bond.id) ?? 0;
    const weight = target.kind === "whole" ? 1 : (local.get(bond.id) ?? 0);
    const next = old === 1 ? old : Math.min(1, old + gain(amount, weight, bond.resistance));
    if (next > 0) preparedWear.push({ bond: bond.id, wear: next });
    const [a, b] = bond.pieces;
    if (next === 1) {
      if (old < 1) newlyBroken.push(bond.id);
      brokenBonds.push({
        id: bond.id,
        pieces: keyOrder(a, b) < 0 ? [a, b] : [b, a],
        cap: bond.cap,
      });
    } else {
      const aEdges = adjacent.get(a),
        bEdges = adjacent.get(b);
      if (!aEdges || !bEdges) throw new Error("Checked fracture edge is missing an endpoint");
      aEdges.push(b);
      bEdges.push(a);
    }
  }
  return {
    kind: "Witness",
    value: {
      state: {
        version: 1,
        owner,
        assetRecipe: recipe.digest,
        fractureRecipe: graph.recipe,
        wear: preparedWear,
      },
      islands: components(graph.pieces, adjacent, fixed),
      brokenBonds,
      newlyBroken,
      work,
    },
  };
}

/** @param amount - Normalized effect. @param weight - Normalized falloff. @param resistance - Positive
 * calibrated bond capacity. @returns Binary64 wear delta before saturation. */
function gain(amount: number, weight: number, resistance: number): number {
  const product = amount * weight;
  // Dividing a rounded-away subnormal product could otherwise erase a real hit on
  // equally small resistance. In this branch the smaller operand is below sqrt(minNormal),
  // so dividing it first cannot overflow for any positive finite binary64 resistance.
  return product < 2 ** -1022 && resistance < 1
    ? (Math.min(amount, weight) / resistance) * Math.max(amount, weight)
    : product / resistance;
}

/** @param pieces - Structurally checked vertices. @param edges - Surviving adjacency.
 * @param fixed - Externally resolved anchors. @returns Deterministic O(V+E) connectivity;
 * bounded sorting canonicalizes signatures and mass summation independent of input order. */
function components(
  pieces: readonly FracturePiece[],
  edges: ReadonlyMap<LocalId, readonly LocalId[]>,
  fixed: ReadonlySet<LocalId>,
): readonly FractureIsland[] {
  const leaders = new Map<LocalId, LocalId>();
  const groups = new Map<
    LocalId,
    { pieces: LocalId[]; parts: LocalId[]; massKg: number; fixedSupports: LocalId[] }
  >();
  for (const piece of [...pieces].sort((a, b) => keyOrder(a.id, b.id))) {
    let leader = leaders.get(piece.id);
    if (leader === undefined) {
      leader = piece.id;
      leaders.set(leader, leader);
      const pending = [leader];
      for (const key of pending) {
        for (const other of edges.get(key) ?? []) {
          if (leaders.has(other)) continue;
          leaders.set(other, leader);
          pending.push(other);
        }
      }
      groups.set(leader, { pieces: [], parts: [], massKg: 0, fixedSupports: [] });
    }
    const group = groups.get(leader);
    if (group === undefined) throw new Error("Fracture island leader missing");
    group.pieces.push(piece.id);
    group.parts.push(...piece.parts);
    group.massKg += piece.mass;
    if (!Number.isFinite(group.massKg))
      throw new ContractFault(
        "InvalidAsset",
        "/construction/fracture/pieces",
        "Island mass is not finite",
      );
    for (const port of piece.supports) if (fixed.has(port)) group.fixedSupports.push(port);
  }
  return [...groups.values()].map((g) => ({
    ...g,
    parts: g.parts.sort(keyOrder),
    fixedSupports: g.fixedSupports.sort(keyOrder),
  }));
}
