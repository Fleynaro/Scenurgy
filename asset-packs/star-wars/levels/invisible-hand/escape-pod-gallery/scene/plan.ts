import { decodeStrictJson } from "@scenurgy/contracts";

export type HatchStates = Readonly<Record<string, number>>;

export const hatchStateWireBudget = {
  maxBytes: 4096,
  maxDepth: 3,
  maxNodes: 100,
  maxArrayItems: 24,
  maxObjectFields: 24,
};

function admitFraction(value: unknown) {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 1)
    throw RangeError("Escape pod hatch opening must be a finite value from zero to one");
  return value;
}

/** Unknown names and duplicate keys cannot accidentally open a different pod. */
export function decodeHatchStates(value: string): HatchStates {
  const raw = decodeStrictJson(value, hatchStateWireBudget);
  if (typeof raw !== "object" || !raw || Array.isArray(raw))
    throw TypeError("Escape pod state must be keyed by station ID");
  return Object.fromEntries(
    Object.entries(raw).map(([key, fraction]) => [key, admitFraction(fraction)]),
  );
}

/** Some hatches may be opened explicitly, the rest follow the independent
 * row default. This is a pure recipe, not a special film scene override. */
export function chooseHatchStates(ids: readonly string[], states: HatchStates, fallback = 0) {
  const known = new Set(ids);
  if (known.size !== ids.length) throw RangeError("Escape gallery has repeated station IDs");
  if (Object.keys(states).some((id) => !known.has(id)))
    throw RangeError("Escape pod state names a station that does not exist");
  const common = admitFraction(fallback);
  return new Map(
    ids.map((id) => [id, Object.hasOwn(states, id) ? admitFraction(states[id]) : common]),
  );
}
