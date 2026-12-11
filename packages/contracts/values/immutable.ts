/**
 * Freeze a freshly constructed acyclic plain-data graph in place. The caller
 * owns the graph; never use this on arbitrary external objects or shared SDK
 * instances. Freeze the entire IR before hashing so a later consumer cannot
 * accidentally mutate the admitted semantics.
 * @param input - Owned acyclic JSON-compatible data.
 * @returns Same graph, recursively frozen.
 */
export function freezeData<T>(input: T): T {
  if (typeof input !== "object" || input === null || Object.isFrozen(input)) return input;
  for (const value of Object.values(input)) freezeData(value);
  return Object.freeze(input);
}
