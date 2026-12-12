import { canonicalHash } from "@scenurgy/contracts";
import type { SiteGeometry } from "@scenurgy/settlement-pack";
import { packetHash } from "../../compute/site/packet";

/** @param geometry - Drawn or retained-only block. @returns Encoded local key
 * allowance; a drawn page uses a 64-unit SHA-256 hex string. */
export function frontierDisplayKeyBytes(geometry: SiteGeometry | undefined): number {
  return (geometry ? 64 : "retained".length) * 2;
}

/** A block's local geometry, not its offset or arrival order, identifies a replayed
 * materialization. Include part ranges and finish as well as all typed-buffer bytes.
 * @param geometry - Actual measured indexed streams. @returns A compact stable witness. */
export async function fingerprint(geometry: Pick<SiteGeometry, "batches"> | undefined) {
  if (!geometry) return "retained";
  return canonicalHash(
    await Promise.all(
      geometry.batches.map(async (b) => {
        const streams = await Promise.all(
          [b.positions, b.indices, b.normals, b.colors].map((v) => {
            if (!(v.buffer instanceof ArrayBuffer) || v.buffer.byteLength !== v.byteLength)
              throw Error("Unowned block storage");
            return packetHash(v.buffer);
          }),
        );
        return [b.material, await canonicalHash(b.parts), ...streams];
      }),
    ),
  );
}
