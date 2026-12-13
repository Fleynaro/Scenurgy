import { canonicalJson } from "@scenurgy/contracts";
import {
  fitFrontierBlocks,
  frontierHeaderBytes,
  frontierPacketBytes,
  type FrontierBlock,
  type SiteFrontier,
} from "@scenurgy/settlement-pack/frontier";
import { frontierReply } from "./packet";
import type { RegionalPageIntent } from "./regional-page-intent";
import { record, regionalPageOutputBytes } from "./wire";

const allowance = ({ scope }: RegionalPageIntent) =>
  Math.min(scope.maxBytes, regionalPageOutputBytes);

/** @param field - Independently verified ownerless source. @param intent - One exact reviewed exterior page.
 * @param signal - Caller or Worker lifetime. @returns Complete native geometry or a real byte refusal. */
export function buildRegionalPage(
  field: SiteFrontier,
  intent: RegionalPageIntent,
  signal: AbortSignal,
) {
  if (field.growth) throw Error("Portable read cannot emit a stock owner");
  const limit = allowance(intent);
  const block = fitFrontierBlocks(field, [intent.cell], limit - frontierHeaderBytes, signal)?.[0];
  if (!block) return;
  if (
    !block.geometry ||
    block.geometry.owners.length ||
    frontierPacketBytes(block.geometry) > limit
  )
    throw Error("Unsupported portable terrain page");
  return block;
}

export type RegionalPageResult =
  | { readonly kind: "Page"; readonly block: FrontierBlock }
  | { readonly kind: "BudgetExceeded" };

/** @param a - Transfer-owned array. @param b - Independently emitted stock.
 * @returns Byte identity, including float signed-zero bits and index width. */
function sameBytes(a: ArrayBufferView, b: ArrayBufferView): boolean {
  if (a.constructor !== b.constructor || a.byteLength !== b.byteLength) return false;
  const expected = new Uint8Array(b.buffer, b.byteOffset, b.byteLength);
  return new Uint8Array(a.buffer, a.byteOffset, a.byteLength).every(
    (byte, i) => byte === expected[i],
  );
}

/** Validate the complete compact envelope at the host, before its ordinary
 * pool credit is released. A matching digest alone cannot certify triangles.
 * @param raw - Terminal result from the Worker. @param source - Original owner recipe hash.
 * @param review - Original page/edge/World stamp hash.
 * @param intent - Exact scoped address. @param field - Host-authenticated original.
 * @param signal - Current read. @returns Full measured read or clean bounded refusal. */
export function readRegionalPageReply(
  raw: unknown,
  source: string,
  review: string,
  intent: RegionalPageIntent,
  field: SiteFrontier,
  signal: AbortSignal,
): RegionalPageResult {
  if (!record(raw) || raw.source !== source || raw.review !== review)
    throw Error("Foreign portable terrain page");
  if (raw.kind === "BudgetExceeded" && Object.keys(raw).length === 3) {
    if (buildRegionalPage(field, intent, signal))
      throw Error("False portable terrain size refusal");
    return { kind: "BudgetExceeded" };
  }
  if (raw.kind !== "Page" || Object.keys(raw).length !== 4)
    throw Error("Incomplete portable terrain page");
  const block = frontierReply(raw.block, field, intent.cell, allowance(intent));
  const actual = block.geometry;
  // Reject an oversized or malformed transfer before constructing a second
  // geometry block from the original immutable field.
  const measured = buildRegionalPage(field, intent, signal)?.geometry;
  if (
    !actual ||
    !measured ||
    actual.owners.length ||
    actual.batches.length !== measured.batches.length ||
    canonicalJson(actual.bounds) !== canonicalJson(measured.bounds)
  )
    throw Error("Different portable terrain page extents");
  const backing = new Set<ArrayBufferLike>();
  for (const [i, batch] of actual.batches.entries()) {
    const other = measured.batches[i];
    if (
      !other ||
      batch.material !== other.material ||
      canonicalJson(batch.parts) !== canonicalJson(other.parts)
    )
      throw Error("Different portable terrain page attribution");
    for (const key of ["positions", "indices", "normals", "colors"] as const) {
      const values = batch[key];
      if (backing.has(values.buffer) || !sameBytes(values, other[key]))
        throw Error("Different portable terrain page bytes");
      backing.add(values.buffer);
    }
  }
  return { kind: "Page", block };
}
