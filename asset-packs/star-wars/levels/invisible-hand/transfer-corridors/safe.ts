/** @param value - A computed array entry or dictionary lookup.
 * @returns A real geometric sample. Fail at the provider boundary rather
 * than fabricating a coordinate or leaking NaN into a worker payload. */
export function need<T>(value: T | undefined): T {
  if (value === undefined) throw RangeError("Missing transfer geometry datum");
  return value;
}
