import { parseSymbol, slotEndpoint } from "@scenurgy/contracts";
import { templates } from "./constructive-effects";
import type { Template } from "./constructive-effects";
import type {
  Catalog,
  ConstraintDraft,
  GenerationIR,
  Role,
  SlotEndpoint,
} from "@scenurgy/contracts";

/** Positive obligation patterns cover the request scope, a typed role or a direct relation. */
type ConstructiveMatch =
  | { readonly kind: "scope"; readonly operation: string }
  | {
      readonly kind: "role";
      readonly type: string;
      readonly operation?: string;
      /** Activate only for this exact functional request or an explicit positive
       * use of the interface. A concrete subtype may be present but idle. */
      readonly requestedBy?: string;
    }
  | {
      readonly kind: "relation";
      readonly operation: string;
      readonly ownerType: string;
      readonly memberType: string;
    };

/** Operand identities available inside this single pack rule. */
export type ConstructiveEndpoint = "owner" | "member" | SlotEndpoint;

/** A pack-local existential with a semantic identity shared across supporting rules. */
export interface ConstructiveSlot {
  /** Qualified slot name, independent of rule and effect identity. */
  readonly key: string;
  /** The identity that owns this slot in the admitted request scope. */
  readonly owner: "scope" | ConstructiveEndpoint;
  /** Minimum registered type of the required role. */
  readonly type: string;
  /** F03 policy for the new symbolic role when no authored assignment covers it. */
  readonly reuse: Role["reuse"];
  /** A hard unary goal within the scope, or a directed edge at a specific owner, can cover the slot. */
  readonly satisfiedBy?: { readonly operation: string; readonly ownerArgument?: 0 | 1 };
}

/** One ordinary unary/binary predicate with ordered role operands. */
export interface ConstructiveRequirement {
  readonly operation: string;
  readonly args: readonly ConstructiveEndpoint[];
}

/** @param slot - Semantic supplier contract. @param out - Positive requirement.
 * @param endpoint - Formal parameter representing this supplier.
 * @returns Whether this effect is exactly the positive predicate qualifying its reuse. */
export function assignsSlot(
  slot: ConstructiveSlot,
  out: ConstructiveRequirement,
  endpoint: SlotEndpoint,
): boolean {
  const via = slot.satisfiedBy;
  if (via === undefined || out.operation !== via.operation) return false;
  if (via.ownerArgument === undefined)
    return slot.owner === "scope" && out.args.length === 1 && out.args[0] === endpoint;
  return (
    out.args.length === 2 &&
    out.args[via.ownerArgument] === slot.owner &&
    out.args[1 - via.ownerArgument] === endpoint
  );
}

/** Trusted pack data. Every emitted predicate is still a mandatory check in ordinary IR. */
export interface ConstructiveRule {
  /** Qualified catalog rule with one nonreplaceable hard or invariant effect named construct. */
  readonly id: string;
  /** Required role interface, optionally guarded by a positive unary goal, or a typed directed edge. */
  readonly match: ConstructiveMatch;
  /** First supplier keeps the original compact form and historical digest. */
  readonly slot?: ConstructiveSlot;
  /** Additional suppliers in ownership order, bound to slot.2, slot.3 and so on. */
  readonly additionalSlots?: readonly ConstructiveSlot[];
  /** Ordinary positive boolean operation applications, each with one or two entity operands. */
  readonly require?: readonly ConstructiveRequirement[];
  /** Ordinary effects using formal roles owner, member and slot. The gateway verifies each
   * draft against the installed operation schemas even if this activation never fires. */
  readonly derive?: readonly ConstraintDraft[];
}

/** A checked program is local to this lock. Never store it in a manifest. */
export interface PreparedRule extends ConstructiveRule {
  readonly templates: readonly Template[];
  readonly suppliers: ReadonlyMap<SlotEndpoint, ConstructiveSlot>;
}

/** Validate and index positive triggers for the current lock. Rules with the same slot must
 * agree on its meaning, even if they are activated in different orders or by independent roots.
 * @param rules - Trusted executable data pinned by the installation.
 * @param ir - Admitted scope and setting for catalog resolution.
 * @param catalog - Same catalog used by the gateway.
 * @param visit - Cumulative work/cancellation checkpoint.
 * @returns Rules in canonical ID order bucketed by operation; the empty key denotes a type guard.
 */
export function constructiveProgram(
  rules: readonly ConstructiveRule[],
  ir: GenerationIR,
  catalog: Catalog,
  visit: () => void,
): ReadonlyMap<string, readonly PreparedRule[]> {
  if (catalog.lock !== ir.catalog) throw new RangeError("Constructive catalog lock mismatch");
  if (rules.length > 1024) throw new RangeError("Constructive catalog rule limit exceeded");
  const index = new Map<string, PreparedRule[]>();
  const ids = new Set<string>();
  const slots = new Map<string, ConstructiveSlot>();
  const path = "/catalogRules/constructive";
  const resolve = (name: string, kind: "rule" | "type" | "operation") =>
    catalog.resolve(parseSymbol(name, path), kind, ir.context, path);
  /** Only registered concrete entity operands may introduce identity edges. */
  function operation(name: string, arity: number, direct: boolean): void {
    const sig = resolve(name, "operation").signature;
    if (
      sig?.result.kind !== "boolean" ||
      sig.binder !== undefined ||
      sig.args.length !== arity ||
      sig.args.some((arg) => arg.kind !== "entity") ||
      (direct && sig.relation?.traversal !== "direct")
    )
      throw new RangeError("Incompatible constructive operation signature");
  }
  for (const rule of [...rules].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))) {
    visit();
    const effects = resolve(rule.id, "rule").effects;
    const effect = effects?.find((item) => item.id === "construct");
    if (
      ids.has(rule.id) ||
      effects?.length !== 1 + (rule.derive?.length ?? 0) ||
      effect?.id !== "construct" ||
      effect.replaceable ||
      (effect.strength !== "invariant" && effect.strength !== "hard")
    )
      throw new RangeError("Invalid constructive catalog rule definition");
    ids.add(rule.id);
    const match = rule.match;
    if (match.kind === "scope") {
      operation(match.operation, 0, false);
    } else if (match.kind === "role") {
      resolve(match.type, "type");
      if (match.operation !== undefined) operation(match.operation, 1, false);
      if (match.requestedBy !== undefined) {
        if (match.operation !== undefined)
          throw new RangeError("Conflicting constructive triggers");
        operation(match.requestedBy, 1, false);
      }
    } else {
      resolve(match.ownerType, "type");
      resolve(match.memberType, "type");
      operation(match.operation, 2, true);
    }
    const outputs = rule.require ?? [];
    const total = outputs.length + (rule.derive?.length ?? 0);
    if (total > 128 || (total === 0 && rule.slot === undefined))
      throw new RangeError("Invalid constructive rule effects");
    const additional = rule.additionalSlots ?? [];
    if (additional.length > 127 || (!rule.slot && additional.length))
      throw new RangeError("Invalid constructive supplier count");
    const suppliers = new Map<SlotEndpoint, ConstructiveSlot>();
    const available = new Set<ConstructiveEndpoint>();
    if (match.kind !== "scope") available.add("owner");
    if (match.kind === "relation") available.add("member");
    const keys = new Set<string>();
    for (const [index, slot] of (rule.slot ? [rule.slot, ...additional] : []).entries()) {
      if (index > 0) visit();
      const endpoint = slotEndpoint(index);
      const address = slot.owner + "/" + slot.key;
      // Parents must already be available. Self-ownership, forward references and
      // cycles are invalid even in a declaration whose positive trigger stays inactive.
      if (
        keys.has(address) ||
        (slot.owner === "scope" ? match.kind !== "scope" : !available.has(slot.owner))
      )
        throw new RangeError("Invalid or cyclic constructive slot owner");
      keys.add(address);
      available.add(endpoint);
      suppliers.set(endpoint, slot);

      parseSymbol(slot.key, path);
      resolve(slot.type, "type");
      if (!["new", "bind-compatible", "existing-only"].includes(slot.reuse))
        throw new RangeError("Invalid constructive slot binding");
      const via = slot.satisfiedBy;
      if (via !== undefined) {
        const scoped = slot.owner === "scope";
        operation(via.operation, scoped ? 1 : 2, !scoped);
        const validOwner = scoped
          ? via.ownerArgument === undefined
          : via.ownerArgument !== undefined && [0, 1].includes(via.ownerArgument);
        if (!validOwner || !outputs.some((out) => assignsSlot(slot, out, endpoint)))
          throw new RangeError("Slot reuse must match its required unary goal or directed edge");
      }
      const declaration = (slot.owner === "scope" ? "scope/" : "role/") + slot.key;
      const prior = slots.get(declaration);
      if (
        prior !== undefined &&
        (prior.type !== slot.type ||
          prior.reuse !== slot.reuse ||
          prior.satisfiedBy?.operation !== via?.operation ||
          prior.satisfiedBy?.ownerArgument !== via?.ownerArgument)
      )
        throw new RangeError("Incompatible declarations for one constructive slot");
      slots.set(declaration, slot);
    }
    for (const out of outputs) {
      visit();
      if (
        out.args.length < 1 ||
        out.args.length > 2 ||
        out.args.some((endpoint) => !available.has(endpoint))
      )
        throw new RangeError("Unbound constructive effect operand");
      operation(out.operation, out.args.length, false);
    }
    // An effect list is a conjunction. Canonicalize its traversal so reordering a pack
    // cannot change discovery order, colliding local names or the first budget stop.
    const ordered = outputs
      .map((effect) => ({ effect, key: effect.operation + "/" + effect.args.join("/") }))
      .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
    const compiled = {
      ...rule,
      require: ordered.map((row) => row.effect),
      suppliers,
      templates: templates(rule, catalog, ir.context, effects, suppliers, visit),
    };
    const triggers =
      match.kind === "role" && match.requestedBy !== undefined
        ? ["", match.requestedBy]
        : [match.operation ?? ""];
    for (const key of triggers) {
      const bucket = index.get(key) ?? [];
      bucket.push(compiled);
      index.set(key, bucket);
    }
  }
  return index;
}
