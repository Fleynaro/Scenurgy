/** @param value - JSON object. @param keys - Required fields. @param optional - Allowed extra fields. @returns Strict record. */
export function wireFields(
  value: unknown,
  keys: readonly string[],
  optional: readonly string[] = [],
): Readonly<Record<string, unknown>> {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    throw new RangeError("Invalid worker wire record");
  const row = value as Readonly<Record<string, unknown>>;
  if (
    keys.some((key) => !Object.hasOwn(row, key)) ||
    Object.keys(row).some((key) => !keys.includes(key) && !optional.includes(key))
  )
    throw new RangeError("Unexpected worker wire fields");
  return row;
}

/** @param value - Pin sent by the host or in a reply. @returns Canonical SHA-256 digest. */
export function wireDigest(value: unknown): string {
  if (typeof value !== "string" || value.length !== 64 || !/^[a-f0-9]{64}$/u.test(value))
    throw new RangeError("Invalid worker wire digest");
  return value;
}

/** @param value - Scoped caps or counters. @returns Nonnegative safe integer. */
export function wireCount(value: unknown): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0)
    throw new RangeError("Invalid worker wire count");
  return value;
}
