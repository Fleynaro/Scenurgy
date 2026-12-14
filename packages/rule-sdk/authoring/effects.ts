import { freezeData, parseSymbol } from "@scenurgy/contracts";
import type { SymbolDefinition } from "@scenurgy/contracts";
import type { Member, Reference } from "./references";

/** The result category keeps a numeric aggregate out of boolean positions. The installed
 * operation signature supplies the actual argument types, dimensions and evaluation contract. */
export interface Call<Result extends "boolean" | "number"> {
  readonly kind: "call";
  readonly result: Result;
  readonly op: string;
  readonly args: readonly Argument[];
}
export type Predicate = Call<"boolean">;
export type Argument =
  | Reference
  | number
  | string
  | boolean
  | Call<"number" | "boolean">
  | { readonly kind: "collection"; readonly member: Member }
  | { readonly kind: "quantity"; readonly value: number; readonly unit: string };

/** A local effect key survives lowering and determines exactly which default can be replaced. */
export type Requirement = {
  readonly kind: "constraint";
  readonly id: string;
  readonly predicate: Predicate;
} & (
  | { readonly strength: "hard" | "default" }
  | { readonly strength: "soft"; readonly tier: number; readonly weight: number }
);

/** Each nested effect keeps its own strength and lexical binding. No resident list is enumerated. */
export interface GroupEffect {
  readonly kind: "each";
  readonly member: Member;
  readonly operation: string;
  readonly effects: readonly (Requirement | GroupEffect)[];
}

/** @param op - Registered predicate. @param args - Ordered arguments.
 * @returns A boolean condition suitable for a guard or a nested predicate. */
export function when(op: string, ...args: readonly Argument[]): Predicate {
  return { kind: "call", result: "boolean", op: parseSymbol(op, "/predicate"), args };
}

/** @param left - First predicate. @param right - Second predicate. @returns Three-valued conjunction. */
export const and = (left: Predicate, right: Predicate) => when("logic:and", left, right);
/** @param left - First predicate. @param right - Second predicate. @returns Three-valued disjunction. */
export const or = (left: Predicate, right: Predicate) => when("logic:or", left, right);
/** @param predicate - Observation. @returns Three-valued negation, preserving unknown. */
export const not = (predicate: Predicate) => when("logic:not", predicate);

/** @param value - Numeric magnitude. @param unit - Explicit unit accepted by the gateway.
 * @returns A quantity for dimensional signatures, e.g. a length in centimetres. */
export function quantity(value: number, unit: string) {
  return { kind: "quantity", value, unit } as const;
}

/** @param member - Typed, bounded collection. @returns An operand for registered group predicates. */
export function group(member: Member) {
  return { kind: "collection", member } as const;
}

/** @param operation - Registered measurement e.g. density per hectare, total capacity or
 * fraction in one distribution bin. @param member - Bounded group.
 * @param context - Explicit denominator, resource, bin or other operation-specific inputs.
 * @returns A numeric call. Unknown membership needs evidence from the registered evaluator. */
export function aggregate(
  operation: string,
  member: Member,
  ...context: readonly Argument[]
): Call<"number"> {
  return {
    kind: "call",
    result: "number",
    op: parseSymbol(operation, "/aggregate"),
    args: [group(member), ...context],
  };
}

/** @param member - Bounded membership view. @param operation - Registered count evaluator.
 * @returns Exact cardinality when membership is closed. */
export const count = (member: Member, operation = "logic:count") => aggregate(operation, member);

/** @param member - Typed lexical binder. @param effects - Independent effects on all members.
 * @param operation - Published universal quantifier. @returns A symbolic group projection. */
export function forEach(
  member: Member,
  effects: readonly (Requirement | GroupEffect)[],
  operation = "logic:forAll",
): GroupEffect {
  if (!effects.length) throw new RangeError("An empty group effect has no meaning");
  return { kind: "each", member, effects, operation: parseSymbol(operation, "/forEach") };
}

type Application = readonly [Predicate] | readonly [string, ...Argument[]];
/** @param application - Existing predicate or its registered operation and arguments.
 * @returns A single boolean expression, independent of effect priority. */
function predicate(application: Application): Predicate {
  const [op, ...args] = application;
  return typeof op === "string" ? when(op, ...args) : op;
}

/** @param id - Local effect ID. @param call - Predicate or operation and ordered arguments.
 * @returns A mandatory obligation, never an observation or World write. */
export function require(id: string, ...call: Application): Requirement {
  return { kind: "constraint", id, strength: "hard", predicate: predicate(call) };
}

/** @param id - Local effect ID. @param call - Predicate or operation and ordered arguments.
 * @returns A defeasible default whose replacement still needs host authority. */
export function defaultTo(id: string, ...call: Application): Requirement {
  return { kind: "constraint", id, strength: "default", predicate: predicate(call) };
}

/** @param id - Local effect ID. @param ranking - Nonnegative tier and finite positive weight.
 * @param call - Predicate or operation and ordered arguments. @returns A ranked preference. */
export function prefer(
  id: string,
  ranking: { readonly tier: number; readonly weight: number },
  ...call: Application
): Requirement {
  if (
    !Number.isSafeInteger(ranking.tier) ||
    ranking.tier < 0 ||
    !Number.isFinite(ranking.weight) ||
    ranking.weight <= 0
  )
    throw new RangeError("Invalid preference tier or weight");
  return { kind: "constraint", id, strength: "soft", ...ranking, predicate: predicate(call) };
}

const boolean = { kind: "boolean" } as const;
const collection = { kind: "collection" } as const;
/** Install only when using these convenience operations. Count also needs the solver's
 * ordinary count adapter. Existing catalog locks receive no implicit vocabulary changes. */
export const logicSymbols: readonly SymbolDefinition[] = freezeData([
  ...(["and", "or", "not"] as const).map(
    (connective): SymbolDefinition => ({
      id: "logic:" + connective,
      kind: "operation",
      label: connective,
      signature: {
        args: connective === "not" ? [boolean] : [boolean, boolean],
        result: boolean,
        connective,
      },
    }),
  ),
  {
    id: "logic:forAll",
    kind: "operation",
    label: "Every member",
    signature: { args: [collection, boolean], result: boolean, binder: "forall" },
  },
  {
    id: "logic:count",
    kind: "operation",
    label: "Group size",
    signature: { args: [collection], result: { kind: "number" } },
  },
]);

/** @param member - Bounded population. @param areaM2 - Positive reference area in square metres.
 * @param operation - Published measurement accepting the group and reference area in SI units.
 * @returns Population density in the catalog operation's declared units. */
export function density(member: Member, areaM2: number, operation: string) {
  if (!Number.isFinite(areaM2) || areaM2 <= 0)
    throw new RangeError("Density needs a positive reference area");
  return aggregate(operation, member, areaM2);
}

/** @param member - Bounded set of suppliers. @param resource - Named resource to measure.
 * @param operation - Registered group capacity measure, including any sharing policy.
 * @returns Available capacity in that resource's own declared units. */
export function capacity(member: Member, resource: string, operation: string) {
  if (!resource.trim()) throw new RangeError("Capacity needs a resource");
  return aggregate(operation, member, resource);
}

/** @param member - Population in one scoped membership view.
 * @param attribute - Registered grouping attribute. @param bin - Category to measure.
 * @param operation - Published distribution measure, including its treatment of empty groups.
 * @returns The numeric share or count defined by that operation, for one distribution bin. */
export function distribution(member: Member, attribute: string, bin: string, operation: string) {
  if (!attribute.trim() || !bin.trim())
    throw new RangeError("Distribution needs an attribute and category");
  return aggregate(operation, member, attribute, bin);
}
