import type { SiteGeometry } from "@scenurgy/settlement-pack";
import { frontierHeaderBytes, geometryBytes } from "../../../compute/site/packet";
import type { FrontierSolids } from "../frontier-contact";
import { roadStockCosts } from "./anchor";

/** @param optics - Attributed draw inputs, including charged duplicates.
 * @param native - Measured contact inputs, both twins where present.
 * @param reference - Protected readback copies, NOT fresh worker hashes.
 * @param headers - Fixed envelope and digest allowances.
 * @param transfer - Actual typed worker reply buffers already IN optics.
 * @returns Exclusive byte partitions, never an estimate of GPU/Wasm memory. */
export function cost(
  optics: number,
  native: number,
  reference: number,
  headers: number,
  transfer: number,
) {
  if (
    ![optics, native, reference, headers, transfer].every((n) => Number.isSafeInteger(n) && n >= 0)
  )
    throw Error("Invalid road charge");
  return Object.freeze({
    optics,
    native,
    reference,
    headers,
    transfer,
    bytes: optics + native + reference + headers,
  });
}
export type Cost = ReturnType<typeof cost>;

/** @param geometry - Full signed worker answer, possibly retained-only.
 * @param solids - Native and SDK placement receipt. @returns One page
 * charge; the packet's vertex arrays are also its Babylon storage. */
export function charge(geometry: SiteGeometry | undefined, solids: FrontierSolids) {
  const batches = geometry?.batches ?? [];
  const transfer = batches.reduce(
    (n, b) =>
      n +
      b.positions.byteLength +
      b.normals.byteLength +
      b.indices.byteLength +
      b.colors.byteLength,
    0,
  );
  const terrain = geometryBytes(batches);
  const rows = solids.roadBatches;
  const display = geometryBytes(rows ?? []);
  const sdk = rows && roadStockCosts(rows);
  if (rows && !sdk) throw Error("Missing road stock charge");
  const header = sdk?.headers ?? 0,
    stock = sdk?.reference ?? 0;
  return cost(
    terrain + display,
    solids.bytes - stock - display - header,
    terrain + stock,
    frontierHeaderBytes + (geometry ? 128 : 16) + header,
    transfer,
  );
}
