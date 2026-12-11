import { ContractFault } from "../values/fault";

/**
 * Verify exact bytes from a host-resolved content address before any decoding
 * or provider execution. This is integrity verification, not a signature or
 * permission check. The caller must enforce trusted pack/loader policy.
 * @param input - Bytes returned by the host, or undefined for a missing pin.
 * @param expected - Lowercase SHA-256 from the immutable trusted lock.
 * @param maxBytes - Trusted maximum artifact size before copying/hashing.
 * @param path - Diagnostic source pointer.
 * @returns A detached verified byte copy; caller owns it and must not mutate
 * it before decoding or upload.
 */
export async function verifyArtifactBytes(input: Uint8Array | undefined, expected: string,
  maxBytes: number, path: string): Promise<Uint8Array> {
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 0) throw new RangeError("Invalid artifact budget");
  if (!/^[0-9a-f]{64}$/u.test(expected) || expected.length !== 64) throw new ContractFault("InvalidRequirement", path, "Invalid pinned SHA-256");
  if (input === undefined) throw new ContractFault("PackageUnavailable", path, "Pinned artifact unavailable");
  if (input.byteLength > maxBytes) throw new ContractFault("BudgetExceeded", path, "Artifact byte budget exceeded");
  // Copy before asynchronous hashing: a caller may reuse a transferred or
  // mutable source buffer. Never validate one view and return another.
  const snapshot = new Uint8Array(input);
  const digest = await crypto.subtle.digest("SHA-256", snapshot);
  const actual = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  if (actual !== expected) throw new ContractFault("InvalidAsset", path, "Pinned artifact digest mismatch");
  return snapshot;
}
