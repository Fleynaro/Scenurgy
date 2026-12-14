import { ContractFault, decodeStrictJson } from "@scenurgy/contracts";
import type { InputLimits } from "@scenurgy/contracts";

/** Same-origin capability and request endpoint, shared by both transport halves. */
export const modelPromptPath = "/api/models/prompt";
/** Same-origin relay for a vector map draft, not an asset patch. */
export const worldPromptPath = "/api/world-prompt";
export const availabilityHeader = "x-scenurgy-translation";
export const timeoutHeader = "x-scenurgy-translation-timeout-ms";

/** @param raw - Decimal milliseconds supplied by the server operator or its capability response.
 * @returns The admitted deadline; omission keeps the default of 15 seconds. */
export function translationTimeout(raw?: string | null): number {
  if (raw == null) return 15_000;
  if (!/^[1-9][0-9]{0,4}$/u.test(raw) || Number(raw) > 60_000)
    throw RangeError("Model prompt deadline must be 1 to 60000 milliseconds");
  return Number(raw);
}

/** Whole-document bounds apply before reading builder controls or provider output. */
export const wireLimits: InputLimits = Object.freeze({
  maxBytes: 65_536,
  maxDepth: 32,
  maxNodes: 6_144,
  maxArrayItems: 256,
  maxObjectFields: 256,
});

type Fields = Record<string, unknown>;
/** @param why - Fixed public diagnostic. @param path - Source JSON Pointer. */
export function reject(why: string, path = ""): never {
  throw new ContractFault("InvalidRequirement", path, why);
}
/** @param value - Already strictly decoded JSON. @param path - Source pointer.
 * @param keys - When specified, independent exact key set. @returns Checked data object. */
export function fields(value: unknown, path: string, keys?: readonly string[]): Fields {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    return reject("Expected an object", path);
  const obj = value as Fields;
  if (
    keys &&
    (Object.keys(obj).length !== keys.length || keys.some((key) => !Object.hasOwn(obj, key)))
  )
    return reject("Unexpected or missing member", path);
  return obj;
}

/** A checked model prompt crosses this boundary as data; no provider settings or World operations. */
export interface ModelPromptTransport {
  /** @param input - Serialized model prompt and installed builder field schema.
   * @param signal - Entire request lifetime. @returns Untrusted assistant text for browser admission. */
  translate(input: string, signal: AbortSignal): Promise<string>;
}

/** @param text - Bounded, untrusted JSON. @returns A strictly decoded object with no duplicate keys. */
export function readModelWire(text: string): Fields {
  return fields(decodeStrictJson(text, wireLimits), "");
}
