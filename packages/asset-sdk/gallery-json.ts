import { decodeStrictJson } from "@scenurgy/contracts";

/** @param value - Candidate portable JSON stored in a scalar gallery setting.
 * @param maxBytes - The provider's UTF-8 budget, bounded by the common UI.
 * @returns The original spelling on admission; the builder owns the domain schema.
 * Separate syntax from meaning so presets, undo, worker transfer and download use
 * identical bytes while duplicate keys or resource exhaustion fail before build. */
export function galleryJson(value: unknown, maxBytes: number): string {
  if (
    typeof value !== "string" ||
    !Number.isSafeInteger(maxBytes) ||
    maxBytes < 1 ||
    maxBytes > 32_768 ||
    value.length > maxBytes
  )
    throw new RangeError("Invalid JSON setting or byte budget.");
  decodeStrictJson(value, {
    maxBytes,
    maxDepth: 20,
    maxNodes: 8_192,
    maxArrayItems: 512,
    maxObjectFields: 128,
  });
  return value;
}
