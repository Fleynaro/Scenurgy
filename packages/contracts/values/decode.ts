import { childPath, ContractFault } from "./fault";

/** JSON object after canonical admission, but before field-specific validation. */
export type JsonRecord = Readonly<Record<string, unknown>>;

/** @param message - Diagnostic reason. @param path - Original source pointer. @returns Never. */
export function reject(message: string, path: string): never {
  throw new ContractFault("InvalidRequirement", path, message);
}

/**
 * Strict record decoder: unrecognized fields cannot be silently ignored
 * (including writer epochs, arbitrary executable payloads or future-state writes).
 * @param input - Unknown JSON-compatible value.
 * @param path - Source pointer.
 * @param required - Required field names.
 * @param optional - Additional accepted field names.
 * @returns Narrowed record.
 */
export function record(
  input: unknown,
  path: string,
  required: readonly string[],
  optional: readonly string[] = [],
): JsonRecord {
  if (typeof input !== "object" || input === null || Array.isArray(input))
    reject("Expected record", path);
  const value = input as JsonRecord;
  const allowed = new Set([...required, ...optional]);
  for (const key of Object.keys(value))
    if (!allowed.has(key)) reject("Unknown field", childPath(path, key));
  for (const key of required)
    if (!Object.hasOwn(value, key)) reject("Missing field", childPath(path, key));
  return value;
}

/** @param input - Unknown value. @param path - Source pointer. @returns String. */
export function text(input: unknown, path: string): string {
  if (typeof input !== "string") reject("Expected string", path);
  return input;
}

/** @param input - Unknown value. @param path - Source pointer. @returns Finite number. */
export function finite(input: unknown, path: string): number {
  if (typeof input !== "number" || !Number.isFinite(input)) reject("Expected finite number", path);
  return input === 0 ? 0 : input;
}

/** @param input - Unknown value. @param path - Source pointer. @returns Array. */
export function array(input: unknown, path: string): readonly unknown[] {
  if (!Array.isArray(input)) reject("Expected array", path);
  return input;
}

/** @param input - Unknown value. @param path - Source pointer. @returns Boolean. */
export function bool(input: unknown, path: string): boolean {
  if (typeof input !== "boolean") reject("Expected boolean", path);
  return input;
}

/** @param input - Unknown value. @param allowed - Supported literals. @param path - Source pointer. @returns One supported literal. */
export function choice<T extends string>(input: unknown, allowed: readonly T[], path: string): T {
  const match = allowed.find((value) => value === input);
  if (match === undefined) reject("Unsupported choice", path);
  return match;
}
