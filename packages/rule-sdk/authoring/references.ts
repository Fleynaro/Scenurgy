import { parseLocalId, parseSymbol } from "@scenurgy/contracts";
import type { Role } from "@scenurgy/contracts";

/** A published interface with a rule-local spelling, optionally activated by a unary demand. */
export interface Entity<Type extends string = string> {
  readonly kind: "entity";
  readonly name: string;
  readonly type: Type;
  /** Require this exact positive demand. */
  readonly operation?: string;
  /** Activate on the exact declared interface or on a certified demand for it. */
  readonly requestedBy?: string;
}

/** An exact direct edge. Only a positive demand may trigger creation before observations exist. */
export interface Member<Owner extends Reference = Reference, Type extends string = string> {
  readonly kind: "member";
  readonly owner: Owner;
  readonly via: string;
  readonly name: string;
  readonly type: Type;
}

/** The declaration is also the typed handle for referring to this existential in other effects. */
export interface Existence<Type extends string = string> {
  readonly kind: "exists";
  /** Stable identity under the given owner, independent of the supporting rule ID. */
  readonly key: string;
  readonly type: Type;
  /** Omitting the owner makes this a request-wide slot. */
  readonly owner?: Entity | Member<Entity> | Existence;
  readonly reuse: Role["reuse"];
  /** Existing positive assignment or unary demand that can discharge this slot. */
  readonly via?: string;
  /** Reverse a directed relationship only when explicitly requested. */
  readonly ownerArgument?: 0 | 1;
}

/** Only these objects can stand for an entity argument. A bare string denotes literal text. */
export type Reference = Entity | Member | Existence;
export type Demand =
  | Entity
  | { readonly kind: "scope"; readonly operation: string }
  | {
      readonly kind: "relation";
      readonly edge: Member<Entity>;
    };

/** @param operation - Nullary goal in the current request. @returns Its positive trigger. */
export function scope(operation: string) {
  return { kind: "scope", operation: parseSymbol(operation, "/match") } as const;
}

/** @param name - Local spelling. @param type - Required interface.
 * @param demand - Optional positive activation, including the declaration-or-use variant.
 * @returns A typed identity that may appear both in the match and in subsequent predicates. */
export function entity<const T extends string>(
  name: string,
  type: T,
  demand:
    | { readonly operation?: string; readonly requestedBy?: never }
    | { readonly requestedBy: string; readonly operation?: never } = {},
): Entity<T> {
  parseSymbol(type, "/entity/type");
  if (demand.operation !== undefined) parseSymbol(demand.operation, "/entity/operation");
  if (demand.requestedBy !== undefined) parseSymbol(demand.requestedBy, "/entity/requestedBy");
  return { kind: "entity", name: parseLocalId(name, "/entity/name"), type, ...demand };
}

/** @param owner - Exact source of the directed collection. @param via - Direct relation.
 * @param item - Lexical variable and minimum type. @returns Bounded member match or group. */
export function memberOf<O extends Reference, T extends string>(
  owner: O,
  via: string,
  item: Entity<T>,
): Member<O, T> {
  if (item.operation || item.requestedBy)
    throw new RangeError("A member needs a plain lexical binding");
  return {
    kind: "member",
    owner,
    via: parseSymbol(via, "/match/via"),
    name: item.name,
    type: item.type,
  };
}

/** @param edge - A required edge in the prospective plan.
 * @returns A constructive trigger, distinct from iterating observed membership. */
export function relation(edge: Member<Entity>) {
  return { kind: "relation", edge } as const;
}

/** @param key - Stable qualified slot key. @param type - Interface needed from its supplier.
 * @param options - Ownership, reuse and any qualifying supplied predicate.
 * @returns An existential effect and its own reference, scoped to one declaration. */
export function ensureExists<const T extends string>(
  key: string,
  type: T,
  options: {
    readonly owner?: Entity | Member<Entity> | Existence;
    readonly reuse?: Role["reuse"];
    readonly via?: string;
    readonly ownerArgument?: 0 | 1;
  } = {},
): Existence<T> {
  parseSymbol(key, "/slot/key");
  parseSymbol(type, "/slot/type");
  if (options.via !== undefined) parseSymbol(options.via, "/slot/via");
  if (
    options.ownerArgument !== undefined &&
    (!options.via || !options.owner || ![0, 1].includes(options.ownerArgument))
  )
    throw new RangeError("Direction requires a role-owned assignment");
  return { kind: "exists", key, type, reuse: "bind-compatible", ...options };
}
