/** Access a discrete station/mesh index without asserting that untrusted
 * topology is valid. Out-of-range stock would otherwise silently produce
 * NaNs in the vertex data, long after the offending face was assembled.
 * @param buffer - Dense read-only source, including typed arrays.
 * @param i - Zero-based axis, row, cap or vertex.
 * @returns The registered, present item, or a RangeError on invalid input. */
export function checked<T>(buffer: ArrayLike<T>, i: number): T {
  const value = buffer[i];
  if (value === undefined)
    throw new RangeError("MC80 source missing element " + String(i) + "/" + String(buffer.length));
  return value;
}
