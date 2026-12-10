import { ContractFault } from "./fault";

/** Supported dimension families for the initial SI boundary; extend by registered schema. */
export type Dimension = "length" | "area" | "volume" | "mass" | "time" | "angle" | "density" | "dimensionless";

/** Conversion data uses a single canonical unit per dimension. */
interface UnitDefinition {
  /** Physical dimension, not an arbitrary renderer parameter. */
  readonly dimension: Dimension;
  /** Multiplicative conversion to the canonical SI unit. */
  readonly factor: number;
  /** Canonical unit symbol. */
  readonly canonical: string;
}

const units: ReadonlyMap<string, UnitDefinition> = new Map([
  ["m", { dimension: "length", factor: 1, canonical: "m" }],
  ["cm", { dimension: "length", factor: 0.01, canonical: "m" }],
  ["mm", { dimension: "length", factor: 0.001, canonical: "m" }],
  ["km", { dimension: "length", factor: 1000, canonical: "m" }],
  ["m2", { dimension: "area", factor: 1, canonical: "m2" }],
  ["m3", { dimension: "volume", factor: 1, canonical: "m3" }],
  ["kg", { dimension: "mass", factor: 1, canonical: "kg" }],
  ["g", { dimension: "mass", factor: 0.001, canonical: "kg" }],
  ["s", { dimension: "time", factor: 1, canonical: "s" }],
  ["ms", { dimension: "time", factor: 0.001, canonical: "s" }],
  ["rad", { dimension: "angle", factor: 1, canonical: "rad" }],
  ["deg", { dimension: "angle", factor: Math.PI / 180, canonical: "rad" }],
  ["1/m2", { dimension: "density", factor: 1, canonical: "1/m2" }],
  ["1", { dimension: "dimensionless", factor: 1, canonical: "1" }],
]);

/** @param unit - Explicit unit. @param path - Source pointer. @returns Registered dimension. */
export function unitDimension(unit: unknown, path: string): Dimension {
  const definition = typeof unit === "string" ? units.get(unit) : undefined;
  if (definition === undefined) throw new ContractFault("InvalidRequirement", path, "Unknown unit");
  return definition.dimension;
}

/** @param dimension - Registered dimension. @returns Canonical unit for a numeric shorthand. */
export function canonicalUnit(dimension: Dimension): string {
  for (const definition of units.values()) if (definition.dimension === dimension) return definition.canonical;
  throw new RangeError("Unregistered dimension");
}

/** Canonical quantity; retains a unit tag so incompatible dimensions cannot be silently merged. */
export interface Quantity {
  /** Finite value in the canonical unit. */
  readonly value: number;
  /** Canonical unit. */
  readonly unit: string;
}

/**
 * Normalize a quantity against its registered dimension. No implicit
 * unit guessing or conversion between unrelated dimensions is allowed.
 * @param value - Untrusted scalar.
 * @param unit - Explicit unit or schema-provided default.
 * @param dimension - Registered expected dimension.
 * @param path - Pointer to the quantity.
 * @returns Finite canonical quantity.
 */
export function normalizeQuantity(value: unknown, unit: unknown, dimension: Dimension, path: string): Quantity {
  if (typeof unit !== "string") throw new ContractFault("InvalidRequirement", path + "/unit", "Expected unit");
  const definition = units.get(unit);
  if (definition === undefined || definition.dimension !== dimension) {
    throw new ContractFault("InvalidRequirement", path + "/unit", "Unknown or incompatible unit");
  }
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new ContractFault("InvalidRequirement", path + "/value", "Expected finite quantity");
  }
  const normalized = value * definition.factor;
  if (!Number.isFinite(normalized)) throw new ContractFault("InvalidRequirement", path + "/value", "Quantity overflow");
  return { value: normalized === 0 ? 0 : normalized, unit: definition.canonical };
}
