import type { Dimension } from "../values/units";

/** Typed operand domains; arbitrary object payloads are not semantic values. */
export type OperandKind = "entity" | "number" | "boolean" | "text" | "symbol" | "geometry" | "collection" | "profile" | "metric" | "field" | "graph";

/** Static metadata for an operation argument or result. */
export interface OperandDomain {
  /** Semantic value category. */
  readonly kind: OperandKind;
  /** Physical dimension for numeric quantities, absent for dimensionless numbers. */
  readonly dimension?: Dimension;
}

/** A named domain variable unifies operands within a single call, not across unrelated expressions. */
export interface DomainVariable {
  /** Distinct discriminant from a concrete domain. */
  readonly kind: "variable";
  /** Signature-local variable name. */
  readonly name: string;
  /** Permitted concrete categories. Dimension must still unify exactly. */
  readonly allowed: readonly OperandKind[];
}

/** One concrete or polymorphic operand schema. */
export type OperandSchema = OperandDomain | DomainVariable;

/** A registered collection traversal is not just any binary boolean predicate. */
export interface RelationSchema {
  /** Only direct membership traversal is implemented in this slice. */
  readonly traversal: "direct";
  /** Optional canonical inverse relation. */
  readonly inverse?: string;
}

/** Registered numeric field channel; the sample value domain is not a geometry unit. */
export interface FieldChannelSchema {
  readonly dimension: Dimension;
  readonly min?: number;
  readonly max?: number;
}

/** A metric declares its tolerance dimension rather than assuming every metric is a distance. */
export interface MetricSchema {
  /** Dimension of tolerance, even when dimensionless. */
  readonly dimension: Dimension;
}

/** One operation's argument order and result type; evaluation lives in later solver adapters. */
export interface OperationSignature {
  /** Ordered operand schemas; never normalize this list as a set. */
  readonly args: readonly OperandSchema[];
  /** Static result category. */
  readonly result: OperandSchema;
  /** Pinned three-valued boolean semantics; only conjunction entails each operand. */
  readonly connective?: "and" | "or" | "not";
  /** Explicit direct membership metadata for relation operands. */
  readonly relation?: RelationSchema;
  /** Binder semantics for quantification over a bounded collection. */
  readonly binder?: "forall" | "exists";
}

/** Property owner/lifetime separates authorial input from observation and future action. */
export type PropertyOwner = "generation" | "specialist" | "world" | "projection" | "action";

/** Static property registration used by path traversal and assignment validation. */
export interface PropertySchema {
  /** Applicable owner types, including registered subtypes. */
  readonly appliesTo: readonly string[];
  /** Value domain after path traversal. */
  readonly domain: OperandDomain;
  /** Authority category; reads are not implicit assignments. */
  readonly owner: PropertyOwner;
  /** Target type when a path traverses an entity-valued property. */
  readonly targetType?: string;
}

/** @param a - Actual domain. @param b - Required domain. @returns Exact domain compatibility. */
export function sameDomain(a: OperandDomain, b: OperandDomain): boolean {
  return a.kind === b.kind && a.dimension === b.dimension;
}
