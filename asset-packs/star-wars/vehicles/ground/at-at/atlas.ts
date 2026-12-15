import type { Level } from "@scenurgy/asset-sdk/skinned-mesh";
import type { Paint } from "./paint";

/** A connected component or an optically distinct subpart. Each surface
 * has exactly one parent bone, even at a shared bearing. No skin assignment
 * depends on the current pose or nearest vertex after scaling. */
export type Island = readonly [
  name: string,
  bone: string,
  paint: Paint,
  through: Level,
  vertices: number,
  indices: number,
];

/** @param encoded - Base64 of the independent geometry tier.
 * @param expected - Exact byte count from the small immutable inventory.
 * @returns CPU-only bind data. The cache never holds transferable vertex,
 * normal, palette, or skin objects belonging to a preview instance. */
async function read(encoded: string, expected: number) {
  const source = atob(encoded),
    bytes = new Uint8Array(source.length);
  for (let i = 0; i < bytes.length; i++) bytes[i] = source.charCodeAt(i);
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
  const buffer = await new Response(stream).arrayBuffer();
  if (buffer.byteLength !== expected) throw Error("Unexpected walker geometry byte count");
  return new DataView(buffer);
}
const sources = new Map<Level, Promise<DataView>>();
/** @param entries - Directory is stored in descending retention order.
 * @param packed - Three disjoint layers, one compressed buffer each.
 * @param level - Only decompress records present at this distance.
 * @returns Absolute byte offsets into the selected tier's private bind data. */
export async function load(entries: readonly Island[], packed: readonly string[], level: Level) {
  const offsets = [0, 0, 0];
  const regions = entries
    .filter((r) => r[3] >= level)
    .map((entry) => {
      const tier = entry[3],
        start = offsets[tier] ?? 0;
      offsets[tier] = start + entry[4] * 12 + entry[5] * 2;
      return { entry, start };
    });
  const tiers = new Map<Level, DataView>();
  for (const tier of [2, 1, 0] as const) {
    if (tier < level) continue;
    const payload = packed[tier],
      size = offsets[tier];
    if (!payload || !size) throw Error("Missing walker geometry");
    let pending = sources.get(tier);
    if (!pending) {
      pending = read(payload, size);
      sources.set(tier, pending);
    }
    tiers.set(tier, await pending);
  }
  return regions.map(({ entry, start }) => {
    const view = tiers.get(entry[3]);
    if (!view) throw Error("Unloaded walker tier");
    return { entry, start, view };
  });
}
