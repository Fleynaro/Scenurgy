import { deriveSeedDigest } from "@scenurgy/contracts";
import type { ProviderInput } from "@scenurgy/asset-sdk";
import type { Industrial } from "./parameters";

/** @param seed - World seed. @param feature - Persistent placement address.
 * @returns The unsigned high word of the SDK digest. Feature-local salting within
 * Draft then isolates every weathering, lighting and projection decision. */
export async function variationKey(seed: ProviderInput<Industrial>["seed"], feature: string) {
  return Number.parseInt(
    (
      await deriveSeedDigest(seed, {
        feature,
        providerVersion: "buildings:industrial@1",
        purpose: "condition",
        candidate: "surface",
      })
    ).slice(0, 8),
    16,
  );
}
