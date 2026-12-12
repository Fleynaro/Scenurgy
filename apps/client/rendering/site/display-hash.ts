import { canonicalHash } from "@scenurgy/contracts";
import type { SiteGeometry } from "@scenurgy/settlement-pack";
import { packetHash } from "../../compute/site/packet";

export { frontierDisplayKeyBytes } from "@scenurgy/settlement-pack/frontier";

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
