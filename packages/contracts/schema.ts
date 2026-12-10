import type { Dimension } from "./units";

/** Typed operand domains; arbitrary object payloads are not semantic values. */
export type OperandKind = "entity" | "number" | "boolean" | "text" | "symbol" | "geometry" | "collection" | "profile" | "metric";

/** Static metadata for an operation argument or result. */
export interface OperandDomain {
  /** Semantic value category. */
  readonly kind: OperandKind;
  /** Physical dimension for numeric quantities, absent for dimensionless numbers. */
  readonly dimension?: Dimension;
}

/** One operation's argument order and result type; evaluation lives in later solver adapters. */
export interface OperationSignature {
  /** Ordered operand schemas; never normalize this list as a set. */
  readonly args: readonly OperandDomain[];
  /** Static result category. */
  readonly result: OperandDomain;
  /** For polymorphic equality, enforce identical actual operand domains. */
  readonly equalOperands?: boolean;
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
