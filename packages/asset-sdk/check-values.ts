import { ContractFault, parseLocalId } from "@scenurgy/contracts";
import type { AssetBounds, LocalPose } from "./construction";

/** @param path - Descriptor path. @param reason - Diagnostic. @throws A classified invalid asset fault. */
export function invalid(path: string, reason: string): never {
  throw new ContractFault("InvalidAsset", path, reason);
}

/** @param path - Descriptor path. @param reason - Diagnostic. @throws A classified budget fault. */
export function budget(path: string, reason: string): never {
  throw new ContractFault("BudgetExceeded", path, reason);
}

/** @param value - Recipe/artifact address. @param path - Descriptor pointer. @throws On noncanonical SHA-256. */
export function checkDigest(value: string, path: string): void {
  if (typeof value !== "string" || value.length !== 64 || !/^[0-9a-f]{64}$/u.test(value))
    invalid(path, "Expected canonical SHA-256 digest");
}

/** @param value - Scalar with a strict positive physical domain. @param path - Descriptor pointer. */
export function positive(value: number, path: string): void {
  if (!Number.isFinite(value) || value <= 0) invalid(path, "Expected a positive finite value");
}

/** @param value - Counter or version. @param path - Descriptor pointer. @param minimum - Inclusive lower limit. */
export function integer(value: number, path: string, minimum = 0): void {
  if (!Number.isSafeInteger(value) || value < minimum) invalid(path, "Expected a bounded integer");
}

/** @param value - Runtime discriminator. @param values - Registered choices. @param path - Descriptor pointer. */
export function choice(value: unknown, values: readonly unknown[], path: string): void {
  if (!values.includes(value)) invalid(path, "Unsupported descriptor discriminator");
}

/** @param values - XYZ components. @param path - Descriptor pointer. @throws On wrong cardinality or nonfinite data. */
export function vector(values: readonly number[], path: string): void {
  if (!tuple(values, 3) || !values.every(Number.isFinite))
    invalid(path, "Expected finite XYZ vector");
}

/** @param box - One local envelope. @param path - Descriptor pointer. @throws On inverted or invalid coordinates. */
export function checkBounds(box: AssetBounds, path: string): void {
  vector(box.min, path + "/min");
  vector(box.max, path + "/max");
  if (box.min[0] > box.max[0] || box.min[1] > box.max[1] || box.min[2] > box.max[2])
    invalid(path, "Inverted bounds");
}

/** @param pose - Part or interface transform. @param path - Descriptor pointer. @throws On unnormalized orientation. */
export function checkPose(pose: LocalPose, path: string): void {
  vector(pose.position, path + "/position");
  // Comparing squared unit length avoids a sqrt and rejects finite drift
  // beyond typical Float32 quaternion storage error. We never repair a pose
  // in validation because another component may hold the original recipe.
  const rotation: readonly number[] = pose.rotation;
  if (
    !tuple(rotation, 4) ||
    !rotation.every(Number.isFinite) ||
    Math.abs(rotation.reduce((s, n) => s + n * n, 0) - 1) > 1e-6
  )
    invalid(path + "/rotation", "Expected normalized quaternion");
}

/** @param data - Value rehydrated from canonical JSON. @param size - Required cardinality. @returns Whether its runtime shape is a tuple of that size. */
export function tuple(data: unknown, size: number): boolean {
  return Array.isArray(data) && data.length === size;
}

/**
 * @param items - Declared rows in one stable local ID namespace.
 * @param path - Descriptor pointer.
 * @returns Internal index that resolves every unique ID or rejects duplicate rows.
 */
export function indexIds<T extends { readonly id: string }>(
  items: readonly T[],
  path: string,
): ReadonlyMap<string, T> {
  const map = new Map<string, T>();
  for (const item of items) {
    parseLocalId(item.id, path);
    if (map.has(item.id)) invalid(path, "Duplicate local ID");
    map.set(item.id, item);
  }
  return map;
}

/** @param ids - Listed reference keys. @param index - Key namespace. @param path - Pointer describing the reference list. */
export function refs(
  ids: readonly string[],
  index: ReadonlyMap<string, unknown>,
  path: string,
): void {
  const declared = ids;
  if (!Array.isArray(ids)) invalid(path, "Expected an array of local references");
  // Canonical data excludes holes and keeps the typed iteration below. Keep
  // the array check on the raw shape before relying on array methods.
  if (new Set(declared).size !== declared.length || declared.some((id) => !index.has(id)))
    invalid(path, "Unknown or repeated reference");
}
