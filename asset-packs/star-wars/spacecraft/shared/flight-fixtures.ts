import type { GalleryMesh } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";

/** One address in the artist's part tree. Optional fine-detail children
 * share the same score even if a cheaper drawing omits their surfaces. */
export interface FixtureBinding {
  /** Required rigid part, stable across distance and batching. */
  readonly id: string;
  /** Drives dim individually. A station owns its decorative flash. */
  readonly kind: "drive" | "station";
  /** Additional pickable part names, never guessed by prefix or proximity. */
  readonly members?: readonly string[];
  /** Exact active indicator stock owners, including a cheaper drawing's proxy.
   * Only surviving luminous material on these owners is allowed to dim. */
  readonly indicators?: readonly string[];
}

export interface FlightFixture extends FixtureBinding {
  /** Indexed point for presentation in unshifted drawing metres. Not a collider. */
  readonly point: Vec3;
}

/** @param meshes - Exactly the drawing's indexed surfaces, before material partition.
 * @param bindings - Stable authored order. Missing roots never invent an anchor.
 * @returns One small label per present root; child-only remnants do not count.
 * The first vertex of the largest range keeps the mark on a real face instead
 * of averaging disjoint surfaces into a hollow midpoint. No buffers retained. */
export function projectFixtures(
  meshes: readonly GalleryMesh[],
  bindings: readonly FixtureBinding[],
): FlightFixture[] {
  const wanted = new Set(bindings.map((b) => b.id));
  const seen = new Map<string, { count: number; point: Vec3 }>();
  for (const mesh of meshes) {
    if (mesh.background) continue;
    const record = (part: string, start: number, count: number) => {
      if (!wanted.has(part) || count < 3 || (seen.get(part)?.count ?? 0) >= count) return;
      const vertex = mesh.indices[start];
      if (vertex === undefined) return;
      const i = 3 * vertex;
      const x = mesh.positions[i], y = mesh.positions[i + 1], z = mesh.positions[i + 2];
      if (x === undefined || y === undefined || z === undefined) return;
      if (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z))
        seen.set(part, { count, point: [x, y, z] });
    };
    if (mesh.surfaces?.length) {
      for (const s of mesh.surfaces) record(s.sourcePart ?? s.part, s.firstIndex, s.indexCount);
    } else record(mesh.part, 0, mesh.indices.length);
  }
  return bindings.flatMap((item) => {
    const sample = seen.get(item.id);
    return sample ? [{ ...item, point: sample.point }] : [];
  });
}
