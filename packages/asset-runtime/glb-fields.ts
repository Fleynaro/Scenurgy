import { ContractFault } from "@scenurgy/contracts";
import type { Vec3 } from "@scenurgy/contracts";

/** @param path - glTF JSON pointer. @param detail - Design profile violation. @throws Classified asset failure. */
export function invalidGlb(path: string, detail: string): never {
  throw new ContractFault("InvalidAsset", "/model" + path, detail);
}

/** @param value - JSON metadata. @param path - Object path. @returns Plain data fields. */
export function glbRecord(value: unknown, path: string): Readonly<Record<string, unknown>> {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    invalidGlb(path, "Expected a glTF record");
  return value as Readonly<Record<string, unknown>>;
}

/**
 * Bound large metadata tables independently of the resource byte limit.
 * @param value - JSON metadata field.
 * @param path - Array path.
 * @param max - Maximum accepted rows.
 * @returns Unknown glTF records ready for per-row validation.
 */
export function glbArray(value: unknown, path: string, max: number): readonly unknown[] {
  if (!Array.isArray(value)) invalidGlb(path, "Expected a glTF array");
  if (value.length > max)
    throw new ContractFault("BudgetExceeded", "/model" + path, "glTF table exceeds budget");
  return value;
}

/** @param value - Index, count or byte offset. @param path - Field path. @returns Nonnegative safe integer. */
export function glbIndex(value: unknown, path: string): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0)
    invalidGlb(path, "Expected a nonnegative integer");
  return value;
}

/** @param value - One metre vector. @param path - Source path. @returns Finite XYZ tuple. */
export function glbVector(value: unknown, path: string): Vec3 {
  const row = glbArray(value, path, 3);
  const [x, y, z] = row;
  if (
    typeof x !== "number" ||
    typeof y !== "number" ||
    typeof z !== "number" ||
    ![x, y, z].every(Number.isFinite)
  )
    invalidGlb(path, "Expected a finite XYZ vector");
  return [x, y, z];
}
