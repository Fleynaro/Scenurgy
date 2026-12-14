import type { GalleryMesh } from "@scenurgy/asset-sdk";

/** @param a - Provider-owned chart, validated index or metric sample stream.
 * @param i - Scalar position. Missing entries are not a valid zero sample. */
function read(a: ArrayLike<number>, i: number): number {
  const n = a[i];
  if (n === undefined) throw new Error("Missing comb sample");
  return n;
}

/** @param mesh - Validated, one-owner-per-loft projection. A chart covers
 * one sweep, including any extra corners split for a sharp normal.
 * @returns Gallery-only comb in metres. The SDK chart contains raw ring
 * and sector indices. Reusing those directly made a low-sampled neck look
 * like planks while the same hair vanished on a highly sampled flank.
 *
 * Keep one pitch across a taper so strands follow its axis instead of
 * running diagonally around it. Measure length between successive rings
 * independently so the density cannot jump at a long sweep interval.
 * Never infer a comb from the current pose, screen size or a breed name. */
export function combCoat(mesh: GalleryMesh): GalleryMesh {
  if (mesh.detail?.nap === undefined || !mesh.flow) return mesh;
  const { flow, positions, indices } = mesh;
  const comb = new Float32Array(flow.length);
  const spans = mesh.surfaces ?? [{ firstIndex: 0, indexCount: indices.length }];
  for (const span of spans) {
    let sectors = 0,
      across = 0,
      samples = 0;
    const travel: number[] = [],
      visits: number[] = [];
    const end = span.firstIndex + span.indexCount;
    // The unit chart edges recover lengths even at the transition from
    // a single pole to a full ring. Skip diagonals and the periodic seam.
    for (let i = span.firstIndex; i < end; i++) {
      const a = read(indices, i),
        b = read(indices, i % 3 === 2 ? i - 2 : i + 1);
      const u = read(flow, 2 * a),
        v = read(flow, 2 * a + 1);
      const du = Math.abs(u - read(flow, 2 * b)),
        dv = Math.abs(v - read(flow, 2 * b + 1));
      if (
        !Number.isInteger(u) ||
        !Number.isInteger(v) ||
        u < 0 ||
        v < 0 ||
        u >= flow.length / 2 ||
        v >= flow.length / 2
      )
        throw Error("Invalid coat grid");
      sectors = Math.max(sectors, u + 1);
      if (du + dv !== 1) continue;
      const x = read(positions, 3 * a) - read(positions, 3 * b),
        y = read(positions, 3 * a + 1) - read(positions, 3 * b + 1),
        z = read(positions, 3 * a + 2) - read(positions, 3 * b + 2);
      const step = Math.sqrt(x * x + y * y + z * z);
      if (du) {
        across += step;
        samples++;
      } else {
        const k = Math.max(v, read(flow, 2 * b + 1));
        travel[k] = (travel[k] ?? 0) + step;
        visits[k] = (visits[k] ?? 0) + 1;
      }
    }
    travel[0] = 0;
    for (let i = 1; i < travel.length; i++)
      travel[i] = read(travel, i - 1) + (travel[i] ?? 0) / (visits[i] ?? 1);
    if (!samples || !across) throw Error("Missing transverse coat edges");
    const pitch = across / samples;
    // Fold on the crown and underside. This closes the shared seam at
    // sector zero without duplicating vertices or interpolating an entire
    // circumference across a single sliver. Both sides grow down the sweep.
    const offset = Math.floor(sectors / 4);
    for (let i = span.firstIndex; i < end; i++) {
      const a = 2 * read(indices, i);
      const u = (read(flow, a) + offset) % sectors;
      comb[a] = Math.min(u, sectors - u) * pitch;
      comb[a + 1] = read(travel, read(flow, a + 1));
    }
  }
  return { ...mesh, flow: comb };
}
