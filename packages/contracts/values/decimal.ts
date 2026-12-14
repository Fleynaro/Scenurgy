import { ContractFault } from "./fault";

/** A normalized decimal in scientific notation with its coefficient kept as digits. */
export interface ExactDecimal {
  /** Sign after canonicalizing zero. */
  readonly negative: boolean;
  /** Positive coefficient digits without leading or trailing zeroes, or `0`. */
  readonly digits: string;
  /** Power of ten multiplying the coefficient. */
  readonly exponent: number;
}

// Binary64 needs at most 767 significant digits even for exact decimal
// spellings of tiny values. Threateningly large scale factors are rejected
// before asking the runtime to parse or expand them.
const maxCoefficientDigits = 768;
const maxSourceExponent = 1024;
const notation = /^(-?)([0-9]+)(?:\.([0-9]+))?(?:[eE]([+-]?[0-9]+))?$/u;
const zero: ExactDecimal = Object.freeze({ negative: false, digits: "0", exponent: 0 });

/**
 * @param text - Validated JSON numeric lexeme or the shortest spelling of a finite TS number.
 * @param path - Source pointer used for invalid and unbounded values.
 * @returns Decimal coefficient and exponent with no numeric rounding.
 */
export function exactDecimal(text: string, path: string): ExactDecimal {
  const chunks = notation.exec(text);
  if (chunks === null || chunks[2] === undefined)
    throw new ContractFault("InvalidRequirement", path, "Invalid decimal quantity");
  const integer = chunks[2];
  const fraction = chunks[3] ?? "";
  if (integer.length + fraction.length > maxCoefficientDigits)
    throw new ContractFault("BudgetExceeded", path, "Decimal coefficient budget exceeded");
  const sourceExponent = Number(chunks[4] ?? 0);
  if (!Number.isSafeInteger(sourceExponent) || Math.abs(sourceExponent) > maxSourceExponent)
    throw new ContractFault("BudgetExceeded", path, "Decimal exponent budget exceeded");

  const significant = (integer + fraction).replace(/^0+/u, "");
  if (significant.length === 0) return zero;
  const digits = significant.replace(/0+$/u, "");
  return {
    negative: chunks[1] === "-",
    digits,
    exponent: sourceExponent - fraction.length + significant.length - digits.length,
  };
}

/**
 * @param value - Canonical decimal value in the source unit.
 * @param power - Exact power-of-ten unit conversion.
 * @returns Decimal in the target unit with the same significant coefficient.
 */
export function shiftDecimal(value: ExactDecimal, power: number): ExactDecimal {
  return value.digits === "0" || power === 0
    ? value
    : { ...value, exponent: value.exponent + power };
}

/**
 * Compare magnitudes by their leading decimal digit position, then compare
 * left-aligned coefficient digits. Omitting padded trailing zeros preserves
 * ordering because normalized coefficients end with a nonzero digit.
 *
 * @param a - First exact decimal.
 * @param b - Second exact decimal.
 * @returns Negative, zero or positive according to numeric order before binary rounding.
 */
export function compareDecimal(a: ExactDecimal, b: ExactDecimal): number {
  if (a.negative !== b.negative) return a.negative ? -1 : 1;
  if (a.digits === "0" || b.digits === "0")
    return Number(b.digits === "0") - Number(a.digits === "0");
  const places = a.digits.length + a.exponent - b.digits.length - b.exponent;
  const digits = a.digits < b.digits ? -1 : a.digits > b.digits ? 1 : 0;
  return (a.negative ? -1 : 1) * (places === 0 ? digits : places);
}

/**
 * Convert once with ECMAScript's nearest-even binary64 parser. Using a
 * decimal exponent avoids multiplication by an approximate binary scale.
 *
 * @param decimal - Scaled canonical decimal.
 * @param path - Source pointer for range diagnostics.
 * @param roundTrip - Whether the field promises the exact canonical decimal on read-back.
 * @returns Finite canonical binary64 value with positive zero.
 */
export function decimalNumber(decimal: ExactDecimal, path: string, roundTrip = false): number {
  if (decimal.digits === "0") return 0;
  const value = Number(
    (decimal.negative ? "-" : "") + decimal.digits + "e" + String(decimal.exponent),
  );
  if (!Number.isFinite(value) || value === 0)
    throw new ContractFault("InvalidRequirement", path, "Quantity outside finite binary64 range");
  if (roundTrip && compareDecimal(decimal, exactDecimal(String(value), path)) !== 0)
    throw new ContractFault(
      "InvalidRequirement",
      path,
      "Hard bound changes on canonical decimal round trip",
    );
  return value;
}
