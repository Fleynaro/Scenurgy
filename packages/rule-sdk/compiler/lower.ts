import { canonicalJson, parseLocalId, parseSymbol } from "@scenurgy/contracts";
import type { ConstraintDraft, OperandDraft } from "@scenurgy/contracts";
import type { Argument, GroupEffect, Requirement } from "../authoring/effects";
import type { Member, Reference } from "../authoring/references";

/** Symbolic references are compared by canonical data so a JSON round trip never rebinds them. */
export type Bindings = ReadonlyMap<string, { readonly ref: string } | { readonly var: string }>;

/** @param outer - Free and lexical identities in scope. @param reference - New identity handle.
 * @param name - Formal symbolic endpoint or lexical variable. @returns A child scope. */
export function bind(
  outer: Bindings,
  reference: Reference,
  name: { readonly ref: string } | { readonly var: string },
): Bindings {
  const key = canonicalJson(reference);
  const local = "ref" in name ? name.ref : name.var;
  if (
    outer.has(key) ||
    [...outer.values()].some((other) => ("ref" in other ? other.ref : other.var) === local)
  )
    throw new RangeError("Rule binding shadows an active name");
  return new Map(outer).set(key, name);
}

/** @param ref - Exact handle. @param bindings - Visible endpoints.
 * @returns A known operand. Never resolve an unrelated handle by name alone. */
export function lookup(ref: Reference, bindings: Bindings) {
  const result = bindings.get(canonicalJson(ref));
  if (!result) throw new RangeError("Unbound rule reference");
  return result;
}

/** Facts collected while lowering declarations for inspector and director discovery. */
export interface Usage {
  readonly types: Set<string>;
  readonly operations: Set<string>;
}

/** @param item - Match or group binder. @param bindings - Outer scope. @param usage - Discovery index.
 * @returns The same bounded membership form accepted by the director gateway. */
function collection(item: Member, bindings: Bindings, usage: Usage) {
  const owner = lookup(item.owner, bindings);
  usage.types.add(item.type);
  usage.operations.add(item.via);
  return { membersOf: "ref" in owner ? owner.ref : owner.var, via: item.via, type: item.type };
}

/** @param value - Author expression. @param bindings - Variables in scope.
 * @param usage - Vocabulary referenced by this specific rule. @returns A wire operand. */
export function operand(value: Argument, bindings: Bindings, usage: Usage): OperandDraft {
  if (typeof value !== "object") return value;
  switch (value.kind) {
    case "call":
      usage.operations.add(parseSymbol(value.op, "/operation"));
      return { op: value.op, args: value.args.map((arg) => operand(arg, bindings, usage)) };
    case "collection":
      return collection(value.member, bindings, usage);
    case "quantity":
      return { value: value.value, unit: value.unit };
    case "entity":
    case "member":
    case "exists":
      return lookup(value, bindings);
    default:
      throw new RangeError("Unknown rule operand");
  }
}

/** Lower universal effects individually to preserve their IDs, strength and priority.
 * @param effects - A conjunction of obligations. @param scope - Lexical parent.
 * @param usage - Collected vocabulary. @returns Plain gateway constraints. */
export function lower(
  effects: readonly (Requirement | GroupEffect)[],
  scope: Bindings,
  usage: Usage,
): ConstraintDraft[] {
  const result: ConstraintDraft[] = [];
  for (const effect of effects) {
    if (effect.kind === "each") {
      const member = effect.member;
      const domain = collection(member, scope, usage);
      const inner = bind(scope, member, { var: member.name });
      usage.operations.add(effect.operation);
      for (const { op, args, ...priority } of lower(effect.effects, inner, usage)) {
        result.push({
          ...priority,
          op: effect.operation,
          args: [domain, { as: member.name, where: { op, args } }],
        });
      }
      continue;
    }
    const expression = effect.predicate;
    // JSON may have crossed an untyped package boundary. A default outside this
    // discriminated union must never be promoted to a mandatory requirement.
    if (!["soft", "default", "hard"].includes(effect.strength))
      throw new RangeError("Invalid effect strength");
    usage.operations.add(parseSymbol(expression.op, "/effect"));
    const call = {
      id: parseLocalId(effect.id, "/effect/id"),
      op: expression.op,
      args: expression.args.map((value) => operand(value, scope, usage)),
    };
    if (effect.strength === "soft")
      result.push({ ...call, strength: "soft", tier: effect.tier, weight: effect.weight });
    else if (effect.strength === "default") result.push({ ...call, strength: "default" });
    else result.push(call);
  }
  return result;
}
