import { canonicalHash } from "./canonical";
import { ContractFault } from "./fault";

declare const worldSeedBrand: unique symbol;

/** Canonical nonnegative decimal integer text; no leading zeros or precision loss. */
export type WorldSeed = string & { readonly [worldSeedBrand]: true };

/**
 * Normalize the JSON number shorthand and canonical decimal form identically.
 * The surrounding gateway applies its input-byte budget before this function.
 * @param input - Number shorthand or canonical decimal string.
 * @param path - JSON Pointer for the seed field.
 * @returns Branded canonical seed; zero is a valid explicit choice.
 */
export function parseWorldSeed(input: unknown, path = "/seed"): WorldSeed {
  let value: string;
  if (typeof input === "number" && Number.isSafeInteger(input) && input >= 0) {
    value = String(input);
  } else if (typeof input === "string" && /^(?:0|[1-9][0-9]*)(?![\s\S])/u.test(input)) {
    value = input;
  } else {
    throw new ContractFault("InvalidRequirement", path, "Expected nonnegative canonical decimal seed or safe integer");
  }
  // TypeScript cannot infer a nominal string brand from runtime validation.
  return value as WorldSeed;
}

/**
 * Decode exactly 128 bits of entropy in a pinned big-endian byte order.
 * @param bytes - Exactly sixteen bytes; zero entropy is representable.
 * @returns Lossless canonical decimal text.
 */
export function seedFromBytes(bytes: Uint8Array): WorldSeed {
  if (bytes.length !== 16) throw new RangeError("World seed requires 128 entropy bits");
  let value = 0n;
  for (const byte of bytes) value = (value << 8n) | BigInt(byte);
  return parseWorldSeed(value.toString(10));
}

/**
 * Draw one new seed for genuinely unspecified new-World creation. The caller
 * must persist it once; retries, previews and generation never redraw it.
 * @returns Canonical 128-bit random seed.
 */
export function randomWorldSeed(): WorldSeed {
  return seedFromBytes(crypto.getRandomValues(new Uint8Array(16)));
}

/** Semantic identity of a keyed draw, independent of scheduling and residency. */
export interface SeedKey {
  /** World-relative durable feature or scope path, not a World-local random entity ID. */
  readonly feature: string;
  /** Pinned provider/algorithm version (including its identity). */
  readonly providerVersion: string;
  /** Independent parameter/sampler purpose. */
  readonly purpose: string;
  /** Stable candidate or lattice/draw key within the purpose. */
  readonly candidate: string;
}

/**
 * Derive a full versioned digest from the stored World seed and logical feature.
 * Domain separation avoids coupling an unrelated material draw to terrain or
 * road geometry. No worker, branch, request, camera or writer identity enters.
 * @param seed - Already normalized immutable World seed.
 * @param key - Complete deterministic logical key.
 * @returns Full SHA-256 digest; a pack may derive its separately pinned dense sampler.
 */
export async function deriveSeedDigest(seed: WorldSeed, key: SeedKey): Promise<string> {
  for (const field of [key.feature, key.providerVersion, key.purpose, key.candidate]) {
    if (field.length === 0) throw new ContractFault("InvalidRequirement", "/seedKey", "Seed key fields must be nonempty");
  }
  return canonicalHash(["scenurgy.seed.v1", seed, key.feature, key.providerVersion, key.purpose, key.candidate]);
}
