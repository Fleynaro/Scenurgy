import { array, reject } from "../admission/decode";
import { compareDecimal, decimalNumber } from "../values/decimal";
import type { ExactDecimal } from "../values/decimal";
import type { Vec3 } from "./shape";
import { exactLength } from "../values/units";
import type { WireNumberSource } from "../admission/wire";

/** Each coordinate retains its exact decimal until authority checks are complete. */
type DecimalVector = readonly [ExactDecimal, ExactDecimal, ExactDecimal];

/**
 * @param input - Raw lower or upper coordinates.
 * @param unit - Explicit scope length unit or canonical host metres.
 * @param path - Original tuple pointer.
 * @param source - Wire evidence for numeric tokens when available.
 * @returns Exact length components in metres.
 */
function exactVector(
  input: unknown,
  unit: string,
  path: string,
  source?: WireNumberSource,
): DecimalVector {
  const values = array(input, path);
  if (values.length !== 3) reject("Expected XYZ tuple", path);
  const component = (index: 0 | 1 | 2): ExactDecimal => {
    const location = path + "/" + String(index);
    return exactLength(values[index], unit, location, source?.(location));
  };
  return [component(0), component(1), component(2)];
}

/**
 * @param vector - Validated exact tuple.
 * @param path - Original wire pointer for binary64 conversion errors.
 * @returns Metres whose shortest decimal spellings preserve each hard bound.
 */
function canonicalVector(vector: DecimalVector, path: string): Vec3 {
  return [
    decimalNumber(vector[0], path + "/0", true),
    decimalNumber(vector[1], path + "/1", true),
    decimalNumber(vector[2], path + "/2", true),
  ];
}

/**
 * Compare requested and trusted spatial bounds before any binary rounding.
 * An exact value beyond the host limit must be rejected even if its rounded
 * representation happens to equal the limit.
 *
 * @param min - Raw lower request coordinates.
 * @param max - Raw upper request coordinates.
 * @param unit - Verified length unit applying only to these tuples.
 * @param authority - Trusted host grant in canonical metres.
 * @param numberSource - Exact wire evidence for request coordinates.
 * @returns Positive authorized bounds in canonical binary64 metres.
 */
export function authorizedScopeBounds(
  min: unknown,
  max: unknown,
  unit: string,
  authority: { readonly min: Vec3; readonly max: Vec3 },
  numberSource: WireNumberSource,
): { readonly min: Vec3; readonly max: Vec3 } {
  const lower = exactVector(min, unit, "/scope/min", numberSource);
  const upper = exactVector(max, unit, "/scope/max", numberSource);
  const grantedLower = exactVector(authority.min, "m", "/authority/scope/min");
  const grantedUpper = exactVector(authority.max, "m", "/authority/scope/max");
  for (const axis of [0, 1, 2] as const) {
    if (compareDecimal(lower[axis], upper[axis]) >= 0)
      reject("Bounds must have positive extent", "/scope");
    if (
      compareDecimal(lower[axis], grantedLower[axis]) < 0 ||
      compareDecimal(upper[axis], grantedUpper[axis]) > 0
    )
      reject("Scope exceeds authority", "/scope");
  }
  return { min: canonicalVector(lower, "/scope/min"), max: canonicalVector(upper, "/scope/max") };
}
