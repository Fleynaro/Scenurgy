import { ContractFault } from "./fault";
import { compareDecimal, decimalNumber, exactDecimal, shiftDecimal } from "./decimal";
import type { ExactDecimal } from "./decimal";

/** Supported dimension families for the initial SI boundary; extend by registered schema. */
export type Dimension =
  | "length"
  | "area"
  | "volume"
  | "mass"
  | "time"
  | "angle"
  | "density"
  | "dimensionless";

/** Conversion data uses a single canonical unit per dimension. */
type UnitDefinition = {
  /** Physical dimension, not an arbitrary renderer parameter. */
  readonly dimension: Dimension;
  /** Canonical unit symbol. */
  readonly canonical: string;
} & /** Exact decimal power used by SI units and prefixes. */
(| { readonly power: number }
  /** Pinned non-decimal scale for angle conversion only. */
  | { readonly factor: number }
);

const units: ReadonlyMap<string, UnitDefinition> = new Map([
  ["m", { dimension: "length", power: 0, canonical: "m" }],
  ["cm", { dimension: "length", power: -2, canonical: "m" }],
  ["mm", { dimension: "length", power: -3, canonical: "m" }],
  ["km", { dimension: "length", power: 3, canonical: "m" }],
  ["m2", { dimension: "area", power: 0, canonical: "m2" }],
  ["m3", { dimension: "volume", power: 0, canonical: "m3" }],
  ["kg", { dimension: "mass", power: 0, canonical: "kg" }],
  ["g", { dimension: "mass", power: -3, canonical: "kg" }],
  ["s", { dimension: "time", power: 0, canonical: "s" }],
  ["ms", { dimension: "time", power: -3, canonical: "s" }],
  ["rad", { dimension: "angle", power: 0, canonical: "rad" }],
  ["deg", { dimension: "angle", factor: Math.PI / 180, canonical: "rad" }],
  ["1/m2", { dimension: "density", power: 0, canonical: "1/m2" }],
  ["1", { dimension: "dimensionless", power: 0, canonical: "1" }],
]);

/** @param dimension - Registered physical dimension from an admitted operand signature.
 * @returns A detached list of legal spellings, canonical first, for structured authoring controls. */
export function quantityUnits(dimension: Dimension): readonly string[] {
  const canonical = canonicalUnit(dimension);
  const spellings = [canonical];
  for (const [unit, definition] of units)
    if (unit !== canonical && definition.dimension === dimension) spellings.push(unit);
  return spellings;
}

/** @param unit - Explicit unit. @param path - Source pointer. @returns Registered dimension. */
export function unitDimension(unit: unknown, path: string): Dimension {
  const definition = typeof unit === "string" ? units.get(unit) : undefined;
  if (definition === undefined) throw new ContractFault("InvalidRequirement", path, "Unknown unit");
  return definition.dimension;
}

/** @param dimension - Registered dimension. @returns Canonical unit for a numeric shorthand. */
export function canonicalUnit(dimension: Dimension): string {
  for (const definition of units.values())
    if (definition.dimension === dimension) return definition.canonical;
  throw new RangeError("Unregistered dimension");
}

/** Canonical quantity; retains a unit tag so incompatible dimensions cannot be silently merged. */
export interface Quantity {
  /** Finite value in the canonical unit. */
  readonly value: number;
  /** Canonical unit. */
  readonly unit: string;
}

/** Internal provenance for a numeric value decoded from the wire grammar. */
interface QuantitySource {
  /** Original JSON numeric token, when its spelling differs from the parsed value. */
  readonly token?: string | undefined;
  /** Pointer when the scalar is positional or named something other than `value`. */
  readonly valuePath?: string;
  /** Optional inclusive domain in canonical units, expressed by the trusted schema. */
  readonly bounds?: { readonly min?: number; readonly max?: number };
}

/** @param value - Wire or trusted TS scalar. @param token - Original wire token. @param path - Scalar location. @returns Exact source decimal. */
function decimalOperand(value: unknown, token: string | undefined, path: string): ExactDecimal {
  if (typeof value !== "number" || !Number.isFinite(value))
    throw new ContractFault("InvalidRequirement", path, "Expected finite quantity");
  return exactDecimal(token ?? String(value), path);
}

/**
 * Normalize a quantity against its registered dimension. No implicit
 * unit guessing or conversion between unrelated dimensions is allowed.
 * @param value - Untrusted scalar.
 * @param unit - Explicit unit or schema-provided default.
 * @param dimension - Registered expected dimension.
 * @param path - Pointer to the quantity.
 * @param source - Optional scalar pointer and preserved wire token.
 * @returns Finite canonical quantity.
 */
export function normalizeQuantity(
  value: unknown,
  unit: unknown,
  dimension: Dimension,
  path: string,
  source: QuantitySource = {},
): Quantity {
  if (typeof unit !== "string")
    throw new ContractFault("InvalidRequirement", path + "/unit", "Expected unit");
  const definition = units.get(unit);
  if (definition === undefined || definition.dimension !== dimension) {
    throw new ContractFault("InvalidRequirement", path + "/unit", "Unknown or incompatible unit");
  }
  const valuePath = source.valuePath ?? path + "/value";
  const decimal = decimalOperand(value, source.token, valuePath);
  if ("power" in definition) {
    const scaled = shiftDecimal(decimal, definition.power);
    const { min, max } = source.bounds ?? {};
    // Applying the range to binary64 here would let an out-of-domain exact
    // value pass whenever the nearest representable number is on the bound.
    if (
      (min !== undefined && compareDecimal(scaled, exactDecimal(String(min), valuePath)) < 0) ||
      (max !== undefined && compareDecimal(scaled, exactDecimal(String(max), valuePath)) > 0)
    )
      throw new ContractFault(
        "InvalidRequirement",
        valuePath,
        "Quantity outside registered domain",
      );
    const normalized = decimalNumber(scaled, valuePath);
    return { value: normalized, unit: definition.canonical };
  }
  // V1 degrees use the pinned binary64 value of π/180 and one multiplication.
  // Decimal scale factors take the exact path above and never reach this branch.
  const normalized = decimalNumber(decimal, valuePath) * definition.factor;
  if (!Number.isFinite(normalized) || (normalized === 0 && decimal.digits !== "0"))
    throw new ContractFault(
      "InvalidRequirement",
      valuePath,
      "Quantity outside finite binary64 range",
    );
  const { min, max } = source.bounds ?? {};
  if ((min !== undefined && normalized < min) || (max !== undefined && normalized > max))
    throw new ContractFault("InvalidRequirement", valuePath, "Quantity outside registered domain");
  return { value: normalized === 0 ? 0 : normalized, unit: definition.canonical };
}

/**
 * Keep lengths exact while comparing authority and declared lattice bounds.
 *
 * @param value - Untrusted finite scalar.
 * @param unit - Explicit length unit.
 * @param path - Source pointer to the scalar.
 * @param token - Original numeric token if known.
 * @returns Metres represented as an exact decimal.
 */
export function exactLength(
  value: unknown,
  unit: string,
  path: string,
  token?: string,
): ExactDecimal {
  const definition = units.get(unit);
  if (definition?.dimension !== "length" || !("power" in definition))
    throw new ContractFault("InvalidRequirement", path, "Expected decimal length unit");
  return shiftDecimal(decimalOperand(value, token, path), definition.power);
}

/**
 * @param value - Finite authoring value.
 * @param unit - Explicit source length unit.
 * @param path - Source pointer for an off-grid or oversized value.
 * @param tickPower - Power of ten metres per tick. Defaults to millimetres.
 * @returns Exact signed integral coordinate, restricted to safe binary64 integers.
 */
export function normalizeLengthTicks(
  value: unknown,
  unit: string,
  path: string,
  tickPower = -3,
): number {
  if (!Number.isSafeInteger(tickPower) || Math.abs(tickPower) > 308)
    throw new RangeError("Invalid lattice scale");
  const ticks = shiftDecimal(exactLength(value, unit, path), -tickPower);
  if (ticks.exponent < 0)
    throw new ContractFault("InvalidRequirement", path, "Length falls between lattice ticks");
  const scalar = decimalNumber(ticks, path, true);
  if (!Number.isSafeInteger(scalar))
    throw new ContractFault(
      "InvalidRequirement",
      path,
      "Lattice coordinate exceeds safe integer range",
    );
  return scalar;
}
