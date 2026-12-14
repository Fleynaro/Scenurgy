import type { Dimension } from "../values/units";

export const operandKinds = [
  "entity",
  "number",
  "boolean",
  "text",
  "symbol",
  "geometry",
  "collection",
  "profile",
  "graph",
] as const;
export type OperandKind = (typeof operandKinds)[number];

/** Static data description for a registered property or operation. */
export interface OperandDomain {
  readonly kind: OperandKind;
  readonly dimension?: Dimension;
}

/** Optional canonical inverse for a read-only, directly indexed relation. */
export interface RelationSchema {
  readonly traversal: "direct";
  readonly inverse?: string;
}

export interface OperationSignature {
  readonly args: readonly OperandDomain[];
  readonly result: OperandDomain;
  readonly relation?: RelationSchema;
}

export const propertyOwners = ["world", "projection", "action"] as const;
export type PropertyOwner = (typeof propertyOwners)[number];

export interface PropertySchema {
  readonly appliesTo: readonly string[];
  readonly domain: OperandDomain;
  readonly owner: PropertyOwner;
  readonly targetType?: string;
}
